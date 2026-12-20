import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toCsv } from './logic.js';

export class InventoryError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

function field(value, label, limit, optional = false) {
  const s = typeof value === 'string' ? value.trim() : '';
  if ((!optional && !s) || s.length > limit) throw new InventoryError('Check ' + label + '.');
  return s;
}

function count(value, min = 0) {
  if (!['number', 'string'].includes(typeof value) || !/^\d{1,7}$/.test(String(value)) || !Number.isInteger(Number(value)) || Number(value) < min)
    throw new InventoryError('Enter a whole quantity between ' + min + ' and 9,999,999.');
  return Number(value);
}

function cents(value) {
  if (!['number', 'string'].includes(typeof value) || !/^\d{1,8}(\.\d{1,2})?$/.test(String(value)))
    throw new InventoryError('Enter a non-negative price with up to two decimal places.');
  return Math.round(Number(value) * 100);
}

export function openInventory(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS parts (
      id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL, category TEXT NOT NULL, supplier TEXT NOT NULL, location TEXT NOT NULL,
      cost INTEGER NOT NULL CHECK(cost>=0), price INTEGER NOT NULL CHECK(price>=0),
      minimum INTEGER NOT NULL CHECK(minimum>=0), stock INTEGER NOT NULL CHECK(stock>=0),
      version INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS movements (
      id INTEGER PRIMARY KEY, part INTEGER NOT NULL REFERENCES parts(id),
      sku TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, delta INTEGER NOT NULL,
      balance INTEGER NOT NULL, job INTEGER, note TEXT NOT NULL, actor TEXT NOT NULL,
      created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS job_parts (
      issue INTEGER PRIMARY KEY REFERENCES movements(id), job INTEGER NOT NULL,
      part INTEGER NOT NULL REFERENCES parts(id), quantity INTEGER NOT NULL CHECK(quantity>=0),
      unit_price INTEGER NOT NULL CHECK(unit_price>=0)
    );
    CREATE INDEX IF NOT EXISTS job_parts_lookup ON job_parts(job,part);
    CREATE INDEX IF NOT EXISTS history_part ON movements(part,id);
    CREATE INDEX IF NOT EXISTS history_job ON movements(job,id);
  `);
  const get = id => db.prepare('SELECT * FROM parts WHERE id=?').get(id);

  function lines(job) {
    return db.prepare(`SELECT j.issue, j.part, m.sku, m.name, j.quantity, j.unit_price AS unitPrice
      FROM job_parts j JOIN movements m ON j.issue=m.id
      WHERE j.job=? AND j.quantity>0 ORDER BY j.issue`).all(job);
  }

  function save(input, actor, servicePrice = 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const { kind } = input;
      const existing = kind !== 'create' && get(Number(input.id));
      if (kind !== 'create' && (!existing || existing.version !== input.version))
        throw new InventoryError('This part changed. Close this window and reopen it to try again.', 409);
      if (existing?.archived && !['restore', 'return'].includes(kind)) throw new InventoryError('Restore this part first.');
      let id = existing?.id, delta = 0, job = null;
      const note = field(input.note, 'note', 240, true);
      if (kind === 'create' || kind === 'edit') {
        const values = [
          field(input.sku, 'part number', 48).toUpperCase(), field(input.name, 'part name', 100),
          field(input.category, 'category', 60), field(input.supplier, 'supplier', 100, true),
          field(input.location, 'shelf', 50, true), cents(input.cost), cents(input.price), count(input.minimum),
        ];
        if (existing) {
          db.prepare('UPDATE parts SET sku=?, name=?, category=?, supplier=?, location=?, cost=?, price=?, minimum=? WHERE id=?').run(...values, id);
        } else {
          delta = count(input.stock);
          id = db.prepare('INSERT INTO parts(sku,name,category,supplier,location,cost,price,minimum,stock) VALUES(?,?,?,?,?,?,?,?,?)').run(...values, delta).lastInsertRowid;
        }
      } else if (kind === 'archive' || kind === 'restore') {
        if (existing.stock) throw new InventoryError('Only empty stock can be archived.');
        db.prepare('UPDATE parts SET archived=? WHERE id=?').run(Number(kind === 'archive'), id);
      } else {
        if (!['receive', 'issue', 'return', 'count'].includes(kind)) throw new InventoryError('Unknown stock action.');
        const qty = count(input.quantity, kind === 'count' ? 0 : 1);
        delta = kind === 'count' ? qty - existing.stock : kind === 'issue' ? -qty : qty;
        if (delta === 0) throw new InventoryError('Stock already matches this count.');
        if (existing.stock + delta < 0) throw new InventoryError('Not enough stock.', 409);
        count(existing.stock + delta);
        if ((kind === 'issue' || kind === 'return') && input.job) {
          job = Number(input.job);
          if (!Number.isSafeInteger(job) || job < 1) throw new InventoryError('Invalid job number.');
          if (kind === 'return') {
            const { used } = db.prepare('SELECT -sum(delta) AS used FROM movements WHERE part=? AND job=?').get(id, job);
            if (qty > (used || 0)) throw new InventoryError('Cannot return more than this job used.');
            // Job Cards selects a specific price lot. General inventory returns
            // reverse the newest issues first, then any unbilled legacy stock.
            let remaining = qty;
            for (const line of lines(job).reverse()) {
              if (line.part !== id || (input.issue != null && input.issue !== line.issue)) continue;
              const take = Math.min(remaining, line.quantity);
              db.prepare('UPDATE job_parts SET quantity=quantity-? WHERE issue=?').run(take, line.issue);
              remaining -= take;
              if (!remaining) break;
            }
            if (remaining && input.issue != null) throw new InventoryError('That quantity is no longer on the invoice.', 409);
            if (existing.archived) db.prepare('UPDATE parts SET archived=0 WHERE id=?').run(id);
          }
        } else if (kind === 'return' || (kind !== 'receive' && !note)) {
          throw new InventoryError(kind === 'return' ? 'Enter a job number.' : 'Add a reason for this stock change.');
        }
        db.prepare('UPDATE parts SET stock=stock+? WHERE id=?').run(delta, id);
      }
      if (existing) db.prepare('UPDATE parts SET version=version+1 WHERE id=?').run(id);
      const part = get(id);
      const movement = db.prepare('INSERT INTO movements(part,sku,name,kind,delta,balance,job,note,actor) VALUES(?,?,?,?,?,?,?,?,?)')
        .run(id, part.sku, part.name, kind, delta, part.stock, job, note, actor);
      if (job && kind === 'issue') {
        const total = lines(job).reduce((n, line) => n + line.quantity * line.unitPrice, Math.round(servicePrice * 100));
        if (total - delta * part.price >= 1e12) throw new InventoryError('Invoice exceeds the maximum amount.');
        db.prepare('INSERT INTO job_parts(issue,job,part,quantity,unit_price) VALUES(?,?,?,?,?)')
          .run(movement.lastInsertRowid, job, id, -delta, part.price);
      }
      db.exec('COMMIT');
      return part;
    } catch (err) {
      db.exec('ROLLBACK');
      if (err.errcode === 2067) throw new InventoryError('That part number already exists. Check archived parts too.', 409);
      throw err;
    }
  }

  return {
    save, lines, close: () => db.close(),
    parts: () => db.prepare('SELECT * FROM parts ORDER BY name COLLATE NOCASE,sku').all(),
    history: (part, job, before) => db.prepare(`SELECT * FROM movements
      WHERE (?=0 OR part=?) AND (?=0 OR job=?) AND id<? ORDER BY id DESC LIMIT 100`)
      .all(part, part, job, job, before),
  };
}

// One API instance owns the local stock file. Avoid interleaving a payment,
// cancellation or status transition with an outstanding job lookup.
const changing = new Set();
export async function withJobLock(id, operation) {
  const key = Number(id);
  if (changing.has(key)) throw new InventoryError('This job is being updated. Please retry.', 409);
  changing.add(key);
  try { return await operation(); }
  finally { changing.delete(key); }
}

export function mountInventory(app, admin, getBooking, pathOverride) {
  let store;
  function inventory() {
    return store ??= openInventory(pathOverride || process.env.INVENTORY_DB || fileURLToPath(new URL('./data/inventory.sqlite', import.meta.url)));
  }
  const path = '/api/admin/inventory';
  app.get(path, admin, (req, res) => res.json(inventory().parts()));
  app.get(path + '/history', admin, (req, res) => {
    const { part = 0, job = 0, before = Number.MAX_SAFE_INTEGER } = req.query;
    res.json(inventory().history(Number(part), Number(job), Number(before)));
  });
  app.get(path + '/export.csv', admin, (req, res) => {
    const rows = inventory().parts().map(p => [p.sku, p.name, p.category, p.supplier, p.location,
      p.stock, p.minimum, p.cost / 100, p.price / 100, p.archived ? 'Archived' : 'Active']);
    res.type('csv').attachment('inventory.csv').send(toCsv([
      ['SKU', 'Name', 'Category', 'Supplier', 'Shelf', 'In stock', 'Minimum', 'Cost (Rs)', 'Selling price (Rs)', 'Status'], ...rows]));
  });
  app.post(path, admin, async (req, res) => {
    const input = req.body || {};
    if (['issue', 'return'].includes(input.kind) && input.job) {
      if (!['number', 'string'].includes(typeof input.job) || !Number.isSafeInteger(Number(input.job)) || !/^[1-9]\d*$/.test(String(input.job))) throw new InventoryError('Enter the numeric job ID.');
      return withJobLock(input.job, async () => {
        const job = await getBooking(Number(input.job));
        if (job.paid_at || job.status === 'Cancelled' || (input.kind === 'issue' && job.status === 'Completed'))
          throw new InventoryError('Cannot change parts on a paid or cancelled job, or issue parts after completion.');
        const part = inventory().save(input, req.user.email || req.user.id, job.price);
        res.json(part);
      });
    }
    res.json(inventory().save(input, req.user.email || req.user.id));
  });
  return { close: () => store?.close(), lines: id => inventory().lines(id) };
}

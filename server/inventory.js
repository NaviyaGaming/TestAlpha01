import { toCsv } from './logic.js';

// Stock and job-billing rules live in supabase/migrations/006_inventory.sql (inventory_save), so check and write share one transaction.
export class InventoryError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const must = ({ data, error }) => {
  if (error) throw /^IV\d{3}$/.test(error.code) ? new InventoryError(error.message, Number(error.code.slice(2))) : error;
  return data;
};

// Embed in a bookings select; jobLines turns it into the open invoice lines (prices in cents).
export const JOB_PARTS = 'job_parts(issue, part, quantity, unit_price, part_movements(sku, name))';
export const jobLines = (rows = []) => rows.filter(r => r.quantity > 0).sort((a, b) => a.issue - b.issue)
  .map(r => ({ issue: r.issue, part: r.part, sku: r.part_movements.sku, name: r.part_movements.name, quantity: r.quantity, unitPrice: r.unit_price }));

export function inventoryStore(db) {
  return {
    save: async (input, actor) => must(await db.rpc('inventory_save', { p_input: input, p_actor: actor })),
    import: async (rows, actor) => must(await db.rpc('inventory_import', { p_rows: rows, p_actor: actor })),
    // ponytail: one request, capped by the project's API max rows (1000 by default); page with .range() if the shop outgrows it.
    parts: async () => must(await db.from('parts').select('*')).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.sku.localeCompare(b.sku)),
    history: async (part, job, before) => {
      let q = db.from('part_movements').select('*').order('id', { ascending: false }).limit(100);
      if (part > 0) q = q.eq('part', part);
      if (job > 0) q = q.eq('job', job);
      if (before > 0) q = q.lt('id', before);
      return must(await q);
    },
  };
}

// One API instance handles a job at a time. Avoid interleaving a payment,
// cancellation or status transition with a parts change on the same job.
// Also takes a customer's id, so one customer's bookings are saved one at a time.
// ponytail: in-process lock, move it into SQL (lock the booking row) if the API ever runs more than one instance.
const changing = new Set();
export async function withJobLock(id, operation) {
  const key = Number(id) || id;
  if (changing.has(key)) throw new InventoryError('This job is being updated. Please retry.', 409);
  changing.add(key);
  try { return await operation(); }
  finally { changing.delete(key); }
}

export function mountInventory(app, admin, getBooking, db) {
  const inventory = inventoryStore(db);
  const path = '/api/admin/inventory';
  app.get(path, admin, async (req, res) => res.json(await inventory.parts()));
  app.get(path + '/history', admin, async (req, res) => {
    const { part, job, before } = req.query;
    res.json(await inventory.history(Number(part), Number(job), Number(before)));
  });
  app.get(path + '/export.csv', admin, async (req, res) => {
    const rows = (await inventory.parts()).map(p => [p.sku, p.name, p.category, p.supplier, p.location,
      p.stock, p.minimum, p.cost / 100, p.price / 100, p.archived ? 'Archived' : 'Active']);
    res.type('csv').attachment('inventory.csv').send(toCsv([
      ['SKU', 'Name', 'Category', 'Supplier', 'Shelf', 'In stock', 'Minimum', 'Cost (Rs)', 'Selling price (Rs)', 'Status'], ...rows]));
  });
  app.post(path, admin, async (req, res) => {
    const input = req.body || {};
    const actor = req.user.email || req.user.id;
    if (['issue', 'return'].includes(input.kind) && input.job) {
      if (!['number', 'string'].includes(typeof input.job) || !Number.isSafeInteger(Number(input.job)) || !/^[1-9]\d*$/.test(String(input.job))) throw new InventoryError('Enter the numeric job ID.');
      return withJobLock(input.job, async () => {
        const job = await getBooking(Number(input.job));
        if (job.paid_at || job.status === 'Cancelled' || (input.kind === 'issue' && job.status === 'Completed'))
          throw new InventoryError('Cannot change parts on a paid or cancelled job, or issue parts after completion.');
        res.json(await inventory.save(input, actor));
      });
    }
    res.json(await inventory.save(input, actor));
  });
}

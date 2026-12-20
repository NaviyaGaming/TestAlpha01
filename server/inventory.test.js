import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { paymentFields, presentBooking, quote } from './booking-items.js';
import { mountInventory, InventoryError, openInventory, withJobLock } from './inventory.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const filter = { kind: 'create', sku: 'of-001', name: 'Oil filter', category: 'Filters',
  cost: '325.45', price: '500', stock: 10, minimum: 3 };
const change = (p, kind, quantity, job) => ({ id: p.id, version: p.version, kind, quantity, job });

test('stock changes survive a restart and a stale update cannot oversell', t => {
  const dir = mkdtempSync(join(tmpdir(), 'torque-stock-'));
  const path = join(dir, 'test.sqlite');
  let db = openInventory(path);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const part = db.save(filter, 'A');
  assert.equal(part.cost, 32545);
  assert.throws(() => db.save({ ...filter, sku: ' OF-001 ' }, 'A'), /already exists/);
  const issued = db.save(change(part, 'issue', 8, 11), 'A');
  assert.throws(() => db.save(change(part, 'issue', 1, 12), 'B'), /changed/);
  assert.throws(() => db.save(change(issued, 'issue', 3, 12), 'B'), /Not enough/);
  db.close();
  db = openInventory(path);
  assert.equal(db.parts()[0].stock, 2);
  assert.equal(db.history(0, 0, 999).length, 2);
});

test('returns are limited per job and preserve the original SKU in history', t => {
  const db = openInventory(':memory:');
  t.after(() => db.close());
  const part = db.save(filter, 'A');
  const issued = db.save(change(part, 'issue', 5, 44), 'A');
  assert.throws(() => db.save(change(issued, 'return', 1, 45), 'B'), /Cannot return/);
  const returned = db.save(change(issued, 'return', 2, 44), 'B');
  assert.throws(() => db.save(change(returned, 'return', 4, 44), 'B'), /Cannot return/);
  const edited = db.save({ ...filter, ...change(returned, 'edit'), sku: 'of-002' }, 'B');
  assert.equal(edited.stock, 7);
  assert.equal(db.history(part.id, 44, 999)[0].sku, 'OF-001');
  assert.deepEqual(db.history(part.id, 44, 999).map(r => r.delta), [2,-5]);
});

test('recount requires a reason, archive requires zero stock and restore keeps history', t => {
  const db = openInventory(':memory:');
  t.after(() => db.close());
  const part = db.save(filter, 'A');
  assert.throws(() => db.save(change(part, 'archive'), 'A'), /empty/);
  assert.throws(() => db.save(change(part, 'count', 0), 'A'), /reason/);
  assert.throws(() => db.save(change(part, 'receive', -1), 'A'), /whole/);
  const empty = db.save({ ...change(part, 'count', 0), note: 'Shelf count' }, 'A');
  const archived = db.save(change(empty, 'archive'), 'A');
  assert.throws(() => db.save(change(archived, 'receive', 2), 'A'), /Restore/);
  const restored = db.save(change(archived, 'restore'), 'A');
  assert.equal(db.save(change(restored, 'receive', 2), 'A').stock, 2);
  assert.equal(db.history(part.id, 0, 999).length, 5);
});

test('job issue endpoint accepts numeric form input and refuses closed jobs', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'torque-api-'));
  const file = join(dir, 'inventory.sqlite');
  const app = express();
  app.use(express.json());
  const { close } = mountInventory(app, (req, res, next) => { req.user = { id: 'test' }; next(); },
    async id => ({ status: id === 3 ? 'Completed' : 'In Progress' }), file);
  app.use((err, req, res, next) => res.status(err instanceof InventoryError ? err.status : 500).json({ error: err.message }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); close(); rmSync(dir, { recursive: true, force: true }); });
  await new Promise(resolve => server.once('listening', resolve));
  const post = body => fetch('http://127.0.0.1:' + server.address().port + '/api/admin/inventory', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const part = await (await post(filter)).json();
  assert.equal((await post(change(part, 'issue', '3', '3'))).status, 400);
  const result = await post(change(part, 'issue', '3', '12'));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).stock, 7);
});

test('job issues and returns use original selling prices and freeze the paid total', t => {
  const db = openInventory(':memory:');
  t.after(() => db.close());
  const service = quote([
    { id: 1, service_name: 'Inspection', price: 5000.10, est_time: '1 Hour' },
    { id: 2, service_name: 'Wash', price: 500, est_time: '30 min' },
  ]);
  const part = db.save(filter, 'A');
  const first = db.save(change(part, 'issue', 3, 11), 'A');
  const original = db.lines(11)[0];
  const edited = db.save({ ...filter, ...change(first, 'edit'), price: '650.25', name: 'New filter' }, 'A');
  const second = db.save(change(edited, 'issue', 1, 11), 'A');
  assert.equal(second.stock, 6);
  assert.throws(() => db.save({ ...change(second, 'return', 4, 11), issue: original.issue }, 'A'), /no longer/);
  const back = db.save({ ...change(second, 'return', 1, 11), issue: original.issue }, 'A');
  assert.equal(back.stock, 7);
  const bill = presentBooking(service, db.lines(11));
  assert.deepEqual(bill.parts.map(p => [p.name, p.quantity, p.unitPrice, p.amount]),
    [['Oil filter', 2, 500, 1000], ['New filter', 1, 650.25, 650.25]]);
  assert.equal(bill.price, 7150.35);
  assert.equal(bill.partsTotal, 1650.25);
  assert.equal(bill.serviceTotal, 5500.10);
  assert.equal('cost' in bill.parts[0], false);
  const paid = presentBooking({ ...service, ...paymentFields(bill) });
  assert.deepEqual(paid.parts, bill.parts);
  assert.deepEqual(paid.items, bill.items);
  assert.equal(paid.price, bill.price);
  assert.deepEqual(db.lines(99), []);
});

test('a job cannot accept a second change while payment is being recorded', async () => {
  await withJobLock(17, async () => {
    await assert.rejects(withJobLock('17', async () => {}), /being updated/);
    await withJobLock(18, async () => {});
  });
  await withJobLock(17, async () => {});
});

// Stock and billing rules run inside Supabase (006_inventory.sql); these cover the API layer, invoice maths and CSV import parsing.
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { paymentFields, presentBooking, quote } from './booking-items.js';
import { mountInventory, InventoryError, withJobLock, jobLines } from './inventory.js';
import { partsFromCsv } from './import-parts.js';

test('parts list CSV reads quoted cells, any column order and Excel BOM', () => {
  const csv = '\uFEFFName,SKU,Category,Supplier,Shelf,In stock,Minimum,Cost (Rs),Selling price (Rs),Status\r\n' +
    '"Filter, oil ""large""",OF-001,Filters,,A1, 10 ,3,325.45,500,Active\r\n\r\n';
  assert.deepEqual(partsFromCsv(csv), [{ sku: 'OF-001', name: 'Filter, oil "large"', category: 'Filters',
    supplier: '', location: 'A1', stock: '10', minimum: '3', cost: '325.45', price: '500' }]);
  assert.throws(() => partsFromCsv('SKU,Name\nA,B'), /Missing column: Category/);
});

test('job issue endpoint refuses closed jobs and passes database rule errors through', async t => {
  const calls = [];
  const db = { rpc: async (fn, args) => {
    calls.push(args.p_input);
    return args.p_input.quantity === '99'
      ? { error: { code: 'IV409', message: 'Not enough stock.' } } : { data: { id: 1, stock: 7 } };
  } };
  const app = express();
  app.use(express.json());
  mountInventory(app, (req, res, next) => { req.user = { id: 'test' }; next(); },
    async id => ({ status: id === 3 ? 'Completed' : 'In Progress' }), db);
  app.use((err, req, res, next) => res.status(err instanceof InventoryError ? err.status : 500).json({ error: err.message }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  const post = body => fetch('http://127.0.0.1:' + server.address().port + '/api/admin/inventory', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const issue = (quantity, job) => ({ kind: 'issue', id: 1, version: 1, quantity, job });
  assert.equal((await post(issue('3', '3'))).status, 400);
  assert.equal(calls.length, 0);
  const ok = await post(issue('3', '12'));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).stock, 7);
  const short = await post(issue('99', '12'));
  assert.equal(short.status, 409);
  assert.equal((await short.json()).error, 'Not enough stock.');
});

test('open invoice lines keep their issue-day price and name, and paying freezes the total', () => {
  const service = quote([
    { id: 1, service_name: 'Inspection', price: 5000.10, est_time: '1 Hour' },
    { id: 2, service_name: 'Wash', price: 500, est_time: '30 min' },
  ]);
  // Rows as a bookings select embeds them (JOB_PARTS); a fully returned line has quantity 0.
  const rows = [
    { issue: 9, part: 1, quantity: 1, unit_price: 65025, part_movements: { sku: 'OF-001', name: 'New filter' } },
    { issue: 4, part: 1, quantity: 2, unit_price: 50000, part_movements: { sku: 'OF-001', name: 'Oil filter' } },
    { issue: 6, part: 2, quantity: 0, unit_price: 100, part_movements: { sku: 'X', name: 'Returned' } },
  ];
  const bill = presentBooking(service, jobLines(rows));
  assert.deepEqual(bill.parts.map(p => [p.issue, p.name, p.quantity, p.unitPrice, p.amount]),
    [[4, 'Oil filter', 2, 500, 1000], [9, 'New filter', 1, 650.25, 650.25]]);
  assert.equal(bill.price, 7150.35);
  assert.equal(bill.partsTotal, 1650.25);
  assert.equal(bill.serviceTotal, 5500.10);
  const paid = presentBooking({ ...service, ...paymentFields(bill) });
  assert.deepEqual(paid.parts, bill.parts);
  assert.deepEqual(paid.items, bill.items);
  assert.equal(paid.price, bill.price);
  assert.deepEqual(jobLines(undefined), []);
});

test('a job cannot accept a second change while payment is being recorded', async () => {
  await withJobLock(17, async () => {
    await assert.rejects(withJobLock('17', async () => {}), /being updated/);
    await withJobLock(18, async () => {});
  });
  await withJobLock(17, async () => {});
});

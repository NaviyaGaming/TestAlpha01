// Runs the real API (index.js) against fake-supabase.js: who may book, move and cancel, and when.
process.env.TZ = 'Asia/Colombo'; // same as the API's default SHOP_TZ
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fakeSupabase, token } from './fake-supabase.js';
import { SLOTS, MAX_UPCOMING, MAX_DAYS_AHEAD } from './logic.js';

const ymd = offset => new Date(Date.now() + offset * 864e5).toLocaleDateString('en-CA');
// The nth working day from tomorrow, so no test lands on a Sunday or a slot that has started.
const openDay = n => { for (let i = 1; ; i++) if (new Date(ymd(i) + 'T00:00:00').getDay() !== 0 && n-- === 0) return ymd(i); };

const person = (id, role, email = id + '@example.org') => ({ id, role, name: id, email, phone: '0770000000', mechanic_id: role === 'mechanic' ? 1 : null });
const car = (id, user_id) => ({ id, user_id, type: 'car', make: 'Toyota', model: 'Corolla', year: 2016, plate_no: 'CAB-452' + id, fuel: 'Petrol', color: null, mileage: 60000 });
const booking = (id, more) => ({ id, user_id: 'amal', vehicle_id: 1, vehicle_details: '2016 Toyota Corolla · Car · CAB-4521 · Petrol', service_name: 'Oil & Filter Change',
  est_time: '1 Hour', price: 7500, status: 'Booked', paid_at: null, mechanic_ids: [], assigned_mechanic_id: null, vehicle_mileage: 60000, workshop: {},
  booking_date: openDay(0), booking_time: SLOTS[0], created_at: '2026-12-01T00:00:00Z', ...more });
const service = { id: 3, model: null, service_name: 'Oil & Filter Change', description: '', price: 7500, est_time: '1 Hour' };
const quoted = [{ service_name: service.service_name, price: service.price, est_time: service.est_time }];

const fake = fakeSupabase({});
let database, api, base;
before(async () => {
  database = await fake.listen();
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  // A clean environment: no SMTP settings, so nothing can be emailed, and never the real .env.
  api = spawn(process.execPath, ['index.js'], { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'inherit'], env: {
    SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, PORT: port, SUPABASE_URL: 'http://127.0.0.1:' + database.address().port, SUPABASE_SERVICE_ROLE_KEY: 'test',
  } });
  await once(api.stdout, 'data');
  base = `http://localhost:${port}/api`;
});
after(() => { api.kill(); database.close(); });
beforeEach(() => {
  for (const k of Object.keys(fake.tables)) delete fake.tables[k];
  Object.assign(fake.tables, {
    profiles: [person('amal', 'customer'), person('nisha', 'customer'), person('desk', 'staff'), person('boss', 'admin'), person('saman', 'mechanic')],
    vehicles: [car(1, 'amal'), car(2, 'nisha')], service_packages: [service], bookings: [booking(1)], blocked_dates: [], mechanics: [{ id: 1, name: 'Saman', is_available: true }],
  });
});

async function call(who, method, path, body) {
  const res = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token(who), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  const json = await res.json();
  return { status: res.status, error: json.error, json };
}
const job = (id = 1) => fake.tables.bookings.find(b => b.id === id);
const online = (date, time = SLOTS[1]) => ({ service_ids: [3], quoted, vehicle: '2016 Toyota Corolla · Car · CAB-4521 · Petrol', vehicle_id: 1, mileage: 60000,
  spec: { type: 'car', model: 'Corolla', fuel: 'Petrol', plate: 'CAB-4521' }, date, time });

test('a booking can be cancelled before drop-off but not once the vehicle is in the workshop', async () => {
  assert.equal((await call('amal', 'POST', '/bookings/1/cancel')).status, 200);
  assert.equal(job().status, 'Cancelled');
  for (const status of ['Vehicle Received', 'In Progress', 'Ready for Pickup']) {
    job().status = status;
    for (const who of ['amal', 'desk']) {
      const res = await call(who, 'POST', '/bookings/1/cancel');
      assert.equal(res.status, 400);
      assert.match(res.error, /checked in/);
    }
    assert.equal(job().status, status, 'the vehicle stays on the staff board');
  }
});

test('only the customer or the front desk can cancel or move a booking', async () => {
  const move = { date: openDay(1), time: SLOTS[2], previousDate: job().booking_date, previousTime: job().booking_time };
  for (const who of ['nisha', 'saman']) {
    assert.equal((await call(who, 'POST', '/bookings/1/cancel')).status, 404);
    assert.equal((await call(who, 'PATCH', '/bookings/1/reschedule', move)).status, 404);
  }
  assert.equal(job().status, 'Booked');
  assert.equal((await call('desk', 'PATCH', '/bookings/1/reschedule', move)).status, 200);
  assert.deepEqual([job().booking_date, job().booking_time, job().user_id], [move.date, move.time, 'amal']);
  assert.equal((await call('desk', 'PATCH', '/bookings/1/reschedule', { ...move, time: SLOTS[3] })).status, 409, 'someone moved it since the page loaded');
  assert.equal((await call('boss', 'POST', '/bookings/1/cancel')).status, 200);
});

test('the front desk marks a no-show, only after the appointment started, and it frees the slot', async () => {
  assert.match((await call('desk', 'POST', '/bookings/1/cancel', { noShow: true })).error, /hasn’t started/);
  job().booking_date = ymd(-1);
  assert.equal((await call('amal', 'POST', '/bookings/1/cancel', { noShow: true })).status, 403);
  assert.equal(job().status, 'Booked');
  assert.equal((await call('desk', 'POST', '/bookings/1/cancel', { noShow: true })).status, 200);
  assert.equal(job().status, 'Cancelled');
  const [row] = (await call('desk', 'GET', '/admin/bookings?status=Cancelled')).json;
  assert.equal(row.noShow, true);
  assert.equal('workshop' in row, false, 'internal notes stay internal');
});

test('the front desk books for a caller, in the caller’s name', async () => {
  const visit = { vehicle_id: 2, service_ids: [3], quoted, date: openDay(1), time: SLOTS[0] };
  for (const who of ['amal', 'saman']) assert.equal((await call(who, 'POST', '/admin/bookings', visit)).status, 403);
  const res = await call('desk', 'POST', '/admin/bookings', visit);
  assert.equal(res.status, 201);
  const made = job(res.json.id);
  assert.deepEqual([made.user_id, made.vehicle_id, made.vehicle_details, made.vehicle_mileage, made.price],
    ['nisha', 2, '2016 Toyota Corolla · Car · CAB-4522 · Petrol', 60000, 7500]);
  assert.equal((await call('desk', 'POST', '/admin/bookings', visit)).status, 409, 'the slot is taken');
  assert.equal((await call('desk', 'POST', '/admin/bookings', { ...visit, vehicle_id: 99 })).status, 404);
});

test('a customer can only hold a few upcoming bookings, even when they all arrive at once', async () => {
  const tries = await Promise.all([1, 2, 3, 4, 5].map(n => call('amal', 'POST', '/bookings', online(openDay(n)))));
  for (let n = 1; n <= 5; n++) await call('amal', 'POST', '/bookings', online(openDay(n), SLOTS[2]));
  const held = fake.tables.bookings.filter(b => b.user_id === 'amal');
  assert.equal(held.length, MAX_UPCOMING);
  assert.ok(tries.some(t => t.status === 201) && tries.some(t => t.status === 409));
  assert.match((await call('amal', 'POST', '/bookings', online(openDay(6)))).error, /already have 3 upcoming/);
  assert.equal((await call('desk', 'POST', '/admin/bookings', { vehicle_id: 1, service_ids: [3], quoted, date: openDay(6), time: SLOTS[0] })).status, 201, 'the front desk can add one more');
  held[0].status = 'Cancelled';
  held[1].status = 'Cancelled';
  assert.equal((await call('amal', 'POST', '/bookings', online(openDay(7)))).status, 201);
});

test('nobody books past the last open day, and the calendar says which day that is', async () => {
  const far = ymd(MAX_DAYS_AHEAD + 7);
  assert.match((await call('amal', 'POST', '/bookings', online(far))).error, /60 days ahead/);
  const { json } = await call('amal', 'GET', '/availability?month=' + ymd(0).slice(0, 7));
  assert.equal(json.until, ymd(MAX_DAYS_AHEAD));
});

test('the home page gets the saved contact details without signing in', async () => {
  fake.tables.business = [{ id: 1, name: 'Kandy Auto Care', address: '12 Peradeniya Road', phone: '0812000000', email: '' }];
  const res = await fetch(base + '/business');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).phone, '0812000000');
});

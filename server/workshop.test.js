import test from 'node:test';
import assert from 'node:assert/strict';
import { presentBooking } from './booking-items.js';
import { billing, catalogue, jobFrom, parseVehicle, statusOf } from './workshop.js';
import { QC_CHECKS, applyAction, checkIn, freeTag, neededSkills, nextServiceAt, pointsOf, rankMechanics, total } from './workshop-rules.js';
import { cleanMarks } from './vehicle-parts.js';

const work = catalogue([
  { id: 3, model: null, service_name: 'Oil & Filter Change', price: 7500, est_time: '1 Hour' },
  { id: 4, model: null, service_name: 'Brake Inspection & Service', price: 10000, est_time: '2 Hours' },
  { id: 6, model: null, service_name: 'Battery & Electrical Check', price: 4500.5, est_time: '1 Hour' },
]);
const mech = (id, name, skills, more) => ({ id, role: 'mechanic', name, skills, active: true, busy: false, ...more });
const users = [mech(1, 'Saman', ['Periodic service']), mech(2, 'Kasun', ['Brakes']), mech(3, 'Nimal', ['Brakes'], { busy: true }), mech(4, 'Sunil', ['Brakes'], { active: false })];
const ctx = { by: 'Dilini', now: Date.UTC(2026, 11, 28), work, users, tag: 2, lastOdo: 1000 };
const booking = more => ({ id: 9, user_id: 'u', vehicle_id: null, vehicle_details: '2025 Toyota Allion · Car · CCC-1234 · Petrol · White', service_name: 'Oil & Filter Change',
  est_time: '1 Hour', price: 7000, status: 'Booked', paid_at: null, mechanic_ids: [], vehicle_mileage: 5000, booking_date: '2026-12-28', booking_time: '01:00 PM - 03:00 PM', created_at: '2026-12-20T00:00:00Z', ...more });
const view = b => jobFrom(b, presentBooking(b), work);
const drop = { type: 'service', refs: [3], concerns: [], odo: 5100, fuel: 2, damage: {}, belongings: ['Documents', 'Made up'], mechanicIds: [1] };
const act = (job, action, body) => applyAction(job, action, body, ctx);

test('a job runs from drop-off to handover, and only approved work is billed', () => {
  const job = view(booking());
  checkIn(job, drop, ctx);
  assert.equal(statusOf(job), 'Vehicle Received');
  assert.equal(job.tasks[0].price, 7000, 'the customer keeps the price they booked at');
  assert.deepEqual(job.checkIn.belongings, ['Documents']);

  assert.throws(() => act(job, 'inspected'), /every inspection point/);
  act(job, 'rate', { checks: Object.fromEntries(pointsOf(job).map(c => [c.name, 'ok'])) });
  act(job, 'recommend', { ref: 4, on: true });
  act(job, 'recommend', { ref: 6, on: true });
  assert.throws(() => act(job, 'recommend', { ref: 3, on: true }), /already agreed/);
  act(job, 'inspected');
  assert.equal(job.stage, 'approval');

  const [, brakes, battery] = job.tasks;
  assert.throws(() => act(job, 'answer', { answers: { [brakes.id]: 'approved' } }), /every item/);
  act(job, 'answer', { answers: { [brakes.id]: 'declined', [battery.id]: 'approved' } });
  assert.equal(statusOf(job), 'In Progress');
  assert.equal(total(job), 11500.5);
  assert.deepEqual([billing(job).service_name, billing(job).price], ['Oil & Filter Change + Battery & Electrical Check', 11500.5]);

  act(job, 'hold', { reason: 'Waiting for parts' });
  assert.equal(statusOf(job), 'Awaiting Parts');
  assert.throws(() => act(job, 'finish'), /Tick all/);
  assert.throws(() => act(job, 'tick', { line: brakes.id, done: true }), /no longer/, 'declined work can’t be done');
  for (const t of [job.tasks[0], battery]) act(job, 'tick', { line: t.id, done: true });
  act(job, 'finish');
  act(job, 'sendback', { reasons: ['Not cleaned'] });
  assert.equal(job.stage, 'work');
  act(job, 'finish');
  assert.throws(() => act(job, 'pass'), /every check/);
  for (const check of QC_CHECKS) act(job, 'qc', { check, on: true });
  act(job, 'pass');
  assert.throws(() => act(job, 'handover', { method: 'Cash', plan: 0, total: 1 }), /total changed/);
  act(job, 'handover', { method: 'Cash', plan: 0, total: 11500.5 });
  assert.equal(statusOf(job), 'Completed');
  assert.equal(job.handover.km, 10100);
});

test('drop-off refuses bad readings, unknown services and mechanics who can’t take the job', () => {
  const tryIt = body => () => checkIn(view(booking()), { ...drop, ...body }, ctx);
  assert.throws(tryIt({ odo: 900 }), /odometer/);
  assert.throws(tryIt({ refs: [999] }), /no longer offered/);
  assert.throws(tryIt({ refs: [] }), /at least one service/);
  assert.throws(tryIt({ mechanicIds: [3] }), /on another job/);
  assert.throws(tryIt({ mechanicIds: [4] }), /no longer available/);
  assert.throws(() => act(view(booking()), 'pass'), /moved on/);
});

test('bookings from before the workshop app still show, and a status set elsewhere wins', () => {
  const old = view(booking({ status: 'Awaiting Parts' }));
  assert.deepEqual([old.stage, old.hold, old.tasks[0].ref, old.vehicleId], ['work', 'Waiting for parts', 3, 'b9']);
  const done = view(booking({ status: 'Completed', paid_at: '2026-12-21T00:00:00Z' }));
  assert.deepEqual([done.stage, done.paid, done.handover.total, done.tasks[0].done], ['delivered', true, 7000, true]);
  const moved = view(booking({ status: 'Ready for Pickup', workshop: { stage: 'work', tasks: [], mechanicIds: [2] } }));
  assert.deepEqual([moved.stage, moved.mechanicIds], ['ready', [2]]);
});

test('vehicles are read back from both kinds of booking text', () => {
  assert.deepEqual(parseVehicle('2024 Land Rover Defender · SUV · cab 2005 · Diesel · Black'),
    { year: 2024, make: 'Land Rover', model: 'Defender', type: 'suv', plate: 'CAB-2005', fuel: 'Diesel', color: 'Black' });
  const { make, model, plate } = parseVehicle('2026 Mercedes-Benz S-Class');
  assert.deepEqual([make, model, plate], ['Mercedes-Benz', 'S-Class', null]);
});

test('mechanics rank free first, then by skill; tags reuse the lowest free number', () => {
  const skills = neededSkills({ tasks: [], concerns: ['Brake noise or weak brakes'] });
  assert.deepEqual(rankMechanics(users, skills).map(r => r.m.name), ['Kasun', 'Saman', 'Nimal']);
  assert.equal(freeTag([1, null, 3]), 2);
  assert.equal(new Date(nextServiceAt(80000, { km: 5000, months: 6 }, new Date(2026, 0, 15).getTime()).date).getMonth(), 6);
});

test('check-in keeps only marks this vehicle can have', () => {
  const job = view(booking());
  const damage = { 'Left front door': ['dent', 'scratch', 'leak'], Tailgate: ['dent'], 'Spare wheel': 'missing', Wing: ['dent'], constructor: ['dent'], Radiator: [], Bonnet: null };
  checkIn(job, { ...drop, damage }, { ...ctx, vehicle: { type: 'car', fuel: 'Petrol' } });
  assert.deepEqual(job.checkIn.damage, { 'Left front door': ['scratch', 'dent'], 'Spare wheel': ['missing'] });
  for (const bad of [null, 'x', 5, ['dent']]) assert.deepEqual(cleanMarks(bad), {});
});

test('the vehicle is classified at check-in, staff can correct it, and the inspection follows from it', () => {
  const inspect = (vehicle, set) => { const job = view(booking()); checkIn(job, { ...drop, set }, { ...ctx, vehicle }); return job; };
  const names = job => pointsOf(job).map(c => c.name);
  const leaf = inspect({ make: 'Nissan', model: 'Leaf', year: 2018, type: 'car', fuel: 'Electric' });
  assert.ok(names(leaf).includes('Drive battery health') && !names(leaf).includes('Engine oil'));
  assert.throws(() => act(leaf, 'rate', { checks: { 'Engine oil': 'ok' } }), /Unknown inspection point/);

  const montero = { make: 'Mitsubishi', model: 'Montero', year: 2012, type: 'suv', fuel: 'Petrol' };
  assert.equal(inspect(montero).checkIn.profile.engine, 'v6');
  const fixed = inspect(montero, { engine: 'i4', drive: 'nonsense', frame: true });
  assert.deepEqual([fixed.checkIn.profile.engine, fixed.checkIn.profile.set], ['i4', { engine: 'i4' }]);

  // A job that was already in the workshop when this was added keeps the points it started with.
  const before = inspect(montero);
  delete before.checkIn.profile;
  assert.equal(names(before).length, 14);
});

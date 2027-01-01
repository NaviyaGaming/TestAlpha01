import test from 'node:test';
import assert from 'node:assert/strict';
import { dateError, lastBookingDay, realEmail, nextServiceMileage, money, toCsv, monthRange, slotStarted } from './logic.js';

test('dateError', () => {
  assert.equal(dateError('2026-12-17', '2026-12-16'), null);          // Thursday
  assert.equal(dateError('2026-12-16', '2026-12-16'), null);          // today is fine
  assert.match(dateError('2026-12-15', '2026-12-16'), /past/);
  assert.match(dateError('2026-12-20', '2026-12-16'), /Sunday/);      // 2026-12-20 is a Sunday
  assert.match(dateError('2026-02-30', '2026-01-01'), /Invalid/);
  assert.match(dateError('17/12/2026', '2026-01-01'), /Invalid/);
  assert.equal(lastBookingDay('2026-12-16'), '2027-02-14');
  assert.equal(dateError('2027-02-13', '2026-12-16'), null);          // a Saturday, still inside 60 days
  assert.match(dateError('2027-02-15', '2026-12-16'), /60 days ahead/);
});

test('realEmail hides only the walk-in placeholder', () => {
  assert.equal(realEmail('walk-in-1a2b3c4d@walk-in.invalid'), '');
  assert.equal(realEmail('sam@example.org'), 'sam@example.org');
  assert.equal(realEmail(null), '');
});

test('nextServiceMileage', () => {
  assert.equal(nextServiceMileage('Oil Change', 40000), 45000);
  assert.equal(nextServiceMileage('Brake Service', '1000'), 21000);
  assert.equal(nextServiceMileage('Wheel Alignment & Balancing', 0), 15000);
  assert.equal(nextServiceMileage('Full Service', null), 10000);
});

test('money', () => assert.equal(money(25000), 'Rs. 25,000.00'));

test('toCsv escapes quotes and formulas', () => {
  assert.equal(toCsv([['a"b', '=SUM(A1)', null]]), '"a""b","\'=SUM(A1)",""\r\n');
});

test('monthRange', () => {
  assert.deepEqual(monthRange('2026-02'), ['2026-02-01', '2026-03-01']);
  assert.deepEqual(monthRange('2026-12'), ['2026-12-01', '2027-01-01']);
  assert.equal(monthRange('2026-13'), null);
  assert.equal(monthRange(undefined), null);
});

test('slotStarted', () => {
  const now = new Date(2026, 11, 16, 12, 30); // Dec 16, 12:30 local
  assert.equal(slotStarted('2026-12-16', '11:00 AM - 01:00 PM', now), true);
  assert.equal(slotStarted('2026-12-16', '01:00 PM - 03:00 PM', now), false);
  assert.equal(slotStarted('2026-12-17', '09:00 AM - 11:00 AM', now), false);
});

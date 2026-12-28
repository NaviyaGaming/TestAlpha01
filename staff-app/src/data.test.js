// The workshop rules are tested with the API: npm --prefix server test
import test from 'node:test';
import assert from 'node:assert/strict';
import { money, normalizePlate, samePhone, validPlate } from './data.js';

test('helpers', () => {
  assert.equal(normalizePlate(' cab 4521 '), 'CAB-4521');
  assert.equal(validPlate('CAB-45'), null);
  assert.equal(money(7500), 'Rs 7,500');
  assert.equal(money(1300.5), 'Rs 1,300.50');
  assert.ok(samePhone('+94 77 123 4567', '0771234567'));
  assert.ok(!samePhone('', ''), 'two missing numbers are not the same customer');
});

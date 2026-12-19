import test from 'node:test';
import assert from 'node:assert/strict';
import { servicesFor, starterServices } from './catalogue.js';

test('model prices override general equivalents without hiding unrelated services', () => {
  const rows = [
    { model: 'Corolla', service_name: 'Oil Change', price: 5000 },
    { model: 'Prius', service_name: 'Oil Change', price: 5500 },
    { service_name: 'Oil & Filter Change', price: 7500 },
    { service_name: 'Wash & Wax', price: 5500 },
  ];
  for (const input of [rows, [...rows].reverse()]) {
    const list = servicesFor(input, { model: ' corolla ' });
    assert.deepEqual(list.map(s => s.price), [5000, 5500]);
    assert.equal(servicesFor(input, { model: 'Fit' })[0].price, 7500);
  }
});

test('fuel and vehicle changes narrow the catalogue', () => {
  const names = (type, fuel) => servicesFor(starterServices, { type, fuel }).map(s => s.service_name);
  const ev = names('car', 'Electric');
  assert.ok(ev.includes('Charging Port Diagnostic'));
  assert.ok(!ev.includes('Spark Plug Inspection'));
  assert.ok(!ev.includes('Chain Cleaning & Adjustment'));
  const bike = names('motorcycle', 'Petrol');
  assert.ok(bike.includes('Chain Cleaning & Adjustment'));
  assert.ok(!bike.includes('Charging Port Diagnostic'));
  assert.ok(!bike.includes('AC Service'));
});

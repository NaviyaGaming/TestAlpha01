import test from 'node:test';
import assert from 'node:assert/strict';
import { servicesFor, starterServices, vehicleError, normalizePlate } from './catalogue.js';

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

test('only serviced vehicles pass and bikes skip car-only work', () => {
  assert.equal(vehicleError({ type: 'car', model: 'A3', fuel: 'Petrol', year: 2020 }), '');
  assert.match(vehicleError({ type: 'tractor', model: '135', fuel: 'Diesel' }), /only service cars/);
  assert.match(vehicleError({ type: 'car', model: 'A3', fuel: 'Petrol', year: 1234 }), /year/);
  assert.match(vehicleError({ type: 'car', model: 'A3', fuel: '' }), /fuel/);
  const names = (type, fuel) => servicesFor(starterServices, { type, fuel }).map(s => s.service_name);
  const scooter = names('scooter', 'Petrol');
  assert.ok(scooter.includes('Engine Diagnostic'));
  assert.ok(!scooter.includes('Radiator Flush'));
  assert.ok(!scooter.includes('Automatic Transmission Diagnostic'));
  assert.ok(!names('car', 'Petrol').includes('EV Battery Health Report'));
  assert.ok(!names('car', 'Petrol').includes('Diesel Fuel Filter Service'));
});

test('bikes are not serviced and Sri Lankan plates are normalised', () => {
  assert.match(vehicleError({ type: 'motorcycle', model: 'FZ', fuel: 'Petrol' }), /only service cars/);
  const plates = { 'cab 1234': 'CAB-1234', 'wpcab1234': 'WP CAB-1234', 'KA-1234': 'KA-1234',
    '15 ශ්‍රී 1234': '15-1234', '250 sri 1234': '250-1234', 'SRI-1234': 'SRI-1234' };
  for (const [input, out] of Object.entries(plates)) assert.equal(normalizePlate(input), out);
  for (const bad of ['151234', 'AB12345', 'ABCD-1234', '']) assert.equal(normalizePlate(bad), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { quote, presentBooking, bookingItems } from './booking-items.js';
import { invoicePdf } from './docs.js';

const oil = { id: 1, service_name: 'Oil change', est_time: '1 hour', price: 5000.10 };
const wash = { id: 2, service_name: 'Wash', est_time: '30 min', price: 1250.20 };

test('bundle prices and names survive catalogue edits and retain cent precision', () => {
  const items = [{ ...oil }, { ...wash }];
  const saved = quote(items);
  items[0].price = 100;
  items[1].service_name = 'Renamed';
  assert.equal(saved.price, 6250.30);
  assert.deepEqual(presentBooking(saved).items, [oil, wash]);
  assert.equal(presentBooking(saved).est_time, '1 hour + 30 min');
});

test('old bookings still produce one invoice line', () => {
  const old = { service_name: 'Inspection', price: 2000, est_time: null };
  assert.deepEqual(bookingItems(old), [old]);
  assert.equal(quote([oil]).est_time, oil.est_time);
});

test('long invoices paginate', async () => {
  const pdf = await invoicePdf({ ...quote(Array(40).fill(oil)), id: 1, created_at: '2026-01-01',
    booking_date: '2026-01-02', booking_time: '09:00 AM', vehicle_details: 'Test car' },
    { name: 'Test', email: 'test@example.org' });
  assert.ok(pdf.toString('latin1').match(/\/Type \/Page\b/g).length > 1);
});

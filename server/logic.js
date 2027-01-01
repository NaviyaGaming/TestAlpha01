// Pure business rules, kept free of I/O so logic.test.js can check them.

export const SLOTS = ['09:00 AM - 11:00 AM', '11:00 AM - 01:00 PM', '01:00 PM - 03:00 PM', '03:00 PM - 05:00 PM'];

export const STATUSES = ['Booked', 'Vehicle Received', 'Awaiting Parts', 'In Progress', 'Ready for Pickup', 'Completed'];
export const MECHANIC_STATUSES = ['Awaiting Parts', 'In Progress', 'Ready for Pickup', 'Completed'];
// Online booking limits, so one person can't fill the calendar. The front desk can book past MAX_UPCOMING.
export const MAX_UPCOMING = 3;
export const MAX_DAYS_AHEAD = 60;
// While a job is in one of these, it holds a mechanic.
export const NEEDS_MECHANIC = ['Vehicle Received', 'Awaiting Parts', 'In Progress'];

// Shop-local calendar date as YYYY-MM-DD (index.js pins TZ to SHOP_TZ).
export const today = () => new Date().toLocaleDateString('en-CA');

export const lastBookingDay = (todayStr = today()) =>
  new Date(Date.parse(todayStr + 'T00:00:00Z') + MAX_DAYS_AHEAD * 864e5).toISOString().slice(0, 10);

// Walk-ins who give no email get a placeholder address on this reserved domain. Never show it or mail it.
export const WALK_IN = '@walk-in.invalid';
export const realEmail = email => (!email || email.endsWith(WALK_IN) ? '' : email);

// Returns an error message, or null if the date can be booked
// (blocked/holiday dates are checked against the DB separately).
export function dateError(date, todayStr = today()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Invalid date.';
  const d = new Date(date + 'T00:00:00Z');
  if (isNaN(d) || d.toISOString().slice(0, 10) !== date) return 'Invalid date.';
  if (date < todayStr) return 'That date is in the past.';
  if (date > lastBookingDay(todayStr)) return `Appointments open ${MAX_DAYS_AHEAD} days ahead. Pick an earlier date.`;
  if (d.getUTCDay() === 0) return 'We are closed on Sundays.';
  return null;
}

export function nextServiceMileage(serviceName, mileage) {
  const s = serviceName.toLowerCase();
  let interval = 10000;
  if (s.includes('oil')) interval = 5000;
  else if (s.includes('brake')) interval = 20000;
  else if (s.includes('tire') || s.includes('wheel')) interval = 15000;
  return (Number(mileage) || 0) + interval;
}

export const money = n => 'Rs. ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Quote every cell; also neutralise spreadsheet formula injection (=, +, -, @).
export function toCsv(rows) {
  const cell = v => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

// True if the slot on that date has already started (shop local time).
export function slotStarted(date, slot, now = new Date()) {
  const [, h, m, ap] = /^(\d{2}):(\d{2}) (AM|PM)/.exec(slot);
  const hour = (+h % 12) + (ap === 'PM' ? 12 : 0);
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, hour, +m) <= now;
}

export const clean = (s, max) => String(s ?? '').trim().slice(0, max);

// 'YYYY-MM' -> ['YYYY-MM-01', first day of next month] for gte/lt queries; null if malformed.
export function monthRange(month) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(month));
  if (!m || +m[2] < 1 || +m[2] > 12) return null;
  return [`${month}-01`, new Date(Date.UTC(+m[1], +m[2], 1)).toISOString().slice(0, 10)];
}

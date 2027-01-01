import { mountInventory, InventoryError, withJobLock, JOB_PARTS, jobLines } from './inventory.js';
import { quote, bookingItems, presentBooking, paymentFields } from './booking-items.js';
import { servicesFor, describeService, vehicleError, normalizePlate, plateHelp } from './catalogue.js';
import express from 'express';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  SLOTS, STATUSES, MECHANIC_STATUSES, NEEDS_MECHANIC, MAX_UPCOMING, WALK_IN,
  dateError, lastBookingDay, realEmail, toCsv, clean, monthRange, slotStarted, today,
} from './logic.js';
import { invoicePdf } from './docs.js';
import { notify } from './email.js';
import { mountWorkshop, vehicleText } from './workshop.js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PORT = 4100, CORS_ORIGINS = '', TRUST_PROXY } = process.env;
// All "today", slot and dashboard dates are the shop's local time, wherever the API is hosted.
process.env.TZ = process.env.SHOP_TZ || 'Asia/Colombo';
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. Copy server/.env.example to server/.env.');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// Unwrap a supabase-js result or throw its error.
const must = ({ data, error }) => { if (error) throw error; return data; };
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new HttpError(status, message); };

const app = express();
app.use(express.json({ limit: '50kb' }));
if (TRUST_PROXY) app.set('trust proxy', 1); // behind Render/Railway etc., so req.ip is the visitor, not the proxy

// ponytail: in-memory per-IP limiter; resets on restart and is per-process. Move to Redis if the API ever runs on several instances.
const hits = new Map();
const rateLimit = (max, windowMs) => (req, res, next) => {
  const key = req.route.path + '|' + req.ip, now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (recent.length >= max) return res.status(429).json({ error: 'Too many messages. Please wait a few minutes and try again.' });
  recent.push(now); hits.set(key, recent);
  if (hits.size > 10000) hits.clear();
  next();
};

// Client and admin apps are deployed separately; allow their origins (dev uses the Vite proxy instead).
const allowed = CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  if (allowed.includes(req.headers.origin)) {
    res.set({ 'Access-Control-Allow-Origin': req.headers.origin, Vary: 'Origin',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE' });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});

// ---------- auth ----------
// The JWT is checked locally against Supabase's cached public signing key (no network trip),
// and profiles are cached briefly, so a logged-in request no longer costs two extra database round trips.
// ponytail: a token stays valid until it expires (~1h) even after sign-out; switch back to getUser() if instant revocation matters.
const profileCache = new Map(); // user id -> { profile, until }
const PROFILE_TTL = 30e3;
const forgetProfiles = () => profileCache.clear(); // call after any role/profile change

async function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) return res.status(401).json({ error: 'Not logged in.' });
  const { data, error } = await db.auth.getClaims(token);
  const id = data?.claims?.sub;
  if (error || !id) return res.status(401).json({ error: 'Session expired. Please log in again.' });
  const hit = profileCache.get(id);
  if (hit && hit.until > Date.now()) req.user = hit.profile;
  else {
    req.user = must(await db.from('profiles').select('*').eq('id', id).maybeSingle());
    if (profileCache.size > 5000) profileCache.clear();
    if (req.user) profileCache.set(id, { profile: req.user, until: Date.now() + PROFILE_TTL });
  }
  if (!req.user) return res.status(401).json({ error: 'Profile not found.' });
  next();
}
const role = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Access denied.' });
const admin = [auth, role('admin')];
// Front-desk staff: bookings, status, payments, calendar and chat; no services, staff or revenue.
const desk = [auth, role('admin', 'staff')];

const lockedJob = handler => (req, res) => withJobLock(req.params.id, () => handler(req, res));

async function getBooking(id) {
  const b = must(await db.from('bookings').select('*, profiles(name, email, phone), ' + JOB_PARTS).eq('id', id).maybeSingle());
  return b || fail(404, 'Booking not found.');
}

// A customer can change their own booking; the front desk can change it for them.
const isDesk = user => ['admin', 'staff'].includes(user.role);
async function customerBooking(req) {
  const b = await getBooking(req.params.id);
  return b.user_id === req.user.id || isDesk(req.user) ? b : fail(404, 'Booking not found.');
}

// ---------- profile ----------
app.get('/api/me', auth, (req, res) => res.json(req.user));

app.put('/api/me', auth, async (req, res) => {
  const { name, phone, address } = req.body;
  const p = must(await db.from('profiles')
    .update({ name: clean(name, 100), phone: clean(phone, 30), address: clean(address, 200) })
    .eq('id', req.user.id).select().single());
  profileCache.delete(req.user.id);
  res.json(p);
});

// ---------- my garage (saved vehicles) ----------
function vehicleFields(body) {
  const v = {
    type: clean(body.type, 20), make: clean(body.make, 60), model: clean(body.model, 60),
    year: parseInt(body.year), plate_no: normalizePlate(clean(body.plate_no, 20)),
    vin: clean(body.vin, 30) || null, color: clean(body.color, 30) || null,
    fuel: clean(body.fuel, 20) || null, transmission: clean(body.transmission, 20) || null,
    mileage: Math.max(0, parseInt(body.mileage) || 0), notes: clean(body.notes, 2000) || null,
  };
  if (!v.type || !v.make || !v.model) fail(400, 'Please select vehicle type, make and model.');
  const problem = vehicleError(v);
  if (problem) fail(400, problem);
  if (!v.plate_no) fail(400, plateHelp);
  return v;
}

// One customer shouldn't save the same plate twice.
async function checkPlate(userId, plate, id, where = 'your garage') {
  let q = db.from('vehicles').select('id').eq('user_id', userId).eq('plate_no', plate);
  if (id) q = q.neq('id', id);
  if (must(await q).length) fail(409, `${plate} is already in ${where}.`);
}

app.get('/api/me/vehicles', auth, async (req, res) =>
  res.json(must(await db.from('vehicles').select('*').eq('user_id', req.user.id).order('created_at'))));

app.post('/api/me/vehicles', auth, async (req, res) => {
  const v = vehicleFields(req.body);
  await checkPlate(req.user.id, v.plate_no);
  res.status(201).json(must(await db.from('vehicles').insert({ ...v, user_id: req.user.id }).select().single()));
});

app.put('/api/me/vehicles/:id', auth, async (req, res) => {
  const fields = vehicleFields(req.body);
  await checkPlate(req.user.id, fields.plate_no, req.params.id);
  const v = must(await db.from('vehicles').update(fields)
    .eq('id', req.params.id).eq('user_id', req.user.id).select().maybeSingle());
  res.json(v || fail(404, 'Vehicle not found.'));
});

app.delete('/api/me/vehicles/:id', auth, async (req, res) => {
  must(await db.from('vehicles').delete().eq('id', req.params.id).eq('user_id', req.user.id));
  res.json({ message: 'Vehicle removed.' });
});

// ---------- catalogue & availability ----------
app.get('/api/services', auth, async (req, res) => {
  const spec = { model: clean(req.query.model, 60), type: clean(req.query.type, 20), fuel: clean(req.query.fuel, 20) };
  const problem = vehicleError(spec);
  if (problem) fail(400, problem);
  const rows = must(await db.from('service_packages').select('*').order('id'));
  res.json(servicesFor(rows, spec));
});

// Announcements and promotions for the customer site (PR, migration 009). Public, newest first.
app.get('/api/announcements', async (req, res) => {
  const day = today();
  const { data, error } = await db.from('announcements').select('id, kind, title, body, ends_on')
    .eq('published', true).lte('starts_on', day).or(`ends_on.is.null,ends_on.gte.${day}`)
    .order('starts_on', { ascending: false }).limit(3);
  res.json(error ? [] : data); // [] until 009_hr_pr.sql is run
});

// Slots taken + blocked dates for one month (YYYY-MM).
app.get('/api/availability', auth, async (req, res) => {
  const [from, to] = monthRange(req.query.month) || fail(400, 'month must be YYYY-MM');
  const [rows, blocked] = (await Promise.all([
    db.from('bookings').select('booking_date, booking_time').neq('status', 'Cancelled').gte('booking_date', from).lt('booking_date', to),
    db.from('blocked_dates').select('date, reason').gte('date', from).lt('date', to),
  ])).map(must);
  const taken = {};
  for (const r of rows) (taken[r.booking_date] ??= []).push(r.booking_time);
  res.json({ taken, blocked, slots: SLOTS, until: lastBookingDay() });
});

// ---------- customer bookings ----------
app.get('/api/me/bookings', auth, async (req, res) => {
  res.json(must(await db.from('bookings').select('*, ratings(id), job_updates(id, message, created_at), ' + JOB_PARTS)
    .eq('user_id', req.user.id).order('created_at', { ascending: false })
    .order('id', { referencedTable: 'job_updates', ascending: false })).map(invoiceFor));
});

function validateSlot(date, time) {
  if (typeof date !== 'string') fail(400, 'Invalid date.');
  if (!SLOTS.includes(time)) fail(400, 'Please pick a valid time slot.');
  const dErr = dateError(String(date));
  if (dErr) fail(400, dErr);
  if (slotStarted(date, time)) fail(400, 'That time slot has already started. Please pick a later one.');
}

app.patch('/api/bookings/:id/reschedule', auth, async (req, res) => {
  const b = await customerBooking(req);
  if (b.status !== 'Booked') fail(409, 'Only booked appointments can be rescheduled.');
  const { date, time, previousDate, previousTime } = req.body;
  validateSlot(date, time);
  if (date === b.booking_date && time === b.booking_time) fail(400, 'Choose a different slot.');
  if (previousDate !== b.booking_date || previousTime !== b.booking_time)
    fail(409, 'This appointment changed. Reopen it and try again.');
  const blocked = must(await db.from('blocked_dates').select('id').eq('date', date));
  if (blocked.length) fail(400, 'The service center is closed that day.');
  const result = await db.from('bookings').update({ booking_date: date, booking_time: time })
    .eq('id', b.id).eq('status', 'Booked')
    .eq('booking_date', b.booking_date).eq('booking_time', b.booking_time).select('*, ' + JOB_PARTS).maybeSingle();
  if (result.error?.code === '23505') fail(409, 'That slot was just taken. Choose another.');
  const updated = must(result) || fail(409, 'This booking changed. Reopen it and try again.');
  void notify('reschedule', updated, b.profiles);
  res.json(invoiceFor(updated));
});

async function createBooking(customer, body) {
  const { service_id, vehicle, vehicle_id, mileage, date, time } = body;
  const vehicleDetails = clean(vehicle, 250) || fail(400, 'Vehicle details are required.');
  const spec = { type: clean(body.spec?.type, 20), model: clean(body.spec?.model, 60), fuel: clean(body.spec?.fuel, 20) };
  const problem = vehicleError(spec);
  if (problem) fail(400, problem);
  if (!normalizePlate(body.spec?.plate)) fail(400, plateHelp);
  const km = Number(mileage);
  if (mileage === '' || mileage == null || !Number.isSafeInteger(km) || km < 0) fail(400, 'Please enter the current mileage.');
  validateSlot(date, time);
  const ids = body.service_ids ?? [service_id];
  if (!Array.isArray(ids) || !ids.length || !ids.every(id => Number.isSafeInteger(id) && id > 0) ||
      new Set(ids).size !== ids.length) fail(400, 'Select one or more distinct services.');
  const [savedRow, blockedRows, packages] = (await Promise.all([
    vehicle_id ? db.from('vehicles').select('id, mileage').eq('id', vehicle_id).eq('user_id', customer.id).maybeSingle() : { data: null },
    db.from('blocked_dates').select('id').eq('date', date),
    db.from('service_packages').select('*').in('id', ids),
  ])).map(must);
  const saved = vehicle_id ? savedRow || fail(400, 'Unknown vehicle.') : null;
  if (blockedRows.length) fail(400, 'The service center is closed that day.');
  if (packages.length !== ids.length) fail(409, 'Service unavailable. Please select services again.');
  const fits = new Set(servicesFor(packages, spec).map(s => s.id));
  if (!ids.every(id => fits.has(id))) fail(400, 'A selected service is not available for this vehicle.');
  if (saved && km < saved.mileage) fail(400, `Mileage cannot be lower than the last recorded ${saved.mileage} km.`);
  const byId = new Map(packages.map(s => [s.id, s]));
  const items = ids.map(id => byId.get(id));
  if (body.service_ids && items.some((s, i) => {
    const shown = body.quoted?.[i];
    return shown?.price !== s.price || shown?.service_name !== s.service_name || shown?.est_time !== s.est_time;
  })) fail(409, 'A service changed. Please review the latest prices and select again.');
  const pkg = quote(items);
  if (pkg.price >= 1e10) fail(400, 'Booking total exceeds the maximum amount.');

  const { data, error } = await db.from('bookings').insert({
    user_id: customer.id, vehicle_id: saved?.id ?? null, vehicle_details: vehicleDetails, service_name: pkg.service_name, est_time: pkg.est_time,
    price: pkg.price, vehicle_mileage: km, booking_date: date, booking_time: time,
  }).select().single();
  if (error?.code === '23505') fail(409, 'Sorry, that slot was just taken. Please pick another.');
  if (error) throw error;
  if (saved && data.vehicle_mileage > saved.mileage) must(await db.from('vehicles').update({ mileage: data.vehicle_mileage }).eq('id', saved.id));

  void notify('booking', data, customer);
  return presentBooking(data);
}

app.post('/api/bookings', auth, (req, res) => withJobLock(req.user.id, async () => {
  const upcoming = must(await db.from('bookings').select('id').eq('user_id', req.user.id).eq('status', 'Booked').gte('booking_date', today()));
  if (upcoming.length >= MAX_UPCOMING) fail(409, `You already have ${MAX_UPCOMING} upcoming bookings. Cancel one, or call us to book another.`);
  res.status(201).json(await createBooking(req.user, req.body));
}));

// A customer on the phone: the front desk books for them, and the saved vehicle answers what the website would ask.
app.post('/api/admin/bookings', desk, async (req, res) => {
  const v = must(await db.from('vehicles').select('*, profiles(id, name, email, phone)').eq('id', Number(req.body.vehicle_id) || 0).maybeSingle())
    || fail(404, 'Vehicle not found.');
  res.status(201).json(await createBooking(v.profiles, { ...req.body, vehicle_id: v.id, vehicle: vehicleText(v), mileage: v.mileage,
    spec: { type: v.type, model: v.model, fuel: v.fuel, plate: v.plate_no } }));
});

// Only before drop-off. Once the car is here it has to stay on the board until it is handed back.
app.post('/api/bookings/:id/cancel', auth, lockedJob(async (req, res) => {
  const b = await customerBooking(req);
  const noShow = req.body?.noShow === true;
  if (b.status !== 'Booked') fail(400, 'Only a booking that hasn’t been checked in can be cancelled. Please contact the workshop.');
  if (noShow && !isDesk(req.user)) fail(403, 'Access denied.');
  if (noShow && !slotStarted(b.booking_date, b.booking_time)) fail(400, 'This appointment hasn’t started yet.');
  if (invoiceFor(b).parts.length) fail(409, 'Parts have been issued for this vehicle. Contact the workshop to arrange a return before cancellation.');
  const fields = { status: 'Cancelled', assigned_mechanic_id: null, ...(noShow && b.workshop && { workshop: { ...b.workshop, noShow } }) };
  if (!(await updateJob(b, fields)).length) fail(409, 'Job changed. Please refresh.');
  void notify(noShow ? 'no-show' : 'cancel', b, b.profiles);
  res.json({ message: noShow ? 'Marked as a no-show.' : 'Booking cancelled.' });
}));

app.post('/api/bookings/:id/rating', auth, async (req, res) => {
  const b = await getBooking(req.params.id);
  if (b.user_id !== req.user.id) fail(404, 'Booking not found.');
  if (b.status !== 'Completed') fail(400, 'You can rate a service once it is completed.');
  const rating = parseInt(req.body.rating);
  if (!(rating >= 1 && rating <= 5)) fail(400, 'Please select a star rating.');
  const { error } = await db.from('ratings').insert({ booking_id: b.id, user_id: req.user.id, rating, review: clean(req.body.review, 1000) || null });
  if (error?.code === '23505') fail(409, 'You have already rated this service.');
  if (error) throw error;
  res.status(201).json({ message: 'Thank you for your feedback!' });
});

app.get('/api/bookings/:id/invoice', auth, async (req, res) => {
  const b = await getBooking(req.params.id);
  if (b.user_id !== req.user.id && !['admin', 'staff'].includes(req.user.role)) fail(404, 'Invoice not found.');
  const pdf = await invoicePdf(invoiceFor(b), b.profiles, await getBusiness());
  res.type('pdf').attachment(`TorquePoint-Invoice-${b.id}.pdf`).send(pdf);
});

// ---------- status updates (admin + mechanic) ----------
// Atomically take the first free mechanic: the is_available=true guard means
// two concurrent requests can never both get the same one.
async function claimMechanic() {
  const free = must(await db.from('mechanics').select('id, name').eq('is_available', true).order('id'));
  for (const m of free) {
    const got = must(await db.from('mechanics').update({ is_available: false }).eq('id', m.id).eq('is_available', true).select('id'));
    if (got.length) return m;
  }
  return null;
}

function teamIds(b) {
  return b.mechanic_ids ?? (b.assigned_mechanic_id ? [b.assigned_mechanic_id] : []);
}

async function updateJob(b, fields) {
  let query = db.from('bookings').update(fields).eq('id', b.id).eq('status', b.status);
  if (b.mechanic_ids) query = query.eq('mechanic_ids', `{${b.mechanic_ids.join(',')}}`);
  else query = b.assigned_mechanic_id == null
    ? query.is('assigned_mechanic_id', null)
    : query.eq('assigned_mechanic_id', b.assigned_mechanic_id);
  const result = await query.select('id');
  // Before migration 005, release the old mechanic only after the booking
  // changes. If another request won, undo our reservation instead.
  if (!b.mechanic_ids && 'assigned_mechanic_id' in fields && fields.assigned_mechanic_id !== b.assigned_mechanic_id) {
    const release = result.data?.length ? b.assigned_mechanic_id : fields.assigned_mechanic_id;
    if (release) {
      const inUse = must(await db.from('bookings').select('id').eq('assigned_mechanic_id', release).limit(1));
      if (!inUse.length) must(await db.from('mechanics').update({ is_available: true }).eq('id', release));
    }
  }
  if (result.error?.code === 'P0001') fail(409, result.error.message);
  return must(result);
}

app.get('/api/admin/team', desk, async (req, res) =>
  res.json(must(await db.from('mechanics').select('id,name,is_available').order('name'))));

app.patch('/api/admin/bookings/:id/mechanics', desk, async (req, res) => {
  const b = await getBooking(req.params.id);
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.every(id => Number.isSafeInteger(id) && id > 0) || new Set(ids).size !== ids.length)
    fail(400, 'Invalid mechanic selection.');
  if (!['Booked', ...NEEDS_MECHANIC].includes(b.status)) fail(409, 'This job is closed for assignment.');
  const stale = 'This job changed. Reopen it and try again.';
  if (JSON.stringify(req.body.previous) !== JSON.stringify(teamIds(b))) fail(409, stale);
  let fields = { mechanic_ids: ids };
  if (!b.mechanic_ids) {
    if (ids.length > 1) fail(409, 'This location currently supports one mechanic per job.');
    const next = ids[0] ?? null;
    if (next && next !== b.assigned_mechanic_id) {
      const claimed = must(await db.from('mechanics').update({ is_available: false })
        .eq('id', next).eq('is_available', true).select('id'));
      if (!claimed.length) fail(409, 'This mechanic is no longer available.');
    }
    fields = { assigned_mechanic_id: next };
  }
  if (!(await updateJob(b, fields)).length) fail(409, stale);
  res.json({ message: 'Mechanics updated.' });
});

app.patch('/api/bookings/:id/status', auth, role('admin', 'staff', 'mechanic'), lockedJob(async (req, res) => {
  const status = req.body.status;
  if (!STATUSES.includes(status)) fail(400, 'Invalid status.');
  const b = await getBooking(req.params.id);
  if (b.status === 'Cancelled') fail(400, 'This booking was cancelled.');
  if (b.status === 'Completed') fail(400, 'This job is already completed and can no longer be changed.');
  if (status === b.status) fail(400, `The job is already '${status}'.`);
  if (status !== 'Booked' && b.booking_date > today())
    fail(400, `This appointment is on ${b.booking_date}. Work can only be recorded from that day.`);
  if (req.user.role === 'mechanic') {
    if (!req.user.mechanic_id || !teamIds(b).includes(req.user.mechanic_id)) fail(403, 'This job is not assigned to you.');
    if (!MECHANIC_STATUSES.includes(status)) fail(403, `Mechanics can only set: ${MECHANIC_STATUSES.join(', ')}.`);
  }

  const update = { status };
  let message = `Status updated to '${status}'.`;
  if (!b.mechanic_ids && NEEDS_MECHANIC.includes(status) && !b.assigned_mechanic_id) {
    const m = await claimMechanic();
    if (!m) fail(409, 'Cannot start job: all mechanics are currently busy.');
    update.assigned_mechanic_id = m.id;
    message += ` Assigned to mechanic: ${m.name}.`;
  } else if (!b.mechanic_ids && !NEEDS_MECHANIC.includes(status) && b.assigned_mechanic_id) {
    update.assigned_mechanic_id = null;
    message += ' Mechanic is now available.';
  }
  // Conditional on the status we read, so two simultaneous changes can't both send emails.
  const changed = await updateJob(b, update);
  if (!changed.length) {
    fail(409, 'Someone else just changed this job. Refresh and try again.');
  }

  const emailStatus = await notify('status', { ...b, status }, b.profiles);
  if (emailStatus !== 'accepted') message += ' Customer email was not sent.';
  res.json({ message });
}));

app.get('/api/mechanic/jobs', auth, role('mechanic'), async (req, res) => {
  const id = req.user.mechanic_id;
  if (!id) return res.json([]);
  const jobs = () => db.from('bookings').select('*, vehicles(*), ' + JOB_PARTS)
    .in('status', ['Booked', ...NEEDS_MECHANIC]).order('created_at');
  const result = await jobs().contains('mechanic_ids', [id]);
  // Existing databases can still serve individual jobs before migration 005.
  res.json(must(result.error?.code === '42703' ? await jobs().eq('assigned_mechanic_id', id) : result).map(invoiceFor));
});

// ---------- admin ----------
app.post('/api/admin/bookings/:id/paid', desk, lockedJob(async (req, res) => {
  const b = await getBooking(req.params.id);
  if (b.status === 'Cancelled') fail(400, 'This booking was cancelled.');
  if (b.paid_at) fail(400, 'Already marked as paid.');
  const invoice = invoiceFor(b);
  if ((invoice.parts.length || req.body?.total != null) && req.body?.total !== invoice.price)
    fail(409, 'The invoice total changed. Review the job and confirm payment again.');
  const paid = must(await db.from('bookings').update(paymentFields(invoice)).eq('id', b.id)
    .neq('status', 'Cancelled').is('paid_at', null).select().maybeSingle());
  if (!paid) fail(400, 'Already marked as paid.');
  const emailStatus = await notify('payment', invoiceFor(paid), b.profiles, null, await getBusiness());
  res.json({ emailStatus, message: emailStatus === 'accepted'
    ? 'Marked as paid. Invoice accepted by the email server.'
    : 'Marked as paid. Email not sent. The invoice is available in Service History.' });
}));

// ponytail: filters in memory over all bookings; move search/status into SQL if bookings reach tens of thousands.
async function adminBookings({ search = '', status = '' }) {
  const all = must(await db.from('bookings').select('*, profiles(name, email, phone), vehicles(*), ' + JOB_PARTS).order('created_at', { ascending: false }));
  const names = new Map(must(await db.from('mechanics').select('id,name')).map(m => [m.id, m.name]));
  for (const b of all) b.team = teamIds(b).map(id => names.get(id)).filter(Boolean);
  const s = String(search).toLowerCase();
  return all.map(invoiceFor).filter(b =>
    (status ? b.status === status : b.status !== 'Cancelled') &&
    (!s || [b.profiles?.email, b.vehicle_details, b.vehicles?.plate_no, b.service_name, `inv-${b.id}`, String(b.id)].some(x => x?.toLowerCase().includes(s))));
}

app.get('/api/admin/bookings/:id/parts', admin, async (req, res) => {
  const { id, status, paid_at, parts, serviceTotal, partsTotal, price } = invoiceFor(await getBooking(req.params.id));
  res.json({ id, status, paid_at, parts, serviceTotal, partsTotal, price });
});

app.get('/api/admin/bookings', desk, async (req, res) => res.json(await adminBookings(req.query)));

// ---------- customer updates (job_updates, migration 007) ----------
const UPDATE_FIELDS = 'id, message, author, created_at';

app.get('/api/admin/bookings/:id/updates', desk, async (req, res) =>
  res.json(must(await db.from('job_updates').select(UPDATE_FIELDS).eq('booking_id', req.params.id).order('id', { ascending: false }))));

app.post('/api/admin/bookings/:id/updates', desk, async (req, res) => {
  const message = clean(req.body?.message, 1000) || fail(422, 'Write an update first.');
  const b = await getBooking(req.params.id);
  if (b.status === 'Cancelled') fail(400, 'This booking was cancelled.');
  const row = must(await db.from('job_updates')
    .insert({ booking_id: b.id, message, author: req.user.name || req.user.email }).select(UPDATE_FIELDS).single());
  const emailStatus = await notify('update', b, b.profiles, row.message);
  res.status(201).json({ ...row, emailStatus });
});

app.get('/api/admin/export.csv', admin, async (req, res) => {
  const rows = (await adminBookings(req.query)).map(b => [
    `INV-${b.id}`, realEmail(b.profiles?.email), b.vehicle_details, b.service_name, b.est_time, b.serviceTotal,
    b.parts.map(p => `${p.quantity} x ${p.name}`).join(', '), b.partsTotal, b.price, b.status,
    b.paid_at ? 'Paid' : 'Unpaid', b.booking_date, b.booking_time, b.team.join(', '), b.created_at]);
  res.type('csv').attachment('torquepoint_bookings.csv')
    .send(toCsv([['Job ID', 'Customer Email', 'Vehicle', 'Service', 'Est. Time', 'Services (Rs)', 'Parts', 'Parts (Rs)', 'Total (Rs)', 'Status', 'Payment', 'Date', 'Time', 'Mechanic', 'Created'], ...rows]));
});

app.get('/api/admin/dashboard', desk, async (req, res) => {
  const [all, mechanics, ratings] = (await Promise.all([
    db.from('bookings').select('service_name, est_time, price, status, paid_at').neq('status', 'Cancelled'),
    db.from('mechanics').select('*').order('id'),
    db.from('ratings').select('rating, review, created_at, bookings(vehicle_details, service_name), profiles(name)')
      .order('created_at', { ascending: false }).limit(6),
  ])).map(must);
  const days = [...Array(7)].map((_, i) => new Date(Date.now() - (6 - i) * 864e5).toLocaleDateString('en-CA'));
  const revenue = Object.fromEntries(days.map(d => [d, 0]));
  const popular = Object.create(null);
  let totalRevenue = 0, unpaid = 0;
  for (const b of all) {
    if (b.paid_at) {
      totalRevenue += Number(b.price);
      const d = new Date(b.paid_at).toLocaleDateString('en-CA');
      if (d in revenue) revenue[d] += Number(b.price);
    } else unpaid++;
    for (const item of bookingItems(b)) popular[item.service_name] = (popular[item.service_name] || 0) + 1;
  }
  const stats = { totalBookings: all.length, unpaid, popular, mechanics, ratings };
  res.json(req.user.role === 'admin' ? { ...stats, totalRevenue, revenue } : stats);
});

app.get('/api/admin/services', admin, async (req, res) =>
  res.json(must(await db.from('service_packages').select('*').order('model', { nullsFirst: true }).order('id')).map(describeService)));

function packageFields(body) {
  const raw = String(body.price ?? '').trim();
  if (/^(items|invoice):v1:/.test(String(body.est_time).trim())) fail(400, 'Enter a duration.');
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw)) fail(400, 'Enter a positive price with up to two decimals.');
  const price = Number(raw);
  return {
    model: clean(body.model, 60) || null,
    service_name: clean(body.service_name, 100) || fail(400, 'Service name is required.'),
    description: clean(body.description, 300),
    price: price > 0 && price < 1e10 ? price : fail(400, 'Enter a valid price.'),
    est_time: clean(body.est_time, 40) || fail(400, 'Estimated time is required.'),
  };
}

app.patch('/api/admin/services/:id', admin, async (req, res) => {
  const updated = must(await db.from('service_packages').update(packageFields(req.body))
    .eq('id', req.params.id).select().maybeSingle());
  res.json(updated || fail(404, 'Service no longer exists.'));
});

app.post('/api/admin/services', admin, async (req, res) => {
  const row = packageFields(req.body);
  res.status(201).json(must(await db.from('service_packages').insert(row).select().single()));
});

app.delete('/api/admin/services/:id', admin, async (req, res) => {
  must(await db.from('service_packages').delete().eq('id', req.params.id));
  res.json({ ok: true });
});

app.get('/api/admin/mechanics', admin, async (req, res) => {
  const [mechanics, admins, staff] = (await Promise.all([
    db.from('mechanics').select('*, profiles(id, email, name, phone)').order('id'),
    db.from('profiles').select('id, email, name, phone').eq('role', 'admin').order('email'),
    db.from('profiles').select('id, email, name, phone').eq('role', 'staff').order('email'),
  ])).map(must);
  res.json({ mechanics, admins, staff });
});

const TEAM_ROLES = ['admin', 'staff', 'mechanic'];

// Add a team member. An email creates their login, or promotes the customer account that already uses it.
// A mechanic may have no login; pass mechanic_id to give an existing mechanic one.
async function addTeamMember(body) {
  const { role } = body;
  const password = String(body.password ?? '');
  if (!TEAM_ROLES.includes(role)) fail(400, 'Pick a role.');
  const mech = role === 'mechanic' && body.mechanic_id
    ? must(await db.from('mechanics').select('id, name, profiles(id)').eq('id', body.mechanic_id).maybeSingle()) || fail(404, 'Mechanic not found.')
    : null;
  if (mech?.profiles.length) fail(400, `${mech.name} already has a login.`);
  const name = mech?.name || clean(body.name, 100) || fail(400, 'Name is required.');
  const phone = clean(body.phone, 30);
  const email = clean(body.email, 254).toLowerCase();
  if (!email && (role !== 'mechanic' || mech)) fail(400, 'Email is required.');

  let userId = null, note = '';
  if (email) {
    const found = must(await db.from('profiles').select('id, role').eq('email', email).maybeSingle());
    if (found && found.role !== 'customer') fail(400, `${email} is already on the team (${found.role}).`);
    if (found) { userId = found.id; note = ' They already had an account, so they keep their own password.'; }
    else {
      if (password.length < 6) fail(400, 'Password must be at least 6 characters.');
      const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name, phone } });
      if (error) fail(400, error.message);
      userId = data.user.id;
    }
  }
  const mechanic_id = role !== 'mechanic' ? null : mech?.id || must(await db.from('mechanics').insert({ name }).select('id').single()).id;
  if (userId) {
    must(await db.from('profiles').update({ role, name, mechanic_id, ...(phone && { phone }) }).eq('id', userId));
    forgetProfiles();
  }
  const as = { admin: 'an admin', staff: 'front-desk staff', mechanic: 'a mechanic' }[role];
  return { mechanic_id, message: mech ? `${name} can now sign in as ${email}.${note}` : `${name} added as ${as}.${userId ? note : ' No login yet.'}` };
}

app.post('/api/admin/team', admin, async (req, res) => {
  const { message } = await addTeamMember(req.body);
  res.status(201).json({ message });
});

app.patch('/api/admin/team/:id', admin, async (req, res) => {
  const name = clean(req.body.name, 100);
  const done = must(await db.from('profiles').update({ name, phone: clean(req.body.phone, 30) })
    .eq('id', req.params.id).in('role', TEAM_ROLES).select('email, mechanic_id'));
  if (!done.length) fail(404, 'Team member not found.');
  if (done[0].mechanic_id && name) must(await db.from('mechanics').update({ name }).eq('id', done[0].mechanic_id));
  forgetProfiles();
  res.json({ message: `Updated ${done[0].email}.` });
});

app.delete('/api/admin/staff/:id', admin, async (req, res) => {
  const done = must(await db.from('profiles').update({ role: 'customer' }).eq('id', req.params.id).eq('role', 'staff').select('email'));
  if (!done.length) fail(404, 'Staff member not found.');
  forgetProfiles();
  res.json({ message: `${done[0].email} no longer has staff access.` });
});

app.delete('/api/admin/admins/:id', admin, async (req, res) => {
  if (req.params.id === req.user.id) fail(400, 'You cannot remove your own admin access.');
  const done = must(await db.from('profiles').update({ role: 'customer' }).eq('id', req.params.id).eq('role', 'admin').select('email'));
  if (!done.length) fail(404, 'Admin not found.');
  forgetProfiles();
  res.json({ message: `${done[0].email} is no longer an admin.` });
});

app.delete('/api/admin/mechanics/access/:userId', admin, async (req, res) => {
  const done = must(await db.from('profiles').update({ role: 'customer', mechanic_id: null })
    .eq('id', req.params.userId).eq('role', 'mechanic').select('email'));
  if (!done.length) fail(404, 'Mechanic login not found.');
  forgetProfiles();
  res.json({ message: `${done[0].email} no longer has mechanic access.` });
});

app.delete('/api/admin/mechanics/:id', admin, async (req, res) => {
  const m = must(await db.from('mechanics').select('is_available').eq('id', req.params.id).maybeSingle()) || fail(404, 'Mechanic not found.');
  if (!m.is_available) fail(400, 'This mechanic is on a job. Finish or reassign it first.');
  must(await db.from('profiles').update({ role: 'customer', mechanic_id: null }).eq('mechanic_id', req.params.id));
  must(await db.from('mechanics').delete().eq('id', req.params.id));
  forgetProfiles();
  res.json({ message: 'Mechanic removed.' });
});

// Business details printed on invoices. Falls back to the defaults until 008_business.sql is run.
const BUSINESS = { name: 'TorquePoint Service Center', address: '124 Galle Road, Colombo', phone: '+94 11 234 5678', email: '' };
let business = null;
async function getBusiness() {
  if (business) return business;
  const { data, error } = await db.from('business').select('name, address, phone, email').eq('id', 1).maybeSingle();
  if (error) { console.warn(`[business] ${error.message} (run supabase/migrations/008_business.sql)`); return BUSINESS; }
  return business = data || BUSINESS;
}

// The same details for the customer site's home page. Public: they are printed on every invoice anyway.
app.get('/api/business', async (req, res) => res.json(await getBusiness()));

app.get('/api/admin/business', admin, async (req, res) => res.json(await getBusiness()));

app.put('/api/admin/business', admin, async (req, res) => {
  const email = clean(req.body.email, 254);
  if (email && !EMAIL_RE.test(email)) fail(400, 'Enter a valid email address.');
  const row = { id: 1, name: clean(req.body.name, 100) || fail(400, 'Business name is required.'),
    address: clean(req.body.address, 200), phone: clean(req.body.phone, 30), email, updated_at: new Date() };
  const { error } = await db.from('business').upsert(row);
  if (['42P01', 'PGRST205'].includes(error?.code)) fail(400, 'Run supabase/migrations/008_business.sql in Supabase first.');
  if (error) throw error;
  business = null;
  res.json({ message: 'Business details saved.' });
});

app.get('/api/admin/calendar', desk, async (req, res) => {
  const [from, to] = monthRange(req.query.month) || fail(400, 'month must be YYYY-MM');
  const [bookings, blocked] = (await Promise.all([
    db.from('bookings').select('id, booking_date, booking_time, status').neq('status', 'Cancelled').gte('booking_date', from).lt('booking_date', to),
    db.from('blocked_dates').select('*').order('date'),
  ])).map(must);
  res.json({ bookings, blocked });
});

app.post('/api/admin/blocked', desk, async (req, res) => {
  const date = String(req.body.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, 'Pick a date.');
  const { error } = await db.from('blocked_dates').insert({ date, reason: clean(req.body.reason, 100) || 'Holiday/Closed' });
  if (error?.code === '23505') fail(409, 'That date is already blocked.');
  if (error) throw error;
  res.status(201).json({ ok: true });
});

app.delete('/api/admin/blocked/:id', desk, async (req, res) => {
  must(await db.from('blocked_dates').delete().eq('id', req.params.id));
  res.json({ ok: true });
});

// ---------- live chat ----------
// ponytail: clients poll every 2-3s; switch to Supabase Realtime if chat volume grows.
async function chatByToken(token) {
  return must(await db.from('chat_sessions').select('*').eq('token', String(token)).maybeSingle()) || fail(404, 'Chat not found.');
}
const chatMessages = async (sessionId, after) => must(await db.from('chat_messages')
  .select('id, sender, message, created_at').eq('session_id', sessionId).gt('id', parseInt(after) || 0).order('id').limit(200));

app.post('/api/chat', rateLimit(3, 10 * 60e3), async (req, res) => {
  if (req.body.website) return res.json({ token: null }); // honeypot field: bots fill it
  const first = clean(req.body.first_name, 60), last = clean(req.body.last_name, 60);
  const email = clean(req.body.email, 150), message = clean(req.body.message, 2000);
  if (!first || !last || !message) fail(422, 'Please fill in all fields.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(422, 'Please enter a valid email address.');
  const token = randomBytes(16).toString('hex');
  const now = new Date().toISOString();
  const s = must(await db.from('chat_sessions').insert({ token, first_name: first, last_name: last, email, user_last_seen: now }).select('id').single());
  must(await db.from('chat_messages').insert({ session_id: s.id, sender: 'user', message }));
  res.status(201).json({ token });
});

app.get('/api/chat/:token', async (req, res) => {
  const s = await chatByToken(req.params.token);
  const [, messages] = await Promise.all([
    db.from('chat_sessions').update({ user_last_seen: new Date().toISOString() }).eq('id', s.id).then(must),
    chatMessages(s.id, req.query.after),
  ]);
  res.json({ status: s.status, messages });
});

app.post('/api/chat/:token', rateLimit(30, 10 * 60e3), async (req, res) => {
  const s = await chatByToken(req.params.token);
  if (s.status !== 'open') fail(403, 'This chat is closed.');
  const message = clean(req.body.message, 2000) || fail(422, 'Message is empty.');
  const now = new Date().toISOString();
  (await Promise.all([
    db.from('chat_messages').insert({ session_id: s.id, sender: 'user', message }),
    db.from('chat_sessions').update({ last_activity: now, user_last_seen: now }).eq('id', s.id),
  ])).forEach(must);
  res.status(201).json({ ok: true });
});

app.get('/api/admin/chats', desk, async (req, res) =>
  res.json(must(await db.from('chat_overview').select('*').order('last_activity', { ascending: false }).limit(100))));

app.get('/api/admin/chats/:id', desk, async (req, res) => {
  const id = parseInt(req.params.id) || fail(404, 'Chat not found.');
  const [s, messages] = await Promise.all([
    db.from('chat_overview').select('*').eq('id', id).maybeSingle().then(must),
    chatMessages(id, req.query.after),
    db.from('chat_messages').update({ is_read: true }).eq('session_id', id).eq('sender', 'user').eq('is_read', false).then(must),
  ]);
  res.json({ ...(s || fail(404, 'Chat not found.')), messages });
});

app.post('/api/admin/chats/:id', desk, async (req, res) => {
  const message = clean(req.body.message, 2000) || fail(422, 'Message is empty.');
  (await Promise.all([
    db.from('chat_messages').insert({ session_id: req.params.id, sender: 'admin', message, is_read: true }),
    db.from('chat_sessions').update({ last_activity: new Date().toISOString() }).eq('id', req.params.id),
  ])).forEach(must);
  res.status(201).json({ ok: true });
});

app.patch('/api/admin/chats/:id', desk, async (req, res) => {
  must(await db.from('chat_sessions').update({ status: req.body.status === 'closed' ? 'closed' : 'open' }).eq('id', req.params.id));
  res.json({ ok: true });
});

app.delete('/api/admin/chats/:id', desk, async (req, res) => {
  must(await db.from('chat_sessions').delete().eq('id', req.params.id)); // messages cascade
  res.json({ ok: true });
});

// ---------- customers (front desk adds walk-ins and their vehicles) ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CUSTOMER_FIELDS = 'id, email, name, phone, address, created_at';

// ponytail: returns every customer and filters in the browser; add server-side search past a few thousand customers.
app.get('/api/admin/customers', desk, async (req, res) =>
  res.json(must(await db.from('profiles').select(`${CUSTOMER_FIELDS}, vehicles(*)`).eq('role', 'customer').order('created_at', { ascending: false }))));

app.post('/api/admin/customers', desk, async (req, res) => {
  const name = clean(req.body.name, 100) || fail(400, 'Name is required.');
  const phone = clean(req.body.phone, 30) || fail(400, 'Phone is required.');
  let email = clean(req.body.email, 254).toLowerCase();
  if (email && !EMAIL_RE.test(email)) fail(400, 'Enter a valid email address.');
  if (email && must(await db.from('profiles').select('id').eq('email', email).maybeSingle()))
    fail(409, `${email} already has an account. Search for them instead.`);
  email ||= `walk-in-${randomBytes(4).toString('hex')}${WALK_IN}`;
  const { data, error } = await db.auth.admin.createUser({
    email, password: randomBytes(24).toString('base64url'), email_confirm: true, user_metadata: { name, phone },
  });
  if (error) fail(400, error.message);
  const profile = must(await db.from('profiles').update({ address: clean(req.body.address, 200) || null })
    .eq('id', data.user.id).select(CUSTOMER_FIELDS).single());
  res.status(201).json({ ...profile, vehicles: [] });
});

app.post('/api/admin/customers/:id/vehicles', desk, async (req, res) => {
  must(await db.from('profiles').select('id').eq('id', req.params.id).eq('role', 'customer').maybeSingle()) || fail(404, 'Customer not found.');
  const v = vehicleFields(req.body);
  await checkPlate(req.params.id, v.plate_no, null, "this customer's garage");
  res.status(201).json(must(await db.from('vehicles').insert({ ...v, user_id: req.params.id }).select().single()));
});

app.put('/api/admin/vehicles/:id', desk, async (req, res) => {
  const fields = vehicleFields(req.body);
  const current = must(await db.from('vehicles').select('user_id').eq('id', req.params.id).maybeSingle()) || fail(404, 'Vehicle not found.');
  await checkPlate(current.user_id, fields.plate_no, req.params.id, "this customer's garage");
  res.json(must(await db.from('vehicles').update(fields).eq('id', req.params.id).select().single()));
});

app.delete('/api/admin/vehicles/:id', desk, async (req, res) => {
  must(await db.from('vehicles').delete().eq('id', req.params.id));
  res.json({ message: 'Vehicle removed.' });
});

// ---------- HR: employees, attendance, leave (migration 009) ----------
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !isNaN(Date.parse(s));
const isTime = s => /^\d{2}:\d{2}(:\d{2})?$/.test(s ?? '');
const ATTENDANCE = ['present', 'half-day', 'absent', 'leave'];
const LEAVE_TYPES = ['annual', 'casual', 'sick', 'unpaid'];

function employeeFields(b) {
  const basic_salary = Number(b.basic_salary || 0);
  if (!(basic_salary >= 0)) fail(400, 'Basic salary must be zero or more.');
  return {
    name: clean(b.name, 100) || fail(400, 'Name is required.'),
    job_title: clean(b.job_title, 60) || fail(400, 'Job title is required.'),
    phone: clean(b.phone, 30) || null, email: clean(b.email, 254) || null, nic: clean(b.nic, 20) || null,
    address: clean(b.address, 200) || null, emergency_contact: clean(b.emergency_contact, 120) || null,
    join_date: isDate(b.join_date) ? b.join_date : fail(400, 'Enter the join date.'),
    basic_salary, active: b.active !== false,
  };
}

app.get('/api/admin/hr/employees', admin, async (req, res) =>
  res.json(must(await db.from('employees').select('*').order('active', { ascending: false }).order('name'))));

app.post('/api/admin/hr/employees', admin, async (req, res) =>
  res.status(201).json(must(await db.from('employees').insert(employeeFields(req.body)).select().single())));

app.put('/api/admin/hr/employees/:id', admin, async (req, res) =>
  res.json(must(await db.from('employees').update(employeeFields(req.body)).eq('id', req.params.id).select().maybeSingle()) || fail(404, 'Employee not found.')));

app.get('/api/admin/hr/attendance', admin, async (req, res) => {
  const [from, to] = monthRange(req.query.month) || fail(400, 'month must be YYYY-MM');
  res.json(must(await db.from('attendance').select('*').gte('date', from).lt('date', to)));
});

// Saves one day's register. A row with no status clears that person's entry for the day.
app.put('/api/admin/hr/attendance', admin, async (req, res) => {
  const { date, rows } = req.body;
  if (!isDate(date) || !Array.isArray(rows)) fail(400, 'Send a date and the attendance rows.');
  const marked = rows.filter(r => ATTENDANCE.includes(r.status)).map(r => ({
    employee_id: r.employee_id, date, status: r.status,
    check_in: isTime(r.check_in) ? r.check_in : null, check_out: isTime(r.check_out) ? r.check_out : null,
  }));
  const cleared = rows.filter(r => !ATTENDANCE.includes(r.status)).map(r => r.employee_id);
  if (marked.length) must(await db.from('attendance').upsert(marked));
  if (cleared.length) must(await db.from('attendance').delete().eq('date', date).in('employee_id', cleared));
  res.json({ message: `Attendance saved for ${date}.` });
});

const LEAVE_FIELDS = '*, employees(name)';
app.get('/api/admin/hr/leave', admin, async (req, res) =>
  res.json(must(await db.from('leave_requests').select(LEAVE_FIELDS).order('start_date', { ascending: false }))));

// ponytail: counts calendar days; subtract weekends and closed days if leave rules need it.
app.post('/api/admin/hr/leave', admin, async (req, res) => {
  const { employee_id, type, start_date, end_date } = req.body;
  if (!employee_id) fail(400, 'Pick an employee.');
  if (!LEAVE_TYPES.includes(type)) fail(400, 'Pick a leave type.');
  if (!isDate(start_date) || !isDate(end_date) || end_date < start_date) fail(400, 'Pick a start date and an end date on or after it.');
  const days = Math.round((Date.parse(end_date) - Date.parse(start_date)) / 864e5) + 1;
  res.status(201).json(must(await db.from('leave_requests')
    .insert({ employee_id, type, start_date, end_date, days, reason: clean(req.body.reason, 300) || null }).select(LEAVE_FIELDS).single()));
});

app.patch('/api/admin/hr/leave/:id', admin, async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) fail(400, 'Approve or reject the request.');
  const row = must(await db.from('leave_requests').update({ status }).eq('id', req.params.id).eq('status', 'pending').select(LEAVE_FIELDS).maybeSingle());
  res.json(row || fail(409, 'This request was already approved or rejected.'));
});

// ---------- PR: announcements and review replies (migration 009) ----------
const announcementFields = b => ({
  kind: b.kind === 'promotion' ? 'promotion' : 'announcement',
  title: clean(b.title, 120) || fail(400, 'Title is required.'),
  body: clean(b.body, 1000) || null,
  starts_on: isDate(b.starts_on) ? b.starts_on : fail(400, 'Pick the first day to show it.'),
  ends_on: !b.ends_on ? null : isDate(b.ends_on) && b.ends_on >= b.starts_on ? b.ends_on : fail(400, 'The last day must be on or after the first day.'),
  published: b.published !== false,
});

app.get('/api/admin/pr/announcements', admin, async (req, res) =>
  res.json(must(await db.from('announcements').select('*').order('starts_on', { ascending: false }))));

app.post('/api/admin/pr/announcements', admin, async (req, res) =>
  res.status(201).json(must(await db.from('announcements').insert(announcementFields(req.body)).select().single())));

app.put('/api/admin/pr/announcements/:id', admin, async (req, res) =>
  res.json(must(await db.from('announcements').update(announcementFields(req.body)).eq('id', req.params.id).select().maybeSingle()) || fail(404, 'Announcement not found.')));

app.delete('/api/admin/pr/announcements/:id', admin, async (req, res) => {
  must(await db.from('announcements').delete().eq('id', req.params.id));
  res.json({ message: 'Announcement deleted.' });
});

app.get('/api/admin/pr/reviews', admin, async (req, res) =>
  res.json(must(await db.from('ratings')
    .select('id, rating, review, reply, replied_at, created_at, profiles(name, email), bookings(id, vehicle_details, service_name)')
    .order('created_at', { ascending: false }))));

app.put('/api/admin/pr/reviews/:id/reply', admin, async (req, res) => {
  const reply = clean(req.body.reply, 1000) || fail(400, 'Write a reply first.');
  const r = must(await db.from('ratings').update({ reply, replied_at: new Date() }).eq('id', req.params.id)
    .select('profiles(name, email), bookings(id, vehicle_details, service_name, booking_date, booking_time)').maybeSingle()) || fail(404, 'Review not found.');
  const emailStatus = await notify('review', r.bookings, r.profiles, reply);
  res.json({ emailStatus, message: emailStatus === 'accepted'
    ? `Reply saved and emailed to ${r.profiles.email}.`
    : 'Reply saved. Customer email was not sent.' });
});

mountInventory(app, admin, getBooking, db);
mountWorkshop(app, { db, must, fail, auth, role, getBooking, updateJob, invoiceFor, notify, getBusiness, addTeamMember, forgetProfiles });
// workshop holds internal notes (migration 010), so it never goes out with a booking.
function invoiceFor({ job_parts, workshop, ...b }) {
  return { ...presentBooking(b, b.paid_at ? [] : jobLines(job_parts)), noShow: !!workshop?.noShow };
}

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, req, res, next) => {
  if (err instanceof HttpError || err instanceof InventoryError) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Server error.' });
});

app.listen(PORT, err => {
  if (err) { console.error(`Cannot start API on port ${PORT}: ${err.message}`); process.exit(1); }
  console.log(`API on http://localhost:${PORT}`);
});

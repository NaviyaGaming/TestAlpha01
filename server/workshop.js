// The staff app's API: one snapshot of the workshop, plus the steps that move a job along.
// The rules live in workshop-rules.js; this file reads and saves them through the bookings table,
// so the customer site and the old admin app keep seeing the same jobs, statuses and invoices.
import { quote, paymentFields } from './booking-items.js';
import { describeService, normalizePlate, plateHelp, vehicleTypes } from './catalogue.js';
import { clean, today } from './logic.js';
import { withJobLock } from './inventory.js';
import { RuleError, HOLDS, SKILLS, actionBy, applyAction, checkIn, freeTag, billable, skillFor } from './workshop-rules.js';

const SETUP = 'Run supabase/migrations/010_workshop.sql in the Supabase SQL Editor first. Until then jobs can be viewed but not changed.';
const OPEN = ['Vehicle Received', 'Awaiting Parts', 'In Progress', 'Ready for Pickup'];

// Booking status (what customers see) <-> workshop stage (what staff see).
const STATUS = { booked: 'Booked', inspection: 'Vehicle Received', approval: 'Vehicle Received', work: 'In Progress', qc: 'In Progress', ready: 'Ready for Pickup', delivered: 'Completed' };
const STAGE = { Booked: 'booked', 'Vehicle Received': 'inspection', 'Awaiting Parts': 'work', 'In Progress': 'work', 'Ready for Pickup': 'ready', Completed: 'delivered' };
export const statusOf = job => (job.stage === 'work' && job.hold === HOLDS[0] ? 'Awaiting Parts' : STATUS[job.stage]);

const blank = () => ({
  type: 'service', stage: 'booked', stageAt: null, tag: null, concerns: [], note: '', tasks: [], inspection: {}, checkIn: null,
  promise: null, hold: null, qc: [], qcNote: '', handover: null, log: [], mechanicIds: [],
});
const record = job => Object.fromEntries(Object.keys(blank()).map(k => [k, job[k]])); // what bookings.workshop stores

export const catalogue = rows => rows.map(row => {
  const { category } = describeService(row);
  return { ...row, name: row.service_name, category, skill: skillFor(category, row.service_name) };
});

// "2025 Toyota Allion · Car · CCC-1234 · Petrol · White", as the customer site writes it. Older bookings only have the first part.
export const vehicleText = v => [`${v.year} ${v.make} ${v.model}`, { suv: 'SUV' }[v.type] || v.type[0].toUpperCase() + v.type.slice(1), v.plate_no, v.fuel, v.color].filter(Boolean).join(' · ');
export function parseVehicle(text) {
  const [name, ...rest] = text.split(' · ');
  const [, year, make, model] = /^(?:(\d{4}) )?((?:Alfa|Asia|Aston|Austin|DS|GAC|Land) \S+|\S+) ?(.*)$/.exec(name) || [null, null, name, ''];
  const at = rest.findIndex(x => normalizePlate(x));
  return {
    year: Number(year) || null, make, model, type: vehicleTypes.find(t => t === rest[0]?.toLowerCase()) || null,
    plate: at < 0 ? null : normalizePlate(rest[at]), fuel: at < 0 ? null : rest[at + 1] || null, color: at < 0 ? null : rest[at + 2] || null,
  };
}

const slotStart = ({ booking_date, booking_time }) => {
  const m = /^(\d{2}):(\d{2}) (AM|PM)/.exec(booking_time);
  const [y, mo, d] = booking_date.split('-').map(Number);
  return new Date(y, mo - 1, d, m ? (+m[1] % 12) + (m[3] === 'PM' ? 12 : 0) : 0, m ? +m[2] : 0).getTime();
};

// One booking row as the job the staff app shows. bill = the same booking as an invoice (items, parts, totals).
export function jobFrom(b, bill, work) {
  const saved = b.workshop || {};
  const job = { ...blank(), ...structuredClone(saved) };
  // The status was changed somewhere else, say in the old admin app: that wins.
  if (statusOf(job) !== b.status) {
    job.stage = STAGE[b.status];
    job.hold = b.status === 'Awaiting Parts' ? HOLDS[0] : null;
  }
  if (!saved.tasks) job.tasks = bill.items.map((item, i) => {
    const match = work.find(w => w.id === item.id) || work.find(w => w.name === item.service_name && w.price === item.price) || work.find(w => w.name === item.service_name);
    return { id: 'b' + i, ref: match?.id ?? 'booked-' + i, name: item.service_name, skill: match?.skill ?? null, price: item.price,
      est_time: item.est_time, state: 'approved', done: ['qc', 'ready', 'delivered'].includes(job.stage) };
  });
  if (job.stage === 'delivered') job.handover ??= { method: null, total: bill.price };
  if (b.mechanic_ids?.length || !['ready', 'delivered'].includes(job.stage)) job.mechanicIds = b.mechanic_ids || []; // the database frees the team at "ready"
  return {
    ...job, id: b.id, vehicleId: b.vehicle_id ?? 'b' + b.id, customerId: b.user_id, odo: b.vehicle_mileage, paid: !!b.paid_at,
    parts: bill.parts, partsTotal: bill.partsTotal, bookedFor: slotStart(b), date: b.booking_date, time: b.booking_time, stageAt: job.stageAt ?? Date.parse(b.paid_at || b.created_at),
  };
}

// The service lines on the booking, so invoices everywhere match what the customer approved.
export function billing(job) {
  const lines = billable(job).map(t => ({ id: t.ref, service_name: t.name, price: t.price, est_time: t.est_time }));
  return lines.length ? quote(lines) : { service_name: job.concerns.join(', ') || 'Inspection', est_time: null, price: 0 };
}

export function mountWorkshop(app, { db, must, fail, auth, role, getBooking, updateJob, invoiceFor, notify, getBusiness, addTeamMember, forgetProfiles }) {
  const team = [auth, role('admin', 'staff', 'mechanic')], desk = [auth, role('admin', 'staff')], admin = [auth, role('admin')];
  const by = req => req.user.name || req.user.email;
  const ruled = fn => { try { return fn(); } catch (e) { if (e instanceof RuleError) fail(400, e.message); throw e; } };

  const mechanicView = (m, login) => ({
    id: m.id, role: 'mechanic', name: m.name, skills: m.skills || [], active: m.active ?? true, busy: !m.is_available,
    login: !!login, email: login?.email || '', phone: login?.phone || '',
  });
  async function context(req) {
    const [mechanics, services] = (await Promise.all([db.from('mechanics').select('*'), db.from('service_packages').select('*')])).map(must);
    if (mechanics.length && !('skills' in mechanics[0])) fail(400, SETUP);
    return { by: by(req), now: Date.now(), users: mechanics.map(m => mechanicView(m)), work: catalogue(services) };
  }

  // ponytail: sends the whole workshop and lets the browser search it. Supabase returns at most 1000 rows per
  // table by default (newest jobs first), so move History and vehicle search into SQL before the shop gets there.
  app.get('/api/workshop', team, async (req, res) => {
    const mine = req.user.role === 'mechanic' ? req.user.mechanic_id ?? -1 : null;
    let jobs = db.from('bookings').select('*, job_parts(issue, part, quantity, unit_price, part_movements(sku, name))')
      .neq('status', 'Cancelled').order('id', { ascending: false });
    if (mine) jobs = jobs.contains('mechanic_ids', [mine]);
    const [bookings, vehicles, people, mechanics, services] = (await Promise.all([
      jobs, db.from('vehicles').select('*').order('id', { ascending: false }),
      db.from('profiles').select('id, name, email, phone, role, mechanic_id'),
      db.from('mechanics').select('*').order('id'), db.from('service_packages').select('*').order('id'),
    ])).map(must);
    const users = mechanics.map(m => mechanicView(m, people.find(p => p.mechanic_id === m.id)));
    const self = users.find(u => u.id === mine);
    if (mine && !self?.active) fail(403, 'This account is turned off. Ask the admin to turn it back on.');

    const work = catalogue(services), saved = new Set(vehicles.map(v => v.id));
    const cars = [
      ...vehicles.map(v => ({ id: v.id, customerId: v.user_id, plate: v.plate_no, make: v.make, model: v.model, year: v.year, type: v.type, fuel: v.fuel, odo: v.mileage })),
      // Booked without saving the vehicle: read it from the booking. `loose` = not in the vehicles table yet.
      ...bookings.filter(b => !saved.has(b.vehicle_id)).map(b => ({ id: 'b' + b.id, customerId: b.user_id, ...parseVehicle(b.vehicle_details), odo: 0, loose: true })),
    ];
    const owners = new Set([...cars, ...bookings.map(b => ({ customerId: b.user_id }))].map(x => x.customerId));
    const list = bookings.map(b => jobFrom(b, invoiceFor(b), work));
    const seen = v => !mine || list.some(j => j.vehicleId === v.id);
    res.json({
      me: self || { id: req.user.id, role: req.user.role, name: by(req) },
      setup: mechanics.length && !('skills' in mechanics[0]) ? SETUP : null,
      users: mine ? [self] : users, work, jobs: list, vehicles: cars.filter(seen),
      // Mechanics see whose car it is, but no contact details.
      customers: people.filter(p => (mine ? list.some(j => j.customerId === p.id) : p.role === 'customer' || owners.has(p.id)))
        .map(p => ({ id: p.id, name: p.name || (mine ? 'Customer' : p.email), ...(!mine && { phone: p.phone || '' }) })),
    });
  });

  // Saves a changed job. updateJob() refuses if the status or team moved since we read it.
  async function save(b, job, extra = {}) {
    const status = statusOf(job), bill = billing(job), now = invoiceFor(b);
    const fields = { workshop: record(job), ...(status !== b.status && { status }), ...extra };
    if (bill.price !== now.serviceTotal || bill.service_name !== b.service_name) {
      if (b.paid_at) fail(409, 'This job is already paid, so its work can’t change. Open a new job for the extra work.');
      Object.assign(fields, bill);
    }
    if (!(await updateJob(b, fields)).length) fail(409, 'Someone else just changed this job. Check it and try again.');
    return status === b.status ? null : status;
  }
  async function reply(res, id, work, status, message) {
    const b = await getBooking(id);
    const emailed = status && await notify('status', b, b.profiles) === 'accepted';
    res.json({ job: jobFrom(b, invoiceFor(b), work), message: message?.(emailed) });
  }

  // A booking made without a saved vehicle: save it to the customer's garage now that the car is here.
  async function linkVehicle(b, typed) {
    if (b.vehicle_id) return {};
    const v = parseVehicle(b.vehicle_details), plate = v.plate || normalizePlate(typed) || fail(400, plateHelp);
    const own = must(await db.from('vehicles').select('id').eq('user_id', b.user_id).eq('plate_no', plate).limit(1))[0];
    if (own) return { vehicle_id: own.id };
    if (!v.type || !v.year || !v.model) return { vehicle_details: v.plate ? b.vehicle_details : `${b.vehicle_details} · ${plate}` };
    const { type, make, model, year, fuel, color } = v;
    return { vehicle_id: must(await db.from('vehicles').insert({ user_id: b.user_id, type, make, model, year, plate_no: plate, fuel, color }).select('id').single()).id };
  }

  app.post('/api/workshop/check-in', desk, async (req, res) => {
    const { bookingId, vehicleId } = req.body;
    // Lock 0 = one check-in at a time, so two cars never get the same key tag.
    await withJobLock(0, () => withJobLock(bookingId || -1, async () => {
      const ctx = await context(req);
      const booking = bookingId ? await getBooking(bookingId) : null;
      if (booking?.booking_date > today()) fail(400, `This appointment is on ${booking.booking_date}. Work can only be recorded from that day.`);
      const vehicle = booking?.vehicle_id || !booking
        ? must(await db.from('vehicles').select('*').eq('id', booking?.vehicle_id ?? vehicleId ?? 0).maybeSingle()) || fail(404, 'Vehicle not found.') : null;
      const open = must(await db.from('bookings').select('id, vehicle_id, workshop').in('status', OPEN));
      const inShop = vehicle && open.find(o => o.vehicle_id === vehicle.id);
      if (inShop) fail(409, `This vehicle is already in the workshop as job ${inShop.id}.`);
      Object.assign(ctx, { tag: freeTag(open.map(o => o.workshop.tag)), lastOdo: vehicle?.mileage, vehicle: vehicle || parseVehicle(booking.vehicle_details) });

      const job = booking ? jobFrom(booking, invoiceFor(booking), ctx.work) : blank();
      ruled(() => checkIn(job, req.body, ctx));
      const fields = { mechanic_ids: job.mechanicIds, vehicle_mileage: job.odo };
      let id = bookingId;
      if (booking) {
        Object.assign(fields, await linkVehicle(booking, req.body.plate));
        await save(booking, job, fields);
      } else {
        const { data, error } = await db.from('bookings').insert({
          ...fields, ...billing(job), workshop: record(job), user_id: vehicle.user_id, vehicle_id: vehicle.id, vehicle_details: vehicleText(vehicle),
          status: statusOf(job), booking_date: today(), booking_time: 'Walk-in',
        }).select('id').single();
        if (error?.code === 'P0001') fail(409, error.message);
        id = must({ data, error }).id;
      }
      const car = fields.vehicle_id || vehicle?.id;
      if (car) must(await db.from('vehicles').update({ mileage: job.odo }).eq('id', car).lt('mileage', job.odo));
      await reply(res, id, ctx.work, 'Vehicle Received', () => `Checked in. Put key tag ${ctx.tag} on the keys.`);
    }));
  });

  app.post('/api/workshop/jobs/:id/:action', team, (req, res) => withJobLock(req.params.id, async () => {
    const { id, action } = req.params;
    const [ctx, b] = await Promise.all([context(req), getBooking(id)]);
    if (b.status === 'Cancelled') fail(400, 'This booking was cancelled.');
    const job = jobFrom(b, invoiceFor(b), ctx.work);
    if (req.user.role === 'mechanic') {
      if (!job.mechanicIds.includes(req.user.mechanic_id)) fail(403, 'This job isn’t assigned to you.');
      if (!ctx.users.find(u => u.id === req.user.mechanic_id)?.active) fail(403, 'This account is turned off.');
    }
    if (actionBy(action) && (actionBy(action) === 'mechanic') !== (req.user.role === 'mechanic')) fail(403, 'Access denied.');
    ruled(() => applyAction(job, action, req.body, ctx));

    const pay = action === 'handover' && !b.paid_at;
    const status = await save(b, job, { ...(action === 'team' && { mechanic_ids: job.mechanicIds }), ...(pay && paymentFields(invoiceFor(b))) });
    if (pay) {
      const paid = await getBooking(id);
      await notify('payment', invoiceFor(paid), paid.profiles, null, await getBusiness());
    }
    await reply(res, id, ctx.work, status, {
      pass: emailed => (emailed ? 'Ready. The customer got an email.' : 'Ready. No email was sent, so call the customer.'),
    }[action]);
  }));

  // ---------- mechanics: login, skills, on or off ----------
  function mechanicFields(body) {
    const skills = SKILLS.filter(s => Array.isArray(body.skills) && body.skills.includes(s));
    return { name: clean(body.name, 100) || fail(400, 'Enter the mechanic’s name.'), skills: skills.length ? skills : fail(400, 'Pick at least one skill.') };
  }

  app.post('/api/workshop/mechanics', admin, async (req, res) => {
    await context(req); // stops here until the migration is run
    const fields = mechanicFields(req.body);
    if (!clean(req.body.email, 254)) fail(400, 'Enter an email. They sign in with it.');
    const { mechanic_id, message } = await addTeamMember({ ...req.body, role: 'mechanic', mechanic_id: null });
    must(await db.from('mechanics').update(fields).eq('id', mechanic_id));
    res.status(201).json({ message });
  });

  app.put('/api/workshop/mechanics/:id', admin, async (req, res) => {
    await context(req);
    const { id } = req.params, fields = mechanicFields(req.body), active = req.body.active !== false;
    const email = clean(req.body.email, 254).toLowerCase(), phone = clean(req.body.phone, 30), password = String(req.body.password ?? '');
    const m = must(await db.from('mechanics').select('*, profiles(id, email)').eq('id', id).maybeSingle()) || fail(404, 'Mechanic not found.');
    const login = m.profiles[0];
    if (login) {
      if (!email) fail(400, 'Enter an email. They sign in with it.');
      if (password && password.length < 6) fail(400, 'Password must be at least 6 characters.');
      if (email !== login.email && must(await db.from('profiles').select('id').eq('email', email).limit(1)).length) fail(400, 'Another account already uses this email.');
      // A ban blocks signing in to every TorquePoint app; a session that is already open ends within the hour.
      const { error } = await db.auth.admin.updateUserById(login.id, {
        ban_duration: active ? 'none' : '876000h', ...(password && { password }), ...(email !== login.email && { email, email_confirm: true }),
      });
      if (error) fail(400, error.message);
      must(await db.from('profiles').update({ name: fields.name, email, phone }).eq('id', login.id));
    } else if (email) await addTeamMember({ role: 'mechanic', mechanic_id: m.id, email, password, phone });
    else if (phone || password) fail(400, 'Add an email too, so they have a login to keep this with.');
    const onJob = must(await db.from('bookings').select('id').contains('mechanic_ids', [m.id]).limit(1)).length > 0;
    must(await db.from('mechanics').update({ ...fields, active, ...(active !== m.active && !onJob && { is_available: active }) }).eq('id', id));
    forgetProfiles();
    res.json({ message: `Saved ${fields.name}.` });
  });
}

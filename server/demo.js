// The data behind `npm run demo` (see start.mjs): a made-up workshop, kept in memory and gone when you stop it.
// The API that runs on it is the real one. Nothing here reads a .env file or knows the live Supabase project.
import { createServer } from 'node:http';
import { fakeSupabase, token } from './fake-supabase.js';
import { starterServices } from './catalogue.js';
import { SLOTS } from './logic.js';
import { QC_CHECKS, pointsOf } from './workshop-rules.js';
import { vehicleText } from './workshop.js';

export const DEMO_DB_PORT = 54999;
const DAY = 864e5, ymd = days => new Date(Date.now() + days * DAY).toLocaleDateString('en-CA'), ago = days => new Date(Date.now() - days * DAY).toISOString();

const PEOPLE = [
  // id, role, name, mechanic id
  ['owner', 'admin', 'Demo Owner'], ['desk', 'staff', 'Demo Front Desk'],
  ['saman', 'mechanic', 'Saman Kumara', 1], ['kasun', 'mechanic', 'Kasun Mendis', 2], ['nuwan', 'mechanic', 'Nuwan Dias', 3], ['roshan', 'mechanic', 'Roshan Peiris', 4], ['janaka', 'mechanic', 'Janaka Soysa', 5], ['chamara', 'mechanic', 'Chamara Alwis', 6],
  ['amal', 'customer', 'Amal Perera'], ['nisha', 'customer', 'Nisha Fernando'], ['ruwan', 'customer', 'Ruwan Silva'], ['ishara', 'customer', 'Ishara Bandara'], ['malini', 'customer', 'Malini Gunawardena'],
];
const profiles = PEOPLE.map(([id, role, name, mechanic_id = null], i) => ({ id, role, name, mechanic_id, email: id + '@demo.test', phone: '07100000' + String(i).padStart(2, '0'), address: null, created_at: ago(60) }));
const mechanics = [[1, 'Saman Kumara', ['Periodic service', 'Brakes']], [2, 'Kasun Mendis', ['Engine', 'Brakes', 'Suspension']], [3, 'Nuwan Dias', ['Hybrid', 'Electrical']], [4, 'Roshan Peiris', ['Periodic service', 'AC']], [5, 'Janaka Soysa', ['Engine', 'Transmission']], [6, 'Chamara Alwis', ['Body & paint', 'Diagnostics']]]
  .map(([id, name, skills]) => ({ id, name, skills, is_available: true, active: true }));
// Chosen so that each one shows different drawings and inspection points.
const vehicles = [
  ['amal', 'car', 'Toyota', 'Corolla', 2016, 'CAB-4521', 'Petrol'], ['amal', 'car', 'Mazda', 'RX-8', 2006, 'KO-8833', 'Petrol'],
  ['nisha', 'car', 'Nissan', 'Leaf', 2018, 'CBB-1515', 'Electric'], ['nisha', 'car', 'Suzuki', 'Alto', 2014, 'KY-7788', 'Petrol'],
  ['ruwan', 'suv', 'Mitsubishi', 'Montero', 2012, 'KR-2200', 'Petrol'], ['ruwan', 'pickup', 'Toyota', 'Hilux', 2018, 'PX-1414', 'Diesel'],
  ['ishara', 'car', 'Toyota', 'Aqua', 2015, 'CAE-3340', 'Hybrid'], ['ishara', 'suv', 'Subaru', 'Forester', 2015, 'CAR-1111', 'Petrol'],
  ['malini', 'van', 'Toyota', 'Hiace', 2016, 'PH-1212', 'Diesel'], ['malini', 'minivan', 'Toyota', 'Noah', 2016, 'CAA-1313', 'Hybrid'],
  ['malini', 'suv', 'Honda', 'Vezel', 2018, 'CBK-1180', 'Hybrid'], ['nisha', 'suv', 'Toyota', 'Land Cruiser', 2014, 'CAQ-9021', 'Diesel'],
].map(([user_id, type, make, model, year, plate_no, fuel], i) => ({ id: i + 1, user_id, type, make, model, year, plate_no, fuel, color: null, mileage: 60000 }));
const car = plate => vehicles.find(v => v.plate_no === plate);

const services = [
  ['Oil & Filter Change', 7500, '1 Hour'], ['Brake Inspection & Service', 10000, '2 Hours'], ['Tire Replacement (Set of 4)', 35000, '2 Hours'], ['Wheel Alignment & Balancing', 5500, '1.5 Hours'],
  ['Full Diagnostic & Inspection', 8000, '2 Hours'], ['Battery & Electrical Check', 4500, '1 Hour'], ['Vehicle Paint & Body', 35000, '1-2 Days'],
].map(([service_name, price, est_time]) => ({ service_name, price, est_time, description: '' })).concat(starterServices)
  .map(({ service_name, price, est_time, description }, i) => ({ id: i + 1, model: null, service_name, price, est_time, description }));
const service = name => services.find(s => s.service_name === name);

const booking = (id, plate, day, slot, name, more) => {
  const v = car(plate), { service_name, price, est_time } = service(name);
  return { id, user_id: v.user_id, vehicle_id: v.id, vehicle_details: vehicleText(v), service_name, price, est_time, status: 'Booked', paid_at: null, mechanic_ids: [], assigned_mechanic_id: null,
    vehicle_mileage: v.mileage, workshop: {}, booking_date: ymd(day), booking_time: SLOTS[slot], created_at: ago(Math.max(2, 2 - day)), ...more };
};
const done = (id, plate, daysAgo, slot, name) => booking(id, plate, -daysAgo, slot, name, { status: 'Completed', paid_at: ago(daysAgo) });
const part = (id, name, sku, category, location, stock, minimum, cost, price) => ({ id, name, sku, category, location, supplier: 'Demo Parts', stock, minimum, cost: cost * 100, price: price * 100, archived: false, version: 1 });
const worker = (id, name, job_title, basic_salary) => ({ id, name, job_title, basic_salary, phone: '', email: null, nic: null, join_date: '2024-01-10', emergency_contact: '', address: '', active: true });

const fresh = () => ({
  profiles, mechanics, vehicles, service_packages: services,
  bookings: [
    booking(1, 'CAB-4521', 0, 0, 'Oil & Filter Change'), booking(2, 'CBB-1515', 0, 1, 'EV Battery Health Report'), booking(3, 'PX-1414', 0, 2, 'Brake Inspection & Service'), booking(4, 'CAR-1111', 1, 0, 'Full Diagnostic & Inspection'),
    ...[['CAE-3340', 'Hybrid System Service'], ['KY-7788', 'Oil & Filter Change'], ['CAB-4521', 'Radiator Flush'], ['CBK-1180', 'Wheel Alignment & Balancing'], ['PH-1212', 'Oil & Filter Change'], ['CAB-4521', 'Oil & Filter Change']]
      .map(([plate, name], i) => done(20 + i, plate, [1, 2, 4, 5, 6, 90][i], i % 4, name)),
  ],
  parts: [part(1, 'Oil filter', 'OF-101', 'Filters', 'A-03', 24, 5, 900, 1500), part(2, 'Brake pads, front', 'BP-220', 'Brakes', 'B-01', 3, 4, 4200, 6500), part(3, 'Engine oil 5W-30, 4 L', 'EO-530', 'Oils & fluids', 'C-02', 0, 6, 7800, 9800), part(4, 'Spark plug', 'SP-009', 'Engine', 'D-04', 40, 10, 480, 850)],
  employees: [worker(1, 'Saman Kumara', 'Mechanic', 85000), worker(2, 'Kasun Mendis', 'Mechanic', 82000), worker(3, 'Demo Front Desk', 'Front desk', 65000)],
  leave_requests: [{ id: 1, employee_id: 2, type: 'annual', start_date: ymd(10), end_date: ymd(11), days: 2, reason: 'Family wedding', status: 'pending' }],
  ratings: [{ id: 1, booking_id: 20, user_id: 'ishara', rating: 5, review: 'Quick, and they explained every item on the bill.', reply: null, created_at: ago(1) }],
  announcements: [{ id: 1, kind: 'announcement', title: 'This is a demo with made-up customers', body: 'Nothing you do here is kept.', starts_on: ymd(-1), ends_on: null, published: true, created_at: ago(1) }],
  business: [{ id: 1, name: 'Demo Auto Care', address: '12 Example Road, Kandy', phone: '081 000 0000', email: '' }],
  blocked_dates: [{ id: 1, date: ymd(13), reason: 'Poya day' }],
  chat_sessions: [{ id: 1, status: 'open' }], chat_messages: [{ id: 1, session_id: 1, sender: 'user', message: 'Can I drop the car at 8?', is_read: false, created_at: ago(0.01) }],
  chat_overview: [{ id: 1, first_name: 'Ishara', last_name: 'Bandara', email: 'ishara@demo.test', status: 'open', last_message: 'Can I drop the car at 8?', last_activity: ago(0.01), online: true, unread: 1, user_last_seen: ago(0) }],
  attendance: [], job_updates: [], job_parts: [], part_movements: [],
});

// What supabase/migrations/006_inventory.sql does in the database, for one part at a time.
function saveStock(tables, { p_input: i, p_actor: actor }) {
  let p = tables.parts.find(x => x.id === +i.id);
  if (i.kind === 'create') tables.parts.push(p = { id: tables.parts.length + 1, version: 0, archived: false, stock: +i.stock || 0 });
  if (['create', 'edit'].includes(i.kind)) Object.assign(p, { name: i.name, sku: i.sku, category: i.category, location: i.location || '', supplier: i.supplier || '', minimum: +i.minimum, cost: i.cost * 100, price: i.price * 100 });
  if (['archive', 'restore'].includes(i.kind)) p.archived = i.kind === 'archive';
  const delta = { receive: +i.quantity, return: +i.quantity, issue: -i.quantity, count: i.quantity - p.stock }[i.kind] || 0, id = tables.part_movements.length + 1;
  p.stock += delta; p.version++;
  tables.part_movements.push({ id, part: p.id, name: p.name, sku: p.sku, kind: i.kind, delta, balance: p.stock, job: +i.job || null, note: i.note || '', actor, created: new Date().toISOString() });
  if (i.kind === 'issue' && i.job) tables.job_parts.push({ issue: id, job: +i.job, part: p.id, quantity: +i.quantity, unit_price: p.price, part_movements: { sku: p.sku, name: p.name } });
  if (i.kind === 'return') tables.job_parts.find(x => x.issue === +i.issue).quantity -= i.quantity;
  return p;
}

// The database and a sign-in that takes any password. Only this computer can reach it.
export function startDemoDatabase() {
  const fake = fakeSupabase(fresh()), { tables } = fake;
  const user = p => ({ id: p.id, aud: 'authenticated', role: 'authenticated', email: p.email, app_metadata: {}, user_metadata: { name: p.name }, created_at: p.created_at });
  const session = p => ({ access_token: token(p.id, { email: p.email }), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: p.id, user: user(p) });
  const join = ({ email, name, phone = '' }) => { const p = { id: 'new-' + Date.now(), role: 'customer', mechanic_id: null, name, email, phone, address: null, created_at: new Date().toISOString() }; tables.profiles.push(p); return p; };

  return new Promise((ready, failed) => createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*, authorization'); res.setHeader('Access-Control-Allow-Methods', '*');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    const url = new URL(req.url, 'http://localhost'), path = url.pathname, stock = path.endsWith('/rpc/inventory_save');
    if (!stock && (!path.startsWith('/auth/v1/') || path.includes('jwks'))) return fake.handle(req, res);
    const send = (status, body) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    try {
      let raw = ''; for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {}, find = test => tables.profiles.find(test);
      if (stock) return send(200, saveStock(tables, body));
      if (path.endsWith('/token')) { const p = find(x => x.email === body.email?.toLowerCase() || x.id === body.refresh_token); return p ? send(200, session(p)) : send(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' }); }
      if (path.endsWith('/signup')) return send(200, session(join({ email: body.email, ...body.data })));
      if (path.endsWith('/admin/users')) return send(200, user(join({ email: body.email, ...body.user_metadata })));
      if (path.endsWith('/user')) { const { sub } = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')); return send(200, user(find(p => p.id === sub))); }
      send(200, {});
    } catch (e) { send(400, { message: e.message }); }
  }).on('error', failed).listen(DEMO_DB_PORT, '127.0.0.1', ready));
}

// Puts a few vehicles in the workshop, one at each stage, through the API itself.
export async function fillWorkshop(api) {
  const call = async (who, path, body) => {
    const res = await fetch(api + '/api/workshop' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token(who) }, body: body && JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(`Demo data, ${path}: ${data.error}`);
    return data;
  };
  const start = async (plate, mechanic, names, more = {}) => {
    const { job } = await call('desk', '/check-in', { vehicleId: car(plate).id, type: 'service', refs: names.map(n => service(n).id), concerns: [], note: '', odo: 60500, fuel: 2, damage: {}, belongings: [], mechanicIds: [mechanics.find(m => m.name.toLowerCase().startsWith(mechanic)).id], promise: null, ...more });
    let now = job;
    const act = async (who, action, body = {}) => { now = (await call(who, `/jobs/${job.id}/${action}`, body)).job; };
    return {
      inspect: async (ratings = {}, recommend = []) => {
        await act(mechanic, 'rate', { checks: { ...Object.fromEntries(pointsOf(job).map(c => [c.name, 'ok'])), ...ratings } });
        for (const n of recommend) await act(mechanic, 'recommend', { ref: service(n).id, on: true });
        await act(mechanic, 'inspected');
      },
      work: async () => { for (const t of now.tasks) await act(mechanic, 'tick', { line: t.id, done: true }); await act(mechanic, 'finish'); },
      pass: async () => { for (const check of QC_CHECKS) await act('desk', 'qc', { check, on: true }); await act('desk', 'pass'); },
    };
  };
  await start('KR-2200', 'kasun', [], { type: 'repair', concerns: ['Overheating'], note: 'The needle climbs in traffic.', damage: { Radiator: ['leak'], 'Front bumper': ['scratch'], 'Left front door': ['dent'] }, belongings: ['Spare wheel', 'Documents'] });
  await (await start('CAA-1313', 'saman', ['Oil & Filter Change'])).inspect({ 'Front brakes': 'now', Battery: 'soon' }, ['Brake Inspection & Service', 'Battery Load Test']);
  await (await start('CAE-3340', 'nuwan', ['Hybrid System Service'])).inspect();
  const qc = await start('KY-7788', 'roshan', ['Oil & Filter Change']); await qc.inspect(); await qc.work();
  const ready = await start('PH-1212', 'janaka', ['Radiator Flush']); await ready.inspect(); await ready.work(); await ready.pass();
}

// Workshop rules, catalogue and demo data. No browser APIs here, so `npm test` runs it in Node.

export const SKILLS = ['Periodic service', 'Engine', 'Brakes', 'Suspension', 'Tyres & alignment', 'Electrical', 'AC', 'Hybrid', 'Transmission', 'Diagnostics', 'Body & paint'];

// The life of a job, from booking to handover. `owner` is who moves it on.
export const STAGES = [
  { key: 'booked', label: 'Booked', owner: 'admin', action: 'Check in' },
  { key: 'inspection', label: 'Inspection', owner: 'mechanic', action: 'Inspect' },
  { key: 'approval', label: 'Approval', owner: 'admin', action: 'Get approval' },
  { key: 'work', label: 'In work', owner: 'mechanic', action: 'Do the work' },
  { key: 'qc', label: 'Quality check', owner: 'admin', action: 'Check quality' },
  { key: 'ready', label: 'Ready', owner: 'admin', action: 'Hand over' },
  { key: 'delivered', label: 'Delivered', owner: null },
];
export const stageOf = key => STAGES.find(s => s.key === key);
export const IN_SHOP = ['inspection', 'approval', 'work', 'qc', 'ready'];

// Service packages carry a checklist the mechanic ticks off.
export const PACKAGES = [
  { id: 'oil', name: 'Oil & filter change', price: 7500, skill: 'Periodic service', steps: ['Drain and refill engine oil', 'Replace oil filter', 'Reset service reminder'] },
  { id: 'minor', name: 'Minor service', price: 12500, skill: 'Periodic service', steps: ['Engine oil and filter', 'Top up all fluids', 'Set tyre pressures', 'Wash and vacuum'] },
  { id: 'major', name: 'Major service', price: 32000, skill: 'Periodic service', steps: ['Engine oil and filter', 'Air and cabin filters', 'Spark plugs', 'Brake fluid', 'Coolant check', 'Wash and vacuum'] },
  { id: 'hybrid', name: 'Hybrid service', price: 18000, skill: 'Hybrid', steps: ['Hybrid battery health test', 'Inverter coolant check', 'Engine oil and filter', 'Clean battery air intake'] },
  { id: 'ac', name: 'AC service', price: 8500, skill: 'AC', steps: ['Clean evaporator', 'Check gas pressure', 'Replace cabin filter'] },
  { id: 'align', name: 'Wheel alignment & balancing', price: 5500, skill: 'Tyres & alignment', steps: ['Four-wheel alignment', 'Balance all wheels'] },
];

// Single repairs: agreed at the counter or recommended by the mechanic.
export const REPAIRS = [
  { id: 'diag', name: 'Diagnostic scan', price: 4500, skill: 'Diagnostics' },
  { id: 'pads-f', name: 'Front brake pads', price: 9500, skill: 'Brakes' },
  { id: 'shoes-r', name: 'Rear brake shoes', price: 8000, skill: 'Brakes' },
  { id: 'discs', name: 'Skim brake discs', price: 6000, skill: 'Brakes' },
  { id: 'brake-fluid', name: 'Brake fluid flush', price: 4000, skill: 'Brakes' },
  { id: 'battery', name: 'New battery', price: 28000, skill: 'Electrical' },
  { id: 'bulbs', name: 'Replace bulbs', price: 1500, skill: 'Electrical' },
  { id: 'wipers', name: 'Wiper blades', price: 2500, skill: 'Periodic service' },
  { id: 'air-filter', name: 'Air filter', price: 3500, skill: 'Periodic service' },
  { id: 'shocks', name: 'Shock absorbers (pair)', price: 38000, skill: 'Suspension' },
  { id: 'bushes', name: 'Suspension bushes', price: 12000, skill: 'Suspension' },
  { id: 'mounts', name: 'Engine mounts', price: 22000, skill: 'Engine' },
  { id: 'belt', name: 'Drive belt', price: 8500, skill: 'Engine' },
  { id: 'coolant', name: 'Coolant flush', price: 5500, skill: 'Engine' },
  { id: 'plugs', name: 'Spark plugs', price: 7000, skill: 'Engine' },
  { id: 'gas', name: 'AC gas refill', price: 6500, skill: 'AC' },
  { id: 'tyres', name: 'New tyres (pair)', price: 36000, skill: 'Tyres & alignment' },
  { id: 'clutch', name: 'Clutch overhaul', price: 45000, skill: 'Transmission' },
  { id: 'atf', name: 'Gearbox oil change', price: 9000, skill: 'Transmission' },
  { id: 'dent', name: 'Dent repair and paint', price: 15000, skill: 'Body & paint' },
];
export const WORK = [...PACKAGES, ...REPAIRS];
export const workById = id => WORK.find(w => w.id === id);

// What the customer says is wrong; the skill decides which mechanic fits best.
export const CONCERNS = [
  { name: 'Brake noise or weak brakes', skill: 'Brakes' },
  { name: 'Warning light on', skill: 'Diagnostics' },
  { name: 'Overheating', skill: 'Engine' },
  { name: 'AC not cooling', skill: 'AC' },
  { name: 'Hard to start', skill: 'Electrical' },
  { name: 'Knocking over bumps', skill: 'Suspension' },
  { name: 'Pulls to one side', skill: 'Tyres & alignment' },
  { name: 'Oil leak', skill: 'Engine' },
  { name: 'Rough gear change', skill: 'Transmission' },
  { name: 'Accident damage', skill: 'Body & paint' },
  { name: 'Electrical fault', skill: 'Electrical' },
];

// Inspection points. `fix` is the work offered with one tap when a point needs attention.
export const CHECKS = [
  { name: 'Engine oil', fix: 'oil' },
  { name: 'Coolant', fix: 'coolant' },
  { name: 'Brake fluid', fix: 'brake-fluid' },
  { name: 'Battery', fix: 'battery' },
  { name: 'Front brakes', fix: 'pads-f' },
  { name: 'Rear brakes', fix: 'shoes-r' },
  { name: 'Tyres', fix: 'tyres' },
  { name: 'Suspension', fix: 'shocks' },
  { name: 'Lights', fix: 'bulbs' },
  { name: 'Wipers', fix: 'wipers' },
  { name: 'Air filter', fix: 'air-filter' },
  { name: 'AC cooling', fix: 'gas' },
  { name: 'Drive belt', fix: 'belt' },
  { name: 'Leaks underneath', fix: null },
];
export const RATINGS = [{ value: 'ok', label: 'Good' }, { value: 'soon', label: 'Soon' }, { value: 'now', label: 'Urgent' }];

export const QC_CHECKS = ['Road test done', 'No warning lights', 'Fluids topped up', 'Wheel nuts tightened', 'Inside clean, seat covers off', 'Old parts bagged for the customer'];
export const HOLDS = ['Waiting for parts', 'Need a second opinion'];
export const SEND_BACK =['Noise still there', 'Warning light on', 'Leak found', 'Not cleaned', 'A task was missed'];
export const HANDOVER_CHECKS = ['Explained the work done', 'Showed the old parts', 'Handed back the keys'];
export const PAYMENTS = ['Cash', 'Card', 'Bank transfer'];
export const BELONGINGS = ['Spare wheel', 'Jack & tools', 'Documents', 'Phone charger', 'Child seat', 'Dash camera', 'Umbrella', 'Valuables'];
export const FUEL = ['Empty', '1/4', '1/2', '3/4', 'Full'];
export const MAKES = {
  Toyota: ['Corolla', 'Axio', 'Prius', 'Aqua', 'Vitz', 'Premio', 'Land Cruiser'],
  Honda: ['Vezel', 'Fit', 'Grace', 'Civic'],
  Nissan: ['X-Trail', 'Leaf', 'Sunny', 'March'],
  Suzuki: ['Wagon R', 'Alto', 'Swift', 'Every'],
  Mitsubishi: ['Montero', 'Outlander', 'Lancer'],
  Mazda: ['Axela', 'Demio', 'CX-5'],
};
export const NEXT_SERVICE = [{ km: 5000, months: 6 }, { km: 10000, months: 12 }];

export const rid = () => Math.random().toString(36).slice(2, 9);
export const money = n => 'Rs ' + Math.round(n).toLocaleString('en-US');
export const normalizePlate = s => s.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');

export function lineFor(id, state = 'approved') {
  const w = workById(id);
  return { id: rid(), ref: id, name: w.name, skill: w.skill, price: w.price, state, done: false, steps: (w.steps || []).map(name => ({ name, done: false })) };
}
export const lineDone = t => (t.steps.length ? t.steps.every(s => s.done) : t.done);
export const billable = job => job.tasks.filter(t => t.state === 'approved');
export const total = job => billable(job).reduce((sum, t) => sum + t.price, 0);
export const workDone = job => billable(job).length > 0 && billable(job).every(lineDone);
export const progress = job => {
  const parts = billable(job).flatMap(t => (t.steps.length ? t.steps : [t]));
  return [parts.filter(p => p.done).length, parts.length];
};

// After inspection or approval: customer decisions first, then work, else nothing to do.
export function nextStage(job) {
  if (job.tasks.some(t => t.state === 'proposed')) return 'approval';
  return billable(job).length ? 'work' : 'ready';
}

export function neededSkills(job) {
  const fromWork = job.tasks.filter(t => t.state !== 'declined').map(t => t.skill);
  const fromConcerns = job.concerns.map(c => CONCERNS.find(x => x.name === c)?.skill);
  return [...new Set([...fromWork, ...fromConcerns].filter(Boolean))];
}

// Busy = a car on the ramp (inspection or work). Best skill match first, then least busy.
export function rankMechanics(users, jobs, skills) {
  return users.filter(u => u.role === 'mechanic' && u.active).map(m => ({
    m,
    match: skills.filter(s => m.skills.includes(s)).length,
    load: jobs.filter(j => (j.stage === 'inspection' || j.stage === 'work') && j.mechanicIds.includes(m.id)).length,
  })).sort((a, b) => b.match - a.match || a.load - b.load || a.m.name.localeCompare(b.m.name));
}

// Key tags are small numbered tags on the key ring; reuse the lowest free number.
export function freeTag(jobs) {
  const used = new Set(jobs.filter(j => IN_SHOP.includes(j.stage)).map(j => j.tag));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

export function nextServiceAt(odo, { km, months }, from = Date.now()) {
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return { km: odo + km, date: d.getTime() };
}

export function move(job, stage, by, text) {
  job.stage = stage;
  job.stageAt = Date.now();
  job.log.push({ at: job.stageAt, by, text: text || `Moved to ${stageOf(stage).label.toLowerCase()}` });
}

// ---------- demo data ----------
export function seed(now = Date.now()) {
  const min = 60e3, hr = 60 * min, day = 24 * hr;
  const at = (h, m = 0, plusDays = 0) => { const d = new Date(now + plusDays * day); d.setHours(h, m, 0, 0); return d.getTime(); };
  // ponytail: demo passwords in plain text in localStorage. Supabase Auth replaces this when the app goes live.
  const mech = (id, name, phone, skills) => ({ id, role: 'mechanic', name, email: id.slice(2) + '@torquepoint.lk', phone, password: 'mech123', skills, active: true });
  const users = [
    { id: 'u-admin', role: 'admin', name: 'Dilini Perera', email: 'admin@torquepoint.lk', phone: '0771000001', password: 'admin123', skills: [], active: true },
    mech('u-saman', 'Saman Kumara', '0771000002', ['Periodic service', 'Engine', 'Diagnostics']),
    mech('u-kasun', 'Kasun Silva', '0771000003', ['Brakes', 'Suspension', 'Tyres & alignment']),
    mech('u-nimal', 'Nimal Fernando', '0771000004', ['Electrical', 'AC', 'Hybrid', 'Diagnostics']),
    mech('u-sunil', 'Sunil Jayasinghe', '0771000005', ['Transmission', 'Body & paint', 'Engine']),
  ];
  const people = [
    ['Ruwan Wickramasinghe', '0771234567', 'CAB-4521', 'Toyota', 'Corolla', 2016, 86450],
    ['Ayesha Fernando', '0712345678', 'KV-2290', 'Toyota', 'Prius', 2018, 61500],
    ['Malith Gunawardena', '0759876543', 'CAR-1122', 'Honda', 'Vezel', 2019, 45200],
    ['Nadeesha Rajapaksa', '0763456789', 'KX-7845', 'Suzuki', 'Wagon R', 2020, 38900],
    ['Tharindu Jayawardena', '0701112233', 'PH-3307', 'Nissan', 'X-Trail', 2015, 112300],
    ['Shanika de Silva', '0789990011', 'CBB-6610', 'Toyota', 'Aqua', 2017, 70400],
    ['Kamal Perera', '0723334455', 'CAE-9081', 'Mitsubishi', 'Montero', 2014, 152000],
    ['Ishara Bandara', '0745556677', 'CBA-2044', 'Honda', 'Fit', 2014, 98100],
  ];
  const customers = people.map(([name, phone], i) => ({ id: 'c' + (i + 1), name, phone }));
  const vehicles = people.map(([, , plate, make, model, year, odo], i) => ({ id: 'v' + (i + 1), customerId: 'c' + (i + 1), plate, make, model, year, odo }));

  const jobs = [];
  let no = 1040;
  const job = (n, o) => {
    const j = {
      id: ++no, vehicleId: 'v' + n, customerId: 'c' + n, type: 'service', stage: 'booked', tag: null,
      concerns: [], note: '', tasks: [], inspection: {}, checkIn: null, mechanicIds: [], promise: null,
      hold: null, qc: [], qcNote: '', handover: null, bookedFor: null, stageAt: now, log: [], ...o,
    };
    jobs.push(j);
    return j;
  };
  const checkIn = (odo, fuel, damage = {}, belongings = []) => ({ odo, fuel, damage, belongings, at: now - 2 * hr });
  const allChecks = (except = {}) => Object.fromEntries(CHECKS.map(c => [c.name, except[c.name] || 'ok']));
  const done = line => ({ ...line, done: true, steps: line.steps.map(s => ({ ...s, done: true })) });
  const booked = text => ({ at: now - day, by: 'Customer', text });

  job(4, { tasks: [lineFor('minor')], bookedFor: at(14), log: [booked('Booked online for a minor service')] });
  job(6, { type: 'repair', concerns: ['AC not cooling'], bookedFor: at(10, 0, 1), log: [booked('Booked online: AC not cooling')] });
  job(1, {
    type: 'repair', stage: 'inspection', tag: 3, concerns: ['Brake noise or weak brakes', 'Pulls to one side'],
    note: 'Squeals when braking at low speed.', checkIn: checkIn(86450, 2, { 'Rear bumper': 'scratch' }, ['Spare wheel', 'Documents']),
    mechanicIds: ['u-kasun'], promise: at(17), stageAt: now - 35 * min,
    inspection: { 'Engine oil': 'ok', Coolant: 'ok', 'Front brakes': 'now' }, tasks: [lineFor('pads-f', 'proposed')],
    log: [{ at: now - 35 * min, by: 'Dilini Perera', text: 'Checked in, key tag 3' }],
  });
  job(5, {
    stage: 'approval', tag: 5, checkIn: checkIn(112300, 1, { 'Left rear door': 'dent' }, ['Jack & tools']),
    mechanicIds: ['u-saman'], promise: at(17), stageAt: now - 20 * min,
    inspection: allChecks({ Battery: 'now', Suspension: 'soon' }),
    tasks: [lineFor('major'), lineFor('battery', 'proposed'), lineFor('shocks', 'proposed')],
    log: [{ at: now - 90 * min, by: 'Dilini Perera', text: 'Checked in, key tag 5' }, { at: now - 20 * min, by: 'Saman Kumara', text: 'Inspection done, 2 items recommended' }],
  });
  const hybrid = lineFor('hybrid');
  hybrid.steps[0].done = hybrid.steps[1].done = true;
  job(2, {
    stage: 'work', tag: 1, checkIn: checkIn(61500, 3), mechanicIds: ['u-nimal'], promise: at(16), stageAt: now - 70 * min,
    inspection: allChecks({ Wipers: 'soon' }), tasks: [hybrid, lineFor('wipers')],
    log: [{ at: now - 2 * hr, by: 'Dilini Perera', text: 'Checked in, key tag 1' }, { at: now - 70 * min, by: 'Dilini Perera', text: 'Customer approved: Wiper blades' }],
  });
  job(3, {
    type: 'repair', stage: 'qc', tag: 2, concerns: ['Pulls to one side'], checkIn: checkIn(45200, 4),
    mechanicIds: ['u-kasun'], promise: at(15), stageAt: now - 10 * min, inspection: allChecks({ Tyres: 'now' }),
    tasks: [done(lineFor('align')), done(lineFor('tyres'))],
    log: [{ at: now - 10 * min, by: 'Kasun Silva', text: 'Work finished, sent to quality check' }],
  });
  job(7, {
    type: 'repair', stage: 'ready', tag: 4, concerns: ['AC not cooling'], checkIn: checkIn(152000, 2, {}, ['Child seat']),
    mechanicIds: ['u-nimal'], promise: at(13), stageAt: now - 45 * min, inspection: allChecks({ 'AC cooling': 'now' }),
    tasks: [done(lineFor('diag')), done(lineFor('gas'))], qc: [...QC_CHECKS],
    log: [{ at: now - 45 * min, by: 'Dilini Perera', text: 'Passed quality check. Customer notified by SMS' }],
  });
  job(8, {
    stage: 'delivered', tag: 6, checkIn: checkIn(98100, 2), mechanicIds: ['u-saman'], stageAt: now - hr,
    inspection: allChecks(), tasks: [done(lineFor('oil'))], qc: [...QC_CHECKS],
    handover: { method: 'Card', total: 7500, ...nextServiceAt(98100, NEXT_SERVICE[0], now) },
    log: [{ at: now - hr, by: 'Dilini Perera', text: 'Handed over. Paid Rs 7,500 by card' }],
  });
  job(1, {
    stage: 'delivered', tag: 2, checkIn: { ...checkIn(81200, 2), at: now - 95 * day }, mechanicIds: ['u-saman'], stageAt: now - 95 * day,
    inspection: allChecks(), tasks: [done(lineFor('minor'))], qc: [...QC_CHECKS],
    handover: { method: 'Cash', total: 12500, ...nextServiceAt(81200, NEXT_SERVICE[0], now - 95 * day) },
    log: [{ at: now - 95 * day, by: 'Dilini Perera', text: 'Handed over. Paid Rs 12,500 in cash' }],
  });
  return { users, customers, vehicles, jobs, nextJob: no + 1 };
}

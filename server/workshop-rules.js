// Workshop rules shared by the API (workshop.js) and the staff app, so both always agree on the next step.
// Pure: no I/O and no secrets, because the browser loads this file too.

export class RuleError extends Error {}
const need = (ok, message) => { if (!ok) throw new RuleError(message); };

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

// Which skill a service needs, from its category in catalogue.js. Null = anyone can do it.
export function skillFor(category, name) {
  if (/tire|tyre|wheel|puncture/i.test(name)) return 'Tyres & alignment';
  if (/radiator|cooling system|overheat|exhaust|engine service/i.test(name)) return 'Engine';
  return {
    'Routine maintenance': 'Periodic service', 'Brakes & wheels': 'Brakes', 'Steering & suspension': 'Suspension',
    'Transmission & drivetrain': 'Transmission', 'Cooling & AC': 'AC', 'Hybrid & electric': 'Hybrid',
    'Electrical & diagnostics': /diagnostic/i.test(name) ? 'Diagnostics' : 'Electrical',
    Inspections: 'Diagnostics', Bodywork: 'Body & paint',
  }[category] || null;
}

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

// Inspection points. `fix` names the services offered with one tap when a point needs attention.
export const CHECKS = [
  { name: 'Engine oil', fix: ['Oil & Filter Change', 'Oil Change'] },
  { name: 'Coolant', fix: ['Radiator Flush'] },
  { name: 'Brake fluid', fix: ['Brake Fluid Change'] },
  { name: 'Battery', fix: ['Battery & Electrical Check'] },
  { name: 'Front brakes', fix: ['Brake Inspection & Service', 'Brake Service'] },
  { name: 'Rear brakes', fix: ['Brake Inspection & Service', 'Brake Service'] },
  { name: 'Tyres', fix: ['Tire Replacement (Set of 4)'] },
  { name: 'Suspension', fix: ['Suspension Check'] },
  { name: 'Lights', fix: ['Lighting & Signal Check'] },
  { name: 'Wipers', fix: ['Wiper & Washer Service'] },
  { name: 'Air filter', fix: ['Engine Air Filter Service'] },
  { name: 'AC cooling', fix: ['AC Service'] },
  { name: 'Drive belt', fix: ['Drive Belt Inspection'] },
  { name: 'Leaks underneath', fix: ['Engine Oil Leak Check'] },
];
export const RATINGS = [{ value: 'ok', label: 'Good' }, { value: 'soon', label: 'Soon' }, { value: 'now', label: 'Urgent' }];

export const QC_CHECKS = ['Road test done', 'No warning lights', 'Fluids topped up', 'Wheel nuts tightened', 'Inside clean, seat covers off', 'Old parts bagged for the customer'];
export const HOLDS = ['Waiting for parts', 'Need a second opinion'];
export const SEND_BACK = ['Noise still there', 'Warning light on', 'Leak found', 'Not cleaned', 'A task was missed'];
export const HANDOVER_CHECKS = ['Explained the work done', 'Showed the old parts', 'Handed back the keys'];
export const PAYMENTS = ['Cash', 'Card', 'Bank transfer'];
export const BELONGINGS = ['Spare wheel', 'Jack & tools', 'Documents', 'Phone charger', 'Child seat', 'Dash camera', 'Umbrella', 'Valuables'];
export const FUEL = ['Empty', '1/4', '1/2', '3/4', 'Full'];
export const NEXT_SERVICE = [{ km: 5000, months: 6 }, { km: 10000, months: 12 }];

const rid = () => Math.random().toString(36).slice(2, 9);
export const lineFor = ({ id, name, skill, price, est_time }, state = 'approved') =>
  ({ id: rid(), ref: id, name, skill, price, est_time, state, done: false });
export const billable = job => job.tasks.filter(t => t.state === 'approved');
// Added up in cents. partsTotal is stock issued to the job from the inventory.
export const total = job => (billable(job).reduce((sum, t) => sum + Math.round(t.price * 100), 0) + Math.round((job.partsTotal || 0) * 100)) / 100;
export const progress = job => [billable(job).filter(t => t.done).length, billable(job).length];
export const workDone = job => billable(job).length > 0 && billable(job).every(t => t.done);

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

// Free mechanics first (each works on one job at a time), then best skill match.
export function rankMechanics(users, skills) {
  return users.filter(u => u.role === 'mechanic' && u.active)
    .map(m => ({ m, match: skills.filter(s => m.skills.includes(s)).length }))
    .sort((a, b) => a.m.busy - b.m.busy || b.match - a.match || a.m.name.localeCompare(b.m.name));
}

// Key tags are small numbered tags on the key ring; reuse the lowest free number.
export function freeTag(tags) {
  let n = 1;
  while (tags.includes(n)) n++;
  return n;
}

export function nextServiceAt(odo, { km, months }, from = Date.now()) {
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return { km: odo + km, date: d.getTime() };
}

const log = (job, { by, now }, text) => job.log.push({ at: now, by, text });
function move(job, stage, ctx, text) {
  job.stage = stage;
  job.stageAt = ctx.now;
  log(job, ctx, text);
}

function checkTeam(job, ids, users) {
  need(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length, 'Pick at least one mechanic.');
  return ids.map(id => {
    const m = users.find(u => u.role === 'mechanic' && u.id === id);
    need(m?.active, 'That mechanic is no longer available.');
    need(!m.busy || job.mechanicIds.includes(id), `${m.name} is on another job.`);
    return m.name.split(' ')[0];
  }).join(' and ');
}
const known = (list, allowed) => (Array.isArray(list) ? allowed.filter(x => list.includes(x)) : []);

// Drop-off at the counter. A booked service keeps the price the customer was quoted.
export function checkIn(job, body, ctx) {
  need(job.stage === 'booked', 'This booking is already checked in.');
  const refs = Array.isArray(body.refs) ? [...new Set(body.refs)] : [];
  const tasks = refs.map(ref => job.tasks.find(t => t.ref === ref) || lineFor(ctx.work.find(w => w.id === ref) || need(false, 'A service is no longer offered. Pick again.')));
  const concerns = known(body.concerns, CONCERNS.map(c => c.name));
  need(['service', 'repair'].includes(body.type), 'Choose service or repair.');
  need(tasks.length || (body.type === 'repair' && concerns.length), body.type === 'service' ? 'Pick at least one service.' : 'Pick what the customer reports.');
  need(Number.isSafeInteger(body.odo) && body.odo >= (ctx.lastOdo || 0) && body.odo < 1e7, 'Check the odometer reading. It can’t be lower than last time.');
  need(FUEL[body.fuel], 'Tap the fuel level.');
  const damage = Object.fromEntries(Object.entries(body.damage || {}).slice(0, 20).filter(([zone, mark]) => zone.length < 30 && ['scratch', 'dent'].includes(mark)));
  checkTeam(job, body.mechanicIds, ctx.users);
  Object.assign(job, {
    type: body.type, tag: ctx.tag, concerns, tasks, note: String(body.note ?? '').trim().slice(0, 1000), mechanicIds: body.mechanicIds,
    promise: Number.isSafeInteger(body.promise) ? body.promise : null, odo: body.odo,
    checkIn: { odo: body.odo, fuel: body.fuel, damage, belongings: known(body.belongings, BELONGINGS), at: ctx.now },
  });
  move(job, 'inspection', ctx, `Checked in, key tag ${ctx.tag}`);
}

// Every other change to a job. ctx = { by, now, work, users }.
const names = tasks => tasks.map(t => t.name).join(', ');
const ACTIONS = {
  rate: { by: 'mechanic', at: ['inspection'], run(job, { checks }) {
    for (const [name, rating] of Object.entries(checks || {})) {
      need(CHECKS.some(c => c.name === name) && RATINGS.some(r => r.value === rating), 'Unknown inspection point.');
      job.inspection[name] = rating;
    }
  } },
  recommend: { by: 'mechanic', at: ['inspection'], run(job, { ref, on }, { work }) {
    job.tasks = job.tasks.filter(t => t.ref !== ref || t.state !== 'proposed');
    if (!on) return;
    need(!billable(job).some(t => t.ref === ref), 'That work is already agreed.');
    job.tasks.push(lineFor(work.find(w => w.id === ref) || need(false, 'That service is no longer offered.'), 'proposed'));
  } },
  inspected: { by: 'mechanic', at: ['inspection'], run(job, _, ctx) {
    need(CHECKS.every(c => job.inspection[c.name]), 'Rate every inspection point first.');
    const proposed = job.tasks.filter(t => t.state === 'proposed');
    move(job, nextStage(job), ctx, proposed.length ? `Inspection done, ${proposed.length} recommended: ${names(proposed)}` : 'Inspection done, nothing extra found');
  } },
  tick: { by: 'mechanic', at: ['work'], run(job, { line, done }) {
    const t = billable(job).find(x => x.id === line);
    need(t, 'That work is no longer on this job.');
    t.done = !!done;
  } },
  hold: { by: 'mechanic', at: ['work'], run(job, { reason }, ctx) {
    need(reason == null || HOLDS.includes(reason), 'Pick a hold reason.');
    job.hold = reason ?? null;
    log(job, ctx, reason ? 'On hold: ' + reason.toLowerCase() : 'Back to work');
  } },
  finish: { by: 'mechanic', at: ['work'], run(job, _, ctx) {
    need(workDone(job), 'Tick all the work first.');
    Object.assign(job, { qc: [], qcNote: '', hold: null });
    move(job, 'qc', ctx, 'Work finished, sent to quality check');
  } },
  answer: { by: 'desk', at: ['approval'], run(job, { answers }, ctx) {
    const proposed = job.tasks.filter(t => t.state === 'proposed');
    need(proposed.every(t => ['approved', 'declined'].includes(answers?.[t.id])), 'Answer every item first.');
    proposed.forEach(t => { t.state = answers[t.id]; });
    const said = state => names(proposed.filter(t => t.state === state));
    move(job, nextStage(job), ctx, [said('approved') && 'Customer approved: ' + said('approved'), said('declined') && 'Declined: ' + said('declined')].filter(Boolean).join('. '));
  } },
  qc: { by: 'desk', at: ['qc'], run(job, { check, on }) {
    need(QC_CHECKS.includes(check), 'Unknown check.');
    job.qc = QC_CHECKS.filter(q => (q === check ? on : job.qc.includes(q)));
  } },
  pass: { by: 'desk', at: ['qc'], run(job, _, ctx) {
    need(QC_CHECKS.every(q => job.qc.includes(q)), 'Tick every check first.');
    move(job, 'ready', ctx, 'Passed quality check');
  } },
  sendback: { by: 'desk', at: ['qc'], run(job, { reasons }, ctx) {
    const why = known(reasons, SEND_BACK).join(', ');
    need(why, 'Pick what needs fixing.');
    Object.assign(job, { qc: [], qcNote: why });
    move(job, 'work', ctx, 'Sent back: ' + why.toLowerCase());
  } },
  handover: { by: 'desk', at: ['ready'], run(job, { method, plan, total: shown }, ctx) {
    const amount = total(job);
    need(shown === amount, 'The total changed. Check it and take payment again.');
    need(job.paid || PAYMENTS.includes(method), 'Pick how they paid.');
    need(NEXT_SERVICE[plan], 'Pick the next service.');
    job.handover = { method: job.paid ? null : method, total: amount, ...nextServiceAt(job.odo, NEXT_SERVICE[plan], ctx.now), at: ctx.now };
    move(job, 'delivered', ctx, job.paid ? 'Handed over. Already paid' : `Handed over. Paid Rs ${amount.toLocaleString('en-US')} by ${method.toLowerCase()}`);
    job.paid = true;
  } },
  team: { by: 'desk', at: ['inspection', 'approval', 'work'], run(job, { ids }, ctx) {
    const team = checkTeam(job, ids, ctx.users);
    job.mechanicIds = ids;
    log(job, ctx, 'Mechanics changed to ' + team);
  } },
};
export const actionBy = action => (Object.hasOwn(ACTIONS, action) ? ACTIONS[action].by : null);
export function applyAction(job, action, body, ctx) {
  const rule = actionBy(action) && ACTIONS[action];
  need(rule, 'Unknown action.');
  need(rule.at.includes(job.stage), 'This job has moved on. Check it and try again.');
  rule.run(job, body || {}, ctx);
}

import { useState, useSyncExternalStore } from 'react';
import { Check, ChevronLeft, Phone, KeyRound } from 'lucide-react';
import { DRIVES, STAGES, FUEL, engineText, money, total, rankMechanics } from './data';
import { signOut } from './store';
import { PartMap, profileOf } from './parts';
import { glide, Avatar, Chips, Plate, SearchBox, TopBar, Track } from '../../ui/ui.jsx';

// Shared with the other apps. What follows is only for the workshop.
export * from '../../ui/ui.jsx';

// ---------- lookups ----------
export const vehicleOf = (db, j) => db.vehicles.find(v => v.id === j.vehicleId);
export const customerOf = (db, j) => db.customers.find(c => c.id === j.customerId);
export const teamOf = (db, j) => j.mechanicIds.map(id => db.users.find(u => u.id === id)).filter(Boolean);
export const firstNames = team => team.map(m => m.name.split(' ')[0]).join(' and ');
export const carName = v => `${v.make} ${v.model}${v.year ? ' ' + v.year : ''}`;

// ---------- routing: #/job/1042 -> ['job', '1042'] ----------
let toTop = false;
function onHash(f) {
  const turn = () => glide(() => { f(); if (toTop) scrollTo(0, 0); toTop = false; });
  addEventListener('hashchange', turn);
  return () => removeEventListener('hashchange', turn);
}
export function useRoute() {
  return useSyncExternalStore(onHash, () => location.hash).replace(/^#\/?/, '').split('/');
}
export const go = path => { toTop = true; location.hash = '/' + path; };

// ---------- time ----------
export const dayLabel = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60e3);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return dayLabel(ts);
}
// mid = used inside a sentence ("handed over today, 7:18 PM").
export function when(ts, mid) {
  const midnight = t => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(ts) - midnight(Date.now())) / 864e5);
  const named = { 0: 'Today', 1: 'Tomorrow', [-1]: 'Yesterday' }[days];
  const day = named ? (mid ? named.toLowerCase() : named) : dayLabel(ts);
  return `${day}, ${new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

// ---------- frame ----------
const ROLES = { admin: 'Admin', staff: 'Front desk', mechanic: 'Mechanic' };
export const WorkshopBar = ({ user, ...nav }) => <TopBar user={user} role={ROLES[user.role]} link={path => ({ href: '#/' + path })} onSignOut={() => signOut()} {...nav} />;

export function JobHead({ job, v, c, back = '', showPhone = true }) {
  return (
    <header className="job-head">
      <a className="back" href={'#/' + back}><ChevronLeft size={18} aria-hidden />Back</a>
      <div className="job-head-main">
        <Plate no={v.plate} big id={job.id} />
        <div>
          <h1>{carName(v)}</h1>
          <p className="sub">
            {c.name}
            {showPhone && c.phone && <a className="call" href={'tel:' + c.phone}><Phone size={14} aria-hidden />{c.phone}</a>}
          </p>
        </div>
        <p className="job-head-tags">
          {job.type === 'repair' ? 'Repair' : 'Service'}, job {job.id}
          {job.tag && <span className="tag" title="Key tag"><KeyRound size={14} aria-hidden />{job.tag}</span>}
        </p>
      </div>
    </header>
  );
}

// The real service list, grouped by category. Search or open a group, then tap.
export function ServicePicker({ work, value, onChange, label }) {
  const [q, setQ] = useState('');
  const [start] = useState(value); // groups that begin with something picked start open
  const find = q.trim().toLowerCase();
  const groups = {};
  for (const w of work) if (!find || w.name.toLowerCase().includes(find)) (groups[w.category] ??= []).push(w);
  const names = Object.keys(groups).sort((a, b) => (b === 'Booked') - (a === 'Booked') || a.localeCompare(b));
  return (
    <div className="services">
      <SearchBox wide value={q} onChange={setQ} placeholder="Find a service" />
      {names.map(name => {
        const picked = groups[name].filter(w => value.includes(w.id)).length;
        return (
          <details key={name + !!find} open={!!find || groups[name].some(w => start.includes(w.id))}>
            <summary>{name}<span className="muted small">{picked ? `${picked} picked` : groups[name].length}</span></summary>
            <Chips multi label={`${label}: ${name}`} options={groups[name].map(w => ({ value: w.id, label: w.name, hint: money(w.price) }))} value={value} onChange={onChange} />
          </details>
        );
      })}
      {!names.length && <p className="muted">{find ? 'No service matches that.' : 'No services yet. Add them under Services in the admin app.'}</p>}
    </div>
  );
}

export const StageTrack = ({ stage }) => <Track steps={STAGES.map(s => s.label)} at={STAGES.findIndex(s => s.key === stage)} label="Job progress" />;

// ---------- vehicle condition ----------
export function FuelGauge({ value, onChange }) {
  return (
    <div className="fuel" role="radiogroup" aria-label="Fuel level">
      {FUEL.map((f, i) => (
        <button type="button" key={f} role="radio" aria-checked={value === i} disabled={!onChange}
          className={'fuel-seg' + (value != null && i <= value ? ' filled' : '')} onClick={() => onChange(i)}>{f}</button>
      ))}
    </div>
  );
}

// ---------- job pieces shared by both roles ----------
const STATE_LABEL = { proposed: 'Waiting for approval', declined: 'Declined' };
export function Lines({ job }) {
  if (!job.tasks.length && !job.parts.length) return <p className="muted">No work added yet.</p>;
  return (
    <>
      <ul className="lines">
        {job.tasks.map(t => (
          <li key={t.id} className={'line ' + t.state}>
            <span className="line-name">
              {t.state === 'approved' && t.done && <Check size={16} className="done-tick" aria-label="Done" />}
              {t.name}
              {STATE_LABEL[t.state] && <span className={'state ' + t.state}>{STATE_LABEL[t.state]}</span>}
            </span>
            <span className="line-price">{money(t.price)}</span>
          </li>
        ))}
        {job.parts.map(p => <li key={'p' + p.issue} className="line"><span className="line-name">{p.name} × {p.quantity}</span><span className="line-price">{money(p.amount)}</span></li>)}
      </ul>
      <p className="line-total"><span>Total</span><strong>{money(total(job))}</strong></p>
    </>
  );
}

export function CheckInRecord({ job, vehicle }) {
  const c = job.checkIn, profile = profileOf(job, vehicle);
  return (
    <section className="panel">
      <h3>Check-in</h3>
      {job.concerns.length > 0 && <p><span className="muted">Reported: </span>{job.concerns.join(', ')}</p>}
      {job.note && <blockquote className="quote">{job.note}</blockquote>}
      {c ? (
        <>
          <dl className="facts">
            <div><dt>Odometer</dt><dd>{c.odo.toLocaleString('en-US')} km</dd></div>
            <div><dt>Fuel</dt><dd>{FUEL[c.fuel]}</dd></div>
            {job.promise && <div><dt>Promised</dt><dd>{when(job.promise)}</dd></div>}
          </dl>
          <p><span className="muted">Engine: </span>{engineText(profile)}. {DRIVES[profile.drive]}.</p>
          {c.belongings.length > 0 && <p><span className="muted">Left in the car: </span>{c.belongings.join(', ')}</p>}
          <h3>Condition at drop-off</h3>
          <PartMap profile={profile} value={c.damage} />
        </>
      ) : <p className="muted">Not checked in yet.</p>}
    </section>
  );
}

// Mechanics ranked for the job: matching skills highlighted, busy ones lower down.
export function MechPicker({ db, skills, value, onChange }) {
  const ranked = rankMechanics(db.users, skills);
  const [had] = useState(value); // already on this job, so not "busy elsewhere"
  if (!ranked.length) return <p className="muted">No active mechanics. Add one under Mechanics.</p>;
  return (
    <div className="mech-pick">
      {ranked.map(({ m, match }, i) => {
        const on = value.includes(m.id), taken = m.busy && !had.includes(m.id);
        return (
          <button type="button" key={m.id} className={'mech-row' + (on ? ' on' : '')} aria-pressed={on} disabled={taken}
            onClick={() => onChange(on ? value.filter(x => x !== m.id) : [...value, m.id])}>
            <Avatar name={m.name} />
            <span className="mech-row-main">
              <strong>{m.name}{i === 0 && match > 0 && !taken && <em className="best">Best match</em>}</strong>
              <span className="skills">{m.skills.map(s => <span key={s} className={'skill' + (skills.includes(s) ? ' match' : '')}>{s}</span>)}</span>
            </span>
            <span className="mech-row-load">{taken ? 'On another job' : m.busy ? 'On this job' : 'Free now'}</span>
            <span className="tick" aria-hidden>{on && <Check size={18} />}</span>
          </button>
        );
      })}
    </div>
  );
}

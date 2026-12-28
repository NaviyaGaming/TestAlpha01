import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, CircleCheck, TriangleAlert, X, LogOut, ChevronLeft, Phone, KeyRound } from 'lucide-react';
import { STAGES, FUEL, money, total, rankMechanics } from './data';
import { signOut } from './store';

// ---------- lookups ----------
export const vehicleOf = (db, j) => db.vehicles.find(v => v.id === j.vehicleId);
export const customerOf = (db, j) => db.customers.find(c => c.id === j.customerId);
export const teamOf = (db, j) => j.mechanicIds.map(id => db.users.find(u => u.id === id)).filter(Boolean);
export const firstNames = team => team.map(m => m.name.split(' ')[0]).join(' and ');
export const carName = v => `${v.make} ${v.model}${v.year ? ' ' + v.year : ''}`;

// ---------- routing: #/job/1042 -> ['job', '1042'] ----------
const onHash = f => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f));
export function useRoute() {
  return useSyncExternalStore(onHash, () => location.hash).replace(/^#\/?/, '').split('/');
}
export const go = path => { location.hash = '/' + path; scrollTo(0, 0); };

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
export function TopBar({ user, children }) {
  return (
    <header className="topbar">
      <a className="brand" href="#/"><img src="/logo-mark.png" alt="" />TorquePoint</a>
      {children}
      <div className="who">
        <Avatar name={user.name} />
        <span className="who-name">{user.name}<small>{{ admin: 'Admin', staff: 'Front desk', mechanic: 'Mechanic' }[user.role]}</small></span>
        <button className="icon-btn" onClick={() => signOut()} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
      </div>
    </header>
  );
}

export function JobHead({ job, v, c, back = '', showPhone = true }) {
  return (
    <header className="job-head">
      <a className="back" href={'#/' + back}><ChevronLeft size={18} aria-hidden />Back</a>
      <div className="job-head-main">
        <Plate no={v.plate} big />
        <div>
          <h1>{carName(v)}</h1>
          <p className="sub">
            {c.name}
            {showPhone && c.phone && <a className="call" href={'tel:' + c.phone}><Phone size={14} aria-hidden />{c.phone}</a>}
          </p>
        </div>
        <p className="job-head-tags">
          <span className="pill">{job.type === 'repair' ? 'Repair' : 'Service'}</span>
          {job.tag && <span className="tag" title="Key tag"><KeyRound size={14} aria-hidden />{job.tag}</span>}
          <span className="muted small">Job {job.id}</span>
        </p>
      </div>
    </header>
  );
}

// A whole-row tick box: easy to hit with a thumb or a gloved finger.
export function CheckRow({ on, onClick, children }) {
  return (
    <button type="button" className={'check-row' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick}>
      <span className="box" aria-hidden>{on && <Check size={18} />}</span>
      <span>{children}</span>
    </button>
  );
}

// ---------- small pieces ----------
export const Plate = ({ no, big }) => <span className={'plate' + (big ? ' big' : '') + (no ? '' : ' none')}>{no || 'No plate'}</span>;

const TONES = ['#DCE4F5', '#DDEBDD', '#F2E3CF', '#E7DFF1', '#D8ECEE'];
export function Avatar({ name }) {
  const tone = TONES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % TONES.length];
  return <span className="avatar" style={{ background: tone }} title={name}>{name.split(/\s+/).map(p => p[0]).slice(0, 2).join('')}</span>;
}

// Tap-to-pick buttons. Strings or { value, label, hint }. multi = array value, else single (tap again to clear).
export function Chips({ options, value, onChange, multi, label }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(o => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        const on = multi ? value.includes(opt.value) : value === opt.value;
        const next = multi ? (on ? value.filter(v => v !== opt.value) : [...value, opt.value]) : on ? null : opt.value;
        return (
          <button type="button" key={opt.value} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange(next)}>
            {on && multi && <Check size={16} aria-hidden />}
            {opt.label}
            {opt.hint && <small>{opt.hint}</small>}
          </button>
        );
      })}
    </div>
  );
}

// Segmented choice, used for inspection ratings (Good / Soon / Urgent).
export function Seg({ options, value, onChange, label }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button type="button" key={o.value} role="radio" aria-checked={value === o.value}
          className={`seg-btn ${o.value}${value === o.value ? ' on' : ''}`} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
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
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Find a service" aria-label="Find a service" />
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

export function Track({ stage }) {
  const at = STAGES.findIndex(s => s.key === stage);
  return (
    <ol className="track" aria-label="Job progress">
      {STAGES.map((s, i) => (
        <li key={s.key} className={i < at ? 'past' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="dot">{i < at ? <Check size={14} aria-hidden /> : i + 1}</span>
          <span className="track-label">{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
    ref.current.querySelector('input, textarea')?.focus(); // autoFocus can't work while the dialog is still closed
  }, []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={e => e.target === ref.current && ref.current.close()}>
      <div className="sheet-inner">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current.close()}><X /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

let pushToast = () => {};
export const toast = (msg, bad) => pushToast(msg, bad);
export function Toasts() {
  const [list, setList] = useState([]);
  useEffect(() => {
    pushToast = (msg, bad) => {
      const id = Symbol();
      setList(l => [...l, { id, msg, bad }]);
      setTimeout(() => setList(l => l.filter(t => t.id !== id)), bad ? 7000 : 3500);
    };
  }, []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t, i) => <div key={i} className={'toast' + (t.bad ? ' bad' : '')}>{t.bad ? <TriangleAlert size={18} aria-hidden /> : <CircleCheck size={18} aria-hidden />}{t.msg}</div>)}
    </div>
  );
}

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

// Car seen from above, front at the top. Tap a panel: once = scratch, twice = dent, three times = clear.
const ZONES = [
  ['Front bumper', 55, 14, 110, 26], ['Bonnet', 45, 44, 130, 76],
  ['Left front door', 39, 124, 34, 62], ['Left rear door', 39, 190, 34, 62], ['Roof', 77, 124, 66, 128],
  ['Right front door', 147, 124, 34, 62], ['Right rear door', 147, 190, 34, 62],
  ['Boot', 45, 256, 130, 76], ['Rear bumper', 55, 336, 110, 28],
  ['Left front wheel', 11, 62, 22, 48], ['Right front wheel', 187, 62, 22, 48],
  ['Left rear wheel', 11, 272, 22, 48], ['Right rear wheel', 187, 272, 22, 48],
];
const MARKS = [undefined, 'scratch', 'dent'];
export function DamageMap({ value, onChange }) {
  const cycle = zone => {
    const next = { ...value }, mark = MARKS[(MARKS.indexOf(value[zone]) + 1) % MARKS.length];
    if (mark) next[zone] = mark; else delete next[zone];
    onChange(next);
  };
  const marked = Object.entries(value);
  return (
    <figure className="damage">
      <svg viewBox="0 -18 220 398" role="group" aria-label="Car seen from above, front at the top">
        <text x="110" y="-5" textAnchor="middle" className="damage-front">Front</text>
        <rect className="car-body" x="33" y="8" width="154" height="364" rx="50" />
        {ZONES.map(([zone, x, y, w, h]) => (
          <rect key={zone} x={x} y={y} width={w} height={h} rx="8" className={'zone ' + (value[zone] || '')}
            {...(onChange && {
              role: 'button', tabIndex: 0, 'aria-label': `${zone}: ${value[zone] || 'no damage'}`,
              onClick: () => cycle(zone),
              onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycle(zone); } },
            })}>
            <title>{zone}</title>
          </rect>
        ))}
      </svg>
      <figcaption>
        {onChange && <p className="muted small">Tap a panel once for a scratch, twice for a dent, again to clear.</p>}
        {marked.length ? (
          <ul className="marks">{marked.map(([z, m]) => <li key={z}><span className={'mark ' + m} />{z}: {m}</li>)}</ul>
        ) : <p className="muted small">No damage marked.</p>}
      </figcaption>
    </figure>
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

export function CheckInRecord({ job }) {
  const c = job.checkIn;
  return (
    <section className="panel">
      <h3>Check-in</h3>
      {job.concerns.length > 0 && <p><span className="muted">Customer says: </span>{job.concerns.join(', ')}</p>}
      {job.note && <blockquote className="quote">{job.note}</blockquote>}
      {c ? (
        <>
          <dl className="facts">
            <div><dt>Odometer</dt><dd>{c.odo.toLocaleString('en-US')} km</dd></div>
            <div><dt>Fuel</dt><dd>{FUEL[c.fuel]}</dd></div>
            {job.promise && <div><dt>Promised</dt><dd>{when(job.promise)}</dd></div>}
          </dl>
          {Object.keys(c.damage).length > 0 ? <DamageMap value={c.damage} /> : <p className="muted">No damage marked.</p>}
          {c.belongings.length > 0 && <p><span className="muted">Left in the car: </span>{c.belongings.join(', ')}</p>}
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

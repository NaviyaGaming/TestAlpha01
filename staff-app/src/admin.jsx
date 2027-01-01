import { useEffect, useState } from 'react';
import { Plus, Search, Phone, ChevronRight, ChevronLeft, KeyRound, CirclePause, Pencil, UserPlus, Shuffle, Undo2, Wrench, TriangleAlert, Printer } from 'lucide-react';
import { useDb, act, api, refresh } from './store';
import {
  STAGES, stageOf, IN_SHOP, CONCERNS, SKILLS, CHECKS, QC_CHECKS, SEND_BACK, HANDOVER_CHECKS, PAYMENTS,
  BELONGINGS, MAKES, NEXT_SERVICE, money, total, billable, servicesFor, neededSkills, nextStage, nextServiceAt,
  progress, normalizePlate, validPlate, plateHelp, samePhone, vehicleTypes, fuels, maxYear, rankMechanics,
  SLOTS, dateError, lastBookingDay, slotStarted, today,
} from './data';
import {
  Plate, Avatar, Chips, Seg, Track, Sheet, CheckRow, JobHead, TopBar, toast, useRoute, go, ago, when, dayLabel,
  vehicleOf, customerOf, teamOf, firstNames, carName, DamageMap, FuelGauge, Lines, CheckInRecord, MechPicker, ServicePicker,
} from './ui';

const NAV = [['', 'Workshop'], ['history', 'History'], ['mechanics', 'Mechanics']];

export function AdminApp({ user }) {
  const [page, id] = useRoute();
  const views = {
    job: () => <AdminJob id={+id} user={user} />,
    checkin: () => <CheckIn key={id || 'walk-in'} id={id ? +id : null} user={user} />,
    book: () => <BookVisit />,
    history: () => <History />,
    ...(user.role === 'admin' && { mechanics: () => <Mechanics /> }), // the front desk can't manage accounts
  };
  const tab = views[page] && !['job', 'checkin', 'book'].includes(page) ? page : '';
  return (
    <>
      <TopBar user={user}>
        <nav className="tabs" aria-label="Main">
          {NAV.filter(([path]) => path !== 'mechanics' || user.role === 'admin').map(([path, label]) => <a key={label} href={'#/' + path} aria-current={tab === path ? 'page' : undefined}>{label}</a>)}
        </nav>
      </TopBar>
      <main className="page">{(views[page] || (() => <Board />))()}</main>
    </>
  );
}

// Plate (with or without dashes), customer name or phone.
function matches(db, job, q) {
  const find = q.trim().toLowerCase();
  if (!find) return true;
  const v = vehicleOf(db, job), c = customerOf(db, job), bare = s => s.toLowerCase().replace(/[\s-]/g, '');
  return bare(v.plate || '').includes(bare(find)) || c.name.toLowerCase().includes(find) || c.phone.includes(find);
}
const workSummary = job => [...job.concerns, ...billable(job).map(t => t.name)].slice(0, 2).join(', ') || 'To be decided';
const isToday = ts => new Date(ts).toDateString() === new Date().toDateString();

function SearchBox({ value, onChange }) {
  return (
    <label className="search">
      <Search size={18} aria-hidden />
      <input type="search" placeholder="Plate, name or phone" value={value} onChange={e => onChange(e.target.value)} aria-label="Find a vehicle" />
    </label>
  );
}

// ---------- board ----------
function Board() {
  const db = useDb();
  const [q, setQ] = useState('');
  const open = db.jobs.filter(j => j.stage !== 'delivered' && matches(db, j, q));
  const inShop = db.jobs.filter(j => IN_SHOP.includes(j.stage)).length;
  const handed = db.jobs.filter(j => j.stage === 'delivered' && isToday(j.stageAt)).length;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Workshop</h1>
          <p className="sub">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. {inShop} vehicle{inShop === 1 ? '' : 's'} in, {handed} handed over today.</p>
        </div>
        <div className="head-actions">
          <SearchBox value={q} onChange={setQ} />
          <button className="btn" onClick={() => go('book')}>Book a visit</button>
          <button className="btn primary" onClick={() => go('checkin')}><Plus size={18} aria-hidden />Check in a vehicle</button>
        </div>
      </header>
      <div className="lanes">
        {STAGES.filter(s => s.key !== 'delivered').map(s => {
          const list = open.filter(j => j.stage === s.key)
            .sort((a, b) => (s.key === 'booked' ? a.bookedFor - b.bookedFor : a.stageAt - b.stageAt));
          return (
            <section className={'lane ' + s.owner} key={s.key} aria-labelledby={'lane-' + s.key}>
              <header className="lane-head">
                <h2 id={'lane-' + s.key}>{s.label}</h2>
                <span className="count">{list.length}</span>
              </header>
              <p className="lane-owner">{s.owner === 'admin' ? 'Your move' : 'Mechanic’s move'}</p>
              {list.map(j => <JobCard key={j.id} job={j} db={db} />)}
              {!list.length && <p className="lane-empty">Nothing here</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}

function JobCard({ job, db }) {
  const v = vehicleOf(db, job), c = customerOf(db, job), s = stageOf(job.stage), team = teamOf(db, job);
  const mine = s.owner === 'admin';
  const [done, all] = progress(job);
  return (
    <button className={'job-card' + (mine ? ' mine' : '')} onClick={() => go((job.stage === 'booked' ? 'checkin/' : 'job/') + job.id)}>
      <span className="job-card-top">
        <Plate no={v.plate} />
        {job.tag && <span className="tag" title="Key tag"><KeyRound size={14} aria-hidden />{job.tag}</span>}
      </span>
      <span className="job-card-car">{carName(v)}</span>
      <span className="job-card-who">{c.name}</span>
      <span className="job-card-what">{job.type === 'repair' ? 'Repair' : 'Service'}: {workSummary(job)}</span>
      {job.hold && <span className="hold"><CirclePause size={14} aria-hidden />{job.hold}</span>}
      {job.stage === 'work' && all > 0 && <span className="bar" role="img" aria-label={`${done} of ${all} steps done`}><span style={{ width: `${(done / all) * 100}%` }} /></span>}
      <span className="job-card-foot">
        <span className="team">{team.map(m => <Avatar key={m.id} name={m.name} />)}</span>
        <span className="since">{job.stage === 'booked' ? when(job.bookedFor) : ago(job.stageAt)}</span>
      </span>
      {mine
        ? <span className="next">{s.action}<ChevronRight size={16} aria-hidden /></span>
        : <span className="with">With {firstNames(team) || 'nobody yet'}</span>}
    </button>
  );
}

// ---------- check-in: drop-off at the counter, walk-in or booked ----------
const STEPS = ['Vehicle', 'Job', 'Condition', 'Mechanic'];

function promiseOptions() {
  const at = (h, plusDays = 0) => { const d = new Date(); d.setDate(d.getDate() + plusDays); d.setHours(h, 0, 0, 0); return d.getTime(); };
  return [at(13), at(15), at(17), at(10, 1), at(17, 1)].filter(t => t > Date.now() + 30 * 60e3).slice(0, 4).map(t => ({ value: t, label: when(t) }));
}

// The vehicle step, shared by check-in and booking: pick a saved vehicle or fill in a new one.
const NO_VEHICLE = { vehicleId: null, query: '', plate: '', make: null, model: '', year: '', carType: null, carFuel: null, name: '', phone: '' };
const digits = s => s.replace(/\D/g, '');
const knownCustomerOf = (db, f) => (f.vehicleId ? undefined : db.customers.find(c => samePhone(c.phone, f.phone)));
const newVehicleProblem = (db, f) => (!validPlate(f.plate) ? plateHelp
  : db.vehicles.some(v => !v.loose && v.plate === validPlate(f.plate)) ? 'This plate is already saved. Pick it from the list.'
  : !f.make?.trim() || !f.model.trim() ? 'Pick the make and model.'
  : !(f.year >= 1950 && f.year <= maxYear()) ? 'Type the year it was made.'
  : !f.carType ? 'Pick the kind of vehicle.'
  : !f.carFuel ? 'Pick what it runs on.'
  : !knownCustomerOf(db, f) && !f.name.trim() ? 'Add the customer’s name.'
  : !/^\d{10}$/.test(digits(f.phone)) ? 'Add a 10-digit phone number.' : '');
async function saveVehicle(db, f) {
  if (f.vehicleId) return f.vehicleId;
  const owner = knownCustomerOf(db, f) || await api('/admin/customers', { name: f.name, phone: digits(f.phone) });
  return (await api(`/admin/customers/${owner.id}/vehicles`, { type: f.carType, make: f.make, model: f.model, year: f.year, plate_no: f.plate, fuel: f.carFuel })).id;
}

function PickedVehicle({ vehicle, owner, onChange }) {
  return (
    <div className="picked">
      <Plate no={vehicle.plate} big />
      <div>
        <h2>{carName(vehicle)}</h2>
        <p>{owner.name} {owner.phone && <a className="call" href={'tel:' + owner.phone}><Phone size={14} aria-hidden />{owner.phone}</a>}</p>
        {vehicle.odo > 0 && <p className="muted">Last odometer {vehicle.odo.toLocaleString('en-US')} km</p>}
      </div>
      {onChange && <button className="btn" onClick={onChange}>Change</button>}
    </div>
  );
}

function StepList({ steps, step, setStep }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={s} className={i < step ? 'past' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}>
          <button type="button" disabled={i >= step} onClick={() => setStep(i)}><span className="dot">{i + 1}</span>{s}</button>
        </li>
      ))}
    </ol>
  );
}

function CheckIn({ id, user }) {
  const db = useDb();
  const booked = id ? db.jobs.find(j => j.id === id && j.stage === 'booked') : null;
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState(() => ({
    ...NO_VEHICLE, vehicleId: booked?.vehicleId || null,
    type: booked?.type || null,
    refs: booked ? booked.tasks.map(t => t.ref) : [],
    concerns: booked?.concerns || [], note: booked?.note || '',
    odo: '', fuel: null, damage: {}, belongings: [], mechanicIds: booked?.mechanicIds || [], promise: null,
  }));
  const set = patch => setF(prev => ({ ...prev, ...patch }));
  if (id && !booked) return <Missing text="This booking is already checked in." />;

  const vehicle = f.vehicleId && db.vehicles.find(v => v.id === f.vehicleId);
  const owner = vehicle && db.customers.find(c => c.id === vehicle.customerId);
  const inShop = vehicle && db.jobs.find(j => j.vehicleId === vehicle.id && IN_SHOP.includes(j.stage));
  const otherBooking = vehicle && !booked && db.jobs.find(j => j.vehicleId === vehicle.id && j.stage === 'booked');
  // What was booked keeps its quoted price; everything else comes from the service list for this vehicle.
  const booking = booked?.tasks || [];
  const car = vehicle || { make: f.make, model: f.model, type: f.carType, fuel: f.carFuel };
  const work = [
    ...booking.map(t => ({ ...t, id: t.ref, category: 'Booked' })),
    ...servicesFor(db.work, { model: car.model || '', type: car.type || '', fuel: car.fuel || '' }).filter(w => !booking.some(t => t.ref === w.id)),
  ];
  const draft = { tasks: work.filter(w => f.refs.includes(w.id)), concerns: f.concerns };
  const skills = neededSkills(draft);
  const lastOdo = vehicle?.odo || 0;
  const odo = parseInt(f.odo, 10);

  const why = [
    vehicle ? (inShop ? `This vehicle is already in the workshop as job ${inShop.id}.` : !vehicle.plate && !validPlate(f.plate) ? 'Type the plate number, such as CAB-1234.' : '')
      : newVehicleProblem(db, f),
    !f.type ? 'Choose service or repair.'
      : f.type === 'service' && !draft.tasks.length ? 'Pick at least one service.'
      : f.type === 'repair' && !f.concerns.length && !draft.tasks.length ? 'Pick what the customer reports.' : '',
    !f.odo ? 'Enter the odometer reading.'
      : !(odo >= lastOdo) ? `The last reading was ${lastOdo.toLocaleString('en-US')} km. Check the number.`
      : f.fuel == null ? 'Tap the fuel level.' : '',
    !f.mechanicIds.length ? 'Pick at least one mechanic.' : '',
  ];

  function next() {
    if (step === 2 && !f.mechanicIds.length) {
      const best = rankMechanics(db.users, skills)[0];
      if (best && !best.m.busy) set({ mechanicIds: [best.m.id] });
    }
    setStep(step + 1);
    scrollTo(0, 0);
  }

  async function finish() {
    setSaving(true);
    try {
      const vehicleId = await saveVehicle(db, f);
      const { message } = await api('/workshop/check-in', {
        ...(booked ? { bookingId: booked.id, plate: f.plate } : { vehicleId }), type: f.type, refs: draft.tasks.map(t => t.id), concerns: f.concerns, note: f.note,
        odo, fuel: f.fuel, damage: f.damage, belongings: f.belongings, mechanicIds: f.mechanicIds, promise: f.promise,
      });
      toast(message);
      go('');
      refresh();
    } catch (e) {
      toast(e.message, true);
      // The customer or vehicle may be saved already: load them, so trying again picks them up instead of adding them twice.
      await refresh();
      setSaving(false);
    }
  }

  const estimate = draft.tasks.reduce((s, t) => s + t.price, 0);
  return (
    <div className="wizard">
      <header className="page-head">
        <div>
          <a className="back" href="#/"><ChevronLeft size={18} aria-hidden />Workshop</a>
          <h1>{booked ? 'Check in a booking' : 'Check in a vehicle'}</h1>
          {booked && <p className="sub">Booked for {when(booked.bookedFor, true)}.</p>}
        </div>
        {booked && <BookingActions job={booked} />}
      </header>
      <StepList steps={STEPS} step={step} setStep={setStep} />

      {step === 0 && (vehicle ? (
        <section className="panel">
          <PickedVehicle vehicle={vehicle} owner={owner} onChange={booked ? null : () => set({ vehicleId: null })} />
          {!vehicle.plate && <label className="field"><span>Plate number, missing from the booking</span><input value={f.plate} placeholder="CAB-4521" onChange={e => set({ plate: normalizePlate(e.target.value) })} /></label>}
          {otherBooking && (
            <p className="note">This vehicle has a booking for {when(otherBooking.bookedFor, true)}. <a href={'#/checkin/' + otherBooking.id}>Check in that booking instead</a></p>
          )}
        </section>
      ) : (
        <VehicleFind db={db} f={f} set={set} />
      ))}

      {step === 1 && (
        <section className="panel">
          <div className="type-pick">
            <button type="button" className={'type-card' + (f.type === 'service' ? ' on' : '')} aria-pressed={f.type === 'service'} onClick={() => set({ type: 'service' })}>
              <Wrench aria-hidden /><strong>Service</strong><span>Routine maintenance</span>
            </button>
            <button type="button" className={'type-card' + (f.type === 'repair' ? ' on' : '')} aria-pressed={f.type === 'repair'} onClick={() => set({ type: 'repair' })}>
              <TriangleAlert aria-hidden /><strong>Repair</strong><span>Something is wrong</span>
            </button>
          </div>
          {f.type === 'service' && <>
            <h3>Which service?</h3>
            <ServicePicker label="Services" work={work} value={f.refs} onChange={refs => set({ refs })} />
            <h3>Anything else the customer noticed? <span className="muted">Optional</span></h3>
            <Chips multi label="Customer concerns" options={CONCERNS.map(c => c.name)} value={f.concerns} onChange={concerns => set({ concerns })} />
          </>}
          {f.type === 'repair' && <>
            <h3>What does the customer report?</h3>
            <Chips multi label="Customer concerns" options={CONCERNS.map(c => c.name)} value={f.concerns} onChange={concerns => set({ concerns })} />
            <h3>Work already agreed <span className="muted">Optional</span></h3>
            <ServicePicker label="Agreed work" work={work} value={f.refs} onChange={refs => set({ refs })} />
          </>}
          {f.type && <>
            <label className="field"><span>In the customer’s words <span className="muted">Optional</span></span>
              <textarea rows={2} value={f.note} onChange={e => set({ note: e.target.value })} placeholder="Anything the customer told you" />
            </label>
            <p className="estimate">Agreed so far <strong>{money(estimate)}</strong></p>
          </>}
        </section>
      )}

      {step === 2 && (
        <section className="panel condition">
          <div>
            <label className="field big"><span>Odometer (km)</span>
              <input inputMode="numeric" autoFocus value={f.odo} placeholder={lastOdo ? `Last ${lastOdo}` : ''} onChange={e => set({ odo: e.target.value.replace(/\D/g, '').slice(0, 7) })} />
            </label>
            <h3>Fuel</h3>
            <FuelGauge value={f.fuel} onChange={fuel => set({ fuel })} />
            <h3>Left in the car</h3>
            <Chips multi label="Left in the car" options={BELONGINGS} value={f.belongings} onChange={belongings => set({ belongings })} />
          </div>
          <div>
            <h3>Damage</h3>
            <DamageMap value={f.damage} onChange={damage => set({ damage })} />
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="panel">
          <h3>Who works on it?</h3>
          {skills.length > 0 && <p className="muted small">Ranked for {skills.join(', ').toLowerCase()}.</p>}
          <MechPicker db={db} skills={skills} value={f.mechanicIds} onChange={mechanicIds => set({ mechanicIds })} />
          <h3>Promise it back <span className="muted">Optional</span></h3>
          <Chips label="Promised time" options={promiseOptions()} value={f.promise} onChange={promise => set({ promise })} />
        </section>
      )}

      <div className="action-bar">
        {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}
        {why[step] && <p className="why">{why[step]}</p>}
        {step < 3
          ? <button className="btn primary big" disabled={!!why[step]} onClick={next}>Next</button>
          : <button className="btn primary big" disabled={saving || why.some(Boolean)} onClick={finish}>{saving ? 'Checking in…' : 'Check in'}</button>}
      </div>
    </div>
  );
}

// ---------- booking a visit for a customer who calls ----------
const BOOK_STEPS = ['Vehicle', 'Services', 'Time'];

function BookVisit() {
  const db = useDb();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({ ...NO_VEHICLE, refs: [], slot: null });
  const set = patch => setF(prev => ({ ...prev, ...patch }));
  const vehicle = f.vehicleId && db.vehicles.find(v => v.id === f.vehicleId);
  const owner = vehicle && db.customers.find(c => c.id === vehicle.customerId);
  const other = vehicle && db.jobs.find(j => j.vehicleId === vehicle.id && j.stage === 'booked');
  const car = vehicle || { make: f.make, model: f.model, type: f.carType, fuel: f.carFuel };
  const work = servicesFor(db.work, { model: car.model || '', type: car.type || '', fuel: car.fuel || '' });
  const picked = work.filter(w => f.refs.includes(w.id));
  const why = [vehicle ? '' : newVehicleProblem(db, f), picked.length ? '' : 'Pick at least one service.', f.slot ? '' : 'Pick a day and time.'];

  async function finish() {
    setSaving(true);
    try {
      const b = await api('/admin/bookings', {
        vehicle_id: await saveVehicle(db, f), service_ids: picked.map(w => w.id),
        quoted: picked.map(({ service_name, price, est_time }) => ({ service_name, price, est_time })), ...f.slot,
      });
      toast(`Booked as job ${b.id}.`);
      go('');
      refresh();
    } catch (e) {
      toast(e.message, true);
      set({ slot: null }); // most often someone else just took it
      await refresh(); // the customer or vehicle may be saved already, as in check-in
      setSaving(false);
    }
  }

  return (
    <div className="wizard">
      <header className="page-head">
        <div>
          <a className="back" href="#/"><ChevronLeft size={18} aria-hidden />Workshop</a>
          <h1>Book a visit</h1>
        </div>
      </header>
      <StepList steps={BOOK_STEPS} step={step} setStep={setStep} />
      {step === 0 && (vehicle ? (
        <section className="panel">
          <PickedVehicle vehicle={vehicle} owner={owner} onChange={() => set({ vehicleId: null })} />
          {other && <p className="note">This vehicle already has a booking for {when(other.bookedFor, true)}. <a href={'#/job/' + other.id}>Open that booking</a></p>}
        </section>
      ) : <VehicleFind db={db} f={f} set={set} />)}
      {step === 1 && (
        <section className="panel">
          <ServicePicker label="Services" work={work} value={f.refs} onChange={refs => set({ refs })} />
          <p className="estimate">Total <strong>{money(picked.reduce((s, w) => s + w.price, 0))}</strong></p>
        </section>
      )}
      {step === 2 && <section className="panel"><SlotPicker value={f.slot} onChange={slot => set({ slot })} /></section>}
      <div className="action-bar">
        {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}
        {why[step] && <p className="why">{why[step]}</p>}
        {step < 2
          ? <button className="btn primary big" disabled={!!why[step]} onClick={() => { setStep(step + 1); scrollTo(0, 0); }}>Next</button>
          : <button className="btn primary big" disabled={saving || why.some(Boolean)} onClick={finish}>{saving ? 'Booking…' : 'Book the visit'}</button>}
      </div>
    </div>
  );
}

// value = { date, time } once both are picked, else null.
function SlotPicker({ value, onChange }) {
  const [date, setDate] = useState(value?.date || today());
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const month = date.slice(0, 7);
  useEffect(() => {
    let live = true;
    setOpen(null);
    setError('');
    if (month) api('/availability?month=' + month).then(a => live && setOpen(a), e => live && setError(e.message));
    return () => { live = false; };
  }, [month]);
  const closed = dateError(date) || open?.blocked.find(b => b.date === date)?.reason;
  const free = closed || !open ? [] : SLOTS.filter(s => !open.taken[date]?.includes(s) && !slotStarted(date, s));
  return (
    <>
      <label className="field"><span>Day</span>
        <input type="date" value={date} min={today()} max={lastBookingDay()} onChange={e => { setDate(e.target.value); onChange(null); }} />
      </label>
      <h3>Time</h3>
      {error ? <p className="error" role="alert">{error}</p>
        : closed ? <p className="muted">{closed}</p>
        : !open ? <p className="muted" role="status">Checking which times are free…</p>
        : free.length ? <Chips label="Time" options={free} value={value?.time} onChange={time => onChange(time && { date, time })} />
        : <p className="muted">No free times left on this day. Pick another day.</p>}
    </>
  );
}

// Move or cancel, until the vehicle is checked in.
function BookingActions({ job }) {
  const [sheet, setSheet] = useState(null);
  const [slot, setSlot] = useState(null);
  const [saving, setSaving] = useState(false);
  async function send(path, body, message, method) {
    setSaving(true);
    try {
      const res = await api(`/bookings/${job.id}/${path}`, body, method);
      toast(message || res.message);
      go('');
    } catch (e) { toast(e.message, true); setSaving(false); }
    refresh();
  }
  const open = name => { setSlot(null); setSheet(name); };
  return (
    <div className="head-actions">
      <button className="btn" onClick={() => open('move')}>Move</button>
      <button className="btn" onClick={() => open('cancel')}>Cancel booking</button>
      {sheet === 'move' && (
        <Sheet title="Move this booking" onClose={() => setSheet(null)}>
          <p className="muted">Now booked for {when(job.bookedFor, true)}.</p>
          <SlotPicker value={slot} onChange={setSlot} />
          <div className="sheet-foot">
            <button className="btn primary" disabled={!slot || saving} onClick={() => send('reschedule', { ...slot, previousDate: job.date, previousTime: job.time }, 'Booking moved.', 'PATCH')}>Move booking</button>
          </div>
        </Sheet>
      )}
      {sheet === 'cancel' && (
        <Sheet title="Cancel this booking?" onClose={() => setSheet(null)}>
          <p>The time becomes free for someone else, and the customer gets an email if we have their address.</p>
          {job.paid && <p className="note">This booking is marked as paid. Give the customer their money back first.</p>}
          <div className="sheet-foot">
            {slotStarted(job.date, job.time) && <button className="btn" disabled={saving} onClick={() => send('cancel', { noShow: true })}>Customer didn’t come</button>}
            <button className="btn danger" disabled={saving} onClick={() => send('cancel', {})}>Cancel booking</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function VehicleFind({ db, f, set }) {
  const knownCustomer = knownCustomerOf(db, f);
  const bare = s => s.toLowerCase().replace(/[\s-]/g, '');
  const q = f.query.trim();
  const found = q.length < 2 ? [] : db.vehicles.filter(v => {
    if (v.loose) return false; // only on a booking: check that booking in instead
    const c = db.customers.find(x => x.id === v.customerId);
    return bare(v.plate).includes(bare(q)) || c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q);
  }).slice(0, 6);
  const models = f.make && MAKES[f.make] ? MAKES[f.make] : [];
  return (
    <section className="panel">
      <label className="field big"><span>Plate number, name or phone</span>
        <input autoFocus autoComplete="off" value={f.query} placeholder="CAB-4521"
          onChange={e => set({ query: e.target.value, plate: normalizePlate(e.target.value) })} />
      </label>
      {found.length > 0 && (
        <ul className="found">
          {found.map(v => {
            const c = db.customers.find(x => x.id === v.customerId);
            return (
              <li key={v.id}>
                <button type="button" onClick={() => set({ vehicleId: v.id })}>
                  <Plate no={v.plate} /><span><strong>{carName(v)}</strong><span className="muted">{c.name}</span></span><ChevronRight size={18} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q.length >= 3 && (
        <fieldset className="new-vehicle">
          <legend>{found.length ? 'Or add a new vehicle' : 'New vehicle'}</legend>
          <label className="field"><span>Plate</span><input value={f.plate} onChange={e => set({ plate: normalizePlate(e.target.value) })} /></label>
          <h3>Make</h3>
          <Chips label="Make" options={Object.keys(MAKES)} value={f.make} onChange={make => set({ make, model: '' })} />
          <label className="field"><span>Other make</span><input value={MAKES[f.make] ? '' : f.make || ''} onChange={e => set({ make: e.target.value })} /></label>
          {f.make && <>
            <h3>Model</h3>
            {models.length > 0 && <Chips label="Model" options={models} value={f.model} onChange={model => set({ model: model || '' })} />}
            <div className="two">
              <label className="field"><span>Other model</span><input value={models.includes(f.model) ? '' : f.model} onChange={e => set({ model: e.target.value })} /></label>
              <label className="field"><span>Year</span><input inputMode="numeric" value={f.year} onChange={e => set({ year: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></label>
            </div>
            <h3>Kind of vehicle</h3>
            <Chips label="Kind of vehicle" options={vehicleTypes.map(t => ({ value: t, label: t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1) }))} value={f.carType} onChange={carType => set({ carType })} />
            <h3>Runs on</h3>
            <Chips label="Fuel type" options={fuels} value={f.carFuel} onChange={carFuel => set({ carFuel })} />
          </>}
          <div className="two">
            <label className="field"><span>Customer phone</span><input type="tel" inputMode="tel" value={f.phone} placeholder="07X XXX XXXX" onChange={e => set({ phone: e.target.value })} /></label>
            {knownCustomer
              ? <p className="note">Returning customer: <strong>{knownCustomer.name}</strong></p>
              : <label className="field"><span>Customer name</span><input value={f.name} autoComplete="off" onChange={e => set({ name: e.target.value })} /></label>}
          </div>
        </fieldset>
      )}
    </section>
  );
}

// ---------- one job ----------
function Missing({ text = 'This job doesn’t exist.' }) {
  return <section className="panel empty"><p>{text}</p><a className="btn" href="#/">Back to the workshop</a></section>;
}

function AdminJob({ id, user }) {
  const db = useDb();
  const job = db.jobs.find(j => j.id === id);
  if (!job) return <Missing />;
  const v = vehicleOf(db, job), c = customerOf(db, job), team = teamOf(db, job);
  const send = (action, body, msg) => act(id, action, body, msg);
  const props = { job, send, c, team };
  return (
    <>
      <JobHead job={job} v={v} c={c} back={job.stage === 'delivered' ? 'history' : ''} />
      <Track stage={job.stage} />
      <div className="job-grid">
        <div className="col">
          {job.stage === 'booked' && <Panel title={`Booked for ${when(job.bookedFor, true)}`}><p>Check the vehicle in when {c.name.split(' ')[0]} arrives.</p><div className="row"><button className="btn primary" onClick={() => go('checkin/' + job.id)}>Check in</button><BookingActions job={job} /></div></Panel>}
          {job.stage === 'inspection' && <Panel quiet title="Being inspected"><p>{firstNames(team) || 'Nobody yet'} is checking the vehicle. Any recommended work comes back here for the customer to approve.</p></Panel>}
          {job.stage === 'approval' && <Approval {...props} />}
          {job.stage === 'work' && <WorkStatus job={job} team={team} />}
          {job.stage === 'qc' && <QualityCheck {...props} />}
          {job.stage === 'ready' && <Handover {...props} />}
          {job.stage === 'delivered' && <Delivered job={job} />}
          <section className="panel"><h3>Work and price</h3><Lines job={job} /></section>
          <Findings job={job} />
        </div>
        <div className="col">
          <TeamPanel job={job} db={db} team={team} send={send} />
          <CheckInRecord job={job} />
          <section className="panel">
            <h3>Activity</h3>
            <ol className="log">
              {!job.log.length && <li>Booked<small>{when(job.stageAt, true)}</small></li>}
              {[...job.log].reverse().map((l, i) => <li key={i}>{l.text}<small>{l.by}, {when(l.at, true)}</small></li>)}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

function Panel({ title, quiet, children }) {
  return <section className={'panel ' + (quiet ? 'quiet' : 'act')}><h2>{title}</h2>{children}</section>;
}

function Findings({ job }) {
  const rated = Object.keys(job.inspection).length;
  if (!rated) return null;
  const flagged = CHECKS.filter(ch => ['soon', 'now'].includes(job.inspection[ch.name]));
  return (
    <section className="panel">
      <h3>Inspection</h3>
      {flagged.length > 0 && (
        <ul className="findings">
          {flagged.map(ch => <li key={ch.name} className={job.inspection[ch.name]}><span className="light" aria-hidden />{ch.name}<small>{job.inspection[ch.name] === 'now' ? 'Urgent' : 'Soon'}</small></li>)}
        </ul>
      )}
      <p className="muted small">{rated} of {CHECKS.length} points checked, {rated - flagged.length} good.</p>
    </section>
  );
}

function Approval({ job, send, c }) {
  const proposed = job.tasks.filter(t => t.state === 'proposed');
  const [answers, setAnswers] = useState({});
  const left = proposed.filter(t => !answers[t.id]).length;
  const extra = proposed.filter(t => answers[t.id] === 'approved').reduce((s, t) => s + t.price, 0);
  const after = nextStage({ ...job, tasks: job.tasks.map(t => (answers[t.id] ? { ...t, state: answers[t.id] } : t)) });
  const all = state => setAnswers(Object.fromEntries(proposed.map(t => [t.id, state])));
  const save = () => send('answer', { answers }, after === 'ready' ? 'Saved. Ready for pickup.' : 'Saved. The mechanic can start.');
  return (
    <section className="panel act">
      <h2>Ask {c.name.split(' ')[0]} about this work</h2>
      {c.phone && <p><a className="btn" href={'tel:' + c.phone}><Phone size={18} aria-hidden />Call {c.phone}</a></p>}
      <ul className="approve-list">
        {proposed.map(t => (
          <li key={t.id}>
            <span><strong>{t.name}</strong><span className="muted">{money(t.price)}</span></span>
            <Seg label={`Answer for ${t.name}`} options={[{ value: 'approved', label: 'Yes' }, { value: 'declined', label: 'No' }]}
              value={answers[t.id]} onChange={a => setAnswers({ ...answers, [t.id]: a })} />
          </li>
        ))}
      </ul>
      {proposed.length > 1 && <p className="quick"><button className="link" onClick={() => all('approved')}>Yes to all</button><button className="link" onClick={() => all('declined')}>No to all</button></p>}
      <p className="estimate">New total <strong>{money(total(job) + extra)}</strong></p>
      <div className="row">
        <button className="btn primary big" disabled={left > 0} onClick={save}>{after === 'ready' ? 'Mark ready for pickup' : 'Start the work'}</button>
        {left > 0 && <p className="why">{left} answer{left > 1 ? 's' : ''} to go.</p>}
      </div>
    </section>
  );
}

function WorkStatus({ job, team }) {
  const [done, all] = progress(job);
  return (
    <Panel quiet title="In work">
      <p>{team.length ? `${firstNames(team)} has done ${done} of ${all}.` : 'No mechanic is on this job yet. Pick one under Mechanics.'}</p>
      <span className="bar" role="img" aria-label={`${done} of ${all} steps done`}><span style={{ width: `${all ? (done / all) * 100 : 0}%` }} /></span>
      {job.hold && <p className="hold"><CirclePause size={16} aria-hidden />{job.hold}</p>}
    </Panel>
  );
}

function QualityCheck({ job, send, team }) {
  const [reasons, setReasons] = useState(null);
  const passed = QC_CHECKS.every(q => job.qc.includes(q));
  const toggle = check => send('qc', { check, on: !job.qc.includes(check) });
  return (
    <section className="panel act">
      <h2>Check it before the customer does</h2>
      <ul className="checklist">{QC_CHECKS.map(q => <li key={q}><CheckRow on={job.qc.includes(q)} onClick={() => toggle(q)}>{q}</CheckRow></li>)}</ul>
      <div className="row">
        <button className="btn primary big" disabled={!passed}
          onClick={() => send('pass')}>Mark ready for pickup</button>
        <button className="btn" onClick={() => setReasons(reasons ? null : [])}><Undo2 size={18} aria-hidden />Send back</button>
      </div>
      {reasons && (
        <div className="send-back">
          <h3>What needs fixing?</h3>
          <Chips multi label="Problems found" options={SEND_BACK} value={reasons} onChange={setReasons} />
          <button className="btn danger" disabled={!reasons.length}
            onClick={() => send('sendback', { reasons }, `Sent back to ${firstNames(team) || 'the workshop'}.`)}>
            Send back to {firstNames(team) || 'the workshop'}
          </button>
        </div>
      )}
    </section>
  );
}

function Handover({ job, send, c }) {
  const [method, setMethod] = useState(null);
  const [ticked, setTicked] = useState([]);
  const [plan, setPlan] = useState(0);
  const items = [...HANDOVER_CHECKS, ...(job.checkIn?.belongings.length ? [`Gave back: ${job.checkIn.belongings.join(', ').toLowerCase()}`] : [])];
  const due = nextServiceAt(job.odo, NEXT_SERVICE[plan]);
  const ok = (job.paid || method) && items.every(i => ticked.includes(i));
  const amount = total(job);
  return (
    <section className="panel act">
      <h2>Hand over to {c.name.split(' ')[0]}</h2>
      <p className="amount">{money(amount)}</p>
      {job.paid ? <p className="note">Already paid.</p> : <>
        <h3>Paid by</h3>
        <Chips label="Payment method" options={PAYMENTS} value={method} onChange={setMethod} />
      </>}
      <h3>Before the keys go</h3>
      <ul className="checklist">
        {items.map(i => <li key={i}><CheckRow on={ticked.includes(i)} onClick={() => setTicked(t => (t.includes(i) ? t.filter(x => x !== i) : [...t, i]))}>{i}</CheckRow></li>)}
      </ul>
      <h3>Next service</h3>
      <Chips label="Next service" options={NEXT_SERVICE.map((n, i) => ({ value: i, label: `${n.km.toLocaleString('en-US')} km or ${n.months} months` }))} value={plan} onChange={p => setPlan(p ?? 0)} />
      <p className="muted">Due at {due.km.toLocaleString('en-US')} km or by {dayLabel(due.date)}, whichever comes first.</p>
      <div className="row">
        <button className="btn primary big" disabled={!ok} onClick={() => send('handover', { method, plan, total: amount }, 'Handed over.')}>Hand over the vehicle</button>
        {!ok && <p className="why">{!job.paid && !method ? 'Pick how they paid.' : 'Tick every item above.'}</p>}
      </div>
    </section>
  );
}

function Delivered({ job }) {
  const h = job.handover;
  return (
    <section className="panel done">
      <h2>Handed over {when(job.stageAt, true)}</h2>
      <p>{job.paid ? `Paid ${money(h.total)}${h.method ? ' by ' + h.method.toLowerCase() : ''}.` : `${money(h.total)} is not marked as paid.`}</p>
      {h.km && <p>Next service at {h.km.toLocaleString('en-US')} km or by {dayLabel(h.date)}.</p>}
      <button className="btn" onClick={() => print()}><Printer size={18} aria-hidden />Print receipt</button>
    </section>
  );
}

function TeamPanel({ job, db, team, send }) {
  const [pick, setPick] = useState(null);
  const canChange = ['inspection', 'approval', 'work'].includes(job.stage);
  const save = () => {
    send('team', { ids: pick }, 'Mechanics changed.');
    setPick(null);
  };
  return (
    <section className="panel">
      <div className="panel-head"><h3>Mechanics</h3>{canChange && <button className="link" onClick={() => setPick(job.mechanicIds)}>Change</button>}</div>
      {team.length ? <ul className="team-list">{team.map(m => <li key={m.id}><Avatar name={m.name} />{m.name}</li>)}</ul> : <p className="muted">{canChange ? 'Nobody yet.' : 'Assigned at check-in.'}</p>}
      {pick && (
        <Sheet title="Who works on it?" onClose={() => setPick(null)}>
          <MechPicker db={db} skills={neededSkills(job)} value={pick} onChange={setPick} />
          <div className="sheet-foot"><button className="btn primary" disabled={!pick.length} onClick={save}>Save</button></div>
        </Sheet>
      )}
    </section>
  );
}

// ---------- history ----------
function History() {
  const db = useDb();
  const [q, setQ] = useState('');
  const list = db.jobs.filter(j => j.stage === 'delivered' && matches(db, j, q)).sort((a, b) => b.stageAt - a.stageAt);
  return (
    <>
      <header className="page-head">
        <div><h1>History</h1><p className="sub">Every vehicle handed back, newest first.</p></div>
        <div className="head-actions"><SearchBox value={q} onChange={setQ} /></div>
      </header>
      {list.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Vehicle</th><th>Customer</th><th>Work</th><th>Handed over</th><th className="num">Paid</th></tr></thead>
            <tbody>
              {list.map(j => {
                const v = vehicleOf(db, j), c = customerOf(db, j);
                return (
                  <tr key={j.id} onClick={() => go('job/' + j.id)}>
                    <td><a href={'#/job/' + j.id} onClick={e => e.stopPropagation()}><Plate no={v.plate} /></a> <span className="muted">{v.make} {v.model}</span></td>
                    <td>{c.name}</td>
                    <td>{workSummary(j)}</td>
                    <td>{dayLabel(j.stageAt)}</td>
                    <td className="num">{j.paid ? money(j.handover.total) : 'Not paid'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="panel empty">{q ? 'No handed-over vehicle matches that search.' : 'Vehicles show up here once they are handed over.'}</p>}
    </>
  );
}

// ---------- mechanics: accounts and skills ----------
function Mechanics() {
  const db = useDb();
  const [edit, setEdit] = useState(null);
  const mechs = db.users.filter(u => u.role === 'mechanic').sort((a, b) => b.active - a.active || a.name.localeCompare(b.name));
  return (
    <>
      <header className="page-head">
        <div><h1>Mechanics</h1><p className="sub">Each mechanic signs in with the email and password you set here. Skills decide who is suggested for a job.</p></div>
        <div className="head-actions"><button className="btn primary" onClick={() => setEdit('new')}><UserPlus size={18} aria-hidden />Add mechanic</button></div>
      </header>
      <ul className="people">
        {mechs.map(m => (
          <li key={m.id}>
            <button className={'person' + (m.active ? '' : ' off')} onClick={() => setEdit(m)}>
              <Avatar name={m.name} />
              <span className="person-main"><strong>{m.name}</strong><span className="muted">{m.login ? m.email : 'No login yet'}</span><span className="muted">{m.phone}</span></span>
              <span className="skills">{m.skills.map(s => <span key={s} className="skill">{s}</span>)}</span>
              <span className="person-status">{!m.active ? 'Turned off' : m.busy ? 'On a job' : 'Free'}</span>
              <Pencil size={16} aria-label="Edit" />
            </button>
          </li>
        ))}
      </ul>
      {edit && <MechanicForm key={edit === 'new' ? 'new' : edit.id} mech={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

// Real logins now, so real randomness. No look-alike characters: it gets read out or written down.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const makePassword = () => [...crypto.getRandomValues(new Uint32Array(10))].map(n => LETTERS[n % LETTERS.length]).join('');

function MechanicForm({ mech, onClose }) {
  const login = !!mech?.login;
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    name: mech?.name || '', email: mech?.email || '', phone: mech?.phone || '',
    password: login ? '' : makePassword(), skills: mech?.skills || [], active: mech?.active ?? true,
  });
  const [err, setErr] = useState('');
  const set = p => { setF(x => ({ ...x, ...p })); setErr(''); };
  async function save(e) {
    e.preventDefault();
    const email = f.email.trim().toLowerCase();
    const problem = !f.name.trim() ? 'Enter the mechanic’s name.'
      : (!mech || login || email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter a valid email. They sign in with it.'
      : (login ? f.password : email) && f.password.length < 6 ? 'The password needs at least 6 characters.'
      : !f.skills.length ? 'Pick at least one skill.' : '';
    if (problem) return setErr(problem);
    setSaving(true);
    try {
      const body = { name: f.name, email, phone: f.phone, skills: f.skills, active: f.active, password: login || email ? f.password : '' };
      const { message } = await (mech ? api('/workshop/mechanics/' + mech.id, body, 'PUT') : api('/workshop/mechanics', body));
      toast(message);
      refresh();
      onClose();
    } catch (err) { setErr(err.message); setSaving(false); }
  }
  return (
    <Sheet title={mech ? `Edit ${mech.name}` : 'Add a mechanic'} onClose={onClose}>
      <form className="form" onSubmit={save} noValidate>
        <label className="field"><span>Full name</span><input value={f.name} onChange={e => set({ name: e.target.value })} /></label>
        <div className="two">
          <label className="field"><span>Email, used to sign in</span><input type="email" value={f.email} autoComplete="off" onChange={e => set({ email: e.target.value })} /></label>
          <label className="field"><span>Phone</span><input type="tel" inputMode="tel" value={f.phone} onChange={e => set({ phone: e.target.value })} /></label>
        </div>
        <label className="field"><span>{login ? 'New password (leave empty to keep the current one)' : 'Password. Write it down for them, it isn’t shown again'}</span>
          <span className="with-btn">
            <input value={f.password} autoComplete="new-password" onChange={e => set({ password: e.target.value })} />
            <button type="button" className="btn" onClick={() => set({ password: makePassword() })}><Shuffle size={16} aria-hidden />New</button>
          </span>
        </label>
        <fieldset>
          <legend>Skills</legend>
          <Chips multi label="Skills" options={SKILLS} value={f.skills} onChange={skills => set({ skills })} />
        </fieldset>
        {mech && (
          <label className="switch">
            <input type="checkbox" checked={f.active} onChange={e => set({ active: e.target.checked })} />
            <span>Can sign in and get jobs</span>
          </label>
        )}
        {mech?.active && !f.active && mech.busy && <p className="note">{mech.name.split(' ')[0]} is still on a job. Change the mechanic on that job too.</p>}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="sheet-foot"><button className="btn primary big" disabled={saving}>{saving ? 'Saving…' : mech ? 'Save changes' : 'Add mechanic'}</button></div>
      </form>
    </Sheet>
  );
}

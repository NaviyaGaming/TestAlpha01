import { useState } from 'react';
import { Phone, KeyRound, CirclePause } from 'lucide-react';
import { useDb, act, api, refresh } from './store';
import {
  STAGES, stageOf, IN_SHOP, CONCERNS, SKILLS, pointsOf, QC_CHECKS, SEND_BACK, HANDOVER_CHECKS, PAYMENTS,
  BELONGINGS, MAKES, NEXT_SERVICE, money, total, billable, servicesFor, neededSkills, nextStage, nextServiceAt,
  progress, normalizePlate, validPlate, plateHelp, samePhone, vehicleTypes, fuels, maxYear, rankMechanics,
  slotStarted, today, classify, cleanMarks, diagnose,
} from './data';
import {
  Plate, Avatar, Bar, Chips, Seg, StageTrack, Track, FormSheet, CheckRow, Field, SearchBox, Switch, Loading, Empty, JobHead, PageHead, WorkshopBar,
  toast, useSteps, useRoute, go, ago, when, dayLabel, vehicleOf, customerOf, teamOf, firstNames, carName,
  FuelGauge, Lines, CheckInRecord, MechPicker, ServicePicker,
} from './ui';
import { LikelyFaults, PartMap, VehicleSpec } from './parts';
import { SlotPicker } from '../../ui/booking.jsx';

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
      <WorkshopBar user={user} at={tab} nav={NAV.filter(([path]) => path !== 'mechanics' || user.role === 'admin')} />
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

// ---------- board ----------
function Board() {
  const db = useDb();
  const [q, setQ] = useState('');
  const open = db.jobs.filter(j => j.stage !== 'delivered' && matches(db, j, q));
  const inShop = db.jobs.filter(j => IN_SHOP.includes(j.stage)).length;
  const handed = db.jobs.filter(j => j.stage === 'delivered' && isToday(j.stageAt)).length;
  return (
    <>
      <PageHead title="Workshop" sub={`${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. ${inShop} vehicle${inShop === 1 ? '' : 's'} in, ${handed} handed over today.`}>
        <SearchBox value={q} onChange={setQ} placeholder="Plate, name or phone" />
        <button className="btn" onClick={() => go('book')}>Book a visit</button>
        <button className="btn primary" onClick={() => go('checkin')}>Check in a vehicle</button>
      </PageHead>
      <div className="lanes">
        {STAGES.filter(s => s.key !== 'delivered').map(s => {
          const list = open.filter(j => j.stage === s.key)
            .sort((a, b) => (s.key === 'booked' ? a.bookedFor - b.bookedFor : a.stageAt - b.stageAt));
          return (
            <section className="lane" key={s.key} aria-labelledby={'lane-' + s.key}>
              <header className="lane-head">
                <h2 id={'lane-' + s.key}>{s.label}</h2>
                <span className={'count' + (s.owner === 'admin' && list.length ? ' yours' : '')}>{list.length}</span>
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
    <button className="job-card" style={{ viewTransitionName: 'job-' + job.id }} onClick={() => go((job.stage === 'booked' ? 'checkin/' : 'job/') + job.id)}>
      <span className="job-card-top">
        <Plate no={v.plate} id={job.id} />
        {job.tag && <span className="tag" title="Key tag"><KeyRound size={14} aria-hidden />{job.tag}</span>}
      </span>
      <span className="job-card-car">{carName(v)}</span>
      <span className="job-card-who">{c.name}</span>
      <span className="job-card-what">{job.type === 'repair' ? 'Repair' : 'Service'}: {workSummary(job)}</span>
      {job.hold && <span className="hold"><CirclePause size={14} aria-hidden />{job.hold}</span>}
      {job.stage === 'work' && all > 0 && <Bar value={done} of={all} label={`${done} of ${all} steps done`} />}
      <span className="job-card-foot">
        {mine ? <strong>{s.action}</strong> : <span>With {firstNames(team) || 'nobody yet'}</span>}
        <span className="since">{job.stage === 'booked' ? when(job.bookedFor) : ago(job.stageAt)}</span>
      </span>
    </button>
  );
}

// ---------- check-in: drop-off at the counter, walk-in or booked ----------
const STEPS = ['Vehicle', 'Job', 'Condition', 'Mechanic'];
const BACK = { href: '#/', children: 'Workshop' };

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

function CheckIn({ id, user }) {
  const db = useDb();
  const booked = id ? db.jobs.find(j => j.id === id && j.stage === 'booked') : null;
  const [step, dir, setStep] = useSteps();
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState(() => ({
    ...NO_VEHICLE, vehicleId: booked?.vehicleId || null,
    type: booked?.type || null,
    refs: booked ? booked.tasks.map(t => t.ref) : [],
    concerns: booked?.concerns || [], note: booked?.note || '',
    odo: '', fuel: null, set: null, damage: {}, belongings: [], mechanicIds: booked?.mechanicIds || [], promise: null,
  }));
  const set = patch => setF(prev => ({ ...prev, ...patch }));
  if (id && !booked) return <Missing text="This booking is already checked in" />;

  const vehicle = f.vehicleId && db.vehicles.find(v => v.id === f.vehicleId);
  const owner = vehicle && db.customers.find(c => c.id === vehicle.customerId);
  const inShop = vehicle && db.jobs.find(j => j.vehicleId === vehicle.id && IN_SHOP.includes(j.stage));
  const otherBooking = vehicle && !booked && db.jobs.find(j => j.vehicleId === vehicle.id && j.stage === 'booked');
  // What was booked keeps its quoted price; everything else comes from the service list for this vehicle.
  const booking = booked?.tasks || [];
  const car = vehicle || { make: f.make, model: f.model, year: f.year, type: f.carType, fuel: f.carFuel };
  const work = [
    ...booking.map(t => ({ ...t, id: t.ref, category: 'Booked' })),
    ...servicesFor(db.work, { model: car.model || '', type: car.type || '', fuel: car.fuel || '' }).filter(w => !booking.some(t => t.ref === w.id)),
  ];
  const draft = { tasks: work.filter(w => f.refs.includes(w.id)), concerns: f.concerns };
  // What staff corrected last time this vehicle was here still holds. Jobs come newest first.
  const fixed = f.set ?? db.jobs.find(j => j.vehicleId === vehicle?.id && j.checkIn?.profile)?.checkIn.profile.set ?? {};
  const { profile } = classify(car, fixed);
  const damage = cleanMarks(f.damage, profile); // the vehicle or its engine may have been changed after marking
  const likely = diagnose({ concerns: f.concerns, damage }, profile).filter(x => x.certainty >= 0.5);
  const skills = [...new Set([...neededSkills(draft), ...likely.map(x => x.skill)])];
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
  }

  async function finish() {
    setSaving(true);
    try {
      const vehicleId = await saveVehicle(db, f);
      const { message } = await api('/workshop/check-in', {
        ...(booked ? { bookingId: booked.id, plate: f.plate } : { vehicleId }), type: f.type, refs: draft.tasks.map(t => t.id), concerns: f.concerns, note: f.note,
        odo, fuel: f.fuel, set: fixed, damage, belongings: f.belongings, mechanicIds: f.mechanicIds, promise: f.promise,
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
      <PageHead back={BACK} title={booked ? 'Check in a booking' : 'Check in a vehicle'} sub={booked && `Booked for ${when(booked.bookedFor, true)}.`}>
        {booked && <BookingActions job={booked} />}
      </PageHead>
      <Track steps={STEPS} at={step} onPick={setStep} label="Check-in steps" />
      <div className="step" key={step} data-dir={dir}>

      {step === 0 && (vehicle ? (
        <section className="panel">
          <PickedVehicle vehicle={vehicle} owner={owner} onChange={booked ? null : () => set({ vehicleId: null, set: null, damage: {} })} />
          {!vehicle.plate && <Field label="Plate number, missing from the booking"><input value={f.plate} placeholder="CAB-4521" onChange={e => set({ plate: normalizePlate(e.target.value) })} /></Field>}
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
              <strong>Service</strong><span>Routine maintenance</span>
            </button>
            <button type="button" className={'type-card' + (f.type === 'repair' ? ' on' : '')} aria-pressed={f.type === 'repair'} onClick={() => set({ type: 'repair' })}>
              <strong>Repair</strong><span>Something is wrong</span>
            </button>
          </div>
          {f.type === 'service' && <>
            <h3>Which service?</h3>
            <ServicePicker label="Services" work={work} value={f.refs} onChange={refs => set({ refs })} />
            <h3>Anything else the customer noticed? <small>Optional</small></h3>
            <Chips multi label="Customer concerns" options={CONCERNS.map(c => c.name)} value={f.concerns} onChange={concerns => set({ concerns })} />
          </>}
          {f.type === 'repair' && <>
            <h3>What does the customer report?</h3>
            <Chips multi label="Customer concerns" options={CONCERNS.map(c => c.name)} value={f.concerns} onChange={concerns => set({ concerns })} />
            <h3>Work already agreed <small>Optional</small></h3>
            <ServicePicker label="Agreed work" work={work} value={f.refs} onChange={refs => set({ refs })} />
          </>}
          {f.type && <>
            <Field label="In the customer’s words" optional><textarea rows={2} value={f.note} onChange={e => set({ note: e.target.value })} /></Field>
            <p className="estimate">Agreed so far <strong>{money(estimate)}</strong></p>
          </>}
        </section>
      )}

      {step === 2 && <>
        <section className="panel condition">
          <div>
            <Field label="Odometer (km)" big><input inputMode="numeric" autoFocus value={f.odo} placeholder={lastOdo ? `Last ${lastOdo}` : ''} onChange={e => set({ odo: e.target.value.replace(/\D/g, '').slice(0, 7) })} /></Field>
            <h3>Fuel</h3>
            <FuelGauge value={f.fuel} onChange={fuel => set({ fuel })} />
          </div>
          <div>
            <h3>Left in the car</h3>
            <Chips multi label="Left in the car" options={BELONGINGS} value={f.belongings} onChange={belongings => set({ belongings })} />
          </div>
        </section>
        <section className="panel">
          <h3>This vehicle</h3>
          <VehicleSpec vehicle={car} set={fixed} onChange={next => set({ set: next })} />
          <h3>Damage and faults <small>Optional</small></h3>
          <PartMap profile={profile} value={damage} onChange={damage => set({ damage })} />
        </section>
        <LikelyFaults job={{ concerns: f.concerns, checkIn: { profile, damage }, inspection: {} }} />
      </>}

      {step === 3 && (
        <section className="panel">
          <h3>Who works on it?</h3>
          {skills.length > 0 && <p className="muted small">Ranked for {skills.join(', ').toLowerCase()}.</p>}
          <MechPicker db={db} skills={skills} value={f.mechanicIds} onChange={mechanicIds => set({ mechanicIds })} />
          <h3>Promise it back <small>Optional</small></h3>
          <Chips label="Promised time" options={promiseOptions()} value={f.promise} onChange={promise => set({ promise })} />
        </section>
      )}
      </div>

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
  const [step, dir, setStep] = useSteps();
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
      <PageHead back={BACK} title="Book a visit" />
      <Track steps={BOOK_STEPS} at={step} onPick={setStep} label="Booking steps" />
      <div className="step" key={step} data-dir={dir}>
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
      {step === 2 && <section className="panel"><SlotPicker load={loadSlots} value={f.slot} onChange={slot => set({ slot })} /></section>}
      </div>
      <div className="action-bar">
        {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}
        {why[step] && <p className="why">{why[step]}</p>}
        {step < 2
          ? <button className="btn primary big" disabled={!!why[step]} onClick={() => setStep(step + 1)}>Next</button>
          : <button className="btn primary big" disabled={saving || why.some(Boolean)} onClick={finish}>{saving ? 'Booking…' : 'Book the visit'}</button>}
      </div>
    </div>
  );
}

const loadSlots = month => api('/availability?month=' + month);

// Move or cancel, until the vehicle is checked in.
function BookingActions({ job }) {
  const [sheet, setSheet] = useState(null);
  const [slot, setSlot] = useState(null);
  const [noShow, setNoShow] = useState(false);
  async function send(path, body, message, method) {
    try {
      const res = await api(`/bookings/${job.id}/${path}`, body, method);
      toast(message || res.message);
      go('');
    } finally { refresh(); }
  }
  const open = name => { setSlot(null); setNoShow(false); setSheet(name); };
  return <>
    <button className="btn" onClick={() => open('move')}>Move</button>
    <button className="btn" onClick={() => open('cancel')}>Cancel booking</button>
    {sheet === 'move' && (
      <FormSheet title="Move this booking" sub={`Now booked for ${when(job.bookedFor, true)}.`} submit="Move booking" disabled={!slot} onClose={() => setSheet(null)}
        onSubmit={() => send('reschedule', { ...slot, previousDate: job.date, previousTime: job.time }, 'Booking moved.', 'PATCH')}>
        <SlotPicker load={loadSlots} value={slot} onChange={setSlot} />
      </FormSheet>
    )}
    {sheet === 'cancel' && (
      <FormSheet size="ask" title="Cancel this booking?" keep="Keep it" submit={noShow ? 'Mark as no-show' : 'Cancel booking'} danger onClose={() => setSheet(null)}
        onSubmit={() => send('cancel', { noShow })}>
        <p>The time becomes free for someone else, and the customer gets an email if we have their address.</p>
        {slotStarted(job.date, job.time) && <Switch label="The customer didn’t come" checked={noShow} onChange={e => setNoShow(e.target.checked)} />}
        {job.paid && <p className="note">This booking is marked as paid. Give the customer their money back first.</p>}
      </FormSheet>
    )}
  </>;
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
      <Field label="Plate number, name or phone" big>
        <input autoFocus autoComplete="off" value={f.query} placeholder="CAB-4521" onChange={e => set({ query: e.target.value, plate: normalizePlate(e.target.value) })} />
      </Field>
      {found.length > 0 && (
        <ul className="found">
          {found.map(v => {
            const c = db.customers.find(x => x.id === v.customerId);
            return (
              <li key={v.id}>
                <button type="button" onClick={() => set({ vehicleId: v.id })}>
                  <Plate no={v.plate} /><span><strong>{carName(v)}</strong><span className="muted">{c.name}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q.length >= 3 && (
        <fieldset className="new-vehicle">
          <legend>{found.length ? 'Or add a new vehicle' : 'New vehicle'}</legend>
          <Field label="Plate"><input value={f.plate} onChange={e => set({ plate: normalizePlate(e.target.value) })} /></Field>
          <h3>Make</h3>
          <Chips label="Make" options={Object.keys(MAKES)} value={f.make} onChange={make => set({ make, model: '' })} />
          <Field label="Other make"><input value={MAKES[f.make] ? '' : f.make || ''} onChange={e => set({ make: e.target.value })} /></Field>
          {f.make && <>
            <h3>Model</h3>
            {models.length > 0 && <Chips label="Model" options={models} value={f.model} onChange={model => set({ model: model || '' })} />}
            <div className="two">
              <Field label="Other model"><input value={models.includes(f.model) ? '' : f.model} onChange={e => set({ model: e.target.value })} /></Field>
              <Field label="Year"><input inputMode="numeric" value={f.year} onChange={e => set({ year: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></Field>
            </div>
            <h3>Kind of vehicle</h3>
            <Chips label="Kind of vehicle" options={vehicleTypes.map(t => ({ value: t, label: t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1) }))} value={f.carType} onChange={carType => set({ carType })} />
            <h3>Runs on</h3>
            <Chips label="Fuel type" options={fuels} value={f.carFuel} onChange={carFuel => set({ carFuel })} />
          </>}
          <div className="two">
            <Field label="Customer phone"><input type="tel" inputMode="tel" value={f.phone} placeholder="07X XXX XXXX" onChange={e => set({ phone: e.target.value })} /></Field>
            {knownCustomer
              ? <p className="note">Returning customer: <strong>{knownCustomer.name}</strong></p>
              : <Field label="Customer name"><input value={f.name} autoComplete="off" onChange={e => set({ name: e.target.value })} /></Field>}
          </div>
        </fieldset>
      )}
    </section>
  );
}

// ---------- one job ----------
function Missing({ text = 'This job doesn’t exist' }) {
  return <Empty title={text}><a className="btn" href="#/">Back to the workshop</a></Empty>;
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
      <StageTrack stage={job.stage} />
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
          {['inspection', 'approval'].includes(job.stage) && <LikelyFaults job={job} vehicle={v} />}
          <Findings job={job} />
        </div>
        <div className="col side">
          <TeamPanel job={job} db={db} team={team} send={send} />
          <CheckInRecord job={job} vehicle={vehicleOf(db, job)} />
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
  const points = pointsOf(job), flagged = points.filter(ch => ['soon', 'now'].includes(job.inspection[ch.name]));
  return (
    <section className="panel">
      <h3>Inspection</h3>
      {flagged.length > 0 && (
        <ul className="findings">
          {flagged.map(ch => <li key={ch.name} className={job.inspection[ch.name]}><span className="light" aria-hidden />{ch.name}<small>{job.inspection[ch.name] === 'now' ? 'Urgent' : 'Soon'}</small></li>)}
        </ul>
      )}
      <p className="muted small">{rated} of {points.length} points checked, {rated - flagged.length} good.</p>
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
      <Bar value={done} of={all} label={`${done} of ${all} steps done`} />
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
        <button className="btn" onClick={() => setReasons(reasons ? null : [])}>Send back</button>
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
    <section className="panel">
      <h2>Handed over {when(job.stageAt, true)}</h2>
      <p>{job.paid ? `Paid ${money(h.total)}${h.method ? ' by ' + h.method.toLowerCase() : ''}.` : `${money(h.total)} is not marked as paid.`}</p>
      {h.km && <p>Next service at {h.km.toLocaleString('en-US')} km or by {dayLabel(h.date)}.</p>}
      <button className="btn" onClick={() => print()}>Print receipt</button>
    </section>
  );
}

function TeamPanel({ job, db, team, send }) {
  const [pick, setPick] = useState(null);
  const canChange = ['inspection', 'approval', 'work'].includes(job.stage);
  return (
    <section className="panel">
      <div className="panel-head"><h3>Mechanics</h3>{canChange && <button className="link" onClick={() => setPick(job.mechanicIds)}>Change</button>}</div>
      {team.length ? <ul className="team-list">{team.map(m => <li key={m.id}><Avatar name={m.name} />{m.name}</li>)}</ul> : <p className="muted">{canChange ? 'Nobody yet.' : 'Assigned at check-in.'}</p>}
      {pick && (
        <FormSheet title="Who works on it?" disabled={!pick.length} onClose={() => setPick(null)} onSubmit={async () => send('team', { ids: pick }, 'Mechanics changed.')}>
          <MechPicker db={db} skills={neededSkills(job)} value={pick} onChange={setPick} />
        </FormSheet>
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
      <PageHead title="History"><SearchBox value={q} onChange={setQ} placeholder="Plate, name or phone" /></PageHead>
      {list.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Vehicle</th><th>Customer</th><th>Work</th><th>Handed over</th><th className="num">Paid</th></tr></thead>
            <tbody>
              {list.map(j => {
                const v = vehicleOf(db, j), c = customerOf(db, j);
                return (
                  <tr key={j.id} data-link onClick={() => go('job/' + j.id)}>
                    <td><a href={'#/job/' + j.id} onClick={e => e.stopPropagation()}><Plate no={v.plate} id={j.id} /></a> {v.make} {v.model}</td>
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
      ) : <Empty title={q ? 'No handed-over vehicle matches that' : 'Nothing handed over yet'} />}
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
      <PageHead title="Mechanics" sub="Skills decide who is suggested for a job."><button className="btn primary" onClick={() => setEdit('new')}>Add mechanic</button></PageHead>
      <ul className="people">
        {mechs.map(m => (
          <li key={m.id}>
            <button className={'person' + (m.active ? '' : ' off')} onClick={() => setEdit(m)}>
              <Avatar name={m.name} />
              <span className="person-main"><strong>{m.name}</strong><span className="muted">{m.login ? m.email : 'No login yet'}</span><span className="muted">{m.phone}</span></span>
              <span className="skills">{m.skills.map(s => <span key={s} className="skill">{s}</span>)}</span>
              <span className="person-status">{!m.active ? 'Turned off' : m.busy ? 'On a job' : 'Free'}</span>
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
  const [f, setF] = useState({
    name: mech?.name || '', email: mech?.email || '', phone: mech?.phone || '',
    password: login ? '' : makePassword(), skills: mech?.skills || [], active: mech?.active ?? true,
  });
  const set = p => setF(x => ({ ...x, ...p }));
  async function save() {
    const email = f.email.trim().toLowerCase();
    const problem = !f.name.trim() ? 'Enter the mechanic’s name.'
      : (!mech || login || email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter a valid email. They sign in with it.'
      : (login ? f.password : email) && f.password.length < 6 ? 'The password needs at least 6 characters.'
      : !f.skills.length ? 'Pick at least one skill.' : '';
    if (problem) throw new Error(problem);
    const body = { name: f.name, email, phone: f.phone, skills: f.skills, active: f.active, password: login || email ? f.password : '' };
    toast((await (mech ? api('/workshop/mechanics/' + mech.id, body, 'PUT') : api('/workshop/mechanics', body))).message);
    refresh();
  }
  return (
    <FormSheet title={mech ? `Edit ${mech.name}` : 'Add a mechanic'} submit={mech ? 'Save changes' : 'Add mechanic'} noValidate onSubmit={save} onClose={onClose}>
      <Field label="Full name"><input value={f.name} onChange={e => set({ name: e.target.value })} /></Field>
      <div className="two">
        <Field label="Email, used to sign in"><input type="email" value={f.email} autoComplete="off" onChange={e => set({ email: e.target.value })} /></Field>
        <Field label="Phone"><input type="tel" inputMode="tel" value={f.phone} onChange={e => set({ phone: e.target.value })} /></Field>
      </div>
      <Field label={login ? 'New password' : 'Password'} hint={login ? 'Leave empty to keep the current one.' : 'Write it down for them. It isn’t shown again.'}>
        <span className="with-btn">
          <input value={f.password} autoComplete="new-password" onChange={e => set({ password: e.target.value })} />
          <button type="button" className="btn" onClick={() => set({ password: makePassword() })}>Make a new one</button>
        </span>
      </Field>
      <fieldset>
        <legend>Skills</legend>
        <Chips multi label="Skills" options={SKILLS} value={f.skills} onChange={skills => set({ skills })} />
      </fieldset>
      {mech && <Switch label="Can sign in and get jobs" checked={f.active} onChange={e => set({ active: e.target.checked })} />}
      {mech?.active && !f.active && mech.busy && <p className="note">{mech.name.split(' ')[0]} is still on a job. Change the mechanic on that job too.</p>}
    </FormSheet>
  );
}

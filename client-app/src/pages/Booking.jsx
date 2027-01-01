import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api, downloadInvoice } from '../api';
import { useAuth } from '../auth';
import { money, fmtDate } from '../lib';
import { MakeLogo, useLink, usualVehicleKey } from '../components';
import { CheckRow, Chips, Field, Loading, PageHead, Plate, SearchBox, Track, glide, toast, useSteps } from '../../../ui/ui.jsx';
import { InvoiceLines, SlotPicker } from '../../../ui/booking.jsx';
import { VehicleFields, normalizePlate, typeLabel, updateVehicle, vehicleForm, vehicleMissing, vehicleTypes } from '../../../ui/vehicle-form.jsx';

const loadSlots = month => api('/availability?month=' + month);

// Opened from a garage card ({ vehicle }), with the plate typed on the home page ({ plate }), or empty.
export function Booking() {
  const { key, state } = useLocation();
  return <BookingFlow key={key} start={state || {}} />;
}

const STEPS = ['Vehicle', 'Services', 'Time', 'Review'];
function BookingFlow({ start }) {
  const { profile } = useAuth();
  const [step, dir, setStep] = useSteps();
  const [garage, setGarage] = useState(); // undefined = loading, null = couldn't load
  const [saved, setSaved] = useState(start.vehicle); // the garage vehicle being booked, if it is one
  const [v, setV] = useState(() => vehicleForm(start.vehicle || (start.plate && { plate_no: start.plate })));
  const [services, setServices] = useState([]);
  const [picked, setPicked] = useState([]); // service ids
  const [slot, setSlot] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(null);

  const choose = car => { setSaved(car); setV(vehicleForm(car)); };
  useEffect(() => {
    api('/me/vehicles').then(cars => {
      const plate = normalizePlate(start.plate), usual = localStorage.getItem(usualVehicleKey(profile.id));
      const car = !start.vehicle && cars.find(c => (start.plate ? normalizePlate(c.plate_no) === plate : String(c.id) === usual));
      if (car) choose(car);
      setGarage(cars);
    }).catch(() => setGarage(null));
  }, []);

  const km = Number(v.mileage), least = saved?.mileage || 0;
  const items = services.filter(s => picked.includes(s.id));
  const total = items.reduce((sum, s) => sum + Math.round(s.price * 100), 0) / 100;
  const why = [
    vehicleMissing(v) || (v.mileage === '' || !Number.isSafeInteger(km) || km < 0 ? 'Enter the mileage in whole kilometres.'
      : km < least ? `The mileage was already ${least.toLocaleString()} km at the last visit.` : ''),
    items.length ? '' : 'Pick at least one service.',
    slot ? '' : 'Pick a day and time.',
  ];

  // What fits this vehicle, at today's prices. Picks that no longer fit drop out of `items`.
  const findServices = async () => setServices(await api('/services?' + new URLSearchParams({ model: v.model, type: v.type, fuel: v.fuel })));
  async function next() {
    setError('');
    if (step > 0) return setStep(step + 1);
    setBusy(true);
    try { await findServices(); setStep(1); } catch (e) { setError(e.message); }
    setBusy(false);
  }
  async function confirm() {
    setBusy(true); setError('');
    const plate = normalizePlate(v.plate_no);
    try {
      const b = await api('/bookings', { method: 'POST', body: {
        service_ids: items.map(s => s.id),
        quoted: items.map(({ service_name, price, est_time }) => ({ service_name, price, est_time })),
        vehicle: [`${v.year} ${v.make.trim()} ${v.model.trim()}`, typeLabel(v.type), plate, v.fuel, v.color?.trim()].filter(Boolean).join(' · '),
        vehicle_id: saved?.id, mileage: v.mileage, spec: { type: v.type, model: v.model.trim(), fuel: v.fuel, plate }, ...slot,
      } });
      return glide(() => { setBooked(b); scrollTo(0, 0); });
    } catch (e) {
      await findServices().catch(() => {}); // a price may be what changed
      setError(e.message); setSlot(null); setStep(2);
    }
    setBusy(false);
  }

  if (booked) return <Booked job={booked} plate={normalizePlate(v.plate_no)} />;
  if (garage === undefined) return <main className="page narrow"><Loading /></main>;
  return (
    <main className="page narrow wizard">
      <PageHead title="Book a service" />
      <Track steps={STEPS} at={step} onPick={busy ? () => {} : to => { setError(''); setStep(to); }} label="Booking steps" />
      <fieldset className="step" key={step} data-dir={dir} disabled={busy}>
        {error && <p className="alert" role="alert">{error}</p>}
        {step === 0 && <VehicleStep garage={garage} saved={saved} choose={choose} v={v} set={(key, value) => setV(f => updateVehicle(f, key, value))} least={least} />}
        {step === 1 && <ServiceStep services={services} value={picked} onChange={setPicked} />}
        {step === 2 && <section className="panel"><SlotPicker load={loadSlots} value={slot} onChange={s => { setSlot(s); setError(''); }} /></section>}
        {step === 3 && <section className="panel">
          <div className="row"><Plate big no={normalizePlate(v.plate_no)} /><div><h2>{v.make} {v.model} {v.year}</h2><p className="sub">{km.toLocaleString()} km</p></div></div>
          <p className="slot-line">{fmtDate(slot.date)}, {slot.time}</p>
          <InvoiceLines job={{ items, parts: [], price: total }} />
          <p className="muted small after-total">Pay at the counter when you collect the vehicle.</p>
        </section>}
      </fieldset>
      <div className="action-bar">
        {step > 0 && <button type="button" className="btn" disabled={busy} onClick={() => setStep(step - 1)}>Back</button>}
        <p className="why" aria-live="polite">{why[step] || (step === 1 && `${items.length} picked, ${money(total)}`)}</p>
        {step < 3 ? <button type="button" className="btn primary big" disabled={busy || !!why[step]} onClick={next}>{busy ? 'Checking…' : 'Next'}</button>
          : <button type="button" className="btn primary big" disabled={busy || why.some(Boolean)} onClick={confirm}>{busy ? 'Booking…' : 'Book this visit'}</button>}
      </div>
    </main>
  );
}

const SHAPES = {
  car: 'M4 27V17L16 15 27 7H46L58 15 73 18 76 27Z M16 15H58M36 7V15',
  suv: 'M4 27V14L8 5H46L58 14 74 16 76 27Z M5 14H58M20 5V14M37 5V14',
  van: 'M4 27V5Q4 2 8 2H51L68 15 75 17V27Z M45 2V27M51 2V15H68',
  minivan: 'M4 27V15L10 5H43Q48 5 62 16L74 18 76 27Z M5 15H61M22 5V15M39 5V15',
  pickup: 'M3 27V14H29V5H50L60 14 76 16V27Z M29 14H60M42 5V14M29 14V27',
};
function VehicleStep({ garage, saved, choose, v, set, least }) {
  const link = useLink();
  return (
    <section className="panel">
      {garage === null && <p className="note">We couldn’t load your garage. You can still enter the vehicle here.</p>}
      {garage?.length > 0 && <fieldset>
        <legend>Which vehicle?</legend>
        <Chips label="Which vehicle?" value={saved?.id ?? 'new'} onChange={id => choose(garage.find(c => c.id === id))}
          options={[...garage.map(c => ({ value: c.id, label: c.plate_no, hint: `${c.make} ${c.model}` })), { value: 'new', label: 'Another vehicle' }]} />
      </fieldset>}
      {saved ? <div className="row picked-car">
        <Plate big no={saved.plate_no} />
        <div><h2>{saved.make} {saved.model} {saved.year}</h2><p className="sub">{[typeLabel(saved.type), saved.fuel, saved.color].filter(Boolean).join(', ')}</p></div>
        {vehicleMissing(v) && <a className="link" {...link('/garage')}>Complete its details in your garage</a>}
      </div> : <>
        <fieldset>
          <legend>Type</legend>
          <div className="shapes">{vehicleTypes.map(t => <button type="button" key={t} className={'chip' + (v.type === t ? ' on' : '')} aria-pressed={v.type === t} onClick={() => v.type !== t && set('type', t)}>
            <svg viewBox="0 0 80 36" aria-hidden="true">
              <path d={SHAPES[t]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              {[18, 62].map(x => <circle key={x} cx={x} cy="27" r="5" className="wheel" stroke="currentColor" strokeWidth="3" />)}
            </svg>{typeLabel(t)}
          </button>)}</div>
        </fieldset>
        <VehicleFields short v={v} set={set} makeIcon={make => <MakeLogo make={make} />} />
      </>}
      <div className="three"><Field label="Mileage now (km)" hint={least > 0 && `${least.toLocaleString()} km at the last visit`}>
        <input type="number" inputMode="numeric" min={least} value={v.mileage} onChange={e => set('mileage', e.target.value)} />
      </Field></div>
    </section>
  );
}

function ServiceStep({ services, value, onChange }) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState(null);
  const find = q.trim().toLowerCase();
  const all = [...new Set(services.map(s => s.category))].sort();
  const shown = services.filter(s => (!category || s.category === category) && (!find || [s.service_name, s.description, s.category].some(t => t?.toLowerCase().includes(find))));
  return <>
    <div className="toolbar">
      <SearchBox placeholder="Find a service" value={q} onChange={setQ} />
      <Chips small label="Category" value={category || 'All'} onChange={c => setCategory(c === 'All' ? null : c)} options={['All', ...all]} />
    </div>
    {all.filter(name => shown.some(s => s.category === name)).map(name => <section key={name} className="offers">
      <h2>{name}</h2>
      {shown.filter(s => s.category === name).map(s => {
        const on = value.includes(s.id);
        return <CheckRow key={s.id} on={on} onClick={() => onChange(on ? value.filter(id => id !== s.id) : [...value, s.id])}>
          <span className="offer-name">{s.service_name}{s.description && <small>{s.description}</small>}</span>
          <span className="offer-price">{money(s.price)}<small>{s.est_time}</small></span>
        </CheckRow>;
      })}
    </section>)}
    {!shown.length && <p className="muted">{services.length ? 'No service matches that.' : 'No services for this vehicle online yet. Chat with us and we will help.'}</p>}
  </>;
}

function Booked({ job, plate }) {
  const link = useLink();
  const save = () => downloadInvoice(job.id).catch(e => toast(e.message, true));
  return (
    <main className="page narrow booked">
      <Plate big no={plate} id={job.id} />
      <h1>You’re booked for {fmtDate(job.booking_date)}</h1>
      <p>Bring the vehicle between {job.booking_time.replace(' - ', ' and ').replaceAll(/\b0(?=\d:)/g, '')}. It’s {money(job.price)} for {job.service_name}, paid at the counter.</p>
      <div className="row">
        <a className="btn primary big" {...link('/history')}>See your bookings</a>
        <button type="button" className="btn big" onClick={save}>Download invoice</button>
      </div>
    </main>
  );
}

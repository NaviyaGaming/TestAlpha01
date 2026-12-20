import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { mdiCarSide, mdiCarEstate, mdiVanUtility, mdiVanPassenger, mdiCarPickup } from '@mdi/js';
import { vehicleTypes, makesFor, modelTypes, fuels, fuelsFor, vehicleProblem, normalizePlate, logoUrl, yearsFor } from '../vehicles';
import { SLOTS, STATUSES, money, fmtDate, localDate, initials } from '../lib';
import { Header, ChatWidget, MonthCalendar, usePoll } from '../components';
import { Select } from '../select';
import { RowMenu } from '../rowmenu';

const Page = ({ children, className = '' }) => <><Header /><main className={`container ${className}`}>{children}</main><ChatWidget /></>;
// ratings.booking_id is unique, so Supabase embeds the rating as an object (or null).
const rated = b => Boolean(Array.isArray(b.ratings) ? b.ratings.length : b.ratings);
const invoice = id => download(`/bookings/${id}/invoice`, `TorquePoint-Invoice-${id}.pdf`);

// Changing type/make/model clears what depends on it and picks the fuel when the model only has one.
const RESET = { type: ['make', 'model', 'year'], make: ['model', 'year'], model: ['year'] };
function updateVehicle(prev, key, value) {
  const next = { ...prev, [key]: value, ...Object.fromEntries((RESET[key] || []).map(k => [k, ''])) };
  const allowed = RESET[key] && fuelsFor(next.make, next.model);
  if (allowed && !allowed.includes(next.fuel)) next.fuel = allowed.length === 1 ? allowed[0] : '';
  return next;
}

const typeIcons = { car: mdiCarSide, suv: mdiCarEstate, van: mdiVanUtility, minivan: mdiVanPassenger, pickup: mdiCarPickup };
const typeLabel = t => (t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1));
const TypeIcon = ({ type }) => <svg viewBox="0 0 24 24" aria-hidden="true" className="type-icon"><path d={typeIcons[type]} /></svg>;
function Logo({ make }) {
  const [broken, setBroken] = useState(false);
  return broken
    ? <span className="logo" aria-hidden="true">{make.split(/[\s-]+/).map(w => w[0]).join('').slice(0, 2)}</span>
    : <span className="logo"><img src={logoUrl(make)} alt="" loading="lazy" onError={() => setBroken(true)} /></span>;
}
const colors = ['White', 'Pearl White', 'Black', 'Silver', 'Gray', 'Blue', 'Red', 'Green', 'Brown', 'Beige', 'Gold', 'Orange', 'Yellow', 'Purple', 'Maroon'];
const vehicleName = v => `${v.year} ${v.make} ${v.model}`;

function TypeFilter({ value, onChange }) {
  return (
    <div className="type-filter" role="group" aria-label="Vehicle type">
      <button type="button" className="chip" aria-pressed={!value} onClick={() => onChange('')}>All types</button>
      {vehicleTypes.map(t => (
        <button key={t} type="button" className="chip" aria-pressed={value === t} onClick={() => onChange(t)}>
          <TypeIcon type={t} />{typeLabel(t)}
        </button>
      ))}
    </div>
  );
}

const STEPS = ['Brand', 'Model', 'Details'];
// Add or edit a vehicle one step at a time: brand, then model, then year, fuel, color and plate.
// extra(v, setField) renders more detail fields (My Garage adds VIN, transmission and notes).
function VehicleWizard({ initial, onDone, onCancel, submitLabel, extra }) {
  const [v, setV] = useState(initial);
  const [step, setStep] = useState(initial.make && initial.model ? 2 : 0);
  const [type, setType] = useState(initial.type || '');
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = key => value => setV(prev => updateVehicle(prev, key, value));
  const go = n => { setStep(n); setQuery(''); setCustom(''); setError(''); };
  const q = query.trim().toLowerCase();

  const pickMake = make => { setV(prev => updateVehicle(prev, 'make', make.trim())); go(1); };
  const pickModel = (model, types) => {
    const t = types?.includes(type) ? type : types?.[0] || type;
    if (!t) return setError('Choose the vehicle type above, then enter the model.');
    // Setting the type clears make and model, so put the make back before setting the model.
    setV(prev => updateVehicle({ ...updateVehicle(prev, 'type', t), make: prev.make }, 'model', model.trim()));
    go(2);
  };

  async function submit(e) {
    e.preventDefault();
    const plate = normalizePlate(v.plate_no);
    const problem = !v.year ? 'Select the year.'
      : v.mileage === '' || !Number.isInteger(+v.mileage) || +v.mileage < 0 ? 'Enter the current mileage in km.'
      : !v.fuel ? 'Select the fuel type.'
      : !plate ? 'Enter a Sri Lankan number plate such as CAB-1234, WP CAB-1234 or 15-1234.'
      : vehicleProblem(v);
    if (problem) return setError(problem);
    setBusy(true); setError('');
    try { await onDone({ ...v, plate_no: plate }); } catch (err) { setError(err.message); }
    setBusy(false);
  }

  let body;
  if (step === 0) {
    const makes = makesFor(type).filter(m => m.toLowerCase().includes(q));
    body = <>
      <TypeFilter value={type} onChange={setType} />
      <input type="search" aria-label="Search brands" placeholder="Search brands" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="tiles make-tiles">
        {makes.map(m => (
          <button key={m} type="button" className="tile" aria-pressed={v.make.toLowerCase() === m.toLowerCase()} onClick={() => pickMake(m)}>
            <Logo key={m} make={m} /><span>{m}</span>
          </button>
        ))}
      </div>
      {!makes.length && <p className="muted">No brands match "{query}".</p>}
      <form className="row custom-entry" onSubmit={e => { e.preventDefault(); custom.trim() && pickMake(custom); }}>
        <input maxLength={60} placeholder="Brand not listed? Type it here" value={custom} onChange={e => setCustom(e.target.value)} />
        <button className="btn btn-outline" disabled={!custom.trim()}>Use this brand</button>
      </form>
    </>;
  } else if (step === 1) {
    const models = modelTypes(v.make, type).filter(m => m.model.toLowerCase().includes(q));
    body = <>
      <div className="wizard-pick"><Logo key={v.make} make={v.make} /><strong>{v.make}</strong>
        <button type="button" className="btn-sm" onClick={() => go(0)}>Change brand</button></div>
      <TypeFilter value={type} onChange={setType} />
      <input type="search" aria-label="Search models" placeholder={`Search ${v.make} models`} value={query} onChange={e => setQuery(e.target.value)} />
      <div className="tiles model-tiles">
        {models.map(m => (
          <button key={m.model} type="button" className="tile model-tile" aria-pressed={v.model.toLowerCase() === m.model.toLowerCase()}
            onClick={() => pickModel(m.model, m.types)}>
            <span className="model-types">{m.types.map(t => <TypeIcon key={t} type={t} />)}</span>
            <span>{m.model}</span>
          </button>
        ))}
      </div>
      {!models.length && <p className="muted">No {type ? typeLabel(type) + ' ' : ''}models match. Try another type, or type the model below.</p>}
      <form className="row custom-entry" onSubmit={e => { e.preventDefault(); custom.trim() && pickModel(custom); }}>
        <input maxLength={60} placeholder="Model not listed? Type it here" value={custom} onChange={e => setCustom(e.target.value)} />
        <button className="btn btn-outline" disabled={!custom.trim()}>Use this model</button>
      </form>
    </>;
  } else {
    body = (
      <form className="stack" onSubmit={submit}>
        <div className="wizard-pick"><Logo key={v.make} make={v.make} /><TypeIcon type={v.type} />
          <strong>{v.make} {v.model}</strong><span className="muted">{typeLabel(v.type)}</span>
          <button type="button" className="btn-sm" onClick={() => go(1)}>Change model</button></div>
        <div className="filter-box details-grid">
          <label>Year
            <Select searchable required value={v.year} placeholder="Select year" options={yearsFor(v.make, v.model)} onChange={field('year')} />
          </label>
          <label>Current mileage (km)
            <input required type="number" min={0} placeholder="e.g. 45000" value={v.mileage} onChange={e => field('mileage')(e.target.value)} />
          </label>
          <label>Fuel type
            <Select required placeholder="Select fuel type" value={v.fuel || ''} onChange={field('fuel')}
              options={fuelsFor(v.make, v.model) || [...new Set([...fuels, v.fuel].filter(Boolean))]} />
          </label>
          <label>Vehicle color (optional)
            <Select allowCustom maxLength={30} placeholder="Select or enter a color" value={v.color ?? ''} onChange={field('color')} options={colors} />
          </label>
          <label>Number plate
            <input required maxLength={20} placeholder="e.g. CAB-1234 or WP CAB-1234" value={v.plate_no || ''}
              onChange={e => field('plate_no')(e.target.value.toUpperCase())} />
          </label>
        </div>
        {extra?.(v, (key, value) => setV(prev => ({ ...prev, [key]: value })))}
        <div className="row">
          <button className="btn" disabled={busy}>{submitLabel} <i className="fa-solid fa-arrow-right" /></button>
        </div>
      </form>
    );
  }
  return (
    <div className="card stack wizard">
      <div className="row between">
        <ol className="steps">
          {STEPS.map((name, i) => (
            <li key={name} className={i === step ? 'current' : i < step ? 'done' : ''}>
              {i < step ? <button type="button" onClick={() => go(i)}>{name}</button> : name}
            </li>
          ))}
        </ol>
        {onCancel && <button type="button" className="btn-sm" onClick={onCancel}><i className="fa-solid fa-xmark" /> Cancel</button>}
      </div>
      {body}
      {error && <p className="alert">{error}</p>}
    </div>
  );
}

const totalPrice = items => items.reduce((sum, s) => sum + Math.round(s.price * 100), 0) / 100;

// Book Service: pick a saved vehicle (or add one), then choose services for it.
export function Services() {
  const nav = useNavigate();
  const fromGarage = useLocation().state?.vehicle; // "Book Service" on a My Garage card
  const [vehicles, setVehicles] = useState(null);
  const [vehicle, setVehicle] = useState(fromGarage || null);
  const [editing, setEditing] = useState(null); // BLANK to add, a saved vehicle to fix
  const [mileage, setMileage] = useState(String(fromGarage?.mileage ?? ''));
  const [services, setServices] = useState(null);
  const [selected, setSelected] = useState([]);
  const chosen = id => selected.some(s => s.id === id);
  const toggle = item => setSelected(prev => prev.some(s => s.id === item.id)
    ? prev.filter(s => s.id !== item.id) : [...prev, item]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState('');
  const categories = [...new Set(services?.map(s => s.category))].sort();
  const matches = services?.filter(s => (!category || category === s.category) &&
    [s.service_name, s.description, s.category].some(text => text?.toLowerCase().includes(query.trim().toLowerCase())));

  useEffect(() => {
    api('/me/vehicles').then(rows => { setVehicles(rows); if (!rows.length && !fromGarage) setEditing(BLANK); }).catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    if (!vehicle) return;
    let live = true;
    setServices(null); setSelected([]); setQuery(''); setCategory(''); setError('');
    const params = new URLSearchParams({ model: vehicle.model, type: vehicle.type, fuel: vehicle.fuel || '' });
    api('/services?' + params).then(rows => live && setServices(rows)).catch(e => live && setError(e.message));
    return () => { live = false; };
  }, [vehicle]);

  const choose = v => { setVehicle(v); setMileage(String(v.mileage ?? '')); setEditing(null); nav('.', { replace: true, state: null }); };
  async function saveVehicle(form) {
    const row = await api(form.id ? `/me/vehicles/${form.id}` : '/me/vehicles', { method: form.id ? 'PUT' : 'POST', body: form });
    setVehicles(prev => [...(prev || []).filter(x => x.id !== row.id), row]);
    choose(row);
  }

  const plate = vehicle && normalizePlate(vehicle.plate_no);
  const minKm = vehicle?.mileage || 0;
  const mileageOk = mileage !== '' && Number.isInteger(+mileage) && +mileage >= minKm;
  const fixable = vehicle && (!plate || vehicleProblem(vehicle) || !vehicleTypes.includes(vehicle.type) || !vehicle.fuel);
  const summary = vehicle && [vehicleName(vehicle), typeLabel(vehicle.type || 'car'), plate || vehicle.plate_no, vehicle.fuel, vehicle.color].filter(Boolean).join(' · ');

  let body;
  if (editing) body = (
    <VehicleWizard key={editing.id || 'new'} initial={{ ...BLANK, ...editing, year: String(editing.year || ''), mileage: String(editing.mileage ?? '') }}
      submitLabel={editing.id ? 'Save & see services' : 'Save to My Garage & see services'} onDone={saveVehicle}
      onCancel={vehicles?.length || vehicle ? () => setEditing(null) : undefined} />
  );
  else if (!vehicle) body = (
    <section className="stack">
      <h2>Which vehicle needs a service?</h2>
      {!vehicles && !error && <p className="muted" role="status">Loading your garage...</p>}
      <div className="garage-pick">
        {vehicles?.map(v => (
          <button key={v.id} type="button" className="card tile garage-tile" onClick={() => choose(v)}>
            <span className="row"><Logo key={v.make} make={v.make} />{vehicleTypes.includes(v.type) && <TypeIcon type={v.type} />}</span>
            <strong>{vehicleName(v)}</strong>
            <span className="plate mono">{v.plate_no}</span>
            <span className="muted small">{[v.fuel, v.color, `${(v.mileage || 0).toLocaleString()} km`].filter(Boolean).join(' · ')}</span>
          </button>
        ))}
        {vehicles && <button type="button" className="card tile garage-tile add-tile" onClick={() => setEditing(BLANK)}>
          <i className="fa-solid fa-plus" /><strong>Add a vehicle</strong><span className="muted small">Brand, model, fuel and plate</span>
        </button>}
      </div>
    </section>
  );
  else body = <>
    <div className="card vehicle-summary">
      <Logo key={vehicle.make} make={vehicle.make} />
      <div><strong>{vehicleName(vehicle)}</strong><div className="muted small">{summary}</div></div>
      <label>Current mileage (km)
        <input type="number" min={minKm} value={mileage} onChange={e => setMileage(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn-sm" onClick={() => setEditing(vehicle)}><i className="fa-solid fa-pen" /> Edit</button>
        <button className="btn-sm" onClick={() => { setVehicle(null); setServices(null); }}><i className="fa-solid fa-arrows-rotate" /> Change vehicle</button>
      </div>
    </div>
    {fixable && <p className="alert">This vehicle's details need updating before booking. Choose Edit to fix them.</p>}
    {!services && !error && !fixable && <p role="status">Finding services...</p>}
    {services && <section className="service-results" aria-label="Available services">
      <div className="service-tools">
        <h2>Services <span className="muted small">({matches.length})</span></h2>
        <input type="search" aria-label="Search services" placeholder="Search services or descriptions"
          value={query} onChange={e => setQuery(e.target.value)} />
        <Select aria-label="Service category" value={category} onChange={setCategory}
          options={[{ value: '', label: 'All categories' }, ...categories]} />
      </div>
      {!matches.length && <p className="card muted">No services found. Try another search or category.</p>}
      <ul className="service-list">
        {matches.map(s => (
          <li key={s.id} className={'card service-line' + (chosen(s.id) ? ' selected' : '')}>
            <div className="service-info">
              <div>
                <span className="muted small">{s.category}{s.model && ' · ' + s.model}</span>
                <h3>{s.service_name}</h3>
                <p className="muted">{s.description}</p>
              </div>
              <span className="muted small"><i className="fa-regular fa-clock" /> {s.est_time}</span>
              <span className="price">{money(s.price)}</span>
              <button className="btn btn-outline" aria-pressed={chosen(s.id)}
                onClick={() => toggle(s)}>{chosen(s.id) ? 'Remove' : 'Add service'}</button>
            </div>
          </li>
        ))}
      </ul>
      {selected.length > 0 && <aside className="card service-cart">
        <details className="cart-review">
          <summary><strong aria-live="polite">{selected.length} selected · {money(totalPrice(selected))}</strong></summary>
          <div className="cart-items">
            <button className="btn-sm" onClick={() => setSelected([])}>Clear all</button>
            {selected.map(item => <button key={item.id} className="btn-sm" onClick={() => toggle(item)}
              aria-label={'Remove ' + item.service_name}>{item.service_name} · {money(item.price)} ×</button>)}
          </div>
        </details>
        <div className="row between">
          <span className="small">{mileageOk ? summary : `Enter the current mileage (at least ${minKm.toLocaleString()} km) above.`}</span>
          <button disabled={!mileageOk || fixable} className="btn" onClick={() => nav('/book', { state: {
            vehicle: summary, vehicle_id: vehicle.id, mileage, services: selected,
            spec: { type: vehicle.type, model: vehicle.model, fuel: vehicle.fuel, plate },
          } })}>Choose Date &amp; Time <i className="fa-solid fa-arrow-right" /></button>
        </div>
      </aside>}
    </section>}
  </>;

  return (
    <Page className="booking-page">
      <section className="hero">
        <div className="small-title">TorquePoint</div>
        <h1>Book a <span>Service.</span></h1>
        <p className="muted">{vehicle && !editing ? 'Choose the services you need.' : 'Pick a vehicle from your garage or add a new one.'}</p>
      </section>
      {body}
      {error && <p className="alert">{error}</p>}
    </Page>
  );
}

const BLANK = { type: '', make: '', model: '', year: '', plate_no: '', vin: '', color: '', fuel: '', transmission: '', mileage: '', notes: '' };

export function Garage() {
  const nav = useNavigate();
  const [vehicles, setVehicles] = useState(null);
  const [form, setForm] = useState(null); // null = closed; has id when editing
  const [msg, setMsg] = useState('');
  const load = () => api('/me/vehicles').then(setVehicles).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);

  async function save(form) {
    await api(form.id ? `/me/vehicles/${form.id}` : '/me/vehicles', { method: form.id ? 'PUT' : 'POST', body: form });
    setForm(null); setMsg('Vehicle saved.'); load();
  }
  async function remove(v) {
    if (!confirm(`Remove ${v.plate_no} from your garage?`)) return;
    try { setMsg((await api(`/me/vehicles/${v.id}`, { method: 'DELETE' })).message); load(); } catch (e) { setMsg(e.message); }
  }

  let body;
  if (form) {
    body = <VehicleWizard key={form.id || 'new'} initial={form} submitLabel="Save Vehicle" onDone={save} onCancel={() => setForm(null)}
      extra={(v, set) => <>
        <div className="filter-box">
          <label>Chassis / VIN<input maxLength={30} placeholder="Optional" value={v.vin ?? ''} onChange={e => set('vin', e.target.value)} /></label>
          <label>Transmission<Select placeholder="Select transmission" value={v.transmission ?? ''}
            onChange={t => set('transmission', t)} options={['Automatic', 'Manual']} /></label>
        </div>
        <label>Notes for the garage
          <textarea rows={4} maxLength={2000} value={v.notes ?? ''} onChange={e => set('notes', e.target.value)}
            placeholder="Services done at other garages (date, work, mileage), known issues, parts fitted..." />
        </label>
      </>} />;
  } else if (vehicles?.length === 0) body = (
    <div className="card empty-state">
      <i className="fa-solid fa-warehouse" /><h3>Your garage is empty</h3>
      <p className="muted">Save the vehicles you own so booking is quicker and the workshop has their details.</p>
      <button className="btn" onClick={() => setForm(BLANK)}><i className="fa-solid fa-plus" /> Add Your First Vehicle</button>
    </div>
  );
  else body = (
    <div className="service-grid">
      {vehicles?.map(v => (
        <div key={v.id} className="card service-card vehicle-card">
          <div className="plate mono">{v.plate_no}</div>
          <h3>{v.year} {v.make} {v.model}</h3>
          <p className="muted small">
            <i className="fa-solid fa-gauge" /> {v.mileage.toLocaleString()} km
            {[v.fuel, v.transmission, v.color].filter(Boolean).map(x => ' · ' + x)}
          </p>
          {v.vin && <p className="muted small">VIN: <span className="mono">{v.vin}</span></p>}
          {v.notes && <p className="small notes">{v.notes}</p>}
          <button className="btn" onClick={() => nav('/services', { state: { vehicle: v } })}><i className="fa-solid fa-wrench" /> Book Service</button>
          <div className="row">
            <button className="btn-sm" onClick={() => setForm({ ...BLANK, ...v, year: String(v.year), mileage: String(v.mileage) })}><i className="fa-solid fa-pen" /> Edit</button>
            <button className="btn-sm danger" onClick={() => remove(v)}><i className="fa-solid fa-trash" /> Remove</button>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <Page>
      <div className="page-head">
        <h1>My Garage</h1>
        {!form && vehicles?.length > 0 && <button className="btn" onClick={() => setForm(BLANK)}><i className="fa-solid fa-plus" /> Add Vehicle</button>}
      </div>
      {msg && <p className="toast" onClick={() => setMsg('')}>{msg}</p>}
      {body}
    </Page>
  );
}

const to24 = slot => { const [, h, m, ap] = /^(\d{2}):(\d{2}) (AM|PM)/.exec(slot); return `${String((+h % 12) + (ap === 'PM' ? 12 : 0)).padStart(2, '0')}:${m}`; };

export function Book() {
  const order = useLocation().state;
  const original = order?.reschedule;
  const items = original?.items || order?.services || (order?.service ? [order.service] : []);
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [avail, setAvail] = useState({ taken: {}, blocked: [] });
  const [date, setDate] = useState(null);
  const [time, setTime] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(null);

  const load = () => api('/availability?month=' + month).then(setAvail).catch(e => setError(e.message));
  useEffect(() => { load(); }, [month]);
  if (!items.length) return <Navigate to="/services" replace />;

  const today = localDate();
  const blocked = Object.fromEntries(avail.blocked.map(b => [b.date, b.reason]));
  const dayProps = d => {
    const closed = d < today || new Date(d + 'T00:00:00').getDay() === 0 || blocked[d] || (avail.taken[d]?.length >= SLOTS.length);
    return {
      className: [d < today && 'past', closed && 'disabled', blocked[d] && 'blocked', d === date && 'selected'].filter(Boolean).join(' '),
      onClick: closed ? undefined : () => { setDate(d); setTime(null); },
      children: blocked[d] && <div className="tag">{blocked[d]}</div>,
    };
  };

  async function confirm() {
    setBusy(true); setError('');
    try {
      if (original) {
        setBooked(await api(`/bookings/${original.id}/reschedule`, { method: 'PATCH', body: {
          date, time, previousDate: original.booking_date, previousTime: original.booking_time,
        } }));
      } else {
        setBooked(await api('/bookings', { method: 'POST', body: {
          service_ids: items.map(s => s.id),
          quoted: items.map(({ service_name, price, est_time }) => ({ service_name, price, est_time })),
          vehicle: order.vehicle, vehicle_id: order.vehicle_id, mileage: order.mileage, spec: order.spec, date, time,
        } }));
      }
    } catch (e) { setError(e.message); setTime(null); load(); }
    setBusy(false);
  }

  if (booked) return (
    <Page>
      <div className="card center-card">
        <div className="icon-circle success"><i className="fa-solid fa-check" /></div>
        <h1>{original ? 'Appointment rescheduled' : 'Booking confirmed'}</h1>
        <p className="muted">#INV-{booked.id} · {fmtDate(booked.booking_date)} · {booked.booking_time}</p>
        <p>{booked.service_name}</p>
        <p>{booked.paid_at ? 'Paid' : 'Due at the service center'} · <strong>{money(booked.price)}</strong></p>
        <div className="row center">
          <button className="btn" onClick={() => invoice(booked.id)}><i className="fa-solid fa-file-pdf" /> Download Invoice</button>
          <Link to="/history" className="btn btn-outline">View My Bookings</Link>
        </div>
      </div>
    </Page>
  );

  return (
    <Page>
      <div className="book-layout">
        <MonthCalendar month={month} setMonth={m => { setMonth(m); setDate(null); setTime(null); }} dayProps={dayProps} />
        <div className="card">
          <h3>{original ? 'Reschedule #INV-' + original.id : 'Booking Summary'}</h3>
          {original && <p className="muted">Current appointment · {fmtDate(original.booking_date)} · {original.booking_time}</p>}
          <div className="summary-item"><span>Vehicle</span><strong>{original?.vehicle_details || order.vehicle}</strong></div>
          {items.map((item, i) => <div className="summary-item" key={i}>
            <span>{item.service_name}<small className="muted"> · {item.est_time}</small></span>
            <strong className="mono">{money(item.price)}</strong>
          </div>)}
          <div className="summary-item"><strong>Total</strong><strong className="mono">{money(totalPrice(items))}</strong></div>
          <h3>Select Time Slot {date && <small className="muted">for {fmtDate(date)}</small>}</h3>
          {!date && <p className="muted small">Pick a date on the calendar first. Sundays and holidays are closed.</p>}
          <div className="time-slots">
            {SLOTS.map(s => {
              const started = date === localDate() && new Date(`${date}T${to24(s)}`) <= new Date();
              const taken = !date || started || avail.taken[date]?.includes(s);
              return <button key={s} disabled={taken} className={'time-slot' + (time === s ? ' selected' : '')} onClick={() => setTime(s)}>{s.split(' - ')[0]}</button>;
            })}
          </div>
          {error && <p className="alert">{error}</p>}
          <button className="btn btn-lg full" disabled={!date || !time || busy} onClick={confirm}>{busy ? <><i className="fa-solid fa-spinner fa-spin" /> Saving...</> : <><i className="fa-solid fa-calendar-check" /> {original ? 'Confirm new appointment' : 'Confirm Booking'}</>}</button>
          {original ? <Link to="/history">Back to my bookings</Link> : <Link to="/services">Back to services</Link>}
        </div>
      </div>
    </Page>
  );
}

const CANCELLABLE = ['Booked', 'Vehicle Received']; // keep in step with server/logic.js

// Workshop progress between "Booked" and "Completed", as a slim bar under the status badge.
function Progress({ status }) {
  const steps = STATUSES.slice(1, -1), step = steps.indexOf(status) + 1;
  if (!step) return null;
  return (
    <div className="progress" title={steps.join(' → ')}>
      <div className="progress-bar"><span style={{ width: `${(step / steps.length) * 100}%` }} /></div>
      <span className="muted small">Step {step} of {steps.length}</span>
    </div>
  );
}

export function StatusBadge({ status }) {
  const cls = { Booked: 'info', Completed: 'success', Cancelled: 'danger' }[status] || 'warning';
  return <span className={'badge badge-' + cls}>{status}</span>;
}

export function HistoryTable({ bookings, onCancel }) {
  return (
    <table className="data-table history-table">
      <thead><tr><th>Job</th><th>Vehicle</th><th>Services</th><th>Appointment</th><th>Amount</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>
        {bookings.map(b => {
          const [name, ...details] = b.vehicle_details.split(' · ');
          return (
            <tr key={b.id}>
              <td data-label="Job"><span className="mono strong">#INV-{b.id}</span><div className="muted small">Booked {fmtDate(b.created_at)}</div></td>
              <td data-label="Vehicle"><strong>{name}</strong>{details.length > 0 && <div className="muted small">{details.join(' · ')}</div>}</td>
              <td data-label="Services"><ul className="plain-list">{b.items.map((item, i) => <li key={i}>{item.service_name}</li>)}</ul></td>
              <td data-label="Appointment"><span className="nowrap">{fmtDate(b.booking_date)}</span><div className="muted small nowrap">{b.booking_time}</div></td>
              <td data-label="Amount"><span className="mono nowrap">{money(b.price)}</span>
                <div><span className={'badge ' + (b.paid_at ? 'badge-success' : 'badge-warning')}>{b.paid_at ? 'Paid' : 'Unpaid'}</span></div></td>
              <td data-label="Status"><StatusBadge status={b.status} /><Progress status={b.status} /></td>
              <td className="history-actions">{b.status !== 'Cancelled' && <RowMenu label={`Actions for job ${b.id}`}>
                <button role="menuitem" onClick={() => invoice(b.id)}><i className="fa-solid fa-file-pdf" /> Download invoice</button>
                {b.status === 'Booked' && <Link role="menuitem" to="/book" state={{ reschedule: b }}><i className="fa-solid fa-calendar-days" /> Reschedule</Link>}
                {b.status === 'Completed' && !rated(b) && <Link role="menuitem" to={`/rate/${b.id}`}><i className="fa-solid fa-star" /> Rate service</Link>}
                {CANCELLABLE.includes(b.status) && <button role="menuitem" className="danger" onClick={() => onCancel(b.id)}><i className="fa-solid fa-xmark" /> Cancel booking</button>}
              </RowMenu>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function History() {
  const [bookings, setBookings] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => api('/me/bookings').then(setBookings).catch(e => setMsg(e.message));
  usePoll(load, 30000); // pick up status changes made by the workshop

  async function cancel(id) {
    if (!confirm('Are you sure you want to cancel this booking?')) return;
    try { setMsg((await api(`/bookings/${id}/cancel`, { method: 'POST' })).message); load(); } catch (e) { setMsg(e.message); }
  }

  return (
    <Page>
      <div className="page-head">
        <h1>My Service History</h1>
        <Link to="/services" className="btn"><i className="fa-solid fa-plus" /> Book New Service</Link>
      </div>
      {msg && <p className="toast" onClick={() => setMsg('')}>{msg}</p>}
      <div className="table-card">
        {bookings?.length === 0 ? (
          <div className="empty-state">
            <i className="fa-solid fa-car-side" /><h3>No Services Yet</h3>
            <p className="muted">You haven't booked any vehicle services yet.</p>
            <Link to="/services" className="btn">Book Your First Service</Link>
          </div>
        ) : (
          <HistoryTable bookings={bookings || []} onCancel={cancel} />
        )}
      </div>
    </Page>
  );
}

export function Profile() {
  const { profile, refresh } = useAuth();
  const [form, setForm] = useState(null); // null = read-only
  const [bookings, setBookings] = useState([]);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/me/bookings').then(setBookings).catch(() => {}); }, []);

  const spent = bookings.filter(b => b.paid_at).reduce((t, b) => t + Number(b.price), 0);
  async function save(e) {
    e.preventDefault();
    try { await api('/me', { method: 'PUT', body: form }); await refresh(); setForm(null); setMsg('Profile updated successfully!'); }
    catch (err) { setMsg(err.message); }
  }
  const field = (key, label, placeholder) => (
    <label>{label}<input value={form ? form[key] ?? '' : profile[key] ?? ''} readOnly={!form} placeholder={placeholder}
      onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>
  );

  return (
    <Page>
      {msg && <p className="toast" onClick={() => setMsg('')}>{msg}</p>}
      <div className="profile-layout">
        <div className="card center">
          <div className="avatar avatar-lg">{initials(profile.name || profile.email)}</div>
          <h2>{profile.name || 'TorquePoint User'}</h2>
          <p className="muted">{profile.email}</p>
          <span className="badge badge-info"><i className="fa-solid fa-calendar-check" /> Member since {new Date(profile.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>
          <div className="stats-grid two">
            <div className="stat-box"><div className="stat-label">Total Bookings</div><div className="stat-value">{bookings.length}</div></div>
            <div className="stat-box"><div className="stat-label">Total Spent</div><div className="stat-value">{money(spent)}</div></div>
          </div>
        </div>
        <form className="card stack" onSubmit={save}>
          <h3>Personal Information</h3>
          {field('name', 'Full Name', 'Enter your full name')}
          <label>Email Address<input value={profile.email} disabled /></label>
          {field('phone', 'Phone Number', '+94 11 234 5678')}
          {field('address', 'Address', '123 Galle Road, Colombo')}
          {form ? <div className="row">
            <button className="btn"><i className="fa-solid fa-save" /> Save Changes</button>
            <button type="button" className="btn btn-outline" onClick={() => setForm(null)}><i className="fa-solid fa-xmark" /> Cancel</button>
          </div> : <button type="button" className="btn btn-dark" onClick={() => setForm({ name: profile.name, phone: profile.phone, address: profile.address })}>
            <i className="fa-solid fa-pen-to-square" /> Edit Profile</button>}
        </form>
      </div>
    </Page>
  );
}

export function Rate() {
  const { id } = useParams();
  const [booking, setBooking] = useState();
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => { api('/me/bookings').then(bs => setBooking(bs.find(b => String(b.id) === id) || null)).catch(e => setError(e.message)); }, [id]);

  async function submit(e) {
    e.preventDefault();
    if (!rating) return setError('Please select a star rating.');
    try { await api(`/bookings/${id}/rating`, { method: 'POST', body: { rating, review } }); setDone(true); } catch (err) { setError(err.message); }
  }

  let body;
  if (booking === undefined && !error) body = <p className="muted">Loading...</p>;
  else if (!booking) body = <><h1>Oops!</h1><p className="alert">{error || 'Booking not found.'}</p></>;
  else if (done || rated(booking)) body = <>
    <div className="icon-circle success"><i className="fa-solid fa-check" /></div><h1>Thank You!</h1>
    <p className="muted">We appreciate your feedback.</p></>;
  else if (booking.status !== 'Completed') body = <><h1>Not yet</h1><p className="muted">You can rate this service once it is completed.</p></>;
  else body = (
    <form onSubmit={submit} className="stack">
      <h1>Rate Your Service</h1>
      <p className="muted">How was your experience with <strong>{booking.vehicle_details}</strong> ({booking.service_name})?</p>
      <div className="stars" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map(n => (
          <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star`} onClick={() => setRating(n)}
            className={n <= rating ? 'on' : ''}><i className="fa-solid fa-star" /></button>
        ))}
      </div>
      <textarea rows={3} maxLength={1000} placeholder="Leave a comment (optional)..." value={review} onChange={e => setReview(e.target.value)} />
      {error && <p className="alert">{error}</p>}
      <button className="btn btn-lg"><i className="fa-solid fa-star" /> Submit Rating</button>
    </form>
  );
  return <Page><div className="card center-card">{body}<p><Link to="/history">Back to History</Link></p></div></Page>;
}

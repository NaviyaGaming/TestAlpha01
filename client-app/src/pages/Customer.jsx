import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { vehicleTypes, makesFor, modelsFor, fuels, fuelsFor, vehicleProblem, normalizePlate, yearsFor } from '../vehicles';
import { SLOTS, STATUSES, money, fmtDate, localDate } from '../lib';
import { Header, ChatWidget, MonthCalendar, usePoll } from '../components';
import { Select } from '../select';
import ProfileContent from './ProfileContent';
import { preferredVehicleKey } from '../preferences';
import InvoiceDialog from './InvoiceDialog';
import { RowMenu } from '../rowmenu';

function Page({ children, className = '', banner }) {
  return <>
    <Header />
    <main className="customer">
      {banner && <div className="page-banner"><div className="banner-inner">{banner}</div></div>}
      <div className={`container ${className}`}>{children}</div>
    </main>
    <ChatWidget />
  </>;
}

function Notice({ message, dismiss }) {
  useEffect(() => {
    const timer = setTimeout(() => dismiss(''), 7000);
    return () => clearTimeout(timer);
  }, [message, dismiss]);
  return <div className="toast row" role="status">
    <span>{message}</span><button aria-label="Dismiss message" onClick={() => dismiss('')}>×</button>
  </div>;
}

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

const typeLabel = t => (t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1));
const makeLogos = new Map(makesFor('').map(make => {
  const slug = make === 'Maruti Suzuki' ? 'suzuki' : make.toLowerCase().replaceAll(' ', '-');
  return [make.toLowerCase(), ['micro', 'dfsk'].includes(slug) ? null : `/makes/${slug}.png`];
}));

function MakeLogo({ make }) {
  const logo = makeLogos.get(make.trim().toLowerCase());
  const [failed, setFailed] = useState(null);
  return logo && logo !== failed
    ? <img className="make-icon" src={logo} alt="" onError={() => setFailed(logo)} />
    : <span className="make-icon" aria-hidden="true">{make.trim().slice(0, 2).toUpperCase()}</span>;
}

function makeOption(label) {
  return { value: label, label, icon: <MakeLogo make={label} /> };
}

const colors = Object.entries({
  White: '#ffffff', 'Pearl White': '#f5f1e4', Black: '#15171a', Silver: '#c3c9d0', Gray: '#727983',
  Blue: '#2462cd', Red: '#dc3338', Green: '#228659', Brown: '#865535', Beige: '#dbc6a4',
  Gold: '#d9ac38', Orange: '#fa8325', Yellow: '#ffdf32', Purple: '#8238c9', Maroon: '#800029',
}).map(([label, swatch]) => ({ value: label, label, swatch }));

function VehicleFields({ value: v, change, booking = false }) {
  return <>
    {booking && <fieldset className="body-types">
      <legend>Vehicle type</legend>
      {vehicleTypes.map(t => <button type="button" key={t} aria-pressed={v.type === t}
        onClick={() => { if (v.type !== t) change('type', t); }}>
        <svg viewBox="0 0 80 36" width="68" height="34" aria-hidden="true">
          <path d={bodies[t]} fill="currentColor" fillOpacity=".09" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
          {[18,62].map(x => <circle key={x} cx={x} cy="27" r="5" fill="var(--surface)" stroke="currentColor" strokeWidth="3"/>)}
        </svg>{typeLabel(t)}
      </button>)}
    </fieldset>}
    <div className="filter-box vehicle-fields">
      {!booking && <label>Vehicle type
        <Select required placeholder="Select type" value={vehicleTypes.includes(v.type) ? v.type : ''} onChange={t => change('type', t)}
          options={vehicleTypes.map(t => ({ value: t, label: typeLabel(t) }))} />
      </label>}
      <label>Make
        <Select allowCustom required maxLength={60} disabled={!v.type} value={v.make} placeholder={v.type ? 'Search or enter make' : 'Choose a type first'}
          options={makesFor(v.type).map(makeOption)} onChange={m => change('make', m)} />
      </label>
      <label>Model
        <Select allowCustom required maxLength={60} disabled={!v.make.trim()} value={v.model} placeholder={v.make.trim() ? 'Search or enter model' : 'Choose a make first'}
          options={modelsFor(v.type, v.make)} onChange={m => change('model', m)} />
      </label>
      <label>Year
        <Select searchable required disabled={!v.model.trim()} value={v.year} placeholder={v.model.trim() ? 'Select year' : 'Choose a model first'}
          options={yearsFor(v.make, v.model)} onChange={y => change('year', y)} />
      </label>
      <label>Mileage (km)
        <input required type="number" min={0} placeholder="e.g. 45000" value={v.mileage} onChange={e => change('mileage', e.target.value)} />
      </label>
    </div>
    <section className="registration-fields">
      <h3>Registration, fuel &amp; color</h3>
      <div className="filter-box">
        <label>Number plate
          <input required maxLength={20} placeholder="e.g. CAB-1234 or WP CAB-1234" value={v.plate_no || ''} onChange={e => change('plate_no', e.target.value.toUpperCase())} />
        </label>
        <label>Vehicle color (optional)
          <Select allowCustom maxLength={30} placeholder="Type or choose a color" options={colors}
            aria-label="Vehicle color (optional)" value={v.color ?? ''} onChange={c => change('color', c)} />
        </label>
        <label>Fuel type
          <Select required placeholder="Select fuel type" value={v.fuel || ''} onChange={f => change('fuel', f)}
            options={fuelsFor(v.make, v.model) || [...new Set([...fuels, v.fuel].filter(Boolean))]} />
        </label>
      </div>
    </section>
  </>;
}

const totalPrice = items => items.reduce((sum, s) => sum + Math.round(s.price * 100), 0) / 100;

const bodies = {
  car: 'M4 27V17L16 15 27 7H46L58 15 73 18 76 27Z M16 15H58M36 7V15',
  suv: 'M4 27V14L8 5H46L58 14 74 16 76 27Z M5 14H58M20 5V14M37 5V14',
  van: 'M4 27V5Q4 2 8 2H51L68 15 75 17V27Z M45 2V27M51 2V15H68',
  minivan: 'M4 27V15L10 5H43Q48 5 62 16L74 18 76 27Z M5 15H61M22 5V15M39 5V15',
  pickup: 'M3 27V14H29V5H50L60 14 76 16V27Z M29 14H60M42 5V14M29 14V27',
};

const steps = ['Vehicle', 'Services', 'Date & time', 'Review'];
function BookingSteps({ step, go, busy }) {
  const title = useRef(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current.focus({ preventScroll: true });
  }, [step]);
  return <div className="booking-head">
    <h1 ref={title} tabIndex={-1} aria-label={`Book a service, step ${step + 1} of 4: ${steps[step]}`}>Book a service</h1>
    <ol aria-label="Booking progress">
      {steps.map((name, i) => <li key={name} aria-current={step === i ? 'step' : undefined}>
        <button disabled={busy || i >= step} onClick={() => go(i)}>
          <span>{i < step ? '✓' : i + 1}</span>{name}
        </button>
      </li>)}
    </ol>
  </div>;
}

const vehicleForm = car => car ? { ...BLANK, ...car, year: String(car.year), mileage: String(car.mileage ?? '') } : BLANK;

export function Services() {
  const location = useLocation();
  return <BookingFlow key={location.key} initial={location.state?.vehicle} />;
}

function BookingFlow({ initial }) {
  const [step, go] = useState(0);
  const [slot, setSlot] = useState({});
  const [garage, setGarage] = useState([]);
  const [saved, setSaved] = useState(initial);
  const [v, setV] = useState(() => vehicleForm(initial));
  const { profile } = useAuth();
  const edited = useRef(false);
  useEffect(() => {
    api('/me/vehicles').then(vehicles => {
      setGarage(vehicles);
      if (initial || edited.current) return;
      const preferred = localStorage.getItem(preferredVehicleKey(profile.id));
      const car = vehicles.find(v => String(v.id) === preferred);
      if (car) { setSaved(car); setV(vehicleForm(car)); }
    }).catch(() => setGarage(null));
  }, [initial, profile.id]);
  const [services, setServices] = useState(null);
  const [selected, setSelected] = useState([]);
  const chosen = id => selected.some(s => s.id === id);
  const toggle = item => setSelected(prev => prev.some(s => s.id === item.id)
    ? prev.filter(s => s.id !== item.id) : [...prev, item]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const requestId = useRef(0);
  const [loading, setLoading] = useState(false);
  const categories = [...new Set(services?.map(s => s.category))].sort();
  const matches = services?.filter(s => (!category || category === s.category) &&
    [s.service_name, s.description, s.category].some(text => text?.toLowerCase().includes(query.trim().toLowerCase())));
  const [error, setError] = useState('');

  function resetServices() {
    requestId.current++;
    setLoading(false);
    setQuery(''); setCategory('');
    setServices(null); setSelected([]);
    setSlot({});
  }
  const set = (key, value) => {
    if (v[key] === value) return;
    edited.current = true;
    if (loading) { requestId.current++; setLoading(false); }
    setError('');
    setV(prev => updateVehicle(prev, key, value));
    if (['mileage', 'plate_no', 'color'].includes(key)) return;
    if (key !== 'fuel') setSaved(null);
    resetServices();
  };
  async function find() {
    const fuel = v.fuel;
    if (!vehicleTypes.includes(v.type)) return setError('Choose a vehicle type.');
    if (!v.make.trim() || !v.model.trim() || !v.year) return setError('Choose the make, model and year.');
    if (!fuel) return setError('Select the fuel type to see services for your vehicle.');
    const problem = vehicleProblem({ ...v, fuel });
    if (problem) return setError(problem);
    if (!plate) return setError('Enter a valid number plate, for example CAB-1234.');
    if (!validMileage) return setError(`Enter the current mileage in whole kilometres (at least ${minKm.toLocaleString()} km).`);
    setError('');
    const id = ++requestId.current;
    setLoading(true);
    const params = new URLSearchParams({ model: v.model, type: v.type, fuel });
    try {
      const rows = await api('/services?' + params);
      if (id !== requestId.current) return;
      setServices(rows);
      go(1);
      setSelected(prev => prev.map(item => rows.find(s => s.id === item.id)).filter(Boolean));
      setCategory(prev => rows.some(s => s.category === prev) ? prev : '');
    } catch (e) {
      if (id === requestId.current) { setServices(null); setSelected([]); setError(e.message); }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }


  const plate = normalizePlate(v.plate_no);
  const linked = saved && plate && plate === normalizePlate(saved.plate_no) && (!saved.fuel || saved.fuel === v.fuel);
  const vehicle = [`${v.year} ${v.make.trim()} ${v.model.trim()}`, typeLabel(v.type || 'car'), plate, v.fuel, v.color?.trim()].filter(Boolean).join(' · ');
  const minKm = linked ? saved.mileage || 0 : 0;
  const validMileage = v.mileage !== '' && Number.isSafeInteger(+v.mileage) && +v.mileage >= minKm;
  if (step >= 2) return <Book step={step} go={go} slot={slot} setSlot={setSlot} draft={{
    vehicle, vehicle_id: linked ? saved.id : undefined, mileage: v.mileage, services: selected,
    spec: { type: v.type, model: v.model.trim(), fuel: v.fuel, plate },
  }} />;
  return (
    <Page className="booking-page wizard" banner={<BookingSteps step={step} go={go} />}>
      {step === 0 ? <section className="card stack booking-form">
        <div className="row between">
          <div><h2>Your vehicle</h2><p className="muted">We’ll match services and prices to your vehicle.</p></div>
          {!!garage?.length && <div className="garage-choice">
            <Select aria-label="Choose from My Garage" placeholder="Choose from My Garage" value={saved?.id ?? 'new'}
              options={[{ value: '', label: 'Enter another vehicle' }, ...garage.map(car => ({
                value: car.id, label: car.make + ' ' + car.model + ' · ' + car.plate_no,
              }))]} onChange={id => {
                const car = garage.find(item => item.id === id);
                setSaved(car); setV(vehicleForm(car)); setError(''); resetServices();
              }} />
          </div>}
        </div>
        {garage === null && <p className="muted">Saved vehicles unavailable. You can still enter the details below.</p>}
        <VehicleFields value={v} change={set} booking />
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="row between wizard-actions">
          {linked && <span className="small muted">Linked to My Garage · Minimum mileage {minKm.toLocaleString()} km</span>}
          <button className="btn" disabled={loading} onClick={find}>{loading ? 'Finding services…' : 'Choose services →'}</button>
        </div>
      </section> : <section className="service-results" aria-label="Available services">
        <div className="card row between vehicle-strip"><strong>{vehicle} · {v.mileage} km</strong>
          <button className="link" onClick={() => go(0)}>Edit vehicle</button>
        </div>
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
            <button className="link" onClick={() => go(0)}>← Vehicle</button>
            <button className="btn" onClick={() => go(2)}>Choose date &amp; time →</button>
          </div>
        </aside>}
      </section>}
    </Page>
  );
}

const BLANK = { type: '', make: '', model: '', year: '', plate_no: '', vin: '', color: '', fuel: '', transmission: '', mileage: '', notes: '' };

function VehicleCard({ vehicle: v, records, edit, remove }) {
  const [invoiceError, setInvoiceError] = useState('');
  const [downloading, setDownloading] = useState(null);
  async function downloadRecord(id) {
    setDownloading(id);
    setInvoiceError('');
    try { await invoice(id); }
    catch (e) { setInvoiceError(e.message); }
    finally { setDownloading(null); }
  }
  const latest = records?.[0];
  const swatch = colors.find(c => c.label.toLowerCase() === v.color?.toLowerCase())?.swatch;
  return <article className="card garage-car">
    <header>
      <MakeLogo make={v.make} />
      <div>
        <h2>{v.make} {v.model}</h2>
        <span className="muted">{v.year} · {typeLabel(v.type)}</span>
      </div>
      <span className="garage-plate mono">{v.plate_no}</span>
    </header>
    <dl>
      <div><dt>Mileage</dt><dd>{v.mileage.toLocaleString()} km</dd></div>
      <div><dt>Fuel</dt><dd>{v.fuel || '—'}</dd></div>
      <div><dt>Transmission</dt><dd>{v.transmission || '—'}</dd></div>
      <div><dt>Color</dt><dd>{swatch && <span className="select-swatch" style={{ backgroundColor: swatch }} />}{v.color || '—'}</dd></div>
    </dl>
    {v.vin && <p className="small muted">VIN · {v.vin}</p>}
    {records && <details className="garage-log">
      <summary>
        <strong>Maintenance records <span>{records.length}</span></strong>
        <small>{latest ? `Last visit · ${fmtDate(latest.booking_date)} · ${latest.service_name}` : 'No completed visits linked yet'}</small>
      </summary>
      {!latest && <p>Book from this card to link future visits. You can also check <Link to="/history">all bookings</Link>.</p>}
      {records.map(job => <section key={job.id}>
        <div className="row between">
          <strong>{fmtDate(job.booking_date)}</strong>
          <span className="muted small">{job.vehicle_mileage?.toLocaleString()} km</span>
        </div>
        <ul>{(job.items?.length ? job.items : [job]).map((item,i) =>
          <li key={i}>{item.service_name}</li>)}
          {job.parts?.map(part => <li key={part.issue}>{part.quantity} × {part.name}</li>)}
        </ul>
        <div className="row between">
          <span>{money(job.price)} · {job.paid_at ? 'Paid' : 'Unpaid'}</span>
          <button className="link" disabled={downloading !== null} onClick={() => downloadRecord(job.id)}>
            {downloading === job.id ? 'Downloading…' : `Invoice #INV-${job.id} ↓`}
          </button>
        </div>
      </section>)}
      {invoiceError && <p className="alert" role="alert">{invoiceError}</p>}
    </details>}
    {v.notes && <details className="garage-notes"><summary>Garage notes</summary><p>{v.notes}</p></details>}
    <div className="row garage-actions">
      <Link className="btn" to="/services" state={{ vehicle: v }}>Book service →</Link>
      <button className="btn-sm" onClick={edit}>Edit</button>
      <button className="btn-sm danger" onClick={remove}>Remove</button>
    </div>
  </article>;
}

export function Garage() {
  const [records, setRecords] = useState(null);
  const [historyError, setHistoryError] = useState(false);
  const loadRecords = async () => {
    setHistoryError(false);
    try {
      const bookings = await api('/me/bookings');
      setRecords(bookings.filter(b => b.vehicle_id != null && b.status === 'Completed')
        .sort((a, b) => b.booking_date.localeCompare(a.booking_date)));
    } catch { setHistoryError(true); }
  };
  const [vehicles, setVehicles] = useState(null);
  const [form, setForm] = useState(null); // null = closed; has id when editing
  const [msg, setMsg] = useState('');
  const [vehicleError, setVehicleError] = useState(false);
  const load = () => {
    setVehicleError(false);
    api('/me/vehicles').then(setVehicles).catch(e => { setVehicleError(true); setMsg(e.message); });
  };
  useEffect(() => { load(); loadRecords(); }, []);

  const set = (key, value) => setForm(f => updateVehicle(f, key, value));
  async function save(e) {
    e.preventDefault();
    const problem = !vehicleTypes.includes(form.type) ? 'Choose a vehicle type.'
      : !form.make.trim() || !form.model.trim() || !form.year ? 'Choose the make, model and year.'
      : !normalizePlate(form.plate_no) ? 'Enter a Sri Lankan number plate such as CAB-1234, WP CAB-1234 or 15-1234.'
      : vehicleProblem(form);
    if (problem) return setMsg(problem);
    try {
      await api(form.id ? `/me/vehicles/${form.id}` : '/me/vehicles', { method: form.id ? 'PUT' : 'POST', body: { ...form, plate_no: normalizePlate(form.plate_no) } });
      setForm(null); setMsg('Vehicle saved.'); load();
    } catch (err) { setMsg(err.message); }
  }
  async function remove(v) {
    if (!confirm(`Remove ${v.plate_no} from your garage?`)) return;
    try { setMsg((await api(`/me/vehicles/${v.id}`, { method: 'DELETE' })).message); load(); } catch (e) { setMsg(e.message); }
  }

  let body;
  if (form) {
    body = (
      <form className="card stack" onSubmit={save}>
        <h3>{form.id ? 'Edit Vehicle' : 'Add a Vehicle'}</h3>
        <VehicleFields value={form} change={set} />
        <div className="filter-box">
          <label>Chassis / VIN<input maxLength={30} placeholder="Optional" value={form.vin ?? ''} onChange={e => setForm({ ...form, vin: e.target.value })} /></label>
          <label>Transmission<Select placeholder="Select transmission" value={form.transmission ?? ''}
            onChange={t => setForm({ ...form, transmission: t })} options={['Automatic', 'Manual']} /></label>
        </div>
        <label>Notes for the garage
          <textarea rows={4} maxLength={2000} value={form.notes ?? ''} onChange={e => setForm({ ...form, notes: e.target.value })}
            placeholder="Services done at other garages (date, work, mileage), known issues, parts fitted..." />
        </label>
        <div className="row">
          <button className="btn"><i className="fa-solid fa-save" /> Save Vehicle</button>
          <button type="button" className="btn btn-outline" onClick={() => setForm(null)}><i className="fa-solid fa-xmark" /> Cancel</button>
        </div>
      </form>
    );
  } else if (vehicles?.length === 0) body = (
    <div className="card empty-state">
      <i className="fa-solid fa-warehouse" /><h3>Your garage is empty</h3>
      <p className="muted">Save the vehicles you own so booking is quicker and the workshop has their details.</p>
      <button className="btn" onClick={() => setForm(BLANK)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
          <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Add Your First Vehicle
      </button>
    </div>
  );
  else if (!vehicles) body = vehicleError ? <button className="btn" onClick={load}>Retry loading vehicles</button> : <p role="status">Loading vehicles…</p>;
  else body = <>
    {historyError ? <p className="alert" role="alert">Maintenance records unavailable. <button className="link" onClick={loadRecords}>Retry</button></p>
      : !records && <p role="status">Loading maintenance records…</p>}
    <div className="garage-grid">
      {vehicles.map(v => <VehicleCard key={v.id} vehicle={v}
        records={records?.filter(b => b.vehicle_id === v.id)}
        edit={() => { setMsg(''); setForm(vehicleForm(v)); }} remove={() => remove(v)} />)}
    </div>
  </>;

  return (
    <Page className="garage-page" banner={<div className="page-head">
        <div><h1>My Garage</h1>
          {!form && vehicles?.length > 0 && <p className="muted">Manage your vehicles and review completed service visits.</p>}
        </div>
        {!form && vehicles?.length > 0 && <button className="btn" onClick={() => setForm(BLANK)}><i className="fa-solid fa-plus" /> Add vehicle</button>}
      </div>}>
      {msg && <Notice message={msg} dismiss={setMsg} />}
      {body}
    </Page>
  );
}

const to24 = slot => { const [, h, m, ap] = /^(\d{2}):(\d{2}) (AM|PM)/.exec(slot) || [null, 0, '00', 'AM']; /* 'Walk-in' sorts first */ return `${String((+h % 12) + (ap === 'PM' ? 12 : 0)).padStart(2, '0')}:${m}`; };

export function Book({ draft, step, go, slot, setSlot }) {
  const location = useLocation();
  const order = draft || location.state;
  const original = order?.reschedule;
  const items = original?.items || order?.services || (order?.service ? [order.service] : []);
  const [month, setMonth] = useState(slot?.month || localDate().slice(0, 7));
  const [avail, setAvail] = useState(null);
  const [date, setDate] = useState(slot?.date || null);
  const [time, setTime] = useState(slot?.time || null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(null);

  useEffect(() => {
    let active = true;
    setAvail(null);
    api('/availability?month=' + month).then(data => {
      if (!active) return;
      setAvail(data);
      if (date && (date < localDate() || (time && new Date(`${date}T${to24(time)}`) <= new Date()) ||
          data.blocked.some(b => b.date === date) || data.taken[date]?.includes(time))) {
        setTime(null); setDate(null);
        setError('That slot is no longer available. Choose another appointment.');
      }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [month, retry]);
  const back = target => {
    setSlot({ month, date, time });
    setError('');
    go(target);
  };
  if (!items.length) return <Navigate to="/services" replace />;

  const today = localDate();
  const blocked = Object.fromEntries((avail?.blocked || []).map(b => [b.date, b.reason]));
  const dayProps = d => {
    const closed = busy || !avail || d < today || new Date(d + 'T00:00:00').getDay() === 0 || blocked[d] || (avail.taken[d]?.length >= SLOTS.length);
    return {
      className: [d < today && 'past', closed && 'disabled', blocked[d] && 'blocked', d === date && 'selected'].filter(Boolean).join(' '),
      onClick: closed ? undefined : () => { setDate(d); setTime(null); },
      children: blocked[d] && <span className="tag">{blocked[d]}</span>,
    };
  };

  async function confirm() {
    if (new Date(`${date}T${to24(time)}`) <= new Date()) {
      setError('This time has passed. Choose another appointment.');
      setTime(null);
      if (draft) go(2);
      return;
    }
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
    } catch (e) { setError(e.message); setTime(null); setRetry(n => n + 1); if (draft) go(2); }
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

  const review = draft && step === 3;
  const summary = <>
    <h3>{original ? 'Reschedule #INV-' + original.id : 'Booking summary'}</h3>
    {original && <p className="muted">Current appointment · {fmtDate(original.booking_date)} · {original.booking_time}</p>}
    <div className="summary-item"><span>Vehicle</span><strong>{original?.vehicle_details || order.vehicle}</strong></div>
    {draft && <div className="summary-item"><span>Mileage</span><strong>{order.mileage} km</strong></div>}
    {items.map((item, i) => <div className="summary-item" key={i}>
      <span>{item.service_name}<small className="muted"> · {item.est_time}</small></span>
      <strong className="mono">{money(item.price)}</strong>
    </div>)}
    {original?.parts?.map(p => <div className="summary-item" key={p.issue}>
      <span>{p.quantity} × {p.name}</span><strong className="mono">{money(p.amount)}</strong>
    </div>)}
    <div className="summary-item"><strong>Total</strong><strong className="mono">{money(original?.price ?? totalPrice(items))}</strong></div>
  </>;
  const submit = <button className="btn" disabled={!avail || !date || !time || busy} onClick={confirm}>
    {busy ? 'Saving…' : original ? 'Confirm new appointment' : 'Confirm booking'}
  </button>;
  return (
    <Page className="booking-page wizard" banner={draft
      ? <BookingSteps step={step} go={back} busy={busy} />
      : <h1>{original ? 'Reschedule appointment' : 'Book a service'}</h1>}>
      {review ? <section className="card booking-review">
        <h2>Review your booking</h2>
        <div className="appointment-line row between">
          <strong>{fmtDate(date)} · {time}</strong>
          <button disabled={busy} className="link" onClick={() => back(2)}>Change time</button>
        </div>
        {summary}
        <p className="muted">Payment is due at the service center.</p>
        <div className="row between wizard-actions">
          <button className="link" disabled={busy} onClick={() => back(1)}>Edit services</button>
          {submit}
        </div>
      </section> : <>
        <h2>Choose a date &amp; time</h2>
        <p className="muted">Select an available day, then choose a time. Sundays and holidays are closed.</p>
        <div className="book-layout">
          <MonthCalendar month={month} setMonth={m => { setMonth(m); setAvail(null); setError(''); setDate(null); setTime(null); }} dayProps={dayProps} />
          <div className="card">
            <h3>{date ? fmtDate(date) : 'Available times'}</h3>
            {!avail && !error && <p role="status">Checking availability…</p>}
            <div className="time-slots">
              {SLOTS.map(s => {
                const started = date === localDate() && new Date(`${date}T${to24(s)}`) <= new Date();
                const taken = !avail || !date || started || avail.taken[date]?.includes(s);
                return <button key={s} disabled={taken || busy} aria-pressed={time === s} className={'time-slot' + (time === s ? ' selected' : '')} onClick={() => setTime(s)}>{s}</button>;
              })}
            </div>
            {error && <p role="alert" className="alert">{error} {!avail && <button className="link" onClick={() => { setError(''); setRetry(n => n+1); }}>Retry</button>}</p>}
            {summary}
            <div className="row between wizard-actions">
              {draft ? <>
                <button className="link" onClick={() => back(1)}>← Services</button>
                <button className="btn" disabled={!avail || !date || !time} onClick={() => go(3)}>Review booking →</button>
              </> : <>{original ? <Link to="/history">Back to my bookings</Link> : <Link to="/services">Back to services</Link>}{submit}</>}
            </div>
          </div>
        </div>
      </>}
    </Page>
  );
}

const CANCELLABLE = ['Booked', 'Vehicle Received']; // keep in step with server/logic.js

const stageNotes = {
  Booked: 'Your appointment is confirmed. Bring your vehicle at the scheduled time.',
  'Vehicle Received': 'The workshop has checked in your vehicle.',
  'Awaiting Parts': 'The workshop is waiting for parts before work can continue.',
  'In Progress': 'The workshop is working on your vehicle.',
  'Ready for Pickup': 'Your vehicle is ready. You can collect it from the service center.',
  Completed: 'Service complete. Your invoice is available in the booking actions below.',
  Cancelled: 'This booking was cancelled.',
};

function ServiceTracker({ job, panel }) {
  const waiting = job.status === 'Awaiting Parts';
  const stages = STATUSES.filter(status => status !== 'Awaiting Parts' || waiting);
  const current = stages.indexOf(job.status);
  const updates = job.job_updates || [];
  return (
    <section className="card tracker" ref={panel} tabIndex={-1} aria-label="Service progress">
      <div className="row between">
        <span className="tracker-id">Service tracker · #INV-{job.id}</span>
        <StatusBadge status={job.status} />
      </div>
      <h2>{job.vehicle_details.split(' · ')[0]}</h2>
      <p>{job.items.map(item => item.service_name).join(' · ')}</p>
      <p className="muted">{job.vehicle_details.split(' · ').slice(1).map((part,i) =>
        <span key={i}>{part} · </span>)}{fmtDate(job.booking_date)} · {job.booking_time}</p>
      {current >= 0 && <ol className="service-timeline" aria-label="Service stages">
        {stages.map((status, i) => {
          const passed = i < current || job.status === 'Completed';
          return <li key={status} aria-current={i === current ? 'step' : undefined}
            className={passed ? 'passed' : i === current ? (waiting ? 'current waiting' : 'current') : ''}>
            <span aria-hidden="true">{passed ? '✓' : i + 1}</span>{status}
          </li>;
        })}
      </ol>}
      <div className="stage-note" role="status">
        <strong>{job.status}</strong> · {stageNotes[job.status]}
      </div>
      {updates.length > 0 && <div className="tracker-messages" aria-live="polite">
        <h3>Workshop updates</h3>
        <WorkshopMessage update={updates[0]} />
        {updates.length > 1 && <details>
          <summary>Earlier messages ({updates.length - 1})</summary>
          {updates.slice(1).map(update => <WorkshopMessage key={update.id} update={update} />)}
        </details>}
      </div>}
    </section>
  );
}

function WorkshopMessage({ update }) {
  return <p><time className="small muted" dateTime={update.created_at}>{new Date(update.created_at).toLocaleString()}</time>{update.message}</p>;
}

export function StatusBadge({ status }) {
  const cls = { Booked: 'info', Completed: 'success', Cancelled: 'danger' }[status] || 'warning';
  return <span className={'badge badge-' + cls}>{status}</span>;
}

export function HistoryTable({ bookings, onCancel, onTrack, trackedId, onInvoice, onDownload }) {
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
              <td data-label="Services"><div>
                <ul className="plain-list">{b.items.map((item, i) => <li key={i}>{item.service_name}</li>)}</ul>
                {b.parts.length > 0 && <details className="small">
                  <summary>Spare parts · {money(b.partsTotal)}</summary>
                  {b.parts.map(p => <div key={p.issue}>{p.name} · {p.quantity} × {money(p.unitPrice)} = {money(p.amount)}</div>)}
                </details>}
              </div></td>
              <td data-label="Appointment"><span className="nowrap">{fmtDate(b.booking_date)}</span><div className="muted small nowrap">{b.booking_time}</div></td>
              <td data-label="Amount"><span className="mono nowrap">{money(b.price)}</span>
                <div><span className={'badge ' + (b.paid_at ? 'badge-success' : 'badge-warning')}>{b.paid_at ? 'Paid' : 'Unpaid'}</span></div>
                {b.status !== 'Cancelled' && <button className="link bill-open" aria-haspopup="dialog"
                  aria-label={`View invoice #INV-${b.id}`} onClick={() => onInvoice(b.id)}>View invoice</button>}
              </td>
              <td data-label="Status"><StatusBadge status={b.status} />
                <button className="link track-link" aria-pressed={trackedId === b.id} onClick={() => onTrack(b.id)}>
                  {['Completed', 'Cancelled'].includes(b.status) ? 'View details' : 'Track service'}
                  {!!b.job_updates?.length && ` (${b.job_updates.length})`}
                </button></td>
              <td className="history-actions">{b.status !== 'Cancelled' && <RowMenu label={`Actions for job ${b.id}`}>
                <button role="menuitem" onClick={() => onDownload(b.id)}><i className="fa-solid fa-file-pdf" /> Download invoice</button>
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
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const query = search.trim().toLowerCase();
  const results = bookings?.filter(job => (!status || job.status === status) &&
    (!query || [`#INV-${job.id}`, job.vehicle_details, ...job.items.map(item => item.service_name),
      ...job.parts.flatMap(part => [part.name, part.sku])].some(value => value?.toLowerCase().includes(query))));
  const [invoiceId, setInvoiceId] = useState(null);
  const bill = bookings?.find(b => b.id === invoiceId && b.status !== 'Cancelled');
  const [trackedId, setTrackedId] = useState(null);
  const [checked, setChecked] = useState(null);
  const [failure, setFailure] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const panel = useRef(null);
  const request = useRef(0);
  const load = async () => {
    const id = ++request.current;
    setRefreshing(true);
    try {
      const rows = await api('/me/bookings');
      if (id !== request.current) return;
      setBookings(rows);
      setTrackedId(prev => {
        if (rows.some(b => b.id === prev)) return prev;
        const active = rows.filter(b => !['Completed', 'Cancelled'].includes(b.status))
          .sort((a,b) => a.booking_date.localeCompare(b.booking_date) || to24(a.booking_time).localeCompare(to24(b.booking_time)));
        return (active.find(b => b.status !== 'Booked') || active[0])?.id ?? null;
      });
      setChecked(new Date());
      setFailure(false);
    } catch {
      if (id === request.current) setFailure(true);
    } finally {
      if (id === request.current) setRefreshing(false);
    }
  };
  usePoll(load, 15000);
  const tracked = bookings?.find(b => b.id === trackedId);
  const track = id => {
    setTrackedId(id);
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: 'start' });
    });
  };

  async function cancel(id) {
    if (!confirm('Are you sure you want to cancel this booking?')) return;
    try { setMsg((await api(`/bookings/${id}/cancel`, { method: 'POST' })).message); load(); } catch (e) { setMsg(e.message); }
  }

  return (
    <Page className="tracking-page" banner={<div className="page-head">
        <div><h1>Service history</h1><p>Track your vehicle and find past invoices.</p></div>
        <Link to="/services" className="btn book-service-action"><i className="fa-solid fa-plus" /> Book a service</Link>
      </div>}>
      {msg && <Notice message={msg} dismiss={setMsg} />}
      <div className="row between tracker-sync">
        {failure ? <span role="alert">Couldn’t refresh. {checked && 'Showing the last saved status.'}</span>
          : checked ? <span>Auto-refresh every 15s · Checked {checked.toLocaleTimeString()}</span>
          : <span role="status">Loading bookings…</span>}
        <button className="link" disabled={refreshing} onClick={load}>{failure ? 'Retry' : 'Refresh'}</button>
      </div>
      {bill && <InvoiceDialog bill={bill} onClose={() => setInvoiceId(null)} downloadInvoice={invoice} stale={failure} />}
      {tracked && <ServiceTracker key={tracked.id} job={tracked} panel={panel} />}
      {!!bookings?.length && <div className="history-tools">
        <h2>Bookings <small aria-live="polite">{results.length}</small></h2>
        <label className="history-search">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input type="search" placeholder="Vehicle, service, part or invoice" aria-label="Search bookings"
            value={search} onChange={e => setSearch(e.target.value)} />
        </label>
        <Select aria-label="Booking status" options={[{ value: '', label: 'All statuses' }, ...STATUSES, 'Cancelled']}
          value={status} onChange={setStatus} />
      </div>}
      {bookings && <div className="table-card">
        {bookings?.length === 0 ? (
          <div className="empty-state">
            <i className="fa-solid fa-car-side" /><h3>No Services Yet</h3>
            <p className="muted">You haven't booked any vehicle services yet.</p>
            <Link to="/services" className="btn">Book Your First Service</Link>
          </div>
        ) : !results.length ? (
          <div className="empty-state">
            <h3>No matching bookings</h3>
            <button className="btn btn-outline" onClick={() => { setStatus(''); setSearch(''); }}>Clear filters</button>
          </div>
        ) : (
          <HistoryTable bookings={results} onCancel={cancel} onTrack={track} trackedId={trackedId}
            onInvoice={setInvoiceId} onDownload={id => invoice(id).catch(e => setMsg(e.message))} />
        )}
      </div>}
    </Page>
  );
}

export function Profile() {
  return <Page className="profile-page" banner={<div><h1>My profile</h1><p>Manage your contact details and booking preferences.</p></div>}><ProfileContent /></Page>;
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
      <h1>Rate your service</h1>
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

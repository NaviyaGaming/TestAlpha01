import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { vehicleTypes, makesFor, modelsFor, fuels, fuelsFor, vehicleProblem, normalizePlate, yearsFor } from '../vehicles';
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

const typeLabel = t => (t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1));
const colors = ['White', 'Pearl White', 'Black', 'Silver', 'Gray', 'Blue', 'Red', 'Green', 'Brown', 'Beige', 'Gold', 'Orange', 'Yellow', 'Purple', 'Maroon'];

function VehicleFields({ value: v, change }) {
  return <>
    <div className="filter-box vehicle-fields">
      <label>Vehicle type
        <Select required placeholder="Select type" value={vehicleTypes.includes(v.type) ? v.type : ''} onChange={t => change('type', t)}
          options={vehicleTypes.map(t => ({ value: t, label: typeLabel(t) }))} />
      </label>
      <label>Make
        <Select allowCustom required maxLength={60} disabled={!v.type} value={v.make} placeholder={v.type ? 'Search or enter make' : 'Choose a type first'}
          options={makesFor(v.type)} onChange={m => change('make', m)} />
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
          <Select allowCustom maxLength={30} placeholder="Select or enter a color" value={v.color ?? ''} onChange={c => change('color', c)} options={colors} />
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

export function Services() {
  const nav = useNavigate();
  const saved = useLocation().state?.vehicle; // came from "Book Service" on a My Garage card
  const [v, setV] = useState(saved ? { ...BLANK, ...saved, year: String(saved.year), mileage: String(saved.mileage ?? '') } : BLANK);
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

  const set = (key, value) => {
    setV(prev => updateVehicle(prev, key, value));
    if (['mileage', 'plate_no', 'color'].includes(key)) return;
    if (key === 'fuel') {
      if (services || loading) find(value);
      return;
    }
    requestId.current++;
    setLoading(false);
    setQuery(''); setCategory('');
    setServices(null); setSelected([]);
    if (saved) nav('.', { replace: true, state: null }); // changing the vehicle drops the saved link
  };
  async function find(fuel = v.fuel) {
    if (!vehicleTypes.includes(v.type)) return setError('Sorry, we only service cars, SUVs, vans and pickups.');
    if (!v.make.trim() || !v.model.trim() || !v.year) return setError('Choose the make, model and year.');
    if (!fuel) return setError('Select the fuel type to see services for your vehicle.');
    const problem = vehicleProblem({ ...v, fuel });
    if (problem) return setError(problem);
    setError('');
    const id = ++requestId.current;
    setLoading(true);
    const params = new URLSearchParams({ model: v.model, type: v.type, fuel });
    try {
      const rows = await api('/services?' + params);
      if (id !== requestId.current) return;
      setServices(rows);
      setSelected(prev => prev.map(item => rows.find(s => s.id === item.id)).filter(Boolean));
      setCategory(prev => rows.some(s => s.category === prev) ? prev : '');
    } catch (e) {
      if (id === requestId.current) { setServices(null); setSelected([]); setError(e.message); }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  useEffect(() => { if (saved) find(); }, []);
  const plate = normalizePlate(v.plate_no);
  const linked = saved && plate && plate === normalizePlate(saved.plate_no) && (!saved.fuel || saved.fuel === v.fuel);
  const vehicle = [`${v.year} ${v.make.trim()} ${v.model.trim()}`, typeLabel(v.type || 'car'), plate, v.fuel, v.color?.trim()].filter(Boolean).join(' · ');
  const minKm = linked ? saved.mileage || 0 : 0;
  const ready = plate && v.fuel && !vehicleProblem(v) && v.mileage !== '' && Number.isInteger(+v.mileage) && +v.mileage >= minKm;
  return (
    <Page className="booking-page">
      <section className="hero">
        <div className="small-title">TorquePoint</div>
        <h1>Book a <span>Service.</span></h1>
        <p className="muted">Select your vehicle to see available services and prices.</p>
      </section>
      <div className="card stack booking-form">
        <VehicleFields value={v} change={set} />
        <div className="row between">
          <span className="small muted">Enter the number plate, fuel type and current mileage before choosing a date.</span>
          <button className="btn" onClick={() => find()}><i className="fa-solid fa-magnifying-glass" /> Find Services</button>
        </div>
      </div>
      {error && <p className="alert">{error}</p>}

      {loading && <p role="status">Finding services...</p>}
      {services && !loading && <section className="service-results" aria-label="Available services">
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
            <span className="small">{ready ? vehicle : minKm ? `Check the number plate (e.g. CAB-1234), fuel type and mileage (at least ${minKm.toLocaleString()} km) above.` : 'Check the number plate (e.g. CAB-1234), fuel type and mileage above.'}</span>
            <button disabled={!ready || loading} className="btn" onClick={() => nav('/book', { state: {
              vehicle, vehicle_id: linked ? saved.id : undefined, mileage: v.mileage, services: selected,
              spec: { type: v.type, model: v.model.trim(), fuel: v.fuel, plate },
            } })}>Choose Date &amp; Time <i className="fa-solid fa-arrow-right" /></button>
          </div>
        </aside>}
      </section>}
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

  const set = (key, value) => setForm(f => updateVehicle(f, key, value));
  async function save(e) {
    e.preventDefault();
    const problem = !vehicleTypes.includes(form.type) ? 'Sorry, we only service cars, SUVs, vans and pickups.'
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
          {original?.parts?.map(p => <div className="summary-item" key={p.issue}>
            <span>{p.quantity} × {p.name}</span><strong className="mono">{money(p.amount)}</strong>
          </div>)}
          <div className="summary-item"><strong>Total</strong><strong className="mono">{money(original?.price ?? totalPrice(items))}</strong></div>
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
              <td data-label="Services"><div>
                <ul className="plain-list">{b.items.map((item, i) => <li key={i}>{item.service_name}</li>)}</ul>
                {b.parts.length > 0 && <details className="small">
                  <summary>Spare parts · {money(b.partsTotal)}</summary>
                  {b.parts.map(p => <div key={p.issue}>{p.name} · {p.quantity} × {money(p.unitPrice)} = {money(p.amount)}</div>)}
                </details>}
              </div></td>
              <td data-label="Appointment"><span className="nowrap">{fmtDate(b.booking_date)}</span><div className="muted small nowrap">{b.booking_time}</div></td>
              <td data-label="Amount"><span className="mono nowrap">{money(b.price)}</span>
                <div><span className={'badge ' + (b.paid_at ? 'badge-success' : 'badge-warning')}>{b.paid_at ? 'Paid' : 'Unpaid'}</span></div></td>
              <td data-label="Status"><StatusBadge status={b.status} /><Progress status={b.status} />
                {b.job_updates?.length > 0 && <details className="small job-updates">
                  <summary><i className="fa-solid fa-bell" /> Workshop updates ({b.job_updates.length})</summary>
                  {b.job_updates.map(u => <p key={u.id}><span className="muted">{new Date(u.created_at).toLocaleString()}</span><br />{u.message}</p>)}
                </details>}</td>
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

import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { vehicleTypes, makesFor, modelsFor } from '../vehicles';
import { SLOTS, STATUSES, money, fmtDate, localDate, initials } from '../lib';
import { Header, ChatWidget, MonthCalendar, usePoll } from '../components';

const Page = ({ children, className = '' }) => <><Header /><main className={`container ${className}`}>{children}</main><ChatWidget /></>;
// ratings.booking_id is unique, so Supabase embeds the rating as an object (or null).
const rated = b => Boolean(Array.isArray(b.ratings) ? b.ratings.length : b.ratings);
const invoice = id => download(`/bookings/${id}/invoice`, `TorquePoint-Invoice-${id}.pdf`);

const fuels = ['Petrol', 'Diesel', 'Hybrid', 'Plug-in hybrid', 'Electric', 'LPG', 'CNG', 'Hydrogen', 'Flex fuel', 'Biodiesel', 'Other'];

function VehicleFields({ value: v, change }) {
  const custom = v.type && !vehicleTypes.includes(v.type);
  return <>
    <div className={'filter-box vehicle-fields' + (custom || v.type === 'Other' ? ' custom-type' : '')}>
      <label>Vehicle type
        <select required value={custom ? 'Other' : v.type} onChange={e => change('type', e.target.value)}>
          <option value="">Select type</option>
          {vehicleTypes.map(t => <option key={t} value={t}>{t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1)}</option>)}
        </select>
      </label>
      {(custom || v.type === 'Other') && <label>Other vehicle type
        <input maxLength={20} placeholder="Enter type" value={custom ? v.type : ''} onChange={e => change('type', e.target.value || 'Other')} />
      </label>}
      <label>Make
        <input required list="vehicle-makes" maxLength={60} disabled={!v.type} value={v.make} placeholder="Search or enter make" onChange={e => change('make', e.target.value)} />
        <datalist id="vehicle-makes">{makesFor(v.type).map(m => <option key={m} value={m} />)}</datalist>
      </label>
      <label>Model
        <input required list="vehicle-models" maxLength={60} disabled={!v.make.trim()} value={v.model} placeholder="Search or enter model" onChange={e => change('model', e.target.value)} />
        <datalist id="vehicle-models">{modelsFor(v.type, v.make).map(m => <option key={m} value={m} />)}</datalist>
      </label>
      <label>Year
        <input required type="number" min="1950" max="2100" placeholder="e.g. 2024" value={v.year} onChange={e => change('year', e.target.value)} />
      </label>
      <label>Mileage (km)
        <input type="number" min="0" placeholder="e.g. 45000" value={v.mileage} onChange={e => change('mileage', e.target.value)} />
      </label>
    </div>
    <section className="registration-fields">
      <h3>Registration, fuel &amp; color</h3>
      <div className="filter-box">
        <label>Number plate
          <input required maxLength={20} placeholder="e.g. CAB-1234" value={v.plate_no || ''} onChange={e => change('plate_no', e.target.value.toUpperCase())} />
        </label>
        <label>Vehicle color (optional)
          <input list="vehicle-colors" maxLength={30} placeholder="Select or enter a color"
            value={v.color ?? ''} onChange={e => change('color', e.target.value)} />
          <datalist id="vehicle-colors">
            {['White', 'Pearl White', 'Black', 'Silver', 'Gray', 'Blue', 'Red', 'Green', 'Brown', 'Beige', 'Gold', 'Orange', 'Yellow', 'Purple', 'Maroon'].map(color =>
              <option key={color} value={color} />)}
          </datalist>
        </label>
        <label>Fuel type
          <select required value={v.fuel || ''} onChange={e => change('fuel', e.target.value)}>
            <option value="">Select fuel type</option>
            {[...new Set([...fuels, v.fuel].filter(Boolean))].map(f => <option key={f}>{f}</option>)}
          </select>
        </label>
      </div>
    </section>
  </>;
}

const totalPrice = items => items.reduce((sum, s) => sum + Math.round(s.price * 100), 0) / 100;

export function Services() {
  const nav = useNavigate();
  const saved = useLocation().state?.vehicle; // came from "Book Service" on a My Garage card
  const [v, setV] = useState(saved ? { ...saved, year: String(saved.year), mileage: String(saved.mileage || '') } : BLANK);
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
    const reset = { type: ['make', 'model', 'year'], make: ['model', 'year'], model: ['year'] }[key] || [];
    setV(prev => ({ ...prev, [key]: value, ...Object.fromEntries(reset.map(k => [k, ''])) }));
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
    if (!v.type || !v.make.trim() || !v.model.trim() || !Number.isInteger(+v.year) || +v.year < 1950 || +v.year > 2100)
      return setError('Enter a vehicle type, make, model and year (1950-2100).');
    setError('');
    const id = ++requestId.current;
    setLoading(true);
    const params = new URLSearchParams({ model: v.model, type: v.type, fuel: fuel || '' });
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
  const linked = saved && v.plate_no.trim() === saved.plate_no && (!saved.fuel || saved.fuel === v.fuel);
  const vehicle = [`${v.year} ${v.make.trim()} ${v.model.trim()}`, v.type === 'suv' ? 'SUV' : v.type, v.plate_no.trim(), v.fuel, v.color?.trim()].filter(Boolean).join(' · ');
  const ready = v.plate_no.trim() && v.fuel && (!v.mileage || (+v.mileage >= 0 && Number.isInteger(+v.mileage)));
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
          <span className="small muted">Enter the number plate and fuel type before choosing a date.</span>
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
          <select aria-label="Service category" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map(c => <option key={c}>{c}</option>)}
          </select>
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
            <span className="small">{ready ? vehicle : 'Check the number plate, fuel type and mileage above.'}</span>
            <button disabled={!ready || loading} className="btn" onClick={() => nav('/book', { state: {
              vehicle, vehicle_id: linked ? saved.id : undefined, mileage: v.mileage, services: selected,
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

  const set = (key, value) => {
    const reset = { type: ['make', 'model', 'year'], make: ['model', 'year'], model: ['year'] }[key] || [];
    setForm(f => ({ ...f, [key]: value, ...Object.fromEntries(reset.map(k => [k, ''])) }));
  };
  async function save(e) {
    e.preventDefault();
    try {
      await api(form.id ? `/me/vehicles/${form.id}` : '/me/vehicles', { method: form.id ? 'PUT' : 'POST', body: form });
      setForm(null); setMsg('Vehicle saved.'); load();
    } catch (err) { setMsg(err.message); }
  }
  async function remove(v) {
    if (!confirm(`Remove ${v.plate_no} from your garage?`)) return;
    try { setMsg((await api(`/me/vehicles/${v.id}`, { method: 'DELETE' })).message); load(); } catch (e) { setMsg(e.message); }
  }

  let body;
  if (form) {
    const input = (key, label, props = {}) => <label>{label}<input value={form[key] ?? ''} onChange={e => setForm({ ...form, [key]: e.target.value })} {...props} /></label>;
    body = (
      <form className="card stack" onSubmit={save}>
        <h3>{form.id ? 'Edit Vehicle' : 'Add a Vehicle'}</h3>
        <VehicleFields value={form} change={set} />
        <div className="filter-box">
          {input('vin', 'Chassis / VIN', { maxLength: 30, placeholder: 'Optional' })}
          <label>Transmission<select value={form.transmission ?? ''} onChange={e => setForm({ ...form, transmission: e.target.value })}>
            <option value="">-- Select --</option>{['Automatic', 'Manual'].map(o => <option key={o}>{o}</option>)}
          </select></label>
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
          vehicle: order.vehicle, vehicle_id: order.vehicle_id, mileage: order.mileage, date, time,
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

function Tracker({ status }) {
  const idx = STATUSES.indexOf(status);
  return (
    <div className="tracker">
      {STATUSES.slice(1, -1).map((s, i) => (
        <div key={s} className="tracker-step">
          <div className={'dot' + (i + 1 <= idx ? ' active' : '') + (i + 1 === idx ? ' current' : '')} />
          <span className="tracker-label">{s}</span>
        </div>
      ))}
    </div>
  );
}

export function StatusBadge({ status }) {
  const cls = { Booked: 'info', Completed: 'success', Cancelled: 'danger' }[status] || 'warning';
  return <span className={'badge badge-' + cls}>{status}</span>;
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
          <table className="data-table">
            <thead><tr><th>Job ID</th><th>Vehicle</th><th>Service</th><th>Appointment</th><th>Price</th><th>Status</th><th /></tr></thead>
            <tbody>
              {bookings?.map(b => (
                <tr key={b.id}>
                  <td className="mono">#INV-{b.id}</td>
                  <td>{b.vehicle_details}<div className="muted small">Booked {fmtDate(b.created_at)}</div></td>
                  <td>{b.items.map((item, i) => <div key={i}>{item.service_name}</div>)}</td>
                  <td>{fmtDate(b.booking_date)}<div className="muted small">{b.booking_time}</div></td>
                  <td className="mono">{money(b.price)}<div className={'small ' + (b.paid_at ? 'success' : 'muted')}>{b.paid_at ? 'Paid' : 'Unpaid'}</div></td>
                  <td>{['Booked', 'Completed', 'Cancelled'].includes(b.status) ? <StatusBadge status={b.status} /> : <Tracker status={b.status} />}</td>
                  <td className="actions">
                    {b.status !== 'Cancelled' && <button className="btn-sm" onClick={() => invoice(b.id)} title="Download invoice"><i className="fa-solid fa-file-pdf" /> Invoice</button>}
                    {b.status === 'Booked' && <Link className="btn-sm" to="/book" state={{ reschedule: b }}><i className="fa-solid fa-calendar-days" /> Reschedule</Link>}
                    {['Booked', 'Vehicle Received'].includes(b.status) && <button className="btn-sm danger" onClick={() => cancel(b.id)}><i className="fa-solid fa-xmark" /> Cancel</button>}
                    {b.status === 'Completed' && !rated(b) && <Link className="btn-sm" to={`/rate/${b.id}`}><i className="fa-solid fa-star" /> Rate</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { vehicleDatabase, yearRanges } from '../vehicles';
import { SLOTS, STATUSES, money, fmtDate, localDate, initials } from '../lib';
import { Header, ChatWidget, MonthCalendar, usePoll } from '../components';

const Page = ({ children }) => <><Header /><main className="container">{children}</main><ChatWidget /></>;
// ratings.booking_id is unique, so Supabase embeds the rating as an object (or null).
const rated = b => Boolean(Array.isArray(b.ratings) ? b.ratings.length : b.ratings);
const invoice = id => download(`/bookings/${id}/invoice`, `TorquePoint-Invoice-${id}.pdf`);

export function Services() {
  const nav = useNavigate();
  const saved = useLocation().state?.vehicle; // came from "Book Service" on a My Garage card
  const [v, setV] = useState(saved ? { ...saved, year: String(saved.year), mileage: String(saved.mileage || '') } : { type: '', make: '', model: '', year: '', mileage: '' });
  const [services, setServices] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  const set = (key, value) => {
    const reset = { type: ['make', 'model', 'year'], make: ['model', 'year'], model: ['year'] }[key] || [];
    setV(prev => ({ ...prev, [key]: value, ...Object.fromEntries(reset.map(k => [k, ''])) }));
    setServices(null); setSelected(null);
    if (saved) nav('.', { replace: true, state: null }); // changing the vehicle drops the saved link
  };
  const makes = Object.keys(vehicleDatabase[v.type] || {});
  const models = vehicleDatabase[v.type]?.[v.make] || [];
  const [from, to] = yearRanges[v.model] || [1990, new Date().getFullYear()];
  const years = Array.from({ length: to - from + 1 }, (_, i) => to - i);

  async function find() {
    if (!v.year) return setError('Please select vehicle type, make, model and year.');
    setError('');
    try { setServices(await api('/services?model=' + encodeURIComponent(v.model))); } catch (e) { setError(e.message); }
  }

  useEffect(() => { if (saved) find(); }, []);
  const linked = saved && v.model === saved.model && String(v.year) === String(saved.year);
  const vehicle = `${v.year} ${v.make} ${v.model}` + (linked ? ` (${saved.plate_no})` : '');
  return (
    <Page>
      <section className="hero">
        <div className="small-title">TorquePoint</div>
        <h1>Book a <span>Service.</span></h1>
        <p className="muted">Select your vehicle to see available services and prices.</p>
      </section>
      <div className="card filter-box">
        <label>1. Vehicle Type
          <select value={v.type} onChange={e => set('type', e.target.value)}>
            <option value="">-- Select Type --</option>
            {Object.keys(vehicleDatabase).map(t => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
          </select>
        </label>
        <label>2. Make
          <select value={v.make} disabled={!v.type} onChange={e => set('make', e.target.value)}>
            <option value="">-- Select Make --</option>{makes.map(m => <option key={m}>{m}</option>)}
          </select>
        </label>
        <label>3. Model
          <select value={v.model} disabled={!v.make} onChange={e => set('model', e.target.value)}>
            <option value="">-- Select Model --</option>{models.map(m => <option key={m}>{m}</option>)}
          </select>
        </label>
        <label>4. Year
          <select value={v.year} disabled={!v.model} onChange={e => set('year', e.target.value)}>
            <option value="">-- Select Year --</option>{years.map(y => <option key={y}>{y}</option>)}
          </select>
        </label>
        <label>5. Mileage (km)
          <input type="number" min="0" placeholder="e.g., 45000" value={v.mileage} onChange={e => setV({ ...v, mileage: e.target.value })} />
        </label>
        <button className="btn" onClick={find}><i className="fa-solid fa-magnifying-glass" /> Find Services</button>
      </div>
      {error && <p className="alert">{error}</p>}

      {services && <div className="service-grid">
        {services.map(s => (
          <div key={s.id} className={'card service-card' + (selected?.id === s.id ? ' selected' : '')}>
            <h3>{s.service_name}</h3>
            <p className="muted">{s.description}</p>
            <p className="muted small"><i className="fa-regular fa-clock" /> {s.est_time}</p>
            <p className="price">{money(s.price)}</p>
            <button className="btn btn-outline" onClick={() => setSelected(s)}>{selected?.id === s.id ? <><i className="fa-solid fa-circle-check" /> Selected</> : <><i className="fa-regular fa-circle" /> Select Service</>}</button>
          </div>
        ))}
      </div>}

      {selected && (
        <div className="card summary">
          <div><span className="muted">Vehicle</span><strong>{vehicle}</strong></div>
          <div><span className="muted">Service</span><strong>{selected.service_name}</strong></div>
          <div><span className="muted">Est. Time</span><strong>{selected.est_time}</strong></div>
          <div><span className="muted">Price</span><strong className="mono">{money(selected.price)}</strong></div>
          <button className="btn btn-lg" onClick={() => nav('/book', { state: { vehicle, vehicle_id: linked ? saved.id : undefined, mileage: v.mileage, service: selected } })}>
            Choose Date & Time <i className="fa-solid fa-arrow-right" />
          </button>
        </div>
      )}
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
    const makes = Object.keys(vehicleDatabase[form.type] || {});
    // keep a make/model that is no longer in the list (e.g. saved earlier) selectable
    const models = [...new Set([...(vehicleDatabase[form.type]?.[form.make] || []), form.model].filter(Boolean))];
    const [from, to] = yearRanges[form.model] || [1990, new Date().getFullYear()];
    const years = Array.from({ length: to - from + 1 }, (_, i) => String(to - i));
    if (form.year && !years.includes(String(form.year))) years.unshift(String(form.year));
    const input = (key, label, props = {}) => <label>{label}<input value={form[key] ?? ''} onChange={e => setForm({ ...form, [key]: e.target.value })} {...props} /></label>;
    const pick = (key, label, options, disabled) => (
      <label>{label}<select value={form[key] ?? ''} disabled={disabled} required onChange={e => set(key, e.target.value)}>
        <option value="">-- Select --</option>{options.map(o => <option key={o} value={o}>{o[0].toUpperCase() + o.slice(1)}</option>)}
      </select></label>
    );
    body = (
      <form className="card stack" onSubmit={save}>
        <h3>{form.id ? 'Edit Vehicle' : 'Add a Vehicle'}</h3>
        <div className="filter-box">
          {pick('type', 'Vehicle Type', Object.keys(vehicleDatabase))}
          {pick('make', 'Make', [...new Set([...makes, form.make].filter(Boolean))], !form.type)}
          {pick('model', 'Model', models, !form.make)}
          {pick('year', 'Year', years, !form.model)}
          {input('plate_no', 'Registration No.', { required: true, maxLength: 20, placeholder: 'e.g., CAB-1234' })}
          {input('mileage', 'Current Mileage (km)', { type: 'number', min: 0, placeholder: 'e.g., 45000' })}
          {input('vin', 'Chassis / VIN', { maxLength: 30, placeholder: 'Optional' })}
          {input('color', 'Colour', { maxLength: 30, placeholder: 'Optional' })}
          <label>Fuel<select value={form.fuel ?? ''} onChange={e => setForm({ ...form, fuel: e.target.value })}>
            <option value="">-- Select --</option>{['Petrol', 'Diesel', 'Hybrid', 'Electric'].map(o => <option key={o}>{o}</option>)}
          </select></label>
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
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [avail, setAvail] = useState({ taken: {}, blocked: [] });
  const [date, setDate] = useState(null);
  const [time, setTime] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(null);

  const load = () => api('/availability?month=' + month).then(setAvail).catch(e => setError(e.message));
  useEffect(() => { load(); }, [month]);
  if (!order) return <Navigate to="/services" replace />;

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
      setBooked(await api('/bookings', { method: 'POST', body: { service_id: order.service.id, vehicle: order.vehicle, vehicle_id: order.vehicle_id, mileage: order.mileage, date, time } }));
    } catch (e) { setError(e.message); setTime(null); load(); }
    setBusy(false);
  }

  if (booked) return (
    <Page>
      <div className="card center-card">
        <div className="icon-circle success"><i className="fa-solid fa-check" /></div>
        <h1>Booking Confirmed!</h1>
        <p className="muted">#INV-{booked.id} · {fmtDate(booked.booking_date)} · {booked.booking_time}</p>
        <p>Payment of <strong>{money(booked.price)}</strong> is collected at the service center.</p>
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
        <MonthCalendar month={month} setMonth={setMonth} dayProps={dayProps} />
        <div className="card">
          <h3>Booking Summary</h3>
          <div className="summary-item"><span>Vehicle</span><strong>{order.vehicle}</strong></div>
          <div className="summary-item"><span>Service</span><strong>{order.service.service_name}</strong></div>
          <div className="summary-item"><span>Price</span><strong className="mono">{money(order.service.price)}</strong></div>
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
          <button className="btn btn-lg full" disabled={!date || !time || busy} onClick={confirm}>{busy ? <><i className="fa-solid fa-spinner fa-spin" /> Booking...</> : <><i className="fa-solid fa-calendar-check" /> Confirm Booking</>}</button>
          <p className="muted small center">No online payment — pay at the counter when you collect your vehicle.</p>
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
                  <td>{b.service_name}</td>
                  <td>{fmtDate(b.booking_date)}<div className="muted small">{b.booking_time}</div></td>
                  <td className="mono">{money(b.price)}<div className={'small ' + (b.paid_at ? 'success' : 'muted')}>{b.paid_at ? 'Paid' : 'Unpaid'}</div></td>
                  <td>{['Booked', 'Completed', 'Cancelled'].includes(b.status) ? <StatusBadge status={b.status} /> : <Tracker status={b.status} />}</td>
                  <td className="actions">
                    {b.status !== 'Cancelled' && <button className="btn-sm" onClick={() => invoice(b.id)} title="Download invoice"><i className="fa-solid fa-file-pdf" /> Invoice</button>}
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

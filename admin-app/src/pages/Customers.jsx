import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { ask, useMsg } from '../dialog';
import { Select } from '../select';
import { RowMenu } from '../rowmenu';
import { fmtDate, initials } from '../lib';
import { vehicleTypes, makesFor, modelsFor, fuels, fuelsFor, vehicleProblem, normalizePlate, yearsFor } from '../vehicles';

// Walk-ins who gave no email get a placeholder address on this domain (see server); never show it.
const realEmail = e => (e?.endsWith('@walk-in.invalid') ? '' : e);
const typeLabel = t => (t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1));
const COLORS = ['White', 'Pearl White', 'Black', 'Silver', 'Gray', 'Blue', 'Red', 'Green', 'Brown', 'Beige', 'Gold', 'Orange', 'Yellow', 'Purple', 'Maroon'];
const BLANK = { type: '', make: '', model: '', year: '', plate_no: '', vin: '', color: '', fuel: '', transmission: '', mileage: '', notes: '' };

// Changing type/make/model clears what depends on it and picks the fuel when the model only has one (same as the customer site).
const RESET = { type: ['make', 'model', 'year'], make: ['model', 'year'], model: ['year'] };
function updateVehicle(prev, key, value) {
  const next = { ...prev, [key]: value, ...Object.fromEntries((RESET[key] || []).map(k => [k, ''])) };
  const allowed = RESET[key] && fuelsFor(next.make, next.model);
  if (allowed && !allowed.includes(next.fuel)) next.fuel = allowed.length === 1 ? allowed[0] : '';
  return next;
}

function useModal() {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return ref;
}

function CustomerDialog({ close, saved }) {
  const dialog = useModal();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { saved(await api('/admin/customers', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) })); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <dialog ref={dialog} className="dialog member-dialog" aria-labelledby="cust-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={submit}>
      <div className="dialog-head">
        <div><h3 id="cust-title">New customer</h3><p className="muted small">For walk-ins. You add their vehicle next.</p></div>
        <button type="button" className="icon-btn" aria-label="Close" disabled={busy} onClick={close}><i className="fa-solid fa-xmark" /></button>
      </div>
      <label>Full name<input name="name" required maxLength={100} autoFocus /></label>
      <div className="member-grid">
        <label>Phone<input name="phone" type="tel" required maxLength={30} /></label>
        <label><span>Email <span className="muted small">(optional)</span></span><input name="email" type="email" maxLength={254} /></label>
      </div>
      <label><span>Address <span className="muted small">(optional)</span></span><input name="address" maxLength={200} /></label>
      <p className="muted small">With an email they can use "Forgot password" on the customer site to sign in and see their vehicles.</p>
      {error && <p className="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? 'Saving...' : 'Save and add vehicle'}</button>
      </div>
    </form>
  </dialog>;
}

function VehicleDialog({ customer, vehicle, close, saved }) {
  const dialog = useModal();
  const [v, setV] = useState(vehicle ? { ...BLANK, ...vehicle, year: String(vehicle.year), mileage: String(vehicle.mileage) } : BLANK);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setV(f => updateVehicle(f, key, value));
  const text = key => ({ value: v[key] ?? '', onChange: e => setV({ ...v, [key]: e.target.value }) });

  async function submit(e) {
    e.preventDefault();
    const problem = !v.type ? 'Pick the vehicle type.'
      : !v.make.trim() || !v.model.trim() || !v.year ? 'Pick the make, model and year.'
      : !v.fuel ? 'Pick the fuel type.'
      : !normalizePlate(v.plate_no) ? 'Enter a Sri Lankan number plate such as CAB-1234, WP CAB-1234 or 15-1234.'
      : vehicleProblem(v);
    if (problem) return setError(problem);
    setBusy(true); setError('');
    try {
      const body = { ...v, plate_no: normalizePlate(v.plate_no) };
      const row = await api(vehicle ? `/admin/vehicles/${vehicle.id}` : `/admin/customers/${customer.id}/vehicles`, { method: vehicle ? 'PUT' : 'POST', body });
      saved(vehicle ? `${row.plate_no} updated.` : `${row.plate_no} added for ${customer.name || realEmail(customer.email)}.`);
    } catch (err) { setError(err.message); setBusy(false); }
  }

  return <dialog ref={dialog} className="dialog vehicle-dialog" aria-labelledby="veh-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={submit} noValidate>
      <div className="dialog-head">
        <div><h3 id="veh-title">{vehicle ? `Edit ${vehicle.plate_no}` : 'Add vehicle'}</h3><p className="muted small">{customer.name || realEmail(customer.email)}</p></div>
        <button type="button" className="icon-btn" aria-label="Close" disabled={busy} onClick={close}><i className="fa-solid fa-xmark" /></button>
      </div>
      <div className="field-grid">
        <label>Type<Select placeholder="Select type" value={v.type} onChange={t => set('type', t)}
          options={vehicleTypes.map(t => ({ value: t, label: typeLabel(t) }))} /></label>
        <label>Make<Select allowCustom maxLength={60} disabled={!v.type} value={v.make} placeholder={v.type ? 'Search or enter' : 'Pick a type first'}
          options={makesFor(v.type)} onChange={m => set('make', m)} /></label>
        <label>Model<Select allowCustom maxLength={60} disabled={!v.make.trim()} value={v.model} placeholder={v.make.trim() ? 'Search or enter' : 'Pick a make first'}
          options={modelsFor(v.type, v.make)} onChange={m => set('model', m)} /></label>
        <label>Year<Select searchable disabled={!v.model.trim()} value={v.year} placeholder={v.model.trim() ? 'Select year' : 'Pick a model first'}
          options={yearsFor(v.make, v.model)} onChange={y => set('year', y)} /></label>
        <label>Fuel<Select placeholder="Select fuel" value={v.fuel || ''} onChange={f => set('fuel', f)}
          options={fuelsFor(v.make, v.model) || [...new Set([...fuels, v.fuel].filter(Boolean))]} /></label>
        <label>Transmission<Select placeholder="Select" value={v.transmission || ''} onChange={t => set('transmission', t)} options={['Automatic', 'Manual']} /></label>
        <label>Number plate<input maxLength={20} placeholder="CAB-1234" {...text('plate_no')} onChange={e => setV({ ...v, plate_no: e.target.value.toUpperCase() })} /></label>
        <label>Mileage (km)<input type="number" min={0} placeholder="45000" {...text('mileage')} /></label>
        <label><span>Colour <span className="muted small">(optional)</span></span><Select allowCustom maxLength={30} placeholder="Select or enter" value={v.color ?? ''} onChange={c => set('color', c)} options={COLORS} /></label>
      </div>
      <label><span>Chassis / VIN <span className="muted small">(optional)</span></span><input maxLength={30} {...text('vin')} /></label>
      <label><span>Notes for the workshop <span className="muted small">(optional)</span></span>
        <textarea rows={2} maxLength={2000} placeholder="Known issues, parts fitted, work done elsewhere" {...text('notes')} /></label>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? 'Saving...' : vehicle ? 'Save changes' : 'Add vehicle'}</button>
      </div>
    </form>
  </dialog>;
}

export function Customers() {
  const [list, setList] = useState(null);
  const [search, setSearch] = useState('');
  const [popup, setPopup] = useState(null); // { kind: 'customer' } | { kind: 'vehicle', customer, vehicle? }
  const [toast, setMsg] = useMsg();
  const load = () => api('/admin/customers').then(setList).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const q = search.trim().toLowerCase();
  const visible = (list || []).filter(c => !q || [c.name, realEmail(c.email), c.phone, ...c.vehicles.flatMap(v => [v.plate_no, v.make, v.model])]
    .some(x => x?.toLowerCase().includes(q))).slice(0, 200);

  async function removeVehicle(c, v) {
    if (!await ask({ title: `Remove ${v.plate_no}?`, message: `It is taken off ${c.name || 'this customer'}'s vehicles. Past jobs keep their details.`, confirm: 'Remove', danger: true })) return;
    try { setMsg((await api(`/admin/vehicles/${v.id}`, { method: 'DELETE' })).message); load(); } catch (e) { setMsg(e.message); }
  }
  const done = msg => { setPopup(null); setMsg(msg); load(); };

  return <>
    {toast}
    {popup?.kind === 'customer' && <CustomerDialog close={() => setPopup(null)}
      saved={c => { setList(l => [c, ...(l || [])]); setPopup({ kind: 'vehicle', customer: c }); }} />}
    {popup?.kind === 'vehicle' && <VehicleDialog customer={popup.customer} vehicle={popup.vehicle} close={() => { setPopup(null); load(); }} saved={done} />}
    <div className="page-head">
      <div><h1>Customers</h1><p className="muted">Find a customer to add or edit their vehicles. Add walk-ins here.</p></div>
      <button className="btn" onClick={() => setPopup({ kind: 'customer' })}><i className="fa-solid fa-user-plus" /> New customer</button>
    </div>
    <div className="toolbar">
      <input type="search" aria-label="Search customers" placeholder="Name, phone, email or number plate" value={search} onChange={e => setSearch(e.target.value)} />
    </div>
    {!list && <p className="muted">Loading customers...</p>}
    {list && !visible.length && <div className="card empty-state"><h3>{q ? 'No matching customers' : 'No customers yet'}</h3>
      <p className="muted">{q ? 'Check the spelling, or add them as a new customer.' : 'Customers appear here when they sign up or you add a walk-in.'}</p></div>}
    <div className="customer-list">
      {visible.map(c => (
        <article key={c.id} className="customer">
          <header className="customer-head">
            <span className="avatar">{initials(c.name || c.email)}</span>
            <div className="grow">
              <strong>{c.name || realEmail(c.email) || 'Unnamed customer'}</strong>
              <div className="muted small">{[c.phone, realEmail(c.email), `Customer since ${fmtDate(c.created_at)}`].filter(Boolean).join(', ')}</div>
            </div>
            <button className="btn-sm" onClick={() => setPopup({ kind: 'vehicle', customer: c })}><i className="fa-solid fa-plus" /> Add vehicle</button>
          </header>
          {c.vehicles.length > 0 && <ul className="vehicle-rows">
            {c.vehicles.map(v => <li key={v.id}>
              <span className="plate">{v.plate_no}</span>
              <span className="grow">{v.year} {v.make} {v.model}<span className="muted small"> {[typeLabel(v.type), v.fuel, v.transmission, v.color, `${v.mileage.toLocaleString()} km`].filter(Boolean).join(', ')}</span></span>
              <RowMenu label={`Actions for ${v.plate_no}`}>
                <button role="menuitem" onClick={() => setPopup({ kind: 'vehicle', customer: c, vehicle: v })}><i className="fa-solid fa-pen" /> Edit vehicle</button>
                <button role="menuitem" className="danger" onClick={() => removeVehicle(c, v)}><i className="fa-solid fa-trash" /> Remove vehicle</button>
              </RowMenu>
            </li>)}
          </ul>}
        </article>
      ))}
    </div>
    {list && visible.length === 200 && <p className="muted small center">Showing the first 200. Search to narrow it down.</p>}
  </>;
}

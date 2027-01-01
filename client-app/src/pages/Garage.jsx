import { useEffect, useState } from 'react';
import { api, downloadInvoice } from '../api';
import { money, fmtDate } from '../lib';
import { MakeLogo, useLink } from '../components';
import { Empty, FormSheet, Loading, Menu, PageHead, Plate, ask, toast } from '../../../ui/ui.jsx';
import { Swatch, VehicleFields, normalizePlate, typeLabel, updateVehicle, vehicleForm, vehicleMissing } from '../../../ui/vehicle-form.jsx';

export function Garage() {
  const [vehicles, setVehicles] = useState(null);
  const [visits, setVisits] = useState(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState(null); // {} = a new vehicle, { vehicle } = editing
  const load = () => Promise.all([api('/me/vehicles').then(setVehicles), api('/me/bookings').then(rows =>
    setVisits(rows.filter(b => b.status === 'Completed').sort((a, b) => b.booking_date.localeCompare(a.booking_date))))])
    .then(() => setFailed(false), () => setFailed(true));
  useEffect(() => { load(); }, []);

  async function remove(v) {
    if (!await ask({ title: `Remove ${v.plate_no}?`, message: 'It leaves your garage. Past visits and invoices stay in My bookings.', confirm: 'Remove', danger: true })) return;
    try { toast((await api(`/me/vehicles/${v.id}`, { method: 'DELETE' })).message); load(); } catch (e) { toast(e.message, true); }
  }

  return (
    <main className="page narrow">
      {form && <VehicleSheet vehicle={form.vehicle} saved={msg => { toast(msg); load(); }} onClose={() => setForm(null)} />}
      <PageHead title="My garage">{vehicles?.length > 0 && <button type="button" className="btn primary" onClick={() => setForm({})}>Add a vehicle</button>}</PageHead>
      {failed && <p className="alert" role="alert">We couldn’t load everything. <button type="button" className="link" onClick={load}>Try again</button></p>}
      {!vehicles && !failed && <Loading />}
      {vehicles?.length === 0 && <Empty title="No vehicles yet">
        <p className="muted">Save a vehicle once and you won’t have to type it in for each booking.</p>
        <button type="button" className="btn primary" onClick={() => setForm({})}>Add a vehicle</button>
      </Empty>}
      {vehicles?.map(v => <Car key={v.id} v={v} visits={visits?.filter(b => b.vehicle_id === v.id)} edit={() => setForm({ vehicle: v })} remove={() => remove(v)} />)}
    </main>
  );
}

function Car({ v, visits, edit, remove }) {
  const link = useLink();
  const invoice = id => downloadInvoice(id).catch(e => toast(e.message, true));
  const facts = [['Mileage', `${v.mileage.toLocaleString()} km`], ['Type', typeLabel(v.type)], ['Fuel', v.fuel], ['Transmission', v.transmission], ['Colour', v.color && <><Swatch color={v.color} /> {v.color}</>]];
  return (
    <article className="panel car">
      <div className="car-head">
        <Plate big no={v.plate_no} />
        <MakeLogo make={v.make} />
        <h2 className="grow">{v.make} {v.model} {v.year}</h2>
        <Menu label={`Actions for ${v.plate_no}`}>
          <button type="button" role="menuitem" onClick={edit}>Edit details</button>
          <button type="button" role="menuitem" className="danger" onClick={remove}>Remove</button>
        </Menu>
      </div>
      <dl className="facts">{facts.filter(f => f[1]).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {v.vin && <p className="muted small">VIN {v.vin}</p>}
      {v.notes && <p className="pre">{v.notes}</p>}
      <a className="btn" {...link('/services', { vehicle: v })}>Book a service</a>
      {visits?.length > 0 && <details className="records">
        <summary>Past visits <span className="muted small">{visits.length}, last on {fmtDate(visits[0].booking_date)}</span></summary>
        <ul className="log">{visits.map(job => <li key={job.id} className="record">
          <span>
            {[...job.items.map(i => i.service_name), ...job.parts.map(p => `${p.quantity} × ${p.name}`)].join(', ')}
            <small>{fmtDate(job.booking_date)}{job.vehicle_mileage != null && `, ${job.vehicle_mileage.toLocaleString()} km`}, {money(job.price)}</small>
          </span>
          <button type="button" className="btn small" onClick={() => invoice(job.id)}>Invoice</button>
        </li>)}</ul>
      </details>}
    </article>
  );
}

function VehicleSheet({ vehicle, saved, onClose }) {
  const [v, setV] = useState(() => vehicleForm(vehicle));
  async function save() {
    const problem = vehicleMissing(v);
    if (problem) throw new Error(problem);
    const body = { ...v, plate_no: normalizePlate(v.plate_no) };
    await api(vehicle ? `/me/vehicles/${vehicle.id}` : '/me/vehicles', { method: vehicle ? 'PUT' : 'POST', body });
    saved(vehicle ? `${body.plate_no} updated.` : `${body.plate_no} added to your garage.`);
  }
  return <FormSheet size="wide" title={vehicle ? `Edit ${vehicle.plate_no}` : 'Add a vehicle'} submit={vehicle ? 'Save changes' : 'Add vehicle'} noValidate onSubmit={save} onClose={onClose}>
    <VehicleFields v={v} set={(key, value) => setV(f => updateVehicle(f, key, value))} makeIcon={make => <MakeLogo make={make} />} />
  </FormSheet>;
}

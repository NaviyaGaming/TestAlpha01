import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { fmtDate } from '../lib';
import { Empty, Field, FormSheet, Loading, Menu, PageHead, Plate, SearchBox, ask, toast } from '../../../ui/ui.jsx';
import { VehicleFields, normalizePlate, typeLabel, updateVehicle, vehicleForm, vehicleMissing } from '../../../ui/vehicle-form.jsx';

// Walk-ins who gave no email get a placeholder address on this domain (see server); never show it.
const realEmail = e => (e?.endsWith('@walk-in.invalid') ? '' : e);

function CustomerForm({ saved, onClose }) {
  return <FormSheet title="New customer" sub="For walk-ins. Their vehicle comes next." submit="Save and add vehicle" onClose={onClose}
    onSubmit={async values => saved(await api('/admin/customers', { method: 'POST', body: values }))}>
    <Field label="Full name"><input name="name" required maxLength={100} /></Field>
    <div className="two">
      <Field label="Phone"><input name="phone" type="tel" required maxLength={30} /></Field>
      <Field label="Email" optional><input name="email" type="email" maxLength={254} /></Field>
    </div>
    <Field label="Address" optional><input name="address" maxLength={200} /></Field>
    <p className="muted small">With an email they can use “Forgot password” on the customer site to sign in and see their vehicles.</p>
  </FormSheet>;
}

function VehicleForm({ customer, vehicle, saved, onClose }) {
  const [v, setV] = useState(() => vehicleForm(vehicle));
  const set = (key, value) => setV(f => updateVehicle(f, key, value));

  async function save() {
    const problem = vehicleMissing(v);
    if (problem) throw new Error(problem);
    const body = { ...v, plate_no: normalizePlate(v.plate_no) };
    const row = await api(vehicle ? `/admin/vehicles/${vehicle.id}` : `/admin/customers/${customer.id}/vehicles`, { method: vehicle ? 'PUT' : 'POST', body });
    saved(vehicle ? `${row.plate_no} updated.` : `${row.plate_no} added for ${customer.name || realEmail(customer.email)}.`);
  }

  return <FormSheet size="wide" title={vehicle ? `Edit ${vehicle.plate_no}` : 'Add vehicle'} sub={customer.name || realEmail(customer.email)}
    submit={vehicle ? 'Save changes' : 'Add vehicle'} noValidate onSubmit={save} onClose={onClose}>
    <VehicleFields v={v} set={set} />
  </FormSheet>;
}

export function Customers() {
  const [list, setList] = useState(null);
  const [search, setSearch] = useState('');
  const [popup, setPopup] = useState(null); // { kind: 'customer' } | { kind: 'vehicle', customer, vehicle? }
  const added = useRef(null); // the walk-in just saved, whose vehicle comes next
  const load = () => api('/admin/customers').then(setList).catch(e => toast(e.message, true));
  useEffect(() => { load(); }, []);

  const q = search.trim().toLowerCase();
  const visible = (list || []).filter(c => !q || [c.name, realEmail(c.email), c.phone, ...c.vehicles.flatMap(v => [v.plate_no, v.make, v.model])]
    .some(x => x?.toLowerCase().includes(q))).slice(0, 200);

  async function removeVehicle(c, v) {
    if (!await ask({ title: `Remove ${v.plate_no}?`, message: `It is taken off ${c.name || 'this customer'}’s vehicles. Past jobs keep their details.`, confirm: 'Remove', danger: true })) return;
    try { toast((await api(`/admin/vehicles/${v.id}`, { method: 'DELETE' })).message); load(); } catch (e) { toast(e.message, true); }
  }

  return <>
    {popup?.kind === 'customer' && <CustomerForm saved={c => { added.current = c; setList(l => [c, ...(l || [])]); }}
      onClose={() => { setPopup(added.current && { kind: 'vehicle', customer: added.current }); added.current = null; }} />}
    {popup?.kind === 'vehicle' && <VehicleForm customer={popup.customer} vehicle={popup.vehicle} saved={msg => { toast(msg); load(); }} onClose={() => { setPopup(null); load(); }} />}
    <PageHead title="Customers">
      <SearchBox placeholder="Name, phone, email or plate" value={search} onChange={setSearch} />
      <button className="btn primary" onClick={() => setPopup({ kind: 'customer' })}>New customer</button>
    </PageHead>
    {!list && <Loading />}
    {list && !visible.length && <Empty title={q ? 'No customer matches that' : 'No customers yet'}>
      <p className="muted">{q ? 'Check the spelling, or add them as a new customer.' : 'They appear here when they sign up, or when you add a walk-in.'}</p></Empty>}
    {visible.length > 0 && <ul className="people">
      {visible.map(c => <li key={c.id}>
        <div className="person">
          <strong>{c.name || realEmail(c.email) || 'No name'}</strong>
          {[c.phone && <a key="p" href={'tel:' + c.phone}>{c.phone}</a>, realEmail(c.email) && <span key="e">{realEmail(c.email)}</span>]}
          <span>Since {fmtDate(c.created_at)}</span>
        </div>
        <ul className="garage">
          {c.vehicles.map(v => <li key={v.id}>
            <Plate no={v.plate_no} />
            <span className="grow">{v.year} {v.make} {v.model}<small>{[typeLabel(v.type), v.fuel, v.transmission, v.color, `${v.mileage.toLocaleString()} km`].filter(Boolean).join(', ')}</small></span>
            <Menu label={`Actions for ${v.plate_no}`}>
              <button role="menuitem" onClick={() => setPopup({ kind: 'vehicle', customer: c, vehicle: v })}>Edit vehicle</button>
              <button role="menuitem" className="danger" onClick={() => removeVehicle(c, v)}>Remove vehicle</button>
            </Menu>
          </li>)}
          <li><button className="link" onClick={() => setPopup({ kind: 'vehicle', customer: c })}>Add a vehicle</button></li>
        </ul>
      </li>)}
    </ul>}
    {list && visible.length === 200 && <p className="muted small">Showing the first 200. Search to narrow it down.</p>}
  </>;
}

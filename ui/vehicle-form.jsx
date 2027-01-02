// The vehicle form, shared by the customer site (My garage and booking) and the admin app (Customers).
// On its own because it brings the whole list of makes and models with it.
import { Field, Select } from './ui.jsx';
import { vehicleTypes, makesFor, modelsFor, fuels, fuelsFor, vehicleProblem, normalizePlate, yearsFor } from './vehicles.js';

export { vehicleTypes, normalizePlate };
export const typeLabel = t => (t === 'suv' ? 'SUV' : t[0].toUpperCase() + t.slice(1));
export const COLORS = {
  White: '#FFFFFF', 'Pearl White': '#F5F1E4', Black: '#15171A', Silver: '#C3C9D0', Gray: '#727983', Blue: '#2462CD', Red: '#DC3338', Green: '#228659',
  Brown: '#865535', Beige: '#DBC6A4', Gold: '#D9AC38', Orange: '#FA8325', Yellow: '#FFDF32', Purple: '#8238C9', Maroon: '#800029',
};
export const Swatch = ({ color }) => COLORS[color] ? <i className="swatch" style={{ background: COLORS[color] }} /> : null;

const BLANK = { type: '', make: '', model: '', year: '', plate_no: '', vin: '', color: '', fuel: '', transmission: '', mileage: '', notes: '' };
export const vehicleForm = car => (car ? { ...BLANK, ...car, year: String(car.year ?? ''), mileage: String(car.mileage ?? '') } : BLANK);

// Changing type/make/model clears what depends on it and picks the fuel when the model only has one.
const RESET = { type: ['make', 'model', 'year'], make: ['model', 'year'], model: ['year'] };
export function updateVehicle(prev, key, value) {
  const next = { ...prev, [key]: value, ...Object.fromEntries((RESET[key] || []).map(k => [k, ''])) };
  const allowed = RESET[key] && fuelsFor(next.make, next.model);
  if (allowed && !allowed.includes(next.fuel)) next.fuel = allowed.length === 1 ? allowed[0] : '';
  return next;
}

// Why the form can't be saved yet, or ''.
export const vehicleMissing = v => !vehicleTypes.includes(v.type) ? 'Pick the vehicle type.'
  : !v.make.trim() || !v.model.trim() || !v.year ? 'Pick the make, model and year.'
  : !v.fuel ? 'Pick the fuel type.'
  : !normalizePlate(v.plate_no) ? 'Enter a Sri Lankan number plate such as CAB-1234, WP CAB-1234 or 15-1234.'
  : vehicleProblem(v);

// set(key, value) changes one answer. makeIcon(make) draws a brand in the list. short: only what a booking needs.
export function VehicleFields({ v, set, makeIcon, short }) {
  const text = key => ({ value: v[key] ?? '', onChange: e => set(key, e.target.value) });
  return <>
    <div className="three">
      {!short && <Field label="Type"><Select placeholder="Select type" value={v.type} onChange={t => set('type', t)}
        options={vehicleTypes.map(t => ({ value: t, label: typeLabel(t) }))} /></Field>}
      <Field label="Make"><Select allowCustom maxLength={60} disabled={!v.type} value={v.make} placeholder={v.type ? 'Search or enter' : 'Pick a type first'}
        options={makesFor(v.type).map(m => ({ value: m, label: m, icon: makeIcon?.(m) }))} onChange={m => set('make', m)} /></Field>
      <Field label="Model"><Select allowCustom maxLength={60} disabled={!v.make.trim()} value={v.model} placeholder={v.make.trim() ? 'Search or enter' : 'Pick a make first'}
        options={modelsFor(v.type, v.make)} onChange={m => set('model', m)} /></Field>
      <Field label="Year"><Select searchable disabled={!v.model.trim()} value={v.year} placeholder={v.model.trim() ? 'Select year' : 'Pick a model first'}
        options={yearsFor(v.make, v.model)} onChange={y => set('year', y)} /></Field>
      <Field label="Fuel"><Select placeholder="Select fuel" value={v.fuel || ''} onChange={f => set('fuel', f)}
        options={fuelsFor(v.make, v.model) || [...new Set([...fuels, v.fuel].filter(Boolean))]} /></Field>
      {!short && <Field label="Transmission"><Select placeholder="Select" value={v.transmission || ''} onChange={t => set('transmission', t)} options={['Automatic', 'Manual']} /></Field>}
      <Field label="Number plate"><input maxLength={20} placeholder="CAB-1234" {...text('plate_no')} onChange={e => set('plate_no', e.target.value.toUpperCase())} /></Field>
      {!short && <Field label="Mileage (km)"><input type="number" min={0} {...text('mileage')} /></Field>}
      <Field label="Colour" optional><Select allowCustom maxLength={30} placeholder="Select or enter" value={v.color ?? ''} onChange={c => set('color', c)}
        options={Object.keys(COLORS).map(c => ({ value: c, label: c, icon: <Swatch color={c} /> }))} /></Field>
    </div>
    {!short && <>
      <Field label="Chassis / VIN" optional><input maxLength={30} {...text('vin')} /></Field>
      <Field label="Notes for the workshop" optional><textarea rows={2} maxLength={2000} placeholder="Known problems, parts fitted, work done elsewhere" {...text('notes')} /></Field>
    </>}
  </>;
}

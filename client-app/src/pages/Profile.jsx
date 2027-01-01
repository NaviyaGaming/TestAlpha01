import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { fmtDate } from '../lib';
import { useLink, usualVehicleKey } from '../components';
import { Field, PageHead, Select, toast } from '../../../ui/ui.jsx';

export function Profile() {
  const { profile, updateProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
    if (!f.name) return setError('Enter your full name.');
    if (f.phone && (!/^\+?[\d ().-]+$/.test(f.phone) || !/^\d{7,15}$/.test(f.phone.replace(/\D/g, '')))) return setError('Enter a phone number with 7 to 15 digits, or leave it empty.');
    setBusy(true); setError('');
    try { await updateProfile(f); toast('Profile saved.'); } catch (err) { setError(err.message); }
    setBusy(false);
  }

  return (
    <main className="page narrow">
      <PageHead title="My profile" sub={profile.created_at && `Customer since ${fmtDate(profile.created_at)}`} />
      <form className="panel" onSubmit={save}>
        <div className="two">
          <Field label="Full name"><input name="name" autoComplete="name" required maxLength={100} defaultValue={profile.name || ''} /></Field>
          <Field label="Phone" optional><input name="phone" type="tel" autoComplete="tel" maxLength={30} defaultValue={profile.phone || ''} /></Field>
        </div>
        <Field label="Address" optional><textarea name="address" autoComplete="street-address" rows={2} maxLength={200} defaultValue={profile.address || ''} /></Field>
        <p className="muted small">You sign in with {profile.email}. To change it, chat with us.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
      <UsualVehicle userId={profile.id} />
    </main>
  );
}

function UsualVehicle({ userId }) {
  const link = useLink();
  const key = usualVehicleKey(userId);
  const [vehicles, setVehicles] = useState(null);
  const [id, setId] = useState(() => localStorage.getItem(key) || '');
  useEffect(() => { api('/me/vehicles').then(setVehicles).catch(e => toast(e.message, true)); }, []);
  if (!vehicles) return null;
  const options = [{ value: '', label: 'Ask every time' }, ...vehicles.map(v => ({ value: String(v.id), label: `${v.plate_no}, ${v.make} ${v.model}` }))];
  return (
    <section className="panel">
      <h2>Vehicle for new bookings</h2>
      <p className="muted">We start with this one, and you can still change it. Saved on this device only.</p>
      {vehicles.length ? <div className="usual"><Select aria-label="Vehicle for new bookings" value={options.some(o => o.value === id) ? id : ''} options={options}
        onChange={v => { localStorage.setItem(key, v); setId(v); toast('Saved on this device.'); }} /></div>
        : <a className="btn" {...link('/garage')}>Add a vehicle</a>}
    </section>
  );
}

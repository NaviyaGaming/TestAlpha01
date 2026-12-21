import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { api } from '../api';
import { initials, money } from '../lib';
import { Select } from '../select';
import { preferredVehicleKey } from '../preferences';

function PersonalInfo() {
  const { profile, updateProfile } = useAuth();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function edit() {
    setSaved(false);
    setDraft({ name: profile.name || '', phone: profile.phone || '', address: profile.address || '' });
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const name = draft.name.trim(), phone = draft.phone.trim();
    if (!name) return setError('Enter your full name.');
    if (phone && (!/^\+?[\d ().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, '')))) {
      return setError('Enter a phone number with 7–15 digits, or leave it blank.');
    }
    setSaving(true);
    setError('');
    try {
      await updateProfile({ name, phone, address: draft.address.trim() });
      setDraft(null);
      setSaved(true);
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  const change = e => setDraft({ ...draft, [e.target.name]: e.target.value });
  return <section className="card">
    <div className="row between">
      <h2>Personal information</h2>
      {!draft && <button type="button" className="btn btn-outline" onClick={edit}>Edit profile</button>}
    </div>
    {draft ? <form onSubmit={submit}>
      <fieldset disabled={saving} className="profile-fields">
        <label>Full name<input name="name" autoComplete="name" required maxLength={100} value={draft.name} onChange={change} /></label>
        <label>Phone number<input name="phone" type="tel" autoComplete="tel" placeholder="+94 77 123 4567" maxLength={30} value={draft.phone} onChange={change} /></label>
        <label>Sign-in email<input value={profile.email} readOnly /></label>
        <label>Address<textarea name="address" autoComplete="street-address" rows={3} maxLength={200} value={draft.address} onChange={change} /></label>
      </fieldset>
      {error && <p role="alert" className="alert">{error}</p>}
      <div className="row">
        <button disabled={saving} className="btn">{saving ? 'Saving…' : 'Save changes'}</button>
        <button disabled={saving} type="button" className="btn btn-outline" onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
      </div>
    </form> : <dl className="profile-fields">
      <div><dt>Full name</dt><dd>{profile.name || 'Not provided'}</dd></div>
      <div><dt>Phone number</dt><dd>{profile.phone || 'Not provided'}</dd></div>
      <div><dt>Sign-in email</dt><dd>{profile.email}</dd></div>
      <div><dt>Address</dt><dd>{profile.address || 'Not provided'}</dd></div>
    </dl>}
    {saved && <p role="status" className="profile-saved">Profile updated.</p>}
  </section>;
}

function Preferences({ vehicles }) {
  const { profile } = useAuth();
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'light');
  const key = preferredVehicleKey(profile.id);
  const [vehicleId, setVehicleId] = useState(() => localStorage.getItem(key) || '');
  const [notice, setNotice] = useState('');
  function store(key, value) {
    try {
      localStorage.setItem(key, value);
      setNotice('Preferences saved in this browser.');
      return true;
    } catch {
      setNotice('Browser storage unavailable. Preferences could not be saved.');
      return false;
    }
  }
  const options = (vehicles || []).map(v => ({ value: String(v.id), label: v.make + ' ' + v.model + ' · ' + v.plate_no }));
  return <section className="card preferences">
    <h2>Settings</h2>
    <p className="muted">These preferences apply in this browser.</p>
    <div className="preference-row">
      <strong>Appearance</strong>
      <div className="theme-options" role="group" aria-label="Appearance">
        {['light','dark'].map(value => <button key={value} aria-pressed={theme === value} onClick={() => {
          if (store('theme', value)) { document.documentElement.dataset.theme = value; setTheme(value); }
        }}><span aria-hidden="true">{value === 'light' ? '☀' : '☾'}</span>{value === 'light' ? 'Light' : 'Dark'}</button>)}
      </div>
    </div>
    <div className="preference-row">
      <div><strong>Default vehicle</strong><p className="muted small">Prefill new bookings.</p></div>
      {vehicles === undefined ? <span>Loading…</span> : vehicles === null ? <span>Garage unavailable</span> :
        !vehicles.length ? <Link to="/garage">Add a vehicle →</Link> :
        <Select aria-label="Default vehicle" value={options.some(o => o.value === vehicleId) ? vehicleId : ''}
          options={[{ value: '', label: 'Ask every time' }, ...options]}
          onChange={value => { if (store(key, value)) setVehicleId(value); }} />}
    </div>
    {notice && <p className="muted small" role="status">{notice}</p>}
  </section>;
}

export default function ProfileContent() {
  const { profile } = useAuth();
  const [bookings, setBookings] = useState();
  const [vehicles, setVehicles] = useState();
  useEffect(() => {
    api('/me/bookings').then(setBookings).catch(() => setBookings(null));
    api('/me/vehicles').then(setVehicles).catch(() => setVehicles(null));
  }, []);
  const paid = bookings?.reduce((sum, b) => sum + (b.paid_at ? Math.round(b.price * 100) : 0), 0);
  return <>
    <div className="profile-layout">
      <aside className="card profile-summary">
        <div className="avatar avatar-lg">{initials(profile.name || profile.email)}</div>
        <h2>{profile.name || 'TorquePoint customer'}</h2>
        <p className="muted">{profile.email}</p>
        {profile.created_at && <span className="badge badge-info">Member since {new Date(profile.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>}
        <dl>
          <div><dt><Link to="/garage">My Garage →</Link></dt><dd>{vehicles?.length ?? '—'}</dd></div>
          <div><dt><Link to="/history">Total bookings →</Link></dt><dd>{bookings?.length ?? '—'}</dd></div>
          <div><dt>Total spent</dt><dd>{paid == null ? '—' : money(paid / 100)}</dd></div>
        </dl>
        {bookings === null && <p className="muted small">Booking totals unavailable.</p>}
      </aside>
      <div><PersonalInfo /><Preferences vehicles={vehicles} /></div>
    </div>
  </>;
}

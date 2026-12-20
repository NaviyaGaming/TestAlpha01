import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Brand, usePoll } from '../components';
import { Select } from '../select';
import { fmtDate } from '../lib';

const OPTIONS = { 'Awaiting Parts': 'Mark as Awaiting Parts', 'In Progress': 'Start Working (In Progress)', 'Ready for Pickup': 'Mark as Ready for Pickup' };

export function Mechanic() {
  const { profile, logout } = useAuth();
  const [jobs, setJobs] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => api('/mechanic/jobs').then(setJobs).catch(e => setMsg(e.message));
  usePoll(load, 30000);

  async function update(id, status) {
    if (!status) return;
    try { setMsg((await api(`/bookings/${id}/status`, { method: 'PATCH', body: { status } })).message); } catch (e) { setMsg(e.message); }
    load();
  }

  return <>
    <header className="top-header">
      <Brand to="/jobs" suffix="Mechanic" />
      <nav className="nav">
        <span className="badge badge-info"><i className="fa-solid fa-wrench" /> {profile.name || profile.email}</span>
        <button className="btn-sm danger icon-only" onClick={logout} title="Log out" aria-label="Log out"><i className="fa-solid fa-right-from-bracket" /></button>
      </nav>
    </header>
    <main className="container narrow">
      <div className="page-head"><div><h1>My Assigned Jobs</h1><p className="muted">Vehicles currently assigned to you. Update the status as you work.</p></div></div>
      {msg && <p className="toast" onClick={() => setMsg('')}>{msg}</p>}
      {!profile.mechanic_id && <p className="alert">Your account is not linked to a mechanic profile yet. Ask an admin.</p>}
      {jobs?.length === 0 && (
        <div className="card empty-state"><i className="fa-solid fa-mug-hot" /><h3>No Active Jobs</h3><p className="muted">Enjoy a cup of coffee!</p></div>
      )}
      {jobs?.map(job => (
        <div key={job.id} className="card job-card">
          <div>
            <h3>{job.vehicle_details} <span className="mono muted small">#INV-{job.id}</span></h3>
            <p><strong>Service:</strong> {job.service_name} · <strong>Mileage:</strong> {job.vehicle_mileage} km</p>
            {job.parts.length > 0 && <p><strong>Parts:</strong> {job.parts.map(p => p.quantity + ' × ' + p.name).join(', ')}</p>}
            {job.vehicles && <p className="muted small"><i className="fa-solid fa-id-card" /> {[job.vehicles.plate_no, job.vehicles.vin && 'VIN ' + job.vehicles.vin, job.vehicles.fuel, job.vehicles.transmission, job.vehicles.color].filter(Boolean).join(' · ')}</p>}
            {job.vehicles?.notes && <p className="small" style={{ whiteSpace: 'pre-wrap' }}><i className="fa-solid fa-note-sticky" /> {job.vehicles.notes}</p>}
            <p><strong>Appointment:</strong> {fmtDate(job.booking_date)}, {job.booking_time}</p>
            <p><strong>Current Status:</strong> {job.status}</p>
          </div>
          <Select value="" placeholder="Update status" aria-label={`Update status of job ${job.id}`} onChange={s => update(job.id, s)}
            options={Object.entries(OPTIONS).filter(([s]) => s !== job.status).map(([value, label]) => ({ value, label }))} />
        </div>
      ))}
    </main>
  </>;
}

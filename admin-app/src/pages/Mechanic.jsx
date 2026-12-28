import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Brand, usePoll } from '../components';
import { Select } from '../select';
import { fmtDate } from '../lib';
import { useMsg } from '../dialog';
import { RowMenu } from '../rowmenu';
import { StatusBadge } from './JobSheet';

const OPTIONS = { 'In Progress': 'Start work (In progress)', 'Awaiting Parts': 'Waiting for parts', 'Ready for Pickup': 'Ready for pickup' };

export function Mechanic() {
  const { profile, logout } = useAuth();
  const [jobs, setJobs] = useState(null);
  const [toast, setMsg] = useMsg();
  const load = () => api('/mechanic/jobs').then(setJobs).catch(e => setMsg(e.message));
  usePoll(load, 30000);

  async function update(id, status) {
    if (!status) return;
    try { setMsg((await api(`/bookings/${id}/status`, { method: 'PATCH', body: { status } })).message); } catch (e) { setMsg(e.message); }
    load();
  }

  return <div className="app">
    <header className="topbar">
      <Brand to="/jobs" suffix="Mechanic" />
      <div className="topbar-end">
        <RowMenu label="Account" trigger={<span className="avatar">{(profile.name || profile.email)[0].toUpperCase()}</span>}>
          <div className="menu-head"><strong>{profile.name || profile.email}</strong>{profile.name && <span>{profile.email}</span>}</div>
          <button role="menuitem" onClick={logout}><i className="fa-solid fa-arrow-right-from-bracket" /> Log out</button>
        </RowMenu>
      </div>
    </header>
    <main className="page narrow">
      <div className="page-head"><div><h1>My jobs</h1><p className="muted">Vehicles assigned to you. Update the status as you work.</p></div></div>
      {toast}
      {!profile.mechanic_id && <p className="alert">Your login is not linked to a mechanic yet. Ask an admin to link it on the Staff page.</p>}
      {jobs?.length === 0 && <div className="card empty-state"><h3>No jobs right now</h3><p className="muted">New jobs show up here as soon as they are assigned to you.</p></div>}
      {jobs?.map(job => (
        <article key={job.id} className="card job-card" data-status={job.status}>
          <div className="job-card-main">
            <div className="row"><span className="num muted small">#INV-{job.id}</span><StatusBadge status={job.status} /></div>
            <h3>{job.vehicle_details}</h3>
            <dl className="facts">
              <dt>Service</dt><dd>{job.service_name}</dd>
              <dt>Mileage</dt><dd>{job.vehicle_mileage} km</dd>
              <dt>Appointment</dt><dd>{fmtDate(job.booking_date)}, {job.booking_time}</dd>
              {job.parts.length > 0 && <><dt>Parts</dt><dd>{job.parts.map(p => p.quantity + ' × ' + p.name).join(', ')}</dd></>}
              {job.vehicles && <><dt>Vehicle</dt><dd>{[job.vehicles.plate_no, job.vehicles.vin && 'VIN ' + job.vehicles.vin, job.vehicles.fuel, job.vehicles.transmission, job.vehicles.color].filter(Boolean).join(', ')}</dd></>}
              {job.vehicles?.notes && <><dt>Notes</dt><dd className="pre">{job.vehicles.notes}</dd></>}
            </dl>
          </div>
          <Select value="" placeholder="Update status" aria-label={`Update status of job ${job.id}`} onChange={s => update(job.id, s)}
            options={Object.entries(OPTIONS).filter(([s]) => s !== job.status).map(([value, label]) => ({ value, label }))} />
        </article>
      ))}
    </main>
  </div>;
}

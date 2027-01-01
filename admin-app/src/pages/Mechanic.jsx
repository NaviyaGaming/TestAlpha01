import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { fmtDate } from '../lib';
import { Empty, Loading, PageHead, Plate, Select, TopBar, toast, usePoll } from '../../../ui/ui.jsx';
import { StatusBadge, vehicleName } from '../../../ui/booking.jsx';

const OPTIONS = { 'In Progress': 'Start work', 'Awaiting Parts': 'Waiting for parts', 'Ready for Pickup': 'Ready for pickup' };

export function Mechanic() {
  const { profile, logout } = useAuth();
  const [jobs, setJobs] = useState(null);
  const load = () => api('/mechanic/jobs').then(setJobs).catch(e => toast(e.message, true));
  usePoll(load, 30000);

  async function update(id, status) {
    try { toast((await api(`/bookings/${id}/status`, { method: 'PATCH', body: { status } })).message); } catch (e) { toast(e.message, true); }
    load();
  }

  return <>
    <TopBar user={profile} role="Mechanic" link={() => ({ href: '/jobs' })} onSignOut={logout} />
    <main className="page narrow">
      <PageHead title="Your jobs" />
      {!profile.mechanic_id && <p className="alert">Your login is not linked to a mechanic yet. Ask an admin to link it on the Staff page.</p>}
      {!jobs && <Loading />}
      {jobs?.length === 0 && <Empty title="No jobs right now"><p className="muted">New jobs show up here as soon as they are assigned to you.</p></Empty>}
      {jobs?.map(job => {
        const v = job.vehicles;
        const rows = [['Work', job.items.map(i => i.service_name).join(', ')], ['Appointment', `${fmtDate(job.booking_date)}, ${job.booking_time}`], ['Mileage', job.vehicle_mileage != null && `${job.vehicle_mileage.toLocaleString()} km`],
          ['Parts', job.parts.map(p => p.quantity + ' × ' + p.name).join(', ')], ['Vehicle', [v?.fuel, v?.transmission, v?.color].filter(Boolean).join(', ')], ['VIN', v?.vin], ['Notes', v?.notes]];
        return <article key={job.id} className="panel">
          <div className="row"><Plate big no={v?.plate_no} /><StatusBadge status={job.status} /><span className="muted small">Job {job.id}</span></div>
          <h2>{vehicleName(job)}</h2>
          <dl className="list">{rows.filter(r => r[1]).map(([name, value]) => <div key={name}><dt>{name}</dt><dd className="pre">{value}</dd></div>)}</dl>
          <Select value="" placeholder="Update status" aria-label={`Update status of job ${job.id}`} onChange={s => update(job.id, s)}
            options={Object.entries(OPTIONS).filter(([s]) => s !== job.status).map(([value, label]) => ({ value, label }))} />
        </article>;
      })}
    </main>
  </>;
}

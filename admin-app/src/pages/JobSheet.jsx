import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { money, fmtDate, fmtTime } from '../lib';
import { Chips, Field, Loading, Plate, Sheet, Tabs } from '../../../ui/ui.jsx';
import { InvoiceLines, PaidBadge, StatusBadge, vehicleName } from '../../../ui/booking.jsx';
import { JobParts } from './JobParts';

const QUICK = [
  { label: 'Work started', value: 'We have started work on your vehicle. We will keep you posted.' },
  { label: 'Extra issue found', value: 'During inspection we found an additional issue. Please call us so we can discuss it before continuing.' },
  { label: 'Waiting on parts', value: 'We are waiting for a part to arrive. We will update you as soon as work resumes.' },
  { label: 'Ready soon', value: 'Your vehicle will be ready later today. We will let you know when you can collect it.' },
];

// Opened from a job's row: details, spare parts and updates sent to the customer.
export function JobSheet({ job: initial, tab: firstTab = 'overview', close }) {
  const isAdmin = useAuth().profile.role === 'admin';
  const [job, setJob] = useState(initial);
  const [tab, setTab] = useState(firstTab);

  return <Sheet size="wide" title={vehicleName(job)} onClose={close}
    sub={<span className="row">Job {job.id}, {job.profiles?.name || job.profiles?.email}<StatusBadge status={job.status} noShow={job.noShow} /><PaidBadge job={job} /></span>}>
    <Tabs label="Job" value={tab} onChange={setTab} options={[['overview', 'Details'], ['parts', `Parts (${job.parts.length})`], ['updates', 'Customer updates']]}>
      {tab === 'overview' && <Overview job={job} />}
      {tab === 'parts' && (isAdmin ? <JobParts job={job} onChange={bill => setJob(j => ({ ...j, ...bill }))} /> : <>
        <p className="muted">Only admins can add or return parts.</p>
        <InvoiceLines job={job} />
      </>)}
      {tab === 'updates' && <JobUpdates job={job} />}
    </Tabs>
  </Sheet>;
}

function Overview({ job }) {
  const v = job.vehicles, c = job.profiles;
  const rows = [
    ['Customer', c?.name], ['Phone', c?.phone && <a href={'tel:' + c.phone}>{c.phone}</a>], ['Email', c?.email],
    ['Appointment', `${fmtDate(job.booking_date)}, ${job.booking_time}`],
    ['Mechanics', job.team.join(', ') || 'Nobody yet'],
    ['Number plate', v?.plate_no && <Plate no={v.plate_no} />], ['Mileage', job.vehicle_mileage != null && `${job.vehicle_mileage.toLocaleString()} km`],
    ['Vehicle', [v?.fuel, v?.transmission, v?.color].filter(Boolean).join(', ') || (!v && job.vehicle_details)], ['VIN', v?.vin], ['Notes', v?.notes],
  ];
  return <div className="sheet-cols">
    <dl className="list">{rows.filter(r => r[1]).map(([name, value]) => <div key={name}><dt>{name}</dt><dd className="pre">{value}</dd></div>)}</dl>
    <section><h3>Invoice</h3><InvoiceLines job={job} /></section>
  </div>;
}

function JobUpdates({ job }) {
  const [list, setList] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => { api(`/admin/bookings/${job.id}/updates`).then(setList).catch(e => setError(e.message)); }, [job.id]);

  async function send(e) {
    e.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const row = await api(`/admin/bookings/${job.id}/updates`, { method: 'POST', body: { message: text } });
      setList(l => [row, ...(l || [])]);
      setText('');
      setNotice(row.emailStatus === 'accepted' ? 'Saved and emailed.' : 'Saved in Service History. The email was not sent.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="stack">
    {job.status !== 'Cancelled' && <form className="stack" onSubmit={send}>
      <Chips small label="Ready-made messages" options={QUICK} value={text} onChange={v => setText(v || '')} />
      <Field label="Message to the customer" hint="They see it in Service History, and by email if we have their address.">
        <textarea rows={3} maxLength={1000} required value={text} onChange={e => setText(e.target.value)} />
      </Field>
      <div><button className="btn primary" disabled={busy || !text.trim()}>{busy ? 'Sending…' : 'Send update'}</button></div>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="note">{notice}</p>}
    {!list ? !error && <Loading /> : !list.length ? <p className="muted">No updates sent yet.</p> :
      <ol className="log">{list.map(u => <li key={u.id}><span className="pre">{u.message}</span><small>{u.author}, {fmtTime(u.created_at)}</small></li>)}</ol>}
  </div>;
}

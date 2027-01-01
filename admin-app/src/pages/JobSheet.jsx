import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { money, fmtDate } from '../lib';
import { JobParts } from './JobParts';

export const vehicleName = b => b.vehicle_details.split(' · ')[0];

// Colour comes from [data-status] in styles.css.
export const StatusBadge = ({ status, noShow }) => <span className="badge status-badge" data-status={status}>{noShow ? 'No-show' : status}</span>;
export const PaidBadge = ({ job }) => job.paid_at ? <span className="badge badge-success">Paid</span>
  : job.status === 'Cancelled' ? null : <span className="badge badge-warning">Unpaid</span>;

const QUICK = [
  ['Work started', 'We have started work on your vehicle. We will keep you posted.'],
  ['Extra issue found', 'During inspection we found an additional issue. Please call us so we can discuss it before continuing.'],
  ['Waiting on parts', 'We are waiting for a part to arrive. We will update you as soon as work resumes.'],
  ['Ready soon', 'Your vehicle will be ready later today. We will let you know when you can collect it.'],
];

// Popup opened by clicking a job card: overview, spare parts and updates sent to the customer.
export function JobSheet({ job: initial, tab: firstTab = 'overview', close }) {
  const isAdmin = useAuth().profile.role === 'admin';
  const dialog = useRef(null);
  const [job, setJob] = useState(initial);
  const [tab, setTab] = useState(firstTab);
  useEffect(() => { dialog.current.showModal(); }, []);
  const tabs = [['overview', 'fa-circle-info', 'Overview'], ['parts', 'fa-box-open', `Parts (${job.parts.length})`], ['updates', 'fa-bell', 'Customer updates']];

  return <dialog ref={dialog} className="job-sheet" data-status={job.status} aria-labelledby="sheet-title"
    onCancel={e => { e.preventDefault(); close(); }} onClick={e => e.target === dialog.current && close()}>
    <header className="job-sheet-head">
      <div>
        <div className="row"><span className="mono muted small">#INV-{job.id}</span><StatusBadge status={job.status} noShow={job.noShow} /><PaidBadge job={job} /></div>
        <h2 id="sheet-title">{vehicleName(job)}</h2>
        <p className="muted small">{job.profiles?.name || job.profiles?.email} · {fmtDate(job.booking_date)}, {job.booking_time}</p>
      </div>
      <button className="icon-btn" onClick={close} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
    </header>
    <div className="sheet-tabs" role="tablist">
      {tabs.map(([key, icon, label]) => <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
        <i className={'fa-solid ' + icon} /> {label}</button>)}
    </div>
    <div className="job-sheet-body" role="tabpanel">
      {tab === 'overview' && <Overview job={job} />}
      {tab === 'parts' && (isAdmin ? <JobParts job={job} onChange={bill => setJob(j => ({ ...j, ...bill }))} /> : <>
        <p className="muted small">Only admins can add or return parts.</p>
        <InvoiceLines job={job} />
      </>)}
      {tab === 'updates' && <JobUpdates job={job} />}
    </div>
  </dialog>;
}

function InvoiceLines({ job }) {
  return <div>
    {job.items.map((item, i) => <div key={i} className="summary-item"><span>{item.service_name}</span><span className="mono">{money(item.price)}</span></div>)}
    {job.parts.map(p => <div key={p.issue} className="summary-item"><span>{p.quantity} × {p.name}</span><span className="mono">{money(p.amount)}</span></div>)}
    <div className="summary-item"><strong>Total</strong><strong className="mono">{money(job.price)}</strong></div>
  </div>;
}

function Overview({ job }) {
  const v = job.vehicles;
  return <div className="sheet-grid">
    <section>
      <h3>Customer</h3>
      <p>{job.profiles?.name || '—'}</p>
      <p className="muted small">{[job.profiles?.email, job.profiles?.phone].filter(Boolean).join(' · ')}</p>
    </section>
    <section>
      <h3>Vehicle</h3>
      <p>{job.vehicle_details}</p>
      <p className="muted small">{[v?.plate_no, `${job.vehicle_mileage} km`, v?.vin && 'VIN ' + v.vin, v?.fuel, v?.transmission, v?.color].filter(Boolean).join(' · ')}</p>
      {v?.notes && <p className="small pre">{v.notes}</p>}
    </section>
    <section>
      <h3>Appointment</h3>
      <p>{fmtDate(job.booking_date)}</p><p className="muted small">{job.booking_time}</p>
    </section>
    <section>
      <h3>Mechanics</h3>
      <div className="row">{job.team.length ? job.team.map((name, i) => <span className="badge badge-info" key={i}>{name}</span>) : <span className="muted">Unassigned</span>}</div>
    </section>
    <section className="span2">
      <h3>Invoice</h3>
      <InvoiceLines job={job} />
    </section>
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
      setNotice(row.emailStatus === 'accepted'
        ? 'Update saved. The email server accepted the message.'
        : 'Update saved in Service History. Email was not sent.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="stack job-updates">
    {job.status !== 'Cancelled' && <form className="stack" onSubmit={send}>
      <label>Message to customer
        <textarea rows={3} maxLength={1000} required value={text} onChange={e => setText(e.target.value)} placeholder="e.g., Brake pads replaced, now road testing." />
      </label>
      <div className="row">{QUICK.map(([label, message]) => <button type="button" className="chip" key={label} onClick={() => setText(message)}>{label}</button>)}</div>
      <div className="row between">
        <span className="muted small">Saved in Service History and emailed when available.</span>
        <button className="btn" disabled={busy || !text.trim()}><i className="fa-solid fa-paper-plane" /> {busy ? 'Sending...' : 'Send update'}</button>
      </div>
    </form>}
    {error && <p role="alert" className="danger">{error}</p>}
    {notice && <p role="status" className="stock-notice">{notice}</p>}
    <h3>Sent updates</h3>
    {!list ? !error && <p className="muted">Loading...</p> : !list.length ? <p className="muted">No updates sent yet.</p> :
      <ol className="timeline">{list.map(u => <li key={u.id}>
        <p className="pre">{u.message}</p>
        <span className="muted small">{u.author} · {new Date(u.created_at).toLocaleString()}</span>
      </li>)}</ol>}
  </div>;
}

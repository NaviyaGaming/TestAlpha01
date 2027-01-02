import { useState } from 'react';
import { api, downloadInvoice } from '../api';
import { useAuth } from '../auth';
import { STATUSES, money, fmtDate, fmtTime } from '../lib';
import { useLink } from '../components';
import { Badge, Chips, Empty, FormSheet, Loading, PageHead, Plate, SearchBox, Sheet, Track, ask, toast, usePoll } from '../../../ui/ui.jsx';
import { InvoiceLines, PaidBadge, SlotPicker, StatusBadge, vehicleName } from '../../../ui/booking.jsx';

const plateOf = b => b.vehicle_details.split(' · ').slice(1).find(part => /-\d{4}$/.test(part));
const work = b => b.items.map(i => i.service_name).join(', ');
// ratings.booking_id is unique, so Supabase embeds the rating as an object (or null).
const rated = b => Boolean(Array.isArray(b.ratings) ? b.ratings.length : b.ratings);
const DONE = ['Completed', 'Cancelled'];

export function Bookings() {
  const link = useLink();
  const [bookings, setBookings] = useState(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('All');
  const [popup, setPopup] = useState(null); // { kind: 'invoice' | 'move', id }
  const load = () => api('/me/bookings').then(rows => { setBookings(rows); setFailed(false); }, () => setFailed(true));
  usePoll(load, 15000);

  const byDate = (a, b) => a.booking_date.localeCompare(b.booking_date);
  const now = (bookings || []).filter(b => !DONE.includes(b.status)).sort(byDate);
  const past = (bookings || []).filter(b => DONE.includes(b.status)).sort((a, b) => byDate(b, a));
  const find = search.trim().toLowerCase();
  const shown = past.filter(b => (show === 'All' || b.status === show) &&
    (!find || [`inv-${b.id}`, b.vehicle_details, work(b), ...b.parts.flatMap(p => [p.name, p.sku])].some(t => t?.toLowerCase().includes(find))));
  const job = popup && bookings.find(b => b.id === popup.id);

  async function cancel(b) {
    if (!await ask({ title: 'Cancel this booking?', message: `${vehicleName(b)}, ${fmtDate(b.booking_date)}. Someone else can then take that time.`, confirm: 'Cancel booking', keep: 'Keep it', danger: true })) return;
    try { toast((await api(`/bookings/${b.id}/cancel`, { method: 'POST' })).message); } catch (e) { toast(e.message, true); }
    load();
  }

  return (
    <main className="page narrow">
      {popup?.kind === 'invoice' && <Invoice job={job} onClose={() => setPopup(null)} />}
      {popup?.kind === 'move' && <Move job={job} moved={load} onClose={() => setPopup(null)} />}
      <PageHead title="My bookings"><a className="btn primary" {...link('/services')}>Book a service</a></PageHead>
      {failed && <p className="alert" role="alert">{bookings ? 'We couldn’t refresh, so this may be out of date.' : 'We couldn’t load your bookings.'} <button type="button" className="link" onClick={load}>Try again</button></p>}
      {!bookings && !failed && <Loading />}
      {bookings?.length === 0 && <Empty title="No bookings yet"><p className="muted">When you book a visit, you can follow the work here.</p></Empty>}
      {now.map(b => <Job key={b.id} job={b} invoice={() => setPopup({ kind: 'invoice', id: b.id })} move={() => setPopup({ kind: 'move', id: b.id })} cancel={() => cancel(b)} />)}
      {past.length > 0 && <section className="past-visits">
        <h2>Past visits</h2>
        {past.length > 5 && <div className="toolbar">
          <SearchBox placeholder="Vehicle, work, part or invoice number" value={search} onChange={setSearch} />
          <Chips small label="Show" value={show} onChange={s => setShow(s || 'All')} options={['All', ...DONE]} />
        </div>}
        <ul className="visits">{shown.map(b => <li key={b.id}>
          <Plate no={plateOf(b)} />
          <div className="visit-main"><strong>{vehicleName(b)}</strong><span>{work(b)}</span><span>{fmtDate(b.booking_date)}</span></div>
          <div className="visit-price"><strong className="num">{money(b.price)}</strong>{b.status === 'Cancelled' ? <StatusBadge status="Cancelled" /> : <PaidBadge job={b} />}</div>
          {b.status === 'Completed' && <div className="visit-do">
            {!rated(b) && <a className="btn small" {...link('/rate/' + b.id)}>Rate</a>}
            <button type="button" className="btn small" onClick={() => setPopup({ kind: 'invoice', id: b.id })}>Invoice</button>
          </div>}
        </li>)}</ul>
        {!shown.length && <p className="muted">No visit matches that.</p>}
      </section>}
    </main>
  );
}

const NOTES = {
  Booked: b => `Bring the vehicle on ${fmtDate(b.booking_date)}, ${b.booking_time}.`,
  'Vehicle Received': () => 'The workshop has your vehicle and is checking it.',
  'Awaiting Parts': () => 'Work has paused until a part arrives.',
  'In Progress': () => 'The workshop is working on your vehicle.',
  'Ready for Pickup': b => (b.paid_at ? 'You can collect your vehicle.' : `You can collect your vehicle. ${money(b.price)} to pay at the counter.`),
};

function Job({ job, invoice, move, cancel }) {
  const stages = STATUSES.filter(s => s !== 'Awaiting Parts' || job.status === s);
  return (
    <article className="panel job">
      <div className="row">
        <Plate big no={plateOf(job)} id={job.id} />
        <div><h2>{vehicleName(job)}</h2><p className="sub">{work(job)}</p></div>
      </div>
      <Track steps={stages} at={stages.indexOf(job.status)} label="Service progress" />
      <p className="job-note" role="status">{NOTES[job.status](job)}</p>
      <Updates list={job.job_updates} />
      <div className="row">
        {job.status === 'Booked' && <><button type="button" className="btn" onClick={move}>Change time</button><button type="button" className="btn" onClick={cancel}>Cancel booking</button></>}
        <button type="button" className="btn" onClick={invoice}>Invoice, {money(job.price)}</button>
      </div>
    </article>
  );
}

// Messages from the workshop, newest first.
function Updates({ list }) {
  if (!list?.length) return null;
  const say = u => <li key={u.id}>{u.message}<small>{fmtTime(u.created_at)}</small></li>;
  return <div className="updates">
    <h3>From the workshop</h3>
    <ul className="log">{say(list[0])}</ul>
    {list.length > 1 && <details><summary>Earlier messages <span className="muted small">{list.length - 1}</span></summary><ul className="log">{list.slice(1).map(say)}</ul></details>}
  </div>;
}

function Move({ job, moved, onClose }) {
  const [slot, setSlot] = useState(null);
  return <FormSheet title="Change the time" sub={`Now ${fmtDate(job.booking_date)}, ${job.booking_time}`} submit="Save new time" keep="Keep this time" disabled={!slot} onClose={onClose}
    onSubmit={async () => {
      try {
        await api(`/bookings/${job.id}/reschedule`, { method: 'PATCH', body: { ...slot, previousDate: job.booking_date, previousTime: job.booking_time } });
        toast(`Moved to ${fmtDate(slot.date)}.`);
      } finally { moved(); }
    }}>
    <SlotPicker load={month => api('/availability?month=' + month)} value={slot} onChange={setSlot} />
  </FormSheet>;
}

function Invoice({ job, onClose }) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { await downloadInvoice(job.id); } catch (e) { toast(e.message, true); }
    setBusy(false);
  }
  const rows = [['For', [profile.name, profile.email, profile.phone].filter(Boolean).join('\n')], ['Vehicle', job.vehicle_details.split(' · ').join(', ')],
    ['Mileage', job.vehicle_mileage != null && `${job.vehicle_mileage.toLocaleString()} km`], ['Visit', `${fmtDate(job.booking_date)}, ${job.booking_time}`]];
  return <Sheet title={`Invoice INV-${job.id}`} onClose={onClose}>
    <dl className="list">{rows.filter(r => r[1]).map(([name, value]) => <div key={name}><dt>{name}</dt><dd className="pre">{value}</dd></div>)}</dl>
    <InvoiceLines job={job} />
    <p className="after-total">{job.paid_at ? <Badge tone="go">Paid {fmtDate(job.paid_at)}</Badge> : <span className="muted">Pay at the counter.</span>}</p>
    {DONE.includes(job.status) && <Updates list={job.job_updates} />}
    <footer className="sheet-foot"><button type="button" className="btn primary" disabled={busy} onClick={save}>{busy ? 'Downloading…' : 'Download PDF'}</button></footer>
  </Sheet>;
}

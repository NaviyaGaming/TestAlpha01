// Pieces that know about vehicles and bookings, shared by the customer site, the admin app and the staff app.
import { useEffect, useState } from 'react';
import { Badge, Calendar, Chips } from './ui.jsx';
import { SLOTS, dateError, fmtDate, lastBookingDay, localDate, money, slotStarted } from './lib.js';

// ---------- a booking ----------
// "2016 Toyota Corolla · Car · CAB-4521 · Petrol" is how a booking keeps its vehicle.
export const vehicleName = b => b.vehicle_details.split(' · ')[0];

const TONES = { 'Awaiting Parts': 'soon', 'Ready for Pickup': 'go', Completed: 'go', Cancelled: 'stop' };
export const StatusBadge = ({ status, noShow }) => <Badge tone={TONES[status]}>{noShow ? 'No-show' : status}</Badge>;
export const PaidBadge = ({ job }) => job.paid_at ? <Badge tone="go">Paid</Badge>
  : job.status === 'Cancelled' ? null : <Badge tone="soon">Unpaid</Badge>;

export function InvoiceLines({ job }) {
  return <>
    <ul className="lines">
      {job.items.map((item, i) => <li key={i} className="line"><span>{item.service_name}</span><span className="line-price">{money(item.price)}</span></li>)}
      {job.parts.map(p => <li key={p.issue} className="line"><span>{p.quantity} × {p.name}</span><span className="line-price">{money(p.amount)}</span></li>)}
    </ul>
    <p className="line-total"><strong>Total</strong><strong className="num">{money(job.price)}</strong></p>
  </>;
}

// load(month) gets /availability. value = { date, time } once both are picked, else null.
export function SlotPicker({ load, value, onChange }) {
  const [date, setDate] = useState(value?.date);
  const [month, setMonth] = useState((value?.date || localDate()).slice(0, 7));
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setOpen(null);
    setError('');
    load(month).then(a => live && setOpen(a), e => live && setError(e.message));
    return () => { live = false; };
  }, [month]);
  const free = d => SLOTS.filter(s => !open.taken[d]?.includes(s) && !slotStarted(d, s));
  const closed = d => dateError(d) || open?.blocked.find(b => b.date === d)?.reason || (open && !free(d).length && 'Fully booked');
  return (
    <div className="slot-pick">
      <Calendar month={month} onMonth={setMonth} min={localDate()} max={lastBookingDay()} day={d => ({
        disabled: !open || !!closed(d), title: closed(d) || undefined, 'aria-pressed': d === date, className: d === date ? 'on' : '',
        onClick: () => { setDate(d); onChange(null); },
      })} />
      <div>
        <h3>Time</h3>
        {error ? <p className="error" role="alert">{error}</p>
          : !date ? <p className="muted">Pick a day first.</p>
          : !open || date.slice(0, 7) !== month ? <p className="muted">{fmtDate(date)}{value ? ', ' + value.time : ''}</p>
          : <Chips label="Time" options={free(date)} value={value?.time} onChange={time => onChange(time && { date, time })} />}
      </div>
    </div>
  );
}

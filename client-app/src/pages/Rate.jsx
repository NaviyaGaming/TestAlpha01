import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { fmtDate } from '../lib';
import { useLink } from '../components';
import { Empty, Field, Loading, PageHead, Stars } from '../../../ui/ui.jsx';
import { vehicleName } from '../../../ui/booking.jsx';

// Also opened from the "Rate your service" link in the completion email.
export function Rate() {
  const { id } = useParams();
  const link = useLink();
  const [job, setJob] = useState(); // undefined = loading, null = not theirs
  const [rating, setRating] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { api('/me/bookings').then(rows => setJob(rows.find(b => String(b.id) === id) || null), e => setError(e.message)); }, [id]);

  async function send(e) {
    e.preventDefault();
    if (!rating) return setError('Pick a number of stars first.');
    setBusy(true); setError('');
    try { await api(`/bookings/${id}/rating`, { method: 'POST', body: { rating, review: new FormData(e.target).get('review') } }); setDone(true); } catch (err) { setError(err.message); }
    setBusy(false);
  }

  const back = <a className="btn" {...link('/history')}>Back to my bookings</a>;
  const rated = job && (Array.isArray(job.ratings) ? job.ratings.length : job.ratings);
  return (
    <main className="page narrow">
      {job === undefined ? (error ? <Empty title="We couldn’t load this visit"><p className="muted">{error}</p>{back}</Empty> : <Loading />)
        : !job ? <Empty title="No visit with that number"><p className="muted">Check that you’re signed in with the account you booked with.</p>{back}</Empty>
        : done || rated ? <Empty title="Thanks, your rating is in"><p className="muted">The workshop reads every one.</p>{back}</Empty>
        : job.status !== 'Completed' ? <Empty title="This visit isn’t finished yet"><p className="muted">You can rate it once the vehicle is handed back.</p>{back}</Empty>
        : <>
          <PageHead title="How did it go?" sub={`${vehicleName(job)}, ${fmtDate(job.booking_date)}: ${job.service_name}`} back={{ ...link('/history'), children: 'My bookings' }} />
          <form className="panel" onSubmit={send}>
            <Stars n={rating} onChange={n => { setRating(n); setError(''); }} />
            <Field label="Anything we should know?" optional><textarea name="review" rows={3} maxLength={1000} /></Field>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send rating'}</button>
          </form>
        </>}
    </main>
  );
}

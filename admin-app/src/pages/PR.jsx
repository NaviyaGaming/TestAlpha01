import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { ask, useMsg } from '../dialog';
import { RowMenu } from '../rowmenu';
import { fmtDate, localDate } from '../lib';

const Stars = ({ n }) => <span className="stars-static" aria-label={`${n} out of 5`}>
  {[1, 2, 3, 4, 5].map(i => <i key={i} className={(i <= n ? 'fa-solid' : 'fa-regular') + ' fa-star'} />)}
</span>;

function state(a, today = localDate()) {
  if (!a.published) return ['Hidden', ''];
  if (a.starts_on > today) return ['Scheduled', 'badge-info'];
  if (a.ends_on && a.ends_on < today) return ['Ended', ''];
  return ['Live', 'badge-success'];
}

function Popup({ title, note, busy, close, onSubmit, submitLabel, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} className="dialog member-dialog" aria-label={title} onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={onSubmit}>
      <div className="dialog-head">
        <div><h3>{title}</h3>{note && <p className="muted small">{note}</p>}</div>
        <button type="button" className="icon-btn" aria-label="Close" disabled={busy} onClick={close}><i className="fa-solid fa-xmark" /></button>
      </div>
      {children}
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? 'Saving...' : submitLabel}</button>
      </div>
    </form>
  </dialog>;
}

function AnnouncementDialog({ item: a, close, saved }) {
  const [kind, setKind] = useState(a?.kind || 'announcement');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setError('');
    try {
      const body = { ...Object.fromEntries(f), kind, published: f.get('published') === 'on' };
      await api(a ? `/admin/pr/announcements/${a.id}` : '/admin/pr/announcements', { method: a ? 'PUT' : 'POST', body });
      saved(a ? 'Announcement updated.' : body.published ? 'Announcement published.' : 'Announcement saved as hidden.');
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return <Popup title={a ? 'Edit announcement' : 'New announcement'} note="Shown in a strip at the top of the customer site."
    busy={busy} close={close} onSubmit={submit} submitLabel={a ? 'Save changes' : 'Publish'}>
    <div className="segmented wide" role="radiogroup" aria-label="Kind">
      {[['announcement', 'Announcement'], ['promotion', 'Promotion']].map(([value, label]) =>
        <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => setKind(value)}>{label}</button>)}
    </div>
    <label>Title<input name="title" required maxLength={120} defaultValue={a?.title} autoFocus
      placeholder={kind === 'promotion' ? '15% off full service in December' : 'Closed on Poya day, 14 January'} /></label>
    <label><span>Details <span className="muted small">(optional)</span></span>
      <textarea name="body" rows={3} maxLength={1000} defaultValue={a?.body || ''} /></label>
    <div className="member-grid">
      <label>First day<input name="starts_on" type="date" required defaultValue={a?.starts_on || localDate()} /></label>
      <label><span>Last day <span className="muted small">(optional)</span></span><input name="ends_on" type="date" defaultValue={a?.ends_on || ''} /></label>
    </div>
    <label className="check"><input type="checkbox" name="published" defaultChecked={a ? a.published : true} /> Show on the customer site</label>
    {error && <p className="alert">{error}</p>}
  </Popup>;
}

function ReplyDialog({ review: r, close, saved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { saved((await api(`/admin/pr/reviews/${r.id}/reply`, { method: 'PUT', body: { reply: new FormData(e.target).get('reply') } })).message); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <Popup title={`Reply to ${r.profiles?.name || 'customer'}`} note="Saved with the review and emailed to the customer."
    busy={busy} close={close} onSubmit={submit} submitLabel={r.reply ? 'Update reply' : 'Send reply'}>
    <blockquote className="quoted"><Stars n={r.rating} /> {r.review || <span className="muted">No written review.</span>}</blockquote>
    <label>Your reply<textarea name="reply" rows={4} required maxLength={1000} defaultValue={r.reply || ''} autoFocus
      placeholder="Thank them by name and answer what they raised." /></label>
    {error && <p className="alert">{error}</p>}
  </Popup>;
}

function Announcements({ setMsg }) {
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null); // {} = new
  const load = () => api('/admin/pr/announcements').then(setList).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const done = m => { setEditing(null); setMsg(m); load(); };
  async function togglePublished(a) {
    try { await api(`/admin/pr/announcements/${a.id}`, { method: 'PUT', body: { ...a, published: !a.published } }); setMsg(a.published ? 'Hidden from the customer site.' : 'Shown on the customer site.'); load(); }
    catch (e) { setMsg(e.message); }
  }
  async function remove(a) {
    if (!await ask({ title: 'Delete announcement?', message: `"${a.title}" is removed for good.`, confirm: 'Delete', danger: true })) return;
    try { setMsg((await api(`/admin/pr/announcements/${a.id}`, { method: 'DELETE' })).message); load(); } catch (e) { setMsg(e.message); }
  }
  return <>
    {editing && <AnnouncementDialog item={editing.id && editing} close={() => setEditing(null)} saved={done} />}
    <div className="section-head">
      <p className="muted">Live items show on the customer site, newest first, up to three at a time.</p>
      <button className="btn" onClick={() => setEditing({})}><i className="fa-solid fa-plus" /> New announcement</button>
    </div>
    <div className="table-card">
      <table className="data-table team-table">
        <thead><tr><th>Announcement</th><th>Kind</th><th>Shows</th><th>Status</th><th /></tr></thead>
        <tbody>
          {!list && <tr><td colSpan={5} className="center muted">Loading...</td></tr>}
          {list?.length === 0 && <tr><td colSpan={5} className="center muted">Nothing yet. Post opening hours, closures or a promotion.</td></tr>}
          {list?.map(a => {
            const [label, cls] = state(a);
            return <tr key={a.id}>
              <td><strong>{a.title}</strong>{a.body && <div className="muted small clamp">{a.body}</div>}</td>
              <td>{a.kind === 'promotion' ? 'Promotion' : 'Announcement'}</td>
              <td className="num">{a.ends_on ? `${fmtDate(a.starts_on)} to ${fmtDate(a.ends_on)}` : `From ${fmtDate(a.starts_on)}`}</td>
              <td><span className={'badge ' + cls}>{label}</span></td>
              <td className="row-actions"><RowMenu label={`Actions for ${a.title}`}>
                <button role="menuitem" onClick={() => setEditing(a)}><i className="fa-solid fa-pen" /> Edit</button>
                <button role="menuitem" onClick={() => togglePublished(a)}><i className={'fa-solid ' + (a.published ? 'fa-eye-slash' : 'fa-eye')} /> {a.published ? 'Hide' : 'Show'} on customer site</button>
                <button role="menuitem" className="danger" onClick={() => remove(a)}><i className="fa-solid fa-trash" /> Delete</button>
              </RowMenu></td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </>;
}

function Reviews({ setMsg }) {
  const [list, setList] = useState(null);
  const [only, setOnly] = useState(false);
  const [replying, setReplying] = useState(null);
  const load = () => api('/admin/pr/reviews').then(setList).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  if (!list) return <p className="muted">Loading...</p>;
  const waiting = list.filter(r => !r.reply);
  const average = list.length ? (list.reduce((n, r) => n + r.rating, 0) / list.length).toFixed(1) : null;
  const shown = only ? waiting : list;
  return <>
    {replying && <ReplyDialog review={replying} close={() => setReplying(null)} saved={m => { setReplying(null); setMsg(m); load(); }} />}
    <div className="section-head">
      <p className="muted">{average ? `Average ${average} from ${list.length} review${list.length === 1 ? '' : 's'}. ${waiting.length} without a reply.` : 'No reviews yet.'}</p>
      <div className="row">
        <button className="chip" aria-pressed={!only} onClick={() => setOnly(false)}>All</button>
        <button className="chip" aria-pressed={only} onClick={() => setOnly(true)}>Needs a reply <span className="chip-count">{waiting.length}</span></button>
      </div>
    </div>
    {!shown.length && <div className="card empty-state"><h3>{only ? 'Every review has a reply' : 'No reviews yet'}</h3>
      <p className="muted">{only ? 'New reviews show up here when customers rate a completed job.' : 'Customers can rate a job once it is completed.'}</p></div>}
    <div className="review-list">
      {shown.map(r => <article key={r.id} className="review">
        <div className="row between">
          <div><strong>{r.profiles?.name || 'Customer'}</strong> <Stars n={r.rating} /></div>
          <span className="muted small">{fmtDate(r.created_at)}</span>
        </div>
        <p className="muted small">{r.bookings?.service_name}, {r.bookings?.vehicle_details}</p>
        <p>{r.review || <span className="muted">No written review.</span>}</p>
        {r.reply && <div className="reply"><span className="muted small">Your reply, {fmtDate(r.replied_at)}</span><p className="pre">{r.reply}</p></div>}
        <div><button className="btn-sm" onClick={() => setReplying(r)}><i className="fa-solid fa-reply" /> {r.reply ? 'Edit reply' : 'Reply'}</button></div>
      </article>)}
    </div>
  </>;
}

export function PR() {
  const [tab, setTab] = useState('announcements');
  const [toast, setMsg] = useMsg();
  return <>
    {toast}
    <div className="page-head"><div><h1>Public relations</h1><p className="muted">What customers see from the workshop: announcements, promotions and replies to reviews.</p></div></div>
    <div className="tabs" role="tablist">
      {[['announcements', 'Announcements'], ['reviews', 'Reviews']].map(([key, label]) =>
        <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    {tab === 'announcements' ? <Announcements setMsg={setMsg} /> : <Reviews setMsg={setMsg} />}
  </>;
}

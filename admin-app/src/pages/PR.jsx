import { useEffect, useState } from 'react';
import { api } from '../api';
import { fmtDate, localDate } from '../lib';
import { Badge, Chips, Empty, Field, FormSheet, Loading, Menu, PageHead, Seg, Stars, Switch, Tabs, ask, toast } from '../../../ui/ui.jsx';
import { vehicleName } from '../../../ui/booking.jsx';

const fail = e => toast(e.message, true);

function state(a, today = localDate()) {
  if (!a.published) return ['Hidden', ''];
  if (a.starts_on > today) return ['Scheduled', 'soon'];
  if (a.ends_on && a.ends_on < today) return ['Ended', ''];
  return ['Live', 'go'];
}

function AnnouncementForm({ item: a, reload, onClose }) {
  const [kind, setKind] = useState(a?.kind || 'announcement');
  async function save(values) {
    const body = { ...values, kind, published: values.published === 'on' };
    await api(a ? `/admin/pr/announcements/${a.id}` : '/admin/pr/announcements', { method: a ? 'PUT' : 'POST', body });
    toast(a ? 'Announcement updated.' : body.published ? 'Announcement published.' : 'Announcement saved as hidden.');
    reload();
  }
  return <FormSheet title={a ? 'Edit announcement' : 'New announcement'} sub="Shown in a strip at the top of the customer site."
    submit={a ? 'Save changes' : 'Publish'} onSubmit={save} onClose={onClose}>
    <Seg wide label="Kind" value={kind} onChange={setKind} options={[{ value: 'announcement', label: 'Announcement' }, { value: 'promotion', label: 'Promotion' }]} />
    <Field label="Title"><input name="title" required maxLength={120} defaultValue={a?.title}
      placeholder={kind === 'promotion' ? '15% off full service in December' : 'Closed on Poya day, 14 January'} /></Field>
    <Field label="Details" optional><textarea name="body" rows={3} maxLength={1000} defaultValue={a?.body || ''} /></Field>
    <div className="two">
      <Field label="First day"><input name="starts_on" type="date" required defaultValue={a?.starts_on || localDate()} /></Field>
      <Field label="Last day" optional><input name="ends_on" type="date" defaultValue={a?.ends_on || ''} /></Field>
    </div>
    <Switch name="published" label="Show on the customer site" defaultChecked={a ? a.published : true} />
  </FormSheet>;
}

function ReplyForm({ review: r, reload, onClose }) {
  async function save(body) {
    toast((await api(`/admin/pr/reviews/${r.id}/reply`, { method: 'PUT', body })).message);
    reload();
  }
  return <FormSheet title={`Reply to ${r.profiles?.name || 'customer'}`} sub="Saved with the review and emailed to them." submit={r.reply ? 'Update reply' : 'Send reply'} onSubmit={save} onClose={onClose}>
    <div className="note"><Stars n={r.rating} /><p className="pre">{r.review || 'No written review.'}</p></div>
    <Field label="Your reply"><textarea name="reply" rows={4} required maxLength={1000} defaultValue={r.reply || ''} /></Field>
  </FormSheet>;
}

function Announcements() {
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null); // {} = new
  const load = () => api('/admin/pr/announcements').then(setList).catch(fail);
  useEffect(() => { load(); }, []);
  async function togglePublished(a) {
    try { await api(`/admin/pr/announcements/${a.id}`, { method: 'PUT', body: { ...a, published: !a.published } }); toast(a.published ? 'Hidden from the customer site.' : 'Shown on the customer site.'); load(); }
    catch (e) { fail(e); }
  }
  async function remove(a) {
    if (!await ask({ title: 'Delete announcement?', message: `“${a.title}” is removed for good.`, confirm: 'Delete', danger: true })) return;
    try { toast((await api(`/admin/pr/announcements/${a.id}`, { method: 'DELETE' })).message); load(); } catch (e) { fail(e); }
  }
  return <>
    {editing && <AnnouncementForm item={editing.id && editing} reload={load} onClose={() => setEditing(null)} />}
    <div className="toolbar between">
      <span className="muted">The customer site shows the newest three live items.</span>
      <button className="btn primary" onClick={() => setEditing({})}>New announcement</button>
    </div>
    {!list ? <Loading /> : !list.length ? <Empty title="Nothing posted yet"><p className="muted">Post opening hours, closures or a promotion.</p></Empty> : <div className="table-wrap"><table className="table">
      <thead><tr><th>Title</th><th>Kind</th><th>Shows</th><th>Now</th><th /></tr></thead>
      <tbody>{list.map(a => {
        const [label, tone] = state(a);
        return <tr key={a.id}>
          <td><strong>{a.title}</strong>{a.body && <span className="muted clamp">{a.body}</span>}</td>
          <td>{a.kind === 'promotion' ? 'Promotion' : 'Announcement'}</td>
          <td>{a.ends_on ? `${fmtDate(a.starts_on)} to ${fmtDate(a.ends_on)}` : `From ${fmtDate(a.starts_on)}`}</td>
          <td><Badge tone={tone}>{label}</Badge></td>
          <td className="end"><Menu label={`Actions for ${a.title}`}>
            <button role="menuitem" onClick={() => setEditing(a)}>Edit</button>
            <button role="menuitem" onClick={() => togglePublished(a)}>{a.published ? 'Hide from' : 'Show on'} the customer site</button>
            <button role="menuitem" className="danger" onClick={() => remove(a)}>Delete</button>
          </Menu></td>
        </tr>;
      })}</tbody>
    </table></div>}
  </>;
}

function Reviews() {
  const [list, setList] = useState(null);
  const [only, setOnly] = useState('all');
  const [replying, setReplying] = useState(null);
  const load = () => api('/admin/pr/reviews').then(setList).catch(fail);
  useEffect(() => { load(); }, []);
  if (!list) return <Loading />;
  if (!list.length) return <Empty title="No reviews yet"><p className="muted">Customers can rate a job once it is completed.</p></Empty>;
  const waiting = list.filter(r => !r.reply);
  const shown = only === 'all' ? list : waiting;
  return <>
    {replying && <ReplyForm review={replying} reload={load} onClose={() => setReplying(null)} />}
    <div className="toolbar between">
      <span className="muted">Average {(list.reduce((n, r) => n + r.rating, 0) / list.length).toFixed(1)} out of 5</span>
      <Chips small label="Show" value={only} onChange={v => setOnly(v || 'all')} options={[{ value: 'all', label: 'All', hint: list.length }, { value: 'waiting', label: 'Needs a reply', hint: waiting.length }]} />
    </div>
    {!shown.length && <Empty title="Every review has a reply" />}
    <section className="reviews">
      {shown.map(r => <article key={r.id}>
        <p className="row"><strong>{r.profiles?.name || 'Customer'}</strong><Stars n={r.rating} /><span className="muted small">{fmtDate(r.created_at)}</span></p>
        {r.review && <p className="pre">{r.review}</p>}
        <p className="muted small">{r.bookings?.service_name}, {r.bookings && vehicleName(r.bookings)}</p>
        {r.reply && <div className="note"><p className="pre">{r.reply}</p><p className="muted small">You replied on {fmtDate(r.replied_at)}</p></div>}
        <button className="link" onClick={() => setReplying(r)}>{r.reply ? 'Edit reply' : 'Reply'}</button>
      </article>)}
    </section>
  </>;
}

export function PR() {
  const [tab, setTab] = useState('announcements');
  return <>
    <PageHead title="Public relations" />
    <Tabs label="Public relations" value={tab} onChange={setTab} options={[['announcements', 'Announcements'], ['reviews', 'Reviews']]}>
      {tab === 'announcements' ? <Announcements /> : <Reviews />}
    </Tabs>
  </>;
}

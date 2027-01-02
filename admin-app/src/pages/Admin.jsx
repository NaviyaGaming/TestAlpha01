import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { Bars } from '../components';
import { STATUSES, money, fmtDate, fmtTime, localDate } from '../lib';
import { Badge, Calendar, CheckRow, Chips, Empty, Field, FormSheet, Loading, Menu, PageHead, Password, Plate, SearchBox, Seg, Select, TopBar, ask, glide, toast, Stars, usePoll } from '../../../ui/ui.jsx';
import { JobSheet } from './JobSheet';
import { StatusBadge, vehicleName } from '../../../ui/booking.jsx';

const fail = e => toast(e.message, true);

// [path, label, admin only]. Job cards comes first and is the home page: it is where the day's work happens.
const NAV = [['', 'Job cards'], ['customers', 'Customers'], ['calendar', 'Calendar'], ['chat', 'Messages'], ['overview', 'Overview'],
  ['services', 'Services', true], ['inventory', 'Inventory', true], ['staff', 'Staff', true], ['hr', 'HR', true], ['pr', 'PR', true]];

export function AdminLayout() {
  const { profile, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [business, setBusiness] = useState(false);
  const isAdmin = profile.role === 'admin';
  const link = path => ({
    href: '/' + path,
    onClick: e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); glide(() => { navigate('/' + path); scrollTo(0, 0); }); },
  });

  return <>
    <TopBar user={profile} role={isAdmin ? 'Admin' : 'Front desk'} at={pathname.slice(1)} link={link} nav={NAV.filter(([, , adminOnly]) => isAdmin || !adminOnly)} onSignOut={logout}>
      {isAdmin && <button role="menuitem" onClick={() => setBusiness(true)}>Business details</button>}
    </TopBar>
    <main className="page"><Outlet /></main>
    {business && <BusinessDetails onClose={() => setBusiness(false)} />}
  </>;
}

// The details printed on invoices.
function BusinessDetails({ onClose }) {
  const [biz, setBiz] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/admin/business').then(setBiz).catch(e => setError(e.message)); }, []);
  return <FormSheet title="Business details" sub="Printed on every invoice." submit="Save details" disabled={!biz} onClose={onClose}
    onSubmit={async body => toast((await api('/admin/business', { method: 'PUT', body })).message)}>
    {error && <p className="error" role="alert">{error}</p>}
    {!biz ? !error && <Loading /> : <>
      <Field label="Business name"><input name="name" required maxLength={100} defaultValue={biz.name} /></Field>
      <Field label="Address"><input name="address" maxLength={200} defaultValue={biz.address} /></Field>
      <div className="two">
        <Field label="Phone"><input name="phone" type="tel" maxLength={30} defaultValue={biz.phone} /></Field>
        <Field label="Email"><input name="email" type="email" maxLength={254} defaultValue={biz.email} /></Field>
      </div>
    </>}
  </FormSheet>;
}

// "4 of 6 mechanics free. Saman and Kasun are on jobs."
function teamNow(mechanics) {
  const busy = mechanics.filter(m => !m.is_available).map(m => m.name);
  const names = new Intl.ListFormat('en').format(busy);
  return `${mechanics.length - busy.length} of ${mechanics.length} mechanics free.${busy.length ? ` On a job: ${names}.` : ''}`;
}

export function Dashboard() {
  const isAdmin = useAuth().profile.role === 'admin';
  const [stats, setStats] = useState(null);
  useEffect(() => { api('/admin/dashboard').then(setStats).catch(fail); }, []);
  if (!stats) return <><PageHead title="Overview" /><Loading /></>;
  const popular = Object.entries(stats.popular).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const day = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
  return <>
    <PageHead title="Overview" sub={teamNow(stats.mechanics)}>
      {isAdmin && <button className="btn" title="All bookings except cancelled" onClick={() => download('/admin/export.csv', 'torquepoint_bookings.csv').catch(fail)}>Export CSV</button>}
    </PageHead>
    <dl className="figures">
      <div><dt>Bookings</dt><dd>{stats.totalBookings}</dd></div>
      <div><dt>Waiting for payment</dt><dd>{stats.unpaid}</dd></div>
      {isAdmin && <div><dt>Paid so far</dt><dd>{money(stats.totalRevenue)}</dd></div>}
    </dl>
    <div className="halves">
      {isAdmin && <section className="panel"><h2>Paid in the last 7 days</h2><Bars rows={Object.entries(stats.revenue).map(([d, n]) => [day(d), n])} format={money} /></section>}
      <section className="panel"><h2>Most booked services</h2>{popular.length ? <Bars rows={popular} /> : <p className="muted">No bookings yet.</p>}</section>
    </div>
    <section className="reviews">
      <h2>Latest ratings</h2>
      {!stats.ratings.length && <p className="muted">None yet. Customers can rate a job once it is completed.</p>}
      {stats.ratings.map((r, i) => <article key={i}>
        <p className="row"><strong>{r.profiles?.name || 'Customer'}</strong><Stars n={r.rating} /></p>
        {r.review && <p className="pre">{r.review}</p>}
        <p className="muted small">{r.bookings?.service_name}, {r.bookings && vehicleName(r.bookings)}</p>
      </article>)}
    </section>
  </>;
}

function TeamEditor({ job, saved, onClose }) {
  const [team, setTeam] = useState(null);
  const multiple = Array.isArray(job.mechanic_ids);
  const previous = job.mechanic_ids ?? (job.assigned_mechanic_id ? [job.assigned_mechanic_id] : []);
  const [ids, setIds] = useState(previous);
  const [error, setError] = useState('');
  useEffect(() => { api('/admin/team').then(setTeam).catch(e => setError(e.message)); }, []);
  const toggle = id => setIds(ids.includes(id) ? ids.filter(x => x !== id) : multiple ? [...ids, id] : [id]);

  return <FormSheet title="Who works on it?" sub={`Job ${job.id}, ${vehicleName(job)}`} disabled={!team} onClose={onClose}
    onSubmit={async () => { await api(`/admin/bookings/${job.id}/mechanics`, { method: 'PATCH', body: { ids, previous } }); saved(); }}>
    {error && <p role="alert" className="error">{error}</p>}
    {!team && !error && <Loading />}
    {team?.length === 0 && <p>Add mechanics on the Staff page first.</p>}
    {team?.map(m => {
      const taken = !m.is_available && !previous.includes(m.id);
      return <CheckRow key={m.id} on={ids.includes(m.id)} disabled={taken} onClick={() => toggle(m.id)}>{m.name}{taken && <span className="muted">, on another job</span>}</CheckRow>;
    })}
    {!ids.length && team && <p className="muted small">Nobody picked: the job goes back to unassigned.</p>}
  </FormSheet>;
}

export function JobCards() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(null); // { job, tab } for the JobSheet popup
  const [editing, setEditing] = useState(null);
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStage] = useState('');
  const [mechanics, setMechanics] = useState(null);

  // Rows slide to their new place. ponytail: only for short lists, since every named plate is a separate snapshot.
  const loadRows = () => api('/admin/bookings?' + new URLSearchParams({ search, status })).then(r => glide(() => setRows(r))).catch(fail);
  const loadTeam = () => api('/admin/team').then(setMechanics).catch(fail);
  usePoll(loadTeam, 30000);
  useEffect(() => { loadRows(); }, [status]);
  useEffect(() => { const t = rows && setTimeout(loadRows, 300); return () => clearTimeout(t); }, [search]);

  async function act(promise) {
    try { toast((await promise).message); } catch (e) { fail(e); }
    loadRows(); loadTeam();
  }
  const setStatus = (id, status) => act(api(`/bookings/${id}/status`, { method: 'PATCH', body: { status } }));
  const markPaid = async b => await ask({ title: `Mark job ${b.id} as paid?`, message: `${money(b.price)}, parts included. The invoice is emailed to the customer.`, confirm: 'Mark as paid' }) &&
    act(api(`/admin/bookings/${b.id}/paid`, { method: 'POST', body: { total: b.price } }));

  return <>
    <PageHead title="Job cards" sub={mechanics && teamNow(mechanics)}>
      <SearchBox placeholder="Plate, vehicle, email or job number" value={search} onChange={setSearch} />
    </PageHead>
    {sheet && <JobSheet {...sheet} close={() => { setSheet(null); loadRows(); }} />}
    {editing && <TeamEditor job={editing} saved={() => toast('Mechanics updated.')} onClose={() => { setEditing(null); loadRows(); loadTeam(); }} />}
    <div className="toolbar">
      <Chips small label="Show" value={status} onChange={v => setStage(v || '')}
        options={[{ value: '', label: 'All' }, ...STATUSES, 'Cancelled']} />
    </div>
    {!rows && <Loading />}
    {rows?.length === 0 && <Empty title="No jobs found"><p className="muted">Try another stage or search.</p></Empty>}
    {rows?.length > 0 && <div className="table-wrap"><table className="table jobs">
      <thead><tr><th>Plate</th><th>Vehicle</th><th>Work</th><th>Appointment</th><th>Mechanics</th><th className="num">Total</th><th>Stage</th><th /></tr></thead>
      <tbody>{rows.map(b => {
        const open = tab => setSheet({ job: b, tab });
        const done = ['Completed', 'Cancelled'].includes(b.status);
        return <tr key={b.id} data-link onClick={() => open('overview')}>
          <td><Plate no={b.vehicles?.plate_no} id={rows.length <= 40 && b.id} /></td>
          <td><button className="link plain">{vehicleName(b)}</button><span className="muted">{b.profiles?.name || b.profiles?.email}</span></td>
          <td>{b.items.map(item => item.service_name).join(', ')}{b.parts.length > 0 && <span className="muted">and {b.parts.map(p => p.name).join(', ')}</span>}</td>
          <td>{fmtDate(b.booking_date)}<span className="muted">{b.booking_time}</span></td>
          <td>{b.team.join(', ') || <span className="muted">Nobody yet</span>}</td>
          <td className="num">{money(b.price)}<span className={b.paid_at ? 'muted' : 'owed'}>{b.paid_at ? 'Paid' : b.status !== 'Cancelled' && 'Unpaid'}</span></td>
          <td onClick={e => done || e.stopPropagation()}>{done ? <StatusBadge status={b.status} noShow={b.noShow} />
            : <Select small aria-label={`Stage of job ${b.id}`} value={b.status} onChange={s => s !== b.status && setStatus(b.id, s)} options={STATUSES} />}</td>
          <td className="end" onClick={e => e.stopPropagation()}><Menu label={`Actions for job ${b.id}`}>
            <button role="menuitem" onClick={() => open('parts')}>Parts</button>
            {b.status !== 'Cancelled' && <button role="menuitem" onClick={() => open('updates')}>Update customer</button>}
            {!b.paid_at && b.status !== 'Cancelled' && <button role="menuitem" onClick={() => markPaid(b)}>Mark as paid</button>}
            {!done && b.status !== 'Ready for Pickup' && <button role="menuitem" onClick={() => setEditing(b)}>{b.team.length ? 'Change mechanics' : 'Assign mechanics'}</button>}
            {profile.role === 'admin' && <button role="menuitem" onClick={() => glide(() => navigate('/inventory?job=' + b.id))}>Inventory for this job</button>}
            <button role="menuitem" onClick={() => download(`/bookings/${b.id}/invoice`, `TorquePoint-Invoice-${b.id}.pdf`).catch(fail)}>Download invoice</button>
          </Menu></td>
        </tr>;
      })}</tbody>
    </table></div>}
  </>;
}

function ServiceForm({ service: s, saved, onClose }) {
  return <FormSheet title={s ? 'Edit service' : 'Add service'} submit={s ? 'Save changes' : 'Add service'} onClose={onClose}
    onSubmit={async body => { await api(s ? `/admin/services/${s.id}` : '/admin/services', { method: s ? 'PATCH' : 'POST', body }); saved(s ? 'Service updated.' : 'Service added.'); }}>
    <Field label="Service name"><input name="service_name" required maxLength={100} defaultValue={s?.service_name} /></Field>
    <Field label="Vehicle model" hint="Leave empty for every vehicle."><input name="model" maxLength={60} defaultValue={s?.model || ''} placeholder="Corolla" /></Field>
    <div className="two">
      <Field label="Price (Rs)"><input name="price" type="number" min="0.01" step="0.01" required defaultValue={s?.price} /></Field>
      <Field label="Time it takes"><input name="est_time" required maxLength={40} defaultValue={s?.est_time} placeholder="2 Hours" /></Field>
    </div>
    <Field label="Description"><input name="description" maxLength={300} defaultValue={s?.description || ''} /></Field>
  </FormSheet>;
}

export function AdminServices() {
  const [list, setList] = useState(null);
  const [search, setSearch] = useState('');
  const [model, setModel] = useState('');
  const [sort, setSort] = useState('name');
  const [editing, setEditing] = useState(null); // {} = new
  const load = () => api('/admin/services').then(setList).catch(fail);
  useEffect(() => { load(); }, []);
  const all = list || [], q = search.trim().toLowerCase();
  const models = [...new Set(all.map(s => s.model).filter(Boolean))].sort();
  const visible = all.filter(s => (!model || (s.model || '*') === model) && [s.service_name, s.description, s.model, s.category].some(value => value?.toLowerCase().includes(q)))
    .sort((a, b) => (sort === 'price' ? a.price - b.price : 0) || a.service_name.localeCompare(b.service_name) || (a.model || '').localeCompare(b.model || ''));

  async function remove(s) {
    if (!await ask({ title: 'Delete service?', message: `“${s.service_name}” is removed. Existing bookings keep their price.`, confirm: 'Delete', danger: true })) return;
    try { await api(`/admin/services/${s.id}`, { method: 'DELETE' }); toast('Service deleted.'); load(); } catch (e) { fail(e); }
  }

  return <>
    {editing && <ServiceForm service={editing.id && editing} saved={msg => { toast(msg); load(); }} onClose={() => setEditing(null)} />}
    <PageHead title="Services" sub="A price for one model replaces the general price for that model."><button className="btn primary" onClick={() => setEditing({})}>Add service</button></PageHead>
    <div className="toolbar">
      <SearchBox placeholder="Service, model or category" value={search} onChange={setSearch} />
      <Select searchable aria-label="Vehicle model" value={model} onChange={setModel}
        options={[{ value: '', label: 'Any model' }, { value: '*', label: 'General prices' }, ...models]} />
      <Select aria-label="Sort services" value={sort} onChange={setSort} options={[{ value: 'name', label: 'Name A to Z' }, { value: 'price', label: 'Lowest price first' }]} />
    </div>
    {!list ? <Loading /> : !visible.length ? <Empty title={all.length ? 'No service matches that' : 'No services yet'} /> : <div className="table-wrap"><table className="table">
      <thead><tr><th>Service</th><th>For</th><th>Description</th><th>Time</th><th className="num">Price</th><th /></tr></thead>
      <tbody>{visible.map(s => <tr key={s.id}>
        <td><strong>{s.service_name}</strong><span className="muted">{s.category}</span></td>
        <td>{s.model || 'Every vehicle'}</td><td className="muted">{s.description}</td><td>{s.est_time}</td><td className="num">{money(s.price)}</td>
        <td className="end"><Menu label={`Actions for ${s.service_name}`}>
          <button role="menuitem" onClick={() => setEditing(s)}>Edit</button>
          <button role="menuitem" className="danger" onClick={() => remove(s)}>Delete</button>
        </Menu></td>
      </tr>)}</tbody>
    </table></div>}
    {visible.length > 0 && <p className="muted small">{visible.length} of {all.length} services.</p>}
  </>;
}

const ROLES = {
  staff: { label: 'Front desk', hint: 'Job cards, payments, calendar and messages. No revenue, services or staff.' },
  mechanic: { label: 'Mechanic', hint: 'Can be assigned to jobs. With a login they see their own jobs.' },
  admin: { label: 'Admin', hint: 'Full access, including services, stock, staff and revenue.' },
};

// Adds a team member or, with `mechanic`, gives an existing mechanic a login.
function MemberForm({ mechanic, saved, onClose }) {
  const [role, setRole] = useState(mechanic ? 'mechanic' : 'staff');
  const loginOptional = role === 'mechanic' && !mechanic;
  return <FormSheet title={mechanic ? `Give ${mechanic.name} a login` : 'Add team member'} submit={mechanic ? 'Create login' : 'Add member'} onClose={onClose}
    onSubmit={async body => saved((await api('/admin/team', { method: 'POST', body: { ...body, role, mechanic_id: mechanic?.id } })).message)}>
    {!mechanic && <Seg wide label="Role" value={role} onChange={setRole} options={Object.entries(ROLES).map(([value, r]) => ({ value, label: r.label }))} />}
    <p className="muted small">{mechanic ? 'They sign in here and see only their own jobs.' : ROLES[role].hint}</p>
    {!mechanic && <Field label="Full name"><input name="name" required maxLength={100} /></Field>}
    <div className="two">
      <Field label="Email" optional={loginOptional}><input name="email" type="email" required={!loginOptional} maxLength={254} /></Field>
      <Field label="Phone" optional><input name="phone" type="tel" maxLength={30} /></Field>
    </div>
    <Field label="Password" optional={loginOptional} hint={loginOptional ? 'Leave email and password empty for a mechanic who will not sign in.'
      : 'At least 6 characters. If the email already has a customer account, they keep their own password.'}>
      <Password name="password" minLength={6} required={!loginOptional} autoComplete="new-password" />
    </Field>
  </FormSheet>;
}

export function AdminTeam() {
  const { profile } = useAuth();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(null); // {} = new member, { mechanic } = give that mechanic a login
  const [editing, setEditing] = useState(null);
  const load = () => api('/admin/mechanics').then(setData).catch(fail);
  useEffect(() => { load(); }, []);

  const members = data ? [
    ...data.admins.map(p => ({ key: p.id, role: 'admin', name: p.name, email: p.email, phone: p.phone, user: p })),
    ...data.staff.map(p => ({ key: p.id, role: 'staff', name: p.name, email: p.email, phone: p.phone, user: p })),
    ...data.mechanics.map(m => {
      const p = m.profiles?.[0];
      return { key: 'm' + m.id, role: 'mechanic', name: m.name, email: p?.email, phone: p?.phone, user: p, mechanic: m };
    }),
  ] : [];
  const q = search.trim().toLowerCase();
  const visible = members.filter(m => (!filter || m.role === filter) && [m.name, m.email, m.phone].some(v => v?.toLowerCase().includes(q)));

  async function run(request) {
    try { toast((await request).message); load(); } catch (e) { fail(e); }
  }
  async function removeLogin(m) {
    if (await ask({ title: 'Remove login?', message: `${m.email} can no longer sign in. ${m.name} stays on the mechanic list.`, confirm: 'Remove login', danger: true }))
      run(api(`/admin/mechanics/access/${m.user.id}`, { method: 'DELETE' }));
  }
  async function remove(m) {
    const [path, message] = m.mechanic
      ? [`/admin/mechanics/${m.mechanic.id}`, `${m.name} is taken off the mechanic list.${m.user ? ' Their login becomes a customer account.' : ''}`]
      : [`/admin/${m.role === 'admin' ? 'admins' : 'staff'}/${m.user.id}`, `${m.email} loses ${ROLES[m.role].label.toLowerCase()} access and becomes a customer account.`];
    if (await ask({ title: `Remove ${m.name || m.email}?`, message, confirm: 'Remove', danger: true })) run(api(path, { method: 'DELETE' }));
  }

  return <>
    {adding && <MemberForm mechanic={adding.mechanic} saved={msg => { toast(msg); load(); }} onClose={() => setAdding(null)} />}
    {editing && <FormSheet title="Edit details" sub={editing.email} onClose={() => setEditing(null)}
      onSubmit={async body => { toast((await api(`/admin/team/${editing.user.id}`, { method: 'PATCH', body })).message); load(); }}>
      <Field label="Full name"><input name="name" maxLength={100} defaultValue={editing.name || ''} /></Field>
      <Field label="Phone"><input name="phone" type="tel" maxLength={30} defaultValue={editing.phone || ''} /></Field>
    </FormSheet>}
    <PageHead title="Staff"><button className="btn primary" onClick={() => setAdding({})}>Add member</button></PageHead>
    <div className="toolbar">
      <Chips small label="Show" value={filter} onChange={v => setFilter(v || '')}
        options={[['', 'Everyone'], ...Object.entries(ROLES).map(([key, r]) => [key, r.label])].map(([value, label]) => ({ value, label, hint: members.filter(m => !value || m.role === value).length }))} />
      <SearchBox placeholder="Name, email or phone" value={search} onChange={setSearch} />
    </div>
    {!data ? <Loading /> : !visible.length ? <Empty title="Nobody matches that" /> : <div className="table-wrap"><table className="table">
      <thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Now</th><th /></tr></thead>
      <tbody>{visible.map(m => {
        const you = m.user?.id === profile.id;
        return <tr key={m.key}>
          <td><strong>{m.name || m.email}</strong>{you && ' (you)'}<span className="muted">{!m.email ? 'No login' : m.name && m.email}</span></td>
          <td>{ROLES[m.role].label}</td>
          <td>{m.phone}</td>
          <td>{m.mechanic && <Badge tone={m.mechanic.is_available ? 'go' : 'soon'}>{m.mechanic.is_available ? 'Free' : 'On a job'}</Badge>}</td>
          <td className="end"><Menu label={`Actions for ${m.name || m.email}`}>
            {m.user && <button role="menuitem" onClick={() => setEditing(m)}>Edit details</button>}
            {m.mechanic && !m.user && <button role="menuitem" onClick={() => setAdding({ mechanic: m.mechanic })}>Give a login</button>}
            {m.mechanic && m.user && <button role="menuitem" onClick={() => removeLogin(m)}>Remove login</button>}
            {!you && <button role="menuitem" className="danger" onClick={() => remove(m)}>Remove from team</button>}
          </Menu></td>
        </tr>;
      })}</tbody>
    </table></div>}
  </>;
}

export function AdminCalendar() {
  const today = localDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [data, setData] = useState({ bookings: [], blocked: [] });
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState('');
  const load = () => api('/admin/calendar?month=' + month).then(setData).catch(fail);
  useEffect(() => { load(); }, [month]);

  const closed = Object.fromEntries(data.blocked.map(b => [b.date, b]));
  const byDay = {};
  for (const b of data.bookings) (byDay[b.booking_date] ??= []).push(b);

  async function close(e) {
    e.preventDefault();
    try { await api('/admin/blocked', { method: 'POST', body: { date, reason } }); setReason(''); toast(`${fmtDate(date)} is closed.`); load(); } catch (err) { fail(err); }
  }
  async function reopen(b) {
    if (!await ask({ title: `Reopen ${fmtDate(b.date)}?`, message: 'Customers can book this day again.', confirm: 'Reopen' })) return;
    try { await api(`/admin/blocked/${b.id}`, { method: 'DELETE' }); toast(`${fmtDate(b.date)} is open again.`); load(); } catch (err) { fail(err); }
  }

  return <>
    <PageHead title="Calendar" />
    <div className="cal-page">
      <section className="panel"><Calendar month={month} onMonth={setMonth} day={d => ({
        className: (d === date ? 'on' : '') + (d < today ? ' past' : '') + (closed[d] ? ' closed' : ''), 'aria-pressed': d === date, onClick: () => setDate(d),
        extra: <small>{closed[d]?.reason || (byDay[d] && `${byDay[d].length} booked`)}</small>,
      })} /></section>
      <div>
        <section>
          <h2>{fmtDate(date)}</h2>
          {date.slice(0, 7) === month && (byDay[date]
            ? <ul className="lines">{byDay[date].map(b => <li key={b.id} className="line"><span>Job {b.id}<span className="muted small line-sub">{b.booking_time}</span></span><StatusBadge status={b.status} /></li>)}</ul>
            : <p className="muted">No bookings.</p>)}
          {closed[date] ? <p className="row between"><span>Closed: {closed[date].reason}</span><button className="btn" onClick={() => reopen(closed[date])}>Reopen</button></p> :
            <form className="stack" onSubmit={close}>
              <Field label="Reason to close this day"><input maxLength={100} value={reason} placeholder="Poya day" onChange={e => setReason(e.target.value)} /></Field>
              <div><button className="btn">Close this day</button></div>
            </form>}
        </section>
        <section>
          <h2>Closed days</h2>
          {!data.blocked.length && <p className="muted">None.</p>}
          <ul className="lines">{data.blocked.map(b => <li key={b.id} className="line"><span>{fmtDate(b.date)}<span className="muted small line-sub">{b.reason}</span></span><button className="link" onClick={() => reopen(b)}>Reopen</button></li>)}</ul>
        </section>
      </div>
    </div>
  </>;
}

export function AdminChat() {
  const [sessions, setSessions] = useState(null);
  const [active, setActive] = useState(null);
  const [chat, setChat] = useState(null);
  const [text, setText] = useState('');
  const lastId = useRef(0), log = useRef(), activeRef = useRef(null);
  activeRef.current = active;

  usePoll(() => api('/admin/chats').then(setSessions).catch(() => {}), 5000);
  usePoll(async () => {
    if (!active) return;
    try {
      const data = await api(`/admin/chats/${active}?after=${lastId.current}`);
      if (data.id !== activeRef.current) return; // user switched conversation mid-request
      setChat(c => ({ ...data, messages: [...(c?.id === data.id ? c.messages : []), ...data.messages] }));
      if (data.messages.length) {
        const first = !lastId.current;
        lastId.current = data.messages.at(-1).id;
        setTimeout(() => log.current?.scrollTo({ top: log.current.scrollHeight, behavior: first ? 'instant' : 'smooth' }));
      }
    } catch (e) { fail(e); }
  }, 2500, [active]);

  const open = id => { lastId.current = 0; setChat(null); setActive(id); };
  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try { await api(`/admin/chats/${active}`, { method: 'POST', body: { message: text } }); setText(''); } catch (err) { fail(err); }
  }
  async function setStatus(status) {
    try { await api(`/admin/chats/${active}`, { method: 'PATCH', body: { status } }); setChat(c => ({ ...c, status })); } catch (err) { fail(err); }
  }
  async function remove() {
    if (!await ask({ title: 'Delete conversation?', message: 'This conversation and all its messages are deleted for good.', confirm: 'Delete', danger: true })) return;
    try { await api(`/admin/chats/${active}`, { method: 'DELETE' }); setActive(null); setChat(null); } catch (err) { fail(err); }
  }

  return <>
    <PageHead title="Messages" />
    {!sessions ? <Loading /> : !sessions.length ? <Empty title="No conversations yet"><p className="muted">They appear here when a customer starts a chat on the customer site.</p></Empty> :
      <div className="chat">
        <ul className="chat-list">
          {sessions.map(s => <li key={s.id}><button aria-current={s.id === active || undefined} onClick={() => open(s.id)}>
            <span className="row between"><strong>{s.first_name} {s.last_name}</strong>{s.unread > 0 ? <Badge tone="soon">{s.unread} new</Badge> : s.status === 'closed' && <Badge>Closed</Badge>}</span>
            <span className="chat-last">{s.last_message}</span>
            <small>{s.online ? 'Online now' : fmtTime(s.last_activity)}</small>
          </button></li>)}
        </ul>
        <section className="chat-main">
          {!chat ? (active ? <Loading /> : <p className="muted">Pick a conversation to read and reply.</p>) : <>
            <header className="row between">
              <div><strong>{chat.first_name} {chat.last_name}</strong><span className="muted small line-sub">{chat.email}, {chat.online ? 'online' : 'offline'}</span></div>
              <div className="row">
                <button className="btn small" onClick={() => setStatus(chat.status === 'open' ? 'closed' : 'open')}>{chat.status === 'open' ? 'Close chat' : 'Reopen chat'}</button>
                <button className="btn small" onClick={remove}>Delete</button>
              </div>
            </header>
            <div className="chat-log" ref={log}>
              {chat.messages.map(m => <p key={m.id} className={m.sender === 'admin' ? 'mine' : ''}>{m.message}<time>{new Date(m.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</time></p>)}
            </div>
            <form className="with-btn" onSubmit={send}>
              <input className="input" aria-label="Reply" value={text} onChange={e => setText(e.target.value)} placeholder="Write a reply" maxLength={2000} />
              <button className="btn primary">Send</button>
            </form>
          </>}
        </section>
      </div>}
  </>;
}

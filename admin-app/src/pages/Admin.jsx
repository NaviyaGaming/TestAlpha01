import { JobSheet, StatusBadge, PaidBadge, vehicleName } from './JobSheet';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { Brand, ChartBox, MonthCalendar, usePoll } from '../components';
import { Select } from '../select';
import { RowMenu } from '../rowmenu';
import { ask, useMsg } from '../dialog';
import { STATUSES, money, fmtDate, localDate } from '../lib';

// [group, links, admin only]. Job cards comes first and is the home page: it is where the day's work happens.
const NAV = [
  ['Workshop', [['/', 'fa-clipboard-list', 'Job cards'], ['/customers', 'fa-car', 'Customers'], ['/overview', 'fa-chart-line', 'Overview'], ['/chat', 'fa-comments', 'Messages']]],
  ['Management', [['/services', 'fa-screwdriver-wrench', 'Services'], ['/inventory', 'fa-boxes-stacked', 'Inventory'], ['/staff', 'fa-user-gear', 'Staff'],
    ['/hr', 'fa-id-card', 'HR'], ['/pr', 'fa-bullhorn', 'PR']], true],
];

export function AdminLayout() {
  const { profile, logout } = useAuth();
  const isAdmin = profile.role === 'admin';
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const [business, setBusiness] = useState(false);
  const [toast, setMsg] = useMsg();
  useEffect(() => {
    if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  return <div className="shell">
    {toast}
    <aside className="side-nav">
      <Brand to="/" suffix={isAdmin ? 'Admin' : 'Front desk'} />
      <nav aria-label="Main">
        {NAV.filter(([, , adminOnly]) => isAdmin || !adminOnly).map(([group, links]) => <div key={group} className="side-group">
          <div className="side-label">{group}</div>
          {links.map(([to, icon, label]) => <NavLink key={to} to={to} end={to === '/'}><i className={'fa-solid ' + icon} /> {label}</NavLink>)}
        </div>)}
      </nav>
    </aside>
    <div className="shell-main">
      <header className="topbar">
        <div className="topbar-end">
          <RowMenu label="Settings" trigger={<i className="fa-solid fa-gear" />}>
            {isAdmin && <button role="menuitem" onClick={() => setBusiness(true)}><i className="fa-solid fa-store" /> Business details</button>}
            <Link role="menuitem" to="/calendar"><i className="fa-regular fa-calendar" /> Calendar and closed days</Link>
            <button role="menuitemcheckbox" aria-checked={dark} onClick={() => setDark(d => !d)}>
              <i className={'fa-solid ' + (dark ? 'fa-moon' : 'fa-sun')} /> Dark mode <span className="switch" aria-hidden="true" />
            </button>
          </RowMenu>
          <RowMenu label="Account" trigger={<span className="avatar">{(profile.name || profile.email)[0].toUpperCase()}</span>}>
            <div className="menu-head"><strong>{profile.name || profile.email}</strong>{profile.name && <span>{profile.email}</span>}</div>
            <button role="menuitem" onClick={logout}><i className="fa-solid fa-arrow-right-from-bracket" /> Log out</button>
          </RowMenu>
        </div>
      </header>
      <main className="page"><Outlet /></main>
    </div>
    {business && <BusinessDetails close={() => setBusiness(false)} saved={msg => { setBusiness(false); setMsg(msg); }} />}
  </div>;
}

// Popup for the details printed on invoices.
function BusinessDetails({ close, saved }) {
  const dialog = useRef(null);
  const [biz, setBiz] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current.showModal();
    api('/admin/business').then(setBiz).catch(e => setError(e.message));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { saved((await api('/admin/business', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) })).message); }
    catch (err) { setError(err.message); setBusy(false); }
  }

  return <dialog ref={dialog} className="dialog member-dialog" aria-labelledby="biz-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={submit}>
      <div className="dialog-head">
        <div><h3 id="biz-title">Business details</h3><p className="muted small">Printed at the bottom of every invoice.</p></div>
        <button type="button" className="icon-btn" aria-label="Close" disabled={busy} onClick={close}><i className="fa-solid fa-xmark" /></button>
      </div>
      {!biz ? !error && <p className="muted">Loading...</p> : <>
        <label>Business name<input name="name" required maxLength={100} defaultValue={biz.name} autoFocus /></label>
        <label>Address<input name="address" maxLength={200} defaultValue={biz.address} /></label>
        <div className="member-grid">
          <label>Phone<input name="phone" type="tel" maxLength={30} defaultValue={biz.phone} /></label>
          <label>Email<input name="email" type="email" maxLength={254} defaultValue={biz.email} /></label>
        </div>
      </>}
      {error && <p className="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button>
        <button className="btn" disabled={busy || !biz}>{busy ? 'Saving...' : 'Save details'}</button>
      </div>
    </form>
  </dialog>;
}


function TeamStatus({ mechanics }) {
  const free = mechanics.filter(m => m.is_available).length;
  return (
    <section className="team-strip" aria-label="Mechanic availability">
      <strong>{free} of {mechanics.length} mechanics free</strong>
      <ul>
        {mechanics.map(m => <li key={m.id} className={m.is_available ? 'free' : 'busy'}>
          {m.name}<span className="sr-only">{m.is_available ? ', free' : ', on a job'}</span>
        </li>)}
      </ul>
    </section>
  );
}

export function Dashboard() {
  const isAdmin = useAuth().profile.role === 'admin';
  const [stats, setStats] = useState(null);
  const [toast, setMsg] = useMsg();
  useEffect(() => { api('/admin/dashboard').then(setStats).catch(e => setMsg(e.message)); }, []);
  if (!stats) return toast || <p className="muted">Loading...</p>;
  const popular = Object.entries(stats.popular).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const most = popular[0]?.[1] || 1;
  return <>
    {toast}
    <div className="page-head">
      <div><h1>Overview</h1><p className="muted">Bookings, payments and what customers think of the work.</p></div>
      {isAdmin && <button type="button" className="btn btn-outline" title="All bookings except cancelled"
        onClick={() => download('/admin/export.csv', 'torquepoint_bookings.csv').catch(e => setMsg(e.message))}>Export CSV</button>}
    </div>

    <TeamStatus mechanics={stats.mechanics} />

    <dl className="figures">
      <div><dt>Bookings</dt><dd>{stats.totalBookings}</dd></div>
      {isAdmin && <div><dt>Revenue paid</dt><dd>{money(stats.totalRevenue)}</dd></div>}
      <div><dt>Waiting for payment</dt><dd>{stats.unpaid}</dd></div>
    </dl>

    <div className="charts-grid">
      {isAdmin && <section className="panel"><h2>Revenue, last 7 days</h2>
        <ChartBox config={{
          type: 'bar',
          data: { labels: Object.keys(stats.revenue).map(d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })),
            datasets: [{ label: 'Revenue (Rs.)', data: Object.values(stats.revenue), backgroundColor: '#0052CC', borderRadius: 3, maxBarThickness: 36 }] },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
            scales: { x: { grid: { display: false } }, y: { beginAtZero: true, border: { display: false }, grid: { color: 'rgba(127,127,127,.15)' } } } },
        }} />
      </section>}
      <section className="panel"><h2>Most booked services</h2>
        {!popular.length ? <p className="muted">No bookings yet.</p> :
          <ol className="ranking">{popular.map(([name, count]) => <li key={name}>
            <span className="ranking-name">{name}</span>
            <span className="ranking-bar" style={{ '--share': count / most }} />
            <span className="num">{count}</span>
          </li>)}</ol>}
      </section>
    </div>

    <section className="panel">
      <h2>Customer ratings</h2>
      {stats.ratings.length === 0 ? <p className="muted">No ratings yet. Customers can rate a job once it is completed.</p> : (
        <div className="ratings-grid">
          {stats.ratings.map((r, i) => (
            <figure key={i} className="rating-card">
              <div className="row between"><strong>{r.profiles?.name || 'Customer'}</strong>
                <span className="stars-static" aria-label={`${r.rating} out of 5`}>{[1, 2, 3, 4, 5].map(n => <i key={n} className={(n <= r.rating ? 'fa-solid' : 'fa-regular') + ' fa-star'} />)}</span></div>
              <blockquote>{r.review || <span className="muted">No written review.</span>}</blockquote>
              <figcaption className="muted small">{r.bookings?.service_name}, {r.bookings?.vehicle_details}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  </>;
}

function TeamEditor({ job, close, save }) {
  const dialog = useRef(null);
  const [team, setTeam] = useState(null);
  const multiple = Array.isArray(job.mechanic_ids);
  const previous = job.mechanic_ids ?? (job.assigned_mechanic_id ? [job.assigned_mechanic_id] : []);
  const [ids, setIds] = useState(previous);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current.showModal();
    api('/admin/team').then(setTeam).catch(e => setError(e.message));
  }, []);

  async function submit() {
    setBusy(true);
    try {
      await api(`/admin/bookings/${job.id}/mechanics`, { method: 'PATCH', body: { ids, previous } });
      save();
    } catch (e) { setError(e.message); setBusy(false); }
  }

  return <dialog ref={dialog} className="team-editor" aria-labelledby="team-title" onCancel={e => busy ? e.preventDefault() : close()}>
    <h2 id="team-title">{multiple ? 'Assign mechanics' : 'Assign mechanic'}</h2>
    <p className="muted">#INV-{job.id} · {job.vehicle_details}</p>
    <p className="small">{multiple ? 'Select one or more mechanics. Uncheck a name to release it.' : 'Select one available mechanic or leave the job unassigned.'}</p>
    {!multiple && <label className="list-row"><input type="radio" name="mechanic" disabled={busy} checked={!ids.length} onChange={() => setIds([])} />Unassigned</label>}
    {error && <p role="alert" className="danger">{error}</p>}
    {team?.length === 0 && <p>Add mechanics in Staff first.</p>}
    {team?.map(m => {
      const taken = !m.is_available && !previous.includes(m.id);
      return <label key={m.id} className="list-row">
        <input type={multiple ? "checkbox" : "radio"} name="mechanic" checked={ids.includes(m.id)} disabled={busy || taken}
          onChange={e => setIds(!multiple ? [m.id] : e.target.checked ? [...ids, m.id] : ids.filter(id => id !== m.id))} />
        {m.name} <span className="muted">#{m.id} {taken && '· Busy'}</span>
      </label>;
    })}
    <div className="row between">
      <button className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button>
      <button className="btn" disabled={busy || !team} onClick={submit}>{multiple ? `Save team (${ids.length})` : 'Save assignment'}</button>
    </div>
  </dialog>;
}

export function JobCards() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(null); // { job, tab } for the JobSheet popup
  const [editing, setEditing] = useState(null);
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState({ search: '', status: '' });
  const [toast, setMsg] = useMsg();
  const qs = () => new URLSearchParams(filter).toString();

  const loadRows = () => api('/admin/bookings?' + qs()).then(setRows).catch(e => setMsg(e.message));
  const [mechanics, setMechanics] = useState(null);
  const loadTeam = () => api('/admin/team').then(setMechanics).catch(e => setMsg(e.message));
  usePoll(loadTeam, 30000);
  useEffect(() => { loadRows(); }, [filter.status]);
  function refreshJobs() {
    loadRows();
    loadTeam();
  }
  async function act(promise) {
    try { setMsg((await promise).message); } catch (e) { setMsg(e.message); }
    refreshJobs();
  }
  const setStatus = (id, status) => act(api(`/bookings/${id}/status`, { method: 'PATCH', body: { status } }));
  const markPaid = async b => await ask({ title: 'Mark as paid?', message: `Mark #INV-${b.id} as paid for ${money(b.price)} including parts and email the invoice to the customer?`, confirm: 'Mark paid', icon: 'fa-money-bill' }) &&
    act(api(`/admin/bookings/${b.id}/paid`, { method: 'POST', body: { total: b.price } }));

  return <>
    {toast}
    <div className="page-head"><div>
      <h1>Job cards</h1>
      <p className="muted">{rows ? `${rows.length} job${rows.length === 1 ? '' : 's'}. ` : ''}Open a card for details, parts and customer updates.</p>
    </div></div>
    {sheet && <JobSheet {...sheet} close={() => { setSheet(null); loadRows(); }} />}
    {mechanics && <TeamStatus mechanics={mechanics} />}
    {editing && <TeamEditor job={editing} close={() => { setEditing(null); loadRows(); }}
      save={() => { setEditing(null); setMsg('Mechanics updated.'); refreshJobs(); }} />}
    <form className="toolbar" role="search" onSubmit={e => { e.preventDefault(); loadRows(); }}>
      <input type="search" className="grow" aria-label="Search jobs" placeholder="Plate, vehicle, customer email, service or job number" value={filter.search} onChange={e => setFilter({ ...filter, search: e.target.value })} />
      <button className="btn btn-outline">Search</button>
    </form>
    <div className="status-pills" role="group" aria-label="Filter by stage">
      {[['', 'All active'], ...STATUSES.map(s => [s, s]), ['Cancelled', 'Cancelled']].map(([value, label]) =>
        <button key={label} type="button" className="chip" data-status={value || undefined} aria-pressed={filter.status === value}
          onClick={() => setFilter({ ...filter, status: value })}>{label}</button>)}
    </div>

    {!rows && <p className="muted">Loading jobs...</p>}
    {rows?.length === 0 && <div className="card empty-state"><i className="fa-solid fa-clipboard-list" /><h3>No jobs found</h3><p className="muted">Try another status or search.</p></div>}
    <div className="job-board">
      {rows?.map(b => {
        const open = tab => setSheet({ job: b, tab });
        return <article key={b.id} className="job-tile" data-status={b.status}>
          <div className="job-tile-top"><span className="mono small muted">#INV-{b.id}</span><StatusBadge status={b.status} noShow={b.noShow} /></div>
          <div>
            <h3><button className="job-open" onClick={() => open('overview')}>{vehicleName(b)}</button></h3>
            <p className="muted small">{[b.vehicles?.plate_no, `${b.vehicle_mileage} km`].filter(Boolean).join(' · ')}</p>
          </div>
          <ul className="job-facts">
            <li><i className="fa-regular fa-user" /> <span>{b.profiles?.name || b.profiles?.email}</span></li>
            <li><i className="fa-regular fa-calendar" /> <span>{fmtDate(b.booking_date)} · {b.booking_time}</span></li>
            <li><i className="fa-solid fa-wrench" /> <span>{b.items.map(item => item.service_name).join(', ')}</span></li>
            {b.parts.length > 0 && <li><i className="fa-solid fa-box-open" /> <span>{b.parts.reduce((n, p) => n + p.quantity, 0)} parts · {money(b.partsTotal)}</span></li>}
            <li><i className="fa-solid fa-user-gear" /> {b.team.length ? <span>{b.team.join(', ')}</span> : <span className="muted">Unassigned</span>}</li>
          </ul>
          <div className="job-tile-total"><strong className="mono">{money(b.price)}</strong><PaidBadge job={b} /></div>
          <div className="job-tile-actions">
            {['Completed', 'Cancelled'].includes(b.status) ? <span className="grow" /> :
              <Select aria-label={`Change status of job ${b.id}`} value="" placeholder="Change status"
                onChange={s => setStatus(b.id, s)} options={STATUSES.filter(s => s !== b.status)} />}
            <button className="btn-sm icon-only" title="Parts" aria-label={`Parts for job ${b.id}`} onClick={() => open('parts')}><i className="fa-solid fa-box-open" /></button>
            {b.status !== 'Cancelled' && <button className="btn-sm icon-only" title="Update customer" aria-label={`Send customer update for job ${b.id}`} onClick={() => open('updates')}><i className="fa-solid fa-bell" /></button>}
            <RowMenu label={`Actions for job ${b.id}`}>
              {!b.paid_at && b.status !== 'Cancelled' &&
                <button role="menuitem" onClick={() => markPaid(b)}><i className="fa-solid fa-money-bill" /> Mark as paid</button>}
              {!['Completed', 'Cancelled', 'Ready for Pickup'].includes(b.status) &&
                <button role="menuitem" onClick={() => setEditing(b)}><i className="fa-solid fa-user-gear" /> {b.team.length ? 'Edit mechanics' : 'Assign mechanics'}</button>}
              {profile.role === 'admin' && <button role="menuitem" onClick={() => navigate('/inventory?job=' + b.id)}>
                <i className="fa-solid fa-boxes-stacked" /> Inventory for job</button>}
              <button role="menuitem" onClick={() => download(`/bookings/${b.id}/invoice`, `TorquePoint-Invoice-${b.id}.pdf`)}><i className="fa-solid fa-file-pdf" /> Download invoice</button>
            </RowMenu>
          </div>
        </article>;
      })}
    </div>
  </>;
}

export function AdminServices() {
  const [list, setList] = useState([]);
  const [search, setSearch] = useState('');
  const [model, setModel] = useState('');
  const [sort, setSort] = useState('name');
  const models = [...new Set(list.map(s => s.model).filter(Boolean))].sort();
  const visible = list.filter(s => (!model || (s.model || '*') === model) &&
    [s.service_name, s.description, s.model, s.category].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())))
    .sort((a, b) => (sort === 'price' ? a.price - b.price : 0) ||
      a.service_name.localeCompare(b.service_name) || (a.model || '').localeCompare(b.model || ''));
  const [toast, setMsg] = useMsg();
  const load = () => api('/admin/services').then(setList).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const editor = useRef(null);

  function openEditor(service) {
    setEditing(service);
    editor.current.open = true;
    editor.current.scrollIntoView({ block: 'center' });
  }
  function closeEditor() {
    setEditing(null);
    editor.current.open = false;
  }
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setSaving(true);
    try {
      await api(editing ? `/admin/services/${editing.id}` : '/admin/services', {
        method: editing ? 'PATCH' : 'POST', body: Object.fromEntries(new FormData(form)),
      });
      form.reset();
      setMsg(editing ? 'Service updated.' : 'Service added.');
      closeEditor();
      load();
    } catch (err) { setMsg(err.message); }
    finally { setSaving(false); }
  }
  async function remove(s) {
    if (!await ask({ title: 'Delete service?', message: `"${s.service_name}" will be removed. Existing bookings keep their price.`, confirm: 'Delete', danger: true })) return;
    try { await api(`/admin/services/${s.id}`, { method: 'DELETE' }); load(); } catch (err) { setMsg(err.message); }
  }

  return <>
    {toast}
    <div className="page-head"><div><h1>Services</h1><p className="muted">Packages and prices customers can book.</p></div></div>
    <details ref={editor} className="new-service" onToggle={e => { if (!e.currentTarget.open) setEditing(null); }}>
      <summary className="btn">{editing ? 'Edit service' : 'Add service'}</summary>
      <form key={editing?.id || 'new'} className="card form-grid" onSubmit={save}>
        <label>Vehicle Model <span className="muted small">(blank = all vehicles)</span>
          <input name="model" maxLength={60} defaultValue={editing?.model || ''} placeholder="e.g., Corolla" /></label>
        <label>Service Name<input name="service_name" required maxLength={100} defaultValue={editing?.service_name} placeholder="e.g., AC Service" /></label>
        <label>Price (Rs.)<input name="price" type="number" min="0.01" step="0.01" required defaultValue={editing?.price} placeholder="e.g., 7500" /></label>
        <label>Est. Time<input name="est_time" required maxLength={40} defaultValue={editing?.est_time} placeholder="e.g., 2 Hours" /></label>
        <label className="span2">Description<input name="description" maxLength={300} defaultValue={editing?.description || ''} placeholder="Brief description of service" /></label>
        <div className="row">
          <button className="btn" disabled={saving}>{editing ? 'Save changes' : 'Add service'}</button>
          <button type="button" className="btn btn-outline" disabled={saving} onClick={closeEditor}>Cancel</button>
        </div>
      </form>
    </details>
    <div className="toolbar">
      <input type="search" className="grow" aria-label="Search services" placeholder="Search services, models or categories" value={search} onChange={e => setSearch(e.target.value)} />
      <Select searchable aria-label="Vehicle model" value={model} onChange={setModel}
        options={[{ value: '', label: 'All packages' }, { value: '*', label: 'All vehicles (default)' }, ...models]} />
      <Select aria-label="Sort services" value={sort} onChange={setSort}
        options={[{ value: 'name', label: 'Service A-Z' }, { value: 'price', label: 'Lowest price first' }]} />
    </div>
    <p className="muted small">{visible.length} of {list.length} packages. Model prices override matching general services. Customers see packages filtered by vehicle type and fuel.</p>
    <div className="table-card">
      <table className="data-table">
        <thead><tr><th>Applies To</th><th>Service</th><th>Description</th><th>Price</th><th>Time</th><th /></tr></thead>
        <tbody>
          {!visible.length && <tr><td colSpan={6} className="center muted">No matching services.</td></tr>}
          {visible.map(s => (
          <tr key={s.id}>
            <td>{s.model || <span className="muted">All vehicles</span>}</td><td>{s.service_name}<div className="muted small">{s.category}</div></td>
            <td className="muted small">{s.description}</td><td className="mono">{money(s.price)}</td><td>{s.est_time}</td>
            <td className="row-actions"><RowMenu label={`Actions for ${s.service_name}`}>
              <button role="menuitem" disabled={saving} onClick={() => openEditor(s)}><i className="fa-solid fa-pen" /> Edit</button>
              <button role="menuitem" className="danger" onClick={() => remove(s)}><i className="fa-solid fa-trash" /> Delete</button>
            </RowMenu></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  </>;
}

const ROLES = {
  admin: { label: 'Admin', plural: 'Admins', icon: 'fa-user-shield', color: '#0052CC', hint: 'Full access, including services, stock, staff and revenue.' },
  staff: { label: 'Front desk', plural: 'Front desk', icon: 'fa-id-badge', color: '#8B5CF6', hint: 'Job cards, payments, calendar and messages. No revenue, services or staff.' },
  mechanic: { label: 'Mechanic', plural: 'Mechanics', icon: 'fa-wrench', color: '#F59E0B', hint: 'Can be assigned to jobs. With a login they see their own job board.' },
};

// Popup to add a team member, or (with `mechanic`) to give an existing mechanic a login.
function AddMember({ mechanic, close, saved }) {
  const dialog = useRef(null);
  const [role, setRole] = useState(mechanic ? 'mechanic' : 'staff');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current.showModal(); }, []);
  const loginOptional = role === 'mechanic' && !mechanic;

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const body = { ...Object.fromEntries(new FormData(e.target)), role, mechanic_id: mechanic?.id };
      saved((await api('/admin/team', { method: 'POST', body })).message);
    } catch (err) { setError(err.message); setBusy(false); }
  }

  return <dialog ref={dialog} className="dialog member-dialog" aria-labelledby="member-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={submit}>
      <div className="row between">
        <h3 id="member-title">{mechanic ? `Give ${mechanic.name} a login` : 'Add team member'}</h3>
        <button type="button" className="icon-btn" aria-label="Close" disabled={busy} onClick={close}><i className="fa-solid fa-xmark" /></button>
      </div>
      {!mechanic && <fieldset className="role-pick">
        <legend>Role</legend>
        {Object.entries(ROLES).map(([key, r]) => (
          <label key={key} className="role-option" style={{ '--accent': r.color }}>
            <input type="radio" name="role" value={key} checked={role === key} onChange={() => setRole(key)} />
            <i className={'fa-solid ' + r.icon} />{r.label}
          </label>
        ))}
      </fieldset>}
      <p className="muted small">{mechanic ? 'They sign in at this site and see only their own job board.' : ROLES[role].hint}</p>
      {!mechanic && <label>Full name<input name="name" required maxLength={100} autoFocus /></label>}
      <div className="member-grid">
        <label><span>Email {loginOptional && <span className="muted small">(optional)</span>}</span>
          <input name="email" type="email" required={!loginOptional} maxLength={254} autoFocus={Boolean(mechanic)} /></label>
        <label><span>Phone <span className="muted small">(optional)</span></span><input name="phone" type="tel" maxLength={30} /></label>
      </div>
      <label><span>Password {loginOptional && <span className="muted small">(needed with an email)</span>}</span>
        <div className="input-wrap">
          <input name="password" type={show ? 'text' : 'password'} minLength={6} required={!loginOptional} autoComplete="new-password" />
          <button type="button" className="eye" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
            <i className={'fa-regular ' + (show ? 'fa-eye-slash' : 'fa-eye')} />
          </button>
        </div>
      </label>
      <p className="muted small">
        {loginOptional ? 'Leave email and password blank for a mechanic who will not sign in. ' : ''}
        At least 6 characters; share it with them. If the email already has a customer account, they keep their own password.
      </p>
      {error && <p className="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? <><i className="fa-solid fa-spinner fa-spin" /> Saving...</> : mechanic ? 'Create login' : 'Add member'}</button>
      </div>
    </form>
  </dialog>;
}

export function AdminTeam() {
  const { profile } = useAuth();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(null); // {} = new member, { mechanic } = give that mechanic a login
  const [toast, setMsg] = useMsg();
  const load = () => api('/admin/mechanics').then(setData).catch(e => setMsg(e.message));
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
    try { setMsg((await request).message); load(); } catch (e) { setMsg(e.message); }
  }
  async function edit(m) {
    const v = await ask({ title: 'Edit details', message: m.email, fields: [{ name: 'name', label: 'Full name', value: m.name }, { name: 'phone', label: 'Phone', value: m.phone }] });
    if (v) run(api(`/admin/team/${m.user.id}`, { method: 'PATCH', body: v }));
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
    {toast}
    {adding && <AddMember mechanic={adding.mechanic} close={() => setAdding(null)} saved={msg => { setAdding(null); setMsg(msg); load(); }} />}
    <div className="page-head">
      <div><h1>Staff</h1><p className="muted">Admins, front-desk staff and mechanics. Adding someone creates their sign-in.</p></div>
      <button className="btn" onClick={() => setAdding({})}><i className="fa-solid fa-user-plus" /> Add member</button>
    </div>
    <div className="toolbar">
      <input type="search" className="grow" aria-label="Search staff" placeholder="Search by name, email or phone" value={search} onChange={e => setSearch(e.target.value)} />
    </div>
    <div className="status-pills" aria-label="Filter by role">
      {[['', 'Everyone'], ...Object.entries(ROLES).map(([key, r]) => [key, r.plural])].map(([value, label]) =>
        <button key={label} type="button" className="chip" aria-pressed={filter === value} onClick={() => setFilter(value)}>
          {label} <span className="chip-count">{members.filter(m => !value || m.role === value).length}</span>
        </button>)}
    </div>
    <div className="table-card">
      <table className="data-table team-table">
        <thead><tr><th>Member</th><th>Role</th><th>Phone</th><th>Status</th><th /></tr></thead>
        <tbody>
          {!data && <tr><td colSpan={5} className="center muted">Loading...</td></tr>}
          {data && !visible.length && <tr><td colSpan={5} className="center muted">No matching team members.</td></tr>}
          {visible.map(m => {
            const r = ROLES[m.role], you = m.user?.id === profile.id;
            return <tr key={m.key}>
              <td><div className="member-cell" style={{ '--accent': r.color }}>
                <span className="avatar">{(m.name || m.email)[0].toUpperCase()}</span>
                <div>
                  <strong>{m.name || m.email}</strong>{you && <span className="muted small"> (you)</span>}
                  <div className="muted small">{!m.email ? 'No login' : m.name ? m.email : ''}</div>
                </div>
              </div></td>
              <td><span className="badge role-badge" style={{ '--accent': r.color }}><i className={'fa-solid ' + r.icon} /> {r.label}</span></td>
              <td>{m.phone || <span className="muted">-</span>}</td>
              <td>{m.mechanic
                ? <span className={'badge ' + (m.mechanic.is_available ? 'badge-success' : 'badge-warning')}>{m.mechanic.is_available ? 'Available' : 'On a job'}</span>
                : <span className="muted small">Can sign in</span>}</td>
              <td className="row-actions"><RowMenu label={`Actions for ${m.name || m.email}`}>
                {m.user && <button role="menuitem" onClick={() => edit(m)}><i className="fa-solid fa-pen" /> Edit details</button>}
                {m.mechanic && !m.user && <button role="menuitem" onClick={() => setAdding({ mechanic: m.mechanic })}><i className="fa-solid fa-key" /> Give login</button>}
                {m.mechanic && m.user && <button role="menuitem" onClick={() => removeLogin(m)}><i className="fa-solid fa-user-slash" /> Remove login</button>}
                {!you && <button role="menuitem" className="danger" onClick={() => remove(m)}><i className="fa-solid fa-user-minus" /> Remove from team</button>}
              </RowMenu></td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </>;
}

export function AdminCalendar() {
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [data, setData] = useState({ bookings: [], blocked: [] });
  const [form, setForm] = useState({ date: '', reason: '' });
  const [toast, setMsg] = useMsg();
  const reasonRef = useRef();
  const load = () => api('/admin/calendar?month=' + month).then(setData).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, [month]);

  const blocked = Object.fromEntries(data.blocked.map(b => [b.date, b]));
  const byDay = {};
  for (const b of data.bookings) (byDay[b.booking_date] ??= []).push(b);
  const today = localDate();

  async function block(e) {
    e.preventDefault();
    try { await api('/admin/blocked', { method: 'POST', body: form }); setForm({ date: '', reason: '' }); load(); } catch (err) { setMsg(err.message); }
  }
  async function unblock(b) {
    if (!await ask({ title: 'Reopen this day?', message: `Customers can book ${fmtDate(b.date)} again.`, confirm: 'Reopen', icon: 'fa-calendar-check' })) return;
    try { await api(`/admin/blocked/${b.id}`, { method: 'DELETE' }); load(); } catch (err) { setMsg(err.message); }
  }

  return <>
    {toast}
    <div className="page-head"><div><h1>Calendar</h1><p className="muted">Bookings by day. Close a day to stop new bookings on it.</p></div></div>
    <div className="book-layout admin-cal">
      <MonthCalendar month={month} setMonth={setMonth} dayProps={d => ({
        className: [d < today && 'past', blocked[d] && 'blocked'].filter(Boolean).join(' '),
        onClick: () => { if (!blocked[d]) { setForm(f => ({ ...f, date: d })); reasonRef.current?.focus(); } },
        children: <>
          {blocked[d] && <div className="tag">{blocked[d].reason}</div>}
          {byDay[d]?.map(b => <div key={b.id} className="inv-badge" title={`${b.booking_time} · ${b.status}`}>#INV-{b.id}</div>)}
        </>,
      })} />
      <div>
        <form className="card stack" onSubmit={block}>
          <h3>Close a day</h3>
          <label>Date<input type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label>
          <label>Reason<input ref={reasonRef} placeholder="e.g., Poya Day" value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} /></label>
          <button className="btn">Close this day</button>
        </form>
        <div className="card">
          <h3>Closed days</h3>
          {data.blocked.length === 0 && <p className="muted">No closed days. Every open day can be booked.</p>}
          {data.blocked.map(b => (
            <div key={b.id} className="row between list-row">
              <span className="mono danger small">{fmtDate(b.date)}</span><span className="muted small grow">{b.reason}</span>
              <button className="btn-sm danger icon-only" onClick={() => unblock(b)} title="Reopen this day" aria-label={`Reopen ${fmtDate(b.date)}`}><i className="fa-solid fa-xmark" /></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  </>;
}

export function AdminChat() {
  const [sessions, setSessions] = useState([]);
  const [active, setActive] = useState(null);
  const [chat, setChat] = useState(null);
  const [text, setText] = useState('');
  const [toast, setMsg] = useMsg();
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
        lastId.current = data.messages.at(-1).id;
        setTimeout(() => log.current && (log.current.scrollTop = log.current.scrollHeight));
      }
    } catch (e) { setMsg(e.message); }
  }, 2500, [active]);

  const open = id => { lastId.current = 0; setChat(null); setActive(id); };
  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try { await api(`/admin/chats/${active}`, { method: 'POST', body: { message: text } }); setText(''); } catch (err) { setMsg(err.message); }
  }
  async function setStatus(status) {
    try { await api(`/admin/chats/${active}`, { method: 'PATCH', body: { status } }); setChat(c => ({ ...c, status })); } catch (err) { setMsg(err.message); }
  }
  async function remove() {
    if (!await ask({ title: 'Delete conversation?', message: 'This conversation and all its messages will be deleted.', confirm: 'Delete', danger: true })) return;
    try { await api(`/admin/chats/${active}`, { method: 'DELETE' }); setActive(null); setChat(null); } catch (err) { setMsg(err.message); }
  }

  return <>
    {toast}
    <div className="page-head"><div><h1>Messages</h1><p className="muted">Chats started from the customer site.</p></div></div>
    <div className="chat-admin">
      <div className="card chat-list">
        {sessions.length === 0 && <p className="muted">No conversations yet. They appear here when a customer starts a chat.</p>}
        {sessions.map(s => (
          <button key={s.id} className={'chat-item' + (s.id === active ? ' active' : '')} onClick={() => open(s.id)}>
            <div className="row between">
              <strong>{s.online && <span className="mech-dot on" />}{s.first_name} {s.last_name}</strong>
              {s.unread > 0 && <span className="badge badge-danger">{s.unread}</span>}
            </div>
            <div className="muted small ellipsis">{s.last_message}</div>
            <div className="muted small">{s.status === 'closed' ? 'Closed · ' : ''}{new Date(s.last_activity).toLocaleString()}</div>
          </button>
        ))}
      </div>
      <div className="card chat-main">
        {!chat ? <p className="muted center chat-empty">{active ? 'Loading...' : 'Pick a conversation to read and reply.'}</p> : <>
          <div className="row between chat-head">
            <div><strong>{chat.first_name} {chat.last_name}</strong> <span className="muted small">{chat.email} · {chat.online ? 'Online' : 'Offline'}</span></div>
            <div className="row">
              <button className="btn-sm icon-only" onClick={() => setStatus(chat.status === 'open' ? 'closed' : 'open')}
                title={chat.status === 'open' ? 'Close chat' : 'Reopen chat'} aria-label={chat.status === 'open' ? 'Close chat' : 'Reopen chat'}>
                <i className={'fa-solid ' + (chat.status === 'open' ? 'fa-lock' : 'fa-lock-open')} /></button>
              <button className="btn-sm danger icon-only" onClick={remove} title="Delete chat" aria-label="Delete chat"><i className="fa-solid fa-trash" /></button>
            </div>
          </div>
          <div className="chat-log tall" ref={log}>
            {chat.messages.map(m => <div key={m.id} className={'msg ' + (m.sender === 'admin' ? 'user' : 'admin')}>{m.message}<time>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>)}
          </div>
          <form className="composer" onSubmit={send}>
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Type a reply..." maxLength={2000} />
            <button className="btn" title="Send" aria-label="Send message"><i className="fa-solid fa-paper-plane" /></button>
          </form>
        </>}
      </div>
    </div>
  </>;
}

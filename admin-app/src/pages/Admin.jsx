import { JobSheet, StatusBadge, PaidBadge, vehicleName } from './JobSheet';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../auth';
import { Brand, ChartBox, MonthCalendar, usePoll } from '../components';
import { Select } from '../select';
import { RowMenu } from '../rowmenu';
import { ask, useMsg } from '../dialog';
import { STATUSES, money, fmtDate, localDate } from '../lib';

const PALETTE = ['#0052CC', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#0EA5E9', '#EC4899', '#D97706', '#14B8A6', '#6366F1'];

const NAV = [
  ['Overview', [['/', 'fa-gauge', 'Dashboard'], ['/job-cards', 'fa-clipboard-list', 'Job Cards']]],
  ['Management', [['/services', 'fa-screwdriver-wrench', 'Services'], ['/inventory', 'fa-boxes-stacked', 'Inventory'], ['/mechanics', 'fa-users', 'Staff']], 'admin'],
  ['Support', [['/chat', 'fa-comments', 'Messages']]],
  ['Settings', [['/calendar', 'fa-calendar-days', 'Calendar']]],
];

export function AdminLayout() {
  const { profile, logout } = useAuth();
  const isAdmin = profile.role === 'admin';
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  return <div className="admin-shell">
    <aside className="side-nav">
      <Brand to="/" suffix={isAdmin ? 'Admin' : 'Staff'} />
      <nav>
        {NAV.filter(([, , only]) => !only || only === profile.role).map(([group, links]) => <div key={group} className="side-group">
          <div className="side-label">{group}</div>
          {links.map(([to, icon, label]) => <NavLink key={to} to={to} end={to === '/'}><i className={'fa-solid ' + icon} /> {label}</NavLink>)}
        </div>)}
      </nav>
      <div className="side-foot">
        <div className="side-user">
          <span className="avatar">{(profile.name || profile.email)[0].toUpperCase()}</span>
          <div><strong>{profile.name || (isAdmin ? 'Admin' : 'Staff')}</strong><div className="muted small">{profile.email}</div></div>
        </div>
        <div className="row">
          <button className="theme-toggle" onClick={() => setDark(d => !d)} aria-label="Toggle dark mode"><i className={'fa-solid ' + (dark ? 'fa-sun' : 'fa-moon')} /></button>
          <button className="btn-sm danger side-logout" onClick={logout}><i className="fa-solid fa-right-from-bracket" /> Log out</button>
        </div>
      </div>
    </aside>
    <main className="container wide"><Outlet /></main>
  </div>;
}


function TeamStatus({ mechanics }) {
  const available = mechanics.filter(m => m.is_available).length;
  return (
    <div className="card mech-team">
      <div>
        <div className="stat-label">MECHANIC TEAM STATUS</div>
        <div className="mech-list">
          {mechanics.map(m => <span key={m.id} className="mech-item"><span className={'mech-dot ' + (m.is_available ? 'on' : 'off')} />{m.name} <span className="muted small">({m.is_available ? 'Available' : 'Busy'})</span></span>)}
        </div>
      </div>
      <div className="center"><div className="stat-value">{available} / {mechanics.length}</div><div className="stat-label">Available Now</div></div>
    </div>
  );
}

export function Dashboard() {
  const isAdmin = useAuth().profile.role === 'admin';
  const [stats, setStats] = useState(null);
  const [toast, setMsg] = useMsg();
  useEffect(() => { api('/admin/dashboard').then(setStats).catch(e => setMsg(e.message)); }, []);
  if (!stats) return toast || <p className="muted">Loading...</p>;
  return <>
    {toast}
    <div className="page-head"><h1>Service Center Overview</h1></div>

    <TeamStatus mechanics={stats.mechanics} />

    <div className="stats-grid">
      <div className="card stat-card"><i className="fa-solid fa-car-side" /><div className="stat-label">TOTAL BOOKINGS</div><div className="stat-value">{stats.totalBookings}</div></div>
      {isAdmin && <div className="card stat-card"><i className="fa-solid fa-arrow-trend-up success" /><div className="stat-label">REVENUE (PAID)</div><div className="stat-value">{money(stats.totalRevenue)}</div></div>}
      <div className="card stat-card"><i className="fa-solid fa-hourglass-half warning" /><div className="stat-label">UNPAID BOOKINGS</div><div className="stat-value">{stats.unpaid}</div></div>
    </div>

    <div className="charts-grid">
      {isAdmin && <div className="card"><h3>Revenue (Last 7 Days)</h3>
        <ChartBox config={{
          type: 'bar',
          data: { labels: Object.keys(stats.revenue).map(d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })),
            datasets: [{ label: 'Revenue (Rs.)', data: Object.values(stats.revenue), backgroundColor: 'rgba(0,82,204,0.6)', borderRadius: 4 }] },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } },
        }} />
      </div>}
      <div className="card popular-services"><h3>Most Popular Services</h3>
        <ChartBox config={{
          type: 'pie',
          data: { labels: Object.keys(stats.popular), datasets: [{ data: Object.values(stats.popular), backgroundColor: PALETTE }] },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } } },
        }} />
        {isAdmin && <button type="button" className="btn btn-outline" title="Export all bookings except cancelled"
          onClick={() => download('/admin/export.csv', 'torquepoint_bookings.csv').catch(e => setMsg(e.message))}>
          <i className="fa-solid fa-file-csv" /> Export CSV
        </button>}
      </div>
    </div>

    <div className="card">
      <h3>Customer Feedback & Ratings</h3>
      {stats.ratings.length === 0 ? <p className="muted center">No customer ratings yet.</p> : (
        <div className="ratings-grid">
          {stats.ratings.map((r, i) => (
            <div key={i} className="rating-card">
              <div className="row between"><strong>{r.profiles?.name || 'Customer'}</strong>
                <span className="stars-static">{[1, 2, 3, 4, 5].map(n => <i key={n} className={(n <= r.rating ? 'fa-solid' : 'fa-regular') + ' fa-star'} />)}</span></div>
              <p className="muted small"><i className="fa-solid fa-car" /> {r.bookings?.vehicle_details} | <i className="fa-solid fa-wrench" /> {r.bookings?.service_name}</p>
              <p><em>"{r.review || 'No written review provided.'}"</em></p>
            </div>
          ))}
        </div>
      )}
    </div>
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
      <h1>Job Cards</h1>
      <p className="muted">{rows ? `${rows.length} job${rows.length === 1 ? '' : 's'} · ` : ''}Click a card for details, spare parts and customer updates.</p>
    </div></div>
    {sheet && <JobSheet {...sheet} close={() => { setSheet(null); loadRows(); }} />}
    {mechanics && <TeamStatus mechanics={mechanics} />}
    {editing && <TeamEditor job={editing} close={() => { setEditing(null); loadRows(); }}
      save={() => { setEditing(null); setMsg('Mechanics updated.'); refreshJobs(); }} />}
    <form className="toolbar" onSubmit={e => { e.preventDefault(); loadRows(); }}>
      <input type="search" className="grow" aria-label="Search jobs" placeholder="Search by email, vehicle, plate, service or job ID..." value={filter.search} onChange={e => setFilter({ ...filter, search: e.target.value })} />
      <button className="btn"><i className="fa-solid fa-magnifying-glass" /> Search</button>
    </form>
    <div className="status-pills" aria-label="Filter by status">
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
          <div className="job-tile-top"><span className="mono small muted">#INV-{b.id}</span><StatusBadge status={b.status} /></div>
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
    <h1>Service Packages & Pricing</h1>
    <details ref={editor} className="new-service" onToggle={e => { if (!e.currentTarget.open) setEditing(null); }}>
      <summary className="btn">{editing ? 'Edit service' : '+ Add service'}</summary>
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

export function AdminMechanics() {
  const { profile } = useAuth();
  const [data, setData] = useState({ mechanics: [], customers: [], admins: [], staff: [] });
  const [toast, setMsg] = useMsg();
  const load = () => api('/admin/mechanics').then(setData).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const submit = (path) => async e => {
    e.preventDefault();
    const form = e.target;
    try { const r = await api(path, { method: 'POST', body: Object.fromEntries(new FormData(form)) }); form.reset(); setMsg(r.message || 'Saved.'); load(); }
    catch (err) { setMsg(err.message); }
  };
  async function removeAdmin(a) {
    if (!await ask({ title: 'Remove admin access?', message: `${a.email} becomes a normal customer account.`, confirm: 'Remove', danger: true })) return;
    try { setMsg((await api(`/admin/admins/${a.id}`, { method: 'DELETE' })).message); load(); } catch (err) { setMsg(err.message); }
  }

  async function editStaff(st) {
    const v = await ask({ title: 'Edit staff', message: st.email, fields: [{ name: 'name', label: 'Name', value: st.name }, { name: 'phone', label: 'Phone', value: st.phone }] });
    if (!v) return;
    const { name, phone } = v;
    try { setMsg((await api(`/admin/staff/${st.id}`, { method: 'PATCH', body: { name, phone } })).message); load(); } catch (err) { setMsg(err.message); }
  }

  async function del(path, question) {
    if (!await ask({ title: 'Are you sure?', message: question, confirm: 'Remove', danger: true })) return;
    try { setMsg((await api(path, { method: 'DELETE' })).message); load(); } catch (err) { setMsg(err.message); }
  }

  return <>
    {toast}
    <h1>Staff & Mechanics</h1>
    <form className="card row" onSubmit={submit('/admin/mechanics')}>
      <input name="name" className="grow" required placeholder="New mechanic's full name..." />
      <button className="btn"><i className="fa-solid fa-plus" /> Add Mechanic</button>
    </form>
    <form className="card stack" onSubmit={submit('/admin/mechanics/grant')}>
      <h3>Grant Mechanic Portal Access</h3>
      <p className="muted small">The mechanic first registers a normal account; then link it to their mechanic profile here.</p>
      <div className="row">
        <Select searchable name="user_id" required className="grow" placeholder="Select user"
          options={data.customers.map(c => ({ value: c.id, label: c.email + (c.name ? ` (${c.name})` : '') }))} />
        <Select name="mechanic_id" required className="grow" placeholder="Mechanic profile"
          options={data.mechanics.map(m => ({ value: m.id, label: m.name }))} />
        <button className="btn"><i className="fa-solid fa-key" /> Grant Access</button>
      </div>
    </form>
    <form className="card stack" onSubmit={submit('/admin/admins')}>
      <h3>Admins</h3>
      <p className="muted small">Promote a registered customer account to admin. They sign in to this admin site with their own password.</p>
      <div className="row">
        <Select searchable name="user_id" required className="grow" placeholder="Select user"
          options={data.customers.map(c => ({ value: c.id, label: c.email + (c.name ? ` (${c.name})` : '') }))} />
        <button className="btn" onClick={async e => { e.preventDefault(); const f = e.currentTarget.form; if (f.reportValidity() && await ask({ title: 'Make admin?', message: 'This user gets full admin access.', confirm: 'Make admin', icon: 'fa-user-shield' })) f.requestSubmit(); }}><i className="fa-solid fa-user-shield" /> Make Admin</button>
      </div>
      {data.admins.map(a => (
        <div key={a.id} className="row between list-row">
          <span><i className="fa-solid fa-user-shield muted" /> {a.email}{a.name ? <span className="muted small"> ({a.name})</span> : ''}</span>
          {a.id === profile.id ? <span className="muted small">You</span> :
            <button type="button" className="btn-sm danger" onClick={() => removeAdmin(a)} title="Remove admin access" aria-label="Remove admin access"><i className="fa-solid fa-user-minus" /></button>}
        </div>
      ))}
    </form>
    <form className="card stack" onSubmit={submit('/admin/staff')}>
      <h3>Front-desk Staff</h3>
      <p className="muted small">Staff sign in here with their own account and can manage job cards, payments, the calendar and messages. They cannot see revenue, services or this page.</p>
      <div className="row">
        <Select searchable name="user_id" required className="grow" placeholder="Select user"
          options={data.customers.map(c => ({ value: c.id, label: c.email + (c.name ? ` (${c.name})` : '') }))} />
        <input name="name" maxLength={100} placeholder="Full name (optional)" />
        <input name="phone" type="tel" maxLength={30} placeholder="Phone (optional)" />
        <button className="btn"><i className="fa-solid fa-id-badge" /> Add Staff</button>
      </div>
      {data.staff.length === 0 && <p className="muted small">No staff yet.</p>}
      {data.staff.map(st => (
        <div key={st.id} className="row between list-row">
          <span><i className="fa-solid fa-id-badge muted" /> {st.name || st.email}
            <span className="muted small"> {st.name ? st.email : ''}{st.phone ? ` · ${st.phone}` : ''}</span></span>
          <span className="row">
            <button type="button" className="btn-sm icon-only" onClick={() => editStaff(st)} title="Edit details" aria-label={`Edit ${st.email}`}><i className="fa-solid fa-pen" /></button>
            <button type="button" className="btn-sm danger icon-only" onClick={() => del(`/admin/staff/${st.id}`, `Remove staff access from ${st.email}? They become a normal customer account.`)} title="Remove staff access" aria-label={`Remove staff access from ${st.email}`}><i className="fa-solid fa-user-minus" /></button>
          </span>
        </div>
      ))}
    </form>
    <div className="table-card">
      <table className="data-table">
        <thead><tr><th>ID</th><th>Name</th><th>Login</th><th>Status</th><th></th></tr></thead>
        <tbody>{data.mechanics.map(m => (
          <tr key={m.id}>
            <td className="mono">#{m.id}</td><td>{m.name}</td>
            <td className="muted small">{m.profiles?.length ? m.profiles.map(p => (
              <div key={p.id}>{p.email} <button type="button" className="btn-sm danger" onClick={() => del(`/admin/mechanics/access/${p.id}`, `Remove mechanic portal access from ${p.email}?`)} title="Revoke portal access" aria-label="Revoke portal access"><i className="fa-solid fa-user-slash" /></button></div>
            )) : 'No login yet'}</td>
            <td><span className={'badge ' + (m.is_available ? 'badge-success' : 'badge-warning')}>{m.is_available ? 'Available' : 'Busy'}</span></td>
            <td><button type="button" className="btn-sm danger" onClick={() => del(`/admin/mechanics/${m.id}`, `Remove mechanic ${m.name}? Their login (if any) becomes a customer account.`)} title="Remove mechanic" aria-label="Remove mechanic"><i className="fa-solid fa-trash" /></button></td>
          </tr>
        ))}</tbody>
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
    if (!await ask({ title: 'Unblock date?', message: `${fmtDate(b.date)} will be open for bookings again.`, confirm: 'Unblock', icon: 'fa-calendar-check' })) return;
    try { await api(`/admin/blocked/${b.id}`, { method: 'DELETE' }); load(); } catch (err) { setMsg(err.message); }
  }

  return <>
    {toast}
    <h1>Manage Garage Calendar</h1>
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
          <h3>Block a Date</h3>
          <label>Date to Block<input type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label>
          <label>Reason<input ref={reasonRef} placeholder="e.g., Poya Day" value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} /></label>
          <button className="btn danger-bg"><i className="fa-solid fa-ban" /> Block Date</button>
        </form>
        <div className="card">
          <h3>Blocked Dates</h3>
          {data.blocked.length === 0 && <p className="muted">No dates blocked.</p>}
          {data.blocked.map(b => (
            <div key={b.id} className="row between list-row">
              <span className="mono danger small">{fmtDate(b.date)}</span><span className="muted small grow">{b.reason}</span>
              <button className="btn-sm danger" onClick={() => unblock(b)} aria-label="Unblock"><i className="fa-solid fa-trash" /></button>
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
    <h1>Customer Messages</h1>
    <div className="chat-admin">
      <div className="card chat-list">
        {sessions.length === 0 && <p className="muted">No conversations yet.</p>}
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
        {!chat ? <p className="muted center">{active ? 'Loading...' : 'Select a conversation.'}</p> : <>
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

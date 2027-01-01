import { useEffect, useState } from 'react';
import { api } from '../api';
import { money, fmtDate, localDate } from '../lib';
import { Badge, Empty, Field, FormSheet, Loading, Menu, PageHead, Seg, Select, Tabs, ask, toast } from '../../../ui/ui.jsx';

// ponytail: fixed yearly entitlements (Shop and Office Act style); move to Settings if they differ per person.
const ENTITLEMENT = { annual: 14, casual: 7, sick: 7 };
const LEAVE_TYPES = [['annual', 'Annual'], ['casual', 'Casual'], ['sick', 'Sick'], ['unpaid', 'Unpaid']];
const MARKS = [['present', 'Present'], ['half-day', 'Half day'], ['absent', 'Absent'], ['leave', 'Leave']];
const leaveLabel = Object.fromEntries(LEAVE_TYPES);
const options = pairs => pairs.map(([value, label]) => ({ value, label }));
const fail = e => toast(e.message, true);

function EmployeeForm({ employee: p, reload, onClose }) {
  async function save(body) {
    await api(p ? `/admin/hr/employees/${p.id}` : '/admin/hr/employees', { method: p ? 'PUT' : 'POST', body: { ...body, active: p ? p.active : true } });
    toast(p ? `${body.name} updated.` : `${body.name} added.`);
    reload();
  }
  return <FormSheet title={p ? `Edit ${p.name}` : 'Add employee'} submit={p ? 'Save changes' : 'Add employee'} onSubmit={save} onClose={onClose}>
    <div className="two">
      <Field label="Full name"><input name="name" required maxLength={100} defaultValue={p?.name} /></Field>
      <Field label="Job title"><input name="job_title" required maxLength={60} defaultValue={p?.job_title} /></Field>
      <Field label="Phone"><input name="phone" type="tel" maxLength={30} defaultValue={p?.phone || ''} /></Field>
      <Field label="Email" optional><input name="email" type="email" maxLength={254} defaultValue={p?.email || ''} /></Field>
      <Field label="NIC number"><input name="nic" maxLength={20} defaultValue={p?.nic || ''} /></Field>
      <Field label="Join date"><input name="join_date" type="date" required defaultValue={p?.join_date || localDate()} /></Field>
      <Field label="Basic salary (Rs)"><input name="basic_salary" type="number" min={0} step="0.01" defaultValue={p?.basic_salary ?? ''} /></Field>
      <Field label="Emergency contact"><input name="emergency_contact" maxLength={120} defaultValue={p?.emergency_contact || ''} placeholder="Name and phone" /></Field>
    </div>
    <Field label="Address"><input name="address" maxLength={200} defaultValue={p?.address || ''} /></Field>
  </FormSheet>;
}

function LeaveForm({ employees, reload, onClose }) {
  const [type, setType] = useState('annual');
  async function save(body) {
    await api('/admin/hr/leave', { method: 'POST', body: { ...body, type } });
    toast('Leave recorded. Approve or reject it in the list.');
    reload();
  }
  return <FormSheet title="Record leave" submit="Record leave" onSubmit={save} onClose={onClose}>
    <Field label="Employee"><Select name="employee_id" required placeholder="Select employee" options={employees.filter(p => p.active).map(p => ({ value: p.id, label: p.name }))} /></Field>
    <Seg wide label="Type of leave" value={type} onChange={setType} options={options(LEAVE_TYPES)} />
    <div className="two">
      <Field label="From"><input name="start_date" type="date" required defaultValue={localDate()} /></Field>
      <Field label="To"><input name="end_date" type="date" required defaultValue={localDate()} /></Field>
    </div>
    <Field label="Reason" optional><input name="reason" maxLength={300} /></Field>
  </FormSheet>;
}

function Employees({ employees, reload }) {
  const [editing, setEditing] = useState(null); // {} = new
  async function toggle(p) {
    const leaving = p.active;
    if (leaving && !await ask({ title: `Mark ${p.name} as left?`, message: 'They drop off the attendance register and leave forms. Their records stay.', confirm: 'Mark as left' })) return;
    try { await api(`/admin/hr/employees/${p.id}`, { method: 'PUT', body: { ...p, active: !leaving } }); toast(leaving ? `${p.name} marked as left.` : `${p.name} is active again.`); reload(); }
    catch (e) { fail(e); }
  }
  return <>
    {editing && <EmployeeForm employee={editing.id && editing} reload={reload} onClose={() => setEditing(null)} />}
    <div className="toolbar between">
      <span className="muted">{employees.filter(p => p.active).length} active</span>
      <button className="btn primary" onClick={() => setEditing({})}>Add employee</button>
    </div>
    {!employees.length ? <Empty title="No employees yet"><p className="muted">Add the people who work at the workshop.</p></Empty> : <div className="table-wrap"><table className="table">
      <thead><tr><th>Name</th><th>Phone</th><th>NIC</th><th>Joined</th><th className="num">Basic salary</th><th /></tr></thead>
      <tbody>{employees.map(p => <tr key={p.id} className={p.active ? '' : 'off'}>
        <td><strong>{p.name}</strong><span className="muted">{p.job_title}{!p.active && ', left'}</span></td>
        <td>{p.phone}</td><td>{p.nic}</td><td>{fmtDate(p.join_date)}</td><td className="num">{money(p.basic_salary)}</td>
        <td className="end"><Menu label={`Actions for ${p.name}`}>
          <button role="menuitem" onClick={() => setEditing(p)}>Edit details</button>
          <button role="menuitem" onClick={() => toggle(p)}>{p.active ? 'Mark as left' : 'Mark as active'}</button>
        </Menu></td>
      </tr>)}</tbody>
    </table></div>}
  </>;
}

function Attendance({ employees, leave }) {
  const [date, setDate] = useState(localDate());
  const [records, setRecords] = useState(null);
  const [day, setDay] = useState({});
  const [busy, setBusy] = useState(false);
  const month = date.slice(0, 7);
  const active = employees.filter(p => p.active);
  const loadMonth = () => api('/admin/hr/attendance?month=' + month).then(setRecords).catch(fail);
  useEffect(() => { loadMonth(); }, [month]);

  // The day's register: saved marks, else approved leave covering the day.
  useEffect(() => {
    if (!records) return;
    const onLeave = id => leave.some(l => l.employee_id === id && l.status === 'approved' && l.start_date <= date && l.end_date >= date);
    setDay(Object.fromEntries(active.map(p => {
      const r = records.find(x => x.employee_id === p.id && x.date === date);
      return [p.id, r ? { status: r.status, check_in: r.check_in?.slice(0, 5) || '', check_out: r.check_out?.slice(0, 5) || '' }
        : { status: onLeave(p.id) ? 'leave' : '', check_in: '', check_out: '' }];
    })));
  }, [records, date, employees, leave]);

  const mark = (id, patch) => setDay(d => ({ ...d, [id]: { ...d[id], ...patch } }));
  async function save() {
    setBusy(true);
    try {
      toast((await api('/admin/hr/attendance', { method: 'PUT', body: { date, rows: active.map(p => ({ employee_id: p.id, ...day[p.id] })) } })).message);
      await loadMonth();
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  }
  const count = (id, status) => (records || []).filter(r => r.employee_id === id && r.status === status).length;

  if (!active.length) return <Empty title="Add employees first" />;
  return <>
    <div className="toolbar between">
      <Field inline label="Day"><input type="date" value={date} max={localDate()} onChange={e => e.target.value && setDate(e.target.value)} /></Field>
      <div className="row">
        <button className="btn" onClick={() => active.forEach(p => !day[p.id]?.status && mark(p.id, { status: 'present' }))}>Mark the rest present</button>
        <button className="btn primary" disabled={busy || !records} onClick={save}>{busy ? 'Saving…' : 'Save attendance'}</button>
      </div>
    </div>
    <div className="table-wrap"><table className="table">
      <thead><tr><th>Name</th><th>{fmtDate(date)}</th><th>In</th><th>Out</th></tr></thead>
      <tbody>{active.map(p => <tr key={p.id}>
        <td><strong>{p.name}</strong><span className="muted">{p.job_title}</span></td>
        <td><Seg label={`Attendance for ${p.name}`} value={day[p.id]?.status} options={options(MARKS)} onChange={v => mark(p.id, { status: day[p.id]?.status === v ? '' : v })} /></td>
        <td><input type="time" className="input" aria-label={`${p.name} in`} value={day[p.id]?.check_in || ''} onChange={e => mark(p.id, { check_in: e.target.value })} /></td>
        <td><input type="time" className="input" aria-label={`${p.name} out`} value={day[p.id]?.check_out || ''} onChange={e => mark(p.id, { check_out: e.target.value })} /></td>
      </tr>)}</tbody>
    </table></div>
    <h2>{new Date(month + '-01T00:00:00').toLocaleString('en-GB', { month: 'long', year: 'numeric' })}</h2>
    <div className="table-wrap"><table className="table">
      <thead><tr><th>Name</th>{MARKS.map(([key, label]) => <th key={key} className="num">{label}</th>)}<th className="num">Days worked</th></tr></thead>
      <tbody>{active.map(p => <tr key={p.id}>
        <td>{p.name}</td>
        {MARKS.map(([status]) => <td key={status} className="num">{count(p.id, status)}</td>)}
        <td className="num"><strong>{count(p.id, 'present') + count(p.id, 'half-day') / 2}</strong></td>
      </tr>)}</tbody>
    </table></div>
  </>;
}

function Leave({ employees, leave, reload }) {
  const [adding, setAdding] = useState(false);
  const year = localDate().slice(0, 4);
  const taken = (id, type) => leave.filter(l => l.employee_id === id && l.type === type && l.status === 'approved' && l.start_date.startsWith(year))
    .reduce((n, l) => n + l.days, 0);
  async function decide(l, status) {
    if (!await ask({ title: `${status === 'approved' ? 'Approve' : 'Reject'} leave?`, message: `${l.employees?.name}: ${l.days} day${l.days === 1 ? '' : 's'} of ${leaveLabel[l.type].toLowerCase()} leave from ${fmtDate(l.start_date)}.`,
      confirm: status === 'approved' ? 'Approve' : 'Reject', danger: status === 'rejected' })) return;
    try { await api(`/admin/hr/leave/${l.id}`, { method: 'PATCH', body: { status } }); toast(status === 'approved' ? 'Leave approved.' : 'Leave rejected.'); reload(); }
    catch (e) { fail(e); }
  }
  return <>
    {adding && <LeaveForm employees={employees} reload={reload} onClose={() => setAdding(false)} />}
    <div className="toolbar between">
      <span className="muted">{leave.filter(l => l.status === 'pending').length} waiting for a decision</span>
      <button className="btn primary" disabled={!employees.some(p => p.active)} onClick={() => setAdding(true)}>Record leave</button>
    </div>
    {!leave.length ? <Empty title="No leave recorded yet" /> : <div className="table-wrap"><table className="table">
      <thead><tr><th>Name</th><th>Type</th><th>Dates</th><th className="num">Days</th><th>Reason</th><th>Decision</th></tr></thead>
      <tbody>{leave.map(l => <tr key={l.id}>
        <td><strong>{l.employees?.name}</strong></td>
        <td>{leaveLabel[l.type]}</td>
        <td>{l.start_date === l.end_date ? fmtDate(l.start_date) : `${fmtDate(l.start_date)} to ${fmtDate(l.end_date)}`}</td>
        <td className="num">{l.days}</td>
        <td className="muted">{l.reason}</td>
        <td>{l.status === 'pending' ? <span className="row">
          <button className="btn small" onClick={() => decide(l, 'approved')}>Approve</button><button className="btn small" onClick={() => decide(l, 'rejected')}>Reject</button></span>
          : <Badge tone={l.status === 'approved' ? 'go' : 'stop'}>{l.status === 'approved' ? 'Approved' : 'Rejected'}</Badge>}</td>
      </tr>)}</tbody>
    </table></div>}
    <h2>Days left in {year}</h2>
    <div className="table-wrap"><table className="table">
      <thead><tr><th>Name</th>{Object.entries(ENTITLEMENT).map(([type, total]) => <th key={type} className="num">{leaveLabel[type]} (of {total})</th>)}<th className="num">Unpaid taken</th></tr></thead>
      <tbody>{employees.filter(p => p.active).map(p => <tr key={p.id}>
        <td>{p.name}</td>
        {Object.entries(ENTITLEMENT).map(([type, total]) => {
          const left = total - taken(p.id, type);
          return <td key={type} className={'num' + (left < 0 ? ' is-stop' : '')}>{left}</td>;
        })}
        <td className="num">{taken(p.id, 'unpaid')}</td>
      </tr>)}</tbody>
    </table></div>
  </>;
}

const TABS = { employees: Employees, attendance: Attendance, leave: Leave };

export function HR() {
  const [tab, setTab] = useState('employees');
  const [employees, setEmployees] = useState(null);
  const [leave, setLeave] = useState([]);
  const reload = () => Promise.all([api('/admin/hr/employees'), api('/admin/hr/leave')]).then(([e, l]) => { setEmployees(e); setLeave(l); }).catch(fail);
  useEffect(() => { reload(); }, []);
  const Open = TABS[tab];
  return <>
    <PageHead title="HR" />
    <Tabs label="HR" value={tab} onChange={setTab} options={[['employees', 'Employees'], ['attendance', 'Attendance'], ['leave', 'Leave']]}>
      {employees ? <Open employees={employees} leave={leave} reload={reload} /> : <Loading />}
    </Tabs>
  </>;
}

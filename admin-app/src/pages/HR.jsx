import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { ask, useMsg } from '../dialog';
import { Select } from '../select';
import { RowMenu } from '../rowmenu';
import { money, fmtDate, localDate } from '../lib';

// ponytail: fixed yearly entitlements (Shop and Office Act style); move to Settings if they differ per person.
const ENTITLEMENT = { annual: 14, casual: 7, sick: 7 };
const LEAVE_TYPES = [['annual', 'Annual'], ['casual', 'Casual'], ['sick', 'Sick'], ['unpaid', 'Unpaid']];
const MARKS = [['present', 'Present'], ['half-day', 'Half day'], ['absent', 'Absent'], ['leave', 'Leave']];
const leaveLabel = Object.fromEntries(LEAVE_TYPES);

function Modal({ title, note, busy, close, onSubmit, children, submitLabel }) {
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

// Runs a form submit against the API, keeping the popup open with the error on failure.
function useSubmit(send) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async e => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await send(Object.fromEntries(new FormData(e.target))); } catch (err) { setError(err.message); setBusy(false); }
  };
  return { busy, error, submit };
}

function EmployeeDialog({ employee: p, close, saved }) {
  const { busy, error, submit } = useSubmit(async body => {
    await api(p ? `/admin/hr/employees/${p.id}` : '/admin/hr/employees', { method: p ? 'PUT' : 'POST', body: { ...body, active: p ? p.active : true } });
    saved(p ? `${body.name} updated.` : `${body.name} added.`);
  });
  return <Modal title={p ? `Edit ${p.name}` : 'Add employee'} busy={busy} close={close} onSubmit={submit} submitLabel={p ? 'Save changes' : 'Add employee'}>
    <div className="member-grid">
      <label>Full name<input name="name" required maxLength={100} defaultValue={p?.name} autoFocus /></label>
      <label>Job title<input name="job_title" required maxLength={60} defaultValue={p?.job_title} placeholder="Mechanic, Cashier..." /></label>
      <label>Phone<input name="phone" type="tel" maxLength={30} defaultValue={p?.phone || ''} /></label>
      <label><span>Email <span className="muted small">(optional)</span></span><input name="email" type="email" maxLength={254} defaultValue={p?.email || ''} /></label>
      <label>NIC number<input name="nic" maxLength={20} defaultValue={p?.nic || ''} /></label>
      <label>Join date<input name="join_date" type="date" required defaultValue={p?.join_date || localDate()} /></label>
      <label>Basic salary (Rs.)<input name="basic_salary" type="number" min={0} step="0.01" defaultValue={p?.basic_salary ?? ''} /></label>
      <label>Emergency contact<input name="emergency_contact" maxLength={120} defaultValue={p?.emergency_contact || ''} placeholder="Name and phone" /></label>
    </div>
    <label>Address<input name="address" maxLength={200} defaultValue={p?.address || ''} /></label>
    {error && <p className="alert">{error}</p>}
  </Modal>;
}

function LeaveDialog({ employees, close, saved }) {
  const [employee, setEmployee] = useState('');
  const [type, setType] = useState('annual');
  const { busy, error, submit } = useSubmit(async body => {
    await api('/admin/hr/leave', { method: 'POST', body: { ...body, employee_id: employee, type } });
    saved('Leave request recorded. Approve or reject it in the list.');
  });
  return <Modal title="Record leave" note="Saved as pending until you approve it." busy={busy} close={close} onSubmit={submit} submitLabel="Record leave">
    <div className="member-grid">
      <label>Employee<Select required placeholder="Select employee" value={employee} onChange={setEmployee}
        options={employees.filter(p => p.active).map(p => ({ value: p.id, label: p.name }))} /></label>
      <label>Type<Select value={type} onChange={setType} options={LEAVE_TYPES.map(([value, label]) => ({ value, label }))} /></label>
      <label>From<input name="start_date" type="date" required defaultValue={localDate()} /></label>
      <label>To<input name="end_date" type="date" required defaultValue={localDate()} /></label>
    </div>
    <label><span>Reason <span className="muted small">(optional)</span></span><input name="reason" maxLength={300} /></label>
    {error && <p className="alert">{error}</p>}
  </Modal>;
}

function Employees({ employees, reload, setMsg }) {
  const [editing, setEditing] = useState(null); // {} = new
  async function toggle(p) {
    const leaving = p.active;
    if (leaving && !await ask({ title: `Mark ${p.name} as left?`, message: 'They drop off the attendance register and leave forms. Their records stay.', confirm: 'Mark as left' })) return;
    try { await api(`/admin/hr/employees/${p.id}`, { method: 'PUT', body: { ...p, active: !leaving } }); setMsg(leaving ? `${p.name} marked as left.` : `${p.name} is active again.`); reload(); }
    catch (e) { setMsg(e.message); }
  }
  return <>
    {editing && <EmployeeDialog employee={editing.id && editing} close={() => setEditing(null)} saved={m => { setEditing(null); setMsg(m); reload(); }} />}
    <div className="section-head">
      <p className="muted">{employees.filter(p => p.active).length} active employees.</p>
      <button className="btn" onClick={() => setEditing({})}><i className="fa-solid fa-user-plus" /> Add employee</button>
    </div>
    <div className="table-card">
      <table className="data-table team-table">
        <thead><tr><th>Employee</th><th>Phone</th><th>NIC</th><th>Joined</th><th>Basic salary</th><th>Status</th><th /></tr></thead>
        <tbody>
          {!employees.length && <tr><td colSpan={7} className="center muted">No employees yet. Add the people who work at the workshop.</td></tr>}
          {employees.map(p => <tr key={p.id} className={p.active ? '' : 'inactive'}>
            <td><strong>{p.name}</strong><div className="muted small">{p.job_title}</div></td>
            <td>{p.phone || <span className="muted">-</span>}</td>
            <td>{p.nic || <span className="muted">-</span>}</td>
            <td className="num">{fmtDate(p.join_date)}</td>
            <td className="num">{money(p.basic_salary)}</td>
            <td>{p.active ? <span className="badge badge-success">Active</span> : <span className="badge">Left</span>}</td>
            <td className="row-actions"><RowMenu label={`Actions for ${p.name}`}>
              <button role="menuitem" onClick={() => setEditing(p)}><i className="fa-solid fa-pen" /> Edit details</button>
              <button role="menuitem" onClick={() => toggle(p)}><i className={'fa-solid ' + (p.active ? 'fa-user-minus' : 'fa-user-check')} /> {p.active ? 'Mark as left' : 'Mark as active'}</button>
            </RowMenu></td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </>;
}

function Attendance({ employees, leave, setMsg }) {
  const [date, setDate] = useState(localDate());
  const [records, setRecords] = useState(null);
  const [day, setDay] = useState({});
  const [busy, setBusy] = useState(false);
  const month = date.slice(0, 7);
  const active = employees.filter(p => p.active);
  const loadMonth = () => api('/admin/hr/attendance?month=' + month).then(setRecords).catch(e => setMsg(e.message));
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
      setMsg((await api('/admin/hr/attendance', { method: 'PUT', body: { date, rows: active.map(p => ({ employee_id: p.id, ...day[p.id] })) } })).message);
      await loadMonth();
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }
  const count = (id, status) => (records || []).filter(r => r.employee_id === id && r.status === status).length;

  return <>
    <div className="section-head">
      <label className="inline-field">Day<input type="date" value={date} max={localDate()} onChange={e => e.target.value && setDate(e.target.value)} /></label>
      <div className="row">
        <button className="btn btn-outline" disabled={!active.length} onClick={() => active.forEach(p => !day[p.id]?.status && mark(p.id, { status: 'present' }))}>Mark the rest present</button>
        <button className="btn" disabled={busy || !records || !active.length} onClick={save}>{busy ? 'Saving...' : 'Save attendance'}</button>
      </div>
    </div>
    <div className="table-card">
      <table className="data-table team-table">
        <thead><tr><th>Employee</th><th>{fmtDate(date)}</th><th>In</th><th>Out</th></tr></thead>
        <tbody>
          {!active.length && <tr><td colSpan={4} className="center muted">Add employees first.</td></tr>}
          {active.map(p => <tr key={p.id}>
            <td><strong>{p.name}</strong><div className="muted small">{p.job_title}</div></td>
            <td><div className="segmented" role="radiogroup" aria-label={`Attendance for ${p.name}`}>
              {MARKS.map(([value, label]) => <button key={value} type="button" role="radio" data-mark={value}
                aria-checked={day[p.id]?.status === value} onClick={() => mark(p.id, { status: day[p.id]?.status === value ? '' : value })}>{label}</button>)}
            </div></td>
            <td><input type="time" className="time-input" aria-label={`${p.name} in`} value={day[p.id]?.check_in || ''} onChange={e => mark(p.id, { check_in: e.target.value })} /></td>
            <td><input type="time" className="time-input" aria-label={`${p.name} out`} value={day[p.id]?.check_out || ''} onChange={e => mark(p.id, { check_out: e.target.value })} /></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <h2 className="section-title">{new Date(month + '-01T00:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' })}</h2>
    <div className="table-card">
      <table className="data-table">
        <thead><tr><th>Employee</th><th>Present</th><th>Half day</th><th>Absent</th><th>Leave</th><th>Days worked</th></tr></thead>
        <tbody>{active.map(p => <tr key={p.id}>
          <td>{p.name}</td>
          {MARKS.map(([status]) => <td key={status} className="num">{count(p.id, status)}</td>)}
          <td className="num"><strong>{count(p.id, 'present') + count(p.id, 'half-day') / 2}</strong></td>
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}

function Leave({ employees, leave, reload, setMsg }) {
  const [adding, setAdding] = useState(false);
  const year = localDate().slice(0, 4);
  const taken = (id, type) => leave.filter(l => l.employee_id === id && l.type === type && l.status === 'approved' && l.start_date.startsWith(year))
    .reduce((n, l) => n + l.days, 0);
  async function decide(l, status) {
    if (!await ask({ title: `${status === 'approved' ? 'Approve' : 'Reject'} leave?`, message: `${l.employees?.name}: ${l.days} day${l.days === 1 ? '' : 's'} of ${leaveLabel[l.type].toLowerCase()} leave from ${fmtDate(l.start_date)}.`,
      confirm: status === 'approved' ? 'Approve' : 'Reject', danger: status === 'rejected' })) return;
    try { await api(`/admin/hr/leave/${l.id}`, { method: 'PATCH', body: { status } }); setMsg(status === 'approved' ? 'Leave approved.' : 'Leave rejected.'); reload(); }
    catch (e) { setMsg(e.message); }
  }
  const badge = { pending: 'badge-warning', approved: 'badge-success', rejected: 'badge-danger' };
  return <>
    {adding && <LeaveDialog employees={employees} close={() => setAdding(false)} saved={m => { setAdding(false); setMsg(m); reload(); }} />}
    <div className="section-head">
      <p className="muted">{leave.filter(l => l.status === 'pending').length} waiting for a decision.</p>
      <button className="btn" disabled={!employees.some(p => p.active)} onClick={() => setAdding(true)}><i className="fa-solid fa-plus" /> Record leave</button>
    </div>
    <div className="table-card">
      <table className="data-table team-table">
        <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th /></tr></thead>
        <tbody>
          {!leave.length && <tr><td colSpan={7} className="center muted">No leave recorded yet.</td></tr>}
          {leave.map(l => <tr key={l.id}>
            <td>{l.employees?.name}</td>
            <td>{leaveLabel[l.type]}</td>
            <td className="num">{l.start_date === l.end_date ? fmtDate(l.start_date) : `${fmtDate(l.start_date)} to ${fmtDate(l.end_date)}`}</td>
            <td className="num">{l.days}</td>
            <td className="muted small">{l.reason}</td>
            <td><span className={'badge ' + badge[l.status]}>{l.status[0].toUpperCase() + l.status.slice(1)}</span></td>
            <td className="row-actions">{l.status === 'pending' && <RowMenu label={`Decide leave for ${l.employees?.name}`}>
              <button role="menuitem" onClick={() => decide(l, 'approved')}><i className="fa-solid fa-check" /> Approve</button>
              <button role="menuitem" className="danger" onClick={() => decide(l, 'rejected')}><i className="fa-solid fa-xmark" /> Reject</button>
            </RowMenu>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <h2 className="section-title">Days left in {year}</h2>
    <div className="table-card">
      <table className="data-table">
        <thead><tr><th>Employee</th><th>Annual (of {ENTITLEMENT.annual})</th><th>Casual (of {ENTITLEMENT.casual})</th><th>Sick (of {ENTITLEMENT.sick})</th><th>Unpaid taken</th></tr></thead>
        <tbody>{employees.filter(p => p.active).map(p => <tr key={p.id}>
          <td>{p.name}</td>
          {Object.entries(ENTITLEMENT).map(([type, total]) => {
            const left = total - taken(p.id, type);
            return <td key={type} className={'num' + (left < 0 ? ' danger' : '')}>{left}</td>;
          })}
          <td className="num">{taken(p.id, 'unpaid')}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}

export function HR() {
  const [tab, setTab] = useState('employees');
  const [employees, setEmployees] = useState(null);
  const [leave, setLeave] = useState([]);
  const [toast, setMsg] = useMsg();
  const reload = () => Promise.all([api('/admin/hr/employees'), api('/admin/hr/leave')])
    .then(([e, l]) => { setEmployees(e); setLeave(l); }).catch(e => setMsg(e.message));
  useEffect(() => { reload(); }, []);
  const props = { employees: employees || [], leave, reload, setMsg };

  return <>
    {toast}
    <div className="page-head"><div><h1>HR</h1><p className="muted">Employee records, daily attendance and leave.</p></div></div>
    <div className="tabs" role="tablist">
      {[['employees', 'Employees'], ['attendance', 'Attendance'], ['leave', 'Leave']].map(([key, label]) =>
        <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    {!employees ? <p className="muted">Loading...</p>
      : tab === 'employees' ? <Employees {...props} />
      : tab === 'attendance' ? <Attendance {...props} />
      : <Leave {...props} />}
  </>;
}

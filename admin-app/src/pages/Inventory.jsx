import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, download } from '../api';
import { money } from '../lib';
import { RowMenu } from '../rowmenu';
import './inventory.css';

const root = '/admin/inventory';
const labels = { create: 'Add part', edit: 'Edit part', receive: 'Receive stock', issue: 'Issue parts',
  return: 'Return from job', count: 'Correct count', archive: 'Archive part', restore: 'Restore part' };
const categories = ['Filters', 'Oils & fluids', 'Brakes', 'Electrical', 'Wheels & tires', 'Engine', 'Suspension', 'Bodywork', 'Other'];
const status = p => p.archived ? 'Archived' : !p.stock ? 'Out of stock' : p.stock <= p.minimum ? 'Low stock' : 'In stock';
const tones = { 'Out of stock': 'danger', 'Low stock': 'warning', 'In stock': 'success', Archived: 'info' };

function Editor({ action, job, close, saved, groups }) {
  const { kind, part: p } = action;
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [jobId, setJobId] = useState(job);
  const details = kind === 'create' || kind === 'edit';
  const adjust = ['receive', 'issue', 'return', 'count'].includes(kind);
  const after = kind === 'count' ? +amount : p?.stock + (kind === 'issue' ? -amount : +amount);
  useEffect(() => { dialog.current.showModal(); }, []);

  async function save(e) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.currentTarget)), kind, id: p?.id, version: p?.version };
    setBusy(true);
    try {
      const result = await api(root, { method: 'POST', body });
      saved(result);
    } catch (err) { setError(err.message); setBusy(false); }
  }

  return <dialog className="stock-editor" ref={dialog} aria-labelledby="stock-title"
    onCancel={e => busy ? e.preventDefault() : close()}>
    <form className="stack" onSubmit={save}>
      <div className="row between">
        <h2 id="stock-title">{labels[kind]}</h2>
        <button type="button" className="icon-btn" disabled={busy} aria-label="Close" onClick={close}><i className="fa-solid fa-xmark" /></button>
      </div>
      {p && <p><strong>{p.name}</strong> · {p.sku} <span className="muted"> · {p.stock} on hand</span></p>}
      {details && <div className="stock-fields">
        <label>Part name<input required maxLength={100} name="name" defaultValue={p?.name} placeholder="Oil filter" /></label>
        <label>Part number (SKU)<input required maxLength={48} name="sku" defaultValue={p?.sku} placeholder="OF-101" /></label>
        <label>Category<input required maxLength={60} name="category" list="stock-groups" defaultValue={p?.category} placeholder="Select or enter" /></label>
        <datalist id="stock-groups">{groups.map(c => <option key={c}>{c}</option>)}</datalist>
        <label>Shelf / bin<input maxLength={50} name="location" defaultValue={p?.location} placeholder="A-03" /></label>
        <label>Supplier<input maxLength={100} name="supplier" defaultValue={p?.supplier} placeholder="Optional" /></label>
        <label>Low-stock threshold<input required name="minimum" type="number" min="0" max="9999999" defaultValue={p?.minimum ?? 5} /></label>
        <label>Unit cost (Rs.)<input required name="cost" type="number" min="0" step="0.01" max="99999999.99" defaultValue={p && p.cost / 100} /></label>
        <label>Selling price (Rs.)<input required name="price" type="number" min="0" step="0.01" max="99999999.99" defaultValue={p && p.price / 100} /></label>
        {!p && <label>Opening quantity<input required name="stock" type="number" min="0" max="9999999" defaultValue="0" /></label>}
      </div>}
      {adjust && <>
        <label>{kind === 'count' ? 'Actual quantity on shelf' : 'Quantity'}
          <input name="quantity" type="number" required min={kind === 'count' ? 0 : 1}
            max={kind === 'issue' ? p.stock : 9999999} value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
        {amount && <p className={after < 0 ? 'danger' : 'muted'}>New balance · {after} units</p>}
        {['issue', 'return'].includes(kind) && <>
          <label>Job ID {kind === 'issue' && '(optional)'}
            <input name="job" type="number" min="1" required={kind === 'return'} value={jobId} placeholder="Number after #INV-"
              onChange={e => setJobId(e.target.value)} />
          </label>
          <p className="muted small"> {kind === 'return' ? 'Returning parts restores stock and reverses their original invoice charges.' :
            jobId ? 'This adds ' + money(p.price * (+amount || 0) / 100) + ' to the customer invoice at the selling price.' : 'Enter a job ID to bill these parts to a customer.'}</p>
        </>}
        <label>Reason or reference
          <input name="note" maxLength={240} required={kind === 'count' || (kind === 'issue' && !jobId)}
            placeholder={kind === 'receive' ? 'Supplier invoice number' : 'Reason for this change'} />
        </label>
      </>}
      {kind === 'archive' && <p>This part will leave the active list. You can restore it from Archived.</p>}
      {error && <p role="alert" className="danger">{error}</p>}
      <div className="row stock-buttons">
        <button type="button" className="btn btn-outline" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? 'Saving...' : kind === 'edit' ? 'Save changes' : labels[kind]}</button>
      </div>
    </form>
  </dialog>;
}

function History({ part, job }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(true);
  const [error, setError] = useState('');
  async function load() {
    const params = new URLSearchParams();
    if (part) params.set('part', part.id);
    if (job) params.set('job', job);
    if (rows.length) params.set('before', rows.at(-1).id);
    setBusy(true); setError('');
    try {
      const next = await api(root + '/history?' + params);
      setRows([...rows, ...next]); setMore(next.length === 100);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);
  return <>
    <h3>Stock history {part && ' · ' + part.sku} {job && ' · #INV-' + job}</h3>
    {error && <p role="alert" className="danger">{error}</p>}
    <div className="table-card"><table className="data-table">
      <thead><tr><th>When</th><th>Part</th><th>Action</th><th>Change</th><th>Balance</th><th>Job / note</th><th>Recorded by</th></tr></thead>
      <tbody>
        {!rows.length && !busy && <tr><td colSpan={7} className="center muted">No stock changes recorded.</td></tr>}
        {rows.map(r => <tr key={r.id}>
          <td>{new Date(r.created).toLocaleString()}</td>
          <td>{r.name}<div className="small muted">{r.sku}</div></td>
          <td>{labels[r.kind]}</td>
          <td className={r.delta < 0 ? 'danger' : r.delta > 0 ? 'success' : 'muted'}>{r.delta > 0 && '+'}{r.delta}</td>
          <td>{r.balance}</td><td>{r.job && <strong>#INV-{r.job} </strong>}{r.note}</td><td>{r.actor}</td>
        </tr>)}
      </tbody>
    </table></div>
    {more && <button className="btn btn-outline" disabled={busy} onClick={load}>{busy ? 'Loading...' : 'Load more'}</button>}
  </>;
}

export function Inventory() {
  const [params] = useSearchParams();
  const job = params.get('job') || '';
  const [parts, setParts] = useState(null);
  const [action, setAction] = useState(null);
  const [history, setHistory] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = () => { setError(''); api(root).then(setParts).catch(e => setError(e.message)); };
  useEffect(() => { load(); }, []);
  const active = (parts || []).filter(p => !p.archived);
  const groups = [...new Set((parts || []).map(p => p.category))].sort();
  const shown = (parts || []).filter(p => (filter ? status(p) === filter : !p.archived) &&
    (!category || p.category === category) && [p.name, p.sku, p.supplier, p.location].some(s => s.toLowerCase().includes(search.trim().toLowerCase())));
  function saved(p) {
    setAction(null);
    setMessage(p.sku + ' · ' + p.name + (p.archived ? ' archived' : ' · ' + p.stock + ' on hand'));
    load();
  }
  function selectFilter(value) {
    setFilter(value); setCategory(''); setSearch(''); setHistory(null);
  }
  function showHistory(part) { setHistory({ part }); }

  return <section className="inventory">
    <div className="page-head">
      <div><h1>Inventory</h1><p className="muted">Parts, supplies and stock movements</p></div>
      <div className="row">
        <button className="btn btn-outline" onClick={() => download(root + '/export.csv', 'inventory.csv').catch(e => setError(e.message))}><i className="fa-solid fa-file-csv" /> Export CSV</button>
        <button className="btn" onClick={() => setAction({ kind: 'create' })}><i className="fa-solid fa-plus" /> Add part</button>
      </div>
    </div>
    {job && <div className="card row between"><strong>Job #INV-{job}</strong>
      <Link to="/job-cards">Back to job cards</Link><Link to="/inventory">Clear job</Link></div>}
    {error && <p role="alert" className="danger">{error} <button className="btn-sm" onClick={load}>Retry</button></p>}
    {message && <p role="status" className="row between stock-notice">{message}<button className="btn-sm" onClick={() => setMessage('')}>Dismiss</button></p>}
    {!parts && !error && <p>Loading inventory...</p>}
    {parts && <>
      <div className="stock-cards">
        {[['Active parts', active.length, 'fa-boxes-stacked', ''], ['Low stock', active.filter(p => status(p) === 'Low stock').length, 'fa-triangle-exclamation', 'Low stock'],
          ['Out of stock', active.filter(p => !p.stock).length, 'fa-circle-exclamation', 'Out of stock']].map(([title, value, icon, key]) =>
          <button key={title} className="card" aria-pressed={!history && filter === key} onClick={() => selectFilter(key)}>
            <span><i className={'fa-solid ' + icon} /> {title}</span><strong>{value}</strong>
          </button>)}
        <div className="card"><span><i className="fa-solid fa-coins" /> Value at cost</span>
          <strong>{money(active.reduce((sum, p) => sum + p.stock * p.cost, 0) / 100)}</strong></div>
      </div>
      <div className="row stock-tabs">
        <button className="btn-sm" aria-pressed={!history} onClick={() => setHistory(null)}>Parts</button>
        <button className="btn-sm" aria-pressed={!!history} onClick={() => showHistory(null)}>{job ? 'Job history' : 'Stock history'}</button>
        <button className="btn-sm" aria-label="Refresh inventory" onClick={() => { load(); if (history) setHistory({ ...history, refresh: Date.now() }); }}><i className="fa-solid fa-rotate" /></button>
      </div>
      {history ? <History key={[job, history.part?.id, history.refresh].join('-')} part={history.part} job={job} /> : <>
        <div className="stock-tools">
          <input type="search" aria-label="Search inventory" value={search} placeholder="Search parts, SKU, supplier or shelf" onChange={e => setSearch(e.target.value)} />
          <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All categories</option>{groups.map(g => <option key={g}>{g}</option>)}
          </select>
          <select aria-label="Stock status" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">All active parts</option>{Object.keys(tones).map(t => <option key={t}>{t}</option>)}
          </select>
        </div>
        {!shown.length ? <div className="card empty-state">
          <i className="fa-solid fa-box-open" />
          <h3>{parts.length ? 'No matching parts' : 'Add your first part'}</h3>
          {parts.length ? <button className="btn-sm" onClick={() => selectFilter('')}>Clear filters</button> :
            <p className="muted">Enter the part number, opening quantity and reorder level to start tracking stock.</p>}
        </div> : <div className="table-card"><table className="data-table stock-table">
          <thead><tr><th>Part / SKU</th><th>Category / shelf</th><th>On hand</th><th>Status</th><th>Cost / sale</th><th>Actions</th></tr></thead>
          <tbody>{shown.map(p => <tr key={p.id}>
            <td><strong>{p.name}</strong><div className="mono small muted">{p.sku}</div><div className="small muted">{p.supplier}</div></td>
            <td>{p.category}<div className="muted small">{p.location}</div></td>
            <td><strong>{p.stock}</strong><div className="small muted">Min {p.minimum}</div></td>
            <td><span className={'badge badge-' + tones[status(p)]}>{status(p)}</span></td>
            <td>{money(p.cost / 100)}<div className="muted small">{money(p.price / 100)}</div></td>
            <td><div className="row">
              {!p.archived && <>
                <button className="btn-sm" onClick={() => setAction({ kind: 'receive', part: p })}>Receive</button>
                <button className="btn-sm" disabled={!p.stock} onClick={() => setAction({ kind: 'issue', part: p })}>Issue</button>
              </>}
              <RowMenu label={'Actions for ' + p.sku}>
                {(p.archived ? ['restore'] : ['edit', 'count', 'return', ...(!p.stock ? ['archive'] : [])]).map(kind =>
                  <button key={kind} role="menuitem" onClick={() => setAction({ kind, part: p })}>{labels[kind]}</button>)}
                <button role="menuitem" onClick={() => showHistory(p)}>View history</button>
              </RowMenu>
            </div></td>
          </tr>)}</tbody>
        </table></div>}
      </>}
    </>}
    {action && <Editor action={action} job={job} groups={[...new Set([...categories, ...groups])].sort()} close={() => { setAction(null); load(); }} saved={saved} />}
  </section>;
}

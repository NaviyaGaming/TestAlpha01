import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, download } from '../api';
import { money, fmtTime } from '../lib';
import { Badge, Chips, Empty, Field, FormSheet, Loading, Menu, PageHead, SearchBox, Select, Tabs, toast } from '../../../ui/ui.jsx';

const root = '/admin/inventory';
const labels = { create: 'Add part', edit: 'Edit part', receive: 'Receive stock', issue: 'Issue parts',
  return: 'Return from job', count: 'Correct count', archive: 'Archive part', restore: 'Restore part' };
const categories = ['Filters', 'Oils & fluids', 'Brakes', 'Electrical', 'Wheels & tires', 'Engine', 'Suspension', 'Bodywork', 'Other'];
const status = p => p.archived ? 'Archived' : !p.stock ? 'Out of stock' : p.stock <= p.minimum ? 'Low stock' : 'In stock';
const tones = { 'Out of stock': 'stop', 'Low stock': 'soon', 'In stock': 'go', Archived: '' };

function Editor({ action, job, saved, groups, onClose }) {
  const { kind, part: p } = action;
  const [amount, setAmount] = useState('');
  const [jobId, setJobId] = useState(job);
  const details = kind === 'create' || kind === 'edit';
  const adjust = ['receive', 'issue', 'return', 'count'].includes(kind);
  const after = kind === 'count' ? +amount : p?.stock + (kind === 'issue' ? -amount : +amount);

  return <FormSheet title={labels[kind]} sub={p && `${p.name}, ${p.sku}. ${p.stock} on the shelf.`} submit={kind === 'edit' ? 'Save changes' : labels[kind]} onClose={onClose}
    onSubmit={async values => saved(await api(root, { method: 'POST', body: { ...values, kind, id: p?.id, version: p?.version } }))}>
    {details && <div className="two">
      <Field label="Part name"><input required maxLength={100} name="name" defaultValue={p?.name} /></Field>
      <Field label="Part number (SKU)"><input required maxLength={48} name="sku" defaultValue={p?.sku} /></Field>
      <Field label="Category"><Select allowCustom required maxLength={60} name="category" defaultValue={p?.category} placeholder="Select or enter" options={groups} /></Field>
      <Field label="Shelf or bin"><input maxLength={50} name="location" defaultValue={p?.location} placeholder="A-03" /></Field>
      <Field label="Supplier" optional><input maxLength={100} name="supplier" defaultValue={p?.supplier} /></Field>
      <Field label="Warn when stock falls to"><input required name="minimum" type="number" min="0" max="9999999" defaultValue={p?.minimum ?? 5} /></Field>
      <Field label="Unit cost (Rs)"><input required name="cost" type="number" min="0" step="0.01" max="9999999.99" defaultValue={p && p.cost / 100} /></Field>
      <Field label="Selling price (Rs)"><input required name="price" type="number" min="0" step="0.01" max="9999999.99" defaultValue={p && p.price / 100} /></Field>
      {!p && <Field label="Quantity now"><input required name="stock" type="number" min="0" max="9999999" defaultValue="0" /></Field>}
    </div>}
    {adjust && <>
      <Field label={kind === 'count' ? 'Quantity on the shelf' : 'Quantity'} hint={amount && `Leaves ${after} on the shelf.`}>
        <input name="quantity" type="number" required min={kind === 'count' ? 0 : 1} max={kind === 'issue' ? p.stock : 9999999} value={amount} onChange={e => setAmount(e.target.value)} />
      </Field>
      {['issue', 'return'].includes(kind) && <Field label="Job number" optional={kind === 'issue'} hint={kind === 'return' ? 'The parts go back into stock and come off that job’s invoice.'
        : jobId ? `Adds ${money(p.price * (+amount || 0) / 100)} to the customer’s invoice.` : 'Enter a job number to bill these parts to a customer.'}>
        <input name="job" type="number" min="1" required={kind === 'return'} value={jobId} onChange={e => setJobId(e.target.value)} />
      </Field>}
      <Field label={kind === 'receive' ? 'Supplier invoice or note' : 'Reason or note'} optional={!(kind === 'count' || (kind === 'issue' && !jobId))}>
        <input name="note" maxLength={240} required={kind === 'count' || (kind === 'issue' && !jobId)} />
      </Field>
    </>}
    {kind === 'archive' && <p>This part leaves the list. You can restore it from Archived.</p>}
    {kind === 'restore' && <p>This part goes back on the list.</p>}
  </FormSheet>;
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
    {error && <p role="alert" className="error">{error}</p>}
    {!rows.length ? busy ? <Loading /> : !error && <Empty title="No stock changes recorded" /> : <div className="table-wrap"><table className="table">
      <thead><tr><th>When</th><th>Part</th><th>What</th><th className="num">Change</th><th className="num">Left</th><th>Job and note</th><th>By</th></tr></thead>
      <tbody>{rows.map(r => <tr key={r.id}>
        <td>{fmtTime(r.created)}</td>
        <td>{r.name}<span className="muted">{r.sku}</span></td>
        <td>{labels[r.kind]}</td>
        <td className="num">{r.delta > 0 && '+'}{r.delta}</td>
        <td className="num">{r.balance}</td><td>{r.job && `Job ${r.job}`}{r.note && <span className="muted">{r.note}</span>}</td><td>{r.actor}</td>
      </tr>)}</tbody>
    </table></div>}
    {(more || error) && rows.length > 0 && <button className="btn" disabled={busy} onClick={load}>{busy ? 'Loading…' : 'Load more'}</button>}
  </>;
}

export function Inventory() {
  const [params] = useSearchParams();
  const job = params.get('job') || '';
  const [parts, setParts] = useState(null);
  const [action, setAction] = useState(null);
  const [tab, setTab] = useState('parts');
  const [part, setPart] = useState(null); // history of one part
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [filter, setFilter] = useState('');
  const load = () => api(root).then(setParts).catch(e => toast(e.message, true));
  useEffect(() => { load(); }, []);
  const all = parts || [], active = all.filter(p => !p.archived), q = search.trim().toLowerCase();
  const groups = [...new Set(all.map(p => p.category))].sort();
  const count = s => all.filter(p => status(p) === s).length;
  const shown = all.filter(p => (filter ? status(p) === filter : !p.archived) && (!category || p.category === category) &&
    [p.name, p.sku, p.supplier, p.location].some(s => s.toLowerCase().includes(q)));
  const saved = p => { toast(p.archived ? `${p.name} archived.` : `${p.name}: ${p.stock} on the shelf.`); load(); };

  return <>
    <PageHead title="Inventory" sub={parts && `${active.length} parts, worth ${money(active.reduce((sum, p) => sum + p.stock * p.cost, 0) / 100)} at cost.`}>
      <button className="btn" onClick={() => download(root + '/export.csv', 'inventory.csv').catch(e => toast(e.message, true))}>Export CSV</button>
      <button className="btn primary" onClick={() => setAction({ kind: 'create' })}>Add part</button>
    </PageHead>
    {job && <p className="note row between"><span>Issuing parts to <strong>job {job}</strong></span><span className="row"><Link to="/">Back to job cards</Link><Link to="/inventory">Stop</Link></span></p>}
    <Tabs label="Inventory" value={tab} onChange={t => { setPart(null); setTab(t); if (t === 'parts') load(); }} options={[['parts', 'Parts'], ['history', job ? `History of job ${job}` : 'History']]}>
      {tab === 'history' ? <>
        {part && <p className="row"><strong>{part.name}, {part.sku}</strong><button className="link" onClick={() => setPart(null)}>Show every part</button></p>}
        <History key={`${job}-${part?.id}`} part={part} job={job} />
      </> : !parts ? <Loading /> : <>
        <div className="toolbar">
          <SearchBox placeholder="Part, SKU, supplier or shelf" value={search} onChange={setSearch} />
          <Chips small label="Show" value={filter} onChange={v => setFilter(v || '')}
            options={[{ value: '', label: 'All', hint: active.length }, ...Object.keys(tones).map(s => ({ value: s, label: s, hint: count(s) }))]} />
          <Select aria-label="Category" value={category} onChange={setCategory} options={[{ value: '', label: 'All categories' }, ...groups]} />
        </div>
        {!shown.length ? <Empty title={all.length ? 'No part matches that' : 'Add your first part'}>
          {all.length ? <button className="btn" onClick={() => { setFilter(''); setCategory(''); setSearch(''); }}>Show all parts</button>
            : <p className="muted">Enter the part number, how many you have and when to warn you.</p>}
        </Empty> : <div className="table-wrap"><table className="table">
          <thead><tr><th>Part</th><th>Category</th><th>Shelf</th><th className="num">In stock</th><th /><th className="num">Cost</th><th className="num">Price</th><th /></tr></thead>
          <tbody>{shown.map(p => <tr key={p.id}>
            <td><strong>{p.name}</strong><span className="muted">{[p.sku, p.supplier].filter(Boolean).join(', ')}</span></td>
            <td>{p.category}</td><td>{p.location}</td>
            <td className="num"><strong>{p.stock}</strong><span className="muted">min {p.minimum}</span></td>
            <td>{status(p) !== 'In stock' && <Badge tone={tones[status(p)]}>{status(p)}</Badge>}</td>
            <td className="num">{money(p.cost / 100)}</td><td className="num">{money(p.price / 100)}</td>
            <td className="end"><span className="row tight">
              {!p.archived && <>
                <button className="btn small" onClick={() => setAction({ kind: 'receive', part: p })}>Receive</button>
                <button className="btn small" disabled={!p.stock} onClick={() => setAction({ kind: 'issue', part: p })}>Issue</button>
              </>}
              <Menu label={'Actions for ' + p.sku}>
                {(p.archived ? ['restore'] : ['edit', 'count', 'return', ...(!p.stock ? ['archive'] : [])]).map(kind =>
                  <button key={kind} role="menuitem" onClick={() => setAction({ kind, part: p })}>{labels[kind]}</button>)}
                <button role="menuitem" onClick={() => { setPart(p); setTab('history'); }}>History</button>
              </Menu>
            </span></td>
          </tr>)}</tbody>
        </table></div>}
      </>}
    </Tabs>
    {action && <Editor action={action} job={job} groups={[...new Set([...categories, ...groups])].sort()} saved={saved} onClose={() => { setAction(null); load(); }} />}
  </>;
}

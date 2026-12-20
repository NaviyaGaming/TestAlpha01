import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { money } from '../lib';

export function JobParts({ job, close }) {
  const dialog = useRef(null);
  const [bill, setBill] = useState(job);
  const [stock, setStock] = useState([]);
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState(null);
  const [amount, setAmount] = useState('1');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    setBusy(true);
    setChoice(null);
    try {
      const [current, parts] = await Promise.all([
        api(`/admin/bookings/${job.id}/parts`), api('/admin/inventory'),
      ]);
      setBill(current);
      setStock(parts);
    } catch (err) {
      setStock([]);
      setError(err.message);
    } finally { setBusy(false); }
  }
  useEffect(() => { dialog.current.showModal(); refresh(); }, []);
  const matches = stock.filter(p => !p.archived && [p.name, p.sku, p.category].some(
    s => s.toLowerCase().includes(query.trim().toLowerCase())));
  const locked = bill.paid_at || bill.status === 'Cancelled';
  const returning = !!choice?.line;
  const max = choice && (returning ? choice.line.quantity : choice.part.stock);
  const valid = Number.isInteger(+amount) && +amount > 0 && +amount <= max;
  const change = valid ? +amount * (returning ? -Math.round(choice.line.unitPrice * 100) : choice.part.price) : 0;

  function choose(part, line) {
    setChoice({ part, line }); setAmount('1'); setError(''); setNotice('');
  }
  async function submit(e) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    const { part, line } = choice;
    try {
      await api('/admin/inventory', { method: 'POST', body: {
        kind: returning ? 'return' : 'issue', id: part.id, version: part.version,
        quantity: +amount, job: job.id, issue: line?.issue,
      } });
      setNotice(`${returning ? 'Returned' : 'Added'} ${amount} × ${line?.name || part.name}`);
    } catch (err) { setError(err.message); }
    await refresh();
  }

  return <dialog ref={dialog} className="stock-editor job-parts" aria-labelledby="parts-title"
    onCancel={e => busy ? e.preventDefault() : close()}>
    <div className="row between">
      <h2 id="parts-title">Parts · #INV-{job.id}</h2>
      <button className="btn-sm" onClick={close} disabled={busy}>Done</button>
    </div>
    <p className="small muted">{job.vehicle_details}</p>
    <div className="bill-totals">
      <div>Services<strong>{money(bill.serviceTotal)}</strong></div>
      <div>Spare parts<strong>{money(bill.partsTotal)}</strong></div>
      <div>Invoice total<strong>{money(bill.price)}</strong></div>
    </div>
    {error && <p role="alert" className="danger">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {busy ? <p>Updating...</p> : choice ? <form className="stack" onSubmit={submit}>
      <h3>{returning ? 'Return to stock' : 'Add to invoice'} · {choice.line?.name || choice.part.name}</h3>
      <p>{max} {returning ? 'on invoice' : 'in stock'} · {money(choice.line?.unitPrice ?? choice.part.price / 100)} each</p>
      <label>Quantity<input required type="number" min="1" max={max} value={amount} onChange={e => setAmount(e.target.value)} /></label>
      {valid && <div className="row between"><span>{returning ? 'Credit' : 'Charge'} · {money(Math.abs(change) / 100)}</span>
        <strong>New total · {money((Math.round(bill.price * 100) + change) / 100)}</strong></div>}
      <div className="row between">
        <button type="button" className="btn btn-outline" onClick={() => setChoice(null)}>Back</button>
        <button className="btn" disabled={!valid}>{returning ? 'Confirm return' : 'Add to job'}</button>
      </div>
    </form> : <>
      {bill.parts.length > 0 && <section>
        <h3>On this invoice</h3>
        <div className="part-options">
          {bill.parts.map(line => {
            const part = stock.find(p => p.id === line.part);
            return <div className="part-option" key={line.issue}>
              <div><strong>{line.name}</strong><p className="muted small">{line.sku} · {line.quantity} × {money(line.unitPrice)}</p></div>
              <span>{money(line.amount)}</span>
              {!locked && part && <button className="btn-sm" onClick={() => choose(part, line)}>Return</button>}
            </div>;
          })}
        </div>
      </section>}
      {!locked && bill.status !== 'Completed' && <section>
        <label>Find a spare part<input type="search" placeholder="Search by name, SKU or category" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <div className="part-options">
          {matches.map(p => <div className="part-option" key={p.id}>
            <div><strong>{p.name}</strong><p className="muted small">{p.sku} · {p.stock ? p.stock + ' in stock' : 'Out of stock'}</p></div>
            <span>{money(p.price / 100)}</span>
            <button className="btn-sm" disabled={!p.stock} onClick={() => choose(p)}>Add</button>
          </div>)}
          {!matches.length && <p className="muted">No matching parts.</p>}
        </div>
      </section>}
    </>}
  </dialog>;
}

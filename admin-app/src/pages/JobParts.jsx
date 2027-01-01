import { useEffect, useState } from 'react';
import { api } from '../api';
import { money } from '../lib';
import { Field, Loading, SearchBox, glide } from '../../../ui/ui.jsx';

// Parts tab of the job sheet. onChange(bill) reports the new totals after every add or return.
export function JobParts({ job, onChange }) {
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
      onChange(current);
    } catch (err) {
      setStock([]);
      setError(err.message);
    } finally { setBusy(false); }
  }
  useEffect(() => { refresh(); }, []);
  const matches = stock.filter(p => !p.archived && [p.name, p.sku, p.category].some(
    s => s.toLowerCase().includes(query.trim().toLowerCase())));
  const locked = bill.paid_at || bill.status === 'Cancelled';
  const returning = !!choice?.line;
  const max = choice && (returning ? choice.line.quantity : choice.part.stock);
  const valid = Number.isInteger(+amount) && +amount > 0 && +amount <= max;
  const change = valid ? +amount * (returning ? -Math.round(choice.line.unitPrice * 100) : choice.part.price) : 0;

  function choose(part, line) {
    glide(() => { setChoice({ part, line }); setAmount('1'); setError(''); setNotice(''); });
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

  return <div className="stack">
    <dl className="facts">
      <div><dt>Services</dt><dd>{money(bill.serviceTotal)}</dd></div>
      <div><dt>Spare parts</dt><dd>{money(bill.partsTotal)}</dd></div>
      <div><dt>Invoice total</dt><dd>{money(bill.price)}</dd></div>
    </dl>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="note">{notice}</p>}
    {busy ? <Loading>Updating…</Loading> : choice ? <form className="stack" onSubmit={submit}>
      <h3>{returning ? 'Return' : 'Add'} {choice.line?.name || choice.part.name}</h3>
      <Field label="Quantity" hint={`${max} ${returning ? 'on this invoice' : 'in stock'}, ${money(choice.line?.unitPrice ?? choice.part.price / 100)} each`}>
        <input required autoFocus type="number" min="1" max={max} value={amount} onChange={e => setAmount(e.target.value)} />
      </Field>
      {valid && <p className="line-total"><span>{returning ? 'Takes off' : 'Adds'} {money(Math.abs(change) / 100)}</span>
        <strong>New total {money((Math.round(bill.price * 100) + change) / 100)}</strong></p>}
      <div className="row">
        <button className="btn primary" disabled={!valid}>{returning ? 'Return to stock' : 'Add to job'}</button>
        <button type="button" className="btn" onClick={() => glide(() => setChoice(null))}>Back</button>
      </div>
    </form> : <>
      {bill.parts.length > 0 && <section>
        <h3>On this invoice</h3>
        <ul className="lines">
          {bill.parts.map(line => {
            const part = stock.find(p => p.id === line.part);
            return <li className="line" key={line.issue}>
              <span className="grow"><strong>{line.name}</strong><span className="muted small line-sub">{line.sku}, {line.quantity} × {money(line.unitPrice)}</span></span>
              <span className="num">{money(line.amount)}</span>
              {!locked && part && <button className="btn small" onClick={() => choose(part, line)}>Return</button>}
            </li>;
          })}
        </ul>
      </section>}
      {!locked && bill.status !== 'Completed' && <section>
        <SearchBox wide label="Find a spare part" placeholder="Part name, SKU or category" value={query} onChange={setQuery} />
        <ul className="lines scroll">
          {matches.map(p => <li className="line" key={p.id}>
            <span className="grow"><strong>{p.name}</strong><span className="muted small line-sub">{p.sku}, {p.stock ? p.stock + ' in stock' : 'out of stock'}</span></span>
            <span className="num">{money(p.price / 100)}</span>
            <button className="btn small" disabled={!p.stock} onClick={() => choose(p)}>Add</button>
          </li>)}
          {!matches.length && <li className="muted line">No matching parts.</li>}
        </ul>
      </section>}
    </>}
  </div>;
}

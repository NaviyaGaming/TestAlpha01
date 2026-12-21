import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth';
import { fmtDate, money } from '../lib';

function InvoiceLines({ bill, parts = false }) {
  const rows = parts ? bill.parts : bill.items;
  return <section className="bill-section">
    <h3>{parts ? 'Spare parts' : 'Services'} <span>({rows.length})</span></h3>
    {rows.length === 0 ? <p className="muted">No spare parts charged.</p> :
      <ul>{rows.map((line, i) => (
        <li key={parts ? line.issue : i}>
          <div>
            <strong>{parts ? line.name : line.service_name}</strong>
            {parts && line.sku && <small className="mono">{line.sku}</small>}
          </div>
          <span className="muted">{parts ? `${line.quantity} × ${money(line.unitPrice)}` : line.est_time}</span>
          <strong className="bill-price">{money(parts ? line.amount : line.price)}</strong>
        </li>
      ))}</ul>}
  </section>;
}

export default function InvoiceDialog({ bill, onClose, downloadInvoice, stale }) {
  const { profile } = useAuth();
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function save() {
    setBusy(true);
    setError('');
    try { await downloadInvoice(bill.id); }
    catch (e) { setError(e.message || 'Could not download the invoice. Please try again.'); }
    finally { setBusy(false); }
  }

  return <dialog className="invoice-dialog" ref={dialog} onClose={onClose} aria-labelledby="bill-heading">
    <header>
      <img src="/torquepoint-192.png" width="42" height="42" alt="TorquePoint" />
      <div>
        <h2 id="bill-heading">Invoice #INV-{bill.id}</h2>
        <span className="muted small">Issued {fmtDate(bill.created_at)}</span>
      </div>
      <button className="bill-close" onClick={() => dialog.current.close()} aria-label="Close invoice">×</button>
    </header>
    <div className="bill-body" tabIndex={0} role="region" aria-label="Invoice details">
      {stale && <p className="alert" role="alert">Couldn’t refresh the invoice. These charges may be out of date.</p>}
      <dl className="bill-meta">
        <div><dt>Bill to</dt><dd>{profile.name || 'Customer'}<span>{profile.email}</span>{profile.phone && <span>{profile.phone}</span>}</dd></div>
        <div><dt>Appointment</dt><dd>{fmtDate(bill.booking_date)}<span>{bill.booking_time}</span></dd></div>
        <div><dt>Vehicle</dt><dd>{bill.vehicle_details}{bill.vehicle_mileage != null && ` · ${bill.vehicle_mileage.toLocaleString()} km`}</dd></div>
      </dl>
      <InvoiceLines bill={bill} />
      <InvoiceLines bill={bill} parts />
      <dl className="bill-totals">
        <div><dt>Services</dt><dd>{money(bill.serviceTotal)}</dd></div>
        <div><dt>Spare parts</dt><dd>{money(bill.partsTotal)}</dd></div>
        <div><dt>Tax (0%)</dt><dd>{money(0)}</dd></div>
        <div aria-live="polite"><dt>{bill.paid_at ? 'Total paid' : 'Total due'}</dt><dd>{money(bill.price)}</dd></div>
      </dl>
      {error && <p className="alert" role="alert">{error}</p>}
    </div>
    <footer>
      {bill.paid_at ? <span className="badge badge-success">Paid · {fmtDate(bill.paid_at)}</span>
        : <span className="muted">Pay at the service center</span>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Downloading…' : 'Download PDF'}</button>
    </footer>
  </dialog>;
}

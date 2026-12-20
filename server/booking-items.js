// Preserve the existing booking schema. Single services keep their plain time
// estimate. Bundles store a versioned list of estimates and quoted line prices
// in the same text field so the whole booking commits in a single insert.
const prefix = 'items:v1:';

export function quote(items) {
  const lines = items.map(({ id, service_name, price, est_time }) => ({ id, service_name, price, est_time }));
  return {
    service_name: lines.map(s => s.service_name).join(' + '),
    est_time: lines.length === 1 ? lines[0].est_time : prefix + JSON.stringify(lines),
    price: lines.reduce((sum, s) => sum + Math.round(Number(s.price) * 100), 0) / 100,
  };
}

const paidPrefix = 'invoice:v1:';

function paidSnapshot(b) {
  if (b.paid_at && b.est_time?.startsWith(paidPrefix)) return JSON.parse(b.est_time.slice(paidPrefix.length));
}

export function bookingItems(b) {
  const snapshot = paidSnapshot(b);
  if (snapshot) return snapshot.items;
  if (b.est_time?.startsWith(prefix)) {
    try {
      const lines = JSON.parse(b.est_time.slice(prefix.length));
      if (Array.isArray(lines) && lines.length > 1) return lines;
    } catch { /* A legacy time estimate can be arbitrary text. */ }
  }
  return [{ service_name: b.service_name, price: b.price, est_time: b.est_time }];
}

export function presentBooking(b, lines = []) {
  const snapshot = paidSnapshot(b);
  const items = snapshot?.items ?? bookingItems(b);
  const parts = snapshot?.parts ?? lines.map(({ issue, part, sku, name, quantity, unitPrice }) => ({
    issue, part, sku, name, quantity, unitPrice: unitPrice / 100, amount: quantity * unitPrice / 100,
  }));
  const sum = (rows, field) => rows.reduce((total, row) => total + Math.round(row[field] * 100), 0);
  const services = sum(items, 'price'), materials = sum(parts, 'amount');
  return { ...b, items, parts, serviceTotal: services / 100, partsTotal: materials / 100,
    price: (services + materials) / 100, est_time: items.map(s => s.est_time).join(' + ') };
}

// Freeze paid invoices alongside the payment timestamp, including the exact
// service lines, so a later inventory edit or a server move cannot reprice them.
export function paymentFields(invoice) {
  const { items, parts, price } = invoice;
  return {
    paid_at: new Date().toISOString(),
    ...(parts.length ? { price, est_time: paidPrefix + JSON.stringify({ items, parts }) } : {}),
  };
}

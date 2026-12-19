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

export function bookingItems(b) {
  if (b.est_time?.startsWith(prefix)) {
    try {
      const lines = JSON.parse(b.est_time.slice(prefix.length));
      if (Array.isArray(lines) && lines.length > 1) return lines;
    } catch { /* A legacy time estimate can be arbitrary text. */ }
  }
  return [{ service_name: b.service_name, price: b.price, est_time: b.est_time }];
}

export function presentBooking(b) {
  const items = bookingItems(b);
  return { ...b, items, est_time: items.map(s => s.est_time).join(' + ') };
}

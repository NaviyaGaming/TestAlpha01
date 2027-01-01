// rows: [label, number]. One colour, every value written out, so it needs no legend or tooltip.
export function Bars({ rows, format = n => n }) {
  const most = Math.max(...rows.map(r => r[1]), 1);
  return <ol className="bars">{rows.map(([label, n]) => <li key={label}>
    <span>{label}</span>
    <span className="track-bar"><span style={{ width: (n / most) * 100 + '%' }} /></span>
    <span className="num">{format(n)}</span>
  </li>)}</ol>;
}

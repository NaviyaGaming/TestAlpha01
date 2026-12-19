import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

export function Brand({ to = '/', suffix }) {
  return (
    <Link to={to} className="brand">
      <img src="/logo.png" alt="" />
      <h2>Torque<span>Point</span>{suffix && <small> {suffix}</small>}</h2>
    </Link>
  );
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// month: 'YYYY-MM'. dayProps(date) -> { className, onClick, children } for each day.
export function MonthCalendar({ month, setMonth, dayProps }) {
  const [y, m] = month.split('-').map(Number);
  const shift = d => {
    const t = new Date(y, m - 1 + d, 1);
    setMonth(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`);
  };
  const days = new Date(y, m, 0).getDate();
  return (
    <div className="card">
      <div className="cal-header">
        <button className="cal-nav" onClick={() => shift(-1)} aria-label="Previous month"><i className="fa-solid fa-chevron-left" /></button>
        <h3>{new Date(y, m - 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })}</h3>
        <button className="cal-nav" onClick={() => shift(1)} aria-label="Next month"><i className="fa-solid fa-chevron-right" /></button>
      </div>
      <div className="cal-grid">
        {DAY_NAMES.map(d => <div key={d} className="cal-day-name">{d}</div>)}
        {Array.from({ length: new Date(y, m - 1, 1).getDay() }, (_, i) => <div key={'e' + i} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          const { className = '', onClick, children } = dayProps(date);
          return (
            <div key={date} className={'cal-day ' + className} onClick={onClick}>
              <span className="cal-day-num">{i + 1}</span>{children}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ChartBox({ config }) {
  const ref = useRef();
  useEffect(() => {
    // chart.js (~200 kB) loads on demand, so login, mechanic and other pages don't download it.
    let chart, alive = true;
    import('chart.js/auto').then(({ default: Chart }) => { if (alive) chart = new Chart(ref.current, config); });
    return () => { alive = false; chart?.destroy(); };
  }, [JSON.stringify(config.data)]);
  return <div className="chart-container"><canvas ref={ref} /></div>;
}

// Runs fn now and every ms. Skips while the tab is hidden, never overlaps a slow request,
// and refreshes immediately when the tab becomes visible again.
export function usePoll(fn, ms, deps = []) {
  useEffect(() => {
    let alive = true, busy = false;
    const tick = async () => {
      if (!alive || busy || document.hidden) return;
      busy = true;
      try { await fn(); } catch { /* the caller shows its own errors */ } finally { busy = false; }
    };
    tick();
    const t = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, deps);
}

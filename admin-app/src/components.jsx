import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Chart from 'chart.js/auto';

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
    const chart = new Chart(ref.current, config);
    return () => chart.destroy();
  }, [JSON.stringify(config.data)]);
  return <div className="chart-container"><canvas ref={ref} /></div>;
}

export function usePoll(fn, ms, deps = []) {
  useEffect(() => {
    let alive = true;
    const tick = () => alive && fn();
    tick();
    const t = setInterval(tick, ms);
    return () => { alive = false; clearInterval(t); };
  }, deps);
}

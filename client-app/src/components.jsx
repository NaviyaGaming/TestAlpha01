import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import { initials } from './lib';
import { API_BASE } from './api';

export function Brand({ to = '/', suffix }) {
  return (
    <Link to={to} className="brand">
      <img src="/torquepoint-192.png" alt="" />
      <h2>Torque<span>Point</span>{suffix && <small> {suffix}</small>}</h2>
    </Link>
  );
}

const NAV = [
  ['/services', 'M21 7a6 6 0 0 1-8 6L6 20a2 2 0 0 1-3-3l7-7a6 6 0 0 1 7-8l-4 4 4 4 4-4Z', 'Book Service'],
  ['/garage', 'M3 21V8l9-5 9 5v13M7 21V11h10v10M7 15h10M7 19h10', 'My Garage'],
  ['/history', 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2', 'History'],
];

// Announcements and promotions the workshop posts (admin PR page). Fetched once per visit;
// a dismissed one stays hidden until the tab is closed.
let notices;
function Notices() {
  const [list, setList] = useState([]);
  const [hidden, setHidden] = useState(() => JSON.parse(sessionStorage.getItem('hidden-notices') || '[]'));
  useEffect(() => {
    (notices ||= fetch(API_BASE + '/announcements').then(r => (r.ok ? r.json() : [])).catch(() => [])).then(setList);
  }, []);
  const n = list.find(x => !hidden.includes(x.id));
  if (!n) return null;
  const hide = () => { const h = [...hidden, n.id]; sessionStorage.setItem('hidden-notices', JSON.stringify(h)); setHidden(h); };
  const until = n.ends_on && new Date(n.ends_on + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <aside className="notice-bar" data-kind={n.kind} aria-label={n.kind === 'promotion' ? 'Promotion' : 'Announcement'}>
      <i className={'fa-solid ' + (n.kind === 'promotion' ? 'fa-tag' : 'fa-bullhorn')} aria-hidden="true" />
      <p><strong>{n.title}</strong>{n.body && <span> {n.body}</span>}{until && <span className="notice-until"> Until {until}.</span>}</p>
      <button type="button" aria-label="Dismiss" onClick={hide}><i className="fa-solid fa-xmark" /></button>
    </aside>
  );
}

export function Header() {
  const { profile, logout } = useAuth();
  const nav = useNavigate();
  const [menu, setMenu] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const down = e => !box.current.contains(e.target) && setMenu(false);
    const esc = e => e.key === 'Escape' && setMenu(false);
    addEventListener('pointerdown', down); addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', down); removeEventListener('keydown', esc); };
  }, [menu]);
  const name = profile && (profile.name || profile.email.split('@')[0]);

  return (<>
    <Notices />
    <header className="top-header">
      <div className="header-inner">
        <Brand />
        {profile ? <>
          <nav className="nav" aria-label="Main">
            {NAV.map(([to, path, label]) => <NavLink key={to} to={to}>
              <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
                <path d={path} />
              </svg>
              <span>{label}</span>
            </NavLink>)}
          </nav>
          <div className="account" ref={box}>
            <button className="account-btn" aria-label="Account menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(m => !m)}>
              <span className="avatar">{initials(profile.name || profile.email)}</span>
              <span className="account-name">{name.split(' ')[0]}</span>
              <i className="fa-solid fa-chevron-down" aria-hidden="true" />
            </button>
            {menu && <div className="account-menu" role="menu">
              <div className="account-head"><strong>{name}</strong><span className="muted small">{profile.email}</span></div>
              <Link role="menuitem" to="/profile" onClick={() => setMenu(false)}><i className="fa-regular fa-user" /> My Profile</Link>
              <Link role="menuitem" to="/garage" onClick={() => setMenu(false)}><i className="fa-solid fa-warehouse" /> My Garage</Link>
              <button role="menuitem" className="danger" onClick={async () => { await logout(); nav('/'); }}><i className="fa-solid fa-right-from-bracket" /> Log out</button>
            </div>}
          </div>
        </> : <Link to="/login" className="btn header-login">Login</Link>}
      </div>
    </header>
  </>);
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
            <button key={date} type="button" disabled={!onClick} aria-label={date}
              aria-pressed={className.includes('selected')} className={'cal-day ' + className} onClick={onClick}>
              <span className="cal-day-num">{i + 1}</span>{children}
            </button>
          );
        })}
      </div>
    </div>
  );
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

// Floating "chat with us" widget for visitors and customers.
// Other pages open it with: window.dispatchEvent(new Event('open-chat'))
export function ChatWidget() {
  const { profile } = useAuth() || {};
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState(() => localStorage.getItem('chat_token'));
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('open');
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const lastId = useRef(0), log = useRef();

  useEffect(() => {
    const show = () => setOpen(true);
    const close = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    window.addEventListener('open-chat', show);
    return () => {
      window.removeEventListener('keydown', close);
      window.removeEventListener('open-chat', show);
    };
  }, []);

  const reset = () => { localStorage.removeItem('chat_token'); setToken(null); setMessages([]); lastId.current = 0; };

  usePoll(async () => {
    if (!open || !token) return;
    try {
      const res = await fetch(`${API_BASE}/chat/${token}?after=${lastId.current}`);
      if (res.status === 404) return reset();
      const data = await res.json();
      setStatus(data.status);
      if (data.messages.length) {
        lastId.current = data.messages.at(-1).id;
        setMessages(m => [...m, ...data.messages]);
        setTimeout(() => log.current && (log.current.scrollTop = log.current.scrollHeight));
      }
    } catch { /* offline: next poll retries */ }
  }, 2500, [open, token]);

  async function start(e) {
    e.preventDefault();
    setError('');
    const body = Object.fromEntries(new FormData(e.target));
    const res = await fetch(API_BASE + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) return setError(data.error);
    if (data.token) { localStorage.setItem('chat_token', data.token); setToken(data.token); }
  }

  async function send(e) {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText('');
    const res = await fetch(`${API_BASE}/chat/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) });
    if (!res.ok) setError((await res.json()).error);
  }

  const [first = '', ...rest] = (profile?.name || '').split(' ');
  return <>
    <button className="chat-fab" onClick={() => setOpen(o => !o)} aria-label="Chat with us" aria-expanded={open}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={open ? 'M6 6l12 12M18 6L6 18' : 'M21 11a9 9 0 0 1-13 8l-6 2 2-6a9 9 0 1 1 17-4Z M8 10h8 M8 14h5'} />
      </svg>
    </button>
    {open && (
      <div className="chat-panel card">
        <div className="chat-head"><strong>Chat with TorquePoint</strong>{token && <small>{status === 'open' ? 'Connected' : 'Closed'}</small>}</div>
        {!token ? (
          <form onSubmit={start} className="stack">
            <p className="muted">Send us a message and our team will reply here.</p>
            <div className="row">
              <input name="first_name" placeholder="First name" defaultValue={first} maxLength={60} required />
              <input name="last_name" placeholder="Last name" defaultValue={rest.join(' ')} maxLength={60} required />
            </div>
            <input name="email" type="email" placeholder="Email" defaultValue={profile?.email} maxLength={150} required />
            <textarea name="message" placeholder="How can we help?" maxLength={2000} rows={3} required />
            <input name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            {error && <p className="error">{error}</p>}
            <button className="btn"><i className="fa-solid fa-paper-plane" /> Start chat</button>
          </form>
        ) : <>
          <div className="chat-log" ref={log} aria-live="polite">
            {messages.map(m => <div key={m.id} className={'msg ' + m.sender}>{m.message}<time>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>)}
          </div>
          {status === 'open' ? (
            <form onSubmit={send} className="composer">
              <input value={text} onChange={e => setText(e.target.value)} placeholder="Type a message..." maxLength={2000} />
              <button className="btn" title="Send" aria-label="Send message"><i className="fa-solid fa-paper-plane" /></button>
            </form>
          ) : <p className="muted small">This conversation was closed. <button className="link" onClick={reset}>Start a new one</button></p>}
          {error && <p className="error">{error}</p>}
        </>}
      </div>
    )}
  </>;
}

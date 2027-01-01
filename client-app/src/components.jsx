import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, X } from 'lucide-react';
import { useAuth } from './auth';
import { API_BASE } from './api';
import { fmtDate } from './lib';
import { EntryForm, Field, Loading, TopBar, glide, usePoll } from '../../ui/ui.jsx';

// The vehicle a new booking starts with, kept in this browser.
export const usualVehicleKey = userId => `torquepoint:vehicle:${userId}`;

// link('/garage', state) gives the props for an <a> that glides to the page. Ctrl-click still opens a new tab.
export function useLink() {
  const navigate = useNavigate();
  return (to, state) => ({
    href: to,
    onClick: e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); glide(() => { navigate(to, { state }); scrollTo(0, 0); }); },
  });
}

const NAV = [['/services', 'Book'], ['/garage', 'Garage'], ['/history', 'Bookings']];

export function Shell() {
  const { profile, loading, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const link = useLink();
  // Home first: a page left open would hand its vehicle to whoever signs in next on this device.
  const signOut = () => { navigate('/'); logout(); };
  return <>
    <Notices />
    <TopBar at={pathname} nav={profile ? NAV : []} link={path => link(path || '/')} user={profile || undefined} onSignOut={signOut}>
      {profile ? <a role="menuitem" {...link('/profile')}>My profile</a> : !loading && <div className="guest">
        <a className="btn" {...link('/login')}>Sign in</a>
        <a className="btn primary" {...link('/register')}>Create account</a>
      </div>}
    </TopBar>
    <Suspense fallback={<main className="page narrow"><Loading /></main>}><Outlet /></Suspense>
    <Chat />
  </>;
}

// Announcements and promotions the workshop posts (admin PR page). Fetched once per visit;
// a dismissed one stays hidden until the tab is closed.
function Notices() {
  const [list, setList] = useState([]);
  const [hidden, setHidden] = useState(() => JSON.parse(sessionStorage.getItem('hidden-notices') || '[]'));
  useEffect(() => { fetch(API_BASE + '/announcements').then(r => (r.ok ? r.json() : [])).then(setList, () => {}); }, []);
  const n = list.find(x => !hidden.includes(x.id));
  if (!n) return null;
  const hide = () => { const h = [...hidden, n.id]; sessionStorage.setItem('hidden-notices', JSON.stringify(h)); setHidden(h); };
  return (
    <aside className="notice" aria-label={n.kind === 'promotion' ? 'Promotion' : 'Announcement'}>
      <p><strong>{n.title}</strong> {n.body} {n.ends_on && `Until ${fmtDate(n.ends_on)}.`}</p>
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={hide}><X size={18} /></button>
    </aside>
  );
}

export function MakeLogo({ make }) {
  const name = make.trim().toLowerCase();
  const src = ['micro', 'dfsk'].includes(name) ? null : `/makes/${name === 'maruti suzuki' ? 'suzuki' : name.replaceAll(' ', '-')}.png`;
  const [failed, setFailed] = useState(null);
  return src && src !== failed
    ? <img className="make" src={src} alt="" onError={() => setFailed(src)} />
    : <span className="make" aria-hidden>{make.trim().slice(0, 2).toUpperCase()}</span>;
}

// Chat with the workshop, for visitors and customers.
async function post(path, body) {
  const res = await fetch(API_BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => { throw new Error('No connection. Check your internet and try again.'); });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

function Chat() {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState(() => localStorage.getItem('chat_token'));
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('open');
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const lastId = useRef(0), log = useRef(null), panel = useRef(null);

  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [messages, open]);

  const reset = () => { localStorage.removeItem('chat_token'); setToken(null); setMessages([]); lastId.current = 0; };

  usePoll(async () => {
    if (!open || !token) return;
    const res = await fetch(`${API_BASE}/chat/${token}?after=${lastId.current}`);
    if (res.status === 404) return reset();
    const data = await res.json();
    setStatus(data.status);
    if (data.messages.length) {
      lastId.current = data.messages.at(-1).id;
      setMessages(m => [...m, ...data.messages]);
    }
  }, 2500, [open, token]);

  async function start(values) {
    const { token } = await post('/chat', values);
    if (token) { localStorage.setItem('chat_token', token); setToken(token); }
  }
  async function send(e) {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText(''); setError('');
    try { await post(`/chat/${token}`, { message }); } catch (err) { setError(err.message); setText(message); }
  }

  const [first = '', ...rest] = (profile?.name || '').split(' ');
  return <>
    <button type="button" className="btn primary chat-open" popoverTarget="chat" aria-expanded={open}>{open ? <X size={18} aria-hidden /> : <MessageCircle size={18} aria-hidden />}{open ? 'Close' : 'Chat'}</button>
    <section id="chat" ref={panel} popover="manual" className="chat-panel" aria-label="Chat with the workshop"
      onToggle={e => setOpen(e.newState === 'open')} onKeyDown={e => e.key === 'Escape' && panel.current.hidePopover()}>
      <h2>Chat with us</h2>
      {!open ? null : !token ? <EntryForm submit="Start chat" doing="Sending…" onSubmit={start}>
        <div className="two">
          <Field label="First name"><input name="first_name" autoComplete="given-name" defaultValue={first} maxLength={60} required /></Field>
          <Field label="Last name"><input name="last_name" autoComplete="family-name" defaultValue={rest.join(' ')} maxLength={60} required /></Field>
        </div>
        <Field label="Email"><input name="email" type="email" autoComplete="email" defaultValue={profile?.email} maxLength={150} required /></Field>
        <Field label="Message"><textarea name="message" maxLength={2000} rows={3} required /></Field>
        <input name="website" className="sr-only" tabIndex={-1} autoComplete="off" aria-hidden="true" />{/* only bots fill this in */}
      </EntryForm> : <>
        <div className="chat-log" ref={log} aria-live="polite">
          {messages.map(m => <p key={m.id} className={m.sender === 'user' ? 'mine' : ''}>{m.message}<time>{new Date(m.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</time></p>)}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {status === 'open' ? <form className="with-btn" onSubmit={send}>
          <input className="input" aria-label="Message" value={text} onChange={e => setText(e.target.value)} placeholder="Write a message" maxLength={2000} />
          <button className="btn primary">Send</button>
        </form> : <p className="muted">We closed this chat. <button type="button" className="link" onClick={reset}>Start a new one</button></p>}
      </>}
    </section>
  </>;
}

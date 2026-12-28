import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TriangleAlert } from 'lucide-react';
import { configured, useStore, signIn } from './store';
import { AdminApp } from './admin';
import { MechanicApp } from './mechanic';
import { Toasts } from './ui';
import './styles.css';

function Login({ reason }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await signIn(email.trim(), password); }
    catch (err) { setError(err.message); }
    setBusy(false);
  }
  return (
    <main className="login">
      <form className="login-card" onSubmit={submit}>
        <span className="plate big login-plate">TORQUEPOINT</span>
        <h1>Workshop sign in</h1>
        <p className="sub">Use the email and password the admin set up for you.</p>
        <label className="field"><span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required />
        </label>
        <label className="field"><span>Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        {(error || reason) && !busy && <p className="error" role="alert">{error || reason}</p>}
        <button className="btn primary big" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

function App() {
  const { phase, db, error } = useStore();
  if (!configured) return <main className="page narrow"><section className="panel"><h2>Setup needed</h2><p>Copy <code>staff-app/.env.example</code> to <code>staff-app/.env</code>, fill in your Supabase URL and anon key, then restart.</p></section></main>;
  if (phase === 'out') return <Login reason={error} />;
  if (!db) return <main className="page narrow"><section className="panel empty" role="status"><p>{error || 'Loading the workshop…'}</p>{error && <p className="muted small">Trying again every few seconds.</p>}</section></main>;
  return (
    <>
      {(error || db.setup) && <p className="banner" role="alert"><TriangleAlert size={18} aria-hidden />{error ? `${error} Showing the last known jobs.` : db.setup}</p>}
      {db.me.role === 'mechanic' ? <MechanicApp user={db.me} /> : <AdminApp user={db.me} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<><App /><Toasts /></>);

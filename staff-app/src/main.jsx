import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useDb, useMe, signIn } from './store';
import { AdminApp } from './admin';
import { MechanicApp } from './mechanic';
import { Toasts } from './ui';
import './styles.css';

function Login() {
  const db = useDb();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const u = db.users.find(x => x.email === email.trim().toLowerCase());
    if (!u || u.password !== password) return setError('That email and password don’t match. Check both and try again.');
    if (!u.active) return setError('This account is turned off. Ask the admin to turn it back on.');
    location.hash = '/';
    signIn(u.id);
  }
  const demo = db.users.filter(u => u.active);
  return (
    <main className="login">
      <form className="login-card" onSubmit={submit}>
        <span className="plate big login-plate">TORQUEPOINT</span>
        <h1>Workshop sign in</h1>
        <p className="sub">Use the email and password the admin set up for you.</p>
        <label className="field"><span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={e => { setEmail(e.target.value); setError(''); }} required />
        </label>
        <label className="field"><span>Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={e => { setPassword(e.target.value); setError(''); }} required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary big">Sign in</button>
      </form>
      <aside className="demo">
        <h2>Demo accounts</h2>
        <p className="muted small">Tap one to fill it in. Open a second browser tab to be the admin and a mechanic side by side.</p>
        <ul>
          {demo.map(u => (
            <li key={u.id}>
              <button type="button" className="link" onClick={() => { setEmail(u.email); setPassword(u.password); setError(''); }}>
                {u.name} <span className="muted">{u.role === 'admin' ? 'Admin' : 'Mechanic'}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </main>
  );
}

function App() {
  const me = useMe();
  if (!me) return <Login />;
  return me.role === 'admin' ? <AdminApp user={me} /> : <MechanicApp user={me} />;
}

createRoot(document.getElementById('root')).render(<><App /><Toasts /></>);

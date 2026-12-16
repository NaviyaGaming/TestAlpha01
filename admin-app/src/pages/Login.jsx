import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth, homeFor } from '../auth';

export function Login() {
  const { profile, loading } = useAuth();
  const from = useLocation().state?.from;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && profile && profile.role !== 'customer') return <Navigate to={from || homeFor(profile.role)} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const f = new FormData(e.target);
    const { error } = await supabase.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    setBusy(false);
    if (error) setError('Invalid email or password.');
  }

  return (
    <div className="staff-login">
      <form className="card stack" onSubmit={submit}>
        <div className="brand"><img src="/logo.png" alt="" /><h2>Torque<span>Point</span> <small>Staff</small></h2></div>
        <p className="muted">Admin and mechanic portal.</p>
        {profile?.role === 'customer' && <p className="alert">{profile.email} is a customer account, not staff.</p>}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
        {error && <p className="alert">{error}</p>}
        <button className="btn btn-lg" disabled={busy}>{busy ? 'Signing in...' : 'Sign In'}</button>
      </form>
    </div>
  );
}

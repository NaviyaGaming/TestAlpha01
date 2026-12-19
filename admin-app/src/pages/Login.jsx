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

  async function google() {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/login' } });
    if (error) setError(error.message);
  }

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
        <button type="button" className="btn btn-google btn-lg" onClick={google}>
          <i className="fa-brands fa-google" /> Continue with Google
        </button>
        <div className="divider"><span>or</span></div>
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
        {error && <p className="alert">{error}</p>}
        <button className="btn btn-lg" disabled={busy}>{busy ? <><i className="fa-solid fa-spinner fa-spin" /> Signing in...</> : <><i className="fa-solid fa-right-to-bracket" /> Sign In</>}</button>
      </form>
    </div>
  );
}

import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth, homeFor } from '../auth';

export function Login() {
  const { profile, loading } = useAuth();
  const from = useLocation().state?.from;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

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
    <div className="auth-page">
      <div className="auth-left">
        <div className="brand light"><img src="/logo.png" alt="" /><h2>Torque<span>Point</span> <small>Staff</small></h2></div>
        <div className="tagline">Every job, from drop-off to handover.</div>
        <p>Manage jobs, the team and stock, or work through your job board, all in one place.</p>
      </div>
      <div className="auth-right">
        <div className="auth-form">
          <h1>Welcome back</h1>
          <p className="muted">Sign in to the admin and mechanic portal.</p>
          {profile?.role === 'customer' && <p className="alert">{profile.email} is a customer account, not staff.</p>}
          <button type="button" className="btn btn-google btn-lg full" onClick={google}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Continue with Google
          </button>
          <div className="divider"><span>or</span></div>
          <form onSubmit={submit} className="stack">
            <label>Email<input name="email" type="email" required autoComplete="email" /></label>
            <label>Password
              <div className="input-wrap">
                <input name="password" type={show ? 'text' : 'password'} required autoComplete="current-password" />
                <button type="button" className="eye" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
                  <i className={'fa-regular ' + (show ? 'fa-eye-slash' : 'fa-eye')} />
                </button>
              </div>
            </label>
            {error && <p className="alert">{error}</p>}
            <button className="btn btn-lg" disabled={busy}>{busy ? <><i className="fa-solid fa-spinner fa-spin" /> Signing in...</> : <><i className="fa-solid fa-right-to-bracket" /> Sign In</>}</button>
          </form>
          <p className="center muted">No account? Ask your workshop admin to add you.</p>
        </div>
      </div>
    </div>
  );
}

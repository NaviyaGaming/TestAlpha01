// Sign in, register and password reset.
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth } from '../auth';
import { useLink } from '../components';
import { Entry, EntryForm, Field, GoogleButton, Loading, Login as SignIn, Password } from '../../../ui/ui.jsx';

const check = ({ error }) => { if (error) throw new Error(error.message); };
const origin = window.location.origin;

function NewPassword({ label = 'Password' }) {
  return <>
    <Field label={label} hint="At least 6 characters"><Password name="password" required minLength={6} autoComplete="new-password" /></Field>
    <Field label="Same password again"><Password name="confirm" required autoComplete="new-password" /></Field>
  </>;
}
const mustMatch = f => { if (f.password !== f.confirm) throw new Error('The two passwords are different.'); };

// On success the browser leaves for Google, and comes back to the page they wanted.
const google = (to, setError) => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: origin + to } })
  .then(({ error }) => error && setError(error.message));

export function Login() {
  const { session, profile, loading } = useAuth();
  const goal = useLocation().state;
  const from = goal?.from || '/services';
  const link = useLink();
  const [error, setError] = useState('');
  if (!loading && profile) return <Navigate to={from} state={goal?.state} replace />;

  async function password(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Email not confirmed' ? 'Confirm your email first. The link is in your inbox.' : 'Wrong email or password.');
  }
  return (
    <SignIn home={link('/')} title="Sign in" sub="Book a visit, follow the work and find your invoices." reason={error || (session && !loading && 'We couldn’t load your account. Sign in again.')} onSubmit={password}
      forgot={<p><a {...link('/forgot-password')}>Forgot password?</a></p>}>
      <GoogleButton onClick={() => google(from, setError)} />
      <p className="switch-page">New here? <a {...link('/register', goal)}>Create an account</a></p>
    </SignIn>
  );
}

export function Register() {
  const link = useLink();
  const goal = useLocation().state;
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');

  if (sentTo) return (
    <Entry home={link('/')} title="Check your email">
      <p>We sent a link to <strong>{sentTo}</strong>. Open it to finish creating your account, then sign in.</p>
      <a className="btn primary big" {...link('/login', goal)}>Go to sign in</a>
    </Entry>
  );
  async function register(f) {
    mustMatch(f);
    check(await supabase.auth.signUp({
      email: f.email, password: f.password,
      options: { data: { name: f.name, phone: f.phone }, emailRedirectTo: origin + '/login' },
    }));
    setSentTo(f.email);
  }
  return (
    <Entry home={link('/')} title="Create your account" sub="Your vehicles, bookings and invoices stay in it.">
      <EntryForm submit="Create account" doing="Creating…" reason={error} onSubmit={register}>
        <Field label="Full name"><input name="name" autoComplete="name" required maxLength={100} /></Field>
        <Field label="Email"><input name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Phone" optional><input name="phone" type="tel" autoComplete="tel" maxLength={30} /></Field>
        <NewPassword />
      </EntryForm>
      <GoogleButton onClick={() => google(goal?.from || '/services', setError)} />
      <p className="switch-page">Have an account? <a {...link('/login', goal)}>Sign in</a></p>
    </Entry>
  );
}

export function ForgotPassword() {
  const link = useLink();
  const [sentTo, setSentTo] = useState('');
  if (sentTo) return (
    <Entry home={link('/')} title="Check your email">
      <p>If <strong>{sentTo}</strong> has an account, we sent it a link to set a new password.</p>
      <a className="btn primary big" {...link('/login')}>Go to sign in</a>
    </Entry>
  );
  return (
    <Entry home={link('/')} title="Forgot your password?" sub="We email you a link to set a new one.">
      <EntryForm submit="Send the link" doing="Sending…" onSubmit={async f => {
        check(await supabase.auth.resetPasswordForEmail(f.email, { redirectTo: origin + '/reset-password' }));
        setSentTo(f.email);
      }}>
        <Field label="Email"><input name="email" type="email" required autoComplete="email" /></Field>
      </EntryForm>
      <p className="switch-page"><a {...link('/login')}>Back to sign in</a></p>
    </Entry>
  );
}

// The emailed link signs the person in and lands here. A used or expired link arrives with #error=... instead.
export function ResetPassword() {
  const { session, loading } = useAuth();
  const link = useLink();
  const [expired] = useState(() => window.location.hash.includes('error'));
  const [done, setDone] = useState(false);

  if (done) return (
    <Entry home={link('/')} title="Password changed" sub="Use the new one next time you sign in.">
      <a className="btn primary big" {...link('/services')}>Continue</a>
    </Entry>
  );
  if (loading) return <main className="page narrow"><Loading /></main>;
  if (expired || !session) return (
    <Entry home={link('/')} title="This link no longer works" sub="Each link works once, and expires after a while.">
      <a className="btn primary big" {...link('/forgot-password')}>Send a new link</a>
    </Entry>
  );
  return (
    <Entry home={link('/')} title="Set a new password" sub={`For ${session.user.email}`}>
      <EntryForm submit="Save new password" onSubmit={async f => { mustMatch(f); check(await supabase.auth.updateUser({ password: f.password })); setDone(true); }}>
        <NewPassword label="New password" />
      </EntryForm>
    </Entry>
  );
}

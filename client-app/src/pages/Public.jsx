import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth } from '../auth';
import { Header, ChatWidget } from '../components';

const openChat = () => window.dispatchEvent(new Event('open-chat'));

export function Home() {
  const { profile } = useAuth();
  return <>
    <Header />
    <main>
      <section className="hero-home">
        <div className="small-title">Vehicle Service Management System</div>
        <h1>Every Vehicle Has a <span>Torque Point.</span></h1>
        <p>Book, track and manage every service — from a routine oil change to a full engine overhaul — through one connected system built for precision.</p>
        <div className="row">
          <Link to={profile ? '/services' : '/login'} className="btn btn-lg">Get Started</Link>
          <a href="#about" className="btn btn-outline btn-lg">Learn More</a>
        </div>
      </section>

      <section id="about" className="container section">
        <div className="small-title">About the System</div>
        <h2>Built to Run a Service Center Like Clockwork</h2>
        <p className="muted">Customers book online, technicians track jobs bay-by-bay, and managers see the whole workshop at a glance — from intake to invoice.</p>
        <div className="features">
          {[['fa-calendar-check', 'Online Booking', 'Pick a service and a time slot without a single phone call.'],
            ['fa-gauge-high', 'Live Job Tracking', "Every vehicle's status updates from check-in to final inspection."],
            ['fa-file-invoice', 'Invoices & History', 'Download invoices and keep full service records in one place.']]
            .map(([icon, title, text]) => (
              <div key={title} className="card feature"><i className={'fa-solid ' + icon} /><h3>{title}</h3><p className="muted">{text}</p></div>
            ))}
        </div>
      </section>

      <section id="contact" className="container section">
        <div className="small-title">Get in Touch</div>
        <h2>Bring Your Vehicle to Torque Point</h2>
        <div className="features">
          <div className="card feature"><i className="fa-solid fa-location-dot" /><h3>Visit the Workshop</h3><p className="muted">124 Galle Road, Colombo, Sri Lanka</p></div>
          <div className="card feature"><i className="fa-solid fa-phone" /><h3>Call the Service Desk</h3><p className="muted">+94 11 234 5678</p></div>
          <div className="card feature"><i className="fa-solid fa-comments" /><h3>Chat With Us</h3><button className="btn" onClick={openChat}><i className="fa-solid fa-comments" /> Start a live chat</button></div>
        </div>
      </section>
      <footer className="footer">© TorquePoint — Vehicle Service Management System</footer>
    </main>
    <ChatWidget />
  </>;
}

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <div className="auth-left">
        <Link to="/" className="brand light"><img src="/logo.png" alt="" /><h2>Torque<span>Point</span></h2></Link>
        <div className="tagline">Precision service, tracked end to end.</div>
        <p>Book services, follow your repair status live and keep every invoice in one place.</p>
      </div>
      <div className="auth-right">
        <div className="auth-form">
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function GoogleButton({ onClick }) {
  return <>
    <button type="button" className="btn btn-google btn-lg full" onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      Continue with Google
    </button>
    <div className="divider"><span>or</span></div>
  </>;
}

function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input type={show ? 'text' : 'password'} {...props} />
      <button type="button" className="eye" onClick={() => setShow(s => !s)} aria-label="Show password">
        <i className={'fa-regular ' + (show ? 'fa-eye-slash' : 'fa-eye')} />
      </button>
    </div>
  );
}

export function Login() {
  const { profile, loading } = useAuth();
  const from = useLocation().state?.from;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && profile) return <Navigate to={from || '/services'} replace />;

  async function google() {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + (from || '/services') },
    });
    if (error) setError(error.message); // on success the browser leaves for Google
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const f = new FormData(e.target);
    const { error } = await supabase.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    setBusy(false);
    // On success the auth state changes and the <Navigate> above sends them to their portal.
    if (error) setError(error.message === 'Email not confirmed' ? 'Please confirm your email first — check your inbox for the link.' : 'Invalid email or password.');
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to manage your vehicle services.">
      <GoogleButton onClick={google} />
      <form onSubmit={submit} className="stack">
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<PasswordInput name="password" required autoComplete="current-password" /></label>
        {error && <p className="alert">{error}</p>}
        <button className="btn btn-lg" disabled={busy}>{busy ? <><i className="fa-solid fa-spinner fa-spin" /> Signing in...</> : <><i className="fa-solid fa-right-to-bracket" /> Sign In</>}</button>
      </form>
      <p className="center muted">Don't have an account? <Link to="/register">Sign Up</Link></p>
    </AuthShell>
  );
}

export function Register() {
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.password.length < 6) return setError('Password must be at least 6 characters long.');
    if (f.password !== f.confirm) return setError('Passwords do not match.');
    setBusy(true); setError('');
    const { error } = await supabase.auth.signUp({
      email: f.email, password: f.password,
      options: { data: { name: f.name, phone: f.phone }, emailRedirectTo: window.location.origin + '/login' },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSentTo(f.email);
  }

  if (sentTo) return (
    <AuthShell title="Check your email" subtitle="">
      <p>We sent a confirmation link to <strong>{sentTo}</strong>. Click it to activate your account, then sign in.</p>
      <Link to="/login" className="btn btn-lg">Go to Sign In</Link>
    </AuthShell>
  );

  return (
    <AuthShell title="Create your account" subtitle="Get started in less than a minute.">
      <GoogleButton onClick={() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/services' } })} />
      <form onSubmit={submit} className="stack">
        <label>Full Name<input name="name" required maxLength={100} /></label>
        <label>Email Address<input name="email" type="email" required autoComplete="email" /></label>
        <label>Phone Number (Optional)<input name="phone" maxLength={30} /></label>
        <label>Password<PasswordInput name="password" required minLength={6} autoComplete="new-password" /></label>
        <label>Confirm Password<PasswordInput name="confirm" required autoComplete="new-password" /></label>
        {error && <p className="alert">{error}</p>}
        <button className="btn btn-lg" disabled={busy}>{busy ? <><i className="fa-solid fa-spinner fa-spin" /> Creating...</> : <><i className="fa-solid fa-user-plus" /> Create Account</>}</button>
      </form>
      <p className="center muted">Already have an account? <Link to="/login">Sign In</Link></p>
    </AuthShell>
  );
}

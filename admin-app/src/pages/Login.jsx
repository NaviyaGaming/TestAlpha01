import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth, homeFor } from '../auth';
import { GoogleButton, Login as SignIn } from '../../../ui/ui.jsx';

export function Login() {
  const { session, profile, loading } = useAuth();
  const from = useLocation().state?.from;
  const [error, setError] = useState('');

  if (!loading && profile && profile.role !== 'customer') return <Navigate to={from || homeFor(profile.role)} replace />;

  async function google() {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/login' } });
    if (error) setError(error.message);
  }
  async function password(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error('Wrong email or password.');
  }

  return (
    <SignIn title="Admin sign in" sub="No account? Ask your workshop admin to add you." onSubmit={password}
      reason={error || (profile?.role === 'customer' && `${profile.email} is a customer account, not staff.`) || (session && !loading && !profile && 'We couldn’t load your account. Sign in again.')}>
      <GoogleButton onClick={google} />
    </SignIn>
  );
}

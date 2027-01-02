import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabase';
import { api } from './api';
import { Empty, Loading } from '../../ui/ui.jsx';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export const homeFor = role => (role === 'mechanic' ? '/jobs' : '/');

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still loading
  const [profile, setProfile] = useState(undefined);
  const userId = session?.user?.id;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Runs for every new token, not every new user: signing in again after a failed load must load the profile.
  useEffect(() => {
    if (session === undefined) return;
    if (!userId) return setProfile(null);
    let live = true;
    setProfile(p => (p?.id === userId ? p : undefined)); // same person: their page stays on screen meanwhile
    api('/me').then(p => live && setProfile(p), () => live && setProfile(p => p || null));
    return () => { live = false; };
  }, [session?.access_token, session === undefined]);

  const loading = session === undefined || profile === undefined;
  const logout = () => supabase.auth.signOut();
  return <AuthCtx.Provider value={{ session, profile, loading, logout }}>{children}</AuthCtx.Provider>;
}

// Staff-only app: customers who sign in here are refused.
export function Protected({ roles, children }) {
  const { profile, loading, logout } = useAuth();
  const loc = useLocation();
  if (loading) return <main className="page narrow"><Loading /></main>;
  if (!profile) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (profile.role === 'customer') return (
    <main className="page narrow"><Empty title="Staff only">
      <p className="muted">{profile.email} is a customer account. Use the customer site to book services.</p>
      <button className="btn" onClick={logout}>Sign out</button>
    </Empty></main>
  );
  if (!roles.includes(profile.role)) return <Navigate to={homeFor(profile.role)} replace />;
  return children;
}

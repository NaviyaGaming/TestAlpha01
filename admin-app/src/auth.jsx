import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabase';
import { api } from './api';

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

  const refresh = useCallback(() => api('/me').then(setProfile).catch(() => setProfile(null)), []);
  useEffect(() => {
    if (session === undefined) return;
    if (!userId) return setProfile(null);
    setProfile(undefined);
    refresh();
  }, [userId, session === undefined, refresh]);

  const loading = session === undefined || profile === undefined;
  const logout = () => supabase.auth.signOut();
  return <AuthCtx.Provider value={{ session, profile, loading, refresh, logout }}>{children}</AuthCtx.Provider>;
}

// Staff-only app: customers who sign in here are refused.
export function Protected({ roles, children }) {
  const { profile, loading, logout } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="loading"><i className="fa-solid fa-circle-notch fa-spin" /></div>;
  if (!profile) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (profile.role === 'customer') return (
    <div className="card center-card">
      <h2>Staff only</h2>
      <p className="muted">{profile.email} is a customer account. Use the customer site to book services.</p>
      <button className="btn" onClick={logout}><i className="fa-solid fa-right-from-bracket" /> Sign out</button>
    </div>
  );
  if (!roles.includes(profile.role)) return <Navigate to={homeFor(profile.role)} replace />;
  return children;
}

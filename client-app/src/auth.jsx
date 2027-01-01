import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { supabase } from './supabase';
import { api } from './api';
import { Loading } from '../../ui/ui.jsx';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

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

  const updateProfile = async fields => {
    const updated = await api('/me', { method: 'PUT', body: fields });
    setProfile(current => current?.id === updated.id ? updated : current);
  };
  const loading = session === undefined || profile === undefined;
  const logout = async () => { localStorage.removeItem('chat_token'); await supabase.auth.signOut(); };
  return <AuthCtx.Provider value={{ session, profile, loading, updateProfile, logout }}>{children}</AuthCtx.Provider>;
}

// Pages that need an account. Signing in goes back to the page, with whatever it was opened with.
export function Protected() {
  const { profile, loading } = useAuth();
  const { pathname, state } = useLocation();
  if (loading) return <main className="page narrow"><Loading /></main>;
  if (!profile) return <Navigate to="/login" state={{ from: pathname, state }} replace />;
  return <Outlet />;
}

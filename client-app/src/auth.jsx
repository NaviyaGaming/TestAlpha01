import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabase';
import { api } from './api';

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

  const refresh = useCallback(() => api('/me').then(setProfile).catch(() => setProfile(null)), []);
  useEffect(() => {
    if (session === undefined) return;
    if (!userId) return setProfile(null);
    setProfile(undefined);
    refresh();
  }, [userId, session === undefined, refresh]);

  const updateProfile = async fields => {
    const updated = await api('/me', { method: 'PUT', body: fields });
    setProfile(current => current?.id === updated.id ? updated : current);
  };
  const loading = session === undefined || profile === undefined;
  const logout = async () => { localStorage.removeItem('chat_token'); await supabase.auth.signOut(); };
  return <AuthCtx.Provider value={{ session, profile, loading, refresh, updateProfile, logout }}>{children}</AuthCtx.Provider>;
}

export function Protected({ children }) {
  const { profile, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="loading"><i className="fa-solid fa-circle-notch fa-spin" /></div>;
  if (!profile) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return children;
}

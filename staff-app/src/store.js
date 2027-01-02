import { useSyncExternalStore } from 'react';
import { createClient } from '@supabase/supabase-js';
import { applyAction } from './data';
import { glide, toast } from './ui';

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
// The browser uses Supabase only to sign in; all data goes through the Node API.
const supabase = configured ? createClient(url, key) : null;

// phase: 'loading' (first look), 'out' (signed out) or 'in'. error: why the last sync failed, or why sign-in was refused.
let state = { phase: 'loading', db: null, error: '' };
const subs = new Set();
const subscribe = f => (subs.add(f), () => subs.delete(f));
// A job that changed stage travels to its new lane; anything else just updates.
const stages = s => s.phase + s.db?.jobs.map(j => j.id + j.stage);
const set = patch => {
  const before = stages(state), tell = () => subs.forEach(f => f());
  state = { ...state, ...patch };
  if (stages(state) === before) tell(); else glide(tell);
};
export const useStore = () => useSyncExternalStore(subscribe, () => state);
export const useDb = () => useStore().db;

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const { data } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch((import.meta.env.VITE_API_URL || '') + '/api' + path, {
      method, body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(data.session && { Authorization: 'Bearer ' + data.session.access_token }) },
    });
  } catch { throw new Error('Can’t reach the server. Check the connection.'); }
  const json = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw Object.assign(new Error(json?.error || 'The workshop server isn’t answering. Is it running?'), { status: res.status });
  return json;
}

// Changes show at once and are sent one after another. A sync that overlaps one is thrown away, so it can't undo it on screen.
let version = 0, pending = 0, queue = Promise.resolve();
export async function refresh() {
  const started = version;
  try {
    const db = await api('/workshop');
    if (started === version && !pending) set({ phase: 'in', db, error: '' });
  } catch (e) {
    if (started !== version) return;
    if ([401, 403].includes(e.status)) await signOut(e.status === 403 && e.message === 'Access denied.' ? 'This is a customer account. Ask the admin to add you to the team.' : e.message);
    else set({ error: e.message });
  }
}

export function act(id, action, body, message) {
  const context = { by: state.db.me.name, now: Date.now(), work: state.db.work, users: state.db.users };
  const put = job => set({ db: { ...state.db, jobs: state.db.jobs.map(j => (j.id === id ? job : j)) } });
  try {
    const job = structuredClone(state.db.jobs.find(j => j.id === id));
    applyAction(job, action, body, context);
    if (!state.db.setup) put(job);
  } catch (e) { return toast(e.message, true); }
  version++; pending++;
  queue = queue.then(async () => {
    try {
      const res = await api(`/workshop/jobs/${id}/${action}`, body || {});
      pending--;
      if (!pending && state.db) put(res.job);
      if (res.message || message) toast(res.message || message);
    } catch (e) {
      pending--;
      toast(e.message, true);
      await refresh();
    }
  });
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'That email and password don’t match. Check both and try again.' : error.message);
  await refresh();
}
export async function signOut(reason) {
  version++;
  await supabase.auth.signOut({ scope: 'local' });
  location.hash = '';
  set({ phase: 'out', db: null, error: typeof reason === 'string' ? reason : '' });
}

if (configured) {
  supabase.auth.getSession().then(({ data }) => (data.session ? refresh() : set({ phase: 'out' })));
  // ponytail: polls every 10 s so the counter and the mechanics see each other's changes; use Supabase Realtime if that feels slow.
  setInterval(() => { if (!document.hidden && state.phase !== 'out') refresh(); }, 10e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.phase === 'in') refresh(); });
}

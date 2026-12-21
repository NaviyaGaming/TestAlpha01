import { useSyncExternalStore } from 'react';
import { seed } from './data';

// ponytail: the whole prototype database lives in localStorage. Swap act()/useDb() for API calls when connecting Supabase.
const KEY = 'torquepoint-staff-demo-v1';
const SESSION = 'torquepoint-staff-session';
const subs = new Set();
const emit = () => subs.forEach(f => f());
const subscribe = f => (subs.add(f), () => subs.delete(f));

function read() {
  try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved) return saved; } catch { /* corrupt: start over */ }
  const fresh = seed();
  localStorage.setItem(KEY, JSON.stringify(fresh));
  return fresh;
}
let db = read();
let me = sessionStorage.getItem(SESSION); // per tab, so admin and mechanic can sit side by side

// Every change goes through here: copy, change, save, redraw.
export function act(fn) {
  const next = structuredClone(db);
  fn(next);
  db = next;
  localStorage.setItem(KEY, JSON.stringify(db));
  emit();
}
export function resetDemo() {
  localStorage.removeItem(KEY);
  db = read();
  emit();
}
// Another tab (say, the mechanic's) changed something: show it here too.
addEventListener('storage', e => { if (e.key === KEY) { db = read(); emit(); } });

export const useDb = () => useSyncExternalStore(subscribe, () => db);

export function signIn(id) { me = id; sessionStorage.setItem(SESSION, id); emit(); }
export function signOut() { me = null; sessionStorage.removeItem(SESSION); location.hash = ''; emit(); }
export function useMe() {
  const id = useSyncExternalStore(subscribe, () => me);
  return useDb().users.find(u => u.id === id && u.active) || null;
}

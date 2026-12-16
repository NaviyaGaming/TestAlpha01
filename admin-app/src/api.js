import { supabase } from './supabase';

// Empty in dev (Vite proxies /api); set VITE_API_URL when the API is on another domain.
export const API_BASE = (import.meta.env.VITE_API_URL || '') + '/api';

export async function api(path, { method = 'GET', body, raw } = {}) {
  const { data } = await supabase.auth.getSession();
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (data.session) headers.Authorization = 'Bearer ' + data.session.access_token;
  const res = await fetch(API_BASE + path, { method, headers, body: body && JSON.stringify(body) });
  if (raw && res.ok) return res;
  const json = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
  return json;
}

// Authenticated file download (invoice PDF, CSV export).
export async function download(path, filename) {
  const res = await api(path, { raw: true });
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

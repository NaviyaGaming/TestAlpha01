// Tests only: an in-memory stand-in for the parts of Supabase the API uses, so endpoint tests never touch the real database.
// It covers the filters, embeds and constraints those endpoints need and throws on anything else. It does not run the SQL in supabase/.
import { createServer } from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'ES256', use: 'sig' };
const b64 = x => Buffer.from(JSON.stringify(x)).toString('base64url');
export function token(sub, more) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'ES256', typ: 'JWT', kid: 'test' })}.${b64({ sub, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600, ...more })}`;
  return `${body}.${sign('sha256', Buffer.from(body), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

// table -> embedded table -> how they join. [column here] is one row; { column there } is a list.
const JOINS = {
  bookings: { profiles: ['user_id'], vehicles: ['vehicle_id'], ratings: { on: 'booking_id' }, job_updates: { on: 'booking_id' }, job_parts: { on: 'job' } },
  vehicles: { profiles: ['user_id'] },
  profiles: { vehicles: { on: 'user_id' } },
  mechanics: { profiles: { on: 'mechanic_id' } },
};
const DEFAULTS = { bookings: () => ({ status: 'Booked', paid_at: null, mechanic_ids: [], assigned_mechanic_id: null, workshop: {}, created_at: new Date().toISOString() }) };

const text = v => (Array.isArray(v) ? `{${v.join(',')}}` : String(v));
const like = (v, s) => (typeof v === 'number' ? Number(s) : s);
const OPS = {
  eq: (v, s) => v != null && text(v) === s,
  neq: (v, s) => v != null && text(v) !== s,
  is: (v, s) => (s === 'null' ? v == null : String(v) === s),
  in: (v, s) => s.slice(1, -1).split(',').map(x => x.replace(/^"|"$/g, '')).includes(text(v)),
  cs: (v, s) => s.slice(1, -1).split(',').every(x => (v || []).map(String).includes(x)),
  gt: (v, s) => v > like(v, s), gte: (v, s) => v >= like(v, s), lt: (v, s) => v < like(v, s), lte: (v, s) => v <= like(v, s),
};

export function fakeSupabase(tables) {
  const embed = (table, row, select) => {
    const out = { ...row };
    for (const [other, join] of Object.entries(JOINS[table] || {})) {
      if (!new RegExp(`\\b${other}\\(`).test(select)) continue;
      const rows = tables[other] || [];
      out[other] = Array.isArray(join) ? rows.find(r => r.id === row[join[0]]) ?? null : rows.filter(r => r[join.on] === row.id);
    }
    return out;
  };
  const slotTaken = (row, self) => row.status !== 'Cancelled' && row.booking_time !== 'Walk-in' && tables.bookings.some(b =>
    b !== self && b.status !== 'Cancelled' && b.booking_date === row.booking_date && b.booking_time === row.booking_time);

  function rest(method, table, query, body) {
    const all = (tables[table] ??= []), select = query.get('select') || '';
    const tests = [...query].filter(([k]) => !['select', 'order', 'limit', 'columns'].includes(k) && !k.includes('.')).map(([column, raw]) => {
      const [, op, value] = /^(\w+)\.(.*)$/s.exec(raw) || [];
      if (!OPS[op]) throw new Error(`fake-supabase: unsupported filter ${column}=${raw}`);
      return row => OPS[op](row[column], value);
    });
    let rows = all.filter(row => tests.every(ok => ok(row)));
    if (method === 'POST') {
      rows = [body].flat().map(r => ({ id: Math.max(0, ...all.map(x => Number(x.id) || 0)) + 1, ...DEFAULTS[table]?.(), ...r }));
      if (table === 'bookings' && rows.some(r => slotTaken(r))) return { status: 409, body: { code: '23505', message: 'duplicate key' } };
      all.push(...rows);
    } else if (method === 'PATCH') {
      if (table === 'bookings' && rows.some(r => slotTaken({ ...r, ...body }, r))) return { status: 409, body: { code: '23505', message: 'duplicate key' } };
      rows.forEach(r => Object.assign(r, body));
    } else if (method === 'DELETE') tables[table] = all.filter(r => !rows.includes(r));
    const [by, direction] = (query.get('order') || '').split(',')[0].split('.');
    if (by) rows = [...rows].sort((a, b) => (a[by] > b[by] ? 1 : a[by] < b[by] ? -1 : 0) * (direction === 'desc' ? -1 : 1));
    return { status: method === 'POST' ? 201 : 200, body: rows.slice(0, Number(query.get('limit')) || undefined).map(r => embed(table, r, select)) };
  }

  async function handle(req, res) {
    const send = (status, body) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/auth/v1/.well-known/jwks.json') return send(200, { keys: [jwk] });
    const table = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1];
    if (!table) return send(404, { message: 'fake-supabase: no ' + url.pathname });
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try {
      const result = rest(req.method, table, url.searchParams, raw && JSON.parse(raw));
      if (result.status < 400 && req.headers.accept?.includes('pgrst.object')) {
        if (result.body.length !== 1) return send(406, { code: 'PGRST116', message: 'Not one row', details: `The result contains ${result.body.length} rows` });
        result.body = result.body[0];
      }
      send(result.status, result.body);
    } catch (e) { console.error(e); send(500, { message: e.message }); }
  }
  return { tables, handle, listen: () => new Promise(done => { const s = createServer(handle).listen(0, '127.0.0.1', () => done(s)); }) };
}

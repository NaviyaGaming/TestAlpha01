// An in-memory stand-in for the parts of Supabase the API uses, for the endpoint tests and `npm run demo`. Neither touches the real database.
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
  ratings: { bookings: ['booking_id'], profiles: ['user_id'] },
  leave_requests: { employees: ['employee_id'] },
};
const created = () => ({ created_at: new Date().toISOString() });
const DEFAULTS = {
  bookings: () => ({ status: 'Booked', paid_at: null, mechanic_ids: [], assigned_mechanic_id: null, workshop: {}, ...created() }),
  job_updates: created, chat_messages: created, chat_sessions: () => ({ status: 'open', ...created() }),
};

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

  // The booking_team trigger in 005_job_teams.sql: a job takes its mechanics, and gives them back when it is ready.
  const syncTeam = (row, old) => {
    if (!row.mechanic_ids) return row;
    const mechanics = tables.mechanics || [], had = old?.mechanic_ids || [], refuse = message => { throw Object.assign(new Error(message), { code: 'P0001' }); };
    if (['Ready for Pickup', 'Completed', 'Cancelled'].includes(row.status) || (old && row.status === 'Booked' && old.status !== 'Booked')) row.mechanic_ids = [];
    else if (['Vehicle Received', 'Awaiting Parts', 'In Progress'].includes(row.status) && !row.mechanic_ids.length && row.status !== old?.status)
      row.mechanic_ids = [(mechanics.find(m => m.is_available) || refuse('All mechanics are busy.')).id];
    const taken = row.mechanic_ids.filter(id => !had.includes(id)).map(id => mechanics.find(m => m.id === id));
    if (taken.some(m => !m?.is_available)) refuse('A selected mechanic is no longer available.');
    for (const m of taken) m.is_available = false;
    for (const m of mechanics) if (had.includes(m.id) && !row.mechanic_ids.includes(m.id)) m.is_available = true;
    return Object.assign(row, { assigned_mechanic_id: row.mechanic_ids[0] ?? null });
  };

  function rest(method, table, query, body) {
    const all = (tables[table] ??= []), select = query.get('select') || '';
    const test = (column, raw) => {
      const [, op, value] = /^(\w+)\.(.*)$/s.exec(raw) || [];
      if (!OPS[op]) throw new Error(`fake-supabase: unsupported filter ${column}=${raw}`);
      return row => OPS[op](row[column], value);
    };
    const tests = [...query].filter(([k]) => !['select', 'order', 'limit', 'columns'].includes(k) && !k.includes('.')).map(([column, raw]) => {
      if (column !== 'or') return test(column, raw);
      const any = raw.slice(1, -1).split(',').map(part => test(part.slice(0, part.indexOf('.')), part.slice(part.indexOf('.') + 1))); // (a.is.null,a.gte.2027-01-01)
      return row => any.some(ok => ok(row));
    });
    let rows = all.filter(row => tests.every(ok => ok(row)));
    if (method === 'POST') {
      rows = [body].flat().map(r => ({ id: Math.max(0, ...all.map(x => Number(x.id) || 0)) + 1, ...DEFAULTS[table]?.(), ...r }));
      if (table === 'bookings' && rows.some(r => slotTaken(r))) return { status: 409, body: { code: '23505', message: 'duplicate key' } };
      if (table === 'bookings') rows.forEach(r => syncTeam(r));
      all.push(...rows);
    } else if (method === 'PATCH') {
      if (table === 'bookings' && rows.some(r => slotTaken({ ...r, ...body }, r))) return { status: 409, body: { code: '23505', message: 'duplicate key' } };
      rows.forEach(r => Object.assign(r, table === 'bookings' && ('status' in body || 'mechanic_ids' in body) ? syncTeam({ ...r, ...body }, r) : body));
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
    } catch (e) { if (e.code) return send(400, { code: e.code, message: e.message }); console.error(e); send(500, { message: e.message }); }
  }
  return { tables, handle, listen: () => new Promise(done => { const s = createServer(handle).listen(0, '127.0.0.1', () => done(s)); }) };
}

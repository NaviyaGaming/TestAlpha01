// Starts everything at once. `npm run demo`: made-up data, no setup. `npm start`: your own Supabase project.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const root = import.meta.dirname, demo = process.argv.includes('--demo');
const APPS = [['Customer site', 'client-app', 5173], ['Admin', 'admin-app', 5174], ['Staff and mechanics', 'staff-app', 5175]];
const API = 'http://localhost:4100';
const stop = message => { console.error('\n' + message + '\n'); process.exit(1); };

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) stop(`This needs Node 22.13 or newer. You have ${process.version}. Get it from https://nodejs.org`);

if (!demo) {
  const needs = { server: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'], ...Object.fromEntries(APPS.map(([, dir]) => [dir, ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']])) };
  const problems = Object.entries(needs).flatMap(([dir, keys]) => {
    const file = join(root, dir, '.env');
    if (!existsSync(file)) return [`${dir}/.env is missing. Copy ${dir}/.env.example to it and fill it in.`];
    const env = parseEnv(readFileSync(file, 'utf8'));
    return keys.filter(k => !env[k] || env[k].includes('YOUR-PROJECT')).map(k => `${dir}/.env: fill in ${k}.`);
  });
  if (problems.length) stop(`Not set up yet:\n  ${problems.join('\n  ')}\n\nQUICKSTART.md shows where to find these. To look around first, run: npm run demo`);
}

const busy = port => new Promise(done => { const s = connect(port, 'localhost').on('connect', () => { s.destroy(); done(true); }).on('error', () => done(false)); });
const taken = (await Promise.all([4100, ...APPS.map(a => a[2])].map(async p => (await busy(p)) && p))).filter(Boolean);
if (taken.length) stop(`Port ${taken.join(', ')} is already in use. TorquePoint may be running in another window: close it there first.`);

for (const dir of ['server', ...APPS.map(a => a[1])]) if (!existsSync(join(root, dir, 'node_modules'))) {
  console.log(`Installing ${dir}. This happens once.`);
  if (spawnSync('npm install --no-fund --no-audit', { cwd: join(root, dir), stdio: 'inherit', shell: true }).status) stop(`Installing ${dir} failed. Check the internet connection and try again.`);
}

// The demo gets its own settings and none of yours, so it can't reach your real database or send email.
const { SystemRoot, PATH, APPDATA, TEMP, HOME } = process.env;
let apiEnv = process.env, appEnv = process.env;
if (demo) {
  const { startDemoDatabase, DEMO_DB_PORT } = await import('./server/demo.js');
  await startDemoDatabase().catch(e => stop('The demo database could not start: ' + e.message));
  const bare = { SystemRoot, PATH, APPDATA, TEMP, HOME }, url = 'http://127.0.0.1:' + DEMO_DB_PORT;
  apiEnv = { ...bare, PORT: '4100', SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: 'demo' };
  appEnv = { ...bare, VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: 'demo', VITE_API_URL: '' };
}

const running = [];
const run = (name, args, dir, env) => {
  const child = spawn(process.execPath, args, { cwd: join(root, dir), env, stdio: 'inherit' });
  child.on('exit', code => { if (!closing) { console.error(`\n${name} stopped${code ? ' with an error, shown above' : ''}.`); close(1); } });
  running.push(child);
};
let closing = false;
function close(code = 0) { closing = true; running.forEach(c => c.kill()); process.exit(code); }
process.on('SIGINT', () => close()).on('SIGTERM', () => close());

run('The API', [...(demo ? [] : ['--env-file=.env']), 'index.js'], 'server', apiEnv);
for (const [name, dir] of APPS) run(name, ['node_modules/vite/bin/vite.js', '--logLevel', 'warn', '--clearScreen', 'false'], dir, appEnv);

const answers = async url => { for (let i = 0; i < 120; i++) { try { await fetch(url); return; } catch { await new Promise(r => setTimeout(r, 250)); } } stop(`${url} did not start in 30 seconds.`); };
await Promise.all([API + '/api/public', ...APPS.map(a => 'http://localhost:' + a[2])].map(answers));
if (demo) await (await import('./server/demo.js')).fillWorkshop(API);

const rows = APPS.map(([name, , port]) => `  ${name.padEnd(21)}http://localhost:${port}`);
console.log(`\nTorquePoint is running${demo ? ' on made-up data' : ''}.\n\n${rows.join('\n')}\n`);
if (demo) console.log(`Sign in with any password:
  Owner                owner@demo.test   (Admin, Staff)
  Front desk           desk@demo.test    (Admin, Staff)
  Mechanic             kasun@demo.test   (Staff, has a car to inspect)
  Customer             amal@demo.test    (Customer site)

Nothing is saved: it all starts fresh next time.`);
console.log('Press Ctrl+C here to stop.\n');

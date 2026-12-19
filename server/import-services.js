import { createClient } from '@supabase/supabase-js';
import { starterServices } from './catalogue.js';

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const read = async () => {
  const { data, error } = await db.from('service_packages').select('*').is('model', null);
  if (error) throw error;
  return new Map(data.map(row => [row.service_name.trim().toLowerCase(), row]));
};
const existing = await read();
const pending = starterServices.filter(s => !existing.has(s.service_name.toLowerCase()))
  .map(({ service_name, description, price, est_time }) => ({ service_name, description, price, est_time }));
console.log(existing.size, 'general packages already present;', pending.length, 'to add.');
if (pending.length && process.argv.includes('--apply')) {
  const { error } = await db.from('service_packages').insert(pending);
  if (error) throw error;
  const saved = await read();
  for (const item of pending) {
    const row = saved.get(item.service_name.toLowerCase());
    if (!row || row.price !== item.price || row.est_time !== item.est_time || row.description !== item.description)
      throw new Error('Check ' + item.service_name);
  }
  console.log('Verified', pending.length, 'new packages.');
}

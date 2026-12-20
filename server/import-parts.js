// Load a parts list into the Supabase inventory (run supabase/migrations/006_inventory.sql first).
//   node --env-file=.env import-parts.js parts.csv
// Same columns as the admin "Export CSV" file (Status is ignored), so you can export, edit in Excel and import.
// New part numbers are added; existing ones get their details updated and stock set to "In stock" (logged as a count).
// All or nothing: if any row is wrong, nothing is written and every bad row is listed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { inventoryStore } from './inventory.js';

export function parseCsv(text) {
  const rows = [[]]; let cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      rows.at(-1).push(cell); cell = ''; rows.push([]);
    } else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(c => c.trim()));
}

const columns = { sku: 'SKU', name: 'Name', category: 'Category', supplier: 'Supplier', location: 'Shelf',
  stock: 'In stock', minimum: 'Minimum', cost: 'Cost (Rs)', price: 'Selling price (Rs)' };

export function partsFromCsv(text) {
  const [header = [], ...rows] = parseCsv(text);
  const at = Object.entries(columns).map(([key, label]) => {
    const i = header.findIndex(h => h.trim().toLowerCase() === label.toLowerCase());
    if (i < 0) throw new Error('Missing column: ' + label);
    return [key, i];
  });
  return rows.map(row => Object.fromEntries(at.map(([key, i]) => [key, (row[i] ?? '').trim()])));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.log('Usage: node --env-file=.env import-parts.js parts.csv'); process.exit(1); }
  const parts = partsFromCsv(readFileSync(file, 'utf8'));
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  try {
    const { added, updated } = await inventoryStore(db).import(parts, 'import');
    console.log('Imported', parts.length, 'rows:', added, 'added,', updated, 'updated.');
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

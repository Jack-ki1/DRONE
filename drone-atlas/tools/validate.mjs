// Fails if a catalog entry is missing its model, thumbnail or licence info. Run: npm run validate
import { readFileSync, existsSync } from 'node:fs';
const cat = JSON.parse(readFileSync('public/catalog.json', 'utf8'));
const need = ['id', 'name', 'cat', 'class', 'span', 'v', 'tagline', 'about', 'facts', 'model', 'licence', 'credit', 'source', 'licenceUrl'];
let bad = 0; const ids = new Set();
for (const d of cat.drones) {
  const err = (m) => { console.error(`✗ ${d.id ?? '?'}: ${m}`); bad++; };
  for (const k of need) if (d[k] == null || d[k] === '') err(`missing "${k}"`);
  if (ids.has(d.id)) err('duplicate id'); ids.add(d.id);
  if (!['hover', 'plane', 'hybrid'].includes(d.class)) err('class must be hover | plane | hybrid');
  for (const f of [d.model, d.thumb, ...(d.images ?? []).map((i) => i[0])].filter(Boolean)) if (!existsSync('public/' + f)) err(`file not found: ${f}`);
}
console.log(bad ? `\n${bad} problem(s)` : `✓ ${cat.drones.length} drones valid`);
process.exit(bad ? 1 : 0);

// Add a downloaded model (e.g. from vinish.dev, Free3D, Sketchfab, NASA) to the atlas.
//   node tools/ingest.mjs ~/Downloads/drone.glb --id my-drone --name "My Drone" --cat Consumer --class hover \
//        --span 0.35 --v 18 --licence "CC BY 4.0" --author "Jane Doe" --source-url https://… [--licence-url https://…] [--yaw 180]
// Accepts .glb/.gltf. For OBJ/FBX/STL/DAE first export a GLB (Blender, or tools/convert.py), then ingest.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, writeFileSync } from 'node:fs';
const [file, ...rest] = process.argv.slice(2);
const a = {}; for (let i = 0; i < rest.length; i += 2) a[rest[i].replace(/^--/, '')] = rest[i + 1];
const need = ['id', 'name', 'cat', 'class', 'span', 'licence', 'author', 'source-url'];
if (!file || need.some((k) => !a[k])) { console.error('usage: node tools/ingest.mjs <model.glb> ' + need.map((k) => `--${k} …`).join(' ')); process.exit(1); }
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(file);
await doc.transform(dedup(), prune(), weld(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(`public/models/${a.id}.glb`, doc);
const cat = JSON.parse(readFileSync('public/catalog.json', 'utf8'));
cat.drones = cat.drones.filter((d) => d.id !== a.id);
cat.drones.push({
  id: a.id, name: a.name, cat: a.cat, class: a.class, span: +a.span, v: +(a.v ?? 15), yaw: +(a.yaw ?? 0),
  tagline: a.tagline ?? `${a.name} — edit this line in public/catalog.json.`, about: a.about ?? 'Add a short description in public/catalog.json.',
  facts: [['Source', a['source-url']]], model: `models/${a.id}.glb`, thumb: '', images: [],
  licence: a.licence, credit: a.author, source: a['source-url'], licenceUrl: a['licence-url'] ?? a['source-url'] });
writeFileSync('public/catalog.json', JSON.stringify(cat, null, 2) + '\n');
console.log(`added ${a.id}. Next: add a thumbnail (python3 tools/render_previews.py), edit facts in public/catalog.json, npm run validate`);

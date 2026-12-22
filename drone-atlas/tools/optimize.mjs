// Compress every GLB in public/models in place (weld + quantize + meshopt). Safe to re-run.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readdirSync, statSync } from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const dir = 'public/models';
for (const f of readdirSync(dir).filter(f => f.endsWith('.glb'))) {
  const p = `${dir}/${f}`, before = statSync(p).size;
  const doc = await io.read(p);
  await doc.transform(dedup(), prune(), weld(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(p, doc);
  console.log(f.padEnd(18), `${(before/1e3).toFixed(0)} KB -> ${(statSync(p).size/1e3).toFixed(0)} KB`);
}

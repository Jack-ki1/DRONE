import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import * as G from '../src/world/geo.js';
import { buildCity } from '../tools/city/pipeline.mjs';
import { heightOf, projector, mergeFootprints, estimateHeights } from '../tools/city/normalize.mjs';
const flatH = () => 0;
test('gabled house has walls, roof slopes and gables; all wall normals face outward', () => {
  const m = new G.Soup(); G.addBuilding(m, { p: [0, 0, 20, 0, 20, 12, 0, 12], h: 12, rs: 1, rh: 3, c: 0xcfb08a }, flatH, 2); assert.equal(m.count, 14);
  let bad = 0; for (let i = 0; i < m.count; i++) { const ny = m.nor[i * 9 + 1], nx = m.nor[i * 9], nz = m.nor[i * 9 + 2], cx = (m.pos[i * 9] + m.pos[i * 9 + 3] + m.pos[i * 9 + 6]) / 3 - 10, cz = (m.pos[i * 9 + 2] + m.pos[i * 9 + 5] + m.pos[i * 9 + 8]) / 3 - 6; if (Math.abs(ny) < 0.5 && nx * cx + nz * cz < 0) bad++; }
  assert.equal(bad, 0); assert.ok(!m.pos.some(Number.isNaN));
});
test('L-shaped footprint falls back to a flat roof and still meshes', () => { const m = new G.Soup(); assert.ok(G.addBuilding(m, { p: [0, 0, 30, 0, 30, 10, 10, 10, 10, 30, 0, 30], h: 30, rs: 1, rh: 3, c: 0x889 }, flatH, 2)); assert.equal(m.count, 16); });
test('roads drape on terrain and face up', () => {
  const r = G.ribbon([0, 0, 100, 0, 200, 50], 8, (x) => x * 0.01, 0.1); let down = 0;
  for (let i = 0; i < r.idx.length; i += 3) { const a = r.idx[i] * 3, b = r.idx[i + 1] * 3, c = r.idx[i + 2] * 3; if ((r.pos[b + 2] - r.pos[a + 2]) * (r.pos[c] - r.pos[a]) - (r.pos[b] - r.pos[a]) * (r.pos[c + 2] - r.pos[a + 2]) <= 0) down++; } assert.equal(down, 0);
});
test('collider: walls, roofs, trees, poles and power lines', () => {
  const data = { b: [{ p: [0, 0, 20, 0, 20, 20, 0, 20], h: 30, c: 1 }], t: [50, 50], pl: [{ k: 0, p: [100, 0, 140, 0] }] }, c = G.makeCollider(data, flatH);
  assert.equal(G.hitCollider(c, 10, 10, 10, 0.3, flatH), 'Hit a building'); assert.equal(G.hitCollider(c, 10, 40, 10, 0.3, flatH), null);
  assert.equal(G.hitCollider(c, 20.3, 10, 10, 0.5, flatH), 'Hit a building', 'grazing a wall counts'); assert.equal(G.hitCollider(c, 50, 5, 50, 0.3, flatH), 'Hit a tree');
  assert.equal(G.hitCollider(c, 100, 5, 0, 0.3, flatH), 'Hit a pole'); assert.equal(G.hitCollider(c, 120, 5, 0, 0.3, flatH), null, 'open air under a low sagging span');
  const s = c.segs; const mid = (s.length / 6 >> 1) * 6; assert.equal(G.hitCollider(c, s[mid], s[mid + 1], s[mid + 2], 0.3, flatH), 'Hit a power line');
});
test('OSM height rules: tag > levels > type default', () => { assert.deepEqual(heightOf({ height: '42 m' }), { h: 42, known: true }); assert.equal(heightOf({ 'building:levels': '5' }).h, 16); assert.equal(heightOf({ building: 'house' }).known, false); });
test('footprint merge fills unknown heights and only adds footprints OSM lacks', () => {
  const proj = projector(51.5, -0.12), r = [[0, 0], [20, 0], [20, 20], [0, 20]], b = [{ ring: r, h: 10, mh: 0, known: false, c: 1 }];
  const sq = (x, z, s) => [[x, z], [x + s, z], [x + s, z + s], [x, z + s], [x, z]].map(([X, Z]) => { const [lat, lon] = proj.inv(X, Z); return [lon, lat]; });
  const res = mergeFootprints(b, [{ ring: sq(2, 2, 10), height: 31 }, { ring: sq(300, 300, 15), height: -1 }], proj); assert.deepEqual([res.filled, res.added], [1, 1]); assert.equal(b[0].h, 31); estimateHeights(b); assert.ok(b[1].h >= 3);
});
test('pipeline: Overpass fixture -> city chunks that the engine can read', async () => {
  const osm = JSON.parse(readFileSync(new URL('./fixtures/mini.osm.json', import.meta.url))), out = join(mkdtempSync(join(tmpdir(), 'city-')), 'mini');
  const res = await buildCity({ elements: osm.elements, bbox: [51.4985, -0.1215, 51.5015, -0.1175], name: 'mini', out });
  assert.equal(res.buildings, 3); assert.ok(existsSync(join(out, 'meta.json'))); const meta = JSON.parse(readFileSync(join(out, 'meta.json'))); assert.ok(meta.chunks.length >= 1);
  let b = 0, r = 0, t = 0, pl = 0, g = 0; for (const [cx, cz] of meta.chunks) { const d = JSON.parse(readFileSync(join(out, 'chunks', `${cx}_${cz}.json`))); b += d.b?.length ?? 0; r += d.r?.length ?? 0; t += (d.t?.length ?? 0) / 2; pl += d.pl?.length ?? 0; g += d.g?.length ?? 0; }
  assert.ok(b === 3 && r >= 1 && t >= 1 && pl >= 1 && g >= 1, JSON.stringify({ b, r, t, pl, g }));
  const house = JSON.parse(readFileSync(join(out, 'chunks', meta.chunks.map(([x, z]) => `${x}_${z}.json`)[0]))).b[0]; assert.ok(house.h > 5);
});

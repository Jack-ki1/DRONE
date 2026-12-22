// Shared by the sample generator and the real-data pipeline: writes the Drone Atlas city format.
//   cities/<name>/meta.json · terrain.bin (Float32 grid) · chunks/<cx>_<cz>.json
// All coordinates are metres in a local frame: +X east, +Z south (three.js convention), +Y up.
import { mkdirSync, writeFileSync } from 'node:fs';
export const CHUNK = 240;
const r1 = (v) => Math.round(v * 10) / 10;
const flat = (pts) => pts.flatMap(([x, z]) => [r1(x), r1(z)]);
const cOf = (v) => Math.floor(v / CHUNK);
export const centroid = (ring) => { let x = 0, z = 0; for (const p of ring) { x += p[0]; z += p[1]; } return [x / ring.length, z / ring.length]; };

/** split a polyline into per-chunk runs (by segment midpoint); runs share their boundary vertex so lines stay continuous */
export function runsByChunk(pts) {
  const runs = []; let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const cx = cOf((pts[i][0] + pts[i + 1][0]) / 2), cz = cOf((pts[i][1] + pts[i + 1][1]) / 2);
    if (!cur || cur.cx !== cx || cur.cz !== cz) { cur = { cx, cz, pts: [pts[i]] }; runs.push(cur); }
    cur.pts.push(pts[i + 1]);
  }
  return runs;
}

/** f = { buildings, roads, water, waterways, green, trees, power, lamps }  (see docs/CITY_FORMAT.md) */
export function writeCity(outDir, meta, terrain, f) {
  const chunks = new Map();
  const get = (cx, cz) => { const k = `${cx}_${cz}`; if (!chunks.has(k)) chunks.set(k, { cx, cz, b: [], r: [], w: [], ww: [], g: [], t: [], pl: [], lp: [] }); return chunks.get(k); };
  for (const b of f.buildings ?? []) { const [x, z] = centroid(b.ring); const o = { p: flat(b.ring), h: r1(b.h), c: b.c }; if (b.mh) o.mh = r1(b.mh); if (b.rs) { o.rs = b.rs; o.rh = r1(b.rh ?? 0); } if (b.lm) o.lm = 1; get(cOf(x), cOf(z)).b.push(o); }
  for (const r of f.roads ?? []) for (const run of runsByChunk(r.p)) get(run.cx, run.cz).r.push({ k: r.k, w: r.w, p: flat(run.pts) });
  for (const r of f.waterways ?? []) for (const run of runsByChunk(r.p)) get(run.cx, run.cz).ww.push({ w: r.w, y: r1(r.y ?? 0), p: flat(run.pts) });
  const overlap = (ring, fn) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let cx = cOf(x0); cx <= cOf(x1); cx++) for (let cz = cOf(z0); cz <= cOf(z1); cz++) fn(get(cx, cz)); };
  for (const w of f.water ?? []) overlap(w.ring, (c) => c.w.push({ y: r1(w.y), p: flat(w.ring) }));
  for (const g of f.green ?? []) overlap(g.ring, (c) => c.g.push({ k: g.k, p: flat(g.ring) }));
  for (const [x, z] of f.trees ?? []) get(cOf(x), cOf(z)).t.push(r1(x), r1(z));
  for (const [x, z] of f.lamps ?? []) get(cOf(x), cOf(z)).lp.push(r1(x), r1(z));
  for (const l of f.power ?? []) for (const run of runsByChunk(l.p)) get(run.cx, run.cz).pl.push({ k: l.k, p: flat(run.pts) });
  mkdirSync(`${outDir}/chunks`, { recursive: true });
  for (const c of chunks.values()) { const { cx, cz, ...d } = c; for (const k of Object.keys(d)) if (!d[k].length) delete d[k]; writeFileSync(`${outDir}/chunks/${cx}_${cz}.json`, JSON.stringify(d)); }
  writeFileSync(`${outDir}/terrain.bin`, Buffer.from(terrain.data.buffer, terrain.data.byteOffset, terrain.data.byteLength));
  const list = [...chunks.values()].map((c) => [c.cx, c.cz]);
  writeFileSync(`${outDir}/meta.json`, JSON.stringify({ version: 1, chunk: CHUNK, ...meta, terrain: { file: 'terrain.bin', n: terrain.n, step: terrain.step, minx: terrain.minx, minz: terrain.minz }, chunks: list }, null, 1));
  return { chunks: list.length, buildings: (f.buildings ?? []).length, trees: (f.trees ?? []).length, roads: (f.roads ?? []).length };
}

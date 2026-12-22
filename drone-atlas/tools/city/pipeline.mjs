// Overpass JSON (+ optional Overture / Microsoft footprints, Terrarium terrain) -> public/cities/<name>
import { writeCity, CHUNK } from './chunker.mjs';
import { projector, normalizeOSM, mergeFootprints, estimateHeights } from './normalize.mjs';
import { PNG } from 'pngjs';

/** Decode AWS Terrarium tiles ((r*256 + g + b/256) - 32768 metres) and sample them onto the city grid. */
export async function terrainFromTiles(proj, bounds, step, zoom, fetchTile) {
  const [x0, z0, x1, z1] = bounds, n = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1; if (n !== nz) throw new Error('terrain grid must be square');
  const tiles = new Map(), data = new Float32Array(n * n), scale = 2 ** zoom;
  const tile = async (tx, ty) => { const k = `${tx}/${ty}`; if (!tiles.has(k)) tiles.set(k, fetchTile(zoom, tx, ty).then((buf) => PNG.sync.read(Buffer.from(buf)))); return tiles.get(k); };
  const px = (lat, lon) => [((lon + 180) / 360) * scale * 256, ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * scale * 256];
  const elev = async (X, Y) => { const t = await tile(Math.floor(X / 256), Math.floor(Y / 256)), i = Math.min(255, Math.floor(X % 256)), j = Math.min(255, Math.floor(Y % 256)), o = (j * 256 + i) * 4; return t.data[o] * 256 + t.data[o + 1] + t.data[o + 2] / 256 - 32768; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [lat, lon] = proj.inv(x0 + i * step, z0 + j * step), [X, Y] = px(lat, lon); data[j * n + i] = await elev(X, Y); }
  return { n, step, minx: x0, minz: z0, data };
}
export const flatTerrain = (bounds, step, y = 0) => { const n = Math.round((bounds[2] - bounds[0]) / step) + 1; return { n, step, minx: bounds[0], minz: bounds[1], data: new Float32Array(n * n).fill(y) }; };

export async function buildCity({ elements, bbox, name, title, out, extra = [], terrain, zoom = 14, fetchTile, step = 6 }) {
  const [s, w, n, e] = bbox, proj = projector((s + n) / 2, (w + e) / 2);
  const [ax, az] = proj.fwd(n, w), [bx, bz] = proj.fwd(s, e);
  const half = Math.max(Math.ceil((bx - ax) / CHUNK), Math.ceil((bz - az) / CHUNK)) * CHUNK, cx = Math.round((ax + bx) / 2 / CHUNK) * CHUNK, cz = Math.round((az + bz) / 2 / CHUNK) * CHUNK;
  const bounds = [cx - half / 2, cz - half / 2, cx + half / 2, cz + half / 2];
  const f = normalizeOSM(elements, proj); const merged = extra.length ? mergeFootprints(f.buildings, extra, proj) : { filled: 0, added: 0 }; estimateHeights(f.buildings);
  const T = terrain ?? (fetchTile ? await terrainFromTiles(proj, bounds, step, zoom, fetchTile) : flatTerrain(bounds, step));
  const { makeHeight } = await import('../../src/world/geo.js'); const h = makeHeight(T);
  for (const wt of f.water) wt.y = Math.min(...wt.ring.map(([x, z]) => h(x, z))) + 0.05;
  for (const ww of f.waterways) ww.y = Math.min(...ww.p.map(([x, z]) => h(x, z))) - 0.2;
  const stats = writeCity(out, { name, title: title ?? name, bounds, spawn: spawnOn(f.roads, bounds), defaultGround: 'grass', origin: { lat: (s + n) / 2, lon: (w + e) / 2 },
    attribution: ['© OpenStreetMap contributors (ODbL)', ...(extra.length ? ['Building footprints: Overture Maps / Microsoft Global ML Building Footprints'] : []), ...(fetchTile ? ['Terrain: Mapzen / AWS Terrain Tiles'] : [])] }, T, f);
  return { ...stats, ...merged, bounds };
}
function spawnOn(roads, b) { const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2; let best = null, bd = 1e18;
  for (const r of roads) if (r.k <= 3) for (let i = 0; i < r.p.length - 1; i++) { const d = Math.hypot(r.p[i][0] - cx, r.p[i][1] - cz); if (d < bd) { bd = d; best = { x: r.p[i][0], z: r.p[i][1], yaw: Math.atan2(-(r.p[i + 1][0] - r.p[i][0]), -(r.p[i + 1][1] - r.p[i][1])) }; } }
  return best ?? { x: cx, z: cz, yaw: 0 }; }

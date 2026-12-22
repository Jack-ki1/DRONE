// OpenStreetMap (Overpass JSON, "out geom") + optional building footprints -> Drone Atlas features. Pure functions, unit-tested with fixtures.
import { centroid } from './chunker.mjs';
export const projector = (lat0, lon0) => { const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), kz = 110540; return { fwd: (lat, lon) => [(lon - lon0) * kx, -(lat - lat0) * kz], inv: (x, z) => [lat0 - z / kz, lon0 + x / kx] }; };
const num = (s) => { const m = /(-?\d+(?:\.\d+)?)/.exec(String(s ?? '')); return m ? parseFloat(m[1]) : null; };
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const ROOF = { flat: 0, gabled: 1, skillion: 1, gambrel: 1, hipped: 2, 'half-hipped': 2, mansard: 2, pyramidal: 3, pyramid: 3 };
const DEFAULT_H = { house: 7, detached: 7, semidetached_house: 7, terrace: 8, residential: 12, apartments: 18, dormitory: 15, commercial: 20, office: 25, retail: 8, industrial: 9, warehouse: 8, church: 14, cathedral: 30, garage: 3, garages: 3, shed: 3, hut: 3, hospital: 20, school: 12, university: 16, hotel: 25, yes: 10 };
const COLORS = { white: 0xeeeeee, grey: 0x999999, gray: 0x999999, red: 0xb5523b, brown: 0x8b6b4a, beige: 0xd9c9a8, yellow: 0xe0c872, black: 0x444444, blue: 0x6a86a8, green: 0x7a9a72, orange: 0xd9894f };
const colour = (s, d) => { if (!s) return d; if (/^#[0-9a-f]{6}$/i.test(s)) return parseInt(s.slice(1), 16); return COLORS[String(s).toLowerCase()] ?? d; };
const PALETTE = [0xe8dcc8, 0xd9c7a8, 0xc98f6b, 0xe3e0d8, 0xb7a38c, 0xcfd6cf, 0xb5bcc4, 0x9aa7b2];
const ROAD = { motorway: [0, 22], trunk: [0, 20], motorway_link: [0, 9], trunk_link: [0, 9], primary: [1, 16], primary_link: [1, 8], secondary: [2, 14], tertiary: [2, 12], residential: [3, 9], unclassified: [3, 9], living_street: [3, 7], service: [4, 5], pedestrian: [5, 5], footway: [5, 2.5], path: [5, 2], cycleway: [5, 3], track: [5, 3.5], steps: [5, 2] };
const WWAY = { river: 25, canal: 12, stream: 4, drain: 3, ditch: 2 };
const GREEN = (t) => t.leisure && /^(park|garden|pitch|playground|golf_course|recreation_ground|common)$/.test(t.leisure) ? 0 : t.landuse === 'cemetery' ? 0 : (t.natural && /^(wood|scrub)$/.test(t.natural)) || t.landuse === 'forest' ? 1
  : t.landuse && /^(residential|commercial|retail|industrial|construction|garages|railway)$/.test(t.landuse) ? 2 : t.landuse && /^(meadow|grass|farmland|orchard|vineyard|village_green|farmyard|allotments)$/.test(t.landuse) || t.natural === 'grassland' ? 3 : null;
const ring = (geom, f) => geom.map((q) => f(q.lat, q.lon));
const closed = (r) => r.length >= 4 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
const inRing = (x, z, r) => { let o = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) o = !o; return o; };
const roofOf = (t) => ROOF[t['roof:shape']] ?? 0;

export function heightOf(t) {
  const h = num(t.height) ?? num(t['building:height']); if (h != null) return { h, known: true };
  const lv = num(t['building:levels']); if (lv != null) return { h: lv * 3.2 + (num(t['roof:height']) ?? (roofOf(t) ? 2.5 : 0)), known: true };
  return { h: DEFAULT_H[t.building] ?? 10, known: false };
}
export function normalizeOSM(elements, proj, opts = {}) {
  const f = proj.fwd, out = { buildings: [], parts: [], roads: [], water: [], waterways: [], green: [], trees: [], power: [], lamps: [] };
  const addBuilding = (r, t, isPart) => {
    if (!closed(r)) return; const { h, known } = heightOf(t), mh = num(t.min_height) ?? (num(t['building:min_level']) ?? 0) * 3.2, rs = roofOf(t);
    const b = { ring: r.slice(0, -1), h: Math.max(h, mh + 2), mh, rs, rh: num(t['roof:height']) ?? (rs ? 2.5 : 0), c: colour(t['building:colour'] ?? t['building:facade:colour'], PALETTE[Math.floor(hash(r[0][0], r[0][1]) * PALETTE.length)]), known, type: t.building };
    (isPart ? out.parts : out.buildings).push(b);
  };
  for (const e of elements) {
    const t = e.tags ?? {};
    if (e.type === 'node') { if (t.natural === 'tree') out.trees.push(f(e.lat, e.lon)); if (t.highway === 'street_lamp') out.lamps.push(f(e.lat, e.lon)); continue; }
    if (e.type === 'relation') { if (t.building && e.members) for (const m of e.members) if (m.role === 'outer' && m.geometry) addBuilding(ring(m.geometry, f), t, false); continue; }
    if (e.type !== 'way' || !e.geometry) continue; const r = ring(e.geometry, f);
    if (t['building:part']) addBuilding(r, { ...t, building: t['building:part'] }, true);
    else if (t.building && t.building !== 'no') addBuilding(r, t, false);
    else if (t.highway && ROAD[t.highway]) { const [k, w0] = ROAD[t.highway], w = num(t.width) ?? (num(t.lanes) ? num(t.lanes) * 3.2 : w0); out.roads.push({ k, w, p: r }); }
    else if (t.natural === 'water' || t.waterway === 'riverbank' || t.landuse === 'reservoir') { if (closed(r)) out.water.push({ ring: r.slice(0, -1), y: 0 }); }
    else if (t.waterway && WWAY[t.waterway]) out.waterways.push({ w: num(t.width) ?? WWAY[t.waterway], p: r, y: 0 });
    else if (t.power === 'line' || t.power === 'minor_line') out.power.push({ k: t.power === 'line' ? 1 : 0, p: r });
    else if (t.natural === 'tree_row') { for (let i = 0; i < r.length - 1; i++) { const n = Math.max(1, Math.floor(Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]) / 8)); for (let s = 0; s < n; s++) out.trees.push([r[i][0] + ((r[i + 1][0] - r[i][0]) * s) / n, r[i][1] + ((r[i + 1][1] - r[i][1]) * s) / n]); } }
    else { const k = GREEN(t); if (k != null && closed(r)) out.green.push({ k, ring: r.slice(0, -1) }); }
  }
  // OSM building parts replace the building outline they sit on (as OSM2World does)
  out.buildings = out.buildings.filter((b) => !out.parts.some((p) => { const [x, z] = centroid(p.ring); return inRing(x, z, b.ring); }));
  out.buildings.push(...out.parts);
  // scatter trees inside woods (deterministic)
  for (const g of out.green) if (g.k === 1) { const xs = g.ring.map((q) => q[0]), zs = g.ring.map((q) => q[1]); let n = 0;
    for (let x = Math.min(...xs); x < Math.max(...xs) && n < 4000; x += 13) for (let z = Math.min(...zs); z < Math.max(...zs) && n < 4000; z += 13) { const px = x + hash(x, z) * 9, pz = z + hash(z, x) * 9; if (inRing(px, pz, g.ring)) { out.trees.push([px, pz]); n++; } } }
  return out;
}
/** Fill unknown heights from footprint datasets (Overture / Microsoft: [{ring, height}]) and add footprints OSM lacks. */
export function mergeFootprints(buildings, extra, proj) {
  const cell = 60, grid = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (const b of buildings) { const [x, z] = centroid(b.ring); const k = key(x, z); (grid.get(k) ?? grid.set(k, []).get(k)).push(b); }
  const near = (x, z) => { const o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) o.push(...(grid.get(`${Math.floor(x / cell) + i},${Math.floor(z / cell) + j}`) ?? [])); return o; };
  let filled = 0, added = 0;
  for (const e of extra) {
    const ringM = e.ring.map(([lon, lat]) => proj.fwd(lat, lon)), [x, z] = centroid(ringM), hit = near(x, z).find((b) => inRing(x, z, b.ring));
    const h = e.height > 0 ? e.height : null;
    if (hit) { if (!hit.known && h) { hit.h = h; hit.known = true; filled++; } } else { buildings.push({ ring: ringM, h: h ?? 8 + hash(x, z) * 4, mh: 0, rs: 0, rh: 0, c: PALETTE[Math.floor(hash(x, z) * PALETTE.length)], known: !!h, type: 'yes', extra: true }); added++; }
  }
  return { filled, added };
}
/** Heights still unknown: building-type default ±20 %, clamped for huge footprints so warehouses do not become towers. */
export function estimateHeights(buildings) {
  for (const b of buildings) if (!b.known) { const [x, z] = centroid(b.ring); let a = 0; for (let i = 0; i < b.ring.length; i++) { const j = (i + 1) % b.ring.length; a += b.ring[i][0] * b.ring[j][1] - b.ring[j][0] * b.ring[i][1]; } a = Math.abs(a) / 2;
    b.h = Math.max(3, b.h * (0.85 + hash(x, z) * 0.3)); if (a > 2500) b.h = Math.min(b.h, 14); if (a < 40) b.h = Math.min(b.h, 4.5); }
  for (const b of buildings) { delete b.known; delete b.type; delete b.extra; }
}

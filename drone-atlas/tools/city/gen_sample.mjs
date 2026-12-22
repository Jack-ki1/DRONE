// Procedural "OpenStreetMap-like" sample city in the Drone Atlas city format: hills, a river, districts of different
// character, building parts, trees, poles, power lines, pylons. Real cities come from tools/city/build_osm.mjs.
//   node tools/city/gen_sample.mjs [outDir]
import { writeCity, CHUNK } from './chunker.mjs';
const OUT = process.argv[2] ?? 'public/cities/metropolis';
let S = 2026; const rnd = () => { S |= 0; S = (S + 0x6D2B79F5) | 0; let t = Math.imul(S ^ (S >>> 15), 1 | S); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x, y) => { let a = 0.5, f = 1, s = 0; for (let o = 0; o < 4; o++) { s += a * vn(x * f, y * f); a /= 2; f *= 2; } return s / 0.9375; };
const E = 1200, WATER = 2, C = [-300, 0], riverX = (z) => 140 * Math.sin(z / 520) + 110;
const pick = (a) => a[(rnd() * a.length) | 0], hex = (s) => parseInt(s.slice(1), 16);

// ---------- roads ----------
const roads = [];
const clipBox = (a, b) => { const m = E - 20; let t0 = 0, t1 = 1; const dx = b[0] - a[0], dz = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] + m], [dx, m - a[0]], [-dz, a[1] + m], [dz, m - a[1]]]) { if (p === 0) { if (q < 0) return null; } else { const r = q / p; if (p < 0) { if (r > t1) return null; t0 = Math.max(t0, r); } else { if (r < t0) return null; t1 = Math.min(t1, r); } } }
  return t1 - t0 < 1e-3 ? null : [[a[0] + dx * t0, a[1] + dz * t0], [a[0] + dx * t1, a[1] + dz * t1]]; };
const addRoad = (k, w, a, b) => { const c = clipBox(a, b); if (c) roads.push({ k, w, p: c }); };
const rot = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
function grid(center, ang, R, sx, sz, kMajor, kMinor, wMajor, wMinor, every) {
  const n = Math.ceil(R / Math.min(sx, sz));
  for (let j = -n; j <= n; j++) { const z = j * sz; if (Math.abs(z) > R) continue; const hc = Math.sqrt(R * R - z * z), a = rot(-hc, z, ang), b = rot(hc, z, ang); const major = j % every === 0; addRoad(major ? kMajor : kMinor, major ? wMajor : wMinor, [a[0] + center[0], a[1] + center[1]], [b[0] + center[0], b[1] + center[1]]); }
  for (let i = -n; i <= n; i++) { const x = i * sx; if (Math.abs(x) > R) continue; const hc = Math.sqrt(R * R - x * x), a = rot(x, -hc, ang), b = rot(x, hc, ang); const major = i % every === 0; addRoad(major ? kMajor : kMinor, major ? wMajor : wMinor, [a[0] + center[0], a[1] + center[1]], [b[0] + center[0], b[1] + center[1]]); }
}
grid(C, 0, 540, 90, 80, 2, 3, 16, 10, 3);                                     // downtown grid
grid([-700, -700], 0.35, 470, 78, 92, 3, 4, 10, 8, 4);                        // north-west residential
grid([-650, 700], -0.26, 470, 82, 88, 3, 4, 10, 8, 4);                        // south-west mixed / industrial
grid([650, 520], 0.17, 330, 86, 96, 3, 4, 10, 8, 4);                          // east hill suburb
{ const pts = []; for (let a = 0; a <= 360; a += 3) { const t = a * Math.PI / 180; pts.push([C[0] + 820 * Math.cos(t), C[1] + 820 * Math.sin(t)]); }
  for (let i = 0; i < pts.length - 1; i++) addRoad(1, 18, pts[i], pts[i + 1]); }
addRoad(0, 22, [-1000, -1180], [-1000, 1180]);
addRoad(2, 16, [-820, -620], [520, 560]);
roads.forEach((r, i) => (r.id = i));
// spatial hash of road segments
const CELL = 80, rh = new Map(); const ck = (i, j) => `${i},${j}`;
for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) { const [a, b] = [r.p[i], r.p[i + 1]]; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 30) + 1;
  for (let s = 0; s <= n; s++) { const x = a[0] + (b[0] - a[0]) * s / n, z = a[1] + (b[1] - a[1]) * s / n; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const k = ck(Math.floor(x / CELL) + di, Math.floor(z / CELL) + dj); if (!rh.has(k)) rh.set(k, new Set()); rh.get(k).add(r.id + ':' + i); } } }
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
/** distance from point to nearest road edge, optionally ignoring one road (id) and roads with k <= minK-1 */
const edgeDist = (x, z, ex = -1) => { let best = 1e9; const set = rh.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!set) return best;
  for (const key of set) { const [id, i] = key.split(':').map(Number); if (id === ex) continue; const r = roads[id]; best = Math.min(best, segDist(x, z, r.p[i], r.p[i + 1]) - r.w / 2); } return best; };

// ---------- terrain ----------
const base = (x, z) => { let h = 7 + 20 * fbm(x / 420 + 11, z / 420 + 5); h += 55 * sm((x - 420) / 700) * (0.55 + fbm(x / 260, z / 260));
  const dd = Math.hypot(x - C[0], z - C[1]); const t = sm((dd - 650) / 300); return 8 + (h - 8) * t + 2.2 * fbm(x / 70, z / 70) * (1 - t); };
const terrain = (x, z) => { let h = base(x, z); const d = Math.abs(x - riverX(z)), carve = 1 - sm((d - 16) / 56);
  if (carve > 0.01) { const bm = 1 - sm((edgeDist(x, z) - 6) / 10); h = h * (1 - carve) + (WATER - 3.2) * carve; if (bm > 0) h += (6.5 - h) * bm * Math.min(1, carve * 3); } return h; };
const N = 401, STEP = 6, grid2 = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid2[j * N + i] = terrain(-E + i * STEP, -E + j * STEP);
const slope = (x, z) => Math.hypot(terrain(x + 4, z) - terrain(x - 4, z), terrain(x, z + 4) - terrain(x, z - 4)) / 8;
const inRiver = (x, z) => Math.abs(x - riverX(z)) < 44;

// ---------- buildings ----------
const bld = [], BH = new Map(); const bk = (x, z) => `${Math.floor(x / 40)},${Math.floor(z / 40)}`;
const circ = (x, z) => { const out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...(BH.get(`${Math.floor(x / 40) + i},${Math.floor(z / 40) + j}`) ?? [])); return out; };
const addCirc = (x, z, r) => { const k = bk(x, z); if (!BH.has(k)) BH.set(k, []); BH.get(k).push({ x, z, r }); };
const free = (x, z, r) => !circ(x, z).some((c) => Math.hypot(c.x - x, c.z - z) < (c.r + r) * 0.82);
const rect = (cx, cz, ux, uz, hw, hd, L) => { const vx = -uz, vz = ux; const P = L ? [[-1, -1], [1, -1], [1, 0], [0, 0], [0, 1], [-1, 1]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  return P.map(([a, b]) => [cx + ux * a * hw + vx * b * hd, cz + uz * a * hw + vz * b * hd]); };
const DT = ['#8fa3b5', '#9aa7b2', '#b5bcc4', '#7d8b99', '#a8b4be', '#c7cdd2', '#6f7f8f'].map(hex), RS = ['#e8dcc8', '#d9c7a8', '#c98f6b', '#e3e0d8', '#b7a38c', '#cfd6cf', '#d8b79a', '#f0ebe0'].map(hex), IN = ['#a3a7ab', '#8f9499', '#b2b6ba'].map(hex);
const parks = [[-1, 1], [1, -1], [-3, 0], [3, 1], [-2, 3]].map(([i, j]) => ({ x0: C[0] + i * 90 + 8, z0: j * 80 + 8, x1: C[0] + i * 90 + 82, z1: j * 80 + 72 }));
const inPark = (x, z, m = 0) => parks.some((p) => x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m);
// landmarks first so lots avoid them
[[-255, 40, 0], [-435, -120, 1], [-75, 200, 2]].forEach(([x, z, n]) => { const t = [[46, 22, 0], [34, 110 + n * 14, 22], [20, 170 + n * 25, 110 + n * 14], [4, 215 + n * 28, 170 + n * 25]];
  t.forEach(([s, h, mh], i) => bld.push({ ring: rect(x, z, 1, 0, s / 2, s / 2), h, mh: i ? t[i - 1][1] : 0, rs: 0, c: DT[(n + i) % DT.length], lm: 1 })); addCirc(x, z, 40); });
for (const road of roads) { if (road.k < 2) continue;
  for (let s = 0; s < road.p.length - 1; s++) { const a = road.p[s], b = road.p[s + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, vx = -uz, vz = ux;
    for (const row of [0, 1]) for (const side of [-1, 1]) for (let t = 4; t < len - 4;) {
      const dd0 = Math.hypot(a[0] + ux * t - C[0], a[1] + uz * t - C[1]); const zone = dd0 < 420 ? 'dt' : dd0 < 640 ? 'mid' : (a[1] > 560 && a[0] < -300) ? 'ind' : 'res';
      const lw = zone === 'ind' ? 28 + rnd() * 34 : zone === 'dt' ? 20 + rnd() * 18 : zone === 'mid' ? 16 + rnd() * 14 : 11 + rnd() * 8, dp = zone === 'ind' ? 24 + rnd() * 22 : zone === 'dt' ? 22 + rnd() * 14 : zone === 'mid' ? 16 + rnd() * 10 : 10 + rnd() * 8;
      const px = a[0] + ux * (t + lw / 2), pz = a[1] + uz * (t + lw / 2), off = road.w / 2 + 5.5 + (row ? 24 : 0) + dp / 2, cx = px + vx * side * off, cz = pz + vz * side * off; t += lw + 1.2 + rnd() * 2;
      if (row && zone === 'dt') continue;
      if (Math.abs(cx) > E - 30 || Math.abs(cz) > E - 30 || inRiver(cx, cz) || inPark(cx, cz, 4) || terrain(cx, cz) < WATER + 1.2 || slope(cx, cz) > 0.34) continue;
      const rr = Math.hypot(lw, dp) / 2; if (!free(cx, cz, rr)) continue;
      const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([p, q]) => [cx + ux * p * lw / 2 + vx * q * dp / 2, cz + uz * p * lw / 2 + vz * q * dp / 2]);
      if ([[cx, cz], ...corners].some(([x, z]) => edgeDist(x, z, road.id) < 2.5)) continue;
      const L = (zone === 'mid' || zone === 'ind') && rnd() < 0.28;
      if (zone === 'dt' && rnd() < 0.5) { const H = 45 + Math.pow(rnd(), 1.5) * 140, pod = 12 + rnd() * 8, col = pick(DT); bld.push({ ring: rect(cx, cz, ux, uz, lw / 2, dp / 2), h: pod, mh: 0, rs: 0, c: col }); bld.push({ ring: rect(cx, cz, ux, uz, lw * 0.3, dp * 0.3), h: H, mh: pod, rs: 0, c: col }); }
      else if (zone === 'dt') bld.push({ ring: rect(cx, cz, ux, uz, lw / 2, dp / 2, L), h: 24 + rnd() * 60, mh: 0, rs: 0, c: pick(DT) });
      else if (zone === 'mid') bld.push({ ring: rect(cx, cz, ux, uz, lw / 2, dp / 2, L), h: 12 + rnd() * 34, mh: 0, rs: 0, c: rnd() < 0.5 ? pick(RS) : pick(DT) });
      else if (zone === 'ind') bld.push({ ring: rect(cx, cz, ux, uz, lw / 2, dp / 2, L), h: 8 + rnd() * 6, mh: 0, rs: rnd() < 0.3 ? 1 : 0, rh: 2.4, c: pick(IN) });
      else { const pitched = rnd() < 0.78; bld.push({ ring: rect(cx, cz, ux, uz, lw / 2, dp / 2), h: 6.5 + rnd() * 5 + (pitched ? 2.6 : 0), mh: 0, rs: pitched ? (rnd() < 0.55 ? 1 : 2) : 0, rh: 2.6, c: pick(RS) }); }
      addCirc(cx, cz, rr); } } }

// ---------- vegetation, lamps, power ----------
const trees = [], lamps = [], power = [];
const inBld = (x, z) => circ(x, z).some((c) => Math.hypot(c.x - x, c.z - z) < c.r * 0.9 + 1);
for (const r of roads) { if (r.k !== 3 && r.k !== 4) continue; let side = 1; for (let s = 0; s < r.p.length - 1; s++) { const a = r.p[s], b = r.p[s + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
  for (let t = 8; t < len - 6; t += 17 + rnd() * 5) { side = -side; const x = a[0] + ux * t - uz * side * (r.w / 2 + 2.4), z = a[1] + uz * t + ux * side * (r.w / 2 + 2.4);
    if (Math.abs(x) < E - 10 && Math.abs(z) < E - 10 && !inBld(x, z) && !inRiver(x, z) && terrain(x, z) > WATER + 1) trees.push([x, z]); } } }
for (const p of parks) for (let x = p.x0; x < p.x1; x += 11) for (let z = p.z0; z < p.z1; z += 11) if (rnd() < 0.6) trees.push([x + rnd() * 6 - 3, z + rnd() * 6 - 3]);
const woods = { x0: 480, x1: E - 20, z0: -900, z1: 80 };
for (let x = woods.x0; x < woods.x1; x += 13) for (let z = woods.z0; z < woods.z1; z += 13) { const px = x + rnd() * 9, pz = z + rnd() * 9; if (fbm(px / 90, pz / 90) > 0.42 && slope(px, pz) < 0.7) trees.push([px, pz]); }
for (const r of roads) { if (r.k > 2) continue; for (let s = 0; s < r.p.length - 1; s++) { const a = r.p[s], b = r.p[s + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
  for (let t = 10; t < len; t += 40) lamps.push([a[0] + ux * t - uz * (r.w / 2 + 1), a[1] + uz * t + ux * (r.w / 2 + 1)]); } }
roads.filter((r) => r.k === 4 && rnd() < 0.4).forEach((r) => { const a = r.p[0], b = r.p[1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, o = r.w / 2 + 1.8, pts = [];
  for (let t = 6; t < len - 4; t += 38) { const x = a[0] + ux * t - uz * o, z = a[1] + uz * t + ux * o; if (!inBld(x, z) && !inRiver(x, z)) pts.push([x, z]); } if (pts.length > 1) power.push({ k: 0, p: pts }); });
{ const A = [-1150, -700], B = [1100, 650], len = Math.hypot(B[0] - A[0], B[1] - A[1]), pts = []; for (let t = 0; t <= len; t += 150) pts.push([A[0] + (B[0] - A[0]) * t / len, A[1] + (B[1] - A[1]) * t / len]); power.push({ k: 1, p: pts }); }

// ---------- water & ground ----------
const rp = []; for (let z = -E; z <= E; z += 40) rp.push([riverX(z), z]);
const water = [{ y: WATER, ring: [...rp.map(([x, z]) => [x - 37, z]), ...rp.slice().reverse().map(([x, z]) => [x + 37, z])] }];
const disk = (cx, cz, r, n = 28) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 6.2832), cz + r * Math.sin(i / n * 6.2832)]);
const green = [...parks.map((p) => ({ k: 0, ring: [[p.x0, p.z0], [p.x1, p.z0], [p.x1, p.z1], [p.x0, p.z1]] })), { k: 1, ring: [[woods.x0, woods.z0], [woods.x1, woods.z0], [woods.x1, woods.z1], [woods.x0, woods.z1]] },
  { k: 3, ring: [[420, -1190], [1190, -1190], [1190, 1190], [420, 1190]] },
  { k: 2, ring: disk(C[0], C[1], 600) }, { k: 2, ring: disk(-700, -700, 520) }, { k: 2, ring: disk(-650, 700, 520) }, { k: 2, ring: disk(650, 520, 380) }];
const res = writeCity(OUT, { name: 'metropolis', title: 'Metropolis (generated sample)', bounds: [-E, -E, E, E], spawn: { x: -300, z: 0, yaw: 0 }, defaultGround: 'grass', origin: null,
  attribution: ['Procedurally generated sample city (no real-world data). Use tools/city/build_osm.mjs for real cities.'] },
  { n: N, step: STEP, minx: -E, minz: -E, data: grid2 }, { buildings: bld, roads, water, green, trees, power, lamps });
console.log('sample city written to', OUT, res, '— buildings', bld.length, 'trees', trees.length, 'power lines', power.length, 'lamps', lamps.length);

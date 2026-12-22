// Pure geometry + collision helpers for the city engine. No DOM, so they run (and are tested) in Node.
import * as THREE from 'three';

export const CHUNK = 240;
export const ROOF_FLAT = 0, ROOF_GABLED = 1, ROOF_HIPPED = 2, ROOF_PYRAMID = 3;

/* ---------- 2D helpers (flat rings are [x0,z0,x1,z1,...]) ---------- */
export const area = (p) => { let a = 0; const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; } return a / 2; };
export function ringPts(p) {
  const pts = []; for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
  const f = pts[0], l = pts[pts.length - 1]; if (pts.length > 3 && f[0] === l[0] && f[1] === l[1]) pts.pop();
  return area(p) < 0 ? pts.reverse() : pts;
}
export function pointInRing(x, z, p) {
  let inside = false; const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[2 * i], zi = p[2 * i + 1], xj = p[2 * j], zj = p[2 * j + 1]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside; }
  return inside;
}
/** minimum-area oriented bounding box; u is the long axis */
export function obb(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, vx = -uz, vz = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of pts) { const u = x * ux + z * uz, v = x * vx + z * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const ar = (u1 - u0) * (v1 - v0); if (!best || ar < best.ar) best = { ar, ux, uz, vx, vz, u0, u1, v0, v1 };
  }
  let { ux, uz, vx, vz } = best, hw = (best.u1 - best.u0) / 2, hd = (best.v1 - best.v0) / 2, cu = (best.u0 + best.u1) / 2, cv = (best.v0 + best.v1) / 2;
  if (hd > hw) { [ux, uz, vx, vz] = [vx, vz, -ux, -uz]; [hw, hd] = [hd, hw]; [cu, cv] = [cv, -cu]; }
  const cx = ux * cu + vx * cv, cz = uz * cu + vz * cv;
  return { cx, cz, ux, uz, vx, vz, hw, hd, ar: best.ar, corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + ux * a * hw + vx * b * hd, cz + uz * a * hw + vz * b * hd]) };
}

/* ---------- triangle soup with flat normals and vertex colours ---------- */
export class Soup {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = null; }
  tri(a, b, c, col, ref) {
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (ref) { const fx = (a[0] + b[0] + c[0]) / 3 - ref[0], fy = (a[1] + b[1] + c[1]) / 3 - ref[1], fz = (a[2] + b[2] + c[2]) / 3 - ref[2]; if (nx * fx + ny * fy + nz * fz < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; } }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.pos.push(...a, ...b, ...c); this.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); this.col.push(...col, ...col, ...col);
  }
  get count() { return this.pos.length / 9; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere(); return g;
  }
}
const _c = new THREE.Color();
export const lin = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const hash1 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ROOFS = ['#8f4a37', '#6a4638', '#454a52', '#7b5a44', '#5a5f66'];

/** Shared by the mesh builder and the collider so both agree on where a building sits. */
export function buildingBase(pts, hAt) {
  let hi = -1e9; const ty = pts.map(([x, z]) => { const y = hAt(x, z); hi = Math.max(hi, y); return y; }); return { ty, floor: hi };
}
export function roofPlan(b, pts) {
  if (!b.rs || !(b.rh > 0) || pts.length < 4 || pts.length > 8) return null;
  const o = obb(pts); const fit = Math.abs(area(pts.flat())) / (4 * o.hw * o.hd); return fit > 0.8 ? o : null;
}

/** Add one building (walls + roof) to a Soup. lod 2 = full detail, lod 1 = simplified silhouette. */
export function addBuilding(m, b, hAt, lod = 2) {
  let pts = ringPts(b.p); if (pts.length < 3) return false;
  if (lod === 1 && pts.length > 6) pts = obb(pts).corners;
  const { ty, floor } = buildingBase(pts, hAt), mh = b.mh || 0;
  const plan = lod >= 2 ? roofPlan(b, pts) : null, top = floor + b.h - (plan ? b.rh : 0);
  const k = 0.93 + hash1(b.p[0] + b.p[1]) * 0.12, wall = shade(lin(b.c), k), flatRoof = shade(lin(b.c), 0.62), pitchRoof = lin(ROOFS[Math.floor(hash1(b.p[0] * 3 + b.p[1]) * ROOFS.length)]);
  const n = pts.length; let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x; cz += z; } cx /= n; cz /= n; const ref = [cx, floor + mh, cz];
  for (let i = 0; i < n; i++) {
    const a = pts[i], c = pts[(i + 1) % n], yb0 = mh ? floor + mh : ty[i] - 0.4, yb1 = mh ? floor + mh : ty[(i + 1) % n] - 0.4;
    m.tri([a[0], yb0, a[1]], [c[0], top, c[1]], [c[0], yb1, c[1]], wall);
    m.tri([a[0], yb0, a[1]], [a[0], top, a[1]], [c[0], top, c[1]], wall);
  }
  if (!plan) { // flat roof
    const tr = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const [i, j, k2] of tr) m.tri([pts[i][0], top, pts[i][1]], [pts[j][0], top, pts[j][1]], [pts[k2][0], top, pts[k2][1]], flatRoof, [cx, top - 5, cz]);
    return true;
  }
  const o = plan, L = o.hw, W = o.hd, y1 = top + b.rh, e = o.corners.map(([x, z]) => [x, top, z]);
  const ex = (s, t) => [o.cx + o.ux * s + o.vx * t, top, o.cz + o.uz * s + o.vz * t];
  const hip = b.rs === ROOF_HIPPED || b.rs === ROOF_PYRAMID, inset = b.rs === ROOF_PYRAMID || L - W < 1 ? L : W, r0 = hip ? [o.cx - o.ux * (L - inset), y1, o.cz - o.uz * (L - inset)] : [o.cx - o.ux * L, y1, o.cz - o.uz * L], r1 = hip ? [o.cx + o.ux * (L - inset), y1, o.cz + o.uz * (L - inset)] : [o.cx + o.ux * L, y1, o.cz + o.uz * L];
  const e00 = ex(-L, -W), e10 = ex(L, -W), e11 = ex(L, W), e01 = ex(-L, W), rf = [cx, top - 5, cz];
  m.tri(e00, e10, r1, pitchRoof, rf); m.tri(e00, r1, r0, pitchRoof, rf);
  m.tri(e11, e01, r0, pitchRoof, rf); m.tri(e11, r0, r1, pitchRoof, rf);
  m.tri(e01, e00, r0, hip ? pitchRoof : wall, rf); m.tri(e10, e11, r1, hip ? pitchRoof : wall, rf);
  return true;
}

/* ---------- ribbons (roads, waterways) ---------- */
export function densify(pts, maxStep) {
  const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxStep)); for (let s = 1; s <= n; s++) out.push([a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]); } return out;
}
/** Flat ribbon along a polyline, draped on terrain. Returns typed arrays {pos, nor, uv, idx}. */
export function ribbon(flatPts, width, hAt, yOff, vScale = 8, minY = -1e9) {
  const raw = []; for (let i = 0; i < flatPts.length; i += 2) raw.push([flatPts[i], flatPts[i + 1]]);
  if (raw.length < 2) return null; const pts = densify(raw, 10), n = pts.length, hw = width / 2, pos = [], nor = [], uv = [], idx = []; let d = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    if (i) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const [x, z] = pts[i], y = Math.max(hAt(x, z), minY) + yOff, nx = -tz, nz = tx;
    pos.push(x + nx * hw, y, z + nz * hw, x - nx * hw, y, z - nz * hw); nor.push(0, 1, 0, 0, 1, 0); uv.push(0, d / vScale, 1, d / vScale);
  }
  for (let i = 0; i < n - 1; i++) { const L0 = 2 * i, R0 = L0 + 1, L1 = L0 + 2, R1 = L0 + 3; idx.push(R0, L0, R1, L0, L1, R1); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}
export function polyTriangles(flatRing, y) {
  const pts = ringPts(flatRing), tr = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []), pos = [], nor = [];
  for (const t of tr) { const [a, b, c] = t.map((i) => pts[i]); const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);   // y-component of the normal for points (x, z)
    const q = up > 0 ? [a, c, b] : [a, b, c]; for (const p of q) { pos.push(p[0], y, p[1]); nor.push(0, 1, 0); } }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor) };
}

/* ---------- terrain ---------- */
export function makeHeight(t) {
  const { n, step, minx, minz, data } = t;
  return (x, z) => {
    let fx = (x - minx) / step, fz = (z - minz) / step; fx = Math.min(n - 1.0001, Math.max(0, fx)); fz = Math.min(n - 1.0001, Math.max(0, fz));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, a = data[j * n + i], b = data[j * n + i + 1], c = data[(j + 1) * n + i], d = data[(j + 1) * n + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  };
}
/** Terrain patch for one chunk. `skip` = decimation factor of the source grid (1 = full resolution). */
export function terrainGeometry(cx, cz, gridStep, hAt, skip, colorAt) {
  const per = Math.round(CHUNK / (gridStep * skip)), st = gridStep * skip, x0 = cx * CHUNK, z0 = cz * CHUNK, V = per + 1, pos = [], nor = [], col = [], uv = [], idx = [];
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = x0 + i * st, z = z0 + j * st, y = hAt(x, z), dx = hAt(x + st, z) - hAt(x - st, z), dz = hAt(x, z + st) - hAt(x, z - st), l = Math.hypot(dx, 2 * st, dz);
    const nx = -dx / l, ny = (2 * st) / l, nz = -dz / l; pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(x / 14, z / 14); col.push(...colorAt(x, z, y, 1 - ny));
  }
  for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; idx.push(a, c, b, b, c, d); }
  // skirts hide cracks between chunks that use different resolutions
  const ring = []; for (let i = 0; i < V; i++) ring.push(i); for (let j = 1; j < V; j++) ring.push(j * V + V - 1); for (let i = V - 2; i >= 0; i--) ring.push((V - 1) * V + i); for (let j = V - 2; j >= 1; j--) ring.push(j * V);
  const base = pos.length / 3;
  for (const vi of ring) { pos.push(pos[vi * 3], pos[vi * 3 + 1] - 6, pos[vi * 3 + 2]); nor.push(nor[vi * 3], nor[vi * 3 + 1], nor[vi * 3 + 2]); uv.push(uv[vi * 2], uv[vi * 2 + 1]); col.push(col[vi * 3], col[vi * 3 + 1], col[vi * 3 + 2]); }
  for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length], a2 = base + k, b2 = base + ((k + 1) % ring.length); idx.push(a, a2, b, b, a2, b2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}

/* ---------- power lines ---------- */
export const POLE_H = [10.5, 28];
/** Cable segments [x0,y0,z0,x1,y1,z1,...] for a chain of poles/pylons, with sag. */
export function powerSegments(flatPts, kind, hAt) {
  const P = []; for (let i = 0; i < flatPts.length; i += 2) P.push([flatPts[i], flatPts[i + 1]]);
  const H = POLE_H[kind] ?? 10.5, lat = kind === 1 ? [-6.5, 0, 6.5] : [-0.9, 0.9], drop = kind === 1 ? 4 : 0.4, out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1) continue; const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, ya = hAt(a[0], a[1]) + H - drop, yb = hAt(b[0], b[1]) + H - drop, sag = len * (kind === 1 ? 0.022 : 0.014), N = 8;
    for (const o of lat) for (let s = 0; s < N; s++) { const t0 = s / N, t1 = (s + 1) / N, f = (t) => ya + (yb - ya) * t - sag * 4 * t * (1 - t);
      out.push(a[0] + (b[0] - a[0]) * t0 - dz * o, f(t0), a[1] + (b[1] - a[1]) * t0 + dx * o, a[0] + (b[0] - a[0]) * t1 - dz * o, f(t1), a[1] + (b[1] - a[1]) * t1 + dx * o); }
  }
  return new Float32Array(out);
}

/* ---------- collision ---------- */
/** Build a collider for one chunk's data. Independent of meshes, so collisions work before geometry exists. */
export function makeCollider(data, hAt) {
  const bld = [];
  for (const b of data.b ?? []) {
    const pts = ringPts(b.p), { floor } = buildingBase(pts, hAt), flat = new Float32Array(pts.flat()); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    bld.push({ x0, x1, z0, z1, p: flat, top: floor + b.h, bot: b.mh ? floor + b.mh : -1e9 });
  }
  const poles = []; const segs = [];
  for (const l of data.pl ?? []) { const H = POLE_H[l.k] ?? 10.5; for (let i = 0; i < l.p.length; i += 2) poles.push(l.p[i], l.p[i + 1], H, l.k === 1 ? 1.6 : 0.35); const s = powerSegments(l.p, l.k, hAt); for (const v of s) segs.push(v); }
  return { bld, trees: Float32Array.from(data.t ?? []), poles: Float32Array.from(poles), segs: Float32Array.from(segs) };
}
const segDist3 = (px, py, pz, s, i) => {
  const ax = s[i], ay = s[i + 1], az = s[i + 2], dx = s[i + 3] - ax, dy = s[i + 4] - ay, dz = s[i + 5] - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t, pz - az - dz * t);
};
/** returns a reason string if a sphere (x,y,z,r) touches something in this collider, else null */
export function hitCollider(c, x, y, z, r, hAt) {
  for (const b of c.bld) {
    if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r || y > b.top + r || y < b.bot - r) continue;
    if (pointInRing(x, z, b.p)) return 'Hit a building';
    const n = b.p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = b.p[2 * i], az = b.p[2 * i + 1], dx = b.p[2 * j] - ax, dz = b.p[2 * j + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return 'Hit a building'; }
  }
  const t = c.trees; for (let i = 0; i < t.length; i += 2) { const dx = x - t[i]; if (dx > 3.5 + r || dx < -3.5 - r) continue; const g = hAt(t[i], t[i + 1]); if (Math.hypot(dx, z - t[i + 1]) < 2.6 + r && y > g + 1.5 - r && y < g + 11 + r) return 'Hit a tree'; }
  const p = c.poles; for (let i = 0; i < p.length; i += 4) { const g = hAt(p[i], p[i + 1]); if (Math.hypot(x - p[i], z - p[i + 1]) < p[i + 3] + r && y < g + p[i + 2] + r) return 'Hit a pole'; }
  const s = c.segs; for (let i = 0; i < s.length; i += 6) if (segDist3(x, y, z, s, i) < r + 0.08) return 'Hit a power line';
  return null;
}

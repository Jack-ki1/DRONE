import * as THREE from 'three';
import { Soup, addBuilding, ribbon, polyTriangles, terrainGeometry, powerSegments, makeCollider, pointInRing, buildingBase, ringPts, obb, roofPlan, lin, CHUNK, POLE_H } from './geo.js';

const GROUND = { grass: '#6a8b4f', meadow: '#86a05a', urban: '#7f8489', park: '#5f9a48', wood: '#3f6c3b', rock: '#8b857a', sand: '#b9ab85' };
const PRIO = { 3: 1, 2: 2, 0: 3, 1: 4 }, KIND = { 3: 'meadow', 2: 'urban', 0: 'park', 1: 'wood' };
const GREENS = ['#4f8a3a', '#3f7a35', '#5f9441', '#6a8f3a', '#477f3c', '#a8902f'];
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const GC = Object.fromEntries(Object.entries(GROUND).map(([k, v]) => [k, lin(v)]));
const unit = { canopy: null, trunk: null, pole: null, arm: null, pylon: null, lampPole: null, lampHead: null };
const geo = () => {
  if (unit.canopy) return unit;
  unit.canopy = new THREE.IcosahedronGeometry(1, 1).scale(2.6, 3.2, 2.6).translate(0, 6.2, 0);
  unit.trunk = new THREE.CylinderGeometry(0.22, 0.32, 4.4, 6).translate(0, 2.2, 0);
  unit.pole = new THREE.CylinderGeometry(0.14, 0.2, POLE_H[0], 6).translate(0, POLE_H[0] / 2, 0); unit.arm = new THREE.BoxGeometry(2.2, 0.15, 0.15).translate(0, POLE_H[0] - 0.7, 0);
  unit.pylon = new THREE.CylinderGeometry(0.35, 1.1, POLE_H[1], 4).rotateY(Math.PI / 4).translate(0, POLE_H[1] / 2, 0); unit.pylonArm = new THREE.BoxGeometry(14, 0.5, 0.5).translate(0, POLE_H[1] - 4, 0);
  unit.lampPole = new THREE.CylinderGeometry(0.08, 0.12, 8, 6).translate(0, 4, 0); unit.lampHead = new THREE.BoxGeometry(1.2, 0.18, 0.4).translate(0.5, 8, 0);
  return unit;
};
function merge(list) {                         // merge ribbon buffers into one indexed geometry
  list = list.filter(Boolean); if (!list.length) return null; let nv = 0, ni = 0; for (const r of list) { nv += r.pos.length / 3; ni += r.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni); let vo = 0, io = 0;
  for (const r of list) { pos.set(r.pos, vo * 3); nor.set(r.nor, vo * 3); uv.set(r.uv, vo * 2); for (let i = 0; i < r.idx.length; i++) idx[io + i] = r.idx[i] + vo; vo += r.pos.length / 3; io += r.idx.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
function box(m, cx, y, cz, sx, sy, sz, col) {
  const [x0, x1, z0, z1, y1] = [cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2, y + sy], c = [cx, y + sy / 2, cz];
  const q = (a, b, d, e) => { m.tri(a, b, d, col, c); m.tri(a, d, e, col, c); };
  q([x0, y, z0], [x1, y, z0], [x1, y1, z0], [x0, y1, z0]); q([x1, y, z0], [x1, y, z1], [x1, y1, z1], [x1, y1, z0]); q([x1, y, z1], [x0, y, z1], [x0, y1, z1], [x1, y1, z1]); q([x0, y, z1], [x0, y, z0], [x0, y1, z0], [x0, y1, z1]); q([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]);
}

export class Chunk {
  constructor(world, cx, cz, data) {
    this.world = world; this.cx = cx; this.cz = cz; this.data = data; this.level = 0; this.group = new THREE.Group(); this.parts = new Map();
    this.collider = makeCollider(data, world.hAt); this.x0 = cx * CHUNK; this.z0 = cz * CHUNK;
  }
  /** parts still to build for this LOD level: [[key, builder], ...] */
  todo(level) {
    const skip = level >= 3 ? 1 : level === 2 ? 2 : 4, need = [[`t${skip}`, () => this.terrain(skip)], ['road', () => this.roads()], ['water', () => this.water()]];
    if (level >= 2) need.push(['b2', () => this.buildings(2)], ['veg', () => this.trees()], ['pow', () => this.power()]); else need.push(['b1', () => this.buildings(1)]);
    if (level >= 3) need.push(['props', () => this.props()]);
    return need.filter(([k]) => !this.parts.has(k));
  }
  setLevel(level) {
    this.level = level; this.group.visible = level > 0; const skip = level >= 3 ? 1 : level === 2 ? 2 : 4;
    for (const [k, o] of this.parts) o.visible = k.startsWith('t') ? k === `t${skip}` : k === 'b1' ? level === 1 : k === 'props' ? level >= 3 : ['b2', 'veg', 'pow'].includes(k) ? level >= 2 : true;
  }
  add(key, obj) { obj.visible = false; this.parts.set(key, obj); this.group.add(obj); }
  terrain(skip) {
    const polys = (this.data.g ?? []).map((q) => ({ p: q.p, pr: PRIO[q.k], kind: KIND[q.k] })), def = this.world.meta.defaultGround ?? 'grass', waterY = this.world.meta.waterY;
    const colorAt = (x, z, y, slope) => {
      let pr = 0, kind = def; for (const q of polys) if (q.pr > pr && pointInRing(x, z, q.p)) { pr = q.pr; kind = q.kind; }
      let c = GC[kind]; const n = 0.92 + 0.16 * hash(x * 0.31, z * 0.17);
      const r = sstep(0.42, 0.7, slope); if (r > 0) c = [c[0] + (GC.rock[0] - c[0]) * r, c[1] + (GC.rock[1] - c[1]) * r, c[2] + (GC.rock[2] - c[2]) * r];
      if (waterY != null && y < waterY + 1.1) { const s = sstep(waterY + 1.1, waterY - 0.2, y); c = [c[0] + (GC.sand[0] - c[0]) * s, c[1] + (GC.sand[1] - c[1]) * s, c[2] + (GC.sand[2] - c[2]) * s]; }
      return [c[0] * n, c[1] * n, c[2] * n];
    };
    const m = new THREE.Mesh(terrainGeometry(this.cx, this.cz, this.world.terrain.step, this.world.hAt, skip, colorAt), this.world.mats.terrain); m.receiveShadow = true; this.add(`t${skip}`, m);
  }
  roads() {
    const L = { main: [], plain: [], walk: [], path: [] }, h = this.world.hAt;
    for (const r of this.data.r ?? []) {
      const y = 0.1 + (6 - Math.min(r.k, 5)) * 0.012;
      if (r.k <= 3) L.main.push(ribbon(r.p, r.w, h, y)); else if (r.k === 4) L.plain.push(ribbon(r.p, r.w, h, y)); else L.path.push(ribbon(r.p, r.w, h, y));
      if (r.k >= 2 && r.k <= 4) L.walk.push(ribbon(r.p, r.w + (r.k <= 3 ? 7 : 5), h, 0.05));
    }
    const g = new THREE.Group();
    for (const [k, mat] of [['walk', 'walk'], ['main', 'roadMarked'], ['plain', 'roadPlain'], ['path', 'path']]) { const geom = merge(L[k]); if (geom) { const m = new THREE.Mesh(geom, this.world.mats[mat]); m.receiveShadow = true; g.add(m); } }
    this.add('road', g);
  }
  water() {
    const g = new THREE.Group(), mat = this.world.mats.water;
    for (const w of this.data.w ?? []) { const t = polyTriangles(w.p, w.y); const geom = new THREE.BufferGeometry(); geom.setAttribute('position', new THREE.BufferAttribute(t.pos, 3)); geom.setAttribute('normal', new THREE.BufferAttribute(t.nor, 3)); g.add(new THREE.Mesh(geom, mat)); }
    const rb = merge((this.data.ww ?? []).map((w) => ribbon(w.p, w.w, () => 0, w.y, 20))); if (rb) g.add(new THREE.Mesh(rb, mat));
    this.add('water', g);
  }
  buildings(lod) {
    const s = new Soup(); for (const b of this.data.b ?? []) addBuilding(s, b, this.world.hAt, lod);
    const m = new THREE.Mesh(s.geometry(), lod === 2 ? this.world.mats.walls : this.world.mats.low); m.castShadow = lod === 2; m.receiveShadow = true; this.add(lod === 2 ? 'b2' : 'b1', m);
  }
  props() {                                    // level-3 detail: roof equipment and antennas
    const s = new Soup(), h = this.world.hAt, gray = lin('#8d9298'), dark = lin('#5f6469'), red = lin('#c0392b');
    for (const b of this.data.b ?? []) {
      const pts = ringPts(b.p); if (b.h < 8 || pts.length < 3 || roofPlan(b, pts)) continue;
      const { floor } = buildingBase(pts, h), top = floor + b.h, o = obb(pts), seed = b.p[0] * 7 + b.p[1]; const n = 1 + Math.floor(hash(seed) * (o.hw * o.hd > 200 ? 4 : 2));
      for (let i = 0; i < n; i++) { const u = (hash(seed, i + 1) * 2 - 1) * o.hw * 0.55, v = (hash(seed, i + 9) * 2 - 1) * o.hd * 0.55, x = o.cx + o.ux * u + o.vx * v, z = o.cz + o.uz * u + o.vz * v;
        if (pointInRing(x, z, b.p)) box(s, x, top, z, 2 + hash(seed, i) * 2.5, 1 + hash(seed, i + 3) * 1.2, 2 + hash(seed, i + 5) * 2.5, i % 2 ? gray : dark); }
      if (b.h > 55 || b.lm) { box(s, o.cx, top, o.cz, 0.5, 8 + hash(seed) * 14, 0.5, dark); box(s, o.cx, top + 8 + hash(seed) * 14, o.cz, 0.8, 0.8, 0.8, red); }
    }
    if (!s.count) { this.add('props', new THREE.Group()); return; }
    const m = new THREE.Mesh(s.geometry(), this.world.mats.low); m.castShadow = true; this.add('props', m);
  }
  trees() {
    const t = this.data.t; const g = new THREE.Group(); if (!t || !t.length) { this.add('veg', g); return; }
    const u = geo(), keep = []; for (let i = 0; i < t.length; i += 2) if (hash(t[i], t[i + 1]) < this.world.q.trees) keep.push(i);
    const can = new THREE.InstancedMesh(u.canopy, this.world.mats.canopy, keep.length), trk = new THREE.InstancedMesh(u.trunk, this.world.mats.trunk, keep.length), m4 = new THREE.Matrix4(), col = new THREE.Color();
    keep.forEach((i, k) => { const x = t[i], z = t[i + 1], s = 0.8 + hash(x, z) * 0.6; m4.makeScale(s, s * (0.9 + hash(z, x) * 0.3), s).setPosition(x, this.world.hAt(x, z) - 0.15, z); can.setMatrixAt(k, m4); trk.setMatrixAt(k, m4); col.set(GREENS[Math.floor(hash(x * 3, z) * GREENS.length)]); can.setColorAt(k, col); });
    can.castShadow = false; g.add(can, trk); this.add('veg', g);
  }
  power() {
    const g = new THREE.Group(), u = geo(), h = this.world.hAt, poles = [[], []], lamps = this.data.lp ?? [], segs = [];
    for (const l of this.data.pl ?? []) { for (let i = 0; i < l.p.length; i += 2) poles[l.k === 1 ? 1 : 0].push(l.p[i], l.p[i + 1]); for (const v of powerSegments(l.p, l.k, h)) segs.push(v); }
    const inst = (geom, mat, flat, yaw = 0) => { if (!flat.length) return; const mesh = new THREE.InstancedMesh(geom, mat, flat.length / 2), m4 = new THREE.Matrix4(); for (let i = 0; i < flat.length; i += 2) mesh.setMatrixAt(i / 2, m4.makeRotationY(yaw).setPosition(flat[i], h(flat[i], flat[i + 1]), flat[i + 1])); g.add(mesh); };
    inst(u.pole, this.world.mats.trunk, poles[0]); inst(u.arm, this.world.mats.trunk, poles[0]); inst(u.pylon, this.world.mats.metal, poles[1]); inst(u.pylonArm, this.world.mats.metal, poles[1]); inst(u.lampPole, this.world.mats.metal, lamps); inst(u.lampHead, this.world.mats.metal, lamps);
    if (segs.length) { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(segs), 3)); g.add(new THREE.LineSegments(lg, this.world.mats.cable)); }
    this.add('pow', g);
  }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose?.(); if (o.isInstancedMesh) o.dispose(); }); this.group.removeFromParent(); }
}

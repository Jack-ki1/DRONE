import * as THREE from 'three';
import { url } from '../assets.js';
import { Chunk } from './chunk.js';
import { makeHeight, hitCollider, CHUNK } from './geo.js';
import { makeMaterials, skyTexture } from './materials.js';

/** distance rings (m) for the three levels of detail, shadows and tree density */
export const QUALITY = {
  low: { L3: 70, L2: 260, L1: 750, shadows: false, trees: 0.45, pr: 1 },
  medium: { L3: 120, L2: 430, L1: 1150, shadows: true, trees: 0.8, pr: 1.5 },
  high: { L3: 180, L2: 620, L1: 1700, shadows: true, trees: 1, pr: 2 },
};

export class World {
  constructor(renderer) {
    this.renderer = renderer; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(62, 1, 0.05, 5000);
    const sky = skyTexture(); this.scene.background = sky; this.scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(sky).texture;
    this.fog = new THREE.Fog(0xcfe0ee, 300, 1800); this.scene.fog = this.fog;
    this.scene.add(new THREE.HemisphereLight(0xe6f1ff, 0x6a707a, 0.9));
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.6); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.4;
    Object.assign(this.sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 10, far: 1000 });
    this.scene.add(this.sun, this.sun.target);
    this.mats = makeMaterials(); this.root = new THREE.Group(); this.scene.add(this.root);
    this.chunks = new Map(); this.pending = new Map(); this.empty = new Set(); this.queue = []; this.landmarks = [];
    this.setQuality('medium');
  }
  setQuality(name) {
    this.qName = name; this.q = QUALITY[name]; this.renderer?.setPixelRatio(Math.min(devicePixelRatio, this.q.pr));
    this.sun.castShadow = this.q.shadows; this.renderer && (this.renderer.shadowMap.enabled = this.q.shadows);
    this.sun.shadow.mapSize.set(this.q.shadows ? (name === 'high' ? 2048 : 1024) : 1, this.q.shadows ? (name === 'high' ? 2048 : 1024) : 1); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    this.fog.far = this.q.L1 * 1.05; this.fog.near = this.q.L1 * 0.18;
    for (const c of this.chunks.values()) { for (const k of [...c.parts.keys()]) if (k === 'veg') { c.parts.get(k).removeFromParent(); c.parts.delete(k); } }   // tree density changed
  }
  async load(name) {
    this.clear(); this.name = name; this.base = `cities/${name}/`;
    this.meta = await (await fetch(url(this.base + 'meta.json'))).json();
    const t = this.meta.terrain, buf = await (await fetch(url(this.base + t.file))).arrayBuffer();
    this.terrain = { ...t, data: new Float32Array(buf) }; this.hAt = makeHeight(this.terrain);
    this.avail = new Set(this.meta.chunks.map(([x, z]) => `${x}_${z}`)); this.bounds = this.meta.bounds;
    return this.meta;
  }
  clear() { for (const c of this.chunks.values()) c.dispose(); this.chunks.clear(); this.pending.clear(); this.empty.clear(); this.queue.length = 0; }
  groundAt(x, z) { return this.hAt(x, z); }
  spawn() { const s = this.meta.spawn ?? { x: 0, z: 0, yaw: 0 }; return { ...s, y: this.hAt(s.x, s.z) }; }
  follow(p) { this.sun.target.position.copy(p); this.sun.position.set(p.x + 220, p.y + 380, p.z + 130); }

  /** sphere test: terrain first, then buildings / trees / poles / power lines in the 3x3 chunks around the point */
  hit(x, y, z, r, verticalRadius = r) {
    if (y - verticalRadius < this.hAt(x, z) - 0.05) return 'Hit the ground';
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.chunks.get(`${cx + i}_${cz + j}`); if (c) { const why = hitCollider(c.collider, x, y, z, r, this.hAt); if (why) return why; } }
    return null;
  }
  /** building footprints and roads near a point, for the minimap */
  mapData(x, z, range) {
    const b = [], r = [];
    for (const c of this.chunks.values()) {
      if (Math.abs(c.x0 + CHUNK / 2 - x) > range + CHUNK || Math.abs(c.z0 + CHUNK / 2 - z) > range + CHUNK) continue;
      for (const o of c.collider.bld) if (o.top < 400 && Math.abs(o.x0 - x) < range && Math.abs(o.z0 - z) < range) b.push(o); for (const rd of c.data.r ?? []) r.push(rd);
    }
    return { b, r };
  }

  async fetchChunk(key) {
    if (this.pending.has(key) || this.empty.has(key) || this.chunks.has(key)) return;
    if (!this.avail.has(key)) { this.empty.add(key); return; }
    const p = fetch(url(`${this.base}chunks/${key}.json`)).then((r) => (r.ok ? r.json() : null)).then((d) => {
      this.pending.delete(key); if (!d || this.name === undefined) return; const [cx, cz] = key.split('_').map(Number);
      const c = new Chunk(this, cx, cz, d); this.chunks.set(key, c); this.root.add(c.group); c.group.visible = false;
    }).catch(() => this.pending.delete(key));
    this.pending.set(key, p);
  }
  levelFor(c, camX, camZ, cur) {
    const dx = Math.max(c.x0 - camX, 0, camX - (c.x0 + CHUNK)), dz = Math.max(c.z0 - camZ, 0, camZ - (c.z0 + CHUNK)), d = Math.hypot(dx, dz), h = cur ? 30 : 0, q = this.q;
    return d < q.L3 + (cur >= 3 ? h : 0) ? 3 : d < q.L2 + (cur >= 2 ? h : 0) ? 2 : d < q.L1 + (cur >= 1 ? h : 0) ? 1 : 0;
  }
  /** call every frame with the camera position; streams chunks in/out and builds meshes within a time budget */
  update(cam, budgetMs = 5) {
    const x = cam.x, z = cam.z, R = Math.ceil((this.q.L1 + 60) / CHUNK), ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
    let inflight = this.pending.size;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { if (inflight > 8) break; const k = `${ccx + i}_${ccz + j}`; if (!this.chunks.has(k) && !this.pending.has(k) && !this.empty.has(k)) { this.fetchChunk(k); inflight++; } }
    for (const [k, c] of this.chunks) {
      const lvl = this.levelFor(c, x, z, c.level);
      if (lvl === 0 && Math.hypot(c.x0 + CHUNK / 2 - x, c.z0 + CHUNK / 2 - z) > this.q.L1 + CHUNK * 2) { c.dispose(); this.chunks.delete(k); continue; }
      if (lvl === 0) { c.want = 0; if (c.level) c.setLevel(0); continue; }
      if (lvl !== c.want) { c.want = lvl; if (lvl > 0) for (const t of c.todo(lvl)) this.queue.push({ c, t, lvl }); }
      if (lvl !== c.level && c.todo(lvl).length === 0) c.setLevel(lvl);
    }
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const { c, t, lvl } = this.queue.shift(); if (!this.chunks.has(`${c.cx}_${c.cz}`) || c.parts.has(t[0])) continue; t[1]();
      if (c.want === lvl && c.todo(lvl).length === 0) c.setLevel(lvl);
    }
  }
  get busy() { return this.pending.size > 0 || this.queue.length > 0; }
  /** build everything around a point right now (used before entering fly mode) */
  async prepare(x, z) {
    this.camera.position.set(x, 30, z); const t0 = performance.now();
    do { this.update(this.camera.position, 40); await new Promise((r) => setTimeout(r, 16)); } while (this.busy && performance.now() - t0 < 15000);
    this.update(this.camera.position, 80);
  }
  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }
}

import * as THREE from 'three';
import { spinPropellers } from './assets.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const AK = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' };
const SPEED_BOOST = 1.5;

/** Three flight models, chosen by catalog `class`: hover (multirotor/rotorcraft), plane (wing-borne), hybrid (VTOL, press H). */
export class Flight {
  constructor(city) {
    this.city = city; this.keys = {}; this.crashes = 0; this.fpv = false; this.hover = true;
    this.p = new THREE.Vector3(); this.v = new THREE.Vector3();
    addEventListener('keydown', (e) => {
      const k = AK[e.key.toLowerCase()] || e.key.toLowerCase(); this.keys[k] = 1;
      if (this.active && (k === ' ' || e.key.startsWith('Arrow'))) e.preventDefault();
      if (!this.active) return;
      if (k === 'r') this.reset();
      if (k === 'c') this.fpv = !this.fpv;
      if (k === 'h' && this.d.class === 'hybrid') { this.hover = !this.hover; if (!this.hover) { this.spd = Math.hypot(this.v.x, this.v.z); this.pitch = 0; } this.onMsg(this.hover ? 'Hover mode' : 'Plane mode'); }
    });
    addEventListener('keyup', (e) => { this.keys[AK[e.key.toLowerCase()] || e.key.toLowerCase()] = 0; });
    this.onMsg = () => {};
  }
  get hovering() { return this.d.class === 'hover' || (this.d.class === 'hybrid' && this.hover); }
  set(d, model) {
    this.d = d; this.model = model;
    this.propellers = model.userData.propellers ?? [];
    this.hh = model.userData.halfH + 0.02; this.r = clamp(d.span * 0.35, 0.12, 6);
    this.reset();
  }
  reset() {
    const { d } = this;
    const sp = this.city.spawn();
    this.v.set(0, 0, 0); this.yaw = sp.yaw || 0; this.pitch = 0; this.bank = 0; this.thr = 0.6; this.tp = 0; this.tr = 0; this.hover = true;
    this.p.set(sp.x, sp.y + this.hh, sp.z); this.spd = 0;
    if (d.class === 'plane') { this.p.y = sp.y + Math.max(220, d.span * 5); this.spd = d.v * SPEED_BOOST * 0.6; this.hover = false; }
  }
  inputs() {
    const f = (k) => (this.keys[k] ? 1 : 0);
    let pi = f('w') - f('s'), ri = f('d') - f('a'), yi = f('q') - f('e'), ti = f(' ') - f('shift');
    const pad = navigator.getGamepads?.()[0];
    if (pad) { const a = (i) => (Math.abs(pad.axes[i]) > 0.12 ? pad.axes[i] : 0); yi = -a(0) || yi; ti = -a(1) || ti; ri = a(2) || ri; pi = -a(3) || pi; }
    return { pi, ri, yi, ti };
  }
  step(dt) {
    const { pi, ri, yi, ti } = this.inputs(), { d } = this;
    const maxSpeed = d.v * SPEED_BOOST;
    if (this.hovering) {
      const vm = d.class === 'hybrid' ? maxSpeed * 0.5 : maxSpeed, ac = d.span < 0.2 ? 5 : 3.5;
      this.yaw += yi * 1.7 * dt;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), k = 1 - Math.exp(-dt * ac);
      this.v.x += ((fx * pi + rx * ri) * vm - this.v.x) * k;
      this.v.z += ((fz * pi + rz * ri) * vm - this.v.z) * k;
      this.v.y += (ti * vm * 0.45 - this.v.y) * k;
      this.tp += (-pi * 0.3 - this.tp) * Math.min(1, dt * 5); this.tr += (-ri * 0.3 - this.tr) * Math.min(1, dt * 5);
      this.pitch = this.tp; this.bank = -this.tr;
    } else {
      const stall = maxSpeed * 0.4;
      this.thr = clamp(this.thr + ti * 0.5 * dt, 0, 1);
      this.spd += (this.thr * maxSpeed - this.spd) * Math.min(1, dt * (maxSpeed > 50 ? 0.25 : 0.6));
      this.pitch = clamp(this.pitch + (-pi * 0.9 - (pi ? 0 : this.pitch * 0.4)) * dt, -0.8, 0.8);
      this.bank += (ri * 0.9 - this.bank) * Math.min(1, dt * 3);
      this.yaw += -this.bank * dt + yi * 0.4 * dt;
      this.spd = Math.max(0, this.spd - Math.sin(this.pitch) * 9.8 * dt * 0.5);
      const cp = Math.cos(this.pitch);
      this.v.set(-Math.sin(this.yaw) * cp * this.spd, Math.sin(this.pitch) * this.spd - (this.spd < stall ? (1 - this.spd / stall) * 20 : 0), -Math.cos(this.yaw) * cp * this.spd);
    }
    this.p.addScaledVector(this.v, dt);
    const gy = this.city.groundAt(this.p.x, this.p.z) + this.hh;
    if (this.p.y < gy) {
      if (!this.hovering && this.v.y < -8) return 'Crashed into the ground';
      this.p.y = gy; if (this.v.y < 0) this.v.y = 0; if (!this.hovering) this.spd *= 1 - dt * 0.4;
    }
    const why = this.city.hit(this.p.x, this.p.y - this.hh * 0.5, this.p.z, this.r, this.hh * 0.5); if (why) return why;
    const [x0, z0, x1, z1] = this.city.bounds;                       // finite map: turn back at the edge
    if (this.p.x < x0 || this.p.x > x1 || this.p.z < z0 || this.p.z > z1) {
      this.p.x = clamp(this.p.x, x0, x1); this.p.z = clamp(this.p.z, z0, z1); this.v.x = this.v.z = 0;
      if (!this.hovering) { this.yaw += Math.PI; this.spd *= 0.7; } this.onMsg('Edge of the map');
    }
    return null;
  }
  update(dt) {
    const why = this.step(dt);
    if (why) { this.crashes++; this.onMsg(why); this.reset(); }
    if (this.hovering) spinPropellers(this.propellers, dt);
    this.model.position.copy(this.p);
    this.model.rotation.set(this.pitch, this.yaw, -this.bank, 'YXZ');
  }
  speed() { return this.hovering ? this.v.length() : this.spd; }
  /** chase or nose camera */
  camera(cam, dt) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), s = this.d.span, dist = clamp(s * 3.2, 1.1, 170);
    if (this.fpv) {
      cam.position.set(this.p.x + fx * s * 0.45, this.p.y + s * 0.04, this.p.z + fz * s * 0.45);
      cam.lookAt(cam.position.x + fx * 40, cam.position.y + Math.sin(this.pitch) * 40, cam.position.z + fz * 40);
    } else {
      const k = 1 - Math.exp(-dt * 6);
      cam.position.x += (this.p.x - fx * dist - cam.position.x) * k;
      cam.position.y += (this.p.y + dist * 0.3 - cam.position.y) * k;
      cam.position.z += (this.p.z - fz * dist - cam.position.z) * k;
      cam.position.y = Math.max(cam.position.y, this.city.groundAt(cam.position.x, cam.position.z) + 1.2);
      cam.lookAt(this.p.x + fx * dist * 0.5, this.p.y, this.p.z + fz * dist * 0.5);
    }
  }
  get active() { return this._active; } set active(v) { this._active = v; }
}

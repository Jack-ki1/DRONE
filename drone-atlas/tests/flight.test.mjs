import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World } from '../src/world/world.js';
globalThis.addEventListener = () => {};
const { Flight } = await import('../src/flight.js');
const mkCity = (hit = () => null) => ({ hit, groundAt: () => 0, bounds: [-1e5, -1e5, 1e5, 1e5], spawn: () => ({ x: 0, y: 0, z: 0, yaw: 0 }) });
const mk = (cls, span = 0.5, v = 15, city = mkCity()) => { const f = new Flight(city); const m = new THREE.Group(); m.userData = { halfH: 0.05 }; f.set({ class: cls, span, v, name: 't' }, m); return f; };
test('hover drone can take off without its horizontal collision radius hitting the ground', () => {
  const city = Object.assign(Object.create(World.prototype), { hAt: () => 0, chunks: new Map(), bounds: [-1e5, -1e5, 1e5, 1e5], spawn: () => ({ x: 0, y: 0, z: 0, yaw: 0 }) });
  const f = mk('hover', 0.5, 15, city); f.keys.w = 1;
  for (let i = 0; i < 120; i++) f.update(1 / 60);
  assert.equal(f.crashes, 0);
  assert.ok(f.p.z < -5);
});
test('hover drone moves forward faster when W is held', () => { const f = mk('hover'); f.keys.w = 1; for (let i = 0; i < 120; i++) f.update(1 / 60); assert.ok(f.p.z < -5); assert.ok(f.speed() > 18); });
test('hover propellers spin while fixed-wing aircraft stay unpowered', () => {
  const rotor = new THREE.Group(), hover = mk('hover'), plane = mk('plane');
  hover.propellers = [rotor]; hover.update(1 / 60);
  assert.ok(rotor.rotation.y > 0);
  const fixedWingRotor = new THREE.Group(); plane.propellers = [fixedWingRotor]; plane.update(1 / 60);
  assert.equal(fixedWingRotor.rotation.y, 0);
});
test('hover drone climbs with Space and rests on the ground', () => { const f = mk('hover'); f.keys[' '] = 1; for (let i = 0; i < 60; i++) f.update(1 / 60); assert.ok(f.p.y > 2); f.keys[' '] = 0; f.keys.shift = 1; for (let i = 0; i < 600; i++) f.update(1 / 60); assert.ok(Math.abs(f.p.y - f.hh) < 1e-6); });
test('plane keeps flying and sinks when throttle is cut', () => { const f = mk('plane', 20, 60); const y0 = f.p.y; for (let i = 0; i < 120; i++) f.update(1 / 60); assert.ok(f.speed() > 20); f.keys.shift = 1; for (let i = 0; i < 600; i++) f.update(1 / 60); assert.ok(f.p.y < y0); });
test('hybrid toggles between hover and plane', () => { const f = mk('hybrid', 2, 26); assert.equal(f.hovering, true); f.hover = false; assert.equal(f.hovering, false); });
test('crash uses the world reason and resets the drone', () => { const f = mk('hover', .5, 15, mkCity((x, y, z) => (z < -3 ? 'Hit a power line' : null))); let msg = ''; f.onMsg = (m) => (msg = m); f.keys.w = 1; for (let i = 0; i < 200; i++) f.update(1 / 60); assert.ok(f.crashes >= 1); assert.equal(msg, 'Hit a power line'); });
test('the map edge turns the drone back instead of letting it leave', () => { const c = mkCity(); c.bounds = [-50, -50, 50, 50]; const f = mk('hover', .5, 15, c); f.keys.w = 1; for (let i = 0; i < 600; i++) f.update(1 / 60); assert.ok(Math.abs(f.p.z) <= 50.001); });

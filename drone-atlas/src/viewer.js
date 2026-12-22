import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { spinPropellers } from './assets.js';

const NICE = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];
const fmt = (m) => (m < 1 ? `${Math.round(m * 100)} cm` : `${m} m`);

/** Studio scene: orbit a drone at a fixed on-screen size, with a scale bar that shows the real size. */
export class Viewer {
  constructor(renderer) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.05, 200);
    this.camera.position.set(2.4, 1.4, -3.2);
    this.scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.add(new THREE.HemisphereLight(0xdfeaff, 0x20242a, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 6, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 });
    this.scene.add(key);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.3 }));
    this.floor.receiveShadow = true; this.scene.add(this.floor);
    this.grid = new THREE.PolarGridHelper(5, 12, 6, 64, 0x7d8a96, 0x7d8a96);
    this.grid.material.transparent = true; this.grid.material.opacity = 0.25; this.scene.add(this.grid);
    this.stage = new THREE.Group(); this.scene.add(this.stage);
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, autoRotate: true, autoRotateSpeed: 1.1, minDistance: 1.6, maxDistance: 9, maxPolarAngle: Math.PI * 0.52 });
    this.controls.addEventListener('start', () => (this.controls.autoRotate = false));
    this.bar = null;
  }
  set(model, d, scaleEl) {
    this.stage.clear();
    this.propellers = model.userData.propellers ?? [];
    const k = 2.4 / d.span;                  // fit the drone to ~2.4 world units across
    const m = model; m.scale.setScalar(k);
    const y = -m.userData.halfH * k;
    m.position.y = 0; this.stage.add(m);
    this.floor.position.y = this.grid.position.y = y - 0.01;
    // scale bar: nicest round length that is at most half the span
    const L = [...NICE].reverse().find((n) => n <= d.span / 2) ?? NICE[0];
    const bar = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
    const w = L * k;
    bar.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, 0.012), mat));
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.08, 0.012), mat); t.position.x = (s * w) / 2; bar.add(t); }
    bar.position.set(0, y + 0.02, 1.55);
    this.stage.add(bar);
    if (scaleEl) scaleEl.textContent = `Orange bar = ${fmt(L)} · drone span ${d.span < 1 ? (d.span * 100).toFixed(0) + ' cm' : d.span + ' m'}`;
    this.controls.target.set(0, 0, 0); this.controls.autoRotate = true;
  }
  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  update(dt) { this.controls.update(); spinPropellers(this.propellers, dt); }
}

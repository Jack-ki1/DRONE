import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const base = import.meta.env?.BASE_URL ?? '/';
export const url = (p) => base + p.replace(/^\//, '');
export const loadCatalog = () => fetch(url('catalog.json')).then((r) => r.json());

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

/** Load a drone GLB, scale it so its horizontal extent equals d.span (metres), centre it, return a Group. */
export async function loadDrone(d) {
  if (!cache.has(d.id)) cache.set(d.id, loader.loadAsync(url(d.model)).then((g) => normalise(g.scene, d)));
  const model = (await cache.get(d.id)).clone(true);
  model.userData.propellers = [];
  model.traverse((part) => {
    if (part.name === 'propeller-spinner') model.userData.propellers.push(part);
  });
  return model;
}

function normalise(root, d) {
  const inner = new THREE.Group();
  inner.add(root);
  if (d.yaw) inner.rotation.y = THREE.MathUtils.degToRad(d.yaw);
  const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
  inner.scale.setScalar(d.span / Math.max(size.x, size.z));
  const g = new THREE.Group();
  g.add(inner);
  const box = new THREE.Box3().setFromObject(g);
  inner.position.sub(box.getCenter(new THREE.Vector3()));
  g.userData = { halfH: (box.max.y - box.min.y) / 2, span: d.span };
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  addPropellers(g, d);
  return g;
}

function addPropellers(model, d) {
  if (!d.rotors) return;
  const coaxial = d.rotorLayout === 'coaxial', count = d.rotors;
  const radius = d.span * (coaxial ? 0.46 : count === 6 ? 0.15 : 0.16);
  const offset = d.span * 0.27, halfH = model.userData.halfH;
  const disk = new THREE.CylinderGeometry(radius, radius, Math.max(d.span * 0.006, 0.001), 32);
  const blade = new THREE.BoxGeometry(radius * 1.9, Math.max(d.span * 0.004, 0.001), radius * 0.16);
  const blurMaterial = new THREE.MeshBasicMaterial({ color: 0x3b271f, transparent: true, opacity: 0.15, depthWrite: false });
  const bladeMaterial = new THREE.MeshBasicMaterial({ color: 0x49352c, transparent: true, opacity: 0.72, depthWrite: false });

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.PI / 4;
    const spinner = new THREE.Group();
    spinner.name = 'propeller-spinner';
    spinner.position.set(coaxial ? 0 : Math.cos(angle) * offset, halfH + d.span * (0.012 + (coaxial ? i * 0.035 : 0)), coaxial ? 0 : Math.sin(angle) * offset);
    spinner.add(new THREE.Mesh(disk, blurMaterial), new THREE.Mesh(blade, bladeMaterial));
    model.add(spinner);
  }
}

export function spinPropellers(propellers, dt) {
  for (const propeller of propellers) propeller.rotation.y += dt * 180;
}

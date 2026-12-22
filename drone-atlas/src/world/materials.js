import * as THREE from 'three';
const tex = (w, h, draw, repeat = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const specks = (g, w, h, n, base) => { for (let i = 0; i < n; i++) { const v = (Math.random() * 40 - 20) | 0; g.fillStyle = `rgb(${base + v},${base + v},${base + v + 2})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };

/** All shared materials for the city. Textures are generated on a canvas, so no image files are needed. */
export function makeMaterials() {
  const grain = tex(128, 128, (g, w, h) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = 200 + (Math.random() * 55) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  const asphalt = (marked) => tex(64, 256, (g, w, h) => {
    g.fillStyle = '#34383d'; g.fillRect(0, 0, w, h); specks(g, w, h, 500, 56);
    if (marked) { g.fillStyle = '#e9e9e4'; g.fillRect(3, 0, 2, h); g.fillRect(w - 5, 0, 2, h); g.fillStyle = '#e2c24a'; for (let y = 0; y < h; y += 64) g.fillRect(w / 2 - 1, y, 2, 34); }
  });
  const walls = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 });
  walls.onBeforeCompile = (sh) => {            // procedural glass windows: no texture files needed
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vNn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp=(modelMatrix*vec4(transformed,1.0)).xyz; vNn=normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vNn;\nfloat h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vNn.y) < .5) {
          vec2 uv = abs(vNn.x) > .5 ? vec2(vWp.z, vWp.y) : vec2(vWp.x, vWp.y);
          vec2 sz = vec2(3.3, 3.6), cell = floor(uv / sz), f = fract(uv / sz);
          float win = step(.17, f.x) * step(f.x, .83) * step(.24, f.y) * step(f.y, .8);
          float lit = step(.78, h21(cell + floor(vWp.xz * .02)));
          vec3 glass = mix(vec3(.10,.15,.21), vec3(.40,.54,.66), h21(cell * 1.7));
          glass = mix(glass, vec3(.95,.82,.5), lit * .35);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * .9);
        }`);
  };
  return {
    walls, low: new THREE.MeshLambertMaterial({ vertexColors: true }),
    terrain: new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 1, metalness: 0, side: THREE.DoubleSide }),
    roadMarked: new THREE.MeshStandardMaterial({ map: asphalt(true), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    roadPlain: new THREE.MeshStandardMaterial({ map: asphalt(false), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    walk: new THREE.MeshStandardMaterial({ color: 0x8c9196, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    path: new THREE.MeshStandardMaterial({ color: 0x9a8f78, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    water: new THREE.MeshStandardMaterial({ color: 0x2d6f93, roughness: 0.12, metalness: 0.25, envMapIntensity: 1.2 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 }), canopy: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x4b4f55, roughness: 0.6, metalness: 0.5 }), cable: new THREE.LineBasicMaterial({ color: 0x15171a }),
  };
}
export function skyTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 512; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  [[0, '#3e74ad'], [0.32, '#8db6d9'], [0.5, '#d6e5f1'], [0.52, '#7d8791'], [1, '#4c545c']].forEach(([s, col]) => gr.addColorStop(s, col));
  g.fillStyle = gr; g.fillRect(0, 0, 8, 512);
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

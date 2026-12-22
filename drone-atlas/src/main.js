import * as THREE from 'three';
import { loadCatalog, loadDrone, url } from './assets.js';
import { Viewer } from './viewer.js';
import { World } from './world/world.js';
import { Flight } from './flight.js';
import { buildList, highlight, showInfo, toast, KEYS } from './ui.js';

const $ = (s) => document.querySelector(s);
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true });
renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const viewer = new Viewer(renderer), world = new World(renderer), flight = new Flight(world);
flight.onMsg = toast;
let drones = [], cur = null, mode = 'learn', cityModel = null, cityReady = false;

async function pick(id) {
  const d = drones.find((x) => x.id === id); if (!d) return;
  cur = d; highlight(id); showInfo(d);
  const [vm, cm] = await Promise.all([loadDrone(d), loadDrone(d)]);
  if (cur !== d) return;
  viewer.set(vm, d, $('#scale'));
  if (cityModel) world.scene.remove(cityModel);
  cityModel = cm; world.scene.add(cm); flight.set(d, cm);
  history.replaceState(null, '', `#${id}`);
}
async function setMode(m) {
  if (m === 'fly' && !cityReady) {
    $('#bootMsg').textContent = `Building ${world.meta.title ?? 'city'}…`; $('#boot').classList.remove('off');
    const s = world.spawn(); await world.prepare(s.x, s.z); cityReady = true; $('#boot').classList.add('off');
  }
  mode = m; document.body.classList.toggle('fly', m === 'fly'); flight.active = m === 'fly';
  $('#tabLearn').classList.toggle('on', m === 'learn'); $('#tabFly').classList.toggle('on', m === 'fly');
  if (m === 'fly') { flight.reset(); const s = flight.p; world.camera.position.set(s.x, s.y + 6, s.z + 12); }
}
$('#tabLearn').onclick = () => setMode('learn'); $('#tabFly').onclick = () => setMode('fly');
addEventListener('keydown', (e) => { if (e.key === 'Escape') setMode('learn'); if (e.key === 'Enter' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') setMode('fly'); });

const quality = localStorage.getItem('atlas.quality') || 'medium'; $('#quality').value = quality; world.setQuality(quality);
$('#quality').onchange = (e) => { localStorage.setItem('atlas.quality', e.target.value); world.setQuality(e.target.value); };
async function loadCity(id) {
  cityReady = false; await world.load(id); $('#credit').textContent = (world.meta.attribution ?? []).join(' · ');
  if (cur && cityModel) flight.set(cur, cityModel);
}
$('#citySel').onchange = async (e) => { await loadCity(e.target.value); if (mode === 'fly') setMode('fly'); };

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); viewer.resize(w, h); world.resize(w / h); }
addEventListener('resize', resize); resize();

const mapCtx = $('#map').getContext('2d');
function drawMap() {
  const c = $('#map'), R = 260, s = c.width / (R * 2), p = flight.p, g = mapCtx;
  g.fillStyle = 'rgba(38,44,50,.9)'; g.fillRect(0, 0, c.width, c.height); g.save(); g.translate(c.width / 2, c.height / 2); g.rotate(flight.yaw); g.translate(-c.width / 2, -c.height / 2);
  const { b, r } = world.mapData(p.x, p.z, R);
  g.strokeStyle = '#8b9299'; for (const rd of r) { g.lineWidth = Math.max(1, rd.w * s); g.beginPath(); for (let i = 0; i < rd.p.length; i += 2) { const x = (rd.p[i] - p.x + R) * s, y = (rd.p[i + 1] - p.z + R) * s; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  for (const o of b) { g.fillStyle = `hsl(210 14% ${32 + Math.min(40, o.top / 3)}%)`; g.fillRect((o.x0 - p.x + R) * s, (o.z0 - p.z + R) * s, (o.x1 - o.x0) * s, (o.z1 - o.z0) * s); }
  g.restore(); g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(c.width / 2, c.height / 2 - 8); g.lineTo(c.width / 2 + 5, c.height / 2 + 6); g.lineTo(c.width / 2 - 5, c.height / 2 + 6); g.fill();
}
let last = performance.now(), frame = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; frame++;
  if (mode === 'learn') { viewer.update(dt); renderer.render(viewer.scene, viewer.camera); return; }
  if (!cityModel) return;
  flight.update(dt); flight.camera(world.camera, dt); world.follow(flight.p); world.update(world.camera.position, 5);
  renderer.render(world.scene, world.camera);
  const alt = Math.max(0, flight.p.y - world.groundAt(flight.p.x, flight.p.z) - flight.hh);
  $('#hud').innerHTML = `${cur.name} · SPD <b>${flight.speed().toFixed(1)}</b> m/s · AGL <b>${alt.toFixed(0)}</b> m${flight.hovering ? '' : ` · THR <b>${Math.round(flight.thr * 100)}%</b>`} · CRASHES <b>${flight.crashes}</b><div class="mut">${KEYS[cur.class]} · C cam · R reset · Esc back</div>`;
  if (frame % 3 === 0) drawMap();
}
try {
  drones = (await loadCatalog()).drones;
  const cities = await (await fetch(url('cities/index.json'))).json();
  $('#citySel').innerHTML = cities.map((c) => `<option value="${c.id}">${c.title}</option>`).join('');
  await loadCity(cities[0].id);
  buildList(drones, { onPick: pick });
  await pick(location.hash.slice(1) || drones[0].id);
} catch (err) { console.error(err); $('#bootMsg').textContent = 'Could not load the catalog or city data. See the console and README.'; throw err; }
$('#boot').classList.add('off');
requestAnimationFrame(loop);

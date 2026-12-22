import { url } from './assets.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const CLASS = { hover: 'Hover (multirotor / rotorcraft)', plane: 'Fixed-wing', hybrid: 'Hybrid VTOL' };
export const HOW = {
  hover: 'Spinning rotors push air down. Tilt the airframe and the thrust points sideways, so it can hover, climb straight up and slide in any direction.',
  plane: 'Wings only lift while air flows over them. It must keep moving: bank to turn, and below stall speed it stops flying and sinks.',
  hybrid: 'Lift rotors hold it up like a multicopter for take-off and landing; once moving, the wing takes over and the rotors rest — far more efficient over distance.' };
export const KEYS = {
  hover: 'W/S forward·back · A/D strafe · Q/E yaw · Space/Shift up·down',
  plane: 'W/S pitch · A/D bank · Q/E rudder · Space/Shift throttle — stay above stall speed',
  hybrid: 'H hover↔plane · W/S · A/D · Q/E · Space/Shift' };

export function buildList(drones, { onPick }) {
  const cats = ['All', ...new Set(drones.map((d) => d.cat))];
  const state = { cat: 'All', q: '' }, $ = (s) => document.querySelector(s);
  const render = () => {
    $('#cats').innerHTML = cats.map((c) => `<button class="${c === state.cat ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
    $('#cards').innerHTML = drones.filter((d) => (state.cat === 'All' || d.cat === state.cat) && d.name.toLowerCase().includes(state.q))
      .map((d) => `<button class="card" data-id="${d.id}"><img loading="lazy" alt="" src="${url(d.thumb || 'images/placeholder.svg')}"><span>${esc(d.name)}<small>${esc(d.cat)} · ${esc(d.class)}</small></span></button>`).join('');
    highlight(buildList.current);
  };
  $('#cats').onclick = (e) => { const b = e.target.closest('button'); if (b) { state.cat = b.dataset.c; render(); } };
  $('#q').oninput = (e) => { state.q = e.target.value.toLowerCase(); render(); };
  $('#cards').onclick = (e) => { const b = e.target.closest('.card'); if (b) onPick(b.dataset.id); };
  render();
}
export function highlight(id) {
  buildList.current = id;
  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('on', c.dataset.id === id));
}
export function showInfo(d) {
  document.querySelector('#info').innerHTML = `
    <h2>${esc(d.name)}</h2>
    <span class="tag">${esc(d.cat)}</span><span class="tag">${esc(CLASS[d.class])}</span>
    <p><b>${esc(d.tagline)}</b></p><p>${esc(d.about)}</p>
    <table class="facts">${d.facts.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
    <p><b>How it flies:</b> ${esc(HOW[d.class])}</p>
    <div class="gal">${d.images.map(([s, c]) => `<img src="${url(s)}" alt="${esc(c)}" title="${esc(c)}">`).join('')}</div>
    <p class="mut">3D model: <a href="${esc(d.source)}" target="_blank" rel="noopener">${esc(d.credit)}</a> · licence <a href="${esc(d.licenceUrl)}" target="_blank" rel="noopener">${esc(d.licence)}</a>.</p>
    <p class="mut"><b>Fly it:</b> ${esc(KEYS[d.class])} · C camera · R reset · Esc back</p>`;
}
export function toast(msg) {
  const t = document.querySelector('#toast'); t.textContent = msg; t.style.opacity = 1;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.opacity = 0), 1500);
}

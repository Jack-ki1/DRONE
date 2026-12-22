#!/usr/bin/env node
// Build a real city from OpenStreetMap (+ Overture / Microsoft footprints, AWS terrain). Needs network access.
//   node tools/city/build_osm.mjs --bbox 51.500,-0.130,51.512,-0.110 --name westminster --title "Westminster, London"
//        [--overture buildings.geojson] [--ms footprints.geojsonl] [--zoom 14] [--input overpass.json] [--flat]
//   --input uses a saved Overpass response (no network for OSM); --flat skips the terrain download.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { buildCity } from './pipeline.mjs';
const a = {}; for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i]; if (k.startsWith('--')) a[k.slice(2)] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[++i]; }
if (!a.bbox || !a.name) { console.error('usage: node tools/city/build_osm.mjs --bbox S,W,N,E --name my-city [--title …] [--overture f] [--ms f] [--input overpass.json] [--flat]'); process.exit(1); }
const bbox = a.bbox.split(',').map(Number), bb = bbox.join(','), out = `public/cities/${a.name}`;
const Q = `[out:json][timeout:240];(way["building"](${bb});way["building:part"](${bb});relation["building"]["type"="multipolygon"](${bb});way["highway"](${bb});way["natural"~"water|wood|scrub|tree_row"](${bb});way["waterway"](${bb});way["leisure"~"park|garden|pitch|golf_course|recreation_ground"](${bb});way["landuse"](${bb});way["power"~"line|minor_line"](${bb});node["natural"="tree"](${bb});node["highway"="street_lamp"](${bb}););out geom;`;
let osm; if (a.input) osm = JSON.parse(readFileSync(a.input, 'utf8')); else {
  console.log('querying Overpass (public instance: ≤10,000 queries and ≤1 GB per day — keep bboxes small)…');
  const r = await fetch(a.overpass ?? 'https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(Q) }); if (!r.ok) throw new Error('Overpass ' + r.status); osm = await r.json(); mkdirSync('.cache', { recursive: true }); writeFileSync(`.cache/${a.name}.overpass.json`, JSON.stringify(osm)); }
const readGeo = (f) => { const txt = readFileSync(f, 'utf8'), feats = txt.trimStart().startsWith('{"type":"FeatureCollection"') || txt.trimStart().startsWith('{\n') && txt.includes('FeatureCollection') ? JSON.parse(txt).features : txt.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return feats.filter((x) => x.geometry?.type === 'Polygon').map((x) => ({ ring: x.geometry.coordinates[0], height: +(x.properties?.height ?? -1) })); };
const extra = [...(a.overture ? readGeo(a.overture) : []), ...(a.ms ? readGeo(a.ms) : [])];
const cache = new Map(); const fetchTile = a.flat ? null : async (z, x, y) => { const p = `.cache/tiles/${z}_${x}_${y}.png`; if (existsSync(p)) return readFileSync(p); const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`); if (!r.ok) throw new Error('tile ' + r.status); const b = Buffer.from(await r.arrayBuffer()); mkdirSync('.cache/tiles', { recursive: true }); writeFileSync(p, b); return b; };
const res = await buildCity({ elements: osm.elements, bbox, name: a.name, title: a.title, out, extra, fetchTile, zoom: +(a.zoom ?? 14) });
const idx = existsSync('public/cities/index.json') ? JSON.parse(readFileSync('public/cities/index.json', 'utf8')) : []; if (!idx.some((c) => c.id === a.name)) idx.push({ id: a.name, title: a.title ?? a.name }); writeFileSync('public/cities/index.json', JSON.stringify(idx, null, 2));
console.log('built', out, res);

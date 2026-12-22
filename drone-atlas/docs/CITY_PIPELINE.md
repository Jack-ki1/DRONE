# City pipeline

```
OpenStreetMap (Overpass)  ─┐
Overture Maps buildings   ─┼─► tools/city/normalize.mjs ─► chunker ─► public/cities/<name>/{meta.json, terrain.bin, chunks/*.json}
Microsoft ML footprints   ─┤        (heights, roofs, parts)                         │
AWS Terrarium terrain     ─┘                                                        ▼
                                                    src/world: streaming chunks · 3 LODs · terrain · roads · trees · poles · collision
```

## Build a real city (needs network)
```bash
node tools/city/build_osm.mjs --bbox 51.500,-0.130,51.512,-0.110 --name westminster --title "Westminster, London"
# optional: --overture buildings.geojson  --ms footprints.geojsonl  --zoom 14  --flat (skip terrain)  --input saved-overpass.json
```
Keep the bbox to ≈1–3 km: the public Overpass server allows ≤10,000 queries and ≤1 GB per day. The city then appears in the in-app city menu.

**Overture** (already merges OSM, Microsoft, Google and Esri footprints with height / roof data):
`overturemaps download --bbox=W,S,E,N -f geojson --type=building -o buildings.geojson` (pip install overturemaps).
**Microsoft** (CDLA-Permissive-2.0): get the quadkey files listed in `dataset-links.csv` of github.com/microsoft/GlobalMLBuildingFootprints; `height` is -1 when unknown. Heights: OSM tag → levels × 3.2 m → Overture/Microsoft → type default ±20 %, clamped for very large or very small footprints.

## Level of detail (src/world)
| Level | Distance (low / med / high) | Content |
|---|---|---|
| L3 | 70 / 120 / 180 m | full terrain, roofs, windows, **rooftop equipment, antennas**, trees, poles, cables, lamps |
| L2 | 260 / 430 / 620 m | roofs (gabled / hipped / pyramid / flat), window shader, trees, power lines |
| L1 | 750 / 1150 / 1700 m | extruded silhouettes, coarse terrain, roads |
Collision is built from the data, not the meshes, so it works at every LOD: buildings (footprint polygons, parts with a minimum height), trees, poles, sagging power lines, terrain.

## Landmarks from OSM2World (optional L3 art)
OSM2World (MIT) turns OSM into glTF with detailed roofs, trees and power lines. For a hero building: `java -jar OSM2World.jar convert -i area.osm --output landmark.glb`, clean it in Blender, `node tools/ingest.mjs`-style optimise with `npm run optimize`, then list it under `landmarks` in the city's `meta.json` (`{glb, x, z, yaw, scale}`; loader hook is in `src/world`).

## Format
`meta.json`: bounds, spawn, attribution, terrain grid. `chunks/<cx>_<cz>.json` (240 m): `b` buildings `{p:[x,z,…], h, mh?, rs?, rh?, c, lm?}`, `r` roads `{k,w,p}`, `w` water polygons, `ww` waterways, `g` landuse `{k,p}`, `t` trees `[x,z,…]`, `pl` power `{k,p}`, `lp` lamps. Metres, +X east, +Z south.

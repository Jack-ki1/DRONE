# Drone Atlas

Learn real drones in 3D, then fly the same drone through a 3D city. Models are real, open-licensed meshes (NASA, PX4, ETH Zürich RotorS, Bitcraze, Cyberbotics) — nothing is hand-faked. Each drone's licence and credit show in the app and in `ATTRIBUTION.md`.

## Run
The app is in the `drone-atlas` folder. If your terminal is in its parent folder (`drone-atlas2`), enter the project folder first:
```bash
cd drone-atlas
```
Then, from `drone-atlas`, run:
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (works on any static host or sub-folder)
npm test           # flight-model unit tests
npm run validate   # catalog integrity (files + licence fields)
```

## What you get
- **Learn**: orbit the real model, scale bar showing true size, facts, how-it-flies explainer, credits.
- **Fly**: a streaming 3D city with terrain, a river, roads, trees, poles and power lines, shadows, minimap, chase/nose camera, keyboard or gamepad. Pick the city and quality (Low/Medium/High) in the top bar. Three flight models chosen by catalog `class`: `hover`, `plane`, `hybrid` (VTOL, press H).
- Controls — hover: W/S fwd·back, A/D strafe, Q/E yaw, Space/Shift up·down. Plane: W/S pitch, A/D bank, Space/Shift throttle. C camera, R reset, Esc back, Enter fly.

## Models in this build (11)
Mavic 2 Pro · Crazyflie 2.x · AscTec Pelican / Hummingbird / Firefly / Neo · 3DR Iris · Yuneec Typhoon H480 · PX4 VTOL quadplane · RQ-4 Global Hawk · NASA Ingenuity. See `docs/ROADMAP.md` for the remaining drones and where each model can come from.

## Project layout
```
public/catalog.json     one entry per drone: model, class, span, facts, licence, credits
public/models/*.glb     meshopt-compressed GLBs (metres, +Y up, nose toward -Z)
public/images/          preview renders + NASA previews
src/                    assets · viewer · flight · ui · main
src/world/              geo (pure geometry + collision) · chunk · world (streaming, LOD) · materials
public/cities/          city data (meta.json, terrain.bin, chunks/)
tools/city/             gen_sample · build_osm · pipeline · normalize · chunker
tools/convert.py        source meshes (ROS/Gazebo/Webots/NASA) -> normalised GLB
tools/optimize.mjs      weld + quantize + meshopt compression
tools/render_previews.py headless preview renders (EGL); --marker draws the nose for QA
tools/ingest.mjs        add any downloaded GLB (vinish.dev, Free3D, Sketchfab…) to the catalog
tools/fetch_sources.sh  re-clone the open-source repos the models come from
```

## Adding drones (vinish.dev, Free3D, anywhere)
Download a GLB, then run `tools/ingest.mjs` (see `docs/ROADMAP.md`). Check the licence first: vinish.dev lists its drones as CC BY 4.0; Free3D licences vary per model and many free ones are personal-use only.

## Honest limits
- Source propeller meshes are static, so the app adds animated propeller blur effects to rotorcraft and VTOLs. Fixed-wing jets have no propellers. The Typhoon model has no gimbal (not in the source model).
- Global Hawk keeps its real wingspan (39.9 m); the source mesh's proportions are used as-is.
- The bundled city ("Metropolis") is *generated*, not a real place — it exists so the engine runs offline. Real cities come from `node tools/city/build_osm.mjs` (OSM + Overture / Microsoft footprints + AWS terrain); that pipeline is tested against fixtures here but has **not** been run against live Overpass/Overture/Microsoft servers (blocked in my sandbox). See `docs/CITY_PIPELINE.md`.
- OSM2World + Blender landmark meshes are documented, with a loader hook, but no landmark GLBs are bundled.
- Built and tested here with `vite build`, the model-loading path in Node, and unit tests for the flight model. It has not been opened in a GPU browser in this environment — check the first run in Chrome/Firefox.

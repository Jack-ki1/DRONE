# Drones still to add (best open source found in research)

| Drone | Best open source / what to do |
|---|---|
| DJI Mavic Air | Sketchfab fan model under CC BY 4.0 (apd1992) — download, `npm run ingest` |
| DJI Phantom 4 | Sketchfab fan models — check each licence before using |
| Parrot Bebop 2 | BebopS (RotorS-based) simulation meshes on GitHub |
| 12 generic drones (CC BY 4.0) | https://vinish.dev/free-3d-models/drones — download GLBs, `npm run ingest` each |
| Free3D drones | https://free3d.com/3d-models/drone — most real-brand ones are paid; free ones are per-model licences, many personal-use only. Read each licence. |
| MQ-9 Reaper / MQ-1 Predator | USAF public-domain photos for images; free 3D unconfirmed — check https://3d.si.edu (Smithsonian CC0) |
| RQ-2 Pioneer, Darkstar, X-45A | Smithsonian National Air and Space Museum — check https://3d.si.edu |
| NASA Dragonfly | NASA 3D Resources — confirm a downloadable model |
| PX4 plane, tailsitter, cloudship airship | Already in PX4-SITL_gazebo-classic; need SDF assembly in `tools/convert.py` |
| Mavic 3, Anafi, Tello, Skydio, Agras, TB2, Shadow | No free model found; commission/purchase, or model in Blender |
| Photos | Wikimedia Commons (per-file licence) and af.mil (public domain, credit photographer) — store credit in `images[]` |

Workflow for any model: download → `node tools/ingest.mjs file.glb --id … --name … --cat … --class hover|plane|hybrid --span <metres> --licence … --author … --source-url …` → `python3 tools/render_previews.py` → edit facts in `public/catalog.json` → `npm run validate && npm run attribution`.

# Orders of Magnitude: picnic-table scene bake

Offline scripts that produced `public/orders-of-magnitude/t_*.webp` and the re-centred `g_1p5 … g_4p5` levels (Dec 2026).

- `scene.py`, `person.py`, `hum.py`, `cards.py`: build the 3D scene in Blender 5.3 (`pip install bpy`) with the MPFB2 extension (MakeHuman base mesh, CC0).
- `bake.py`: calibrates the aerial-textured ground, then renders one straight-down frame per level (`ORTHO=1 python3 bake.py 0.5:1280:40 …`).
- `recenter.py`: resamples the aerial/satellite levels around the new center from the existing levels.
- `post.py`: converts the frames to WebP, builds the table sprite, updates `manifest.json`, `scene.json` and the wood colour in the tool.

Paths inside the scripts point at the build sandbox (`/home/claude/oom`, `/home/claude/context-climate`); change them before re-running.

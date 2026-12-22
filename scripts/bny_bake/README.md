# Building New York: data bake

Builds the assets in `public/essrt-6-7/` for the Building New York tab of `ESSRT_6_7.html`.

1. `scripts/bny_fetch.py` downloads the sources into `data/building-ny/`. It ran once as a GitHub Actions job on the `building-ny-data` branch (Dec 2026); the raw files stay on that branch.
2. Run the numbered scripts here in order from a working folder that holds `raw/data/building-ny/` and a `ne/` folder of Natural Earth GeoJSON (10m land, lakes, rivers, state lines; 50m states).

| Script | Does |
|---|---|
| `0_outlines.py` | coast, lakes, state lines, rivers → `vec.json` |
| `1_grid.py` | elevation and bedrock polygons onto the 640 × 496 grid |
| `2_classify.py` | bedrock polygons → age classes |
| `3_fit.py` | basement surface and layer thickness from mapped contacts and Macrostrat columns |
| `4_surfaces.py` | ties the layer surfaces to the mapped bedrock |
| `5_export.py` | writes `bny-a.png`, `bny-b.png`, `bny-h.png`, `bny-data.json` |

Sources: elevation from Mapzen/AWS terrain tiles (SRTM, GEBCO); bedrock from Macrostrat map tiles (Geologic Map of New York, NYS Museum 1970, and neighboring state maps); rock columns from Macrostrat (CC BY 4.0); outlines from Natural Earth.

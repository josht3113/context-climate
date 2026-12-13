#!/usr/bin/env python3
"""Urban Heat Island tool — compare the heat island in candidate Landsat scenes on the tool's 90 m grid.

For each scene: clear fraction (strict mask), mean surface temperature by ESA WorldCover class,
built-up minus trees / farmland / grass, NYC core minus Pine Barrens, on each scene's own clear pixels
and on pixels clear in every scene (a fair, same-place comparison). Quick-look PNGs share one color scale.
Writes data/uhi/compare/compare.json and data/uhi/compare/<date>.png.
"""
import json
import os
import sys

import numpy as np
import requests
from PIL import Image
from rasterio.warp import Resampling

sys.path.insert(0, os.path.dirname(__file__))
os.environ.setdefault("UHI_NO_MAIN", "1")
import uhi_fetch as F  # noqa: E402  (grid, warp, sign, worldcover)

SCENES = json.load(open("scripts/uhi_config.json"))["compare"]
OUT = "data/uhi/compare"
os.makedirs(OUT, exist_ok=True)
NAMES = {10: "trees", 30: "grass", 40: "farmland", 50: "built", 80: "water"}
# boxes in grid pixels from lon/lat
def box(w, s, e, n):
    from rasterio.warp import transform as tf
    xs, ys = tf("EPSG:4326", F.DST, [w, e], [s, n])
    c0, c1 = sorted(int((x - F.X0) / F.RES) for x in xs)
    r0, r1 = sorted(int((F.Y1 - y) / F.RES) for y in ys)
    return slice(max(0, r0), min(F.GH, r1)), slice(max(0, c0), min(F.GW, c1))
NYC = box(-74.03, 40.62, -73.80, 40.82)       # Manhattan, north Brooklyn, west Queens
PINE = box(-72.95, 40.80, -72.70, 40.92)      # central Pine Barrens


def scene(sid):
    it = requests.get(f"https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l2/items/{sid}", timeout=120).json()
    A = it["assets"]
    q = np.nan_to_num(F.warp(F.sign(A["qa_pixel"]["href"], "landsat-c2-l2"), res=Resampling.nearest, nodata=1), nan=1).astype(np.uint16)
    bad = ((q & 1) > 0) | ((q & 2) > 0) | ((q & 4) > 0) | ((q & 8) > 0) | ((q & 16) > 0)
    st = F.warp(F.sign(A["lwir11"]["href"], "landsat-c2-l2"), nodata=0) * 0.00341802 + 149.0 - 273.15
    st[bad] = np.nan
    return it, st


def stats(st, lc, mask):
    m = mask & np.isfinite(st)
    cls = {NAMES[k]: (round(float(np.nanmean(st[m & (lc == k)])), 2) if (m & (lc == k)).sum() > 200 else None) for k in NAMES}
    f = lambda a, b: None if cls[a] is None or cls[b] is None else round(cls[a] - cls[b], 2)
    nyc = st[NYC][m[NYC]]; pine = st[PINE][m[PINE]]
    land = m & (lc != 80)
    return {"class_mean_C": cls, "built_minus_trees_C": f("built", "trees"), "built_minus_farmland_C": f("built", "farmland"),
            "built_minus_grass_C": f("built", "grass"),
            "nyc_minus_pine_C": round(float(nyc.mean() - pine.mean()), 2) if nyc.size > 200 and pine.size > 200 else None,
            "land_p5_p95_C": [round(float(np.nanpercentile(st[land], 5)), 2), round(float(np.nanpercentile(st[land], 95)), 2)]}


def main():
    lc = F.worldcover()
    data = {}
    for sid in SCENES:
        it, st = scene(sid)
        data[sid] = (it, st)
        print(sid, "clear", round(float(np.isfinite(st[lc != 80]).mean()), 4))
    common = np.logical_and.reduce([np.isfinite(st) for _, st in data.values()])
    out = {"note": "degrees C; 'common' uses only pixels clear in every scene", "scenes": {}}
    for sid, (it, st) in data.items():
        land = lc != 80
        out["scenes"][sid] = {"date": it["properties"]["datetime"], "clear_land": round(float(np.isfinite(st[land]).mean()), 4),
                              "own": stats(st, lc, np.ones_like(common)), "common": stats(st, lc, common)}
        lo, hi = 22.0, 50.0
        f = np.clip((st - lo) / (hi - lo), 0, 1)
        import matplotlib
        img = (matplotlib.colormaps["inferno"](np.nan_to_num(f))[..., :3] * 255).astype(np.uint8)
        img[~np.isfinite(st)] = (128, 128, 128)
        Image.fromarray(img).save(f"{OUT}/{sid[17:25]}.png", optimize=True)
        print(json.dumps(out["scenes"][sid]))
    json.dump(out, open(f"{OUT}/compare.json", "w"), indent=1)


if __name__ == "__main__":
    main()

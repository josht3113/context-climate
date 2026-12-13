#!/usr/bin/env python3
"""Urban Heat Island tool — quick looks of candidate ECOSTRESS night passes on the tool's grid, each stretched to its own
2nd–98th percentile, plus NYC core minus Pine Barrens. Writes data/uhi/compare_night/<orbit>.png and stats.json."""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import uhi_fetch as F  # noqa: E402
from uhi_compare import NYC, PINE  # noqa: E402

cfg = json.load(open("scripts/uhi_config.json"))
cand = {r["orbit"]: r for r in json.load(open("data/uhi/candidates2.json"))["ecostress"]}
OUT = "data/uhi/compare_night"; os.makedirs(OUT, exist_ok=True)
stats = {}
for orb in cfg["compare_night"]:
    titles = cand[orb]["titles"] if orb in cand else cfg["compare_night_titles"][orb]
    F.CFG["eco_titles"] = titles
    try:
        lst, meta = F.ecostress()
    except Exception as e:
        print(orb, "failed", e); continue
    lo, hi = np.nanpercentile(lst, 2), np.nanpercentile(lst, 98)
    import matplotlib
    img = (matplotlib.colormaps["inferno"](np.nan_to_num(np.clip((lst - lo) / (hi - lo), 0, 1)))[..., :3] * 255).astype(np.uint8)
    img[~np.isfinite(lst)] = (128, 128, 128)
    Image.fromarray(img).save(f"{OUT}/{orb}.png", optimize=True)
    nyc, pine = lst[NYC], lst[PINE]
    stats[orb] = {"utc": meta[0]["utc"] if meta else None, "valid": round(float(np.isfinite(lst).mean()), 4),
                  "p2_p98_C": [round(float(lo), 2), round(float(hi), 2)],
                  "nyc_minus_pine_C": round(float(np.nanmean(nyc) - np.nanmean(pine)), 2)}
    print(orb, stats[orb])
json.dump(stats, open(f"{OUT}/stats.json", "w"), indent=1)

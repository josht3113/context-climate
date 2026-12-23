#!/usr/bin/env python3
"""Long Island from Space — build the tool's images and manifest.

One-time build (rerun only to change the picked dates). Inputs are the masters and
scores written by the imagery jobs (scripts/lifs_modis.py, lifs_s2.py, lifs_ndvi.py):

    python3 scripts/build_lifs.py <dir with modis/ s2/ ndvi/>

Writes public/data/lifs/<place>_<date>.webp and public/data/lifs/manifest.json.
Stops come from scripts/lifs_stops.json when it lists a place, otherwise from the
jobs' automatic picks.
"""
import json, math, os, sys, datetime as dt
import numpy as np
from PIL import Image

SRC = sys.argv[1]
OUT = "public/data/lifs"
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(__file__)
STOPS = json.load(open(os.path.join(HERE, "lifs_stops.json"))) if os.path.exists(os.path.join(HERE, "lifs_stops.json")) else {}
SHORT = {"city": "Brooklyn–Queens", "northshore": "Oyster Bay", "marsh": "Great South Bay", "ronkonkoma": "Ronkonkoma",
         "pinebarrens": "Pine Barrens", "northfork": "North Fork", "montauk": "Montauk"}
ORDER = ["city", "northshore", "marsh", "ronkonkoma", "pinebarrens", "northfork", "montauk"]


def doy(d):
    y, m, dd = map(int, d.split("-")); return (dt.date(2001, m, min(dd, 28 if m == 2 else dd)) - dt.date(2001, 1, 1)).days + 1


nd = json.load(open(f"{SRC}/ndvi/ndvi.json"))["series"] if os.path.exists(f"{SRC}/ndvi/ndvi.json") else []
years = sorted({int(r["date"][:4]) for r in nd})


def series(key):
    out = []
    for r in nd:
        v = r.get("island") if key == "island" else r.get("sites", {}).get(key)
        if v is None: continue
        if key == "island" and r.get("frac", 0) < 0.3: continue
        out.append((r["date"], v))
    return out


def clim(key):
    by = {}
    for d, v in series(key):
        t = dt.date.fromisoformat(d)
        by.setdefault((t - dt.date(t.year, 1, 1)).days + 1, []).append(v)   # composite start day of year: 1, 17, 33 ...
    return [[k, round(float(np.percentile(v, 25)), 3), round(float(np.median(v)), 3), round(float(np.percentile(v, 75)), 3)]
            for k, v in sorted(by.items()) if len(v) >= 5]


def ndvi_at(key, date):
    t = dt.date.fromisoformat(date)
    for d, v in series(key):
        s = dt.date.fromisoformat(d)
        if s.year == t.year and 0 <= (t - s).days < 16: return round(v, 3)
    return None


def webp(src, dst, q):
    im = Image.open(src).convert("RGB"); im.save(dst, "WEBP", quality=q, method=6); return im.size


places = []
# ---- whole island (MODIS)
mp = json.load(open(f"{SRC}/modis/picks.json")); grid = json.load(open(f"{SRC}/modis/candidates.json"))["grid"]
isl = STOPS.get("island") or ([{"d": d} for d in sorted(set(mp["picks"].values()))] + [{"d": d, "snow": True} for d in mp["snow"][:1]])
x0, y0, x1, y1 = grid["bbox"]; latc = (y0 + y1) / 2
stops = []
for s in isl:
    src = f"{SRC}/modis/final/{s['d']}.jpg"
    if not os.path.exists(src): print("missing", src); continue
    f = f"island_{s['d']}.webp"; w, h = webp(src, f"{OUT}/{f}", 90)
    stops.append({"d": s["d"], "f": f, "ndvi": ndvi_at("island", s["d"]), "snow": bool(s.get("snow"))})
places.append({"id": "island", "short": "Whole island", "name": "Long Island", "sensor": "Terra MODIS", "res": 250, "w": w, "h": h,
               "bbox": [round(v, 5) for v in grid["bbox"]], "aspect": round((x1 - x0) * math.cos(math.radians(latc)) / (y1 - y0), 4),
               "minH": 0.72, "cy": round((y1 - 40.86) / (y1 - y0), 3), "kmW": round((x1 - x0) * 111.32 * math.cos(math.radians(latc)), 1),
               "kmH": round((y1 - y0) * 110.95, 1), "clim": clim("island"), "stops": stops})
# ---- zoom sites (Sentinel-2)
sm = json.load(open(f"{SRC}/s2/manifest.json"))
for sid in ORDER:
    if sid not in sm: continue
    m = sm[sid]
    sl = STOPS.get(sid) or [{"d": d, "snow": lab == "Snow"} for lab, d in m["picks"].items()]
    stops = []; seen = set()
    for s in sl:
        if s["d"] in seen: continue
        seen.add(s["d"])
        src = f"{SRC}/s2/final/{sid}_{s['d']}.jpg"
        if not os.path.exists(src): print("missing", src); continue
        f = f"{sid}_{s['d']}.webp"; w, h = webp(src, f"{OUT}/{f}", 82)
        stops.append({"d": s["d"], "f": f, "ndvi": ndvi_at(sid, s["d"]), "snow": bool(s.get("snow"))})
    ux0, uy0, ux1, uy1 = m["utm"]
    places.append({"id": sid, "short": SHORT[sid], "name": m["name"], "sensor": "Sentinel-2", "res": 10, "w": w, "h": h,
                   "bbox": [round(v, 5) for v in m["bbox"]], "aspect": round((ux1 - ux0) / (uy1 - uy0), 4), "minH": 0.72, "cy": 0.5,
                   "kmW": (ux1 - ux0) / 1000, "kmH": (uy1 - uy0) / 1000, "clim": clim(sid), "stops": stops})
cy = f"{years[0]}–{years[-1]}" if years else ""
for p in places: p["climYears"] = cy
alld = [s["d"] for p in places for s in p["stops"]]
json.dump({"years": f"{min(alld)[:4]} to {max(alld)[:4]}", "places": places}, open(f"{OUT}/manifest.json", "w"), separators=(",", ":"))
print("places", len(places), "images", len(alld), "bytes", sum(os.path.getsize(f"{OUT}/{s['f']}") for p in places for s in p["stops"]))

#!/usr/bin/env python3
"""Urban Heat Island tool — wider search for the clearest day and night scenes, chosen independently.

A. Landsat 8/9, path 13 row 32 (covers the whole Midtown → Pine Barrens grid), Jun–Sep 10, 2013–2025,
   Central Park (KNYC) high >= 85 F. Clear fraction over land in the grid two ways:
     strict — not cloud, dilated cloud, cirrus or cloud shadow (what the tool currently masks)
     core   — not cloud or cloud shadow
B. ECOSTRESS L2T LSTE night passes (9 PM–5 AM EDT), Jun–Sep 15, 2018–2025, on nights with a KNYC low >= 72 F.
   Clear fraction from the cloud layer for each of the four tiles over the grid (18TWL, 18TWK, 18TXL, 18TXK).

Writes data/uhi/candidates2.json as it goes.
"""
import datetime as dt
import json
import os
import sys
import time
from collections import defaultdict

import numpy as np
import rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds, Window

sys.path.insert(0, os.path.dirname(__file__))
from uhi_candidates import S, STAC, CMR, TOKEN, get, sign  # noqa: E402

AOI = (-74.08, 40.52, -72.62, 41.02)          # the tool's Long Island grid
TILES = ("18TWL", "18TWK", "18TXL", "18TXK")
OUT = "data/uhi/candidates2.json"
T0 = time.time()
res = {"generated": None, "aoi": AOI, "landsat": [], "ecostress": []}


def save():
    res["generated"] = dt.datetime.now(dt.timezone.utc).isoformat()
    os.makedirs("data/uhi", exist_ok=True)
    json.dump(res, open(OUT, "w"), indent=1)


def knyc():
    out = {}
    for y in range(2013, 2026):
        r = get(f"https://mesonet.agron.iastate.edu/api/1/daily.json?station=NYC&network=NY_ASOS&year={y}")
        if r:
            for row in r.json().get("data", []):
                out[row["date"]] = (row.get("max_tmpf"), row.get("min_tmpf"))
    return out


def landsat_items():
    items, body, url = [], {
        "collections": ["landsat-c2-l2"], "bbox": list(AOI),
        "datetime": "2013-04-01T00:00:00Z/2025-09-30T00:00:00Z",
        "query": {"eo:cloud_cover": {"lt": 15}, "platform": {"in": ["landsat-8", "landsat-9"]},
                  "landsat:wrs_path": {"eq": "013"}, "landsat:wrs_row": {"eq": "032"}},
        "limit": 200}, STAC
    while url:
        r = S.post(url, json=body, timeout=120); r.raise_for_status(); js = r.json()
        items += js["features"]
        nxt = [l for l in js.get("links", []) if l.get("rel") == "next"]
        url, body = (nxt[0]["href"], nxt[0].get("body")) if nxt and nxt[0].get("body") else (None, None)
    keep = []
    for it in items:
        d = dt.datetime.fromisoformat(it["properties"]["datetime"].replace("Z", "+00:00"))
        if d.month in (6, 7, 8) or (d.month == 9 and d.day <= 10):
            keep.append(it)
    return keep


def landsat_clear(it):
    with rasterio.open(sign(it["assets"]["qa_pixel"]["href"])) as src:
        b = transform_bounds("EPSG:4326", src.crs, *AOI)
        win = from_bounds(*b, transform=src.transform).round_offsets().round_lengths()
        a = src.read(1, window=win, out_shape=(int(win.height // 3), int(win.width // 3)), boundless=True, fill_value=1)
    fill, dil, cir, cld, shd, water = [(a & (1 << k)) > 0 for k in (0, 1, 2, 3, 4, 7)]
    land = ~fill & ~water
    n = max(1, land.sum())
    return {"cover": round(float((~fill).mean()), 4),
            "strict": round(float((land & ~(dil | cir | cld | shd)).sum() / n), 4),
            "core": round(float((land & ~(cld | shd)).sum() / n), 4)}


def part_a(temps):
    items = landsat_items()
    hot = [it for it in items if (temps.get(it["properties"]["datetime"][:10], (None,))[0] or 0) >= 85]
    print(len(items), "summer path-13 scenes;", len(hot), "with KNYC high >= 85 F")
    hot.sort(key=lambda it: it["properties"].get("eo:cloud_cover", 99))
    for it in hot:
        if time.time() - T0 > 20 * 60:
            print("A: time budget reached"); break
        p = it["properties"]; key = p["datetime"][:10]
        try:
            c = landsat_clear(it)
        except Exception as e:
            print("  qa fail", it["id"], e); continue
        tmax, tmin = temps.get(key, (None, None))
        rec = dict(date=key, id=it["id"], platform=p["platform"], utc=p["datetime"], scene_cloud=p.get("eo:cloud_cover"),
                   knyc_max_f=tmax, knyc_min_f=tmin, **c)
        res["landsat"].append(rec)
        print(f"A {key} {it['id']} scene {p.get('eo:cloud_cover')} strict {c['strict']} core {c['core']} cover {c['cover']} KNYC {tmax}")
        save()
    res["landsat"].sort(key=lambda r: (-r["strict"], -(r["knyc_max_f"] or 0)))


def eco_tile_clear(href):
    r = get(href, headers={"Authorization": "Bearer " + TOKEN})
    if not r:
        return None
    path = "/tmp/eco_c.tif"; open(path, "wb").write(r.content)
    with rasterio.open(path) as src:
        b = transform_bounds("EPSG:4326", src.crs, *AOI)
        win = from_bounds(*b, transform=src.transform).intersection(Window(0, 0, src.width, src.height))
        a = src.read(1, window=win)
    valid = a != 255
    return {"px": int(valid.sum()), "clear": round(float(((a == 0) & valid).sum() / max(1, valid.sum())), 4)}


def part_b(temps):
    if not TOKEN:
        print("B: no EARTHDATA_TOKEN"); return
    orbits = defaultdict(list)
    for y in range(2018, 2026):
        for m0, m1 in ((6, 7), (7, 8), (8, 9), (9, 10)):
            t0 = f"{y}-{m0:02d}-01T00:00:00Z"; t1 = f"{y}-{m1:02d}-01T00:00:00Z" if m0 < 9 else f"{y}-09-16T00:00:00Z"
            page = 1
            while True:
                r = get(CMR, params={"short_name": "ECO_L2T_LSTE", "version": "002", "bounding_box": ",".join(map(str, AOI)),
                                     "temporal": f"{t0},{t1}", "page_size": 2000, "page_num": page})
                if not r:
                    break
                es = r.json()["feed"]["entry"]
                for e in es:
                    t = dt.datetime.fromisoformat(e["time_start"].replace("Z", "+00:00")); loc = t - dt.timedelta(hours=4)
                    if not (loc.hour >= 21 or loc.hour < 5):
                        continue
                    parts = e["title"].split("_")      # ECOv002_L2T_LSTE_<orbit>_<scene>_<tile>_<time>_...
                    tile = parts[5]
                    if tile not in TILES:
                        continue
                    cl = [l["href"] for l in e.get("links", []) if l.get("href", "").endswith("_cloud.tif") and l["href"].startswith("https")]
                    if cl:
                        orbits[parts[3]].append({"title": e["title"], "tile": tile, "utc": e["time_start"], "local": loc, "cloud": cl[0]})
                if len(es) < 2000:
                    break
                page += 1
    print(len(orbits), "night orbits over the grid")
    cand = []
    for orb, gs in orbits.items():
        loc = min(g["local"] for g in gs)
        morning = (loc + dt.timedelta(days=1)).date() if loc.hour >= 12 else loc.date()
        tmin = temps.get(morning.isoformat(), (None, None))[1]
        tiles = {g["tile"] for g in gs}
        if tmin is None or tmin < 72 or len(tiles) < 4:
            continue
        cand.append((tmin, orb, gs, loc, morning))
    cand.sort(key=lambda c: -c[0])
    print(len(cand), "warm nights with all four tiles")
    for tmin, orb, gs, loc, morning in cand:
        if time.time() - T0 > 41 * 60:
            print("B: time budget reached"); break
        per = {}
        for g in gs:                                   # a tile can appear in two scenes; keep the one with more data
            c = eco_tile_clear(g["cloud"])
            if c and (g["tile"] not in per or c["px"] > per[g["tile"]]["px"]):
                per[g["tile"]] = dict(c, title=g["title"])
        if len(per) < 4:
            continue
        tot = sum(v["px"] for v in per.values())
        clear = sum(v["clear"] * v["px"] for v in per.values()) / max(1, tot)
        night_date = (morning - dt.timedelta(days=1)).isoformat()
        rec = {"orbit": orb, "local": loc.strftime("%Y-%m-%d %H:%M EDT"), "night_date": night_date, "knyc_min_f": tmin,
               "clear": round(clear, 4), "tiles": {k: {"clear": v["clear"], "px": v["px"]} for k, v in per.items()},
               "titles": sorted({g["title"] for g in gs})}
        res["ecostress"].append(rec)
        print(f"B {rec['local']} orbit {orb} KNYC low {tmin} clear {rec['clear']} " + " ".join(f"{k}:{v['clear']}" for k, v in sorted(per.items())))
        save()
    res["ecostress"].sort(key=lambda r: (-r["clear"], -(r["knyc_min_f"] or 0)))


def main():
    temps = knyc()
    part_a(temps); save()
    part_b(temps); save()
    print("A top:"); [print(" ", r["date"], r["id"], r["strict"], r["core"], r["knyc_max_f"]) for r in res["landsat"][:12]]
    print("B top:"); [print(" ", r["local"], r["clear"], r["knyc_min_f"]) for r in res["ecostress"][:12]]


if __name__ == "__main__":
    main()

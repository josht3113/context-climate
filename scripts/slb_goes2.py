#!/usr/bin/env python3
"""Sea & Land Breezes — satellite screen of the ASOS candidate days.

Hourly band 2 frames 11 AM–4 PM EDT for every day in data/slb/candidates.json.
Per frame: interior-island cloud fraction, south strip (south-shore land + near
ocean) cloud fraction, and ocean haze (median reflectance over open ocean).
Writes data/slb/goes2.json and contact sheets (data/slb/sheets2/) for the 14 best.
"""
import concurrent.futures as cf
import datetime as dt
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

import slb_goes as G

OUT = "data/slb"
os.makedirs(f"../{OUT}/sheets2", exist_ok=True)
cands = json.load(open(f"../{OUT}/candidates.json"))
HOURS = list(range(11, 17))
SOUTH = (40.56, 40.68, -73.45, -72.55)
OPEN_OCEAN = (40.46, 40.53, -73.40, -72.40)


def box_vals(img, box):
    m = (G.LT >= box[0]) & (G.LT <= box[1]) & (G.LG >= box[2]) & (G.LG <= box[3])
    v = img[m]
    return v[~np.isnan(v)]


def one(date, hh):
    d = dt.date.fromisoformat(date)
    f = G.goes_file(dt.datetime(d.year, d.month, d.day, hh + 4))
    if not f:
        return date, hh, None
    try:
        return date, hh, G.read_subset(f)
    except Exception as e:  # noqa
        print("  read err", f, e, file=sys.stderr)
        return date, hh, None


frames = {}
jobs = [(c["date"], h) for c in cands for h in HOURS]
with cf.ThreadPoolExecutor(8) as ex:
    for date, hh, img in ex.map(lambda a: one(*a), jobs):
        frames.setdefault(date, {})[hh] = img
        print(date, hh, "ok" if img is not None else "miss", flush=True)

res = []
for c in cands:
    fr = frames.get(c["date"], {})
    rows = []
    for hh in HOURS:
        img = fr.get(hh)
        if img is None:
            rows.append(None); continue
        vi, vs, vo = box_vals(img, G.INTERIOR), box_vals(img, SOUTH), box_vals(img, OPEN_OCEAN)
        rows.append({"h": hh, "interior": float((vi > 0.22).mean()), "south": float((vs > 0.22).mean()),
                     "haze": float(np.median(vo)) if vo.size else None})
    ok = [r for r in rows if r]
    if len(ok) < 4:
        continue
    line = np.mean([r["interior"] for r in ok if 12 <= r["h"] <= 15])
    south = np.mean([r["south"] for r in ok])
    haze = np.median([r["haze"] for r in ok if r["haze"] is not None])
    sc = line - 1.5 * south - 4 * max(0, haze - 0.06)
    res.append({**{k: c[k] for k in ("date", "score", "onset", "aft_kt")}, "line": round(float(line), 3),
                "south": round(float(south), 3), "haze": round(float(haze), 4), "sat_score": round(float(sc), 3), "frames": rows})
res.sort(key=lambda r: -r["sat_score"])
json.dump(res, open(f"../{OUT}/goes2.json", "w"), indent=1)

for r in res[:14]:
    fr = frames[r["date"]]
    w, hgt = G.LG.shape[1], G.LG.shape[0]
    sheet = Image.new("L", (w * 3 + 12, hgt * 2 + 6 + 24), 20)
    dr = ImageDraw.Draw(sheet)
    dr.text((6, 4), f"{r['date']} sat {r['sat_score']} line {r['line']} south {r['south']} haze {r['haze']} onset {r['onset']} aft {r['aft_kt']} kt", fill=230)
    for k, hh in enumerate(HOURS):
        if fr.get(hh) is None:
            continue
        x0 = (k % 3) * (w + 6); y0 = 24 + (k // 3) * (hgt + 6)
        sheet.paste(G.to_img(fr[hh]), (x0, y0))
        dr.text((x0 + 6, y0 + 4), f"{hh}:00 EDT", fill=255)
    sheet.save(f"../{OUT}/sheets2/{r['date'].replace('-', '')}.jpg", quality=86)
    print("sheet", r["date"], r["sat_score"], flush=True)
print("done")

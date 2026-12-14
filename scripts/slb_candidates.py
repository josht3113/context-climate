#!/usr/bin/env python3
"""Sea & Land Breezes tool — find a textbook Long Island sea-breeze day.

1. Screens May–Aug 2018–2025 hourly ASOS (IEM) at ISP (+ FRG, HWV, JFK) for a
   clear, weakly forced day: light morning wind, a southerly shift between
   9 AM and 2 PM EDT that holds through 5 PM at >= 8 kt, no rain, light
   northerly wind the night before (land breeze).
2. For the best-scoring days, reads GOES-East ABI band 2 (0.64 um, CONUS)
   subsets over Long Island from the NOAA open-data buckets and writes a
   contact sheet (11 AM, 1, 3, 5 PM EDT) plus a crude cloud-line score
   (interior-island cloud fraction minus south-ocean cloud fraction).

Outputs: data/slb/candidates.json, data/slb/sheets/YYYYMMDD.jpg
"""
import csv
import datetime as dt
import io
import json
import math
import os
import sys
import time

import numpy as np
import requests

OUT = "data/slb"
os.makedirs(f"{OUT}/sheets", exist_ok=True)
S = requests.Session()
S.headers["User-Agent"] = "contextclimate-slb/1.0"
STATIONS = ["ISP", "FRG", "HWV", "JFK"]
YEARS = range(2018, 2026)


def get(url, **kw):
    for i in range(5):
        try:
            r = S.get(url, timeout=180, **kw)
            if r.status_code == 200:
                return r
            print("  HTTP", r.status_code, url[:140], file=sys.stderr)
        except Exception as e:  # noqa
            print("  err", e, file=sys.stderr)
        time.sleep(4 + 6 * i)
    return None


def fetch_year(y):
    q = "&".join(f"station={s}" for s in STATIONS)
    url = ("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?" + q +
           "&data=tmpf&data=dwpf&data=drct&data=sknt&data=gust&data=skyc1&data=skyc2&data=p01i&data=wxcodes"
           f"&year1={y}&month1=4&day1=30&year2={y}&month2=9&day2=1&tz=America%2FNew_York"
           "&format=onlycomma&latlon=no&missing=M&trace=T&direct=no&report_type=3")
    r = get(url)
    if r is None:
        return []
    rows = list(csv.DictReader(io.StringIO(r.text)))
    print(f"{y}: {len(rows)} rows", flush=True)
    return rows


def num(v):
    try:
        return float(v)
    except Exception:
        return None


# hourly[station][date][hour] = dict
hourly = {s: {} for s in STATIONS}
for y in YEARS:
    for row in fetch_year(y):
        st = row["station"]
        t = dt.datetime.strptime(row["valid"], "%Y-%m-%d %H:%M")
        # routine METARs at :51–:56 → label as the next hour
        if t.minute >= 30:
            t = t.replace(minute=0) + dt.timedelta(hours=1)
        else:
            t = t.replace(minute=0)
        d = t.date().isoformat()
        hourly[st].setdefault(d, {})[t.hour] = {
            "t": num(row["tmpf"]), "td": num(row["dwpf"]), "dir": num(row["drct"]),
            "kt": num(row["sknt"]), "gust": num(row["gust"]), "sky1": row["skyc1"], "sky2": row["skyc2"],
            "p": 0.0 if row["p01i"] in ("M", "T", "") else num(row["p01i"]), "wx": row["wxcodes"],
        }
    time.sleep(2)


def southerly(o):
    return bool(o) and o["dir"] is not None and o["kt"] is not None and 140 <= o["dir"] <= 230 and o["kt"] >= 6


import gzip  # noqa: E402
with gzip.open(f"{OUT}/asos_hourly.json.gz", "wt") as fh:
    json.dump(hourly, fh, separators=(",", ":"))


def northerly_light(o):
    if not o or o["kt"] is None:
        return False
    if o["kt"] <= 3:
        return True
    return o["dir"] is not None and (o["dir"] >= 280 or o["dir"] <= 60) and o["kt"] <= 8


def score_day(st, d):
    H = hourly[st].get(d, {})
    prev = hourly[st].get((dt.date.fromisoformat(d) - dt.timedelta(days=1)).isoformat(), {})
    need = [H.get(h) for h in range(6, 19)]
    if any(o is None for o in need):
        return None
    # no rain / thunder before 7 PM
    if any((o["p"] or 0) > 0 or any(w in (o["wx"] or "") for w in ("RA", "TS", "DZ", "FG")) for o in need):
        return None
    morn = [H[h] for h in range(6, 10)]
    if any(southerly(o) and o["kt"] >= 8 for o in morn):
        return None  # southerly flow already there — synoptic, not a sea breeze
    if any((o["kt"] or 0) > 10 for o in morn):
        return None
    clear_morn = sum(o["sky1"] in ("CLR", "FEW", "M", "") for o in morn)
    if clear_morn < 3:
        return None
    onset = next((h for h in range(9, 15) if southerly(H[h]) and all(southerly(H[k]) for k in range(h, 18))), None)
    if onset is None:
        return None
    aft = [H[h] for h in range(13, 18)]
    aft_kt = np.mean([o["kt"] for o in aft])
    if aft_kt < 8:
        return None
    t_on = H[onset]["t"]
    t_max_after = max(H[h]["t"] for h in range(onset, 18))
    t_max_before = max(H[h]["t"] for h in range(6, onset + 1))
    night = [prev.get(h) for h in (22, 23)] + [H.get(h) for h in range(0, 6)]
    night_ok = sum(northerly_light(o) for o in night if o)
    s = 0.0
    s += 2.0 * (10 - abs(onset - 11)) / 10       # onset near late morning
    s += min(aft_kt, 14) / 7                      # healthy breeze
    s += 1.5 * clear_morn / 4
    s += 1.0 * night_ok / 8                       # land-breeze night
    s += 1.0 if (t_max_after - t_on) <= 3 else 0  # temperature levels off
    s += 0.5 * sum(southerly(hourly["HWV"].get(d, {}).get(h)) for h in range(13, 17)) / 4
    s += 0.5 * sum(southerly(hourly["JFK"].get(d, {}).get(h)) for h in range(13, 17)) / 4
    return {
        "date": d, "score": round(s, 3), "onset": onset, "aft_kt": round(float(aft_kt), 1),
        "t_onset": t_on, "t_max_before": t_max_before, "t_max_after": t_max_after, "night_northerly": night_ok,
        "clear_morn": clear_morn,
    }


cands = []
for d in sorted(hourly["ISP"]):
    m = int(d[5:7])
    if m < 5 or m > 8:
        continue
    r = score_day("ISP", d)
    if r:
        cands.append(r)
cands.sort(key=lambda r: -r["score"])
print(f"{len(cands)} candidate days", flush=True)

# ---------------- GOES band 2 subsets ----------------
import h5py  # noqa: E402
import s3fs  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

fs = s3fs.S3FileSystem(anon=True, default_block_size=1 << 20)
LON0, LON1, LAT0, LAT1, RES = -74.15, -71.80, 40.45, 41.25, 0.006
lons = np.arange(LON0, LON1, RES)
lats = np.arange(LAT1, LAT0, -RES * 0.76)
LG, LT = np.meshgrid(lons, lats)


def latlon_to_xy(lat, lon, lon0, req, rpol, h):
    H = h + req
    e2 = (req ** 2 - rpol ** 2) / req ** 2
    la = np.radians(lat)
    phic = np.arctan((rpol ** 2 / req ** 2) * np.tan(la))
    rc = rpol / np.sqrt(1 - e2 * np.cos(phic) ** 2)
    dl = np.radians(lon - lon0)
    sx = H - rc * np.cos(phic) * np.cos(dl)
    sy = -rc * np.cos(phic) * np.sin(dl)
    sz = rc * np.sin(phic)
    y = np.arctan(sz / sx)
    x = np.arcsin(-sy / np.sqrt(sx ** 2 + sy ** 2 + sz ** 2))
    return x, y


def goes_file(when_utc):
    sat = "goes16" if when_utc < dt.datetime(2025, 4, 7, 15) else "goes19"
    doy = when_utc.timetuple().tm_yday
    pre = f"noaa-{sat}/ABI-L2-CMIPC/{when_utc.year}/{doy:03d}/{when_utc.hour:02d}/"
    try:
        files = [f for f in fs.ls(pre) if "M6C02" in f or "M3C02" in f]
    except Exception as e:  # noqa
        print("  ls err", pre, e, file=sys.stderr)
        return None
    best, bd = None, 1e9
    for f in files:
        s = f.split("_s")[1][:13]  # YYYYDDDHHMMSS
        t = dt.datetime.strptime(s[:11], "%Y%j%H%M")
        dd = abs((t - when_utc).total_seconds())
        if dd < bd:
            best, bd = f, dd
    return best


def read_subset(path):
    with fs.open(path, "rb", block_size=1 << 20, cache_type="bytes") as fh, h5py.File(fh, "r") as f:
        p = f["goes_imager_projection"].attrs
        lon0 = float(p["longitude_of_projection_origin"][0])
        req = float(p["semi_major_axis"][0]); rpol = float(p["semi_minor_axis"][0]); h = float(p["perspective_point_height"][0])
        xv, yv = f["x"], f["y"]
        xs = xv[:] * xv.attrs["scale_factor"][0] + xv.attrs["add_offset"][0]
        ys = yv[:] * yv.attrs["scale_factor"][0] + yv.attrs["add_offset"][0]
        X, Y = latlon_to_xy(LT, LG, lon0, req, rpol, h)
        ci = (X - xs[0]) / (xs[1] - xs[0]); ri = (Y - ys[0]) / (ys[1] - ys[0])
        c0, c1 = int(np.floor(ci.min())) - 2, int(np.ceil(ci.max())) + 3
        r0, r1 = int(np.floor(ri.min())) - 2, int(np.ceil(ri.max())) + 3
        v = f["CMI"]
        raw = v[r0:r1, c0:c1].astype(np.float32)
        fill = v.attrs.get("_FillValue", [None])[0]
        a = raw * v.attrs["scale_factor"][0] + v.attrs["add_offset"][0]
        if fill is not None:
            a[raw == fill] = np.nan
        # bilinear
        cc = ci - c0; rr = ri - r0
        c_ = np.clip(np.floor(cc).astype(int), 0, a.shape[1] - 2); r_ = np.clip(np.floor(rr).astype(int), 0, a.shape[0] - 2)
        fc = cc - c_; fr = rr - r_
        out = (a[r_, c_] * (1 - fc) * (1 - fr) + a[r_, c_ + 1] * fc * (1 - fr) +
               a[r_ + 1, c_] * (1 - fc) * fr + a[r_ + 1, c_ + 1] * fc * fr)
        return out


def to_img(refl):
    g = np.clip(np.nan_to_num(refl), 0, 1.2) ** 0.55
    return Image.fromarray((np.clip(g, 0, 1) * 255).astype(np.uint8))


# boxes (lat0, lat1, lon0, lon1)
INTERIOR = (40.78, 40.90, -73.35, -72.70)
OCEAN = (40.52, 40.60, -73.40, -72.60)


def frac(img, box, thr=0.22):
    m = (LT >= box[0]) & (LT <= box[1]) & (LG >= box[2]) & (LG <= box[3])
    v = img[m]
    v = v[~np.isnan(v)]
    return float((v > thr).mean()) if v.size else None


TOP = int(os.environ.get("SLB_TOP", "24"))
for c in cands[:TOP]:
    d = dt.date.fromisoformat(c["date"])
    tiles, scores = [], []
    for hh in (11, 13, 15, 17):
        when = dt.datetime(d.year, d.month, d.day, hh + 4)  # EDT → UTC
        f = goes_file(when)
        if not f:
            tiles.append(None); continue
        try:
            img = read_subset(f)
        except Exception as e:  # noqa
            print("  read err", f, e, file=sys.stderr); tiles.append(None); continue
        tiles.append(img)
        if hh in (13, 15):
            fi, fo = frac(img, INTERIOR), frac(img, OCEAN)
            if fi is not None and fo is not None:
                scores.append(fi - fo)
    c["cloud_line"] = round(float(np.mean(scores)), 3) if scores else None
    c["isp"] = {str(h): hourly["ISP"][c["date"]].get(h) for h in range(24)}
    w, hgt = LG.shape[1], LG.shape[0]
    sheet = Image.new("L", (w * 2 + 6, hgt * 2 + 6 + 24), 20)
    dr = ImageDraw.Draw(sheet)
    dr.text((6, 4), f"{c['date']}  score {c['score']}  cloud_line {c['cloud_line']}  onset {c['onset']}:00  aft {c['aft_kt']} kt", fill=230)
    for k, t in enumerate(tiles):
        if t is None:
            continue
        x0 = (k % 2) * (w + 6); y0 = 24 + (k // 2) * (hgt + 6)
        sheet.paste(to_img(t), (x0, y0))
        dr.text((x0 + 6, y0 + 4), f"{(11, 13, 15, 17)[k]}:00 EDT", fill=255)
    sheet.save(f"{OUT}/sheets/{c['date'].replace('-', '')}.jpg", quality=88)
    print(c["date"], c["score"], c["cloud_line"], flush=True)

json.dump(cands[:80], open(f"{OUT}/candidates.json", "w"), indent=1)
print("done")

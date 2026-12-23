#!/usr/bin/env python3
"""Long Island from Space — MODIS NDVI (MOD13Q1, 250 m, 16-day) for the island and sites.

Uses the ORNL DAAC MODIS subset web service. Two subsets cover Long Island; pixels are
kept where they fall inside the island outline and are land (summer NDVI > 0.1).
Only pixels the product marks good or marginal (pixel reliability 0 or 1) are averaged.
Writes data/lifs/ndvi/ndvi.json (updated after every chunk).
"""
import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
sys.path.insert(0, os.path.dirname(__file__))
from lifs_common import CFG, SITES, in_poly

OUT = "data/lifs/ndvi"; os.makedirs(OUT, exist_ok=True)
API = "https://modis.ornl.gov/rst/api/v1/MOD13Q1"
S = requests.Session(); S.headers.update({"Accept": "application/json", "User-Agent": "contextclimate-lifs/1.0"})
R = 6371007.181
SUBS = [("west", 40.80, -73.38, 22, 55), ("east", 40.93, -72.42, 27, 52)]
NL = [0]


def log(*a): print(*a, flush=True)


def get(path, **params):
    for i in range(6):
        try:
            r = S.get(API + path, params=params, timeout=300)
            if r.status_code == 200:
                return r.json()
            if NL[0] < 15:
                NL[0] += 1; log("HTTP", r.status_code, r.url[:200], r.text[:200])
            if r.status_code in (400, 404): return None
        except Exception as e:
            if NL[0] < 15: NL[0] += 1; log("ERR", repr(e)[:200])
        time.sleep(5 + 10 * i)
    return None


if os.path.exists(OUT + "/ndvi.json") and len(json.load(open(OUT + "/ndvi.json"))["series"]) > 500 and not CFG.get("ndvi_rerun"):
    log("ndvi.json already complete"); sys.exit(0)
dates = get("/dates", latitude=40.8, longitude=-73.0)
if not dates: log("no dates"); sys.exit(1)
dates = [d for d in dates["dates"] if int(d["calendar_date"][:4]) >= CFG.get("ndvi_first_year", 2000)]
log("dates", len(dates), dates[0], dates[-1])
chunks = [dates[i:i + 10] for i in range(0, len(dates), 10)]
geo = {}


def chunk(sub, band, ch):
    name, lat, lon, ab, lr = sub
    j = get("/subset", latitude=lat, longitude=lon, band=band, startDate=ch[0]["modis_date"],
            endDate=ch[-1]["modis_date"], kmAboveBelow=ab, kmLeftRight=lr)
    if not j or "subset" not in j: return None
    nr, nc = int(j["nrows"]), int(j["ncols"])
    if name not in geo:
        cs = float(j["cellsize"]); xll = float(j["xllcorner"]); yll = float(j["yllcorner"])
        y = yll + (nr - 0.5 - np.arange(nr)) * cs; x = xll + (np.arange(nc) + 0.5) * cs
        la = np.degrees(y / R)[:, None] * np.ones((1, nc))
        lo = np.degrees(x[None, :] / (R * np.cos(np.radians(la))))
        geo[name] = (la, lo); log(name, nr, nc, "lat", la.min(), la.max(), "lon", lo.min(), lo.max(), "scale", j.get("scale"))
    return {s["calendar_date"]: np.array(s["data"], np.float32).reshape(nr, nc) for s in j["subset"]}


res = {}   # date -> {sub: (ndvi, rel)}
def work(args):
    sub, ch = args
    a = chunk(sub, "250m_16_days_NDVI", ch); b = chunk(sub, "250m_16_days_pixel_reliability", ch)
    return sub[0], a, b


jobs = [(s, c) for c in chunks for s in SUBS]
t0 = time.time(); summer = {s[0]: [] for s in SUBS}; series = []
SITE_HALF = (0.083, 0.036)   # ~14 x 8 km


def flush():
    out = []
    for d in sorted(res):
        if len(res[d]) < len(SUBS): continue
        row = {"date": d}
        tot = 0.0; n = 0; npx = 0; site_v = {}
        for name in res[d]:
            nd, rl = res[d][name]; la, lo = geo[name]
            lm = landmask.get(name)
            if lm is None: continue
            good = lm & (rl >= 0) & (rl <= 1) & (nd > -2000)
            tot += float(nd[good].sum()); n += int(good.sum()); npx += int(lm.sum())
            for sid, _, slat, slon in SITES:
                m = good & (abs(la - slat) < SITE_HALF[1]) & (abs(lo - slon) < SITE_HALF[0]) & ~water.get(name, np.zeros_like(lm))
                if m.sum() >= 30:
                    v = site_v.setdefault(sid, [0.0, 0]); v[0] += float(nd[m].sum()); v[1] += int(m.sum())
        if n: row["island"] = round(tot / n * 1e-4, 4); row["frac"] = round(n / max(1, npx), 3)
        row["sites"] = {k: round(v[0] / v[1] * 1e-4, 4) for k, v in site_v.items()}
        out.append(row)
    json.dump({"source": "MOD13Q1 v6.1 (ORNL DAAC subset service), 250 m, 16-day", "series": out}, open(OUT + "/ndvi.json", "w"))


landmask = {}; water = {}
# Pass 1: summers of a few years to build the land masks, then everything.
first = [j for j in jobs if j[1][0]["calendar_date"][:4] in ("2018", "2019", "2020")]
rest = [j for j in jobs if j not in first]
for batch in (first, rest):
    with ThreadPoolExecutor(3) as ex:
        for k, (name, a, b) in enumerate(ex.map(work, batch)):
            if not a or not b: log("chunk failed", name); continue
            for d in a:
                if d in b: res.setdefault(d, {})[name] = (a[d], b[d])
            if k % 6 == 0:
                log("chunks", k, len(batch), int(time.time() - t0), "s")
                if landmask: flush()
    if not landmask:
        for name in geo:
            st = [res[d][name][0] for d in res if name in res[d] and d[5:7] in ("07", "08")]
            if not st: continue
            med = np.median(np.stack(st), axis=0) * 1e-4
            la, lo = geo[name]
            water[name] = med <= 0.1
            landmask[name] = (med > 0.1) & in_poly(lo, la)
            log(name, "land px", int(landmask[name].sum()))
    flush()
if not os.path.exists(OUT + "/ndvi.json"): sys.exit(1)

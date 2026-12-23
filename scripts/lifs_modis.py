#!/usr/bin/env python3
"""Long Island from Space — MODIS Terra true-color scan.

1. Scores every Terra day since 2000-02-24 over the island frame from half-resolution
   GIBS corrected-reflectance images (true color + bands 7-2-1): cloud fraction, snow
   fraction, missing data and sharpness (a proxy for near-nadir, haze-free views).
2. Ranks the clearest, sharpest days per half-month and writes contact sheets.
3. Fetches the picked days at native 250 m as masters.
Outputs go to data/lifs/modis/.
"""
import csv, datetime as dt, io, json, os, sys, time, traceback
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, cv2
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))
from lifs_common import CFG, LON0, LON1, LAT0, LAT1, LI_POLY

OUT = "data/lifs/modis"; TMP = "/tmp/lifs_modis"
os.makedirs(OUT + "/sheets", exist_ok=True); os.makedirs(OUT + "/final", exist_ok=True)
os.makedirs(TMP, exist_ok=True)
RES = 360 / 163840
ix0 = round((LON0 + 180) / RES); ix1 = round((LON1 + 180) / RES)
iy0 = round((90 - LAT1) / RES); iy1 = round((90 - LAT0) / RES)
W = (ix1 - ix0) // 2 * 2; H = (iy1 - iy0) // 2 * 2
BX0 = ix0 * RES - 180; BX1 = BX0 + W * RES; BY1 = 90 - iy0 * RES; BY0 = BY1 - H * RES
W2, H2 = W // 2, H // 2
TC = "MODIS_Terra_CorrectedReflectance_TrueColor"
B721 = "MODIS_Terra_CorrectedReflectance_Bands721"
S = requests.Session(); S.headers["User-Agent"] = "contextclimate-lifs/1.0"
ad = requests.adapters.HTTPAdapter(pool_connections=32, pool_maxsize=32); S.mount("https://", ad)
MODE = {"m": "wms"}; NLOG = [0]


def log(*a):
    print(*a, flush=True)


def url(layer, date, w, h, fmt):
    if MODE["m"] == "wms":
        return ("https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1"
                f"&LAYERS={layer}&STYLES=&SRS=EPSG:4326&BBOX={BX0:.10f},{BY0:.10f},{BX1:.10f},{BY1:.10f}"
                f"&WIDTH={w}&HEIGHT={h}&FORMAT=image/{fmt}&TIME={date}")
    return ("https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot"
            f"&TIME={date}&BBOX={BY0:.10f},{BX0:.10f},{BY1:.10f},{BX1:.10f}&CRS=EPSG:4326"
            f"&LAYERS={layer}&FORMAT=image/{fmt}&WIDTH={w}&HEIGHT={h}")


def fetch(layer, date, w, h, fmt="jpeg"):
    for i in range(5):
        try:
            r = S.get(url(layer, date, w, h, fmt), timeout=90)
            if r.status_code == 200 and r.headers.get("content-type", "").startswith("image"):
                return r.content
            if NLOG[0] < 12:
                NLOG[0] += 1; log("BAD", r.status_code, r.headers.get("content-type"), r.text[:200].replace("\n", " "))
            if r.status_code in (400, 404):
                return None
        except Exception as e:
            if NLOG[0] < 12:
                NLOG[0] += 1; log("ERR", repr(e)[:200])
        time.sleep(2 + 3 * i)
    return None


def dec(b):
    a = cv2.imdecode(np.frombuffer(b, np.uint8), cv2.IMREAD_COLOR)
    return None if a is None else a[:, :, ::-1]  # RGB


# ---- connectivity / mode check
t = fetch(TC, "2021-07-10", W2, H2)
if t is None:
    MODE["m"] = "wvs"; t = fetch(TC, "2021-07-10", W2, H2)
    if t is None:
        log("No imagery service reachable"); sys.exit(1)
log("mode", MODE["m"], "native", W, H, "bbox", BX0, BY0, BX1, BY1)

lons = BX0 + (np.arange(W2) + 0.5) * (BX1 - BX0) / W2
lats = BY1 - (np.arange(H2) + 0.5) * (BY1 - BY0) / H2
poly = np.array([[(x - BX0) / (BX1 - BX0) * W2, (BY1 - y) / (BY1 - BY0) * H2] for x, y in LI_POLY], np.int32)
POLY = np.zeros((H2, W2), np.uint8); cv2.fillPoly(POLY, [poly], 1)

SCORES = OUT + "/scores.csv"
FIELDS = ["date", "nodata", "cloud_frame", "cloud_li", "snow_li", "sharp", "haze", "green"]


def scan():
    # ---- land mask from summer near-infrared (band 2 = green channel of 7-2-1)
    days = []
    for y in range(2016, 2022):
        d = dt.date(y, 6, 20)
        while d <= dt.date(y, 8, 31):
            days.append(d.isoformat()); d += dt.timedelta(days=2)
    def nir(d):
        b = fetch(B721, d, W2, H2); a = dec(b) if b else None
        return None if a is None else a[:, :, 1]
    with ThreadPoolExecutor(10) as ex:
        st = [a for a in ex.map(nir, days) if a is not None]
    log("mask days", len(st))
    p25 = np.percentile(np.stack(st), 25, axis=0)
    land = p25 > 70; water = p25 < 35
    li = land & (POLY > 0)
    log("land px", int(land.sum()), "LI px", int(li.sum()), "water px", int(water.sum()))
    m = np.zeros((H2, W2), np.uint8); m[land] = 120; m[li] = 255
    cv2.imwrite(OUT + "/mask.png", m); np.save(TMP + "/li.npy", li)
    cv2.imwrite(OUT + "/nir_p25.jpg", p25.astype(np.uint8))
    nli = max(1, int(li.sum()))

    def one(d):
        try:
            bt = fetch(TC, d, W2, H2); bs = fetch(B721, d, W2, H2)
            if not bt or not bs:
                return None
            tc = dec(bt); s = dec(bs)
            if tc is None or s is None:
                return None
            open(f"{TMP}/{d}.jpg", "wb").write(bt)
            ti = tc.astype(np.int16); si = s.astype(np.int16)
            nod = float(((ti.sum(2) < 8) | (si.sum(2) < 4) & land).mean())
            cl = si.min(2) > 140
            sn = (si[:, :, 0] < 110) & (si[:, :, 1] > 120) & (si[:, :, 2] > 120) & (si[:, :, 1] - si[:, :, 0] > 50)
            g = cv2.cvtColor(tc, cv2.COLOR_RGB2GRAY)
            lap = cv2.Laplacian(g, cv2.CV_32F)
            sharp = float(lap[li].var())
            haze = float(ti.min(2)[water].mean())
            gi = (si[:, :, 1] - si[:, :, 2]) / np.maximum(1, si[:, :, 1] + si[:, :, 2])
            return dict(date=d, nodata=round(nod, 4), cloud_frame=round(float(cl.mean()), 4),
                        cloud_li=round(float(cl[li].sum()) / nli, 4), snow_li=round(float(sn[li].sum()) / nli, 4),
                        sharp=round(sharp, 1), haze=round(haze, 1), green=round(float(gi[li].mean()), 3))
        except Exception:
            traceback.print_exc(); return None

    d = dt.date(2000, 2, 24); end = dt.date.today() - dt.timedelta(days=2); all_days = []
    while d <= end:
        all_days.append(d.isoformat()); d += dt.timedelta(days=1)
    rows = []; t0 = time.time()
    with ThreadPoolExecutor(12) as ex:
        for i, r in enumerate(ex.map(one, all_days)):
            if r: rows.append(r)
            if i % 500 == 0: log("scan", i, len(all_days), len(rows), int(time.time() - t0), "s")
    if len(rows) < 5000:
        log("Too few scored days:", len(rows)); sys.exit(1)
    with open(SCORES, "w", newline="") as f:
        w = csv.DictWriter(f, FIELDS); w.writeheader(); w.writerows(rows)
    return rows


if os.path.exists(SCORES) and not CFG.get("modis_rescan"):
    rows = [{k: (v if k == "date" else float(v)) for k, v in r.items()} for r in csv.DictReader(open(SCORES))]
    log("loaded scores", len(rows)); have_thumbs = False
else:
    rows = scan(); have_thumbs = True


def period(d):
    m, day = int(d[5:7]), int(d[8:10]); return (m - 1) * 2 + (0 if day <= 15 else 1)


MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
def pname(p): return f"{MON[p // 2]} {'1-15' if p % 2 == 0 else '16-end'}"

good = [r for r in rows if r["nodata"] < 0.002]
cands = {}
for p in range(24):
    pr = [r for r in good if period(r["date"]) == p and r["snow_li"] < 0.03]
    pr = [r for r in pr if r["cloud_li"] < 0.01 and r["cloud_frame"] < 0.01] or pr
    pr.sort(key=lambda r: r["haze"])            # darkest open water = least haze and thin cloud
    top = pr[:12]
    top.sort(key=lambda r: -r["sharp"])
    cands[p] = top[:8]
snow = [r for r in good if r["cloud_li"] < 0.05 and r["cloud_frame"] < 0.25 and r["snow_li"] > 0.3]
snow.sort(key=lambda r: -(r["snow_li"] * 1000 + r["sharp"] / 50))
snow = snow[:16]
json.dump({"periods": {pname(p): cands[p] for p in range(24)}, "snow": snow,
           "grid": {"w": W, "h": H, "bbox": [BX0, BY0, BX1, BY1]}}, open(OUT + "/candidates.json", "w"), indent=1)

try:
    FONT = ImageFont.load_default(size=15)
except TypeError:
    FONT = ImageFont.load_default()


def thumb(d, w, h):
    p = f"{TMP}/{d}.jpg"
    if os.path.exists(p):
        im = Image.open(p).convert("RGB")
    else:
        b = fetch(TC, d, W2, H2)
        if not b: return Image.new("RGB", (w, h))
        im = Image.open(io.BytesIO(b)).convert("RGB")
    return im.resize((w, h), Image.LANCZOS)


def sheet(items, cols, tw, th, path, labeler):
    n = len(items); rws = (n + cols - 1) // cols
    sh = Image.new("RGB", (cols * tw, rws * (th + 20)), (20, 20, 20)); dr = ImageDraw.Draw(sh)
    for i, r in enumerate(items):
        x, y = (i % cols) * tw, (i // cols) * (th + 20)
        sh.paste(thumb(r["date"], tw, th), (x, y + 20)); dr.text((x + 4, y + 2), labeler(r), fill=(255, 255, 255), font=FONT)
    sh.save(path, quality=85)


lab = lambda r: f"{r['date']} cl{r['cloud_li']*100:.0f}/{r['cloud_frame']*100:.0f} sh{r['sharp']:.0f} hz{r['haze']:.0f}"
for p in range(24):
    if cands[p]: sheet(cands[p], 2, W2, H2, f"{OUT}/sheets/p{p:02d}.jpg", lab)
if snow: sheet(snow, 2, W2, H2, f"{OUT}/sheets/snow.jpg", lambda r: lab(r) + f" sn{r['snow_li']*100:.0f}")
tops = [dict(cands[p][0], _p=p) for p in range(24) if cands[p]]
sheet(tops, 3, 364, 167, f"{OUT}/sheets/top.jpg", lambda r: f"{pname(r['_p'])}: {r['date']}")

# ---- masters at native resolution
picks = {pname(p): cands[p][0]["date"] for p in range(24) if cands[p]}
picks.update(CFG.get("modis_picks") or {})
sn_picks = CFG.get("modis_snow_picks") or [r["date"] for r in snow[:1]]
want = sorted(set(picks.values()) | set(sn_picks) | set(CFG.get("modis_extra") or []))
done = []
for d in want:
    fp = f"{OUT}/final/{d}.jpg"
    if os.path.exists(fp): done.append(d); continue
    b = fetch(TC, d, W, H, "png")
    if not b: log("final failed", d); continue
    Image.open(io.BytesIO(b)).convert("RGB").save(fp, quality=95, subsampling=0); done.append(d)
json.dump({"picks": picks, "snow": sn_picks, "done": done}, open(OUT + "/picks.json", "w"), indent=1)
log("finals", len(done), "of", len(want))

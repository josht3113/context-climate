#!/usr/bin/env python3
"""Long Island from Space — Sentinel-2 L2A scan for the zoom sites.

For each site: searches Earth Search (AWS open data), scores every acquisition over the
site box from the 20 m scene classification (cloud, shadow, snow, valid), ranks the
clearest per seasonal stop, writes contact sheets and 10 m true-color masters.
Outputs go to data/lifs/s2/.
"""
import datetime as dt, json, os, sys, time, traceback
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import rasterio
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from pyproj import Transformer
from pystac_client import Client
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))
from lifs_common import CFG, SITES, SITE_W_M, SITE_H_M

OUT = "data/lifs/s2"
os.makedirs(OUT + "/sheets", exist_ok=True); os.makedirs(OUT + "/final", exist_ok=True)
ENV = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", AWS_NO_SIGN_REQUEST="YES",
           CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="2",
           GDAL_HTTP_TIMEOUT="60", VSI_CACHE="TRUE")
T = Transformer.from_crs("EPSG:4326", "EPSG:32618", always_xy=True)
TI = Transformer.from_crs("EPSG:32618", "EPSG:4326", always_xy=True)
# (label, (m,d) start, (m,d) end)
STOPS = [("Jan", (1, 1), (1, 31)), ("Feb", (2, 1), (2, 29)), ("Mar", (3, 1), (3, 31)), ("Apr", (4, 10), (4, 30)),
         ("May", (5, 5), (5, 25)), ("Jun", (6, 1), (6, 30)), ("Jul", (7, 1), (7, 31)), ("Aug", (8, 1), (8, 31)),
         ("Sep", (9, 1), (9, 30)), ("Oct", (10, 8), (10, 22)), ("Peak fall", (10, 25), (11, 8)),
         ("Nov", (11, 12), (11, 30)), ("Dec", (12, 1), (12, 31))]


def log(*a): print(*a, flush=True)


def grid(lat, lon, res):
    cx, cy = T.transform(lon, lat)
    x0 = round((cx - SITE_W_M / 2) / 60) * 60; y1 = round((cy + SITE_H_M / 2) / 60) * 60
    return from_origin(x0, y1, res, res), int(SITE_W_M / res), int(SITE_H_M / res), (x0, y1)


def read(href, tr, w, h, resampling, bands=None):
    with rasterio.Env(**ENV):
        with rasterio.open(href) as src:
            with WarpedVRT(src, crs="EPSG:32618", transform=tr, width=w, height=h, resampling=resampling) as v:
                return v.read(bands) if bands else v.read()


def mosaic(hrefs, tr, w, h, resampling, nb):
    out = np.zeros((nb, h, w), np.uint8)
    for hf in hrefs:
        try:
            a = read(hf, tr, w, h, resampling)
        except Exception as e:
            log("read fail", hf[-60:], repr(e)[:120]); continue
        if a.shape[0] != nb: a = a[:nb]
        fill = (out.max(0) == 0) & (a.max(0) > 0)
        out[:, fill] = a[:, fill]
    return out


cat = Client.open("https://earth-search.aws.element84.com/v1")
try:
    FONT = ImageFont.load_default(size=15)
except TypeError:
    FONT = ImageFont.load_default()
manifest = {}
for sid, name, lat, lon in SITES:
    try:
        sp = f"{OUT}/{sid}_scores.json"
        tr20, w20, h20, (x0, y1) = grid(lat, lon, 20)
        tr10, w10, h10, _ = grid(lat, lon, 10)
        lo0, la0 = TI.transform(x0, y1 - SITE_H_M); lo1, la1 = TI.transform(x0 + SITE_W_M, y1)
        bbox = [min(lo0, lo1), min(la0, la1), max(lo0, lo1), max(la0, la1)]
        if os.path.exists(sp) and not CFG.get("s2_rescan"):
            sc = json.load(open(sp))
        else:
            items = list(cat.search(collections=["sentinel-2-l2a"], bbox=bbox, datetime="2016-01-01/..",
                                    query={"eo:cloud_cover": {"lt": 70}}, max_items=6000).items())
            log(sid, "items", len(items))
            groups = {}
            for it in items:
                d = it.datetime.date().isoformat()
                if "scl" not in it.assets or "visual" not in it.assets: continue
                if not it.assets["scl"].href.endswith(".tif"): continue
                g = groups.setdefault(d, {"scl": [], "vis": [], "cc": []})
                g["scl"].append(it.assets["scl"].href); g["vis"].append(it.assets["visual"].href)
                g["cc"].append(it.properties.get("eo:cloud_cover", 100))

            def score(kv):
                d, g = kv
                try:
                    s = mosaic(g["scl"], tr20, w20, h20, Resampling.nearest, 1)[0]
                    n = s.size
                    return dict(date=d, valid=round(float((s > 0).sum()) / n, 4),
                                cloud=round(float(np.isin(s, (8, 9, 10)).sum()) / n, 4),
                                shadow=round(float((s == 3).sum()) / n, 4), snow=round(float((s == 11).sum()) / n, 4),
                                dark=round(float((s == 2).sum()) / n, 4), cc=round(float(min(g["cc"])), 1), vis=g["vis"])
                except Exception:
                    traceback.print_exc(); return None
            with ThreadPoolExecutor(16) as ex:
                sc = [r for r in ex.map(score, sorted(groups.items())) if r]
            json.dump(sc, open(sp, "w"))
        log(sid, "scored", len(sc))
        ok = [r for r in sc if r["valid"] >= 0.995]
        def md(r): return (int(r["date"][5:7]), int(r["date"][8:10]))
        cands = {}
        for lab, a, b in STOPS:
            pr = [r for r in ok if a <= md(r) <= b and r["snow"] < 0.02]
            pr.sort(key=lambda r: (round(r["cloud"] + r["shadow"], 2), r["cc"], -int(r["date"][:4])))
            cands[lab] = pr[:3]
        sn = [r for r in ok if r["cloud"] + r["shadow"] < 0.08 and r["snow"] > 0.25]
        sn.sort(key=lambda r: -r["snow"]); cands["Snow"] = sn[:3]
        # contact sheets (1/3 resolution)
        tw, th = w10 // 3, h10 // 3
        tr30, _, _, _ = grid(lat, lon, 30)
        labs = [s[0] for s in STOPS] + ["Snow"]
        for k, part in enumerate((labs[:7], labs[7:])):
            sh = Image.new("RGB", (3 * tw, len(part) * (th + 20)), (20, 20, 20)); dr = ImageDraw.Draw(sh)
            for i, lab in enumerate(part):
                for j, r in enumerate(cands.get(lab, [])):
                    a = mosaic(r["vis"], tr30, tw, th, Resampling.average, 3)
                    sh.paste(Image.fromarray(np.moveaxis(a, 0, 2)), (j * tw, i * (th + 20) + 20))
                    dr.text((j * tw + 4, i * (th + 20) + 2),
                            f"{lab}: {r['date']} cl{r['cloud']*100:.0f} sh{r['shadow']*100:.0f} cc{r['cc']:.0f} sn{r['snow']*100:.0f}",
                            fill=(255, 255, 255), font=FONT)
            sh.save(f"{OUT}/sheets/{sid}_{k+1}.jpg", quality=85)
        # masters
        ov = (CFG.get("s2_picks") or {}).get(sid, {})
        bydate = {r["date"]: r for r in sc}
        picks = {}
        for lab in labs:
            d = ov.get(lab) or (cands[lab][0]["date"] if cands.get(lab) else None)
            if not d or d not in bydate: continue
            picks[lab] = d
            fp = f"{OUT}/final/{sid}_{d}.jpg"
            if os.path.exists(fp): continue
            a = mosaic(bydate[d]["vis"], tr10, w10, h10, Resampling.bilinear, 3)
            Image.fromarray(np.moveaxis(a, 0, 2)).save(fp, quality=93, subsampling=0)
        manifest[sid] = {"name": name, "bbox": bbox, "utm": [x0, y1 - SITE_H_M, x0 + SITE_W_M, y1], "picks": picks,
                         "cands": {k: [{x: r[x] for x in ("date", "cloud", "shadow", "snow", "cc")} for r in v] for k, v in cands.items()}}
        json.dump(manifest, open(OUT + "/manifest.json", "w"), indent=1)
        log(sid, "done", picks)
    except Exception:
        traceback.print_exc()
if not manifest: sys.exit(1)

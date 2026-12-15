#!/usr/bin/env python3
"""Sand Dunes & Cross-Bedding — fetch the Walking Dunes (Napeague, NY) data.

Writes small, clipped products to data/dunes/ (processed into public/ assets later):
  * ortho_<year>.jpg  NYS orthoimagery (NYSDOP + 1994-98 NAPP) for the bbox, ~1 m/px
  * dem_<tag>.npz     bare-earth DEMs clipped to the bbox on a common UTM 18N 1 m grid
                      (USGS 3DEP 1 m DEM projects via the TNM API, and NOAA Digital
                      Coast DEMs on the public S3 bucket)
  * wind_hto.json     East Hampton (KHTO) routine hourly wind, IEM ASOS, all years
  * manifest.json     what was found, with sources
Every source is tried independently; failures are logged, not fatal.
"""
import io
import json
import os
import sys
import time
import traceback

import numpy as np
import requests

OUT = "data/dunes"
os.makedirs(OUT, exist_ok=True)
S = requests.Session(); S.headers["User-Agent"] = "contextclimate-dunes/1.0"

# Walking Dunes, Hither Hills SP (generous box)
LAT0, LAT1, LON0, LON1 = 40.995, 41.024, -72.052, -72.008
MAN = {"bbox": [LON0, LAT0, LON1, LAT1], "orthos": {}, "dems": {}, "wind": None, "log": []}


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s, flush=True); MAN["log"].append(s)


def get(url, **kw):
    for i in range(4):
        try:
            r = S.get(url, timeout=120, **kw)
            if r.status_code == 200:
                return r
            log("HTTP", r.status_code, url[:160])
            if r.status_code in (400, 403, 404):
                return None
        except Exception as e:  # noqa
            log("ERR", e, url[:160])
        time.sleep(3 * (i + 1))
    return None


# ---------------------------------------------------------------- UTM grid
from pyproj import Transformer  # noqa: E402
T = Transformer.from_crs("EPSG:4326", "EPSG:26918", always_xy=True)
xs, ys = T.transform([LON0, LON1, LON0, LON1], [LAT0, LAT0, LAT1, LAT1])
X0, X1 = int(min(xs)) // 2 * 2, int(max(xs)) // 2 * 2 + 2
Y0, Y1 = int(min(ys)) // 2 * 2, int(max(ys)) // 2 * 2 + 2
RES = 1.0
NX, NY = int((X1 - X0) / RES), int((Y1 - Y0) / RES)
MAN["grid"] = {"crs": "EPSG:26918", "x0": X0, "y1": Y1, "res": RES, "nx": NX, "ny": NY}
log("grid", NX, NY, X0, Y0, X1, Y1)


# ---------------------------------------------------------------- orthos
def orthos():
    base = "https://orthos.its.ny.gov/arcgis/rest/services/wms/"
    names = ["napp"] + [str(y) for y in range(2000, 2026)] + ["Latest"]
    for nm in names:
        url = (f"{base}{nm}/MapServer/export?bbox={X0},{Y0},{X1},{Y1}&bboxSR=26918&imageSR=26918"
               f"&size={min(NX,2400)},{int(min(NX,2400)*NY/NX)}&format=jpg&transparent=false&f=image")
        r = get(url)
        if r is None or not r.headers.get("content-type", "").startswith("image"):
            log("ortho", nm, "none"); continue
        from PIL import Image
        im = Image.open(io.BytesIO(r.content)).convert("RGB")
        a = np.asarray(im, dtype=np.float32)
        sd = float(a.std()); blank = float(((a > 250).all(2) | (a < 5).all(2)).mean())
        log("ortho", nm, im.size, "std", round(sd, 1), "blank", round(blank, 3))
        if sd < 8 or blank > 0.4:
            continue
        fn = f"ortho_{nm}.jpg"; im.save(os.path.join(OUT, fn), quality=88)
        MAN["orthos"][nm] = {"file": fn, "service": f"{base}{nm}/MapServer", "std": sd, "blank": blank}


# ---------------------------------------------------------------- DEM helpers
def clip_to_grid(paths, tag, src):
    import rasterio
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import from_origin
    dst = np.full((NY, NX), np.nan, np.float32)
    tr = from_origin(X0, Y1, RES, RES)
    for p in paths:
        try:
            with rasterio.open(p) as ds:
                tmp = np.full((NY, NX), np.nan, np.float32)
                reproject(rasterio.band(ds, 1), tmp, dst_transform=tr, dst_crs="EPSG:26918",
                          resampling=Resampling.bilinear, dst_nodata=np.nan)
                m = np.isfinite(tmp) & (tmp > -50) & (tmp < 200)
                dst[m & ~np.isfinite(dst)] = tmp[m & ~np.isfinite(dst)]
        except Exception as e:  # noqa
            log("clip err", p, e)
    cov = float(np.isfinite(dst).mean())
    log("dem", tag, "coverage", round(cov, 3))
    if cov < 0.3:
        return
    q = np.where(np.isfinite(dst), np.round(dst * 100), -32768).astype(np.int16)
    np.savez_compressed(os.path.join(OUT, f"dem_{tag}.npz"), cm=q)
    MAN["dems"][tag] = {"file": f"dem_{tag}.npz", "coverage": cov, "source": src,
                        "min": float(np.nanmin(dst)), "max": float(np.nanmax(dst))}


def tnm():
    """USGS 3DEP 1 m DEM tiles (one per project) via The National Map API."""
    api = "https://tnmaccess.nationalmap.gov/api/v1/products"
    for ds in ["Digital Elevation Model (DEM) 1 meter"]:
        r = get(api, params={"datasets": ds, "bbox": f"{LON0},{LAT0},{LON1},{LAT1}", "max": 100, "outputFormat": "JSON"})
        if r is None:
            continue
        items = r.json().get("items", [])
        log("TNM", ds, len(items))
        groups = {}
        for it in items:
            t = it.get("title", ""); u = it.get("downloadURL", "")
            log("  ", t, it.get("publicationDate"), u[-90:])
            proj = t.split(" ")[-1] if t else "x"
            for k in ["NY_", "LongIsland", "Suffolk", "Sandy", "FEMA", "CMGP", "Statewide"]:
                pass
            key = u.split("/Projects/")[1].split("/")[0] if "/Projects/" in u else proj
            groups.setdefault(key, []).append(u)
        for key, urls in groups.items():
            paths = []
            for u in urls:
                fn = os.path.join("/tmp", os.path.basename(u))
                if not os.path.exists(fn):
                    rr = get(u)
                    if rr is None:
                        continue
                    open(fn, "wb").write(rr.content)
                paths.append(fn)
            clip_to_grid(paths, "tnm_" + key, f"USGS 3DEP 1 m DEM, project {key}")


def noaa():
    """NOAA Digital Coast DEMs on the public bucket (dem/<project>/), matched by ID."""
    import s3fs
    fs = s3fs.S3FileSystem(anon=True)
    try:
        dirs = fs.ls("noaa-nos-coastal-lidar-pds/dem/")
    except Exception as e:  # noqa
        log("noaa ls err", e); return
    want = ["14872", "9411", "4938", "1408", "NY", "LongIs", "Long_Is", "Suffolk"]
    hits = [d for d in dirs if any(w.lower() in d.lower() for w in want)]
    log("NOAA dem dirs matched", len(hits)); [log("  ", h) for h in hits]
    import rasterio
    from rasterio.warp import transform_bounds
    for d in hits:
        try:
            files = fs.ls(d)
        except Exception as e:  # noqa
            log("ls", d, e); continue
        tifs = [f for f in files if f.lower().endswith((".tif", ".tiff"))]
        log(d, "tifs", len(tifs), "files", len(files))
        if not tifs:
            sub = [f for f in files if fs.isdir(f)]
            for s_ in sub[:6]:
                try:
                    tifs += [f for f in fs.ls(s_) if f.lower().endswith((".tif", ".tiff"))]
                except Exception:  # noqa
                    pass
        # read header of each tif over HTTP range to find overlaps (cap 4000 tiles)
        paths = []
        for f in tifs[:4000]:
            url = "https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/" + f.split("noaa-nos-coastal-lidar-pds/")[-1]
            try:
                with rasterio.open(url) as ds:
                    b = transform_bounds(ds.crs, "EPSG:4326", *ds.bounds)
                if b[0] < LON1 and b[2] > LON0 and b[1] < LAT1 and b[3] > LAT0:
                    fn = os.path.join("/tmp", d.strip("/").split("/")[-1] + "_" + os.path.basename(f))
                    rr = get(url)
                    if rr is not None:
                        open(fn, "wb").write(rr.content); paths.append(fn); log("  overlap", f)
            except Exception:  # noqa
                continue
        if paths:
            clip_to_grid(paths, "noaa_" + d.strip("/").split("/")[-1], f"NOAA Digital Coast DEM {d}")


# ---------------------------------------------------------------- wind
def wind():
    url = ("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=HTO&data=sknt&data=drct"
           "&year1=1995&month1=1&day1=1&year2=2026&month2=1&day2=1&tz=Etc/UTC&format=onlycomma"
           "&latlon=no&missing=M&trace=T&direct=no&report_type=3")
    r = get(url)
    if r is None:
        return
    rows = r.text.strip().splitlines()[1:]
    out = []
    for ln in rows:
        p = ln.split(",")
        if len(p) < 4 or "M" in (p[2], p[3]):
            continue
        out.append([p[1][:13], float(p[3]), float(p[2])])  # time, knots, deg
    log("wind rows", len(out), out[0][0] if out else "", out[-1][0] if out else "")
    json.dump({"station": "KHTO East Hampton", "source": "Iowa Environmental Mesonet ASOS (routine)", "units": ["UTC hour", "kt", "deg from"],
               "obs": out}, open(os.path.join(OUT, "wind_hto.json"), "w"))
    MAN["wind"] = {"file": "wind_hto.json", "n": len(out)}


for fn in (orthos, wind, tnm, noaa):
    try:
        fn()
    except Exception:  # noqa
        log("FAILED", fn.__name__, traceback.format_exc()[-600:])
    json.dump(MAN, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
log("done")
json.dump(MAN, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)

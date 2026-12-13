#!/usr/bin/env python3
"""Urban Heat Island tool — fetch the Long Island layers for the chosen day.

Reads scripts/uhi_config.json:
  {"stage": "fetch", "landsat_id": "...", "eco_titles": ["...", ...], "night_label": "..."}

Writes (all on one 90 m UTM-18N grid):
  public/uhi-li.json          metadata, scales, stations, transect defaults
  public/uhi-li-rgb.jpg       Landsat true color
  public/uhi-li-lst.png       Landsat surface temperature   (gray: 0 = no data, 1–255 = 10 + (v−1)·0.2 °C)
  public/uhi-li-alb.png       broadband albedo (Liang 2001) (gray: 0 = no data, v/500)
  public/uhi-li-lc.png        ESA WorldCover 2021 class     (gray: class code)
  public/uhi-li-night.png     ECOSTRESS night LST           (same encoding as lst)
  public/uhi-li-school.json   30 m Landsat crop around North Shore High School
"""
import datetime as dt
import io
import json
import os
import sys
import time

import numpy as np
import rasterio
import requests
from PIL import Image
from rasterio.crs import CRS
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling, transform as wtransform

CFG = json.load(open("scripts/uhi_config.json"))
TOKEN = os.environ.get("EARTHDATA_TOKEN", "").strip()
S = requests.Session(); S.headers["User-Agent"] = "contextclimate-uhi/1.0"
DST = CRS.from_epsg(32618)
RES = 90.0
# grid: Midtown → Pine Barrens with margin
W_LON, E_LON, S_LAT, N_LAT = -74.08, -72.62, 40.52, 41.02
xs, ys = wtransform("EPSG:4326", DST, [W_LON, E_LON, W_LON, E_LON], [S_LAT, S_LAT, N_LAT, N_LAT])
X0, X1, Y0, Y1 = min(xs), max(xs), min(ys), max(ys)
GW, GH = int((X1 - X0) // RES), int((Y1 - Y0) // RES)
TR = from_origin(X0, Y1, RES, RES)
print("grid", GW, GH)
SCHOOL = (40.8385, -73.6310)


def get(url, **kw):
    for i in range(4):
        try:
            r = S.get(url, timeout=300, **kw)
            if r.status_code == 200:
                return r
            print("  HTTP", r.status_code, url[:140], file=sys.stderr)
        except Exception as e:
            print("  err", e, file=sys.stderr)
        time.sleep(4 + 5 * i)
    raise RuntimeError("download failed: " + url[:140])


_tok = {}


def sign(href, coll):
    if coll not in _tok:
        for i in range(6):
            r = S.get(f"https://planetarycomputer.microsoft.com/api/sas/v1/token/{coll}", timeout=60)
            if r.status_code == 200:
                _tok[coll] = r.json()["token"]; break
            print("  token", coll, r.status_code, file=sys.stderr); time.sleep(5 + 5 * i)
        else:
            import planetary_computer as pc
            return pc.sign(href)
    return href + "?" + _tok[coll]


def warp(src_path_or_ds, band=1, res=Resampling.average, dst_shape=(None, None), dst_tr=None, nodata=None, dtype="float32"):
    gh, gw = dst_shape if dst_shape[0] else (GH, GW)
    out = np.full((gh, gw), np.nan, dtype=dtype)
    with rasterio.open(src_path_or_ds) as src:
        reproject(rasterio.band(src, band), out, src_nodata=nodata if nodata is not None else src.nodata,
                  dst_transform=dst_tr or TR, dst_crs=DST, dst_nodata=np.nan, resampling=res)
    return out


def landsat():
    it = S.get(f"https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l2/items/{CFG['landsat_id']}", timeout=120).json()
    A = it["assets"]
    qa = warp(sign(A["qa_pixel"]["href"], "landsat-c2-l2"), res=Resampling.nearest, nodata=1)
    q = np.nan_to_num(qa, nan=1).astype(np.uint16)
    bad = ((q & 1) > 0) | ((q & (1 << 3)) > 0) | ((q & (1 << 4)) > 0) | ((q & (1 << 1)) > 0)  # fill, cloud, shadow, dilated
    water = (q & (1 << 7)) > 0
    st = warp(sign(A["lwir11"]["href"], "landsat-c2-l2"), nodata=0) * 0.00341802 + 149.0 - 273.15
    st[bad] = np.nan
    bands = {}
    for k in ("blue", "green", "red", "nir08", "swir16", "swir22"):
        bands[k] = warp(sign(A[k]["href"], "landsat-c2-l2"), nodata=0) * 2.75e-5 - 0.2
    alb = 0.356 * bands["blue"] + 0.130 * bands["red"] + 0.373 * bands["nir08"] + 0.085 * bands["swir16"] + 0.072 * bands["swir22"] - 0.0018
    alb[bad] = np.nan
    rgb = np.stack([bands["red"], bands["green"], bands["blue"]], -1)
    # school crop at 30 m
    sx, sy = wtransform("EPSG:4326", DST, [SCHOOL[1]], [SCHOOL[0]])
    half = 1500
    s_tr = from_origin(sx[0] - half, sy[0] + half, 30, 30)
    s_st = warp(sign(A["lwir11"]["href"], "landsat-c2-l2"), res=Resampling.bilinear, nodata=0, dst_shape=(100, 100), dst_tr=s_tr) * 0.00341802 + 149.0 - 273.15
    s_rgb = np.stack([warp(sign(A[k]["href"], "landsat-c2-l2"), res=Resampling.bilinear, nodata=0, dst_shape=(100, 100), dst_tr=s_tr) * 2.75e-5 - 0.2 for k in ("red", "green", "blue")], -1)
    return it, st, alb, rgb, water, (s_st, s_rgb)


def worldcover():
    body = {"collections": ["esa-worldcover"], "bbox": [W_LON, S_LAT, E_LON, N_LAT], "limit": 10}
    js = S.post("https://planetarycomputer.microsoft.com/api/stac/v1/search", json=body, timeout=120).json()
    out = np.zeros((GH, GW), np.uint8)
    for f in js["features"]:
        if f["properties"].get("esa_worldcover:product_version") not in (None, "2.0.0") and len(js["features"]) > 2:
            continue
        a = warp(sign(f["assets"]["map"]["href"], "esa-worldcover"), res=Resampling.mode, nodata=0)
        m = np.isfinite(a) & (a > 0)
        out[m] = a[m].astype(np.uint8)
    return out


def ecostress():
    if not TOKEN or not CFG.get("eco_titles"):
        return None, None
    acc = np.full((GH, GW), np.nan, np.float32)
    meta = []
    for title in CFG["eco_titles"]:
        r = S.get("https://cmr.earthdata.nasa.gov/search/granules.json", params={"short_name": "ECO_L2T_LSTE", "version": "002", "readable_granule_name": title}, timeout=120).json()
        e = r["feed"]["entry"][0]
        links = {l["href"].rsplit("_", 1)[-1]: l["href"] for l in e["links"] if l.get("href", "").startswith("https") and l["href"].endswith(".tif")}
        layers = {}
        for k in ("LST.tif", "cloud.tif", "water.tif"):
            p = f"/tmp/eco_{k}"
            open(p, "wb").write(get(links[k], headers={"Authorization": "Bearer " + TOKEN}).content)
            layers[k] = p
        lst = warp(layers["LST.tif"], res=Resampling.average)
        cl = warp(layers["cloud.tif"], res=Resampling.max)
        lst = lst - 273.15 if np.nanmedian(lst) > 200 else lst
        lst[(cl > 0) | ~np.isfinite(cl)] = np.nan
        fill = ~np.isfinite(acc) & np.isfinite(lst)
        acc[fill] = lst[fill]
        meta.append({"title": title, "utc": e["time_start"]})
    return acc, meta


def asos(day_iso, night_iso):
    """Hourly air temperature for the Landsat day and for the ECOSTRESS night (evening of night_iso → next morning)."""
    st = ["NYC", "LGA", "JFK", "FRG", "ISP", "FOK", "HWV", "MTP"]
    out = {}
    for d0 in sorted({dt.date.fromisoformat(day_iso), dt.date.fromisoformat(night_iso)}):
        d1 = d0 + dt.timedelta(days=2)
        url = ("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?" + "&".join("station=" + s for s in st) +
               f"&data=tmpf&year1={d0.year}&month1={d0.month}&day1={d0.day}&year2={d1.year}&month2={d1.month}&day2={d1.day}"
               "&tz=America%2FNew_York&format=onlycomma&latlon=yes&missing=empty&trace=empty&report_type=3")
        txt = get(url).text.strip().splitlines()
        hdr = txt[0].split(",")
        for line in txt[1:]:
            r = dict(zip(hdr, line.split(",")))
            if not r.get("tmpf"):
                continue
            o = out.setdefault(r["station"], {"lat": float(r["lat"]), "lon": float(r["lon"]), "obs": []})
            o["obs"].append([r["valid"], round(float(r["tmpf"]), 1)])
    return out


def enc_t(a):
    v = np.where(np.isfinite(a), np.clip(np.round((a - 10) / 0.2) + 1, 1, 255), 0)
    return v.astype(np.uint8)


def main():
    os.makedirs("public", exist_ok=True)
    it, st, alb, rgb, water, school = landsat()
    lc = worldcover()
    night, eco_meta = ecostress()
    day_local = (dt.datetime.fromisoformat(it["properties"]["datetime"].replace("Z", "+00:00")) - dt.timedelta(hours=4))
    night_iso = CFG.get("night_date") or day_local.date().isoformat()
    stations = asos(day_local.date().isoformat(), night_iso)
    Image.fromarray(enc_t(st)).save("public/uhi-li-lst.png", optimize=True)
    Image.fromarray(np.where(np.isfinite(alb), np.clip(np.round(alb * 500), 1, 255), 0).astype(np.uint8)).save("public/uhi-li-alb.png", optimize=True)
    Image.fromarray(lc).save("public/uhi-li-lc.png", optimize=True)
    g = np.clip(np.nan_to_num(rgb, nan=0) / 0.28, 0, 1) ** (1 / 1.6)
    Image.fromarray((g * 255).astype(np.uint8)).save("public/uhi-li-rgb.jpg", quality=86)
    if night is not None:
        Image.fromarray(enc_t(night)).save("public/uhi-li-night.png", optimize=True)
    s_st, s_rgb = school
    sg = np.clip(np.nan_to_num(s_rgb, nan=0) / 0.28, 0, 1) ** (1 / 1.6)
    json.dump({"lat": SCHOOL[0], "lon": SCHOOL[1], "res": 30, "n": 100,
               "lst": [None if not np.isfinite(v) else round(float(v), 2) for v in s_st.ravel()],
               "rgb": [int(v) for v in (sg * 255).astype(np.uint8).ravel()]}, open("public/uhi-li-school.json", "w"))
    # grid corners for the browser (lon/lat of each pixel corner along the edges is enough via the UTM transform)
    meta = {
        "grid": {"w": GW, "h": GH, "res": RES, "x0": X0, "y1": Y1, "epsg": 32618},
        "landsat": {"id": it["id"], "platform": it["properties"]["platform"], "utc": it["properties"]["datetime"], "local": day_local.strftime("%Y-%m-%d %H:%M EDT")},
        "ecostress": eco_meta, "stations": stations, "night_date": night_iso,
        "lst_enc": "0 = no data, else 10 + (v-1)*0.2 C", "alb_enc": "0 = no data, else v/500",
        "school": {"lat": SCHOOL[0], "lon": SCHOOL[1]},
        "stats": {"lst_p2_p98": [float(np.nanpercentile(st, 2)), float(np.nanpercentile(st, 98))],
                  "night_p2_p98": [float(np.nanpercentile(night, 2)), float(np.nanpercentile(night, 98))] if night is not None else None,
                  "lst_valid": float(np.isfinite(st).mean()), "night_valid": float(np.isfinite(night).mean()) if night is not None else None},
    }
    json.dump(meta, open("public/uhi-li.json", "w"), indent=1)
    print(json.dumps(meta["stats"]))


if __name__ == "__main__":
    main()

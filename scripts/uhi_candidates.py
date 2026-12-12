#!/usr/bin/env python3
"""Urban Heat Island tool — find candidate heat-wave days.

For each clear summer Landsat 8/9 scene over the NYC → Pine Barrens transect
(2019–2025), report:
  * clear-land fraction inside the area of interest (QA_PIXEL),
  * Central Park (KNYC) daily max / min air temperature (IEM),
  * ECOSTRESS Collection 2 tiled LST night overpasses within ±3 days and
    the clear fraction of each over the same area (cloud layer).

Writes data/uhi/candidates.json. Needs EARTHDATA_TOKEN for the ECOSTRESS cloud
layers; without it the ECOSTRESS clear fraction is left null.
"""
import datetime as dt
import json
import os
import sys
import time

import numpy as np
import rasterio
import requests
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds

AOI = (-74.05, 40.55, -72.65, 41.00)  # W S E N — Midtown → Pine Barrens with margin
STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
SAS = "https://planetarycomputer.microsoft.com/api/sas/v1/token/landsat-c2-l2"
CMR = "https://cmr.earthdata.nasa.gov/search/granules.json"
TOKEN = os.environ.get("EARTHDATA_TOKEN", "").strip()
S = requests.Session()
S.headers["User-Agent"] = "contextclimate-uhi/1.0"


def get(url, **kw):
    for i in range(4):
        try:
            r = S.get(url, timeout=120, **kw)
            if r.status_code == 200:
                return r
            print("  HTTP", r.status_code, url[:120], file=sys.stderr)
        except Exception as e:  # noqa
            print("  err", e, file=sys.stderr)
        time.sleep(3 + 4 * i)
    return None


def landsat_items():
    items, body = [], {
        "collections": ["landsat-c2-l2"],
        "bbox": list(AOI),
        "datetime": "2019-06-01T00:00:00Z/2025-09-10T00:00:00Z",
        "query": {"eo:cloud_cover": {"lt": 25}, "platform": {"in": ["landsat-8", "landsat-9"]}},
        "limit": 200,
    }
    url = STAC
    while url:
        r = S.post(url, json=body, timeout=120)
        r.raise_for_status()
        js = r.json()
        items += js["features"]
        nxt = [l for l in js.get("links", []) if l.get("rel") == "next"]
        if nxt and nxt[0].get("body"):
            body = nxt[0]["body"]
            url = nxt[0]["href"]
        else:
            url = None
    keep = []
    for it in items:
        d = dt.datetime.fromisoformat(it["properties"]["datetime"].replace("Z", "+00:00"))
        if d.month in (6, 7, 8) or (d.month == 9 and d.day <= 10):
            keep.append(it)
    return keep


_sas = {"tok": None, "t": 0, "how": None}


def _token():
    from urllib.parse import urlparse
    tries = [SAS, "https://planetarycomputer.microsoft.com/api/sas/v1/token/landsateuwest/landsat-c2"]
    for u in tries:
        for i in range(3):
            try:
                r = S.get(u, timeout=60)
                print("  token try", u.rsplit("/", 2)[-2:], r.status_code, file=sys.stderr)
                if r.status_code == 200:
                    return r.json()["token"], u
            except Exception as e:
                print("  token err", e, file=sys.stderr)
            time.sleep(3)
    return None, None


def sign(href):
    if _sas["how"] == "pc":
        import planetary_computer as pc
        return pc.sign(href)
    if _sas["how"] == "anon":
        return href
    if not _sas["tok"] or time.time() - _sas["t"] > 1800:
        tok, how = _token()
        if tok:
            _sas["tok"], _sas["t"], _sas["how"] = tok, time.time(), how
        else:
            try:
                import planetary_computer as pc
                out = pc.sign(href); _sas["how"] = "pc"; print("  using planetary_computer.sign", file=sys.stderr); return out
            except Exception as e:
                print("  pc.sign failed", e, file=sys.stderr)
            _sas["how"] = "anon"; print("  trying anonymous blob access", file=sys.stderr); return href
    return href + "?" + _sas["tok"]


def landsat_clear(it):
    """Fraction of AOI land pixels that are clear (QA_PIXEL bit 6), and fraction covered."""
    href = sign(it["assets"]["qa_pixel"]["href"])
    with rasterio.open(href) as src:
        b = transform_bounds("EPSG:4326", src.crs, *AOI)
        win = from_bounds(*b, transform=src.transform).round_offsets().round_lengths()
        a = src.read(1, window=win, out_shape=(int(win.height // 4), int(win.width // 4)), boundless=True, fill_value=1)
    fill = (a & 1) > 0
    water = (a & (1 << 7)) > 0
    clear = (a & (1 << 6)) > 0
    land = ~fill & ~water
    cover = float((~fill).mean())
    cf = float((clear & land).sum() / max(1, land.sum()))
    return cf, cover


def knyc_daily():
    out = {}
    for y in range(2019, 2026):
        r = get(f"https://mesonet.agron.iastate.edu/api/1/daily.json?station=NYC&network=NY_ASOS&year={y}")
        if not r:
            continue
        for row in r.json().get("data", []):
            out[row["date"]] = (row.get("max_tmpf"), row.get("min_tmpf"))
    return out


def eco_granules(day):
    t0 = (day - dt.timedelta(days=3)).strftime("%Y-%m-%dT00:00:00Z")
    t1 = (day + dt.timedelta(days=4)).strftime("%Y-%m-%dT00:00:00Z")
    r = get(CMR, params={
        "short_name": "ECO_L2T_LSTE", "version": "002",
        "bounding_box": ",".join(map(str, AOI)), "temporal": f"{t0},{t1}", "page_size": 200,
    })
    if not r:
        return []
    out = []
    for e in r.json()["feed"]["entry"]:
        t = dt.datetime.fromisoformat(e["time_start"].replace("Z", "+00:00"))
        local = t - dt.timedelta(hours=4)  # EDT
        if not (local.hour >= 21 or local.hour < 6):
            continue
        links = [l["href"] for l in e.get("links", []) if l.get("href", "").endswith("_cloud.tif") and l["href"].startswith("https")]
        lst = [l["href"] for l in e.get("links", []) if l.get("href", "").endswith("_LST.tif") and l["href"].startswith("https")]
        out.append({"title": e["title"], "utc": e["time_start"], "local": local.strftime("%Y-%m-%d %H:%M EDT"),
                    "cloud": links[:1], "lst": lst[:1]})
    return out


def eco_clear(g):
    if not TOKEN or not g["cloud"]:
        return None, None
    r = get(g["cloud"][0], headers={"Authorization": "Bearer " + TOKEN})
    if not r:
        return None, None
    path = "/tmp/eco_cloud.tif"
    open(path, "wb").write(r.content)
    with rasterio.open(path) as src:
        b = transform_bounds("EPSG:4326", src.crs, *AOI)
        try:
            win = from_bounds(*b, transform=src.transform).intersection(
                rasterio.windows.Window(0, 0, src.width, src.height))
        except Exception:
            return None, 0.0
        a = src.read(1, window=win)
    if a.size == 0:
        return None, 0.0
    valid = a != 255
    cover = float(valid.mean())
    cf = float(((a == 0) & valid).sum() / max(1, valid.sum()))
    return cf, cover


def eco_probe():
    r = get(CMR, params={"short_name": "ECO_L2T_LSTE", "version": "002", "bounding_box": ",".join(map(str, AOI)),
                         "temporal": "2024-07-15T00:00:00Z,2024-07-17T00:00:00Z", "page_size": 5})
    if not r:
        print("eco probe: CMR failed"); return
    es = r.json()["feed"]["entry"]
    print("eco probe: granules", len(es))
    for e in es[:1]:
        links = [l["href"] for l in e.get("links", []) if l.get("href", "").endswith("_cloud.tif") and l["href"].startswith("https")]
        if links and TOKEN:
            rr = S.get(links[0], headers={"Authorization": "Bearer " + TOKEN}, timeout=120)
            print("eco probe: download", rr.status_code, len(rr.content), rr.headers.get("content-type"))


def main():
    eco_probe()
    print("Landsat search…")
    items = landsat_items()
    print(len(items), "summer items")
    temps = knyc_daily()
    cands = []
    t_start = time.time()
    hot = []
    for it in sorted(items, key=lambda x: x["properties"]["datetime"]):
        d = dt.datetime.fromisoformat(it["properties"]["datetime"].replace("Z", "+00:00"))
        tmax = temps.get(d.strftime("%Y-%m-%d"), (None, None))[0]
        if tmax is not None and tmax >= 88:
            hot.append(it)
    print(len(hot), "items on days with KNYC max >= 88 F")
    for it in sorted(hot, key=lambda x: -(temps.get(x["properties"]["datetime"][:10], (0, 0))[0] or 0)):
        if time.time() - t_start > 38 * 60:
            print("time budget reached"); break
        p = it["properties"]
        d = dt.datetime.fromisoformat(p["datetime"].replace("Z", "+00:00"))
        key = d.strftime("%Y-%m-%d")
        tmax, tmin = temps.get(key, (None, None))
        try:
            cf, cover = landsat_clear(it)
        except Exception as e:
            print("  qa fail", it["id"], e)
            continue
        print(f"{key} {it['id']} path {p.get('landsat:wrs_path')}/{p.get('landsat:wrs_row')} cover {cover:.2f} clear {cf:.2f} KNYC {tmax}/{tmin}")
        if cover < 0.6 or cf < 0.85:
            continue
        rec = {"date": key, "id": it["id"], "platform": p["platform"], "utc": p["datetime"],
               "path_row": f"{p.get('landsat:wrs_path')}/{p.get('landsat:wrs_row')}",
               "scene_cloud": p.get("eo:cloud_cover"), "aoi_cover": round(cover, 3), "aoi_clear": round(cf, 3),
               "knyc_max_f": tmax, "knyc_min_f": tmin, "eco_night": []}
        if tmax is not None and tmax >= 85:
            for g in eco_granules(d):
                ecf, ecov = eco_clear(g)
                g2 = {k: g[k] for k in ("title", "utc", "local")}
                g2["aoi_clear"] = None if ecf is None else round(ecf, 3)
                g2["aoi_cover"] = None if ecov is None else round(ecov, 3)
                rec["eco_night"].append(g2)
        cands.append(rec)
        save(cands)
    save(cands)
    print("wrote", len(cands), "candidates")


def save(cands):
    os.makedirs("data/uhi", exist_ok=True)
    json.dump({"generated": dt.datetime.utcnow().isoformat() + "Z", "aoi": AOI, "token": bool(TOKEN),
               "candidates": cands}, open("data/uhi/candidates.json", "w"), indent=1)


if __name__ == "__main__":
    main()

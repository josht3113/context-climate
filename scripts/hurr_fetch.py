#!/usr/bin/env python3
"""Hurricane Climatology — fetch source data (one-off job).

Writes to data/hurricane/:
  * hurdat2.txt        newest Atlantic HURDAT2 (NHC), as published
  * sst_mon_ltm.bin    NOAA OISST v2.1 1991-2020 monthly climatology, Atlantic window
                       (int16, degC x 100, -32768 = land/ice/missing), 12 x NLAT x NLON
  * manifest.json      file names, grid, sources
Processing into public/ assets happens offline (scripts/hurr_build.py).
"""
import json, os, re, sys, time
import numpy as np
import requests

OUT = "data/hurricane"
os.makedirs(OUT, exist_ok=True)
S = requests.Session(); S.headers["User-Agent"] = "contextclimate-hurricane/1.0 (+https://contextclimate.io)"
MAN = {"log": []}

def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); MAN["log"].append(s)

def get(url, **kw):
    for i in range(4):
        try:
            r = S.get(url, timeout=300, **kw); r.raise_for_status(); return r
        except Exception as e:
            log("  retry", i + 1, url, e); time.sleep(5 * (i + 1))
    raise RuntimeError("failed: " + url)

# ── HURDAT2 ────────────────────────────────────────────────────────────────
try:
    idx = get("https://www.nhc.noaa.gov/data/hurdat/?C=M;O=D").text
    names = re.findall(r'href="(hurdat2-1851-(\d{4})-(\d{6})\.txt)"', idx)
    if not names:
        raise RuntimeError("no Atlantic HURDAT2 files in the index")
    # newest by modification order (index sorted newest first), first Atlantic entry
    fname = names[0][0]
    txt = get("https://www.nhc.noaa.gov/data/hurdat/" + fname).text
    open(os.path.join(OUT, "hurdat2.txt"), "w").write(txt)
    MAN["hurdat2"] = {"file": fname, "url": "https://www.nhc.noaa.gov/data/hurdat/" + fname,
                      "bytes": len(txt), "candidates": [n[0] for n in names[:6]]}
    log("HURDAT2", fname, len(txt), "bytes")
except Exception as e:
    log("HURDAT2 FAILED", e)

# ── OISST monthly climatology ─────────────────────────────────────────────
LAT0, LAT1, LON0, LON1 = 0.0, 60.0, 250.0, 360.0      # 110°W–0°, 0–60°N
try:
    import netCDF4
    p = "/tmp/sst.mon.ltm.1991-2020.nc"
    for base in ("https://downloads.psl.noaa.gov/Datasets/noaa.oisst.v2.highres",
                 "https://psl.noaa.gov/thredds/fileServer/Datasets/noaa.oisst.v2.highres"):
        try:
            r = get(base + "/sst.mon.ltm.1991-2020.nc", stream=True)
            with open(p, "wb") as f:
                for ch in r.iter_content(1 << 20): f.write(ch)
            MAN["sst_url"] = base + "/sst.mon.ltm.1991-2020.nc"; break
        except Exception as e:
            log("SST source failed", base, e)
    ds = netCDF4.Dataset(p)
    lat = np.array(ds["lat"][:]); lon = np.array(ds["lon"][:])
    iy = np.where((lat >= LAT0) & (lat <= LAT1))[0]; ix = np.where((lon >= LON0) & (lon <= LON1))[0]
    v = ds["sst"]
    arr = np.full((12, len(iy), len(ix)), -32768, np.int16)
    for m in range(12):
        a = np.ma.filled(v[m, iy[0]:iy[-1] + 1, ix[0]:ix[-1] + 1].astype(np.float64), np.nan)
        ok = np.isfinite(a) & (a > -1.8)
        arr[m][ok] = np.round(a[ok] * 100).astype(np.int16)
    arr.tofile(os.path.join(OUT, "sst_mon_ltm.bin"))
    MAN["sst"] = {"shape": list(arr.shape), "lat_first": float(lat[iy[0]]), "lon_first": float(lon[ix[0]]),
                  "dlat": float(lat[1] - lat[0]), "dlon": float(lon[1] - lon[0]),
                  "units": "degC x 100, int16, -32768 missing", "order": "month, lat, lon"}
    log("SST", arr.shape, MAN["sst"]["lat_first"], MAN["sst"]["lon_first"])
except Exception as e:
    log("SST FAILED", e)

json.dump(MAN, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)

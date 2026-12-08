#!/usr/bin/env python3
"""Area-weighted Niño-region and tropical-mean SST anomalies from gridded HadISST 1.1.

Writes scripts/data/hadisst_enso_regions.json: monthly anomalies (°C, vs the
1991-2020 monthly climatology of each box mean) from Jan 1870 to the latest
HadISST month, for

  n34   Niño 3.4   5°N-5°S, 170°W-120°W
  n3    Niño 3     5°N-5°S, 150°W-90°W
  n4    Niño 4     5°N-5°S, 160°E-150°W
  n12   Niño 1+2   0-10°S,  90°W-80°W
  trop  20°S-20°N  all ocean longitudes (the tropical mean RONI subtracts)

build_enso_history.py uses these for everything before 1950 (relative Niño 3.4
and the ONI method), for Niño 3 / Niño 4 until OISST takes over in 1982, and
for the tropical-mean strip in the Long View.

Usage: build_hadisst_enso_regions.py HadISST_sst.nc[.gz] [--last-modified STR]
Cells flagged as sea ice (-1000) or land/missing are excluded.
"""

import gzip
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime, timezone

import numpy as np
from netCDF4 import Dataset, num2date

OUT = os.path.join("scripts", "data", "hadisst_enso_regions.json")
BASE = (1991, 2020)

# (lat_min, lat_max, [(lon_min, lon_max), ...]) in degrees, lon in -180..180
BOXES = {
    "n34":  (-5, 5,   [(-170, -120)]),
    "n3":   (-5, 5,   [(-150, -90)]),
    "n4":   (-5, 5,   [(160, 180), (-180, -150)]),
    "n12":  (-10, 0,  [(-90, -80)]),
    "trop": (-20, 20, [(-180, 180)]),
}


def open_nc(path):
    if path.endswith(".gz"):
        tmp = tempfile.NamedTemporaryFile(suffix=".nc", delete=False)
        with gzip.open(path, "rb") as src:
            shutil.copyfileobj(src, tmp)
        tmp.close()
        return Dataset(tmp.name), tmp.name
    return Dataset(path), None


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    path = sys.argv[1]
    last_mod = None
    if "--last-modified" in sys.argv:
        last_mod = sys.argv[sys.argv.index("--last-modified") + 1]

    ds, tmpname = open_nc(path)
    lat = ds.variables["latitude"][:].astype(float)
    lon = ds.variables["longitude"][:].astype(float)
    lon = np.where(lon > 180, lon - 360, lon)
    tv = ds.variables["time"]
    dates = num2date(tv[:], tv.units, getattr(tv, "calendar", "standard"))
    ym = [(d.year, d.month) for d in dates]
    if ym[0] != (1870, 1):
        sys.exit(f"unexpected first month {ym[0]}")
    for i in range(1, len(ym)):
        y, m = ym[i - 1]
        exp = (y + (m == 12), m % 12 + 1)
        if ym[i] != exp:
            sys.exit(f"time axis gap at index {i}: {ym[i - 1]} -> {ym[i]}")

    sst = ds.variables["sst"]
    nt = len(ym)
    wlat = np.cos(np.deg2rad(lat))

    totals = {}
    for key, (la0, la1, lons) in BOXES.items():
        li = np.where((lat > la0) & (lat < la1))[0]
        lo_mask = np.zeros(lon.shape, bool)
        for a, b in lons:
            lo_mask |= (lon > a) & (lon < b)
        lo = np.where(lo_mask)[0]
        sl_la = slice(li.min(), li.max() + 1)
        out = np.full(nt, np.nan)
        # read in chunks of 120 months to keep memory flat
        for t0 in range(0, nt, 120):
            t1 = min(nt, t0 + 120)
            blk = np.ma.filled(sst[t0:t1, sl_la, :].astype(float), np.nan)[:, :, lo]
            blk[blk < -100] = np.nan          # -1000 = sea ice; fill values
            w = np.broadcast_to(wlat[sl_la][None, :, None], blk.shape)
            good = np.isfinite(blk)
            num = np.where(good, blk * w, 0).sum(axis=(1, 2))
            den = np.where(good, w, 0).sum(axis=(1, 2))
            # a box needs ≥ 50% of its weight to count as a value
            full = np.broadcast_to(wlat[sl_la][None, :, None], blk.shape).sum(axis=(1, 2))
            v = np.where(den >= 0.5 * full, num / np.where(den > 0, den, 1), np.nan)
            out[t0:t1] = v
        totals[key] = out
        print(f"{key}: {li.size} lat x {lo.size} lon cells")

    ds.close()
    if tmpname:
        os.unlink(tmpname)

    # Drop trailing months where the record has not been filled in yet.
    last = nt
    while last > 0 and not np.isfinite(totals["n34"][last - 1]):
        last -= 1
    ym = ym[:last]

    result = {}
    for key, arr in totals.items():
        arr = arr[:last]
        anom = np.full(last, np.nan)
        for m in range(12):
            idx = [i for i, (y, mm) in enumerate(ym) if mm == m + 1 and BASE[0] <= y <= BASE[1]]
            clim = np.nanmean(arr[idx])
            sel = [i for i, (_, mm) in enumerate(ym) if mm == m + 1]
            anom[sel] = arr[sel] - clim
        result[key] = [None if not np.isfinite(v) else round(float(v), 3) for v in anom]

    # Sanity: known Niño 3.4 extremes must look like themselves.
    def at(key, y, m):
        return result[key][(y - 1870) * 12 + m - 1]
    checks = [("n34", 1997, 12, 1.8, 3.2), ("n34", 1988, 12, -2.6, -1.2),
              ("n34", 1877, 12, 1.5, 3.2)]
    for key, y, m, lo_, hi_ in checks:
        v = at(key, y, m)
        if v is None or not (lo_ <= v <= hi_):
            sys.exit(f"sanity check failed: {key} {y}-{m:02d} = {v} not in [{lo_}, {hi_}]")

    doc = {
        "source": "HadISST 1.1 (Met Office Hadley Centre), 1° monthly, area-weighted box means",
        "base_period": f"{BASE[0]}-{BASE[1]}",
        "start": "1870-01",
        "end": f"{ym[-1][0]}-{ym[-1][1]:02d}",
        "last_modified": last_mod,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "boxes": {k: {"lat": [v[0], v[1]], "lon": v[2]} for k, v in BOXES.items()},
        **result,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(doc, f, separators=(",", ":"))
    print(f"wrote {OUT}: {doc['start']} .. {doc['end']}")


if __name__ == "__main__":
    main()

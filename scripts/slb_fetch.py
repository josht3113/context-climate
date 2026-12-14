#!/usr/bin/env python3
"""Sea & Land Breezes — fetch the Long Island real-day data (Fri Jul 20 2018).

* GOES-16 ABI L2 CMIPC bands 1 (0.47 um), 2 (0.64 um), 3 (0.86 um) every 10 min,
  7:00 AM–7:00 PM EDT, resampled to a lat/lon grid over Long Island and combined
  into natural color (green synthesized as 0.45 R + 0.10 NIR + 0.45 B; per-frame
  dark-ocean offset removes most of the Rayleigh haze; gamma 1/2.2).
  → public/slb-goes/HHMM.jpg
* IEM ASOS routine hourly obs, ISP FRG HWV JFK, Jul 19 18:00 → Jul 21 06:00 EDT.
* NDBC 44025 (Long Island, 30 nm S of Islip) hourly air and water temperature.
  → public/slb-longisland.json
"""
import csv
import datetime as dt
import gzip
import io
import json
import os
import sys
import time

import h5py
import numpy as np
import requests
import s3fs
from PIL import Image

DAY = dt.date(2018, 7, 20)
OUTDIR = "public/slb-goes"
os.makedirs(OUTDIR, exist_ok=True)
fs = s3fs.S3FileSystem(anon=True, default_block_size=1 << 20)
S = requests.Session(); S.headers["User-Agent"] = "contextclimate-slb/1.0"

# grid: equal ~330 m spacing (lon step scaled by cos 40.85°)
LON0, LON1, LAT0, LAT1 = -74.10, -71.80, 40.48, 41.22
DLAT = 0.003; DLON = DLAT / np.cos(np.radians(40.85))
lons = np.arange(LON0, LON1, DLON); lats = np.arange(LAT1, LAT0, -DLAT)
LG, LT = np.meshgrid(lons, lats)
print("grid", LG.shape, flush=True)


def latlon_to_xy(lat, lon, lon0, req, rpol, h):
    H = h + req; e2 = (req ** 2 - rpol ** 2) / req ** 2
    phic = np.arctan((rpol ** 2 / req ** 2) * np.tan(np.radians(lat)))
    rc = rpol / np.sqrt(1 - e2 * np.cos(phic) ** 2)
    dl = np.radians(lon - lon0)
    sx = H - rc * np.cos(phic) * np.cos(dl); sy = -rc * np.cos(phic) * np.sin(dl); sz = rc * np.sin(phic)
    return np.arcsin(-sy / np.sqrt(sx ** 2 + sy ** 2 + sz ** 2)), np.arctan(sz / sx)


def find(band, when):
    doy = when.timetuple().tm_yday
    pre = f"noaa-goes16/ABI-L2-CMIPC/{when.year}/{doy:03d}/{when.hour:02d}/"
    for i in range(3):
        try:
            files = [f for f in fs.ls(pre) if f"C{band:02d}_G16" in f]
            break
        except Exception as e:  # noqa
            print("ls err", e, file=sys.stderr); time.sleep(3)
    else:
        return None
    best, bd = None, 1e9
    for f in files:
        t = dt.datetime.strptime(f.split("_s")[1][:11], "%Y%j%H%M")
        d = abs((t - when).total_seconds())
        if d < bd:
            best, bd = f, d
    return best if bd <= 360 else None


def sample(path):
    for i in range(3):
        try:
            with fs.open(path, "rb", block_size=1 << 20, cache_type="bytes") as fh, h5py.File(fh, "r") as f:
                p = f["goes_imager_projection"].attrs
                X, Y = latlon_to_xy(LT, LG, float(p["longitude_of_projection_origin"][0]), float(p["semi_major_axis"][0]),
                                    float(p["semi_minor_axis"][0]), float(p["perspective_point_height"][0]))
                xv, yv = f["x"], f["y"]
                xs = xv[:] * xv.attrs["scale_factor"][0] + xv.attrs["add_offset"][0]
                ys = yv[:] * yv.attrs["scale_factor"][0] + yv.attrs["add_offset"][0]
                ci = (X - xs[0]) / (xs[1] - xs[0]); ri = (Y - ys[0]) / (ys[1] - ys[0])
                c0, c1 = int(np.floor(ci.min())) - 2, int(np.ceil(ci.max())) + 3
                r0, r1 = int(np.floor(ri.min())) - 2, int(np.ceil(ri.max())) + 3
                v = f["CMI"]; raw = v[r0:r1, c0:c1].astype(np.float32)
                a = raw * v.attrs["scale_factor"][0] + v.attrs["add_offset"][0]
                fill = v.attrs.get("_FillValue", [None])[0]
                if fill is not None:
                    a[raw == fill] = np.nan
                cc = ci - c0; rr = ri - r0
                c_ = np.clip(np.floor(cc).astype(int), 0, a.shape[1] - 2); r_ = np.clip(np.floor(rr).astype(int), 0, a.shape[0] - 2)
                fc = cc - c_; fr = rr - r_
                return (a[r_, c_] * (1 - fc) * (1 - fr) + a[r_, c_ + 1] * fc * (1 - fr) +
                        a[r_ + 1, c_] * (1 - fc) * fr + a[r_ + 1, c_ + 1] * fc * fr)
        except Exception as e:  # noqa
            print("read err", path, e, file=sys.stderr); time.sleep(4)
    return None


OCEAN = (LT < 40.56) & (LG > -73.4) & (LG < -72.3)
frames = []
t = dt.datetime(DAY.year, DAY.month, DAY.day, 7, 0)
while t <= dt.datetime(DAY.year, DAY.month, DAY.day, 19, 0):
    utc = t + dt.timedelta(hours=4)
    bands = {}
    for b in (1, 2, 3):
        f = find(b, utc)
        bands[b] = sample(f) if f else None
    if any(v is None for v in bands.values()):
        print("miss", t, flush=True); t += dt.timedelta(minutes=10); continue
    B, R, V = (np.nan_to_num(bands[k]) for k in (1, 2, 3))
    # dark-ocean offsets (Rayleigh + haze), leave a little ocean color
    for arr, keep in ((B, 0.030), (R, 0.012), (V, 0.004)):
        off = np.percentile(arr[OCEAN], 5) - keep
        arr -= max(0.0, off)
    G = 0.45 * R + 0.10 * V + 0.45 * B
    rgb = np.clip(np.stack([R, G, B], -1), 0, 1) ** (1 / 2.2)
    # mild contrast lift
    rgb = np.clip((rgb - 0.02) * 1.08, 0, 1)
    name = t.strftime("%H%M")
    Image.fromarray((rgb * 255 + 0.5).astype(np.uint8)).save(f"{OUTDIR}/{name}.jpg", quality=84, optimize=False, progressive=True)
    frames.append(name)
    print("frame", name, flush=True)
    t += dt.timedelta(minutes=10)


def get(url):
    for i in range(5):
        try:
            r = S.get(url, timeout=120)
            if r.status_code == 200:
                return r
            print("HTTP", r.status_code, url[:120], file=sys.stderr)
        except Exception as e:  # noqa
            print("err", e, file=sys.stderr)
        time.sleep(5 + 8 * i)
    return None


def num(v):
    try:
        return float(v)
    except Exception:
        return None


stations = {}
r = get("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=ISP&station=FRG&station=HWV&station=JFK"
        "&data=tmpf&data=dwpf&data=drct&data=sknt&data=gust&data=skyc1&data=mslp&data=alti"
        "&year1=2018&month1=7&day1=19&year2=2018&month2=7&day2=22&tz=America%2FNew_York&format=onlycomma"
        "&latlon=yes&missing=M&trace=T&direct=no&report_type=3&report_type=4")
if r:
    for row in csv.DictReader(io.StringIO(r.text)):
        st = stations.setdefault(row["station"], {"lat": num(row["lat"]), "lon": num(row["lon"]), "obs": []})
        st["obs"].append({"time": row["valid"], "t": num(row["tmpf"]), "td": num(row["dwpf"]), "dir": num(row["drct"]),
                          "kt": num(row["sknt"]), "gust": num(row["gust"]), "sky": row["skyc1"], "mslp": num(row["mslp"]),
                          "alti": num(row["alti"])})

buoy = []
r = get("https://www.ndbc.noaa.gov/view_text_file.php?filename=44025h2018.txt.gz&dir=data/historical/stdmet/")
if r:
    for line in r.text.splitlines():
        if line.startswith("#"):
            continue
        p = line.split()
        if len(p) < 15:
            continue
        ut = dt.datetime(int(p[0]), int(p[1]), int(p[2]), int(p[3]), int(p[4]))
        lt = ut - dt.timedelta(hours=4)
        if not (dt.datetime(2018, 7, 19, 18) <= lt <= dt.datetime(2018, 7, 21, 6)):
            continue
        def q(x):
            v = num(x)
            return None if v is None or v >= 99 else v
        buoy.append({"time": lt.strftime("%Y-%m-%d %H:%M"), "air_c": q(p[13]), "water_c": q(p[14]),
                     "dir": q(p[5]) if q(p[5]) is not None and q(p[5]) < 999 else None, "ms": q(p[6]), "pres": q(p[12]) if num(p[12]) and num(p[12]) < 9999 else None})

json.dump({
    "date": DAY.isoformat(),
    "grid": {"lon0": float(lons[0]), "dlon": float(DLON), "lat0": float(lats[0]), "dlat": -DLAT, "w": int(LG.shape[1]), "h": int(LG.shape[0])},
    "frames": frames,
    "stations": stations,
    "buoy44025": {"lat": 40.251, "lon": -73.164, "obs": buoy},
    "source": "GOES-16 ABI L2 CMIPC bands 1–3 (NOAA, AWS open data); ASOS via Iowa Environmental Mesonet; NDBC 44025",
}, open("public/slb-longisland.json", "w"), separators=(",", ":"))
print("frames", len(frames), "stations", list(stations), "buoy", len(buoy))
print("done")

"""GOES-East band 2 subset helpers for the Sea & Land Breezes data job."""
import datetime as dt
import sys

import numpy as np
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



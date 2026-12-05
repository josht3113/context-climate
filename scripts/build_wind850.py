#!/usr/bin/env python3
"""
Build public/pacific-850-wind-anomalies.json for pacific-sst-anomaly-map.html
(the "850 hPa wind" overlay, Month view only).

Source: NCEP/DOE Reanalysis 2 monthly means, 850 hPa u and v, from NOAA PSL.
(NCEP/NCAR Reanalysis 1 stopped production on 17 Mar 2026, so it can't
follow the current ENSO event; R2 is the PSL reanalysis that kept going.)

Anomalies are against a 1991-2020 monthly climatology computed here from the
same file, so the base matches the SST map.

Output grid: 5 deg, 30N..30S x 110E..75W (lon 0-360), row-major lat x lon.

  {"source", "base", "units", "lats": [...], "lons": [...],
   "months": [{"y", "m", "u": [...], "v": [...]}, ...]}

Failure policy (same as the other pipelines): if a download or a check
fails, the committed file is left as it is and the run fails.
"""
import argparse
import datetime as dt
import json
import os
import sys
import time

import numpy as np

# Read over OPeNDAP so only the 850 hPa tropical-Pacific block crosses the
# wire (the GODAS pipeline reads PSL the same way). The plain file servers
# bot-block GitHub runners (downloads.psl: 403) or come and go (THREDDS
# fileServer: 503).
OPENDAP = os.environ.get('WIND_OPENDAP_ROOT') or \
    'https://psl.noaa.gov/thredds/dodsC/Datasets/ncep.reanalysis2/Monthlies/pressure'
FILES = {'u': 'uwnd.mon.mean.nc', 'v': 'vwnd.mon.mean.nc'}
VARS = {'u': 'uwnd', 'v': 'vwnd'}
LEVEL = 850.0
LATS = list(range(30, -31, -5))            # 13, north first
LONS = list(range(110, 286, 5))            # 36, 110E .. 75W
FIRST = (1981, 9)                          # match the SST monthly archive
BASE = (1991, 2020)
MAX_LAG_MONTHS = 3                         # newest month older than this = stale source
ABS_LIMIT = 60.0                           # m/s; anything beyond is a broken file


def die(msg):
    print(f'::error title=850 hPa wind::{msg}', flush=True)
    sys.exit(1)


def open_ds(path):
    import netCDF4
    last = None
    for attempt in range(5):
        try:
            ds = netCDF4.Dataset(path)
            ds.set_auto_maskandscale(True)
            return ds
        except OSError as e:
            last = e
            print(f'  open failed ({e}); retry {attempt + 1}/5', flush=True)
            time.sleep(15 * (attempt + 1))
    die(f'could not open {path}: {last}')


def read(path, var):
    import netCDF4
    print(f'open {path}', flush=True)
    ds = open_ds(path)
    lat = np.asarray(ds.variables['lat'][:], dtype=float)
    lon = np.asarray(ds.variables['lon'][:], dtype=float) % 360
    lev = np.asarray(ds.variables['level'][:], dtype=float)
    t = ds.variables['time']
    dates = netCDF4.num2date(t[:], t.units, getattr(t, 'calendar', 'standard'),
                             only_use_cftime_datetimes=True)
    k = int(np.argmin(np.abs(lev - LEVEL)))
    if abs(lev[k] - LEVEL) > 0.5:
        die(f'{var}: no {LEVEL:.0f} hPa level')
    ri = [int(np.argmin(np.abs(lat - y))) for y in LATS]
    ci = [int(np.argmin(np.abs(lon - x))) for x in LONS]
    if max(abs(lat[i] - y) for i, y in zip(ri, LATS)) > 1e-3 or \
       max(abs(lon[i] - x) for i, x in zip(ci, LONS)) > 1e-3:
        die(f'{var}: grid does not contain the 5 deg points')
    # one contiguous block, then pick the 5 deg points locally
    r0, r1, c0, c1 = min(ri), max(ri) + 1, min(ci), max(ci) + 1
    if c1 - c0 > 120:
        die(f'{var}: longitude block wraps the dateline unexpectedly')
    v = ds.variables[var]
    block = np.ma.filled(np.ma.asarray(v[:, k, r0:r1, c0:c1]).astype(float), np.nan)
    data = block[:, [i - r0 for i in ri]][:, :, [i - c0 for i in ci]]
    ds.close()
    return [(d.year, d.month) for d in dates], data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='public/pacific-850-wind-anomalies.json')
    ap.add_argument('--local', help='directory already holding uwnd/vwnd .mon.mean.nc (tests)')
    args = ap.parse_args()

    series = {}
    for c in ('u', 'v'):
        p = os.path.join(args.local, FILES[c]) if args.local else f'{OPENDAP}/{FILES[c]}'
        series[c] = read(p, VARS[c])
    (tu, U), (tv, V) = series['u'], series['v']
    if tu != tv:
        die('u and v files have different time axes')

    if not np.all(np.isfinite(U)) or not np.all(np.isfinite(V)):
        die('missing values in the 850 hPa fields')
    if np.abs(U).max() > ABS_LIMIT or np.abs(V).max() > ABS_LIMIT:
        die('wind speeds outside a plausible range')

    months = np.array([m for _, m in tu])
    years = np.array([y for y, _ in tu])
    inbase = (years >= BASE[0]) & (years <= BASE[1])
    clim_u, clim_v = np.zeros((12,) + U.shape[1:]), np.zeros((12,) + V.shape[1:])
    for m in range(1, 13):
        sel = inbase & (months == m)
        if sel.sum() != BASE[1] - BASE[0] + 1:
            die(f'base period has {sel.sum()} values for month {m}')
        clim_u[m - 1] = U[sel].mean(axis=0)
        clim_v[m - 1] = V[sel].mean(axis=0)

    out_months = []
    for i, (y, m) in enumerate(tu):
        if (y, m) < FIRST:
            continue
        au, av = U[i] - clim_u[m - 1], V[i] - clim_v[m - 1]
        out_months.append({'y': y, 'm': m,
                           'u': [round(float(x), 1) for x in au.ravel()],
                           'v': [round(float(x), 1) for x in av.ravel()]})

    # continuity + freshness
    for a, b in zip(out_months, out_months[1:]):
        if (b['y'] * 12 + b['m']) - (a['y'] * 12 + a['m']) != 1:
            die(f"gap between {a['y']}-{a['m']:02d} and {b['y']}-{b['m']:02d}")
    last = out_months[-1]
    today = dt.date.today()
    lag = (today.year * 12 + today.month) - (last['y'] * 12 + last['m'])
    if lag > MAX_LAG_MONTHS:
        die(f"newest month {last['y']}-{last['m']:02d} is {lag} months old -- source may have stopped")

    if os.path.exists(args.out):
        with open(args.out) as f:
            try:
                old = json.load(f)
                if len(out_months) < len(old.get('months', [])):
                    die(f"new file has {len(out_months)} months, committed has {len(old['months'])}")
                if old.get('months') == out_months:
                    print(f"✓ unchanged ({len(out_months)} months through {last['y']}-{last['m']:02d})")
                    return 0
            except json.JSONDecodeError:
                pass

    doc = {'source': 'NCEP/DOE Reanalysis 2, monthly mean, 850 hPa (NOAA PSL)',
           'base': f'{BASE[0]}-{BASE[1]}', 'units': 'm/s',
           'generated_at': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
           'lats': LATS, 'lons': LONS, 'months': out_months}
    tmp = args.out + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(doc, f, separators=(',', ':'))
    os.replace(tmp, args.out)
    print(f"✓ {len(out_months)} months, {out_months[0]['y']}-{out_months[0]['m']:02d} .. "
          f"{last['y']}-{last['m']:02d}, {os.path.getsize(args.out) / 1e6:.2f} MB")
    return 0


if __name__ == '__main__':
    sys.exit(main())

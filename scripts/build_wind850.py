#!/usr/bin/env python3
"""
Build public/pacific-850-wind-anomalies.json for pacific-sst-anomaly-map.html
(the "850 hPa wind" overlay, Month view only).

Source: ERA5 monthly averaged reanalysis on pressure levels (Copernicus Climate
Data Store), 850 hPa u and v. NCEP/NCAR R1 and NCEP/DOE R2 both stopped in
March 2026 when NCEP retired CDAS, so neither can follow the current ENSO event.

Needs a CDS API token in the CDSAPI_KEY environment variable (the workflow
reads it from the repository secret of the same name).

Anomalies are against a 1991-2020 monthly climatology computed here from the
same data, so the base matches the SST map.

Output grid: 5 deg, 30N..30S x 110E..75W (lon 0-360), row-major lat x lon.

  {"source", "base", "units", "lats": [...], "lons": [...],
   "months": [{"y", "m", "u": [...], "v": [...]}, ...]}

Requests: one file for the complete years (cached by the workflow between
runs) plus one small request for the current year, so a normal monthly run
only asks CDS for this year's months.

Failure policy (same as the other pipelines): if a request or a check fails,
the committed file is left as it is and the run fails.
"""
import argparse
import datetime as dt
import glob
import json
import os
import sys

import numpy as np

DATASET = 'reanalysis-era5-pressure-levels-monthly-means'
LATS = list(range(30, -31, -5))            # 13, north first
LONS = list(range(110, 286, 5))            # 36, 110E .. 75W
FIRST = (1981, 9)                          # match the SST monthly archive
BASE = (1991, 2020)
MAX_LAG_MONTHS = 3                         # newest month older than this = stale source
ABS_LIMIT = 60.0                           # m/s; anything beyond is a broken file


def die(msg):
    print(f'::error title=850 hPa wind::{msg}', flush=True)
    sys.exit(1)


def request(years, months, target):
    import cdsapi
    key = os.environ.get('CDSAPI_KEY')
    if not key:
        die('CDSAPI_KEY is not set -- add the Copernicus CDS API token as a repository secret named CDSAPI_KEY')
    c = cdsapi.Client(url=os.environ.get('CDSAPI_URL', 'https://cds.climate.copernicus.eu/api'), key=key,
                      quiet=True, progress=False)
    print(f'CDS request: {years[0]}..{years[-1]}, months {months[0]}..{months[-1]} -> {target}', flush=True)
    c.retrieve(DATASET, {
        'product_type': ['monthly_averaged_reanalysis'],
        'variable': ['u_component_of_wind', 'v_component_of_wind'],
        'pressure_level': ['850'],
        'year': [str(y) for y in years],
        'month': [f'{m:02d}' for m in months],
        'time': ['00:00'],
        'area': [30, 110, -30, 285],          # N, W, S, E (0-360: crosses the dateline)
        'grid': ['2.5', '2.5'],
        'data_format': 'netcdf',
        'download_format': 'unarchived',
    }, target)


def _var(ds, *names):
    for n in names:
        if n in ds.variables:
            return ds.variables[n]
    raise KeyError(f'none of {names} in file')


def read(path):
    """-> {(y, m): (u[13, 36], v[13, 36])} at the 5 deg points."""
    import netCDF4
    ds = netCDF4.Dataset(path)
    ds.set_auto_maskandscale(True)
    lat = np.asarray(_var(ds, 'latitude', 'lat')[:], dtype=float)
    lon = np.asarray(_var(ds, 'longitude', 'lon')[:], dtype=float) % 360
    t = _var(ds, 'valid_time', 'time')
    dates = netCDF4.num2date(t[:], t.units, getattr(t, 'calendar', 'standard'), only_use_cftime_datetimes=True)
    ri = [int(np.argmin(np.abs(lat - y))) for y in LATS]
    ci = [int(np.argmin(np.abs(lon - x))) for x in LONS]
    if max(abs(lat[i] - y) for i, y in zip(ri, LATS)) > 1e-3 or \
       max(abs(lon[i] - x) for i, x in zip(ci, LONS)) > 1e-3:
        die(f'{os.path.basename(path)}: grid does not contain the 5 deg points')
    out = {}
    for name, key in (('u', ('u', 'uwnd')), ('v', ('v', 'vwnd'))):
        v = _var(ds, *key)
        a = np.ma.filled(np.ma.asarray(v[:]).astype(float), np.nan)
        if a.ndim == 4:                      # (time, level, lat, lon) with a single level
            if a.shape[1] != 1:
                die(f'{os.path.basename(path)}: expected one pressure level, got {a.shape[1]}')
            a = a[:, 0]
        a = a[:, ri][:, :, ci]
        for i, d in enumerate(dates):
            out.setdefault((d.year, d.month), {})[name] = a[i]
    ds.close()
    return {k: (v['u'], v['v']) for k, v in out.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='public/pacific-850-wind-anomalies.json')
    ap.add_argument('--cache', default='.wind-cache', help='holds the complete-years file between runs')
    ap.add_argument('--local', help='directory of ready-made netCDF files to read instead of CDS (tests)')
    args = ap.parse_args()

    today = dt.date.fromisoformat(os.environ['WIND_TODAY']) if os.environ.get('WIND_TODAY') else dt.date.today()
    if args.local:
        files = sorted(glob.glob(os.path.join(args.local, '*.nc')))
    else:
        os.makedirs(args.cache, exist_ok=True)
        hist = os.path.join(args.cache, f'era5_850_{FIRST[0]}-{today.year - 1}.nc')
        if not os.path.exists(hist):
            for old in glob.glob(os.path.join(args.cache, 'era5_850_*.nc')):
                os.remove(old)
            request(list(range(FIRST[0], today.year)), list(range(1, 13)), hist)
        files = [hist]
        if today.month > 1:
            cur = os.path.join(args.cache, f'era5_850_{today.year}_current.nc')
            try:
                request([today.year], list(range(1, today.month)), cur)
                files.append(cur)
            except Exception as e:  # noqa: BLE001
                # early in the month last month may not be posted yet: retry without it
                if today.month > 2:
                    print(f'  current-year request failed ({e}); retrying without last month', flush=True)
                    request([today.year], list(range(1, today.month - 1)), cur)
                    files.append(cur)
                else:
                    print(f'  current-year request failed ({e}); continuing with complete years', flush=True)

    fields = {}
    for p in files:
        fields.update(read(p))
    if not fields:
        die('no months read')
    keys = sorted(fields)
    U = np.stack([fields[k][0] for k in keys])
    V = np.stack([fields[k][1] for k in keys])
    if not np.all(np.isfinite(U)) or not np.all(np.isfinite(V)):
        die('missing values in the 850 hPa fields')
    if np.abs(U).max() > ABS_LIMIT or np.abs(V).max() > ABS_LIMIT:
        die('wind speeds outside a plausible range')

    years = np.array([y for y, _ in keys])
    months = np.array([m for _, m in keys])
    inbase = (years >= BASE[0]) & (years <= BASE[1])
    clim_u, clim_v = np.zeros((12,) + U.shape[1:]), np.zeros((12,) + V.shape[1:])
    for m in range(1, 13):
        sel = inbase & (months == m)
        if sel.sum() != BASE[1] - BASE[0] + 1:
            die(f'base period has {sel.sum()} values for month {m}')
        clim_u[m - 1] = U[sel].mean(axis=0)
        clim_v[m - 1] = V[sel].mean(axis=0)

    out_months = []
    for i, (y, m) in enumerate(keys):
        if (y, m) < FIRST:
            continue
        au, av = U[i] - clim_u[m - 1], V[i] - clim_v[m - 1]
        out_months.append({'y': y, 'm': m,
                           'u': [round(float(x), 1) for x in au.ravel()],
                           'v': [round(float(x), 1) for x in av.ravel()]})

    for a, b in zip(out_months, out_months[1:]):
        if (b['y'] * 12 + b['m']) - (a['y'] * 12 + a['m']) != 1:
            die(f"gap between {a['y']}-{a['m']:02d} and {b['y']}-{b['m']:02d}")
    last = out_months[-1]
    lag = (today.year * 12 + today.month) - (last['y'] * 12 + last['m'])
    if lag > MAX_LAG_MONTHS:
        die(f"newest month {last['y']}-{last['m']:02d} is {lag} months old -- source may have stopped")

    if os.path.exists(args.out):
        with open(args.out) as f:
            try:
                old = json.load(f)
            except json.JSONDecodeError:
                old = {}
        if len(out_months) < len(old.get('months', [])):
            die(f"new file has {len(out_months)} months, committed has {len(old['months'])}")
        if old.get('months') == out_months:
            print(f"✓ unchanged ({len(out_months)} months through {last['y']}-{last['m']:02d})")
            return 0

    doc = {'source': 'ERA5 monthly averaged reanalysis, 850 hPa (Copernicus C3S)',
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

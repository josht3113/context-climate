#!/usr/bin/env python3
"""
One-off data build for public/air-masses.html (Air Masses tool).

Writes two files:

  public/air-masses-climo.json
      ERA5 monthly averaged reanalysis, 1991-2020 mean for January and July,
      1 deg global grid: 2 m temperature, 2 m dew point, skin temperature,
      10 m u/v wind, land-sea mask, sea-ice cover.

  public/air-masses-2014.json
      ERA5 hourly reanalysis, 6-hourly frames 2014-01-03 00 UTC .. 2014-01-08 18 UTC,
      1 deg grid over North America: 2 m temperature, 2 m dew point, mean sea-level
      pressure, 10 m u/v wind.

Fields are packed as uint8: value = offset + scale * byte (255 = missing), base64.
Grids are row-major, north first, west first.

Needs CDSAPI_KEY (repository secret). Run by .github/workflows/air-masses-data.yml.
"""
import base64
import glob
import json
import os
import sys
import zipfile

import numpy as np

URL = os.environ.get('CDSAPI_URL', 'https://cds.climate.copernicus.eu/api')

PACK = {  # name: (offset, scale)
    't2m': (-85.0, 0.6), 'd2m': (-85.0, 0.6), 'skt': (-85.0, 0.6),
    'u10': (-20.0, 0.16), 'v10': (-20.0, 0.16),
    'lsm': (0.0, 1 / 250), 'siconc': (0.0, 1 / 250),
    'msl': (940.0, 0.45),
}
KELVIN = {'t2m', 'd2m', 'skt'}


def client():
    import cdsapi
    key = os.environ.get('CDSAPI_KEY')
    if not key:
        sys.exit('CDSAPI_KEY is not set')
    return cdsapi.Client(url=URL, key=key, quiet=True, progress=False)


def nc_files(target):
    """CDS may hand back a zip of several netCDF files; return paths to netCDFs."""
    if zipfile.is_zipfile(target):
        out = target + '.d'
        os.makedirs(out, exist_ok=True)
        with zipfile.ZipFile(target) as z:
            z.extractall(out)
        return sorted(glob.glob(os.path.join(out, '**', '*.nc'), recursive=True))
    return [target]


def load(target):
    from netCDF4 import Dataset
    data, lat, lon, times = {}, None, None, None
    for p in nc_files(target):
        ds = Dataset(p)
        for k in ('latitude', 'lat'):
            if k in ds.variables:
                lat = np.array(ds.variables[k][:], dtype=float)
        for k in ('longitude', 'lon'):
            if k in ds.variables:
                lon = np.array(ds.variables[k][:], dtype=float)
        for k in ('valid_time', 'time'):
            if k in ds.variables:
                times = np.array(ds.variables[k][:], dtype=float)
        for name in PACK:
            if name in ds.variables:
                v = ds.variables[name]
                v.set_auto_maskandscale(True)
                a = np.ma.filled(v[:].astype(float), np.nan)
                data[name] = a
        ds.close()
    return data, lat, lon, times


def pack(a, name):
    off, sc = PACK[name]
    a = np.array(a, dtype=float)
    if name in KELVIN:
        a = a - 273.15
    if name == 'msl':
        a = a / 100.0
    b = np.round((a - off) / sc)
    b = np.where(np.isfinite(b), np.clip(b, 0, 254), 255).astype(np.uint8)
    return {'offset': off, 'scale': sc, 'b64': base64.b64encode(b.tobytes()).decode()}


def roll_lon(a, lon):
    """0..359 -> -180..179"""
    lon = np.where(lon >= 180, lon - 360, lon)
    order = np.argsort(lon)
    return a[..., order], lon[order]


def climo():
    tgt = 'climo.nc'
    if not os.path.exists(tgt):
        client().retrieve('reanalysis-era5-single-levels-monthly-means', {
            'product_type': ['monthly_averaged_reanalysis'],
            'variable': ['2m_temperature', '2m_dewpoint_temperature', 'skin_temperature',
                         '10m_u_component_of_wind', '10m_v_component_of_wind',
                         'land_sea_mask', 'sea_ice_cover'],
            'year': [str(y) for y in range(1991, 2021)],
            'month': ['01', '07'],
            'time': ['00:00'],
            'grid': ['1.0', '1.0'],
            'data_format': 'netcdf',
            'download_format': 'unarchived',
        }, tgt)
    data, lat, lon, times = load(tgt)
    import datetime as dt
    months = np.array([(dt.datetime(1970, 1, 1) + dt.timedelta(seconds=float(t))).month for t in times])
    out = {'source': 'ERA5 monthly averaged reanalysis (Copernicus C3S), 1991-2020 mean',
           'units': {'t2m': 'degC', 'd2m': 'degC', 'skt': 'degC', 'u10': 'm/s', 'v10': 'm/s',
                     'lsm': 'fraction', 'siconc': 'fraction'},
           'fields': {}}
    for name, a in data.items():
        for m in (1, 7):
            sel = a[months == m]
            mean = np.nanmean(sel, axis=0) if name != 'lsm' else sel[0]
            if name == 'siconc':
                mean = np.where(np.isfinite(mean), mean, np.nan)
            mean, lon2 = roll_lon(mean, lon)
            if name == 'lsm':
                out['fields']['lsm'] = pack(mean, 'lsm')
            else:
                out['fields'][f'{name}_{m}'] = pack(mean, name)
    out['grid'] = {'lat0': float(lat[0]), 'dlat': float(lat[1] - lat[0]), 'nlat': int(len(lat)),
                   'lon0': float(lon2[0]), 'dlon': float(lon2[1] - lon2[0]), 'nlon': int(len(lon2))}
    # sanity
    t1 = data['t2m'][months == 1].mean(axis=0) - 273.15
    assert -60 < np.nanmin(t1) < -20 and 20 < np.nanmax(t1) < 45, (np.nanmin(t1), np.nanmax(t1))
    with open('public/air-masses-climo.json', 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('climo ok', out['grid'], list(out['fields']))


def case2014():
    tgt = 'jan2014.nc'
    if not os.path.exists(tgt):
        client().retrieve('reanalysis-era5-single-levels', {
            'product_type': ['reanalysis'],
            'variable': ['2m_temperature', '2m_dewpoint_temperature', 'mean_sea_level_pressure',
                         '10m_u_component_of_wind', '10m_v_component_of_wind'],
            'year': ['2014'], 'month': ['01'],
            'day': ['03', '04', '05', '06', '07', '08'],
            'time': ['00:00', '06:00', '12:00', '18:00'],
            'area': [72, -150, 12, -45],
            'grid': ['1.0', '1.0'],
            'data_format': 'netcdf',
            'download_format': 'unarchived',
        }, tgt)
    data, lat, lon, times = load(tgt)
    order = np.argsort(times)
    import datetime as dt
    out = {'source': 'ERA5 hourly reanalysis (Copernicus C3S), 6-hourly frames',
           'times': [(dt.datetime(1970, 1, 1) + dt.timedelta(seconds=float(times[i]))).strftime('%Y-%m-%dT%H:%MZ')
                     for i in order],
           'grid': {'lat0': float(lat[0]), 'dlat': float(lat[1] - lat[0]), 'nlat': int(len(lat)),
                    'lon0': float(lon[0]), 'dlon': float(lon[1] - lon[0]), 'nlon': int(len(lon))},
           'fields': {}}
    for name, a in data.items():
        out['fields'][name] = pack(a[order], name)
    print('2014 ok', out['grid'], len(out['times']))
    with open('public/air-masses-2014.json', 'w') as f:
        json.dump(out, f, separators=(',', ':'))


if __name__ == '__main__':
    which = sys.argv[1:] or ['climo', '2014']
    if '2014' in which:
        case2014()
    if 'climo' in which:
        climo()

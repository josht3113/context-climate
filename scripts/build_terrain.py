#!/usr/bin/env python3
"""Build public/terrain-conus.json: a 0.1° elevation grid for the lower 48 and the
roster stations' elevations, for the US Weather Hours Map's shading between stations.

Elevation: AWS Terrain Tiles (Terrarium PNG, zoom 6, ~2 km pixels; public, no key),
averaged over each 0.1° cell; sea and lakes below 0 m are stored as 0.
Station elevations: OurAirports airports.csv (elevation_ft), matched by ICAO id;
stations it lacks fall back to the grid on the page.

Output: {src, built, lon0, lat0, d, nx, ny, z: base64 Int16 little-endian, row-major
from (lat0, lon0) northward/eastward, el: {ICAO: metres}}

  pip install numpy pillow
  python3 scripts/build_terrain.py [--out public/terrain-conus.json]
"""
import argparse, base64, csv, io, json, math, os, re, sys, time, urllib.request
from datetime import date

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TILE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
AIRPORTS = 'https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv'
Z = 6
LON0, LON1, LAT0, LAT1, D = -125.0, -66.5, 24.0, 49.6, 0.1
SUB = 4   # samples per cell side


def get(url, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            if k == tries - 1:
                raise
            print(f'  retry {url}: {e}', file=sys.stderr)
            time.sleep(3 * (k + 1))


def world_px(lon, lat):
    n = 256 * 2 ** Z
    x = (lon + 180) / 360 * n
    s = np.sin(np.radians(lat))
    y = (0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return x, y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(ROOT, 'public', 'terrain-conus.json'))
    a = ap.parse_args()

    nx, ny = round((LON1 - LON0) / D), round((LAT1 - LAT0) / D)
    # cell sub-sample centers
    off = (np.arange(SUB) + 0.5) / SUB
    lon = LON0 + (np.arange(nx)[:, None] + off[None, :]).ravel() * D
    lat = LAT0 + (np.arange(ny)[:, None] + off[None, :]).ravel() * D
    LON, LAT = np.meshgrid(lon, lat)
    X, Y = world_px(LON, LAT)
    tx0, tx1 = int(X.min() // 256), int(X.max() // 256)
    ty0, ty1 = int(Y.min() // 256), int(Y.max() // 256)
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), dtype=np.float32)
    print(f'tiles x {tx0}-{tx1}, y {ty0}-{ty1}: {(tx1 - tx0 + 1) * (ty1 - ty0 + 1)}')
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            im = np.asarray(Image.open(io.BytesIO(get(TILE.format(z=Z, x=tx, y=ty)))).convert('RGB'), dtype=np.float32)
            elev = im[:, :, 0] * 256 + im[:, :, 1] + im[:, :, 2] / 256 - 32768
            mosaic[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = elev
    px = np.clip((X - tx0 * 256).astype(int), 0, mosaic.shape[1] - 1)
    py = np.clip((Y - ty0 * 256).astype(int), 0, mosaic.shape[0] - 1)
    samp = np.maximum(mosaic[py, px], 0)
    grid = samp.reshape(ny, SUB, nx, SUB).mean(axis=(1, 3))
    z = np.round(grid).astype('<i2')
    if not (2500 < z.max() < 4500 and z[z > 0].size > 0.5 * z.size):
        raise SystemExit(f'implausible grid: max {z.max()}, land share {z[z > 0].size / z.size:.2f}')

    roster = open(os.path.join(ROOT, 'public', 'station-roster.js'), encoding='utf-8').read()
    ids = set(re.findall(r'\["([A-Z0-9]{3,5})",', roster))
    el = {}
    for r in csv.DictReader(io.StringIO(get(AIRPORTS).decode('utf-8'))):
        for key in (r.get('ident'), r.get('gps_code'), r.get('icao_code')):
            if key in ids and key not in el and r.get('elevation_ft'):
                el[key] = round(float(r['elevation_ft']) * 0.3048)
    print(f'grid {nx}×{ny}, max {z.max()} m; station elevations {len(el)}/{len(ids)}')

    out = {'src': 'AWS Terrain Tiles (Terrarium z6), 0.1° cell means; OurAirports station elevations',
           'built': date.today().isoformat(), 'lon0': LON0, 'lat0': LAT0, 'd': D, 'nx': nx, 'ny': ny,
           'z': base64.b64encode(z.tobytes()).decode('ascii'), 'el': dict(sorted(el.items()))}
    with open(a.out, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(f'wrote {a.out} ({os.path.getsize(a.out) / 1024:.0f} KB)')


if __name__ == '__main__':
    main()

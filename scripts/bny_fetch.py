"""One-off data fetch for the Building New York tab (ESSRT pp. 6-7 tool).
Elevation (ETOPO 2022 / terrain tiles), state bedrock maps (USGS), rock columns (Macrostrat).
Every source is tried independently; failures are logged and skipped."""
import io, json, os, sys, time, zipfile, gzip, math, traceback
import requests
OUT = 'data/building-ny'
os.makedirs(OUT, exist_ok=True)
W, E, S, N = -81.0, -70.0, 39.3, 46.0
UA = {'User-Agent': 'contextclimate.io data job (education)'}
def log(*a):
    print(*a, flush=True)
def get(url, tries=3, timeout=180, **kw):
    last = None
    for i in range(tries):
        try:
            r = requests.get(url, headers=UA, timeout=timeout, **kw)
            if r.status_code == 200 and len(r.content) > 0:
                return r
            last = 'HTTP %s' % r.status_code
        except Exception as ex:
            last = repr(ex)
        time.sleep(4 + 4 * i)
    log('  FAIL', url[:140], last)
    return None
def step(name, fn):
    log('==', name)
    try:
        fn()
    except Exception:
        log('  ERROR in', name); traceback.print_exc()

def etopo():
    srcs = [
      ('etopo2022_30s.nc', 'https://www.ngdc.noaa.gov/thredds/ncss/global/ETOPO2022/30s/30s_bed_elev_netcdf/ETOPO_2022_v1_30s_N90W180_bed.nc?var=z&north=%g&west=%g&east=%g&south=%g&horizStride=1&accept=netcdf' % (N, W, E, S)),
      ('etopo2022_60s.nc', 'https://www.ngdc.noaa.gov/thredds/ncss/global/ETOPO2022/60s/60s_bed_elev_netcdf/ETOPO_2022_v1_60s_N90W180_bed.nc?var=z&north=%g&west=%g&east=%g&south=%g&horizStride=1&accept=netcdf' % (N, W, E, S)),
      ('etopo180.nc', 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude[(%g):1:(%g)][(%g):1:(%g)]' % (S, N, W, E)),
      ('srtm15plus_30s.nc', 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/srtm15plus.nc?z[(%g):2:(%g)][(%g):2:(%g)]' % (S, N, W, E)),
    ]
    for fn, u in srcs:
        r = get(u, tries=2, timeout=300)
        if r is not None:
            open(os.path.join(OUT, fn), 'wb').write(r.content); log('  saved', fn, len(r.content))

def terrarium():
    import numpy as np
    from PIL import Image
    z = 8; n = 2 ** z
    def tx(lon): return int((lon + 180) / 360 * n)
    def ty(lat): return int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    x0, x1, y0, y1 = tx(W), tx(E), ty(N), ty(S)
    H = (y1 - y0 + 1) * 256; Wd = (x1 - x0 + 1) * 256
    arr = np.full((H, Wd), -32768, np.int16); ok = 0
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            r = get('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png' % (z, x, y), tries=3, timeout=60)
            if r is None: continue
            a = np.asarray(Image.open(io.BytesIO(r.content)).convert('RGB')).astype(np.float32)
            e = a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768
            arr[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = np.clip(np.round(e), -32767, 32767).astype(np.int16); ok += 1
    np.savez_compressed(os.path.join(OUT, 'terrarium_z8.npz'), z=arr, meta=np.array([z, x0, y0, x1, y1]))
    log('  terrarium tiles ok', ok, arr.shape)

def usgs():
    import shapefile
    for st in ['NY', 'PA', 'NJ', 'CT', 'MA', 'VT', 'NH', 'RI']:
        r = get('https://mrdata.usgs.gov/geology/state/shp/%s.zip' % st, tries=2, timeout=300)
        if r is None: continue
        log('  ', st, 'zip', len(r.content))
        try:
            zf = zipfile.ZipFile(io.BytesIO(r.content)); names = zf.namelist(); log('   files', names[:30])
            shp = [n for n in names if n.lower().endswith('.shp') and ('poly' in n.lower() or 'geol' in n.lower()) and 'fault' not in n.lower() and 'arc' not in n.lower() and 'dike' not in n.lower()]
            shp = sorted(shp, key=lambda n: ('poly' not in n.lower(), len(n)))
            if not shp: continue
            base = shp[0][:-4]
            sf = shapefile.Reader(shp=io.BytesIO(zf.read(base + '.shp')), dbf=io.BytesIO(zf.read(base + '.dbf')), shx=io.BytesIO(zf.read(base + '.shx')))
            fields = [f[0] for f in sf.fields[1:]]; log('   fields', fields, 'n', len(sf))
            feats = []
            for sr in sf.iterShapeRecords():
                sh = sr.shape
                if not sh.points: continue
                bb = sh.bbox
                if bb[2] < W or bb[0] > E or bb[3] < S or bb[1] > N: continue
                parts = list(sh.parts) + [len(sh.points)]
                rings = [[[round(p[0], 4), round(p[1], 4)] for p in sh.points[parts[i]:parts[i + 1]]] for i in range(len(parts) - 1)]
                feats.append({'p': {k: (v if isinstance(v, (int, float)) else str(v)) for k, v in zip(fields, sr.record)}, 'r': rings})
            with gzip.open(os.path.join(OUT, 'geol_%s.json.gz' % st), 'wt') as f: json.dump({'fields': fields, 'feats': feats}, f)
            log('   saved', st, len(feats))
            for n in names:
                if n.lower().endswith('.csv') or n.lower().endswith('.txt'):
                    pass
        except Exception:
            traceback.print_exc()
        for kind in ['units', 'ages', 'lith']:
            r2 = get('https://mrdata.usgs.gov/geology/state/csv/%s%s.csv' % (st, kind), tries=1, timeout=60)
            if r2 is not None: open(os.path.join(OUT, '%s%s.csv' % (st, kind)), 'wb').write(r2.content)

def macrostrat():
    r = get('https://macrostrat.org/api/v2/columns?project_id=1&format=geojson_bare', timeout=300)
    ids = []
    if r is not None:
        gj = r.json(); keep = []
        for f in gj.get('features', []):
            g = f['geometry']; cs = g['coordinates']
            pts = []
            def walk(c):
                if isinstance(c[0], (int, float)): pts.append(c)
                else:
                    for q in c: walk(q)
            walk(cs)
            cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
            if W - 1.5 <= cx <= E + 1 and S - 1 <= cy <= N + 1:
                keep.append(f); ids.append(f['properties'].get('col_id'))
        json.dump({'type': 'FeatureCollection', 'features': keep}, open(os.path.join(OUT, 'macrostrat_columns.geojson'), 'w'))
        log('  columns kept', ids)
    if not ids: ids = [305, 306, 311, 312, 313, 315]
    r = get('https://macrostrat.org/api/v2/units?col_id=%s&response=long&format=json' % ','.join(str(i) for i in ids), timeout=300)
    if r is not None:
        open(os.path.join(OUT, 'macrostrat_units.json'), 'wb').write(r.content); log('  units bytes', len(r.content))
    r = get('https://macrostrat.org/api/v2/columns?col_id=%s&response=long&format=json' % ','.join(str(i) for i in ids), timeout=300)
    if r is not None: open(os.path.join(OUT, 'macrostrat_columns_long.json'), 'wb').write(r.content)

def macrostrat_tiles():
    z = 7; n = 2 ** z
    def tx(lon): return int((lon + 180) / 360 * n)
    def ty(lat): return int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    os.makedirs(os.path.join(OUT, 'mvt'), exist_ok=True); ok = 0
    for x in range(tx(W), tx(E) + 1):
        for y in range(ty(N), ty(S) + 1):
            r = get('https://tiles.macrostrat.org/carto/%d/%d/%d.mvt' % (z, x, y), tries=2, timeout=90)
            if r is not None:
                open(os.path.join(OUT, 'mvt', '%d_%d_%d.mvt' % (z, x, y)), 'wb').write(r.content); ok += 1
    log('  mvt tiles', ok)

step('etopo', etopo)
step('terrarium', terrarium)
step('usgs', usgs)
step('macrostrat', macrostrat)
step('macrostrat tiles', macrostrat_tiles)
log('sizes:')
for root, d, fs in os.walk(OUT):
    for f in fs:
        p = os.path.join(root, f); log('  ', p, os.path.getsize(p))

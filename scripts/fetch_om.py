"""One-off fetch for Orders of Magnitude. Saves raw sources to om-out/ with a manifest."""
import json, math, os, sys, time, urllib.request, urllib.parse, traceback
OUT = sys.argv[1] if len(sys.argv) > 1 else 'om-out'
ONLY = set(filter(None, (sys.argv[2] if len(sys.argv) > 2 else '').split(',')))
os.makedirs(OUT, exist_ok=True)
LAT, LON = 40.8381611, -73.6306472
UA = {'User-Agent': 'contextclimate.io orders-of-magnitude (education)'}
man = {}
def get(name, url, fn, minbytes=2000, tries=3):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=300) as r:
                b = r.read(); ct = r.headers.get('Content-Type', '')
            ok = len(b) >= minbytes and 'xml' not in ct and 'html' not in ct.lower()
            p = os.path.join(OUT, fn)
            with open(p if ok else p + '.err.txt', 'wb') as f: f.write(b)
            man[name] = {'url': url, 'bytes': len(b), 'ct': ct, 'ok': ok}
            print(name, len(b), ct, ok, flush=True)
            if ok: return True
        except Exception as e:
            man[name] = {'url': url, 'err': repr(e)}; print(name, 'ERR', e, flush=True)
        time.sleep(4)
    return False
def merc(lat, lon):
    x = lon * 20037508.342789244 / 180
    y = math.log(math.tan((90 + lat) * math.pi / 360)) * 6378137
    return x, y
def bbox3857(width_m, aspect=1.0):
    k = 1 / math.cos(math.radians(LAT))   # mercator scale factor
    cx, cy = merc(LAT, LON); hw = width_m / 2 * k; hh = hw / aspect
    return f'{cx-hw},{cy-hh},{cx+hw},{cy+hh}'
def want(s): return not ONLY or s in ONLY

# 1. aerial: NYS orthos (latest) and NAIP, square frames 10^1.5 .. 10^4
if want('aerial'):
    for svc in ['https://orthos.its.ny.gov/arcgis/rest/services/wms?f=json',
                'https://orthos.its.ny.gov/arcgis/rest/services?f=json']:
        get('nys_catalog_' + str(len(man)), svc, 'nys_catalog_%d.json' % len(man), minbytes=50)
    for e in [1.5, 2.0, 2.5, 3.0, 3.5, 4.0]:
        bb = bbox3857(10 ** e)
        tag = ('%.1f' % e).replace('.', 'p')
        q = f'bbox={bb}&bboxSR=3857&imageSR=3857&size=2048,2048&format=jpg&f=image'
        get('nys_' + tag, 'https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer/export?' + q, f'nys_{tag}.jpg')
        get('naip_' + tag, 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?' + q, f'naip_{tag}.jpg')

# 2. Sentinel-2 cloudless (EOX, 2016 = CC BY 4.0) in EPSG:4326 boxes
if want('s2'):
    boxes = {'s2_c': 0.16, 's2_b': 1.0, 's2_a': 7.0}   # half-height in degrees of latitude
    for nm, hh in boxes.items():
        hw = hh / math.cos(math.radians(LAT))
        bb = f'{LON-hw},{LAT-hh},{LON+hw},{LAT+hh}'
        for lyr in ['s2cloudless', 's2cloudless_3857', 's2cloudless-2020']:
            url = ('https://tiles.maps.eox.at/wms?service=WMS&request=GetMap&version=1.1.1&styles=&format=image/jpeg'
                   f'&layers={lyr}&srs=EPSG:4326&bbox={bb}&width=4096&height=3100')
            if get(f'{nm}_{lyr}', url, f'{nm}_{lyr}.jpg', minbytes=20000): break

# 3. global Earth: Blue Marble NG June, Black Marble, VIIRS true color for 2026-06-15
if want('earth'):
    for u in ['https://eoimages.gsfc.nasa.gov/images/imagerecords/74000/74342/world.topo.bathy.200406.3x21600x10800.jpg',
              'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/74000/74342/world.topo.bathy.200406.3x21600x10800.jpg']:
        if get('bluemarble_jun', u, 'bluemarble_200406_21600.jpg', minbytes=1e6): break
    for u in ['https://eoimages.gsfc.nasa.gov/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg',
              'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg']:
        if get('blackmarble', u, 'blackmarble_2016_3600.jpg', minbytes=1e5): break
    for lyr in ['VIIRS_NOAA20_CorrectedReflectance_TrueColor', 'VIIRS_SNPP_CorrectedReflectance_TrueColor', 'MODIS_Aqua_CorrectedReflectance_TrueColor']:
        okall = True
        for i, (x0, x1) in enumerate([(-180, -90), (-90, 0), (0, 90), (90, 180)]):
            url = ('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&STYLES='
                   f'&LAYERS={lyr}&SRS=EPSG:4326&BBOX={x0},-90,{x1},90&WIDTH=4096&HEIGHT=8192&FORMAT=image/jpeg&TIME=2026-06-15')
            okall &= get(f'gibs_{lyr}_{i}', url, f'gibs_{lyr}_{i}.jpg', minbytes=50000)
        if okall: break
    get('moon_lroc', 'https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_2k.tif', 'moon_lroc_2k.tif', minbytes=1e5)

# 4. JPL Horizons geocentric equatorial vectors at 2026-06-15 18:30 UTC
if want('horizons'):
    for cmd in ['10', '301', '199', '299', '499', '599', '699', '799', '899', '-31', '-32', '-98']:
        q = {'format': 'text', 'COMMAND': f"'{cmd}'", 'EPHEM_TYPE': "'VECTORS'", 'CENTER': "'coord@399'",
             'COORD_TYPE': "'GEODETIC'", 'SITE_COORD': f"'{LON},{LAT},0.05'",
             'START_TIME': "'2026-06-15 18:30'", 'STOP_TIME': "'2026-06-15 18:31'", 'STEP_SIZE': "'1m'",
             'REF_PLANE': "'FRAME'", 'OUT_UNITS': "'KM-S'", 'VEC_TABLE': "'2'", 'CSV_FORMAT': "'YES'"}
        get('hz_' + cmd, 'https://ssd.jpl.nasa.gov/api/horizons.api?' + urllib.parse.urlencode(q), f'hz_{cmd}.txt', minbytes=500)
        time.sleep(1)

# 5. VizieR catalogs: 2MRS (Huchra+ 2012) and Local Group (McConnachie 2012)
if want('vizier'):
    for nm, src in [('2mrs', 'J/ApJS/199/26/table3'), ('mcconnachie', 'J/AJ/144/4/table2'), ('mcconnachie1', 'J/AJ/144/4/table1')]:
        for host in ['https://vizier.cds.unistra.fr', 'https://vizier.cfa.harvard.edu']:
            url = f'{host}/viz-bin/asu-tsv?-source={src}&-out.max=unlimited&-out.all'
            if get('viz_' + nm, url, f'viz_{nm}.tsv', minbytes=2000): break

json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)

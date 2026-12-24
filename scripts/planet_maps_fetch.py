#!/usr/bin/env python3
"""One-off fetch of global image maps for the Planet Rotation & Tilt tool.
Downloads source mosaics (NASA / USGS / Wikimedia Commons), reduces them to
4096-wide JPEGs in data/planet-maps/, and writes a log of what was found."""
import json, os, subprocess, re, time, urllib.parse
import requests

OUT = 'data/planet-maps'
TMP = '/tmp/pm'
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
UA = {'User-Agent': 'contextclimate-edu-tool/1.0 (https://contextclimate.io; josht3113)'}
LOG = []
def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.append(s)

def fp(name):
    return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + urllib.parse.quote(name)

CAND = json.load(open('scripts/planet_maps_candidates.json'))

def head(url):
    try:
        r = requests.head(url, headers=UA, allow_redirects=True, timeout=40)
        return r.status_code, int(r.headers.get('content-length', 0))
    except Exception as e:
        return 'ERR ' + str(e)[:80], 0

def fetch(key, url, maxbytes):
    st, size = head(url)
    log(f'  HEAD {st} {size/1e6:.1f} MB {url}')
    if st != 200 or size > maxbytes: return None
    ext = os.path.splitext(urllib.parse.urlparse(url).path)[1].lower() or '.bin'
    dst = f'{TMP}/{key}{ext}'
    rc = subprocess.call(['curl', '-sSL', '--fail', '-A', UA['User-Agent'], '--max-time', '1500', '-o', dst, url])
    if rc != 0 or not os.path.exists(dst) or os.path.getsize(dst) < 20000:
        log('  download failed rc', rc); return None
    return dst

def reduce(src, key, width):
    info = subprocess.run(['gdalinfo', '-json', src], capture_output=True, text=True)
    try:
        j = json.loads(info.stdout); w, h = j['size']; nb = len(j['bands'])
        dt = j['bands'][0]['type']
    except Exception:
        log('  gdalinfo failed', info.stderr[:200]); return False
    log(f'  source {w}x{h} bands={nb} type={dt}')
    ow = min(width, w); oh = round(ow * h / w)
    dst = f'{OUT}/{key}.jpg'
    cmd = ['gdal_translate', '-q', '-of', 'JPEG', '-co', 'QUALITY=92', '-r', 'average',
           '-outsize', str(ow), str(oh)]
    if dt != 'Byte': cmd += ['-ot', 'Byte', '-scale']
    if nb >= 4: cmd += ['-b', '1', '-b', '2', '-b', '3']
    if nb == 2: cmd += ['-b', '1']
    r = subprocess.run(cmd + [src, dst], capture_output=True, text=True)
    if r.returncode != 0:
        log('  gdal_translate failed', r.stderr[:300]); return False
    if os.path.exists(dst + '.aux.xml'): os.remove(dst + '.aux.xml')
    log(f'  wrote {dst} {ow}x{oh} {os.path.getsize(dst)/1e6:.2f} MB')
    return True

def run_downloads():
    for key, spec in CAND['download'].items():
        log(f'== {key}')
        done = False
        for url in spec['urls']:
            if url.startswith('commons:'): url = fp(url[8:])
            src = fetch(key, url, spec.get('max_mb', 1500) * 1e6)
            if not src: continue
            if spec.get('keep_png'):
                dst = f'{OUT}/{key}.png'
                subprocess.call(['cp', src, dst]); log('  kept', dst, os.path.getsize(dst)); done = True
            else:
                done = reduce(src, key, spec.get('width', 4096))
            try: os.remove(src)
            except OSError: pass
            if done:
                log('  SOURCE', url); break
        if not done: log('  ** nothing worked for', key)

def usgs_index():
    return
def _unused():
    log('== USGS planetarymaps mosaic index')
    try:
        t = requests.get('https://planetarymaps.usgs.gov/mosaic/', headers=UA, timeout=60).text
        names = sorted(set(re.findall(r'href="([^"]+\.(?:tif|jpg|png|cub))"', t)))
        log('  files listed:', len(names))
        for n in names:
            if re.search(r'Mercury|Venus|Mars_Viking|Pluto|Charon|Neptune|Uranus|Saturn|Jupiter|Triton', n):
                log('  ', n)
        if not names: log('  raw head:', t[:600].replace('\n', ' '))
    except Exception as e:
        log('  index failed', e)

def commons_search():
    api = 'https://commons.wikimedia.org/w/api.php'
    for q in CAND['search']:
        time.sleep(6)
        log(f'== commons search: {q}')
        try:
            r = requests.get(api, headers=UA, timeout=60, params={
                'action': 'query', 'format': 'json', 'generator': 'search', 'gsrsearch': q,
                'gsrnamespace': 6, 'gsrlimit': 14, 'prop': 'imageinfo',
                'iiprop': 'size|extmetadata', 'iiextmetadatafilter': 'LicenseShortName|Artist'}).json()
            if 'error' in r: log('  api error', str(r['error'])[:200])
            pages = sorted(r.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 0))
            for p in pages:
                ii = (p.get('imageinfo') or [{}])[0]; em = ii.get('extmetadata', {})
                art = re.sub('<[^>]+>', '', em.get('Artist', {}).get('value', ''))[:50]
                log(f"   {p['title']} | {ii.get('width')}x{ii.get('height')} | {em.get('LicenseShortName', {}).get('value')} | {art}")
        except Exception as e:
            log('  search failed', e)

if __name__ == '__main__':
    stage = CAND.get('stage', 'all')
    if stage in ('all', 'search'): usgs_index(); commons_search()
    if stage in ('all', 'download'): run_downloads()
    open(f'{OUT}/fetch.log', 'w').write('\n'.join(LOG) + '\n')

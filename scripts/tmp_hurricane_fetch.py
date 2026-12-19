#!/usr/bin/env python3
"""TEMPORARY (delete with branch tmp-hurricane-fetch): pull raw sources for the
ENSO Hurricane Charts 2026 refresh into fetch/. Failures are logged, not fatal."""
import os, re, time, requests
OUT = 'fetch'; os.makedirs(OUT, exist_ok=True)
S = requests.Session(); S.headers['User-Agent'] = 'contextclimate-hurricane-charts/1.0 (+https://contextclimate.io)'
LOG = open(os.path.join(OUT, 'fetch.log'), 'w')
def log(*a):
    m = ' '.join(str(x) for x in a); print(m); LOG.write(m + '\n'); LOG.flush()
def get(url, binary=False):
    for i in range(3):
        try:
            r = S.get(url, timeout=120); r.raise_for_status(); return r.content if binary else r.text
        except Exception as e:
            log('  retry', i + 1, url, e); time.sleep(4 * (i + 1))
    log('FAILED', url); return None
def save(name, data):
    if data is None: return
    mode = 'wb' if isinstance(data, bytes) else 'w'
    with open(os.path.join(OUT, name), mode) as f: f.write(data)
    log('saved', name, len(data))

# 1. HURDAT2 (Atlantic + NE Pacific), newest files
idx = get('https://www.nhc.noaa.gov/data/hurdat/')
if idx:
    for pat in (r'hurdat2-1851-\d{4}-\d+\.txt', r'hurdat2-nepac-1949-\d{4}-\d+\.txt'):
        names = sorted(set(re.findall(pat, idx)))
        log('hurdat candidates', names[-3:])
        if names: save(names[-1], get('https://www.nhc.noaa.gov/data/hurdat/' + names[-1]))

# 2. Operational best tracks (b-decks) for 2025 and 2026: AL, EP, CP
os.makedirs(os.path.join(OUT, 'btk'), exist_ok=True)
for year in (2025, 2026):
    for base in (f'https://ftp.nhc.noaa.gov/atcf/archive/{year}/', 'https://ftp.nhc.noaa.gov/atcf/btk/'):
        lst = get(base)
        if not lst: continue
        names = sorted(set(re.findall(r'b(?:al|ep|cp)\d{2}%d\.dat(?:\.gz)?' % year, lst)))
        log(base, year, len(names))
        for n in names:
            if os.path.exists(os.path.join(OUT, 'btk', n.replace('.gz', ''))) or os.path.exists(os.path.join(OUT, 'btk', n)):
                continue
            save('btk/' + n, get(base + n, binary=True))

# 3. CSU real-time season statistics + November verification report (cross-check)
root = get('https://tropical.atmos.colostate.edu/Realtime/')
save('csu_realtime_root.html', root)
if root:
    for href in sorted(set(re.findall(r'href="([^"]*loc=[^"]*)"', root)))[:12]:
        url = requests.compat.urljoin('https://tropical.atmos.colostate.edu/Realtime/', href.replace('&amp;', '&'))
        save('csu_' + re.sub(r'[^A-Za-z0-9]+', '_', href)[-60:] + '.html', get(url))
save('csu_2026-11.pdf', get('https://tropical.colostate.edu/Forecast/2026-11.pdf', binary=True))
save('csu_2025-11.pdf', get('https://tropical.colostate.edu/Forecast/2025-11.pdf', binary=True))

# 4. ENSO: ENS ONI page (source of the tool's codes) + CPC ONI as fallback
save('ens_oni.html', get('https://www.webberweather.com/ensemble-oceanic-nino-index.html'))
save('cpc_oni.ascii.txt', get('https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt'))
log('done')

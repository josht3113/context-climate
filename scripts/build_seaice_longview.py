#!/usr/bin/env python3
"""Arctic monthly sea ice extent, 1850 to present -> public/seaice-longview.json.

1850-1978: NSIDC G10010 v2 (static, scripts/data/g10010_arctic_monthly.json), shifted by each
calendar month's mean difference from the Sea Ice Index over the 1979-2017 overlap.
1979-present: NSIDC Sea Ice Index v4 monthly extent (N_MM_extent_v4.0.csv).

  python scripts/build_seaice_longview.py             # download the monthly CSVs and build
  python scripts/build_seaice_longview.py --local DIR # use CSVs already in DIR
"""
import sys, os, json, datetime as dt
import requests

URL = 'https://noaadata.apps.nsidc.org/NOAA/G02135/north/monthly/data/N_{m:02d}_extent_v4.0.csv'
OVERLAP = (1979, 2017)


def sii(local):
    out = {}
    for m in range(1, 13):
        if local:
            text = open(os.path.join(local, f'N_{m:02d}_extent_v4.0.csv')).read()
        else:
            r = requests.get(URL.format(m=m), timeout=60); r.raise_for_status(); text = r.text
        for line in text.splitlines()[1:]:
            f = [x.strip() for x in line.split(',')]
            if len(f) < 5 or not f[0].isdigit():
                continue
            v = float(f[4])
            if v > 0:
                out[(int(f[0]), m)] = v
    return out


def main():
    local = sys.argv[sys.argv.index('--local') + 1] if '--local' in sys.argv else None
    g = json.load(open('scripts/data/g10010_arctic_monthly.json'))
    G = {}
    for t, e, s in zip(g['months'], g['extent'], g['observed_share']):
        G[(int(t[:4]), int(t[5:7]))] = (e, s)
    S = sii(local)
    last = max(S)
    if (dt.date.today() - dt.date(*last, 1)).days > 75:
        raise SystemExit(f'Sea Ice Index monthly data stale (last {last})')
    offsets = []
    for m in range(1, 13):
        d = [S[(y, m)] - G[(y, m)][0] for y in range(OVERLAP[0], OVERLAP[1] + 1) if (y, m) in S and (y, m) in G]
        if len(d) < 35:
            raise SystemExit(f'overlap too short for month {m}')
        offsets.append(round(sum(d) / len(d), 4))
    years = list(range(1850, last[0] + 1))
    ext, src, obs = {}, {}, {}
    for y in years:
        e, s, o = [], [], []
        for m in range(1, 13):
            if (y, m) in S and y >= 1979:
                e.append(round(S[(y, m)], 3)); s.append('S'); o.append(1)
            elif (y, m) in G and y < 1979:
                e.append(round(G[(y, m)][0] + offsets[m - 1], 3)); s.append('G'); o.append(G[(y, m)][1])
            else:
                e.append(None); s.append(None); o.append(None)
        ext[str(y)], src[str(y)], obs[str(y)] = e, ''.join(c or '-' for c in s), o
    # the unshifted G10010 over the overlap, for comparison
    overlap_g = {str(y): [G[(y, m)][0] if (y, m) in G else None for m in range(1, 13)] for y in range(OVERLAP[0], OVERLAP[1] + 1)}
    json.dump({
        'units': 'million km2', 'updated_through': f'{last[0]}-{last[1]:02d}',
        'generated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        'method': f'1850-1978 from G10010 v2 shifted by the {OVERLAP[0]}-{OVERLAP[1]} mean difference to the Sea Ice Index for each calendar month; 1979 onward Sea Ice Index v4.',
        'offsets_by_month': offsets,
        'sources': {'G': {'name': g['source'], 'url': g['dataset_url'], 'citation': g['citation']},
                    'S': {'name': 'NSIDC Sea Ice Index v4 (G02135), monthly extent', 'url': 'https://nsidc.org/data/g02135'}},
        'extent': ext, 'source': src, 'observed_share': obs, 'g10010_overlap': overlap_g,
    }, open('public/seaice-longview.json', 'w'), separators=(',', ':'))
    print('long view written through', last, 'offsets', offsets)


if __name__ == '__main__':
    main()

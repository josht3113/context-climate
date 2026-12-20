#!/usr/bin/env python3
"""Build public/data/climate-trends.json for the Climate Trends Lab.

    python3 scripts/build_climate_trends_data.py <folder of downloaded source files>

Each record is parsed and validated on its own. A source that is missing or
fails validation keeps the series already in the committed JSON, and its name
is written to <folder>/FAILURES so the workflow can go red after committing
the good ones. Nothing is ever written as a placeholder.

One-off modes (not run by the workflow):
    --frederikse <global_basin_timeseries.xlsx>   -> scripts/data/frederikse2020_gmsl.csv
    --scenarios                                   -> scripts/data/climate-trends-scenarios.json
       (needs `pip install fair==1.6.4 scipy` for the RCMIP SSP files, and
        public/data/carbon-cycle.json for the observed-blended emissions)

Sources
  co2      NOAA GML Mauna Loa annual mean CO2                 co2_annmean_mlo.txt
  temp     NASA GISTEMP v4 global annual (J-D) anomaly        gistemp.csv
  sea      Frederikse et al. 2020 (1900-1992, committed csv) + AVISO altimetry aviso_gmsl.txt
  battery  NOAA CO-OPS 8518750 monthly mean sea level         coops_battery_all.csv
  ohc      NOAA NCEI 0-2000 m pentadal ocean heat content     ohc_pent_2000.dat
  ph       HOT Station ALOHA surface CO2 product              hot_surface_co2.txt
  gis/ais  GFZ GravIS RL06 basin-average ice mass             gravis_GIS.asc / gravis_AIS.asc
  ice      NSIDC Sea Ice Index September extent               nsidc_n09.csv
"""
import csv, datetime, json, os, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'data', 'climate-trends.json')
FRED = os.path.join(ROOT, 'scripts', 'data', 'frederikse2020_gmsl.csv')
SCEN = os.path.join(ROOT, 'scripts', 'data', 'climate-trends-scenarios.json')
TODAY = datetime.date.today()
# A calendar year counts only once it is over; "yesterday" keeps Jan 1 honest.
LAST_FULL_YEAR = (TODAY - datetime.timedelta(days=1)).year - 1


class Bad(Exception):
    pass


def need(cond, msg):
    if not cond:
        raise Bad(msg)


def lines(folder, name):
    p = os.path.join(folder, name)
    need(os.path.exists(p), name + ' missing')
    txt = open(p, encoding='utf-8', errors='replace').read()
    need('<html' not in txt[:2000].lower(), name + ' is an HTML page')
    return txt.splitlines()


def annual(pairs, min_n, upto=None):
    """pairs: (decimal year, value). Mean per calendar year with at least min_n values."""
    by = defaultdict(list)
    for t, v in pairs:
        by[int(t)].append(v)
    ys = sorted(y for y in by if len(by[y]) >= min_n and (upto is None or y <= upto))
    return ys, [sum(by[y]) / len(by[y]) for y in ys]


def rnd(v, d):
    return [round(x, d) for x in v]


# ───────── parsers ─────────
def co2(folder):
    x, y = [], []
    for l in lines(folder, 'co2_annmean_mlo.txt'):
        if l.startswith('#') or not l.strip():
            continue
        p = l.split()
        x.append(int(p[0])); y.append(float(p[1]))
    need(x and x[0] == 1959 and x[-1] >= 2025, 'CO2 years %s-%s' % (x[:1], x[-1:]))
    need(x == list(range(x[0], x[-1] + 1)), 'CO2 has a missing year')
    need(310 < y[0] < 320 and all(300 < v < 600 for v in y) and y[-1] > y[0] + 100, 'CO2 values out of range')
    return {'x': x, 'y': rnd(y, 2)}


def temp(folder):
    rows = list(csv.reader(lines(folder, 'gistemp.csv')))
    hd = next(i for i, r in enumerate(rows) if r and r[0] == 'Year')
    j = rows[hd].index('J-D')
    x, y = [], []
    for r in rows[hd + 1:]:
        if len(r) > j and r[0].isdigit() and '*' not in r[j]:
            x.append(int(r[0])); y.append(float(r[j]))
    need(x and x[0] == 1880 and x[-1] >= 2025, 'GISTEMP years %s-%s' % (x[:1], x[-1:]))
    need(x == list(range(x[0], x[-1] + 1)), 'GISTEMP has a missing year')
    need(all(-1 < v < 3 for v in y) and y[-1] > 0.8, 'GISTEMP values out of range')
    b = [v for a, v in zip(x, y) if 1951 <= a <= 1980]
    need(abs(sum(b) / len(b)) < 0.03, 'GISTEMP 1951-1980 mean is not zero')
    return {'x': x, 'y': rnd(y, 2)}


def sea(folder):
    fx, fy = [], []
    for r in csv.DictReader(open(FRED)):
        fx.append(int(r['year'])); fy.append(float(r['gmsl_mm']))
    need(fx[0] == 1900 and fx[-1] == 2018, 'Frederikse csv years')
    pairs = []
    for l in lines(folder, 'aviso_gmsl.txt'):
        p = l.split()
        if len(p) >= 2:
            try:
                pairs.append((float(p[0]), float(p[1]) * 1000.0))     # m -> mm
            except ValueError:
                pass
    need(len(pairs) > 1100 and 1993 <= pairs[0][0] < 1993.1, 'AVISO start/length')
    ax, ay = annual(pairs, 34, LAST_FULL_YEAR)                           # ~37 ten-day cycles a year
    need(ax[0] == 1993 and ax == list(range(1993, ax[-1] + 1)) and ax[-1] >= 2025, 'AVISO annual years')
    f = dict(zip(fx, fy)); a = dict(zip(ax, ay))
    ov = range(1993, 2019)
    shift = sum(f[v] for v in ov) / len(ov) - sum(a[v] for v in ov) / len(ov)
    # the two should agree year by year once shifted
    d = [abs(a[v] + shift - f[v]) for v in ov]
    need(max(d) < 14 and sum(d) / len(d) < 6, 'AVISO and Frederikse disagree over 1993-2018')
    x = fx[:fx.index(1993)] + ax
    y = fy[:fx.index(1993)] + [a[v] + shift for v in ax]
    y = [v - y[0] for v in y]                                            # 1900 = 0
    need(150 < y[x.index(2018)] < 260 and y[-1] > y[x.index(2018)], 'sea level values out of range')
    return {'x': x, 'y': rnd(y, 1), 'splice': 1993}


def battery(folder):
    rows = lines(folder, 'coops_battery_all.csv')
    hd = [h.strip() for h in rows[0].split(',')]
    need(hd[:2] == ['Year', 'Month'] and 'MSL' in hd, 'CO-OPS header')
    j = hd.index('MSL')
    pairs = []
    for l in rows[1:]:
        p = l.split(',')
        if len(p) > j and p[0].strip().isdigit() and p[j].strip():
            pairs.append((int(p[0]), float(p[j]) * 1000.0))
    x, y = annual(pairs, 10, LAST_FULL_YEAR)
    need(x[0] == 1856 and 1900 in x and x[-1] >= 2025 and len(x) > 150, 'Battery years')
    z = y[x.index(1900)]
    y = [v - z for v in y]
    need(250 < y[-1] < 600 and -200 < min(y) < 0, 'Battery values out of range')
    return {'x': x, 'y': rnd(y, 0)}


def ohc(folder):
    x, y = [], []
    for l in lines(folder, 'ohc_pent_2000.dat'):
        p = l.split()
        if len(p) >= 2 and p[0][0].isdigit():
            x.append(int(float(p[0]))); y.append(float(p[1]) * 10.0)     # 10^22 J -> ZJ
    need(x and x[0] == 1957 and x[-1] >= 2023 and x == list(range(x[0], x[-1] + 1)), 'OHC years')
    need(-200 < y[0] < 0 and 200 < y[-1] < 600, 'OHC values out of range')
    return {'x': x, 'y': rnd(y, 1)}


def ph(folder):
    rows = [l.split('\t') for l in lines(folder, 'hot_surface_co2.txt')]
    hd = next(i for i, r in enumerate(rows) if r and r[0].strip() == 'cruise')
    names = [c.strip() for c in rows[hd]]
    jd, jp = names.index('date'), names.index('pHcalc_insitu')
    pairs = []
    for r in rows[hd + 1:]:
        if len(r) <= jp or not r[0].strip().isdigit():
            continue
        try:
            d = datetime.datetime.strptime(r[jd].strip(), '%d-%b-%y').date()
            v = float(r[jp])
        except ValueError:
            continue
        if d.year > TODAY.year:
            d = d.replace(year=d.year - 100)
        if v > 0:
            pairs.append((d.year + 0.5, v))
    x, y = annual(pairs, 6, LAST_FULL_YEAR)
    need(x and x[0] <= 1990 and x[-1] >= 2024, 'HOT years %s-%s' % (x[:1], x[-1:]))
    need(all(7.95 < v < 8.2 for v in y) and y[-1] < y[0], 'HOT pH out of range')
    return {'x': x, 'y': rnd(y, 3)}


def gravis(name):
    def parse(folder):
        pairs = []
        for l in lines(folder, name):
            if l.startswith('#') or not l.strip():
                continue
            p = l.split()
            pairs.append((float(p[0]), float(p[1])))
        need(len(pairs) > 200 and 2002.2 < pairs[0][0] < 2002.4, 'GravIS start/length')
        by = defaultdict(list)
        for t, v in pairs:
            by[int(t)].append((t, v))
        x, y = [], []
        for yr in sorted(by):
            v = by[yr]
            done = yr <= LAST_FULL_YEAR or (len(v) >= 11)
            if len(v) >= 9 and done:
                x.append(yr); y.append(sum(b for _, b in v) / len(v))
        need(x[0] == 2003 and x[-1] >= 2025 and 2017 not in x and 2018 not in x, 'GravIS annual years ' + str(x))
        z = y[0]
        y = [v - z for v in y]
        need(y[-1] < -800, 'GravIS mass change out of range')
        return {'x': x, 'y': rnd(y, 0), 'fx': rnd([t for t, _ in pairs], 3), 'fy': rnd([v - z for _, v in pairs], 0)}
    return parse


def ice(folder):
    x, y = [], []
    for l in lines(folder, 'nsidc_n09.csv')[1:]:
        p = [c.strip() for c in l.split(',')]
        if len(p) >= 5 and p[0].isdigit() and float(p[4]) > 0:
            x.append(int(p[0])); y.append(float(p[4]))
    need(x and x[0] == 1979 and x[-1] >= 2025 and x == list(range(1979, x[-1] + 1)), 'NSIDC years')
    need(all(3 < v < 8.5 for v in y), 'NSIDC extent out of range')
    return {'x': x, 'y': rnd(y, 2)}


# id, parser, display fields (the page reads these as they are)
RECORDS = [
    ('co2', co2, dict(name='Carbon dioxide', chip='Carbon dioxide', axis='CO₂ (ppm)', unit='ppm', dec=1, rdec=2,
                      place='Mauna Loa, Hawaii', src='NOAA Global Monitoring Laboratory and Scripps Institution of Oceanography',
                      note='Yearly average.')),
    ('temp', temp, dict(name='Global temperature', chip='Temperature', axis='Temperature difference from 1951–1980 (°C)', unit='°C', dec=2, rdec=3,
                        place='Land and ocean, global', src='NASA GISS Surface Temperature Analysis (GISTEMP v4)',
                        note='Yearly average compared with the 1951–1980 average.')),
    ('sea', sea, dict(name='Global sea level', chip='Sea level', axis='Sea level change since 1900 (mm)', unit='mm', dec=0, rdec=2,
                      place='Global average', src='Frederikse and others (2020) tide-gauge reconstruction to 1992; AVISO satellite altimetry (CNES, LEGOS, CLS, Copernicus Marine Service) from 1993',
                      note='Tide gauges before 1993, satellites from 1993.')),
    ('battery', battery, dict(name='Battery sea level', chip='The Battery', axis='Sea level change since 1900 (mm)', unit='mm', dec=0, rdec=2,
                              place='The Battery, New York City', src='NOAA CO-OPS station 8518750, monthly mean sea level',
                              note='Measured against the land, which is sinking here. Years with fewer than 10 months are left out.')),
    ('ohc', ohc, dict(name='Ocean heat', chip='Ocean heat', axis='Ocean heat content change (ZJ)', unit='ZJ', dec=0, rdec=2,
                      place='Global ocean, surface to 2,000 m', src='NOAA National Centers for Environmental Information (Levitus and others, 2012, updated)',
                      note='Each point is a 5-year average centered on that year. 1 ZJ = 10²¹ joules.')),
    ('ph', ph, dict(name='Ocean pH', chip='Ocean pH', axis='Surface ocean pH', unit='pH', dec=3, rdec=4,
                    place='Station ALOHA, north of Hawaii', src='Hawaii Ocean Time-series (Dore and others, 2009, updated)',
                    note='Yearly average of about ten research cruises. Years with fewer than 6 cruises are left out.')),
    ('gis', gravis('gravis_GIS.asc'), dict(name='Greenland ice', chip='Greenland ice', axis='Ice mass change since 2003 (Gt)', unit='Gt', dec=0, rdec=1,
                                           place='Greenland Ice Sheet', src='GRACE and GRACE-FO satellites, GFZ GravIS RL06 (Sasgen and others)',
                                           note='Yearly averages; the thin line is each month. No yearly point for 2017–2018, between the two satellite missions. 1 Gt = 1 billion metric tons.')),
    ('ais', gravis('gravis_AIS.asc'), dict(name='Antarctic ice', chip='Antarctic ice', axis='Ice mass change since 2003 (Gt)', unit='Gt', dec=0, rdec=1,
                                           place='Antarctic Ice Sheet', src='GRACE and GRACE-FO satellites, GFZ GravIS RL06 (Sasgen and others)',
                                           note='Yearly averages; the thin line is each month. No yearly point for 2017–2018, between the two satellite missions. 1 Gt = 1 billion metric tons.')),
    ('ice', ice, dict(name='Arctic sea ice', chip='Arctic sea ice', axis='September sea ice extent (million km²)', unit='million km²', dec=2, rdec=3,
                      place='Arctic Ocean, September average', src='NSIDC Sea Ice Index, version 4',
                      note='September is the month with the least ice.')),
]


# ───────── one-off modes ─────────
def mode_frederikse(xlsx):
    import openpyxl
    ws = openpyxl.load_workbook(xlsx, read_only=True)['Global']
    rows = list(ws.iter_rows(values_only=True))
    j = rows[0].index('Observed GMSL [mean]')
    out = [(int(r[0]), float(r[j])) for r in rows[1:] if r[0]]
    assert out[0][0] == 1900 and out[-1][0] == 2018 and len(out) == 119
    with open(FRED, 'w') as f:
        f.write('year,gmsl_mm\n')
        for y, v in out:
            f.write('%d,%.2f\n' % (y, v))
    print('wrote', FRED, out[0], out[-1])


def mode_scenarios():
    """Emission paths, the non-CO2 part of each AR6 scenario's warming, and the sea-level fit."""
    import numpy as np, pandas as pd, fair
    from scipy.optimize import least_squares
    cc = json.load(open(os.path.join(ROOT, 'public', 'data', 'carbon-cycle.json')))
    d = os.path.join(os.path.dirname(fair.__file__), 'SSPs', 'data')
    F = pd.read_csv(os.path.join(d, 'rcmip-radiative-forcing-annual-means-5-1-0-ssp-only.csv'))
    y0 = cc['y0']
    yrs = list(range(2020, 2101))
    TCRE, T2020, KN = 0.45, 1.25, 0.5

    def emis(sc, a, b):       # GtCO2/yr, fossil + land use, observed to histEnd then the scenario
        s = cc['scen'][sc]
        return [(s['fos'][y - y0] + s['luc'][y - y0]) * 3.664 for y in range(a, b + 1)]

    def nonco2(sc):           # warming from everything except CO2, compared with 2020 (deg C)
        g = F[(F.Scenario == sc) & (F.Region == 'World')]
        an = g[g.Variable == 'Effective Radiative Forcing|Anthropogenic'].iloc[0]
        c = g[g.Variable == 'Effective Radiative Forcing|Anthropogenic|CO2'].iloc[0]
        v = np.array([float(an[str(y)]) - float(c[str(y)]) for y in range(2010, 2101)])
        vs = np.convolve(np.pad(v, 5, mode='edge'), np.ones(11) / 11, mode='valid')[10:]
        return KN * (vs - vs[0])

    def temp_path(e, n):
        e = np.array(e)
        cum = np.concatenate([[0], np.cumsum((e[:-1] + e[1:]) / 2)])
        return T2020 + TCRE * cum / 1000 + np.array(n)

    scen, T = {}, {}
    for sc in ('ssp126', 'ssp245', 'ssp370'):
        e, n = emis(sc, 2020, 2100), nonco2(sc)
        T[sc] = temp_path(e, n)
        scen[sc] = {'e': rnd(e, 2), 'n': rnd(list(n), 3)}
    # AR6 WGI Table 9.9 medians, m above 1995-2014: (2050, 2100)
    SL = {'ssp126': (0.19, 0.44), 'ssp245': (0.20, 0.56), 'ssp370': (0.22, 0.68)}
    S2020 = 0.065

    def sl(Tp, a, tb):
        return S2020 + np.concatenate([[0], np.cumsum(a * ((Tp[:-1] + Tp[1:]) / 2 - tb))])

    def res(p):
        out = []
        for sc in SL:
            s = sl(T[sc], p[0], p[1])
            out += [s[30] - SL[sc][0], s[80] - SL[sc][1]]
        return out
    fit = least_squares(res, [0.003, 0.2])
    a, tb = fit.x
    AR6T = {'ssp126': (1.5, 1.7, 1.8), 'ssp245': (1.5, 2.0, 2.7), 'ssp370': (1.5, 2.1, 3.6)}   # Table SPM.1
    chk = {}
    for sc in T:
        yy = np.array(yrs)
        got = [float(T[sc][(yy >= p) & (yy <= q)].mean()) for p, q in ((2021, 2040), (2041, 2060), (2081, 2100))]
        s = sl(T[sc], a, tb)
        chk[sc] = {'T': rnd(got, 2), 'T_ar6': AR6T[sc], 'SL': rnd([float(s[30]), float(s[80])], 3), 'SL_ar6': SL[sc]}
        assert max(abs(g - w) for g, w in zip(got, AR6T[sc])) < 0.2, (sc, got)
        assert max(abs(g - w) for g, w in zip(chk[sc]['SL'], SL[sc])) < 0.03, (sc, chk[sc])
    out = {'years': [2020, 2100], 'tcre': TCRE, 't2020': T2020, 'slA': round(float(a) * 1000, 3), 'slTb': round(float(tb), 3), 's2020': S2020 * 1000,
           'histEnd': cc['histEnd'], 'hist': {'x0': 1950, 'e': rnd(emis('ssp245', 1950, cc['histEnd']), 2)}, 'scen': scen, 'check': chk}
    json.dump(out, open(SCEN, 'w'), separators=(',', ':'))
    print('wrote', SCEN)
    print(json.dumps(chk, indent=1))
    print('sea level: %.3f mm/yr per degC above %.3f degC' % (a * 1000, tb))


# ───────── main ─────────
def main(folder):
    old = {}
    if os.path.exists(OUT):
        try:
            old = {r['id']: r for r in json.load(open(OUT))['records']}
        except Exception:
            old = {}
    recs, fails = [], []
    for rid, fn, meta in RECORDS:
        try:
            r = fn(folder)
            need(len(r['x']) == len(r['y']) and len(r['x']) >= 15, 'too few points')
            prev = old.get(rid)
            if prev:      # never step backwards or lose history
                need(r['x'][-1] >= prev['x'][-1], 'ends earlier than the committed series')
                need(len(r['x']) >= len(prev['x']) - 1, 'lost years compared with the committed series')
            r.update(id=rid, **meta)
            print('ok   %-8s %d-%d  n=%d  last=%s' % (rid, r['x'][0], r['x'][-1], len(r['x']), r['y'][-1]))
        except Exception as e:
            fails.append('%s: %s' % (rid, e))
            print('FAIL %-8s %s' % (rid, e))
            if rid not in old:
                continue
            r = old[rid]
            r.update(meta)
        recs.append(r)
    if len(recs) < len(RECORDS) and not old:
        print('first build needs every source; nothing written')
        sys.exit(1)
    scen = json.load(open(SCEN))
    scen.pop('check', None)
    body = {'records': recs, 'scen': scen}
    if os.path.exists(OUT):
        cur = json.load(open(OUT)); cur.pop('generated', None)
        if cur == body:
            print('no change')
            body = None
    if body:
        body = dict(generated=TODAY.isoformat(), **body)
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        json.dump(body, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
        print('wrote', OUT, os.path.getsize(OUT), 'bytes')
    if fails:
        open(os.path.join(folder, 'FAILURES'), 'w').write('\n'.join(fails) + '\n')
        sys.exit(0)


if __name__ == '__main__':
    if len(sys.argv) >= 3 and sys.argv[1] == '--frederikse':
        mode_frederikse(sys.argv[2])
    elif len(sys.argv) >= 2 and sys.argv[1] == '--scenarios':
        mode_scenarios()
    elif len(sys.argv) == 2:
        main(sys.argv[1])
    else:
        print(__doc__)
        sys.exit(2)

#!/usr/bin/env python3
"""Hurricane Climatology — build public/hurricane-climatology.json from data/hurricane/.

Sources: NHC HURDAT2 (Atlantic best tracks) and NOAA OISST v2.1 1991-2020 monthly climatology.
  climatology window 1944-2025 (origins, occurrence, motion, peak of season, seasons)
  return periods     1926-2025 (100 years), tropical hurricanes only (HU status), center within 50 n mi
"""
import json, os, sys, base64, datetime as dt
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from hurr_hurdat import parse, dense, dist_km, genesis, named

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'data/hurricane')
OUT = os.path.join(ROOT, 'public/hurricane-climatology.json')
CL0, CL1 = 1944, 2025
RP0, RP1 = 1926, 2025
NY = CL1 - CL0 + 1
NM = 1.852
TROP = {'TD', 'TS', 'HU', 'SD', 'SS'}

S = parse(os.path.join(SRC, 'hurdat2.txt'))
man = json.load(open(os.path.join(SRC, 'manifest.json')))

# ── grid for climatology fields ──────────────────────────────────────────
LON0, LON1, LAT0, LAT1, DG = -100.0, -10.0, 5.0, 50.0, 0.5
glon = np.arange(LON0 + DG / 2, LON1, DG); glat = np.arange(LAT0 + DG / 2, LAT1, DG)
NX, NYG = len(glon), len(glat)
GLA, GLO = np.meshgrid(glat, glon, indexing='ij')

# frames: for each month Jun..Oct offsets 0,5,..,25 days; Nov offset 0. window = calendar month at offset 0, else 30 days
FR = []
for m in range(6, 12):
    offs = [0] if m == 11 else [0, 5, 10, 15, 20, 25]
    for o in offs:
        s = dt.date(2001, m, 1) + dt.timedelta(days=o)
        if o == 0:
            e = (dt.date(2001, m + 1, 1) if m < 12 else dt.date(2002, 1, 1)) - dt.timedelta(days=1)
        else:
            e = s + dt.timedelta(days=29)
        FR.append((s, e, o == 0))
def doy(d): return (dt.date(2001, d.month, d.day if not (d.month == 2 and d.day == 29) else 28) - dt.date(2001, 1, 1)).days
def in_win(d, f):
    k = doy(d); return doy(f[0]) <= k <= doy(f[1])

CLS = [s for s in S if CL0 <= s['year'] <= CL1 and named(s)]
print('named storms', CL0, CL1, len(CLS))
DEN = {id(s): dense(s, 1.0) for s in CLS}

# Regions (lon, lat polygons); everything else in the basin is "Atlantic north & west"
REG = {
 'gulf': [(-98, 17.5), (-90, 17.5), (-87.0, 21.5), (-84.9, 21.9), (-82, 23), (-81.0, 24.4), (-80.55, 25.3), (-80.55, 31.5), (-98, 31.5)],
 'carib': [(-90, 8), (-60.5, 8), (-60.5, 18.2), (-64.5, 18.6), (-67, 18.4), (-68.5, 18.4), (-71.5, 18.2), (-74.2, 20.1), (-77, 19.9), (-80, 21.6), (-84.9, 21.9), (-87.0, 21.5), (-90, 17.5)],
 'trop': [(-60.5, 5), (-10, 5), (-10, 23), (-60.5, 23)],
}
REG_ORDER = ['gulf', 'carib', 'trop', 'north']
from matplotlib.path import Path
RP_ = {k: Path(v) for k, v in REG.items()}
def region(lo, la):
    for k in ('gulf', 'carib', 'trop'):
        if RP_[k].contains_point((lo, la)): return k
    return 'north'

def soft_disk(d_km, r_km):
    # 1 inside r, smooth falloff over 20% beyond
    return np.clip((r_km * 1.2 - d_km) / (r_km * 0.2), 0, 1)

def to_u8(a, vmax):
    return np.clip(np.round(a / vmax * 254), 0, 254).astype(np.uint8)
def b64(a): return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

R150 = 150 * NM
def gauss(a, sig_cells):
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(a, sig_cells, mode='constant')

form = np.zeros((len(FR), NYG, NX)); occ = np.zeros((len(FR), NYG, NX))
MU = np.zeros((len(FR), 18, 36)); MV = np.zeros((len(FR), 18, 36)); MW = np.zeros((len(FR), 18, 36))   # 2.5 deg motion grid
regf = np.zeros((len(FR), 4)); nform = np.zeros(len(FR))
for fi, f in enumerate(FR):
    for s in CLS:
        g = genesis(s)
        if g and in_win(g[0].date(), f):
            d = dist_km(g[1], g[2], GLA, GLO)
            form[fi] += soft_disk(d, R150)
            regf[fi, REG_ORDER.index(region(g[2], g[1]))] += 1; nform[fi] += 1
        D = DEN[id(s)]
        pts = [(q[1], q[2], q[5]) for q in D if q[4] in TROP and in_win(q[5].date(), f)]
        if pts:
            P = np.array([(a, b) for a, b, _ in pts])
            hit = np.zeros((NYG, NX), bool)
            for la, lo in P[::3]:
                if not (LAT0 - 4 < la < LAT1 + 4 and LON0 - 5 < lo < LON1 + 5): continue
                hit |= dist_km(la, lo, GLA, GLO) <= R150
            occ[fi] += hit
            # motion
            for a, b in zip(D[:-1], D[1:]):
                if a[4] in TROP and in_win(a[5].date(), f):
                    la, lo = a[1], a[2]
                    j, i = int((la - 5) // 2.5), int((lo + 100) // 2.5)
                    if 0 <= j < 18 and 0 <= i < 36:
                        dtk = (b[0] - a[0]) or 1
                        MU[fi, j, i] += (b[2] - a[2]) * 111.2 * np.cos(np.radians(la)) / dtk
                        MV[fi, j, i] += (b[1] - a[1]) * 111.2 / dtk; MW[fi, j, i] += 1
    print('frame', f[0], f[1], int(nform[fi]), 'origins')
form *= 100 / NY; occ *= 100 / NY
form = np.array([gauss(x, 2.4) for x in form]); occ = np.array([gauss(x, 0.7) for x in occ])
from scipy.ndimage import gaussian_filter
Ws = np.array([gaussian_filter(x, 0.9) for x in MW]); U = np.array([gaussian_filter(x, 0.9) for x in MU]) / np.maximum(Ws, 1e-6)
V = np.array([gaussian_filter(x, 0.9) for x in MV]) / np.maximum(Ws, 1e-6)
U[Ws < 0.4] = 0; V[Ws < 0.4] = 0
print('form max', form.max(), 'occ max', occ.max(), 'speed max', np.hypot(U, V).max())

# ── SST ───────────────────────────────────────────────────────────────────
sm = man['sst']; sst = np.fromfile(os.path.join(SRC, 'sst_mon_ltm.bin'), np.int16).reshape(sm['shape']).astype(float)
sst[sst == -32768] = np.nan; sst /= 100
slat = sm['lat_first'] + np.arange(sm['shape'][1]) * sm['dlat']; slon = sm['lon_first'] - 360 + np.arange(sm['shape'][2]) * sm['dlon']
# 0.25 -> 0.5 deg on our grid (2x2 mean, land if any NaN majority)
iy = [np.where((slat > la - DG / 2) & (slat < la + DG / 2))[0] for la in glat]
ix = [np.where((slon > lo - DG / 2) & (slon < lo + DG / 2))[0] for lo in glon]
SST = np.full((12, NYG, NX), np.nan)
for j in range(NYG):
    for i in range(NX):
        blk = sst[:, iy[j][0]:iy[j][-1] + 1, ix[i][0]:ix[i][-1] + 1].reshape(12, -1)
        ok = np.isfinite(blk[0])
        if ok.sum() >= 2: SST[:, j, i] = np.nanmean(blk[:, ok], axis=1)
def sst_at(d):  # linear between mid-month anchors (day 15)
    k = doy(d) + 0.5; mids = [doy(dt.date(2001, m, 15)) for m in range(1, 13)]
    for m in range(12):
        a, b = mids[m], mids[(m + 1) % 12] + (365 if m == 11 else 0)
        kk = k if k >= mids[0] else k + 365
        if a <= kk < b:
            t = (kk - a) / (b - a); return SST[m] * (1 - t) + SST[(m + 1) % 12] * t
    return SST[0]
regsst = np.zeros((len(FR), 4)); w26 = np.zeros(len(FR))
coslat = np.cos(np.radians(GLA))
RM = np.zeros((4, NYG, NX), bool)
for j in range(NYG):
    for i in range(NX):
        RM[REG_ORDER.index(region(glon[i], glat[j])), j, i] = True
basin = ~((GLO > -80.6) & (GLA < 9)) & ~((GLO < -78) & (GLA < 9)) # drop E Pacific corner roughly
for fi, f in enumerate(FR):
    mid = f[0] + (f[1] - f[0]) / 2
    T = np.mean([sst_at(f[0] + dt.timedelta(days=k)) for k in range(0, (f[1] - f[0]).days + 1, 3)], axis=0)
    for r in range(4):
        m = RM[r] & np.isfinite(T)
        if r == 3: m &= (GLA < 40)       # north & west region: 23-40N
        regsst[fi, r] = np.nansum(T[m] * coslat[m]) / coslat[m].sum()
print('reg sst Sep', regsst[[i for i, f in enumerate(FR) if f[0].month == 9 and f[2]][0]])

# Pacific side of Central America isn't Atlantic — mask SST there (lon<-77 & lat<14 & west of the isthmus)
def pac(lo, la):
    return Path([(-100, 5), (-77.5, 5), (-77.5, 8.5), (-80, 9.2), (-83, 10.8), (-85.8, 12.3), (-88, 13.5), (-91.5, 14.4), (-94.5, 16.1), (-96.5, 15.7), (-100, 17.5)]).contains_point((lo, la))
PM = np.array([[pac(glon[i], glat[j]) for i in range(NX)] for j in range(NYG)])
SSTq = SST.copy(); SSTq[:, PM] = np.nan
sst_u8 = np.where(np.isfinite(SSTq), np.clip(np.round((SSTq + 2) / 0.15), 0, 254), 255).astype(np.uint8)

# ── peak of season: storms active per calendar day, per 100 years, 5-day running mean ─────
act = np.zeros((3, 365))
for s in CLS:
    days = {}
    for q in DEN[id(s)]:
        k = doy(q[5].date())
        lvl = 0
        if q[4] in ('TS', 'SS', 'HU') or (q[4] in TROP and q[3] >= 34): lvl = 1
        if q[4] == 'HU' and q[3] >= 64: lvl = 2
        if q[4] == 'HU' and q[3] >= 96: lvl = 3
        days[k] = max(days.get(k, 0), lvl)
    for k, l in days.items():
        for t in range(l): act[t, k] += 1
act *= 100 / NY
ker = np.ones(5) / 5
act_s = np.array([np.convolve(np.r_[a[-2:], a, a[:2]], ker, 'valid') for a in act])
print('peak day', np.argmax(act_s[0]), act_s[0].max(), act_s[1].max())

# ── storms (tracks) ──────────────────────────────────────────────────────
ST = [s for s in S if RP0 <= s['year'] <= CL1 and named(s)]
CODE = {'TD': 0, 'TS': 1, 'HU': 2, 'EX': 3, 'SD': 4, 'SS': 5, 'LO': 6, 'WV': 7, 'DB': 8}
def cat(w):
    return 0 if w < 34 else 1 if w < 64 else 2 if w < 83 else 3 if w < 96 else 4 if w < 113 else 5 if w < 137 else 6
storms = []
sidx = {}
for s in ST:
    F = s['fix']; t0 = F[0][0]
    pts = []
    for f in F:
        h = (f[0] - t0).total_seconds() / 3600
        pts += [round(h * 4), round(f[1] * 10), round(f[2] * 10), f[3], CODE.get(f[4], 6), 1 if f[5] == 'L' else 0]
    peak = max((f[3] for f in F if f[4] in TROP), default=0)
    g = genesis(s)
    storms.append({'id': s['id'], 'n': s['name'], 'y': s['year'], 't0': t0.strftime('%Y-%m-%dT%H'),
                   'g': (g[0] - t0).total_seconds() / 3600 if g else 0, 'pk': peak, 'p': pts,
                   'nm': 1 if named(s) else 0, 'hu': 1 if any(f[4] == 'HU' for f in F) else 0,
                   'mh': 1 if any(f[4] == 'HU' and f[3] >= 96 for f in F) else 0})
    sidx[s['id']] = len(storms) - 1

# ── coastal return periods ────────────────────────────────────────────────
sys.path.insert(0, os.path.dirname(__file__))
from hurr_coast import PTS
RPS = [s for s in S if RP0 <= s['year'] <= RP1]
RPD = [(s, np.array([(q[1], q[2], q[3]) for q in dense(s, 0.5) if q[4] == 'HU' and q[3] >= 64])) for s in RPS]
coast = []
for (nmn, stt, la, lo) in PTS:
    hits = []
    for s, a in RPD:
        if len(a) == 0: continue
        d = dist_km(la, lo, a[:, 0], a[:, 1]); m = d <= 50 * NM
        if m.any():
            w = a[m, 2].max()
            hits.append([sidx[s['id']], int(w), round(float(d.min()) / 1.609344)])
    coast.append({'n': nmn, 's': stt, 'la': la, 'lo': lo, 'h': hits})
    print(f"{nmn:24s} H {len(hits):3d}  M {sum(1 for h in hits if h[1] >= 96):2d}")

# seasons
seasons = {}
for y in range(CL0, CL1 + 1):
    ss = [s for s in storms if s['y'] == y and s['nm']]
    seasons[y] = [len(ss), sum(s['hu'] for s in ss), sum(s['mh'] for s in ss)]
def avg(y0, y1):
    a = np.array([seasons[y] for y in range(y0, y1 + 1)]); return [round(float(x), 1) for x in a.mean(0)]

out = {
 'v': 1,
 'src': {'hurdat2': man['hurdat2']['file'], 'sst': 'sst.mon.ltm.1991-2020.nc'},
 'years': {'clim': [CL0, CL1], 'rp': [RP0, RP1]},
 'grid': {'lon0': LON0 + DG / 2, 'lat0': LAT0 + DG / 2, 'd': DG, 'nx': NX, 'ny': NYG},
 'frames': [{'s': f[0].strftime('%m-%d'), 'e': f[1].strftime('%m-%d'), 'snap': f[2]} for f in FR],
 'form': {'vmax': float(form.max()), 'b64': b64(to_u8(form, form.max()))},
 'occ': {'vmax': float(occ.max()), 'b64': b64(to_u8(occ, occ.max()))},
 'motion': {'lon0': -98.75, 'lat0': 6.25, 'd': 2.5, 'nx': 36, 'ny': 18, 'scale': 0.25,
            'u': b64(np.clip(np.round(U / 0.25), -127, 127).astype(np.int8)), 'v': b64(np.clip(np.round(V / 0.25), -127, 127).astype(np.int8))},
 'regions': {'order': REG_ORDER, 'poly': REG, 'forms': regf.round(2).tolist(), 'n': nform.tolist(), 'sst': np.round(regsst, 2).tolist()},
 'sst': {'offset': -2, 'scale': 0.15, 'b64': b64(sst_u8)},
 'peak': {'named': np.round(act_s[0], 2).tolist(), 'hu': np.round(act_s[1], 2).tolist(), 'major': np.round(act_s[2], 2).tolist()},
 'storms': storms,
 'coast': coast,
 'seasons': seasons,
 'avg': {'clim': avg(CL0, CL1), 'normal': avg(1991, 2020)},
}
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('wrote', OUT, os.path.getsize(OUT))

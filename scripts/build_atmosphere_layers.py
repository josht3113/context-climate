"""Data for public/atmosphere-layers.html (Layers of the Atmosphere).

Writes the `const ATM=...` block embedded in the tool.
  0-86 km  : U.S. Standard Atmosphere 1976 (temperature, pressure)
  86-100 km: blended into NRLMSIS 2.0
  >100 km  : NRLMSIS 2.0 annual mean at 40.8 N (12 months x 8 local times),
             solar min (F10.7 = 70, Ap = 4) and solar max (F10.7 = 180, Ap = 15)
  Water vapor and ozone: AFGL 1986 U.S. Standard profile (Anderson et al. 1986, via joseki)
  Dry air: N2 78.084 %, O2 20.948 %, Ar 0.934 %, CO2 425 ppm (NOAA global mean, Aug 2026: 424.7)
  Sunlight absorption: overhead Sun, Beer-Lambert with representative cross sections.
Requires: pip install pymsis joseki
Usage: python3 scripts/build_atmosphere_layers.py > /tmp/atm-data.js
"""
import json, sys
import numpy as np, pymsis, joseki

k = 1.380649e-23; g0 = 9.80665; Rg = 8.31432; M0 = 0.0289644; r0 = 6356.766

# ── U.S. Standard Atmosphere 1976, 0-86 km ──
Hb = [0, 11, 20, 32, 47, 51, 71, 84.8520]; Lb = [-6.5, 0, 1.0, 2.8, 0, -2.8, -2.0]
Tb = [288.15]; Pb = [101325.0]
for i in range(7):
    T0 = Tb[i]; L = Lb[i] / 1000; dh = (Hb[i + 1] - Hb[i]) * 1000; T1 = T0 + L * dh; Tb.append(T1)
    Pb.append(Pb[i] * np.exp(-g0 * M0 * dh / (Rg * T0)) if L == 0 else Pb[i] * (T1 / T0) ** (-g0 * M0 / (Rg * L)))
def us76(zkm):
    H = r0 * zkm / (r0 + zkm); i = min(6, max(j for j in range(7) if Hb[j] <= H + 1e-12))
    L = Lb[i] / 1000; dh = (H - Hb[i]) * 1000; T = Tb[i] + L * dh
    P = Pb[i] * np.exp(-g0 * M0 * dh / (Rg * Tb[i])) if L == 0 else Pb[i] * (T / Tb[i]) ** (-g0 * M0 / (Rg * L))
    return T, P

# ── NRLMSIS 2.0 annual / diurnal mean ──
alts = np.arange(80, 601, 2.0)
V = pymsis.Variable
SPEC = {'N2': V.N2, 'O2': V.O2, 'O': V.O, 'He': V.HE, 'H': V.H, 'Ar': V.AR, 'N': V.N}
def msis_mean(f107, ap):
    acc = None; n = 0
    for m in range(1, 13):
        for h in range(0, 24, 3):
            d = np.datetime64(f'2026-{m:02d}-15T{h:02d}:00')
            r = np.squeeze(pymsis.calculate(d, -73.1, 40.8, alts, f107s=[f107], f107as=[f107], aps=[[ap] * 7], version=2.0))
            r = np.nan_to_num(r, nan=0.0); acc = r if acc is None else acc + r; n += 1
    return acc / n
MS = {'min': msis_mean(70, 4), 'max': msis_mean(180, 15)}
def lin(sol, col, z): return np.interp(z, alts, MS[sol][:, col])
def logi(sol, col, z): return np.exp(np.interp(z, alts, np.log(np.maximum(MS[sol][:, col], 1e-30))))

af = joseki.make(identifier="afgl_1986-us_standard"); az = af.z.values
z = np.concatenate([np.arange(0, 120, 0.5), np.arange(120, 600.001, 2.0)])
xH2O = np.interp(z, az, af.x_H2O.values, right=0); xO3 = np.interp(z, az, af.x_O3.values, right=0)
DRY = {'N2': 0.780840, 'O2': 0.209476, 'Ar': 0.009340, 'CO2': 0.000425}
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

out = {'z': z.round(2).tolist()}
GASES = ['N2', 'O2', 'Ar', 'O', 'He', 'H', 'CO2', 'H2O', 'O3']
prof = {}
for sol in ['min', 'max']:
    T = np.zeros_like(z); P = np.zeros_like(z); fr = {g: np.zeros_like(z) for g in GASES}
    t86, p86 = us76(86.0)
    for i, zz in enumerate(z):
        if zz <= 86: t, p = us76(zz)
        else:
            tm = lin(sol, V.TEMPERATURE, zz); w = sm(91, 100, zz); t = (1 - w) * 186.87 + w * tm
            pm = sum(logi(sol, c, zz) for c in SPEC.values()) * k * tm
            Hs = Rg * 186.87 / (M0 * g0 * (r0 / (r0 + zz)) ** 2) / 1000
            p76 = p86 * np.exp(-(zz - 86) / Hs); w2 = sm(86, 100, zz); p = np.exp((1 - w2) * np.log(p76) + w2 * np.log(pm))
        T[i] = t; P[i] = p
        h2o, o3 = xH2O[i], xO3[i]
        homo = {g: DRY[g] * (1 - h2o) for g in DRY}; homo.update({'O': 0, 'He': 0, 'H': 0, 'H2O': h2o, 'O3': o3})
        if zz >= 86:
            d = {s: logi(sol, c, zz) for s, c in SPEC.items()}; tot = sum(d.values())
            het = {s: d[s] / tot for s in SPEC}; het.update({'CO2': DRY['CO2'] * het['N2'] / DRY['N2'] * (1 - sm(86, 100, zz)), 'H2O': h2o, 'O3': o3})
            w = sm(86, 100, zz)
        else: het, w = homo, 0
        for g in GASES: fr[g][i] = (1 - w) * homo.get(g, 0) + w * het.get(g, 0)
    prof[sol] = (T, P, fr)

# ── sunlight absorption (overhead Sun) ──
BANDS = {'xeuv': [(0.6, {'N2': 2.3e-17, 'O2': 2.4e-17, 'O': 1.0e-17}), (0.4, {'N2': 1.5e-18, 'O2': 2.0e-18, 'O': 1.0e-18})],
         'uvc':  [(1.0, {'O3': 1.1e-17})],
         'uvb':  [(1/3, {'O3': 1.4e-18}), (1/3, {'O3': 3.9e-19}), (1/3, {'O3': 1.2e-19})],
         'vis':  [(1.0, {'O3': 3.3e-21})]}
dz = np.diff(z) * 1e5
f4 = lambda a: [float('%.4g' % v) for v in a]
for sol in ['min', 'max']:
    T, P, fr = prof[sol]; n = P / (k * T) / 1e6
    o = {'T': np.round(T, 1).tolist(), 'lnP': np.round(np.log(P), 4).tolist()}
    for g in ['N2', 'O2', 'Ar', 'O', 'He', 'H']: o[g] = f4(fr[g])
    ab = {}
    for b, parts in BANDS.items():
        q = np.zeros_like(z); tr = np.zeros_like(z)
        for w, sig in parts:
            kk = sum(s * n * fr[g] for g, s in sig.items()); tau = np.zeros_like(z)
            for i in range(len(z) - 2, -1, -1): tau[i] = tau[i + 1] + 0.5 * (kk[i] + kk[i + 1]) * dz[i]
            q += w * kk * np.exp(-tau); tr += w * np.exp(-tau)
        ab[b] = {'q': [float('%.3g' % v) for v in q / q.max()], 'tr': f4(tr)}
    o['abs'] = ab; out[sol] = o
T, P, fr = prof['min']
out['CO2'] = f4(fr['CO2']); out['H2O'] = f4(fr['H2O']); out['O3'] = f4(fr['O3'])
nO3 = P / (k * T) / 1e6 * fr['O3']; m = z <= 120
out['ozoneDU'] = round(float(np.trapezoid(nO3[m], z[m] * 1e5) / 2.6867e16), 1)
sys.stdout.write('const ATM=' + json.dumps(out, separators=(',', ':')) + ';\n')

#!/usr/bin/env python3
"""Build public/data/carbon-cycle.json for The Carbon Cycle (public/carbon-cycle.html).

One-off build (the data is static; rerun when the Global Carbon Budget updates).

Inputs
  --owid    owid-co2-data.csv (Our World in Data mirror of the Global Carbon Budget;
            https://github.com/owid/co2-data) - fossil CO2 and land-use change, World
  --rcmip   folder holding rcmip-emissions-annual-means-5-1-0-ssp-only.csv and
            rcmip-concentrations-annual-means-5-1-0-ssp-only.csv (RCMIP v5.1.0, the CMIP6 / IPCC AR6
            SSP emissions and concentrations; shipped inside the `fair` 1.6.4 wheel, fair/SSPs/data/)
  NOAA GML global annual mean CO2 (co2_annmean_gl.txt) and the 2015-2024 global monthly
  record (co2_mm_gl.txt) are copied below as constants (file created Dec 16 2026).

Output: annual series 1750-2100 (history, then three AR6 scenarios), a seasonal cycle and an
ocean carbonate table (PyCO2SYS).
"""
import argparse, json, math, sys
import numpy as np
import pandas as pd

GTC_PER_PPM = 2.124          # Global Carbon Budget conversion
MTCO2_PER_GTC = 3664.0
OCEAN_SHARE = 170 / (170 + 230)   # IPCC AR6 WGI Table 5.1, 1750-2019 cumulative ocean vs land sink
SCEN = ['ssp126', 'ssp245', 'ssp370']
Y0, Y_HIST_END, Y_END = 1750, 2025, 2100

NOAA_GL_ANNUAL = {  # NOAA GML global annual mean, ppm
 1979: 336.86, 1980: 338.91, 1981: 340.11, 1982: 340.85, 1983: 342.53, 1984: 344.07, 1985: 345.54,
 1986: 346.97, 1987: 348.68, 1988: 351.16, 1989: 352.79, 1990: 354.06, 1991: 355.40, 1992: 356.09,
 1993: 356.83, 1994: 358.33, 1995: 360.18, 1996: 361.93, 1997: 363.04, 1998: 365.70, 1999: 367.79,
 2000: 368.96, 2001: 370.57, 2002: 372.58, 2003: 375.14, 2004: 376.94, 2005: 378.98, 2006: 381.15,
 2007: 382.90, 2008: 385.02, 2009: 386.50, 2010: 388.75, 2011: 390.62, 2012: 392.65, 2013: 395.40,
 2014: 397.34, 2015: 399.65, 2016: 403.07, 2017: 405.22, 2018: 407.61, 2019: 410.08, 2020: 412.44,
 2021: 414.70, 2022: 417.08, 2023: 419.35, 2024: 422.79, 2025: 425.63}
# Mean of (monthly average - trend), NOAA global monthly 2015-2024, Jan..Dec, ppm
SEASON = [1.08, 1.39, 1.64, 1.82, 1.62, 0.53, -1.33, -2.86, -2.84, -1.52, -0.16, 0.63]


def rcmip(folder):
    e = pd.read_csv(f'{folder}/rcmip-emissions-annual-means-5-1-0-ssp-only.csv')
    c = pd.read_csv(f'{folder}/rcmip-concentrations-annual-means-5-1-0-ssp-only.csv')
    yrs = list(range(Y0, Y_END + 1))
    def series(df, sc, var):
        row = df[(df.Scenario == sc) & (df.Region == 'World') & (df.Variable == var)]
        if len(row) != 1:
            sys.exit(f'missing {sc} {var}')
        s = pd.Series({y: row.iloc[0].get(str(y), np.nan) for y in yrs}, dtype=float)
        return s.interpolate(limit_area='inside')
    out = {}
    for sc in SCEN:
        out[sc] = {
            'fos': series(e, sc, 'Emissions|CO2|MAGICC Fossil and Industrial') / MTCO2_PER_GTC,
            'luc': series(e, sc, 'Emissions|CO2|MAGICC AFOLU') / MTCO2_PER_GTC,
            'ppm': series(c, sc, 'Atmospheric Concentrations|CO2'),
        }
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--owid', required=True)
    ap.add_argument('--rcmip', required=True)
    ap.add_argument('--out', default='public/data/carbon-cycle.json')
    a = ap.parse_args()

    R = rcmip(a.rcmip)
    w = pd.read_csv(a.owid)
    w = w[w.country == 'World'].set_index('year')
    years = list(range(Y0, Y_END + 1))
    hist = [y for y in years if y <= Y_HIST_END]

    fos = {y: w.at[y, 'co2'] / MTCO2_PER_GTC for y in hist if y in w.index and not math.isnan(w.at[y, 'co2'])}
    luc = {}
    for y in hist:
        v = w.at[y, 'land_use_change_co2'] if y in w.index else float('nan')
        luc[y] = v / MTCO2_PER_GTC if not math.isnan(v) else float(R['ssp245']['luc'][y])
    for y in hist:
        if y not in fos:
            sys.exit(f'no fossil value for {y}')
    ppm = {y: (NOAA_GL_ANNUAL[y] if y in NOAA_GL_ANNUAL else float(R['ssp245']['ppm'][y])) for y in hist}

    # validation against published totals
    cf = sum(fos[y] for y in range(1750, 2020))
    cl = sum(luc[y] for y in range(1850, 2020))
    if not (420 < cf < 480 and 170 < cl < 310):
        sys.exit(f'cumulative check failed: fossil {cf:.0f} luc {cl:.0f}')
    if abs(ppm[2024] - 422.8) > 0.2:
        sys.exit('2024 CO2 check failed')

    def smooth(x):                                        # 5-year running mean (ENSO and volcano noise)
        xp = np.concatenate([np.repeat(x[0], 2), x, np.repeat(x[-1], 2)])
        return np.convolve(xp, np.ones(5) / 5, mode='valid')
    # history: observations only, the same in every scenario; sinks = emissions - growth in the air
    hf = np.array([fos[y] for y in hist]); hl = np.array([luc[y] for y in hist]); hp = np.array([ppm[y] for y in hist])
    h_air = smooth(np.gradient(hp) * GTC_PER_PPM); h_sink = smooth(hf + hl - np.gradient(hp) * GTC_PER_PPM)
    nh = len(hist)

    def scen_series(sc):
        """Future: scenario emissions (observed 2025 blended in over 10 years) and the scenario's own
        sinks (emissions minus its CO2 growth; observed 2025 sinks blended in over 15 years). CO2 then
        follows from the carbon left in the air, starting at the observed 2025 value."""
        S = R[sc]
        f, l, p, air, sink = hf.tolist(), hl.tolist(), hp.tolist(), h_air.tolist(), h_sink.tolist()
        sp = np.array([float(S['ppm'][y]) for y in years])
        ssink = np.array([float(S['fos'][y] + S['luc'][y]) for y in years]) - np.gradient(sp) * GTC_PER_PPM
        i25 = Y_HIST_END - Y0
        for y in years[nh:]:
            i = y - Y0
            k = max(0.0, 1 - (y - Y_HIST_END) / 10); ks = max(0.0, 1 - (y - Y_HIST_END) / 15)
            fy = float(S['fos'][y]) + (fos[Y_HIST_END] - float(S['fos'][Y_HIST_END])) * k
            ly = float(S['luc'][y]) + (luc[Y_HIST_END] - float(S['luc'][Y_HIST_END])) * k
            sy = ssink[i] + (h_sink[i25] - ssink[i25]) * ks
            ay = fy + ly - sy
            f.append(fy); l.append(ly); sink.append(sy); air.append(ay); p.append(p[-1] + ay / GTC_PER_PPM)
        sink = np.array(sink)
        return {'fos': np.round(f, 3).tolist(), 'luc': np.round(l, 3).tolist(), 'ppm': np.round(p, 2).tolist(),
                'air': np.round(air, 3).tolist(), 'ocean': np.round(sink * OCEAN_SHARE, 3).tolist(),
                'land': np.round(sink * (1 - OCEAN_SHARE), 3).tolist(), 'ar6ppm2100': round(float(S['ppm'][Y_END]), 1)}

    data = {'y0': Y0, 'y1': Y_END, 'histEnd': Y_HIST_END, 'gtcPerPpm': GTC_PER_PPM, 'oceanShare': round(OCEAN_SHARE, 4),
            'season': SEASON, 'scen': {sc: scen_series(sc) for sc in SCEN}}

    # check: 2015-2024 mean (GCB 2025: atmosphere 5.6, ocean 3.2, land 2.4; AR6 split is 42.5/57.5)
    s = data['scen']['ssp245']; i0 = 2015 - Y0
    m = lambda k: sum(s[k][i0:i0 + 10]) / 10
    print('2015-2024 mean  air %.2f  ocean %.2f  land %.2f  fossil %.2f  luc %.2f' % (m('air'), m('ocean'), m('land'), m('fos'), m('luc')))

    # surface-ocean carbonate chemistry in balance with the air (PyCO2SYS)
    import PyCO2SYS as pyco2
    pc = np.arange(250, 1001, 10)
    r = pyco2.sys(par1=2300, par2=pc, par1_type=1, par2_type=4, salinity=35, temperature=18)
    data['ocean'] = {'ppm': pc.tolist(), 'pH': np.round(r['pH_total'], 4).tolist(),
                     'co3': np.round(r['CO3'], 1).tolist(), 'omega': np.round(r['saturation_aragonite'], 3).tolist()}

    with open(a.out, 'w') as fh:
        json.dump(data, fh, separators=(',', ':'))
    print('wrote', a.out)


if __name__ == '__main__':
    main()

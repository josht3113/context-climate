#!/usr/bin/env python3
"""
ContextClimate — Solar Output data builder.

Writes public/data/solar-output.json: everything the Sun, Spectrum and
Forcing tabs need, from:

  TSI, measured
    Community-Consensus TSI Composite (Dudok de Wit et al. 2017), daily,
      maintained by G. Kopp:  spot.colorado.edu/~koppg/TSI/TSI_Composite-SIST.txt
    TIM instruments, daily (LASP LISIRD): SORCE, TCTE, TSIS-1 (TSIS-1 also at
      the true Earth–Sun distance)
  TSI, reconstructed
    NRLTSI2 (Coddington et al. 2016), daily 1874– → monthly means
    Historical reconstruction 1610–2018 (Kopp; SATIRE-T + composite)
  Sunspots: WDC-SILSO daily total sunspot number v2.0
  Spectrum: NRLSSI2 yearly spectra (Coddington et al. 2016)
  Proxies: Lyman-alpha composite v4 (LASP), Bremen Mg II composite,
           Penticton F10.7 adjusted flux (LISIRD)
  Forcing: Indicators of Global Climate Change (Forster et al. 2025; IGCC)
           ERF best-estimate aggregates and observed GMST

Daily TSI series are stored as integers: round((TSI − 1360) × 1000), with
null for missing days.  The composite ends with Kopp's last update; it is
extended with TSIS-1, shifted by the mean TSIS-1 − composite difference
over their overlap (stored as `ext`).

Usage:
  python3 scripts/build_solar_output.py public/data/solar-output.json [--raw DIR]
  (--raw reads already-downloaded files by name from DIR instead of fetching)
"""
import argparse, csv, io, json, math, os, sys, time, urllib.request, zipfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

UA = {"User-Agent": "contextclimate-pipeline/1.0 (contextclimate.io)"}
L = "https://lasp.colorado.edu/lisird/latis/dap"
SRC = {
    "kopp_composite.txt": "https://spot.colorado.edu/~koppg/TSI/TSI_Composite-SIST.txt",
    "kopp_historical.txt": "https://spot.colorado.edu/~koppg/TSI/Historical_TSI_Reconstruction.txt",
    "tsis_tsi_24hr.csv": f"{L}/tsis_tsi_24hr.csv",
    "sorce_tsi_24hr_l3.csv": f"{L}/sorce_tsi_24hr_l3.csv",
    "tcte_tsi_24hr.csv": f"{L}/tcte_tsi_24hr.csv",
    "nrl2_tsi_P1D.csv": f"{L}/nrl2_tsi_P1D.csv",
    "nnl_tsi_prelim_P1D.csv": f"{L}/nnl_tsi_prelim_P1D.csv",
    "lyman_alpha.csv": f"{L}/composite_lyman_alpha.csv",
    "mgii.csv": f"{L}/bremen_composite_mgii.csv",
    "penticton_f107.csv": f"{L}/penticton_radio_flux.csv",
    "ssi_2008.csv": f"{L}/nrl2_ssi_P1Y.csv?time>=2008-01-01&time<2009-01-01",
    "ssi_2014.csv": f"{L}/nrl2_ssi_P1Y.csv?time>=2014-01-01&time<2015-01-01",
    "ssi_2019.csv": f"{L}/nrl2_ssi_P1Y.csv?time>=2019-01-01&time<2020-01-01",
    "SN_d_tot_V2.0.csv": "https://www.sidc.be/SILSO/INFO/sndtotcsv.php",
    "ci_data.zip": "https://github.com/ClimateIndicator/data/archive/refs/heads/main.zip",
}
EPOCH1610 = date(1610, 1, 1)
JD_UNIX = 2440587.5


def fetch(name, raw):
    if raw:
        p = os.path.join(raw, name)
        return open(p, "rb").read() if os.path.exists(p) else None
    url = SRC[name]
    for k in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return r.read()
        except Exception as e:
            print(f"  retry {name}: {e}", file=sys.stderr)
            time.sleep(5 * (k + 1))
    return None


def jd2date(jd):
    return (datetime(1970, 1, 1) + timedelta(days=jd - JD_UNIX)).date()


def lisird_rows(blob):
    rows = list(csv.reader(io.StringIO(blob.decode("iso-8859-1"))))
    return rows[0], rows[1:]


def enc(v):
    return None if v is None else int(round((v - 1360.0) * 1000))


def daily_array(pairs):
    """pairs: {date: value} → (start iso, [values or None])"""
    if not pairs:
        return None
    d0, d1 = min(pairs), max(pairs)
    n = (d1 - d0).days + 1
    out = [None] * n
    for d, v in pairs.items():
        out[(d - d0).days] = v
    return d0.isoformat(), out


def tim_series(blob, earth=False):
    hdr, rows = lisird_rows(blob)
    one, te = {}, {}
    for r in rows:
        v = float(r[1])
        if v <= 0:
            continue
        d = jd2date(float(r[0]))
        one[d] = v
        if earth:
            te[d] = float(r[6])
    return one, te


def composite(blob):
    out = {}
    for ln in blob.decode("utf-8", "replace").splitlines():
        if ln.startswith(";") or not ln.strip():
            continue
        f = ln.split()
        try:
            jd, v = float(f[0]), float(f[1])
        except (ValueError, IndexError):
            continue
        if v > 1300:
            out[jd2date(jd + 0.5)] = v   # composite JD is noon-based integer days
    return out


def historical(blob):
    out = {}
    for ln in blob.decode("utf-8", "replace").splitlines():
        if ln.startswith(";") or not ln.strip():
            continue
        f = ln.split()
        try:
            out[int(float(f[0]))] = float(f[1])
        except (ValueError, IndexError):
            pass
    return out


def since1610(blob):
    hdr, rows = lisird_rows(blob)
    out = {}
    for r in rows:
        v = float(r[1])
        if v > 0:
            out[EPOCH1610 + timedelta(days=float(r[0]))] = v
    return out


def monthly_mean(daily):
    acc = defaultdict(list)
    for d, v in daily.items():
        if v is not None:
            acc[(d.year, d.month)].append(v)
    return {k: sum(v) / len(v) for k, v in acc.items()}


def month_array(m, start=None, end=None):
    if not m:
        return None
    k0 = start or min(m); k1 = end or max(m)
    out, (y, mo) = [], k0
    while (y, mo) <= k1:
        out.append(m.get((y, mo)))
        mo += 1
        if mo == 13:
            y, mo = y + 1, 1
    return f"{k0[0]:04d}-{k0[1]:02d}", out


def silso_daily(blob):
    out = {}
    for ln in blob.decode("utf-8", "replace").splitlines():
        f = ln.split(";")
        if len(f) < 5:
            continue
        try:
            d = date(int(f[0]), int(f[1]), int(f[2])); v = int(float(f[4]))
        except ValueError:
            continue
        if v >= 0:
            out[d] = v
    return out


def ssi(blob):
    hdr, rows = lisird_rows(blob)
    wl, irr = [], []
    for r in rows:
        wl.append(float(r[1])); irr.append(float(r[2]))
    return wl, irr


def bin_spectrum(wl, spectra, nb=240, lo=115.0, hi=100000.0):
    """Integrate each spectrum (W/m²/nm on ~1 nm steps) into log-spaced bins → mean W/m²/nm per bin."""
    edges = [lo * (hi / lo) ** (i / nb) for i in range(nb + 1)]
    step = [(wl[i + 1] - wl[i - 1]) / 2 if 0 < i < len(wl) - 1 else (wl[1] - wl[0]) for i in range(len(wl))]
    sums = [[0.0] * nb for _ in spectra]
    widths = [0.0] * nb
    b = 0
    for i, w in enumerate(wl):
        while b < nb - 1 and w >= edges[b + 1]:
            b += 1
        if w < edges[0] or w > edges[-1]:
            continue
        widths[b] += step[i]
        for s, spec in enumerate(spectra):
            sums[s][b] += spec[i] * step[i]
    keep = [i for i in range(nb) if widths[i] > 0]
    centers = [round(math.sqrt(edges[i] * edges[i + 1]), 2) for i in keep]
    return centers, [[sums[s][i] / widths[i] for i in keep] for s in range(len(spectra))], \
        [round(edges[i], 2) for i in keep] + [round(edges[keep[-1] + 1], 2)]


def lyman(blob):
    hdr, rows = lisird_rows(blob)
    base = date(1947, 1, 1)
    out = {}
    for r in rows:
        v = float(r[1])
        if v > 0:
            out[base + timedelta(days=float(r[0]))] = v
    return out


def mgii(blob):
    hdr, rows = lisird_rows(blob)
    out = {}
    for r in rows:
        try:
            y, m, d = map(int, r[0].split()); v = float(r[1])
        except ValueError:
            continue
        if v > 0:
            out[date(y, m, d)] = v
    return out


def f107(blob):
    hdr, rows = lisird_rows(blob)
    acc = defaultdict(list)
    for r in rows:
        v = float(r[2])
        if v > 0:
            acc[jd2date(float(r[0]))].append(v)
    return {d: sum(v) / len(v) for d, v in acc.items()}


def igcc(blob):
    z = zipfile.ZipFile(io.BytesIO(blob))
    names = z.namelist()
    erf = next(n for n in names if n.endswith("effective_radiative_forcing/ERF_best_aggregates.csv"))
    gm = next(n for n in names if n.endswith("temperature-observed_global_igcc-assessment_synthesis_annual-mean-timeseries_IGCC-2025a.csv")
              or (n.endswith(".csv") and "temperature-observed_global_igcc-assessment_synthesis_annual-mean-timeseries" in n))
    rows = list(csv.DictReader(io.StringIO(z.read(erf).decode())))
    keys = ["solar", "volcanic", "CO2", "wmghg", "aerosol", "anthro", "total"]
    years = [int(float(r["timebound_lower"])) for r in rows]
    F = {"start": years[0], "end": years[-1]}
    for k in keys:
        F[k] = [round(float(r[k]), 4) for r in rows]
    g_txt = z.read(gm).decode()
    g = list(csv.reader(io.StringIO(g_txt)))
    return F, g, gm


def gmst_series(g):
    """IGCC observed GMST CSV → {year: anomaly vs 1850–1900}."""
    hdr = [h.strip().lower() for h in g[0]]
    yi = next(i for i, h in enumerate(hdr) if "time" in h or "year" in h)
    vi = next(i for i, h in enumerate(hdr) if ("central" in h or "best" in h or "anomal" in h or "gmst" in h) and i != yi)
    out = {}
    for r in g[1:]:
        try:
            out[int(float(r[yi]))] = round(float(r[vi]), 3)
        except (ValueError, IndexError):
            pass
    return out, g[0][vi]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--raw", default="")
    a = ap.parse_args()
    raw = {k: fetch(k, a.raw) for k in SRC}
    miss = [k for k in ("kopp_composite.txt", "tsis_tsi_24hr.csv", "nrl2_tsi_P1D.csv") if not raw[k]]
    if miss:
        sys.exit(f"ERROR: required sources missing {miss}; not writing")

    comp = composite(raw["kopp_composite.txt"])
    tsis1, tsisE = tim_series(raw["tsis_tsi_24hr.csv"], earth=True)
    sorce, _ = tim_series(raw["sorce_tsi_24hr_l3.csv"]) if raw["sorce_tsi_24hr_l3.csv"] else ({}, {})
    tcte, _ = tim_series(raw["tcte_tsi_24hr.csv"]) if raw["tcte_tsi_24hr.csv"] else ({}, {})
    if len(comp) < 15000 or len(tsis1) < 2000:
        sys.exit(f"ERROR: composite {len(comp)} / TSIS-1 {len(tsis1)} days look short; not writing")

    # composite + TSIS-1 extension
    ov = [tsis1[d] - comp[d] for d in comp if d in tsis1]
    off = sum(ov) / len(ov)
    last = max(comp)
    merged = dict(comp)
    for d, v in tsis1.items():
        if d > last:
            merged[d] = v - off
    c0, cv = daily_array(merged)

    out = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "enc": "daily TSI values are round((TSI − 1360) × 1000); null = no data",
        "composite": {"start": c0, "v": [enc(x) for x in cv], "ext": {"from": (last + timedelta(days=1)).isoformat(),
                      "offset": round(off, 4), "n_overlap": len(ov)}},
        "tim": {},
    }
    for key, ser in (("sorce", sorce), ("tcte", tcte), ("tsis", tsis1)):
        if ser:
            s0, sv = daily_array(ser)
            out["tim"][key] = {"start": s0, "v": [enc(x) for x in sv]}
    e0, ev = daily_array(tsisE)
    out["tim"]["tsis"]["earth"] = {"start": e0, "v": [None if x is None else int(round((x - 1300) * 100)) for x in ev],
                                   "enc": "round((TSI at true Earth–Sun distance − 1300) × 100)"}

    # NRLTSI2 model: monthly means 1874→, extended with the preliminary NNL daily model
    nrl = since1610(raw["nrl2_tsi_P1D.csv"])
    if raw["nnl_tsi_prelim_P1D.csv"]:
        pre = since1610(raw["nnl_tsi_prelim_P1D.csv"])
        nlast = max(nrl)
        nrl.update({d: v for d, v in pre.items() if d > nlast})
    mk0, mv = month_array(monthly_mean(nrl))
    out["model"] = {"start": mk0, "v": [None if x is None else round(x, 3) for x in mv]}

    # composite monthly (for the proxy panel and the cycle overlay)
    cm = monthly_mean(merged)

    # historical annual: Kopp reconstruction to its last year, composite annual means after
    hist = historical(raw["kopp_historical.txt"]) if raw["kopp_historical.txt"] else {}
    ann = defaultdict(list)
    for d, v in merged.items():
        ann[d.year].append(v)
    comp_years = {y: sum(v) / len(v) for y, v in ann.items() if len(v) >= 300}
    if hist:
        h1 = max(hist)
        for y, v in comp_years.items():
            if y > h1:
                hist[y] = v
        y0 = min(hist)
        out["hist"] = {"start": y0, "v": [round(hist.get(y), 3) if hist.get(y) else None for y in range(y0, max(hist) + 1)],
                       "comp_from": h1 + 1}

    # sunspots (daily, since the composite starts)
    if raw["SN_d_tot_V2.0.csv"]:
        sn = silso_daily(raw["SN_d_tot_V2.0.csv"])
        sn = {d: v for d, v in sn.items() if d >= min(merged)}
        s0, sv = daily_array(sn)
        out["sn"] = {"start": s0, "v": sv, "src": "WDC-SILSO daily total sunspot number v2.0"}
        snm = monthly_mean(silso_daily(raw["SN_d_tot_V2.0.csv"]))
    else:
        snm = {}

    # spectrum
    if raw["ssi_2008.csv"] and raw["ssi_2014.csv"]:
        wl, i08 = ssi(raw["ssi_2008.csv"])
        _, i14 = ssi(raw["ssi_2014.csv"])
        spectra = [i08, i14]
        if raw["ssi_2019.csv"]:
            _, i19 = ssi(raw["ssi_2019.csv"]); spectra.append(i19)
        cen, binned, edges = bin_spectrum(wl, spectra)
        BANDS = [("Far UV", 115, 200), ("Middle UV", 200, 300), ("Near UV", 300, 400), ("Visible", 400, 700), ("Near IR", 700, 2500), ("Thermal IR", 2500, 1e9)]
        dw = [(wl[i + 1] - wl[i - 1]) / 2 if 0 < i < len(wl) - 1 else (wl[1] - wl[0]) for i in range(len(wl))]
        band_E = [[round(sum(sp[i] * dw[i] for i in range(len(wl)) if lo <= wl[i] < hi), 5) for (_, lo, hi) in BANDS] for sp in spectra]
        sig = lambda xs: [float(f"{x:.5g}") for x in xs]
        out["spectrum"] = {"wl": cen, "edges": edges, "min08": sig(binned[0]), "max14": sig(binned[1]),
                           "min19": sig(binned[2]) if len(binned) > 2 else None,
                           "bands": {"names": [b[0] for b in BANDS], "edges": [[b[1], b[2]] for b in BANDS], "min08": band_E[0], "max14": band_E[1],
                                     "min19": band_E[2] if len(band_E) > 2 else None},
                           "src": "NRLSSI2 yearly spectra (Coddington et al. 2016), 2008 and 2019 (minima) vs 2014 (maximum)"}

    # proxies, monthly from 1947
    prox = {}
    if raw["lyman_alpha.csv"]: prox["lya"] = monthly_mean(lyman(raw["lyman_alpha.csv"]))
    if raw["mgii.csv"]: prox["mgii"] = monthly_mean(mgii(raw["mgii.csv"]))
    if raw["penticton_f107.csv"]: prox["f107"] = monthly_mean(f107(raw["penticton_f107.csv"]))
    prox["tsi"] = cm
    if snm: prox["sn"] = snm
    k0 = (1947, 1)
    k1 = max(max(v) for v in prox.values() if v)
    P = {"start": "1947-01"}
    for k, m in prox.items():
        _, arr = month_array(m, k0, k1)
        P[k] = [None if x is None else float(f"{x:.6g}") for x in arr]
    out["proxies"] = P

    # forcing + observed GMST
    if raw["ci_data.zip"]:
        F, g, gname = igcc(raw["ci_data.zip"])
        gm, gcol = gmst_series(g)
        F["gmst"] = {"start": min(gm), "v": [gm.get(y) for y in range(min(gm), max(gm) + 1)], "col": gcol}
        F["src"] = "Indicators of Global Climate Change 2025 (Forster et al.; github.com/ClimateIndicator/data)"
        out["forcing"] = F

    js = json.dumps(out, separators=(",", ":"))
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    open(a.out, "w").write(js)
    print(f"wrote {a.out} {len(js)/1024:.0f} KB; composite {c0}→{max(merged)} (ext from {last + timedelta(days=1)}, "
          f"offset {off:+.3f} over {len(ov)} d); TSIS-1 to {max(tsis1)}")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Build public/enso-history.json for the ENSO History tool (enso-heatmap.html).

Runs after build_enso_data.py in update-enso-data.yml, from the raw files that
workflow downloads into /tmp/enso (pass another directory as argv[1] to test).

Monthly series, Jan 1870 → latest month, °C unless noted:
  fixed  Niño 3.4 vs a fixed 1991-2020 base   (public/nino34.spliced.anom.data)
  trad   Niño 3.4, ONI method (30-yr base updated every 5 yr)
           1950+: CPC detrend.nino34.ascii.txt ANOM (ERSSTv6, the ONI's input)
           <1950: HadISST with the same sliding windows
  rel    relative Niño 3.4 (Niño 3.4 − 20°S–20°N mean, rescaled)
           1950+: CPC Rnino34.ascii.txt (ERSSTv6, the RONI's input)
           <1950: HadISST gridded, (n34 − trop) × std ratio fitted 1950–2020
  trad3 / rel3   3-month centred means; official CPC ONI / RONI seasons from
                 1950, computed from the monthly series before that
  trop   20°S–20°N mean SST anomaly, 1991–2020 base (HadISST)
  n3, n4 Niño 3 / Niño 4 anomalies, 1991–2020 (HadISST to 1981, OISST from 1982)
  soi    Southern Oscillation Index, BOM (Troup) units, from 1876
  trend  quadratic trend of the 20°S–20°N mean, fitted 1870 → last full year
  tadj / tadj3   trend-adjusted Niño 3.4 = fixed − trend, after Paul E. Roundy
                 (University at Albany): removes the long-term warming of the
                 tropics without removing the event's own warming of them

plus CPC's weekly Niño 3.4 (relative and traditional) and the official RONI
outlook (percentiles for 9 seasons).

A source that fails validation never replaces good data: its series is carried
over from the committed enso-history.json and the failure is written to
FAILURES so the run goes red.
"""

import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone

import numpy as np

RAW = sys.argv[1] if len(sys.argv) > 1 else "/tmp/enso"
PUB = "public"
OUT = os.path.join(PUB, "enso-history.json")
HAD = os.path.join("scripts", "data", "hadisst_enso_regions.json")
Y0 = 1870
FAILURES = []
SEAS = ["DJF", "JFM", "FMA", "MAM", "AMJ", "MJJ", "JJA", "JAS", "ASO", "SON", "OND", "NDJ"]


def fail(src, why):
    FAILURES.append(f"  - {src}: {why}")
    print(f"  ✗ {src}: {why}")


def idx(y, m):
    return (y - Y0) * 12 + m - 1


def read(name):
    p = os.path.join(RAW, name)
    if not os.path.exists(p):
        return None
    with open(p, encoding="utf-8", errors="replace") as f:
        return f.read()


def table(text, ncol):
    """Rows of whitespace-separated numbers with exactly ncol fields."""
    rows = []
    for line in text.splitlines():
        p = line.split()
        if len(p) != ncol:
            continue
        try:
            rows.append([float(x) if i else x for i, x in enumerate(p)])
        except ValueError:
            continue
    return rows


def psl(text):
    out = {}
    lines = text.splitlines()
    y0, y1 = (int(x) for x in lines[0].split()[:2])
    for line in lines[1:]:
        p = line.split()
        if len(p) == 13 and p[0].isdigit() and y0 <= int(p[0]) <= y1:
            for m, v in enumerate(p[1:]):
                v = float(v)
                if v > -90:
                    out[idx(int(p[0]), m + 1)] = v
    return out


def latest(d):
    k = max(d)
    return f"{Y0 + k // 12}-{k % 12 + 1:02d}"


# ── sources ───────────────────────────────────────────────────────────────
def load_rnino():
    t = read("Rnino34.ascii.txt")
    if not t or not t.startswith("YR"):
        return fail("Rnino34", "missing or not a data file")
    d = {}
    for p in t.splitlines()[1:]:
        p = p.split()
        if len(p) == 3:
            d[idx(int(p[0]), int(p[1]))] = float(p[2])
    if len(d) < 900 or not (1.5 < d.get(idx(1997, 11), 0) < 3.0):
        return fail("Rnino34", f"failed sanity ({len(d)} months)")
    return d


def load_detrend():
    t = read("detrend.nino34.ascii.txt")
    if not t or "ANOM" not in t.splitlines()[0]:
        return fail("detrend.nino34", "missing or not a data file")
    d = {}
    for p in t.splitlines()[1:]:
        p = p.split()
        if len(p) == 5:
            d[idx(int(p[0]), int(p[1]))] = float(p[4])
    if len(d) < 900 or not (2.0 < d.get(idx(1997, 11), 0) < 2.8):
        return fail("detrend.nino34", f"failed sanity ({len(d)} months)")
    return d


def load_seasons(name, col):
    """CPC season file → {centre-month index: value}. DJF 1950 is centred on Jan 1950."""
    t = read(name)
    if not t or "SEAS" not in t.splitlines()[0]:
        return fail(name, "missing or not a data file")
    d = {}
    for p in t.splitlines()[1:]:
        p = p.split()
        if len(p) >= 3 and p[0] in SEAS:
            d[idx(int(p[1]), SEAS.index(p[0]) + 1)] = float(p[col])
    if len(d) < 900:
        return fail(name, f"only {len(d)} seasons")
    return d


def load_oisst():
    t = read("sstoi.indices")
    if not t:
        return fail("sstoi.indices", "missing")
    d3, d4 = {}, {}
    for p in table(t, 10):
        d3[idx(int(p[0]), int(p[1]))] = p[5]
        d4[idx(int(p[0]), int(p[1]))] = p[7]
    if len(d3) < 500:
        return fail("sstoi.indices", "too short")
    return d3, d4


def load_soi():
    t = read("soi.bom.plain.html")
    if not t or "Southern Oscillation" not in t:
        return fail("BOM SOI", "missing or not the SOI page")
    d = {}
    for line in t.splitlines():
        p = line.split()
        if p and p[0].isdigit() and len(p[0]) == 4:
            y = int(p[0])
            for m, v in enumerate(p[1:13]):
                try:
                    d[idx(y, m + 1)] = float(v)
                except ValueError:
                    pass
    if len(d) < 1500 or idx(1876, 1) not in d:
        return fail("BOM SOI", f"failed sanity ({len(d)} months)")
    return d


def load_weekly(name, col_from_end):
    """Last 20 weeks as [{d, v}]. Values pulled by regex (fields collide when negative)."""
    t = read(name)
    if not t:
        return fail(name, "missing")
    mon = {m: i + 1 for i, m in enumerate(["JAN", "FEB", "MAR", "APR", "MAY", "JUN",
                                          "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"])}
    out = []
    for line in t.splitlines():
        m = re.match(r"\s*(\d{2})([A-Z]{3})(\d{4})(.*)", line)
        if not m or m.group(2) not in mon:
            continue
        nums = re.findall(r"-?\d+\.\d+", m.group(4))
        if len(nums) < col_from_end:
            continue
        out.append({"d": f"{m.group(3)}-{mon[m.group(2)]:02d}-{m.group(1)}",
                    "v": float(nums[-col_from_end])})
    if len(out) < 100:
        return fail(name, "too few weeks")
    return out[-20:]


def load_outlook():
    t = read("roni-outlook.html")
    if not t:
        return fail("RONI outlook", "missing")
    mi = re.search(r"Issued\s+([A-Z][a-z]+)\s+(\d{4})", t)
    tb = re.search(r'<table id="outlook-table">(.*?)</table>', t, re.S)
    if not mi or not tb:
        return fail("RONI outlook", "issue date or table not found")
    months = ["January", "February", "March", "April", "May", "June", "July",
              "August", "September", "October", "November", "December"]
    if mi.group(1) not in months:
        return fail("RONI outlook", f"unknown month {mi.group(1)}")
    iy, im = int(mi.group(2)), months.index(mi.group(1)) + 1
    rows = []
    for r in re.findall(r"<tr>(.*?)</tr>", tb.group(1), re.S):
        s = re.search(r"<abbr>\s*([A-Z]{3})", r)
        vals = re.findall(r"<td>\s*(-?\d+(?:\.\d+)?)\s*</td>", r)
        if s and len(vals) == 7:
            rows.append((s.group(1), [float(v) for v in vals]))
    if len(rows) < 6 or any(r[0] not in SEAS for r in rows):
        return fail("RONI outlook", f"parsed {len(rows)} rows")
    # first season's centre month is the one nearest the issue month
    c0 = SEAS.index(rows[0][0]) + 1
    cy = min((iy - 1, iy, iy + 1), key=lambda y: abs(idx(y, c0) - idx(iy, im)))
    k0 = idx(cy, c0)
    seasons = []
    for i, (s, q) in enumerate(rows):
        k = k0 + i
        if SEAS[k % 12] != s:
            return fail("RONI outlook", f"season order broken at {s}")
        if q != sorted(q):
            return fail("RONI outlook", f"percentiles not ordered at {s}")
        seasons.append({"s": s, "c": f"{Y0 + k // 12}-{k % 12 + 1:02d}", "q": q})
    return {"issued": f"{iy}-{im:02d}", "pct": [5, 15, 25, 50, 75, 85, 95], "seasons": seasons}


# ── helpers ───────────────────────────────────────────────────────────────
def base_window(y):
    """ONI method: 30-year base, updated every 5 years (1951–55 → 1936–65 …), capped at 1991–2020."""
    k = (y - 1951) // 5
    a = 1936 + 5 * k
    b = a + 29
    if b > 2020:
        a, b = 1991, 2020
    if a < Y0:
        a, b = Y0, Y0 + 29
    return a, b


def run3(arr):
    out = [None] * len(arr)
    for i in range(1, len(arr) - 1):
        a, b, c = arr[i - 1], arr[i], arr[i + 1]
        if None not in (a, b, c):
            out[i] = (a + b + c) / 3
    return out


def r2(v):
    return None if v is None or not np.isfinite(v) else round(float(v), 2)


def main():
    prev = {}
    if os.path.exists(OUT):
        with open(OUT) as f:
            prev = json.load(f)

    with open(HAD) as f:
        had = json.load(f)
    H = {k: np.array([np.nan if v is None else v for v in had[k]]) for k in ("n34", "n3", "n4", "trop")}
    nH = len(H["n34"])

    with open(os.path.join(PUB, "nino34.spliced.anom.data")) as f:
        fixed = psl(f.read())
    with open(os.path.join(PUB, "nino34.long.anom.data")) as f:
        hadpsl = psl(f.read())

    rn, dt = load_rnino(), load_detrend()
    roni, oni = load_seasons("RONI.ascii.txt", 2), load_seasons("oni.ascii.txt", 3)
    ois, soi = load_oisst(), load_soi()
    wk_rel = load_weekly("rel_wksst9120.txt", 2)      # Nino1+2 Nino3 Nino34 Nino4 → 2nd from end
    wk_trad = load_weekly("wksst9120.for", 3)         # … Nino34 SST, SSTA, Nino4 SST, SSTA → 3rd from end
    outlook = load_outlook()

    last_obs = max(k for k in (list(rn or {}) + list(dt or {}) + list(fixed)))
    n = last_obs + 1
    checks = {}

    # fixed base
    s_fixed = [fixed.get(k) for k in range(n)]

    # traditional (ONI method)
    s_trad = [None] * n
    for k in range(n):
        y, m = Y0 + k // 12, k % 12 + 1
        if dt is not None and y >= 1950 and k in dt:
            s_trad[k] = dt[k]
        elif y < 1950 and k in hadpsl:
            a, b = base_window(y)
            vals = [hadpsl[idx(yy, m)] for yy in range(a, b + 1) if idx(yy, m) in hadpsl]
            s_trad[k] = hadpsl[k] - float(np.mean(vals))
    if dt is None and prev.get("series", {}).get("trad"):
        for k, v in enumerate(prev["series"]["trad"][:n]):
            if Y0 + k // 12 >= 1950:
                s_trad[k] = v

    # relative
    ov = [k for k in range(idx(1950, 1), min(idx(2021, 1), nH))
          if np.isfinite(H["n34"][k]) and np.isfinite(H["trop"][k])]
    d = H["n34"][ov] - H["trop"][ov]
    scale = float(H["n34"][ov].std() / d.std())
    s_rel = [None] * n
    for k in range(min(n, idx(1950, 1))):
        if k < nH and np.isfinite(H["n34"][k]) and np.isfinite(H["trop"][k]):
            s_rel[k] = scale * (H["n34"][k] - H["trop"][k])
    if rn is not None:
        for k, v in rn.items():
            if idx(1950, 1) <= k < n:
                s_rel[k] = v
        x = np.array([scale * (H["n34"][k] - H["trop"][k]) for k in ov if k in rn])
        yv = np.array([rn[k] for k in ov if k in rn])
        checks["rel_scale"] = round(scale, 4)
        checks["rel_hadisst_vs_cpc_1950_2020"] = {
            "r": round(float(np.corrcoef(x, yv)[0, 1]), 4),
            "bias": round(float((x - yv).mean()), 3),
            "rmse": round(float(np.sqrt(((x - yv) ** 2).mean())), 3)}
    elif prev.get("series", {}).get("rel"):
        for k, v in enumerate(prev["series"]["rel"][:n]):
            if Y0 + k // 12 >= 1950:
                s_rel[k] = v

    # 3-month: official seasons from 1950, computed before
    def three(monthly, official, name):
        c = run3(monthly)
        if official:
            diffs = [abs(c[k] - v) for k, v in official.items() if k < n and c[k] is not None]
            checks[f"{name}_3mo_vs_official_mae"] = round(float(np.mean(diffs)), 4)
            for k, v in official.items():
                if k < n:
                    c[k] = v
        elif prev.get("series", {}).get(name + "3"):
            for k, v in enumerate(prev["series"][name + "3"][:n]):
                if Y0 + k // 12 >= 1950 and v is not None:
                    c[k] = v
        return c

    s_rel3 = three(s_rel, roni, "rel")
    s_trad3 = three(s_trad, oni, "trad")

    # Niño 3 / Niño 4: HadISST to 1981, OISST from 1982
    s_n3 = [None] * n
    s_n4 = [None] * n
    for k in range(min(n, idx(1982, 1), nH)):
        s_n3[k] = H["n3"][k] if np.isfinite(H["n3"][k]) else None
        s_n4[k] = H["n4"][k] if np.isfinite(H["n4"][k]) else None
    if ois is not None:
        d3, d4 = ois
        for k in range(idx(1982, 1), n):
            s_n3[k], s_n4[k] = d3.get(k), d4.get(k)
        both = [k for k in range(idx(1982, 1), min(nH, idx(2021, 1))) if k in d3 and np.isfinite(H["n3"][k])]
        checks["n3_oisst_minus_hadisst_1982_2020"] = round(float(np.mean([d3[k] - H["n3"][k] for k in both])), 3)
        checks["n4_oisst_minus_hadisst_1982_2020"] = round(float(np.mean([d4[k] - H["n4"][k] for k in both])), 3)
    elif prev.get("series", {}).get("n3"):
        for k in range(idx(1982, 1), n):
            s_n3[k] = prev["series"]["n3"][k] if k < len(prev["series"]["n3"]) else None
            s_n4[k] = prev["series"]["n4"][k] if k < len(prev["series"]["n4"]) else None

    s_trop = [H["trop"][k] if k < nH and np.isfinite(H["trop"][k]) else None for k in range(n)]

    # Trend-adjusted Niño 3.4 (after P. E. Roundy): subtract only the slow,
    # quadratic warming of the tropical mean, fitted through the last full year.
    full = [y for y in range(Y0, Y0 + nH // 12 + 1)
            if all(idx(y, m) < nH and np.isfinite(H["trop"][idx(y, m)]) for m in range(1, 13))]
    fit_end = max(full)
    kk = np.arange(idx(fit_end, 12) + 1)
    tt = Y0 + (kk + 0.5) / 12
    msk = np.isfinite(H["trop"][kk])
    coef = np.polyfit(tt[msk] - 1950, H["trop"][kk][msk], 2)
    trend_at = lambda k: float(np.polyval(coef, Y0 + (k + 0.5) / 12 - 1950))
    s_trend = [trend_at(k) for k in range(n)]
    s_tadj = [None if s_fixed[k] is None else s_fixed[k] - s_trend[k] for k in range(n)]
    s_tadj3 = run3(s_tadj)
    checks["trend_fit"] = {"through": fit_end, "coef_1950": [round(float(c), 8) for c in coef],
                           "at_end": round(trend_at(n - 1), 3)}

    s_soi = [None] * n
    if soi is not None:
        for k, v in soi.items():
            if k < n:
                s_soi[k] = v
    elif prev.get("series", {}).get("soi"):
        s_soi = (prev["series"]["soi"] + [None] * n)[:n]

    # Sanity on the assembled series
    if s_rel3[idx(1997, 12)] is None or not (1.5 < s_rel3[idx(1997, 12)] < 3.2):
        fail("assembled rel3", f"Dec 1997 = {s_rel3[idx(1997, 12)]}")
    if s_trad3[idx(1877, 12)] is None or not (1.2 < s_trad3[idx(1877, 12)] < 3.5):
        fail("assembled trad3", f"Dec 1877 = {s_trad3[idx(1877, 12)]}")

    series = {
        "rel": s_rel, "trad": s_trad, "rel3": s_rel3, "trad3": s_trad3, "fixed": s_fixed,
        "trop": s_trop, "n3": s_n3, "n4": s_n4, "soi": s_soi,
        "trend": s_trend, "tadj": s_tadj, "tadj3": s_tadj3,
    }
    series = {k: [r2(v) if v is not None else None for v in arr] for k, arr in series.items()}
    # SOI is in BOM units (one decimal)
    series["soi"] = [None if v is None else round(v, 1) for v in s_soi]

    def last_of(arr):
        k = max((i for i, v in enumerate(arr) if v is not None), default=None)
        return None if k is None else f"{Y0 + k // 12}-{k % 12 + 1:02d}"

    doc = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "start": f"{Y0}-01",
        "end": f"{Y0 + last_obs // 12}-{last_obs % 12 + 1:02d}",
        "latest": {k: last_of(v) for k, v in series.items()},
        "series": series,
        "weekly": {"rel": wk_rel if wk_rel is not None else prev.get("weekly", {}).get("rel"),
                   "trad": wk_trad if wk_trad is not None else prev.get("weekly", {}).get("trad")},
        "trend_fit": checks["trend_fit"],
        "outlook": outlook if outlook is not None else prev.get("outlook"),
        "sources": {
            "rel": "CPC relative Niño 3.4 (ERSSTv6) from 1950; HadISST 1.1 (Niño 3.4 − 20°S–20°N mean) × scale before 1950",
            "trad": "CPC Niño 3.4 ONI anomaly (ERSSTv6) from 1950; HadISST 1.1 with the ONI's 30-yr sliding base before 1950",
            "official": "CPC RONI and ONI seasons from 1950",
            "fixed": "HadISST 1.1 before 1950, ERSSTv6 from 1950; 1991–2020 base",
            "trop": "HadISST 1.1, 20°S–20°N area-weighted mean; 1991–2020 base",
            "tadj": "Niño 3.4 (fixed 1991–2020 base) minus the quadratic trend of the 20°S–20°N mean; after Paul E. Roundy, University at Albany",
            "flavor": "Niño 3 and Niño 4: HadISST 1.1 to 1981, NOAA OISST v2.1 (CPC) from 1982",
            "soi": "Bureau of Meteorology SOI (Troup)",
            "weekly": "CPC weekly OISST Niño 3.4 (relative and traditional), 1991–2020",
            "outlook": "CPC official RONI outlook",
            "hadisst_end": had.get("end"),
        },
        "checks": checks,
    }
    # weekly trend-adjusted: the fixed-base weekly anomaly minus the trend for that month
    wt = doc["weekly"].get("trad") or []
    doc["weekly"]["tadj"] = [{"d": w["d"], "v": round(w["v"] - trend_at(idx(int(w["d"][:4]), int(w["d"][5:7]))), 2)} for w in wt]
    doc["version"] = hashlib.sha1(json.dumps(doc["series"]).encode() + json.dumps(doc["outlook"]).encode()
                                  + json.dumps(doc["weekly"]).encode()).hexdigest()[:10]
    with open(OUT, "w") as f:
        json.dump(doc, f, separators=(",", ":"), ensure_ascii=False)
    print(f"wrote {OUT}: {doc['start']} .. {doc['end']} ({os.path.getsize(OUT) // 1024} KB)")
    print(json.dumps(checks, indent=1))

    if FAILURES:
        with open(os.path.join(RAW, "FAILURES"), "a") as f:
            f.write("\n".join(FAILURES) + "\n")


if __name__ == "__main__":
    main()

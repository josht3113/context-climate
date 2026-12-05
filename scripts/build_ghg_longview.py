#!/usr/bin/env python3
"""
build_ghg_longview.py

Static ice-core data for the Greenhouse Gas Tracker's Long view
(public/ghg-longview.json). Published paleo records that do not change, so
this runs once by hand; there is no workflow.

Sources (NOAA NCEI Paleoclimatology, icecore/antarctica/):
  law/law2006.txt                     MacFarling Meure et al. (2006), Law Dome
                                      2000-year CO2, CH4, N2O. Smoothing-spline
                                      series, one value per year AD 1-2004.
                                      CH4 taken on the NOAA04 scale column.
  antarctica2015co2composite.txt      Bereiter et al. (2015), Antarctic CO2
                                      composite, 0-805 ka.
  epica_domec/edc-ch4-2008.txt        Loulergue et al. (2008), EPICA Dome C CH4,
                                      0-800 ka (EDC3 gas ages).
  epica_domec/edc-n2o-2010-800k.txt   Schilt et al. (2010), EPICA Dome C N2O,
                                      0-800 ka; artifact-flagged samples dropped.

Ages in the deep records are years before 1950 (BP).

Run:  python scripts/build_ghg_longview.py SRC_DIR
"""

import json
import math
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "ghg-longview.json"


def nums(line):
    out = []
    for tok in line.split():
        try:
            out.append(float(tok))
        except ValueError:
            return None
    return out


def law(path):
    lines = path.read_text(errors="replace").splitlines()
    i = next(k for k, l in enumerate(lines) if l.startswith("YearAD CH4spl"))
    co2, ch4, n2o = {}, {}, {}
    for l in lines[i + 1:]:
        if not l.strip():
            if co2:
                break
            continue
        v = nums(l)
        if not v or len(v) != 10:
            break
        y = int(v[0])
        ch4[y] = v[3]            # NOAA04 scale
        co2[int(v[4])] = v[5]
        n2o[int(v[7])] = v[8]
    return co2, ch4, n2o


def thin(series, end_year):
    """Every 5th year before 1700, every year after, through end_year."""
    ys = sorted(y for y in series if y <= end_year and (y >= 1700 or y % 5 == 0))
    return [[y, round(series[y], 1)] for y in ys]


def bereiter(path):
    pts = []
    for l in path.read_text(errors="replace").splitlines():
        v = nums(l.replace("\t", " "))
        if v and len(v) == 3:
            pts.append((v[0], v[1]))
    return pts


def edc_ch4(path):
    pts, on = [], False
    for l in path.read_text(errors="replace").splitlines():
        if l.startswith("Depth") and "Gas Age" in l:
            on = True
            continue
        if not on:
            continue
        p = l.split()
        if len(p) >= 3:
            try:
                pts.append((float(p[1]), float(p[2])))
            except ValueError:
                pass
    return pts


def edc_n2o(path):
    pts, on = [], False
    for l in path.read_text(errors="replace").splitlines():
        if l.strip().startswith("[m]"):
            on = True
            continue
        if not on:
            continue
        p = l.split()
        if len(p) >= 4:
            try:
                age, c = float(p[2]), float(p[3])
            except ValueError:
                continue
            if math.isfinite(age) and math.isfinite(c):
                pts.append((age, c))
    return pts


def deep(pts):
    pts = sorted(pts)
    return [[round(a), round(c, 1)] for a, c in pts if a >= -100]


def main():
    src = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    co2, ch4, n2o = law(src / "law2006.txt")
    d_co2 = deep(bereiter(src / "antarctica2015co2composite.txt"))
    d_ch4 = deep(edc_ch4(src / "edc-ch4-2008.txt"))
    d_n2o = deep(edc_n2o(src / "edc-n2o-2010-800k.txt"))

    # validation: lengths, ranges, and well-known values
    assert len(co2) == 2004 and len(ch4) == 2004 and len(n2o) == 2004, (len(co2), len(ch4), len(n2o))
    assert 270 < co2[1750] < 285 and 260 < n2o[1750] < 280 and 690 < ch4[1750] < 760, (co2[1750], ch4[1750], n2o[1750])
    assert len(d_co2) > 1500 and len(d_ch4) > 1500 and len(d_n2o) > 500, (len(d_co2), len(d_ch4), len(d_n2o))
    for name, d, lo, hi in (("co2", d_co2, 170, 380), ("ch4", d_ch4, 330, 950), ("n2o", d_n2o, 180, 320)):
        vals = [c for _, c in d]
        assert lo < min(vals) and max(vals) < hi, (name, min(vals), max(vals))
        assert d[-1][0] > 790_000, (name, d[-1][0])

    out = {
        "law": {
            "note": "Law Dome DE08/DE08-2/DSS ice and firn, smoothing spline; MacFarling Meure et al. (2006), GRL 33, L14810",
            "co2": thin(co2, 2004),
            "ch4": thin(ch4, 2004),
            "n2o": thin(n2o, 2004),
        },
        "deep": {
            "age": "years before 1950",
            "co2": {"cite": "Bereiter et al. (2015), GRL 42, 542-549", "pts": d_co2},
            "ch4": {"cite": "Loulergue et al. (2008), Nature 453, 383-386", "pts": d_ch4},
            "n2o": {"cite": "Schilt et al. (2010), QSR 29, 182-192", "pts": d_n2o},
        },
    }
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} kB): law {len(out['law']['co2'])} pts/gas; "
          f"deep co2 {len(d_co2)}, ch4 {len(d_ch4)}, n2o {len(d_n2o)}")
    for name, d in (("co2", d_co2), ("ch4", d_ch4), ("n2o", d_n2o)):
        top = max(d, key=lambda p: p[1])
        print(f"  deep {name}: max {top[1]} at {top[0]} BP (before 1750 (age > 200 BP): "
              f"{max((p for p in d if p[0] > 200), key=lambda p: p[1])})")
    print(f"  Law Dome 1750: CO2 {co2[1750]}, CH4 {ch4[1750]}, N2O {n2o[1750]}")


if __name__ == "__main__":
    main()

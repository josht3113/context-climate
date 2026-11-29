#!/usr/bin/env python3
"""
build_seaice_volume.py

Builds public/seaice-volume.json for the ContextClimate Sea Ice Volume
Explorer and Sea Ice Volume Heatmap.

PIOMAS (Arctic, model reanalysis, daily, 1979 onward)
    Daily total volume and daily mean thickness from the University of
    Washington Polar Science Center. The download links are read from PSC's
    data page rather than hardcoded, because the filenames carry both the
    version and the year range (e.g. ...1979.2026.Current.v2.1...). When PSC
    publishes a new version the whole series is replaced, never appended to
    the previous version.

    PIOMAS runs a 365-day (no-leap) model year: day-of-year 60 is Mar 1 in
    every year, including leap years. Verified by rebuilding PSC's own monthly
    means from the daily file, which only agrees on a no-leap calendar. Each
    value goes on the same 366-slot template as seaice-extent.json, so the
    Feb 29 slot is always empty.

CryoSat-2 / SMOS (AWI CS2SMOS v300, Arctic, weekly windows, Oct-Apr from 2010)
    Optional. fetch_cryosat2() adds any new weekly windows to the existing
    block (one 7-day window starting each Monday, plus the newest window);
    volume = sum(thickness x concentration x 12.5 km cell area) over cells with
    concentration >= 15 %. If it fails, the previous block is kept, so a
    satellite outage never blanks the layer and never blocks the PIOMAS update.

Output: public/seaice-volume.json
"""

import datetime
import gzip
import io
import json
import re
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

import requests

PSC_DATA_PAGE = "https://psc.apl.uw.edu/research/projects/arctic-sea-ice-volume-anomaly/data/"
PSC_FILE_BASE = "https://psc.apl.uw.edu/wordpress/wp-content/uploads/schweiger/ice_volume/"
FALLBACK_FILES = {
    "volume": "PIOMAS.vol.daily.1979.2026.Current.v2.1.dat.gz",
    "thickness": "PIOMAS.thick.daily.1979.2026.Current.v2.1.dat.gz",
    "monthly": "PIOMAS.2sst.monthly.Current.v2.1.txt",
}
LINK_PATTERNS = {
    "volume": r"PIOMAS\.vol\.daily\.[\w.]*?\.dat\.gz",
    "thickness": r"PIOMAS\.thick\.daily\.[\w.]*?\.dat\.gz",
    "monthly": r"PIOMAS\.2sst\.monthly\.[\w.]*?\.txt",
}

OUTPUT_PATH = Path("public/seaice-volume.json")
FIRST_YEAR = 1979
HEADERS = {"User-Agent": "contextclimate.io data pipeline (github.com/josht3113/context-climate)"}

PIOMAS_CITATION = (
    "Zhang, J. & Rothrock, D. A. (2003). Modeling global sea ice with a thickness and "
    "enthalpy distribution model in generalized curvilinear coordinates. Mon. Wea. Rev., "
    "131, 845-861. Schweiger, A. et al. (2011). Uncertainty in modeled Arctic sea ice "
    "volume. J. Geophys. Res., doi:10.1029/2011JC007084"
)

# Shown while the series is frozen. PSC announced on 24 Mar 2026 that PIOMAS
# production stopped when NOAA terminated the NCEP/NCAR R1 forcing (last date
# 17 Mar 2026). Only applied to v2.1 so a resumed series drops it automatically.
PAUSE_NOTE = (
    "PIOMAS production paused after NOAA ended the NCEP/NCAR Reanalysis 1 "
    "atmospheric forcing in March 2026."
)


def build_template():
    template = {}
    slot = 0
    for month, ndays in [(1, 31), (2, 29), (3, 31), (4, 30), (5, 31), (6, 30),
                         (7, 31), (8, 31), (9, 30), (10, 31), (11, 30), (12, 31)]:
        for day in range(1, ndays + 1):
            template[(month, day)] = slot
            slot += 1
    return template


TEMPLATE = build_template()
NOLEAP_CUM = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365]


def noleap_md(doy):
    """Day-of-year on a 365-day calendar -> (month, day)."""
    for m in range(12):
        if doy <= NOLEAP_CUM[m + 1]:
            return m + 1, doy - NOLEAP_CUM[m]
    raise ValueError(doy)


def get(url, binary=False):
    resp = requests.get(url, timeout=90, headers=HEADERS)
    resp.raise_for_status()
    return resp.content if binary else resp.text


def discover_files():
    """Read current filenames off PSC's data page; fall back to known names."""
    found = {}
    try:
        page = get(PSC_DATA_PAGE)
        for key, pat in LINK_PATTERNS.items():
            hits = sorted(set(re.findall(pat, page)))
            if hits:
                found[key] = hits[-1]
    except Exception as exc:
        print(f"  data page not readable ({exc}); using fallback filenames")
    for key, name in FALLBACK_FILES.items():
        found.setdefault(key, name)
    return found


def version_of(filename):
    m = re.search(r"\.(v\d+(?:\.\d+)*)\.", filename)
    return m.group(1) if m else "unknown"


def parse_daily(raw_gz, lo, hi, label):
    """Year / day-of-year / value table -> ({year: [366]}, last_date)."""
    text = gzip.decompress(raw_gz).decode("ascii", "replace")
    years, last, n, skipped = {}, None, 0, 0
    for line in io.StringIO(text):
        parts = line.split()
        if len(parts) < 3:
            continue
        try:
            y, doy, v = int(parts[0]), int(parts[1]), float(parts[2])
        except ValueError:
            continue  # header row
        if v < 0 or not (lo <= v <= hi) or not (1 <= doy <= 365):
            skipped += 1
            continue
        mo, da = noleap_md(doy)
        arr = years.setdefault(str(y), [None] * 366)
        arr[TEMPLATE[(mo, da)]] = round(v, 3)
        d = date(y, mo, da)
        n += 1
        if last is None or d > last:
            last = d
    print(f"  {label}: {n} values, {len(years)} years, last {last}, skipped {skipped}")
    return years, last


def parse_monthly(text):
    out = {}
    for line in text.splitlines():
        parts = line.split()
        if len(parts) != 13:
            continue
        try:
            y = int(parts[0])
            vals = [float(p) for p in parts[1:]]
        except ValueError:
            continue
        out[y] = [v if v >= 0 else None for v in vals]
    return out


def validate(volume, thickness, last_vol, last_thk, monthly):
    errors = []
    years = sorted(int(y) for y in volume)
    if not years or years[0] != FIRST_YEAR:
        errors.append(f"first year {years[:1]} != {FIRST_YEAR}")
    expected = list(range(FIRST_YEAR, years[-1] + 1)) if years else []
    if years != expected:
        errors.append("gap in years")
    if last_vol != last_thk:
        errors.append(f"volume ends {last_vol}, thickness ends {last_thk}")
    if last_vol and last_vol > date.today():
        errors.append(f"last date {last_vol} is in the future")
    for y in years[:-1]:
        nv = sum(v is not None for v in volume[str(y)])
        if nv != 365 or volume[str(y)][59] is not None:
            errors.append(f"{y}: {nv} daily volume values (expected 365)")
    # Daily file must reproduce PSC's own monthly means.
    month_starts = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366]
    diffs = []
    for y, row in monthly.items():
        arr = volume.get(str(y))
        if not arr:
            continue
        for m, mv in enumerate(row):
            if mv is None:
                continue
            vals = [v for v in arr[month_starts[m]:month_starts[m + 1]] if v is not None]
            if vals:
                diffs.append(abs(sum(vals) / len(vals) - mv))
    diffs.sort()
    worst, med = (diffs[-1], diffs[len(diffs) // 2]) if diffs else (0.0, 0.0)
    print(f"  daily-derived vs PSC monthly means: median {med:.4f}, max {worst:.4f} (10^3 km^3)")
    if worst > 0.2 or med > 0.08:
        errors.append(f"daily-derived monthly means differ from PSC monthly (median {med:.3f}, max {worst:.3f})")
    return errors


CS2_BASE = "ftp://ftp.awi.de/sea_ice/product/cryosat2_smos/v300/nh/"
CS2_CELL_KM2 = 12.5 * 12.5
CS2_CITATION = ("Ricker, R., Hendricks, S., Kaleschke, L., Tian-Kunze, X., King, J., & Haas, C. (2017). "
                "A weekly Arctic sea-ice thickness data record from merged CryoSat-2 and SMOS satellite data. "
                "The Cryosphere, 11, 1607-1623. https://doi.org/10.5194/tc-11-1607-2017")
CS2_RE = re.compile(r"_(\d{8})_(\d{8})_\w+_v300_\d+_l4sit\.nc$")


def _ftp_list(url):
    p = subprocess.run(["curl", "-sS", "--max-time", "120", "--retry", "3", "--list-only", url],
                       capture_output=True, text=True)
    if p.returncode:
        raise RuntimeError(f"listing {url}: {p.stderr.strip()[:120]}")
    return p.stdout.split()


def _cs2_window(url):
    import numpy as np, netCDF4
    tmp = Path(tempfile.gettempdir()) / "cs2.nc"
    p = subprocess.run(["curl", "-sS", "--max-time", "600", "--retry", "3", "-o", str(tmp), url], capture_output=True, text=True)
    if p.returncode:
        raise RuntimeError(f"download {url}: {p.stderr.strip()[:120]}")
    try:
        with netCDF4.Dataset(tmp) as ds:
            sit = np.ma.filled(ds["sea_ice_thickness"][0].astype("f8"), np.nan)
            sic = np.ma.filled(ds["sea_ice_concentration"][0].astype("f8"), np.nan)
    finally:
        tmp.unlink(missing_ok=True)
    ice = np.isfinite(sic) & (sic >= 15)
    have = ice & np.isfinite(sit)
    area = float((sic[ice] / 100).sum() * CS2_CELL_KM2)
    area_t = float((sic[have] / 100).sum() * CS2_CELL_KM2)
    vol = float((sit[have] * sic[have] / 100).sum() * CS2_CELL_KM2 / 1000)            # km3
    return {"volume": round(vol / 1000, 4), "thickness": round(vol * 1000 / area_t, 4) if area_t else None,
            "ice_area": round(area / 1e6, 4), "thickness_coverage": round(area_t / area, 4) if area else None}


def fetch_cryosat2(previous):
    """
    Weekly Arctic sea ice volume (10^3 km^3) and mean thickness (m) from CS2SMOS v300.
    Keeps every week already in the previous block and adds new ones. Returns the block, or raises.
    """
    old = {w["start"]: w for w in (previous or {}).get("weekly", []) if "volume" in w}
    names = []
    today = datetime.date.today()
    folders = [f"LATEST/"]
    for y in {today.year, today.year - 1}:
        try:
            months = [m for m in _ftp_list(f"{CS2_BASE}{y}/") if re.fullmatch(r"\d\d", m)]
        except RuntimeError:
            continue
        folders += [f"{y}/{m}/" for m in months]
    for f in folders:
        for n in _ftp_list(CS2_BASE + f):
            r = CS2_RE.search(n)
            if r:
                names.append((r.group(1), r.group(2), CS2_BASE + f + n))
    if not names:
        raise RuntimeError("no CS2SMOS files listed")
    files = {}
    for s, e, u in sorted(names):
        files.setdefault(s, (s, e, u))
    monday = datetime.date(2010, 1, 4)
    want = [f for s, f in files.items() if (datetime.datetime.strptime(s, "%Y%m%d").date() - monday).days % 7 == 0]
    newest = max(files.values())
    if newest not in want:
        want.append(newest)
    # drop an earlier non-Monday "newest" window once it is superseded
    for s in list(old):
        if (datetime.datetime.strptime(s, "%Y%m%d").date() - monday).days % 7 and s != newest[0]:
            del old[s]
    added = 0
    for s, e, u in want:
        if s in old and s != newest[0]:
            continue
        rec = _cs2_window(u)
        if rec["thickness_coverage"] is not None and rec["thickness_coverage"] < 0.95:
            print(f"  CS2SMOS {s}: thickness covers {rec['thickness_coverage']:.0%} of the ice area; skipped")
            continue
        if not (0.5 <= rec["volume"] <= 40):
            raise RuntimeError(f"CS2SMOS {s}: implausible volume {rec['volume']}")
        old[s] = {"start": s, "end": e, **rec}
        added += 1
    weekly = [old[k] for k in sorted(old)]
    if len(weekly) < 100:
        raise RuntimeError(f"only {len(weekly)} CS2SMOS weeks; expected the 2010-on backfill")
    monthly = {}
    for w in weekly:
        mid = datetime.datetime.strptime(w["start"], "%Y%m%d").date() + datetime.timedelta(days=3)
        monthly.setdefault(f"{mid.year}-{mid.month:02d}", []).append(w)
    monthly = {k: {"volume": round(sum(w["volume"] for w in v) / len(v), 3),
                   "thickness": round(sum(w["thickness"] for w in v) / len(v), 3)}
               for k, v in monthly.items() if len(v) >= 3}
    last = weekly[-1]
    print(f"  CS2SMOS: {added} windows added; {len(weekly)} total through {last['end']}")
    return {
        "source": "AWI CS2SMOS v300, merged CryoSat-2 and SMOS weekly sea ice thickness",
        "source_url": "https://spaces.awi.de/confluence/x/DwVmEQ",
        "citation": CS2_CITATION,
        "updated_through": f"{last['end'][:4]}-{last['end'][4:6]}-{last['end'][6:]}",
        "note": "Whole Northern Hemisphere ice cover on the CS2SMOS grid, October-April only; not the PIOMAS model domain.",
        "weekly": weekly,
        "monthly": monthly,
    }


def main():
    files = discover_files()
    version = version_of(files["volume"])
    print(f"PIOMAS files ({version}): {files}")

    vol_years, last_vol = parse_daily(get(PSC_FILE_BASE + files["volume"], True), 0.5, 40, "volume")
    thk_years, last_thk = parse_daily(get(PSC_FILE_BASE + files["thickness"], True), 0.1, 6, "thickness")
    monthly = parse_monthly(get(PSC_FILE_BASE + files["monthly"]))

    errors = validate(vol_years, thk_years, last_vol, last_thk, monthly)
    if errors:
        raise RuntimeError("validation failed: " + "; ".join(errors))

    previous = {}
    if OUTPUT_PATH.exists():
        try:
            previous = json.loads(OUTPUT_PATH.read_text())
        except Exception:
            previous = {}

    try:
        cryosat2 = fetch_cryosat2(previous.get("cryosat2"))
    except Exception as exc:
        print(f"  CryoSat-2 not updated ({exc}); keeping previous block")
        cryosat2 = previous.get("cryosat2")

    piomas = {
        "version": version,
        "updated_through": last_vol.isoformat(),
        "units": {"volume": "1000 km3", "thickness": "m"},
        "source": f"PIOMAS {version}, University of Washington Polar Science Center",
        "source_url": PSC_DATA_PAGE,
        "citation": PIOMAS_CITATION,
        "volume": vol_years,
        "thickness": thk_years,
        # PSC's published monthly means (1000 km3), used for complete months so
        # monthly figures match the numbers PSC reports.
        "monthly_volume": {str(y): [None if v is None else round(v, 3) for v in row]
                           for y, row in sorted(monthly.items())},
    }
    if version == "v2.1":
        piomas["status_note"] = PAUSE_NOTE

    out = {
        "baseline_period": "1991-2020",
        "piomas": piomas,
        "cryosat2": cryosat2,
    }
    if previous.get("piomas", {}).get("version") not in (None, version):
        print(f"  PIOMAS version changed {previous['piomas']['version']} -> {version}: full replacement")

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(out, separators=(",", ":")))
    print(f"Wrote {OUTPUT_PATH} ({OUTPUT_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)

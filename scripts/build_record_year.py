#!/usr/bin/env python3
"""
Build public/record-year/<year>.json and public/record-year/index.json for
Year in Records (public/record-year.html).

Runs after scripts/build_record_watch.py, from the same cache of full daily
records (.rw-cache) and the same roster of long records. One file per calendar
year. Everything in a year's file is judged against the station's history
BEFORE that year, so a record counts if it was a record when it was set.

Per station and year:
  rec    every daily record: a value that set or tied the record for its
         calendar date (highest/lowest high, highest/lowest low, precipitation,
         snowfall, snow depth), with the record it replaced and whether it
         still stands: [day of year from 0, key, value, old record, its year,
         1 if no later year has matched it]
  near   how many more values ranked 2nd or 3rd for their date
  mon    monthly records: the month's extreme when it ranks in the top 3 of
         that month's extremes in earlier years
  ext    the year's extreme of each variable and its rank among earlier years'
         extremes (rank 1 = an all-time record)
  per    mean temperature, precipitation and snowfall for each month, each
         meteorological season, the calendar year and the snow season that
         ended in the year, each with its rank among earlier years
  stk    the longest streak of each Streak Tracker preset that ended in the
         year (or is still running at the end of the data), ranked against
         every earlier streak of the same kind

Ranking, parsing, floors and tolerances are the Record Watch ones (imported
from build_record_watch.py): competition ranks; a value is a record when no
earlier year beats it and at most two tie it; a period counts with at most
round(days/31) missing days; a station needs 30 earlier years.

Recent highs and lows pass the Record Watch checks first. Daily values are
preliminary for a while, so the checks cover the last QC_DAYS days of data;
older values are taken as ACIS has them (run over 2000–2026 the neighbor
check held back 376 values, nearly all real chinook and arctic-front days at
Great Falls, Havre, Colorado Springs and other mountain-front stations). A
value is held back when it is more than 25°F out of line with at least 3
neighbors within 150 mi (departures from each station's own 31-day median),
beats the all-time extreme of a record with 30+ years by more than 12°F, or
the day's range exceeds 75°F.

Modes
  --mode daily  the year of the latest data (and the year before it during
                January), plus any year in the range with no file yet
  --mode full   every year from FIRST_YEAR
  --years A-B   these years only
  --selftest    checks the year analysis against brute force and against the
                Record Watch window code on synthetic records
Files carry no timestamp, so an unchanged year is an unchanged file.
"""
import argparse, concurrent.futures as cf, datetime as dt, json, math, os, sys, time
from array import array
from bisect import bisect_left

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_record_watch as rw
from build_record_watch import (Rec, num, rank_info, mlen, tol_for, span_stat, period_end, shift_year,
                                suspect_temp, SINGLE, FLOOR, FLOOR_KEY, TOT_FLOOR, STREAKS, MIN_YEARS,
                                MIN_STREAKS, TOP, haversine, load_cached, p_strict)

ROOT = rw.ROOT
OUT_DIR = os.path.join(ROOT, 'public', 'record-year')
WATCH = rw.OUT
FIRST_YEAR = 2000
KEYS = list(SINGLE)                      # hi_hi, hi_lo, lo_hi, lo_lo, pcp, snow, snwd
PRESETS = list(STREAKS)
PERIODS = [f'm{m}' for m in range(1, 13)] + ['djf', 'mam', 'jja', 'son', 'yr', 'snowyr']
MIN_STATIONS = 280
QC_HALF = 15                             # the station's own median: 31 days centered on the day
QC_DAYS = 60                             # preliminary window: the days the daily build refetches
NAN = float('nan')


# ── periods of a calendar year ─────────────────────────────────────────
def period_span(year, per):
    if per[0] == 'm' and per[1:].isdigit():
        m = int(per[1:])
        return dt.date(year, m, 1), dt.date(year, m, mlen(year, m)), 'mon'
    if per == 'djf':
        a = dt.date(year - 1, 12, 1)
        return a, period_end(a, 'sea'), 'sea'
    if per in ('mam', 'jja', 'son'):
        a = dt.date(year, {'mam': 3, 'jja': 6, 'son': 9}[per], 1)
        return a, period_end(a, 'sea'), 'sea'
    if per == 'yr':
        return dt.date(year, 1, 1), dt.date(year, 12, 31), 'yr'
    if per == 'snowyr':
        return dt.date(year - 1, 7, 1), dt.date(year, 6, 30), 'snow'
    raise ValueError(per)


def two_ranks(v, others):
    """[value, rank from the top, rank from the bottom, n, flags]. Flags: 1 = the highest on record,
    2 = the lowest on record, 4 = in the top 3, 8 = in the bottom 3 (each with at most two earlier
    years at least as extreme, the Record Watch tie rule)."""
    hi = sum(1 for _, x in others if x > v)
    ge = sum(1 for _, x in others if x >= v)
    lo = sum(1 for _, x in others if x < v)
    le = sum(1 for _, x in others if x <= v)
    f = (4 if ge <= TOP - 1 else 0) | (8 if le <= TOP - 1 else 0)
    f |= (1 if hi == 0 and f & 4 else 0) | (2 if lo == 0 and f & 8 else 0)
    return [v, 1 + hi, 1 + lo, len(others) + 1, f]


# ── one station, many years ────────────────────────────────────────────
class Station:
    """Day-indexed record plus the lookups the year analysis needs, built once."""

    def __init__(self, rows):
        self.R = R = Rec(rows)
        self.A, self.by_md, self.mon, self.yr, self.bad = {}, {}, {}, {}, {}
        for key, (arr, desc) in SINGLE.items():
            A = [num(v) for v in getattr(R, arr)]
            by_md, mon, yr = {}, {}, {}
            for i, v in enumerate(A):
                d = R.date[i]
                m = mon.setdefault((d.year, d.month), [None, 0, 0])      # extreme, valid, missing
                y = yr.setdefault(d.year, [None, 0, 0])
                if v is None:
                    m[2] += 1; y[2] += 1
                    continue
                e = by_md.setdefault((d.month, d.day), ([], []))
                e[0].append(d.year); e[1].append(v)
                for x in (m, y):
                    x[1] += 1
                    if x[0] is None or (v > x[0] if desc else v < x[0]):
                        x[0] = v
            self.A[key], self.by_md[key], self.mon[key], self.yr[key] = A, by_md, mon, yr
        self._runs = {}

    def usable(self, key, i):
        """A single-day value that may be ranked: reported, above the floor, not a suspect temperature."""
        arr = SINGLE[key][0]
        v = self.A[key][i]
        if v is None:
            return False
        if key in FLOOR_KEY and v < FLOOR[FLOOR_KEY[key]]:
            return False
        if arr in ('hi', 'lo') and suspect_temp(self.R, self.A[key], i):
            return False
        return True

    def runs(self, preset):
        """(first valid index, [(start, end_exclusive), ...]) for a streak preset over the whole record."""
        if preset not in self._runs:
            name, test = STREAKS[preset]
            vals = rw.streak_series(self.R, name)
            nvalid = sum(1 for v in vals if v is not None)
            if (name == 'sd' and nvalid < 5 * 365) or nvalid == 0:
                self._runs[preset] = (None, [])
            else:
                st = rw.streak_state(vals, test)
                first = next((i for i, v in enumerate(st) if v is not None), None)
                runs, cs = [], -1
                if first is not None:
                    for i in range(first, self.R.n):
                        if st[i] == 1:
                            if cs < 0:
                                cs = i
                        elif cs >= 0:
                            runs.append((cs, i)); cs = -1
                    if cs >= 0:
                        runs.append((cs, self.R.n))
                self._runs[preset] = (first, runs)
        return self._runs[preset]


def year_records(S, year, end):
    """Daily records, near-record counts, monthly records and the year's extremes."""
    R = S.R
    i0, i1 = max(R.idx(dt.date(year, 1, 1)), 0), min(R.idx(end), R.n - 1)
    jan1 = dt.date(year, 1, 1).toordinal()
    y_first = R.date[0].year
    rec, mon_out, ext, near = [], [], [], [0] * len(KEYS)
    for kx, key in enumerate(KEYS):
        arr, desc = SINGLE[key]
        A, by_md = S.A[key], S.by_md[key]
        better = (lambda a, b: a > b) if desc else (lambda a, b: a < b)
        m_best, y_best = {}, None                       # this year's usable extremes: month → (v, i)
        for i in range(i0, i1 + 1):
            if not S.usable(key, i):
                continue
            v, d = A[i], R.date[i]
            if d.month not in m_best or better(v, m_best[d.month][0]):
                m_best[d.month] = (v, i)
            if y_best is None or better(v, y_best[0]):
                y_best = (v, i)
            ys, vs = by_md.get((d.month, d.day), ((), ()))
            n = bisect_left(ys, year)
            if n < MIN_YEARS:
                continue
            ge = sum(1 for x in vs[:n] if (x >= v if desc else x <= v))
            if ge > TOP - 1:
                continue
            gt = sum(1 for x in vs[:n] if (x > v if desc else x < v))
            if gt:
                near[kx] += 1
                continue
            prev = max(vs[:n]) if desc else min(vs[:n])
            prev_y = max(y for y, x in zip(ys[:n], vs[:n]) if x == prev)
            later = sum(1 for x in vs[n + 1:] if (x >= v if desc else x <= v)) if n < len(ys) and ys[n] == year else 0
            rec.append([R.date[i].toordinal() - jan1, kx, v, prev, prev_y, 0 if later else 1])
        # monthly records: this month's extreme against earlier years' extremes for the month
        for m, (v, i) in sorted(m_best.items()):
            oth = []
            for y in range(y_first, year):
                e = S.mon[key].get((y, m))
                if not e or e[0] is None:
                    continue
                if (y, m) == (y_first, R.date[0].month) and R.date[0].day > 1:
                    continue
                full = mlen(y, m)
                if e[2] + (full - e[1] - e[2]) <= tol_for(full):
                    oth.append((y, e[0]))
            info = rank_info(v, oth, desc)
            if rw.qualifies(info):
                mon_out.append([m, kx, v, R.date[i].toordinal() - jan1, info['r'], info['n'], info['prev'],
                                info['prevY'], info['atleast']])
        # the year's extreme against earlier years' extremes
        if y_best is None:
            ext.append(None)
            continue
        v, i = y_best
        oth = []
        for y in range(y_first, year):
            e = S.yr[key].get(y)
            if not e or e[0] is None:
                continue
            if y == y_first and (R.date[0].month, R.date[0].day) != (1, 1):
                continue
            L = 366 if mlen(y, 2) == 29 else 365
            if e[2] + (L - e[1] - e[2]) <= tol_for(L):
                oth.append((y, e[0]))
        info = rank_info(v, oth, desc)
        if info is None or info['n'] < MIN_YEARS:
            ext.append([v, R.date[i].toordinal() - jan1])
        else:
            ext.append([v, R.date[i].toordinal() - jan1, info['r'], info['n'], info['prev'], info['prevY'], info['atleast']])
    rec.sort(key=lambda r: (r[0], r[1]))
    return rec, near, mon_out, ext


def year_periods(S, year, end):
    """{period: {'t': ranks of mean temperature, 'p': precipitation, 's': snowfall}} for complete periods;
    the calendar year is ranked to date (same dates in earlier years) until it is complete."""
    R = S.R
    y_first = R.date[0].year
    out = {}
    for per in PERIODS:
        a, b, kind = period_span(year, per)
        if b > end:
            if per != 'yr' or a > end:
                continue
            b = end
        entry = {}
        for code, var in (('t', 'mean'), ('p', 'pcp'), ('s', 'snow')):
            if code == 's' and kind not in ('snow', 'mon') and per != 'djf':
                continue
            if code != 's' and kind == 'snow':
                continue
            v = span_stat(R, var, a, b)
            if v is None:
                continue
            oth = []
            for y in range(y_first, a.year + 1):
                dy = y - a.year
                if dy == 0:
                    continue
                x = span_stat(R, var, shift_year(a, dy), shift_year(b, dy))
                if x is not None:
                    oth.append((y, x))
            if len(oth) < MIN_YEARS:
                continue
            if code == 's' and v < 0.1 and (kind != 'snow' or max(x for _, x in oth) < TOT_FLOOR['snow']):
                continue                                   # no snow: kept only as a snow season where it does snow
            entry[code] = two_ranks(round(v, 2), [(y, round(x, 2)) for y, x in oth])
        if entry:
            out[per] = entry
    return out


def year_streaks(S, year, end):
    """Per preset: the longest run that ended in the year, or is still running at the end of the data."""
    R = S.R
    i_end = min(R.idx(end), R.n - 1)
    out = []
    for preset in PRESETS:
        first, runs = S.runs(preset)
        best = None
        for s, e in runs:
            last = min(e - 1, i_end)
            if s > i_end:
                break
            ongoing = e - 1 >= i_end and end.year == year and e == R.n
            if R.date[last].year != year or (e - 1 > i_end and not ongoing):
                continue
            L = last - s + 1
            if best is None or L > best[0]:
                best = (L, s, last, ongoing)
        if best is None:
            out.append(None)
            continue
        L, s, last, ongoing = best
        prior = sorted(e - b for b, e in runs if e <= s)
        j1 = dt.date(year, 1, 1).toordinal()
        row = [L, R.date[s].toordinal() - j1, R.date[last].toordinal() - j1, 1 if ongoing else 0]
        if len(prior) + 1 >= MIN_STREAKS and (last - first + 1) >= MIN_YEARS * 365:
            ge = len(prior) - bisect_left(prior, L)
            gt = len(prior) - bisect_left(prior, L + 1)
            rec_len = prior[-1]
            rec_y = max(R.date[e - 1].year for b, e in runs if e <= s and e - b == rec_len)
            row += [1 + gt, len(prior) + 1, rec_len, rec_y, ge]
        out.append(row)
    return out


def reported_days(S, year, end):
    R = S.R
    i0, i1 = max(R.idx(dt.date(year, 1, 1)), 0), min(R.idx(end), R.n - 1)
    return sum(1 for i in range(i0, i1 + 1) if R.hi[i] is not None or R.lo[i] is not None)


def history_years(S, year):
    """Complete-enough years (300+ days with a high) before `year`."""
    c = {}
    for d, h in zip(S.R.date, S.R.hi):
        if h is not None and d.year < year:
            c[d.year] = c.get(d.year, 0) + 1
    return (min(c) if c else None), sum(1 for v in c.values() if v >= 300)


# ── quality control across a span of years ─────────────────────────────
def span_temps(args):
    """Worker, pass 1: highs and lows for the span, and the record's extremes before it."""
    s, a_iso, b_iso = args
    c = load_cached(s['sid'])
    if not c or not c.get('rows'):
        return None
    a, b = dt.date.fromisoformat(a_iso), dt.date.fromisoformat(b_iso)
    n = (b - a).days + 1
    hi, lo = array('d', [NAN]) * n, array('d', [NAN]) * n
    phi = plo = None
    yrs = set()
    for r in c['rows']:
        h, l = p_strict(r[1]), p_strict(r[2])
        h = h if isinstance(h, float) else None
        l = l if isinstance(l, float) else None
        if r[0] < a_iso:
            if h is not None:
                yrs.add(r[0][:4])
            if h is not None and (phi is None or h > phi):
                phi = h
            if l is not None and (plo is None or l < plo):
                plo = l
        elif r[0] <= b_iso:
            k = (dt.date.fromisoformat(r[0]) - a).days
            if h is not None:
                hi[k] = h
            if l is not None:
                lo[k] = l
    return dict(sid=s['sid'], lat=s['lat'], lon=s['lon'], hi=hi, lo=lo, phi=phi, plo=plo, long=len(yrs) > MIN_YEARS)


def _median(v):
    v = sorted(v); n = len(v)
    return v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2


def qc_span(temps, k0, k1):
    """temps: span_temps() results. Checks days k0..k1 of the span (the days outside only feed the
    running medians). Returns {sid: [[k, 'hi'|'lo', value, reason], ...]}."""
    out = {}
    def add(t, k, el, why):
        lst = out.setdefault(t['sid'], [])
        if not any(x[0] == k and x[1] == el for x in lst):
            lst.append([k, el, t[el][k], why])
    for t in temps:
        phi, plo = t['phi'], t['plo']
        hi, lo = t['hi'], t['lo']
        for k in range(len(hi)):
            h, l = hi[k], lo[k]
            hok, lok = h == h, l == l
            if k0 <= k <= k1:
                if hok and lok and h - l > rw.QC_RANGE_F:
                    add(t, k, 'hi', 'range'); add(t, k, 'lo', 'range'); hok = lok = False
                if hok and t.get('long', True) and phi is not None and h > phi + rw.QC_RECORD_F:
                    add(t, k, 'hi', 'record'); hok = False
                if lok and t.get('long', True) and plo is not None and l < plo - rw.QC_RECORD_F:
                    add(t, k, 'lo', 'record'); lok = False
            if hok and (phi is None or h > phi):
                phi = h
            if lok and (plo is None or l < plo):
                plo = l
    nb = [[j for j, u in enumerate(temps) if j != i and haversine(t['lat'], t['lon'], u['lat'], u['lon']) <= rw.QC_NEIGHBOR_MI]
          for i, t in enumerate(temps)]
    for el in ('hi', 'lo'):
        dep = []
        for t in temps:
            a = t[el]; n = len(a)
            d = array('d', [NAN]) * n
            for k in range(max(0, k0), min(n - 1, k1) + 1):
                x = a[k]
                if x != x:
                    continue
                w = [y for y in a[max(0, k - QC_HALF):k + QC_HALF + 1] if y == y]
                if len(w) >= 10:
                    d[k] = x - _median(w)
            dep.append(d)
        for i, t in enumerate(temps):
            di = dep[i]
            for k in range(max(0, k0), min(len(di) - 1, k1) + 1):
                x = di[k]
                if x != x:
                    continue
                around = [dep[j][k] for j in nb[i] if dep[j][k] == dep[j][k]]
                if len(around) >= rw.QC_MIN_NEIGHBORS and abs(x - _median(around)) > rw.QC_SPATIAL_F:
                    add(t, k, el, 'neighbors')
    return out


# ── build ──────────────────────────────────────────────────────────────
def mask_rows(rows, drop):
    """drop: {iso date: {'hi','lo'}} → rows with those values set to missing."""
    if not drop:
        return rows
    return [([r[0], 'M' if 'hi' in drop[r[0]] else r[1], 'M' if 'lo' in drop[r[0]] else r[2]] + list(r[3:]))
            if r[0] in drop else r for r in rows]


def analyse_station(args):
    """Worker: one record → {year: entry}."""
    s, years, end_iso, sus = args
    c = load_cached(s['sid'])
    if not c or not c.get('rows'):
        return None
    end = dt.date.fromisoformat(end_iso)
    drop = {}
    for iso, el, _, _ in sus or []:
        drop.setdefault(iso, set()).add(el)
    S = Station(mask_rows(c['rows'], drop))
    out = {}
    for year in years:
        y_end = min(end, dt.date(year, 12, 31))
        if S.R.idx(dt.date(year, 1, 1)) >= S.R.n:
            continue
        y0, ny = history_years(S, year)
        if y0 is None:
            continue
        e = dict(id=s['id'], name=s['name'], st=s['st'], lat=s['lat'], lon=s['lon'], sid=s['sid'], thread=s['thread'],
                 tname=s['tname'], tst=s['tst'], dist=s['dist'], y0=y0, ny=ny, days=reported_days(S, year, y_end))
        if ny >= MIN_YEARS:
            e['rec'], e['near'], e['mon'], e['ext'] = year_records(S, year, y_end)
            e['per'] = year_periods(S, year, y_end)
            e['stk'] = year_streaks(S, year, y_end)
        q = [[(dt.date.fromisoformat(iso) - dt.date(year, 1, 1)).days, el, v, why]
             for iso, el, v, why in sus or [] if iso[:4] == str(year)]
        if q:
            e['qc'] = q
        out[year] = e
    return s['id'], out


def summary(year, end, stations):
    """National counts for the index (the page works the rest out from the year's file)."""
    long_ = [s for s in stations if 'rec' in s]
    counts = [0] * len(KEYS)
    by_day = {}
    for s in long_:
        for r in s['rec']:
            counts[r[1]] += 1
            by_day[r[0]] = by_day.get(r[0], 0) + 1
    all_time = sum(1 for s in long_ if any(x and len(x) > 2 and x[2] == 1 and x[6] <= TOP - 1 for x in s['ext']))
    def per_count(per, code, top):
        n = 0
        for s in long_:
            x = s['per'].get(per, {}).get(code)
            if x and x[4] & (1 if top else 2):
                n += 1
        return n
    busiest = max(by_day.items(), key=lambda kv: (kv[1], -kv[0])) if by_day else (None, 0)
    return dict(y=year, end=end.isoformat(), complete=end >= dt.date(year, 12, 31), stations=len(long_),
                rec=dict(zip(KEYS, counts)), total=sum(counts), allTime=all_time,
                busiest=[busiest[0], busiest[1]],
                year=dict(warm=per_count('yr', 't', True), cold=per_count('yr', 't', False),
                          wet=per_count('yr', 'p', True), dry=per_count('yr', 'p', False)))


def slim(o):
    """Whole-number floats as ints (91.0 → 91): about a tenth off the file."""
    if isinstance(o, float):
        return int(o) if o.is_integer() else o
    if isinstance(o, list):
        return [slim(x) for x in o]
    if isinstance(o, dict):
        return {k: slim(v) for k, v in o.items()}
    return o


def write_json(path, obj):
    obj = slim(obj)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, separators=(',', ':'))
    os.replace(tmp, path)


def validate(doc):
    st = doc['stations']
    if len(st) < MIN_STATIONS:
        sys.exit(f"{doc['year']}: only {len(st)} records — not writing.")
    ndays = (dt.date.fromisoformat(doc['end']) - dt.date(doc['year'], 1, 1)).days + 1
    long_ = [s for s in st if 'rec' in s]
    if len(long_) < 0.7 * len(st):
        sys.exit(f"{doc['year']}: only {len(long_)} long records — not writing.")
    rep = sum(1 for s in st if s['days'] >= 0.8 * ndays)
    if rep < 0.75 * len(st):
        sys.exit(f"{doc['year']}: only {rep} of {len(st)} report most of the year — not writing.")
    for s in long_:
        for r in s['rec']:
            if not (0 <= r[0] < ndays and 0 <= r[1] < len(KEYS)):
                sys.exit(f"{doc['year']} {s['id']}: bad record row {r}")
        if len(s['ext']) != len(KEYS) or len(s['stk']) != len(PRESETS) or len(s['near']) != len(KEYS):
            sys.exit(f"{doc['year']} {s['id']}: bad lengths")
    n = doc['sum']['total']
    per = n / max(1, len(long_)) / ndays * 365
    if not 2 <= per <= 80:
        sys.exit(f"{doc['year']}: {per:.1f} daily records per station-year is outside 2–80 — not writing.")
    print(f"OK {doc['year']}: {len(st)} records ({len(long_)} with {MIN_YEARS}+ years), through {doc['end']}, "
          f"{n} daily records ({per:.1f} per station-year), {doc['sum']['allTime']} stations with an all-time record")


def build(years, end, workers):
    roster, threads = rw.read_rosters()
    metas = [s for s in rw.assign_records(roster, threads) if os.path.exists(rw.cache_path(s['sid']))]
    if len(metas) < MIN_STATIONS:
        sys.exit(f'Only {len(metas)} cached records — run build_record_watch.py first.')
    years = sorted(years)
    t0 = time.time()
    q0 = max(dt.date(years[0], 1, 1), end - dt.timedelta(days=QC_DAYS - 1))
    q1 = min(end, dt.date(years[-1], 12, 31))
    sus = {}
    if q0 <= q1:
        a, b = q0 - dt.timedelta(days=QC_HALF), q1 + dt.timedelta(days=QC_HALF)
        with cf.ProcessPoolExecutor(workers) as ex:
            temps = [r for r in ex.map(span_temps, [(s, a.isoformat(), b.isoformat()) for s in metas], chunksize=8) if r]
        sus_k = qc_span(temps, QC_HALF, len(temps[0]['hi']) - 1 - QC_HALF)
        sus = {sid: [[(a + dt.timedelta(days=k)).isoformat(), el, v, why] for k, el, v, why in lst] for sid, lst in sus_k.items()}
    held = sum(len(v) for v in sus.values())
    print(f'Checked highs and lows {q0} → {q1} in {time.time() - t0:.0f}s: {held} values held back')
    for sid, lst in sorted(sus.items()):
        for iso, el, v, why in sorted(lst):
            print(f'  held back: {sid} {iso} {el} {v:g} ({why})')
    t0 = time.time()
    by_year = {y: [] for y in years}
    with cf.ProcessPoolExecutor(workers) as ex:
        for res in ex.map(analyse_station, [(s, years, end.isoformat(), sus.get(s['sid'])) for s in metas], chunksize=4):
            if not res:
                continue
            for y, e in res[1].items():
                by_year[y].append(e)
    print(f'Analysed {len(metas)} records × {len(years)} years in {time.time() - t0:.0f}s')
    os.makedirs(OUT_DIR, exist_ok=True)
    for y in years:
        y_end = min(end, dt.date(y, 12, 31))
        doc = dict(year=y, start=f'{y}-01-01', end=y_end.isoformat(), complete=y_end >= dt.date(y, 12, 31),
                   top=TOP, minYears=MIN_YEARS, keys=KEYS, presets=PRESETS, periods=PERIODS,
                   sum=summary(y, y_end, by_year[y]), stations=by_year[y])
        validate(doc)
        p = os.path.join(OUT_DIR, f'{y}.json')
        write_json(p, doc)
        print(f'  wrote {os.path.relpath(p, ROOT)} ({os.path.getsize(p) / 1e3:.0f} KB)')


def write_index():
    rows = []
    for f in sorted(os.listdir(OUT_DIR)):
        if f[:4].isdigit() and f.endswith('.json') and len(f) == 9:
            with open(os.path.join(OUT_DIR, f), encoding='utf-8') as fh:
                rows.append(json.load(fh)['sum'])
    if not rows:
        sys.exit('No year files — index not written.')
    write_json(os.path.join(OUT_DIR, 'index.json'), dict(keys=KEYS, years=rows))
    print(f'Index: {rows[0]["y"]}–{rows[-1]["y"]} ({len(rows)} years)')


# ── self-test ──────────────────────────────────────────────────────────
def selftest():
    assert period_span(2026, 'djf')[:2] == (dt.date(2025, 12, 1), dt.date(2026, 2, 28))
    assert period_span(2024, 'm2')[1] == dt.date(2024, 2, 29) and period_span(2026, 'snowyr')[0] == dt.date(2025, 7, 1)
    assert two_ranks(5, [(1, 5), (2, 7), (3, 1)]) == [5, 2, 2, 4, 12] and two_ranks(9, [(1, 9), (2, 7)]) == [9, 1, 2, 3, 13]
    end = dt.date(2026, 11, 18)
    for seed in (1, 2, 3):
        rows = rw.synth_rows(seed, years=70, end=end)
        S = Station(rows)
        R = S.R
        for year in (2026, 2019):
            y_end = min(end, dt.date(year, 12, 31))
            rec, near, mon, ext = year_records(S, year, y_end)
            got = {(r[0], r[1]): r for r in rec}
            jan1 = dt.date(year, 1, 1)
            n_rec = n_near = 0
            for i in range(R.idx(jan1), R.idx(y_end) + 1):
                d = R.date[i]
                for kx, key in enumerate(KEYS):
                    arr, desc = SINGLE[key]
                    A = S.A[key]
                    v = A[i]
                    ok = v is not None and not (key in FLOOR_KEY and v < FLOOR[FLOOR_KEY[key]]) \
                        and not (arr in ('hi', 'lo') and suspect_temp(R, A, i))
                    oth = [(R.date[j].year, A[j]) for j in range(R.n) if A[j] is not None and R.date[j].month == d.month
                           and R.date[j].day == d.day and R.date[j].year < year] if ok else []
                    b = rank_info(v, oth, desc) if ok else None
                    g = got.get(((d - jan1).days, kx))
                    if b and rw.qualifies(b) and b['r'] == 1:
                        assert g and g[2:5] == [v, b['prev'], b['prevY']], (seed, year, d, key, g, b)
                        later = [A[j] for j in range(R.n) if A[j] is not None and R.date[j].month == d.month
                                 and R.date[j].day == d.day and R.date[j].year > year]
                        assert g[5] == (0 if any((x >= v if desc else x <= v) for x in later) else 1)
                        n_rec += 1
                    else:
                        assert g is None, (seed, year, d, key, g, b)
                        if b and rw.qualifies(b):
                            n_near += 1
            assert n_rec == len(rec) and n_near == sum(near), (n_rec, len(rec), n_near, sum(near))
            # the Record Watch window code on the record cut off at the end of the year gives the same date ranks
            cut = Rec([r for r in rows if r[0] <= y_end.isoformat()])
            win = [(k, cut.idx(y_end - dt.timedelta(days=rw.WINDOW - 1 - k))) for k in range(rw.WINDOW)]
            for f in rw.single_day_flags(cut, win):
                x = f['s'].get('date')
                day = (y_end - dt.timedelta(days=rw.WINDOW - 1 - f['d']) - jan1).days
                if day < 0:
                    continue
                g = got.get((day, KEYS.index(f['k'])))
                if x and x[1] >= MIN_YEARS and x[5] <= TOP - 1 and x[0] == 1:
                    assert g and [g[3], g[4]] == [x[2], x[3]], (seed, year, f, g)
                # monthly and all-time ranks agree on the day that holds the extreme
                for sc, lst in (('mon', mon), ('all', None)):
                    x = f['s'].get(sc)
                    if not x:
                        continue
                    if sc == 'mon':
                        m = (jan1 + dt.timedelta(days=day)).month
                        h = next((q for q in lst if q[0] == m and q[1] == KEYS.index(f['k'])), None)
                        if h and h[3] == day:
                            assert [h[4], h[5], h[6], h[7], h[8]] == [x[0], x[1], x[2], x[3], x[5]], (seed, year, f, h)
                    else:
                        h = ext[KEYS.index(f['k'])]
                        if h and h[1] == day and len(h) > 2:
                            assert h[2:] == [x[0], x[1], x[2], x[3], x[5]], (seed, year, f, h)
            # periods: a direct loop for one month and the year to date
            per = year_periods(S, year, y_end)
            def direct(var, a, b):
                arr = {'pcp': R.tpcp, 'snow': R.tsn, 'mean': R.mean}[var]
                ia, ib = R.idx(a), R.idx(b)
                if ia < 0 or ib >= R.n:
                    return None
                vals = arr[ia:ib + 1]
                miss = sum(1 for x in vals if x is None)
                if miss > tol_for(len(vals)):
                    return None
                s = sum(x for x in vals if x is not None)
                return round(s / (len(vals) - miss), 2) if var == 'mean' else round(s, 2)
            for pname, a, b in (('m3', dt.date(year, 3, 1), dt.date(year, 3, 31)), ('yr', jan1, y_end)):
                for code, var in (('t', 'mean'), ('p', 'pcp')):
                    v = direct(var, a, b)
                    oth = [direct(var, shift_year(a, y - year), shift_year(b, y - year)) for y in range(R.date[0].year, year)]
                    oth = [x for x in oth if x is not None]
                    g = per.get(pname, {}).get(code)
                    if v is None or len(oth) < MIN_YEARS:
                        assert g is None
                        continue
                    assert g and abs(g[0] - v) < 0.011 and g[3] == len(oth) + 1, (seed, year, pname, code, g, v, len(oth))
                    assert abs(g[1] - (1 + sum(1 for x in oth if x > g[0]))) <= 1, (seed, year, pname, code, g)
            assert ('m12' in per) == (year < 2026) and 'yr' in per
            # streaks against brute force at the run's last day
            for px, preset in enumerate(PRESETS):
                row = year_streaks(S, year, y_end)[px]
                if not row:
                    continue
                last = R.idx(jan1 + dt.timedelta(days=row[2]))
                b = rw.brute_streak(R, last, preset)
                assert b and b[0] == row[0], (seed, year, preset, row, b)
                if len(row) > 4:
                    assert (row[4], row[8], row[5]) == (b[1], b[2], b[3]), (seed, year, preset, row, b)
                assert (jan1 + dt.timedelta(days=row[2])).year == year and row[2] - row[1] + 1 == row[0]
        print(f'selftest seed {seed}: daily, monthly, all-time, period and streak ranks OK')
    # quality control: one garbled station among calm neighbors; a shared heat wave is left alone
    import random
    rnd = random.Random(5)
    n = 90
    def stn(i, spike=None, wave=False):
        hi = array('d', [70 + rnd.gauss(0, 3) for _ in range(n)])
        lo = array('d', [x - 18 for x in hi])
        if spike:
            hi[50], lo[50] = spike
        if wave:
            hi[40] += 22; lo[40] += 22
        return dict(sid=f'S{i}', lat=34 + i * 0.3, lon=-118 + i * 0.2, hi=hi, lo=lo, phi=114.0, plo=22.0)
    ts = [stn(i) for i in range(5)] + [stn(9, (130.0, 18.0))]
    sus = qc_span(ts, QC_HALF, n - 1 - QC_HALF)
    assert set(sus) == {'S9'} and {(x[0], x[1]) for x in sus['S9']} == {(50, 'hi'), (50, 'lo')}, sus
    assert not qc_span([stn(i, wave=True) for i in range(6)], QC_HALF, n - 1 - QC_HALF)
    lone = [dict(sid='A', lat=61, lon=-150, hi=array('d', [40.0] * 60 + [99.0] + [40.0] * 29), lo=array('d', [30.0] * n), phi=86.0, plo=-38.0)]
    assert {(x[0], x[1], x[3]) for x in qc_span(lone, QC_HALF, n - 1 - QC_HALF)['A']} == {(60, 'hi', 'record')}
    lone[0]['long'] = False                              # a young record may jump past its own short history
    assert not qc_span(lone, QC_HALF, n - 1 - QC_HALF)
    print('selftest OK')


def parse_years(txt):
    out = set()
    for part in txt.split(','):
        part = part.strip()
        if not part:
            continue
        if '-' in part:
            a, b = part.split('-')
            out.update(range(int(a), int(b) + 1))
        else:
            out.add(int(part))
    return sorted(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mode', choices=['full', 'daily'], default='daily')
    ap.add_argument('--years', default='')
    ap.add_argument('--end', default='', help='last day of data (default: the end date in record-watch-data.json)')
    ap.add_argument('--workers', type=int, default=max(1, os.cpu_count() or 1))
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        selftest()
        return
    if a.end:
        end = dt.date.fromisoformat(a.end)
    else:
        with open(WATCH, encoding='utf-8') as f:
            end = dt.date.fromisoformat(json.load(f)['end'])
    if a.years:
        years = [y for y in parse_years(a.years) if y <= end.year]
    elif a.mode == 'full':
        years = list(range(FIRST_YEAR, end.year + 1))
    else:
        years = [end.year] + ([end.year - 1] if end.month == 1 else [])
        years += [y for y in range(FIRST_YEAR, end.year) if not os.path.exists(os.path.join(OUT_DIR, f'{y}.json'))]
    years = sorted(set(years))
    if not years:
        sys.exit('No years to build.')
    print(f'Year in Records: {years[0]}–{years[-1]} ({len(years)} years), data through {end}')
    t0 = time.time()
    build(years, end, a.workers)
    write_index()
    print(f'Done in {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()

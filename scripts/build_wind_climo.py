#!/usr/bin/env python3
"""Build the per-station wind climatology files read by wind-hour-heatmap.html.

Stations: every station in the shared roster (public/station-roster.js).

Output
  public/wind-climo/<ICAO>.json        main file (loaded when a station is picked)
  public/wind-climo/years/<ICAO>.json  month x hour mean speed for every year
                                       (loaded only by the Year view)
  public/wind-climo/index.json         stations with a current-format file

Main file
  diurnal  1991-2020 month x hour normals: mean speed, vector-mean direction,
           steadiness, % calm, % of hours with a gust, most frequent 16-point
           direction and its share
  rose     1991-2020 direction x speed-band hour counts by month and 3-hour
           block of the day, plus calm and variable counts
  dist     1991-2020 hours at each whole-knot speed (0..60, 60 = 60+) by month
  monthly  one mean speed per year-month, first year to the last complete month
  gusts    the highest quality-controlled peak gusts on record, one per storm
  asos     ASOS commissioning date and anemometer height from NCEI HOMR

Source: IEM ASOS archive (asos.py), routine + special reports, one UTC year per
request for a group of stations. IEM partitions its tables by UTC year, so a
request inside one UTC year is the cheapest query it can run. IEM throttles to
one request per second per IP.

Hourly values follow the heatmap suite's observation selection:
  * an ob at :45 or later belongs to the next hour's window
  * the routine ob (the year's most common report minute) supplies the wind
  * a special fills in only when the routine ob has no wind, and then it is
    the special closest to the routine time
  * the hour's gust is the highest gust or peak wind (PK WND) of any ob in the
    window; 0 when wind was reported without one

Quality control: the site's hourly QC rules for wind (public/hourly-qc.js,
rules 1, 4 and 5): hard limits, 1-2 hour sustained-wind spikes, and gusts far
above the sustained wind; plus a stricter check on gusts of 60 mph or more
(rule 6 in qc_wind), since the highest ones are shown as records. "Precip or thunder nearby" comes from IEM's present-
weather codes and the hourly precip group.

Modes
  full         fetch first year..now for the stations, rebuild everything
  incremental  refetch the last two UTC years, replace those years' rows,
               keep the stored normals; merge the gust list
  auto         (default) full for stations without a current-format file (or
               one more than a year stale), incremental for the rest

--max-minutes bounds a full build: stations are built in groups, each group's
files are written when it finishes, and the script exits with code 3 when the
time budget runs out with groups still to do (the workflow then commits and
starts itself again). It bails without writing a group if a year cannot be
fetched after retries and splitting.
"""

import argparse
import csv
import http.client
import io
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from array import array
from collections import Counter
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

IEM_BASE = os.environ.get("IEM_BASE", "https://mesonet.agron.iastate.edu")
IEM_URL = IEM_BASE.rstrip("/") + "/cgi-bin/request/asos.py"
HOMR_URL = os.environ.get(
    "HOMR_URL", "https://www.ncei.noaa.gov/access/homr/file/asos-stations.txt")
ROSTER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "station-roster.js")

FORMAT_VERSION = 2
QC_VERSION = 4               # bump to make auto mode rebuild every station
FIRST_YEAR = 1970
NORMALS = (1991, 2020)
KT_TO_MPH = 1.15078

MIN_GAP_S = float(os.environ.get("WIND_MIN_GAP_S", "1.5"))   # IEM: 1 request / second / IP
RETRY_WAITS = tuple(float(x) for x in os.environ.get("WIND_RETRY_WAITS", "10,30,90").split(","))
REQUEST_TIMEOUT = 900
STATIONS_PER_REQUEST = int(os.environ.get("WIND_STATIONS_PER_REQUEST", "10"))

DIURNAL_MIN_N = 100          # hours per month-hour cell over 30 years (~900 possible)
MONTH_MIN_HOURS = 150        # hourly values in a year-month
MONTH_MIN_BINS = 8           # hour-of-day bins with >= MONTH_BIN_MIN_N values
MONTH_BIN_MIN_N = 5
YEAR_CELL_MIN_N = 15         # hours in one year's month-hour cell (Year view)
ROSE_BANDS_KT = (7, 11, 17, 22)   # band starts above 1 kt: 1-6, 7-10, 11-16, 17-21, 22+
DIST_MAX_KT = 60
GUSTS_KEEP = 15              # stored (the tool shows 10); extra rows survive incremental merges
MISS = -1

# IEM ids that are not the ICAO minus its leading K
IEM_ID = {}
IEM_ALIAS = {"SJU": "TJSJ"}       # ids IEM may print in the station column


def log(msg):
    print(msg, flush=True)


def warn(msg):
    print(f"::warning::{msg}" if os.environ.get("GITHUB_ACTIONS") else f"WARNING: {msg}", flush=True)


# ─────────────────────────────────────────────────────────────────────────────
# Roster
# ─────────────────────────────────────────────────────────────────────────────
def read_roster(path=ROSTER):
    src = open(path, encoding="utf-8").read()
    rows = re.findall(r'\["([A-Z0-9]{3,5})","([^"]*)","([A-Z]{0,2})",(-?[\d.]+),(-?[\d.]+),"([A-Z]{2})"\]', src)
    zones = dict(re.findall(r"(\w{2}):'([A-Za-z_/]+)'", src[src.index("STATION_TZ_IANA"):].split(";")[0]))
    exact = dict(re.findall(r"(\w{4,5}):'([A-Za-z_/]+)'", src[src.index("STATION_TZ_EXACT={"):].split("};")[0]))
    if len(rows) < 300 or len(zones) < 8:
        sys.exit(f"Roster parse found {len(rows)} stations / {len(zones)} zones")
    out = {}
    for icao, name, st, lat, lon, tz in rows:
        out[icao] = {"id": icao, "name": name, "st": st, "lat": float(lat), "lon": float(lon),
                     "tz": exact.get(icao) or zones[tz]}
    return out


def iem_id(icao):
    if icao in IEM_ID:
        return IEM_ID[icao]
    return icao[1:] if len(icao) == 4 and icao[0] == "K" else icao


# ─────────────────────────────────────────────────────────────────────────────
# Fetching
# ─────────────────────────────────────────────────────────────────────────────
class TransientError(Exception):
    pass


class FatalFetchError(Exception):
    pass


class InvalidStation(Exception):
    """IEM rejected a station id (HTTP 422 'Invalid station identifier')."""

    def __init__(self, iem):
        super().__init__(iem)
        self.iem = iem


_last_request = [0.0]


def _http_get(url):
    gap = time.monotonic() - _last_request[0]
    if gap < MIN_GAP_S:
        time.sleep(MIN_GAP_S - gap)
    _last_request[0] = time.monotonic()
    req = urllib.request.Request(url, headers={"User-Agent": "contextclimate.io wind climatology builder"})
    try:
        with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT) as r:
            return r.read().decode("ascii", "ignore")
    except urllib.error.HTTPError as e:
        if e.code >= 500 or e.code in (408, 425, 429):
            raise TransientError(f"HTTP {e.code}") from e
        body = e.read()[:400].decode("utf-8", "replace")
        m = re.search(r"Invalid station identifier: ([A-Z0-9]+)", body)
        if e.code == 422 and m:
            raise InvalidStation(m.group(1)) from e
        raise FatalFetchError(f"HTTP {e.code}: {body[:200]!r}") from e
    except (urllib.error.URLError, http.client.HTTPException, TimeoutError, ConnectionError, OSError) as e:
        # HTTPException covers IncompleteRead: IEM closing a stream mid-transfer
        raise TransientError(str(e)) from e


DATA_COLS = ("sknt", "drct", "gust", "peak_wind_gust", "peak_wind_drct", "p01i", "wxcodes")


def iem_url(stations, sts, ets):
    q = [("station", s) for s in stations]
    q += [("data", c) for c in DATA_COLS]
    q += [("sts", sts.strftime("%Y-%m-%dT%H:%MZ")), ("ets", ets.strftime("%Y-%m-%dT%H:%MZ")),
          ("tz", "Etc/UTC"), ("format", "onlycomma"), ("latlon", "no"), ("elev", "no"),
          ("missing", "M"), ("trace", "T"), ("direct", "no"),
          # 2 is IEM's legacy code for "routine + specials" (expands to 2,3,4);
          # leaves out 1 = 5-minute HFMETAR
          ("report_type", "2")]
    return IEM_URL + "?" + urllib.parse.urlencode(q)


def _get_with_retries(url, label):
    last = None
    for attempt in range(len(RETRY_WAITS) + 1):
        try:
            return _http_get(url)
        except TransientError as e:
            last = e
            if attempt < len(RETRY_WAITS):
                log(f"    {label}: {e} -- retry in {RETRY_WAITS[attempt]}s")
                time.sleep(RETRY_WAITS[attempt])
    raise TransientError(f"{label}: {last}")


def fetch_span(stations, sts, ets, depth=0):
    """CSV texts covering stations x [sts, ets). A transient failure that
    survives the retries splits the request: first the station list, then
    (for one station) the time span, always inside one UTC year."""
    label = f"{sts:%Y-%m-%d}..{ets:%Y-%m-%d} x{len(stations)}"
    try:
        return [_get_with_retries(iem_url(stations, sts, ets), label)]
    except TransientError:
        if depth >= 8:
            raise
        if len(stations) > 1:
            mid = len(stations) // 2
            log(f"    splitting {label} by station")
            return (fetch_span(stations[:mid], sts, ets, depth + 1)
                    + fetch_span(stations[mid:], sts, ets, depth + 1))
        if (ets - sts).days >= 20:
            mid = (sts + (ets - sts) / 2).replace(minute=0, second=0, microsecond=0)
            log(f"    splitting {label} by time")
            return (fetch_span(stations, sts, mid, depth + 1)
                    + fetch_span(stations, mid, ets, depth + 1))
        raise


def fetch_year(year, icaos):
    # ets is exclusive; 23:59 keeps the request inside the year's partition
    sts = datetime(year, 1, 1, 0, 0, tzinfo=timezone.utc)
    ets = datetime(year, 12, 31, 23, 59, tzinfo=timezone.utc)
    now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    if ets > now:
        ets = now
    return fetch_span([iem_id(s) for s in icaos], sts, ets)


# ─────────────────────────────────────────────────────────────────────────────
# Parsing + hourly selection
# ─────────────────────────────────────────────────────────────────────────────
WX_PRECIP = re.compile(r"TS|RA|SN|DZ|PL|IP|GR|GS|SG|UP")


def _num(v):
    v = v.strip()
    if not v or v == "M":
        return None
    try:
        return float(v)
    except ValueError:
        return None


def parse_csv(text, by_iem, into):
    """Append (epoch_minute, sknt, drct, gust, pk_gust, pk_drct, wet) per ICAO."""
    rdr = csv.reader(io.StringIO(text))
    header = None
    for row in rdr:
        if not row or row[0].startswith("#"):
            continue
        if header is None:
            if row[0] == "station":
                header = {name: i for i, name in enumerate(row)}
                cols = [header.get(c) for c in ("valid",) + DATA_COLS]
            continue
        if len(row) < len(header):
            continue
        st = by_iem.get(row[0])
        if st is None:
            continue
        v = row[cols[0]]
        try:
            t = datetime(int(v[0:4]), int(v[5:7]), int(v[8:10]), int(v[11:13]), int(v[14:16]), tzinfo=timezone.utc)
        except (ValueError, IndexError):
            continue
        g = lambda k: row[cols[k]] if cols[k] is not None else ""
        p01 = g(6).strip()
        wet = 1 if (p01 == "T" or (_num(p01) or 0) > 0 or WX_PRECIP.search(g(7) or "")) else 0
        into.setdefault(st, []).append(
            (int(t.timestamp()) // 60, _num(g(1)), _num(g(2)), _num(g(3)), _num(g(4)), _num(g(5)), wet))


def routine_minute(obs):
    c = Counter(o[0] % 60 for o in obs)
    return c.most_common(1)[0][0] if c else 0


def select_hour(window_hour, obs, rm):
    """(speed_kt|None, drct|None, gust_kt|None, gust_dir|None, wet) for one window.
    gust_kt is None when the window has no wind report at all."""
    target = window_hour * 60 + (rm - 60 if rm >= 45 else rm)
    wind_obs = [o for o in obs if o[1] is not None]
    wet = 1 if any(o[6] for o in obs) else 0
    g, gd = None, None
    if wind_obs:
        g = 0.0
        for o in obs:
            for val, d in ((o[3], o[2]), (o[4], o[5] if o[5] is not None else o[2])):
                if val is not None and val > g:
                    g, gd = val, d
    if not wind_obs:
        return None, None, None, None, wet
    routine = [o for o in wind_obs if o[0] % 60 == rm]
    pool = routine if routine else wind_obs
    best = min(pool, key=lambda o: (abs(o[0] - target), o[0]))
    return best[1], best[2], g, gd, wet


class Hourly:
    """Hourly arrays for one station from UTC hour h0 (window-hour index)."""

    def __init__(self, h0, n):
        self.h0 = h0
        self.spd = array("h", [MISS]) * n      # knots
        self.drct = array("h", [MISS]) * n     # degrees, MISS = none/variable
        self.gust = array("h", [MISS]) * n     # knots, 0 = wind without gust, MISS = no wind report
        self.gdir = array("h", [MISS]) * n
        self.wet = array("b", [0]) * n

    def put(self, wh, spd, drct, g, gd, wet):
        i = wh - self.h0
        if not (0 <= i < len(self.spd)):
            return
        if spd is not None:
            self.spd[i] = max(0, min(32000, int(round(spd))))
            if drct is not None and spd > 0 and drct > 0:
                self.drct[i] = int(round(drct)) % 360
        if g is not None:
            self.gust[i] = max(0, min(32000, int(round(g))))
            if gd is not None and gd > 0:
                self.gdir[i] = int(round(gd)) % 360
        self.wet[i] = 1 if wet else self.wet[i]


def hour_index(dt):
    return int(dt.timestamp()) // 3600


def build_hourly(icaos, years, fetcher):
    """Fetch UTC years for a group and return {icao: Hourly}."""
    h0 = hour_index(datetime(years[0], 1, 1, tzinfo=timezone.utc))
    h1 = hour_index(datetime(years[-1] + 1, 1, 1, tzinfo=timezone.utc)) + 1
    hourly = {s: Hourly(h0, h1 - h0) for s in icaos}
    carry = {s: {} for s in icaos}
    carry_rm = {s: 0 for s in icaos}
    by_iem = {iem_id(s): s for s in icaos}
    by_iem.update({s: s for s in icaos})
    by_iem.update({a: s for a, s in IEM_ALIAS.items() if s in icaos})
    for y in years:
        ty = time.monotonic()
        texts = fetcher(y, icaos)
        obs_by = {}
        for t in texts:
            parse_csv(t, by_iem, obs_by)
        nxt = hour_index(datetime(y + 1, 1, 1, tzinfo=timezone.utc))
        for st in icaos:
            obs = obs_by.get(st, [])
            obs.sort(key=lambda o: o[0])
            rm = routine_minute(obs) if obs else carry_rm[st]
            windows = carry[st]
            carry[st] = {}
            for o in obs:
                windows.setdefault((o[0] + 15) // 60, []).append(o)
            for wh in sorted(windows):
                if wh >= nxt:
                    carry[st][wh] = windows[wh]
                    continue
                hourly[st].put(wh, *select_hour(wh, windows[wh], rm))
            carry_rm[st] = rm
        log(f"  {y}: {sum(len(t) for t in texts) / 1e6:.1f} MB in {time.monotonic() - ty:.0f}s")
    for st in icaos:
        for wh in sorted(carry[st]):
            hourly[st].put(wh, *select_hour(wh, carry[st][wh], carry_rm[st]))
    return hourly


# ─────────────────────────────────────────────────────────────────────────────
# Quality control (public/hourly-qc.js rules 1, 4, 5, on mph)
# ─────────────────────────────────────────────────────────────────────────────
QC_LIM = 3


def qc_wind(H):
    n = len(H.spd)
    w = [H.spd[i] * KT_TO_MPH if H.spd[i] != MISS else None for i in range(n)]
    g = [H.gust[i] * KT_TO_MPH if H.gust[i] != MISS else None for i in range(n)]
    wet = H.wet
    bad_w, bad_g = set(), set()

    def wet_near(i, j):
        return any(wet[k] for k in range(max(0, i - 1), min(n, j + 2)))

    # 1. hard limits
    for i in range(n):
        if w[i] is not None and not (0 <= w[i] <= 100):
            bad_w.add(i)
        if g[i] is not None and not (0 <= g[i] <= 160):
            bad_g.add(i)
    ww = [None if i in bad_w else w[i] for i in range(n)]

    def nb(i, d):
        for k in range(1, QC_LIM + 1):
            j = i + d * k
            if j < 0 or j >= n:
                return None
            if ww[j] is not None:
                return ww[j]
        return None

    # 4. sustained spikes: 1-2 hour runs with valid neighbors on both sides
    for i in range(n):
        if ww[i] is None or ww[i] < 35:
            continue
        p = nb(i, -1)
        if p is None:
            continue
        for L in (1, 2):
            j = i + L - 1
            if j >= n or ww[j] is None:
                break
            q = nb(j, 1)
            if q is None:
                continue
            m = max(p, q)
            lo = min(ww[i:j + 1])
            hi = max(ww[i:j + 1])
            if lo >= 35 and lo - m > 30 and lo > 2.5 * max(m, 1):
                if wet_near(i, j) and hi <= 75:
                    continue
                bad_w.update(range(i, j + 1))
    # one-sided
    for i in range(n):
        if ww[i] is None:
            continue
        p, q = nb(i, -1), nb(i, 1)
        if (p is None) != (q is None):
            o = q if p is None else p
            x = ww[i]
            if x >= 35 and x - o > 45 and x > 3 * max(o, 1) and not (wet_near(i, i) and x <= 75):
                bad_w.add(i)
    for i in bad_w:
        ww[i] = None
    # 5. gusts against the sustained wind
    for i in range(n):
        if g[i] is None or i in bad_g or g[i] < 60:
            continue
        m = 0
        for k in range(max(0, i - 1), min(n, i + 2)):
            if ww[k] is not None:
                m = max(m, ww[k])
        if g[i] > 4 * max(m, 1):
            if wet_near(i, i) and g[i] <= 100:
                continue
            bad_g.add(i)
    # 6. extreme gusts need support (stricter than hourly-qc.js; this list is
    #    shown as records). A gust G >= 60 mph is kept only when another hour
    #    within 2 h gusted to >= 0.55 G (0.75 G when G >= 100), and G is no
    #    more than 3x the median nonzero gust of hours 2-6 h away (floor
    #    20 mph); an identical value next door doesn't count as support.
    #    Repeated until stable, so rejected spikes can't vouch for each
    #    other. Then gusts >= 80 mph within 6 h of a rejected gust of 100+
    #    go too: they are usually the same sensor fault. Isolated sensor
    #    spikes fail; hurricanes ramp up and pass. Isolated convective
    #    extremes can fail too: the list errs toward leaving out.
    g6 = [None if (i in bad_g or g[i] is None) else g[i] for i in range(n)]
    big = [i for i in range(n) if g6[i] is not None and g6[i] >= 60]
    rej6 = set()
    for _ in range(4):
        cur = [None if i in rej6 else g6[i] for i in range(n)]
        new6 = set()
        for i in big:
            G = cur[i]
            if G is None:
                continue
            # an identical value next door is usually the same report (a PK WND
            # remark or a special carried into the next window), not support
            near = [cur[j] for j in range(max(0, i - 2), min(n, i + 3)) if j != i and cur[j] is not None and cur[j] != G]
            win = sorted(cur[j] for j in list(range(i - 6, i - 1)) + list(range(i + 2, i + 7))
                         if 0 <= j < n and cur[j] is not None and cur[j] > 0)
            med = (win[(len(win) - 1) // 2] + win[len(win) // 2]) / 2 if win else 0
            f = 0.75 if G >= 100 else 0.55
            if not any(x >= f * G for x in near) or G > 3 * max(20, med):
                new6.add(i)
        if not new6:
            break
        rej6 |= new6
    faults = [i for i in range(n) if g[i] is not None and g[i] >= 100 and (i in bad_g or i in rej6)]
    for i in faults:
        for j in range(max(0, i - 6), min(n, i + 7)):
            if g6[j] is not None and g6[j] >= 80:
                rej6.add(j)
    bad_g |= rej6
    for i in bad_w:
        H.spd[i] = MISS
        H.drct[i] = MISS
    for i in bad_g:
        H.gust[i] = MISS
        H.gdir[i] = MISS
    return len(bad_w), len(bad_g)


# ─────────────────────────────────────────────────────────────────────────────
# Products
# ─────────────────────────────────────────────────────────────────────────────
def dir16(d):
    return int(math.floor(d / 22.5 + 0.5)) % 16


def band_of(kt):
    b = 0
    for lim in ROSE_BANDS_KT:
        if kt >= lim:
            b += 1
    return b


class Acc:
    """Accumulates one station's products from its quality-controlled hours."""

    def __init__(self, keep_years=None):
        self.keep = keep_years
        # per month, per hour: n, s, vn, vs, u, v, calm, gseen, gyes
        self.di = [[[0, 0.0, 0, 0.0, 0.0, 0.0, 0, 0, 0] for _ in range(24)] for _ in range(12)]
        self.dirc = [[[0] * 16 for _ in range(24)] for _ in range(12)]
        self.rose = [[[0] * 80 for _ in range(8)] for _ in range(12)]
        self.calm = [[0] * 8 for _ in range(12)]
        self.vrb = [[0] * 8 for _ in range(12)]
        self.dist = [[0] * (DIST_MAX_KT + 1) for _ in range(12)]
        self.cells = {}       # (ly, lm) -> [[sum_mph, n]] * 24
        self.gday = {}        # 'YYYY-MM-DD' -> (mph, local hour, dir)
        self.gust_y0 = None

    def add(self, H, tz):
        n = len(H.spd)
        lo, hi = NORMALS
        for i in range(n):
            s, gk = H.spd[i], H.gust[i]
            if s == MISS and gk == MISS:
                continue
            d = datetime.fromtimestamp((H.h0 + i) * 3600, tz)
            ly, lm, lh = d.year, d.month - 1, d.hour
            if self.keep is not None and ly not in self.keep:
                continue
            if s != MISS:
                mph = s * KT_TO_MPH
                c = self.cells.setdefault((ly, lm), [[0.0, 0] for _ in range(24)])[lh]
                c[0] += mph
                c[1] += 1
            if gk != MISS and gk > 0:
                gm = gk * KT_TO_MPH
                key = f"{ly:04d}-{lm + 1:02d}-{d.day:02d}"
                old = self.gday.get(key)
                if old is None or gm > old[0]:
                    gd = H.gdir[i]
                    self.gday[key] = (gm, lh, None if gd == MISS else gd)
                if self.gust_y0 is None or ly < self.gust_y0:
                    self.gust_y0 = ly
            if not (lo <= ly <= hi):
                continue
            a = self.di[lm][lh]
            if gk != MISS:
                a[7] += 1
                if gk > 0:
                    a[8] += 1
            if s == MISS:
                continue
            mph = s * KT_TO_MPH
            a[0] += 1
            a[1] += mph
            blk = lh // 3
            self.dist[lm][min(s, DIST_MAX_KT)] += 1
            if s == 0:
                a[6] += 1
                a[2] += 1          # calm: zero vector, still counts
                self.calm[lm][blk] += 1
                continue
            dr = H.drct[i]
            if dr == MISS:
                self.vrb[lm][blk] += 1
                continue
            rad = math.radians(dr)
            a[2] += 1
            a[3] += mph
            a[4] += -mph * math.sin(rad)   # vector the air moves toward
            a[5] += -mph * math.cos(rad)
            k = dir16(dr)
            self.dirc[lm][lh][k] += 1
            self.rose[lm][blk][k * 5 + band_of(s)] += 1


def diurnal_product(A):
    keys = ("spd", "dir", "stdy", "calm", "gust", "n", "mdir", "mshare")
    out = {k: [[None] * 24 for _ in range(12)] for k in keys}
    for m in range(12):
        for h in range(24):
            n, s, vn, vs, u, v, calm, gseen, gyes = A.di[m][h]
            out["n"][m][h] = n
            if n >= DIURNAL_MIN_N:
                out["spd"][m][h] = round(s / n, 2)
                out["calm"][m][h] = round(100.0 * calm / n, 1)
            if vn >= DIURNAL_MIN_N and vs > 0:
                # Means over the same hours (calms count as zero in both), so
                # steadiness = |mean vector| / mean speed runs 0..1.
                um, vm = u / vn, v / vn
                out["stdy"][m][h] = round(math.hypot(um, vm) / (vs / vn), 3)
                out["dir"][m][h] = round((math.degrees(math.atan2(-um, -vm)) + 360) % 360) % 360
            dc = A.dirc[m][h]
            tot = sum(dc)
            if tot >= DIURNAL_MIN_N:
                k = max(range(16), key=lambda j: (dc[j], -j))
                out["mdir"][m][h] = k
                out["mshare"][m][h] = round(100.0 * dc[k] / tot, 1)
            if gseen >= DIURNAL_MIN_N:
                out["gust"][m][h] = round(100.0 * gyes / gseen, 1)
    return out


def month_mean(cells):
    total = sum(c[1] for c in cells)
    if total < MONTH_MIN_HOURS:
        return None, total
    means = [c[0] / c[1] for c in cells if c[1] >= MONTH_BIN_MIN_N]
    if len(means) < MONTH_MIN_BINS:
        return None, total
    return sum(means) / len(means), total


def last_complete_month(tz):
    now = datetime.now(tz)
    y, m = now.year, now.month - 1
    if m == 0:
        y, m = y - 1, 12
    return y, m - 1                   # 0-indexed month


def r2(x):
    return None if x is None else round(x, 2)


def year_rows(cells, y0, y_last, m_last):
    spd, n, grid = [], [], []
    for y in range(y0, y_last + 1):
        rs, rn, g = [], [], []
        for m in range(12):
            cm = cells.get((y, m)) if (y, m) <= (y_last, m_last) else None
            if not cm:
                rs.append(None)
                rn.append(0)
                g += [None] * 24
                continue
            mean, tot = month_mean(cm)
            rs.append(r2(mean))
            rn.append(tot)
            g += [round(c[0] / c[1], 1) if c[1] >= YEAR_CELL_MIN_N else None for c in cm]
        spd.append(rs)
        n.append(rn)
        grid.append(g)
    return spd, n, grid


def top_gusts(gday, keep=GUSTS_KEEP):
    """Highest daily peaks, one per storm: a day is dropped when a higher one
    sits within a day of it."""
    days = sorted(gday.items(), key=lambda kv: (-round(kv[1][0], 1), kv[0]))
    chosen = []
    for d, (g, h, gd) in days:
        dd = date.fromisoformat(d)
        if any(abs((dd - date.fromisoformat(c["d"])).days) <= 1 for c in chosen):
            continue
        chosen.append({"d": d, "h": h, "mph": round(g, 1), "dir": gd})
        if len(chosen) >= keep:
            break
    return chosen


def rose_product(A):
    return {"bands_kt": [1] + list(ROSE_BANDS_KT), "counts": A.rose, "calm": A.calm, "vrb": A.vrb}


# ─────────────────────────────────────────────────────────────────────────────
# ASOS commissioning dates (NCEI HOMR)
# ─────────────────────────────────────────────────────────────────────────────
def fetch_homr():
    """CALL -> {asos: 'YYYY-MM-DD', anem_ft: int}. Empty dict on failure."""
    try:
        text = _get_with_retries(HOMR_URL, "HOMR")
    except (TransientError, FatalFetchError) as e:
        warn(f"HOMR station table unavailable ({e}); ASOS dates left blank")
        return {}
    lines = text.splitlines()
    dash_i = next((i for i, l in enumerate(lines) if l.startswith("--------")), None)
    if dash_i is None or dash_i == 0:
        warn("HOMR table format not recognized; ASOS dates left blank")
        return {}
    spans, i, rule = [], 0, lines[dash_i]
    while i < len(rule):
        if rule[i] == "-":
            j = i
            while j < len(rule) and rule[j] == "-":
                j += 1
            spans.append((i, j))
            i = j
        else:
            i += 1
    names = [lines[dash_i - 1][a:b].strip() for a, b in spans]
    col = {n: spans[k] for k, n in enumerate(names)}
    if not {"CALL", "BEGDT"} <= set(col):
        warn("HOMR table missing CALL/BEGDT; ASOS dates left blank")
        return {}
    out = {}
    for line in lines[dash_i + 1:]:
        call = line[col["CALL"][0]:col["CALL"][1]].strip()
        beg = line[col["BEGDT"][0]:col["BEGDT"][1]].strip()
        if not call or call in out or len(beg) != 8 or not beg.isdigit():
            continue
        rec = {"asos": f"{beg[0:4]}-{beg[4:6]}-{beg[6:8]}", "anem_ft": None}
        if "ELEV_A" in col:
            a = line[col["ELEV_A"][0]:col["ELEV_A"][1]].strip()
            if a.lstrip("-").isdigit() and int(a) > 0:
                rec["anem_ft"] = int(a)
        out[call] = rec
    log(f"HOMR: {len(out)} ASOS sites")
    return out


def homr_for(homr, icao):
    rec = (homr.get(icao[1:]) or homr.get(icao)) if len(icao) == 4 else homr.get(icao)
    if not rec:
        return {}
    rec = dict(rec)
    # BEGDT before ASOS existed is the station's own begin date, not commissioning
    if rec.get("asos") and rec["asos"] < "1990-01-01":
        rec["asos"] = None
    return rec


# ─────────────────────────────────────────────────────────────────────────────
# I/O
# ─────────────────────────────────────────────────────────────────────────────
def write_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(obj, f, separators=(",", ":"))
    os.replace(tmp, path)


def load_json(path):
    try:
        with open(path) as f:
            d = json.load(f)
        return d if d.get("v") == FORMAT_VERSION else None
    except (OSError, ValueError):
        return None


def validate_station(diurnal, spd_rows):
    cells = sum(1 for m in range(12) for h in range(24) if diurnal["spd"][m][h] is not None)
    if cells < 144:
        return f"only {cells}/288 diurnal cells have data"
    vals = [v for row in spd_rows for v in row if v is not None]
    if len(vals) < 120:
        return f"only {len(vals)} year-months have data"
    bad = [v for v in vals if not (0 <= v <= 60)]
    if bad:
        return f"{len(bad)} monthly means outside 0-60 mph"
    return None


def first_year_with(spd_rows, y0):
    for i, row in enumerate(spd_rows):
        if any(v is not None for v in row):
            return y0 + i
    return y0


def write_station(out_dir, st, info, A, homr_rec, built, mode, old=None, old_years=None, first_year=FIRST_YEAR):
    tz = ZoneInfo(info["tz"])
    y_last, m_last = last_complete_month(tz)
    if mode == "full":
        diurnal = diurnal_product(A)
        spd, n, grid = year_rows(A.cells, first_year, y_last, m_last)
        y_first = first_year_with(spd, first_year)
        cut = y_first - first_year
        spd, n, grid = spd[cut:], n[cut:], grid[cut:]
        rose, dist = rose_product(A), A.dist
        gusts = top_gusts(A.gday)
        gust_y0 = A.gust_y0
    else:
        diurnal, rose, dist = old["diurnal"], old["rose"], old["dist"]
        y_first = old["monthly"]["y0"]
        spd, n, grid = year_rows(A.cells, y_first, y_last, m_last)
        for i, y in enumerate(range(y_first, y_last + 1)):
            if y in A.keep:
                continue
            oi = y - old["monthly"]["y0"]
            if 0 <= oi < len(old["monthly"]["spd"]):
                spd[i], n[i] = old["monthly"]["spd"][oi], old["monthly"]["n"][oi]
            if old_years and 0 <= y - old_years["y0"] < len(old_years["spd"]):
                grid[i] = old_years["spd"][y - old_years["y0"]]
        merged = {g["d"]: (g["mph"], g["h"], g["dir"]) for g in old.get("gusts", [])
                  if int(g["d"][:4]) not in A.keep}
        merged.update(A.gday)
        gusts = top_gusts(merged)
        gust_y0 = old.get("gust_y0") or A.gust_y0
    problem = validate_station(diurnal, spd)
    if problem:
        return problem
    if not homr_rec and old:
        homr_rec = {"asos": old.get("asos"), "anem_ft": old.get("anem_ft")}
    through = f"{y_last}-{m_last + 1:02d}"
    obj = {
        "v": FORMAT_VERSION, "qc": QC_VERSION, "id": st, "name": info["name"], "st": info["st"],
        "lat": info["lat"], "lon": info["lon"], "tz": info["tz"], "built": built,
        "normals": list(NORMALS), "asos": homr_rec.get("asos"), "anem_ft": homr_rec.get("anem_ft"),
        "through": through, "gust_y0": gust_y0,
        "diurnal": diurnal, "rose": rose, "dist": dist,
        "monthly": {"y0": y_first, "spd": spd, "n": n},
        "gusts": gusts,
    }
    write_json(os.path.join(out_dir, f"{st}.json"), obj)
    write_json(os.path.join(out_dir, "years", f"{st}.json"),
               {"v": FORMAT_VERSION, "id": st, "y0": y_first, "through": through, "spd": grid})
    return None


def rebuild_index(out_dir, built):
    stations = {}
    for fn in sorted(os.listdir(out_dir)):
        if not fn.endswith(".json") or fn in ("index.json", "skip.json"):
            continue
        d = load_json(os.path.join(out_dir, fn))
        if not d:
            continue
        stations[d["id"]] = {"name": d["name"], "st": d["st"], "through": d["through"],
                             "asos": d["asos"], "y0": d["monthly"]["y0"]}
    write_json(os.path.join(out_dir, "index.json"),
               {"v": FORMAT_VERSION, "built": built, "normals": list(NORMALS), "stations": stations})
    return len(stations)


def dump(ids, roster, days):
    """Diagnostics: hourly sustained/gust (mph) around each date, with QC verdicts."""
    years = sorted({y for d in days for y in (d.year - 1, d.year, d.year + 1) if y <= datetime.now(timezone.utc).year})
    for k in range(0, len(ids), STATIONS_PER_REQUEST):
        group = ids[k:k + STATIONS_PER_REQUEST]
        hourly = build_hourly(group, years, fetch_year)
        for st in group:
            H = hourly[st]
            before = (array("h", H.spd), array("h", H.gust))
            qc_wind(H)
            tz = ZoneInfo(roster[st]["tz"])
            for d in days:
                t0 = int(datetime(d.year, d.month, d.day, tzinfo=tz).timestamp()) // 3600 - 12 - H.h0
                cells = []
                for i in range(max(0, t0), min(len(H.spd), t0 + 48)):
                    lt = datetime.fromtimestamp((H.h0 + i) * 3600, tz)
                    w0, g0 = before[0][i], before[1][i]
                    fmt = lambda v: "M" if v == MISS else str(round(v * KT_TO_MPH))
                    mark = ("w" if H.spd[i] != w0 else "") + ("g" if H.gust[i] != g0 else "")
                    cells.append(f"{lt:%d/%H}:{fmt(w0)}/{fmt(g0)}{'*' if H.wet[i] else ''}{'[' + mark + ']' if mark else ''}")
                log(f"DUMP {st} {d}: " + " ".join(cells))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=("auto", "full", "incremental"), default="auto")
    ap.add_argument("--stations", default="", help="comma-separated ICAO ids (default: whole roster)")
    ap.add_argument("--out", default="public/wind-climo")
    ap.add_argument("--first-year", type=int, default=FIRST_YEAR)
    ap.add_argument("--max-minutes", type=float, default=0, help="time budget for a full build (0 = none)")
    ap.add_argument("--roster", default=ROSTER)
    ap.add_argument("--dump", default="", help="comma-separated local dates: print the stations' hourly wind/gust "
                    "around them before and after QC, write nothing")
    args = ap.parse_args()

    roster = read_roster(args.roster)
    ids = [s.strip().upper() for s in args.stations.split(",") if s.strip()] or sorted(roster)
    unknown = [s for s in ids if s not in roster]
    if unknown:
        sys.exit(f"Unknown station(s): {', '.join(unknown)}")
    if args.dump:
        dump(ids, roster, [date.fromisoformat(d.strip()) for d in args.dump.split(",") if d.strip()])
        return
    os.makedirs(os.path.join(args.out, "years"), exist_ok=True)

    now = datetime.now(timezone.utc)
    cur = now.year
    existing = {s: load_json(os.path.join(args.out, f"{s}.json")) for s in ids}
    stale = lambda d: (not d) or int(d["through"][:4]) < cur - 1 or d.get("qc", 1) < QC_VERSION
    if args.mode == "full":
        full_ids, inc_ids = ids, []
    elif args.mode == "incremental":
        missing = [s for s in ids if not existing[s]]
        if missing:
            sys.exit(f"Incremental mode needs existing files; missing: {', '.join(missing[:20])}")
        full_ids, inc_ids = [], ids
    else:
        full_ids = [s for s in ids if stale(existing[s])]
        inc_ids = [s for s in ids if not stale(existing[s])]
    # stations that failed validation in a full build are retried after a year
    skip_path = os.path.join(args.out, "skip.json")
    try:
        skip = json.load(open(skip_path))
    except (OSError, ValueError):
        skip = {}
    if args.mode == "auto":
        recent = lambda s: s in skip and (now.date() - date.fromisoformat(skip[s])).days < 365
        skipped = [s for s in full_ids if recent(s)]
        full_ids = [s for s in full_ids if not recent(s)]
        if skipped:
            log(f"Skipping {len(skipped)} station(s) that failed validation within the year: {', '.join(skipped)}")
    log(f"{len(full_ids)} station(s) full, {len(inc_ids)} incremental")

    homr = fetch_homr()
    built = date.today().isoformat()
    t0 = time.monotonic()
    failures, written, unfinished = [], 0, []

    def reject(st, why):
        failures.append(st)
        warn(f"{st}: {why}; skipped")
        skip[st] = built

    def run_group(group, years, mode):
        nonlocal written
        group = list(group)
        log(f"Group {group[0]}..{group[-1]} ({len(group)}), UTC years {years[0]}-{years[-1]}, {mode}")
        while True:
            try:
                hourly = build_hourly(group, years, fetch_year)
                break
            except InvalidStation as e:
                bad = [s for s in group if iem_id(s) == e.iem]
                if not bad:
                    sys.exit(f"ERROR: IEM rejected {e.iem}, which is not in the group")
                for st in bad:
                    reject(st, f"IEM does not recognize {e.iem}")
                    group.remove(st)
                if not group:
                    return
                log(f"  retrying group without {', '.join(bad)}")
            except (TransientError, FatalFetchError) as e:
                sys.exit(f"ERROR: fetch failed for {group[0]}..{group[-1]}: {e}. Group not written.")
        for st in group:
            H = hourly[st]
            bw, bg = qc_wind(H)
            if bw or bg:
                log(f"    {st}: QC removed {bw} wind / {bg} gust hours")
            A = Acc(None if mode == "full" else set(years))
            A.add(H, ZoneInfo(roster[st]["tz"]))
            old = existing.get(st) if mode != "full" else None
            old_years = load_json(os.path.join(args.out, "years", f"{st}.json")) if old else None
            problem = write_station(args.out, st, roster[st], A, homr_for(homr, st), built, mode,
                                    old, old_years, args.first_year)
            if problem:
                failures.append(st)
                warn(f"{st}: {problem}; file not written")
                if mode == "full":
                    skip[st] = built
            else:
                written += 1
                skip.pop(st, None)
        del hourly

    for lst in (full_ids, inc_ids):
        for st in [s for s in lst if not re.fullmatch(r"[A-Z0-9]{3,4}", iem_id(s))]:
            reject(st, f"{iem_id(st)} is not a valid IEM station id")
            lst.remove(st)
    groups = lambda lst: [lst[i:i + STATIONS_PER_REQUEST] for i in range(0, len(lst), STATIONS_PER_REQUEST)]
    for g in groups(inc_ids):
        run_group(g, [cur - 1, cur], "incremental")
    for k, g in enumerate(groups(full_ids)):
        if args.max_minutes and (time.monotonic() - t0) / 60 > args.max_minutes:
            unfinished = [s for gg in groups(full_ids)[k:] for s in gg]
            break
        run_group(g, list(range(args.first_year, cur + 1)), "full")

    write_json(skip_path, dict(sorted(skip.items())))
    n_index = rebuild_index(args.out, built)
    log(f"Wrote {written} station(s) in {(time.monotonic() - t0) / 60:.1f} min; index has {n_index}")
    if failures:
        warn(f"{len(failures)} station(s) failed validation: {', '.join(failures)}")
    if written == 0 and (full_ids or inc_ids) and not unfinished:
        sys.exit("ERROR: no station passed validation")
    if unfinished:
        log(f"Time budget used; {len(unfinished)} station(s) left for the next run")
        sys.exit(3)
    log("Done.")


if __name__ == "__main__":
    main()

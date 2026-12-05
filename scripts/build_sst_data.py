#!/usr/bin/env python3
"""
Build the Pacific SST anomaly frames for pacific-sst-anomaly-map.html.

Source: NOAA OISST v2.1 (0.25 deg). Anomalies are computed here against the
1991-2020 climatology -- the `anom` variable inside the NCEI daily files is on
a 1971-2000 base and is deliberately NOT used.

Output (written to --data-dir, published on the `sst-data` branch and copied
into public/sst/ by deploy.yml):

  index.json                    grid, frame lists, tropical means, version
  daily/YYYY-MM-DD.bin.gz       one frame per day, rolling window
  monthly/YYYY-MM.bin.gz        one frame per month, Sep 1981 onward
  hov/monthly.bin.gz            Hovmöller rows, 5S-5N mean at 0.5 deg, one per
  hov/daily.bin.gz              monthly / daily index entry, in index order

Each index entry also carries its Niño box means (n4, n34, n3, n12) and
index.json `roni_scale`, the CPC RONI-method rescale for relative Niño 3.4.

Frame encoding: gzip of NLAT*NLON little-endian int16, row 0 = northernmost
row, value = round(anomaly / SCALE); -32768 = land / missing.

Legacy frames (before Oct 2026) were single signed bytes clipped at +/-127
(+/-6.35 degC). Every run converts any legacy frame it finds to int16 without
changing its values; frames that had hit the old cap are queued in
index.json `refetch` and rebuilt from source -- daily frames on the next run,
PSL monthly frames on the next --bootstrap run.

Modes
  (default)     daily refresh: pull new days, upgrade preliminary days to
                final, derive completed months from finals, prune the window
  --bootstrap   also build the monthly archive from PSL's monthly file and
                fill every missing day in the window

Failure policy (same as the ENSO pipeline): a source or frame that fails
validation is never written; the reason is appended to <work>/FAILURES and
the workflow fails the run after publishing whatever did validate.
"""
import argparse
import calendar
import datetime as dt
import gzip
import hashlib
import json
import math
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np

# ── Grid ──────────────────────────────────────────────────────────────────────
# OISST cell centres sit on .125/.375/.625/.875, so domain edges fall between
# cells and a centre is either inside the domain or not.
LAT_S, LAT_N = -30.0, 30.0
LON_W, LON_E = 110.0, 285.0          # 110E .. 75W, 0-360 notation
DEG = 0.25
NLAT = int((LAT_N - LAT_S) / DEG)    # 240
NLON = int((LON_E - LON_W) / DEG)    # 700
TROP = 20.0                          # tropical mean band, 20S-20N
SCALE = 0.05                         # degC per count
MISSING = -32768
Q_MAX = 32767
FRAME_DTYPE = '<i2'
LEGACY_MISSING, LEGACY_CAP = -128, 127   # int8 frames written before Oct 2026
CORRUPT_ABS = 15.0                   # any anomaly this large = broken file

WINDOW_DAYS = 365                    # rolling daily window
REFRESH_DAYS = 16                    # re-check this many recent days each run
MAX_NEW_PER_RUN = 60                 # gap-fill cap outside --bootstrap
PRELIM_WARN_DAYS = 45                # a preliminary day older than this is worth a notice

# Niño boxes (lat0, lat1, lon0, lon1), 0-360 lon -- must match NINO in the tool
NINO_BOXES = {
    'n4':  (-5.0, 5.0, 160.0, 210.0),
    'n34': (-5.0, 5.0, 190.0, 240.0),
    'n3':  (-5.0, 5.0, 210.0, 270.0),
    'n12': (-10.0, 0.0, 270.0, 280.0),
}
RONI_BASE = ('1991-01', '2020-12')   # months used to fit the relative-index rescale
HOV_LAT = 5.0                        # Hovmöller band: 5S-5N
HOV_DEG = 0.5                        # Hovmöller longitude step (2 OISST columns)
HOV_SCALE = 0.01                     # degC per count in the Hovmöller files

# ── Sources ───────────────────────────────────────────────────────────────────
# SST_SOURCE_ROOT overrides every host (used by the test fixtures).
_ROOT = os.environ.get('SST_SOURCE_ROOT')
NCEI = _ROOT or 'https://www.ncei.noaa.gov/data/sea-surface-temperature-optimum-interpolation/v2.1/access/avhrr'
# PSL files are tried on each host in order. downloads.psl.noaa.gov returned
# 502s to GitHub runners (and bot-blocks automated clients); the THREDDS file
# server on psl.noaa.gov serves the same files.
PSL_MIRRORS = ([m for m in os.environ['SST_PSL_MIRRORS'].split(',') if m] if os.environ.get('SST_PSL_MIRRORS')
               else [_ROOT] if _ROOT
               else ['https://psl.noaa.gov/thredds/fileServer/Datasets/noaa.oisst.v2.highres',
                     'https://downloads.psl.noaa.gov/Datasets/noaa.oisst.v2.highres'])
DAILY_FINAL = NCEI + '/{ym}/oisst-avhrr-v02r01.{ymd}.nc'
DAILY_PRELIM = NCEI + '/{ym}/oisst-avhrr-v02r01.{ymd}_preliminary.nc'
DAILY_CLIM = 'sst.day.mean.ltm.1991-2020.nc'      # ~1.4 GB, cached between runs
MONTHLY_MEAN = 'sst.mon.mean.nc'                   # ~2.2 GB, bootstrap only
MONTHLY_CLIM = 'sst.mon.ltm.1991-2020.nc'          # ~46 MB
RETRY_SLEEP = float(os.environ.get('SST_RETRY_SLEEP', '5'))
USER_AGENT = 'contextclimate-sst-pipeline/1.0 (+https://contextclimate.io)'

FAILURES = []


def fail(msg):
    FAILURES.append(msg)
    print('✗ ' + msg, flush=True)


def notice(msg):
    """Informational: shows as a run annotation but does not fail the run."""
    print(f'::notice title=SST pipeline::{msg}', flush=True)


# ── Download ──────────────────────────────────────────────────────────────────
def download(url, dest, max_time=180, max_stalls=5, max_attempts=300):
    """Return True on success, False on HTTP 404, raise after repeated failure.

    Forces HTTP/1.1 (PSL's THREDDS server reset HTTP/2 streams mid-transfer)
    and resumes a partial file with a byte-range request on each retry, so a
    connection that drops part-way through a multi-GB file still makes progress.
    """
    if url.startswith('/') or url.startswith('file://'):
        src = url[7:] if url.startswith('file://') else url
        if not os.path.exists(src):
            return False
        with open(src, 'rb') as fi, open(dest, 'wb') as fo:
            fo.write(fi.read())
        return True
    tmp = dest + '.part'
    if os.path.exists(tmp):
        os.remove(tmp)
    last = ''
    stalls = 0
    for attempt in range(1, max_attempts + 1):
        have = os.path.getsize(tmp) if os.path.exists(tmp) else 0
        cmd = ['curl', '-sS', '-L', '--http1.1', '-A', USER_AGENT, '-o', tmp, '-w', '%{http_code}',
               '--connect-timeout', '30', '--max-time', str(max_time)]
        if have:
            cmd += ['-C', '-']
        r = subprocess.run(cmd + [url], capture_output=True, text=True)
        code = r.stdout.strip()
        if code == '404':
            if os.path.exists(tmp):
                os.remove(tmp)
            return False
        if r.returncode == 0 and code in ('200', '206'):
            os.replace(tmp, dest)
            return True
        if have and code == '416':                 # range starts at EOF: already complete
            os.replace(tmp, dest)
            return True
        err = (r.stderr.strip().splitlines() or [''])[-1]
        last = f'({code or r.returncode}) {err}'.strip()
        if code not in ('200', '206') or r.returncode == 33:
            # error page or a server that ignored the range: never append to it
            if os.path.exists(tmp):
                os.remove(tmp)
        got = os.path.getsize(tmp) if os.path.exists(tmp) else 0
        # a cut connection that still moved bytes forward is progress, not a stall
        stalls = 0 if got > have else stalls + 1
        print(f'  retry {attempt} {os.path.basename(url)}: {last} '
              f'[{got / 1e6:.1f} MB kept, stalls {stalls}/{max_stalls}]', flush=True)
        if stalls >= max_stalls:
            break
        time.sleep(RETRY_SLEEP if got > have else min(60, RETRY_SLEEP * 2 ** stalls))
    if os.path.exists(tmp):
        os.remove(tmp)
    raise RuntimeError(f'download failed {last}: {url}')


def download_psl(fname, dest, max_time):
    """Fetch a PSL file from the first mirror that serves a valid netCDF."""
    errors = []
    for base in PSL_MIRRORS:
        url = base.rstrip('/') + '/' + fname
        try:
            if not download(url, dest, max_time=max_time):
                errors.append(f'404 {url}')
                continue
        except Exception as e:  # noqa: BLE001
            errors.append(str(e))
            continue
        if is_netcdf(dest):
            print(f'✓ {fname} from {base}', flush=True)
            return
        errors.append(f'not netCDF: {url}')
        os.remove(dest)
    raise RuntimeError(' | '.join(errors))


def is_netcdf(path):
    with open(path, 'rb') as f:
        head = f.read(8)
    return head[:3] == b'CDF' or head[:8] == b'\x89HDF\r\n\x1a\n'


# ── NetCDF helpers ────────────────────────────────────────────────────────────
def _coord(ds, *names):
    for n in names:
        if n in ds.variables:
            return np.asarray(ds.variables[n][:], dtype=np.float64)
    raise KeyError(f'none of {names} in file')


class GridMap:
    """Row/column indices mapping a global 0.25 grid onto the band we need."""

    def __init__(self, lat, lon):
        lon = np.where(lon < 0, lon + 360.0, lon)
        self.band_rows = np.where((lat > LAT_S) & (lat < LAT_N))[0]
        band_lat = lat[self.band_rows]
        # north-first ordering inside the band
        order = np.argsort(-band_lat)
        self.band_rows = self.band_rows[order]
        self.band_lat = band_lat[order]
        self.lon_order = np.argsort(lon)
        self.lon_sorted = lon[self.lon_order]
        self.dom_cols = np.where((self.lon_sorted > LON_W) & (self.lon_sorted < LON_E))[0]
        self.trop_rows = np.where(np.abs(self.band_lat) < TROP)[0]
        if len(self.band_rows) != NLAT or len(self.dom_cols) != NLON:
            raise ValueError(f'unexpected grid: {len(self.band_rows)} rows, {len(self.dom_cols)} cols')
        expect = LAT_N - DEG / 2
        if abs(self.band_lat[0] - expect) > 1e-3 or abs(self.lon_sorted[self.dom_cols[0]] - (LON_W + DEG / 2)) > 1e-3:
            raise ValueError('grid centres are not on the expected 0.125 offsets')
        w = np.cos(np.radians(self.band_lat[self.trop_rows]))
        self.trop_w = w[:, None]

    def band(self, arr2d):
        """(lat, lon) global slice -> (NLAT band rows, all lons sorted 0-360)."""
        a = np.asarray(arr2d, dtype=np.float64)
        return a[self.band_rows][:, self.lon_order]

    def domain(self, band):
        return band[:, self.dom_cols]

    def tropical_mean(self, band):
        t = band[self.trop_rows]
        ok = np.isfinite(t)
        w = np.broadcast_to(self.trop_w, t.shape)
        sw = w[ok].sum()
        return float((t[ok] * w[ok]).sum() / sw) if sw > 0 else float('nan')


def read_2d(var, index):
    """var[index] as float64 with fill/mask -> NaN; drops singleton dims."""
    v = var[index]
    a = np.ma.filled(np.ma.asarray(v).astype(np.float64), np.nan)
    a = np.squeeze(a)
    a[(a < -5) | (a > 45)] = np.nan
    return a


def open_nc(path):
    import netCDF4
    ds = netCDF4.Dataset(path)
    ds.set_auto_maskandscale(True)
    return ds


def month_day_index(ds):
    """Map (month, day) -> time index for a daily long-term-mean file."""
    import netCDF4
    t = ds.variables['time']
    dates = netCDF4.num2date(t[:], t.units, getattr(t, 'calendar', 'standard'),
                             only_use_cftime_datetimes=True)
    return {(d.month, d.day): i for i, d in enumerate(dates)}


def year_month_index(ds):
    import netCDF4
    t = ds.variables['time']
    dates = netCDF4.num2date(t[:], t.units, getattr(t, 'calendar', 'standard'),
                             only_use_cftime_datetimes=True)
    return [(d.year, d.month) for d in dates]


# ── Encoding ──────────────────────────────────────────────────────────────────
def encode(dom):
    q = np.full(dom.shape, MISSING, dtype=np.int16)
    ok = np.isfinite(dom)
    q[ok] = np.clip(np.rint(dom[ok] / SCALE), -Q_MAX, Q_MAX).astype(np.int16)
    return q


def decode(q):
    a = q.astype(np.float64) * SCALE
    a[q == MISSING] = np.nan
    return a


def write_frame(path, q):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    raw = q.astype(FRAME_DTYPE).tobytes()
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f:
        with gzip.GzipFile(fileobj=f, mode='wb', mtime=0, compresslevel=9) as gz:
            gz.write(raw)
    os.replace(tmp, path)


def read_frame_any(path):
    """(int16 frame, legacy, hit_legacy_cap). Legacy int8 frames are widened
    value-for-value; hit_legacy_cap marks one that had cells clipped at +/-127."""
    with gzip.open(path, 'rb') as f:
        raw = f.read()
    n = NLAT * NLON
    if len(raw) == 2 * n:
        return np.frombuffer(raw, dtype=FRAME_DTYPE).reshape(NLAT, NLON).astype(np.int16), False, False
    if len(raw) == n:
        q8 = np.frombuffer(raw, dtype=np.int8).reshape(NLAT, NLON)
        q = q8.astype(np.int16)
        q[q8 == LEGACY_MISSING] = MISSING
        return q, True, bool((np.abs(q8.astype(np.int16)) == LEGACY_CAP).any())
    raise ValueError(f'{path}: {len(raw)} bytes')


def read_frame(path):
    return read_frame_any(path)[0]


# ── Validation ────────────────────────────────────────────────────────────────
class Validator:
    """Rejects frames whose land mask or values don't look like OISST."""

    def __init__(self, ref_mask=None):
        self.ref_mask = ref_mask     # bool array, True = ocean

    def check(self, label, sst_dom, anom_dom):
        ocean = np.isfinite(anom_dom)
        frac = ocean.mean()
        if not 0.70 < frac < 0.95:
            return f'{label}: ocean fraction {frac:.3f} outside 0.70-0.95'
        if self.ref_mask is not None:
            diff = (ocean != self.ref_mask).mean()
            if diff > 0.01:
                return f'{label}: land mask differs from reference in {diff:.2%} of cells'
        s = sst_dom[np.isfinite(sst_dom)]
        if s.size and (s.min() < -2.5 or s.max() > 36.0):
            return f'{label}: SST range {s.min():.1f}..{s.max():.1f} implausible'
        a = anom_dom[ocean]
        m = float(np.mean(a))
        if abs(m) > 3.0:
            return f'{label}: domain-mean anomaly {m:+.2f} implausible'
        peak = float(np.max(np.abs(a)))
        if peak > CORRUPT_ABS:
            return f'{label}: anomaly of {peak:.1f} degC exceeds the {CORRUPT_ABS:.0f} degC corruption limit'
        if self.ref_mask is None:
            self.ref_mask = ocean
        return None


# ── Climatology ───────────────────────────────────────────────────────────────
class DailyClim:
    def __init__(self, path):
        if not is_netcdf(path):
            raise ValueError('daily climatology is not a netCDF file')
        self.ds = open_nc(path)
        self.idx = month_day_index(self.ds)
        self.grid = GridMap(_coord(self.ds, 'lat', 'latitude'), _coord(self.ds, 'lon', 'longitude'))
        self.var = self.ds.variables['sst']
        self.cache = {}
        missing = [md for md in ((m, d) for m in range(1, 13)
                                 for d in range(1, calendar.monthrange(2001, m)[1] + 1))
                   if md not in self.idx]
        if missing:
            raise ValueError(f'daily climatology lacks {len(missing)} calendar days, e.g. {missing[:3]}')

    def band(self, month, day):
        key = (month, day)
        if key in self.cache:
            return self.cache[key]
        if key == (2, 29) and key not in self.idx:
            b = 0.5 * (self.band(2, 28) + self.band(3, 1))
        else:
            b = self.grid.band(read_2d(self.var, self.idx[key]))
        self.cache[key] = b
        return b


# ── Index ─────────────────────────────────────────────────────────────────────
def load_index(data_dir):
    p = os.path.join(data_dir, 'index.json')
    if os.path.exists(p):
        with open(p) as f:
            return json.load(f)
    return {'daily': [], 'monthly': []}


def refetch_set(idx, kind):
    return set(idx.setdefault('refetch', {}).setdefault(kind, []))


def refetch_done(idx, kind, key):
    """Drop a rebuilt frame from the queue; bump rev so the published version
    changes even though the frame list itself did not."""
    q = idx.setdefault('refetch', {}).setdefault(kind, [])
    if key in q:
        q.remove(key)
        idx['rev'] = idx.get('rev', 0) + 1


def save_index(data_dir, idx):
    idx['daily'] = sorted(idx['daily'], key=lambda e: e['d'])
    idx['monthly'] = sorted(idx['monthly'], key=lambda e: e['m'])
    idx['grid'] = {
        'nlat': NLAT, 'nlon': NLON, 'deg': DEG,
        'lat_first': LAT_N - DEG / 2, 'lon_first': LON_W + DEG / 2,
        'row_order': 'north_first', 'scale': SCALE, 'missing': MISSING, 'dtype': 'int16le',
    }
    rf = idx.setdefault('refetch', {})
    rf['daily'] = sorted(set(rf.get('daily', [])))
    rf['monthly'] = sorted(set(rf.get('monthly', [])))
    idx['base'] = '1991-2020'
    idx['tropical_band'] = [-TROP, TROP]
    idx['source'] = 'NOAA OISST v2.1'
    h = hashlib.sha1(json.dumps([idx['daily'], idx['monthly'], idx['grid'], idx.get('rev', 0)],
                                sort_keys=True).encode()).hexdigest()
    changed = idx.get('version') != h[:12]
    idx['version'] = h[:12]
    if changed:
        idx['generated_at'] = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    p = os.path.join(data_dir, 'index.json')
    with open(p + '.tmp', 'w') as f:
        json.dump(idx, f, separators=(',', ':'))
    os.replace(p + '.tmp', p)
    return changed


# ── Legacy migration ──────────────────────────────────────────────────────────
def migrate_legacy(data_dir, idx):
    """Widen int8 frames to int16 in place; queue those that hit the old cap."""
    converted = 0
    for kind, key in (('daily', 'd'), ('monthly', 'm')):
        q_rf = idx.setdefault('refetch', {}).setdefault(kind, [])
        for e in idx[kind]:
            p = os.path.join(data_dir, kind, e[key] + '.bin.gz')
            if not os.path.exists(p):
                continue
            q, legacy, capped = read_frame_any(p)
            if not legacy:
                continue
            write_frame(p, q)
            converted += 1
            if capped and e[key] not in q_rf:
                q_rf.append(e[key])
    if converted:
        rf = idx['refetch']
        print(f'migrate: {converted} legacy int8 frames widened to int16; queued for rebuild: '
              f'{len(rf["daily"])} daily, {len(rf["monthly"])} monthly', flush=True)
    return converted


# ── Daily ─────────────────────────────────────────────────────────────────────
def fetch_day(date, work):
    """Download one day, final preferred. Returns (path, prelim) or None if not posted.
    Download only -- safe to run in threads (netCDF parsing is not)."""
    ym, ymd = date.strftime('%Y%m'), date.strftime('%Y%m%d')
    for prelim, tmpl in ((0, DAILY_FINAL), (1, DAILY_PRELIM)):
        dest = os.path.join(work, f'{ymd}_{prelim}.nc')
        try:
            if download(tmpl.format(ym=ym, ymd=ymd), dest, max_time=120):
                return dest, prelim
        except Exception as e:  # noqa: BLE001
            fail(f'daily {date}: {e}')
            return None
    return None


def parse_day(date, path, prelim, clim, validator):
    try:
        if not is_netcdf(path):
            raise ValueError('not a netCDF file')
        ds = open_nc(path)
        g = GridMap(_coord(ds, 'lat'), _coord(ds, 'lon'))
        v = ds.variables['sst']
        sst = g.band(read_2d(v, (0, 0) if v.ndim == 4 else 0))
        ds.close()
        anom = sst - clim.band(date.month, date.day)
        label = f'daily {date}{" (prelim)" if prelim else ""}'
        err = validator.check(label, g.domain(sst), g.domain(anom))
        if err:
            fail(err)
            return None
        entry = {'d': date.isoformat(), 'p': prelim, 't': round(g.tropical_mean(anom), 3)}
        return entry, encode(g.domain(anom))
    except Exception as e:  # noqa: BLE001
        fail(f'daily {date}: {e}')
        return None
    finally:
        if os.path.exists(path):
            os.remove(path)


def window_start(today):
    return today - dt.timedelta(days=WINDOW_DAYS - 1)


def refresh_daily(data_dir, idx, clim, work, validator, bootstrap, today):
    have = {e['d']: e for e in idx['daily']}
    redo = refetch_set(idx, 'daily')
    todo = []
    d, start = today, window_start(today)
    while d >= start:
        e = have.get(d.isoformat())
        # a preliminary day of any age is re-checked until its final posts (see below)
        if e is None or e['p'] or d.isoformat() in redo:
            todo.append(d)
        d -= dt.timedelta(days=1)
    if not bootstrap:
        # A day still preliminary past REFRESH_DAYS must keep being re-checked:
        # its month is only derived once every day is final, so skipping it
        # would stall the monthly archive for good (Oct 2026 stalled this way).
        def stale_prelim(x):
            e = have.get(x.isoformat())
            return bool(e and e['p'])
        must = [x for x in todo if (today - x).days <= REFRESH_DAYS or x.isoformat() in redo
                or stale_prelim(x)]
        older = [x for x in todo if x not in must][:MAX_NEW_PER_RUN]
        todo = must + older
    # queued days that have aged out of the window can't be rebuilt
    for k in sorted(redo):
        if dt.date.fromisoformat(k) < start:
            refetch_done(idx, 'daily', k)
    print(f'daily: {len(todo)} dates to check', flush=True)

    with ThreadPoolExecutor(max_workers=6) as ex:
        fetched = list(ex.map(lambda x: (x, fetch_day(x, work)), todo))

    updated = 0
    rejected = []
    for date, got in sorted(fetched, key=lambda r: r[0], reverse=True):
        if got is None:
            continue
        res = parse_day(date, got[0], got[1], clim, validator)
        if res is None:
            rejected.append(date)
            continue
        entry, q = res
        old = have.get(entry['d'])
        if old and not old['p'] and entry['p']:
            continue           # never downgrade a final day
        write_frame(os.path.join(data_dir, 'daily', entry['d'] + '.bin.gz'), q)
        have[entry['d']] = entry
        refetch_done(idx, 'daily', entry['d'])
        updated += 1
    idx['daily'] = list(have.values())
    print(f'daily: {updated} frames written', flush=True)
    old_prelim = sorted(e['d'] for e in idx['daily']
                        if e['p'] and (today - dt.date.fromisoformat(e['d'])).days > PRELIM_WARN_DAYS)
    if old_prelim:
        notice(f'{len(old_prelim)} day(s) still preliminary after {PRELIM_WARN_DAYS} days '
               f'({old_prelim[0]} .. {old_prelim[-1]}); their months cannot be derived yet')
    if idx['daily']:
        newest = max(dt.date.fromisoformat(e['d']) for e in idx['daily'])
        lag = (today - newest).days
        if lag > 5:
            later = sorted(x for x in rejected if x > newest)
            if later:
                fail(f'daily: newest accepted day {newest} is {lag} days old -- '
                     f'{len(later)} later day(s) posted but rejected ({later[0]} .. {later[-1]}), see above')
            else:
                fail(f'daily: newest day {newest} is {lag} days old -- source may have stopped updating')
    return updated


def derive_months(data_dir, idx):
    """Monthly frame = mean of that month's final daily frames (all days present)."""
    months = {e['m']: e for e in idx['monthly']}
    redo_m, redo_d = refetch_set(idx, 'monthly'), refetch_set(idx, 'daily')
    by_month = {}
    for e in idx['daily']:
        by_month.setdefault(e['d'][:7], []).append(e)
    added = 0
    for ym, days in sorted(by_month.items()):
        if ym in months and not (ym in redo_m and months[ym].get('src') == 'daily'):
            continue
        y, m = int(ym[:4]), int(ym[5:])
        n = calendar.monthrange(y, m)[1]
        if len(days) != n or any(e['p'] for e in days) or any(e['d'] in redo_d for e in days):
            continue
        acc = np.zeros((NLAT, NLON))
        cnt = np.zeros((NLAT, NLON))
        for e in days:
            a = decode(read_frame(os.path.join(data_dir, 'daily', e['d'] + '.bin.gz')))
            ok = np.isfinite(a)
            acc[ok] += a[ok]
            cnt[ok] += 1
        mean = np.where(cnt == n, acc / np.maximum(cnt, 1), np.nan)
        write_frame(os.path.join(data_dir, 'monthly', ym + '.bin.gz'), encode(mean))
        months[ym] = {'m': ym, 't': round(float(np.mean([e['t'] for e in days])), 3), 'src': 'daily'}
        refetch_done(idx, 'monthly', ym)
        added += 1
        print(f'monthly: derived {ym} from {n} final days', flush=True)
    idx['monthly'] = list(months.values())
    return added


def prune_daily(data_dir, idx, today):
    cutoff = window_start(today)
    months_have = {e['m'] for e in idx['monthly']}
    keep = []
    for e in idx['daily']:
        d = dt.date.fromisoformat(e['d'])
        # only drop a day once its month is safely in the monthly archive
        if d < cutoff and e['d'][:7] in months_have:
            p = os.path.join(data_dir, 'daily', e['d'] + '.bin.gz')
            if os.path.exists(p):
                os.remove(p)
        else:
            keep.append(e)
    idx['daily'] = keep


# ── Derived products: Niño indices, relative-index scale, Hovmöller ──────────
# All computed from the published frames themselves, so the numbers in
# index.json are exactly what the tool would compute from the same frame.
_DOM_LAT = LAT_N - DEG / 2 - DEG * np.arange(NLAT)          # north-first row centres
_DOM_LON = LON_W + DEG / 2 + DEG * np.arange(NLON)


def _box_weights():
    out = {}
    for k, (la0, la1, lo0, lo1) in NINO_BOXES.items():
        rows = np.where((_DOM_LAT > la0) & (_DOM_LAT < la1))[0]
        cols = np.where((_DOM_LON > lo0) & (_DOM_LON < lo1))[0]
        out[k] = (rows, cols, np.cos(np.radians(_DOM_LAT[rows]))[:, None])
    return out


_BOXES = _box_weights()
_HOV_ROWS = np.where(np.abs(_DOM_LAT) < HOV_LAT)[0]
_HOV_W = np.cos(np.radians(_DOM_LAT[_HOV_ROWS]))[:, None]
HOV_STEP = int(round(HOV_DEG / DEG))
HOV_NLON = NLON // HOV_STEP


def nino_means(a):
    """Cos-latitude weighted box means of one decoded frame (NaN = land)."""
    out = {}
    for k, (rows, cols, w) in _BOXES.items():
        sub = a[np.ix_(rows, cols)]
        ok = np.isfinite(sub)
        ww = np.broadcast_to(w, sub.shape)
        sw = ww[ok].sum()
        out[k] = round(float((sub[ok] * ww[ok]).sum() / sw), 3) if sw > 0 else None
    return out


def hov_row(a):
    """5S-5N weighted mean at HOV_DEG longitude steps (NaN where all land)."""
    sub = a[_HOV_ROWS]
    ok = np.isfinite(sub)
    w = np.broadcast_to(_HOV_W, sub.shape) * ok
    num = np.where(ok, sub, 0.0) * w
    num = num.reshape(len(_HOV_ROWS), HOV_NLON, HOV_STEP).sum(axis=(0, 2))
    den = w.reshape(len(_HOV_ROWS), HOV_NLON, HOV_STEP).sum(axis=(0, 2))
    with np.errstate(invalid='ignore', divide='ignore'):
        return np.where(den > 0, num / den, np.nan)


def write_rows(path, rows):
    q = np.full((len(rows), HOV_NLON), MISSING, dtype=np.int16)
    if rows:
        arr = np.vstack(rows)
        ok = np.isfinite(arr)
        q[ok] = np.clip(np.rint(arr[ok] / HOV_SCALE), -Q_MAX, Q_MAX).astype(np.int16)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f:
        with gzip.GzipFile(fileobj=f, mode='wb', mtime=0, compresslevel=9) as gz:
            gz.write(q.astype(FRAME_DTYPE).tobytes())
    os.replace(tmp, path)


def build_derived(data_dir, idx):
    """Fill Niño box means into every index entry and write the Hovmöller rows.
    Frames are read once each; a frame that can't be read fails the run and its
    row is left missing rather than guessed."""
    idx['daily'] = sorted(idx['daily'], key=lambda e: e['d'])
    idx['monthly'] = sorted(idx['monthly'], key=lambda e: e['m'])
    for kind, key in (('monthly', 'm'), ('daily', 'd')):
        rows = []
        for e in idx[kind]:
            p = os.path.join(data_dir, kind, e[key] + '.bin.gz')
            try:
                a = decode(read_frame(p))
            except Exception as ex:  # noqa: BLE001
                fail(f'derived {kind} {e[key]}: {ex}')
                rows.append(np.full(HOV_NLON, np.nan))
                continue
            e.update(nino_means(a))
            rows.append(hov_row(a))
        write_rows(os.path.join(data_dir, 'hov', kind + '.bin.gz'), rows)
    idx['hov'] = {'lat': [-HOV_LAT, HOV_LAT], 'deg': HOV_DEG, 'lon_first': LON_W + HOV_DEG / 2,
                  'nlon': HOV_NLON, 'scale': HOV_SCALE, 'missing': MISSING, 'dtype': 'int16le',
                  'rows': {'monthly': len(idx['monthly']), 'daily': len(idx['daily'])}}
    idx['nino_boxes'] = {k: list(v) for k, v in NINO_BOXES.items()}

    # Relative Niño 3.4 rescale, CPC RONI method: subtract the 20S-20N mean,
    # then scale so the variance matches the traditional index over the base.
    base = [e for e in idx['monthly'] if RONI_BASE[0] <= e['m'] <= RONI_BASE[1]
            and e.get('n34') is not None and e.get('t') is not None]
    if len(base) >= 300:
        n34 = np.array([e['n34'] for e in base])
        rel = n34 - np.array([e['t'] for e in base])
        idx['roni_scale'] = round(float(np.std(n34) / np.std(rel)), 4)
        idx['roni_basis'] = {'months': len(base), 'from': base[0]['m'], 'to': base[-1]['m']}
    else:
        fail(f'relative-index scale: only {len(base)} base months with Niño 3.4')


# ── Monthly bootstrap ─────────────────────────────────────────────────────────
def bootstrap_monthly(data_dir, idx, cache, work, validator):
    mean_p = os.path.join(work, 'sst.mon.mean.nc')
    clim_p = os.path.join(cache, 'sst.mon.ltm.1991-2020.nc')
    for fname, p, t in ((MONTHLY_CLIM, clim_p, 900), (MONTHLY_MEAN, mean_p, 5400)):
        if os.path.exists(p) and is_netcdf(p) and fname != MONTHLY_MEAN:
            continue
        try:
            download_psl(fname, p, t)
        except Exception as e:  # noqa: BLE001
            fail(f'monthly bootstrap: {e}')
            return 0
    cds, mds = open_nc(clim_p), open_nc(mean_p)
    cg = GridMap(_coord(cds, 'lat'), _coord(cds, 'lon'))
    mg = GridMap(_coord(mds, 'lat'), _coord(mds, 'lon'))
    if cds.variables['sst'].shape[0] != 12:
        fail('monthly climatology does not have 12 steps')
        return 0
    clim = [cg.band(read_2d(cds.variables['sst'], i)) for i in range(12)]
    months = year_month_index(mds)
    have = {e['m']: e for e in idx['monthly']}
    redo = refetch_set(idx, 'monthly')
    added = 0
    for i, (y, m) in enumerate(months):
        ym = f'{y:04d}-{m:02d}'
        if ym in have and have[ym].get('src') == 'psl' and ym not in redo:
            continue
        sst = mg.band(read_2d(mds.variables['sst'], i))
        anom = sst - clim[m - 1]
        err = validator.check(f'monthly {ym}', mg.domain(sst), mg.domain(anom))
        if err:
            fail(err)
            continue
        write_frame(os.path.join(data_dir, 'monthly', ym + '.bin.gz'), encode(mg.domain(anom)))
        have[ym] = {'m': ym, 't': round(mg.tropical_mean(anom), 3), 'src': 'psl'}
        refetch_done(idx, 'monthly', ym)
        added += 1
    idx['monthly'] = list(have.values())
    cds.close()
    mds.close()
    os.remove(mean_p)                     # 2+ GB; not needed after bootstrap
    print(f'monthly: {added} frames written from PSL ({months[0]} .. {months[-1]})', flush=True)
    return added


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data-dir', required=True)
    ap.add_argument('--cache-dir', required=True)
    ap.add_argument('--work-dir', default='/tmp/sst')
    ap.add_argument('--bootstrap', action='store_true')
    args = ap.parse_args()
    for d in (args.data_dir, args.cache_dir, args.work_dir):
        os.makedirs(d, exist_ok=True)
    fail_file = os.path.join(args.work_dir, 'FAILURES')
    if os.path.exists(fail_file):
        os.remove(fail_file)

    today = (dt.date.fromisoformat(os.environ['SST_TODAY']) if os.environ.get('SST_TODAY')
             else dt.datetime.now(dt.timezone.utc).date())
    idx = load_index(args.data_dir)
    migrate_legacy(args.data_dir, idx)
    validator = Validator()
    bootstrap = args.bootstrap or not idx['monthly']

    clim_p = os.path.join(args.cache_dir, 'sst.day.mean.ltm.1991-2020.nc')
    try:
        if not (os.path.exists(clim_p) and is_netcdf(clim_p)):
            download_psl(DAILY_CLIM, clim_p, 5400)
        clim = DailyClim(clim_p)
    except Exception as e:  # noqa: BLE001
        fail(f'daily climatology: {e}')
        clim = None

    if bootstrap:
        try:
            bootstrap_monthly(args.data_dir, idx, args.cache_dir, args.work_dir, validator)
        except Exception as e:  # noqa: BLE001
            fail(f'monthly bootstrap: {e}')

    if clim is not None:
        refresh_daily(args.data_dir, idx, clim, args.work_dir, validator, bootstrap, today)
        derive_months(args.data_dir, idx)
        prune_daily(args.data_dir, idx, today)

    if idx['daily'] or idx['monthly']:
        build_derived(args.data_dir, idx)

    src_of = {e['m']: e.get('src') for e in idx['monthly']}
    pending_psl = sorted(m for m in idx.get('refetch', {}).get('monthly', []) if src_of.get(m) == 'psl')
    if pending_psl:
        notice(f'{len(pending_psl)} PSL monthly frame(s) still hold values capped by the old int8 '
               f'encoding ({", ".join(pending_psl)}); run with bootstrap to rebuild them')

    if idx['daily'] or idx['monthly']:
        changed = save_index(args.data_dir, idx)
        latest_d = max((e['d'] for e in idx['daily']), default='—')
        latest_m = max((e['m'] for e in idx['monthly']), default='—')
        print(f'✓ index: {len(idx["daily"])} daily (through {latest_d}), '
              f'{len(idx["monthly"])} monthly (through {latest_m}), changed={changed}')
        with open(os.path.join(args.work_dir, 'CHANGED'), 'w') as f:
            f.write('1' if changed else '0')

    if FAILURES:
        with open(fail_file, 'w') as f:
            f.write('\n'.join(FAILURES) + '\n')
        print(f'{len(FAILURES)} failure(s) recorded', flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())

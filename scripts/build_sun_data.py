#!/usr/bin/env python3
"""Solar Wavelengths Viewer data.

  live   — hourly. Rolling 24 h of 15-minute frames for GOES-19 SUVI (6 EUV
           channels), SDO/HMI visible light and GOES-19 CCOR-1, plus the latest
           SDO/AIA 1600 & 1700 Å, GONG H-alpha and Hinode XRT full-disk images.
           Written to --data-dir (the `sun-data` branch, served from
           raw.githubusercontent.com).
  events — one-off. Curated archive events (stills in every channel, a replay
           sequence, a coronagraph view, the GOES X-ray curve, flares, sunspot
           regions, daily sunspot number and 10.7 cm flux). Written to
           --data-dir (the `sun-events` branch, merged into public/sun-events at
           deploy).

Every disk image is re-projected to one geometry so the page can overlay
channels: square, Sun centred, solar north up, the photospheric radius at a
fixed pixel size (index.json gives it).
"""
import argparse, datetime as dt, io, json, math, os, re, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import requests
from PIL import Image

UA = {'User-Agent': 'contextclimate.io solar-wavelengths-viewer data job (github.com/josht3113/context-climate)'}
SWPC = 'https://services.swpc.noaa.gov/images/animations/'
HV = 'https://api.helioviewer.org/v2/'
S = requests.Session(); S.headers.update(UA)

def log(*a): print(*a, flush=True)

def get(url, tries=4, timeout=90, quiet500=False, **kw):
    for k in range(tries):
        try:
            r = S.get(url, timeout=timeout, **kw)
            if r.status_code == 200: return r
            if r.status_code == 500 and quiet500: return None   # Helioviewer: no image for this source
            log('  HTTP', r.status_code, url[:160])
            if r.status_code in (400, 404): return None
        except Exception as e:
            log('  ERR', type(e).__name__, url[:160])
        time.sleep(3 * (k + 1))
    return None

def iso(t): return t.strftime('%Y-%m-%dT%H:%M:%SZ')
def stamp(t): return t.strftime('%Y%m%dT%H%M')
def utc(s): return dt.datetime.strptime(s.replace('Z', ''), '%Y-%m-%dT%H:%M:%S' if len(s.replace('Z', '')) > 16 else '%Y-%m-%dT%H:%M').replace(tzinfo=dt.timezone.utc)

# ── Sun geometry ────────────────────────────────────────────────────────────
def sun_dist_au(t):
    n = (t - dt.datetime(2000, 1, 1, 12, tzinfo=dt.timezone.utc)).total_seconds() / 86400
    g = math.radians((357.529 + 0.98560028 * n) % 360)
    return 1.00014 - 0.01671 * math.cos(g) - 0.00014 * math.cos(2 * g)

def r_arcsec(t): return 959.63 / sun_dist_au(t)

# ── output geometry ─────────────────────────────────────────────────────────
FRAME = 512; FRAME_R = 192          # replay + live frames: edge = 1.333 R
STILL = 1024; STILL_R = 384         # event stills
WIDE = 512; WIDE_R = 12.8           # coronagraph frames: edge = 20 R
EV_WIDE = 768; EV_WIDE_R = 24       # event coronagraph stills: edge = 16 R
JPEG = dict(quality=84, optimize=True, progressive=True)

def save_jpg(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.convert('RGB').save(path, 'JPEG', **JPEG)

def recentre(img, cx, cy, R, size, Rout):
    """Crop so the Sun (centre cx,cy radius R px) lands centred at radius Rout in a size×size image."""
    ext = R * (size / 2) / Rout
    box = (cx - ext, cy - ext, cx + ext, cy + ext)
    return img.convert('RGB').transform((size, size), Image.EXTENT, box, Image.BICUBIC, fillcolor=(0, 0, 0))

def hmi_disk(img):
    a = np.asarray(img.convert('L'), dtype=np.float32)
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    inner = a[(xx - w / 2) ** 2 + (yy - h / 2) ** 2 < (0.25 * w) ** 2]
    thr = 0.18 * float(np.median(inner))
    m = (a > thr) & ((xx - w / 2) ** 2 + (yy - h / 2) ** 2 < (0.49 * w) ** 2)
    n = m.sum()
    if n < 0.2 * w * h: return None
    return float(xx[m].mean()), float(yy[m].mean()), math.sqrt(n / math.pi)

# ── SWPC directory listings ─────────────────────────────────────────────────
SUVI = ['094', '131', '171', '195', '284', '304']
PAT = {
    'suvi': re.compile(r'href="(or_suvi-l2-ci(\d{3})_g\d+_s(\d{8}T\d{6})Z[^"]*\.png)"'),
    'hmi': re.compile(r'href="((\d{8}_\d{6})_512_HMII\.jpg)"'),
    'wide': re.compile(r'href="((\d{8}_\d{4})_ccor1_[^"]*\.jpg)"'),
}

def listing(kind, ch=None):
    url = SWPC + ('suvi/primary/%s/' % ch if kind == 'suvi' else 'sdo-hmii/' if kind == 'hmi' else 'ccor1/')
    r = get(url)
    if not r: return url, []
    out = []
    for m in PAT[kind].finditer(r.text):
        f = m.group(1)
        ts = m.group(3) if kind == 'suvi' else m.group(2)
        fmt = '%Y%m%dT%H%M%S' if kind == 'suvi' else ('%Y%m%d_%H%M%S' if kind == 'hmi' else '%Y%m%d_%H%M')
        out.append((dt.datetime.strptime(ts, fmt).replace(tzinfo=dt.timezone.utc), f))
    out.sort()
    return url, out

def normalise_live(kind, raw, t):
    img = Image.open(io.BytesIO(raw))
    if kind == 'suvi':
        R = r_arcsec(t) / 2.5                       # SUVI L2 composites: 2.5″/px, Sun centred
        return recentre(img, img.width / 2, img.height / 2, R, FRAME, FRAME_R)
    if kind == 'hmi':
        d = hmi_disk(img)
        if not d: return None
        out = recentre(img, d[0], d[1], d[2], FRAME, FRAME_R)
        m = Image.new('L', out.size, 0)                       # blank the corner timestamp
        from PIL import ImageDraw
        ImageDraw.Draw(m).ellipse([FRAME / 2 - FRAME_R * 1.03, FRAME / 2 - FRAME_R * 1.03, FRAME / 2 + FRAME_R * 1.03, FRAME / 2 + FRAME_R * 1.03], fill=255)
        return Image.composite(out, Image.new('RGB', out.size, (0, 0, 0)), m)
    # CCOR-1 (SWPC 1204×1205 rendering): Sun-size ring centred (596.9, 598.2), radius 24 px
    return recentre(img, 596.9, 598.2, 24.0, WIDE, WIDE_R)

# ── Helioviewer ─────────────────────────────────────────────────────────────
AIA = {'094': 8, '131': 9, '171': 10, '193': 11, '211': 12, '304': 13, '335': 14, '1600': 15, '1700': 16}
HMI_ID, GONG_ID = 18, 94
XRT_IDS = list(range(38, 75))

def hv_closest(t, sid):
    r = get(HV + 'getClosestImage/', params={'date': iso(t), 'sourceId': sid}, timeout=40, quiet500=True)
    try:
        j = r.json() if r else None
    except Exception:
        return None
    if not j or 'date' not in j: return None
    j['t'] = dt.datetime.strptime(j['date'], '%Y-%m-%d %H:%M:%S').replace(tzinfo=dt.timezone.utc)
    return j

def hv_shot(t, layers, size, R_px):
    scale = r_arcsec(t) / R_px
    lay = ','.join('[%d,1,100]' % s for s in layers)
    url = (HV + 'takeScreenshot/?date=%s&imageScale=%.5f&layers=%s&x0=0&y0=0&width=%d&height=%d&display=true&watermark=false'
           % (iso(t), scale, requests.utils.quote(lay, safe=','), size, size))
    r = get(url, timeout=180)
    if not r or not r.headers.get('content-type', '').startswith('image'): return None
    return Image.open(io.BytesIO(r.content))

def best_xrt(t, before=True, window_days=40):
    """Latest full-disk Hinode XRT image at or before t (within window_days)."""
    best = None
    for sid in XRT_IDS:
        j = hv_closest(t, sid)
        if not j: continue
        fov = float(j.get('width', 0)) * float(j.get('scale', 0))
        if fov < 1800: continue                      # partial-field images
        if before and j['t'] > t + dt.timedelta(hours=1): continue
        if abs((j['t'] - t).total_seconds()) > window_days * 86400: continue
        if best is None or abs((j['t'] - t).total_seconds()) < abs((best[1]['t'] - t).total_seconds()):
            best = (sid, j)
    return best

# ══ LIVE ════════════════════════════════════════════════════════════════════
def run_live(out):
    now = dt.datetime.now(dt.timezone.utc)
    idx_path = os.path.join(out, 'index.json')
    old = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    frames = old.get('frames', {})
    singles = old.get('singles', {})
    changed = False
    slot0 = now.replace(minute=(now.minute // 15) * 15, second=0, microsecond=0)
    slots = [slot0 - dt.timedelta(minutes=15 * k) for k in range(96)][::-1]

    jobs = [('suvi', c) for c in SUVI] + [('hmi', 'hmi'), ('wide', 'wide')]
    for kind, ch in jobs:
        url, files = listing(kind, ch if kind == 'suvi' else None)
        have = {f['t']: f for f in frames.get(ch, [])}
        keep = []
        log(ch, len(files), 'files listed,', len(have), 'cached')
        todo = []
        for s in slots:
            key = iso(s)
            if key in have and os.path.exists(os.path.join(out, have[key]['f'])):
                keep.append(have[key]); continue
            near = [(abs((t - s).total_seconds()), t, f) for t, f in files if abs((t - s).total_seconds()) <= 8 * 60]
            if not near: continue
            _, t, f = min(near)
            todo.append((key, t, f))

        def fetch(job):
            key, t, f = job
            r = get(url + f)
            if not r: return None
            img = normalise_live(kind, r.content, t)
            if img is None: return None
            rel = 'frames/%s/%s.jpg' % (ch, stamp(utc(key)))
            save_jpg(img, os.path.join(out, rel))
            return {'t': key, 'obs': iso(t), 'f': rel}

        with ThreadPoolExecutor(4) as ex:
            for res in ex.map(fetch, todo):
                if res: keep.append(res); changed = True
        keep.sort(key=lambda f: f['t'])
        # drop files that left the window
        names = {f['f'] for f in keep}
        d = os.path.join(out, 'frames', ch)
        if os.path.isdir(d):
            for fn in os.listdir(d):
                if 'frames/%s/%s' % (ch, fn) not in names:
                    os.remove(os.path.join(d, fn)); changed = True
        frames[ch] = keep
        log('  ->', len(keep), 'frames')

    # singles from Helioviewer (SDO-only UV channels, GONG H-alpha, Hinode XRT)
    want = {'1600': AIA['1600'], '1700': AIA['1700'], 'ha': GONG_ID}
    for ch, sid in want.items():
        j = hv_closest(now, sid)
        if not j: continue
        prev = singles.get(ch)
        if prev and prev.get('obs') == iso(j['t']) and os.path.exists(os.path.join(out, prev['f'])): continue
        img = hv_shot(j['t'], [sid], FRAME, FRAME_R)
        if img is None: continue
        rel = 'singles/%s_%s.jpg' % (ch, stamp(j['t']))
        save_jpg(img, os.path.join(out, rel))
        if prev and prev.get('f') != rel and os.path.exists(os.path.join(out, prev['f'])): os.remove(os.path.join(out, prev['f']))
        singles[ch] = {'obs': iso(j['t']), 'f': rel, 'src': j.get('name', '')}
        changed = True; log('single', ch, j['date'])
    prev = singles.get('xrt')
    if not prev or (now - utc(prev['obs'])).total_seconds() > 6 * 3600 or now.hour % 6 == 0:
        b = best_xrt(now, window_days=120)
        if b and (not prev or prev.get('obs') != iso(b[1]['t'])):
            img = hv_shot(b[1]['t'], [b[0]], FRAME, FRAME_R)
            if img is not None:
                rel = 'singles/xrt_%s.jpg' % stamp(b[1]['t'])
                save_jpg(img, os.path.join(out, rel))
                if prev and prev.get('f') != rel and os.path.exists(os.path.join(out, prev['f'])): os.remove(os.path.join(out, prev['f']))
                singles['xrt'] = {'obs': iso(b[1]['t']), 'f': rel, 'src': b[1].get('name', '')}
                changed = True; log('single xrt', b[1]['date'], b[1].get('name'))

    idx = {'generated': iso(now), 'size': FRAME, 'R': FRAME_R, 'wideSize': WIDE, 'wideR': WIDE_R,
           'frames': frames, 'singles': singles}
    json.dump(idx, open(idx_path, 'w'), separators=(',', ':'))
    return changed

# ══ EVENTS ══════════════════════════════════════════════════════════════════
EVENTS = [
    {'id': 'mercury', 'name': 'Mercury transit', 'date': 'Nov 11, 2019', 't': '2019-11-11T15:20',
     'replay': ('2019-11-11T12:30', '2019-11-11T18:10', 20), 'ch': ['171', '304', '1700', 'hmi']},
    {'id': 'min', 'name': 'Solar minimum', 'date': 'Dec 22, 2019', 't': '2019-12-22T12:00',
     'replay': ('2019-12-22T00:00', '2019-12-23T00:00', 60), 'ch': ['171', '193', '304', 'hmi']},
    {'id': 'may2024', 'name': 'May 2024 storm region', 'date': 'May 9, 2024', 't': '2024-05-09T09:13',
     'replay': ('2024-05-09T00:00', '2024-05-10T00:00', 30), 'ch': ['131', '171', '304', 'hmi']},
    {'id': 'max', 'name': 'Solar maximum', 'date': 'Aug 8, 2024', 't': '2024-08-08T12:00',
     'replay': ('2024-08-08T00:00', '2024-08-09T00:00', 60), 'ch': ['171', '193', '304', 'hmi']},
    {'id': 'x9', 'name': 'X9 flare', 'date': 'Oct 3, 2024', 't': '2024-10-03T12:18',
     'replay': ('2024-10-03T11:30', '2024-10-03T13:30', 4), 'ch': ['094', '131', '171', '304']},
]
STILL_SRC = dict(AIA, hmi=HMI_ID, ha=GONG_ID)
LASCO_C3, LASCO_C2 = 5, 4

def lasco_view(t, size, R):
    """C3 with C2 laid over it inside a feathered circle (C2's square field would otherwise show)."""
    c3 = hv_shot(t, [LASCO_C3], size, R)
    c2 = hv_shot(t, [LASCO_C2], size, R)
    if c3 is None: return c2
    if c2 is None: return c3
    from PIL import ImageDraw, ImageFilter
    m = Image.new('L', (size, size), 0)
    r = 5.6 * R
    ImageDraw.Draw(m).ellipse([size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(R * 0.35))
    return Image.composite(c2.convert('RGB'), c3.convert('RGB'), m)

def goes_xrs(day):
    """1-minute GOES-16 XRS-B (0.1–0.8 nm) flux for one UTC day: (t0, [flux or None]*1440)."""
    try:
        import netCDF4
    except ImportError:
        log('netCDF4 missing'); return None
    base = 'https://data.ngdc.noaa.gov/platforms/solar-space-observing-satellites/goes/goes16/l2/data/xrsf-l2-avg1m_science/%04d/%02d/' % (day.year, day.month)
    r = get(base)
    if not r: return None
    m = re.search(r'href="(sci_xrsf-l2-avg1m_g16_d%s_v[\d-]+\.nc)"' % day.strftime('%Y%m%d'), r.text)
    if not m: log('no XRS file for', day); return None
    r = get(base + m.group(1), timeout=180)
    if not r: return None
    ds = netCDF4.Dataset('mem', memory=r.content)
    tv = ds.variables['time']
    times = netCDF4.num2date(tv[:], tv.units, only_use_cftime_datetimes=False, only_use_python_datetimes=True)
    fl = np.ma.filled(ds.variables['xrsb_flux'][:].astype(float), np.nan)
    flag = ds.variables.get('xrsb_flag')
    if flag is not None:
        fv = np.ma.filled(flag[:], 0)
        fl[fv != 0] = np.nan
    out = [None] * 1440
    for t, v in zip(times, fl):
        k = t.hour * 60 + t.minute
        if 0 <= k < 1440 and np.isfinite(v) and v > 0: out[k] = float(v)
    return out

def flare_class(v):
    for c, b in (('X', 1e-4), ('M', 1e-5), ('C', 1e-6), ('B', 1e-7), ('A', 1e-8)):
        if v >= b: return '%s%.1f' % (c, v / b)
    return 'A0.0'

def find_flares(t0, series, step_min=1):
    v = np.array([np.nan if x is None else x for x in series])
    n = len(v); peaks = []
    for i in range(n):
        if not np.isfinite(v[i]): continue
        w = v[max(0, i - 15):i + 16]
        if v[i] < np.nanmax(w) or v[i] < 1e-6: continue
        pre = v[max(0, i - 40):i]
        if pre.size == 0 or not np.isfinite(np.nanmin(pre)) or np.nanmin(pre) > v[i] / 1.6: continue
        peaks.append((v[i], i))
    peaks.sort(reverse=True)
    out = []
    for val, i in peaks[:6]:
        out.append({'t': iso(t0 + dt.timedelta(minutes=i * step_min)), 'cls': flare_class(val)})
    return sorted(out, key=lambda f: f['t'])

def hek_regions(day):
    """NOAA SWPC active regions for one day from the Heliophysics Event Knowledgebase (Stonyhurst lon W+, lat)."""
    a = day.strftime('%Y-%m-%dT00:00:00'); z = day.strftime('%Y-%m-%dT23:59:59')
    url = ('https://www.lmsal.com/hek/her?cosec=2&cmd=search&type=column&event_type=ar&event_starttime=%s&event_endtime=%s'
           '&event_coordsys=helioprojective&x1=-1200&x2=1200&y1=-1200&y2=1200&param0=frm_name&op0==&value0=NOAA%%20SWPC%%20Observer'
           '&return=ar_noaanum,hgs_x,hgs_y,event_starttime,area_atdiskcenter,ar_numspots' % (a, z))
    r = get(url, tries=3, timeout=120)
    if not r: return None
    try: res = r.json().get('result', [])
    except Exception: return None
    best = {}
    for e in res:
        n = e.get('ar_noaanum')
        if not n or e.get('hgs_x') is None: continue
        t = dt.datetime.strptime(e['event_starttime'][:19], '%Y-%m-%dT%H:%M:%S').replace(tzinfo=dt.timezone.utc)
        d0 = dt.datetime(day.year, day.month, day.day, tzinfo=dt.timezone.utc)
        k = abs((t - d0).total_seconds())
        if n not in best or k < best[n][0]:
            # rotate the position back to 00 UT so every list is "valid at 00 UT"
            lat = float(e['hgs_y']); lon = float(e['hgs_x']) - (13.39 - 2.7 * math.sin(math.radians(lat)) ** 2) * (t - d0).total_seconds() / 86400
            best[n] = (k, {'n': int(n) + (10000 if int(n) < 5000 else 0), 'lat': round(lat), 'lon': round(lon),
                           'area': round(float(e.get('area_atdiskcenter') or 0) / 1.52e6),   # km² → millionths of a hemisphere
                           'spots': int(e.get('ar_numspots') or 0)})
    return [v[1] for v in best.values()]

def srs_regions(day):
    regs = hek_regions(day)
    if regs is not None: return regs
    url = 'https://www.solarmonitor.org/data/%s/meta/noaa_srs_raw_%s.txt' % (day.strftime('%Y/%m/%d'), day.strftime('%Y%m%d'))
    r = get(url, tries=2)
    if not r: return None
    regs, on = [], False
    for line in r.text.splitlines():
        if line.startswith('I.'): on = True; continue
        if line.startswith('IA.') or line.startswith('II.'): on = False
        m = re.match(r'^(\d{4})\s+([NS])(\d{2})([EW])(\d{2})\s+(\d{3})\s+(\d{4})\s+\S+\s+(\d+)\s+(\d+)', line) if on else None
        if m:
            lat = int(m.group(3)) * (1 if m.group(2) == 'N' else -1)
            lon = int(m.group(5)) * (1 if m.group(4) == 'W' else -1)
            n = int(m.group(1)); n = n + 10000 if n < 5000 else n
            regs.append({'n': n, 'lat': lat, 'lon': lon, 'area': int(m.group(7)), 'spots': int(m.group(9))})
    return regs

def daily_f107(day):
    r = get('https://www.spaceweather.gc.ca/solar_flux_data/daily_flux_values/fluxtable.txt', tries=2)
    if not r: return None
    best = None
    for line in r.text.splitlines():
        p = line.split()
        if len(p) >= 6 and p[0] == day.strftime('%Y%m%d'):
            try: v = float(p[4])
            except ValueError: continue
            if best is None or p[1] == '2000': best = v
    return best

def daily_sn(day, repo):
    try:
        d = json.load(open(os.path.join(repo, 'public/data/solar-output.json')))['sn']
        k = (day - dt.date(*map(int, d['start'].split('-')))).days
        return d['v'][k]
    except Exception as e:
        log('sn', e); return None

rewide = False
def patch_event(out, E, ev):
    """Fill missing stills and sunspot regions in an event that was already built."""
    log('== patch', E['id'])
    t = utc(E['t'])
    for ch, sid in STILL_SRC.items():
        if ch in ev['stills']: continue
        j = hv_closest(t, sid)
        if not j or abs((j['t'] - t).total_seconds()) > 3 * 86400: continue
        img = hv_shot(j['t'], [sid], STILL, STILL_R)
        if img is None: continue
        rel = '%s/still_%s.jpg' % (E['id'], ch); save_jpg(img, os.path.join(out, rel))
        ev['stills'][ch] = {'obs': iso(j['t']), 'f': rel, 'src': j.get('name', '')}; log('  still', ch, j['date'])
    if rewide:
        j = hv_closest(t, LASCO_C2)
        img = lasco_view(t, EV_WIDE, EV_WIDE_R)
        if img is not None and j:
            rel = '%s/still_wide.jpg' % E['id']; save_jpg(img, os.path.join(out, rel))
            ev['stills']['wide'] = {'obs': iso(j['t']), 'f': rel, 'src': 'LASCO C2 + C3'}
        R = EV_WIDE_R * FRAME / EV_WIDE
        def one(f):
            im = lasco_view(utc(f['t']), FRAME, R)
            if im is not None: save_jpg(im, os.path.join(out, f['f']))
        with ThreadPoolExecutor(4) as ex: list(ex.map(one, ev['replay']['frames'].get('wide', [])))
        log('  rewide', len(ev['replay']['frames'].get('wide', [])))
    if 'regions' not in ev:
        day = t.date(); regs = srs_regions(day)
        if regs is not None:
            ev['regions'] = {'t': iso(dt.datetime(day.year, day.month, day.day, tzinfo=dt.timezone.utc)), 'list': regs}
        log('  regions', None if regs is None else len(regs))
    return ev

def run_events(out, repo, only=None, patch=False):
    idx_path = os.path.join(out, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else {'events': []}
    have = {e['id']: e for e in idx.get('events', [])}
    res = []
    for E in EVENTS:
        if only and E['id'] not in only:
            if E['id'] in have: res.append(have[E['id']])
            continue
        if patch and E['id'] in have:
            res.append(patch_event(out, E, have[E['id']])); continue
        log('== event', E['id'])
        t = utc(E['t']); day = t.date()
        ev = {k: E[k] for k in ('id', 'name', 'date')}
        ev['t'] = iso(t)
        ev['size'], ev['R'] = STILL, STILL_R
        ev['frameSize'], ev['frameR'] = FRAME, FRAME_R
        ev['wideSize'], ev['wideR'] = EV_WIDE, EV_WIDE_R
        # stills
        stills = {}
        def still(item):
            ch, sid = item
            j = hv_closest(t, sid)
            if not j or abs((j['t'] - t).total_seconds()) > 3 * 86400: return ch, None
            img = hv_shot(j['t'], [sid], STILL, STILL_R)
            if img is None: return ch, None
            rel = '%s/still_%s.jpg' % (E['id'], ch)
            save_jpg(img, os.path.join(out, rel))
            return ch, {'obs': iso(j['t']), 'f': rel, 'src': j.get('name', '')}
        with ThreadPoolExecutor(3) as ex:
            for ch, v in ex.map(still, STILL_SRC.items()):
                if v: stills[ch] = v; log('  still', ch, v['obs'])
        b = best_xrt(t, before=False, window_days=10)
        if b:
            img = hv_shot(b[1]['t'], [b[0]], STILL, STILL_R)
            if img is not None:
                rel = '%s/still_xrt.jpg' % E['id']; save_jpg(img, os.path.join(out, rel))
                stills['xrt'] = {'obs': iso(b[1]['t']), 'f': rel, 'src': b[1].get('name', '')}; log('  still xrt', b[1]['date'])
        j = hv_closest(t, 4)
        if j:
            img = lasco_view(t, EV_WIDE, EV_WIDE_R)
            if img is not None:
                rel = '%s/still_wide.jpg' % E['id']; save_jpg(img, os.path.join(out, rel))
                stills['wide'] = {'obs': iso(j['t']), 'f': rel, 'src': 'LASCO C2 + C3'}
        ev['stills'] = stills
        # replay
        a, z, step = E['replay']
        ta, tz = utc(a), utc(z)
        times = []
        x = ta
        while x <= tz: times.append(x); x += dt.timedelta(minutes=step)
        ev['replay'] = {'t0': iso(ta), 't1': iso(tz), 'step': step, 'ch': E['ch'] + ['wide'], 'frames': {}}
        def frame(item):
            ch, k, tt = item
            R = EV_WIDE_R * FRAME / EV_WIDE if ch == 'wide' else FRAME_R   # wide: edge = 16 R
            img = lasco_view(tt, FRAME, R) if ch == 'wide' else hv_shot(tt, [STILL_SRC[ch]], FRAME, R)
            if img is None: return ch, k, None
            rel = '%s/%s/%s.jpg' % (E['id'], ch, stamp(tt))
            save_jpg(img, os.path.join(out, rel))
            return ch, k, {'t': iso(tt), 'f': rel}
        items = [(ch, k, tt) for ch in ev['replay']['ch'] for k, tt in enumerate(times)]
        got = {ch: [None] * len(times) for ch in ev['replay']['ch']}
        with ThreadPoolExecutor(4) as ex:
            for ch, k, v in ex.map(frame, items):
                got[ch][k] = v
        for ch in got:
            ev['replay']['frames'][ch] = [f for f in got[ch] if f]
            log('  replay', ch, len(ev['replay']['frames'][ch]), '/', len(times))
        ev['replay']['wideR'] = EV_WIDE_R * FRAME / EV_WIDE
        # X-ray curve over the replay window (1-minute, log10 flux × 100)
        xs = []
        dd = ta.date()
        while dd <= tz.date():
            s = goes_xrs(dd); xs.append((dd, s)); dd += dt.timedelta(days=1)
        series = []
        for k in range(int((tz - ta).total_seconds() // 60) + 1):
            tt = ta + dt.timedelta(minutes=k)
            day_s = dict(xs).get(tt.date())
            v = day_s[tt.hour * 60 + tt.minute] if day_s else None
            series.append(v)
        if any(v is not None for v in series):
            ev['xray'] = {'t0': iso(ta), 'dt': 60, 'v': [None if v is None else round(math.log10(v) * 100) for v in series], 'src': 'GOES-16 XRS-B'}
            ev['flares'] = find_flares(ta, series)
        # sunspot regions at 00 UT, daily sunspot number, 10.7 cm flux
        regs = srs_regions(day)
        if regs is not None: ev['regions'] = {'t': iso(dt.datetime(day.year, day.month, day.day, tzinfo=dt.timezone.utc)), 'list': regs}
        ev['sn'] = daily_sn(day, repo)
        ev['f107'] = daily_f107(day)
        log('  sn', ev['sn'], 'f107', ev['f107'], 'regions', None if regs is None else len(regs), 'flares', ev.get('flares'))
        res.append(ev)
    idx = {'generated': iso(dt.datetime.now(dt.timezone.utc)), 'events': res}
    json.dump(idx, open(idx_path, 'w'), separators=(',', ':'))
    return True

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['live', 'events'])
    ap.add_argument('--data-dir', required=True)
    ap.add_argument('--repo', default='.')
    ap.add_argument('--only', default='')
    ap.add_argument('--patch', action='store_true', help='events: only fill missing stills / regions')
    ap.add_argument('--rewide', action='store_true', help='with --patch: rebuild the coronagraph views')
    a = ap.parse_args()
    rewide = a.rewide
    os.makedirs(a.data_dir, exist_ok=True)
    ch = run_live(a.data_dir) if a.mode == 'live' else run_events(a.data_dir, a.repo, set(filter(None, a.only.split(','))), a.patch)
    open('/tmp/SUN_CHANGED', 'w').write('1' if ch else '0')
    log('changed' if ch else 'unchanged')

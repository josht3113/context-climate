"""Bake the image pyramid for Orders of Magnitude.
Levels <= 3.5: NYS ITS orthoimagery exports (already true-scale squares, north up).
Levels >= 4.0: ray-traced spherical Earth seen from height h = 10^e above the court,
frame width at the court's depth = h; textures: Sentinel-2 cloudless (2016, EOX) near
Long Island, VIIRS NOAA-20 true color for 2026-06-15 globally, Black Marble 2016 at night."""
import numpy as np, json, math, os, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
SRC = '/home/claude/omdata/om-out'; OUT = '/home/claude/context-climate/public/orders-of-magnitude'
sc = json.load(open('/home/claude/om/out/scene.json'))
LAT, LON = sc['lat'], sc['lon']; R = 6.371e6
sun = np.array(sc['bodies']['Sun']['p']); sun_dir = sun / np.linalg.norm(sun)
r = math.pi / 180; la0, lo0 = LAT * r, LON * r
E = np.array([-math.sin(lo0), math.cos(lo0), 0]); N = np.array([-math.sin(la0)*math.cos(lo0), -math.sin(la0)*math.sin(lo0), math.cos(la0)]); U = np.array([math.cos(la0)*math.cos(lo0), math.cos(la0)*math.sin(lo0), math.sin(la0)])
ENU2ECEF = np.stack([E, N, U], 1)   # columns
def load(p, mode='RGB'): return np.asarray(Image.open(p).convert(mode)).astype(np.float32) / 255.0
viirs = np.concatenate([load(f'{SRC}/gibs_VIIRS_NOAA20_CorrectedReflectance_TrueColor_{i}.jpg') for i in range(4)], 1)
import cv2
viirs_soft = cv2.GaussianBlur(viirs, (0, 0), 1.2)
night = load(f'{SRC}/blackmarble_2016_3600.jpg')
S2 = []
for nm, hh in [('s2_c', 0.16), ('s2_b', 1.0), ('s2_a', 7.0)]:
    hw = hh / math.cos(math.radians(LAT)); S2.append((load(f'{SRC}/{nm}_s2cloudless.jpg'), LON - hw, LON + hw, LAT - hh, LAT + hh))
FEATHER = 0.06
def sample_eq(img, lon, lat, lon0, lon1, lat0, lat1):
    h, w, _ = img.shape
    x = (lon - lon0) / (lon1 - lon0) * w - 0.5; y = (lat1 - lat) / (lat1 - lat0) * h - 0.5
    inside = (x >= 0) & (x <= w - 1) & (y >= 0) & (y <= h - 1)
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001); x0 = x.astype(int); y0 = y.astype(int); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    v = img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy
    # feather weight near the edge of the source
    ex = np.minimum(x, w - 1 - x) / (w * FEATHER); ey = np.minimum(y, h - 1 - y) / (h * FEATHER)
    wgt = np.clip(np.minimum(ex, ey), 0, 1) * inside
    return v, wgt
def s2_tone(c):   # s2cloudless is darker and greener than VIIRS true color; lift a little
    return np.clip(c ** 0.85 * 1.08, 0, 1)
def render(e, n):
    global FEATHER
    s2k = float(np.clip((6.6 - e) / 0.5, 0, 1)); ck = 1.0 if e >= 5.45 else 0.0
    h = 10 ** e
    t = (np.arange(n) + 0.5) / n - 0.5
    X, Y = np.meshgrid(t, -t)
    d = np.stack([X, Y, -np.ones_like(X)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True)
    o = np.array([0, 0, h]); c = np.array([0, 0, -R])
    oc = o - c; b = (d * oc).sum(-1); cc = (oc * oc).sum() - R * R; disc = b * b - cc
    hit = disc > 0; tt = -b - np.sqrt(np.maximum(disc, 0))
    P = o + d * tt[..., None]; nrm = (P - c) / R
    ecef = nrm @ ENU2ECEF.T
    lat = np.degrees(np.arcsin(np.clip(ecef[..., 2], -1, 1))); lon = np.degrees(np.arctan2(ecef[..., 1], ecef[..., 0]))
    vi, _ = sample_eq(viirs, lon, lat, -180, 180, -90, 90)
    col = vi.copy(); FEATHER = 0.22
    for img, a0, a1, b0, b1 in reversed(S2):   # finest last
        v, wgt = sample_eq(img, lon, lat, a0, a1, b0, b1)
        wgt = wgt * s2k
        col = col * (1 - wgt[..., None]) + s2_tone(v) * wgt[..., None]
    FEATHER = 0.06
    vb, _ = sample_eq(viirs_soft, lon, lat, -180, 180, -90, 90); wmin = vb.min(-1); cl = np.clip((wmin - 0.30) / 0.32, 0, 1); cl = cl * cl * (3 - 2 * cl) * ck
    col = col * (1 - cl[..., None]) + vb * cl[..., None]
    nl, _ = sample_eq(night, lon, lat, -180, 180, -90, 90)
    mu = (nrm * sun_dir).sum(-1)
    day = np.clip((mu + 0.06) / 0.18, 0, 1) ** 0.8
    col = col * (0.04 + 0.96 * day[..., None]) + nl * np.array([1.0, 0.85, 0.6]) * (1 - day[..., None]) * 1.3
    view = np.clip(-(d * nrm).sum(-1), 0, 1)
    haze = ((1 - view) ** 4)[..., None] * np.array([0.35, 0.55, 1.0]) * (0.25 + 0.75 * day[..., None]) * 0.7
    col = col * (1 - 0.35 * (1 - view[..., None]) ** 3) + haze
    out = np.where(hit[..., None], col, 0)
    # thin atmosphere outside the limb
    closest = np.sqrt(np.maximum(cc + R * R - b * b, 0)) - R
    halo = np.exp(-np.clip(closest, 0, None) / 6.0e4) * (~hit) * (b < 0)
    out = out + halo[..., None] * np.array([0.30, 0.50, 1.0]) * 0.55
    return np.clip(out, 0, 1)
def feather(rgb, f=0.035):
    n = rgb.shape[0]; t = np.arange(n); m = np.minimum(t, n - 1 - t) / (n * f); a = np.clip(np.minimum(m[None, :], m[:, None]), 0, 1)
    return np.dstack([rgb, a])
def save(rgba, name, q=82):
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name), 'WEBP', quality=q, method=5)
levels = json.load(open('/home/claude/om/out/levels.json')) if os.path.exists('/home/claude/om/out/levels.json') else []
levels = [L for L in levels if L['e'] < float(sys.argv[1])]
nys_fix = None
# colour-match NYS (leaf-off) toward the Sentinel-2 summer mosaic using the 10^4 m frame
ref = render(4.0, 512)
nys4 = np.asarray(Image.open(f'{SRC}/nys_4p0.jpg').convert('RGB').resize((512, 512))).astype(np.float32) / 255
okm = nys4.mean(-1) < 0.96   # drop no-data white
mA, sA = nys4[okm].mean(0), nys4[okm].std(0); mB, sB = ref[okm].mean(0), ref[okm].std(0)
def nys_tone(x): return np.clip((x - mA) / sA * (0.55 * sB + 0.45 * sA) + (0.55 * mB + 0.45 * mA), 0, 1)
for e in ([1.5, 2.0, 2.5, 3.0, 3.5] if 'nys' in sys.argv else []):
    tag = ('%.1f' % e).replace('.', 'p')
    img = np.asarray(Image.open(f'{SRC}/nys_{tag}.jpg').convert('RGB')).astype(np.float32) / 255
    save(feather(nys_tone(img)), f'g_{tag}.webp'); levels.append({'e': e, 'src': f'g_{tag}.webp'}); print('nys', e, flush=True)
for e in [x for x in [4.0, 4.5, 5.0, 5.5] + [round(6.0 + 0.1 * i, 1) for i in range(21)] if x >= float(sys.argv[1])]:
    n = 2048 if e < 6.05 else 1280
    tag = ('%.1f' % e).replace('.', 'p')
    save(feather(render(e, n), 0.035), f'g_{tag}.webp'); levels.append({'e': e, 'src': f'g_{tag}.webp'}); print('sphere', e, flush=True)
levels.sort(key=lambda L: L['e']); json.dump(levels, open('/home/claude/om/out/levels.json', 'w'))

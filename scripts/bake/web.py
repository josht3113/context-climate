"""Large-scale structure frames (orthographic slab through Earth, perpendicular to the camera axis).
Real galaxies: 2MRS (Huchra et al. 2012), d = cz / H0 (H0 = 70), weighted by an empirical selection
correction. Beyond ~250 Mpc: Zel'dovich-approximation simulated tracers, tiled with random rotations."""
import numpy as np, json, math, cv2, os
from PIL import Image
rng = np.random.default_rng(11)
MPC = 3.0856775814913673e22; R_OBS = 4.40e26 / MPC     # Mpc
sc = json.load(open('/home/claude/om/out/scene.json')); B = np.array(sc['basis'])
OUT = '/home/claude/context-climate/public/orders-of-magnitude'
# --- 2MRS
ra, dec, cz = [], [], []
for ln in open('/home/claude/omdata/om-out/viz_2mrs.tsv'):
    if ln.startswith('#') or not ln.strip(): continue
    p = ln.rstrip('\n').split('\t')
    if len(p) < 27: continue
    try: r_, d_, v_ = float(p[3]), float(p[4]), float(p[26])
    except: continue
    ra.append(r_); dec.append(d_); cz.append(v_)
ra, dec, cz = map(np.array, (ra, dec, cz)); print('2MRS', len(ra))
d = cz / 70.0; ok = d > 1.5; ra, dec, d = ra[ok], dec[ok], d[ok]
u = np.stack([np.cos(np.radians(dec))*np.cos(np.radians(ra)), np.cos(np.radians(dec))*np.sin(np.radians(ra)), np.sin(np.radians(dec))], 1)
G = (B @ (u * d[:, None]).T).T          # ENU, Mpc
# selection: observed density per shell relative to 20-60 Mpc
bins = np.arange(0, 420, 10); n, _ = np.histogram(d, bins); vol = 4/3*np.pi*(bins[1:]**3 - bins[:-1]**3)
dens = n / vol; ref = dens[2:6].mean(); sel = np.clip(dens / ref, 1e-3, 1)
sel_s = np.interp(d, (bins[1:] + bins[:-1]) / 2, np.convolve(sel, np.ones(3)/3, 'same'))
w2 = np.clip(1 / np.maximum(sel_s, 0.05), 1, 20) * np.clip((300 - d) / 80, 0, 1)
print('selection at 50/100/200/300 Mpc', [round(float(np.interp(x, (bins[1:]+bins[:-1])/2, sel)), 3) for x in (50, 100, 200, 300)])
# --- simulated box
box = np.load('/home/claude/om/web_box.npy').astype(np.float64); L = 600.0
n_box = len(box); rho_sim = n_box / L**3
rho_ref = ref   # match the near-field 2MRS density
ROT = []
for perm in [(0,1,2),(0,2,1),(1,0,2),(1,2,0),(2,0,1),(2,1,0)]:
    for sg in [(1,1,1),(1,-1,-1),(-1,1,-1),(-1,-1,1)]:
        M = np.zeros((3,3));
        for i in range(3): M[i, perm[i]] = sg[i]
        ROT.append(M)
def sim_points(W, T, N_target):
    """tracers in the slab |z|<T/2, |x|,|y|<W/2, beyond 250 Mpc ramping in; weight per point"""
    vol = W * W * T; exp = vol * rho_sim; f = min(1.0, N_target / max(exp, 1))
    sub = box[rng.uniform(size=n_box) < f]
    i0, i1 = int(math.floor(-W/2 / L)), int(math.floor(W/2 / L)); k0, k1 = int(math.floor(-T/2 / L)), int(math.floor(T/2 / L))
    pts = []
    for i in range(i0, i1 + 1):
        for j in range(i0, i1 + 1):
            for k in range(k0, k1 + 1):
                tr = np.random.default_rng(abs(i * 73856093 ^ j * 19349663 ^ k * 83492791) % (2**32)); M = ROT[int(tr.integers(24))]
                off = tr.uniform(0, L, 3)
                q = ((((sub + off) % L) - L/2) @ M.T) + L/2 + np.array([i, j, k]) * L
                m = (np.abs(q[:, 0]) < W/2) & (np.abs(q[:, 1]) < W/2) & (np.abs(q[:, 2]) < T/2)
                pts.append(q[m])
    P = np.vstack(pts) if pts else np.zeros((0, 3))
    r = np.linalg.norm(P, axis=1); wt = np.clip((r - 220) / 80, 0, 1) / f * (rho_ref / rho_sim)
    wt *= np.where(r > R_OBS, 0.28, 1.0)
    return P, wt
def render(e, n=1400):
    W = 10 ** e / MPC; T = min(150.0, max(W * 0.6, 4.0))
    m2 = (np.abs(G[:, 0]) < W/2) & (np.abs(G[:, 1]) < W/2) & (np.abs(G[:, 2]) < T/2)
    P2, ww2 = G[m2], w2[m2]
    Ps, ws = (sim_points(W, T, 3.0e6) if W > 300 else (np.zeros((0, 3)), np.zeros(0)))
    P = np.vstack([P2, Ps]); wt = np.concatenate([ww2, ws])
    x = (P[:, 0] / W + 0.5) * n; y = (0.5 - P[:, 1] / W) * n
    img, _, _ = np.histogram2d(y, x, bins=n, range=[[0, n], [0, n]], weights=wt)
    pix = W / n                                     # Mpc per pixel
    img = img / (rho_ref * T * pix * pix)           # 1 = mean density
    sparse = e <= 24.6
    core = cv2.GaussianBlur(img, (0, 0), 1.1 if sparse else 0.8); glow = cv2.GaussianBlur(img, (0, 0), 3.0 if sparse else 5.0)
    v = core * (0.8 if sparse else 0.6) + glow * (0.2 if sparse else 0.4)
    if sparse: v = v * 0.28
    t = 1 - np.exp(-0.3 * v ** 1.15)
    rgb = np.dstack([t * 1.0, t * 0.9, t * 0.78])
    a = np.clip(t * 1.6, 0, 1)
    tt = np.arange(n); fm = np.clip(np.minimum(tt, n - 1 - tt) / (n * 0.12), 0, 1); fm = np.minimum(fm[None, :], fm[:, None])
    out = np.clip(rgb, 0, 1) * fm[..., None]
    tag = ('%.2f' % e).rstrip('0').rstrip('.').replace('.', 'p')
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGB').save(os.path.join(OUT, f'w_{tag}.webp'), 'WEBP', quality=70, method=6)
    print('web', e, len(P2), len(Ps), flush=True)
    return {'e': e, 'src': f'w_{tag}.webp'}
levels = [render(e) for e in [23.75, 24.0, 24.5, 25.0, 25.5, 26.0, 26.5, 27.0, 27.2]]
json.dump(levels, open('/home/claude/om/out/web_levels.json', 'w'))

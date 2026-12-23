"""Milky Way + Magellanic Clouds particle model (MW: 4-arm log spiral, pitch 12 deg, matched to
Reid et al. 2019 arm radii at the Sun's azimuth; R0=8.15 kpc; bar 4.5 kpc at 28 deg) and
M31/M33 particle models at catalog positions/orientations. Output ENU (relative to Sun) in kpc."""
import numpy as np, json, math
rng = np.random.default_rng(20260615)
sc = json.load(open('/home/claude/context-climate/public/orders-of-magnitude/scene.json')); B = np.array(sc['basis'])
AG = np.array([[-0.0548755604, -0.8734370902, -0.4838350155],
               [ 0.4941094279, -0.4448296300,  0.7469822445],
               [-0.8676661490, -0.1980763734,  0.4559837762]])   # eq -> gal
G2ENU = B @ AG.T          # gal (helio, x->GC) -> ENU
R0, Z0 = 8.15, 0.0208
def gc_to_helio(g):       # galactocentric (x toward GC from Sun-side convention: Sun at (-R0,0,Z0)) -> heliocentric gal
    return g + np.array([R0, 0, -Z0])
P = []   # (x,y,z galactocentric kpc, type, weight)
def add(x, y, z, t, w):
    P.append(np.column_stack([x, y, z, np.full(len(x), t), w]))
def wob(th, seed, amp):        # slow radial wander so arms are not perfect spirals
    r = np.random.default_rng(seed); out = np.zeros_like(th)
    for kk in range(1, 6): out += r.normal(0, amp / kk) * np.sin(kk * 0.9 * th + r.uniform(0, 6.28))
    return out
# old disk: smooth exponential light, a little thicker toward the centre
n = 150000
R = rng.gamma(2.0, 2.6, n) * 0.55 + rng.exponential(2.8, n) * 0.45; R = R[R < 17]; n = len(R)
th = rng.uniform(0, 2*np.pi, n); z = np.arctanh(rng.uniform(-0.97, 0.97, n)) * 0.3 * (0.42 + 0.25*np.exp(-R/3.0))
add(R*np.cos(th), R*np.sin(th), z, 0, rng.uniform(0.45, 1.0, n) * np.clip(1.25 - R/22, 0.5, 1.2))
# arms: log spirals pitch 13 deg; radii at the Sun's azimuth (theta = pi) from Reid et al. 2019:
# Perseus 10.1, Sagittarius-Carina 7.0, Scutum-Centaurus 5.1, Norma 4.3 kpc; azimuthal extents limited.
# Each arm = a broad faint envelope + a narrower ridge + star-forming clumps + pink H II knots + a dust lane inside the ridge.
k = math.tan(math.radians(13.0))
ARMS = [(10.1, 330, 1.0), (5.1, 350, 1.0), (7.0, 240, 0.6), (4.3, 220, 0.5)]
for ai, (R_sun, ext, strength) in enumerate(ARMS):
    t_start = np.pi - math.log(R_sun / 3.4) / k; t_end = t_start + math.radians(ext)
    def Rof(t, ai=ai, t_start=t_start): return 3.4 * np.exp((t - t_start) * k) * (1 + wob(t, 40 + ai, 0.035))
    def fadeof(t, t_start=t_start, t_end=t_end): return np.clip((t_end - t) / 1.1, 0.0, 1) * np.clip((t - t_start) / 0.25, 0.25, 1)
    # along-arm brightness: patchy
    def patch(t, ai=ai): return np.clip(0.75 + 0.9 * wob(t * 6.0, 70 + ai, 0.45), 0.15, 1.8)
    m = int(30000 * strength); th = t_start + rng.uniform(0, 1, m) ** 0.85 * (t_end - t_start); Rr = Rof(th)
    add((Rr + rng.normal(0, 0.42 + 0.05*Rr, m))*np.cos(th), (Rr + rng.normal(0, 0.42 + 0.05*Rr, m))*np.sin(th), rng.normal(0, 0.09, m), 1, rng.uniform(0.25, 0.6, m) * fadeof(th))
    m = int(20000 * strength); th = t_start + rng.uniform(0, 1, m) ** 0.85 * (t_end - t_start); Rr = Rof(th) + rng.normal(0, 0.13 + 0.02*Rof(th), m)
    add(Rr*np.cos(th), Rr*np.sin(th), rng.normal(0, 0.06, m), 1, np.clip(rng.uniform(0.4, 0.9, m) * fadeof(th) * patch(th), 0, 1))
    # clumps: OB associations 60-250 pc across
    nc = int(120 * strength); tc = t_start + rng.uniform(0, 1, nc) ** 0.9 * (t_end - t_start)
    for t0 in tc:
        if rng.uniform() > patch(np.array([t0]))[0] * 0.8: continue
        R0c = Rof(np.array([t0]))[0] + rng.normal(0, 0.12); sz = rng.uniform(0.08, 0.38); mm = int(rng.uniform(60, 240))
        x0, y0 = R0c*math.cos(t0), R0c*math.sin(t0); f = float(fadeof(np.array([t0]))[0])
        add(x0 + rng.normal(0, sz, mm), y0 + rng.normal(0, sz, mm), rng.normal(0, 0.04, mm), 1, rng.uniform(0.2, 0.5, mm) * f)
        if rng.uniform() < 0.55:
            hh = int(mm * 0.22) + 4; add(x0 + rng.normal(0, sz*0.45, hh), y0 + rng.normal(0, sz*0.45, hh), rng.normal(0, 0.03, hh), 2, rng.uniform(0.35, 0.7, hh) * f)
    # dust lane just inside the ridge, with feathery offshoots
    d = int(13000 * strength); th3 = t_start + rng.uniform(0, 1, d) * (t_end - t_start); R3 = Rof(th3) * 0.955 + rng.normal(0, 0.11 + 0.02*Rof(th3), d)
    add(R3*np.cos(th3), R3*np.sin(th3), rng.normal(0, 0.035, d), 3, rng.uniform(0.14, 0.34, d) * fadeof(th3))
    for _ in range(int(26 * strength)):
        t0 = rng.uniform(t_start, t_end); L = rng.uniform(0.08, 0.2); mm = 260
        tt = t0 + rng.uniform(0, L, mm); Rr = Rof(np.array([t0]))[0] * 0.955 * np.exp((tt - t0) * math.tan(math.radians(38))) + rng.normal(0, 0.13, mm)
        add(Rr*np.cos(tt), Rr*np.sin(tt), rng.normal(0, 0.03, mm), 3, rng.uniform(0.06, 0.16, mm) * float(fadeof(np.array([t0]))[0]))
# spurs and flocculent patches between the arms
for _ in range(110):
    R_c = rng.uniform(3.6, 14.0); t_c = rng.uniform(0, 2*np.pi); L = rng.uniform(0.2, 0.75); m = int(rng.uniform(150, 420))
    th = t_c + rng.uniform(-L/2, L/2, m); Rr = R_c * np.exp((th - t_c) * math.tan(math.radians(rng.uniform(16, 30)))) + rng.normal(0, 0.16, m)
    add(Rr*np.cos(th), Rr*np.sin(th), rng.normal(0, 0.06, m), 1, rng.uniform(0.2, 0.55, m) * np.clip(1.3 - R_c/14, 0.3, 1))
# Local (Orion) arm segment: R=8.6 at Sun's azimuth, pitch 11.4 deg, +-22 deg (a minor spur, kept faint)
kL = math.tan(math.radians(11.4)); m = 5000
th = np.pi + rng.normal(0, 0.2, m); Rr = 8.6*np.exp((th - np.pi)*kL) + rng.normal(0, 0.22, m)
add(Rr*np.cos(th), Rr*np.sin(th), rng.normal(0, 0.06, m), 1, rng.uniform(0.25, 0.55, m))
# bar + boxy bulge (near end toward +y, 28 deg from Sun-GC line)
m = 30000; ang = math.radians(180 - 28)
a = rng.normal(0, 1.7, m); b = rng.normal(0, 0.6, m); c = rng.normal(0, 0.38, m) * (1 + 0.35*np.abs(a)/1.7).clip(1, 1.6)
ok = np.abs(a) < 4.5; a, b, c = a[ok], b[ok], c[ok]
add(a*math.cos(ang) - b*math.sin(ang), a*math.sin(ang) + b*math.cos(ang), c, 4, rng.uniform(0.7, 1.0, len(a)))
m = 22000; r = rng.exponential(0.5, m); u = rng.normal(size=(m, 3)); u /= np.linalg.norm(u, axis=1)[:, None]
add(u[:, 0]*r, u[:, 1]*r, u[:, 2]*r*0.75, 4, rng.uniform(0.8, 1.0, m))
# dust near the centre: the inner lanes along the leading edges of the bar
m = 2600; a = rng.uniform(-3.4, 3.4, m); b = 0.34*np.sign(a) + rng.normal(0, 0.24, m)
add(a*math.cos(ang) - b*math.sin(ang), a*math.sin(ang) + b*math.cos(ang), rng.normal(0, 0.05, m), 3, rng.uniform(0.05, 0.14, m))
MW = np.vstack(P)
# keep the particle count near the original (frame time on Chromebooks): thin evenly, brighten to compensate
KEEP = 0.74; MW = MW[rng.uniform(size=len(MW)) < KEEP]; MW[:, 4] = np.clip(MW[:, 4] / KEEP, 0, 1)
helio = MW[:, :3] + np.array([R0, 0, -Z0])
def eq_unit(ra, dec):
    ra, dec = math.radians(ra), math.radians(dec); return np.array([math.cos(dec)*math.cos(ra), math.cos(dec)*math.sin(ra), math.sin(dec)])
def disk_galaxy(ra, dec, dist, inc, pa, Rd, n, bulge, typ, ring=None, Rmax=None):
    los = eq_unit(ra, dec)
    eN = np.array([-math.sin(math.radians(dec))*math.cos(math.radians(ra)), -math.sin(math.radians(dec))*math.sin(math.radians(ra)), math.cos(math.radians(dec))])
    eE = np.cross(eN, los) * -1  # east on sky
    eE = np.array([-math.sin(math.radians(ra)), math.cos(math.radians(ra)), 0.0])
    p = math.radians(pa); i = math.radians(inc)
    a = math.cos(p)*eN + math.sin(p)*eE; bsky = -math.sin(p)*eN + math.cos(p)*eE
    nrm = math.cos(i)*(-los) + math.sin(i)*bsky; c = np.cross(nrm, a); c /= np.linalg.norm(c)
    out = []
    R = rng.exponential(Rd, n); R = R[R < (Rmax or 6*Rd)]
    th = rng.uniform(0, 2*np.pi, len(R)); z = rng.normal(0, 0.06*Rd, len(R))
    pts = np.outer(R*np.cos(th), a) + np.outer(R*np.sin(th), c) + np.outer(z, nrm)
    out.append(np.column_stack([pts, np.full(len(R), typ), rng.uniform(0.5, 1.0, len(R))]))
    if ring:
        m = n // 4; Rr = ring + rng.normal(0, 0.5, m); th = rng.uniform(0, 2*np.pi, m)
        pts = np.outer(Rr*np.cos(th), a) + np.outer(Rr*np.sin(th), c)
        out.append(np.column_stack([pts, np.full(m, typ+1), rng.uniform(0.6, 1.0, m)]))
    m = int(n * bulge); r = rng.exponential(0.25*Rd, m); u = rng.normal(size=(m, 3)); u /= np.linalg.norm(u, axis=1)[:, None]
    out.append(np.column_stack([u*r[:, None], np.full(m, typ+2), rng.uniform(0.8, 1.0, m)]))
    O = np.vstack(out); O[:, :3] += los * dist
    return O
# Magellanic Clouds (positions equatorial -> stays in eq frame; convert MW helio gal -> eq for stacking)
helio_eq = (AG.T @ helio.T).T
mw_eq = np.column_stack([helio_eq, MW[:, 3:]])
LMC = disk_galaxy(80.894, -69.756, 49.6, 34.7, 170, 1.5, 9000, 0.25, 5)
SMC = disk_galaxy(13.187, -72.829, 62.4, 60, 45, 0.8, 3500, 0.4, 5)
LMC[:, 3] = 5; SMC[:, 3] = 5
setA = np.vstack([mw_eq, LMC, SMC])
M31 = disk_galaxy(10.6847, 41.2690, 765.0, 77.0, 38.0, 5.3, 26000, 0.35, 6, ring=10.0, Rmax=26)
M33 = disk_galaxy(23.4621, 30.6599, 840.0, 55.0, 22.5, 1.8, 9000, 0.12, 6, Rmax=9)
setB = np.vstack([M31, M33])
def save(S, name, lim):
    enu = (B @ S[:, :3].T).T
    q = np.clip(np.round(enu / lim * 32767), -32767, 32767).astype(np.int16)
    meta = np.column_stack([S[:, 3], np.round(S[:, 4]*255)]).astype(np.uint8)
    open(f'/home/claude/oom/gal/out/{name}.i16', 'wb').write(q.tobytes()); open(f'/home/claude/oom/gal/out/{name}.u8', 'wb').write(meta.tobytes())
    print(name, len(S), 'lim', lim, 'max', np.abs(enu).max())
save(setA, 'mw', 80.0)
save(setB, 'm31', 1000.0)
gc_enu = B @ (AG.T @ np.array([R0, 0, -Z0]))
json.dump({'gc_enu_kpc': gc_enu.tolist()}, open('/home/claude/oom/gal/out/mw_meta.json', 'w'))
print('GC dir ENU', gc_enu / np.linalg.norm(gc_enu))

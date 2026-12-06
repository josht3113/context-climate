"""Milky Way + Magellanic Clouds particle model (MW: 4-arm log spiral, pitch 12 deg, matched to
Reid et al. 2019 arm radii at the Sun's azimuth; R0=8.15 kpc; bar 4.5 kpc at 28 deg) and
M31/M33 particle models at catalog positions/orientations. Output ENU (relative to Sun) in kpc."""
import numpy as np, json, math
rng = np.random.default_rng(20260615)
sc = json.load(open('out/scene.json')); B = np.array(sc['basis'])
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
# old disk
n = 120000
R = rng.gamma(2.0, 2.6, n) * 0.62 + rng.exponential(2.6, n) * 0.38; R = R[R < 16]; n = len(R)
th = rng.uniform(0, 2*np.pi, n); z = np.arctanh(rng.uniform(-0.97, 0.97, n)) * 0.3 * 0.5
add(R*np.cos(th), R*np.sin(th), z, 0, rng.uniform(0.5, 1.0, n))
# arms: log spirals pitch 13 deg; radii at the Sun's azimuth (theta = pi) from Reid et al. 2019:
# Perseus 10.1, Sagittarius-Carina 7.0, Scutum-Centaurus 5.1, Norma 4.3 kpc; azimuthal extents limited
k = math.tan(math.radians(13.0))
ARMS = [(10.1, 330, 1.0), (5.1, 350, 1.0), (7.0, 240, 0.55), (4.3, 220, 0.5)]
for R_sun, ext, strength in ARMS:
    t_start = np.pi - math.log(R_sun / 3.4) / k; t_end = t_start + math.radians(ext)
    def Rof(t): return 3.4 * np.exp((t - t_start) * k)
    m = int(30000 * strength); u = rng.uniform(0, 1, m) ** 0.8
    th = t_start + u * (t_end - t_start); Rr = Rof(th); fade = np.clip((t_end - th) / 0.9, 0.15, 1)
    Rr = Rr + rng.normal(0, 0.16 + 0.035*Rr, m)
    add(Rr*np.cos(th), Rr*np.sin(th), rng.normal(0, 0.07, m), 1, rng.uniform(0.5, 1.0, m) * fade)
    h = int(3000 * strength); th2 = t_start + rng.uniform(0, 1, h) * (t_end - t_start); R2 = Rof(th2) + rng.normal(0, 0.1 + 0.02*Rof(th2), h)
    add(R2*np.cos(th2), R2*np.sin(th2), rng.normal(0, 0.04, h), 2, rng.uniform(0.6, 1.0, h))
    d = int(15000 * strength); th3 = t_start + rng.uniform(0, 1, d) * (t_end - t_start); R3 = Rof(th3) * 0.96 + rng.normal(0, 0.06 + 0.012*Rof(th3), d)
    add(R3*np.cos(th3), R3*np.sin(th3), rng.normal(0, 0.035, d), 3, rng.uniform(0.6, 1.0, d))
# spurs: short flocculent segments between arms
for _ in range(70):
    R_c = rng.uniform(4.0, 13.0); t_c = rng.uniform(0, 2*np.pi); L = rng.uniform(0.3, 0.8); m = 500
    th = t_c + rng.uniform(-L/2, L/2, m); Rr = R_c * np.exp((th - t_c) * math.tan(math.radians(25))) + rng.normal(0, 0.12, m)
    add(Rr*np.cos(th), Rr*np.sin(th), rng.normal(0, 0.06, m), 1, rng.uniform(0.3, 0.7, m))
# Local (Orion) arm segment: R=8.6 at Sun's azimuth, pitch 11.4 deg, +-22 deg
kL = math.tan(math.radians(11.4)); m = 9000
th = rng.uniform(np.pi - 0.38, np.pi + 0.38, m); Rr = 8.6*np.exp((th - np.pi)*kL) + rng.normal(0, 0.15, m)
add(Rr*np.cos(th), Rr*np.sin(th), rng.normal(0, 0.06, m), 1, rng.uniform(0.5, 0.9, m))
# bar + bulge (near end toward +y, 28 deg from Sun-GC line)
m = 26000; ang = math.radians(180 - 28)    # Sun is at theta=pi; near end of bar points toward Sun side at +y
a = rng.normal(0, 1.6, m); b = rng.normal(0, 0.55, m); c = rng.normal(0, 0.35, m)
ok = np.abs(a) < 4.5; a, b, c = a[ok], b[ok], c[ok]
add(a*math.cos(ang) - b*math.sin(ang), a*math.sin(ang) + b*math.cos(ang), c, 4, rng.uniform(0.7, 1.0, len(a)))
m = 14000; r = rng.exponential(0.45, m); u = rng.normal(size=(m, 3)); u /= np.linalg.norm(u, axis=1)[:, None]
add(u[:, 0]*r, u[:, 1]*r, u[:, 2]*r*0.7, 4, rng.uniform(0.8, 1.0, m))
MW = np.vstack(P)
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
    open(f'out/{name}.i16', 'wb').write(q.tobytes()); open(f'out/{name}.u8', 'wb').write(meta.tobytes())
    print(name, len(S), 'lim', lim, 'max', np.abs(enu).max())
save(setA, 'mw', 80.0)
save(setB, 'm31', 1000.0)
gc_enu = B @ (AG.T @ np.array([R0, 0, -Z0]))
json.dump({'gc_enu_kpc': gc_enu.tolist()}, open('out/mw_meta.json', 'w'))
print('GC dir ENU', gc_enu / np.linalg.norm(gc_enu))

"""Fixed-moment geometry for Orders of Magnitude: ENU basis at the court, bodies, orbits.
Positions relative to the court, meters, in ENU (x=east, y=north, z=up)."""
import ephem, math, json, numpy as np, datetime as dt, os, sys
LAT, LON = 40.8381611, -73.6306472
T_UTC = dt.datetime(2026, 6, 15, 18, 30, 0)
AU = 1.495978707e11
obs = ephem.Observer(); obs.lat = str(LAT); obs.lon = str(LON); obs.elevation = 50; obs.pressure = 0
obs.date = ephem.Date(T_UTC)
def unit(ra, dec):
    return np.array([math.cos(dec)*math.cos(ra), math.cos(dec)*math.sin(ra), math.sin(dec)])
# zenith and pole of date -> J2000
lst = obs.sidereal_time()
z_now = ephem.Equatorial(lst, obs.lat, epoch=obs.date); z2k = ephem.Equatorial(z_now, epoch=ephem.J2000)
p_now = ephem.Equatorial(0, math.pi/2 - 1e-9, epoch=obs.date); p2k = ephem.Equatorial(p_now, epoch=ephem.J2000)
U = unit(z2k.ra, z2k.dec); P = unit(p2k.ra, p2k.dec)
N = P - U*np.dot(P, U); N /= np.linalg.norm(N); E = np.cross(N, U)
B = np.vstack([E, N, U])            # rows: equatorial J2000 -> ENU
def enu(v): return (B @ np.asarray(v).T).T

# Horizons override (topocentric ICRF km) if available
HZ = {}
hzdir = sys.argv[1] if len(sys.argv) > 1 else None
def read_hz(cmd):
    if not hzdir: return None
    p = os.path.join(hzdir, f'hz_{cmd}.txt')
    if not os.path.exists(p): return None
    t = open(p).read()
    if '$$SOE' not in t: return None
    row = t.split('$$SOE')[1].split('$$EOE')[0].strip().splitlines()[0].split(',')
    return np.array([float(row[2]), float(row[3]), float(row[4])]) * 1000.0
bodies = {}
for nm, cls, cmd, R in [('Sun', ephem.Sun, '10', 6.957e8), ('Moon', ephem.Moon, '301', 1.7374e6), ('Mercury', ephem.Mercury, '199', 2.4397e6),
                        ('Venus', ephem.Venus, '299', 6.0518e6), ('Mars', ephem.Mars, '499', 3.3895e6), ('Jupiter', ephem.Jupiter, '599', 6.9911e7),
                        ('Saturn', ephem.Saturn, '699', 5.8232e7), ('Uranus', ephem.Uranus, '799', 2.5362e7), ('Neptune', ephem.Neptune, '899', 2.4622e7)]:
    b = cls(obs)
    dist = b.earth_distance * AU
    if nm == 'Moon':   # topocentric distance from ephem's angular size isn't exposed; correct geocentric by parallax
        geo = ephem.Moon(); geo.compute(obs.date)
        dist = geo.earth_distance * AU
        v = unit(b.a_ra, b.a_dec)
        # topocentric = geocentric - observer; observer approx R_e*U
        g = unit(geo.a_ra, geo.a_dec) * dist
        vec = g - 6.369e6 * U
    else:
        vec = unit(b.a_ra, b.a_dec) * dist
    src = 'ephem'
    h = read_hz(cmd)
    if h is not None: vec, src = h, 'horizons'
    bodies[nm] = {'p': enu(vec).tolist(), 'r': R, 'src': src}
for nm, cmd in [('Voyager 1', '-31'), ('Voyager 2', '-32'), ('New Horizons', '-98')]:
    h = read_hz(cmd)
    if h is not None: bodies[nm] = {'p': enu(h).tolist(), 'r': 0, 'src': 'horizons'}
sun_enu = np.array(bodies['Sun']['p'])
# orbits: heliocentric ecliptic samples -> equatorial -> relative to court
eps = math.radians(23.4392911)
def ecl2eq(v):
    x, y, z = v; return np.array([x, y*math.cos(eps) - z*math.sin(eps), y*math.sin(eps) + z*math.cos(eps)])
orbits = {}
periods = {'Mercury': 87.97, 'Venus': 224.7, 'Earth': 365.256, 'Mars': 686.98, 'Jupiter': 4332.6, 'Saturn': 10759, 'Uranus': 30687, 'Neptune': 60190}
for nm, P_ in periods.items():
    pts = []
    for k in range(361):
        d = ephem.Date(obs.date + P_ * k / 360.0)
        s_ = ephem.Sun(d); sv = unit(s_.a_ra, s_.a_dec) * s_.earth_distance * AU
        if nm == 'Earth': v = -sv
        else:
            b = getattr(ephem, nm)(d); v = unit(b.a_ra, b.a_dec) * b.earth_distance * AU - sv
        pts.append(enu(v) + sun_enu)
    orbits[nm] = np.round(np.array(pts), -3).tolist()
# Moon orbit: geocentric over 27.32 days, relative to Earth centre
earth_c = -6.369e6 * np.array([0, 0, 1.0])
mo = []
for k in range(181):
    d = ephem.Date(obs.date + 27.3217 * k / 180.0); m = ephem.Moon(d)
    mo.append(enu(unit(m.a_ra, m.a_dec) * m.earth_distance * AU) + earth_c)
orbits['Moon'] = np.round(np.array(mo), -2).tolist()
# check: Earth orbit sample 0 should be ~ Earth centre
print('earth orbit[0] vs earth centre (m):', np.linalg.norm(np.array(orbits['Earth'][0]) - earth_c))
moon = ephem.Moon(obs)
mp = np.array(bodies['Moon']['p']); xb = (earth_c - mp); xb /= np.linalg.norm(xb)
zb = enu(np.array([0, -math.sin(eps), math.cos(eps)])); zb = zb - xb*np.dot(zb, xb); zb /= np.linalg.norm(zb)
yb = np.cross(zb, xb)
moon_frame = {'x': xb.tolist(), 'y': yb.tolist(), 'z': zb.tolist()}
scene = {'lat': LAT, 'lon': LON, 'utc': T_UTC.isoformat() + 'Z', 'basis': B.tolist(), 'bodies': bodies, 'orbits': orbits,
         'moon_lib': [float(moon.libration_lat), float(moon.libration_long)], 'moon_phase': moon.phase, 'moon_frame': moon_frame}
json.dump(scene, open('/home/claude/om/out/scene.json', 'w'))
for nm, b in bodies.items():
    p = np.array(b['p']); d = np.linalg.norm(p); za = math.degrees(math.acos(p[2]/d))
    print(f"{nm:12s} d={d:.4e} ZA={za:5.1f} E={p[0]:+.3e} N={p[1]:+.3e} U={p[2]:+.3e} {b['src']}")

#!/usr/bin/env python3
"""Tornado Climatology — build public/tornado-climatology.json.

Inputs : public/tornado-tracks.json (SPC), public/states-500k.geojson (Census),
         data/tornado/era5_{d2m,u250,v250}.bin (ERA5 1991-2020 monthly means; scripts/tor_fetch.py)
Method : climatology window 1995..latest year, tornadoes rated EF1 or stronger (F1 before Feb 2007).
         "Tornado day" at a grid point = a day with at least one such tornado track within 25 miles.
         Grid 0.5 deg, 125-66 W, 24-50 N, south first. Counts per 100 years, Gaussian smoothed (sigma 65 km).
Numpy only (runs in the Tornado data workflow).
"""
import base64, json, math, os, sys
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
P = lambda *a: os.path.join(ROOT, *a)
Y0 = 1995
LON0, LAT0, D = -125.0, 24.0, 0.5
NX, NY = 119, 53
R_MI = 25.0
R_KM = R_MI * 1.609344
MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
MSTART = [sum(MDAYS[:i]) for i in range(12)]
REGIONS = [
    ("splains", "Southern Plains", ["TX", "OK", "KS"]),
    ("nplains", "Northern Plains", ["NE", "SD", "ND", "MN", "IA"]),
    ("midwest", "Midwest", ["MO", "IL", "IN", "OH", "MI", "WI", "KY"]),
    ("southeast", "Southeast", ["AR", "LA", "MS", "AL", "TN", "GA", "FL", "SC", "NC"]),
    ("northeast", "Northeast", ["VA", "WV", "MD", "DE", "DC", "PA", "NJ", "NY", "CT", "RI", "MA", "VT", "NH", "ME"]),
    ("west", "West", ["WA", "OR", "CA", "NV", "ID", "MT", "WY", "UT", "CO", "AZ", "NM"]),
]
REG_OF = {s: i for i, (_, _, ss) in enumerate(REGIONS) for s in ss}


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def doy_of(mo, dy):
    if mo == 2 and dy == 29: dy = 28
    return MSTART[mo - 1] + dy - 1


# ── tornadoes ────────────────────────────────────────────────────────────────
T = json.load(open(P("public", "tornado-tracks.json")))
Y1 = int(T["coverage_end"])
NYR = Y1 - Y0 + 1
rec = [r for r in T["records"] if r[5] in REG_OF and 24 <= r[12] <= 50 and -125 <= r[13] <= -66]
print("records", len(T["records"]), "CONUS", len(rec), "window", Y0, Y1)


def track_pts(r):
    """points every ~8 km along the straight start-end line (start only when the end point is not credible)"""
    la0, lo0, la1, lo1, ln = r[12], r[13], r[14], r[15], r[16]
    if not (24 <= la1 <= 50.5 and -125.5 <= lo1 <= -65.5): la1, lo1 = la0, lo0
    dk = math.hypot((la1 - la0) * 111.2, (lo1 - lo0) * 111.2 * math.cos(math.radians(la0)))
    if dk > 1.6 * ln * 1.609344 + 16: la1, lo1, dk = la0, lo0, 0.0
    n = max(1, int(math.ceil(dk / 8.0)))
    return [(la0 + (la1 - la0) * i / n, lo0 + (lo1 - lo0) * i / n) for i in range(n + 1)]


GLAT = LAT0 + np.arange(NY) * D
GLON = LON0 + np.arange(NX) * D


def cells_near(pts):
    out = set()
    for la, lo in pts:
        cy = (la - LAT0) / D; cx = (lo - LON0) / D
        ry = R_KM / 111.2 / D; rx = R_KM / (111.2 * math.cos(math.radians(la))) / D
        for y in range(max(0, int(math.ceil(cy - ry))), min(NY - 1, int(math.floor(cy + ry))) + 1):
            for x in range(max(0, int(math.ceil(cx - rx))), min(NX - 1, int(math.floor(cx + rx))) + 1):
                dy = (GLAT[y] - la) * 111.2; dx = (GLON[x] - lo) * 111.2 * math.cos(math.radians(la))
                if dx * dx + dy * dy <= R_KM * R_KM: out.add(y * NX + x)
    return out


def solar_hour(r):
    if r[4] < 0: return None
    return ((r[4] + 360 + r[13] * 4.0) % 1440) / 60.0      # CST -> UTC -> local mean solar time


def is_dark(r, h):
    d = doy_of(r[2], r[3]); dec = math.radians(23.44) * math.sin(2 * math.pi * (284 + d + 1) / 365.0)
    phi = math.radians(r[12]); H = math.radians(15 * (h - 12))
    return math.sin(phi) * math.sin(dec) + math.cos(phi) * math.cos(dec) * math.cos(H) < math.sin(math.radians(-0.833))


hit = np.zeros((NYR, 365, NX * NY), np.bool_)
hourN = np.zeros((24, NX * NY), np.float32)
daily_all = np.zeros(365); daily_e1 = np.zeros(365)
reg_day = np.zeros((6, 365))
reg_hour = np.zeros((7, 24)); reg_dark = np.zeros((7, 2))
for r in rec:
    if not (Y0 <= r[1] <= Y1): continue
    d = doy_of(r[2], r[3]); daily_all[d] += 1
    if r[6] < 1: continue
    daily_e1[d] += 1; rg = REG_OF[r[5]]; reg_day[rg, d] += 1
    cs = list(cells_near(track_pts(r)))
    hit[r[1] - Y0, d, cs] = True
    h = solar_hour(r)
    if h is not None:
        hb = int(h) % 24; hourN[hb, cs] += 1
        for k in (rg, 6): reg_hour[k, hb] += 1; reg_dark[k, 1] += 1; reg_dark[k, 0] += is_dark(r, h)
days = hit.sum(0).astype(np.float32)                      # (365, cells) number of years with a tornado day


def gauss(a2, sig_km=65.0):
    def k1(sig):
        r = int(math.ceil(3 * sig)); x = np.arange(-r, r + 1); k = np.exp(-0.5 * (x / sig) ** 2); return k / k.sum()
    ky = k1(sig_km / 111.2 / D); kx = k1(sig_km / (111.2 * math.cos(math.radians(37.0))) / D)
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, len(ky) // 2, mode="edge"), ky, "valid"), 0, a2)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, len(kx) // 2, mode="edge"), kx, "valid"), 1, a)


def win_days(s, n):
    return [(s + i) % 365 for i in range(n)]


frames, F = [], []
for m in range(12):
    for off in (0, 10, 20):
        s = MSTART[m] + off; n = MDAYS[m] if off == 0 else 30
        w = win_days(s, n); e = w[-1]
        frames.append({"s": s, "e": e, "n": n, "snap": off == 0})
        F.append(gauss((days[w].sum(0) / NYR * 100).reshape(NY, NX)))
F = np.array(F)
ANN = gauss((days.sum(0) / NYR * 100).reshape(NY, NX))
H3 = np.array([gauss(((hourN[(h - 1) % 24] + hourN[h] + hourN[(h + 1) % 24]) / NYR * 100).reshape(NY, NX)) for h in range(24)])


def pack(a, vmax=None):
    vmax = float(vmax or a.max()); return {"vmax": round(vmax, 3), "b64": b64(np.clip(np.round(a / vmax * 254), 0, 254).astype(np.uint8))}


def smooth_circ(v, half):
    k = np.concatenate([np.arange(1, half + 2), np.arange(half, 0, -1)]).astype(float); k /= k.sum()
    return np.convolve(np.concatenate([v[-half:], v, v[:half]]), k, "valid")


# ── states: simplified polygons, region of each grid cell ───────────────────
def dp(pts, tol):
    if len(pts) < 3: return pts
    keep = np.zeros(len(pts), bool); keep[0] = keep[-1] = True; stack = [(0, len(pts) - 1)]; A = np.asarray(pts)
    while stack:
        i, j = stack.pop()
        if j <= i + 1: continue
        a, b = A[i], A[j]; seg = b - a; L = math.hypot(*seg) or 1e-12; q = A[i + 1:j]
        dist = np.abs(seg[0] * (q[:, 1] - a[1]) - seg[1] * (q[:, 0] - a[0])) / L
        k = int(dist.argmax())
        if dist[k] > tol: keep[i + 1 + k] = True; stack += [(i, i + 1 + k), (i + 1 + k, j)]
    return A[keep].tolist()


def ring_area(r):
    a = np.asarray(r); return abs(float(np.sum(a[:-1, 0] * a[1:, 1] - a[1:, 0] * a[:-1, 1]))) / 2


def in_ring(ring, X, Y):
    a = np.asarray(ring); inside = np.zeros(X.shape, bool)
    for (x0, y0), (x1, y1) in zip(a[:-1], a[1:]):
        if y0 == y1: continue
        c = ((y0 > Y) != (y1 > Y)) & (X < (x1 - x0) * (Y - y0) / (y1 - y0) + x0); inside ^= c
    return inside


G = json.load(open(P("public", "states-500k.geojson")))
GX, GY = np.meshgrid(GLON, GLAT)
cell_state = np.full((NY, NX), -1, np.int16)
states = []
for f in G["features"]:
    ab = f["properties"]["STUSPS"]
    if ab not in REG_OF: continue
    polys = f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]]
    out = []; si = len(states)
    for poly in polys:
        outer = poly[0]
        if ring_area(outer) < 0.02: continue
        cell_state[in_ring(outer, GX, GY)] = si
        o = np.asarray(outer); far = int(np.argmax(np.hypot(*(o - o[0]).T)))
        s = dp(outer[:far + 1], 0.02); s = s + dp(outer[far:], 0.02)[1:]
        if len(s) >= 4:
            q = np.round(np.asarray(s) * 100).astype(int); d = np.diff(q, axis=0, prepend=np.zeros((1, 2), int)); out.append(d.flatten().tolist())
    states.append({"a": ab, "n": f["properties"]["NAME"], "r": REG_OF[ab], "p": out})
print("states", len(states), "points", sum(len(p) // 2 for s in states for p in s["p"]))
cell_reg = np.array([[states[c]["r"] if c >= 0 else -1 for c in row] for row in cell_state])

# ── per-frame statistics ────────────────────────────────────────────────────
land = cell_state >= 0
peaks, reg_share, n_per_year = [], [], []
for fi, fr in enumerate(frames):
    w = win_days(fr["s"], fr["n"])
    a = np.where(land, F[fi], -1); k = int(a.argmax()); y, x = divmod(k, NX)
    peaks.append({"lo": float(GLON[x]), "la": float(GLAT[y]), "s": int(cell_state[y, x]), "v": round(float(F[fi][y, x]), 1)})
    rs = reg_day[:, w].sum(1); reg_share.append([round(float(v), 1) for v in rs]); n_per_year.append(round(float(rs.sum() / NYR), 1))

out = {
    "years": {"clim": [Y0, Y1], "all": [int(T["coverage_start"]), Y1]},
    "radius_mi": R_MI, "min_rating": 1,
    "grid": {"lon0": LON0, "lat0": LAT0, "d": D, "nx": NX, "ny": NY},
    "frames": frames, "days": pack(F), "annual": pack(ANN), "hour": pack(H3),
    "land": b64(land.astype(np.uint8)),
    "peaks": peaks,
    "regions": {"order": [r[0] for r in REGIONS], "names": [r[1] for r in REGIONS], "states": [r[2] for r in REGIONS],
                "count": reg_share, "n": n_per_year},
    "states": states,
    "daily": {"all": [round(float(v), 3) for v in smooth_circ(daily_all / NYR, 7)],
              "ef1": [round(float(v), 3) for v in smooth_circ(daily_e1 / NYR, 7)]},
    "hourly": {"share": [[round(float(v), 4) for v in (reg_hour[k] / max(1, reg_hour[k].sum()))] for k in range(7)],
               "dark": [round(float(reg_dark[k, 0] / max(1, reg_dark[k, 1])), 4) for k in range(7)],
               "n": [int(reg_dark[k, 1]) for k in range(7)]},
    "src": {"tornado": "NOAA/NWS Storm Prediction Center severe weather database (" + T.get("source_file", "actual tornadoes") + ")",
            "states": "U.S. Census Bureau 1:500k"},
}

# ── ERA5 overlays ───────────────────────────────────────────────────────────
ed = P("data", "tornado")
if os.path.exists(os.path.join(ed, "era5_d2m.bin")):
    M = json.load(open(os.path.join(ed, "manifest.json")))
    def rd(n):
        f = M["fields"][n]; a = np.fromfile(os.path.join(ed, f["file"]), np.int16).reshape(f["shape"]).astype(float) / 100
        lat = np.linspace(f["lat0"], f["lat1"], f["shape"][1]); lon = np.linspace(f["lon0"], f["lon1"], f["shape"][2]); return a, lat, lon
    d2, la, lo = rd("d2m")
    iy = [int(np.argmin(np.abs(la - v))) for v in GLAT]; ix = [int(np.argmin(np.abs(lo - v))) for v in GLON]
    dew = d2[:, iy][:, :, ix]                                         # (12, NY, NX) deg C, south first
    dew_s = np.array([gauss(dew[m], 45.0) for m in range(12)])        # lightly smoothed copy for the contour lines
    out["dew"] = {"offset": -30.0, "scale": 0.25, "b64": b64(np.clip(np.round((dew_s + 30) / 0.25), 0, 254).astype(np.uint8)),
                  "region": [[round(float(dew[m][cell_reg == k].mean()), 2) for k in range(6)] for m in range(12)]}
    u, la, lo = rd("u"); v, _, _ = rd("v"); spd = np.hypot(u, v)
    # jet axis: ridge of the mean 250 hPa wind speed, followed west and east from the strongest point over the central US
    jl = np.arange(-128.0, -61.9, 2.0); jet_lat, jet_spd = [], []
    band = (la >= 22) & (la <= 54); lb = la[band]; dl = abs(lb[1] - lb[0])
    cols = lambda m: np.array([spd[m][band][:, max(0, j - 2):j + 3].mean(1) for j in [int(np.argmin(np.abs(lo - L))) for L in jl]])   # (nlon, nlat)
    for m in range(12):
        C = cols(m); core = (jl >= -105) & (jl <= -75); inner = (lb >= 26) & (lb <= 52)
        sub = np.where(core[:, None] & inner[None, :], C, -1); i0, k0 = np.unravel_index(int(sub.argmax()), sub.shape)
        ks = np.zeros(len(jl), int); ks[i0] = k0
        w = int(round(3.0 / dl))
        for rng in (range(i0 + 1, len(jl)), range(i0 - 1, -1, -1)):
            k = k0
            for i in rng:                                   # strongest local maximum within 3 deg; none -> hold the latitude
                c = C[i]; best = None
                for q in range(max(1, k - w), min(len(lb) - 1, k + w + 1)):
                    if c[q] >= c[q - 1] and c[q] >= c[q + 1] and (best is None or c[q] > c[best]): best = q
                if best is not None: k = best
                ks[i] = k
        row_lat, row_spd = [], []
        for i, k in enumerate(ks):
            col = C[i]; off = 0.0
            if 0 < k < len(col) - 1:
                den = col[k - 1] - 2 * col[k] + col[k + 1]
                if den < 0: off = max(-1, min(1, 0.5 * (col[k - 1] - col[k + 1]) / den))
            row_lat.append(float(lb[k] - off * dl)); row_spd.append(float(col[k]))
        ker = np.array([1, 2, 3, 2, 1.0]); ker /= ker.sum()
        sm = lambda a: np.convolve(np.pad(np.array(a), 2, mode="edge"), ker, "valid")
        jet_lat.append([round(float(x), 2) for x in sm(row_lat)]); jet_spd.append([round(float(x), 1) for x in sm(row_spd)])
    # 2 deg wind grid for arrows / hover
    wy = np.arange(22.0, 54.1, 2.0); wx = np.arange(-128.0, -61.9, 2.0)
    iy = [int(np.argmin(np.abs(la - a))) for a in wy]; ix = [int(np.argmin(np.abs(lo - a))) for a in wx]
    out["jet"] = {"lon": jl.tolist(), "lat": jet_lat, "spd": jet_spd,
                  "wind": {"lon0": float(wx[0]), "lat0": float(wy[0]), "d": 2.0, "nx": len(wx), "ny": len(wy),
                           "u": b64(np.clip(np.round(u[:, iy][:, :, ix]), -127, 127).astype(np.int8)),
                           "v": b64(np.clip(np.round(v[:, iy][:, :, ix]), -127, 127).astype(np.int8))}}
    out["src"]["era5"] = M["source"] + ", " + M["period"] + " mean"
else:
    print("NOTE: no ERA5 files; overlays left out")

json.dump(out, open(P("public", "tornado-climatology.json"), "w"), separators=(",", ":"))
print("wrote tornado-climatology.json", os.path.getsize(P("public", "tornado-climatology.json")), "bytes")

# ── validation printout ─────────────────────────────────────────────────────
if "-v" in sys.argv:
    e1 = [r for r in rec if Y0 <= r[1] <= Y1 and r[6] >= 1]
    print("EF1+ per year", round(len(e1) / NYR, 1), " all per year", round(daily_all.sum() / NYR, 1))
    print("annual max tornado days/100yr", round(float(ANN.max()), 1), "at", divmod(int(ANN.argmax()), NX))
    for fi, fr in enumerate(frames):
        if fr["snap"]:
            p = peaks[fi]; print(fi // 3 + 1, "peak", p["v"], states[p["s"]]["n"], p["la"], p["lo"], "n/yr", n_per_year[fi],
                                  "share", [round(100 * v / max(1, sum(reg_share[fi]))) for v in reg_share[fi]])
    for k in range(7): print((REGIONS[k][1] if k < 6 else "US"), "peak hour", int(np.argmax(reg_hour[k])), "dark", out["hourly"]["dark"][k], "n", out["hourly"]["n"][k])
    print("daily peak EF1+", round(max(out["daily"]["ef1"]), 2), "on doy", int(np.argmax(out["daily"]["ef1"])))

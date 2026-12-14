#!/usr/bin/env python3
"""Sea & Land Breezes — 2D (x–z) hydrostatic Boussinesq sea/land-breeze model.

Clear, calm midsummer day at 40.8° N; coast at x = 0 (ocean x < 0, land x > 0).
  u_t = −adv(u) + f v − φ_x + (K u_z)_z + ν_h u_xx          φ_z = b = g θ'/θ0
  v_t = −adv(v) − f u + (K v_z)_z
  θ'_t = −adv(θ') − w Γθ + (K θ'_z)_z + surface heat flux
Rigid lid + closed sides → ∫u dz = 0 at every x, which fixes the surface pressure
φ_s(x) each step. w from continuity. Semi-Lagrangian advection, implicit
vertical mixing (convective boundary layer K by day, weak mixing at night).
Land surface: force-restore energy balance (sunlight, sky infrared, emitted
infrared, H, LE with a fixed daytime Bowen ratio). Water: SST with a ±0.3 °C cycle.

Runs 48 h from 6 AM; day 2 (midnight → midnight) is saved for the tool as
public/slb-model.bin (+ .json header): 10-min frames over x = −20…+40 km,
z = 0…2 km. Also runs a uniform-land and a uniform-ocean column for the
"All land" / "All ocean" chips.
"""
import json
import math
import sys

import numpy as np
from scipy.fft import dst, idst  # noqa: F401
from scipy.linalg import solve_banded
from scipy.ndimage import map_coordinates

# ---------------- constants ----------------
G, TH0, CP, RHO = 9.81, 300.0, 1005.0, 1.17
SB, K0 = 5.670e-8, 273.15
F = 2 * 7.292e-5 * math.sin(math.radians(40.8))
LAT, DECL, NOON = math.radians(40.8), math.radians(20.6), 12.97  # Jul 20, EDT
GAM_TH = 3.5e-3        # background dθ/dz (K/m)
TSST = 22.0            # sea-surface temperature (°C)
TD = 18.0              # dew point (°C), held fixed
T_DEEP = 21.0          # land deep-soil temperature (°C)
ALB, EMIS = 0.20, 0.95
BOWEN = 2.3            # daytime land H / LE
MU = math.sqrt(0.4 * 1.5e6)  # land thermal inertia, sandy soil (J m⁻² K⁻¹ s⁻½)
OMEGA = 2 * math.pi / 86400

# ---------------- grid ----------------
DX, DZ = 500.0, 50.0
X = np.arange(-240, 241) * DX
NX = X.size
NZ = 120
Z = (np.arange(NZ) + 0.5) * DZ
HTOP = NZ * DZ
DT = 10.0
LAND = X > 0
# smooth the coast over one cell so the forcing has no grid-scale jump
LANDF = 0.5 * (1 + np.tanh(X / 300.0))

esat = lambda t: 6.112 * np.exp(17.67 * t / (t + 243.5))  # noqa: E731
EA = esat(TD)


def sun(h):
    w = math.radians((h - NOON) * 15)
    s = math.sin(LAT) * math.sin(DECL) + math.cos(LAT) * math.cos(DECL) * math.cos(w)
    if s <= 0.005:
        return 0.0
    el = math.degrees(math.asin(s))
    am = 1 / (s + 0.50572 * (el + 6.07995) ** -1.6364)
    dni = 1361 * 0.70 ** (am ** 0.678)
    return dni * s + (0.115 * dni + 25) * s ** 0.85


def sky_ir(ta_c):
    tk = ta_c + K0
    return 1.24 * (EA / tk) ** (1 / 7) * SB * tk ** 4


# background potential temperature at the surface chosen so morning air ≈ 18 °C
TH_SURF = 20.5 + K0


def temp_c(thp, z):
    """actual air temperature (°C) from θ' at height z (dry adiabatic background)"""
    return TH_SURF + GAM_TH * z + thp - (G / CP) * z - K0


def tridiag_implicit(field, K_int, dt, src_bottom):
    """implicit vertical diffusion, all columns at once (Thomas algorithm over z).
    field (NZ, NX); K_int (NZ+1, NX) at interfaces with zero-flux ends; src_bottom (NX,) flux into the lowest cell."""
    a = K_int[1:NZ] * dt / DZ ** 2           # (NZ-1, NX)
    lo = np.zeros((NZ, NX)); up = np.zeros((NZ, NX)); di = np.ones((NZ, NX))
    di[:-1] += a; di[1:] += a; up[:-1] = -a; lo[1:] = -a
    d = field.copy(); d[0] = d[0] + src_bottom * dt / DZ
    cp = np.empty((NZ, NX)); dp = np.empty((NZ, NX))
    cp[0] = up[0] / di[0]; dp[0] = d[0] / di[0]
    for k in range(1, NZ):
        m = di[k] - lo[k] * cp[k - 1]
        cp[k] = up[k] / m; dp[k] = (d[k] - lo[k] * dp[k - 1]) / m
    out = np.empty((NZ, NX)); out[-1] = dp[-1]
    for k in range(NZ - 2, -1, -1):
        out[k] = dp[k] - cp[k] * out[k + 1]
    return out


ZI = np.arange(NZ + 1) * DZ


NUH = 300.0  # horizontal diffusion (m² s⁻¹)
NIGHT_X = 3.0  # enhancement of the land's night cooling of the air (shown on the canvas)


def lap_x(a):
    out = np.zeros_like(a)
    out[:, 1:-1] = (a[:, 2:] - 2 * a[:, 1:-1] + a[:, :-2]) / DX ** 2
    return out


def shapiro(a, w=0.08):
    """4th-order filter in x: removes the 2Δx mode a colocated grid cannot see, leaves fronts a few km wide alone"""
    out = a.copy()
    d4 = a[:, :-4] - 4 * a[:, 1:-3] + 6 * a[:, 2:-2] - 4 * a[:, 3:-1] + a[:, 4:]
    out[:, 2:-2] = a[:, 2:-2] - w / 16.0 * d4
    return out


def bl_K(thp, hflux):
    """eddy diffusivity at interfaces (NZ+1, NX). hflux: surface kinematic heat flux (K m/s)."""
    th = thp + GAM_TH * Z[:, None]
    exceed = th > (th[0] + 0.5)[None, :]
    k = np.where(exceed.any(0), exceed.argmax(0), NZ)
    h = np.maximum(100.0, k * DZ)
    wst = np.cbrt(G / TH0 * np.maximum(hflux, 0) * h)
    zz = ZI[:, None]
    conv = np.where(zz < h[None, :], 0.4 * 3.2 * wst[None, :] * zz * np.clip(1 - zz / h[None, :], 0, 1) ** 2, 0.0)
    stab = 0.5 + 5.0 * np.exp(-zz / 140.0)  # nocturnal boundary layer ~100–300 m
    K = np.where((hflux > 1e-4)[None, :], np.maximum(conv, 0.5), stab)
    K[0] = 0; K[NZ] = 0
    return K


def run(case, hours=48.0, save_from=18.0, save_dt=600.0, xsave=(-20, 50), zmax=2000.0, verbose=True):
    """case: 'coast' | 'land' | 'ocean'"""
    landf = LANDF if case == "coast" else (np.ones(NX) if case == "land" else np.zeros(NX))
    u = np.zeros((NZ, NX)); v = np.zeros((NZ, NX)); thp = np.zeros((NZ, NX))
    ts = np.full(NX, 20.5)  # land surface temperature (°C)
    nsteps = int(hours * 3600 / DT)
    xi0 = int(np.searchsorted(X, xsave[0] * 1000)); xi1 = int(np.searchsorted(X, xsave[1] * 1000)) + 1
    nzs = int(zmax / DZ)
    frames = []
    ii = np.arange(NX)[None, :].repeat(NZ, 0).astype(float)
    kk = np.arange(NZ)[:, None].repeat(NX, 1).astype(float)
    sponge_x = np.zeros(NX)
    edge = 40
    for j in range(edge):
        r = (edge - j) / edge
        sponge_x[j] = sponge_x[-1 - j] = r ** 2 / 1800.0
    sponge_z = np.where(Z > 3200, ((Z - 3200) / 2800) ** 2 / 400.0, 0.0)[:, None]
    RAY = 1 / (7 * 3600.0)  # weak Rayleigh friction (unresolved drag) on u, v
    for n in range(nsteps + 1):
        t = n * DT
        hour = (6.0 + t / 3600.0) % 24
        absolute_h = 6.0 + t / 3600.0
        # ---------- save (day 2: midnight → midnight, every save_dt) ----------
        n0 = int(save_from * 3600 / DT); every = int(save_dt / DT)
        if n >= n0 and (n - n0) % every == 0 and len(frames) <= int(86400 / save_dt):
            tw = TSST + 0.3 * math.sin(2 * math.pi * (hour - 10) / 24)
            frames.append({"h": (n - n0) * DT / 3600.0,
                           "u": u[:nzs, xi0:xi1].copy(), "w": wfield[:nzs, xi0:xi1].copy(), "v": v[:nzs, xi0:xi1].copy(),
                           "th": thp[:nzs, xi0:xi1].copy(),
                           "ts": np.where(landf[xi0:xi1] > 0.5, ts[xi0:xi1], tw),
                           "ps": (phis[xi0:xi1] * RHO / 100.0).copy()})
        if n == nsteps:
            break
        # ---------- surface ----------
        S = sun(hour)
        ta = temp_c(thp[0], Z[0])
        wspd = np.sqrt(u[0] ** 2 + v[0] ** 2) + 0.5
        unstable = ts > ta
        ra = np.where(unstable, 45.0 / (1 + 0.15 * wspd), 110.0 / (1 + 0.10 * wspd))
        H = RHO * CP * (ts - ta) / ra
        LE = np.where(H > 0, H / BOWEN, 0.0) * (S > 0)
        Rn = (1 - ALB) * S + EMIS * sky_ir(ta) - EMIS * SB * (ts + K0) ** 4
        dts = (2 * math.sqrt(math.pi * OMEGA) / MU) * (Rn - H - LE) - OMEGA * (ts - T_DEEP)
        ts = ts + DT * dts
        tw = TSST + 0.3 * math.sin(2 * math.pi * (hour - 10) / 24)
        ra_w = 150.0 / (1 + 0.1 * wspd)
        Hw = RHO * CP * (tw - ta) / ra_w
        H = np.where(H < 0, H * NIGHT_X, H)          # land's night cooling of the air, enhanced (tagged in the tool)
        Hs = landf * H + (1 - landf) * Hw           # W m⁻²
        hflux = Hs / (RHO * CP)                       # K m/s
        # ---------- dynamics ----------
        b = G * thp / TH0
        phib = np.cumsum(b, axis=0) * DZ - 0.5 * b * DZ  # ∫0^z b
        dphib = np.gradient(phib, DX, axis=1)
        Fu = F * v - dphib + NUH * lap_x(u)
        dphis = Fu.mean(axis=0)                       # rigid-lid constraint
        phis = np.cumsum(dphis) * DX
        phis -= phis.mean()
        u = u + DT * (Fu - dphis[None, :])
        v = v + DT * (-F * u + NUH * lap_x(v))
        thp = thp + DT * NUH * lap_x(thp)
        # continuity → w
        ux = np.gradient(u, DX, axis=1)
        wfield = -np.cumsum(ux, axis=0) * DZ + 0.5 * ux * DZ
        # semi-Lagrangian advection (departure points)
        di = ii - u * DT / DX
        dk = kk - wfield * DT / DZ
        coords = np.array([dk, di])
        u = map_coordinates(u, coords, order=1, mode="nearest")
        v = map_coordinates(v, coords, order=1, mode="nearest")
        thp = map_coordinates(thp, coords, order=1, mode="nearest")
        thp -= wfield * GAM_TH * DT                   # vertical advection of the background
        # mixing + surface fluxes
        K = bl_K(thp, hflux)
        drag = np.where(landf > 0.5, 0.010, 0.0015) * wspd
        thp = tridiag_implicit(thp, K, DT, hflux)
        u = tridiag_implicit(u, K, DT, np.zeros(NX))
        v = tridiag_implicit(v, K, DT, np.zeros(NX))
        u[0] /= (1 + DT * drag / DZ)
        v[0] /= (1 + DT * drag / DZ)
        # weak radiative cooling of the whole column, sponges
        thp -= DT * thp / (2.5 * 86400)
        for fld in (u, v):
            fld *= 1 / (1 + DT * (sponge_x[None, :] + sponge_z + RAY))
        thp *= 1 / (1 + DT * sponge_z)
        u = shapiro(u); v = shapiro(v); thp = shapiro(thp)
        if verbose and n % int(3 * 3600 / DT) == 0:
            ilnd = np.searchsorted(X, 8000)
            print(f"{case} t={absolute_h:5.1f}h hour={hour:4.1f} ts_land={ts[ilnd]:5.1f} ta_land={temp_c(thp[0, ilnd], Z[0]):5.1f}"
                  f" ta_sea={temp_c(thp[0, np.searchsorted(X, -8000)], Z[0]):5.1f} u(8km)={u[0, ilnd]:5.2f} "
                  f"wmax={wfield.max():5.2f} umin={u.min():5.2f}@{np.unravel_index(u.argmin(), u.shape)} umax={u.max():5.2f}@{np.unravel_index(u.argmax(), u.shape)} dps={(phis.max() - phis.min()) * RHO / 100:5.2f}mb", flush=True)
    return frames, X[xi0:xi1] / 1000.0, Z[:nzs]


def pack():
    """public/slb-model.bin + public/slb-model.json.
    coast: per 10-min frame, u, θ' and w on (z, x) as int8 (0.1 m/s, 0.1 K, 0.01 m/s); surface rows ts (int16, 0.01 °C),
    ps (int16, 0.001 mb), v0 (int8, 0.1 m/s). land/ocean: per frame θ' column (int8) + ts (int16)."""
    out = bytearray(); head = {}
    fr, xs, zs = run("coast", verbose=False)
    nf, nz, nx = len(fr), len(zs), len(xs)
    q8 = lambda a, s: np.clip(np.round(a / s), -127, 127).astype(np.int8).tobytes()  # noqa: E731
    q16 = lambda a, s: np.clip(np.round(a / s), -32767, 32767).astype("<i2").tobytes()  # noqa: E731
    head["coast"] = {"off": len(out), "nf": nf}
    for f in fr:
        out += q8(f["u"], 0.1); out += q8(f["th"], 0.1); out += q8(f["w"], 0.01)
        out += q16(f["ts"], 0.01); out += q16(f["ps"], 0.001); out += q8(f["v"][0], 0.1)
    for case in ("land", "ocean"):
        fr2, _, _ = run(case, verbose=False)
        head[case] = {"off": len(out), "nf": len(fr2)}
        mid = nx // 2
        for f in fr2:
            out += q8(f["th"][:, mid], 0.1); out += q16(np.array([f["ts"][mid]]), 0.01)
    open("public/slb-model.bin", "wb").write(bytes(out))
    head.update({"x_km": [float(xs[0]), float(xs[1] - xs[0]), nx], "z_m": [float(zs[0]), float(zs[1] - zs[0]), nz],
                 "dt_min": 10, "scale": {"u": 0.1, "th": 0.1, "w": 0.01, "ts": 0.01, "ps": 0.001, "v": 0.1},
                 "night_x": NIGHT_X, "th_surf_c": TH_SURF - K0, "gam_th": GAM_TH, "tsst": TSST, "dew_c": TD, "bytes": len(out),
                 "source": "2D hydrostatic sea-breeze model (scripts/slb_model.py), clear calm Jul 20, 40.8° N"})
    json.dump(head, open("public/slb-model.json", "w"), indent=1)
    print("packed", len(out), "bytes")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "pack":
        pack()
    else:
        case = sys.argv[1] if len(sys.argv) > 1 else "coast"
        frames, xs, zs = run(case)
        np.savez_compressed(f"/home/claude/slb_{case}.npz", **{k: np.array([f[k] for f in frames]) for k in frames[0]}, x=xs, z=zs)
        print("saved", len(frames), "frames")

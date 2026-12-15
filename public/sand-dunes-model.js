/* Sand Dunes & Cross-Bedding — dune model (ContextClimate)
 *
 * The minimal dune model (Kroy, Sauermann & Herrmann 2002; Sauermann et al. 2001):
 *  • wind shear stress over the sand surface from a linear perturbation of the
 *    turbulent boundary layer (Jackson & Hunt / Weng et al.), computed by FFT on
 *    the envelope surface (dune + separation zone):
 *        τ̂(k) = A · ( kx²/|k| + i·B·kx ) · ĥ(k)        τ̂y(k) = A · kx·ky/|k| · ĥ(k)
 *  • saturated sand flux q_s from the shear stress, with a wind threshold;
 *  • the flux adjusts to q_s over the saturation length ℓs (≈1 m), so the most
 *    erosion sits upwind of the crest;
 *  • flow separates at the brink: no transport in the separation zone (a shadow
 *    line falling at ≈14° from the brink); sand carried over the brink lands just
 *    past it;
 *  • avalanches: wherever the surface is steeper than 34° it slides to 33°.
 *  • mass conservation (Exner): ∂h/∂t = −∇·q  (q as bulk volume per m width).
 *  • vegetation (Durán & Herrmann 2006): cover ρ grows toward 1 where the surface
 *    is stable and dies where sand is buried or stripped faster than plants keep
 *    up; plants shelter the sand: τ_sand = τ / (1 + Γρ).
 *
 * Grid: periodic in x and y, wind along +x in the model frame (display rotation
 * gives the compass direction). Every deposited layer is stamped with the time it
 * landed, in a column store at half resolution plus a full-resolution section row,
 * so cross-beds, set boundaries and troughs are model output, not drawings.
 */
(function (root) {
  'use strict';

  // ── FFT (radix-2, in place) ─────────────────────────────────────────────
  function makeFFT(n) {
    const lev = Math.round(Math.log2(n)), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < lev; b++) r |= ((i >> b) & 1) << (lev - 1 - b); rev[i] = r; }
    return function (re, im, off, stride, inv) {
      for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { const a = off + i * stride, b = off + j * stride;
        let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = off + (i + j) * stride, b = a + half * stride;
          const c = cos[k], s = inv ? sin[k] : -sin[k];
          const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    };
  }

  const TAN_SEP = Math.tan(14 * Math.PI / 180);
  const TAN_STATIC = Math.tan(34 * Math.PI / 180), TAN_DYN = Math.tan(33 * Math.PI / 180);

  /* opts: nx, ny (powers of 2), dx (m), zMax (m), dzCol, dzSec, secRow
   *       Q0: saturated flux on flat sand at the reference wind (m²/yr, bulk)
   *       ls: saturation length (m)   A, B: shear constants   rt: threshold ratio (u*t/u*)² */
  function create(o) {
    const NX = o.nx, NY = o.ny, DX = o.dx || 0.5, N = NX * NY;
    const P = {
      A: o.A != null ? o.A : 3.2, B: o.B != null ? o.B : 0.5, ls: o.ls || 2.0, Q0: o.Q0 || 30, rt: o.rt != null ? o.rt : 0.42,
      gamma: 16, vegGrow: o.vegGrow || 0.4, vegHv: o.vegHv || 2.4, lateral: 0.35
    };
    const h = new Float64Array(N), g = new Float64Array(N);   // sand surface, non-erodible ground
    const env = new Float64Array(N), tau = new Float64Array(N), tauy = new Float64Array(N);
    const qs = new Float64Array(N), qx = new Float64Array(N), qy = new Float64Array(N), dh = new Float64Array(N);
    const rate = new Float64Array(N);        // smoothed dh/dt (m/yr), for display + plants
    const veg = new Float64Array(N);         // plant cover 0..1
    const shadow = new Uint8Array(N);
    const fx = makeFFT(NX), fy = makeFFT(NY);
    const re = new Float64Array(N), im = new Float64Array(N), re2 = new Float64Array(N), im2 = new Float64Array(N);
    const KX = new Float64Array(NX), KY = new Float64Array(NY);
    for (let i = 0; i < NX; i++) KX[i] = 2 * Math.PI * (i <= NX / 2 ? i : i - NX) / (NX * DX);
    for (let j = 0; j < NY; j++) KY[j] = 2 * Math.PI * (j <= NY / 2 ? j : j - NY) / (NY * DX);

    const secRow = o.secRow != null ? o.secRow : NY >> 1;

    const M = {
      NX, NY, DX, N, P, h, g, env, tau, tauy, qx, qy, rate, veg, shadow, t: 0, plants: false, supply: 0, wind: 1,
      secRow, avMoved: 0, clampGain: 0, shearEvery: o.shearEvery || 5, cap: o.cap || 0.04,
      lastDt: 0, steps: 0, dtHint: 0.002
    };

    function shear() {
      // envelope: dune plus the separation zone behind each brink (shadow falls at 14°)
      for (let j = 0; j < NY; j++) {
        const r = j * NX;
        // start the scan at the row minimum so the periodic scan is spun up
        let i0 = 0, mn = 1e9; for (let i = 0; i < NX; i++) if (h[r + i] < mn) { mn = h[r + i]; i0 = i; }
        let e = h[r + i0];
        for (let s = 0; s < NX; s++) { const i = (i0 + s) % NX, k = r + i;
          e = Math.max(h[k], e - DX * TAN_SEP); env[k] = e; shadow[k] = e > h[k] + 0.03 ? 1 : 0; }
      }
      // smooth the envelope's sharp corner at the brink (1-2-1 along x)
      for (let j = 0; j < NY; j++) { const r = j * NX; let p = env[r + NX - 1], c0 = env[r];
        for (let i = 0; i < NX; i++) { const nx_ = env[r + (i + 1) % NX], v = 0.25 * p + 0.5 * c0 + 0.25 * nx_; p = c0; c0 = nx_; re2[r + i] = v; } }
      let mean = 0; for (let k = 0; k < N; k++) mean += re2[k]; mean /= N;
      for (let k = 0; k < N; k++) { re[k] = re2[k] - mean; im[k] = 0; }
      for (let j = 0; j < NY; j++) fx(re, im, j * NX, 1, false);
      for (let i = 0; i < NX; i++) fy(re, im, i, NX, false);
      const A = P.A, B = P.B;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = j * NX + i, kx = KX[i], ky = KY[j], km = Math.hypot(kx, ky);
        if (km === 0) { re[k] = im[k] = 0; continue; }
        const hr = re[k], hi = im[k];
        const ar = A * kx * kx / km, ai = A * B * kx;               // τx multiplier (ar + i·ai)
        const by = A * kx * ky / km;                                // τy multiplier (real)
        // pack Z = Tx + i·Ty so one inverse transform gives τx (real part) and τy (imaginary part)
        const txr = ar * hr - ai * hi, txi = ar * hi + ai * hr, tyr = by * hr, tyi = by * hi;
        re[k] = txr - tyi; im[k] = txi + tyr;
      }
      for (let i = 0; i < NX; i++) fy(re, im, i, NX, true);
      for (let j = 0; j < NY; j++) fx(re, im, j * NX, 1, true);
      const nrm = 1 / N;
      for (let k = 0; k < N; k++) {
        let tx = 1 + re[k] * nrm, ty = im[k] * nrm;
        if (shadow[k]) { tx = 0; ty = 0; }
        if (M.plants) { const f = 1 / (1 + P.gamma * veg[k]); tx *= f; ty *= f; }
        tau[k] = Math.max(0, tx); tauy[k] = ty;
      }
    }

    // saturated flux from shear stress (τ in units of the flat-bed stress at the current wind)
    function satFlux() {
      const w = M.wind, rt = P.rt / w;           // wind factor w = (u*/u*_ref)²
      const qref = P.Q0 * Math.pow(w, 1.5) * (1 - rt) / (1 - P.rt);
      for (let k = 0; k < N; k++) {
        const t = tau[k], ex = t - rt;
        qs[k] = ex > 0 ? qref * ex * Math.sqrt(t) / (1 - rt) : 0;
      }
    }

    // flux relaxes toward q_s over ℓs along the wind; no pickup where the sand is gone
    function flux() {
      const a = Math.exp(-DX / P.ls);
      for (let j = 0; j < NY; j++) {
        const r = j * NX;
        let i0 = 0, mn = 1e18; for (let i = 0; i < NX; i++) if (qs[r + i] < mn) { mn = qs[r + i]; i0 = i; }
        let q = qs[r + i0];
        for (let pass = 0; pass < 2; pass++) for (let s = 0; s < NX; s++) {
          const i = (i0 + s) % NX, k = r + i;
          let qn = q * a + qs[k] * (1 - a);
          const cap = q + (h[k] - g[k]) * DX / M.dtHint;         // can't pick up more sand than is there
          if (qn > cap) qn = Math.max(q * a, cap);
          q = qn; qx[k] = q;
        }
      }
      // lateral component follows the shear direction plus a little downslope drift;
      // stored on faces j+½ (donor-limited so bare ground can't give up sand it doesn't have)
      const L = P.lateral;
      for (let j = 0; j < NY; j++) { const r = j * NX, jp = ((j + 1) % NY) * NX;
        for (let i = 0; i < NX; i++) { const k = r + i, kp = jp + i;
          const ta = tau[k], tb = tau[kp];
          const va = ta > 0.05 ? qx[k] * (tauy[k] / ta) : 0, vb = tb > 0.05 ? qx[kp] * (tauy[kp] / tb) : 0;
          const slope = (h[kp] - h[k]) / DX, qm = 0.5 * (qx[k] + qx[kp]);
          let F = 0.5 * (va + vb) - L * qm * slope;
          const donor = F > 0 ? k : kp, avail = (h[donor] - g[donor]) / 0.03;
          if (avail < 1) F *= Math.max(0, avail);
          qy[k] = F; } }
    }

    function avalanche() {
      // relax slopes steeper than 34° to 33° (4-neighbour, periodic); only rows/cols that still move
      const lim = TAN_STATIC * DX, rel = TAN_DYN * DX;
      for (let it = 0; it < 80; it++) {
        let moved = 0;
        for (let j = 0; j < NY; j++) { const r = j * NX, rp = ((j + 1) % NY) * NX, rm = ((j - 1 + NY) % NY) * NX;
          for (let i = 0; i < NX; i++) {
            const k = r + i, ip = i + 1 === NX ? 0 : i + 1, im_ = i === 0 ? NX - 1 : i - 1;
            let hk = h[k];
            let m = r + ip, d = hk - h[m];
            if (d > lim) { const mv = Math.min(0.5 * (d - rel), hk - g[k]); if (mv > 0) { hk -= mv; h[m] += mv; moved += mv; } }
            m = r + im_; d = hk - h[m];
            if (d > lim) { const mv = Math.min(0.5 * (d - rel), hk - g[k]); if (mv > 0) { hk -= mv; h[m] += mv; moved += mv; } }
            m = rp + i; d = hk - h[m];
            if (d > lim) { const mv = Math.min(0.5 * (d - rel), hk - g[k]); if (mv > 0) { hk -= mv; h[m] += mv; moved += mv; } }
            m = rm + i; d = hk - h[m];
            if (d > lim) { const mv = Math.min(0.5 * (d - rel), hk - g[k]); if (mv > 0) { hk -= mv; h[m] += mv; moved += mv; } }
            h[k] = hk;
          } }
        M.avMoved += moved;
        if (moved < 1e-4 * DX) break;
      }
    }

    const prevH = new Float64Array(N);
    // one step of dt years (adaptive sub-steps inside)
    function step(dtYr) {
      let left = dtYr;
      while (left > 1e-9) {
        if (M.steps % M.shearEvery === 0 || M.dirty) { shear(); satFlux(); M.dirty = false; }
        flux();
        let mx = 0;
        for (let j = 0; j < NY; j++) { const r = j * NX, jm = ((j - 1 + NY) % NY) * NX;
          for (let i = 0; i < NX; i++) { const k = r + i, km = r + (i - 1 + NX) % NX;
            const d = -(qx[k] - qx[km]) / DX - (qy[k] - qy[jm + i]) / DX;
            dh[k] = d; const a = Math.abs(d); if (a > mx) mx = a; } }
        let dt = Math.min(left, mx > 0 ? M.cap / mx : left);        // ≤ cap change per sub-step
        for (let k = 0; k < N; k++) prevH[k] = h[k];
        let gain = 0; for (let k = 0; k < N; k++) { let v = h[k] + dh[k] * dt; if (v < g[k]) { gain += g[k] - v; v = g[k]; } h[k] = v; } M.clampGain += gain;
        if (M.supply > 0) for (let k = 0; k < N; k++) h[k] += M.supply * dt;
        avalanche();
        const f = Math.min(1, dt / 0.25);
        for (let k = 0; k < N; k++) { const r_ = (h[k] - prevH[k]) / dt; rate[k] += (r_ - rate[k]) * f; }
        if (M.plants) {
          for (let k = 0; k < N; k++) {
            const r_ = Math.abs((h[k] - prevH[k]) / dt);
            const rr = Math.max(r_, Math.abs(rate[k]));
            let v = veg[k] + dt * (P.vegGrow * (1 - veg[k]) - rr / P.vegHv);
            veg[k] = v < 0 ? 0 : v > 1 ? 1 : v;
          }
        }
        M.t += dt; left -= dt; M.lastDt = dt; M.dtHint = Math.max(1e-5, dt); M.steps++;
      }
    }

    // ── shapes ──
    function clear() { h.fill(0); g.fill(0); veg.fill(0); rate.fill(0); M.t = 0; M.steps = 0; M.dirty = true; }
    // barchan-like heap (Gaussian, steepened by running) centred at (x, y) m
    function addHeap(x, y, H, R, Ry) {
      Ry = Ry || R;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        let ddx = i * DX - x, ddy = j * DX - y;
        const Lx = NX * DX, Ly = NY * DX; ddx -= Lx * Math.round(ddx / Lx); ddy -= Ly * Math.round(ddy / Ly);
        const v = H * Math.exp(-(ddx * ddx) / (2 * R * R) - (ddy * ddy) / (2 * Ry * Ry));
        h[j * NX + i] += v;
      }
    }
    function addSheet(z) { for (let k = 0; k < N; k++) h[k] += z; }
    function addRidges(n, H, seed) {    // transverse ridges with a little sinuosity
      let s = seed || 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const Lx = NX * DX, ph = [rnd(), rnd(), rnd()].map(v => v * 6.283);
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const y = j * DX, wav = 1.5 * Math.sin(2 * Math.PI * y / (NY * DX) + ph[0]) + 0.8 * Math.sin(4 * Math.PI * y / (NY * DX) + ph[1]);
        const x = i * DX - wav, u = ((x / Lx) * n) % 1;
        const p = u < 0 ? u + 1 : u;
        h[j * NX + i] += H * Math.max(0, Math.sin(Math.PI * p)) ** 2 * (1 + 0.08 * Math.sin(6 * Math.PI * y / (NY * DX) + ph[2]));
      }
    }

    // ── grid transforms for wind changes (the driver records history in the world frame) ──
    function remap(fn) {
      for (const f of [h, g, veg, rate]) { const c = f.slice(); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) f[j * NX + i] = c[fn(i, j)]; }
      M.dirty = true;
    }
    M.REV = (i, j) => j * NX + (NX - 1 - i);
    M.TURN = (i, j) => (NX - 1 - i) * NX + j;
    M.reverse = () => remap(M.REV);
    M.turn90 = () => { if (NX !== NY) throw new Error('turn needs a square grid'); remap(M.TURN); };

    // ── measurements ──
    function rowProfile(j) { const r = j * NX; return Array.from(h.subarray(r, r + NX)); }
    // dune metrics along row j: crest, brink, toe, height, slopes
    function metrics(j, opts) {
      j = j == null ? secRow : j; const r = j * NX;
      let ic = 0, hc = -1, base = 1e9;
      for (let i = 0; i < NX; i++) { const v = h[r + i] - g[r + i]; if (v > hc) { hc = v; ic = i; } if (h[r + i] < base) base = h[r + i]; }
      const H = h[r + ic] - base;
      // slip face: steepest stretch downwind of the crest; stoss: mean slope over the upper 2/3 upwind
      let lee = 0; for (let s = 1; s < NX / 2; s++) { const a = (ic + s) % NX, b = (ic + s + 1) % NX; const sl = (h[r + a] - h[r + b]) / DX; if (sl > lee) lee = sl; if (h[r + b] <= base + 0.05 * H) break; }
      let iu = ic; for (let s = 1; s < NX / 2; s++) { const a = (ic - s + NX) % NX; if (h[r + a] <= base + H / 3) { iu = a; break; } }
      const du = ((ic - iu + NX) % NX) * DX, stoss = du > 0 ? (2 * H / 3) / du : 0;
      // toe of the slip face: first cell downwind of the crest back near the base
      let it = ic; for (let s = 1; s < NX / 2; s++) { const a = (ic + s) % NX; if (h[r + a] <= base + 0.05 * H) { it = a; break; } }
      return { crestI: ic, crestX: ic * DX, H, toeX: it * DX, stossDeg: Math.atan(stoss) * 180 / Math.PI, leeDeg: Math.atan(lee) * 180 / Math.PI };
    }
    function mass() { let s = 0; for (let k = 0; k < N; k++) s += h[k] - g[k]; return s * DX * DX; }

    Object.assign(M, { step, shear, clear, addHeap, addSheet, addRidges, metrics, mass, rowProfile });
    return M;
  }

  /* ── scenario runner (used inside a Web Worker) ──────────────────────────
   * Runs a scenario and records, in the world frame:
   *   grid frames  every gridEvery yr   Uint16 (surface height in cm), Uint8 plant cover
   *   section rows every secEvery yr    Float32 surface, flux, shear; Uint8 separation
   * Wind changes (reverse / 90° turn) remap the model grid; m2w keeps the mapping. */
  function runScenario(sc, emit, shouldStop) {
    const M = create({ nx: sc.nx, ny: sc.ny, dx: sc.dx, Q0: sc.Q0 || 8, secRow: sc.ny >> 1 });
    const NX = sc.nx, NY = sc.ny, N = NX * NY, row = NY >> 1;
    M.wind = sc.wind || 1;
    (sc.dunes || []).forEach(d => M.addHeap(d.x, d.y != null ? d.y : NY * sc.dx / 2, d.H, d.R, d.R));
    if (sc.ridges) { M.addRidges(sc.ridges.n, sc.ridges.H, sc.ridges.seed); M.addSheet(sc.ridges.sheet || 0); }
    if (sc.spin) M.step(sc.spin);
    M.t = 0; M.steps = 0;
    if (sc.plants) { M.plants = true; for (let k = 0; k < N; k++) M.veg[k] = M.h[k] - M.g[k] < 0.1 ? 1 : 0; M.dirty = true; }
    M.supply = sc.supply || 0;
    let m2w = new Int32Array(N); for (let k = 0; k < N; k++) m2w[k] = k;
    const w2m = new Int32Array(N);
    const inv = () => { for (let k = 0; k < N; k++) w2m[m2w[k]] = k; }; inv();
    let turns = 0;                          // wind direction = base + turns·90° (reverse adds 2)
    const SE = sc.secEvery, GE = Math.round(sc.gridEvery / SE), nSteps = Math.round(sc.T / SE);
    let batch = null;
    const newBatch = () => { batch = { grids: [], vegs: [], sec: [], flux: [], tau: [], shad: [], turns: [] }; };
    newBatch();
    function recGrid() {
      const gr = new Uint16Array(N); for (let k = 0; k < N; k++) gr[m2w[k]] = Math.max(0, Math.min(65535, Math.round(M.h[k] * 100)));
      batch.grids.push(gr);
      if (sc.plants) { const v = new Uint8Array(N); for (let k = 0; k < N; k++) v[m2w[k]] = Math.round(M.veg[k] * 255); batch.vegs.push(v); }
    }
    function recSec() {
      const a = new Float32Array(NX), f = new Float32Array(NX), t = new Float32Array(NX), s = new Uint8Array(NX);
      for (let i = 0; i < NX; i++) { const k = w2m[row * NX + i]; a[i] = M.h[k]; f[i] = M.qx[k]; t[i] = M.tau[k]; s[i] = M.shadow[k]; }
      batch.sec.push(a); batch.flux.push(f); batch.tau.push(t); batch.shad.push(s); batch.turns.push(turns);
    }
    M.shear(); M.dirty = true;
    // fill flux/shear for the first record
    (function () { const keep = M.h.slice(); M.step(1e-6); M.h.set(keep); M.t = 0; })();
    recGrid(); recSec();
    let n = 0;
    function chunk() {
      const until = Math.min(nSteps, n + Math.round(sc.chunk / SE));
      for (; n < until;) {
        if (sc.change && Math.abs(n * SE - sc.change.at) < SE / 2) {
          const fn = sc.change.type === 'reverse' ? M.REV : M.TURN;
          if (sc.change.type === 'reverse') { M.reverse(); turns += 2; } else { M.turn90(); turns += 1; }
          const old = m2w.slice(); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) m2w[j * NX + i] = old[fn(i, j)];
          inv();
        }
        M.step(SE); n++;
        recSec(); if (n % GE === 0) recGrid();
      }
      const out = batch; newBatch();
      emit({ t: n * SE, done: n >= nSteps, batch: out });
      return n >= nSteps;
    }
    return { chunk };
  }

  const api = { create, runScenario };
  if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
    let current = 0;
    self.onmessage = async e => {
      const m = e.data; if (m.cmd !== 'run') return;
      current = m.id; const id = m.id;
      const R = runScenario(m.sc, msg => {
        const b = msg.batch, tr = [];
        ['grids', 'vegs', 'sec', 'flux', 'tau', 'shad'].forEach(k => b[k].forEach(a => tr.push(a.buffer)));
        self.postMessage({ type: 'batch', id, t: msg.t, done: msg.done, batch: b }, tr);
      });
      while (true) {
        await new Promise(r => setTimeout(r, 0));
        if (current !== id) return;
        if (R.chunk()) return;
      }
    };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DuneModel = api;
})(typeof self !== 'undefined' ? self : this);

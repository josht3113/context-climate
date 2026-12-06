/* ══ SPACE: camera, bodies, orbits, catalog points ═════════════════════════
   Positions are relative to the court in a local east-north-up frame (m), fixed
   at Mon June 15, 2026, 2:30 PM EDT. The camera rises along the court's vertical
   and looks straight down; the frame width at the court's depth equals the height. */
const CAM = { h: 1, W: 1, H: 1, f: 1, e: 0 };
function setCam(W, H, e) { CAM.h = Math.pow(10, e); CAM.W = W; CAM.H = H; CAM.f = W; CAM.e = e; }
function proj(x, y, z) { const d = CAM.h - z; if (d <= 0) return null; return [CAM.W / 2 + CAM.f * x / d, CAM.H / 2 - CAM.f * y / d, d]; }
const onScreen = (p, m) => p && p[0] > -m && p[0] < CAM.W + m && p[1] > -m && p[1] < CAM.H + m;
const D = { scene: null, stars: null, starCi: null, starNames: [], mw: null, m31: null, moonTex: null, sites: [] };
const PLANET_COL = { Mercury: '#BDB6AC', Venus: '#F0E2B8', Mars: '#D9784F', Jupiter: '#E6CCA2', Saturn: '#E6D29A', Uranus: '#A5DCE4', Neptune: '#7895F0' };

/* ── star colour from B−V (Ballesteros 2012 temperature -> blackbody tint) ── */
const BV_LUT = (() => {
  const lut = [];
  for (let k = 0; k < 256; k++) {
    const bv = k / 255 * 2.4 - 0.4, T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
    const t = T / 100; let r, g, b;
    r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
    g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * Math.pow(t - 60, -0.0755);
    b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305.0;
    const n = Math.max(r, g, b);
    lut.push([clamp(r / n, 0, 1), clamp(g / n, 0, 1), clamp(b / n, 0, 1)]);
  }
  return lut;
})();

/* ── point accumulation buffer (CSS resolution) ── */
const PB = { w: 0, h: 0, r: null, g: null, b: null, tau: null, gl: null, cv: document.createElement('canvas'), gcv: document.createElement('canvas'), any: false };
function pbReset(w, h) {
  if (PB.w !== w || PB.h !== h) { PB.w = w; PB.h = h; const n = w * h; PB.r = new Float32Array(n); PB.g = new Float32Array(n); PB.b = new Float32Array(n); PB.tau = new Float32Array(n); PB.cv.width = w; PB.cv.height = h; PB.img = PB.cv.getContext('2d').createImageData(w, h);
    PB.gw = Math.max(1, w >> 2); PB.gh = Math.max(1, h >> 2); PB.gr = new Float32Array(PB.gw * PB.gh); PB.gg = new Float32Array(PB.gw * PB.gh); PB.gb = new Float32Array(PB.gw * PB.gh); PB.gcv.width = PB.gw; PB.gcv.height = PB.gh; PB.gimg = PB.gcv.getContext('2d').createImageData(PB.gw, PB.gh); }
  else { PB.r.fill(0); PB.g.fill(0); PB.b.fill(0); PB.tau.fill(0); PB.gr.fill(0); PB.gg.fill(0); PB.gb.fill(0); }
  PB.any = false; PB.anyTau = false;
}
function pbAdd(x, y, r, g, b, I) {   // bilinear splat; bright points also feed the glow buffer
  const w = PB.w, h = PB.h; if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return;
  const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, i = iy * w + ix;
  const w00 = (1 - fx) * (1 - fy) * I, w10 = fx * (1 - fy) * I, w01 = (1 - fx) * fy * I, w11 = fx * fy * I;
  PB.r[i] += r * w00; PB.g[i] += g * w00; PB.b[i] += b * w00; PB.r[i + 1] += r * w10; PB.g[i + 1] += g * w10; PB.b[i + 1] += b * w10;
  PB.r[i + w] += r * w01; PB.g[i + w] += g * w01; PB.b[i + w] += b * w01; PB.r[i + w + 1] += r * w11; PB.g[i + w + 1] += g * w11; PB.b[i + w + 1] += b * w11;
  if (I > 1.2) { const j = (y >> 2) * PB.gw + (x >> 2), q = (I - 1.2) * 0.5; PB.gr[j] += r * q; PB.gg[j] += g * q; PB.gb[j] += b * q; }
  PB.any = true;
}
function pbTau(x, y, t) { const w = PB.w; if (x < 0 || y < 0 || x >= w || y >= PB.h) return; PB.tau[(y | 0) * w + (x | 0)] += t; PB.anyTau = true; }
function pbFlush(c, W, H, gain) {
  if (!PB.any) return;
  const n = PB.w * PB.h, d = PB.img.data, k = gain || 1;
  let tau = PB.tau;
  if (PB.anyTau) {   // blur the dust a little so lanes read as lanes
    const w = PB.w, t2 = new Float32Array(n);
    for (let i = w + 1; i < n - w - 1; i++) t2[i] = (tau[i] * 4 + tau[i - 1] + tau[i + 1] + tau[i - w] + tau[i + w]) / 8;
    tau = t2;
  }
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const ext = PB.anyTau ? Math.exp(-tau[i]) : 1;
    d[j] = 255 * (1 - Math.exp(-PB.r[i] * k * ext)); d[j + 1] = 255 * (1 - Math.exp(-PB.g[i] * k * ext)); d[j + 2] = 255 * (1 - Math.exp(-PB.b[i] * k * ext)); d[j + 3] = 255;
  }
  PB.cv.getContext('2d').putImageData(PB.img, 0, 0);
  const gd = PB.gimg.data, gn = PB.gw * PB.gh;
  for (let i = 0, j = 0; i < gn; i++, j += 4) { gd[j] = 255 * (1 - Math.exp(-PB.gr[i] * 0.06)); gd[j + 1] = 255 * (1 - Math.exp(-PB.gg[i] * 0.06)); gd[j + 2] = 255 * (1 - Math.exp(-PB.gb[i] * 0.06)); gd[j + 3] = 255; }
  PB.gcv.getContext('2d').putImageData(PB.gimg, 0, 0);
  c.save(); c.globalCompositeOperation = 'lighter'; c.imageSmoothingEnabled = true;
  c.drawImage(PB.cv, 0, 0, W, H);
  c.filter = 'blur(' + Math.max(2, W / PB.w * 3) + 'px)'; c.drawImage(PB.gcv, 0, 0, W, H); c.filter = 'none';
  c.restore();
}

/* ── stars (HYG v4.0) ── */
function drawStars(e, alpha) {
  if (!D.stars || alpha <= 0.01) return;
  const S = D.stars, n = S.length / 4, sun = D.scene.bodies.Sun.p, sx = PB.w / CAM.W;
  const lim = 6.5, h = CAM.h;
  for (let i = 0; i < n; i++) {
    const x = S[i * 4] * PC + sun[0], y = S[i * 4 + 1] * PC + sun[1], z = S[i * 4 + 2] * PC + sun[2];
    const d = h - z; if (d <= 0) continue;
    const px = (CAM.W / 2 + CAM.f * x / d) * sx, py = (CAM.H / 2 - CAM.f * y / d) * sx;
    if (px < 0 || py < 0 || px >= PB.w || py >= PB.h) continue;
    const dist = Math.sqrt(x * x + y * y + d * d), m = S[i * 4 + 3] + 5 * Math.log10(dist / PC) - 5;
    const F = Math.pow(10, -0.4 * (m - lim)); if (F < 0.02) continue;
    const c = BV_LUT[D.starCi[i]], I = Math.min(F, 60) * alpha * 0.9;
    pbAdd(px, py, c[0], c[1], c[2], I);
  }
}
/* the Sun as a star once the camera is far beyond the planets */
function sunAsStar(alpha) {
  const p = D.scene.bodies.Sun.p, q = proj(p[0], p[1], p[2]); if (!q) return;
  const dist = Math.hypot(p[0], p[1], CAM.h - p[2]), m = 4.83 + 5 * Math.log10(dist / PC) - 5, F = Math.pow(10, -0.4 * (m - 6.5));
  if (F > 0.02) pbAdd(q[0] * PB.w / CAM.W, q[1] * PB.w / CAM.W, 1, 0.95, 0.86, Math.min(F, 60) * alpha);
}
/* ── particle galaxies ── */
const GAL_COL = [[1.0, 0.86, 0.66], [0.62, 0.78, 1.0], [1.0, 0.45, 0.62], null, [1.0, 0.74, 0.46], [0.78, 0.84, 1.0], [0.95, 0.88, 0.76], [0.9, 0.62, 0.62], [1.0, 0.82, 0.6]];
function drawParticles(set, lim, e, alpha, mult) {
  if (!set || alpha <= 0.01) return;
  const q = set.q, m = set.m, n = q.length / 3, sun = D.scene.bodies.Sun.p, k = lim * KPC / 32767, sx = PB.w / CAM.W, h = CAM.h;
  const stride = n > 120000 && e > 22.4 ? 3 : 1, fpx = CAM.f * sx, boost = 1 + 2.5 * Math.max(0, e - 21.3);
  for (let i = 0; i < n; i += stride) {
    const x = q[i * 3] * k + sun[0], y = q[i * 3 + 1] * k + sun[1], z = q[i * 3 + 2] * k + sun[2], d = h - z;
    if (d <= 0) continue;
    const px = (CAM.W / 2 + CAM.f * x / d) * sx, py = (CAM.H / 2 - CAM.f * y / d) * sx;
    if (px < 0 || py < 0 || px >= PB.w - 1 || py >= PB.h - 1) continue;
    const t = m[i * 2], w = m[i * 2 + 1] / 255 * stride, sb = Math.min(fpx * fpx / (d * d) * 1e36 * mult * (t === 5 ? 2.5 : 1), 60) * alpha * w * boost;
    if (t === 3) { pbTau(px, py, sb * 0.55); continue; }
    const c = GAL_COL[t];
    pbAdd(px, py, c[0], c[1], c[2], sb * (t === 2 ? 2.2 : 1) * 0.16);
  }
}

/* ── bodies ── */
function bodyScreen(nm) { const p = D.scene.bodies[nm].p; return proj(p[0], p[1], p[2]); }
function drawSun(c, e, a) {
  const B = D.scene.bodies.Sun, q = bodyScreen('Sun'); if (!q || a <= 0) return;
  const dist = Math.hypot(B.p[0], B.p[1], CAM.h - B.p[2]), r = CAM.f * B.r / dist;
  if (!onScreen(q, r * 8 + 60)) return;
  const G = Math.max(16, r * 5);
  const g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], G);
  g.addColorStop(0, rgba(255, 250, 235, a)); g.addColorStop(0.18, rgba(255, 225, 160, 0.55 * a)); g.addColorStop(1, 'rgba(255,200,120,0)');
  c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], G, 0, Math.PI * 2); c.fill(); c.restore();
  if (r > 1.2) { const d = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); d.addColorStop(0, rgba(255, 252, 240, a)); d.addColorStop(0.8, rgba(255, 236, 190, a)); d.addColorStop(1, rgba(240, 180, 110, a));
    c.fillStyle = d; c.beginPath(); c.arc(q[0], q[1], r, 0, Math.PI * 2); c.fill(); }
  pushLabel(q[0], q[1] + Math.max(r, 8), 'Sun', a, 2);
}
const MOON_BUF = document.createElement('canvas');
function drawMoon(c, e, a) {
  const B = D.scene.bodies.Moon, q = bodyScreen('Moon'); if (!q || a <= 0) return;
  const dx = -B.p[0], dy = -B.p[1], dz = CAM.h - B.p[2], dist = Math.hypot(dx, dy, dz), r = CAM.f * B.r / dist;
  if (!onScreen(q, r + 40)) return;
  if (r < 1.5 || !D.moonTex) { c.fillStyle = rgba(214, 210, 200, a); c.beginPath(); c.arc(q[0], q[1], Math.max(1.6, r), 0, Math.PI * 2); c.fill(); }
  else {
    const R = Math.ceil(r), size = 2 * R + 2; if (MOON_BUF.width < size) { MOON_BUF.width = MOON_BUF.height = size; }
    const mc = MOON_BUF.getContext('2d'), img = mc.createImageData(size, size), d = img.data, T = D.moonTex;
    const w = [dx / dist, dy / dist, dz / dist];                   // toward camera
    let ux = [1, 0, 0]; const dot = ux[0] * w[0]; ux = [ux[0] - dot * w[0], -dot * w[1], -dot * w[2]]; let nn = Math.hypot(...ux); ux = ux.map(v => v / nn);
    const uy = [w[1] * ux[2] - w[2] * ux[1], w[2] * ux[0] - w[0] * ux[2], w[0] * ux[1] - w[1] * ux[0]];
    const S = D.scene.bodies.Sun.p, sv = [S[0] - B.p[0], S[1] - B.p[1], S[2] - B.p[2]], sn = Math.hypot(...sv), sd = sv.map(v => v / sn);
    const F = D.moonFrame;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const X = (i - R - 0.5) / r, Y = -(j - R - 0.5) / r, rr = X * X + Y * Y; if (rr > 1) continue;
      const Z = Math.sqrt(1 - rr), n0 = X * ux[0] + Y * uy[0] + Z * w[0], n1 = X * ux[1] + Y * uy[1] + Z * w[1], n2 = X * ux[2] + Y * uy[2] + Z * w[2];
      const lam = Math.max(0, n0 * sd[0] + n1 * sd[1] + n2 * sd[2]);
      const bx = n0 * F.x[0] + n1 * F.x[1] + n2 * F.x[2], by = n0 * F.y[0] + n1 * F.y[1] + n2 * F.y[2], bz = n0 * F.z[0] + n1 * F.z[1] + n2 * F.z[2];
      const lon = Math.atan2(by, bx), lat = Math.asin(clamp(bz, -1, 1));
      const tu = Math.floor(((lon / Math.PI + 1) / 2) * T.w) % T.w, tv = clamp(Math.floor((0.5 - lat / Math.PI) * T.h), 0, T.h - 1), ti = (tv * T.w + tu) * 4;
      const L = 0.03 + 1.12 * Math.pow(lam, 0.85), edge = Math.min(1, (1 - Math.sqrt(rr)) * r * 1.5);
      const o = (j * size + i) * 4; d[o] = T.d[ti] * L; d[o + 1] = T.d[ti + 1] * L; d[o + 2] = T.d[ti + 2] * L; d[o + 3] = 255 * edge * a;
    }
    mc.clearRect(0, 0, MOON_BUF.width, MOON_BUF.height); mc.putImageData(img, 0, 0);
    c.drawImage(MOON_BUF, 0, 0, size, size, q[0] - R - 1, q[1] - R - 1, size, size);
  }
  pushLabel(q[0], q[1] + Math.max(r, 4), 'Moon', a, 2);
}
function drawPlanets(c, e, a) {
  for (const nm of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) {
    const q = bodyScreen(nm); if (!onScreen(q, 6)) continue;
    const big = nm === 'Jupiter' || nm === 'Saturn';
    c.fillStyle = PLANET_COL[nm]; c.globalAlpha = a; c.beginPath(); c.arc(q[0], q[1], big ? 3.6 : 2.8, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    pushLabel(q[0], q[1] + 4, nm, a, 2);
  }
  for (const nm of ['Voyager 1', 'Voyager 2', 'New Horizons']) {
    if (!D.scene.bodies[nm]) continue; const q = bodyScreen(nm); if (!onScreen(q, 6)) continue;
    const va = a * win(e, 13.2, 15.4, 0.3); if (va <= 0.02) continue;
    c.strokeStyle = rgba(232, 228, 217, va); c.lineWidth = 1.5; c.beginPath(); c.moveTo(q[0] - 4, q[1]); c.lineTo(q[0] + 4, q[1]); c.moveTo(q[0], q[1] - 4); c.lineTo(q[0], q[1] + 4); c.stroke();
    pushLabel(q[0], q[1] + 5, nm, va, 2);
  }
}
function drawOrbits(c, e) {
  const O = D.scene.orbits;
  const draw = (pts, a, col) => {
    if (a <= 0.01) return; c.strokeStyle = col.replace('A', a.toFixed(3)); c.lineWidth = 1.3; c.beginPath(); let pen = false;
    for (const p of pts) { const q = proj(p[0], p[1], p[2]); if (!q || Math.abs(q[0]) > 4e4 || Math.abs(q[1]) > 4e4) { pen = false; continue; } pen ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); pen = true; }
    c.stroke(); };
  draw(O.Moon, 0.5 * win(e, 8.7, 10.3, 0.35), 'rgba(232,228,217,A)');
  const pa = 0.42 * win(e, 11.0, 14.1, 0.4);
  for (const nm of ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'])
    draw(O[nm], pa * (nm === 'Earth' ? 1.25 : 1), nm === 'Earth' ? 'rgba(60,163,174,A)' : 'rgba(232,228,217,A)');
}
/* labels for a direction + distance list (named stars, galaxies, clusters) */
const SLAB_E = 23.9, MPC_M = MPC;
function slabT(e) { const W = Math.pow(10, e) / MPC_M; return Math.min(150, Math.max(W * 0.6, 4)) * MPC_M; }
function projAny(x, y, z, e) {   // perspective below the slab regime, orthographic slab above it
  if (e < SLAB_E) return proj(x, y, z);
  if (Math.abs(z) > slabT(e) / 2) return null;
  const k = CAM.W / Math.pow(10, e); return [CAM.W / 2 + x * k, CAM.H / 2 - y * k, 1];
}
function dirLabel(ra, dec, dist_m) {
  const B = D.scene.basis, r = ra * Math.PI / 180, d = dec * Math.PI / 180, v = [Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)];
  return [0, 1, 2].map(k => (B[k][0] * v[0] + B[k][1] * v[1] + B[k][2] * v[2]) * dist_m);
}
const FAR_LABELS = [   // name, RA°, Dec°, distance (m), e-window
  ['Large Magellanic Cloud', 80.894, -69.756, 49.6 * KPC, 21.2, 22.6], ['Small Magellanic Cloud', 13.187, -72.829, 62.4 * KPC, 21.4, 22.6],
  ['Andromeda Galaxy', 10.6847, 41.269, 765 * KPC, 22.5, 23.9], ['Triangulum Galaxy', 23.4621, 30.6599, 840 * KPC, 22.6, 23.6],
  ['Virgo Cluster', 187.70, 12.39, 16.5 * MPC, 23.9, 25.0], ['Fornax Cluster', 54.62, -35.45, 19.0 * MPC, 24.0, 24.8],
  ['Coma Cluster', 194.95, 27.98, 99 * MPC, 24.6, 25.6], ['Perseus Cluster', 49.95, 41.51, 75 * MPC, 24.5, 25.4],
  ['Norma Cluster', 243.9, -60.9, 68 * MPC, 24.5, 25.4], ['Shapley Supercluster', 202.0, -31.5, 200 * MPC, 24.9, 25.9]];
function drawFarLabels(e) {
  for (const L of FAR_LABELS) {
    const a = win(e, L[4], L[5], 0.25); if (a <= 0.02) continue;
    const p = dirLabel(L[1], L[2], L[3]), sun = D.scene.bodies.Sun.p, q = projAny(p[0] + sun[0], p[1] + sun[1], p[2] + sun[2], e);
    if (onScreen(q, -10)) pushLabel(q[0], q[1], L[0], a, 1);
  }
  const ga = win(e, 20.1, 21.9, 0.25);
  if (ga > 0.02) {
    const g = D.mwMeta.gc_enu_kpc, sun = D.scene.bodies.Sun.p, q = proj(g[0] * KPC + sun[0], g[1] * KPC + sun[1], g[2] * KPC + sun[2]);
    if (onScreen(q, -10)) pushLabel(q[0], q[1], 'Center of the Milky Way', ga, 1);
    const s = proj(sun[0], sun[1], sun[2]); if (s) pushLabel(s[0], s[1], 'Sun', ga, 3);
  }
  const mw = win(e, 22.0, 23.2, 0.25);
  if (mw > 0.02) { const s = proj(0, 0, 0); pushLabel(s[0], s[1], 'Milky Way', mw, 3); }
  const lg = win(e, 23.0, 23.6, 0.25);
  if (lg > 0.02) { const s = proj(0, 0, 0); pushLabel(s[0], s[1], 'Local Group', lg, 2); }
  const ls = win(e, 24.1, 24.7, 0.25);
  if (ls > 0.02) pushLabel(CAM.W / 2, CAM.H / 2, 'Milky Way', ls, 3);
  if (D.starNames.length) {
    const sa = win(e, 16.1, 18.9, 0.25);
    if (sa > 0.02) {
      const S = D.stars, sun = D.scene.bodies.Sun.p; let shown = 0;
      for (const nm of D.starNames) {
        if (nm.d_ly * LY > CAM.h * 3.2) continue;
        const i = nm.i, q = proj(S[i * 4] * PC + sun[0], S[i * 4 + 1] * PC + sun[1], S[i * 4 + 2] * PC + sun[2]);
        if (!onScreen(q, -30)) continue;
        if (nm.n === 'Toliman' || nm.n === 'Rigil Kentaurus') { if (nm.n === 'Toliman') continue; pushLabel(q[0], q[1], 'Alpha Centauri', sa, 1); shown++; continue; }
        else pushLabel(q[0], q[1], nm.n, sa, 1);
        if (++shown >= 9) break;
      }
    }
  }
}

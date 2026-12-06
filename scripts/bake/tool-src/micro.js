/* ══ MICRO + COURT (illustrated, true scale) ══════════════════════════════
   World units are meters; the target (a quartz grain in the pavement next to
   the ball) sits at the origin; +y is north. */
const COURT = { cx: -0.20, cy: -0.15, size: 3.048, line: 0.05, rot: 32 * Math.PI / 180 };
const BALL = { x: 0.15, y: 0.02, r: 0.108 };
const GRAIN_R = 2.25e-4;
let LBL = [];            // labels collected during a frame: {x, y, t, a, dir}
let TAGS = [];           // chips for the top-right of the stage
const pushLabel = (x, y, t, a, dir) => { if (a > 0.02) LBL.push({ x, y, t, a, dir: dir || 0 }); };

/* procedural scatter: features anchored to world cells so they stay put while zooming */
function scatter(c, W, H, s, b, draw) {
  const x0 = (-W / 2) / s, x1 = (W / 2) / s, y0 = (-H / 2) / s, y1 = (H / 2) / s, C = b.C, pad = b.rmax;
  const i0 = Math.floor((x0 - pad) / C), i1 = Math.floor((x1 + pad) / C), j0 = Math.floor((y0 - pad) / C), j1 = Math.floor((y1 + pad) / C);
  if ((i1 - i0 + 1) * (j1 - j0 + 1) > 9000) return;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = 0; k < b.n; k++) {
    const h0 = hash2(i, j, b.seed + k * 7);
    if (h0 > b.p) continue;
    const x = (i + hash2(i, j, b.seed + k * 7 + 1)) * C, y = (j + hash2(i, j, b.seed + k * 7 + 2)) * C;
    const r = b.rmin + (b.rmax - b.rmin) * Math.pow(hash2(i, j, b.seed + k * 7 + 3), 1.6);
    if (r * s < 0.45) continue;
    if (b.excl && b.excl(x, y, r)) continue;
    draw(W / 2 + x * s, H / 2 - y * s, r * s, hash2(i, j, b.seed + k * 7 + 4), hash2(i, j, b.seed + k * 7 + 5), x, y);
  }
}
function blob(c, X, Y, R, sd, n) {   // irregular rounded outline
  n = n || 13; c.beginPath();
  for (let k = 0; k <= n; k++) {
    const t = k / n * Math.PI * 2, rr = R * (1 + 0.13 * Math.sin(3 * t + sd * 17) + 0.07 * Math.sin(5 * t + sd * 31) + 0.05 * Math.cos(2 * t + sd * 7));
    const px = X + rr * Math.cos(t), py = Y + rr * Math.sin(t) * (0.82 + 0.18 * sd);
    k ? c.lineTo(px, py) : c.moveTo(px, py);
  }
  c.closePath();
}
const MINERALS = [   // [weight, base color, name]
  [0.60, [216, 210, 196], 'quartz'], [0.18, [210, 170, 143], 'feldspar'], [0.13, [92, 87, 80], 'lithic'],
  [0.04, [142, 60, 54], 'garnet'], [0.05, [44, 43, 43], 'magnetite']];
function mineral(h) { let a = 0; for (const m of MINERALS) { a += m[0]; if (h < a) return m; } return MINERALS[0]; }
function sandGrain(c, X, Y, R, h1, h2) {
  const m = mineral(h1), [r, g, b] = m[1], v = 0.86 + h2 * 0.24;
  if (R < 1.6) { c.fillStyle = rgba(r * v, g * v, b * v, 1); c.fillRect(X - R, Y - R, R * 2, R * 2); return; }
  if (R < 5) { c.fillStyle = rgba(r * v, g * v, b * v, 1); blob(c, X, Y, R, h2, 8); c.fill(); return; }
  c.fillStyle = 'rgba(0,0,0,0.28)'; blob(c, X + R * 0.12, Y + R * 0.14, R, h2); c.fill();
  const gr = c.createRadialGradient(X - R * 0.35, Y - R * 0.4, R * 0.1, X, Y, R * 1.15);
  gr.addColorStop(0, rgba(Math.min(255, r * v + 40), Math.min(255, g * v + 40), Math.min(255, b * v + 40), 1));
  gr.addColorStop(1, rgba(r * v * 0.72, g * v * 0.72, b * v * 0.72, 1));
  c.fillStyle = gr; blob(c, X, Y, R, h2); c.fill();
  if (R > 5) { c.strokeStyle = 'rgba(40,34,28,0.35)'; c.lineWidth = Math.max(0.6, R * 0.03); c.stroke(); }
}
function concreteBase(c, W, H, s, e, col) {
  c.fillStyle = col; c.fillRect(0, 0, W, H);
  // broad stains
  scatter(c, W, H, s, { C: 0.35, n: 2, p: 0.8, rmin: 0.05, rmax: 0.22, seed: 11 }, (X, Y, R, h1) => {
    const g = c.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, `rgba(${h1 > 0.5 ? '60,56,50' : '200,196,186'},0.04)`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(X - R, Y - R, R * 2, R * 2);
  });
  // exposed aggregate
  scatter(c, W, H, s, { C: 0.035, n: 1, p: 0.55, rmin: 0.003, rmax: 0.011, seed: 23, excl: (x, y, r) => Math.hypot(x, y) < r + 0.004 }, (X, Y, R, h1, h2) => {
    const t = [[128, 122, 114], [150, 136, 118], [104, 100, 96], [170, 160, 146]][Math.floor(h1 * 4)];
    if (R < 1.5) { c.fillStyle = rgba(t[0], t[1], t[2], 0.8); c.fillRect(X - R, Y - R, 2 * R, 2 * R); return; }
    c.fillStyle = 'rgba(0,0,0,0.18)'; blob(c, X + R * 0.08, Y + R * 0.1, R, h2); c.fill();
    const g = c.createRadialGradient(X - R * 0.3, Y - R * 0.35, R * 0.1, X, Y, R);
    g.addColorStop(0, rgba(t[0] + 30, t[1] + 30, t[2] + 30, 1)); g.addColorStop(1, rgba(t[0] * 0.8, t[1] * 0.8, t[2] * 0.8, 1));
    c.fillStyle = g; blob(c, X, Y, R, h2); c.fill();
  });
  // sand in the surface
  const ex = (x, y, r) => Math.hypot(x, y) < GRAIN_R * 1.5 + r;
  const sk = smooth((-0.4 - Math.log10(W / s)) / 0.9);   // sand shows through as the view closes in
  if (sk > 0.01) { c.save(); c.globalAlpha = sk;
    scatter(c, W, H, s, { C: 0.004, n: 2, p: 0.55, rmin: 0.0003, rmax: 0.001, seed: 37, excl: ex }, (X, Y, R, h1, h2) => sandGrain(c, X, Y, R, h1 * 0.75, h2));
    scatter(c, W, H, s, { C: 0.0011, n: 3, p: 0.85, rmin: 0.00008, rmax: 0.00026, seed: 41, excl: ex }, (X, Y, R, h1, h2) => sandGrain(c, X, Y, R, h1 * 0.75, h2));
    c.restore(); }
}
/* court geometry: local frame (u along court x, v along court y), rotated by COURT.rot */
function courtToWorld(u, v) {
  const cr = Math.cos(COURT.rot), sr = Math.sin(COURT.rot);
  return [COURT.cx + u * cr - v * sr, COURT.cy + u * sr + v * cr];
}
function drawCourtLines(c, W, H, s, alpha) {
  const S = COURT.size, h = S / 2, lw = COURT.line;
  c.save(); c.translate(W / 2 + COURT.cx * s, H / 2 - COURT.cy * s); c.rotate(-COURT.rot); c.scale(s, -s);
  c.globalAlpha = alpha;
  c.strokeStyle = 'rgba(236,232,222,0.86)'; c.lineWidth = lw;
  c.strokeRect(-h, -h, S, S);
  c.beginPath(); c.moveTo(-h, 0); c.lineTo(h, 0); c.moveTo(0, -h); c.lineTo(0, h); c.stroke();
  // worn paint flecks along the lines
  if (s > 300) { c.fillStyle = 'rgba(143,139,132,0.55)';
    for (let k = 0; k < 140; k++) { const t = hash2(k, 3, 9) * S - h, side = hash2(k, 4, 9), off = (hash2(k, 5, 9) - 0.5) * lw * 0.8, w = 0.004 + hash2(k, 6, 9) * 0.012;
      const pts = [[t, -h + off], [t, h + off], [-h + off, t], [h + off, t], [t, off], [off, t]][Math.floor(side * 6)];
      c.fillRect(pts[0] - w / 2, pts[1] - w / 2, w, w * 0.7); } }
  c.globalAlpha = alpha * 0.22; c.fillStyle = '#ECE8DE'; c.font = `700 0.5px ${FD}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  [['1', -h / 2, -h / 2], ['2', h / 2, -h / 2], ['3', h / 2, h / 2], ['4', -h / 2, h / 2]].forEach(([t, u, v]) => {
    c.save(); c.translate(u, v); c.scale(1, -1); c.fillText(t, 0, 0); c.restore(); });
  c.restore();
}
const PLAYERS = [  // court-frame position, shirt, hair, reach
  { u: 0.85, v: 0.78, shirt: '#3F6FB0', hair: '#2a1d16', reach: 1 },
  { u: -0.82, v: 0.86, shirt: '#C8A43C', hair: '#6b4a2b', reach: 0 },
  { u: -0.86, v: -0.80, shirt: '#4E8F6B', hair: '#151210', reach: 0 },
  { u: 0.80, v: -0.84, shirt: '#B0543F', hair: '#a07a3e', reach: 0 }];
function drawPlayer(c, s, p) {
  const [x, y] = courtToWorld(p.u, p.v);
  const [bx, by] = p.reach ? [BALL.x, BALL.y] : courtToWorld(0, 0);
  const face = Math.atan2(by - y, bx - x);
  c.save(); c.translate(x, y); c.rotate(face);
  // soft ambient shadow under the overhang
  const g = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.5); g.addColorStop(0, 'rgba(0,0,0,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 0.5, 0.42, 0, 0, Math.PI * 2); c.fill();
  // shoes
  c.fillStyle = '#34343a'; [[0.12, 0.11], [0.15, -0.11]].forEach(([a, b]) => { c.beginPath(); c.ellipse(a, b, 0.12, 0.045, 0, 0, Math.PI * 2); c.fill(); });
  // arms
  const reachL = p.reach ? 0.58 : 0.42;
  c.strokeStyle = '#c79b7c'; c.lineCap = 'round'; c.lineWidth = 0.08;
  c.beginPath(); c.moveTo(0.02, 0.2); c.lineTo(reachL, 0.16 - (p.reach ? 0.08 : 0)); c.moveTo(0.02, -0.2); c.lineTo(reachL, -0.16 + (p.reach ? 0.02 : 0)); c.stroke();
  c.strokeStyle = p.shirt; c.lineWidth = 0.1; c.beginPath(); c.moveTo(0.0, 0.2); c.lineTo(0.16, 0.2); c.moveTo(0.0, -0.2); c.lineTo(0.16, -0.2); c.stroke();
  // torso (shoulders seen from above)
  const tg = c.createLinearGradient(-0.12, 0, 0.12, 0); tg.addColorStop(0, p.shirt); tg.addColorStop(1, shade(p.shirt, 1.18));
  c.fillStyle = tg; c.beginPath(); c.ellipse(0, 0, 0.13, 0.23, 0, 0, Math.PI * 2); c.fill();
  // head
  const hg = c.createRadialGradient(0.02, 0.02, 0.01, 0, 0, 0.1); hg.addColorStop(0, shade(p.hair, 1.5)); hg.addColorStop(1, p.hair);
  c.fillStyle = hg; c.beginPath(); c.ellipse(0.01, 0, 0.098, 0.085, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = v => Math.min(255, Math.round(v * k)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function drawBall(c, W, H, s) {
  const X = W / 2 + BALL.x * s, Y = H / 2 - BALL.y * s, R = BALL.r * s;
  const sg = c.createRadialGradient(X + R * 0.12, Y + R * 0.12, R * 0.4, X + R * 0.1, Y + R * 0.1, R * 1.35);
  sg.addColorStop(0, 'rgba(0,0,0,0.42)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sg; c.beginPath(); c.arc(X + R * 0.1, Y + R * 0.1, R * 1.35, 0, Math.PI * 2); c.fill();
  const g = c.createRadialGradient(X - R * 0.38, Y - R * 0.42, R * 0.05, X, Y, R);
  g.addColorStop(0, '#F47A62'); g.addColorStop(0.45, '#D2402E'); g.addColorStop(1, '#7E1B13');
  c.fillStyle = g; c.beginPath(); c.arc(X, Y, R, 0, Math.PI * 2); c.fill();
  if (R > 60) {   // pebbled rubber
    c.save(); c.beginPath(); c.arc(X, Y, R, 0, Math.PI * 2); c.clip();
    const n = Math.min(1400, Math.round(R * 2.2)), d = Math.max(0.9, R * 0.012);
    for (let k = 0; k < n; k++) { const a = hash2(k, 1, 5) * Math.PI * 2, rr = Math.sqrt(hash2(k, 2, 5)) * R;
      c.fillStyle = hash2(k, 3, 5) > 0.5 ? 'rgba(255,190,170,0.16)' : 'rgba(60,10,6,0.18)'; c.beginPath(); c.arc(X + rr * Math.cos(a), Y + rr * Math.sin(a), d, 0, Math.PI * 2); c.fill(); }
    c.restore();
    c.fillStyle = '#5a140e'; c.beginPath(); c.arc(X + R * 0.28, Y - R * 0.2, Math.max(1.2, R * 0.035), 0, Math.PI * 2); c.fill();
  }
}
/* the target quartz grain */
function drawTargetGrain(c, W, H, s, alpha) {
  const X = W / 2, Y = H / 2, R = GRAIN_R * s;
  if (R < 0.6) return;
  c.save(); c.globalAlpha = alpha;
  c.fillStyle = 'rgba(0,0,0,0.3)'; blob(c, X + R * 0.1, Y + R * 0.12, R, 0.37, 18); c.fill();
  const g = c.createRadialGradient(X - R * 0.3, Y - R * 0.35, R * 0.05, X, Y, R * 1.1);
  g.addColorStop(0, '#F3EFE6'); g.addColorStop(0.55, '#D6CFC2'); g.addColorStop(1, '#A39A8B');
  c.fillStyle = g; blob(c, X, Y, R, 0.37, 18); c.fill();
  if (R > 8) {
    c.save(); blob(c, X, Y, R, 0.37, 18); c.clip();
    const st = c.createRadialGradient(X + R * 0.45, Y + R * 0.3, 0, X + R * 0.45, Y + R * 0.3, R * 0.7);
    st.addColorStop(0, 'rgba(184,128,72,0.32)'); st.addColorStop(1, 'rgba(184,128,72,0)'); c.fillStyle = st; c.fillRect(X - R, Y - R, 2 * R, 2 * R);
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = Math.max(1, R * 0.02);
    c.beginPath(); c.arc(X - R * 0.15, Y - R * 0.1, R * 0.62, Math.PI * 1.05, Math.PI * 1.55); c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(70,60,48,0.45)'; c.lineWidth = Math.max(0.8, R * 0.012); blob(c, X, Y, R, 0.37, 18); c.stroke();
  }
  c.restore();
}
/* frosted surface of the grain */
function drawGrainSurface(c, W, H, s) {
  c.fillStyle = '#D3CCBF'; c.fillRect(0, 0, W, H);
  scatter(c, W, H, s, { C: 7e-5, n: 1, p: 0.9, rmin: 2e-5, rmax: 6e-5, seed: 61 }, (X, Y, R, h1) => {
    const g = c.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, `rgba(${h1 > 0.55 ? '186,138,90' : '240,236,226'},0.12)`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(X - R, Y - R, 2 * R, 2 * R); });
  const ex = (x, y, r) => Math.hypot(x, y) < r + 2.6e-6;
  const pit = (X, Y, R, h1, h2) => {
    const a = h1 * Math.PI;
    c.fillStyle = 'rgba(120,108,92,0.30)'; c.beginPath(); c.ellipse(X, Y, R, R * (0.6 + 0.35 * h2), a, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,252,244,0.5)'; c.lineWidth = Math.max(0.6, R * 0.12);
    c.beginPath(); c.ellipse(X, Y, R * 0.92, R * (0.6 + 0.35 * h2) * 0.92, a, 0.2, 1.9); c.stroke();
    c.strokeStyle = 'rgba(90,80,66,0.35)'; c.lineWidth = Math.max(0.5, R * 0.08);
    c.beginPath(); c.ellipse(X, Y, R * 0.92, R * (0.6 + 0.35 * h2) * 0.92, a, 3.4, 5.0); c.stroke(); };
  scatter(c, W, H, s, { C: 2.6e-5, n: 2, p: 0.75, rmin: 2.5e-6, rmax: 1.1e-5, seed: 67, excl: ex }, pit);
  scatter(c, W, H, s, { C: 3.2e-6, n: 2, p: 0.7, rmin: 3e-7, rmax: 1.2e-6, seed: 71, excl: ex }, pit);
  scatter(c, W, H, s, { C: 1.6e-5, n: 1, p: 0.6, rmin: 4e-6, rmax: 1.2e-5, seed: 73, excl: (x, y, r) => Math.hypot(x, y) < r + 6e-6 }, (X, Y, R, h1) => {
    c.strokeStyle = 'rgba(255,252,244,0.35)'; c.lineWidth = Math.max(0.6, R * 0.04);
    c.beginPath(); c.arc(X, Y, R, h1 * 6, h1 * 6 + 1.3); c.stroke();
    c.strokeStyle = 'rgba(110,98,82,0.25)'; c.beginPath(); c.arc(X + R * 0.05, Y + R * 0.05, R, h1 * 6, h1 * 6 + 1.3); c.stroke(); });
}
/* atomic terraces on a smooth crystal face (step height = one unit cell) */
function drawTerraces(c, W, H, s) {
  c.fillStyle = '#D6CFC2'; c.fillRect(0, 0, W, H);
  const D = 34e-9, A = 42e-9, L1 = 520e-9, L2 = 170e-9;
  const y0 = (-H / 2) / s - A * 2, y1 = (H / 2) / s + A * 2, k0 = Math.floor(y0 / D), k1 = Math.ceil(y1 / D);
  if (k1 - k0 > 600) return;
  const step = Math.max(2, W / 160), lines = [];
  for (let k = k0 - 1; k <= k1 + 1; k++) {
    const ph = hash2(k, 0, 81) * 6.28, ph2 = hash2(k, 1, 81) * 6.28, jit = (hash2(k, 2, 81) - 0.5) * D * 0.5;
    const pts = [];
    for (let px = -step; px <= W + step; px += step) { const x = (px - W / 2) / s; pts.push([px, H / 2 - (k * D + jit + A * Math.sin(x / L1 * 6.283 + ph * 0.25) + A * 0.25 * Math.sin(x / L2 * 6.283 + ph2)) * s]); }
    lines.push(pts);
  }
  const lw = clamp(s * 3e-9, 1, 3);
  for (let i = 0; i < lines.length - 1; i++) {   // terraces step down toward the south: each a touch darker
    const a = lines[i], b = lines[i + 1];
    c.beginPath(); a.forEach((p, j) => j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); for (let j = b.length - 1; j >= 0; j--) c.lineTo(b[j][0], b[j][1]); c.closePath();
    const v = ((k0 + i) % 4 + 4) % 4; c.fillStyle = `rgba(${v % 2 ? '255,252,244' : '120,108,92'},${0.05 + 0.03 * (v >> 1)})`; c.fill();
  }
  for (const pts of lines) {
    c.beginPath(); pts.forEach((p, j) => j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
    c.strokeStyle = 'rgba(96,86,72,0.55)'; c.lineWidth = lw; c.stroke();
    c.save(); c.translate(0, -lw); c.strokeStyle = 'rgba(255,252,244,0.75)'; c.lineWidth = Math.max(1, lw * 0.6); c.stroke(); c.restore();
  }
}
/* α-quartz, viewed down the c axis. Fractional coords (Levien et al. 1980), a = 0.4913 nm, c = 0.5405 nm */
const QZ = (() => {
  const a = 0.4913e-9, u = 0.4697;
  const si = [[u, 0, 0], [0, u, 2 / 3], [1 - u, 1 - u, 1 / 3]];
  const o = [[0.4135, 0.2669, 0.1191], [0.7331, 0.1466, 0.7858], [0.8534, 0.5865, 0.4524], [0.1466, 0.7331, 0.8809], [0.2669, 0.4135, 0.5476], [0.5865, 0.8534, 0.2142]];
  const cart = (f) => [(f[0] - f[1] / 2) * a, f[1] * Math.sqrt(3) / 2 * a, f[2] * 0.5405e-9];
  const ref = cart(si[0]);
  const atoms = [];
  si.forEach(f => { const p = cart(f); atoms.push({ t: 0, x: p[0] - ref[0], y: p[1] - ref[1], z: p[2] }); });
  o.forEach(f => { const p = cart(f); atoms.push({ t: 1, x: p[0] - ref[0], y: p[1] - ref[1], z: p[2] }); });
  // bonds within reach (Si-O < 0.17 nm in 3D, including neighbour cells)
  const bonds = [];
  for (let i = 0; i < 3; i++) for (let j = 3; j < 9; j++) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) {
    const A = atoms[i], B = atoms[j], bx = B.x + di * a - dj * a / 2, by = B.y + dj * a * Math.sqrt(3) / 2, bz = B.z + dk * 0.5405e-9;
    if (Math.hypot(bx - A.x, by - A.y, bz - A.z) < 0.17e-9) bonds.push({ i, j, di, dj, dk, z: (A.z + bz) / 2 });
  }
  return { a, atoms, bonds, a1: [a, 0], a2: [-a / 2, a * Math.sqrt(3) / 2] };
})();
const sprite = (() => {
  const mk = (c0, c1, c2) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
    const g = x.createRadialGradient(46, 44, 6, 64, 64, 62); g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, c2);
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill(); return cv; };
  return { si: mk('#E6EEF7', '#93A9C2', '#3E4E63'), o: mk('#FFB2A4', '#D24D3B', '#6E1A12'), p: mk('#FFC3B1', '#D9644F', '#6F2216'), n: mk('#D6E2F0', '#7F95B0', '#36465C') };
})();
function drawLattice(c, W, H, s, e) {
  const tBg = smooth((-7.7 - e) / 1.1);
  const bg = [lerp(214, 12, tBg), lerp(207, 14, tBg), lerp(194, 22, tBg)];
  c.fillStyle = rgba(bg[0], bg[1], bg[2], 1); c.fillRect(0, 0, W, H);
  const a = QZ.a, hw = W / 2 / s + a, hh = H / 2 / s + a;
  const jR = Math.ceil(hh / (a * 0.866)) + 1, iR = Math.ceil(hw / a + jR / 2) + 1;
  if ((2 * iR + 1) * (2 * jR + 1) > 6000) return;
  const rSi = 0.045e-9 * s, rO = 0.066e-9 * s, bw = Math.max(0.5, 0.017e-9 * s);
  const items = [];
  for (let i = -iR; i <= iR; i++) for (let j = -jR; j <= jR; j++) {
    const ox = i * QZ.a1[0] + j * QZ.a2[0], oy = j * QZ.a2[1];
    if (Math.abs(ox) > hw + a || Math.abs(oy) > hh + a) continue;
    for (const A of QZ.atoms) items.push([A.z, 0, ox + A.x, oy + A.y, A.t]);
    if (bw > 0.7) for (const b of QZ.bonds) {
      const A = QZ.atoms[b.i], B = QZ.atoms[b.j];
      items.push([b.z - 0.01e-9, 1, ox + A.x, oy + A.y, ox + B.x + b.di * a - b.dj * a / 2, oy + B.y + b.dj * a * 0.866]);
    }
  }
  items.sort((p, q) => p[0] - q[0]);
  const X = x => W / 2 + x * s, Y = y => H / 2 - y * s;
  c.lineCap = 'round';
  const alphaAtoms = smooth((-7.55 - e) / 0.35);
  for (const it of items) {
    if (it[1] === 1) { c.strokeStyle = rgba(150, 150, 156, 0.85 * alphaAtoms); c.lineWidth = bw; c.beginPath(); c.moveTo(X(it[2]), Y(it[3])); c.lineTo(X(it[4]), Y(it[5])); c.stroke(); continue; }
    const r = it[4] ? rO : rSi, px = X(it[2]), py = Y(it[3]);
    if (px < -r || px > W + r || py < -r || py > H + r) continue;
    c.globalAlpha = alphaAtoms;
    if (r < 1.5) { c.fillStyle = it[4] ? '#B8473A' : '#8DA1B9'; c.fillRect(px - 0.8, py - 0.8, 1.6, 1.6); }
    else c.drawImage(it[4] ? sprite.o : sprite.si, px - r, py - r, 2 * r, 2 * r);
    c.globalAlpha = 1;
  }
  // the target SiO4 tetrahedron
  const ta = win(e, -9.35, -8.7, 0.2);
  if (ta > 0.01) {
    const nb = QZ.bonds.filter(b => b.i === 0).map(b => { const B = QZ.atoms[b.j]; return [B.x + b.di * a - b.dj * a / 2, B.y + b.dj * a * 0.866]; });
    c.strokeStyle = rgba(60, 163, 174, 0.9 * ta); c.lineWidth = 2.5; c.setLineDash([7, 5]);
    c.beginPath(); for (let p = 0; p < nb.length; p++) for (let q = p + 1; q < nb.length; q++) { c.moveTo(X(nb[p][0]), Y(nb[p][1])); c.lineTo(X(nb[q][0]), Y(nb[q][1])); }
    c.stroke(); c.setLineDash([]);
    pushLabel(X(nb[0][0]), Y(nb[0][1]), 'Si–O tetrahedron', ta, 1);
  }
  pushLabel(W / 2, H / 2, 'Silicon atom', win(e, -9.8, -8.7, 0.2), 0);
  const oa = QZ.atoms[4]; pushLabel(X(oa.x), Y(oa.y), 'Oxygen atom', win(e, -9.6, -8.6, 0.2), 2);
  pushLabel(W * 0.5, H * 0.5, 'Quartz crystal · SiO₂', win(e, -8.5, -7.9, 0.2), 3);
}
/* electron cloud of the silicon atom (shell radii ≈ 4, 22, 110 pm) */
function drawAtom(c, W, H, s, e) {
  c.fillStyle = '#03050B'; c.fillRect(0, 0, W, H);
  const shells = [[3.9e-12, 2], [2.2e-11, 8], [1.1e-10, 4]];
  const dens = r => shells.reduce((a, [R, n]) => a + n / (R * R * R) * Math.exp(-Math.pow(r / R, 1.6)), 0);
  const Rmax = Math.hypot(W, H) / 2 / s, rMin = Math.max(Rmax * 0.02, 1e-14);
  const lo = Math.log(dens(Math.min(1.6e-10, Rmax * 1.1))), hi = Math.log(dens(0)) + 0.15;
  const A0 = Math.log(dens(1.6e-10)), A1 = Math.log(dens(0));
  const lev = r => { const l = Math.log(dens(r)); return 0.55 * clamp((l - lo) / (hi - lo), 0, 1) + 0.45 * clamp((l - A0) / (A1 - A0), 0, 1); };
  const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Rmax * s);
  for (let k = 0; k <= 28; k++) { const f = k / 28, v = Math.pow(lev(f * Rmax), 1.5);
    g.addColorStop(f, rgba(14 + 70 * v, 22 + 100 * v, 52 + 150 * v, 1)); }
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // probability dots: where an electron could be found
  const C = Math.pow(10, Math.floor(Math.log10(Rmax / 24)));
  scatter(c, W, H, s, { C, n: 2, p: 1, rmin: C * 0.2, rmax: C * 0.21, seed: 91 }, (X, Y, R, h1, h2, x, y) => {
    const r = Math.hypot(x, y), q = Math.pow(lev(r), 1.6) * Math.min(1, W / 900); if (h1 > q * 0.85) return;
    c.fillStyle = 'rgba(225,236,255,0.6)'; c.beginPath(); c.arc(X, Y, Math.max(0.6, 1.3 * Math.min(1, W / 900)), 0, Math.PI * 2); c.fill(); });
  for (const b of QZ.bonds.filter(b => b.i === 0)) {   // neighbouring oxygen clouds
    const B = QZ.atoms[b.j], x = B.x + b.di * QZ.a - b.dj * QZ.a / 2, y = B.y + b.dj * QZ.a * 0.866, X = W / 2 + x * s, Y = H / 2 - y * s, R = 0.07e-9 * s;
    if (X < -3 * R || X > W + 3 * R || Y < -3 * R || Y > H + 3 * R) continue;
    const og = c.createRadialGradient(X, Y, 0, X, Y, R * 1.6); og.addColorStop(0, 'rgba(255,150,130,0.5)'); og.addColorStop(1, 'rgba(255,120,100,0)');
    c.fillStyle = og; c.beginPath(); c.arc(X, Y, R * 1.6, 0, Math.PI * 2); c.fill();
  }
  const nr = 3.1e-15 * s;
  c.fillStyle = '#FFD7C8'; c.beginPath(); c.arc(W / 2, H / 2, Math.max(1.8, nr), 0, Math.PI * 2); c.fill();
  pushLabel(W / 2 + 0.55 * 1.1e-10 * s, H / 2 - 0.45 * 1.1e-10 * s, 'Electron cloud', win(e, -10.6, -9.95, 0.2), 1);
  pushLabel(W / 2 + 0.6 * 2.2e-11 * s, H / 2 - 0.5 * 2.2e-11 * s, 'Electron cloud', win(e, -11.6, -10.75, 0.2), 1);
  pushLabel(W / 2 + 0.25 * 3.9e-12 * s, H / 2 - 0.2 * 3.9e-12 * s, 'Innermost electrons', win(e, -12.4, -11.85, 0.2), 1);
  pushLabel(W / 2, H / 2, 'Nucleus', win(e, -12.5, -10.2, 0.2), 0);
}
/* silicon-28 nucleus: 14 protons + 14 neutrons, nucleon radius ≈ 0.85 fm */
const NUC = (() => {
  const rnd = mulberry(28), P = [];
  P.push({ x: 0, y: 0, z: 2.05e-15, p: 1, fixed: 1 });
  while (P.length < 28) { const u = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; if (Math.hypot(...u) > 1) continue; P.push({ x: u[0] * 2.4e-15, y: u[1] * 2.4e-15, z: u[2] * 2.4e-15, p: 0 }); }
  let np = 13; for (let i = 1; i < 28 && np > 0; i += 2) { P[i].p = 1; np--; }
  for (let it = 0; it < 400; it++) {   // relax: no overlaps, packed toward the centre
    for (let i = 0; i < 28; i++) for (let j = i + 1; j < 28; j++) {
      const A = P[i], B = P[j], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.hypot(dx, dy, dz) || 1e-18, m = 1.62e-15;
      if (d < m) { const k = (m - d) / d * 0.5; if (!A.fixed) { A.x -= dx * k; A.y -= dy * k; A.z -= dz * k; } if (!B.fixed) { B.x += dx * k; B.y += dy * k; B.z += dz * k; } }
    }
    for (const A of P) if (!A.fixed) { A.x *= 0.995; A.y *= 0.995; A.z *= 0.995; }
  }
  return P.sort((a, b) => a.z - b.z);
})();
function drawNucleus(c, W, H, s, e) {
  c.fillStyle = '#05040A'; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 4.2e-15 * s);
  glow.addColorStop(0, 'rgba(255,170,140,0.18)'); glow.addColorStop(1, 'rgba(255,170,140,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  const r = 0.86e-15 * s, q = win(e, -15.6, -14.55, 0.2);
  for (const N of NUC) {
    const X = W / 2 + N.x * s, Y = H / 2 - N.y * s;
    if (r < 0.8) continue;
    c.globalAlpha = N.fixed ? 1 - q * 0.55 : 1;
    c.drawImage(N.p ? sprite.p : sprite.n, X - r, Y - r, 2 * r, 2 * r);
  }
  c.globalAlpha = 1;
  if (q > 0.01) {   // inside the target proton: three valence quarks held by the gluon field
    const X = W / 2, Y = H / 2, R = 0.84e-15 * s;
    c.globalAlpha = 0.5 * q; c.drawImage(sprite.p, X - R, Y - R, 2 * R, 2 * R); c.globalAlpha = 1;
    const gf = c.createRadialGradient(X, Y, 0, X, Y, R); gf.addColorStop(0, rgba(255, 214, 170, 0.45 * q)); gf.addColorStop(1, 'rgba(255,170,120,0)');
    c.fillStyle = gf; c.beginPath(); c.arc(X, Y, R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = rgba(255, 236, 210, 0.75 * q); c.lineWidth = 1.4; c.setLineDash([4, 5]); c.beginPath(); c.arc(X, Y, R, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    const Q = [[0.32, 0.22, 'Up quark'], [-0.36, 0.12, 'Up quark'], [0.04, -0.34, 'Down quark']];
    c.strokeStyle = rgba(255, 230, 200, 0.4 * q); c.lineWidth = 2;
    for (let k = 0; k < 3; k++) { const A = Q[k], B = Q[(k + 1) % 3]; c.beginPath();
      for (let t = 0; t <= 1.0001; t += 0.025) { const x = lerp(A[0], B[0], t), y = lerp(A[1], B[1], t), w = Math.sin(t * Math.PI * 12) * 0.02 * Math.sin(t * Math.PI);
        const px = X + (x + w * (B[1] - A[1])) * R, py = Y - (y - w * (B[0] - A[0])) * R; t ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke(); }
    Q.forEach(([x, y, n]) => { const px = X + x * R, py = Y - y * R;
      c.fillStyle = rgba(255, 250, 240, q); c.beginPath(); c.arc(px, py, 6, 0, Math.PI * 2); c.fill();
      pushLabel(px, py, n, q, n === 'Down quark' ? 2 : (x > 0 ? 1 : 3)); });
    pushLabel(X - R * 0.12, Y + R * 0.3, 'Inside a proton', q, 2);
  }
  const pA = win(e, -14.4, -13.3, 0.2);
  if (pA > 0.01) {
    const pr = NUC.filter(n => n.p && !n.fixed).pop(), nn = NUC.filter(n => !n.p).pop();
    pushLabel(W / 2, H / 2, 'Proton', pA, 0);
    pushLabel(W / 2 + nn.x * s, H / 2 - nn.y * s, 'Neutron', pA, 2);
  }
  pushLabel(W / 2 + 2.6e-15 * s, H / 2 - 2.0e-15 * s, 'Silicon nucleus · 14 protons, 14 neutrons', win(e, -13.6, -12.7, 0.2), 1);
}
/* scene table: order = increasing scale */
const MICRO = [
  { a: -15.6, b: -12.75, f: 0.2, draw: drawNucleus },
  { a: -12.55, b: -9.95, f: 0.2, draw: drawAtom },
  { a: -9.75, b: -7.7, f: 0.2, draw: drawLattice },
  { a: -7.5, b: -5.45, f: 0.2, draw: drawTerraces },
  { a: -5.05, b: -3.85, f: 0.2, draw: drawGrainSurface },
  { a: -3.65, b: -1.45, f: 0.2, draw: (c, W, H, s, e) => { drawPaste(c, W, H, s); drawTargetGrain(c, W, H, s, 1);
      pushLabel(W / 2, H / 2 - GRAIN_R * s * 0.7, 'Quartz sand grain', win(e, -3.4, -1.9, 0.2), 3); } },
  { a: -1.25, b: 1.45, f: 0.2, draw: drawPavementCourt }];
function drawPaste(c, W, H, s) {
  c.fillStyle = '#9A958C'; c.fillRect(0, 0, W, H);
  scatter(c, W, H, s, { C: 1.4e-4, n: 3, p: 0.9, rmin: 1.5e-5, rmax: 5e-5, seed: 51, excl: (x, y, r) => Math.hypot(x, y) < GRAIN_R * 1.2 + r }, (X, Y, R, h1) => {
    c.fillStyle = h1 > 0.5 ? 'rgba(70,66,60,0.22)' : 'rgba(205,200,190,0.22)'; blob(c, X, Y, R, h1, 9); c.fill(); });
  const ex = (x, y, r) => Math.hypot(x, y) < GRAIN_R * 1.5 + r;
  scatter(c, W, H, s, { C: 0.0011, n: 3, p: 0.85, rmin: 0.00008, rmax: 0.00026, seed: 41, excl: ex }, (X, Y, R, h1, h2) => sandGrain(c, X, Y, R, h1, h2));
  scatter(c, W, H, s, { C: 0.004, n: 3, p: 0.8, rmin: 0.0003, rmax: 0.001, seed: 37, excl: ex }, (X, Y, R, h1, h2) => sandGrain(c, X, Y, R, h1, h2));
}
function drawPavementCourt(c, W, H, s, e) {
  concreteBase(c, W, H, s, e, '#8F8B84');
  drawTargetGrain(c, W, H, s, 1);
  drawCourtLines(c, W, H, s, 1);
  c.save(); c.translate(W / 2, H / 2); c.scale(s, -s); PLAYERS.forEach(p => drawPlayer(c, s, p)); c.restore();
  drawBall(c, W, H, s);
  pushLabel(W / 2 + BALL.x * s, H / 2 - (BALL.y + BALL.r * 0.7) * s, 'Ball', win(e, -0.6, 0.6, 0.2), 1);
  const [lx, ly] = courtToWorld(COURT.size / 2, COURT.size / 2);
  pushLabel(W / 2 + lx * s, H / 2 - ly * s, 'Four-square court', win(e, 0.65, 1.5, 0.2), 1);
}
const MICRO_BUF = [document.createElement('canvas'), document.createElement('canvas')];
function drawMicro(c, W, H, e) {
  const s = W / Math.pow(10, e); let first = true, k = 0;
  for (const sc of MICRO) {
    const a = win(e, sc.a, sc.b, sc.f);
    if (a <= 0.001) continue;
    if (first) { c.save(); sc.draw(c, W, H, s, e); c.restore(); first = false; continue; }
    const b = MICRO_BUF[k++ % 2]; if (b.width !== W || b.height !== H) { b.width = W; b.height = H; }
    const bc = b.getContext('2d'); bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, W, H);
    sc.draw(bc, W, H, s, e);
    c.save(); c.globalAlpha = a; c.drawImage(b, 0, 0); c.restore();
  }
}

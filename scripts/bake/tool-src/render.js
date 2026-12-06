/* ══ COMPOSE ═══════════════════════════════════════════════════════════════ */
let LEVELS = [], WEB = [];          // image pyramids: {e, src, img, ok}
const IMG_CACHE = new Map();
function needImg(L) {
  if (L.img) return L.ok ? L.img : null;
  L.img = new Image(); L.img.decoding = 'async';
  L.img.onload = () => { L.ok = true; requestDraw(); ladderDirty = true; };
  L.img.onerror = () => { L.ok = false; };
  L.img.src = DATA + L.src;
  return null;
}
function preload(e) { for (const L of LEVELS) if (Math.abs(L.e - e) < (L.e >= 6 ? 0.45 : 1.3) || (e > 8 && L.e === 8)) needImg(L); for (const L of WEB) if (Math.abs(L.e - e) < 1.1) needImg(L); }
const diskR = e => { const h = Math.pow(10, e); return Math.tan(Math.asin(R_EARTH / (R_EARTH + h))); };
function drawPyramid(c, W, H, e, list, alpha) {
  if (!list.length || alpha <= 0.01) return;
  c.save(); c.globalAlpha = alpha; c.imageSmoothingQuality = 'high';
  const put = (L, sz, a) => { c.globalAlpha = alpha * a; c.drawImage(L.img, W / 2 - sz / 2, H / 2 - sz / 2, sz, sz); };
  if (e >= 6.0) {   // whole Earth: crossfade the two nearest perspective renders
    const S = list.filter(L => L.e >= 5.99), last = S[S.length - 1];
    if (e >= last.e) { if (last.ok) put(last, W * diskR(e) / diskR(last.e), 1); else needImg(last); c.restore(); return; }
    let j = 0; while (j < S.length - 2 && S[j + 1].e <= e) j++;
    const A = S[j], B = S[j + 1], t = (e - A.e) / (B.e - A.e);
    if (!A.ok) needImg(A); if (!B.ok) needImg(B);
    if (B.ok) put(B, W * Math.pow(10, B.e - e), 1);
    if (A.ok) put(A, W * Math.pow(10, A.e - e), B.ok ? 1 - smooth(t) : 1);
    c.restore(); return;
  }
  const G = list.filter(L => L.e < 6.05);
  let i = G.findIndex(L => L.e >= e - 1e-9); if (i < 0) i = G.length - 1;
  // two covering levels (the feathered edge of the nearest sits under the next one up), then finer levels
  for (let k = Math.min(i + 1, G.length - 1); k >= i; k--) { const L = G[k]; if (L.ok) put(L, W * Math.pow(10, L.e - e), 1); else needImg(L); }
  for (let k = i - 1; k >= 0; k--) {
    const L = G[k]; if (e - L.e > 0.75) break;
    if (!L.ok) { needImg(L); continue; }
    let a = 1;
    if (L.e <= 5.0 && e > 5.0) a = 1 - smooth((e - L.e) / 0.5);   // cloud-free levels give way to the cloudy ones
    if (e > 5.8) a = Math.min(a, 1 - smooth((e - 5.8) / 0.2));
    if (a > 0.01) put(L, W * Math.pow(10, L.e - e), a);
  }
  c.restore();
}
/* additive frames: crossfade the covering level with the next finer one (weights sum to 1) */
function drawWeb(c, W, H, e, alpha) {
  if (!WEB.length || alpha <= 0.01) return;
  let i = WEB.findIndex(L => L.e >= e - 1e-9); if (i < 0) i = WEB.length - 1;
  const C = WEB[i], F = WEB[i - 1];
  const wf = F ? 1 - smooth((e - F.e) / 0.3) : 0;
  const put = (L, a) => { if (a <= 0.005) return; if (!L.ok) { needImg(L); return; } const sz = W * Math.pow(10, L.e - e); c.globalAlpha = a; c.drawImage(L.img, W / 2 - sz / 2, H / 2 - sz / 2, sz, sz); };
  c.save(); c.globalCompositeOperation = 'lighter'; c.imageSmoothingQuality = 'high';
  if (!C.ok && WEB[i + 1]) put(WEB[i + 1], alpha * (1 - wf)); else put(C, alpha * (1 - wf));
  if (F) put(F, alpha * wf);
  c.restore();
}
/* places on the ground (lat, lon) -> local frame on a spherical Earth */
function geoENU(lat, lon) {
  const r = Math.PI / 180, la0 = D.scene.lat * r, lo0 = D.scene.lon * r, la = lat * r, lo = lon * r;
  const n0 = [Math.cos(la0) * Math.cos(lo0), Math.cos(la0) * Math.sin(lo0), Math.sin(la0)], n = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  const E = [-Math.sin(lo0), Math.cos(lo0), 0], N = [-Math.sin(la0) * Math.cos(lo0), -Math.sin(la0) * Math.sin(lo0), Math.cos(la0)], U = n0;
  const d = [(n[0] - n0[0]) * R_EARTH, (n[1] - n0[1]) * R_EARTH, (n[2] - n0[2]) * R_EARTH];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return { p: [dot(d, E), dot(d, N), dot(d, U)], n: [dot(n, E), dot(n, N), dot(n, U)] };
}
const PLACES = [
  ['North Shore High School', 40.83845, -73.63010, 2.0, 2.9, 1], ['Sea Cliff', 40.8487, -73.6449, 3.35, 4.5, 1], ['Glen Head', 40.8354, -73.6237, 3.35, 4.3, 1],
  ['Glen Cove', 40.8623, -73.6337, 3.5, 4.6, 1], ['Hempstead Harbor', 40.8480, -73.6595, 3.35, 4.6, 3],
  ['Long Island Sound', 41.03, -73.40, 4.5, 5.9, 1], ['Long Island', 40.80, -73.05, 4.7, 6.1, 1], ['Manhattan', 40.7831, -73.9712, 4.5, 5.6, 3],
  ['Connecticut', 41.50, -72.75, 4.9, 6.0, 1], ['Atlantic Ocean', 40.25, -72.4, 5.2, 6.4, 2],
  ['North America', 44.0, -97.0, 6.9, 7.7, 3], ['Atlantic Ocean', 32.0, -52.0, 6.9, 7.7, 1]];
function drawPlaceLabels(e) {
  for (const P of PLACES) {
    const a = win(e, P[3], P[4], 0.25); if (a <= 0.02) continue;
    if (!P.g) P.g = geoENU(P[1], P[2]);
    const p = P.g.p, q = proj(p[0], p[1], p[2]); if (!onScreen(q, -20)) continue;
    const v = [-p[0], -p[1], CAM.h - p[2]], vis = v[0] * P.g.n[0] + v[1] * P.g.n[1] + v[2] * P.g.n[2]; if (vis <= 0) continue;
    pushLabel(q[0], q[1], P[0], a, P[5]);
  }
}
/* labels: leader + dark tag, simple collision avoidance */
function drawLabels(c, W, H, k) {
  const placed = [[0, 0, 230 * k, 96 * k], [W - 330 * k, 0, 330 * k, 14 * k + 32 * k * TAGS.length], [0, H - 44 * k, 260 * k, 44 * k]], fs = 14 * k, pad = 7 * k, off = 24 * k;
  c.font = `600 ${fs}px ${FB}`; c.textBaseline = 'middle';
  const seen = new Set();
  for (const L of LBL.sort((p, q) => q.a - p.a)) {
    const key = L.t + '|' + Math.round(L.x / 40) + '|' + Math.round(L.y / 40); if (seen.has(key)) continue; seen.add(key);
    const tw = c.measureText(L.t).width, bw = tw + pad * 2, bh = fs + pad * 1.3;
    let done = false;
    for (let t = 0; t < 4 && !done; t++) {
      const d = (L.dir + t) % 4, ang = [-Math.PI / 2, -0.25, Math.PI / 2, Math.PI + 0.25][d];
      let cx = L.x + Math.cos(ang) * off + (d === 1 ? bw / 2 : d === 3 ? -bw / 2 : 0), cy = L.y + Math.sin(ang) * off + (d === 0 ? -bh / 2 : d === 2 ? bh / 2 : 0);
      cx = clamp(cx, bw / 2 + 6, W - bw / 2 - 6); cy = clamp(cy, bh / 2 + 6, H - bh / 2 - 6);
      const R = [cx - bw / 2, cy - bh / 2, bw, bh];
      if (placed.some(o => R[0] < o[0] + o[2] + 4 && R[0] + R[2] + 4 > o[0] && R[1] < o[1] + o[3] + 3 && R[1] + R[3] + 3 > o[1])) continue;
      placed.push(R); done = true;
      c.globalAlpha = L.a;
      c.strokeStyle = 'rgba(232,228,217,0.75)'; c.lineWidth = 1.2 * k;
      const ex = clamp(L.x, R[0], R[0] + R[2]), ey = clamp(L.y, R[1], R[1] + R[3]);
      if (Math.hypot(ex - L.x, ey - L.y) > 6 * k) { c.beginPath(); c.moveTo(L.x, L.y); c.lineTo(ex, ey); c.stroke(); c.beginPath(); c.arc(L.x, L.y, 2.6 * k, 0, Math.PI * 2); c.stroke(); }
      c.fillStyle = 'rgba(12,15,13,0.86)'; rrect(c, R[0], R[1], R[2], R[3], 4 * k); c.fill();
      c.fillStyle = INK; c.textAlign = 'center'; c.fillText(L.t, cx, cy + 0.5);
      c.globalAlpha = 1;
    }
  }
}
function chipsAndScale(c, W, H, e, k) {
  // power of ten (top-left)
  const x = 14 * k, y = 14 * k;
  c.font = `700 ${30 * k}px ${FD}`; const p = pow10Label(e) + ' m', pw = c.measureText(p).width;
  c.font = `700 ${16 * k}px ${FM}`; const wtxt = fmtLength(Math.pow(10, e)) + ' across', ww = c.measureText(wtxt).width;
  const bw = Math.max(pw, ww) + 26 * k, bh = 74 * k;
  c.fillStyle = 'rgba(12,15,13,0.82)'; rrect(c, x, y, bw, bh, 6 * k); c.fill();
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillStyle = INK; c.font = `700 ${30 * k}px ${FD}`; c.fillText(p, x + 13 * k, y + 36 * k);
  c.fillStyle = '#C9C5BA'; c.font = `700 ${16 * k}px ${FM}`; c.fillText(wtxt, x + 13 * k, y + 61 * k);
  // tags (top-right)
  let ty = 14 * k; c.font = `700 ${13 * k}px ${FM}`;
  for (const t of TAGS) { const tw = c.measureText(t).width + 18 * k; c.fillStyle = 'rgba(12,15,13,0.82)'; rrect(c, W - 14 * k - tw, ty, tw, 26 * k, 4 * k); c.fill();
    c.fillStyle = ACC; c.textAlign = 'right'; c.fillText(t, W - 14 * k - 9 * k, ty + 18 * k); ty += 32 * k; }
  // scale bar (bottom-left), measured at the court's distance
  const ppm = W / Math.pow(10, e), target = W * 0.16 / ppm, p10 = Math.pow(10, Math.floor(Math.log10(target))), m = target / p10;
  const L = (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p10, Lpx = L * ppm, bx = 18 * k, by = H - 22 * k;
  c.strokeStyle = INK; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(bx, by - 6 * k); c.lineTo(bx, by); c.lineTo(bx + Lpx, by); c.lineTo(bx + Lpx, by - 6 * k); c.stroke();
  c.font = `700 ${14 * k}px ${FM}`; c.textAlign = 'left'; c.fillStyle = 'rgba(12,15,13,0.7)';
  const lt = fmtLength(L), ltw = c.measureText(lt).width; rrect(c, bx + Lpx + 8 * k, by - 15 * k, ltw + 12 * k, 22 * k, 4 * k); c.fill();
  c.fillStyle = INK; c.fillText(lt, bx + Lpx + 14 * k, by + 1 * k);
}
function tagsFor(e) {
  const t = [];
  if (e < -14.45) t.push('ILLUSTRATED', 'QUARKS NOT TO SCALE');
  else if (e < 1.5) t.push('ILLUSTRATED TO SCALE');
  if (e > 10.9 && e < 15.6) t.push('PLANETS SHOWN AS DOTS');
  if (e > 19.9 && e < 24.2) t.push('GALAXIES: MODELS');
  if (e > 23.85) t.push('SLICE THROUGH EARTH');
  if (e > 24.9) t.push('SIMULATED BEYOND 1 BILLION LIGHT-YEARS');
  return t;
}
function drawUniverseEdge(c, W, H, e, k) {
  const r = R_OBS * W / Math.pow(10, e); if (r > Math.hypot(W, H) / 2) return;
  const a = smooth((Math.hypot(W, H) / 2 - r) / (W * 0.15));
  c.save(); c.strokeStyle = rgba(214, 170, 120, 0.75 * a); c.lineWidth = 2 * k; c.beginPath(); c.arc(W / 2, H / 2, r, 0, Math.PI * 2); c.stroke(); c.restore();
  pushLabel(W / 2 + r * 0.72, H / 2 - r * 0.69, 'Edge of the observable universe', a, 1);
}
/* the whole stage for exponent e into a 2D context of logical size W×H */
function compose(c, W, H, e, opts) {
  opts = opts || {}; const k = opts.k || 1;
  LBL = []; TAGS = tagsFor(e);
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  setCam(W, H, e);
  if (e < 1.75) drawMicro(c, W, H, e);
  if (D.scene) {
    const ga = smooth((e - 1.3) / 0.4);
    if (ga > 0 && e < 11.2) drawPyramid(c, W, H, e, LEVELS, ga);
    if (e > 1.6 && e < 8.3) drawPlaceLabels(e);
    const er = CAM.f * R_EARTH / (CAM.h + R_EARTH);
    if (e >= 8.2 && e < 14.5) {
      if (er < 2.2) { c.fillStyle = '#7FB2E5'; c.beginPath(); c.arc(W / 2, H / 2, 2.2, 0, Math.PI * 2); c.fill(); }
      pushLabel(W / 2, H / 2 + Math.max(er, 3), 'Earth', win(e, 8.2, 14.2, 0.3), 2);
    }
    // catalog points
    const sa = Math.max(win(e, 13.6, 20.1, 0.5), 0.45 * win(e, 7.6, 13.6, 0.4)), ma = win(e, 19.8, 23.5, 0.45), aa = win(e, 22.0, 23.7, 0.3);
    if (sa > 0.01 || ma > 0.01 || aa > 0.01) {
      pbReset(Math.round(W * (opts.pbScale || 1)), Math.round(H * (opts.pbScale || 1)));
      drawStars(e, sa); if (e > 13.3) sunAsStar(Math.max(sa, ma * 0.5));
      drawParticles(D.mw, 80, e, ma, 1); drawParticles(D.m31, 1000, e, aa, 12);
      pbFlush(c, W, H, 0.9);
    }
    if (e > 23.5) drawWeb(c, W, H, e, smooth((e - 23.55) / 0.4));
    if (e > 8.2 && e < 16.5) {
      drawOrbits(c, e);
      drawSun(c, e, win(e, 11.0, 14.4, 0.4));
      drawMoon(c, e, win(e, 8.4, 10.9, 0.3));
      drawPlanets(c, e, win(e, 11.0, 13.7, 0.35));
    }
    drawFarLabels(e);
    drawUniverseEdge(c, W, H, e, k);
  }
  INVIEW = [...new Set(LBL.filter(L => L.a > 0.5).map(L => L.t))];
  if (opts.labels !== false) drawLabels(c, W, H, k);
  if (opts.chips !== false) chipsAndScale(c, W, H, e, k);
}
let INVIEW = [];

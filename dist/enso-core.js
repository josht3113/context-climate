/* ENSO core shared by enso-heatmap.html (ENSO History) and enso-analog-spaghetti.html.
   Reads enso-history.json (scripts/build_enso_history.py): index series, CPC weekly
   preliminary month, CPC RONI outlook, ONI-rule episodes, event type, colors. */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ════════════════════════════════════════════════════════════════════
   Constants
   ════════════════════════════════════════════════════════════════════ */
const Y0 = 1870;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MINI = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const SEAS = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ'];   // by centre month
const CUR = '#FFF200';
const C = { bg: '#1E2320', surface: '#262B27', surface2: '#2C322D', grid: 'rgba(232,228,217,0.08)', axis: 'rgba(232,228,217,0.16)',
  text: '#E8E4D9', text2: '#A6A499', muted: '#948F82', accent: '#A08CC6' };
const FONT = { mono: "'Courier Prime', monospace", body: "'Public Sans', sans-serif", disp: "'Zilla Slab', serif" };
const EXPORT_SCALE = 2;
const THR = 0.5, MIN_SEAS = 5;
const LEVELS = [0.5, 1.0, 1.5, 2.0];
const LEVEL_NAMES = ['Weak', 'Moderate', 'Strong', 'Very strong'];
const FAM = {
  rel: { idx3: 'RONI', idx1: 'Relative Niño 3.4', short: 'RONI', base: 'Niño 3.4 minus 20°S–20°N mean, rescaled' },
  trad: { idx3: 'ONI', idx1: 'Niño 3.4 (ONI base)', short: 'ONI', base: '30-yr base, updated every 5 yr' },
  tadj: { idx3: 'Trend-adjusted (3-mo)', idx1: 'Trend-adjusted Niño 3.4', short: 'Trend-adj.', base: 'Niño 3.4 minus the quadratic trend of the 20°S–20°N mean' },
};
const WARM_STOPS = [[0.0, [55, 58, 80]], [0.5, [253, 218, 148]], [1.0, [246, 133, 42]], [1.5, [218, 52, 18]], [2.0, [148, 8, 8]], [4.0, [72, 0, 5]]];
const COOL_STOPS = [[0.0, [55, 58, 80]], [0.5, [163, 212, 255]], [1.0, [55, 136, 218]], [1.5, [16, 70, 158]], [2.0, [4, 35, 110]], [4.0, [2, 15, 58]]];
function interpStops(a, stops) {
  const x = Math.min(a, stops[stops.length - 1][0]);
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i], [v1, c1] = stops[i + 1];
    if (x <= v1) { const t = (x - v0) / (v1 - v0); return c0.map((c, j) => Math.round(c + (c1[j] - c) * t)); }
  }
  return stops[stops.length - 1][1].slice();
}
const anomRGB = v => (v >= 0 ? interpStops(v, WARM_STOPS) : interpStops(-v, COOL_STOPS));
const rgbS = (a, al) => (al == null ? `rgb(${a})` : `rgba(${a},${al})`);
const lum = a => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
// lift very dark colors toward white so values stay legible as text on the dark surface
function readable(a) { const L = lum(a); if (L >= 120) return a; const t = Math.min(1, (120 - L) / 120); return a.map(c => Math.round(c + (255 - c) * t)); }
const valColor = v => (ok(v) ? rgbS(readable(anomRGB(v))) : C.muted);
function cbarGradient(lo = -3, hi = 3) {
  const st = []; for (let i = 0; i <= 24; i++) { const v = lo + (hi - lo) * i / 24; st.push(`${rgbS(anomRGB(v))} ${(i / 24 * 100).toFixed(1)}%`); }
  return `linear-gradient(90deg,${st.join(',')})`;
}

/* ════════════════════════════════════════════════════════════════════
   Helpers
   ════════════════════════════════════════════════════════════════════ */
const ok = v => v != null && Number.isFinite(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const kOf = (y, m) => (y - Y0) * 12 + m - 1;            // m = 1..12
const yOf = k => Y0 + Math.floor(k / 12);
const mOf = k => ((k % 12) + 12) % 12;                    // 0..11
const monLabel = k => `${MON[mOf(k)]} ${yOf(k)}`;
const monLong = k => `${MONL[mOf(k)]} ${yOf(k)}`;
const seasLabel = k => `${SEAS[mOf(k)]} ${yOf(k)}`;
const seasMonths = k => `${MON[mOf(k - 1)]}–${MON[mOf(k + 1)]}`;
const isoK = k => `${yOf(k)}-${String(mOf(k) + 1).padStart(2, '0')}`;
const kOfIso = s => { const m = /^(\d{4})-(\d{2})$/.exec(s || ''); return m ? kOf(+m[1], +m[2]) : null; };
const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const fmt = (v, d = 2) => { if (!ok(v)) return '—'; const r = +v.toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(d); };
const mean = a => { let s = 0, n = 0; for (const v of a) if (ok(v)) { s += v; n++; } return n ? s / n : null; };
function classOf(v) {
  if (!ok(v)) return 'No data';
  const a = Math.abs(v); if (a < THR) return 'Neutral';
  const lv = a >= 2 ? 3 : a >= 1.5 ? 2 : a >= 1 ? 1 : 0;
  return `${LEVEL_NAMES[lv]} ${v > 0 ? 'El Niño' : 'La Niña'}`;
}
const levelOf = v => { const a = Math.abs(v); return a >= 2 ? 3 : a >= 1.5 ? 2 : a >= 1 ? 1 : a >= 0.5 ? 0 : -1; };
function niceStep(span, n = 6) { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }


let RAW = null;
const MODELS = {};

/* ════════════════════════════════════════════════════════════════════
   Model: one per index family × averaging
   kinds: 1 observed, 2 preliminary (CPC weekly), 3 outlook (CPC RONI outlook median)
   ════════════════════════════════════════════════════════════════════ */
function lastIdx(a) { for (let i = a.length - 1; i >= 0; i--) if (ok(a[i])) return i; return -1; }
function weeklyByMonth(wk) {
  const out = new Map();
  for (const w of wk || []) { const p = w.d.split('-').map(Number); const k = kOf(p[0], p[1]); if (!out.has(k)) out.set(k, []); out.get(k).push(w.v); }
  return out;
}
// Current month from CPC weekly values, shifted by the mean weekly-minus-monthly
// difference over the last observed months (weekly OISST runs warmer than ERSST).
function weeklyPrelim(mon, wk) {
  const last = lastIdx(mon), byM = weeklyByMonth(wk), offs = [];
  for (let k = last; k > last - 3; k--) { const w = byM.get(k); if (w && w.length >= 3 && ok(mon[k])) offs.push(mean(w) - mon[k]); }
  const kp = last + 1, w = byM.get(kp);
  if (!w || !w.length) return null;
  const off = offs.length ? mean(offs) : 0;
  return { k: kp, v: Math.round((mean(w) - off) * 100) / 100, raw: mean(w), off, n: w.length };
}
function run3At(a, k) { const x = a[k - 1], y = a[k], z = a[k + 1]; return ok(x) && ok(y) && ok(z) ? (x + y + z) / 3 : null; }

function buildModel(fam, avg) {
  const key = fam + avg; if (MODELS[key]) return MODELS[key];
  const SR = RAW.series, NT = SR.fixed.length + 14;
  const pad = a => { const o = new Array(NT).fill(null); a.forEach((v, i) => { o[i] = v; }); return o; };
  const mon = pad(SR[fam]), s3 = pad(SR[fam + '3']);
  const lastMon = lastIdx(mon);
  const pre = weeklyPrelim(mon, RAW.weekly && RAW.weekly[fam]);
  // 3-month series with the preliminary month folded in
  const E3 = s3.slice(), E3k = E3.map(v => (ok(v) ? 1 : 0));
  if (pre) {
    const m2 = mon.slice(); m2[pre.k] = pre.v;
    for (let k = lastMon - 1; k <= pre.k; k++) if (!ok(E3[k])) { const v = run3At(m2, k); if (ok(v)) { E3[k] = Math.round(v * 100) / 100; E3k[k] = 2; } }
  }
  let V, K;
  if (avg === 3) { V = E3.slice(); K = E3k.slice(); }
  else { V = mon.slice(); K = V.map(v => (ok(v) ? 1 : 0)); if (pre) { V[pre.k] = pre.v; K[pre.k] = 2; } }
  const lastShown = lastIdx(V);
  // outlook: official RONI outlook seasons beyond the last value shown (3-month RONI only)
  const Q = new Map();
  const ol = RAW.outlook;
  if (fam === 'rel' && avg === 3 && ol && ol.seasons) for (const s of ol.seasons) {
    const k = kOfIso(s.c); if (k == null || k <= lastShown || k >= NT) continue;
    V[k] = s.q[3]; K[k] = 3; Q.set(k, s.q);
  }
  const m = { fam, avg, V, K, Q, mon, s3, E3, E3k, pre, lastMon, lastShown, lastObs: lastIdx(V.map((v, i) => (K[i] === 1 ? v : null))), NT };
  m.eps = episodes(m);
  m.cur = m.eps.find(e => e.ongoing) || null;
  m.sigma = monthSigma(m);
  return (MODELS[key] = m);
}

/* ONI-rule episodes on the 3-month series: ≥ 5 consecutive overlapping seasons at ±0.5 °C */
function episodes(m) {
  const v = m.E3, out = []; let run = null;
  const close = () => { if (run && run.t1 - run.t0 + 1 >= MIN_SEAS) out.push(run); run = null; };
  for (let k = 0; k < v.length; k++) {
    const x = v[k], kind = !ok(x) ? null : x >= THR ? 'nino' : x <= -THR ? 'nina' : null;
    if (!kind) { close(); continue; }
    if (run && run.kind === kind) run.t1 = k; else { close(); run = { kind, t0: k, t1: k }; }
  }
  close();
  const lastE = lastIdx(v);
  for (const e of out) {
    // peak and strength counts use observed seasons; a preliminary season only extends the event
    const sg = e.kind === 'nino' ? 1 : -1, ks = [];
    for (let k = e.t0; k <= e.t1; k++) if (m.E3k[k] === 1) ks.push(k);
    if (!ks.length) for (let k = e.t0; k <= e.t1; k++) ks.push(k);
    const seg = ks.map(k => v[k]);
    let pi = 0; seg.forEach((x, i) => { if (sg * x > sg * seg[pi]) pi = i; });
    e.peakT = ks[pi]; e.peak = seg[pi]; e.len = e.t1 - e.t0 + 1;
    e.ongoing = e.t1 === lastE; e.prelim = m.E3k[e.t1] === 2;
    e.strong = seg.filter(x => Math.abs(x) >= 1.5).length;
    e.vstrong = seg.filter(x => Math.abs(x) >= 2).length;
    e.total = Math.round(seg.reduce((s, x) => s + Math.abs(x), 0) * 100) / 100;
    e.rise = ok(v[e.peakT - 6]) ? Math.round(Math.abs(e.peak - v[e.peakT - 6]) * 100) / 100 : null;
    e.level = levelOf(e.peak);
    e.pre1950 = yOf(e.t0) < 1950;
    let y0 = yOf(e.t0), y1 = yOf(e.t1);
    if (e.ongoing && mOf(e.t1) >= 8 && y1 === y0) y1 = y0 + 1;
    e.name = y0 === y1 ? String(y0) : `${y0}–${Math.floor(y0 / 100) === Math.floor(y1 / 100) ? String(y1).slice(-2) : y1}`;
    e.id = `${e.kind}-${isoK(e.t0)}`;
    // milestones: first season at each strength level
    e.miles = LEVELS.map(L => { for (let k = e.t0; k <= e.t1; k++) if (Math.abs(v[k]) >= L) return k; return null; });
    e.ensoStart = kOf(mOf(e.t0) >= 3 ? yOf(e.t0) : yOf(e.t0) - 1, 4);
  }
  flavorize(out);
  for (const kind of ['nino', 'nina']) {
    const L = out.filter(e => e.kind === kind).sort((a, b) => Math.abs(b.peak) - Math.abs(a.peak) || a.t0 - b.t0);
    L.forEach((e, i) => { e.rank = i + 1; e.of = L.length; });
    const L50 = L.filter(e => !e.pre1950);
    L50.forEach((e, i) => { e.rank50 = i + 1; e.of50 = L50.length; });
  }
  return out;
}
/* Event type (Yeh et al. 2009): Eastern Pacific when standardized Niño 3 exceeds
   standardized Niño 4 over the peak season, Central Pacific otherwise. */
let FLV = null;
function flavorStats() {
  if (FLV) return FLV;
  const n3 = RAW.series.n3, n4 = RAW.series.n4, a = kOf(1950, 1), b = kOf(2021, 1);
  const sd = arr => { const x = arr.slice(a, b).filter(ok), mu = mean(x); return Math.sqrt(x.reduce((s, v) => s + (v - mu) ** 2, 0) / x.length); };
  return (FLV = { s3: sd(n3), s4: sd(n4) });
}
function flavorize(eps) {
  const n3 = RAW.series.n3, n4 = RAW.series.n4, F = flavorStats();
  for (const e of eps) {
    const ks = [e.peakT - 1, e.peakT, e.peakT + 1].filter(k => ok(n3[k]) && ok(n4[k]));
    if (!ks.length) { e.flavor = null; continue; }
    const z3 = mean(ks.map(k => n3[k])) / F.s3, z4 = mean(ks.map(k => n4[k])) / F.s4;
    const d = (z3 - z4) * (e.kind === 'nino' ? 1 : -1);
    e.z3 = z3; e.z4 = z4; e.flavor = d > 0 ? 'EP' : 'CP'; e.flavorD = d;
  }
}
function monthSigma(m) {
  const out = [];
  for (let mo = 0; mo < 12; mo++) {
    const x = []; for (let k = mo; k < m.V.length; k += 12) if (m.K[k] === 1) x.push(m.V[k]);
    const mu = mean(x); out.push(x.length > 1 ? Math.sqrt(x.reduce((s, v) => s + (v - mu) ** 2, 0) / x.length) : null);
  }
  return out;
}
function episodeIn(m, k) {
  const e = m.eps.find(x => k >= x.t0 && k <= x.t1);
  if (e) return e;
  // preliminary or outlook months just past the ongoing event belong to it
  return m.cur && k > m.cur.t1 && m.K[k] >= 2 ? m.cur : null;
}
function outlookPeakIn(m) {
  if (!m.Q.size) return null;
  let best = null; for (const [k, q] of m.Q) if (!best || q[3] > best.q[3]) best = { k, q };
  return best;
}
function hatch(c, x, y, w, h, col = 'rgba(232,228,217,0.5)', gap = 5) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.strokeStyle = col; c.lineWidth = 1; c.beginPath();
  for (let d = -h; d < w; d += gap) { c.moveTo(x + d, y + h); c.lineTo(x + d + h, y); }
  c.stroke(); c.restore();
}
function haloText(c, txt, x, y, col = C.surface, lw = 4) { c.save(); c.lineWidth = lw; c.strokeStyle = col; c.lineJoin = 'round'; c.strokeText(txt, x, y); c.restore(); c.fillText(txt, x, y); }
const inkOn = rgb => (lum(rgb) > 140 ? '#1E2320' : '#F2EEE3');
const phaseName = p => (p === 'nino' ? 'El Niño' : 'La Niña');
function flash(b, cls) { b.classList.add(cls); setTimeout(() => b.classList.remove(cls), 1600); }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function loadEnsoHistory() {
  const r = await fetch('./enso-history.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  if (!d.series || !d.series.rel3) throw new Error('unexpected data file');
  RAW = d; return d;
}

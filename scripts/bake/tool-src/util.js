'use strict';
const DATA = 'orders-of-magnitude/';
const E_MIN = -15, E_MAX = 27.2, E_COURT = 1;
const C_LIGHT = 299792458, AU = 1.495978707e11, LY = 9.4607304725808e15, PC = 3.0856775814913673e16, KPC = PC * 1e3, MPC = PC * 1e6;
const R_EARTH = 6.371e6, R_OBS = 4.40e26;           // comoving radius of the observable universe (m)
const ACC = '#3CA3AE', INK = '#E8E4D9', LABEL = 'rgba(232,228,217,0.72)', DIM = 'rgba(232,228,217,0.45)';
const FD = '"Zilla Slab", Georgia, serif', FB = '"Public Sans", system-ui, sans-serif', FM = '"Courier Prime", ui-monospace, monospace';
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/* window(e, a, b, f): 1 inside [a,b], ramps to 0 over f beyond each end */
const win = (e, a, b, f = 0.25) => Math.min(smooth((e - (a - f)) / f), smooth(((b + f) - e) / f));
const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '.': '·' };
const sup = s => String(s).split('').map(ch => SUP[ch] || ch).join('');
const minus = s => String(s).replace(/-/g, '−');
function pow10Label(e) {   // "10¹²" or "10¹²·⁴"
  const r = Math.round(e * 10) / 10;
  return '10' + sup(Math.abs(r - Math.round(r)) < 1e-9 ? String(Math.round(r)) : r.toFixed(1));
}
function sig3(x) {
  if (x >= 100) return Math.round(x).toLocaleString('en-US');
  if (x >= 10) return (Math.round(x * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
  return (Math.round(x * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
}
function sci(x, d = 1) {
  const e = Math.floor(Math.log10(x) + 1e-9), m = x / Math.pow(10, e);
  return m.toFixed(d) + ' × 10' + sup(e);
}
function bigWords(x) {     // 1.06 million, 106 billion
  if (x >= 1e12) return sig3(x / 1e12) + ' trillion';
  if (x >= 1e9) return sig3(x / 1e9) + ' billion';
  if (x >= 1e6) return sig3(x / 1e6) + ' million';
  return sig3(x);
}
function fmtLength(m) {
  if (m < 1e-12) return sig3(m * 1e15) + ' fm';
  if (m < 1e-9) return sig3(m * 1e12) + ' pm';
  if (m < 1e-6) return sig3(m * 1e9) + ' nm';
  if (m < 1e-3) return sig3(m * 1e6) + ' µm';
  if (m < 1e-2) return sig3(m * 1e3) + ' mm';
  if (m < 1) return sig3(m * 100) + ' cm';
  if (m < 1e3) return sig3(m) + ' m';
  if (m < 3e10) return bigWords(m / 1e3) + ' km';
  if (m < 3e15) return bigWords(m / AU) + ' AU';
  return bigWords(m / LY) + ' light-years';
}
function fmtTime(s) {
  if (s < 1e-15) return sci(s) + ' s';
  if (s < 1e-12) return sig3(s * 1e15) + ' femtoseconds';
  if (s < 1e-9) return sig3(s * 1e12) + ' picoseconds';
  if (s < 1e-6) return sig3(s * 1e9) + ' nanoseconds';
  if (s < 1e-3) return sig3(s * 1e6) + ' microseconds';
  if (s < 1) return sig3(s * 1e3) + ' milliseconds';
  if (s < 120) return sig3(s) + ' seconds';
  if (s < 7200) return sig3(s / 60) + ' minutes';
  if (s < 172800) return sig3(s / 3600) + ' hours';
  const yr = s / 3.15576e7;
  if (yr < 2) return sig3(s / 86400) + ' days';
  return bigWords(yr) + ' years';
}
function rrect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
/* deterministic hash -> [0,1) */
function hash2(i, j, k) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rgba = (r, g, b, a) => `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;

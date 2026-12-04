#!/usr/bin/env node
/* Build the US Weather Hours Map data from the hourly archive.

   Reads every roster station through the site's own public/hourly-archive.js
   and public/hourly-qc.js (run here in a Node vm), so every hour is the same
   hour the heatmap tools show:
     · temperature, dewpoint, feels-like, wind, visibility, sky — the Threshold
       heatmaps' hour (tool hour h = clockYear state cell h+1)
     · weather codes and gusts — clock hour h (the weather-code heatmaps)
     · precipitation — the Precip heatmaps' hour (tool hour h = clockYear p01i[h-1])

   Output (public/weather-hours/):
     normal.json  — base-period expected hours per station and layer:
                    [annual, month×12, hour×24, each year's total (null =
                    incomplete), complete years]
     year/YYYY.json — that year's counted hours: [annual|null, month×12 (null =
                    incomplete month), hour×24 | null]
   A month counts when ≥ 85% of its hours have a value for the layer's field.
   Normals use, month by month, the base years whose month is complete; a
   station-layer gets a normal only when every month has ≥ MIN_YEARS of them.
   A year's total needs all 12 months complete.
   normal.json also carries the anomaly scales for the map's Year mode:
     as: {layer: [[|Δ| p97 annual, month, hour], [|log2 ratio| p95 annual, month, hour]]}
     amin: [annual, month, hour] — the smallest normal (hours) a percent is shown for

   Usage:
     node scripts/build_weather_hours.mjs [--out public/weather-hours]
          [--stations KISP,KDEN] [--archive URL] [--cache DIR] [--jobs 6]
     node scripts/build_weather_hours.mjs --selftest
*/
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
export const BASE_YEARS = [1998, 2025];
export const MIN_YEARS = 20;
export const MONTH_OK = 0.85;
const BUILDER_VERSION = 2;
export const ANOM_MIN = [5, 2, 2];   // hours: annual, month, hour views

// id, group, label, field, test (plain units from clockYear)
export const LAYERS = [
  ['ts',    'Weather',       'Thunder',                    'wx',   v => (v & 16) !== 0],
  ['sn',    'Weather',       'Snow',                       'wx',   v => (v & 2) !== 0],
  ['pl',    'Weather',       'Sleet',                      'wx',   v => (v & 8) !== 0],
  ['fz',    'Weather',       'Freezing rain or drizzle',   'wx',   v => (v & 4) !== 0],
  ['fu',    'Weather',       'Smoke',                      'wx',   v => (v & 64) !== 0],
  ['vis25', 'Fog',           'Visibility ≤ ¼ mi',          'vsby', v => v <= 0.25],
  ['vis1',  'Fog',           'Visibility < 1 mi',          'vsby', v => v < 1],
  ['t90',   'Temperature',   'Temperature ≥ 90°F',         'tmpf', v => v >= 90],
  ['t100',  'Temperature',   'Temperature ≥ 100°F',        'tmpf', v => v >= 100],
  ['t32',   'Temperature',   'Temperature ≤ 32°F',         'tmpf', v => v <= 32],
  ['t0',    'Temperature',   'Temperature ≤ 0°F',          'tmpf', v => v <= 0],
  ['d65',   'Dewpoint',      'Dewpoint ≥ 65°F',            'dwpf', v => v >= 65],
  ['d70',   'Dewpoint',      'Dewpoint ≥ 70°F',            'dwpf', v => v >= 70],
  ['d75',   'Dewpoint',      'Dewpoint ≥ 75°F',            'dwpf', v => v >= 75],
  ['hi100', 'Feels like',    'Heat index ≥ 100°F',         'feel', v => v >= 100],
  ['wc0',   'Feels like',    'Wind chill ≤ 0°F',           'feel', v => v <= 0],
  ['w25',   'Wind',          'Sustained wind ≥ 25 mph',    'wind', v => v >= 25],
  ['g40',   'Wind',          'Gusts ≥ 40 mph',             'gust', v => v >= 40],
  ['g58',   'Wind',          'Gusts ≥ 58 mph (50 kt)',     'gust', v => v >= 57.5],
  ['p01',   'Precipitation', 'Precipitation ≥ 0.01"',      'p01i', v => v >= 0.01],
  ['p25',   'Precipitation', 'Precipitation ≥ 0.25"',      'p01i', v => v >= 0.25],
  ['ovc',   'Sky',           'Overcast',                   'sky',  v => v === 4],
  ['clr',   'Sky',           'Clear',                      'sky',  v => v === 0],
];
const STATE = new Set(['tmpf', 'dwpf', 'feel', 'vsby', 'sky', 'wind']);

const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const MDAYS = y => [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// ── Running the site's archive reader in Node ─────────────────────────────
const SRC = {
  qc: fs.readFileSync(path.join(PUB, 'hourly-qc.js'), 'utf8'),
  ha: fs.readFileSync(path.join(PUB, 'hourly-archive.js'), 'utf8'),
  roster: fs.readFileSync(path.join(PUB, 'station-roster.js'), 'utf8'),
};
const PAGES_BASE = 'https://josht3113.github.io/contextclimate-hourly-data/';
// Everything the numbers depend on besides the archive itself
const SRC_HASH = crypto.createHash('sha256')
  .update(SRC.qc).update(SRC.ha).update(SRC.roster).update(fs.readFileSync(fileURLToPath(import.meta.url)))
  .digest('hex').slice(0, 16);

function makeFetch(archiveBase, cacheDir) {
  const mem = new Map();
  return async function fetchShim(url, opts) {
    const u = String(url).replace(PAGES_BASE, archiveBase);
    if (mem.has(u)) return new Response(mem.get(u));
    let file = null;
    if (cacheDir) {
      file = path.join(cacheDir, u.replace(/^https?:\/\//, '').replace(/[^A-Za-z0-9._-]+/g, '_'));
      if (fs.existsSync(file)) {
        const b = fs.readFileSync(file);
        if (u.endsWith('index.json')) mem.set(u, b);
        return new Response(b);
      }
    }
    const r = await fetch(u, opts);
    if (!r.ok) return r;
    const b = Buffer.from(await r.arrayBuffer());
    if (file) { fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(file, b); }
    if (u.endsWith('index.json')) mem.set(u, b);
    return new Response(b);
  };
}

// A fresh reader per station, so decoded decade files don't pile up in memory.
function newArchive(fetchShim) {
  const ctx = {
    document: { currentScript: null, head: { appendChild() {} }, createElement: () => ({}) },
    location: { href: 'https://contextclimate.io/' },
    fetch: fetchShim, Response, Blob, DecompressionStream, URL, Intl, console, setTimeout, clearTimeout,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC.qc, ctx, { filename: 'hourly-qc.js' });
  vm.runInContext(SRC.ha, ctx, { filename: 'hourly-archive.js' });
  return ctx.HourlyArchive;
}

export function loadRoster() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(SRC.roster, ctx);
  return vm.runInContext('STATION_ROSTER.map(r => [...r, stationIANA(r[0], r[5])])', ctx);
}

// ── Counting ──────────────────────────────────────────────────────────────
// One year → per layer: met[12×24], valid[12×24] (month × tool hour).
export function countYear(year, cy, prev, next) {
  const out = {};
  const t0 = Date.UTC(year, 0, 1), n = cy.n;
  // month of each hour
  const mon = new Uint8Array(n);
  { let i = 0; MDAYS(year).forEach((d, m) => { for (let k = 0; k < d * 24; k++) mon[i++] = m; }); }
  const fieldVal = {};
  for (const f of ['tmpf', 'dwpf', 'feel', 'vsby', 'sky', 'wind', 'gust', 'wx', 'p01i']) {
    const a = cy[f], v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (STATE.has(f)) v[i] = i + 1 < n ? a[i + 1] : (next ? next[f][0] : NaN);
      else if (f === 'p01i') v[i] = i > 0 ? a[i - 1] : (prev ? prev.p01i[prev.n - 1] : NaN);
      else v[i] = a[i];
    }
    fieldVal[f] = v;
  }
  for (const [id, , , f, test] of LAYERS) {
    const met = new Int32Array(288), valid = new Int32Array(288), v = fieldVal[f];
    for (let i = 0; i < n; i++) {
      const x = v[i];
      if (x !== x) continue;
      const k = mon[i] * 24 + (i % 24);
      valid[k]++;
      if (test(x)) met[k]++;
    }
    out[id] = { met, valid };
  }
  void t0;
  return out;
}

export function monthComplete(valid, year, m) {
  let s = 0; for (let h = 0; h < 24; h++) s += valid[m * 24 + h];
  return s >= MONTH_OK * MDAYS(year)[m] * 24;
}

const r1 = x => Math.round(x * 10) / 10;

// Year record: [annual|null, month×12 (null = incomplete), hour×24 | null]
export function yearRecord(c, year) {
  const months = [], hours = new Array(24).fill(0);
  let all = true, tot = 0;
  for (let m = 0; m < 12; m++) {
    if (!monthComplete(c.valid, year, m)) { months.push(null); all = false; continue; }
    let s = 0; for (let h = 0; h < 24; h++) { s += c.met[m * 24 + h]; hours[h] += c.met[m * 24 + h]; }
    months.push(s); tot += s;
  }
  return [all ? tot : null, months, all ? hours : null];
}

// Normal from the base years' counts: month by month, complete months only.
export function normalRecord(byYear, years) {
  const [y0, y1] = BASE_YEARS;
  const rate = new Float64Array(288), nYears = new Int32Array(12);
  const met = new Float64Array(288), valid = new Float64Array(288);
  for (let y = y0; y <= y1; y++) {
    const c = byYear.get(y); if (!c) continue;
    for (let m = 0; m < 12; m++) {
      if (!monthComplete(c.valid, y, m)) continue;
      nYears[m]++;
      for (let h = 0; h < 24; h++) { met[m * 24 + h] += c.met[m * 24 + h]; valid[m * 24 + h] += c.valid[m * 24 + h]; }
    }
  }
  if (Math.min(...nYears) < MIN_YEARS) return 0;
  // average days in each month over the base period
  const nb = y1 - y0 + 1, D = new Array(12).fill(0);
  for (let y = y0; y <= y1; y++) MDAYS(y).forEach((d, m) => { D[m] += d / nb; });
  for (let k = 0; k < 288; k++) rate[k] = valid[k] ? met[k] / valid[k] : 0;
  const month = [], hour = new Array(24).fill(0);
  let annual = 0;
  for (let m = 0; m < 12; m++) {
    let s = 0;
    for (let h = 0; h < 24; h++) { const x = rate[m * 24 + h] * D[m]; s += x; hour[h] += x; }
    month.push(r1(s)); annual += s;
  }
  const series = years.map(y => { const c = byYear.get(y); return c ? yearRecord(c, y)[0] : null; });
  const complete = series.filter((x, i) => x !== null && years[i] >= y0 && years[i] <= y1).length;
  return [r1(annual), month, hour.map(r1), series, complete];
}

// ── Build ─────────────────────────────────────────────────────────────────
async function pool(items, jobs, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

async function build(opts) {
  const fetchShim = makeFetch(opts.archive, opts.cache);
  const roster = loadRoster().filter(r => !opts.stations || opts.stations.includes(r[0]));
  const HA0 = newArchive(fetchShim);
  const idx = await HA0.index();
  const through = idx.through;
  const years = []; for (let y = BASE_YEARS[0]; y <= through; y++) years.push(y);
  const normal = {}, perYear = {};
  for (const [id] of LAYERS) normal[id] = new Array(roster.length).fill(0);
  for (const y of years) { perYear[y] = {}; for (const [id] of LAYERS) perYear[y][id] = new Array(roster.length).fill(0); }
  const t0 = Date.now(); let done = 0, withData = 0;
  await pool(roster, opts.jobs, async (r, si) => {
    const [sid, , , , , , iana] = r;
    const HA = newArchive(fetchShim);
    const info = await HA.station(sid);
    if (info) {
      const cyCache = new Map();
      const cyOf = async y => {
        if (!cyCache.has(y)) cyCache.set(y, (await HA.covers(sid, y)) ? await HA.clockYear(sid, iana, y) : null);
        return cyCache.get(y);
      };
      const byLayer = {}; for (const [id] of LAYERS) byLayer[id] = new Map();
      let any = false;
      for (const y of years) {
        const cy = await cyOf(y);
        if (!cy) { cyCache.delete(y - 1); continue; }
        const c = countYear(y, cy, await cyOf(y - 1), y + 1 <= through ? await cyOf(y + 1) : null);
        cyCache.delete(y - 1);
        for (const [id] of LAYERS) byLayer[id].set(y, c[id]);
        any = true;
      }
      if (any) withData++;
      for (const [id] of LAYERS) {
        normal[id][si] = normalRecord(byLayer[id], years);
        for (const y of years) { const c = byLayer[id].get(y); if (c) perYear[y][id][si] = yearRecord(c, y); }
      }
    }
    done++;
    if (done % 25 === 0 || done === roster.length) console.log(`  ${done}/${roster.length} stations · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  });

  // Validation: bail rather than write a thin file.
  const nNormals = LAYERS.map(([id]) => normal[id].filter(Boolean).length);
  console.log('normals per layer:', Object.fromEntries(LAYERS.map(([id], i) => [id, nNormals[i]])));
  if (!opts.stations) {
    if (withData < 300) throw new Error(`only ${withData} stations with archive data`);
    if (nNormals[LAYERS.findIndex(l => l[0] === 't32')] < 280) throw new Error('too few temperature normals');
  }
  const meta = {
    v: BUILDER_VERSION, src: SRC_HASH, built: new Date().toISOString().slice(0, 10), through, base: BASE_YEARS, minYears: MIN_YEARS,
    layers: LAYERS.map(([id, g, label, f]) => ({ id, g, label, f })),
    st: roster.map(([id, name, st, lat, lon, , iana]) => [id, name, st, lat, lon, iana]),
    years,
  };
  fs.mkdirSync(path.join(opts.out, 'year'), { recursive: true });
  fs.writeFileSync(path.join(opts.out, 'normal.json'), JSON.stringify({ ...meta, as: anomalyScales(normal, perYear, years), amin: ANOM_MIN, d: normal }));
  for (const y of years) fs.writeFileSync(path.join(opts.out, 'year', `${y}.json`), JSON.stringify({ year: y, through, d: perYear[y] }));
  console.log(`wrote ${opts.out}: ${roster.length} stations, ${withData} with data, years ${years[0]}–${through}`);
}

// ── Anomaly scales: how far a year usually strays from normal, over every station and year ──
const pq = (a, q) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
export function anomalyScales(normal, perYear, years) {
  const out = {};
  for (const id of Object.keys(normal)) {
    const d = [[], [], []], l = [[], [], []];
    const add = (v, n, i) => {
      if (v == null || n == null) return;
      d[i].push(Math.abs(v - n));
      if (n >= ANOM_MIN[i]) l[i].push(v > 0 ? Math.abs(Math.log2(v / n)) : 9);
    };
    normal[id].forEach((r, si) => {
      if (!r) return;
      for (const y of years) {
        const yr = perYear[y] && perYear[y][id][si];
        if (!yr) continue;
        add(yr[0], r[0], 0);
        for (let m = 0; m < 12; m++) add(yr[1][m], r[1][m], 1);
        if (yr[2]) for (let h = 0; h < 24; h++) add(yr[2][h], r[2][h], 2);
      }
    });
    const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    out[id] = [d.map(a => r1(pq(a, 0.97))), l.map(a => r2(pq(a, 0.95)))];
  }
  return out;
}

// ── Self-test on synthetic years ──────────────────────────────────────────
function selftest() {
  const mk = (y, fill) => {
    const n = (leap(y) ? 366 : 365) * 24, o = { n };
    for (const f of ['tmpf', 'dwpf', 'feel', 'vsby', 'sky', 'wind', 'gust', 'wx', 'p01i']) o[f] = new Float32Array(n).fill(fill[f] ?? NaN);
    return o;
  };
  const y = 2001, cy = mk(y, { tmpf: 50, wx: 0, p01i: 0, sky: 4 });
  cy.tmpf[100] = 95;            // hour 99 (state shift)
  cy.wx[200] = 16;              // hour 200
  cy.p01i[300] = 0.3;           // hour 301
  for (let i = 31 * 24; i < 31 * 24 + 5 * 24; i++) cy.sky[i] = NaN; // 5 Feb days missing sky → Feb incomplete for sky
  const c = countYear(y, cy, null, null);
  const at = (id, i) => c[id].met[i % 24];   // test hours are all in January
  const ok = [];
  ok.push(['t90 at hour 99', at('t90', 99) === 1 && c.t90.met.reduce((a, b) => a + b) === 1]);
  ok.push(['ts at hour 200', at('ts', 200) === 1]);
  ok.push(['p25 at hour 301', at('p25', 301) === 1 && at('p01', 301) === 1]);
  ok.push(['last state hour missing without next year', c.t32.valid.reduce((a, b) => a + b) === cy.n - 1]);
  ok.push(['Feb incomplete for sky', !monthComplete(c.ovc.valid, y, 1) && monthComplete(c.t32.valid, y, 1)]);
  const yr = yearRecord(c.ts, y);
  ok.push(['year total', yr[0] === 1 && yr[1][0] === 1 && yr[2][200 % 24] === 1]);
  ok.push(['incomplete year → null total', yearRecord(c.ovc, y)[0] === null]);
  // normal: constant rate → annual = rate × average year
  const byYear = new Map(), years = [];
  for (let yy = BASE_YEARS[0]; yy <= BASE_YEARS[1]; yy++) { years.push(yy); const z = mk(yy, { tmpf: 50 }); for (let i = 0; i < z.n; i += 2) z.tmpf[i] = 20; byYear.set(yy, countYear(yy, z, null, null).t32); }
  const nr = normalRecord(byYear, years);
  ok.push(['normal ≈ half the hours', nr && Math.abs(nr[0] - 365.25 * 12) < 1]);
  byYear.delete(2000); byYear.delete(2001); byYear.delete(2002); byYear.delete(2003); byYear.delete(2004); byYear.delete(2005); byYear.delete(2006); byYear.delete(2007); byYear.delete(2008);
  ok.push(['< MIN_YEARS → no normal', normalRecord(byYear, years) === 0]);
  let bad = 0; for (const [name, pass] of ok) { console.log(pass ? 'ok  ' : 'FAIL', name); if (!pass) bad++; }
  if (bad) process.exit(1);
}

// ── CLI ───────────────────────────────────────────────────────────────────
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), get = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  if (a.includes('--selftest')) selftest();
  else if (a.includes('--check')) {
    // prints "build" when the archive's last year or this code changed since the committed file, else "skip"
    (async () => {
      const out = path.resolve(get('--out', path.join(PUB, 'weather-hours')));
      let cur = null; try { cur = JSON.parse(fs.readFileSync(path.join(out, 'normal.json'), 'utf8')); } catch (e) {}
      const idx = await (await fetch(get('--archive', PAGES_BASE) + 'index.json')).json();
      const go = !cur || cur.through !== idx.through || cur.src !== SRC_HASH;
      console.log(go ? 'build' : 'skip');
      console.error(`archive through ${idx.through}; file through ${cur && cur.through}; src ${cur && cur.src} vs ${SRC_HASH}`);
    })().catch(e => { console.error(e.message); console.log('build'); });
  }
  else build({
    out: path.resolve(get('--out', path.join(PUB, 'weather-hours'))),
    stations: get('--stations', null)?.split(','),
    archive: get('--archive', PAGES_BASE),
    cache: get('--cache', null),
    jobs: +get('--jobs', 6),
  }).catch(e => { console.error('BUILD FAILED:', e.message); process.exit(1); });
}

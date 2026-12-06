#!/usr/bin/env node
/* Build 1991–2020 hourly temperature and dewpoint normals from the hourly archive.

   Reads every roster station through the site's own public/hourly-archive.js
   and public/hourly-qc.js (run here in a Node vm), so the hours are the same
   quality-controlled hours every archive tool uses.

   Method (NCEI's hourly-normals method): the normal for a calendar date and a
   local-standard-time hour is the mean of that hour over the date ±7 days in
   each of the 30 base years — up to 450 values. A normal needs at least
   MIN_N of them. Feb 29 uses Feb 28 as its centre in common years.
   Hour h is the archive's LST state cell h: the routine ob just before h:00.
   A dewpoint normal above the temperature normal is replaced by the
   temperature normal (NCEI's rule; happens at very cold sites).
   A station's variable is kept only when all 366 × 24 normals exist.

   Output (public/hourly-normals/):
     index.json — { base, pool, min, through, src, ids[], off[] }
                  off = the station's standard UTC offset in minutes
     MMDD.json  — { t: [], d: [] }: per station (index order) 24 values,
                  tenths of °F, null = no normal; hour 0..23 LST

   Usage:
     node scripts/build_hourly_normals.mjs [--out public/hourly-normals]
          [--stations KISP,KDEN] [--archive URL] [--cache DIR] [--jobs 6]
     node scripts/build_hourly_normals.mjs --check   (prints build | skip)
     node scripts/build_hourly_normals.mjs --selftest
*/
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
export const BASE = [1991, 2020];
export const POOL = 7;
export const MIN_N = 300;            // of 450 possible (two-thirds)
const VARS = ['tmpf', 'dwpf'];
const OUT_KEYS = { tmpf: 't', dwpf: 'd' };

const SRC = {
  qc: fs.readFileSync(path.join(PUB, 'hourly-qc.js'), 'utf8'),
  ha: fs.readFileSync(path.join(PUB, 'hourly-archive.js'), 'utf8'),
  roster: fs.readFileSync(path.join(PUB, 'station-roster.js'), 'utf8'),
};
const PAGES_BASE = 'https://josht3113.github.io/contextclimate-hourly-data/';
const SRC_HASH = crypto.createHash('sha256')
  .update(SRC.qc).update(SRC.ha).update(SRC.roster).update(fs.readFileSync(fileURLToPath(import.meta.url)))
  .digest('hex').slice(0, 16);

const DAY = 86400000;
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const dayNum = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);   // days since 1970-01-01

// The 366 calendar keys, Jan 1 … Dec 31 including Feb 29.
export const KEYS = (() => {
  const k = [];
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; d++) k.push([m, d]);
  return k;
})();
const keyName = ([m, d]) => String(m).padStart(2, '0') + String(d).padStart(2, '0');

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
function loadRoster() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(SRC.roster, ctx);
  return vm.runInContext('STATION_ROSTER.map(r => [...r, stationIANA(r[0], r[5])])', ctx);
}

/* Normals from a day-indexed series.
   get(v, dayNumber, hour) → value or NaN.  Returns {tmpf: Float32Array(366×24), dwpf: …}, NaN = none. */
export function normalsFrom(get, base = BASE, pool = POOL, minN = MIN_N) {
  const out = {};
  for (const v of VARS) {
    const a = new Float32Array(KEYS.length * 24).fill(NaN);
    KEYS.forEach(([m, d], ki) => {
      for (let h = 0; h < 24; h++) {
        let s = 0, n = 0;
        for (let y = base[0]; y <= base[1]; y++) {
          const c = (m === 2 && d === 29 && !leap(y)) ? dayNum(y, 2, 28) : dayNum(y, m, d);
          for (let k = -pool; k <= pool; k++) {
            const x = get(v, c + k, h);
            if (!Number.isNaN(x)) { s += x; n++; }
          }
        }
        if (n >= minN) a[ki * 24 + h] = s / n;
      }
    });
    out[v] = a;
  }
  // Where the dewpoint normal comes out above the temperature normal (very cold
  // sites, where dewpoints go missing in the coldest hours), use the temperature
  // normal instead, as NCEI's hourly normals do.
  for (let i = 0; i < out.tmpf.length; i++) if (out.dwpf[i] > out.tmpf[i]) out.dwpf[i] = out.tmpf[i];
  return out;
}

async function stationSeries(HA, sid) {
  // Map day number → index into a per-variable Float32Array covering base[0]-1 … base[1]+1.
  const y0 = BASE[0] - 1, y1 = BASE[1] + 1, d0 = dayNum(y0, 1, 1), nd = dayNum(y1 + 1, 1, 1) - d0;
  const S = {}; for (const v of VARS) S[v] = new Float32Array(nd * 24).fill(NaN);
  let years = 0;
  for (let y = y0; y <= y1; y++) {
    const L = await HA.lstYear(sid, y);
    if (!L) continue;
    years++;
    const off = (dayNum(y, 1, 1) - d0) * 24;
    for (const v of VARS) {
      const p = L.planes[v]; if (!p) continue;
      const sc = L.scale[v], o = S[v];
      for (let i = 0; i < L.n; i++) if (p[i] !== -32768) o[off + i] = p[i] / sc;
    }
  }
  return { years, get: (v, dn, h) => { const i = dn - d0; return i < 0 || i >= nd ? NaN : S[v][i * 24 + h]; } };
}

async function pool(items, jobs, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

async function build(opts) {
  const fetchShim = makeFetch(opts.archive, opts.cache);
  const roster = loadRoster().filter(r => !opts.stations || opts.stations.includes(r[0]));
  const HA0 = newArchive(fetchShim);
  const idx = await HA0.index();
  const res = new Array(roster.length).fill(null);
  const t0 = Date.now(); let done = 0;
  await pool(roster, opts.jobs, async (r, si) => {
    const sid = r[0], iana = r[6];
    const HA = newArchive(fetchShim);
    if (await HA.station(sid)) {
      const ser = await stationSeries(HA, sid);
      if (ser.years) {
        const N = normalsFrom(ser.get);
        // A variable counts only when every date and hour has a normal, so a
        // station's anomaly never comes and goes with the hour.
        let any = false;
        for (const v of VARS) {
          if (N[v].some(x => Number.isNaN(x))) N[v].fill(NaN); else any = true;
        }
        if (any) res[si] = { sid, off: HA.stdOffsetMin(iana, 2020), N };
      }
    }
    done++;
    if (done % 25 === 0 || done === roster.length) console.log(`  ${done}/${roster.length} stations · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  });

  const st = res.filter(Boolean);
  // Validation: bail rather than write a thin or broken set.
  const nT = st.filter(s => !Number.isNaN(s.N.tmpf[0])).length, nD = st.filter(s => !Number.isNaN(s.N.dwpf[0])).length;
  console.log(`stations: ${st.length}; temperature normals ${nT}; dewpoint normals ${nD}`);
  if (!opts.stations && (nT < 300 || nD < 300)) throw new Error(`only ${nT} temperature / ${nD} dewpoint normals`);
  for (const s of st) for (let i = 0; i < s.N.tmpf.length; i++) {
    const t = s.N.tmpf[i], d = s.N.dwpf[i];
    if (!Number.isNaN(t) && (t < -40 || t > 115)) throw new Error(`${s.sid} temperature normal ${t}`);
    if (!Number.isNaN(t) && !Number.isNaN(d) && d > t) throw new Error(`${s.sid} dewpoint normal above temperature`);
  }

  fs.mkdirSync(opts.out, { recursive: true });
  for (const f of fs.readdirSync(opts.out)) if (/^\d{4}\.json$/.test(f)) fs.unlinkSync(path.join(opts.out, f));
  const r1 = x => Number.isNaN(x) ? null : Math.round(x * 10);
  KEYS.forEach((k, ki) => {
    const o = {};
    for (const v of VARS) {
      const arr = [];
      for (const s of st) for (let h = 0; h < 24; h++) arr.push(r1(s.N[v][ki * 24 + h]));
      o[OUT_KEYS[v]] = arr;
    }
    fs.writeFileSync(path.join(opts.out, keyName(k) + '.json'), JSON.stringify(o));
  });
  fs.writeFileSync(path.join(opts.out, 'index.json'), JSON.stringify({
    base: BASE, pool: POOL, min: MIN_N, through: idx.through, src: SRC_HASH,
    note: 'Hourly normals: mean of the LST hour over the date ±7 days in each base year; tenths of °F; hour h = routine ob just before h:00 LST',
    ids: st.map(s => s.sid), off: st.map(s => s.off),
  }));
  console.log(`wrote ${KEYS.length} day files + index.json to ${opts.out}`);
}

function selftest() {
  // Synthetic station: T = 50 + 20·sin(annual) + 8·sin(diurnal), dewpoint 10° lower.
  const vals = (dn, h) => 50 + 20 * Math.sin(2 * Math.PI * (dn - 100) / 365.25) + 8 * Math.sin(2 * Math.PI * (h - 9) / 24);
  const get = (v, dn, h) => vals(dn, h) - (v === 'dwpf' ? 10 : 0);
  const N = normalsFrom(get);
  let bad = 0;
  const chk = (name, ok) => { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) bad++; };
  const ki = KEYS.findIndex(([m, d]) => m === 7 && d === 15);
  const expect = (() => { let s = 0, n = 0; for (let y = 1991; y <= 2020; y++) for (let k = -7; k <= 7; k++) { s += vals(dayNum(y, 7, 15) + k, 15); n++; } return s / n; })();
  chk('pooled mean matches direct mean', Math.abs(N.tmpf[ki * 24 + 15] - expect) < 1e-3);
  chk('dewpoint offset', Math.abs(N.tmpf[ki * 24 + 15] - N.dwpf[ki * 24 + 15] - 10) < 1e-3);
  chk('every cell filled', N.tmpf.every(x => !Number.isNaN(x)));
  const gap = normalsFrom((v, dn, h) => (dn % 3 === 0 ? NaN : get(v, dn, h)));
  chk('two-thirds coverage passes', gap.tmpf.every(x => !Number.isNaN(x)));
  const thin = normalsFrom((v, dn, h) => (dn % 2 === 0 ? NaN : get(v, dn, h)));
  chk('half coverage fails', thin.tmpf.every(x => Number.isNaN(x)));
  chk('366 keys incl. Feb 29', KEYS.length === 366 && KEYS.some(([m, d]) => m === 2 && d === 29));
  if (bad) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), get = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  if (a.includes('--selftest')) selftest();
  else if (a.includes('--check')) {
    let cur = null;
    try { cur = JSON.parse(fs.readFileSync(path.join(path.resolve(get('--out', path.join(PUB, 'hourly-normals'))), 'index.json'), 'utf8')); } catch (e) {}
    console.log(!cur || cur.src !== SRC_HASH ? 'build' : 'skip');
    console.error(`committed src ${cur && cur.src} vs ${SRC_HASH}`);
  }
  else build({
    out: path.resolve(get('--out', path.join(PUB, 'hourly-normals'))),
    stations: get('--stations', null)?.split(','),
    archive: get('--archive', PAGES_BASE),
    cache: get('--cache', null),
    jobs: +get('--jobs', 6),
  }).catch(e => { console.error('BUILD FAILED:', e.message); process.exit(1); });
}

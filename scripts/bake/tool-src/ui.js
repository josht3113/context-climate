/* ══ STATE + UI ════════════════════════════════════════════════════════════ */
const SNAPS = [
  { n: 'Proton', e: -15 }, { n: 'Atom', e: -10 }, { n: 'Grain', e: -3 }, { n: 'Court', e: 1 }, { n: 'Earth', e: 7 },
  { n: 'Moon', e: 9 }, { n: 'Planets', e: 13 }, { n: 'Stars', e: 17 }, { n: 'Galaxy', e: 21 }, { n: 'Universe', e: 27.2, v: 27 }];
const LANDMARKS = [[-14, 'Nucleus'], [-9, 'Crystal'], [0, 'Ball'], [5, 'Long Island'], [16, 'Light-year'], [23, 'Local Group'], [25, 'Cosmic web']];
const MODES = { full: 'Full', out: 'Out', in: 'In' };
const BASE_RATE = 0.42;     // powers of ten per second at 1×
const ST = { view: 'journey', e: E_COURT, mode: 'full', speed: 1, stopAt: false, playing: false, seg: 0, hold: 0, tween: null, done: false, hoverLadder: null };
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const stage = document.getElementById('stage'), controls = document.getElementById('controls');
let W = 800, H = 500, DPR = 1, dirty = true, ladderDirty = true;
const requestDraw = () => { dirty = true; };
const status = t => { document.getElementById('status').textContent = t; };

function pathFor(mode) {
  if (mode === 'out') return [{ to: E_MAX, r: 1 }];
  if (mode === 'in') return [{ to: E_MIN, r: 1 }];
  return [{ to: E_MAX, r: 1 }, { hold: 1.4 }, { to: E_COURT, r: 7 }, { to: E_MIN, r: 1 }];
}
function startPlay() {
  ST.tween = null;
  const P = pathFor(ST.mode);
  if (ST.done || !ST.started) {   // fresh run from the court
    ST.e = E_COURT; ST.seg = 0; ST.hold = 0; ST.done = false;
  }
  ST.started = true; ST.playing = true; buildControls();
}
function stopPlay() { ST.playing = false; buildControls(); }
function stepPlay(dt) {
  const P = pathFor(ST.mode), s = P[ST.seg];
  if (!s) { ST.playing = false; ST.done = true; buildControls(); return; }
  if (s.hold !== undefined) { ST.hold += dt; if (ST.hold >= s.hold) { ST.seg++; ST.hold = 0; } return; }
  const dir = Math.sign(s.to - ST.e) || 1, rem = Math.abs(s.to - ST.e);
  let v = BASE_RATE * ST.speed * s.r * (REDUCED ? 1.5 : 1);
  v *= clamp(0.25 + rem / 0.5, 0.25, 1);                      // ease into the end of a leg
  const travelled = Math.abs((ST.legStart ?? ST.e) - ST.e); v *= clamp(0.3 + travelled / 0.35, 0.3, 1);
  let next = ST.e + dir * v * dt;
  if (ST.stopAt && s.r === 1) {
    const hit = SNAPS.find(sn => sn.e !== ST.lastStop && (sn.e - ST.e) * dir > 1e-6 && (sn.e - next) * dir <= 0);
    if (hit) { ST.e = hit.e; ST.lastStop = hit.e; ST.playing = false; ST.legStart = undefined; buildControls(); return; }
  }
  if ((s.to - next) * dir <= 0) { ST.e = s.to; ST.seg++; ST.legStart = undefined; ST.lastStop = null; if (ST.seg >= P.length) { ST.playing = false; ST.done = true; buildControls(); } return; }
  if (ST.legStart === undefined) ST.legStart = ST.e;
  ST.e = next;
}
function goTo(e, instant) {
  ST.playing = false; ST.started = false; ST.done = false; ST.lastStop = null; ST.legStart = undefined;
  e = clamp(e, E_MIN, E_MAX);
  if (instant || REDUCED) { ST.e = e; ST.tween = null; }
  else ST.tween = { a: ST.e, b: e, t: 0, d: 0.55 + Math.min(2.6, Math.abs(e - ST.e) * 0.075) };
  buildControls(); requestDraw();
}

/* ── controls ── */
function snapHTML() {
  return SNAPS.map((s, i) => `<button class="cc-btn snap" data-i="${i}"><span class="n">${s.n}</span><span class="v">10${sup(s.v ?? s.e)}</span></button>`).join('');
}
function buildControls() {
  if (ST.view === 'ladder') {
    controls.className = 'cc-scene-bar ladder-bar';
    controls.innerHTML = `<button class="cc-btn" id="bPrint">↓ Print sheet</button><span class="hint">Click a frame to open it in Journey</span>`;
    document.getElementById('bPrint').onclick = exportPrintSheet;
    return;
  }
  controls.className = 'cc-scene-bar controls';
  const lbl = ST.playing ? ['❚❚', 'Pause'] : (ST.done ? ['↺', 'Replay'] : ['▶', 'Play']);
  controls.innerHTML = `
    <button class="cc-btn play" id="bPlay"><span class="ic">${lbl[0]}</span>${lbl[1]}</button>
    <div class="snaps" style="--n:${SNAPS.length}">${snapHTML()}</div>
    <canvas id="ruler"></canvas>
    <div class="opts">
      <div class="cc-segmented" id="modeSeg">${Object.entries(MODES).map(([k, v]) => `<button class="cc-segmented-btn${ST.mode === k ? ' is-active' : ''}" data-m="${k}">${v}</button>`).join('')}</div>
      <div class="row"><div class="cc-segmented" id="spdSeg">${[0.5, 1, 2].map(v => `<button class="cc-segmented-btn${ST.speed === v ? ' is-active' : ''}" data-s="${v}">${v === 0.5 ? '½' : v}×</button>`).join('')}</div>
      <button class="cc-btn tgl${ST.stopAt ? ' is-active' : ''}" id="bStop" title="Pause at each landmark">Stops</button></div>
    </div>`;
  document.getElementById('bPlay').onclick = () => { ST.playing ? stopPlay() : startPlay(); };
  controls.querySelectorAll('.snap').forEach(b => b.onclick = () => goTo(SNAPS[+b.dataset.i].e));
  controls.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => { ST.mode = b.dataset.m; ST.started = false; ST.done = false; ST.playing = false; buildControls(); });
  controls.querySelectorAll('#spdSeg button').forEach(b => b.onclick = () => { ST.speed = +b.dataset.s; buildControls(); });
  document.getElementById('bStop').onclick = () => { ST.stopAt = !ST.stopAt; buildControls(); };
  bindRuler(); markSnaps(); drawRuler();
}
function markSnaps() {
  controls.querySelectorAll('.snap').forEach(b => { const s = SNAPS[+b.dataset.i]; b.classList.toggle('is-active', Math.abs(ST.e - s.e) < 0.02 && !ST.tween); });
}
function rulerX(e, w) { return 26 + (e - E_MIN) / (E_MAX - E_MIN) * (w - 52); }
function drawRuler() {
  const r = document.getElementById('ruler'); if (!r) return;
  const w = r.clientWidth, h = r.clientHeight, d = window.devicePixelRatio || 1;
  if (r.width !== Math.round(w * d)) { r.width = Math.round(w * d); r.height = Math.round(h * d); }
  const c = r.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(232,228,217,0.08)'; rrect(c, 4, 4, w - 8, h - 8, 4); c.fill();
  for (let k = E_MIN; k <= 27; k++) {
    const x = rulerX(k, w), major = k % 5 === 0;
    c.strokeStyle = major ? 'rgba(232,228,217,0.55)' : 'rgba(232,228,217,0.25)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, h - 7); c.lineTo(x, h - (major ? 16 : 11)); c.stroke();
    if (major) { c.font = `700 13px ${FM}`; c.fillStyle = '#A6A499'; c.textAlign = 'center'; c.fillText('10' + sup(k), x, 17); }
  }
  // court marker
  c.fillStyle = ACC; c.beginPath(); c.arc(rulerX(E_COURT, w), h - 6, 2.5, 0, Math.PI * 2); c.fill();
  const x = rulerX(ST.e, w);
  c.strokeStyle = ACC; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 6); c.lineTo(x, h - 4); c.stroke();
  c.fillStyle = ACC; c.beginPath(); c.moveTo(x - 6, 4); c.lineTo(x + 6, 4); c.lineTo(x, 11); c.closePath(); c.fill();
}
function bindRuler() {
  const r = document.getElementById('ruler'); let drag = false;
  const set = ev => { const b = r.getBoundingClientRect(), e = E_MIN + (ev.clientX - b.left - 26) / (b.width - 52) * (E_MAX - E_MIN); ST.playing = false; ST.started = false; ST.done = false; ST.tween = null; ST.e = clamp(e, E_MIN, E_MAX); buildPlayLabel(); requestDraw(); };
  r.onpointerdown = ev => { drag = true; r.setPointerCapture(ev.pointerId); set(ev); };
  r.onpointermove = ev => { if (drag) set(ev); };
  r.onpointerup = r.onpointercancel = () => { drag = false; };
}
function buildPlayLabel() { const b = document.getElementById('bPlay'); if (b && !ST.playing) b.innerHTML = '<span class="ic">▶</span>Play'; }

/* ── card ── */
function srcFor(e) {
  if (e < 1.5) return 'Drawn to scale: quartz cell a = 0.491 nm, Si–O bond 0.161 nm; silicon-28 nucleus radius ≈ 3.1 fm; proton radius 0.84 fm.';
  if (e < 4.0) return D.src && D.src.aerial || 'Aerial imagery';
  if (e < 6.2) return D.src && D.src.s2 || 'Satellite imagery';
  if (e < 8.6) return D.src && D.src.earth || 'Earth imagery';
  if (e < 15.5) return 'Positions for Mon June 15, 2026, 2:30 PM EDT, looking straight up from North Shore High School: ' + (D.src && D.src.pos || 'JPL ephemerides') + '.';
  if (e < 20.0) return 'Stars: HYG database v4.0 (astronexus, CC BY-SA 4.0), compiled from the Hipparcos, Yale Bright Star and Gliese catalogs.';
  if (e < 24.1) return 'Milky Way and Andromeda: particle models (spiral arm radii from Reid et al. 2019; Sun 8.15 kpc from the center). Positions of other galaxies: catalog values.';
  if (e < 25.4) return D.src && D.src.web || 'Galaxies: 2MASS Redshift Survey (Huchra et al. 2012).';
  return (D.src && D.src.web ? D.src.web + ' ' : '') + 'Observable universe radius 46.5 billion light-years (comoving).';
}
let lastCard = '';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function cardRows(e) {
  const w = Math.pow(10, e);
  const rows = [
    { l: 'Power of ten (m)', v: pow10Label(e) },
    { l: 'Width of view', v: fmtLength(w), i: sci(w) + ' m' },
    { l: 'Light crossing time', v: fmtTime(w / C_LIGHT), long: true },
    { l: 'In view', v: INVIEW.length ? INVIEW.slice(0, 6).join(' · ') : '—', long: true }];
  return rows;
}
function renderCard(e) {
  const rows = cardRows(e), note = e >= 24 ? 'Light crossing time ignores the expansion of space.' : '';
  const key = JSON.stringify(rows) + note + srcFor(e);
  if (key === lastCard) return; lastCard = key;
  document.getElementById('card').innerHTML = rows.map(r =>
    `<div class="cc-kv${r.long ? ' stack' : ''}"><div class="cc-kv-l">${esc(r.l)}</div><div class="cc-kv-v">${esc(r.v)}${r.i ? `<i>${esc(r.i)}</i>` : ''}</div></div>`).join('') +
    (note ? `<div class="note">${esc(note)}</div>` : '') + `<div class="cc-card-src">${esc(srcFor(e))}</div>`;
}

/* ── stage sizing + loop ── */
function resize() {
  const r = stage.getBoundingClientRect(); DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(200, Math.round(r.width)); H = Math.max(150, Math.round(r.height));
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); dirty = true; drawRuler();
}
let lastT = performance.now(), lastE = null;
function frame(t) {
  const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  if (ST.tween) { const T = ST.tween; T.t += dt / T.d; ST.e = lerp(T.a, T.b, easeIO(clamp(T.t, 0, 1))); if (T.t >= 1) { ST.e = T.b; ST.tween = null; markSnaps(); } }
  else if (ST.playing) stepPlay(dt);
  if (ST.e !== lastE) { dirty = true; lastE = ST.e; }
  if (dirty && ST.view === 'journey') {
    dirty = false; preload(ST.e);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); compose(ctx, W, H, ST.e);
    renderCard(ST.e); drawRuler(); markSnaps();
  }
  if (ST.view === 'ladder' && ladderDirty) renderLadder();
  requestAnimationFrame(frame);
}
/* stage input: wheel / drag zoom, keys */
cv.addEventListener('wheel', ev => { ev.preventDefault(); ST.playing = false; ST.started = false; ST.tween = null; ST.e = clamp(ST.e + ev.deltaY * 0.0016 * (ev.deltaMode ? 30 : 1), E_MIN, E_MAX); buildPlayLabel(); requestDraw(); }, { passive: false });
{ let y0 = null, e0 = 0;
  cv.addEventListener('pointerdown', ev => { y0 = ev.clientY; e0 = ST.e; cv.setPointerCapture(ev.pointerId); });
  cv.addEventListener('pointermove', ev => { if (y0 === null) return; const dy = ev.clientY - y0; if (Math.abs(dy) < 2) return; ST.playing = false; ST.started = false; ST.tween = null; ST.e = clamp(e0 + dy / 120, E_MIN, E_MAX); requestDraw(); });
  cv.addEventListener('pointerup', () => { y0 = null; }); cv.addEventListener('pointercancel', () => { y0 = null; }); }
window.addEventListener('keydown', ev => {
  if (ST.view !== 'journey' || ev.target.tagName === 'INPUT') return;
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') { goTo(Math.round(ST.e) + 1 > ST.e + 0.01 ? Math.floor(ST.e + 1e-6) + 1 : ST.e + 1); ev.preventDefault(); }
  else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') { goTo(Math.ceil(ST.e - 1e-6) - 1); ev.preventDefault(); }
  else if (ev.key === ' ') { ST.playing ? stopPlay() : startPlay(); ev.preventDefault(); }
});

/* ── views ── */
function setView(v) {
  ST.view = v; ST.playing = false;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('is-active', b.dataset.view === v));
  document.getElementById('ladder').hidden = v !== 'ladder'; cv.style.visibility = v === 'ladder' ? 'hidden' : 'visible';
  ['bGIF', 'bMP4'].forEach(id => document.getElementById(id).disabled = v === 'ladder');
  buildControls(); dirty = true; ladderDirty = true; lastCard = '';
  if (v === 'ladder') renderCard(ST.hoverLadder ?? ST.e);
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => setView(b.dataset.view));

/* ── ladder: every power of ten from 10⁻¹⁵ m to 10²⁷ m ── */
const LADDER = []; for (let k = E_MIN; k <= 27; k++) LADDER.push(k);
let ladderBuilt = false, ladderJob = 0;
function buildLadder() {
  const L = document.getElementById('ladder');
  L.innerHTML = LADDER.map(k => `<div class="lc" data-e="${k}"><canvas width="320" height="200"></canvas><div class="cap"><b>10${sup(k)} m</b><span>${esc(fmtLength(Math.pow(10, k)))}</span></div></div>`).join('');
  L.querySelectorAll('.lc').forEach(el => {
    el.onclick = () => { setView('journey'); goTo(+el.dataset.e, true); };
    el.onmouseenter = () => { ST.hoverLadder = +el.dataset.e; INVIEW = el._inview || []; lastCard = ''; renderCard(ST.hoverLadder); };
  });
  ladderBuilt = true;
}
function renderLadder() {
  if (!ladderBuilt) buildLadder();
  ladderDirty = false; const job = ++ladderJob, cells = [...document.querySelectorAll('#ladder .lc')];
  let i = 0;
  const next = () => {
    if (job !== ladderJob || ST.view !== 'ladder' || i >= cells.length) return;
    const el = cells[i++], cvs = el.querySelector('canvas'), c = cvs.getContext('2d'), e = +el.dataset.e;
    preload(e); c.setTransform(2, 0, 0, 2, 0, 0); compose(c, 160, 100, e, { labels: false, chips: false, k: 0.5 }); el._inview = INVIEW.slice();
    setTimeout(next, 0);
  };
  next();
}

/* ── init ── */
async function loadData() {
  try {
    const j = async p => (await fetch(DATA + p)).json(), bin = async (p, T) => new T(await (await fetch(DATA + p)).arrayBuffer());
    D.scene = await j('scene.json');
    const man = await j('manifest.json'); LEVELS = man.levels.map(L => ({ ...L })); WEB = (man.web || []).map(L => ({ ...L })); D.src = man.src || {};
    D.mwMeta = await j('mw_meta.json');
    preload(ST.e); requestDraw(); ladderDirty = true;
    // moon texture
    if (man.moon) { const im = new Image(); im.src = DATA + man.moon; await im.decode(); const t = document.createElement('canvas'); t.width = im.width; t.height = im.height; const tc = t.getContext('2d'); tc.drawImage(im, 0, 0);
      D.moonTex = { w: im.width, h: im.height, d: tc.getImageData(0, 0, im.width, im.height).data }; D.moonFrame = D.scene.moon_frame; }
    D.stars = await bin('stars.f32', Float32Array); D.starCi = await bin('stars_ci.u8', Uint8Array); D.starNames = await j('star_names.json');
    D.mw = { q: await bin('mw.i16', Int16Array), m: await bin('mw.u8', Uint8Array) };
    D.m31 = { q: await bin('m31.i16', Int16Array), m: await bin('m31.u8', Uint8Array) };
    requestDraw(); ladderDirty = true; status('');
  } catch (err) { console.error(err); status('data failed to load'); }
}
function urlParams() {
  const p = new URLSearchParams(location.search);
  try { const h = window.top.location.hash || '', i = h.indexOf('?'); if (i >= 0) new URLSearchParams(h.slice(i + 1)).forEach((v, k) => { if (!p.has(k)) p.set(k, v); }); } catch (e) {}
  return p;
}
{
  const p = urlParams();
  if (p.has('e') && isFinite(parseFloat(p.get('e')))) ST.e = clamp(parseFloat(p.get('e')), E_MIN, E_MAX);
  if (MODES[p.get('mode')]) ST.mode = p.get('mode');
  window.addEventListener('resize', resize); new ResizeObserver(resize).observe(stage);
  resize(); buildControls(); renderCard(ST.e);
  if (p.get('view') === 'ladder') setView('ladder');
  status('loading…'); loadData();
  requestAnimationFrame(frame);
}

/* ══ EXPORTS ═══════════════════════════════════════════════════════════════ */
function saveBlob(b, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
const tick = () => new Promise(r => setTimeout(r, 0));
let busy = false;
function setBusy(b) { busy = b; ['bPNG', 'bGIF', 'bMP4'].forEach(id => { document.getElementById(id).disabled = b || (id !== 'bPNG' && ST.view === 'ladder'); }); }
const slugE = e => 'orders-of-magnitude-10e' + (Math.round(e * 10) / 10).toString().replace('.', 'p').replace('-', 'minus');
function footer(c, W, H, k, text) {
  c.font = `500 ${12 * k}px ${FM}`; c.fillStyle = '#948F82'; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
  c.fillText(text, W - 14 * k, H - 10 * k);
}
async function waitImages(e) { preload(e); for (let i = 0; i < 40; i++) { const pend = [...LEVELS, ...WEB].filter(L => L.img && !L.ok && L.img.complete === false); if (!pend.length) break; await new Promise(r => setTimeout(r, 100)); } }
async function exportPNG() {
  if (busy) return; setBusy(true); ST.playing = false; status('rendering…'); await tick();
  try {
    if (ST.view === 'ladder') { const b = await ladderSheet(2560, 1440, 9); saveBlob(b, 'orders-of-magnitude-ladder.png'); status('PNG ' + (b.size / 1e6).toFixed(1) + ' MB'); return; }
    await waitImages(ST.e);
    const oc = document.createElement('canvas'); oc.width = 2560; oc.height = 1440; const c = oc.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0); compose(c, 1280, 720, ST.e, { pbScale: 1.5 }); footer(c, 1280, 720, 1, 'contextclimate.io · Orders of Magnitude');
    const b = await new Promise(r => oc.toBlob(r, 'image/png')); saveBlob(b, slugE(ST.e) + '.png'); status('PNG ' + (b.size / 1e6).toFixed(1) + ' MB');
  } catch (err) { console.error(err); status('PNG failed'); }
  finally { setBusy(false); requestDraw(); }
}
/* contact sheet of every power of ten */
async function ladderSheet(Wp, Hp, cols, portrait) {
  const oc = document.createElement('canvas'); oc.width = Wp; oc.height = Hp; const c = oc.getContext('2d');
  c.fillStyle = portrait ? '#FFFFFF' : '#141815'; c.fillRect(0, 0, Wp, Hp);
  const k = Wp / (portrait ? 850 : 1280), padX = 30 * k, top = 76 * k, gap = 10 * k;
  c.fillStyle = portrait ? '#111' : INK; c.font = `700 ${26 * k}px ${FD}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText('Orders of Magnitude', padX, 40 * k);
  c.font = `500 ${12 * k}px ${FM}`; c.fillStyle = portrait ? '#444' : '#A6A499'; c.textAlign = 'right';
  c.fillText('North Shore High School · Mon June 15, 2026, 2:30 PM EDT · contextclimate.io', Wp - padX, 60 * k);
  const rows = Math.ceil(LADDER.length / cols), cw = (Wp - padX * 2 - gap * (cols - 1)) / cols, capH = 40 * k;
  const ch = Math.min(cw * 10 / 16, (Hp - top - 20 * k - rows * (capH + gap)) / rows);
  const cellW = ch * 1.6, x0 = (Wp - (cellW * cols + gap * (cols - 1))) / 2;
  const tmp = document.createElement('canvas'), tw = Math.round(cellW / k * 2), th = Math.round(ch / k * 2); tmp.width = tw * 2; tmp.height = th * 2;
  const tc = tmp.getContext('2d');
  for (let i = 0; i < LADDER.length; i++) {
    const e = LADDER[i], col = i % cols, row = Math.floor(i / cols), x = x0 + col * (cellW + gap), y = top + row * (ch + capH + gap);
    await waitImages(e); tc.setTransform(2, 0, 0, 2, 0, 0); compose(tc, tw, th, e, { labels: false, chips: false });
    c.drawImage(tmp, x, y, cellW, ch);
    c.strokeStyle = portrait ? '#999' : 'rgba(232,228,217,0.25)'; c.lineWidth = 1; c.strokeRect(x, y, cellW, ch);
    c.textAlign = 'left'; c.fillStyle = portrait ? '#111' : INK; c.font = `700 ${15 * k}px ${FM}`; c.fillText('10' + sup(e) + ' m', x + 2 * k, y + ch + 17 * k);
    c.fillStyle = portrait ? '#333' : '#A6A499'; c.font = `500 ${12.5 * k}px ${FB}`; c.fillText(fmtLength(Math.pow(10, e)), x + 2 * k, y + ch + 33 * k);
    if (i % 3 === 0) { status(`rendering ${i + 1}/${LADDER.length}`); await tick(); }
  }
  return await new Promise(r => oc.toBlob(r, 'image/png'));
}
async function exportPrintSheet() {
  if (busy) return; setBusy(true); status('rendering…'); await tick();
  try { const b = await ladderSheet(2550, 3300, 6, true); saveBlob(b, 'orders-of-magnitude-print-sheet.png'); status('Print sheet ' + (b.size / 1e6).toFixed(1) + ' MB'); }
  catch (err) { console.error(err); status('Print sheet failed'); }
  finally { setBusy(false); }
}
/* the current play mode as a list of exponents */
function sweepE(step) {
  const out = [E_COURT]; let e = E_COURT;
  for (const s of pathFor(ST.mode)) {
    if (s.hold !== undefined) { for (let i = 0; i < Math.round(s.hold / (step / BASE_RATE)); i++) out.push(e); continue; }
    const dir = Math.sign(s.to - e), st = step * s.r;
    while ((s.to - e) * dir > st) { e += dir * st; out.push(e); }
    e = s.to; out.push(e);
  }
  return out;
}
async function exportGIF() {
  if (busy || ST.view === 'ladder') return; setBusy(true); ST.playing = false; status('rendering…'); await tick();
  const Wg = 960, Hg = 540, oc = document.createElement('canvas'); oc.width = Wg; oc.height = Hg; const c = oc.getContext('2d', { willReadFrequently: true });
  const es = sweepE(0.25), raw = [], delays = [];
  try {
    for (let i = 0; i < es.length; i++) {
      await waitImages(es[i]); c.setTransform(1, 0, 0, 1, 0, 0); compose(c, Wg, Hg, es[i]);
      raw.push(c.getImageData(0, 0, Wg, Hg).data); delays.push(i === 0 || i === es.length - 1 ? 150 : 8);
      if (i % 3 === 0) { status(`rendering ${i + 1}/${es.length}`); await tick(); }
    }
    status('building palette…'); await tick();
    const { pal, lut } = buildPalette(raw.filter((_, i) => i % 3 === 0 || i === raw.length - 1));
    const out = []; let prev = null;
    for (let i = 0; i < raw.length; i++) {
      const d = raw[i], n = Wg * Hg, ix = new Uint8Array(n);
      for (let y = 0, p = 0; y < Hg; y++) for (let x = 0; x < Wg; x++, p++) { const q = p * 4, o = BAYER[((y & 3) << 2) | (x & 3)];
        ix[p] = lut[((clamp(d[q] + o, 0, 255) >> 3) << 10) | ((clamp(d[q + 1] + o, 0, 255) >> 3) << 5) | (clamp(d[q + 2] + o, 0, 255) >> 3)]; }
      if (!prev) out.push({ x: 0, y: 0, w: Wg, h: Hg, ix, delay: delays[i] });
      else {
        let x0 = Wg, y0 = Hg, x1 = -1, y1 = -1;
        for (let y = 0; y < Hg; y++) for (let x = 0; x < Wg; x++) { const p = y * Wg + x; if (ix[p] !== prev[p]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        if (x1 < 0) out[out.length - 1].delay += delays[i];
        else { const fw = x1 - x0 + 1, fh = y1 - y0 + 1, sub = new Uint8Array(fw * fh);
          for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const p = (y + y0) * Wg + x + x0; sub[y * fw + x] = ix[p] === prev[p] ? 255 : ix[p]; }
          out.push({ x: x0, y: y0, w: fw, h: fh, ix: sub, delay: delays[i] }); }
      }
      prev = ix;
      if (i % 4 === 0) { status(`encoding ${i + 1}/${raw.length}`); await tick(); }
    }
    const bytes = gifBytes(Wg, Hg, pal, out);
    saveBlob(new Blob([bytes], { type: 'image/gif' }), 'orders-of-magnitude-' + ST.mode + '.gif'); status('GIF ' + (bytes.length / 1e6).toFixed(1) + ' MB');
  } catch (err) { console.error(err); status('GIF failed'); }
  finally { setBusy(false); requestDraw(); }
}
async function exportMP4() {
  if (busy || ST.view === 'ladder') return;
  if (typeof VideoEncoder === 'undefined' || typeof Mp4Muxer === 'undefined') { status('MP4 needs a newer browser'); return; }
  setBusy(true); ST.playing = false; status('preparing…'); await tick();
  const Wm = 1920, Hm = 1080, FPS = 30, oc = document.createElement('canvas'); oc.width = Wm; oc.height = Hm; const c = oc.getContext('2d');
  const es = sweepE(1 / 45);
  for (let i = 0; i < 30; i++) es.push(es[es.length - 1]);
  try {
    let codec = null, mux = null;
    for (const [cs, mc] of [['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['vp09.00.40.08', 'vp9']]) {
      const cfg = { codec: cs, width: Wm, height: Hm, bitrate: 10e6, framerate: FPS };
      try { const s = await VideoEncoder.isConfigSupported(cfg); if (s.supported) { codec = cfg; mux = mc; break; } } catch (e) {}
    }
    if (!codec) { status('MP4 not supported here'); return; }
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: mux, width: Wm, height: Hm }, fastStart: 'in-memory' });
    let err = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { err = e; } });
    enc.configure(codec);
    for (let i = 0; i < es.length; i++) {
      if (i % 15 === 0) await waitImages(es[i]);
      c.setTransform(1.5, 0, 0, 1.5, 0, 0); compose(c, 1280, 720, es[i]);
      const vf = new VideoFrame(oc, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(vf, { keyFrame: i % 60 === 0 }); vf.close();
      while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 5));
      if (err) throw err;
      if (i % 10 === 0) { status(`encoding ${i + 1}/${es.length}`); await tick(); }
    }
    await enc.flush(); muxer.finalize();
    const buf = muxer.target.buffer;
    saveBlob(new Blob([buf], { type: 'video/mp4' }), 'orders-of-magnitude-' + ST.mode + '.mp4'); status('MP4 ' + (buf.byteLength / 1e6).toFixed(1) + ' MB');
  } catch (e) { console.error(e); status('MP4 failed'); }
  finally { setBusy(false); requestDraw(); }
}
document.getElementById('bPNG').onclick = exportPNG;
document.getElementById('bGIF').onclick = exportGIF;
document.getElementById('bMP4').onclick = exportMP4;

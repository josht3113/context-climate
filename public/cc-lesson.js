/* ContextClimate — printable lesson sheets (cc-lesson.js)
 *
 * Lays a lesson out as a black & white, letter-size, portrait PDF on top of cc-print.js.
 * Load after cc-print.js and the lesson's own data file (lessons/<tool>.js, which sets window.CC_LESSONS[id]).
 *
 * CCLesson.build(lesson, { sections:[ids], teacher:bool, answers:{...}, images:{id:{data,w,h}} }) → jsPDF document
 * CCLesson.loadImages(lesson) → images map for build(); a picture that is not on the server prints as a labeled frame
 *
 * A lesson is { title, course, imgDir, figures:{ id: (d, P, x, y, w, h) => draws in that box }, sections:[{ id, label, blocks:[...] }] }.
 * A lesson whose sheet depends on which parts are chosen gives assemble(ids, { teacher }) → { title, sections } instead of sections;
 *   ids are then the lesson's own part ids (none given = everything).
 * Block types (t): day, ask, part, sub, p, step, bul, q, blanks, tbl, given, check, choices, circle,
 *   img, beakers, graph, cq, guide, sp.   In text, **bold** marks bold.
 * Teacher copy: tbl / blanks / check / choices / circle take their values from answers[blk.ans] when
 *   blk.ans is set, otherwise from blk.key; q prints blk.key on its answer lines; guide prints only there.
 */
(function () {
'use strict';
const W = 612, H = 792, MX = 54, TOP = 62, BOT = 54, CW = W - 2 * MX;
const BODY = 10.4, LEAD = 14.2, RULE = 21;
let P, K, S, M, L;

/* ── rich text: **bold** runs, wrapped to a width ── */
function runs(str) { const out = []; let b = false; String(str).split(/(\*\*)/).forEach(tok => { if (tok === '**') b = !b; else if (tok) out.push({ t: tok, b }); }); return out; }
function wrap(d, str, width, o) { o = o || {}; const s = o.s || BODY, lines = [[]]; let x = 0, gap = false;
  const sp = P.textW(d, ' ', { s, f: o.f });
  for (const r of runs(str)) { const bold = r.b || !!o.b;
    for (const part of r.t.split(/(\n| +)/)) { if (!part) continue;
      if (part === '\n') { lines.push([]); x = 0; gap = false; continue; }
      if (part[0] === ' ') { gap = true; continue; }
      const w = P.textW(d, part, { s, b: bold, f: o.f });
      if (gap && x > 0) { if (x + sp + w > width) { lines.push([]); x = 0; } else x += sp; }      // a run that starts mid-word (bold followed by a period) stays attached
      lines[lines.length - 1].push({ t: part, b: bold, x }); x += w; gap = false; } }
  return lines; }
function drawLines(d, lines, x, y, o) { o = o || {}; const s = o.s || BODY, lead = o.lead || LEAD;
  lines.forEach((ln, i) => ln.forEach(seg => P.text(d, seg.t, x + seg.x, y + s * 0.82 + i * lead, { s, b: seg.b, f: o.f, c: o.c }))); }
const hLines = (lines, lead) => lines.length * (lead || LEAD);

/* small vector marks, so the sheet does not depend on symbol glyphs in the PDF fonts */
function arrowMark(d, x, y) { d.setFillColor(K); d.moveTo(x, y - 6.6); d.lineTo(x + 7.4, y - 3.4); d.lineTo(x, y - 0.2); d.lineTo(x + 1.9, y - 3.4); d.close(); d.fill(); }
function box(d, x, y, sz, on) { P.pen(d, { w: 0.8, c: K }); d.rect(x, y, sz, sz, 'S');
  if (on) { P.pen(d, { w: 1.6, c: K, cap: 'round' }); d.moveTo(x + 1.8, y + sz * 0.55); d.lineTo(x + sz * 0.42, y + sz - 1.8); d.lineTo(x + sz - 1.2, y + 1.4); d.stroke(); } }
function rule(d, x0, x1, y) { P.pen(d, { w: 0.5, c: S }); d.moveTo(x0, y); d.lineTo(x1, y); d.stroke(); }
const ansText = (d, s, x, y, o) => P.text(d, s, x, y, Object.assign({ f: 'CourierPrime', b: true, s: 10.5 }, o || {}));

/* ── blocks: each returns { h, draw(x, y) } for a column of width w ── */
const B = {};
B.sp = (d, b) => ({ h: b.h || 8, draw() {} });
B.day = (d, b, w) => ({ h: 30, draw(x, y) { P.text(d, b.text, x, y + 17, { f: 'ZillaSlab', b: true, s: 15 }); P.pen(d, { w: 1.1, c: K }); d.moveTo(x, y + 23); d.lineTo(x + w, y + 23); d.stroke(); } });
B.ask = (d, b, w) => { const ls = wrap(d, b.text, w, { s: 11, b: true }); return { h: hLines(ls, 15) + 8, draw(x, y) { drawLines(d, ls, x, y, { s: 11, lead: 15 }); } }; };
B.part = (d, b, w) => { const ls = wrap(d, b.text, w, { s: 11.6, b: true }); return { h: hLines(ls, 15.5) + 12, draw(x, y) { drawLines(d, ls, x, y + 6, { s: 11.6, lead: 15.5 }); } }; };
B.sub = (d, b, w) => { const ls = wrap(d, b.text, w, { b: true }); return { h: hLines(ls) + 7, draw(x, y) { drawLines(d, ls, x, y + 3); } }; };
B.p = (d, b, w) => { const ind = b.indent || 0, ls = wrap(d, b.text, w - ind, { b: b.b }); return { h: hLines(ls) + (b.gap == null ? 7 : b.gap), draw(x, y) { drawLines(d, ls, x + ind, y); } }; };
B.step = (d, b, w) => { const ls = wrap(d, b.text, w - 16); return { h: hLines(ls) + 3, draw(x, y) { arrowMark(d, x + 1, y + BODY * 0.86); drawLines(d, ls, x + 16, y); } }; };
B.bul = (d, b, w) => { const items = b.items.map(t => wrap(d, t, w - 30)); return { h: items.reduce((a, ls) => a + hLines(ls) + 2, 0) + 6,
  draw(x, y) { let yy = y; for (const ls of items) { d.setFillColor(K); d.circle(x + 20, yy + BODY * 0.55, 1.6, 'F'); drawLines(d, ls, x + 30, yy); yy += hLines(ls) + 2; } } }; };

/* question: number, text, then ruled answer lines or blank working space */
B.q = (d, b, w, ctx) => { const ind = 20, ls = wrap(d, b.text, w - ind), n = b.lines || 0, sp = b.space || 0;
  const key = ctx.teacher && b.key ? wrap(d, b.key, w - ind - 4, { f: 'CourierPrime', b: true, s: 10 }) : null;
  const rows = Math.max(n, key ? key.length : 0);
  return { h: hLines(ls) + 3 + rows * RULE + sp + 8, draw(x, y) { if (b.n != null) P.text(d, b.n + '.', x, y + BODY * 0.82, { s: BODY, b: true });
    drawLines(d, ls, x + ind, y); let yy = y + hLines(ls) + 3;
    for (let i = 0; i < rows; i++) { rule(d, x + ind, x + w, yy + RULE - 4); if (key && key[i]) key[i].forEach(seg => ansText(d, seg.t, x + ind + 2 + seg.x, yy + RULE - 7.5, { s: 10 })); yy += RULE; } } }; };

/* a row of labeled blanks:  Air temperature: ______ °C     Dew point: ______ °C */
B.blanks = (d, b, w, ctx) => { if (b.teacherOnly && !ctx.teacher) return { h: 0, draw() {} }; const vals = ctx.teacher ? (b.ans ? ctx.answers[b.ans] : b.key) : null, ind = b.indent == null ? 20 : b.indent, bw = b.bw || 62;
  const cells = b.items.map(it => ({ l: it.l || '', u: it.u || '', lw: it.l ? P.textW(d, it.l, { s: BODY }) + 5 : 0, uw: it.u ? P.textW(d, it.u, { s: BODY }) + 4 : 0 }));
  const rowsOf = () => { const out = [[]]; let x = 0; cells.forEach((c, i) => { const cw = c.lw + bw + c.uw + 22; if (x > 0 && x + cw - 22 > w - ind) { out.push([]); x = 0; } out[out.length - 1].push({ c, i, x }); x += cw; }); return out; };
  const rows = rowsOf();
  return { h: rows.length * 22 + (b.gap == null ? 6 : b.gap), draw(x, y) { rows.forEach((row, r) => { const yb = y + 15 + r * 22; row.forEach(({ c, i, x: cx }) => { const x0 = x + ind + cx;
    if (c.l) P.text(d, c.l, x0, yb, { s: BODY }); rule(d, x0 + c.lw, x0 + c.lw + bw, yb + 2); if (c.u) P.text(d, c.u, x0 + c.lw + bw + 4, yb, { s: BODY });
    if (vals && vals[i] != null) ansText(d, String(vals[i]), x0 + c.lw + bw / 2, yb - 1, { a: 'center' }); }); }); } }; };

/* ruled table. given: all cells printed. tbl: null cells are blank to write in; the teacher copy fills them */
function tableBlock(d, b, w, ctx, writeIn) { const n = b.head.length, rel = b.cw || b.head.map(() => 1), tot = rel.reduce((a, v) => a + v, 0), tw = b.w ? Math.min(w, b.w) : w;
  const cw = rel.map(v => v / tot * tw), hs = b.hs || 8.6, rh = b.rh || (writeIn ? 23 : 18);
  const heads = b.head.map((h, i) => wrap(d, h, cw[i] - 8, { s: hs, b: true })), hh = Math.max(...heads.map(ls => ls.length)) * (hs + 2.2) + 9;
  const fill = writeIn && ctx.teacher ? (b.ans ? ctx.answers[b.ans] : b.key) : null;
  return { h: hh + b.rows.length * rh + 10, draw(x, y) { const cx = [x]; cw.forEach(v => cx.push(cx[cx.length - 1] + v));
    d.setFillColor('#ececec'); d.rect(x, y, tw, hh, 'F');
    heads.forEach((ls, i) => { const top = y + (hh - ls.length * (hs + 2.2)) / 2 + 1; ls.forEach((ln, k) => { const lw = ln.length ? ln[ln.length - 1].x + P.textW(d, ln[ln.length - 1].t, { s: hs, b: true }) : 0;
      ln.forEach(seg => P.text(d, seg.t, (cx[i] + cx[i + 1]) / 2 - lw / 2 + seg.x, top + hs * 0.82 + k * (hs + 2.2), { s: hs, b: true })); }); });
    b.rows.forEach((row, r) => { const yb = y + hh + r * rh + rh / 2 + 3.6; row.forEach((c, i) => { const mid = (cx[i] + cx[i + 1]) / 2;
      if (c != null && c !== '') { const first = i === 0 && b.rowHead; P.text(d, String(c), first ? cx[i] + 5 : mid, yb, { s: first ? 9 : 10, b: first, f: first ? 'PublicSans' : 'CourierPrime', a: first ? 'left' : 'center' }); }
      else if (fill && fill[r] && fill[r][i] != null) { const v = String(fill[r][i]); let fs = 10.5; while (fs > 7 && P.textW(d, v, { s: fs, b: true, f: 'CourierPrime' }) > cw[i] - 5) fs -= 0.5; ansText(d, v, mid, yb, { a: 'center', s: fs }); } }); });
    P.pen(d, { w: 0.5, c: K }); for (let r = 0; r <= b.rows.length; r++) { d.moveTo(x, y + hh + r * rh); d.lineTo(x + tw, y + hh + r * rh); } cx.forEach(v => { d.moveTo(v, y); d.lineTo(v, y + hh + b.rows.length * rh); }); d.stroke();
    P.pen(d, { w: 0.9, c: K }); d.rect(x, y, tw, hh + b.rows.length * rh, 'S'); } }; }
B.tbl = (d, b, w, ctx) => tableBlock(d, b, w, ctx, true);
B.given = (d, b, w, ctx) => tableBlock(d, b, w, ctx, false);

B.check = (d, b, w, ctx) => { const on = ctx.teacher ? (b.ans ? ctx.answers[b.ans] : b.key) : null, items = b.items.map(t => wrap(d, t, w - 44));
  return { h: items.reduce((a, ls) => a + hLines(ls) + 5, 0) + 5, draw(x, y) { let yy = y; items.forEach((ls, i) => { box(d, x + 22, yy + 1.2, 9.5, !!(on && on[i])); drawLines(d, ls, x + 40, yy); yy += hLines(ls) + 5; }); } }; };

/* three columns of choices, then one blank per column */
B.choices = (d, b, w, ctx) => { const vals = ctx.teacher ? (b.ans ? ctx.answers[b.ans] : b.key) : null, n = b.head.length, tw = Math.min(w - 20, 132 * n), cw = tw / n, rh = 17;
  return { h: (b.rows.length + 1) * rh + 34, draw(x, y) { const x0 = x + 20; d.setFillColor('#ececec'); d.rect(x0, y, tw, rh, 'F');
    b.head.forEach((h, i) => P.text(d, h, x0 + cw * i + cw / 2, y + 12, { s: 9, b: true, a: 'center' }));
    b.rows.forEach((row, r) => row.forEach((c, i) => P.text(d, c, x0 + cw * i + cw / 2, y + rh * (r + 1) + 12, { s: 10, a: 'center' })));
    P.pen(d, { w: 0.5, c: K }); for (let r = 0; r <= b.rows.length + 1; r++) { d.moveTo(x0, y + r * rh); d.lineTo(x0 + tw, y + r * rh); } for (let i = 0; i <= n; i++) { d.moveTo(x0 + cw * i, y); d.lineTo(x0 + cw * i, y + rh * (b.rows.length + 1)); } d.stroke();
    const yb = y + rh * (b.rows.length + 1) + 22, seg = (w - 20) / n;
    b.head.forEach((h, i) => { const lab = h.replace(/^Choices /, 'Choice ') + ':', lw = P.textW(d, lab, { s: BODY }) + 5, xs = x0 + seg * i; P.text(d, lab, xs, yb, { s: BODY }); rule(d, xs + lw, xs + seg - 12, yb + 2);
      if (vals && vals[i] != null) ansText(d, String(vals[i]), xs + lw + (seg - 12 - lw) / 2, yb - 1, { a: 'center' }); }); } }; };

/* "circle one of each pair" rows; the teacher copy rings the key */
B.circle = (d, b, w, ctx) => { const key = ctx.teacher ? b.key : null, rh = 21;
  return { h: b.rows.length * rh + 10, draw(x, y) { b.rows.forEach((r, i) => { const yb = y + 15 + i * rh; let cx = x + 22; P.text(d, r.l + ':', cx, yb, { s: BODY, b: true }); cx += 30;
    [r.a, 'OR', r.b].forEach((t, k) => { const bold = k === 1, tw = P.textW(d, t, { s: BODY, b: bold }); P.text(d, t, cx, yb, { s: BODY, b: bold });
      if (key && k !== 1 && key[i] === (k === 0 ? 'a' : 'b')) { P.pen(d, { w: 1, c: K }); d.ellipse(cx + tw / 2, yb - 3.4, tw / 2 + 8, 9, 'S'); } cx += tw + 18; }); }); } }; };

/* picture: a figure drawn by the lesson (lesson.figures[id]), an image file, or a labeled frame when neither is there */
B.img = (d, b, w, ctx) => { const cells = (b.ids || [b.id]).map((id, i) => ({ id, cap: (b.caps || [b.cap])[i], credit: (b.credits || [b.credit])[i], im: ctx.images[id], fig: ctx.figures[id] })), gap = 12,
    cw = (Math.min(w, b.w || w) - gap * (cells.length - 1)) / cells.length, bh = b.h || 150, cr = cells.some(c => c.credit) ? 10 : 0;
  return { h: bh + cr + 12, draw(x, y) { const x0 = x + (w - (cw * cells.length + gap * (cells.length - 1))) / 2; cells.forEach((c, i) => { const cx = x0 + i * (cw + gap); let right = cx + cw;
    if (c.fig) c.fig(d, P, cx, y, cw, bh);
    else if (c.im) { const a = c.im.w / c.im.h; let iw = cw, ih = cw / a; if (ih > bh) { ih = bh; iw = bh * a; } d.addImage(c.im.data, c.im.fmt, cx + (cw - iw) / 2, y + (bh - ih) / 2, iw, ih, c.id, 'FAST'); right = cx + (cw + iw) / 2; }
    else { P.pen(d, { w: 0.6, c: M, dash: [3, 3] }); d.rect(cx, y, cw, bh, 'S'); d.setLineDashPattern([], 0); const ls = wrap(d, 'Picture: ' + c.cap, cw - 24, { s: 9 }); drawLines(d, ls, cx + 12, y + bh / 2 - hLines(ls, 12) / 2, { s: 9, lead: 12, c: S }); }
    if (c.credit) P.text(d, c.credit, right, y + bh + 8, { s: 6.6, c: S, a: 'right' }); }); } }; };

/* three beakers to shade, with a "How full?" blank under each */
B.beakers = (d, b, w, ctx) => { const vals = ctx.teacher && b.ans ? ctx.answers[b.ans] : null, sizes = b.sizes, bh = 118;
  return { h: bh + 56, draw(x, y) { const seg = w / sizes.length; sizes.forEach((s, i) => { const cx = x + seg * i + seg / 2, bw = s.w, hgt = s.h, x0 = cx - bw / 2, yb = y + bh;
    P.pen(d, { w: 1.2, c: K }); d.moveTo(x0 - 4, yb - hgt); d.lineTo(x0, yb - hgt + 4); d.lineTo(x0, yb - 3); d.lineTo(x0 + 3, yb); d.lineTo(x0 + bw - 3, yb); d.lineTo(x0 + bw, yb - 3); d.lineTo(x0 + bw, yb - hgt + 4); d.lineTo(x0 + bw + 4, yb - hgt); d.stroke();
    P.pen(d, { w: 0.4, c: M }); for (let k = 1; k < 4; k++) { const ty = yb - hgt * k / 4; d.moveTo(x0 + bw - 9, ty); d.lineTo(x0 + bw, ty); } d.stroke();
    P.text(d, s.l, cx, yb + 15, { s: 11, b: true, a: 'center' });
    const lab = 'How full?', lw = P.textW(d, lab, { s: BODY }), tot = lw + 5 + 44 + 4 + P.textW(d, '%', { s: BODY }), xs = cx - tot / 2; P.text(d, lab, xs, yb + 36, { s: BODY }); rule(d, xs + lw + 5, xs + lw + 49, yb + 38); P.text(d, '%', xs + lw + 53, yb + 36, { s: BODY });
    if (vals && vals[i] != null) ansText(d, String(vals[i]), xs + lw + 27, yb + 35, { a: 'center' }); }); } }; };

/* blank graph paper */
B.graph = (d, b, w) => { const gw = Math.min(w - 40, b.w || 380), gh = b.h || 250, cell = b.cell || 12.5;
  return { h: gh + 14, draw(x, y) { const x0 = x + (w - gw) / 2 + 10; P.pen(d, { w: 0.25, c: L }); for (let v = 0; v <= gw + 0.1; v += cell) { d.moveTo(x0 + v, y); d.lineTo(x0 + v, y + gh); } for (let v = 0; v <= gh + 0.1; v += cell) { d.moveTo(x0, y + v); d.lineTo(x0 + gw, y + v); } d.stroke();
    P.pen(d, { w: 0.5, c: M }); for (let v = 0; v <= gw + 0.1; v += cell * 4) { d.moveTo(x0 + v, y); d.lineTo(x0 + v, y + gh); } for (let v = gh; v >= -0.1; v -= cell * 4) { d.moveTo(x0, y + v); d.lineTo(x0 + gw, y + v); } d.stroke();
    P.pen(d, { w: 1, c: K }); d.rect(x0, y, gw, gh, 'S'); } }; };

/* closing question heading and, on the teacher copy only, its scoring guide */
B.cq = (d, b, w) => ({ h: 26, draw(x, y) { P.text(d, b.text, x, y + 16, { s: 11.6, b: true }); const tw = P.textW(d, b.text, { s: 11.6, b: true }); P.text(d, b.credits, x + tw + 8, y + 16, { s: 10, c: S }); } });
B.guide = (d, b, w, ctx) => { if (!ctx.teacher) return { h: 0, draw() {} }; const rows = b.items.map(it => ({ lv: it.lv || 0, ls: wrap(d, it.t, w - 34 - (it.lv || 0) * 14, { s: 9.4 }) })), hh = rows.reduce((a, r) => a + hLines(r.ls, 12.4) + 2, 0);
  return { h: hh + 34, draw(x, y) { P.pen(d, { w: 0.7, c: K }); d.rect(x, y + 2, w, hh + 24, 'S'); P.text(d, 'SCORING GUIDE', x + 10, y + 15, { s: 8, b: true }); let yy = y + 21;
    rows.forEach(r => { const xi = x + 14 + r.lv * 14; d.setFillColor(K); if (r.lv) { P.pen(d, { w: 0.8, c: K }); d.moveTo(xi, yy + 5.4); d.lineTo(xi + 4, yy + 5.4); d.stroke(); } else d.circle(xi + 2, yy + 5.2, 1.5, 'F'); drawLines(d, r.ls, xi + 10, yy, { s: 9.4, lead: 12.4 }); yy += hLines(r.ls, 12.4) + 2; }); } }; };

/* blocks that stay on the same page as whatever follows them */
const LEADS = { day: 1, ask: 1, part: 1, sub: 1, step: 1, cq: 1 };
const FOLLOW = { img: 1, given: 1, choices: 1, check: 1, circle: 1, graph: 1, blanks: 1, beakers: 1, tbl: 1 };
/* a prompt with no answer lines of its own, or a sentence introducing a picture or table, also stays with what follows */
const leads = (b, next) => !!LEADS[b.t] || b.lead || (!!next && FOLLOW[next.t] && ((b.t === 'q' && !b.lines && !b.space) || b.t === 'p'));

function build(lesson, o) { P = window.CCPrint; K = P.K; S = P.S; M = P.M; L = P.L; o = o || {};
  const d = P.doc('p'), ctx = { teacher: !!o.teacher, answers: o.answers || {}, images: o.images || {}, figures: lesson.figures || {} };
  const plan = lesson.assemble ? lesson.assemble(o.sections, { teacher: ctx.teacher }) : { title: lesson.title, sections: lesson.sections.filter(s => !o.sections || o.sections.includes(s.id)) };
  const want = plan.sections, title = plan.title || lesson.title;
  let pageNo = 0, y = 0, first = true;
  const furniture = (sec, opening) => { pageNo++;
    if (ctx.teacher) { const t = 'TEACHER COPY', tw = P.textW(d, t, { s: 8, b: true }); P.pen(d, { w: 0.8, c: K }); d.rect(W - MX - tw - 10, 26, tw + 10, 13, 'S'); P.text(d, t, W - MX - 5, 35.5, { s: 8, b: true, a: 'right' }); }
    P.text(d, title + ' · ' + sec.label, MX, H - 30, { s: 8, c: S }); P.text(d, String(pageNo), W / 2, H - 30, { s: 8, c: S, a: 'center' }); P.text(d, 'contextclimate.io', W - MX, H - 30, { f: 'CourierPrime', b: true, s: 8, c: S, a: 'right' });
    y = TOP;
    if (opening) { const nm = 'Name:', dt = 'Date:'; P.text(d, nm, MX, y + 4, { s: BODY }); rule(d, MX + 34, MX + 190, y + 6); P.text(d, lesson.course || '', W / 2 + 20, y + 4, { s: BODY, a: 'center' }); P.text(d, dt, W - MX - 120, y + 4, { s: BODY }); rule(d, W - MX - 92, W - MX, y + 6);
      y += 30; P.text(d, title, MX, y + 8, { f: 'ZillaSlab', b: true, s: 20 }); y += 24; } };
  for (const sec of want) { if (!first) d.addPage(); first = false; furniture(sec, true);
    const laid = sec.blocks.map(b => { if (!B[b.t]) throw new Error('cc-lesson: unknown block ' + b.t); return { b, r: B[b.t](d, b, CW, ctx) }; }).filter(it => it.r.h > 0);
    for (let i = 0; i < laid.length;) { let j = i; while (j < laid.length - 1 && leads(laid[j].b, laid[j + 1].b)) j++;     // a run of leads plus the block they introduce
      const grp = laid.slice(i, j + 1), gh = grp.reduce((a, it) => a + it.r.h, 0), room = H - BOT - y;
      if (gh > room && y > TOP + 60 && gh <= H - BOT - TOP) { d.addPage(); furniture(sec, false); }
      for (const it of grp) { if (it.r.h > H - BOT - y && y > TOP + 1) { d.addPage(); furniture(sec, false); } it.r.draw(MX, y); y += it.r.h; }
      i = j + 1; } }
  return d; }

/* fetch the lesson's pictures; missing ones are simply left out */
async function loadImages(lesson) { const out = {}, ids = [];
  (lesson.assemble ? lesson.assemble().sections : lesson.sections).forEach(s => s.blocks.forEach(b => { if (b.t === 'img') (b.ids || [b.id]).forEach(id => { if (!(lesson.figures && lesson.figures[id])) ids.push(id); }); }));
  await Promise.all(ids.map(async id => { for (const ext of ['png', 'jpg']) { try { const r = await fetch((lesson.imgDir || '') + id + '.' + ext, { cache: 'no-cache' }); if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) continue;
    const blob = await r.blob(), data = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
    const im = await new Promise((res, rej) => { const e = new Image(); e.onload = () => res(e); e.onerror = rej; e.src = data; });
    out[id] = { data, w: im.naturalWidth, h: im.naturalHeight, fmt: ext === 'png' ? 'PNG' : 'JPEG' }; return; } catch (e) {} } }));
  return out; }

window.CCLesson = { build, loadImages };
})();

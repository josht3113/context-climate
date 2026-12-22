/* Building New York — map-led tab of the ESSRT pp. 6–7 tool (ESSRT_6_7.html).
 * Loaded as a classic script after the tool's inline script; uses its globals (S, COL, fonts, helpers).
 * Data: bny-a.png (elevation + bedrock class), bny-b.png (bedrock ages), bny-h.png (layer surfaces), bny-data.json. */
(function(){
'use strict';
var BNY = window.BNY = { ready:false, loading:null };

/* ═══════════ helpers ═══════════ */
function cl(v, a, b){ return v < a ? a : v > b ? b : v; }
function lp(a, b, t){ return a + (b - a) * t; }
function ss(a, b, x){ var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
/* keyframes: pairs [age, value] in descending age; smooth between */
function kf(a, K){
  if (a >= K[0][0]) return K[0][1];
  for (var i = 1; i < K.length; i++) if (a >= K[i][0]){ var t = (K[i - 1][0] - a) / (K[i - 1][0] - K[i][0]); t = t * t * (3 - 2 * t); return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * t; }
  return K[K.length - 1][1];
}
function hex(h){ var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function ramp(stops){ /* [[x, '#hex'], …] → fn(x) → [r,g,b] */
  var S2 = stops.map(function(s){ return [s[0], hex(s[1])]; });
  return function(x, o){
    if (x <= S2[0][0]){ o[0] = S2[0][1][0]; o[1] = S2[0][1][1]; o[2] = S2[0][1][2]; return; }
    for (var i = 1; i < S2.length; i++) if (x <= S2[i][0]){ var t = (x - S2[i - 1][0]) / (S2[i][0] - S2[i - 1][0]), p = S2[i - 1][1], q = S2[i][1];
      o[0] = p[0] + (q[0] - p[0]) * t; o[1] = p[1] + (q[1] - p[1]) * t; o[2] = p[2] + (q[2] - p[2]) * t; return; }
    var l = S2[S2.length - 1][1]; o[0] = l[0]; o[1] = l[1]; o[2] = l[2];
  };
}

/* ═══════════ grid ═══════════ */
var GW = 640, GH = 496, N = GW * GH, LON0 = -80.5, LON1 = -70.5, LAT0 = 39.8, LAT1 = 45.5;
var KX = Math.cos(42.65 * Math.PI / 180) * 111.19, KY = 111.19, WKM = (LON1 - LON0) * KX, HKM = (LAT1 - LAT0) * KY, CS = WKM / GW;
function lon2x(lon){ return (lon - LON0) * KX; }
function lat2y(lat){ return (lat - LAT0) * KY; }
function gxOf(lon){ return (lon - LON0) / (LON1 - LON0) * GW; }
function gyOf(lat){ return (LAT1 - lat) / (LAT1 - LAT0) * GH; }
function lonOf(gx){ return LON0 + gx / GW * (LON1 - LON0); }
function latOf(gy){ return LAT1 - gy / GH * (LAT1 - LAT0); }
BNY.grid = { GW:GW, GH:GH, LON0:LON0, LON1:LON1, LAT0:LAT0, LAT1:LAT1, WKM:WKM, HKM:HKM, gxOf:gxOf, gyOf:gyOf, lonOf:lonOf, latOf:latOf };

/* static fields */
var F = {};
var DATA = null;

/* reference lines (lon, lat) */
var L_MARGIN = [[-76.9,39.6],[-76.2,40.1],[-75.6,40.45],[-74.9,40.78],[-74.35,41.25],[-74.05,41.5],[-73.88,42.0],[-73.68,42.6],[-73.45,43.2],[-73.36,43.8],[-73.22,44.5],[-73.05,45.7]];
var L_FALL = [[-76.4,39.35],[-75.6,39.75],[-75.05,40.05],[-74.75,40.22],[-74.45,40.48],[-74.25,40.52],[-74.12,40.62],[-73.95,40.72],[-73.75,40.82],[-73.2,40.93],[-72.6,40.98],[-72.0,41.12],[-71.5,41.3],[-70.8,41.5],[-70.2,41.8]];
var L_ALLEG = [[-80.8,39.9],[-79.3,40.0],[-78.4,40.6],[-77.0,41.25],[-75.7,41.55],[-74.75,41.45],[-74.3,41.75],[-73.6,41.85],[-72.0,42.0],[-70.2,42.3]];
var L_ICE = [[-80.8,40.8],[-80.0,41.1],[-79.4,41.75],[-79.0,42.0],[-78.75,42.12],[-78.45,42.02],[-78.0,41.82],[-77.2,41.45],[-76.5,41.25],[-75.9,41.1],[-75.2,40.88],[-74.75,40.8],[-74.4,40.52],[-74.15,40.52],[-73.9,40.6],[-73.4,40.75],[-72.6,40.85],[-72.0,40.98],[-71.5,41.12],[-70.9,41.25],[-70.2,41.3]];

/* signed distance (km) to a polyline; positive on the right of its direction */
function sdLine(P){
  var out = new Float32Array(N), px = P.map(function(p){ return lon2x(p[0]); }), py = P.map(function(p){ return lat2y(p[1]); });
  for (var iy = 0; iy < GH; iy++){ var Y = (GH - iy - 0.5) * CS;
    for (var ix = 0; ix < GW; ix++){ var X = (ix + 0.5) * CS, best = 1e12, sg = 1;
      for (var k = 0; k < P.length - 1; k++){ var ax = px[k], ay = py[k], dx = px[k + 1] - ax, dy = py[k + 1] - ay, t = ((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy);
        if (k === 0 && t < 0){ } else if (k === P.length - 2 && t > 1){ } else t = t < 0 ? 0 : t > 1 ? 1 : t;
        var qx = ax + t * dx - X, qy = ay + t * dy - Y, d = qx * qx + qy * qy;
        if (d < best){ best = d; sg = (dx * (Y - ay) - dy * (X - ax)) > 0 ? -1 : 1; } }
      out[iy * GW + ix] = Math.sqrt(best) * sg; } }
  return out;
}
function boxBlur(src, r, passes){
  var a = new Float32Array(src), b = new Float32Array(N), x, y, s, i, p;
  for (p = 0; p < passes; p++){
    for (y = 0; y < GH; y++){ s = 0; var row = y * GW; for (x = -r; x <= r; x++) s += a[row + cl(x, 0, GW - 1)];
      for (x = 0; x < GW; x++){ b[row + x] = s / (2 * r + 1); s += a[row + cl(x + r + 1, 0, GW - 1)] - a[row + cl(x - r, 0, GW - 1)]; } }
    for (x = 0; x < GW; x++){ s = 0; for (y = -r; y <= r; y++) s += b[cl(y, 0, GH - 1) * GW + x];
      for (y = 0; y < GH; y++){ a[y * GW + x] = s / (2 * r + 1); s += b[cl(y + r + 1, 0, GH - 1) * GW + x] - b[cl(y - r, 0, GH - 1) * GW + x]; } }
  }
  return a;
}
/* value noise */
function hash2(x, y){ var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y){ var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  var a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
function insideDist(mask){ /* chamfer distance (km) to the outside of a mask */
  var d = new Float32Array(N), i, x, y, v, BIG = 1e6;
  for (i = 0; i < N; i++) d[i] = mask[i] ? BIG : 0;
  for (y = 1; y < GH; y++) for (x = 1; x < GW - 1; x++){ i = y * GW + x; if (!d[i]) continue; v = d[i]; v = Math.min(v, d[i - 1] + 1, d[i - GW] + 1, d[i - GW - 1] + 1.414, d[i - GW + 1] + 1.414); d[i] = v; }
  for (y = GH - 2; y >= 0; y--) for (x = GW - 2; x >= 1; x--){ i = y * GW + x; if (!d[i]) continue; v = d[i]; v = Math.min(v, d[i + 1] + 1, d[i + GW] + 1, d[i + GW + 1] + 1.414, d[i + GW - 1] + 1.414); d[i] = v; }
  for (i = 0; i < N; i++) d[i] = Math.min(d[i], 400) * CS;
  return d;
}

function loadImg(src){ return new Promise(function(res, rej){ var im = new Image(); im.onload = function(){ res(im); }; im.onerror = function(){ rej(new Error('load ' + src)); }; im.src = src; }); }
function pixels(im){ var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; var g = c.getContext('2d', { willReadFrequently:true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }

var TO_MAX = [1.6, 2.0, 1.3, 2.8, 1.0];
function buildStatic(pa, pb, ph, data){
  var i, x, y, j;
  DATA = data;
  var dem = F.dem = new Float32Array(N), cls = F.cls = new Uint8Array(N), lake = F.lake = new Uint8Array(N), land = F.land = new Uint8Array(N), ny = F.ny = new Uint8Array(N);
  var aT = F.aT = new Float32Array(N), aB = F.aB = new Float32Array(N);
  for (i = 0; i < N; i++){ var b = pa[i * 4 + 2]; dem[i] = (pa[i * 4] * 256 + pa[i * 4 + 1] - 2000) / 1000; cls[i] = b & 15; lake[i] = (b >> 4) & 1; land[i] = (b >> 5) & 1; ny[i] = (b >> 6) & 1;
    var ct = pb[i * 4] / 7, cb = pb[i * 4 + 1] / 7; aT[i] = ct * ct; aB[i] = cb * cb; }
  F.dE = sdLine(L_MARGIN); F.dC = sdLine(L_FALL); F.dAl = sdLine(L_ALLEG);
  var dIr = sdLine(L_ICE); F.dI = new Float32Array(N); for (i = 0; i < N; i++) F.dI[i] = -dIr[i];
  F.X = new Float32Array(N); F.Y = new Float32Array(N);
  var q = F.q = new Float32Array(N), wA = F.wAdk = new Float32Array(N), wS = F.wSalt = new Float32Array(N), nR = F.nR = new Float32Array(N), nS = F.nS = new Float32Array(N), nI = F.nI = new Float32Array(N), nJ = F.nJ = new Float32Array(N);
  var ax = lon2x(-74.3), ay = lat2y(44.0), fx = lon2x(-76.0), fy = lat2y(44.55), sx = lon2x(-77.3), sy = lat2y(42.45);
  var ca = Math.cos(0.33), sa = Math.sin(0.33);   /* strike ≈ N19°E */
  for (y = 0; y < GH; y++) for (x = 0; x < GW; x++){ i = y * GW + x; var X = (x + 0.5) * CS, Y = (GH - y - 0.5) * CS; F.X[i] = X; F.Y[i] = Y;
    nS[i] = (vnoise(X / 110 + 3.7, Y / 110 + 1.3) * 0.65 + vnoise(X / 41 + 8.2, Y / 41 + 5.5) * 0.35) * 2 - 1;
    var da = Math.hypot(X - ax, Y - ay), df = Math.hypot(X - fx, Y - fy);
    wA[i] = Math.max(Math.exp(-da * da / (2 * 78 * 78)), 0.55 * Math.exp(-df * df / (2 * 60 * 60)));
    q[i] = cl(-F.dE[i] / 720 * 0.62 + Y / HKM * 0.42 + wA[i] * 0.1 + 0.05 * nS[i], 0, 1.3);
    var ex = (X - sx) / 265, ey = (Y - sy) / 150; wS[i] = ss(1.15, 0.6, Math.sqrt(ex * ex + ey * ey) + 0.2 * nS[i] + 0.12 * (vnoise(X / 23, Y / 23) - 0.5));
    /* ridged noise, stretched along strike */
    var u = (X * ca - Y * sa), v = (X * sa + Y * ca), r = 0, amp = 0.5, f1 = 1 / 46, f2 = 1 / 74, wsum = 0;
    for (j = 0; j < 5; j++){ var n0 = vnoise(u * f1 + 17.3 * j, v * f2 + 9.1 * j); if (j >= 2) n0 = 1 - Math.abs(2 * n0 - 1); r += amp * n0; wsum += amp; amp *= 0.46; f1 *= 2.07; f2 *= 1.93; }
    r = r / wsum; nR[i] = cl((r - 0.24) * 1.95, 0, 1.15);     /* ≈ 0 … 1.1, mean ≈ 0.5 */
    nI[i] = vnoise(u / 9, v / 60); nJ[i] = vnoise(u / 70 + 5.1, v / 8 + 2.7) * 0.6 + vnoise(u / 24 + 1.9, v / 4 + 7.3) * 0.4;
  }
  F.demB = boxBlur(dem, 9, 3); F.demD = new Float32Array(N); for (i = 0; i < N; i++) F.demD[i] = dem[i] - F.demB[i];
  F.demBB = boxBlur(dem, 22, 3);
  /* rift basins (Triassic–Jurassic rocks at the surface today) */
  var rm = new Uint8Array(N); for (i = 0; i < N; i++) rm[i] = (cls[i] === 7 || cls[i] === 8) && F.dC[i] < 12 && F.Y[i] < lat2y(42.78) ? 1 : 0;
  F.dR = insideDist(rm); var rmf = new Float32Array(N); for (i = 0; i < N; i++) rmf[i] = rm[i]; F.rShoulder = boxBlur(rmf, 12, 2);
  /* original layer thickness (fit: mapped contacts + Macrostrat columns) */
  var co = data.fit.co, NB = data.fit.NB, NT = data.fit.NT; F.To = [];
  for (j = 0; j < 5; j++) F.To.push(new Float32Array(N));
  for (i = 0; i < N; i++){ var xn = (F.X[i] - 400) / 400, yn = (F.Y[i] - 300) / 300;
    for (j = 0; j < 5; j++){ var o = NB + j * NT, t = co[o] + co[o + 1] * xn + co[o + 2] * yn + co[o + 3] * xn * xn + co[o + 4] * xn * yn + co[o + 5] * yn * yn; F.To[j][i] = cl(t, 0.03, TO_MAX[j]); } }
  /* present-day layer surfaces (half-res atlas → full res), then tie exactly to the mapped bedrock */
  var hw = GW / 2, hh = GH / 2, AW = hw * 3; F.H = [];
  for (j = 0; j < 6; j++){ var Hj = new Float32Array(N), r0 = Math.floor(j / 3) * hh, c0 = (j % 3) * hw;
    for (y = 0; y < GH; y++){ var v0 = cl((y - 0.5) / 2, 0, hh - 1), y0 = Math.floor(v0), y1 = Math.min(hh - 1, y0 + 1), ty = v0 - y0;
      for (x = 0; x < GW; x++){ var u0 = cl((x - 0.5) / 2, 0, hw - 1), x0 = Math.floor(u0), x1 = Math.min(hw - 1, x0 + 1), tx = u0 - x0;
        var g = function(xx, yy){ var p = ((r0 + yy) * AW + c0 + xx) * 4; return (ph[p] * 256 + ph[p + 1] - 6000) / 1000; };
        Hj[y * GW + x] = lp(lp(g(x0, y0), g(x1, y0), tx), lp(g(x0, y1), g(x1, y1), tx), ty); } }
    F.H.push(Hj); }
  for (i = 0; i < N; i++){ var c = cls[i]; if (F.dE[i] >= 0 || c < 1 || c > 6) continue;
    for (j = 0; j < 6; j++){ if (c - 2 >= j) F.H[j][i] = Math.min(F.H[j][i], dem[i] - 0.004); else F.H[j][i] = Math.max(F.H[j][i], dem[i] + 0.004); }
    for (j = 1; j < 6; j++) if (F.H[j][i] < F.H[j - 1][i] + 0.004) F.H[j][i] = F.H[j - 1][i] + 0.004; }
  /* surface at 300 Ma (the pile's top before uplift and erosion) */
  F.z300 = new Float32Array(N); var fr = frameAt(300, true); F.z300.set(fr.z);
}

/* ═══════════ time model ═══════════ */
var K = {
  gren:[[1000,3.1],[950,2.9],[880,2.4],[800,1.4],[720,0.75],[650,0.4],[600,0.26],[560,0.12],[520,0.0]],
  sea:[[1000,-0.16],[600,-0.16],[545,-0.1],[528,-0.02],[512,0.045],[490,0.105],[472,0.09],[458,0.1],[447,0.07],[440,0.05],[430,0.07],[422,0.055],[415,0.09],[402,0.085],[390,0.115],[375,0.1],[364,0.07],[356,0.0],[340,-0.1],[300,-0.3]],
  open:[[640,0],[600,0.18],[575,0.5],[552,1]],
  shoulder:[[650,0],[610,0.55],[570,0.35],[540,0.05],[520,0]],
  arc:[[505,460],[485,330],[470,215],[462,140],[458,104],[454,92],[450,88]],
  tac:[[463,0],[458,2.6],[453,3.1],[448,2.9],[444,2.6],[436,1.6],[425,0.9],[412,0.45],[400,0.3]],
  tacFore:[[463,0],[457,0.24],[452,0.3],[447,0.1],[443,0]],
  qFront:[[454,25],[451,-60],[448,-190],[446,-300],[444,-400],[442,-430],[440,-330],[437,-230],[433,-150]],
  qOn:[[454,0],[451.5,1],[441,1],[437,0.6],[432,0]],
  eastLow:[[446,0],[441,0.11],[430,0.085],[420,0.06],[414,0.02],[408,0]],
  salt:[[430,0],[426,1],[420,1],[417,0]],
  salArc:[[434,0],[426,1.3],[416,1.2],[408,0.6],[404,0]],
  aval:[[450,560],[438,430],[425,320],[414,232],[406,168],[400,162]],
  acad:[[413,0],[406,1.5],[403,2.5],[396,3.1],[385,3.0],[372,2.6],[358,2.0],[335,1.4],[300,0.9],[250,0.55],[200,0.35],[150,0.2]],
  acadFore:[[399,0],[392,0.2],[386,0.24],[378,0.12],[368,0.04],[360,0]],
  kFront:[[393,30],[389,-15],[385,-55],[380,-140],[375,-225],[370,-320],[365,-415],[360,-520],[354,-680]],
  kOn:[[393,0],[389.5,1],[340,1],[315,0.4],[290,0]],
  alleg:[[328,0],[320,1.6],[315,2.4],[305,2.9],[292,3.0],[272,2.9],[250,2.6],[230,1.7],[205,1.1],[170,0.6],[120,0.3],[66,0.15],[20,0]],
  uplift:[[330,0],[300,0.3],[285,0.5],[260,0.62],[230,0.52],[200,0.4],[150,0.2],[66,0.08],[23,0.03],[5,0]],
  wDem:[[292,0],[240,0.35],[150,1]],
  gB:[[300,0.45],[150,0.45],[100,0.55],[66,0.66],[23,0.86],[3,1]],
  gA:[[300,0.05],[150,0.06],[128,0.15],[110,0.55],[100,0.7],[66,0.82],[23,0.92],[5,1]],
  wDet:[[66,0],[30,0.25],[12,0.6],[4,0.9],[2.6,1]],
  rift:[[236,0],[228,0.6],[215,1],[200,1],[185,0.6],[160,0.2],[130,0]],
  riftSea:[[232,0],[215,0.5],[195,1]],
  atl:[[196,235],[185,205],[175,160],[160,118],[152,98],[140,84],[120,62],[100,40],[86,6],[70,10],[50,22],[34,48],[20,40],[5,52],[2.6,56]],
  toDemSea:[[30,0],[10,0.6],[2.6,1]],
  iceF:[[0.12,1100],[0.09,800],[0.05,480],[0.033,260],[0.028,90],[0.025,0],[0.021,0],[0.0192,55],[0.0172,150],[0.0152,290],[0.0134,440],[0.012,640],[0.0108,1100]],
  seaLv:[[0.12,-0.02],[0.07,-0.05],[0.03,-0.085],[0.024,-0.12],[0.019,-0.118],[0.015,-0.1],[0.0118,-0.062],[0.008,-0.02],[0.004,-0.004],[0,0]],
  green:[[1000,0],[440,0],[420,0.15],[395,0.4],[380,0.7],[330,1],[300,0.9],[270,0.45],[215,0.35],[190,0.6],[150,0.85],[66,0.95],[0.1,1],[0.03,0.75],[0.012,0.7],[0,1]],
  arid:[[1000,0.25],[320,0.2],[290,0.55],[250,0.8],[210,0.7],[185,0.35],[150,0.1],[0,0]]
};
var cache = {};
function frameAt(a, noCache){
  var key = a < 1 ? a.toFixed(5) : a.toFixed(2);
  if (!noCache && cache.key === key) return cache;
  var z = (noCache ? new Float32Array(N) : (cache.z || (cache.z = new Float32Array(N)))), ice = noCache ? new Float32Array(N) : (cache.ice || (cache.ice = new Float32Array(N)));
  var dl = noCache ? new Uint8Array(N) : (cache.dl || (cache.dl = new Uint8Array(N))), sp = noCache ? new Uint8Array(N) : (cache.sp || (cache.sp = new Uint8Array(N)));
  var dE = F.dE, dC = F.dC, dAl = F.dAl, dI = F.dI, q = F.q, wAdk = F.wAdk, wSalt = F.wSalt, nR = F.nR, nS = F.nS, Yk = F.Y, dem = F.dem, demB = F.demB, demD = F.demD, dR = F.dR, rSh = F.rShoulder, cls = F.cls, lake = F.lake;
  var G = kf(a, K.gren), Sea = kf(a, K.sea), opn = a <= 640 ? kf(a, K.open) : 0, shl = a <= 650 ? kf(a, K.shoulder) : 0;
  var eCont = 110, hasArc = a <= 505 && a >= 449, ea = hasArc ? kf(a, K.arc) : 0, arcFade = hasArc ? 1 - ss(453, 449, a) : 0;
  var Mt = a <= 463 ? kf(a, K.tac) : 0, tGate = a <= 463 ? ss(463, 457.5, a) : 0, Ft = (a <= 463 && a >= 443) ? kf(a, K.tacFore) : 0;
  var qOn = (a <= 454 && a >= 432) ? kf(a, K.qOn) : 0, qF = qOn ? kf(a, K.qFront) : 0;
  var eLow = (a <= 446 && a >= 408) ? kf(a, K.eastLow) : 0, salt = (a <= 430 && a >= 417) ? kf(a, K.salt) : 0, Ms = (a <= 434 && a >= 404) ? kf(a, K.salArc) : 0;
  var hasAv = a <= 450, eAv = hasAv ? kf(a, K.aval) : 1e6;
  var Ma = a <= 413 ? kf(a, K.acad) : 0, aGate = a <= 413 ? ss(0, 1, (413 - a) / 9) : 0, Fa = (a <= 399 && a >= 360) ? kf(a, K.acadFore) : 0;
  var kOn = (a <= 393 && a >= 290) ? kf(a, K.kOn) : 0, kF = kOn ? kf(a, K.kFront) : 0;
  var Mal = a <= 328 ? kf(a, K.alleg) : 0, Up = a <= 330 ? kf(a, K.uplift) : 0;
  var meso = a < 292, wDem = meso ? kf(a, K.wDem) : 0, gB = meso ? kf(a, K.gB) : 0, gA = meso ? kf(a, K.gA) : 0, wDet = a < 66 ? kf(a, K.wDet) : 0;
  var rift = (a <= 236 && a >= 130) ? kf(a, K.rift) : 0, riftSea = a <= 232 ? kf(a, K.riftSea) : 0, hasAtl = a <= 196, eAtl = hasAtl ? kf(a, K.atl) : 1e6, toDemSea = a < 30 ? kf(a, K.toDemSea) : 0;
  var lavaHot = (a <= 201.6 && a >= 199.6) ? ss(201.6, 201.1, a) * ss(199.6, 200.4, a) : 0, lavaCold = (a < 201.2 && a >= 150) ? ss(150, 185, a) : 0;
  var iceOn = a < 0.12, iF = iceOn ? kf(a, K.iceF) : 1e6, sl = iceOn ? kf(a, K.seaLv) : 0, lakesOn = a < 0.0135, lakeAmt = lakesOn ? ss(0.0135, 0.0105, a) : 0;
  var quat = a < 2.6;
  for (var i = 0; i < N; i++){
    var e = dE[i], zz, d = 0, s = 0, h;
    if (quat){
      zz = dem[i] - sl;
      if (lake[i] && dem[i] > 0.01){ if (lakeAmt > 0.5) s = 5; }
      if (iceOn){ var di = dI[i] - iF; if (di > 0){ var th = 0.15 * Math.sqrt(di); if (th > 2.3) th = 2.3 + (th - 2.3) * 0.2; var top = Math.max(zz, F.demBB[i] - sl) + th * (0.55 + 0.45 * ss(0, 60, di)); var t2 = top - zz; ice[i] = t2 > 0.02 ? t2 : 0; if (ice[i]) s = 0; } else ice[i] = 0; } else ice[i] = 0;
      z[i] = zz; dl[i] = 0; sp[i] = s; continue;
    }
    ice[i] = 0;
    /* platform */
    zz = 0.12 * q[i] - Sea;
    if (G > 0) zz += G * (0.42 + 0.72 * nR[i]) * (0.9 + 0.1 * nS[i]);
    if (shl > 0){ var se = (e - eCont) / 62; zz += shl * 0.55 * Math.exp(-se * se) * (0.6 + 0.6 * nR[i]); }
    if (eLow > 0) zz += eLow * ss(-300, -20, e) * (1 + 0.25 * nS[i]);
    if (Ft > 0){ var te = (e + 55) / 62; zz -= Ft * Math.exp(-te * te); }
    if (Fa > 0){ var ae = (e + 80) / 98; zz -= Fa * Math.exp(-ae * ae); }
    if (salt > 0 && wSalt[i] > 0.02){ var ws = wSalt[i] * salt; zz = lp(zz, -0.018 - 0.01 * wSalt[i], ws); if (ws > 0.35 && zz < 0) s = 1; }
    /* deltas */
    if (qOn > 0 && e < 60){ var xq = e - (qF + 34 * nS[i]); if (xq > 0){ var zd = 0.0105 * Math.sqrt(xq) * qOn; if (zd > zz){ d = Math.min(255, (zd - zz) * 3000 + 60) * qOn; zz = zd; } } }
    if (kOn > 0 && e < 80){ var xk = e - (kF + 38 * nS[i]); if (xk > 0){ var zk = 0.0112 * Math.sqrt(xk) * kOn; if (zk > zz){ d = Math.max(d, Math.min(255, (zk - zz) * 3000 + 60) * kOn); zz = zk; } } }
    /* ocean east of the continent's edge */
    if (opn > 0 && e > eCont - 40){
      var wo = ss(eCont - 30, eCont + 60, e) * opn, zo = opn < 0.45 ? 0.04 - 0.1 * opn : -0.22 - 3.2 * ss(eCont + 15, eCont + 135, e);
      zz = lp(zz, zo, wo);
    }
    /* volcanic island arc */
    if (hasArc){ var ra = (e - ea) / 27; if (ra > -3.2 && ra < 3.2){ var rr = Math.exp(-ra * ra), m = 0.5 + 0.5 * Math.cos(6.2832 * (Yk[i] + 46 * nS[i]) / 88), za = -2.7 + 2.25 * rr + rr * m * m * 2.5 + rr * (nR[i] - 0.5) * 0.4;
        if (za > zz){ zz = lp(zz, za, arcFade); if (za > -0.05) s = 4; } } }
    /* Taconic mountains and the land they left */
    if (Mt > 0){ var pt = ss(-28, 42, e) * (1 - ss(96, 152, e)); if (pt > 0.001){ h = 0.12 * pt + Mt * pt * (0.3 + 0.82 * nR[i]) * (0.6 + 0.4 * Math.exp(-((e - 50) / 60) * ((e - 50) / 60))); if (h > zz) zz = lp(zz, h, tGate); if (s === 4 && tGate > 0.6) s = 0; } }
    if (Ms > 0){ var sr = (e - 118) / 22; if (sr > -3 && sr < 3){ var mm = 0.5 + 0.5 * Math.cos(6.2832 * (Yk[i] + 30 * nS[i]) / 74), gs = Math.exp(-sr * sr); h = 0.1 + Ms * gs * mm * mm * (0.7 + 0.5 * nR[i]); if (h > zz){ zz = h; if (Ms > 0.6 && gs * mm * mm > 0.62) s = 4; } } }
    /* Avalon */
    if (hasAv && e > eAv - 14){ var wv = ss(eAv - 12, eAv + 26, e), zv = 0.22 + 0.5 * nR[i] * 0.7 + 0.1 * nS[i]; zz = lp(zz, Math.max(zz, zv), wv); }
    /* Acadian mountains */
    if (Ma > 0){ var pa2 = ss(12, 112, e) * (1 - 0.22 * ss(210, 340, e)); if (pa2 > 0.001){ h = 0.16 * pa2 + Ma * pa2 * (0.32 + 0.8 * nR[i]); if (h > zz) zz = lp(zz, h, aGate); } }
    /* Alleghenian mountains and regional uplift */
    if (Up > 0) zz += Up * (0.75 + 0.25 * ss(-400, 100, e));
    if (Mal > 0){ var dA = dAl[i]; if (dA > -40){ var pl = ss(-40, 70, dA) * (0.55 + 0.45 * ss(60, 230, dA)); zz += Mal * pl * (0.3 + 0.8 * nR[i]); } }
    if (meso){
      var gg = gB + (gA - gB) * wAdk[i], zl = (0.04 + 0.07 * nR[i]) * (1 - wDet) + demB[i] * gg + (Mal > 0 ? Mal * ss(-40, 70, dAl[i]) * 0.5 * (0.5 + 0.66 * nR[i]) : 0) + Ma * 0.35 * (1 - wDet) * ss(12, 112, e) * (0.5 + 0.6 * nR[i]) + kf(a, K.uplift) * 0.6;
      zz = lp(zz, zl, wDem) + demD[i] * wDet;
      /* rift basins */
      if (rift > 0){ if (dR[i] > 0){ var wr = ss(0, 9, dR[i]) * rift; zz = lp(zz, Math.max(0.08, zz - 0.42 - 0.1 * ss(6, 22, dR[i])), wr); if (a <= 228 && a >= 202 && dR[i] > 13 && nS[i] > -0.25) s = 5; }
        else zz += 0.2 * rSh[i] * rift; }
      if ((lavaHot > 0 || lavaCold > 0) && dR[i] > 0 && (cls[i] === 8 || (dR[i] > 5 && nS[i] > 0.28))){ s = lavaHot > 0.05 ? 2 : 3; d = lavaHot > 0.05 ? lavaHot * 255 : lavaCold * 255; }
      /* Atlantic margin */
      var dc = dC[i];
      if (dc > -20){
        var wm = ss(-18, 14, dc), zm = zz;
        if (riftSea > 0 && dc > 95){ var rb = ss(95, 150, dc) * riftSea; zm = lp(zm, 0.06, rb * 0.85); if (!hasAtl && riftSea > 0.35 && dc > 150 && dc < 215 && nS[i] > 0.05) s = 5; }
        if (hasAtl){ var xs = dc - eAtl;
          if (xs > 0){ var edge = Math.max(eAtl + 55, 165), zs2 = -0.012 - 0.0013 * Math.min(xs, edge - eAtl); if (dc > edge) zs2 -= 2.7 * ss(0, 75, dc - edge); zm = lp(zm, zs2, ss(0, 10, xs)); }
          else zm = lp(zm, Math.min(zm, 0.012 + 0.0011 * (-xs) + Math.max(0, demB[i]) * gB * 0.8), ss(-70, -5, xs) * ss(150, 100, a)); }
        if (toDemSea > 0) zm = lp(zm, dem[i], toDemSea);
        zz = lp(zz, zm, wm);
      }
    }
    z[i] = zz; dl[i] = d; sp[i] = s;
  }
  var out = noCache ? {} : cache; out.key = key; out.a = a; out.z = z; out.ice = ice; out.dl = dl; out.sp = sp;
  out.green = kf(a, K.green); out.arid = kf(a, K.arid); out.painted = null;
  return out;
}
BNY.frameAt = frameAt;

/* layer surfaces (km) at one cell and age → o[0..5]: top of basement, Cambrian–M. Ordovician, U. Ordovician, Silurian, Devonian, Carboniferous */
function depFrac(k, a, i){
  var w;
  if (k === 0){ var a0 = 532 - 44 * Math.min(1, F.q[i]); return ss(0, 1, (a0 - a) / Math.max(8, a0 - 462)); }
  if (k === 1){ w = cl(-F.dE[i] / 450, 0, 1); return ss(458 - 5 * w, 443, a); }
  if (k === 2) return ss(0, 1, (441 - a) / 22);
  if (k === 3){ w = cl(-F.dE[i] / 450, 0, 1); return 0.1 * ss(0, 1, (419 - a) / 24) + 0.9 * ss(0, 1, (392 - 12 * w - a) / (33 - 12 * w)); }
  return ss(0, 1, (355 - a) / 55);
}
function horizons(i, a, surf, o){
  var To = F.To, k;
  if (a >= 300){ var zt = surf; for (k = 4; k >= 0; k--){ o[k + 1] = zt; zt -= To[k][i] * depFrac(k, a, i); } o[0] = zt; return; }
  var u = lp(ss(0, 1, (296 - a) / 276), ss(0, 1, (150 - a) / 142), F.wAdk[i]), z3 = F.z300[i], below = 0;
  for (k = 5; k >= 0; k--){ o[k] = lp(z3 - below, F.H[k][i], u); if (k > 0) below += To[k - 1][i]; }
}
BNY.horizons = horizons;

/* ═══════════ painting the map raster ═══════════ */
var R_SEA = ramp([[0,'#8CCBC2'],[0.012,'#6DB8B6'],[0.04,'#4C9FA9'],[0.11,'#337F96'],[0.3,'#235F80'],[1.0,'#183F60'],[3.2,'#102842']]);
var R_LOW_BARE = ramp([[0,'#C2B08B'],[0.2,'#B19D7A'],[0.6,'#9C8A6C'],[1.2,'#84745F'],[2.0,'#756A5E'],[2.8,'#7E7872'],[3.6,'#9C9893'],[4.3,'#C9C9C6'],[5.0,'#EDEEEE']]);
var R_LOW_GREEN = ramp([[0,'#86A06B'],[0.2,'#738D5C'],[0.6,'#6F8259'],[1.2,'#77775C'],[2.0,'#756A5E'],[2.8,'#7E7872'],[3.6,'#9C9893'],[4.3,'#C9C9C6'],[5.0,'#EDEEEE']]);
var C_ARID = hex('#B88960'), C_DELTA = hex('#A6593F'), C_ARC = hex('#5E5663'), C_LAVA = hex('#F0762E'), C_BASALT = hex('#3A3C40'), C_SALT = hex('#E4E2D2'), C_LAKE = hex('#4E9CB0'), C_ICE = hex('#E3EEF3'), C_ICE2 = hex('#BFD6E2'), C_AMBER = hex('#F2C14E');
var mapCan = null, mapCtx = null, mapImg = null;
function paint(fr, bedrock){
  if (!mapCan){ mapCan = document.createElement('canvas'); mapCan.width = GW; mapCan.height = GH; mapCtx = mapCan.getContext('2d'); mapImg = mapCtx.createImageData(GW, GH); }
  var pk = fr.key + (bedrock ? 'b' : ''); if (fr.painted === pk) return mapCan;
  var z = fr.z, ice = fr.ice, dl = fr.dl, sp = fr.sp, px = mapImg.data, o = [0, 0, 0], o2 = [0, 0, 0], green = fr.green, arid = fr.arid, a = fr.a;
  var aT = F.aT, aB = F.aB, ny = F.ny, pad = Math.max(2.5, a * 0.012), gren = a >= 960, nI = F.nI;
  for (var y = 0; y < GH; y++) for (var x = 0; x < GW; x++){
    var i = y * GW + x, zz = z[i], ic = ice[i], s = sp[i], r, g, b;
    var xl = x > 0 ? i - 1 : i, xr = x < GW - 1 ? i + 1 : i, yu = y > 0 ? i - GW : i, yd = y < GH - 1 ? i + GW : i;
    var hx = (z[xl] + ice[xl]) - (z[xr] + ice[xr]), hy = (z[yu] + ice[yu]) - (z[yd] + ice[yd]);
    var sv = (hx + hy) * 2.6; sv = sv / Math.sqrt(1 + sv * sv); var sh = 1 + sv * 0.46; if (sh > 1.2) sh = 1.2 + (sh - 1.2) * 0.35;
    if (ic > 0){ var t = ic > 1.2 ? 1 : ic / 1.2; r = lp(C_ICE2[0], C_ICE[0], t); g = lp(C_ICE2[1], C_ICE[1], t); b = lp(C_ICE2[2], C_ICE[2], t); var st = 0.94 + 0.1 * nI[i]; sh = 0.62 + 0.38 * sh; r *= sh * st; g *= sh * st; b *= sh * st; }
    else if (s === 5){ r = C_LAKE[0]; g = C_LAKE[1]; b = C_LAKE[2]; }
    else if (zz < 0){ R_SEA(-zz, o); r = o[0]; g = o[1]; b = o[2]; if (s === 1){ r = lp(r, C_SALT[0], 0.6); g = lp(g, C_SALT[1], 0.6); b = lp(b, C_SALT[2], 0.6); } var sw = 0.9 + 0.1 * sh; r *= sw; g *= sw; b *= sw; }
    else {
      R_LOW_BARE(zz, o); R_LOW_GREEN(zz, o2); var gw = green * (zz < 1.6 ? 1 : zz > 2.6 ? 0 : (2.6 - zz));
      r = lp(o[0], o2[0], gw); g = lp(o[1], o2[1], gw); b = lp(o[2], o2[2], gw);
      if (arid > 0 && zz < 2.2){ var aw = arid * 0.55 * (zz < 1.2 ? 1 : (2.2 - zz)); r = lp(r, C_ARID[0], aw); g = lp(g, C_ARID[1], aw); b = lp(b, C_ARID[2], aw); }
      if (s === 2){ var lw = dl[i] / 255; r = lp(C_BASALT[0], C_LAVA[0], lw); g = lp(C_BASALT[1], C_LAVA[1], lw); b = lp(C_BASALT[2], C_LAVA[2], lw); sh = lp(sh, 1.15, lw); }
      else if (s === 3){ var bw = dl[i] / 255 * 0.85; r = lp(r, C_BASALT[0], bw); g = lp(g, C_BASALT[1], bw); b = lp(b, C_BASALT[2], bw); }
      else if (dl[i]){ var dw = dl[i] / 255 * (0.36 + 0.3 * F.nJ[i] + 0.1 * F.nS[i]) * (zz < 0.9 ? 1 : zz > 1.6 ? 0 : (1.6 - zz) / 0.7) * (0.6 + 0.4 * Math.min(1, zz / 0.12)); if (dw < 0) dw = 0; r = lp(r, C_DELTA[0], dw); g = lp(g, C_DELTA[1], dw); b = lp(b, C_DELTA[2], dw); }
      if (s === 4){ var vw = 0.3 + 0.25 * Math.min(1, zz); r = lp(r, C_ARC[0], vw); g = lp(g, C_ARC[1], vw); b = lp(b, C_ARC[2], vw); }
      if (zz < 0.006){ r = lp(r, 235, 0.35); g = lp(g, 228, 0.35); b = lp(b, 200, 0.35); }
      r *= sh; g *= sh; b *= sh;
    }
    if (bedrock){
      var hit = gren ? aB[i] >= 950 : (aB[i] > 0.5 && a >= aT[i] - pad && a <= aB[i] + pad && a < 960);
      if (hit && F.land[i]){ var al = ny[i] ? 0.8 : 0.36; r = lp(r, C_AMBER[0], al); g = lp(g, C_AMBER[1], al); b = lp(b, C_AMBER[2], al); }
      else { r *= 0.5; g *= 0.52; b *= 0.55; }
    }
    var p = i * 4; px[p] = r > 255 ? 255 : r; px[p + 1] = g > 255 ? 255 : g; px[p + 2] = b > 255 ? 255 : b; px[p + 3] = 255;
  }
  mapCtx.putImageData(mapImg, 0, 0); fr.painted = pk;
  return mapCan;
}
BNY.paint = paint;
BNY.bedrockHits = function(a){ var pad = Math.max(2.5, a * 0.012), gren = a >= 960, n = 0; for (var i = 0; i < N; i += 3){ if (!F.ny[i]) continue; if (gren ? F.aB[i] >= 950 : (F.aB[i] > 0.5 && a >= F.aT[i] - pad && a <= F.aB[i] + pad && a < 960)) n++; } return n * 3; };

BNY._int = { F:F, K:K, kf:kf, ss:ss, lp:lp, cl:cl, hex:hex, lon2x:lon2x, lat2y:lat2y, buildStatic:buildStatic, loadImg:loadImg, pixels:pixels, L_MARGIN:L_MARGIN, depFrac:depFrac, CS:CS, KX:KX, KY:KY, N:N, data:function(){ return DATA; } };

/* ═══════════ story: snaps, chapters, time axis ═══════════ */
var NS = BNY.state = { view:'both', cut:42.1, bed:false, plates:false, labels:true, stops:false, hover:null, dragging:false };
var SNAPS = BNY.SNAPS = [
  { a:1000, n:'Grenville orogeny', ch:0 },
  { a:490, n:'Widespread deposition', ch:1 }, { a:458, n:'Taconian orogeny', ch:1 }, { a:446, n:'Queenston delta', ch:1 },
  { a:422, n:'Salt and gypsum', ch:2 }, { a:403, n:'Acadian orogeny', ch:2 }, { a:375, n:'Catskill delta', ch:2 },
  { a:315, n:'Alleghenian orogeny', ch:3 }, { a:201, n:'Palisades sill', ch:3 }, { a:152, n:'Atlantic opens', ch:3 },
  { a:110, n:'Adirondack dome', ch:4 }, { a:50, n:'Long Island sands', ch:4 }, { a:0.022, n:'Last continental ice', ch:4 }, { a:0, n:'Today', ch:4 }
];
var CHAPS = BNY.CHAPS = [
  { n:'Basement', s:'Basement', r:'1,000 Ma' }, { n:'Iapetus & Taconic', s:'Taconic', r:'490–446 Ma' }, { n:'Salt, Acadian & Catskill delta', s:'Acadian', r:'422–375 Ma' },
  { n:'Pangaea & rifting', s:'Pangaea', r:'315–152 Ma' }, { n:'Uplift, coast & ice', s:'Uplift', r:'110 Ma–today' }
];
var CUTS = BNY.CUTS = [ { id:'adk', n:'Adirondacks', lat:44.0 }, { id:'cat', n:'Catskills–Hudson', lat:42.1 }, { id:'nyc', n:'NYC–Long Island', lat:40.9 } ];
/* strip position u (0 → 1) ↔ age (Ma); scale changes at 540 Ma, 2.6 Ma and 100 ka */
var U1 = 0.09, U2 = 0.84, U3 = 0.885;
function uOf(a){
  if (a >= 540) return (1000 - Math.min(a, 1000)) / 460 * U1;
  if (a >= 2.6) return U1 + (540 - a) / 537.4 * (U2 - U1);
  if (a >= 0.1) return U2 + (2.6 - a) / 2.5 * (U3 - U2);
  var v = a >= 0.03 ? (0.1 - a) / 0.07 * 0.22 : a >= 0.01 ? 0.22 + (0.03 - a) / 0.02 * 0.6 : 0.82 + (0.01 - a) / 0.01 * 0.18;
  return U3 + v * (1 - U3);
}
function aOf(u){
  u = cl(u, 0, 1);
  if (u <= U1) return 1000 - u / U1 * 460;
  if (u <= U2) return 540 - (u - U1) / (U2 - U1) * 537.4;
  if (u <= U3) return 2.6 - (u - U2) / (U3 - U2) * 2.5;
  var v = (u - U3) / (1 - U3);
  return v <= 0.22 ? 0.1 - v / 0.22 * 0.07 : v <= 0.82 ? 0.03 - (v - 0.22) / 0.6 * 0.02 : 0.01 - (v - 0.82) / 0.18 * 0.01;
}
BNY.uOf = uOf; BNY.aOf = aOf;
function snapIndexAt(a){ for (var i = 0; i < SNAPS.length; i++) if (Math.abs(uOf(SNAPS[i].a) - uOf(a)) < 1e-5) return i; return -1; }
function chapterAt(a){ var u = uOf(a), c = 0; for (var i = 0; i < SNAPS.length; i++) if (u >= uOf(SNAPS[i].a) - 1e-6) c = SNAPS[i].ch; return c; }
function lastSnapAt(a){ var u = uOf(a), k = 0; for (var i = 0; i < SNAPS.length; i++) if (u >= uOf(SNAPS[i].a) - 1e-6) k = i; return k; }
BNY.snapIndexAt = snapIndexAt; BNY.chapterAt = chapterAt; BNY.lastSnapAt = lastSnapAt;

/* ═══════════ rock colours (section) ═══════════ */
var MAT = {
  base:{ c:'#8E7480', n:'Grenville basement' },
  L1:{ c:'#CDBF92', n:'Cambrian–Ordovician rocks' },
  L2:{ c:'#566770', n:'Ordovician shale · Queenston delta' },
  L3:{ c:'#9DBBA4', n:'Silurian rocks' },
  salt:{ c:'#F0ECE2', n:'Salt & gypsum' },
  L4:{ c:'#B4623F', n:'Devonian rocks · Catskill delta' },
  L5:{ c:'#6B5E4D', n:'Mississippian–Pennsylvanian rocks' },
  def:{ c:'#7A7370', n:'Folded & metamorphosed rock' },
  aval:{ c:'#7F8566', n:'Avalon' },
  arc:{ c:'#5E5663', n:'Volcanic island arc' },
  ocr:{ c:'#39444B', n:'Ocean crust' },
  red:{ c:'#D0935F', n:'Rift-basin red beds' },
  sill:{ c:'#2B2F33', n:'Palisades sill' },
  magma:{ c:'#F0762E', n:'Magma' },
  cp:{ c:'#E6D49A', n:'Coastal plain sand & clay' },
  till:{ c:'#B5B8A6', n:'Glacial deposits' },
  water:{ c:'#2F718F', n:'Sea' },
  ice:{ c:'#DDEBF2', n:'Ice sheet' }
};
var L4W = '#8B8A84';
var MAPKEY = [ ['#143652', 'Deep ocean'], ['#5FB0B2', 'Shallow sea'], ['#B7A482', 'Land'], ['#A6593F', 'Delta plain'], ['#8C8580', 'Mountains'], ['#E4E2D2', 'Salt basin'], ['#DCEAF0', 'Ice'] ];

/* ═══════════ places and labels ═══════════ */
var CITIES = [ ['Buffalo', -78.88, 42.89], ['Rochester', -77.61, 43.16], ['Syracuse', -76.15, 43.05], ['Albany', -73.76, 42.65], ['New York City', -73.98, 40.74] ];
/* [text, lon, lat, old (Ma), young (Ma), style]  style 0 sea (italic), 1 land feature, 2 moving block */
var LABELS = [
  ['Grenville Mountains', -76.2, 42.9, 1000, 840, 1],
  ['Iapetus Ocean', -71.25, 42.3, 556, 464, 0], ['Iapetus Ocean', -71.35, 40.75, 463, 410, 0], ['shallow sea', -77.2, 42.6, 510, 451, 0],
  ['volcanic island arc', -71.6, 44.3, 484, 461, 2], ['Taconic Mountains', -72.9, 43.5, 460.5, 432, 1], ['Queenston delta', -76.2, 42.4, 449.5, 441.5, 1],
  ['salt basin', -77.3, 42.45, 427, 419, 0], ['Avalon', -71.3, 42.1, 418, 399, 2], ['shallow sea', -77.0, 42.5, 417, 390, 0],
  ['Acadian Mountains', -72.2, 43.4, 404, 345, 1], ['Catskill delta', -75.0, 42.25, 385, 358, 1],
  ['Africa', -71.6, 40.2, 322, 205, 2], ['Newark basin', -74.75, 40.55, 228, 186, 1], ['Palisades sill', -73.6, 41.35, 202, 190, 1],
  ['Atlantic Ocean', -71.5, 40.25, 172, 0.2, 0], ['Adirondack dome', -74.3, 44.05, 128, 3, 1], ['coastal plain', -73.0, 40.55, 88, 28, 1],
  ['ice sheet', -75.7, 43.95, 0.06, 0.0125, 1], ['Atlantic Ocean', -71.6, 40.2, 0.0119, -1, 0]
];
/* gazetteer for the section ruler: [name, lon, lat, reach (km north–south)] */
var GAZ = [ ['Buffalo', -78.88, 42.89, 45], ['Rochester', -77.61, 43.16, 40], ['Syracuse', -76.15, 43.05, 40], ['Utica', -75.23, 43.1, 35], ['Albany', -73.76, 42.65, 40], ['Finger Lakes', -76.8, 42.6, 45],
  ['Catskills', -74.4, 42.1, 38], ['Adirondacks', -74.2, 44.0, 75], ['Tug Hill', -75.6, 43.75, 28], ['Lake Champlain', -73.33, 44.4, 70], ['Green Mts.', -72.85, 43.9, 110], ['Berkshires', -73.15, 42.4, 45],
  ['Taconics', -73.45, 42.9, 50], ['Hudson R.', -73.93, 41.9, 95], ['Hudson R.', -73.93, 40.95, 28], ['Conn. R.', -72.6, 42.6, 200], ['White Mts.', -71.4, 44.15, 45], ['Allegheny Plateau', -77.9, 42.05, 60], ['Pocono Mts.', -75.4, 41.15, 30],
  ['Long Island', -73.0, 40.85, 22], ['Newark basin', -74.45, 40.75, 45], ['Palisades', -73.95, 40.92, 22], ['Lake Erie', -80.0, 42.3, 50], ['Lake Ontario', -78.3, 43.65, 40], ['Susquehanna R.', -76.0, 41.0, 20], ['Boston', -71.06, 42.36, 28] ];

/* ═══════════ layout ═══════════ */
var ASP = WKM / HKM;
function layout(W, H, k, o){
  o = o || {}; var pad = 10 * k, top = o.top != null ? o.top : 52 * k, bot = o.bot != null ? o.bot : 62 * k, view = o.view || NS.view;
  var x0 = pad, y0 = top, aw = W - 2 * pad, ah = H - top - bot, L = { view:view, k:k, W:W, H:H };
  if (view === 'map'){
    var lw = Math.min(230 * k, aw * 0.3), mh = ah, mw = mh * ASP; if (mw > aw - lw - 12 * k){ mw = aw - lw - 12 * k; mh = mw / ASP; }
    var gx = x0 + Math.max(0, (aw - lw - 12 * k - mw) / 2);
    L.map = { x:gx, y:y0 + (ah - mh) / 2, w:mw, h:mh }; L.leg = { x:gx + mw + 12 * k, y:y0, w:lw, h:ah, mode:'col' };
  } else if (view === 'section'){
    var sh = cl(ah - 150 * k, 150 * k, 400 * k); L.sec = { x:x0, y:y0, w:aw, h:sh };
    var ih = ah - sh - 10 * k, iw = Math.min(ih * ASP, aw * 0.3); L.mini = { x:x0, y:y0 + sh + 10 * k, w:iw, h:iw / ASP }; L.leg = { x:x0 + iw + 14 * k, y:y0 + sh + 10 * k, w:aw - iw - 14 * k, h:ih, mode:'row' };
  } else if (view === 'angled'){
    L.gl = { x:0, y:top - 6 * k, w:W, h:H - top - bot + 12 * k }; L.leg = { x:x0, y:y0, w:Math.min(250 * k, aw * 0.3), h:ah, mode:'float' };
  } else {
    var mh2 = ah, mw2 = mh2 * ASP, maxw = aw * (aw < 900 * k ? 0.56 : 0.6); if (mw2 > maxw){ mw2 = maxw; mh2 = mw2 / ASP; }
    L.map = { x:x0, y:y0, w:mw2, h:mh2 };
    var sx = x0 + mw2 + 12 * k, sw = aw - mw2 - 12 * k, sh2 = cl(ah - 212 * k, 150 * k, 430 * k);
    L.sec = { x:sx, y:y0, w:sw, h:sh2 }; L.leg = { x:sx, y:y0 + sh2 + 10 * k, w:sw, h:ah - sh2 - 10 * k, mode:'row' };
    if (mh2 < ah - 60 * k){ L.leg2 = null; }
  }
  return L;
}
BNY.layout = layout;

/* ═══════════ map panel ═══════════ */
function txt(c, t, x, y, k, col, halo){ c.lineJoin = 'round'; c.lineWidth = 3.6 * k; c.strokeStyle = halo || 'rgba(18,22,20,.88)'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }
function pathRings(c, polys, P){ polys.forEach(function(poly){ poly.forEach(function(ring){ for (var j = 0; j < ring.length; j++){ var p = P(ring[j][0], ring[j][1]); if (j) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); } c.closePath(); }); }); }
function nyPolys(){ return (typeof NY_OUTLINE !== 'undefined' && NY_OUTLINE.length) ? NY_OUTLINE.map(function(r){ return [r]; }) : DATA.vec.ny; }
function drawMapPanel(c, R, k, fr, o){
  o = o || {}; var a = fr.a, V = DATA.vec, mini = !!o.mini;
  function P(lon, lat){ return [R.x + gxOf(lon) / GW * R.w, R.y + gyOf(lat) / GH * R.h]; }
  c.save(); rrect(c, R.x, R.y, R.w, R.h, 6 * k); c.clip();
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.drawImage(paint(fr, o.bed != null ? o.bed : NS.bed), R.x, R.y, R.w, R.h);
  /* today's coast, lakes and state lines for reference */
  var ghost = a > 0.0125 ? 1 : 0;
  c.lineJoin = 'round';
  if (ghost){ c.beginPath(); pathRings(c, V.land, P); pathRings(c, V.lakes, P); c.strokeStyle = 'rgba(244,241,232,' + (mini ? 0.2 : 0.3) + ')'; c.lineWidth = 0.9 * k; c.stroke(); }
  if (!mini){ c.beginPath(); V.lines.forEach(function(l){ l.forEach(function(p, j){ var q = P(p[0], p[1]); if (j) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); }); c.strokeStyle = 'rgba(244,241,232,' + (ghost ? 0.16 : 0.3) + ')'; c.lineWidth = 0.8 * k; c.stroke(); }
  c.beginPath(); pathRings(c, nyPolys(), P); c.strokeStyle = 'rgba(18,22,20,.6)'; c.lineWidth = (mini ? 2.4 : 3.6) * k; c.stroke(); c.strokeStyle = 'rgba(248,246,238,.95)'; c.lineWidth = (mini ? 1.1 : 1.5) * k; c.stroke();
  /* labels */
  var lab = (o.labels != null ? o.labels : NS.labels) && !mini;
  if (lab){
    c.textAlign = 'center'; c.textBaseline = 'middle';
    LABELS.forEach(function(L){ if (a > L[3] || a < L[4]) return; var span = L[3] - L[4], f = Math.min(1, (L[3] - a) / (span * 0.12 + 1e-6), (a - L[4]) / (span * 0.12 + 1e-6)); if (L[4] < 0) f = Math.min(1, (L[3] - a) / (span * 0.12)); if (f <= 0.02) return;
      var p = P(L[1], L[2]); c.globalAlpha = cl(f, 0, 1);
      if (L[5] === 0){ c.font = 'italic 600 ' + 14.5 * k + 'px ' + FD; txt(c, L[0], p[0], p[1], k, '#D4ECEF', 'rgba(14,36,54,.8)'); }
      else if (L[5] === 2){ c.font = '800 ' + 13.5 * k + 'px ' + FB; txt(c, L[0].toUpperCase().split('').join(String.fromCharCode(8202)), p[0], p[1], k, '#F4F1E8'); }
      else { c.font = '700 ' + 14 * k + 'px ' + FB; txt(c, L[0], p[0], p[1], k, '#F4F1E8'); }
      c.globalAlpha = 1; });
    c.font = '600 ' + 13 * k + 'px ' + FB; c.textBaseline = 'middle';
    CITIES.forEach(function(ct){ var p = P(ct[1], ct[2]); c.beginPath(); c.arc(p[0], p[1], 2.6 * k, 0, 6.2832); c.fillStyle = '#F4F1E8'; c.fill(); c.lineWidth = 1.2 * k; c.strokeStyle = 'rgba(18,22,20,.9)'; c.stroke();
      var right = ct[0] !== 'New York City' && ct[0] !== 'Albany'; c.textAlign = right ? 'left' : 'right'; txt(c, ct[0], p[0] + (right ? 6 : -6) * k, p[1] - 8 * k, k, 'rgba(244,241,232,.92)'); });
  }
  /* cut line */
  if (o.cut !== false && NS.view !== 'map' || o.cut === true){
    var yc = R.y + gyOf(NS.cut) / GH * R.h; c.strokeStyle = 'rgba(18,22,20,.7)'; c.lineWidth = (mini ? 3 : 4.2) * k; c.beginPath(); c.moveTo(R.x, yc); c.lineTo(R.x + R.w, yc); c.stroke();
    c.strokeStyle = COL.probe; c.lineWidth = (mini ? 1.6 : 2.2) * k; c.setLineDash([7 * k, 4 * k]); c.beginPath(); c.moveTo(R.x, yc); c.lineTo(R.x + R.w, yc); c.stroke(); c.setLineDash([]);
    if (!mini){
      c.font = '800 ' + 13 * k + 'px ' + FM; c.textBaseline = 'middle'; c.textAlign = 'center';
      [['W', R.x + 12 * k], ['E', R.x + R.w - 12 * k]].forEach(function(e){ c.fillStyle = COL.probe; rrect(c, e[1] - 9 * k, yc - 9 * k, 18 * k, 18 * k, 4 * k); c.fill(); c.fillStyle = '#1E2320'; c.fillText(e[0], e[1], yc + 0.5 * k); });
      if (!o.export){ var hx = R.x + R.w * 0.88, hw = 34 * k, hh = 16 * k; c.fillStyle = COL.probe; rrect(c, hx - hw / 2, yc - hh / 2, hw, hh, 8 * k); c.fill(); c.strokeStyle = '#1E2320'; c.lineWidth = 1.6 * k;
        c.beginPath(); c.moveTo(hx - 6 * k, yc - 2.5 * k); c.lineTo(hx, yc - 6 * k); c.lineTo(hx + 6 * k, yc - 2.5 * k); c.moveTo(hx - 6 * k, yc + 2.5 * k); c.lineTo(hx, yc + 6 * k); c.lineTo(hx + 6 * k, yc + 2.5 * k); c.stroke(); }
      if (NS.hover != null){ var hxp = R.x + NS.hover * R.w; c.beginPath(); c.arc(hxp, yc, 5.5 * k, 0, 6.2832); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2 * k; c.strokeStyle = '#1E2320'; c.stroke(); }
    }
  }
  /* scale bar and tag */
  if (!mini){
    var sbw = 100 / WKM * R.w, sx = R.x + 12 * k, sy = R.y + R.h - 14 * k; c.strokeStyle = 'rgba(18,22,20,.8)'; c.lineWidth = 5 * k; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + sbw, sy); c.stroke();
    c.strokeStyle = '#F4F1E8'; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(sx, sy - 4 * k); c.lineTo(sx, sy); c.lineTo(sx + sbw, sy); c.lineTo(sx + sbw, sy - 4 * k); c.stroke();
    c.font = '700 ' + 13 * k + 'px ' + FM; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; txt(c, '100 km', sx + sbw + 7 * k, sy + 3 * k, k, '#F4F1E8');
    c.textAlign = 'right'; c.font = '700 ' + 13 * k + 'px ' + FM; txt(c, 'N ↑', R.x + R.w - 10 * k, R.y + 18 * k, k, '#F4F1E8');
    if (a > 2.6){ c.font = '700 ' + 13 * k + 'px ' + FM; c.textAlign = 'right'; var tg = 'ANCIENT RELIEF INFERRED', tw = c.measureText(tg).width; c.fillStyle = 'rgba(24,28,26,.82)'; rrect(c, R.x + R.w - tw - 22 * k, R.y + R.h - 28 * k, tw + 14 * k, 20 * k, 4 * k); c.fill(); c.fillStyle = '#D9D4C6'; c.fillText(tg, R.x + R.w - 15 * k, R.y + R.h - 13.5 * k); }
  }
  c.restore();
  c.strokeStyle = COL.line; c.lineWidth = 1; rrect(c, R.x, R.y, R.w, R.h, 6 * k); c.stroke();
  if (o.plates) drawGlobe(c, R.x + 58 * k + 12 * k, R.y + 58 * k + 12 * k, 58 * k, k, a);
}
BNY.drawMapPanel = drawMapPanel;

/* small globe: where New York sits and what is near it (plate model already in the tool) */
function drawGlobe(c, cx, cy, r, k, a){
  if (typeof PL === 'undefined' || !PL.ready) return;
  var aa = cl(a, 0, 1000); reconstruct(aa); var ny = nyPos(aa); if (!ny) return;
  var proj = d3.geoOrthographic().rotate([-ny[0], -cl(ny[1], -70, 70)]).translate([cx, cy]).scale(r).clipAngle(90).precision(0.6), path = d3.geoPath(proj, c);
  c.save();
  c.beginPath(); c.arc(cx, cy, r + 4 * k, 0, 6.2832); c.fillStyle = 'rgba(24,28,26,.88)'; c.fill();
  c.beginPath(); path({ type:'Sphere' }); c.fillStyle = '#1D4868'; c.fill();
  c.beginPath(); path(d3.geoGraticule().step([30, 30])()); c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 0.7 * k; c.stroke();
  c.beginPath(); path({ type:'LineString', coordinates:[[-180, 0], [-90, 0], [0, 0], [90, 0], [180, 0]] }); c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1 * k; c.stroke();
  c.beginPath(); path(PL.other); c.fillStyle = '#A99B7D'; c.fill();
  c.beginPath(); path(PL.na); c.fillStyle = '#E8E4D9'; c.fill();
  var pn = proj(ny); c.beginPath(); c.arc(pn[0], pn[1], 4.2 * k, 0, 6.2832); c.fillStyle = COL.probe; c.fill(); c.lineWidth = 1.6 * k; c.strokeStyle = '#111'; c.stroke();
  c.beginPath(); c.arc(cx, cy, r, 0, 6.2832); c.strokeStyle = 'rgba(244,241,232,.55)'; c.lineWidth = 1.2 * k; c.stroke();
  var la = Math.round(ny[1]); c.font = '700 ' + 13 * k + 'px ' + FM; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  txt(c, 'NY  ' + Math.abs(la) + '°' + (la === 0 ? '' : la > 0 ? ' N' : ' S'), cx, cy + r + 19 * k, k, COL.probe);
  c.restore();
}

/* ═══════════ section ═══════════ */
var ZMAX = 5.2, ZMIN = -4.6;
function sectionData(fr, lat){
  var iy = cl(Math.round(gyOf(lat) - 0.5), 0, GH - 1), a = fr.a, D = { iy:iy, n:GW, surf:new Float32Array(GW), ice:new Float32Array(GW), hz:[], kind:new Uint8Array(GW), d2:new Float32Array(GW), d3:new Float32Array(GW) }, o = [0, 0, 0, 0, 0, 0], k, x;
  for (k = 0; k < 6; k++) D.hz.push(new Float32Array(GW));
  for (x = 0; x < GW; x++){ var i = iy * GW + x; D.surf[x] = fr.z[i]; D.ice[x] = fr.ice[i]; horizons(i, a, fr.z[i], o); for (k = 0; k < 6; k++) D.hz[k][x] = o[k]; }
  if (a > 0.5){ var tmp = new Float32Array(GW), w = a > 20 ? 4 : 2; for (k = 0; k < 6; k++){ var hz = D.hz[k]; for (x = 0; x < GW; x++){ var s2 = 0, n2 = 0; for (var j = Math.max(0, x - w); j <= Math.min(GW - 1, x + w); j++){ s2 += hz[j]; n2++; } tmp[x] = s2 / n2; } hz.set(tmp); } }
  return D;
}
function sillRow(iy){ /* Palisades outcrop column on this row, if any */
  var best = -1; for (var x = GW - 1; x >= 0; x--){ var i = iy * GW + x; if (F.cls[i] === 8 && F.dR[i] >= 0 && F.dE[i] > -40 && F.dE[i] < 45 && lonOf(x) > -74.35 && lonOf(x) < -73.8){ best = x; break; } }
  return best;
}
function drawSectionPanel(c, R, k, fr, o){
  o = o || {}; var a = fr.a, D = sectionData(fr, NS.cut), iy = D.iy, rul = 30 * k, X0 = R.x, X1 = R.x + R.w, Y0 = R.y + rul, Y1 = R.y + R.h;
  function X(g){ return X0 + (g + 0.5) / GW * (X1 - X0); }
  function Y(z){ return Y0 + (ZMAX - z) / (ZMAX - ZMIN) * (Y1 - Y0); }
  var used = {}, x, i, kk;
  c.save(); rrect(c, R.x, R.y, R.w, R.h, 6 * k); c.clip();
  c.fillStyle = '#171B18'; c.fillRect(R.x, R.y, R.w, R.h);
  var sky = c.createLinearGradient(0, Y0, 0, Y(0)); sky.addColorStop(0, '#1A2029'); sky.addColorStop(1, '#2A3644'); c.fillStyle = sky; c.fillRect(X0, Y0, X1 - X0, Y(0) - Y0);
  var SW = GW * 2, SH = Math.max(40, Math.round((Y1 - Y0) * Math.min(2, (window.devicePixelRatio || 1) * 1.25) * (o.bare ? 1 : 1))), sc0 = secCan(SW, SH), mc = c; c = sc0.getContext('2d'); c.clearRect(0, 0, SW, SH);
  var cw = 2, YS = function(z){ return (ZMAX - z) / (ZMAX - ZMIN) * SH; };
  var eCont = 110, post = a <= 460.5, sill = sillRow(iy), dRarr = F.dR, dCarr = F.dC, dEarr = F.dE, cls = F.cls;
  var arcOn = a <= 505 && a >= 449, ea = arcOn ? kf(a, K.arc) : 0, eAv = a <= 450 ? kf(a, K.aval) : 1e6;
  var riftF = a <= 232 ? ss(232, 200, a) : 0, cpF = a <= 100 ? ss(100, 23, a) : 0, sillOn = a <= 201.6, sillHot = sillOn ? ss(199.2, 201.2, a) : 0, tillOn = a < 0.0215 ? ss(0.0215, 0.016, a) : 0;
  var hzT = [D.hz[0], D.hz[1], D.hz[2], D.hz[3], D.hz[4], D.hz[5]], LK = ['L1', 'L2', 'L3', 'L4', 'L5'];
  function rect(xp, zt, zb, col){ if (zt <= zb) return; var yt = YS(Math.min(zt, ZMAX)), yb = YS(Math.max(zb, ZMIN)); if (yb <= yt) return; c.fillStyle = col; c.fillRect(xp, yt, cw, yb - yt); }
  var sm = new Float32Array(GW), acc = 0, cnt = 0, RW = 14; for (x = 0; x < GW; x++){ acc = 0; cnt = 0; for (var q2 = Math.max(0, x - RW); q2 <= Math.min(GW - 1, x + RW); q2++){ acc += D.surf[q2]; cnt++; } sm[x] = acc / cnt; }
  for (x = 0; x < GW; x++){
    i = iy * GW + x; var e = dEarr[i], s = D.surf[x], xp = x * 2, cc = cls[i];
    /* depth below the surface where layered rock gives way upward to thrust-over rock */
    var thr = post ? (e < -30 ? 0 : 1.25 * ss(-30, 0, e) + 0.05 * Math.max(0, e)) : 0;
    var stackTop = Math.min(s, sm[x] - thr), hasStack = e < (post ? 85 : eCont + 30);
    if (hasStack){
      var zb = ZMIN, zt = Math.min(hzT[0][x], stackTop), lastCol = MAT.base.c; rect(xp, zt, zb, MAT.base.c); used.base = 1; zb = zt;
      for (kk = 0; kk < 5; kk++){ if (hzT[kk + 1][x] - hzT[kk][x] < 0.006) continue; zt = Math.min(hzT[kk + 1][x], stackTop); if (zt > zb){
          var col = MAT[LK[kk]].c; if (kk === 3){ var w = cl((-e - 120) / 330, 0, 1); col = mix(MAT.L4.c, L4W, w * 0.75); }
          rect(xp, zt, zb, col); used[LK[kk]] = 1; lastCol = col;
          if (kk === 2 && a <= 427){ var ws = F.wSalt[i]; if (ws > 0.25){ var th = (zt - zb), sf = a >= 419 ? ss(427, 419, a) : 1, st = Math.min(th * 0.42, 0.22) * ws * sf, mid = zb + th * 0.55; rect(xp, mid + st / 2, mid - st / 2, MAT.salt.c); used.salt = 1; } }
          zb = zt; } }
      if (stackTop > zb) rect(xp, stackTop, zb, lastCol);
      if (thr > 0.01 && s > stackTop){ rect(xp, s, stackTop, MAT.def.c); used.def = 1; }
    } else {
      /* east of the old continental edge */
      var col2 = MAT.def.c, key = 'def';
      if (!post){
        if (arcOn && Math.abs(e - ea) < 60){ col2 = MAT.arc.c; key = 'arc'; }
        else if (a <= 640 && kf(a, K.open) > 0.45){ col2 = MAT.ocr.c; key = 'ocr'; }
        else { col2 = MAT.base.c; key = 'base'; }
      } else if (e > 150 && e > eAv - 10){ col2 = MAT.aval.c; key = 'aval'; }
      else if (e > 150 && a > 400 && s < -0.15){ col2 = MAT.ocr.c; key = 'ocr'; }
      else if (cc === 1 && e < 150){ col2 = MAT.base.c; key = 'base'; }
      rect(xp, s, ZMIN, col2); used[key] = 1;
      if (key === 'ocr' && !post){ rect(xp, s, s - 0.16, MAT.L1.c); }
    }
    /* rift basin fill */
    if (riftF > 0 && dRarr[i] > 0 && dEarr[i] > -60){ var dep = Math.min(2.6, 0.2 * dRarr[i]) * riftF; rect(xp, s, s - dep, MAT.red.c); used.red = 1; }
    /* coastal plain wedge */
    if (cpF > 0 && dCarr[i] > 0){ var dc = dCarr[i], tcp = (dc < 60 ? 0.016 * dc : 0.96 + 0.045 * (dc - 60)) * cpF; if (tcp > 0.01){ rect(xp, s, s - Math.min(tcp, 4.4), MAT.cp.c); used.cp = 1; } }
    if (tillOn > 0 && s > 0 && F.dI[i] > -6 && (dCarr[i] > 0 || cls[i] === 9)){ rect(xp, s, s - 0.07 * tillOn, MAT.till.c); used.till = 1; }
    /* water and ice */
    if (D.ice[x] > 0){ rect(xp, s + D.ice[x], s, MAT.ice.c); used.ice = 1; }
    else if (s < 0){ c.globalAlpha = 0.86; rect(xp, 0, s, fr.sp[i] === 1 ? '#9FC4C0' : MAT.water.c); c.globalAlpha = 1; used.water = 1; }
  }
  c = mc; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(sc0, 0, 0, SW, SH, X0, Y0, X1 - X0, Y1 - Y0);
  /* Palisades sill: a sheet dipping west from its outcrop */
  if (sillOn && sill >= 0 && riftF > 0){ c.beginPath(); var n = 0;
    for (x = sill; x >= Math.max(0, sill - 34); x--){ i = iy * GW + x; if (!(dRarr[i] > 0)) break; var zs = D.surf[sill] - (sill - x) * CS * 0.085; c.lineTo(X(x), Y(zs)); n++; }
    if (n > 1){ for (var xx = sill - n + 1; xx <= sill; xx++){ var zs2 = D.surf[sill] - (sill - xx) * CS * 0.085 - 0.34; c.lineTo(X(xx), Y(zs2)); } c.closePath(); c.fillStyle = mix(MAT.sill.c, MAT.magma.c, sillHot); c.fill(); used[sillHot > 0.3 ? 'magma' : 'sill'] = 1; } }
  /* fold lines in the deformed rock */
  /* surface line */
  c.beginPath(); for (x = 0; x < GW; x++){ var yy = Y(D.surf[x] + D.ice[x]); if (x) c.lineTo(X(x), yy); else c.moveTo(X(x), yy); } c.strokeStyle = 'rgba(16,20,18,.85)'; c.lineWidth = 1.2 * k; c.stroke();
  /* sea level */
  var ysl = Y(0); c.strokeStyle = 'rgba(232,228,217,.5)'; c.lineWidth = 1 * k; c.setLineDash([5 * k, 4 * k]); c.beginPath(); c.moveTo(X0, ysl); c.lineTo(X1, ysl); c.stroke(); c.setLineDash([]);
  if (o.bare){ c.restore(); return D; }
  c.font = '500 ' + 13 * k + 'px ' + FM; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; txt(c, 'sea level', X0 + 30 * k, ysl - 4 * k, k, '#D9D4C6');
  /* height scale (km) */
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '600 ' + 13 * k + 'px ' + FM;
  [4, 2, -2, -4].forEach(function(z){ var y = Y(z); c.strokeStyle = 'rgba(232,228,217,.55)'; c.lineWidth = 1 * k; c.beginPath(); c.moveTo(X0, y); c.lineTo(X0 + 7 * k, y); c.stroke(); txt(c, (z > 0 ? '+' : '−') + Math.abs(z) + (z === 4 ? ' km' : ''), X0 + 10 * k, y, k, '#D9D4C6'); });
  /* ruler with places along the cut */
  c.fillStyle = '#1F2421'; c.fillRect(X0, R.y, X1 - X0, rul); c.fillStyle = COL.line; c.fillRect(X0, R.y + rul - 1, X1 - X0, 1);
  c.font = '800 ' + 13 * k + 'px ' + FM; c.textBaseline = 'middle'; c.textAlign = 'center';
  [['W', X0 + 13 * k], ['E', X1 - 13 * k]].forEach(function(e){ c.fillStyle = COL.probe; rrect(c, e[1] - 9 * k, R.y + rul / 2 - 9 * k, 18 * k, 18 * k, 4 * k); c.fill(); c.fillStyle = '#1E2320'; c.fillText(e[0], e[1], R.y + rul / 2 + 0.5 * k); });
  c.font = '600 ' + 13 * k + 'px ' + FB; var lastR = X0 + 26 * k, cy = lat2y(NS.cut);
  GAZ.map(function(g){ return { n:g[0], x:X0 + gxOf(g[1]) / GW * (X1 - X0), d:Math.abs(lat2y(g[2]) - cy), r:g[3] }; }).filter(function(g){ return g.d <= g.r; }).sort(function(p, q){ return p.x - q.x; }).forEach(function(g){
    var tw = c.measureText(g.n).width; if (g.x - tw / 2 < lastR + 8 * k || g.x + tw / 2 > X1 - 28 * k) return; c.fillStyle = '#E8E4D9'; c.fillText(g.n, g.x, R.y + rul / 2); c.fillStyle = 'rgba(232,228,217,.6)'; c.fillRect(g.x - 0.5 * k, R.y + rul - 5 * k, 1 * k, 5 * k); lastR = g.x + tw / 2; });
  /* tags */
  var vex = ((Y1 - Y0) / (ZMAX - ZMIN)) / ((X1 - X0) / WKM), tg = 'VERTICAL EXAGGERATION ×' + Math.round(vex);
  c.font = '700 ' + 13 * k + 'px ' + FM; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; var tw2 = c.measureText(tg).width; c.fillStyle = 'rgba(24,28,26,.82)'; rrect(c, X1 - tw2 - 20 * k, Y1 - 27 * k, tw2 + 14 * k, 20 * k, 4 * k); c.fill(); c.fillStyle = '#D9D4C6'; c.fillText(tg, X1 - 13 * k, Y1 - 12.5 * k);
  /* hover line */
  if (NS.hover != null && !o.export){ var hx = X0 + NS.hover * (X1 - X0); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1 * k; c.beginPath(); c.moveTo(hx, Y0); c.lineTo(hx, Y1); c.stroke(); }
  c.restore();
  c.strokeStyle = COL.line; c.lineWidth = 1; rrect(c, R.x, R.y, R.w, R.h, 6 * k); c.stroke();
  D.used = used; D.rect = { X0:X0, X1:X1, Y0:Y0, Y1:Y1 };
  return D;
}
var _sec = null;
function secCan(w, h){ if (!_sec) _sec = document.createElement('canvas'); if (_sec.width !== w || _sec.height !== h){ _sec.width = w; _sec.height = h; } return _sec; }
function mix(h1, h2, t){ var p = hex(h1), q = hex(h2); return 'rgb(' + Math.round(lp(p[0], q[0], t)) + ',' + Math.round(lp(p[1], q[1], t)) + ',' + Math.round(lp(p[2], q[2], t)) + ')'; }
BNY.drawSectionPanel = drawSectionPanel;

/* ═══════════ legend ═══════════ */
var ROCK_ORDER = ['water', 'ice', 'till', 'cp', 'red', 'sill', 'magma', 'L5', 'L4', 'salt', 'L3', 'L2', 'L1', 'def', 'aval', 'arc', 'ocr', 'base'];
function drawLegend(c, R, k, used, o){
  o = o || {}; if (!R || R.h < 26 * k) return;
  var items = [], fs = 13 * k, lh = 19 * k;
  if (o.map !== false) MAPKEY.forEach(function(m){ items.push({ c:m[0], n:m[1], g:0 }); });
  if (o.map !== false && NS.bed) items.push({ c:'#F2C14E', n:'Rocks of this age at the surface today', g:0 });
  var rocks = []; if (used) ROCK_ORDER.forEach(function(id){ if (used[id] && id !== 'water' && id !== 'ice') rocks.push({ c:MAT[id].c, n:MAT[id].n, g:1 }); });
  c.save(); c.font = '500 ' + fs + 'px ' + FB; c.textBaseline = 'middle'; c.textAlign = 'left';
  function head(t, x, y){ c.font = '700 ' + 13 * k + 'px ' + FM; c.fillStyle = '#A6A499'; c.fillText(t, x, y); c.font = '500 ' + fs + 'px ' + FB; }
  function sw(it, x, y){ c.fillStyle = it.c; rrect(c, x, y - 6 * k, 13 * k, 12 * k, 2.5 * k); c.fill(); c.strokeStyle = 'rgba(232,228,217,.35)'; c.lineWidth = 0.8 * k; c.stroke(); c.fillStyle = '#E8E4D9'; c.fillText(it.n, x + 19 * k, y + 0.5 * k); return 19 * k + c.measureText(it.n).width; }
  if (R.mode === 'float'){ var bh = (items.length + 1) * lh + 12 * k, bw = 150 * k; c.fillStyle = 'rgba(30,35,32,.9)'; rrect(c, R.x, R.y, bw, bh, 6 * k); c.fill(); c.strokeStyle = COL.line; c.lineWidth = 1; c.stroke();
    head('MAP', R.x + 10 * k, R.y + 14 * k); items.forEach(function(it, j){ sw(it, R.x + 10 * k, R.y + 14 * k + (j + 1) * lh); }); c.restore(); return; }
  var x = R.x, y = R.y + 9 * k, maxY = R.y + R.h - 4 * k;
  function flow(list, title){ if (!list.length || y > maxY) return;
    if (R.mode === 'col'){ head(title, x, y); y += lh; list.forEach(function(it){ if (y > maxY) return; sw(it, x, y); y += lh; }); y += 6 * k; return; }
    head(title, x, y); var hw = 70 * k, cx = x + hw; list.forEach(function(it){ var w = 19 * k + c.measureText(it.n).width + 14 * k; if (cx + w - 14 * k > R.x + R.w && cx > x + hw){ cx = x + hw; y += lh; } if (y > maxY) return; sw(it, cx, y); cx += w; }); y += lh + 4 * k; }
  function rowsFor(list){ var hw = 70 * k, cx = hw, n = 1; list.forEach(function(it){ var w = 19 * k + c.measureText(it.n).width + 14 * k; if (cx + w - 14 * k > R.w && cx > hw){ cx = hw; n++; } cx += w; }); return n; }
  if (R.mode === 'col'){ if (o.map !== false) flow(items, 'MAP'); flow(rocks, 'SECTION'); }
  else { flow(rocks, 'SECTION'); if (o.map !== false && y + (rowsFor(items) - 1) * lh <= maxY) flow(items, 'MAP'); }
  c.restore();
}
BNY.drawLegend = drawLegend;

/* ═══════════ scene ═══════════ */
function drawScene(c, W, H, k, o){
  o = o || {};
  c.save(); c.fillStyle = '#171B18'; c.fillRect(0, 0, W, H);
  if (!BNY.ready){ c.fillStyle = COL.t2; c.font = '500 ' + 15 * k + 'px ' + FB; c.textAlign = 'center'; c.fillText(BNY.failed ? 'Map data could not be loaded' : 'Loading New York…', W / 2, H / 2); c.restore(); return null; }
  var a = cl(S.age, 0, 1000), fr = frameAt(a), L = layout(W, H, k, o), D = null;
  if (L.view === 'angled'){
    if (o.export && BNY.gl && BNY.gl.canvas){ BNY.gl.render(fr); var g = L.gl; c.drawImage(BNY.gl.canvas, g.x, g.y, g.w, g.h); }
    drawLegend(c, L.leg, k, null, {});
  } else {
    if (L.map) drawMapPanel(c, L.map, k, fr, { plates:NS.plates, export:o.export });
    if (L.sec) D = drawSectionPanel(c, L.sec, k, fr, { export:o.export });
    if (L.mini) drawMapPanel(c, L.mini, k, fr, { mini:true, cut:true, plates:false });
    drawLegend(c, L.leg, k, D ? D.used : null, {});
    if (!L.map && NS.plates && L.sec) drawGlobe(c, L.sec.x + L.sec.w - 74 * k, L.sec.y + L.sec.h + 80 * k, 58 * k, k, a);
  }
  if (o.stamp){ c.font = '700 ' + 22 * k + 'px ' + FD; c.fillStyle = COL.t1; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText(ageLong(a), W - 14 * k, (o.top || 52 * k) - 14 * k); }
  c.restore();
  BNY._L = o.export ? BNY._L : L;
  return L;
}
BNY.drawScene = drawScene;

/* ═══════════ live canvas, interaction ═══════════ */
var ncv = null, nctx = null, NV = { w:0, h:0, d:1 };
function chipsBottom(){ var ch = document.getElementById('nChips'), st = document.getElementById('stage'); if (!ch || !st) return 52; var r = ch.getBoundingClientRect(), s = st.getBoundingClientRect(); return r.height ? r.bottom - s.top + 8 : 52; }
BNY.size = function(){ if (!ncv) return; var r = document.getElementById('stage').getBoundingClientRect(), d = window.devicePixelRatio || 1; NV.w = r.width; NV.h = r.height; NV.d = d; ncv.width = Math.round(r.width * d); ncv.height = Math.round(r.height * d); if (BNY.gl) BNY.gl.resize(); };
BNY.draw = function(){
  if (!ncv) return; if (!NV.w) BNY.size();
  nctx.setTransform(NV.d, 0, 0, NV.d, 0, 0);
  var o = { top:chipsBottom(), bot:62 };
  if (NS.view === 'angled'){ nctx.clearRect(0, 0, NV.w, NV.h); if (!BNY.ready){ drawScene(nctx, NV.w, NV.h, 1, o); return; }
    var L = layout(NV.w, NV.h, 1, o); BNY._L = L; if (BNY.gl){ BNY.gl.place(L.gl); BNY.gl.render(frameAt(cl(S.age, 0, 1000))); }
    drawLegend(nctx, L.leg, 1, null, {});
    var tg = 'VERTICAL EXAGGERATION ×' + VEX3 + (S.age > 2.6 ? ' · ANCIENT RELIEF INFERRED' : ''); nctx.font = '700 13px ' + FM; nctx.textAlign = 'right'; nctx.textBaseline = 'alphabetic'; var tw = nctx.measureText(tg).width;
    nctx.fillStyle = 'rgba(24,28,26,.82)'; rrect(nctx, NV.w - tw - 26, NV.h - 62 - 30, tw + 14, 20, 4); nctx.fill(); nctx.fillStyle = '#D9D4C6'; nctx.fillText(tg, NV.w - 19, NV.h - 62 - 15.5);
    if (!BNY.gl){ nctx.fillStyle = COL.t2; nctx.font = '500 15px ' + FB; nctx.textAlign = 'center'; nctx.fillText(BNY.glFailed ? 'The angled view needs WebGL' : 'Loading the angled view…', NV.w / 2, NV.h / 2); }
    return; }
  drawScene(nctx, NV.w, NV.h, 1, o);
};
function setView(v){
  NS.view = v; document.querySelectorAll('#nvSeg .cc-segmented-btn').forEach(function(b){ b.classList.toggle('is-active', b.dataset.v === v); });
  var g = document.getElementById('n3d'); if (g) g.style.display = v === 'angled' ? 'block' : 'none';
  document.getElementById('nReset').style.display = v === 'angled' ? '' : 'none';
  document.getElementById('ncWrap').style.display = v === 'map' ? 'none' : '';
  ncv.style.pointerEvents = v === 'angled' ? 'none' : '';
  if (v === 'angled' && !BNY.gl && !BNY.glLoading) loadGL();
  redraw(); syncHashSoon();
}
function setCut(lat, quiet){
  NS.cut = cl(Math.round(lat * 100) / 100, 40.0, 45.3);
  document.querySelectorAll('#ncSeg .cc-segmented-btn').forEach(function(b){ b.classList.toggle('is-active', Math.abs(+b.dataset.lat - NS.cut) < 0.03); });
  redraw(); if (!quiet) syncHashSoon();
}
BNY.setView = setView; BNY.setCut = setCut;
function hitPanel(x, y){ var L = BNY._L; if (!L) return null; var R = L.map || L.mini; if (R && x >= R.x && x <= R.x + R.w && y >= R.y && y <= R.y + R.h) return { p:'map', fx:(x - R.x) / R.w, lat:latOf((y - R.y) / R.h * GH), R:R };
  if (L.sec && x >= L.sec.x && x <= L.sec.x + L.sec.w && y >= L.sec.y && y <= L.sec.y + L.sec.h) return { p:'sec', fx:(x - L.sec.x) / L.sec.w }; return null; }
function wirePointer(){
  var down = false;
  function at(e){ var r = ncv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  ncv.addEventListener('pointerdown', function(e){ if (!BNY.ready || NS.view === 'map') return; var p = at(e), h = hitPanel(p[0], p[1]); if (h && h.p === 'map'){ down = true; NS.dragging = true; ncv.setPointerCapture(e.pointerId); setCut(h.lat, true); } });
  ncv.addEventListener('pointermove', function(e){ if (!BNY.ready) return; var p = at(e), h = hitPanel(p[0], p[1]);
    if (down){ if (!e.buttons){ down = false; NS.dragging = false; return; } var L = BNY._L, R = L.map || L.mini; setCut(latOf(cl((p[1] - R.y) / R.h, 0, 1) * GH), true); NS.hover = cl((p[0] - R.x) / R.w, 0, 1); return; }
    var hv = h && NS.view !== 'map' ? h.fx : null; ncv.style.cursor = h && h.p === 'map' && NS.view !== 'map' ? 'ns-resize' : h && h.p === 'sec' ? 'crosshair' : 'default';
    if (hv !== NS.hover){ NS.hover = hv; redraw(); } });
  function up(){ if (down){ down = false; NS.dragging = false; syncHashSoon(); } }
  ncv.addEventListener('pointerup', up); ncv.addEventListener('pointercancel', up); window.addEventListener('blur', up);
  ncv.addEventListener('pointerleave', function(){ if (NS.hover != null && !down){ NS.hover = null; redraw(); } });
}

/* ═══════════ time strip ═══════════ */
function tx(u, W){ return 12 + u * (W - 24); }
BNY.drawTrack = function(c, W, H){
  var y0 = 6, bh = 15, a = cl(S.age, 0, 1000), i;
  var segs = [{ n:'Precambrian', a0:540, a1:1000, c:'#FEB342' }].concat(PERIODS.map(function(p){ return { n:p.n, a0:p.a0, a1:Math.min(p.a1, 540), c:PCOL[p.n] }; }));
  segs.forEach(function(p){ var x0 = tx(uOf(p.a1), W), x1 = tx(uOf(p.a0), W); c.fillStyle = p.c; c.globalAlpha = 0.8; c.fillRect(x0, y0, x1 - x0, bh); c.globalAlpha = 1;
    c.fillStyle = '#1E2320'; c.font = '700 13px ' + FB; c.textAlign = 'center'; c.textBaseline = 'middle'; var lab = c.measureText(p.n).width < x1 - x0 - 6 ? p.n : PABB[p.n] || ''; if (lab && c.measureText(lab).width < x1 - x0 - 3) c.fillText(lab, (x0 + x1) / 2, y0 + bh / 2 + 0.5); });
  /* scale breaks */
  [U1, U2, U3].forEach(function(u){ var x = tx(u, W); c.fillStyle = 'rgba(30,35,32,1)'; c.fillRect(x - 2.5, y0 - 2, 5, bh + 4); c.strokeStyle = '#E8E4D9'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x - 3.5, y0 + bh + 2); c.lineTo(x - 0.5, y0 - 2); c.moveTo(x + 0.5, y0 + bh + 2); c.lineTo(x + 3.5, y0 - 2); c.stroke(); });
  /* tick labels */
  c.font = '500 13px ' + FM; c.fillStyle = COL.t2; c.textBaseline = 'alphabetic';
  var ticks = [[1000, '1,000 Ma', 'left'], [540, '540', 'center'], [400, '400', 'center'], [300, '300', 'center'], [200, '200', 'center'], [100, '100', 'center'], [2.6, '2.6', 'right'], [0.1, '100 ka', 'left'], [0, 'Today', 'right']];
  if (W < 900) ticks = [[1000, '1,000', 'left'], [400, '400', 'center'], [300, '300', 'center'], [200, '200', 'center'], [100, '100 Ma', 'center'], [0, 'Today', 'right']];
  ticks.forEach(function(t){ var x = tx(uOf(t[0]), W); c.textAlign = t[2]; c.fillText(t[1], x + (t[2] === 'left' ? 2 : t[2] === 'right' ? -2 : 0), H - 6); if (t[0] > 2.6 && t[0] < 540){ c.fillStyle = 'rgba(30,35,32,.65)'; c.fillRect(x - 0.5, y0, 1, bh); c.fillStyle = COL.t2; } });
  /* snap ticks */
  var cur = snapIndexAt(a);
  SNAPS.forEach(function(s, j){ var x = tx(uOf(s.a), W); c.fillStyle = j === cur ? COL.probe : '#E8E4D9'; c.beginPath(); c.moveTo(x, y0 + bh + 1.5); c.lineTo(x - 4.5, y0 + bh + 9); c.lineTo(x + 4.5, y0 + bh + 9); c.closePath(); c.fill(); });
  var xc = tx(uOf(a), W); c.strokeStyle = COL.probe; c.lineWidth = 2.5; c.beginPath(); c.moveTo(xc, 3); c.lineTo(xc, H - 20); c.stroke(); c.fillStyle = COL.probe; c.beginPath(); c.arc(xc, y0 + bh / 2, 5, 0, 6.2832); c.fill(); c.strokeStyle = '#1E2320'; c.lineWidth = 1.2; c.stroke();
};
BNY.trackAct = function(x, W, click){
  var u = cl((x - 12) / (W - 24), 0, 1), best = -1, bd = 7; SNAPS.forEach(function(s, j){ var d = Math.abs(tx(uOf(s.a), W) - x); if (d < bd){ bd = d; best = j; } });
  var a = best >= 0 ? SNAPS[best].a : aOf(u); if (best < 0) a = a >= 10 ? Math.round(a) : a >= 0.1 ? Math.round(a * 10) / 10 : Math.round(a * 1000) / 1000;
  stopPlay(); S.age = a; redraw(); renderCardSoon(); syncBar(); syncHashSoon();
};

/* ═══════════ play ═══════════ */
var DUR = 76000;
function goSnap(j){ j = cl(j, 0, SNAPS.length - 1); stopPlay(); S.age = SNAPS[j].a; redraw(); renderCard(); syncBar(); syncHashSoon(); }
BNY.goSnap = goSnap;
BNY.step = function(dir){ var u = uOf(S.age), j; if (dir > 0){ for (j = 0; j < SNAPS.length; j++) if (uOf(SNAPS[j].a) > u + 1e-5){ goSnap(j); return; } } else { for (j = SNAPS.length - 1; j >= 0; j--) if (uOf(SNAPS[j].a) < u - 1e-5){ goSnap(j); return; } } };
BNY.togglePlay = function(){
  var btn = document.getElementById('nPlay'); btn.classList.remove('invite');
  if (S.play){ stopPlay(); return; }
  if (!BNY.ready) return;
  var u = uOf(S.age); if (u >= 0.9999){ u = 0; S.age = 1000; }
  var last = performance.now(), P = S.play = { raf:0 }, lastCard = 0, u0 = u;
  function tick(now){
    if (S.play !== P) return;
    var dt = Math.min(80, now - last); last = now; var un = u + dt / DUR, stop = false;
    if (NS.stops){ for (var j = 0; j < SNAPS.length; j++){ var us = uOf(SNAPS[j].a); if (us > u + 1e-6 && us <= un && us > u0 + 1e-6){ un = us; stop = true; break; } } }
    if (un >= 1){ un = 1; stop = true; }
    u = un; S.age = stop && snapIndexAt(aOf(u)) >= 0 ? SNAPS[snapIndexAt(aOf(u))].a : aOf(u); drawNow();
    if (now - lastCard > 160){ lastCard = now; renderCard(); syncBar(); }
    if (stop){ S.play = null; renderCard(); syncBar(); syncHashSoon(); return; }
    P.raf = requestAnimationFrame(tick);
  }
  P.raf = requestAnimationFrame(tick); syncBar();
};
BNY.syncBar = function(){
  var a = cl(S.age, 0, 1000), ch = chapterAt(a), pb = document.getElementById('nPlay'); if (!pb) return;
  pb.innerHTML = S.play ? '&#10073;&#10073; Pause' : uOf(a) >= 0.9999 ? '&#8634; Replay' : '&#9654; Play';
  document.querySelectorAll('#nChaps .snap').forEach(function(b, j){ b.classList.toggle('on', j === ch); });
  document.getElementById('nOut').textContent = ageShort(a);
  document.getElementById('nPrev').disabled = uOf(a) <= 1e-6; document.getElementById('nNext').disabled = uOf(a) >= 0.9999;
};

/* ═══════════ card ═══════════ */
var REGIONS = [ ['Adirondack Mountains', -75.2, -73.6, 43.3, 44.8], ['St. Lawrence Valley', -75.6, -74.7, 44.72, 45.0], ['Champlain Lowlands', -73.55, -73.35, 44.45, 45.0], ['Tug Hill Plateau', -75.9, -75.4, 43.45, 43.95],
  ['Erie-Ontario Lowlands', -79.0, -76.2, 43.0, 43.35], ['Mohawk River Valley', -75.3, -74.2, 42.85, 43.1], ['Hudson River Valley', -74.0, -73.75, 41.6, 43.0], ['Taconic Mountains', -73.6, -73.3, 42.0, 43.2], ['The Catskills', -74.8, -74.1, 41.9, 42.4],
  ['Allegheny Plateau', -79.5, -75.0, 42.0, 42.7], ['Hudson Highlands', -74.3, -73.8, 41.2, 41.45], ['Manhattan Prong', -73.95, -73.6, 40.75, 41.15], ['Newark Lowlands', -74.15, -73.95, 41.0, 41.2], ['Atlantic Coastal Plain', -73.7, -72.0, 40.6, 40.95] ];
var regCells = null;
function surfaceToday(a){
  if (!regCells){ regCells = REGIONS.map(function(r){ var out = []; for (var y = Math.floor(gyOf(r[4])); y <= Math.ceil(gyOf(r[3])); y++) for (var x = Math.floor(gxOf(r[1])); x <= Math.ceil(gxOf(r[2])); x++){ var i = y * GW + x; if (F.ny[i] && F.land[i] && !F.lake[i]) out.push(i); } return out; }); }
  var pad = Math.max(2.5, a * 0.012), gren = a >= 960, res = [];
  REGIONS.forEach(function(r, j){ var cells = regCells[j], n = 0; for (var q = 0; q < cells.length; q++){ var i = cells[q]; if (gren ? F.aB[i] >= 950 : (F.aB[i] > 0.5 && a >= F.aT[i] - pad && a <= F.aB[i] + pad && a < 960)) n++; } if (cells.length && n / cells.length >= 0.2) res.push([r[0], n / cells.length]); });
  res.sort(function(p, q){ return q[1] - p[1]; }); return res.slice(0, 4).map(function(r){ return r[0]; });
}
BNY.surfaceToday = surfaceToday;
BNY.card = function(){
  var a = cl(S.age, 0, 1000), ch = chapterAt(a), pe = periodAt(a), ep = epochAt(a), era = eraAt(a), h = '';
  var title = a > 539 ? (era ? era.n.replace(' Era', '') : 'Precambrian') : ep && pe && ep.indexOf(pe.n) >= 0 ? ep : pe ? pe.n + (ep ? ' · ' + ep : '') : '';
  var ny = (typeof PL !== 'undefined' && PL.ready) ? nyPos(a) : null, la = ny ? Math.round(ny[1]) : null;
  h += '<div class="k-eb">Building New York &middot; ' + esc(CHAPS[ch].n) + '</div>';
  h += '<div class="k-title">' + esc(title) + '</div>';
  h += '<div class="cc-kv-amber">';
  h += a < 1 ? '<div class="cc-kv"><span class="cc-kv-l">Years ago</span><span class="cc-kv-v">' + fmt(Math.round(a * 1000) * 1000) + '</span></div>' : '<div class="cc-kv"><span class="cc-kv-l">Million years ago</span><span class="cc-kv-v">' + (a < 10 ? fmt(a, 1) : fmt(Math.round(a))) + '</span></div>';
  h += '<div class="cc-kv"><span class="cc-kv-l">New York&rsquo;s latitude</span><span class="cc-kv-v">' + (la == null ? '&mdash;' : Math.abs(la) + '&deg;' + (la === 0 ? '' : la > 0 ? ' N' : ' S')) + '</span></div>';
  if (a <= 539) h += '<div class="cc-kv"><span class="cc-kv-l">NY rock record</span><span class="cc-kv-v">' + esc(rockAt(a)) + '</span></div>';
  h += '</div>';
  var ev = nyEventsAt(a);
  h += '<div class="k-sec">' + (a > 539 ? 'Precambrian events' : 'Events in New York') + '</div><ul class="k-ul">' + (ev.length ? ev.map(function(e){ return '<li class="ny">' + esc(e.t) + '</li>'; }).join('') : '<li class="none">None printed</li>') + '</ul>';
  if (BNY.ready && a >= 0.012){ var st = surfaceToday(a); h += '<div class="k-sec">At the surface today</div><ul class="k-ul">' + (st.length ? st.map(function(s){ return '<li>' + esc(s) + '</li>'; }).join('') : '<li class="none">None in New York</li>') + '</ul>'; }
  h += '<div class="k-acts two"><button class="k-act" data-go="page">Read across <span>&rarr;</span></button><button class="k-act" data-go="map">Continents <span>&rarr;</span></button></div>';
  h += '<div class="cc-card-src">Paleogeography after Isachsen et al. (2000), Geology of New York; ancient relief inferred. Bedrock: Geologic Map of New York (NYS Museum, 1970). Layers: Macrostrat. Plates: Merdith et al. (2021).</div>';
  return h;
};

/* ═══════════ loading ═══════════ */
BNY.load = function(){
  if (BNY.loading) return BNY.loading;
  var base = 'essrt-6-7/';
  BNY.loading = Promise.all([loadImg(base + 'bny-a.png'), loadImg(base + 'bny-b.png'), loadImg(base + 'bny-h.png'), fetch(base + 'bny-data.json').then(function(r){ if (!r.ok) throw new Error('data'); return r.json(); })])
    .then(function(v){ buildStatic(pixels(v[0]), pixels(v[1]), pixels(v[2]), v[3]); BNY.ready = true; redraw(); if (S.tab === 'ny') renderCard(); })
    .catch(function(e){ console.error(e); BNY.failed = true; redraw(); });
  return BNY.loading;
};
BNY.activate = function(){ BNY.load(); BNY.size(); };
BNY.init = function(){
  ncv = document.getElementById('ncv'); nctx = ncv.getContext('2d');
  document.querySelectorAll('#nvSeg .cc-segmented-btn').forEach(function(b){ b.onclick = function(){ setView(b.dataset.v); }; });
  document.querySelectorAll('#ncSeg .cc-segmented-btn').forEach(function(b){ b.onclick = function(){ setCut(+b.dataset.lat); }; });
  function tog(id, key){ var el = document.getElementById(id); el.onclick = function(){ NS[key] = !NS[key]; el.classList.toggle('on', NS[key]); el.setAttribute('aria-pressed', NS[key]); redraw(); syncHashSoon(); }; }
  tog('nBed', 'bed'); tog('nPlates', 'plates'); tog('nLab', 'labels');
  document.getElementById('nReset').onclick = function(){ if (BNY.gl) BNY.gl.reset(); };
  document.getElementById('nPlay').onclick = BNY.togglePlay;
  document.getElementById('nPrev').onclick = function(){ BNY.step(-1); }; document.getElementById('nNext').onclick = function(){ BNY.step(1); };
  var st = document.getElementById('nStops'); st.onclick = function(){ NS.stops = !NS.stops; st.classList.toggle('on', NS.stops); st.setAttribute('aria-pressed', NS.stops); };
  var box = document.getElementById('nChaps'); box.innerHTML = CHAPS.map(function(c, j){ return '<button class="snap" data-ch="' + j + '" title="' + esc(c.n) + '"><b><span class="lg">' + esc(c.n) + '</span><span class="sm">' + esc(c.s) + '</span></b><i>' + esc(c.r) + '</i></button>'; }).join('');
  box.querySelectorAll('.snap').forEach(function(b){ b.onclick = function(){ var chn = +b.dataset.ch; for (var j = 0; j < SNAPS.length; j++) if (SNAPS[j].ch === chn){ goSnap(j); break; } }; });
  wirePointer(); setCut(NS.cut, true);
};
/* deep link */
BNY.hashOut = function(q){ if (NS.view !== 'both') q.set('v', NS.view); if (Math.abs(NS.cut - 42.1) > 0.005) q.set('cut', String(NS.cut)); if (NS.bed) q.set('bed', '1'); if (NS.plates) q.set('plates', '1'); if (!NS.labels) q.set('labels', '0'); };
BNY.hashIn = function(q){
  var v = q.get('v'); if (v && ['map', 'both', 'section', 'angled'].indexOf(v) >= 0) setView(v);
  var cu = q.get('cut'); if (cu != null && !isNaN(+cu)) setCut(+cu, true);
  [['bed', 'nBed', 'bed', '1'], ['plates', 'nPlates', 'plates', '1']].forEach(function(t){ var on = q.get(t[0]) === t[3]; NS[t[2]] = on; var el = document.getElementById(t[1]); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); });
  if (q.get('labels') === '0'){ NS.labels = false; var el = document.getElementById('nLab'); el.classList.remove('on'); el.setAttribute('aria-pressed', false); }
};

/* ═══════════ angled view (three.js block) ═══════════ */
var VEX3 = 14;
function loadScript(src){ return new Promise(function(res, rej){ var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function(){ rej(new Error('load ' + src)); }; document.head.appendChild(s); }); }
function loadGL(){
  BNY.glLoading = true;
  (window.THREE ? Promise.resolve() : loadScript('long-island-glacial-terrain/lib/three.min.js')).then(function(){ return THREE.OrbitControls ? null : loadScript('long-island-glacial-terrain/lib/OrbitControls.js'); })
    .then(function(){ BNY.gl = makeGL(); BNY.glLoading = false; redraw(); }).catch(function(e){ console.error(e); BNY.glFailed = true; BNY.glLoading = false; redraw(); });
}
function makeGL(){
  var canvas = document.getElementById('n3d'), renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas:canvas, antialias:true, preserveDrawingBuffer:true, alpha:false }); } catch (e){ BNY.glFailed = true; return null; }
  renderer.setClearColor(0x171B18, 1);
  var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1.6, 10, 6000); cam.up.set(0, 0, 1); var ctl = new THREE.OrbitControls(cam, canvas);
  var HX = GW / 2, HY = GH / 2, nv = HX * HY, pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array((HX - 1) * (HY - 1) * 6), p = 0, x, y;
  for (y = 0; y < HY; y++) for (x = 0; x < HX; x++){ var q = y * HX + x; uv[q * 2] = (x * 2 + 1) / GW; uv[q * 2 + 1] = 1 - (y * 2 + 1) / GH; }
  for (y = 0; y < HY - 1; y++) for (x = 0; x < HX - 1; x++){ var a0 = y * HX + x, b0 = a0 + 1, c0 = a0 + HX, d0 = c0 + 1; idx[p++] = a0; idx[p++] = c0; idx[p++] = b0; idx[p++] = b0; idx[p++] = c0; idx[p++] = d0; }
  var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  var tcan = document.createElement('canvas'); tcan.width = GW * 2; tcan.height = GH * 2; var tctx = tcan.getContext('2d'), tex = new THREE.CanvasTexture(tcan); tex.anisotropy = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map:tex })); scene.add(mesh);
  /* front face: the section */
  var scan = document.createElement('canvas'); scan.width = 2048; scan.height = Math.round(2048 * (ZMAX - ZMIN) * VEX3 / WKM); var sctx = scan.getContext('2d'), stex = new THREE.CanvasTexture(scan);
  if ('colorSpace' in stex && THREE.SRGBColorSpace) stex.colorSpace = THREE.SRGBColorSpace;
  var fgeo = new THREE.PlaneGeometry(WKM, (ZMAX - ZMIN) * VEX3), front = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ map:stex, transparent:true, alphaTest:0.5, side:THREE.DoubleSide })); front.rotation.x = Math.PI / 2; scene.add(front);
  /* side and back walls */
  var wn = (HY * 2 + HX) * 2, wpos = new Float32Array(wn * 3), widx = [], wgeo = new THREE.BufferGeometry(); wgeo.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
  var walls = new THREE.Mesh(wgeo, new THREE.MeshBasicMaterial({ color:0x4A433F, side:THREE.DoubleSide })); scene.add(walls);
  var G = { canvas:canvas, key:'' };
  G.reset = function(){ var cy = lat2y(NS.cut) - HKM / 2; ctl.target.set(0, (HKM / 2 + cy) / 2 - 20, 0); cam.position.set(-120, cy - 760, 620); ctl.update(); G.draw(); };
  ctl.enableDamping = false; ctl.minDistance = 250; ctl.maxDistance = 2600; ctl.maxPolarAngle = Math.PI * 0.49; ctl.screenSpacePanning = true;
  ctl.addEventListener('change', function(){ G.draw(); });
  G.draw = function(){ renderer.render(scene, cam); };
  G.place = function(R){ if (!R) return; if (G.pw === R.w && G.ph === R.h && G.py === R.y) return; G.pw = R.w; G.ph = R.h; G.py = R.y; canvas.style.left = R.x + 'px'; canvas.style.top = R.y + 'px'; canvas.style.width = R.w + 'px'; canvas.style.height = R.h + 'px';
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(R.w, R.h, false); cam.aspect = R.w / R.h; cam.updateProjectionMatrix(); G.key = ''; };
  G.resize = function(){ G.pw = 0; };
  G.render = function(fr){
    var key = fr.key + '|' + NS.cut + '|' + NS.bed + '|' + NS.labels; if (key === G.key){ G.draw(); return; } G.key = key;
    var cutRow = cl(Math.round(gyOf(NS.cut) - 0.5), 0, GH - 1), cutH = Math.floor(cutRow / 2), z = fr.z, ice = fr.ice, sp = fr.sp, x, y, yCut = HKM / 2 - (cutRow + 0.5) * CS;
    function hgt(ix, iy){ var i = iy * GW + ix, h = z[i] + ice[i]; if (h < 0 || sp[i] === 5 && ice[i] === 0 && h < 0) h = 0; return h * VEX3; }
    for (y = 0; y < HY; y++){ var gy = y <= cutH ? (y === cutH ? cutRow : y * 2) : cutRow, wy = y < cutH ? HKM / 2 - (y * 2 + 0.5) * CS : yCut;
      for (x = 0; x < HX; x++){ var q = (y * HX + x) * 3; pos[q] = (x * 2 + 0.5) * CS - WKM / 2; pos[q + 1] = wy; pos[q + 2] = hgt(x * 2, gy); } }
    geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
    /* texture: the painted map with outlines and labels */
    drawMapPanel(tctx, { x:0, y:0, w:tcan.width, h:tcan.height }, 2, fr, { cut:false, export:true, plates:false }); tex.needsUpdate = true;
    /* section on the front face */
    sctx.clearRect(0, 0, scan.width, scan.height); drawSectionBare(sctx, scan.width, scan.height, fr); stex.needsUpdate = true;
    front.position.set(0, yCut - 0.3, (ZMAX + ZMIN) / 2 * VEX3);
    /* walls: west, east (from the cut north) and north */
    var w = 0, zb = ZMIN * VEX3; widx.length = 0;
    function strip(pts){ var s0 = w; pts.forEach(function(pt){ wpos[w * 3] = pt[0]; wpos[w * 3 + 1] = pt[1]; wpos[w * 3 + 2] = pt[2]; w++; wpos[w * 3] = pt[0]; wpos[w * 3 + 1] = pt[1]; wpos[w * 3 + 2] = zb; w++; }); for (var j = 0; j < pts.length - 1; j++){ var a1 = s0 + j * 2; widx.push(a1, a1 + 1, a1 + 2, a1 + 2, a1 + 1, a1 + 3); } }
    var west = [], east = [], north = [];
    for (y = 0; y <= cutH; y++){ var gy2 = y === cutH ? cutRow : y * 2, yy = y === cutH ? yCut : HKM / 2 - (y * 2 + 0.5) * CS; west.push([0.5 * CS - WKM / 2, yy, hgt(0, gy2)]); east.push([(GW - 1.5) * CS - WKM / 2, yy, hgt(GW - 2, gy2)]); }
    for (x = 0; x < HX; x++) north.push([(x * 2 + 0.5) * CS - WKM / 2, HKM / 2 - 0.5 * CS, hgt(x * 2, 0)]);
    strip(west); strip(east); strip(north);
    wgeo.setIndex(widx); wgeo.attributes.position.needsUpdate = true; wgeo.setDrawRange(0, widx.length); wgeo.computeBoundingSphere();
    G.draw();
  };
  G.reset();
  return G;
}
/* the section alone, edge to edge, transparent above the ground (for the block's front face) */
function drawSectionBare(c, W, H, fr){
  var keepH = NS.hover; NS.hover = null;
  var off = document.createElement('canvas'); off.width = W; off.height = H; var oc = off.getContext('2d');
  drawSectionPanel(oc, { x:0, y:-30, w:W, h:H + 30 }, 1, fr, { export:true, bare:true });
  c.drawImage(off, 0, 0);
  /* clear everything above the surface */
  var D = sectionData(fr, NS.cut); c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(0, 0);
  for (var x = 0; x < GW; x++){ var s = Math.max(D.surf[x] + D.ice[x], 0); c.lineTo((x + 0.5) / GW * W, (ZMAX - s) / (ZMAX - ZMIN) * H - 0.5); }
  c.lineTo(W, 0); c.closePath(); c.fill(); c.restore(); NS.hover = keepH;
}

/* ═══════════ black & white PDF ═══════════ */
function grayMap(a){
  var fr = frameAt(a, true), z = fr.z, ice = fr.ice, sp = fr.sp, dl = fr.dl, cv = document.createElement('canvas'); cv.width = GW * 1.5; cv.height = GH * 1.5;
  var small = document.createElement('canvas'); small.width = GW; small.height = GH; var sc = small.getContext('2d'), im = sc.createImageData(GW, GH), px = im.data;
  for (var y = 0; y < GH; y++) for (var x = 0; x < GW; x++){ var i = y * GW + x, g, zz = z[i];
    var xl = x > 0 ? i - 1 : i, xr = x < GW - 1 ? i + 1 : i, yu = y > 0 ? i - GW : i, yd = y < GH - 1 ? i + GW : i, sv = ((z[xl] + ice[xl]) - (z[xr] + ice[xr]) + (z[yu] + ice[yu]) - (z[yd] + ice[yd])) * 2.1; sv = sv / Math.sqrt(1 + sv * sv);
    if (ice[i] > 0) g = ((x + y) % 7 === 0) ? 150 : 250;
    else if (sp[i] === 5) g = 196;
    else if (zz < 0) g = sp[i] === 1 ? (((x % 4) === 0 && (y % 4) === 0) ? 110 : 226) : zz < -0.15 ? 122 : 196;
    else { g = 250 - Math.min(95, zz * 30) + sv * 85; if (dl[i] > 60 && sp[i] !== 2 && sp[i] !== 3 && zz < 1.2 && (x % 4) === ((y % 8) < 4 ? 0 : 2) && (y % 4) === 0) g = 70; if (sp[i] === 2 || sp[i] === 3) g = 60; }
    var p = i * 4; px[p] = px[p + 1] = px[p + 2] = g < 0 ? 0 : g > 255 ? 255 : g; px[p + 3] = 255; }
  sc.putImageData(im, 0, 0);
  var c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(small, 0, 0, cv.width, cv.height);
  function P(lon, lat){ return [gxOf(lon) * 1.5, gyOf(lat) * 1.5]; }
  c.lineJoin = 'round'; c.beginPath(); pathRings(c, nyPolys(), P); c.strokeStyle = '#fff'; c.lineWidth = 5.5; c.stroke(); c.strokeStyle = '#000'; c.lineWidth = 2.4; c.stroke();
  return cv;
}
BNY.grayMap = grayMap;
BNY.pdf = async function(o){
  var CP = CCPrint, d = CP.doc('l'), W = 792, H = 612, first = true, cur = cl(S.age, 0, 1000);
  var src = 'Events: ESSRT 2026 Rev. Edition, pp. 6–7 · paleogeography after Isachsen et al. (2000), Geology of New York (NYS Museum); ancient relief inferred · plate positions: Merdith et al. (2021) · contextclimate.io';
  function yield_(){ return new Promise(function(r){ setTimeout(r, 0); }); }
  function when(a){ return a <= 0.0005 ? 'Today' : a < 1 ? fmt(Math.round(a * 1000) * 1000) + ' years ago' : fmt(Math.round(a)) + ' million years ago'; }
  function perName(a){ var pe = periodAt(a), er = eraAt(a); return a > 539 ? (er ? er.n.replace(' Era', '') : 'Precambrian') : pe ? pe.n : ''; }
  function tones(x, y){ var items = [['#7a7a7a', 'Deep ocean'], ['#c4c4c4', 'Shallow sea'], ['#ffffff', 'Land'], ['#b9b9b9', 'Mountains (shaded)']]; var yy = y;
    items.forEach(function(it){ d.setFillColor(it[0]); d.setDrawColor('#111111'); d.setLineWidth(0.5); d.rect(x, yy - 7, 16, 9, 'FD'); CP.text(d, it[1], x + 22, yy, { s:8.2 }); yy += 13; });
    d.setFillColor('#ffffff'); d.rect(x, yy - 7, 16, 9, 'FD'); d.setFillColor('#333333'); [[3, -5], [9, -5], [6, -2], [12, -2], [3, 0.5], [9, 0.5]].forEach(function(q){ d.circle(x + q[0], yy + q[1] - 0.5, 0.55, 'F'); }); CP.text(d, 'Delta plain', x + 22, yy, { s:8.2 }); yy += 13;
    d.setFillColor('#ffffff'); d.rect(x, yy - 7, 16, 9, 'FD'); CP.pen(d, { w:0.4, c:'#777777' }); for (var q = 2; q < 22; q += 3.5){ d.moveTo(x + Math.max(0, q - 9), yy - 7 + Math.min(9, q)); d.lineTo(x + Math.min(16, q), yy - 7 + Math.max(0, q - 16)); } d.stroke(); CP.text(d, 'Ice sheet', x + 22, yy, { s:8.2 }); yy += 13;
    CP.pen(d, { w:1.3, c:'#000000' }); d.moveTo(x, yy - 3); d.lineTo(x + 16, yy - 3); d.stroke(); CP.text(d, 'New York today', x + 22, yy, { s:8.2 }); return yy + 13; }
  if (o.pages.indexOf('story') >= 0){
    first = false; CP.page(d, W, H, { title:'Building New York — ' + SNAPS.length + ' maps', sub:'Geologic History of New York State · ESSRT pp. 6–7 · New York is held still; today’s state outline is drawn on every map', src:src, teacher:o.teacher });
    var cols = 5, gap = 10, cw = (W - 72 - gap * (cols - 1)) / cols, mh = cw / ASP, ch = mh + 50, y0 = 86;
    for (var j = 0; j < SNAPS.length; j++){ var s = SNAPS[j], cx = 36 + (j % cols) * (cw + gap), cy = y0 + Math.floor(j / cols) * (ch + 4);
      d.addImage(grayMap(s.a).toDataURL('image/png'), 'PNG', cx, cy, cw, mh, 's' + j, 'FAST'); CP.pen(d, { w:0.7, c:CP.K }); d.rect(cx, cy, cw, mh, 'S');
      CP.text(d, when(s.a), cx, cy + mh + 11, { s:8.6, b:true }); CP.text(d, perName(s.a), cx, cy + mh + 21, { s:7.6, c:CP.S });
      if (o.teacher) CP.text(d, s.n, cx, cy + mh + 33, { s:8.4 }); else { CP.text(d, 'Event:', cx, cy + mh + 33, { s:7.6, c:CP.S }); CP.pen(d, { w:0.4, c:CP.M }); d.moveTo(cx + 26, cy + mh + 34); d.lineTo(cx + cw, cy + mh + 34); d.stroke(); d.moveTo(cx, cy + mh + 45); d.lineTo(cx + cw, cy + mh + 45); d.stroke(); }
      await yield_(); }
    var lx = 36 + (SNAPS.length % cols) * (cw + gap), ly = y0 + Math.floor(SNAPS.length / cols) * (ch + 4); tones(lx + 6, ly + 12);
  }
  if (o.pages.indexOf('map') >= 0){
    if (!first) d.addPage('letter', 'l'); first = false;
    CP.page(d, W, H, { title:'Building New York — ' + when(cur), sub:'Geologic History of New York State · ESSRT pp. 6–7 · ' + perName(cur), src:src, teacher:o.teacher });
    var fw = 500, fh = fw / ASP; d.addImage(grayMap(cur).toDataURL('image/png'), 'PNG', 36, 92, fw, fh, 'now', 'FAST'); CP.pen(d, { w:0.8, c:CP.K }); d.rect(36, 92, fw, fh, 'S');
    var sb = 100 / WKM * fw; CP.pen(d, { w:1.2, c:CP.K }); d.moveTo(44, 92 + fh + 14); d.lineTo(44 + sb, 92 + fh + 14); d.stroke(); CP.text(d, '100 km', 44 + sb + 6, 92 + fh + 17, { f:'CourierPrime', b:true, s:8 });
    var x2 = 36 + fw + 26, w2 = W - 36 - x2, y2 = 104, ny = (typeof PL !== 'undefined' && PL.ready) ? nyPos(cur) : null, la = ny ? Math.round(ny[1]) : null;
    y2 = CP.kv(d, x2, y2, w2, cur < 1 ? 'Years ago' : 'Million years ago', cur < 1 ? fmt(Math.round(cur * 1000) * 1000) : fmt(Math.round(cur)));
    y2 = CP.kv(d, x2, y2, w2, 'New York’s latitude', o.teacher && la != null ? Math.abs(la) + '°' + (la === 0 ? '' : la > 0 ? ' N' : ' S') : '');
    y2 = CP.kv(d, x2, y2, w2, 'NY rock record', o.teacher && cur <= 539 ? rockAt(cur) : '');
    y2 += 8; CP.text(d, 'Events in New York', x2, y2, { s:8.6, b:true }); y2 += 13;
    if (o.teacher){ var ev = nyEventsAt(cur); d.setFont('PublicSans', 'normal'); d.setFontSize(8.4); (ev.length ? ev.map(function(e){ return e.t; }) : ['None printed']).forEach(function(t){ d.splitTextToSize('• ' + t, w2).forEach(function(l){ CP.text(d, l, x2, y2, { s:8.4 }); y2 += 11; }); y2 += 2; }); }
    else { CP.pen(d, { w:0.4, c:CP.M }); for (var r = 0; r < 4; r++){ d.moveTo(x2, y2 + 6); d.lineTo(x2 + w2, y2 + 6); d.stroke(); y2 += 17; } }
    tones(x2, y2 + 22);
  }
  return d;
};
BNY.mountPrint = function(){
  if (!window.CCPrint || BNY.print) return;
  BNY.print = CCPrint.mount({ before:document.querySelector('#top .xwrap'), status:document.getElementById('xstat'), teacher:true,
    pages:[{ id:'story', label:'Storyboard: ' + SNAPS.length + ' maps', checked:true }, { id:'map', label:'Map, as shown', checked:false }],
    filename:function(){ return 'building-new-york'; }, build:BNY.pdf, onStart:function(){ stopPlay(); } });
  var w = BNY.print.button.parentNode; w.classList.add('ny-only');
};
})();

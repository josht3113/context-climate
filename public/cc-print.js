/* ContextClimate — shared black & white PDF printing (cc-print.js)
 *
 * Load after the tool's own d3 scripts:  <script src="cc-print.js"></script>
 * Styles live in core-sample-tools.css ("Print PDF" section).
 *
 * CCPrint.mount({...})     adds the "⎙ Print PDF" header button + options panel (PDF or PNG download)
 * CCPrint.toPNG(doc)       a finished document as PNG images, one per page (white margins trimmed)
 * CCPrint.ready()          loads jsPDF and the embedded fonts (mount calls it for you)
 * CCPrint.doc(orient)      new letter-size jsPDF document in points, fonts registered
 * Drawing helpers: page, text, textW, knock, pen, geoCtx, ringsPath, rectPath, clipRect, clipOutside,
 *   hatch, shape, legend, table, grid, kv, geoBase, fit, axes, line, dome.  Colors: CCPrint.K / S / M / L.
 * jsPDF is served from vendor/ (self-hosted so school filters that block CDNs don't break printing);
 * the jsDelivr copy is only a fallback. PNG downloads are drawn from the finished PDF by pdf.js, also self-hosted
 * in vendor/ and loaded only when a PNG is asked for.
 */
(function(){
'use strict';
/* files are found next to this script, so pages in subfolders can use it too */
const BASE=new URL('.',document.currentScript?document.currentScript.src:document.baseURI).href;
const PDFJS='vendor/pdf.min.mjs', PDFJS_WORKER='vendor/pdf.worker.min.mjs', PNG_DPI=300;
const LIB='vendor/jspdf.umd.min.js', LIB_CDN='https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
const FONTS=[['PublicSans-Regular.ttf','PublicSans','normal'],['PublicSans-Bold.ttf','PublicSans','bold'],['ZillaSlab-Bold.ttf','ZillaSlab','bold'],
  ['CourierPrime-Regular.ttf','CourierPrime','normal'],['CourierPrime-Bold.ttf','CourierPrime','bold']];
const K='#111111', S='#555555', M='#5e5e5e', L='#7a7a7a', GRAT='#b0b0b0';      // ink, secondary text, main grid lines, fine grid lines (dark enough to survive a photocopier), map latitude/longitude lines
let libP=null, fontData=null;

function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('load '+src)); document.head.appendChild(s); }); }
function ab2b64(buf){ const u=new Uint8Array(buf); let s=''; for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000)); return btoa(s); }
async function ready(fontDir){ fontDir=fontDir||BASE+'fonts/pdf/';
  if(!window.jspdf){ if(!libP) libP=loadScript(BASE+LIB).catch(()=>loadScript(LIB_CDN)); await libP; }
  if(!fontData){ const d={}; await Promise.all(FONTS.map(async f=>{ const r=await fetch(fontDir+f[0]); if(!r.ok) throw new Error('font '+f[0]); d[f[0]]=ab2b64(await r.arrayBuffer()); })); fontData=d; } }
function doc(orient){ const d=new window.jspdf.jsPDF({unit:'pt',format:'letter',orientation:orient||'l',compress:true});
  for(const f of FONTS){ d.addFileToVFS(f[0],fontData[f[0]]); d.addFont(f[0],f[1],f[2]); } d.setLineJoin('round'); return d; }

/* ── text ── */
function text(d,s,x,y,o){ o=o||{}; d.setFont(o.f||'PublicSans',o.b?'bold':'normal'); d.setFontSize(o.s||9); d.setTextColor(o.c||K); d.text(String(s),x,y,{align:o.a||'left',baseline:'alphabetic'}); }
function textW(d,s,o){ o=o||{}; d.setFont(o.f||'PublicSans',o.b?'bold':'normal'); d.setFontSize(o.s||9); return d.getTextWidth(String(s)); }
function knock(d,s,x,y,o){ o=o||{}; const w=textW(d,s,o), h=o.s||9, x0=o.a==='center'?x-w/2:o.a==='right'?x-w:x; d.setFillColor('#ffffff'); d.rect(x0-1.6,y-h*0.78,w+3.2,h*1.02,'F'); text(d,s,x,y,o); }

/* ── pens and paths ── */
/* thinnest printed line: 0.4 pt, main grid lines 0.6 pt */
function pen(d,o){ if(o.w!=null) d.setLineWidth(Math.max(o.w,o.c===M?0.6:0.4)); if(o.c) d.setDrawColor(o.c); d.setLineDashPattern(o.dash||[],0); if(o.cap) d.setLineCap(o.cap); }
function geoCtx(d){ return {moveTo:(x,y)=>d.moveTo(x,y), lineTo:(x,y)=>d.lineTo(x,y), closePath:()=>d.close(), arc:()=>{}, beginPath:()=>{}}; }
function ringsPath(d,p,polys){ for(const poly of polys) for(const ring of poly){ ring.forEach((ll,i)=>{ const q=p(ll); if(i) d.lineTo(q[0],q[1]); else d.moveTo(q[0],q[1]); }); d.close(); } }
function rectPath(d,F){ d.moveTo(F.x,F.y); d.lineTo(F.x+F.w,F.y); d.lineTo(F.x+F.w,F.y+F.h); d.lineTo(F.x,F.y+F.h); d.close(); }
function clipRect(d,F){ d.saveGraphicsState(); rectPath(d,F); d.clip(); d.discardPath(); }
/* clip to the frame minus a geometry (e.g. ocean = frame minus land); restore with d.restoreGraphicsState() */
function clipOutside(d,F,p,geo){ d.saveGraphicsState(); rectPath(d,F); d3.geoPath(p,geoCtx(d))(geo); d.clipEvenOdd(); d.discardPath(); }

/* ── hatching: level 0 sparse, 1 dense, 2 crosshatch (call inside a clip; levels accumulate) ── */
function hatchLines(d,F,dir,space,off){ const ext=F.w+F.h; d.setLineDashPattern([],0);
  for(let c=-ext+(off||0);c<ext;c+=space){ if(dir>0){ d.moveTo(F.x+c,F.y+F.h); d.lineTo(F.x+c+F.h,F.y); } else { d.moveTo(F.x+c,F.y); d.lineTo(F.x+c+F.h,F.y+F.h); } } d.stroke(); }
function hatch(d,F,level){ pen(d,{w:0.35,c:'#606060'}); if(level===0) hatchLines(d,F,1,7,0); else if(level===1) hatchLines(d,F,1,7,3.5); else hatchLines(d,F,-1,3.5,0); }

/* ── point shapes: 0 circle, 1 square, 2 triangle, 3 ring ── */
function shape(d,kind,x,y,r,filled){ d.setDrawColor(K); d.setLineWidth(0.6); d.setFillColor(filled===false?'#ffffff':K);
  if(kind===0) d.circle(x,y,r,'FD'); else if(kind===1) d.rect(x-r*0.9,y-r*0.9,r*1.8,r*1.8,'FD');
  else if(kind===2){ d.moveTo(x,y-r*1.15); d.lineTo(x+r*1.05,y+r*0.75); d.lineTo(x-r*1.05,y+r*0.75); d.close(); d.fillStroke(); }
  else { d.setFillColor('#ffffff'); d.circle(x,y,r,'FD'); } }

/* ── legend: one flowing row; items {label:true,t} {line:w,dash,num,sw,t} {hatch:level,sw,t} {arrow:true,t} {circle:'17',t} {shape:k,t} {fill:'#ddd',t} {dashCircle:true,t} ── */
function legend(d,x,y,maxW,items){ let cx=x, cy=y; const gap=14;
  for(const it of items){ const tw=textW(d,it.t,{s:8}), sw=it.label?0:(it.sw||22), w=sw+(sw?5:0)+tw;
    if(cx+w>x+maxW&&cx>x){ cx=x; cy+=13; }
    if(it.line){ d.moveTo(cx,cy-2.8); d.lineTo(cx+sw,cy-2.8); pen(d,{w:it.line,c:K,dash:it.dash||[]}); d.stroke(); d.setLineDashPattern([],0); if(it.num) knock(d,it.num,cx+sw/2,cy-0.4,{f:'CourierPrime',b:true,s:7,a:'center'}); }
    else if(it.hatch!=null){ const B={x:cx,y:cy-8,w:sw,h:9}; d.saveGraphicsState(); rectPath(d,B); d.clip(); d.discardPath(); for(let k=0;k<=it.hatch;k++) hatch(d,B,k); d.restoreGraphicsState(); pen(d,{w:0.5,c:K}); d.rect(B.x,B.y,B.w,B.h,'S'); }
    else if(it.arrow){ d.moveTo(cx,cy-2.8); d.lineTo(cx+sw-6,cy-2.8); pen(d,{w:1.15,c:K}); d.stroke(); d.setFillColor(K); d.moveTo(cx+sw,cy-2.8); d.lineTo(cx+sw-7,cy-6.6); d.lineTo(cx+sw-5,cy-2.8); d.lineTo(cx+sw-7,cy+1); d.close(); d.fill(); }
    else if(it.circle){ d.setFillColor('#ffffff'); d.setDrawColor(K); d.setLineWidth(0.6); d.circle(cx+sw/2,cy-3,5.6,'FD'); text(d,it.circle,cx+sw/2,cy-0.6,{f:'CourierPrime',b:true,s:7,a:'center'}); }
    else if(it.shape!=null) shape(d,it.shape,cx+sw/2,cy-3,2.8,it.shape<3);
    else if(it.dashCircle){ d.setDrawColor(K); d.setLineWidth(0.9); d.setLineDashPattern([3,2],0); d.circle(cx+sw/2,cy-3,6,'S'); d.setLineDashPattern([],0); }
    else if(it.fill){ d.setFillColor(it.fill); d.rect(cx,cy-8,sw,9,'F'); }
    text(d,it.t,cx+sw+(sw?5:0),cy,{s:8,b:!!it.label,c:it.label?K:'#222222'}); cx+=w+gap; }
  return cy; }

/* ── table: head [..] or null; rows [[..]] or [{cells,sel,shape}]; al 'lrr'; o {cw:[relative widths], rh, fs} ── */
function table(d,x,y,w,head,rows,al,o){ o=o||{}; const rh=o.rh||11, fs=o.fs||7.8, cw=o.cw||head.map(()=>1); let yy=y;
  const colX=[]; let acc=0; cw.forEach(c=>{ colX.push(acc); acc+=c; }); const sc=w/acc;
  const cell=(t,i,yb,b,f)=>{ const xl=x+colX[i]*sc, wc=cw[i]*sc, r=al[i]==='r'; let s=String(t); while(s.length>2&&textW(d,s,{s:fs,b,f})>wc-3) s=s.slice(0,-2)+'…';
    text(d,s,r?xl+wc-1:xl+1,yb,{s:fs,b,f,a:r?'right':'left'}); };
  if(head){ head.forEach((h,i)=>cell(h,i,yy+fs,true)); yy+=rh+1; pen(d,{w:0.6,c:K}); d.moveTo(x,yy-2.5); d.lineTo(x+w,yy-2.5); d.stroke(); }
  rows.forEach(r=>{ if(r.sel){ d.setFillColor('#e4e4e4'); d.rect(x,yy-2,w,rh,'F'); } (r.cells||r).forEach((t,i)=>cell(t,i,yy+fs,false,i>0?'CourierPrime':'PublicSans'));
    if(r.shape!=null) shape(d,r.shape,x-5,yy+fs-2.6,2.2,r.shape<3); yy+=rh; pen(d,{w:0.25,c:L}); d.moveTo(x,yy-2); d.lineTo(x+w,yy-2); d.stroke(); });
  return yy; }
function kv(d,x,y,w,k,v){ text(d,k,x,y,{s:8.6,b:true}); text(d,v,x+w,y,{f:'CourierPrime',b:true,s:10,a:'right'}); pen(d,{w:0.3,c:L}); d.moveTo(x,y+4.5); d.lineTo(x+w,y+4.5); d.stroke(); return y+15; }

/* ── page frame: title, subtitle, site, rule, footer source; "Teacher copy" tag ── */
function page(d,W,H,o){ text(d,o.title,36,50,{f:'ZillaSlab',b:true,s:18}); text(d,o.sub||'',36,65,{s:9.5,c:S});
  text(d,'contextclimate.io',W-36,50,{f:'CourierPrime',b:true,s:8,c:S,a:'right'});
  if(o.teacher){ const t='TEACHER COPY', w=textW(d,t,{s:8,b:true}); pen(d,{w:0.8,c:K}); d.rect(W-36-w-10,56,w+10,13,'S'); text(d,t,W-36-5,65.5,{s:8,b:true,a:'right'}); }
  pen(d,{w:0.6,c:K}); d.moveTo(36,74); d.lineTo(W-36,74); d.stroke();
  if(o.src){ d.setFont('PublicSans','normal'); d.setFontSize(7.2); const ls=d.splitTextToSize(o.src,W-72); ls.forEach((l,i)=>text(d,l,36,H-30+i*9-(ls.length-1)*9,{s:7.2,c:S})); } }

/* ── map frame helpers ── */
/* largest box with aspect a inside (x,y,w,h), top-left aligned */
function fit(a,x,y,w,h){ let fw=w, fh=w/a; if(fh>h){ fh=h; fw=h*a; } return {x,y,w:fw,h:fh}; }
/* grid, borders, coast, frame and edge labels. base {land,lakes,admin0,admin1}; praw = projection without clipExtent */
function geoBase(d,F,p,praw,base,o){ o=o||{}; const step=o.step||10, lab=o.labStep||step, path=d3.geoPath(p,geoCtx(d)), LO=o.lon||[-180,180], LA=o.lat||[-80,85];
  clipRect(d,F);
  pen(d,{w:0.4,c:GRAT}); for(let lo=Math.ceil(LO[0]/step)*step;lo<=LO[1];lo+=step) path({type:'LineString',coordinates:d3.range(LA[0],LA[1]+1,2).map(la=>[lo,la])});
  for(let la=Math.ceil(LA[0]/step)*step;la<=LA[1];la+=step) path({type:'LineString',coordinates:d3.range(LO[0],LO[1]+1,2).map(lo=>[lo,la])}); d.stroke();
  if(base.admin1){ pen(d,{w:0.4,c:'#7c7c7c'}); path(base.admin1); d.stroke(); }
  if(base.admin0){ pen(d,{w:0.45,c:'#5a5a5a'}); path(base.admin0); d.stroke(); }
  if(base.lakes){ pen(d,{w:0.4,c:K}); path(base.lakes); d.stroke(); }
  pen(d,{w:0.65,c:K}); path(base.land); d.stroke();
  d.restoreGraphicsState();
  const ns=la=>la>=0?la+'°N':(-la)+'°S', ew=lo=>lo<=0?(-lo)+'°W':lo+'°E', mid=praw.invert([F.x+F.w/2,F.y+F.h/2]);
  for(let la=Math.ceil(LA[0]/lab)*lab;la<=LA[1];la+=lab){ const q=praw([mid[0],la]); if(q[1]<F.y+4||q[1]>F.y+F.h-4) continue; text(d,ns(la),F.x-3,q[1]+2.6,{f:'CourierPrime',b:true,s:7.5,c:S,a:'right'}); }
  for(let lo=Math.ceil(LO[0]/lab)*lab;lo<=LO[1];lo+=lab){ const q=praw([lo,mid[1]]); if(q[0]<F.x+8||q[0]>F.x+F.w-8) continue; text(d,ew(lo),q[0],F.y+F.h+9,{f:'CourierPrime',b:true,s:7.5,c:S,a:'center'}); }
  pen(d,{w:0.8,c:K}); d.rect(F.x,F.y,F.w,F.h,'S'); }

/* ── graph axes ──
 * axes(d, F, {x:{min,max,step,minor,fmt,title,ticks}, y:{...}, y2:{fmt,title}, grid:true})
 *   ticks: optional [{v,t}] replacing the stepped labels. y2 labels the right edge at the y major ticks with y2.fmt(v).
 *   Returns {X(v), Y(v)} mapping data to page points. Light minor grid, darker major grid, black frame. */
function axes(d,F,o){ const ax=o.x, ay=o.y, X=v=>F.x+(v-ax.min)/(ax.max-ax.min)*F.w, Y=v=>F.y+F.h-(v-ay.min)/(ay.max-ay.min)*F.h;
  const seq=(a,lo,hi,st)=>{ const out=[]; if(!(st>0)) return out; for(let v=Math.ceil(lo/st-1e-9)*st;v<=hi+1e-9;v+=st) out.push(+v.toFixed(6)); return out; };
  if(o.grid!==false){
    if(ax.minor){ pen(d,{w:0.55,c:L}); seq(0,ax.min,ax.max,ax.minor).forEach(v=>{ d.moveTo(X(v),F.y); d.lineTo(X(v),F.y+F.h); }); d.stroke(); }
    if(ay.minor){ pen(d,{w:0.55,c:L}); seq(0,ay.min,ay.max,ay.minor).forEach(v=>{ d.moveTo(F.x,Y(v)); d.lineTo(F.x+F.w,Y(v)); }); d.stroke(); }
    pen(d,{w:0.9,c:M}); seq(0,ax.min,ax.max,ax.step).forEach(v=>{ d.moveTo(X(v),F.y); d.lineTo(X(v),F.y+F.h); });
    seq(0,ay.min,ay.max,ay.step).forEach(v=>{ d.moveTo(F.x,Y(v)); d.lineTo(F.x+F.w,Y(v)); }); d.stroke(); }
  pen(d,{w:1.4,c:K}); d.rect(F.x,F.y,F.w,F.h,'S');
  const fx=ax.fmt||(v=>String(v)), fy=ay.fmt||(v=>String(v)), tf={f:'CourierPrime',b:true,s:8,c:K};
  (ax.ticks||seq(0,ax.min,ax.max,ax.step).map(v=>({v,t:fx(v)}))).forEach(t=>text(d,t.t,X(t.v),F.y+F.h+11,Object.assign({a:'center'},tf)));
  (ay.ticks||seq(0,ay.min,ay.max,ay.step).map(v=>({v,t:fy(v)}))).forEach(t=>text(d,t.t,F.x-4,Y(t.v)+2.8,Object.assign({a:'right'},tf)));
  if(o.y2) seq(0,ay.min,ay.max,ay.step).forEach(v=>{ const t=o.y2.fmt(v); if(t!=null&&t!=='') text(d,t,F.x+F.w+4,Y(v)+2.8,tf); });
  if(ax.title) text(d,ax.title,F.x+F.w/2,F.y+F.h+25,{s:9,b:true,a:'center'});
  /* rotated titles, centered by hand (jsPDF ignores align on rotated text) */
  const vt=(s,x,up)=>{ d.setFont('PublicSans','bold'); d.setFontSize(9); d.setTextColor(K); const w=d.getTextWidth(String(s));
    d.text(String(s),x,F.y+F.h/2+(up?w/2:-w/2),{angle:up?90:-90}); };
  if(ay.title) vt(ay.title,F.x-(o.yTitleGap||30),true);
  if(o.y2&&o.y2.title) vt(o.y2.title,F.x+F.w+(o.y2Gap||34),false);
  return {X,Y}; }
/* polyline through page points with a pen {w,c,dash} */
function line(d,pts,o){ if(pts.length<2) return; pen(d,Object.assign({w:1,c:K},o||{})); pts.forEach((q,i)=>i?d.lineTo(q[0],q[1]):d.moveTo(q[0],q[1])); d.stroke(); d.setLineDashPattern([],0); }

/* ── ruled table to write in: wrapped, centered headers; first o.names columns are names (left), the rest values (right) ──
 * grid(d, x, y, cw:[col widths], rh, head, rows, {hh, hs, ns, vs, names}) → y of its bottom */
function grid(d,x,y,cw,rh,head,rows,o){ o=o||{}; const hh=o.hh||30, w=cw.reduce((a,v)=>a+v,0), cx=[x]; cw.forEach(v=>cx.push(cx[cx.length-1]+v));
  head.forEach((h,i)=>{ d.setFont('PublicSans','bold'); d.setFontSize(o.hs||7.6); const ls=d.splitTextToSize(String(h),cw[i]-6);
    ls.forEach((l,k)=>text(d,l,(cx[i]+cx[i+1])/2,y+hh-5-(ls.length-1-k)*9,{s:o.hs||7.6,b:true,a:'center'})); });
  pen(d,{w:0.7,c:M}); for(let i=1;i<rows.length;i++){ d.moveTo(x,y+hh+i*rh); d.lineTo(x+w,y+hh+i*rh); }
  cx.slice(1,-1).forEach(v=>{ d.moveTo(v,y+hh); d.lineTo(v,y+hh+rows.length*rh); }); d.stroke();
  pen(d,{w:1.2,c:K}); d.rect(x,y+hh,w,rows.length*rh,'S');
  rows.forEach((r,i)=>r.forEach((t,k)=>{ if(t===''||t==null) return; const yy=y+hh+i*rh+rh/2+3;
    if(k<(o.names!=null?o.names:1)) text(d,t,cx[k]+5,yy,{s:o.ns||8.6,b:true}); else text(d,t,cx[k+1]-7,yy,{f:'CourierPrime',b:true,s:o.vs||9.5,a:'right'}); }));
  return y+hh+rows.length*rh; }

/* ── sky dome: the observer's sky as a hemisphere seen from outside (x east, y north, z up) ──
 * dome(d, F, {az, el, ticks}) draws the outline, horizon (far half dashed), meridian, compass points, zenith and observer,
 *   with 10° ticks along the horizon and the meridian unless ticks:false.
 * az = direction the camera looks, el = how far it looks down (degrees).
 * Returns {K, cx, cy, vec(alt,az), P(v)→[x,y], far(v)}: P maps a unit vector to page points, far = on the side away from the camera. */
function dome(d,F,o){ o=o||{}; const R=Math.PI/180, e=Math.max(6,Math.min(60,o.el==null?16:o.el))*R, a=(o.az==null?307:o.az)*R;
  const FV=[Math.cos(e)*Math.sin(a),Math.cos(e)*Math.cos(a),-Math.sin(e)], RV=[Math.cos(a),-Math.sin(a),0],
    UV=[RV[1]*FV[2]-RV[2]*FV[1],RV[2]*FV[0]-RV[0]*FV[2],RV[0]*FV[1]-RV[1]*FV[0]], dt=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
  const Rk=Math.min((F.w/2-30)/1.12,(F.h-44)/(1+Math.sin(e)*1.14)), cx=F.x+F.w/2, cy=F.y+F.h-22-Rk*Math.sin(e)*1.14;
  const vec=(alt,az)=>{ const h=alt*R, A=az*R; return [Math.cos(h)*Math.sin(A),Math.cos(h)*Math.cos(A),Math.sin(h)]; };
  const P=v=>[cx+Rk*dt(v,RV),cy-Rk*dt(v,UV)], far=v=>dt(v,FV)>0, sc=(v,k)=>[v[0]*k,v[1]*k,v[2]*k];
  const arc=[]; for(let t=180;t>=0;t-=2) arc.push([cx+Rk*Math.cos(t*R),cy-Rk*Math.sin(t*R)]);
  const front=[], back=[]; for(let t=0;t<=180;t+=2){ front.push([cx+Rk*Math.cos(t*R),cy+Rk*Math.sin(e)*Math.sin(t*R)]); back.push([cx+Rk*Math.cos(t*R),cy-Rk*Math.sin(e)*Math.sin(t*R)]); }
  line(d,back,{w:0.8,dash:[4,3]}); line(d,arc,{w:1.4}); line(d,front,{w:1.4});
  const mer=[]; for(let t=0;t<=180;t+=3) mer.push(P([0,Math.cos(t*R),Math.sin(t*R)])); line(d,mer,{w:0.5,c:S});
  if(o.ticks!==false){ pen(d,{w:0.5,c:K});
    for(let z=0;z<360;z+=10){ const p=P(vec(0,z)), q=P(sc(vec(0,z),z%90===0?1.07:1.04)); d.moveTo(p[0],p[1]); d.lineTo(q[0],q[1]); }
    for(const z of [0,180]) for(let h=10;h<90;h+=10){ const v=vec(h,z), k=h%30===0?0.03:0.018, p=P([v[0]-k,v[1],v[2]]), q=P([v[0]+k,v[1],v[2]]); d.moveTo(p[0],p[1]); d.lineTo(q[0],q[1]); }
    d.stroke(); }
  for(let z=0;z<360;z+=45){ const big=z%90===0, p=P(sc(vec(0,z),big?1.13:1.1)); knock(d,['N','NE','E','SE','S','SW','W','NW'][z/45],p[0],p[1]+(big?4:3),{f:'CourierPrime',b:true,s:big?12:8.5,c:big?K:S,a:'center'}); }
  const zp=P([0,0,1]); pen(d,{w:0.9,c:K}); d.moveTo(zp[0]-4,zp[1]); d.lineTo(zp[0]+4,zp[1]); d.moveTo(zp[0],zp[1]-4); d.lineTo(zp[0],zp[1]+4); d.stroke();
  text(d,'Zenith',zp[0],cy-Rk-6,{s:8.5,b:true,a:'center'});
  d.setFillColor(K); d.circle(cx,cy,2.2,'F'); knock(d,'Observer',cx,cy+12,{s:8,b:true,a:'center'});
  return {K:Rk,cx,cy,vec,P,far}; }

/* ── PNG: each page of the finished PDF as a 300 dpi image, white margins trimmed ── */
let pdfjsP=null;
function loadPdfjs(){ if(!pdfjsP) pdfjsP=import(new URL(PDFJS,BASE).href).then(m=>{ m.GlobalWorkerOptions.workerSrc=new URL(PDFJS_WORKER,BASE).href; return m; }).catch(e=>{ pdfjsP=null; throw e; }); return pdfjsP; }
async function toPNG(d,dpi){ const lib=await loadPdfjs(), task=lib.getDocument({data:new Uint8Array(d.output('arraybuffer')),isEvalSupported:false}), pdf=await task.promise, out=[];
  try{ for(let n=1;n<=pdf.numPages;n++){ const pg=await pdf.getPage(n), vp=pg.getViewport({scale:(dpi||PNG_DPI)/72}), c=document.createElement('canvas'); c.width=Math.ceil(vp.width); c.height=Math.ceil(vp.height);
      const g=c.getContext('2d',{willReadFrequently:true}); await pg.render({canvasContext:g,viewport:vp,background:'#ffffff'}).promise;
      const W=c.width, H=c.height, px=new Uint32Array(g.getImageData(0,0,W,H).data.buffer); let x0=W,x1=-1,y0=H,y1=-1;
      for(let y=0;y<H;y++) for(let x=0,i=y*W;x<W;x++,i++) if(px[i]!==0xffffffff){ if(x<x0) x0=x; if(x>x1) x1=x; if(y<y0) y0=y; y1=y; }
      if(x1<0){ x0=y0=0; x1=W-1; y1=H-1; }
      const m=Math.round((dpi||PNG_DPI)*0.08), t=document.createElement('canvas'); t.width=x1-x0+1+2*m; t.height=y1-y0+1+2*m;
      const tg=t.getContext('2d'); tg.fillStyle='#ffffff'; tg.fillRect(0,0,t.width,t.height); tg.drawImage(c,x0,y0,x1-x0+1,y1-y0+1,m,m,x1-x0+1,y1-y0+1);
      out.push(await new Promise((res,rej)=>t.toBlob(b=>b?res(b):rej(new Error('png')),'image/png'))); c.width=t.width=0; } }
  finally{ task.destroy(); }
  return out; }
/* several images as one .zip (stored, no compression: PNGs already are) */
const CRC=(()=>{ const t=new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
async function zip(files){ const enc=new TextEncoder(), parts=[], dir=[], now=new Date(); let off=0;
  const time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1, date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate();
  for(const f of files){ const data=new Uint8Array(await f.blob.arrayBuffer()), name=enc.encode(f.name); let c=0xffffffff; for(let i=0;i<data.length;i++) c=CRC[(c^data[i])&255]^(c>>>8); c=(c^0xffffffff)>>>0;
    const head=new DataView(new ArrayBuffer(26)); [[0,20],[2,0x0800],[4,0],[6,time],[8,date]].forEach(q=>head.setUint16(q[0],q[1],true)); head.setUint32(10,c,true); head.setUint32(14,data.length,true); head.setUint32(18,data.length,true); head.setUint16(22,name.length,true); head.setUint16(24,0,true);
    const h=new Uint8Array(head.buffer); parts.push(new Uint8Array([80,75,3,4]),h,name,data);
    const tail=new DataView(new ArrayBuffer(14)); tail.setUint32(10,off,true); dir.push(new Uint8Array([80,75,1,2,20,0]),h,new Uint8Array(tail.buffer),name); off+=30+name.length+data.length; }
  const size=dir.reduce((a,b)=>a+b.length,0), end=new DataView(new ArrayBuffer(18)); end.setUint16(4,files.length,true); end.setUint16(6,files.length,true); end.setUint32(8,size,true); end.setUint32(12,off,true);
  return new Blob([...parts,...dir,new Uint8Array([80,75,5,6]),new Uint8Array(end.buffer)],{type:'application/zip'}); }

/* ── header button + options panel ──
 * mount({ before: element the button goes in front of, status: element for messages,
 *   label:'Print PDF' (button text), heading:'Black & white' (panel title), png:false to offer the PDF only, compact:true for a long page list,
 *   pages:[{id,label,checked,show:()=>bool,group:'heading the page is listed under'}], presets:[{label,pages:[ids]}], toggles:[{id,label,checked,show:()=>bool}], teacher:true|false,
 *   filename:()=>'name' (no extension), build: async (o)=>jsPDF doc, onStart, onEnd })
 * o = { pages:[ids], teacher:bool, <toggle ids>:bool }.  Teacher copy is hidden with ?lab=1. */
function mount(cfg){ const lab=new URLSearchParams(location.search).get('lab')==='1';
  const wrap=document.createElement('div'); wrap.className='cc-print-wrap';
  const btn=document.createElement('button'); btn.className='cc-print-btn'; btn.type='button'; btn.setAttribute('aria-haspopup','true'); btn.setAttribute('aria-expanded','false'); btn.textContent='\u2399 '+(cfg.label||'Print PDF');
  const pan=document.createElement('div'); pan.className='cc-print-panel'+(cfg.compact?' compact':''); pan.setAttribute('role','dialog'); pan.setAttribute('aria-label',cfg.label||'Print PDF');
  const heading=cfg.heading||'Black & white'; let html='<div class="cc-print-h"><span></span>'+(cfg.png===false?'':'<div class="cc-print-seg cc-print-fmt" role="group" aria-label="File type"><button type="button" data-fmt="pdf" class="on">PDF</button><button type="button" data-fmt="png">PNG</button></div>')+'</div>';
  if(cfg.teacher&&!lab) html+='<div class="cc-print-seg" role="group" aria-label="Copy"><button type="button" data-copy="s" class="on">Student copy</button><button type="button" data-copy="t">Teacher copy</button></div>';
  const pre=cfg.presets||[]; let grp=null;
  if(pre.length) html+='<div class="cc-print-pre" role="group" aria-label="Presets">'+pre.map((s,i)=>`<button type="button" data-pre="${i}">${s.label}</button>`).join('')+'</div>';
  html+=(cfg.pages.some(p=>p.group)?'':'<div class="cc-print-g">Pages</div>')+cfg.pages.map(p=>{ const g=p.group&&p.group!==grp?`<div class="cc-print-g">${p.group}</div>`:''; grp=p.group||grp;
    return g+`<label data-row="${p.id}"><input type="checkbox" data-p="${p.id}"${p.checked?' checked':''}> ${p.label}</label>`; }).join('');
  if(cfg.toggles&&cfg.toggles.length) html+='<hr>'+cfg.toggles.map(t=>`<label data-row="${t.id}"><input type="checkbox" data-t="${t.id}"${t.checked?' checked':''}> ${t.label}</label>`).join('');
  html+='<button type="button" class="cc-print-go">Download PDF</button>';
  pan.innerHTML=html; pan.querySelector('.cc-print-h span').textContent=heading; wrap.appendChild(btn); wrap.appendChild(pan); cfg.before.parentNode.insertBefore(wrap,cfg.before);
  let teacher=false, busy=false, fmt='pdf';
  const go=pan.querySelector('.cc-print-go');
  const sync=()=>{ for(const p of cfg.pages) pan.querySelector(`[data-row="${p.id}"]`).hidden=p.show?!p.show():false;
    for(const t of (cfg.toggles||[])) pan.querySelector(`[data-row="${t.id}"]`).hidden=t.show?!t.show():false;
    pan.querySelectorAll('[data-copy]').forEach(b=>b.classList.toggle('on',(b.dataset.copy==='t')===teacher));
    pan.querySelectorAll('[data-fmt]').forEach(b=>b.classList.toggle('on',b.dataset.fmt===fmt)); go.textContent='Download '+fmt.toUpperCase();
    pan.querySelectorAll('[data-pre]').forEach(b=>{ const set=pre[+b.dataset.pre].pages; b.classList.toggle('on',cfg.pages.every(p=>pan.querySelector(`[data-p="${p.id}"]`).checked===set.includes(p.id))); });
    go.disabled=busy||!cfg.pages.some(p=>(p.show?p.show():true)&&pan.querySelector(`[data-p="${p.id}"]`).checked); };
  const setOpen=v=>{ pan.classList.toggle('open',v); btn.setAttribute('aria-expanded',v); if(v) sync(); };
  btn.addEventListener('click',e=>{ e.stopPropagation(); setOpen(!pan.classList.contains('open')); });
  pan.addEventListener('click',e=>{ e.stopPropagation(); const c=e.target.closest('[data-copy]'); if(c){ teacher=c.dataset.copy==='t'; sync(); }
    const f=e.target.closest('[data-fmt]'); if(f){ fmt=f.dataset.fmt; sync(); }
    const s=e.target.closest('[data-pre]'); if(s){ const set=pre[+s.dataset.pre].pages; for(const p of cfg.pages) pan.querySelector(`[data-p="${p.id}"]`).checked=set.includes(p.id); sync(); } });
  pan.addEventListener('change',sync);
  document.addEventListener('click',e=>{ if(!wrap.contains(e.target)) setOpen(false); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') setOpen(false); });
  go.addEventListener('click',async()=>{ const o={pages:cfg.pages.filter(p=>(p.show?p.show():true)&&pan.querySelector(`[data-p="${p.id}"]`).checked).map(p=>p.id), teacher:teacher&&!lab};
    for(const t of (cfg.toggles||[])) o[t.id]=(t.show?t.show():true)&&pan.querySelector(`[data-t="${t.id}"]`).checked;
    setOpen(false); busy=true; btn.disabled=true; if(cfg.onStart) cfg.onStart(); const st=cfg.status; const kind=fmt.toUpperCase(); if(st) st.textContent='Building '+kind+'…';
    try{ await ready(cfg.fontDir); const d=await cfg.build(o), name=(cfg.filename?cfg.filename(o):'contextclimate')+(o.teacher?'_teacher':'')+'_bw'; let blob, ext='.pdf';
      if(kind==='PNG'){ const im=await toPNG(d); if(im.length===1){ blob=im[0]; ext='.png'; } else { blob=await zip(im.map((b,i)=>({name:name+'_'+(i+1)+'.png',blob:b}))); ext='_png.zip'; } }
      else blob=d.output('blob');
      save(blob,name+ext);
      if(st) st.textContent=kind+' saved · '+(blob.size/1048576).toFixed(blob.size<1048576?2:1)+' MB'; lastBlob=blob; }
    catch(err){ console.error(err); if(st) st.textContent=kind+' export failed'; }
    finally{ busy=false; btn.disabled=false; if(cfg.onEnd) cfg.onEnd(); } });
  return {open:()=>setOpen(true), close:()=>setOpen(false), sync, button:btn, panel:pan}; }
let lastBlob=null;
function save(blob,name){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); }

window.CCPrint={K,S,M,L,GRAT, ready, doc, text, textW, knock, pen, geoCtx, ringsPath, rectPath, clipRect, clipOutside, hatch, shape, legend, table, kv, page, fit, geoBase, axes, line, grid, dome, toPNG, zip, mount, save, get lastBlob(){ return lastBlob; }};
})();

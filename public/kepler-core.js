/*! mp4-muxer 5.2.2 · MIT License · Copyright (c) 2023 Vanilagy · github.com/Vanilagy/mp4-muxer */
"use strict";var Mp4Muxer=(()=>{var e=Object.defineProperty,t=Object.getOwnPropertyDescriptor,i=Object.getOwnPropertyNames,s=Object.prototype.hasOwnProperty,a=(e,t,i)=>{if(!t.has(e))throw TypeError("Cannot "+i)},r=(e,t,i)=>(a(e,t,"read from private field"),i?i.call(e):t.get(e)),n=(e,t,i)=>{if(t.has(e))throw TypeError("Cannot add the same private member more than once");t instanceof WeakSet?t.add(e):t.set(e,i)},o=(e,t,i,s)=>(a(e,t,"write to private field"),s?s.call(e,i):t.set(e,i),i),h=(e,t,i)=>(a(e,t,"access private method"),i),l={};((t,i)=>{for(var s in i)e(t,s,{get:i[s],enumerable:!0})})(l,{ArrayBufferTarget:()=>Me,FileSystemWritableFileStreamTarget:()=>Oe,Muxer:()=>Rt,StreamTarget:()=>We});var d,f,u,m,p,c,w,g,b=new Uint8Array(8),y=new DataView(b.buffer),k=e=>[(e%256+256)%256],T=e=>(y.setUint16(0,e,!1),[b[0],b[1]]),C=e=>(y.setUint32(0,e,!1),[b[1],b[2],b[3]]),v=e=>(y.setUint32(0,e,!1),[b[0],b[1],b[2],b[3]]),S=e=>(y.setUint32(0,Math.floor(e/2**32),!1),y.setUint32(4,e,!1),[b[0],b[1],b[2],b[3],b[4],b[5],b[6],b[7]]),x=e=>(y.setInt16(0,256*e,!1),[b[0],b[1]]),z=e=>(y.setInt32(0,65536*e,!1),[b[0],b[1],b[2],b[3]]),E=e=>(y.setInt32(0,2**30*e,!1),[b[0],b[1],b[2],b[3]]),A=(e,t=!1)=>{let i=Array(e.length).fill(null).map((t,i)=>e.charCodeAt(i));return t&&i.push(0),i},M=e=>e&&e[e.length-1],W=e=>{let t;for(let i of e)(!t||i.presentationTimestamp>t.presentationTimestamp)&&(t=i);return t},O=(e,t,i=!0)=>{let s=e*t;return i?Math.round(s):s},B=e=>{let t=e*(Math.PI/180),i=Math.cos(t),s=Math.sin(t);return[i,s,0,-s,i,0,0,0,1]},U=B(0),D=e=>[z(e[0]),z(e[1]),E(e[2]),z(e[3]),z(e[4]),E(e[5]),z(e[6]),z(e[7]),E(e[8])],j=e=>e?"object"!=typeof e?e:Array.isArray(e)?e.map(j):Object.fromEntries(Object.entries(e).map(([e,t])=>[e,j(t)])):e,R=e=>e>=0&&e<2**32,I=(e,t,i)=>({type:e,contents:t&&new Uint8Array(t.flat(10)),children:i}),N=(e,t,i,s,a)=>I(e,[k(t),C(i),s??[]],a),V=e=>({type:"mdat",largeSize:e}),F=(e,t,i=!1)=>I("moov",null,[L(t,e),...e.map(e=>$(e,t)),i?me(e):null]),L=(e,t)=>{let i=O(Math.max(0,...t.filter(e=>e.samples.length>0).map(e=>{const t=W(e.samples);return t.presentationTimestamp+t.duration})),Bt),s=Math.max(...t.map(e=>e.id))+1,a=!R(e)||!R(i),r=a?S:v;return N("mvhd",+a,0,[r(e),r(e),v(Bt),r(i),z(1),x(1),Array(10).fill(0),D(U),Array(24).fill(0),v(s)])},$=(e,t)=>I("trak",null,[P(e,t),H(e,t)]),P=(e,t)=>{let i,s=W(e.samples),a=O(s?s.presentationTimestamp+s.duration:0,Bt),r=!R(t)||!R(a),n=r?S:v;return i="video"===e.info.type?"number"==typeof e.info.rotation?B(e.info.rotation):e.info.rotation:U,N("tkhd",+r,3,[n(t),n(t),v(e.id),v(0),n(a),Array(8).fill(0),T(0),T(0),x("audio"===e.info.type?1:0),T(0),D(i),z("video"===e.info.type?e.info.width:0),z("video"===e.info.type?e.info.height:0)])},H=(e,t)=>I("mdia",null,[_(e,t),q("video"===e.info.type?"vide":"soun"),G(e)]),_=(e,t)=>{let i=W(e.samples),s=O(i?i.presentationTimestamp+i.duration:0,e.timescale),a=!R(t)||!R(s),r=a?S:v;return N("mdhd",+a,0,[r(t),r(t),v(e.timescale),r(s),T(21956),T(0)])},q=e=>N("hdlr",0,0,[A("mhlr"),A(e),v(0),v(0),v(0),A("mp4-muxer-hdlr",!0)]),G=e=>I("minf",null,["video"===e.info.type?J():K(),Q(),Z(e)]),J=()=>N("vmhd",0,1,[T(0),T(0),T(0),T(0)]),K=()=>N("smhd",0,0,[T(0),T(0)]),Q=()=>I("dinf",null,[X()]),X=()=>N("dref",0,0,[v(1)],[Y()]),Y=()=>N("url ",0,1),Z=e=>{const t=e.compositionTimeOffsetTable.length>1||e.compositionTimeOffsetTable.some(e=>0!==e.sampleCompositionTimeOffset);return I("stbl",null,[ee(e),oe(e),he(e),le(e),de(e),fe(e),t?ue(e):null])},ee=e=>N("stsd",0,0,[v(1)],["video"===e.info.type?te(Se[e.info.codec],e):ne(ze[e.info.codec],e)]),te=(e,t)=>{return I(e,[Array(6).fill(0),T(1),T(0),T(0),Array(12).fill(0),T(t.info.width),T(t.info.height),v(4718592),v(4718592),v(0),T(1),Array(32).fill(0),T(24),(i=65535,y.setInt16(0,i,!1),[b[0],b[1]])],[xe[t.info.codec](t),t.info.decoderConfig.colorSpace?re(t):null]);var i},ie={bt709:1,bt470bg:5,smpte170m:6},se={bt709:1,smpte170m:6,"iec61966-2-1":13},ae={rgb:0,bt709:1,bt470bg:5,smpte170m:6},re=e=>I("colr",[A("nclx"),T(ie[e.info.decoderConfig.colorSpace.primaries]),T(se[e.info.decoderConfig.colorSpace.transfer]),T(ae[e.info.decoderConfig.colorSpace.matrix]),k((e.info.decoderConfig.colorSpace.fullRange?1:0)<<7)]),ne=(e,t)=>I(e,[Array(6).fill(0),T(1),T(0),T(0),v(0),T(t.info.numberOfChannels),T(16),T(0),T(0),z(t.info.sampleRate)],[Ee[t.info.codec](t)]),oe=e=>N("stts",0,0,[v(e.timeToSampleTable.length),e.timeToSampleTable.map(e=>[v(e.sampleCount),v(e.sampleDelta)])]),he=e=>{if(e.samples.every(e=>"key"===e.type))return null;let t=[...e.samples.entries()].filter(([,e])=>"key"===e.type);return N("stss",0,0,[v(t.length),t.map(([e])=>v(e+1))])},le=e=>N("stsc",0,0,[v(e.compactlyCodedChunkTable.length),e.compactlyCodedChunkTable.map(e=>[v(e.firstChunk),v(e.samplesPerChunk),v(1)])]),de=e=>N("stsz",0,0,[v(0),v(e.samples.length),e.samples.map(e=>v(e.size))]),fe=e=>e.finalizedChunks.length>0&&M(e.finalizedChunks).offset>=2**32?N("co64",0,0,[v(e.finalizedChunks.length),e.finalizedChunks.map(e=>S(e.offset))]):N("stco",0,0,[v(e.finalizedChunks.length),e.finalizedChunks.map(e=>v(e.offset))]),ue=e=>N("ctts",0,0,[v(e.compositionTimeOffsetTable.length),e.compositionTimeOffsetTable.map(e=>[v(e.sampleCount),v(e.sampleCompositionTimeOffset)])]),me=e=>I("mvex",null,e.map(pe)),pe=e=>N("trex",0,0,[v(e.id),v(1),v(0),v(0),v(0)]),ce=(e,t)=>I("moof",null,[we(e),...t.map(be)]),we=e=>N("mfhd",0,0,[v(e)]),ge=e=>{let t=0,i=0,s="delta"===e.type;return i|=+s,t|=s?1:2,t<<24|i<<16},be=e=>I("traf",null,[ye(e),ke(e),Te(e)]),ye=e=>{let t=0;t|=8,t|=16,t|=32,t|=131072;let i=e.currentChunk.samples[1]??e.currentChunk.samples[0],s={duration:i.timescaleUnitsToNextSample,size:i.size,flags:ge(i)};return N("tfhd",0,131128,[v(e.id),v(s.duration),v(s.size),v(s.flags)])},ke=e=>N("tfdt",1,0,[S(O(e.currentChunk.startTimestamp,e.timescale))]),Te=e=>{let t=e.currentChunk.samples.map(e=>e.timescaleUnitsToNextSample),i=e.currentChunk.samples.map(e=>e.size),s=e.currentChunk.samples.map(ge),a=e.currentChunk.samples.map(t=>O(t.presentationTimestamp-t.decodeTimestamp,e.timescale)),r=new Set(t),n=new Set(i),o=new Set(s),h=new Set(a),l=2===o.size&&s[0]!==s[1],d=r.size>1,f=n.size>1,u=!l&&o.size>1,m=h.size>1||[...h].some(e=>0!==e),p=0;return p|=1,p|=4*+l,p|=256*+d,p|=512*+f,p|=1024*+u,p|=2048*+m,N("trun",1,p,[v(e.currentChunk.samples.length),v(e.currentChunk.offset-e.currentChunk.moofOffset||0),l?v(s[0]):[],e.currentChunk.samples.map((e,r)=>{return[d?v(t[r]):[],f?v(i[r]):[],u?v(s[r]):[],m?(n=a[r],y.setInt32(0,n,!1),[b[0],b[1],b[2],b[3]]):[]];var n})])},Ce=(e,t)=>N("tfra",1,0,[v(e.id),v(63),v(e.finalizedChunks.length),e.finalizedChunks.map(i=>[S(O(i.startTimestamp,e.timescale)),S(i.moofOffset),v(t+1),v(1),v(1)])]),ve=()=>N("mfro",0,0,[v(0)]),Se={avc:"avc1",hevc:"hvc1",vp9:"vp09",av1:"av01"},xe={avc:e=>e.info.decoderConfig&&I("avcC",[...new Uint8Array(e.info.decoderConfig.description)]),hevc:e=>e.info.decoderConfig&&I("hvcC",[...new Uint8Array(e.info.decoderConfig.description)]),vp9:e=>{if(!e.info.decoderConfig)return null;let t=e.info.decoderConfig;if(!t.colorSpace)throw new Error("'colorSpace' is required in the decoder config for VP9.");let i=t.codec.split("."),s=Number(i[1]),a=Number(i[2]),r=0+(Number(i[3])<<4)+Number(t.colorSpace.fullRange);return N("vpcC",1,0,[k(s),k(a),k(r),k(2),k(2),k(2),T(0)])},av1:()=>I("av1C",[129,0,0,0])},ze={aac:"mp4a",opus:"Opus"},Ee={aac:e=>{let t=new Uint8Array(e.info.decoderConfig.description);return N("esds",0,0,[v(58753152),k(32+t.byteLength),T(1),k(0),v(75530368),k(18+t.byteLength),k(64),k(21),C(0),v(130071),v(130071),v(92307584),k(t.byteLength),...t,v(109084800),k(1),k(2)])},opus:e=>{let t=3840,i=0;const s=e.info.decoderConfig?.description;if(s){if(s.byteLength<18)throw new TypeError("Invalid decoder description provided for Opus; must be at least 18 bytes long.");const e=ArrayBuffer.isView(s)?new DataView(s.buffer,s.byteOffset,s.byteLength):new DataView(s);t=e.getUint16(10,!0),i=e.getInt16(14,!0)}return I("dOps",[k(0),k(e.info.numberOfChannels),T(t),v(e.info.sampleRate),x(i),k(0)])}},Ae=(Symbol("isTarget"),class{}),Me=class extends Ae{constructor(){super(...arguments),this.buffer=null}},We=class extends Ae{constructor(e){if(super(),this.options=e,"object"!=typeof e)throw new TypeError("StreamTarget requires an options object to be passed to its constructor.");if(e.onData){if("function"!=typeof e.onData)throw new TypeError("options.onData, when provided, must be a function.");if(e.onData.length<2)throw new TypeError("options.onData, when provided, must be a function that takes in at least two arguments (data and position). Ignoring the position argument, which specifies the byte offset at which the data is to be written, can lead to broken outputs.")}if(void 0!==e.chunked&&"boolean"!=typeof e.chunked)throw new TypeError("options.chunked, when provided, must be a boolean.");if(void 0!==e.chunkSize&&(!Number.isInteger(e.chunkSize)||e.chunkSize<1024))throw new TypeError("options.chunkSize, when provided, must be an integer and not smaller than 1024.")}},Oe=class extends Ae{constructor(e,t){if(super(),this.stream=e,this.options=t,!(e instanceof FileSystemWritableFileStream))throw new TypeError("FileSystemWritableFileStreamTarget requires a FileSystemWritableFileStream instance.");if(void 0!==t&&"object"!=typeof t)throw new TypeError("FileSystemWritableFileStreamTarget's options, when provided, must be an object.");if(t&&void 0!==t.chunkSize&&(!Number.isInteger(t.chunkSize)||t.chunkSize<=0))throw new TypeError("options.chunkSize, when provided, must be a positive integer")}},Be=class{constructor(){this.pos=0,n(this,d,new Uint8Array(8)),n(this,f,new DataView(r(this,d).buffer)),this.offsets=new WeakMap}seek(e){this.pos=e}writeU32(e){r(this,f).setUint32(0,e,!1),this.write(r(this,d).subarray(0,4))}writeU64(e){r(this,f).setUint32(0,Math.floor(e/2**32),!1),r(this,f).setUint32(4,e,!1),this.write(r(this,d).subarray(0,8))}writeAscii(e){for(let t=0;t<e.length;t++)r(this,f).setUint8(t%8,e.charCodeAt(t)),t%8==7&&this.write(r(this,d));e.length%8!=0&&this.write(r(this,d).subarray(0,e.length%8))}writeBox(e){if(this.offsets.set(e,this.pos),e.contents&&!e.children)this.writeBoxHeader(e,e.size??e.contents.byteLength+8),this.write(e.contents);else{let t=this.pos;if(this.writeBoxHeader(e,0),e.contents&&this.write(e.contents),e.children)for(let t of e.children)t&&this.writeBox(t);let i=this.pos,s=e.size??i-t;this.seek(t),this.writeBoxHeader(e,s),this.seek(i)}}writeBoxHeader(e,t){this.writeU32(e.largeSize?1:t),this.writeAscii(e.type),e.largeSize&&this.writeU64(t)}measureBoxHeader(e){return 8+(e.largeSize?8:0)}patchBox(e){let t=this.pos;this.seek(this.offsets.get(e)),this.writeBox(e),this.seek(t)}measureBox(e){if(e.contents&&!e.children){return this.measureBoxHeader(e)+e.contents.byteLength}{let t=this.measureBoxHeader(e);if(e.contents&&(t+=e.contents.byteLength),e.children)for(let i of e.children)i&&(t+=this.measureBox(i));return t}}};d=new WeakMap,f=new WeakMap;var Ue=class extends Be{constructor(e){super(),n(this,w),n(this,u,void 0),n(this,m,new ArrayBuffer(65536)),n(this,p,new Uint8Array(r(this,m))),n(this,c,0),o(this,u,e)}write(e){h(this,w,g).call(this,this.pos+e.byteLength),r(this,p).set(e,this.pos),this.pos+=e.byteLength,o(this,c,Math.max(r(this,c),this.pos))}finalize(){h(this,w,g).call(this,this.pos),r(this,u).buffer=r(this,m).slice(0,Math.max(r(this,c),this.pos))}};u=new WeakMap,m=new WeakMap,p=new WeakMap,c=new WeakMap,w=new WeakSet,g=function(e){let t=r(this,m).byteLength;for(;t<e;)t*=2;if(t===r(this,m).byteLength)return;let i=new ArrayBuffer(t),s=new Uint8Array(i);s.set(r(this,p),0),o(this,m,i),o(this,p,s)};var De,je,Re,Ie,Ne,Ve,Fe,Le,$e,Pe,He,_e,qe,Ge=class extends Be{constructor(e){super(),n(this,Ve),n(this,Le),n(this,Pe),n(this,_e),n(this,De,void 0),n(this,je,[]),n(this,Re,void 0),n(this,Ie,void 0),n(this,Ne,[]),o(this,De,e),o(this,Re,e.options?.chunked??!1),o(this,Ie,e.options?.chunkSize??16777216)}write(e){r(this,je).push({data:e.slice(),start:this.pos}),this.pos+=e.byteLength}flush(){if(0===r(this,je).length)return;let e=[],t=[...r(this,je)].sort((e,t)=>e.start-t.start);e.push({start:t[0].start,size:t[0].data.byteLength});for(let i=1;i<t.length;i++){let s=e[e.length-1],a=t[i];a.start<=s.start+s.size?s.size=Math.max(s.size,a.start+a.data.byteLength-s.start):e.push({start:a.start,size:a.data.byteLength})}for(let t of e){t.data=new Uint8Array(t.size);for(let e of r(this,je))t.start<=e.start&&e.start<t.start+t.size&&t.data.set(e.data,e.start-t.start);r(this,Re)?(h(this,Ve,Fe).call(this,t.data,t.start),h(this,_e,qe).call(this)):r(this,De).options.onData?.(t.data,t.start)}r(this,je).length=0}finalize(){r(this,Re)&&h(this,_e,qe).call(this,!0)}};De=new WeakMap,je=new WeakMap,Re=new WeakMap,Ie=new WeakMap,Ne=new WeakMap,Ve=new WeakSet,Fe=function(e,t){let i=r(this,Ne).findIndex(e=>e.start<=t&&t<e.start+r(this,Ie));-1===i&&(i=h(this,Pe,He).call(this,t));let s=r(this,Ne)[i],a=t-s.start,n=e.subarray(0,Math.min(r(this,Ie)-a,e.byteLength));s.data.set(n,a);let o={start:a,end:a+n.byteLength};if(h(this,Le,$e).call(this,s,o),0===s.written[0].start&&s.written[0].end===r(this,Ie)&&(s.shouldFlush=!0),r(this,Ne).length>2){for(let e=0;e<r(this,Ne).length-1;e++)r(this,Ne)[e].shouldFlush=!0;h(this,_e,qe).call(this)}n.byteLength<e.byteLength&&h(this,Ve,Fe).call(this,e.subarray(n.byteLength),t+n.byteLength)},Le=new WeakSet,$e=function(e,t){let i=0,s=e.written.length-1,a=-1;for(;i<=s;){let r=Math.floor(i+(s-i+1)/2);e.written[r].start<=t.start?(i=r+1,a=r):s=r-1}for(e.written.splice(a+1,0,t),(-1===a||e.written[a].end<t.start)&&a++;a<e.written.length-1&&e.written[a].end>=e.written[a+1].start;)e.written[a].end=Math.max(e.written[a].end,e.written[a+1].end),e.written.splice(a+1,1)},Pe=new WeakSet,He=function(e){let t={start:Math.floor(e/r(this,Ie))*r(this,Ie),data:new Uint8Array(r(this,Ie)),written:[],shouldFlush:!1};return r(this,Ne).push(t),r(this,Ne).sort((e,t)=>e.start-t.start),r(this,Ne).indexOf(t)},_e=new WeakSet,qe=function(e=!1){for(let t=0;t<r(this,Ne).length;t++){let i=r(this,Ne)[t];if(i.shouldFlush||e){for(let e of i.written)r(this,De).options.onData?.(i.data.subarray(e.start,e.end),i.start+e.start);r(this,Ne).splice(t--,1)}}};var Je,Ke,Qe,Xe,Ye,Ze,et,tt,it,st,at,rt,nt,ot,ht,lt,dt,ft,ut,mt,pt,ct,wt,gt,bt,yt,kt,Tt,Ct,vt,St,xt,zt,Et,At,Mt,Wt,Ot=class extends Ge{constructor(e){super(new We({onData:(t,i)=>e.stream.write({type:"write",data:t,position:i}),chunked:!0,chunkSize:e.options?.chunkSize}))}},Bt=1e3,Ut=["avc","hevc","vp9","av1"],Dt=["aac","opus"],jt=["strict","offset","cross-track-offset"],Rt=class{constructor(e){if(n(this,nt),n(this,ht),n(this,dt),n(this,ut),n(this,pt),n(this,wt),n(this,bt),n(this,kt),n(this,Ct),n(this,St),n(this,zt),n(this,At),n(this,Je,void 0),n(this,Ke,void 0),n(this,Qe,void 0),n(this,Xe,void 0),n(this,Ye,null),n(this,Ze,null),n(this,et,Math.floor(Date.now()/1e3)+2082844800),n(this,tt,[]),n(this,it,1),n(this,st,[]),n(this,at,[]),n(this,rt,!1),h(this,nt,ot).call(this,e),e.video=j(e.video),e.audio=j(e.audio),e.fastStart=j(e.fastStart),this.target=e.target,o(this,Je,{firstTimestampBehavior:"strict",...e}),e.target instanceof Me)o(this,Ke,new Ue(e.target));else if(e.target instanceof We)o(this,Ke,new Ge(e.target));else{if(!(e.target instanceof Oe))throw new Error(`Invalid target: ${e.target}`);o(this,Ke,new Ot(e.target))}h(this,ut,mt).call(this),h(this,ht,lt).call(this)}addVideoChunk(e,t,i,s){if(!(e instanceof EncodedVideoChunk))throw new TypeError("addVideoChunk's first argument (sample) must be of type EncodedVideoChunk.");if(t&&"object"!=typeof t)throw new TypeError("addVideoChunk's second argument (meta), when provided, must be an object.");if(void 0!==i&&(!Number.isFinite(i)||i<0))throw new TypeError("addVideoChunk's third argument (timestamp), when provided, must be a non-negative real number.");if(void 0!==s&&!Number.isFinite(s))throw new TypeError("addVideoChunk's fourth argument (compositionTimeOffset), when provided, must be a real number.");let a=new Uint8Array(e.byteLength);e.copyTo(a),this.addVideoChunkRaw(a,e.type,i??e.timestamp,e.duration,t,s)}addVideoChunkRaw(e,t,i,s,a,n){if(!(e instanceof Uint8Array))throw new TypeError("addVideoChunkRaw's first argument (data) must be an instance of Uint8Array.");if("key"!==t&&"delta"!==t)throw new TypeError("addVideoChunkRaw's second argument (type) must be either 'key' or 'delta'.");if(!Number.isFinite(i)||i<0)throw new TypeError("addVideoChunkRaw's third argument (timestamp) must be a non-negative real number.");if(!Number.isFinite(s)||s<0)throw new TypeError("addVideoChunkRaw's fourth argument (duration) must be a non-negative real number.");if(a&&"object"!=typeof a)throw new TypeError("addVideoChunkRaw's fifth argument (meta), when provided, must be an object.");if(void 0!==n&&!Number.isFinite(n))throw new TypeError("addVideoChunkRaw's sixth argument (compositionTimeOffset), when provided, must be a real number.");if(h(this,At,Mt).call(this),!r(this,Je).video)throw new Error("No video track declared.");if("object"==typeof r(this,Je).fastStart&&r(this,Ye).samples.length===r(this,Je).fastStart.expectedVideoChunks)throw new Error(`Cannot add more video chunks than specified in 'fastStart' (${r(this,Je).fastStart.expectedVideoChunks}).`);let o=h(this,wt,gt).call(this,r(this,Ye),e,t,i,s,a,n);if("fragmented"===r(this,Je).fastStart&&r(this,Ze)){for(;r(this,at).length>0&&r(this,at)[0].decodeTimestamp<=o.decodeTimestamp;){let e=r(this,at).shift();h(this,bt,yt).call(this,r(this,Ze),e)}o.decodeTimestamp<=r(this,Ze).lastDecodeTimestamp?h(this,bt,yt).call(this,r(this,Ye),o):r(this,st).push(o)}else h(this,bt,yt).call(this,r(this,Ye),o)}addAudioChunk(e,t,i){if(!(e instanceof EncodedAudioChunk))throw new TypeError("addAudioChunk's first argument (sample) must be of type EncodedAudioChunk.");if(t&&"object"!=typeof t)throw new TypeError("addAudioChunk's second argument (meta), when provided, must be an object.");if(void 0!==i&&(!Number.isFinite(i)||i<0))throw new TypeError("addAudioChunk's third argument (timestamp), when provided, must be a non-negative real number.");let s=new Uint8Array(e.byteLength);e.copyTo(s),this.addAudioChunkRaw(s,e.type,i??e.timestamp,e.duration,t)}addAudioChunkRaw(e,t,i,s,a){if(!(e instanceof Uint8Array))throw new TypeError("addAudioChunkRaw's first argument (data) must be an instance of Uint8Array.");if("key"!==t&&"delta"!==t)throw new TypeError("addAudioChunkRaw's second argument (type) must be either 'key' or 'delta'.");if(!Number.isFinite(i)||i<0)throw new TypeError("addAudioChunkRaw's third argument (timestamp) must be a non-negative real number.");if(!Number.isFinite(s)||s<0)throw new TypeError("addAudioChunkRaw's fourth argument (duration) must be a non-negative real number.");if(a&&"object"!=typeof a)throw new TypeError("addAudioChunkRaw's fifth argument (meta), when provided, must be an object.");if(h(this,At,Mt).call(this),!r(this,Je).audio)throw new Error("No audio track declared.");if("object"==typeof r(this,Je).fastStart&&r(this,Ze).samples.length===r(this,Je).fastStart.expectedAudioChunks)throw new Error(`Cannot add more audio chunks than specified in 'fastStart' (${r(this,Je).fastStart.expectedAudioChunks}).`);let n=h(this,wt,gt).call(this,r(this,Ze),e,t,i,s,a);if("fragmented"===r(this,Je).fastStart&&r(this,Ye)){for(;r(this,st).length>0&&r(this,st)[0].decodeTimestamp<=n.decodeTimestamp;){let e=r(this,st).shift();h(this,bt,yt).call(this,r(this,Ye),e)}n.decodeTimestamp<=r(this,Ye).lastDecodeTimestamp?h(this,bt,yt).call(this,r(this,Ze),n):r(this,at).push(n)}else h(this,bt,yt).call(this,r(this,Ze),n)}finalize(){if(r(this,rt))throw new Error("Cannot finalize a muxer more than once.");if("fragmented"===r(this,Je).fastStart){for(let e of r(this,st))h(this,bt,yt).call(this,r(this,Ye),e);for(let e of r(this,at))h(this,bt,yt).call(this,r(this,Ze),e);h(this,St,xt).call(this,!1)}else r(this,Ye)&&h(this,Ct,vt).call(this,r(this,Ye)),r(this,Ze)&&h(this,Ct,vt).call(this,r(this,Ze));let e=[r(this,Ye),r(this,Ze)].filter(Boolean);if("in-memory"===r(this,Je).fastStart){let t;for(let i=0;i<2;i++){let i=F(e,r(this,et)),s=r(this,Ke).measureBox(i);t=r(this,Ke).measureBox(r(this,Xe));let a=r(this,Ke).pos+s+t;for(let e of r(this,tt)){e.offset=a;for(let{data:i}of e.samples)a+=i.byteLength,t+=i.byteLength}if(a<2**32)break;t>=2**32&&(r(this,Xe).largeSize=!0)}let i=F(e,r(this,et));r(this,Ke).writeBox(i),r(this,Xe).size=t,r(this,Ke).writeBox(r(this,Xe));for(let e of r(this,tt))for(let t of e.samples)r(this,Ke).write(t.data),t.data=null}else if("fragmented"===r(this,Je).fastStart){let t=r(this,Ke).pos,i=(e=>I("mfra",null,[...e.map(Ce),ve()]))(e);r(this,Ke).writeBox(i);let s=r(this,Ke).pos-t;r(this,Ke).seek(r(this,Ke).pos-4),r(this,Ke).writeU32(s)}else{let t=r(this,Ke).offsets.get(r(this,Xe)),i=r(this,Ke).pos-t;r(this,Xe).size=i,r(this,Xe).largeSize=i>=2**32,r(this,Ke).patchBox(r(this,Xe));let s=F(e,r(this,et));if("object"==typeof r(this,Je).fastStart){r(this,Ke).seek(r(this,Qe)),r(this,Ke).writeBox(s);let e=t-r(this,Ke).pos;r(this,Ke).writeBox({type:"free",size:e})}else r(this,Ke).writeBox(s)}h(this,zt,Et).call(this),r(this,Ke).finalize(),o(this,rt,!0)}};return Je=new WeakMap,Ke=new WeakMap,Qe=new WeakMap,Xe=new WeakMap,Ye=new WeakMap,Ze=new WeakMap,et=new WeakMap,tt=new WeakMap,it=new WeakMap,st=new WeakMap,at=new WeakMap,rt=new WeakMap,nt=new WeakSet,ot=function(e){if("object"!=typeof e)throw new TypeError("The muxer requires an options object to be passed to its constructor.");if(!(e.target instanceof Ae))throw new TypeError("The target must be provided and an instance of Target.");if(e.video){if(!Ut.includes(e.video.codec))throw new TypeError(`Unsupported video codec: ${e.video.codec}`);if(!Number.isInteger(e.video.width)||e.video.width<=0)throw new TypeError(`Invalid video width: ${e.video.width}. Must be a positive integer.`);if(!Number.isInteger(e.video.height)||e.video.height<=0)throw new TypeError(`Invalid video height: ${e.video.height}. Must be a positive integer.`);const t=e.video.rotation;if("number"==typeof t&&![0,90,180,270].includes(t))throw new TypeError(`Invalid video rotation: ${t}. Has to be 0, 90, 180 or 270.`);if(Array.isArray(t)&&(9!==t.length||t.some(e=>"number"!=typeof e)))throw new TypeError(`Invalid video transformation matrix: ${t.join()}`);if(void 0!==e.video.frameRate&&(!Number.isInteger(e.video.frameRate)||e.video.frameRate<=0))throw new TypeError(`Invalid video frame rate: ${e.video.frameRate}. Must be a positive integer.`)}if(e.audio){if(!Dt.includes(e.audio.codec))throw new TypeError(`Unsupported audio codec: ${e.audio.codec}`);if(!Number.isInteger(e.audio.numberOfChannels)||e.audio.numberOfChannels<=0)throw new TypeError(`Invalid number of audio channels: ${e.audio.numberOfChannels}. Must be a positive integer.`);if(!Number.isInteger(e.audio.sampleRate)||e.audio.sampleRate<=0)throw new TypeError(`Invalid audio sample rate: ${e.audio.sampleRate}. Must be a positive integer.`)}if(e.firstTimestampBehavior&&!jt.includes(e.firstTimestampBehavior))throw new TypeError(`Invalid first timestamp behavior: ${e.firstTimestampBehavior}`);if("object"==typeof e.fastStart){if(e.video){if(void 0===e.fastStart.expectedVideoChunks)throw new TypeError("'fastStart' is an object but is missing property 'expectedVideoChunks'.");if(!Number.isInteger(e.fastStart.expectedVideoChunks)||e.fastStart.expectedVideoChunks<0)throw new TypeError("'expectedVideoChunks' must be a non-negative integer.")}if(e.audio){if(void 0===e.fastStart.expectedAudioChunks)throw new TypeError("'fastStart' is an object but is missing property 'expectedAudioChunks'.");if(!Number.isInteger(e.fastStart.expectedAudioChunks)||e.fastStart.expectedAudioChunks<0)throw new TypeError("'expectedAudioChunks' must be a non-negative integer.")}}else if(![!1,"in-memory","fragmented"].includes(e.fastStart))throw new TypeError("'fastStart' option must be false, 'in-memory', 'fragmented' or an object.");if(void 0!==e.minFragmentDuration&&(!Number.isFinite(e.minFragmentDuration)||e.minFragmentDuration<0))throw new TypeError("'minFragmentDuration' must be a non-negative number.")},ht=new WeakSet,lt=function(){var e;if(r(this,Ke).writeBox((e={holdsAvc:"avc"===r(this,Je).video?.codec,fragmented:"fragmented"===r(this,Je).fastStart}).fragmented?I("ftyp",[A("iso5"),v(512),A("iso5"),A("iso6"),A("mp41")]):I("ftyp",[A("isom"),v(512),A("isom"),e.holdsAvc?A("avc1"):[],A("mp41")])),o(this,Qe,r(this,Ke).pos),"in-memory"===r(this,Je).fastStart)o(this,Xe,V(!1));else if("fragmented"===r(this,Je).fastStart);else{if("object"==typeof r(this,Je).fastStart){let e=h(this,dt,ft).call(this);r(this,Ke).seek(r(this,Ke).pos+e)}o(this,Xe,V(!0)),r(this,Ke).writeBox(r(this,Xe))}h(this,zt,Et).call(this)},dt=new WeakSet,ft=function(){if("object"!=typeof r(this,Je).fastStart)return;let e=0,t=[r(this,Je).fastStart.expectedVideoChunks,r(this,Je).fastStart.expectedAudioChunks];for(let i of t)i&&(e+=8*Math.ceil(2/3*i),e+=4*i,e+=12*Math.ceil(2/3*i),e+=4*i,e+=8*i);return e+=4096,e},ut=new WeakSet,mt=function(){if(r(this,Je).video&&o(this,Ye,{id:1,info:{type:"video",codec:r(this,Je).video.codec,width:r(this,Je).video.width,height:r(this,Je).video.height,rotation:r(this,Je).video.rotation??0,decoderConfig:null},timescale:r(this,Je).video.frameRate??57600,samples:[],finalizedChunks:[],currentChunk:null,firstDecodeTimestamp:void 0,lastDecodeTimestamp:-1,timeToSampleTable:[],compositionTimeOffsetTable:[],lastTimescaleUnits:null,lastSample:null,compactlyCodedChunkTable:[]}),r(this,Je).audio&&(o(this,Ze,{id:r(this,Je).video?2:1,info:{type:"audio",codec:r(this,Je).audio.codec,numberOfChannels:r(this,Je).audio.numberOfChannels,sampleRate:r(this,Je).audio.sampleRate,decoderConfig:null},timescale:r(this,Je).audio.sampleRate,samples:[],finalizedChunks:[],currentChunk:null,firstDecodeTimestamp:void 0,lastDecodeTimestamp:-1,timeToSampleTable:[],compositionTimeOffsetTable:[],lastTimescaleUnits:null,lastSample:null,compactlyCodedChunkTable:[]}),"aac"===r(this,Je).audio.codec)){let e=h(this,pt,ct).call(this,2,r(this,Je).audio.sampleRate,r(this,Je).audio.numberOfChannels);r(this,Ze).info.decoderConfig={codec:r(this,Je).audio.codec,description:e,numberOfChannels:r(this,Je).audio.numberOfChannels,sampleRate:r(this,Je).audio.sampleRate}}},pt=new WeakSet,ct=function(e,t,i){let s=[96e3,88200,64e3,48e3,44100,32e3,24e3,22050,16e3,12e3,11025,8e3,7350].indexOf(t),a=i,r="";r+=e.toString(2).padStart(5,"0"),r+=s.toString(2).padStart(4,"0"),15===s&&(r+=t.toString(2).padStart(24,"0")),r+=a.toString(2).padStart(4,"0");let n=8*Math.ceil(r.length/8);r=r.padEnd(n,"0");let o=new Uint8Array(r.length/8);for(let e=0;e<r.length;e+=8)o[e/8]=parseInt(r.slice(e,e+8),2);return o},wt=new WeakSet,gt=function(e,t,i,s,a,r,n){let o=s/1e6,l=(s-(n??0))/1e6,d=a/1e6,f=h(this,kt,Tt).call(this,o,l,e);return o=f.presentationTimestamp,l=f.decodeTimestamp,r?.decoderConfig&&(null===e.info.decoderConfig?e.info.decoderConfig=r.decoderConfig:Object.assign(e.info.decoderConfig,r.decoderConfig)),{presentationTimestamp:o,decodeTimestamp:l,duration:d,data:t,size:t.byteLength,type:i,timescaleUnitsToNextSample:O(d,e.timescale)}},bt=new WeakSet,yt=function(e,t){"fragmented"!==r(this,Je).fastStart&&e.samples.push(t);const i=O(t.presentationTimestamp-t.decodeTimestamp,e.timescale);if(null!==e.lastTimescaleUnits){let s=O(t.decodeTimestamp,e.timescale,!1),a=Math.round(s-e.lastTimescaleUnits);if(e.lastTimescaleUnits+=a,e.lastSample.timescaleUnitsToNextSample=a,"fragmented"!==r(this,Je).fastStart){let t=M(e.timeToSampleTable);1===t.sampleCount?(t.sampleDelta=a,t.sampleCount++):t.sampleDelta===a?t.sampleCount++:(t.sampleCount--,e.timeToSampleTable.push({sampleCount:2,sampleDelta:a}));const s=M(e.compositionTimeOffsetTable);s.sampleCompositionTimeOffset===i?s.sampleCount++:e.compositionTimeOffsetTable.push({sampleCount:1,sampleCompositionTimeOffset:i})}}else e.lastTimescaleUnits=0,"fragmented"!==r(this,Je).fastStart&&(e.timeToSampleTable.push({sampleCount:1,sampleDelta:O(t.duration,e.timescale)}),e.compositionTimeOffsetTable.push({sampleCount:1,sampleCompositionTimeOffset:i}));e.lastSample=t;let s=!1;if(e.currentChunk){let i=t.presentationTimestamp-e.currentChunk.startTimestamp;if("fragmented"===r(this,Je).fastStart){let a=r(this,Ye)??r(this,Ze);const n=r(this,Je).minFragmentDuration??1;e===a&&"key"===t.type&&i>=n&&(s=!0,h(this,St,xt).call(this))}else s=i>=.5}else s=!0;s&&(e.currentChunk&&h(this,Ct,vt).call(this,e),e.currentChunk={startTimestamp:t.presentationTimestamp,samples:[]}),e.currentChunk.samples.push(t)},kt=new WeakSet,Tt=function(e,t,i){const s="strict"===r(this,Je).firstTimestampBehavior,a=-1===i.lastDecodeTimestamp;if(s&&a&&0!==t)throw new Error(`The first chunk for your media track must have a timestamp of 0 (received DTS=${t}).Non-zero first timestamps are often caused by directly piping frames or audio data from a MediaStreamTrack into the encoder. Their timestamps are typically relative to the age of thedocument, which is probably what you want.\n\nIf you want to offset all timestamps of a track such that the first one is zero, set firstTimestampBehavior: 'offset' in the options.\n`);if("offset"===r(this,Je).firstTimestampBehavior||"cross-track-offset"===r(this,Je).firstTimestampBehavior){let s;void 0===i.firstDecodeTimestamp&&(i.firstDecodeTimestamp=t),s="offset"===r(this,Je).firstTimestampBehavior?i.firstDecodeTimestamp:Math.min(r(this,Ye)?.firstDecodeTimestamp??1/0,r(this,Ze)?.firstDecodeTimestamp??1/0),t-=s,e-=s}if(t<i.lastDecodeTimestamp)throw new Error(`Timestamps must be monotonically increasing (DTS went from ${1e6*i.lastDecodeTimestamp} to ${1e6*t}).`);return i.lastDecodeTimestamp=t,{presentationTimestamp:e,decodeTimestamp:t}},Ct=new WeakSet,vt=function(e){if("fragmented"===r(this,Je).fastStart)throw new Error("Can't finalize individual chunks if 'fastStart' is set to 'fragmented'.");if(e.currentChunk)if(e.finalizedChunks.push(e.currentChunk),r(this,tt).push(e.currentChunk),0!==e.compactlyCodedChunkTable.length&&M(e.compactlyCodedChunkTable).samplesPerChunk===e.currentChunk.samples.length||e.compactlyCodedChunkTable.push({firstChunk:e.finalizedChunks.length,samplesPerChunk:e.currentChunk.samples.length}),"in-memory"!==r(this,Je).fastStart){e.currentChunk.offset=r(this,Ke).pos;for(let t of e.currentChunk.samples)r(this,Ke).write(t.data),t.data=null;h(this,zt,Et).call(this)}else e.currentChunk.offset=0},St=new WeakSet,xt=function(e=!0){if("fragmented"!==r(this,Je).fastStart)throw new Error("Can't finalize a fragment unless 'fastStart' is set to 'fragmented'.");let t=[r(this,Ye),r(this,Ze)].filter(e=>e&&e.currentChunk);if(0===t.length)return;let i=(s=this,a=it,{set _(e){o(s,a,e,n)},get _(){return r(s,a,l)}})._++;var s,a,n,l;if(1===i){let e=F(t,r(this,et),!0);r(this,Ke).writeBox(e)}let d=r(this,Ke).pos,f=ce(i,t);r(this,Ke).writeBox(f);{let e=V(!1),i=0;for(let e of t)for(let t of e.currentChunk.samples)i+=t.size;let s=r(this,Ke).measureBox(e)+i;s>=2**32&&(e.largeSize=!0,s=r(this,Ke).measureBox(e)+i),e.size=s,r(this,Ke).writeBox(e)}for(let e of t){e.currentChunk.offset=r(this,Ke).pos,e.currentChunk.moofOffset=d;for(let t of e.currentChunk.samples)r(this,Ke).write(t.data),t.data=null}let u=r(this,Ke).pos;r(this,Ke).seek(r(this,Ke).offsets.get(f));let m=ce(i,t);r(this,Ke).writeBox(m),r(this,Ke).seek(u);for(let e of t)e.finalizedChunks.push(e.currentChunk),r(this,tt).push(e.currentChunk),e.currentChunk=null;e&&h(this,zt,Et).call(this)},zt=new WeakSet,Et=function(){r(this,Ke)instanceof Ge&&r(this,Ke).flush()},At=new WeakSet,Mt=function(){if(r(this,rt))throw new Error("Cannot add new video or audio chunks after the file has been finalized.")},Wt=l,((a,r,n,o)=>{if(r&&"object"==typeof r||"function"==typeof r)for(let h of i(r))s.call(a,h)||h===n||e(a,h,{get:()=>r[h],enumerable:!(o=t(r,h))||o.enumerable});return a})(e({},"__esModule",{value:!0}),Wt)})();"object"==typeof module&&"object"==typeof module.exports&&Object.assign(module.exports,Mp4Muxer);

/* ════════════════════════════════════════════════════════════════════
   CC_KEPLER — shared engine for Kepler's First, Second and Third Law
   (kepler-law1-ellipses.html · kepler-law2-areas.html · kepler-law3-periods.html)
   Data · Kepler solver · drawing helpers · readout card (DOM + canvas)
   · PNG / GIF / MP4 export · shell helpers.
   ════════════════════════════════════════════════════════════════════ */
var CC_KEPLER = (function () {
  'use strict';

  const KM_PER_AU = 149.6;                       // ESSRT 2026: Earth's mean distance, million km
  const DAYS_PER_Y = 365.26;                     // ESSRT 2026: Earth's period of revolution
  const V1 = 2 * Math.PI * KM_PER_AU * 1e6 / (DAYS_PER_Y * 86400);   // km/s for a 1 AU circle (29.78)
  const TAU = Math.PI * 2;
  const ACCENT = '#3CA3AE', BG = '#1E2320', SURF = '#262B27', SURF2 = '#2C322D';
  const TXT = '#E8E4D9', TXT2 = '#A6A499', TXT3 = '#948F82';

  /* ESSRT 2026 p. 2 — Solar System Objects Data. d = mean distance (million km),
     P = period as printed (u: d = Earth days, y = Earth years). Halley is not on
     the page (JPL Small-Body Database; period from its 1986 and 2061 perihelia). */
  const BODIES = [
    { name: 'Mercury', d: 57.9,    P: 88.0,   u: 'd', e: 0.206, color: '#c0bfbe', group: 'inner',    r: 3.4 },
    { name: 'Venus',   d: 108.2,   P: 224.7,  u: 'd', e: 0.007, color: '#e8d4a0', group: 'inner',    r: 4.4 },
    { name: 'Earth',   d: 149.6,   P: 365.26, u: 'd', e: 0.017, color: '#4a9eff', group: 'inner',    r: 4.6 },
    { name: 'Mars',    d: 228.0,   P: 1.9,    u: 'y', e: 0.094, color: '#d06740', group: 'inner',    r: 3.8 },
    { name: 'Ceres',   d: 414.0,   P: 4.6,    u: 'y', e: 0.079, color: '#a9a29a', group: 'asteroid', r: 2.8 },
    { name: 'Pallas',  d: 414.0,   P: 4.6,    u: 'y', e: 0.231, color: '#9898a8', group: 'asteroid', r: 2.8 },
    { name: 'Jupiter', d: 778.5,   P: 11.9,   u: 'y', e: 0.049, color: '#c8a870', group: 'outer',    r: 7.0 },
    { name: 'Saturn',  d: 1432.0,  P: 29.4,   u: 'y', e: 0.054, color: '#d8c078', group: 'outer',    r: 6.2 },
    { name: 'Uranus',  d: 2867.0,  P: 84.0,   u: 'y', e: 0.047, color: '#7de8e8', group: 'outer',    r: 5.2 },
    { name: 'Neptune', d: 4515.0,  P: 164.8,  u: 'y', e: 0.009, color: '#5a76ee', group: 'outer',    r: 5.2 },
    { name: 'Pluto',   d: 5906.4,  P: 248.0,  u: 'y', e: 0.244, color: '#c8a88a', group: 'dwarf',    r: 2.9 },
    { name: 'Eris',    d: 10000.0, P: 557.6,  u: 'y', e: 0.436, color: '#d8d8d8', group: 'dwarf',    r: 2.9, approx: true },
    { name: 'Halley',  d: 2671.0,  P: 75.46,  u: 'y', e: 0.967, color: '#9fe8ff', group: 'halley',   r: 2.6, ext: true },
  ];
  BODIES.forEach(b => {
    b.a = b.d / KM_PER_AU;                                   // AU
    b.T = b.u === 'd' ? b.P / DAYS_PER_Y : b.P;               // years
    b.Pstr = (b.approx ? '~' : '') + (b.u === 'd'
      ? b.P.toFixed(b.P === 365.26 ? 2 : 1) + ' d' : b.P.toFixed(1) + ' y');
  });
  const body = n => BODIES.find(b => b.name.toLowerCase() === String(n).toLowerCase());

  /* ── math ─────────────────────────────────────────────────────── */
  function kepler(M, e) {               // eccentric anomaly E from mean anomaly M
    M = ((M % TAU) + TAU) % TAU;
    let E = e > 0.8 ? Math.PI : M;
    for (let i = 0; i < 40; i++) {
      const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      E -= d; if (Math.abs(d) < 1e-13) break;
    }
    return E;
  }
  const keplerU = (M, e) => { const k = Math.floor(M / TAU); return kepler(M - k * TAU, e) + k * TAU; };
  const MfromE = (E, e) => E - e * Math.sin(E);
  const nuFromE = (E, e) => 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  const EfromNu = (nu, e) => 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  const rAU = (a, e, E) => a * (1 - e * Math.cos(E));
  const speed = (a, r) => V1 * Math.sqrt(Math.max(0, 2 / r - 1 / a));     // vis-viva, km/s
  const periodY = a => Math.pow(a, 1.5);
  // Ramanujan II perimeter
  function perimeter(a, b) { const h = ((a - b) * (a - b)) / ((a + b) * (a + b)); return Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))); }
  // arc length along the ellipse between eccentric anomalies E0 → E1 (E1 > E0)
  function arcLen(a, e, E0, E1, n) {
    n = n || 160; const b = a * Math.sqrt(1 - e * e); let s = 0;
    const h = (E1 - E0) / n;
    for (let i = 0; i < n; i++) { const E = E0 + (i + 0.5) * h; s += Math.hypot(a * Math.sin(E), b * Math.cos(E)) * h; }
    return s;
  }

  /* ── formatting ───────────────────────────────────────────────── */
  const UNITS = { au: 'AU', km: 'million km' };
  function fmtNum(v, dp) { return v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  function fmtDist(au, unit, dpAU) {
    if (unit === 'km') { const v = au * KM_PER_AU; return v >= 1000 ? fmtNum(Math.round(v), 0) : v >= 100 ? v.toFixed(1) : v.toFixed(2); }
    if (dpAU != null) return au.toFixed(dpAU);
    return au >= 100 ? au.toFixed(1) : au >= 10 ? au.toFixed(2) : au.toFixed(3);
  }
  function fmtDays(d) { return d >= 1000 ? fmtNum(Math.round(d), 0) : d >= 100 ? d.toFixed(1) : d.toFixed(2); }
  function fmtYears(y) { return y >= 100 ? y.toFixed(1) : y >= 10 ? y.toFixed(2) : y.toFixed(3); }
  function fmtPow(v, sig) {                    // 4.57×10¹⁴ style for big numbers
    if (v === 0) return '0';
    if (Math.abs(v) < 1e6 && Math.abs(v) >= 0.01) return fmtNum(v, v >= 100 ? 0 : v >= 10 ? 1 : 2);
    const ex = Math.floor(Math.log10(Math.abs(v))), m = v / Math.pow(10, ex);
    const sup = String(ex).split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(c)] || '⁻').join('');
    return m.toFixed(sig || 2) + '×10' + sup;
  }

  /* ── drawing ──────────────────────────────────────────────────── */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const skyCache = new Map();
  // Starfield background, cached per size+scale; seeded so exports are repeatable
  function drawSky(g, w, h, s) {
    s = s || 1;
    const key = Math.round(w) + 'x' + Math.round(h) + '@' + s;
    let c = skyCache.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
      const k = c.getContext('2d'); k.setTransform(s, 0, 0, s, 0, 0);
      const bg = k.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.75);
      bg.addColorStop(0, '#222824'); bg.addColorStop(1, '#151917');
      k.fillStyle = bg; k.fillRect(0, 0, w, h);
      const rnd = mulberry32(20261207), n = Math.floor(w * h / 900);
      for (let i = 0; i < n; i++) {
        const x = rnd() * w, y = rnd() * h, r = rnd() * 1.1 + 0.15, a = rnd() * 0.5 + 0.12;
        k.beginPath(); k.arc(x, y, r, 0, TAU); k.fillStyle = `rgba(232,228,217,${a})`; k.fill();
      }
      if (skyCache.size > 12) skyCache.clear();
      skyCache.set(key, c);
    }
    g.drawImage(c, 0, 0, w, h);
  }
  function drawSun(g, x, y, r) {
    const glow = g.createRadialGradient(x, y, 0, x, y, r * 3.4);
    glow.addColorStop(0, 'rgba(255,214,90,0.42)'); glow.addColorStop(0.35, 'rgba(255,196,60,0.14)'); glow.addColorStop(1, 'rgba(255,190,50,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, r * 3.4, 0, TAU); g.fill();
    const core = g.createRadialGradient(x - r * 0.25, y - r * 0.25, 0, x, y, r);
    core.addColorStop(0, '#fffbe6'); core.addColorStop(0.55, '#ffe98a'); core.addColorStop(1, '#ffc93a');
    g.fillStyle = core; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  function shade(hex, v) {
    const n = parseInt(hex.slice(1), 16), c = k => Math.max(0, Math.min(255, ((n >> k) & 255) + v));
    return `rgb(${c(16)},${c(8)},${c(0)})`;
  }
  function drawPlanet(g, x, y, col, r, ring) {
    if (ring) { g.beginPath(); g.arc(x, y, r + 5, 0, TAU); g.strokeStyle = 'rgba(232,228,217,0.85)'; g.lineWidth = 1.6; g.stroke(); }
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r);
    gr.addColorStop(0, shade(col, 70)); gr.addColorStop(0.6, col); gr.addColorStop(1, shade(col, -70));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  function rRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function arrow(g, x1, y1, x2, y2, col, lw, head) {
    const a = Math.atan2(y2 - y1, x2 - x1), hl = head || 9;
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw || 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - Math.cos(a) * hl * 0.6, y2 - Math.sin(a) * hl * 0.6); g.stroke();
    g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - hl * Math.cos(a - 0.42), y2 - hl * Math.sin(a - 0.42));
    g.lineTo(x2 - hl * Math.cos(a + 0.42), y2 - hl * Math.sin(a + 0.42)); g.closePath(); g.fill();
  }

  /* Labels with a dark pill and simple collision avoidance.
     L = labels(g); L.reserve(box); L.put(text, [[x,y,align],...], opts) → box|null */
  function labels(g, BW, BH) {
    const boxes = [];
    const inside = b => BW == null || (b.x1 >= 2 && b.y1 >= 2 && b.x2 <= BW - 2 && b.y2 <= BH - 2);
    const hit = b => boxes.some(r => !(b.x2 <= r.x1 || b.x1 >= r.x2 || b.y2 <= r.y1 || b.y1 >= r.y2));
    function measure(text, x, y, align, o) {
      g.font = (o.bold === false ? '' : '700 ') + (o.size || 15) + 'px "Public Sans", sans-serif';
      const w = g.measureText(text).width, h = (o.size || 15) + 6, px = 5;
      const x1 = align === 'left' ? x - px : align === 'right' ? x - w - px : x - w / 2 - px;
      return { x1, y1: y - h / 2, x2: x1 + w + px * 2, y2: y + h / 2, w, h };
    }
    function draw(text, x, y, align, o, b) {
      if (o.bg !== false) { g.fillStyle = o.bg || 'rgba(21,25,23,0.78)'; rRect(g, b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1, 4); g.fill(); }
      g.fillStyle = o.color || TXT; g.textAlign = align; g.textBaseline = 'middle';
      g.fillText(text, x, y + 0.5);
    }
    return {
      boxes,
      reserve(b) { boxes.push(b); },
      reserveCircle(x, y, r) { boxes.push({ x1: x - r, y1: y - r, x2: x + r, y2: y + r }); },
      hit,
      put(text, cands, o) {
        o = o || {};
        for (let i = 0; i < cands.length; i++) {
          const [x, y, al, must] = cands[i], align = al || 'center', b = measure(text, x, y, align, o);
          if (must || (!hit(b) && inside(b)) || (o.force && i === cands.length - 1)) {
            if (o.leader) {
              const [px, py] = o.leader, qx = Math.max(b.x1, Math.min(b.x2, px)), qy = Math.max(b.y1, Math.min(b.y2, py));
              if (Math.hypot(qx - px, qy - py) > 16) { g.strokeStyle = o.color || TXT; g.globalAlpha = 0.6; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); g.globalAlpha = 1; }
            }
            draw(text, x, y, align, o, b); boxes.push(b); return b;
          }
        }
        return null;
      },
    };
  }

  /* ── readout card: one model → DOM rows and canvas rows ──────────
     items: {kv:label, v, s?, key?} · {tt:title, note?, cols:[…], w:'css grid cols', rows:[[cell…]]}
            cell = string | {t, c (dot color), s (sub)} · {sep:true} · {html:'…'} (DOM only) */
  function cellHTML(c, cls) {
    if (c == null) return `<div class="${cls}"></div>`;
    if (typeof c !== 'object') return `<div class="${cls}">${c}</div>`;
    const dot = c.c ? `<i class="kdot" style="background:${c.c}"></i>` : '';
    return `<div class="${cls}"><b class="kcell">${dot}${c.t}</b>${c.s ? '<span>' + c.s + '</span>' : ''}</div>`;
  }
  function cardHTML(items) {
    return items.map(it => {
      if (it.html) return it.html;
      if (it.sep) return '<div class="ksep"></div>';
      if (it.kv != null) return `<div class="cc-kv"><span class="cc-kv-l">${it.kv}</span><span class="cc-kv-v">${it.v}</span>${it.s ? `<span class="cc-kv-s kv-sub">${it.s}</span>` : ''}</div>`;
      if (it.head != null) return `<div class="cc-kv-tt-h khd"><b>${it.head}</b>${it.note ? '<i>' + it.note + '</i>' : ''}</div>`;
      if (it.grp != null) return `<div class="cc-kv-grp"><div class="cc-kv-h">${it.grp}</div><div class="cc-kv-cols">` +
        it.cells.map(c => `<div><div class="cc-kv-k">${c.c ? `<i class="kdot" style="background:${c.c}"></i>` : ''}${c.k}</div><div class="cc-kv-n">${c.n}</div>${c.s != null ? `<div class="cc-kv-s">${c.s}</div>` : ''}</div>`).join('') + '</div></div>';
      if (it.tt != null) {
        const head = `<div class="cc-kv-tt-h"><b>${it.tt}</b>${it.note ? '<i>' + it.note + '</i>' : ''}</div>`;
        const cells = it.cols.map(c => cellHTML(c, 'cc-kv-th')).join('') +
          it.rows.map(r => r.map((c, j) => cellHTML(c, j === 0 ? 'cc-kv-rh' : 'cc-kv-td')).join('')).join('');
        return head + `<div class="cc-kv-tt" style="grid-template-columns:${it.w}">${cells}</div>`;
      }
      return '';
    }).join('');
  }
  function renderCard(el, items) {
    const html = cardHTML(items);
    if (el.__h !== html) { el.__h = html; el.innerHTML = html; }
  }
  // Canvas version of the card (for whole-tool PNG). Returns height used.
  function drawCard(g, x, y, w, items, src) {
    let yy = y;
    const line = () => { g.strokeStyle = 'rgba(232,228,217,0.14)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); };
    const strip = s => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&divide;/g, '÷').replace(/&times;/g, '×');
    g.textBaseline = 'alphabetic';
    items.forEach(it => {
      if (it.html || it.sep) { if (it.sep) yy += 6; return; }
      if (it.kv != null) {
        g.font = '700 15px "Public Sans", sans-serif'; g.fillStyle = TXT; g.textAlign = 'left';
        const v = strip(it.v); g.font = '700 16px "Courier Prime", monospace'; const vw = g.measureText(v).width;
        g.font = '700 15px "Public Sans", sans-serif';
        const lab = strip(it.kv), words = lab.split(' '), lines = []; let cur = '';
        words.forEach(wd => { const t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width > w - vw - 14 && cur) { lines.push(cur); cur = wd; } else cur = t; });
        lines.push(cur);
        lines.forEach((l, i) => g.fillText(l, x, yy + 20 + i * 19));
        g.font = '700 16px "Courier Prime", monospace'; g.fillStyle = TXT2; g.textAlign = 'right'; g.fillText(v, x + w, yy + 20);
        yy += 10 + lines.length * 19;
        if (it.s) { g.font = '13px "Public Sans", sans-serif'; g.fillStyle = TXT2; g.fillText(strip(it.s), x + w, yy + 12); yy += 17; }
        yy += 4; line();
      } else if (it.head != null) {
        yy += 26; g.font = '700 15px "Public Sans", sans-serif'; g.fillStyle = TXT; g.textAlign = 'left'; g.fillText(strip(it.head), x, yy);
        if (it.note) { g.font = '13px "Courier Prime", monospace'; g.fillStyle = TXT2; g.textAlign = 'right'; g.fillText(strip(it.note), x + w, yy); }
        yy += 8; line();
      } else if (it.grp != null) {
        yy += 22; g.font = '700 15px "Public Sans", sans-serif'; g.fillStyle = TXT; g.textAlign = 'left'; g.fillText(strip(it.grp), x, yy);
        const n = it.cells.length, cw = w / n;
        it.cells.forEach((c, i) => {
          const cx = x + i * cw; let tx = cx;
          if (c.c) { g.fillStyle = c.c; g.beginPath(); g.arc(cx + 5, yy + 16, 4.5, 0, TAU); g.fill(); tx += 14; }
          g.font = '700 14px "Public Sans", sans-serif'; g.fillStyle = TXT; g.fillText(strip(c.k), tx, yy + 21);
          g.font = '700 16px "Courier Prime", monospace'; g.fillStyle = TXT2; g.fillText(strip(c.n), cx, yy + 41);
          if (c.s != null) { g.font = '13px "Public Sans", sans-serif'; g.fillText(strip(c.s), cx, yy + 58); }
        });
        yy += it.cells.some(c => c.s != null) ? 66 : 50; line();
      } else if (it.tt != null) {
        yy += 22; g.font = '700 15px "Public Sans", sans-serif'; g.fillStyle = TXT; g.textAlign = 'left'; g.fillText(strip(it.tt), x, yy);
        if (it.note) { g.font = '13px "Courier Prime", monospace'; g.fillStyle = TXT2; g.textAlign = 'right'; g.fillText(strip(it.note), x + w, yy); }
        yy += 8; line();
        const n = it.cols.length, fr = (it.wf || it.cols.map((_, i) => i === 0 ? 1.4 : 1)), tot = fr.reduce((s, v) => s + v, 0);
        const xs = []; let acc = x; fr.forEach(f => { xs.push(acc); acc += f / tot * w; }); xs.push(x + w);
        const row = (cells, head) => {
          let h = 22;
          cells.forEach((c, j) => {
            const t = c == null ? '' : typeof c === 'object' ? c.t : c, al = j === 0 ? 'left' : 'right';
            const cx = al === 'left' ? xs[j] : xs[j + 1] - 2;
            let tx = cx;
            if (c && typeof c === 'object' && c.c) { g.fillStyle = c.c; g.beginPath(); g.arc(xs[j] + 5, yy + 15, 4.5, 0, TAU); g.fill(); if (al === 'left') tx += 14; }
            g.font = head ? '700 13px "Public Sans", sans-serif' : j === 0 ? '700 14px "Public Sans", sans-serif' : '700 14px "Courier Prime", monospace';
            g.fillStyle = head || j === 0 ? TXT : TXT2; g.textAlign = al; g.fillText(strip(t), tx, yy + 19);
            if (c && typeof c === 'object' && c.s) { g.font = '12px "Public Sans", sans-serif'; g.fillText(strip(c.s), tx, yy + 34); h = 38; }
          });
          yy += h; line();
        };
        row(it.cols, true); it.rows.forEach(r => row(r, false));
      }
    });
    if (src) {
      yy += 24; g.font = '13px "Public Sans", sans-serif'; g.fillStyle = TXT3; g.textAlign = 'left';
      const words = strip(src).split(' '); let cur = '';
      words.forEach(wd => { const t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width > w && cur) { g.fillText(cur, x, yy); yy += 18; cur = wd; } else cur = t; });
      g.fillText(cur, x, yy); yy += 18;
    }
    return yy - y;
  }

  /* ── export ───────────────────────────────────────────────────── */
  const yieldUI = () => new Promise(r => setTimeout(r, 0));
  function fmtMB(b) { return b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB'; }
  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function saveCanvas(c, name) { return new Promise(res => c.toBlob(b => { saveBlob(b, name); res(b); }, 'image/png')); }

  // Header / footer frame around a rendered scene: logical LW×LH, drawn at scale s
  function frame(g, LW, LH, s, title, stamp, foot) {
    g.setTransform(s, 0, 0, s, 0, 0);
    g.fillStyle = BG; g.fillRect(0, 0, LW, LH);
    g.fillStyle = ACCENT; g.fillRect(0, 0, LW, 3);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = TXT; g.font = '700 20px "Zilla Slab", serif'; g.fillText(title, 18, 28);
    g.fillStyle = TXT2; g.font = '14px "Public Sans", sans-serif'; g.fillText(stamp || '', 18, 46);
    g.fillStyle = TXT3; g.font = '13px "Courier Prime", monospace'; g.textAlign = 'right'; g.fillText('contextclimate.io', LW - 18, 28);
    if (foot) { g.textAlign = 'left'; g.font = '12px "Courier Prime", monospace'; g.fillText(foot, 18, LH - 8); }
    g.fillStyle = ACCENT; g.fillRect(0, LH - 2, LW, 2);
    return { x: 0, y: 54, w: LW, h: LH - 54 - (foot ? 22 : 4) };
  }

  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function medianCutPalette(hist, maxColors) {
    const all = []; for (let i = 0; i < 32768; i++) if (hist[i]) all.push(i);
    const ch = (b, a) => a === 0 ? (b >> 10) & 31 : a === 1 ? (b >> 5) & 31 : b & 31;
    function stats(bins) {
      let mn = [31, 31, 31], mx = [0, 0, 0], cnt = 0;
      for (const b of bins) { for (let a = 0; a < 3; a++) { const v = ch(b, a); if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; } cnt += hist[b]; }
      const rng = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
      const axis = rng[0] >= rng[1] && rng[0] >= rng[2] ? 0 : rng[1] >= rng[2] ? 1 : 2;
      return { bins, cnt, axis, range: rng[axis], score: rng[axis] * Math.cbrt(cnt) };
    }
    const boxes = [stats(all)];
    while (boxes.length < maxColors) {
      let bi = -1, best = 0;
      boxes.forEach((b, i) => { if (b.range > 0 && b.bins.length > 1 && b.score > best) { best = b.score; bi = i; } });
      if (bi < 0) break;
      const bx = boxes[bi], a = bx.axis, sorted = bx.bins.slice().sort((p, q) => ch(p, a) - ch(q, a));
      let acc = 0, cut = 1; const half = bx.cnt / 2;
      for (let i = 0; i < sorted.length - 1; i++) { acc += hist[sorted[i]]; cut = i + 1; if (acc >= half) break; }
      while (cut < sorted.length && ch(sorted[cut], a) === ch(sorted[cut - 1], a)) cut++;
      if (cut >= sorted.length) { cut = 1; while (cut < sorted.length && ch(sorted[cut], a) === ch(sorted[0], a)) cut++; }
      if (cut >= sorted.length) { bx.range = 0; continue; }
      boxes.splice(bi, 1, stats(sorted.slice(0, cut)), stats(sorted.slice(cut)));
    }
    return boxes.map(bx => {
      let r = 0, g = 0, b = 0, n = 0;
      for (const k of bx.bins) { const w = hist[k]; r += (((k >> 10) & 31) * 8 + 4) * w; g += (((k >> 5) & 31) * 8 + 4) * w; b += ((k & 31) * 8 + 4) * w; n += w; }
      return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    });
  }
  function buildLUT(pal) {
    const lut = new Uint8Array(32768);
    for (let k = 0; k < 32768; k++) {
      const r = ((k >> 10) & 31) * 8 + 4, g = ((k >> 5) & 31) * 8 + 4, b = (k & 31) * 8 + 4;
      let bi = 0, bd = 1e18;
      for (let i = 0; i < pal.length; i++) { const dr = r - pal[i][0], dg = g - pal[i][1], db = b - pal[i][2]; const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db; if (d < bd) { bd = d; bi = i; } }
      lut[k] = bi;
    }
    return lut;
  }
  function quantize(rgba, w, h, lut, out) {
    for (let y = 0; y < h; y++) {
      const row = (y & 3) * 4;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, j = i * 4, o = (BAYER4[row + (x & 3)] - 7.5) * 0.5;
        let r = rgba[j] + o, g = rgba[j + 1] + o, b = rgba[j + 2] + o;
        r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
        out[i] = lut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
      }
    }
  }
  class ByteBuf {
    constructor(n) { this.a = new Uint8Array(n || 1 << 20); this.n = 0; }
    grow(k) { if (this.n + k > this.a.length) { let m = this.a.length * 2; while (m < this.n + k) m *= 2; const b = new Uint8Array(m); b.set(this.a.subarray(0, this.n)); this.a = b; } }
    byte(v) { this.grow(1); this.a[this.n++] = v; }
    u16(v) { this.byte(v & 255); this.byte((v >> 8) & 255); }
    bytes(arr) { this.grow(arr.length); this.a.set(arr, this.n); this.n += arr.length; }
    str(s) { for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); }
    out() { return this.a.subarray(0, this.n); }
  }
  function lzw(idx, minCode, buf) {
    const clear = 1 << minCode, eoi = clear + 1;
    let codeSize = minCode + 1, next = eoi + 1, dict = new Map();
    const bytes = new ByteBuf(Math.max(1024, idx.length >> 1));
    let acc = 0, bits = 0;
    const emit = (code, size) => { acc |= code << bits; bits += size; while (bits >= 8) { bytes.byte(acc & 255); acc >>>= 8; bits -= 8; } };
    emit(clear, codeSize);
    let cur = idx[0];
    for (let i = 1; i < idx.length; i++) {
      const k = idx[i], key = (cur << 8) | k, hitv = dict.get(key);
      if (hitv !== undefined) { cur = hitv; continue; }
      emit(cur, codeSize);
      if (next === 4096) { emit(clear, codeSize); dict = new Map(); next = eoi + 1; codeSize = minCode + 1; }
      else { if (next >= (1 << codeSize)) codeSize++; dict.set(key, next); next++; }
      cur = k;
    }
    emit(cur, codeSize); emit(eoi, codeSize);
    if (bits > 0) bytes.byte(acc & 255);
    const data = bytes.out();
    buf.byte(minCode);
    for (let p = 0; p < data.length; p += 255) { const n = Math.min(255, data.length - p); buf.byte(n); buf.bytes(data.subarray(p, p + n)); }
    buf.byte(0);
  }
  // render(k) must draw frame k into canvas c (w×h device px) and return its 2d context
  async function encodeGIF(c, N, delays, render, progress) {
    const w = c.width, h = c.height;
    const hist = new Uint32Array(32768);
    for (let k = 0; k < N; k += Math.max(1, Math.floor(N / 20))) {
      const g = render(k); const d = g.getImageData(0, 0, w, h).data;
      for (let j = 0; j < d.length; j += 8) hist[((d[j] >> 3) << 10) | ((d[j + 1] >> 3) << 5) | (d[j + 2] >> 3)]++;
      progress && progress('GIF palette ' + Math.round(k / N * 100) + '%'); await yieldUI();
    }
    const pal = medianCutPalette(hist, 255), lut = buildLUT(pal);
    const buf = new ByteBuf(1 << 21);
    buf.str('GIF89a'); buf.u16(w); buf.u16(h); buf.byte(0xF7); buf.byte(0); buf.byte(0);
    for (let i = 0; i < 256; i++) { const q = pal[i] || [0, 0, 0]; buf.byte(q[0]); buf.byte(q[1]); buf.byte(q[2]); }
    buf.byte(0x21); buf.byte(0xFF); buf.byte(11); buf.str('NETSCAPE2.0'); buf.byte(3); buf.byte(1); buf.u16(0); buf.byte(0);
    let prev = null, cur = new Uint8Array(w * h);
    for (let k = 0; k < N; k++) {
      const g = render(k);
      quantize(g.getImageData(0, 0, w, h).data, w, h, lut, cur);
      let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1, sub = cur;
      if (prev) {
        x0 = w; y0 = h; x1 = -1; y1 = -1;
        for (let y = 0; y < h; y++) { const r = y * w; for (let x = 0; x < w; x++) { if (cur[r + x] !== prev[r + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } }
        if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
        const sw = x1 - x0 + 1, sh = y1 - y0 + 1; sub = new Uint8Array(sw * sh);
        for (let y = 0; y < sh; y++) { const r = (y + y0) * w; for (let x = 0; x < sw; x++) { const i = r + x + x0; sub[y * sw + x] = cur[i] === prev[i] ? 255 : cur[i]; } }
      }
      const dl = typeof delays === 'function' ? delays(k) : delays;
      buf.byte(0x21); buf.byte(0xF9); buf.byte(4); buf.byte((1 << 2) | 1); buf.u16(dl); buf.byte(255); buf.byte(0);
      buf.byte(0x2C); buf.u16(x0); buf.u16(y0); buf.u16(x1 - x0 + 1); buf.u16(y1 - y0 + 1); buf.byte(0);
      lzw(sub, 8, buf);
      const t = prev; prev = cur; cur = t || new Uint8Array(w * h);
      if (k % 4 === 3) { progress && progress('GIF ' + (k + 1) + '/' + N); await yieldUI(); }
    }
    buf.byte(0x3B);
    return new Blob([buf.out()], { type: 'image/gif' });
  }
  async function encodeMP4(c, N, fps, render, progress) {
    if (!('VideoEncoder' in window) || !window.Mp4Muxer) throw new Error('MP4 needs Chrome');
    const OW = c.width, OH = c.height;
    const CANDS = [{ codec: 'avc1.640028', mux: 'avc' }, { codec: 'avc1.4d0028', mux: 'avc' }, { codec: 'avc1.42e028', mux: 'avc' }, { codec: 'vp09.00.40.08', mux: 'vp9' }];
    let pick = null;
    for (const q of CANDS) {
      const cfg = { codec: q.codec, width: OW, height: OH, bitrate: 8000000, framerate: fps };
      if (q.mux === 'avc') cfg.avc = { format: 'avc' };
      try { const sup = await VideoEncoder.isConfigSupported(cfg); if (sup.supported) { pick = { cfg, mux: q.mux }; break; } } catch (_) {}
    }
    if (!pick) throw new Error('No video codec');
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: pick.mux, width: OW, height: OH, frameRate: fps }, fastStart: 'in-memory' });
    let err = null;
    const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: e => { err = e; } });
    enc.configure(pick.cfg);
    const dur = 1e6 / fps;
    for (let k = 0; k < N; k++) {
      if (err) throw err;
      render(k);
      const vf = new VideoFrame(c, { timestamp: Math.round(k * dur), duration: Math.round(dur) });
      enc.encode(vf, { keyFrame: k % 60 === 0 }); vf.close();
      while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 4));
      if (k % 4 === 3) { progress && progress('MP4 ' + (k + 1) + '/' + N); await yieldUI(); }
    }
    progress && progress('MP4 finishing…');
    await enc.flush(); if (err) throw err; enc.close(); muxer.finalize();
    return new Blob([muxer.target.buffer], { type: 'video/mp4' });
  }

  /* Export menu in the header. items: [{key,label,size,run:async(status)=>blob|void, enabled?:()=>bool}|'hr'] */
  function exportMenu(host, items, statusEl) {
    host.innerHTML = '<button class="cc-btn kx-btn" aria-haspopup="true" aria-expanded="false">&#8681; Export</button><div class="kx-menu" role="menu"></div>';
    const btn = host.firstChild, menu = host.lastChild;
    let busy = false;
    const status = t => { statusEl.textContent = t || ''; };
    function build() {
      menu.innerHTML = '';
      items.forEach(it => {
        if (it === 'hr') { menu.appendChild(document.createElement('hr')); return; }
        const b = document.createElement('button');
        b.innerHTML = it.label + (it.size ? ' <span>' + it.size + '</span>' : '');
        b.disabled = it.enabled ? !it.enabled() : false;
        b.onclick = async () => {
          close(); if (busy) return; busy = true; btn.disabled = true; status(it.label.replace(/<[^>]+>/g, '') + ' …');
          try { const blob = await it.run(status); status(blob ? '✓ ' + fmtMB(blob.size) : '✓'); }
          catch (e) { console.error(e); status(String(e && e.message || '').includes('Chrome') ? 'MP4 needs Chrome' : 'Export failed'); }
          busy = false; btn.disabled = false; setTimeout(() => { if (!busy) status(''); }, 2600);
        };
        menu.appendChild(b);
      });
    }
    function close() { menu.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    btn.onclick = e => { e.stopPropagation(); if (menu.classList.contains('open')) close(); else { build(); menu.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); } };
    document.addEventListener('click', e => { if (!host.contains(e.target)) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    return { status, isBusy: () => busy };
  }

  /* ── shell helpers ────────────────────────────────────────────── */
  function routeHref(route) { let hash = false; try { hash = (window.top.location.hash || '').startsWith('#/'); } catch (e) {} return (hash ? '/#' : '') + route; }
  const SERIES = [
    { t: "Kepler's First Law", s: 'First Law', r: '/earthandspace/kepler-law1-ellipses' },
    { t: "Kepler's Second Law", s: 'Second Law', r: '/earthandspace/kepler-law2-areas' },
    { t: "Kepler's Third Law", s: 'Third Law', r: '/earthandspace/kepler-law3-periods' },
  ];
  function seriesLinks(host, i) {
    const p = SERIES[i - 1], n = SERIES[i + 1];
    host.style.display = 'inline-flex'; host.style.gap = '8px';
    host.innerHTML = (p ? `<a class="cc-btn kx-link" target="_top" href="${routeHref(p.r)}" title="${p.t}">&larr; <span class="nm">${p.t}</span><span class="sh">${p.s}</span></a>` : '') +
      (n ? `<a class="cc-btn kx-link" target="_top" href="${routeHref(n.r)}" title="${n.t}"><span class="nm">${n.t}</span><span class="sh">${n.s}</span> &rarr;</a>` : '');
  }
  function params() {
    const p = new URLSearchParams(location.search);
    try { const h = window.top.location.hash || window.top.location.search || '', i = h.indexOf('?'); if (i >= 0) new URLSearchParams(h.slice(i + 1)).forEach((v, k) => { if (!p.has(k)) p.set(k, v); }); } catch (e) {}
    return p;
  }
  // segmented control: host element with buttons carrying data-v; onPick(v)
  function seg(host, opts, value, onPick, cls) {
    host.classList.add(cls || 'kseg');
    host.innerHTML = opts.map(o => `<button data-v="${o.v}"${o.title ? ` title="${o.title}"` : ''}>${o.html || o.t}</button>`).join('');
    const set = v => host.querySelectorAll('button').forEach(b => b.classList.toggle('is-active', b.dataset.v === String(v)));
    host.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; set(b.dataset.v); onPick(b.dataset.v); };
    set(value);
    return { set };
  }
  function chip(el, on) { el.classList.toggle('is-active', !!on); el.setAttribute('aria-pressed', on ? 'true' : 'false'); }

  const CSS = `
:root { --tool-accent: var(--accent-earth); --cc-card-width: 312px; }
.cc-app-top { gap: 16px; }
.cc-app-title { font-size: 25px; }
.ktabs .cc-segmented-btn { font-size: 13px; padding: 10px 20px; }
.kx-link { padding: 6px 12px; font-size: 14px; font-weight: 700; text-decoration: none; color: var(--tool-accent); border-color: rgba(60,163,174,.55); }
.kx-link:hover { color: var(--color-text-primary); }
.kx-link .sh { display: none; }
.kx-wrap { position: relative; }
.kx-btn { padding: 6px 14px; font-size: 14px; font-family: var(--font-mono); }
.kx-btn:disabled { opacity: .5; }
.kx-menu { display: none; position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; min-width: 270px; background: var(--color-surface-2);
  border: 1px solid var(--color-border-hover); border-radius: 6px; padding: 5px; box-shadow: 0 10px 30px rgba(0,0,0,.45); }
.kx-menu.open { display: block; }
.kx-menu button { display: flex; justify-content: space-between; gap: 14px; width: 100%; background: none; border: 0; border-radius: 4px; padding: 8px 10px;
  color: var(--color-text-primary); font: 600 14px var(--font-body); cursor: pointer; text-align: left; }
.kx-menu button span { font: 13px var(--font-mono); color: var(--color-text-secondary); }
.kx-menu button:hover:not(:disabled) { background: rgba(60,163,174,.16); }
.kx-menu button:disabled { opacity: .4; cursor: default; }
.kx-menu hr { border: 0; border-top: 1px solid var(--color-border); margin: 4px 2px; }
.kx-status { font: 13px var(--font-mono); color: var(--color-text-secondary); white-space: nowrap; }
.cc-scene-stage canvas.kcv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
.cc-scene-head { min-height: 50px; }
.kseg { display: inline-flex; border: 1px solid var(--color-border-hover); border-radius: 6px; overflow: hidden; background: rgba(21,25,23,.72); }
.kseg button { background: none; border: 0; border-right: 1px solid var(--color-border); color: var(--color-text-secondary); font: 600 14px var(--font-body);
  padding: 6px 13px; cursor: pointer; white-space: nowrap; }
.kseg button:last-child { border-right: 0; }
.kseg button.is-active { background: var(--tool-accent); color: var(--color-bg); font-weight: 700; }
.kseg button:not(.is-active):hover { color: var(--color-text-primary); background: rgba(232,228,217,.06); }
.kchip { display: inline-flex; align-items: center; gap: 7px; background: rgba(21,25,23,.72); border: 1px solid var(--color-border-hover); border-radius: 6px;
  color: var(--color-text-secondary); font: 600 14px var(--font-body); padding: 6px 11px; cursor: pointer; white-space: nowrap; }
.kchip::before { content: ''; width: 10px; height: 10px; border-radius: 3px; border: 1.5px solid var(--dot, var(--tool-accent)); flex: none; }
.kchip.is-active { color: var(--color-text-primary); border-color: var(--dot, var(--tool-accent)); background: rgba(60,163,174,.10); }
.kchip.is-active::before { background: var(--dot, var(--tool-accent)); }
.kchip:hover { color: var(--color-text-primary); }
.khead-l { font: 700 14px var(--font-body); color: var(--color-text-secondary); }
.kspacer { flex: 1; }
.kov { position: absolute; display: flex; gap: 6px; flex-wrap: wrap; z-index: 3; pointer-events: none; }
.kov > * { pointer-events: auto; }
.kov-tl { top: 10px; left: 10px; } .kov-tr { top: 10px; right: 10px; justify-content: flex-end; }
.kov-bl { bottom: 10px; left: 12px; } .kov-br { bottom: 10px; right: 12px; }
.khint { font: 14px var(--font-body); color: rgba(232,228,217,.72); background: rgba(21,25,23,.6); padding: 3px 8px; border-radius: 4px; pointer-events: none; }
.khint b { color: var(--color-text-primary); }
.kplay { background: var(--tool-accent); border: 1px solid var(--tool-accent); color: var(--color-bg); font: 700 16px var(--font-body); border-radius: 6px;
  padding: 9px 16px; cursor: pointer; white-space: nowrap; min-width: 104px; }
.kplay:hover { filter: brightness(1.1); }
.ksnaps { display: flex; gap: 6px; flex-wrap: nowrap; min-width: 0; }
.ksnap { display: flex; flex-direction: column; align-items: flex-start; background: var(--color-surface-2); border: 1px solid var(--color-border-hover);
  border-radius: 6px; padding: 4px 10px 3px; cursor: pointer; color: var(--color-text-primary); font: 700 14px var(--font-body); line-height: 1.2; white-space: nowrap; }
.ksnap small { font: 700 12.5px var(--font-mono); color: var(--color-text-secondary); }
.ksnap.is-active { border-color: var(--tool-accent); background: rgba(60,163,174,.16); }
.ksnap:hover { border-color: var(--tool-accent); }
.kslider { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 140px; }
.kslider label { font: 700 14px var(--font-body); color: var(--color-text-primary); white-space: nowrap; }
.kslider b { font: 700 17px var(--font-mono); color: var(--tool-accent); min-width: 52px; text-align: right; }
.kslider input { flex: 1; min-width: 60px; accent-color: var(--tool-accent); }
.kmini { background: none; border: 1px solid var(--color-border-hover); border-radius: 6px; color: var(--color-text-secondary); font: 600 13.5px var(--font-body);
  padding: 6px 10px; cursor: pointer; white-space: nowrap; }
.kmini:hover { color: var(--color-text-primary); border-color: var(--tool-accent); }
.kcard-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 8px; border-bottom: 1px solid var(--color-border); }
.kcard-top .cc-kv-l { white-space: nowrap; }
.kunit button { padding: 4px 10px; font-size: 13.5px; }
.kpre { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 4px; padding: 6px 0 7px; border-bottom: 1px solid var(--color-border); }
.kpre button { display: flex; flex-direction: column; align-items: flex-start; gap: 0; background: var(--color-surface-2); border: 1px solid var(--color-border);
  border-radius: 5px; padding: 3px 7px 2px; cursor: pointer; color: var(--color-text-primary); font: 700 13.5px var(--font-body); line-height: 1.2; min-width: 0; }
.kpre button span { display: flex; align-items: center; gap: 5px; white-space: nowrap; }
.kpre button span i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.kpre button small { font: 700 12.5px var(--font-mono); color: var(--color-text-secondary); padding-left: 13px; }
.kpre button.is-active { border-color: var(--tool-accent); background: rgba(60,163,174,.18); }
.kpre button:hover { border-color: var(--color-border-hover); }
.kpre button.ext small { color: var(--color-text-muted); }
.kpre.names button { padding: 5px 7px; }
.kdot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; }
.cc-kv-td .kdot { margin-right: 4px; }
.kcell { font-weight: inherit; white-space: nowrap; }
.cc-kv-k .kdot { margin-right: 5px; }
.cc-kv .kv-sub { grid-column: 1 / -1; text-align: right; margin-top: -1px; }
.ksep { height: 4px; }
.khd { margin-top: 8px; border-bottom: 1px solid var(--color-border); }
.khd i { font-size: 14px; }
.khd + .cc-kv .cc-kv-l, .khd ~ .cc-kv .cc-kv-l { font-weight: 700; }
.cc-card-src { font-size: 13px; }
@media (max-height: 780px) {
  .cc-app { padding: 8px 10px 10px; gap: 8px; }
  .cc-app-top { min-height: 38px; }
  .cc-scene-head { min-height: 44px; padding: 6px 12px; }
  .cc-scene-bar { min-height: 50px; padding: 6px 10px; }
  .kplay { padding: 7px 14px; font-size: 15px; }
  .kpre button { padding: 2px 7px 1px; }
}
@media (max-height: 640px) {
  .cc-card { padding: 8px 14px; }
  .kpre { gap: 3px; padding: 3px 0 5px; }
  .kpre button { padding: 2px 6px 1px; }
  .kpre.names button { padding: 3px 6px; }
  .kpre button small { display: none; }
  .cc-kv { padding: 4px 0 3px; }
  .cc-kv-tt > div { padding: 1px 0; }
  .cc-kv-tt-h { margin-top: 6px; padding-bottom: 3px; }
  .khd { margin-top: 3px; }
  .cc-card-src { padding-top: 6px; }
}
@media (max-width: 1280px) {
  :root { --cc-card-width: 290px; }
  .ktabs .cc-segmented-btn { padding: 10px 14px; letter-spacing: .06em; }
  .kx-link .nm { display: none; }
  .kx-link .sh { display: inline; }
}
@media (max-width: 1180px) {
  .cc-app-title { font-size: 22px; }
  .kseg button, .kchip { padding: 5px 9px; font-size: 13.5px; }
}
`;
  function injectCSS() { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

  return {
    KM_PER_AU, DAYS_PER_Y, V1, TAU, ACCENT, BG, SURF, SURF2, TXT, TXT2, TXT3, BODIES, body, UNITS,
    kepler, keplerU, MfromE, nuFromE, EfromNu, rAU, speed, periodY, perimeter, arcLen,
    fmtNum, fmtDist, fmtDays, fmtYears, fmtPow, mulberry32, drawSky, drawSun, drawPlanet, shade, rRect, arrow, labels,
    cardHTML, renderCard, drawCard, yieldUI, fmtMB, saveBlob, saveCanvas, frame, encodeGIF, encodeMP4, exportMenu,
    routeHref, seriesLinks, params, seg, chip, injectCSS,
  };
})();

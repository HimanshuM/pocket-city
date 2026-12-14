/* ---------- new world arrays ---------- */
import {clamp} from './util.js';
import {NW} from './nwplan.js';
import {BM,bmX,bmZ} from './index.js';  // (files loaded later: index.js runs every module in order)
// The new world's land as whole-world arrays (docs/new-world-build.md, step G3), worked out once at boot in the new
// world (nwBuild, a boot step) by the map page's own code (js/nwrelief.js), so the game's land is the map's. A point
// every 1000/NW.S m (31.25 m), NW.W x NW.H of them over the whole 64 x 48 km world, point (i, j) at map km
// ((i + 0.5) / S, (j + 0.5) / S). Kept (NWW): dist (signed distance to the coast, m, + on land; exact to the coast
// line near it: nwDist), hgt (m over the sea, 0 at sea), col (colour before light, r g b), cls (what covers it:
// NW.COVER[cls], 255 water), flags (NW.FLAG bits: warm, arid, farm, beach, snow, rock, lake), urb, down, dock (how
// built up, downtown, docks: 0..255), flat (made flat: floors, lakes, towns), lake, river (masks 0..255).
// Lookups in world metres, read smoothly, wrapping with the world: nwDist, nwHeight (bicubic), nwColor, nwCover,
// nwFlags, nwBuilt, nwAt (all of it, for the console). The big map draws them (nwOnMap, nwOverlay(on)).

const NWW={ready:false,overlay:true,img:null};
const nwTick=()=>new Promise(r=>setTimeout(r,0));
// the boot step (new world only): the arrays from the browser's store if they were made from this very plan and code
// (step G5), else the relief, then the distance to the coast, and they're stored for next time
const NW_KEEP=['dist','hgt','col','cls','flags','urb','down','dock','flat','lake','river','Fq','segs','AREA'];
async function nwBuild(){const t0=performance.now(),hash=nwHash();
  const got=await nwStoreGet().catch(()=>null);
  if(got&&got.hash===hash&&got.v===NW_STORE_V){Object.assign(NWW,got.data,{W:NW.W,H:NW.H,S:NW.S,ready:true,from:'store',hash,ms:{store:Math.round(performance.now()-t0)}});nwBytes();return;}
  const R=await NW.relief(nwTick),t1=performance.now();await nwTick();
  const dist=NW.coast(R),t2=performance.now();R.canvas.width=1;  // (the map page's picture: the big map draws its own from the arrays)
  Object.assign(NWW,{W:NW.W,H:NW.H,S:NW.S,dist,hgt:R.hgt,col:R.col,cls:R.cls,flags:R.flags,urb:R.urb,down:R.down,dock:R.dock,flat:R.flat,
    lake:R.lake,river:R.river,segs:R.coastSegs,Fq:R.Fq,AREA:R.AREA,ready:true,from:'made',hash,ms:{relief:Math.round(t1-t0),coast:Math.round(t2-t1)}});
  nwBytes();
  // (copying them out happens now, writing them to disk after: a fraction of a second, only when they've been made)
  const data={};for(const k of NW_KEEP)data[k]=NWW[k];const t3=performance.now();
  NWW.saved=await nwStorePut({v:NW_STORE_V,hash,data}).then(()=>true,()=>false);NWW.ms.store=Math.round(performance.now()-t3);}
function nwBytes(){NWW.bytes=['dist','hgt','col','cls','flags','urb','down','dock','flat','lake','river','Fq'].reduce((a,k)=>a+NWW[k].byteLength,0)+NWW.segs.segs.byteLength+NWW.segs.head.byteLength+NWW.segs.next.byteLength;}

/* the browser's store (IndexedDB): one record, the arrays and the fingerprint of what made them */
const NW_DB='pocketCity.newWorld',NW_STORE_V=1;
// a fingerprint of the plan and the code that turns it into land: every list in NW and every function's source
// (so changing a town's place or the relief's noise makes the store out of date, and the arrays are made again)
function nwHash(){let a=0x811c9dc5,b=0x01000193^NW_STORE_V;
  const eat=t=>{for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,0x5bd1e995)^(b>>>15);}};
  for(const k of Object.keys(NW).sort()){const v=NW[k];eat(k);eat(typeof v==='function'?String(v):JSON.stringify(v)||'');}
  return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');}
function nwStoreOpen(){return new Promise((res,rej)=>{if(typeof indexedDB==='undefined')return rej(new Error('no IndexedDB'));
  const r=indexedDB.open(NW_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('arrays');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('blocked'));});}
async function nwStoreGet(){const db=await nwStoreOpen();
  return new Promise((res,rej)=>{const q=db.transaction('arrays','readonly').objectStore('arrays').get('world');q.onsuccess=()=>{db.close();res(q.result||null);};q.onerror=()=>{db.close();rej(q.error);};});}
async function nwStorePut(rec){const db=await nwStoreOpen();
  return new Promise((res,rej)=>{const t=db.transaction('arrays','readwrite');t.objectStore('arrays').put(rec,'world');t.oncomplete=()=>{db.close();res();};t.onerror=t.onabort=()=>{db.close();rej(t.error);};});}
// forget the stored arrays (console: nwForget(); the next start of the new world makes them again)
function nwForget(){return nwStoreOpen().then(db=>new Promise(res=>{const t=db.transaction('arrays','readwrite');t.objectStore('arrays').delete('world');t.oncomplete=()=>{db.close();res('forgotten');};}));}

// world metres -> the arrays' points (fractional, wrapped)
const _nwp=[0,0];
function nwP(x,z){const W=NWW.W,H=NWW.H;let fx=(x/1000+NW.MX0)*NW.S-0.5,fy=(z/1000+NW.MY0)*NW.S-0.5;
  fx=((fx%W)+W)%W;fy=((fy%H)+H)%H;_nwp[0]=fx;_nwp[1]=fy;return _nwp;}
// read an array smoothly (between its four nearest points); stride and offset for interleaved colours
function nwBil(A,x,z,st=1,o=0){const W=NWW.W,H=NWW.H,[fx,fy]=nwP(x,z),ix=Math.floor(fx),iy=Math.floor(fy),u=fx-ix,v=fy-iy,
    ix1=(ix+1)%W,iy1=(iy+1)%H,a=A[(iy*W+ix)*st+o],b=A[(iy*W+ix1)*st+o],c=A[(iy1*W+ix)*st+o],d=A[(iy1*W+ix1)*st+o];
  return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v;}
const nwNear=(x,z)=>{const [fx,fy]=nwP(x,z);return (Math.round(fy)%NWW.H)*NWW.W+Math.round(fx)%NWW.W;};
// the signed distance to the coast (m, + inland): within NW_NEAR of the shore measured exactly to the coast line (its
// pieces, NW.segDist; which side from the land field Fq), blended into the stored distance over the next NW_BLEND m
const NW_NEAR=180,NW_BLEND=70;
function nwDist(x,z){if(!NWW.ready)return -1e4;const d=nwBil(NWW.dist,x,z),a=Math.abs(d);if(a>=NW_NEAR+NW_BLEND)return d;
  const M=1000/NW.S,[fx,fy]=nwP(x,z),e=NW.segDist(NWW.segs,fx,fy,(NW_NEAR+NW_BLEND)/M+2);if(e<0)return d;
  const ex=(nwBil(NWW.Fq,x,z)>0?e:-e)*M,w=clamp((a-NW_NEAR)/NW_BLEND,0,1);return ex+(d-ex)*w;}
// the height of the land (m over the sea): bicubic (Catmull-Rom), so slopes are smooth between the points
function nwHeight(x,z){if(!NWW.ready)return 0;const W=NWW.W,H=NWW.H,A=NWW.hgt,[fx,fy]=nwP(x,z),ix=Math.floor(fx),iy=Math.floor(fy),u=fx-ix,v=fy-iy;
  const cr=(p0,p1,p2,p3,t)=>p1+0.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)));
  const row=j=>{const r=((iy+j)%H+H)%H*W,c=i=>A[r+((ix+i)%W+W)%W];return cr(c(-1),c(0),c(1),c(2),u);};
  return cr(row(-1),row(0),row(1),row(2),v);}
// the colour of the ground before light [r, g, b] (0..255); what covers it; its flags (NW.FLAG)
const nwColor=(x,z)=>NWW.ready?[0,1,2].map(o=>nwBil(NWW.col,x,z,3,o)):[60,120,170];
const nwCover=(x,z)=>{if(!NWW.ready)return 'water';const c=NWW.cls[nwNear(x,z)];return c===255?'water':NW.COVER[c];};
const nwFlags=(x,z)=>NWW.ready?NWW.flags[nwNear(x,z)]:0;
// how built up (0..1): the town or city, its downtown, its docks
const nwBuilt=(x,z)=>NWW.ready?{urban:nwBil(NWW.urb,x,z)/255,downtown:nwBil(NWW.down,x,z)/255,docks:nwBil(NWW.dock,x,z)/255}:{urban:0,downtown:0,docks:0};
// everything at a point (for the console and checks)
function nwAt(x,z){if(!NWW.ready)return null;const f=nwFlags(x,z);
  return {dist:+nwDist(x,z).toFixed(1),height:+nwHeight(x,z).toFixed(1),cover:nwCover(x,z),color:nwColor(x,z).map(Math.round),...nwBuilt(x,z),
    flat:+(nwBil(NWW.flat,x,z)/255).toFixed(2),lake:+(nwBil(NWW.lake,x,z)/255).toFixed(2),river:+(nwBil(NWW.river,x,z)/255).toFixed(2),
    flags:Object.keys(NW.FLAG).filter(k=>f&NW.FLAG[k])};}

/* the big map: the land as the arrays have it (a debug view, on by default in the new world) */
// a picture a point a pixel: the colour, lit from the north-west by the height's slope (as the map page does), the coast dark
function nwMapImage(){if(NWW.img)return NWW.img;const W=NWW.W,H=NWW.H,{dist,hgt,col}=NWW,c=document.createElement('canvas');c.width=W;c.height=H;
  const g=c.getContext('2d'),img=g.createImageData(W,H),px=img.data,Lx=-0.55,Ly=-0.62,Lz=0.56,EX=1.9/(2*1000/NW.S);
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){const o=i*4,on=dist[i]>0;let sh=1;
    if(on){const h=hgt[i],L=x>0&&dist[i-1]>0?hgt[i-1]:0,R=x<W-1&&dist[i+1]>0?hgt[i+1]:0,U=y>0&&dist[i-W]>0?hgt[i-W]:0,D=y<H-1&&dist[i+W]>0?hgt[i+W]:0;
      const sx=((x<W-1?R:h)-(x>0?L:h))*EX,sy=((y<H-1?D:h)-(y>0?U:h))*EX;sh=clamp((-sx*Lx-sy*Ly+Lz)/Math.hypot(sx,sy,1)/Lz,0.42,1.38);}
    else if(dist[i]>-40)sh=0.6;  // (the coast)
    px[o]=clamp(col[i*3]*sh,0,255);px[o+1]=clamp(col[i*3+1]*sh,0,255);px[o+2]=clamp(col[i*3+2]*sh,0,255);px[o+3]=255;}
  g.putImageData(img,0,0);return NWW.img=c;}
// drawn under everything else on the big map (js/worldmap.js), in each copy of the world in view
function nwOnMap(g,ox,oz,s){if(!NWW.ready||!NWW.overlay)return;g.imageSmoothingEnabled=s*1000/NW.S<3;
  g.drawImage(nwMapImage(),bmX(-NW.MX0*1000+ox),bmZ(-NW.MY0*1000+oz),NW.KW*1000*s,NW.KH*1000*s);g.imageSmoothingEnabled=true;}
function nwOverlay(on=!NWW.overlay){NWW.overlay=!!on;BM.dirty=true;return NWW.overlay;}

export {NWW,nwTick,NW_KEEP,nwBuild,nwBytes,NW_DB,NW_STORE_V,nwHash,nwStoreOpen,nwStoreGet,nwStorePut,nwForget,nwP,nwBil,nwNear,nwDist,nwHeight,nwColor,nwCover,nwFlags,nwBuilt,nwAt,nwMapImage,nwOnMap,
  nwOverlay,_nwp,NW_NEAR,NW_BLEND};

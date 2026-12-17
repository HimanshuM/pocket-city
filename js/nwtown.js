/* ---------- new world towns ---------- */
import {CH,PALS,R,clamp,hash2,rng,shade,smooth} from './util.js';
import {NW} from './nwplan.js';
import {nwDist} from './nwworld.js';
import {nwPlace} from './nwregion.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {REFL_LAYER} from './renderer.js';
import {facadeMat,glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,meshOf} from './world.js';
import {oBoxMake} from './collision.js';
import {airGlassMat} from './airport.js';
import {terVN} from './terrain.js';
import {AO} from './contact.js';
import {TK_Y,tkBandstand,tkBunting,tkKit,tkPal,tkRow,tkRowPlan,tkShopRow,tkTownHall,tkTownSign,tkTree} from './townkit.js';
import {fadeDark} from './interiors.js';
import {seat} from './seats.js';
import {nwWaterAt} from './nwwater.js';
import {nwH} from './nwland.js';
import {NRD,NRD_CLS,NRD_PVH,NRD_STEP,NRD_Y,nrdCornerAt,nrdJs,nrdNear,nrdProfile,nrdPt,nrdRoad,nrdSurf} from './nwroads.js';
import {nxwJoin} from './nwxway.js';
import {evenLight,ncbBack,ncbSpecial,ncbTower,ncbWorks,ncsDraw,ncyLand,nstDraw,nstForecourt,nstHall,nstTown,
  nstTownPlots,twFrame} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step P1 of docs/new-world-build.md (2026-12-15), part 1: a town's streets. A town of the plan (NTW_BUILT: for now
   Ashby) is laid out at boot (ntwLayout, from nrdSetup in js/nwroads.js, once the plan's roads have their heights):
   - Its high street is the plan's main road through it: pavements NTW_HSW wide each side within the town (E.pv), traffic
     at a town's pace there (js/nwtraffic.js).
   - Two sites are kept free beside it: the green (NTW_GREEN: a rectangle along the high street near the town's point, on
     the side the railway is) and, where a railway of the plan passes within reach, the station's (NTW_STN along the line).
     A station road runs from the high street to the station's forecourt (a turning circle) first, beside the green.
   - Streets are grown (ntwGrow): off the high street every 80 to 130 m, alternately each side, and then off those, up to
     NTW_LEVELS deep. Each is traced 2 m at a time (ntwTrace) from square off its parent, turning toward the contour where
     the ground is steeper than NTW_STEEP, wandering a little (noise), never more sharply than its class's tightest bend. It
     stops at the town's edge, a site, the railway, water or another road: if it meets another street or the high street
     at 50 degrees or more, away from that road's other junctions (NTW_JGAP), it joins it there (a T-junction); else it
     stops short as a dead end (a turning circle, clear of everything by NTW_CLEAR). One running alongside another closer
     than NTW_PAR stops too (no slivers between streets). Shorter than NTW_MIN, it's dropped.
   - Each street is then a road of class `street` (js/nwroads.js: 6 m of asphalt, pavements on both sides, a small grass
     margin), joined to the roads it meets (nxwJoin, corners of radius NTW_RF with the pavements round them), its height
     the usual profile, level where it meets another road and where others meet it; the high street level at each of its
     junctions too.
   Everything comes from the town's own random numbers, so it's the same every time. NTW.towns: each town laid out, with
   its streets (T.lines), sites, and how long it took. ntwCheck() in the console. */
const NTW_BUILT=['Ashby'];
const NTW_R={town:330,village:190},NTW_HSW=3.0,NTW_RF=5,NTW_LEVELS=4,NTW_STEEP=0.085,NTW_JGAP=40,NTW_CLEAR=30,NTW_PAR=46,NTW_MIN=60;
const NTW_GREEN={len:70,dep:46,back:2},NTW_STN={len:190,dep:34,reach:600};
const NTW={towns:[],ms:0,lg:new Map(),tiles:new Map(),stat:{}};  // (stat: each kind of plot's building time, for the console)

// a polyline [[x, z], ...] resampled every NRD_STEP m, its first and last points kept
function ntwResample(P){const out=[P[0].slice()];let acc=0;
  for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);let u=NRD_STEP-acc;
    while(u<=l-1e-9){const t=u/l;out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);u+=NRD_STEP;}acc=l-(u-NRD_STEP);}
  const e=P[P.length-1],q=out[out.length-1];if(Math.hypot(e[0]-q[0],e[1]-q[1])<NRD_STEP*0.5)out[out.length-1]=e.slice();else out.push(e.slice());return out;}
// smoothed (a moving average over w points each side, the ends held), then resampled
function ntwSmooth(P,w=4){const n=P.length,Q=P.map(p=>p.slice());
  for(let i=1;i<n-1;i++){const k=Math.min(w,i,n-1-i);let sx=0,sz=0;for(let j=i-k;j<=i+k;j++){sx+=P[j][0];sz+=P[j][1];}Q[i]=[sx/(2*k+1),sz/(2*k+1)];}
  return ntwResample(Q);}
// a point's distance to segment ab, and where along it (0..1)
function ntwSeg(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);return [Math.hypot(a[0]+dx*t-x,a[1]+dz*t-z),t];}
// is (x, z) inside a turned rectangle R ({x, z, ux, uz: its long way, hl, hd: half sizes}) grown by m?
const ntwInRect=(R,x,z,m=0)=>{const dx=x-R.x,dz=z-R.z;return Math.abs(dx*R.ux+dz*R.uz)<R.hl+m&&Math.abs(-dx*R.uz+dz*R.ux)<R.hd+m;};

// the lines a town is grown among (the high street, other roads near it, the streets as they're made), found by a 16 m grid
function ntwLines(){const L={all:[],grid:new Map(),C:16};
  L.key=(x,z)=>Math.floor(x/L.C)*100003+Math.floor(z/L.C);
  L.add=(o)=>{o.id=L.all.length;L.all.push(o);o.s=[0];for(let i=1;i<o.pts.length;i++)o.s.push(o.s[i-1]+Math.hypot(o.pts[i][0]-o.pts[i-1][0],o.pts[i][1]-o.pts[i-1][1]));o.len=o.s[o.s.length-1];o.js=o.js||[];
    for(let i=0;i+1<o.pts.length;i++){const [ax,az]=o.pts[i],[bx,bz]=o.pts[i+1];for(let gx=Math.floor((Math.min(ax,bx)-2)/L.C);gx<=Math.floor((Math.max(ax,bx)+2)/L.C);gx++)for(let gz=Math.floor((Math.min(az,bz)-2)/L.C);gz<=Math.floor((Math.max(az,bz)+2)/L.C);gz++){
      const k=gx*100003+gz;let c=L.grid.get(k);if(!c)L.grid.set(k,c=[]);c.push([o,i]);}}return o;};
  // the nearest point within r of (x, z) on any line but `skip` (and, on line `near`, not within `nearS` m of s `nearAt`)
  L.nearest=(x,z,r,skip)=>{let best=null,bd=r;const g0=Math.floor((x-r)/L.C),g1=Math.floor((x+r)/L.C),h0=Math.floor((z-r)/L.C),h1=Math.floor((z+r)/L.C),seen=new Set();
    for(let gx=g0;gx<=g1;gx++)for(let gz=h0;gz<=h1;gz++){const c=L.grid.get(gx*100003+gz);if(!c)continue;
      for(const [o,i] of c){const q=o.id*100000+i;if(seen.has(q))continue;seen.add(q);if(skip&&skip(o,i))continue;const [d,t]=ntwSeg(x,z,o.pts[i],o.pts[i+1]);
        if(d<bd){bd=d;const tx=o.pts[i+1][0]-o.pts[i][0],tz=o.pts[i+1][1]-o.pts[i][1],l=Math.hypot(tx,tz)||1;best={o,i,t,d,s:o.s[i]+(o.s[i+1]-o.s[i])*t,tx:tx/l,tz:tz/l};}}}
    return best;};
  return L;}

// a town's layout: its sites, then its streets grown (lines), then the streets made roads
function ntwTown(name,mx,my,kind){const t0=performance.now(),[cx,cz]=NW.toWorld(mx,my),R=NTW_R[kind],r=rng(hash2(Math.round(cx),Math.round(cz))^0x70a1),T={name,kind,x:cx,z:cz,R,lines:[],sites:[],streets:[],why:{}};  // (why: how each street's tracing ended, for tuning)
  // the high street: the main road through the town's point (the nearest within 120 m)
  let HS=null,hi=0,hd=120;for(const E of NRD.roads){if(E.C!==NRD_CLS.main||E.tun)continue;for(let i=0;i<E.n;i+=2){const d=Math.hypot(E.pts[i][0]-cx,E.pts[i][1]-cz);if(d<hd){hd=d;HS=E;hi=i;}}}
  if(!HS)return null;T.HS=HS;
  const L=ntwLines();T.L=L;
  // every road already built near the town is a line it grows among: the high street can be joined, the others can't
  for(const E of NRD.roads){let near=false;for(let i=0;i<E.n;i+=5)if(Math.hypot(E.pts[i][0]-cx,E.pts[i][1]-cz)<R+250){near=true;break;}if(!near)continue;
    const o=L.add({pts:E.pts,E,kind:E===HS?'high':'other',js:[]});if(E===HS)T.hl=o;
    for(const J of NRD.juncs)if(J.M===E)o.js.push(E.s[J.im]);for(const j of E.jn)o.js.push(j.k===0?0:E.len);}
  // the high street's pavements, through the town and a little beyond
  for(let i=0;i<HS.n;i++)if(Math.hypot(HS.pts[i][0]-cx,HS.pts[i][1]-cz)<R+15){HS.pv[0][i]=HS.pv[1][i]=NTW_HSW;}
  // the railway, if one of the plan passes within reach: its line in the world (for keeping clear of it) and the station's site
  // (a railway built (js/nwrail.js): its own line, a point every 20 m, rather than the plan's straight pieces between its points)
  let rail=null;{let bd=NTW_STN.reach;for(const W of [...(NRD.rails||[]).map(E=>Object.assign(E.pts.filter((p,i)=>(i%10===0||i===E.n-1)&&Math.hypot(p[0]-cx,p[1]-cz)<R+NTW_STN.reach+200),{built:true})).filter(W=>W.length>1),...[...NW.RAIL,...NW.BRANCH].map(line=>line.map(([a,b])=>NW.toWorld(a,b)))]){if(rail&&rail.W.built&&!W.built)break;
      for(let i=0;i+1<W.length;i++){const [d,t]=ntwSeg(cx,cz,W[i],W[i+1]);if(d<bd){bd=d;rail={W,i,t,d};}}}}
  T.rail=rail;
  const stn=rail?(()=>{const a=rail.W[rail.i],b=rail.W[rail.i+1],x=a[0]+(b[0]-a[0])*rail.t,z=a[1]+(b[1]-a[1])*rail.t,l=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l;
    // (the station beside the line on the town's side, its forecourt in front of it)
    const sd=Math.sign((cx-x)*-uz+(cz-z)*ux)||1,ox=-uz*sd,oz=ux*sd,o=NTW_STN.dep/2+8;
    return {kind:'station',x:x+ox*o,z:z+oz*o,ux,uz,hl:NTW_STN.len/2,hd:NTW_STN.dep/2,face:[ox,oz],line:[x,z]};})():null;
  if(stn)T.sites.push(stn);
  // the green: beside the high street near the town's point, on the station's side (else either), set back behind its pavement
  {const i=hi,[x,z]=HS.pts[i],[nx,nz]=HS.nrm[i],sd=stn?(Math.sign((stn.x-x)*nx+(stn.z-z)*nz)||1):(r()<0.5?-1:1),i2=clamp(i+Math.round((r()<0.5?-1:1)*45/NRD_STEP),0,HS.n-1),[x2,z2]=HS.pts[i2],[nx2,nz2]=HS.nrm[i2];
    const o=HS.C.hw+NTW_HSW+NTW_GREEN.back+NTW_GREEN.dep/2,ux=nz2,uz=-nx2;
    T.sites.push({kind:'green',x:x2+nx2*sd*o,z:z2+nz2*sd*o,ux,uz,hl:NTW_GREEN.len/2,hd:NTW_GREEN.dep/2,side:sd,hi:i2});}
  // the railway's corridor: no street within NTW_CLEAR of it (level crossings and bridges are for step S1)
  const railD=(x,z)=>{if(!rail)return 1e9;let d=1e9;for(let i=rail.W.built?0:Math.max(0,rail.i-3);i<(rail.W.built?rail.W.length-1:Math.min(rail.W.length-1,rail.i+4));i++)d=Math.min(d,ntwSeg(x,z,rail.W[i],rail.W[i+1])[0]);return d;};
  const blocked=(x,z)=>Math.hypot(x-cx,z-cz)>R||T.sites.some(S=>ntwInRect(S,x,z,S.kind==='green'?6:10))||railD(x,z)<NTW_CLEAR||nwDist(x,z)<60||nwWaterAt(x,z)!==null;
  // a street from line P's point i, setting off along (dx, dz); o.to: a point to make for (the station)
  const trace=(P,i,dx,dz,o={})=>{const [x0,z0]=P.pts[i],pts=[[x0,z0]],s0=P.s[i],seed=r()*100,C=NRD_CLS.street,turnMax=NRD_STEP/(C.rmin*1.6);let x=x0,z=z0,end=null,hb=Math.atan2(dz,dx);
    // (its own parent near where it left, and the first stretch of the streets leaving or meeting it near there)
    const skip=(q,k)=>q===P?Math.abs(q.s[k]-s0)<60:(q.from&&q.from.o===P&&Math.abs(P.s[q.from.i]-s0)<80&&q.s[k]<50)||(q.end&&q.end.o===P&&Math.abs(P.s[q.end.i]-s0)<80&&q.s[k]>q.len-50);
    for(let st=1;st<=260;st++){
      // where it would like to go: square off from where it is, toward the contour on steep ground, a wander, the place it's making for
      // (hb: the way it's heading on the whole; it wanders either side of that, and on steep ground turns it toward the contour)
      let want;
      if(o.to)want=Math.atan2(o.to[1]-z,o.to[0]-x);
      else{const e=3,gx=(nwH(x+e,z)-nwH(x-e,z))/(2*e),gz=(nwH(x,z+e)-nwH(x,z-e))/(2*e),g=Math.hypot(gx,gz);
        want=hb+(terVN(seed+st*NRD_STEP/140,seed*0.7)-0.5)*1.1;
        // (on ground steeper than NTW_STEEP: the nearest way to the one it wants that climbs no more than that)
        if(g>NTW_STEEP){const ga=Math.atan2(gz,gx),lim=Math.acos(NTW_STEEP/g);let rel=want-ga;while(rel>Math.PI)rel-=2*Math.PI;while(rel<-Math.PI)rel+=2*Math.PI;
          const ar=Math.abs(rel),sg=rel<0?-1:1;if(ar<lim)rel=sg*lim;else if(ar>Math.PI-lim)rel=sg*(Math.PI-lim);want=ga+rel;}}
      let a=Math.atan2(dz,dx),da=want-a;while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;a+=clamp(da*0.35,-turnMax,turnMax);dx=Math.cos(a);dz=Math.sin(a);
      x+=dx*NRD_STEP;z+=dz*NRD_STEP;
      if(o.to&&Math.hypot(o.to[0]-x,o.to[1]-z)<NRD_STEP){pts.push([o.to[0],o.to[1]]);break;}
      if(!o.to&&blocked(x,z)){end='edge';break;}
      if(o.to&&(Math.hypot(x-cx,z-cz)>R+NTW_STN.reach||railD(x,z)<NTW_CLEAR-8)){end='edge';break;}
      const nb=L.nearest(x,z,NTW_PAR,skip);
      if(nb){const ang=Math.acos(clamp(Math.abs(nb.tx*dx+nb.tz*dz),0,1));
        if(nb.d<10){  // (meeting another road: join it if the angle and its junctions allow, else stop short)
          const free=nb.o.kind!=='other'&&nb.s>25&&nb.s<nb.o.len-25&&nb.o.js.every(s=>Math.abs(s-nb.s)>NTW_JGAP)&&!T.sites.some(S=>ntwInRect(S,nb.o.pts[nb.i][0],nb.o.pts[nb.i][1],12));
          if(free&&ang>50*Math.PI/180&&!o.to){const j=nb.t<0.5?nb.i:nb.i+1;end={o:nb.o,i:j};pts.push(nb.o.pts[j].slice());}else end='blocked';break;}
        if(ang<35*Math.PI/180&&nb.d<NTW_PAR&&!o.to){end='parallel';break;}}
      pts.push([x,z]);}
    T.why[typeof end==='string'?end:end?'join':'long']=(T.why[typeof end==='string'?end:end?'join':'long']||0)+1;
    // a dead end: back from whatever stopped it until its turning circle is clear of everything
    if(!end||typeof end==='string'){while(pts.length>2){const [px,pz]=pts[pts.length-1],nb=L.nearest(px,pz,NTW_CLEAR,skip);if(!nb&&(o.to||!T.sites.some(S=>ntwInRect(S,px,pz,14))))break;pts.pop();}end=null;}
    let len=0;for(let k=1;k<pts.length;k++)len+=Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]);
    if(len<(end?NTW_MIN*0.6:NTW_MIN)){T.why.short=(T.why.short||0)+1;return null;}
    const S=ntwSmooth(pts);if(end)S[S.length-1]=end.o.pts[end.i].slice();
    return {pts:S,from:{o:P,i},end};};
  // accept a street: it's a line others can join or stop at, and where it leaves and meets are junctions
  const accept=(st,lvl)=>{const o=L.add({pts:st.pts,kind:'street',lvl,from:st.from,end:st.end,js:[]});st.from.o.js.push(st.from.o.s[st.from.i]);if(st.end)st.end.o.js.push(st.end.o.s[st.end.i]);
    o.js.push(0);if(st.end)o.js.push(o.len);T.lines.push(o);return o;};
  const okAt=(P,i)=>P.js.every(s=>Math.abs(s-P.s[i])>NTW_JGAP)&&!T.sites.some(S=>ntwInRect(S,P.pts[i][0],P.pts[i][1],14));
  // the station road first: from the high street opposite the station toward its forecourt
  if(stn){const fx=stn.x+stn.face[0]*(stn.hd+14),fz=stn.z+stn.face[1]*(stn.hd+14);let bi=-1,bd=1e9;
    for(let i=0;i<HS.n;i++){const d=Math.hypot(HS.pts[i][0]-fx,HS.pts[i][1]-fz);if(d<bd&&okAt(T.hl,i)){bd=d;bi=i;}}
    if(bi>=0){const [x,z]=HS.pts[bi],sd=Math.sign((fx-x)*HS.nrm[bi][0]+(fz-z)*HS.nrm[bi][1])||1,st=trace(T.hl,bi,HS.nrm[bi][0]*sd,HS.nrm[bi][1]*sd,{to:[fx,fz]});
      if(st){const o=accept(st,1);o.station=true;T.station=o;}}}
  // then streets off the high street, and off those
  const Q=[];
  const offs=(P,lvl)=>{for(const sd of [-1,1]){let s=(sd>0?45:85)+r()*40;while(s<P.len-40){const i=Math.round(s/NRD_STEP);
      if(i>=P.pts.length)break;const [x,z]=P.pts[i];if(P.kind!=='high'||Math.hypot(x-cx,z-cz)<R*0.9)Q.push({P,i,sd,lvl,k:lvl*1e4+Q.length});s+=70+r()*45;}}};
  offs(T.hl,1);
  for(let q=0;q<Q.length;q++){const c=Q[q];
    // (moved up to 30 m along to keep clear of the junctions already there)
    {let ok=-1;for(const dd of [0,5,-5,10,-10,15,-15,20,-20,25,-25,30,-30]){const ii=c.i+Math.round(dd/NRD_STEP);if(ii>3&&ii<c.P.pts.length-4&&okAt(c.P,ii)){ok=ii;break;}}if(ok<0){T.why.notAt=(T.why.notAt||0)+1;continue;}c.i=ok;}
    const P=c.P,i=c.i,j=clamp(i+1,0,P.pts.length-1),k=clamp(i-1,0,P.pts.length-1);
    let tx=P.pts[j][0]-P.pts[k][0],tz=P.pts[j][1]-P.pts[k][1];const tl=Math.hypot(tx,tz)||1;tx/=tl;tz/=tl;
    const a=(r()-0.5)*0.5,nx=-tz*c.sd,nz=tx*c.sd,dx=nx*Math.cos(a)-nz*Math.sin(a),dz=nx*Math.sin(a)+nz*Math.cos(a);
    const st=trace(P,i,dx,dz);if(!st)continue;const o=accept(st,c.lvl);if(c.lvl<NTW_LEVELS)offs(o,c.lvl+1);}
  // the streets as roads: in the order they were made, so every road a street meets already has its height
  const roadOf=new Map();for(const o of L.all)if(o.E)roadOf.set(o,o.E);
  // (the high street level where each street meets it)
  const jAt=(P)=>{const L=[];for(const q of T.lines)for(const [PP,i] of [[q.from.o,q.from.i],q.end?[q.end.o,q.end.i]:[null]])if(PP===P)L.push(i);return L;};
  ntwPins(HS,jAt(T.hl));nrdProfile(HS);
  let n=0;
  for(const o of T.lines){const E=nrdRoad(o.pts.map(p=>p.slice()),NRD_CLS.street,{keep:true,min:10,name:o.station?T.name+' Station Road':T.name+' street '+(++n)});if(!E)continue;
    E.nb=new Uint8Array(E.n).fill(1);E.town=T;o.E=E;roadOf.set(o,E);E.live.add(0);if(o.end)E.live.add(E.n-1);  // (its joined ends aren't dead ends with a turning circle: before its height is worked out)
    const PE=roadOf.get(o.from.o),m=Math.ceil((PE.C.hw+NTW_RF+2)/NRD_STEP),y0=PE.y[o.from.i];E.pins.push({i0:0,i1:m,f:()=>y0});
    if(o.end){const EE=roadOf.get(o.end.o),y1=EE.y[o.end.i],m1=Math.ceil((EE.C.hw+NTW_RF+2)/NRD_STEP);E.pins.push({i0:E.n-1-m1,i1:E.n-1,f:()=>y1});}
    nrdProfile(E);
    // (nearly level where later streets meet it)
    {const mm=Math.ceil((NRD_CLS.street.hw+NTW_RF+1)/NRD_STEP),L=jAt(o).filter(i=>i>mm+2&&i<E.n-3-mm);if(L.length){ntwPins(E,L);nrdProfile(E);}}
    {const J=nxwJoin(E,0,PE,o.from.i,NTW_RF);J.y=y0;J.gs=PE.jgs?PE.jgs.get(o.from.i)||0:0;}
    if(o.end){const EE=roadOf.get(o.end.o),J=nxwJoin(E,E.n-1,EE,o.end.i,NTW_RF);J.y=EE.y[o.end.i];J.gs=EE.jgs?EE.jgs.get(o.end.i)||0:0;}
    NRD.roads.push(E);T.streets.push(E);}
  T.railD=railD;T.look=(()=>{const pl=nwPlace(cx,cz);return pl&&pl.island;})();T.r=r;
  T.ms=performance.now()-t0;return T;}

// the heights of road E round the junctions on it (L: their points): a short stretch through each (where the side road's mouth and
// corners are) held to a straight grade of at most NTW_JG, through its height there; each no further from the one before than
// the class's grade allows over the road between (so the road can still climb between junctions close together on a slope).
// E.jgs: each junction's grade there (its corners are drawn on it: nrdCorners, nrdJunc, nrdCornerAt in js/nwroads.js)
const NTW_JG=0.03;
function ntwPins(E,L){const m=Math.ceil((NRD_CLS.street.hw+NTW_RF+1)/NRD_STEP),G=E.C.grade*0.9,s=E.s,base=E.pins.slice();E.jgs=E.jgs||new Map();let prev=null;
  for(const i of [...new Set(L)].sort((a,b)=>a-b)){if(prev&&i<=prev.b-2){E.jgs.set(i,prev.sl);continue;}  // (one close to the last: the same pin; two streets meeting it from either side, a few metres apart)
    const a=Math.max(0,i-m),b=Math.min(E.n-1,i+m),da=s[i]-s[a],db=s[b]-s[i],sl0=clamp((E.y[b]-E.y[a])/((s[b]-s[a])||1),-NTW_JG,NTW_JG);
    // (where its height may start (a) and end (b): within the grade of the junction before it and of the road's own pins
    // (its ends' joins, its dead ends); gentle (NTW_JG) if it can be, else tilted as little more as lets it fit (the
    // 2026-12-17 ring road's steps, climbing a hill with junctions close together))
    let aLo=-1e9,aHi=1e9,bLo=-1e9,bHi=1e9;
    if(prev){const he=prev.v+prev.sl*(s[prev.b]-s[prev.i]),lim=G*Math.max(0,s[a]-s[prev.b]);aLo=he-lim;aHi=he+lim;}
    for(const p of base){if(p.i1<a){const ref=p.f(p.i1),lim=G*(s[a]-s[p.i1]);aLo=Math.max(aLo,ref-lim);aHi=Math.min(aHi,ref+lim);}
      else if(p.i0>b){const ref=p.f(p.i0),lim=G*(s[p.i0]-s[b]);bLo=Math.max(bLo,ref-lim);bHi=Math.min(bHi,ref+lim);}}
    const fit=g=>{const l=Math.max(aLo+g*da,bLo-g*db),h=Math.min(aHi+g*da,bHi-g*db);return l<=h+1e-9?[l,h]:null;};
    let sl=sl0,r=fit(sl);for(let t=1;t<=12&&!r;t++)for(const sg of [1,-1]){const g=clamp(sl0+sg*t*G/6,-G,G),q=fit(g);if(q){sl=g;r=q;break;}}
    let v=E.y[i];if(r)v=clamp(v,r[0],r[1]);else{const l=Math.max(aLo+sl*da,bLo-sl*db),h=Math.min(aHi+sl*da,bHi-sl*db);if(Math.abs(l)<1e8&&Math.abs(h)<1e8)v=(l+h)/2;}
    const vv=v,ss=sl,si=s[i];E.pins.push({i0:a,i1:b,f:k=>vv+ss*(s[k]-si)});E.jgs.set(i,sl);prev={i,a,b,v,sl};}}
// how much (x, z) is in a town (0..1): its disc, fading out over 50 m at its edge (no farmland, few wild trees: js/nwland.js,
// js/nwplants.js, js/grass.js)
function ntwIn(x,z){let w=0;for(const T of NTW.towns){const dx=x-T.x,dz=z-T.z;if(Math.abs(dx)>T.R+40||Math.abs(dz)>T.R+40)continue;const d=Math.hypot(dx,dz);w=Math.max(w,clamp((T.R+40-d)/50,0,1));}return Math.max(w,ncyLand(x,z));}  // (and a built city's land: js/nwcity.js)
// the towns' plots (from nrdSetup, once every road is finished and found by its grid)
function ntwFinish(){const t0=performance.now();NTW.lg.clear();NTW.tiles.clear();for(const T of NTW.towns)ntwSides(T,T.r);NTW.ms+=performance.now()-t0;}
// every town built so far (from nrdSetup)
function ntwLayout(){const t0=performance.now();NTW.towns.length=0;NTW.lg.clear();NTW.tiles.clear();
  for(const [kind,list] of [['town',NW.TOWNS],['village',NW.VILLS]])for(const q of list)if(NTW_BUILT.includes(q[0])){const T=ntwTown(q[0],q[1],q[2],kind);if(T)NTW.towns.push(T);}
  NTW.ms=performance.now()-t0;}
/* Part 2: the buildings. Every street side (and the high street's, through the town) is walked along and filled with plots,
   each in a frame of its own (ntwSides): its front on the pavement's back edge, u along the street there (the chord over its
   width, so it follows the street round a bend), v toward the street, at the pavement's height where it stands (so plots
   step down a slope one after another). A plot is filled by the town kit (js/townkit.js): on the high street near the
   middle (NTW_CORE) a stretch of shop-houses (tkShopRow: old trades with their insides), elsewhere a stretch of homes
   (tkRow: terraces and cottages nearer the high street, pairs, cottages and villas further out), its depth half the way to
   the road behind it (NTW_DMIN..NTW_DMAX), kept off every other road's verge, junction corners, turning circles, the sites,
   the railway and every other plot. Its ground is levelled to it (ntwLevel, in nwH: js/nwland.js), banked back over NTW_BANK
   at its sides and back. Each is drawn by the tile its front's middle is in (ntwDraw, from nwChunk). Also: the green (a lawn,
   paths, trees, benches, a bandstand, the town's sign) with the town hall at its back facing across it, and bunting over the
   high street. */
const NTW_CORE=150,NTW_DMIN=13,NTW_DMAX=30,NTW_BANK=5,NTW_GAP=0.6;
// a road's offset line on side sg at s: [x, z, its height]
function ntwOff(E,s,o,sg){const p=nrdPt(E,s),l=Math.hypot(p.nx,p.nz)||1;return [p.x+p.nx/l*sg*o,p.z+p.nz/l*sg*o,p.y];}
// a plot's frame: its front from a to b ([x, z]) on side sg of road E (n: the way out from the street), ground level y
function ntwFrame(a,b,sg,E,s,y){const ux=b[0]-a[0],uz=b[1]-a[1],w=Math.hypot(ux,uz),p=nrdPt(E,s);let nx=-uz/w,nz=ux/w;if(nx*p.nx*sg+nz*p.nz*sg<0){nx=-nx;nz=-nz;}
  return {x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,ux:ux/w,uz:uz/w,nx,nz,hu:w/2,y};}
// do two plots' rectangles (with depth) overlap? (separating axes)
function ntwOver(A,B,m=0.3){const cs=P=>[[-P.hu,0],[P.hu,0],[P.hu,P.dep],[-P.hu,P.dep]].map(([u,v])=>[P.x+P.ux*u+P.nx*v,P.z+P.uz*u+P.nz*v]);
  const ca=cs(A),cb=cs(B);for(const [ax,az] of [[A.ux,A.uz],[A.nx,A.nz],[B.ux,B.uz],[B.nx,B.nz]]){
    const pa=ca.map(([x,z])=>x*ax+z*az),pb=cb.map(([x,z])=>x*ax+z*az);if(Math.max(...pa)+m<Math.min(...pb)||Math.max(...pb)+m<Math.min(...pa))return false;}return true;}
// the plots of town T
function ntwSides(T,r){const why=T.pwhy={},W1=(k,m)=>{why[k]=(why[k]||0)+m;},plots=T.plots=[],pal=NW.LOOKS[T.look]||{},P0=PALS[pal.pal||'std']||PALS.std,o=Object.assign(tkPal({pal:pal.pal||'std'}),{house:P0.house,roofs:P0.roof});T.pal=o;
  const pg=new Map(),pkey=(x,z)=>Math.floor(x/24)*100003+Math.floor(z/24);
  const clash=Q=>{for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(const P of pg.get(pkey(Q.x+dx*24,Q.z+dz*24))||[])if(ntwOver(P,Q))return true;return false;};
  // (is a point clear: off every road's verge (but E's own, in front), out of the junctions, the sites, away from the railway, in the town)
  const ok=(x,z,E,front,m)=>{const q=nrdNear(x,z);if(q){const w=q.C.hw+Math.max(q.C.sh,q.N?0:q.E.pv[q.sg>0?1:0][q.i]);if(q.N?Math.hypot(x-q.N.x,z-q.N.z)<q.C.rt+q.C.sh+(m??1.5):q.E!==E||!front?q.d<w+(q.E===E?0:m??1.2):false)return false;}
    for(const J of nrdJs(x,z))if(J.pave&&Math.abs(x-J.x)<J.R+1&&Math.abs(z-J.z)<J.R+1&&nrdCornerAt(J,x,z)!==null)return false;  // (a junction's corners and their pavements)
    if(T.sites.some(S=>ntwInRect(S,x,z,2)))return false;if(Math.hypot(x-T.x,z-T.z)>T.R+25)return false;return T.railD(x,z)>NTW_CLEAR-10;};
  const roads=[...T.streets,T.HS];
  for(const E of roads)for(const sg of [-1,1]){const si=sg>0?1:0,hs=E===T.HS;
    // (where along this side plots may stand: not by a junction's corners on it or at its ends, nor round a turning circle)
    // (the stretches where its pavement stops for a junction's corners: nrdCorners in js/nwroads.js)
    const bad=E.pcut[si].map(([p,q])=>[p-0.8,q+0.8]);
    const s0=Math.max(0,E.t0+2),s1=Math.min(E.len,E.t1-2);let s=s0+r()*4,num=1+Math.floor(r()*8)*2;
    while(s<s1-6){const pv=E.pv[si][Math.min(E.n-1,Math.round(s/NRD_STEP))];if(!(pv>0)){s+=4;continue;}const W=E.C.hw+pv+0.1;
      const [cx,cz]=ntwOff(E,s,0,1);if(hs&&Math.hypot(cx-T.x,cz-T.z)>T.R+10){s+=8;continue;}
      const shops=hs&&Math.hypot(cx-T.x,cz-T.z)<NTW_CORE;
      // (its width: shops 8 to 20 m, homes 8 to 24; narrower on a slope or a bend, so it doesn't stand far off the pavement at its ends)
      const g=Math.abs(nrdPt(E,Math.min(s1,s+8)).y-nrdPt(E,s).y)/8;let w=Math.round(clamp(shops?Math.min(8+r()*12,0.9/Math.max(g,0.01)):8+r()*16,8,24)/4)*4;  // (homes step down a slope: ntwSteps)
      let F=null;
      for(;w>=8;w-=4){if(s+w>s1||bad.some(([p,q])=>s+w>p&&s<q))continue;const a=ntwOff(E,s,W,sg),b=ntwOff(E,s+w,W,sg),m=ntwOff(E,s+w/2,W,sg),ch=Math.hypot(b[0]-a[0],b[1]-a[1]);
        const dev=Math.abs((m[0]-(a[0]+b[0])/2)*(b[1]-a[1])-(m[1]-(a[1]+b[1])/2)*(b[0]-a[0]))/ch;if(dev>0.7)continue;F=ntwFrame(a,b,sg,E,s+w/2,nrdPt(E,s+w/2).y+NRD_Y+NRD_PVH-0.02);break;}
      if(!F){const nb=bad.find(([p,q])=>s+8>p&&s<q);W1(nb?'junction':'bend',nb?nb[1]+0.5-s:3);s=nb?nb[1]+0.5:s+3;continue;}
      // (its depth: half way to whatever is behind it, along three lines straight back)
      let dmax=NTW_DMAX*2+4;for(const t of [-0.9,0,0.9]){const at=d=>ok(F.x+F.ux*t*F.hu+F.nx*d,F.z+F.uz*t*F.hu+F.nz*d,E,false,6);  // (every 6 m, then the last stretch metre by metre)
        for(let d=2;d<dmax;d+=6)if(!at(d)){let e=Math.max(2,d-6);while(e<d&&at(e+1))e++;dmax=e;break;}}
      F.dep=Math.min(NTW_DMAX,dmax>=NTW_DMAX*2?NTW_DMAX:(dmax-1)/2);if(shops)F.dep=Math.min(F.dep,16);F.dep0=F.dep;
      // (its sides clear too, and no other plot in the way: shallower, else none)
      for(const t of [0.98,-0.98])for(let d=1;d<F.dep;d+=3)if(!ok(F.x+F.ux*t*F.hu+F.nx*d,F.z+F.uz*t*F.hu+F.nz*d,E,d<1.5)){F.dep=Math.min(F.dep,d-2);break;}
      F.dep1=F.dep;while(F.dep>=NTW_DMIN&&clash(F))F.dep-=2;
      // (in another plot's way at its full width: a narrower one, if that fits)
      if(F.dep<NTW_DMIN&&F.dep1>=NTW_DMIN&&w>8){const w2=8,a=ntwOff(E,s,W,sg),b=ntwOff(E,s+w2,W,sg),F2=ntwFrame(a,b,sg,E,s+w2/2,nrdPt(E,s+w2/2).y+NRD_Y+NRD_PVH-0.02);F2.dep=F.dep1;while(F2.dep>=NTW_DMIN&&clash(F2))F2.dep-=2;if(F2.dep>=NTW_DMIN){F=F2;w=w2;}}
      if(F.dep<NTW_DMIN){W1('shallow',3);W1(F.dep0<NTW_DMIN?'sh-back':F.dep1<NTW_DMIN?'sh-side':'sh-clash',3);s+=3;continue;}
      // (its banks: at most NTW_BANK, less where a road or the like is nearer; the pavement's height at each end of its front)
      {const clr=(px,pz,dx,dz)=>{for(let d=0.5;d<=NTW_BANK;d+=1.5)if(!ok(px+dx*d,pz+dz*d,E,false,6.5))return Math.max(0,d-1.5);return NTW_BANK;};
        F.bk=[-1,1].map(sd=>Math.min(...[2,F.dep*0.5,F.dep-1].map(v=>clr(F.x+F.ux*sd*F.hu+F.nx*v,F.z+F.uz*sd*F.hu+F.nz*v,F.ux*sd,F.uz*sd))));
        F.bb=Math.min(...[-0.9,0,0.9].map(t=>clr(F.x+F.ux*t*F.hu+F.nx*F.dep,F.z+F.uz*t*F.hu+F.nz*F.dep,F.nx,F.nz)));
        F.ya=nrdPt(E,s).y+NRD_Y+NRD_PVH-0.04;F.yb=nrdPt(E,s+w).y+NRD_Y+NRD_PVH-0.04;}
      Object.assign(F,{kind:shops?'shops':'homes',E,sg,s,w,seed:Math.floor(r()*1e9),num,near:hs||E.jn.some(j=>j.M===T.HS)&&s<70});num+=Math.round(w/4)*2;if(!shops)ntwSteps(F);
      plots.push(F);{const k=pkey(F.x,F.z);let L=pg.get(k);if(!L)pg.set(k,L=[]);L.push(F);}
      W1('built',w);s+=w+NTW_GAP+(shops?0:r()*2.5);}}
  // the green: levelled like a plot (its front on the high street's pavement), drawn by its own tile
  const G=T.sites.find(S=>S.kind==='green');if(G){const E=T.HS,[hx,hz]=E.pts[G.hi],vx=G.x-hx,vz=G.z-hz,l=Math.hypot(vx,vz),nx=vx/l,nz=vz/l,ux=-nz,uz=nx,f=E.C.hw+NTW_HSW+0.1;
    const Q={x:hx+nx*f,z:hz+nz*f,ux,uz,nx,nz,hu:NTW_GREEN.len/2,dep:NTW_GREEN.dep+NTW_GREEN.back,y:E.y[G.hi]+NRD_Y+NRD_PVH-0.02,kind:'green',seed:Math.floor(r()*1e9)};
    // (its banks and its front under the pavement, as a plot's)
    {const clr=(px,pz,dx,dz)=>{for(let d=0.5;d<=NTW_BANK;d+=1.5)if(!ok(px+dx*d,pz+dz*d,E,false,6.5))return Math.max(0,d-1.5);return NTW_BANK;};
      Q.bk=[-1,1].map(sd=>Math.min(...[2,Q.dep*0.5,Q.dep-1].map(v=>clr(Q.x+ux*sd*Q.hu+nx*v,Q.z+uz*sd*Q.hu+nz*v,ux*sd,uz*sd))));Q.bb=Math.min(...[-0.9,0,0.9].map(t=>clr(Q.x+ux*t*Q.hu+nx*Q.dep,Q.z+uz*t*Q.hu+nz*Q.dep,nx,nz)));
      const ends=[-1,1].map(sd=>{const px=Q.x+ux*sd*Q.hu,pz=Q.z+uz*sd*Q.hu;let bi=G.hi,bd=1e9;for(let i=Math.max(0,G.hi-40);i<Math.min(E.n,G.hi+40);i++){const d=Math.hypot(E.pts[i][0]-px,E.pts[i][1]-pz);if(d<bd){bd=d;bi=i;}}return E.y[bi]+NRD_Y+NRD_PVH-0.04;});
      Q.ya=ends[0];Q.yb=ends[1];}
    plots.push(Q);}
  plots.push(...nstTownPlots(T));  // (its railway station: js/nwstation.js)
  for(const P of plots)ntwAddPlot(P,T);
  // bunting across the high street near the middle, every 28 m or so (each drawn by its middle's tile)
  {const E=T.HS;for(let i=0;i<E.n;i+=14){const [x,z]=E.pts[i];if(Math.hypot(x-T.x,z-T.z)>NTW_CORE-20||NRD.juncs.some(J=>Math.hypot(J.x-x,J.z-z)<12))continue;const [nx,nz]=E.nrm[i],o=E.C.hw+NTW_HSW-0.4,y=E.y[i]+6.2,dz=(i%28?2.5:-2.5);
    const A=[x+nx*o-nz*dz,y,z+nz*o+nx*dz],B=[x-nx*o+nz*dz,y,z-nz*o-nx*dz],key=wrapCX(Math.floor(x/CH))+','+wrapCZ(Math.floor(z/CH));let L=NTW.tiles.get(key);if(!L)NTW.tiles.set(key,L=[]);L.push({bunt:[A,B]});}}}
// a plot into the grids: levelling (16 m cells, all the plot and its bank reach) and drawing (the tile its front's middle is in)
function ntwAddPlot(P,T){const R=Math.hypot(P.hu,P.dep)+NTW_BANK+1,cx=P.x+P.nx*P.dep/2,cz=P.z+P.nz*P.dep/2;
  for(let gx=Math.floor((cx-R)/16);gx<=Math.floor((cx+R)/16);gx++)for(let gz=Math.floor((cz-R)/16);gz<=Math.floor((cz+R)/16);gz++){const k=gx*100003+gz;let L=NTW.lg.get(k);if(!L)NTW.lg.set(k,L=[]);L.push(P);}
  const key=wrapCX(Math.floor(P.x/CH))+','+wrapCZ(Math.floor(P.z/CH));let L=NTW.tiles.get(key);if(!L)NTW.tiles.set(key,L=[]);L.push({P,T});}
// the ground levelled to the plots (from nwH, js/nwland.js; h the ground there otherwise): a plot's level inside it, banked back
// to h over NTW_BANK at its sides and back (never in front of it: that's the pavement)
function ntwLevel(x,z,h){if(!NTW.lg.size)return h;const L=NTW.lg.get(Math.floor(x/16)*100003+Math.floor(z/16));if(!L)return h;let sw=0,sv=0,fm=0,core=null;
  for(const P of L){if(P.nl)continue;  // (P.nl: not levelled, a station's footbridge: js/nwstation.js)
    const dx=x-P.x,dz=z-P.z,u=dx*P.ux+dz*P.uz,v=dx*P.nx+dz*P.nz;if(v<-0.05&&!P.bf)continue;  // (P.bf: a city's backland, banked all round: js/nwcityb.js)
    // (near its front no higher than the pavement beside it, so none of the ground's 5 m triangles rises through the pavement)
    let y=P.units?ntwPav(P,P.sg*u)-0.06:P.y;if(P.ya!==undefined&&v<7){const yp=P.ya+(P.yb-P.ya)*clamp((u+P.hu)/(2*P.hu),0,1);if(yp<y)y=yp+(y-yp)*smooth(4,7,v);}
    const eu=Math.abs(u)-P.hu,ev=P.bf&&v<0?-v:v-P.dep,bu=P.bk?P.bk[u<0?0:1]:NTW_BANK,bv=P.bb??NTW_BANK;
    if(eu<=0&&ev<=0){core=core===null?y:Math.max(core,y);continue;}
    const t=Math.max(eu>0?eu/Math.max(bu,0.01):0,ev>0?ev/Math.max(bv,0.01):0);if(t>=1)continue;const f=1-t*t*(3-2*t);sw+=f;sv+=f*(y-h);fm=Math.max(fm,f);}
  if(core!==null)return core;return sw?h+sv/sw*fm:h;}
// a frame for building plot P in tile k: the town kit's (js/townkit.js) at the plot's height (everything it builds lifted to it,
// its solids turned boxes), turned to face the street (v toward it)
function ntwKit(k,P){const h=Math.atan2(-P.nx,-P.nz),K=tkKit(k,P.x-k.ox,P.z-k.oz,h,rng(P.seed)),y=P.y-TK_Y,W=K.W,gbs=[k.B,k.P,k.G].concat(k.I?[k.I,k.GL]:[]),U=P.units;K.I=k.I;K.GL=k.GL;  // (k.I, k.GL: insides lit evenly, glass: a station's, js/nwstation.js)
  // (on a slope, dy: how far the unit being built stands over P.y; marks: where in the builders each unit's shapes start)
  let dy=0,marks=[];const lv=(a,b)=>{let m=-1e9;for(const q of U)if(q[0]<b-0.01&&q[1]>a+0.01)m=Math.max(m,q[2]);return m>-1e9?m-P.y:dy;};
  K.at=(a,b)=>{dy=lv(a,b);marks.push([gbs.map(g=>g.p.length),dy]);};
  K.sol=(u,v,hu,hv,top,bot)=>{const [X,Z]=W(u,v);k.boxes.push(oBoxMake(k.ox+X,k.oz+Z,h,hu,hv,top+y+dy,(bot===undefined?TK_Y-1.5:bot)+y+dy));};
  K.smoke=(u,yy,v)=>{const [X,Z]=W(u,v);(k.chimneys||(k.chimneys=[])).push(k.ox+X,yy+y+dy,k.oz+Z);};
  if(U){const pav=u=>ntwPav(P,u),fl=u=>{const rise=P.y+dy-pav(u),n=rise<0.08?0:Math.max(1,Math.ceil(rise/NTW_RISE));return {rise,n,L:n*NTW_TREAD};},notch=[];
    // (a house's door: its floor's height, and the way to it from the pavement through its gate and up its steps, for walkers)
    const d0=K.door;K.door=(u,v,kind,floors)=>{const d=d0(u,v,kind,floors);if(d){d.y=P.y+dy;const f=fl(u),A=W(u,0.6),B=W(u,-f.L-0.2);d.way=[[k.ox+A[0],k.oz+A[1],pav(u)],[k.ox+B[0],k.oz+B[1],P.y+dy]];}return d;};
    // (steps up from the pavement at a gate: each tread from its riser back to the flight's top, over a stone base; returns its length)
    K.flight=(u,vf,c)=>{const f=fl(u);if(!f.n)return 0;notch.push([u,f.L,dy]);const b=TK_Y-f.rise-0.3;
      for(let i=0;i<f.n;i++){const t=TK_Y-f.rise+f.rise*(i+1)/f.n,d=f.L-i*NTW_TREAD;K.P.box(u,b,-i*NTW_TREAD-d/2,1.1,t-b,d,i%2?P.rc:shade(P.rc,1.06));}
      return f.L;};  // (walked on: ntwFloor)
    // (a passage or drive between groups laid on the ground's slope (ntwLevel), whatever level it's built at)
    K.ramp=(a,b,v0,v1,c)=>{const yr=u=>TK_Y+pav(u)-0.03-P.y-dy,q=[[a,yr(a),v0],[b,yr(b),v0],[b,yr(b),v1],[a,yr(a),v1]];K.P.quad(v1<v0?[q[0],q[3],q[2],q[1]]:q,[0,1,0],c);};
    // (each unit's platform: its top just under what's on it, its sides a retaining wall down to under the ground, cut at its steps)
    K.post=()=>{for(const [u0,u1] of U){K.at(u0,u1);const top=TK_Y-0.03,lo=TK_Y-(P.y+dy-Math.min(pav(u0),pav(u1)))-0.45,D=P.dep-0.1,c=P.rc,ns=notch.filter(n=>n[0]>u0&&n[0]<u1).sort((p,q)=>p[0]-q[0]);
      // (each piece solid, so its front and sides stop you from below; walked on from above: ntwFloor)
      const box=(a,b,v0,v1)=>{if(b-a>0.02&&v0-v1>0.02){K.P.box((a+b)/2,lo,(v0+v1)/2,b-a,top-lo,v0-v1,c);K.sol((a+b)/2,(v0+v1)/2,(b-a)/2,(v0-v1)/2,TK_Y-0.02,lo);}},Lm=ns.reduce((m,n)=>Math.max(m,n[1]),0);
      box(u0,u1,-Lm,-D);let a=u0;for(const [u,L] of ns){box(a,u-0.55,0,-Lm);box(u-0.55,u+0.55,-L,-Lm);a=u+0.55;}box(a,u1,0,-Lm);}};}
  K.run=f=>{const st=gbs.map(g=>g.p.length);dy=0;marks=[[st,0]];twFrame(gbs,P.x-k.ox,P.z-k.oz,h,()=>{f();if(K.post)K.post();});
    for(let m=0;m<marks.length;m++){const [s0,d]=marks[m],s1=m+1<marks.length?marks[m+1][0]:gbs.map(g=>g.p.length);gbs.forEach((g,j)=>{for(let i=s0[j]+1;i<s1[j];i+=3)g.p[i]+=y+d;});}};
  K.y=y;return K;}
// a plot of homes on a slope: the stretches that stand at a level of their own (tkRowPlan's units, js/townkit.js) and their
// levels (a step over the pavement at its higher end), the pavement's height along its front (P.pf, ntwPav) and the
// colour of its retaining walls (P.rc); a plot whose pavement rises less than NTW_FLAT along it stays at one level
const NTW_PF=2,NTW_FLAT=0.3,NTW_RISE=0.19,NTW_TREAD=0.3,NTW_STEP=0.15,NTW_WALLS=[0x8f8a80,0xa39b8c,0x8c6a58,0x9a8f7a,0x7f7a72];
function ntwKinds(P){return P.near?[['terrace',3],['cots',3],['semi',1],['cottage',1]]:[['semi',3],['cottage',2],['villa',2],['cots',2],['terrace',1]];}
function ntwSteps(P){if(Math.abs(P.yb-P.ya)<NTW_FLAT)return;const {units}=tkRowPlan(rng(P.seed),P.w,ntwKinds(P));if(!units.length)return;
  // (the pavement's top along the plot's front every NTW_PF m: P.pf, read by ntwPav; P.sg: the frame's u against the plot's)
  P.sg=P.ux*-P.nz+P.uz*P.nx;const m=Math.max(2,Math.ceil(2*P.hu/NTW_PF));P.pf=[];for(let i=0;i<=m;i++)P.pf.push(nrdPt(P.E,P.s+P.w*i/m).y+NRD_Y+NRD_PVH);
  P.units=units.map(([a,c])=>{let y=-1e9;for(let u=a;u<=c+0.01;u+=0.5)y=Math.max(y,ntwPav(P,Math.min(u,c)));return [a,c,y+NTW_STEP];});P.rc=NTW_WALLS[P.seed%NTW_WALLS.length];}
// the pavement's top in front of a stepped plot at u along its frame (the town kit's u)
function ntwPav(P,u){const m=P.pf.length-1,t=clamp((P.sg*u+P.hu)/(2*P.hu),0,1)*m,i=Math.min(m-1,Math.floor(t));return P.pf[i]+(P.pf[i+1]-P.pf[i])*(t-i);}
// the floor at (x, z) on a stepped plot's platforms and steps (from nwGround, js/nwland.js): the highest no higher than lim, or null
function ntwFloor(x,z,lim){if(!NTW.lg.size)return null;const L=NTW.lg.get(Math.floor(x/16)*100003+Math.floor(z/16));if(!L)return null;let best=null;
  for(const P of L){if(!P.units)continue;const dx=x-P.x,dz=z-P.z,ku=-dx*P.nz+dz*P.nx,kv=-(dx*P.nx+dz*P.nz);if(kv>0||kv<-P.dep+0.1)continue;
    for(const [u0,u1,l] of P.units){if(ku<u0||ku>u1)continue;let y=l;
      // (on a flight: from the pavement up, a tread at a time; the gates are where tkFront put its paths, in the middle of a house)
      const pu=(u0+u1)/2;if(Math.abs(ku-pu)<0.55){const pv=ntwPav(P,pu),rise=l-pv,n=rise<0.08?0:Math.max(1,Math.ceil(rise/NTW_RISE));
        if(n&&-kv<n*NTW_TREAD)y=pv+rise*Math.min(n,Math.floor(-kv/NTW_TREAD)+1)/n;}
      if(y<=lim&&(best===null||y>best))best=y;}}
  return best;}
// does tile (cx, cz) have a town's buildings? (nwChunk marks it: ch.ntw)
const ntwHas=(cx,cz)=>NTW.tiles.has(wrapCX(cx)+','+wrapCZ(cz));
// a loaded tile's buildings (its own meshes in its group, its solids, doors, cars, seats and chimneys added to the tile's): built
// after the tile itself, one tile a frame (updateNwTown), nearest first, so a town's tiles don't stall a frame each (about 6 ms
// of buildings on top of their ground and roads)
function* ntwBuild(ch){const {cx,cz}=ch,ox=(cx+0.5)*CH,oz=(cz+0.5)*CH,k={B:new GB(),P:new GB(),G:new GB(),I:new GB(),GL:new GB(),boxes:ch.boxes,cars:[],doors:ch.doors,lamps:[],hlamps:ch.hlamps,glows:ch.glows,seats:ch.seats,raised:[],chimneys:null,ox,oz,r:rng(hash2(cx,cz)),ao:[],town:true};
  yield* ntwDraw(k,cx,cz);
  evenLight(k.I);const mB=meshOf(k.B,facadeMat,true),mP=meshOf(k.P,propMat,true),mG=meshOf(k.G,glowMat,false),mI=meshOf(k.I,propMat,true),mGL=meshOf(k.GL,airGlassMat,false);if(mI)mI.receiveShadow=false;if(mGL)mGL.renderOrder=3;  // (insides: no shadows on them; glass)
  for(const m of [mB,mP,mG,mI,mGL])if(m){ch.grp.add(m);ch.meshes.push(m);}if(mB)mB.layers.enable(REFL_LAYER);
  for(const c of k.cars){c.src=ch;ch.parked.push(c);}if(k.chimneys)ch.chimneys=(ch.chimneys||[]).concat(k.chimneys);ch.ntw=false;AO.v++;}
// (main loop) the nearest loaded tile still waiting for its buildings, a plot at a time (a city's tile has dozens) for up to
// NTW_MS a frame (60 ms while the screen is dark); a tile's meshes go in once all its plots are built (ch.ntwJ: the job)
const NTW_MS=6;
function updateNwTown(F){if(!NTW.tiles.size)return;const t0=performance.now(),lim=fadeDark?60:NTW_MS;
  for(let n=0;n<400;n++){let best=null,bd=1e18;for(const ch of chunks.values())if(ch.ntw){const d=((ch.cx+0.5)*CH-F.x)**2+((ch.cz+0.5)*CH-F.z)**2;if(d<bd){bd=d;best=ch;}}
    if(!best)return;if(!best.ntwJ)best.ntwJ=ntwBuild(best);
    while(performance.now()-t0<lim){if(best.ntwJ.next().done){best.ntwJ=null;break;}}
    if(performance.now()-t0>=lim)return;}}
// (streamReady) is any tile within reach of F still waiting for its buildings?
function ntwPending(F){if(!NTW.tiles.size)return false;const pcx=Math.floor(F.x/CH),pcz=Math.floor(F.z/CH);for(const ch of chunks.values())if(ch.ntw&&Math.abs(ch.cx-pcx)<=R&&Math.abs(ch.cz-pcz)<=R)return true;return false;}
// a tile's share of the towns (from ntwBuild): k as a block's builders (B, P, G, boxes, doors, cars, seats...)
function* ntwDraw(k,cx,cz){const L=NTW.tiles.get(wrapCX(cx)+','+wrapCZ(cz));if(!L)return;const wx=(wrapCX(cx)-cx)*CH,wz=(wrapCZ(cz)-cz)*CH;
  for(const it of L){if(it.bunt){const [A,B]=it.bunt,v=p=>[p[0]-wx-k.ox,p[1],p[2]-wz-k.oz];tkBunting(k.P,v(A),v(B),22,1.0);continue;}
    const t0=performance.now(),{P,T}=it,K=ntwKit(k,P),o=T.pal;
    if(P.kind==='shops')K.run(()=>tkShopRow(K,P.w,P.dep,{...o,pShop:P.ps??0.8,num:P.num,yard:P.dep>=12,modern:!!T.city,floors:P.fl&&(r=>P.fl[0]+Math.floor(r()*(P.fl[1]-P.fl[0]+1)))}));
    else if(P.kind==='works')K.run(()=>ncbWorks(K,P.w,P.dep,o,P.wk));
    else if(P.kind==='tower')K.run(()=>ncbTower(K,P,o));
    else if(P.kind==='back')K.run(()=>ncbBack(K,P));
    else if(P.kind==='special')K.run(()=>ncbSpecial(K,P,o));  // (a city's towers and apartment blocks: js/nwcityb.js)
    else if(P.kind==='homes')K.run(()=>tkRow(K,P.w,P.dep,{...o,num:P.num,kinds:ntwKinds(P),step:!!P.units}));
    else if(P.kind==='green')ntwGreen(K,P,T,k);
    else if(P.kind==='station')nstHall(K,P,k);else if(P.kind==='stn')nstDraw(K,P,k);else if(P.kind==='stnT')nstTown(K,P,k);else if(P.kind==='forecourt')nstForecourt(K,P,k);else if(P.kind==='castle')ncsDraw(K,P,k);  // (a city's station and castle: js/nwstation.js, js/nwcastle.js)
    const ms=performance.now()-t0,S=NTW.stat[P.kind]||(NTW.stat[P.kind]={n:0,ms:0,worst:0});S.n++;S.ms+=ms;S.worst=Math.max(S.worst,ms);yield;}}
// the green (plot P: u along the high street, v toward it, its front on the pavement): a lawn with paths, trees round it,
// benches, a bandstand and the town's sign, and the town hall at its back facing across it (in a frame of its own there)
function ntwGreen(K,P,T,k){const {r}=K,L=P.hu,D=P.dep,y0=TK_Y,vb=-D+13;  // (vb: the town hall's front)
  K.run(()=>{const Pb=K.P;Pb.box(0,y0,-D/2,L*2,0.05,D,0x6aa24a);
    Pb.box(0,y0+0.05,vb+3,28,0.03,6,0xb9b2a5);Pb.box(0,y0+0.05,vb/2,2.4,0.03,-vb,0xcfc7b8);Pb.box(0,y0+0.05,vb/2,L*2-10,0.03,2,0xcfc7b8);  // (a forecourt, a path from the pavement, one across)
    tkBandstand(K,-L+11,vb/2-5);tkTownSign(K,L-5,-1.6,T.name.toUpperCase(),0x1f5a3a);
    for(let i=0;i<8;i++){const u=-L+4+i*(2*L-8)/7,v=-D+1.8;if(Math.abs(u)>15)tkTree(K,u,v,0.8+r()*0.3);}
    for(const [u,v] of [[-L+3.5,vb/2+6],[L-3.5,vb/2+6],[-L+3.5,vb/2-9],[L-3.5,vb/2-9]])tkTree(K,u,v,0.9+r()*0.2);
    for(const [u,v,f] of [[-9,vb/2+2.2,-1],[9,vb/2+2.2,-1],[-9,vb/2-2.2,1],[9,vb/2-2.2,1]]){Pb.box(u,y0,v,2.2,0.42,0.45,0x7a5a3c);Pb.box(u,y0+0.42,v,2.2,0.06,0.5,0x8a6a48);Pb.box(u,y0+0.47,v-f*0.24,2.2,0.48,0.06,0x8a6a48);K.sol(u,v,1.1,0.25,y0+0.5);
      const [X,Z]=K.W(u-1,v),[X2,Z2]=K.W(u+1,v),[FX,FZ]=K.W(u,v+f);seat(k,k.ox+X,k.oz+Z,k.ox+X2,k.oz+Z2,P.y+0.48,FX-(X+X2)/2,FZ-(Z+Z2)/2);}});
  const K2=ntwKit(k,{...P,x:P.x+P.nx*-vb,z:P.z+P.nz*-vb,seed:P.seed+1});K2.run(()=>tkTownHall(K2,T.name.toUpperCase(),{stone:0xd8cfbc,roof:0x4a4f57,flag:0x2b5aa8}));}
// how far the ground as its 5 m grid draws it comes up through a town's streets, pavements, junctions and turning circles (it
// must be under them: worst < 0): every 2 m along each street and the high street through the town, every 0.5 m across
function ntwGround(T){const S=CH/16,C=new Map(),gh=(i,j)=>{const k=i*1e6+j;let h=C.get(k);if(h===undefined)C.set(k,h=nwH(i*S,j*S));return h;};
  const drawn=(x,z)=>{const u=x/S,w=z/S,a=Math.floor(u),b=Math.floor(w),fx=u-a,fz=w-b;return fz>fx?gh(a,b)+fz*(gh(a,b+1)-gh(a,b))+fx*(gh(a+1,b+1)-gh(a,b+1)):gh(a,b)+fx*(gh(a+1,b)-gh(a,b))+fz*(gh(a+1,b+1)-gh(a+1,b));};
  let worst=-1e9,at=null;const pts=[];
  for(const E of [...T.streets,T.HS])for(let i=0;i<E.n;i++){const [x,z]=E.pts[i];if(E===T.HS&&Math.hypot(x-T.x,z-T.z)>T.R+15)continue;const W=E.C.hw+Math.max(E.pv[0][i],E.pv[1][i])-0.1;
    for(let o=-W;o<=W;o+=0.5)pts.push([x+E.nrm[i][0]*o,z+E.nrm[i][1]*o]);}
  for(const N of NRD.ends)if(N.E.town===T)for(let a=0;a<6.28;a+=0.2)for(let r=0;r<N.C.rt+N.C.sh-0.1;r+=0.7)pts.push([N.x+Math.cos(a)*r,N.z+Math.sin(a)*r]);
  for(const J of NRD.juncs)if(J.S.town===T)for(let dx=-J.R;dx<=J.R;dx+=0.7)for(let dz=-J.R;dz<=J.R;dz+=0.7)pts.push([J.x+dx,J.z+dz]);
  for(const [x,z] of pts){const sf=nrdSurf(x,z);if(sf===null)continue;const g=drawn(x,z)-(sf-0.002);if(g>worst){worst=g;at=[Math.round(x),Math.round(z)];}}
  // (and under every stepped plot's platforms: the ground must stay under their tops, every 0.5 m)
  let pw=-1e9,pat=null,pn=0;for(const P of T.plots)if(P.units)for(const [u0,u1,l] of P.units)for(let u=u0+0.1;u<u1;u+=0.5)for(let v=0.1;v<P.dep-0.2;v+=0.5){
    const x=P.x-P.nz*u+P.nx*v,z=P.z+P.nx*u+P.nz*v,g=drawn(x,z)-(l-0.03);pn++;if(g>pw){pw=g;pat=[Math.round(x),Math.round(z)];}}
  return {worst:+worst.toFixed(3),at,points:pts.length,platforms:{worst:+pw.toFixed(3),at:pat,points:pn}};}
// (console) each town: its streets, their lengths, junctions, dead ends, the steepest, the ground under them, how long it took
function ntwCheck(){return NTW.towns.map(T=>{const S=T.streets;let len=0,g=0,dead=0;for(const E of S){len+=E.len;for(let i=1;i<E.n;i++)g=Math.max(g,Math.abs(E.y[i]-E.y[i-1])/NRD_STEP);dead+=E.ends?E.ends.length:0;}
  return {town:T.name,streets:S.length,km:+(len/1000).toFixed(2),junctions:NRD.juncs.filter(J=>S.includes(J.S)).length,deadEnds:dead,steepest:+(g*100).toFixed(1)+'%',ground:ntwGround(T),sites:T.sites.map(s=>s.kind).join(','),ms:+T.ms.toFixed(1)};});}
export {NTW_BUILT,NTW_R,NTW_HSW,NTW_RF,NTW_LEVELS,NTW_STEEP,NTW_JGAP,NTW_CLEAR,NTW_PAR,NTW_MIN,NTW_GREEN,NTW_STN,NTW,
  ntwResample,ntwSmooth,ntwSeg,ntwInRect,ntwLines,ntwTown,ntwLayout,ntwCheck,ntwIn,NTW_JG,ntwPins,ntwGround,ntwFinish,
  NTW_CORE,NTW_DMIN,NTW_DMAX,NTW_BANK,NTW_GAP,ntwOff,ntwFrame,ntwOver,ntwSides,ntwLevel,ntwKit,ntwDraw,ntwGreen,ntwHas,
  ntwBuild,updateNwTown,ntwPending,NTW_FLAT,NTW_RISE,NTW_TREAD,NTW_STEP,NTW_WALLS,ntwKinds,ntwSteps,ntwFloor,NTW_PF,
  ntwPav,ntwAddPlot,NTW_MS};

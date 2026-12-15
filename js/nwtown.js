/* ---------- new world towns ---------- */
import {CH,clamp,hash2,rng} from './util.js';
import {NW} from './nwplan.js';
import {nwDist} from './nwworld.js';
import {terVN} from './terrain.js';
import {nwWaterAt} from './nwwater.js';
import {nwH} from './nwland.js';
import {NRD,NRD_CLS,NRD_STEP,nrdProfile,nrdRoad,nrdSurf} from './nwroads.js';
import {nxwJoin} from './nwxway.js';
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
const NTW={towns:[],ms:0};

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
  let rail=null;{let bd=NTW_STN.reach;for(const line of [...NW.RAIL,...NW.BRANCH]){const W=line.map(([a,b])=>NW.toWorld(a,b));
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
  const railD=(x,z)=>{if(!rail)return 1e9;let d=1e9;for(let i=Math.max(0,rail.i-3);i<Math.min(rail.W.length-1,rail.i+4);i++)d=Math.min(d,ntwSeg(x,z,rail.W[i],rail.W[i+1])[0]);return d;};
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
  T.ms=performance.now()-t0;return T;}

// the heights of road E round the junctions on it (L: their points): a short stretch through each (where the side road's mouth and
// corners are) held to a straight grade of at most NTW_JG, through its height there; each no further from the one before than
// the class's grade allows over the road between (so the road can still climb between junctions close together on a slope).
// E.jgs: each junction's grade there (its corners are drawn on it: nrdCorners, nrdJunc, nrdCornerAt in js/nwroads.js)
const NTW_JG=0.03;
function ntwPins(E,L){const m=Math.ceil((NRD_CLS.street.hw+NTW_RF+1)/NRD_STEP),G=E.C.grade*0.9,s=E.s;E.jgs=E.jgs||new Map();let prev=null;
  for(const i of [...new Set(L)].sort((a,b)=>a-b)){const a=Math.max(0,i-m),b=Math.min(E.n-1,i+m),sl=clamp((E.y[b]-E.y[a])/((s[b]-s[a])||1),-NTW_JG,NTW_JG);let v=E.y[i];
    if(prev){const he=prev.v+prev.sl*(s[prev.b]-s[prev.i]),hs=v-sl*(s[i]-s[a]),gap=Math.max(0,s[a]-s[prev.b]),lim=G*gap;if(hs>he+lim)v-=hs-(he+lim);else if(hs<he-lim)v+=(he-lim)-hs;}
    const vv=v,ss=sl,si=s[i];E.pins.push({i0:a,i1:b,f:k=>vv+ss*(s[k]-si)});E.jgs.set(i,sl);prev={i,a,b,v,sl};}}
// how much (x, z) is in a town (0..1): its disc, fading out over 50 m at its edge (no farmland, few wild trees: js/nwland.js,
// js/nwplants.js, js/grass.js)
function ntwIn(x,z){let w=0;for(const T of NTW.towns){const dx=x-T.x,dz=z-T.z;if(Math.abs(dx)>T.R+40||Math.abs(dz)>T.R+40)continue;const d=Math.hypot(dx,dz);w=Math.max(w,clamp((T.R+40-d)/50,0,1));}return w;}
// every town built so far (from nrdSetup)
function ntwLayout(){const t0=performance.now();NTW.towns.length=0;
  for(const [kind,list] of [['town',NW.TOWNS],['village',NW.VILLS]])for(const q of list)if(NTW_BUILT.includes(q[0])){const T=ntwTown(q[0],q[1],q[2],kind);if(T)NTW.towns.push(T);}
  NTW.ms=performance.now()-t0;}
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
  return {worst:+worst.toFixed(3),at,points:pts.length};}
// (console) each town: its streets, their lengths, junctions, dead ends, the steepest, the ground under them, how long it took
function ntwCheck(){return NTW.towns.map(T=>{const S=T.streets;let len=0,g=0,dead=0;for(const E of S){len+=E.len;for(let i=1;i<E.n;i++)g=Math.max(g,Math.abs(E.y[i]-E.y[i-1])/NRD_STEP);dead+=E.ends?E.ends.length:0;}
  return {town:T.name,streets:S.length,km:+(len/1000).toFixed(2),junctions:NRD.juncs.filter(J=>S.includes(J.S)).length,deadEnds:dead,steepest:+(g*100).toFixed(1)+'%',ground:ntwGround(T),sites:T.sites.map(s=>s.kind).join(','),ms:+T.ms.toFixed(1)};});}
export {NTW_BUILT,NTW_R,NTW_HSW,NTW_RF,NTW_LEVELS,NTW_STEEP,NTW_JGAP,NTW_CLEAR,NTW_PAR,NTW_MIN,NTW_GREEN,NTW_STN,NTW,
  ntwResample,ntwSmooth,ntwSeg,ntwInRect,ntwLines,ntwTown,ntwLayout,ntwCheck,ntwIn,NTW_JG,ntwPins,ntwGround};

/* ---------- the new world's cities ---------- */
import {CH,NEW_WORLD,clamp} from './util.js';
import {NWW} from './nwworld.js';
import {chunks,unloadChunk} from './world.js';
import {fadeDark} from './interiors.js';
import {nwH} from './nwland.js';
import {NWF,NWF_LV,NWF_N} from './nwfar.js';
import {NWP} from './nwplants.js';
import {NRD,NRD_CLS,NRD_STEP,nrdCorners,nrdFinishG,nrdIndex,nrdIndexEnd,nrdIndexJunc,nrdProfile,nrdRoad,nrdUnindexEnd} from './nwroads.js';
import {nxwJoin} from './nwxway.js';
import {ntwPins} from './nwtown.js';
import {ncbPlots,ncsLayout,npkLayout,nrsSetupG,nsqLayout,nstLayout} from './index.js';  // (files loaded later: index.js runs every module in order)
// Step P3, part 2 of docs/new-world-build.md: a city's streets in the game. The plan is the street grower's (js/nwstreets.js,
// NSG: the same the map page draws). Its roads are made when you first come within NCY_NEAR of the city's outline, a few
// milliseconds a frame (NCY_MS; NCY_DARK behind the fade: streamReady waits, ncyPending), not at boot:
//  - at boot (ncyExtend, from nrdSetup) a built plan road that ends where one of a city's radials starts is carried on
//    along it into the market, so the city's main road from Ashby is that same road;
//  - when you come near (ncyJob): the plan grown a step at a time; every arterial (NRD_CLS.avenue) and street
//    (NRD_CLS.street) a road of js/nwroads.js, made in order (the market square, radials, rings, riverside roads,
//    streets longest first), each after every road it meets, so it meets them at their height; a street ending on an
//    earlier road joins it (a T-junction, nxwJoin); one crossing an earlier road is cut in two there and both halves
//    join it from either side (a crossroads: two T-junctions at one point); one crossing an expressway or a slip road
//    stops short of it; the market square's ring is a road whose two ends meet (E.closed);
//  - then the junctions' corners, each road finished (bridges, walls, how far its levelling reaches), the grids, the
//    roadside (lamps); and the tiles, far view and plants over the city made again from the ground as it is now.
// Then the buildings' plots (js/nwcityb.js, step P4). Not yet: traffic on them (E.city: js/nwtraffic.js leaves them out),
// people (step P4).

const NSG=globalThis.NSG;  // (the street grower: a plain script, js/nwstreets.js, set up by js/nwplan.js before this runs)
const NCY_RING=2.5,NCY_TJ2=14,NCY_CLR=22,NCY_NEAR=1600,NCY_MS=4,NCY_DARK=45,NCY_RF=6,NCY_HSW=3.0,NCY_TJ=6,NCY_CUT=14,NCY_MIN=12;
const NCY={cities:new Map(),job:null,rad:new Map()};

/* ---------- small helpers ---------- */
function ncyRes(P,step){const out=[P[0].slice()];let acc=0;for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);let t=step-acc;
  while(t<=l){out.push([a[0]+(b[0]-a[0])*t/l,a[1]+(b[1]-a[1])*t/l]);t+=step;}acc=l-(t-step);}const e=P[P.length-1],o=out[out.length-1];if(Math.hypot(e[0]-o[0],e[1]-o[1])>step*0.3)out.push(e.slice());else out[out.length-1]=e.slice();return out;}
function ncyIn(P,x,z){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
const ncyCum=P=>{const c=[0];for(let i=1;i<P.length;i++)c.push(c[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));return c;};
// a polyline's stretch from s0 to s1 along it (its ends where they fall, between points)
function ncySlice(P,c,s0,s1){const at=s=>{let i=1;while(i<P.length-1&&c[i]<s)i++;const t=clamp((s-c[i-1])/((c[i]-c[i-1])||1),0,1);return [i,[P[i-1][0]+(P[i][0]-P[i-1][0])*t,P[i-1][1]+(P[i][1]-P[i-1][1])*t]];};
  const [i0,a]=at(s0),[i1,b]=at(s1),out=[a];for(let i=i0;i<i1;i++)if(c[i]>s0+0.3&&c[i]<s1-0.3)out.push(P[i].slice());out.push(b);return out;}

/* ---------- at boot: built roads carried on into a city along its radials ---------- */
function ncyRadials(name){let R=NCY.rad.get(name);if(!R)NCY.rad.set(name,R=NSG?NSG.radials(name,NWW):[]);return R;}
// (from nrdSetup: a plan road P, [x, z] every NRD_STEP) if one end is where a radial starts: {P carried on along it, r: which}
function ncyExtend(P){if(!NSG||!NWW.ready)return null;
  for(const name in NSG.CITIES){const R=ncyRadials(name);for(let ri=0;ri<R.length;ri++){const e=R[ri].end;
    for(const end of [1,0]){const q=end?P[P.length-1]:P[0];if(Math.hypot(q[0]-e[0],q[1]-e[1])>4)continue;
      const X=ncyRes(R[ri].ext,NRD_STEP).slice(1);return {P:end?P.concat(X):X.reverse().concat(P),r:{name,ri}};}}}
  return null;}

/* ---------- the cities ---------- */
function ncyCity(name){let C=NCY.cities.get(name);if(!C){const P=NSG.cityPlan(name);let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const [x,z] of P.out){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}
  C={name,P,box:[x0,z0,x1,z1],state:'idle',work:0};NCY.cities.set(name,C);}return C;}
const ncyNear=(C,x,z,m)=>x>C.box[0]-m&&x<C.box[2]+m&&z>C.box[1]-m&&z<C.box[3]+m;
// (main loop) start a city's job when you come near it; run the job a few milliseconds a frame
function updateNwCity(F){if(!NEW_WORLD||!NRD.ready||!NSG)return;
  if(!NCY.job){for(const name in NSG.CITIES){const C=ncyCity(name);if(C.state==='idle'&&ncyNear(C,F.x,F.z,NCY_NEAR)){C.state='growing';C.t0=performance.now();NCY.job={C,g:ncyJob(C)};break;}}if(!NCY.job)return;}
  const J=NCY.job,t0=performance.now(),lim=fadeDark?NCY_DARK:NCY_MS;
  while(performance.now()-t0<lim){let q;try{q=J.g.next();}catch(e){console.error('city streets',J.C.name,e);J.C.state='failed';NCY.job=null;return;}
    if(q.done){J.C.state='built';J.C.wall=performance.now()-J.C.t0;NCY.job=null;break;}}
  J.C.work+=performance.now()-t0;J.C.worst=Math.max(J.C.worst||0,performance.now()-t0);}
// is a city near F still to be made? (streamReady waits behind the fade)
function ncyPending(F){if(!NEW_WORLD||!NSG||!NRD.ready)return false;for(const name in NSG.CITIES){const C=ncyCity(name);if(C.state!=='built'&&C.state!=='failed'&&ncyNear(C,F.x,F.z,300))return true;}return false;}

/* ---------- a city's job ---------- */
function* ncyJob(C){const name=C.name,b=C.box,inB=p=>p[0]>b[0]-100&&p[0]<b[2]+100&&p[1]>b[1]-100&&p[1]<b[3]+100;
  const G=yield* NSG.steps(name,NWW);if(!G)throw new Error('no plan');C.G=G;yield 'plan';
  // the roads to make, in order (specs): the built roads reaching the city first (never cut; an expressway or slip road a
  // barrier), then the plan's arterials by kind, then its streets longest first
  const S=[],RANK={square:1,radial:2,ring:3,bank:4};
  for(const E of NRD.roads)if(E.pts.some(inB)){const bar=!!(E.C.dual||E.C===NRD_CLS.slip);S.push({E,pts:E.pts,built:true,bar,rank:bar?-2:-1,len:E.len});
    if(E.cityR&&E.cityR.name===name)for(let i=0;i<E.n;i++)if(ncyIn(C.P.out,E.pts[i][0],E.pts[i][1]))for(const si of [0,1])E.pv[si][i]=Math.max(E.pv[si][i],NCY_HSW);}  // (pavements where it runs through the city)
  // (the railways: a barrier to its streets, which stop short of them; its main roads cross them, js/nwrail.js)
  for(const E of NRD.rails||[])if(E.pts.some(inB))S.push({E,pts:E.pts,built:true,bar:true,rail:true,rank:-3,len:E.len});
  const builtR=new Set(NRD.roads.filter(E=>E.cityR&&E.cityR.name===name).map(E=>E.cityR.ri));let ri=-1;
  for(const a of G.arterials){if(a.kind==='radial'&&builtR.has(++ri))continue;const pts=ncyRes(a.pts,NRD_STEP);if(a.closed)pts[pts.length-1]=pts[0].slice();S.push({pts,C:NRD_CLS.avenue,kind:a.kind,rank:RANK[a.kind]||5,closed:!!a.closed});}
  yield 'built roads';const st=[];for(const L of G.streets){st.push({pts:ncyRes(L.pts,NRD_STEP),C:NRD_CLS.street,kind:'street',rank:9});if(st.length%60===0)yield 'streets';}for(const q of st)q.len=ncyCum(q.pts).pop();st.sort((p,q)=>q.len-p.len);
  for(const q of S)if(!q.len)q.len=ncyCum(q.pts).pop();S.sort((p,q)=>p.rank-q.rank||q.len-p.len);S.push(...st);
  yield 'specs';S.forEach((q,i)=>{q.id=i;q.c=ncyCum(q.pts);q.cuts=[];q.ends=[null,null];});yield 'measured';
  // every crossing of two of them (a 16 m grid of their pieces): the later one is cut there, joining the earlier one
  // (or stopping short of a barrier); near its own end, its end joins it instead
  const g=new Map(),K=(x,z)=>Math.floor(x/16)*65536+Math.floor(z/16);
  for(const q of S){for(let i=1;i<q.pts.length;i++){const p=q.pts[i];const k=K(p[0],p[1]);let L=g.get(k);if(!L)g.set(k,L=[]);L.push([q.id,i]);}if(q.id%40===39)yield 'grid';}
  let n=0;
  for(const q of S){if(q.built)continue;for(let i=1;i<q.pts.length;i++){if(++n%1200===0)yield 'crossings';const a=q.pts[i-1],bb=q.pts[i],gi=Math.floor(bb[0]/16),gj=Math.floor(bb[1]/16);
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const [jd,j] of g.get((gi+u)*65536+gj+v)||[]){if(jd>=q.id)continue;const o=S[jd],c=o.pts[j-1],d=o.pts[j];
      const r=(bb[0]-a[0])*(d[1]-c[1])-(bb[1]-a[1])*(d[0]-c[0]);if(Math.abs(r)<1e-9)continue;const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/r,w=((c[0]-a[0])*(bb[1]-a[1])-(c[1]-a[1])*(bb[0]-a[0]))/r;
      if(t<0||t>=1||w<0||w>1)continue;const x=a[0]+(bb[0]-a[0])*t,z=a[1]+(bb[1]-a[1])*t,sq=q.c[i-1]+t*(q.c[i]-q.c[i-1]),so=o.c[j-1]+w*(o.c[j]-o.c[j-1]);
      if(q.cuts.some(k=>Math.abs(k.s-sq)<3))continue;  // (the same crossing found twice)
      const L=q.c[q.c.length-1];
      if(o.rail&&q.C===NRD_CLS.avenue)continue;  // (a main road over a railway: a level crossing or a bridge)
      if(o.bar){q.cuts.push({s:sq,bar:true});continue;}
      if(q.closed&&o.built&&(so<NCY_TJ+2||so>o.c[o.c.length-1]-NCY_TJ-2))continue;  // (a built road ending on the market square: joined to it below, not cutting it)
      {const Lo=o.c[o.c.length-1];if(!o.built&&!o.closed&&(so<NCY_TJ||so>Lo-NCY_TJ)&&sq>=NCY_TJ&&sq<=L-NCY_TJ){const ko=so<NCY_TJ?0:1;if(!o.ends[ko])o.ends[ko]={o:q,s:sq,x,z};continue;}}  // (its end on this one's middle: it joins this one, made first, below)
      if(!q.closed&&(sq<NCY_TJ||sq>L-NCY_TJ)){const k=sq<NCY_TJ?0:1;if(!q.ends[k])q.ends[k]={o,s:so,x,z};continue;}
      q.cuts.push({s:sq,o,so,x,z});}}}
  // ends that stop just short of an earlier road (the grower ends a street on an arterial's middle: within NCY_TJ)
  for(const q of S){if(q.id%120===119)yield 'ends';if(q.built||q.closed)continue;for(const k of [0,1]){if(q.ends[k])continue;const p=k?q.pts[q.pts.length-1]:q.pts[0];let best=null;
    const gi=Math.floor(p[0]/16),gj=Math.floor(p[1]/16);for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const [jd,j] of g.get((gi+u)*65536+gj+v)||[]){if(jd===q.id)continue;const o=S[jd],c=o.pts[j-1],d=o.pts[j],dx=d[0]-c[0],dz=d[1]-c[1],t=clamp(((p[0]-c[0])*dx+(p[1]-c[1])*dz)/(dx*dx+dz*dz||1),0,1),x=c[0]+dx*t,z=c[1]+dz*t,dd=Math.hypot(x-p[0],z-p[1]),so=o.c[j-1]+t*(o.c[j]-o.c[j-1]);
      if(!o.bar&&!o.closed&&(so<NCY_TJ||so>o.c[o.c.length-1]-NCY_TJ))continue;  // (not onto its end)
      if(dd<(o.bar?15:NCY_TJ2)&&(!best||dd<best.d))best={d:dd,o,s:o.c[j-1]+t*(o.c[j]-o.c[j-1]),x,z};}
    // (joined: carried on to meet it, if it stopped short)
    if(best&&!best.o.bar&&best.d>0.5){if(k){q.pts.push([best.x,best.z]);}else{q.pts.unshift([best.x,best.z]);for(const c of q.cuts)c.s+=best.d;}q.c=ncyCum(q.pts);}
    if(best)q.ends[k]=best.o.bar?{cut:true}:best;}}
  yield 'ends';
  // each spec cut into pieces: between its cuts, each end joined or a dead end (short of a barrier by NCY_CUT)
  const pieces=[];
  for(const q of S){if(q.id%80===79)yield 'pieces';if(q.built){q.pieces=[{E:q.E,q,s0:0,s1:q.len,jl:[]}];continue;}const L=q.c[q.c.length-1],cuts=q.cuts.sort((p,r)=>p.s-r.s);q.pieces=[];
    let s0=0,j0=q.ends[0]&&!q.ends[0].cut?q.ends[0]:null;if(q.ends[0]&&q.ends[0].cut)s0=NCY_CUT;
    const close=(s1,j1)=>{if(s1-s0>=NCY_MIN){const pc={q,s0,s1,j0,j1,jl:[],pts:ncySlice(q.pts,q.c,s0,s1)};q.pieces.push(pc);pieces.push(pc);}};
    for(const k of cuts){if(k.bar){close(k.s-NCY_CUT,null);s0=k.s+NCY_CUT;j0=null;}else{const J={o:k.o,s:k.so,x:k.x,z:k.z};close(k.s,J);s0=k.s;j0=J;}}
    let s1=L,j1=q.ends[1]&&!q.ends[1].cut?q.ends[1]:null;if(q.ends[1]&&q.ends[1].cut)s1=L-NCY_CUT;
    if(q.closed&&cuts.length&&!cuts.some(k=>k.bar)&&q.pieces.length){const f=q.pieces.shift();pieces.splice(pieces.indexOf(f),1);const pc={q,s0,s1:L+f.s1,j0,j1:f.j1,jl:[],pts:ncySlice(q.pts,q.c,s0,L).concat(f.pts.slice(1))};q.pieces.push(pc);pieces.push(pc);continue;}  // (a closed road: its last piece runs on through its start)
    close(s1,j1);}
  // (a dead end within NCY_CLR of another road: cut back till its turning circle stands clear of it, or left out)
  const nearRoad=(x,z,q)=>{const gi=Math.floor(x/16),gj=Math.floor(z/16),R=2;for(let u=-R;u<=R;u++)for(let v=-R;v<=R;v++)for(const [jd,j] of g.get((gi+u)*65536+gj+v)||[]){if(jd===q.id)continue;const o=S[jd],c=o.pts[j-1],d=o.pts[j],dx=d[0]-c[0],dz=d[1]-c[1],t=clamp(((x-c[0])*dx+(z-c[1])*dz)/(dx*dx+dz*dz||1),0,1);if(Math.hypot(c[0]+dx*t-x,c[1]+dz*t-z)<NCY_CLR)return true;}return false;};
  const loop=pc=>pc.q.closed&&pc.s0===0&&pc.s1>=pc.q.len-0.5;  // (a closed road made whole: it has no ends)
  const clearEnd=(pc,k)=>{if(loop(pc))return;for(let g2=0;g2<10;g2++){const P=pc.pts,e=k?P[P.length-1]:P[0];if(!nearRoad(e[0],e[1],pc.q))break;const c=ncyCum(P),L=c[c.length-1];if(L<NCY_MIN+8){pc.skip=true;break;}pc.pts=k?ncySlice(P,c,0,L-6):ncySlice(P,c,6,L);}};
  for(const pc of pieces)for(const k of [0,1])if(!(k?pc.j1:pc.j0))clearEnd(pc,k);
  // (and a dead end on ground the game has made steep (a river's valley, the slope down to the sea, js/nwwater.js, nwH0):
  // cut back while the ground round its turning circle varies by more than NCY_RING m)
  const steep=p=>{const h=nwH(p[0],p[1]);for(let a=0;a<6.28;a+=0.785)if(Math.abs(nwH(p[0]+Math.cos(a)*14,p[1]+Math.sin(a)*14)-h)>NCY_RING)return true;return false;};
  let sn=0;for(const pc of pieces){if(pc.skip||loop(pc))continue;if(++sn%40===0)yield 'steep ends';for(const k of [0,1]){if(k?pc.j1:pc.j0)continue;for(let g2=0;g2<15;g2++){const P=pc.pts,e=k?P[P.length-1]:P[0],c=ncyCum(P),L=c[c.length-1],b=ncySlice(P,c,k?Math.max(0,L-40):Math.min(L,40),k?L:L)[0],fall=Math.abs(nwH(e[0],e[1])-nwH(b[0],b[1]))/Math.max(1,Math.min(40,L));  // (b: 40 m back along it)
        if(!steep(e)&&fall<=pc.q.C.grade)break;if(L<NCY_MIN+12){pc.skip=true;break;}pc.pts=k?ncySlice(P,c,0,L-10):ncySlice(P,c,10,L);}}}
  yield 'clear ends';
  // (which piece of the road it meets each join is on, and the point on it: for that piece's pins before it's worked out)
  const target=(J)=>{if(!J)return null;const o=J.o,pc=o.pieces.find(p=>J.s>=p.s0-0.5&&J.s<=p.s1+0.5||o.closed&&J.s+o.len>=p.s0-0.5&&J.s+o.len<=p.s1+0.5);if(!pc)return null;const P=pc.E?pc.E.pts:pc.pts;let bi=0,bd=1e18;for(let i=0;i<P.length;i++){const d=(P[i][0]-J.x)**2+(P[i][1]-J.z)**2;if(d<bd){bd=d;bi=i;}}
    if(bi<2||bi>P.length-3)return null;return {pc,im:bi,x:J.x,z:J.z};};
  let tn=0;for(const pc of pieces){if(++tn%120===0)yield 'targets';pc.t0=target(pc.j0);pc.t1=target(pc.j1);
    for(const k of [0,1])if((k?pc.j1:pc.j0)&&!(k?pc.t1:pc.t0)&&!pc.skip)clearEnd(pc,k);  // (a join that can't be made: a dead end, clear of other roads)
    if(pc.skip){pc.t0=pc.t1=null;continue;}for(const t of [pc.t0,pc.t1])if(t){t.pc.jl.push(t.im);(t.pc.jx||(t.pc.jx=[])).push([t.x,t.z]);}}
  yield 'targets';
  // (a piece that no road leads to from the built roads, through the joins: left out (the owner, 2026-12-17: stretches joined to nothing))
  {const par=new Map(),fd=a=>{let r=a;while(par.has(r)&&par.get(r)!==r)r=par.get(r);while(a!==r){const n=par.get(a);par.set(a,r);a=n;}return r;},un=(a,b)=>{a=fd(a);b=fd(b);if(a!==b)par.set(a,b);};
    const ROOT={};for(const pc of pieces)if(!pc.skip)for(const t of [pc.t0,pc.t1])if(t)un(pc,t.pc.q.built?ROOT:t.pc);
    for(const pc of pieces)if(!pc.skip&&fd(pc)!==fd(ROOT)&&!pc.q.closed){pc.skip=true;C.unreached=(C.unreached||0)+1;}}
  // (made in an order where every road a piece joins is made before it, so the join can be made)
  {const ord=[],done=new Set();let rest=pieces;for(let it=0;it<12&&rest.length;it++){const nx=[];for(const pc of rest){const wait=it<11&&[pc.t0,pc.t1].some(t=>t&&t.pc!==pc&&!t.pc.q.built&&!t.pc.skip&&!done.has(t.pc));if(wait)nx.push(pc);else{ord.push(pc);done.add(pc);}}rest=nx;}pieces.length=0;pieces.push(...ord);}
  // the roads, in order (the market square level with the end of a built radial that meets it, if one does)
  const made=[],newJ=[];let ns=0,sqY=null;
  for(const q of S)if(q.built&&q.E.cityR&&q.E.cityR.name===name)for(const k of [0,q.E.n-1])if(Math.hypot(q.E.pts[k][0]-C.P.x,q.E.pts[k][1]-C.P.z)<NSG.CITIES[name].plaza+10)sqY=q.E.y[k];
  // (a piece that can't meet both ends' roads within its grade gives up the join at the end further from the natural
  // ground there, and stops short of that road: a dead end)
  const tY=t=>t&&t.pc.E&&t.im<t.pc.E.n?t.pc.E.y[t.im]:null;
  const drop=(pc,k)=>{const P=pc.pts,c=ncyCum(P),L=c[c.length-1],cut=NCY_CUT+8;if(L<cut+NCY_MIN){pc.skip=true;return;}pc.pts=k?ncySlice(P,c,0,L-cut):ncySlice(P,c,cut,L);if(k)pc.t1=null;else pc.t0=null;clearEnd(pc,k);};  // (a new dead end: clear of other roads too)
  // (a join's place on the road it meets, found again from where it is: that road may have been cut back since; gone, a dead end)
  const nearI=(P,x,z)=>{let bi=-1,bd=4;for(let i=0;i<P.length;i++){const d=(P[i][0]-x)**2+(P[i][1]-z)**2;if(d<bd){bd=d;bi=i;}}return bi;};
  for(const pc of pieces){
    for(const k of [0,1]){const t=k?pc.t1:pc.t0;if(!t)continue;let good=!t.pc.skip&&!!t.pc.E;  // (made already; two joining each other: the second joins the first)
     if(good&&t.pc.E){const i=nearI(t.pc.E.pts,t.x,t.z);if(i<2||i>t.pc.E.n-3)good=false;else t.im=i;}
      if(!good){if(k)pc.t1=null;else pc.t0=null;if(!pc.skip)clearEnd(pc,k);}}
    pc.tried=true;if(pc.jx&&!pc.skip)pc.jl=pc.jx.map(([x,z])=>nearI(pc.pts,x,z)).filter(i=>i>=2&&i<=pc.pts.length-3);
    const q=pc.q,ya=tY(pc.t0),yb=tY(pc.t1);
    if(ya!==null&&yb!==null){const L=ncyCum(pc.pts).pop(),room=q.C.grade*0.9*Math.max(0,L-2*(NRD_CLS.avenue.hw+NCY_RF+2));
      if(Math.abs(ya-yb)>room){const a=pc.pts[0],b=pc.pts[pc.pts.length-1];drop(pc,Math.abs(ya-nwH(a[0],a[1]))>Math.abs(yb-nwH(b[0],b[1]))?0:1);C.dropped=(C.dropped||0)+1;}}
    if(pc.skip)continue;
    if(!pc.t0&&!pc.t1&&!q.closed&&ncyCum(pc.pts).pop()<40)continue;  // (a stub dead at both ends: left out)
    if(pc.t0&&pc.t1&&pc.t0.pc===pc.t1.pc&&ncyCum(pc.pts).pop()<40)continue;  // (a scrap with both ends on one road: a main road's tip inside the market square)
    const E=nrdRoad(pc.pts,q.C,{keep:true,min:6,name:q.kind==='street'?name+' street '+(++ns):name+' '+q.kind});pc.E=E;if(!E)continue;
    E.city=name;E.kind=q.kind;if(q.C===NRD_CLS.street)E.nb=new Uint8Array(E.n).fill(1);
    const ok=t=>t&&t.pc.E&&t.im<t.pc.E.n;
    for(const [t,k] of [[pc.t0,0],[pc.t1,E.n-1]]){if(!ok(t))continue;const T=t.pc.E,y=T.y[t.im],m=Math.ceil((T.C.hw+NCY_RF+2)/NRD_STEP);E.live.add(k);E.pins.push({i0:k?E.n-1-m:0,i1:k?E.n-1:m,f:()=>y});}
    if(q.closed){const whole=pc.s0===0&&pc.s1>=q.len-0.5;if(whole){E.closed=true;E.live.add(0);E.live.add(E.n-1);}let m=0;for(const v of E.g)m+=v;m/=E.n;if(sqY!==null)m=sqY;if(q.kind==='square'&&(whole||pc.s1>q.len))E.pins.push({i0:0,i1:E.n-1,f:()=>m});}  // (the market square level all round)
    // (a dead end level with the ground there: the profile's moving average would otherwise end it in a cutting on a slope)
    // (no further from the height it meets the road at its other end than its grade allows over the way between)
    for(const k of [0,E.n-1]){if(E.live.has(k))continue;const m=Math.min(E.n-1,Math.ceil((q.C.rt+4)/NRD_STEP)),a=k?E.n-1-m:0,b=k?E.n-1:m;let v=0;for(let i=a;i<=b;i++)v+=E.g[i];v/=b-a+1;
      const o=k?0:E.n-1,po=E.pins.find(P=>P.i0<=o&&P.i1>=o);if(po&&!E.closed){const yo=po.f(o),room=q.C.grade*0.85*Math.max(0,Math.abs(E.s[k]-E.s[o])-2*m*NRD_STEP);v=clamp(v,yo-room,yo+room);}
      E.pins.push({i0:a,i1:b,f:()=>v});}
    nrdProfile(E);if(pc.jl.length){ntwPins(E,pc.jl);nrdProfile(E);}
    for(const [t,k] of [[pc.t0,0],[pc.t1,E.n-1]]){if(!ok(t))continue;const T=t.pc.E,J=nxwJoin(E,k,T,t.im,NCY_RF);J.y=T.y[t.im];
      J.gs=T.jgs&&T.jgs.has(t.im)?T.jgs.get(t.im):clamp((T.y[Math.min(T.n-1,t.im+3)]-T.y[Math.max(0,t.im-3)])/((T.s[Math.min(T.n-1,t.im+3)]-T.s[Math.max(0,t.im-3)])||1),-0.1,0.1);newJ.push(J);}
    made.push(E);yield 'road '+E.n;}
  // a built radial ending at the market square: joined to it there, its turning circle taken away
  const sq=made.find(E=>E.closed);
  if(sq)for(const q of S){if(!q.built||!q.E.cityR||q.E.cityR.name!==name)continue;const E=q.E;
    for(const k of [0,E.n-1]){const p=E.pts[k];let bi=-1,bd=1e9;for(let i=2;i<sq.n-2;i++){const d=Math.hypot(sq.pts[i][0]-p[0],sq.pts[i][1]-p[1]);if(d<bd){bd=d;bi=i;}}if(bi<0||bd>NCY_TJ+2)continue;
      for(const N of (E.ends||[]).filter(N=>N.k===k)){NRD.ends.splice(NRD.ends.indexOf(N),1);E.ends.splice(E.ends.indexOf(N),1);nrdUnindexEnd(N);}
      const J=nxwJoin(E,k,sq,bi,NCY_RF);J.y=sq.y[bi];J.gs=0;newJ.push(J);if(k===0)E.t0=-1;else E.t1=E.len+1;}}
  // corners, then finishing (each road a step: bridges, walls, the levelling's reach), then into the grids
  for(let i=0;i<newJ.length;i++){nrdCorners(newJ[i]);if(i%40===39)yield 'corners';}
  const e0=NRD.ends.length;for(const E of made){yield* nrdFinishG(E);yield 'finish '+E.n;}
  for(let i=0;i<made.length;i++){NRD.roads.push(made[i]);nrdIndex(made[i]);if(i%25===24)yield 'index';}for(let i=e0;i<NRD.ends.length;i++)nrdIndexEnd(NRD.ends[i]);for(const J of newJ)nrdIndexJunc(J);
  NRD.ms+=1e-6;  // (the network has changed: traffic and the roadside are worked out again, js/nwtraffic.js, js/nwroadside.js)
  yield 'indexed';yield* nrsSetupG();yield 'roadside';
  // the buildings' plots (js/nwcityb.js), before the tiles are made again: the ground is levelled to them
  yield* nstLayout(C);  // (its station's hall and forecourt, as plots, ahead of the others: js/nwstation.js)
  yield* ncsLayout(C);  // (its castle, its pieces as plots: js/nwcastle.js)
  yield* ncbPlots(C);yield 'buildings';
  yield* npkLayout(C);  // (its riverside parks: paths, trees, benches, footbridges, js/nwpark.js)
  yield* nsqLayout(C);  // (its market square: paving, a clock tower, stalls, js/nwsquare.js)
  // what was worked out from the ground before: the tiles, the far view's patches and the plants over the city
  const m=120,X0=b[0]-m,Z0=b[1]-m,X1=b[2]+m,Z1=b[3]+m;
  for(const ch of [...chunks.values()]){const x0=ch.cx*CH,z0=ch.cz*CH;if(x0+CH>X0&&x0<X1&&z0+CH>Z0&&z0<Z1)unloadChunk(ch);}
  for(const k of [...NWF.patches.keys()]){const [L,i,j]=k.split(':').map(Number);if(L>1)continue;const P=NWF_SIZE(L),x0=i*P,z0=j*P;if(x0+P>X0&&x0<X1&&z0+P>Z0&&z0<Z1)NWF.patches.delete(k);}NWF.key='';
  for(const [k,c] of [...NWP.C])if(c.x0+CH>X0&&c.x0<X1&&c.z0+CH>Z0&&c.z0<Z1)NWP.C.delete(k);NWP.dirty=true;
  C.stats={roads:made.length,km:+(made.reduce((a,E)=>a+E.len,0)/1000).toFixed(1),junctions:newJ.length,deadEnds:NRD.ends.length-e0,pieces:pieces.length};}
const NWF_SIZE=L=>NWF_LV[L].c*NWF_N;

// how much (x, z) is in a city whose streets are built (0 or 1: its outline, from the grower's raster; no farmland, few wild
// trees: ntwIn, js/nwtown.js)
function ncyLand(x,z){for(const C of NCY.cities.values()){if(C.state!=='built'||!ncyNear(C,x,z,0))continue;const G=C.G.raster,k=G.cell(x,z);if(k>=0&&G.bar[k]!==3)return 1;}return 0;}
/* (console) each city: how far its streets have got, what was made, how long it took (work: script time over all frames) */
function ncyCheck(){return [...NCY.cities.values()].map(C=>({city:C.name,state:C.state,...(C.stats||{}),plan:C.G&&C.G.stats,workMs:Math.round(C.work),worstFrameMs:+(C.worst||0).toFixed(1),wallS:C.wall?+(C.wall/1000).toFixed(1):null}));}

export {NCY_NEAR,NCY_MS,NCY_DARK,NCY_RF,NCY_HSW,NCY_TJ,NCY_CUT,NCY_MIN,NCY,ncyRes,ncyIn,ncyCum,ncySlice,ncyRadials,
  ncyExtend,ncyCity,ncyNear,updateNwCity,ncyPending,ncyJob,NWF_SIZE,ncyCheck,NSG,ncyLand,NCY_RING,NCY_TJ2,NCY_CLR};

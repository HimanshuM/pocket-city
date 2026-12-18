/* ---------- new world traffic ---------- */
import {CAR_COLS,NEW_WORLD,OPT,R0,clamp,pick,wrapA} from './util.js';
import {nwPlace} from './nwregion.js';
import {camera} from './renderer.js';
import {obbDist} from './collision.js';
import {CAR_TYPES,detach,disposeCar,freeCars,makeCar,pickCarType,traffic} from './cars.js';
import {bikeLean} from './bikes.js';
import {player} from './player.js';
import {carHorn} from './audio.js';
import {fadeDark} from './interiors.js';
import {NRD,NRD_CLS,NRD_STEP,NRD_Y,nrdAt,nrdSurf} from './nwroads.js';
import {NXW,nxwAt} from './nwxway.js';
import {ncyLand} from './nwcity.js';
import {ncbBusy} from './nwcityb.js';
import {NSL,nslLight,nslOff,nslWants,ntrPathX} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step R4 of docs/new-world-build.md (2026-12-15): traffic on the new world's roads (js/nwroads.js, js/nwxway.js).
   - The network (ntfSetup, made once the roads are): every lane of every road is a path (ntfPath: points about 2 m
     apart with distances, heights and a speed limit at each from its bends); a road is cut into pieces where junctions
     are, and the pieces are joined by turns (cubic curves from one lane's end to the next one's start) at junction
     nodes (NTF.nodes: the T-junctions and crossroads of NRD.juncs) and by U-turns round the turning circle at a dead end.
     An expressway's way is its outer lane (NTF_OL from its middle; the inner lane is NTF_LW further left, c.nwt.lo),
     cut wherever a slip road leaves (a diverge: the piece goes on, or onto the slip road) or joins it (a merge); a slip
     road's lane is worked out in the expressway's frame where it's beside it, so it eases smoothly out of the outer
     lane and back into it (ntfBlend). Slip roads are one way, their two halves meeting the link roads at the middle
     (no going straight through: off the expressway you leave it).
   - A car (c.nwt: q, the paths ahead of it, at least NTF_PLAN m of them, chosen as they're added (ntfChoose); s how far
     along the first) looks along them for the first thing in the way (any car close to its lane, you on foot) and keeps
     a gap, and slows for bends ahead (each point's limit). At a junction it gives way (ntfCanGo: never into a junction
     a car already in it would cross near the same time; to the main road, and to those of the same kind arriving
     sooner); at a toll plaza it stops and pays (the arm lifts: Z.tq, updateTolls in js/nwxway.js); joining an expressway
     it waits for a gap in the outer lane before it starts in (ntfMergeOk) and matches its speed; on the expressway it
     overtakes in the inner lane when held up and comes back when there's room (ntfLaneClear), and is in the outer lane
     in good time for its exit (or doesn't take it) or the end.
   - Cars appear and vanish out of sight (out of view, NTF_R0 to NTF_R1 from you; gone beyond NTF_DROP, or out of view
     beyond NTF_FAR), as many as the Traffic setting allows for the lanes near you (more on an expressway); the mix of
     cars is the island's (NW.LOOKS' cars, nwPlace); no two-wheelers on expressways, their slip roads and the roads to them.
   - They're ordinary traffic cars (in `traffic`, c.src 'traffic': wheels, lights, a driver, crashes and dents; you can
     take one), skipped by updateTraffic (c.nwt). A crash (c.knock) or being taken ends c.nwt; c.nwr stays, so after a
     crash its driver finds its lane again here (ntfFit, ntfPlan, ntfRecover: from js/crash.js) or leaves it in the road.
   ntfCheck() in the console: the network's paths, nodes and joins. */
const NTF_LW=3.65,NTF_OL=NRD_CLS.mway.med+NRD_CLS.mway.lw*1.5,NTF_ML=1.8;  // (lanes: an expressway's lane width and its outer lane's middle from its middle; a two-way road's lanes from its middle)
const NTF_TOWN=50/3.6,NTF_V={main:80/3.6,mway:110/3.6,slip:60/3.6},NTF_LAT=2.4,NTF_ACC=2.3,NTF_BRK=4.5,NTF_PLAN=450;  // (cruising speeds m/s; sideways acceleration round bends; accelerating and braking; how far ahead a car's way is chosen)
const NTF_R0=280,NTF_R1=900,NTF_FAR=1000,NTF_DROP=1300,NTF_PER=110,NTF_SR0=90,NTF_SR1=320,NTF_SFAR=400,NTF_CITYK=1.7;  // (in a built city: NTF_CITYK times the Traffic setting, scaled by its district, ncbBusy)
  // (a city's or town's streets keep their cars nearer you: NTF_SR0..NTF_SR1, gone beyond NTF_SFAR)  // (where new cars appear; out of view beyond NTF_FAR they go; a car for every NTF_PER m of lane near you)
const NTF={walk:[],cars:[],paths:[],nodes:[],spawn:[],cum:null,grid:new Map(),ver:-1,n:0,want:0,tw:0,id:0,ms:0};
let _ntfnfFresh=true;

// a path through points D ([x, z, y] each): distances, and a speed limit at each point from the bend there (at most v);
// o its other properties
function ntfPath(D,v,o){const n=D.length,x=new Float32Array(n),z=new Float32Array(n),y=new Float32Array(n),s=new Float32Array(n),vl=new Float32Array(n);
  for(let i=0;i<n;i++){x[i]=D[i][0];z[i]=D[i][1];y[i]=D[i][2];if(i)s[i]=s[i-1]+Math.hypot(x[i]-x[i-1],z[i]-z[i-1]);}
  let j=0,k=0;
  for(let i=0;i<n;i++){while(j<i&&s[i]-s[j+1]>=6)j++;if(k<i)k=i;while(k<n-1&&s[k]-s[i]<6)k++;
    const ax=x[j],az=z[j],bx=x[i],bz=z[i],cx=x[k],cz=z[k],ar=Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax));
    const R=ar<1e-6||j===i||k===i?1e9:Math.hypot(bx-ax,bz-az)*Math.hypot(cx-bx,cz-bz)*Math.hypot(cx-ax,cz-az)/(2*ar);vl[i]=Math.min(v,Math.sqrt(NTF_LAT*R));}
  return Object.assign({n,x,z,y,s,vl,len:s[n-1],next:[],node:null,lanes:1,nob:false},o);}
// (a road's lane between its points a and b, going dir (+1: up its points), l m to the right of the way it goes)
function ntfWay(E,dir,a,b,l,v,o){const D=[];for(let i=dir>0?a:b;dir>0?i<=b:i>=a;i+=dir)D.push([E.pts[i][0]+E.nrm[i][0]*dir*l,E.pts[i][1]+E.nrm[i][1]*dir*l,E.y[i]+NRD_Y]);
  const P=ntfPath(D,v,Object.assign({E,dir,a,b},o));
  // (through a town, where the road has pavements: a town's pace, eased in and out over 40 m)
  if(E.pv&&!E.C.pv){const n=P.n,inT=new Uint8Array(n);let any=false;for(let k=0;k<n;k++){const i=dir>0?a+k:b-k;if(E.pv[0][i]>0||E.pv[1][i]>0){inT[k]=1;any=true;}}
    if(any)for(let k=0;k<n;k++){let d=1e9;for(let j=Math.max(0,k-20);j<=Math.min(n-1,k+20);j++)if(inT[j])d=Math.min(d,Math.abs(P.s[j]-P.s[k]));if(d<1e8)P.vl[k]=Math.min(P.vl[k],NTF_TOWN+(v-NTF_TOWN)*clamp(d/40,0,1));}}
  return P;}  // (a, b: its first and last points' numbers on the road, a < b, whichever way it goes)
// a point in an expressway's frame: xs metres along it, off to the right of its middle
function ntfXf(X,xs,off){const p=nxwAt(X,xs);return [p.x+p.nx*off,p.z+p.nz*off,p.y+NRD_Y];}
// an expressway's outer lane going d from xs xa to xb (xa < xb), its end points exactly there
function ntfXWay(X,d,xa,xb){const D=[],xs=[],ia=nrdAt(X.s,xa),ib=nrdAt(X.s,xb);
  const add=q=>{D.push(ntfXf(X,q,d*NTF_OL));xs.push(q);};add(xa);for(let i=ia;i<=ib;i++)if(X.s[i]>xa+0.3&&X.s[i]<xb-0.3)add(X.s[i]);add(xb);
  if(d<0){D.reverse();xs.reverse();}return ntfPath(D,NTF_V.mway,{E:X,X,xd:d,xs:Float32Array.from(xs),lanes:2,nob:true});}
// a slip road's lane where it's beside its expressway: the slip road's middle (|o| from the expressway's) eased into the
// outer lane's over its last stretch (smoothly: the offset's slope matches at NTF_B1)
const NTF_B1=14;
function ntfBlend(a,O0){if(a>=NTF_B1)return a;const t=clamp((a-O0)/(NTF_B1-O0),0,1);return a-(O0-NTF_OL)*(1-t)*(1-t);}
// a slip road's half from point a to b going dir: in the expressway's frame where it's beside it
function ntfSlipWay(E,dir,a,b,o){const X=E.att.X,sg=E.att.sg,O0=X.C.hw-E.C.hw,D=[],xs=[];
  for(let i=dir>0?a:b;dir>0?i<=b:i>=a;i+=dir){const oi=E.att.o[i];
    if(!isNaN(oi)&&Math.abs(oi)<30){const [x,z]=ntfXf(X,E.xs[i],sg*ntfBlend(Math.abs(oi),O0));D.push([x,z,E.y[i]+NRD_Y]);}
    else D.push([E.pts[i][0],E.pts[i][1],E.y[i]+NRD_Y]);xs.push(E.xs[i]);}
  const P=ntfPath(D,NTF_V.slip,Object.assign({E,dir,a,b,X,xd:sg,xs:Float32Array.from(xs),nob:true},o));
  // (beside the expressway its limit is the expressway's, so a car joining it gets up to speed)
  for(let k=0;k<P.n;k++){const i=dir>0?a+k:b-k,oi=E.att.o[i];if(!isNaN(oi)&&Math.abs(oi)<22)P.vl[k]=Math.max(P.vl[k],Math.min(NTF_V.mway,Math.sqrt(NTF_LAT*1e4)));}
  return P;}
// the turn from path P's end to path Q's start through a junction: a cubic curve (straight on: a straight line)
function ntfTurn(P,Q,N){const n=P.n,ax=P.x[n-1],az=P.z[n-1],ay=P.y[n-1],bx=Q.x[0],bz=Q.z[0],by=Q.y[0];
  let tx=ax-P.x[n-2],tz=az-P.z[n-2],l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;let ux=Q.x[1]-bx,uz=Q.z[1]-bz;l=Math.hypot(ux,uz)||1;ux/=l;uz/=l;
  const k=Math.hypot(bx-ax,bz-az)*0.45,p1=[ax+tx*k,az+tz*k],p2=[bx-ux*k,bz-uz*k],D=[];
  for(let i=0;i<=24;i++){const t=i/24,m=1-t,w=[m*m*m,3*m*m*t,3*m*t*t,t*t*t];D.push([w[0]*ax+w[1]*p1[0]+w[2]*p2[0]+w[3]*bx,w[0]*az+w[1]*p1[1]+w[2]*p2[1]+w[3]*bz,ay+(by-ay)*t]);}
  ntfOnSurf(D);
  return ntfPath(D,Math.min(P.vl[n-1],Q.vl[0]),{node:N,turn:true,to:Q,nob:Q.nob});}
// (a turn's points lifted or lowered onto the road's surface: on a slope a junction or turning circle isn't the straight line
// between its ends. The surface looked up at a few points, what it adds to the line spread between them)
function ntfOnSurf(D){const n=D.length,K=[0],add=[0];for(let i=Math.max(1,Math.round(n/6));i<n-1;i+=Math.max(1,Math.round(n/6)))K.push(i);K.push(n-1);
  for(let j=1;j<K.length-1;j++){const q=D[K[j]],sf=nrdSurf(q[0],q[1],q[2]+1.5);add.push(sf!==null&&Math.abs(sf-q[2])<2.5?sf-q[2]:0);}add.push(0);
  for(let j=0;j+1<K.length;j++)for(let i=K[j];i<=K[j+1];i++){const t=(i-K[j])/((K[j+1]-K[j])||1);D[i][2]+=add[j]+(add[j+1]-add[j])*t;}}
// round a dead end's turning circle (centre cx, cz, radius R), anticlockwise as traffic on the right does, from P's end to Q's start
function ntfRing(P,Q,cx,cz,R){const n=P.n,a=[P.x[n-1],P.z[n-1]],b=[Q.x[0],Q.z[0]],ta=[a[0]-P.x[n-2],a[1]-P.z[n-2]],tb=[Q.x[1]-b[0],Q.z[1]-b[1]];
  {const l=Math.hypot(...ta)||1;ta[0]/=l;ta[1]/=l;const m=Math.hypot(...tb)||1;tb[0]/=m;tb[1]/=m;}
  const t1=Math.atan2(a[1]+ta[1]*3-cz,a[0]+ta[0]*3-cx),t2=Math.atan2(b[1]-tb[1]*3-cz,b[0]-tb[0]*3-cx);let D=t1-t2;while(D<0.9)D+=Math.PI*2;
  let raw=[a,[a[0]+ta[0]*3,a[1]+ta[1]*3]];for(let t=t1-0.3;t>t1-D+0.3;t-=0.05)raw.push([cx+Math.cos(t)*R,cz+Math.sin(t)*R]);raw.push([b[0]-tb[0]*3,b[1]-tb[1]*3],b);
  for(let pass=0;pass<3;pass++){const o=raw;raw=[o[0]];for(let i=0;i+1<o.length;i++){const p=o[i],q=o[i+1];raw.push([p[0]*0.75+q[0]*0.25,p[1]*0.75+q[1]*0.25],[p[0]*0.25+q[0]*0.75,p[1]*0.25+q[1]*0.75]);}raw.push(o[o.length-1]);}  // (corners rounded: Chaikin)
  const y=P.y[n-1],D2=[raw[0].concat(y)];for(let i=1;i<raw.length;i++){const q=D2[D2.length-1];if(Math.hypot(raw[i][0]-q[0],raw[i][1]-q[1])<0.8&&i<raw.length-1)continue;D2.push([raw[i][0],raw[i][1],y]);}
  {const yb=Q.y[0],m=D2.length-1;D2.forEach((q,i)=>q[2]=y+(yb-y)*i/Math.max(1,m));ntfOnSurf(D2);}
  return ntfPath(D2,6,{turn:true,uturn:true,to:Q,nob:P.nob});}

// the network, from the built roads
function* ntfSetupG(){let t0=performance.now(),work=0;const paths=[],nodes=[],spawn=[],grid=new Map();
  const pause=function*(){work+=performance.now()-t0;yield;t0=performance.now();};
  const R=NRD.roads,add=P=>{paths.push(P);return P;},slip=NRD_CLS.slip;  // (a city's streets too: js/nwcity.js)
  // junction nodes: the side roads meeting one road at one point (a crossroads where two meet it from either side)
  for(const J of NRD.juncs){let N=nodes.find(N=>N.M===J.M&&Math.abs(N.im-J.im)<=3);if(!N)nodes.push(N={M:J.M,im:J.im,x:J.x,z:J.z,y:J.y,J:[],ins:[],outs:[]});N.J.push(J);}
  for(const N of nodes)N.sig=nslWants(N.M,N.J)?{off:nslOff(N.x,N.z)}:null;  // (traffic lights at a city's busy junctions: js/nwsignals.js)
  // (no two-wheelers on an expressway, its slip roads or a road to one)
  const nob=E=>E.C.dual||E.C===slip||E.jn.some(j=>j.M.C===slip);
  const ends=[];  // (dead ends: [road, the way in, the way out])
  let ny=0;for(const E of R){if(++ny%25===0)yield* pause();if(E.C.dual)continue;const n=E.n,g=N=>Math.ceil((Math.max(...N.J.map(J=>J.S.C.hw))+5)/NRD_STEP);
    // where its pieces end: at the junctions on it, at the junctions it ends in, at its turning circles
    const cuts=nodes.filter(N=>N.M===E).map(N=>[N.im-g(N),N.im+g(N),N]).sort((p,q)=>p[0]-q[0]);
    const endOf=k=>{const j=E.jn.find(j=>j.k===k);if(j){const N=nodes.find(N=>N.M===j.M&&Math.abs(N.im-j.im)<=3);return {N,c:Math.ceil((j.M.C.hw+1.8)/NRD_STEP)};}
      if(E.live.has(k))return {live:true,c:0};const t=Math.sqrt(E.C.rt*E.C.rt-E.C.hw*E.C.hw);return {dead:true,c:Math.ceil(t/NRD_STEP)};};
    const e0=endOf(0),e1=endOf(n-1),rng=[];let a=e0.c,sN=e0.N||null;
    for(const [u,w,N] of cuts){rng.push([a,u,sN,N]);a=w;sN=N;}rng.push([a,n-1-e1.c,sN,e1.N||null]);
    const isSlip=E.C===slip,lanes=isSlip?[E.att.sg]:[1,-1];
    for(const [ra,rb,NA,NB] of rng){if(rb-ra<2)continue;
      for(const dir of lanes){
        const P=add(isSlip?ntfSlipWay(E,dir,ra,rb):ntfWay(E,dir,ra,rb,E.C.lane||NTF_ML,E.C.v||NTF_V.main,{nob:nob(E)}));P.nob=nob(E);
        const Nin=dir>0?NB:NA,Nout=dir>0?NA:NB;P.node=Nin;
        if(Nin)Nin.ins.push(P);if(Nout)Nout.outs.push(P);
        if(isSlip){if(dir>0?ra===e0.c&&!NA:rb===n-1-e1.c&&!NB)P.exit=true;if(dir>0?rb===n-1&&!NB:ra===0&&!NA)P.merge=true;}
        else{if(dir>0&&rb===n-1-e1.c&&e1.dead)ends.push({E,k:n-1,inn:P});if(dir<0&&ra===e0.c&&e0.dead)ends.push({E,k:0,inn:P});
          if(dir<0&&rb===n-1-e1.c&&e1.dead)ends.push({E,k:n-1,out:P});if(dir>0&&ra===e0.c&&e0.dead)ends.push({E,k:0,out:P});}}}
    // (a ring whose two ends meet, the market square's: on round past its seam)
    if(E.closed){const W=paths.filter(P=>P.E===E&&!P.turn);for(const d of [1,-1]){const A=W.find(P=>P.dir===d&&(d>0?P.b===n-1:P.a===0)),B=W.find(P=>P.dir===d&&(d>0?P.a===0:P.b===n-1));if(A&&B&&A!==B&&!A.node)A.next.push({P:B,w:1});}}}
  // the expressways: their outer lanes cut where slip roads leave and join
  for(const X of R){if(!X.C.dual)continue;const S=R.filter(E=>E.att&&E.att.X===X),t=Math.sqrt(X.C.rt*X.C.rt-X.C.hw*X.C.hw);
    const xa0=X.live.has(0)?0:t,xb0=X.live.has(X.n-1)?X.len:X.len-t;
    for(const d of [1,-1]){const ev=[];  // ([xs, kind, slip road])
      for(const E of S){if(E.att.sg!==d)continue;const xi=E.xs[0],xo=E.xs[E.n-1];ev.push(d>0?[xi,'off',E]:[xo,'off',E],d>0?[xo,'on',E]:[xi,'on',E]);}
      ev.sort((p,q)=>(p[0]-q[0])*d);const cuts=[...ev.map(e=>e[0])].filter(x=>x>xa0+5&&x<xb0-5),seq=d>0?[xa0,...cuts,xb0]:[xb0,...cuts,xa0],pcs=[];
      for(let i=0;i+1<seq.length;i++){const lo=Math.min(seq[i],seq[i+1]),hi=Math.max(seq[i],seq[i+1]);pcs.push(add(ntfXWay(X,d,lo,hi)));}
      for(let i=0;i+1<pcs.length;i++)pcs[i].next.push({P:pcs[i+1],w:1});
      for(const [x,kind,E] of ev){const k=pcs.findIndex((P,i)=>i>0&&Math.abs((d>0?P.xs[0]:P.xs[0])-x)<0.5);if(k<0)continue;
        const W=paths.find(P=>P.E===E&&(kind==='off'?P.exit:P.merge));if(!W)continue;
        if(kind==='off'){pcs[k-1].next.push({P:W,w:0.3});pcs[k-1].div=W;}else{W.next.push({P:pcs[k],w:1});W.xm=W.xs[W.n-1];}}
      ends.push(d>0?{E:X,k:X.n-1,inn:pcs[pcs.length-1]}:{E:X,k:0,inn:pcs[pcs.length-1]});ends.push(d>0?{E:X,k:0,out:pcs[0]}:{E:X,k:X.n-1,out:pcs[0]});}}
  // the U-turns round each dead end's turning circle
  yield* pause();ny=0;for(const e of ends){if(++ny%40===0)yield* pause();if(!e.inn)continue;const o=ends.find(f=>f.out&&f.E===e.E&&f.k===e.k);if(!o)continue;const E=e.E,[cx,cz]=E.pts[e.k],r=E.C.dual?NTF_OL+1.6:E.C.rt-4;
    e.inn.next.push({P:o.out,T:ntfRing(e.inn,o.out,cx,cz,r),w:1});}
  // the turns through each junction: from every way in to every way out but back the way it came, or straight on along a slip road
  ny=0;for(const N of nodes){if(++ny%15===0)yield* pause();for(const P of N.ins){P.pri=P.E===N.M?1:0;
    for(const Q of N.outs){if(Q.E===P.E&&(Q.dir!==P.dir||P.E.C===slip))continue;
      const w=Q.E===P.E?3:P.E.C===slip?(Q.E.jn.some(j=>j.M.C!==slip)?3:0.3):Q.E.jn.some(j=>j.M.C===slip)&&P.E.C!==slip&&N.M.C!==slip?0.5:1;
      P.next.push({P:Q,T:ntfTurn(P,Q,N),w});}}}
  // the toll plazas on the ways on
  for(const Z of NXW.plazas){const P=paths.find(P=>P.E===Z.E&&!P.turn&&Z.i>=P.a&&Z.i<=P.b);if(P){const k=P.dir>0?Z.i-P.a:P.b-Z.i;P.toll={s:P.s[clamp(k,0,P.n-1)],Z};}}
  // where a car joining from a slip road must have its gap: where its lane starts into the outer lane (|o| under NTF_B1)
  for(const P of paths)if(P.merge){const E=P.E;let k=P.n-1;while(k>0){const i=P.dir>0?P.a+k:P.b-k,oi=E.att.o[i];if(isNaN(oi)||Math.abs(oi)>=NTF_B1)break;k--;}P.sB=P.s[k];}
  // where new cars may appear (every 25 m of every lane, by how busy its kind of road is), and a grid of the lanes' points (ntfFit)
  ny=0;for(const P of paths){if(++ny%300===0)yield* pause();if(P.turn)continue;const w=P.lanes>1?2:P.E.C===slip?0.35:P.E.C.pv?0.2:P.E.jn.length?0.4:0.6;  // (an expressway busiest, a main road less, slip roads and the roads to them least)
    for(let s=12;s<P.len-12;s+=25){const k=ntfIdx(P,s);spawn.push({P,s,x:P.x[k],z:P.z[k],w});}
    for(let k=0;k<P.n;k+=2){const key=Math.floor(P.x[k]/40)+','+Math.floor(P.z[k]/40);let L=grid.get(key);if(!L)grid.set(key,L=[]);L.push(P,k);}}
  // swapped in: the cars already about find their lanes on it again (else they go)
  Object.assign(NTF,{paths,nodes,spawn,grid,cum:null,ver:NRD.ms,ms:work+performance.now()-t0});
  for(const c of NTF.cars.slice()){const f=ntfFit(c);if(!f){ntfDrop(c);continue;}const C=c.nwt;Object.assign(C,{q:[f.P],s:f.s,lo:f.lo,loT:f.lo,lov:0,go:false,sgo:false,wait:0,prev:null});ntfPlan(c);}}
// the whole network at once (the console, the first time); in play it's worked out a few milliseconds a frame (NTF.job)
function ntfSetup(){const g=ntfSetupG();while(!g.next().done);NTF.job=null;}
// (the point before distance s on path P: a few steps on from where the last search on it ended, which is nearly always
// close, else a binary search)
const ntfIdx=(P,s)=>{const S=P.s,n=P.n;s=clamp(s,0,P.len);let k=P._k||0;if(k>n-2)k=Math.max(0,n-2);
  if(s>=S[k]){for(let e=0;e<6&&k<n-2;e++){if(s<S[k+1]){P._k=k;return k;}k++;}if(k>=n-2&&s>=S[n-2]){P._k=n-2;return n-2;}}
  let a=0,b=n-1;while(b-a>1){const m=(a+b)>>1;if(S[m]<=s)a=m;else b=m;}P._k=a;return a;};
// a point on path P at s, lo metres to the left of its lane: o.x, z, y, its way (tx, tz), grade g, speed limit vl
function ntfAt(P,s,lo,o){const i=ntfIdx(P,s),j=Math.min(i+1,P.n-1),a=i===j?0:clamp((s-P.s[i])/(P.s[j]-P.s[i]||1),0,1);
  let tx=P.x[j]-P.x[i],tz=P.z[j]-P.z[i];const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
  const x=P.x[i]+(P.x[j]-P.x[i])*a,z=P.z[i]+(P.z[j]-P.z[i])*a;o.x=x+tz*lo;o.z=z-tx*lo;o.y=P.y[i]+(P.y[j]-P.y[i])*a;o.tx=tx;o.tz=tz;o.g=i===j?0:(P.y[j]-P.y[i])/l;o.vl=P.vl[i]+(P.vl[j]-P.vl[i])*a;return o;}
// d metres along car c's way ahead (behind, if d < 0, as far as the piece it came off)
function ntfAhead(c,d,o,lo){const C=c.nwt,q=C.q;let s=C.s+d;const L=P=>lo!==undefined&&P.lanes>1?lo:P.lanes>1?C.lo:0;
  if(s<0&&C.prev&&C.prev.lanes===q[0].lanes)return ntfAt(C.prev,C.prev.len+s,L(C.prev),o);
  for(let k=0;k<q.length;k++){const P=q[k];if(s<=P.len||k===q.length-1)return ntfAt(P,s,L(P),o);s-=P.len;}}
// where to go at the end of path P (a two-wheeler not onto an expressway's roads)
function ntfChoose(P,c,noExit){let o=P.next;if(c&&c.T.bike)o=o.filter(x=>!x.P.nob);if(noExit)o=o.filter(x=>!x.P.exit);if(!o.length)o=P.next;if(!o.length)return null;
  let t=0;for(const x of o)t+=x.w;let r=R0()*t;for(const x of o){if(r<x.w)return x;r-=x.w;}return o[o.length-1];}
// keep the way ahead chosen at least NTF_PLAN m
function ntfPlan(c,noExit){const C=c.nwt,q=C.q;let L=q[0].len-C.s;for(let k=1;k<q.length;k++)L+=q[k].len;
  while(L<NTF_PLAN){const P=q[q.length-1];let add=[];if(P.turn)add=[P.to];else{const x=ntfChoose(P,c,noExit);if(!x)break;add=x.T?[x.T,x.P]:[x.P];}
    for(const Q of add){q.push(Q);L+=Q.len;}}}

// the times (s from now) a car would be at points of its way through node N
function ntfTimes(c,N,v){const C=c.nwt,q=C.q,out=[];v=Math.max(v,3);
  if(!q[0].turn&&q[0].node===N&&q[1]&&q[1].turn){const rem=q[0].len-C.s,T=q[1];for(let i=0;i<T.n;i+=2)out.push(T.x[i],T.z[i],(rem+T.s[i])/v);}
  else if(q[0].turn&&q[0].node===N){const T=q[0];for(let i=0;i<T.n;i+=2)if(T.s[i]>=C.s-2)out.push(T.x[i],T.z[i],Math.max(0,T.s[i]-C.s)/v);}
  return out;}
// is car o (in a junction) where it is now within reach of way A? (whenever we'd get there: it may be held up there)
function ntfIn(A,o){const q=o.obj.position;for(let i=0;i<A.length;i+=3)if(Math.abs(A[i]-q.x)<4.2&&Math.abs(A[i+1]-q.z)<4.2)return true;return false;}
function ntfClash(A,B){for(let i=0;i<A.length;i+=3)for(let j=0;j<B.length;j+=3)if(Math.abs(A[i+2]-B[j+2])<2.4&&Math.abs(A[i]-B[j])<3.4&&Math.abs(A[i+1]-B[j+1])<3.4)return true;return false;}
// may car c go into the junction its way ends at?
function ntfCanGo(c,force){const C=c.nwt,P=C.q[0],N=P.node,rem=P.len-C.s,mine=ntfTimes(c,N,Math.max(c.v,4)),eta=rem/Math.max(c.v,4),town=!N.sig&&N.J.some(J=>J.S.C.pv);
  for(const o of NTF.cars){if(o===c||!o.nwt)continue;const O=o.nwt,Q=O.q[0];
    if(Q.turn){if(Q.node===N&&(ntfClash(mine,ntfTimes(o,N,o.v))||ntfIn(mine,o)))return false;continue;}
    if(Q.node!==N)continue;const orem=Q.len-O.s;if(orem>Math.max(45,o.v*7))continue;  // (a car coming fast counts from further off)
    if(force){if(orem/Math.max(o.v,1)<3.5&&ntfClash(mine,ntfTimes(o,N,Math.max(o.v,4))))return false;continue;}  // (after a long wait: only nothing in the junction in its way, nothing about to cross its path)
    if(N.sig&&!O.sgo&&nslLight(Q)!=='g')continue;  // (one held by its red light)
    if(town&&Q.pri>P.pri)return false;  // (a town's junction: a side street's car waits till nothing's coming along the road it joins)
    const oeta=orem/Math.max(o.v,3),first=Q.pri>P.pri||Q.pri===P.pri&&(O.go||oeta<eta-0.3||Math.abs(oeta-eta)<=0.3&&O.id<C.id);
    if(first&&ntfClash(mine,ntfTimes(o,N,o.v)))return false;}
  return true;}

// the cars near (x, z) this frame (NTF.near: 100 m cells)
const _ntfnb=new Map();
function ntfNearBuild(){_ntfnb.clear();const put=o=>{if(!o||!o.obj)return;const k=Math.floor(o.obj.position.x/100)*4096+Math.floor(o.obj.position.z/100);let L=_ntfnb.get(k);if(!L)_ntfnb.set(k,L=[]);L.push(o);};
  for(const o of traffic)put(o);for(const o of freeCars)put(o);if(player.car&&!player.car.src)put(player.car);if(player.car&&traffic.indexOf(player.car)<0&&freeCars.indexOf(player.car)<0)put(player.car);}
function ntfNear(x,z,out){out.length=0;const gx=Math.floor(x/100),gz=Math.floor(z/100);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const L=_ntfnb.get((gx+i)*4096+gz+j);if(L)for(const o of L)out.push(o);}return out;}
// is car c's lane lo clear from `back` m behind it to `fwd` m ahead (for a lane change)?
const _ntflc={};
// (a car behind in that lane must be far enough back to slow to its speed gently; one ahead far enough on to be caught up gently)
const ntfBack=(c,o,v,ov)=>c.T.hl+o.T.hl+4+(ov>v?(ov-v)*(ov-v)/5+ov*0.6:ov*0.3),ntfFwd=(c,o,v,ov)=>c.T.hl+o.T.hl+4+Math.max(0,v-ov)*2.5+v*0.3;
function ntfLaneClear(c,lo,cand){const y=c.obj.position.y,v=c.v;
  for(let d=-130;d<=70;d+=3){ntfAhead(c,d,_ntflc,lo);for(const o of cand){if(o===c)continue;const op=o.obj.position;if(Math.abs(op.x-_ntflc.x)>7||Math.abs(op.z-_ntflc.z)>7||Math.abs(op.y-y)>3||obbDist(_ntflc.x,_ntflc.z,o)>c.T.hw+0.45)continue;
    const ov=Math.max(0,o.v||0);if(d<0?-d<ntfBack(c,o,v,ov):d<ntfFwd(c,o,v,ov))return false;}}
  return true;}
// may a car on a way on join its expressway's outer lane now? (a gap there wide enough for both, allowing for how fast each goes);
// and how fast it should go meanwhile (falling in behind a car beside it or letting a faster one by)
const _ntfmg={};
function ntfMergeOk(c,cand){const C=c.nwt,P=C.q[0],X=P.X,k=ntfIdx(P,C.s),xm=P.xs[k],d=P.xd,y=c.obj.position.y;let ok=true,vt=1e9;
  for(let u=-160;u<=50;u+=3.5){const xs=xm+u*d;if(xs<0||xs>X.len)continue;const [x,z]=ntfXf(X,xs,d*NTF_OL);
    for(const o of cand){if(o===c)continue;const op=o.obj.position;if(Math.abs(op.x-x)>7||Math.abs(op.z-z)>7||Math.abs(op.y-y)>3||obbDist(x,z,o)>1.6)continue;const ov=Math.max(0,o.v||0);
      if(u>=0&&u<ntfFwd(c,o,c.v,ov)){ok=false;vt=Math.min(vt,Math.max(0,ov-2));}
      if(u<0&&-u<ntfBack(c,o,c.v,ov)){ok=false;if(ov>c.v&&-u<c.T.hl+o.T.hl+25)vt=Math.min(vt,Math.max(0,ov-4));}}}
  _ntfmg.ok=ok;_ntfmg.vt=vt;return _ntfmg;}
// is (x, z) in front of the camera (roughly in view)?
function ntfSeen(x,z){const p=camera.position,dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);if(d<60)return true;if(d>1400)return false;
  const e=camera.matrixWorld.elements,fx=-e[8],fz=-e[10],fl=Math.hypot(fx,fz)||1;return (dx*fx+dz*fz)/(d*fl)>0.3;}

// a new car at point A of the network (car type from the island's mix; no two-wheelers where they aren't allowed)
function ntfSpawn(A){const P=A.P,p=ntfAt(P,A.s,0,{}),look=nwPlace(p.x,p.z),mix=look&&look.look&&look.look.cars;
  let type=null;for(let tr=0;tr<4&&!type;tr++){let t;if(mix){const ks=Object.keys(mix).filter(k=>CAR_TYPES[k]);let w=0;for(const k of ks)w+=mix[k];let r=R0()*w;t=ks[ks.length-1];for(const k of ks){if(r<mix[k]){t=k;break;}r-=mix[k];}}else t=pickCarType(R0);
    if(!(CAR_TYPES[t].bike&&P.nob))type=t;}
  if(!type)type='sedan';
  const c=makeCar(pick(CAR_COLS,R0),type,true);c.src='traffic';traffic.push(c);c.obj.rotation.order='YXZ';c.nwr=true;
  const lo=P.lanes>1&&R0()<0.4?NTF_LW:0;c.nwt={id:NTF.id++,q:[P],s:A.s,lo,loT:lo,lov:0,k:0.9+R0()*0.18,go:false,wait:0,honk:0,lt:0,stuck:0,prev:null};
  ntfPlan(c);c.v=Math.min(p.vl,NTF_V.main)*0.85;c.acc=0;NTF.cars.push(c);ntfPose(c,0.016);return c;}
// a car put away
function ntfDrop(c){const i=NTF.cars.indexOf(c);if(i>=0)NTF.cars.splice(i,1);const j=traffic.indexOf(c);if(j>=0){traffic.splice(j,1);disposeCar(c);}c.nwt=null;}
// a car placed where it is on its way (and turned a little while it changes lane)
const _ntfpo={};
function ntfPose(c,dt){const C=c.nwt,p=ntfAt(C.q[0],C.s,C.q[0].lanes>1?C.lo:0,_ntfpo),o=c.obj,h=Math.atan2(-p.tx,-p.tz)+Math.atan2(C.lov,Math.max(c.v,2));
  if(C.h!==undefined){const w=wrapA(h-C.h)/Math.max(dt,0.016);c.wsteer=clamp(w*c.T.hl*2/Math.max(c.v,1),-0.5,0.5);if(c.T.bike){c.lean=(c.lean||0)+(bikeLean(w,c.v)-(c.lean||0))*(1-Math.exp(-dt*6));o.rotation.z=c.lean;}}
  C.h=h;c.h=h;o.position.set(p.x,p.y,p.z);o.rotation.y=h;o.rotation.x=Math.atan(p.g||0);}

const _ntfah={},_ntfav={},_ntfcand=[],_ntfnb2=[],_ntfmgl=[];
function updateNwTraffic(dt,F){
  if(!NEW_WORLD||!NRD.ready){return;}
  if(NTF.ver!==NRD.ms){if(!NTF.paths.length)ntfSetup();else{if(!NTF.job||NTF.jv!==NRD.ms){NTF.job=ntfSetupG();NTF.jv=NRD.ms;}
    const t0=performance.now(),lim=fadeDark?40:4;while(performance.now()-t0<lim)if(NTF.job.next().done){NTF.job=null;break;}}}  // (the network changed, a city's streets made: worked out again over frames, the old one used meanwhile)
  if(!NTF.paths.length)return;
  NSL.t+=dt;  // (the traffic lights' clock: js/nwsignals.js)
  // cars that crashed, were taken, or went to the grid's traffic stop being ours
  for(let i=NTF.cars.length-1;i>=0;i--){const c=NTF.cars[i];if(c.knock||c.src!=='traffic'||!c.nwt||c===player.car){if(c.nwt)c.nwt=null;NTF.cars.splice(i,1);}}
  // how many: as the Traffic setting allows, for the lanes within NTF_R1 of you (worked out every 2 s)
  NTF.tw-=dt;if(NTF.tw<=0){NTF.tw=2;let w=0;for(const A of NTF.spawn)if(Math.abs(A.x-F.x)<NTF_R1&&Math.abs(A.z-F.z)<NTF_R1&&Math.hypot(A.x-F.x,A.z-F.z)<NTF_R1)w+=A.w;const city=ncyLand(F.x,F.z)>0.5;NTF.want=Math.min(city?Math.round(OPT.traffic*NTF_CITYK*clamp(ncbBusy(F.x,F.z),0.6,1.2)):OPT.traffic,Math.round(w*25/NTF_PER));}
  // the far ones go (out of view beyond NTF_FAR; any beyond NTF_DROP)
  for(const c of NTF.cars.slice()){const q=c.obj.position,d=Math.hypot(q.x-F.x,q.z-F.z),P0=c.nwt.q[0];if(d>NTF_DROP||d>(P0.E&&P0.E.C.pv?NTF_SFAR:NTF_FAR)&&!ntfSeen(q.x,q.z)||NTF.cars.length>NTF.want&&d>NTF_R0&&!ntfSeen(q.x,q.z))ntfDrop(c);}
  // new ones out of view (just after a jump or the start: anywhere but right by you)
  {const jump=_ntfnfFresh||NTF.lx===undefined||Math.hypot(F.x-NTF.lx,F.z-NTF.lz)>300;NTF.lx=F.x;NTF.lz=F.z;if(jump)_ntfnfFresh=true;
    for(let rep=0;rep<(_ntfnfFresh?NTF.want:1)&&NTF.cars.length<NTF.want;rep++){let A=null;
      for(let tr=0;tr<16;tr++){const B=ntfPick();if(!B)break;const d=Math.hypot(B.x-F.x,B.z-F.z),st=!!B.P.E.C.pv;if(d>(st?NTF_SR1:NTF_R1)||d<(_ntfnfFresh?50:st?NTF_SR0:NTF_R0))continue;if(!_ntfnfFresh&&ntfSeen(B.x,B.z))continue;
        if(NTF.cars.some(o=>Math.abs(o.obj.position.x-B.x)<40&&Math.abs(o.obj.position.z-B.z)<40))continue;if(Math.hypot(player.x-B.x,player.z-B.z)<40)continue;if(NTF.walk.some(w=>Math.abs(w.x-B.x)<50&&Math.abs(w.z-B.z)<50))continue;A=B;break;}  // (nor by someone on the road: it couldn't stop)
      if(A)ntfSpawn(A);else break;}
    _ntfnfFresh=false;}
  ntfNearBuild();
  // (the cars joining an expressway that have started into its outer lane, and where along it they are)
  const mg=_ntfmgl;mg.length=0;for(const c of NTF.cars){const C=c.nwt,P=C.q[0];if(P.merge&&C.s>=P.sB)mg.push(c,P.xs[ntfIdx(P,C.s)]);}
  const pc=player.car,onFoot=!pc&&!player.inside&&!player.ship&&!player.taxi&&!player.bus&&!player.board&&!player.boat&&!player.heli&&!player.train&&!player.plane&&!player.fly;
  for(const c of NTF.cars){const C=c.nwt,q=c.obj.position;ntfPlan(c);const P=C.q[0];  // (its way ahead topped up as it goes)
    const look=Math.max(45,c.v*4.5),st=look/30,cand=ntfNear(q.x,q.z,_ntfcand),nb=_ntfnb2;nb.length=0;
    // (the cars that could be in its way: within its look ahead, at its level)
    for(const o of cand){if(o===c)continue;const op=o.obj.position,dx=op.x-q.x,dz=op.z-q.z;if(Math.abs(op.y-q.y)<4&&dx*dx+dz*dz<(look+14)*(look+14))nb.push(o);}
    // lanes on an expressway: out to the inner lane past something slower, back when there's room; in the outer lane
    // in good time for an exit (or the end)
    let wantOut=false;{let L=P.len-C.s;for(let k=1;k<C.q.length&&L<700;k++){const Q=C.q[k];if(Q.exit||Q.uturn){wantOut=true;break;}L+=Q.len;}if(P.lanes>1&&P.next.some(x=>x.T&&x.T.uturn)&&P.len-C.s<700)wantOut=true;}
    if(P.lanes<2){C.lo=0;C.loT=0;}
    else{C.lt+=dt;if(C.lt>0.5&&Math.abs(C.lo-C.loT)<0.01){C.lt=0;
      if(C.loT>0&&(wantOut||C.ov<=0)&&ntfLaneClear(c,0,cand))C.loT=0;
      else if(C.loT===0&&!wantOut&&C.blv!==undefined&&C.blv<NTF_V.mway*C.k-2&&C.bgap<30+c.v*2&&ntfLaneClear(c,NTF_LW,cand)){C.loT=NTF_LW;C.ov=6;}}
      C.ov=(C.ov||0)-dt;
      const lv=Math.sign(C.loT-C.lo)*Math.min(Math.abs(C.loT-C.lo),dt*1.25);C.lov=lv/Math.max(dt,1e-4);C.lo+=lv;}
    if(P.lanes<2||Math.abs(C.lo-C.loT)<0.01)C.lov=0;
    // the first thing in the way along where it's going: any car close to its lane, you on foot
    // (in the way: any part of it within the car's own width and a little more of the lane's middle)
    let gap=1e9,blk=null;const wd=c.T.hw+0.25,hit=(a,o)=>{const op=o.obj.position;if(C.stuck>3&&o.nwt&&o.nwt.blk===c&&o.nwt.stuck>3&&C.id<o.nwt.id)return false;return Math.abs(op.x-a.x)<7&&Math.abs(op.z-a.z)<7&&Math.abs(op.y-a.y)<3&&obbDist(a.x,a.z,o)<wd;};
    if(nb.length)for(let k=1;k<=30&&gap>1e8;k++){const d=k*st;ntfAhead(c,d,_ntfah);
      for(const o of nb)if(hit(_ntfah,o)){gap=d-c.T.hl;blk=o;break;}
      if(gap>1e8&&C.lov&&Math.abs(C.lo-C.loT)>0.3){ntfAhead(c,d,_ntfav,C.loT);for(const o of nb)if(hit(_ntfav,o)){gap=d-c.T.hl;blk=o;break;}}}  // (changing lane: the lane it's going into too)
    for(let k=1;k<=30&&gap>1e8&&onFoot&&Math.abs(player.x-q.x)<look+5&&Math.abs(player.z-q.z)<look+5;k++){const d=k*st;ntfAhead(c,d,_ntfah);
      if(Math.abs(player.y-_ntfah.y)<3&&Math.hypot(_ntfah.x-player.x,_ntfah.z-player.z)<1.6){gap=d-c.T.hl;blk='you';}}
    // (people crossing a town's street: js/nwfolk.js)
    if(NTF.walk&&NTF.walk.length)for(let k=1;k<=30&&gap>1e8;k++){const d=k*st;ntfAhead(c,d,_ntfah);for(const w of NTF.walk)if(Math.abs(w.x-_ntfah.x)<2.2&&Math.abs(w.z-_ntfah.z)<2.2&&Math.abs(w.y-_ntfah.y)<2&&Math.hypot(w.x-_ntfah.x,w.z-_ntfah.z)<c.T.hw+0.9){gap=d-c.T.hl;blk='ped';break;}}
    if(P.lanes>1&&C.lo<NTF_LW*0.6&&mg.length){const xme=P.xs[ntfIdx(P,C.s)];for(let m=0;m<mg.length;m+=2){const o=mg[m];if(o===c||o.nwt.q[0].X!==P.X||o.nwt.q[0].xd!==P.xd)continue;
      const dx=(mg[m+1]-xme)*P.xd,g=dx-c.T.hl-o.T.hl;if(dx>0&&dx<look&&g<gap){gap=Math.max(0,g);blk=o;}}}  // (one joining ahead: as if in its lane already)
    C.bgap=gap;C.blk=blk;C.blv=blk&&blk.obj?Math.max(0,blk.v||0):blk?0:undefined;
    // how fast it may go: the limits ahead (it can brake for them), the gap (more room the faster it goes)
    const cruise=C.k*(P.lanes>1&&C.lo>1?1.07:1);let vt=1e9;
    for(let D=Math.max(60,c.v*c.v/(2*NTF_BRK)+25),d=0,e=D/12;d<=D;d+=e){ntfAhead(c,d,_ntfah);vt=Math.min(vt,Math.sqrt((_ntfah.vl*cruise)**2+2*NTF_BRK*0.6*d));}
    vt=Math.min(vt,gap<3?0:Math.sqrt(2*NTF_BRK*0.6*Math.max(0,gap-3-c.v*0.9)));
    if(blk&&blk.obj&&blk.nwt&&gap<c.v*2.5+10)vt=Math.min(vt,Math.max(blk.v||0,Math.sqrt(2*NTF_BRK*0.6*Math.max(0,gap-3))));
    let hold=1e9;  // (a point on its piece it may not pass yet)
    // a junction at the end of its piece: decide whether to go as it comes up to it
    if(!P.turn&&P.node){const rem=P.len-C.s;
      // (traffic lights: on red, and on amber if it can stop, it waits at the line; past the line it's committed, C.sgo)
      const L=P.node.sig?nslLight(P):null;if(L){const at=P.len-c.T.hl-0.6;if(C.s>at+0.2)C.sgo=true;
        if(!C.sgo&&(L==='r'||L==='y'&&at-C.s>c.v*c.v/(2*NTF_BRK*1.3)-0.5)){C.go=false;C.wait=0;hold=Math.min(hold,at);}}
      if(!C.go&&rem<Math.max(16,c.v*c.v/(2*NTF_BRK)+8)){C.go=ntfCanGo(c)||C.wait>12&&ntfCanGo(c,true);if(!C.go){hold=Math.min(hold,P.len-c.T.hl-0.4);if(c.v<0.5)C.wait+=dt;}}}
    // a toll plaza: stop at the barrier, pay, wait for the arm
    if(P.toll&&C.paid!==P){const Z=P.toll.Z,sx=P.toll.s-c.T.hl-0.8;if(C.s<sx+1){hold=Math.min(hold,sx);
      if(c.v<0.3&&C.s>sx-1.5){C.tt=(C.tt||0)+dt;if(C.tt>1.6){Z.tq=Math.max(Z.tq||0,4);if(!Z.m||!Z.m.visible||Z.ang>1.2){C.paid=P;C.tt=0;}}}}else C.paid=P;}
    // a level crossing ahead whose lights are on (js/nwtrains.js): stop at its line, unless it was too close to stop when
    // they came on; one past its line goes on
    for(const [sx,X] of ntrPathX(P)){const at=sx-c.T.hl;if(C.s>at+0.5)continue;if(X.on&&(X.t>2.5||at-C.s>c.v*c.v/(2*NTF_BRK*1.3)-0.5))hold=Math.min(hold,at);break;}
    // joining the expressway: not into its outer lane without a gap there
    if(P.merge&&C.s<P.len-8){const M=ntfMergeOk(c,cand),pre=C.s<P.sB;if(M.vt<1e9)vt=Math.min(vt,Math.max(M.vt,pre&&P.sB-C.s>60?8:pre?0:6));if(!M.ok&&pre){C.mw=(C.mw||0)+dt;hold=Math.min(hold,P.sB);}}  // (once it has started in, it only slows for a car beside it)
    // the diverge it meant to take, but it's still in the inner lane: on along the expressway instead
    if(P.div&&C.q[1]===P.div&&C.lo>0.6&&P.len-C.s<40){C.q.length=1;ntfPlan(c,true);}
    if(hold<1e9)vt=Math.min(vt,Math.sqrt(2*NTF_BRK*Math.max(0,hold-C.s)));
    // held up by you or a car left in the road: honk now and then
    if(c.v<0.3&&gap<12&&(blk==='you'||blk===pc||blk&&blk.src==='free')){C.honk+=dt;if(C.honk>3.5){C.honk=-3-R0()*4;carHorn(q,c.T.pitch,R0()<0.5);}}else if(C.honk>0)C.honk=0;
    const v0=c.v;c.v=c.v<vt?Math.min(vt,c.v+NTF_ACC*dt*(c.v>20?0.6:1)):Math.max(vt,c.v-(c.v-vt>3?8:NTF_BRK)*dt);c.v=Math.max(0,c.v);c.acc=(c.v-v0)/Math.max(dt,1e-3);
    C.stuck=c.v<0.2?C.stuck+dt:0;
    // move along its way
    C.s+=c.v*dt;if(C.s>hold){C.s=hold;c.v=0;}
    while(C.s>=C.q[0].len&&C.q.length>1){const Q=C.q.shift();C.s-=Q.len;C.prev=Q;if(!Q.turn){C.go=false;C.wait=0;C.sgo=false;}if(C.q[0].lanes<2)C.lo=C.loT=0;ntfPlan(c);}
    if(C.s>C.q[0].len)C.s=C.q[0].len;
    ntfPose(c,dt);}}
// a random point to put a car (by its weight)
function ntfPick(){const S=NTF.spawn;if(!S.length)return null;if(!NTF.cum||NTF.cum.length!==S.length){NTF.cum=new Float64Array(S.length);let t=0;S.forEach((A,i)=>{t+=A.w;NTF.cum[i]=t;});}
  const r=R0()*NTF.cum[S.length-1];let a=0,b=S.length-1;while(a<b){const m=(a+b)>>1;if(NTF.cum[m]<r)a=m+1;else b=m;}return S[a];}

/* after a crash (js/crash.js: crashRecover, laneFit, rjPlan hand cars that were ours here) */
// where car c would join a lane: a lane's point within 2.5 m of it (an expressway's inner lane too), facing within ~35°
// of its way, not at a piece's ends; or null
function ntfFit(c){const p=c.obj.position,fx=-Math.sin(c.h),fz=-Math.cos(c.h);let best=null,bd=2.5;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const L=NTF.grid.get((Math.floor(p.x/40)+i)+','+(Math.floor(p.z/40)+j));if(!L)continue;
    for(let m=0;m<L.length;m+=2){const P=L[m];for(let k=Math.max(0,L[m+1]-1);k<=Math.min(P.n-1,L[m+1]+1);k++){const kk=Math.min(k,P.n-2),tx=P.x[kk+1]-P.x[kk],tz=P.z[kk+1]-P.z[kk],tl=Math.hypot(tx,tz)||1;
      if((tx*fx+tz*fz)/tl<0.82||P.s[k]<6||P.s[k]>P.len-6)continue;
      for(const lo of P.lanes>1?[0,NTF_LW]:[0]){const d=Math.hypot(P.x[k]+tz/tl*lo-p.x,P.z[k]-tx/tl*lo-p.z);if(d<bd){bd=d;best={P,s:P.s[k],lo};}}}}}
  return best;}
// a car (ours before its crash) back in the traffic, or left in the road
function ntfRecover(c){const f=ntfFit(c);
  if(f){if(traffic.indexOf(c)<0){detach(c);traffic.push(c);}c.src='traffic';c.wreck=false;
    c.nwt={id:NTF.id++,q:[f.P],s:f.s,lo:f.lo,loT:f.lo,lov:0,k:0.9+R0()*0.18,go:false,wait:0,honk:0,lt:0,stuck:0,prev:null};ntfPlan(c);if(NTF.cars.indexOf(c)<0)NTF.cars.push(c);return true;}
  detach(c);c.src='free';c.wreck=true;freeCars.push(c);return false;}
// the way back into its lane from where it stands (as rjPlan: a curve to a point on the lane 12 to 20 m on)
function ntfPlanBack(c){const p=c.obj.position,fx=-Math.sin(c.h),fz=-Math.cos(c.h);let best=null,bd=14;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const L=NTF.grid.get((Math.floor(p.x/40)+i)+','+(Math.floor(p.z/40)+j));if(!L)continue;
    for(let m=0;m<L.length;m+=2){const P=L[m],k=L[m+1],kk=Math.min(k,P.n-2),tx=P.x[kk+1]-P.x[kk],tz=P.z[kk+1]-P.z[kk],tl=Math.hypot(tx,tz)||1;if((tx*fx+tz*fz)/tl<0.2)continue;
      const d=Math.hypot(P.x[k]-p.x,P.z[k]-p.z);if(d<bd){bd=d;best={P,k};}}}
  if(!best)return null;const P=best.P,lat=bd,s=P.s[best.k]+Math.max(12,lat*2.2+8);if(s>P.len-8)return null;
  const T=ntfAt(P,s,0,{}),D=Math.hypot(T.x-p.x,T.z-p.z),qq=Math.min(D*0.45,6+lat);
  const B=[[p.x,p.z],[p.x+fx*qq,p.z+fz*qq],[T.x-T.tx*qq,T.z-T.tz*qq],[T.x,T.z]],pts=[],A=[0];
  for(let i=0;i<=40;i++){const t=i/40,m=1-t,w=[m*m*m,3*m*m*t,3*m*t*t,t*t*t];pts.push([w.reduce((a,b,j)=>a+b*B[j][0],0),w.reduce((a,b,j)=>a+b*B[j][1],0)]);
    if(i)A.push(A[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));}
  return {pts,A,d:[T.tx,T.tz],s:0,v:0,blk:0};}

// the network checked (console): its paths and nodes, and any join where a car would jump
function ntfCheck(){if(NTF.ver!==NRD.ms)ntfSetup();const bad=[];let L=0;
  for(const P of NTF.paths){if(!P.turn)L+=P.len;
    for(const x of P.next){const Q=x.T||x.P,d=Math.hypot(Q.x[0]-P.x[P.n-1],Q.z[0]-P.z[P.n-1]);if(d>0.3)bad.push([P.E&&P.E.name,'->',Q.E&&Q.E.name||'turn',d.toFixed(2)]);
      if(x.T){const e=Math.hypot(x.P.x[0]-x.T.x[x.T.n-1],x.P.z[0]-x.T.z[x.T.n-1]);if(e>0.3)bad.push(['turn end',e.toFixed(2)]);}}
    if(!P.turn&&!P.next.length)bad.push([P.E&&P.E.name,'leads nowhere']);}
  const r={paths:NTF.paths.filter(P=>!P.turn).length,turns:NTF.paths.length+NTF.paths.reduce((a,P)=>a+P.next.filter(x=>x.T).length,0)-NTF.paths.length,nodes:NTF.nodes.length,
    km:+(L/1000).toFixed(1),plazas:NTF.paths.filter(P=>P.toll).length,merges:NTF.paths.filter(P=>P.merge).length,exits:NTF.paths.filter(P=>P.exit).length,ms:+NTF.ms.toFixed(1),bad};
  console.log('new world traffic network',r);return r;}
export {NTF_LW,NTF_OL,NTF_ML,NTF_V,NTF_LAT,NTF_ACC,NTF_BRK,NTF_PLAN,NTF_R0,NTF_R1,NTF_FAR,NTF_DROP,NTF_PER,NTF,NTF_B1,
  ntfPath,ntfWay,ntfXf,ntfXWay,ntfBlend,ntfSlipWay,ntfTurn,ntfRing,ntfSetup,ntfIdx,ntfAt,ntfAhead,ntfChoose,ntfPlan,
  ntfTimes,ntfClash,ntfCanGo,ntfNearBuild,ntfNear,ntfLaneClear,ntfMergeOk,ntfSeen,ntfSpawn,ntfDrop,ntfPose,
  updateNwTraffic,ntfPick,ntfFit,ntfRecover,ntfPlanBack,ntfCheck,_ntfnfFresh,_ntfnb,_ntflc,_ntfmg,_ntfpo,_ntfah,_ntfav,
  _ntfcand,ntfBack,ntfFwd,_ntfnb2,_ntfmgl,NTF_TOWN,ntfIn,ntfSetupG,NTF_SR0,NTF_SR1,NTF_SFAR,ntfOnSurf,NTF_CITYK};

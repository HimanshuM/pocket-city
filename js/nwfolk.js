/* ---------- new world towns: people on the pavements ---------- */
import {HAIRS,NEW_WORLD,OPT,PANTS,R0,SHIRTS,SKINS,clamp,pick} from './util.js';
import {camera} from './renderer.js';
import {chunks} from './world.js';
import {drawCrowd,makeCrowd,makePed,standPose} from './people.js';
import {player} from './player.js';
import {night} from './daynight.js';
import {fadeDark} from './interiors.js';
import {folkGraph,folkStep} from './airfolk.js';
import {nwGround} from './nwland.js';
import {NRD,NRD_PVH,NRD_WW,NRD_Y,nrdCut,nrdJy,nrdPt} from './nwroads.js';
import {NTW} from './nwtown.js';
import {NCY,ncyNear} from './nwcity.js';
import {ncbBusy} from './nwcityb.js';
import {NPK,NPK_LIFT,npkGH} from './nwpark.js';
import {NSQ} from './nwsquare.js';
import {NTF} from './nwtraffic.js';
import {focus,inView,tfPath} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step P1 of docs/new-world-build.md, part 3 (2026-12-15): people walking a laid-out town's pavements (js/nwtown.js).
   - The map (nfkMap, made the first time you come within NFK_NEAR of the town): a walking line along every pavement,
     NFK_IN of its width in from the kerb, a point every ~6 m; round each junction's corners (on the corner's own
     pavement); round each turning circle; and the places to cross (no zebras in a town): across a side street at its
     mouth, and across the road it joins there. A crossing's middle points are marked with it (G.zb).
   - People (NFK.people, their own instanced crowd: 8 draw calls) walk it the shortest way (tfPath, js/v2folk.js: crossing
     costs a little extra) from where they appear to a few places, sometimes into a shop or a house (a door of a tile
     that's built: they go in, and from a shop come out again a while later), and on. At a crossing they wait at the kerb
     until no car would reach it before it could stop gently (nfkSafe), then cross; while someone's on the road there,
     cars stop for them (NTF.walk, read by updateNwTraffic in js/nwtraffic.js).
   - How many: NFK_DAY by day, NFK_NIGHT at night, times the Crowd setting (crowdK); they appear out of view between
     NFK_R0 and NFK_R1 of the camera, or out of a door near you, and go when they're beyond NFK_FAR and out of view.
     You can't walk through them (nfkPush, from walk()); they jump aside from a car coming at them (nfkDodge). */
const NFK_NEAR=280,NFK_DAY=110,NFK_NIGHT=22,NFK_MAX=340,NFK_DRAW=170,NFK_R0=50,NFK_R1=190,NFK_FAR=240,NFK_IN=0.5;
// (in a built city: a map of the patch NFK_PATCH round you, made again once you're NFK_PMOVE from its middle; busier)
const NFK_CDRAW=120,NFK_MS=3,NFK_PATCH=450,NFK_PMOVE=170,NFK_CDAY=170,NFK_CNIGHT=35;
const NFK={T:null,G:null,people:[],crowd:null,tNew:0,tFar:0,on:false};
const nfkK=()=>clamp(OPT.crowd/72,0.3,1);  // (the Crowd setting)

// the map of town T's pavements (a folkGraph: nodes [x, z, y], each with its sideways way G.side and crossing G.zb)
// (T: a town, or a patch of a city: T.roads, the circle T.clip {x, z, r} it's cut to)
function nfkMap(T){const g=nfkMapG(T);let r;while(!(r=g.next()).done);return r.value;}
// (the same a piece at a time: a city's patch is made over frames, js/nwfolk.js updateNwFolk)
function* nfkMapG(T){const G=folkGraph();let n=0;G.side=[];G.zb=[];G.walk=[];G.X=[];const K=T.clip,inK=(x,z)=>!K||Math.hypot(x-K.x,z-K.z)<K.r;
  const add=(x,z,y,sx=0,sz=0,zb=null)=>{const id='n'+n++;G.N(id,x,z,y);G.side.push([sx,sz]);G.zb.push(zb);return id;};
  const at=id=>G.nodes[G.id[id]];
  const roads=new Set(T.roads||[...T.streets,T.HS]),strips=[],byR=new Map();
  // along each pavement: runs of it (where it isn't stopped for a junction or a turning circle)
  let nr=0;for(const E of roads){if(++nr%5===0)yield;for(const si of [0,1]){const sg=si?1:-1,ok=s=>{const i=Math.min(E.n-1,Math.round(s/2));return E.pv[si][i]>0&&s>E.t0+0.5&&s<E.t1-0.5&&!nrdCut(E,si,s)&&inK(E.pts[i][0],E.pts[i][1]);};
    let run=null;const runs=[];for(let s=0;s<=E.len;s+=1){if(ok(s)){if(!run)runs.push(run=[s,s]);run[1]=s;}else run=null;}
    for(const [a,b] of runs){if(b-a<2)continue;const k=Math.max(1,Math.round((b-a)/6)),ss=[];for(let i=0;i<=k;i++)ss.push(a+(b-a)*i/k);
      const ids=ss.map(s=>{const p=nrdPt(E,s),l=Math.hypot(p.nx,p.nz)||1,nx=p.nx/l,nz=p.nz/l,bk=E.bk&&E.bk[p.i],w=bk?NRD_WW:E.pv[si][p.i],o=E.C.hw+w*NFK_IN;return [s,add(p.x+nx*sg*o,p.z+nz*sg*o,p.y+NRD_Y+(bk?0.15:NRD_PVH),nx*sg,nz*sg)];});  // (on a bridge, its walkway)
      for(let i=1;i<ids.length;i++)G.E(ids[i-1][1],ids[i][1]);ids.forEach(([,id])=>G.walk.push(id));const st={E,si,ids};strips.push(st);const kk=byR.get(E)||[];kk.push(st);byR.set(E,kk);}}}
  // the node of road E's side si nearest (x, z), within r
  const near=(E,si,x,z,r=9)=>{let best=null,bd=r;for(const st of byR.get(E)||[])if(st.si===si)for(const [,id] of st.ids){const q=at(id),d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;best=id;}}return best;};
  const cross=(A,B,yA,yB,E,J)=>{const qa=at(A),qb=at(B),dx=qb[0]-qa[0],dz=qb[1]-qa[1],l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l,X={x:(qa[0]+qb[0])/2,z:(qa[1]+qb[1])/2,y:(yA+yB)/2,busy:0,ux,uz,half:l/2,E,J};
    const k1=NFK_IN*2+0.4,r1=add(qa[0]+ux*k1,qa[1]+uz*k1,yA-NRD_PVH,ux,uz,X),r2=add(qb[0]-ux*k1,qb[1]-uz*k1,yB-NRD_PVH,ux,uz,X);G.E(A,r1,r2,B);G.X.push(X);};
  // round each junction's corners, and the crossings there
  let nj=0;for(const J of NRD.juncs){if(++nj%60===0)yield;if(!J.pave||!J.cn||!inK(J.x,J.z)||!(roads.has(J.S)&&roads.has(J.M)))continue;const ends=[];
    for(const K of J.cn){if(!(K.w>0))continue;const pts=[0,2,4,6,8].map(e=>{const c=K.C[e],nn=K.N[e],x=c[0]+nn[0]*K.w*NFK_IN,z=c[1]+nn[1]*K.w*NFK_IN;return add(x,z,nrdJy(J,x,z)+NRD_Y+NRD_PVH,nn[0],nn[1]);});
      for(let i=1;i<pts.length;i++)G.E(pts[i-1],pts[i]);pts.forEach(id=>G.walk.push(id));
      const a=at(pts[0]),b=at(pts[4]),ma=near(J.M,J.side>0?1:0,a[0],a[1]),mb=near(J.S,K.ssi,b[0],b[1]);if(ma)G.E(pts[0],ma);if(mb)G.E(pts[4],mb);ends.push({K,first:pts[0],last:pts[4]});}
    // (across the side street at its mouth: between its two corners' ends)
    if(ends.length===2){
      // (across the side street a car's length back from its give-way line, behind a car waiting there)
      {const S=J.S,d=J.M.C.hw+10,sc=J.k===0?d:S.len-d,p=nrdPt(S,sc),l=Math.hypot(p.nx,p.nz)||1,nx=p.nx/l,nz=p.nz/l,o=S.C.hw+S.C.sh*NFK_IN,A=near(S,1,p.x+nx*o,p.z+nz*o,4),B=near(S,0,p.x-nx*o,p.z-nz*o,4);if(A&&B)cross(A,B,at(A)[2],at(B)[2],S,J);}
      // (and across the road it joins, from one corner's start straight over to the pavement opposite)
      const A2=ends[0].first,q=at(A2),os=1-(J.side>0?1:0),M=J.M,i=J.im,p=M.pts[i],[nx,nz]=M.nrm[i],sgo=os?1:-1,w=M.pv[os][i],tx=nz,tz=-nx,al=(q[0]-p[0])*tx+(q[1]-p[1])*tz;
      if(w>0&&!nrdCut(M,os,M.s[i]+al)){const o=M.C.hw+w*NFK_IN,B2=near(M,os,p[0]+tx*al+nx*sgo*o,p[1]+tz*al+nz*sgo*o,5);if(B2)cross(A2,B2,q[2],at(B2)[2],M,J);}}}
  // round each turning circle: its pavement's ring, joined to the street's pavements either side
  let ne=0;for(const N of NRD.ends){if(++ne%150===0)yield;if(!N.C.pv||!inK(N.x,N.z)||!roads.has(N.E))continue;const E=N.E,q=E.pts[Math.max(0,Math.min(E.n-1,N.k+N.dir*3))],ti=Math.atan2(q[1]-N.z,q[0]-N.x),te=Math.asin(Math.min(1,E.C.hw/E.C.rt))+0.25,R=E.C.rt+E.C.sh*NFK_IN,y=N.y+NRD_Y+NRD_PVH;
    const ring=[];for(let t=ti+te;t<=ti+Math.PI*2-te+1e-6;t+=0.6)ring.push(add(N.x+Math.cos(t)*R,N.z+Math.sin(t)*R,y,Math.cos(t),Math.sin(t)));
    for(let i=1;i<ring.length;i++)G.E(ring[i-1],ring[i]);ring.forEach(id=>G.walk.push(id));
    for(const [id,si] of [[ring[0],null],[ring[ring.length-1],null]]){const r=at(id);let best=null,bd=9;for(const s of [0,1]){const c=near(E,s,r[0],r[1],9);if(c){const d=Math.hypot(at(c)[0]-r[0],at(c)[1]-r[1]);if(d<bd){bd=d;best=c;}}}if(best)G.E(id,best);}}
  // a city's parks (js/nwpark.js): their paths and footbridges, joined to each other and to the pavements at their ends
  if(T.city){const nodeNear=(x,z,r,not)=>{let best=null,bd=r;for(const id of G.walk){if(not&&not.has(id))continue;const q=at(id);if(Math.abs(q[0]-x)>r||Math.abs(q[1]-z)>r)continue;const d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;best=id;}}return best;};
    for(const Pk of NPK.parks){if(Pk.city!==T.city)continue;const ends=[];yield;
      const line=(pts,yf)=>{const ids=[];for(let i=0;i<pts.length;i++){const [x,z]=pts[i];if(!inK(x,z)){if(ids.length)break;continue;}const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;ids.push(add(x,z,yf(x,z,i),-dz/l,dx/l));}
        for(let i=1;i<ids.length;i++)G.E(ids[i-1],ids[i]);ids.forEach(id=>G.walk.push(id));if(ids.length>1)ends.push([ids[0],new Set(ids)],[ids[ids.length-1],new Set(ids)]);};
      for(const Pth of Pk.paths){const Q=Pth.pts.filter((q,i)=>i%3===0||i===Pth.pts.length-1);line(Q,(x,z)=>npkGH(x,z)+NPK_LIFT);}
      const F=Pk.bridge;if(F){const Q=[];for(let t=0;t<=F.len+0.01;t+=Math.max(2,F.len/Math.round(F.len/4)))Q.push([F.x0+F.ux*t,F.z0+F.uz*t,t]);line(Q.map(q=>[q[0],q[1]]),(x,z,i)=>F.y(Q[i][2]));}
      // (each end to the nearest point of another line or a pavement)
      for(const [id,own] of ends){const q=at(id),o=nodeNear(q[0],q[1],7,own);if(o)G.E(id,o);}}
    // a city's market square (js/nwsquare.js): a ring just inside its trees joined to the pavement round it, four spokes in to a ring round the tower, a walk past the stalls
    for(const S of NSQ.list){if(S.city!==T.city||!inK(S.x,S.z))continue;const y=S.y+0.02,pt=(a,r)=>[S.x+Math.cos(a)*r,S.z+Math.sin(a)*r];yield;
      const ring=(r,n)=>{const ids=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2,[x,z]=pt(a,r);ids.push(add(x,z,y,Math.cos(a),Math.sin(a)));}for(let i=0;i<n;i++)G.E(ids[i],ids[(i+1)%n]);ids.forEach(id=>G.walk.push(id));return ids;};
      const outer=ring(S.r-6.5,28),inner=ring(6,10),own=new Set([...outer,...inner]);
      for(const id of outer){const q=at(id),o=nodeNear(q[0],q[1],10,own);if(o)G.E(id,o);}
      const near=(L,x,z)=>{let best=L[0],bd=1e9;for(const id of L){const q=at(id),d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;best=id;}}return best;};
      const spokes={};for(const a of [0.6,2.17,3.2,6.2]){const ids=[];for(let r=10;r<S.r-8;r+=4){const [x,z]=pt(a,r);ids.push(add(x,z,y,-Math.sin(a),Math.cos(a)));}
        for(let i=1;i<ids.length;i++)G.E(ids[i-1],ids[i]);ids.forEach(id=>G.walk.push(id));const q0=at(ids[0]),q1=at(ids[ids.length-1]);G.E(ids[0],near(inner,q0[0],q0[1]));G.E(ids[ids.length-1],near(outer,q1[0],q1[1]));spokes[a]=ids;}
      const arc=[];for(let a=-Math.PI/2-1.35;a<=-Math.PI/2+1.35+1e-6;a+=0.1){const [x,z]=pt(a,18.6);arc.push(add(x,z,y,Math.cos(a),Math.sin(a)));}
      for(let i=1;i<arc.length;i++)G.E(arc[i-1],arc[i]);arc.forEach(id=>G.walk.push(id));
      for(const [id,L] of [[arc[0],spokes[3.2]],[arc[arc.length-1],spokes[6.2]]]){const q=at(id);G.E(id,near(L,q[0],q[1]));}}}
  // (which connected piece each node is in: an errand to another piece is given up without a search, nfkGo)
  {const n=G.nodes.length,comp=new Int32Array(n).fill(-1);let c=0;for(let s0=0;s0<n;s0++){if(comp[s0]>=0)continue;const st=[s0];comp[s0]=c;while(st.length){const u=st.pop();for(const w of G.adj[u])if(comp[w]<0){comp[w]=c;st.push(w);}}c++;}G.comp=comp;}
  return G;}

// may someone step onto crossing X? Only if no car would reach it before it could stop gently, and none is on it
function nfkSafe(X){for(const c of [...NTF.cars,player.car]){if(!c||!c.obj)continue;const q=c.obj.position,dx=X.x-q.x,dz=X.z-q.z;if(Math.abs(dx)>70||Math.abs(dz)>70||Math.abs(q.y-X.y)>3)continue;
    const d=Math.hypot(dx,dz);if(d<X.half+c.T.hl+1.5)return false;const v=Math.abs(c.v||0);if(v<0.3)continue;
    const fx=-Math.sin(c.h),fz=-Math.cos(c.h);if((dx*fx+dz*fz)<0.3*d)continue;  // (going away from it)
    if(d<v*v/(2*2.5)+c.T.hl+X.half+6)return false;}
  return true;}
// walking from node a to node b (ids), waiting at the kerb of each crossing on the way
function* nfkGo(p,a,b){const G=p.G;if(G.comp&&G.comp[a]!==G.comp[b])return false;const ids=tfPath(G,a,b);let seg=[];
  if(a!==b&&ids.length<=1&&!G.adj[a].includes(b))return false;  // (no way there on this map: a city's patch has pieces cut off at its edge)
  const pt=id=>{const q=G.nodes[id],[sx,sz]=G.side[id];return [q[0]+sx*p.lo,q[1]+sz*p.lo,q[2]];};
  for(const id of ids){const X=G.zb[id];
    if(X&&!p.zb){if(seg.length)yield {walk:seg};seg=[];const t0=performance.now(),q=G.nodes[id];
      yield {until:()=>{if(nfkSafe(X)||performance.now()-t0>40000&&X.busy){X.busy++;p.zb=X;return true;}return false;},h:Math.atan2(-(q[0]-p.x),-(q[1]-p.z))};}
    seg.push(X?G.nodes[id].slice():pt(id));
    if(!X&&p.zb){yield {walk:seg};seg=[];p.zb.busy=Math.max(0,p.zb.busy-1);p.zb=null;}}
  if(seg.length)yield {walk:seg};return true;}
// the doors of the built tiles near (x, z) (a house's or a shop's), and the node nearest each
function nfkDoors(x,z,r){const out=[];for(const ch of chunks.values()){if(!ch.doors||!ch.doors.length||Math.abs((ch.cx+0.5)*80-x)>r||Math.abs((ch.cz+0.5)*80-z)>r)continue;for(const d of ch.doors)out.push(d);}return out;}
function nfkNode(x,z,r=12,G=NFK.G){let best=-1,bd=r;for(const id of G.walk){const q=G.nodes[G.id[id]],dd=Math.abs(q[0]-x)+Math.abs(q[1]-z);if(dd<bd*1.5){const d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;best=G.id[id];}}}return best;}
// someone out and about: a few walks, into a shop now and then (and out again), then home through a door, or on till they're far off
function* nfkWalker(p,node){const G=p.G;
  for(let k=2+(R0()*4|0);k>0;k--){const a=R0(),c=camera.position;
    if(a<0.3){const D=nfkDoors(p.x,p.z,160).filter(d=>d.kind==='shop');if(D.length){const d=pick(D,R0),nd=nfkNode(d.x,d.z,12,G);
        if(nd>=0&&(yield* nfkGo(p,node,nd))){node=nd;const back=G.nodes[nd].slice();yield {walk:[[d.x,d.z,back[2]]]};yield {hide:15+R0()*40,to:[d.x,d.z,back[2]]};yield {walk:[back]};continue;}}}
    // (somewhere along the pavements, mostly not far from you)
    let to=-1;for(let t=0;t<8&&to<0;t++){const id=G.id[pick(G.walk,R0)],q=G.nodes[id];if(Math.hypot(q[0]-c.x,q[1]-c.z)<NFK_R1)to=id;}
    if(to<0)to=G.id[pick(G.walk,R0)];if(yield* nfkGo(p,node,to))node=to;if(R0()<0.35)yield {wait:1+R0()*5};}
  // (home: in at a house's door near, if there is one)
  const D=nfkDoors(p.x,p.z,120).filter(d=>d.kind==='house');if(D.length){const d=pick(D,R0),nd=nfkNode(d.x,d.z,12,G);if(nd>=0&&(yield* nfkGo(p,node,nd))){yield {walk:[...(d.way||[]),[d.x,d.z,d.y??nwGround(d.x,d.z,G.nodes[nd][2]+0.5)]]};}}}  // (by its gate and up its steps, on a slope: d.way, js/nwtown.js)
function nfkNew(id){if(NFK.people.length>=NFK_MAX)return null;const G=NFK.G,[x,z,y]=G.nodes[id];
  const p={G,man:null,x,z,y,h:R0()*6.3,v:1.0+R0()*0.5,lo:(R0()-0.5)*0.8,gen:null,cmd:null,pose:'stand',hidden:false,zb:null};
  p.man=makePed(pick(SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0));p.gen=nfkWalker(p,id);NFK.people.push(p);return p;}
// (in a city, busier downtown and quieter in the suburbs and industry: ncbBusy, js/nwcityb.js; looked up every 2 s)
const nfkWant=()=>{const c=NFK.T&&NFK.T.city,d=c?NFK_CDAY:NFK_DAY,n=c?NFK_CNIGHT:NFK_NIGHT;let k=1;
  if(c){const t=performance.now();if(!(t-(NFK.bt||0)<2000)){const F=focus();NFK.bk=ncbBusy(F.x,F.z);NFK.bt=t;}k=NFK.bk;}
  return Math.min(NFK_MAX,Math.round((d+(n-d)*night)*nfkK()*k));};
// a city's patch round (x, z): every road with a pavement reaching into it, its map cut to the circle
function nfkPatch(C,x,z){const g=nfkPatchG(C,x,z);let r;while(!(r=g.next()).done);return r.value;}
function* nfkPatchG(C,x,z){const r=NFK_PATCH,roads=[];
  for(const E of NRD.roads){if(!E.pv)continue;let b=E._fb;if(!b){b=E._fb=[1e9,1e9,-1e9,-1e9];for(const p of E.pts){b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1]);}}
    if(b[0]<x+r&&b[2]>x-r&&b[1]<z+r&&b[3]>z-r)roads.push(E);}
  const T={city:C.name,x,z,R:r,clip:{x,z,r},roads};yield;T.folk=yield* nfkMapG(T);return T;}
// a place for someone new: a pavement node NFK_R0..NFK_R1 from the camera, out of view (or anywhere near, when arriving)
function nfkSpot(fresh){const G=NFK.G,c=camera.position;for(let t=0;t<40;t++){const id=G.id[pick(G.walk,R0)],q=G.nodes[id],d=Math.hypot(q[0]-c.x,q[1]-c.z);
    if(fresh?d<NFK_R1:d>NFK_R0&&d<NFK_R1&&!inView(q[0],q[1]))return id;}return -1;}
function nfkTick(dt){NFK.tNew-=dt;
  if(NFK.tNew<=0){const short=NFK.people.length<nfkWant();NFK.tNew=short?0.2+R0()*0.4:1+R0()*2;if(short){const id=nfkSpot(false);if(id>=0)nfkNew(id);}}
  NFK.tFar-=dt;if(NFK.tFar<=0){NFK.tFar=1;const c=camera.position;for(const p of NFK.people)if(!p.zb&&!p.hidden&&!p.talk&&Math.hypot(p.x-c.x,p.z-c.z)>NFK_FAR&&!inView(p.x,p.z))p.gone=true;}
  for(const p of NFK.people){if(p.talk)continue;folkStep(p,dt);nfkDodge(p);}
  if(NFK.people.some(p=>p.gone))NFK.people=NFK.people.filter(p=>{if(p.gone&&p.zb)p.zb.busy=Math.max(0,p.zb.busy-1);return !p.gone;});
  // (who's on the road now, for the traffic to stop for)
  NTF.walk=NFK.people.filter(p=>p.zb&&!p.hidden);}
// a car coming at someone: they jump aside, out of its way
function nfkDodge(p){for(const c of [player.car,...NTF.cars]){if(!c||!c.obj)continue;const q=c.obj.position,v=Math.abs(c.v||0),dx=p.x-q.x,dz=p.z-q.z;
  if(v<2.5||Math.abs(dx)>8||Math.abs(dz)>8||Math.abs(p.y-q.y)>1.5)continue;
  const fx=-Math.sin(c.h),fz=-Math.cos(c.h),a=dx*fx+dz*fz,l=dx*fz-dz*fx,reach=c.T.hw+0.9;if(a<-c.T.hl||a>c.T.hl+v*0.6||Math.abs(l)>reach)continue;
  const sg=l>=0?1:-1,k=reach-Math.abs(l)+0.3;p.x+=fz*sg*k;p.z-=fx*sg*k;}}
// (main loop) the town you're near: its map, its people, drawn
function updateNwFolk(dt){if(!NEW_WORLD)return;const F=focus();let T=null;
  for(const t of NTW.towns)if(Math.hypot(F.x-t.x,F.z-t.z)<t.R+NFK_NEAR)T=t;
  const L=NFK.lastF,jump=!!L&&Math.hypot(F.x-L.x,F.z-L.z)>60;NFK.lastF={x:F.x,z:F.z};  // (over 60 m since the last frame: a jump)
  // (or the patch of a built city round you: the one there is while you're near its middle, else a new one)
  if(!T)for(const C of NCY.cities.values())if(C.state==='built'&&ncyNear(C,F.x,F.z,0)){const P=NFK.T&&NFK.T.city===C.name?NFK.T:null;
    if(!P||jump){T=nfkPatch(C,F.x,F.z);NFK.next=null;break;}  // (arriving, or a jump: at once, behind the fade)
    T=P;if(Math.hypot(F.x-P.x,F.z-P.z)<NFK_PMOVE)break;
    // (moved on: the next patch is made NFK_MS a frame meanwhile, on round where you were when it began)
    if(!NFK.next||NFK.next.C!==C)NFK.next={C,g:nfkPatchG(C,F.x,F.z),ms:0};
    const N=NFK.next,t0=performance.now();let q;while(performance.now()-t0<NFK_MS&&!(q=N.g.next()).done);N.ms+=performance.now()-t0;
    if(q&&q.done){T=q.value;T.ms=N.ms;NFK.lastPatchMs=N.ms;NFK.next=null;}break;}
  if(T!==NFK.T){const same=T&&NFK.T&&T.city&&T.city===NFK.T.city&&!jump;
    // (a new patch of the same city: everyone already about walks on, on the map they started on)
    if(!same){for(const p of NFK.people)if(p.zb)p.zb.busy=0;NFK.people.length=0;NTF.walk=[];NFK.fill=0;}
    NFK.T=T;if(T){if(!T.folk)T.folk=nfkMap(T);NFK.G=T.folk;if(!same)NFK.fresh=true;}}
  // (arriving: people already about round you, once the camera is there (after a jump it's still where you were), then a minute of comings and goings)
  if(T&&NFK.fresh&&!fadeDark&&Math.hypot(camera.position.x-F.x,camera.position.z-F.z)<40&&(T.city||Math.hypot(F.x-T.x,F.z-T.z)<T.R+60)){NFK.fresh=false;NFK.fill=12;}
  // (spread over NFK.fill frames, so arriving isn't one long frame: a twelfth of them each, and ten quick steps)
  if(T&&NFK.fill>0){const n=Math.min(Math.ceil(nfkWant()/12),nfkWant()-NFK.people.length);for(let i=0;i<n;i++){const id=nfkSpot(true);if(id>=0)nfkNew(id);}for(let i=0;i<10;i++)nfkTick(0.25);NFK.fill--;}
  if(!NFK.crowd)NFK.crowd=makeCrowd(NFK_MAX);
  if(T)nfkTick(Math.min(dt,0.1));
  const c=camera.position,dr=T&&T.city?NFK_CDRAW:NFK_DRAW;for(const p of NFK.people){const m=p.man;m.g.position.set(p.x,p.y,p.z);m.g.rotation.y=p.h;m.g.visible=!p.hidden&&Math.abs(p.x-c.x)<dr&&Math.abs(p.z-c.z)<dr;if(p.pose!=='walk')standPose(m);}
  drawCrowd(NFK.crowd,NFK.people);for(const o of Object.values(NFK.crowd))o.visible=o.count>0;}
// you can't walk through them (js/player.js)
function nfkPush(t,y){if(!NFK.T)return;for(const q of NFK.people){if(q.hidden||Math.abs(q.y-y)>1.5)continue;const dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(d<0.72&&d>1e-4){t.x+=dx/d*(0.72-d);t.z+=dz/d*(0.72-d);}}}
export {NFK_CDRAW,NFK_MS,nfkMapG,nfkPatchG,NFK_PATCH,NFK_PMOVE,NFK_CDAY,NFK_CNIGHT,nfkPatch,NFK_NEAR,NFK_DAY,NFK_NIGHT,NFK_MAX,NFK_DRAW,NFK_R0,NFK_R1,NFK_FAR,NFK_IN,NFK,nfkK,nfkMap,nfkSafe,nfkGo,nfkDoors,nfkNode,nfkWalker,nfkNew,nfkWant,nfkSpot,nfkTick,nfkDodge,updateNwFolk,nfkPush};

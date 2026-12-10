/* ---------- world v2: Coral Key's estates ---------- */
import {CH,GREENS,HAIRS,PANTS,SHIRTS,SKINS,clamp,pick,rng} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera} from './renderer.js';
import {groundY,leafTree} from './world.js';
import {palm} from './coast.js';
import {bakePerson} from './cruise.js';
import {ECOL,EGRAVEL,ELAWN,ESTONE,ESTONE2,EWATER,eCourt,luxCar} from './estate.js';
import {oBoxMake} from './collision.js';
import {placeCar} from './cars.js';
import {animPerson,drawCrowd,makeCrowd,makePed,standPose} from './people.js';
import {signText} from './depots.js';
import {dayT} from './daynight.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {poolAdd,poolBasin} from './pools.js';
import {rain} from './weather.js';
import {seat} from './seats.js';
import {V2_ISLES,v2Dist,v2H,v2Hn,v2IsleAt,v2Wrap} from './v2.js';
import {addSpace} from './v2space.js';
import {CK_O,RD_EDGES,RD_FLAT,RD_HW,RD_STEP,RD_TILES,RD_Y,rdNear} from './v2roads.js';
import {twFrame} from './v2town.js';
import {crowdK,inView} from './index.js';  // (files loaded later: index.js runs every module in order)
// Coral Key (the second of the Sunset Islands, js/v2.js) is a gated island of private estates. The Coral Bridge comes
// in through a gate (CK_GATE: stone pillars with lanterns, walls with the name in lights, a guard in a booth, the
// barriers up) to Coral Drive, a ring road round the island's middle (js/v2roads.js: ck, cs, Point Road to cp).
// Along both sides of the drive are plots (CK_PLOTS, laid out once at load from a fixed seed), each a rectangle in
// its own frame facing the drive (ckW/ckL: u across, v from its back (-D/2) to its front (+D/2), front toward the
// road): grand estates (a mansion, a Mediterranean villa or a big modern house behind a stone wall with a gate, a
// gravel forecourt with a fountain, a pool and often a tennis court behind), villas (a wall, a drive to a garage,
// the house, a pool, palms) and beach cottages (timber, a veranda, a picket fence), with luxury cars on the drives
// you can take, lanterns on the gate pillars, sometimes a gardener. Each plot's ground is levelled to its own height
// (ckLevel in v2H), trees keep off (ckClear), and each is baked into the tile its middle is in (ckDraw from v2Chunk),
// turned into place by twFrame; solid as turned boxes.
const CK_ISLE=V2_ISLES.find(I=>I.id==='coral');
const CK_SET=RD_HW+RD_FLAT+5.4,CK_FB=CK_SET-RD_HW-RD_FLAT,CK_BANK=10;  // (a plot's front from the road's middle (the road's level verge, then a bank CK_FB wide up to it); the bank round its other sides)
// the walking track along both sides of Coral Drive and Point Road: its middle from the road's middle, its width (a
// green verge with the lamps between it and the road, a wider green between it and the plots)
const CK_WALK=7.7,CK_WW=2.2;
// the kinds of plot, biggest first: frontage and depth ranges
const CK_KINDS=[['grand',[62,74],[50,60]],['villa',[36,44],[36,44]],['cottage',[22,28],[24,30]]];
const CK_PLASTER=[0xf6efe2,0xf3e3c8,0xe9d6c0,0xf7f3ea,0xead9c4,0xf2d7c6,0xe9e0c4,0xdfe6ef],CK_TERRA=[0xb5563a,0xc0683f,0xa44c33],CK_SLATE=[0x4b5560,0x5a6470,0x3f4650],
  CK_TIMBER=[0xe8eef0,0xdfe9e4,0xf1ece0,0xcfdde6,0xe6d8c8];
// a plot's frame: world point from (u, v) and back
const ckW=(P,u,v)=>[P.x+u*P.c+v*P.s,P.z-u*P.s+v*P.c];
const ckL=(P,x,z)=>{const dx=x-P.x,dz=z-P.z;return [dx*P.c-dz*P.s,dx*P.s+dz*P.c];};
// the gate on the Coral Bridge's road, 40 m before it meets Coral Drive: its middle, height, and the way in (+v)
const CK_GATE=(()=>{const E=RD_EDGES.find(e=>e.name==='Coral Bridge'),i=Math.round((E.t1-40)/RD_STEP),[x,z]=E.pts[i],[ax,az]=E.pts[i-1],[bx,bz]=E.pts[i+1],h=Math.atan2(bx-ax,bz-az);
  return {x,z,y:E.y[i],h,c:Math.cos(h),s:Math.sin(h),deck:!!E.deck[i]};})();
const CK_PLOTS=[],CK_CELL=32,CK_GRID=new Map(),CK_TILES=new Map(),CK_BB=CK_ISLE.box.map((b,i)=>b*CH+(i<2?0:CH));
// laying out the plots: along each side of Coral Drive (and Point Road), one after another, the biggest kind that fits
// (clear of every road's level verge, the beach, the gate and the plots already there)
(()=>{const r=rng(41017);
  const fits=P=>{const nu=Math.ceil((P.W+2)/6),nv=Math.ceil((P.D+1)/6);let lo=1e9,hi=-1e9;
    for(let a=0;a<=nu;a++)for(let b=0;b<=nv;b++){const u=-P.W/2-1+(P.W+2)*a/nu,v=-P.D/2-1+(P.D+1)*b/nv,[x,z]=ckW(P,u,v),R=rdNear(x,z);
      if(R&&R.d<RD_HW+RD_FLAT+0.5)return false;if(v2Dist(x,z)<14||v2IsleAt(x,z)[1]!==CK_ISLE)return false;if(Math.hypot(x-CK_GATE.x,z-CK_GATE.z)<42)return false;
      for(const Q of CK_PLOTS){const [qu,qv]=ckL(Q,x,z);if(Math.abs(qu)<Q.W/2+4&&Math.abs(qv)<Q.D/2+4)return false;}
      const h=v2Hn(x,z);lo=Math.min(lo,h);hi=Math.max(hi,h);}
    for(const Q of CK_PLOTS)for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,1],[0,-1]]){const [x,z]=ckW(Q,a*Q.W/2,b*Q.D/2),[u,v]=ckL(P,x,z);if(Math.abs(u)<P.W/2+4&&Math.abs(v)<P.D/2+4)return false;}
    return hi-lo<4;};
  for(const E of RD_EDGES.filter(e=>e.name==='Coral Drive'||e.name==='Point Road'))for(const side of [-1,1]){let s=E.t0+12;
    while(s<E.t1-12){const q=r(),k0=q<0.3?0:q<0.75?1:2;let done=null;
      for(let k=k0;k<CK_KINDS.length&&!done;k++){const [kind,Wr,Dr]=CK_KINDS[k],W=Wr[0]+r()*(Wr[1]-Wr[0]),D=Dr[0]+r()*(Dr[1]-Dr[0]);
        const i=clamp(Math.round((s+W/2)/RD_STEP),0,E.pts.length-1),[px,pz]=E.pts[i],nx=E.nrm[i][0]*side,nz=E.nrm[i][1]*side,h=Math.atan2(-nx,-nz);
        const P={kind,W,D,h,c:Math.cos(h),s:Math.sin(h),x:px+nx*(CK_SET+D/2),z:pz+nz*(CK_SET+D/2),seed:(r()*1e9)|0};
        if(!fits(P))continue;
        // its gate (the middle of its drive across, and its width): known now, so lamps and the like keep off the drive
        P.gs=r()<0.5?-1:1;P.gate=kind==='grand'?[0,6]:kind==='villa'?[P.gs*(W/2-5),4.4]:[P.gs*(W/2-3.5),3];
        // its level: the road's along its front, a little above
        let y=0,n=0;for(const a of [-0.5,0,0.5]){const [x,z]=ckW(P,a*W,D/2+CK_FB+RD_FLAT);const R=rdNear(x,z);if(R){y+=R.y;n++;}}P.Y=(n?y/n:E.y[i])+0.12;
        CK_PLOTS.push(P);done=P;}
      s+=done?done.W+4+r()*8:6;}}
  for(const P of CK_PLOTS){const m=CK_BANK+2,ex=Math.abs(P.c)*P.W/2+Math.abs(P.s)*P.D/2+m,ez=Math.abs(P.s)*P.W/2+Math.abs(P.c)*P.D/2+m;
    for(let gx=Math.floor((P.x-ex)/CK_CELL);gx<=Math.floor((P.x+ex)/CK_CELL);gx++)for(let gz=Math.floor((P.z-ez)/CK_CELL);gz<=Math.floor((P.z+ez)/CK_CELL);gz++){const k=gx+','+gz;let L=CK_GRID.get(k);if(!L)CK_GRID.set(k,L=[]);L.push(P);}
    const t=Math.floor(P.x/CH)+','+Math.floor(P.z/CH);let L=CK_TILES.get(t);if(!L)CK_TILES.set(t,L=[]);L.push(P);}})();
// the ground levelled under the plots (in v2H): flat at the plot's level, a bank CK_BANK wide round its back and sides
// and CK_FB in front, down to the road's level verge
function ckLevel(x,z,h){if(x<CK_BB[0]||x>CK_BB[2]||z<CK_BB[1]||z>CK_BB[3]){[x,z]=v2Wrap(x,z);if(x<CK_BB[0]||x>CK_BB[2]||z<CK_BB[1]||z>CK_BB[3])return h;}
  const L=CK_GRID.get(Math.floor(x/CK_CELL)+','+Math.floor(z/CK_CELL));if(!L)return h;let best=0,Y=0;
  for(const P of L){const [u,v]=ckL(P,x,z),k=1-Math.max(clamp((Math.abs(u)-P.W/2)/CK_BANK,0,1),clamp((-P.D/2-v)/CK_BANK,0,1),clamp((v-P.D/2)/CK_FB,0,1));if(k>best){best=k;Y=P.Y;}}
  if(best<=0)return h;best=best*best*(3-2*best);return h+(Y-h)*best;}
// trees keep off the plots and the gate
function ckClear(x,z,m){if(Math.hypot(x-CK_GATE.x,z-CK_GATE.z)<30)return false;const L=CK_GRID.get(Math.floor(x/CK_CELL)+','+Math.floor(z/CK_CELL));if(!L)return true;
  for(const P of L){const [u,v]=ckL(P,x,z);if(Math.abs(u)<P.W/2+m&&v>-P.D/2-m&&v<P.D/2+CK_FB+RD_FLAT)return false;}return true;}

/* building a plot: a kit in its frame (heights from its level), turned into place by twFrame */
function ckKit(k,P,r){const Y=P.Y,K={k,P,r,Y,
  b:(u,y,v,su,h,sv,col,G=k.P)=>G.box(u,Y+y,v,su,h,sv,col),
  w:(u,y,v,su,h,sv,col,style)=>k.B.box(u,Y+y,v,su,h,sv,col,style),  // (a wall with windows: the facade styles, js/textures.js)
  rf:(u,y,v,su,h,sv,col,alongU,gcol)=>k.P.roof(u,Y+y,v,su,h,sv,col,alongU,gcol),
  cyl:(u,y,v,r0,h,col,n=10,r1)=>k.P.cyl(u,Y+y,v,r0,h,col,n,r1),
  sol:(u,v,su,sv,top,bot=-0.6)=>{const [x,z]=ckW(P,u,v);k.boxes.push(oBoxMake(x,z,P.h,su/2,sv/2,Y+top,Y+bot));},
  // a lantern: a glowing box, a night light and a halo
  lamp:(u,y,v,s=0.34)=>{k.G.box(u,Y+y,v,s,s*1.2,s,0xffe7b0);const [x,z]=ckW(P,u,v);k.hlamps.push(x,Y+y+0.3,z,11,0.4);k.glows.push(x,Y+y+0.25,z,1.1,1,0.9,0.7);},
  tree:(u,v,s)=>{leafTree(k.P,u,Y,v,s,pick(GREENS,r));K.sol(u,v,0.5*s,0.5*s,5*s);},
  palm:(u,v)=>{const n=k.P.p.length;palm({P:k.P,r,ox:0,oz:0,boxes:[]},u,v);for(let i=n+1;i<k.P.p.length;i+=3)k.P.p[i]+=Y-0.2;K.sol(u,v,0.5,0.5,7.5);},
  man:(u,v,fu,fv,crew,pose='stand')=>bakePerson(k.P,u,Y,v,fu,fv,pose,r,crew),
  // a car on the drive, its nose toward (du, dv): one you can drive away (the tile's parked cars)
  car:(u,v,du,dv)=>{const [x,z]=ckW(P,u,v),wx=du*P.c+dv*P.s,wz=-du*P.s+dv*P.c,c=luxCar(r);placeCar(c,x,z,Math.atan2(-wx,-wz));k.cars.push(c);},
  hedge:(u,v,su,sv,h=1.8)=>{K.b(u,0,v,su,h,sv,0x3f6e34);K.b(u,h,v,su+0.1,0.12,sv+0.1,0x4a7d3c);K.sol(u,v,su,sv,h);}};
  return K;}
// a stone wall along u at v (its top h), pillars every ~7 m and either side of each gap, lanterns on the gap's
function ckWall(K,u0,u1,v,gaps,h=1.5){let s=u0;const seg=(a,b)=>{const m=(a+b)/2,l=b-a;if(l<0.6)return;K.b(m,-0.4,v,l,h+0.4,0.5,ESTONE);K.b(m,h,v,l,0.12,0.7,ESTONE2);K.sol(m,v,l,0.5,h+0.2);
    const n=Math.max(1,Math.round(l/7));for(let i=0;i<=n;i++){const p=a+l*i/n;K.b(p,-0.4,v,0.75,h+0.75,0.75,ESTONE2);K.b(p,h+0.35,v,0.95,0.14,0.95,ESTONE);}};
  for(const [g0,g1] of gaps.concat([[u1,u1]]).sort((a,b)=>a[0]-b[0])){seg(s,Math.min(g0,u1));if(g0<u1)for(const p of [g0,g1]){K.b(p,-0.4,v,1.0,h+1.2,1.0,ESTONE2);K.b(p,h+0.8,v,1.2,0.16,1.2,ESTONE);K.lamp(p,h+0.96,v);K.sol(p,v,1,1,h+1.2);}s=Math.max(s,g1);}}
// a white picket fence along u at v
function ckPicket(K,u0,u1,v,gaps){let s=u0;for(const [g0,g1] of gaps.concat([[u1,u1]]).sort((a,b)=>a[0]-b[0])){const e=Math.min(g0,u1),l=e-s;
    if(l>0.3){K.b((s+e)/2,0.35,v,l,0.08,0.06,0xf6f6f2);K.b((s+e)/2,0.75,v,l,0.08,0.06,0xf6f6f2);for(let p=s;p<=e;p+=0.32)K.b(p,0,v,0.07,1.05,0.04,0xf8f8f4);K.sol((s+e)/2,v,l,0.2,1.1);}
    s=Math.max(s,g1);}}
// a pool: paving round the water, loungers along one side, a parasol
function ckPool(K,u,v,pu,pv){const {r,P,k}=K;K.b(u,-0.2,v,pu+3,0.27,pv+3,ESTONE);{const [x,z]=ckW(P,u,v);poolAdd({x,z,h:P.h,hu:pu/2,hv:pv/2,top:K.Y+0.07,depth:1.7});poolBasin(k.PL,k.PW,u,v,pu/2,pv/2,K.Y+0.07,1.7);}  // (one you can swim in: js/pools.js)
  for(let i=0;i<3;i++)K.b(u-pu/2+1+i*1.4,0.07,v+pv/2+1.0,0.75,0.32,1.9,0xf4f1ea);
  K.b(u+pu/2+0.9,0.07,v,0.08,2.3,0.08,0x777777);K.b(u+pu/2+0.9,2.37,v,2.4,0.12,2.4,pick([0xf2f2f2,0x2a6f9a,0xe8d6a8,0xc8322b],r));}
// a fountain in a round basin (solid)
function ckFountain(K,u,v){K.cyl(u,0,v,2.6,0.55,ESTONE,18);K.cyl(u,0.5,v,2.3,0.04,EWATER,18);K.cyl(u,0.5,v,0.35,1.5,ESTONE,8);K.cyl(u,1.95,v,1.0,0.2,ESTONE,12);K.cyl(u,2.15,v,0.18,0.6,ESTONE,6);K.sol(u,v,4.6,4.6,0.9);}

/* the houses: each faces +v, its middle at (u, vb), W wide, D deep; they return the front's v */
// a classic mansion: plastered, a stone plinth and cornice, a slate roof with chimneys, wings a floor lower, a
// portico of columns with a pediment over the door, clipped topiary
function ckMansion(K,u,vb,W,D,fl,ww){const {r}=K,col=pick(CK_PLASTER,r),rc=pick(CK_SLATE,r),H=fl*3.5,vf=vb+D/2;
  K.w(u,-0.6,vb,W,H+0.6,D,col,'classic');K.b(u,-0.6,vb,W+0.2,1.2,D+0.2,ESTONE2);K.b(u,H,vb,W+0.5,0.45,D+0.5,ESTONE);K.rf(u,H+0.45,vb,W+0.3,3.4,D+0.3,rc,true,col);K.sol(u,vb,W,D,H+3.8);
  for(const s of [-1,1])K.b(u+s*W*0.32,H+1.5,vb,1.2,3.4,1.2,ESTONE2);
  if(ww)for(const s of [-1,1]){const wu=u+s*(W/2+ww/2),wd=D-4,wh=H-3.5;
    K.w(wu,-0.6,vb-1,ww,wh+0.6,wd,col,'classic');K.b(wu,-0.6,vb-1,ww+0.2,1.2,wd+0.2,ESTONE2);K.b(wu,wh,vb-1,ww+0.4,0.4,wd+0.4,ESTONE);K.rf(wu,wh+0.4,vb-1,ww+0.3,2.6,wd+0.3,rc,false,col);K.sol(wu,vb-1,ww,wd,wh+3);}
  const ch=Math.min(H,7)-0.3;
  K.b(u,-0.3,vf+2.2,12,0.6,4.4,ESTONE);K.b(u,-0.3,vf+4.8,8,0.45,0.8,ESTONE);
  for(const c of [-4.5,-1.5,1.5,4.5]){K.b(u+c,0.3,vf+3.6,1,0.3,1,ESTONE);K.b(u+c,0.6,vf+3.6,0.7,ch-0.6,0.7,ECOL);K.b(u+c,ch,vf+3.6,0.95,0.3,0.95,ECOL);K.sol(u+c,vf+3.6,0.8,0.8,ch+0.3);}
  K.b(u,0.3+ch,vf+2.2,12.4,0.9,4.6,ECOL);K.rf(u,1.2+ch,vf+2.2,12.8,2.2,4.8,rc,true,ECOL);
  K.b(u,0.3,vf+0.07,2.2,3.3,0.12,0x4a2f1f);K.b(u,3.65,vf+0.08,2.2,0.6,0.1,0xffe2a8,K.k.G);
  for(const s of [-1,1])K.b(u+s*7.6,0,vf+1.4,1.2,2.6,1.2,0x3f6e34);
  return vf+5.2;}
// a Mediterranean villa: pastel plaster, a low terracotta roof, a loggia of columns across the front with a balcony
// over it, a little tower at one end with its own roof
function ckMedi(K,u,vb,W,D){const {r}=K,col=pick(CK_PLASTER,r),rc=pick(CK_TERRA,r),H=7,vf=vb+D/2,ts=r()<0.5?-1:1,tu=u+ts*(W/2-2.6);
  K.w(u,-0.5,vb,W,H+0.5,D,col,'classic');K.b(u,H,vb,W+0.6,0.3,D+0.6,0xf4efe6);K.rf(u,H+0.3,vb,W+1.2,2.3,D+1.2,rc,true,col);K.sol(u,vb,W,D,H+2.6);
  K.w(tu,H,vb-D/2+3,5.2,3.4,5.2,col,'classic');K.rf(tu,H+3.4,vb-D/2+3,6,1.8,6,rc,false,col);K.sol(tu,vb-D/2+3,5.2,5.2,H+5.2);
  const lw=W-6;K.b(u,-0.3,vf+1.8,lw+1,0.45,3.6,0xd8cdb6);
  for(let i=0;i<=5;i++){const cu=u-lw/2+lw*i/5;K.b(cu,0.15,vf+3.3,0.45,3.1,0.45,0xf4efe6);K.sol(cu,vf+3.3,0.5,0.5,3.3);}
  K.b(u,3.25,vf+1.8,lw+0.6,0.35,3.8,0xf4efe6);K.b(u,3.6,vf+3.55,lw+0.6,0.9,0.1,0xe8e2d6);  // (the balcony over it, its parapet)
  K.b(u,0.15,vf+0.07,1.8,2.7,0.12,0x5a3a24);K.b(u,2.95,vf+0.08,1.8,0.4,0.1,0xffe2a8,K.k.G);
  for(const s of [-1,1])K.b(u+s*(lw/2+1.6),-0.1,vf+1.2,1.6,0.6,1.6,pick([0xb84a6a,0xe0a33a,0x9b5fc0],r));  // (pots of flowers)
  return vf+3.8;}
// a modern villa: two white boxes stacked off-centre with glass walls, thin flat roofs overhanging, a stone fin
function ckModern(K,u,vb,W,D,side){const {r}=K,c1=pick([0xf7f7f5,0xeceae4,0xf2efe8],r),c2=pick([0xf7f7f5,0xd9dde0,0x3a3d42],r),vf=vb+D/2;
  K.w(u,-0.4,vb,W,4.2,D,c1,'glass');K.b(u,3.8,vb,W+2.4,0.35,D+1.6,0xe9e9e6);
  const u2=u-side*2.5,W2=W-6,D2=D-1.5,v2=vb-0.75;
  K.w(u2,4.15,v2,W2,3.4,D2,c2,'glass');K.b(u2,7.55,v2,W2+1.6,0.35,D2+1.4,0xe9e9e6);K.sol(u,vb,W,D,7.9);
  K.b(u+side*(W/2-0.3),-0.3,vb+0.5,0.6,7.5,D+1,0x8c8274);
  K.b(u-side*2,0,vf+0.06,1.6,2.9,0.12,0x6b4a2f);K.b(u2,7.9,v2,W2*0.5,0.12,D2*0.5,0x2c3e57);
  return vf+1;}
// a beach cottage: timber walls, a pitched roof, a veranda on posts along its front with a few steps
function ckCottage(K,u,vb,W,D){const {r}=K,col=pick(CK_TIMBER,r),rc=pick([0x5a6470,0x3f6e8a,0x8a4a3a,0x4b5560],r),H=r()<0.5?7:3.6,vf=vb+D/2;
  K.w(u,-0.4,vb,W,H+0.4,D,col,'house');K.b(u,H,vb,W+0.5,0.2,D+0.5,0xf4f4f0);K.rf(u,H+0.2,vb,W+0.6,2.6,D+0.6,rc,true,col);K.sol(u,vb,W,D,H+2.6);
  K.b(u,-0.2,vf+1.4,W,0.55,2.8,0xb89a74);for(const s of [-1,0,1])K.b(u+s*(W/2-0.2),0.35,vf+2.6,0.22,2.6,0.22,0xf4f4f0);
  K.b(u,2.95,vf+1.4,W+0.4,0.18,3.0,rc);K.b(u,0.35,vf+2.75,W-0.2,0.9,0.06,0xf4f4f0);  // (its roof and the rail)
  K.b(u,-0.2,vf+3.3,1.6,0.3,1.0,0xb89a74);K.b(u,0.35,vf+0.07,1.2,2.4,0.1,0x3f6e8a);
  for(const s of [-1,1])K.b(u+s*1.8,0.35,vf+1.6,0.7,0.45,0.7,0xe8e2d6);  // (two chairs on the veranda)
  return vf+3.8;}

/* the plots */
function ckGrand(K){const {P,r}=K,W=P.W,D=P.D;
  K.b(0,-0.15,0,W,0.2,D,ELAWN);ckWall(K,-W/2,W/2,D/2,[[-3.2,3.2]]);
  K.hedge(-W/2+0.5,0,1,D-1);K.hedge(W/2-0.5,0,1,D-1);K.hedge(0,-D/2+0.5,W-2,1);
  const t=r(),Hw=Math.min(W-26,28+r()*3),Hd=14+r()*2,vb=-D/2+21+Hd/2;
  const vf=t<0.55?ckMansion(K,0,vb,Hw,Hd,r()<0.6?3:2,Math.min(8,(W-Hw)/2-6)):t<0.8?ckMedi(K,0,vb,Hw,Hd):ckModern(K,0,vb,Hw,Hd,r()<0.5?-1:1);
  // the drive: a forecourt round a fountain in front of the house, out to the gate
  const fc=(vf+D/2)/2,fl=D/2-vf;K.b(0,-0.1,(vf+D/2)/2,Math.min(26,W-12),0.17,fl,EGRAVEL);if(fl>16)ckFountain(K,0,fc);  // (only with room to drive round it: well back from the gate)
  for(const s of [-1,1]){K.b(s*(Math.min(26,W-12)/2+3),-0.1,fc,3,0.25,Math.max(2,fl-4),pick([0xb84a6a,0xe0a33a,0x9b5fc0,0xd9574a],r));K.palm(s*(W/2-4),D/2-4);K.tree(s*(W/2-5),-D/2+19,0.9+r()*0.3);}
  if(r()<0.85)K.car(-7,fc+(fl>11?-1:0),0,1);if(r()<0.5)K.car(7,fc,0,-1);
  // behind: a pool, and a tennis court if there's room
  if(W>=66){ckPool(K,-W/2+14,-D/2+9,13,5.5);eCourtAt(K,W/2-15,-D/2+9);}else ckPool(K,0,-D/2+9,14,6);
  if(r()<0.45)K.man(-W/2+6,-D/2+18,1,0,[0x5a7a3a,0x3a3a30,0x2b1d14]);
  return P.gate;}
// Goldcrest's tennis court (js/estate.js) in this plot's frame: eCourt draws through an eFrame-like kit
function eCourtAt(K,u,v){eCourt({box:(a,y,b,su,h,sv,col)=>K.b(a,y-0.1,b,su,h,sv,col),sol:(a,b,su,sv,h)=>K.sol(a,b,su,sv,h-0.1)},u,v);}
function ckVilla(K){const {P,r}=K,W=P.W,D=P.D,side=P.gs,du=P.gate[0],dw=5;
  K.b(0,-0.15,0,W,0.2,D,ELAWN);ckWall(K,-W/2,W/2,D/2,[[du-dw/2,du+dw/2]],1.3);
  K.hedge(-W/2+0.5,0,1,D-1,1.6);K.hedge(W/2-0.5,0,1,D-1,1.6);K.hedge(0,-D/2+0.5,W-2,1,1.6);
  const gd=6.5,gv=-D/2+12;K.b(du,-0.1,(D/2+gv+gd/2)/2,dw-0.6,0.17,D/2-gv-gd/2,EGRAVEL);
  K.b(du,-0.3,gv,dw+0.4,3.3,gd,pick(CK_PLASTER,r));K.b(du,3,gv,dw+0.8,0.25,gd+0.4,0xe9e9e6);K.b(du,0,gv+gd/2+0.05,dw-0.8,2.5,0.1,0x8e9399);K.sol(du,gv,dw+0.4,gd,3.3);
  if(r()<0.8)K.car(du,gv+gd/2+3.4,0,-1);
  const Hw=Math.min(18+r()*3,W-dw-14),Hd=10+r()*2,hu=-side*(W/2-Hw/2-4),vb=-D/2+Hd/2+5,t=r();
  const vf=t<0.45?ckModern(K,hu,vb,Hw,Hd,side):t<0.75?ckMedi(K,hu,vb,Hw,Hd):ckMansion(K,hu,vb,Hw,Hd,2,0);
  ckPool(K,hu,Math.min(D/2-6,vf+5),Math.min(Hw-4,11),4.5);
  if(r()<0.8)K.palm(-side*(W/2-3),D/2-3);if(r()<0.6)K.tree(-side*(W/2-4),-D/2+4,0.8+r()*0.3);  // (a palm on the side away from the drive)
  return P.gate;}
function ckCottagePlot(K){const {P,r}=K,W=P.W,D=P.D,side=P.gs,du=P.gate[0];
  K.b(0,-0.15,0,W,0.2,D,ELAWN);ckPicket(K,-W/2,W/2,D/2,[[du-1.8,du+1.8]]);
  K.hedge(-W/2+0.4,0,0.8,D-1,1.2);K.hedge(W/2-0.4,0,0.8,D-1,1.2);K.hedge(0,-D/2+0.4,W-2,0.8,1.2);
  const Hw=Math.min(12+r()*3,W-9),Hd=8+r()*1.5,hu=-side*(W/2-Hw/2-2),vb=-D/2+Hd/2+4;
  const vf=ckCottage(K,hu,vb,Hw,Hd);
  K.b(du,-0.1,(vf+D/2)/2,3,0.17,D/2-vf+3,EGRAVEL);if(r()<0.55)K.car(du,(vf+D/2)/2,0,1);
  for(let i=0;i<4;i++)K.b(hu-Hw/2+1+i*(Hw-2)/3,-0.05,vf+5,1.4,0.35,1,pick([0xe8483c,0xf2b33d,0xd96aa0,0xf4f1ea],r));
  if(r()<0.7)K.palm(-side*(W/2-2.5),D/2-2.5);if(r()<0.5)K.tree(side*(W/2-3),-D/2+3,0.8);
  return P.gate;}
// one plot, built in its frame and turned into place
function ckPlot(k,P,X,Z){const r=rng(P.seed),K=ckKit(k,P,r);let gate;
  twFrame([k.B,k.P,k.G,k.I,k.GL,k.PL,k.PW],P.x-X,P.z-Z,P.h,()=>{gate=P.home?ckHomePlot(K):P.kind==='grand'?ckGrand(K):P.kind==='villa'?ckVilla(K):ckCottagePlot(K);});
  // the drive across the verge from the road to the gate: level with the road over its verge, then up the bank to the plot
  const [gu,gw]=gate,v0=P.D/2,v1=v0+CK_FB,v2=v1+RD_FLAT,ry=(rdNear(...ckW(P,gu,v2))||{y:P.Y}).y;
  const pt=(u,v,y)=>{const [x,z]=ckW(P,u,v);return [x-X,y,z-Z];},q=(a,b,ya,yb)=>{const Q=[pt(gu-gw/2,a,ya),pt(gu+gw/2,a,ya),pt(gu+gw/2,b,yb),pt(gu-gw/2,b,yb)];
    const cr=(Q[1][0]-Q[0][0])*(Q[2][2]-Q[0][2])-(Q[1][2]-Q[0][2])*(Q[2][0]-Q[0][0]);k.P.quad(cr>0?Q.reverse():Q,[0,1,0],EGRAVEL);};
  const w0=v2+RD_HW-CK_WALK-CK_WW/2,w1=w0+CK_WW;  // (the walking track across it: drawn by ckWalk)
  q(v0-0.2,v1,P.Y+0.07,ry+0.07);q(v1,w0,ry+0.07,ry+0.07);q(w1,v2+0.3,ry+0.07,ry+RD_Y-0.01);}
// the gate where the Coral Bridge comes in: pillars with lanterns either side of the road, walls with the island's
// name in lights, a guard in a booth on the right, both barriers up
function ckGateDraw(k,X,Z){const G=CK_GATE,K=ckKit(k,{x:G.x,z:G.z,h:G.h,c:G.c,s:G.s,Y:G.y},rng(7781)),o=RD_HW+1.4;
  twFrame([k.P,k.G],G.x-X,G.z-Z,G.h,()=>{
    for(const s of [-1,1]){K.b(s*o,-0.5,0,1.3,4.2,1.3,ESTONE2);K.b(s*o,3.7,0,1.6,0.2,1.6,ESTONE);K.lamp(s*o,3.9,0,0.45);K.sol(s*o,0,1.3,1.3,4.2);
      K.b(s*(o+7.3),-0.6,-0.4,13,2.6,0.7,ESTONE);K.b(s*(o+7.3),2.0,-0.4,13.3,0.16,0.9,ESTONE2);K.sol(s*(o+7.3),-0.4,13,0.7,2.2);
      for(const p of [o+4,o+8.5,o+13.6])K.b(s*p,-0.6,-0.4,0.9,3.0,0.9,ESTONE2);}
    // the name in lights on the left wall, facing the way in
    K.b(o+7.3,0.5,-0.82,9.2,1.2,0.12,0x2f3640);signText(k.G,'CORAL KEY',o+7.3,K.Y+0.75,-0.9,0.16,0xffe2a8,'-z');
    // the booth on the right: white walls, glass, a flat roof, the guard
    const bu=-(o+3.2),bv=4;K.b(bu,-0.3,bv,3.4,1.25,3,0xf4f4f0);K.b(bu,2.6,bv,4,0.3,3.6,0x3a3f46);
    for(const [a,b,su,sv] of [[1.65,0,0.08,3],[-1.65,0,0.08,3],[0,1.45,3.4,0.08],[0,-1.45,3.4,0.08]])K.b(bu+a,0.95,bv+b,su,1.65,sv,0x9ec4d0);
    K.b(bu,2.35,bv-1.5,3.6,0.25,0.06,0x2c3e57);K.lamp(bu,2.45,bv,0.3);K.sol(bu,bv,3.4,3,2.9);
    K.man(bu+0.6,bv,1,0,[0x2c3e57,0x1d2233,0x1a1a1a]);
    // the barriers, raised: a post and a striped arm standing up, each on its lane's right
    for(const [u,v] of [[-(RD_HW+0.5),2],[RD_HW+0.5,7]]){K.b(u,0,v,0.5,1.1,0.5,0xe8b830);for(let i=0;i<7;i++)K.b(u,1.1+i*0.5,v,0.14,0.5,0.14,i%2?0xc8322b:0xf6f6f2);}});}
// is (x, z) on (or within m of) a plot's drive, from the road's edge to its gate and a little in?
function ckOnDrive(x,z,m){const L=CK_GRID.get(Math.floor(x/CK_CELL)+','+Math.floor(z/CK_CELL));if(!L)return false;
  for(const P of L){const [u,v]=ckL(P,x,z);if(Math.abs(u-P.gate[0])<P.gate[1]/2+m&&v>P.D/2-2&&v<P.D/2+CK_FB+RD_FLAT+m)return true;}return false;}
// lamps along Coral Drive and Point Road: every 44 m on alternate sides, moved along a little to keep off the drives (the verges are level)
function ckLamps(k,key,X,Z){for(const E of RD_EDGES){if(E.name!=='Coral Drive'&&E.name!=='Point Road')continue;
  for(let i0=0;i0<E.pts.length;i0++){const s=i0*RD_STEP;if(s%44!==0||s<E.t0+8||s>E.t1-8)continue;const side=(s/44)%2?1:-1;
    let i=-1,x=0,z=0;for(const d of [0,3,-3,6,-6,9,-9]){const j=i0+d;if(j<1||j>=E.pts.length-1)continue;const a=E.pts[j][0]+E.nrm[j][0]*side*(RD_HW+1.2),b=E.pts[j][1]+E.nrm[j][1]*side*(RD_HW+1.2);if(!ckOnDrive(a,b,1.2)){i=j;x=a;z=b;break;}}
    if(i<0||Math.floor(x/CH)+','+Math.floor(z/CH)!==key)continue;const y=E.y[i]+RD_Y-0.1,lx=x-X,lz=z-Z;
    k.P.cyl(lx,y,lz,0.14,0.4,0x22262c,8,0.1);k.P.cyl(lx,y+0.4,lz,0.07,3.6,0x22262c,8,0.05,{top:false});k.P.box(lx,y+3.95,lz,0.42,0.12,0.42,0x22262c);k.G.box(lx,y+4.07,lz,0.32,0.42,0.32,0xffe7b0);k.P.box(lx,y+4.49,lz,0.5,0.1,0.5,0x22262c);
    k.hlamps.push(x,y+4.2,z,13,0.45);k.glows.push(x,y+4.25,z,1.2,1,0.9,0.7);k.boxes.push([x-0.18,z-0.18,x+0.18,z+0.18,y+4.6,y-1]);}}}
// the walking track: compacted gravel between timber edgings, CK_WALK out from the middle of Coral Drive and Point Road
// on both sides (each tile draws the stretches of road whose middle is in it), stopping short of any other road or a
// junction; benches every ~90 m on the green beyond it, facing the track, clear of the drives (seats)
const CK_TRACK=0xcbb48c,CK_EDGE=0x7a6448;
function ckWalk(k,cx,cz,key,X,Z){const P=k.P,v=(x,y,z)=>[x-X,y,z-Z];
  // the ground as the 5 m grid draws it (corners cached): the track lies just on it, so it's never buried
  const C=new Map(),cH=(i,j)=>{const q=i+','+j;let h=C.get(q);if(h===undefined)C.set(q,h=v2H(i*5,j*5));return h;},
    gY=(x,z)=>{const i=Math.floor(x/5),j=Math.floor(z/5),fx=x/5-i,fz=z/5-j,h=(a,b)=>cH(i+a,j+b);return fz>fx?h(0,0)+fz*(h(0,1)-h(0,0))+fx*(h(1,1)-h(0,1)):h(0,0)+fx*(h(1,0)-h(0,0))+fz*(h(1,1)-h(1,0));};
  const fq=(q,col)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],n=q[(i+1)%4];a+=p[0]*n[2]-n[0]*p[2];}P.quad(a>0?q.reverse():q,[0,1,0],col);};
  const free=(E,x,z)=>{const r=rdNear(x,z);return !r||(r.E===E||(r.E&&r.d>RD_HW+1.5)||(!r.E&&r.d>1.5));};
  for(const S of RD_TILES.get(key)||[]){const E=S.E;if(E.name!=='Coral Drive'&&E.name!=='Point Road')continue;
    for(let i=S.i0;i<=S.i1;i++){const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],[na,ma]=E.nrm[i],[nb,mb]=E.nrm[i+1],ya=E.y[i]+0.05,yb=E.y[i+1]+0.05;
      for(const sg of [-1,1]){const o=sg*CK_WALK,pa=[ax+na*o,az+ma*o],pb=[bx+nb*o,bz+mb*o];if(!free(E,...pa)||!free(E,...pb))continue;
        const pt=(px,pz,dy)=>v(px,gY(px,pz)+0.06+dy,pz);
        const st=(o0,o1,dy,col)=>fq([pt(ax+na*(o+o0),az+ma*(o+o0),dy),pt(ax+na*(o+o1),az+ma*(o+o1),dy),pt(bx+nb*(o+o1),bz+mb*(o+o1),dy),pt(bx+nb*(o+o0),bz+mb*(o+o0),dy)],col);
        st(-CK_WW/2+0.12,CK_WW/2-0.12,0,CK_TRACK);st(-CK_WW/2,-CK_WW/2+0.12,0.03,CK_EDGE);st(CK_WW/2-0.12,CK_WW/2,0.03,CK_EDGE);
        // a bench now and then on the far side, facing the track
        const s=i*RD_STEP;if(s%90===(sg>0?30:74)&&s>E.t0+10&&s<E.t1-10){const ob=sg*(CK_WALK+CK_WW/2+1.0),x=ax+na*ob,z=az+ma*ob;
          if(!ckOnDrive(x,z,1.5)&&free(E,x,z)){const h=Math.atan2(sg*na,sg*ma),[lx,,lz]=v(x,0,z);  // (its back away from the road; it faces -n·sg, toward the track)
            twFrame([P],lx,lz,h,()=>{for(const e of [-0.75,0.75]){P.box(e,ya-0.05,0,0.08,0.45,0.42,0x3e444c);}for(let j=0;j<3;j++)P.box(0,ya+0.4,-0.14+j*0.14,1.7,0.05,0.12,0x9a6a44);
              P.box(0,ya+0.5,0.2,1.7,0.4,0.05,0x9a6a44);});
            const fx=-sg*na,fz=-sg*ma,tx=ma,tz=-na;seat(k,x-tx*0.7,z-tz*0.7,x+tx*0.7,z+tz*0.7,ya+0.45,fx,fz);}}}}}}
// a tile's share: its plots, the gate, the lamps (from v2Chunk)
function ckDraw(k,cx,cz){const key=wrapCX(cx)+','+wrapCZ(cz),X=k.ox+(wrapCX(cx)-cx)*CH,Z=k.oz+(wrapCZ(cz)-cz)*CH;
  for(const P of CK_TILES.get(key)||[])ckPlot(k,P,X,Z);
  if(Math.floor(CK_GATE.x/CH)+','+Math.floor(CK_GATE.z/CH)===key)ckGateDraw(k,X,Z);
  ckLamps(k,key,X,Z);ckWalk(k,cx,cz,key,X,Z);}
// the big map: the plots, pale over the land, once zoomed in
function ckOnMap(g,ox,oz){if(BM.s<0.25)return;g.fillStyle='rgba(214,206,186,.85)';
  for(const P of CK_PLOTS){g.beginPath();for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const [x,z]=ckW(P,a*P.W/2,b*P.D/2);g.lineTo(bmX(x+ox),bmZ(z+oz));}g.fill();}}

/* residents: walkers and joggers on the verges of Coral Drive (turning back before a junction, so they never cross
   the road), and people strolling up and down inside their front walls; more by day, few at night or in the rain;
   they come and go only out of view. Their own instanced crowd (8 draw calls), only while the camera's on or near
   the island; you can't walk through them (ckFolkPush) */
const CKF_MAX=40,CKF_SEE=230,CKF={on:false,crowd:null,ppl:null,t:0};
function ckfMake(){const r=rng(5521),roads=RD_EDGES.filter(e=>e.name==='Coral Drive'||e.name==='Point Road'),tot=roads.reduce((a,e)=>a+e.len,0),L=[];
  const man=()=>makePed(pick(SHIRTS,r),pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));
  for(let i=0;i<56;i++){let q=r()*tot,E=roads[0];for(const e of roads){if(q<e.len){E=e;break;}q-=e.len;}const jog=r()<0.3,m=man();if(jog)m.jog=true;
    L.push({kind:'verge',E,s:clamp(q,E.t0+8,E.t1-8),dir:r()<0.5?1:-1,side:r()<0.5?-1:1,lo:(r()-0.5)*1.1,v:jog?2.6+r()*0.5:1.05+r()*0.35,jog,th:r(),man:m,pause:0});}
  for(const P of CK_PLOTS){if(r()>0.4||P.home)continue;const g0=P.gate[0]-P.gate[1]/2-1.2,g1=P.gate[0]+P.gate[1]/2+1.2,a=-P.W/2+2.2,b=P.W/2-2.2;
    const [u0,u1]=g0-a>b-g1?[a,g0]:[g1,b];if(u1-u0<6)continue;  // (the longer stretch of lawn beside the drive)
    L.push({kind:'garden',P,u0,u1,u:u0+r()*(u1-u0),dir:r()<0.5?1:-1,v:0.8+r()*0.3,th:r()*0.8,man:man(),pause:0});}
  return L;}
// where a verge walker is: s along its road, on its side's verge
function ckfVerge(p){const E=p.E,t=clamp(p.s/RD_STEP,0,E.pts.length-1.001),i=Math.floor(t),f=t-i,a=E.pts[i],b=E.pts[i+1],n=E.nrm[i],o=p.side*(CK_WALK+p.lo);
  return [a[0]+(b[0]-a[0])*f+n[0]*o,a[1]+(b[1]-a[1])*f+n[1]*o];}
function updateCoralFolk(dt){const c=camera.position,dc=Math.hypot(c.x-CK_O[0],c.z-CK_O[1]);
  if(dc>CK_O[2]+CKF_SEE){if(CKF.on){CKF.on=false;for(const o of Object.values(CKF.crowd))o.visible=false;}return;}
  if(!CKF.ppl)CKF.ppl=ckfMake();if(!CKF.crowd)CKF.crowd=makeCrowd(CKF_MAX);const fresh=!CKF.on;CKF.on=true;
  const h=dayT*24,act=(h>7&&h<20?0.85:h>6&&h<22.5?0.35:0.06)*(rain>0.3?0.25:1)*crowdK();CKF.t-=dt;const decide=fresh||CKF.t<=0;if(decide)CKF.t=1;
  const list=[];
  for(const p of CKF.ppl){const m=p.man,g=m.g;
    // where they are now
    let x,z,hd;if(p.kind==='verge')[x,z]=ckfVerge(p);else[x,z]=ckW(p.P,p.u,p.P.D/2-1.4);
    const far=Math.hypot(x-c.x,z-c.z)>CKF_SEE;
    if(decide){const want=p.th<act&&!far;if(want!==!!p.vis&&(fresh||far||!inView(x,z)))p.vis=want;}
    if(!p.vis||far||list.length>=CKF_MAX){g.visible=false;continue;}
    let sp=0;if(p.pause>0)p.pause-=dt;
    else if(p.kind==='verge'){sp=p.v;p.s+=p.dir*sp*dt;if(p.s<p.E.t0+6||p.s>p.E.t1-6){p.dir*=-1;p.s=clamp(p.s,p.E.t0+6,p.E.t1-6);}else if(!p.jog&&Math.random()<dt/40)p.pause=2+Math.random()*4;
      const [nx,nz]=ckfVerge(p);hd=Math.atan2(-(nx-x),-(nz-z));x=nx;z=nz;}
    else{sp=p.v;p.u+=p.dir*sp*dt;if(p.u<p.u0||p.u>p.u1){p.dir*=-1;p.u=clamp(p.u,p.u0,p.u1);p.pause=3+Math.random()*6;}
      const [nx,nz]=ckW(p.P,p.u,p.P.D/2-1.4);hd=Math.atan2(-(nx-x),-(nz-z));x=nx;z=nz;}
    if(hd!==undefined&&sp>0)p.h=hd;else if(p.h===undefined)p.h=0;
    const y=groundY(x,z);standPose(m);g.position.set(x,y,z);g.rotation.set(0,p.h,0);animPerson(m,sp,dt);g.position.y=y+m.bob;g.visible=true;list.push(p);}
  drawCrowd(CKF.crowd,list);for(const o of Object.values(CKF.crowd))o.visible=o.count>0;}
// you can't walk through them
function ckFolkPush(t,y){if(!CKF.on||!CKF.ppl)return;for(const p of CKF.ppl){const g=p.man.g;if(!g.visible)continue;const q=g.position,dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(Math.abs(q.y-y)>1.6)continue;if(d<0.6&&d>1e-4){t.x+=dx/d*(0.6-d);t.z+=dz/d*(0.6-d);}}}

/* your house: the villa nearest the gate is yours (CK_HOME): a modern two-storey house you walk into, built in place
   like the shops (outside walls on k.P, linings inside on k.I, lit evenly; windows of real glass on k.GL; drawn
   with its tile, the insides only near). Ground floor (HM.g0): a living room, the kitchen and a dining table, the
   stairs up along the back wall (HM.st); first floor (HM.g1): a landing round the opening over the stairs, the
   bedroom (E at the bed: sleep and save, js/save.js; you start here next time) and a study. A space (js/v2space.js):
   homeFloor, homeCeil, homeIn */
// in the house's own frame: a across (+ the plot's u), b from back to front; the outer walls at ±HM.W/2, ±HM.D/2
const HM={W:16,D:11,T:0.25,g0:0.35,g1:3.75,g2:7.15,st:{a0:-2.5,a1:2.6,b0:-5.25,b1:-3.85}};
HM.A=HM.W/2-HM.T;HM.B=HM.D/2-HM.T;
const CK_HOME=(()=>{let P=null,bd=1e9;for(const Q of CK_PLOTS)if(Q.kind==='villa'){const d=Math.hypot(Q.x-CK_GATE.x,Q.z-CK_GATE.z);if(d<bd){bd=d;P=Q;}}
  if(!P)return null;P.home=true;const side=P.gs,hu=-side*(P.W/2-11),vb=-P.D/2+10.5,w=(a,b)=>ckW(P,hu+a,vb+b),fh=(du,dv)=>Math.atan2(-(du*P.c+dv*P.s),-(-du*P.s+dv*P.c));
  const gd=6.5,gv=-P.D/2+12;
  return {P,hu,vb,Y:P.Y,w,door:w(0,HM.D/2+1.6),h:fh(0,1),car:[...ckW(P,P.gate[0],gv+gd/2+3.4),fh(0,1)],bed:[...w(-5.2,1.0),P.Y+HM.g1]};})();
const stH=a=>HM.g0+clamp((a-HM.st.a0)/(HM.st.a1-HM.st.a0),0,1)*(HM.g1-HM.g0);
const homeHole=(a,b)=>a>-2.6&&a<HM.st.a1&&b<HM.st.b1;
function homeAB(x,z){const H=CK_HOME;if(!H)return null;const [u,v]=ckL(H.P,x,z),a=u-H.hu,b=v-H.vb;return Math.abs(a)<HM.W/2+0.3&&Math.abs(b)<HM.D/2+0.3?[a,b]:null;}
// the floor under someone whose feet are at y: the ground floor, the first floor (not over the stairs), the stairs
function homeFloor(x,z,y){const q=homeAB(x,z);if(!q)return null;const [a,b]=q,Y=CK_HOME.Y;if(Math.abs(a)>HM.W/2||Math.abs(b)>HM.D/2)return null;
  let f=Y+HM.g0;if(y===undefined)return f;const lim=y+0.5;
  if(Math.abs(a)<HM.A&&Math.abs(b)<HM.B&&!homeHole(a,b)&&Y+HM.g1<=lim)f=Y+HM.g1;
  if(b>HM.st.b0&&b<HM.st.b1&&a>HM.st.a0-0.05&&a<HM.st.a1+0.05){const s=Y+stH(a);if(s<=lim&&s>f)f=s;}
  return f;}
function homeCeil(x,z,y){const q=homeAB(x,z);if(!q)return null;const [a,b]=q,Y=CK_HOME.Y;if(Math.abs(a)>HM.W/2||Math.abs(b)>HM.D/2)return null;
  return y!==undefined&&y<Y+HM.g1-1.2&&!homeHole(a,b)?Y+HM.g1-0.3:Y+HM.g2-0.05;}
const homeIn=(x,z,y)=>{const q=homeAB(x,z);return !!q&&Math.abs(q[0])<HM.W/2&&Math.abs(q[1])<HM.D/2&&(y===undefined||y<CK_HOME.Y+HM.g2);};
// the plot: the wall and gate, a drive to the garage, the house, a path from its door to the drive, a pool, palms
function ckHomePlot(K){const {P,r,k}=K,W=P.W,D=P.D,side=P.gs,du=P.gate[0],H=CK_HOME,hu=H.hu,vb=H.vb,vf=vb+HM.D/2;
  K.b(0,-0.15,0,W,0.2,D,ELAWN);ckWall(K,-W/2,W/2,D/2,[[du-2.5,du+2.5]],1.3);
  K.hedge(-W/2+0.5,0,1,D-1,1.6);K.hedge(W/2-0.5,0,1,D-1,1.6);K.hedge(0,-D/2+0.5,W-2,1,1.6);
  const gd=6.5,gv=-D/2+12;K.b(du,-0.1,(D/2+gv+gd/2)/2,4.4,0.17,D/2-gv-gd/2,EGRAVEL);
  K.b(du,-0.3,gv,5.4,3.3,gd,0xf4f2ec);K.b(du,3,gv,5.8,0.25,gd+0.4,0xe9e9e6);K.b(du,0,gv+gd/2+0.05,4.2,2.5,0.1,0x8e9399);K.sol(du,gv,5.4,gd,3.3);
  // the path: out from the door, then across to the drive
  K.b(hu,-0.1,vf+1.6,1.8,0.18,3.2,0xd8cdb6);const pu0=Math.min(hu,du),pu1=Math.max(hu,du);K.b((pu0+pu1)/2,-0.1,vf+3.6,pu1-pu0+1.8,0.18,1.6,0xd8cdb6);
  ckPool(K,hu-side*2,vf+7.8,8,4);K.palm(-side*(W/2-3),D/2-3);K.tree(-side*(W/2-4),-D/2+3,0.9);K.palm(side*(W/2-9),D/2-3);
  ckHouse(K);
  return P.gate;}
function ckHouse(K){const {k,P}=K,H=CK_HOME,Y=H.Y,{W,D,T,g0,g1,g2,A,B}=HM,hu=H.hu,vb=H.vb;
  const box=(G,a,y,b,sa,h,sb,col)=>G.box(hu+a,Y+y,vb+b,sa,h,sb,col),I=(a,y,b,sa,h,sb,col)=>box(k.I,a,y,b,sa,h,sb,col);
  const S=(a,b,sa,sb,top,bot)=>K.sol(hu+a,vb+b,sa,sb,top,bot);
  // a face lit as if facing up, pointing down (a ceiling: boxes have no bottoms)
  const ceil=(a0,b0,a1,b1,y)=>{const q=[[hu+a0,Y+y,vb+b0],[hu+a1,Y+y,vb+b0],[hu+a1,Y+y,vb+b1],[hu+a0,Y+y,vb+b1]];k.I.quad([q[0],q[3],q[2],q[1]],[0,-1,0],0xf4f2ec);};
  const WHITE=0xf4f2ec,WOOD=0x9a6a44,FRAME=0x2b2f36,LIN=0xf3f0ea;
  // the plinth and the ground floor
  box(k.P,0,-0.45,0,W+0.2,g0+0.4,D+0.2,0xb9b2a4);I(0,g0-0.04,0,W-0.1,0.04,D-0.1,0xc9ad86);
  // the outer walls: along a at b = ±(D/2 - T/2), along b at a = ±(W/2 - T/2); openings [s0, s1, y0, y1] (a door from g0)
  const walls=[
    {ax:'a',at:D/2-T/2,inn:-1,len:W/2,op:[[-0.8,0.8,g0,g0+2.4],[-7,-1.6,g0+0.25,g0+2.6],[1.6,7,g0+0.25,g0+2.6],[-7,-1.4,g1+0.55,g1+2.6],[2.2,7,g1+0.55,g1+2.6]]},
    {ax:'a',at:-D/2+T/2,inn:1,len:W/2,op:[[-7,-3.4,g0+0.9,g0+2.6],[-7,-3.4,g1+0.9,g1+2.6],[3.4,7,g1+0.9,g1+2.6],[3.4,7,g0+0.9,g0+2.6]]},
    {ax:'b',at:W/2-T/2,inn:-1,len:D/2,op:[[-2,3,g0+0.9,g0+2.6],[-1,3.5,g1+0.7,g1+2.6]]},
    {ax:'b',at:-W/2+T/2,inn:1,len:D/2,op:[[-2,3,g0+0.9,g0+2.6],[-1,3.5,g1+0.7,g1+2.6]]}];
  for(const Wl of walls){const L=Wl.len,piece=(s0,s1,y0,y1)=>{if(s1-s0<0.01||y1-y0<0.01)return;const m=(s0+s1)/2,l=s1-s0,li=Wl.at+Wl.inn*(T/2+0.012);
      if(Wl.ax==='a'){box(k.P,m,y0,Wl.at,l,y1-y0,T,WHITE);if(y1>g0)I(m,Math.max(y0,g0),li,l,Math.min(y1,g2)-Math.max(y0,g0),0.02,LIN);}
      else{box(k.P,Wl.at,y0,m,T,y1-y0,l,WHITE);if(y1>g0)I(li,Math.max(y0,g0),m,0.02,Math.min(y1,g2)-Math.max(y0,g0),l,LIN);}};
    const op=Wl.op.slice().sort((p,q)=>p[0]-q[0]),cuts=[-L,L];for(const o of op)cuts.push(o[0],o[1]);cuts.sort((p,q)=>p-q);
    for(let i=0;i+1<cuts.length;i++){const s0=cuts[i],s1=cuts[i+1];if(s1-s0<0.01)continue;const sm=(s0+s1)/2,hit=op.filter(o=>o[0]<sm&&o[1]>sm).sort((p,q)=>p[2]-q[2]);
      let y=-0.4;for(const o of hit){piece(s0,s1,y,o[2]);y=o[3];}piece(s0,s1,y,g2+0.35);}
    // glass in each window, a dark frame round it; solid: the wall all the way up but for the doorway
    for(const [s0,s1,y0,y1] of op){const m=(s0+s1)/2,l=s1-s0,door=y0===g0;
      const fr=(a,y,b,sa,h,sb)=>Wl.ax==='a'?box(k.P,a,y,b,sa,h,sb,FRAME):box(k.P,b,y,a,sb,h,sa,FRAME);
      if(!door){if(Wl.ax==='a')box(k.GL,m,y0,Wl.at,l,y1-y0,0.04,0xcfe6f0);else box(k.GL,Wl.at,y0,m,0.04,y1-y0,l,0xcfe6f0);}
      fr(m,y0-0.04,Wl.at,l+0.06,0.09,T+0.04);fr(m,y1-0.05,Wl.at,l+0.06,0.09,T+0.04);fr(s0+0.01,y0,Wl.at,0.08,y1-y0,T+0.04);fr(s1-0.01,y0,Wl.at,0.08,y1-y0,T+0.04);  // (each overlaps the wall a few cm: no face of it lies close to the wall's own)
      if(!door&&l>3)fr(m,y0,Wl.at,0.06,y1-y0,T+0.03);}
    const solid=(s0,s1,bot,top)=>{if(s1-s0<0.01)return;const m=(s0+s1)/2,l=s1-s0;if(Wl.ax==='a')S(m,Wl.at,l,T,top,bot);else S(Wl.at,m,T,l,top,bot);};
    const dr=op.find(o=>o[2]===g0);if(dr){solid(-L,dr[0],-0.5,g2+0.4);solid(dr[1],L,-0.5,g2+0.4);solid(dr[0],dr[1],g0+2.4,g2+0.4);}else solid(-L,L,-0.5,g2+0.4);}
  // wood cladding round the upper front windows, a canopy over the door, the double door standing open
  box(k.P,-4.2,g1+0.2,D/2+0.02,6.4,3.1,0.06,WOOD);box(k.P,0,g0+2.55,D/2+0.9,3.2,0.14,1.8,0xe9e9e6);
  for(const s of [-1,1])I(s*1.2,g0,D/2-T-0.05,0.8,2.35,0.05,0x6b4a2f);  // (folded back flat against the wall either side)
  // the roof: a flat slab with a parapet; its underside the first floor's ceiling
  box(k.P,0,g2,0,W+0.5,0.35,D+0.5,0xe9e9e6);for(const [a,b,sa,sb] of [[0,D/2+0.1,W+0.5,0.25],[0,-D/2-0.1,W+0.5,0.25],[W/2+0.1,0,0.25,D+0.5],[-W/2-0.1,0,0.25,D+0.5]])box(k.P,a,g2+0.35,b,sa,0.6,sb,0xe9e9e6);
  S(0,0,W,D,g2+0.95,g2);ceil(-A,-B,A,B,g2);
  // the first floor: a slab with the opening over the stairs; its underside the ground floor's ceiling
  for(const [a0,b0,a1,b1] of [[-A,HM.st.b1,A,B],[-A,-B,-2.6,HM.st.b1],[HM.st.a1,-B,A,HM.st.b1]]){I((a0+a1)/2,g1-0.3,(b0+b1)/2,a1-a0,0.3,b1-b0,0xb08a62);ceil(a0,b0,a1,b1,g1-0.3);
    S((a0+a1)/2,(b0+b1)/2,a1-a0,b1-b0,g1,g1-0.35);}
  // the stairs: solid steps up along the back wall, a panel closing the space under them, a glass balustrade
  const {a0:sa0,a1:sa1,b0:sb0,b1:sb1}=HM.st,n=Math.round((g1-g0)/0.18),run=(sa1-sa0)/n,bm=(sb0+sb1)/2,bw=sb1-sb0;
  for(let i=0;i<n;i++){const t=g0+(i+1)*(g1-g0)/n;I(sa0+(i+0.5)*run,g0,bm,run+0.01,t-g0,bw,0xc9ad86);I(sa0+(i+0.5)*run,t,bm,run+0.01,0.02,bw,0x8a6240);
    I(sa0+(i+0.5)*run,g0,sb1+0.04,run+0.01,t-g0,0.06,LIN);if(t-g0>0.3)S(sa0+(i+0.5)*run,sb1+0.06,run+0.02,0.12,t+1.0,-0.5);}
  box(k.GL,(sa0+sa1)/2,g0+0.5,sb1+0.08,sa1-sa0,g1-g0+0.5,0.03,0xcfe6f0);
  S(sa1+0.12,bm,0.25,bw,g1-0.4,-0.5);I(sa1+0.12,g0,bm,0.25,g1-0.3-g0,bw,LIN);  // (no walking under the top of the flight)
  // round the opening upstairs: a glass railing along its open side and across its far end
  box(k.GL,(-2.6+sa1)/2,g1,sb1+0.05,sa1+2.6,1.0,0.03,0xcfe6f0);I((-2.6+sa1)/2,g1+1.0,sb1+0.05,sa1+2.6,0.05,0.08,0x2b2f36);S((-2.6+sa1)/2,sb1+0.05,sa1+2.6,0.12,g1+1.1,g1-0.2);
  box(k.GL,-2.65,g1,bm,0.03,1.0,bw,0xcfe6f0);I(-2.65,g1+1.0,bm,0.08,0.05,bw,0x2b2f36);S(-2.65,bm,0.12,bw,g1+1.1,g1-0.2);
  // upstairs walls: across at b = -2.4 (a door into each room), and between the rooms at a = 0.5
  const pw=(a0,a1,b,gaps)=>{let s=a0;for(const [g0_,g1_] of gaps.concat([[a1,a1]])){if(g0_-s>0.05){I((s+g0_)/2,g1,b,g0_-s,g2-g1,0.12,LIN);S((s+g0_)/2,b,g0_-s,0.12,g2,g1-0.2);}if(g0_<a1){I((g0_+g1_)/2,g1+2.25,b,g1_-g0_,g2-g1-2.25,0.12,LIN);}s=g1_;}};
  pw(-A,A,-2.4,[[-4.4,-3.4],[3.4,4.4]]);I(0.5,g1,(-2.4+B)/2,0.12,g2-g1,B+2.4,LIN);S(0.5,(-2.4+B)/2,0.12,B+2.4,g2,g1-0.2);
  // downstairs: the living room (a < 0): a rug, a sofa facing the television on the end wall, a coffee table, a lamp, a plant
  I(-4.3,g0,0.6,4.6,0.015,3.6,0xc9b89a);
  I(-2.5,g0,0.6,0.95,0.42,3.2,0x5d6b7a);I(-2.1,g0+0.42,0.6,0.25,0.5,3.2,0x55626f);for(const s of [-1,1])I(-2.5,g0+0.42,0.6+s*1.5,0.95,0.2,0.2,0x55626f);S(-2.4,0.6,1.1,3.3,g0+0.9,g0-0.1);
  I(-4.6,g0,0.6,1.2,0.4,0.7,0x8a6240);S(-4.6,0.6,1.2,0.7,g0+0.4,g0-0.1);
  I(-A+0.3,g0,0.6,0.45,0.5,2.4,0x3a3d42);I(-A+0.05,g0+0.9,0.6,0.06,0.9,1.7,0x111418);S(-A+0.3,0.6,0.5,2.4,g0+0.5,g0-0.1);
  I(-A+0.5,g0,3.9,0.4,0.6,0.4,0x8a5a3a);k.I.blob(hu-A+0.5,Y+g0+0.6,vb+3.9,0.9,1.2,0.9,0x3f7a3a,{seg:7,rings:4});
  // the kitchen along the far end wall, an island, the dining table and its chairs (seats)
  I(A-0.35,g0,-0.3,0.65,0.9,6.2,0xf2f0ea);I(A-0.35,g0+0.9,-0.3,0.7,0.05,6.2,0x3a3d42);I(A-0.2,g0+1.6,-0.3,0.4,0.8,6.2,0xf2f0ea);S(A-0.35,-0.3,0.7,6.2,g0+0.95,g0-0.1);
  I(A-0.36,g0+0.95,-1.5,0.5,0.02,0.6,0x1a1a1a);I(A-0.36,g0+0.95,1.0,0.45,0.03,0.6,0xb8bcc4);
  I(4.4,g0,-0.3,1.0,0.92,2.6,0xf2f0ea);I(4.4,g0+0.92,-0.3,1.1,0.05,2.7,0x3a3d42);S(4.4,-0.3,1.1,2.7,g0+0.97,g0-0.1);
  I(3.2,g0+0.72,3.4,2.2,0.06,1.1,0x8a6240);for(const s of [-1,1])I(3.2+s*0.95,g0,3.4,0.08,0.72,0.9,0x6b4a2f);S(3.2,3.4,2.2,1.1,g0+0.78,g0-0.1);
  for(const [ca,cb,fb] of [[2.7,2.6,1],[3.7,2.6,1],[2.7,4.2,-1],[3.7,4.2,-1]]){I(ca,g0,cb,0.45,0.46,0.45,0x2f3640);I(ca,g0+0.46,cb-fb*0.2,0.45,0.5,0.05,0x2f3640);
    const [ax,az]=ckW(P,hu+ca-0.15,vb+cb),[bx,bz]=ckW(P,hu+ca+0.15,vb+cb),fx=fb*P.s,fz=fb*P.c;seat(k,ax,az,bx,bz,Y+g0+0.47,fx,fz);}
  // upstairs: the bedroom (a < 0.5): the bed, bedside tables, a wardrobe, a rug
  I(-6.6,g1,1.0,2.2,0.45,1.9,0xf4f1ea);I(-6.4,g1+0.45,1.0,1.8,0.12,1.95,0x7fa3c4);I(-A+0.08,g1,1.0,0.12,1.1,2.1,0x8a6240);I(-7.3,g1+0.45,1.0,0.5,0.12,1.5,0xffffff);S(-6.6,1.0,2.2,1.9,g1+0.6,g1-0.1);
  for(const s of [-1,1]){I(-7.4,g1,1.0+s*1.35,0.5,0.55,0.5,0x8a6240);I(-7.4,g1+0.55,1.0+s*1.35,0.18,0.3,0.18,0xfff1cc,k.G);}
  I(-6.2,g1,-1.95,2.6,2.2,0.6,0xe2ddd2);S(-6.2,-1.95,2.6,0.6,g1+2.2,g1-0.1);I(-3.6,g1,1.0,2.6,0.015,2.0,0xb7a3c9);  // (the wardrobe, in the corner clear of the door at a -4.4..-3.4; a rug)
  // the study (a > 0.5): a desk at the front window, a chair, shelves of books, an armchair
  I(4.5,g1,B-0.5,2.0,0.75,0.75,0x8a6240);I(4.5,g1+0.75,B-0.6,0.7,0.45,0.05,0x111418);S(4.5,B-0.5,2.0,0.75,g1+0.8,g1-0.1);I(4.5,g1,B-1.4,0.5,0.5,0.5,0x2f3640);
  I(0.8,g1,1.4,0.35,2.0,3.2,0x6b4a2f);for(let i=0;i<4;i++)I(0.82,g1+0.4+i*0.45,1.4,0.3,0.32,3.0,[0x8a3a3a,0x3a5a8a,0x5a7a3a,0xc9a45c][i]);S(0.8,1.4,0.4,3.2,g1+2,g1-0.1);
  I(6.6,g1,-0.6,1.0,0.45,1.0,0x5d6b7a);I(7.0,g1+0.45,-0.6,0.2,0.5,1.0,0x55626f);S(6.6,-0.6,1.0,1.0,g1+0.9,g1-0.1);
  // lights: glowing panels in each ceiling and night lights (world positions)
  for(const [a,b,y] of [[-4,0.5,g1-0.32],[4,0.5,g1-0.32],[-4,1,g2-0.07],[4,1,g2-0.07],[5,-4.5,g2-0.07]]){I(a,y-0.03,b,1.2,0.04,1.2,0xfff1cc);box(k.G,a,y-0.04,b,1.1,0.02,1.1,0xfff1cc);
    const [x,z]=H.w(a,b);k.hlamps.push(x,Y+y-0.3,z,7,0.32);}}
// the house on the minimap and the maps: where home is (js/hud.js)
const homeSpot=()=>CK_HOME?CK_HOME.door:null;
addSpace({name:'your house on Coral Key',floor:homeFloor,ceil:homeCeil,indoor:homeIn});
export {CK_ISLE,CK_SET,CK_FB,CK_BANK,CK_KINDS,CK_PLASTER,CK_TERRA,CK_SLATE,CK_TIMBER,ckW,ckL,CK_GATE,CK_PLOTS,CK_CELL,
  CK_GRID,CK_TILES,CK_BB,ckLevel,ckClear,ckKit,ckWall,ckPicket,ckPool,ckFountain,ckMansion,ckMedi,ckModern,ckCottage,
  ckGrand,eCourtAt,ckVilla,ckCottagePlot,ckPlot,ckGateDraw,ckLamps,CK_WALK,CK_WW,CK_TRACK,CK_EDGE,ckWalk,ckDraw,ckOnMap,ckOnDrive,CKF_MAX,CKF_SEE,CKF,
  ckfMake,ckfVerge,updateCoralFolk,ckFolkPush,HM,CK_HOME,stH,homeHole,homeAB,homeFloor,homeCeil,homeIn,ckHomePlot,
  ckHouse,homeSpot};

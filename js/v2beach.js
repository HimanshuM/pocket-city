/* ---------- beach life on Sunset Cay ---------- */
import * as THREE from 'three';
import {HAIRS,SKINS,clamp,lerp,pick,rng,wrapA} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {groundY,solidUp} from './world.js';
import {SEA_Y} from './coast.js';
import {animPerson,drawCrowd,makeCrowd,makePed,setPose,sitPose,standPose} from './people.js';
import {signText} from './depots.js';
import {cam} from './player.js';
import {dayT} from './daynight.js';
import {mist,rain} from './weather.js';
import {seat} from './seats.js';
import {v2Dist,v2H} from './v2.js';
import {rdClear} from './v2roads.js';
import {twClear,twFrame} from './v2town.js';
import {AZ_SITES,azClear,azW} from './v2azure.js';
import {hotelClear,htW} from './v2hotel.js';
import {THINGS} from './v2things.js';
import {resortArt,resortSpot,resortGuest} from './resort.js';
import {MARINA} from './v2boats.js';
// Two beaches (BEACHES): Town Beach along the west coast either side of the marina, and Cove Beach below the hotel.
// Each is laid out once (beachLayout, its own seeded random numbers) along its waterline (coastPts: points on the
// waterline with the way inland): parasols with towels or pairs of sun loungers (seats) in a band 8-16 m up the sand,
// sandcastles near the water, a lifeguard tower, a beach volleyball court with a net, a beach bar (a thatched hut, a
// counter with stools, a lit sign), surfboards, coolers, beach balls. They're baked into the ground's tiles like the
// reef (beachDraw from v2Chunk: no draw calls of their own; posts, the hut and the tower solid).
// People (BEACH.ppl) are one instanced crowd of their own (BEACH.crowd, 8 draw calls, plus the ball), simulated and
// drawn only while the camera's within BEACH_SEE: sunbathers lying on their towels (on their backs or fronts), people
// sitting on towels and loungers, children by their sandcastles, people paddling in the shallows and swimmers floating
// further out (bobbing), walkers going up and down the wet sand, four playing volleyball (the ball arcs over the net,
// they run to meet it and jump to hit it), the bar's staff and its customers on the stools, a lifeguard up the tower.
// How many are out follows the hour and the weather (beachActivity: busy from mid-morning to late afternoon, nobody
// sunbathing at night or in the rain, a few walkers in the evening); each person has a threshold, and people come and
// go only where you aren't looking. You can't walk through them (beachFolkPush); E by someone still: a chat, the
// lifeguard's advice, or a drink at the bar (js/v2things.js: placePeople).

const BEACH_SEE=260,BEACH_MAX=80;
const BEACH={crowd:null,ball:null,ppl:[],on:false,t:0,items:[],tiles:new Map(),bars:[],guards:[],laid:false};
const BEACHES=[
  {id:'town',name:'Town Beach',a:()=>[13652,-1992],b:()=>[13652,-1748],seed:7101},
  {id:'cove',name:'Cove Beach',a:()=>htW(-72,-96),b:()=>htW(72,-96),seed:7102},
  // each of Azure Isle's resorts has its own beach below it (js/v2azure.js)
  ...AZ_SITES.filter(S=>S.kind==='resort').map((S,i)=>({id:'az-'+S.id,name:S.title+' beach',a:()=>azW(S,-S.W/2+8,-S.D/2-30),b:()=>azW(S,S.W/2-8,-S.D/2-30),seed:7110+i}))];
const SWIM=[0x2b6fb3,0xd94141,0x23a39a,0xf2b33d,0x8a5cd6,0xe8483c,0x111111,0xff7aa8],TOWEL=[0xe8483c,0x3f7fd9,0xf2b33d,0x23a39a,0xffffff,0xff7aa8,0x8a5cd6,0x7cb85a];
const SAND=0xe2cf9c,STRAW=0xc9a96a;
// points on the waterline from near a to near b, every step metres, each with the way inland (n) and its distance
// along (s): walk each sample down the slope of the island's signed distance to the coast (v2Dist) onto it
function coastPts([ax,az],[bx,bz],step){const L=Math.hypot(bx-ax,bz-az),n=Math.ceil(L/step),out=[];let s=0,px=null,pz=null;
  for(let i=0;i<=n;i++){let x=lerp(ax,bx,i/n),z=lerp(az,bz,i/n),gx=1,gz=0;
    for(let k=0;k<6;k++){const d=v2Dist(x,z);gx=(v2Dist(x+0.5,z)-v2Dist(x-0.5,z));gz=(v2Dist(x,z+0.5)-v2Dist(x,z-0.5));const l=Math.hypot(gx,gz)||1;gx/=l;gz/=l;x-=gx*d;z-=gz*d;}
    if(px!==null)s+=Math.hypot(x-px,z-pz);px=x;pz=z;out.push({x,z,nx:gx,nz:gz,s});}
  return out;}
// a point d metres inland (negative: out in the water) at distance s along a beach's waterline, and the way inland
function along(P,s,d){let i=0;while(i<P.length-2&&P[i+1].s<s)i++;const a=P[i],b=P[i+1],t=clamp((s-a.s)/Math.max(1e-6,b.s-a.s),0,1);
  const nx=lerp(a.nx,b.nx,t),nz=lerp(a.nz,b.nz,t),l=Math.hypot(nx,nz)||1;return {x:lerp(a.x,b.x,t)+nx/l*d,z:lerp(a.z,b.z,t)+nz/l*d,nx:nx/l,nz:nz/l};}
const faceSea=q=>Math.atan2(q.nx,q.nz);  // (a heading looking out to sea: models face -z)
// the way along a beach's waterline at s (dir 1: the way s grows)
function tangent(Bc,s,dir){const a=along(Bc.P,s-0.5,0),b=along(Bc.P,s+0.5,0),l=Math.hypot(b.x-a.x,b.z-a.z)||1;return [(b.x-a.x)/l*dir,(b.z-a.z)/l*dir];}
// somewhere free for a thing on the sand: off the roads and town, clear of the marina, the signs, other things
function beachFree(x,z,r,Bc){if(!rdClear(x,z,r+2)||!twClear(x,z,r+1)||!hotelClear(x,z)||!azClear(x,z,r+1))return false;
  if(Bc.id==='town'&&Math.abs(z-MARINA.zc)<r+6&&x<13700)return false;
  for(const t of THINGS)if(Math.hypot(t.x-x,t.z-z)<r+2.5)return false;
  for(const it of BEACH.items)if(Math.hypot(it.x-x,it.z-z)<r+it.r)return false;return true;}
function beachLayout(){if(BEACH.laid)return;BEACH.laid=true;
  for(const Bc of BEACHES){const P=coastPts(Bc.a(),Bc.b(),2),L=P[P.length-1].s,r=rng(Bc.seed),I=BEACH.items,ppl=BEACH.ppl;Bc.P=P;Bc.L=L;
    const add=(t,q,d,o={})=>{const p=along(P,q,d);const it={t,x:p.x,z:p.z,h:o.h??faceSea(p),r:o.r??1.5,col:o.col,beach:Bc};I.push(it);return it;};
    const person=(kind,x,z,h,o={})=>{const sw=r()<0.45,skin=pick(SKINS,r),m=makePed(sw?skin:pick(SWIM,r),pick(SWIM,r),skin,pick(HAIRS,r));
      if(o.kid)m.g.scale.setScalar(0.62);m.g.rotation.order='YXZ';const p={kind,man:m,x,z,h,y:0,th:o.th??r(),beach:Bc,...o};
      if(resortArt)resortGuest(p,ppl.length);
      ppl.push(p);return p;};
    // the bar, the court, the tower first (they need the most room), then the spots along the sand
    const fit=(t,s0,d,rad)=>{for(let k=0;k<30;k++){const s=s0+(k%2?1:-1)*Math.ceil(k/2)*4,p=along(P,s,d);if(s>6&&s<L-6&&beachFree(p.x,p.z,rad,Bc))return add(t,s,d,{r:rad});}return null;};
    const bar=fit('bar',L*0.42,27,4.5),court=fit('court',L*0.7,21,7),tower=fit('tower',L*0.22,11,2.2);
    if(bar){const c=Math.cos(bar.h),s=Math.sin(bar.h),W=(u,v)=>[bar.x+u*c+v*s,bar.z-u*s+v*c];BEACH.bars.push(bar);
      {const [x,z]=W(0,-0.55);bar.staff=person('staff',x,z,bar.h,{th:0,uni:true,bar});}  // (behind the counter, which is on the sea side, facing out over it)
for(const u of [-1.1,0,1.1]){const [x,z]=W(u,-2.05);person('cust',x,z,bar.h+Math.PI,{th:r()*0.9});}}
    if(court){const c=Math.cos(court.h),s=Math.sin(court.h);court.pl=[];
      for(const [u,v] of [[-4,-1.8],[-5,1.8],[4,-1.8],[5,1.8]]){const x=court.x+u*c+v*s,z=court.z-u*s+v*c;court.pl.push(person('volley',x,z,0,{th:0.15+r()*0.2,u,v,hu:u,hv:v,court}));}
      court.ball={from:0,to:2,t:0,T:1.6};}
    if(tower){const p=person('guard',tower.x,tower.z,tower.h,{th:0});tower.guard=p;BEACH.guards.push(tower);}
    for(let s=5+r()*4;s<L-5;s+=5.5+r()*3.5){const d=8+r()*8,p=along(P,s,d);if(!beachFree(p.x,p.z,1.8,Bc))continue;
      const pair=r()<0.35,it=add(pair?'loungers':'towels',s,d,{r:1.8,col:pick(TOWEL,r)});it.col2=pick(TOWEL,r);it.para=pick(TOWEL,r);
      const c=Math.cos(it.h),sn=Math.sin(it.h),W=(u,v)=>[it.x+u*c+v*sn,it.z-u*sn+v*c];
      // who's there: on the towels lying down (feet toward the sea) or sitting up; on the loungers sitting back
      // (lying on your back: feet at the sea end; on your front: feet at the inland end; sitting: in the middle)
      for(const u of [-0.6,0.6]){if(r()<0.25)continue;const kind=pair?'lounge':r()<0.65?'sun':'sit',back=r()<0.7,[x,z]=W(u,pair?0.1:kind==='sit'?0:back?-0.85:0.85);
        person(kind,x,z,it.h,{back,th:r()});}
      if(r()<0.22){const q=along(P,s+1.5,4.6);if(beachFree(q.x,q.z,0.8,Bc)){const c2=add('castle',s+1.5,4.6,{r:0.9});person('kid',c2.x+Math.sin(c2.h)*0.75,c2.z+Math.cos(c2.h)*0.75,c2.h,{kid:true,th:r()*0.8});}}
      if(r()<0.12){const q=along(P,s-2,13);if(beachFree(q.x,q.z,0.6,Bc))add(r()<0.5?'board':'cooler',s-2,13,{r:0.6,col:pick(TOWEL,r)});}}
    // in the water: paddlers in the shallows, swimmers floating further out (clear of the marina); walkers on the wet sand
    for(let i=0;i<10;i++){const s=8+r()*(L-16),d=-(4+r()*9),p=along(P,s,d);if(Bc.id==='town'&&Math.abs(p.z-MARINA.zc)<40)continue;
      const deep=SEA_Y-v2H(p.x,p.z);if(deep<0.25||deep>1.6)continue;person(deep>1.1?'float':'wade',p.x,p.z,faceSea(p)+Math.PI,{s,d,v:0.3+r()*0.3,th:r(),ph:r()*6});}
    for(let i=0;i<5;i++){const s=r()*L;person('walk',0,0,0,{s,d:2.2+r()*1.5,dir:r()<0.5?1:-1,v:1.1+r()*0.4,th:r()*1.1});}}
  for(const it of BEACH.items){const key=Math.floor(it.x/80)+','+Math.floor(it.z/80);(BEACH.tiles.get(key)||BEACH.tiles.set(key,[]).get(key)).push(it);}}

/* the things on the sand, baked into a tile (in each one's own frame: front -z looking out to sea) */
function beachDraw(k,cx,cz,Y){beachLayout();const key=wrapCX(cx)+','+wrapCZ(cz),L=BEACH.tiles.get(key);if(!L)return;
  const X=k.ox+(wrapCX(cx)-cx)*80,Z=k.oz+(wrapCZ(cz)-cz)*80,P=k.P,G=k.G;
  for(const it of L){const lx=it.x-X,lz=it.z-Z,y=Y(lx,lz),c=Math.cos(it.h),s=Math.sin(it.h),W=(u,v)=>[lx+u*c+v*s,lz-u*s+v*c],ww=(u,v)=>[it.x+u*c+v*s,it.z-u*s+v*c];
    const sol=(u,v,r,top,bot)=>{const [a,b]=W(u,v);solidUp(k,a,b,r,r,top,bot);};
    twFrame([P,G],lx,lz,it.h,()=>{
      if(resortArt){resortSpot(P,G,it,y,(a,b)=>Y(...W(a,b)));return;}
      if(it.t==='towels'||it.t==='loungers'){
        P.cyl(0.9,y-0.3,0.2,0.035,2.6,0xf4f1ea,6);P.cyl(0.9,y+1.95,0.2,1.45,0.5,it.para,10,0.06);P.cyl(0.9,y+2.42,0.2,0.08,0.1,0xf4f1ea,6);  // (the parasol)
        if(it.t==='towels')for(const [u,cl] of [[-0.6,it.col],[0.6,it.col2]]){P.box(u,y+0.005,0,0.85,0.02,1.8,cl);P.box(u,y+0.012,-0.75,0.85,0.02,0.12,0xffffff);}
        else for(const [u,cl] of [[-0.6,it.col],[0.6,it.col2]]){for(const [a,b] of [[-0.25,-0.8],[0.25,-0.8],[-0.25,0.5],[0.25,0.5]])P.box(u+a,y,b,0.04,0.28,0.04,0xf4f1ea);
          P.box(u,y+0.28,-0.2,0.62,0.06,1.3,0xf4f1ea);P.box(u,y+0.34,-0.2,0.56,0.04,1.24,cl);
          P.quad([[u-0.29,y+0.34,0.45],[u+0.29,y+0.34,0.45],[u+0.29,y+0.95,0.95],[u-0.29,y+0.95,0.95]],[0,0.63,-0.77],cl);}}
      else if(it.t==='castle'){P.blob(0,y-0.05,0,0.9,0.28,0.9,SAND,{seg:8,rings:4,lump:0.2});for(const [a,b] of [[-0.28,-0.28],[0.28,-0.28],[-0.28,0.28],[0.28,0.28]])P.cyl(a,y+0.15,b,0.1,0.22,SAND,6);
        P.cyl(0,y+0.15,0,0.16,0.32,SAND,7,0.02);P.cyl(0.7,y,-0.3,0.12,0.18,0xe8483c,7,0.15);P.box(0.75,y,0.35,0.05,0.02,0.35,0x3f7fd9);}
      else if(it.t==='board'){P.blob(0,y-0.3,0,0.55,2.3,0.09,it.col,{seg:8,rings:5});}
      else if(it.t==='cooler'){P.box(0,y,0,0.6,0.36,0.4,0x3f7fd9);P.box(0,y+0.36,0,0.62,0.06,0.42,0xffffff);P.blob(0.9,y,0.4,0.36,0.36,0.36,0xf2b33d,{seg:8,rings:5});}
      else if(it.t==='court'){const R=0x3f7fd9;for(const v of [-4,4])P.box(0,y+0.005,v,16,0.02,0.08,R);for(const u of [-8,8])P.box(u,y+0.005,0,0.08,0.02,8,R);
        for(const v of [-4.6,4.6])P.cyl(0,y-0.3,v,0.06,2.75,0xd8d2c4,6);P.box(0,y+1.55,0,0.03,0.9,9.2,0x23262b);P.box(0,y+2.4,0,0.05,0.07,9.2,0xffffff);}
      else if(it.t==='tower'){for(const [a,b] of [[-0.8,-0.8],[0.8,-0.8],[-0.8,0.8],[0.8,0.8]])P.box(a,y-0.3,b,0.12,2.5,0.12,0xf4f1ea);
        P.box(0,y+2.2,0,2,0.12,2,0xd94141);P.box(0,y+2.32,0.8,2,0.9,0.08,0xd94141);for(const a of [-1,1])P.box(a,y+2.32,0,0.08,0.5,2,0xf4f1ea);
        P.box(0,y+2.32,0.2,0.55,0.45,0.5,0xf4f1ea);P.box(0,y+2.77,0.45,0.55,0.5,0.06,0xf4f1ea);
        for(let i=0;i<6;i++)P.box(0,y+0.3+i*0.35,-1.15-i*0.0,0.6,0.05,0.12,0xf4f1ea);P.box(-0.32,y,-1.15,0.05,2.2,0.05,0xf4f1ea);P.box(0.32,y,-1.15,0.05,2.2,0.05,0xf4f1ea);
        P.cyl(0.95,y+2.3,0.95,0.025,2.4,0xd8d2c4,5);P.quad([[0.95,y+4.2,0.95],[0.95,y+4.7,0.95],[1.75,y+4.45,0.95]],[0,0,1],0xd94141);P.quad([[0.95,y+4.7,0.95],[0.95,y+4.2,0.95],[1.75,y+4.45,0.95]],[0,0,-1],0xd94141);
        P.cyl(0,y+3.25,0.2,1.1,0.35,0xf2b33d,8,0.05);P.cyl(0,y+2.32,0.2,0.03,1,0xf4f1ea,5);}
      else if(it.t==='bar'){for(const [a,b] of [[-2,-1.4],[2,-1.4],[-2,1.4],[2,1.4]])P.cyl(a,y-0.2,b,0.09,2.9,0x8a5a3a,6);
        P.roof(0,y+2.7,0,5.2,1.4,3.8,STRAW,true,STRAW);P.box(0,y+2.62,0,5.0,0.08,3.6,0x8a5a3a);
        P.box(0,y,-1.35,4.2,1.05,0.5,0x9a6a44);P.box(0,y+1.05,-1.4,4.4,0.07,0.75,0xd8c39a);  // (the counter, on the sea side)
        P.box(0,y,1.3,4,0.9,0.4,0x8a5a3a);for(let i=0;i<10;i++)P.box(-1.6+i*0.35,y+0.9,1.3,0.1,0.28,0.1,pick([0x2f8f83,0xd94141,0xf2b33d,0x8a5cd6,0x7cb85a],()=>((i*7919)%13)/13));  // (bottles on the back shelf)
        for(const u of [-1.1,0,1.1]){P.cyl(u,y,-2.05,0.04,0.72,0x3a3d42,5);P.cyl(u,y+0.72,-2.05,0.2,0.06,0xd94141,8);}
        P.box(0,y+2.7,-1.95,2.6,0.5,0.08,0x1b6f69);signText(G,'BEACH BAR',0,y+2.82,-2.0,0.05,0xfff4dc,'-z');}});
    // what's solid, and the loungers' seats (world coordinates)
    if(it.t==='bar'){sol(0,-1.35,0.25,y+1.1,y-0.2);for(const u of [-2,2])sol(u,0,0.12,y+2.8,y-0.2);sol(0,1.3,0.25,y+1.2,y-0.2);for(const u of [-1.6,-0.6,0.6,1.6])sol(u,-1.35,0.25,y+1.1,y-0.2);}
    else if(it.t==='tower'){for(const [a,b] of [[-0.8,-0.8],[0.8,-0.8],[-0.8,0.8],[0.8,0.8]])sol(a,b,0.1,y+2.3,y-0.2);}
    else if(it.t==='court'){for(const v of [-4.6,4.6])sol(0,v,0.08,y+2.5,y-0.2);}
    else if(it.t==='towels'||it.t==='loungers'){sol(0.9,0.2,0.06,y+2.4,y-0.2);
      if(it.t==='loungers')for(const u of [-0.6,0.6]){const [ax,az]=ww(u-0.15,-0.2),[bx,bz]=ww(u+0.15,-0.2);seat(k,ax,az,bx,bz,y+0.34,-Math.sin(it.h),-Math.cos(it.h)).lounge={back:.2};}}}}

/* the people */
// how busy the beach is: 0 at night, the morning filling up, full in the afternoon; rain and fog send people home
function beachActivity(){const h=dayT*24,day=clamp((h-7.5)/2,0,1)*clamp((19.5-h)/2,0,1);return day*(1-0.85*clamp(rain*1.6,0,1))*(1-0.5*mist);}
const inView=(x,z)=>{const c=camera.position,dx=x-c.x,dz=z-c.z,d=Math.hypot(dx,dz);if(d>110)return false;if(d<6)return true;
  const fx=-Math.sin(cam.yaw),fz=-Math.cos(cam.yaw);return (dx*fx+dz*fz)/d>0.25;};
// each person's pose and place: the still ones once, the moving ones every frame
function placeStill(p){const m=p.man,g=m.g,y=groundY(p.x,p.z);p.y=y;g.rotation.set(0,p.h,0);
  if(p.kind==='sun'){standPose(m);m.armL.rotation.x=m.armR.rotation.x=p.back?0.1:-0.1;g.rotation.x=p.back?Math.PI/2:-Math.PI/2;g.position.set(p.x,y+0.13,p.z);}
  else if(p.kind==='sit'){setPose(m,1.45,-0.25,-0.35,0.2);g.position.set(p.x,y+0.12-0.74,p.z);}
  else if(p.kind==='lounge'){if(resortArt)setPose(m,1.14,-.096,.14,.31);else setPose(m,1.35,-0.1,0.25,0.5);g.rotation.x=0.45;g.position.set(p.x,y+0.36-0.74+0.12,p.z);}
  else if(p.kind==='kid'){setPose(m,1.45,-1.6,0.9,0.4);g.position.set(p.x,y+0.08-0.74*0.62,p.z);}
  else if(p.kind==='cust'){sitPose(m);m.armL.rotation.x=m.armR.rotation.x=0.9;g.position.set(p.x,y+0.78-0.74,p.z);}
  else if(p.kind==='staff'){standPose(m);m.armL.rotation.x=0.6;g.position.set(p.x,y,p.z);}
  else if(p.kind==='guard'){sitPose(m);g.position.set(p.x,y+2.32+0.45-0.74,p.z+0);const t=BEACH.guards.find(T=>T.guard===p);if(t){g.position.x=t.x+Math.sin(t.h)*0.2;g.position.z=t.z+Math.cos(t.h)*0.2;}}
  p.placed=true;}
function beachStep(dt){const now=performance.now()/1000;
  for(const p of BEACH.ppl){if(!p.vis||!p.beach.near)continue;const m=p.man,g=m.g;
    if(p.kind==='walk'){const Bc=p.beach;p.s+=p.dir*p.v*dt;if(p.s<3||p.s>Bc.L-3){p.dir*=-1;p.s=clamp(p.s,3,Bc.L-3);}
      const q=along(Bc.P,p.s,p.d),[tx,tz]=tangent(Bc,p.s,p.dir);p.h+=wrapA(Math.atan2(-tx,-tz)-p.h)*Math.min(1,dt*6);p.x=q.x;p.z=q.z;
      p.y=groundY(p.x,p.z);standPose(m);g.position.set(p.x,p.y,p.z);g.rotation.set(0,p.h,0);animPerson(m,p.v,dt);g.position.y=p.y+m.bob;}
    else if(p.kind==='wade'){p.ph+=dt*0.25;const Bc=p.beach,q=along(Bc.P,p.s+Math.sin(p.ph)*4,p.d),v=Math.cos(p.ph)*p.v;p.x=q.x;p.z=q.z;
      const [tx,tz]=tangent(Bc,p.s+Math.sin(p.ph)*4,Math.sign(v||1));p.h+=wrapA(Math.atan2(-tx,-tz)-p.h)*Math.min(1,dt*3);
      p.y=v2H(p.x,p.z);standPose(m);g.position.set(p.x,p.y,p.z);g.rotation.set(0,p.h,0);animPerson(m,Math.abs(v),dt);g.position.y=p.y+m.bob;}
    else if(p.kind==='float'){p.ph+=dt;standPose(m);m.armL.rotation.x=m.armR.rotation.x=2.6;g.rotation.set(Math.PI/2,p.h+p.ph*0.05,0);
      g.position.set(p.x,SEA_Y-0.12+0.05*Math.sin(p.ph*1.3),p.z);}
    else if(p.kind==='volley'){const C=p.court,b=C.ball,tgt=C.pl[b.to],c=Math.cos(C.h),s=Math.sin(C.h);
      // run toward where the ball's coming down (the one it's for), else drift back to your place
      let wu=p.hu,wv=p.hv;if(p===tgt){wu=b.lu;wv=b.lv;}const du=wu-p.u,dv=wv-p.v,dl=Math.hypot(du,dv),sp=dl>0.15?Math.min(3.2,dl*2.5):0;
      if(sp>0){p.u+=du/dl*sp*dt;p.v+=dv/dl*sp*dt;}p.x=C.x+p.u*c+p.v*s;p.z=C.z-p.u*s+p.v*c;p.y=groundY(p.x,p.z);
      const face=C.h+(p.hu<0?-Math.PI/2:Math.PI/2);p.h=sp>0.3?Math.atan2(-(du*c+dv*s),-(-du*s+dv*c)):face;
      standPose(m);g.rotation.set(0,p.h,0);animPerson(m,sp,dt);const hit=p.jump>0?Math.sin(clamp(p.jump,0,1)*Math.PI):0;
      if(p.jump>0)p.jump-=dt*2.2;if(hit>0||p===tgt&&b.t>b.T-0.35){m.armL.rotation.x=m.armR.rotation.x=2.9;m.armL.low.rotation.x=m.armR.low.rotation.x=0.1;}
      g.position.set(p.x,p.y+m.bob+hit*0.45,p.z);}}
  // the ball: from one player's hands over the net to a spot by one on the other side, who jumps to hit it on
  for(const C of BEACH.items){if(C.t!=='court'||!C.pl[0].vis||!C.beach.near)continue;const b=C.ball,P=C.pl,c=Math.cos(C.h),s=Math.sin(C.h);
    if(b.lu===undefined){const T=P[b.to];b.lu=T.hu+(Math.random()-0.5)*2;b.lv=T.hv+(Math.random()-0.5)*2.5;}
    b.t+=dt;if(b.t>=b.T){P[b.to].jump=1;b.from=b.to;const side=P[b.from].hu<0?1:-1,cand=P.map((q,i)=>i).filter(i=>Math.sign(P[i].hu)===side);
      b.to=cand[Math.floor(Math.random()*cand.length)];b.t=0;b.T=1.3+Math.random()*0.6;const T=P[b.to];b.lu=T.hu+(Math.random()-0.5)*2.4;b.lv=T.hv+(Math.random()-0.5)*3;
      b.fu=P[b.from].u;b.fv=P[b.from].v;}
    const f=P[b.from],u0=b.fu??f.u,v0=b.fv??f.v,k=b.t/b.T,u=lerp(u0,b.lu,k),v=lerp(v0,b.lv,k),h=2.3+4.2*Math.sin(k*Math.PI)-0.3*k;
    if(!BEACH.ball){const B=new GB();B.blob(0,-0.11,0,0.22,0.22,0.22,0xffffff,{seg:8,rings:6});B.box(-0.112,-0.03,-0.02,0.005,0.06,0.04,0xf2b33d);BEACH.ball=new THREE.Mesh(B.build(),propMat);BEACH.ball.castShadow=true;scene.add(BEACH.ball);}
    BEACH.ball.visible=true;BEACH.ball.position.set(C.x+u*c+v*s,groundY(C.x,C.z)+h,C.z-u*s+v*c);BEACH.ball.rotation.x+=dt*6;}}
function updateBeach(dt){const c=camera.position;let near=false;
  for(const Bc of BEACHES){const [ax,az]=Bc.a(),[bx,bz]=Bc.b(),nr=Math.hypot((ax+bx)/2-c.x,(az+bz)/2-c.z)<BEACH_SEE+Math.hypot(bx-ax,bz-az)/2;
    Bc.fresh=nr&&!Bc.near;Bc.near=nr;if(nr)near=true;}  // (fresh: just come near it, so its people are where they should be at once)
  if(!near){if(BEACH.on){BEACH.on=false;for(const o of Object.values(BEACH.crowd))o.visible=false;if(BEACH.ball)BEACH.ball.visible=false;}return;}
  beachLayout();if(!BEACH.crowd)BEACH.crowd=makeCrowd(BEACH_MAX);BEACH.on=true;if(BEACHES.some(B=>B.fresh))BEACH.t=0;  // (arriving: everyone where they should be at once)
  // who's out: the bar's staff while it's open, the lifeguard by day, the rest by how busy it is (walkers into the evening)
  const a=beachActivity(),h=dayT*24,open=h>8&&h<23,list=[];BEACH.t-=dt;const decide=BEACH.t<=0;if(decide)BEACH.t=1;
  for(const p of BEACH.ppl){if(!p.beach.near){p.man.g.visible=false;continue;}const fresh=p.beach.fresh;
    if(decide){const want=p.kind==='staff'?open&&rain<0.6:p.kind==='guard'?a>0.3:p.kind==='walk'?p.th<Math.max(a*0.8,h>17&&h<22.5&&rain<0.3?0.45:0):p.kind==='cust'?open&&p.th<Math.max(a,h>18&&h<23?0.6:0)&&rain<0.5:p.th<a;
      if(want!==!!p.vis&&(fresh||!inView(p.x||p.man.g.position.x,p.z||p.man.g.position.z))){p.vis=want;if(want&&!p.placed&&p.kind!=='walk'&&p.kind!=='wade'&&p.kind!=='float'&&p.kind!=='volley')placeStill(p);}
      if(p.vis===undefined)p.vis=false;}
    p.man.g.visible=!!p.vis;if(p.vis&&list.length<BEACH_MAX)list.push(p);}
  if(BEACH.ball)BEACH.ball.visible=false;
  beachStep(dt);drawCrowd(BEACH.crowd,list);for(const o of Object.values(BEACH.crowd))o.visible=o.count>0;}
// you can't walk through them
function beachFolkPush(t,y){if(!BEACH.on)return;for(const p of BEACH.ppl){if(!p.vis||!p.beach.near||p.kind==='float'||p.kind==='guard')continue;const g=p.man.g.position,dx=t.x-g.x,dz=t.z-g.z,d=Math.hypot(dx,dz);
  if(Math.abs(g.y-y)>1.6)continue;const R=p.kind==='sun'||p.kind==='lounge'?0.55:0.6;if(d<R&&d>1e-4){t.x+=dx/d*(R-d);t.z+=dz/d*(R-d);}}}
export {BEACH_SEE,BEACH_MAX,BEACH,BEACHES,SWIM,TOWEL,SAND,STRAW,coastPts,along,faceSea,tangent,beachFree,beachLayout,beachDraw,beachActivity,inView,placeStill,beachStep,updateBeach,beachFolkPush};

/* ---------- world v2: the sea round Sunset Cay (swimming, diving, the reef) ---------- */
import * as THREE from 'three';
import {CH,NEW_WORLD,clamp,hash2,lerp,pick,rng} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera,hemi,scene,sky,starMat,sun} from './renderer.js';
import {GB} from './geometry.js';
import {groundY} from './world.js';
import {SEA_Y,water} from './coast.js';
import {gatherBoxes,pushBoxes} from './collision.js';
import {terVN} from './terrain.js';
import {cam,player} from './player.js';
import {dayLit} from './daynight.js';
import {poolAt} from './pools.js';
import {toast} from './save.js';
import {V2_CLUSTER,v2Dist,v2H} from './v2.js';
import {nwWaterAt} from './nwwater.js';
import {isleDist,nwTile} from './nwland.js';
import {spaceUnder} from './v2space.js';
import {WALLET,walletSave} from './v2shops.js';
import {HOTEL} from './v2hotel.js';
// The sea round Sunset Cay is a place you go into, not just a flat plane:
//   - Swimming: walk into water deeper than SW_DEEP and you swim at the surface (swimStep, from walk() in
//     js/player.js; player.swim = {air, t}); Shift dives, Space rises, otherwise you drift gently up. player.y is
//     where your feet would be standing (the camera looks at y + 1.7): at the surface SW_TOP, at most a body's length
//     under the sea floor's height so you lie just over it. Your model lies face down, kicking and reaching.
//   - Air (SW_AIR seconds): it runs down while your head is under, fills again at the surface; with none left you're
//     carried up. The HUD shows it (swimMode).
//   - Underwater (the camera below the surface, seaFx from updateWeather): a blue-green fog that closes in and darkens
//     with depth and at night, the surface seen from below (UNDER: the sea plane is one-sided), the sky hidden, the
//     sun dimmed, no rain (seaUnder in js/weather.js); the camera stays on its side of the surface and above the floor
//     (js/camera.js).
//   - The reef (REEF: off the hotel's cove, 3 to 9 m down): coral heads, branching and table corals, sea fans, sea
//     grass, rocks and starfish baked into the sea tiles' props (seaDraw, from v2Chunk), schools of fish (one
//     instanced mesh, drawn only with the camera under water near the reef: updateSea), pearls in oysters and a
//     sunken boat with a chest (SEA_FINDS: E takes them, seaUse/seaHint; kept in your purse and bag, and which
//     you've found in localStorage, so they stay found).
// Only round the cay (seaHere: its tiles less a ring at the edge): elsewhere the old world's sea is unchanged.
const SW_DEEP=1.3,SW_TOP=SEA_Y-1.72,SW_AIR=45;
const seaHere=(x,z)=>{const cx=wrapCX(Math.floor(x/CH)),cz=wrapCZ(Math.floor(z/CH)),b=V2_CLUSTER;return cx>b[0]&&cx<b[2]&&cz>b[1]&&cz<b[3]||nwTile(cx,cz);};  // (the islands' tiles but the outer ring: js/v2.js; and the new world's islands' tiles, js/nwland.js)

/* swimming */
function swimStep(dt,inp){const p=player;
  if(p.inside||p.deck||p.car||p.sit)return false;
  if(!p.swim){const P=poolAt(p.x,p.z),Lw=P?null:nwWaterAt(p.x,p.z),wl=P?P.top-0.12:Lw!==null?Lw:SEA_Y;  // (a swimming pool's water, js/pools.js; a lake's or a river's in the new world, js/nwwater.js; else the sea's)
    if(!P&&Lw===null&&(!seaHere(p.x,p.z)||isleDist(p.x,p.z,v2Dist)>4))return false;  // (only in the sea, never down a level under the island)
    const g=groundY(p.x,p.z,p.y);if(!(g<wl-SW_DEEP&&p.y<wl-SW_DEEP+0.4))return false;
    p.swim={air:1,t:0,low:false,pool:P,wl};p.vy=Math.min(0,p.vy);p.man.g.rotation.order='YXZ';}
  const S=p.swim,top=S.wl-1.72,sy=Math.sin(cam.yaw),cy=Math.cos(cam.yaw),under=p.y<top-0.3;S.t+=dt;  // (top: your feet's height floating at the surface)
  let mx=-sy*inp.y+cy*inp.x,mz=-cy*inp.y-sy*inp.x;const m=Math.hypot(mx,mz),sp=(under?2.6:1.9)*Math.min(1,m);
  if(m>0.01){mx/=m;mz/=m;p.h+=Math.atan2(Math.sin(Math.atan2(-mx,-mz)-p.h),Math.cos(Math.atan2(-mx,-mz)-p.h))*(1-Math.exp(-dt*6));}
  const t={x:p.x+mx*sp*dt,z:p.z+mz*sp*dt};
  if(S.pool){const Q=poolAt(t.x,t.z,-0.3);
    if(Q)S.pool=Q;  // (on into another part of the same water: The Lagoon's pools run into each other)
    else{const g2=groundY(t.x+mx*0.4,t.z+mz*0.4,S.wl);
      if(p.y>top-0.4&&m>0.3&&g2<=S.wl+0.7&&!poolAt(t.x+mx*0.4,t.z+mz*0.4)){p.x=t.x+mx*0.4;p.z=t.z+mz*0.4;p.y=g2;p.vy=0;p.swim=null;const M=p.man;M.g.rotation.x=0;M.armL.rotation.z=M.armR.rotation.z=0;return false;}  // (at the side, at the surface: you climb out)
      t.x=p.x;t.z=p.z;}}  // (the pool's wall)
  else if(!seaHere(t.x,t.z)){t.x=p.x;t.z=p.z;}
  pushBoxes(t,0.4,gatherBoxes(t.x,t.z),p.y+1.3);  // (the jetty's piles, the ferry: at your body's height)
  const moved=Math.hypot(t.x-p.x,t.z-p.z)/Math.max(dt,1e-4);p.x=t.x;p.z=t.z;
  // up and down: Shift dives, Space rises, else a gentle drift up; with no air left you're carried up
  const want=S.air<=0?1.8:inp.run?-1.8:inp.jump?1.8:under?0.3:0;p.vy+=(want-p.vy)*(1-Math.exp(-dt*4));p.y+=p.vy*dt;
  const g=groundY(p.x,p.z,p.y);p.y=clamp(p.y,g-0.9,top);if(p.y>=top&&p.vy>0)p.vy=0;
  if(S.pool)p.y=Math.max(p.y,S.pool.bot-0.2);  // (not through a pool's floor)
  // air: running down with your head under, filling again at the surface
  const headUnder=p.y+1.8<S.wl;
  if(headUnder){S.air=Math.max(0,S.air-dt/SW_AIR);if(S.air<0.25&&!S.low){S.low=true;toast('Running out of air: swim up!');}}
  else{S.air=Math.min(1,S.air+dt/3);if(S.air>0.6)S.low=false;}
  // back on your feet where it's shallow
  if(g>S.wl-SW_DEEP+0.1&&!headUnder){p.swim=null;p.y=g;p.vy=0;const M=p.man;M.g.rotation.x=0;M.armL.rotation.z=M.armR.rotation.z=0;return false;}
  // the pose: a front crawl while you're moving (flat and face down, the arms turning over in turn: reach ahead, pull
  // under you, swing back over the water; a quick flutter kick), treading water while you're not (upright with your
  // head out at the surface, level under it; hands sculling, a slow kick). The model is turned about its feet, so it's
  // placed to keep its middle where you are
  const M=p.man,swim=moved>0.3,tw=swim?(headUnder?1.5:1.42):headUnder?1.4:0.3;if(S.tilt===undefined)S.tilt=tw;S.tilt+=(tw-S.tilt)*(1-Math.exp(-dt*4));
  S.ph=(S.ph||0)+dt*(swim?2.8:1.4);const tl=S.tilt,fx=-Math.sin(p.h),fz=-Math.cos(p.h),cy0=p.y+(swim&&!headUnder?1.8:1.45);
  M.g.position.set(p.x-fx*1.1*Math.sin(tl),cy0-1.1*Math.cos(tl),p.z-fz*1.1*Math.sin(tl));M.g.rotation.set(-tl,p.h,0);M.bob=0;
  const k=Math.sin(S.ph*3.2);
  if(swim){for(const [A,o] of [[M.armL,0],[M.armR,Math.PI]]){const a=((S.ph+o)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);A.rotation.x=Math.PI-a;A.rotation.z=0;
      A.low.rotation.x=a>Math.PI?0.25+0.9*Math.sin(a-Math.PI):0.2;}  // (the elbow bends on the way back over)
    M.legL.rotation.x=k*0.3;M.legR.rotation.x=-k*0.3;M.legL.low.rotation.x=-0.15-0.25*Math.max(0,k);M.legR.low.rotation.x=-0.15-0.25*Math.max(0,-k);}
  else if(!headUnder){const q=Math.sin(S.ph*2);M.armL.rotation.x=M.armR.rotation.x=0.5+0.2*q;M.armL.rotation.z=-0.7-0.25*q;M.armR.rotation.z=0.7+0.25*q;M.armL.low.rotation.x=M.armR.low.rotation.x=0.6;
    const e=Math.sin(S.ph*1.6);M.legL.rotation.x=0.35+e*0.3;M.legR.rotation.x=0.35-e*0.3;M.legL.low.rotation.x=-0.8-0.3*e;M.legR.low.rotation.x=-0.8+0.3*e;}  // (treading water)
  else{const q=Math.sin(S.ph*1.5);M.armL.rotation.x=M.armR.rotation.x=0.35+0.25*q;M.armL.rotation.z=-1.25-0.15*q;M.armR.rotation.z=1.25+0.15*q;M.armL.low.rotation.x=M.armR.low.rotation.x=0.5;
    const e=Math.sin(S.ph*1.2);M.legL.rotation.x=0.15+e*0.15;M.legR.rotation.x=0.15-e*0.15;M.legL.low.rotation.x=-0.45;M.legR.low.rotation.x=-0.45;}  // (hovering under water: hands sculling out to the sides)
  return true;}
const swimMode=()=>{const S=player.swim,u=player.y+1.8<S.wl;return (u?'Diving':'Swimming')+(S.air<0.999?' · air '+Math.round(S.air*100)+'%':'')+(u?'':' · Shift to dive');};

/* dry places: where the sea plane (one flat surface over the whole island, hidden under its ground) mustn't be
   drawn although the floor goes below sea level: the hotel's car park and cinema, the castle's passage (js/v2castle.js).
   Turned rectangles (centre, cos/sin of the heading, half sizes along and across: like oBoxMake); the water's shader
   leaves them out. */
const DRY_N=8,DRY_A=[...Array(DRY_N)].map(()=>new THREE.Vector4()),DRY_B=[...Array(DRY_N)].map(()=>new THREE.Vector2()),DRY={n:{value:0}};
function addDry(x,z,h,hu,hv){const i=DRY.n.value;if(i>=DRY_N)return;DRY_A[i].set(x,z,Math.cos(h),Math.sin(h));DRY_B[i].set(hu,hv);DRY.n.value=i+1;}
const dryAt=(x,z)=>{for(let i=0;i<DRY.n.value;i++){const a=DRY_A[i],dx=x-a.x,dz=z-a.y;if(Math.abs(dx*a.z-dz*a.w)<DRY_B[i].x&&Math.abs(dx*a.w+dz*a.z)<DRY_B[i].y)return true;}return false;};
{const prev=water.material.onBeforeCompile;water.material.onBeforeCompile=(sh,rd)=>{if(prev)prev(sh,rd);Object.assign(sh.uniforms,{dryA:{value:DRY_A},dryB:{value:DRY_B},dryN:DRY.n});
  sh.fragmentShader='uniform vec4 dryA['+DRY_N+'];uniform vec2 dryB['+DRY_N+'];uniform int dryN;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'
    +'for(int i=0;i<'+DRY_N+';i++){if(i>=dryN)break;vec2 d=vLandW-dryA[i].xy;if(abs(d.x*dryA[i].z-d.y*dryA[i].w)<dryB[i].x&&abs(d.x*dryA[i].w+d.y*dryA[i].z)<dryB[i].y)discard;}');};}
water.material.needsUpdate=true;  // (in case it was already compiled without the dry places)
addDry(HOTEL.x,HOTEL.z,HOTEL.h,31,25);  // (the hotel, its ramp, car park and cinema: js/v2hotelb.js)

/* underwater: the look of it */
const UNDER=new THREE.Mesh(new THREE.PlaneGeometry(500,500),new THREE.MeshBasicMaterial({color:0x5fb8c4,transparent:true,opacity:0.85,depthWrite:false}));
UNDER.rotation.x=Math.PI/2;UNDER.visible=false;scene.add(UNDER);  // (facing down: the surface from below)
const SEA_FOG=new THREE.Color(0x167884),LAKE_FOG=new THREE.Color(0x2a5e52),_sf=new THREE.Color();  // (a lake's or a river's water: greener)
// (or under a lake's or a river's surface in the new world, js/nwwater.js: UL is the surface's level, UL_LAKE whether it's one)
const UL={y:SEA_Y,lake:false};
const seaUnder=()=>{const c=camera.position,lw=NEW_WORLD?nwWaterAt(c.x,c.z):null;if(lw!==null){UL.y=lw;UL.lake=true;return c.y<lw-0.02;}UL.y=SEA_Y;UL.lake=false;
  return c.y<SEA_Y-0.02&&seaHere(c.x,c.z)&&isleDist(c.x,c.z,v2Dist)<4&&!dryAt(c.x,c.z)&&!poolAt(c.x,c.z);};
// after the weather has set the fog and light: under the surface, the sea's own
// underground (the camera in the hotel's car park or cinema, the tunnel, the castle's passage): no sea at all. It can't be
// seen from there, and with the camera near sea level its plane, seen edge-on, came through the walls
const camUnderground=()=>{const c=camera.position;return spaceUnder(c.x,c.z,c.y);};
function seaFx(){const u=seaUnder();water.visible=!camUnderground();sky.visible=!u;UNDER.visible=u;if(!u){scene.background=null;return;}
  const c=camera.position,k=clamp((UL.y-c.y)/10,0,1),l=0.12+0.88*dayLit;
  _sf.copy(UL.lake?LAKE_FOG:SEA_FOG).multiplyScalar(l*(1-0.5*k));scene.fog.color.copy(_sf);scene.fog.near=0.5;scene.fog.far=lerp(36,22,k);scene.background=_sf;
  sun.intensity*=0.55*(1-0.45*k);hemi.intensity*=0.85;starMat.opacity=0;UNDER.position.set(c.x,UL.y-0.01,c.z);UNDER.material.color.copy(_sf).multiplyScalar(1.55);}

/* the reef: off the hotel's cove, 3 to 9 m down */
const REEF=(()=>{let x=HOTEL.x,z=HOTEL.z;const dx=-HOTEL.s,dz=-HOTEL.c;  // (out to sea: the hotel's -v)
  for(let i=0;i<600&&v2Dist(x,z)>-70;i++){x+=dx*2;z+=dz*2;}
  let wx=x,wz=z;for(let i=0;i<300&&v2Dist(wx,wz)>-140;i++){wx+=dx*2;wz+=dz*2;}wx+=dz*55;wz-=dx*55;
  return {x,z,R:230,wreck:{x:wx,z:wz,y:v2H(wx,wz),dx,dz}};})();
const CORAL=[0xe86f8a,0xf2a03d,0xb86fd6,0xe8d24f,0x5fc7a0,0xf07a5a,0x7fa8e8];
function seaDraw(k,cx,cz,Y){const ox=k.ox,oz=k.oz;if(Math.hypot(ox-REEF.x,oz-REEF.z)>REEF.R+70)return;
  const P=k.P,r=rng(hash2(cx*7+3,cz*7+5));
  for(let i=0;i<240;i++){const lx=(r()-0.5)*80,lz=(r()-0.5)*80,x=ox+lx,z=oz+lz,kind=r(),s=0.5+r()*0.8,col=pick(CORAL,r);
    const d=v2Dist(x,z),rr=Math.hypot(x-REEF.x,z-REEF.z),dens=clamp(1-rr/REEF.R,0,1)*clamp((-d-22)/20,0,1)*clamp((185+d)/20,0,1),patch=terVN(x/28+5.3,z/28+9.1);
    if(r()>dens*3.2*clamp(patch-0.25,0,1))continue;
    const y=Y(lx,lz);if(y>SEA_Y-1.6)continue;
    if(kind<0.26)P.blob(lx,y-0.15*s,lz,s,s*0.6,s*0.9,col,{seg:7,rings:4,lump:0.3});  // (a brain coral)
    else if(kind<0.44){const n=4+Math.floor(r()*4);for(let j=0;j<n;j++){const a=r()*6.28,L=(0.5+r()*0.7)*s,o=0.15*s;  // (branching)
        P.tube(lx,y-0.05,lz,lx+Math.cos(a)*o+Math.cos(a)*L*0.4,y+L,lz+Math.sin(a)*o+Math.sin(a)*L*0.4,0.07*s,0.035*s,col,5);}}
    else if(kind<0.54){P.cyl(lx,y-0.05,lz,0.12*s,0.5*s,0x9a8f7a,6);P.cyl(lx,y+0.45*s,lz,1.1*s,0.1,col,10,0.95*s);}  // (a table coral)
    else if(kind<0.68){const ax=r()<0.5,fc=pick([0xd07ae8,0xf27a6a,0xf2c04d],r);P.cyl(lx,y-0.05,lz,0.04,0.3*s,0x8a6a5a,4);  // (a sea fan: a thin panel on a stalk, across x or z)
      P.box(lx,y+0.25*s,lz,ax?0.9*s:0.04,0.9*s,ax?0.04:0.9*s,fc);P.box(lx,y+1.1*s,lz,ax?0.55*s:0.04,0.3*s,ax?0.04:0.55*s,fc);}
    else if(kind<0.84){for(let j=0;j<6;j++){const ax=lx+(r()-0.5)*0.8,az=lz+(r()-0.5)*0.8,h=0.5+r()*0.9;  // (sea grass)
        P.leaf([[ax,y-0.05,az],[ax+(r()-0.5)*0.2,y+h*0.5,az+(r()-0.5)*0.2],[ax+(r()-0.5)*0.4,y+h,az+(r()-0.5)*0.4]],[0.08,0.07,0.02],0x7cc860,0.2,{twoSided:true});}}
    else if(kind<0.96)P.blob(lx,y-0.3*s,lz,s*1.3,s*0.8,s*1.1,pick([0x7d7a72,0x8f8a7e,0x6b6a66],r),{seg:6,rings:3,lump:0.35});  // (a rock)
    else for(let j=0;j<5;j++){const a=j/5*6.28+r();P.tube(lx,y+0.03,lz,lx+Math.cos(a)*0.22,y+0.03,lz+Math.sin(a)*0.22,0.05,0.02,0xe8743d,4);}}  // (a starfish)
  // the wreck, in its own tile: a small fishing boat on the sand, its mast down beside it, the chest by its side
  const W=REEF.wreck;if(Math.floor(W.x/CH)!==wrapCX(cx)||Math.floor(W.z/CH)!==wrapCZ(cz))return;
  const lx=W.x-ox,lz=W.z-oz,y=W.y,wd=0x8a6a48,wg=0x6f8a58;
  P.box(lx,y-0.3,lz,1.0,0.5,8,wd);for(const s of [-1,1]){P.box(lx+s*1.3,y-0.2,lz,0.15,1.6,7.2,s<0?wd:wg);P.box(lx+s*1.0,y-0.2,lz+3.7,0.15,1.2,1.2,wd);}
  P.box(lx,y-0.2,lz-3.6,2.6,1.4,0.15,wd);P.box(lx-0.2,y+0.3,lz+1,1.8,1.3,2.2,wg);P.tube(lx+2,y+0.1,lz-2,lx+4.5,y+0.2,lz+3.5,0.12,0.09,wd,6);
  for(let i=0;i<4;i++)P.box(lx+(i%2?0.6:-0.6),y-0.2+0.4*i,lz-2.5+i*1.5,0.9,0.08,0.3,wd);
  const c=SEA_FINDS.find(f=>f.id==='chest');P.box(c.x-ox,c.y,c.z-oz,0.9,0.5,0.6,0x6b4a2a);P.box(c.x-ox,c.y+0.5,c.z-oz,0.95,0.2,0.65,0x7a5530);
  for(const s of [-1,1])P.box(c.x-ox+s*0.3,c.y,c.z-oz,0.08,0.72,0.66,0xc9a640);}
// things to find: pearls in oysters on the reef, the chest by the wreck
const SEA_FIND_KEY='pocketCity.seaFinds';
const SEA_FOUND=(()=>{try{const s=JSON.parse(localStorage.getItem(SEA_FIND_KEY));return new Set(Array.isArray(s)?s:[]);}catch(e){return new Set();}})();
const SEA_FINDS=(()=>{const r=rng(4242),out=[];
  for(let n=0;out.length<7&&n<2000;n++){const a=r()*6.28,d=40+r()*170,x=REEF.x+Math.cos(a)*d,z=REEF.z+Math.sin(a)*d,dist=v2Dist(x,z),y=v2H(x,z);
    if(dist>-40||dist<-170||y>SEA_Y-2.5||out.some(o=>Math.hypot(o.x-x,o.z-z)<35))continue;out.push({id:'pearl'+out.length,kind:'pearl',x,z,y});}
  const W=REEF.wreck;out.push({id:'chest',kind:'chest',x:W.x+W.dz*2.6,z:W.z-W.dx*2.6,y:v2H(W.x+W.dz*2.6,W.z-W.dx*2.6)-0.15});
  return out;})();
// the oysters' shells are part of each tile's props; their pearls are one instanced mesh, so a taken pearl goes
const PEARL_M=new THREE.InstancedMesh(new THREE.SphereGeometry(0.07,10,8),new THREE.MeshBasicMaterial({color:0xfbf6ff}),8);PEARL_M.visible=false;scene.add(PEARL_M);
function seaShells(k,cx,cz){for(const f of SEA_FINDS){if(f.kind!=='pearl'||Math.floor(f.x/CH)!==wrapCX(cx)||Math.floor(f.z/CH)!==wrapCZ(cz))continue;
  const lx=f.x-k.ox,lz=f.z-k.oz;k.P.cyl(lx,f.y-0.02,lz,0.3,0.08,0x8a8478,10,0.24);k.P.cyl(lx-0.05,f.y+0.12,lz-0.12,0.3,0.05,0x9c968a,10,0.22);k.P.cyl(lx,f.y+0.05,lz,0.2,0.03,0xe8d8d0,10);}}
{const M=new THREE.Matrix4();SEA_FINDS.filter(f=>f.kind==='pearl').forEach((f,i)=>{M.makeTranslation(f.x,f.y+0.13,f.z);PEARL_M.setMatrixAt(i,M);});PEARL_M.count=SEA_FINDS.filter(f=>f.kind==='pearl').length;}
function pearlsShow(){const M=new THREE.Matrix4();SEA_FINDS.filter(f=>f.kind==='pearl').forEach((f,i)=>{if(SEA_FOUND.has(f.id))M.makeScale(0,0,0);else M.makeTranslation(f.x,f.y+0.13,f.z);PEARL_M.setMatrixAt(i,M);});PEARL_M.instanceMatrix.needsUpdate=true;}
pearlsShow();
// within reach while diving: the find (not yet found) nearest your hands
function seaNear(){const p=player;if(!p.swim)return null;const hx=p.x-Math.sin(p.h)*0.6,hz=p.z-Math.cos(p.h)*0.6,hy=p.y+1.5;let best=null,bd=1.9;
  for(const f of SEA_FINDS){if(SEA_FOUND.has(f.id))continue;const d=Math.hypot(f.x-hx,f.y-hy,f.z-hz);if(d<bd){bd=d;best=f;}}return best;}
const seaHint=tap=>{const f=seaNear();return f?tap+(f.kind==='pearl'?' to take the pearl':' to open the chest'):null;};
function seaUse(){const f=seaNear();if(!f)return false;SEA_FOUND.add(f.id);try{localStorage.setItem(SEA_FIND_KEY,JSON.stringify([...SEA_FOUND]));}catch(e){}
  if(f.kind==='pearl'){WALLET.bag.push('Pearl');toast('A pearl! It\'s in your bag ('+SEA_FINDS.filter(o=>o.kind==='pearl'&&SEA_FOUND.has(o.id)).length+' of '+SEA_FINDS.filter(o=>o.kind==='pearl').length+' found)');pearlsShow();}
  else{WALLET.cash+=120;toast('Old coins from the wreck: +$120');}
  walletSave();return true;}

/* fish: schools circling over the reef, a few big ones on their own; one instanced mesh, only seen from under water */
const FISH=(()=>{const g=new GB();g.blob(0,-0.08,0,0.09,0.16,0.34,0xffffff,{seg:6,rings:4,dark:0.45});
  g.quad([[0,0,0.14],[0,0.1,0.3],[0,-0.1,0.3],[0,0,0.14]],[1,0,0],0xffffff);g.quad([[0,0,0.14],[0,-0.1,0.3],[0,0.1,0.3],[0,0,0.14]],[-1,0,0],0xffffff);
  const r=rng(777),sc=[];
  for(let i=0;i<9;i++){let x,z,n=0;do{const a=r()*6.28,d=r()*REEF.R*0.8;x=REEF.x+Math.cos(a)*d;z=REEF.z+Math.sin(a)*d;n++;}while(n<50&&(v2Dist(x,z)>-35||v2H(x,z)>SEA_Y-3));
    const gy=v2H(x,z),col=new THREE.Color(pick([0xf2c53d,0x4fb6e8,0xf07a3a,0xc8d0d8,0x7fe0b0,0xe86fa0],r)),big=i>=7;
    sc.push({x,z,y:lerp(gy+0.9,SEA_Y-0.8,0.4),R:big?9:3+r()*4,w:(r()<0.5?-1:1)*(big?0.12:0.3+r()*0.25),n:big?1:16,col,s:big?3.2:1,ph:r()*6.28});}
  const N=sc.reduce((a,s)=>a+s.n,0),mesh=new THREE.InstancedMesh(g.build(),new THREE.MeshBasicMaterial({vertexColors:true}),N);
  const fish=[];for(const s of sc)for(let j=0;j<s.n;j++){const f={s,ph:r()*6.28,dr:(r()-0.5)*1.6,dy:(r()-0.5)*1.2,k:fish.length};fish.push(f);mesh.setColorAt(f.k,s.col);}
  mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh);return {mesh,fish,t:0};})();
const _fishM=new THREE.Matrix4(),_fishQ=new THREE.Quaternion(),_fishE=new THREE.Euler(0,0,0,'YXZ'),_fishP=new THREE.Vector3(),_fishS=new THREE.Vector3();
function updateSea(dt){const c=camera.position,on=seaUnder()&&Math.hypot(c.x-REEF.x,c.z-REEF.z)<REEF.R+90;FISH.mesh.visible=on;PEARL_M.visible=on;if(!on)return;
  FISH.t+=dt;const t=FISH.t,p=player;
  for(const f of FISH.fish){const S=f.s,th=S.w*t+f.ph+S.ph,R=S.R+f.dr+Math.sin(t*0.7+f.ph)*0.4;let x=S.x+Math.cos(th)*R,z=S.z+Math.sin(th)*R,y=S.y+f.dy+Math.sin(t+f.ph*3)*0.2;
    const dx=x-p.x,dz=z-p.z,dy=y-(p.y+1.4),d=Math.hypot(dx,dy,dz);if(d<2.5&&d>1e-3){const e=(2.5-d)/d;x+=dx*e;z+=dz*e;y+=dy*e*0.5;}  // (they keep out of your way)
    const hx=-Math.sin(th)*Math.sign(S.w),hz=Math.cos(th)*Math.sign(S.w);
    _fishE.set(0,Math.atan2(-hx,-hz)+Math.sin(t*9+f.ph)*0.18,0);_fishQ.setFromEuler(_fishE);_fishS.setScalar(S.s);_fishM.compose(_fishP.set(x,y,z),_fishQ,_fishS);FISH.mesh.setMatrixAt(f.k,_fishM);}
  FISH.mesh.instanceMatrix.needsUpdate=true;}
export {UL,LAKE_FOG,camUnderground,SW_DEEP,SW_TOP,SW_AIR,seaHere,swimStep,swimMode,UNDER,SEA_FOG,_sf,seaUnder,seaFx,REEF,CORAL,seaDraw,
  SEA_FIND_KEY,SEA_FOUND,SEA_FINDS,PEARL_M,seaShells,pearlsShow,seaNear,seaHint,seaUse,FISH,_fishM,_fishQ,_fishE,
  _fishP,_fishS,updateSea,DRY_N,DRY_A,DRY_B,DRY,addDry,dryAt};

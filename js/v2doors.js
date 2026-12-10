/* ---------- world v2: shop doors that open ---------- */
import * as THREE from 'three';
import {camera,scene} from './renderer.js';
import {GB} from './geometry.js';
import {airGlassMat} from './airport.js';
import {player} from './player.js';
import {TW_BLD} from './v2town.js';
import {SH_DOOR,SH_WALL,shopPlan,shopW} from './v2shops.js';
import {TF} from './v2folk.js';
import {SV} from './v2service.js';
// Every shop in Sunset Cay's town has a glazed door in its doorway (SH_DOOR wide), hinged at one side, that swings
// open into the shop when someone comes up to it, on either side (you on foot, the town's walkers, the waiter), and
// swings shut again behind them. Not solid: like a shop's door on a sensor, it's open before you get there. All the
// doors near the camera (within DR_SEE, up to DR_MAX) are two instanced meshes, the frames and the glass, placed
// every frame (updateShopDoors): 2 draw calls.
const DR_MAX=32,DR_SEE=70,DR_NEAR=2.3,DR_OPEN=1.45,DR_W=SH_DOOR-0.03,DR_H=2.44;  // (DR_NEAR: someone this near its middle opens it; DR_OPEN: how far it swings, radians)
const DR={list:null,F:null,G:null,m:new THREE.Matrix4(),q:new THREE.Quaternion(),p:new THREE.Vector3(),s:new THREE.Vector3(1,1,1),up:new THREE.Vector3(0,1,0)};
// the leaf, hinged at its local origin, lying along +x when shut: a dark frame with a push bar, and its glass
function drMeshes(){const F=new GB(),G=new GB(),c=0x2b2f36,t=0.05;
  F.box(0.04,0,0,0.08,DR_H,t,c);F.box(DR_W-0.04,0,0,0.08,DR_H,t,c);F.box(DR_W/2,0,0,DR_W,0.16,t,c);F.box(DR_W/2,DR_H-0.1,0,DR_W,0.1,t,c);
  F.box(DR_W/2,1.0,0,DR_W-0.3,0.05,t+0.08,0xb8bcc4);  // (the push bar, both sides)
  G.box(DR_W/2,0.16,0,DR_W-0.16,DR_H-0.26,0.02,0xcfe6f0);
  const fm=new THREE.InstancedMesh(F.build(),new THREE.MeshLambertMaterial({vertexColors:true}),DR_MAX),gm=new THREE.InstancedMesh(G.build(),airGlassMat,DR_MAX);
  for(const m of [fm,gm]){m.count=0;m.frustumCulled=false;scene.add(m);}fm.castShadow=true;DR.F=fm;DR.G=gm;}
// each shop's door: its hinge and middle in the world, which way the shop's frame points, how open it is
function drList(){return TW_BLD.filter(B=>B.shop).map(B=>{const {dx}=shopPlan(B),v=B.d/2-SH_WALL/2,[hx,hz]=shopW(B,dx-SH_DOOR/2+0.015,v),[mx,mz]=shopW(B,dx,v);return {B,hx,hz,mx,mz,a:0};});}
function updateShopDoors(dt){if(!DR.list){if(!TW_BLD.length)return;DR.list=drList();drMeshes();}
  const c=camera.position,near=DR.list.filter(D=>Math.abs(D.mx-c.x)<DR_SEE&&Math.abs(D.mz-c.z)<DR_SEE).sort((a,b)=>Math.hypot(a.mx-c.x,a.mz-c.z)-Math.hypot(b.mx-c.x,b.mz-c.z)).slice(0,DR_MAX);
  const who=[];if(!player.car&&!player.boat)who.push(player.x,player.z);for(const p of TF.people)if(p.man&&p.man.g.visible)who.push(p.man.g.position.x,p.man.g.position.z);
  if(SV.m&&SV.m.g.visible)who.push(SV.m.g.position.x,SV.m.g.position.z);
  let n=0;for(const D of near){let open=false;for(let i=0;i<who.length;i+=2)if(Math.abs(who[i]-D.mx)<DR_NEAR&&Math.abs(who[i+1]-D.mz)<DR_NEAR&&Math.hypot(who[i]-D.mx,who[i+1]-D.mz)<DR_NEAR){open=true;break;}
    const tg=open?DR_OPEN:0;D.a+=(tg-D.a)*Math.min(1,dt*(open?7:3));if(Math.abs(D.a-tg)<0.002)D.a=tg;  // (quick to open, slower to swing shut)
    DR.q.setFromAxisAngle(DR.up,D.B.h+D.a);DR.p.set(D.hx,D.B.y0+0.03,D.hz);DR.m.compose(DR.p,DR.q,DR.s);DR.F.setMatrixAt(n,DR.m);DR.G.setMatrixAt(n,DR.m);n++;}
  for(const m of [DR.F,DR.G]){m.count=n;m.instanceMatrix.needsUpdate=true;}}
export {DR_MAX,DR_SEE,DR_NEAR,DR_OPEN,DR_W,DR_H,DR,drMeshes,drList,updateShopDoors};

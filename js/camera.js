/* ---------- camera ---------- */
import * as THREE from 'three';
import {R0,clamp,lerp,wrapA} from './util.js';
import {camera} from './renderer.js';
import {groundY} from './world.js';
import {SEA_Y} from './coast.js';
import {wheelCamera} from './pier.js';
import {shipCamera} from './cruise.js';
import {rideCamera} from './trains.js';
import {boxNear,gatherBoxes} from './collision.js';
import {busCamera} from './bus.js';
import {terH} from './terrain.js';
import {MR_TH,mtnInTunnel} from './mountains.js';
import {cam,player} from './player.js';
import {boatCamera,castleUnder,heliCamera,hotelUnder,intCeil,lightCamBlock,lightCeil,planeCamera,tunIn,twUnder,v2Ceil,
  v2Indoor} from './index.js';  // (files loaded later: index.js runs every module in order)
const camDir=new THREE.Vector3(),_camTgt=new THREE.Vector3();
function look(mx,my){cam.yaw-=mx*0.0028;cam.pitch=clamp(cam.pitch+my*0.0022,-1.4,1.25);cam.lastLook=performance.now();}
// The camera's near plane: 0.3 m, or 8 cm looking out from your own eyes (first person, a seat on a train, the metro,
// a bus, a plane or the big wheel), so the seat and table beside you aren't cut away
function camNear(n){if(camera.near!==n){camera.near=n;camera.updateProjectionMatrix();}}
// First person in a tight spot (on foot, where the camera would come within FP_IN of you: indoors, a shop, under the
// ground, the lighthouse, a ship's cabins): the camera at your eyes looking where you look, your body turned that way
// (so looking down you see yourself) and your head drawn only into the shadows (fpHead); back to the usual camera
// once there's FP_OUT behind you
const FP_IN=1.0,FP_OUT=1.5,_fpNo=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false});
function fpHead(show){const h=player.man.head;if(!h)return;const m=show?h.userData.mat:_fpNo;if(h.material!==m){if(!h.userData.mat)h.userData.mat=h.material;h.material=show?h.userData.mat:_fpNo;}}
function fpLook(x,y,z,turn){const p=clamp(cam.pitch,-1.3,1.35),sy=Math.sin(cam.yaw),cy=Math.cos(cam.yaw);
  if(turn){player.h=cam.yaw;player.man.g.rotation.y=cam.yaw;}player.man.g.visible=true;fpHead(false);cam.fpOn=true;
  camera.position.set(x-sy*0.16,y+1.72,z-cy*0.16);camera.lookAt(camera.position.x-sy*Math.cos(p),camera.position.y-Math.sin(p),camera.position.z-cy*Math.cos(p));
  if(Math.abs(camera.fov-70)>0.05){camera.fov=lerp(camera.fov,70,0.2);camera.updateProjectionMatrix();}}
function updateCamera(dt,F,now){cam.fpOn=false;camMain(dt,F,now);
  if(!cam.fpOn){cam.fp=false;fpHead(true);}
  const P=player,seat=P.train&&P.train.view==='in'||P.plane&&P.plane.view==='in'||P.bus&&P.bus.view==='in'||P.wheel&&P.wheel.view==='in';
  camNear(cam.fpOn||seat?0.08:0.3);}
function camMain(dt,F,now){
  if(player.boat){boatCamera(dt,now);return;}  // at the helm of a boat (js/v2boats.js)
  if(player.heli){heliCamera(dt,now);return;}  // flying a helicopter (js/helicopter.js)
  if(player.ship){shipCamera(dt);return;}
  if(player.plane){planeCamera(dt);return;}  // on a flight (js/flights.js)  // aboard a cruise ship (js/cruise.js)
  if(player.wheel){wheelCamera(dt);return;}
  if(player.train){rideCamera(dt);return;}  // riding a train (js/trains.js)
  if(player.bus){busCamera(dt);return;}  // riding a bus (js/bus.js)  // on the big wheel (js/pier.js)
  const c=player.car||(player.taxi&&player.taxi.c);  // (in a taxi, js/taxi.js: the same camera, behind the cab)
  const sp=c?Math.hypot(c.v,c.vl):0,fast=clamp(sp/34,0,1);
  if(c&&now-cam.lastLook>1200){
    // swing behind the car; during a slide, partly toward the direction of travel so you see the car's side.
    // The faster you go, the quicker it catches up and the lower it sits.
    let want=c.h;
    if(c.v>2){const vx=-Math.sin(c.h)*c.v+Math.cos(c.h)*c.vl,vz=-Math.cos(c.h)*c.v-Math.sin(c.h)*c.vl;want+=wrapA(Math.atan2(-vx,-vz)-c.h)*0.6;}
    cam.yaw+=wrapA(want-cam.yaw)*(1-Math.exp(-dt*(2.5+sp*0.1)));cam.pitch=lerp(cam.pitch,0.26-0.06*fast,1-Math.exp(-dt*2));}
  // pitch > 0 orbits the camera above the player, looking down at them. pitch < 0 looks up: the camera stays
  // behind the player, drops and moves in a little, and tilts its view up by `up`, so the player slides down the screen.
  const up=Math.max(0,-cam.pitch),p=Math.max(0,cam.pitch),ku=Math.min(1,up/1.2);
  const ins=player.inside||player.deck,shop=!c&&!player.inside&&v2Indoor(F.x,F.z),dist=(c?9.5+c.T.cam+Math.abs(c.v)*0.08:player.inside||shop||player.swim?4:5.5)*(1-0.35*ku),ty=F.y+(c?1.6:1.7);  // (in a shop on Sunset Cay: closer, js/v2shops.js)
  camDir.set(Math.sin(cam.yaw)*Math.cos(p),Math.sin(p),Math.cos(cam.yaw)*Math.cos(p));
  const boxes=player.inside?player.inside.boxes:ins?ins.boxes:gatherBoxes(F.x,F.z);let d=dist;
  const und=!player.inside&&(hotelUnder(F.x,F.z,F.y)||twUnder(F.x,F.z,F.y)||castleUnder(F.x,F.z,F.y));  // (under the ground on Sunset Cay: a car park, a cellar, passages)
  const lh=!player.inside&&!c&&lightCeil(F.x,F.z,F.y)!==null;  // (in or on the lighthouse, js/v2light.js: close up, like a shop)
  const step=player.inside||shop||und||lh?0.25:0.6;
  for(let s=player.inside||shop||und||lh?0.3:1;s<=dist;s+=step){const x=F.x+camDir.x*s,y=ty+camDir.y*s,z=F.z+camDir.z*s;
    if(boxes.some(b=>!b.noCam&&y<b[4]&&!(y<b[5])&&boxNear(b,x,z,0.3))||lightCamBlock(x,y,z)){d=player.inside||shop||und||lh?Math.max(0.3,s-0.3):Math.max(1.2,s-0.6);break;}}  // (underground, in a car too: right up to the wall, never through it)
  if(!c&&!player.swim&&!player.sit&&(player.inside||shop||und||lh)){cam.fp=cam.fp?d<FP_OUT:d<FP_IN;if(cam.fp){fpLook(F.x,F.y,F.z,true);return;}}  // (a tight spot: first person)
  if(cam.shopHid){player.man.g.visible=true;cam.shopHid=false;}
  const tx=F.x+camDir.x*d,tyy=ty+camDir.y*d-0.8*ku,tz=F.z+camDir.z*d;
  // indoors, when a wall gets in the way the camera jumps in at once, so it never glides through a wall corner
  const camTun=!player.inside&&mtnInTunnel(F.x,F.z)&&F.y<terH(F.x,F.z)-4;  // down in a railway tunnel (js/mountains.js): under its roof
  const k=(player.inside||shop||und||lh||tunIn(F.x,F.z,F.y))&&d<camera.position.distanceTo(_camTgt.set(F.x,ty,F.z))-0.05?1:1-Math.exp(-dt*12);
  camera.position.set(lerp(camera.position.x,tx,k),Math.max(player.swim?-60:0.6,lerp(camera.position.y,tyy,k),camTun||player.swim?-60:terH(camera.position.x,camera.position.z)+1.3),lerp(camera.position.z,tz,k));
  if(lh&&lightCamBlock(camera.position.x,camera.position.y,camera.position.z))camera.position.set(tx,tyy,tz);  // (gliding out round the lighthouse's spiral stairs: never through a step)
  if(player.swim&&!c){const g=groundY(camera.position.x,camera.position.z)+0.4,u=player.y+1.8<SEA_Y;camera.position.y=Math.max(g,u?Math.min(camera.position.y,SEA_Y-0.2):Math.max(camera.position.y,SEA_Y+0.35));}  // (swimming: above the sea floor, and on your head's side of the surface: js/v2sea.js)
  if(player.inside)camera.position.y=Math.min(camera.position.y,intCeil(ins,camera.position.x,camera.position.z,F.y)-0.35);
  else{const cy=v2Ceil(camera.position.x,camera.position.z,F.y);if(cy!==null)camera.position.y=Math.min(camera.position.y,cy-0.3);}  // (a shop, the hotel or the tunnel on Sunset Cay)
  if(camTun)camera.position.y=Math.min(camera.position.y,MR_TH-0.8);  // stay under the ceiling of your floor
  if(cam.shake>0){camera.position.x+=(R0()-0.5)*cam.shake*0.5;camera.position.y+=(R0()-0.5)*cam.shake*0.5;cam.shake=Math.max(0,cam.shake-dt*2.5);}
  if(up>0){const hx=F.x-camera.position.x,hz=F.z-camera.position.z,hl=Math.hypot(hx,hz)||1,cu=Math.cos(up)*10/hl;
    camera.lookAt(camera.position.x+hx*cu,camera.position.y+Math.sin(up)*10,camera.position.z+hz*cu);}
  else if(c){const la=clamp(c.v,0,34)*0.12;camera.lookAt(F.x-Math.sin(c.h)*la,ty,F.z-Math.cos(c.h)*la);}  // look a little ahead at speed
  else camera.lookAt(F.x,ty,F.z);
  const fov=62+(c?clamp(Math.abs(c.v)/34,0,1)*10:0);if(Math.abs(camera.fov-fov)>0.05){camera.fov=lerp(camera.fov,fov,0.1);camera.updateProjectionMatrix();}
}
export {camDir,_camTgt,look,updateCamera,camNear,FP_IN,FP_OUT,_fpNo,fpHead,fpLook,camMain};

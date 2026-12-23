/* ---------- camera ---------- */
import * as THREE from 'three';
import {OPT,R0,clamp,lerp,wrapA} from './util.js';
import {camera} from './renderer.js';
import {camFloor,groundY} from './world.js';
import {wheelCamera} from './pier.js';
import {shipCamera} from './cruise.js';
import {rideCamera} from './trains.js';
import {boxNear,gatherBoxes} from './collision.js';
import {busCamera} from './bus.js';
import {terH} from './terrain.js';
import {MR_TH,mtnInTunnel} from './mountains.js';
import {cam,player} from './player.js';
import {boatCamera,heliCamera,intCeil,nwFlyCamera,planeCamera,spaceCam,spaceTight,spaceUnder,tunIn,v2Ceil,v2Indoor} from './index.js';  // (files loaded later: index.js runs every module in order)
const camDir=new THREE.Vector3(),_camTgt=new THREE.Vector3();
// How closely the camera follows you (V steps through the Camera settings). Close: on foot `foot` m
// behind you and `sh` m to your right, so you stand left of the middle and look past your shoulder (cam.sx: eased to
// 0 where a wall is in the way on that side), turning about a point `eye` above your feet, `pitch` its tilt to start
// with, through a narrower lens `fov`; behind a car `car` m (plus its type's own T.cam: all of it for a big vehicle,
// `ck` of what a small one takes off; `cv` more per m/s), looking at a point `cy` up, tilted `cp` (`ct` more per
// metre of T.cam, so you see over a van or a bus; `cpf` less at top speed), lens `cfov`. So the world is seen from
// about head height, with the buildings standing over you. Far is the first camera: further back, looking down more.
const CAM_MODES=[
  {name:'Close', foot:3.6,sh:0.5, eye:1.62,pitch:0.14,fov:54,car:6.2,ck:0.7, cv:0.05, cy:1.75,cp:0.12,ct:0.045,cpf:0.03, cfov:56},
  {name:'Medium',foot:4.5,sh:0.3, eye:1.66,pitch:0.22,fov:58,car:7.8,ck:0.85,cv:0.065,cy:1.68,cp:0.19,ct:0.02, cpf:0.045,cfov:59},
  {name:'Far',   foot:5.5,sh:0,   eye:1.7, pitch:0.32,fov:62,car:9.5,ck:1,   cv:0.08, cy:1.6, cp:0.26,ct:0,    cpf:0.06, cfov:62}];
// Seed both distances from the shared preference on older saves. Driver
// is a separate preference so a bike or passenger ride can use chase view.
if(!CAM_MODES[OPT.carCam])OPT.carCam=OPT.cam;
const chaseVehicle=()=>player.car||player.taxi?.c;
const chaseChoice=()=>chaseVehicle()?OPT.carCam:OPT.cam;
const camMode=()=>CAM_MODES[chaseChoice()]||CAM_MODES[0];
function canDriveView(){
  const c=player.car;
  return !!(c?.drv&&c.T._drv?.seat&&player.man.visual&&!player.board&&!player.fly);
}
function cameraChoice(){return OPT.driverView&&canDriveView()?CAM_MODES.length:chaseChoice();}
function setCam(i){
  if(i===CAM_MODES.length){
    if(canDriveView())OPT.driverView=true;
    return;
  }
  if(!CAM_MODES[i])return;
  if(chaseVehicle()){
    OPT.carCam=i;
    if(canDriveView())OPT.driverView=false;
  }else{
    const was=camMode();OPT.cam=i;
    cam.pitch=clamp(cam.pitch+camMode().pitch-was.pitch,-1.4,1.25);
  }
}
cam.pitch=camMode().pitch;cam.sx=0;
function look(mx,my){
  if(cam.driver){
    cam.glance=clamp(cam.glance-mx*.0028,-1.46,1.46);
    cam.tilt=clamp(cam.tilt+my*.0022,-.68,.64);
    cam.lastLook=performance.now();return;
  }
  cam.yaw-=mx*0.0028;cam.pitch=clamp(cam.pitch+my*0.0022,-1.4,1.25);cam.lastLook=performance.now();}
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
function cameraShake(dt,scale){
  if(cam.shake>0){camera.position.x+=(R0()-0.5)*cam.shake*scale;camera.position.y+=(R0()-0.5)*cam.shake*scale;cam.shake=Math.max(0,cam.shake-dt*2.5);}
}
const driverRotation=new THREE.Quaternion(),driverAngles=new THREE.Euler();
function driverCamera(c,dt,now){
  const {x,seat}=c.T._drv;
  if(now-cam.lastLook>1200){
    const k=Math.exp(-dt*6);
    cam.glance*=k;cam.tilt*=k;
  }
  cam.yaw=c.h+cam.glance;
  // Follow the sprung body on slopes. Keep the lens fixed at speed so the wheel stays put.
  const eye=seat.top+.82*(c.T.bucket?.fit??1)+(c.type==='sports' ? .04 : 0);
  c.rig.getWorldQuaternion(camera.quaternion);
  c.rig.localToWorld(camera.position.set(x,eye,seat.hz+.015));
  camera.quaternion.multiply(driverRotation.setFromEuler(driverAngles.set(-.235-cam.tilt,cam.glance,0,'YXZ')));
  cameraShake(dt,.035);
  const fov=78+clamp((1.4-camera.aspect)*16,0,14);
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
  camNear(.05);
}
function updateCamera(dt,F,now){
  const leaving=cam.driverOn;
  const riding=!!chaseVehicle();
  if(cam.riding&&!riding)cam.pitch=camMode().pitch;
  cam.riding=riding;
  const driver=cameraChoice()===CAM_MODES.length?player.car:null;
  if(driver!==cam.driver)cam.glance=cam.tilt=0;
  cam.driver=driver;
  cam.driverOn=!!driver;
  cam.fpOn=cam.driverOn;
  if(cam.driverOn){cam.fp=false;driverCamera(cam.driver,dt,now);return;}
  if(leaving){
    cam.yaw=player.car?.h??player.h;
    cam.pitch=player.car?camMode().cp:camMode().pitch;
    cam.lastLook=0;
  }
  camMain(dt,F,now,leaving);
  if(!cam.fpOn){cam.fp=false;fpHead(true);}
  const P=player,seat=P.train&&P.train.view==='in'||P.plane&&P.plane.view==='in'||P.bus&&P.bus.view==='in'||P.wheel&&P.wheel.view==='in';
  camNear(cam.fpOn||seat?0.08:0.3);}
function camMain(dt,F,now,snap=false){
  if(player.boat){boatCamera(dt,now);return;}  // at the helm of a boat (js/v2boats.js)
  if(player.fly){nwFlyCamera();return;}  // the debug fly-over (js/nwmap.js)
  if(player.heli){heliCamera(dt,now);return;}  // flying a helicopter (js/helicopter.js)
  if(player.ship){shipCamera(dt);return;}
  if(player.plane){planeCamera(dt);return;}  // on a flight (js/flights.js)  // aboard a cruise ship (js/cruise.js)
  if(player.wheel){wheelCamera(dt);return;}
  if(player.train){rideCamera(dt);return;}  // riding a train (js/trains.js)
  if(player.bus){busCamera(dt);return;}  // riding a bus (js/bus.js)  // on the big wheel (js/pier.js)
  const c=chaseVehicle();  // (in a taxi, js/taxi.js: the same camera, behind the cab)
  const sp=c?Math.hypot(c.v,c.vl):0,fast=clamp(sp/34,0,1),M=camMode();
  if(c&&now-cam.lastLook>1200){
    // swing behind the car; during a slide, partly toward the direction of travel so you see the car's side.
    // The faster you go, the quicker it catches up and the lower it sits.
    let want=c.h;
    if(c.v>2){const vx=-Math.sin(c.h)*c.v+Math.cos(c.h)*c.vl,vz=-Math.cos(c.h)*c.v-Math.sin(c.h)*c.vl;want+=wrapA(Math.atan2(-vx,-vz)-c.h)*0.6;}
    cam.yaw+=wrapA(want-cam.yaw)*(1-Math.exp(-dt*(2.5+sp*0.1)));cam.pitch=lerp(cam.pitch,M.cp+Math.max(0,c.T.cam)*M.ct-M.cpf*fast,1-Math.exp(-dt*2));}
  // pitch > 0 orbits the camera above the player, looking down at them. pitch < 0 looks up: the camera stays
  // behind the player, drops and moves in a little, and tilts its view up by `up`, so the player slides down the screen.
  const up=Math.max(0,-cam.pitch),p=Math.max(0,cam.pitch),ku=Math.min(1,up/1.2);
  const ins=player.inside||player.deck,shop=!c&&!player.inside&&v2Indoor(F.x,F.z);  // (in a shop on Sunset Cay: closer, js/v2shops.js)
  const und=!player.inside&&spaceUnder(F.x,F.z,F.y);  // (under the ground on Sunset Cay: a car park, a cellar, passages, the tunnel: js/v2space.js)
  const lh=!player.inside&&!c&&spaceTight(F.x,F.z,F.y);  // (a tight spot in one of Sunset Cay's spaces, js/v2space.js: close up, like a shop)
  const tight=player.inside||shop||und||lh,open=!c&&!tight&&!player.swim;  // (open: on foot out of doors, where the camera sits over your shoulder)
  const dist=(c?M.car+(c.T.cam>0?c.T.cam:c.T.cam*M.ck)+Math.abs(c.v)*M.cv:player.inside||shop||player.swim?Math.min(4,M.foot):M.foot)*(1-0.35*ku),ty=F.y+(c?M.cy:open?M.eye:1.7);
  const shW=open?M.sh:0,rx=Math.cos(cam.yaw),rz=-Math.sin(cam.yaw);let sideHit=false;  // (the shoulder's side: the camera's right)
  camDir.set(Math.sin(cam.yaw)*Math.cos(p),Math.sin(p),Math.cos(cam.yaw)*Math.cos(p));
  const boxes=player.inside?player.inside.boxes:ins?ins.boxes:gatherBoxes(F.x,F.z);let d=dist;
  const step=tight?0.25:0.6,land=!tight&&!player.swim;  // (land: out of doors the ground can be in the way too, a cliff behind you: the camera comes in rather than being lifted far up its face)
  for(let s=tight?0.3:1;s<=dist;s+=step){const x=F.x+camDir.x*s,y=ty+camDir.y*s,z=F.z+camDir.z*s;
    if(boxes.some(b=>!b.noCam&&y<b[4]&&!(y<b[5])&&boxNear(b,x,z,0.3))||spaceCam(x,y,z)||land&&camFloor(x,z)>y+2.2){d=tight?Math.max(0.3,s-0.3):Math.max(1.2,s-0.6);break;}  // (underground, in a car too: right up to the wall, never through it)
    if(shW&&!sideHit){const x2=x+rx*shW,z2=z+rz*shW;sideHit=boxes.some(b=>!b.noCam&&y<b[4]&&!(y<b[5])&&boxNear(b,x2,z2,0.3));}}  // (something beside that line, where the camera would be: back behind you)
  if(!c&&!player.swim&&!player.sit&&tight){cam.fp=cam.fp?d<FP_OUT:d<FP_IN;if(cam.fp){fpLook(F.x,F.y,F.z,true);return;}}  // (a tight spot: first person)
  cam.sx+=((sideHit?0:shW)-cam.sx)*(1-Math.exp(-dt*6));const px=F.x+rx*cam.sx,pz=F.z+rz*cam.sx;  // (the point the camera turns about and looks at)
  if(cam.shopHid){player.man.g.visible=true;cam.shopHid=false;}
  const tx=px+camDir.x*d,tyy=ty+camDir.y*d-0.8*ku,tz=pz+camDir.z*d;
  // indoors, when a wall gets in the way the camera jumps in at once, so it never glides through a wall corner
  const camTun=!player.inside&&mtnInTunnel(F.x,F.z)&&F.y<terH(F.x,F.z)-4;  // down in a railway tunnel (js/mountains.js): under its roof
  const k=snap||(tight||tunIn(F.x,F.z,F.y))&&d<camera.position.distanceTo(_camTgt.set(F.x,ty,F.z))-0.05?1:1-Math.exp(-dt*12);
  camera.position.set(lerp(camera.position.x,tx,k),Math.max(player.swim?-60:0.6,lerp(camera.position.y,tyy,k),camTun||player.swim||und?-60:camFloor(camera.position.x,camera.position.z)),lerp(camera.position.z,tz,k));
  if(lh&&spaceCam(camera.position.x,camera.position.y,camera.position.z))camera.position.set(tx,tyy,tz);  // (gliding out round a space's odd shapes, the lighthouse's spiral stairs: never through a step)
  if(player.swim&&!c){const W=player.swim.wl,g=groundY(camera.position.x,camera.position.z)+0.4,u=player.y+1.8<W;camera.position.y=Math.max(g,u?Math.min(camera.position.y,W-0.2):Math.max(camera.position.y,W+0.35));}  // (swimming: above the sea floor, and on your head's side of the surface: js/v2sea.js)
  if(player.inside)camera.position.y=Math.min(camera.position.y,intCeil(ins,camera.position.x,camera.position.z,F.y)-0.35);
  else{const cy=v2Ceil(camera.position.x,camera.position.z,F.y);if(cy!==null)camera.position.y=Math.min(camera.position.y,cy-0.3);}  // (a shop, the hotel or the tunnel on Sunset Cay)
  if(camTun)camera.position.y=Math.min(camera.position.y,MR_TH-0.8);  // stay under the ceiling of your floor
  cameraShake(dt,.5);
  if(up>0){const hx=px-camera.position.x,hz=pz-camera.position.z,hl=Math.hypot(hx,hz)||1,cu=Math.cos(up)*10/hl;
    camera.lookAt(camera.position.x+hx*cu,camera.position.y+Math.sin(up)*10,camera.position.z+hz*cu);}
  else if(c){const la=clamp(c.v,0,34)*0.12;camera.lookAt(px-Math.sin(c.h)*la,ty,pz-Math.cos(c.h)*la);}  // look a little ahead at speed
  else camera.lookAt(px,ty,pz);
  const fov=c?M.cfov+clamp(Math.abs(c.v)/34,0,1)*10:tight?Math.max(60,M.fov):M.fov;if(Math.abs(camera.fov-fov)>0.05){camera.fov=snap?fov:lerp(camera.fov,fov,0.1);camera.updateProjectionMatrix();}
}
export {camDir,_camTgt,CAM_MODES,camMode,setCam,canDriveView,cameraChoice,driverRotation,driverAngles,driverCamera,cameraShake,look,updateCamera,camNear,FP_IN,FP_OUT,_fpNo,fpHead,fpLook,camMain};

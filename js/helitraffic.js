/* ---------- helicopters flying round by themselves ---------- */
import * as THREE from 'three';
import {CH,COAST_Z,R0,clamp,pick,wrapA} from './util.js';
import {scene} from './renderer.js';
import {groundY} from './world.js';
import {PIER_CX} from './pier.js';
import {gatherBoxes} from './collision.js';
import {terH} from './terrain.js';
import {FIRES} from './damage.js';
import {CRASHES} from './reactions.js';
import {night} from './daynight.js';
import {HELIPORT,HELI_MAXV,heliPose,heliSpin,makeHeli} from './helicopter.js';
import {focus} from './index.js';  // (files loaded later: index.js runs every module in order)
// A police helicopter and a news helicopter (HT_LIST, the model from js/helicopter.js, H.ai) are always about,
// somewhere within HT_KEEP of you (one that strays further is moved back out of sight, HT_FAR from you). Each has a
// job (H.job):
//  - 'patrol': fly to a point 400-1100 m from you, then pick another;
//  - 'orbit': circle a landmark (HT_SIGHTS: Pocket Tower, the stadium, City Hall, the pier, the heliport) for a while
//    (the news helicopter likes these);
//  - 'scene': a crash (CRASHES, js/reactions.js) or a burning car (FIRES, js/damage.js) within 1.5 km: fly over and
//    circle it low (the police first; the news crew comes too).
// They fly (htFly) by steering toward where they want to be at their cruising speed, turning at a limited rate,
// banking into turns and tilting nose-down with speed, at a height that clears everything below (htSafeY: the
// ground and the tallest building round them, plus a margin; never under HT_MINY). At night the police one shines a
// searchlight on the ground under it (HT_BEAM, a faint cone, and a pool of light: HELI_SPOTS in js/nightlights.js).
const HT_LIST=[{liv:'police',v:34},{liv:'news',v:28}],HT_KEEP=2200,HT_FAR=1500,HT_MINY=90,HELI_SPOTS=[];
const HT_SIGHTS=()=>[[1.5*CH,-0.5*CH,240],[3.5*CH,-1.5*CH,130],[-0.5*CH,0.5*CH,120],[PIER_CX*CH+40,COAST_Z+160,110],[(HELIPORT[0]+0.5)*CH,(HELIPORT[1]+0.5)*CH,110]];
const HT_BEAM=new THREE.Mesh(new THREE.ConeGeometry(1,1,20,1,true).translate(0,-0.5,0),new THREE.MeshBasicMaterial({color:0xdde8ff,transparent:true,opacity:0.07,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
HT_BEAM.visible=false;HT_BEAM.renderOrder=5;scene.add(HT_BEAM);
let HT=null;
function htInit(){HT=HT_LIST.map((o,i)=>{const F=focus(),a=i*2.4+1,H=makeHeli(o.liv,F.x+Math.cos(a)*900,F.z+Math.sin(a)*900,a,160);
  Object.assign(H,{ai:true,crew:true,rs:1,cv:o.v,job:null,ground:false});return H;});}
// how high it must fly here: over the ground and the tallest building round it, by a margin
function htSafeY(x,z,low){let top=groundY(x,z);if(top<0)top=0;
  for(const b of gatherBoxes(x,z))if(Math.abs((b[0]+b[2])/2-x)<70&&Math.abs((b[1]+b[3])/2-z)<70)top=Math.max(top,b[4]);
  return Math.max(top+(low?35:60),terH(x,z)+(low?45:70),low?55:HT_MINY);}
// a new job
function htJob(H,F){
  const now=performance.now()/1000;
  // a crash or a fire near you: the police go at once; the news crew too, if they're free
  const fire=[...FIRES].find(c=>Math.hypot(c.obj.position.x-F.x,c.obj.position.z-F.z)<1500);
  const crash=CRASHES.length?CRASHES[CRASHES.length-1]:null;
  const ev=fire?{x:fire.obj.position.x,z:fire.obj.position.z}:crash&&Math.hypot(crash.x-F.x,crash.z-F.z)<1500&&now-crash.t<20?crash:null;
  if(ev&&(H.liv==='police'||R0()<0.7))return {k:'scene',x:ev.x,z:ev.z,r:55+R0()*20,t:40+R0()*20,ev};
  if(H.liv==='news'&&R0()<0.6||R0()<0.2){const S=pick(HT_SIGHTS(),R0);return {k:'orbit',x:S[0],z:S[1],r:S[2],t:45+R0()*50};}
  const a=R0()*6.283,d=400+R0()*700;return {k:'patrol',x:F.x+Math.cos(a)*d,z:F.z+Math.sin(a)*d};}
function updateHeliTraffic(dt){if(!HT)htInit();if(!(dt>0))return;const F=focus();HELI_SPOTS.length=0;HT_BEAM.visible=false;
  for(const H of HT){
    // too far from you: back into the area round you, out of sight
    if(Math.hypot(H.x-F.x,H.z-F.z)>HT_KEEP){const a=R0()*6.283;H.x=F.x+Math.cos(a)*HT_FAR;H.z=F.z+Math.sin(a)*HT_FAR;H.y=htSafeY(H.x,H.z);H.job=null;H.vx=H.vz=0;}
    // a crash while on patrol: drop it and go
    if(H.job&&H.job.k!=='scene'&&H.liv==='police'&&(CRASHES.length&&performance.now()/1000-CRASHES[CRASHES.length-1].t<3||FIRES.size))H.job=null;
    if(!H.job)H.job=htJob(H,F);
    const J=H.job;let tx,tz,low=false;
    if(J.k==='patrol'){tx=J.x;tz=J.z;if(Math.hypot(tx-H.x,tz-H.z)<80)H.job=null;}
    else{  // circling: aim a little ahead round the circle
      const a=Math.atan2(H.z-J.z,H.x-J.x)+(J.k==='scene'?0.5:0.35);tx=J.x+Math.cos(a)*J.r;tz=J.z+Math.sin(a)*J.r;low=J.k==='scene';
      if(Math.hypot(H.x-J.x,H.z-J.z)<J.r*1.6){J.t-=dt;if(J.t<=0)H.job=null;}}
    htFly(H,tx,tz,low?htSafeY(J.x,J.z,true):htSafeY(H.x,H.z),dt);
    // the police searchlight at night, on the scene (or straight down on patrol)
    if(H.liv==='police'&&night>0.4){const gx=J.k==='scene'?J.x:H.x,gz=J.k==='scene'?J.z:H.z,gy=Math.max(0,groundY(gx,gz));
      HELI_SPOTS.push([gx,gy+7,gz]);const dx=gx-H.x,dy=gy-(H.y+0.4),dz=gz-H.z,L=Math.hypot(dx,dy,dz);
      HT_BEAM.visible=true;HT_BEAM.position.set(H.x,H.y+0.4,H.z);HT_BEAM.quaternion.setFromUnitVectors(_htD.set(0,-1,0),_htV.set(dx/L,dy/L,dz/L));HT_BEAM.scale.set(L*0.07,L,L*0.07);}}}
const _htD=new THREE.Vector3(),_htV=new THREE.Vector3();
// steer toward (tx, tz) at its cruising speed, holding height y
function htFly(H,tx,tz,y,dt){const dx=tx-H.x,dz=tz-H.z,d=Math.hypot(dx,dz)||1,want=Math.atan2(-dx,-dz);
  const turn=clamp(wrapA(want-H.h),-0.55*dt,0.55*dt);H.h+=turn;
  const fx=-Math.sin(H.h),fz=-Math.cos(H.h),v=H.cv*clamp(d/60,0.35,1),k=1-Math.exp(-dt*0.8),ax=(fx*v-H.vx)*k,az=(fz*v-H.vz)*k;
  H.vx+=ax;H.vz+=az;H.x+=H.vx*dt;H.z+=H.vz*dt;H.vy+=(clamp((y-H.y)*0.4,-5,6)-H.vy)*(1-Math.exp(-dt*1.5));H.y+=H.vy*dt;
  const lf=H.vx*fx+H.vz*fz,af=(ax*fx+az*fz)/Math.max(dt,1e-3);
  H.pitch+=(clamp(-lf/HELI_MAXV*0.22-af*0.01,-0.35,0.25)-H.pitch)*(1-Math.exp(-dt*2));
  H.roll+=(clamp(-turn/Math.max(dt,1e-3)*0.45,-0.35,0.35)-H.roll)*(1-Math.exp(-dt*2));
  heliSpin(H,true,dt);heliPose(H);}
export {HT_LIST,HT_KEEP,HT_FAR,HT_MINY,HELI_SPOTS,HT_SIGHTS,HT_BEAM,HT,htInit,htSafeY,htJob,updateHeliTraffic,_htD,
  _htV,htFly};

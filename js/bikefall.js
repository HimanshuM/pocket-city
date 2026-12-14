import {CH,R0,clamp} from './util.js';
import {carGeo,freeCars} from './cars.js';
import {standPose} from './people.js';
import {_helmet,rideOff} from './bikes.js';
import {cam,player} from './player.js';
import {npcBoard} from './carboard.js';
import {crashSetVel,crashVel} from './crash.js';
import {sparks} from './damage.js';
import {carPt,crashEvent,fallMove,fwRejoin,fwStart,pedBorrow,roadAxis} from './reactions.js';
import {carThud} from './index.js';  // (files loaded later: index.js runs every module in order)
/* ---------- falling off a bike ----------
   A bike that takes a hard enough jolt (a crash with a car, a wall, a heavy landing: BIKE_OFF, its change of speed)
   throws its rider: they fly on the way they were going, tumbling head over heels, land, slide, lie a moment and get
   up (fallMove in js/reactions.js). The bike tips over onto its side (c.down: the lean it falls to; also a parked bike
   hit hard enough: BIKE_TIP) and slides, sparking as it scrapes (bikeSlide, from updateKnocked).
   You: player.fall while you're down (playerFallStep instead of walk(); a movement key gets you up sooner); then walk
   back and E rides the bike again (it stands back up). An NPC rider: a crowd member far out of sight is borrowed
   to take their place in the air (riderThrown; the bike shows its riderless model meanwhile); once up, they walk to
   their bike, hold their head, stand it up and ride on (back into the traffic), or leave it on its stand and walk
   off if it can't get back into its lane. */
const BIKE_OFF=3.5,BIKE_TIP=2.5;
// from carDent (js/damage.js): bike c jolted by dv m/s, pushed along (nx, nz)
function bikeHit(c,dv,nx,nz){if(dv<BIKE_TIP)return;
  const rider=c===player.car||c.rider||c.src==='traffic',thrown=rider&&dv>=BIKE_OFF;
  if(thrown&&!c.throwQ){const [vx,vz]=crashVel(c);c.throwQ={vx,vz};}
  if(!rider||thrown){const s=Math.sin(c.h),co=Math.cos(c.h),lx=nx*co-nz*s;  // (pushed to its right, it falls to its right)
    if(!c.down)c.down=(Math.abs(lx)<0.2?(R0()<0.5?-1:1):-Math.sign(lx))*1.35;}}
// a rider's fall, starting from the saddle at (x, z), flying on at (vx, vz)
function riderFall(x,z,vx,vz){const sp=Math.hypot(vx,vz);
  return {roll:true,t:0,x,z,hy:1.05,vx:vx*0.85,vz:vz*0.85,vy:2.5+Math.min(3,sp*0.15),ra:0,rw:-(3+Math.min(7,sp*0.5))*(0.8+R0()*0.4),h:Math.atan2(-vx,-vz)||0,lie:1.6+R0()*1.2};}
// off your bike (from the end of drive())
function bikeThrowPlayer(c){const q=c.throwQ;c.throwQ=null;const pos=c.obj.position,[bvx,bvz]=crashVel(c);
  c.steer=0;c.sy=c.svy=c.pa=c.pw=0;c.rig.position.y=0;c.rig.rotation.set(0,0,0);rideOff(c);c.src='free';freeCars.push(c);
  c.helm=false;c.v=c.vl=c.wy=0;player.car=null;player.helmBike=c;const hm=player.man;_helmet.position.set(0,0,0);_helmet.rotation.set(0,0,0);(hm.hat||hm.g).add(_helmet);crashSetVel(c,bvx,bvz,(R0()-0.5)*3);if(!c.down)c.down=(R0()<0.5?-1:1)*1.35;  // (you keep your helmet on as you tumble: js/carboard.js helmWorn)
  const f=riderFall(pos.x,pos.z,q.vx,q.vz);f.lie=1.4;f.you=true;player.fall=f;player.y=pos.y;
  const m=player.man;m.g.visible=true;m.g.rotation.order='YXZ';cam.shake=Math.max(cam.shake||0,0.8);crashEvent(pos.x,pos.z,9);}
// on foot: a hard landing after a drop, or sliding too fast down steep ground (walk() in js/player.js): down you go,
// rolling the way you were moving
function footFall(vx,vz){const p=player,f=riderFall(p.x,p.z,vx/0.85,vz/0.85);f.hy=0.5;f.vy=1.5;f.lie=1.2;f.you=true;f.gy=p.y;p.fall=f;p.vy=p.sl=p.ws=0;
  const m=p.man;m.g.visible=true;m.g.rotation.order='YXZ';cam.shake=Math.max(cam.shake||0,0.5);carThud(0.22);}
// you, while you're down
function playerFallStep(dt,inp){const f=player.fall,m=player.man;
  if((inp.x||inp.y)&&f.landed!==undefined&&f.t>f.landed+0.7)f.lie=Math.min(f.lie,f.t-f.landed);  // (in a hurry: up sooner)
  const done=fallMove(f,m,dt);
  player.x=f.x;player.z=f.z;player.y=f.gy;
  if(done){player.fall=null;m.g.rotation.x=0;standPose(m);player.h=f.h;}}
// an NPC rider thrown off (from updateKnocked, once the bike has been knocked)
function riderThrown(c){const q=c.throwQ;c.throwQ=null;if(!(c.rider||c.src==='traffic')||c.drvOut)return;const p=pedBorrow();if(!p){c.down=0;return;}  // (nobody to stand in for them: they stay on)
  const pos=c.obj.position;c.rider=false;c.helm=false;c.rig.children[0].geometry=carGeo(c.type,c.col)[0];c.drvOut=true;
  fwStart(p,pos.x,pos.z,[]);p.fw=null;p.man.g.rotation.order='YXZ';
  const f=riderFall(pos.x,pos.z,q.vx,q.vz);p.fall=f;
  // up again: to the bike once it has stopped, a moment holding their head, then stand it up and ride on (or leave it)
  f.after=p=>{fwStart(p,f.x,f.z,[{until:()=>!c.knock,max:8},{call:p=>p.fw.q.splice(p.fw.i,0,{to:carPt(c,-0.9,0),v:1.3})},
    {wait:1.4,look:()=>[c.obj.position.x,c.obj.position.z],pose:'head'},{call:p=>{
      const there=c.src==='free'&&c.obj.parent&&c!==player.car&&!c.knock&&Math.hypot(c.obj.position.x-p.fw.x,c.obj.position.z-p.fw.z)<3;
      if(!there||c.npcB){fwRejoin(p);return;}
      bikeToLane(c);c.down=0;  // (they pick it up: the 'lift' phase, js/carboard.js)
      npcBoard(p,c,false,()=>{c.drvOut=false;c.wreck=true;c.rjN=0;c.rj={wait:0.4};  // (getting back on: js/carboard.js; then riding on, into the lane if need be: updateRejoin, js/crash.js)
        c.rider=true;c.rig.children[0].geometry=carGeo(c.type,c.col,false,true)[0];c.obj.rotation.z=0;p.fw=null;p.ok=false;p.man.g.visible=false;});}}]);};}
// a knocked bike (from updateKnocked): tipping over onto its side and lying there, sparking while it slides
function bikeSlide(c,dt){if(c.throwQ)riderThrown(c);if(!c.down)return;
  const z=c.obj.rotation.z;c.obj.rotation.z=z+clamp(c.down-z,-4*dt,4*dt);c.obj.position.y+=0.22*Math.abs(Math.sin(c.obj.rotation.z));
  const K=c.knock,sp=Math.hypot(K.vx,K.vz);
  if(sp>3&&Math.abs(c.obj.rotation.z)>1&&R0()<sp*dt*4){const q=c.obj.position;sparks(q.x,q.y+0.1,q.z,3,-K.vx/sp,-K.vz/sp);}}
// a rider stands the bike up the right way in its lane, if it's within BIKE_WHEEL metres of it (they wheel it there)
const BIKE_WHEEL=3;
function bikeToLane(c){const q=c.obj.position,[ax,az]=roadAxis(q.x,q.z),sg=Math.sign(-Math.sin(c.h)*ax-Math.cos(c.h)*az)||1,dx=ax*sg,dz=az*sg;
  if(dx){const lz=Math.round(q.z/CH)*CH+dx*3;if(Math.abs(q.z-lz)>BIKE_WHEEL)return;q.z=lz;}
  else{const lx=Math.round(q.x/CH)*CH-dz*3;if(Math.abs(q.x-lx)>BIKE_WHEEL)return;q.x=lx;}
  c.h=Math.atan2(-dx,-dz);c.obj.rotation.y=c.h;}
export {footFall,BIKE_OFF,BIKE_TIP,bikeHit,riderFall,bikeThrowPlayer,playerFallStep,riderThrown,bikeSlide,BIKE_WHEEL,bikeToLane};

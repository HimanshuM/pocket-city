import {CH,R0,clamp,wrapA} from './util.js';
import {camera} from './renderer.js';
import {FOOT_DROP,FOOT_OFF,chunks,footSlope,groundY} from './world.js';
import {blvdLoop} from './boulevard.js';
import {gatherBoxes,obbDist,pushBoxes} from './collision.js';
import {detach,freeCars} from './cars.js';
import {pOut,pPos,peds,setPose} from './people.js';
import {pedBusy} from './pedkinds.js';
import {cam,player} from './player.js';
import {canBoard,npcBoard} from './carboard.js';
import {KNOCKED,crashRecover,rjRest} from './crash.js';
import {FIRES,fireI} from './damage.js';
import {carThud} from './index.js';  // (files loaded later: index.js runs every module in order)
/* ---------- people reacting to crashes ----------
   Drivers: a traffic driver whose car came to rest after a hard hit (c.shook, its change of speed, js/damage.js)
   may get out (driverAtRest): a crowd member far out of your sight is borrowed (pedBorrow) and appears at the
   driver's door, while the car loses its baked-in driver (c.drvOut, carLod). They walk round the car to the worst
   dent, hold their head, throw their arms up (at you, if you're close), then get back in and drive on
   (steering back into the lane if need be: updateRejoin in js/crash.js); if the engine is dead they walk off to the pavement and
   join the crowd (fwRejoin), leaving the car in the road. A car that catches fire: the driver jumps out and runs
   (driverFlee), watches it burn from a distance, then walks off.
   These are scripts: p.fw = {q: steps, i, t, x, z, h}, run by fwStep from updatePeds (js/people.js). A step is
   {to: [x, z], v} (walk or run straight there), {wait: s, look, pose}, {until: fn, look, pose, max} or {call: fn}
   (look: a point or a function giving one; pose: how they stand, applied after the walk animation: fwPose).
   Pedestrians hit by a car going faster than PED_FALL (yours, or one sliding after a crash) are knocked over
   (knockDown, p.fall): they tip over backwards, slide, lie a moment, sit up and get up, then hurry back to where
   they were walking (gliding back through p.offx/offz). Slower, they're shoved aside as before.
   Bystanders: a crash (crashEvent) makes people on the pavements nearby stop and stare (p.stare, some pointing), and
   a few walk along their pavement toward it to watch (p.react 'near'). A burning car (updateReactions) sends people
   within FLEE_R running along their pavement away from it (p.react 'flee'), then turning to watch; people further
   off stop to look while it burns. Walking their own pavement loop keeps them off the road and out of buildings. */
const PED_FALL=4.5,FLEE_R=16,LOOK_R=45;
// a pedestrian to play a part: someone far from you (at least 60 m), so they vanish from there unseen
function pedBorrow(){let best=null,bd=60;
  for(const q of peds){if(q.tw||q.bus||q.cr||q.fw||q.fall||q.held||pedBusy(q))continue;if(!q.ok)return q;  // (not a parent with a child: js/pedkinds.js)
    const d=Math.hypot(q.man.g.position.x-camera.position.x,q.man.g.position.z-camera.position.z);if(d>bd){bd=d;best=q;}}
  return best;}
function fwStart(p,x,z,steps){
  Object.assign(p,{fw:{q:steps,i:0,t:0,x,z,h:p.man.g.rotation.y},ok:true,cr:null,bus:null,react:null,stare:null,offx:0,offz:0,lat:0,latT:0,panic:0,hy:0,vy:0,
    key:Math.floor(x/CH)+','+Math.floor(z/CH)});
  p.man.g.visible=true;p.man.g.position.set(x,groundY(x,z),z);}
const fwLook=(L,p)=>typeof L==='function'?L(p):L;
// one step of a script; returns [x, z, heading, speed] like the other walkers, or null if it ended or they're gone
function fwStep(p,dt){const F=p.fw;
  for(let guard=0;guard<8;guard++){const S=F.q[F.i];if(!S){p.fw=null;return null;}
    if(S.call){F.i++;S.call(p);if(p.fw!==F)return p.fw?fwStep(p,dt):null;continue;}
    if(S.to){const [tx,tz]=S.to,dx=tx-F.x,dz=tz-F.z,d=Math.hypot(dx,dz),v=S.v||1.4;
      if(d<0.25){F.i++;F.t=0;continue;}
      const k=Math.min(1,v*dt/d);F.x+=dx*k;F.z+=dz*k;F.h=Math.atan2(-dx,-dz);F.pose=null;return [F.x,F.z,F.h,v];}
    F.t+=dt;const L=fwLook(S.look,p);if(L){const h=Math.atan2(-(L[0]-F.x),-(L[1]-F.z));F.h+=wrapA(h-F.h)*Math.min(1,dt*5);}
    F.pose=S.pose||null;
    if(S.wait!==undefined?F.t>=S.wait:(S.until()||F.t>=(S.max||60))){F.i++;F.t=0;continue;}
    return [F.x,F.z,F.h,0];}
  return [F.x,F.z,F.h,0];}
// poses held while standing: limbs set after animPerson (arm angles: 0 down, π/2 straight forward, π straight up)
function fwPose(p){const m=p.man,P=p.fw&&p.fw.pose||(p.stare&&p.stare.pt?'point':null);if(!P)return;const t=performance.now()/1000+(p.base||0)*10;
  const arm=(A,a,e)=>{A.rotation.x=a;A.low.rotation.x=e;};
  if(P==='head'){arm(m.armL,2.5,2.3);arm(m.armR,2.5,2.3);}  // hands on the head: "oh no"
  else if(P==='angry'){arm(m.armL,2.2+0.45*Math.sin(t*8),0.5);arm(m.armR,2.2+0.45*Math.sin(t*8+1.7),0.5);}  // arms thrown up, shaking
  else if(P==='point')arm(m.armR,1.45,0.08);}  // pointing at it
// walk to the nearest pavement loop near (x, z) and carry on as an ordinary pedestrian there; with nowhere to go
// (the countryside, the shore), walk off along the road and drop out of the crowd once out of the way
function nearestLoop(x,z){const cx=Math.floor(x/CH),cz=Math.floor(z/CH);let best=null;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ch=chunks.get((cx+i)+','+(cz+j));if(!ch||!ch.peds||ch.shoreRow)continue;
    const ox=(cx+i+0.5)*CH,oz=(cz+j+0.5)*CH,R=blvdLoop(cx+i,cz+j)||[-32,32,-32,32],[x0,x1,z0,z1]=R,lx=clamp(x-ox,x0,x1),lz=clamp(z-oz,z0,z1);
    // the nearest point on the rectangle's edge, and where that is along the loop (s: 64 a side, as pathAt)
    const opts=[[0,(lx-x0)/(x1-x0),lx,z0],[1,(lz-z0)/(z1-z0),x1,lz],[2,(x1-lx)/(x1-x0),lx,z1],[3,(z1-lz)/(z1-z0),x0,lz]];
    for(const [side,u,px,pz] of opts){const d=Math.hypot(ox+px-x,oz+pz-z);if(!best||d<best.d)best={d,ch,ox,oz,R:blvdLoop(cx+i,cz+j),s:side*64+u*64,x:ox+px,z:oz+pz};}}
  return best;}
function fwRejoin(p,v=1.4){const F=p.fw,L=nearestLoop(F.x,F.z);
  if(L)F.q.push({to:[L.x,L.z],v},{call:p=>{Object.assign(p,{key:L.ch.key,ox:L.ox,oz:L.oz,R:L.R,s:(L.s+256)%256,ln:null,lk:null,lat:0,latT:0,dir:R0()<0.5?-1:1,crCool:8,busCool:30,fw:null});}});
  else{const [ax,az]=roadAxis(F.x,F.z),sg=R0()<0.5?-1:1;F.q.push({to:[F.x+ax*sg*60,F.z+az*sg*60],v},{call:p=>{p.fw=null;p.ok=false;p.man.g.visible=false;}});}}
// which way the street at (x, z) runs: along x if it's nearer an east-west street line, else along z
function roadAxis(x,z){const ex=Math.abs(z-Math.round(z/CH)*CH),ez=Math.abs(x-Math.round(x/CH)*CH);return ex<ez?[1,0]:[0,1];}

/* drivers */
// a point beside the car in its own frame (lx across, lz along, facing -z) in the world
const carPt=(c,lx,lz)=>{const s=Math.sin(c.h),co=Math.cos(c.h),q=c.obj.position;return [q.x+lx*co+lz*s,q.z-lx*s+lz*co];};
// a walk round the car from its driver's door to a spot facing local point (ex, ez), on a rectangle 0.9 m out from it
function aroundCar(c,ex,ez){const A=c.T.hw+0.9,B=c.T.hl+0.9,P=2*(2*A+2*B);
  const per=(x,z)=>Math.abs(z+B)<1e-3?x+A:Math.abs(x-A)<1e-3?2*A+z+B:Math.abs(z-B)<1e-3?2*A+2*B+A-x:2*A+2*B+2*A+B-z;
  const at=s=>{s=(s%P+P)%P;if(s<2*A)return [s-A,-B];s-=2*A;if(s<2*B)return [A,s-B];s-=2*B;if(s<2*A)return [A-s,B];s-=2*A;return [-A,B-s];};
  const k=1/Math.max(Math.abs(ex)/A,Math.abs(ez)/B,1e-3),s0=per(-A,-0.2),s1=per(clamp(ex*k,-A,A),clamp(ez*k,-B,B));
  let d=s1-s0;if(d>P/2)d-=P;if(d<-P/2)d+=P;
  const pts=[],corners=[0,2*A,2*A+2*B,4*A+2*B];
  for(const cs of corners)for(const w of [cs,cs+P,cs-P]){const r=(w-s0)/d;if(d&&r>0&&r<1)pts.push([r,at(w)]);}
  pts.sort((a,b)=>a[0]-b[0]);return [...pts.map(a=>a[1]),at(s1)].map(([x,z])=>carPt(c,x,z));}
// the driver steps out at the door (null if no one can be borrowed)
function driverOut(c){const p=pedBorrow();if(!p)return null;const seat=!c.T.bike&&!c.npcB&&canBoard(c),[x,z]=carPt(c,-(c.T.hw+(seat?0.5:0.55)),seat?c.T._drv.ride.hz:-0.2);
  if(c.src==='traffic'){detach(c);c.src='free';freeCars.push(c);}  // (while they're out, the car is one left in the road: traffic goes round it)
  c.drvOut=true;c.wreck=false;fwStart(p,x,z,[]);p.man.g.rotation.y=c.h+Math.PI/2;
  if(seat)npcBoard(p,c,true);return p;}  // (climbing out of the driver's seat: js/carboard.js)
const worstDent=c=>(c.dents||[]).reduce((a,e)=>!a||e.d>a.d?e:a,null)||{x:0,z:-c.T.hl};
const youNear=(p,r)=>{const o=player.car?player.car.obj.position:player;return Math.hypot(o.x-p.fw.x,o.z-p.fw.z)<r?[o.x,o.z]:null;};
// look at the damage, then (dead engine or nowhere to drive) walk away, or get back in and drive on
function driverInspect(c,p,leave){const e=worstDent(c),dent=()=>carPt(c,e.x,e.z);
  p.fw.q.push(...aroundCar(c,e.x,e.z).map(to=>({to,v:1.3})),{wait:1.6+R0(),look:dent,pose:'head'},{wait:2.2+R0()*1.5,look:p=>youNear(p,25)||dent(),pose:'angry'});
  if(leave){p.fw.q.push({wait:0.8,look:dent});fwRejoin(p);return;}
  const [dx,dz]=carPt(c,-(c.T.hw+0.55),-0.2);
  p.fw.q.push({to:[dx,dz],v:1.4},{call:p=>{
    // back in: the car joins the traffic again, if it's still there and nobody has taken it
    const there=c.src==='free'&&c.obj.parent&&c!==player.car&&!c.knock&&Math.hypot(c.obj.position.x-dx,c.obj.position.z-dz)<4;
    if(!there||c.npcB){fwRejoin(p);return;}
    // back at the wheel: a moment, then it drives on (into its lane, steering back into it if need be: updateRejoin, js/crash.js)
    const back=()=>{c.drvOut=false;c.wreck=true;c.rjN=0;c.rj={wait:0.8+R0()};p.fw=null;p.ok=false;p.man.g.visible=false;};
    if(!c.T.bike&&canBoard(c))npcBoard(p,c,false,back);else back();}});}  // (climbing back in: js/carboard.js)
// a car (traffic, or one left with its driver in it) came to rest after a crash
function driverAtRest(c){
  if(c.drvOut){if(c.src==='traffic'){detach(c);c.src='free';freeCars.push(c);}return;}  // (they're already out: the car stays)
  const dead=c.eng==='dead',hard=(c.shook||0)>=6;c.shook=0;
  if(dead){const p=driverOut(c);if(p)driverInspect(c,p,true);else if(c.src==='traffic')crashRecover(c);return;}
  if(hard&&R0()<0.6){const p=driverOut(c);if(p){driverInspect(c,p,false);return;}}
  rjRest(c);}  // (a moment to collect themselves, then on their way: js/crash.js)
// the car has caught fire: its driver (if any is still in it) gets out and runs
function driverFlee(c){if(c.drvOut||c===player.car||!(c.src==='traffic'||c.wreck))return;const p=driverOut(c);if(!p)return;
  const [ax,az]=roadAxis(c.obj.position.x,c.obj.position.z),sg=R0()<0.5?-1:1,F=p.fw,fire=()=>[c.obj.position.x,c.obj.position.z];
  F.q.push({to:[F.x+ax*sg*20,F.z+az*sg*20],v:4.6},{wait:2.5,look:fire,pose:'head'},{until:()=>!c.fire,look:fire,max:45},{wait:3,look:fire});
  fwRejoin(p);}

/* pedestrians hit by a car */
// the car hitting pedestrian p hard enough to knock them over, if any: [car, its velocity x, z]
// (a margin growing with how far the car moves in a frame, so a fast one can't skip past)
function pedHitter(p,dt){const o=p.man.g.position;
  const test=(c,vx,vz)=>{const sp=Math.hypot(vx,vz);return sp>PED_FALL&&Math.abs(c.obj.position.y-o.y)<2&&obbDist(o.x,o.z,c)<0.6+sp*dt*0.6?[c,vx,vz]:null;};
  if(player.car){const c=player.car,s=Math.sin(c.h),co=Math.cos(c.h),r=test(c,-s*c.v+co*c.vl,-co*c.v-s*c.vl);if(r)return r;}
  for(const c of KNOCKED){const r=test(c,c.knock.vx,c.knock.vz);if(r)return r;}
  return null;}
function knockDown(p,c,vx,vz){const o=p.man.g.position,sp=Math.hypot(vx,vz),dx=o.x-c.obj.position.x,dz=o.z-c.obj.position.z,dl=Math.hypot(dx,dz)||1;
  // thrown along with the car and away from it; they fall backwards, away from the car
  p.fall={t:0,x:o.x,z:o.z,vx:vx*0.55+dx/dl*2,vz:vz*0.55+dz/dl*2,vy:Math.min(4,1.5+sp*0.15),y:0,h:Math.atan2(dx,dz),ang:0,lie:2.2+R0()*2.3,fw:!!p.fw};
  p.cr=null;p.react=null;p.stare=null;p.man.g.rotation.order='YXZ';
  const d=Math.hypot(o.x-camera.position.x,o.z-camera.position.z);if(d<40)carThud(0.25*(1-d/40));}
// a fall, moved and posed on person model m (a pedestrian's or yours); true once they're back on their feet.
// f.x, f.z: where their feet are, f.y their height off the ground, f.gy the ground; f.dive: face down. f.roll: thrown
// (off a bike, js/bikefall.js): f.x, f.z and f.hy are their hips instead, tumbling head over heels at f.rw (f.ra the
// angle) until they land, bounce, settle on their back or front (f.tgt) and slide to a stop; f.lie later (from landing:
// f.landed) they get up like anyone else. They don't go through walls.
function fallMove(f,m,dt){f.t+=dt;if(f.gy===undefined)f.gy=groundY(f.x,f.z);
  if(f.roll){f.vy-=20*dt;f.hy+=f.vy*dt;const air=f.hy>0.2;
    if(!air){f.hy=0.2;if(f.vy<-4){f.vy*=-0.25;const d=Math.hypot(f.x-camera.position.x,f.z-camera.position.z);if(d<40)carThud(0.3*(1-d/40));if(f.you)cam.shake=Math.max(cam.shake||0,0.5);}else f.vy=0;
      if(f.steep&&Math.hypot(f.vx,f.vz)>2.5)f.landed=undefined;  // (still rolling down steep ground: fallSlide)
      else if(f.landed===undefined){f.landed=f.t;f.ra=wrapA(f.ra);f.tgt=Math.sin(f.ra)>=0?1.5:-1.5;}}
    fallSlide(f,dt,air?0.3:2.2);
    if(f.landed===undefined)f.ra+=f.rw*dt;else f.ra+=clamp(f.tgt-f.ra,-9*dt,9*dt);
    if(f.landed===undefined)setPose(m,1.3,-1.8,1.5,1.4);  // (tucked, tumbling)
    else setPose(m,0.2,-0.35,f.tgt>0?0.5:2.8,0.4);
    const sr=Math.sin(f.ra),ox=-0.9*sr*Math.sin(f.h),oz=-0.9*sr*Math.cos(f.h);
    m.g.rotation.set(f.ra,f.h,0);m.g.position.set(f.x+ox,f.gy+f.hy-0.9*Math.cos(f.ra),f.z+oz);
    // still, and lain there long enough: on with getting up (from their feet's place, the usual way)
    if(f.landed!==undefined&&!air&&f.t>f.landed+f.lie&&Math.hypot(f.vx,f.vz)<0.4&&Math.abs(f.tgt-f.ra)<0.05){
      Object.assign(f,{roll:false,x:f.x+ox,z:f.z+oz,y:0,vy:0,vx:0,vz:0,dive:f.tgt<0,lie:f.t-0.4-1e-3});}
    return false;}
  f.vy-=20*dt;f.y=Math.max(0,f.y+f.vy*dt);const air=f.y>0;if(!air)f.vy=0;
  fallSlide(f,dt,air?0.3:4);
  const up=f.t>0.4+f.lie,a=up?1.5*(1-clamp((f.t-0.4-f.lie)/1.3,0,1)):1.5*clamp(f.t/0.4,0,1);f.ang=a;
  const k=a/1.5;
  // (a dive: face down, arms out ahead; getting up from it, onto the knees first)
  if(f.dive)setPose(m,up?1.3*k:0.05,up?-1.7*k:-0.15,up?0.5*k:2.8,up?0.4:0.1);
  else setPose(m,up?1.4*k:0.2,up?-1.6*k:-0.35,up?0.6*k:0.5+0.3*Math.sin(f.t*2),0.4);  // (getting up: sitting up, then onto the feet)
  m.g.rotation.set(f.dive?-a:a,f.h,0);m.g.position.set(f.x,f.gy+f.y+0.16*Math.sin(a),f.z);
  if(up&&a<=0){m.g.rotation.x=0;return true;}
  return false;}
// sliding along the ground (friction fr), the ground followed, bouncing off walls
function fallSlide(f,dt,fr){
  // (on ground steeper than about 40 degrees they roll on down it, hardly slowed: footSlope in js/world.js)
  {const fs=footSlope(f.x,f.z,f.gy),g2=fs?fs[0]*fs[0]+fs[1]*fs[1]:0;f.steep=g2>0.7;if(f.steep){const k=9.8/(1+g2)*dt;f.vx-=fs[0]*k;f.vz-=fs[1]*k;fr*=clamp(1.5-Math.sqrt(g2),0.12,1);
    if(g2>FOOT_DROP*FOOT_DROP){const s=Math.sqrt(g2),vo=-(f.vx*fs[0]+f.vz*fs[1])/s;if(vo<FOOT_OFF){f.vx-=fs[0]/s*(FOOT_OFF-vo);f.vz-=fs[1]/s*(FOOT_OFF-vo);}}}}  // (too steep to roll on: off it and falling, FOOT_DROP in js/world.js)
  const e=Math.exp(-fr*dt);f.vx*=e;f.vz*=e;const bx=f.x+f.vx*dt,bz=f.z+f.vz*dt,t={x:bx,z:bz};
  pushBoxes(t,0.35,gatherBoxes(bx,bz),f.gy);
  if(t.x!==bx||t.z!==bz){const nx=t.x-bx,nz=t.z-bz,n=Math.hypot(nx,nz),vn=(f.vx*nx+f.vz*nz)/n;if(vn<0){f.vx-=1.4*vn*nx/n;f.vz-=1.4*vn*nz/n;}}
  f.x=t.x;f.z=t.z;f.gy=groundY(f.x,f.z,f.gy+0.4);}
// a pedestrian's fall; at the end they glide back onto their path (or, mid-script, walk to the nearest one; or what f.after says)
function fallStep(p,dt){const f=p.fall;if(!fallMove(f,p.man,dt))return;p.fall=null;p.panic=4;
  if(f.after){f.after(p,f);return;}
  if(f.fw||!p.ok){fwStart(p,f.x,f.z,[]);fwRejoin(p,2.6);}
  else if(!p.cr){const [lx,lz]=pPos(p,p.s),[ox,oz]=pOut(p,p.s);p.offx=f.x-(p.ox+lx+ox*p.lat);p.offz=f.z-(p.oz+lz+oz*p.lat);}}

/* diving clear: a car coming fast at someone (yours, or one sliding after a crash) gives them a moment to react. If it
   will pass within reach in DIVE_T seconds (not less than DIVE_MIN: too late) most of them (DIVE_P) leap sideways
   away from its path, land on their front, get up and hurry off; it can't hit them while they're down there (they're
   off its line). Each person decides once per close call (p.noDive). */
const DIVE_V=7,DIVE_T=0.9,DIVE_MIN=0.25,DIVE_P=0.7;
function pedDive(p,dt){if(p.noDive>0){p.noDive-=dt;return false;}const o=p.man.g.position;
  const check=(c,vx,vz)=>{const sp=Math.hypot(vx,vz);if(sp<DIVE_V||Math.abs(c.obj.position.y-o.y)>2)return false;
    const rx=o.x-c.obj.position.x,rz=o.z-c.obj.position.z,t=(rx*vx+rz*vz)/(sp*sp),reach=c.T.hl+0.5;
    if(t<=0||t>DIVE_T+reach/sp)return false;
    const lat=(rx*vz-rz*vx)/sp;if(Math.abs(lat)>c.T.hw+0.9)return false;  // (it will miss them anyway)
    p.noDive=2.5;if(t-reach/sp<DIVE_MIN||R0()>DIVE_P)return false;  // (too late, or they froze)
    const sg=Math.abs(lat)<0.15?(R0()<0.5?-1:1):Math.sign(lat),dx=vz/sp*sg,dz=-vx/sp*sg;  // (sideways, away from its line)
    p.fall={t:0,x:o.x,z:o.z,vx:dx*6.5,vz:dz*6.5,vy:3.4,y:0,h:Math.atan2(-dx,-dz),ang:0,lie:0.5+R0()*0.7,fw:!!p.fw,dive:true};
    p.cr=null;p.react=null;p.stare=null;p.man.g.rotation.order='YXZ';return true;};
  if(player.car){const c=player.car,s=Math.sin(c.h),co=Math.cos(c.h);if(check(c,-s*c.v+co*c.vl,-co*c.v-s*c.vl))return true;}
  for(const c of KNOCKED)if(check(c,c.knock.vx,c.knock.vz))return true;
  return false;}

/* rubbernecking: traffic slows down past a crash (for CRASH_LOOK s after it), a wreck or a car whose driver is out,
   someone lying in the road, and most of all a fire. lookScenes gathers them once a frame (from updateTraffic),
   lookSlow caps a car's cruising speed: slowest from just before it to just past it, easing off further ahead. */
const CRASH_LOOK=25,LOOK=[],CRASHES=[];
function lookScenes(){LOOK.length=0;const now=performance.now()/1000;
  while(CRASHES.length&&now-CRASHES[0].t>CRASH_LOOK)CRASHES.shift();
  for(const e of CRASHES)LOOK.push([e.x,e.z,0.5]);
  for(const c of FIRES)LOOK.push([c.obj.position.x,c.obj.position.z,0.3]);
  for(const c of KNOCKED)LOOK.push([c.obj.position.x,c.obj.position.z,0.5]);
  for(const c of freeCars)if((c.dmg||0)>0.3||c.drvOut)LOOK.push([c.obj.position.x,c.obj.position.z,(c.dmg||0)>0.8?0.45:0.6]);
  for(const p of peds)if(p.fall)LOOK.push([p.fall.x,p.fall.z,0.4]);
  if(player.fall)LOOK.push([player.fall.x,player.fall.z,0.4]);}
function lookSlow(c,cr){if(!LOOK.length)return cr;const q=c.obj.position,fx=-Math.sin(c.h),fz=-Math.cos(c.h);let f=1;
  for(const [x,z,k] of LOOK){const dx=x-q.x,dz=z-q.z;if(Math.abs(dx)>40||Math.abs(dz)>40)continue;
    const along=dx*fx+dz*fz,lat=Math.abs(dx*fz-dz*fx);if(along<-6||along>35||lat>16||along*along+lat*lat<4)continue;  // (behind it, too far, or the car itself)
    f=Math.min(f,k+(1-k)*clamp((along-8)/27,0,1));}
  return cr*f;}

/* bystanders */
let lastCrash={x:1e9,z:1e9,t:0};
const onLoop=p=>p.ok&&!p.fw&&!p.cr&&!p.bus&&!p.tw&&!p.fall;
// a crash at (x, z), s how hard (closing speed, m/s)
function crashEvent(x,z,s){const now=performance.now()/1000;if(s<4||now-lastCrash.t<2&&Math.hypot(x-lastCrash.x,z-lastCrash.z)<15)return;lastCrash={x,z,t:now};CRASHES.push(lastCrash);
  let goers=0;const L=[];for(const p of peds)if(onLoop(p)&&!p.react){const d=Math.hypot(p.man.g.position.x-x,p.man.g.position.z-z);if(d<40)L.push([d,p]);}
  L.sort((a,b)=>a[0]-b[0]);
  for(const [d,p] of L){if(goers<3&&d>9&&d<35&&R0()<0.5){goers++;p.react={mode:'near',x,z,t:14,best:d,stuck:0};continue;}
    if(R0()<0.75)p.stare={x,z,t:2.5+R0()*4+(d<15?2:0),pt:R0()<0.3};}}
// a person on their pavement loop with p.react: walk along it toward the crash (near) or away from a fire (flee).
// Returns the speed, having set p.dir; or null once they've arrived (then they stand and stare)
function reactDir(p,dt){const r=p.react,o=p.man.g.position,d=Math.hypot(o.x-r.x,o.z-r.z);r.t-=dt;
  const far=r.mode==='flee';
  if(r.t<=0||(far?d>22:d<9)){p.react=null;p.stare={x:r.x,z:r.z,t:far?3:5+R0()*4,pt:!far&&R0()<0.4,fire:r.c};return null;}
  if(!far){if(d<r.best-0.3){r.best=d;r.stuck=0;}else if((r.stuck+=dt)>1.5){p.react=null;p.stare={x:r.x,z:r.z,t:5+R0()*4,pt:R0()<0.4};return null;}}
  // the way along the loop that takes them nearer (or further)
  const dd=dir=>{const [lx,lz]=pPos(p,p.s+dir*2);return Math.hypot(p.ox+lx-r.x,p.oz+lz-r.z);};
  p.dir=(dd(1)<dd(-1))!==far?1:-1;return far?4.4:p.base*1.15;}
let reactT=0;
// from the main loop (after the pedestrians): people near burning cars
function updateReactions(dt){if((reactT-=dt)>0)return;reactT=0.5;
  for(const c of FIRES){if(fireI(c)<0.1)continue;const q=c.obj.position;
    for(const p of peds){if(!onLoop(p))continue;const o=p.man.g.position,d=Math.hypot(o.x-q.x,o.z-q.z);
      if(d<FLEE_R){if(!p.react||p.react.mode!=='flee'){p.react={mode:'flee',x:q.x,z:q.z,t:12,c};p.stare=null;}}
      else if(d<LOOK_R&&!p.react&&(p.base*1000|0)%10<6)p.stare={x:q.x,z:q.z,t:1.2,pt:(p.base*1000|0)%10<2,fire:c};}}}  // (the same people each time: some keep walking)
export {PED_FALL,FLEE_R,LOOK_R,pedBorrow,fwStart,fwLook,fwStep,fwPose,nearestLoop,fwRejoin,roadAxis,carPt,aroundCar,
  driverOut,worstDent,youNear,driverInspect,driverAtRest,driverFlee,pedHitter,knockDown,fallMove,fallSlide,fallStep,
  DIVE_V,DIVE_T,DIVE_MIN,DIVE_P,pedDive,CRASH_LOOK,LOOK,CRASHES,lookScenes,lookSlow,lastCrash,onLoop,crashEvent,
  reactDir,reactT,updateReactions};

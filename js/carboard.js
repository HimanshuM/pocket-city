import * as THREE from 'three';
import {HAIRS,R0,SKINS,clamp,lerp,wrapA} from './util.js';
import {camera,scene} from './renderer.js';
import {chunks,groundY} from './world.js';
import {boxNear,gatherBoxes} from './collision.js';
import {DRV_S,carDriveOff,carDriveOn,drvPose} from './carparts.js';
import {carGeo,detach,freeCars,traffic} from './cars.js';
import {animPerson,peds,setPose,standPose} from './people.js';
import {BIKE_STAND,RIDER_LEGS,RIDER_TOPS,_helmet,helmMid,helmSeat,rideOff,rideOn,riderAt,riderPose} from './bikes.js';
import {cam,player} from './player.js';
import {DOOR_A,bikeThrowPlayer,carPt,carThud,crashEvent,crashRecover,crashSetVel,crashVel,doorFor,doorHandle,fwRejoin,
  fwStart,laneFit,onLoop,pedBorrow,playing,riderFall,setDoor} from './index.js';  // (files loaded later: index.js runs every module in order)
/* ---------- getting into and out of cars, onto and off bikes (you, and other people) ----------
   A boarding b = {c, m (the model: yours, or a pedestrian's), g (what's moved, on the car's rig: your model itself, or a
   stand-in Object3D whose world transform is copied onto the pedestrian each frame), S (the seat: boardSeat), side (-1
   the car's left, the driver's door), dx (where you stand at its side), out, seq (the phases), k, ph, t, h0, L0 (heading
   and limbs at the start of a phase), ...}. Everything is in the car's own frame (x right, z back, y up from the ground).
   Phases (BOARD_T: how long): 'walk' to the door on the side you're on, round the car if need be; taking it from its
   driver: 'open' (reach and yank) and 'pull' (jackPuppet drags them out; jackThrow throws them down), or on a bike
   'shove'; on your bike 'helmet' (put on with both hands); 'sit' (boardPose: turn, duck under the roof, lower in); from
   the passenger's side 'slide' across; on your bike 'kick' (the stand up). Getting out runs the same phases backwards.
   You: player.board, boardStep from the main loop (nothing you press does anything meanwhile); the car is a free car
   standing still. Taxis: you climb in and out of the back on the kerb side (pass, js/taxi.js). Buses are instant.
   Other people (NPCB, updateNpcBoards; p.held, so updatePeds and pedBorrow leave them alone): a crash's driver climbs
   out and back in (driverOut, driverInspect in js/reactions.js), a thrown rider gets back on (js/bikefall.js), and now
   and then someone walks up to a car parked nearby, gets in and pulls out into the traffic (updateDepartures).
   Taking a car from its driver: a crowd member is borrowed to stand in for the baked-in one (c.jackD keeps that showing
   until the pull), thrown down, gets up, shouts at you and walks or runs off. Then the engine starts (c.ign: the starter,
   no power, no headlights; js/damage.js, js/audio.js). E at speed (over BAIL_V) bails out: you dive out of the door and
   tumble, the car rolls on with nobody at the wheel (bailOut; a knocked car with K.coast, js/crash.js). On your bike,
   standing still, you put a foot down and the bike leans onto it (bikeFoot, from drive()). */
const BOARD_WALK=3.2,BOARD_RUN=4.6,BAIL_V=4.5,FOOT_V=0.8;
const BOARD_T={dopen:0.6,dclose:0.55,lift:1.4,sit:0.85,mount:0.75,slide:0.45,helmet:1.1,kick:0.35,open:0.35,pull:0.9,shove:0.5};
const _bdV=new THREE.Vector3(),bdS=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
const STAND_L=()=>[[0,0],[0,0],[0,0.1],[0,0.1]];
// (where the driver sits is known once the open model has been built: carGeo with a cabin, js/cars.js; a car someone
// else is getting into or out of is theirs, unless they gave up on it long ago)
const npcBusy=c=>!!c.npcB&&!(c.npcB.wait&&performance.now()-c.npcB.t>30000);
const canBoard=c=>{if(npcBusy(c))return false;
  if(c.T.bike)return true;if(c.type==='bus')return false;if(!c.T._drv)carGeo(c.type,c.col,false,false,'e');return !!c.T._drv;};
// where you sit on it and how (riderPose / drvPose), and how far along it you stand at its side; rear: the back seat
function boardSeat(c,rear){
  if(c.T.bike){const P=riderPose(c.T),[y,z]=riderAt(c.T.ride,P.lean);return {P,x:0,y,z,s:1,door:c.T.ride.hz};}
  const D=c.T._drv,{P,y,z}=drvPose(D.ride);
  if(rear)return {P:{...P,arm:0.3,elbow:0.85},x:-D.x,y,z:z+0.9,s:DRV_S,door:D.ride.hz+0.9};  // (hands in the lap)
  return {P,x:D.x,y,z,s:DRV_S,door:D.ride.hz};}
const limbs=m=>[m.legL,m.legR,m.armL,m.armR].map(L=>[L.rotation.x,L.low.rotation.x]);
// a boarding of car c by model m. o: {out, side, rear, jack, npc, pass, done}
// a bike lying on its side: which side its top (the seat, the bars) is on, or 0 if it's up
const bikeDown=c=>c.T.bike&&Math.abs(c.obj.rotation.z)>0.5?-Math.sign(c.obj.rotation.z):0;
function boardMake(c,m,o){const T=c.T,you=!o.npc,lift=!o.out&&bikeDown(c),side=lift||o.side,S=boardSeat(c,o.rear);
  const b={c,m,S,side,dx:side*(T.hw+(T.bike?0.35:0.5)),out:!!o.out,t:0,k:0,jack:o.jack||null,npc:!!o.npc,pass:!!o.pass,done:o.done||null,z0:c.obj.rotation.z};
  // (on your bike: the helmet, unless you're still wearing it after a fall; a bike that's down: picked up first)
  // (a car's door: opened from outside, pulled shut from the seat: js/cardoors.js)
  b.D=T.bike?null:doorFor(c,side,o.rear);if(b.D)S.door=b.D.zB+0.18;  // (you stand just behind its back edge, clear of it as it swings)
  const mid=[...(o.jack?T.bike?['shove']:['open','pull']:b.D?['dopen']:[]),...(T.bike&&you&&!player.helmBike?['helmet']:[]),'sit',...(b.D?['dclose']:[]),...(!T.bike&&!o.pass&&side>0?['slide']:[]),...(T.bike&&you?['kick']:[])];
  b.seq=b.out?mid.filter(x=>x!=='open'&&x!=='pull'&&x!=='shove').reverse():['walk',...(lift?['lift']:[]),...mid];
  // (while it's down, you move in an upright frame where it lies, b.F, not on its tilted rig)
  if(lift){b.F=new THREE.Object3D();b.F.position.set(c.obj.position.x,groundY(c.obj.position.x,c.obj.position.z),c.obj.position.z);b.F.rotation.y=c.h;scene.add(b.F);b.F.updateMatrixWorld(true);
    b.gy=b.F.position.y;b.lx=side*(T.hw+1.05);}
  b.g=b.npc?new THREE.Object3D():m.g;b.g.rotation.order='YXZ';(b.F||c.rig).add(b.g);b.g.scale.setScalar(1);b.ph=b.seq[0];
  if(b.out){b.g.position.set(T.bike?0:S.x,S.y,S.z);b.g.rotation.set(0,0,0);phaseIn(b);}  // (getting out: from the seat)
  return b;}
// getting in from where they stand (world x, y, z, heading h): the way to the door, round the car if they're on the other side
function boardFrom(b,x,y,z,h){const c=b.c,T=c.T,dx=b.lx||b.dx,side=b.side,pts=[];c.obj.updateMatrixWorld(true);const v=(b.F||c.rig).worldToLocal(_bdV.set(x,y,z));
  if(v.x*side<0&&Math.abs(v.x)>0.3){const ez=(v.z<0?-1:1)*(T.hl+0.7);pts.push([-dx,ez],[dx,ez]);}  // on the other side: round the nearer end
  else if(Math.abs(v.x)<Math.abs(dx)-0.1)pts.push([dx,clamp(v.z,-T.hl-0.6,T.hl+0.6)]);  // in front or behind: round the corner first
  pts.push([dx,b.S.door]);Object.assign(b,{pts,i:0,h:wrapA(h-c.h)});b.g.position.set(v.x,0,v.z);}

/* you */
function boardIn(c,o={}){const p=player,m=p.man,T=c.T;
  // somebody at the wheel? (they're pulled out: someone from the crowd stands in for them, dressed the same)
  let jack=null;if(!o.pass&&(T.bike?c.rider&&!c.drvOut:(c.src==='traffic'||c.wreck)&&!c.drvOut)){const q=pedBorrow();if(q){jack={p:q};
    const h=Math.imul(c.col+(T.bike?1:7),2654435761)>>>0,C=q.man.col;C[0].setHex(RIDER_TOPS[h%RIDER_TOPS.length]);C[2].setHex(SKINS[(h>>>9)%SKINS.length]);
    if(T.bike)C[1].setHex(RIDER_LEGS[(h>>>5)%RIDER_LEGS.length]);else C[3].setHex(HAIRS[(h>>>13)%HAIRS.length]);
    fwStart(q,c.obj.position.x,c.obj.position.z,[]);q.fw=null;q.held=true;q.man.g.visible=false;if(!T.bike)c.jackD=true;}}
  if(!o.pass){if(c.taxi)c.taxi=null;  // (a cab on a job is just a car now)
    detach(c);c.knock=null;c.wreck=false;c.down=0;c.v=c.vl=c.wy=0;c.src='free';freeCars.push(c);}  // (it stands still meanwhile)
  c.obj.updateMatrixWorld(true);const v=c.rig.worldToLocal(_bdV.set(p.x,p.y,p.z));
  // (the driver's door is on the left; taking a car from its driver, always that one; a taxi's back door on the kerb side)
  const side=o.pass?1:T.bike?(v.x<0?-1:1):jack?-1:(v.x>0.2?1:-1);
  const b=boardMake(c,m,{side,jack,pass:o.pass,rear:o.pass,done:o.done});boardFrom(b,p.x,p.y,p.z,p.h);
  m.g.visible=true;p.board=b;p.vy=0;}
function boardOut(c=player.car,o={}){const p=player,T=c.T,pos=c.obj.position,co=Math.cos(c.h),s=Math.sin(c.h),out=T.hw+(T.bike?0.35:0.5);
  let side=1;if(!o.pass)for(const sd of [-1,1]){const x=pos.x+sd*co*(out+0.3),z=pos.z-sd*s*(out+0.3);  // the driver's side unless something's there
    if(!gatherBoxes(x,z).some(b=>boxNear(b,x,z,0.4))){side=sd;break;}}
  if(!o.pass){c.v=c.vl=c.wy=0;c.steer=c.wsteer=0;c.sy=c.svy=c.pa=c.pw=0;c.brk=c.rev=false;c.ign=0;c.rig.position.y=0;c.rig.rotation.set(0,0,0);
    c.src='free';freeCars.push(c);p.car=null;}
  const m=p.man;m.g.visible=true;const b=boardMake(c,m,{out:true,side,pass:o.pass,rear:o.pass,done:o.done});p.board=b;bStep(b,0);
  if(!T.bike&&!b.D)carThud(0.05);}
function boardStep(dt){const p=player,b=p.board;bStep(b,dt);if(p.board!==b)return;
  b.g.getWorldPosition(_bdV);p.x=_bdV.x;p.z=_bdV.z;p.y=b.c.obj.position.y;}

/* the phases */
// u 0: standing at its side (heading h0, limbs L0), 1: in the seat
function boardPose(b,u){const c=b.c,S=b.S,P=S.P,m=b.m,g=b.g,bike=c.T.bike,PI=Math.PI;
  const turn=bdS(u/0.35),s=bdS((u-0.15)/0.85),legW=bdS((u-(bike?0.45:0.4))/0.6),armW=bdS(u/0.6),arc=Math.sin(PI*s);
  const sx=bike?0:b.side*Math.abs(S.x);  // (from the passenger's side you sit in the passenger seat, then slide across)
  g.position.set(lerp(b.dx,sx,s),lerp(0,S.y,s)+(bike?0.12*arc:0),lerp(S.door,S.z,s));g.scale.setScalar(lerp(1,S.s,s));
  g.rotation.set(-P.lean*s-(bike?0.15:0.5)*arc,b.h0*(1-turn),0);  // (ducking under the roof on the way in)
  const tg=[[P.leg,P.knee],[P.leg,P.knee],[P.arm,P.elbow],[P.arm,P.elbow]];
  [m.legL,m.legR,m.armL,m.armR].forEach((L,i)=>{const w=i<2?legW:armW;L.rotation.x=lerp(b.L0[i][0],tg[i][0],w);L.low.rotation.x=lerp(b.L0[i][1],tg[i][1],w);L.rotation.z=0;});
  if(bike){const L=b.side<0?m.legR:m.legL,j=b.side<0?1:0;  // the leg nearer the bike swings up and over the seat
    L.rotation.x=lerp(b.L0[j][0],P.leg,s)+0.9*arc;L.low.rotation.x=lerp(b.L0[j][1],P.knee,s)-1.3*arc;L.rotation.z=-b.side*1.1*arc;
    c.obj.rotation.z=lerp(b.z0??BIKE_STAND,0,bdS((u-0.4)/0.6));}}  // (and the bike comes up off its stand)
const seated=b=>{const P=b.S.P;b.m.armL.rotation.z=b.m.armR.rotation.z=0;b.g.position.set(b.c.T.bike?0:b.S.x,b.S.y,b.S.z);b.g.scale.setScalar(b.S.s);b.g.rotation.set(-P.lean,0,0);setPose(b.m,P.leg,P.knee,P.arm,P.elbow);};
// one phase's pose; u runs 0 -> 1 getting in (backwards getting out), f is how far through the phase it is
function boardPhase(b,u,f){const c=b.c,m=b.m,g=b.g,S=b.S,P=S.P,PI=Math.PI;
  if(b.ph==='sit')return boardPose(b,u);
  if(b.ph==='lift'){  // a bike that's down: face it, crouch, take the bars and the seat, and heave it upright, rising with it
    const k=bdS(u/0.2),c1=bdS(u/0.3),rise=bdS((u-0.3)/0.7),bend=c1*(1-rise),z=lerp(b.z0,0,rise);
    c.obj.rotation.z=z;c.obj.position.y=b.gy+0.22*Math.abs(Math.sin(z));
    g.position.set(lerp(b.lx,b.dx,rise),-0.32*bend,S.door);g.scale.setScalar(1);g.rotation.set(-0.5*bend,b.h0+wrapA(b.side*PI/2-b.h0)*k,0);
    [m.legL,m.legR].forEach((L,i)=>{L.rotation.x=lerp(b.L0[i][0],0,k)+1.0*bend;L.low.rotation.x=lerp(b.L0[i][1],0,k)-1.8*bend;L.rotation.z=0;});
    [m.armL,m.armR].forEach((A,i)=>{A.rotation.x=lerp(b.L0[i+2][0],1.0,k)+0.5*bend;A.low.rotation.x=lerp(b.L0[i+2][1],0.4,k);});return;}
  if(b.ph==='dopen'){  // at the door: turn to the handle, pull it open stepping back a little (getting out: push it shut, turn away)
    const a=DOOR_A*bdS(u),px=b.dx+b.side*0.18*Math.sin(PI*u),[hx,hz]=doorHandle(b.D,a),hh=Math.atan2(-(hx-px),-(hz-S.door));
    const w=b.out?bdS(f/0.3)*(1-bdS((f-0.75)/0.25)):bdS(u/0.3),k=b.out?1:bdS(u/0.3);
    g.position.set(px,0,S.door);g.scale.setScalar(1);g.rotation.set(0,b.h0+wrapA(hh-b.h0)*w,0);
    const A=b.side<0?m.armR:m.armL,O=b.side<0?m.armL:m.armR,ia=b.side<0?3:2,io=b.side<0?2:3;
    [m.legL,m.legR].forEach((L,i)=>{L.rotation.x=lerp(b.L0[i][0],0,k);L.low.rotation.x=lerp(b.L0[i][1],0,k);L.rotation.z=0;});
    A.rotation.x=lerp(b.L0[ia][0],1.3,w);A.low.rotation.x=lerp(b.L0[ia][1],0.25,w);O.rotation.x=lerp(b.L0[io][0],0,k);O.low.rotation.x=lerp(b.L0[io][1],0.1,k);
    m.armL.rotation.z=m.armR.rotation.z=0;return;}
  if(b.ph==='dclose'){  // in the seat: reach out to the door and pull it shut (getting out: push it open)
    seated(b);g.position.x=b.side*Math.abs(S.x);const w=bdS(u/0.35)*(1-bdS((u-0.75)/0.25)),A=b.side<0?m.armL:m.armR;
    A.rotation.x=lerp(P.arm,0.9,w);A.low.rotation.x=lerp(P.elbow,0.2,w);A.rotation.z=b.side*0.6*w;return;}
  if(b.ph==='slide'){const x=Math.abs(S.x);seated(b);g.position.x=lerp(x,-x,bdS(u));g.position.y+=0.06*Math.sin(PI*u);return;}
  if(b.ph==='kick'){seated(b);m.legL.rotation.x=P.leg-0.8*Math.sin(PI*u);m.legL.low.rotation.x=P.knee+0.7*Math.sin(PI*u);  // the left foot flicks the stand
    if(!b.kicked&&f>0.5){b.kicked=true;carThud(0.03);}return;}
  if(b.ph==='helmet'){  // picked up off the seat (b.hs), in front of the chest, up over the head and down onto it, both hands on it
    // (b.hs: it's on the seat to begin with, or goes back there: you turn to the bike, bend, pick it up or put it down, turn back)
    const hs=b.hs,pk=hs?bdS(u/0.3):1,v=hs?clamp((u-0.3)/0.7,0,1):u,r=bdS(v/0.4),l=bdS((v-0.4)/0.35),dn=bdS((v-0.75)/0.25),reach=hs?Math.sin(PI*pk):0;
    const hd=b.h0+(hs?wrapA(b.side*PI/2-b.h0)*reach:0),q=hs?bdS((pk-0.5)/0.5):1;  // (q: off the seat once you've turned to it)
    g.position.set(b.dx,-0.18*reach,S.door);g.scale.setScalar(1);g.rotation.set(-0.3*reach,hd,0);
    const hy=lerp(lerp(-0.5,0.42,r),0,l),hz=lerp(-0.4,0,r);
    if(q<1){const [mx,my,mz]=helmMid(),[sx,sy,sz]=helmSeat(c.T),dx=sx-b.dx,dz=sz-S.door,c0=Math.cos(hd),s0=Math.sin(hd);  // (the seat in your frame)
      const tx=lerp(dx*c0-dz*s0,mx,q),ty=lerp(sy,my+hy,q),tz=lerp(dx*s0+dz*c0,mz+hz,q),hr=-hd*(1-q),cs=Math.cos(hr),sn=Math.sin(hr);
      _helmet.rotation.set(0,hr,0);_helmet.position.set(tx-(mx*cs+mz*sn),ty-my,tz-(-mx*sn+mz*cs));}  // (square to the bike as it lay on the seat, then to you)
    else{_helmet.rotation.set(0,0,0);_helmet.position.set(0,hy,hz);}
    [m.legL,m.legR].forEach((L,i)=>{L.rotation.x=lerp(b.L0[i][0],0,bdS(f*3))+0.5*reach;L.low.rotation.x=lerp(b.L0[i][1],0,bdS(f*3))-0.9*reach;L.rotation.z=0;});  // (a bob down to reach the seat)
    [m.armL,m.armR].forEach((A,i)=>{const a0=b.L0[i+2][0],e0=b.L0[i+2][1];A.rotation.x=lerp(lerp(a0,2.85,r),a0,dn)+1.0*reach;A.low.rotation.x=lerp(lerp(e0,0.3,r)+1.1*l,e0,dn)+0.2*reach;});return;}
  // taking it from someone: reach for the handle and yank; pull, leaning back and stepping out; on a bike, a shove
  const face=b.side*PI/2,O=b.ph==='open',k=O?bdS(f):1,w=b.ph==='pull'?Math.sin(PI*f):b.ph==='shove'?Math.sin(PI*Math.min(1,f*1.6)):0;
  g.position.set(b.dx+b.side*0.3*w,0,S.door);g.rotation.set(b.ph==='pull'?0.2*w:-0.15*w,lerp(b.h0,face,k),0);
  [m.legL,m.legR].forEach((L,i)=>{L.rotation.x=lerp(b.L0[i][0],i?0.25*w:-0.25*w,k);L.low.rotation.x=lerp(b.L0[i][1],-0.2*w,k);});
  [m.armL,m.armR].forEach((A,i)=>{A.rotation.x=lerp(b.L0[i+2][0],b.ph==='shove'?1.55:1.4-0.5*(b.ph==='pull'?bdS(f):0),k);A.low.rotation.x=lerp(b.L0[i+2][1],b.ph==='shove'?0.05+0.6*(1-w):0.25,k);});
  if(b.ph==='pull')jackPuppet(b,f);
  if(b.ph==='shove'&&f>0.3&&!b.thrown){b.thrown=true;const r=c.rig.localToWorld(_bdV.set(0,0,S.door));
    if(c.rider){c.rider=false;c.rig.children[0].geometry=carGeo(c.type,c.col)[0];}c.drvOut=false;jackThrow(b,-b.side,r.x,r.z);}}  // (shoved off the far side)
// how far the door is open in this phase (u as boardPhase's)
function doorAt(b,u,f){const A=DOOR_A;switch(b.ph){case 'dopen':return A*bdS(u);case 'open':return A*bdS((f-0.35)/0.45);case 'pull':case 'sit':return A;
  case 'dclose':{const t=clamp((u-0.35)/0.45,0,1);return A*(1-t*t);}default:return 0;}}  // (pulled shut: faster and faster)
const doorSnd=(b,s)=>{const q=b.c.obj.position,d=Math.hypot(q.x-camera.position.x,q.z-camera.position.z);if(d<40)carThud(s*(b.npc?1-d/40:1));};
// entering phase b.ph
function phaseIn(b){const c=b.c;b.t=0;b.kicked=false;
  if(b.D&&(b.ph==='dopen'&&!b.out||b.ph==='dclose'&&b.out))doorSnd(b,0.045);  // (the latch clicks open)
  if(b.out&&b.ph==='sit'){b.h0=Math.atan2(-b.side,0);b.L0=STAND_L();}else{b.h0=wrapA(b.g.rotation.y);b.L0=limbs(b.m);}
  if(b.ph==='helmet'&&!b.npc){rideOn(c);b.g=b.m.g;  // (your helmet: rideOn puts it on your model; it's posed by 'helmet')
    b.hs=b.out||c.helm!==false&&!b.jack;if(b.hs)c.helm=false;}  // (it's on the seat, or goes back there: from your hands on the seat)
  if(b.npc&&c.T.bike&&b.ph==='sit'&&!b.out)c.helm=false;  // (they ride off with their own)
  if(b.ph==='open')carThud(0.08);  // (the door is yanked open)
  if(b.ph==='pull')c.jackD=false;  // (the baked-in driver goes: the stand-in takes over)
  if(b.ph==='sit'&&!b.out&&!c.T.bike&&!b.D&&b.seq[b.k-1]!=='pull'&&!b.npc)carThud(0.05);}  // (the door opens: a car without opening doors)
// one step of a boarding; it ends by calling boardDone
function bStep(b,dt){const c=b.c,m=b.m,g=b.g;b.t+=dt;
  if(b.ph==='walk'){const [tx,tz]=b.pts[b.i],dx=tx-g.position.x,dz=tz-g.position.z,d=Math.hypot(dx,dz),v=b.jack?BOARD_RUN:BOARD_WALK,st=v*dt;  // (to take it from someone: running)
    if(d>0.02)b.h+=wrapA(Math.atan2(-dx,-dz)-b.h)*(1-Math.exp(-dt*14));
    if(d<=st){g.position.x=tx;g.position.z=tz;b.i++;}else{g.position.x+=dx/d*st;g.position.z+=dz/d*st;}
    g.position.y=0;g.rotation.set(0,b.h,0);animPerson(m,v,dt);
    if(b.i>=b.pts.length){b.ph=b.seq[++b.k];phaseIn(b);}return;}
  const D=BOARD_T[b.ph==='sit'&&c.T.bike?'mount':b.ph],f=Math.min(1,b.t/D),rev=b.out&&b.ph!=='open'&&b.ph!=='pull'&&b.ph!=='shove';
  boardPhase(b,rev?1-f:f,f);
  if(b.D)setDoor(c,b.D,doorAt(b,rev?1-f:f,f));
  if(f<1)return;
  if(b.D&&(b.ph==='dclose'&&!b.out||b.ph==='dopen'&&b.out))doorSnd(b,0.13);  // (it shuts)
  if(b.ph==='pull'){const q=b.jack.p.man.g.position;jackThrow(b,b.side,q.x,q.z);}
  if(b.ph==='lift'){c.obj.rotation.z=0;c.obj.position.y=b.gy;b.z0=0;c.rig.add(g);scene.remove(b.F);b.F=null;}
  if(b.k+1>=b.seq.length)return boardDone(b);
  b.ph=b.seq[++b.k];phaseIn(b);boardPhase(b,b.out?1:0,0);}
// the driver being dragged out: from the seat (f 0) to beside the door, behind you (f 1), in the car's frame, flailing
function jackPuppet(b,f){const c=b.c,q=b.jack.p,g=q.man.g,S=b.S,P=S.P,s=bdS(f);
  _bdV.set(lerp(S.x,b.side*(c.T.hw+1),s),lerp(S.y,0,s)+0.25*Math.sin(Math.PI*s),lerp(S.z,S.door+0.9,s));c.rig.localToWorld(_bdV);
  g.visible=true;g.position.copy(_bdV);g.scale.setScalar(lerp(S.s,1,s));g.rotation.order='YXZ';g.rotation.set(lerp(-P.lean,0.3,s),c.h+b.side*Math.PI/2*s,0);
  setPose(q.man,lerp(P.leg,0.4,s),lerp(P.knee,-0.6,s),lerp(P.arm,2.3,s)+0.35*Math.sin(f*24),lerp(P.elbow,0.5,s));}
// ...thrown down along dir (+1: the car's right, -1 its left), facing back; up again, they shout at you and go
function jackThrow(b,dir,x,z){const c=b.c,q=b.jack.p,g=q.man.g,s=Math.sin(c.h),co=Math.cos(c.h),ox=dir*co,oz=-dir*s;
  q.held=false;g.visible=true;g.scale.setScalar(1);g.rotation.order='YXZ';const you=()=>[player.x,player.z];
  q.fall={t:0,x,z,vx:ox*2.3+s*0.5,vz:oz*2.3+co*0.5,vy:2,y:0,h:c.h+dir*Math.PI/2,ang:0,lie:0.9+R0()*1.2,fw:false,
    after:(q,f)=>{fwStart(q,f.x,f.z,[{wait:0.3+R0()*0.4,look:you},{wait:2+R0()*1.5,look:you,pose:'angry'}]);fwRejoin(q,R0()<0.5?2.8:1.4);}};
  crashEvent(x,z,5);}  // (people nearby stop and stare)
function boardDone(b){const c=b.c,m=b.m;m.legL.rotation.z=m.legR.rotation.z=m.armL.rotation.z=m.armR.rotation.z=0;if(b.D)setDoor(c,null,0);
  if(b.npc){NPCB.splice(NPCB.indexOf(b),1);c.npcB=null;npcSync(b);c.rig.remove(b.g);
    const p=b.p;p.held=false;m.g.scale.setScalar(1);m.g.rotation.set(0,m.g.rotation.y,0);
    if(b.out){if(p.fw){p.fw.x=m.g.position.x;p.fw.z=m.g.position.z;p.fw.h=m.g.rotation.y;}standPose(m);}else m.g.visible=false;
    if(!c.T.bike&&!b.D&&Math.hypot(c.obj.position.x-camera.position.x,c.obj.position.z-camera.position.z)<40)carThud(0.06);  // (the door shuts)
    if(b.done)b.done();return;}
  const p=player;p.board=null;
  if(b.pass&&!b.out){scene.add(m.g);m.g.visible=false;m.g.scale.setScalar(1);m.g.rotation.set(0,0,0);standPose(m);if(!b.D)carThud(0.12);if(b.done)b.done();return;}
  if(!b.out){detach(c);p.car=c;p.myCar=c;cam.lastLook=0;
    if(c.T.bike){rideOn(c);c.obj.rotation.z=0;c.svy=(c.svy||0)-0.4;}
    else{carGeo(c.type,c.col,false,false,'e');carDriveOn(c);c.svy=(c.svy||0)-1.1;if(!b.D)carThud(0.12);}  // (the door shuts and the car dips under you)
    c.jackD=false;c.wreck=false;c.drvOut=false;if(!c.eng)c.ign=c.T.bike?0.4:0.6+R0()*0.4;  // (then the engine starts: js/damage.js)
    p.x=c.obj.position.x;p.z=c.obj.position.z;p.y=c.obj.position.y;return;}
  m.g.getWorldPosition(_bdV);p.h=c.h+b.h0;
  if(c.T.bike){rideOff(c);c.helm=true;}else{if(c.drv)carDriveOff(c);else{scene.add(m.g);m.g.scale.setScalar(1);m.g.rotation.set(0,0,0);standPose(m);}if(!b.D)carThud(0.12);}
  p.x=_bdV.x;p.z=_bdV.z;p.y=groundY(p.x,p.z,c.obj.position.y);p.vy=0;m.g.visible=true;m.g.position.set(p.x,p.y,p.z);m.g.rotation.set(0,p.h,0);
  if(b.done)b.done();}

/* other people */
const NPCB=[];
// pedestrian p gets into car c from where they stand (out: climbs out of the driver's seat instead), then done()
function npcBoard(p,c,out,done){const b=boardMake(c,p.man,{out,side:-1,npc:true,done});b.p=p;
  if(!out){const g=p.man.g;boardFrom(b,g.position.x,g.position.y,g.position.z,g.rotation.y);}
  p.held=true;p.man.g.visible=true;c.npcB=b;NPCB.push(b);if(p.fw)p.fw.q.splice(p.fw.i,0,{until:()=>!p.held,max:30});
  if(out)bStep(b,0);npcSync(b);return b;}
function npcSync(b){(b.F||b.c.obj).updateMatrixWorld(true);b.g.matrixWorld.decompose(b.m.g.position,b.m.g.quaternion,b.m.g.scale);}
// your helmet after a fall (player.helmBike: the bike it's from): you keep it on until you get back on a bike; go off
// in a car, indoors or on a ride, or walk well away, and it's back on that bike's seat
function helmWorn(){const c=player.helmBike;if(!c||player.board||player.fall)return;
  const away=player.car?!player.car.T.bike:player.inside||player.bus||player.train||player.taxi||player.plane||player.ship||player.wheel||player.deck||Math.hypot(player.x-c.obj.position.x,player.z-c.obj.position.z)>40;
  if(player.car&&player.car.T.bike){if(player.car!==c)c.helm=true;player.helmBike=null;return;}  // (riding again: it's your riding helmet)
  if(away){if(_helmet&&_helmet.parent)_helmet.parent.remove(_helmet);c.helm=true;player.helmBike=null;}}
function updateNpcBoards(dt){helmWorn();
  for(const b of [...NPCB]){if(!b.c.obj.parent||!peds.includes(b.p)){NPCB.splice(NPCB.indexOf(b),1);b.c.npcB=null;b.p.held=false;b.g.parent&&b.g.parent.remove(b.g);if(b.D)setDoor(b.c,null,0);if(b.F)scene.remove(b.F);continue;}  // (its block went)
    bStep(b,dt);if(NPCB.includes(b))npcSync(b);}}
// now and then someone walks up to a car parked nearby (one you can see), gets in and pulls out into the traffic
let departT=10;
function updateDepartures(dt){if((departT-=dt)>0)return;departT=15+R0()*20;
  if(!playing()||player.inside||player.deck)return;const cp=camera.position,cands=[],vx=-camera.matrixWorld.elements[8],vz=-camera.matrixWorld.elements[10];
  for(const ch of chunks.values())for(const c of ch.parked){const q=c.obj.position,d=Math.hypot(q.x-cp.x,q.z-cp.z);
    if(d<12||d>70||c.type==='bus'||c.npcB)continue;
    if(((q.x-cp.x)*vx+(q.z-cp.z)*vz)/d<0.5)continue;  // (roughly ahead of you)
    if(laneFit(c,-2.8))cands.push(c);}
  if(!cands.length)return;const c=cands[Math.floor(R0()*cands.length)];if(!canBoard(c))return;
  let p=null,bd=30;for(const q of peds){if(!onLoop(q)||q.react||q.stare||q.held)continue;const o=q.man.g.position,d=Math.hypot(o.x-c.obj.position.x,o.z-c.obj.position.z);if(d<bd){bd=d;p=q;}}
  if(!p)return;
  detach(c);c.src='free';freeCars.push(c);const R={wait:true,t:performance.now()};c.npcB=R;  // (theirs from now on)
  const o=p.man.g.position;fwStart(p,o.x,o.z,[{to:carPt(c,c.T.hw+0.8,0),v:p.base||1.4},{call:p=>{
    if(c.npcB!==R||c.src!=='free'||!c.obj.parent){fwRejoin(p);return;}c.npcB=null;  // (somebody took it meanwhile, or it's gone)
    npcBoard(p,c,false,()=>{freeCars.splice(freeCars.indexOf(c),1);c.src='traffic';traffic.push(c);c.drvOut=false;
      if(c.T.bike){c.rider=true;c.rig.children[0].geometry=carGeo(c.type,c.col,false,true)[0];c.obj.rotation.z=0;}
      c.cruise=8+R0()*4;crashRecover(c,-2.8);p.fw=null;p.ok=false;p.man.g.visible=false;});}}]);}  // (off it goes, easing out from the kerb)

/* bailing out */
// E at speed: you dive out of the door (a bike: you jump off sideways) and tumble along the road; the car rolls on
function bailOut(){const p=player,c=p.car,T=c.T,s=Math.sin(c.h),co=Math.cos(c.h),[vx,vz,w]=crashVel(c),lx=-co,lz=s;c.ign=0;
  if(T.bike){c.throwQ={vx:vx*0.8+lx*2.5,vz:vz*0.8+lz*2.5};bikeThrowPlayer(c);return;}  // (js/bikefall.js: the bike falls over)
  const D=T._drv,[x,z]=carPt(c,-(T.hw+0.2),D.ride.hz),y=c.obj.position.y;
  c.steer=c.wsteer=0;c.sy=c.svy=c.pa=c.pw=0;c.brk=c.rev=false;c.rig.position.y=0;c.rig.rotation.set(0,0,0);carDriveOff(c);
  c.src='free';freeCars.push(c);p.car=null;crashSetVel(c,vx,vz,w*0.5);c.knock.coast=true;  // (nobody at the wheel: js/crash.js)
  const f=riderFall(x,z,vx+lx*3/0.85,vz+lz*3/0.85);f.hy=0.85;f.vy=2;f.lie=1.2;f.you=true;p.fall=f;p.x=x;p.z=z;p.y=y;
  const m=p.man;m.g.visible=true;m.g.rotation.order='YXZ';cam.shake=Math.max(cam.shake||0,0.6);carThud(0.1);crashEvent(x,z,5);}

/* a foot down */
// on your bike, standing still: the left foot goes down to the road and the bike leans onto it (from drive(); c.foot 0..1)
function bikeFoot(c,dt,th){const want=Math.abs(c.v)<FOOT_V&&th<=0?1:0;c.foot=(c.foot||0)+(want-(c.foot||0))*(1-Math.exp(-dt*(want?7:12)));
  const w=c.foot,P=riderPose(c.T),L=player.man.legL;
  if(w<0.002){if(L.rotation.z){L.rotation.x=P.leg;L.low.rotation.x=P.knee;L.rotation.z=0;}return;}
  L.rotation.x=lerp(P.leg,0.15,w);L.low.rotation.x=lerp(P.knee,-0.1,w);L.rotation.z=-0.32*w;}
export {BOARD_WALK,BOARD_RUN,BAIL_V,FOOT_V,BOARD_T,_bdV,bdS,STAND_L,npcBusy,canBoard,boardSeat,limbs,bikeDown,
  boardMake,boardFrom,boardIn,boardOut,boardStep,boardPose,seated,boardPhase,doorAt,doorSnd,phaseIn,bStep,jackPuppet,
  jackThrow,boardDone,NPCB,npcBoard,npcSync,helmWorn,updateNpcBoards,departT,updateDepartures,bailOut,bikeFoot};

/* ---------- kinds of people ---------- */
import * as THREE from 'three';
import {HAIRS,PANTS,R0,pick} from './util.js';
import {scene} from './renderer.js';
import {GB} from './geometry.js';
import {groundY} from './world.js';
import {FA,MAXKIDS,MAXP,animPerson,crowdMat,makePed,peds} from './people.js';
import {night} from './index.js';  // (files loaded later: index.js runs every module in order)
// The pavement crowd (js/people.js) isn't all the same any more. When a person is made (addPed), pedKind picks:
//  - a jogger (PK_MIX.jog): sportswear, running pace (m.jog makes animPerson run even at jogging speed); never waits
//    for a bus;
//  - an older person (PK_MIX.old): grey or white hair, muted clothes, a slow walk and a walking stick in the right
//    hand (STICKS: one instanced mesh for every stick, from the hand drawCrowd records in m.handR);
//  - a parent with a child (PK_MIX.kid): the child (p.kid, a smaller person: m.g.scale) walks at their side, kept
//    beside them every frame (kindStep), so wherever the parent goes (a crossing, a bus, a crash scene) the child
//    goes too; children are home at night (not drawn);
//  - someone walking their dog (PK_MIX.dog; see dogs below);
//  - anyone else walks as before.
// Children are drawn in the same instanced crowd (CROWD holds MAXP + PK_KIDS), but they're not in `peds`: nothing
// else moves them. A parent is never borrowed for another part (a crash's driver, a ship's passenger: pedBusy).
const PK_MIX={jog:0.09,old:0.12,kid:0.12},PK_KIDS=MAXKIDS;
const SPORT_TOPS=[0x9be03a,0xff7a1e,0xff4fa0,0x2fc8e0,0xf5e04a,0xffffff,0xe8483c],SPORT_PANTS=[0x1d2026,0x2b2f36,0x2d3a55,0x3a3a3a];
const OLD_TOPS=[0x6b5a45,0x5a6b7a,0x8a6a8a,0x4a5a3a,0xb0a890,0x7a3a3a,0x3f4f6b],OLD_HAIR=[0xb8b8b8,0xd8d8d8,0x9a9a9a,0xeeeeee];
const KID_TOPS=[0xff4f4f,0x3fa9f5,0xffd23a,0x7cdc5a,0xff8ad0,0xa070ff,0xff9a2e];
function pedKind(p){const q=R0(),m=p.man,C=m.col;let a=0;
  if(q<(a+=PK_MIX.jog)){p.kind='jog';m.jog=true;C[0].setHex(pick(SPORT_TOPS,R0));C[1].setHex(pick(SPORT_PANTS,R0));}
  else if(q<(a+=PK_MIX.old)){p.kind='old';m.stick=true;C[0].setHex(pick(OLD_TOPS,R0));C[3].setHex(pick(OLD_HAIR,R0));}
  else if(q<(a+=PK_MIX.kid)&&peds.filter(o=>o.kid).length<PK_KIDS){p.kind='parent';
    const k=makePed(pick(KID_TOPS,R0),pick(PANTS,R0),C[2].getHex(),R0()<0.7?C[3].getHex():pick(HAIRS,R0));  // (their own skin, often their hair)
    k.g.scale.setScalar(0.58+R0()*0.12);p.kid={man:k,side:R0()<0.5?-1:1};}
  else if(q<(a+=PK_MIX.dog)&&peds.filter(o=>o.dog).length<DOG_MAX)dogMake(p);  // (js/pedkinds.js: dogs, below)
  else p.kind='walk';}
// a person's walking pace for their kind (spawnPed sets it each time they're placed)
function kindBase(p){return p.kind==='jog'?2.9+R0()*0.8:p.kind==='old'?0.72+R0()*0.22:p.kind==='parent'?0.95+R0()*0.25:1.1+R0()*0.6;}
// busy with a child: not to be borrowed for anything else (js/reactions.js, js/cruise.js)
const pedBusy=q=>!!(q.kid||q.dog);
// after a person has moved this frame (spd: how fast they walked): the child beside them, the stick-holding arm
function kindStep(p,spd,dt){const m=p.man;
  if(m.stick){m.armR.rotation.x=0.32+Math.sin(m.phase)*0.12;m.armR.low.rotation.x=0.45;}  // (the stick goes forward with each step)
  if(p.dog)dogStep(p,spd,dt);
  const K=p.kid;if(!K)return;const k=K.man,g=m.g,h=g.rotation.y,s=k.g.scale.x;
  k.g.visible=g.visible&&night<0.6;if(!k.g.visible)return;
  const rx=Math.cos(h),rz=-Math.sin(h),o=0.62*K.side;  // (at the parent's right or left)
  const x=g.position.x+rx*o,z=g.position.z+rz*o;k.g.position.set(x,groundY(x,z),z);k.g.rotation.y=h;
  animPerson(k,spd/s,dt);  // (its short legs step faster: animPerson's stride is for a grown-up)
  // the hand nearest the parent reaches up to hold theirs
  const A=K.side>0?k.armL:k.armR;A.rotation.x=0.25;A.low.rotation.x=0.2;}
// every child to draw with the crowd
function kidList(out){for(const p of peds)if(p.kid&&p.kid.man.g.visible&&p.ok)out.push(p.kid);return out;}
// the walking sticks: a thin dark rod from each stick-holder's right hand down to the ground just ahead
const STICKS=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018,0.022,1,5).translate(0,0.5,0),new THREE.MeshLambertMaterial({color:0x4a3322}),MAXP);
STICKS.count=0;STICKS.castShadow=true;STICKS.frustumCulled=false;scene.add(STICKS);
const _sk=new THREE.Vector3(),_sk2=new THREE.Vector3(),_skq=new THREE.Quaternion(),_skm=new THREE.Matrix4(),_skU=new THREE.Vector3(0,1,0),_skS=new THREE.Vector3();
function drawSticks(){let n=0;
  for(const p of peds){const m=p.man;if(!m.stick||!m.g.visible||!m.handR||p.fall)continue;
    _sk.set(0,-(FA+0.12),0).applyMatrix4(m.handR);const h=m.g.rotation.y,fx=-Math.sin(h),fz=-Math.cos(h);
    _sk2.set(_sk.x+fx*0.22,m.g.position.y,_sk.z+fz*0.22);const d=_sk.clone().sub(_sk2),L=d.length();
    _skq.setFromUnitVectors(_skU,d.normalize());_skm.compose(_sk2,_skq,_skS.set(1,L,1));STICKS.setMatrixAt(n++,_skm);}
  STICKS.count=n;STICKS.instanceMatrix.needsUpdate=true;}

/* ---------- dogs ---------- */
// A dog walker (PK_MIX.dog) has a dog (p.dog) trotting a little ahead on their right, wandering from side to side now
// and then, on a lead from their right hand. The dog is its own instanced model: DOG_B the body (torso, neck, head,
// snout, ears, tail; white, tinted per dog: DOG_COLS; nose and eyes stay dark), DOG_L the legs (four per dog,
// swinging in diagonal pairs: a trot), DOG_LEASH the leads: 3 draw calls for every dog. Sizes vary (D.s).
const DOG_MAX=16,DOG_COLS=[0x8a5a2b,0x1d1d1d,0xf2efe6,0xd9a54a,0x8a8a8a,0x5a3a22,0xc8b090],DOG_LEG=0.3,DOG_HIP=[[-0.08,-0.24],[0.08,-0.24],[-0.08,0.24],[0.08,0.24]];
PK_MIX.dog=0.1;
const DOG_B=(()=>{const B=new GB(),W=0xffffff;
  B.blob(0,DOG_LEG-0.02,0,0.27,0.29,0.72,W,{seg:8,rings:5,n:2.4});  // the body
  B.tube(0,0.42,-0.26,0,0.58,-0.36,0.085,0.075,W,6);B.blob(0,0.5,-0.44,0.22,0.22,0.26,W,{seg:8,rings:4});  // neck, head
  B.blob(0,0.5,-0.6,0.12,0.11,0.17,W,{seg:6,rings:3});B.blob(0,0.535,-0.685,0.05,0.045,0.04,0x1a1a1a,{seg:5,rings:3,dark:1});  // snout, nose
  for(const s of [-1,1]){B.blob(s*0.075,0.66,-0.42,0.07,0.13,0.05,W,{seg:5,rings:3});B.blob(s*0.055,0.6,-0.545,0.035,0.035,0.02,0x1a1a1a,{seg:4,rings:2,dark:1});}  // ears, eyes
  B.tube(0,0.48,0.33,0,0.64,0.5,0.04,0.018,W,5);  // the tail
  B.cyl(0,0.47,-0.31,0.09,0.04,0xc8322b,8);  // the collar (red)
  const m=new THREE.InstancedMesh(B.build(),crowdMat,DOG_MAX);m.setColorAt(0,new THREE.Color());m.count=0;m.castShadow=true;m.frustumCulled=false;scene.add(m);return m;})();
const DOG_L=(()=>{const B=new GB();B.tube(0,-DOG_LEG,0,0,0,0,0.035,0.05,0xffffff,5);B.blob(0,-DOG_LEG-0.02,-0.02,0.08,0.05,0.1,0xffffff,{seg:5,rings:2});
  const m=new THREE.InstancedMesh(B.build(),crowdMat,DOG_MAX*4);m.setColorAt(0,new THREE.Color());m.count=0;m.castShadow=true;m.frustumCulled=false;scene.add(m);return m;})();
const DOG_LEASH=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012,0.012,1,4).translate(0,0.5,0),new THREE.MeshLambertMaterial({color:0x2b2f36}),DOG_MAX);
DOG_LEASH.count=0;DOG_LEASH.frustumCulled=false;scene.add(DOG_LEASH);
function dogMake(p){p.kind='dog';p.dog={s:0.75+R0()*0.55,col:new THREE.Color(pick(DOG_COLS,R0)),x:null,z:0,h:0,ph:0,v:0,wt:0,wx:0,wa:0};p.man.leash=true;}
function dogStep(p,spd,dt){const D=p.dog,g=p.man.g,h=g.rotation.y,fx=-Math.sin(h),fz=-Math.cos(h),rx=-fz,rz=fx;
  D.wt-=dt;if(D.wt<=0){D.wt=1.5+R0()*4;D.wx=(R0()-0.5)*0.9;D.wa=(R0()-0.35)*0.7;}  // (now and then it wanders off a little, or lags to sniff)
  const tx=g.position.x+fx*(1.15+D.wa)+rx*(0.55+D.wx),tz=g.position.z+fz*(1.15+D.wa)+rz*(0.55+D.wx);
  if(D.x===null||Math.hypot(tx-D.x,tz-D.z)>4){D.x=tx;D.z=tz;D.h=h;}  // (placed again, or carried somewhere: start beside them)
  const dx=tx-D.x,dz=tz-D.z,d=Math.hypot(dx,dz),v=d>0.06?Math.min(d*3.2,spd+2.2):0;
  if(v>0){D.x+=dx/d*v*dt;D.z+=dz/d*v*dt;let a=Math.atan2(-dx,-dz)-D.h;a=Math.atan2(Math.sin(a),Math.cos(a));D.h+=a*Math.min(1,dt*7);}
  D.v=v;D.ph+=dt*v*Math.PI/(0.36*D.s);
  p.man.armR.rotation.x=0.4;p.man.armR.low.rotation.x=0.35;}  // (the hand holding the lead, out a little)
const _dm=new THREE.Matrix4(),_dl=new THREE.Matrix4(),_dq=new THREE.Quaternion(),_dp=new THREE.Vector3(),_ds=new THREE.Vector3(),_dY=new THREE.Vector3(0,1,0),_dc=new THREE.Vector3(),_dh=new THREE.Vector3();
function drawDogs(){let n=0,l=0,e=0;
  for(const p of peds){const D=p.dog;if(!D||!p.ok||!p.man.g.visible||D.x===null)continue;
    const y=groundY(D.x,D.z);_dq.setFromAxisAngle(_dY,D.h);_dm.compose(_dp.set(D.x,y,D.z),_dq,_ds.setScalar(D.s));DOG_B.setMatrixAt(n,_dm);DOG_B.setColorAt(n,D.col);n++;
    const sw=0.5*Math.min(1,D.v/1.2);DOG_HIP.forEach(([hx,hz],i)=>{const a=Math.sin(D.ph+((i===0||i===3)?0:Math.PI))*sw;  // (diagonal pairs swing together)
      _dl.makeRotationX(a).setPosition(hx,DOG_LEG,hz).premultiply(_dm);DOG_L.setMatrixAt(l,_dl);DOG_L.setColorAt(l,D.col);l++;});
    // the lead: from the owner's right hand to the collar
    if(p.man.handR){_dh.set(0,-(FA+0.12),0).applyMatrix4(p.man.handR);_dc.set(0,0.49,-0.31).applyMatrix4(_dm);const d=_dh.clone().sub(_dc),L=d.length();
      _dq.setFromUnitVectors(_dY,d.normalize());_dl.compose(_dc,_dq,_ds.set(1,L,1));DOG_LEASH.setMatrixAt(e++,_dl);}}
  DOG_B.count=n;DOG_L.count=l;DOG_LEASH.count=e;
  for(const m of [DOG_B,DOG_L,DOG_LEASH]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}}
export {PK_MIX,PK_KIDS,SPORT_TOPS,SPORT_PANTS,OLD_TOPS,OLD_HAIR,KID_TOPS,pedKind,kindBase,pedBusy,kindStep,kidList,
  STICKS,_sk,_sk2,_skq,_skm,_skU,_skS,drawSticks,DOG_MAX,DOG_COLS,DOG_LEG,DOG_HIP,DOG_B,DOG_L,DOG_LEASH,dogMake,
  dogStep,_dm,_dl,_dq,_dp,_ds,_dY,_dc,_dh,drawDogs};

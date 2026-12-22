/* Seated poses for the detailed skeletons. Positions are in metres,
   facing -Z. Never move the actor's navigation or collision transform. */
import * as THREE from 'three';
import {clamp} from './util.js';
import {restHand} from './grips.js';

const down=new THREE.Vector3(0,-1,0),axis=new THREE.Vector3(),pole=new THREE.Vector3();
const shin=new THREE.Vector3(),knee=new THREE.Vector3(),hand=new THREE.Vector3();
const lower=new THREE.Quaternion(),undo=new THREE.Quaternion(),boot=new THREE.Quaternion();
const across=new THREE.Vector3(1,0,0),sides=[-1,1];

// The shortest rotation of the thigh brings the knee forward. A small
// outward bias lets riders straddle the tank. Cancel both joint rotations
// at the ankle so a shoe can rest flat even with the shin tilted.
function bend(b,s,x,y,z,spread,pitch=0,toe=0){
  const side=s<0?'L':'R',leg=b['leg'+side],joint=b['knee'+side],ankle=b['ankle'+side];
  const a=joint.position.length(),d=ankle.position.length();
  axis.set(s*x-leg.position.x,y,z);
  const length=clamp(axis.length(),Math.abs(a-d)+.001,a+d-.001);
  axis.normalize();
  pole.set(s*spread,.72,-1);
  pole.addScaledVector(axis,-axis.dot(pole)).normalize();
  const along=(a*a-d*d+length*length)/(2*length);
  knee.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  shin.copy(axis).multiplyScalar(length).sub(knee);
  lower.setFromUnitVectors(down,shin.normalize());
  leg.quaternion.setFromUnitVectors(down,axis.copy(knee).normalize());
  joint.quaternion.copy(leg.quaternion).invert().multiply(lower);
  leg.quaternion.premultiply(undo);
  boot.setFromAxisAngle(across,pitch);
  ankle.quaternion.copy(lower).invert().multiply(boot);
  ankle.rotateY(-s*toe);
}

// The game places a seated character's origin .74 m below the cushion.
// Account for each person's scale independently of the furniture.
function chairPose(model,height,base=.74,lounge=0){
  const {bones:b,root}=model,scale=root.scale.y;
  const style=model.street?.look?.motion;
  const side=style?.side??1,stance=style?.stance??.072;
  model.seatFloor=base-(lounge?0:height);
  model.lounging=!!lounge;
  const lean=lounge?-.52:.055+.15*(style?.elbow??.4);
  b.chest.rotation.x=-lean;
  b.neck.rotation.x=lean*.75;
  // The lounge seat is registered partway down the mattress. Sit back
  // against the raised end and extend the heels along the fabric.
  const back=lounge?(lounge+.262)/root.scale.z:-(height>.48 ? .085 : .052);
  b.hips.position.set(0,base/scale-.75,back);
  undo.identity();
  for(const s of sides){
    const stagger=s*side;
    if(lounge){
      const pitch=.91;
      bend(b,s,.125,.079*Math.cos(pitch)+.065*Math.sin(pitch)-.085,-.741+stagger*.009,.08,pitch,.08);
    }else{
      const drop=height/scale+.011;
      const reach=Math.min(.425+stagger*stance*.74,Math.sqrt(Math.max(.022,.75**2-drop*drop)));
      bend(b,s,.075+stance,-drop,-reach,stance,0,.12);
    }
    hand.copy(knee).multiplyScalar((lounge ? .38 : .61)+stagger*.055);
    hand.x+=s*.084;
    hand.y+=.84+.111;
    hand.add(b.hips.position);
    restHand(b,s,hand,Math.atan2(knee.y,-knee.z));
  }
}

// Deck or peg top, ankle depth, foot spacing and knee spread.
const bikes={
  scooter:[.32,-.123,.118,.12],
  motorbike:[.42,.285,.239,.52],
  cruiser:[.41,-.354,.279,.42]
};
function ridePose(m,c){
  const b=m.visual.bones,bike=bikes[c.type];
  if(!bike&&!c.drv)return;
  undo.copy(m.g.quaternion).invert();
  if(bike){
    const [top,z,x,spread]=bike,r=c.T.ride;
    for(const s of sides)bend(b,s,x,top+.079-r.hy,z-r.hz,spread,0,.055);
    return;
  }
  const seat=c.T._drv?.seat;
  if(!seat)return;
  const r=c.T._drv.ride,scale=m.g.scale.y;
  const hip=seat.top+.09*scale;
  b.hips.position.set(0,hip-r.hy,0).applyQuaternion(undo).divideScalar(scale);
  for(const pad of seat.pads){
    // Rotate about the heel, keeping it on the mat at the base of the pad.
    const {s,angle,z}=pad,cos=Math.cos(angle),sin=Math.sin(angle);
    const y=(seat.floor-hip)/scale+.079*cos+.065*sin;
    const dz=(z-r.hz)/scale+.079*sin-.065*cos;
    bend(b,s,.13,y,dz,.105,angle);
  }
}
export {chairPose,ridePose};

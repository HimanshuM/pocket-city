/* Seated poses for the detailed skeletons. Positions are in metres,
   facing -Z. Never move the actor's navigation or collision transform. */
import * as THREE from 'three';
import {clamp,lerp,smooth} from './util.js';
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

const armStart=new THREE.Quaternion(),elbowStart=new THREE.Quaternion(),wristStart=new THREE.Quaternion();
const relaxed=new THREE.Euler();

// The game places a seated character's origin .74 m below the cushion.
// Account for each person's scale independently of the furniture.
function chairPose(model,height,base=.74,lounge=0,motion){
  const {bones:b,root}=model,scale=root.scale.y;
  const style=model.street?.look?.motion;
  const side=style?.side??1,stance=style?.stance??.072;
  const t=motion?.t??1,step=motion?.step??1;
  const drop=smooth(.31,lounge ? .585 : .86,t);
  const recline=lounge?smooth(.54,1,t):0;
  const brace=smooth(.17,.49,t)*(1-smooth(.54,lounge ? .81 : .98,t));
  const head=lerp(.055+.15*(style?.elbow??.4),-.52,recline);
  const lean=head*drop+brace*.53;
  const hands=smooth(.34,lounge ? .62 : .84,t);
  const walk=motion?.walk??0;
  model.seatFloor=base-height+(recline>.38?height:0);
  model.lounging=recline>.5;
  b.chest.rotation.x=lerp(-lean,b.chest.rotation.x,walk);
  b.neck.rotation.x=lerp(lean*.75,b.neck.rotation.x,walk);
  // For a lounger, first sit at the end, then lift the heels and slide
  // back towards the raised headrest. Keep the legs clear of the frame.
  const front=motion?.front??(height>.48 ? .085 : .052);
  const back=lerp(-front,(lounge+.262)/root.scale.z,recline);
  const rise=height/scale-.75;
  const dip=motion ? motion.stride*.022*Math.sin(Math.PI*step) : 0;
  b.hips.position.set(0,(base-height)/scale+drop*rise-dip,lerp(-step*(front+.425),back,drop));
  undo.identity();
  for(const s of sides){
    const stagger=s*side,which=s<0?'L':'R';
    const leg=b['leg'+which],joint=b['knee'+which],ankle=b['ankle'+which];
    if(walk){
      armStart.copy(leg.quaternion);
      elbowStart.copy(joint.quaternion);
      wristStart.copy(ankle.quaternion);
    }
    // During the approach the two feet move in succession. Subtract the
    // pelvis travel from each foot so the supporting sole stays put.
    const stride=motion?smooth(0,.56,t/.35-(s<0?0:.44)):1;
    const shift=step-stride;
    const lift=motion?Math.sin(Math.PI*stride)*.071*motion.stride:0;
    const pitch=.91*recline;
    const heel=.079*Math.cos(pitch)+.065*Math.sin(pitch);
    const up=height/scale*recline+.128*Math.sin(Math.PI*recline)+.005*recline;
    const reach=Math.min(.425+stagger*stance*.74,Math.sqrt(Math.max(.022,.75**2-(height/scale+.011)**2)));
    const forward=.425*drop+(reach-.425)*stride-shift*(motion?.along??0);
    const lateral=s*shift*(motion?.across??0);
    bend(b,s,lerp(.1,lerp(.075+stance,.125,recline),stride)+lateral,
      heel-.84-drop*rise+dip+lift+up,-lerp(forward,.741-stagger*.009,recline),
      lerp(stance,.08,recline),pitch,step*lerp(.12,.08,recline));
    if(walk){
      leg.quaternion.slerp(armStart,walk);
      joint.quaternion.slerp(elbowStart,walk);
      ankle.quaternion.slerp(wristStart,walk);
    }
    const arm=b['arm'+which],fore=b['elbow'+which],wrist=b['wrist'+which];
    if(hands<1){
      // Reach forward for balance before settling the palms on the thighs.
      armStart.setFromEuler(relaxed.set(brace*.71,0,s*(.045+.12*brace))).slerp(arm.quaternion,walk);
      elbowStart.setFromEuler(relaxed.set(.1+.55*brace,0,0)).slerp(fore.quaternion,walk);
      wristStart.copy(wrist.quaternion);
    }
    hand.copy(knee).multiplyScalar(lerp(.61,.38,recline)+stagger*.055);
    hand.x+=s*.084;
    hand.y+=.84+.111+.038*brace;
    hand.add(b.hips.position);
    restHand(b,s,hand,Math.atan2(knee.y,-knee.z));
    if(hands<1){
      arm.quaternion.slerp(armStart,1-hands);
      fore.quaternion.slerp(elbowStart,1-hands);
      wrist.quaternion.slerp(wristStart,1-hands);
    }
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
// Boarding solves the legs in the upright frame of the turning pelvis.
function boardFoot(b,s,x,y,z,spread,pitch,toe){
  undo.identity();
  bend(b,s,s*x,y,z,spread,pitch,toe);
}
export {chairPose,ridePose,boardFoot};

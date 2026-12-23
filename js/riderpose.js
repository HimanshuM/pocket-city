/* Targets in the bike's frame. The suspension, lean and boarding phases
   all belong to the game. Only the detailed body and helmet move here. */
import * as THREE from 'three';
import {clamp,lerp,smooth,wrapA} from './util.js';
import {BOARD_T,_helmet,helmMid,helmSeat} from './index.js';
import {boardFoot} from './seated.js';
import {reach} from './grips.js';

const bars={
  scooter:[.32,1.1,-.42],
  motorbike:[.298,.984,-.389],
  cruiser:[.348,1.123,-.255]
};

// Deck or peg top, ankle depth, foot spacing and knee spread.
const footrests={
  scooter:[.32,-.123,.118,.12],
  motorbike:[.42,.285,.239,.52],
  cruiser:[.41,-.354,.279,.42]
};

const v=()=>new THREE.Vector3(),q=()=>new THREE.Quaternion();
const hip=v(),foot=v(),hand=v(),point=v(),cap=v(),centre=v();
const pelvis=q(),inverse=q(),road=q(),torso=q(),head=q(),shell=q(),grip=q(),palm=q();
const angles=new THREE.Euler(),matrix=new THREE.Matrix4();
const sides=[-1,1],up=v().set(0,1,0),forward=v().set(0,0,1);
const arc=t=>Math.sin(Math.PI*t);

// The game attaches the helmet to the original head. Express our shell's
// centre and orientation relative to that attachment, even during pickup.
function moveHelmet(c,mesh){
  const parent=mesh.parent;
  parent.updateWorldMatrix(true,false);
  matrix.copy(parent.matrixWorld).invert().multiply(c.rig.matrixWorld);
  mesh.quaternion.setFromRotationMatrix(matrix).multiply(shell);
  mesh.position.copy(cap).applyMatrix4(matrix).sub(point.copy(centre).applyQuaternion(mesh.quaternion));
}

function ridingPose(m,c,a){
  const ph=a?.ph;
  const mesh=m.helmet||_helmet;
  const helmet=!!mesh&&mesh.parent===m.hat;
  if(!c||m.g.parent!==c.rig||a&&ph!=='helmet'&&ph!=='sit'&&ph!=='kick')return helmet;
  const b=m.visual.bones,r=c.T.ride;
  const f=a?clamp(a.t/BOARD_T[ph==='sit'?'mount':ph],0,1):1;
  const u=a?.out?1-f:f,side=a?.side??-1;
  // Both timelines run from the street to the bike. Exiting reverses them.
  const t=ph==='helmet'?0:ph==='sit'?u:1;
  const wear=ph==='helmet'?u:1;
  const take=ph==='helmet'&&a.hs;
  const pickup=take?smooth(0,.21,u)*(1-smooth(.29,.58,u)):0;
  const remount=ph==='sit'&&!a.seq.includes('helmet');
  const h=take?wrapA(a.h0)*(1-smooth(0,.23,u))+side*1.24*pickup:
    remount?wrapA(a.h0)*(1-smooth(0,.36,t)):0;
  const from=a?.dx??0;
  const beside=lerp(from,side*.51,take?smooth(0,.23,u):remount?smooth(0,.28,t):1);
  const across=smooth(.055,.81,t),settle=smooth(.49,1,t);
  // Transfer support from the mounting side to the left boot at rest.
  const stance=c.occupant===m?1-smooth(.1,1.8,Math.abs(c.v)):smooth(.04,.96,c.foot||0);
  const kick=ph==='kick'?1-smooth(.26,1,u):0;
  const down=ph==='sit'?smooth(.07,.6,t):lerp(stance,1,kick);
  const support=ph==='sit'?side:ph==='kick'?lerp(-1,side,kick):-1;
  const roll=clamp(c.obj.rotation.z,-.15,.15);
  road.setFromAxisAngle(forward,-roll);
  const shift=down*clamp((r.hy-.75)*.82,.04,.18);
  // Traffic bikes stop upright. The player bike already leans towards
  // the supporting boot, bringing the hip closer to the road.
  const drop=down*Math.max(0,r.hy-(c.occupant===m ? .848 : .865));
  hip.set(beside,.837-.115*pickup,r.hz).applyQuaternion(road);
  hip.lerp(point.set(support*shift,r.hy-drop,r.hz),across);
  // Tilt the pelvis as weight passes over the supporting leg.
  const pivot=arc(smooth(.18,.96,t));
  hip.y+=.048*pivot;
  pelvis.setFromAxisAngle(up,h).premultiply(road);
  pelvis.slerp(grip.setFromAxisAngle(forward,-support*(.32*down+.26*pivot)),across);
  inverse.copy(pelvis).invert();
  const lean=.56*pickup+r.lean*smooth(.04,.8,t)+.47*arc(t)+.03*down;
  torso.setFromEuler(angles.set(-lean,h,side*.14*arc(t),'YXZ'));
  torso.premultiply(grip.copy(road).slerp(palm.identity(),across));
  b.chest.quaternion.multiplyQuaternions(inverse,torso);
  b.neck.rotation.set(.78*lean-.36*pickup,0,0);
  head.multiplyQuaternions(torso,b.neck.quaternion);

  // Lift clear of the seat, bring it in front of the face, then above
  // the crown before lowering it. Use the same curve in reverse on exit.
  if(helmet){
    centre.set(...helmMid());
    cap.copy(b.neck.position).applyQuaternion(torso)
      .add(point.copy(b.chest.position).addScaledVector(up,-.84).applyQuaternion(pelvis))
      .add(point.set(0,.178,-.012).applyQuaternion(head)).add(hip);
    shell.copy(head);
    if(ph==='helmet'){
      const lift=smooth(.24,.56,u),rise=smooth(.5,.78,u),over=smooth(.65,.85,u);
      const fit=smooth(.81,1,u);
      point.set(0,lerp(1.44,2.04,rise),-.43*(1-over)).applyQuaternion(pelvis);
      point.add(hand.set(beside,0,r.hz).applyQuaternion(road));
      if(take)point.lerp(hand.set(...helmSeat(c.T)),1-lift);
      cap.lerp(point,1-fit);
      shell.identity().slerp(pelvis,lift).slerp(head,fit);
    }
    moveHelmet(c,mesh);
  }

  const [top,z,x,spread]=footrests[c.type],bar=bars[c.type];
  for(const s of sides){
    const which=s<0?'L':'R',swing=s!==side;
    const stand=ph==='kick'&&s===-1?arc(u):0;
    const planted=down*(1+s*support)*.5;
    const step=swing?smooth(.14,.94,t):smooth(0,.32,t);
    const lift=arc(step);
    // Sweep the far leg around the tail. The scooter has a low open
    // floor, so the rider can step through the space ahead of the seat.
    const scooter=c.type==='scooter';
    const cross=swing?smooth(.24,.76,t):step;
    const groundX=s*(.39+.03*stand);
    const pitch=swing?-.44*lift:-.35*pivot;
    const heel=.079*Math.cos(pitch)-.16*Math.sin(pitch);
    const startX=beside+.1*s*Math.cos(h),startZ=r.hz-.1*s*Math.sin(h);
    const contact=swing?cross*(1-planted):settle*(1-planted);
    foot.set(lerp(startX,swing&&t<1?side*.39:groundX,step),heel+.055*stand,lerp(startZ,r.hz,step)+.15*stand).applyQuaternion(road);
    if(swing){
      foot.lerp(point.set(s*x,top+.079,z),contact);
      foot.y+=lift*(scooter ? .34 : .89);
      foot.z+=lift*(scooter?-.32:.57);
    }else{
      foot.lerp(point.set(s*x,top+.079,z),contact);
      foot.y+=.062*lift;
    }
    foot.sub(hip).applyQuaternion(inverse);
    b['leg'+which].position.y=.84;
    // Swing the knee out beside the tank as the boot passes the tail.
    const out=swing&&!scooter?lift:0;
    boardFoot(b,s,foot.x,foot.y,foot.z,spread+.38*lift+out,0,0,.72-.86*out);
    grip.copy(road).slerp(palm.identity(),contact);
    grip.multiply(palm.setFromEuler(angles.set(pitch,h-s*.055,0,'YXZ')));
    b['ankle'+which].quaternion.multiply(grip.premultiply(inverse));

    // Keep each palm on the shell until that hand reaches for a grip.
    const grasp=helmet&&!remount?smooth(0,.21,wear):0;
    const ride=smooth(swing ? .035 : 0,swing ? .46 : .35,t);
    hand.set(s*.26,.785,-.07);
    palm.setFromEuler(angles.set(.1,0,s*.075,'XYZ'));
    if(grasp&&ride<1){
      point.set(s*.15,-.038,0).applyQuaternion(shell).add(cap);
      hand.lerp(point.sub(hip).applyQuaternion(inverse).addScaledVector(up,.84),grasp);
      grip.setFromEuler(angles.set(1.32+1.52*smooth(.36,.75,wear),0,0,'XYZ'));
      palm.slerp(grip.premultiply(shell).premultiply(inverse),grasp);
    }
    if(ride){
      point.set(s*bar[0],bar[1],bar[2]).sub(hip).applyQuaternion(inverse).addScaledVector(up,.84);
      hand.lerp(point,ride);
      grip.setFromEuler(angles.set(Math.PI/2,0,s*Math.PI/2,'ZXY')).premultiply(inverse);
      palm.slerp(grip,ride);
    }
    reach(b,s,hand,palm,.052,lerp(.19+.2*grasp,.95,ride));
  }
  inverse.copy(m.g.quaternion).invert();
  b.hips.quaternion.multiplyQuaternions(inverse,pelvis);
  b.hips.position.copy(hip).sub(m.g.position).applyQuaternion(inverse)
    .sub(point.set(0,.84,0).applyQuaternion(b.hips.quaternion));
  return helmet&&wear>.957;
}
export {ridingPose};

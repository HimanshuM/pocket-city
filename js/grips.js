/* Hand targets for the detailed characters, in the model's local frame.
   The game still drives the actor, seat, gestures and steering angle. */
import * as THREE from 'three';
import {clamp} from './util.js';
import {curlFingers} from './arms.js';
import {GB} from './index.js';

const vector=()=>new THREE.Vector3(),rotation=()=>new THREE.Quaternion();
const shoulder=vector(),goal=vector(),axis=vector(),pole=vector(),elbow=vector(),rest=vector();
const parent=rotation(),lower=rotation(),upper=rotation(),local=rotation(),palm=rotation();
const point=vector(),offset=vector(),angles=new THREE.Euler();
const sides=[-1,1];

// Solve the two links in chest space. Include the lateral offset of the
// wrist in the bind pose. The elbow follows an outward and downward pole.
function reach(b,s,at,orientation,depth,curl,span=.096,thumbUp=false){
  const side=s<0?'L':'R',collar=b['clavicle'+side],arm=b['arm'+side];
  const fore=b['elbow'+side],wrist=b['wrist'+side],chest=b.chest;
  parent.copy(chest.quaternion).invert();
  palm.multiplyQuaternions(parent,orientation);
  offset.set(-s*depth,-span,-.006).applyQuaternion(palm);
  goal.copy(at).sub(b.hips.position).sub(chest.position).applyQuaternion(parent).sub(offset);
  shoulder.copy(arm.position).applyQuaternion(collar.quaternion).add(collar.position);
  axis.subVectors(goal,shoulder);
  const a=fore.position.length(),d=wrist.position.length();
  const length=clamp(axis.length(),Math.abs(a-d)+.001,a+d-.001);
  axis.normalize();
  const along=(a*a-d*d+length*length)/(2*length);
  pole.set(s*.63,-1,.14);
  pole.addScaledVector(axis,-axis.dot(pole)).normalize();
  elbow.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  lower.setFromUnitVectors(rest.copy(wrist.position).normalize(),goal.sub(shoulder).sub(elbow).normalize());
  upper.setFromUnitVectors(rest.copy(fore.position).normalize(),elbow.normalize());
  arm.quaternion.copy(collar.quaternion).invert().multiply(upper);
  fore.quaternion.copy(upper).invert().multiply(lower);
  wrist.quaternion.copy(lower).invert().multiply(palm);
  curlFingers(b,side,curl);
  if(thumbUp){
    b['thumb'+side].rotation.set(.19,s*.32,-s*.05);
    b['thumbTip'+side].rotation.x=-.18;
  }
}

// A single rotating mesh for the driven car, in metres relative to the hub.
const radius=.166;
function steeringWheel(root){
  const B=new GB(),rim=new THREE.TorusGeometry(radius,.018,10,48);
  const colours=new THREE.BufferAttribute(new Float32Array(rim.attributes.position.count*3),3);
  const pos=rim.attributes.position;
  for(let i=0;i<colours.count;i++){
    const stripe=pos.getY(i)>.14&&Math.abs(pos.getX(i))<.012;
    if(stripe)colours.setXYZ(i,.88,.55,.21);
    else colours.setXYZ(i,.102,.108,.125);
  }
  rim.setAttribute('color',colours);
  B.geo(rim,0,0,0);rim.dispose();
  const disc=(z,r,h,c)=>B.tube(0,0,z,0,0,z+h,r,r,c,24,{bot:true});
  B.tube(0,0,-.48,0,0,-.065,.052,.038,0x202226,16,{bot:true});
  disc(-.082,.048,.083,0x15171c);
  disc(-.015,.064,.04,0x282b31);
  disc(.025,.029,.003,0xa6afb4);
  disc(.028,.024,.003,0x1c2634);
  B.box(0,-.003,.032,.031,.006,.002,0xccd6d8);
  for(const s of sides){
    B.box(s*.1,-.035,0,.114,.04,.022,0x22242a);
    B.box(s*.1,-.035,.012,.11,.006,.004,0xb1b4b5);
    B.box(s*.084,-.016,.013,.034,.005,.004,0x929799);
  }
  B.box(0,-.158,0,.031,.113,.02,0x26272d);
  B.box(0,-.152,.011,.009,.1,.003,0x949a9c);
  const mesh=new THREE.Mesh(B.build(),new THREE.MeshLambertMaterial({vertexColors:true}));
  mesh.name='Steering wheel';
  root.add(mesh);
  return mesh;
}

const bars={
  scooter:[.32,1.1,-.42],
  motorbike:[.298,.984,-.389],
  cruiser:[.348,1.123,-.255]
};
const forward=rotation().setFromAxisAngle(vector().set(1,0,0),Math.PI/2);
// One point on each side of the rim, shared by driving and boarding.
function wheelContact(wheel,s,at,orientation){
  at.set(s*radius,0,0).applyQuaternion(wheel.quaternion).multiplyScalar(wheel.scale.x).add(wheel.position);
  orientation.multiplyQuaternions(wheel.quaternion,forward);
}
function vehicleGrip(m,c,boarding=false){
  const model=m.visual,b=model.bones;
  if(model.wheel)model.wheel.visible=false;
  if(!c||m.g.parent!==c.rig)return;
  const bike=bars[c.type],scale=m.g.scale.x;
  local.copy(m.g.quaternion).invert();
  if(bike){
    for(const s of sides){
      point.set(bike[0]*s,bike[1],bike[2]).sub(m.g.position).applyQuaternion(local);
      const q=rotationTarget.setFromEuler(angles.set(Math.PI/2,0,s*Math.PI/2,'ZXY')).premultiply(local);
      reach(b,s,point,q,.052,.95);
    }
  }else if((boarding||c.drv)&&c.T._drv){
    const wheel=model.wheel??=steeringWheel(model.root);
    const ride=c.T._drv.ride;
    wheel.visible=true;
    wheel.scale.setScalar(1/scale);
    wheel.position.set(c.T._drv.x,ride.hy+(c.T.cockpit ? .39 : .595),
      clamp(ride.bar[1],ride.hz-.395,ride.hz-.265));
    wheel.position.sub(m.g.position).applyQuaternion(local).divideScalar(scale);
    wheel.quaternion.setFromEuler(angles.set(-.42,0,c.steer*.72,'XYZ')).premultiply(local);
    if(boarding)return;
    // Sit forward from the reclined boarding pose, aligned to the cushion.
    b.chest.rotation.x=-.24;
    b.neck.rotation.x=-.04;
    for(const s of sides){
      wheelContact(wheel,s,point,rotationTarget);
      reach(b,s,point,rotationTarget,.05,.97,.114,true);
    }
  }
}
const rotationTarget=rotation();

// A small landscape phone. Both sides and the camera lenses share one
// batch for everyone taking a picture, including the distant crowd.
const phoneY=1.606,phoneZ=-.487;
function phoneGeometry(B){
  const box=(x,y,z,w,h,d,c)=>B.box(x,phoneY+y-h/2,phoneZ+z,w,h,d,c);
  box(0,0,0,.166,.081,.012,0x18212b);
  box(0,0,-.006,.159,.076,.002,0x405263);
  box(0,0,.006,.152,.069,.002,0x406881);
  box(0,-.016,.007,.152,.03,.001,0x27434c);
  box(.023,-.002,.008,.074,.006,.001,0x427b70);
  box(-.012,-.008,.008,.083,.002,.001,0x699ead);
  B.tube(-.028,phoneY+.015,phoneZ+.007,-.028,phoneY+.015,phoneZ+.009,.007,.007,0xf3d598,12);
  for(const s of sides){
    box(0,s*.009,.009,.02,.001,.001,0xf5efd9);
    box(s*.01,0,.009,.001,.018,.001,0xf5efd9);
  }
  box(-.068,0,.008,.016,.069,.001,0x13232c);
  B.tube(-.068,phoneY,phoneZ+.008,-.068,phoneY,phoneZ+.01,.006,.006,0xf5efd9,10);
  for(const x of [-.042,-.016]){
    const lens=(z,r,c)=>B.tube(x,phoneY+.018,phoneZ-.006,x,phoneY+.018,phoneZ-z,r,r,c,10);
    lens(.009,.011,0x11141b);lens(.011,.007,0x273945);lens(.012,.003,0x7ca6bc);
  }
}
function passengerGrip(model,m){
  const b=model.bones;
  if(m.photo){
    b.neck.rotation.x=-.105;
    for(const s of sides){
      point.set(s*.076,phoneY,phoneZ);
      const q=rotationTarget.setFromEuler(angles.set(1.91,-s*.24,0,'YXZ'));
      reach(b,s,point,q,.034,.37,.105,true);
    }
  }else if(m.rail){
    b.neck.rotation.x=.43;
    const scale=model.root.scale;
    for(const s of sides){
      point.set(.235*s,1.145/scale.y,-m.rail/scale.z);
      const q=rotationTarget.setFromEuler(angles.set(Math.PI/2,0,s*Math.PI/2,'ZXY'));
      reach(b,s,point,q,.044,.36);
    }
  }
}
function restHand(b,s,at,slope){
  const q=rotationTarget.setFromEuler(angles.set(Math.PI/2,0,s*Math.PI/2,'ZXY'));
  q.premultiply(local.setFromEuler(angles.set(slope,s*.31,0,'YXZ')));
  reach(b,s,at,q,.039,.06);
}
export {vehicleGrip,passengerGrip,phoneGeometry,restHand,reach,wheelContact};

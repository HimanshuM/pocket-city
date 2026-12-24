/* Hand targets for the detailed characters, in the model's local frame.
   The game still drives the actor, seat, gestures and steering angle. */
import * as THREE from 'three';
import {cabinStyle} from './cabinstyle.js';
import {clamp} from './util.js';
import {curlFingers} from './arms.js';
import {GB} from './index.js';

const vector=()=>new THREE.Vector3(),rotation=()=>new THREE.Quaternion();
const shoulder=vector(),goal=vector(),axis=vector(),pole=vector(),elbow=vector(),rest=vector();
const parent=rotation(),lower=rotation(),upper=rotation(),local=rotation(),palm=rotation();
const point=vector(),offset=vector(),angles=new THREE.Euler();
const sides=[-1,1];
const twist=rotation(),delta=rotation();
const fingerBends=[
  ['index',-.225,.175,.98,.72],
  ['middle',-.025,.18,1.31,.88],
  ['ring',.075,.29,1.25,.8],
  ['little',.14,.27,1.18,.73]
];

// Close the second joint around the far face of the rim. The little
// finger is shorter, and the thumb rests against the inside edge.
function wrapWheel(b,s,amount){
  const side=s<0?'L':'R';
  for(const [name,spread,base,bend,tip] of fingerBends){
    const joint=b[name+side].rotation;
    joint.x+=(spread-joint.x)*amount;
    joint.z+=(-s*base-joint.z)*amount;
    const mid=b[name+'Bend'+side].rotation,end=b[name+'Tip'+side].rotation;
    mid.z+=(-s*bend-mid.z)*amount;
    end.z+=(-s*tip-end.z)*amount;
  }
  b['thumb'+side].quaternion.slerp(delta.setFromEuler(angles.set(.112,s*.32,s*.066)),amount);
  const thumb=b['thumbTip'+side].rotation;
  thumb.x+=(-.4-thumb.x)*amount;
}

// Solve the two links in chest space. Include the lateral offset of the
// wrist in the bind pose. The elbow follows an outward and downward pole.
function reach(b,s,at,orientation,depth,curl,span=.096,thumbUp=false,wheel=0){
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
  if(wheel){
    // Bias the elbow toward a straight wrist. Let the upper hand lift
    // its elbow, but keep some weight down on both sides of the wheel.
    rest.copy(wrist.position).normalize().applyQuaternion(palm);
    pole.addScaledVector(rest,-1.7*wheel);
  }
  pole.addScaledVector(axis,-axis.dot(pole)).normalize();
  elbow.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  lower.setFromUnitVectors(rest.copy(wrist.position).normalize(),goal.sub(shoulder).sub(elbow).normalize());
  upper.setFromUnitVectors(rest.copy(fore.position).normalize(),elbow.normalize());
  if(wheel){
    // Extract the roll around the forearm itself. Turning about this
    // axis leaves the elbow and wrist positions unchanged.
    rest.copy(wrist.position).normalize();
    delta.copy(lower).invert().multiply(palm);
    const dot=rest.x*delta.x+rest.y*delta.y+rest.z*delta.z;
    const roll=2*Math.atan2(dot*Math.sign(delta.w),Math.abs(delta.w));
    lower.multiply(twist.setFromAxisAngle(rest,roll*.75*wheel));
  }
  arm.quaternion.copy(collar.quaternion).invert().multiply(upper);
  fore.quaternion.copy(upper).invert().multiply(lower);
  wrist.quaternion.copy(lower).invert().multiply(palm);
  if(wheel<1)curlFingers(b,side,curl);
  if(wheel)wrapWheel(b,s,wheel);
  else if(thumbUp){
    b['thumb'+side].rotation.set(.19,s*.32,-s*.05);
    b['thumbTip'+side].rotation.x=-.18;
  }
}

// A single rotating mesh for the driven car, in metres relative to the hub.
const radius=.166,wheelsByDetail=new Map();
function wheelGeometry(close,style){
  const sport=style==='sport',classic=style==='classic',utility=style==='utility';
  // Flatten the bottom section around its centre line, keeping the
  // tube thickness and both grip centres intact.
  const shape=(y,r)=>sport&&y<0?Math.max(y,-.127+(radius-r)):y;
  const B=new GB(),rim=new THREE.TorusGeometry(radius,.016,close?10:8,close?64:36);
  const colours=new THREE.BufferAttribute(new Float32Array(rim.attributes.position.count*3),3);
  const pos=rim.attributes.position;
  for(let i=0;i<colours.count;i++){
    const x=pos.getX(i),y=pos.getY(i),r=Math.hypot(x,y);
    const grip=Math.abs(y)<.07,shade=grip ? .118 : .081;
    colours.setXYZ(i,shade,shade+.008,shade+.023);
    if(sport)pos.setY(i,shape(y,r));
    if(classic)colours.setXYZ(i,.52,.226,.103);
    if(style==='compact'&&!grip)colours.setXYZ(i,.104,.35,.34);
    // Short, sharp edges for the straight-ahead marker.
    if(!classic&&!utility&&y>.14&&Math.abs(x)<.019){
      pos.setXY(i,x*.5,Math.sqrt(r*r-x*x*.25));
      if(Math.abs(x)<.002)colours.setXYZ(i,.88,.55,.21);
    }
  }
  if(sport)rim.computeVertexNormals();
  rim.setAttribute('color',colours);
  B.geo(rim,0,0,0);rim.dispose();
  // Stitch the inner seam, stopping at the hand grips and lower spoke.
  if(close)for(const s of sides){
    const seam=(a,r)=>[s*r*Math.cos(a),shape(r*Math.sin(a),r),.0127];
    for(let i=sport?-28:-24;i<=27;i++){
      if(Math.abs(i)<10||sport&&i<0&&Math.abs(i+20)<3)continue;
      B.quad([seam(i*.056,.156),seam(i*.056,.1575),seam(i*.056+s*.03,.1575),seam(i*.056+s*.03,.156)],[0,0,1],sport?0xfe4731:classic?0xdfb57a:0x827469);
    }
  }
  const disc=(z,r,h,c,end=r)=>B.tube(0,0,z,0,0,z+h,r,end,c,close?28:12);
  B.tube(0,0,-.133,0,0,-.065,.052,.038,0x202226,16,{bot:true});
  disc(-.082,.048,.083,0x15171c);
  // Punched metal spokes, a horn button and six exposed fasteners.
  if(classic){
    for(const angle of [-.29,Math.PI+.29,-Math.PI/2]){
      const at=(r,z)=>[Math.cos(angle)*r,Math.sin(angle)*r,z];
      B.tube(...at(.032,0),...at(.16,0),.024,.014,0xbcc2c4,8);
      for(const r of [.068,.097,.125]){
        const depth=.024-(r-.032)*.078;
        B.tube(...at(r,depth-.004),...at(r,depth+.001),.008,.006,0x191e20,10);
      }
    }
    disc(-.012,.055,.036,0x9caaae,.051);
    disc(.024,.051,.008,0x26201d,.046);
    disc(.032,.032,.008,0xd5c2a0,.028);
    disc(.04,.024,.002,0x34231c);
    for(let j=0;j<6;j++){
      const x=.04*Math.cos(j*Math.PI/3),y=.04*Math.sin(j*Math.PI/3);
      B.tube(x,y,.031,x,y,.034,.0036,.0036,0xd2d3ce,6);
    }
    return B.build();
  }
  if(utility){
    for(const s of sides){
      B.box(.092*s,-.058,0,.104,.05,.022,0x393c3d);
      B.tube(s*.044,-.031,0,s*.11,-.123,0,.026,.014,0x292d32,8);
      B.box(.112*s,-.05,.013,.041,.004,.005,0x929ca4);
    }
    B.blob(0,-.069,.01,.185,.105,.062,0x30343b,{seg:20,rings:8,n:5});
    B.box(0,-.026,.039,.081,.032,.006,0x171d23);
    for(let i=-1;i<=1;i++)B.box(i*.017,-.015,.043,.012,.01,.005,0xb5c0c2);
    return B.build();
  }
  B.tube(0,0,-.015,0,0,.018,.06,.067,0x171a1f,close?28:12,{bot:true});
  disc(.018,.066,.009,0x262a31,.06);
  disc(.027,.06,.005,0x31353b,.051);
  if(close)disc(.032,.028,.002,0x101319);
  disc(close ? .034 : .032,.025,close ? .003 : .005,0x909ba4,.023);
  disc(.037,.02,.001,0x1c2634);
  if(!sport)B.box(0,-.002,.039,.026,.004,.002,0xccd6d8);
  // Sweep the spokes below the fingers and leave the back of the rim clear.
  for(const s of sides){
    const start=B.p.length;
    B.box(s*.093,-.044,0,.11,.046,.024,0x22242a);
    B.box(s*.093,-.041,.012,.092,.005,.003,0x7a858d);
    B.box(s*.087,-.032,.013,.051,.027,.006,0x111319);
    if(close)for(let i=0;i<3;i++){
      const x=s*(.071+i*.016);
      B.box(x,-.029,.017,.014,.021,.003,0x32373d);
      B.box(x,-.019,.019,i===1?.002:.006,.0015,.001,0xcdcecb);
      if(i===2)B.box(x,-.021,.019,.0015,.006,.001,0xcdcecb);
    }
    for(let i=start;i<B.p.length;i+=3){
      const t=(s*B.p[i]-.045)/.107;
      B.p[i+1]=B.p[i+1]*(1-.35*t)-.055*t;
    }
  }
  if(sport){
    for(const s of sides){
      B.tube(s*.018,-.052,0,s*.066,-.13,0,.018,.012,0x747e8b,7);
      B.tube(s*.018,-.052,.015,s*.066,-.126,.011,.004,.003,0xdb3023,6);
    }
    disc(.038,.021,.002,0xbb221a);
    return B.build();
  }
  B.box(0,-.158,0,.031,.113,.02,0x26272d);
  B.box(0,-.152,.011,.009,.1,.003,0x949a9c);
  return B.build();
}
function steeringWheel(root,geometry){
  const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}));
  mesh.name='Steering wheel';
  root.add(mesh);
  return mesh;
}

const forward=rotation().setFromAxisAngle(vector().set(1,0,0),Math.PI/2);
// One point on each side of the rim, shared by driving and boarding.
function wheelContact(wheel,s,at,orientation,turn=0){
  at.set(s*radius,0,0).applyQuaternion(wheel.quaternion).multiplyScalar(wheel.scale.x).add(wheel.position);
  // Roll the palm around the rim as the hand rises or drops.
  const lift=s*turn*.72;
  orientation.setFromEuler(angles.set(.19,s*(.22+.25*lift),0,'YXZ'));
  orientation.multiply(forward).premultiply(wheel.quaternion);
}
function vehicleGrip(m,c,boarding=false,close=false){
  const model=m.visual,b=model.bones;
  if(model.wheel)model.wheel.visible=false;
  if(!c||m.g.parent!==c.rig)return;
  const scale=m.g.scale.x*model.root.scale.x;
  local.copy(m.g.quaternion).invert();
  if((boarding||c.drv||c.occupant===m)&&c.T._drv){
    // Traffic keeps one lightweight wheel. Cache the driver's wheel
    // separately so looking outside doesn't change its silhouette.
    const style=c.occupant===m?'traffic':cabinStyle(c.type).rim;
    const key=close?style+'Close':style;
    if(!wheelsByDetail.has(key))wheelsByDetail.set(key,wheelGeometry(close,style));
    const geometry=wheelsByDetail.get(key);
    const wheel=model.wheel??=steeringWheel(model.root,geometry);
    wheel.geometry=geometry;
    const {wheelY,wheelZ}=c.T._drv.seat;
    wheel.visible=true;
    wheel.scale.setScalar(1/scale);
    wheel.position.set(c.T._drv.x,wheelY,wheelZ);
    wheel.position.sub(m.g.position).applyQuaternion(local).divideScalar(scale);
    // Traffic supplies a front-wheel angle. The player supplies steering input.
    const turn=c.occupant===m?clamp(c.wsteer/.55,-1,1):c.steer;
    wheel.quaternion.setFromEuler(angles.set(-.42,0,turn*.72,'XYZ')).premultiply(local);
    if(boarding)return;
    // Sit forward from the reclined boarding pose, aligned to the cushion.
    b.chest.rotation.x=-.24;
    b.neck.rotation.x=-.04;
    for(const s of sides){
      const collar=b[s<0?'clavicleL':'clavicleR'];
      collar.rotation.z=s*.075+turn*.095;
      wheelContact(wheel,s,point,rotationTarget,turn);
      reach(b,s,point,rotationTarget,.05,.97,.114,false,1);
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

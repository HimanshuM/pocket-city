/* Visual road contact for four-wheel vehicles. The simulation owns obj
   (including its slope response), and the existing springs own rig.
   The frame between them corrects only the difference at the tyres. */
import * as THREE from 'three';
import {clamp} from './util.js';
import {groundY} from './world.js';

const angles=new THREE.Euler(0,0,0,'YXZ'),up=new THREE.Vector3(0,1,0);

function tyreContact(c,distance){
  const o=c.obj,{wx,wz}=c.T,{x,y,z}=o.position,h=o.rotation.y;
  let fit=c.contact;
  if(distance>=50||c.vy||!o.visible){
    if(fit&&fit.active){
      fit.frame.position.set(0,0,0);
      fit.frame.quaternion.identity();
      fit.active=false;
    }
    return null;
  }
  if(!fit){
    const frame=new THREE.Group();
    o.add(frame);frame.add(c.rig);
    c.contact=fit={frame,world:new THREE.Matrix4(),rotation:new THREE.Quaternion()};
  }
  // Parked cars can reuse the same four heights as the camera moves.
  if(!fit.active||x!==fit.x||z!==fit.z||h!==fit.h||y!==fit.y){
    const co=Math.cos(h),sn=Math.sin(h);
    const height=(a,b)=>groundY(x+a*co+b*sn,z-a*sn+b*co,y,true)-y;
    const fl=height(-wx,-wz),fr=height(wx,-wz),rl=height(-wx,wz),rr=height(wx,wz);
    // Ignore drops, walls and other levels of a bridge. Keep the simulated
    // pose on steep terrain or if the car is suspended over an edge.
    const span=Math.max(Math.abs(fl),Math.abs(fr),Math.abs(rl),Math.abs(rr));
    fit.weight=clamp((.58-span)/.22,0,1);
    fit.lift=(fl+fr+rl+rr)/4;
    fit.pitch=Math.atan((fl+fr-rl-rr)/(4*wz));
    fit.roll=Math.atan((fr+rr-fl-rl)*Math.cos(fit.pitch)/(4*wx));
    // The part a plane can't fit is equal and opposite on the diagonals.
    fit.twist=clamp((fl+rr-fr-rl)/4,-.045,.045);
    fit.x=x;fit.y=y;fit.z=z;fit.h=h;fit.active=true;
  }
  const weight=fit.weight*clamp((50-distance)/10,0,1),{frame,rotation}=fit;
  rotation.copy(o.quaternion).slerp(frame.quaternion.setFromEuler(angles.set(fit.pitch,h,fit.roll)),weight);
  frame.quaternion.copy(o.quaternion).invert();
  fit.offset=fit.lift*weight;
  fit.travel=fit.twist*weight;
  frame.position.copy(up).multiplyScalar(fit.offset).applyQuaternion(frame.quaternion);
  frame.quaternion.multiply(rotation);
  frame.updateMatrix();
  fit.world.multiplyMatrices(o.matrix,frame.matrix);
  return fit;
}
export {tyreContact};

/* Nearby traffic uses the same fitted people and controls as the player.
   The vehicle still owns motion, steering, collisions and driver changes. */
import * as THREE from 'three';
import {hash2,SHIRTS,PANTS} from './util.js';
import {detailed,wardrobes,dressedModel} from './visuals.js';
import {citizenLook,fitCitizen} from './wardrobe.js';
import {riderHelmet} from './riderhelmet.js';
import {ridingPose} from './riderpose.js';
import {ridePose} from './seated.js';
import {vehicleGrip} from './grips.js';
import {cabinFit} from './boardingpose.js';
import {GB,propMat,DRV_S,drvPose,carGeo} from './index.js';

const active=new Set(),spare=wardrobes.map(()=>[]),helmets=[];
const paints=[[0xf4f3ed,0x1656ac],[0xb42926,0xffdfa5],[0x30353c,0xff932b],[0xd8a236,0x283e54]];
const frustum=new THREE.Frustum(),projection=new THREE.Matrix4(),bounds=new THREE.Sphere(new THREE.Vector3(),1.18);

function appearance(c){
  if(!c.driverLook){
    const p=c.obj.position;
    const seed=hash2(c.col^Math.round(p.x*8),Math.round(p.z*8)+c.type.charCodeAt(0));
    const col=[new THREE.Color(SHIRTS[0]),new THREE.Color(PANTS[0])];
    c.driverLook=citizenLook({styleSeed:seed,col});
    c.driverLook.paint=(seed>>>12)%paints.length;
  }
  return c.driverLook;
}
function helmetGeometry(i){
  if(!helmets[i]){
    const b=new GB();
    riderHelmet(b,...paints[i]);
    b.tube(0,1.422,.012,0,1.598,.012,.067,.074,0x202329,9);
    helmets[i]=b.build();
  }
  return helmets[i];
}
function attach(c){
  const look=c.driverLook,w=wardrobes[look.variant];
  let m=spare[look.variant].pop();
  if(!m){
    const g=new THREE.Group(),visual=dressedModel(w.source);
    g.add(visual.root);
    m={g,hat:g,visual,variant:look.variant};
  }
  c.rig.add(m.g);c.occupant=m;active.add(c);
  const model=m.visual;
  fitCitizen(model,look);
  model.root.scale.setScalar(cabinFit(c));
  for(const mesh of model.head)mesh.visible=!c.T.bike;
  if(model.wheel)model.wheel.visible=false;
  if(m.helmet)m.helmet.visible=!!c.T.bike;
  if(c.T.bike){
    m.g.scale.setScalar(1);m.g.position.set(0,0,0);m.g.quaternion.identity();
    const geo=helmetGeometry(look.paint);
    if(!m.helmet){
      m.helmet=new THREE.Mesh(geo,propMat);m.helmet.castShadow=true;
      m.g.add(m.helmet);
    }else m.helmet.geometry=geo;
  }else{
    // Populate the seat anchors before the first visible frame.
    carGeo(c.type,c.col,false,false,'p');
    const d=c.T._drv,{P,y,z}=drvPose(d.ride);
    m.g.scale.setScalar(DRV_S);m.g.position.set(d.x,y,z);m.g.rotation.set(-P.lean,0,0);
    model.bones.hips.quaternion.identity();
    ridePose(m,c);
  }
}
function releaseOccupant(c){
  const m=c.occupant;
  if(!m)return;
  c.rig.remove(m.g);spare[m.variant].push(m);
  c.occupant=null;active.delete(c);
}
function updateOccupants(traffic,camera,quality){
  if(!detailed('npc'))return;
  const cap=quality==='low'?1:quality==='medium'?2:4;
  const range=quality==='low'?9:quality==='medium'?13:17;
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const choices=[];
  for(const c of traffic){
    if(!c.obj.visible||c.drvOut||c.down||c.throwQ||c.type==='bus'||(c.T.bike&&!c.rider))continue;
    bounds.center.copy(c.obj.position);bounds.center.y+=1;
    const d=camera.position.distanceToSquared(bounds.center);
    if(d>range*range||!frustum.intersectsSphere(bounds)||!wardrobes[appearance(c).variant].source)continue;
    // Keep a hired cab's driver at the wheel while the player uses the rear door.
    choices.push({c,cost:c.taxi?.job==='ride'?0:c.occupant?d*.8:d});
  }
  choices.sort((a,b)=>a.cost-b.cost);
  choices.length=Math.min(cap,choices.length);
  for(const c of active)if(!choices.some(a=>a.c===c))releaseOccupant(c);
  for(const {c} of choices){
    if(!c.occupant)attach(c);
    if(c.T.bike){
      // The grip solver takes targets relative to the unposed hips.
      c.occupant.visual.bones.hips.position.set(0,0,0);
      ridingPose(c.occupant,c);
    }
    else vehicleGrip(c.occupant,c);
  }
}
export {updateOccupants,releaseOccupant};

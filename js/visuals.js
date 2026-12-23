/* Optional render assets. Simulation, saves and the world RNG never depend on a download. */
import {seatMotion,forgetSeat} from './seatmotion.js';
import {NPCB} from './carboard.js';
import {ridingPose} from './riderpose.js';
import {boardingPose,cabinFit} from './boardingpose.js';
import {ridePose} from './seated.js';
import {vehicleGrip,passengerGrip} from './grips.js';
import {fitArms,poseArm} from './arms.js';
import {selectAdults,fadeInstance} from './crowddetail.js';
import {bendLeg,prepareFace,poseFace} from './streetmotion.js';
import * as THREE from 'three';
import {styles,citizenLook,fitCitizen} from './wardrobe.js';
import {clamp} from './util.js';
import {fitBeachKit} from './index.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {SkeletonUtils} from 'three/examples/jsm/utils/SkeletonUtils.js';

const selection=new Set((new URLSearchParams(location.search).get('visuals')||'original').split(','));
const detailed=kind=>selection.has('all')||selection.has(kind);
const visualAssets={ready:Promise.resolve(),models:new Map(),failures:[]};

// Browsers block local fetch from file://. The build emits a classic script per model for that case.
async function modelBytes(name){
  const path='./models/'+name+'.glb';
  if(location.protocol!=='file:'){
    const response=await fetch(path);
    if(!response.ok)throw Error(path+' '+response.status);
    return response.arrayBuffer();
  }
  const script=document.createElement('script');
  script.src=path+'.js';
  try{
    await new Promise((resolve,reject)=>{
      script.onload=resolve;
      script.onerror=()=>reject(Error('Missing '+script.src));
      document.head.appendChild(script);
    });
    return Uint8Array.from(atob(script.dataset.bytes),c=>c.charCodeAt(0)).buffer;
  }finally{script.remove();}
}

function loadModel(name){
  const cache=visualAssets.models;
  if(!cache.has(name)){
    const pending=modelBytes(name).then(bytes=>new Promise((ok,fail)=>{
      new GLTFLoader().parse(bytes,'',gltf=>ok(gltf.scene),fail);
    })).then(root=>{
      fitArms(root);
      root.traverse(o=>{
        if(!o.isMesh)return;
        o.castShadow=o.receiveShadow=true;
        o.frustumCulled=false;
        const mat=o.material;
        if(name!=='traveller')prepareFace(o);
        if(mat.name==='brows'){
          mat.alphaTest=.06;mat.transparent=true;mat.depthWrite=false;
        }
        if(mat.name==='face'||mat.name==='skin')mat.roughness=.62;
        if(mat.name==='eyes'){
          mat.roughness=.22;
          mat.defines={...mat.defines,CORNEA:1};
        }
        // The r128 game composites in display space. Convert linear PBR output before fog.
        o.material.onBeforeCompile=s=>{
          s.fragmentShader=s.fragmentShader.replace('#include <encodings_fragment>',
            `
            #if defined(CORNEA) && NUM_HEMI_LIGHTS > 0
              // A small, view-dependent catchlight that fades with sky brightness.
              vec3 halfDir=normalize(normalize(vViewPosition)+vec3(-.33,.59,.73));
              float sheen=pow(max(0.,dot(normal,halfDir)),116.);
              gl_FragColor.rgb+=hemisphereLights[0].skyColor*(.56*sheen);
            #endif
            gl_FragColor = LinearTosRGB(gl_FragColor);`);
        };
      });
      return root;
    }).catch(error=>{
      visualAssets.failures.push(name);
      console.warn('Using procedural fallback for '+name,error);
      return null;
    });
    cache.set(name,pending);
  }
  return cache.get(name);
}

function dressedModel(template){
  const root=SkeletonUtils.clone(template),bones={},head=[];
  let rig;
  root.traverse(o=>{
    if(o.isBone)bones[o.name]=o;
    // SkeletonUtils clones a skeleton per mesh. The seven pieces all use
    // the same joints, so update and upload one set of matrices per actor.
    if(o.isSkinnedMesh)o.skeleton=rig??=o.skeleton;
    if(o.isMesh&&['face','brows','eyes','hair'].includes(o.material.name))head.push(o);
  });
  return {root,bones,head};
}

// The leg animation supplies thigh and shin angles, with the hip already lowered
// for the step. Rotate about the ankle and limit pitch by toe and heel clearance.
function extremities(b,m,side){
  const sign=side==='L'?-1:1,thigh=b['leg'+side],knee=b['knee'+side];
  const ankle=b['ankle'+side],shin=thigh.rotation.x+knee.rotation.x;
  const stride=m.striding,run=stride?m.runK||0:0,air=stride?m.airK||0:0;
  const lift=.761+(m.bob||0)-.42*Math.cos(thigh.rotation.x)-.341*Math.cos(shin);
  const room=Math.max(0,lift);
  // A planted foot settles flat. The airborne foot trails the leg.
  const pitch=clamp(.62*shin,-Math.min(.94,room/.22),Math.min(.28,room/.085));
  const weight=stride?1-air:0;
  ankle.rotation.set((pitch-shin)*weight,-sign*.085*(1-run)*(1-air),0);
  thigh.position.y=.84+clamp(-lift,0,.036)*weight;

  poseArm(b,m,side,run,air);
}

function syncPose(model,m){
  const b=model.bones;
  model.seatFloor=null;
  b.hips.quaternion.identity();
  b.hips.position.set(0,0,0);
  if(m.up){
    b.chest.quaternion.copy(m.up.quaternion);
    b.chest.scale.copy(m.up.scale);
    b.neck.quaternion.copy(m.neck.quaternion);
  }else{
    b.chest.rotation.set(-(m.lean||0),m.tw||0,m.roll||0);
    b.chest.scale.z=1+(m.breath||0);
    b.neck.rotation.set(m.pitch||0,m.yaw||0,m.tilt||0);
  }
  for(const side of ['L','R']){
    const arm=m['arm'+side],leg=m['leg'+side];
    for(const [key,part] of [['arm',arm],['elbow',arm.low],['leg',leg],['knee',leg.low]]){
      const r=part.rotation;
      b[key+side].rotation.set(r.x,r.y||0,r.z||0);
    }
    extremities(b,m,side);
  }
}

async function dressPlayer(m){
  if(!detailed('player'))return;
  const template=await loadModel('traveller');
  if(!template)return;
  const model=dressedModel(template);
  // Keep the original pose controls and helmet attachment active, including in a vehicle.
  m.g.traverse(o=>{if(o.isMesh&&o.userData.originalBody)o.layers.disableAll();});
  m.g.add(model.root);
  m.visual=model;
  syncPose(model,m);
}
function posePlayer(m,fp,vehicle,sitting,ship,blocked=false,boarding){
  if(!m.visual)return;
  m.visual.root.scale.setScalar(cabinFit(boarding?.c||vehicle,boarding));
  syncPose(m.visual,m);
  if(vehicle||boarding||blocked||fp||!m.g.visible||m.air!=null){
    forgetSeat(m);
    if(vehicle&&m.g.parent===vehicle.rig)ridePose(m,vehicle);
  }
  else if(sitting){
    const height=sitting.ship?.top??(sitting.st.y-sitting.back[2]);
    const lounge=sitting.st?.s?.lounge;
    seatMotion(m.visual,m,clamp(height,.24,.66),.74-(lounge?.drop??0),lounge?.back,ship);
  }else seatMotion(m.visual,m,0,0,0,ship);
  const car=boarding&&!boarding.c.T.bike&&boarding.ph!=='walk'?boarding.c:null;
  const wheel=car&&!boarding.pass&&!car.jackD;
  vehicleGrip(m,wheel?car:vehicle,!!wheel,fp);
  if(car)boardingPose(m.visual,boarding);
  const bike=boarding?.c.T.bike?boarding.c:vehicle?.T.bike?vehicle:null;
  const covered=ridingPose(m,bike,boarding);
  for(const mesh of m.visual.head)mesh.visible=!fp&&!covered;
}
export {visualAssets,detailed,loadModel,dressPlayer,posePlayer};

// Draw a limited number of nearby adults with independent skeletons. The usual instanced
// poses are still produced for accessories, so their transforms remain available to the simulation.
const wardrobes=styles.map(([name])=>({name,pool:[],used:0}));
const nearby=new Map();
const hidden=new THREE.Matrix4().makeScale(0,0,0);
const savedPoses=[];
const posedAdults=[];
const frustum=new THREE.Frustum(),viewMatrix=new THREE.Matrix4(),body=new THREE.Sphere(new THREE.Vector3(),1.12);
async function loadPeople(m){
  await dressPlayer(m);
  if(detailed('npc'))await Promise.all(wardrobes.map(async w=>{w.source=await loadModel(w.name);}));
}
function crowdCandidates(C,list){
  // drawCrowd just refreshed every instance, including any masked on the previous frame.
  if(!detailed('npc'))return;
  for(const {man:m} of list){
    if(!m.appearance&&(m.g.scale.y>=.85||driverBoard(m))&&!m.stick&&!m.leash&&!m.beachKit)m.appearance=citizenLook(m);
  }
  nearby.set(C,{list,masked:[]});
}
// Drivers shrink to the cabin scale (.84), just below the usual adult
// cutoff. Keep their individual rig until the car takes over.
function driverBoard(m){
  return NPCB.length?NPCB.find(a=>a.m===m&&!a.c.T.bike&&a.ph!=='walk'):null;
}
function poseCrowds(scene,camera,quality){
  posedAdults.length=0;
  if(!nearby.size)return;
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const cap=quality==='low'?1:quality==='medium'?3:6,range=4+cap*2,choices=[];
  for(const [C,{list,masked}] of nearby){
    // Some groups (shop customers) only refresh twice a second. Restore their previous
    // slots before picking the closest people again as the camera moves.
    for(const [part,index,matrix] of masked){
      part.setMatrixAt(index,matrix);
      part.instanceMatrix.needsUpdate=true;
    }
    masked.length=0;
    if(C.torso.parent!==scene||!C.torso.visible)continue;
    let index=0;
    for(const p of list){
      const m=p.man;
      if(!m.g.visible)continue;
      const i=index++;
      const board=p.held?driverBoard(m):null;
      if((m.g.scale.y<.85&&!board)||m.stick||m.leash||i>=C.torso.count)continue;
      const d=m.g.position.distanceToSquared(camera.position);
      if(d>=range*range||!wardrobes[m.beachKit?.variant??m.appearance.variant].source)continue;
      body.center.copy(m.g.position);body.center.y+=.9;
      if(frustum.intersectsSphere(body))choices.push({C,m,i,d,board,ship:p.S?.pax?p.S:null});
    }
  }

  for(const w of wardrobes){
    w.used=0;
    for(const model of w.pool)model.root.visible=false;
  }
  let slot=0;
  for(const {C,m,i,coverage,board,ship} of selectAdults(choices,cap,range)){
    const w=wardrobes[m.beachKit?.variant??m.appearance.variant];
    if(!w.pool[w.used]){
      const model=dressedModel(w.source);
      scene.add(model.root);
      w.pool.push(model);
    }
    const model=w.pool[w.used++],root=model.root;
    if(m.beachKit)fitCitizen(model,null);
    fitBeachKit(model,m);
    if(!m.beachKit){
      fitCitizen(model,m.appearance);
      model.street.coverage.value=coverage;
    }
    root.visible=true;
    // Use the exact translation and scale already computed for the distant body.
    root.position.setFromMatrixPosition(m.g.matrix);
    root.quaternion.copy(m.g.quaternion);
    root.scale.copy(m.g.scale);
    if(m.appearance)root.scale.multiply(m.appearance.scale);
    syncPose(model,m.streetPose||m);
    if(board){
      forgetSeat(m);
      root.position.copy(m.g.position);
      boardingPose(model,board);
    }else{
      seatMotion(model,m,m.seatHeight,m.seatBase,m.lounge,ship);
      passengerGrip(model,m);
      const floor=m.streetPose?root.position.y-m.streetPose.bob*root.scale.y:m.g.position.y;
      posedAdults.push({model,actor:m.g,walking:!!m.streetPose,floor});
    }
    poseFace(model.head,m.appearance?.motion);
    const masked=nearby.get(C).masked;
    const hide=(part,index)=>{
      if(coverage<1){fadeInstance(part,index,coverage);return;}
      const original=savedPoses[slot]||(savedPoses[slot]=new THREE.Matrix4());
      slot++;
      part.getMatrixAt(index,original);
      masked.push([part,index,original]);
      part.setMatrixAt(index,hidden);
      part.instanceMatrix.needsUpdate=true;
    };
    hide(C.torso,i);hide(C.head,i);
    const slots=C.hair.userData.slots;
    for(let j=slots[i];j<slots[i+1];j++)hide(C.hair,j);
    for(const o of [C.leg,C.shin,C.arm,C.fore,C.hand]){
      hide(o,i*2);hide(o,i*2+1);
    }
  }
}
export {loadPeople,crowdCandidates,poseCrowds,dressedModel,wardrobes};

// One transparent batch for the soft light blocked by the body and the two shoes.
// These small patches help ground the characters even when the sun is behind a building.
let contacts;
const sole=new THREE.Vector3(),patch=new THREE.Matrix4();
function makeContacts(scene){
  const geo=new THREE.PlaneGeometry(1,1),max=3*(1+6);
  geo.setAttribute('strength',new THREE.InstancedBufferAttribute(new Float32Array(max),1));
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`attribute float strength;
      varying float opacity;varying vec2 center;
      void main(){
        center=uv*2.-1.;opacity=strength;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying float opacity;varying vec2 center;
      void main(){
        float falloff=max(0.,1.-dot(center,center));
        gl_FragColor=vec4(.025,.019,.028,opacity*falloff*falloff);
      }`
  });
  const mesh=new THREE.InstancedMesh(geo,mat,max);
  mesh.frustumCulled=false;mesh.renderOrder=-1;
  scene.add(mesh);
  return mesh;
}
// Preserve horizontal reach while lifting a knee over a step. A small
// translation handles gentle slopes without hyperextending a straight knee.
function liftFoot(b,side,rise){
  const leg=b['leg'+side],knee=b['knee'+side],ankle=b['ankle'+side];
  const small=clamp(rise,-.032,.032);
  leg.position.y+=small;
  if(rise<=small)return;
  const a=leg.rotation.x,shin=a+knee.rotation.x;
  const forward=.42*Math.sin(a)+.341*Math.sin(shin);
  const drop=.42*Math.cos(a)+.341*Math.cos(shin)-(rise-small);
  bendLeg(leg,knee,forward,drop);
  ankle.rotation.x+=shin-leg.rotation.x-knee.rotation.x;
}
const feet=[{side:'L'},{side:'R'}];
const upAxis=new THREE.Vector3(0,1,0),normal=new THREE.Vector3(),localUp=new THREE.Vector3();
const legFrame=new THREE.Quaternion(),tilt=new THREE.Quaternion();
function poseContacts(scene,p,ground){
  const m=p.man,show=m.visual&&m.g.visible&&m.g.parent===scene&&!p.board&&(!p.sit||m.visual.seatFloor!=null)&&!p.car&&!p.swim&&!p.fall;
  const ride=p.board?.c||p.car;
  const support=ride?.T.bike&&m.visual&&m.g.visible&&m.g.parent===ride.rig&&(p.board||ride.foot>.02);
  if(!show&&!support&&!posedAdults.length){
    if(contacts)contacts.visible=false;
    return;
  }
  const batch=contacts||(contacts=makeContacts(scene)),strength=batch.geometry.attributes.strength;
  batch.count=0;
  function stamp(model,actor,floor,walking){
    const {x,z}=walking&&model!==m.visual?model.root.position:actor.position;
    // Read yaw from the actor. Decomposing the clone's quaternion can turn
    // a heading beyond 90 degrees into a different yaw plus a half roll.
    const scale=model===m.visual?actor.scale:model.root.scale,s=scale.y;
    const c=Math.cos(actor.rotation.y),t=Math.sin(actor.rotation.y);
    // Seats can be on a moving deck. Use the support under the shoe
    // instead of sampling terrain or lowering the already seated hips.
    let dx=0,dz=0;
    if(support&&model===m.visual){
      // Only shade a boot near the road. The vehicle has its own shadow.
      for(const f of feet){
        const ankle=model.bones['ankle'+f.side];
        ankle.updateWorldMatrix(true,false);
        ankle.localToWorld(sole.set(0,-.079,-.07));
        const y=ground(sole.x,sole.z,floor);
        const weight=1-clamp(Math.abs(sole.y-y)/.15,0,1);
        if(weight)add(sole.x,sole.z,y,.26,.54,.63*weight);
      }
      return;
    }
    if(model.seatFloor!=null){
      const y=actor.position.y+model.seatFloor;
      if(!model.lounging){
        model.bones.hips.getWorldPosition(sole);
        add(sole.x,sole.z,y,.84*s,.76*s,.26);
      }
      for(const f of feet){
        sole.set(0,-.079,model.lounging ? .065 : -.067);
        const ankle=model.bones['ankle'+f.side];
        ankle.updateWorldMatrix(true,false);
        ankle.localToWorld(sole);
        const weight=1-clamp((sole.y-y)/.15,0,1);
        if(weight)add(sole.x,sole.z,y,.26*s,(model.lounging ? .23 : .51)*s,.6*weight);
      }
      return;
    }
    const east=ground(x+.24,z,floor),west=ground(x-.24,z,floor);
    const south=ground(x,z+.24,floor),north=ground(x,z-.24,floor);
    // A step has two separate horizontal surfaces. Never tilt a boot across
    // the vertical face or draw a long, diagonal shadow over it.
    const plane=Math.abs(east+west-2*floor)<.035&&Math.abs(south+north-2*floor)<.035&&
      Math.hypot(east-west,south-north)<.24;
    if(plane){dx=(east-west)/.48;dz=(south-north)/.48;}
    normal.set((-c*dx+t*dz)*scale.x/s,1,(-t*dx-c*dz)*scale.z/s);
    const clearance=.079*(normal.length()-1);
    normal.normalize();
    function add(a,b,y,w,h,opacity){
      patch.set(c*w,-t*h,0,a,(c*dx-t*dz)*w,-(t*dx+c*dz)*h,1,y+.009,-t*w,-c*h,0,b,0,0,0,1);
      batch.setMatrixAt(batch.count,patch);
      strength.setX(batch.count++,opacity);
    }
    add(x,z,floor,.94*s,.87*s,.23);
    const b=model.bones;
    let lower=0;
    for(const f of feet){
      b['ankle'+f.side].getWorldPosition(sole);
      const weight=1-clamp((sole.y-floor-.079*s)/(.17*s),0,1);
      const k=walking?weight*weight*(3-2*weight)*(model===m.visual?1-(m.airK||0):1):0;
      let y=floor+(sole.x-x)*dx+(sole.z-z)*dz;
      if(k>0){
        const heel=ground(sole.x,sole.z,floor);
        if(Math.abs(heel-floor)<.195)y=heel;
        if(!plane){
          const toe=ground(sole.x-.16*s*t,sole.z-.16*s*c,floor);
          if(Math.abs(toe-floor)<.195&&Math.abs(toe-heel)<.195)y=Math.max(y,toe);
        }
      }
      f.k=k;f.rise=k*((y-floor)/s+clearance);f.weight=weight;
      f.x=sole.x-.067*s*t;f.z=sole.z-.067*s*c;
      f.y=y-.067*s*(t*dx+c*dz);
      lower=Math.min(lower,f.rise+.032);
    }
    // Drop the visible pelvis toward the lower support. Neither the player's
    // collision root nor the pedestrian's navigation height changes.
    b.hips.position.y=lower;
    for(const f of feet){
      if(f.k>0||lower){
        liftFoot(b,f.side,f.rise-lower);
        if(dx||dz){
          // Resolve the slope in the shoe's own frame, including toe-out.
          const ankle=b['ankle'+f.side];
          legFrame.copy(b['leg'+f.side].quaternion).multiply(b['knee'+f.side].quaternion).multiply(ankle.quaternion).invert();
          localUp.copy(normal).applyQuaternion(legFrame).lerp(upAxis,1-f.k).normalize();
          ankle.quaternion.multiply(tilt.setFromUnitVectors(upAxis,localUp));
        }
      }
      if(f.weight>0)add(f.x,f.z,f.y,.25*s,.54*s,.58*f.weight);
    }
  }
  if(support)stamp(m.visual,ride.obj,ride.obj.position.y,false);
  if(show&&m.air==null)stamp(m.visual,m.g,p.y,!p.inside&&!p.deck&&(m.striding||m.standing));
  for(const {model,actor,walking,floor} of posedAdults)stamp(model,actor,floor,walking);
  batch.visible=batch.count>0;
  batch.instanceMatrix.needsUpdate=strength.needsUpdate=true;
}
export {poseContacts};

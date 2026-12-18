/* Optional render assets. Simulation, saves and the world RNG never depend on a download. */
import * as THREE from 'three';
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
      root.traverse(o=>{
        if(!o.isMesh)return;
        o.castShadow=o.receiveShadow=true;
        o.frustumCulled=false;
        // The r128 game composites in display space. Convert linear PBR output before fog.
        o.material.onBeforeCompile=s=>{
          s.fragmentShader=s.fragmentShader.replace('#include <encodings_fragment>',
            'gl_FragColor = LinearTosRGB(gl_FragColor);');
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
  root.traverse(o=>{
    if(o.isBone)bones[o.name]=o;
    if(o.isMesh&&['face','brows','eyes','hair'].includes(o.material.name))head.push(o);
  });
  return {root,bones,head};
}

function syncPose(model,m){
  const b=model.bones;
  if(m.up){
    b.chest.quaternion.copy(m.up.quaternion);
    b.chest.scale.copy(m.up.scale);
    b.neck.quaternion.copy(m.neck.quaternion);
  }else{
    b.chest.rotation.set(-(m.lean||0),m.tw||0,0);
  }
  for(const side of ['L','R']){
    const arm=m['arm'+side],leg=m['leg'+side];
    for(const [key,part] of [['arm',arm],['elbow',arm.low],['leg',leg],['knee',leg.low]]){
      const r=part.rotation;
      b[key+side].rotation.set(r.x,r.y||0,r.z||0);
    }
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
function posePlayer(m,fp){
  if(!m.visual)return;
  syncPose(m.visual,m);
  for(const mesh of m.visual.head)mesh.visible=!fp;
}
export {visualAssets,detailed,loadModel,dressPlayer,posePlayer};

// Draw a limited number of nearby adults with independent skeletons. The usual instanced
// poses are still produced for accessories, so their transforms remain available to the simulation.
const wardrobes=['walker','resident','elder'].map(name=>({name,pool:[],used:0}));
const nearby=new Map();
const hidden=new THREE.Matrix4().makeScale(0,0,0);
const savedPoses=[];
async function loadPeople(m){
  await dressPlayer(m);
  if(detailed('npc'))await Promise.all(wardrobes.map(async w=>{w.source=await loadModel(w.name);}));
}
function crowdCandidates(C,list){
  // drawCrowd just refreshed every instance, including any masked on the previous frame.
  if(detailed('npc'))nearby.set(C,{list,masked:[]});
}
function poseCrowds(scene,camera,quality){
  if(!nearby.size)return;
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
      if(m.g.scale.y<.85||m.stick||m.leash||i>=C.torso.count)continue;
      const d=m.g.position.distanceToSquared(camera.position);
      if(d<range*range)choices.push({C,m,i,d});
    }
  }

  for(const w of wardrobes){
    w.used=0;
    for(const model of w.pool)model.root.visible=false;
  }
  let count=0,slot=0;
  for(const {C,m,i} of choices.sort((a,b)=>a.d-b.d)){
    const w=wardrobes[m.col[0].getHex()%wardrobes.length];
    if(!w.source)continue;
    if(!w.pool[w.used]){
      const model=dressedModel(w.source);
      scene.add(model.root);
      w.pool.push(model);
    }
    const model=w.pool[w.used++],root=model.root;
    root.visible=true;
    root.position.copy(m.g.position);
    root.position.y+=(m.bob||0)*m.g.scale.y;
    root.quaternion.copy(m.g.quaternion);
    root.scale.copy(m.g.scale);
    syncPose(model,m);
    const masked=nearby.get(C).masked;
    const hide=(part,index)=>{
      const original=savedPoses[slot]||(savedPoses[slot]=new THREE.Matrix4());
      slot++;
      part.getMatrixAt(index,original);
      masked.push([part,index,original]);
      part.setMatrixAt(index,hidden);
      part.instanceMatrix.needsUpdate=true;
    };
    for(const o of [C.torso,C.head,C.hair])hide(o,i);
    for(const o of [C.leg,C.shin,C.arm,C.fore,C.hand]){
      hide(o,i*2);hide(o,i*2+1);
    }
    if(++count===cap)break;
  }
}
export {loadPeople,crowdCandidates,poseCrowds};

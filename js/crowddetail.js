/* Match the pixel pattern used for tree detail on Lone Peak. The near and
   distant bodies keep opposite pixels without transparency or sorting. */
import * as THREE from 'three';
import {clamp} from './util.js';
import {streetTime} from './streetmotion.js';

const noise='fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))';
function fadeSkin(mat,amount){
  const prepare=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'-near-person';
  mat.onBeforeCompile=(shader,renderer)=>{
    prepare(shader,renderer);
    shader.uniforms.nearAmount=amount;
    shader.fragmentShader='uniform float nearAmount;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif(nearAmount<1.&&'+noise+'>=nearAmount)discard;');
  };
}

let distant;
function fadeMesh(base){
  // The regular crowd material is also used by animals and props. Only
  // pedestrian batches get the extra attribute. Keep the lighting hooks.
  const mat=base.clone();
  mat.customProgramCacheKey=()=>base.customProgramCacheKey()+'-far-person';
  mat.onBeforeCompile=(shader,renderer)=>{
    base.onBeforeCompile(shader,renderer);
    shader.vertexShader='attribute float nearWeight; varying float nearMix;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nnearMix=nearWeight;');
    shader.fragmentShader='varying float nearMix;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif(nearMix>0.&&'+noise+'<nearMix)discard;');
  };
  return mat;
}

// Slots can be reassigned when a crowd is redrawn or an actor disappears.
const blending=[];
function fadeInstance(part,index,weight){
  let attr=part.geometry.attributes.nearWeight;
  if(!attr){
    part.material=distant??=fadeMesh(part.material);
    attr=new THREE.InstancedBufferAttribute(new Float32Array(part.instanceMatrix.count),1);
    part.geometry.setAttribute('nearWeight',attr);
  }
  attr.setX(index,weight);
  attr.needsUpdate=true;
  blending.push(attr,index);
}

let previous=new Map(),lastTime=0,lastCap=0;
function selectAdults(choices,cap,range){
  for(let i=0;i<blending.length;i+=2){
    const attr=blending[i];
    attr.setX(blending[i+1],0);attr.needsUpdate=true;
  }
  blending.length=0;
  const elapsed=streetTime-lastTime;
  const step=clamp(elapsed/.18,0,1);
  const next=new Map(),cast=[];
  for(const q of choices){
    q.priority=q.d*(previous.get(q.m)>0?.8:1);
    const t=clamp((range-Math.sqrt(q.d))/Math.min(2.4,range*.14),0,1);
    q.coverage=q.m.beachKit?1:t*t*(3-2*t);
    next.set(q.m,0);
  }
  choices.sort((a,b)=>a.priority-b.priority);
  // When two people compete for the last slot, release the outgoing
  // skeleton before fading in its replacement. Never exceed the preset.
  if(lastCap===cap&&elapsed<.18){
    for(let i=cap;i<choices.length;i++){
      const q=choices[i],old=previous.get(q.m);
      if(!q.m.beachKit&&old>step){
        q.coverage=Math.min(q.coverage,old-step);
        cast.push(q);
      }
    }
  }
  for(let i=0;i<cap&&i<choices.length&&cast.length<cap;i++){
    const q=choices[i];
    const old=previous.get(q.m);
    if(old!==undefined&&!q.m.beachKit&&lastCap===cap&&elapsed<.18){
      q.coverage=Math.min(q.coverage,old+step);
    }
    if(q.coverage>0)cast.push(q);
  }
  for(const q of cast)next.set(q.m,q.coverage);
  lastCap=cap;lastTime=streetTime;previous=next;
  return cast;
}
export {fadeSkin,fadeInstance,selectAdults};

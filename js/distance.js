/* Draw only the visible arc of a merged horizon. Both far meshes use world
   coordinates and pull the horizon toward the camera along the viewing ray. */
import * as THREE from 'three';
import {HALF} from './util.js';
import {detailed} from './visuals.js';

const landscape=detailed('landscape');
const view=new THREE.Frustum(),projection=new THREE.Matrix4();
const bounds=new WeakMap();

function patchBounds(p){
  let b=bounds.get(p);
  if(b)return b;
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
  for(let i=0;i<p.length;i+=3){
    x=Math.min(x,p[i]);y=Math.min(y,p[i+1]);z=Math.min(z,p[i+2]);
    X=Math.max(X,p[i]);Y=Math.max(Y,p[i+1]);Z=Math.max(Z,p[i+2]);
  }
  // Include camera-facing tree crowns and the small camera-relative depth bias.
  b={x:x-8,y:y-1,z:z-8,X:X+8,Y:Y+1,Z:Z+8};
  bounds.set(p,b);
  return b;
}

function inView(b){
  // Side planes only. Near and far clipping happen after the shader moves the vertices.
  for(let i=0;i<4;i++){
    const plane=view.planes[i],n=plane.normal;
    if(n.x*(n.x<0?b.x:b.X)+n.y*(n.y<0?b.y:b.Y)+n.z*(n.z<0?b.z:b.Z)+plane.constant<0)return false;
  }
  return true;
}

function visibleArc(renderer,scene,camera,g){
  const {arc,total}=g.userData;
  if(!arc)return;
  view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  let first=-1,last=0,gap=0,start=0;
  for(const patch of arc){
    if(!inView(patch.box))continue;
    if(first<0)first=patch.begin;
    else if(patch.begin-last>gap){gap=patch.begin-last;start=patch.begin;}
    last=patch.end;
  }
  if(first<0)g.setDrawRange(0,0);
  else if(total-last+first>=gap)g.setDrawRange(first,last-first);
  else g.setDrawRange(start,total-gap);
}

// Sort once per merge. A repeated index strip permits wrapping across north
// without a second draw call or uploading a new index buffer as the camera turns.
function horizonIndex(mesh,g,index,patches,focus){
  if(!landscape||!index.length){
    g.setIndex(new THREE.BufferAttribute(index,1));
    return;
  }
  const arc=[];
  let offset=0;
  for(const patch of patches){
    const box=patchBounds(patch.p),count=patch.i?patch.i.length:96;
    const bearing=Math.atan2(box.z+box.Z-2*focus.z,box.x+box.X-2*focus.x);
    arc.push({box,bearing,offset,count});
    offset+=count;
  }
  arc.sort((a,b)=>a.bearing-b.bearing);
  const Index=g.attributes.position.count<=65535?Uint16Array:Uint32Array;
  const repeated=new Index(index.length*2);
  offset=0;
  for(const part of arc){
    repeated.set(index.subarray(part.offset,part.offset+part.count),offset);
    part.begin=offset;
    offset+=part.count;
    part.end=offset;
  }
  repeated.set(repeated.subarray(0,offset),offset);
  g.setIndex(new THREE.BufferAttribute(repeated,1));
  g.userData={arc,total:offset};
  g.setDrawRange(0,offset);
  mesh.onBeforeRender=visibleArc;
}
// Move the indices of the small fittings to the end of their existing mesh.
// Their vertices stay in the house frame until twFrame finishes the building.
function nearFittings(builder,start){
  if(!landscape||start===builder.i.length)return;
  const tail=builder.closeIndices??=[];
  for(let i=start;i<builder.i.length;i++)tail.push(builder.i[i]);
  builder.i.length=start;
}

function finishFittings(builder){
  const count=builder.i.length;
  if(!builder.closeIndices)return null;
  for(const i of builder.closeIndices)builder.i.push(i);
  return count;
}

function showFittings(chunks,position,quality){
  if(!landscape)return;
  const range=quality==='low'?54:quality==='high'?152:100;
  for(const ch of chunks.values()){
    if(!ch.fittings)continue;
    const p=ch.grp.position;
    const dx=Math.max(0,Math.abs(p.x-position.x)-HALF),dz=Math.max(0,Math.abs(p.z-position.z)-HALF);
    const near=dx*dx+dz*dz<=range*range;
    for(const [mesh,limit] of ch.fittings){
      mesh.visible=near||limit>0;
      mesh.geometry.setDrawRange(0,near?Infinity:limit);
    }
  }
}
export {landscape,horizonIndex,nearFittings,finishFittings,showFittings};

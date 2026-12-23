/* High packs three independent views into one texture. Low reprojects
   one wide shot from the tail of the car into all three panes. */
import * as THREE from 'three';
import {OPT} from './util.js';
import {REFL,REFL_LAYER,REFL_PASS,TRAFFIC_LAYER,camera,renderer,scene,sky} from './renderer.js';
import {carMat} from './textures.js';
import {cam} from './player.js';
import {glU,viewScene} from './index.js';

let driverMirrors=null;
function makeDriverMirrors(){
  function lens(y,aspect){
    const cam=new THREE.PerspectiveCamera(2*Math.atan(y)*180/Math.PI,aspect,.12,85);
    cam.layers.set(REFL_LAYER);cam.layers.enable(TRAFFIC_LAYER);
    return cam;
  }
  const wide=lens(.45,3.2),rear=lens(.15625,3.2),wing=lens(.46,1.6);
  const split={value:false};
  const target=new THREE.WebGLRenderTarget(1,1,{generateMipmaps:false});
  // Use the body's own inset glass, including its depth and any deformation.
  // Only the driver's car samples the live camera. The other cars keep chrome.
  const material=carMat.clone();
  material.customProgramCacheKey=()=>carMat.customProgramCacheKey()+'driverMirrors';
  material.onBeforeCompile=(sh,r)=>{
    carMat.onBeforeCompile(sh,r);
    sh.uniforms.rearView={value:target.texture};
    sh.uniforms.splitViews=split;
    sh.fragmentShader='uniform sampler2D rearView;uniform bool splitViews;\n'+sh.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      if(vCarUv.y < -1.5){
        // Decode the three UV strips from mirrorparts.js.
        float side=floor((vCarUv.y+6.)/3.+.5);
        vec2 p=vec2((vCarUv.x-.6)*20.,vCarUv.y+6.-3.*side);
        float wing=abs(side);
        vec2 st;
        if(splitViews){
          // Top row is the rear-view mirror. Lower left and right are the
          // door mirrors. Stay half a texel inside each picture.
          vec2 size=vec2(512.-256.*wing,160.);
          vec2 mid=vec2(.5+side*.25,.75-.5*wing);
          st=mid+clamp(p,-1.,1.)*vec2(-1.,1.)*(size-1.)/vec2(1024.,640.);
        }else{
          float a=side*.49;
          float x=p.x*mix(.50,.41,wing);
          float depth=cos(a)-x*sin(a);
          vec2 ray=vec2(sin(a)+x*cos(a),p.y*mix(.145,.25,wing))/depth;
          st=.5+ray*vec2(-.5/1.44,.5/.45);
        }
        vec3 glass=texture2D(rearView,st).rgb*vec3(.91,.97,1.);
        glass+=vec3(.014,.024,.036)+.03*max(0.,p.y);
        gl_FragColor=vec4(glass,1.);
        return;
      }`);
  };
  return {material,wide,rear,wing,target,split,car:null,next:0,mask:0,
    frustum:new THREE.Frustum(),projection:new THREE.Matrix4(),point:new THREE.Vector3()};
}

// A person in the rear camera is only a few pixels wide. Fit a simple
// rounded shape to each animated part using its existing pose and colour.
// Keep the main crowd buffers intact, including any people facing the driver.
function mirrorCrowd(){
  const mesh=new THREE.InstancedMesh(new THREE.SphereGeometry(1,6,4),new THREE.MeshLambertMaterial(),1024);
  mesh.layers.set(TRAFFIC_LAYER);mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix=new THREE.Matrix4(),point=new THREE.Vector3(),color=new THREE.Color();
  const view=new THREE.Frustum(),shapes=new WeakMap();
  scene.add(mesh);
  return rear=>{
    mesh.visible=!!rear;
    if(!rear)return;
    rear.updateMatrixWorld();
    view.setFromProjectionMatrix(matrix.multiplyMatrices(rear.projectionMatrix,rear.matrixWorldInverse));
    let n=0;
    for(const part of scene.children){
      if(!part.userData.crowdPart||!part.visible||!part.count)continue;
      const g=part.geometry;
      let shape=shapes.get(g);
      if(!shape){
        if(!g.boundingBox)g.computeBoundingBox();
        const size=g.boundingBox.getSize(point).multiplyScalar(.55);
        shape=new THREE.Matrix4().makeScale(size.x,size.y,size.z).setPosition(g.boundingBox.getCenter(point));
        shapes.set(g,shape);
      }
      for(let i=0;i<part.count&&n<mesh.instanceMatrix.count;i++){
        part.getMatrixAt(i,matrix);
        matrix.premultiply(part.matrixWorld).multiply(shape);
        point.setFromMatrixPosition(matrix);
        if(!view.containsPoint(point))continue;
        mesh.setMatrixAt(n,matrix);part.getColorAt(i,color);mesh.setColorAt(n++,color);
      }
    }
    mesh.count=n;mesh.visible=n>0;
    if(n){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  };
}

// Reject the pane if its entire outline is outside any one clip plane.
function mirrorVisible(d,outline){
  for(const plane of d.frustum.planes){
    let inside=false;
    for(const v of outline)if(plane.distanceToPoint(d.point.fromArray(v))>=0){inside=true;break;}
    if(!inside)return false;
  }
  return true;
}

function updateDriverMirrors(now=performance.now()){
  const c=cam.driver,q=OPT.refl;
  const active=cam.driverOn&&c&&q&&viewScene===scene;
  if(driverMirrors?.car&&(!active||driverMirrors.car!==c)){
    const oldBody=driverMirrors.car.rig.children[0];
    if(oldBody.material===driverMirrors.material)oldBody.material=carMat;
    driverMirrors.car=null;
  }
  if(!active)return;
  const d=driverMirrors||(driverMirrors=makeDriverMirrors()),{target}=d;
  const body=c.rig.children[0],mounts=c.T._drv.mirrors;
  const high=q>1&&!!mounts?.[0];
  if(d.car!==c||d.split.value!==high){
    d.car=c;d.split.value=high;d.next=0;d.mask=0;
    target.setSize(high?512:256,high?320:80);
    target.scissorTest=high;
  }
  body.material=d.material;
  let mask=1;
  if(high){
    // Only paint panes that can be seen, refreshing newly exposed ones
    // immediately when the driver turns their head.
    camera.updateMatrixWorld();
    d.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(c.rig.matrixWorld);
    d.frustum.setFromProjectionMatrix(d.projection);
    mask=0;
    if(mirrorVisible(d,mounts[0].outline))mask|=1;
    if(mirrorVisible(d,mounts[-1].outline))mask|=2;
    if(mirrorVisible(d,mounts[1].outline))mask|=4;
  }
  const fresh=mask&~d.mask;
  d.mask=mask;
  // Keep the normal refresh deadline when filling a newly visible pane.
  if(now<d.next)mask=fresh;
  if(!mask||(!high&&d.next&&!(REFL.tick&1)))return;
  if(now>=d.next)d.next=now+(high?1000/15:125);
  if(high&&!d.crowd)d.crowd=mirrorCrowd();
  // Use the regular paint material during capture. This lets the door
  // views see the actual body without sampling the texture being drawn.
  const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
  const visible=c.obj.visible,glints=glU.glN.value,scale=sky.scale.x,pass=REFL_PASS.value;
  try{
    body.material=carMat;renderer.shadowMap.autoUpdate=false;
    glU.glN.value=0;REFL_PASS.value=1;
    sky.scale.setScalar(.14);  // fit the 500 m sky dome inside the shorter draw distance
    if(mask&1){
      const rear=high?d.rear:d.wide;
      c.obj.visible=false;
      c.obj.getWorldQuaternion(rear.quaternion);
      c.obj.localToWorld(rear.position.set(0,c.T._drv.seat.top+.79,c.T.hl+.16));
      rear.rotateY(Math.PI);rear.rotateX(-.06);
      if(high){
        target.viewport.set(0,160,512,160);target.scissor.copy(target.viewport);
        d.crowd(rear);
      }
      renderer.setRenderTarget(target);renderer.render(scene,rear);
    }
    c.obj.visible=visible;
    for(let side=-1;side<=1;side+=2){
      if(!(mask&(side<0?2:4)))continue;
      const wing=d.wing;
      wing.position.fromArray(mounts[side].center).applyMatrix4(c.rig.matrixWorld);
      c.rig.getWorldQuaternion(wing.quaternion);
      wing.rotateY(Math.PI+side*.49);wing.rotateX(-.085);
      target.viewport.set(side<0?0:256,0,256,160);target.scissor.copy(target.viewport);
      d.crowd(wing);
      renderer.setRenderTarget(target);renderer.render(scene,wing);
    }
  }finally{
    body.material=d.material;
    if(d.crowd)d.crowd(null);
    renderer.setRenderTarget(old);sky.scale.setScalar(scale);
    glU.glN.value=glints;REFL_PASS.value=pass;
    renderer.shadowMap.autoUpdate=shadows;c.obj.visible=visible;
  }
}
export {driverMirrors,mirrorCrowd,makeDriverMirrors,mirrorVisible,updateDriverMirrors};

/* One wide view from the tail of the car. Reproject it into three smaller
   views so cars near the edges of the wide lens keep their proportions. */
import * as THREE from 'three';
import {OPT} from './util.js';
import {REFL,REFL_LAYER,REFL_PASS,TRAFFIC_LAYER,renderer,scene,sky} from './renderer.js';
import {carMat} from './textures.js';
import {cam} from './player.js';
import {glU,viewScene} from './index.js';

let driverMirrors=null;
function makeDriverMirrors(){
  // Horizontal and vertical half extents at unit depth are 1.44 and .45.
  const rear=new THREE.PerspectiveCamera(2*Math.atan(.45)*180/Math.PI,3.2,.12,85);
  rear.layers.set(REFL_LAYER);rear.layers.enable(TRAFFIC_LAYER);
  const target=new THREE.WebGLRenderTarget(1,1,{generateMipmaps:false});
  // Use the body's own inset glass, including its depth and any deformation.
  // Only the driver's car samples the live camera. The other cars keep chrome.
  const material=carMat.clone();
  material.customProgramCacheKey=()=>carMat.customProgramCacheKey()+'driverMirrors';
  material.onBeforeCompile=(sh,r)=>{
    carMat.onBeforeCompile(sh,r);
    sh.uniforms.rearView={value:target.texture};
    sh.fragmentShader='uniform sampler2D rearView;\n'+sh.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      if(vCarUv.y < -1.5){
        // Decode the three UV strips from mirrorparts.js.
        float side=floor((vCarUv.y+6.)/3.+.5);
        vec2 p=vec2((vCarUv.x-.6)*20.,vCarUv.y+6.-3.*side);
        float wing=abs(side);
        // Turn the door views out by 28 degrees and reverse the rear camera's X axis.
        float a=side*.49;
        float x=p.x*mix(.50,.41,wing);
        float depth=cos(a)-x*sin(a);
        vec2 ray=vec2(sin(a)+x*cos(a),p.y*mix(.145,.25,wing))/depth;
        vec2 st=.5+ray*vec2(-.5/1.44,.5/.45);
        vec3 glass=texture2D(rearView,st).rgb*vec3(.91,.97,1.);
        glass+=vec3(.014,.024,.036)+.03*max(0.,p.y);
        gl_FragColor=vec4(glass,1.);
        return;
      }`);
  };
  return {material,rear,target,car:null,next:0};
}

// A person in the rear camera is only a few pixels wide. Fit a simple
// rounded shape to each animated part using its existing pose and colour.
// Keep the main crowd buffers intact, including any people facing the driver.
function mirrorCrowd(rear){
  const mesh=new THREE.InstancedMesh(new THREE.SphereGeometry(1,6,4),new THREE.MeshLambertMaterial(),1024);
  mesh.layers.set(TRAFFIC_LAYER);mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix=new THREE.Matrix4(),point=new THREE.Vector3(),color=new THREE.Color();
  const view=new THREE.Frustum(),shapes=new WeakMap();
  scene.add(mesh);
  return high=>{
    mesh.visible=high;
    if(!high)return;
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

function updateDriverMirrors(now=performance.now()){
  const c=cam.driver,q=OPT.refl;
  const active=cam.driverOn&&c&&q&&viewScene===scene;
  if(driverMirrors?.car&&(!active||driverMirrors.car!==c)){
    const oldBody=driverMirrors.car.rig.children[0];
    if(oldBody.material===driverMirrors.material)oldBody.material=carMat;
    driverMirrors.car=null;
  }
  if(!active)return;
  const d=driverMirrors||(driverMirrors=makeDriverMirrors()),{rear,target}=d;
  if(d.car!==c){d.car=c;d.next=0;}
  c.rig.children[0].material=d.material;
  const width=q>1?512:256;
  // On Low, use the frames that skip the environment cube update.
  if(d.next&&target.width===width&&(now<d.next||q===1&&!(REFL.tick&1)))return;
  target.setSize(width,width/3.2);
  d.next=now+(q>1?1000/15:125);
  c.obj.getWorldQuaternion(rear.quaternion);
  c.obj.localToWorld(rear.position.set(0,c.T._drv.seat.top+.79,c.T.hl+.16));
  rear.rotateY(Math.PI);rear.rotateX(-.06);
  if(q>1&&!d.crowd)d.crowd=mirrorCrowd(rear);
  if(d.crowd)d.crowd(q>1);
  // Only scenery and traffic have these layers. Neither the mirrors nor
  // instruments can sample their own render target. Reuse the main shadows.
  const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
  const visible=c.obj.visible,glints=glU.glN.value,scale=sky.scale.x,pass=REFL_PASS.value;
  try{
    c.obj.visible=false;renderer.shadowMap.autoUpdate=false;
    glU.glN.value=0;REFL_PASS.value=1;
    sky.scale.setScalar(.14);  // fit the 500 m sky dome inside the shorter draw distance
    renderer.setRenderTarget(target);renderer.render(scene,rear);
  }finally{
    renderer.setRenderTarget(old);sky.scale.setScalar(scale);
    glU.glN.value=glints;REFL_PASS.value=pass;
    renderer.shadowMap.autoUpdate=shadows;c.obj.visible=visible;
  }
}
export {driverMirrors,mirrorCrowd,makeDriverMirrors,updateDriverMirrors};

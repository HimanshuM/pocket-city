/* One wide view from the tail of the car. Reproject it into three smaller
   views so cars near the edges of the wide lens keep their proportions. */
import * as THREE from 'three';
import {OPT,clamp} from './util.js';
import {REFL,REFL_LAYER,REFL_PASS,TRAFFIC_LAYER,renderer,scene,sky} from './renderer.js';
import {cam} from './player.js';
import {glU,viewScene} from './index.js';

let driverMirrors=null;
function makeDriverMirrors(){
  // Horizontal and vertical half extents at unit depth are 1.44 and .45.
  const rear=new THREE.PerspectiveCamera(2*Math.atan(.45)*180/Math.PI,3.2,.12,85);
  rear.layers.set(REFL_LAYER);rear.layers.enable(TRAFFIC_LAYER);
  const target=new THREE.WebGLRenderTarget(1,1,{generateMipmaps:false});
  const material=new THREE.ShaderMaterial({
    uniforms:{rearView:{value:target.texture}},
    vertexShader:`
      attribute float side;
      varying vec3 mirror;
      void main(){
        mirror=vec3(uv,side);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D rearView;
      varying vec3 mirror;
      void main(){
        if(mirror.z>1.5){gl_FragColor=vec4(.07,.08,.09,1.);return;}
        vec2 p=mirror.xy;
        float wing=abs(mirror.z);
        // Rounded rubber surround with a fine metal lip.
        float aspect=mix(3.38,1.58,wing),radius=mix(.28,.54,wing);
        vec2 q=(abs(p)-1.)*vec2(aspect,1.)+radius;
        float edge=radius-length(max(q,0.))-min(0.,max(q.x,q.y));
        if(edge<0.)discard;
        vec3 trim=vec3(.045,.055,.065)+.04*p.y;
        trim+=vec3(.20,.22,.23)*(1.-smoothstep(.0,.035,abs(edge-.11)));
        // Turn the door views out by 28 degrees. The backwards-facing
        // camera's right is the driver's left, so reverse the sample in X.
        float a=mirror.z*.49;
        float x=p.x*mix(.50,.41,wing);
        float depth=cos(a)-x*sin(a);
        vec2 ray=vec2(sin(a)+x*cos(a),p.y*mix(.145,.25,wing))/depth;
        vec2 st=.5+ray*vec2(-.5/1.44,.5/.45);
        vec3 glass=texture2D(rearView,st).rgb*vec3(.91,.97,1.);
        glass+=vec3(.014,.024,.036)+.03*max(0.,p.y);
        gl_FragColor=vec4(mix(trim,glass,smoothstep(.13,.16,edge)),1.);
      }`
  });
  const mesh=new THREE.Mesh(new THREE.BufferGeometry(),material);
  mesh.matrixAutoUpdate=false;scene.add(mesh);
  return {mesh,rear,target,car:null,next:0};
}

function fitDriverMirrors(geometry,c){
  const {x,y,z,roof,front}=c.T.mirrors,seat=c.T._drv.seat;
  const positions=[],uv=[],sides=[],indices=[];
  function quad(side,left,right){
    const i=sides.length;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      positions.push(...(u<0?left:right)(v));uv.push(u,v);sides.push(side);
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function pane(side,cx,cy,cz,w,h,angle){
    const end=u=>v=>[cx+u*w*Math.cos(angle)/2,cy+v*h/2,cz-u*w*Math.sin(angle)/2];
    quad(side,end(-1),end(1));
  }
  for(const s of [-1,1]){
    const angle=Math.atan2(s*x+.37,seat.hz+.015-z);
    // Stand proud of the curved housing, measured along the pane's normal.
    const tilt=-angle*.64-s*.14;
    pane(s,s*x+.047*Math.sin(tilt),y,z+.047*Math.cos(tilt),.224,.142,tilt);
  }
  // The open roadster carries the mirror on the top rail of its windscreen.
  const open=roof==null,top=open?1.351:roof-.022;
  const cy=open?1.337:Math.min(top-.073,seat.top+.984);
  const cz=open?-.222:seat.hz-clamp(seat.hz-front+.08,.42,.74);
  const stem=u=>v=>[-.055+u*.012,v<0?cy+.04:top,v<0?cz-.012:(front??-.294)+.025];
  quad(2,stem(-1),stem(1));
  pane(0,-.055,cy,cz,.306,.091,-.34);
  if(geometry.attributes.position){
    const pos=geometry.attributes.position;
    pos.array.set(positions);pos.needsUpdate=true;
    geometry.computeBoundingSphere();return;
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('side',new THREE.Float32BufferAttribute(sides,1));
  geometry.setIndex(indices);geometry.computeBoundingSphere();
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
  if(!cam.driverOn||!c?.T.mirrors||!q||viewScene!==scene){
    if(driverMirrors){driverMirrors.mesh.visible=false;driverMirrors.car=null;}
    return;
  }
  const d=driverMirrors||(driverMirrors=makeDriverMirrors()),{mesh,rear,target}=d;
  if(d.car!==c){
    fitDriverMirrors(mesh.geometry,c);
    d.car=c;mesh.visible=true;d.next=0;
  }
  // Follow the sprung body every frame, even when reusing the previous picture.
  mesh.matrix.copy(c.rig.matrixWorld);mesh.matrixWorldNeedsUpdate=true;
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
export {driverMirrors,mirrorCrowd,makeDriverMirrors,fitDriverMirrors,updateDriverMirrors};

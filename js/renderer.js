/* ---------- renderer, scene, camera ---------- */
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('stage').appendChild(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfe3ff, 70, R*CH - 12);
const camera = new THREE.PerspectiveCamera(62, innerWidth/innerHeight, 0.3, 800);
const hemi = new THREE.HemisphereLight(0xd6ecff, 0x5a4a3a, 0.6); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:1,far:420});
sun.shadow.bias = -0.0006; scene.add(sun, sun.target);

/* sky dome with sun glow */
const skyMat = new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false, fog:false,
  uniforms:{top:{value:new THREE.Color()},hor:{value:new THREE.Color()},glow:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,1,0)},moonDir:{value:new THREE.Vector3(0,1,0)},moonAmt:{value:0}},
  vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform vec3 top,hor,glow,sunDir,moonDir;uniform float moonAmt;varying vec3 vP;void main(){float h=clamp(vP.y,0.0,1.0);vec3 c=mix(hor,top,pow(h,0.55));float s=max(dot(normalize(vP),normalize(sunDir)),0.0);c+=glow*(pow(s,8.0)*0.55+pow(s,700.0)*1.6);float m=max(dot(normalize(vP),moonDir),0.0);c+=vec3(0.86,0.9,1.0)*moonAmt*(smoothstep(0.99955,0.9997,m)*1.1+pow(m,400.0)*0.18+pow(m,30.0)*0.05);gl_FragColor=vec4(c,1.0);}'});
const sky = new THREE.Mesh(new THREE.SphereGeometry(500,24,12), skyMat); sky.renderOrder=-2; scene.add(sky);
const starMat = new THREE.PointsMaterial({color:0xffffff,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
{const sr=rng(5),sp=[];for(let i=0;i<700;i++){const y=0.08+sr()*0.92,a=sr()*Math.PI*2,q=Math.sqrt(1-y*y);sp.push(Math.cos(a)*q*450,y*450,Math.sin(a)*q*450);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));var stars=new THREE.Points(g,starMat);stars.renderOrder=-1;scene.add(stars);}

/* speed blur: above ~78 km/h the frame is drawn into an off-screen image first, then onto the screen with a
   20-sample zoom blur: pixels smear toward the horizon point ahead, everywhere except a small zone around
   your own car. Below that speed the frame goes straight to the screen, so the effect costs nothing then. */
const blurRT=renderer.capabilities.isWebGL2?new THREE.WebGLMultisampleRenderTarget(1,1):new THREE.WebGLRenderTarget(1,1);
/* bloom (high quality only): the brightest parts of the frame are picked out at quarter size, blurred, blurred again at
   eighth size for a wide soft glow, and added back on top, so lit windows, lamps and headlights bleed light. */
const bloomRT=[4,4,8,8].map(()=>new THREE.WebGLRenderTarget(1,1,{depthBuffer:false}));  // quarter A/B, eighth A/B
const fsVert='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
// bright pass: 4 taps spread over the 4x4 pixels each quarter-size pixel covers (no flicker), kept above a soft threshold
const brightMat=new THREE.ShaderMaterial({uniforms:{tex:{value:null},px:{value:new THREE.Vector2()},thr:{value:0.8}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tex;uniform vec2 px;uniform float thr;varying vec2 vUv;
void main(){vec3 c=(texture2D(tex,vUv+px*vec2(-1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(-1.0,1.0)).rgb+texture2D(tex,vUv+px).rgb)*0.25;
  float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(thr,thr+0.25,l),1.0);}`});
// a 9-tap gaussian blur in one direction (5 texture reads, using the hardware's in-between filtering)
const gaussMat=new THREE.ShaderMaterial({uniforms:{tex:{value:null},dir:{value:new THREE.Vector2()}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tex;uniform vec2 dir;varying vec2 vUv;
void main(){vec3 c=texture2D(tex,vUv).rgb*0.227;
  c+=(texture2D(tex,vUv+dir*1.385).rgb+texture2D(tex,vUv-dir*1.385).rgb)*0.316;
  c+=(texture2D(tex,vUv+dir*3.231).rgb+texture2D(tex,vUv-dir*3.231).rgb)*0.0703;gl_FragColor=vec4(c,1.0);}`});
const copyMat=new THREE.ShaderMaterial({uniforms:{tex:{value:null}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:'uniform sampler2D tex;varying vec2 vUv;void main(){gl_FragColor=texture2D(tex,vUv);}'});
const blurMat=new THREE.ShaderMaterial({uniforms:{tex:{value:blurRT.texture},amt:{value:0},carUv:{value:new THREE.Vector2(0.5,0.4)},carRad:{value:0},aspect:{value:1},
    b1:{value:bloomRT[0].texture},b2:{value:bloomRT[2].texture},bAmt:{value:0}},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  // Streaks radiate from the horizon point ahead (a little above the middle) and have a minimum length, so the
  // road ahead and cross traffic blur too. The sharp zone is a circle around the car's spot on screen (carUv,
  // carRad, measured in screen heights). A per-pixel jitter on the sample positions hides banding.
  // (this final pass also adds the bloom on top: b1 tight glow, b2 wide glow)
  fragmentShader:`uniform sampler2D tex,b1,b2;uniform float amt,carRad,aspect,bAmt;uniform vec2 carUv;varying vec2 vUv;
void main(){vec4 c=vec4(0.0);
  if(amt>0.0005){vec2 d=vUv-vec2(0.5,0.56);float r=max(length(d),1e-4);
  float k=amt*smoothstep(carRad,carRad*1.7,length((vUv-carUv)*vec2(aspect,1.0)));
  vec2 off=d/r*max(r,0.1)*k;
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  for(int i=0;i<20;i++)c+=texture2D(tex,vUv-off*(float(i)+j)/20.0);c/=20.0;}
  else c=texture2D(tex,vUv);
  c.rgb+=(texture2D(b1,vUv).rgb*0.7+texture2D(b2,vUv).rgb*0.9)*bAmt;gl_FragColor=vec4(c.rgb,1.0);}`});
const blurScene=new THREE.Scene(),blurCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),_bs=new THREE.Vector2(),_cv=new THREE.Vector3();
const fsQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),blurMat);fsQuad.frustumCulled=false;blurScene.add(fsQuad);
// draw one full-screen pass with material m into target rt (null = the screen)
function fsPass(m,rt){fsQuad.material=m;renderer.setRenderTarget(rt);renderer.render(blurScene,blurCam);}
let bloomAmt=0,bloomThr=0.8;  // set by updateSky: stronger, with a lower threshold, at night
function renderBloom(){
  const [qa,qb,ea,eb]=bloomRT,w=_bs.x,h=_bs.y;
  for(const [rt,d] of [[qa,4],[qb,4],[ea,8],[eb,8]]){const W=Math.max(1,Math.floor(w/d)),H=Math.max(1,Math.floor(h/d));if(rt.width!==W||rt.height!==H)rt.setSize(W,H);}
  brightMat.uniforms.tex.value=blurRT.texture;brightMat.uniforms.px.value.set(1/w,1/h);brightMat.uniforms.thr.value=bloomThr;fsPass(brightMat,qa);
  const blur=(a,b)=>{const g=gaussMat.uniforms;g.tex.value=a.texture;g.dir.value.set(1/a.width,0);fsPass(gaussMat,b);g.tex.value=b.texture;g.dir.value.set(0,1/a.height);fsPass(gaussMat,a);};
  blur(qa,qb);
  copyMat.uniforms.tex.value=qa.texture;fsPass(copyMat,ea);blur(ea,eb);blur(ea,eb);  // wider: eighth size, blurred twice
  fsQuad.material=blurMat;
}
/* reflections: a small 360° snapshot of the world round you (a cube map: six square pictures, up, down and four ways
   round), which shiny materials reflect (carMat: paint, chrome and glass). A hidden six-way camera (REFL.cam) at your
   car, or at the camera on foot, sees only what's on layer REFL_LAYER (the sky, ground, sea, the blocks' buildings, lit
   windows and hills, the distant skyline: no cars, people, props, halos or rain), one of its six pictures at a time. It draws into one snapshot
   while the materials read the other, and the two swap when all six are done (a material must never read the picture
   being drawn into). Each picture is ~45 draw calls (only buildings, lit windows and hills within REFL_FAR). The
   Reflections setting, OPT.refl: 0 off (the sky's colours only), 1 low (64 px, a picture every other frame), 2 high
   (128 px, a picture a frame: the whole snapshot ~10 times a second). reflAmt stays 0 until the first one is whole. */
const REFL_LAYER=1,REFL_FAR=180;
const REFL={rt:[],cam:null,face:0,size:0,tick:0,pos:new THREE.Vector3(),
  u:{reflCube:{value:null},reflAmt:{value:0},reflPos:{value:new THREE.Vector3()}}};
[hemi,sun,sky].forEach(o=>o.layers.enable(REFL_LAYER));  // (lights too: a light the camera's layers miss doesn't light anything)
function reflSetup(size){
  REFL.rt.forEach(t=>t.dispose());
  REFL.rt=[0,1].map(()=>new THREE.WebGLCubeRenderTarget(size,{format:THREE.RGBAFormat,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter}));
  if(!REFL.cam){REFL.cam=new THREE.CubeCamera(0.5,520,REFL.rt[0]);REFL.cam.children.forEach(c=>c.layers.set(REFL_LAYER));}
  REFL.size=size;REFL.face=0;REFL.u.reflCube.value=REFL.rt[0].texture;REFL.u.reflAmt.value=0;
}
reflSetup(16);  // (a tiny placeholder, so the materials always have a picture to read)
const _rp=new THREE.Vector3();
function reflUpdate(){
  const q=OPT.refl|0;
  if(!q||viewScene!==scene){REFL.u.reflAmt.value=0;REFL.face=0;return;}
  const size=q>1?128:64;if(REFL.size!==size)reflSetup(size);
  if(q<2&&(++REFL.tick&1))return;
  if(REFL.face===0){const c=player.car;
    if(c)_rp.set(c.obj.position.x,c.obj.position.y+1.2,c.obj.position.z);else _rp.copy(camera.position);
    REFL.pos.copy(_rp);REFL.cam.position.copy(_rp);REFL.cam.updateMatrixWorld(true);}
  // only the blocks within REFL_FAR: further off they're small, blurred and mostly fog in a reflection
  const p=REFL.pos,ff=Math.min(scene.fog.far,REFL_FAR),hid=[];
  for(const ch of chunks.values()){const x0=ch.cx*CH,z0=ch.cz*CH,dx=Math.max(x0-p.x,0,p.x-x0-CH),dz=Math.max(z0-p.z,0,p.z-z0-CH);
    if(ch.grp.visible&&dx*dx+dz*dz>ff*ff){ch.grp.visible=false;hid.push(ch.grp);}}
  // (the shadow map was drawn for the main view; the scene's matrices were brought up to date last frame)
  const sm=renderer.shadowMap.autoUpdate,au=scene.autoUpdate;renderer.shadowMap.autoUpdate=false;scene.autoUpdate=false;
  const tgt=REFL.rt[1];
  const i=REFL.face;tgt.texture.generateMipmaps=i===5;  // (the blurred copies: once, with the last picture)
  renderer.setRenderTarget(tgt,i);renderer.render(scene,REFL.cam.children[i]);
  if(++REFL.face===6){REFL.face=0;REFL.rt.reverse();REFL.u.reflCube.value=REFL.rt[0].texture;REFL.u.reflPos.value.copy(p);REFL.u.reflAmt.value=1;}
  renderer.shadowMap.autoUpdate=sm;scene.autoUpdate=au;renderer.setRenderTarget(null);
  hid.forEach(g=>g.visible=true);
}
function renderFrame(){
  reflUpdate();
  // builds from 78 km/h (21.8 m/s), with an extra notch above 121 km/h (33.6 m/s); full blur only at the
  // sports car's top speed (148 km/h), so slow cars like the van get very little
  const c=player.car,sp=c?Math.hypot(c.v,c.vl):0,amt=OPT.blur?0.12*clamp((sp-21.8)/19.3,0,1)+0.07*clamp((sp-33.6)/7.5,0,1):0,bloom=OPT.bloom&&bloomAmt>0.01;
  if(amt<0.002&&!bloom){renderer.render(viewScene,camera);return;}
  renderer.getDrawingBufferSize(_bs);if(blurRT.width!==_bs.x||blurRT.height!==_bs.y)blurRT.setSize(_bs.x,_bs.y);
  renderer.setRenderTarget(blurRT);renderer.render(viewScene,camera);
  if(bloom)renderBloom();
  const u=blurMat.uniforms;u.bAmt.value=bloom?bloomAmt:0;u.amt.value=amt;
  if(amt<0.002){fsPass(blurMat,null);return;}
  // where the car is on screen and how big it looks: a 2.2 m radius at its distance from the camera
  _cv.copy(c.obj.position);_cv.y+=0.8;const dist=_cv.distanceTo(camera.position);_cv.project(camera);
  u.carUv.value.set(_cv.x*0.5+0.5,_cv.y*0.5+0.5);u.carRad.value=_cv.z<1?2.2/(2*dist*Math.tan(camera.fov*Math.PI/360)):0;
  u.aspect.value=camera.aspect;fsPass(blurMat,null);
}

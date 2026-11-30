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
function renderFrame(){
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

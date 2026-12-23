/* ---------- renderer, scene, camera ---------- */
import {lightingArt,installAir,updateAir} from './lighting.js';
import {showFittings} from './distance.js';
import {poseContacts,poseCrowds,posePlayer} from './visuals.js';
import * as THREE from 'three';
import {$,CH,OPT,R,clamp,rng,smooth} from './util.js';
import {cam,chunks,freeCars,glU,goldH,groundY,murk,player,seaUnder,spaceUnder,traffic,updateDriverMirrors,viewScene} from './index.js';  // (files loaded later: index.js runs every module in order)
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
// Orthographic depth is linear. Scale the offsets with the actual texel
// footprint and cap them for the lower resolution setting.
function fitShadowBias(shadow){
  const c=shadow.camera,texel=(c.right-c.left)/shadow.mapSize.x;
  shadow.bias=-Math.min(.07,.5*texel)/(c.far-c.near);
  shadow.normalBias=Math.min(.032,.32*texel);
}
fitShadowBias(sun.shadow);
scene.add(sun, sun.target);
/* sharper shadows near you (Shadows: High): the sun's shadow map covers 180 m round you, ~9 cm a texel, so shadows up
   close were blocky. A second light the same way as the sun (sunNear, no brightness of its own) casts a fine shadow
   map over SUN_NEAR m either side of a point a little ahead of you (nearShadowFollow, js/daynight.js, snapped to its
   texels so the edges don't crawl as you move). three.js's shadow code is patched once here (sunShadow): the sun's
   light uses the fine map inside its square, fading to the wide one toward its edges, so there's no seam, and the
   second light's own shadow is never applied (it adds no light anyway). Both settings fade the outer map to daylight. */
const SUN_NEAR=24;
const sunNear=new THREE.DirectionalLight(0xffffff,0);sunNear.shadow.mapSize.set(2048,2048);
Object.assign(sunNear.shadow.camera,{left:-SUN_NEAR,right:SUN_NEAR,top:SUN_NEAR,bottom:-SUN_NEAR,near:1,far:420});
fitShadowBias(sunNear.shadow);scene.add(sunNear,sunNear.target);
/* Light adds up as light does (the colour pipeline, 2026-12-11). The numbers in the picture say how bright a thing
   looks, which is about the square root of how much light comes off it; the game's colours and lights are all chosen
   as such numbers. Adding the sun's and the sky's share as they were (c x (sun x facing + sky)) made half-lit
   surfaces too dark and several lights together too bright. Now each share is turned into light (squared), added,
   and turned back (lcLight, in every Lambert and Phong material's shader, patched into three.js's own here):
     shade (no sun: id) and full sun (id + albedo x sun) look exactly as before, so every look tuned so far holds;
     in between (a face turning from the sun, a shadow's soft edge, a cloud's shadow) it's the true mix of the two.
   Written without dividing: id^2 + dd x (2 id + albedo x sun), dd the sun's share as it falls here.
   Lamps and headlights (js/nightlights.js) add the same way. The car cabin and the facade's window frames use it too
   (js/textures.js). Nothing else changes: colours, fog and glows stay as they were. */
const LC_GLSL=`
vec3 lcLight(vec3 dd,vec3 id,vec3 alb){vec3 s=vec3(0.0);
#if NUM_DIR_LIGHTS > 0
  for(int i=0;i<NUM_DIR_LIGHTS;i++)s+=directionalLights[i].color;
#endif
  return sqrt(max(id*id+dd*(2.0*id+alb*s),vec3(0.0)));}
`;
for(const k of ['lambert','phong']){const L=THREE.ShaderLib[k],a='vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse';
  if(!L.fragmentShader.includes(a)){console.warn('light sums: three.js '+k+' shader not as expected, left alone');continue;}
  L.fragmentShader=L.fragmentShader.replace('void main() {',LC_GLSL+'void main() {').replace(a,'vec3 outgoingLight = lcLight( reflectedLight.directDiffuse, reflectedLight.indirectDiffuse, diffuseColor.rgb )');}
{const C=THREE.ShaderChunk;
  C.shadowmap_pars_fragment+=`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float mapEdge(vec4 coord){
  vec3 c=coord.xyz/coord.w;
  vec3 edge=min(c,1.0-c);
  return min(min(edge.x,edge.y),edge.z);
}
float sunShadow(){
  // Only sample both PCF kernels in the overlap.
  #if NUM_DIR_LIGHT_SHADOWS > 1
    float w=smoothstep(.02,.12,mapEdge(vDirectionalShadowCoord[1]));
    float fine=1.0;
    if(w>0.0){
      DirectionalLightShadow n=directionalLightShadows[1];
      fine=getShadow(directionalShadowMap[1],n.shadowMapSize,n.shadowBias,n.shadowRadius,vDirectionalShadowCoord[1]);
      if(w>=1.0)return fine;
    }
  #endif
  float coverage=smoothstep(.002,.10,mapEdge(vDirectionalShadowCoord[0]));
  float wide=1.0;
  if(coverage>0.0){
    DirectionalLightShadow f=directionalLightShadows[0];
    wide=mix(1.0,getShadow(directionalShadowMap[0],f.shadowMapSize,f.shadowBias,f.shadowRadius,vDirectionalShadowCoord[0]),coverage);
  }
  #if NUM_DIR_LIGHT_SHADOWS > 1
    return mix(wide,fine,w);
  #else
    return wide;
  #endif
}
#endif
`;
  const m=C.shadowmask_pars_fragment,a=m.indexOf('\tDirectionalLightShadow directionalLight;'),b=m.indexOf('#pragma unroll_loop_end',a)+'#pragma unroll_loop_end'.length;
  const l=C.lights_fragment_begin,s0=l.indexOf('\t\tdirectLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ]'),s1=l.indexOf('\n',s0);
  if(a<0||s0<0)console.warn('sharper shadows: three.js shadow code not as expected, left alone');
  else{
    C.shadowmask_pars_fragment=m.slice(0,a)+'\tshadow *= receiveShadow ? sunShadow() : 1.0;\n'+m.slice(b);
    C.lights_fragment_begin=l.slice(0,s0)+'#if UNROLLED_LOOP_INDEX == 0\n\t\tdirectLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? sunShadow() : 1.0;\n#endif'+l.slice(s1);
  }
}

/* sky dome with sun glow */
// (skyAdd: the wide glows round the sun are added only as far as there's room below white, so the sky round a low sun
// keeps its colour and its clouds instead of burning out to a flat white patch; only the sun's own disc goes to white)
// (the moon: a disc in its own frame, mq, with darker seas from a little noise, darker toward its rim, and lit from moonPh, the
// way the light falls across it: between gibbous and full, set in js/daynight.js)
const skyMat = new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false, fog:false,
  uniforms:{top:{value:new THREE.Color()},hor:{value:new THREE.Color()},glow:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,1,0)},moonDir:{value:new THREE.Vector3(0,1,0)},moonAmt:{value:0},moonPh:{value:new THREE.Vector3(0.3,0.1,1).normalize()},mist:{value:0},gold:{value:0}},
  vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform vec3 top,hor,glow,sunDir,moonDir,moonPh;uniform float moonAmt,mist,gold;varying vec3 vP;float mnH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float mnN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mnH(i),mnH(i+vec2(1.0,0.0)),f.x),mix(mnH(i+vec2(0.0,1.0)),mnH(i+vec2(1.0,1.0)),f.x),f.y);}vec3 skyAdd(vec3 c,vec3 g){return c+g*clamp(1.0-c/0.96,0.0,1.0);}void main(){float h=clamp(vP.y,0.0,1.0);vec3 c=mix(hor,top,pow(h,0.55));float s=max(dot(normalize(vP),normalize(sunDir)),0.0);c=skyAdd(c,glow*pow(s,8.0)*0.55);vec3 gdv=normalize(vP);float az=dot(normalize(gdv.xz+vec2(1e-5)),normalize(sunDir.xz+vec2(1e-5))),hb=pow(1.0-h,3.0);c=mix(c,glow*vec3(1.0,0.74,0.52)+hor*0.25,gold*hb*pow(0.5+0.5*az,2.5)*0.55);c+=vec3(0.2,0.09,0.17)*gold*hb*pow(0.5-0.5*az,2.0)*(0.3+dot(hor,vec3(0.4)));c=skyAdd(c,glow*pow(s,3.0)*0.3*gold);c+=glow*pow(s,700.0)*1.6;float m=max(dot(gdv,moonDir),0.0);vec3 mr=normalize(cross(moonDir,vec3(0.0,1.0,0.0))),mu=cross(mr,moonDir);vec2 mq=vec2(dot(gdv,mr),dot(gdv,mu))/0.027;float md=dot(mq,mq),ml=0.0;vec3 mc=vec3(0.56,0.58,0.64);if(md<1.0&&m>0.0){vec3 mn=vec3(mq,sqrt(1.0-md));float mar=mnN(mq*2.1+vec2(3.7,1.9))*0.55+mnN(mq*4.7+vec2(8.3,5.1))*0.3+mnN(mq*10.0)*0.15;ml=(1.0-smoothstep(0.88,1.0,md))*smoothstep(-0.06,0.14,dot(mn,moonPh));mc*=(1.0-0.42*smoothstep(0.4,0.58,mar))*(0.78+0.22*mn.z);}c+=moonAmt*(mc*ml+vec3(0.86,0.9,1.0)*(pow(m,400.0)*0.16+pow(m,30.0)*0.05));gl_FragColor=vec4(c,1.0);}'});
const sky = new THREE.Mesh(new THREE.SphereGeometry(500,24,12), skyMat); sky.renderOrder=-2; scene.add(sky);
const starMat = new THREE.PointsMaterial({color:0xffffff,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
{const sr=rng(5),sp=[];for(let i=0;i<700;i++){const y=0.08+sr()*0.92,a=sr()*Math.PI*2,q=Math.sqrt(1-y*y);sp.push(Math.cos(a)*q*450,y*450,Math.sin(a)*q*450);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));var stars=new THREE.Points(g,starMat);stars.renderOrder=-1;scene.add(stars);}

/* speed blur: above ~78 km/h the frame is drawn into an off-screen image first, then onto the screen with a
   20-sample zoom blur: pixels smear toward the horizon point ahead, everywhere except a small zone around
   your own car. Below that speed the frame goes straight to the screen, so the effect costs nothing then. */
// (half floats where the graphics card can draw into them, so things brighter than white aren't cut off before the
// film look's soft highlights, below, squeeze them in)
const FILM_HDR=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
// (stencilBuffer: only for the depth it brings with it, 24 bits instead of three.js's 16 for a render target. With 16
// a step of depth is 25 m at 700 m, so seen from above (the mountain's top, a helicopter) the far land lost to the
// sea under it and the islands looked like open water; drawn straight to the screen it was always 24)
const blurRT=renderer.capabilities.isWebGL2?new THREE.WebGLMultisampleRenderTarget(1,1,{type:FILM_HDR?THREE.HalfFloatType:THREE.UnsignedByteType,stencilBuffer:true}):new THREE.WebGLRenderTarget(1,1,{stencilBuffer:true});
/* bloom (high quality only): the brightest parts of the frame are picked out at quarter size, blurred, blurred again at
   eighth size for a wide soft glow, and added back on top, so lit windows, lamps and headlights bleed light. */
const bloomRT=[4,4,8,8].map(()=>new THREE.WebGLRenderTarget(1,1,{depthBuffer:false}));  // quarter A/B, eighth A/B
const fsVert='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
// bright pass: 4 taps spread over the 4x4 pixels each quarter-size pixel covers (no flicker), kept above a soft threshold
const brightMat=new THREE.ShaderMaterial({uniforms:{tex:{value:null},px:{value:new THREE.Vector2()},thr:{value:0.8}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tex;uniform vec2 px;uniform float thr;varying vec2 vUv;
void main(){vec3 c=min((texture2D(tex,vUv+px*vec2(-1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(-1.0,1.0)).rgb+texture2D(tex,vUv+px).rgb)*0.25,1.0);  // (as bright as white at most: the glow is the same with or without the half-float picture)
  float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(thr,thr+0.25,l),1.0);}`});
// a 9-tap gaussian blur in one direction (5 texture reads, using the hardware's in-between filtering)
const gaussMat=new THREE.ShaderMaterial({uniforms:{tex:{value:null},dir:{value:new THREE.Vector2()}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tex;uniform vec2 dir;varying vec2 vUv;
void main(){vec3 c=texture2D(tex,vUv).rgb*0.227;
  c+=(texture2D(tex,vUv+dir*1.385).rgb+texture2D(tex,vUv-dir*1.385).rgb)*0.316;
  c+=(texture2D(tex,vUv+dir*3.231).rgb+texture2D(tex,vUv-dir*3.231).rgb)*0.0703;gl_FragColor=vec4(c,1.0);}`});
const copyMat=new THREE.ShaderMaterial({uniforms:{tex:{value:null}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:'uniform sampler2D tex;varying vec2 vUv;void main(){gl_FragColor=texture2D(tex,vUv);}'});
/* sun rays (golden hour, with the Glow setting): the bright sky round the sun (shaftMask, quarter size: what's brighter
   than shThr, fading with distance from the sun on screen) is smeared toward the sun (shaftMat: 24 steps along the
   line to sunUv), so light streams out between buildings and trees; the final pass adds it (shAmt). Two quarter-size
   passes, only while shAmt > 0. */
const shaftRT=[0,1].map(()=>new THREE.WebGLRenderTarget(1,1,{depthBuffer:false}));
const shaftMask=new THREE.ShaderMaterial({uniforms:{tex:{value:null},px:{value:new THREE.Vector2()},sunUv:{value:new THREE.Vector2()},aspect:{value:1},thr:{value:0.7}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tex;uniform vec2 px,sunUv;uniform float aspect,thr;varying vec2 vUv;
void main(){vec3 c=min((texture2D(tex,vUv+px*vec2(-1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(-1.0,1.0)).rgb+texture2D(tex,vUv+px).rgb)*0.25,1.0);
  float l=dot(c,vec3(0.3,0.55,0.15)),d=length((vUv-sunUv)*vec2(aspect,1.0));
  gl_FragColor=vec4(c*smoothstep(thr,thr+0.2,l)*exp(-d*2.2),1.0);}`});
const shaftMat=new THREE.ShaderMaterial({uniforms:{tex:{value:null},sunUv:{value:new THREE.Vector2()}},depthTest:false,depthWrite:false,vertexShader:fsVert,
  fragmentShader:`uniform sampler2D tex;uniform vec2 sunUv;varying vec2 vUv;
void main(){vec2 d=(sunUv-vUv)*0.9/24.0;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  vec2 p=vUv+d*j;vec3 c=vec3(0.0);float w=1.0,ws=0.0;
  for(int i=0;i<24;i++){c+=texture2D(tex,p).rgb*w;ws+=w;w*=0.93;p+=d;}gl_FragColor=vec4(c/ws,1.0);}`});
const blurMat=new THREE.ShaderMaterial({uniforms:{tex:{value:blurRT.texture},amt:{value:0},carUv:{value:new THREE.Vector2(0.5,0.4)},carRad:{value:0},aspect:{value:1},
    b1:{value:bloomRT[0].texture},b2:{value:bloomRT[2].texture},bAmt:{value:0},film:{value:0},sh:{value:shaftRT[1].texture},shAmt:{value:0}},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  // Streaks radiate from the horizon point ahead (a little above the middle) and have a minimum length, so the
  // road ahead and cross traffic blur too. The sharp zone is a circle around the car's spot on screen (carUv,
  // carRad, measured in screen heights). A per-pixel jitter on the sample positions hides banding.
  // (this final pass also adds the bloom on top: b1 tight glow, b2 wide glow, and with the Film look setting grades the
  // picture like a camera would: filmLook)
  fragmentShader:`uniform sampler2D tex,b1,b2,sh;uniform float amt,carRad,aspect,bAmt,film,shAmt;uniform vec2 carUv;varying vec2 vUv;
// the film look: brightness is let up a touch, then highlights from FILM_K up are squeezed in smoothly toward FILM_L
// instead of being cut off flat at white (each colour on its own, so very bright colours pale a little, as on film);
// a gentle S-curve (pivoting low, so night stays readable), a little more colour, warm highlights and cool shadows, and
// the corners a little darker
vec3 filmLook(vec3 c){
  c*=1.05;const float K=0.78,L=1.08;
  vec3 hi=K+(L-K)*(1.0-exp(-(c-K)/(L-K)));c=mix(c,hi,step(K,c));
  c=clamp(c,0.0,1.0);c+=0.2*(c-0.3)*c*(1.0-c)*4.0;
  float l=dot(c,vec3(0.2126,0.7152,0.0722));c=mix(vec3(l),c,1.12);
  c+=vec3(0.022,0.008,-0.02)*smoothstep(0.45,1.0,l)+vec3(-0.01,0.0,0.014)*(1.0-smoothstep(0.0,0.35,l));
  vec2 d=(vUv-0.5)*1.4;c*=1.0-0.13*pow(dot(d,d),1.5);
  return c;}
void main(){vec4 c=vec4(0.0);
  if(amt>0.0005){vec2 d=vUv-vec2(0.5,0.56);float r=max(length(d),1e-4);
  float k=amt*smoothstep(carRad,carRad*1.7,length((vUv-carUv)*vec2(aspect,1.0)));
  vec2 off=d/r*max(r,0.1)*k;
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  for(int i=0;i<20;i++)c+=texture2D(tex,vUv-off*(float(i)+j)/20.0);c/=20.0;}
  else c=texture2D(tex,vUv);
  {vec3 bl=(texture2D(b1,vUv).rgb*0.7+texture2D(b2,vUv).rgb*0.9)*bAmt;c.rgb=sqrt(max(c.rgb,0.0)*max(c.rgb,0.0)+bl*bl);}if(shAmt>0.0)c.rgb+=texture2D(sh,vUv).rgb*shAmt*(1.0-clamp(c.rgb,0.0,1.0)*0.85);if(film>0.5)c.rgb=filmLook(c.rgb);gl_FragColor=vec4(c.rgb,1.0);}`});
installAir(renderer,blurRT,blurMat);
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
  renderShafts(w,h);fsQuad.material=blurMat;
}
const _sd=new THREE.Vector3(),_cd=new THREE.Vector3();
function renderShafts(w,h){const B=blurMat.uniforms;B.shAmt.value=0;
  _sd.copy(skyMat.uniforms.sunDir.value).normalize();camera.getWorldDirection(_cd);
  const face=smooth(0.25,0.7,_cd.dot(_sd)),k=goldH*face*(1-0.85*murk);if(k<0.01||player.inside)return;
  _cv.copy(camera.position).addScaledVector(_sd,400).project(camera);
  const W=Math.max(1,Math.floor(w/4)),H=Math.max(1,Math.floor(h/4));for(const rt of shaftRT)if(rt.width!==W||rt.height!==H)rt.setSize(W,H);
  const M=shaftMask.uniforms,u=skyMat.uniforms,hl=u.hor.value.r*0.3+u.hor.value.g*0.55+u.hor.value.b*0.15;
  M.tex.value=blurRT.texture;M.px.value.set(1/w,1/h);M.sunUv.value.set(_cv.x*0.5+0.5,_cv.y*0.5+0.5);M.aspect.value=w/h;M.thr.value=Math.min(0.9,hl*0.85);fsPass(shaftMask,shaftRT[0]);
  shaftMat.uniforms.tex.value=shaftRT[0].texture;shaftMat.uniforms.sunUv.value.copy(M.sunUv.value);fsPass(shaftMat,shaftRT[1]);
  B.shAmt.value=0.7*k;}
/* reflections: a small 360° snapshot of the world round you (a cube map: six square pictures, up, down and four ways
   round), which shiny materials reflect (carMat: paint, chrome and glass). A hidden six-way camera (REFL.cam) at your
   car, or at the camera on foot, sees only what's on layer REFL_LAYER (the sky, ground, sea, the blocks' buildings, lit
   windows and hills, the distant skyline: no cars, people, props, halos or rain), one of its six pictures at a time.
   Three snapshots take turns (REFL.rt): the newest, the one before it, and the one being drawn (a material must never
   read the picture being drawn into); materials blend from the older to the newer (reflMix, 0 -> 1 while the next is
   drawn), so a new snapshot never pops in. Each picture is ~20-45 draw calls (only buildings, lit windows and hills
   within REFL_FAR). The Reflections setting, OPT.refl: 0 off (the sky's colours only), 1 low (64 px, a picture every
   other frame), 2 high (128 px, a picture a frame: a new snapshot ~10 times a second). reflAmt stays 0 until the
   first one is whole. */
const REFL_LAYER=1,REFL_FAR=180;
// Roads, vehicles and crowds in the driver's mirrors, separate from the scenery-only paint reflections.
const TRAFFIC_LAYER=3;
// (1 while a snapshot is being drawn: the sea is solid in it, js/shore.js: the snapshot doesn't see the props, so the sea bed
// showing through the shallows would be a dark hole, mirrored far across the water)
const REFL_PASS={value:0};
const REFL={rt:[],cam:null,face:0,size:0,tick:0,n:0,pos:new THREE.Vector3(),bmin:new THREE.Vector3(),bmax:new THREE.Vector3(),
  u:{reflAmt:{value:0},reflMix:{value:1},
    reflCube:{value:null},reflPos:{value:new THREE.Vector3()},reflMin:{value:new THREE.Vector3()},reflMax:{value:new THREE.Vector3()},
    reflPrev:{value:null},reflPrevPos:{value:new THREE.Vector3()},reflPrevMin:{value:new THREE.Vector3()},reflPrevMax:{value:new THREE.Vector3()}}};
[hemi,sun,sunNear,sky].forEach(o=>o.layers.enable(REFL_LAYER));  // (lights too: a light the camera's layers miss doesn't light anything)
function reflSetup(size){
  REFL.rt.forEach(t=>t.dispose());
  REFL.rt=[0,1,2].map(()=>new THREE.WebGLCubeRenderTarget(size,{format:THREE.RGBAFormat,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter}));
  if(!REFL.cam){REFL.cam=new THREE.CubeCamera(0.5,520,REFL.rt[0]);REFL.cam.children.forEach(c=>c.layers.set(REFL_LAYER));}
  const u=REFL.u;REFL.size=size;REFL.face=0;REFL.n=0;u.reflCube.value=REFL.rt[0].texture;u.reflPrev.value=REFL.rt[1].texture;u.reflAmt.value=0;
}
reflSetup(16);  // (a tiny placeholder, so the materials always have pictures to read)
const _rp=new THREE.Vector3();
/* the box the snapshot is projected onto: a flat window looks in nearly one direction, so read as if everything were
   far away it shows one or two of the snapshot's pixels (a plain tint). Instead materials pretend the world is a box
   round where the snapshot was taken, its walls the nearest building fronts east, west, north and south (from the
   blocks' solid boxes, within REFL_BAND either side of the line through it; REFL_OPEN where there's none), its floor
   the road: each point of a window then reflects the bit of facade it faces, and the picture slides as you move
   ("box projection"; reflBoxDir in js/textures.js). */
const REFL_BAND=4,REFL_OPEN=90;
// the shaders' side (carMat, facadeMat in js/textures.js): where the reflected ray r from P meets the box mn..mx round
// snapshot point o, as a direction from o (P within half a metre of the box counts: facades stand on its walls);
// reflAt blends the snapshot before into the newest at blur level b
const REFL_GLSL=`uniform samplerCube reflCube,reflPrev;uniform float reflAmt,reflMix;uniform vec3 reflPos,reflMin,reflMax,reflPrevPos,reflPrevMin,reflPrevMax;
vec3 reflBoxDir(vec3 P,vec3 r,vec3 o,vec3 mn,vec3 mx){if(all(greaterThan(P,mn-0.5))&&all(lessThan(P,mx+0.5))){vec3 ri=(step(0.0,r)*2.0-1.0)/max(abs(r),vec3(1e-4));
  vec3 tf=max((mx-P)*ri,(mn-P)*ri);return P+r*max(min(min(tf.x,tf.y),tf.z),0.0)-o;}return r;}
vec3 reflAt(vec3 P,vec3 r,float b){return mix(textureCube(reflPrev,reflBoxDir(P,r,reflPrevPos,reflPrevMin,reflPrevMax),b).rgb,textureCube(reflCube,reflBoxDir(P,r,reflPos,reflMin,reflMax),b).rgb,reflMix);}
`;
function reflBox(p,floorY){let e=REFL_OPEN,w=REFL_OPEN,s=REFL_OPEN,n=REFL_OPEN;const B=REFL_BAND,R2=(REFL_OPEN+CH)**2;
  for(const ch of chunks.values()){const dx=(ch.cx+0.5)*CH-p.x,dz=(ch.cz+0.5)*CH-p.z;if(dx*dx+dz*dz>R2)continue;
    for(const b of ch.boxes){if(b[4]-(b[5]||0)<4||(b[5]||0)>3||b.o)continue;  // (buildings: tall, standing on the ground)
      if(b[1]<p.z+B&&b[3]>p.z-B){if(b[0]>p.x)e=Math.min(e,b[0]-p.x);else if(b[2]<p.x)w=Math.min(w,p.x-b[2]);}
      if(b[0]<p.x+B&&b[2]>p.x-B){if(b[1]>p.z)s=Math.min(s,b[1]-p.z);else if(b[3]<p.z)n=Math.min(n,p.z-b[3]);}}}
  REFL.bmin.set(p.x-Math.max(w,3),Math.min(floorY,p.y-0.5),p.z-Math.max(n,3));REFL.bmax.set(p.x+Math.max(e,3),p.y+250,p.z+Math.max(s,3));}
function reflUpdate(){
  const q=OPT.refl|0,u=REFL.u;
  if(!q||viewScene!==scene){u.reflAmt.value=0;REFL.face=0;REFL.n=0;return;}
  const size=q>1?128:64;if(REFL.size!==size)reflSetup(size);
  if(q<2&&(++REFL.tick&1))return;
  if(REFL.face===0){const c=player.car;
    if(c)_rp.set(c.obj.position.x,c.obj.position.y+1.2,c.obj.position.z);else _rp.copy(camera.position);
    reflBox(_rp,c?c.obj.position.y:player.y||0);REFL.pos.copy(_rp);REFL.cam.position.copy(_rp);REFL.cam.updateMatrixWorld(true);}
  // only the blocks within REFL_FAR: further off they're small, blurred and mostly fog in a reflection
  const p=REFL.pos,ff=Math.min(scene.fog.far,REFL_FAR),hid=[];
  for(const ch of chunks.values()){const x0=ch.cx*CH,z0=ch.cz*CH,dx=Math.max(x0-p.x,0,p.x-x0-CH),dz=Math.max(z0-p.z,0,p.z-z0-CH);
    if(ch.grp.visible&&dx*dx+dz*dz>ff*ff){ch.grp.visible=false;hid.push(ch.grp);}}
  // (the shadow map was drawn for the main view; the scene's matrices were brought up to date last frame)
  const sm=renderer.shadowMap.autoUpdate,au=scene.autoUpdate;renderer.shadowMap.autoUpdate=false;scene.autoUpdate=false;
  const tgt=REFL.rt[2],i=REFL.face;tgt.texture.generateMipmaps=i===5;  // (the blurred copies: once, with the last picture)
  const gn=glU.glN.value;glU.glN.value=0;REFL_PASS.value=1;renderer.setRenderTarget(tgt,i);renderer.render(scene,REFL.cam.children[i]);glU.glN.value=gn;REFL_PASS.value=0;  // (no car-light glints in the snapshot: seen from the hidden camera at your car, your own tail lights streaked forward, and the mirror carried that streak along with you)
  renderer.shadowMap.autoUpdate=sm;scene.autoUpdate=au;renderer.setRenderTarget(null);
  hid.forEach(g=>g.visible=true);
  if(++REFL.face<6){if(REFL.n>1)u.reflMix.value=REFL.face/6;return;}  // (until there are two, the older one was never drawn)
  // all six done: the newest becomes the one before, the one just drawn the newest, the oldest is drawn into next
  REFL.face=0;const [a,b,c]=REFL.rt;REFL.rt=[c,a,b];
  u.reflPrev.value=a.texture;u.reflPrevPos.value.copy(u.reflPos.value);u.reflPrevMin.value.copy(u.reflMin.value);u.reflPrevMax.value.copy(u.reflMax.value);
  u.reflCube.value=c.texture;u.reflPos.value.copy(p);u.reflMin.value.copy(REFL.bmin);u.reflMax.value.copy(REFL.bmax);
  u.reflMix.value=++REFL.n>1?0:1;u.reflAmt.value=1;  // (the very first: nothing older to blend from)
}
/* your own reflection in a window close by: the snapshot leaves you out, and its box would put you in the wrong place,
   so near a wall it's done exactly, as a flat mirror. On foot within MIR_FAR of a building's wall (the nearest face of
   the blocks' solid boxes, all square to the grid), your model is drawn flipped across that wall (its matrices
   premultiplied by the mirror, layer MIR_LAYER only) from the camera into MIR.rt (half size, transparent elsewhere);
   facadeMat blends that picture into window glass on that wall, near you (mirN: the wall's normal toward you and its
   offset; mirOn fades from MIR_NEAR to MIR_FAR), so frames stay solid and anything in front still hides it. ~9 draw
   calls, only while you're near a wall; off with Reflections. */
const MIR_LAYER=2,MIR_NEAR=2,MIR_FAR=3;
// (the car beside you too: the side, front or back facing you taken as a flat mirror through the body's widest point,
// into MIR.rtc; carMat blurs it, a lot on paint, a little on glass, none on chrome, and blends it in only on that car's
// surfaces facing you: mcN its plane, mcA its middle and the plane's direction along, mcB half its length there, top)
const MIR={rt:new THREE.WebGLRenderTarget(1,1),rtc:new THREE.WebGLRenderTarget(1,1),M:new THREE.Matrix4(),init:false,
  u:{mirTex:{value:null},mirOn:{value:0},mirN:{value:new THREE.Vector3()},mirC:{value:new THREE.Vector3()},mirRes:{value:new THREE.Vector2(1,1)}},
  cu:{mcTex:{value:null},mcOn:{value:0},mcN:{value:new THREE.Vector3()},mcA:{value:new THREE.Vector4()},mcB:{value:new THREE.Vector2()},mcRes:{value:new THREE.Vector2(1,1)}}};
MIR.u.mirTex.value=MIR.rt.texture;MIR.cu.mcTex.value=MIR.rtc.texture;[hemi,sun,sunNear].forEach(o=>o.layers.enable(MIR_LAYER));
const _mirS=new THREE.Vector2(),_mirC=new THREE.Color();
// the nearest wall within MIR_FAR: {nx, nz (its normal toward you), k (offset: n.P = k), d}
function mirWall(){const p=player,y0=p.y+0.3,y1=p.y+1.6;let best=null;
  const put=(nx,nz,k,d)=>{if(d>=0&&d<MIR_FAR&&(!best||d<best.d))best={nx,nz,k,d};};
  for(const ch of chunks.values()){if(Math.abs((ch.cx+0.5)*CH-p.x)>CH||Math.abs((ch.cz+0.5)*CH-p.z)>CH)continue;
    for(const b of ch.boxes){if(b[4]<y1||(b[5]||0)>y0||b[4]-(b[5]||0)<3||b.o)continue;  // (turned boxes aren't walls square to the grid)
      if(p.z>b[1]+0.3&&p.z<b[3]-0.3){if(p.x<b[0])put(-1,0,-b[0],b[0]-p.x);else if(p.x>b[2])put(1,0,b[2],p.x-b[2]);}
      if(p.x>b[0]+0.3&&p.x<b[2]-0.3){if(p.z<b[1])put(0,-1,-b[1],b[1]-p.z);else if(p.z>b[3])put(0,1,b[3],p.z-b[3]);}}}
  return best;}
// the nearest car face within MIR_FAR: {nx, nz, k (its plane), cx, cz, tx, tz (along it), half, top, d}
function mirCar(){const p=player;let best=null;
  const look=c=>{if(!c||!c.obj.visible||c.T.bike)return;const o=c.obj.position,dx=p.x-o.x,dz=p.z-o.z;if(dx*dx+dz*dz>64)return;
    const h=c.obj.rotation.y,rx=Math.cos(h),rz=-Math.sin(h),fx=-Math.sin(h),fz=-Math.cos(h),lx=dx*rx+dz*rz,lz=dx*fx+dz*fz,T=c.T;
    const ds=Math.abs(lx)-T.hw,de=Math.abs(lz)-T.hl,d=Math.max(ds,de);if(d<0||d>=MIR_FAR||(best&&d>=best.d))return;
    const side=ds>de,s=Math.sign(side?lx:lz),nx=s*(side?rx:fx),nz=s*(side?rz:fz);
    best={nx,nz,k:nx*o.x+nz*o.z+(side?T.hw:T.hl),cx:o.x,cz:o.z,tx:-nz,tz:nx,half:side?T.hl:T.hw,top:o.y+2.6,d};};
  traffic.forEach(look);freeCars.forEach(look);for(const ch of chunks.values())if(Math.abs((ch.cx+0.5)*CH-p.x)<CH&&Math.abs((ch.cz+0.5)*CH-p.z)<CH)ch.parked.forEach(look);
  return best;}
// draw your model mirrored across the plane n.P = k (P' = P - 2(n.P - k) n) from the camera into rt
function mirDraw(rt,nx,nz,k){const p=player,g=p.man.g;
  if(!MIR.init||MIR.body!==p.man.visual){
    MIR.init=true;MIR.body=p.man.visual;
    g.traverse(o=>{if(!MIR.body||!o.userData.originalBody)o.layers.enable(MIR_LAYER);});
  }
  const W=Math.max(1,_mirS.x>>1),H=Math.max(1,_mirS.y>>1);if(rt.width!==W||rt.height!==H)rt.setSize(W,H);
  MIR.M.set(1-2*nx*nx,0,-2*nx*nz,2*k*nx, 0,1,0,0, -2*nx*nz,0,1-2*nz*nz,2*k*nz, 0,0,0,1);
  // Reflect the skinned mesh once. Its joint matrices must stay in the unreflected pose.
  g.updateMatrixWorld(true);g.traverse(o=>{if(!o.isBone)o.matrixWorld.premultiply(MIR.M);});
  const lm=camera.layers.mask,sm=renderer.shadowMap.autoUpdate,au=scene.autoUpdate,ca=renderer.getClearAlpha();renderer.getClearColor(_mirC);
  camera.layers.set(MIR_LAYER);renderer.shadowMap.autoUpdate=false;scene.autoUpdate=false;renderer.setClearColor(0x000000,0);
  renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,camera);
  camera.layers.mask=lm;renderer.shadowMap.autoUpdate=sm;scene.autoUpdate=au;renderer.setClearColor(_mirC,ca);renderer.setRenderTarget(null);
  g.updateMatrixWorld(true);}
function mirUpdate(){const u=MIR.u,cu=MIR.cu,p=player;
  if(!OPT.refl||viewScene!==scene||p.car||p.inside||p.deck||p.bus||p.train||p.taxi||p.ship||p.plane||p.wheel||p.sit||!p.man.g.visible)return;
  renderer.getDrawingBufferSize(_mirS);
  const w=mirWall();if(w){mirDraw(MIR.rt,w.nx,w.nz,w.k);
    u.mirOn.value=1-smooth(MIR_NEAR,MIR_FAR,w.d);u.mirN.value.set(w.nx,w.nz,w.k);u.mirC.value.set(p.x,p.y,p.z);u.mirRes.value.set(_mirS.x,_mirS.y);}
  const c=mirCar();if(c){mirDraw(MIR.rtc,c.nx,c.nz,c.k);
    cu.mcOn.value=1-smooth(MIR_NEAR,MIR_FAR,c.d);cu.mcN.value.set(c.nx,c.nz,c.k);cu.mcA.value.set(c.cx,c.cz,c.tx,c.tz);cu.mcB.value.set(c.half,c.top);cu.mcRes.value.set(_mirS.x,_mirS.y);}
}
function renderFrame(){
  showFittings(chunks,camera.position,OPT.preset,camera,sun);
  posePlayer(player.man,!!cam.fpOn,player.board?null:player.car,player.sit,player.ship?.S,
    player.cart||player.boat||player.fall||player.swim||player.fly,player.board);
  poseCrowds(scene,camera,OPT.preset);
  poseContacts(scene,player,groundY);
  MIR.u.mirOn.value=0;MIR.cu.mcOn.value=0;  // (not while drawing the reflection snapshot)
  reflUpdate();mirUpdate();updateDriverMirrors();
  // builds from 78 km/h (21.8 m/s), with an extra notch above 121 km/h (33.6 m/s); full blur only at the
  // sports car's top speed (148 km/h), so slow cars like the van get very little
  const c=player.car,sp=c?Math.hypot(c.v,c.vl):0,amt=OPT.blur&&!cam.driverOn?0.12*clamp((sp-21.8)/19.3,0,1)+0.07*clamp((sp-33.6)/7.5,0,1):0,bloom=OPT.bloom&&bloomAmt>0.01;
  if(amt<0.002&&!bloom&&!OPT.film){renderer.render(viewScene,camera);return;}  // (nothing to do afterwards: straight to the screen)
  renderer.getDrawingBufferSize(_bs);if(blurRT.width!==_bs.x||blurRT.height!==_bs.y)blurRT.setSize(_bs.x,_bs.y);
  renderer.setRenderTarget(blurRT);renderer.render(viewScene,camera);
  if(bloom)renderBloom();
  if(lightingArt&&OPT.film){
    const p=camera.position,outside=viewScene===scene&&!spaceUnder(p.x,p.z,p.y)&&!seaUnder();
    updateAir(blurMat,camera,_bs,skyMat,scene.fog,murk,outside,OPT.shadows);
  }
  const u=blurMat.uniforms;u.bAmt.value=bloom?bloomAmt:0;if(!bloom)u.shAmt.value=0;u.amt.value=amt;u.film.value=OPT.film?1:0;
  if(amt<0.002){fsPass(blurMat,null);return;}
  // where the car is on screen and how big it looks: a 2.2 m radius at its distance from the camera
  _cv.copy(c.obj.position);_cv.y+=0.8;const dist=_cv.distanceTo(camera.position);_cv.project(camera);
  u.carUv.value.set(_cv.x*0.5+0.5,_cv.y*0.5+0.5);u.carRad.value=_cv.z<1?2.2/(2*dist*Math.tan(camera.fov*Math.PI/360)):0;
  u.aspect.value=camera.aspect;fsPass(blurMat,null);
}
function setBloomAmt(v){return bloomAmt=v;}  // (other files can't assign an import: they call this)
function setBloomThr(v){return bloomThr=v;}  // (other files can't assign an import: they call this)
export {renderer,canvas,scene,camera,hemi,fitShadowBias,sun,SUN_NEAR,sunNear,skyMat,sky,starMat,stars,FILM_HDR,blurRT,bloomRT,fsVert,
  brightMat,gaussMat,copyMat,shaftRT,shaftMask,shaftMat,blurMat,blurScene,blurCam,_bs,_cv,fsQuad,fsPass,bloomAmt,
  bloomThr,renderBloom,_sd,_cd,renderShafts,TRAFFIC_LAYER,REFL_LAYER,REFL_FAR,REFL,reflSetup,_rp,REFL_BAND,REFL_OPEN,REFL_GLSL,
  reflBox,reflUpdate,MIR_LAYER,MIR_NEAR,MIR_FAR,MIR,_mirS,_mirC,mirWall,mirCar,mirDraw,mirUpdate,renderFrame,
  setBloomAmt,setBloomThr,REFL_PASS,LC_GLSL};

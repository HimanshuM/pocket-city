/* ---------- clouds: drifting across the sky, their shadows sweeping over the land ---------- */
import {lightingArt} from './lighting.js';
import * as THREE from 'three';
import {lerp} from './util.js';
import {renderer,skyMat,sun} from './renderer.js';
import {carMat,facadeMat,groundMat,propMat} from './textures.js';
import {crowdMat} from './people.js';
import {terFarMat,terMat} from './terrain.js';
import {mtnFarMat} from './mountains.js';
import {keys,playing} from './input.js';
import {mist,rain,storm} from './index.js';  // (files loaded later: index.js runs every module in order)
// One pattern of clouds (a few layers of smooth noise, CLD_SC metres to a cell) lies on a flat layer CLD_H up and drifts
// with the wind. The sky draws it (looking up through the layer); every lit material looks from its own point toward
// the sun, finds where that line meets the layer, and if there's cloud there the sun's light is dimmed. So a cloud's
// shadow is right under it the way the sun shines, and both move together. The far hills and mountains get it too.
// How cloudy it is drifts slowly (cldCover) and closes over in the rain. No draw calls: a few noise lookups a pixel.
// Benches, timber decks and exposed rock have open undersides. Render
// their sun-facing surfaces into the existing shadow maps.
const frontShadows=lightingArt&&renderer.capabilities.isWebGL2;
if(frontShadows)propMat.shadowSide=terMat.shadowSide=THREE.FrontSide;
const CLD_H=900,CLD_SC=420,CLD_P=289;  // the noise repeats every CLD_P cells, so the wind's offset wraps without a jump
const CLD_U={cldO:{value:new THREE.Vector3(0,0,0.4)},cldS:{value:new THREE.Vector4(0,1,0,0)}};
const CLD={x:0,z:0,t:0,wx:0.93,wz:0.37,v:9};  // wind: direction (x, z) and speed (m/s)
const CLD_GLSL=`uniform vec3 cldO;uniform vec4 cldS;
float cldH(vec2 p){p=mod(p,${CLD_P}.0);return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cldN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(cldH(i),cldH(i+vec2(1.0,0.0)),f.x),mix(cldH(i+vec2(0.0,1.0)),cldH(i+vec2(1.0,1.0)),f.x),f.y);}
// how much cloud there is over the point w (world x, z on the layer), 0..1; d: drop the finest layer (far away)
float cldDens(vec2 w,float d){vec2 p=(w+cldO.xy)/${CLD_SC}.0;
  float n=cldN(p)*0.56+cldN(p*2.0+vec2(5.2,1.3))*0.29+mix(cldN(p*4.0+vec2(1.7,8.1)),0.5,d)*0.15;
  float c=0.5+(0.5-cldO.z)*0.6;return smoothstep(c-0.04,c+0.16,n);}  // (cldO.z: the share of the sky covered, roughly)
// how much of the sun gets through to the world point P
float cloudShade(vec3 P){vec3 s=cldS.xyz;vec2 w=P.xz+s.xz/max(s.y,0.12)*(${CLD_H}.0-P.y);return 1.0-cldS.w*cldDens(w,0.0);}
`;

// lit materials (after js/nightlights.js and js/contact.js, whose world position vNlW this uses): the sun's light only
function addClouds(mat){
  const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,CLD_U);
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',CLD_GLSL+'void main() {').replace('#include <aomap_fragment>',
      '{float cs=cloudShade(vNlW);reflectedLight.directDiffuse*=cs;reflectedLight.directSpecular*=cs;}\n#include <aomap_fragment>');};
  const key=mat.customProgramCacheKey;mat.customProgramCacheKey=()=>key.call(mat)+'+cld';
  mat.needsUpdate=true;}
for(const m of [groundMat,propMat,facadeMat,crowdMat,carMat,terMat])addClouds(m);

/* the wind (the clouds' direction, CLD.wx/wz): trees sway and grass ripples. Trees are marked as they're built
   (swayed in js/geometry.js: uv.x below -9.5 is how far a point may move); propMat's vertex shader bends them downwind
   in slow swings and gusts that travel with the wind (so neighbouring trees move a moment apart), with a quick flutter
   of the leaves. Grass (low, flat, green ground on propMat and the hills' terMat) gets lighter and darker bands
   rolling downwind, like wind passing over a meadow. WIND_U.wK is how hard it blows: a breeze that comes and goes,
   stronger in rain, a gale in a thunderstorm, still in fog. No draw calls. (The trees' shadows stay still.) */
const WIND_U={wT:{value:0},wK:{value:1},wD:{value:new THREE.Vector2(CLD.wx,CLD.wz)}};
const WIND_GLSL='uniform float wT,wK;uniform vec2 wD;\n';
const WIND_SWAY=`#include <begin_vertex>
  if(uv.x<-9.5){float a=-10.0-uv.x;
    #ifdef USE_INSTANCING
    vec3 wp=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz,wl=(vec4(wD.x,0.0,wD.y,0.0)*instanceMatrix).xyz/length(instanceMatrix[0].xyz);
    #else
    vec3 wp=(modelMatrix*vec4(transformed,1.0)).xyz,wl=vec3(wD.x,0.0,wD.y);
    #endif
    float ph=dot(wp.xz,wD)*0.06;
    float g=0.55+0.45*sin(wT*0.55-ph*1.2)*sin(wT*0.21-ph*0.5+1.7);
    float s=wK*g*(0.65+0.35*sin(wT*1.7-ph*2.0+wp.x*0.13+wp.z*0.11));
    transformed+=wl*a*s;transformed.y-=a*a*s*s*0.15;
    transformed+=normal*sin(wT*8.0+dot(wp,vec3(1.7,2.3,1.3)))*0.025*wK*min(a*10.0,1.0);}`;
for(const m of [propMat,terMat]){const prev=m.onBeforeCompile;  // (props, and the hills' mesh: their trees)
 m.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,WIND_U);
   sh.vertexShader=WIND_GLSL+sh.vertexShader.replace('#include <begin_vertex>',WIND_SWAY);};
 const key=m.customProgramCacheKey;m.customProgramCacheKey=()=>key.call(m)+'+wind';m.needsUpdate=true;}
// the blocks' props (and hills) cast their shadows with this (meshOf in js/world.js), so a swaying tree's shadow sways with it
const propDepthMat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
propDepthMat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,WIND_U);
  sh.vertexShader=WIND_GLSL+sh.vertexShader.replace('#include <begin_vertex>',WIND_SWAY);
  // Keep the 3x3 shadow filter from seeing a slope as its own shadow.
  // This depth is packed into colour, so a hardware polygon offset alone
  // would leave the comparison depth unchanged.
  if(frontShadows)sh.fragmentShader=sh.fragmentShader.replace('packDepthToRGBA( fragCoordZ )',
    'packDepthToRGBA(min(.999999,fragCoordZ+min(.0035,1.38*fwidth(fragCoordZ))))');
};
const GRASS_GLSL=`
  if(vNlN.y>0.82&&vNlW.y<GRASS_Y&&diffuseColor.g>diffuseColor.r*1.08&&diffuseColor.g>diffuseColor.b*1.15){
    vec2 q=vec2(dot(vNlW.xz,wD),dot(vNlW.xz,vec2(-wD.y,wD.x)));
    float n=cldN(vec2(q.x*0.09-wT*1.1,q.y*0.025))*0.65+cldN(vec2(q.x*0.3-wT*2.6,q.y*0.09+3.1))*0.35;
    diffuseColor.rgb*=1.0+(n-0.5)*0.32*min(wK,2.0);}`;
for(const [m,y] of [[propMat,'0.45'],[terMat,'1e5']]){const prev=m.onBeforeCompile;
  m.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,WIND_U);
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',WIND_GLSL+'#define GRASS_Y '+y+'\nvoid main() {').replace('#include <color_fragment>','#include <color_fragment>'+GRASS_GLSL);};
  const key=m.customProgramCacheKey;m.customProgramCacheKey=()=>key.call(m)+'+grass';m.needsUpdate=true;}
let windT=0;
function updateWind(dt){windT=(windT+dt)%(Math.PI*2000);const u=WIND_U;u.wT.value=windT;
  u.wK.value=(0.75+0.35*Math.sin(windT/47)*Math.sin(windT/113+2))*(1+0.8*rain+2.6*storm*rain)*(1-0.7*mist);
  u.wD.value.set(CLD.wx,CLD.wz);}

// the far hills and mountains (js/terrain.js: their own simple light)
for(const m of [terFarMat,mtnFarMat]){Object.assign(m.uniforms,CLD_U);
  m.fragmentShader=CLD_GLSL+m.fragmentShader.replace('float sh=1.0;','float sh=mix(1.0,cloudShade(vW),0.8);');m.needsUpdate=true;}

// the sky: where the line of sight crosses the layer, cloud lit by the light of the moment (the horizon's colour,
// whiter by day, warm toward the sun at dusk), thinning out far off so the horizon stays clear and doesn't shimmer
{const u=skyMat.uniforms;Object.assign(u,CLD_U);
 skyMat.fragmentShader=CLD_GLSL+skyMat.fragmentShader.replace('gl_FragColor=vec4(c,1.0);',`
  vec3 dv=normalize(vP);if(dv.y>0.01){float t=(${CLD_H}.0-cameraPosition.y)/dv.y;
    float fade=1.0-smoothstep(4000.0,16000.0,t),d=cldDens(cameraPosition.xz+dv.xz*t,smoothstep(2500.0,7000.0,t))*fade;
    float l=dot(hor,vec3(0.3,0.55,0.15));vec3 cc=skyAdd(mix(hor,vec3(l*1.25+0.04),0.65)*(1.0-0.22*d),glow*pow(s,3.0)*0.45);
    ${lightingArt?`
    // Keep the large shapes aligned with the moving shade on the ground.
    // Use finer detail on the sunlit edge and cool the denser interior.
    vec2 at=cameraPosition.xz+dv.xz*t;
    vec2 p=(at+cldO.xy)/${CLD_SC}.0;
    float detail=(cldN(8.*p)-.5)*.48+(cldN(16.*p)-.5)*.25+(cldN(32.*p)-.5)*.12;
    d=clamp(d+detail*fade*(1.-smoothstep(3600.,8200.,t)),0.,1.);
    float dense=cldDens(at+normalize(sunDir.xz+vec2(.0001))*83.,0.);
    float silver=smoothstep(.1,.78,d)*(1.-dense);
    float lowSun=1.-smoothstep(.02,.54,sunDir.y);
    float sunlit=smoothstep(-.145,.032,sunDir.y);
    vec3 body=mix(hor,top,.19+.37*dense)*(.93+.18*detail);
    vec3 rim=mix(vec3(1.,.99,.96),vec3(1.,.57,.31),lowSun);
    cc=mix(body,rim,(.21+.52*silver+.22*s*s)*sunlit*(1.-mist));
    cc+=glow*pow(s,20.)*(.22+.65*silver);
    c=mix(c,cc,d*.93*(1.-mist));
    c+=glow*pow(s,1450.)*1.25*(1.-.66*d);
    `:'c=mix(c,cc,d*0.92*(1.0-mist));'}}
  gl_FragColor=vec4(c,1.0);`);skyMat.needsUpdate=true;}

// every frame: the wind (faster while T is held, like the clock), how cloudy, which way the light comes
function updateClouds(dt){updateWind(dt);
  const k=keys.KeyT&&playing()?40:1,W=CLD_P*CLD_SC;CLD.t+=dt*k;
  CLD.x=(CLD.x+CLD.wx*CLD.v*dt*k)%W;CLD.z=(CLD.z+CLD.wz*CLD.v*dt*k)%W;
  const cover=0.3+0.22*(0.5+0.5*Math.sin(CLD.t/700))*(0.5+0.5*Math.sin(CLD.t/1900+1));  // (sometimes nearly clear, sometimes broken cloud)
  CLD_U.cldO.value.set(CLD.x,CLD.z,lerp(cover,0.97,rain));
  const s=sun.position.clone().sub(sun.target.position).normalize();
  CLD_U.cldS.value.set(s.x,s.y,s.z,0.7*(1-0.5*rain));}
export {CLD_H,CLD_SC,CLD_P,CLD_U,CLD,CLD_GLSL,addClouds,WIND_U,WIND_GLSL,WIND_SWAY,propDepthMat,GRASS_GLSL,windT,
  updateWind,updateClouds};

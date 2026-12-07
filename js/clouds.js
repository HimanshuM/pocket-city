/* ---------- clouds: drifting across the sky, their shadows sweeping over the land ---------- */
// One pattern of clouds (a few layers of smooth noise, CLD_SC metres to a cell) lies on a flat layer CLD_H up and drifts
// with the wind. The sky draws it (looking up through the layer); every lit material looks from its own point toward
// the sun, finds where that line meets the layer, and if there's cloud there the sun's light is dimmed. So a cloud's
// shadow is right under it the way the sun shines, and both move together. The far hills and mountains get it too.
// How cloudy it is drifts slowly (cldCover) and closes over in the rain. No draw calls: a few noise lookups a pixel.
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

// the far hills and mountains (js/terrain.js: their own simple light)
for(const m of [terFarMat,mtnFarMat]){Object.assign(m.uniforms,CLD_U);
  m.fragmentShader=CLD_GLSL+m.fragmentShader.replace('*light;','*light*mix(1.0,cloudShade(vW),0.8);');m.needsUpdate=true;}

// the sky: where the line of sight crosses the layer, cloud lit by the light of the moment (the horizon's colour,
// whiter by day, warm toward the sun at dusk), thinning out far off so the horizon stays clear and doesn't shimmer
{const u=skyMat.uniforms;Object.assign(u,CLD_U);
 skyMat.fragmentShader=CLD_GLSL+skyMat.fragmentShader.replace('gl_FragColor=vec4(c,1.0);',`
  vec3 dv=normalize(vP);if(dv.y>0.01){float t=(${CLD_H}.0-cameraPosition.y)/dv.y;
    float fade=1.0-smoothstep(4000.0,16000.0,t),d=cldDens(cameraPosition.xz+dv.xz*t,smoothstep(2500.0,7000.0,t))*fade;
    float l=dot(hor,vec3(0.3,0.55,0.15));vec3 cc=mix(hor,vec3(l*1.25+0.04),0.65)*(1.0-0.22*d)+glow*pow(s,3.0)*0.45;
    c=mix(c,cc,d*0.92*(1.0-mist));}
  gl_FragColor=vec4(c,1.0);`);skyMat.needsUpdate=true;}

// every frame: the wind (faster while T is held, like the clock), how cloudy, which way the light comes
function updateClouds(dt){
  const k=keys.KeyT&&playing()?40:1,W=CLD_P*CLD_SC;CLD.t+=dt*k;
  CLD.x=(CLD.x+CLD.wx*CLD.v*dt*k)%W;CLD.z=(CLD.z+CLD.wz*CLD.v*dt*k)%W;
  const cover=0.3+0.22*(0.5+0.5*Math.sin(CLD.t/700))*(0.5+0.5*Math.sin(CLD.t/1900+1));  // (sometimes nearly clear, sometimes broken cloud)
  CLD_U.cldO.value.set(CLD.x,CLD.z,lerp(cover,0.97,rain));
  const s=sun.position.clone().sub(sun.target.position).normalize();
  CLD_U.cldS.value.set(s.x,s.y,s.z,0.62*(1-0.5*rain));}

/* ---------- night lights: light pools from street lamps and headlights, and glowing halos ---------- */
import * as THREE from 'three';
import {OPT,clamp} from './util.js';
import {REFL,REFL_GLSL,_bs,camera,renderer,scene} from './renderer.js';
import {carMat,facadeMat,groundMat,propMat} from './textures.js';
import {chunks} from './world.js';
import {STRUCTS} from './pier.js';
import {rideLights} from './trains.js';
import {traffic} from './cars.js';
import {SIG_COL,SIG_Y,sigLampState} from './signals.js';
import {crowdMat} from './people.js';
import {busLights} from './bus.js';
import {terMat} from './terrain.js';
import {player} from './player.js';
import {FIRES,fireI,lampOk} from './damage.js';
import {night} from './daynight.js';
import {HELI_SPOTS,planeHalos,wet} from './index.js';  // (files loaded later: index.js runs every module in order)
// Real three.js lights are expensive, and adding or removing them makes the game stutter. Instead, the city's
// materials get a small shader addition that adds light from a fixed list of "fake lights" (NL slots). Each frame
// the slots are filled with the street lamps and traffic headlights nearest to where you're looking. Lamps shine
// down in a wide cone; headlights are narrower beams pointing ahead. Lights at the edge of the list fade out with
// distance, so nothing pops on or off. In daytime the list is empty and the extra shader work stops.
const FIRE_COL=new THREE.Vector3(1,0.45,0.12),NL=32,NL_CARS=10,NG=16,NL_SNAP=140;
const nlU={nlP:{value:[]},nlD:{value:[]},nlC:{value:[]},nlN:{value:0},nlWet:{value:0},nlSky:{value:new THREE.Color()},nlCam:{value:new THREE.Vector3()}};
// three.js r128 gives a shader the camera's position (cameraPosition) only for Phong, Standard and shader materials,
// never for Lambert ones (the facades, props, people, cars, hills): it stayed (0, 0, 0), so anything worked out from
// it (wet reflections, car-light glints, a car's sheen, window glass) looked from the middle of the world: a red
// streak ran along the kerb beside your car toward it. So every patched material reads nlCam instead (the
// fragment shader's #define), set from the camera before everything drawn (the reflection snapshot's six too)
{const rr=renderer.render.bind(renderer);renderer.render=(s,c)=>{if(!c.parent)c.updateMatrixWorld();nlU.nlCam.value.setFromMatrixPosition(c.matrixWorld);return rr(s,c);};}
for(let i=0;i<NL;i++){nlU.nlP.value.push(new THREE.Vector4());nlU.nlD.value.push(new THREE.Vector4());nlU.nlC.value.push(new THREE.Vector3());}
// car lights seen in a wet road (glints): the head lights of cars facing you and the tail lights of cars going away,
// as points whose reflection streaks toward you; only for the ground and pavements (o.glint), filled while it's wet
const glU={glP:{value:[]},glC:{value:[]},glN:{value:0}};
for(let i=0;i<NG;i++){glU.glP.value.push(new THREE.Vector3());glU.glC.value.push(new THREE.Vector3());}
// wet (0..1): how much this material darkens and mirrors the lights when the ground is wet after rain (nlWet)
// o.glint: wet, it mirrors car lights too (glU); o.refl: wet, its low flat surfaces mirror the reflection snapshot
// (js/renderer.js): the street, the buildings and lit windows, stretched up and down like wet tarmac does
function addNightLights(mat,wet=0,o={}){
  const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,r)=>{
    if(prev)prev(sh,r);Object.assign(sh.uniforms,nlU,o.glint?glU:{},o.refl?REFL.u:{});
    // the vertex shader passes on the world position and world normal (instanced meshes included)
    sh.vertexShader='varying vec3 vNlW;\nvarying vec3 vNlN;\n'+sh.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
  vec4 nlw=vec4(transformed,1.0);vec3 nln=objectNormal;
  #ifdef USE_INSTANCING
  nlw=instanceMatrix*nlw;nln=mat3(instanceMatrix)*nln;
  #endif
  vNlW=(modelMatrix*nlw).xyz;vNlN=normalize(mat3(modelMatrix)*nln);`);
    // nlP: position + range; nlD: direction + cone edge (cosine); nlC: colour x brightness
    // when wet, a shiny reflection of each light is added too (spec), so lamps and headlights streak on the road
    sh.fragmentShader=`uniform vec3 nlCam;
#define cameraPosition nlCam
${wet?'#define NL_WET '+wet.toFixed(2):''}
${o.glint?'#define NL_GLINT\nuniform vec3 glP['+NG+'];uniform vec3 glC['+NG+'];uniform int glN;':''}
${o.refl?'#define NL_REFL\n'+REFL_GLSL:''}
varying vec3 vNlW;varying vec3 vNlN;
uniform vec4 nlP[${NL}];uniform vec4 nlD[${NL}];uniform vec3 nlC[${NL}];uniform int nlN;uniform float nlWet;
vec3 nlSpec;float nlPud;
vec3 nlBump=vec3(0.0);  // (how far the surface's relief tilts its normal here: set by js/surface.js before the lights are added)
#ifdef NL_WET
// puddles: patches where a smooth noise pattern (fixed in the world) rises above a level that drops as the ground gets
// wetter, so they grow in the rain and shrink as it dries. Only on low, flat ground (roads, pavements), not roofs.
uniform vec3 nlSky;
float nlH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nlNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(nlH(i),nlH(i+vec2(1.0,0.0)),f.x),mix(nlH(i+vec2(0.0,1.0)),nlH(i+vec2(1.0,1.0)),f.x),f.y);}
float nlPuddle(){
  if(vNlW.y>0.35||normalize(vNlN).y<0.9||nlWet<0.01)return 0.0;
  float n=nlNoise(vNlW.xz*0.23)*0.7+nlNoise(vNlW.xz*0.8+7.3)*0.3,t=1.0-0.3*nlWet;
  return smoothstep(t,t+0.03,n);}
#endif
vec3 nightLights(){
  vec3 s=vec3(0.0),n=normalize(vNlN),nb=normalize(n+nlBump);nlSpec=vec3(0.0);
  #ifdef NL_WET
  vec3 V=normalize(cameraPosition-vNlW);
  #endif
  for(int i=0;i<${NL};i++){if(i>=nlN)break;
    vec3 L=nlP[i].xyz-vNlW;float d=length(L);if(d>nlP[i].w)continue;L/=d;
    float att=1.0-d/nlP[i].w;att*=att;
    float cone=smoothstep(nlD[i].w,nlD[i].w+0.15,dot(-L,nlD[i].xyz));
    // (lights add as light does, lcLight in js/renderer.js: what a light alone would show here, squared. Its fading
    // with distance and angle a little gentler than that (the power 1.6, not 2), which makes up for what a pool's
    // faint outer part loses now that it no longer simply adds to the night's own light)
    vec3 c=nlC[i]*cone;s+=c*c*pow(att*(0.45+0.55*max(dot(nb,L),0.0)),1.6);  // softened so the road catches low headlight beams
    #ifdef NL_WET
    // a wet road mirrors a light as a long streak running toward you: tight from side to side (compass direction
    // of the reflection vs. the view), loose up and down. Only flat, upward-facing ground reflects like this.
    vec3 R=reflect(-L,n);float az=pow(max(dot(normalize(R.xz+1e-4),normalize(V.xz+1e-4)),0.0),160.0);
    nlSpec+=nlC[i]*sqrt(att)*cone*az*pow(max(dot(R,V),0.0),3.0)*smoothstep(0.965,0.995,n.y)
      *(nlD[i].w>0.5?0.2:1.0);  // headlights (narrow cones) reflect softer than lamps (the lamps themselves streak too: glints)
    #endif
  }
  #if defined(NL_WET) && defined(NL_GLINT)
  // car lamps: low points, no beam to fall in; seen in the road as a streak (as tight across, as loose along)
  // (only on truly flat ground: a tilted surface, a kerb's rounded edge, bends the reflection off sideways, and your
  // own tail lights streaked along the kerb beside you)
  for(int i=0;i<${NG};i++){if(i>=glN)break;
    vec3 L=glP[i]-vNlW;float d=length(L);if(d>45.0)continue;L/=d;
    vec3 R=reflect(-L,n);float az=pow(max(dot(normalize(R.xz+1e-4),normalize(V.xz+1e-4)),0.0),1200.0);
    nlSpec+=glC[i]*0.5*(1.0-d/45.0)*az*pow(max(dot(R,V),0.0),5.0)*smoothstep(0.965,0.995,n.y);}
  #endif
  return s;}
#ifdef NL_REFL
// the wet street's mirror: the snapshot in the reflected direction, blurred (rough tarmac; sharper in a puddle) and
// spread up and down (three looks, steeper and shallower), a mirror more at a glancing angle; near where the snapshot
// was taken, else the sky's colour (grass, anything green, mirrors much less: where it's used, below)
vec3 nlMirror(float pud,out float k){
  vec3 V=normalize(cameraPosition-vNlW),r=reflect(-V,vec3(0.0,1.0,0.0));
  float fr=0.04+0.96*pow(1.0-max(V.y,0.0),5.0);k=clamp(nlWet*(0.75+0.2*pud)*fr,0.0,0.9);
  float rw=reflAmt*(1.0-smoothstep(${(NL_SNAP*0.6).toFixed(1)},${NL_SNAP.toFixed(1)},distance(vNlW,reflPos))),b=mix(0.9,0.2,pud);
  vec3 e=reflAt(vNlW,r,b)*0.5+(reflAt(vNlW,normalize(r*vec3(1.0,1.7,1.0)),b)+reflAt(vNlW,normalize(r*vec3(1.0,0.6,1.0)),b))*0.25;
  return mix(nlSky,e,rw);}
#endif
`+sh.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n#ifdef NL_WET\nnlPud=nlPuddle();diffuseColor.rgb*=1.0-0.3*NL_WET*nlWet-0.45*nlPud;\n#endif')  // wet surfaces look darker
      .replace('#include <envmap_fragment>',`outgoingLight=sqrt(outgoingLight*outgoingLight+diffuseColor.rgb*diffuseColor.rgb*nightLights());
#ifdef NL_WET
#ifdef NL_REFL
if(nlWet>0.01&&vNlW.y<0.36&&normalize(vNlN).y>0.9){float mk;vec3 me=nlMirror(nlPud,mk);mk*=1.0-0.8*smoothstep(0.03,0.12,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));outgoingLight=outgoingLight*(1.0-0.6*mk)+me*mk;}
#else
vec3 nlV=normalize(cameraPosition-vNlW);outgoingLight+=nlSky*nlPud*(0.03+0.3*pow(1.0-max(nlV.y,0.0),6.0));
#endif
outgoingLight+=nlSpec*NL_WET*nlWet*1.2*(1.0+2.5*nlPud);
#endif
#include <envmap_fragment>`);
  };
  mat.customProgramCacheKey=()=>'nightlights'+wet+(o.glint?'g':'')+(o.refl?'r':'')+(prev?'+'+prev.toString():'');
  mat.needsUpdate=true;
}
addNightLights(facadeMat);addNightLights(crowdMat);addNightLights(propMat,0.55,{glint:true,refl:true});addNightLights(carMat,0.55);addNightLights(terMat,0.55);addNightLights(groundMat,1,{glint:true,refl:true});  // roads and pavements get wet

/* halos: a soft glow around every lit lamp, headlight, tail light and traffic signal. They're all points in one
   buffer, drawn in one go with additive blending (light adds up), and sized in metres so they shrink with distance. */
const HMAX=2600,hPos=new Float32Array(HMAX*3),hCol=new Float32Array(HMAX*3),hSize=new Float32Array(HMAX);
const haloGeo=new THREE.BufferGeometry();
haloGeo.setAttribute('position',new THREE.BufferAttribute(hPos,3).setUsage(THREE.DynamicDrawUsage));
haloGeo.setAttribute('hcol',new THREE.BufferAttribute(hCol,3).setUsage(THREE.DynamicDrawUsage));
haloGeo.setAttribute('hsize',new THREE.BufferAttribute(hSize,1).setUsage(THREE.DynamicDrawUsage));
const haloMat=new THREE.ShaderMaterial({uniforms:{scale:{value:500},fogNear:{value:70},fogFar:{value:220},mist:{value:0}},
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  // each halo is pulled 0.7 m toward the camera so the lamp's own box doesn't cut it in half; fog fades far ones
  // (in fog (mist) a light's glow spreads wider and softer, and shows a little further than the fog lets things be seen)
  vertexShader:`attribute vec3 hcol;attribute float hsize;uniform float scale,fogNear,fogFar,mist;varying vec3 vC;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);float d=length(mv.xyz);mv.xyz-=mv.xyz/d*min(0.7,d*0.5);
  gl_Position=projectionMatrix*mv;gl_PointSize=min(hsize*(1.0+1.8*mist)*scale/max(-mv.z,0.1),512.0);
  vC=hcol*(1.0-smoothstep(fogNear,fogFar*(1.0+1.2*mist),d));}`,
  fragmentShader:`uniform float mist;varying vec3 vC;void main(){vec2 p=gl_PointCoord*2.0-1.0;float r=length(p);if(r>1.0)discard;
  float a=pow(1.0-r,2.2)*0.75+pow(1.0-r,10.0)*0.6;a=mix(a,pow(1.0-r,1.6)*0.42+pow(1.0-r,12.0)*0.5,mist);gl_FragColor=vec4(vC*a,1.0);}`});
const halos=new THREE.Points(haloGeo,haloMat);halos.frustumCulled=false;halos.renderOrder=2;scene.add(halos);

const LAMP_COL=new THREE.Vector3(1,0.8,0.52),HEAD_COL=new THREE.Vector3(1,0.95,0.82);
const _cand=[],_gl=[],_nf=new THREE.Vector3();
function updateNightLights(){
  const on=clamp(night*1.6-0.1,0,1),U=nlU,cp=camera.position;
  // the spot the lights are picked around: 25 m ahead of the camera on the ground
  camera.getWorldDirection(_nf);const fx=cp.x+_nf.x*25,fz=cp.z+_nf.z*25;
  let n=0,h=0;
  const halo=(x,y,z,size,r,g,b)=>{if(h>=HMAX)return;hPos[h*3]=x;hPos[h*3+1]=y;hPos[h*3+2]=z;hCol[h*3]=r;hCol[h*3+1]=g;hCol[h*3+2]=b;hSize[h]=size;h++;};
  if(on>0){
    const maxN=OPT.lights,maxCars=OPT.lights>=32?NL_CARS:OPT.lights>=16?6:3;  // (the 'Night lights' setting)
    // up on a roof or Pocket Tower's deck: its own lamps first (small pools of light all round you)
    if(player.deck&&player.deck.lamps)for(const [x,y,z] of player.deck.lamps){if(n>=maxN-4)break;
      U.nlP.value[n].set(x,y,z,7);U.nlD.value[n].set(0,-1,0,0);U.nlC.value[n].copy(LAMP_COL).multiplyScalar(1.2*on);n++;halo(x,y,z,1.4,0.6*on,0.5*on,0.32*on);}
    n=busLights(U,n,on);n=rideLights(U,n,on);  // riding a bus or a train: its lights
    // traffic headlights (and yours): a beam from the front of the car, angled slightly down
    // your car first: a longer, brighter beam (per pixel like every other light, so it lights big flat walls too)
    if(player.car&&!player.car.ign&&(lampOk(player.car,0)||lampOk(player.car,1))){  // (not until the engine has started: js/carboard.js)
const c=player.car,s=Math.sin(c.h),co=Math.cos(c.h),q=c.obj.position,hk=lampOk(c,0)&&lampOk(c,1)?1:0.55;  // (a broken headlight: js/damage.js)
      U.nlP.value[n].set(q.x-s*(c.T.hl+0.2),q.y+0.8,q.z-co*(c.T.hl+0.2),58);
      U.nlD.value[n].set(-s*0.995,-0.09,-co*0.995,0.8);U.nlC.value[n].copy(HEAD_COL).multiplyScalar(2.5*on*hk);n++;}
    _cand.length=0;const cars=player.car&&!player.car.ign?[player.car,...traffic]:traffic;
    for(const c of cars){const q=c.obj.position;_cand.push([Math.hypot(q.x-fx,q.z-fz),c]);}
    _cand.sort((a,b)=>a[0]-b[0]);
    const lastCar=_cand[Math.min(maxCars,_cand.length-1)],carFar=_cand.length>maxCars?lastCar[0]:1e9;
    for(let i=0;i<Math.min(maxCars,_cand.length);i++){const [d,c]=_cand[i];if(c===player.car)continue;  // (yours is above)
      const k=on*clamp((carFar-d)/15,0,1)*((lampOk(c,0)+lampOk(c,1))/2);if(k<=0)continue;
      const s=Math.sin(c.h),co=Math.cos(c.h),q=c.obj.position;
      U.nlP.value[n].set(q.x-s*(c.T.hl+0.2),q.y+0.75,q.z-co*(c.T.hl+0.2),30);
      U.nlD.value[n].set(-s*0.99,-0.12,-co*0.99,0.74);U.nlC.value[n].copy(HEAD_COL).multiplyScalar(3.6*k);n++;}
    // street lamps: a wide cone pointing down from the lamp head
    _cand.length=0;
    for(const ch of chunks.values()){for(let i=0;i<ch.lamps.length;i+=2){const x=ch.lamps[i],z=ch.lamps[i+1];_cand.push([Math.hypot(x-fx,z-fz),x,z,6,15,1]);}
      for(let i=0;i<ch.hlamps.length;i+=5){const x=ch.hlamps[i],z=ch.hlamps[i+2];_cand.push([Math.hypot(x-fx,z-fz),x,z,ch.hlamps[i+1],ch.hlamps[i+3],ch.hlamps[i+4]]);}}
    for(const S of STRUCTS)if(S.built)for(let i=0;i<S.lamps.length;i+=5){const L=S.lamps,x=L[i],z=L[i+2];_cand.push([Math.hypot(x-fx,z-fz),x,z,L[i+1],L[i+3],L[i+4]]);}  // (the pier's)  // (lights up on stations etc.: x, y, z, reach, strength)
    for(const c of FIRES){const q=c.obj.position,I=fireI(c)*(c.fire.fl||1);if(I>0.02)_cand.push([Math.hypot(q.x-fx,q.z-fz),q.x,q.z,q.y+1.8,16,I*1.3,FIRE_COL]);}  // a burning car (js/damage.js)
    for(const [x,y,z] of HELI_SPOTS)_cand.push([Math.hypot(x-fx,z-fz),x,z,y,20,1.8]);  // a police helicopter's searchlight on the ground (js/helitraffic.js)
    _cand.sort((a,b)=>a[0]-b[0]);
    const slots=maxN-n,lampFar=_cand.length>slots?_cand[slots][0]:1e9;
    for(let i=0;i<Math.min(slots,_cand.length);i++){const [d,x,z,y,reach,str,col]=_cand[i],k=on*str*clamp((lampFar-d)/18,0,1);if(k<=0)continue;
      U.nlP.value[n].set(x,y,z,reach);U.nlD.value[n].set(0,-1,0,0.05);U.nlC.value[n].copy(col||LAMP_COL).multiplyScalar(1.7*k);n++;}
    // halos: every lamp head, the traffic signals, and the head and tail lights of moving traffic (and yours)
    for(const ch of chunks.values()){
      for(let i=0;i<ch.lamps.length;i+=2)halo(ch.lamps[i],6.15,ch.lamps[i+1],5,0.72*on,0.58*on,0.36*on);
      const g=ch.glows;for(let i=0;i<g.length;i+=7)halo(g[i],g[i+1],g[i+2],g[i+3],g[i+4]*on,g[i+5]*on,g[i+6]*on);  // the airport's runway and taxiway lights
      for(const s of ch.signals){const st=sigLampState(s);if(st==='off')continue;const c=SIG_COL[st];
        halo(s.x+s.fx*0.1,s.walk?1.97:SIG_Y[st],s.z+s.fz*0.1,s.walk?0.9:1.5,c.r*0.45*on,c.g*0.45*on,c.b*0.45*on);}}
    for(const c of FIRES){const q=c.obj.position,I=fireI(c)*(c.fire.fl||1)*on;if(I>0.02)halo(q.x,q.y+1.4,q.z,5,I*0.9,I*0.42,I*0.1);}  // (a burning car's glow)
    planeHalos(halo,on);
    _gl.length=0;
    for(const c of cars){const q=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h),T=c.T;
      // brighter when the light points at you: headlights from the front, tail lights from behind
      const tx=cp.x-q.x,tz=cp.z-q.z,tl=Math.hypot(tx,tz)||1,face=(-s*tx-co*tz)/tl,fr=on*(0.15+0.85*Math.max(face,0)),lu=c.rig.children[1]&&c.rig.children[1].material.userData.lu,bk=on*(0.25+0.75*Math.max(-face,0))*(lu&&lu.lB.value?1.8:1);  // (brighter while braking: updateCarLamps)
      for(const sx of T.bike?[0]:[-1,1]){const lx=sx*T.hw*0.68;  // (a bike: one lamp each end)
        const fi=sx>0?1:0;if(lampOk(c,fi))halo(q.x+lx*co-s*T.hl,q.y+(T.hy||0.75),q.z-lx*s-co*T.hl,1.7,fr*0.95,fr*0.9,fr*0.75);
        if(lampOk(c,fi+2))halo(q.x+lx*co+s*T.hl,q.y+(T.ty||0.85),q.z-lx*s+co*T.hl,0.9,bk*0.7,bk*0.06,bk*0.04);}
      if(wet>0.01&&tl<60){const hf=on*Math.max(face,0)*1.3,tb=on*Math.max(-face,0)*(lu&&lu.lB.value?2:1);  // (the pair as one point: a streak each would be twice the cost)
        _gl.push([tl,q.x-s*T.hl,q.y+(T.hy||0.75),q.z-co*T.hl,hf,hf*0.93,hf*0.78],[tl+0.5,q.x+s*T.hl,q.y+(T.ty||0.85),q.z+co*T.hl,tb*1.1,tb*0.08,tb*0.05]);}}
  }
  let g=0;if(_gl.length&&on>0){_gl.sort((a,b)=>a[0]-b[0]);
    for(const [d,x,y,z,r,gg,b] of _gl){if(g>=NG)break;if(r+gg+b<0.05)continue;const f=clamp((60-d)/15,0,1);glU.glP.value[g].set(x,y,z);glU.glC.value[g].set(r*f,gg*f,b*f);g++;}}
  glU.glN.value=g;
  U.nlN.value=n;halos.visible=h>0;haloGeo.setDrawRange(0,h);
  for(const a of ['position','hcol','hsize'])haloGeo.attributes[a].needsUpdate=true;
  const hb=renderer.getDrawingBufferSize(_bs).y;haloMat.uniforms.scale.value=hb/(2*Math.tan(camera.fov*Math.PI/360));
  haloMat.uniforms.fogNear.value=scene.fog.near;haloMat.uniforms.fogFar.value=scene.fog.far;
}
export {FIRE_COL,NL,NL_CARS,NG,NL_SNAP,nlU,glU,addNightLights,HMAX,hPos,hCol,hSize,haloGeo,haloMat,halos,LAMP_COL,
  HEAD_COL,_cand,_gl,_nf,updateNightLights};

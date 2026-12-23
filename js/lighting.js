/* Extra daylight, aerial perspective and contact shadows for the visual
   experiment. No additional scene render or full-screen pass. */
import * as THREE from 'three';
import {detailed} from './visuals.js';
import {smooth} from './util.js';

const lightingArt=detailed('lighting');
const noonSky=new THREE.Color(0x3577c6),noonHaze=new THREE.Color(0xc5dfec);
const lowSky=new THREE.Color(0x394c87),lowHaze=new THREE.Color(0xffaa60);
const blueHour=new THREE.Color(0x353d78),afterglow=new THREE.Color(0xc77976);
const sunlight=new THREE.Color(0xffe5bc),lowLight=new THREE.Color(0xffad62);

// Adjust the colours before the existing weather and forest dimming.
function daylight(sky,sun,el){
  const u=sky.uniforms,day=smooth(-.19,.035,el),warm=1-smooth(.01,.54,el);
  const edge=1-smooth(-.12,.062,el);
  if(!day)return;
  u.top.value.lerp(noonSky,day).lerp(lowSky,day*warm).lerp(blueHour,edge*day);
  u.hor.value.lerp(noonHaze,day).lerp(lowHaze,day*warm).lerp(afterglow,edge*day);
  if(el>-.05){
    sun.color.lerp(sunlight,.68*day).lerp(lowLight,warm*day);
    sun.intensity*=1+.18*day+.18*day*warm;
  }
  u.glow.value.lerp(lowLight,warm*day*.92*smooth(-.11,.045,el));
}

const airGLSL=`
// A low-precision texture read turns continuous slopes into depth steps.
// Keep the resolved depth at high precision before reconstructing view Z.
uniform highp sampler2D sceneZ;
uniform mat3 airBasis;
uniform vec4 airLens,airLight;
uniform vec2 airPixel;
uniform vec3 airSun,airFog;

float viewZ(vec2 uv){
  float d=texture2D(sceneZ,uv).r;
  return airLens.x/(1.-d*airLens.y);
}
// Opposing samples cancel on a sloping plane. Reject depths outside the
// small physical neighbourhood so foreground branches don't outline the sky.
float horizonSlope(float dz,float span){
  float accept=1.-smoothstep(span*1.4,span*3.8,abs(dz));
  return dz*inversesqrt(span*span+dz*dz)*accept;
}
float valley(vec2 offset,float z,float span,float threshold){
  float a=z-viewZ(vUv+offset),b=z-viewZ(vUv-offset);
  float bend=smoothstep(threshold,2.*threshold,a+b);
  return max(0.,horizonSlope(a,span)+horizonSlope(b,span)-.08)*bend;
}
float groundShade(float z,float pixel,float threshold){
  float r=clamp(.22/pixel,2.,10.);
  vec2 p=airPixel*r;
  float d=pixel*r;
  float v=valley(vec2(p.x,0.),z,d,threshold)+valley(vec2(0.,p.y),z,d,threshold);
  v+=valley(p*.34,z,d*.481,threshold)+valley(p*vec2(.34,-.34),z,d*.481,threshold);
  return min(.36,v*.156)*(1.-smoothstep(18.,51.,z));
}
vec3 airLightAt(vec3 c){
  float z=viewZ(vUv);
  vec3 ray=airBasis*vec3((vUv*2.-1.)*airLens.zw,-1.);
  float d=z*length(ray);
  vec3 dir=normalize(ray);
  float day=airLight.x,warm=airLight.y,clear=airLight.z;
  float l=dot(c,vec3(.213,.715,.072));
  // Ignore centimetre-scale relief like paint. Convert the clearance
  // to view depth on slopes before branching on the centre depth.
  float pixel=2.*airLens.w*z*airPixel.y;
  vec2 slope=vec2(dFdx(z),dFdy(z))/pixel;
  float threshold=.016*sqrt(1.+dot(slope,slope));
  if(z<51.&&airLight.w>.5)c*=1.-groundShade(z,pixel,threshold)*(.47+.53*day);
  // Lift cool, dark midtones without washing out true black or night.
  float shade=(1.-smoothstep(.18,.58,l))*day;
  c+=vec3(.019,.036,.054)*shade*smoothstep(.012,.18,l);
  float green=smoothstep(.015,.26,c.g-max(c.r,c.b));
  c=mix(c,vec3(l),(.084+.15*green)*day);
  c*=mix(vec3(1.),vec3(1.06,.975,.92),green*day);
  if(d>6.&&z<airLens.x/(1.-airLens.y)*.999){
    // Depth in the far terrain pass is compressed into the last 300 m.
    // Use a continuous, bounded extinction curve across that transition.
    float facing=max(0.,dot(dir,airSun));
    float glare=pow(facing,8.);
    float haze=.073*(1.-exp(-(d-6.)*.011))+.31*(1.-exp(-(d-6.)*.00095));
    float thin=smoothstep(.08,.53,dir.y);
    vec3 scatter=mix(airFog*vec3(.62,.78,.95),vec3(1.,.66,.38),warm*glare);
    float amount=haze*clear*(1.-.57*thin)*(1.+glare*.23);
    c=mix(c,scatter,amount);
  }
  return c;
}`;

function installAir(renderer,target,material){
  if(!lightingArt||!renderer.capabilities.isWebGL2)return;
  // Preserve the multisample target's 24/8 depth-stencil format for the
  // resolve. Three resizes and disposes this attachment with its target.
  const z=new THREE.DepthTexture(1,1,THREE.UnsignedInt248Type);
  z.format=THREE.DepthStencilFormat;
  target.depthTexture=z;
  Object.assign(material.uniforms,{
    sceneZ:{value:z},airLens:{value:new THREE.Vector4()},airLight:{value:new THREE.Vector4()},
    airPixel:{value:new THREE.Vector2()},airBasis:{value:new THREE.Matrix3()},
    airSun:{value:new THREE.Vector3()},airFog:{value:new THREE.Color()}
  });
  material.fragmentShader=material.fragmentShader.replace('vec3 filmLook(vec3 c){',
    airGLSL+'\nvec3 filmLook(vec3 c){\n  if(airLight.w>=0.)c=airLightAt(c);');
}

function updateAir(mat,camera,size,sky,fog,weather,enabled,shadows){
  const u=mat.uniforms;
  if(!u.sceneZ)return;
  const s=sky.uniforms.sunDir.value,el=s.y;
  const day=smooth(-.18,.18,el),warm=smooth(-.17,.01,el)*(1-smooth(.02,.42,el));
  u.airLight.value.set(day,warm,(1-weather)*(.24+.76*day),enabled?Number(shadows>0):-1);
  u.airLens.value.set(camera.near,1-camera.near/camera.far,
    1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
  u.airBasis.value.setFromMatrix4(camera.matrixWorld);
  u.airPixel.value.set(1/size.x,1/size.y);
  u.airSun.value.copy(s).normalize();
  u.airFog.value.copy(fog.color);
}

export {lightingArt,daylight,installAir,updateAir};

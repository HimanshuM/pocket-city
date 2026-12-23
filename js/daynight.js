/* ---------- day and night ---------- */
import {lightingArt,daylight} from './lighting.js';
import * as THREE from 'three';
import {DAY_LEN,lerp,smooth} from './util.js';
import {SUN_NEAR,camera,hemi,scene,setBloomAmt,setBloomThr,skyMat,starMat,sun,sunNear} from './renderer.js';
import {FAC_U,carLightMat,facadeMat,glowMat} from './textures.js';
import {CAB} from './carparts.js';
import {trClock} from './trains.js';
import {keys,murk,playing} from './index.js';  // (files loaded later: index.js runs every module in order)
let dayT=10/24;  // time of day as 0..1 (0.5 = noon); start at 10:00
const C={nTop:new THREE.Color(0x050a1f),dTop:new THREE.Color(0x4f9be8),duTop:new THREE.Color(0x6a5a9a),nHor:new THREE.Color(0x18203f),dHor:new THREE.Color(0xbfe3ff),duHor:new THREE.Color(0xff9a62),
  sunD:new THREE.Color(0xfff4e0),sunDu:new THREE.Color(0xff8a4a),moon:new THREE.Color(0x8fa8ff),hN:new THREE.Color(0x4a5a8a),hD:new THREE.Color(0xd6ecff)};
let night=0,dayLit=0,goldH=0;  // (dayLit: how much daylight, 0..1; goldH: golden hour, 0..1)
const C_GOLD=new THREE.Color(1,0.66,0.36),C_SHADE=new THREE.Color(0.56,0.64,0.88);
/* light that follows the sky. The sky's own light (hemi, which fills the shadows) takes its colour and strength from the
   sky as it's drawn (skyAmb), so shade is blue under a blue sky and pink in the afterglow, and stays bright as long as
   the sky does; at night a floor of dim blue (AMB_NIGHT) takes over. The light from below (hemi.groundColor) is what
   bounces off the ground: the sun's and the sky's light times the ground's colour (G_ALB), so walls in shade and the
   undersides of roofs get a warm fill by day. And as the light gets low, both lights are turned up (AMB_LOW, SUN_LOW:
   eyes and cameras open up), so golden hour and dusk aren't dark. */
const AMB_SKY=0.53,AMB_GREY=0.35,AMB_LOW=0.65,SUN_LOW=0.3,AMB_NIGHT=0.28,SUN_BOUNCE=0.7,G_ALB=new THREE.Color(0.40,0.37,0.31);
const _skyA=new THREE.Color(),_bncA=new THREE.Color(),_gryA=new THREE.Color(),lumOf=c=>c.r*0.2126+c.g*0.7152+c.b*0.0722;
// how many windows have a light on at each hour, homes and offices (facadeMat's shader lights each window whose own
// number is under it: FAC_U.fwLit, js/textures.js), so they come on one by one at dusk and go out through the night
const LIT_HOME=[[0,0.2],[1,0.1],[3,0.05],[5,0.07],[6,0.3],[7.5,0.34],[16,0.3],[18,0.5],[19.5,0.62],[22,0.55],[23.5,0.3],[24,0.2]];
const LIT_OFFICE=[[0,0.13],[5,0.1],[6.5,0.35],[16,0.5],[18.5,0.55],[20,0.36],[22,0.2],[24,0.13]];
const litAt=(T,h)=>{let i=1;while(i<T.length-1&&T[i][0]<h)i++;const a=T[i-1],b=T[i];return a[1]+(b[1]-a[1])*Math.min(1,Math.max(0,(h-a[0])/(b[0]-a[0])));};
function updateSky(dt,F){
  dayT=(dayT+dt*(keys.KeyT&&playing()?40:1)/DAY_LEN)%1;
  const ang=(dayT-0.25)*Math.PI*2,el=Math.sin(ang),day=smooth(-0.1,0.35,el),dusk=1-smooth(0,0.3,Math.abs(el+0.03));
  night=1-smooth(-0.22,0.02,el);dayLit=day;
  CAB.u.cabNight.value=night;
  // golden hour: the low sun just after sunrise and before sunset (strongest a few degrees up): warm strong light, long
  // shadows tinted blue by the sky, a warm band along the horizon toward the sun and a pink one opposite, sun rays
  goldH=smooth(-0.07,0.0,el)*(1-smooth(0.1,0.3,el));
  const u=skyMat.uniforms;u.gold.value=goldH;
  u.top.value.copy(C.nTop).lerp(C.dTop,day).lerp(C.duTop,dusk*0.5);
  u.hor.value.copy(C.nHor).lerp(C.dHor,day).lerp(C.duHor,dusk*0.65);
  scene.fog.color.copy(u.hor.value);
  let dx=Math.cos(ang),dy=el,dz=0.4;
  u.sunDir.value.set(dx,dy,dz);u.glow.value.copy(C.sunD).lerp(C.sunDu,dusk).lerp(C_GOLD,goldH*0.4).multiplyScalar(smooth(-0.12,0.05,el));
  // the moon rises opposite the sun but stays low in the southern sky (at most ~25 degrees up), so its
  // reflection on the sea stretches toward the horizon like a moonlit path instead of a blob below you
  const hl=Math.hypot(Math.cos(ang),0.4),me=0.12+0.32*smooth(0,0.8,-el),mx=-Math.cos(ang)/hl*Math.cos(me),mz=0.4/hl*Math.cos(me),my=Math.sin(me);
  u.moonDir.value.set(mx,my,mz);u.moonAmt.value=night;
  {const a=(trClock()/DAY_LEN/9+0.1)*Math.PI*2;u.moonPh.value.set(0.8*Math.sin(a),0.14,1).normalize();}  // (its phase: waxing to full to waning over nine days, never less than gibbous)
  const low=1-smooth(0.08,0.5,el),isSun=el>-0.05;  // (low: how low the light is, 1 from a little before sunset on)
  if(isSun){sun.color.copy(C.sunD).lerp(C.sunDu,dusk).lerp(C_GOLD,goldH*0.45);sun.intensity=0.62*(1+SUN_LOW*low)*Math.max(smooth(-0.05,0.15,el),smooth(-0.04,0.05,el)*goldH*1.15);}
  else{dx=mx;dy=my;dz=mz;sun.color.copy(C.moon);sun.intensity=0.22*smooth(0.05,0.3,-el);}
  if(lightingArt){
    daylight(skyMat,sun,el);
    scene.fog.color.copy(u.hor.value);
  }
  dy=Math.max(dy,0.1);const L=Math.hypot(dx,dy,dz);
  sun.position.set(F.x+dx/L*160,F.y+dy/L*160,F.z+dz/L*160);sun.target.position.set(F.x,F.y,F.z);  // (F.y: shadows follow you up the tower)
  if(sun.castShadow)snapShadow(sun,F.x,F.y,F.z,dx/L,dy/L,dz/L,sun.shadow.camera.right);
  nearShadowFollow(F,dx/L,dy/L,dz/L);
  // the sky's light: the sky's colour half way up (greyer under cloud or fog), cool in the golden hour's shade
  _skyA.copy(u.hor.value).lerp(u.top.value,0.5);let sl=lumOf(_skyA);_skyA.lerp(_gryA.setScalar(sl),Math.min(1,AMB_GREY+0.5*murk)).multiplyScalar(AMB_SKY*(1+AMB_LOW*low));
  sl=lumOf(_skyA);_skyA.lerp(_gryA.copy(C_SHADE).multiplyScalar(sl/lumOf(C_SHADE)),goldH*0.4);
  const nf=AMB_NIGHT*smooth(0.5,1,night);_skyA.r+=C.hN.r*nf;_skyA.g+=C.hN.g*nf;_skyA.b+=C.hN.b*nf;
  const hi=Math.max(_skyA.r,_skyA.g,_skyA.b,0.001);hemi.intensity=hi;hemi.color.copy(_skyA).multiplyScalar(1/hi);
  // the light from below: the sun's (less under cloud) and the sky's, off the ground
  _bncA.copy(sun.color).multiplyScalar(isSun?sun.intensity*Math.max(el,0)*SUN_BOUNCE*(1-0.6*murk):0).add(_skyA).multiply(G_ALB);
  hemi.groundColor.copy(_bncA).multiplyScalar(1/hi);
  if(lightingArt){
    const light=smooth(-.11,.3,el)*(1-murk);
    hemi.groundColor.multiplyScalar(1+.16*light);
    hemi.color.r*=1+.09*light;
    hemi.color.b*=1+.06*light;
  }
  facadeMat.emissiveIntensity=night*1.1;FAC_U.fwLit.value.set(litAt(LIT_HOME,dayT*24),litAt(LIT_OFFICE,dayT*24));
  glowMat.color.setRGB(lerp(0.55,1,night),lerp(0.53,0.93,night),lerp(0.47,0.7,night));
  carLightMat.color.setScalar(lerp(0.5,1,night));
  // bloom: by day only the brightest things glow (the sun, white walls in full light); at night lights bleed more
  setBloomAmt(lerp(0.15,0.5,night));setBloomThr(lerp(0.95,0.64,night));
  starMat.opacity=smooth(0.45,1,night);  // (not while the afterglow is still bright)
}

// the sharp shadow's square (sunNear, js/renderer.js): centred a little ahead of you the way the camera looks, and
// snapped to its own texels across the light's view, so shadow edges stay put as you move instead of crawling
const _nsD=new THREE.Vector3();
function nearShadowFollow(F,dx,dy,dz){if(!sunNear.castShadow)return;
  camera.getWorldDirection(_nsD);const h=Math.hypot(_nsD.x,_nsD.z)||1;let cx=F.x+_nsD.x/h*8,cy=F.y,cz=F.z+_nsD.z/h*8;
  snapShadow(sunNear,cx,cy,cz,dx,dy,dz,SUN_NEAR);
}
function snapShadow(light,cx,cy,cz,dx,dy,dz,extent){
  const xl=Math.hypot(dz,dx)||1,ax=dz/xl,az=-dx/xl,bx=dy*az,by=dz*ax-dx*az,bz=-dy*ax,t=2*extent/light.shadow.mapSize.x;  // (the light's right (ax, 0, az) and up (dir x right))
  const px=ax*cx+az*cz,py=bx*cx+by*cy+bz*cz,sx=Math.round(px/t)*t-px,sy=Math.round(py/t)*t-py;
  cx+=ax*sx+bx*sy;cy+=by*sy;cz+=az*sx+bz*sy;
  light.target.position.set(cx,cy,cz);light.position.set(cx+dx*160,cy+dy*160,cz+dz*160);}
function setDayT(v){return dayT=v;}  // (other files can't assign an import: they call this)
export {dayT,C,night,dayLit,goldH,C_GOLD,C_SHADE,updateSky,_nsD,nearShadowFollow,setDayT,AMB_SKY,AMB_GREY,AMB_LOW,
  SUN_LOW,AMB_NIGHT,SUN_BOUNCE,G_ALB,_skyA,_bncA,_gryA,lumOf,LIT_HOME,LIT_OFFICE,litAt};

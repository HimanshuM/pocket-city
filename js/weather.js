/* ---------- weather: rain showers ---------- */
import * as THREE from 'three';
import {CH,LOT,NEW_WORLD,OPT,R,R0,clamp,lerp,rng,smooth} from './util.js';
import {bloomAmt,bloomThr,camera,hemi,scene,setBloomAmt,setBloomThr,skyMat,starMat,sun} from './renderer.js';
import {groundMat} from './textures.js';
import {LANDMAP_U,LAND_GLSL,SEA_Y} from './coast.js';
import {RIVER_GLSL,RIVER_U} from './river.js';
import {gptIndoor} from './terminus.js';
import {mlIndoor} from './mltrack.js';
import {traffic,v3} from './cars.js';
import {airIndoor} from './airport.js';
import {player} from './player.js';
import {dayLit,dayT,night} from './daynight.js';
import {thunder} from './audio.js';
import {haloMat,nlU} from './nightlights.js';
import {curInt,forestDim,nrdDeckOver,nwHazeL,seaFx,seaUnder,spaceUnder,toast,tunDim,tunIn,v2Indoor,v2Tile} from './index.js';  // (files loaded later: index.js runs every module in order)
// rain (0..1) is how hard it's raining now; it eases toward rainTarget over ~20 s. Showers come and go by themselves
// (dry spells of 4-10 min, showers of 2-5 min), and R switches it by hand. wet (0..1) is how wet the ground is: it
// soaks up quickly once it rains and dries slowly afterwards.
let rain=0,rainTarget=0,wet=0,weatherT=240+R0()*360;
// (st: a thunderstorm: heavier rain, a darker sky, wind, lightning and thunder; showers that come by themselves are
// storms 30% of the time)
function setRain(on,st){rainTarget=on?(st?1:0.75+R0()*0.25):0;stormTarget=on&&st?1:0;weatherT=on?(st?180:120)+R0()*180:240+R0()*360;if(on)mistHold=0;}
let storm=0,stormTarget=0;
/* mist (0..1): fog. Some mornings (mistNext, rolled each noon for the next morning: 40%) it gathers from about 02:30,
   is thickest round dawn and burns off between 07:30 and 10:00; R can also bring it (mistHold: real seconds it stays).
   It's a low murk: the fog closes in to under 100 m, the sky turns a soft white (pale grey at night), the sun is a
   pale disc, lamps and headlights glow in it, and the streets are damp with it. murk: rain or mist, whichever is
   more (the skyline and far hills fade into it). */
let mist=0,mistNext=0,mistRolled=false,mistHold=0,murk=0;
function setFog(on){mistHold=on?360:0;if(on){rainTarget=0;weatherT=Math.max(weatherT,400);}}
function mistSchedule(){const t=dayT;return mistNext*smooth(0.1,0.19,t)*(1-smooth(0.31,0.42,t));}
// R: clear -> rain -> fog -> clear (what the weather is now, by what it's heading for)
function weatherNow(){return mistHold>0?'fog':rainTarget>0?(stormTarget?'storm':'rain'):'clear';}
function cycleWeather(){const w=weatherNow();if(w==='clear'){setRain(true);toast('Weather: rain');}
  else if(w==='rain'){setRain(true,true);toast('Weather: thunderstorm');}
  else if(w==='storm'){setRain(false);setFog(true);toast('Weather: fog');}else{setFog(false);setRain(false);toast('Weather: clear');}}

/* lightning (in a thunderstorm): every few seconds a strike somewhere 300 m to 1.5 km away. It lights the whole sky
   and city for a moment in one to three flickers (flash: hemi light, sky and fog brighter and bluer), and most strikes
   show a bolt: a jagged ribbon from the clouds to the ground with a few branches, facing the camera, drawn additively
   so the glow setting blooms it (one draw call while it shows). The thunder follows after the time sound takes to
   get there (343 m/s): a crack and a long rumble close by, only a low rumble far off (thunder in js/audio.js). */
const LT={t:9,f:0,age:9,pulses:[],peak:0,bolt:false,q:[]};
const boltGeo=new THREE.BufferGeometry(),boltMat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
const boltMesh=new THREE.Mesh(boltGeo,boltMat);boltMesh.frustumCulled=false;boltMesh.visible=false;boltMesh.renderOrder=3;scene.add(boltMesh);
function makeBolt(x,z){const cp=camera.position,P=[],C=[],I=[],top=[x+(R0()-0.5)*120,420+R0()*160,z+(R0()-0.5)*120];
  // a ribbon along the points, w wide, facing the camera, in colour c
  const ribbon=(pts,w,c)=>{for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],m=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
      const s=v3.norm(v3.cross(v3.sub(b,a),v3.sub([cp.x,cp.y,cp.z],m))),k=P.length/3,wi=w*(1-0.5*i/pts.length);
      for(const q of [v3.add(a,s,-wi),v3.add(a,s,wi),v3.add(b,s,wi),v3.add(b,s,-wi)]){P.push(...q);C.push(...c);}
      I.push(k,k+1,k+2,k,k+2,k+3);}};
  // a jagged path from p down n steps toward the ground point (gx, gz) (or by drift for a branch)
  const path=(p,n,gx,gz,drop)=>{const pts=[p];let [px,py,pz]=p;
    for(let i=1;i<=n;i++){const f=1/(n-i+1);px+=(gx-px)*f+(R0()-0.5)*26;pz+=(gz-pz)*f+(R0()-0.5)*26;py-=drop/n*(0.6+R0()*0.8);pts.push([px,Math.max(py,0),pz]);}return pts;};
  const main=path(top,26,x,z,top[1]);main[main.length-1][1]=0;
  ribbon(main,9,[0.22,0.25,0.5]);ribbon(main,1.4,[1,1,1]);
  for(let b=0;b<2+(R0()*3|0);b++){const i0=3+(R0()*14|0),p=main[i0],d=(R0()<0.5?-1:1)*(60+R0()*120),br=path(p,7+(R0()*6|0),p[0]+d,p[2]+d*(R0()-0.5),p[1]*(0.3+R0()*0.3));
    ribbon(br,4,[0.12,0.13,0.28]);ribbon(br,0.7,[0.75,0.78,0.95]);}
  boltGeo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));boltGeo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));boltGeo.setIndex(I);
  boltGeo.computeBoundingSphere();}
function lightning(dt,k){LT.age+=dt;
  if(k>0.35){LT.t-=dt;if(LT.t<=0){LT.t=(3+R0()*11)/Math.min(1,k*1.2);
    const d=300+R0()*1200,a=R0()*Math.PI*2,cp=camera.position,x=cp.x+Math.cos(a)*d,z=cp.z+Math.sin(a)*d;
    LT.bolt=R0()<0.6;LT.peak=(LT.bolt?1:0.5)*clamp(1.5-d/1500,0.45,1);LT.age=0;LT.pulses=[[0,1]];
    for(let n=R0()*3|0,t=0;n>0;n--){t+=0.07+R0()*0.16;LT.pulses.push([t,0.5+R0()*0.5]);}
    if(LT.bolt)makeBolt(x,z);LT.q.push([performance.now()/1000+d/343,d]);}}
  let f=0;for(const [t0,a] of LT.pulses)if(LT.age>=t0)f+=a*Math.exp(-(LT.age-t0)/0.075);LT.f=f*LT.peak;
  boltMesh.visible=LT.bolt&&LT.age<LT.pulses[LT.pulses.length-1][0]+0.2&&!curInt;boltMat.opacity=clamp(f*1.3,0,1);
  const now=performance.now()/1000;while(LT.q.length&&LT.q[0][0]<=now)thunder(LT.q.shift()[1]);}
const _lc=new THREE.Color(0.55,0.6,0.85);
// a thunderstorm's look (k: how stormy, while it rains) and the lightning's flash
function stormFx(dt,k){const u=skyMat.uniforms;
  u.top.value.multiplyScalar(1-0.5*k);u.hor.value.multiplyScalar(1-0.4*k);scene.fog.color.multiplyScalar(1-0.4*k);
  scene.fog.far=lerp(scene.fog.far,110,k);sun.intensity*=1-0.5*k;hemi.intensity*=1-0.15*k;
  rainMat.uniforms.wind.value.set(1.5,0.8).multiplyScalar(1+2*k);rainMat.uniforms.col.value.copy(scene.fog.color).multiplyScalar(1.5).addScalar(0.08);  // (the drops: from the darker haze)
  lightning(dt,k);const f=LT.f;if(f<0.002)return;
  hemi.intensity+=1.5*f;hemi.color.lerp(_lc,Math.min(1,f));
  for(const c of [u.top.value,u.hor.value,scene.fog.color])c.add(_mw.copy(_lc).multiplyScalar(0.75*f));
  setBloomAmt(bloomAmt+(0.2*f));}

/* the drops: thin streaks in a 50 x 30 x 50 m box that travels with the camera. Each drop is a line (2 points); all
   the falling and wrapping around the camera happens in the vertex shader, so the computer only sends the time. */
const RAIN_N=7000;
{ // (block: keep the build-time helpers out of the global scope)
var rainGeo=new THREE.BufferGeometry();const pos=new Float32Array(RAIN_N*6),end=new Float32Array(RAIN_N*2),r=rng(77);
for(let i=0;i<RAIN_N;i++){const x=r(),y=r(),z=r();pos.set([x,y,z,x,y,z],i*6);end[i*2+1]=1;}
rainGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));rainGeo.setAttribute('e',new THREE.BufferAttribute(end,1));
}
const rainMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:false,
  uniforms:{camP:{value:new THREE.Vector3()},t:{value:0},col:{value:new THREE.Color()},alpha:{value:0},wind:{value:new THREE.Vector2(1.5,0.8)}},
  vertexShader:`attribute float e;uniform vec3 camP;uniform float t;uniform vec2 wind;varying float vA;
void main(){
  const vec3 box=vec3(50.0,30.0,50.0);
  float sp=16.0*(0.85+0.3*fract(position.x*91.7+position.z*13.1));  // each drop falls at its own speed
  vec3 p;p.y=mod(position.y*box.y-t*sp-camP.y,box.y)+camP.y-9.0;     // from 9 m below to 21 m above the camera
  p.xz=mod(position.xz*box.xz+wind*t-camP.xz+box.xz*0.5,box.xz)+camP.xz-box.xz*0.5;
  p+=e*vec3(wind.x/sp,-1.0,wind.y/sp)*0.8;                            // the streak's lower end, slanted by the wind
  float d=distance(p.xz,camP.xz);vA=(1.0-smoothstep(12.0,24.0,d))*smoothstep(0.6,2.0,d);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);}`,
  fragmentShader:`uniform vec3 col;uniform float alpha;varying float vA;void main(){gl_FragColor=vec4(col,alpha*vA);}`});
const rainLines=new THREE.LineSegments(rainGeo,rainMat);rainLines.frustumCulled=false;rainLines.visible=false;rainLines.renderOrder=3;scene.add(rainLines);

/* splashes: little rings bursting on the ground around you. Each of SPL_N slots replays a splash over and over,
   jumping to a new random spot (within 18 m of the camera) each time, all worked out in the shader from the time.
   The ground height copies groundY: raised blocks and pavements at 0.2, roads at 0; none on the beach. */
const SPL_N=500;
const splGeo=new THREE.InstancedBufferGeometry();
splGeo.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,-1,1,0,-1,1,0,1,-1,0,1],3));splGeo.setIndex([0,2,1,0,3,2]);
{const sd=new Float32Array(SPL_N),r=rng(91);for(let i=0;i<SPL_N;i++)sd[i]=r();splGeo.setAttribute('seed',new THREE.InstancedBufferAttribute(sd,1));}
splGeo.instanceCount=SPL_N;
const splMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  uniforms:{camP:rainMat.uniforms.camP,t:rainMat.uniforms.t,col:rainMat.uniforms.col,amt:{value:0},...LANDMAP_U,...RIVER_U},
  vertexShader:`attribute float seed;uniform vec3 camP;uniform float t,amt;varying vec2 vUv;varying float vPh,vA;
${LAND_GLSL}${RIVER_GLSL}
float h1(float n){return fract(sin(n)*43758.5453);}
void main(){
  float c=t*(1.4+h1(seed*7.3))+seed*10.0,ph=fract(c),id=floor(c)+seed*131.0;
  vec2 p=camP.xz+(vec2(h1(id),h1(id+17.1))-0.5)*36.0;
  vec2 l=mod(p,80.0)-40.0;float y=(abs(l.x)<${LOT}.0&&abs(l.y)<${LOT}.0)?0.2:0.0;
  if(landKeep(p)<0.5)y=-50.0;  // (not over the sea: js/coast.js)
  else if(rivIn(p)*(1.0-rivBridge(p))>0.5)y=${SEA_Y};  // (rings on a river: js/river.js)
  float sz=0.06+ph*0.3;
  vUv=position.xz;vPh=ph;
  vA=amt*(1.0-smoothstep(10.0,18.0,distance(p,camP.xz)))*step(h1(id+5.0),amt);  // fewer splashes in light rain
  gl_Position=projectionMatrix*viewMatrix*vec4(p.x+position.x*sz,y+0.03,p.y+position.z*sz,1.0);}`,
  // an expanding ring that fades, with a small bright drop at the start
  fragmentShader:`uniform vec3 col;varying vec2 vUv;varying float vPh,vA;
void main(){float r=length(vUv);if(r>1.0)discard;
  float ring=(1.0-smoothstep(0.0,0.14,abs(r-0.78)))*(1.0-vPh),drop=(1.0-smoothstep(0.0,0.35,r))*(1.0-smoothstep(0.0,0.2,vPh));
  gl_FragColor=vec4(col*1.2,(ring*0.55+drop*0.7)*vA);}`});
const splashes=new THREE.Mesh(splGeo,splMat);splashes.frustumCulled=false;splashes.visible=false;splashes.renderOrder=3;scene.add(splashes);

/* tyre spray: on wet ground, moving cars near the camera (yours too) throw up a mist behind their rear wheels. The
   puffs are a pool of SPRAY_N points simulated here (thrown back and up, slowed by the air, growing and fading),
   all drawn in one go and sized in metres like the light halos. */
const SPRAY_N=1500,spP=new Float32Array(SPRAY_N*3),spV=new Float32Array(SPRAY_N*3),spAge=new Float32Array(SPRAY_N),spLife=new Float32Array(SPRAY_N);
const spSize=new Float32Array(SPRAY_N),spA=new Float32Array(SPRAY_N);let spNext=0;
const sprayGeo=new THREE.BufferGeometry();
sprayGeo.setAttribute('position',new THREE.BufferAttribute(spP,3).setUsage(THREE.DynamicDrawUsage));
sprayGeo.setAttribute('psize',new THREE.BufferAttribute(spSize,1).setUsage(THREE.DynamicDrawUsage));
sprayGeo.setAttribute('palpha',new THREE.BufferAttribute(spA,1).setUsage(THREE.DynamicDrawUsage));
const sprayMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{scale:haloMat.uniforms.scale,col:{value:new THREE.Color()}},
  vertexShader:`attribute float psize,palpha;uniform float scale;varying float vA;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;
  gl_PointSize=min(psize*scale/max(-mv.z,0.1),400.0);vA=palpha;}`,
  fragmentShader:`uniform vec3 col;varying float vA;void main(){vec2 p=gl_PointCoord*2.0-1.0;float r=dot(p,p);if(r>1.0)discard;
  gl_FragColor=vec4(col,vA*(1.0-r)*(1.0-r)*(1.0-r));}`});  // very soft edges, so puffs blend into a mist
const spray=new THREE.Points(sprayGeo,sprayMat);spray.frustumCulled=false;spray.renderOrder=3;scene.add(spray);
function updateSpray(dt){
  // new puffs from the rear wheels of moving cars
  if(wet>0.15){const cp=camera.position,cars=player.car?[player.car,...traffic]:traffic;
    for(const c of cars){const o=c.obj.position,v=Math.hypot(c.v,c.vl||0);if(v<5||Math.abs(o.x-cp.x)>45||Math.abs(o.z-cp.z)>45)continue;
      const T=c.T,s=Math.sin(c.h),co=Math.cos(c.h),rate=wet*clamp((v-5)/20,0,1)*(OPT.weather?60:25);
      c.spAcc=(c.spAcc||0)+rate*dt;
      while(c.spAcc>=1){c.spAcc--;
        // (spread along the stretch the wheel covered this frame, so a slow frame doesn't leave gaps)
        const back0=R0()*v*dt;
        for(const lx of [-T.wx,T.wx]){const i=spNext;spNext=(spNext+1)%SPRAY_N;
          spP[i*3]=o.x+lx*co+(T.wz+T.wr+back0)*s;spP[i*3+1]=o.y+0.15;spP[i*3+2]=o.z-lx*s+(T.wz+T.wr+back0)*co;
          // thrown backwards (a share of the car's speed), up, and a little to the side
          const back=v*(0.12+R0()*0.15),side=(R0()-0.5)*1.6+Math.sign(lx)*0.6;
          spV[i*3]=s*back+co*side;spV[i*3+1]=1+R0()*1.8;spV[i*3+2]=co*back-s*side;
          spAge[i]=0;spLife[i]=0.6+R0()*0.6;}}}}
  // move, grow and fade
  let live=0;
  for(let i=0;i<SPRAY_N;i++){if(spLife[i]<=0){spA[i]=0;continue;}
    spAge[i]+=dt;const t=spAge[i]/spLife[i];if(t>=1){spLife[i]=0;spA[i]=0;continue;}live++;
    const d=Math.exp(-dt*2.2);spV[i*3]*=d;spV[i*3+2]*=d;spV[i*3+1]=spV[i*3+1]*d-3*dt;
    spP[i*3]+=spV[i*3]*dt;spP[i*3+1]=Math.max(0.05,spP[i*3+1]+spV[i*3+1]*dt);spP[i*3+2]+=spV[i*3+2]*dt;
    spSize[i]=0.7+t*2.2;spA[i]=0.13*Math.sin(Math.PI*Math.min(1,t*1.6+0.1))*(1-t);}
  spray.visible=live>0;
  // misty white, a little lighter than the haze, so it shows day and night
  sprayMat.uniforms.col.value.copy(scene.fog.color).multiplyScalar(1.4).addScalar(0.12);
  for(const a of ['position','psize','palpha'])sprayGeo.attributes[a].needsUpdate=true;
}

const _wg=new THREE.Color();
// a rainy sky: colours pulled toward a cool grey of the same brightness
const greyOut=(c,k)=>{const l=c.r*0.3+c.g*0.59+c.b*0.11;c.lerp(_wg.setRGB(l*0.78,l*0.8,l*0.86),k);};
let rainTime=0;
// runs after updateSky every frame, and adjusts what it set
// under a roof you can walk under: the airports' terminals, the stations' halls and buildings, the terminus
function rainIndoor(x,z){return airIndoor(x,z)||mlIndoor(x,z)||gptIndoor(x,z)||v2Indoor(x,z);}  // (and Sunset Cay's shops: js/v2shops.js)
const _mc=new THREE.Color(),_mw=new THREE.Color(),_mn=new THREE.Color(0.17,0.155,0.14);
function updateWeather(dt){
  weatherT-=dt;if(weatherT<=0)setRain(rainTarget===0,R0()<0.3);
  rain+=clamp(rainTarget-rain,-dt/20,dt/20);
  if(dayT>0.5&&dayT<0.6){if(!mistRolled){mistRolled=true;mistNext=R0()<0.4?0.7+R0()*0.3:0;}}else mistRolled=false;
  mistHold=Math.max(0,mistHold-dt);
  const mt=Math.max(mistHold>0?1:0,mistSchedule())*(1-rain);mist+=clamp(mt-mist,-dt/25,dt/25);murk=Math.max(rain,mist);
  const damp=0.3*mist;  // (fog leaves the streets damp)
  wet=Math.max(rain,damp)>wet?Math.min(Math.max(rain,damp),wet+dt/15):Math.max(0,wet-dt/150);
  nlU.nlWet.value=wet;nlU.nlSky.value.copy(scene.fog.color);  // puddles mirror the sky (greyed below while it rains)
  // wet roads are shinier in daylight too
  groundMat.specular.setScalar(lerp(0.067,0.3,wet));groundMat.shininess=lerp(8,50,wet);
  updateSpray(dt);
  scene.fog.near=70;scene.fog.far=R*CH-12;skyMat.uniforms.mist.value=mist;
  // on the Sunset Islands the far view stands in for what isn't loaded (its trees, buildings and roads: js/v2far.js),
  // so the fog needn't close at the loaded tiles' edge: it's as thick there as the far view's own haze (terFarMat),
  // and the two meet without a band of fog between them
  // in the new world the far view reaches across the whole world (js/nwfar.js): the fog at the loaded tiles' edge is as
  // thick as its haze there, which in clear weather is thin (nwHazeL)
  if(NEW_WORLD&&OPT.skyline){const d0=R*CH,hz=1-Math.exp(-d0/nwHazeL());scene.fog.far=Math.max(scene.fog.far,70+(d0-70)/hz);}
  else{const c=camera.position;if(OPT.skyline&&v2Tile(Math.floor(c.x/CH),Math.floor(c.z/CH))){const d0=R*CH,hz=Math.min(0.9,0.8*(0.45+0.5*murk)+0.5*(1-Math.exp(-d0/4000)));scene.fog.far=Math.max(scene.fog.far,70+(d0-70)/hz);}}haloMat.uniforms.mist.value=mist;
  if(rain<=0.001)rainLines.visible=splashes.visible=false;else rainFx(dt);
  if(mist>0.001)mistFx(mist);
  storm+=clamp(stormTarget-storm,-dt/20,dt/20);rainMat.uniforms.wind.value.set(1.5,0.8);
  if(storm*rain>0.001)stormFx(dt,storm*rain);else{boltMesh.visible=false;LT.f=0;}
  nlU.nlSky.value.copy(scene.fog.color);
  tunDim(dt);  // (the camera deep in Sunset Cay's tunnel: less sun, js/v2tunnel.js)
  forestDim(dt);  // (under the forest's canopy on Lone Peak: js/v2forest.js)
  seaFx();  // (the camera under the sea round Sunset Cay: its own fog and light, js/v2sea.js)
}
// the fog's look (k: how thick): see mist above
function mistFx(k){const u=skyMat.uniforms;
  // its colour: the sky's light greyed, lifted toward a soft white by day and a dim grey lit by the city at night, warm
  // where the low sun shines into it
  _mc.copy(u.hor.value);greyOut(_mc,0.9);_mc.lerp(_mw.setRGB(0.8,0.82,0.84),0.6*dayLit).lerp(_mn,night*0.85);
  _mc.add(_mw.copy(u.glow.value).multiplyScalar(0.14));
  scene.fog.color.lerp(_mc,k);u.hor.value.lerp(_mc,k*0.95);u.top.value.lerp(_mc,k*0.85);
  scene.fog.near=lerp(scene.fog.near,3,k);scene.fog.far=lerp(scene.fog.far,70,k);
  u.glow.value.multiplyScalar(1-0.55*k);u.moonAmt.value*=1-0.85*k;starMat.opacity*=1-k;
  sun.intensity*=1-0.65*k;hemi.intensity*=1+0.15*k;
  setBloomAmt(bloomAmt+(0.25*k*night));setBloomThr(bloomThr-(0.12*k*night));}  // (lights bleed into the fog at night)
// the rain's look (k: how hard)
function rainFx(dt){const u=skyMat.uniforms,k=rain;
  greyOut(u.top.value,0.85*k);greyOut(u.hor.value,0.85*k);u.top.value.multiplyScalar(1-0.25*k);u.hor.value.multiplyScalar(1-0.12*k);
  scene.fog.color.copy(u.hor.value);scene.fog.near=lerp(70,16,k);scene.fog.far=lerp(R*CH-12,150,k);
  u.glow.value.multiplyScalar(1-k);u.moonAmt.value*=1-k;starMat.opacity*=1-k;
  sun.intensity*=1-0.6*k;hemi.intensity*=1-0.12*k;
  // the drops: a little lighter than the haze, so they show against it day and night
  rainTime+=dt;const m=rainMat.uniforms;m.t.value=rainTime;m.camP.value.copy(camera.position);
  m.col.value.copy(scene.fog.color).multiplyScalar(1.5).addScalar(0.1);m.alpha.value=0.45*k;
  const roof=!player.car&&rainIndoor(player.x,player.z)||tunIn(camera.position.x,camera.position.z,camera.position.y)||spaceUnder(camera.position.x,camera.position.z,camera.position.y)||nrdDeckOver(camera.position.x,camera.position.z,camera.position.y)!==null||seaUnder();  // (or the camera in Sunset Cay's tunnel, or under a bridge's upper deck: js/nwroads.js)
  rainLines.visible=!(player.bus&&player.bus.view==="in")&&!(player.train&&player.train.view==="in")&&!roof&&!(player.plane&&player.plane.view==="in");  // (no rain inside the bus, a terminal or a station hall)
  rainGeo.setDrawRange(0,Math.round((OPT.weather?RAIN_N:RAIN_N*0.45)*(0.35+0.65*k))*2);
  splashes.visible=!roof;  // (nor splashes on its floor)
  splMat.uniforms.amt.value=k;splGeo.instanceCount=OPT.weather?SPL_N:220;
}
export {rain,rainTarget,wet,weatherT,setRain,storm,stormTarget,mist,mistNext,mistRolled,mistHold,murk,setFog,
  mistSchedule,weatherNow,cycleWeather,LT,boltGeo,boltMat,boltMesh,makeBolt,lightning,_lc,stormFx,RAIN_N,rainGeo,
  rainMat,rainLines,SPL_N,splGeo,splMat,splashes,SPRAY_N,spP,spV,spAge,spLife,spSize,spA,spNext,sprayGeo,sprayMat,
  spray,updateSpray,_wg,greyOut,rainTime,rainIndoor,_mc,_mw,_mn,updateWeather,mistFx,rainFx};

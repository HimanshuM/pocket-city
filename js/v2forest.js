/* ---------- the forest on Lone Peak ---------- */
import {chunks} from './world.js';
import {terrainArt} from './groundcover.js';
import {landscape} from './distance.js';
import {detailed} from './visuals.js';
import {crown,understory,plantGeometry,plantMaterial} from './botany.js';
import * as THREE from 'three';
import {CH,OPT,clamp,lerp,rng,smooth} from './util.js';
import {camera,hemi,scene,sun} from './renderer.js';
import {GB,swayed} from './geometry.js';
import {SEA_Y} from './coast.js';
import {terVN} from './terrain.js';
import {player} from './player.js';
import {dayLit,night} from './daynight.js';
import {playing} from './input.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {actx,master,noiseBuf} from './audio.js';
import {addNightLights} from './nightlights.js';
import {addContact} from './contact.js';
import {WIND_GLSL,WIND_SWAY,WIND_U,addClouds,propDepthMat} from './clouds.js';
import {addSurface} from './surface.js';
import {rain} from './weather.js';
import {fadeDark} from './interiors.js';
import {MOUNT,mountH} from './v2mount.js';
import {v2Dist,v2Grid,v2H,v2Hn,v2Open,v2Rock} from './v2.js';
import {rdClear,skylineTrees,trailNear} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step T3 of docs/new-world-build.md (2026-12-14): a tropical jungle round the foot of Lone Peak (js/v2mount.js) and
   up its gentler sides, thinning toward the top, never on rock, the cliff, the beach or within about 30 to 50 m of a
   road. The owner chose: tropical jungle, foot and flanks, following the Plants setting.

   Where it grows (FO, worked out a little each frame once the camera is within FO_START of the mountain: foBuild):
     foBase(x, z): a formula, 0..1, how much forest a point should have (its pull toward the mountain's foot, its
       slope and rock, how high it is, a ragged edge back from the roads); the far view uses it too (v2FarBlock)
     FO.dens: foBase in 8 m cells, less wherever v2Open says something is built (the castle, the hotel...)
     trees: one chance in each 4 m square (two rainforest giants, a smaller tree, a palm, a tree fern: FO_KINDS),
       undergrowth: one in each 2.5 m square (big-leaf plants, ferns, bushes); each with its own rank, so the lower
       Plants settings keep only some of them. FOREST_KEEP: places to keep clear (T4's trail goes here).
   Drawing: every model is one instanced mesh (FO_KINDS[k].m: 5 trees and 3 plants), all on foMat, which is propMat's
   look (night lights, cloud shadows, leaves, wind) made again for instancing. A tree near the camera (within its
   own reach, about FO_NEAR) is its model; beyond, out to FO_FAR, one plain crown on a stick (FO.far: 1 draw call);
   the two dissolve into each other over FO_W metres (a screen pattern), so nothing pops. Undergrowth shrinks away
   toward its reach, like the grass. About 10 draw calls, plus the near trees' shadows.
   Solid: the trunks (forestBoxes in gatherBoxes). Under the canopy (forestDim from updateWeather): less sun and sky
   light, a close green haze, so you can't see out. Sounds: insects and birds by day, crickets and frogs at night
   (forestSound). Maps: forestOnMap, forestOnMini. */

const FO_THIN=380,FO_START=2200,FO_FAR=1250,FO_W=14,FO_DC=8,FO_TC=4,FO_UC=2.5,FO_GC=16;
const FO_OX=MOUNT.x,FO_OZ=MOUNT.z,FO_HALF=Math.ceil(MOUNT.RX+70);
// places to keep clear of trees: functions (x, z) => true where a tree may not stand (the trail, step T4)
const FOREST_KEEP=[];
const FO={dens:null,ND:Math.ceil(FO_HALF*2/FO_DC),ph:0,row:0,r:null,T:[],U:[],done:false,grid:null,boxes:null,
  lvl:-1,x:1e9,z:1e9,va:0,dirty:true,cover:0,amt:0,dim:0,far:null,img:null,snd:null,nT:0,nU:0,nF:0};

// --- where it grows
// (x, z) pulled in toward the mountain's middle by 26 to 60 m: is that on the mountain? Then the forest reaches out
// past its foot by that much, raggedly; not on rock, cliffs or steep ground, thinner up high, not near a road
function foBase(x,z,full){const M=MOUNT,dx=x-M.x,dz=z-M.z,r=Math.hypot(dx,dz);if(r>FO_HALF)return 0;
  if(v2Dist(x,z)<62)return 0;
  const pull=26+34*terVN(x/70+2.1,z/70+8.3),k=r>1?Math.min(1,pull/r):0;let f=smooth(0.3,5,mountH(x-dx*k,z-dz*k));if(f<=0)return 0;
  if(!rdClear(x,z,30+20*terVN(x/50+9.9,z/50+3.3)))return 0;
  const e=2,h0=v2Hn(x,z),gx=(v2Hn(x+e,z)-v2Hn(x-e,z))/(2*e),gz=(v2Hn(x,z+e)-v2Hn(x,z-e))/(2*e),ny=1/Math.hypot(gx,1,gz);
  f*=smooth(0.58,0.72,ny)*(1-smooth(0.12,0.4,v2Rock(ny,x,z)[0]));
  f*=1-0.62*smooth(100,172,h0-SEA_Y);
  f*=clamp(0.72+0.6*terVN(x/38+5.2,z/38+1.4),0,1);
  if(full&&f>0&&!v2Open(x,z,0,4,4,4,2))return 0;
  return f;}
// FO.dens read smoothly (0 outside)
function foDens(x,z){const D=FO.dens;if(!D)return 0;const N=FO.ND,u=(x-FO_OX+FO_HALF)/FO_DC-0.5,v=(z-FO_OZ+FO_HALF)/FO_DC-0.5;
  if(u<0||v<0||u>=N-1||v>=N-1)return 0;const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,q=j*N+i;
  return (D[q]*(1-a)+D[q+1]*a)*(1-b)+(D[q+N]*(1-a)+D[q+N+1]*a)*b;}
const foKeep=(x,z)=>FOREST_KEEP.some(f=>f(x,z));

// --- the models (built once, each at its own origin, size 1; inside swayed, so they move in the wind and their crowns
// get leaves: folDetail in js/surface.js). far: the plain crown's [height, width] at size 1; r: the trunk's radius;
// top: how high the trunk is solid; can: it's canopy (for the light under it); w: its share among the trees
const FO_G=[0x2f5a2a,0x3a6a2d,0x46712c,0x2b4f30,0x527a33,0x3d6428];
function foA(P,g){swayed(0,17,0.12,()=>{
  P.cyl(0,0,0,0.5,11.5,0x8a7e6c,8,0.3,{top:false});
  for(let i=0;i<5;i++){const a=i*1.3+0.4,c=Math.cos(a),s=Math.sin(a),L=1.6+0.4*(i%2);P.tube(c*0.2,2.8,s*0.2,c*L,-0.15,s*L,0.34,0.07,0x7f725f,4,{top:false});}  // buttress roots
  const br=[[0.3,3.3],[1.9,3.0],[3.5,3.4],[5.0,2.8]];
  for(const [a,L] of br){const c=Math.cos(a),s=Math.sin(a);P.tube(0,9.6,0,c*L,12.2,s*L,0.22,0.12,0x7f725f,5,{top:false});}
  P.blob(0,10.6,0,6.6,3.2,6.6,g,{seg:8,rings:4,lump:0.16});
  br.forEach(([a,L],i)=>{const c=Math.cos(a),s=Math.sin(a);P.blob(c*L,11.4,s*L,4.4,2.6,4.4,i%2?0x3a6a2d:0x2f5a2a,{seg:7,rings:4,lump:0.18});});
  P.blob(0.4,12.8,-0.5,4.2,2.4,4.2,0x46712c,{seg:7,rings:4,lump:0.15});
  for(const a of [0.9,2.6,4.3]){const c=Math.cos(a),s=Math.sin(a),R=2.5;  // lianas hanging from the crown
    P.leaf([[c*R,11.3,s*R],[c*(R+0.3),8.5,s*(R+0.3)],[c*(R+0.1),5.6,s*(R+0.1)],[c*(R+0.4),3.2,s*(R+0.4)]],[0.14,0.12,0.1,0.05],0x3f5f28,0);}
  P.blob(0.42,5.2,0.1,0.9,0.7,0.9,0x4a7a2e,{seg:5,rings:3,lump:0.2});P.blob(-0.35,7.6,0.2,0.8,0.6,0.8,0x55802f,{seg:5,rings:3,lump:0.2});});}  // (ferns growing on the trunk)
function foB(P,g){swayed(0,13,0.12,()=>{
  P.cyl(0,0,0,0.42,4.2,0x766a58,7,0.36,{top:false});
  for(let i=0;i<4;i++){const a=i*1.57+0.8,c=Math.cos(a),s=Math.sin(a);P.tube(c*0.15,1.8,s*0.15,c*1.2,-0.15,s*1.2,0.22,0.08,0x6f6352,4,{top:false});}
  P.tube(0,4,0,-1.6,9.5,0.4,0.33,0.2,0x766a58,6,{top:false});P.tube(0,4,0,1.5,10,-0.5,0.3,0.18,0x766a58,6,{top:false});
  P.blob(-2,8.4,0.6,5.4,3.4,5.2,g,{seg:8,rings:4,lump:0.18});P.blob(1.9,9,-0.6,5,3.3,5.2,0x3a6a2d,{seg:8,rings:4,lump:0.18});
  P.blob(0.1,10.6,0,3.8,2.2,3.8,0x46712c,{seg:7,rings:4,lump:0.15});
  for(const [x,z] of [[-3.6,0.8],[3.4,-1.6]])P.leaf([[x,9,z],[x*1.05,6.4,z],[x,3.8,z*1.1]],[0.13,0.11,0.05],0x3f5f28,0);});}
function foMid(P,g){swayed(0,7.5,0.1,()=>{
  P.cyl(0,0,0,0.2,3.2,0x6b5a45,6,0.13,{top:false});
  P.blob(0,1.4,0,3.4,3.8,3.2,g,{seg:7,rings:4,lump:0.2});
  P.blob(0.5,3.6,0.3,2.8,3,2.8,0x46712c,{seg:7,rings:4,lump:0.18});
  P.blob(-0.8,2.2,-0.6,2.2,2.2,2.2,0x2f5a2a,{seg:6,rings:3,lump:0.2});});}
function foPalm(P,g){swayed(0,13,0.22,()=>{
  const at=i=>[0.9*Math.pow(i/5,1.8),i*2.3,0];
  for(let i=0;i<5;i++){const [ax,ay,az]=at(i),[bx,by,bz]=at(i+1);P.tube(ax,ay,az,bx,by,bz,0.21-i*0.015,0.2-i*0.015,i%2?0x8a7a5a:0x7a6a4c,5,{top:i===4});}
  const tx=0.9,top=11.5;
  for(let f=0;f<9;f++){const a=f/9*Math.PI*2+0.3*(f%2),c=Math.cos(a),s=Math.sin(a),L=3.8+0.5*(f%3),rise=0.6+0.2*(f%2);
    P.leaf([0,0.33,0.66,1].map(t=>[tx+c*L*t,top+rise*t*2-2.6*t*t,s*L*t]),[0.2,0.85,0.7,0.08],f%2?g:0x527a33,0.2,{s0:0.85});}
  P.blob(tx,top-0.5,0,0.7,0.6,0.7,0x6b5a3f,{seg:5,rings:3,lump:0.2});});}
function foFern(P,g){swayed(0,4.5,0.12,()=>{
  P.cyl(0,0,0,0.19,3.6,0x4a3a2a,6,0.15,{top:false});
  for(let f=0;f<10;f++){const a=f/10*Math.PI*2+0.25*(f%2),c=Math.cos(a),s=Math.sin(a),L=2.1+0.3*(f%3),up=f%2?0.5:0.2;
    P.leaf([0,0.35,0.7,1].map(t=>[c*L*t,3.6+up*t*2.2-1.9*t*t,s*L*t]),[0.12,0.6,0.5,0.06],f%2?0x55802f:g,0.05,{s0:0.8});}
  P.blob(0,3.35,0,0.55,0.5,0.55,0x5a4a32,{seg:5,rings:3,lump:0.2});});}
// undergrowth
function foLeafy(P,g){swayed(0,2.2,0.06,()=>{
  for(let f=0;f<6;f++){const a=f/6*Math.PI*2+0.4*(f%2),c=Math.cos(a),s=Math.sin(a),h=1+0.25*(f%3),L=1.1+0.2*(f%2);
    P.tube(0,0,0,c*0.35,h,s*0.35,0.04,0.025,0x5d7a33,3,{top:false});
    P.leaf([[c*0.35,h,s*0.35],[c*(0.35+L*0.4),h+0.32,s*(0.35+L*0.4)],[c*(0.35+L*0.8),h+0.12,s*(0.35+L*0.8)],[c*(0.35+L),h-0.25,s*(0.35+L)]],[0.1,0.62,0.5,0.06],f%2?g:0x4f7a30,0.1);}});}
function foFernlet(P,g){swayed(0,1.1,0.05,()=>{
  for(let f=0;f<9;f++){const a=f/9*Math.PI*2+0.3*(f%2),c=Math.cos(a),s=Math.sin(a),L=0.9+0.25*(f%3);
    P.leaf([[0,0,0],[c*L*0.5,0.62+0.12*(f%2),s*L*0.5],[c*L,0.3,s*L]],[0.06,0.32,0.05],f%2?0x5b8a34:g,0.05);}});}
function foBush(P,g){swayed(0,1.5,0.04,()=>{P.blob(0,0,0,1.7,1.25,1.6,g,{seg:6,rings:3,lump:0.22,dark:0.65});
  P.blob(0.45,0.45,0.3,1.1,0.95,1.1,0x46712c,{seg:6,rings:3,lump:0.2});});}
// the far crown: a short dark stick under a lumpy crown, height and width 1 (scaled per tree)
function foFarGeo(){
  const P=new GB();
  if(landscape){
    P.tquad([[-.68,0,0],[.68,0,0],[.68,1.04,0],[-.68,1.04,0]],[0,1,0],0xabc5b5,
      [[-2,0],[-1,0],[-1,1],[-2,1]]);
    return P.build();
  }
  swayed(0,1,0.0001,()=>{P.tube(0,0,0,0,0.62,0,0.05,0,0x6e604c,3,{top:false});P.blob(0,0.5,0,1,0.5,1,0x3a6328,{seg:5,rings:3,lump:0.2});});return P.build();}
const FO_KINDS=[
  {f:foA,g:0x2f5a2a,far:[17,8.5],r:0.6,top:9,can:1,w:0.13,tree:1},
  {f:foA,g:0x3b6425,far:[17,8.5],r:0.6,top:9,can:1,w:0.11,tree:1},
  {f:foB,g:0x2b4f30,far:[13,9],r:0.5,top:5,can:1,w:0.18,tree:1},
  {f:foMid,g:0x3a6a2d,far:[7.5,3.6],r:0.28,top:3,can:0.5,w:0.27,tree:1},
  {f:foPalm,g:0x46712c,far:[12.6,7],r:0.26,top:9,can:0.5,w:0.14,tree:1},
  {f:foFern,g:0x3d6428,far:[4.8,4.4],r:0.22,top:3,can:0.4,w:0.17,tree:1},
  {f:foLeafy,g:0x3a6a2d,w:0.3},{f:foFernlet,g:0x46712c,w:0.45},{f:foBush,g:0x2f5a2a,w:0.25}];
const FO_NT=6;  // (the first FO_NT kinds are trees)

// --- the material: propMat's look, for instanced meshes, and the dissolve between near and far forms.
// fT (per instance): x 1 near form, -1 far form, 0 undergrowth (shrinks away); y its reach
const FO_U={fCam:{value:new THREE.Vector2()},fW:{value:FO_W}};
// Solid distant crowns use the original single-sided surface shader. Near
// foliage already has bark and leaf textures and needs no pavement or wear code.
function forestMaterial(cards){
  const foMat=new THREE.MeshLambertMaterial({vertexColors:true});
  addNightLights(foMat,0.55);addContact(foMat,0.5,0.4);addClouds(foMat);
  {const prev=foMat.onBeforeCompile;foMat.onBeforeCompile=(sh,r)=>{prev(sh,r);Object.assign(sh.uniforms,WIND_U);sh.vertexShader=WIND_GLSL+sh.vertexShader.replace('#include <begin_vertex>',WIND_SWAY);};}
  if(!cards)addSurface(foMat,'prop');
  {const prev=foMat.onBeforeCompile;
    foMat.onBeforeCompile=(sh,r)=>{prev(sh,r);Object.assign(sh.uniforms,FO_U);
      sh.vertexShader='attribute vec2 fT;uniform vec2 fCam;uniform float fW;varying float vFk;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  {vec3 ip=(modelMatrix*vec4(instanceMatrix[3].xyz,1.0)).xyz;float d=distance(ip.xz,fCam),f=1.0-smoothstep(fT.y-fW,fT.y,d);
   if(fT.x>0.5)vFk=f;else if(fT.x<-0.5)vFk=-1.0-f;else{vFk=2.0;transformed*=1.0-smoothstep(fT.y*0.7,fT.y,d);}}`);
      // (the same screen pattern both ways: a near form keeps the pixels a far one leaves out)
      sh.fragmentShader='varying float vFk;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
  {float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));if(vFk>-0.5){if(n>=vFk)discard;}else if(n< -1.0-vFk)discard;}`);};
    const key=foMat.customProgramCacheKey;foMat.customProgramCacheKey=()=>key.call(foMat)+'+forest';}
  return foMat;
}
const lush=detailed('vegetation');
const foMat=forestMaterial(false),closeMat=lush?forestMaterial(true):foMat;
const forestDepth=propDepthMat.clone();
forestDepth.onBeforeCompile=propDepthMat.onBeforeCompile;
if(lush)plantMaterial(closeMat,forestDepth);
function foMesh(geo,max,shadow){geo.setAttribute('fT',new THREE.InstancedBufferAttribute(new Float32Array(max*2),2));
  const m=new THREE.InstancedMesh(geo,geo.attributes.blade?closeMat:foMat,max);m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.castShadow=!!shadow;
  if(shadow)m.customDepthMaterial=lush?forestDepth:propDepthMat;m.visible=false;m.position.set(FO_OX,0,FO_OZ);m.updateMatrixWorld();scene.add(m);return m;}
const FO_MAX=2600,FO_UMAX=2400,FO_FMAX=9000;
function foMeshes(){if(FO.far)return;
  FO_KINDS.forEach((K,k)=>{const P=new GB();
    if(!lush)K.f(P,K.g);else if(k<4||k===8)crown(P,K.g,k);else understory(P,K.g,k);
    K.tris=P.i.length/3;K.m=foMesh(lush?plantGeometry(P,k):P.build(),k<FO_NT?FO_MAX:FO_UMAX,k<FO_NT);});
  FO.far=foMesh(foFarGeo(),FO_FMAX,false);
  if(landscape){
    // Keep the same fade and instance ranks as the solid crowns. Negative
    // fT.x selects the column of the shared tree sheet in this batch only.
    const mat=forestMaterial(true),previous=mat.onBeforeCompile;
    mat.map=skylineTrees();mat.alphaTest=.31;
    mat.onBeforeCompile=(sh,r)=>{
      previous(sh,r);
      sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n vUv.x=(vUv.x-fT.x-1.)*.25;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>',
        '#include <alphatest_fragment>\n diffuseColor.rgb/=max(.31,diffuseColor.a);');
    };
    mat.customProgramCacheKey=()=>'forest-horizon';
    FO.far.material=mat;
  }
}

// --- working it out, a few ms a frame: the density cells (row by row), the trees, the undergrowth, then the grid
function foBuild(until){const N=FO.ND,x0=FO_OX-FO_HALF,z0=FO_OZ-FO_HALF;
  if(!FO.dens){FO.dens=new Float32Array(N*N);FO.r=rng(0x7e3f11);}
  const r=FO.r;
  while(performance.now()<until&&!FO.done){
    if(FO.ph===0){const j=FO.row;for(let i=0;i<N;i++)FO.dens[j*N+i]=foBase(x0+(i+0.5)*FO_DC,z0+(j+0.5)*FO_DC,true);if(++FO.row>=N){FO.ph=1;FO.row=0;}}
    else if(FO.ph===1){const n=Math.ceil(FO_HALF*2/FO_TC),j=FO.row;
      for(let i=0;i<n;i++){const d=foDens(x0+(i+0.5)*FO_TC,z0+(j+0.5)*FO_TC);if(d<0.04)continue;
        const u=r(),x=x0+(i+r())*FO_TC,z=z0+(j+r())*FO_TC,q=r(),s=r(),a=r(),rk=r();if(u>0.68*d||foKeep(x,z)||!rdClear(x,z,26))continue;
        const e=1.5,gx=(v2H(x+e,z)-v2H(x-e,z))/(2*e),gz=(v2H(x,z+e)-v2H(x,z-e))/(2*e),ny=1/Math.hypot(gx,1,gz);if(ny<0.72||v2Rock(ny,x,z)[0]>0.25)continue;
        const y=v2H(x,z),alt=clamp((y-SEA_Y)/180,0,1),w=[0.13*(1-alt*0.8),0.11*(1-alt*0.8),0.18*(1-alt*0.5),0.27,0.14*(1-alt),0.17*(0.6+alt*1.4)];
        let t=q*w.reduce((A,B)=>A+B),k=0;while(k<5&&t>w[k]){t-=w[k];k++;}
        FO.T.push(x,y-0.3,z,(0.8+0.45*s)*(k<3?0.85+0.3*d:1),a*6.2832,k,rk);}
      if(++FO.row>=n){FO.ph=2;FO.row=0;}}
    else if(FO.ph===2){const n=Math.ceil(FO_HALF*2/FO_UC),j=FO.row;
      for(let i=0;i<n;i++){const d=foDens(x0+(i+0.5)*FO_UC,z0+(j+0.5)*FO_UC);if(d<0.06)continue;
        const u=r(),x=x0+(i+r())*FO_UC,z=z0+(j+r())*FO_UC,q=r(),s=r(),a=r(),rk=r();if(u>0.62*d+0.05||foKeep(x,z))continue;
        const k=q<0.3?6:q<0.75?7:8;FO.U.push(x,v2H(x,z)-0.1,z,0.75+0.6*s,a*6.2832,k,rk);}
      if(++FO.row>=n){FO.ph=3;}}
    else{foIndex();FO.done=true;FO.dirty=true;}}}
// a grid of FO_GC cells: which trees and plants are in each (for drawing undergrowth, trunks you bump into, the canopy)
function foIndex(){const n=Math.ceil(FO_HALF*2/FO_GC),G=FO.grid={n,t:Array.from({length:n*n},()=>[]),u:Array.from({length:n*n},()=>[])};
  const cell=(x,z)=>clamp(Math.floor((z-FO_OZ+FO_HALF)/FO_GC),0,n-1)*n+clamp(Math.floor((x-FO_OX+FO_HALF)/FO_GC),0,n-1);
  FO.T=new Float32Array(FO.T);FO.U=new Float32Array(FO.U);FO.boxes=[];
  for(let q=0;q<FO.T.length;q+=7){const x=FO.T[q],y=FO.T[q+1],z=FO.T[q+2],K=FO_KINDS[FO.T[q+5]],rr=K.r*FO.T[q+3];G.t[cell(x,z)].push(q);
    FO.boxes[q/7]=[x-rr,z-rr,x+rr,z+rr,y+K.top*FO.T[q+3],y-1];}
  for(let q=0;q<FO.U.length;q+=7)G.u[cell(FO.U[q],FO.U[q+2])].push(q);
  FO.nTrees=FO.T.length/7;FO.nPlants=FO.U.length/7;foImage();}
// how many of them show on each Plants setting: trees, undergrowth by rank; and how far the near form reaches
const foShow=lv=>lv>1?{t:1,u:1,near:82,ur:44}:lv>0?{t:0.72,u:0.45,near:66,ur:30}:{t:0.32,u:0,near:52,ur:0};
const foHash=(x,z)=>{const h=Math.sin(x*12.9898+z*78.233)*43758.5453;return h-Math.floor(h);};

// --- drawing
// what the camera can see: a cone round the way it looks (wide enough for crowns at its edges), or everything when it
// looks steeply down; everything within FO_ALL of it (their shadows fall in view)
const FO_ALL=30,_fd=new THREE.Vector3();
function foView(){camera.getWorldDirection(_fd);const l=Math.hypot(_fd.x,_fd.z);if(l<0.6)return null;
  const h=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)+0.45;return h>=Math.PI?null:[_fd.x/l,_fd.z/l,Math.cos(h)];}
// Render against the triangulated hillside, which can differ from the
// analytical height near cuts. The stored trees and trunk boxes stay fixed.
function forestFoot(x,z,fallback,sink){
  if(!terrainArt)return fallback;
  const cx=Math.floor(x/CH),cz=Math.floor(z/CH),grid=chunks.get(cx+','+cz)?.v2f;
  return grid?v2Grid(grid,x-(cx+.5)*CH,z-(cz+.5)*CH)-sink:fallback;
}
function foFill(cx,cz){const S=foShow(FO.lvl),T=FO.T,U=FO.U,K=FO_KINDS,n=new Array(K.length).fill(0),F=FO.far,V=foView();let nf=0;
  const seen=(dx,dz,d)=>!V||d<FO_ALL||(dx*V[0]+dz*V[1])>V[2]*d;
  const put=(m,i,x,y,z,sx,sy,a,mode,reach)=>{const A=m.instanceMatrix.array,o=i*16,c=Math.cos(a),s=Math.sin(a);
    A[o]=c*sx;A[o+1]=0;A[o+2]=-s*sx;A[o+3]=0;A[o+4]=0;A[o+5]=sy;A[o+6]=0;A[o+7]=0;A[o+8]=s*sx;A[o+9]=0;A[o+10]=c*sx;A[o+11]=0;
    A[o+12]=x-FO_OX;A[o+13]=y;A[o+14]=z-FO_OZ;A[o+15]=1;const f=m.geometry.attributes.fT.array;f[i*2]=mode;f[i*2+1]=reach;};
  for(let q=0;q<T.length;q+=7){const k=T[q+5];if(T[q+6]>S.t&&!(k<3&&T[q+6]<S.t*1.5))continue;  // (the big trees thin out last)
    const x=T[q],y=T[q+1],z=T[q+2],s=T[q+3],a=T[q+4],d=Math.hypot(x-cx,z-cz),Ti=S.near*(0.85+0.3*foHash(x,z));if(!seen(x-cx,z-cz,d))continue;
    if(d<Ti+6&&n[k]<FO_MAX)put(K[k].m,n[k]++,x,forestFoot(x,z,y,.3),z,s,s,a,1,Ti);
    if(d>Ti-FO_W-6&&d<FO_FAR&&nf<FO_FMAX){
      // (far off, fewer and bigger: from FO_THIN the small kinds go and half the rest, the others grow to fill in)
      let g=1;if(d>FO_THIN){if(k===3||k===5||T[q+6]>0.55*S.t)continue;g=1.3;}
      const [h,w]=K[k].far;
      if(landscape){
        const species=k===4?3:k%2;
        put(F,nf++,x,y,z,w*s*g,h*s*Math.sqrt(g),Math.atan2(cx-x,cz-z),-1-species,Ti);
      }else put(F,nf++,x,y,z,w*s*g,h*s*Math.sqrt(g),a,-1,Ti);
    }
  }
  if(S.ur>0){const G=FO.grid,gn=G.n,R=S.ur+6,i0=clamp(Math.floor((cx-R-FO_OX+FO_HALF)/FO_GC),0,gn-1),i1=clamp(Math.floor((cx+R-FO_OX+FO_HALF)/FO_GC),0,gn-1),
      j0=clamp(Math.floor((cz-R-FO_OZ+FO_HALF)/FO_GC),0,gn-1),j1=clamp(Math.floor((cz+R-FO_OZ+FO_HALF)/FO_GC),0,gn-1);
    // On Medium keep more of the existing fern and broadleaf sites close to
    // the camera. No change to the generated grid, tree ranks or collisions.
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)for(const q of G.u[j*gn+i]){
      const x=U[q],z=U[q+2],k=U[q+5],extra=U[q+6]>S.u;
      if(extra&&(!lush||k===8||U[q+6]>.91))continue;
      const ri=(extra?21:S.ur)*(.6+.4*foHash(z,x)),d=Math.hypot(x-cx,z-cz);
      // These plants cast no shadows. The view cone has slack for camera
      // rotation and the first 12 m stay populated for turns and movement.
      if(d>=ri+5||n[k]>=FO_UMAX||(lush&&V&&d>12&&(x-cx)*V[0]+(z-cz)*V[1]<V[2]*d-7))continue;
      // Keep the longest fronds off the footpath, including on hairpins.
      const width=terrainArt?clamp((trailNear(x,z).d-1.15)/2.8,.42,1):1;
      const size=U[q+3]*(extra?.73:1)*width;
      const height=terrainArt&&lush?size*(.63+.72*foHash(x,z)):size;
      put(K[k].m,n[k]++,x,forestFoot(x,z,U[q+1],.1),z,size,height,U[q+4],0,ri);
    }}
  K.forEach((Kk,k)=>{const m=Kk.m;m.count=n[k];m.visible=n[k]>0;m.instanceMatrix.needsUpdate=true;m.geometry.attributes.fT.needsUpdate=true;});
  F.count=nf;F.visible=nf>0;F.instanceMatrix.needsUpdate=true;F.geometry.attributes.fT.needsUpdate=true;
  FO.x=cx;FO.z=cz;FO.dirty=false;FO.nT=n.slice(0,FO_NT).reduce((A,B)=>A+B);FO.nU=n.slice(FO_NT).reduce((A,B)=>A+B);FO.nF=nf;}
function foHide(){for(const K of FO_KINDS)if(K.m)K.m.visible=false;if(FO.far)FO.far.visible=false;}
// every frame (main loop, after the camera is placed)
function updateForest(dt){const c=camera.position,dm=Math.hypot(c.x-FO_OX,c.z-FO_OZ);FO_U.fCam.value.set(c.x,c.z);
  if(dm>FO_START){if(FO.far)foHide();FO.cover=FO.amt=0;return;}
  foMeshes();
  if(!FO.done){foBuild(performance.now()+(fadeDark?30:dm<700?6:3));if(!FO.done){foHide();return;}}
  const lv=OPT.plants|0;if(lv!==FO.lvl){FO.lvl=lv;FO.dirty=true;}
  if(dm>FO_FAR+FO_HALF){foHide();FO.cover=FO.amt=0;FO.x=1e9;return;}
  {const V=foView(),a=V?Math.atan2(V[1],V[0]):9;if(FO.dirty||Math.hypot(c.x-FO.x,c.z-FO.z)>4||Math.abs(Math.atan2(Math.sin(a-FO.va),Math.cos(a-FO.va)))>0.18||(a===9)!==(FO.va===9)){foFill(c.x,c.z);FO.va=a;}}
  // the canopy over the camera (for the light), and how much forest there is round you (for the sounds)
  let cv=0;const S=foShow(FO.lvl);
  for(const q of foNear(c.x,c.z,12)){const T=FO.T,K=FO_KINDS[T[q+5]],d=Math.hypot(T[q]-c.x,T[q+2]-c.z);if(d>12||T[q+6]>S.t||c.y>T[q+1]+K.far[0]*T[q+3])continue;cv+=K.can*(1-d/12);}
  FO.cover=clamp(cv/2.2,0,1)*(player.inside?0:1);
  const p=player;FO.amt+=(clamp(foDens(p.x,p.z)*1.6,0,1)-FO.amt)*Math.min(1,dt*0.8);
  forestSound(dt);}
const _fn=[];
function foNear(x,z,R){_fn.length=0;const G=FO.grid;if(!G)return _fn;const gn=G.n,i0=Math.floor((x-R-FO_OX+FO_HALF)/FO_GC),i1=Math.floor((x+R-FO_OX+FO_HALF)/FO_GC),
    j0=Math.floor((z-R-FO_OZ+FO_HALF)/FO_GC),j1=Math.floor((z+R-FO_OZ+FO_HALF)/FO_GC);
  for(let j=Math.max(0,j0);j<=Math.min(gn-1,j1);j++)for(let i=Math.max(0,i0);i<=Math.min(gn-1,i1);i++)for(const q of G.t[j*gn+i])_fn.push(q);return _fn;}
// the trunks near (x, z) that are showing (gatherBoxes in js/collision.js)
const _fb=[];
function forestBoxes(x,z){_fb.length=0;if(!FO.done||Math.abs(x-FO_OX)>FO_HALF+8||Math.abs(z-FO_OZ)>FO_HALF+8)return _fb;const S=foShow(FO.lvl<0?OPT.plants|0:FO.lvl);
  for(const q of foNear(x,z,8)){const rk=FO.T[q+6],k=FO.T[q+5];if(rk>S.t&&!(k<3&&rk<S.t*1.5))continue;_fb.push(FO.boxes[q/7]);}return _fb;}
// under the canopy (from updateWeather, after everything else has set the light and the fog): less sun and sky
// light, and a close green haze, so you can't see out of the forest
const _fc=new THREE.Color(),_fg=new THREE.Color();
function forestDim(dt){FO.dim+=(FO.cover-FO.dim)*(1-Math.exp(-dt*1.5));const k=FO.dim;if(k<0.003)return;
  sun.intensity*=1-0.5*k;hemi.intensity*=1-0.32*k;
  const f=scene.fog;_fc.copy(f.color).multiplyScalar(0.62).lerp(_fg.setRGB(0.2,0.27,0.19),0.35*dayLit+0.1);f.color.lerp(_fc,0.75*k);
  f.near=lerp(f.near,4,k);f.far=Math.min(f.far,lerp(f.far,95,k));}

// --- sounds: insects and birds by day, crickets and frogs at night, louder the more forest is round you
function forestSound(dt){if(!actx||!noiseBuf||!master)return;let S=FO.snd;const t=actx.currentTime;
  if(!S){S=FO.snd={next:t+1,frog:t+2};
    // cicadas: hissing noise, pulsing
    const src=actx.createBufferSource();src.buffer=noiseBuf;src.loop=true;const bp=actx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=5200;bp.Q.value=7;
    const am=actx.createGain();am.gain.value=0.55;const lfo=actx.createOscillator();lfo.frequency.value=31;const lg=actx.createGain();lg.gain.value=0.45;lfo.connect(lg);lg.connect(am.gain);
    S.ins=actx.createGain();S.ins.gain.value=0;src.connect(bp);bp.connect(am);am.connect(S.ins);S.ins.connect(master);src.start();lfo.start();
    // crickets: two chirping tones
    S.cri=actx.createGain();S.cri.gain.value=0;S.cri.connect(master);
    for(const [f,r] of [[4400,5.3],[3900,3.7]]){const o=actx.createOscillator();o.frequency.value=f;const g=actx.createGain();g.gain.value=0.5;const p=actx.createOscillator();p.type='square';p.frequency.value=r;
      const pg=actx.createGain();pg.gain.value=0.5;p.connect(pg);pg.connect(g.gain);o.connect(g);g.connect(S.cri);o.start();p.start();}}
  const on=playing()&&!player.inside,muf=player.car||player.bus||player.train||player.taxi?0.25:1,A=FO.amt*(on?1:0)*muf,wet=1-clamp(rain*1.5,0,0.85);
  S.ins.gain.setTargetAtTime(A*0.016*dayLit*wet*(0.75+0.25*Math.sin(t*0.37)),t,0.6);
  S.cri.gain.setTargetAtTime(A*0.006*night*wet,t,0.8);
  if(A<0.08)return;
  if(t>S.next){S.next=t+(0.6+Math.random()*3.2)/(0.4+A);if(dayLit>0.3&&rain<0.4)foBird(t,A*dayLit);else if(night>0.5&&Math.random()<0.3)foOwl(t,A*night);}
  if(night>0.5&&t>S.frog){S.frog=t+0.8+Math.random()*4;foFrog(t,A*night*wet);}}
function foPan(v){const p=actx.createStereoPanner();p.pan.value=(Math.random()*2-1)*0.8;const g=actx.createGain();g.gain.value=0;g.connect(p);p.connect(master);return g;}
function foBird(t,A){const g=foPan(),kind=Math.random();let e=t;
  if(kind<0.55){const n=3+Math.floor(Math.random()*5),f0=2600+Math.random()*1800;g.gain.value=0.03*A;  // a quick run of chirps
    for(let i=0;i<n;i++){const o=actx.createOscillator(),eg=actx.createGain();o.frequency.setValueAtTime(f0*1.25,e);o.frequency.exponentialRampToValueAtTime(f0*0.8,e+0.07);
      eg.gain.setValueAtTime(0,e);eg.gain.linearRampToValueAtTime(1,e+0.012);eg.gain.linearRampToValueAtTime(0,e+0.075);o.connect(eg);eg.connect(g);o.start(e);o.stop(e+0.08);e+=0.1+Math.random()*0.05;}
    setTimeout(()=>g.disconnect(),(e-t+0.5)*1000);return;}
  else{const o=actx.createOscillator(),f=1500+Math.random()*900;o.type='triangle';  // a long whistle, up and down
    o.frequency.setValueAtTime(f,t);o.frequency.linearRampToValueAtTime(f*1.45,t+0.35);o.frequency.linearRampToValueAtTime(f*0.85,t+0.9);o.connect(g);o.start(t);o.stop(t+1);e=t+1;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.022*A,t+0.12);g.gain.setValueAtTime(0.022*A,t+0.75);}
  g.gain.setTargetAtTime(0,e,0.03);setTimeout(()=>g.disconnect(),(e-t+0.5)*1000);}
function foOwl(t,A){const g=foPan();for(const s of [0,0.45]){const o=actx.createOscillator();o.frequency.setValueAtTime(430,t+s);o.frequency.linearRampToValueAtTime(380,t+s+0.35);o.connect(g);o.start(t+s);o.stop(t+s+0.4);
  g.gain.setTargetAtTime(0.03*A,t+s,0.04);g.gain.setTargetAtTime(0,t+s+0.3,0.05);}}
function foFrog(t,A){const g=foPan(),o=actx.createOscillator(),am=actx.createOscillator(),ag=actx.createGain();o.type='triangle';o.frequency.value=320+Math.random()*200;
  am.frequency.value=22+Math.random()*10;ag.gain.value=0.5;am.connect(ag);ag.connect(g.gain);o.connect(g);o.start(t);am.start(t);o.stop(t+0.3);am.stop(t+0.3);
  g.gain.setValueAtTime(0.012*A,t);g.gain.setTargetAtTime(0,t+0.2,0.03);}

// --- maps: the forest as a dark green wash (one small picture of the density cells, drawn scaled)
function foImage(){const N=FO.ND,cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d'),im=g.createImageData(N,N);
  for(let q=0;q<N*N;q++){const d=clamp(FO.dens[q]*1.4,0,1);im.data[q*4]=54;im.data[q*4+1]=104;im.data[q*4+2]=50;im.data[q*4+3]=Math.round(200*d);}
  g.putImageData(im,0,0);FO.img=cv;BM.dirty=true;}
function forestOnMap(g,ox,oz){if(!FO.img)return;const a=bmX(FO_OX-FO_HALF+ox),b=bmZ(FO_OZ-FO_HALF+oz),c=bmX(FO_OX+FO_HALF+ox),d=bmZ(FO_OZ+FO_HALF+oz);
  g.imageSmoothingEnabled=true;g.drawImage(FO.img,a,b,c-a,d-b);}
function forestOnMini(mg,F){if(!FO.img||Math.hypot(F.x-FO_OX,F.z-FO_OZ)>FO_HALF+300)return;mg.imageSmoothingEnabled=true;mg.drawImage(FO.img,FO_OX-FO_HALF,FO_OZ-FO_HALF,FO_HALF*2,FO_HALF*2);}
// the far view's colour for the forest: canopy green by foBase (v2FarBlock in js/v2.js)
const forestFar=(x,z)=>foBase(x,z,false);
// for the console: how many, what they cost
function forestCheck(){const K=FO_KINDS;return {trees:FO.nTrees,plants:FO.nPlants,near:FO.nT,under:FO.nU,far:FO.nF,
  tris:K.reduce((A,Kk)=>A+(Kk.m?Kk.m.count*Kk.tris:0),0)+(FO.far?FO.far.count*FO.far.geometry.index.count/3:0),kinds:K.map(Kk=>Kk.tris),cover:+FO.cover.toFixed(2),amt:+FO.amt.toFixed(2)};}
export {FO_THIN,FO_ALL,_fd,foView,FO_START,FO_FAR,FO_W,FO_DC,FO_TC,FO_UC,FO_GC,FO_OX,FO_OZ,FO_HALF,FOREST_KEEP,FO,foBase,foDens,foKeep,FO_G,foA,foB,foMid,foPalm,foFern,
  foLeafy,foFernlet,foBush,foFarGeo,FO_KINDS,FO_NT,FO_U,foMat,foMesh,FO_MAX,FO_UMAX,FO_FMAX,foMeshes,foBuild,foIndex,foShow,foHash,foFill,foHide,
  updateForest,_fn,foNear,_fb,forestBoxes,_fc,_fg,forestDim,forestSound,foPan,foBird,foOwl,foFrog,foImage,forestOnMap,forestOnMini,forestFar,forestCheck};

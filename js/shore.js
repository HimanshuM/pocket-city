/* ---------- the shore: foam at the water's edge, see-through shallows ---------- */
import * as THREE from 'three';
import {CH,COAST_CZ,HALF,R} from './util.js';
import {coastAt} from './worldplan.js';
import {REFL_PASS} from './renderer.js';
import {chunks} from './world.js';
import {SEA_Y,coastY,water} from './coast.js';
import {AO} from './contact.js';
import {SD_U} from './surface.js';
/* The sea was one sheet of the same blue right up to the sand. Now the water knows how deep it is (the seventh step
   toward a more realistic look, 2026-12-11; no draw calls, one more texture read a pixel of sea):
     SH_TEX: a small picture of the ground's height round the camera, a point every 5 m (SH_N x SH_N of them, 640 m
       across, moved a tile at a time; red: how deep the water is there, -0.5 to 4 m; green: whether there's a sea bed
       drawn under it to see). Filled from the tiles and blocks that are loaded: a Sunset Islands tile's own ground
       heights (ch.v2h, a bed everywhere), an old-world coast block's coastY (a bed only on a beach, out to the
       buoys, and counted twice as deep so it's hidden by then); anywhere else is deep, no bed.
       Beyond the blocks sure to be loaded (shFar) it all fades back to the plain sea, so there's no hard edge far off.
   The sea's shader (after its reflections, js/coast.js) then: turns shallow water paler and greener; lets the bed
       show through where there is one, less the deeper it is and the lower you look across it (so the sea plane is
       now drawn see-through, first of the see-through things: renderOrder -1); and draws foam: a solid white edge
       that washes in and out, and broken lines of it drifting in over the first metre or so of depth.
   Rivers, sea walls and rocks get the foam and the colour but stay opaque (nothing is drawn under them). */
const SH_N=128,SH_STEP=5,SH_T=CH/SH_STEP;
const shData=new Uint8Array(SH_N*SH_N*4),SH_TEX=new THREE.DataTexture(shData,SH_N,SH_N,THREE.RGBAFormat);
SH_TEX.magFilter=SH_TEX.minFilter=THREE.LinearFilter;SH_TEX.wrapS=SH_TEX.wrapT=THREE.ClampToEdgeWrapping;
const SH_U={shTex:{value:SH_TEX},shO:{value:new THREE.Vector2(1e7,1e7)},shT:{value:0},shFar:{value:220}};
let shKey='';
// a tile's or block's own share: for each of its 17 x 17 ground points, how deep and whether there's a bed (kept on it)
function shOf(ch){if(ch.sh!==undefined)return ch.sh;const n=SH_T+1;let d=null;
  const enc=v=>Math.max(0,Math.min(255,Math.round((v+0.5)/4.5*255)));
  if(ch.v2h){d=new Uint8Array(n*n*2);for(let q=0;q<n*n;q++){d[q*2]=enc(SEA_Y-ch.v2h[q]);d[q*2+1]=255;}}
  else if(ch.type!=='v2'&&coastAt(ch.cx,ch.cz)){d=new Uint8Array(n*n*2);const x0=ch.cx*CH,z0=ch.cz*CH,bch=ch.type==='beach';
    // (Pocket City's own promenades and cruise terminal: coastY calls the whole block walkway, but the sea wall stands 21.7 m short of its middle)
    const wall=ch.cz===COAST_CZ&&(ch.type==='promenade'||ch.type==='terminal');
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const dep=wall&&j*SH_STEP-HALF>-21.7?1.1:SEA_Y-coastY(x0+i*SH_STEP,z0+j*SH_STEP),q=(j*n+i)*2;d[q]=enc(bch?dep*2:dep);d[q+1]=bch&&dep<1?255:0;}}
  return ch.sh=d;}
// every frame (main loop): fill the picture again when the camera's tile, or the set of loaded blocks, has changed
function updateShore(dt,F){SH_U.shT.value=(SH_U.shT.value+dt)%4096;SH_U.shFar.value=R*CH-20;  // (only the blocks within R are sure to be there: it all fades out by then)
  const tx=Math.floor(F.x/CH)-SH_N/SH_T/2,tz=Math.floor(F.z/CH)-SH_N/SH_T/2,key=tx+','+tz+','+AO.v+','+chunks.size;if(key===shKey)return;shKey=key;
  for(let q=0;q<shData.length;q+=4){shData[q]=255;shData[q+1]=0;shData[q+2]=0;shData[q+3]=255;}
  const n=SH_T+1;
  for(const ch of chunks.values()){const ci=(ch.cx-tx)*SH_T,cj=(ch.cz-tz)*SH_T;if(ci<=-SH_T||cj<=-SH_T||ci>=SH_N||cj>=SH_N)continue;const d=shOf(ch);if(!d)continue;
    for(let j=0;j<n;j++){const y=cj+j;if(y<0||y>=SH_N)continue;for(let i=0;i<n;i++){const x=ci+i;if(x<0||x>=SH_N)continue;const o=(y*SH_N+x)*4,q=(j*n+i)*2;
      // (a point on the line between two blocks is in both: the shallower wins, so a beach isn't cut off by the sea block beside it)
      if(shData[o+3]===254&&d[q]>shData[o])continue;shData[o]=d[q];shData[o+1]=Math.max(shData[o+1],d[q+1]);shData[o+3]=254;}}}
  SH_TEX.needsUpdate=true;SH_U.shO.value.set(tx*CH,tz*CH);}
{const m=water.material,prev=m.onBeforeCompile;m.transparent=true;water.renderOrder=-1;
  m.onBeforeCompile=(sh,rd)=>{if(prev)prev(sh,rd);Object.assign(sh.uniforms,SH_U,{sdTex:SD_U.sdTex,reflPass:REFL_PASS});
    sh.fragmentShader='uniform sampler2D shTex,sdTex;uniform vec2 shO;uniform float shT,shFar,reflPass;\n'+sh.fragmentShader.replace('#include <envmap_fragment>',`{
  vec2 su=((vLandW-shO)/${SH_STEP.toFixed(1)}+0.5)/${SH_N.toFixed(1)};vec4 st=texture2D(shTex,su);
  float inb=step(0.0,su.x)*step(su.x,1.0)*step(0.0,su.y)*step(su.y,1.0)*(1.0-smoothstep(shFar*0.72,shFar,distance(vLandW,cameraPosition.xz))),dep=mix(4.0,st.r*4.5-0.5,inb),clr=st.g*inb;
  // shallow water: paler and greener
  float sw=1.0-smoothstep(0.0,3.2,dep);
  outgoingLight=mix(outgoingLight,outgoingLight*vec3(0.78,1.16,1.07)+vec3(0.0,0.04,0.035)*dot(wHor,vec3(0.4)),sw*0.55);
  // foam: an edge that washes in and out, and broken lines drifting in over the shallows
  float n1=texture2D(sdTex,vLandW*0.09+vec2(shT*0.010986,-shT*0.00708)).g,n2=texture2D(sdTex,vLandW*0.43-vec2(shT*0.02002,shT*0.012939)).r;
  float wv=0.5+0.5*sin(wT*0.9+n1*9.0);
  float edge=1.0-smoothstep(0.0,0.07+0.2*wv,dep+(n2-0.5)*0.1);
  float ln=smoothstep(0.5,0.85,0.5+0.5*sin(dep*13.0-wT*1.3+n1*14.0))*(1.0-smoothstep(0.25,1.25,dep))*smoothstep(0.46,0.66,n2*0.6+n1*0.5);
  float foam=clamp(edge+ln*0.62,0.0,1.0)*step(-0.45,dep);
  outgoingLight=mix(outgoingLight,vec3(0.92,0.96,0.97)*clamp(dot(wHor+wTop,vec3(0.3))+0.12,0.0,1.0),foam);
  // the bed showing through: less with depth, and less the lower you look across the water
  float gz=1.0-max(normalize(cameraPosition-vec3(vLandW.x,${SEA_Y.toFixed(2)},vLandW.y)).y,0.0);
  diffuseColor.a=1.0-exp(-max(dep,0.0)*0.8)*clr*(1.0-gz*gz*gz*gz*0.9)*0.93*(1.0-foam)*(1.0-reflPass);}
#include <envmap_fragment>`);};
  m.needsUpdate=true;}
export {SH_N,SH_STEP,SH_T,shData,SH_TEX,SH_U,shKey,shOf,updateShore};

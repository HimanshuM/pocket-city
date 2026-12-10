/* ---------- swimming pools you can swim in ---------- */
import * as THREE from 'three';
import {camera} from './renderer.js';
import {groundMat,propMat} from './textures.js';
import {terMat} from './terrain.js';
import {propDepthMat} from './clouds.js';
// Every swimming pool is a real basin of water you can jump into and swim in (js/v2sea.js's swimming, at the pool's
// own water level). Whatever draws a pool registers it (poolAdd, world terms: a turned rectangle or a disc, its rim's
// height `top`, its depth) and draws its basin with poolBasin: tiled walls facing in and a floor on a builder of their
// own (k.PL, poolMat: not cut away, below), and the water's surface, see-through, both ways up (k.PW, poolWaterMat). The ground,
// lawns, paving and decks drawn over the pool's spot are cut away there by their shaders (addPoolCut: propMat, terMat,
// groundMat and the shadows' depth material discard what's inside a pool's shape between `top - cut` and just above
// its rim), for the POOL_N pools nearest the camera (updatePools). Walking: the floor there is the pool's (poolFloor,
// in v2Ground and groundY), so you drop in and swim; you climb out at any edge.
const POOL_N=12,POOL_CELL=16,POOLS=[],POOL_GRID=new Map(),POOL_SEEN=new Set();
const POOL_TILE=0x9fdce8,POOL_FLOOR=0x7ccfe0,POOL_LINE=0x2a6f8a,POOL_WATER=0x3fb4d8;
// a pool: {x, z, h (its turn, as a model's), hu, hv (half sizes) or r (a disc), top (the rim), depth, cut (how far down below
// the rim things drawn over it are cut away)}; once each (a tile built again draws it again)
function poolAdd(o){const key=o.x.toFixed(1)+','+o.z.toFixed(1)+','+o.top.toFixed(2);if(POOL_SEEN.has(key))return null;POOL_SEEN.add(key);
  const h=o.h||0,P={x:o.x,z:o.z,c:Math.cos(h),s:Math.sin(h),hu:o.r||o.hu,hv:o.r?-1:o.hv,top:o.top,bot:o.top-(o.depth||1.8),cut:o.cut??0.35};
  const R=P.hv<0?P.hu:Math.hypot(P.hu,P.hv);
  for(let gx=Math.floor((P.x-R)/POOL_CELL);gx<=Math.floor((P.x+R)/POOL_CELL);gx++)for(let gz=Math.floor((P.z-R)/POOL_CELL);gz<=Math.floor((P.z+R)/POOL_CELL);gz++){
    const k=gx+','+gz;let L=POOL_GRID.get(k);if(!L)POOL_GRID.set(k,L=[]);L.push(P);}
  POOLS.push(P);POOL_U.dirty=true;return P;}
// is (x, z) in pool P (m: a margin, negative to keep off its walls)?
function inPool(P,x,z,m=0){const dx=x-P.x,dz=z-P.z;if(P.hv<0)return dx*dx+dz*dz<(P.hu+m)*(P.hu+m);const u=dx*P.c-dz*P.s,v=dx*P.s+dz*P.c;return Math.abs(u)<P.hu+m&&Math.abs(v)<P.hv+m;}
function poolAt(x,z,m=0){const L=POOL_GRID.get(Math.floor(x/POOL_CELL)+','+Math.floor(z/POOL_CELL));if(L)for(const P of L)if(inPool(P,x,z,m))return P;return null;}
// the floor at (x, z) when it's in a pool and g (the ground or floor found there) is the level round it: the pool's bottom
function poolFloor(x,z,g){const P=poolAt(x,z);if(!P||g<P.bot-0.3||g>P.top+0.4)return null;return P.bot;}
/* cutting away what's drawn over a pool: its shape in uniforms, discarded in the fragment shader */
const POOL_U={pA:{value:Array.from({length:POOL_N},()=>new THREE.Vector4())},pB:{value:Array.from({length:POOL_N},()=>new THREE.Vector4())},pN:{value:0},dirty:true,t:0};
const POOL_GLSL=`uniform vec4 pA[${POOL_N}];uniform vec4 pB[${POOL_N}];uniform int pN;varying vec3 vPoolW;
bool poolCut(vec3 w){for(int i=0;i<${POOL_N};i++){if(i>=pN)break;vec4 a=pA[i],b=pB[i];if(w.y<b.z||w.y>b.w)continue;vec2 d=w.xz-a.xy;
  if(b.y<0.0){if(dot(d,d)<b.x*b.x)return true;}else{float u=d.x*a.z-d.y*a.w,v=d.x*a.w+d.y*a.z;if(abs(u)<b.x&&abs(v)<b.y)return true;}}return false;}`;
function addPoolCut(mat){const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);sh.uniforms.pA=POOL_U.pA;sh.uniforms.pB=POOL_U.pB;sh.uniforms.pN=POOL_U.pN;
    sh.vertexShader=sh.vertexShader.replace('void main() {','varying vec3 vPoolW;\nvoid main() {').replace('#include <project_vertex>',
      '#include <project_vertex>\n#ifdef USE_INSTANCING\nvPoolW=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;\n#else\nvPoolW=(modelMatrix*vec4(transformed,1.0)).xyz;\n#endif');
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',POOL_GLSL+'\nvoid main() {\nif(poolCut(vPoolW))discard;');};
  const key=mat.customProgramCacheKey;mat.customProgramCacheKey=()=>(key?key.call(mat):'')+'+pool';}
for(const m of [propMat,terMat,groundMat,propDepthMat])addPoolCut(m);
// the basins: their own material, never cut away
const poolMat=new THREE.MeshLambertMaterial({vertexColors:true});
// the water's surface: see-through, but enough to tint what's under it (a builder of its own, k.PW)
const poolWaterMat=new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,opacity:0.55,depthWrite:false});
// the pools nearest the camera into the uniforms (a few times a second, or when one is added)
function updatePools(dt){POOL_U.t-=dt;if(POOL_U.t>0&&!POOL_U.dirty)return;POOL_U.t=0.4;POOL_U.dirty=false;const c=camera.position;
  const L=POOLS.filter(P=>Math.abs(P.x-c.x)<500&&Math.abs(P.z-c.z)<500).sort((a,b)=>Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z)).slice(0,POOL_N);
  L.forEach((P,i)=>{POOL_U.pA.value[i].set(P.x,P.z,P.c,P.s);POOL_U.pB.value[i].set(P.hu,P.hv,P.top-P.cut,P.top+0.03);});POOL_U.pN.value=L.length;}
// a tile's (or building's) basins and water as meshes: k.PL and k.PW
function poolMeshes(PL,PW,meshOf){const out=[],b=meshOf(PL,poolMat,false),w=meshOf(PW,poolWaterMat,false);if(b)out.push(b);if(w){w.renderOrder=3;out.push(w);}return out;}
// a basin drawn in a builder's own coordinates (whatever frame it's in): a rectangle centred (u, v), half sizes hu, hv,
// or a disc (hv < 0: radius hu); its rim at y top. G: the basin's builder (k.PL), W: the water's (k.PW). o.skip(u, v):
// a stretch of wall to leave out (where two discs of one pool overlap); o.dy: a few mm on its floor (overlapping discs)
function poolBasin(G,W,u,v,hu,hv,top,depth,o={}){const b=top-depth+(o.dy||0),wy=top-0.12;
  const wall=(ax,az,bx,bz,col)=>{G.quad([[ax,b,az],[bx,b,bz],[bx,top+0.01,bz],[ax,top+0.01,az]],[0,1,0],col);G.quad([[ax,wy-0.25,az],[bx,wy-0.25,bz],[bx,wy-0.12,bz],[ax,wy-0.12,az]].map(p=>[p[0]+(u-p[0])*0.004,p[1],p[2]+(v-p[2])*0.004]),[0,1,0],POOL_LINE);};
  const up=(pts,B,y,col)=>{B.quad(pts.map(([x,z])=>[x,y,z]),[0,1,0],col);B.quad(pts.slice().reverse().map(([x,z])=>[x,y,z]),[0,1,0],col);};  // (both ways up: seen from above and from under the water)
  if(hv>0){const C=[[u-hu,v-hv],[u+hu,v-hv],[u+hu,v+hv],[u-hu,v+hv]];for(let i=0;i<4;i++){const [ax,az]=C[i],[bx,bz]=C[(i+1)%4];wall(ax,az,bx,bz,POOL_TILE);}
    G.quad([[u-hu,b,v-hv],[u-hu,b,v+hv],[u+hu,b,v+hv],[u+hu,b,v-hv]],[0,1,0],POOL_FLOOR);up([[u-hu,v-hv],[u-hu,v+hv],[u+hu,v+hv],[u+hu,v-hv]],W,wy,POOL_WATER);return;}
  const n=Math.max(16,Math.round(hu*4)),pt=a=>[u+Math.cos(a)*hu,v+Math.sin(a)*hu];
  for(let i=0;i<n;i++){const a0=i/n*Math.PI*2,a1=(i+1)/n*Math.PI*2,[ax,az]=pt(a0),[bx,bz]=pt(a1),m=pt((a0+a1)/2);
    if(!(o.skip&&o.skip(m[0],m[1])))wall(ax,az,bx,bz,POOL_TILE);
    G.quad([[u,b,v],[bx,b,bz],[ax,b,az],[ax,b,az]],[0,1,0],POOL_FLOOR);W.quad([[u,wy,v],[bx,wy,bz],[ax,wy,az],[ax,wy,az]],[0,1,0],POOL_WATER);W.quad([[ax,wy,az],[ax,wy,az],[bx,wy,bz],[u,wy,v]],[0,1,0],POOL_WATER);}}
export {POOL_N,POOL_CELL,POOLS,POOL_GRID,POOL_SEEN,POOL_TILE,POOL_FLOOR,POOL_LINE,POOL_WATER,poolAdd,inPool,poolAt,poolFloor,POOL_U,POOL_GLSL,addPoolCut,
  poolMat,poolWaterMat,updatePools,poolBasin,poolMeshes};

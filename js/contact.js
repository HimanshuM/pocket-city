/* ---------- contact darkening: shade where light can't easily reach ---------- */
import * as THREE from 'three';
import {CH} from './util.js';
import {facadeMat,groundMat,propMat} from './textures.js';
import {chunks} from './world.js';
// Real light comes from the whole sky, so the ground right next to a wall, a hedge or a tree trunk gets less of it,
// and so does the bottom of a wall. Two cheap tricks fake that ("ambient occlusion"):
// - every block records the footprints of the boxes and trunks it builds standing on the ground (GB.ao: box and cyl
//   in js/geometry.js, ch.ao), and the footprints near you are painted into a small map (aoTex, 0.5 m a texel,
//   384 m square round you), then blurred, so it's dark under a thing and fades out over a metre or two round it;
//   the ground, pavements and lots (low, flat surfaces) are darkened by it;
// - the walls of anything are darkened toward their foot (the lowest two metres above the ground).
// Both darken mostly the sky's light (the shade), the sun's only a little. One texture lookup, no draw calls.
const AO_N=768,AO_S=0.5,AO_R=2,aoData=new Uint8Array(AO_N*AO_N),aoF=new Float32Array(AO_N*AO_N),aoT=new Float32Array(AO_N*AO_N),aoS=new Float32Array(AO_N);
const aoTex=new THREE.DataTexture(aoData,AO_N,AO_N,THREE.LuminanceFormat);aoTex.magFilter=aoTex.minFilter=THREE.LinearFilter;
const AO_U={aoTex:{value:aoTex},aoO:{value:new THREE.Vector3(1e7,1e7,AO_N*AO_S)}};
const AO={v:0,key:'',t:0};  // v: bumped whenever a block is built or unloaded (js/world.js)

// a box's footprint (block coordinates), how dark it makes the ground (0..1: by its height) as five numbers in a list
function aoRect(L,x0,z0,x1,z1,top){const e=0.25;L.push(x0-e,z0-e,x1+e,z1+e,Math.min(1,(top-0.2)/2));}  // (a little bigger, so it's darkest right at its foot)

// a box blur 2·AO_R + 1 texels wide along x (row by row) then z (a running sum for every column at once, so it reads
// memory in order, which is several times faster); twice makes it about a gaussian. The rim of AO_R texels isn't blurred.
function aoBlur(F,T){const N=AO_N,R=AO_R,n=2*R+1,inv=1/n,S=aoS;
  for(let b=0;b<N*N;b+=N){let sum=0;for(let k=0;k<n;k++)sum+=F[b+k];
    for(let k=0;k<R;k++){T[b+k]=F[b+k];T[b+N-1-k]=F[b+N-1-k];}
    for(let k=R,e=N-R-1;k<e;k++){T[b+k]=sum*inv;sum+=F[b+k+R+1]-F[b+k-R];}T[b+N-R-1]=sum*inv;}
  S.fill(0);for(let j=0;j<n;j++){const o=j*N;for(let i=0;i<N;i++)S[i]+=T[o+i];}
  F.set(T.subarray(0,R*N),0);F.set(T.subarray((N-R)*N),(N-R)*N);
  for(let j=R;j<N-R;j++){const o=j*N,hi=(j+R+1)*N,lo=(j-R)*N,last=j===N-R-1;
    for(let i=0;i<N;i++){F[o+i]=S[i]*inv;if(!last)S[i]+=T[hi+i]-T[lo+i];}}}

// the map: footprints of every block in it, then blurred (aoBlur)
function updateAoMap(F,now){
  const X0=Math.round(F.x/CH)*CH-AO_N*AO_S/2,Z0=Math.round(F.z/CH)*CH-AO_N*AO_S/2,key=X0+','+Z0+','+AO.v;
  if(key===AO.key||now-AO.t<0.5)return;AO.key=key;AO.t=now;
  const E=AO_N*AO_S;aoF.fill(0);
  for(const ch of chunks.values()){const L=ch.ao;if(!L)continue;
    const ox=(ch.cx+0.5)*CH,oz=(ch.cz+0.5)*CH;if(ox+CH<X0||ox-CH>X0+E||oz+CH<Z0||oz-CH>Z0+E)continue;
    for(let i=0;i<L.length;i+=5){
      const x0=(ox+L[i]-X0)/AO_S,z0=(oz+L[i+1]-Z0)/AO_S,x1=(ox+L[i+2]-X0)/AO_S,z1=(oz+L[i+3]-Z0)/AO_S;
      // something thinner than a texel darkens it only by its share (a lamp post isn't a 0.5 m pillar)
      const s=L[i+4]*Math.min(1,x1-x0)*Math.min(1,z1-z0);
      const i0=Math.max(0,Math.floor(x0)),i1=Math.min(AO_N-1,Math.ceil(x1)-1),j0=Math.max(0,Math.floor(z0)),j1=Math.min(AO_N-1,Math.ceil(z1)-1);
      for(let j=j0;j<=j1;j++){const o=j*AO_N;for(let ii=i0;ii<=i1;ii++)if(aoF[o+ii]<s)aoF[o+ii]=s;}}}
  aoBlur(aoF,aoT);aoBlur(aoF,aoT);
  for(let i=0;i<aoData.length;i++)aoData[i]=aoF[i]*255;
  aoTex.needsUpdate=true;AO_U.aoO.value.set(X0,Z0,E);}

// the shader part: ground (g) and wall-foot (w) strengths; uses the world position and normal js/nightlights.js passes on
function addContact(mat,g,w){
  const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,AO_U);
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',`uniform sampler2D aoTex;uniform vec3 aoO;
float contactAO(){
  vec3 n=normalize(vNlN);float o=0.0;
  if(n.y>0.7&&vNlW.y<0.36){vec2 uv=(vNlW.xz-aoO.xy)/aoO.z;
    if(uv.x>0.0&&uv.y>0.0&&uv.x<1.0&&uv.y<1.0)o=texture2D(aoTex,uv).r*${g.toFixed(2)};}
  else if(abs(n.y)<0.5)o=(1.0-smoothstep(0.15,2.0,vNlW.y))*${w.toFixed(2)};
  return 1.0-o;}
void main() {`).replace('#include <aomap_fragment>',
      '{float cao=contactAO();reflectedLight.indirectDiffuse*=cao;reflectedLight.directDiffuse*=mix(1.0,cao,0.4);}\n#include <aomap_fragment>');};
  const key=mat.customProgramCacheKey;mat.customProgramCacheKey=()=>key.call(mat)+'+ao';
  mat.needsUpdate=true;}
// (the ground's was 0.8: in the shade, where the sky's light is all there is, pavements beside buildings went black)
addContact(groundMat,0.5,0);addContact(propMat,0.5,0.4);addContact(facadeMat,0,0.45);
export {AO_N,AO_S,AO_R,aoData,aoF,aoT,aoS,aoTex,AO_U,AO,aoRect,aoBlur,updateAoMap,addContact};

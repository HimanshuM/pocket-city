/* ---------- terrain: hills in the open countryside ---------- */
import {horizonIndex} from './distance.js';
import * as THREE from 'three';
import {CH,GREENS,HALF,OPT,R,clamp,hash2,pick,rng,shade} from './util.js';
import {ISLANDS,WORLD_CH,WORLD_CW,WRAP_X0,WRAP_Z0,isCountry,isLand,wrapCX,wrapCZ} from './worldplan.js';
import {REFL_LAYER,camera,hemi,scene,sun} from './renderer.js';
import {CUSTOM,leafTree,pineTree,shrub,solidUp} from './world.js';
import {parkwayAt,pwCover} from './parkway.js';
import {HW_BLOCKS} from './highway.js';
import {HW_SIGNS} from './hwsigns.js';
import {RIV_BLOCKS} from './river.js';
import {castleTouch} from './castle.js';
import {gptAt} from './terminus.js';
import {ML_STB,ML_TB,mlDist,mlRail} from './mltrack.js';
import {airportAt} from './airport.js';
import {MPR,MPR_W,MR_W,MTN_BOX,MTN_RAIL,MTN_STREAMS,V2_FAR,V2_FAR_BUDGET,V2_TALL,V2_TALL_FAR,brFarBuild,horizonShade,mprCut,mprDist,
  mrKey,mtnFlights,mtnH,mtnRailCut,mtnRailOnly,mtnRailSetup,mtnStreamDist,mtnTube,murk,night,player,rain,seaUnder,
  v2FarBlock,v2Keep,v2Tile} from './index.js';  // (files loaded later: index.js runs every module in order)
// Everything built in the world sits on flat ground at y = 0 (0.2 on lots and grass), so the hills rise only in the
// countryside where nothing is: no road on any side, no river, highway, main line, airport, castle, coast or town
// (terFreeBlock). Each grid corner (a "node") knows how far it is from the nearest block that isn't free (TER_D, in
// blocks, worked out once at boot by setupTerrain), and the hills grow with that distance, so they come down to flat
// ground well before anything built: the country roads run along the valleys. terH(x, z) is the height above the
// grass (0 wherever there's no hill); groundY adds it, a hill block (hills) is drawn as a sloping grid of ground with
// trees, rocks and sheep stood on it, and the hills beyond the loaded blocks are one hazy mesh (updateFarTerrain),
// like the skyline. Hills and mountains stay well under every flight path (TER_CAP).
const TER_W=WORLD_CW,TER_HT=WORLD_CH,TER_MAX=6;  // (TER_MAX: the hills are at full height this many blocks from anything)
let TER_D=null,TER_FREE=null,TER_CAP=null,TER_IMG=null;
const TER_GREEN=0x7fb35f;
// the hills' ground has its own material (k.T): the scene's fog hides the streaming edge at about 230 m, which would
// turn near slopes the fog's colour while the far mesh behind them stays darker. On this material the fog never gets
// thicker than the far meshes' haze at the same distance (terHz), so a mountainside fades evenly into the distance
const TER_HAZE={value:0.45},TER_HZ_GLSL=`uniform float terHaze;float terHz(float d){return clamp(terHaze*0.8+0.5*(1.0-exp(-d/4000.0)),0.0,0.95);}`;
const terMat=new THREE.MeshLambertMaterial({vertexColors:true});terMat.customProgramCacheKey=()=>'terrain';
terMat.onBeforeCompile=sh=>{sh.uniforms.terHaze=TER_HAZE;
  sh.fragmentShader=TER_HZ_GLSL+'\n'+sh.fragmentShader.replace('#include <fog_fragment>',`#ifdef USE_FOG
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,min(smoothstep(fogNear,fogFar,fogDepth),terHz(fogDepth)));
#endif`);};  // the countryside's grass (makeChunk's cover): a hill block's edges match it
// value noise, fixed for the world (no rng: the same everywhere, every visit)
function _terHash(i,j){let h=(i*374761393+j*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
function terVN(x,z){const i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  const a=_terHash(i,j),b=_terHash(i+1,j),c=_terHash(i,j+1),d=_terHash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
// how far (in blocks) the point is from anything built: the nodes' distances, smoothly across the block (a
// Catmull-Rom curve through 4 x 4 nodes, so the slopes don't crease at block edges); 0 in a block all built round
const _terCR=(p0,p1,p2,p3,t)=>p1+0.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)));
function terDist(x,z){if(!TER_D)return 0;
  const gx=x/CH,gz=z/CH,cx=Math.floor(gx),cz=Math.floor(gz),i=wrapCX(cx)-WRAP_X0,j=wrapCZ(cz)-WRAP_Z0,W=TER_W,D=TER_D;
  if(i<1||j<1||i+2>=W||j+2>=TER_HT)return 0;
  if(D[j*W+i]+D[j*W+i+1]+D[(j+1)*W+i]+D[(j+1)*W+i+1]===0)return 0;
  const u=gx-cx,v=gz-cz,row=r=>_terCR(D[r*W+i-1],D[r*W+i],D[r*W+i+1],D[r*W+i+2],u);
  return Math.max(0,_terCR(row(j-1),row(j),row(j+1),row(j+2),v)-0.08);}  // (less a little: no hump along a built block's edge)
// the height of the hills above the grass at (x, z), in metres
function terH(x,z){const d=terDist(x,z);if(d<=0)return MPR.blk.size?mprCut(x,z,0):0;  // (the pass road can fill even here)
  const amp=22+68*terVN(x/2300+31.7,z/2300-12.1)**2;  // gentle downs in some parts, big hills in others
  const n=0.55*terVN(x/390,z/390)+0.3*terVN(x/150+17.3,z/150-9.1)+0.15*terVN(x/58+3.7,z/58+41.9);
  const s=clamp((n-0.18)/0.7,0,1),h=Math.max(0,Math.min(Math.max(amp*(1-Math.exp(-d*d/2.5))*s*s*(3-2*s),mtnH(x,z)),terCap(x,z)));
  return mprCut(x,z,h>0&&MTN_RAIL.length?mtnRailCut(x,z,h):h);}  // (cut away round a line through the range, and to the pass road: js/mountains.js)  // (or the mountains: js/mountains.js)
// the flight ceiling at (x, z): the nodes' (TER_CAP), bilinear
function terCap(x,z){const gx=x/CH,gz=z/CH,cx=Math.floor(gx),cz=Math.floor(gz),i=wrapCX(cx)-WRAP_X0,j=wrapCZ(cz)-WRAP_Z0,W=TER_W,C=TER_CAP;
  if(!C||i<0||j<0||i+1>=W||j+1>=TER_HT)return 1e4;const u=gx-cx,v=gz-cz;
  return (C[j*W+i]*(1-u)+C[j*W+i+1]*u)*(1-v)+(C[(j+1)*W+i]*(1-u)+C[(j+1)*W+i+1]*u)*v;}
// at boot: under every flight path (mtnFlights, js/mountains.js: the routes, and Pocket City's other arrivals and
// departures), the ground stays 80 m under the plane, rising 0.9 m a metre beyond 150 m to the side
function setupTerCap(){const W=TER_W,H=TER_HT,C=TER_CAP=new Float32Array(W*H).fill(1e4),[MX0,MZ0,MX1,MZ1]=MTN_BOX;
  for(const [x,z,y] of mtnFlights()){const big=x>MX0-1500&&x<MX1+1500&&z>MZ0-1500&&z<MZ1+1500,top=big?700:95,r=Math.ceil(((top+80-y)/0.9+150)/CH);if(r<0)continue;
    const i0=Math.round(x/CH)-WRAP_X0,j0=Math.round(z/CH)-WRAP_Z0;
    for(let i=Math.max(0,i0-r);i<=Math.min(W-1,i0+r);i++)for(let j=Math.max(0,j0-r);j<=Math.min(H-1,j0+r);j++){
      const d=Math.hypot((i+WRAP_X0)*CH-x,(j+WRAP_Z0)*CH-z),c=y-80+0.9*Math.max(0,d-150);if(c<C[j*W+i])C[j*W+i]=c;}}}
// is block (cx, cz) open country with nothing in it?
function terFreeBlock(cx,cz){const key=cx+','+cz;
  if(!isCountry(cx,cz)||CUSTOM[key]||RIV_BLOCKS.has(key)||HW_BLOCKS.has(key)||HW_SIGNS.has(key)||(ML_TB.has(key)&&!mtnRailOnly(key))||ML_STB.has(key)||airportAt(cx,cz)||gptAt(cx,cz)||castleTouch(cx,cz)||parkwayAt(cx,cz))return false;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(!isLand(cx+i,cz+j))return false;
  const c=pwCover(cx,cz);return !!c&&c[0]===-HALF&&c[1]===HALF&&c[2]===-HALF&&c[3]===HALF;}  // (not with a road along one of its sides)
// at boot: which blocks are free, then each node's distance from the nearest node touching a block that isn't
// (two passes over the grid, steps of 1 and 1.4)
function setupTerrain(){const W=TER_W,H=TER_HT,F=TER_FREE=new Uint8Array(W*H),D=new Float32Array(W*H);setupTerCap();mtnRailSetup();
  for(const I of ISLANDS)for(const [x0,z0,x1,z1] of I.land)for(let cx=x0;cx<=x1;cx++)for(let cz=z0;cz<=z1;cz++){
    const i=wrapCX(cx)-WRAP_X0,j=wrapCZ(cz)-WRAP_Z0;if(!F[j*W+i]&&terFreeBlock(cx,cz))F[j*W+i]=1;}
  const fr=(i,j)=>i>=0&&j>=0&&i<W&&j<H&&F[j*W+i];
  for(let j=0;j<H;j++)for(let i=0;i<W;i++)D[j*W+i]=fr(i-1,j-1)&&fr(i,j-1)&&fr(i-1,j)&&fr(i,j)?1e9:0;  // (node i, j is the north-west corner of block i, j)
  const S=Math.SQRT2,relax=(i,j,di,dj,w)=>{const a=i+di,b=j+dj;if(a>=0&&b>=0&&a<W&&b<H){const v=D[b*W+a]+w;if(v<D[j*W+i])D[j*W+i]=v;}};
  for(let j=0;j<H;j++)for(let i=0;i<W;i++)if(D[j*W+i]){relax(i,j,-1,0,1);relax(i,j,0,-1,1);relax(i,j,-1,-1,S);relax(i,j,1,-1,S);}
  for(let j=H-1;j>=0;j--)for(let i=W-1;i>=0;i--)if(D[j*W+i]){relax(i,j,1,0,1);relax(i,j,0,1,1);relax(i,j,1,1,S);relax(i,j,-1,1,S);}
  for(let n=0;n<W*H;n++)D[n]=Math.min(D[n],TER_MAX);
  TER_D=D;}
// does block (cx, cz) have hills in it (any of its corners away from everything)?
function terBlock(cx,cz){if(!TER_D)return false;const i=wrapCX(cx)-WRAP_X0,j=wrapCZ(cz)-WRAP_Z0;
  if(i<0||j<0||i+1>=TER_W||j+1>=TER_HT||!TER_FREE[j*TER_W+i])return false;
  return TER_D[j*TER_W+i]+TER_D[j*TER_W+i+1]+TER_D[(j+1)*TER_W+i]+TER_D[(j+1)*TER_W+i+1]>0;}
function terNormal(x,z,e){const hx=terH(x+e,z)-terH(x-e,z),hz=terH(x,z+e)-terH(x,z-e),l=Math.hypot(hx,2*e,hz);return [-hx/l,2*e/l,-hz/l];}
// the ground's colour on a hill: the grass at the bottom (so it meets the flat blocks), lighter up high, patchy, and
// bare earth and rock where it's steep; in the mountains a darker forest belt, then rock, and snow above the snow line
// (except on cliffs)
const _sstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
function terColor(x,z,h,ny){const f=Math.min(1,h/3),p=terVN(x/23+5.1,z/23-7.3),hi=Math.min(1,h/45);
  let r=0.498+f*(0.05*hi-0.04*(p-0.5)),g=0.702+f*(0.03*hi+0.06*(p-0.5)),b=0.373+f*(0.03*hi-0.03*(p-0.5));
  const mix=(c,a)=>{r+=(c[0]-r)*a;g+=(c[1]-g)*a;b+=(c[2]-b)*a;};
  mix([0.3,0.46,0.26],_sstep(60,130,h)*(1-_sstep(260,320,h))*(0.7+0.3*p));  // the forest belt
  mix([0.44,0.41,0.37],Math.max(f*clamp((0.8-ny)/0.15,0,1),_sstep(270,350,h)*(0.75+0.25*p)));  // rock: cliffs, or high
  const sl=440+110*(terVN(x/300+9.1,z/300-3.3)-0.5);mix([0.94,0.95,0.97],_sstep(sl-15,sl+15,h)*_sstep(0.5,0.72,ny));  // snow
  return [r,g,b];}
// a hill block's ground: a 16 x 16 grid of 5 m cells following terH (local coordinates, from the block's middle)
function terGround(k){const N=16,S=CH/N,P=k.T,b=P.p.length/3;
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const lx=-HALF+i*S,lz=-HALF+j*S,x=k.ox+lx,z=k.oz+lz,h=terH(x,z),n=terNormal(x,z,2.5);
    P.p.push(lx,0.2+h,lz);P.n.push(...n);P.c.push(...terColor(x,z,h,n[1]));P.uv.push(0.02,0.48);}
  const flat=mlRail(Math.floor(k.ox/CH),Math.floor(k.oz/CH)),fl=v=>P.p[v*3+1]<0.21;  // (a line's block has its own flat ground: mlLot)
  const tube=(u,v,w)=>flat&&mtnTube(k.ox+(P.p[u*3]+P.p[v*3]+P.p[w*3])/3,k.oz+(P.p[u*3+2]+P.p[v*3+2]+P.p[w*3+2])/3);  // (js/mountains.js)
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=b+j*(N+1)+i,c=a+N+1;
    if((!flat||!(fl(a)&&fl(c)&&fl(c+1)))&&!tube(a,c,c+1))P.i.push(a,c,c+1);if((!flat||!(fl(a)&&fl(c+1)&&fl(a+1)))&&!tube(a,c+1,a+1))P.i.push(a,c+1,a+1);}}
// hills: grassy slopes, woods in some parts, lone trees (pines up high), boulders, now and then a flock of sheep
function hills(k,cx,cz){const {r}=k,P=k.T,Y=(lx,lz)=>0.2+terH(k.ox+lx,k.oz+lz);k.type='hills';
  terGround(k);
  const wood=terVN(k.ox/260+8.3,k.oz/260+2.9),trees=Math.round(3+42*clamp((wood-0.55)/0.25,0,1));
  const mtn=terH(k.ox,k.oz)>90,nt=mtn?Math.round(trees*0.6+14):trees;  // (in the mountains: pine forest up to the tree line)
  const wet=MTN_STREAMS.has(cx+','+cz),rl=mlRail(cx,cz),rd=MPR.blk.has(mrKey(cx,cz)),dry=(x,z)=>(!wet||mtnStreamDist(k.ox+x,k.oz+z)>7)&&(!rl||mlDist(k.ox+x,k.oz+z)>MR_W+2)&&(!rd||mprDist(k.ox+x,k.oz+z)>MPR_W+3);  // (off a mountain stream, and a line's cutting)
  for(let i=0;i<nt;i++){const x=(r()-0.5)*74,z=(r()-0.5)*74,y=Y(x,z)-0.15,s=0.9+r()*0.7,g=pick(GREENS,r);
    if(y>270+r()*40||!dry(x,z))continue;
    if(y>38||r()<0.2)pineTree(P,x,y,z,s);else leafTree(P,x,y,z,s,g);  // (js/world.js)
    solidUp(k,x,z,0.3*s,0.3*s,y+5.5*s,y);}
  // bushes (their own random numbers: the block's layout stays as it was)
  {const rb=rng(hash2(cx,cz)^0x51ed),nb=Math.round(4+18*clamp((wood-0.45)/0.3,0,1));
    for(let i=0;i<nb;i++){const x=(rb()-0.5)*76,z=(rb()-0.5)*76,s=0.7+rb()*0.8,g=pick(GREENS,rb),y=Y(x,z);if(y<0.6||y>200||!dry(x,z))continue;shrub(P,x,y-0.12,z,s,shade(g,0.92));}}
  const rocks=1+(r()*4|0)+(terH(k.ox,k.oz)>30?3:0)+(mtn?6:0);
  for(let i=0;i<rocks;i++){const x=(r()-0.5)*72,z=(r()-0.5)*72,w=1.2+r()*2.6,d=1.2+r()*2.6,y=Math.min(Y(x-w/2,z-d/2),Y(x+w/2,z-d/2),Y(x-w/2,z+d/2),Y(x+w/2,z+d/2))-0.3,h=0.8+r()*1.6+Y(x,z)-y-0.5;  // (sunk to its lowest corner)
    if(!dry(x,z))continue;P.box(x,y,z,w,h,d,shade(0x8d8a80,0.85+r()*0.25));if(r()<0.5)P.box(x+(r()-0.5)*w*0.4,y+h-0.1,z+(r()-0.5)*d*0.4,w*0.6,h*0.45,d*0.6,0x9a978c);
    solidUp(k,x,z,w/2,d/2,y+h+0.3,y);}
  if(trees<12&&r()<0.3&&Y(0,0)<80){const fx=(r()-0.5)*40,fz=(r()-0.5)*40,n=4+(r()*6|0);  // sheep grazing
    for(let i=0;i<n;i++){const x=fx+(r()-0.5)*16,z=fz+(r()-0.5)*16,y=Y(x,z),ax=r()<0.5,hx=ax?0.75:0,hz=ax?0:0.75,sg=r()<0.5?1:-1;
      P.box(x,y+0.35,z,ax?1.2:0.75,0.7,ax?0.75:1.2,0xece8dc);P.box(x+sg*hx,y+0.6,z+sg*hz,0.35,0.4,0.35,0x2e2a26);
      for(const [a,b] of [[-1,-1],[-1,1],[1,-1],[1,1]])P.box(x+a*(ax?0.4:0.22),y,z+b*(ax?0.22:0.4),0.12,0.38,0.12,0x2e2a26);
      solidUp(k,x,z,ax?0.6:0.38,ax?0.38:0.6,y+1.1,y);}}
  for(let i=0;i<14;i++){const x=(r()-0.5)*74,z=(r()-0.5)*74;P.box(x,Y(x,z)-0.05,z,0.3,0.12,0.3,pick([0xf4f1ea,0xe8b830,0xd96aa0,0xb07ad9],r));}
}
// the hills beyond the loaded blocks: one mesh of 20 m cells out to TER_FAR rings, rebuilt when you move into another
// block (each block's piece is kept), drawn like the skyline as a hazy shape in the fog colour
const TER_FAR=8,_terFarCache=new Map();
// (its colours, light and haze are the mountains' far mesh's: js/mountains.js, terFarSetup)
// Lit like the ground near you (terFarUniforms copies the lights each frame): the sky's light (the hemisphere's two
// colours by which way a face looks) and the sun's (its direction and colour, dimmed under the clouds' shadow:
// js/clouds.js), added the way every lit material adds them (lcLight in js/renderer.js), so at the edge of the
// loaded tiles the two meet in the same light, and at sunset the far hills glow too. win (an attribute, 0 for most):
// a far building's wall, whose windows light up at night (js/v2far.js); its number gives each its own pattern.
const TER_FAR_GLSL=`uniform vec3 fogCol,camP,sunD,sunC,skyC,gndC;uniform float haze,light,cut,night,fN,fF,nwL;varying vec3 vW,vN,vC;varying float vD,vWin;`;
const terFarMat=new THREE.ShaderMaterial({
  uniforms:{fogCol:{value:new THREE.Color()},camP:{value:new THREE.Vector3()},haze:{value:0.45},light:{value:1},cut:{value:0},night:{value:0},fN:{value:70},fF:{value:228},nwL:{value:0},
    sunD:{value:new THREE.Vector3(0,1,0)},sunC:{value:new THREE.Color(1,1,1)},skyC:{value:new THREE.Color(0.6,0.6,0.6)},gndC:{value:new THREE.Color(0.3,0.3,0.3)}},
  vertexShader:TER_FAR_GLSL+`attribute vec3 col;attribute float win;
void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;vN=normal;vC=col;vWin=win;vD=-(viewMatrix*w).z;vec3 r=w.xyz-cameraPosition;float d=length(r);
  if(d>950.0)w.xyz=cameraPosition+r*((950.0+300.0*(1.0-exp(-(d-950.0)/5000.0)))/d);
  gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:TER_FAR_GLSL+`
void main(){float d=distance(vW.xz,camP.xz);if(d<cut)discard;vec3 n=normalize(vN);
  float sh=1.0;
  vec3 id=vC*mix(gndC,skyC,0.5+0.5*n.y),dd=vC*sunC*max(0.0,dot(n,sunD))*sh;
  vec3 lit=sqrt(max(id*id+dd*(2.0*id+vC*sunC),vec3(0.0)));
  // (the haze: no more than the scene's own fog at that distance, so where the loaded tiles end the two meet; further
  // off it stops at the far view's own haze, so distant land stays in sight beyond where the fog would hide it)
  float hz=min(clamp(haze*0.8+0.5*(1.0-exp(-vD/4000.0)),0.0,0.95),clamp((vD-fN)/max(fF-fN,1.0),0.0,1.0));
  // (in the new world the haze thickens with distance alone, 1 - e^(-d/nwL), over tens of kilometres in clear weather, so
  // far islands and mountains show: js/nwfar.js sets nwL from the scene's fog, so the two meet at the loaded tiles' edge)
  if(nwL>0.0)hz=min(1.0-exp(-vD/nwL),0.97);vec3 c=mix(lit,fogCol,hz);
  if(vWin>0.0&&night>0.0&&abs(n.y)<0.5){float a=dot(vW.xz,vec2(-n.z,n.x));vec2 q=vec2(a/3.2,vW.y/3.5),f=fract(q);
    float h=fract(sin(dot(floor(q)+vec2(vWin*17.0,vWin*29.0),vec2(12.9898,78.233)))*43758.5453);
    float on=step(h,0.42)*step(0.22,f.x)*step(f.x,0.78)*step(0.28,f.y)*step(f.y,0.78);c+=vec3(1.0,0.74,0.42)*on*night*(1.0-0.7*hz);}
  gl_FragColor=vec4(c,1.0);}`,
  polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:4});
const _tfD=new THREE.Vector3();
function terFarUniforms(m,cut){const u=m.uniforms,f=scene.fog.color;u.fogCol.value.copy(f);u.camP.value.copy(camera.position);u.haze.value=(0.45+0.5*murk)*(1-0.55*clamp((camera.position.y-30)/130,0,1));  // (less haze looking down from high up: a mountain's top, a helicopter)
  u.light.value=clamp((f.r*0.3+f.g*0.55+f.b*0.15)*1.5,0.04,1);u.cut.value=cut;u.night.value=night;u.fN.value=scene.fog.near;u.fF.value=scene.fog.far;
  _tfD.copy(sun.position).sub(sun.target.position).normalize();u.sunD.value.copy(_tfD);u.sunC.value.copy(sun.color).multiplyScalar(sun.intensity);
  u.skyC.value.copy(hemi.color).multiplyScalar(hemi.intensity);u.gndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);}
const terFar=new THREE.Mesh(new THREE.BufferGeometry(),terFarMat);terFar.frustumCulled=false;terFar.layers.enable(REFL_LAYER);scene.add(terFar);
function terFarBlock(cx,cz){const key=cx+','+cz;let B=_terFarCache.get(key);if(B!==undefined)return B;
  B=null;if(v2Tile(cx,cz)){B=v2FarBlock(cx,cz);if(B===undefined)return undefined;}else if(terBlock(cx,cz)){const N=4,S=CH/N,p=[],n=[],c=[];
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const x=cx*CH+i*S,z=cz*CH+j*S,h=terH(x,z),nn=terNormal(x,z,8);p.push(x,h-0.4,z);n.push(...nn);c.push(...terColor(x,z,h,nn[1]));}
    B={p,n,c};}
  if(_terFarCache.size>6000)_terFarCache.clear();_terFarCache.set(key,B);return B;}
let terFarKey='',terFarWait=0;
function updateFarTerrain(F){terFar.visible=OPT.skyline&&!player.inside&&!seaUnder();  // (not under the sea: its fog closes in at ~30 m, js/v2sea.js)
 if(!terFar.visible)return;
  const pcx=Math.floor(F.x/CH),pcz=Math.floor(F.z/CH),keep=v2Keep(F),key=pcx+','+pcz+','+R+(keep?'k':'');  // (keep: tiles built whatever the distance, js/v2.js: not drawn here)
  V2_FAR_BUDGET.n=0;V2_FAR_BUDGET.t=performance.now();brFarBuild();  // (the Sunset Islands' bridges from afar: js/v2roads.js)
  if(key!==terFarKey){const L=[];let later=false;
    for(let i=-V2_FAR;i<=V2_FAR;i++)for(let j=-V2_FAR;j<=V2_FAR;j++){const ring=Math.max(Math.abs(i),Math.abs(j));if(ring<=R)continue;  // (the loaded blocks draw their own)
      if(ring>TER_FAR&&!v2Tile(pcx+i,pcz+j)||keep&&keep.keys.has((pcx+i)+','+(pcz+j)))continue;  // (the Sunset Islands are seen further off: js/v2.js)
      const B=terFarBlock(pcx+i,pcz+j);if(B===undefined)later=true;else if(B)L.push(B);}
    // (the Sunset Islands' mountain is seen from further still: js/v2.js)
    for(const [tx,tz] of V2_TALL){const ring=Math.max(Math.abs(tx-pcx),Math.abs(tz-pcz));if(ring<=V2_FAR||ring>V2_TALL_FAR)continue;const B=terFarBlock(tx,tz);if(B===undefined)later=true;else if(B)L.push(B);}
    // some of the islands' tiles still to work out (a few each frame): the old mesh stays meanwhile, and it's built
    // again once they're all in (every 30 frames while they come in, so arriving you see them appear)
    if(!later||++terFarWait>=30){terFarWait=0;if(!later)terFarKey=key;
      // (each block's ground is a grid of (N+1)^2 points; one from the islands may bring its own triangles, i, with
      // more points after the grid's (far buildings and trees, js/v2.js), and windows, w)
      const N=4;let nv=0,ni=0;for(const B of L){nv+=B.p.length/3;ni+=B.i?B.i.length:N*N*6;}
      const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),col=new Float32Array(nv*3),win=new Float32Array(nv),idx=new Uint32Array(ni);
      let q=0,b=0;for(const B of L){pos.set(B.p,b*3);nor.set(B.n,b*3);col.set(B.c,b*3);if(B.w)win.set(B.w,b);
        if(B.i)for(const k of B.i)idx[q++]=b+k;
        else for(let v=0;v<N;v++)for(let u=0;u<N;u++){const a=b+v*(N+1)+u,c=a+N+1;idx[q++]=a;idx[q++]=c;idx[q++]=c+1;idx[q++]=a;idx[q++]=c+1;idx[q++]=a+1;}
        b+=B.p.length/3;}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
      g.setAttribute('win',new THREE.BufferAttribute(win,1));
      g.setAttribute('col',new THREE.BufferAttribute(col,3));horizonIndex(terFar,g,idx,L,F);horizonShade(L,F);terFar.geometry.dispose();terFar.geometry=g;}}
  // (the terrain's own haze: less from high up, like the far view's, terFarUniforms)
  terFarUniforms(terFarMat,0);TER_HAZE.value=(0.45+0.5*rain)*(1-0.55*clamp((camera.position.y-30)/130,0,1));}
// the big map's shading: two pixels a block, lit from the north-west, made the first time the map is opened
function terMapImage(){if(TER_IMG||!TER_D)return TER_IMG;const s=2,W=TER_W*s,H=TER_HT*s,cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const g=cv.getContext('2d'),im=g.createImageData(W,H),h=new Float32Array((W+1)*(H+1));
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++)h[j*(W+1)+i]=terH((WRAP_X0+i/s)*CH,(WRAP_Z0+j/s)*CH);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const a=h[j*(W+1)+i],b=h[(j+1)*(W+1)+i+1],m=(a+b)/2;if(m<0.5)continue;
    const sl=clamp((a-b)/(CH/s)*2,-1,1),q=(sl+1)/2,o=(j*W+i)*4;
    if(m>300){const sn=m>380,v=sn?235+20*q:120+120*q;im.data[o]=v;im.data[o+1]=sn?v:v*0.96;im.data[o+2]=sn?255:v*0.9;im.data[o+3]=Math.min(200,110+m*0.15);continue;}  // rock and snow up high
    im.data[o]=40+215*q;im.data[o+1]=70+180*q;im.data[o+2]=30+195*q;im.data[o+3]=Math.min(130,Math.abs(sl)*90+m*0.8);}
  g.putImageData(im,0,0);return TER_IMG=cv;}
// the ground as the hills' grid draws it (5 m cells, each split corner to corner like terGround), not as terH has it:
// things laid on top of the ground (the pass road) use it so the grid never shows through them
function terGridH(x,z){const S=5,i=Math.floor(x/S),j=Math.floor(z/S),u=x/S-i,v=z/S-j,X=i*S,Z=j*S,h00=terH(X,Z),h11=terH(X+S,Z+S);
  return v>=u?h00+(h11-terH(X,Z+S))*u+(terH(X,Z+S)-h00)*v:h00+(terH(X+S,Z)-h00)*u+(h11-terH(X+S,Z))*v;}
export {TER_W,TER_HT,TER_MAX,TER_D,TER_FREE,TER_CAP,TER_IMG,TER_GREEN,TER_HAZE,TER_HZ_GLSL,terMat,_terHash,terVN,
  _terCR,terDist,terH,terCap,setupTerCap,terFreeBlock,setupTerrain,terBlock,terNormal,_sstep,terColor,terGround,hills,
  TER_FAR,_terFarCache,TER_FAR_GLSL,terFarMat,terFarUniforms,terFar,terFarBlock,terFarKey,terFarWait,updateFarTerrain,
  terMapImage,terGridH,_tfD};

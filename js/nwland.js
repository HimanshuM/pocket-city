/* ---------- new world land ---------- */
import * as THREE from 'three';
import {CH,HALF,NEW_WORLD,clamp,smooth} from './util.js';
import {NW} from './nwplan.js';
import {NWW,nwBil,nwColor,nwCover,nwDist,nwFlags,nwHeight,nwP} from './nwworld.js';
import {biomeAt} from './nwregion.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {REFL_LAYER,scene,TRAFFIC_LAYER} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,meshOf,raisedAt,surfH} from './world.js';
import {SEA_Y} from './coast.js';
import {terMat,terVN} from './terrain.js';
import {AO} from './contact.js';
import {V2_CLUSTER,V2_N,v2Grid} from './v2.js';
import {FM_COL,nwField} from './nwfarm.js';
import {nwCarve,nwWaterAt} from './nwwater.js';
import {ncsFloor,ncsLevel,npkFloor,nrdDraw,nrdHole,nrdHoleAt,nrdLevel,nrdMini,nrdSurf,nrdTileHas,nrdTunFloor,
  nrdWallTop,nsqLevel,nstFloor,ntwFloor,ntwHas,ntwIn,ntwLevel,tunMat} from './index.js';  // (files loaded later: index.js runs every module in order)
// The new world's islands as ground you can walk on (docs/new-world-build.md, step L1). Every 80 m tile near one of
// the new islands (nwTile: its middle within NWL_SHELF m of their coast, not the Sunset Islands' own tiles) is built
// here instead of as an empty sea block: makeChunk -> nwChunk, groundY -> nwGround, slopeY -> nwSlope, camFloor ->
// nwLand. The ground is a terrain mesh in 5 m cells (like the Sunset Islands', js/v2.js) from nwH:
//   - the land arrays (js/nwworld.js) read smoothly: nwHeight (bicubic over the 31 m points) for the land, nwDist (the
//     distance to the coast line) for the shore, so the waterline is the map's coast, not the 31 m points';
//   - at the shore a beach rising from the sea to 0.6 m over the first metres, the land's height blended in from 9 to 64 m
//     inland (so a high coast is a cliff a few tens of metres in);
//   - under the sea a floor shelving down, steeper where the land beside it is high (the fjords are deep);
//   - fine hummocks the arrays can't hold (value noise at 90 m and 30 m), bigger the higher the ground, none where it's
//     built up or made flat (towns, lake floors), none on the beach.
// Coloured from the map's own colour there (nwColor: the cover, rock, snow, beaches), with bare rock wherever the slope
// is over about 44 degrees (the terrain shader's rock detail through uv.x, as on Lone Peak), sand or shingle along the
// shore and under the shallows. Lakes (flat, at their level) are a muted blue floor until they get water (step L3).
// Nothing stands on it yet: plants are step L4, roads R, places P.


const NWL_SHELF=300;  // how far out to sea (m) a tile still gets the sea floor (and you can swim there)
// is tile (cx, cz) one of the new islands'? (worked out once a tile, kept; never before the land arrays are there)
const _nwT=new Map();
function nwTile(cx,cz){if(!NEW_WORLD||!NWW.ready)return false;cx=wrapCX(cx);cz=wrapCZ(cz);const q=cx+','+cz;let t=_nwT.get(q);
  if(t===undefined){t=!nwSunset(cx,cz)&&(nwDist((cx+0.5)*CH,(cz+0.5)*CH)>-(NWL_SHELF+HALF*1.42)||nrdTileHas(cx,cz));_nwT.set(q,t);}return t;}
// the Sunset Islands' tiles and NWL_SUN tiles round them: the map has its own (flatter, older) copy of the islands, which
// is left out here; the islands as built are js/v2.js's
const NWL_SUN=8,nwSunset=(cx,cz)=>{const b=V2_CLUSTER;return cx>=b[0]-NWL_SUN&&cx<=b[2]+NWL_SUN&&cz>=b[1]-NWL_SUN&&cz<=b[3]+NWL_SUN;};

// the ground's height at (x, z): land, shore, sea floor
// (and the lakes and rivers cut into it: nwCarve, js/nwwater.js; the ground levelled to the roads: nrdLevel, js/nwroads.js)
function nwH(x,z,d=nwDist(x,z)){return nsqLevel(x,z,ncsLevel(x,z,ntwLevel(x,z,nrdLevel(x,z,nwCarve(x,z,nwH0(x,z,d))))));}  // (and the towns' plots: js/nwtown.js; a city's market square and castle: js/nwsquare.js, js/nwcastle.js)
// the ground before the water's cut into it
function nwH0(x,z,d=nwDist(x,z)){let hb=Math.max(nwHeight(x,z),0);
  if(d<0)return Math.max(SEA_Y+d*(0.05+0.6*clamp(hb/200,0,1)),-45);  // (the sea floor: steeper where the land's high)
  const shore=SEA_Y+(0.6-SEA_Y)*Math.min(d/40,1)**0.8,s=smooth(9,64,d);if(s<=0)return shore;
  // (near the shore the land may rise only so steeply: gently behind a beach, a little more elsewhere, a cliff only where
  // the map has rock; so a beach the map gives a 50 m plateau behind is a slope you can walk up, not a wall)
  if(d<400){const bw=nwFlagW(x,z,NW.FLAG.beach),rw=nwFlagW(x,z,NW.FLAG.rock),cap=0.6+d*(0.7-0.38*bw);if(hb>cap)hb=hb+(cap-hb)*(1-rw);}
  const tame=(1-nwBil(NWW.urb,x,z)/255)*(1-nwBil(NWW.flat,x,z)/255),A=tame*(0.8+Math.min(hb,600)/120)*smooth(10,60,d);
  const bump=A>0.01?A*((terVN(x/90+3.7,z/90+8.1)-0.5)*2+0.45*(terVN(x/30+1.3,z/30+4.6)-0.5)*2):0;
  return shore+(Math.max(hb,0.6)+bump-shore)*s;}

// how much of the points round (x, z) have a flag (0..1, read smoothly between the four nearest), so what depends on it
// changes gradually rather than in 31 m steps
function nwFlagW(x,z,bit){const W=NWW.W,H=NWW.H,[fx,fy]=nwP(x,z),ix=Math.floor(fx),iy=Math.floor(fy),u=fx-ix,v=fy-iy,ix1=(ix+1)%W,iy1=(iy+1)%H,F=NWW.flags,
    a=F[iy*W+ix]&bit?1:0,b=F[iy*W+ix1]&bit?1:0,c=F[iy1*W+ix]&bit?1:0,e=F[iy1*W+ix1]&bit?1:0;
  return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+e*u)*v;}
// how thickly trees grow at (x, z), 0..1.15 (step L4, js/nwplants.js): the landscape's density (NW.BIOMES), with glades in
// thick forest and clumps where it's thin; the forest floor is darker by it (nwGroundCol), so from above and from afar a
// forest reads as one canopy
function nwTreeDens(x,z,bm=biomeAt(x,z)){const B=NW.BIOMES[bm];if(!B||!B.dense)return 0;
  return B.dense*clamp(B.dense>0.5?0.3+1.1*terVN(x/140+3.3,z/140+7.1):0.1+1.6*(terVN(x/90+5.1,z/90+2.7)-0.25),0,1.15);}
const NWL_FLOOR=[0.2,0.26,0.14],NWL_HEDGE=[0.22,0.3,0.16],NWL_MOOR=[0.4,0.38,0.24];
// the ground's colour [r, g, b] (0..1) at a point h high, d from the coast, ny its normal's y; NWL_RK[0]: how much is rock
const NWL_SAND=[0.86,0.79,0.6],NWL_WET=[0.74,0.7,0.56],NWL_SHINGLE=[0.5,0.48,0.43],NWL_ROCK=[0.52,0.5,0.47],NWL_LAKE=[0.3,0.3,0.25],NWL_GRASS=[0.5,0.66,0.36],NWL_DRY=[0.72,0.64,0.48],NWL_RK=[0];
function nwGroundCol(x,z,h,d,ny){const f=nwFlags(x,z),F=NW.FLAG,beach=!!(f&F.beach);NWL_RK[0]=0;
  if(d<0||h<SEA_Y+0.15)return beach||h>SEA_Y-6?(beach?NWL_WET:NWL_SHINGLE):NWL_SHINGLE.map(v=>v*0.85);  // (under the water: wet sand off a beach, else shingle)
  {const wl=nwWaterAt(x,z);if(wl!==null&&h<wl+0.2){const k=clamp((wl-h)/4,0,1);return NWL_LAKE.map((v,i)=>v+([0.62,0.58,0.47][i]-v)*(1-k));}}  // (under a lake or a river: sand at the edge, darker mud deeper, js/nwwater.js)
  let c=nwColor(x,z).map(v=>v/255);
  // (towns and cities aren't built yet: under them the natural ground, not the map's pale built-up colour)
  {const u=nwBil(NWW.urb,x,z)/255;if(u>0.02){const t=f&F.arid?NWL_DRY:NWL_GRASS,k=Math.min(1,u*1.3)*0.85;c=c.map((v,i)=>v+(t[i]-v)*k);}}
  // sand or shingle along the shore (wider on a beach)
  {const w=beach?32:7,t=1-smooth(w*0.6,w,d);if(t>0)c=c.map((v,i)=>v+((beach?NWL_SAND:NWL_SHINGLE)[i]-v)*t);}
  // the ground by landscape where the map's colour reads wrong close up: moorland olive-brown (the map's is sandy)
  {const cv=nwCover(x,z);if(cv==='moor'||cv==='heath'){const k=0.6*smooth(20,60,d);c=c.map((v,i)=>v+(NWL_MOOR[i]-v)*k);}}
  // farmland as fields (js/nwfarm.js): each field its crop's colour, a touch lighter or darker, a grass margin round it and
  // a dark line where its hedge or wall stands (so fields read as a patchwork from afar, where the boundaries aren't drawn)
  const tw=ntwIn(x,z);
  {const fw=tw>0.98?0:nwFlagW(x,z,F.farm)*(1-tw);if(fw>0.02&&d>25){const Fd=nwField(x,z),cc=FM_COL[Fd.crop],t=0.9+0.2*Fd.tone,k=0.85*fw*smooth(25,60,d)*smooth(1.5,6,Fd.edge);
    if(k>0)c=c.map((v,i)=>v+(cc[i]*t-v)*k);const hk=0.5*fw*(1-smooth(1,4.5,Fd.edge));if(hk>0)c=c.map((v,i)=>v+(NWL_HEDGE[i]-v)*hk);}}
  // the forest floor: darker and browner under thick trees
  {const td=tw>0.98?0:nwTreeDens(x,z);if(td>0.25){const k=0.55*smooth(0.25,0.8,td);c=c.map((v,i)=>v+(NWL_FLOOR[i]-v)*k);}}
  // bare rock where it's steep (and some on the map's rocky high ground), darker and lighter in patches; snow stays only
  // where it's gentle enough to lie
  let w=smooth(0.72,0.56,ny);if(f&F.rock&&!(f&F.snow))w=Math.max(w,0.35);
  if(w>0){const n=terVN(x/37+2.9,z/37+6.1),k=0.78+0.4*n,rk=NWL_ROCK.map((v,i)=>(v*0.7+c[i]*0.3)*k);c=c.map((v,i)=>v+(rk[i]-v)*w);NWL_RK[0]=w;}
  return c;}

// a tile: the ground mesh (as Sunset Cay's: 5 m cells, a ring of points beyond the edges so the shading at an edge is
// its neighbour's too), the chunk record makeChunk keeps (ch.v2h / ch.v2f: the heights at the grid's corners, which
// the shore's depth map (js/shore.js) and nwLand read), and a 16 x 16 picture of it for the minimap
function nwChunk(cx,cz){const t0=performance.now(),key=cx+','+cz,ox=(cx+0.5)*CH,oz=(cz+0.5)*CH,N=V2_N,s=CH/N,W=N+3,e=new Float32Array(W*W);
  for(let j=-1;j<=N+1;j++)for(let i=-1;i<=N+1;i++)e[(j+1)*W+i+1]=nwH(ox-HALF+i*s,oz-HALF+j*s);
  const H=(i,j)=>e[(j+1)*W+i+1],hs=new Float32Array((N+1)*(N+1)),p=[],n=[],c=[],uv=[],idx=[];
  const mini=document.createElement('canvas');mini.width=mini.height=N;const mg=mini.getContext('2d'),img=mg.createImageData(N,N);
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const h=H(i,j),x=ox-HALF+i*s,z=oz-HALF+j*s,gx=(H(i+1,j)-H(i-1,j))/(2*s),gz=(H(i,j+1)-H(i,j-1))/(2*s),l=Math.hypot(gx,1,gz);
    hs[j*(N+1)+i]=h;p.push(-HALF+i*s,h,-HALF+j*s);n.push(-gx/l,1/l,-gz/l);const col=nwGroundCol(x,z,h,nwDist(x,z),1/l);c.push(...col);uv.push(0.02+NWL_RK[0],0.48);  // (uv.x: how much is rock, for the terrain's shader)
    if(i<N&&j<N){const o=(j*N+i)*4,sea=h<SEA_Y;img.data[o]=sea?120:col[0]*230;img.data[o+1]=sea?178:col[1]*230;img.data[o+2]=sea?214:col[2]*230;img.data[o+3]=255;}}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){if(nrdHole(ox-HALF+i*s,oz-HALF+j*s,ox-HALF+(i+1)*s,oz-HALF+(j+1)*s))continue;const a=j*(N+1)+i,b=a+N+1;idx.push(a,b,b+1,a,b+1,a+1);}  // (not across a tunnel's portal: js/nwroads.js)
  // (the roads on the minimap's picture: js/nwroads.js)
  nrdMini(cx,cz,(i,j)=>{if(i<0||j<0||i>=N||j>=N)return;const o=(j*N+i)*4;img.data[o]=img.data[o+1]=58;img.data[o+2]=64;});
  mg.putImageData(img,0,0);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const m=new THREE.Mesh(g,terMat);m.castShadow=m.receiveShadow=true;m.layers.enable(REFL_LAYER);
  const grp=new THREE.Group();grp.position.set(ox,0,oz);grp.add(m);scene.add(grp);
  // the roads through it (js/nwroads.js): their own props mesh, and their solid parts
  const P=new GB(),G=new GB(),U=new GB(),boxes=[],hlamps=[],glows=[],seats=[];nrdDraw(P,G,U,boxes,hlamps,glows,cx,cz,seats);
  const mP=meshOf(P,propMat,true),mG=meshOf(G,glowMat,false),mU=meshOf(U,tunMat,false),meshes=[m];
  if(mU)mU.receiveShadow=false;for(const q of [mP,mG,mU])if(q){q.layers.enable(TRAFFIC_LAYER);grp.add(q);meshes.push(q);}  // (mU: tunnels' tubes, their own light baked in)
  const ch={key,cx,cz,grp,meshes,boxes,parked:[],signals:[],lamps:[],hlamps,lanes:[],doors:[],raised:[],rails:[],paved:[],glows,
    type:'nw',peds:false,cover:null,coast:null,hwy:[],river:[],shoreRow:null,clutter:null,chimneys:null,stacks:null,ads:null,pitch:null,seats,v2h:hs,v2f:hs,mini,ao:new Float32Array(0)};
  ch.ntw=ntwHas(cx,cz);  // (a town's buildings here: built a frame or more later, ntwBuild in js/nwtown.js)
  chunks.set(key,ch);AO.v++;NWL_STAT.n++;const ms=performance.now()-t0;NWL_STAT.ms+=ms;NWL_STAT.worst=Math.max(NWL_STAT.worst,ms);}
const NWL_STAT={n:0,ms:0,worst:0};  // tiles built, their time in all and the slowest (nwStats() in the console)
const nwStats=()=>({tiles:NWL_STAT.n,mean:+(NWL_STAT.ms/Math.max(1,NWL_STAT.n)).toFixed(2),worst:+NWL_STAT.worst.toFixed(2),triangles:V2_N*V2_N*2});

// the bare ground as its mesh draws it (worked out if its tile isn't built): for the camera, a car's tilt, footSlope
function nwLand(x,z,cx,cz){{const h=nrdHoleAt(x,z);if(h!==null)return h;}const ch=chunks.get(cx+','+cz);  // (a cell left out at a tunnel's portal: the apron, js/nwroads.js)
  return ch&&ch.v2f?v2Grid(ch.v2f,x-(cx+0.5)*CH,z-(cz+0.5)*CH):nwH(x,z);}
const nwSlope=(x,z,y,cx,cz)=>{const r=nrdTunFloor(x,z,y)??nrdSurf(x,z,y);return r!==null?r:nwLand(x,z,cx,cz);};  // (on a road: its asphalt)
// groundY on the new islands: the ground, a road's asphalt, and anything raised on it (structures)
// (in a tunnel: its road, not the hill over it)
function nwGround(x,z,y,cx,cz){{const t=nrdTunFloor(x,z,y);if(t!==null)return t;}let g=nwLand(x,z,cx,cz);const lim=y===undefined?1.5:y+0.5;{const r=nrdSurf(x,z,y);if(r!==null&&r>g)g=r;const w=y===undefined?null:nrdWallTop(x,z);if(w!==null&&w>g&&w<=lim)g=w;}  // (a road's asphalt, or the top of a retaining wall beside it: js/nwroads.js)
  for(const s of raisedAt(x,z)){const h=surfH(s,x,z);if(h!==null&&h<=lim&&h>g)g=h;}{const f=ntwFloor(x,z,lim);if(f!==null&&f>g)g=f;}{const f=npkFloor(x,z,lim);if(f!==null&&f>g)g=f;}{const f=ncsFloor(x,z,lim);if(f!==null&&f>g)g=f;}{const f=nstFloor(x,z,lim);if(f!==null&&f>g)g=f;}return g;}  // (a town's plots stepped on a slope: js/nwtown.js)
// the distance to the nearest coast for the islands' sea code (swimming, under water): the new islands' or the Sunset Islands'
const isleDist=(x,z,v2d)=>nwTile(Math.floor(x/CH),Math.floor(z/CH))?nwDist(x,z):v2d(x,z);
// is the camera on the new islands' tiles? (the fog opens with height there: updateInterior, js/interiors.js)
const nwHere=(x,z)=>nwTile(Math.floor(x/CH),Math.floor(z/CH));
// a few places to look at the land (console: nwLook('summit') etc., on foot; also pocketCity.nwSpot(name))
const NWL_SPOTS={field:[50.2,12.3],fjord:[12.659,13.073],summit:[10.9,10.9],crater:[13.6,33.9],sound:[46.03,39.2],beach:[39.74,41.76]};
function nwSpot(name){const s=NWL_SPOTS[name];if(!s)return Object.keys(NWL_SPOTS).join(', ');return NW.toWorld(s[0],s[1]);}
export {nwH0,NWL_SUN,nwSunset,NWL_SHELF,_nwT,nwTile,nwH,NWL_SAND,NWL_WET,NWL_SHINGLE,NWL_ROCK,NWL_LAKE,NWL_GRASS,
  NWL_DRY,NWL_RK,nwFlagW,nwGroundCol,nwChunk,NWL_STAT,nwStats,nwLand,nwSlope,nwGround,isleDist,nwHere,NWL_SPOTS,nwSpot,
  nwTreeDens,NWL_FLOOR,NWL_MOOR,NWL_HEDGE};

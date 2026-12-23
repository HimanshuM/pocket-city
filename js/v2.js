/* ---------- world v2: Sunset Cay ---------- */
import {landscape,finishFittings,townBatch} from './distance.js';
import {terrainArt} from './groundcover.js';
import {detailed} from './visuals.js';
import {gardenBed,gardenMesh,islandTree,palmCrown} from './islandgarden.js';
import * as THREE from 'three';
import {CH,GREENS,HALF,clamp,hash2,pick,rng,shade,smooth} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {REFL_LAYER,scene,TRAFFIC_LAYER} from './renderer.js';
import {facadeMat,glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,leafTree,meshOf,pineTree,raisedAt,shrub,solidUp,surfH} from './world.js';
import {SEA_Y} from './coast.js';
import {airGlassMat} from './airport.js';
import {terMat,terVN} from './terrain.js';
import {MAP_COLS} from './hud.js';
import {BM_COL,bmLabel,bmX,bmZ} from './worldmap.js';
import {AO} from './contact.js';
import {poolFloor,poolMeshes} from './pools.js';
import {MOUNT,mountAt,mountBare,mountH,mountOnMap,mountOnMini} from './v2mount.js';
import {RD_FLAT,azClear,azDraw,azLevel,azOnMap,azOnMini,beachDraw,cartOnMini,cartStopDraw,castleClear,castleHole,
  castleLevel,castleOnMap,castleOnMini,caveCell,caveSkinH,ckClear,ckDraw,ckLevel,ckOnMap,evenLight,forestFar,
  forestOnMap,forestOnMini,hotelClear,hotelHole,hotelLevel,hotelOnMap,hotelOnMini,lightClear,lightOnMap,lightOnMini,
  accessArt,accessTile,accessCell,accessDraw,accessFar,pathDistance,strandTint,yardPaths,onStones,
  coastArt,dressCoast,farCoast,horizonTree,marinaOnMap,marinaOnMini,oceanArt,RD_CELL,RD_GRID,RD_HW,rdNearRaw,rdClear,rdDraw,rdOnMap,rdOnMini,rdSurf,safariOnMini,seaDraw,seaShells,sigDraw,spaceFloor,
  thingsDraw,trBankCell,trailOnMap,trailOnMini,tunAt,tunDraw,tunHole,tunMat,tunOnMap,tunOnMini,twClear,twCut,twDraw,twOnMap,
  twOnMini,twPave,v2Flatten,wdLevel,wildClear,wildDraw,wildOnMap,wildOnMini} from './index.js';  // (files loaded later: index.js runs every module in order)
// A second island built by the new system, side by side with the grid world. The old systems see only sea here (it
// isn't in ISLANDS, so isLand is false: no grid streets, coast road, traffic, people or land map), and a few switch
// points hand it to this file instead:
//   makeChunk -> v2Chunk (its tiles), groundY -> v2Ground (its ground), drawBigBase -> v2OnMap (the big map).
// Its tiles are the usual 80 m streaming squares, but nothing follows their edges: the coast is an outline at any
// angle (V2_CP, smoothed), and the ground is a terrain mesh that slopes under the sea along it, so the sea plane
// (SEA_Y) shows the shoreline wherever the ground dips below it.
// For now: just the island's ground, beaches and trees, to see how little of the old world needs to know about it.
// Sunset Cay is meant to stay a small resort island (a harbour town, a hotel, a tunnel through its hill, a reef).
// pocketCity.sunsetCay() (or v2()) jumps there.
const V2_CP=[  // the coast's control points, world metres, clockwise seen from above (a closed Catmull-Rom loop)
  [14000,-2900],[14500,-3050],[15100,-2950],[15650,-2700],[15900,-2250],[15850,-1700],[15550,-1250],
  [15250,-1300],[15050,-1500],[14800,-1350],[14650,-1000],[14250,-900],[13850,-1150],[13650,-1650],[13700,-2350]];
// The islands built this way, the Sunset Islands (V2_ISLES): each its coast's control points (cp, world metres,
// clockwise seen from above, a closed Catmull-Rom loop), its name (the HUD badge, the big map at label), how high its
// downs rise (hill, m) and their noise's scale (hs, m). v2Isle smooths its outline (seg), finds its tiles (box: in
// blocks, 2 of sea round the coast) and keeps a cache of the outline near each tile (near). Everything that asks
// "is this the islands' land or sea?" goes through v2Dist (the nearest coast of any of them) or v2IsleAt.
function v2Smooth(cp){const n=cp.length,out=[];
  for(let i=0;i<n;i++){const p0=cp[(i+n-1)%n],p1=cp[i],p2=cp[(i+1)%n],p3=cp[(i+2)%n];
    const L=Math.hypot(p2[0]-p1[0],p2[1]-p1[1]),m=Math.max(4,Math.ceil(L/12));
    for(let j=0;j<m;j++){const t=j/m,t2=t*t,t3=t2*t;
      const f=(a,b,c,d)=>0.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
      out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);}}
  return out;}
function v2Isle(I){I.seg=v2Smooth(I.cp);let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const [x,z] of I.seg){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}
  const M=2;I.box=[Math.floor(x0/CH)-M,Math.floor(z0/CH)-M,Math.floor(x1/CH)+M,Math.floor(z1/CH)+M];I.near=new Map();return I;}
const V2_ISLES=[
  {id:'v2',name:'Sunset Cay',cp:V2_CP,label:[14800,-2000],hill:22,hs:260},
  // Coral Key: small and low, ~350 m south of the cay over a short bridge: gated estates (like Goldcrest)
  {id:'coral',name:'Coral Key',cp:[[14650,-600],[15000,-660],[15400,-580],[15580,-350],[15500,-100],[15150,-30],[14800,-60],[14560,-250]],label:[15070,-330],hill:12,hs:180},
  // Azure Isle: ~600 m north, over a long bridge: a few upscale resorts and a helipad
  {id:'azure',name:'Azure Isle',cp:[[13400,-4150],[13800,-4320],[14300,-4280],[14680,-4050],[14720,-3750],[14450,-3520],[14000,-3480],[13600,-3560],[13330,-3820]],label:[14020,-3900],hill:16,hs:220},
  // Wildwood Island: the biggest, ~550 m east: the wildlife park
  {id:'wild',name:'Wildwood Island',cp:[[16600,-2700],[17300,-3000],[18100,-2950],[18800,-2500],[19050,-1800],[18800,-1000],[18100,-620],[17300,-650],[16700,-900],[16420,-1500],[16450,-2200]],label:[17700,-1800],hill:30,hs:420}].map(v2Isle);
const V2_ISLAND=V2_ISLES[0],V2_SEG=V2_ISLAND.seg,V2_BOX=V2_ISLAND.box;  // (Sunset Cay's own, as before)
const inBox=(I,cx,cz)=>cx>=I.box[0]&&cx<=I.box[2]&&cz>=I.box[1]&&cz<=I.box[3];
// the whole group's tiles: every block in the rectangle round all of them (V2_CLUSTER), sea between them included, so
// the bridges and the sea between the islands are theirs too (the old world never sees any of it)
const V2_CLUSTER=[Math.min(...V2_ISLES.map(I=>I.box[0])),Math.min(...V2_ISLES.map(I=>I.box[1])),Math.max(...V2_ISLES.map(I=>I.box[2])),Math.max(...V2_ISLES.map(I=>I.box[3]))];
// is block (cx, cz) one of the islands' tiles (land or the sea round and between them)?
const v2Tile=(cx,cz)=>{cx=wrapCX(cx);cz=wrapCZ(cz);const b=V2_CLUSTER;return cx>=b[0]&&cx<=b[2]&&cz>=b[1]&&cz<=b[3];};
const v2Wrap=(x,z)=>[x+(wrapCX(Math.floor(x/CH))-Math.floor(x/CH))*CH,z+(wrapCZ(Math.floor(z/CH))-Math.floor(z/CH))*CH];
function v2Inside(x,z,seg=V2_SEG){let c=false;const n=seg.length;  // (a ray to the east crosses the outline an odd number of times)
  for(let i=0,j=n-1;i<n;j=i++){const [xi,zi]=seg[i],[xj,zj]=seg[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;}
// the pieces of an island's outline within V2_NEAR of a tile (cached), so the distance to the coast is cheap
const V2_NEAR=320;
function v2Segs(I,cx,cz){const key=cx+','+cz;let s=I.near.get(key);if(s)return s;s=[];const seg=I.seg;
  const x0=cx*CH-V2_NEAR,x1=(cx+1)*CH+V2_NEAR,z0=cz*CH-V2_NEAR,z1=(cz+1)*CH+V2_NEAR,n=seg.length;
  for(let i=0;i<n;i++){const a=seg[i],b=seg[(i+1)%n];if(Math.max(a[0],b[0])>x0&&Math.min(a[0],b[0])<x1&&Math.max(a[1],b[1])>z0&&Math.min(a[1],b[1])<z1)s.push(i);}
  s.inside=v2Inside((cx+0.5)*CH,(cz+0.5)*CH,seg);I.near.set(key,s);return s;}
// one island's signed distance to its coast: + inland, - out at sea (capped at V2_NEAR)
function v2DistI(I,x,z,cx,cz){const S=v2Segs(I,cx,cz),seg=I.seg,n=seg.length;if(!S.length)return S.inside?V2_NEAR:-V2_NEAR;
  let best=1e9,side=0;
  for(const i of S){const [ax,az]=seg[i],[bx,bz]=seg[(i+1)%n],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),
    px=ax+dx*t-x,pz=az+dz*t-z,d=px*px+pz*pz;if(d<best){best=d;side=dx*(z-az)-dz*(x-ax);}}
  const d=Math.min(Math.sqrt(best),V2_NEAR);return side>0?d:-d;}  // (clockwise outline: inland is to the right of each piece)
// the island (x, z) is on or nearest to, and the signed distance to its coast: [d, I] (I null far out at sea)
const _v2At=[0,null];
function v2IsleAt(x,z){[x,z]=v2Wrap(x,z);const cx=Math.floor(x/CH),cz=Math.floor(z/CH);let d=-V2_NEAR,J=null;
  for(const I of V2_ISLES){if(!inBox(I,cx,cz))continue;const e=v2DistI(I,x,z,cx,cz);if(J===null||e>d){d=e;J=I;}}_v2At[0]=d;_v2At[1]=J;return _v2At;}
// signed distance to the nearest of the islands' coasts: + inland, - out at sea
const v2Dist=(x,z)=>v2IsleAt(x,z)[0];
// the natural ground's height: the sea floor shelving up to the waterline on the outline, a beach, then gentle downs
// inland (v2Hn0), and Sunset Ridge in the east (v2Ridge), which the Hill Road goes under in a tunnel (js/v2tunnel.js)
function v2Hn0(x,z){const [d,I]=v2IsleAt(x,z),H=I?I.hill:22,hs=I?I.hs:260;
  if(d<0)return Math.max(SEA_Y+d*0.05,-9);
  if(d<40)return SEA_Y+(0.6-SEA_Y)*(d/40)**0.8;
  const t=clamp((d-40)/220,0,1),hill=terVN(x/hs+31.7,z/hs+5.3);
  return 0.6+t*t*(3-2*t)*(hill*hill*H+terVN(x/70,z/70)*2);}
// the ridge: a long hump running north-south (an ellipse a across, b along, h high), rougher toward its top
const V2_RIDGE={x:15255,z:-2090,a:130,b:390,h:56};
function v2Ridge(x,z){const R=V2_RIDGE,u=(x-R.x)/R.a,w=(z-R.z)/R.b,r2=u*u+w*w;if(r2>=1)return 0;const t=1-r2;
  return R.h*t*t*(0.88+0.24*terVN(x/45+7.7,z/45+2.2));}
// the sea cliff on the north coast (V2_CLIFF: round a point on the coast, fading out between R and R2): a strip of shingle
// at its foot, a steep rock face from 7 to 14 m inland up to a plateau H high, which fades back into the downs from
// 70 to 120 m inland (so the coast road, ~140 m in, isn't touched). The castle's ruins stand on it (js/v2castle.js)
const V2_CLIFF={x:14900,z:-2990,R:170,R2:300,H:24};
function v2Cliff(x,z,h){const C=V2_CLIFF,w=1-clamp((Math.hypot(x-C.x,z-C.z)-C.R)/(C.R2-C.R),0,1);if(w<=0)return h;const d=v2Dist(x,z);if(d<0)return h;
  const b7=SEA_Y+(0.6-SEA_Y)*(7/40)**0.8,t=clamp((d-7)/7,0,1),face=b7+(C.H-b7)*t*t*(3-2*t),top=C.H+1.4*terVN(x/35+1.7,z/35+4.4);
  const c=d<7?h:d<14?face:d<70?top:top+(h-top)*clamp((d-70)/50,0,1);return h+(Math.max(c,d<7?-9:c)-h)*w;}
// the knoll at the island's eastern tip the lighthouse stands on (js/v2light.js): a flat top r across, H high, falling away
// to R; it fades out within 12 m of the coast, so its seaward side is a steep bank down to the shore
const V2_KNOLL={x:15873,z:-2080,R:55,r:20,H:9};
function v2Knoll(x,z){const K=V2_KNOLL,dd=Math.hypot(x-K.x,z-K.z);if(dd>=K.R)return 0;const t=clamp((K.R-dd)/(K.R-K.r),0,1);return K.H*t*t*(3-2*t)*clamp(v2Dist(x,z)/12,0,1);}
// (and Lone Peak, the mountain in the cay's north-middle: js/v2mount.js)
const v2Hn=(x,z)=>v2Cliff(x,z,v2Hn0(x,z)+v2Ridge(x,z)+v2Knoll(x,z)+mountH(x,z));
// Steep ground is rock: from a slope of about 44 degrees (ny, the normal's y, 0.72) grass gives way to bare limestone,
// all rock by about 56 (0.56); and wherever the mountain says it's bare (its top, the scree under its face: mountBare).
// v2Rock: [how much rock 0..1, how much of that is scree]; the tile's mesh carries the first in its uv.x, which the
// terrain's shader draws as rock (rockDetail in js/surface.js). Grey, darker and lighter in patches, ochre stains.
const V2_ROCK=[[0.61,0.595,0.56],[0.45,0.44,0.42],[0.67,0.55,0.4],[0.68,0.65,0.59]],_v2Rk=[0,0];
function v2Rock(ny,x,z){let w=smooth(0.72,0.56,ny),sc=0;if(x!==undefined&&mountAt(x,z)){const b=mountBare(x,z);if(b[0]>w){w=b[0];sc=b[1];}}_v2Rk[0]=w;_v2Rk[1]=sc;return _v2Rk;}
function v2Color(h,d,ny,x,z){
  if(d<0||h<SEA_Y+0.15){_v2Rk[0]=_v2Rk[1]=0;return [0.74,0.7,0.56];}  // wet sand under the water
  const sand=[0.86,0.79,0.6],grass=[0.5,0.7,0.37],t=clamp((d-30)/18,0,1),dry=clamp((1-ny)*5,0,0.35);
  const c=[0,1,2].map(i=>(sand[i]*(1-t)+grass[i]*t)*(1-dry)+[0.55,0.5,0.4][i]*dry),[w,sc]=v2Rock(ny,x,z);if(w<=0)return c;
  const n1=x===undefined?0.5:terVN(x/33+7.1,z/33+3.9),n2=x===undefined?0.2:terVN(x/13+1.2,z/13+8.8),dk=smooth(0.35,0.75,n1)*0.7*(1-sc),oc=smooth(0.55,0.8,n2)*0.55*(1-sc);
  return c.map((v,i)=>{let k=V2_ROCK[0][i];k+=(V2_ROCK[1][i]-k)*dk;k+=(V2_ROCK[2][i]-k)*oc;k+=(V2_ROCK[3][i]-k)*sc;return v+(k-v)*w;});}
// open natural ground, nothing built there? For trees, bushes and grass (js/grass.js); the margins: how far to keep
// from a road's edge, the town's buildings, Coral Key's plots, Azure Isle's sites, the safari park's things
const v2Open=(x,z,rm,tm,cm,am,wm)=>rdClear(x,z,rm)&&twClear(x,z,tm)&&hotelClear(x,z)&&castleClear(x,z)&&lightClear(x,z)&&ckClear(x,z,cm)&&azClear(x,z,am)&&wildClear(x,z,wm)&&(!V2_HOOK.clear||V2_HOOK.clear(x,z));
// hooks for files loaded later that change the ground or keep things off it, set once they've loaded (the ground is
// worked out while the files load, before they have): level (x, z, h) -> h, clear (x, z) -> open? (the trail up
// Lone Peak: js/v2trail.js)
const V2_HOOK={level:null,clear:null,surf:null,draw:null,far:null},v2Lv=(x,z,h)=>V2_HOOK.level?V2_HOOK.level(x,z,h):h;
// the ground as built: the natural ground levelled under the roads (js/v2roads.js)
const v2H=(x,z)=>twCut(x,z,hotelLevel(x,z,castleLevel(x,z,wdLevel(x,z,azLevel(x,z,ckLevel(x,z,v2Lv(x,z,v2Flatten(x,z,v2Hn(x,z)))))))));  // (and the safari park's water holes: js/v2wild.js)  // (and under the castle's ruins: js/v2castle.js)  // (levelled under the hotel, js/v2hotel.js, and cut down under the shops' floors: js/v2shops.js)
const V2_N=16;  // ground cells across a tile (5 m)
// tiles of steep ground are drawn in cells half that size: every tile that reaches within r of a point in V2_FINE
// (so far the mountain's cliff and top). A fine tile has none of the holes the 5 m grid knows (tunnel mouths, the
// castle's cave, the hotel's car park): keep them apart.
const V2_FINE=[{x:MOUNT.x,z:MOUNT.z,r:125}];
const _v2F=new Map(),v2Fine=(cx,cz)=>{const q=cx+','+cz;let f=_v2F.get(q);if(f===undefined)_v2F.set(q,f=V2_FINE.some(f=>Math.hypot(clamp(f.x,cx*CH,(cx+1)*CH)-f.x,clamp(f.z,cz*CH,(cz+1)*CH)-f.z)<f.r));return f;};
// (more fine tiles, before any of them is built: the trail up Lone Peak's, js/v2trail.js)
const v2FineAdd=(x,z,r)=>{V2_FINE.push({x,z,r});_v2F.clear();};
// Share the placement sequence. Only the ground grid changes with distance.
function treeSites(ox,oz,r,hf,plant){
  const wood=terVN(ox/400+3.1,oz/400+9.4),nt=Math.round(2+30*clamp((wood-0.45)/0.3,0,1));  // trees: woods in some parts, a few lone ones elsewhere
  for(let i=0;i<nt;i++){const x=(r()-0.5)*76,z=(r()-0.5)*76,s=0.9+r()*0.6,g=pick(GREENS,r);
    if(v2Dist(ox+x,oz+z)<55||!v2Open(ox+x,oz+z,RD_FLAT+2,2,3,3,1)||v2Steep(hf,x,z,ox,oz)>0.3)continue;  // (not on rock)
    const pine=r()<.25;
    plant(x,z,s,g,pine);
  }
  return wood;
}
// a tile of the island: its own little builder, then the same chunk record makeChunk keeps
function coverAt(x,z){
  // A signed weight interpolated on the existing mesh. Positive under the
  // forest, negative along the public road verge. Exclude building pads.
  const road=RD_GRID.has(Math.floor(x/RD_CELL)+','+Math.floor(z/RD_CELL))?rdNearRaw(x,z):null;
  if(road?.E&&road.d<RD_HW+4)return 3-smooth(RD_HW+4,RD_HW,road.d);
  return 3+smooth(315,172,Math.hypot(x-MOUNT.x,z-MOUNT.z));
}
function v2Chunk(cx,cz){
  const key=cx+','+cz,r=rng(hash2(cx,cz)),ox=(cx+0.5)*CH,oz=(cz+0.5)*CH;
  const access=accessTile(cx,cz),yards=yardPaths(cx,cz);
  const k={V:new GB(),B:new GB(),P:new GB(),T:new GB(),G:new GB(),I:new GB(),GL:new GB(),U:new GB(),PL:new GB(),PW:new GB(),boxes:[],cars:[],lamps:[],hlamps:[],glows:[],raised:[],seats:[],ox,oz,r,ao:[]};k.B.ao=k.P.ao=k.ao;
  // The ground: a grid of F x F cells, 5 m each (V2_N across), or 2.5 m in a tile of steep ground (v2Fine: the
  // mountain's cliff and top), with a ring of points beyond the tile's edge so the shading at its edges is its
  // neighbour's too. hs: the heights at the 5 m grid's corners (what the grass and the shore read); hf: the grid as
  // drawn (the same thing in a 5 m tile), which everything stands on (v2Grid).
  const N=V2_N,S=CH/N,T=k.T,hs=new Float32Array((N+1)*(N+1)),fine=v2Fine(cx,cz),F=fine?N*2:N,s=CH/F,W=F+3,e=new Float32Array(W*W);
  for(let j=-1;j<=F+1;j++)for(let i=-1;i<=F+1;i++)e[(j+1)*W+i+1]=v2H(ox-HALF+i*s,oz-HALF+j*s);
  const H=(i,j)=>e[(j+1)*W+i+1];
  if(fine){const set=(i,j,v)=>{e[(j+1)*W+i+1]=v;};  // (an edge shared with a 5 m tile: its odd points on the line between their neighbours, so the two meshes meet)
    if(!v2Fine(cx,cz-1))for(let i=1;i<F;i+=2)set(i,0,(H(i-1,0)+H(i+1,0))/2);
    if(!v2Fine(cx,cz+1))for(let i=1;i<F;i+=2)set(i,F,(H(i-1,F)+H(i+1,F))/2);
    if(!v2Fine(cx-1,cz))for(let j=1;j<F;j+=2)set(0,j,(H(0,j-1)+H(0,j+1))/2);
    if(!v2Fine(cx+1,cz))for(let j=1;j<F;j+=2)set(F,j,(H(F,j-1)+H(F,j+1))/2);}
  const q=F/N;for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)hs[j*(N+1)+i]=H(i*q,j*q);
  let hf=hs;if(fine){hf=new Float32Array((F+1)*(F+1));hf.N=F;for(let j=0;j<=F;j++)for(let i=0;i<=F;i++)hf[j*(F+1)+i]=H(i,j);}
  {const b=T.p.length/3,nAt=(i,j)=>{const gx=(H(i+1,j)-H(i-1,j))/(2*s),gz=(H(i,j+1)-H(i,j-1))/(2*s),l=Math.hypot(gx,1,gz);return [-gx/l,1/l,-gz/l];};
    for(let j=0;j<=F;j++)for(let i=0;i<=F;i++){const h=H(i,j),n=nAt(i,j),x=ox-HALF+i*s,z=oz-HALF+j*s;
      const d=v2Dist(x,z),col=v2Color(h,d,n[1],x,z);
      if(access)strandTint(access,x,z,d,col);
      T.p.push(-HALF+i*s,h,-HALF+j*s);T.n.push(...n);T.c.push(...col);T.uv.push(0.02+_v2Rk[0],terrainArt?coverAt(x,z):.48);}
    for(let j=0;j<F;j++)for(let i=0;i<F;i++){const x0=ox-HALF+i*s,z0=oz-HALF+j*s;
      if(!fine){if(caveCell(x0,z0)){caveSkin(T,i,j,nAt);continue;}if(tunHole(x0,z0)||castleHole(x0,z0)||hotelHole(x0,z0))continue;}  // (holes in front of the tunnel's mouths: js/v2tunnel.js; none in a fine tile)
      const a=b+j*(F+1)+i,c=a+F+1;
      if(access&&accessCell(T,access,a,c,x0,z0,s))continue;
      if(terrainArt&&fine&&trBankCell(T,a,c,x0,z0,s))continue;
      T.i.push(a,c,c+1,a,c+1,a+1);}}
  // a cell of the cliff over the castle's cave, in fine cells (js/v2castle.js: caveSkinH): its edges are the ground's
  // as the 5 m grid draws it, so it meets the cells round it; no faces between the mouth's roof and the way out
  function caveSkin(T,i,j,nAt){const M=16,s=S/M,b=T.p.length/3,kd=[],n00=nAt(i,j),n10=nAt(i+1,j),n01=nAt(i,j+1),n11=nAt(i+1,j+1),hv=[];
    for(let q=0;q<=M;q++)for(let p=0;p<=M;p++){const lx=-HALF+i*S+p*s,lz=-HALF+j*S+q*s,[h,k]=caveSkinH(ox+lx,oz+lz,v2Grid(hs,lx,lz));hv.push(h);kd.push(k);}
    const at=(p,q)=>hv[clamp(q,0,M)*(M+1)+clamp(p,0,M)];
    for(let q=0;q<=M;q++)for(let p=0;p<=M;p++){const h=at(p,q),k=kd[q*(M+1)+p],fx=p/M,fz=q/M;let n;
      if(k===1||k===3){const gx=(at(p+1,q)-at(p-1,q))/((Math.min(p+1,M)-Math.max(p-1,0))*s),gz=(at(p,q+1)-at(p,q-1))/((Math.min(q+1,M)-Math.max(q-1,0))*s),l=Math.hypot(gx,1,gz);n=[-gx/l,1/l,-gz/l];}
      else n=[0,1,2].map(c=>fz>fx?n00[c]+fz*(n01[c]-n00[c])+fx*(n11[c]-n01[c]):n00[c]+fx*(n10[c]-n00[c])+fz*(n11[c]-n10[c]));  // (as the grid's corners shade it)
      const x=-HALF+(i+fx)*S,z=-HALF+(j+fz)*S,w=0.85+0.15*Math.sin(x*2.3+z*1.7)*Math.sin(z*2.9-x*0.8);
      T.p.push(x,h,z);T.n.push(...n);const cl=v2Color(h,v2Dist(ox+x,oz+z),k===1||k===3?0:n[1]);T.c.push(...(k===1||k===3?cl.map(c=>c*w):cl));T.uv.push(0.02+_v2Rk[0],0.48);}
    const tri=(a,c,d)=>{const ks=[kd[a],kd[c],kd[d]];if(ks.includes(2)&&ks.includes(3))return;T.i.push(b+a,b+c,b+d);};
    for(let q=0;q<M;q++)for(let p=0;p<M;p++){const a=q*(M+1)+p,c=a+M+1;tri(a,c,c+1);tri(a,c+1,a+1);}}
  const Y=(lx,lz)=>v2Grid(hf,lx,lz);
  const wood=treeSites(ox,oz,r,hf,(x,z,s,g,pine)=>{
    const y=Y(x,z)-.15;
    if(detailed('vegetation')){
      const seed=hash2(ox+x,oz+z);
      if(seed%3===0&&v2Dist(ox+x,oz+z)<260)palmCrown(T,k.V,x,y,z,6.5*s,seed);
      else islandTree(T,k.V,x,y,z,s,pine,seed);
    }else if(pine)pineTree(T,x,y,z,s);else leafTree(T,x,y,z,s,g);
    solidUp(k,x,z,0.3*s,0.3*s,y+5.5*s,y);
  });
  // bushes: more in the woods (their own random numbers, so the tile's layout stays as it was; you walk through them)
  {const rb=rng(hash2(cx,cz)^0x51ed),nb=Math.round(5+22*clamp((wood-0.4)/0.3,0,1));
    for(let i=0;i<nb;i++){const x=(rb()-0.5)*78,z=(rb()-0.5)*78,s=0.7+rb()*0.8,g=pick(GREENS,rb);
      if(v2Dist(ox+x,oz+z)<52||!v2Open(ox+x,oz+z,2.4+1.6*s,1.5,2,2,0)||v2Steep(hf,x,z,ox,oz)>0.6)continue;
      if(access&&pathDistance(access,...v2Wrap(ox+x,oz+z))<2.65)continue;
      if(yards&&onStones(yards,...v2Wrap(ox+x,oz+z),1.52))continue;
      if(detailed('vegetation'))gardenBed(k.V,x,Y(x,z)-.1,z,s,hash2(ox+x,oz+z),false);
      else shrub(T,x,Y(x,z)-0.12,z,s,shade(g,0.92));}}
  V2_HOOK.draw&&V2_HOOK.draw(k,cx,cz);  // (the trail up Lone Peak: js/v2trail.js)
  rdDraw(k,cx,cz);  // the roads, junctions, lamps and the car hire lot (js/v2roads.js)
  twDraw(k,cx,cz);  // the harbour town's pavements and buildings (js/v2town.js)
  ckDraw(k,cx,cz);  // Coral Key's estates, its gate and the lamps along Coral Drive (js/v2coral.js)
  azDraw(k,cx,cz);cartStopDraw(k,cx,cz);wildDraw(k,cx,cz);  // (and inside the safari park: its paths, fences, water holes, lookouts, js/v2wild.js)  // Azure Isle's resorts, its helipad and the lamps along its roads (js/v2azure.js)
  sigDraw(k,cx,cz);  // traffic lights' poles and stop lines (js/v2lights.js)
  tunDraw(k,cx,cz);  // the Ridge Tunnel (js/v2tunnel.js)
  seaDraw(k,cx,cz,Y);seaShells(k,cx,cz);thingsDraw(k,cx,cz);beachDraw(k,cx,cz,Y);  // the reef, the wreck and the oysters (js/v2sea.js)
  if(coastArt)dressCoast(k);
  if(access)accessDraw(k,access);
  const grp=new THREE.Group();grp.position.set(ox,0,oz);
  evenLight(k.I);const mI=meshOf(k.I,k.I.roomMaterial||propMat,!k.I.roomMaterial),mGL=meshOf(k.GL,airGlassMat,false);if(mI)mI.receiveShadow=false;if(mGL)mGL.renderOrder=3;  // (the shops' insides: no shadows on them; their glass)
  const mU=meshOf(k.U,tunMat,false);if(mU)mU.receiveShadow=false;  // (underground: its own light baked in)
  const propLimit=finishFittings(k.P),plantLimit=finishFittings(k.V),stoneLimit=finishFittings(T);
  const mT=meshOf(T,terMat,true),mV=gardenMesh(k.V),mP=meshOf(k.P,propMat,true),mPL=poolMeshes(k.PL,k.PW,meshOf),meshes=[meshOf(k.B,facadeMat,true),mP,mT,meshOf(k.G,glowMat,false),mI,mGL,mU,mV,...mPL].filter(Boolean);  // (mPL: swimming pools' basins, js/pools.js)
  meshes.forEach(m=>{if(m!==mV&&m!==mI&&m.material!==propMat&&m!==mGL&&m!==mU&&!mPL.includes(m))m.layers.enable(REFL_LAYER);grp.add(m);});scene.add(grp);
  for(const m of [mP,mU])if(m)m.layers.enable(TRAFFIC_LAYER);
  if(k.P.shopMaterial)mP.material=k.P.shopMaterial;
  const ch={key,cx,cz,grp,meshes,boxes:k.boxes,parked:k.cars,signals:[],lamps:k.lamps,hlamps:k.hlamps,lanes:[],doors:[],raised:k.raised,rails:[],paved:[],glows:k.glows,
    type:'v2',peds:false,cover:null,coast:null,hwy:[],river:[],shoreRow:null,clutter:null,chimneys:null,stacks:null,ads:null,pitch:null,seats:k.seats,v2h:hs,v2f:hf,inner:mI};  // (inner: the shops' insides, drawn only near: updateShopFolk in js/v2shops.js)
  if(propLimit!==null||plantLimit!==null||stoneLimit!==null)ch.fittings=[[mP,propLimit],[mV,plantLimit],[mT,stoneLimit]].filter(([m,n])=>m&&n!==null);
  townBatch(ch,mP,k.P,propLimit);
  townBatch(ch,mV,k.V,plantLimit);
  townBatch(ch,mI,k.I);
  for(const c of k.cars)c.src=ch;
  ch.ao=new Float32Array(k.ao);AO.v++;
  chunks.set(key,ch);}
// The islands from afar: beyond the loaded tiles, each tile's ground in 20 m cells joins the far hills' mesh
// (terFarBlock, updateFarTerrain in js/terrain.js), out to V2_FAR blocks, so you see the other islands across the
// water; woods darker; a tile that's all sea has none (null)
// (V2_TALL: tiles seen from further still, out to V2_TALL_FAR blocks, so the mountain shows from every island and bridge)
const V2_TALL=[],V2_TALL_FAR=80;
{const M=MOUNT;for(let cx=Math.floor((M.x-M.RX)/CH);cx<=Math.floor((M.x+M.RX)/CH);cx++)for(let cz=Math.floor((M.z-M.RX)/CH);cz<=Math.floor((M.z+M.RX)/CH);cz++)
  if(Math.hypot(clamp(M.x,cx*CH,(cx+1)*CH)-M.x,clamp(M.z,cz*CH,(cz+1)*CH)-M.z)<M.RX)V2_TALL.push([cx,cz]);}
// V2_KEEP: tiles kept built, all of them, while you're within its r of its middle, however far the streaming reaches
// (updateStreaming in js/world.js; the far view leaves them out): the mountain's cliff and top (its fine tiles), so
// from the roads round it the rock is the real thing in the day's light, not half real and half the far view's plain
// shape. v2Keep(F, m): V2_KEEP if F is within reach (and m more), else null.
const V2_KEEP={x:MOUNT.x,z:MOUNT.z,r:700,tiles:V2_TALL.filter(([cx,cz])=>v2Fine(cx,cz)),keys:new Set()};V2_KEEP.tiles.forEach(([cx,cz])=>V2_KEEP.keys.add(cx+','+cz));
const v2Keep=(F,m=0)=>Math.hypot(F.x-V2_KEEP.x,F.z-V2_KEEP.z)<V2_KEEP.r+m?V2_KEEP:null;  // (m: a margin, so they aren't built and thrown away over and over at the edge)
const V2_FAR=24,V2_FAR_BUDGET={n:0,t:0};  // (V2_FAR_BUDGET: tiles worked out this frame and when it began: at most 2 ms of them a frame, the rest the next, so arriving doesn't stall)
function v2FarBlock(cx,cz){if(V2_FAR_BUDGET.n>0&&performance.now()-V2_FAR_BUDGET.t>2)return undefined;V2_FAR_BUDGET.n++;const N=4,S=CH/N,hs=[],p=[],n=[],c=[];let land=false;
  for(let j=0;j<=N+2;j++)for(let i=0;i<=N+2;i++)hs.push(v2H(cx*CH+(i-1)*S,cz*CH+(j-1)*S));const H=(i,j)=>hs[(j+1)*(N+3)+i+1];
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const x=cx*CH+i*S,z=cz*CH+j*S,h=H(i,j),gx=(H(i+1,j)-H(i-1,j))/(2*S),gz=(H(i,j+1)-H(i,j-1))/(2*S),l=Math.hypot(gx,1,gz),d=v2Dist(x,z);
    if(h>SEA_Y-0.3)land=true;p.push(x,h-(landscape||oceanArt?0.08:0.4),z);n.push(-gx/l,1/l,-gz/l);let col=v2Color(h,d,1/l,x,z);
    const wood=(landscape?0.14:1)*clamp((terVN(x/400+3.1,z/400+9.4)-0.45)/0.3,0,1)*clamp((d-55)/30,0,1)*(1-_v2Rk[0]);col=col.map((v,k)=>v*(1-0.55*wood)+[0.16,0.3,0.14][k]*0.55*wood);
    const fo=_v2Rk[0]<0.3?clamp(forestFar(x,z)*1.5,0,1)*0.8:0;if(fo>0)col=col.map((v,k)=>v*(1-fo)+[0.12,0.24,0.11][k]*fo);c.push(...col);}  // (Lone Peak's forest: canopy green, js/v2forest.js)
  if(!land)return null;
  // the grid's triangles, then what stands on it: trees in the woods (their own random numbers, about as many as the
  // tile itself grows, as plain crowns) and the buildings whose middle is in this tile (V2_HOOK.far: js/v2far.js)
  const I=[],w=new Array(p.length/3).fill(0);for(let v=0;v<N;v++)for(let u=0;u<N;u++){const a=v*(N+1)+u,b=a+N+1;I.push(a,b,b+1,a,b+1,a+1);}
  const F={p,n,c,i:I,w};
  if(landscape){
    w.fill(-1);
    // The cached outer ring includes adjacent road vertices across tile seams.
    F.roadHeight=(x,z)=>{
      const u=x/S-cx*N,v=z/S-cz*N,i=clamp(Math.floor(u),-1,N),j=clamp(Math.floor(v),-1,N);
      const a=u-i,b=v-j;
      return H(i,j)*(1-Math.max(a,b))+H(i+1,j+1)*Math.min(a,b)+
        (b>a?H(i,j+1)*(b-a):H(i+1,j)*(a-b));
    };
    const ground=[];ground.N=N;
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)ground.push(H(i,j));
    const ox=(cx+.5)*CH,oz=(cz+.5)*CH;
    treeSites(ox,oz,rng(hash2(cx,cz)),ground,(u,v,s,g,pine)=>{
      const x=ox+u,z=oz+v,seed=hash2(x,z);
      if(forestFar(x,z)>.15)return;
      horizonTree(F,x,v2Grid(ground,u,v)-.22,z,s,pine,seed,seed%3===0&&v2Dist(x,z)<260);
    });
  }else{const r=rng(hash2(cx,cz)^0x2f7a1),wood=clamp((terVN((cx+0.5)*CH/400+3.1,(cz+0.5)*CH/400+9.4)-0.45)/0.3,0,1),nt=Math.round(0.6+12*wood),nc=1+Math.round(2*wood+r());
    // (in clumps: a grove or two in the woods, a few together in the open)
    const cl=[];for(let q=0;q<nc;q++)cl.push([cx*CH+10+r()*(CH-20),cz*CH+10+r()*(CH-20),6+r()*8]);
    for(let k=0;k<nt;k++){const [gx0,gz0,sp]=cl[k%nc],x=gx0+(r()+r()-1)*sp,z=gz0+(r()+r()-1)*sp,s=0.8+r()*0.6,g=r(),a=r()*1.6;
      if(v2Dist(x,z)<55||!v2Open(x,z,RD_FLAT+2,2,3,3,1)||forestFar(x,z)>0.15)continue;
      const gi=clamp(Math.floor((x-cx*CH)/S),0,N-1),gj=clamp(Math.floor((z-cz*CH)/S),0,N-1),sl=Math.abs(H(gi+1,gj)-H(gi,gj))+Math.abs(H(gi,gj+1)-H(gi,gj));if(sl>S*0.9)continue;
      const fx=(x-cx*CH)/S-gi,fz=(z-cz*CH)/S-gj,gy=fz>fx?H(gi,gj)+fz*(H(gi,gj+1)-H(gi,gj))+fx*(H(gi+1,gj+1)-H(gi,gj+1)):H(gi,gj)+fx*(H(gi+1,gj)-H(gi,gj))+fz*(H(gi+1,gj+1)-H(gi+1,gj));
      v2FarTree(F,x,gy-0.7,z,s,g,a);}}  // (on the far ground as its 20 m grid draws it, which on a ridge is lower than the real ground)
  if(landscape&&coastArt)farCoast(F,cx,cz);
  if(landscape&&accessArt)accessFar(F,cx,cz);
  if(V2_HOOK.far)V2_HOOK.far(F,cx,cz);
  if(landscape)delete F.roadHeight;
  return F;}
// a plain tree for the far view (into a far block F): a round crown (a ball of 20 faces, shaded round) on a trunk
const V2_FT=[[0.27,0.47,0.19],[0.22,0.41,0.16],[0.3,0.51,0.21],[0.24,0.44,0.23]];
function v2FarTree(F,x,y,z,s,g,a){const c=V2_FT[Math.floor(g*V2_FT.length)],R=2.9*s,cy=y+4.8*s,ry=2.7*s,K=5;
  const at=(k,t)=>{const q=a+k*Math.PI*2/K,r=Math.cos(t)*R;return [x+Math.cos(q)*r,cy+Math.sin(t)*ry,z+Math.sin(q)*r];};
  const nrm=P=>{const dx=(P[0]-x)/R,dy=(P[1]-cy)/ry+0.35,dz=(P[2]-z)/R,l=Math.hypot(dx,dy,dz)||1;return [dx/l,dy/l,dz/l];};
  const tri=(A,B,C,col,n)=>{const b=F.p.length/3;for(const P of [A,B,C]){F.p.push(...P);F.n.push(...(n||nrm(P)));F.c.push(...col);F.w.push(0);}F.i.push(b,b+1,b+2);};
  const T=[Math.PI/2,0.5,-0.55,-Math.PI/2],lo=c.map(v=>v*0.9);
  for(let k=0;k<K;k++)for(let j=0;j<3;j++){const A=at(k,T[j]),B=at(k+1,T[j]),C=at(k+1,T[j+1]),D=at(k,T[j+1]),col=j===2?lo:c;
    if(j===0)tri(A,C,D,col);else if(j===2)tri(A,B,D,col);else{tri(A,B,C,col);tri(A,C,D,col);}}
  // (the trunk: two faces crossed, dark)
  const tc=[0.3,0.24,0.18],tw=0.35*s,yt=cy-ry*0.6;
  for(const [dx,dz] of [[tw,0],[0,tw]]){tri([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,yt,z+dz],tc,[dz/tw,0.3,-dx/tw]);tri([x-dx,y,z-dz],[x+dx,yt,z+dz],[x-dx,yt,z-dz],tc,[dz/tw,0.3,-dx/tw]);
    tri([x+dx,y,z+dz],[x-dx,y,z-dz],[x-dx,yt,z-dz],tc,[-dz/tw,0.3,dx/tw]);tri([x+dx,y,z+dz],[x-dx,yt,z-dz],[x+dx,yt,z+dz],tc,[-dz/tw,0.3,dx/tw]);}}
// how much rock there is at (lx, lz) of a tile, by the slope of its ground there and what the mountain says (0..1)
function v2Steep(hs,lx,lz,ox,oz){
  // Garden planning can visit a neighbouring tree site before its tile loads.
  const h=hs?(x,z)=>v2Grid(hs,x,z):(x,z)=>v2Drawn(ox+x,oz+z);
  const d=1.5,gx=(h(lx+d,lz)-h(lx-d,lz))/(2*d),gz=(h(lx,lz+d)-h(lx,lz-d))/(2*d);
  return v2Rock(1/Math.hypot(gx,1,gz),ox+lx,oz+lz)[0];}
// the height of a tile's ground mesh at (lx, lz) round its middle, on the same triangles it's drawn with (hs: a
// tile's heights, V2_N cells across, or hs.N in a tile of steep ground)
function v2Grid(hs,lx,lz){const N=hs.N||V2_N,S=CH/N,u=clamp((lx+HALF)/S,0,N-1e-6),v=clamp((lz+HALF)/S,0,N-1e-6),i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j,
    h=(a,b)=>hs[(j+b)*(N+1)+i+a];
  return fz>fx?h(0,0)+fz*(h(0,1)-h(0,0))+fx*(h(1,1)-h(0,1)):h(0,0)+fx*(h(1,0)-h(0,0))+fz*(h(1,1)-h(1,0));}
// the ground exactly as a tile's mesh draws it, whether or not that tile is built: its 5 m or 2.5 m grid's corners
// from v2H (a fine tile's odd edge points beside a 5 m tile on the line between their neighbours, as v2Chunk does),
// the same triangles. C: an optional Map to keep the corners in (for many points close together)
function v2Drawn(x,z,C){const cx=Math.floor(x/CH),cz=Math.floor(z/CH),fine=v2Fine(cx,cz),F=fine?V2_N*2:V2_N,s=CH/F,
    u=clamp((x-cx*CH)/s,0,F-1e-6),v=clamp((z-cz*CH)/s,0,F-1e-6),i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
  const raw=(a,b)=>{const px=cx*CH+a*s,pz=cz*CH+b*s;if(!C)return v2H(px,pz);const q=px+','+pz;let h=C.get(q);if(h===undefined)C.set(q,h=v2H(px,pz));return h;};
  const H=(a,b)=>{if(fine){if((b===0&&a%2&&!v2Fine(cx,cz-1))||(b===F&&a%2&&!v2Fine(cx,cz+1)))return (raw(a-1,b)+raw(a+1,b))/2;
      if((a===0&&b%2&&!v2Fine(cx-1,cz))||(a===F&&b%2&&!v2Fine(cx+1,cz)))return (raw(a,b-1)+raw(a,b+1))/2;}return raw(a,b);};
  const h00=H(i,j),h11=H(i+1,j+1);
  return fz>fx?h00+fz*(H(i,j+1)-h00)+fx*(h11-H(i,j+1)):h00+fx*(H(i+1,j)-h00)+fz*(h11-H(i+1,j));}
// groundY on the island: the ground mesh (worked out if its tile isn't built), and anything raised on it (its
// tiles', and structures': the ferry jetty)
// the bare ground as its mesh draws it (worked out if its tile isn't built)
function v2Land(x,z,cx,cz){const ch=chunks.get(cx+','+cz);return ch&&ch.v2f?v2Grid(ch.v2f,x-(cx+0.5)*CH,z-(cz+0.5)*CH):v2H(x,z);}
// the smooth ground a car tilts with: the mesh, a road's or the tunnel's surface; no kerbs, steps or floors
function v2Slope(x,z,y,cx,cz){let g=v2Land(x,z,cx,cz);const t=tunAt(x,z,y);if(t!==null)g=t;const rs=rdSurf(x,z,y);if(rs!==null&&rs>g)g=rs;const ts=V2_HOOK.surf?V2_HOOK.surf(x,z,y):null;if(ts!==null&&ts>g)g=ts;return g;}
function v2Ground(x,z,y,cx,cz){
  let g=v2Land(x,z,cx,cz);
  {const t=tunAt(x,z,y);if(t!==null)g=t;}  // (in the tunnel, or on the apron at a mouth: js/v2tunnel.js)
  {const rs=rdSurf(x,z,y);if(rs!==null&&rs>g)g=rs;}  // (on the asphalt: js/v2roads.js)
  {const ts=V2_HOOK.surf?V2_HOOK.surf(x,z,y):null;if(ts!==null&&ts>g)g=ts;}  // (on the footbridge up Lone Peak: js/v2trail.js)
  {const pv=twPave(x,z);if(pv!==null&&pv>g)g=pv;}  // (on a pavement: js/v2town.js)
  g=spaceFloor(x,z,y,g);  // (the floors of every place you go into: shops, the hotel, the castle, the lighthouse; js/v2space.js)
  {const lim=y===undefined?1.5:y+0.5;for(const s of raisedAt(x,z)){const h=surfH(s,x,z);if(h!==null&&h<=lim&&h>g)g=h;}}
  {const pf=poolFloor(x,z,g);if(pf!==null)g=pf;}  // (down in a swimming pool: js/pools.js)
  return g;}
// the big map: the island's outline, filled as land
function v2OnMap(g,ox,oz){g.fillStyle=BM_COL.land;for(const I of V2_ISLES){g.beginPath();I.seg.forEach(([x,z],i)=>i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz)));g.closePath();g.fill();}
  mountOnMap(g,ox,oz);forestOnMap(g,ox,oz);trailOnMap(g,ox,oz);rdOnMap(g,ox,oz);tunOnMap(g,ox,oz);twOnMap(g,ox,oz);hotelOnMap(g,ox,oz);castleOnMap(g,ox,oz);marinaOnMap(g,ox,oz);lightOnMap(g,ox,oz);ckOnMap(g,ox,oz);azOnMap(g,ox,oz);wildOnMap(g,ox,oz);  // its roads (js/v2roads.js) and the town's buildings (js/v2town.js)
  for(const I of V2_ISLES)bmLabel(g,I.name,bmX(I.label[0]+ox),bmZ(I.label[1]+oz),I===V2_ISLAND?16:13,'800','rgba(20,23,31,.6)');}
// the minimap: the island's land over its tiles' sea
// (only what's within MINI_R of the minimap's middle: the whole town is thousands of shapes)
const MINI_R=180;
function v2OnMini(mg,F){mg.fillStyle=MAP_COLS.country;for(const I of V2_ISLES){const [a,b,c,d]=I.box,m=MINI_R/CH;if(F.x/CH<a-m||F.x/CH>c+1+m||F.z/CH<b-m||F.z/CH>d+1+m)continue;mg.beginPath();I.seg.forEach(([x,z],i)=>i?mg.lineTo(x,z):mg.moveTo(x,z));mg.closePath();mg.fill();}mountOnMini(mg,F);forestOnMini(mg,F);trailOnMini(mg,F);rdOnMini(mg,F);tunOnMini(mg);twOnMini(mg,F);hotelOnMini(mg);castleOnMini(mg);marinaOnMini(mg);lightOnMini(mg);azOnMini(mg);wildOnMini(mg);cartOnMini(mg);safariOnMini(mg);}  // (and its roads: js/v2roads.js; the town: js/v2town.js)
// where the game starts while World v2 is being built (js/main.js): on foot at the car hire lot by Sunset Cay's
// jetty, your car in a free bay beside you (the lot's own hire cars take every other bay from its west end)
const V2_START={on:true,x:13734.4,z:-1728.5,h:0,car:[13734.4,-1736.5,0]};
// the HUD badge's name for the island (islandAt doesn't know it)
const v2Island=(cx,cz)=>v2Tile(cx,cz)?v2IsleAt((cx+0.5)*CH,(cz+0.5)*CH)[1]:null;  // (its tiles reach 2 blocks out to sea: the jetty's end is in them)
export {V2_CP,V2_SEG,V2_BOX,V2_ISLES,V2_CLUSTER,v2Smooth,v2Isle,inBox,v2DistI,v2IsleAt,_v2At,v2Tile,v2Wrap,v2Inside,
  V2_NEAR,v2Segs,v2Dist,v2H,v2Color,V2_N,v2Chunk,v2Grid,v2Ground,v2OnMap,v2OnMini,V2_ISLAND,v2Island,v2Hn,v2Hn0,treeSites,
  V2_RIDGE,v2Ridge,V2_CLIFF,v2Cliff,V2_KNOLL,v2Knoll,V2_START,V2_FAR,v2FarBlock,V2_FAR_BUDGET,MINI_R,v2Open,v2Land,
  v2Slope,V2_ROCK,_v2Rk,v2Rock,V2_FINE,v2Fine,v2Steep,V2_TALL,V2_TALL_FAR,V2_KEEP,v2Keep,v2Drawn,V2_HOOK,v2Lv,_v2F,
  v2FineAdd,V2_FT,v2FarTree};

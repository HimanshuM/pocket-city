/* ---------- chunks: the streamed world ---------- */
import * as THREE from 'three';
import {AWN,BLD,BRICK_COLS,B_PAL,CAR_COLS,CH,COAST_CZ,CONT_COLS,FAC_PAL,FAR_CZ,GLASS_COLS,GREENS,HALF,HOUSE_PAL,
  IND_COLS,LOT,NEW_WORLD,PALS,R,ROOF_PAL,TALL_PAL,clamp,hash2,pick,rng,setB_PAL,setFAC_PAL,setHOUSE_PAL,setROOF_PAL,
  setTALL_PAL,shade} from './util.js';
import {cityAt,coastAt,isCountry,isLand,islandAt} from './worldplan.js';
import {drawStreetSigns} from './streets.js';
import {REFL_LAYER,scene,TRAFFIC_LAYER} from './renderer.js';
import {facadeMat,glowMat,propMat} from './textures.js';
import {GB,swayed} from './geometry.js';
import {AO,BRK_REC,DEPOT_AT,GPT_SITE,HW_BLOCKS,LANE_W,ML_TB,QUAY_COVER,RIV_BLOCKS,RIV_MOUTHS,airGlassMat,airportAt,
  airportBlock,bldFront,bldTrim,blvdBlock,blvdSide,brkClose,brkEnd,brkOpen,brkStart,brkUnload,busStopNear,castleBlock,
  castleInner,castleNode,castleTouch,chimney,coastBlock,coastY,countryBlock,depotBlock,disposeCar,drawBusStops,
  drawHighways,drawPylons,estateBlock,fading,farDistrict,gcDraw,gcKeep,gcNear,gptAt,hwBillboard,hwGround,kerbX,
  laneDist,laneHouses,lanePlaza,makeCar,mlDraw,mlGround,mlLot,mlRail,mprDraw,mtDraw,mtKeep,mtnRailDraw,mtnStreamDraw,
  ncyPending,ntwPending,nwChunk,nwGround,nwLand,nwSlope,nwTile,oldTown,parkDrive,parkLife,parkwayAt,parkwayBlock,
  pickCarType,pitchGateMake,placeCar,poolFloor,poolMeshes,powerLines,propDepthMat,pwCover,quay,railCity,riverCity,
  riverCover,riverCurbs,riverGround,riverUnderMat,roadCovers,roofKit,seat,shore,signalHead,streetClutter,structRaised,
  suburbHomes,surfMark,terBlock,terH,terMat,terminusBlock,tkLamp,townCar,townHomes,townShops,trDoorFace,trStreetFaces,
  v2Chunk,v2Ground,v2Keep,v2Land,v2Slope,v2Tile,villageGreen,wallAd} from './index.js';  // (files loaded later: index.js runs every module in order)
// Hand-built blocks override the generator. Add your own: CUSTOM['x,z'] = k => { ... }
const CUSTOM={'0,0':townSquare};
const chunks=new Map();
// the height of a walkable surface at (x,z), or null if it isn't there: a flat area (y), or a flight of stairs (a
// smooth slope from its bottom edge b to its top t along x or z, raised half a step so your feet sit on the step
// edges). Indoor floors (js/interiors.js) and outdoor raised areas (ch.raised) both use these.
function surfH(f,x,z){
  if(x<f.x0||x>f.x1||z<f.z0||z>f.z1)return null;if(!f.ax)return f.y;
  const p=f.ax==='x'?x:z,u=clamp((p-f.b)/(f.t-f.b)+0.5/f.n,0,1);return f.y0+(f.y1-f.y0)*u;}
// the raised areas that might be under (x,z): its block's
function raisedAt(x,z){const cx=Math.floor(x/CH),cz=Math.floor(z/CH),a=chunks.get(cx+','+cz);
  const r=a?a.raised:[];
  const s=structRaised(x,z);return s.length?r.concat(s):r;}  // (the pier, the cruise terminals)
// raised (0.2) on blocks and pavements, 0 on roads; in a parkway, the grass also covers the removed streets (pwCover);
// plus raised areas (steps, platforms, stairs: ch.raised). y is the height of your feet: the highest surface at most
// a step above them counts, so you can walk under a platform as well as on it. Without y (cars, people, tyre marks)
// only low ones (up to 1.5 m, like steps) count. car: a car's height (y), which counts for highways (it drives up onto
// their bridges) but not for raised areas (it mustn't climb stairs).
// the smooth ground under a car, for its tilt and for telling a slope from a drop (drive(), js/player.js): the hills
// in the old world, the ground mesh and road surfaces on the islands (js/v2.js)
const slopeY=(x,z,y)=>{const cx=Math.floor(x/CH),cz=Math.floor(z/CH);return v2Tile(cx,cz)?v2Slope(x,z,y,cx,cz):nwTile(cx,cz)?nwSlope(x,z,y,cx,cz):terH(x,z);};
// the lowest the camera may be at a point out of doors: above the hills, and above the islands' ground
// Steep ground on foot (walk() in js/player.js). footSlope: the slope of the smooth ground under someone standing at
// (x, z, y) as [rise per metre east, per metre south], or null if they aren't standing on it (in the air, on a floor,
// steps, a deck, a kerb: g0 is groundY there if the caller has it). Each way it's the gentler of the slopes just
// before and just after the point (0 if they go opposite ways), so the lip of a drop or the foot of a wall isn't a
// slope: only ground that's steep on both sides counts. Above FOOT_SLOW (a rise of 0.62 a metre, about 32 degrees) a
// climb gets slower; above FOOT_MAX (1.19, about 50) there's no way up and you slide down, faster and faster (up to
// FOOT_SLIDE m/s), tumbling from FOOT_TUMBLE; landing faster than FOOT_FALL m/s (a drop of about 4 m) you tumble too.
const FOOT_SLOW=0.62,FOOT_MAX=1.19,FOOT_SLIDE=9,FOOT_TUMBLE=5.5,FOOT_FALL=13,_fs=[0,0];
// Ground steeper than FOOT_DROP (a rise of 2.75 a metre, about 70 degrees) can't hold anyone: on it you're pushed off it
// at FOOT_OFF m/s and fall free (walk(), fallSlide in js/reactions.js). Sliding is measured along the slope, so on a
// near-vertical face it crept outward a few centimetres a second and down at a walking pace, tumbling and sliding again
// all the way down (2026-12-14: a minute down a 286 m face).
const FOOT_DROP=2.75,FOOT_OFF=2.5;
function footSlope(x,z,y,g0){const h=slopeY(x,z,y);if(Math.abs((g0===undefined?groundY(x,z,y):g0)-h)>0.12||Math.abs(y-h)>0.6)return null;
  const e=0.7,mm=(a,b)=>a*b<=0?0:Math.abs(a)<Math.abs(b)?a:b;
  _fs[0]=mm(slopeY(x+e,z,y)-h,h-slopeY(x-e,z,y))/e;_fs[1]=mm(slopeY(x,z+e,y)-h,h-slopeY(x,z-e,y))/e;return _fs;}
const camFloor=(x,z)=>{const cx=Math.floor(x/CH),cz=Math.floor(z/CH);return v2Tile(cx,cz)?v2Land(x,z,cx,cz)+1:nwTile(cx,cz)?nwLand(x,z,cx,cz)+1:terH(x,z)+1.3;};
const groundY=(x,z,y,car)=>{const cx=Math.floor(x/CH),cz=Math.floor(z/CH),lx=x-cx*CH-HALF,lz=z-cz*CH-HALF,quay=cz===FAR_CZ&&lz>-27&&isQuayCell(cx);
  if(v2Tile(cx,cz))return v2Ground(x,z,y,cx,cz);  // the new island (js/v2.js)
  if(nwTile(cx,cz))return nwGround(x,z,y,cx,cz);  // the new world's islands (js/nwland.js)
  if(!quay&&!isLand(cx,cz)){let g=coastY(x,z);const lim=y===undefined?1.5:y+0.5;for(const s of structRaised(x,z)){const h=surfH(s,x,z);if(h!==null&&h<=lim&&h>g)g=h;}
    if(HW_BLOCKS.has(cx+','+cz)){const h=hwGround(x,z,lim);if(h!==null&&h>g)g=h;}return g;}  // the coast and the sea (and the Goldcrest Bridge: js/estate.js) (and the pier: js/pier.js)
  const c=quay?QUAY_COVER:pwCover(cx,cz);  // (Port Amber's quay: paved right across)
  let g=c?(lx>c[0]&&lx<c[1]&&lz>c[2]&&lz<c[3]?0.2:0):(Math.abs(lx)<LOT&&Math.abs(lz)<LOT)?0.2:0;
  const th=terH(x,z);if(th>0)g=0.2+th;  // the hills in the open countryside (js/terrain.js)
  if(RIV_BLOCKS.has(cx+','+cz)){const h=riverGround(x,z);if(h!==null)g=h;}  // down a river's bank (js/river.js)
  if(ML_TB.has(cx+','+cz)){const h=mlGround(x,z);if(h!==null&&!(th>6&&(y===undefined||y>h+4)))g=h;}  // a main line's bed (js/mltrack.js; in a tunnel only if you're down in it: js/mountains.js)
  const lim=y===undefined?1.5:y+0.5;
  if(HW_BLOCKS.has(cx+','+cz)){const h=hwGround(x,z,lim);if(h!==null&&h>g)g=h;}  // a highway's surface, embankment or bridge (js/highway.js)
  if(car)return Math.max(g,groundY(x,z));
  for(const s of raisedAt(x,z)){const h=surfH(s,x,z);if(h!==null&&h<=lim&&h>g)g=h;}
  {const pf=poolFloor(x,z,g);if(pf!==null)g=pf;}  // (down in a swimming pool: js/pools.js)
  return g;};
// outdoors, like intBlocked indoors: the side of a flight of stairs, or the edge of a raised area too high to step
// onto but too low to walk under, blocks you
function outBlocked(x,z,y){for(const s of raisedAt(x,z)){const h=surfH(s,x,z);if(h!==null&&h>y+0.5&&(s.ax?s.y0<y+0.5:h<y+2))return true;}return false;}
// a raised area you walk up onto (a step, a platform): its top is at y. Walking lifts you onto it; cars should be
// kept off with something solid (bollards), since they'd only climb it too
function raised(k,lx,lz,hx,hz,y){k.raised.push({x0:k.ox+lx-hx,z0:k.oz+lz-hz,x1:k.ox+lx+hx,z1:k.oz+lz+hz,y});}
// outdoor stairs (drawn as solid steps down to y0) along x or z: across from c0 to c1, rising from b (y0) to t (y1)
function stairsOut(k,ax,c0,c1,b,t,y0,y1,col){const n=Math.max(2,Math.round((y1-y0)/0.19)),{P}=k;
  for(let i=0;i<n;i++){const p0=b+(t-b)*i/n,p1=b+(t-b)*(i+1)/n,m=(p0+p1)/2,l=Math.abs(p1-p0),h=(y1-y0)*(i+1)/n,c=(c0+c1)/2,w=Math.abs(c1-c0),cl=i&1?col:shade(col,0.94);
    if(ax==='x')P.box(m,y0,c,l,h,w,cl);else P.box(c,y0,m,w,h,l,cl);}
  k.raised.push(ax==='x'?{x0:k.ox+Math.min(b,t),x1:k.ox+Math.max(b,t),z0:k.oz+Math.min(c0,c1),z1:k.oz+Math.max(c0,c1),ax,b:k.ox+b,t:k.ox+t,y0,y1,n}
    :{x0:k.ox+Math.min(c0,c1),x1:k.ox+Math.max(c0,c1),z0:k.oz+Math.min(b,t),z1:k.oz+Math.max(b,t),ax,b:k.oz+b,t:k.oz+t,y0,y1,n});}
// something solid that's up off the ground (a railing on a platform): it only blocks things at its height
function solidUp(k,lx,lz,hx,hz,top,bottom){if(k.keep&&!k.keep(lx-hx,lz-hz,lx+hx,lz+hz,top))return;k.boxes.push([k.ox+lx-hx,k.oz+lz-hz,k.ox+lx+hx,k.oz+lz+hz,top,bottom]);}
// a short post that stops cars but not people (put them about 1.5 m apart)
function bollard(k,lx,lz){brkOpen();k.P.cyl(lx,0.2,lz,0.14,0.8,0x6b6f7a,8,0.13,{top:false});k.P.blob(lx,0.88,lz,0.26,0.26,0.26,0x6b6f7a,{seg:8,rings:4});k.P.cyl(lx,0.78,lz,0.155,0.08,0x3e444c,8);solid(k,lx,lz,0.14,0.14,1.1);brkClose('bollard');}
function solid(k,lx,lz,hx,hz,h){if(k.keep&&!k.keep(lx-hx,lz-hz,lx+hx,lz+hz,h))return;k.boxes.push([k.ox+lx-hx,k.oz+lz-hz,k.ox+lx+hx,k.oz+lz+hz,h]);}
function tree(k,lx,lz,s=1){const g=pick(GREENS,k.r);leafTree(k.P,lx,0.2,lz,s,g);solid(k,lx,lz,0.3*s,0.3*s,5*s);}
// a number 0..1 from a position: lets a tree turn its crown its own way without using the block's random numbers
// (more r() calls would change the city's layout)
function posRand(x,z,n=0){const h=Math.sin(x*91.7+z*47.3+n*13.1)*43758.5453;return h-Math.floor(h);}
// a broadleaf tree about 5 m tall at s = 1, its foot at (x, y, z) on builder P: a tapered trunk and a lumpy crown of
// three blobs, darker underneath
function leafTree(P,x,y,z,s,g){swayed(y,5.2*s,0.1*s,()=>leafTree0(P,x,y,z,s,g));}
function leafTree0(P,x,y,z,s,g){
  const a=posRand(x,z)*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
  P.cyl(x,y,z,0.24*s,2.6*s,0x6b4a2f,6,0.14*s,{top:false});
  P.blob(x,y+1.9*s,z,3*s,2.5*s,3*s,g,{lump:0.12});
  P.blob(x+c*0.7*s,y+3*s,z+sn*0.7*s,2*s,1.9*s,2*s,shade(g,1.12),{seg:7,rings:4,lump:0.12});
  P.blob(x-c*0.8*s,y+2.4*s,z-sn*0.8*s,1.7*s,1.5*s,1.7*s,shade(g,0.95),{seg:7,rings:4,lump:0.1});
  // (two small boughs sticking out, so the outline isn't three balls)
  P.blob(x-sn*1.15*s,y+2.1*s,z+c*1.15*s,1.25*s,1.05*s,1.25*s,shade(g,1.04),{seg:6,rings:3,lump:0.14});
  P.blob(x+sn*0.95*s+c*0.5*s,y+3.5*s,z-c*0.95*s+sn*0.5*s,1.15*s,1*s,1.15*s,shade(g,1.16),{seg:6,rings:3,lump:0.14});}
// a bush about a metre high at s = 1: two lumpy blobs (leaves like a tree's crown: it's made inside swayed)
function shrub(P,x,y,z,s,g){const a=posRand(x,z,3)*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
  swayed(y,1.3*s,0.035*s,()=>{P.blob(x,y,z,1.5*s,1.05*s,1.4*s,g,{seg:7,rings:4,lump:0.2,dark:0.7});
    P.blob(x+c*0.45*s,y+0.4*s,z+sn*0.45*s,0.95*s,0.8*s,0.95*s,shade(g,1.12),{seg:6,rings:3,lump:0.18});});}
// a pine about 6.5 m tall at s = 1: a thin trunk and three cones
function pineTree(P,x,y,z,s){swayed(y,6.5*s,0.07*s,()=>pineTree0(P,x,y,z,s));}
function pineTree0(P,x,y,z,s){
  P.cyl(x,y,z,0.2*s,2.2*s,0x5e4128,5,0.12*s,{top:false});
  for(let t=0;t<3;t++)P.cyl(x,y+(1.3+t*1.5)*s,z,(1.65-t*0.4)*s,(2.6-t*0.3)*s,shade(0x3f6e3a,0.9+t*0.08),7,0,{bot:true,s0:0.8});}
// a street lamp: a base, a tapering round pole and a flat shade with the lamp glowing under it (its light and halo
// are at 6.15: js/nightlights.js)
function lamp(k,lx,lz){brkOpen();k.lamps.push(k.ox+lx,k.oz+lz);const P=k.P,D=0x3e444c;
  if(k.town){tkLamp(P,k.G,lx,lz,k.ox+lx,k.oz+lz);solid(k,lx,lz,0.2,0.2,6.5);brkClose('lamp');return;}  // (a town's: an old lantern on an iron column, js/townkit.js)
  P.cyl(lx,0.2,lz,0.2,0.5,D,8,0.15);P.cyl(lx,0.7,lz,0.12,5.55,D,8,0.08,{top:false});
  P.cyl(lx,6.2,lz,0.48,0.3,D,10,0.12,{bot:true});k.G.blob(lx,6.02,lz,0.68,0.3,0.68,0xffffff,{seg:10,rings:4,dark:1});
  solid(k,lx,lz,0.2,0.2,6.5);brkClose('lamp');}  // (it can be knocked down: js/breakables.js)
// a door into an interior (js/interiors.js): (lx,lz) on the wall, (ox,oz) pointing out; you stand 0.9 m outside it.
// floors: how many storeys the building has (a two-storey house gets stairs and an upstairs)
function door(k,lx,lz,ox,oz,kind,floors=1){const x=k.ox+lx,z=k.oz+lz,seed=hash2(Math.round(x*10),Math.round(z*10)),d={x:x+ox*0.9,z:z+oz*0.9,ox,oz,kind,floors,seed};
  if(kind==='shop')d.shop=shopKind(seed);if(!k.keep||k.keep(lx-0.5,lz-0.5,lx+0.5,lz+0.5,9,true))k.doors.push(d);return d;}  // (no door under the metro: its building isn't there)
// shops: what each one sells is fixed by its door's position, so the shopfront outside always matches the inside;
// the colour of its awning and sign (and its dot on the minimap) shows the kind
const SHOP_KINDS=['grocery','cafe','clothes'],SHOP_COLS={grocery:0x3f9e57,cafe:0x9a5f38,clothes:0xd9579a};
const shopKind=seed=>SHOP_KINDS[seed%3];
// a shop's sign: a lit panel in the shop's colour on a dark frame, on the wall at (lx,lz) facing (ox,oz), along the wall w wide
function shopSign(k,lx,lz,ox,oz,w,y,col){const ax=ox!==0,at=(t,d)=>[lx+ox*d+(ax?0:t),lz+oz*d+(ax?t:0)];
  k.P.box(lx+ox*0.06,y-0.08,lz+oz*0.06,ax?0.1:w+0.2,0.8,ax?w+0.2:0.1,0x24272d);k.G.box(lx+ox*0.13,y,lz+oz*0.13,ax?0.06:w,0.64,ax?w:0.06,col);
  const n=Math.max(3,Math.floor(w/0.55)),lw=w*0.7/n;  // pale blocky 'lettering' across it
  for(let i=0;i<n;i++){const [x,z]=at((i-(n-1)/2)*w*0.75/n,0.17),hh=0.26+((i*7)%3)*0.04;k.G.box(x,y+0.32-hh/2,z,ax?0.03:lw,hh,ax?lw:0.03,0xfff6ea);}}
// a shop's striped awning over the front: a slanted-looking stack (a top sheet and a deep valance of stripes)
function shopAwning(k,lx,lz,ox,oz,len,y,col){const ax=ox!==0,P=k.P,n=Math.max(4,Math.round(len/0.9)),sw=len/n;
  P.box(lx+ox*0.75,y,lz+oz*0.75,ax?1.5:len,0.14,ax?len:1.5,shade(col,0.9));P.box(lx+ox*0.4,y+0.14,lz+oz*0.4,ax?0.8:len,0.14,ax?len:0.8,shade(col,0.9));
  for(let i=0;i<n;i++){const t=-len/2+sw*(i+0.5),c=i&1?0xf4f1ea:col;P.box(lx+ox*1.52+(ax?0:t),y-0.5,lz+oz*1.52+(ax?t:0),ax?0.06:sw,0.64,ax?sw:0.06,c);}}
// a tower's entrance: a glass door with a canopy on the side facing the nearest street; offices in tall towers,
// shops or flats in the others
// (fs, bcol: the wall's style and colour, for a ground floor of its own: bldFront in js/fronts.js; without them, the plain door and shopfront below)
function towerDoor(k,px,pz,w,d,floors,fs,bcol){
  const ax=Math.abs(px)>=Math.abs(pz),s=Math.sign(ax?px:pz)||1,ox=ax?s:0,oz=ax?0:s,lx=px+ox*w/2,lz=pz+oz*d/2,kind=floors>9?'office':k.r()<0.5?'shop':'apartment';
  const {P}=k,fw=ax?d:w,q=(t,y,depth,len,h,col)=>P.box(lx+ox*depth+(ax?0:t),y,lz+oz*depth+(ax?t:0),ax?0.1:len,h,ax?len:0.1,col);
  if(fs){const dr=door(k,lx,lz,ox,oz,kind);bldFront(k,px,pz,w,d,floors,fs,bcol,dr);return dr;}
  P.box(lx+ox*0.05,0.2,lz+oz*0.05,ax?0.1:2.2,2.6,ax?2.2:0.1,0x2b3340);  // the glass door
  const dr=door(k,lx,lz,ox,oz,kind);
  if(kind!=='shop'){P.box(lx+ox*0.8,2.9,lz+oz*0.8,ax?1.6:3,0.15,ax?3:1.6,0x3e444c);return dr;}  // offices and flats: a plain canopy
  // a shopfront: big windows either side of the door, an awning in the shop's colour with a white edge, a lit sign
  const col=SHOP_COLS[dr.shop],ww=Math.min(4.5,fw/2-1.7),aw=Math.min(fw-1,12);
  // (the windows are lit: dark glass by day, warm light at night)
  if(ww>0.8)for(const t of [-1,1]){const c=t*(1.5+ww/2);k.G.box(lx+ox*0.06+(ax?0:c),0.7,lz+oz*0.06+(ax?c:0),ax?0.1:ww,2,ax?ww:0.1,0xe8d9b8);q(c,0.55,0.12,ww+0.2,0.15,0x3e444c);}
  shopAwning(k,lx,lz,ox,oz,aw,2.95,col);shopSign(k,lx,lz,ox,oz,Math.min(fw*0.5,5),3.45,col);
  return dr;}
// an office tower's roof, reached by the lifts in its lobby: a low wall round the edge, a lift house in one corner
// (doors facing +z, a lamp, a red warning light), roof machinery in the opposite corner. dr.roof keeps it in world
// coordinates for walking up there (player.deck), like Pocket Tower's DECK: the floor height, what you bump into,
// where the lift lets you out and where you press E to go down. (px,pz,w,d: the top level's middle and size; y: its top)
function officeRoof(k,dr,px,pz,w,d,y){
  const {P,G}=k,X=k.ox,Z=k.oz,hw=w/2,hd=d/2,b=(x,z,hx,hz,h)=>[X+x-hx,Z+z-hz,X+x+hx,Z+z+hz,y+h];
  for(const s of [-1,1]){P.box(px,y,pz+s*(hd-0.15),w,1.1,0.3,0xa8a49a);P.box(px+s*(hw-0.15),y,pz,0.3,1.1,d,0xa8a49a);}
  const lx=px-hw+1.9,lz=pz-hd+1.9,mx=px+hw-1.8,mz=pz+hd-1.8;
  P.box(lx,y,lz,2.6,3,2.6,0x8a8f99);P.box(lx,y+3,lz,2.9,0.2,2.9,0x6b6f7a);P.box(lx,y,lz+1.32,1.4,2.3,0.06,0xb8bdc4);P.box(lx,y,lz+1.36,0.03,2.3,0.03,0x6b6f7a);
  G.box(lx,y+2.55,lz+1.36,0.5,0.18,0.06,0xffffff);G.box(lx+1,y+3.2,lz-1,0.4,0.4,0.4,0xff3030);
  P.box(mx,y,mz,2.2,1.3,2.2,0x9aa1aa);P.box(mx,y+1.3,mz,1.2,0.15,1.2,0x6b6f7a);
  // small lamps on short posts along the wall, about every 5 m, lighting the roof at night (see updateNightLights)
  const lamps=[],ring=[];for(const [ax,a0,a1,o] of [[1,-hw,hw,-hd],[1,-hw,hw,hd],[0,-hd,hd,-hw],[0,-hd,hd,hw]]){const n=Math.max(1,Math.round((a1-a0)/5));
    for(let i=0;i<=n;i++){const t=a0+(a1-a0)*i/n,x=ax?t:o,z=ax?o:t;if(ring.some(([a,c])=>Math.abs(a-x)<1&&Math.abs(c-z)<1))continue;ring.push([x,z]);}}
  for(const [x,z] of ring){const ix=px+x-Math.sign(x)*0.3,iz=pz+z-Math.sign(z)*0.3;if(Math.abs(ix-lx)<2&&Math.abs(iz-lz)<2)continue;
    P.box(ix,y+1.1,iz,0.08,0.4,0.08,0x3e444c);G.box(ix,y+1.5,iz,0.24,0.16,0.24,0xffffff);lamps.push([X+ix,y+1.6,Z+iz]);}
  dr.roof={x:X+px,z:Z+pz,y,lamps,spawn:[X+lx,Z+lz+2.4],lift:[X+lx,Z+lz+1.9],
    boxes:[b(px,pz+hd-0.15,hw,0.15,1.1),b(px,pz-hd+0.15,hw,0.15,1.1),b(px+hw-0.15,pz,0.15,hd,1.1),b(px-hw+0.15,pz,0.15,hd,1.1),b(lx,lz,1.3,1.3,3.2),b(mx,mz,1.1,1.1,1.45)]};
}
// a bench: three wooden slats on two pairs of slanting metal legs
function bench(k,x,z,alongX){const P=k.P,at=(u,v)=>alongX?[x+u,z+v]:[x+v,z+u];
  for(const v of [-0.22,0,0.22]){const [a,b]=at(0,v);P.box(a,0.6,b,alongX?2.4:0.18,0.07,alongX?0.18:2.4,0x8a5a3a);}
  for(const u of [-0.95,0.95])for(const v of [-1,1]){const [a,b]=at(u,v*0.28),[c,d]=at(u,v*0.12);P.tube(a,0.2,b,c,0.6,d,0.035,0.035,0x3e444c,5);}
  {const [a,b]=at(-1.05,0),[c,d]=at(1.05,0);seat(k,k.ox+a,k.oz+b,k.ox+c,k.oz+d,0.67,alongX?0:1,alongX?1:0,true);}}  // (you can sit on it either way: js/seats.js)
// a pond: an oval of water in a sandy rim
function pond(P,x,z,sx,sz){P.blob(x,0.14,z,sx,0.24,sz,0xb9ad93,{seg:18,rings:3,dark:1});P.blob(x,0.19,z,sx-1.2,0.22,sz-1.2,0x4aa3cf,{seg:18,rings:3,dark:1});}
function city(k,dt){
  const {B,P,r}=k,nx=r()<0.5?2:3,nz=r()<0.5?2:3,gap=2.5,pw=(BLD*2-(nx-1)*gap)/nx,pd=(BLD*2-(nz-1)*gap)/nz;
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const px=-BLD+pw/2+i*(pw+gap),pz=-BLD+pd/2+j*(pd+gap),roll=r();
    if(roll<0.08){P.box(px,0.2,pz,pw,0.06,pd,0x7cb860);tree(k,px,pz);continue;}
    if(roll<0.15){P.box(px,0.2,pz,pw,0.03,pd,0x55585f);for(let s=-1;s<=1;s+=2)P.box(px+s*pw*0.2,0.23,pz,0.15,0.01,pd*0.8,0xe8e8e8);continue;}
    const w=pw-0.5-r()*2.5,d=pd-0.5-r()*2.5,floors=Math.max(2,Math.round((2+r()*5)*dt*(0.55+r()*0.9))),h=floors*3.5;
    // towers are mostly glass or art deco; shorter buildings mix brick, classic, ribbon windows and deco
    const fs=pick(floors>12?TALL_PAL:FAC_PAL,r);  // (the city's own mix: Port Amber is plaster, no brick; Kingsford mostly brick)
    const col=fs==='glass'?pick(GLASS_COLS,r):fs==='brick'?pick(BRICK_COLS,r):pick(B_PAL,r);
    B.box(px,0.2,pz,w,h,d,col,fs);P.box(px,0.2+h,pz,w+0.3,0.45,d+0.3,shade(col,0.82));solid(k,px,pz,w/2,d/2,h+0.65);const dr=towerDoor(k,px,pz,w,d,floors,fs,col);
    let top=h+0.65,rw=w,rd=d,tier=null;
    if(floors>9&&r()<0.65){const w2=w*(0.45+r()*0.25),d2=d*(0.45+r()*0.25),f2=Math.max(2,Math.round(floors*(0.25+r()*0.35)));
      B.box(px,top,pz,w2,f2*3.5,d2,shade(col,1.06),fs);top+=f2*3.5;tier=[w2,d2,top];P.box(px,top,pz,w2+0.3,0.4,d2+0.3,shade(col,0.82));top+=0.4;k.boxes[k.boxes.length-1][4]=top;rw=w2;rd=d2;}
    if(r()<0.55){const ax=px+(r()-0.5)*w*0.3,az=pz+(r()-0.5)*d*0.3,a=1.5+r()*2,c=1.5+r()*2;if(dr.kind!=='office')P.box(ax,top,az,a,1.1,c,0x9aa1aa);}
    if(dr.kind==='office')officeRoof(k,dr,px,pz,rw,rd,top);  // offices: a roof you can go up to
    else roofKit(k,px,pz,rw,rd,top,floors,fs);  // air-con, tanks, dishes, masts (js/details.js)
    const ad=wallAd(k,px,pz,w,d,h,fs,districtAt(Math.floor(k.ox/CH),Math.floor(k.oz/CH))==='downtown');  // an advert on a side wall (js/details.js)
    const front=trDoorFace(px,pz);bldTrim(k,px,pz,w,d,0.2,floors,fs,col,{kind:dr.kind,front,faces:trStreetFaces(px,pz,w,d,front),ad,tier,f0:dr.kind==='shop'?2:1});  // ledges and balconies (js/trim.js)
  }
  for(const t of [-21,-7,7,21]){ if(r()<0.5)tree(k,33,t,0.8); if(r()<0.5)tree(k,-33,t,0.8); if(r()<0.5)tree(k,t,33,0.8); if(r()<0.5)tree(k,t,-33,0.8); }
}
function park(k){
  const {P,r}=k;
  P.box(0,0.2,0,LOT*2-2,0.08,LOT*2-2,0x74b55c);
  P.box(0,0.28,0,3.2,0.02,LOT*2-2,0xdccfae);P.box(0,0.28,0,LOT*2-2,0.02,3.2,0xdccfae);
  const qx=r()<0.5?-1:1,qz=r()<0.5?-1:1,wx=qx*16,wz=qz*16;
  pond(P,wx,wz,17,12);k.ponds=[[wx,wz,17,12]];  // (picnics and games keep off it: js/parklife.js)
  for(let n=0;n<18;n++){const x=(r()*2-1)*28,z=(r()*2-1)*28;
    if(Math.abs(x)<4||Math.abs(z)<4||(Math.abs(x-wx)<10&&Math.abs(z-wz)<7.5))continue; tree(k,x,z,0.8+r()*0.5);}
  bench(k,3,10,false);bench(k,-3,-12,false);bench(k,10,3,true);bench(k,-14,-3,true);
}
function townSquare(k){
  const {B,P}=k;
  P.box(0,0.2,0,62,0.05,62,0xd9cdb6);P.box(0,0.22,0,24,0.05,24,0xc9b593);
  // the fountain: a round basin, a column with an upper bowl and a spout
  P.cyl(0,0.25,0,5,0.6,0xcfc7b8,24);P.cyl(0,0.25,0,4.4,0.64,0x4fb0d9,24);
  P.cyl(0,0.85,0,0.7,2.75,0xcfc7b8,10,0.45,{top:false});P.tube(0,3.55,0,0,3.95,0,0.5,1.7,0xcfc7b8,14,{bot:true});P.cyl(0,3.6,0,1.55,0.4,0x4fb0d9,14);
  P.cyl(0,3.95,0,0.16,0.55,0xcfc7b8,8,0.1);P.blob(0,4.42,0,0.36,0.3,0.36,0xcfc7b8,{seg:8,rings:4});
  solid(k,0,0,5,5,4);
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2+Math.PI/8;tree(k,Math.cos(a)*17,Math.sin(a)*17,1.1);}
  bench(k,0,9,true);bench(k,0,-9,true);bench(k,9,0,false);bench(k,-9,0,false);
  const cafe=[0xf0c987,0xd99a6c,0xc9d6df,0xe6b8a2];let n=0;
  for(const sx of [-1,1])for(const sz of [-1,1]){const x=sx*23,z=sz*23;
    B.box(x,0.2,z,12,7,12,cafe[n],'brick');P.box(x,7.2,z,12.4,0.5,12.4,shade(cafe[n],0.8));solid(k,x,z,6,6,7.7);
    P.box(x-sx*6.6,3.3,z,1.2,0.18,9,AWN[n]);P.box(x,3.3,z-sz*6.6,9,0.18,1.2,AWN[n]);n++;}
}
// how tall a city block's buildings are (its city's recipe): towers near Pocket City's centre; Port Amber stays low
const cityHt=(ox,oz)=>{const C=cityAt(Math.floor(ox/CH),Math.floor(oz/CH));return C?C.ht(Math.hypot(ox-C.c[0]*CH,oz-C.c[1]*CH)):1;};
/* districts: the map is split into irregular regions of roughly 4x4 blocks, each with its own kind of block */
const DCELL=4;
// Port Amber's quay row: a coast block with land only to the south
const isQuayCell=cx=>{const c=coastAt(cx,FAR_CZ);return !!c&&c.sides===4&&!c.corners;};
// a town's middle: the blocks round its green
const townCore=(cx,cz)=>{const C=cityAt(cx,cz);return !!C&&C.town&&Math.max(Math.abs(cx-Math.floor(C.c[0])),Math.abs(cz-Math.floor(C.c[1])))===1;};
function districtAt(cx,cz){
  if(!isLand(cx,cz)){const c=coastAt(cx,cz);if(!c)return 'sea';  // (js/worldplan.js)
    if(cz===COAST_CZ&&c.sides===1&&!c.corners)return 'shore';  // Pocket City's seafront
    return cz===FAR_CZ&&isQuayCell(cx)?'quay':'coast';}
  if(isCountry(cx,cz))return 'country';  // outside the cities (js/country.js)
  if(castleInner(cx,cz))return 'castle';  // Rivermeet Castle's grounds (js/castle.js)
  const C=cityAt(cx,cz);
  if(C.estate)return 'estate';  // Goldcrest Island (js/estate.js)
  if(C.id==='amber')return farDistrict(cx,cz);  // Port Amber (js/port.js)
  if(Math.hypot(cx+0.5-C.c[0],cz+0.5-C.c[1])<C.down)return 'downtown';
  if(C.town&&cx===Math.floor(C.c[0])&&cz===Math.floor(C.c[1]))return 'green';  // a town's village green (js/country.js)
  const [mr,mi]=C.mix||[0.45,0.25];
  const gx=Math.floor(cx/DCELL),gz=Math.floor(cz/DCELL);let best=1e9,type='city';
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){  // nearest random centre point wins
    const r=rng(hash2(gx+i+7777,gz+j-7777)),px=(gx+i+r())*DCELL,pz=(gz+j+r())*DCELL,roll=r(),d=Math.hypot(px-cx-0.5,pz-cz-0.5);
    if(d<best){best=d;type=roll<mr?'residential':roll<mr+mi?'industrial':'city';}}
  if(type==='industrial'&&Math.hypot(cx-C.c[0],cz-C.c[1])<5)type='city';  // keep factories away from the centre
  return type;
}
function residential(k){
  const {B,P,r}=k,pw=20;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const px=i*pw,pz=j*pw;
    if(!i&&!j){  // shared garden with a pool in the middle of the block
      P.box(0,0.2,0,pw-0.8,0.06,pw-0.8,0x6aab4f);pond(P,0,0,8,5);
      for(const sx of [-1,1])for(const sz of [-1,1])tree(k,sx*6.5,sz*6.5,0.9+r()*0.3);
      continue;}
    // each house faces its nearest street. In plot coordinates a points toward the street and b sideways.
    const fx=j?0:i,fz=j,ax=!!fz,at=(a,b)=>[px+fx*a+(ax?b:0),pz+fz*a+(ax?0:b)],dims=(la,ld)=>ax?[la,ld]:[ld,la];
    const pbox=(a,y,b,la,h,ld,col)=>{const [x,z]=at(a,b),[sx,sz]=dims(la,ld);P.box(x,y,z,sx,h,sz,col);return [x,z,sx,sz];};
    P.box(px,0.2,pz,pw-0.8,0.06,pw-0.8,pick(GREENS,r));
    const w=8+r()*3,d=7+r()*2,h=(r()<0.55?2:1)*3.5,rh=2+r()*1.2,col=pick(HOUSE_PAL,r),[hx,hz]=at(-2,0),[sx,sz]=dims(w,d);
    B.box(hx,0.2,hz,sx,h,sz,col,'house');P.roof(hx,0.2+h,hz,sx+0.8,rh,sz+0.8,pick(ROOF_PAL,r),ax,col);solid(k,hx,hz,sx/2,sz/2,0.2+h+rh);chimney(k,hx,hz,sx,sz,h,rh,ax);
    pbox(d/2-1.95,0.2,0,1.2,2.3,0.12,0x6b4a2f);door(k,...at(d/2-2,0),fx,fz,'house',h>4?2:1);  // front door
    const db=(r()<0.5?-1:1)*(w/2+1.8),front=d/2-2;
    pbox(3.8,0.2,db,3,0.08,11.6,0x8e8a84);  // driveway
    pbox((front+9.6)/2,0.2,0,1.2,0.08,9.6-front,0xcfc7b8);  // front path
    // low white fence along the street, with gaps for the path and the driveway
    let b0=-9.6;
    for(const [g0,g1] of [[-0.9,0.9],[db-1.7,db+1.7]].sort((p,q)=>p[0]-q[0]).concat([[9.6,9.6]])){
      if(g0-b0>0.3){const [x,z,fsx,fsz]=pbox(9.4,0.2,(b0+g0)/2,g0-b0,0.9,0.12,0xf4f1ea);solid(k,x,z,fsx/2,fsz/2,1.1);}b0=g1;}
    for(const s of [-1,1])if(r()<0.6)tree(k,...at(-8.2,s*7.5),0.8+r()*0.3);
    if(r()<0.25){const [x,z]=at(4.5,db),c=k.town?townCar(r):makeCar(pick(CAR_COLS,r),pickCarType(r));placeCar(c,k.ox+x,k.oz+z,Math.atan2(fx,fz));k.cars.push(c);}
  }
  for(const t of [-21,-7,7,21]){ if(r()<0.7)tree(k,33,t,0.8); if(r()<0.7)tree(k,-33,t,0.8); if(r()<0.7)tree(k,t,33,0.8); if(r()<0.7)tree(k,t,-33,0.8); }
}
function fence(k,x,z,len,alongX){  // posts and rails; solid, so you go in through the gates
  const {P}=k,n=Math.max(1,Math.round(len/2.5));
  for(let i=0;i<=n;i++){const t=-len/2+i*len/n;P.box(alongX?x+t:x,0.2,alongX?z:z+t,0.12,2.2,0.12,0x6f757c);}
  for(const y of [0.4,1.3,2.2])P.box(x,0.2+y-0.03,z,alongX?len:0.06,0.06,alongX?0.06:len,0x8a9098);
  solid(k,x,z,alongX?len/2:0.1,alongX?0.1:len/2,2.4);
}
function industrial(k){
  const {B,P,r}=k;
  P.box(0,0.2,0,60,0.04,60,0x63666d);  // asphalt yard
  for(const s of [-1,1])for(const half of [-1,1]){fence(k,half*17.75,s*30.5,25.5,true);fence(k,s*30.5,half*17.75,25.5,false);}
  // warehouse along one side, with an office at one end and roller doors facing the yard
  const sx=r()<0.5?-1:1,ww=26+r()*6,wd=36+r()*10,wh=7+r()*4,col=pick(IND_COLS,r);
  const wx=sx*(28-ww/2),wz=(r()-0.5)*(48-wd)+4,az=wz-wd/2-4,aw=Math.min(ww-4,12);
  P.box(wx,0.2,wz,ww,wh,wd,col);P.box(wx,0.2+wh*0.55,wz,ww+0.08,0.5,wd+0.08,shade(col,0.8));P.box(wx,0.2+wh,wz,ww+0.2,0.35,wd+0.2,shade(col,0.75));
  solid(k,wx,wz,ww/2,wd/2,wh+0.55);
  for(let n=0;n<3;n++)P.box(wx+(r()-0.5)*ww*0.6,0.55+wh,wz+(r()-0.5)*wd*0.7,2,1,2,0x9aa1aa);
  const doors=Math.floor(wd/9);
  for(let n=0;n<doors;n++)P.box(wx-sx*(ww/2+0.06),0.2,wz-wd/2+(n+0.5)*wd/doors,0.12,4.4,4.2,0x50565e);
  B.box(wx,0.2,az,aw,7,8,0xd9d4c7,'ribbon');P.box(wx,7.2,az,aw+0.3,0.4,8.3,0x9a958a);solid(k,wx,az,aw/2,4,7.6);
  if(r()<0.5){const x=wx+sx*(ww/2-3),z=wz+wd/2-3,H=16+r()*8;  // chimney with red bands
    P.box(x,0.2,z,1.8,H,1.8,0xb8b2a8);P.box(x,H-2.8,z,1.9,1.2,1.9,0xc0392b);P.box(x,H-6,z,1.9,1.2,1.9,0xc0392b);solid(k,x,z,0.9,0.9,H+0.2);(k.stacks=k.stacks||[]).push(k.ox+x,H+0.4,k.oz+z);}  // (it smokes: js/details.js)
  // shipping containers stacked 1-3 high on the other side
  for(let c=0;c<4;c++)for(let row=0;row<7;row++){if(r()<0.2)continue;
    const x=-sx*(26.5-c*3.1),z=-21+row*7,n=1+(r()*3|0);
    for(let s=0;s<n;s++)P.box(x,0.2+s*2.6,z,2.44,2.6,6.1,pick(CONT_COLS,r));solid(k,x,z,1.22,3.05,0.2+n*2.6);}
  if(r()<0.7){const zs=r()<0.5?-1:1;  // two silos
    for(const z of [zs*21,zs*15.5]){const x=-sx*11;
      P.box(x,0.2,z,4.5,10,4.5,0xd5d8dc);for(const y of [3,6.5])P.box(x,0.2+y,z,4.6,0.35,4.6,0xaab0b7);P.box(x,10.2,z,3,0.6,3,0xaab0b7);solid(k,x,z,2.25,2.25,10.8);}}
}
function meshOf(gb,mat,cast){if(!gb.i.length)return null;if(mat===propMat)surfMark(gb);const m=new THREE.Mesh(gb.build(),mat);m.castShadow=cast;m.receiveShadow=true;if((mat===propMat||mat===terMat)&&cast)m.customDepthMaterial=propDepthMat;return m;}  // (props: trees sway, their shadows too: js/clouds.js)
function makeChunk(cx,cz){
  if(v2Tile(cx,cz))return v2Chunk(cx,cz);  // the new island's tiles (js/v2.js)
  if(nwTile(cx,cz))return nwChunk(cx,cz);  // the new world's islands (js/nwland.js)
  const key=cx+','+cz,r=rng(hash2(cx,cz)),ox=(cx+0.5)*CH,oz=(cz+0.5)*CH;
  const k={B:new GB(),P:new GB(),T:new GB(),G:new GB(),GL:new GB(),I:new GB(),PL:new GB(),PW:new GB(),boxes:[],cars:[],signals:[],lamps:[],lanes:[],doors:[],raised:[],hlamps:[],rails:[],paved:[],glows:[],hwy:[],river:[],W:new GB(),ox,oz,r,type:'city',ao:[]},P=k.P;k.B.ao=k.P.ao=k.ao;brkStart(k);  // (recording what can be knocked down: js/breakables.js)  // (k.ao: footprints for the contact darkening, js/contact.js)
  {const C=cityAt(cx,cz),I=islandAt(cx,cz),pl=PALS[C?C.pal:I&&I.pal||'std'];setHOUSE_PAL(pl.house);setROOF_PAL(pl.roof);setB_PAL(pl.b);setFAC_PAL(pl.fac);setTALL_PAL(pl.tall);k.town=!!(C&&C.town);}  // the city's (or island's) colours
  {const gk=gcKeep(k,cx,cz);if(gk){k.keep=gk;for(const g of [k.B,k.P,k.G,k.I,k.GL,k.T])g.keep=gk;}}  // nothing tall under the Goldcrest Bridge (js/estate.js)
  {const mk=mtKeep(k,key);if(mk){k.keep=mk;k.B.keep=(x0,z0,x1,z1,t)=>mk(x0,z0,x1,z1,t,true);for(const g of [k.P,k.G,k.I,k.GL,k.T])g.keep=mk;}}  // nothing tall under the metro's curves (js/metro.js)
  const custom=NEW_WORLD?null:CUSTOM[key],dist=districtAt(cx,cz),land=isLand(cx,cz),coast=!custom&&!land,yd=!custom&&(airportAt(cx,cz)||gptAt(cx,cz)),pw=!custom&&!coast&&!yd&&parkwayAt(cx,cz),es=!custom&&land&&dist==='estate',bv=!custom&&land&&!yd&&!pw&&!!blvdSide(cx,cz),cty=!custom&&!yd&&dist==='country',rl=!custom&&land&&!yd&&!cty&&mlRail(cx,cz),dp=!custom&&!!(DEPOT_AT.get(key)||{}).big;  // (rl: a main line runs through: js/mltrack.js; dp: a two-block bus depot)
  if(cty){const [x0,x1,z0,z1]=k.cover=pwCover(cx,cz);if(RIV_BLOCKS.has(key))riverCover(k,x0,x1,z0,z1,undefined,mlRail(cx,cz)?1:2);else if(mlRail(cx,cz))mlLot(k,cx,cz,0x7fb35f,false);else if(!terBlock(cx,cz))P.box((x0+x1)/2,0,(z0+z1)/2,x1-x0,0.2,z1-z0,0x7fb35f);}  // countryside: grass right over the missing streets (round a river: js/river.js)
  else if(!coast&&!pw&&!yd&&RIV_BLOCKS.has(key)){const c=castleTouch(cx,cz)?k.cover=pwCover(cx,cz):undefined;riverCover(k,...(c||[-LOT,LOT,-LOT,LOT]),0xb9b2a5,rl?1:2);riverCurbs(k,c);}  // a river through a city block (js/river.js)
  else if(rl)mlLot(k,cx,cz);  // round a main line (js/mltrack.js)
  else if(!coast&&castleInner(cx,cz))k.cover=pwCover(cx,cz);  // Rivermeet Castle's grounds (js/castle.js)
  else if(dp){const [x0,x1,z0,z1]=k.cover=pwCover(cx,cz);P.box((x0+x1)/2,0,(z0+z1)/2,x1-x0,0.2,z1-z0,0xb9b2a5);}  // a city's bus depot, two blocks with the street between them paved over (its kerbs: js/depots.js)
  else if(!coast&&!pw&&!yd&&!es&&!bv){  // the raised lot and its curbs (Goldcrest's are smaller: js/estate.js)
    P.box(0,0,0,LOT*2,0.2,LOT*2,0xb9b2a5);
    P.box(0,0,LOT-0.15,LOT*2,0.24,0.3,0x8f897e);P.box(0,0,-LOT+0.15,LOT*2,0.24,0.3,0x8f897e);
    P.box(LOT-0.15,0,0,0.3,0.24,LOT*2,0x8f897e);P.box(-LOT+0.15,0,0,0.3,0.24,LOT*2,0x8f897e);}
  if(custom){k.type='custom';custom(k);}
  else if(coast){if(dist==='shore')shore(k,cx);else if(dist==='quay')quay(k,cx);else if(dist==='coast')coastBlock(k,cx,cz,coastAt(cx,cz));else k.type='sea';}  // (js/coast.js, js/port.js)
  else if(yd)(yd===GPT_SITE?terminusBlock:airportBlock)(k);  // Grand Pocket Terminus (js/terminus.js) or an airport (js/airport.js)
  else if(cty)countryBlock(k,cx,cz);  // fields, woods and farms (js/country.js)
  else if(land&&RIV_BLOCKS.has(key))riverCity(k,cx,cz);  // a river through the city (js/river.js)
  else if(rl)railCity(k,cx,cz);  // a main line through the city (js/mltrack.js)
  else if(castleInner(cx,cz))castleBlock(k,cx,cz);  // Rivermeet Castle (js/castle.js)
  else if(DEPOT_AT.has(key))depotBlock(k,DEPOT_AT.get(key));  // a bus depot (js/depots.js)

  else if(es)estateBlock(k,cx,cz);
  else if(bv)blvdBlock(k,cx,cz);  // 34 East, the boulevard (js/boulevard.js)  // Goldcrest Island's mansions (js/estate.js)
  else if(dist==='green'){k.type='custom';villageGreen(k);}
  else if(pw)parkwayBlock(k,cx,cz,pw);  // part of a parkway (js/parkway.js)
  else if(dist==='oldtown'&&r()>0.08){k.type='oldtown';oldTown(k);}
  else if(townCore(cx,cz)){k.type='city';townShops(k,cityAt(cx,cz));}  // a town's high street, round its green (js/townkit.js)
  else if(dist!=='industrial'&&r()<(dist==='residential'?0.1:0.13)*((cityAt(cx,cz)||{}).parks||1)){k.type='park';if(r()<0.5)parkDrive(k);else park(k);}
  else if(dist!=='industrial'&&cityAt(cx,cz).town){k.type='residential';townHomes(k,cityAt(cx,cz));}  // a town's streets of cottages and terraces (js/townkit.js)
  else if(dist==='residential'){k.type='residential';if(r()<0.35)laneHouses(k);else suburbHomes(k,cityAt(cx,cz));}  // some get a curvy lane (js/lanes.js)
  else if(dist==='industrial'){k.type='industrial';industrial(k);}
  else{const ht=cityHt(ox,oz);if(r()<0.18)lanePlaza(k,ht);else city(k,ht);}  // some city blocks are plazas with a lane
  if(k.type==='park')parkLife(k);  // picnics and a kickabout (js/parklife.js)
  drawBusStops(k,cx,cz);  // (js/bus.js)
  mtnStreamDraw(k,key);  // a mountain stream down to a river's source (js/mountains.js)
  if(ML_TB.has(key))mlDraw(k,cx,cz);  // a main line's track, crossings and stations (js/mltrack.js)
  mtnRailDraw(k,cx,cz);  // a line's tunnels through the mountains (js/mountains.js)
  mprDraw(k,cx,cz);  // the pass road over the mountains (js/mountains.js)
  if(cty)drawHighways(k,cx,cz);
  if(cty)powerLines(k,cx,cz);
  drawPylons(k,key);  // the pylons across the hills (js/details.js)  // poles and wires along the country roads (js/details.js)
  if(cty&&HW_BLOCKS.has(key)&&!RIV_BLOCKS.has(key)&&!mlRail(cx,cz)&&!terBlock(cx,cz))hwBillboard(k,cx,cz);  // (js/details.js)  // a winding road between the cities (js/highway.js)
  if(!coast&&!pw&&!yd&&!cty&&!es)for(const sx of [-1,1])for(const sz of [-1,1]){if(castleNode(cx+(sx>0?1:0),cz+(sz>0?1:0)))continue;brkOpen();lamp(k,sx*(kerbX(cx,cz,sx)-1.2),sz*(LOT-1.2));signalHead(k,cx,cz,sx,sz);brkClose('post');}  // (the boulevard's kerb is further back: js/boulevard.js)
  if(!coast&&!pw&&!yd&&!cty&&!es){brkOpen();drawStreetSigns(k,cx,cz);const sg=brkClose(null);if(BRK_REC)BRK_REC.signs=sg;}
  if(!custom&&!coast&&!pw&&!yd&&!cty&&!es&&!bv&&!rl&&!RIV_BLOCKS.has(key)&&!castleTouch(cx,cz)&&!castleInner(cx,cz)&&!DEPOT_AT.has(key)&&dist!=='green'){streetClutter(k,cx,cz,dist);roadCovers(k,cx,cz);}  // hydrants, bins, post boxes... (js/details.js)  // the street name signs at a city's junctions (js/streets.js)
  if(k.keep){k.keep=null;for(const g of [k.B,k.P,k.G,k.I,k.GL,k.T])g.keep=null;}
  mtDraw(k,key);  // the metro's viaduct (js/metro.js)
  gcDraw(k,cx,cz);  // the Goldcrest Bridge (js/estate.js)
  const grp=new THREE.Group();grp.position.set(ox,0,oz);
  k.I.indoor=true;  // (insides: plain grain, no wear, js/surface.js)
  const gl=meshOf(k.GL,airGlassMat,false),ins=meshOf(k.I,propMat,true);if(gl)gl.renderOrder=3;if(ins)ins.receiveShadow=false;  // (the airport's glass, and its insides: no shadows on them, so they're bright like a skylit hall)
  const mP=meshOf(P,propMat,true),mG=meshOf(k.G,glowMat,false),meshes=[meshOf(k.B,facadeMat,true),mP,meshOf(k.T,terMat,true),mG,gl,ins,meshOf(k.W,riverUnderMat,false),...poolMeshes(k.PL,k.PW,meshOf)].filter(Boolean);  // (k.W: the water under a river's bridges)
  if(mP)mP.layers.enable(TRAFFIC_LAYER);
  meshes.forEach(m=>{if(m.material===facadeMat||m.material===glowMat||m.material===terMat)m.layers.enable(REFL_LAYER);grp.add(m);});scene.add(grp);  // (buildings, lights and hills are seen by the reflection snapshot, js/renderer.js; props are too small to be worth drawing again)
  const ch={key,cx,cz,grp,meshes,boxes:k.boxes,parked:[],signals:k.signals,lamps:k.lamps,hlamps:k.hlamps,lanes:k.lanes,doors:k.doors,raised:k.raised,rails:k.rails,paved:k.paved,glows:k.glows,type:k.type,peds:!coast&&!pw&&!yd&&!cty&&!es&&!rl&&!dp&&!RIV_BLOCKS.has(key)&&!castleTouch(cx,cz),cover:k.cover,coast:k.coast,hwy:k.hwy,river:k.river,shoreRow:dist==='shore'&&!RIV_MOUTHS.has(key)?'pc':dist==='quay'?'pa':null};
  for(const c of k.cars){c.src=ch;ch.parked.push(c);}
  if(!custom&&!coast&&!pw&&!yd&&!cty&&!es&&!rl&&!dp&&!RIV_BLOCKS.has(key)&&!castleTouch(cx,cz)) for(const [sx,sz,dx,dz] of [[1,0,0,1],[-1,0,0,-1],[0,1,-1,0],[0,-1,1,0]]){
    if(r()>0.4)continue;const al=(r()-0.5)*(CH-30),c=k.town?townCar(r):makeCar(pick(CAR_COLS,r),pickCarType(r)),x=ox+sx*(kerbX(cx,cz,sx)+1)+(sx?0:al),z=oz+sz*35+(sz?0:al);
    if(k.lanes.some(l=>laneDist(x,z,l)<LANE_W/2+3.5)||busStopNear(x,z,12)||gcNear(x,z)){disposeCar(c);continue;}  // don't park across a lane's mouth, or at a bus stop
    placeCar(c,x,z,Math.atan2(-dx,-dz));c.src=ch;ch.parked.push(c);}
  ch.clutter=k.clutter||null;ch.chimneys=k.chimneys||null;ch.stacks=k.stacks||null;ch.ads=k.ads||null;ch.pitch=k.pitch||null;  // (street clutter, chimney smoke: js/details.js)
  ch.seats=k.seats||[];  // (benches you can sit on: js/seats.js)
  pitchGateMake(k,ch);  // a park pitch's gate (js/parklife.js)
  ch.ao=new Float32Array(k.ao);AO.v++;
  brkEnd(ch,mP,mG);  // (js/breakables.js)
  chunks.set(key,ch);
}
// is every block within the draw distance of F built?
function streamReady(F){const pcx=Math.floor(F.x/CH),pcz=Math.floor(F.z/CH);
  for(let i=-R;i<=R;i++)for(let j=-R;j<=R;j++)if(!chunks.has((pcx+i)+','+(pcz+j)))return false;return !ntwPending(F)&&!ncyPending(F);}  // (and the towns' buildings: js/nwtown.js; a city's streets: js/nwcity.js)
function unloadChunk(ch){brkUnload(ch);scene.remove(ch.grp);ch.meshes.forEach(m=>m.geometry.dispose());ch.parked.forEach(disposeCar);chunks.delete(ch.key);AO.v++;}
// blocks are built nearest first, as many as fit in a few milliseconds a frame (at least one, at most three), so a
// heavy block doesn't stall a frame on top of another; while the screen is faded out after a jump (fadeSwap in
// js/interiors.js waits for streamReady) it builds as many as it can
function updateStreaming(F){
  const pcx=Math.floor(F.x/CH),pcz=Math.floor(F.z/CH),t0=performance.now(),budget=fading?60:5;let made=0;
  outer:for(let rr=0;rr<=R;rr++)for(let i=-rr;i<=rr;i++)for(let j=-rr;j<=rr;j++){
    if(Math.max(Math.abs(i),Math.abs(j))!==rr)continue;
    if(!chunks.has((pcx+i)+','+(pcz+j))){makeChunk(pcx+i,pcz+j);made++;if(performance.now()-t0>budget||(!fading&&made>=3))break outer;}}
  // (and tiles kept built as one while you're within reach of them, however far they are: the mountain's rock, js/v2.js)
  const keep=v2Keep(F),hold=keep||v2Keep(F,80);
  if(keep)for(const [cx,cz] of keep.tiles){if(performance.now()-t0>budget||(!fading&&made>=3))break;if(!chunks.has(cx+','+cz)){makeChunk(cx,cz);made++;}}
  for(const ch of chunks.values())if(Math.max(Math.abs(ch.cx-pcx),Math.abs(ch.cz-pcz))>R+1&&!(hold&&hold.keys.has(ch.key)))unloadChunk(ch);
}
export {FOOT_DROP,FOOT_OFF,FOOT_SLOW,FOOT_MAX,FOOT_SLIDE,FOOT_TUMBLE,FOOT_FALL,footSlope,CUSTOM,chunks,surfH,raisedAt,groundY,outBlocked,
  raised,stairsOut,solidUp,bollard,solid,tree,posRand,leafTree,leafTree0,shrub,pineTree,pineTree0,lamp,door,SHOP_KINDS,
  SHOP_COLS,shopKind,shopSign,shopAwning,towerDoor,officeRoof,bench,pond,city,park,townSquare,cityHt,DCELL,isQuayCell,
  districtAt,residential,fence,industrial,meshOf,makeChunk,streamReady,unloadChunk,updateStreaming,townCore,slopeY,
  camFloor,_fs};

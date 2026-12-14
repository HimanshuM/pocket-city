/* ---------- the world plan: islands in a sea that wraps round (docs/world-plan.md) ---------- */
import {NEW_WORLD} from './util.js';
import {HIGHWAYS,HW_NOGO,mtnNoRoad,roadOpen} from './index.js';  // (files loaded later: index.js runs every module in order)
// The world is a grid of islands with sea all round each. It wraps both ways: WORLD_CW x WORLD_CH blocks, then it
// repeats. The seams (WRAP_X0, WRAP_Z0) run through the middle of a sea, so nothing is ever near them.
// An island is a union of rectangles of blocks (land) minus some others (cut, for bays): [cx0, cz0, cx1, cz1],
// inclusive (label: where the big map writes its name). Its coast is the ring of sea blocks touching it (coastAt): a shore block has the island's road along
// each edge that touches land. Keep bays at least 2 blocks wide, so no shore block has land on opposite sides.
// (the new world, NEW_WORLD: 64 x 48 km, its seams through open sea at least 1.5 km from land; docs/new-world-build.md)
const WORLD_CW=NEW_WORLD?800:500,WORLD_CH=NEW_WORLD?600:380,WRAP_X0=NEW_WORLD?-175:-128,WRAP_Z0=NEW_WORLD?-517:-165;
const wrapCX=cx=>((cx-WRAP_X0)%WORLD_CW+WORLD_CW)%WORLD_CW+WRAP_X0;
const wrapCZ=cz=>((cz-WRAP_Z0)%WORLD_CH+WORLD_CH)%WORLD_CH+WRAP_Z0;
const ISLANDS=[
  // Pocket City's island: Pocket City on its straight south coast (the shore row COAST_CZ), headlands and bays elsewhere
  {id:'pc',name:'Pocket Island',label:[-55,-70],
   land:[[-95,-144,104,3],[-70,-147,-56,-145],[40,-146,52,-145],[105,-112,110,-96],[105,-30,108,-20],[-101,-88,-96,-78],[-99,-130,-96,-122]],
   cut:[[10,-144,24,-139],[-40,-144,-34,-141],[99,-64,104,-52],[-95,-34,-91,-24],[96,-140,104,-132]]},
  // Port Amber's island: Port Amber on its straight north coast (its quay row FAR_CZ)
  {id:'pa',name:'Amber Island',label:[-50,130],pal:'warm',
   land:[[-100,45,99,194],[100,120,106,134],[-30,195,-14,197],[-106,90,-101,102],[60,195,70,196],[100,60,103,66]],
   cut:[[94,80,99,92],[40,188,56,194],[-100,150,-95,162],[-100,180,-92,194]]},
  // Goldcrest Island: mansions for the rich, off Pocket City's south-east (inside its east edge, x 40), two blocks of
  // water off the seafront, joined to the city by the Goldcrest Bridge down street 34 (js/estate.js)
  {id:'gc',name:'Goldcrest Island',label:[33,15],pal:'rich',
   land:[[29,8,39,16],[31,17,37,18],[27,10,28,14],[40,11,40,13]],
   cut:[[29,15,30,16]]},
];
const inRect=(r,cx,cz)=>cx>=r[0]&&cx<=r[2]&&cz>=r[1]&&cz<=r[3];
// the island block (cx, cz) is on, or null for the sea
function islandAt(cx,cz){cx=wrapCX(cx);cz=wrapCZ(cz);
  for(const I of ISLANDS)if(I.land.some(r=>inRect(r,cx,cz))&&!I.cut.some(r=>inRect(r,cx,cz)))return I;return null;}
const _landCache=new Map();
const isLand=(cx,cz)=>{const key=wrapCX(cx)*1024+wrapCZ(cz);let v=_landCache.get(key);if(v===undefined){v=!!islandAt(cx,cz);_landCache.set(key,v);}return v;};
// a sea block next to land: which of its edges touch land (sides: 1 north, 2 east, 4 south, 8 west) and which of
// its corners touch land with neither edge beside it doing so (corners: 1 north-west, 2 north-east, 4 south-east,
// 8 south-west: the outside corner of a headland). null on land and in open sea.
const _coastCache=new Map();
function coastAt(cx,cz){
  const key=wrapCX(cx)*1024+wrapCZ(cz);if(_coastCache.has(key))return _coastCache.get(key);
  let c=null;
  if(!isLand(cx,cz)){
    const sides=(isLand(cx,cz-1)?1:0)|(isLand(cx+1,cz)?2:0)|(isLand(cx,cz+1)?4:0)|(isLand(cx-1,cz)?8:0);
    const corners=(!(sides&9)&&isLand(cx-1,cz-1)?1:0)|(!(sides&3)&&isLand(cx+1,cz-1)?2:0)|(!(sides&6)&&isLand(cx+1,cz+1)?4:0)|(!(sides&12)&&isLand(cx-1,cz+1)?8:0);
    if(sides||corners)c={sides,corners};}
  _coastCache.set(key,c);return c;}
// is the street leaving junction node (nx, nz) in direction d along an island (land on at least one side of it)?
function roadLand(node,d){const [nx,nz]=node,[dx,dz]=d;
  return dx?isLand(dx>0?nx:nx-1,nz-1)||isLand(dx>0?nx:nx-1,nz):isLand(nx-1,dz>0?nz:nz-1)||isLand(nx,dz>0?nz:nz-1);}
// no land within n blocks of (cx, cz)'s block edge (used to keep parkways away from the coast)
function landAround(cx,cz,n){for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)if(!isLand(cx+i,cz+j))return false;return true;}
// The cities on the islands (rectangles of blocks, like the islands). Everything else on an island is countryside
// (js/country.js): fields, woods and farms, crossed only by the roads that join the towns and cities (ROADS,
// setupRoads) and the road round the coast.
// Each city has a recipe: its middle c (in blocks), how far downtown reaches from it (down, blocks), how tall its
// city blocks are at a distance d metres from the middle (ht: a multiplier on the usual height), and its palette
// (pal: PALS in js/util.js, the colours and facade styles its generators pick from); optional: mix (the shares of
// residential and industrial regions) and parks (how much more often than usual a block is a park).
const CITIES=[
  {id:'pocket',name:'Pocket City',rects:[[-20,-30,40,3]],c:[0,0],down:2.6,ht:d=>1+3.2*Math.exp(-d/240),pal:'std'},
  {id:'amber',name:'Port Amber',rects:[[-20,45,25,75]],c:[0.5,47.5],down:0,ht:d=>0.9+0.5*Math.exp(-d/300),pal:'warm'},
  // Kingsford: an old northern city of brick and sandstone with slate roofs, round the north-south railway
  // Goldcrest: the whole of Goldcrest Island, all estates (estate: districtAt 'estate', wide streets, no lights: js/estate.js)
  {id:'goldcrest',name:'Goldcrest',estate:true,rects:[[29,8,39,16],[31,17,37,18],[27,10,28,14],[40,11,40,13]],c:[33.5,12.5],down:0,ht:()=>0.5,pal:'rich'},
  {id:'kings',name:'Kingsford',rects:[[-14,-112,28,-84]],c:[7.5,-97.5],down:2.2,ht:d=>1+2*Math.exp(-d/200),pal:'north'},
  // small towns round stations between the cities (town: no traffic lights; a village green in the middle block;
  // mix: the share of residential and industrial blocks, the rest low city blocks: shops and flats)
  {id:'ashby',name:'Ashby',town:true,rects:[[6,-49,12,-43]],c:[7.5,-45.5],down:0,ht:()=>0.45,pal:'std',mix:[0.75,0]},
  {id:'fernley',name:'Fernley',town:true,rects:[[5,-70,11,-64]],c:[7.5,-66.5],down:0,ht:()=>0.4,pal:'north',mix:[0.7,0]},
  // North Cape: a seaside town at the north-south line's end, on the west shore of the bay beside the terminus
  {id:'ncape',name:'North Cape',town:true,rects:[[3,-144,9,-138]],c:[5.5,-141.5],down:0,ht:()=>0.4,pal:'north',mix:[0.75,0]},
  // Linden, the west coast: a leafy garden city, mostly low and mid-rise, pastel houses with green-grey roofs; it takes
  // in the headland west of it (for its port, later)
  {id:'linden',name:'Linden',rects:[[-95,-87,-57,-58],[-101,-88,-96,-78]],c:[-79.5,-72.5],down:1.8,ht:d=>0.9+1.2*Math.exp(-d/220),pal:'garden',mix:[0.6,0.05],parks:2.6},
  // Brightwater, the east, near the coast: modern, white and glass, a cluster of tall towers in the middle
  {id:'bright',name:'Brightwater',rects:[[60,-90,98,-58]],c:[79.5,-73.5],down:3,ht:d=>1+3.6*Math.exp(-d/220),pal:'modern'},
  // towns round country crossroads (node nx, nz: on countryLineX / countryLineZ, so country roads lead in from four ways)
  ...[['oakham','Oakham',-42,-18,'std'],['saltby','Saltby',-77,-25,'warm'],['cobham','Cobham',-21,-46,'std'],['millbrook','Millbrook',-35,-81,'garden'],
    ['thornbury','Thornbury',-56,-109,'north'],['ravenscar','Ravenscar',-84,-130,'north'],['elmstead','Elmstead',63,-18,'std'],['seabrook','Seabrook',91,-25,'warm'],
    ['dunmore','Dunmore',49,-46,'garden'],['hollins','Hollins',42,-109,'north'],['hartley','Hartley',28,-130,'north'],['northwick','Northwick',77,-123,'modern']]
    .map(([id,name,nx,nz,pal])=>({id,name,town:true,rects:[[nx-3,nz-3,nx+2,nz+2]],c:[nx-0.5,nz-0.5],down:0,ht:()=>0.42,pal,mix:[0.75,0]})),
  // seaside towns: round bays, on headlands, along the west coast, and at the east-west line's stations on the south
  // coast (Westcliff and East Point at its two ends). Their seafront is beach and promenade (coastKind). rect, green block
  ...[['sandwick','Sandwick',[-43,-144,-31,-138],[-38,-139],'north'],['puffin','Puffin Point',[-70,-147,-57,-142],[-64,-144],'std'],
    ['gannet','Gannet Head',[40,-146,52,-141],[46,-143],'north'],['rookhaven','Rookhaven',[91,-142,104,-130],[93,-136],'north'],
    ['easthope','Easthope',[100,-110,110,-100],[104,-105],'garden'],['westhaven','Westhaven',[-95,-42,-89,-36],[-92,-39],'warm'],
    ['gullsby','Gullsby',[-95,-112,-89,-106],[-92,-109],'std'],['sandmouth','Sandmouth',[-52,-3,-46,3],[-49,-1],'warm'],
    ['brightsea','Brightsea',[67,-3,73,3],[70,-1],'warm'],['westcliff','Westcliff',[-95,-3,-88,3],[-92,-1],'std'],['eastpoint','East Point',[95,-3,104,3],[99,-1],'garden']]
    .map(([id,name,rect,g,pal])=>({id,name,town:true,coast:true,rects:[rect],c:[g[0]+0.5,g[1]+0.5],down:0,ht:()=>0.42,pal,mix:[0.75,0]}))];
// in the new world none of the old islands, cities and towns exist (the Sunset Islands are js/v2.js's, not here)
if(NEW_WORLD){ISLANDS.length=0;CITIES.length=0;}
function cityAt(cx,cz){cx=wrapCX(cx);cz=wrapCZ(cz);return CITIES.find(C=>C.rects.some(r=>inRect(r,cx,cz)))||null;}
const COUNTRY_EVERY=7,COUNTRY_Z0=3;  // the country roads run on the grid's lines every this many blocks (x = 7k, z = 3 + 7k): towns sit on their crossings
// a block of countryside: land outside the cities
const _countryCache=new Map();
function isCountry(cx,cz){const key=wrapCX(cx)*1024+wrapCZ(cz);let v=_countryCache.get(key);
  if(v===undefined){v=isLand(cx,cz)&&!cityAt(cx,cz);_countryCache.set(key,v);}return v;}
// is the street from junction `node` in direction d there, as far as the countryside goes? Between two country blocks
// only if it's one of the country roads (ROADS); beside a city block or the coast, always
function countryRoad(node,d){const [nx,nz]=node,[dx,dz]=d;  // (a street with countryside on both sides)
  if(dx){const x=Math.min(nx,nx+dx);return isCountry(x,nz-1)&&isCountry(x,nz);}const z=Math.min(nz,nz+dz);return isCountry(nx-1,z)&&isCountry(nx,z);}
function countryOpen(node,d){return !ROADS||!countryRoad(node,d)||ROADS.has(roadKey(node,d));}
// The country roads: each town and city is joined to its two nearest neighbours on its island (and any groups left
// apart are joined up) by the cheapest way along a coarse grid of the country road lines (COUNTRY_EVERY apart), where
// a stretch that's already a road costs less, so routes share roads instead of running side by side. Streets in a
// city or along the coast cost little (they're there anyway); only the unit streets between two country blocks go
// into ROADS ('h'/'v' + the street's west / north end). The roads to the highway's interchanges are always there.
// Built once at boot, by setupHighways between laying out the highways (roads keep off them, HW_NOGO, except where they
// cross at a node) and finishing them (they bridge only the roads that cross them), before any block.
let ROADS=null;
const roadKey=(node,d)=>{const [nx,nz]=node,[dx,dz]=d;return dx?'h'+Math.min(nx,nx+dx)+','+nz:'v'+nx+','+Math.min(nz,nz+dz);};
function setupRoads(){
  const E=COUNTRY_EVERY,GX0=-15,GX1=16,GZ0=-21,GZ1=28,NX=GX1-GX0+1,NZ=GZ1-GZ0+1,id=(gx,gz)=>(gx-GX0)*NZ+(gz-GZ0),N=NX*NZ;
  const at=i=>[Math.floor(i/NZ)+GX0,i%NZ+GZ0],node=(gx,gz)=>[gx*E,COUNTRY_Z0+gz*E];
  // the edges between neighbouring grid points: their unit streets, and whether they can all be there
  const seg=(gx,gz,h)=>{const [nx,nz]=node(gx,gz),o=[];for(let i=0;i<E;i++)o.push(h?[[nx+i,nz],[1,0]]:[[nx,nz+i],[0,1]]);return o;};
  const edges=new Map();
  for(let gx=GX0;gx<=GX1;gx++)for(let gz=GZ0;gz<=GZ1;gz++)for(const h of [true,false]){const S=seg(gx,gz,h);
    if(S.every(([n,d])=>roadLand(n,d)&&roadOpen(n,d)&&!HW_NOGO.has(roadKey(n,d))&&!mtnNoRoad(n[0]-(d[1]?1:0),n[1]-(d[0]?1:0))&&!mtnNoRoad(n[0],n[1])))edges.set(id(gx,gz)+(h?'h':'v'),S);}  // (and clear of the highways)
  const nb=i=>{const [gx,gz]=at(i),o=[];const add=(j,k)=>{const S=edges.get(k);if(S&&j>=0&&j<N)o.push([j,S]);};
    if(gx<GX1)add(id(gx+1,gz),i+'h');if(gx>GX0)add(id(gx-1,gz),id(gx-1,gz)+'h');if(gz<GZ1)add(id(gx,gz+1),i+'v');if(gz>GZ0)add(id(gx,gz-1),id(gx,gz-1)+'v');return o;};
  const cost=S=>S.reduce((a,[n,d])=>a+(countryRoad(n,d)?(R.has(roadKey(n,d))?0.35:1):0.25),0);
  const R=new Set();
  // each place: the grid point nearest its middle among those touching it
  const pl=CITIES.map(C=>{let best=-1,bd=1e9;for(let i=0;i<N;i++){const [nx,nz]=node(...at(i));
    if(![[0,0],[-1,0],[0,-1],[-1,-1]].some(([a,b])=>cityAt(nx+a,nz+b)===C)||!nb(i).length)continue;const d=Math.hypot(nx-C.c[0],nz-C.c[1]);if(d<bd){bd=d;best=i;}}
    return {C,i:best,isl:islandAt(Math.floor(C.c[0]),Math.floor(C.c[1]))};}).filter(p=>p.i>=0);
  const route=(a,b)=>{const dist=new Float64Array(N).fill(1e9),prev=new Int32Array(N).fill(-1),pS=new Array(N),done=new Uint8Array(N);dist[a]=0;
    for(;;){let u=-1,bd=1e9;for(let i=0;i<N;i++)if(!done[i]&&dist[i]<bd){bd=dist[i];u=i;}if(u<0||u===b)break;done[u]=1;
      for(const [v,S] of nb(u)){const nd=dist[u]+cost(S);if(nd<dist[v]){dist[v]=nd;prev[v]=u;pS[v]=S;}}}
    if(prev[b]<0)return false;for(let v=b;v!==a;v=prev[v])for(const [n,d] of pS[v])if(countryRoad(n,d))R.add(roadKey(n,d));return true;};
  // pairs: each place's two nearest on its island, shortest first; then join any groups still apart
  const pairs=new Map(),dd=(p,q)=>Math.hypot(p.C.c[0]-q.C.c[0],p.C.c[1]-q.C.c[1]);
  for(const p of pl){const o=pl.filter(q=>q!==p&&q.isl===p.isl).sort((x,y)=>dd(p,x)-dd(p,y)).slice(0,2);for(const q of o){const k=[p.C.id,q.C.id].sort().join();pairs.set(k,[p,q]);}}
  const par=new Map(pl.map(p=>[p,p])),find=p=>par.get(p)===p?p:find(par.get(p));
  for(const [p,q] of [...pairs.values()].sort((x,y)=>dd(...x)-dd(...y)))if(route(p.i,q.i))par.set(find(p),find(q));
  for(;;){let bp=null,bd=1e9;for(const p of pl)for(const q of pl)if(p.isl===q.isl&&find(p)!==find(q)&&dd(p,q)<bd){bd=dd(p,q);bp=[p,q];}
    if(!bp)break;if(route(bp[0].i,bp[1].i))par.set(find(bp[0]),find(bp[1]));else par.set(find(bp[0]),find(bp[1]));}
  // the roads from the towns out to the highway's slip roads (to the junction beyond the bridge)
  for(const H of HIGHWAYS)for(const z of H.exits){const n=H.nodes.find(q=>q[1]===z),r=CITIES.flatMap(C=>C.town?C.rects:[]).find(r=>r[1]<=z-1&&r[3]>=z&&r[2]<n[0]);
    for(let x=r?r[2]+1:n[0]-1;x<n[0]+1;x++){const d=[[x,z],[1,0]];if(countryRoad(...d))R.add(roadKey(...d));}}  // (from the town's edge to the junction east of the bridge)
  ROADS=R;}
export {WORLD_CW,WORLD_CH,WRAP_X0,WRAP_Z0,wrapCX,wrapCZ,ISLANDS,inRect,islandAt,_landCache,isLand,_coastCache,coastAt,
  roadLand,landAround,CITIES,cityAt,COUNTRY_EVERY,COUNTRY_Z0,_countryCache,isCountry,countryRoad,countryOpen,ROADS,
  roadKey,setupRoads};

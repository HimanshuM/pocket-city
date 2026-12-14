/* ---------- rivers: winding rivers across the countryside to the sea ---------- */
import * as THREE from 'three';
import {BRICK_COLS,B_PAL,CH,FAC_PAL,GLASS_COLS,HALF,HOUSE_PAL,LOT,NEW_WORLD,ROADW,ROOF_PAL,TALL_PAL,clamp,pick,shade} from './util.js';
import {cityAt,coastAt,isCountry,isLand,roadLand} from './worldplan.js';
import {CUSTOM,bench,cityHt,districtAt,lamp,officeRoof,solid,towerDoor,tree} from './world.js';
import {LM,SEA_Y,SHORE_TURN,coastD} from './coast.js';
import {laneCurve,slopeQuad,upQuad} from './lanes.js';
import {parkwayAt,roadOpen} from './parkway.js';
import {chimney,roofKit} from './details.js';
import {HW_BLOCKS,hwEach,hwFoot} from './highway.js';
import {ML_EW,ML_FW,airportAt,alongLine,bldTrim,castleDraw,castleIn,castleRiverWall,castleTouch,downQuad,gptAt,
  lineNormals,lineStrip,mlClear,mlCut,mlDist,mlInStation,mlRail,sideQuad,trDoorFace} from './index.js';  // (files loaded later: index.js runs every module in order)
// A river is a smooth line (a Catmull-Rom curve through control points given in blocks: RIVERS) from its source
// inland to its mouth in a coast block, widening as it goes (half width w[0] at the source, w[1] at the mouth). Its
// water is the sea's own plane (SEA_Y): the ground plane is cut away over the river and the sea drawn there instead,
// using a small map of the distance to the river round you (rivTex, like the land map in js/coast.js). Its banks
// slope from the grass down to the bed (RIVER_BED) over RIVER_BANK metres, and a strip of grass RIVER_LIP wide along
// the top hides the edge of the cut. Where it crosses a street that's there (a country road, the coast road) the
// street is a flat bridge at road level: the ground plane carries on over it (RIV_BRIDGE_BITS, in the land map), so
// traffic needs nothing new, and the block draws the bridge's sides, underside and parapets. The blocks it runs
// through (RIV_BLOCKS) are riverside meadow (riverside, js/country.js), with everything kept off the water (riverAt).
// You can wade in (groundY follows the banks and the bed) and drive a car through it, but not under a bridge.
// Through a city or town a river runs down the middle of a row of blocks between stone embankments (vertical walls,
// a paved promenade with a railing, lamps, benches and trees), with buildings along the streets either side
// (riverCity); every street it crosses is a bridge. A river with `into` ends in another river (a tributary): where they meet, each one's banks and
// railings stop at the other's water (riverAtEx). Keep rivers clear of highways, airports,
// landmarks and village greens, crossing streets roughly square on and well away from junctions (checked at boot: see
// the console).
const RIVER_BANK=2.2,RIVER_LIP=3.2,RIVER_BED=-1.6,RIVER_TOP=0.23,RIVER_CUT=0.6;
const RIVERS=[
  // the Wend: from the hills north of Linden Way, round under the road from Thornbury to the north coast twice, to the
  // sea between Puffin Point and Sandwick
  {id:'wend',name:'River Wend',w:[5,11],pts:[[-44.5,-103.5],[-45.4,-106.8],[-48.4,-109.8],[-51.6,-112.4],[-53.6,-115.6],[-54.2,-119.2],[-55.2,-120.4],
    [-57.6,-120.6],[-60.2,-122.2],[-61.6,-125.6],[-61,-129.2],[-58.8,-132.4],[-57.2,-133.4],[-54.8,-133.6],[-52.4,-135.4],[-51.2,-138.6],[-50.6,-141.6],[-50.5,-143.8],[-50.5,-144.7]]},
  // the Lind: from the fields east of Linden west along the middle of the city, through downtown, to the west coast
  {id:'lind',name:'River Lind',w:[5,10],pts:[[-44.5,-76.4],[-46.5,-74.6],[-49,-73.4],[-52,-72.6],[-55,-72.5],[-58,-72.45],[-61,-72.55],[-64,-72.5],[-67,-72.42],[-70,-72.5],
    [-73,-72.58],[-76,-72.5],[-79,-72.44],[-82,-72.5],[-85,-72.56],[-88,-72.5],[-91,-72.5],[-94,-72.5],[-95.1,-72.5],[-95.7,-72.5]]},
  // the Alder: from its spring in a valley of the Northern Range (js/mountains.js), north through North Cape to the
  // north coast
  {id:'alder',name:'River Alder',w:[4,10],spring:[6.3,-125.4],pts:[[6.5,-127.5],[6.4,-129.5],[5.9,-131.5],[5.2,-133.5],[4.7,-135.5],[4.5,-138],[4.5,-141],[4.5,-143.8],[4.5,-144.7]]},
  // the Serpentine: from its spring in a valley of the Northern Range, south through the western half of Kingsford,
  // past Fernley, under Midland Way (which bridges it) and over the fields into Pocket City, twisting through the
  // western half of the city block by block (way: down a column, along a row, ...: a quarter turn round a junction in
  // each corner block), to the sea
  {id:'serp',name:'The Serpentine',w:[4,10],spring:[6.1,-122.3],pts:[[5.8,-119.5],[5.4,-117.5],[4.8,-115.4],[4.5,-113],[4.45,-110],[4.5,-107],[4.58,-104],[4.5,-101],[4.42,-98],
    [4.5,-95],[4.6,-92],[4.55,-89],[4.45,-86],[4.5,-83],[4.6,-80.6],[4.5,-78],[4.4,-75],[4.1,-72],[3.7,-69],[3.5,-66],[3.5,-63],[3.5,-60],[3.5,-57],[3.4,-54],
    [2.6,-51.8],[0.6,-50.2],[-1.7,-48.6],[-3.1,-47.3],[-3.5,-46],[-4,-44.6],[-4.5,-43.5],[-5,-40.5],[-6.4,-37.5],[-7,-34.5],[-6.6,-31.5]],
    way:{start:[-7,-30],runs:[['S',9],['W',7],['S',7],['E',6],['S',7],['W',8],['S',11]]},tail:[[-15.5,4.7]]},
  // the Fleet: from the fields north-east of Pocket City south into the city, then west right along the airport's
  // north fence (off: the run keeps 18 m toward it), north round its corner, under the north-south line, and
  // south and west along row -20, then down column -8 beside the Serpentine (six blocks apart) into its second bend
  // (into), in line with it as it turns south. Between the two is Rivermeet Castle (js/castle.js)
  {id:'fleet',name:'River Fleet',w:[4,7],into:'serp',pts:[[36.5,-42],[35.4,-39],[34,-36],[33.5,-33],[33.5,-31.5]],
    way:{start:[33,-30],runs:[['S',5],['W',23,-18],['N',2],['W',3],['S',7],['W',15],['S',6]]},tail:[[-7.5,-13.35]]},
  // the Ashwater: from north of Brightwater Way north under the road from Northwick to Rookhaven, to the sea
  {id:'ash',name:'Ashwater',w:[5,12],pts:[[84.5,-103.5],[83.6,-106.6],[85,-110],[87.4,-113],[87.8,-116.6],[86.4,-119.6],[85.6,-121.8],[85.5,-124.2],
    [84.4,-127.2],[82.6,-130.2],[82.7,-133.6],[84.4,-136.6],[85.4,-140],[85.5,-143.8],[85.5,-144.7]]},
];
if(NEW_WORLD)RIVERS.length=0;  // (the old world's rivers: none in the new world)
const RIV_BLOCKS=new Map(),RIV_BRIDGES=new Map(),RIV_BRIDGE_BITS=new Map(),RIV_MOUTHS=new Set();  // 'cx,cz' -> [{R, i0, i1}] / [bridges it draws] / street bits (1 N, 2 E, 4 S, 8 W)
// the control points (in blocks) of a river laid block by block: from the start block, runs of [direction, blocks];
// straight through a block it passes its middle, turning it follows a quarter circle round the junction at that corner
// (radius half a block), so it always crosses a street square on at its middle. Ends at the last block's entry edge.
// A run may have a third value: metres to keep to the right of the middle (negative: left) through its straight
// blocks, easing over from the middle in the first and back in the last
const WAY_D={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0]};
function wayPts(way){const B=[way.start.slice()],D=[],O=[];
  for(const [d,n,off=0] of way.runs)for(let i=0;i<n;i++){const v=WAY_D[d],b=B[B.length-1];B.push([b[0]+v[0],b[1]+v[1]]);D.push(v);O.push(off/CH);}
  const straight=i=>i>0&&i<B.length-1&&D[i-1][0]===D[i][0]&&D[i-1][1]===D[i][1],sh=(p,d,o)=>[p[0]-d[1]*o,p[1]+d[0]*o];  // (sh: o to the right of d)
  const out=[];
  for(let i=0;i<B.length;i++){const din=D[Math.max(0,i-1)],dout=D[Math.min(D.length-1,i)],c=[B[i][0]+0.5,B[i][1]+0.5],E=[c[0]-din[0]*0.5,c[1]-din[1]*0.5];
    out.push(i>0&&straight(i)&&straight(i-1)?sh(E,din,O[i-1]):E);if(i===B.length-1)break;
    if(din[0]===dout[0]&&din[1]===dout[1]){out.push(sh(c,dout,O[i]));continue;}
    const X=[c[0]+dout[0]*0.5,c[1]+dout[1]*0.5],K=[E[0]+X[0]-c[0],E[1]+X[1]-c[1]],u=[(E[0]-K[0])*2,(E[1]-K[1])*2],v=[(X[0]-K[0])*2,(X[1]-K[1])*2];
    for(const a of [22.5,45,67.5]){const t=a*Math.PI/180;out.push([K[0]+0.5*(Math.cos(t)*u[0]+Math.sin(t)*v[0]),K[1]+0.5*(Math.cos(t)*u[1]+Math.sin(t)*v[1])]);}}
  return out;}
// a river's whole line in blocks (its points, then its way through a city): highways need it before setupRivers
const riverAllPts=R=>R.way?R.pts.concat(wayPts(R.way),R.tail||[]):R.pts;
function setupRivers(){
  const bad=[];
  for(const R of RIVERS)R.pts=riverAllPts(R),R.way=null;
  for(const R of RIVERS){
    const C=laneCurve(R.pts.map(([x,z])=>[x*CH,z*CH])),s=[0];
    for(let i=1;i<C.length;i++)s.push(s[i-1]+Math.hypot(C[i][0]-C[i-1][0],C[i][1]-C[i-1][1]));
    R.C=C;R.A=s;R.L=s[s.length-1];R.W=s.map(a=>R.w[0]+(R.w[1]-R.w[0])*Math.pow(a/R.L,0.8));
    if(!R.into){const [x,z]=C[C.length-1],cx=Math.floor(x/CH),cz=Math.floor(z/CH);RIV_MOUTHS.add(cx+','+cz);if(isLand(cx,cz)||!coastAt(cx,cz))bad.push(R.id+' must end in a coast block');}  // (or it joins another river)
    // every block its footprint (water, banks and the grass lip) reaches into
    const per=new Map();
    for(let i=0;i<C.length-1;i++){const m=Math.max(R.W[i],R.W[i+1])+RIVER_LIP+1,[ax,az]=C[i],[bx,bz]=C[i+1];
      for(let cx=Math.floor((Math.min(ax,bx)-m)/CH);cx<=Math.floor((Math.max(ax,bx)+m)/CH);cx++)
        for(let cz=Math.floor((Math.min(az,bz)-m)/CH);cz<=Math.floor((Math.max(az,bz)+m)/CH);cz++){const key=cx+','+cz,e=per.get(key);
          if(e){e.i0=Math.min(e.i0,i);e.i1=Math.max(e.i1,i+1);}else per.set(key,{R,i0:i,i1:i+1});}}
    for(const [key,e] of per){if(!RIV_BLOCKS.has(key))RIV_BLOCKS.set(key,[]);RIV_BLOCKS.get(key).push(e);
      const [cx,cz]=key.split(',').map(Number);
      if(isLand(cx,cz)&&(CUSTOM[key]||!(isCountry(cx,cz)||cityAt(cx,cz))||districtAt(cx,cz)==='green'||parkwayAt(cx,cz)||airportAt(cx,cz)||gptAt(cx,cz)))bad.push(R.id+' runs through '+key);}
  }
  // a highway may cross a river only on a bridge (hwFinish, js/highway.js, puts one there)
  for(const R of RIVERS)for(let i=0;i<R.C.length;i+=2){const [x,z]=R.C[i],cx=Math.floor(x/CH),cz=Math.floor(z/CH);if(!HW_BLOCKS.has(cx+','+cz))continue;
    let hit=false;hwEach(x,z,(d,w,lift,deck)=>{if(!deck&&d<hwFoot(w,lift,false)+R.W[i]+RIVER_BANK)hit=true;});if(hit){bad.push(R.id+' runs into a highway at '+cx+','+cz);i+=40;}}
  // bridges: wherever a river crosses a street that's there
  for(const R of RIVERS){const C=R.C;
    for(let i=0;i<C.length-1;i++){const [ax,az]=C[i],[bx,bz]=C[i+1];
      for(let k=Math.ceil(Math.min(ax,bx)/CH);k*CH<=Math.max(ax,bx);k++){const X=k*CH;if(ax===bx||(ax-X)*(bx-X)>0)continue;
        const z=az+(bz-az)*(X-ax)/(bx-ax);riverBridge(R,'z',X,z,bad);}
      for(let k=Math.ceil(Math.min(az,bz)/CH);k*CH<=Math.max(az,bz);k++){const Z=k*CH;if(az===bz||(az-Z)*(bz-Z)>0)continue;
        const x=ax+(bx-ax)*(Z-az)/(bz-az);riverBridge(R,'x',Z,x,bad);}}}
  // a river must never reach into a street that's there except where it bridges it
  for(const key of RIV_BLOCKS.keys()){const [cx,cz]=key.split(',').map(Number);
    for(const [node,d,x0,z0,dx,dz] of [[[cx,cz],[1,0],cx*CH,cz*CH,1,0],[[cx,cz],[0,1],cx*CH,cz*CH,0,1]]){
      if(!roadLand(node,d)||!roadOpen(node,d))continue;
      for(let t=0;t<=CH;t+=1)for(const o of [0.05-ROADW,ROADW-0.05]){const x=x0+dx*t-dz*o,z=z0+dz*t+dx*o,v=riverAt(x,z);
        if(v&&v.e<RIVER_CUT+0.3&&!onRiverBridge(x,z)){bad.push(v.R.id+' reaches the street at '+Math.round(x)+','+Math.round(z)+' without a bridge');t=CH+1;break;}}}}
  if(bad.length)console.warn('rivers:',bad.join('; '));
}
// the river crossing the grid line at `at` (along 'x': the line z = at; along 'z': x = at) at `p` along it: if the
// street there is open, a bridge spanning the gap (a0..a1 along the line, where the cut reaches either kerb)
function riverBridge(R,ax,at,p,bad){
  const k=at/CH,n=Math.floor(p/CH),node=ax==='z'?[k,n]:[n,k],d=ax==='z'?[0,1]:[1,0];
  if(!roadLand(node,d)||!roadOpen(node,d))return;
  // (every metre first, then every 0.25 m over the metre before the first wet point and after the last)
  const wet=t=>[-ROADW,0,ROADW].some(o=>{const v=riverAt(ax==='z'?at+o:t,ax==='z'?t:at+o);return v&&v.e<RIVER_CUT+0.3;});
  let a0=1e9,a1=-1e9;for(let t=p-60;t<=p+60;t+=1)if(wet(t)){a0=Math.min(a0,t);a1=Math.max(a1,t);}
  if(a1>=a0){const b0=a0,b1=a1;for(let t=b0-0.75;t<b0;t+=0.25)if(t>=p-60&&wet(t)){a0=t;break;}for(let t=b1+0.75;t>b1;t-=0.25)if(t<=p+60&&wet(t)){a1=t;break;}}
  if(a0-n*CH<ROADW+6||(n+1)*CH-a1<ROADW+6)bad.push(R.id+' bridge too near a junction at '+ax+'='+at+' '+Math.round(p));
  const own=ax==='z'?k+','+n:n+','+k,B={R,ax,at,a0,a1};
  if(!RIV_BRIDGES.has(own))RIV_BRIDGES.set(own,[]);const L=RIV_BRIDGES.get(own);if(L.some(o=>o.ax===ax&&o.at===at&&Math.abs(o.a0-a0)<1))return;L.push(B);
  // the street strip on both sides of the line keeps its ground (the deck)
  const bit=(key,b)=>RIV_BRIDGE_BITS.set(key,(RIV_BRIDGE_BITS.get(key)||0)|b);
  if(ax==='z'){bit((k-1)+','+n,2);bit(k+','+n,8);}else{bit(n+','+(k-1),4);bit(n+','+k,1);}}
// the river nearest (x, z): e is the distance outside its edge (negative over the water and the banks), w its half
// width there, c the distance from its middle. null if no river comes near this block
const _rvr={e:0,w:0,c:0,R:null,i:0};
function riverAt(x,z){const L=RIV_BLOCKS.get(Math.floor(x/CH)+','+Math.floor(z/CH));if(!L)return null;
  let best=1e9;
  for(const {R,i0,i1} of L){const C=R.C,W=R.W;
    for(let i=i0;i<i1;i++){const [ax,az]=C[i],[bx,bz]=C[i+1],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1,t=clamp(((x-ax)*dx+(z-az)*dz)/l2,0,1);
      const c=Math.hypot(x-ax-dx*t,z-az-dz*t),w=W[i]+(W[i+1]-W[i])*t,e=c-w;
      if(e<best){best=e;_rvr.e=e;_rvr.w=w;_rvr.c=c;_rvr.R=R;_rvr.i=i;}}}
  return _rvr;}
// how far (x, z) is outside the edge of any river but R (99 if none is near)
function riverAtEx(x,z,R){const L=RIV_BLOCKS.get(Math.floor(x/CH)+','+Math.floor(z/CH));let best=99;if(!L)return best;
  for(const q of L){if(q.R===R)continue;const C=q.R.C,W=q.R.W;
    for(let i=q.i0;i<q.i1;i++){const [ax,az]=C[i],[bx,bz]=C[i+1],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1,t=clamp(((x-ax)*dx+(z-az)*dz)/l2,0,1);
      best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t)-(W[i]+(W[i+1]-W[i])*t));}}
  return best;}
// is (x, z) on a street that bridges a river (the ground plane's deck)?
function onRiverBridge(x,z){const cx=Math.floor(x/CH),cz=Math.floor(z/CH),b=RIV_BRIDGE_BITS.get(cx+','+cz);if(!b)return false;
  const lx=x-cx*CH,lz=z-cz*CH;return !!((b&1&&lz<ROADW)||(b&2&&lx>CH-ROADW)||(b&4&&lz>CH-ROADW)||(b&8&&lx<ROADW));}
// in a city, a river runs between walls instead of sloping banks
const riverWalled=(cx,cz)=>isLand(cx,cz)&&!isCountry(cx,cz);
// the ground in the river: down the bank to the bed (null where there's no river, or on a bridge)
function riverGround(x,z){const v=riverAt(x,z);if(!v||v.e>=0||onRiverBridge(x,z))return null;
  if(riverWalled(Math.floor(x/CH),Math.floor(z/CH)))return RIVER_BED;
  return RIVER_TOP+(RIVER_BED-RIVER_TOP)*Math.min(1,-v.e/RIVER_BANK);}

/* the distance map: a 512 x 512 texture, 4 m a texel, round you; each texel holds the distance outside the cut
   (128 + 8 per metre, clamped), so with linear filtering the edge comes out smooth */
const RV_N=512,RV_S=4,rivData=new Uint8Array(RV_N*RV_N).fill(255);
const rivTex=new THREE.DataTexture(rivData,RV_N,RV_N,THREE.LuminanceFormat);rivTex.magFilter=rivTex.minFilter=THREE.LinearFilter;
const RIVER_U={rivTex:{value:rivTex},rivO:{value:new THREE.Vector3(1e7,1e7,RV_N*RV_S)}};
const RIVER_GLSL=`uniform sampler2D rivTex;uniform vec3 rivO;
float rivIn(vec2 w){vec2 uv=(w-rivO.xy)/rivO.z;if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0)return 0.0;return step(texture2D(rivTex,uv).r,0.499);}
float rivBridge(vec2 w){vec2 c=(w-landO)/80.0,f=floor(c),l=(c-f)*80.0;float m=mod(floor(texture2D(landTex,(f+0.5)/${LM}.0).r*255.0+0.5),128.0);
  return clamp(landBit(m,1.0)*step(l.y,6.0)+landBit(m,2.0)*step(74.0,l.x)+landBit(m,4.0)*step(74.0,l.y)+landBit(m,8.0)*step(l.x,6.0),0.0,1.0);}
`;
let rivKey='';
function updateRiverMap(F){
  const c0=Math.floor(F.x/CH)-12,z0=Math.floor(F.z/CH)-12,key=c0+','+z0;if(key===rivKey)return;rivKey=key;
  const X0=c0*CH,Z0=z0*CH,E=RV_N*RV_S;rivData.fill(255);
  for(const R of RIVERS){const C=R.C,W=R.W;
    for(let i=0;i<C.length;i+=1){const [x,z]=C[i],w=W[i],m=w+16;
      if(x<X0-m||x>X0+E+m||z<Z0-m||z>Z0+E+m)continue;
      const i0=Math.max(0,Math.floor((x-m-X0)/RV_S)),i1=Math.min(RV_N-1,Math.ceil((x+m-X0)/RV_S)),j0=Math.max(0,Math.floor((z-m-Z0)/RV_S)),j1=Math.min(RV_N-1,Math.ceil((z+m-Z0)/RV_S));
      for(let j=j0;j<=j1;j++){const tz=Z0+(j+0.5)*RV_S-z;for(let ii=i0;ii<=i1;ii++){const tx=X0+(ii+0.5)*RV_S-x,
        v=clamp(Math.round(128+(Math.sqrt(tx*tx+tz*tz)-w-RIVER_CUT)*8),0,255),o=j*RV_N+ii;if(v<rivData[o])rivData[o]=v;}}}}
  rivTex.needsUpdate=true;RIVER_U.rivO.value.set(X0,Z0,E);}

/* drawing: the banks along the stretch in this block, and the bridges it owns */
// The street's ground is drawn pushed back in depth (so it's always behind what's built on it), far enough that the
// sea plane 0.8 m below would show through a bridge's deck; so the sea is cut away under bridges and each has its own
// water (k.W), pushed back further still
const riverUnderMat=new THREE.MeshPhongMaterial({color:0x2b7ea8,specular:0x9fc4d6,shininess:70,polygonOffset:true,polygonOffsetFactor:4,polygonOffsetUnits:8});
const BANK_COL=0x8a7a5a,LIP_COL=0x78ad58,BRIDGE_COL=0xb9b2a5,PARAPET_COL=0xa59d8e,QUAY_COL=0x9c917f,PROM_COL=0xd2c8b4,RAIL_COL=0x3e444c;
function drawRiver(k,cx,cz){
  const L=RIV_BLOCKS.get(cx+','+cz);if(!L)return;const {P}=k,X=k.ox,Z=k.oz,land=isLand(cx,cz),c=land?null:coastAt(cx,cz),wall=riverWalled(cx,cz);
  // which segments this block draws: their start in this block, on land (or the coast road strip of a coast block)
  const mine=(x,z)=>Math.floor(x/CH)===cx&&Math.floor(z/CH)===cz&&(land||(c&&coastD(c,x-X,z-Z)<ROADW+0.5));
  for(const {R,i0,i1} of L){const C=R.C,W=R.W,lo=Math.max(0,i0-1),hi=Math.min(C.length-1,i1+1),S=C.slice(lo,hi+1).map(([x,z])=>[x-X,z-Z,0]),N=lineNormals(S);
    const own=i=>mine(C[lo+i][0],C[lo+i][1]),w=i=>W[lo+i];
    {let run=null;for(let i=0;i<S.length-1;i++){if(!own(i)){run=null;continue;}if(!run){run={p:[C[lo+i]],w:W[lo+i]*2};k.river.push(run);}run.p.push(C[lo+i+1]);}}  // (for the minimap)
    for(const s of [-1,1]){
      for(let i=0;i<S.length-1;i++){if(!own(i))continue;
        const p=(j,o)=>[S[j][0]+N[j][0]*o*s,S[j][1]+N[j][1]*o*s],a=i,b=i+1;
        const ta=topAt(X+p(a,w(a))[0],Z+p(a,w(a))[1]),tb=topAt(X+p(b,w(b))[0],Z+p(b,w(b))[1]);
        const e0=p(a,w(a)),e1=p(b,w(b)),d0=p(a,w(a)-RIVER_BANK),d1=p(b,w(b)-RIVER_BANK),top=ta>0.1&&tb>0.1;
        if(L.length>1&&[e0,e1,p(a,w(a)+RIVER_LIP),p(b,w(b)+RIVER_LIP)].some(([x,z])=>riverAtEx(X+x,Z+z,R)<0.2))continue;  // (where another river joins: open to it)
        // the bank: from the edge down to the bed (in a city, a stone wall facing the water)
        if(wall)sideQuad(P,e0,e1,RIVER_BED,ta,RIVER_BED,tb,[-N[a][0]*s,-N[a][1]*s],QUAY_COL);
        else slopeQuad(P,[[e0[0],ta,e0[1]],[e1[0],tb,e1[1]],[d1[0],RIVER_BED,d1[1]],[d0[0],RIVER_BED,d0[1]]],BANK_COL);
        // the grass lip along the top, or a promenade's edge (not over a street)
        if(top){const g0=p(a,w(a)+RIVER_LIP),g1=p(b,w(b)+RIVER_LIP);
          slopeQuad(P,[[e0[0],ta,e0[1]],[e1[0],tb,e1[1]],[g1[0],tb,g1[1]],[g0[0],ta,g0[1]]],wall?PROM_COL:LIP_COL);}}
      // in a city, a railing along the top of the wall (solid), stopping at the bridges
      const cas=i=>castleIn(X+S[i][0]+N[i][0]*(w(i)+5)*s,Z+S[i][1]+N[i][1]*(w(i)+5)*s)||castleIn(X+S[i+1][0]+N[i+1][0]*(w(i+1)+5)*s,Z+S[i+1][1]+N[i+1][1]*(w(i+1)+5)*s);  // (the castle's side: js/castle.js)
      if(wall){const W0=i=>s>0?w(i)+0.25:-w(i)-0.4,W1=i=>s>0?w(i)+0.4:-w(i)-0.25,on0=i=>!cas(i)&&own(i)&&topAt(X+S[i][0]+N[i][0]*w(i)*s,Z+S[i][1]+N[i][1]*w(i)*s)>0.1&&topAt(X+S[i+1][0]+N[i+1][0]*w(i+1)*s,Z+S[i+1][1]+N[i+1][1]*w(i+1)*s)>0.1;
        const on=i=>on0(i)&&!mlCut(X+S[i][0]+N[i][0]*w(i)*s,Z+S[i][1]+N[i][1]*w(i)*s,ML_FW+0.5)&&!mlCut(X+S[i+1][0]+N[i+1][0]*w(i+1)*s,Z+S[i+1][1]+N[i+1][1]*w(i+1)*s,ML_FW+0.5)&&(L.length<2||riverAtEx(X+S[i][0]+N[i][0]*w(i)*s,Z+S[i][1]+N[i][1]*w(i)*s,R)>1.2&&riverAtEx(X+S[i+1][0]+N[i+1][0]*w(i+1)*s,Z+S[i+1][1]+N[i+1][1]*w(i+1)*s,R)>1.2);
        lineStrip(P,S,N,W0,W1,()=>1.0,()=>1.12,RAIL_COL,on);lineStrip(P,S,N,W0,W1,()=>RIVER_TOP,()=>0.4,QUAY_COL,on);
        alongLine(S,1.6,0.8,(x,z,y,tx,tz)=>{const v=riverAt(X+x,Z+z),o=(v?v.w:w(0))+0.32,px=x-tz*o*s,pz=z+tx*o*s;
          if(Math.abs(px)>HALF||Math.abs(pz)>HALF||topAt(X+px,Z+pz)<0.1||mlCut(X+px,Z+pz,ML_FW+0.5)||riverAtEx(X+px,Z+pz,R)<1.2||castleIn(X+px-tz*4*s,Z+pz+tx*4*s))return;P.box(px,0.4,pz,0.08,0.62,0.08,RAIL_COL);solid(k,px,pz,0.7,0.7,1.3);},on);
        const cw=i=>cas(i)&&(L.length<2||riverAtEx(X+S[i][0]+N[i][0]*w(i)*s,Z+S[i][1]+N[i][1]*w(i)*s,R)>1.2);castleRiverWall(k,S,N,s,w,i=>own(i)&&cw(i),cw,R,lo);}}}
  for(const B of RIV_BRIDGES.get(cx+','+cz)||[])drawBridge(k,B);}
// the top of the bank at (x, z): the grass, or under a bridge's deck (the coast road too)
const topAt=(x,z)=>onRiverBridge(x,z)||(!isLand(Math.floor(x/CH),Math.floor(z/CH)))?-0.75:RIVER_TOP;
// a flat bridge: the street's ground is its deck; here its sides (fascias), underside, parapets and their end posts
function drawBridge(k,B){const {P}=k,X=k.ox,Z=k.oz,a0=B.a0-1.2,a1=B.a1+1.2,m=(a0+a1)/2,L=a1-a0;
  k.river.push({b:B.ax==='z'?[B.at-ROADW,B.a0,ROADW*2,B.a1-B.a0]:[B.a0,B.at-ROADW,B.a1-B.a0,ROADW*2]});  // (the minimap draws the street over the river)
  const at=(o,t)=>B.ax==='z'?[B.at+o-X,t-Z]:[t-X,B.at+o-Z];  // (o across the street, t along it) -> local
  const bx=(o,t,so,st,y,h,col)=>{const [x,z]=at(o,t);B.ax==='z'?P.box(x,y,z,so,h,st,col):P.box(x,y,z,st,h,so,col);};
  const sol=(o,t,so,st,top,bot)=>{const [x,z]=at(o,t),hx=B.ax==='z'?so/2:st/2,hz=B.ax==='z'?st/2:so/2;k.boxes.push([X+x-hx,Z+z-hz,X+x+hx,Z+z+hz,top,bot]);};
  // the deck's edges and underside (the top is the street itself)
  {const [x0,z0]=at(-ROADW-0.6,a0-3),[x1,z1]=at(ROADW+0.6,a1+3);upQuad(k.W,[x0,z0],[x1,z0],[x1,z1],[x0,z1],SEA_Y,0xffffff);}  // the water under it
  // (no top face: the street is drawn pushed back in depth, so anything just under it would show through)
  for(const s of [-1,1]){const n=B.ax==='z'?[s,0]:[0,s];sideQuad(P,at(s*(ROADW+0.4),a0+0.2),at(s*(ROADW+0.4),a1-0.2),-0.7,0,-0.7,0,n,BRIDGE_COL);}
  {const [x0,z0]=at(-ROADW-0.4,a0+0.2),[x1,z1]=at(ROADW+0.4,a1-0.2);downQuad(P,Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1),-0.7,0x8a867d);}
  // a cutwater pier in the middle of a wide river
  if(B.a1-B.a0>24)bx(0,m,ROADW*2+1.2,1.6,RIVER_BED-0.4,-0.75-(RIVER_BED-0.4),BRIDGE_COL);
  for(const s of [-1,1]){
    bx(s*(ROADW+0.25),m,0.5,L,0,1.0,PARAPET_COL);bx(s*(ROADW+0.25),m,0.62,L,1.0,0.12,BRIDGE_COL);  // parapet and its coping
    for(const t of [a0,a1])bx(s*(ROADW+0.25),t,0.8,0.8,0,1.35,BRIDGE_COL);  // end posts
    sol(s*(ROADW+0.25),m,0.5,L+0.8,1.4);}
  // too low to go under: the deck's ends stop you wading or driving along the river beneath it
  sol(0,m,ROADW*2,L,-0.05,RIVER_BED-1);}

// a block's ground (the cover, 0 to 0.2: grass, or a city's paving) round a river: in 2 m cells, only those clear of
// the water, joined into runs along x; the lip along the bank hides their stepped edge
function riverCover(k,x0,x1,z0,z1,col=0x7fb35f,cs=2){const {P}=k;  // (the castle's grounds are grass; cs: the cell size, 1 m where a main line runs through)
  for(let z=z0;z<z1-0.01;z+=cs){const z2=Math.min(z1,z+cs);let run=null;
    const flush=()=>{if(run!==null&&run.b>run.a)P.box((run.a+run.b)/2,0,(z+z2)/2,run.b-run.a,0.2,z2-z,run.c);run=null;};
    for(let x=x0;x<x1-0.01;x+=cs){const x2=Math.min(x1,x+cs),wx=k.ox+(x+x2)/2,wz=k.oz+(z+z2)/2,v=riverAt(wx,wz),c=castleIn(wx,wz)?0x7cb35c:col;
      if((v&&v.e<1.6)||mlCut(wx,wz)){flush();continue;}if(run&&run.c===c)run.b=x2;else{flush();run={a:x,b:x2,c};}}
    flush();}}
// where a river's mouth runs out under a rocky coast's walkway, in that walkway's turned frame (face f: turnKit),
// as [from, to] along it; null if no river ends here
function riverGap(k,f,cx,cz){if(!RIV_MOUTHS.has(cx+','+cz))return null;const TI=SHORE_TURN[(4-f)%4];let g0=1e9,g1=-1e9;
  for(const {R,i0,i1} of RIV_BLOCKS.get(cx+','+cz)||[])for(let i=i0;i<=i1;i++){const [x,z]=TI(R.C[i][0]-k.ox,R.C[i][1]-k.oz);
    if(z>-37&&z<-25){g0=Math.min(g0,x-R.W[i]);g1=Math.max(g1,x+R.W[i]);}}
  return g1>g0?[g0,g1]:null;}

/* a city block a river runs through: paved right across, with buildings along the streets wherever there's room
   (strips along each side, cut into pieces; a piece is built only if it's well clear of the water), houses with
   pitched roofs in residential areas, and a promenade along the water with trees, lamps and benches */
function riverCity(k,cx,cz){const e=(x,z)=>{const v=riverAt(k.ox+x,k.oz+z);return v?v.e:99;};
  k.type='riverside';drawRiver(k,cx,cz);
  const clear=(x,z,hx,hz,m)=>[[x-hx,z-hz],[x+hx,z-hz],[x-hx,z+hz],[x+hx,z+hz],[x,z]].every(([a,b])=>e(a,b)>m);
  if(castleTouch(cx,cz))castleDraw(k,cx,cz);  // (round Rivermeet Castle: js/castle.js)
  const rl=mlRail(cx,cz),taken=cityStrips(k,cx,cz,(px,pz,hx,hz)=>clear(px,pz,hx,hz,5.5)&&!castleIn(k.ox+px,k.oz+pz)&&(!rl||mlClear(k.ox+px,k.oz+pz,hx,hz,2.5)));  // (and clear of a main line: js/mltrack.js)
  // the promenade: evenly along the water on both sides, trees, lamps and benches (each kept off the buildings)
  const free=(x,z,m)=>Math.abs(x)<LOT-1.5&&Math.abs(z)<LOT-1.5&&!castleIn(k.ox+x,k.oz+z)&&!taken.some(([a,b,hx,hz])=>Math.abs(x-a)<hx+m&&Math.abs(z-b)<hz+m)&&!(rl&&mlDist(k.ox+x,k.oz+z)<ML_FW+m);
  for(const {R,i0,i1} of RIV_BLOCKS.get(cx+','+cz)){let arc=0;
    for(let i=Math.max(1,i0);i<i1;i++){const [ax,az]=R.C[i-1],[bx,bz]=R.C[i],l=Math.hypot(bx-ax,bz-az),tx=(bx-ax)/l,tz=(bz-az)/l,a0=arc;arc+=l;
      const at=(o,s)=>[bx-k.ox-tz*o*s,bz-k.oz+tx*o*s],w=R.W[i],hit=p=>Math.floor((a0+R.L*7)/p)!==Math.floor((arc+R.L*7)/p);  // (hit: a multiple of p metres passed)
      for(const s of [-1,1]){
        if(hit(12)){const [x,z]=at(w+6.6,s);if(free(x,z,1.6)&&e(x,z)>5.5)tree(k,x,z,0.8);}
        if(hit(24)&&!hit(48)){const [x,z]=at(w+3.6,s);if(free(x,z,1)&&e(x,z)>3)lamp(k,x,z);}
        if(hit(48)){const [x,z]=at(w+2.6,s);if(free(x,z,2)&&e(x,z)>2)bench(k,x,z,Math.abs(tx)>Math.abs(tz));}}}}
}
// buildings in strips along a city block's streets (north and south ones the whole width, east and west ones between
// them, cut into pieces), each only where ok(x, z, half width, half depth) says so: houses with pitched roofs in
// residential areas, otherwise towers; returns the spaces they take (riverCity; railCity, js/mltrack.js)
function cityStrips(k,cx,cz,ok){const {B,P,r}=k,ht=cityHt(k.ox,k.oz),homes=districtAt(cx,cz)==='residential',taken=[];
  const pieces=[];for(const s of [-1,1]){for(const [a,b] of [[-32,-16.5],[-15.5,0],[0,15.5],[16.5,32]])pieces.push([(a+b)/2,s*25.5,(b-a)/2,6.5]);
    for(const [a,b] of [[-18,-0.5],[0.5,18]])pieces.push([s*25.5,(a+b)/2,6.5,(b-a)/2]);}
  for(const [px,pz,hx,hz] of pieces){const roll=r(),w=hx*2-0.6-r()*1.5,d=hz*2-0.6-r()*1.5;if(!ok(px,pz,w/2,d/2))continue;taken.push([px,pz,w/2+1,d/2+1]);
    if(homes){const floors=2+(r()*2|0),h=floors*3.5,col=pick(HOUSE_PAL,r),along=hx>hz;
      B.box(px,0.2,pz,w,h,d,col,'house');P.roof(px,0.2+h,pz,w+0.6,2.4,d+0.6,pick(ROOF_PAL,r),along,col);solid(k,px,pz,w/2,d/2,h+2.6);chimney(k,px,pz,w,d,h,2.4,along);const dr=towerDoor(k,px,pz,w,d,floors),front=trDoorFace(px,pz);
      bldTrim(k,px,pz,w,d,0.2,floors,'house',col,{kind:dr.kind,front,faces:[front,front^1],roof:'gable',f0:dr.kind==='shop'?2:1});continue;}
    const floors=Math.max(2,Math.round((2+roll*4)*ht*(0.55+r()*0.7))),h=floors*3.5,fs=pick(floors>12?TALL_PAL:FAC_PAL,r);
    const col=fs==='glass'?pick(GLASS_COLS,r):fs==='brick'?pick(BRICK_COLS,r):pick(B_PAL,r);
    B.box(px,0.2,pz,w,h,d,col,fs);P.box(px,0.2+h,pz,w+0.3,0.45,d+0.3,shade(col,0.82));solid(k,px,pz,w/2,d/2,h+0.65);
    const dr=towerDoor(k,px,pz,w,d,floors,fs,col),front=trDoorFace(px,pz);if(dr.kind==='office')officeRoof(k,dr,px,pz,w,d,h+0.65);else roofKit(k,px,pz,w,d,h+0.65,floors,fs);
    bldTrim(k,px,pz,w,d,0.2,floors,fs,col,{kind:dr.kind,front,faces:[front,front^1],f0:dr.kind==='shop'?2:1});}  // (balconies over the street and over the water)
  return taken;
}
// the kerbs round a river block's lot, broken where the river passes under the street
function riverCurbs(k,c=[-LOT,LOT,-LOT,LOT]){const {P}=k;  // (c: the cover; no kerb on a side whose street is closed)
  for(const [ax,o] of [[1,LOT-0.15],[1,-LOT+0.15],[0,LOT-0.15],[0,-LOT+0.15]]){let a=null;if((ax?(o>0?c[3]:c[2]):(o>0?c[1]:c[0]))*Math.sign(o)>LOT)continue;
    for(let t=-LOT;t<=LOT+0.01;t+=1){const x=ax?t:o,z=ax?o:t,v=riverAt(k.ox+x,k.oz+z),dry=t<LOT&&!(v&&v.e<0.4)&&!mlCut(k.ox+x,k.oz+z,ML_EW);
      if(dry&&a===null)a=t;if(!dry&&a!==null){const m=(a+t)/2,l=t-a;if(ax)P.box(m,0,o,l,0.24,0.3,0x8f897e);else P.box(o,0,m,0.3,0.24,l,0x8f897e);a=null;}}}}
// in the skyline (js/skyline.js): buildings along the sides clear of the water
function riverFar(cx,cz,add,r){const ox=(cx+0.5)*CH,oz=(cz+0.5)*CH,ht=cityHt(ox,oz),e=(x,z)=>{const v=riverAt(ox+x,oz+z);return Math.min(v?v.e:99,mlDist(ox+x,oz+z)-ML_FW,mlInStation(ox+x,oz+z,2)?0:99);};  // (and a main line: js/mltrack.js)
  for(const [x,z,w,d] of [[0,-25.5,62,13],[0,25.5,62,13],[-25.5,0,13,36],[25.5,0,13,36]])
    if(Math.min(e(x-w/2,z-d/2),e(x+w/2,z+d/2),e(x,z))>5)add(x,0,z,w,Math.max(7,(7+r()*14)*ht),d);}
export {RIVER_BANK,RIVER_LIP,RIVER_BED,RIVER_TOP,RIVER_CUT,RIVERS,RIV_BLOCKS,RIV_BRIDGES,RIV_BRIDGE_BITS,RIV_MOUTHS,
  WAY_D,wayPts,riverAllPts,setupRivers,riverBridge,_rvr,riverAt,riverAtEx,onRiverBridge,riverWalled,riverGround,RV_N,
  RV_S,rivData,rivTex,RIVER_U,RIVER_GLSL,rivKey,updateRiverMap,riverUnderMat,BANK_COL,LIP_COL,BRIDGE_COL,PARAPET_COL,
  QUAY_COL,PROM_COL,RAIL_COL,drawRiver,topAt,drawBridge,riverCover,riverGap,riverCity,cityStrips,riverCurbs,riverFar};

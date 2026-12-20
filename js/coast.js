/* ---------- coast: the shores of the islands ---------- */
import * as THREE from 'three';
import {AWN,CH,COAST_CZ,FAR_CZ,GREENS,HALF,SHIRTS,hash2,pick,rng,shade} from './util.js';
import {cityAt,coastAt,isCountry,isLand} from './worldplan.js';
import {REFL,REFL_GLSL,REFL_LAYER,scene,skyMat} from './renderer.js';
import {canvasTex,groundMat} from './textures.js';
import {swayed} from './geometry.js';
import {bench,lamp,posRand,solid} from './world.js';
import {DEPOT_NODES,PIER_CX,RIVER_GLSL,RIVER_U,RIV_BRIDGE_BITS,RIV_MOUTHS,blvdZebra,downQuad,drawRiver,estateAt,
  ferryJettyBlock,night,riverGap,termCol,terminalShore,updateAoMap,updateRiverMap} from './index.js';  // (files loaded later: index.js runs every module in order)
// Block row COAST_CZ is Pocket City's own seafront: its north edge is the seaside road (z = COAST_CZ*80), and the
// sea starts there. These shore blocks span the full 80 m width so they also cover the road stubs between them.
// Local z inside a shore block: -40 road centre, -34..-28 walkway, then sand (beach) or a sea wall at -22
// (promenade). Sea level is y = -0.8. Everywhere else an island's coast is a ring of sea blocks round it
// (coastAt in js/worldplan.js) with the island's road along each edge that touches land, then a walkway and a
// beach, a promenade or rocks (coastBlock). The ground plane is cut away over the sea with a small map of the
// blocks round you (landTex), so it ends exactly at the shore.
const SEA_Y=-0.8,SHORE_OZ=(COAST_CZ+0.5)*CH,PAVE=0xd8cdb8;
// beach or promenade, in pairs of blocks, the same on every visit
const shoreType=cx=>termCol(cx)?'terminal':rng(hash2(Math.floor(cx/2),4242))()<0.55?'beach':'promenade';  // (the cruise terminal's two blocks: js/cruise.js)
// beach sand height at local z: flat walkway, a gentle slope down to the waterline at -6, then the sea floor to the buoys at +8
const sandY=lz=>lz<=-28?0.2:lz<=-6?0.2-(lz+28)/22:SEA_Y-(lz+6)/14*1.1;
// how far (lx, lz) in a coast block is from the land: its nearest land edge, or the land corner of a headland
function coastD(c,lx,lz){let d=99;const s=c.sides,k=c.corners;
  if(s&1)d=Math.min(d,lz+40);if(s&2)d=Math.min(d,40-lx);if(s&4)d=Math.min(d,40-lz);if(s&8)d=Math.min(d,lx+40);
  if(k&1)d=Math.min(d,Math.max(lx+40,lz+40));if(k&2)d=Math.min(d,Math.max(40-lx,lz+40));
  if(k&4)d=Math.min(d,Math.max(40-lx,40-lz));if(k&8)d=Math.min(d,Math.max(lx+40,40-lz));return d;}
// a straight coast block (land along one edge only) is a beach, a promenade or rocks, in pairs along the shore;
// corners and bays are rocks
const SIDE_FACE={1:0,2:3,4:2,8:1};  // land edge -> which way the shore faces (turnKit)
function coastKind(cx,cz,c){if(c.corners||!(c.sides in SIDE_FACE)||RIV_MOUTHS.has(cx+','+cz))return 'rocks';  // (a river's mouth: js/river.js)
  const along=c.sides&5?cx:cz,v=rng(hash2(Math.floor(along/2)*7+c.sides,(c.sides&5?cz:cx)*13+911))();
  const lx=cx+(c.sides===2?1:c.sides===8?-1:0),lz=cz+(c.sides===1?-1:c.sides===4?1:0);  // the land it faces
  if(cityAt(lx,lz))return v<0.55?'beach':'promenade';  // (a town's or city's seafront: no bare rocks)
  return v<0.4?'beach':v<0.65?'promenade':'rocks';}
// ground height on the coast (and out at sea)
function coastY(x,z){
  const cx=Math.floor(x/CH),cz=Math.floor(z/CH),c=coastAt(cx,cz);if(!c)return SEA_Y-1.1;
  const lx=x-cx*CH-HALF,lz=z-cz*CH-HALF;
  if(cz===COAST_CZ&&c.sides===1&&!RIV_MOUTHS.has(cx+','+cz))return lz<=-34?0:shoreType(cx)==='beach'?sandY(lz):0.2;  // Pocket City's seafront
  if(cz===FAR_CZ&&c.sides===4)return lz>=34?0:lz>-27?0.2:SEA_Y-1.1;  // Port Amber's quay
  const d=coastD(c,lx,lz);if(d<6)return 0;if(d<12)return 0.2;
  const t=coastKind(cx,cz,c);return t==='beach'?sandY(d-40):t==='promenade'&&d<18?0.2:SEA_Y-1.1;}
// block k seen turned round so that its sea side faces `face` (0 south, 1 east, 2 north, 3 west): the shore
// generators are written for a south-facing shore (land at -z) and build through it. Everything they add (boxes,
// faces, roofs, solids, lamps) is turned by 90-degree steps, so boxes stay boxes.
const SHORE_TURN=[(x,z)=>[x,z],(x,z)=>[z,-x],(x,z)=>[-x,-z],(x,z)=>[-z,x]];
// which of a block's corners have no zebra crossings (1 NW, 2 NE, 4 SE, 8 SW): the boulevard's junctions, and where a street is closed inside a bus depot
const noZebra=(cx,cz)=>{const dn=(x,z)=>DEPOT_NODES.has(x+','+z);return blvdZebra(cx,cz)|(dn(cx,cz)?1:0)|(dn(cx+1,cz)?2:0)|(dn(cx+1,cz+1)?4:0)|(dn(cx,cz+1)?8:0);};
function turnKit(k,face){
  if(!face)return k;const T=SHORE_TURN[face],odd=face&1,X=k.ox,Z=k.oz;
  const gb=g=>({box(x,y,z,sx,sy,sz,c,w){const [a,b]=T(x,z);odd?g.box(a,y,b,sz,sy,sx,c,w):g.box(a,y,b,sx,sy,sz,c,w);},
    quad(v,n,c){g.quad(v.map(([x,y,z])=>{const [a,b]=T(x,z);return [a,y,b];}),(([a,b])=>[a,n[1],b])(T(n[0],n[2])),c);},
    roof(x,y,z,sx,sy,sz,c,al,gc){const [a,b]=T(x,z);odd?g.roof(a,y,b,sz,sy,sx,c,!al,gc):g.roof(a,y,b,sx,sy,sz,c,al,gc);},
    ...Object.fromEntries(['tube','cyl','blob','leaf','loft','geo'].map(m=>[m,(...a)=>{g.xf=T;try{g[m](...a);}finally{g.xf=null;}}]))});  // (the curved shapes turn every vertex: GB._emit)
  return Object.assign(Object.create(k),{P:gb(k.P),B:gb(k.B),G:gb(k.G),pier:false,
    boxes:{push(b){const [a0,b0]=T(b[0]-X,b[1]-Z),[a1,b1]=T(b[2]-X,b[3]-Z);k.boxes.push([X+Math.min(a0,a1),Z+Math.min(b0,b1),X+Math.max(a0,a1),Z+Math.max(b0,b1),...b.slice(4)]);}},
    lamps:{push(x,z){const [a,b]=T(x-X,z-Z);k.lamps.push(X+a,Z+b);}},
    seats:{push(s){const t=(x,z)=>{const [a,b]=T(x-X,z-Z);return [X+a,Z+b];},[ax,az]=t(s.ax,s.az),[bx,bz]=t(s.bx,s.bz),[fx,fz]=T(s.fx,s.fz);(k.seats||(k.seats=[])).push({...s,ax,az,bx,bz,fx,fz});}}});}
function palm(k,x,z){swayed(0.2,8,0.2,()=>palm0(k,x,z));}
function palm0(k,x,z){
  const {P,r}=k,lean=(r()-0.5)*0.5,g=pick(GREENS,r),top=7.2;
  // the trunk curves over more toward the top, in five rings
  const at=i=>[x+lean*5*Math.pow(i/5,1.6),0.2+i*1.4,z];
  for(let i=0;i<5;i++){const [ax,ay,az]=at(i),[bx,by,bz]=at(i+1);P.tube(ax,ay,az,bx,by,bz,0.24-i*0.02,0.22-i*0.02,i%2?0x8a6a45:0x7a5c3b,6,{top:i===4});}
  const tx=x+lean*5,a0=posRand(x,z)*Math.PI*2;
  // fronds: arching out and drooping at the tips, round a knot of coconuts
  for(let f=0;f<8;f++){const a=a0+f/8*Math.PI*2+(posRand(x,z,f)-0.5)*0.4,c=Math.cos(a),s=Math.sin(a),L=3.2+posRand(x,z,f+9)*0.8,rise=0.5+posRand(x,z,f+20)*0.5;
    const pts=[0,0.25,0.5,0.75,1].map(t=>[tx+c*L*t,top+rise*t*2-2.4*t*t,z+s*L*t]);
    P.leaf(pts,[0.15,0.75,0.85,0.55,0.06],f%2?g:shade(g,1.12),0.2,{s0:0.85});}
  P.blob(tx,top-0.55,z,0.75,0.6,0.75,0x6b4a2f,{seg:6,rings:4,lump:0.2});
  P.blob(tx,top-0.15,z,0.6,0.45,0.6,shade(g,0.9),{seg:6,rings:3});
  solid(k,x,z,0.25,0.25,top);
}
function walkway(k,depth,lampZ){  // (k.pier: the pier starts here, so keep its middle clear)  // paving from the curb, with palms on the road side and lamps on the sea side
  const {P,r}=k;
  P.box(0,0,-34+depth/2,80,0.2,depth,PAVE);P.box(0,0,-33.85,80,0.24,0.3,0x8f897e);P.box(0,0.2,-34+depth/2,80,0.02,1.2,0xc4b59a);
  for(const x of [-32,-16,0,16,32]){if(!(k.pier&&x===0))lamp(k,x,lampZ);if(r()<0.8&&!(k.pier&&Math.abs(x+8)<9))palm(k,x+8,-32.3);}
}
function promenade(k,nb){  // nb(s): what the shore next door is, s = -1 / +1 along x ('beach', 'prom' or null)
  const {P,r}=k;
  walkway(k,12,-23.4);
  P.box(0,-2.4,-21.7,80,2.6,0.6,0xb8ae9c);  // sea wall
  for(let x=-40;x<=40;x+=2.5)if(!(k.pier&&Math.abs(x)<6.5))P.box(x,0.2,-22.2,0.1,1.1,0.1,0xe8e8e8);
  for(const [a,b] of k.pier?[[-40,-6.2],[6.2,40]]:[[-40,40]]){const m=(a+b)/2,w=b-a;P.box(m,1.25,-22.2,w,0.07,0.07,0xe8e8e8);P.box(m,0.75,-22.2,w,0.05,0.05,0xe8e8e8);solid(k,m,-22.2,w/2,0.2,1.3);}
  for(const x of [-24,-8,8,24])bench(k,x,-25,true);
  for(const s of [-1,1])if(!nb(s)){P.box(s*39.9,0.2,-25.1,0.1,1.1,5.8,0xe8e8e8);solid(k,s*39.9,-25.1,0.2,2.9,1.3);}  // a railing across the end where the promenade stops
  if(r()<0.6&&!k.pier){const x=(r()-0.5)*50,z=4+r()*20,c=pick([0xf4f4f0,0x3f6fd9,0xe8483c],r);  // a moored boat
    P.box(x,SEA_Y-0.3,z,2.2,0.8,5.5,c);P.box(x,SEA_Y+0.5,z+0.6,1.6,1,2,0xf4f4f0);P.box(x,SEA_Y+0.5,z-2.4,2.2,0.1,0.6,0x8a6a45);}
}
function beach(k,nb){
  const {P,r}=k,SAND=0xe9d7a6,WET=0xcdb47e;
  walkway(k,6,-29);
  // sand: dry slope down to the waterline, then wet sand under the water out to the buoys
  P.quad([[-40,sandY(-6),-6],[40,sandY(-6),-6],[40,0.2,-28],[-40,0.2,-28]],[0,0.999,0.045],SAND);
  P.quad([[-40,sandY(8),8],[40,sandY(8),8],[40,sandY(-6),-6],[-40,sandY(-6),-6]],[0,0.996,0.078],WET);
  // (foam at the waterline: the sea's own shader draws it now, js/shore.js)
  // a line of buoys marks how far you can wade
  for(let x=-38;x<=38;x+=4)P.box(x,SEA_Y-0.2,8,0.5,0.45,0.5,0xff7a1a);
  for(const [a,b] of k.pier?[[-40,-6],[6,40]]:[[-40,40]]){P.box((a+b)/2,SEA_Y+0.05,8,b-a,0.04,0.04,0xf4f4f0);solid(k,(a+b)/2,8,(b-a)/2,0.3,2);}
  if(k.pier)k.boxes.push([k.ox-6,k.oz+7.7,k.ox+6,k.oz+8.3,0.5,-3]);  // (no wading out under the pier: the deck above is clear)
  for(let n=0;n<7;n++){const x=(r()-0.5)*72,z=-25+r()*15,y=sandY(z),c=pick(AWN,r);if(k.pier&&Math.abs(x)<9)continue;  // umbrellas and towels
    P.box(x,y,z,0.1,2.4,0.1,0xf4f4f0);P.box(x,y+2.3,z,2.6,0.12,2.6,c);P.box(x,y+2.42,z,1.4,0.18,1.4,c);
    P.box(x+1.3,y,z+0.2,1,0.03,1.9,pick(SHIRTS,r));}
  if(r()<0.6){let x=(r()-0.5)*50;const z=-13,y=sandY(z);if(k.pier&&Math.abs(x)<10)x+=x<0?-12:12;  // lifeguard tower
    for(const sx of [-1,1])for(const sz of [-1,1])P.box(x+sx*0.9,y,z+sz*0.9,0.18,2.6,0.18,0xf4f4f0);
    P.box(x,y+2.6,z,2.4,0.15,2.4,0xf4f4f0);P.box(x,y+2.75,z,1.8,1.4,1.8,0xe8483c);P.roof(x,y+4.15,z,2.4,0.8,2.4,0xf4f4f0,true);solid(k,x,z,1.2,1.2,5);}
  // rocks where the beach meets a promenade, so you can't wade round behind its sea wall
  // (or where the beach ends at rocks or a corner of the coast: then right up to the walkway)
  for(const s of [-1,1])if(nb(s)!=='beach'){const z0=nb(s)==='prom'?-21:-27.5;
    for(let z=z0;z<=8;z+=2.4){const base=sandY(z)-0.3;P.box(s*38.6+(r()-0.5)*0.6,base,z,2+r()*0.8,0.6-base+r()*0.4,2.3,r()<0.5?0x8d8d86:0x7b7b74);}
    solid(k,s*38.6,(z0+8.3)/2,1.5,(8.3-z0)/2,1.6);}
}
// Pocket City's seafront (row COAST_CZ)
function shore(k,cx){if(RIV_MOUTHS.has(cx+','+COAST_CZ)){coastBlock(k,cx,COAST_CZ,coastAt(cx,COAST_CZ));return;}  // a river's mouth: rocks (js/river.js)
  k.type=shoreType(cx);k.pier=cx===PIER_CX;
  const nb=s=>{const c=coastAt(cx+s,COAST_CZ);return !c||c.sides!==1||c.corners||RIV_MOUTHS.has((cx+s)+','+COAST_CZ)?null:shoreType(cx+s)==='beach'?'beach':'prom';};
  if(k.type==='beach')beach(k,nb);else if(k.type==='terminal')terminalShore(k);else promenade(k,nb);}
// any other coast block: a beach or a promenade (turned to face the sea), or a rocky edge with a walkway along each
// land edge, round the corner of a headland, a railing and boulders down into the water
const ROCKS=[0x8d8d86,0x7b7b74,0x9a958a];
function coastBlock(k,cx,cz,c){
  const t=coastKind(cx,cz,c);k.type='coast';k.coast={sides:c.sides,corners:c.corners,wl:t==='beach'?34:t==='promenade'?18:12,col:t==='beach'?'#e9d7a6':'#d8cdb8'};
  if(t!=='rocks'){const f=SIDE_FACE[c.sides],T=SHORE_TURN[f];
    const nb=s=>{const [dx,dz]=T(s,0),n=coastAt(cx+dx,cz+dz);if(!n||n.sides!==c.sides||n.corners)return null;const u=coastKind(cx+dx,cz+dz,n);return u==='beach'?'beach':u==='promenade'?'prom':null;};
    const kk=turnKit(k,f);kk.pier=ferryJettyBlock(cx,cz);if(t==='beach')beach(kk,nb);else promenade(kk,nb);return;}
  const {r}=k,bit=b=>!!(c.sides&b);
  // along each land edge, drawn as if it were the north one (land at -z): left and right are the edges at -x and +x
  for(const b of [1,2,4,8])if(c.sides&b){const f=SIDE_FACE[b],kk=turnKit(k,f),P=kk.P,T=SHORE_TURN[f];
    const sideAt=s=>{const [dx,dz]=T(s,0);return dx>0?2:dx<0?8:dz>0?4:1;};
    const L=bit(sideAt(-1)),Rt=bit(sideAt(1)),a0=L?-28:-40,a1=Rt?34:40,r0=L?-28:-40,r1=Rt?28:40;
    rockEdge(kk,a0,a1,r0,r1,r,riverGap(k,f,cx,cz));}
  // round the outside corner of a headland (drawn as the north-west corner)
  for(const [b,f] of [[1,0],[2,3],[4,2],[8,1]])if(c.corners&b){const kk=turnKit(k,f),P=kk.P;
    P.box(-34,SEA_Y-1.5,-31,12,0.2-SEA_Y+1.5,6,PAVE);P.box(-31,SEA_Y-1.5,-37,6,0.2-SEA_Y+1.5,6,PAVE);
    P.box(-37,0,-33.85,6,0.24,0.3,0x8f897e);P.box(-33.85,0,-37,0.3,0.24,6,0x8f897e);
    railing(kk,-40,-28,-28,true);railing(kk,-40,-28,-28,false);lamp(kk,-29.8,-29.8);
    for(let i=0;i<5;i++){const a=i/4*Math.PI/2,x=-28+Math.cos(a)*3.4+(r()-0.5),z=-28+Math.sin(a)*3.4+(r()-0.5);boulder(P,x,z,r);}}
  drawRiver(k,cx,cz);  // a river's mouth: its banks under the coast road (js/river.js)
}
// a walkway (paving from a0 to a1 along x, z -34..-28) with its kerb, a railing at z -28 from r0 to r1, lamps,
// and boulders below it down to the sea floor. gap [g0, g1]: a river's mouth runs out under it (a footbridge there)
function rockEdge(k,a0,a1,r0,r1,r,gap){const {P}=k,m=(a0+a1)/2,w=a1-a0,inGap=(x,e)=>gap&&x>gap[0]-e&&x<gap[1]+e;
  for(const [p,q] of gap?[[a0,gap[0]],[gap[1],a1]]:[[a0,a1]])if(q>p)P.box((p+q)/2,SEA_Y-1.5,-31,q-p,0.2-SEA_Y+1.5,6,PAVE);
  if(gap){P.box((gap[0]+gap[1])/2,-0.25,-31,gap[1]-gap[0],0.45,6,PAVE);downQuad(P,gap[0],-34,gap[1],-28,-0.25,0x8a867d);}
  P.box(m,0,-33.85,w,0.24,0.3,0x8f897e);P.box(m,0.2,-31,w,0.02,1.2,0xc4b59a);
  railing(k,r0,r1,-28,true);
  for(let x=-30;x<=30;x+=20)if(x>r0+3&&x<r1-3&&!inGap(x,2))lamp(k,x,-29.4);
  for(let x=r0+1.5;x<r1-1;x+=2.6+r()*1.2){const z=-26-r()*1.5;if(!inGap(x,2.5))boulder(P,x,z,r);}}
function boulder(P,x,z,r){const s=1.6+r()*1.4,top=-0.1-r()*0.6;P.box(x,SEA_Y-1.6,z,s,top-SEA_Y+1.6,s*(0.8+r()*0.4),pick(ROCKS,r));}
// a metal railing from a to b along x at z = at (alongX), or along z at x = at; solid
function railing(k,a,b,at,alongX){const {P}=k,m=(a+b)/2,w=b-a;
  for(let t=a;t<=b+0.01;t+=2.5)P.box(alongX?t:at,0.2,alongX?at:t,0.1,1.1,0.1,0xe8e8e8);
  for(const y of [1.25,0.75])P.box(alongX?m:at,y,alongX?at:m,alongX?w:0.07,0.07,alongX?0.07:w,0xe8e8e8);
  solid(k,alongX?m:at,alongX?at:m,alongX?w/2:0.2,alongX?0.2:w/2,1.3);}

/* the sea surface: one big plane that follows the player, with slowly drifting ripples */
function makeWaterTex(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),r=rng(31);
  g.fillStyle='#ffffff';g.fillRect(0,0,256,256);
  for(let i=0;i<420;i++){const v=r()<0.5?'rgba(255,255,255,.9)':'rgba(170,200,215,.55)';g.fillStyle=v;g.fillRect(r()*256,r()*256,6+r()*22,2);}
  return canvasTex(c);
}
const waterTex=makeWaterTex();waterTex.repeat.set(200,200);
const water=new THREE.Mesh(new THREE.PlaneGeometry(3200,3200),new THREE.MeshPhongMaterial({color:0x2b7ea8,specular:0x9fc4d6,shininess:70,map:waterTex}));
water.rotation.x=-Math.PI/2;water.receiveShadow=true;water.layers.enable(REFL_LAYER);scene.add(water);
// the land map: one texel per block for the LM x LM blocks round you (red: land (128), plus which of its streets bridge
// a river (js/river.js); green: which edges of a coast
// block touch land; blue: which of its corners do). The ground plane draws only on land and on the roads along the
// coast (landKeep), the sea only elsewhere, and rain splashes only on land
const LM=64,landData=new Uint8Array(LM*LM*4),landTex=new THREE.DataTexture(landData,LM,LM,THREE.RGBAFormat);
landTex.magFilter=landTex.minFilter=THREE.NearestFilter;
const LANDMAP_U={landTex:{value:landTex},landO:{value:new THREE.Vector2()}};
const LAND_GLSL=`uniform sampler2D landTex;uniform vec2 landO;
float landBit(float v,float b){return mod(floor(v/b),2.0);}
float landKeep(vec2 w){vec2 c=(w-landO)/80.0,f=floor(c),l=(c-f)*80.0;vec4 m=floor(texture2D(landTex,(f+0.5)/${LM}.0)*255.0+0.5);
  if(m.r>127.0)return 1.0;
  float s=m.g,k=m.b,n=step(l.y,6.0),e=step(74.0,l.x),so=step(74.0,l.y),we=step(l.x,6.0);
  return step(0.5,landBit(s,1.0)*n+landBit(s,2.0)*e+landBit(s,4.0)*so+landBit(s,8.0)*we
    +landBit(k,1.0)*we*n+landBit(k,2.0)*e*n+landBit(k,4.0)*e*so+landBit(k,8.0)*we*so);}
// (a town has no zebra crossings either: it has no traffic lights, and four at every corner made it a city)
// the road texture without the zebra crossings in the countryside (alpha 0), or at some corners of a block (alpha
// 64 + bits: 1 north-west, 2 north-east, 4 south-east, 8 south-west; the boulevard's junctions: js/boulevard.js): near
// a junction, read the road from 24 m further along instead (a whole number of centre-line dashes, so they carry on)
vec2 landUv(vec2 uv,vec2 w){vec2 c=(w-landO)/80.0,f=floor(c),l=(c-f)*80.0;
  float A=floor(texture2D(landTex,(f+0.5)/${LM}.0).a*255.0+0.5);if(A>254.5)return uv;
  bool ns=l.x<6.0||l.x>74.0,ew=l.y<6.0||l.y>74.0;if(ns==ew)return uv;
  if(A>0.5){float b=l.x>40.0?(l.y>40.0?4.0:2.0):(l.y>40.0?8.0:1.0);if(mod(floor((A-64.0)/b),2.0)<0.5)return uv;}
  float a=ns?l.y:l.x,s=a<12.0?0.3:a>68.0?-0.3:0.0;
  return ns?uv-vec2(0.0,s):uv+vec2(s,0.0);}
`;
let landKey='';
function updateLandMap(F){
  const c0=Math.floor(F.x/CH)-LM/2,z0=Math.floor(F.z/CH)-LM/2,key=c0+','+z0;if(key===landKey)return;landKey=key;
  for(let j=0;j<LM;j++)for(let i=0;i<LM;i++){const o=(j*LM+i)*4,L=isLand(c0+i,z0+j),c=L?null:coastAt(c0+i,z0+j);
    landData[o]=(L?128:0)|(RIV_BRIDGE_BITS.get((c0+i)+','+(z0+j))||0);landData[o+1]=c?c.sides:0;landData[o+2]=c?c.corners:0;landData[o+3]=L&&(isCountry(c0+i,z0+j)||estateAt(c0+i,z0+j)||(cityAt(c0+i,z0+j)||{}).town)?0:L&&noZebra(c0+i,z0+j)?64+noZebra(c0+i,z0+j):255;}
  landTex.needsUpdate=true;LANDMAP_U.landO.value.set(c0*CH,z0*CH);}
// cut a material away where landKeep is (land) or isn't (sea); a river (js/river.js) counts as sea, except where a
// street bridges it: the street's ground stays, and the bridge has its own water underneath (riverUnderMat)
function landClip(mat,onLand){const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,rd)=>{if(prev)prev(sh,rd);Object.assign(sh.uniforms,LANDMAP_U,RIVER_U);
    sh.vertexShader='varying vec2 vLandW;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLandW=(modelMatrix*vec4(transformed,1.0)).xz;');
    if(onLand)sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment.replace('texture2D( map, vUv )','texture2D( map, landUv(vUv,vLandW) )'));
    sh.fragmentShader='varying vec2 vLandW;\n'+LAND_GLSL+RIVER_GLSL+sh.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'
      +(onLand?'if(landKeep(vLandW)<0.5||rivIn(vLandW)*(1.0-rivBridge(vLandW))>0.5)discard;':'if(landKeep(vLandW)>0.5&&rivIn(vLandW)<0.5||rivBridge(vLandW)>0.5)discard;'));};}
landClip(groundMat,true);landClip(water.material,false);
/* the water reflects (the sea and every river: it's one plane): a few moving ripples (the shader's a: rougher at sea, calm on a
   river: rivIn) tilt its surface, and it mirrors the reflection snapshot round you (REFL in js/renderer.js: the sky,
   the seafront, the skyline, at night the lit windows and lamps as long shimmering streaks) in the reflected
   direction, or the sky's colours far off (beyond WATER_SNAP m from where it was taken) or with Reflections off; more
   at a glancing angle (the Fresnel effect: nearly a mirror toward the horizon); sharp, so lit windows stay bright: the
   ripples do the blurring. */
const WATER_SNAP=700,WATER_U={wT:{value:0}};
{const prev=water.material.onBeforeCompile;water.material.onBeforeCompile=(sh,rd)=>{if(prev)prev(sh,rd);
  const u=skyMat.uniforms;Object.assign(sh.uniforms,{wTop:u.top,wHor:u.hor},REFL.u,WATER_U);
  sh.fragmentShader='uniform vec3 wTop,wHor;uniform float wT;\n'+REFL_GLSL+sh.fragmentShader.replace('#include <envmap_fragment>',`{
  vec2 p=vLandW;float riv=rivIn(p),a=mix(0.032,0.012,riv);
  // ripples: the slope of a few sine waves of different lengths and directions
  vec2 g=vec2(0.0);
  #ifdef OCEAN_SURFACE
  if(riv<.5)g=swell.slope*4.6;
  else
  #endif
  {
  g+=vec2(0.8,0.6)*cos(dot(p,vec2(0.8,0.6))*0.9+wT*1.7)*0.9;g+=vec2(-0.5,0.85)*cos(dot(p,vec2(-0.5,0.85))*1.7+wT*2.3)*0.6;
  g+=vec2(0.95,-0.3)*cos(dot(p,vec2(0.95,-0.3))*3.1+wT*3.1)*0.4;g+=vec2(-0.2,-0.98)*cos(dot(p,vec2(-0.2,-0.98))*5.3+wT*4.0)*0.25;
  }
  vec3 n=normalize(vec3(-g.x*a,1.0,-g.y*a)),P=vec3(p.x,${SEA_Y.toFixed(2)},p.y),cv=normalize(cameraPosition-P),rf=reflect(-cv,n);rf.y=max(rf.y,0.02);
  float c=max(dot(n,cv),0.0),fr=0.04+0.96*pow(1.0-c,5.0),k=clamp(0.1+0.85*fr,0.0,0.92);
  vec3 sky=mix(wHor,wTop,smoothstep(0.0,0.5,rf.y));
  float rw=reflAmt*(1.0-smoothstep(${(WATER_SNAP*0.6).toFixed(1)},${WATER_SNAP.toFixed(1)},distance(P,reflPos)));
  #ifdef OCEAN_SURFACE
  // At grazing angles the reflection probe can see below the horizon.
  if(riv<.5)rw*=max(smoothstep(.012,.095,cv.y),1.-smoothstep(15.,60.,length(cameraPosition-P)));
  #endif
  vec3 env=mix(sky,reflAt(P,normalize(rf),mix(0.4,0.2,riv)),rw);
  outgoingLight=mix(outgoingLight,env,k);}
#include <envmap_fragment>`);};}
function updateWater(dt,F){
  water.position.set(Math.round(F.x/CH)*CH,SEA_Y,Math.round(F.z/CH)*CH);updateLandMap(F);updateRiverMap(F);updateAoMap(F,performance.now()/1000);
  waterTex.offset.x+=dt*0.004;waterTex.offset.y+=dt*0.0025;WATER_U.wT.value=(WATER_U.wT.value+dt)%(20*Math.PI);  // (every ripple turns a whole number of times in 20π s, so the wrap is seamless)
  // the sea only shines with sunlight: a flat plane would turn the moon's reflection into a glowing blob
  water.material.specular.setHex(0x9fc4d6).multiplyScalar(1-night);
}
export {SEA_Y,SHORE_OZ,PAVE,shoreType,sandY,coastD,SIDE_FACE,coastKind,coastY,SHORE_TURN,turnKit,palm,palm0,walkway,
  promenade,beach,shore,ROCKS,coastBlock,rockEdge,boulder,railing,makeWaterTex,waterTex,water,LM,landData,landTex,
  LANDMAP_U,LAND_GLSL,landKey,updateLandMap,landClip,WATER_SNAP,WATER_U,updateWater,noZebra};

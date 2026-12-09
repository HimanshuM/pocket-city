/* ---------- bus depots ---------- */
import {CH,hash2,pick,rng} from './util.js';
import {CITIES,cityAt,isLand,roadLand} from './worldplan.js';
import {CUSTOM,districtAt,lamp,solid,tree} from './world.js';
import {HOME_B} from './landmarks.js';
import {SHORE_TURN,turnKit} from './coast.js';
import {bakePerson} from './cruise.js';
import {parkwayAt,roadOpen} from './parkway.js';
import {blvdSide} from './boulevard.js';
import {HW_BLOCKS,linkAt} from './highway.js';
import {RIV_BLOCKS} from './river.js';
import {castleTouch} from './castle.js';
import {gptAt} from './terminus.js';
import {ML_STB,mlRail} from './mltrack.js';
import {bakeCar} from './cars.js';
import {BUS_LINES,BUS_STOPS} from './bus.js';
import {AGLYPH,DEPOT_BOARD,airportAt,interStopsAt,seat,terBlock} from './index.js';  // (files loaded later: index.js runs every module in order)
// Every town has a bus depot, the cities two or three in different parts (DEPOT_N), each one block: a garage shed
// with buses inside and parked in rows in the yard, an office, a bus wash, and at the front a waiting hall with a
// ticket office, benches and a departures board, open onto the bay on the street where the intercity buses stop
// (js/intercity.js). setupDepots (boot, after the bus lines) picks the blocks: in a town, one beside its green on a
// main street; in a city, the block nearest each of a few points spread round its middle, out of downtown. A depot
// faces its bay street, the street with the depot on its right (D.side: 0 south, 1 east, 2 north, 3 west, as
// turnKit's faces); the layout is drawn facing south and turned (depotBlock).
const DEPOTS=[],DEPOT_AT=new Map();  // all depots; block key -> depot
const DEPOT_N={pocket:3,kings:3,bright:3,linden:2,amber:2};  // depots in each city (a town has one)
// the bay street on side s of block (bx, bz): the street along that side, driven with the block on its right
const depotBay=(bx,bz,s)=>[{node:[bx+1,bz+1],d:[-1,0]},{node:[bx+1,bz],d:[0,1]},{node:[bx,bz],d:[1,0]},{node:[bx,bz+1],d:[0,-1]}][s];
// the block across that street
const depotAcross=(bx,bz,s)=>[[bx,bz+1],[bx+1,bz],[bx,bz-1],[bx-1,bz]][s];
function depotBlockOk(cx,cz,C){const key=cx+','+cz;
  if(cityAt(cx,cz)!==C||!isLand(cx,cz)||CUSTOM[key]||DEPOT_AT.has(key)||blvdSide(cx,cz))return false;
  if(['green','shore','quay','coast','castle','downtown','country'].includes(districtAt(cx,cz)))return false;
  if(RIV_BLOCKS.has(key)||mlRail(cx,cz)||ML_STB.has(key)||parkwayAt(cx,cz)||airportAt(cx,cz)||gptAt(cx,cz)||HW_BLOCKS.has(key)||terBlock(cx,cz)||castleTouch(cx,cz))return false;
  if(cx===HOME_B[0]&&cz===HOME_B[1])return false;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(DEPOT_AT.has((cx+i)+','+(cz+j)))return false;  // (never next to another depot)
  return true;}
// can side s be the bay: an open street, nothing across it that a bus shouldn't stand by (a river's bridge, a level
// crossing), and no city bus stop on it already
function depotBayOk(cx,cz,s){const {node,d}=depotBay(cx,cz,s),[ax,az]=depotAcross(cx,cz,s);
  if(!roadLand(node,d)||!roadOpen(node,d)||linkAt(node,d))return false;
  if(RIV_BLOCKS.has(ax+','+az)||mlRail(ax,az)||ML_STB.has(ax+','+az))return false;
  return !_stopOn.has(node+'|'+d);}
const _stopOn=new Set();  // ('node|d' of every street a city bus stops on: filled by setupDepots)
const COMPASS=['East','Southeast','South','Southwest','West','Northwest','North','Northeast'];
function setupDepots(){
  for(const st of BUS_STOPS)_stopOn.add(st.node+'|'+st.d);
  for(const C of CITIES){if(C.estate)continue;  // (none on Goldcrest Island)
    const r=C.rects[0],g=[Math.floor(C.c[0]),Math.floor(C.c[1])],n=C.town?1:DEPOT_N[C.id]||2,R=rng(hash2(C.c[0]*7+3,C.c[1]*11-5));
    const cands=[];for(const rc of C.rects)for(let cx=rc[0];cx<=rc[2];cx++)for(let cz=rc[1];cz<=rc[3];cz++)cands.push([cx,cz]);
    // a town: beside the green, its bay on one of the main streets (the ones round the green)
    const townScore=(cx,cz,s)=>{const {node,d}=depotBay(cx,cz,s),main=d[0]?node[1]===g[1]||node[1]===g[1]+1:node[0]===g[0]||node[0]===g[0]+1;
      return (main?0:6)+Math.abs(Math.hypot(cx-g[0],cz-g[1])-1.6)*2+hash2(cx*5+s,cz*3)%100/400;};
    const targets=C.town?[null]:Array.from({length:n},(_,i)=>{const a=R()*0.6+i*2*Math.PI/n+(C.id==='pocket'?-1.2:0);
      return [C.c[0]+Math.cos(a)*(r[2]-r[0])*0.3,C.c[1]+Math.sin(a)*(r[3]-r[1])*0.3];});
    for(const T of targets){let best=null;
      for(const [cx,cz] of cands){if(T&&Math.abs(cx+0.5-T[0])+Math.abs(cz+0.5-T[1])>10||!depotBlockOk(cx,cz,C))continue;  // (in a city, only blocks near the point)
        for(let s=0;s<4;s++){if(!depotBayOk(cx,cz,s))continue;
          const sc=T?Math.hypot(cx+0.5-T[0],cz+0.5-T[1])-(districtAt(cx,cz)==='industrial'?1.5:0)+s*0.01:townScore(cx,cz,s);
          if(!best||sc<best.sc)best={cx,cz,s,sc};}}
      if(!best){console.warn('no room for a bus depot in '+C.name);continue;}
      const {cx,cz,s}=best,a=Math.atan2(cz+0.5-C.c[1],cx+0.5-C.c[0]),dir=COMPASS[((Math.round(a/(Math.PI/4))%8)+8)%8];
      const D={id:C.id+(C.town?'':'-'+dir.toLowerCase()),city:C,cx,cz,side:s,bay:depotBay(cx,cz,s),
        name:C.town?C.name+' Bus Depot':C.name+' '+dir+' Depot',x:(cx+0.5)*CH,z:(cz+0.5)*CH};
      if(DEPOTS.some(o=>o.name===D.name)){D.name=C.name+' Depot '+(DEPOTS.filter(o=>o.city===C).length+1);D.id+=DEPOTS.length;}
      {const [a,b]=SHORE_TURN[s](-21,12);D.counter=[D.x+a,D.z+b];}  // (where you stand at the ticket office's window: as depotBlock lays it out)
      DEPOTS.push(D);DEPOT_AT.set(cx+','+cz,D);}}
}
// a depot's canonical layout (facing south) turned into the block: T(x, z) as turnKit turns it
const depotT=D=>SHORE_TURN[D.side];

/* ---- the block ---- */
const DEPOT_COLS={shed:0xc9c3b6,roof:0x6f7880,door:0x2a2d33,yard:0x55585e,hall:0x8f9aa6,brick:0xb5654a};
function depotBlock(k,D){
  k.type='depot';const K=turnKit(k,D.side),{P,G,B}=K,T=depotT(D),r=rng(hash2(D.cx*13+1,D.cz*17+2));
  // (a few things turnKit doesn't turn: the indoor lights, the clerk's window)
  const W=(x,z)=>{const [a,b]=T(x,z);return [k.ox+a,k.oz+b];};
  // the yard: tarmac with painted bays
  P.box(14,0.2,-4,32,0.04,52,DEPOT_COLS.yard);
  for(let x=-1;x<=29;x+=4.5)P.box(x,0.24,12,0.12,0.01,13,0xe8e4d8);
  // the garage shed: three bays under three gables, big doors to the yard, buses inside
  const sx0=-2,sx1=30,sz0=-30,sz1=2,H=7.5;
  P.box(14,0.2,sz0+0.3,32,H,0.6,DEPOT_COLS.shed);P.box(sx0+0.3,0.2,-14,0.6,H,32,DEPOT_COLS.shed);P.box(sx1-0.3,0.2,-14,0.6,H,32,DEPOT_COLS.shed);
  solid(K,14,sz0+0.3,16,0.3,H);solid(K,sx0+0.3,-14,0.3,16,H);solid(K,sx1-0.3,-14,0.3,16,H);
  const doors=[3.3,14,24.7];  // door middles (5.6 wide, 5.6 tall)
  {let x=sx0;for(const dx of [...doors,sx1+2.8]){const a=x,b=Math.min(sx1,dx-2.8);if(b>a){P.box((a+b)/2,0.2,sz1-0.3,b-a,H,0.6,DEPOT_COLS.shed);solid(K,(a+b)/2,sz1-0.3,(b-a)/2,0.3,H);}x=dx+2.8;}}
  for(const dx of doors){P.box(dx,5.8,sz1-0.3,5.6,H-5.6,0.6,DEPOT_COLS.shed);P.box(dx,5.6,sz1+0.05,6,0.2,0.3,0x8a8f96);}  // over the doors
  P.box(14,0.2,-14,31,0.03,31,0x3b3e44);  // the floor inside
  for(const gx of [3.33,14,24.67])P.roof(gx,H+0.2,-14,10.67,2.6,32.4,DEPOT_COLS.roof,false,DEPOT_COLS.shed);
  {const y=H+0.2;k.I.quad([[-2,-30],[30,-30],[30,2],[-2,2]].map(([x,z])=>{const [a,b]=T(x,z);return [a,y,b];}),[0,1,0],0x8a8f96);}  // (the shed's ceiling)
  // the depot's name in lights over the doors
  {const t=D.name.toUpperCase(),c=Math.min(0.29,30/(t.length*4));signText(G,t,14,5.95,sz1+0.02,c,0xfff1c8);}
  // buses: three inside, a row in the yard (built into the block's mesh: they're scenery)
  const cols=[...BUS_LINES.filter(L=>L.ok&&!L.inter).map(L=>L.col),INTER_COL];
  // (they show NOT IN SERVICE; D.parked: where they are, for the hint that coaches leave from the bay)
  D.parked=[];const park=(x,z)=>{bakedBus(K,x,z,pick(cols,r));D.parked.push(W(x,z));};
  for(const dx of doors)if(r()<0.85)park(dx,-14);
  for(let x=1.25,i=0;x<29;x+=4.5,i++)if(r()<0.7)park(x,12);
  // the office (staff), with the bus wash beside it
  B.box(-20,0.2,-22,18,7,14,0xd8d2c6,'brick');P.box(-20,7.2,-22,18.4,0.3,14.4,0x5c6168);solid(K,-20,-22,9,7,7.2);
  for(const x of [-25,-15])P.box(x,0.2,-14.9,1.2,2.2,0.1,0x3a3e44);
  P.box(-6,0.2,-24,0.4,5,0.4,0x9aa0a8);P.box(-6,0.2,-6,0.4,5,0.4,0x9aa0a8);P.box(-6,5,-15,0.6,0.5,19,0x2f7fbf);  // the wash: a gantry with brushes
  for(const z of [-20,-15,-10])P.box(-6,0.4,z,1.6,4.2,1.2,0x3b7fd0);solid(K,-6,-15,0.8,9.5,5.5);
  // fences round the yard
  P.box(18.5,0.2,20.4,23,1.6,0.12,0x8d9299);solid(K,18.5,20.4,11.5,0.1,1.6);  // (the fence between the yard and the front, with the gate)
  P.box(3,0.2,27.2,8,0.04,13.6,DEPOT_COLS.yard);for(const x of [-0.6,6.6]){P.box(x,0.2,20.4,0.35,2.2,0.35,0x5c6168);solid(K,x,20.4,0.18,0.18,2.2);}  // the gate (open) and the driveway out across the pavement
  P.box(6.4,0.2,19.6,0.08,1.6,1.6,0x8d9299);P.box(-0.4,0.2,19.6,0.08,1.6,1.6,0x8d9299);  // (the gate's leaves, swung in)
  P.box(-2,0.2,11,0.12,1.6,18,0x8d9299);solid(K,-2,11,0.1,9,1.6);
  P.box(20,0.2,25,20,0.1,9,0x7fb35f);for(const x of [12,20,28])tree(K,x,25);  // planting between the fence and the pavement
  // the waiting hall: a roof over benches open to the bay, its back wall with the departures board, the ticket office
  const hx0=-30,hx1=-4,hz0=8,hz1=30,hh=3.8;
  P.box((hx0+hx1)/2,0.2,(hz0+hz1)/2,hx1-hx0,0.05,hz1-hz0,0xd8d3c8);  // its floor
  P.box((hx0+hx1)/2,0.2,hz0+0.3,hx1-hx0,hh,0.6,DEPOT_COLS.brick);solid(K,(hx0+hx1)/2,hz0+0.3,(hx1-hx0)/2,0.3,hh);
  P.box(hx0+0.3,0.2,(hz0+hz1)/2-4,0.6,hh,hz1-hz0-8,DEPOT_COLS.brick);solid(K,hx0+0.3,(hz0+hz1)/2-4,0.3,(hz1-hz0-8)/2,hh);
  P.box((hx0+hx1)/2,hh+0.2,(hz0+hz1)/2+1.6,hx1-hx0+0.6,0.35,hz1-hz0+3.4,0xeceae4);  // the roof, out over the pavement to the bay
  P.box((hx0+hx1)/2,hh+0.55,(hz0+hz1)/2+1.6,hx1-hx0+0.8,0.18,hz1-hz0+3.6,INTER_COL);
  // (a box has no bottom face, so the roofs get an underside: a face looking down, lit as if up, on the indoor mesh)
  const under=(x0,z0,x1,z1,y,col)=>k.I.quad([[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>{const [a,b]=T(x,z);return [a,y,b];}),[0,1,0],col);
  under(-30.3,7.9,-3.7,33.3,hh+0.2,0xdedad2);
  P.box(4,hh+0.2,31.6,15.4,0.35,3.4,0xeceae4);P.box(4,hh+0.55,31.6,15.6,0.18,3.6,INTER_COL);under(-3.7,29.9,11.7,33.3,hh+0.2,0xdedad2);  // (and over the third bay)
  P.box(11,0.2,30.2,0.3,hh,0.3,0x6b6f7a);solid(K,11,30.2,0.15,0.15,hh);
  for(const x of [-28,-17,-6])for(const z of [16,29.6]){P.box(x,0.2,z,0.3,hh,0.3,0x6b6f7a);solid(K,x,z,0.15,0.15,hh);}
  for(const x of [-24,-16,-8])for(const z of [14,22])G.box(x,hh+0.12,z,3,0.08,1,0xffffff);  // lights under the roof
  for(const [x,z] of [[-20,13],[-20,22],[-11,13],[-11,22]]){const [wx,wz]=W(x,z);k.hlamps.push(wx,hh,wz,9,0.3);}
  for(const z of [17,20.5,24])for(const x of [-14,-8]){P.box(x,0.2,z,4,0.45,0.6,0x8a5a3a);P.box(x,0.65,z-0.3,4,0.5,0.1,0x8a5a3a);solid(K,x,z,2,0.3,0.6);seat(K,K.ox+x-1.7,K.oz+z+0.05,K.ox+x+1.7,K.oz+z+0.05,0.65,0,1);}
  // the arrivals and departures board on the back wall: its frame here, the live board itself is js/intercity.js (DEPOT_BOARD)
  P.box(DEPOT_BOARD.x,DEPOT_BOARD.y-DEPOT_BOARD.h/2-0.12,hz0+0.68,DEPOT_BOARD.w+0.3,DEPOT_BOARD.h+0.24,0.12,0x15171a);
  // over the bay, on the front of the roof: the routes that call here
  // a post at each line's bay, just ahead of where its coach stands: the bay's number and the route, lit
  for(const L of D.lines||[]){const st=L.stops.find(s=>s.depot===D),px=34-st.s-6.5;
    P.box(px,0.2,33.3,0.12,2.3,0.12,0x5c6168);P.box(px,2.5,33.3,1.1,1.05,0.1,INTER_COL);solid(K,px,33.3,0.08,0.08,3.5);
    for(const [z,f] of [[33.36,'+z'],[33.24,'-z']]){signText(G,'BAY '+st.bay,px,3.2,z,0.05,0xffffff,f);signText(G,L.name,px,2.62,z,0.1,0xffd75e,f);}}
  {const R=[...new Set(interStopsAt(D).map(st=>st.line.name))],t=R.length?'COACHES  '+R.join(' '):'CITY BUSES ONLY';
    P.box(-17,hh+0.73,33.1,Math.min(25,t.length*4*0.13+1),0.95,0.14,0x15171a);signText(G,t,-17,hh+0.86,33.18,0.13,0xffd75e);}
  // the ticket office: a booth with a window onto the hall, a clerk behind it
  P.box(-26,0.2,12,7,3,7,0xe4ded2);P.box(-26,3.2,12,7.4,0.25,7.4,INTER_COL);solid(K,-26,12,3.5,3.5,3.2);
  P.box(-22.47,1.1,12,0.06,1.2,3.2,0x9fc3d8);G.box(-22.44,2.45,12,0.05,0.35,3,0xfff6ea);signText(G,'TICKETS',-22.42,2.5,12,0.05,0x1f6b4a,'+x');
  bakePerson(K.P,-23.6,0.2,12,1,0,'stand',r,[0x2f6a4a,0x1d2a3a,null]);
  P.box(-22.2,0.95,12,0.4,0.08,3,0xb9b2a5);  // the counter's ledge
  // people waiting on the benches and standing about
  for(const [x,z] of [[-15,17.2],[-9,20.7],[-13,24.2]])if(r()<0.8)bakePerson(K.P,x,0.2,z+0.05,0,1,'sit',r,null,0.65);
  for(const [x,z,fx,fz] of [[-18,27,0,1],[-7,26,0,1],[-21,12,-1,0]])if(r()<0.6)bakePerson(K.P,x,0.2,z,fx,fz,'stand',r);
  lamp(K,-2.6,26);lamp(K,29,3.5);lamp(K,-1,3.5);
}
const INTER_COL=0x1f6b4a;  // the intercity buses' green
// lit block letters (AGLYPH) on a face: middle (x, y bottom, z), the face looking along face ('+z', '-z', '+x', '-x')
function signText(G,str,x,y,z,c,col,face='+z'){const cols=str.length*4-1,nx=face[1]==='x'?(face[0]==='+'?1:-1):0,nz=nx?0:face[0]==='+'?1:-1,rx=nz,rz=-nx;let a=-cols*c/2;  // (right as you read it)
  for(const ch of str){const g=AGLYPH[ch];
    if(g)for(let r=0;r<5;r++){let run=-1;for(let cl=0;cl<=3;cl++){const on=cl<3&&g[r*3+cl]==='1';
        if(on&&run<0)run=cl;if(!on&&run>=0){const m=a+(run+cl)/2*c,len=(cl-run)*c;
          G.box(x+rx*m,y+(4-r)*c,z+rz*m,rx?len:0.02,c,rz?len:0.02,col);run=-1;}}}
    a+=4*c;}}
// a bus as scenery: its model and wheels built into the block, facing -z, its middle at (x, z)
function bakedBus(K,x,z,col){
  bakeCar(K.P,'bus',col,x,0.2,z,0);  // (the low-detail model and its wheels: js/cars.js)
  signText(K.G,'NOT IN SERVICE',x,2.92,z-6.065,0.038,0xffb21e,'-z');signText(K.G,'NOT IN SERVICE',x,2.9,z+6.1,0.028,0xffb21e,'+z');  // (its signs: front and back)
  solid(K,x,z,1.25,6,3.4);}
// for the skyline (js/skyline.js): the shed and the hall as boxes
function depotFar(D,add){const T=depotT(D),box=(x0,z0,x1,z1,h)=>{const [a,b]=T((x0+x1)/2,(z0+z1)/2),odd=D.side&1;add(a,0,b,odd?z1-z0:x1-x0,h,odd?x1-x0:z1-z0);};
  box(-2,-30,30,2,9.5);box(-30,8,-4,30,4);box(-29,-29,-11,-15,7.2);}
export {DEPOTS,DEPOT_AT,DEPOT_N,depotBay,depotAcross,depotBlockOk,depotBayOk,_stopOn,COMPASS,setupDepots,depotT,
  DEPOT_COLS,depotBlock,INTER_COL,signText,bakedBus,depotFar};

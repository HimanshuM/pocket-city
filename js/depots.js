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
  if(D.city.town)return depotOld(k,D);  // (a town's: an old brick coach station)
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
/* ---- a town's depot: an old coach station. The same plan as a city's (the bay, the ticket window D.counter, the board
   and the benches are where js/intercity.js expects them), built as a market town would have it: a brick garage under
   three slate gables with timber doors folded back, a cobbled yard behind brick walls, the office a brick house with
   chimneys, petrol pumps where a city has its bus wash, and the waiting hall a canopy on iron columns with a
   valance of pointed boards, hanging lamps, a clock, a timber booking office, luggage on a barrow ---- */
const DEPOT_OLD={brick:0x9a5b45,dark:0x7f4a39,slate:0x4f565c,stone:0xb9b2a2,green:0x24452f,cream:0xe9dfc6,cobble:0x8a857c,iron:0x1e2022};
function depotOld(k,D){
  k.type='depot';const K=turnKit(k,D.side),{P,G,B}=K,T=depotT(D),r=rng(hash2(D.cx*13+1,D.cz*17+2)),C=DEPOT_OLD;
  const W=(x,z)=>{const [a,b]=T(x,z);return [k.ox+a,k.oz+b];};
  const under=(x0,z0,x1,z1,y,col)=>k.I.quad([[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>{const [a,b]=T(x,z);return [a,y,b];}),[0,1,0],col);
  // a brick wall with a stone coping (solid)
  const wall=(x,z,sx,sz,h=1.7)=>{P.box(x,0.2,z,sx,h,sz,C.brick);P.box(x,0.2+h,z,sx+0.12,0.1,sz+0.12,C.stone);solid(K,x,z,sx/2,sz/2,h+0.1);};
  P.box(14,0.2,-4,32,0.04,52,C.cobble);  // the yard: cobbles
  // the garage: brick, three bays under three slate gables, each with a round window; timber doors folded back
  const sx0=-2,sx1=30,sz0=-30,sz1=2,H=6.2,doors=[3.3,14,24.7];
  P.box(14,0.2,sz0+0.3,32,H,0.6,C.brick);P.box(sx0+0.3,0.2,-14,0.6,H,32,C.brick);P.box(sx1-0.3,0.2,-14,0.6,H,32,C.brick);
  solid(K,14,sz0+0.3,16,0.3,H);solid(K,sx0+0.3,-14,0.3,16,H);solid(K,sx1-0.3,-14,0.3,16,H);
  {let x=sx0;for(const dx of [...doors,sx1+2.8]){const a=x,b=Math.min(sx1,dx-2.8);if(b>a){P.box((a+b)/2,0.2,sz1-0.3,b-a,H,0.6,C.brick);P.box((a+b)/2,0.2,sz1-0.25,b-a+0.1,0.5,0.7,C.stone);solid(K,(a+b)/2,sz1-0.3,(b-a)/2,0.3,H);}x=dx+2.8;}}
  for(const dx of doors){P.box(dx,4.9,sz1-0.3,5.6,H-4.7,0.6,C.brick);P.box(dx,4.7,sz1-0.26,6.1,0.32,0.7,C.stone);
    for(const s of [-1,1]){P.box(dx+s*2.86,0.2,sz1+1.35,0.12,4.4,2.7,C.green);for(const y of [1.1,3.3])P.box(dx+s*2.86,y,sz1+1.35,0.16,0.16,2.7,C.iron);}}
  P.box(14,0.2,-14,31,0.03,31,0x4a4640);
  for(const gx of [3.33,14,24.67]){P.roof(gx,H+0.2,-14,10.67,3.1,32.4,C.slate,false,C.brick);
    P.tube(gx,H+1.25,sz1+0.02,gx,H+1.25,sz1+0.1,0.75,0.75,C.stone,12);P.tube(gx,H+1.25,sz1+0.1,gx,H+1.25,sz1+0.12,0.58,0.58,0x23272c,12);
    for(const s of [-1,1]){const v=[[gx+s*5.34,H+0.2,sz1+0.22],[gx,H+3.3,sz1+0.22],[gx,H+3.0,sz1+0.22],[gx+s*5.0,H+0.2,sz1+0.22]];P.quad(s>0?v:v.reverse(),[0,0,1],C.cream);}}  // (bargeboards)
  {const y=H+0.2;k.I.quad([[-2,-30],[30,-30],[30,2],[-2,2]].map(([x,z])=>{const [a,b]=T(x,z);return [a,y,b];}),[0,1,0],0x8a8478);}
  // the name on a painted board over the doors
  {const t=D.name.toUpperCase(),c=Math.min(0.15,28/(t.length*4));P.box(14,5.12,sz1+0.08,t.length*4*c+1.2,c*5+0.34,0.12,C.green);signText(G,t,14,5.29,sz1+0.16,c,0xf3e6bd);}
  // buses: in the garage and in a row in the yard
  const cols=[...BUS_LINES.filter(L=>L.ok&&!L.inter).map(L=>L.col),INTER_COL];
  D.parked=[];const park=(x,z)=>{bakedBus(K,x,z,pick(cols,r));D.parked.push(W(x,z));};
  for(const dx of doors)if(r()<0.85)park(dx,-14);
  for(let x=1.25,i=0;x<29;x+=4.5,i++)if(r()<0.55)park(x,12);
  // the office: a brick house under a slate roof, chimneys at both ends, a painted door with a lamp
  B.box(-20,0.2,-22,18,7,14,0xc9b8a2,'brick');P.roof(-20,7.2,-22,18.6,3.4,14.6,C.slate,true,0xb08a72);solid(K,-20,-22,9,7,7.2);
  for(const x of [-27.6,-12.4]){P.box(x,7.2,-22,0.9,4.3,1.3,C.dark);P.box(x,11.5,-22,1.05,0.14,1.45,C.stone);for(const z of [-22.3,-21.7])P.cyl(x,11.64,z,0.16,0.4,0xb5613c,7,0.13);}
  P.box(-20,0.2,-14.92,1.2,2.3,0.12,C.green);P.box(-20,2.5,-14.9,1.7,0.14,0.5,C.stone);P.box(-20,0.2,-14.5,1.8,0.12,0.9,C.stone);G.blob(-18.9,2.05,-14.8,0.26,0.3,0.26,0xfff1c8,{seg:6,rings:4,dark:1});
  // petrol pumps on an island, a store beside them, drums and tyres
  P.box(-6,0.2,-15,1.6,0.18,7,C.stone);
  for(const z of [-17,-13]){P.box(-6,0.38,z,0.6,1.5,0.5,0xa8231f);P.box(-6,1.88,z,0.5,0.1,0.42,C.cream);P.cyl(-6,1.98,z,0.06,0.18,C.iron,6);G.blob(-6,2.12,z,0.42,0.42,0.42,0xfff6dc,{seg:8,rings:5,dark:1});P.box(-5.66,0.9,z,0.06,0.7,0.06,C.iron);}
  solid(K,-6,-15,0.8,3.5,2.4);
  P.box(-6,0.2,-25,3.4,2.6,4,C.brick);P.roof(-6,2.8,-25,3.8,1.2,4.4,C.slate,false,C.brick);P.box(-4.28,0.2,-25,0.08,2.0,1.1,C.green);solid(K,-6,-25,1.7,2,3);
  for(const [x,z,c] of [[-8.6,-8.5,0x2f5a8a],[-8.6,-7.5,0xa8231f],[-7.7,-8,0x3a3d42]]){P.cyl(x,0.2,z,0.3,0.9,c,9);solid(K,x,z,0.3,0.3,1.1);}
  for(let i=0;i<4;i++)P.cyl(-8.3,0.2+i*0.22,-5.6,0.42,0.2,0x1c1d1f,10);
  solid(K,-8.3,-5.6,0.42,0.42,1.1);
  // brick walls round the yard, the gate between stone-capped piers, its iron leaves swung in
  wall(18.5,20.4,23,0.3);wall(-2,11,0.3,18);
  P.box(3,0.2,27.2,8,0.04,13.6,C.cobble);
  for(const x of [-0.6,6.6]){P.box(x,0.2,20.4,0.7,2.5,0.7,C.brick);P.box(x,2.7,20.4,0.86,0.14,0.86,C.stone);P.blob(x,2.84,20.4,0.46,0.46,0.46,C.stone,{seg:8,rings:5});solid(K,x,20.4,0.35,0.35,2.9);}
  for(const x of [6.2,-0.2]){P.box(x,0.3,19.2,0.06,1.7,2.4,C.iron);P.box(x,1.95,19.2,0.1,0.08,2.4,C.iron);}
  // a lawn with trees and a border of flowers between the wall and the pavement
  P.box(20,0.2,25,20,0.1,9,0x7fb35f);for(const x of [12,20,28])tree(K,x,25);
  P.box(20,0.2,21,19,0.16,0.9,0x5a4636);for(let x=11;x<29.4;x+=0.55)P.blob(x,0.3,21+(r()-0.5)*0.3,0.42,0.36,0.42,pick([0xd8362f,0xe86aa0,0xe8b830,0xf2f2f2,0x9a5fd0],r),{seg:6,rings:3,lump:0.15});
  // the waiting hall: brick walls at the back and side, a canopy out over the pavement to the bays on iron columns
  const hx0=-30,hx1=-4,hz0=8,hz1=30,hh=3.8;
  P.box((hx0+hx1)/2,0.2,(hz0+hz1)/2,hx1-hx0,0.05,hz1-hz0,C.stone);
  P.box((hx0+hx1)/2,0.2,hz0+0.3,hx1-hx0,hh,0.6,C.brick);solid(K,(hx0+hx1)/2,hz0+0.3,(hx1-hx0)/2,0.3,hh);
  P.box(hx0+0.3,0.2,(hz0+hz1)/2-4,0.6,hh,hz1-hz0-8,C.brick);solid(K,hx0+0.3,(hz0+hz1)/2-4,0.3,(hz1-hz0-8)/2,hh);
  P.box(-17,0.2,hz0+0.64,26,1.1,0.08,C.green);P.box(-17,1.3,hz0+0.66,26,0.08,0.12,C.cream);  // (a painted dado along the back wall)
  // the canopy: a deck with a fascia, and a valance of pointed boards along its edges
  const roofs=[[-30.3,7.9,-3.7,33.3],[-3.7,29.9,11.7,33.3]];
  for(const [x0,z0,x1,z1] of roofs){P.box((x0+x1)/2,hh+0.2,(z0+z1)/2,x1-x0,0.22,z1-z0,0x5f666b);under(x0,z0,x1,z1,hh+0.2,C.cream);}
  const val=(x0,z0,x1,z1)=>{const L=Math.hypot(x1-x0,z1-z0),n=Math.round(L/0.42),ax=x1!==x0;P.box((x0+x1)/2,hh+0.12,(z0+z1)/2,ax?L:0.1,0.34,ax?0.1:L,C.green);
    for(let i=0;i<n;i++){const t=(i+0.5)/n,h=i&1?0.3:0.42;P.box(x0+(x1-x0)*t,hh+0.12-h,z0+(z1-z0)*t,ax?L/n-0.04:0.06,h,ax?0.06:L/n-0.04,C.cream);}};
  val(-30.3,33.3,11.7,33.3);val(-30.3,7.9,-30.3,33.3);val(11.7,29.9,11.7,33.3);val(-3.7,7.9,-3.7,29.9);
  const col=(x,z)=>{P.cyl(x,0.2,z,0.24,0.5,C.green,8,0.16);P.cyl(x,0.7,z,0.11,hh-1.0,C.green,8,0.09,{top:false});P.cyl(x,hh-0.3,z,0.09,0.5,C.green,8,0.3,{top:false});solid(K,x,z,0.2,0.2,hh);};
  col(11,30.2);for(const x of [-28,-17,-6])for(const z of [16,29.6])col(x,z);
  // hanging lamps, a clock out over the pavement
  for(const x of [-24,-16,-8])for(const z of [14,22]){P.box(x,hh-0.25,z,0.03,0.45,0.03,C.iron);P.cyl(x,hh-0.36,z,0.3,0.12,C.green,8,0.08);G.blob(x,hh-0.6,z,0.3,0.28,0.3,0xfff1c8,{seg:8,rings:5,dark:1});}
  for(const [x,z] of [[-20,13],[-20,22],[-11,13],[-11,22]]){const [wx,wz]=W(x,z);k.hlamps.push(wx,hh,wz,9,0.3);}
  P.box(-17,hh-0.5,31.4,0.06,0.7,0.06,C.iron);P.tube(-17,hh-0.95,31.22,-17,hh-0.95,31.58,0.46,0.46,C.green,12,{bot:true});
  for(const [z0,z1] of [[31.58,31.6],[31.22,31.2]]){P.tube(-17,hh-0.95,z0,-17,hh-0.95,z1,0.38,0.38,0xf3eedd,12);}
  for(const [z,s] of [[31.61,1],[31.19,-1]]){P.box(-17,hh-0.95,z,0.03,0.3,0.004,C.iron);P.box(-17+s*0.1,hh-0.965,z,0.2,0.03,0.004,C.iron);}
  // benches (to sit on), the frame of the board
  for(const z of [17,20.5,24])for(const x of [-14,-8]){P.box(x,0.6,z,4,0.06,0.6,0x7a5636);P.box(x,0.65,z-0.3,4,0.55,0.08,0x7a5636);for(const a of [-1.9,0,1.9])P.box(x+a,0.2,z,0.1,0.4,0.56,C.iron);
    solid(K,x,z,2,0.3,0.6);seat(K,K.ox+x-1.7,K.oz+z+0.05,K.ox+x+1.7,K.oz+z+0.05,0.65,0,1);}
  P.box(DEPOT_BOARD.x,DEPOT_BOARD.y-DEPOT_BOARD.h/2-0.16,hz0+0.68,DEPOT_BOARD.w+0.4,DEPOT_BOARD.h+0.32,0.12,0x3a2a1c);
  // a post at each line's bay, and over the pavement the routes that call here
  for(const L of D.lines||[]){const st=L.stops.find(s=>s.depot===D),px=34-st.s-6.5;
    P.cyl(px,0.2,33.3,0.07,2.3,C.green,6);P.box(px,2.5,33.3,1.1,1.05,0.1,INTER_COL);P.blob(px,3.55,33.3,0.16,0.2,0.16,C.green,{seg:6,rings:4});solid(K,px,33.3,0.08,0.08,3.5);
    for(const [z,f] of [[33.36,'+z'],[33.24,'-z']]){signText(G,'BAY '+st.bay,px,3.2,z,0.05,0xffffff,f);signText(G,L.name,px,2.62,z,0.1,0xffd75e,f);}}
  {const R=[...new Set(interStopsAt(D).map(st=>st.line.name))],t=R.length?'COACHES  '+R.join(' '):'NO COACHES';
    P.box(-17,hh+0.5,33.1,Math.min(25,t.length*4*0.13+1.2),0.95,0.14,C.green);P.box(-17,hh+0.46,33.12,Math.min(25,t.length*4*0.13+1.4),1.03,0.08,C.cream);signText(G,t,-17,hh+0.63,33.18,0.13,0xf3e6bd);}
  // the booking office: a timber booth, cream over green, a window with a ledge, the clerk behind it
  P.box(-26,0.2,12,7,3,7,C.cream);P.box(-26,0.2,12,7.06,1.05,7.06,C.green);P.box(-26,3.2,12,7.5,0.22,7.5,C.green);solid(K,-26,12,3.5,3.5,3.2);
  for(const z of [8.53,15.47])P.box(-22.5,0.2,z,0.16,3,0.16,C.green);
  P.box(-22.47,1.25,12,0.06,1.15,2.6,0x2a2f33);for(const z of [10.7,13.3])P.box(-22.44,1.25,z,0.1,1.2,0.1,C.green);P.box(-22.44,2.4,12,0.1,0.1,2.8,C.green);
  P.box(-22.44,2.6,12,0.08,0.42,3.0,C.green);signText(G,'TICKETS',-22.39,2.68,12,0.05,0xf3e6bd,'+x');
  bakePerson(K.P,-23.6,0.2,12,1,0,'stand',r,[0x2f6a4a,0x1d2a3a,null]);P.box(-22.2,1.17,12,0.4,0.08,2.8,0x7a5636);
  // luggage on a barrow, milk churns for the first coach
  P.box(-6.5,0.55,12.5,1.1,0.08,2.0,0x7a5636);for(const [x,z] of [[-7,11.8],[-6,11.8],[-7,13.2],[-6,13.2]])P.tube(x,0.42,z,x+(x<-6.5?-0.06:0.06),0.42,z,0.22,0.22,C.iron,8,{bot:true});
  P.box(-6.5,0.63,12.1,0.8,0.5,0.55,0x6a4a2a);P.box(-6.5,0.63,12.9,0.7,0.3,0.5,0x2f4f6a);P.box(-6.45,0.93,12.9,0.5,0.25,0.4,0x8a3a2a);solid(K,-6.5,12.5,0.6,1,1.2);
  for(const x of [-28.6,-27.9]){P.cyl(x,0.25,17,0.2,0.55,0x9aa2a8,9);P.cyl(x,0.8,17,0.2,0.15,0x9aa2a8,9,0.13);P.cyl(x,0.95,17,0.15,0.1,0x858d93,9);solid(K,x,17,0.2,0.2,1.1);}
  // people waiting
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
  DEPOT_COLS,depotBlock,DEPOT_OLD,depotOld,INTER_COL,signText,bakedBus,depotFar};

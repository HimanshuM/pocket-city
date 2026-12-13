/* ---------- buses ---------- */
import * as THREE from 'three';
import {CH,R0,clamp,lerp,rng} from './util.js';
import {isLand,roadLand} from './worldplan.js';
import {junctionName} from './streets.js';
import {camera,scene} from './renderer.js';
import {GB} from './geometry.js';
import {chunks,groundY,solid} from './world.js';
import {TERM_X} from './cruise.js';
import {parkwayAt,roadOpen} from './parkway.js';
import {RIV_BLOCKS} from './river.js';
import {castleTouch} from './castle.js';
import {ML_BUILT,ML_ST,mlMid} from './mainline.js';
import {gptAt} from './terminus.js';
import {mlRail} from './mltrack.js';
import {BUMP,CAR_TYPES,GLASS,carBumper,carLights,chooseNext,freeCars,legLen,makeCar,tPose,traffic,turnGeom} from './cars.js';
import {pathAt,peds} from './people.js';
import {cam,carThud,depotArrive,fadeSwap,focus,glassMat,interArrived,interHold,interPace,player,seat,seatedPerson,
  toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// Bus lines run fixed loops on the street grid (BUS_LINES: the corners of each loop). A bus is a traffic car of
// type 'bus' with c.bus set: the traffic code drives it (lanes, lights, queues, giving way), but at junctions it
// follows its line (chooseNext), it's never recycled, and busDrive makes it pull in at each stop, wait while people
// get off and on, and pull out again. Stops (BUS_STOPS) are mid-block on the kerb side, every other street of a
// line: a shelter with a bench, a sign and a timetable, drawn by the block it stands in (drawBusStops). People
// walking past a stop sometimes stop to wait (p.bus in js/people.js); when a bus stands there they walk to its front
// door and get on, and a few passengers get off and walk away. You can ride too: E by the door of a bus at a stop.
CAR_TYPES.bus={name:'Bus',top:16,accel:3,steer:0.6,grip:0.8,hw:1.25,hl:6,wr:0.5,wx:1.05,wz:4.1,pitch:0.6,cam:4,build(B,L,col){
  // three bands lofted along the bus, each a rounded box with rounded ends: the body, the windows, the white band
  // under the roof (its sides, front and back are where the signs go: BUS_SIGNS), then the roof and its air conditioning
  const seg=B.lo?6:16,band=(y0,y1,w,c,n=10)=>B.loft([[-6.02,y0+0.04,y1-0.04,w-0.1],[-5.94,y0+0.01,y1-0.01,w-0.03],[-5.78,y0,y1,w],[5.78,y0,y1,w],[5.94,y0+0.01,y1-0.01,w-0.03],[6.02,y0+0.04,y1-0.04,w-0.1]],c,{nT:n,nB:n,seg});
  band(0.32,1.52,1.25,col);band(1.46,2.66,1.22,GLASS,14);band(2.6,3.1,1.25,0xf2efe8);
  B.loft([[-5.7,2.98,3.2,1.05],[-5.5,2.98,3.26,1.15],[5.5,2.98,3.26,1.15],[5.7,2.98,3.2,1.05]],0xd9d9d9,{nT:3,nB:8,seg});
  B.blob(0,3.12,1.5,1.4,0.42,3,0xbfc3c8,{seg:B.lo?6:10,rings:3});  // the air conditioning
  for(let z=-4.6;z<=5.4;z+=1.65)for(const s of [-1,1])B.box(s*1.225,1.5,z,0.06,1.1,0.14,0xf2efe8);  // window pillars
  for(const z of [-4.35,0.9])B.box(1.24,0.35,z,0.04,2.3,1.15,0x3a4048);  // doors on the kerb side (right)
  for(const sx of [-1,1])for(const z of [-4.1,4.1])B.box(sx*1.235,0.32,z,0.04,0.78,1.3,0x1c1e22);  // the wheel arches
  carBumper(B,-6.02,0.44,1.25,BUMP,0.17,0.12);carBumper(B,6.02,0.44,1.25,BUMP,0.17,0.12);
  B.box(0,2.64,-6.02,2.34,0.38,0.07,0x15171a);B.box(0,2.62,6.02,1.74,0.3,0.06,0x15171a);  // behind the destination signs (BSB draws them)
  carLights(L,6.05,0.75,0.95,0.95,0.3);}};

const BUS_LINES=[
  {name:'1',col:0xd8362f,corners:[[-2,-2],[3,-2],[3,4],[-2,4]],buses:3},      // the city loop: downtown, the stadium, the seafront by the pier
  {name:'2',col:0x2f6fd8,corners:[[-6,-6],[6,-6],[6,1],[-6,1]],buses:4},      // crosstown: the north of the city, past the town square
  {name:'3',col:0x2e9b4f,corners:[[-13,-4],[-7,-4],[-7,4],[-13,4]],buses:3},  // westside: the western suburbs down to the sea
  {name:'4',col:0xe8892b,corners:[[4,-8],[12,-8],[12,0],[4,0]],buses:4},      // eastern: east of downtown, back along the terminus's north fence
  {name:'5',col:0x8a4fc4,corners:[[-3,-14],[2,-14],[2,-6],[-3,-6]],buses:3},  // northern: up into the far north of the city
  {name:'6',col:0x1aa6a6,corners:[[-12,2],[6,2],[6,0],[11,0],[11,4],[-12,4]],buses:5},  // seafront: round Grand Pocket Terminus, then the whole seaside road west
  {name:'7',col:0x6b8e23,corners:[[2,-104],[14,-104],[14,-89],[2,-89]],buses:3},  // Kingsford: round the market square and Kingsford Central (and over the main lines south of the station)
  {name:'8',col:0x9c5b2e,corners:[[-10,-108],[4,-108],[4,-91],[-10,-91]],buses:3},  // Kingsford west: along the Serpentine and past Kingsford West station
  {name:'9',col:0xd84f8a,corners:[[-84,-78],[-72,-78],[-72,-64],[-84,-64]],buses:3},  // Linden: downtown, over the Lind and past Linden station
  {name:'10',col:0x5c6bc0,corners:[[-92,-84],[-84,-84],[-84,-70],[-92,-70]],buses:2},  // Linden west: the garden suburbs and Linden West station
  {name:'11',col:0xc9a227,corners:[[72,-80],[86,-80],[86,-65],[72,-65]],buses:3},  // Brightwater: round the towers downtown and past Brightwater station
  {name:'12',col:0x3fa9e0,corners:[[84,-86],[97,-86],[97,-66],[84,-66]],buses:2},  // Brightwater east: out to the coast and Brightwater Airport station
  {name:'13',col:0x2a9d8f,corners:[[-2,-106],[8,-106],[8,-96],[-2,-96]],buses:2},  // Kingsford Central: the station square and the old town west of it
  {name:'14',col:0xb5452b,corners:[[11,-106],[20,-106],[20,-99],[21,-99],[21,-91],[11,-91]],buses:3},  // Kingsford east: Kingsford East and Kingsford Northeast stations
  {name:'15',col:0x7cb342,corners:[[-68,-78],[-58,-78],[-58,-68],[-68,-68]],buses:2}];  // Linden east: Linden East station
const BUS_STOP_S=43.5,BUS_DWELL=7,BUS_V=8;  // where on a street a bus stops (its middle, m from the junction), seconds at a stop, cruising speed
const BUS_STOPS=[],BUS_STOPS_BY_KEY=new Map(),BUSES=[];
const STOP_NAMES=['Elm Street','Market Row','Rose Lane','Kings Road','Baker Street','Mill Lane','Union Square','Park Avenue','Station Road','High Street',
  'Bridge Street','Town Hall Lane','Victoria Road','Albert Street','Queens Road','Oak Avenue','Garden Row','Harbour View','Hill Street','Maple Drive','Guildhall Street','North Road',
  'Willow Way','Cedar Court','Lime Street','Foundry Lane','Mint Street','Copper Row','Ash Grove','Fern Road','Brook Street','Sutton Place','Linden Walk','Pine Street',
  'Holly Road','Orchard Lane','Beech Avenue','Tannery Row','Canal Street','Wharf Road','Lark Lane','Meadow Way','Poplar Street','Salt Street','Rope Walk','Hazel Close',
  'Granary Lane','Dock Road','Iron Street','Clay Lane','Weavers Row','Birch Avenue','Spring Gardens','Sea View','Shell Road','Anchor Lane','Gull Street','Tide Way',
  'Ivy Street','Laurel Road','Hawthorn Way','Quarry Lane','Kiln Street','Forge Road','Cotton Row','Signal Street','Coach Road','Lantern Lane','Clock Street','Juniper Way',
  'Sparrow Lane','Primrose Hill','Thistle Street','Heron Way','Barley Road','Glass Street','Pottery Lane','Mason Row','Saddle Street','Ferry Road','Lock Lane','Bell Street',
  'Tower Road','Wren Close','Cherry Walk','Violet Road','Robin Lane','Cobble Street','Fountain Row','Lantern Hill','Elder Street','Swan Lane','Badger Road','Otter Way',
  'Silk Street','Paper Lane','Pepper Row','Honey Lane','Cloud Street','Harvest Road','Pebble Way','Drum Street','Lighthouse Road','Sundial Lane','Copse Road','Westgate'];
// a stop near a landmark takes its name; in a city, else, the junction ahead of it (js/streets.js); elsewhere one of these
const STOP_LANDMARKS=[[40,40,'Town Square'],[120,-40,'Pocket Tower'],[-40,40,'City Hall'],[280,-120,'Stadium'],[40,280,'Seafront'],[760,320,'Grand Pocket Terminus'],[40,330,'The Pier'],[40,120,'Home Street'],[TERM_X,320,'Cruise Terminal'],[600,-7800,'Market Square'],[-575,-1600,'Rivermeet Castle']];
// (and the stop nearest each railway station's door, within 160 m, takes the station's name: setupBusLines)
// the loop page through each line: unit steps between junctions (nodes[i] -> nodes[i+1] in direction dirs[i]),
// its stops (one every other street, on the kerb side), and where each stop's shelter, door and waiting spot are
// a stop on line L's street i (from node in direction d), on the kerb side, s along (BUS_STOP_S): where the bus stands,
// its door, the shelter, where people wait, and its place on the block's pavement loop; registered in BUS_STOPS
function busStop(L,i,node,d,s0=BUS_STOP_S){const [nx,nz]=node,[dx,dz]=d,rx=-dz,rz=dx,a=6+s0,X=nx*CH+dx*a,Z=nz*CH+dz*a;
  const st={line:L,i,node,d,s:s0,x:X+rx*4.5,z:Z+rz*4.5,door:[X+dx*4.35+rx*5.9,Z+dz*4.35+rz*5.9],
    shelter:[X+dx*4.4+rx*8.6,Z+dz*4.4+rz*8.6],wait:[X+dx*4.4+rx*7.3,Z+dz*4.4+rz*7.3],along:[dx,dz],out:[-rx,-rz],face:Math.atan2(rx,rz)};
  const cx=Math.floor(st.shelter[0]/CH),cz=Math.floor(st.shelter[1]/CH),ox=(cx+0.5)*CH,oz=(cz+0.5)*CH;st.key=cx+','+cz;
  let best=0,bd=1e9;for(let s=0;s<256;s+=0.5){const [lx,lz]=pathAt(s),dd=Math.hypot(ox+lx-st.wait[0],oz+lz-st.wait[1]);if(dd<bd){bd=dd;best=s;}}st.ls=best;st.ox=ox;st.oz=oz;
  L.stopAt[i]=st;L.stops.push(st);BUS_STOPS.push(st);if(!BUS_STOPS_BY_KEY.has(st.key))BUS_STOPS_BY_KEY.set(st.key,[]);BUS_STOPS_BY_KEY.get(st.key).push(st);
  return st;}
function setupBusLines(){
  let nameI=0;
  for(const L of BUS_LINES){
    const nodes=[],c=L.corners;
    for(let k=0;k<c.length;k++){const a=c[k],b=c[(k+1)%c.length],dx=Math.sign(b[0]-a[0]),dz=Math.sign(b[1]-a[1]),p=a.slice();
      while(p[0]!==b[0]||p[1]!==b[1]){nodes.push(p.slice());p[0]+=dx;p[1]+=dz;}}
    L.nodes=nodes;L.dirs=nodes.map((p,i)=>{const q=nodes[(i+1)%nodes.length];return [q[0]-p[0],q[1]-p[1]];});
    L.ok=L.dirs.every((d,i)=>roadOpen(nodes[i],d)&&roadLand(nodes[i],d));
    if(!L.ok)console.warn('bus line '+L.name+' crosses a closed street');
    L.stopAt={};L.stops=[];
    // every other street, skipping a street another line already stops on (same side) and blocks without a pavement
    for(let i=0,next=0;i<nodes.length;i++){if(i<next)continue;const [nx,nz]=nodes[i],[dx,dz]=L.dirs[i],rx=-dz,rz=dx,a=6+BUS_STOP_S,X=nx*CH+dx*a,Z=nz*CH+dz*a;
      const bcx=Math.floor((X+rx*8.6)/CH),bcz=Math.floor((Z+rz*8.6)/CH);
      if(BUS_STOPS.some(o=>o.node[0]===nx&&o.node[1]===nz&&o.d[0]===dx&&o.d[1]===dz)||parkwayAt(bcx,bcz)||gptAt(bcx,bcz)||!isLand(bcx,bcz)||RIV_BLOCKS.has(bcx+','+bcz)||mlRail(bcx,bcz)||castleTouch(bcx,bcz))continue;
      next=i+2;
      const st=busStop(L,i,nodes[i],L.dirs[i]);
      const lm=STOP_LANDMARKS.find(([x,z])=>Math.hypot(x-st.shelter[0],z-st.shelter[1])<70);st.name=lm?lm[2]:junctionName(nx+dx,nz+dz)||STOP_NAMES[nameI++%STOP_NAMES.length];st.lm=!!lm;  // (in a city: the junction it's near, js/streets.js)
    }}
  // stations: the stop nearest the door (a big station's hall faces its square, out to one side)
  for(const S of Object.values(ML_ST)){if(!ML_BUILT.has(S.id)||S.id==='gpt')continue;const [mx,mz]=mlMid(S),o=S.hall?S.hall*100:0,px=S.ax==='z'?mx-o:mx,pz=S.ax==='z'?mz:mz+o;
    let best=null,bd=160;for(const st of BUS_STOPS){const d=Math.hypot(st.shelter[0]-px,st.shelter[1]-pz);if(d<bd&&!st.lm){bd=d;best=st;}}
    if(best){best.name=S.name+' Station';best.lm=true;}}
  // what the buses' signs say: the next of the line's main stops (landmarks, stations; else two stops half way round)
  for(const L of BUS_LINES){L.keys=L.stops.filter(st=>st.lm);if(!L.stops.length)continue;
    while(L.keys.length<2&&L.keys.length<L.stops.length){const a=L.keys[0]||L.stops[0],j=L.stops.indexOf(a),b=L.stops[(j+(L.stops.length>>1))%L.stops.length];if(!L.keys.includes(a))L.keys.push(a);if(!L.keys.includes(b))L.keys.push(b);}}
}
// where a bus says it's going: the next main stop on its line (not the one it's standing at or has just left)
function busHeadsign(b){const L=b.line,n=L.nodes.length;for(let k=0;k<n;k++){const st=L.stopAt[(b.i+k)%n];if(st&&L.keys.includes(st)&&st!==b.served&&st!==b.at)return L.inter?st.depot.city.name:st.name;}return L.keys[0]?L.keys[0].name:'';}
// is (x,z) where a bus pulls in at a stop? (street-side parked cars stay away)
const busStopNear=(x,z,r)=>BUS_STOPS.some(st=>Math.hypot(st.x-x,st.z-z)<r);
// the next stop a bus on edge i will come to (one it hasn't just served)
function busNextStop(b){const L=b.line,n=L.nodes.length;for(let k=0;k<n;k++){const st=L.stopAt[(b.i+k)%n];if(st&&st!==b.served)return st;}return null;}

// the stop shelters in this block: a glass back, a roof on posts, a bench, a sign by the kerb and a timetable
function drawBusStops(k,cx,cz){
  const list=BUS_STOPS_BY_KEY.get(cx+','+cz);if(!list)return;const {P,G}=k;
  for(const st of list){if(st.depot)continue;const [sx,sz]=st.shelter,x=sx-k.ox,z=sz-k.oz,[ax,az]=st.along,[ox,oz]=st.out,alX=ax!==0;
    const at=(a,o)=>[x+ax*a+ox*o,z+az*a+oz*o],bx=(a,o,y,la,lo,h,col,g='P')=>{const [px,pz]=at(a,o);k[g].box(px,y,pz,alX?la:lo,h,alX?lo:la,col);};
    if(k.town){  // an old town's shelter: boarded timber painted green, a low tiled roof, a bench, a notice, an enamel sign on an iron post
      const GR=0x24452f,CR=0xe9dfc6;bx(0,-0.55,0.2,3.8,0.1,2.05,GR);bx(0,-0.5,1.25,3.6,0.03,0.9,CR);for(const a of [-1.85,1.85]){bx(a,-0.15,0.2,0.1,0.9,1.0,GR);bx(a,-0.15,1.2,0.1,0.1,1.05,GR);bx(a,0.55,0.2,0.12,0.12,2.05,GR);}
      {const [px,pz]=at(0,0);k.P.roof(px,2.25,pz,alX?4.3:1.8,0.37,alX?1.8:4.3,0x8a4a38,alX,GR);
        let v=[at(-2.1,-0.85),at(2.1,-0.85),at(2.1,0.85),at(-2.1,0.85)].map(([a,b])=>[a,2.25,b]);if((v[1][0]-v[0][0])*(v[2][2]-v[0][2])-(v[1][2]-v[0][2])*(v[2][0]-v[0][0])<0)v.reverse();
        k.I.quad(v,[0,1,0],CR);}  // (the roof's underside: facing down, lit as if up)
      bx(0,0,2.62,3.9,0.06,0.56,GR);bx(0,-0.25,0.6,3,0.42,0.06,0x7a5636);bx(0,-0.46,0.66,3,0.08,0.5,0x7a5636);for(const a of [-1.3,0,1.3])bx(a,-0.25,0.2,0.08,0.3,0.4,0x1e2022);
      {const [a,b]=at(-1.3,-0.25),[c,d]=at(1.3,-0.25);seat(k,k.ox+a,k.oz+b,k.ox+c,k.oz+d,0.66,ox,oz);}
      bx(-1.1,-0.48,1.0,0.8,0.04,0.9,0x3a2a1c);bx(-1.1,-0.455,1.05,0.68,0.02,0.8,0xefe6cf);
      {const [qx,qz]=at(2.6,1.35),[rx,rz]=at(2.6,1.5),[tx,tz]=at(2.6,1.2);k.P.cyl(qx,0.2,qz,0.07,2.75,GR,6);k.P.tube(tx,2.55,tz,rx,2.55,rz,0.34,0.34,st.line.col,10,{bot:true});k.P.tube(tx,2.55,tz,rx,2.55,rz,0.2,0.2,CR,10,{bot:true,s0:1.02});
        k.P.box(qx,2.55,qz,alX?0.32:0.52,0.1,alX?0.52:0.32,0x1e2022);}
      k.G.blob(x,2.02,z,0.22,0.2,0.22,0xfff1c8,{seg:6,rings:4,dark:1});
      {const [px,pz]=at(0,-0.55);solid(k,px,pz,alX?1.95:0.1,alX?0.1:1.95,2.6);const [qx,qz]=at(2.6,1.35);solid(k,qx,qz,0.1,0.1,3.2);}
      k.hlamps.push(sx,2.5,sz,6,0.35);continue;}
    bx(0,-0.55,0.2,3.8,0.08,2.3,0x9fc3d8);bx(0,-0.55,0.2,3.8,0.12,0.1,0x6b6f7a);bx(0,-0.55,2.4,3.8,0.12,0.1,0x6b6f7a);  // the glass back
    for(const a of [-1.85,1.85]){bx(a,-0.55,0.2,0.1,0.12,2.3,0x6b6f7a);bx(a,0.55,0.2,0.1,0.1,2.3,0x6b6f7a);}  // posts
    bx(0,0,2.5,4.1,1.5,0.12,0x5a6068);bx(0,0,2.45,3.4,1.2,0.04,0xffffff,'G');  // the roof, with a light under it
    bx(0,0,2.62,3.9,0.06,0.56,0x1d2a3a);  // the name board on the roof (its faces: BSB)
    bx(0,-0.25,0.45,3,0.42,0.08,0x8a5a3a);for(const a of [-1.3,1.3])bx(a,-0.25,0.2,0.08,0.3,0.25,0x6b6f7a);  // bench (bx: along, out, y, length, depth, height)
    {const [a,b]=at(-1.3,-0.25),[c,d]=at(1.3,-0.25);seat(k,k.ox+a,k.oz+b,k.ox+c,k.oz+d,0.53,ox,oz);}  // (to sit on, facing the street: js/seats.js)
    bx(-1.1,-0.49,0.9,0.9,0.05,1.1,0x2b2d33);bx(-1.1,-0.46,0.98,0.76,0.03,0.94,0xfff6ea,'G');  // the timetable, lit at night
    bx(2.6,1.35,0.2,0.12,0.12,2.6,0x3e444c);bx(2.6,1.35,2.5,0.7,0.1,0.7,st.line.col);bx(2.6,1.35,2.6,0.5,0.14,0.5,0xffffff,'G');  // the sign by the kerb
    {const [px,pz]=at(0,-0.55);solid(k,px,pz,alX?1.95:0.1,alX?0.1:1.95,2.6);const [qx,qz]=at(2.6,1.35);solid(k,qx,qz,0.1,0.1,3.2);}
    k.hlamps.push(sx,2.5,sz,6,0.35);}
}

/* ---- the buses ---- */
function initBuses(){
  for(const L of BUS_LINES){if(!L.ok)continue;const n=L.nodes.length;
    for(let j=0;j<L.buses;j++){let i=Math.floor(j*n/L.buses)%n;
      for(let t=0;t<n&&BUSES.some(o=>Math.hypot(o.obj.position.x-L.nodes[i][0]*CH,o.obj.position.z-L.nodes[i][1]*CH)<30);t++)i=(i+1)%n;  // (not on top of another line's bus: lines share streets)
      const c=makeCar(L.col,'bus');c.src='traffic';
      c.bus={line:L,i,k:j,at:null,served:null,dwell:0};  // (k: its place in the line's timetable, for intercity coaches: js/intercity.js)
      Object.assign(c,{mode:'road',node:L.nodes[i].slice(),d:L.dirs[i],s:8,cruise:L.v||BUS_V,v:0,stuck:0,ignore:0,lo:0,loT:0,lov:0,held:0});
      chooseNext(c);tPose(c);traffic.push(c);BUSES.push(c);}}
}
// the bus's next turn: along its line
function busChooseNext(c){const b=c.bus,L=b.line,n=L.nodes.length;
  // (off its line, on the way from or to its depot: the next street on its way, js/depotruns.js; on the gate's own street, straight on)
  if(b.dead){const p=b.dead.path&&b.dead.path[b.dead.k];if(p){c.nd=p.d;c.next=turnGeom(p.node,c.d,c.nd);}else{c.nd=c.d;c.next=turnGeom([c.node[0]+c.d[0],c.node[1]+c.d[1]],c.d,c.nd);}return;}
  const j=(b.i+1)%n,node=L.nodes[j];c.nd=L.dirs[j];c.next=turnGeom(node,c.d,c.nd);}
// a bus has turned into its next street: one further round its line, or along its way to or from the depot (where
// that way ends on its line, it takes up service there)
function busTurned(c){const b=c.bus;if(!b.dead){b.i=(b.i+1)%b.line.nodes.length;return;}
  const D=b.dead;if(!D.path)return;D.k++;if(D.k>=D.path.length&&D.join!==undefined){b.i=D.join;b.dead=null;b.served=null;}}
const smooth01=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
// at a stop and pulling in or out: returns the speed to aim for
function busDrive(c,dt,target){
  const b=c.bus;
  c.busLo=null;
  // not in service: no stops; bound for its depot, it draws up at the gate on the last street of its way
  if(b.dead){b.at=null;const D=b.dead.gate;
    if(D&&c.mode==='road'&&b.dead.k>=b.dead.path.length){const dd=D.enter.s-c.s;
      if(dd>-3){target=Math.min(target,Math.sqrt(3*Math.max(0,dd)));if(dd<0.6&&c.v<0.7){c.v=0;depotArrive(c,D,focus());return 0;}}}
    return Math.min(target,BUS_V);}
  if(b.at){b.dwell-=dt;c.busLo=-1.5;
    const boarding=peds.some(p=>p.ok&&p.bus&&p.bus.st===b.at&&p.bus.ph==='board');
    if(b.dwell>0||boarding&&b.dwell>-8)return 0;
    b.served=b.at;b.at=null;c.loT=0;}  // doors shut: pull out
  b.next=busNextStop(b);
  if(c.mode!=='road')return Math.min(target,b.cruise||BUS_V);
  const st=b.line.stopAt[b.i];
  // the swing to the kerb and back out follows a gentle S-curve along the road (by distance, not time), so the bus
  // never turns more than a few degrees: in over the last 28..4 m before the stop, out over 18 m after it
  // (not while overtaking something left in the road: it finishes that first)
  if(st&&b.served===st&&c.s>st.s-0.5&&c.s-st.s<18&&c.loT<=0)c.busLo=-1.5*(1-smooth01((c.s-st.s)/18));
  // a car left in the way of the stop (or you) for 5 s: skip this stop and drive round it like other traffic
  b.blk=c.v<0.5&&(c.bk==='parked'||c.bk==='you')?(b.blk||0)+dt:0;
  if(st&&b.served!==st&&b.blk>5){b.served=st;b.blk=0;c.busLo=null;c.loT=0;}
  if(st&&b.served!==st){const dd=st.s-c.s;
    if(dd>-1){if(dd<28&&c.loT<=0)c.busLo=-1.5*smooth01((28-dd)/24);target=Math.min(target,Math.sqrt(4*Math.max(0,dd)));
      if(dd<0.5&&c.v<0.6){b.at=st;b.dwell=b.line.inter?interHold(c,st):st.dwell||BUS_DWELL;c.v=0;busArrive(c,st);return 0;}}}
  return target;
}
// arriving at a stop: a few passengers get off (people from the crowd who are far away or unused come back here)
function busArrive(c,st,count){
  if(!chunks.has(st.key)||Math.hypot(st.x-focus().x,st.z-focus().z)>160)return;
  let n=count!==undefined?count:R0()<0.65?1+(R0()*2|0):0;const [doorX,doorZ]=busDoor(c);
  for(const p of peds){if(n<=0)break;if(p.ok&&Math.hypot(p.man.g.position.x-st.x,p.man.g.position.z-st.z)<120||p.bus)continue;
    const s=st.ls+(R0()-0.5)*2,[lx,lz]=pathAt((s+256)%256);
    Object.assign(p,{key:st.key,ox:st.ox,oz:st.oz,R:null,s:(s+256)%256,ln:null,lk:null,dir:R0()<0.5?-1:1,base:1.1+R0()*0.6,offx:doorX-(st.ox+lx),offz:doorZ-(st.oz+lz),
      panic:0,hy:0,vy:0,lat:0,latT:0,blockT:0,cr:null,crCool:4,ok:true,bus:null,busCool:30,tw:null});p.man.g.visible=true;n--;}
}
// a waiting person's step: wait at the stop, walk to the door of a bus standing there, get on (and vanish)
function busPedStep(p,dt){
  const b=p.bus,st=b.st;b.t+=dt;
  if(b.ph==='wait'){
    const bus=BUSES.find(c=>c.bus.at===st)||(player.car&&player.car.atStop===st?player.car:null);if(bus&&Math.abs(bus.v)<0.5){b.ph='board';b.c=bus;}
    if(b.t>150){p.bus=null;p.busCool=40;p.s=st.ls;const [lx,lz]=pathAt(st.ls);p.offx+=b.x-(p.ox+lx);p.offz+=b.z-(p.oz+lz);return null;}  // (gave up)
    return [b.x,b.z,st.face,0];}
  // boarding: walk to the front door; inside, they're gone
  if(!busStandsAt(b.c,st)){b.ph='wait';return [b.x,b.z,st.face,0];}
  const [doorX,doorZ]=busDoor(b.c),dx=doorX-b.x,dz=doorZ-b.z,d=Math.hypot(dx,dz),v=1.5;
  if(d<0.4){p.ok=false;p.man.g.visible=false;p.bus=null;if(b.c===player.car)b.c.pax=(b.c.pax||0)+1;return null;}
  b.x+=dx/d*Math.min(d,v*dt);b.z+=dz/d*Math.min(d,v*dt);return [b.x,b.z,Math.atan2(-dx,-dz),v];
}
// is bus c standing at stop st (a line's bus at its stop, or yours stopped there)? and where's its front door?
const busStandsAt=(c,st)=>c.bus?c.bus.at===st:c===player.car&&c.atStop===st&&Math.abs(c.v)<0.5;
function busDoor(c){const q=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h);return [q.x+co*1.3-s*4.35,q.z-s*1.3-co*4.35];}
// walking past a stop on the pavement: sometimes stop and wait for a bus
function maybeWaitForBus(p,x,z){if(p.kind==='jog')return;  // (joggers run on: js/pedkinds.js)
  if(p.ln!==null||p.cr||(p.busCool=(p.busCool||0))>0)return;const list=BUS_STOPS_BY_KEY.get(p.key);if(!list)return;
  for(const st of list){let ds=Math.abs(p.s-st.ls);ds=Math.min(ds,256-ds);if(ds>0.7)continue;
    p.busCool=20;if(R0()>0.4||peds.filter(o=>o.bus&&o.bus.st===st).length>=5)return;
    const a=(R0()-0.5)*3,o=(R0()-0.5)*0.6,wx=st.wait[0]+st.along[0]*a+st.out[0]*o,wz=st.wait[1]+st.along[1]*a+st.out[1]*o;
    p.bus={st,ph:'wait',t:0,x:wx,z:wz};p.offx+=x-wx;p.offz+=z-wz;return;}
}

/* ---- riding the bus ---- */
// E by the front door of a bus standing at a stop: you sit by a window on the kerb side. The bus swaps its body for
// one with an inside you can see (seats, poles, a driver, faint glass). V watches it from outside; E at a stop gets
// you off onto the pavement there. While riding: player.bus = {c, view, seat, old (the body to put back), extra}.
function boardableBus(){
  const p=player;if(p.car||p.inside||p.deck||p.wheel||p.bus||p.y>3)return null;
  for(const c of BUSES)if(c.bus.at&&Math.hypot(p.x-c.bus.at.door[0],p.z-c.bus.at.door[1])<3.2)return c;
  return null;
}
function busInsideGeo(col){
  const B=new GB(),Gl=new GB(),W=1.2,SEAT=0x2f5bb8;
  B.box(0,0.35,0,2.5,0.25,12,0x4a4f58);B.box(0,0.6,0,2.3,0.02,11.6,0x6b6f78);  // floor
  for(const s of [-1,1]){B.box(s*W,0.35,0,0.1,1.15,12,col);B.box(s*W,2.6,0,0.1,0.5,12,0xf2efe8);  // walls below and above the windows
    for(let z=-4.6;z<=5.4;z+=1.65)B.box(s*W,1.5,z,0.1,1.1,0.14,0xf2efe8);Gl.box(s*W,1.5,0.4,0.03,1.1,10.8,0xbfe3ff);}
  B.box(0,3.1,0,2.5,0.12,12,0xe8e4dc);B.box(0,3.0,0,0.4,0.1,10,0xfff6ea);  // ceiling and its light strip
  for(const e of [-1,1])B.box(0,0.35,e*5.95,2.5,0.85,0.1,col);Gl.box(0,1.2,-5.98,2.3,1.5,0.03,0xbfe3ff);Gl.box(0,1.6,5.98,2.3,1,0.03,0xbfe3ff);B.box(0,1.2,5.95,2.5,0.4,0.1,col);B.box(0,2.6,5.95,2.5,0.5,0.1,0xf2efe8);
  for(const z of [-4.35,0.9])B.box(1.2,0.35,z,0.12,2.3,1.15,0x3a4048);
  B.box(-0.6,0.6,-5,0.9,0.5,0.9,0x2b2d33);B.box(-0.6,1.1,-5.6,0.5,0.5,0.1,0x24272d);  // the driver's seat and wheel
  // seats facing forward (-z), poles by the doors
  for(const z of [-2.9,-2,2.4,3.3,4.2,5.1])B.box(0.65,0.6,z,0.9,0.45,0.5,SEAT),B.box(0.65,1.05,z+0.22,0.9,0.6,0.1,SEAT);
  for(const z of [-2.9,-2,-1.1,-0.2,0.7,1.6,2.5,3.4,4.3,5.2])B.box(-0.65,0.6,z,0.9,0.45,0.5,SEAT),B.box(-0.65,1.05,z+0.22,0.9,0.6,0.1,SEAT);
  for(const z of [-3.6,0.1,1.7])B.box(0.1,0.6,z,0.05,2.5,0.05,0xffd34a);
  return [B.build(),Gl.build()];
}
const BUS_SEAT=[0.65,3.3];
function boardBus(c){
  fadeSwap(()=>{
    const [g,gl]=busInsideGeo(c.col),body=c.rig.children[0],glass=new THREE.Mesh(gl,glassMat);glass.renderOrder=3;
    const old=body.geometry;body.geometry=g;c.rig.add(glass);const extra=[glass],r=rng((Date.now()&0xffff)+3);
    const drv=seatedPerson(-0.6,-5,r);drv.position.y=0.25;c.rig.add(drv);extra.push(drv);  // the driver
    for(const [x,z] of [[0.65,-2.9],[0.65,4.2],[-0.65,-2],[-0.65,0.7],[-0.65,2.5],[-0.65,4.3],[0.65,5.1],[-0.65,-0.2]])
      if(r()<0.45){const q=seatedPerson(x,z,r);q.position.y=0.25;c.rig.add(q);extra.push(q);}
    player.bus={c,view:'in',seat:BUS_SEAT,old,extra};player.man.g.visible=false;c.bus.dwell=Math.max(c.bus.dwell,2.5);
    cam.yaw=c.h-Math.PI/2;cam.pitch=0.05;carThud(0.06);toast('Bus '+c.bus.line.name+' · V: view from outside · E at a stop: get off');});
}
function leaveBus(){
  fadeSwap(()=>{
    const {c,old,extra}=player.bus,body=c.rig.children[0];body.geometry.dispose();body.geometry=old;
    for(const o of extra){c.rig.remove(o);o.traverse(m=>{if(m.geometry)m.geometry.dispose();});}
    const st=c.bus.at,p=player;interArrived(st);p.x=st?st.wait[0]:c.obj.position.x+Math.cos(c.h)*3;p.z=st?st.wait[1]:c.obj.position.z-Math.sin(c.h)*3;p.y=groundY(p.x,p.z);p.vy=0;
    p.h=st?st.face+Math.PI:c.h;p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.25;
    player.bus=null;carThud(0.06);});
}
function busExit(){if(player.bus.c.bus.at)leaveBus();else toast('Wait until the bus stops');}
const _bv=new THREE.Vector3(),_bt=new THREE.Vector3();
function busStep(){const {c,seat}=player.bus;c.rig.updateWorldMatrix(true,false);_bv.set(seat[0],1.1,seat[1]);c.rig.localToWorld(_bv);
  player.x=_bv.x;player.y=_bv.y;player.z=_bv.z;player.man.g.position.copy(_bv);}
function busCamera(dt){
  const {c,seat,view}=player.bus;
  if(view==='in'){c.rig.updateWorldMatrix(true,false);_bv.set(seat[0]*0.9,1.95,seat[1]);c.rig.localToWorld(_bv);camera.position.copy(_bv);
    const p=clamp(cam.pitch,-1.1,1.1);_bt.set(_bv.x-Math.sin(cam.yaw)*Math.cos(p),_bv.y-Math.sin(p),_bv.z-Math.cos(cam.yaw)*Math.cos(p));camera.lookAt(_bt);}
  else{const q=c.obj.position,p=Math.max(0.05,cam.pitch),d=18;_bt.set(q.x,2,q.z);
    _bv.set(q.x+Math.sin(cam.yaw)*Math.cos(p)*d,2+Math.sin(p)*d,q.z+Math.cos(cam.yaw)*Math.cos(p)*d);camera.position.lerp(_bv,1-Math.exp(-dt*8));camera.lookAt(_bt);}
  if(Math.abs(camera.fov-62)>0.05){camera.fov=lerp(camera.fov,62,0.1);camera.updateProjectionMatrix();}
}
function toggleBusView(){const b=player.bus;b.view=b.view==='in'?'out':'in';if(b.view==='out'){cam.yaw=b.c.h;cam.pitch=0.3;}else{cam.yaw=b.c.h-Math.PI/2;cam.pitch=0.05;}}
/* ---- holding T on a bus or a coach: the clock runs 40x, so the bus does too. It leaves the traffic (c.sched) and
   runs along its line at an average pace (a coach: its timetable's pace, interPace; a city bus: 60% of BUS_V),
   calling at its stops on the way (and standing there as long as it would, in fast time); let go of T and it drives
   on as traffic from wherever it is. ---- */
function busFast(c,secs){const b=c.bus;if(!b)return;const L=b.line,n=L.nodes.length;
  if(c.mode==='turn'){b.i=(b.i+1)%n;c.d=c.nd;c.mode='road';c.s=0;c.link=null;chooseNext(c);}  // (finish the turn it's in)
  for(let k=0;k<400&&secs>0;k++){
    if(b.at){if(b.dwell>secs){b.dwell-=secs;secs=0;break;}secs-=Math.max(0,b.dwell);b.served=b.at;b.at=null;continue;}  // (standing at a stop)
    const pace=L.inter?interPace(c.node,c.d):BUS_V*0.6,st=L.stopAt[b.i];
    if(st&&b.served!==st&&c.s<=st.s){const t=(st.s-c.s)/pace;if(secs<t){c.s+=secs*pace;secs=0;break;}
      secs-=t;c.s=st.s;b.at=st;b.dwell=L.inter?interHold(c,st):st.dwell||BUS_DWELL;continue;}
    const t=(legLen(c)-c.s)/pace;if(secs<t){c.s+=secs*pace;secs=0;break;}
    secs-=t+12/pace;b.i=(b.i+1)%n;c.node=L.nodes[b.i].slice();c.d=L.dirs[b.i].slice();c.s=0;chooseNext(c);}  // (on through the junction)
  Object.assign(c,{v:b.at?0:c.cruise,lo:b.at?-1.5:0,loT:0,lov:0,busLo:b.at?-1.5:null,stuck:0,held:0});tPose(c);}

/* ---- driving a bus yourself ---- */
// Any bus can be driven: E beside it (away from its door at a stop, which means "ride") takes the driver's seat. It
// leaves its line (takeBus) and is yours like any car; its line gets a new bus later, somewhere out of sight
// (keepLinesRunning). Stop at any bus stop, lined up with it, and people waiting there get on and a passenger or
// two get off (updateDrivenBus); the HUD shows how many passengers you have (c.pax).
function takeBus(c){BUSES.splice(BUSES.indexOf(c),1);c.bus=null;c.atStop=null;c.pax=2+(R0()*6|0);c.lo=c.loT=0;c.busLo=null;}
let _busLineT=0;
function keepLinesRunning(F){
  if((_busLineT-=1)>0)return;_busLineT=120;  // (checked every couple of seconds)
  for(const L of BUS_LINES){if(!L.ok||BUSES.filter(c=>c.bus.line===L).length>=L.buses)continue;
    const n=L.nodes.length,start=(R0()*n)|0;
    for(let k=0;k<n;k++){const i=(start+k)%n,[nx,nz]=L.nodes[i],x=nx*CH,z=nz*CH;
      if(Math.hypot(x-F.x,z-F.z)<300||BUSES.some(c=>Math.hypot(c.obj.position.x-x,c.obj.position.z-z)<120))continue;
      const used=BUSES.filter(o=>o.bus.line===L).map(o=>o.bus.k);let kk=0;while(used.includes(kk))kk++;  // (the timetable slot that's missing)
      const c=makeCar(L.col,'bus');c.src='traffic';c.bus={line:L,i,k:kk,at:null,served:null,dwell:0};
      Object.assign(c,{mode:'road',node:[nx,nz],d:L.dirs[i],s:8,cruise:L.v||BUS_V,v:0,stuck:0,ignore:0,lo:0,loT:0,lov:0,held:0});chooseNext(c);tPose(c);traffic.push(c);BUSES.push(c);break;}}
}
let _drivenStopT=0;
function updateDrivenBus(dt,F){
  keepLinesRunning(F);
  const c=player.car;if(!c||c.T!==CAR_TYPES.bus){_drivenStopT=0;return;}
  // stopped beside a stop, facing along the street: that's a bus stop call
  let here=null;if(Math.abs(c.v)<0.5)for(const st of BUS_STOPS){const q=c.obj.position;
    if(Math.hypot(q.x-st.x,q.z-st.z)<7&&(-Math.sin(c.h))*st.d[0]+(-Math.cos(c.h))*st.d[1]>0.8){here=st;break;}}
  if(here!==c.atStop){c.atStop=here;_drivenStopT=0;}
  if(here){_drivenStopT+=dt;if(_drivenStopT>0.8&&!c.called){c.called=here;const before=c.pax||0;
      const off=Math.min(before,R0()<0.6?1+(R0()*2|0):0);c.pax=before-off;busArrive(c,here,off);
      const wait=peds.filter(p=>p.ok&&p.bus&&p.bus.st===here).length;
      toast(here.name+': '+(off?off+' getting off':'nobody getting off')+(wait?', '+wait+' getting on':''));}}
  else if(c.called&&Math.hypot(c.obj.position.x-c.called.x,c.obj.position.z-c.called.z)>20)c.called=null;
}

// the bus's ceiling lights light its inside at night (two night-light slots)
function busLights(U,n,on){if(!player.bus||on<=0)return n;const c=player.bus.c;c.rig.updateWorldMatrix(true,false);
  for(const z of [-3,3]){_bv.set(0,2.9,z);c.rig.localToWorld(_bv);U.nlP.value[n].set(_bv.x,_bv.y,_bv.z,4);U.nlD.value[n].set(0,-1,0,0);U.nlC.value[n].set(0.5,0.45,0.36).multiplyScalar(on);n++;}
  return n;}

/* ---- signs: the buses' destination signs (front, both sides, back: line number and where it's going) and the name
   boards on the stops' roofs. Each text is a row of one shared canvas (BSB), each sign an instance of one mesh showing
   its row (like the trains' route boards), so all of them together are one draw call. Rows are reused when a text
   hasn't been shown for a frame ---- */
const BSB={W:512,rh:64,rows:64,cv:null,tex:null,mesh:null,row:null,slots:[],map:new Map(),frame:0,n:0};
const _bsm=new THREE.Matrix4(),_bsq=new THREE.Quaternion(),_bse=new THREE.Euler(),_bsp=new THREE.Vector3(),_bss=new THREE.Vector3();
const bsMat=(x,y,z,ry,w,h)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,0)),new THREE.Vector3(w,h,1));
// where the signs are on a bus (facing -z, wheels at 0): over the windscreen, along the roof band each side, over the back window
const BUS_SIGNS=[bsMat(0,2.83,-6.066,Math.PI,2.2,0.275),bsMat(1.258,2.85,0.4,Math.PI/2,3.6,0.45),bsMat(-1.258,2.85,0.4,-Math.PI/2,3.6,0.45),bsMat(0,2.77,6.06,0,1.6,0.2)];
function bsInit(){const cv=document.createElement('canvas');cv.width=BSB.W;cv.height=BSB.rh*BSB.rows;BSB.cv=cv;
  const tex=BSB.tex=new THREE.CanvasTexture(cv),f=1/BSB.rows,mat=new THREE.MeshBasicMaterial({map:tex,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  mat.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float bsRow;')
    .replace('#include <uv_vertex>','#include <uv_vertex>\nvUv.y=1.0-(bsRow+1.0-uv.y)*'+f.toFixed(6)+';');};
  const geo=new THREE.PlaneGeometry(1,1),N=400;BSB.row=new THREE.InstancedBufferAttribute(new Float32Array(N),1);geo.setAttribute('bsRow',BSB.row);
  const m=BSB.mesh=new THREE.InstancedMesh(geo,mat,N);m.count=0;m.frustumCulled=false;scene.add(m);
  for(let i=0;i<BSB.rows;i++)BSB.slots.push({key:null,last:-1});}
// a text's row: drawn by paint(ctx, y) the first time, into the row least recently shown
function bsRow(key,paint){let r=BSB.map.get(key);if(r!==undefined){BSB.slots[r].last=BSB.frame;return r;}
  r=0;for(let i=1;i<BSB.rows;i++)if(BSB.slots[i].last<BSB.slots[r].last)r=i;
  const sl=BSB.slots[r];if(sl.key!==null)BSB.map.delete(sl.key);sl.key=key;sl.last=BSB.frame;BSB.map.set(key,r);
  const c=BSB.cv.getContext('2d');c.save();c.beginPath();c.rect(0,r*BSB.rh,BSB.W,BSB.rh);c.clip();paint(c,r*BSB.rh);c.restore();BSB.tex.needsUpdate=true;return r;}
const bsHex=col=>'#'+col.toString(16).padStart(6,'0');
// text fitted to a width, starting at x (or centred on it)
function bsText(c,txt,x,y,w,size,col,center){let fs=size;c.font='bold '+fs+'px sans-serif';while(c.measureText(txt).width>w&&fs>14){fs--;c.font='bold '+fs+'px sans-serif';}
  c.fillStyle=col;c.textAlign=center?'center':'left';c.textBaseline='middle';c.fillText(txt,x,y);}
// the line's number on a square of its colour
function bsChip(c,L,x,y){c.fillStyle=bsHex(L.col);c.fillRect(x,y+6,84,52);bsText(c,L.name,x+42,y+33,76,40,'#fff',true);}
// the stops on the way to where a bus says it's going (up to three; for a coach, the towns)
function busVia(b){const L=b.line,n=L.nodes.length,to=busHeadsign(b),out=[];
  for(let k=0;k<n&&out.length<3;k++){const st=L.stopAt[(b.i+k)%n];if(!st||st===b.served||st===b.at)continue;const nm=L.inter?st.depot.city.name:st.name;if(nm===to)break;if(!out.includes(nm))out.push(nm);}
  return out;}
// a bus's sign: its number and where it's going; the side signs (side) also say which way: via its next stops
function busSignRow(c,side){const b=c.bus;if(!b||b.dead)return bsRow('bus:-',(g,y)=>{g.fillStyle='#111214';g.fillRect(0,y,BSB.W,BSB.rh);bsText(g,'NOT IN SERVICE',BSB.W/2,y+33,480,34,'#ffb21e',true);});
  const to=busHeadsign(b),L=b.line,via=side?busVia(b):[];
  if(!via.length)return bsRow('bus:'+L.name+':'+to,(g,y)=>{g.fillStyle='#111214';g.fillRect(0,y,BSB.W,BSB.rh);bsChip(g,L,6,y);bsText(g,to,104,y+33,396,36,'#ffb21e');});
  return bsRow('busv:'+L.name+':'+to+':'+via.join('|'),(g,y)=>{g.fillStyle='#111214';g.fillRect(0,y,BSB.W,BSB.rh);bsChip(g,L,6,y);
    bsText(g,to,104,y+21,396,30,'#ffb21e');bsText(g,'via '+via.join(' · '),104,y+49,396,19,'#ffe2a6');});}
function stopSignRow(st){return bsRow('stop:'+st.name+':'+st.line.name,(g,y)=>{g.fillStyle='#1d2a3a';g.fillRect(0,y,BSB.W,BSB.rh);
  bsText(g,st.name,16,y+33,384,36,'#fff');bsChip(g,st.line,BSB.W-92,y);});}
function updateBusSigns(){
  if(!BSB.mesh)bsInit();BSB.frame++;const m=BSB.mesh,cp=camera.position;let n=0;
  const put=(mat,row)=>{if(n>=m.instanceMatrix.count)return;m.setMatrixAt(n,mat);BSB.row.setX(n,row);n++;};
  if(!player.inside){
    const seen=new Set(),bus=c=>{if(!c||c.T!==CAR_TYPES.bus||seen.has(c)||!c.obj.visible)return;seen.add(c);const q=c.obj.position;if(Math.hypot(q.x-cp.x,q.z-cp.z)>220)return;
      const row=busSignRow(c),rowS=busSignRow(c,true);c.obj.updateMatrixWorld();BUS_SIGNS.forEach((L,i)=>{_bsm.multiplyMatrices(c.rig.matrixWorld,L);put(_bsm,i===1||i===2?rowS:row);});};  // (front and back: number and where to; the sides: which way too)
    for(const c of traffic)bus(c);for(const c of freeCars)bus(c);bus(player.car);
    for(const st of BUS_STOPS){const [sx,sz]=st.shelter;if(st.depot||Math.abs(sx-cp.x)>180||Math.abs(sz-cp.z)>180||!chunks.has(st.key))continue;
      const row=stopSignRow(st),[ox,oz]=st.out,a=Math.atan2(ox,oz);
      for(const s of [1,-1]){_bse.set(0,s>0?a:a+Math.PI,0);_bsq.setFromEuler(_bse);_bsp.set(sx+ox*0.035*s,2.9,sz+oz*0.035*s);_bss.set(3.7,0.4625,1);put(_bsm.compose(_bsp,_bsq,_bss),row);}}}
  m.count=n;m.instanceMatrix.needsUpdate=true;BSB.row.needsUpdate=true;}
export {BUS_LINES,BUS_STOP_S,BUS_DWELL,BUS_V,BUS_STOPS,BUS_STOPS_BY_KEY,BUSES,STOP_NAMES,STOP_LANDMARKS,busStop,
  setupBusLines,busHeadsign,busStopNear,busNextStop,drawBusStops,initBuses,busChooseNext,busTurned,smooth01,busDrive,busArrive,
  busPedStep,busStandsAt,busDoor,maybeWaitForBus,boardableBus,busInsideGeo,BUS_SEAT,boardBus,leaveBus,busExit,_bv,_bt,
  busStep,busCamera,toggleBusView,busFast,takeBus,_busLineT,keepLinesRunning,_drivenStopT,updateDrivenBus,busLights,
  BSB,_bsm,_bsq,_bse,_bsp,_bss,bsMat,BUS_SIGNS,bsInit,bsRow,bsHex,bsText,bsChip,busVia,busSignRow,stopSignRow,
  updateBusSigns};

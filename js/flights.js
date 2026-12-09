/* ---------- flights: Pocket City and the regional airports ---------- */
import * as THREE from 'three';
import {$,clamp,lerp,rng,wrapA} from './util.js';
import {camera,scene,sun} from './renderer.js';
import {GB} from './geometry.js';
import {bakePerson,clockStr,sailNow} from './cruise.js';
import {AIR_X,AIR_Z,AY,REG_AIR,REG_BY_ID} from './airport.js';
import {cam,player} from './player.js';
import {keys} from './input.js';
import {carThud} from './audio.js';
import {fadeSwap} from './interiors.js';
import {AIR_GATES,LANE_LOCK,PLANES,PLN,RWY_LOCK,RW_PC,newPlane,planePath,planePathAt,planePathNear,pushPath,
  setRWY_LOCK} from './planes.js';
import {toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// Shuttles fly back and forth on routes (ROUTES) between every two of Pocket City International, the hub, and the
// regional airports (REG_AIR in js/airport.js: Port Amber, Kingsford, Linden, Brightwater). At Pocket City a route has two gates
// (jet bridges) and its shuttles use the big airport's taxiways, runways and locks like every other plane
// (js/planes.js); at a regional airport every route shares its two stands (where you walk out to the airstairs: a
// shuttle takes whichever is free when it gets to the apron), its taxiway
// (one moving at a time: A.lock) and its runway. In the air a shuttle follows a route (routePA, routePC between
// Pocket City and Port Amber; autoRoute for the others: corners in airport coordinates, rounded off with a wide
// radius), climbing to cruise and coming down onto the other airport's glide path (`app`), banking into the turns.
// You buy a ticket at a check-in desk (nearCheckIn; at Pocket City you pick where to: showTickets; buyFlight:
// player.flight = {q, dep, fno, from, to}, for the next departure on the timetable below), board at its gate while
// it's boarding (boardablePlane, at the jet bridge's door or the airstairs) and sit at a window (player.plane, the
// cabin: cabinGeo); the mouse looks round, V shows the plane from outside. When it's parked at the other end, E gets
// you off; a ticket is good for one flight, so if you stay aboard the crew see you off.
// Airports are named by id: 'PC' (Pocket City) and the regional ones' ids. Points are in airport coordinates
// (u = x - AIR_X, v = z - AIR_Z, like every plane's pu, pv); a regional airport's come from its template (RP).
const PLANE_SILL=3.5;                               // a plane's floor at its front door (the jet bridge cab's floor)
const RP=(A,x,z)=>{const [wx,wz]=A.T(x,z);return [wx-AIR_X,wz-AIR_Z];};
const TST=[4140,4180,4220,4260];                    // a regional airport's stands (template z; the plane's middle at x 859, facing the terminal)
const STAND_PREF=[1,2,0,3];                         // (the ones by the gate doors first)
for(const A of REG_AIR){A.rw={d:A.D(0,1),td:RP(A,600,3970)};A.st=TST.map(z=>RP(A,859,z));A.sth=-Math.PI/2+A.dh;A.lock=null;A.stand=TST.map(()=>null);}
const PA_ST=TST.map(z=>z+1400);                     // (Port Amber's, in airport coordinates: js/airfolk.js)
const rwOf=c=>c==='PC'?RW_PC:REG_BY_ID[c].rw;
const cityName=c=>c==='PC'?'Pocket City':REG_BY_ID[c].city;
// The routes. Each has its airline (al: the flight numbers' letters, air: its name, L: its livery in PLANE_LIV), its
// timetable (a flight from each end every `slot` game minutes, from `a` on the slots `off` minutes after midnight,
// from `b` on those `offB` after (default: the same)), flight numbers (no: from `a` no[0], no[0]+2 ... through the
// day, from `b` no[1] ...), Pocket City gates (one for even slots, one for odd ones) and how many shuttles (n: as many
// as one shuttle's round trip takes slots, routeCycle; the console says if not).
// The island routes are spread over the hours (01:00, 02:00, 05:00 ...), so Pocket City's lanes are never busy at once:
// Kingsford and Brightwater share pier A's outer lane (no other planes use it), Port Amber and Linden pier B's (whose
// gates are reached straight across the apron, G.direct).
// Between the regional airports: Bayline round the island (Kingsford, Linden, Brightwater) twice a day each way, two
// shuttles each; Amber Wings from Port Amber once a day each way, one shuttle each (Port Amber's apron is already
// busy with the Pocket City flights every 3 hours: only one plane moves on an apron at a time, A.lock). Their times
// (off, offB) were picked by a search over every quarter hour (using routeCycle: stands, the apron, nothing taking
// off while a plane is landing), then tuned against a simulation of a few days. Change a route's times or add one,
// and check it the same way: run planeStep for a few game days and look at how late each departure pushes back.
const ROUTES=[
  {a:'PC',b:'PA',al:'AW',air:'Amber Wings',L:1,no:[101,102],slot:180,off:0,gates:['B1','B2'],n:7},
  {a:'PC',b:'KF',al:'PK',air:'Pocket Air',L:0,no:[301,302],slot:360,off:60,gates:['A1','A2'],n:4},
  {a:'PC',b:'BW',al:'PK',air:'Pocket Air',L:0,no:[501,502],slot:360,off:120,gates:['A3','A4'],n:4},
  {a:'PC',b:'LD',al:'PK',air:'Pocket Air',L:0,no:[401,402],slot:360,off:300,gates:['B3','B4'],n:4},
  {a:'PA',b:'KF',al:'AW',air:'Amber Wings',L:1,no:[711,712],slot:1440,off:255,offB:1080,n:1},
  {a:'PA',b:'LD',al:'AW',air:'Amber Wings',L:1,no:[721,722],slot:1440,off:1020,offB:345,n:1},
  {a:'PA',b:'BW',al:'AW',air:'Amber Wings',L:1,no:[731,732],slot:1440,off:120,offB:930,n:1},
  {a:'KF',b:'LD',al:'BL',air:'Bayline',L:2,no:[811,812],slot:720,off:210,offB:150,n:2},
  {a:'KF',b:'BW',al:'BL',air:'Bayline',L:2,no:[821,822],slot:720,off:690,offB:690,n:2},
  {a:'LD',b:'BW',al:'BL',air:'Bayline',L:2,no:[831,832],slot:720,off:480,offB:525,n:2}];
for(const R of ROUTES)for(const g of R.gates||[])AIR_GATES.find(G=>G.name===g).shuttle=true;
const oth=(R,c)=>c===R.a?R.b:R.a;
const routeOf=(a,b)=>ROUTES.find(R=>R.a===a&&R.b===b||R.a===b&&R.b===a);
const destsFrom=at=>ROUTES.filter(R=>R.a===at||R.b===at).map(R=>oth(R,at));
// The timetable: when a shuttle pushes back, it's given its next departure from the airport it's flying to (q.dep:
// the first slot it can make that no other shuttle on its route has); if it gets in late, it leaves late (q.go), a few
// minutes after it parks. The times are on the flight clock FCLK: game minutes, counting on past midnight (FCLK % 1440
// is the time of day); the planes move as far as it goes each frame (updatePlanes), so they keep time when you hold T
// or sleep.
const TURN=45,TURN_MIN=25;  // (a turn-round as planned, and the quickest one when it's late)
// roughly how long: pushback to take-off, touchdown to parked
const TAXI_OUT=c=>c==='PC'?230:190,TAXI_IN=c=>c==='PC'?100:90;
let FCLK=0,FLAST=0;
const offAt=(R,at)=>at===R.b&&R.offB!==undefined?R.offB:R.off;
const slotAfter=(R,at,t)=>Math.ceil((t-offAt(R,at))/R.slot)*R.slot+offAt(R,at);
const slotK=(R,dep,at)=>{const m=1440/R.slot;return ((Math.round((dep-offAt(R,at))/R.slot)%m)+m)%m;};
const flightNo=(R,at,dep)=>R.al+(R.no[at===R.a?0:1]+2*slotK(R,dep,at));
// the gate: at Pocket City the route's own, by the slot; at a regional airport the stand it's parked on ('gate -'
// until it's there)
const gateOf=q=>{const at=q.dest;return at==='PC'?'gate '+q.rt.gates[slotK(q.rt,q.dep,at)%2]:'gate '+(q.ph==='gate'&&q.at===at?q.S+1:'-');};
const gateTxt=g=>g==='gate -'?'the gate shown when it lands':g;
const flightName=q=>q.ph==='gate'?flightNo(q.rt,q.at,q.dep):q.fno;
const gateName=(q,at)=>(at||q.at)==='PC'?'gate '+q.G.name:'gate '+(q.S+1);
// the first departure from `at` at or after t that no other shuttle on route R has
function nextSlot(R,at,t,q){let s=slotAfter(R,at,t);while(PLANES.some(o=>o!==q&&o.shuttle&&o.rt===R&&o.dest===at&&o.dep===s))s+=R.slot;return s;}
// one shuttle's round trip as planned, from its departure from `a` at `off`: [{from, dep, to, arr (parked)}] both
// ways, and how long until it leaves `a` again (C: R.n slots, if R.n is right)
function routeCycle(R){const ev=[],o=offAt(R,R.a);let t=o,at=R.a;
  for(let i=0;i<2;i++){const to=oth(R,at),arr=t+TAXI_OUT(at)+R.leg[to];ev.push({from:at,dep:t,to,arr});t=slotAfter(R,to,arr+TURN);at=to;}
  return {ev,C:t-o};}
// when a shuttle should be parked at q.dest (roughly), and when it touches down at Pocket City (seconds from now, or
// a long way off): random arrivals keep clear of it
function shuttleEta(q){
  if(q.ph==='gate')return FCLK;if(q.ph==='app')return FCLK+q.ax/69+TAXI_IN(q.dest);
  if(q.ph==='fly')return FCLK+(q.R.len-q.d)/80+q.R.axEnd/69+TAXI_IN(q.dest);
  if(q.ph==='taxi'&&q.P.end==='gate')return FCLK+(q.P.len-q.d)/9+5;
  if(q.ph==='roll')return FCLK+q.rt.leg[q.dest];
  return Math.max(q.eta,FCLK+(q.ph==='taxi'?(q.P.len-q.d)/10+10:TAXI_OUT(oth(q.rt,q.dest)))+q.rt.leg[q.dest]);}
const shuttleTd=q=>!q.shuttle||q.dest!=='PC'?1e9:q.ph==='fly'?(q.R.len-q.d)/80+q.R.axEnd/69:q.ph==='app'?q.ax/69:1e9;
// when it'll actually go, and whether that's late
const shuttleGo=q=>q.ph==='gate'?q.go:Math.max(q.dep,shuttleEta(q)+TURN_MIN);
// a free stand at a regional airport (or -1)
const freeStand=(A,q)=>STAND_PREF.find(k=>A.stand[k]===null||A.stand[k]===q)??-1;
// its gate at Pocket City (by the slot), or a stand to aim for at a regional airport (it takes the free one when it
// gets there: regArrivalPath)
function shuttleGateFor(q){const R=q.rt,A=REG_BY_ID[q.dest];
  if(A){q.G=null;q.S=freeStand(A,q);if(q.S<0)q.S=STAND_PREF[0];}else{const k=slotK(R,q.dep,'PC')%2;q.S=k;q.G=AIR_GATES.find(g=>g.name===R.gates[k]);}}
// at the start: every shuttle where its timetable says it is now (routeCycle; shuttle i of a route is i slots after
// the first): parked at a gate or stand, in the air, or on the approach
function initShuttles(){
  FCLK=FLAST=sailNow();let sid=0;
  const park=(q,at,dep)=>{const A=REG_BY_ID[at];let k=0,G=null;
    if(A){k=freeStand(A,q);if(k<0)return false;}else{k=slotK(q.rt,dep,at)%2;G=AIR_GATES.find(g=>g.name===q.rt.gates[k]);if(G.plane)return false;}
    Object.assign(q,{ph:'gate',at,dest:at,dep,go:dep,G,S:k,y:0,v:0,gear:true});
    if(A){[q.pu,q.pv]=A.st[k];q.h=A.sth;A.stand[k]=q;}else{q.pu=G.u;q.pv=G.cv;q.h=G.h;G.plane=q;}return true;};
  // between two airports: e game minutes after leaving `from` (taxiing out: just lifted off; then along the route in
  // the air, down the glide path, or already in and parked)
  const travel=(q,from,dep,to,next)=>{const R=q.rt,A=REG_BY_ID[from],e=FCLK-dep;
    Object.assign(q,{at:null,dest:to,dep:next,eta:FCLK,fno:flightNo(R,from,dep),rd:A?A.rw.d:[-1,0],y:15,v:86,gear:false});
    if(A)[q.pu,q.pv]=RP(A,600,4430);else{q.pu=900;q.pv=-400;}
    startFlight(q);const air=q.R.len/84,x=Math.max(0,e-TAXI_OUT(from)-30);
    if(x<air){q.d=x*84;[q.pu,q.pv,q.h]=planePathAt(q.R,q.d);q.y=flyAlt(q,q.d);q.gear=q.d>q.R.len-3000;}
    else{const ax=q.R.axEnd-(x-air)*69;
      if(ax<300&&park(q,to,next))return;
      const rw=rwOf(to),d=Math.max(ax,600);
      Object.assign(q,{ph:'app',rw,ax:d,v:PLN.app,y:d*PLN.glide,pitch:0.05,gear:true,pu:rw.td[0]-rw.d[0]*d,pv:rw.td[1]-rw.d[1]*d,h:Math.atan2(-rw.d[0],-rw.d[1])});}
    shuttleGateFor(q);};
  for(const R of ROUTES){const {ev,C}=routeCycle(R),o=offAt(R,R.a),[e0,e1]=ev;
    if(C!==R.n*R.slot)console.warn('flights: '+R.a+'-'+R.b+' needs '+C/R.slot+' shuttles, has '+R.n);
    for(let i=0;i<R.n;i++){const ph=((FCLK-o-i*R.slot)%C+C)%C,base=FCLK-ph;  // (how far into its round trip; when it began)
      const q=newPlane(R.L,'gate',0,0,0);Object.assign(q,{shuttle:true,rt:R,sid:sid++});
      if(ph<e0.arr-o)travel(q,e0.from,base,e0.to,base+e1.dep-o);
      else if(ph<e1.dep-o){if(!park(q,e0.to,base+e1.dep-o))travel(q,e0.from,FCLK-TAXI_OUT(e0.from)-30-q.rt.leg[e0.to],e0.to,base+e1.dep-o);}
      else if(ph<e1.arr-o)travel(q,e1.from,base+e1.dep-o,e1.to,base+C);
      else if(!park(q,R.a,base+C))travel(q,e1.from,FCLK-TAXI_OUT(e1.from)-30-q.rt.leg[e1.to],R.a,base+C);}}}

/* on the ground at a regional airport (in its template's coordinates, turned to suit: RP) */
// One runway, used one way: planes land heading "south" and take off that way too. Arrivals leave at the exit
// (z 4780) and come "north" up the south half of the taxiway; departures go north up its north half to the runway's
// north end, so the two never meet on it. Only the apron is shared (A.lock), and the stands (A.stand).
// landing: the rollout, off at the exit, up the taxiway, holding before the apron (letting a shuttle that's about to
// leave go first) until a stand is free, onto it (the path's the same up to the hold whichever stand, so it's simply
// swapped for the one to the stand it gets)
function regArrivalPath(q){const A=REG_BY_ID[q.dest],T=(x,z)=>RP(A,x,z),sz=TST[q.S],P=planePath([T(600,3970),T(600,4780),T(700,4780),T(700,sz),T(859,sz)]);
  P.fastEnd=planePathNear(P,...T(600,4720));P.end='gate';
  P.holds=[{d:planePathNear(P,...T(700,4320)),ok:o=>(A.lock===o||A.lock===null&&!PLANES.some(w=>w.shuttle&&w.ph==='gate'&&w.at===A.id&&w.dest===A.id&&w.go-FCLK<40))&&freeStand(A,o)>=0,
    pass:o=>{A.lock=o;const k=freeStand(A,o);if(k!==o.S){o.S=k;o.P=regArrivalPath(o);}A.stand[k]=o;}}];return P;}
// pushed back off the stand, tail swinging "south", so it ends up facing north
const regPushPath=q=>{const A=REG_BY_ID[q.at],sz=TST[q.S];return planePath([RP(A,859,sz),RP(A,805,sz),RP(A,805,sz+30)],18);};
// then across the apron onto the taxiway (letting go of the apron), up to the runway's north end and onto it facing
// south, waiting while a shuttle is on its final approach or still rolling out
function regDeparturePath(q){const A=REG_BY_ID[q.at],T=(x,z)=>RP(A,x,z),sz=TST[q.S],P=planePath([T(805,sz+30),T(805,4150),T(700,4150),T(700,3760),T(600,3760),T(600,3830)]);P.end='roll';P.rd=A.rw.d;
  P.holds=[{d:planePathNear(P,...T(700,4100)),ok:()=>true,pass:o=>{if(A.lock===o)A.lock=null;}},
    {d:planePathNear(P,...T(700,3830)),ok:o=>!PLANES.some(w=>w!==o&&w.shuttle&&w.dest===A.id&&(w.ph==='app'||w.ph==='fly'&&w.R.len-w.d<1500||w.ph==='taxi'&&w.P.end==='gate'&&w.d<w.P.fastEnd+40)),pass:()=>{}}];return P;}

/* the shuttle's turn-round */
// at the gate until it's time to go (q.go), then pushed back (once its lane or the regional airport's apron is free);
// its next departure, from the other end, is planned now
function shuttleGate(q,dt){q.t=q.go-FCLK;if(q.t>0)return;
  const A=REG_BY_ID[q.at];if(A?A.lock!==null:LANE_LOCK.get(q.G.lane)!==null)return;
  const P=player.plane;if(P&&P.q===q&&P.done)leavePlane('The crew saw you off the plane: a ticket is good for one flight');  // (still aboard after arriving)
  const f=player.flight;if(f&&f.q===q.id&&f.dep===q.dep&&!(P&&P.q===q)){player.flight=null;toast('Flight '+f.fno+' to '+cityName(f.to)+' has left without you');}
  q.fno=flightNo(q.rt,q.at,q.dep);q.dest=oth(q.rt,q.at);
  // (a route's only shuttle keeps to its timetable even when it's late, leaving late too rather than standing a
  // whole day; with several, a late one takes the next slot it can make)
  const run=TAXI_OUT(q.at)+q.rt.leg[q.dest];q.eta=FCLK+run;q.dep=nextSlot(q.rt,q.dest,(q.rt.n>1?FCLK:q.dep)+run+TURN,q);
  q.ph='push';q.d=0;q.v=0;q.rev=true;q.hold=0;
  if(A){A.lock=q;q.P=regPushPath(q);}else{LANE_LOCK.set(q.G.lane,q);q.P=pushPath(q.G);}}
// off its stand: the gate is free for the next one
function shuttlePushed(q){const A=REG_BY_ID[q.at];if(!A){if(q.G.plane===q)q.G.plane=null;}else if(A.stand[q.S]===q)A.stand[q.S]=null;}
// taking off: its gate at the other end
function shuttleRoll(q){const A=REG_BY_ID[q.at];if(A&&A.lock===q)A.lock=null;q.at=null;shuttleGateFor(q);}
function shuttleParked(q){q.at=q.dest;q.go=Math.max(q.dep,FCLK+TURN_MIN);q.t=q.go-FCLK;const A=REG_BY_ID[q.at];if(A&&A.lock===q)A.lock=null;
  if(player.plane&&player.plane.q===q){player.flight=null;player.plane.done=true;toast('Welcome to '+cityName(q.at)+'! Press E to get off');}}

/* in the air */
// to Port Amber: on west from 27R, a left turn south, over the city and out across the sea on a long straight final
const routePA=q=>Object.assign(planePath([[q.pu,q.pv],[-200,-400],[-200,1520]],600),{axEnd:3850});
// to Pocket City: south off 18, a left turn east over Port Amber, north-east across the sea and over the eastern
// suburbs, round west onto 27L
const routePC=q=>Object.assign(planePath([[q.pu,q.pv],[-200,6700],[900,6700],[4300,1500],[4300,400],[3380,400]],700),{axEnd:1500});
// anywhere else: 2 km on the way it took off, round toward a point 1.5 km before the start of the destination's final
// approach (in two turns if it's behind), then along the final (coming round to it in two turns if it's from the
// wrong side: a downwind leg and a base leg)
function autoRoute(q){const rw=rwOf(q.dest),d=rw.d,ax=q.dest==='PC'?2500:3850,F=[rw.td[0]-d[0]*ax,rw.td[1]-d[1]*ax],B=[F[0]-d[0]*1500,F[1]-d[1]*1500];
  const o=q.rd,cosTo=(p,dir,t)=>{const x=t[0]-p[0],z=t[1]-p[1];return (dir[0]*x+dir[1]*z)/(Math.hypot(x,z)||1);};
  const side=(p,dir,t,s)=>{const c=dir[0]*(t[1]-p[1])-dir[1]*(t[0]-p[0]),n=c>0?[-dir[1],dir[0]]:[dir[1],-dir[0]];return [p[0]+n[0]*s,p[1]+n[1]*s];};
  const pts=[[q.pu,q.pv]],p=[q.pu+o[0]*2000,q.pv+o[1]*2000];pts.push(p);
  if(cosTo(p,o,B)<-0.2)pts.push(side(p,o,B,2500));
  const p0=pts[pts.length-1],w=[B[0]-p0[0],B[1]-p0[1]];if((w[0]*d[0]+w[1]*d[1])/(Math.hypot(...w)||1)<-0.2)pts.push(side(B,d,p0,1500));
  pts.push(B,F);return Object.assign(planePath(pts,700),{axEnd:ax});}
// the way in the air: Pocket City - Port Amber by hand, the rest automatic
const flightRoute=q=>q.rt.a==='PC'&&q.rt.b==='PA'?(q.dest==='PA'?routePA(q):routePC(q)):autoRoute(q);
// take-off to parked on route R, flying to `to` (R.leg): the take-off run, the route in the air (from where planes
// usually lift off), the approach and taxiing in (at Pocket City, up the spine to lane A, longer)
function legTime(R,to){const fr=oth(R,to),A=REG_BY_ID[fr],q={pu:0,pv:0,rd:A?A.rw.d:[-1,0],dest:to,rt:R};
  if(A)[q.pu,q.pv]=RP(A,600,4430);else{q.pu=900;q.pv=-400;}
  const P=flightRoute(q);
  return 30+P.len/84+P.axEnd/69+(to==='PC'?(AIR_GATES.find(G=>G.name===R.gates[0]).direct?150:200):90);}
for(const R of ROUTES)R.leg={[R.a]:legTime(R,R.a),[R.b]:legTime(R,R.b)};
function startFlight(q){q.ph='fly';q.R=flightRoute(q);q.d=0;q.y0=q.y;q.R.yEnd=q.R.axEnd*PLN.glide;}
// height along the route: climbing, cruising at 320 m, then down to meet the glide path where the route ends
const flyAlt=(q,s)=>Math.min(q.y0+s*PLN.climb,320,q.R.yEnd+(q.R.len-s)*0.055);
function flyStep(q,dt){const R=q.R,L=R.len,tv=q.d>L-1800?PLN.app:86;
  q.v+=clamp(tv-q.v,-dt*1.2,dt*1.5);q.d+=q.v*dt;
  const [u,v,h]=planePathAt(R,q.d),om=wrapA(h-q.h)/Math.max(dt,1e-3);q.pu=u;q.pv=v;q.h=h;
  q.roll+=(clamp(Math.atan(q.v*om/9.8),-0.45,0.45)-q.roll)*(1-Math.exp(-dt*1.5));  // (banking into turns)
  q.y=flyAlt(q,q.d);q.pitch+=(Math.atan((flyAlt(q,q.d+8)-q.y)/8)+0.04-q.pitch)*(1-Math.exp(-dt*1.5));
  if(q.y>40&&q.d<L-3000)q.gear=false;if(q.d>L-3000)q.gear=true;if(RWY_LOCK===q&&q.y>20)setRWY_LOCK(null);
  if(q.d>=L){q.ph='app';q.rw=rwOf(q.dest);q.ax=R.axEnd;q.gear=true;}}

/* riding: the cabin (window seats, rows of passengers, overhead bins), built once, drawn on the plane you're in */
const CAB_FL=PLANE_SILL,SEAT_EYE=[-1.3,CAB_FL+1.2,-12.12],LOOK0=1.05;  // (your eyes, in the left window seat; the way you look at first: forward and out of the window)
const cabinMat=new THREE.MeshLambertMaterial({vertexColors:true});
let cabin=null;
function cabinGeo(){const B=new GB(),TOP=5.8,WALL=0xeceae4,r=rng(4242);
  const ceil=(x0,z0,x1,z1,y,col)=>B.quad([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],[0,1,0],col);  // (faces down, lit as if up)
  B.box(0,CAB_FL-0.12,-1.25,3.7,0.12,25,0x4a5a78);ceil(-1.85,-13.75,1.85,11.25,TOP,0xf4f2ee);
  // the side walls, with openings where the windows are (the same places as outside)
  const wins=[];for(let z=-12.5;z<=10.6;z+=1.05)if(Math.abs(z+1)>2.2)wins.push(z);
  for(const s of [-1,1]){const x=s*1.86;B.box(x,CAB_FL,-1.25,0.1,4.2-CAB_FL,25,WALL);B.box(x,4.95,-1.25,0.1,TOP-4.95,25,WALL);
    let a=-13.75;for(const z of wins.concat([11.6])){const g0=z-0.3;if(g0-a>0.01)B.box(x,4.2,(a+g0)/2,0.1,0.75,g0-a,WALL);a=z+0.3;}  // (the windows are bigger inside than out)
    B.box(s*1.4,5.15,-1.25,0.8,0.62,24.5,0xf4f1ea);ceil(s*1.8,-13.5,s*1.0,11,5.15,0xd8d4cc);  // overhead bins
    B.box(s*1.0,5.08,-1.25,0.05,0.06,24.5,0xfff6dc);}  // reading-light strips
  B.box(0,CAB_FL,-13.75,3.7,TOP-CAB_FL,0.1,WALL);B.box(0,CAB_FL,-13.68,0.9,2,0.06,0xb8bec6);B.box(0,CAB_FL,11.3,3.7,TOP-CAB_FL,0.1,WALL);  // front (galley door) and back walls
  // rows of seats, three each side of the aisle, most taken (yours is the left window seat of the front row, with the
  // seat beside you free)
  for(let i=0;i<26;i++){const z=-12+i*0.85;
    for(const x of [-1.5,-1,-0.5,0.5,1,1.5]){B.box(x,CAB_FL+0.2,z,0.46,0.25,0.46,0x2f5fbf);B.box(x,CAB_FL+0.45,z+0.25,0.46,0.75,0.1,0x2f5fbf);B.box(x,CAB_FL+1.02,z+0.25,0.4,0.18,0.12,0xf4f4f0);
      if(!(i===0&&x<-0.7)&&r()<0.7)bakePerson(B,x,CAB_FL,z,0,-1,'sit',r,false,0.45);}}
  return B.build();}
function cabinMesh(){if(!cabin){cabin=new THREE.Mesh(cabinGeo(),cabinMat);cabin.matrixAutoUpdate=false;cabin.visible=false;scene.add(cabin);}return cabin;}
const _fm=new THREE.Matrix4(),_fv=new THREE.Vector3(),_fdir=new THREE.Vector3(),_fe=new THREE.Euler();
function planeMatrix(q,m){_fe.set(q.pitch,q.h,q.roll,'YXZ');m.makeRotationFromEuler(_fe);m.setPosition(AIR_X+q.pu,q.y+(q.y<0.5?AY.pave:0),AIR_Z+q.pv);return m;}
// each frame aboard: you're at your seat (so the city streams round you), hidden
function planeRideStep(){const q=player.plane.q;planeMatrix(q,_fm);_fv.set(...SEAT_EYE).applyMatrix4(_fm);
  player.x=_fv.x;player.z=_fv.z;player.y=_fv.y-1.6;player.man.g.visible=false;
  const night=clamp(1-sun.intensity/0.25,0,1);cabinMat.emissive.setScalar(0.1+0.16*night);}  // (the cabin lights, brighter at night)
// the camera: at your eyes, the mouse looking round relative to the plane (it banks and climbs with you), or V: outside
function planeCamera(dt){const P=player.plane,q=P.q;planeMatrix(q,_fm);
  if(P.view==='in'){_fv.set(...SEAT_EYE).applyMatrix4(_fm);camera.position.copy(_fv);const p=clamp(cam.pitch,-1.2,1.2),a=cam.yaw;
    _fdir.set(-Math.sin(a)*Math.cos(p),-Math.sin(p),-Math.cos(a)*Math.cos(p)).transformDirection(_fm);
    camera.up.set(0,1,0).transformDirection(_fm);camera.lookAt(_fv.add(_fdir));}
  else{const p=clamp(cam.pitch,0.02,1.2),d=75,cx=AIR_X+q.pu,cy=q.y+4,cz=AIR_Z+q.pv;camera.up.set(0,1,0);
    camera.position.set(cx+Math.sin(cam.yaw)*Math.cos(p)*d,Math.max(cy+Math.sin(p)*d,1.5),cz+Math.cos(cam.yaw)*Math.cos(p)*d);camera.lookAt(cx,cy,cz);}
  const fov=P.view==='in'?74:62;if(Math.abs(camera.fov-fov)>0.05){camera.fov=lerp(camera.fov,fov,0.2);camera.updateProjectionMatrix();}}
function togglePlaneView(){const P=player.plane;if(!P)return;P.view=P.view==='in'?'out':'in';if(P.view==='out'){cam.yaw=P.q.h+Math.PI*0.7;cam.pitch=0.25;}else{cam.yaw=LOOK0;cam.pitch=0.05;}}


/* boarding and getting off */
// where you board: the cab of a shuttle gate's jet bridge (Pocket City), or the airstairs of a stand (a regional
// airport): {q: the shuttle boarding there or null, at, gate}
function boardablePlane(){const p=player;if(p.car||p.plane||p.ship||p.bus||p.wheel||p.inside||p.deck)return null;
  for(const G of AIR_GATES)if(G.shuttle){const x=AIR_X+G.u-G.d*4.45,z=AIR_Z+G.cv-G.d*14;
    if(Math.hypot(p.x-x,p.z-z)<2.6&&Math.abs(p.y-PLANE_SILL)<1)return {q:PLANES.find(q=>q.shuttle&&q.G===G&&q.ph==='gate'&&q.at==='PC')||null,at:'PC',gate:G.name};}
  for(const A of REG_AIR){const [tx,tz]=A.TI(p.x,p.z);if(Math.abs(tx-873)>20||Math.abs(tz-4200)>80)continue;
    for(let i=0;i<TST.length;i++){const z=TST[i];
      if(Math.hypot(tx-873,tz-(z-10.4))<2.2&&p.y<1||Math.hypot(tx-873,tz-(z-2.8))<1.6&&Math.abs(p.y-PLANE_SILL)<1)
        return {q:PLANES.find(q=>q.shuttle&&q.S===i&&q.ph==='gate'&&q.at===A.id)||null,at:A.id,gate:String(i+1)};}}
  return null;}
const validFlight=q=>{const f=player.flight;return !!q&&!!f&&f.q===q.id&&f.dep===q.dep&&q.at===f.from&&q.t>12;};
function noFlight(b){const q=b.q;
  toast(!q?'No plane at gate '+b.gate+' right now: check the departures board':q.t<=12?'Boarding has closed for flight '+flightName(q)
    :'You need a ticket for flight '+flightName(q)+' to '+cityName(oth(q.rt,q.at))+': '+(b.at==='PC'?'check-in is downstairs':'the ticket desk is inside'));}
function boardPlane(q){const fno=flightName(q),to=oth(q.rt,q.at);fadeSwap(()=>{const p=player;p.plane={q,view:'in',fno,to};p.vy=0;cam.yaw=LOOK0;cam.pitch=0.05;cabinMesh();carThud(0.05);
  toast('Welcome aboard '+q.rt.air+' flight '+fno+' to '+cityName(to)+' · look out of the window with the mouse · V: watch from outside');});}
function planeExit(){const q=player.plane.q;
  if(q.ph!=='gate'){toast(q.ph==='fly'||q.ph==='app'||q.ph==='roll'?'Please stay in your seat: we land in '+cityName(player.plane.to)+' soon':'Please stay in your seat until we reach the gate');return;}
  leavePlane(player.plane.done?'Thank you for flying '+q.rt.air+'!':'');}
// off the plane: into the jet bridge's cab (Pocket City) or onto the top of the airstairs (a regional airport)
function leavePlane(msg){const q=player.plane.q;fadeSwap(()=>{const p=player,A=REG_BY_ID[q.at];
  if(A){[p.x,p.z]=A.T(873,TST[q.S]-2.8);p.h=A.dh;}else{const G=q.G;p.x=AIR_X+G.u-G.d*4.45;p.z=AIR_Z+G.cv-G.d*14;p.h=Math.atan2(0,G.d);}
  p.y=PLANE_SILL;p.vy=0;p.plane=null;camera.up.set(0,1,0);p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.2;
  if(cabin)cabin.visible=false;if(msg)toast(msg);});}

/* tickets: at Pocket City's check-in islands (pick where to), or a regional airport's ticket desk */
function nearCheckIn(){const p=player;if(p.car||p.plane||p.inside||p.deck||p.y>1)return null;
  const u=p.x-AIR_X,v=p.z-AIR_Z;
  if(u>211&&u<249&&[-90,-55,55,90].some(iv=>Math.abs(Math.abs(v-iv)-3.8)<1.2))return 'PC';
  for(const A of REG_AIR){const [tx,tz]=A.TI(p.x,p.z);if(Math.abs(tx-921)<5.5&&Math.abs(tz-4172.6)<1.3)return A.id;}
  return null;}
// the next departures from `at`: every shuttle parked there or on its way there {q, dep, go (when it'll really go)};
// and a route's only shuttle while it's at the other end (or on its way there): when its timetable has it leave `at`
// next (the same time it'll be given when it heads this way: shuttleGate), so its flight can be sold already
function nextDeps(at){const o=[];
  for(const q of PLANES){if(!q.shuttle)continue;const R=q.rt;
    if(q.dest===at&&!(q.ph==='gate'&&q.at!==at))o.push({q,dep:q.dep,go:shuttleGo(q)});
    else if(R.n===1&&(R.a===at||R.b===at)){const fr=oth(R,at),run=TAXI_OUT(fr)+R.leg[at],dep=slotAfter(R,at,q.dep+run+TURN);
      o.push({q,dep,go:Math.max(dep,shuttleGo(q)+run+TURN_MIN),pred:true});}}
  return o.sort((a,b)=>a.dep-b.dep);}
// the next flight from `at` to `to` you can still make
function nextFlight(at,to){
  for(const d of nextDeps(at)){const q=d.q;if(oth(q.rt,at)!==to||d.go-FCLK<(at==='PC'?40:20))continue;
    return {q,go:d.go,dep:d.dep,fno:flightNo(q.rt,at,d.dep),gate:d.pred?gateTxt('gate -'):gateTxt(gateOf(q))};}
  return null;}
// with more than one place to fly to, E opens the menu instead
function buyFlight(at,to){const ds=destsFrom(at);if(!to){if(ds.length>1){showTickets(at);return;}to=ds[0];}
  const f=nextFlight(at,to);if(!f){toast('No more flights to '+cityName(to)+' right now, sorry: check the departures board');return;}const q=f.q;
  if(player.flight&&player.flight.q===q.id&&player.flight.dep===f.dep){toast('You already have a ticket for flight '+f.fno);return;}
  player.flight={q:q.id,dep:f.dep,fno:f.fno,to,from:at};carThud(0.03);
  const late=f.go>f.dep+1?' (delayed, about '+clockStr(f.go)+')':'',every=q.rt.slot/60;
  toast('One ticket to '+cityName(to)+' · flight '+f.fno+' at '+clockStr(f.dep)+late+' from '+f.gate+' · '
    +(q.ph==='gate'&&q.dep===f.dep?'boarding now':'boarding when the plane gets in')+' · '+(every>=24?'one flight a day':'flights leave every '+every+' hours'));}
// the menu: one row per destination with its next flight; a click, or keys 1-4, buys; Esc or E closes it
let TK_AT=null;
const ticketsOpen=()=>TK_AT!==null;
function showTickets(at){TK_AT=at;$('tickets').classList.toggle('hidden',at===null);if(at===null){$('tickets').querySelector('h2').textContent='Where to?';$('tkBody').innerHTML='';return;}  // (a shop's menu renames it: js/v2shops.js)
  if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  $('tkNote').textContent='Flights from '+cityName(at)+'. Pick where you want to go: your ticket is for the next flight there.';
  const rows=$('tkRows');rows.innerHTML='';
  destsFrom(at).forEach((to,i)=>{const f=nextFlight(at,to),R=routeOf(at,to),b=document.createElement('button');b.className='tkrow';b.disabled=!f;
    const late=f&&f.go>f.dep+1?' · delayed, about '+clockStr(f.go):'';
    b.innerHTML='<span class="tkn">'+(i+1)+'</span><span><b>'+cityName(to)+'</b><small>'+(f?R.air+' '+f.fno+' · '+clockStr(f.dep)+late+' · '+f.gate:'No more flights right now')+'</small></span><span class="tkt">'+(R.slot>=1440?'daily':'every '+R.slot/60+' h')+'</span>';
    b.addEventListener('click',()=>{showTickets(null);buyFlight(at,to);});rows.appendChild(b);});}
$('tkClose').addEventListener('click',()=>showTickets(null));
// keys while it's open (js/input.js): true if it took the key
function ticketKey(e){if(!ticketsOpen())return false;
  if(e.code==='Escape'||e.code==='KeyE'){showTickets(null);return true;}
  const m=/^(Digit|Numpad)([1-9])$/.exec(e.code);if(m){const b=$('tkRows').children[+m[2]-1];if(b&&!b.disabled)b.click();return true;}
  return true;}
// the hint by a desk
function checkInHint(at,tap){const ds=destsFrom(at);
  if(ds.length>1)return tap+' to buy a ticket: flights to '+ds.map(cityName).join(', ');
  const f=nextFlight(at,ds[0]);return f?tap+' to buy a ticket to '+cityName(ds[0])+' (flight '+f.fno+' at '+clockStr(f.dep)+', '+f.gate+')':'No more flights today';}
// the HUD's words for it
function flightMode(){const P=player.plane,q=P.q,st=q.ph==='gate'?(P.done?'arrived at '+gateName(q):'boarding · departs '+clockStr(q.go)+(q.go>q.dep+1?' (delayed)':''))
    :q.ph==='push'?'pushing back':q.ph==='taxi'?(q.P.end==='gate'?'taxiing to '+gateName(q,q.dest):'taxiing to the runway'):q.ph==='roll'?'taking off':q.ph==='app'?'landing':'in the air';
  return 'Flight '+P.fno+' · to '+cityName(P.to)+' · '+st;}
const flightTicket=()=>{const f=player.flight;if(!f)return '';const q=PLANES.find(o=>o.id===f.q),go=q&&q.dep===f.dep?shuttleGo(q):f.dep;
  return ' · ticket: flight '+f.fno+' to '+cityName(f.to)+' at '+clockStr(f.dep)+(go>f.dep+1?' (delayed, '+clockStr(go)+')':'')+(q&&q.dep===f.dep?', '+gateTxt(gateOf(q)):'');};

/* departures boards (a canvas, redrawn every couple of seconds while you're near): the shuttles, and a few more */
const BOARDS=[];
function flightBoard(at,x,y,z,ry,w,h){const cv=document.createElement('canvas');cv.width=512;cv.height=Math.round(512*h/w);
  const tex=new THREE.CanvasTexture(cv),m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));
  m.position.set(x,y,z);m.rotation.y=ry;m.visible=false;scene.add(m);BOARDS.push({at,m,cv,tex,t:0});}
flightBoard('PC',AIR_X+249.15,11.5,AIR_Z,-Math.PI/2,24,4.6);
for(const A of REG_AIR){const [x,z]=A.T(913,4233.58);flightBoard(A.id,x,3.3,z,Math.PI+A.dh,8,2.2);}  // (on the wall facing the ticket desk)
// a few made-up flights to elsewhere, each at the same times every day (every 6 hours from `t0`)
const MORE=[['PC','FARHOLM','A7',35,'PA'],['PC','SALT BAY','B6',95,'BL'],['PC','KESTREL ISLES','A8',160,'PA'],['PC','CORAL KEY','B5',230,'BL'],['PC','HOLLOWAY','B7',300,'PA'],
  ['PA','SAN TERRA','2',130,'AW'],['PA','OLIVE COAST','1',250,'AW'],['BW','KESTREL ISLES','1',200,'BL']];
// the shuttles' next departures (on time, boarding, closed, or delayed with the new time), then the others
function updateFlightBoards(){const now=FCLK;
  for(const B of BOARDS){const d=Math.hypot(camera.position.x-B.m.position.x,camera.position.z-B.m.position.z);B.m.visible=d<350;if(!B.m.visible||performance.now()/1000<B.t)continue;B.t=performance.now()/1000+2;
    const c=B.cv.getContext('2d'),W=B.cv.width,H=B.cv.height,at=B.at;
    const rows=nextDeps(at).slice(0,5).map(({q,dep,go,pred})=>{const late=go>dep+1;
      return [dep,flightNo(q.rt,at,dep),cityName(oth(q.rt,at)).toUpperCase(),pred?'-':gateOf(q).split(' ')[1],!pred&&q.ph==='gate'?(q.t>12?'BOARDING':'CLOSED'):late?'EXP '+clockStr(go):'ON TIME'];});
    const more=MORE.filter(m=>m[0]===at).map(([,dest,g,t0,al],i)=>{const t=t0+Math.ceil((now+5-t0)/360)*360;return [t,al+(210+i*23+Math.round(t0/90)),dest,g,''];});
    more.sort((a,b)=>a[0]-b[0]);rows.push(...more.slice(0,6-rows.length));
    rows.sort((a,b)=>a[0]-b[0]);
    c.fillStyle='#14161b';c.fillRect(0,0,W,H);c.fillStyle='#ffd46b';c.font='bold '+Math.round(H*0.13)+'px monospace';c.textBaseline='top';c.fillText('DEPARTURES',W*0.03,H*0.04);
    c.font=Math.round(H*0.1)+'px monospace';
    rows.slice(0,6).forEach((r,i)=>{const y=H*(0.24+i*0.125);c.fillStyle=r[4]==='BOARDING'?'#7dff9a':'#fff1d0';
      c.fillText(clockStr(r[0])+' '+r[1].padEnd(6)+' '+r[2].padEnd(13)+' '+String(r[3]).padEnd(3)+' '+r[4],W*0.03,y);});
    B.tex.needsUpdate=true;}}
function setFCLK(v){return FCLK=v;}  // (other files can't assign an import: they call this)
function setFLAST(v){return FLAST=v;}  // (other files can't assign an import: they call this)
function setTK_AT(v){return TK_AT=v;}  // (other files can't assign an import: they call this)
export {PLANE_SILL,RP,TST,STAND_PREF,PA_ST,rwOf,cityName,ROUTES,oth,routeOf,destsFrom,TURN,TURN_MIN,TAXI_OUT,TAXI_IN,
  FCLK,FLAST,offAt,slotAfter,slotK,flightNo,gateOf,gateTxt,flightName,gateName,nextSlot,routeCycle,shuttleEta,
  shuttleTd,shuttleGo,freeStand,shuttleGateFor,initShuttles,regArrivalPath,regPushPath,regDeparturePath,shuttleGate,
  shuttlePushed,shuttleRoll,shuttleParked,routePA,routePC,autoRoute,flightRoute,legTime,startFlight,flyAlt,flyStep,
  CAB_FL,SEAT_EYE,LOOK0,cabinMat,cabin,cabinGeo,cabinMesh,_fm,_fv,_fdir,_fe,planeMatrix,planeRideStep,planeCamera,
  togglePlaneView,boardablePlane,validFlight,noFlight,boardPlane,planeExit,leavePlane,nearCheckIn,nextDeps,nextFlight,
  buyFlight,TK_AT,ticketsOpen,showTickets,ticketKey,checkInHint,flightMode,flightTicket,BOARDS,flightBoard,MORE,
  updateFlightBoards,setTK_AT,setFLAST,setFCLK};

/* ---------- taxis ---------- */
import {$,CH,DAY_LEN,R,R0,clamp,coarse,pick} from './util.js';
import {cityAt,roadLand} from './worldplan.js';
import {junctionName} from './streets.js';
import {camera} from './renderer.js';
import {chunks,groundY,makeChunk} from './world.js';
import {roadOpen} from './parkway.js';
import {linkAt} from './highway.js';
import {boxNear,gatherBoxes,obbDist} from './collision.js';
import {carSideAt} from './carparts.js';
import {CAR_TYPES,facet,chooseNext,freeCars,legLen,makeCar,roadPt,spawnTraffic,tPose,traffic,turnGeom} from './cars.js';
import {STOP_LANDMARKS,busStopNear,smooth01} from './bus.js';
import {BM,actx,bmX,bmZ,boardIn,boardOut,cam,canBoard,carHorn,carThud,cayHail,cayTaxiHere,ctMenu,dayT,fadeSwap,fading,
  master,muted,player,playing,setDayT,showBigMap,toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// Yellow cabs drive round the five cities (Pocket City, Port Amber, Kingsford, Linden, Brightwater) as ordinary
// traffic. C (or the Taxi button) on foot in a city calls one: the nearest free cab drives to the street beside you
// (or a new one comes from out of sight) and pulls in to the kerb. E beside it gets you in, and the big map opens to
// pick where to go: a click on a street in the same city (taxis never leave their city). Then either ride there (the
// cab drives the streets, stopping at lights, and pulls in at the kerb; E gets you out) or skip the ride (a fade, and
// you're there, the clock moving on as long as the ride would have taken). N in the cab, on the way, offers to skip
// the rest of the ride or to pick a new destination; E gets you out whenever the cab is stopped (at a light, say).
// A cab on a job: c.taxi = {job: 'come' | 'ride', ph: 'go' | 'wait' | 'arrived', city, goal: {node, d, s}, from}.
// It follows the shortest way through the city's streets (taxiRoute, worked out again at every junction, so a
// detour round a blocked junction just gets a new route) and stops at goal.s along the street goal.node -> d.
// Paint the checks on the curved door skins so they stop at the gaps
// and follow the handles when a passenger opens a door.
function cabChecks(B,target,s,start,end){
  const at=(z,y)=>carSideAt(B,s,z,y,.008).p;
  for(let i=0;i<12;i++){
    const a=Math.max(start,-.9+i*.153),b=Math.min(end,-.9+(i+1)*.153);
    if(b<=a)continue;
    for(let j=0;j<2;j++){
      const y=.474+j*.072;
      facet(target,[at(a,y),at(a,y+.072),at(b,y+.072),at(b,y)],(i+j)%2?0x16181c:0xf4f4f0,[s,0,0]);
    }
  }
}
CAR_TYPES.taxi={name:'Taxi',top:34,accel:12,steer:1,grip:1,hw:1,hl:2.25,wr:0.35,wx:0.95,wz:1.38,pitch:1,cam:0,build(B,L,col){
  CAR_TYPES.sedan.build(B,L,col,cabChecks);
  if(!B.panels)for(const sx of [-1,1])for(let i=0;i<8;i++)B.box(sx*1.0,0.56,-1.75+i*0.5,0.02,0.14,0.25,i%2?0x16181c:0xf4f4f0);  // the chequered stripe
  B.box(0,1.52,0.35,0.5,0.06,0.32,0x16181c);L.box(0,1.58,0.35,0.62,0.2,0.3,0xffe58a);}};  // the TAXI light on the roof (lit at night)
const TAXI_COL=0xf2c12e,TAXI_V=11,TAXI_LO=-1.5;  // colour, cruising speed on a job (m/s), how far toward the kerb it pulls in
const TAXI_CITY=c=>c&&!c.town&&!c.estate?c:null;  // (cities only: no taxis in the towns)
const TAXI={c:null,pick:null};  // the cab you've called or are in; the destination chosen on the map but not confirmed yet
const DIRS4=[[1,0],[0,1],[-1,0],[0,-1]];
const taxiCityAt=(x,z)=>TAXI_CITY(cityAt(Math.floor(x/CH),Math.floor(z/CH)));
// a street (from node in direction d) a cab of city C may use: open, not into the sea, not a highway, and with the
// city on at least one side
function taxiStreet(C,node,d){
  if(!roadLand(node,d)||!roadOpen(node,d)||linkAt(node,d))return false;
  const ax=Math.min(node[0],node[0]+d[0]),az=Math.min(node[1],node[1]+d[1]);
  return d[0]?cityAt(ax,az-1)===C||cityAt(ax,az)===C:cityAt(ax-1,az)===C||cityAt(ax,az)===C;}
// the shortest way (in streets) from junction J, arriving in direction din, to the street goal.node -> goal.d:
// returns the direction to take at J. No U-turns, unless there's no other way (a dead end).
function taxiRoute(C,J,din,goal){
  const key=(n,i)=>((n[0]+4096)*8192+(n[1]+4096))*4+i;
  for(const uturn of [false,true]){
    const seen=new Set(),q=[[J,din,null]];let head=0;
    while(head<q.length&&q.length<20000){const [n,d,first]=q[head++];
      const opts=[d,[-d[1],d[0]],[d[1],-d[0]]];if(uturn)opts.push([-d[0],-d[1]]);
      for(const nd of opts){if(!taxiStreet(C,n,nd))continue;const f=first||nd;
        if(n[0]===goal.node[0]&&n[1]===goal.node[1]&&nd[0]===goal.d[0]&&nd[1]===goal.d[1])return f;
        const nn=[n[0]+nd[0],n[1]+nd[1]],k=key(nn,DIRS4.findIndex(o=>o[0]===nd[0]&&o[1]===nd[1]));if(seen.has(k))continue;seen.add(k);q.push([nn,nd,f]);}}}
  return null;}
// how many streets that way is (for the estimate of how long the ride takes)
function taxiHops(C,node,d,goal){let n=[node[0]+d[0],node[1]+d[1]],dd=d,k=0;
  while(k<300){if(n[0]===goal.node[0]&&n[1]===goal.node[1]&&dd[0]===goal.d[0]&&dd[1]===goal.d[1])return k;
    const nd=taxiRoute(C,n,dd,goal);if(!nd)return null;n=[n[0]+nd[0],n[1]+nd[1]];dd=nd;k++;}return null;}
// the cab's turn at the next junction: along its route (false: no route, so it drives on like other traffic)
function taxiChooseNext(c){
  const T=c.taxi;if(!T||!T.goal||c.link)return false;
  if(T.job==='come'&&T.ph==='go')taxiPickSide(c);
  const J=[c.node[0]+c.d[0],c.node[1]+c.d[1]],nd=taxiRoute(T.city,J,c.d,T.goal);if(!nd)return false;
  c.nextLink=null;c.nd=nd;c.next=turnGeom(J,c.d,nd);c.next.link=null;return true;}
// a spot along the street to stop at, near s0: clear of cars parked at the kerb and of bus stops (looked at once its
// blocks are loaded)
function taxiSpot(node,d,s0){
  const pt={x:0,z:0},cx=Math.floor((node[0]*CH+d[0]*40-d[1]*3)/CH),cz=Math.floor((node[1]*CH+d[1]*40+d[0]*3)/CH),parked=[];
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ch=chunks.get((cx+i)+','+(cz+j));if(ch)parked.push(...ch.parked);}
  const ok=s=>{roadPt(node,d,s,TAXI_LO,pt);return !parked.some(o=>obbDist(pt.x,pt.z,o)<2.6)&&!busStopNear(pt.x,pt.z,16);};
  for(let k=0;k<=40;k+=2)for(const s of [s0+k,s0-k])if(s>=10&&s<=TAXI_SMAX&&ok(s))return s;
  return clamp(s0,10,TAXI_SMAX);}
const TAXI_SMAX=54;  // (the furthest along a street a cab stops: clear of the zebra at the end)
// the same spot on the street's other lane (the far side of the road from goal)
function taxiOpposite(C,g){const node=[g.node[0]+g.d[0],g.node[1]+g.d[1]],d=[-g.d[0],-g.d[1]];
  return taxiStreet(C,node,d)?{node,d,s:clamp(CH-12-g.s,10,TAXI_SMAX),far:true}:null;}
// a cab coming to pick you up stops on whichever side of the street it gets to first: yours (goal), or the far side
// (alt) if it's coming down that lane, rather than going round the block. Already in one of the lanes, it stops there
// if it can (up to 12 m past the spot, if it's too close to stop in time).
function taxiPickSide(c){
  const T=c.taxi;if(!T.alt||c.link)return;let best=null,bc=Infinity;
  for(const g of [T.goal,T.alt]){let cost=null;
    if(c.mode==='road'&&c.node[0]===g.node[0]&&c.node[1]===g.node[1]&&c.d[0]===g.d[0]&&c.d[1]===g.d[1]){
      const stop=c.s+c.v*c.v/4+2;  // (where it can stop: it brakes at about 2 m/s²)
      if(stop<=g.s)cost=g.s-c.s;else if(stop<=Math.min(g.s+12,TAXI_SMAX)){g.s=stop;g.fixed=true;cost=g.s-c.s;}}
    if(cost===null&&c.mode==='road'){const h=taxiHops(T.city,c.node,c.d,g);if(h!==null)cost=legLen(c)-c.s+12+h*CH+g.s;}
    if(cost===null)continue;if(g.far)cost+=15;  // (you'd have to cross the road: only worth it if it saves a bit)
    if(cost<bc){bc=cost;best=g;}}
  if(best&&best!==T.goal){T.alt=T.goal;T.goal=best;}}
// the nearest street lane of city C to (x, z), the lane on the side nearer the point: {node, d, s, x, z, dist}
function taxiStreetNear(C,x,z){
  const bx=Math.floor(x/CH),bz=Math.floor(z/CH),pt={x:0,z:0};let best=null;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const cx=bx+i,cz=bz+j;
    for(const [n,ax] of [[[cx,cz],1],[[cx,cz+1],1],[[cx,cz],0],[[cx+1,cz],0]]){  // the block's four edges: north, south (along x), west, east (along z)
      for(const sg of [1,-1]){const d=ax?[sg,0]:[0,sg],node=sg>0?n:[n[0]+(ax?1:0),n[1]+(ax?0:1)];if(!taxiStreet(C,node,d))continue;
        const along=ax?(x-node[0]*CH)*sg:(z-node[1]*CH)*sg,s=clamp(along-6,10,50);roadPt(node,d,s,0,pt);
        const dist=Math.hypot(pt.x-x,pt.z-z);if(!best||dist<best.dist-0.01)best={node,d,s,x:pt.x,z:pt.z,dist};}}}
  return best;}
// a name for a place on street st: a landmark close by, else the junction at the nearer end of its street (js/streets.js)
function taxiPlaceName(st,C){
  for(const [lx,lz,name] of STOP_LANDMARKS)if(Math.hypot(lx-st.x,lz-st.z)<130)return name;
  const n=st.s<34?st.node:[st.node[0]+st.d[0],st.node[1]+st.d[1]];return junctionName(n[0],n[1])||'a street in '+C.name;}
// is this car free to be called (a cab driving along a city street, not on a job)?
const taxiFree=(c,C)=>c.type==='taxi'&&!c.taxi&&!c.bus&&!c.link&&!(c.mode==='turn'&&c.nlink)&&taxiCityAt(c.obj.position.x,c.obj.position.z)===C;

/* ---- calling a cab ---- */
function hailTaxi(){
  if(!playing()||fading)return;const p=player;
  if(TAXI.c&&!p.taxi){taxiDone(TAXI.c);TAXI.c=null;toast('Taxi cancelled');return;}
  if(cayTaxiHere(p.x,p.z)&&!(p.car||p.taxi||p.bus||p.train||p.ship||p.plane||p.wheel||p.inside||p.deck||p.boat||p.heli||p.swim)){cayHail();return;}  // (on the Sunset Islands, at any height: js/v2taxi.js)
  if(p.car||p.taxi||p.bus||p.train||p.ship||p.plane||p.wheel||p.inside||p.deck||p.y>3){toast('You can call a taxi on foot, out in the street');return;}
  const C=taxiCityAt(p.x,p.z);if(!C){toast('Taxis only run in the cities: there are none out here');return;}
  const st=taxiStreetNear(C,p.x,p.z);if(!st||st.dist>30){toast('Walk to a street to call a taxi');return;}
  const goal={node:st.node,d:st.d,s:taxiSpot(st.node,st.d,st.s)};
  // the nearest free cab within 200 m or so (the loaded streets), else a new one from out of sight
  let c=null,bd=R*CH-30;for(const o of traffic){if(!taxiFree(o,C))continue;const d=Math.hypot(o.obj.position.x-p.x,o.obj.position.z-p.z);if(d<bd&&d>15){bd=d;c=o;}}
  if(!c)c=taxiSpawn(C,p);
  if(!c){toast('No taxi free right now: try again in a moment');return;}
  c.taxi={job:'come',ph:'go',city:C,goal,alt:taxiOpposite(C,goal),t:0};c.cruise=TAXI_V;
  taxiPickSide(c);if(c.mode==='road'&&legLen(c)-c.s>18)chooseNext(c);  // (a new route from the next junction; mid-turn, it gets one in the next street)
  TAXI.c=c;whistle();toast('Taxi on its way: wait by the street');}
// a new cab on a city street 90..230 m away, out of sight round you
function taxiSpawn(C,p){
  for(let tries=0;tries<80;tries++){
    const node=[Math.round(p.x/CH)+((R0()*7)|0)-3,Math.round(p.z/CH)+((R0()*7)|0)-3],d=pick(DIRS4,R0),s=8+R0()*50,pt=roadPt(node,d,s,0,{}),dist=Math.hypot(pt.x-p.x,pt.z-p.z);
    if(dist<(tries<50?90:40)||dist>R*CH-10||!taxiStreet(C,node,d))continue;
    if(traffic.some(o=>Math.hypot(o.obj.position.x-pt.x,o.obj.position.z-pt.z)<14)||freeCars.some(o=>Math.hypot(o.obj.position.x-pt.x,o.obj.position.z-pt.z)<14))continue;
    const c=makeCar(TAXI_COL,'taxi');c.src='traffic';traffic.push(c);
    Object.assign(c,{mode:'road',node,d,s,cruise:TAXI_V,v:6,stuck:0,ignore:0,lo:0,loT:0,lov:0,held:0,link:null});c.taxi={city:C};chooseNext(c);tPose(c);return c;}
  return null;}
// a cab's job is over: it pulls out from the kerb and drives on as traffic
function taxiDone(c){if(!c.taxi)return;const T=c.taxi,stood=(T.ph==='wait'||T.ph==='arrived')&&!T.lane;
  c.taxi=stood&&c.mode==='road'?{from:{node:c.node,d:c.d,s:c.s}}:null;c.cruise=8+R0()*4;if(!c.taxi)c.busLo=null;}
// a short whistle when you call one (two quick rising notes)
function whistle(){if(!actx||muted)return;const t=actx.currentTime;
  for(const [a,f0,f1] of [[0,1600,2300],[0.22,1700,2600]]){const o=actx.createOscillator(),g=actx.createGain();o.type='sine';
    o.frequency.setValueAtTime(f0,t+a);o.frequency.exponentialRampToValueAtTime(f1,t+a+0.16);g.gain.setValueAtTime(0,t+a);g.gain.linearRampToValueAtTime(0.12,t+a+0.03);g.gain.linearRampToValueAtTime(0,t+a+0.18);
    o.connect(g);g.connect(master);o.start(t+a);o.stop(t+a+0.2);}}

/* ---- driving: called from updateTraffic for every cab with c.taxi; returns the speed to aim for ---- */
function taxiDrive(c,dt,target){
  const T=c.taxi;c.busLo=null;
  // pulling out from the kerb after standing there: an S-curve over 18 m (like a bus leaving a stop)
  if(T.from){const f=T.from;if(c.mode==='road'&&!c.link&&c.node[0]===f.node[0]&&c.node[1]===f.node[1]&&c.d[0]===f.d[0]&&c.d[1]===f.d[1]&&c.s-f.s<18&&c.loT<=0)
      c.busLo=TAXI_LO*(1-smooth01((c.s-f.s)/18));else T.from=null;}
  if(!T.job){if(!T.from)c.taxi=null;return target;}
  if(T.ph==='wait'||T.ph==='arrived'){c.busLo=T.lane?c.lo:TAXI_LO;c.loT=0;c.held=0;return 0;}  // (standing at the kerb: not overtaking anything)
  T.t+=dt;const G=T.goal;
  if(c.mode==='road'&&!c.link&&c.node[0]===G.node[0]&&c.node[1]===G.node[1]&&c.d[0]===G.d[0]&&c.d[1]===G.d[1]){
    if(!G.fixed&&chunks.has(Math.floor(c.obj.position.x/CH)+','+Math.floor(c.obj.position.z/CH))){G.fixed=true;G.s=taxiSpot(G.node,G.d,G.s);}  // (its blocks are loaded now: a spot clear of parked cars)
    const dd=G.s-c.s;
    if(dd>-1&&c.loT<=0){if(dd<28)c.busLo=TAXI_LO*smooth01((28-dd)/24);target=Math.min(target,Math.sqrt(4*Math.max(0,dd)));
      if(dd<0.5&&c.v<0.6){c.v=0;taxiArrive(c);return 0;}}}
  return target;}
function taxiArrive(c){const T=c.taxi;T.from=null;
  if(T.job==='come'){T.ph='wait';T.wt=0;carHorn(c.obj.position,c.T.pitch,false);toast(T.goal.far?'Your taxi is here, across the street: press E beside it to get in':'Your taxi is here: press E beside it to get in');}
  else{T.ph='arrived';if(player.taxi&&player.taxi.c===c)toast('Here we are: '+T.name+(coarse?'. Tap Car to get out':'. Press E to get out'));}}
// every frame: a called cab that waits too long or that you walk away from gives up
function updateTaxi(dt){
  const c=TAXI.c;if(!c)return;const T=c.taxi;
  if(!T||!traffic.includes(c)){TAXI.c=null;if(player.taxi)player.taxi=null;return;}  // (taken over or gone)
  if(player.taxi)return;
  const d=Math.hypot(c.obj.position.x-player.x,c.obj.position.z-player.z);
  if(T.job==='come'&&(T.t>(T.cay?240:150)||d>(T.cay?1200:R*CH+40)||player.car||player.inside||player.bus||player.train)){T.wt=(T.wt||0)+dt;
    if(T.wt>(player.car||player.inside||player.bus||player.train?20:3)){taxiDone(c);TAXI.c=null;toast('Your taxi gave up waiting and drove off');}}
  else if(T.ph==='wait'&&d>60){T.wt=(T.wt||0)+dt;if(T.wt>15){taxiDone(c);TAXI.c=null;toast('Your taxi gave up waiting and drove off');}}
  else T.wt=0;}

/* ---- riding ---- */
// a cab you can get into: the one you called, waiting at the kerb or standing still on its way (at a light, in a queue),
// or any free cab standing still in the street beside you
const taxiStill=c=>c.mode==='road'&&!c.link&&Math.abs(c.v)<0.5;
const boardableTaxi=()=>{const p=player;if(p.car||p.taxi||p.y>=3&&!(TAXI.c&&TAXI.c.taxi&&TAXI.c.taxi.cay))return null;
  const c=TAXI.c;if(c&&c.taxi&&(c.taxi.ph==='wait'||c.taxi.job==='come'&&taxiStill(c)))return obbDist(p.x,p.z,c)<(c.taxi.cay?3.2:2.2)?c:null;  // (an islands' cab: from the pavement's edge too)
  const C=taxiCityAt(p.x,p.z);if(!C)return null;
  for(const o of traffic)if(taxiFree(o,C)&&taxiStill(o)&&obbDist(p.x,p.z,o)<2.2)return o;return null;};
function boardTaxi(c){
  if(c!==TAXI.c){if(TAXI.c)taxiDone(TAXI.c);TAXI.c=c;c.taxi={city:taxiCityAt(c.obj.position.x,c.obj.position.z)};}
  // (it stays put from now on, so it doesn't drive off during the fade; got into in its lane, it stays in the lane: T.lane)
  const T=c.taxi;T.lane=T.ph!=='wait';T.job='ride';T.ph='arrived';T.goal=null;
  // (you walk round to the back door on the kerb side and climb in: js/carboard.js)
  if(!canBoard(c))return;boardIn(c,{pass:true,done:()=>{const p=player;p.taxi={c};p.man.g.visible=false;cam.lastLook=0;taxiStep();
    setTimeout(()=>{if(player.taxi&&player.taxi.c===c){if(!ctMenu())showBigMap(true);}},450);}});}
// where you sit: in the cab, moving with it
function taxiStep(){const c=player.taxi.c,q=c.obj.position;player.x=q.x;player.z=q.z;player.y=q.y;player.h=c.h;player.man.g.position.set(q.x,q.y,q.z);}
function taxiExit(){const c=player.taxi.c;if(Math.abs(c.v)>0.5){toast('Wait until the taxi stops');return;}leaveTaxi();}
// out of the back door on the kerb side (js/carboard.js); the cab waits till you're out
function leaveTaxi(){const c=player.taxi.c,T=c.taxi;
  if(canBoard(c)){if(T){if(T.ph==='go')T.lane=true;T.ph='arrived';}player.taxi=null;
    boardOut(c,{pass:true,done:()=>{TAXI.c=null;TAXI.pick=null;taxiDone(c);}});return;}
  fadeSwap(()=>{const c=player.taxi.c,q=c.obj.position,p=player,rx=Math.cos(c.h),rz=-Math.sin(c.h);  // out on the kerb side (the right)
    const free=o=>!gatherBoxes(q.x+rx*o,q.z+rz*o).some(b=>boxNear(b,q.x+rx*o,q.z+rz*o,0.4));
    // (onto the pavement if there's room: stopped in the lane at a light, the kerb is a bit further)
    const o=[3.4,2.6].find(free)||2.6;p.x=q.x+rx*o;p.z=q.z+rz*o;p.y=groundY(p.x,p.z,q.y+0.5);p.vy=0;p.h=c.h;p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);
    cam.yaw=c.h;cam.pitch=0.25;p.taxi=null;TAXI.c=null;TAXI.pick=null;taxiDone(c);carThud(0.12);});}

/* ---- choosing where to go on the big map (js/worldmap.js): pick mode while you're in a cab ---- */
const taxiPicking=()=>!!(player.taxi&&BM.open&&!(player.taxi.c.taxi&&player.taxi.c.taxi.cay));
// fit the cab's city in view when the map opens
function taxiMapView(){const C=player.taxi.c.taxi.city,r=C.rects[0],c=$('bigmapC');
  BM.x=(r[0]+r[2]+1)/2*CH;BM.z=(r[1]+r[3]+1)/2*CH;BM.s=clamp(Math.min(c.clientWidth/((r[2]-r[0]+1)*CH),(c.clientHeight-150)/((r[3]-r[1]+1)*CH))*0.92,0.05,0.6);BM.dirty=true;taxiBar();}
// a click on the map: the nearest street of the city there, or why not
function taxiMapClick(x,z){
  const c=player.taxi.c,C=c.taxi.city,there=TAXI_CITY(cityAt(Math.floor(x/CH),Math.floor(z/CH)));
  const st=taxiStreetNear(C,x,z);
  if(!st||st.dist>70||there&&there!==C){TAXI.pick=null;taxiBar(there&&there!==C?there.name+' is out of town: taxis only drive within '+C.name:'Taxis only drive within '+C.name+': pick a street in the city');return;}
  const q=c.obj.position;if(Math.hypot(st.x-q.x,st.z-q.z)<60){TAXI.pick=null;taxiBar("That's right here: pick somewhere further away");return;}
  TAXI.pick={node:st.node,d:st.d,s:st.s,x:st.x,z:st.z,name:taxiPlaceName(st,C)};TAXI.pick.secs=taxiSecs(c,TAXI.pick);taxiBar();}
// how long the cab will take from where it is now to goal, in real seconds (= game minutes): the way it'll drive
// (taxiHops), at about 55% of its cruising speed for lights and corners (as measured on test rides)
function taxiSecs(c,goal){
  const q=c.obj.position,gp=roadPt(goal.node,goal.d,goal.s,0,{});let dist=null;
  if(c.mode==='road'&&!c.link){
    if(c.node[0]===goal.node[0]&&c.node[1]===goal.node[1]&&c.d[0]===goal.d[0]&&c.d[1]===goal.d[1]&&c.s<=goal.s)dist=goal.s-c.s;  // (on its street already)
    else{const h=taxiHops(c.taxi.city,c.node,c.d,goal);if(h!==null)dist=legLen(c)-c.s+12+h*CH+goal.s;}}
  if(dist===null)dist=Math.abs(gp.x-q.x)+Math.abs(gp.z-q.z);
  return Math.round(dist/(TAXI_V*0.55))+10;}
const taxiDur=s=>Math.max(1,Math.round(s/60))+' min';  // (real minutes)
const taxiGameDur=s=>{const m=Math.max(1,Math.round(s));return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';};  // (s real seconds = s game minutes)
// on the way somewhere, with no new place picked: the trip under way (keep riding, or skip the rest of it)
const taxiUnderway=()=>{const T=player.taxi&&player.taxi.c.taxi;return !TAXI.pick&&T&&T.ph==='go'&&T.goal?T:null;};
// the bar at the top of the map: what to do, the place, and the two buttons
function taxiBar(msg){
  const el=$('taxiBar');el.classList.toggle('hidden',!taxiPicking());if(!taxiPicking())return;
  const P=TAXI.pick,c=player.taxi.c,C=c.taxi.city,U=taxiUnderway(),secs=P?P.secs:U?taxiSecs(c,U.goal):0;
  $('txText').textContent=msg||(P?P.name+' · about a '+taxiDur(secs)+' ride ('+taxiGameDur(secs)+' of game time)':
    U?'On the way to '+U.name+' · about '+taxiDur(secs)+' to go ('+taxiGameDur(secs)+' of game time) · or click a street to go somewhere else':'Where to? Click a street in '+C.name);
  $('txRide').textContent=U?'Keep riding (1)':'Ride there (1)';$('txSkip').textContent=U?'Skip the rest (2)':'Skip the ride (2)';
  $('txRide').disabled=$('txSkip').disabled=!P&&!U;}
// go: drive there, or (skip) be there at once, the clock moving on as long as the ride would have taken. With nothing
// new picked while on the way somewhere: keep riding, or skip the rest of that ride
function taxiGo(skip){
  if(!player.taxi)return;const c=player.taxi.c,T=c.taxi,U=taxiUnderway();
  const P=TAXI.pick||(U&&{node:T.goal.node,d:T.goal.d,s:T.goal.s,name:T.name,...(p=>({x:p.x,z:p.z}))(roadPt(T.goal.node,T.goal.d,T.goal.s,0,{}))});
  if(!P)return;TAXI.pick=null;const lane=T.lane;T.lane=false;
  if(!U||P.node!==T.goal.node){T.goal={node:P.node,d:P.d,s:P.s};T.name=P.name;T.t=0;}
  T.job='ride';c.cruise=TAXI_V;showBigMap(false);
  if(!skip){if(U)return;if(T.ph==='arrived'&&c.mode==='road'&&!lane)T.from={node:c.node,d:c.d,s:c.s};T.ph='go';if(c.mode==='road'&&legLen(c)-c.s>18)chooseNext(c);toast('Off to '+P.name);return;}
  const secs=taxiSecs(c,T.goal);
  fadeSwap(()=>{
    // the cab at the kerb there, standing; the blocks round it built now, behind the fade
    const cx=Math.floor(P.x/CH),cz=Math.floor(P.z/CH);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(!chunks.has((cx+i)+','+(cz+j)))makeChunk(cx+i,cz+j);
    const s=taxiSpot(P.node,P.d,P.s);T.goal.s=s;T.goal.fixed=true;
    Object.assign(c,{mode:'road',node:P.node.slice(),d:P.d.slice(),s,v:0,lo:TAXI_LO,loT:0,lov:0,link:null,stuck:0,held:0,busLo:TAXI_LO});
    for(const o of traffic)if(o!==c&&Math.hypot(o.obj.position.x-P.x,o.obj.position.z-P.z)<14)spawnTraffic(o,{x:P.x,z:P.z},false);  // (nothing parked on top of it)
    chooseNext(c);tPose(c);taxiStep();camera.position.set(c.obj.position.x+Math.sin(cam.yaw)*9,c.obj.position.y+4,c.obj.position.z+Math.cos(cam.yaw)*9);
    setDayT((dayT+secs/DAY_LEN)%1);const hh=Math.floor(dayT*24),mm=Math.floor((dayT*24-hh)*60);  // (trains, planes and ships keep to the clock, so they move on too)
    T.ph='arrived';toast('Here we are: '+P.name+' · the ride took '+taxiGameDur(secs)+', it\'s now '+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')+' · '+(coarse?'Tap Car':'Press E')+' to get out');});}
{$('txRide').addEventListener('click',()=>taxiGo(false));$('txSkip').addEventListener('click',()=>taxiGo(true));}
function taxiKey(e){if(!taxiPicking())return false;if(e.code==='Digit1'||e.code==='Enter'){taxiGo(false);return true;}if(e.code==='Digit2'){taxiGo(true);return true;}return false;}
// on the big map: the city's edge, the chosen spot and the cab you've called
function taxiMapMarkers(g){
  const d=BM.dpr,c=TAXI.c;if(!c)return;
  if(player.taxi){if(!c.taxi||c.taxi.cay)return;const C=c.taxi.city;g.strokeStyle='#f2c12e';g.lineWidth=3*d;g.setLineDash([8*d,6*d]);
    for(const r of C.rects)g.strokeRect(bmX(r[0]*CH),bmZ(r[1]*CH),(r[2]-r[0]+1)*CH*BM.s*d,(r[3]-r[1]+1)*CH*BM.s*d);g.setLineDash([]);
    const T=c.taxi,G=TAXI.pick||(T.goal&&T.ph==='go'?roadPt(T.goal.node,T.goal.d,T.goal.s,0,{}):null);
    if(G){const x=bmX(G.x),y=bmZ(G.z);g.fillStyle='#f2c12e';g.strokeStyle='#14171f';g.lineWidth=2*d;g.beginPath();g.moveTo(x,y);g.arc(x,y-16*d,8*d,Math.PI*0.8,Math.PI*2.2);g.closePath();g.fill();g.stroke();
      g.fillStyle='#14171f';g.beginPath();g.arc(x,y-16*d,3*d,0,7);g.fill();}}
  else{const q=c.obj.position;g.fillStyle='#f2c12e';g.strokeStyle='#14171f';g.lineWidth=2*d;g.beginPath();g.arc(bmX(q.x),bmZ(q.z),5*d,0,7);g.fill();g.stroke();}}
// the HUD's mode line while you're in a cab, or waiting for one
function taxiMode(){const c=player.taxi.c,T=c.taxi;
  return 'Taxi · '+(T.ph==='go'?'to '+T.name+' · '+Math.round(Math.abs(c.v)*3.6)+' km/h':T.ph==='arrived'&&T.name?'at '+T.name:'press N to pick where to go');}
const taxiWaitText=()=>TAXI.c&&!player.taxi&&TAXI.c.taxi?(TAXI.c.taxi.ph==='wait'?' · your taxi is here':' · taxi coming ('+Math.round(Math.hypot(TAXI.c.obj.position.x-player.x,TAXI.c.obj.position.z-player.z))+' m)'):'';

/* ---- holding T in a cab: the clock runs 40x, so the cab does too. It leaves the traffic (c.sched, which updateTraffic
   skips) and runs along its route at the pace its time estimate uses (taxiSecs: TAXI_V x 0.55), through junctions
   on its route, until it's at the kerb at your destination; let go of T and it drives on as traffic from there. ---- */
function taxiFast(c,secs){const T=c.taxi;if(!T||T.cay||T.ph!=='go'||!T.goal)return;const G=T.goal;T.from=null;let dist=secs*TAXI_V*0.55;
  if(c.mode==='turn'){c.d=c.nd;c.mode='road';c.s=0;c.link=null;chooseNext(c);}  // (finish the turn it's in)
  for(let n=0;n<400&&dist>0;n++){
    const onGoal=c.node[0]===G.node[0]&&c.node[1]===G.node[1]&&c.d[0]===G.d[0]&&c.d[1]===G.d[1];
    if(onGoal&&!G.fixed&&chunks.has(Math.floor((c.node[0]+c.d[0]*0.5)*CH/CH)+','+Math.floor((c.node[1]+c.d[1]*0.5)*CH/CH))){G.fixed=true;G.s=taxiSpot(G.node,G.d,G.s);}
    if(onGoal&&c.s<=G.s){if(c.s+dist>=G.s){c.s=G.s;Object.assign(c,{v:0,lo:TAXI_LO,loT:0,lov:0,busLo:TAXI_LO});tPose(c);taxiArrive(c);return;}c.s+=dist;break;}
    const rem=legLen(c)-c.s;if(dist<rem){c.s+=dist;break;}
    dist-=rem+12;c.node=[c.node[0]+c.d[0],c.node[1]+c.d[1]];c.d=c.nd;c.s=0;chooseNext(c);}  // (on through the junction, ~12 m of turn)
  Object.assign(c,{v:c.cruise,lo:0,loT:0,lov:0,busLo:null,stuck:0,held:0});tPose(c);}
export {TAXI_COL,TAXI_V,TAXI_LO,TAXI_CITY,TAXI,DIRS4,taxiCityAt,taxiStreet,taxiRoute,taxiHops,taxiChooseNext,taxiSpot,
  TAXI_SMAX,taxiOpposite,taxiPickSide,taxiStreetNear,taxiPlaceName,taxiFree,hailTaxi,taxiSpawn,taxiDone,whistle,
  taxiDrive,taxiArrive,updateTaxi,taxiStill,boardableTaxi,boardTaxi,taxiStep,taxiExit,leaveTaxi,taxiPicking,
  taxiMapView,taxiMapClick,taxiSecs,taxiDur,taxiGameDur,taxiUnderway,taxiBar,taxiGo,taxiKey,taxiMapMarkers,taxiMode,
  taxiWaitText,taxiFast};

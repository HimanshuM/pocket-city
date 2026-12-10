/* ---------- world v2: taxis on the Sunset Islands ---------- */
import {CH,DAY_LEN} from './util.js';
import {chunks,makeChunk} from './world.js';
import {TAXI} from './taxi.js';
import {player} from './player.js';
import {dayT,setDayT} from './daynight.js';
import {fadeSwap} from './interiors.js';
import {showTickets} from './flights.js';
import {toast} from './save.js';
import {v2Tile} from './v2.js';
import {RD_EDGES,RD_NODES,RD_STEP,ckE} from './v2roads.js';
import {AZ_SITES,azW} from './v2azure.js';
import {WALLET,money,walletSave} from './v2shops.js';
import {CAYT,CAY_BRAKE,cayChoose,cayLane,cayP,cayPose,cayS0,cayS1,caySpawn,cayTo,turnPath} from './v2traffic.js';
import {HOTEL} from './v2hotel.js';
import {CA} from './v2castle.js';
import {panel} from './v2things.js';
import {LIGHT} from './v2light.js';
// Some of the islands' traffic are yellow cabs (caySpawn, CT_SHARE). C on foot near a road (hailTaxi in js/taxi.js
// hands over to cayHail) sends the nearest free one (or a new one from out of sight) to the kerb beside you: it finds
// its way over the road network (ctRoute: the shortest way by road length, no U-turns but at a roundabout or a turning
// circle), follows it at each junction (ctNext, from cayChoose), slows to the spot and pulls in to the kerb (C.lo).
// Getting in and out, sitting in it and the HUD are the city taxis' (js/taxi.js: player.taxi, TAXI.c, boardTaxi,
// leaveTaxi, taxiMode), with c.taxi.cay set. Once you're in, "Where to?" (ctMenu, also N while riding) lists the
// islands' places (CT_PLACES, each the nearest point of road to it) with the fare; ride there, or skip the ride (a
// fade, the cab at the kerb there, the clock moved on).
const CT_SHARE=0.2,CT_LO=0.8,CT_FARE=[3,1.4];  // (how many of the traffic are cabs; how far it pulls in to the kerb, m; the fare: a flag fall and per km, $)
// the nearest point of any road (not a junction) to (x, z): {E, s (from E.a), d (m away), side (+1 right of E's way)}
function ctRoadPt(x,z){let best=null;for(const E of RD_EDGES)for(let i=0;i+1<E.pts.length;i+=1){const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l2)),px=ax+dx*t,pz=az+dz*t,d=Math.hypot(x-px,z-pz);
  if(!best||d<best.d){const s=(i+t)*RD_STEP;if(s<E.t0+12||s>E.t1-12)continue;best={E,s,d,side:Math.sign((x-px)*E.nrm[i][0]+(z-pz)*E.nrm[i][1])||1};}}return best;}
// a goal on road E at s from E.a, on the given side: the lane going that way (right-hand traffic) and the distance along it
const ctGoal=(R,name)=>{const dir=R.side,s=dir>0?R.s:R.E.len-R.s;return {E:R.E,dir,s:Math.max(cayS0(R.E,dir)+6,Math.min(cayS1(R.E,dir)-14,s)),name};};
// the places a cab takes you
const CT_PLACES=[['The ferry jetty',()=>[RD_NODES.jt.x+40,RD_NODES.jt.z]],['The town centre',()=>[RD_NODES.a.x+30,RD_NODES.a.z-20]],['Church Street',()=>[RD_NODES.f.x-90,RD_NODES.f.z+10]],
  ['The marina',()=>[13780,-1850]],['The Sunset Cay Hotel',()=>[HOTEL.x,HOTEL.z]],['The castle ruins',()=>[CA.x,CA.z]],['Sunset Point Lighthouse',()=>[LIGHT.x-40,LIGHT.z]],
  ['Coral Key',()=>ckE(255)],...AZ_SITES.map(S=>[S.title,()=>azW(S,S.gate[0],S.D/2+S.fb+8)]),['Wildwood Island',()=>[RD_NODES.wd.x-30,RD_NODES.wd.z]]];
// the way from node N (arriving on road `from`) to going along road G.E the way G.dir: a list of {E, dir}
function ctRoute(N0,from,G){const start=G.dir>0?G.E.a:G.E.b,key=(N,E)=>N.id+'|'+(E?RD_EDGES.indexOf(E):-1),dist=new Map(),prev=new Map(),open=[[0,N0,from]];dist.set(key(N0,from),0);let end=null;
  while(open.length){open.sort((a,b)=>a[0]-b[0]);const [d,N,E]=open.shift();if(d>dist.get(key(N,E)))continue;if(N===start&&(E!==G.E||N.kind!=='x')){end=key(N,E);break;}
    for(const e of N.edges){if(e===E&&N.kind==='x')continue;const dir=e.a===N?1:-1,M=dir>0?e.b:e.a,k=key(M,e),nd=d+e.len;if(nd<(dist.get(k)??1e18)){dist.set(k,nd);prev.set(k,[key(N,E),{E:e,dir}]);open.push([nd,M,e]);}}}
  if(!end)return null;const out=[];for(let k=end;prev.has(k);k=prev.get(k)[0])out.unshift(prev.get(k)[1]);out.push({E:G.E,dir:G.dir});return out;}
// a cab's route from where it's going next (it keeps the turn it has already picked)
function ctPlan(c){const C=c.cay,T=c.taxi;
  if(C.mode==='road'&&!C.go&&!(C.E===T.goal.E&&C.dir===T.goal.dir&&C.s<T.goal.s-3)){const R=ctRoute(cayTo(C.E,C.dir),C.E,T.goal);if(R&&R.length){C.nx=R.shift();C.T=turnPath(C.E,C.dir,C.nx.E,C.nx.dir);T.route=R;return;}}  // (not yet committed to its next turn: a new one)
if(C.mode==='road'&&C.E===T.goal.E&&C.dir===T.goal.dir&&C.s<T.goal.s-3){T.route=[];return;}const E=C.mode==='road'?C.nx.E:C.E,dir=C.mode==='road'?C.nx.dir:C.dir;
  if(E===T.goal.E&&dir===T.goal.dir){T.route=[];return;}
  T.route=ctRoute(cayTo(E,dir),E,T.goal)||[];}
// where a cab on a job goes at the end of a road (cayChoose asks): the next road on its route
function ctNext(c,E,dir){const T=c.taxi,R=T&&T.route;if(!R||!R.length)return null;const N=cayTo(E,dir),n=R[0];
  if((n.dir>0?n.E.a:n.E.b)===N&&!(n.E===E&&N.kind==='x')){R.shift();return n;}return null;}
// each frame for a cab on a job (from updateCayTraffic): the speed it may go, and whether it's standing at the kerb
function ctDrive(c,dt){const C=c.cay,T=c.taxi;T.t=(T.t||0)+dt;
  if(T.ph==='wait'||T.ph==='arrived'){C.lo=Math.min(CT_LO,(C.lo||0)+dt*0.8);return 0;}
  C.lo=Math.max(0,(C.lo||0)-dt*0.8);if(!T.goal)return 1e9;
  if(C.mode==='road'&&C.E===T.goal.E&&C.dir===T.goal.dir){const rem=T.goal.s-C.s;
    if(rem<-3){ctPlan(c);return 1e9;}  // (gone past: round again)
    if(rem<0.4&&c.v<0.4){T.ph=T.job==='come'?'wait':'arrived';if(T.job==='come')toast('Your taxi is here');else toast('Here we are: '+T.goal.name+' · press E to get out');return 0;}
    return Math.sqrt(2*CAY_BRAKE*0.6*Math.max(0,rem));}
  return 1e9;}
// how far a cab has to drive to reach goal G: what's left of where it's going now, then its route (null: no way)
function ctHow(c,G){if(c.cay.mode==='road'&&c.cay.E===G.E&&c.cay.dir===G.dir&&c.cay.s<G.s-10)return {d:G.s-c.cay.s,route:[]};const C=c.cay,E=C.mode==='road'?C.nx.E:C.E,dir=C.mode==='road'?C.nx.dir:C.dir;let d=C.mode==='road'?cayS1(C.E,C.dir)-C.s:C.T.len-C.u;
  if(E===G.E&&dir===G.dir)return {d:d+G.s,route:[]};const R=ctRoute(cayTo(E,dir),E,G);if(!R)return null;d+=E.len;for(let i=0;i+1<R.length;i++)d+=R[i].E.len;return {d:d+G.s,route:R};}
// C: call a cab to the road beside you: the free one that can get to you quickest (it may stop on the far side of the
// road, if that's quicker for it: then you cross to it), else a new one from out of sight but not too far off
function cayHail(){const p=player,R=ctRoadPt(p.x,p.z);if(!R||R.d>25){toast('Walk to a road to call a taxi');return;}
  const goals=[ctGoal(R,'you'),ctGoal({...R,side:-R.side},'you')],pick=()=>{let best=null;for(const o of CAYT){if(o.type!=='taxi'||o.taxi||!o.cay||Math.hypot(o.obj.position.x-p.x,o.obj.position.z-p.z)<20)continue;
    goals.forEach((G,i)=>{const h=ctHow(o,G);if(h)h.d+=i?250:0;if(h&&(!best||h.d<best.h.d))best={c:o,G,h};});}return best;};  // (the far side only if it saves more than 250 m)
  let best=pick();if(!best||best.h.d>900){if(caySpawn({x:p.x,z:p.z},140,true,420))best=pick()||best;}
  if(!best){toast('No taxi free right now: try again in a moment');return;}
  const c=best.c;c.taxi={cay:true,job:'come',ph:'go',goal:best.G,t:0,route:best.h.route.slice()};TAXI.c=c;toast('Taxi on its way: wait by the road');}
const cayTaxiHere=(x,z)=>v2Tile(Math.floor(x/CH),Math.floor(z/CH));
// in the cab: where to?
function ctMenu(){const c=player.taxi&&player.taxi.c;if(!c||!c.taxi||!c.taxi.cay)return false;const q=c.obj.position;
  const rows=CT_PLACES.map(([name,at])=>{const [x,z]=at(),R=ctRoadPt(x,z),d=Math.hypot(x-q.x,z-q.z)*1.3,fare=Math.round((CT_FARE[0]+CT_FARE[1]*d/1000)*2)/2;
    return [name,money(fare)+' · about '+Math.max(1,Math.round(d/9/60))+' min',()=>ctChoose(c,ctGoal(R,name),fare,d)];});
  panel('Taxi · where to?','You have '+money(WALLET.cash)+'.','<div class="say">"Where can I take you?"</div>',[...rows,['Nowhere, thanks','Get out with E',()=>showTickets(null)]]);return true;}
function ctChoose(c,G,fare,d){if(WALLET.cash+1e-9<fare){toast("You haven't got enough for that fare ("+money(fare)+').');return;}
  panel('Taxi · '+G.name,'The fare is '+money(fare)+'.','<div class="say">"'+G.name+'? Right you are."</div>',
    [['Ride there','Watch the islands go by',()=>{ctPay(fare);showTickets(null);const T=c.taxi;T.job='ride';T.goal=G;T.ph='go';T.name=G.name;T.t=0;ctPlan(c);toast('Off to '+G.name);}],
     ['Skip the ride','Be there at once: the clock moves on about '+Math.max(1,Math.round(d/9/60))+' min',()=>{ctPay(fare);showTickets(null);ctSkip(c,G,d/9);}],['Somewhere else','',()=>ctMenu()]]);}
function ctPay(f){WALLET.cash=Math.round((WALLET.cash-f)*100)/100;walletSave();}
// skip: the cab at the kerb there, the tiles round it built behind the fade, the clock on by the ride's time
function ctSkip(c,G,secs){fadeSwap(()=>{const C=c.cay,p=cayLane(G.E,cayP(G.E,G.dir,G.s),G.dir,{}),cx=Math.floor(p.x/CH),cz=Math.floor(p.z/CH);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(!chunks.has((cx+i)+','+(cz+j)))makeChunk(cx+i,cz+j);
  for(const o of CAYT)if(o!==c&&Math.hypot(o.obj.position.x-p.x,o.obj.position.z-p.z)<20&&o.cay)o.cay.s=Math.max(cayS0(o.cay.E,o.cay.dir),o.cay.s-30);  // (nothing on top of it)
  Object.assign(C,{mode:'road',E:G.E,dir:G.dir,s:G.s,go:false,wait:0,u:0,lo:CT_LO});C.nx=cayChoose(G.E,G.dir);C.T=turnPath(G.E,G.dir,C.nx.E,C.nx.dir);c.v=0;
  const T=c.taxi;T.goal=G;T.name=G.name;T.ph='arrived';T.job='ride';T.route=[];cayPose(c,p);const q=c.obj.position;player.x=q.x;player.z=q.z;player.y=q.y;
  setDayT((dayT+secs/DAY_LEN)%1);toast('Here we are: '+G.name+' · press E to get out');});}
export {ctHow,CT_SHARE,CT_LO,CT_FARE,ctRoadPt,ctGoal,CT_PLACES,ctRoute,ctPlan,ctNext,ctDrive,cayHail,cayTaxiHere,ctMenu,ctChoose,ctPay,ctSkip};

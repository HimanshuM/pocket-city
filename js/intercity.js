/* ---------- intercity buses ---------- */
import * as THREE from 'three';
import {$,CH,DAY_LEN,R,clamp,coarse} from './util.js';
import {CITIES,countryRoad,roadLand} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {chunks,makeChunk} from './world.js';
import {clockStr} from './cruise.js';
import {roadOpen} from './parkway.js';
import {linkAt} from './highway.js';
import {trClock} from './trains.js';
import {chooseNext,spawnTraffic,tPose,traffic} from './cars.js';
import {BUSES,BUS_DWELL,BUS_LINES,busNextStop,busStep,busStop} from './bus.js';
import {taxiGameDur} from './taxi.js';
import {DEPOTS,DEPOT_AT,INTER_COL,depotT} from './depots.js';
import {cam,dayT,fadeSwap,fading,focus,keys,night,player,playing,setDayT,setTK_AT,showTickets,toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// Green coaches on long routes across Pocket Island, city to city through the towns between, calling at each place's
// bus depot (js/depots.js) and back again. Each route (INTER_ROUTES: places by CITIES id) becomes a bus line in
// BUS_LINES (L.inter) whose loop (L.nodes, L.dirs) is the way there and back along the streets and country roads:
// setupIntercity plans each leg between two depots' bays (interPath: A* over the streets, preferring country roads,
// never turning back on itself), and the bus code drives it like any line (stops at the depots' bays, a longer wait
// at the ends: st.dwell; 1.6x faster on country roads). A city has several depots: a route uses the one nearest the
// place it comes from or goes to. Tickets are sold at a depot's ticket office (E at its window: D.counter): a ticket
// to any depot the coaches reach, good on any coach that takes you nearer (changing on the way: interRides).
const INTER_ROUTES=[
  ['X1',['pocket','ashby','fernley','kings']],
  ['X2',['pocket','oakham','saltby','westhaven','linden']],
  ['X3',['pocket','elmstead','seabrook','bright']],
  ['X4',['westcliff','sandmouth','pocket','brightsea','eastpoint']],
  ['X5',['linden','millbrook','cobham','pocket']],
  ['X6',['linden','gullsby','ravenscar','puffin','sandwick','thornbury','kings']],
  ['X7',['bright','easthope','rookhaven','northwick','hollins','kings']],
  ['X8',['kings','ncape','hartley','gannet']],
  ['X9',['pocket','dunmore','bright']]];
const INTER_V=10,INTER_LINES=[];  // a coach's cruising speed in town (m/s; on country roads 1.6x)
// the street from node in direction d, as a number; and whether a coach may drive it
const isKey=(n,d)=>((n[0]+1024)*2048+(n[1]+1024))*4+(d[0]?(d[0]>0?0:2):(d[1]>0?1:3));
const _isOk=new Map();
function interStreet(n,d){const k=isKey(n,d);let v=_isOk.get(k);if(v===undefined){v=roadLand(n,d)&&roadOpen(n,d)&&!linkAt(n,d);_isOk.set(k,v);}return v;}
// the way from street A to street B (both {node, d}): the streets from A up to (not including) B. A* with a cost per
// street (a country road 1, a town or city street 1.25) and per turn (0.4); no U-turns unless there's no other way
function interPath(A,B){
  const goal=isKey(B.node,B.d),h=n=>Math.abs(n[0]-B.node[0])+Math.abs(n[1]-B.node[1]);
  for(const uturn of [false,true]){
    const heap=[],best=new Map(),from=new Map(),push=(f,item)=>{heap.push([f,item]);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
    const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}return top;};
    const k0=isKey(A.node,A.d);best.set(k0,0);push(h(A.node),[A.node,A.d,k0,0]);let n=0;
    while(heap.length&&n++<200000){const [,[node,d,k,g]]=pop();if(g>best.get(k))continue;
      if(k===goal){const path=[];let c=k;while(c!==k0){const [pn,pd,pk]=from.get(c);path.push({node:pn,d:pd});c=pk;}path.reverse();
        // (path holds the streets before each step: A first, the one before B last)
        return path;}
      const m=[node[0]+d[0],node[1]+d[1]],opts=[d,[-d[1],d[0]],[d[1],-d[0]]];if(uturn)opts.push([-d[0],-d[1]]);
      for(const nd of opts){if(!interStreet(m,nd))continue;const nk=isKey(m,nd),ng=g+(countryRoad(m,nd)?1:1.25)+(nd===d?0:0.4)+(nd[0]===-d[0]&&nd[1]===-d[1]?20:0);
        if(ng<(best.get(nk)??1e9)){best.set(nk,ng);from.set(nk,[node,d,k]);push(ng+h(m),[m,nd,nk,ng]);}}}}
  return null;}
// the depot a route uses in place id, coming from or going to the places beside it on the route
function interDepot(id,near){const ds=DEPOTS.filter(D=>D.city.id===id);if(ds.length<2)return ds[0]||null;
  const tx=near.reduce((a,C)=>a+C.c[0],0)/near.length,tz=near.reduce((a,C)=>a+C.c[1],0)/near.length;
  return ds.reduce((b,D)=>Math.hypot(D.cx-tx,D.cz-tz)<Math.hypot(b.cx-tx,b.cz-tz)?D:b);}
function setupIntercity(){
  const byId=Object.fromEntries(CITIES.map(C=>[C.id,C]));
  for(const [name,ids] of INTER_ROUTES){
    const deps=ids.map((id,i)=>interDepot(id,[ids[i-1],ids[i+1]].filter(Boolean).map(j=>byId[j])));
    if(deps.some(D=>!D)){console.warn('intercity '+name+': a place without a depot');continue;}
    // the loop: there (every depot in turn) and back
    const seq=[...deps,...deps.slice(1,-1).reverse()],L={name,col:INTER_COL,inter:true,v:INTER_V,nodes:[],dirs:[],stopAt:{},stops:[],ok:true,deps};
    const at=[];let ok=true;
    for(let j=0;j<seq.length;j++){const a=seq[j].bay,b=seq[(j+1)%seq.length].bay,p=interPath(a,b);
      if(!p){console.warn('intercity '+name+': no way from '+seq[j].name+' to '+seq[(j+1)%seq.length].name);ok=false;break;}
      at.push(L.nodes.length);for(const s of p){L.nodes.push(s.node);L.dirs.push(s.d);}}
    if(!ok)continue;
    // a stop at each depot's bay (the ends wait longer); where a coach goes from each stop: the end it's heading for
    // (each line at a depot has its own bay along the kerb: INTER_BAYS, in the order the lines come)
    seq.forEach((D,j)=>{D.lines=D.lines||[];if(!D.lines.includes(L))D.lines.push(L);const bay=D.lines.indexOf(L);
      const st=busStop(L,at[j],L.nodes[at[j]],L.dirs[at[j]],INTER_BAYS[bay%INTER_BAYS.length]);st.name=D.name;st.lm=true;st.depot=D;st.bay=bay+1;
      const end=j===0||j===deps.length-1;st.dwell=end?45:20;st.toward=(j<deps.length-1?deps[deps.length-1]:deps[0]).city.name;st.from=(j===0||j>deps.length-1?deps[deps.length-1]:deps[0]).city.name;
      // the depots its coach calls at from here before it's back here, in order (the way it's going)
      st.ahead=[];for(let q=1;q<seq.length;q++){const o=seq[(j+q)%seq.length];if(o===D)break;if(!st.ahead.includes(o))st.ahead.push(o);}});
    L.len=L.nodes.length*CH;L.buses=Math.max(3,Math.min(12,Math.round(L.len/5000)));  // (a coach about every 7 minutes each way)
    interTimetable(L);BUS_LINES.push(L);INTER_LINES.push(L);}
  for(const L of INTER_LINES)L.keys=L.stops.slice(0,1).concat(L.stops.filter(st=>st.dwell>20&&st!==L.stops[0]));
  interGraph();
}
// how many coach rides from each depot to every other (fewest changes), for tickets: INTER_RIDES.get(a).get(b)
const INTER_RIDES=new Map();
function interGraph(){const ids=new Set(INTER_LINES.flatMap(L=>L.deps.map(D=>D.id)));
  for(const a of ids){const dist=new Map([[a,0]]),q=[a];
    while(q.length){const x=q.shift();for(const L of INTER_LINES)if(L.deps.some(D=>D.id===x))for(const D of L.deps)if(!dist.has(D.id)){dist.set(D.id,dist.get(x)+1);q.push(D.id);}}
    INTER_RIDES.set(a,dist);}}
const interRides=(a,b)=>(INTER_RIDES.get(a)||new Map()).get(b)??99;
const interServed=D=>INTER_RIDES.has(D.id);
// the lines calling at depot D
const interLinesAt=D=>INTER_LINES.filter(L=>L.deps.includes(D));
// a coach leaving stop st, for depot `to`: null if it goes there, else where to change (the depot ahead that's fewest rides
// from `to`), or undefined if it goes nowhere nearer (the wrong way)
function interChange(st,to){if(st.ahead.some(D=>D.id===to))return null;const now=interRides(st.depot.id,to);
  return st.ahead.filter(D=>interRides(D.id,to)<now).sort((a,b)=>interRides(a.id,to)-interRides(b.id,to))[0]||undefined;}
// the stops at depot D (one per line and way)
const interStopsAt=D=>INTER_LINES.flatMap(L=>L.stops.filter(st=>st.depot===D));
// about how long until line L's next coach is at stop st (seconds), from where its coaches are now
function interNext(st){const now=trClock();let best=null;for(const T of interTimes(st)){const t=T.tD+T.late;if(t>=now&&(best===null||t<best))best=t;}return best;}

/* ---- tickets ---- */
function nearDepotCounter(){const p=player;if(p.car||p.inside||p.bus||p.taxi||p.y>1.5)return null;
  for(const D of DEPOTS)if(D.counter&&Math.hypot(p.x-D.counter[0],p.z-D.counter[1])<1.6)return D;return null;}
function showBusTickets(D){setTK_AT('bus');$('tickets').classList.remove('hidden');if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  const rows=$('tkRows');rows.innerHTML='';
  if(!interServed(D)){const other=DEPOTS.filter(o=>o.city===D.city&&interServed(o)).map(o=>o.name);
    $('tkNote').textContent='No intercity coaches call at '+D.name+'.'+(other.length?' They leave from '+other.join(' and ')+'.':'');return;}
  $('tkNote').textContent='Intercity coach tickets from '+D.name+'. Pick where you want to go: the ticket is good on any coach that takes you there, changing on the way.';
  const dests=DEPOTS.filter(o=>o!==D&&interServed(o)&&interRides(D.id,o.id)<99).sort((a,b)=>interRides(D.id,a.id)-interRides(D.id,b.id)||a.name.localeCompare(b.name));
  dests.forEach((o,i)=>{const b=document.createElement('button');b.className='tkrow';
    const sts=interStopsAt(D).filter(st=>interChange(st,o.id)!==undefined),direct=[...new Set(sts.filter(st=>interChange(st,o.id)===null).map(st=>st.line.name))];
    const how=direct.length?'Direct: '+direct.join(', '):'Change '+(interRides(D.id,o.id)-1>1?interRides(D.id,o.id)-1+' times':'once')+' · first take the '+[...new Set(sts.map(st=>st.line.name))].join(' or ');
    const nx=sts.map(st=>interNext(st)).filter(t=>t!==null),next=nx.length?Math.min(...nx):null,boarding=sts.some(st=>BUSES.some(c=>c.bus.at===st));
    b.innerHTML='<span class="tkn">'+(i<9?i+1:'')+'</span><span><b>'+o.name+'</b><small>'+how+'</small></span><span class="tkt">'+(boarding?'boarding':next===null?'':'next '+clockStr(next))+'</span>';
    b.addEventListener('click',()=>{showTickets(null);player.busTicket={to:o.id,name:o.name};
      toast('Coach ticket to '+o.name+'. '+(direct.length?'Take the '+direct.join(' or ')+' from the bay outside.':'Wait at the bay outside: the next coach the right way takes you to your change.'));});
    rows.appendChild(b);});}
const busTicketText=()=>player.busTicket?' · coach ticket: '+player.busTicket.name:'';
// may you board coach c standing at stop st? null if yes, else why not
function interBoardNo(c,st){const t=player.busTicket;
  if(!t)return 'You need a ticket for the coach: buy one at the ticket office in the waiting hall';
  const L=c.bus.line;if(interChange(st,t.to)===undefined)return 'This '+L.name+' is going the other way, to '+st.toward+': '+interAdvice(st.depot,t.to);
  return null;}
function interAdvice(D,to){const ok=interStopsAt(D).filter(st=>interChange(st,to)!==undefined);return ok.length?'take the '+[...new Set(ok.map(st=>st.line.name+' to '+st.toward))].join(' or '):'no coach from here goes that way';}
// the hint by a coach's door, and on the way
function interBoardHint(c,tap){const st=c.bus.at,no=interBoardNo(c,st);if(no)return no;
  const ch=interChange(st,player.busTicket.to);return tap+' to board the '+c.bus.line.name+' to '+st.toward+(ch?' (change at '+ch.name+')':'');}
// getting off at a depot: the ticket is used up there
function interArrived(st){const t=player.busTicket;if(t&&st&&st.depot&&st.depot.id===t.to){player.busTicket=null;toast('Welcome to '+st.depot.city.name+'. Your coach ticket is used up.');}}

/* ---- skipping ahead: F on a coach (or Skip on a touch screen): a fade, and you're at the next stop, the clock moved on
   by about as long as the ride would take (street by street: faster on country roads, with a little for lights and
   corners) ---- */
function interSkipSecs(c,st){const L=c.bus.line,n=L.nodes.length;let i=c.bus.i,secs=0,first=true;
  for(let k=0;k<n;k++){const node=L.nodes[i],d=L.dirs[i],v=(countryRoad(node,d)?INTER_V*1.6:INTER_V)*INTER_PACE;
    const from=first?(c.mode==='road'?c.s:0):0,to=i===st.i&&!(first&&c.mode==='road'&&c.s>st.s)?st.s:CH;
    secs+=Math.max(0,to-from)/v;if(i===st.i&&to===st.s)break;i=(i+1)%n;first=false;}
  return Math.round(secs);}
const INTER_PACE=0.75;  // (the share of its cruising speed a coach averages: lights, corners, slowing for stops)
function interSkip(){
  if(!playing()||fading)return;const R=player.bus;if(!R||!R.c.bus||!R.c.bus.line.inter)return;
  const c=R.c,b=c.bus;if(b.at){toast('The coach is standing at '+b.at.name+': '+(coarse?'tap Car':'press E')+' to get off, or wait for it to leave');return;}
  const st=busNextStop(b);if(!st)return;const secs=interSkipSecs(c,st);
  fadeSwap(()=>{
    // the coach at the stop's bay, standing; the blocks round it built now, behind the fade
    const cx=Math.floor(st.x/CH),cz=Math.floor(st.z/CH);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(!chunks.has((cx+i)+','+(cz+j)))makeChunk(cx+i,cz+j);
    Object.assign(c,{mode:'road',node:st.node.slice(),d:st.d.slice(),s:st.s,v:0,lo:-1.5,loT:0,lov:0,link:null,stuck:0,held:0,busLo:-1.5});
    b.i=st.i;b.at=st;b.dwell=st.dwell||BUS_DWELL;b.served=null;chooseNext(c);tPose(c);
    for(const o of traffic)if(o!==c&&!o.bus&&Math.hypot(o.obj.position.x-st.x,o.obj.position.z-st.z)<16)spawnTraffic(o,{x:st.x,z:st.z},false);  // (nothing in its way)
    busStep();camera.position.set(c.obj.position.x+Math.sin(cam.yaw)*12,c.obj.position.y+5,c.obj.position.z+Math.cos(cam.yaw)*12);
    setDayT((dayT+secs/DAY_LEN)%1);const hh=Math.floor(dayT*24),mm=Math.floor((dayT*24-hh)*60);
    toast(st.name+' · the ride took '+taxiGameDur(secs)+', it\'s now '+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0'));});}
const onCoach=()=>!!(player.bus&&player.bus.c.bus&&player.bus.c.bus.line.inter);

/* ---- each depot's arrivals and departures board: a canvas on the waiting hall's back wall (DEPOT_BOARD: where, in the
   depot's layout facing south), made when you come within 150 m and redrawn every 2 seconds: the next coaches calling
   here, worked out from where every coach is now (interSkipSecs), with the time on the game clock ---- */
const DEPOT_BOARD={x:-13.5,y:2.65,z:8.78,w:16,h:2.2},DBOARDS=new Map();  // depot -> {m, cv, tex, t}
// the coaches due at stop st: [{c, eta (s), at (standing there now)}]
function depotBoardRows(D){const now=trClock(),dep=[],arr=[];
  for(const st of interStopsAt(D))for(const {at,tA,tD,late} of interTimes(st)){
    const via=st.ahead.find(o=>o.city.name!==st.toward),name=st.toward.toUpperCase()+(via&&st.ahead.indexOf(via)<st.ahead.length-1?' VIA '+via.city.name.toUpperCase():'');
    const exp=t=>'EXP '+clockStr(t+late);
    if(at||tD+late>=now)dep.push({t:tD,r:st.line.name+' B'+st.bay,to:name,s:at?'BOARDING':late>60?exp(tD):'ON TIME'});
    if(at||tA+late>=now-30)arr.push({t:tA,r:st.line.name+' B'+st.bay,to:st.from.toUpperCase(),s:at?'ARRIVED':late>60?exp(tA):tA-now<90?'DUE':'ON TIME'});}
  const by=(a,b)=>a.t-b.t;return [dep.sort(by).slice(0,6),arr.sort(by).slice(0,6)];}
function drawDepotBoard(B,D){const c=B.cv.getContext('2d'),W=B.cv.width,H=B.cv.height,half=W/2;
  const old=D.city.town,pal=old?['#efe6cf','#8a7a5a','#5a1f1f','#6a5a40','#1c1c1c','#1f6a3a','#a8551a']:['#121418','#2a2e36','#ffd46b','#9aa3b0','#fff1d0','#7dff9a','#ffd46b'];  // (a town's: a printed timetable, dark on cream)
  c.fillStyle=pal[0];c.fillRect(0,0,W,H);c.fillStyle=pal[1];c.fillRect(half-2,0,4,H);
  if(!interServed(D)){c.fillStyle=pal[2];c.font='bold '+Math.round(H*0.17)+'px monospace';c.textBaseline='middle';c.textAlign='center';
    const o=DEPOTS.filter(x=>x.city===D.city&&interServed(x));c.fillText('NO INTERCITY COACHES FROM THIS DEPOT',W/2,H*0.38);
    c.font=Math.round(H*0.12)+'px monospace';c.fillStyle=pal[4];c.fillText(o.length?'COACHES LEAVE FROM '+o.map(x=>x.name.toUpperCase()).join(' AND '):'',W/2,H*0.65);c.textAlign='left';return;}
  const [dep,arr]=depotBoardRows(D);c.textBaseline='top';c.textAlign='left';
  // (laid out as shares of the board's height: a title, the column heads, five rows)
  const f=s=>Math.round(H*s),st=half*0.25,to=half*0.27,sx=half*0.76;
  [['DEPARTURES',dep,'TO'],['ARRIVALS',arr,'FROM']].forEach(([title,rows,col],k)=>{const x0=k*half+H*0.08;
    c.fillStyle=pal[2];c.font='bold '+f(0.15)+'px monospace';c.fillText(title,x0,f(0.04));c.font=f(0.075)+'px monospace';c.fillStyle=pal[3];
    c.fillText('TIME',x0,f(0.23));c.fillText('ROUTE',x0+st*0.62,f(0.23));c.fillText(col,x0+to,f(0.23));c.fillText('STATUS',x0+sx,f(0.23));
    c.font=f(0.1)+'px monospace';rows.slice(0,5).forEach((r,i)=>{const y=f(0.34+i*0.13);c.fillStyle=r.s==='BOARDING'||r.s==='ARRIVED'?pal[5]:r.s==='DUE'?pal[6]:pal[4];
      c.fillText(clockStr(r.t),x0,y);c.fillText(r.r,x0+st*0.62,y);let t=r.to;while(c.measureText(t).width>sx-to-H*0.06&&t.length>4)t=t.slice(0,-1);c.fillText(t,x0+to,y);c.fillText(r.s,x0+sx,y);});});}
function updateDepotBoards(){const cx=camera.position.x,cz=camera.position.z,now=performance.now()/1000;
  for(const D of DEPOTS){const near=Math.abs(D.x-cx)<150&&Math.abs(D.z-cz)<150&&chunks.has(D.cx+','+D.cz);let B=DBOARDS.get(D);
    if(!near){if(B){scene.remove(B.m);B.m.geometry.dispose();B.m.material.dispose();B.tex.dispose();DBOARDS.delete(D);}continue;}
    if(!B){const cv=document.createElement('canvas');cv.width=2048;cv.height=Math.round(2048*DEPOT_BOARD.h/DEPOT_BOARD.w);
      const tex=new THREE.CanvasTexture(cv),m=new THREE.Mesh(new THREE.PlaneGeometry(DEPOT_BOARD.w,DEPOT_BOARD.h),new THREE.MeshBasicMaterial({map:tex}));
      const T=depotT(D),[a,b]=T(DEPOT_BOARD.x,DEPOT_BOARD.z),[nx,nz]=T(0,1);m.position.set(D.x+a,DEPOT_BOARD.y,D.z+b);m.rotation.y=Math.atan2(nx,nz);scene.add(m);
      B={m,cv,tex,t:0};DBOARDS.set(D,B);}
    if(D.city.town)B.m.material.color.setScalar(0.9-0.5*night);  // (paper, not a screen: dim by lamplight)
    if(now>B.t){B.t=now+2;drawDepotBoard(B,D);B.tex.needsUpdate=true;}}}
// walking up to a bus parked in a depot's yard: it's out of service, and where the coaches leave from
function nearParkedBus(){const p=player;if(p.car||p.bus||p.inside||p.taxi)return null;const D=DEPOT_AT.get(Math.floor(p.x/CH)+','+Math.floor(p.z/CH));
  const pk=D&&D.parks&&D.parks[Math.floor(p.x/CH)+','+Math.floor(p.z/CH)];if(!pk||!pk.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<7.5))return null;
  if(interServed(D))return 'Parked, not in service. Coaches ('+[...new Set(interStopsAt(D).map(st=>st.line.name))].join(', ')+') stop at the bay in front of the waiting hall: buy a ticket inside';
  const o=DEPOTS.filter(x=>x.city===D.city&&interServed(x));return 'Parked, not in service. No coaches call at this depot'+(o.length?': they leave from '+o.map(x=>x.name).join(' and '):'');}

/* ---- the timetable: coaches keep time with the game clock ----
   Each line has a timetable for one trip round its loop (interTimetable: every street at the pace interSkipSecs uses,
   L.T[i] = when a coach starts street i, the stops' arrival and departure st.arr / st.dep, L.P the whole loop), its
   coaches spaced evenly round it (coach k is k·P/N ahead). A coach away from you (more than the streamed blocks) is
   simply where the timetable puts it now (interPlace, c.sched: the traffic code leaves it alone); near you it drives
   like any traffic, and if it reaches a stop early it waits there until its time (interHold). While the clock runs
   fast (T held) or jumps (sleep, a skip), every coach but the one you're on goes to where its timetable says. The
   boards and ticket office show the timetable's times (interTimes), and a coach near you that's running late as EXP. */
const INTER_BAYS=[43.5,57.5,29.5];  // where along a depot's bay street each line stops (first, second, third line there)
const interPace=(node,d)=>(countryRoad(node,d)?INTER_V*1.6:INTER_V)*INTER_PACE;
function interTimetable(L){const n=L.nodes.length;L.T=[0];
  for(let i=0;i<n;i++){const v=interPace(L.nodes[i],L.dirs[i]),st=L.stopAt[i];let t=L.T[i];
    if(st){st.arr=t+st.s/v;st.dep=st.arr+st.dwell;t+=st.dwell;}L.T.push(t+CH/v);}
  L.P=L.T[n];}
const imod=(a,m)=>((a%m)+m)%m;
// where coach c is in its line's timetable at clock time t: its phase (s into the loop)
const interPhase=(c,t)=>{const L=c.bus.line;return imod(t+c.bus.k*L.P/L.buses,L.P);};
// put coach c where its timetable says it is now
function interPlace(c,now){const L=c.bus.line,b=c.bus,u=interPhase(c,now),T=L.T;let lo=0,hi=L.nodes.length-1;
  while(lo<hi){const m=(lo+hi+1)>>1;if(T[m]<=u)lo=m;else hi=m-1;}
  const i=lo,v=interPace(L.nodes[i],L.dirs[i]),st=L.stopAt[i],tau=u-T[i];let s,at=null,dwell=0,served=null;
  if(st){const a=st.s/v;if(tau<a)s=tau*v;else if(tau<a+st.dwell){s=st.s;at=st;dwell=a+st.dwell-tau;}else{s=(tau-st.dwell)*v;served=st;}}else s=tau*v;
  b.i=i;b.at=at;b.dwell=dwell;b.served=served;
  Object.assign(c,{mode:'road',node:L.nodes[i].slice(),d:L.dirs[i].slice(),s:Math.min(s,CH-12.1),link:null,v:at?0:c.cruise,lo:at?-1.5:0,loT:0,lov:0,busLo:at?-1.5:null,stuck:0,held:0,wait:0,honk:null});
  chooseNext(c);tPose(c);}
// how long a coach arriving at stop st waits: until its departure time if it's early (but at most a minute longer than
// usual: coaches for the other bays may be queuing behind it), else a short stop to catch up
function interHold(c,st){const L=c.bus.line;let d=imod(st.dep-interPhase(c,trClock()),L.P);if(d>L.P/2)d-=L.P;return clamp(d,8,st.dwell+60);}
// the line's coaches at stop st: [{c, at (standing there), tA, tD (arrival and departure by the timetable, clock time), late (s)}]
function interTimes(st){const now=trClock(),L=st.line,D=st.dep-st.arr,out=[];
  for(const c of BUSES){if(c.bus.line!==L)continue;const u=interPhase(c,now),dd=imod(st.dep-u,L.P);let tA,tD;
    if(dd<D){tD=now+dd;tA=tD-D;}else{tA=now+imod(st.arr-u,L.P);tD=tA+D;}
    const at=c.bus.at===st;let late=0;
    if(!at&&!c.sched){const eta=interSkipSecs(c,st)+(c.bus.at?Math.max(0,c.bus.dwell):0);late=Math.max(0,eta-(tA-now));if(late>L.P/2)late=0;}  // (running late near you)
    out.push({c,at,tA,tD,late});}
  return out;}
let _iClk=null;
function updateInterSched(dt){const now=trClock(),F=focus(),fast=keys.KeyT&&playing(),jump=_iClk===null||Math.abs(now-_iClk-dt)>2;_iClk=now;
  const near=R*CH+40,far=R*CH+80;
  for(const c of BUSES){if(!c.bus.line.inter)continue;
    if(player.bus&&player.bus.c===c){c.sched=false;c.obj.visible=true;continue;}  // (the one you're on drives on)
    const q=c.obj.position,d=()=>Math.hypot(q.x-F.x,q.z-F.z);
    if(fast||jump){interPlace(c,now);c.sched=fast||d()>near;}
    else if(c.sched){interPlace(c,now);if(d()<near&&!traffic.some(o=>o!==c&&Math.hypot(o.obj.position.x-q.x,o.obj.position.z-q.z)<10))c.sched=false;}  // (coming near: it drives from here, once it's clear of other cars)
    else if(d()>far){c.sched=true;interPlace(c,now);}
    c.obj.visible=d()<R*CH+60;}}
export {INTER_ROUTES,INTER_V,INTER_LINES,isKey,_isOk,interStreet,interPath,interDepot,setupIntercity,INTER_RIDES,
  interGraph,interRides,interServed,interLinesAt,interChange,interStopsAt,interNext,nearDepotCounter,showBusTickets,
  busTicketText,interBoardNo,interAdvice,interBoardHint,interArrived,interSkipSecs,INTER_PACE,interSkip,onCoach,
  DEPOT_BOARD,DBOARDS,depotBoardRows,drawDepotBoard,updateDepotBoards,nearParkedBus,INTER_BAYS,interPace,
  interTimetable,imod,interPhase,interPlace,interHold,interTimes,_iClk,updateInterSched};

/* ---------- intercity buses ---------- */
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
    seq.forEach((D,j)=>{const st=busStop(L,at[j],L.nodes[at[j]],L.dirs[at[j]]);st.name=D.name;st.lm=true;st.depot=D;
      const end=j===0||j===deps.length-1;st.dwell=end?45:20;st.toward=(j<deps.length-1?deps[deps.length-1]:deps[0]).city.name;st.from=(j===0||j>deps.length-1?deps[deps.length-1]:deps[0]).city.name;
      // the depots its coach calls at from here before it's back here, in order (the way it's going)
      st.ahead=[];for(let q=1;q<seq.length;q++){const o=seq[(j+q)%seq.length];if(o===D)break;if(!st.ahead.includes(o))st.ahead.push(o);}});
    L.len=L.nodes.length*CH;L.buses=Math.max(3,Math.min(12,Math.round(L.len/5000)));  // (a coach about every 7 minutes each way)
    BUS_LINES.push(L);INTER_LINES.push(L);}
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
function interNext(L,st){const n=L.nodes.length;let best=1e9;
  for(const c of BUSES){if(c.bus.line!==L)continue;if(c.bus.at===st)return 0;
    const k=(st.i-c.bus.i+n)%n,dist=k*CH+(st.s-(c.mode==='road'?c.s:-10));best=Math.min(best,Math.max(0,dist)/(INTER_V*1.2)+(c.bus.at?c.bus.dwell:0));}
  return best;}

/* ---- tickets ---- */
function nearDepotCounter(){const p=player;if(p.car||p.inside||p.bus||p.taxi||p.y>1.5)return null;
  for(const D of DEPOTS)if(D.counter&&Math.hypot(p.x-D.counter[0],p.z-D.counter[1])<1.6)return D;return null;}
function showBusTickets(D){TK_AT='bus';$('tickets').classList.remove('hidden');if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  const rows=$('tkRows');rows.innerHTML='';
  if(!interServed(D)){const other=DEPOTS.filter(o=>o.city===D.city&&interServed(o)).map(o=>o.name);
    $('tkNote').textContent='No intercity coaches call at '+D.name+'.'+(other.length?' They leave from '+other.join(' and ')+'.':'');return;}
  $('tkNote').textContent='Intercity coach tickets from '+D.name+'. Pick where you want to go: the ticket is good on any coach that takes you there, changing on the way.';
  const dests=DEPOTS.filter(o=>o!==D&&interServed(o)&&interRides(D.id,o.id)<99).sort((a,b)=>interRides(D.id,a.id)-interRides(D.id,b.id)||a.name.localeCompare(b.name));
  dests.forEach((o,i)=>{const b=document.createElement('button');b.className='tkrow';
    const sts=interStopsAt(D).filter(st=>interChange(st,o.id)!==undefined),direct=[...new Set(sts.filter(st=>interChange(st,o.id)===null).map(st=>st.line.name))];
    const how=direct.length?'Direct: '+direct.join(', '):'Change '+(interRides(D.id,o.id)-1>1?interRides(D.id,o.id)-1+' times':'once')+' · first take the '+[...new Set(sts.map(st=>st.line.name))].join(' or ');
    const next=sts.length?Math.min(...sts.map(st=>interNext(st.line,st))):null;
    b.innerHTML='<span class="tkn">'+(i<9?i+1:'')+'</span><span><b>'+o.name+'</b><small>'+how+'</small></span><span class="tkt">'+(next===null?'':next<30?'boarding':'in ~'+Math.max(1,Math.round(next/60))+' min')+'</span>';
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
    dayT=(dayT+secs/DAY_LEN)%1;const hh=Math.floor(dayT*24),mm=Math.floor((dayT*24-hh)*60);
    toast(st.name+' · the ride took '+taxiGameDur(secs)+', it\'s now '+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0'));});}
const onCoach=()=>!!(player.bus&&player.bus.c.bus&&player.bus.c.bus.line.inter);

/* ---- each depot's arrivals and departures board: a canvas on the waiting hall's back wall (DEPOT_BOARD: where, in the
   depot's layout facing south), made when you come within 150 m and redrawn every 2 seconds: the next coaches calling
   here, worked out from where every coach is now (interSkipSecs), with the time on the game clock ---- */
const DEPOT_BOARD={x:-13.5,y:2.65,z:8.78,w:16,h:2.2},DBOARDS=new Map();  // depot -> {m, cv, tex, t}
// the coaches due at stop st: [{c, eta (s), at (standing there now)}]
function interDue(st){const out=[];for(const c of BUSES)if(c.bus.line===st.line){const at=c.bus.at===st;
  out.push({c,at,eta:at?0:interSkipSecs(c,st)+(c.bus.at?Math.max(0,c.bus.dwell):0)});}return out;}
function depotBoardRows(D){const now=sailNow(),dep=[],arr=[];
  for(const st of interStopsAt(D))for(const {c,at,eta} of interDue(st)){
    const via=st.ahead.find(o=>o.city.name!==st.toward),name=st.toward.toUpperCase()+(via&&st.ahead.indexOf(via)<st.ahead.length-1?' VIA '+via.city.name.toUpperCase():'');
    dep.push({t:now+eta+(at?Math.max(0,c.bus.dwell):st.dwell||BUS_DWELL),r:st.line.name,to:name,s:at?'BOARDING':'ON TIME'});
    if(!at||c.bus.dwell>(st.dwell||BUS_DWELL)-60)arr.push({t:now+eta,r:st.line.name,to:st.from.toUpperCase(),s:at?'ARRIVED':eta<90?'DUE':'ON TIME'});}
  const by=(a,b)=>a.t-b.t;return [dep.sort(by).slice(0,6),arr.sort(by).slice(0,6)];}
function drawDepotBoard(B,D){const c=B.cv.getContext('2d'),W=B.cv.width,H=B.cv.height,half=W/2;
  c.fillStyle='#121418';c.fillRect(0,0,W,H);c.fillStyle='#2a2e36';c.fillRect(half-2,0,4,H);
  if(!interServed(D)){c.fillStyle='#ffd46b';c.font='bold '+Math.round(H*0.17)+'px monospace';c.textBaseline='middle';c.textAlign='center';
    const o=DEPOTS.filter(x=>x.city===D.city&&interServed(x));c.fillText('NO INTERCITY COACHES FROM THIS DEPOT',W/2,H*0.38);
    c.font=Math.round(H*0.12)+'px monospace';c.fillStyle='#fff1d0';c.fillText(o.length?'COACHES LEAVE FROM '+o.map(x=>x.name.toUpperCase()).join(' AND '):'',W/2,H*0.65);c.textAlign='left';return;}
  const [dep,arr]=depotBoardRows(D);c.textBaseline='top';c.textAlign='left';
  // (laid out as shares of the board's height: a title, the column heads, five rows)
  const f=s=>Math.round(H*s),st=half*0.25,to=half*0.27,sx=half*0.76;
  [['DEPARTURES',dep,'TO'],['ARRIVALS',arr,'FROM']].forEach(([title,rows,col],k)=>{const x0=k*half+H*0.08;
    c.fillStyle='#ffd46b';c.font='bold '+f(0.15)+'px monospace';c.fillText(title,x0,f(0.04));c.font=f(0.075)+'px monospace';c.fillStyle='#9aa3b0';
    c.fillText('TIME',x0,f(0.23));c.fillText('ROUTE',x0+st*0.62,f(0.23));c.fillText(col,x0+to,f(0.23));c.fillText('STATUS',x0+sx,f(0.23));
    c.font=f(0.1)+'px monospace';rows.slice(0,5).forEach((r,i)=>{const y=f(0.34+i*0.13);c.fillStyle=r.s==='BOARDING'||r.s==='ARRIVED'?'#7dff9a':r.s==='DUE'?'#ffd46b':'#fff1d0';
      c.fillText(clockStr(r.t),x0,y);c.fillText(r.r,x0+st*0.62,y);let t=r.to;while(c.measureText(t).width>sx-to-H*0.06&&t.length>4)t=t.slice(0,-1);c.fillText(t,x0+to,y);c.fillText(r.s,x0+sx,y);});});}
function updateDepotBoards(){const cx=camera.position.x,cz=camera.position.z,now=performance.now()/1000;
  for(const D of DEPOTS){const near=Math.abs(D.x-cx)<150&&Math.abs(D.z-cz)<150&&chunks.has(D.cx+','+D.cz);let B=DBOARDS.get(D);
    if(!near){if(B){scene.remove(B.m);B.m.geometry.dispose();B.m.material.dispose();B.tex.dispose();DBOARDS.delete(D);}continue;}
    if(!B){const cv=document.createElement('canvas');cv.width=2048;cv.height=Math.round(2048*DEPOT_BOARD.h/DEPOT_BOARD.w);
      const tex=new THREE.CanvasTexture(cv),m=new THREE.Mesh(new THREE.PlaneGeometry(DEPOT_BOARD.w,DEPOT_BOARD.h),new THREE.MeshBasicMaterial({map:tex}));
      const T=depotT(D),[a,b]=T(DEPOT_BOARD.x,DEPOT_BOARD.z),[nx,nz]=T(0,1);m.position.set(D.x+a,DEPOT_BOARD.y,D.z+b);m.rotation.y=Math.atan2(nx,nz);scene.add(m);
      B={m,cv,tex,t:0};DBOARDS.set(D,B);}
    if(now>B.t){B.t=now+2;drawDepotBoard(B,D);B.tex.needsUpdate=true;}}}
// walking up to a bus parked in a depot's yard: it's out of service, and where the coaches leave from
function nearParkedBus(){const p=player;if(p.car||p.bus||p.inside||p.taxi)return null;const D=DEPOT_AT.get(Math.floor(p.x/CH)+','+Math.floor(p.z/CH));
  if(!D||!D.parked||!D.parked.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<7.5))return null;
  if(interServed(D))return 'Parked, not in service. Coaches ('+[...new Set(interStopsAt(D).map(st=>st.line.name))].join(', ')+') stop at the bay in front of the waiting hall: buy a ticket inside';
  const o=DEPOTS.filter(x=>x.city===D.city&&interServed(x));return 'Parked, not in service. No coaches call at this depot'+(o.length?': they leave from '+o.map(x=>x.name).join(' and '):'');}

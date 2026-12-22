/* ---------- people at the airports ---------- */
import {HAIRS,PANTS,R0,SHIRTS,SKINS,pick,wrapA} from './util.js';
import {animPerson,drawCrowd,makeCrowd,makePed,sitPose,standPose} from './people.js';
import {AIR_REG,AIR_X,AIR_Z,AY,REG_AIR,REG_BY_ID} from './airport.js';
import {player} from './player.js';
import {night} from './daynight.js';
import {AIR_GATES,PLANES} from './planes.js';
import {TST} from './flights.js';
// The terminal you're near is alive (FOLK.site): passengers come in from the kerb (at Pocket City also over the
// zebra from the station), queue at check-in (the desk takes 1 s), go up to security (1 s in the arch), browse the
// shops, get a coffee, sit in the lounge, walk out along the pier to their gate, wait, and board down the jet bridge
// when their plane is boarding. People meeting someone wander in, get a coffee or a paper, sit a while and leave.
// When a plane parks, its passengers walk up the jet bridge and through the ARRIVALS door, come out in baggage
// reclaim, wait for their bags and leave by the doors. Port Amber: in from the street, the ticket desk, security,
// the gate lounge, across the apron and up the airstairs; arrivals the other way, out through the exit lane.
// Everyone walks a hand-made map of each terminal (folkGraph: points joined where you can walk straight; folkPath:
// the shortest way) to spots (seats from AIR_REG, counters, shelves, carousels). A queue (folkQueue) is a line of
// slots that moves up as its front person is served. Each person runs a little script (a generator) that yields
// commands: walk through points, wait (standing or sitting), wait until something happens, or hide a while (behind
// the ARRIVALS doors). They stop for you for a moment, and you can't walk through them. They're drawn with their
// own instanced crowd (5 draw calls). The airside and landside aren't joined on the map, so nobody wanders past
// security: the only ways through are the arches (a queue) and, for arrivals, the doors and exit lane.
const FOLK_MAX=150;
const FOLK={site:null,people:[],W:null,prev:new Map(),tDep:0,tWand:0,later:[]};
let FOLK_CROWD=null;

/* the map */
function folkGraph(){const nodes=[],adj=[],id={};
  const N=(name,x,z,y)=>{id[name]=nodes.length;nodes.push([x,z,y]);adj.push([]);};
  const E=(...ns)=>{for(let i=1;i<ns.length;i++){const a=id[ns[i-1]],b=id[ns[i]];if(a===undefined||b===undefined)throw new Error('folk map: '+ns[i-1]+' '+ns[i]);adj[a].push(b);adj[b].push(a);}};
  return {nodes,adj,id,N,E};}
// the shortest way from node a to node b (Dijkstra; the maps are small): the points after a, ending at b
function folkPath(G,a,b){const n=G.nodes.length,d=new Float64Array(n).fill(1e18),prev=new Int32Array(n).fill(-1),done=new Uint8Array(n);d[a]=0;
  for(;;){let u=-1,best=1e18;for(let i=0;i<n;i++)if(!done[i]&&d[i]<best){best=d[i];u=i;}if(u<0||u===b)break;done[u]=1;
    const [ux,uz,uy]=G.nodes[u];for(const w of G.adj[u]){const [wx,wz,wy]=G.nodes[w],nd=d[u]+Math.hypot(wx-ux,wz-uz,(wy-uy)*2);if(nd<d[w]){d[w]=nd;prev[w]=u;}}}
  const out=[];for(let v=b;v!==a&&v>=0;v=prev[v])out.push(G.nodes[v]);return out.reverse();}
// a queue: slots from the front back, the point where you join it (at the back), the way the people in it face,
// and its servers (a desk or an arch: where you stand, facing, the way there from the front slot, the way on after)
const folkQueue=(node,slots,entry,face,servers)=>({node,slots,entry,face,servers:servers.map(s=>Object.assign({busy:null},s)),list:[]});
const spotOf=(at,h,pose,node,via=[])=>({at,h,pose,node,via,who:null});

// Pocket City's terminal, in airport coordinates (x = AIR_X + u, z = AIR_Z + v)
function folkPC(){
  const G=folkGraph(),R=AIR_REG.PC,g=AY.pave,L1=5.6,BY=3.5,KY=0.36,P=(u,v,y)=>[AIR_X+u,AIR_Z+v,y],N=(nm,u,v,y)=>G.N(nm,AIR_X+u,AIR_Z+v,y),E=G.E;
  const S={cafe:[],news:[],newsBuy:[],info:[],bench:[],df:[],dfBuy:[],lcafe:[],lseat:[],gate:{},carousel:[]};
  // outside: the kerb under the canopy, in front of each door
  const DOORS=[-60,-20,20,60];N('k0',186,0,KY);for(const dv of DOORS)N('k'+dv,186,dv,KY);E('k-60','k-20','k0','k20','k60');
  // the ground floor: an aisle along the front (u 203), one along the back (u 249.8) and aisles across between
  const ISL=[-90,-55,55,90],QL=[],XL=[];for(const iv of ISL)for(const s of [-1,1]){QL.push(+(iv+s*5.4).toFixed(1));XL.push(+(iv+s*4.2).toFixed(1));}
  const CROSS=[-72,-45,-36.5,-20,-10,10,20,36.5,45,72],srt=a=>[...new Set(a)].sort((x,y)=>x-y);
  const FV=srt([-105,...QL,...CROSS,...DOORS,100,105]),BV=srt([...XL,...CROSS,-5,5]);
  for(const v of FV)N('F'+v,203,v,g);E(...FV.map(v=>'F'+v));for(const v of BV)N('B'+v,249.8,v,g);E(...BV.map(v=>'B'+v));
  for(const dv of DOORS)E('k'+dv,'F'+dv);
  const BU=[210,222,234,246];
  for(const v of CROSS){if(Math.abs(v)===10){N('I'+v,236,v,g);E('F'+v,'I'+v,'B'+v);}
    else if(Math.abs(v)===36.5){for(const u of BU)N('b'+v+'_'+u,u,v,g);E('F'+v,...BU.map(u=>'b'+v+'_'+u),'B'+v);}
    else E('F'+v,'B'+v);}
  N('n1',212,-110.5,g);N('n2',226,-105.5,g);E('F-105','n1');E('F-105','n2');
  // up the grand staircase to the foyer in front of security
  const LANES=[-30,-18,-6,6,18,30],YV=[-29.5,-17.5,-5.5,0,6.5,18.5,30.5];
  N('T-5',271.5,-5,L1);N('T5',271.5,5,L1);E('B-5','T-5');E('B5','T5');for(const v of YV)N('Y'+v,273,v,L1);E(...YV.map(v=>'Y'+v));E('T-5','Y-5.5');E('T5','Y6.5');
  // airside: out of the security lanes, a walkway down the lounge (u 317.5), the piers
  const SV=[-103.5,-90,-66,-54,-42,-31,-17.5,-7,0,7,18.5,27.5,35,90,97.5];for(const v of SV)N('L'+v,317.5,v,L1);E(...SV.map(v=>'L'+v));
  for(const c of LANES)N('X'+c,300.5,c+0.5,L1);
  N('xa',301,-31,L1);N('xb',302,-7,L1);N('xc',302,7,L1);N('xd',301,27.5,L1);
  E('X-30','xa','L-31');E('X-18','L-17.5');E('X-6','xb','L-7');E('X6','xc','L7');E('X18','L18.5');E('X30','xd','L27.5');
  const PU=[330,360,370,420,430,480,490,540,550,600];
  for(const s of [-1,1]){const pv=s*90;N('p'+s+'r',322,pv,L1);for(const u of PU)N('p'+s+'_'+u,u,pv,L1);E('L'+pv,'p'+s+'r',...PU.map(u=>'p'+s+'_'+u));}
  // baggage reclaim, under the upper floor: a walkway at u 276, joined to the back aisle
  const RV=[-66.3,-20,-3.7,3.7,20,66.3];for(const v of RV)N('R'+v,276,v,g);E(...RV.map(v=>'R'+v));
  E('R-20','B-20');E('R20','B20');E('R-66.3','B-72');E('R66.3','B72');
  // spots: counters, shelves, the information desk, seats
  for(let u=209;u<=233;u+=3)S.cafe.push(spotOf(P(u,100.9,g),Math.PI,'stand','F100'));
  for(let u=209;u<=225;u+=2)S.news.push(spotOf(P(u,-114.6,g),0,'stand','n1'));
  S.newsBuy.push(spotOf(P(230,-106.9,g),0,'stand','n2'));
  S.info.push(spotOf(P(236,-4.3,g),Math.PI,'stand','I-10'),spotOf(P(236,4.3,g),0,'stand','I10'));
  for(const av of [-66,-54,-42])for(let u=303.5;u<=312.5;u+=3)S.df.push(spotOf(P(u,av,L1),(u|0)%2?0:Math.PI,'stand','L'+av));
  S.dfBuy.push(spotOf(P(308,-29.6,L1),Math.PI,'stand','L-31',[P(310,-30.6,L1)]));
  for(const u of [304,306.5,309,311.5])S.lcafe.push(spotOf(P(u,32.1,L1),0,'stand','L35',[P(u,33.6,L1)]));
  const near=(a,b)=>Math.abs(a-b)<0.01;
  for(const t of R.seats){if(t.taken)continue;const u=t.x-AIR_X,v=t.z-AIR_Z,h=t.fz>0?Math.PI:0,at=[t.x,t.z,t.y];
    if(near(t.y,g)&&near(Math.abs(v),40)&&u>207&&u<249){const s=Math.sign(v),bu=BU.reduce((a,b)=>Math.abs(b-u)<Math.abs(a-u)?b:a);S.bench.push(spotOf(at,h,'sit','b'+(s*36.5)+'_'+bu,[P(u,s*37.2,g)]));}
    else if(near(t.y,L1)&&u>303&&u<317&&[-10,-4,4,10].some(w=>near(v,w))){const a=v<-5?-7:v<0?-2.2:v<5?2.2:7;S.lseat.push(spotOf(at,h,'sit',a===-7?'L-7':a===7?'L7':'L0',[P(u,a,L1)]));}
    else if(near(t.y,L1)&&u>297&&u<317&&(near(v,-106)||near(v,100))){const a=v<0?-103.5:97.5;S.lseat.push(spotOf(at,h,'sit','L'+a,[P(u,a,L1)]));}
    else if(near(t.y,L1)&&u>335&&u<575&&(near(Math.abs(v),86.4)||near(Math.abs(v),93.6))){
      const s=Math.sign(v),pv=s*90,d=Math.sign(v-pv),gu=[365,425,485,545].reduce((a,b)=>Math.abs(b-u)<Math.abs(a-u)?b:a);
      const Gt=AIR_GATES.find(q=>q.u===gu&&q.d===d&&Math.sign(q.cv)===s);if(!Gt)continue;
      (S.gate[Gt.name]=S.gate[Gt.name]||[]).push(spotOf(at,h,'sit','p'+s+'_'+(gu-5*d),[P(u,pv+d*2.2,L1)]));}}
  for(const [c,side] of [[0,1],[0,-1],[70,-1],[-70,1]])for(let u=285;u<=307.5;u+=2.5){const v=+(c+side*3.7).toFixed(1);
    S.carousel.push(Object.assign(spotOf(P(u,v,g),side>0?0:Math.PI,'stand','R'+v),{door:v>0?1:-1,v}));}
  // the queues: check-in (each side of each island, its open desks) and the six security lanes
  const checkin=[],security=[];
  for(const iv of ISL)for(const s of [-1,1]){const ql=+(iv+s*5.4).toFixed(1),xl=+(iv+s*4.2).toFixed(1),desks=R.desks.filter(d=>d.iv===iv&&d.s===s&&d.open).sort((a,b)=>b.u-a.u).slice(0,4);if(!desks.length)continue;  // (the four staffed desks nearest the front of the queue)
    const slots=[];for(let i=0;i<34;i++)slots.push(P(247-i,ql,g));
    checkin.push(folkQueue('F'+ql,slots,P(211.6,ql,g),-Math.PI/2,desks.map(d=>({at:P(d.u,iv+s*3.1,g),h:s>0?0:Math.PI,go:[P(d.u,xl,g),P(d.u,iv+s*3.1,g)],leave:[P(d.u,xl,g),P(249.8,xl,g)],node:'B'+xl}))));}
  for(const c of LANES){const w=c+0.5,slots=[];for(let i=0;i<14;i++)slots.push(P(287.6-0.85*i,w,L1));
    security.push(folkQueue('Y'+w,slots,P(275.4,w,L1),-Math.PI/2,[{at:P(289.1,w,L1),h:-Math.PI/2,go:[P(289.1,w,L1)],leave:[P(300.5,w,L1)],node:'X'+c}]));}
  return {G,S,checkin,security,P,DOORS};}

// Port Amber's terminal, in world coordinates
// a regional airport's terminal (Port Amber's and its copies), in the template's coordinates (turned by A.T)
function folkPA(A){
  const G=folkGraph(),R=AIR_REG[A.id],g=AY.pave,KY=0.36,E=G.E,P=(x,z,y)=>[...A.T(x,z),y],N=(nm,x,z,y)=>G.N(nm,...A.T(x,z),y),dh=A.dh;
  const S={cafe:[],seat:[]};
  N('out',948,4200,KY);N('arc',938.5,4200,KY);N('L0',930.5,4200,g);N('TQ',921,4186.4,g);N('S0',917,4200,g);
  N('D1',915.8,4189,g);N('D2',928.6,4174.6,g);N('D3',932,4180,g);N('D4',932,4192,g);
  N('X1',928,4206,g);N('X2',911,4206,g);N('X3',909,4216,g);N('X4',902,4216,g);
  N('A0',902,4200,g);N('A1',895,4184,g);N('A2',895,4220,g);N('G1',886.5,4184,g);N('G2',886.5,4220,g);N('O1',880,4184,g);N('O2',880,4220,g);
  N('C0',929.5,4212,g);N('C1',929.2,4222.5,g);
  E('out','arc','L0');E('L0','TQ');E('L0','S0');E('D1','S0');E('D2','D3','D4','L0');E('L0','X1','X2','X3','X4','A0');E('X4','A2');
  E('A0','A1','G1','O1');E('A0','A2','G2','O2');E('L0','C0','C1');
  for(const x of [925.5,927,928.5])S.cafe.push(spotOf(P(x,4224.8,g),Math.PI+dh,'stand','C1'));
  for(const t of R.seats){if(t.taken||t.tx<887||t.tx>901)continue;const h=(t.fz>0?Math.PI:0)+dh;
    if(Math.abs(t.tz-4176)<0.01)S.seat.push(spotOf([t.x,t.z,t.y],h,'sit','A1',[P(t.tx,4178.2,g)]));
    if(Math.abs(t.tz-4228)<0.01)S.seat.push(spotOf([t.x,t.z,t.y],h,'sit','A2',[P(t.tx,4225.8,g)]));}
  const tslots=[],sslots=[];for(let i=0;i<13;i++)tslots.push(P(921,4175+0.85*i,g));for(let i=0;i<11;i++)sslots.push(P(907.6+0.85*i,4200,g));
  const ticket=folkQueue('TQ',tslots,P(921,4186.4,g),dh,[
    {at:P(917,4172.4,g),h:dh,go:[P(917,4173.6,g),P(917,4172.4,g)],leave:[P(913.5,4174.2,g),P(915.8,4189,g)],node:'D1'},
    {at:P(925,4172.4,g),h:dh,go:[P(925,4173.6,g),P(925,4172.4,g)],leave:[P(928.6,4174.6,g)],node:'D2'}]);
  const security=folkQueue('S0',sslots,P(917,4200,g),Math.PI/2+dh,[{at:P(905.9,4200,g),h:Math.PI/2+dh,go:[P(905.9,4200,g)],leave:[P(902,4200,g)],node:'A0'}]);
  return {G,S,checkin:[ticket],security:[security],P,A};}

/* the people's scripts */
const fNode=name=>FOLK.W.G.nodes[FOLK.W.G.id[name]];
function* fGo(p,name){const G=FOLK.W.G,b=G.id[name];if(b===undefined)throw new Error('folk: no node '+name);const pts=folkPath(G,p.node,b);p.node=b;if(pts.length)yield {walk:pts};}
const freeSpot=list=>{const f=(list||[]).filter(s=>!s.who);return f.length?pick(f,R0):null;};
// go to a spot of a kind, stay (or for a purchase, a moment), come back to its node
function* fSpot(p,kind,secs){const s=freeSpot(FOLK.W.S[kind]);if(!s){yield {wait:2};return;}
  s.who=p;p.spot=s;yield* fGo(p,s.node);yield {walk:s.via.concat([s.at])};yield {wait:secs,h:s.h,pose:s.pose};
  yield {walk:s.via.slice().reverse().concat([fNode(s.node)])};s.who=null;p.spot=null;}
// queue up and be served: join at the back, move up as it moves, then the desk or the arch for 1 second
function* fQueue(p,Q){
  yield* fGo(p,Q.node);yield {walk:[Q.entry]};
  while(Q.list.length>=Q.slots.length)yield {wait:0.5,h:Q.face};  // (full: wait at the end)
  Q.list.push(p);p.Q=Q;
  for(;;){const i=Q.list.indexOf(p),s=Q.slots[i];
    if(Math.hypot(s[0]-p.x,s[1]-p.z)>0.05){yield {walk:[s]};continue;}
    if(i===0){const sv=Q.servers.find(v=>!v.busy);
      if(sv){sv.busy=p;p.sv=sv;Q.list.shift();p.Q=null;
        yield {walk:sv.go.slice()};yield {wait:1,h:sv.h};sv.busy=null;p.sv=null;
        yield {walk:sv.leave.slice()};p.node=FOLK.W.G.id[sv.node];return;}}
    yield {wait:0.1,h:Q.face};}}
// the shortest queue (for its number of servers), with a little chance in it
const fShortest=qs=>qs.reduce((a,b)=>(b.list.length+R0()*1.5)/b.servers.length<(a.list.length+R0()*1.5)/a.servers.length?b:a);
const fOut=p=>{p.gone=true;};

// Pocket City: is a gate's plane there (or on its way), and is it boarding?
function gateUsable(G){const q=G.plane;if(!q)return false;
  if(q.ph==='gate')return q.t>6&&(!q.shuttle||q.at==='PC'&&q.dest==='PC');
  return q.ph==='app'||q.ph==='taxi'&&q.P&&q.P.end==='gate';}
// (boarding: from 140 or 110 s before it pushes back; people start for the door only while there's time to get there)
const gateBoarding=(G,m=30)=>{const q=G.plane;return !!q&&q.ph==='gate'&&q.t>m&&q.t<(q.shuttle?140:110)&&(!q.shuttle||q.at==='PC'&&q.dest==='PC');};
function pickGate(){const ok=AIR_GATES.filter(gateUsable),later=ok.filter(G=>G.plane.ph!=='gate'||G.plane.t>150);
  const c=later.length?later:ok;return c.length?pick(c,R0):null;}
const gateGeo=G=>{const s=G.name[0]==='A'?-1:1,pv=s*90,d=G.d,bu=G.u-5*d;return {s,pv,d,bu,nd:'p'+s+'_'+bu};};

// a departing passenger at Pocket City: in, check-in, perhaps a coffee, security, the lounge, the gate, the plane.
// start: 'kerb' (arriving at the airport), 'lounge' (already through security, sitting) or 'gate' (at their gate)
function* pcDepart(p,start){const W=FOLK.W,P=W.P;
  if(start==='kerb'){
    if(p.station){yield {walk:[P(176,(R0()-0.5)*3,0.36),fNode('k0')]};p.node=W.G.id.k0;yield* fGo(p,'F'+pick([-20,20],R0));}
    else{const dv=p.door;yield {walk:[fNode('k'+dv)]};p.node=W.G.id['k'+dv];yield* fGo(p,'F'+dv);}
    if(R0()<0.12)yield* fSpot(p,R0()<0.5?'news':'cafe',4+R0()*8);
    yield* fQueue(p,fShortest(W.checkin));
    const r=R0();if(r<0.12)yield* fSpot(p,'cafe',2);else if(r<0.2)yield* fSpot(p,'newsBuy',1.5);else if(r<0.25)yield* fSpot(p,'info',3+R0()*4);
    yield* fGo(p,R0()<0.5?'T-5':'T5');
    yield* fQueue(p,fShortest(W.security));}
  if(start!=='gate'){
    if(start==='lounge'){const s=freeSpot(W.S.lseat);if(!s)return;{s.who=p;p.spot=s;[p.x,p.z,p.y]=s.at;p.h=s.h;p.node=W.G.id[s.node];
        yield {wait:5+R0()*40,h:s.h,pose:'sit'};yield {walk:s.via.slice().reverse().concat([fNode(s.node)])};s.who=null;p.spot=null;}}
    else{const r=R0();
      if(r<0.25)yield* fSpot(p,'df',6+R0()*12);
      if(r>0.15&&r<0.35)yield* fSpot(p,'dfBuy',1.5);
      if(r>0.35&&r<0.55)yield* fSpot(p,'lcafe',2);
      if(r>0.45&&r<0.8)yield* fSpot(p,'lseat',15+R0()*45);}}
  // the gate: sit (or stand) until it's boarding, then down the jet bridge; if the plane goes without you, another
  for(let n=0;n<6;n++){
    if(!p.G||!gateUsable(p.G))p.G=pickGate();
    const G=p.G;if(!G){if(start==='gate'&&!n)return;yield* fSpot(p,'lseat',20+R0()*30);continue;}
    const {pv,d,bu,nd}=gateGeo(G),seat=freeSpot(W.S.gate[G.name]);let h,pose;
    if(seat){seat.who=p;p.spot=seat;h=seat.h;pose='sit';
      if(start==='gate'&&!n){[p.x,p.z,p.y]=seat.at;p.node=W.G.id[seat.node];}
      else{yield* fGo(p,seat.node);yield {walk:seat.via.concat([seat.at])};}}
    else{const at=P(G.u+(R0()-0.5)*14,pv+d*(0.8+R0()*1.2),5.6);h=d>0?Math.PI:0;pose='stand';
      if(start==='gate'&&!n){[p.x,p.z,p.y]=at;p.node=W.G.id[nd];}else{yield* fGo(p,nd);yield {walk:[at]};}}
    yield {until:()=>!gateUsable(G)||gateBoarding(G),h,pose};
    if(gateBoarding(G))yield {wait:R0()*12,h,pose};
    if(seat){yield {walk:seat.via.slice().reverse().concat([fNode(seat.node)])};seat.who=null;p.spot=null;p.node=W.G.id[seat.node];}
    else{yield {walk:[fNode(nd)]};p.node=W.G.id[nd];}
    if(gateBoarding(G,15)){yield {walk:[P(bu,pv+d*8,5.6),P(bu,pv+d*17.5,3.5),P(G.u-2.6*d,pv+d*19,3.5)]};return;}  // (aboard)
    p.G=null;}}
// an arriving passenger: off the plane, up the jet bridge, along the pier, through the ARRIVALS door, down to
// baggage reclaim, their bags, out by a door to the kerb (or over the zebra to the station)
function* pcArrive(p,G){const W=FOLK.W,P=W.P,{s,pv,d,bu,nd}=gateGeo(G);
  [p.x,p.z,p.y]=P(G.u-2.6*d,pv+d*19,3.5);
  yield {walk:[P(bu,pv+d*17.5,3.5),P(bu,pv+d*8,5.6),fNode(nd)]};p.node=W.G.id[nd];
  yield* fGo(p,'p'+s+'_330');yield {walk:[P(330,pv-s*7.2,5.6)]};
  yield {hide:6+R0()*10,to:P(318.8,s*40+(R0()-0.5)*1.5,AY.pave)};
  const c=freeSpot(W.S.carousel.filter(c=>c.door===s));yield {walk:[P(313,s*40,AY.pave)]};
  if(c){c.who=p;p.spot=c;yield {walk:[c.at]};yield {wait:8+R0()*22,h:c.h};yield {walk:[P(278,c.v,AY.pave)]};c.who=null;p.spot=null;p.node=W.G.id['R'+c.v];}
  else{yield {walk:[P(276,s*20,AY.pave)]};p.node=W.G.id['R'+s*20];}
  yield* fPCLeave(p,s);}
function* fPCLeave(p,s){const W=FOLK.W,P=W.P;
  if(R0()<0.25){yield* fGo(p,'k0');yield {walk:[P(176,(R0()-0.5)*3,0.36),P(140,(R0()-0.5)*3.4,0.36)]};return;}  // (to the station)
  const dv=pick(s?[s*20,s*60]:W.DOORS,R0);yield* fGo(p,'k'+dv);yield {walk:[P(181,dv+(R0()-0.5)*10,0.36)]};}
// someone meeting a flight, or just passing through: a coffee, a paper, the information desk, a seat; then out
function* pcWander(p){const W=FOLK.W,dv=p.door;
  yield {walk:[fNode('k'+dv)]};p.node=W.G.id['k'+dv];yield* fGo(p,'F'+dv);
  for(let n=1+(R0()*3|0);n>0;n--){const r=R0();
    if(r<0.3)yield* fSpot(p,'cafe',2+R0()*6);else if(r<0.5)yield* fSpot(p,'news',4+R0()*8);else if(r<0.6)yield* fSpot(p,'newsBuy',1.5);
    else if(r<0.7)yield* fSpot(p,'info',3+R0()*4);else yield* fSpot(p,'bench',20+R0()*50);}
  yield* fPCLeave(p,0);}

// a regional airport (FOLK.site): in from the street, the ticket desk, security, a seat by the gates, across the
// apron, up the stairs
const paShuttle=()=>{const at=FOLK.site;let b=null;for(const q of PLANES)if(q.shuttle&&q.dest===at&&!(q.ph==='gate'&&q.at!==at)&&(!b||q.dep<b.dep))b=q;return b;};
const paBoarding=(q,m=30)=>!!q&&q.ph==='gate'&&q.at===FOLK.site&&q.dest===FOLK.site&&q.t>m&&q.t<140;
const paDoor=k=>'O'+(k<2?1:2);  // (the gate door nearer stand k)
const paStairs=(k,P)=>{const zc=TST[k];return [P(882,zc-8,AY.pave),P(873,zc-11.5,AY.pave),P(873,zc-9.6,AY.pave),P(873,zc-3.4,3.5),P(873,zc-2.6,3.5)];};
function* paDepart(p,start){const W=FOLK.W,P=W.P;
  if(start==='kerb'){yield {walk:[fNode('out')]};p.node=W.G.id.out;yield* fGo(p,'L0');
    if(R0()<0.12)yield* fSpot(p,'cafe',2);
    yield* fQueue(p,W.checkin[0]);yield* fQueue(p,W.security[0]);}
  for(let n=0;n<6;n++){const q=paShuttle(),seat=freeSpot(W.S.seat);let h=W.A.dh,pose='stand';
    if(seat){seat.who=p;p.spot=seat;h=seat.h;pose='sit';
      if(start!=='kerb'&&!n){[p.x,p.z,p.y]=seat.at;p.node=W.G.id[seat.node];}else{yield* fGo(p,seat.node);yield {walk:seat.via.concat([seat.at])};}}
    else{const at=P(892+R0()*8,4192+R0()*16,AY.pave);if(start!=='kerb'&&!n){[p.x,p.z,p.y]=at;p.node=W.G.id.A0;}else{yield* fGo(p,'A0');yield {walk:[at]};}}
    yield {until:()=>paShuttle()!==q||paBoarding(q),h,pose};
    if(paBoarding(q))yield {wait:R0()*10,h,pose};
    if(seat){yield {walk:seat.via.slice().reverse().concat([fNode(seat.node)])};seat.who=null;p.spot=null;p.node=W.G.id[seat.node];}
    else{yield {walk:[fNode('A0')]};p.node=W.G.id.A0;}
    if(paBoarding(q,15)){yield* fGo(p,paDoor(q.S));if(paBoarding(q,4)){yield {walk:paStairs(q.S,P)};return;}yield* fGo(p,'A0');}}}
function* paArrive(p,k){const W=FOLK.W,P=W.P,st=paStairs(k,P).reverse();
  [p.x,p.z,p.y]=st[0];yield {walk:st.slice(1).concat([fNode(paDoor(k))])};p.node=W.G.id[paDoor(k)];
  yield* fGo(p,'out');yield {walk:[P(950,4186+R0()*28,0.36)]};}
function* paWander(p){const W=FOLK.W,P=W.P;yield {walk:[fNode('out')]};p.node=W.G.id.out;
  yield* fSpot(p,'cafe',2+R0()*5);yield* fGo(p,'out');yield {walk:[P(950,4186+R0()*28,0.36)]};}

/* running them */
function folkNew(script,x,z,y){
  const man=makePed(pick(SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0));
  const p={man,x,z,y,h:0,v:1.1+R0()*0.4,gen:null,cmd:null,node:0,pose:'stand',hidden:false,spot:null,Q:null,sv:null,G:null,door:pick([-60,-20,20,60],R0)};
  p.gen=script(p);FOLK.people.push(p);return p;}
// leaving the simulation: give back their seat, their place in a queue, their desk
function folkDrop(p){if(p.spot&&p.spot.who===p)p.spot.who=null;if(p.Q){const i=p.Q.list.indexOf(p);if(i>=0)p.Q.list.splice(i,1);}if(p.sv&&p.sv.busy===p)p.sv.busy=null;}
// are you right in front of them (on foot, on their floor)?
function folkYou(p,fx,fz){const q=player;if(q.car||q.plane||q.bus||q.ship||q.inside||q.deck)return false;
  const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);return d<1.05&&Math.abs(q.y-p.y)<1.2&&(dx*fx+dz*fz)>0.55*d;}
function folkStep(p,dt){
  if(!p.cmd){const r=p.gen.next();if(r.done){p.gone=true;return;}p.cmd=r.value;}
  const c=p.cmd,m=p.man;
  if(c.walk){if(!c.walk.length){p.cmd=null;return;}
    const [tx,tz,ty]=c.walk[0],dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz);
    if(d<1e-3){p.x=tx;p.z=tz;p.y=ty;c.walk.shift();return;}
    if(folkYou(p,dx/d,dz/d)){p.blk=(p.blk||0)+dt;if(p.blk<1.5){p.pose='stand';return;}}else p.blk=0;  // (you're in the way: they wait a moment)
    const st=Math.min(d,p.v*dt);p.x+=dx/d*st;p.z+=dz/d*st;p.y+=(ty-p.y)*st/d;
    p.h+=wrapA(Math.atan2(-dx,-dz)-p.h)*Math.min(1,dt*12);p.pose='walk';animPerson(m,p.v,dt);
    if(st>=d-1e-6)c.walk.shift();}
  else if(c.hide!==undefined){p.hidden=true;c.hide-=dt;if(c.hide<=0){[p.x,p.z,p.y]=c.to;p.hidden=false;p.cmd=null;}}
  else{p.pose=c.pose||'stand';if(c.h!==undefined)p.h+=wrapA(c.h-p.h)*Math.min(1,dt*8);
    if(c.until){if(c.until())p.cmd=null;}else{c.wait-=dt;if(c.wait<=0)p.cmd=null;}}}
// which terminal you're at (and its map is ready: its blocks have been built)
function folkSiteAt(x,z){
  if(AIR_REG.PC&&x>AIR_X+120&&x<AIR_X+700&&Math.abs(z-AIR_Z)<300)return 'PC';
  for(const A of REG_AIR){if(!AIR_REG[A.id])continue;const [tx,tz]=A.TI(x,z);if(Math.abs(tx-905)<330&&Math.abs(tz-4200)<330)return A.id;}
  return null;}
const FOLK_W={};
function folkClear(){for(const p of FOLK.people)folkDrop(p);FOLK.people.length=0;FOLK.later.length=0;
  const W=FOLK.W;if(W){for(const Q of W.checkin.concat(W.security)){Q.list.length=0;for(const s of Q.servers)s.busy=null;}
    for(const k in W.S){const v=W.S[k];for(const s of Array.isArray(v)?v:Object.values(v).flat())s.who=null;}}}
// new people at the doors, and a plane's passengers when it parks
function folkSpawn(dt){const site=FOLK.site,W=FOLK.W,cap=site==='PC'?FOLK_MAX-10:40,nt=1+0.6*night;
  FOLK.tDep-=dt;FOLK.tWand-=dt;
  if(FOLK.tDep<=0&&FOLK.people.length<cap){FOLK.tDep=(site==='PC'?1.3+R0()*1.4:6+R0()*5)*nt;
    if(site==='PC'){const st=R0()<0.2,p=folkNew(q=>pcDepart(q,'kerb'),...(st?W.P(140,(R0()-0.5)*3.4,0.36):[0,0,0]));p.station=st;
      if(!st){const [x,z,y]=W.P(181,p.door+(R0()-0.5)*10,0.36);p.x=x;p.z=z;p.y=y;}}
    else folkNew(q=>paDepart(q,'kerb'),...W.P(950,4186+R0()*28,0.36));}
  if(FOLK.tWand<=0&&FOLK.people.length<cap){FOLK.tWand=(site==='PC'?6+R0()*8:20+R0()*16)*nt;
    if(site==='PC'){const p=folkNew(pcWander,0,0,0),[x,z,y]=W.P(181,p.door+(R0()-0.5)*10,0.36);p.x=x;p.z=z;p.y=y;}
    else folkNew(paWander,...W.P(950,4186+R0()*28,0.36));}
  for(let i=FOLK.later.length-1;i>=0;i--){const L=FOLK.later[i];L.t-=dt;if(L.t<=0){FOLK.later.splice(i,1);if(FOLK.people.length<FOLK_MAX)L.f();}}
  // planes that have just parked: their passengers get off
  for(const q of PLANES){const was=FOLK.prev.get(q.id);FOLK.prev.set(q.id,q.ph);if(was!=='taxi'||q.ph!=='gate')continue;
    const n=site==='PC'?6+(R0()*8|0):5+(R0()*5|0);
    if(site==='PC'&&q.G&&(!q.shuttle||q.at==='PC'))for(let i=0;i<n;i++)FOLK.later.push({t:2+i*1.3,f:()=>folkNew(p=>pcArrive(p,q.G),0,0,0)});
    if(site!=='PC'&&q.shuttle&&q.at===site){const k=q.S;for(let i=0;i<n;i++)FOLK.later.push({t:3+i*1.6,f:()=>folkNew(p=>paArrive(p,k),0,0,0)});}}}
// when you arrive: people already at their gates and in the lounge, then a minute of comings and goings
function folkPopulate(){const site=FOLK.site;
  if(site==='PC'){for(let i=0;i<40;i++)folkNew(p=>pcDepart(p,'gate'),0,0,0);for(let i=0;i<16;i++)folkNew(p=>pcDepart(p,'lounge'),0,0,0);}
  else for(let i=0;i<8;i++)folkNew(p=>paDepart(p,'seat'),0,0,0);
  for(let i=0;i<240;i++)folkTick(0.25);}
function folkTick(dt){folkSpawn(dt);for(const p of FOLK.people)folkStep(p,dt);
  if(FOLK.people.some(p=>p.gone)){for(const p of FOLK.people)if(p.gone)folkDrop(p);FOLK.people=FOLK.people.filter(p=>!p.gone);}}
function updateAirFolk(dt){
  const site=folkSiteAt(player.x,player.z);
  if(site!==FOLK.site){folkClear();FOLK.site=site;FOLK.prev.clear();for(const q of PLANES)FOLK.prev.set(q.id,q.ph);
    if(site){FOLK.W=FOLK_W[site]||(FOLK_W[site]=site==='PC'?folkPC():folkPA(REG_BY_ID[site]));folkPopulate();}}
  if(site)folkTick(Math.min(dt,0.1));
  if(!FOLK_CROWD)FOLK_CROWD=makeCrowd(FOLK_MAX);
  for(const p of FOLK.people){const m=p.man,sit=p.pose==='sit';
    m.g.position.set(p.x,p.y-(sit?0.3:0),p.z);m.g.rotation.y=p.h;m.g.visible=!p.hidden;
    if(sit)sitPose(m,.44);else if(p.pose!=='walk')standPose(m);}
  drawCrowd(FOLK_CROWD,FOLK.people.length>FOLK_MAX?FOLK.people.slice(0,FOLK_MAX):FOLK.people);}
// you can't walk through them (js/player.js)
function airFolkPush(t,y){for(const q of FOLK.people){if(q.hidden||Math.abs(q.y-y)>1.5)continue;const dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(d<0.72&&d>1e-4){t.x+=dx/d*(0.72-d);t.z+=dz/d*(0.72-d);}}}
export {FOLK_MAX,FOLK,FOLK_CROWD,folkGraph,folkPath,folkQueue,spotOf,folkPC,folkPA,fNode,fGo,freeSpot,fSpot,fQueue,
  fShortest,fOut,gateUsable,gateBoarding,pickGate,gateGeo,pcDepart,pcArrive,fPCLeave,pcWander,paShuttle,paBoarding,
  paDoor,paStairs,paDepart,paArrive,paWander,folkNew,folkDrop,folkYou,folkStep,folkSiteAt,FOLK_W,folkClear,folkSpawn,
  folkPopulate,folkTick,updateAirFolk,airFolkPush};

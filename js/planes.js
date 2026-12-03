/* ---------- planes at the airport ---------- */
// Airliners of four made-up airlines (PLANE_LIV) parked at the gates and around the apron, and a steady flow of
// flights. Arrivals come in from the east down a 3-degree glide path onto 27L (the south runway, landing west into
// the wind), brake, leave by a high-speed exit and taxi to a free gate. Departures push back, taxi to the east end
// of 27R (the north runway), wait at the holding point until the runway is theirs, line up and take off west over
// the city. On the ground a plane follows a path (planePath: corner points in airport coordinates u, v, with the
// corners rounded off) and stops for anything in front of it (planeBlocked): another plane, you or your car.
// Holds along a path wait for something: the lane by the piers to be free (one plane moves in each dead-end lane at
// a time, LANE_LOCK), the apron's north-south route (the spine, at u = PLN.tx) to be clear, the runway (RWY_LOCK).
// Each livery is one instanced mesh, plus one for all the glowing bits and one for the landing gear, so every plane
// together is a handful of draw calls. Parked planes are solid (PLANE_STRUCT in STRUCTS).
const PLN={len:38,taxi:9,turn:5,push:1.6,vr:72,app:72,glide:Math.tan(3*Math.PI/180),climb:Math.tan(7*Math.PI/180),tx:665,td:1880,max:40};
const PLANE_LIV=[{col:0x1aa6a6,eng:0x1aa6a6},{col:0xe8892b,eng:0xd8d2c4},{col:0x2f5fbf,eng:0x2f5fbf},{col:0x3e444c,eng:0xd8d2c4,cargo:true}];
// the gates (js/airport.js: GATES along each pier, both sides): where a plane stands, the lane it comes and goes by
const AIR_GATES=[];
for(const [s,L] of [[-1,'A'],[1,'B']])[365,425,485,545].forEach((g,i)=>{for(const outer of [1,0]){const d=outer?s:-s,fv=s*90+d*8;
  AIR_GATES.push({name:L+(outer?i+1:i+5),u:g,d,cv:fv+d*25,lane:outer?s*172:0,h:Math.atan2(0,d),plane:null});}});
for(const G of AIR_GATES)G.direct=G.lane===172;  // (pier B's outer lane: only shuttles use it (Port Amber's and Linden's), reached straight across the apron; every route's gates get G.shuttle in js/flights.js)
const LANE_LOCK=new Map([[-172,null],[0,null],[172,null]]);
const RW_PC={d:[-1,0],td:[PLN.td,400]};  // landing on 27L: which way, and where the wheels touch
let RWY_LOCK=null,PLANES=[],planeId=0,nextArrival=8;

/* the model, facing -z, its wheels on y = 0: a fuselage (nose and tail in steps), low swept wings, two engines,
   the fin and tailplane, cabin windows and lights (on the glow builder), the gear separately */
function pface(G,p,n,col){const [a,b,c]=p,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],wx=c[0]-a[0],wy=c[1]-a[1],wz=c[2]-a[2];
  const cx=uy*wz-uz*wy,cy=uz*wx-ux*wz,cz=ux*wy-uy*wx;G.quad(cx*n[0]+cy*n[1]+cz*n[2]>0?p:p.slice().reverse(),n,col);}
// a flat slab between two outlines (top and bottom, four corners each), with its edges
function slab(G,top,bot,col,up=[0,1,0]){pface(G,top,up,col);pface(G,bot,up.map(v=>-v),col);
  for(let i=0;i<4;i++){const j=(i+1)%4,mx=(top[i][0]+top[j][0])/2,mz=(top[i][2]+top[j][2])/2,cx=(top[0][0]+top[2][0])/2,cz=(top[0][2]+top[2][2])/2;
    pface(G,[top[i],top[j],bot[j],bot[i]],[mx-cx,0,mz-cz],col);}}
function planeGeo(L){
  const B=new GB(),G=new GB(),WH=0xf4f4f0,BELLY=0xc8ccd2,WING=0xd8dbe0,DARK=0x1d2530,C=L.col;
  const part=(x,y,z,sx,sy,sz,col)=>{B.box(x,y,z,sx,sy,sz,col);downQuad(B,x-sx/2,z-sz/2,x+sx/2,z+sz/2,y,col);};  // (with its underside: planes are seen from below)
  part(0,2.2,-1.75,3.9,4,27.5,WH);B.box(0,2.18,-1.75,3.94,0.62,27.3,BELLY);for(const s of [-1,1])B.box(s*1.965,3.82,-1.75,0.04,0.3,27.4,C);  // fuselage, belly, the stripe along each side (thin, so it doesn't cut across the cabin)
  for(const [z0,z1,w,h,y] of [[-15.5,-17,3.6,3.6,2.4],[-17,-18.3,3,2.9,2.75],[-18.3,-19,1.9,1.8,3.2],[12,14.5,3.6,3.5,2.6],[14.5,17,2.8,2.6,3.5],[17,19,1.6,1.5,4.5]])
    part(0,y,(z0+z1)/2,w,h,Math.abs(z1-z0),WH);
  B.box(0,4.7,-17.75,3.04,0.5,0.9,DARK);B.box(0,4.6,-18.32,2.3,0.55,0.06,DARK);  // cockpit windows
  if(!L.cargo)for(let z=-12.5;z<=10.6;z+=1.05)if(Math.abs(z+1)>2.2)for(const s of [-1,1])G.box(s*1.965,4.35,z,0.05,0.42,0.46,0xfff1c4);  // cabin windows
  for(const s of [-1,1]){B.box(s*1.97,3.55,-14,0.04,1.9,0.95,0xb8bec6);B.box(s*1.97,3.55,10.5,0.04,1.9,0.95,0xb8bec6);}  // doors (the front left one meets the jet bridge)
  if(L.cargo)B.box(-1.97,3.4,-9,0.05,2.4,3.4,0xb8bec6);  // the big cargo door
  // the fin and the tailplane
  slab(B,[[0.16,6.2,12],[0.16,6.2,18.6],[0.16,12.4,19.5],[0.16,12.4,17.2]].map(p=>p),[[-0.16,6.2,12],[-0.16,6.2,18.6],[-0.16,12.4,19.5],[-0.16,12.4,17.2]],C,[1,0,0]);
  for(const s of [-1,1])slab(B,[[s*0.8,5.6,14.2],[s*0.8,5.6,18.4],[s*6.6,5.75,19.3],[s*6.6,5.75,17.5]],[[s*0.8,5.35,14.2],[s*0.8,5.35,18.4],[s*6.6,5.6,19.3],[s*6.6,5.6,17.5]],WH);
  // the wings (rising a little to the tips, swept back), winglets, the engines on pylons
  for(const s of [-1,1]){slab(B,[[s*1.9,3.1,-4.5],[s*17,3.78,3.2],[s*17,3.78,5.6],[s*1.9,3.1,3.5]],[[s*1.9,2.6,-4.5],[s*17,3.62,3.2],[s*17,3.62,5.6],[s*1.9,2.6,3.5]],WING);
    B.box(s*17.05,3.62,4.7,0.16,1.7,1.4,C);
    const x=s*5.6;part(x,1.05,-3.8,1.9,1.9,4.6,L.eng);B.box(x,1.2,-6.12,1.6,1.6,0.06,DARK);part(x,1.45,-0.9,1.1,1.1,1.6,0x8a9098);B.box(x,2.9,-3,0.35,0.55,3.6,WING);}
  // lights: red on the left wingtip, green on the right, white on the tail, red beacons top and bottom, landing lights
  G.box(-17.1,3.8,4.2,0.28,0.28,0.28,0xff3030);G.box(17.1,3.8,4.2,0.28,0.28,0.28,0x30ff60);G.box(0,5.1,19.05,0.25,0.25,0.12,0xffffff);
  G.box(0,6.2,-2,0.3,0.18,0.3,0xff3030);G.box(0,2.02,-2,0.3,0.16,0.3,0xff3030);for(const s of [-1,1])G.box(s*3,2.68,-4.3,0.4,0.2,0.1,0xffffff);
  return [B.build(),G.build()];}
function gearGeo(){const B=new GB(),M=0xd8dbe0,T=0x1d1f24;
  B.box(0,0.5,-15,0.22,1.9,0.22,M);B.box(0,0,-15,0.9,0.76,0.76,T);
  for(const s of [-1,1]){B.box(s*2.6,0.6,1.2,0.32,2,0.32,M);B.box(s*2.6,0,1.2,1.2,1.05,1.9,T);}
  return B.build();}
const planeMat=new THREE.MeshLambertMaterial({vertexColors:true});
const PLANE_MESH=PLANE_LIV.map(L=>{const [b,g]=planeGeo(L),mb=new THREE.InstancedMesh(b,planeMat,PLN.max),mg=new THREE.InstancedMesh(g,glowMat,PLN.max);
  for(const m of [mb,mg]){m.frustumCulled=false;m.count=0;scene.add(m);}mb.castShadow=true;mb.receiveShadow=true;return [mb,mg];});
const GEAR_MESH=new THREE.InstancedMesh(gearGeo(),planeMat,PLN.max*PLANE_LIV.length);GEAR_MESH.frustumCulled=false;GEAR_MESH.count=0;GEAR_MESH.castShadow=true;scene.add(GEAR_MESH);
// parked planes are solid (their fuselage you can walk under, their engines you can't); see STRUCTS (js/pier.js)
const PLANE_STRUCT={raised:[],boxes:[],lamps:[],built:true,near:(x,z)=>x>AIR_X-60&&x<AIR_X+AIR_UE+60&&Math.abs(z-AIR_Z)<AIR_VE+60||REG_AIR.some(A=>{const [tx,tz]=A.TI(x,z);return tx>420&&tx<1020&&tz>3620&&tz<5180;})};  // (every airport)
STRUCTS.push(PLANE_STRUCT);

/* ground paths */
// corner points [u, v] -> points every metre or two, each corner rounded off with radius rad; s = distance along
function planePath(pts,rad=25){const o=[pts[0]];
  for(let i=1;i<pts.length;i++){const P1=pts[i];if(i===pts.length-1){o.push(P1);break;}
    const P0=pts[i-1],P2=pts[i+1],ax=P1[0]-P0[0],az=P1[1]-P0[1],la=Math.hypot(ax,az),bx=P2[0]-P1[0],bz=P2[1]-P1[1],lb=Math.hypot(bx,bz);
    const th=Math.acos(clamp((ax*bx+az*bz)/(la*lb||1),-1,1));if(th<0.02||!la||!lb){o.push(P1);continue;}
    const t=Math.min(rad*Math.tan(th/2),la*0.5,lb*0.5),S=[P1[0]-ax/la*t,P1[1]-az/la*t],E=[P1[0]+bx/lb*t,P1[1]+bz/lb*t],n=Math.max(3,Math.ceil(th*t/1.2));
    for(let j=0;j<=n;j++){const q=j/n,a=(1-q)*(1-q),b=2*q*(1-q),c=q*q;o.push([a*S[0]+b*P1[0]+c*E[0],a*S[1]+b*P1[1]+c*E[1]]);}}
  const p=[o[0]],s=[0];for(let i=1;i<o.length;i++){const l=Math.hypot(o[i][0]-p[p.length-1][0],o[i][1]-p[p.length-1][1]);if(l>0.05){p.push(o[i]);s.push(s[s.length-1]+l);}}
  return {p,s,len:s[s.length-1]};}
// [u, v, heading] at distance d along a path
function planePathAt(P,d){const {p,s}=P;d=clamp(d,0,P.len);let lo=0,hi=s.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(s[m]<=d)lo=m;else hi=m;}
  const a=p[lo],b=p[hi],q=(d-s[lo])/((s[hi]-s[lo])||1),du=b[0]-a[0],dv=b[1]-a[1];return [a[0]+du*q,a[1]+dv*q,Math.atan2(-du,-dv)];}
// how far along a path is the point nearest (u, v)
function planePathNear(P,u,v){let best=1e9,bd=0;
  for(let i=0;i<P.p.length-1;i++){const a=P.p[i],b=P.p[i+1],du=b[0]-a[0],dv=b[1]-a[1],l2=du*du+dv*dv||1,t=clamp(((u-a[0])*du+(v-a[1])*dv)/l2,0,1),e=Math.hypot(a[0]+du*t-u,a[1]+dv*t-v);
    if(e<best){best=e;bd=P.s[i]+(P.s[i+1]-P.s[i])*t;}}
  return bd;}
const RWY_HOLD=[2168.5,-310];  // where departures wait for 27R
// an arrival's path: the rollout on 27L, the high-speed exit at u 1100, west along the south taxiway, up the spine,
// into the gate's lane and onto its stand; it waits on the taxiway, before turning up the spine, until the lane is
// free (so waiting arrivals never block the spine)
// (a shuttle turns off the taxiway at once and crosses the apron to its lane, holding on the apron, so it never queues
// behind planes waiting for the other lanes)
function arrivalPath(G){const P=planePath(G.direct?[[PLN.td,400],[1152,400],[892,250],[892,G.lane],[G.u,G.lane],[G.u,G.cv]]:[[PLN.td,400],[1152,400],[892,250],[PLN.tx,250],[PLN.tx,G.lane],[G.u,G.lane],[G.u,G.cv]]);
  P.fastEnd=planePathNear(P,1152,400);P.end='gate';
  P.holds=[{d:G.direct?planePathNear(P,892,G.lane+45):planePathNear(P,PLN.tx+95,250),ok:q=>(LANE_LOCK.get(G.lane)===null||LANE_LOCK.get(G.lane)===q)&&(G.plane===null||G.plane===q),pass:q=>{LANE_LOCK.set(G.lane,q);G.plane=q;}}];return P;}
// a departure: pushed back out of its stand into the lane (tail toward the terminal), then out along the lane, north
// up the spine to the north taxiway, east to the end of 27R, the holding point, and onto the runway; the shuttles
// (mid) are lighter and take off from the middle (RWY_MID), and go first when one is waiting there
function pushPath(G){const ue=Math.max(G.u-35,342);return planePath([[G.u,G.cv],[G.u,G.lane],[ue,G.lane]],18);}
function departurePath(G,ue,mid){const ru=mid?RWY_MID:RWY_HOLD[0],P=planePath([[ue,G.lane],[PLN.tx,G.lane],[PLN.tx,-250],[ru,-250],[ru,-400],[ru-(mid?40:88.5),-400]]);P.end='roll';P.rd=[-1,0];
  const hd=planePathNear(P,ru,RWY_HOLD[1]);
  P.holds=[{d:planePathNear(P,PLN.tx-55,G.lane),ok:q=>spineClear(G.lane,q),pass:q=>{if(LANE_LOCK.get(G.lane)===q)LANE_LOCK.set(G.lane,null);}},
    {d:hd,ok:q=>{if(mid&&q.d>hd-150)q.rwWait=true;return (RWY_LOCK===null||RWY_LOCK===q)&&(mid||!PLANES.some(o=>o.rwWait));},pass:q=>{RWY_LOCK=q;q.rwWait=false;}}];return P;}
// is the spine near where a lane joins it free of moving planes (planes waiting at a hold don't count)?
const spineClear=(lane,q)=>!PLANES.some(o=>o!==q&&o.gr&&o.v>0.3&&Math.abs(o.pu-PLN.tx)<30&&Math.abs(o.pv-lane)<70);

/* the planes */
function newPlane(L,ph,pu,pv,h){const q={id:planeId++,L,ph,pu,pv,h,y:0,pitch:0,roll:0,v:0,d:0,P:null,rev:false,gr:false,gear:true,G:null,t:0,hold:0,legs:0};PLANES.push(q);return q;}
function initPlanes(){
  const r=rng(31337);
  // most gates have a plane, leaving at different times
  initShuttles();  // (js/flights.js)
  for(const G of AIR_GATES)if(!G.shuttle&&!G.plane&&r()<0.75){const q=newPlane(r()*3|0,'gate',G.u,G.cv,G.h);q.G=G;G.plane=q;q.t=15+r()*420;}
  // planes parked out on the remote stands, at the cargo terminal and outside a hangar (these stay put)
  for(const s of [-1,1])[700,760,820,880,940].forEach(u=>{if(r()<0.6)newPlane(r()*3|0,'parked',u,s*59,s<0?Math.PI:0);});
  for(const u of [1110,1190,1270,1350])if(r()<0.8)newPlane(3,'parked',u,-125,Math.PI);
  newPlane(r()*3|0,'parked',1320,135,0);
}
// what's in front of a plane moving on the ground (or behind it, being pushed back): another plane, you, your car
function planeBlocked(q){const mh=q.h+(q.rev?Math.PI:0),mx=-Math.sin(mh),mz=-Math.cos(mh);
  const look=(du,dv,R,W)=>{const dist=Math.hypot(du,dv);if(dist>R||dist<0.5)return false;return (du*mx+dv*mz)/dist>0.7&&Math.abs(du*mz-dv*mx)<W;};
  for(const o of PLANES){if(o===q||!o.gr&&o.ph!=='roll')continue;if(look(o.pu-q.pu,o.pv-q.pv,72,28)){if(o.blk===q&&o.id<q.id)continue;return o;}}  // (two waiting for each other: the older one goes)
  // you (on the ground, not up in a jet bridge or on the airstairs), unless it stops at its stand before it reaches you
  // (past its nose, or beside the nose, ahead of the wings and engines)
  const P=player.car?player.car.obj.position:player,du=P.x-AIR_X-q.pu,dv=P.z-AIR_Z-q.pv,ah=du*mx+dv*mz-(q.P.len-q.d);
  if(!player.plane&&Math.abs(P.y||0)<2&&look(du,dv,45,player.car?22:20)&&!(q.P.end==='gate'&&(ah>21||ah>8&&Math.abs(du*mz-dv*mx)>3)))return 'you';
  return null;}
const _pd=new THREE.Object3D();
// each frame: the planes move as far as the game clock has gone (so they keep time with the shuttles' timetable when
// you hold T or sleep), in steps of at most 0.1 s, then they're drawn
function updatePlanes(){
  if(!PLANES.length)initPlanes();
  const now=sailNow();let dc=now-FLAST;if(dc<0)dc=dc<-1?dc+1440:0;  // (past midnight, or a jump; not a rounding hair)
  const n=Math.ceil(Math.min(dc,900)/0.1);FLAST=now;
  for(let i=0;i<n;i++){FCLK+=dc/n;planeStep(Math.min(dc,900)/n);}
  drawPlanes();}
function planeStep(dt){
  // a new arrival every 40-70 s, to a free gate, once the approach is clear
  nextArrival-=dt;
  if(nextArrival<=0){const free=AIR_GATES.filter(G=>!G.plane&&!G.shuttle);
    if(free.length&&!PLANES.some(o=>o.ph==='app'&&o.pu>PLN.td+2200)&&!PLANES.some(o=>Math.abs(shuttleTd(o)-55)<40)){const G=pick(free,R0),q=newPlane(R0()*3|0,'app',PLN.td+3800,400,Math.PI/2);
      q.G=G;G.plane=q;q.v=PLN.app;q.rw=RW_PC;q.ax=3800;q.y=3800*PLN.glide;q.pitch=0.05;}
    nextArrival=40+R0()*30;}
  for(const q of PLANES){const G=q.G;q.gr=q.ph==='push'||q.ph==='taxi';
    if(q.ph==='gate'&&q.shuttle)shuttleGate(q,dt);
    else if(q.ph==='gate'){q.t-=dt;if(q.t<=0&&LANE_LOCK.get(G.lane)===null){LANE_LOCK.set(G.lane,q);q.ph='push';q.P=pushPath(G);q.d=0;q.v=0;q.rev=true;q.hold=0;}}
    else if(q.ph==='app'){  // down the glide path to the runway (q.rw), the flare, touchdown
      const {d:[du,dv],td}=q.rw;q.v=Math.max(66,q.v-dt*0.3);q.ax-=q.v*dt;const x=q.ax;
      q.pu=td[0]-du*x;q.pv=td[1]-dv*x;q.h=Math.atan2(-du,-dv);q.roll*=Math.exp(-dt*2);
      q.y=x>130?x*PLN.glide:6.8*Math.pow(Math.max(0,x)/130,2);q.pitch=x>130?0.05:0.05+0.06*(1-x/130);
      if(x<=0){q.ph='taxi';q.P=q.shuttle&&q.dest!=='PC'?regArrivalPath(q):arrivalPath(G);q.d=0;q.hold=0;q.rev=false;q.y=0;}}
    else if(q.ph==='roll'){  // the take-off run: faster and faster, then lift the nose and climb away
      const vr=q.shuttle?64:PLN.vr;q.v+=dt*(q.v<vr?(q.shuttle?3.8:2.4):1.5);q.pu+=q.rd[0]*q.v*dt;q.pv+=q.rd[1]*q.v*dt;
      if(q.v>=vr){q.pitch=Math.min(0.14,q.pitch+dt*0.06);q.y+=q.v*dt*Math.max(0,Math.sin(q.pitch)-0.03);}
      if(q.y>15){if(q.shuttle)startFlight(q);else q.ph='climb';}}  // (a shuttle flies on to the other end of its route: js/flights.js)
    else if(q.ph==='fly')flyStep(q,dt);
    else if(q.ph==='climb'){q.v=Math.min(88,q.v+dt*1.2);q.pu-=q.v*dt;q.y+=q.v*dt*PLN.climb;q.pitch=Math.max(0.12,q.pitch-dt*0.02);
      if(q.y>40)q.gear=false;if(RWY_LOCK===q&&q.y>20)RWY_LOCK=null;if(q.pu<-3200)q.gone=true;}
    else if(q.gr){  // on the ground, along a path: pushback, taxiing, the rollout after landing
      const P=q.P;let vmax=q.rev?(q.shuttle?2.4:PLN.push):(q.shuttle?13:PLN.taxi);
      if(P.fastEnd&&q.d<P.fastEnd)vmax=Math.sqrt(16*16+2*2.6*(P.fastEnd-q.d));  // (still braking on the runway)
      else if(!q.rev){const [,,h1]=planePathAt(P,q.d),[,,h2]=planePathAt(P,q.d+28);if(Math.abs(wrapA(h2-h1))>0.25)vmax=PLN.turn;}
      let stop=P.len;const H=P.holds&&P.holds[q.hold];
      if(H&&q.d<=H.d+0.5){if(H.ok(q)&&q.d>H.d-40&&!q.blk){H.pass(q);q.hold++;}else stop=Math.min(stop,H.d);}  // (not while queued behind another plane: it may be waiting for the same thing)
      q.blk=(P.fastEnd&&q.d<P.fastEnd)?null:planeBlocked(q);if(q.blk)vmax=0;
      vmax=Math.min(vmax,Math.sqrt(2*1.2*Math.max(0,stop-q.d)));
      q.v=q.v<vmax?Math.min(vmax,q.v+dt*(q.rev?0.5:1)):Math.max(vmax,q.v-dt*(q.v>20?2.6:3));
      q.d+=q.v*dt;q.pitch*=Math.exp(-dt*3);
      const [u,v,h]=planePathAt(P,q.d);q.pu=u;q.pv=v;q.h=h+(q.rev?Math.PI:0);
      if(q.d>=P.len-0.05&&q.v<0.2){
        if(q.rev){q.rev=false;q.ph='taxi';if(q.shuttle)shuttlePushed(q);q.P=q.shuttle&&q.at!=='PC'?regDeparturePath(q):departurePath(G,u,q.shuttle);q.d=0;q.hold=0;}
        else if(P.end==='roll'){q.ph='roll';q.v=0;q.rd=P.rd;q.legs++;if(q.shuttle)shuttleRoll(q);else G.plane=null;}  // (lined up: off it goes, and its gate is free)
        else{q.ph='gate';q.t=240+R0()*300;if(G&&LANE_LOCK.get(G.lane)===q)LANE_LOCK.set(G.lane,null);if(q.shuttle)shuttleParked(q);}}}  // (parked at its gate)
  }
  if(PLANES.some(q=>q.gone))PLANES=PLANES.filter(q=>!q.gone);
}
function drawPlanes(){
  // draw them, and the parked ones are solid
  const n=PLANE_LIV.map(()=>0),ng2=PLANE_LIV.map(()=>0);let ng=0;PLANE_STRUCT.boxes.length=0;
  for(const q of PLANES){const x=AIR_X+q.pu,z=AIR_Z+q.pv,M=PLANE_MESH[q.L];
    if(Math.hypot(x-camera.position.x,z-camera.position.z)>3000||n[q.L]>=PLN.max)continue;
    _pd.position.set(x,q.y+(q.y<0.5?AY.pave:0),z);_pd.rotation.set(q.pitch,q.h,q.roll,'YXZ');_pd.updateMatrix();
    const rid=player.plane&&player.plane.q===q,inside=rid&&player.plane.view==='in';
    M[0].setMatrixAt(n[q.L],_pd.matrix);n[q.L]++;if(!inside)M[1].setMatrixAt(ng2[q.L]++,_pd.matrix);
    if(rid){const C=cabinMesh();C.matrix.copy(_pd.matrix);C.matrixWorldNeedsUpdate=true;C.visible=inside;}
    if(q.gear)GEAR_MESH.setMatrixAt(ng++,_pd.matrix);
    if(q.ph==='gate'||q.ph==='parked'){const ax=Math.abs(Math.sin(q.h))<0.5,b=(cu,cv,hu,hv,top,bot)=>{const [du,dv]=ax?[cu,cv]:[cv,cu],[eu,ev]=ax?[hu,hv]:[hv,hu];PLANE_STRUCT.boxes.push([x+du-eu,z+dv-ev,x+du+eu,z+dv+ev,top,bot]);};
      const f=ax?-Math.cos(q.h):-Math.sin(q.h);  // which way the nose points along its axis
      b(0,0,2,19,6.5,2.2);b(0,f*12,0.6,0.6,2.4,0);for(const s of [-1,1])b(s*5.6,f*3.8,1,2.4,3,0.9);b(0,f*-1.2,17,4,3.9,2.5);}}
  if(cabin&&!player.plane)cabin.visible=false;
  PLANE_MESH.forEach(([mb,mg],i)=>{mb.count=n[i];mg.count=ng2[i];mb.instanceMatrix.needsUpdate=mg.instanceMatrix.needsUpdate=true;});
  GEAR_MESH.count=ng;GEAR_MESH.instanceMatrix.needsUpdate=true;
}
// their lights at night: navigation lights, a flashing beacon, strobes and landing lights when they're flying
function planeHalos(halo,on){const t=performance.now()/1000;
  for(const q of PLANES){const x=AIR_X+q.pu,z=AIR_Z+q.pv;if(Math.hypot(x-camera.position.x,z-camera.position.z)>2500)continue;
    const s=Math.sin(q.h),c=Math.cos(q.h),sp=Math.sin(q.pitch),P=(lx,ly,lz)=>[x+lx*c+lz*s,q.y+(q.y<0.5?AY.pave:0)+ly-lz*sp,z-lx*s+lz*c];
    const lit=q.ph!=='parked',fly=q.ph==='app'||q.ph==='roll'||q.ph==='climb';
    halo(...P(-17.1,3.8,4.2),1.2,0.9*on,0.1*on,0.08*on);halo(...P(17.1,3.8,4.2),1.2,0.1*on,0.9*on,0.2*on);halo(...P(0,5.1,19.1),1,0.8*on,0.8*on,0.8*on);
    if(lit&&(t+q.id*0.37)%1.3<0.15){halo(...P(0,6.4,-2),2,on,0.12*on,0.08*on);halo(...P(0,1.9,-2),2,on,0.12*on,0.08*on);}
    if(fly&&(t+q.id*0.21)%1.1<0.08)for(const e of [-1,1])halo(...P(e*17.1,3.8,4.6),3,on,on,on);
    if(fly||q.ph==='taxi'&&q.v>1)for(const e of [-1,1])halo(...P(e*3,2.75,-4.4),fly?6:3,on,0.95*on,0.85*on);}}
// on the minimap: little white planes
function planesOnMap(F){mg.fillStyle='#ffffff';
  for(const q of PLANES){const x=AIR_X+q.pu,z=AIR_Z+q.pv;if(Math.abs(x-F.x)>240||Math.abs(z-F.z)>240)continue;
    mg.save();mg.translate(x,z);mg.rotate(-q.h);mg.beginPath();mg.moveTo(0,-19);mg.lineTo(2,-6);mg.lineTo(17,4);mg.lineTo(17,7);mg.lineTo(2,3);mg.lineTo(1.5,14);mg.lineTo(6,19);mg.lineTo(-6,19);mg.lineTo(-1.5,14);mg.lineTo(-2,3);mg.lineTo(-17,7);mg.lineTo(-17,4);mg.lineTo(-2,-6);mg.closePath();mg.fill();mg.restore();}}
// their sound: a deep roar and a thin whine (filtered noise), from the loudest plane near you: full power on the
// take-off run and climbing, less landing, a little taxiing; muffled inside the terminal
let planeSnd=null;
function updatePlaneSound(){
  if(!actx)return;
  if(!planeSnd){const mk=(type,f,q,rate)=>{const s=actx.createBufferSource(),fl=actx.createBiquadFilter(),g=actx.createGain();s.buffer=noiseBuf;s.loop=true;s.playbackRate.value=rate;
      fl.type=type;fl.frequency.value=f;fl.Q.value=q;g.gain.value=0;s.connect(fl);fl.connect(g);g.connect(master);s.start();return {g,fl};};
    planeSnd={roar:mk('lowpass',500,0.7,0.5),whine:mk('bandpass',2600,6,1)};}
  const L=camera.position,inT=!player.car&&airIndoor(player.x,player.z);let loud=0;
  for(const q of PLANES){const pw=q.ph==='roll'||q.ph==='climb'?1:q.ph==='app'?0.55:q.gr&&q.v>0.3?0.22:0;if(!pw)continue;
    const d=Math.hypot(L.x-AIR_X-q.pu,(L.y-q.y)*0.8,L.z-AIR_Z-q.pv);loud=Math.max(loud,pw/(1+(d/70)**2));}
  if(inT)loud*=0.45;
  if(player.plane){const q=player.plane.q,pw=q.ph==='roll'?1:q.ph==='fly'||q.ph==='app'?0.6:q.gr&&q.v>0.3?0.3:0.12;loud=(0.15+0.3*pw)*(player.plane.view==='in'?1:1.6);}  // (aboard: a steady hum, louder on take-off)
  const t=actx.currentTime,on=playing()?1:0;
  planeSnd.roar.g.gain.setTargetAtTime(on*loud*0.9,t,0.2);planeSnd.roar.fl.frequency.setTargetAtTime((inT||player.plane&&player.plane.view==='in'?220:320)+loud*700,t,0.3);
  planeSnd.whine.g.gain.setTargetAtTime(on*loud*(inT?0.04:0.22),t,0.2);
}

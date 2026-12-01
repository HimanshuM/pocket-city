/* ---------- flights between Pocket City and Port Amber ---------- */
// Two Amber Wings shuttles (flights AW101 and AW102) fly back and forth between the cities. At Pocket City they use
// gates B1 and B2 (jet bridges) and the big airport's taxiways, runways and locks like every other plane
// (js/planes.js); at Port Amber they use its two stands (PA_ST), where you walk out to the airstairs. In the air a
// shuttle follows a route (routePA, routePC: corners in airport coordinates, rounded off with a wide radius), climbing
// to cruise and coming down onto the other city's glide path (`app`), banking into the turns.
// You buy a ticket at a check-in desk (nearCheckIn, buyFlight: player.flight = {q, dep, fno, from, to}, for the next
// departure on the timetable below), board at its gate while it's boarding (boardablePlane, at the jet bridge's door or the airstairs) and sit
// at a window (player.plane, the cabin: cabinGeo); the mouse looks round, V shows the plane from outside. When it's
// parked at the other end, E gets you off; a ticket is good for one flight, so if you stay aboard the crew see you off.
const RW_PA={d:[0,1],td:[-200,5370]};               // Port Amber's runway 18 (in airport coordinates: x - AIR_X, z - AIR_Z)
const PA_ST=[4180,4220].map(z=>z+1400),PA_SU=59;    // its stands (the plane's middle, facing east to the terminal)
const PLANE_SILL=3.5;                               // a plane's floor at its front door (the jet bridge cab's floor)
let PA_LOCK=null;                                    // Port Amber's taxiway: one shuttle moving on it at a time
const PA_STAND=[null,null];                          // which shuttle has each of its stands (or is on its way to it)
// The timetable: from each city a flight every 3 game hours, on the hour (00:00, 03:00 ... 21:00), its number fixed by
// its time: from Pocket City AW101 (00:00), AW103 (03:00) ... AW115 (21:00); from Port Amber AW102 ... AW116. Even
// numbers of the day's slot use gate B1 / stand 1, odd ones B2 / stand 2. Seven shuttles fly it (six would just
// do, with no time to spare). When a shuttle pushes
// back, it's given its next departure from the city it's flying to (q.dep: the first slot it can make that no other
// shuttle has); if it gets in late, it leaves late (q.go), a few minutes after it parks. The times are on the flight
// clock FCLK: game minutes, counting on past midnight (FCLK % 1440 is the time of day); the planes move as far as it
// goes each frame (updatePlanes), so they keep time when you hold T or sleep.
const SLOT=180,TURN=45,TURN_MIN=25;  // (a turn-round as planned, and the quickest one when it's late)
const TAXI_OUT={PC:230,PA:190},LEG={PA:240,PC:280},TAXI_IN={PC:100,PA:90};  // roughly: push back to take-off, take-off to parked, touchdown to parked
let FCLK=0,FLAST=0;
const other=c=>c==='PC'?'PA':'PC';
const slotK=dep=>((Math.round(dep/SLOT)%8)+8)%8;
const flightNo=(at,dep)=>'AW'+((at==='PC'?101:102)+2*slotK(dep));
const gateFor=(at,dep)=>at==='PA'?'gate '+(1+slotK(dep)%2):'gate B'+(1+slotK(dep)%2);
const flightName=q=>q.ph==='gate'?flightNo(q.at,q.dep):q.fno,cityName=c=>c==='PA'?'Port Amber':'Pocket City';
const gateName=(q,at)=>(at||q.at)==='PA'?'gate '+(q.S+1):'gate '+q.G.name;
// the first departure from `at` at or after t that no other shuttle has
function nextSlot(at,t,q){let s=Math.ceil(t/SLOT)*SLOT;while(PLANES.some(o=>o!==q&&o.shuttle&&o.dest===at&&o.dep===s))s+=SLOT;return s;}
// when a shuttle should be parked at q.dest (roughly), and when it touches down at Pocket City (seconds from now, or
// a long way off): random arrivals keep clear of it
function shuttleEta(q){
  if(q.ph==='gate')return FCLK;if(q.ph==='app')return FCLK+q.ax/69+TAXI_IN[q.dest];
  if(q.ph==='fly')return FCLK+(q.R.len-q.d)/80+q.R.axEnd/69+TAXI_IN[q.dest];
  if(q.ph==='taxi'&&q.P.end==='gate')return FCLK+(q.P.len-q.d)/9+5;
  if(q.ph==='roll')return FCLK+LEG[q.dest];
  return Math.max(q.eta,FCLK+(q.ph==='taxi'?(q.P.len-q.d)/10+10:TAXI_OUT[other(q.dest)])+LEG[q.dest]);}
const shuttleTd=q=>!q.shuttle||q.dest!=='PC'?1e9:q.ph==='fly'?(q.R.len-q.d)/80+q.R.axEnd/69:q.ph==='app'?q.ax/69:1e9;
// when it'll actually go, and whether that's late
const shuttleGo=q=>q.ph==='gate'?q.go:Math.max(q.dep,shuttleEta(q)+TURN_MIN);
function shuttleGateFor(q){const k=slotK(q.dep)%2;q.S=k;q.G=AIR_GATES.find(g=>g.name==='B'+(1+k));}
// at the start: two shuttles at each city's gates (the next two departures), one landing at each, one further out
function initShuttles(){
  FCLK=FLAST=sailNow();const s0=Math.ceil((FCLK+60)/SLOT)*SLOT;
  const park=(sid,at,dep)=>{const k=slotK(dep)%2,G=AIR_GATES.find(g=>g.name==='B'+(1+k));
    const q=at==='PC'?newPlane(1,'gate',G.u,G.cv,G.h):newPlane(1,'gate',PA_SU,PA_ST[k],-Math.PI/2);
    Object.assign(q,{shuttle:true,sid,at,dest:at,dep,go:dep,G,S:k});if(at==='PC')G.plane=q;else PA_STAND[k]=q;};
  park(0,'PC',s0);park(1,'PC',s0+SLOT);park(2,'PA',s0);park(3,'PA',s0+SLOT);
  for(const [sid,to,x] of [[4,'PC',3800],[5,'PA',3800],[6,'PC',9000]]){const rw=to==='PC'?RW_PC:RW_PA;
    const q=newPlane(1,'app',rw.td[0]-rw.d[0]*x,rw.td[1]-rw.d[1]*x,Math.atan2(-rw.d[0],-rw.d[1]));
    Object.assign(q,{shuttle:true,sid,at:null,dest:to,rw,ax:x,v:PLN.app,y:x*PLN.glide,pitch:0.05,gear:true,fno:flightNo(other(to),s0-2*SLOT)});
    q.dep=nextSlot(to,FCLK+x/69+TAXI_IN[to]+TURN,q);q.eta=FCLK;shuttleGateFor(q);}}

/* on the ground at Port Amber */
// One runway, used one way: planes land heading south and take off heading south too. Arrivals leave at the exit
// (z 4780) and come north up the south half of the taxiway; departures go north up its north half to the runway's
// north end, so the two never meet on it. Only the apron is shared (PA_LOCK), and the stands (PA_STAND).
// landing: the rollout on 18, off at the exit, north up the taxiway, holding before the apron (letting a shuttle that's
// about to leave go first), onto the stand
function paArrivalPath(q){const pv=PA_ST[q.S],P=planePath([[-200,5370],[-200,6180],[-100,6180],[-100,pv],[PA_SU,pv]]);
  P.fastEnd=planePathNear(P,-200,6120);P.end='gate';
  P.holds=[{d:planePathNear(P,-100,5720),ok:o=>(PA_LOCK===o||PA_LOCK===null&&!PLANES.some(w=>w.shuttle&&w.ph==='gate'&&w.at==='PA'&&w.dest==='PA'&&w.go-FCLK<40))&&(PA_STAND[o.S]===null||PA_STAND[o.S]===o),
    pass:o=>{PA_LOCK=o;PA_STAND[o.S]=o;}}];return P;}
// pushed back off the stand, tail swinging south, so it ends up facing north
const paPushPath=q=>{const pv=PA_ST[q.S];return planePath([[PA_SU,pv],[5,pv],[5,pv+30]],18);};
// then north across the apron onto the taxiway (letting go of the apron), north to the runway's north end and onto
// it facing south, waiting while a shuttle is on its final approach or still rolling out
function paDeparturePath(q){const pv=PA_ST[q.S],P=planePath([[5,pv+30],[5,5550],[-100,5550],[-100,5160],[-200,5160],[-200,5230]]);P.end='roll';P.rd=[0,1];
  P.holds=[{d:planePathNear(P,-100,5500),ok:()=>true,pass:o=>{if(PA_LOCK===o)PA_LOCK=null;}},
    {d:planePathNear(P,-100,5230),ok:o=>!PLANES.some(w=>w!==o&&w.shuttle&&w.dest==='PA'&&(w.ph==='app'||w.ph==='fly'&&w.R.len-w.d<1500||w.ph==='taxi'&&w.P.end==='gate'&&w.d<w.P.fastEnd+40)),pass:()=>{}}];return P;}

/* the shuttle's turn-round */
// at the gate until it's time to go (q.go), then pushed back (once its lane or Port Amber's taxiway is free); its
// next departure, from the other city, is planned now
function shuttleGate(q,dt){q.t=q.go-FCLK;if(q.t>0)return;
  if(q.at==='PC'?LANE_LOCK.get(q.G.lane)!==null:PA_LOCK!==null)return;
  const P=player.plane;if(P&&P.q===q&&P.done)leavePlane('The crew saw you off the plane: a ticket is good for one flight');  // (still aboard after arriving)
  const f=player.flight;if(f&&f.q===q.id&&f.dep===q.dep&&!(P&&P.q===q)){player.flight=null;toast('Flight '+f.fno+' to '+cityName(f.to)+' has left without you');}
  q.fno=flightNo(q.at,q.dep);q.dest=other(q.at);
  q.eta=FCLK+TAXI_OUT[q.at]+LEG[q.dest];q.dep=nextSlot(q.dest,q.eta+TURN,q);
  q.ph='push';q.d=0;q.v=0;q.rev=true;q.hold=0;
  if(q.at==='PC'){LANE_LOCK.set(q.G.lane,q);q.P=pushPath(q.G);}else{PA_LOCK=q;q.P=paPushPath(q);}}
// off its stand: the gate is free for the next one
function shuttlePushed(q){if(q.at==='PC'){if(q.G.plane===q)q.G.plane=null;}else if(PA_STAND[q.S]===q)PA_STAND[q.S]=null;}
// taking off: its gate at the other end
function shuttleRoll(q){q.at=null;if(PA_LOCK===q)PA_LOCK=null;shuttleGateFor(q);}
function shuttleParked(q){q.at=q.dest;q.go=Math.max(q.dep,FCLK+TURN_MIN);q.t=q.go-FCLK;if(PA_LOCK===q)PA_LOCK=null;
  if(player.plane&&player.plane.q===q){player.flight=null;player.plane.done=true;toast('Welcome to '+cityName(q.at)+'! Press E to get off');}}

/* in the air */
// to Port Amber: on west from 27R, a left turn south, over the city and out across the sea on a long straight final
const routePA=q=>Object.assign(planePath([[q.pu,q.pv],[-200,-400],[-200,1520]],600),{axEnd:3850});
// to Pocket City: south off 18, a left turn east over Port Amber, north-east across the sea and over the eastern
// suburbs, round west onto 27L
const routePC=q=>Object.assign(planePath([[q.pu,q.pv],[-200,6700],[900,6700],[4300,1500],[4300,400],[3380,400]],700),{axEnd:1500});
function startFlight(q){q.ph='fly';q.R=q.dest==='PA'?routePA(q):routePC(q);q.d=0;q.y0=q.y;q.R.yEnd=q.R.axEnd*PLN.glide;}
// height along the route: climbing, cruising at 320 m, then down to meet the glide path where the route ends
const flyAlt=(q,s)=>Math.min(q.y0+s*PLN.climb,320,q.R.yEnd+(q.R.len-s)*0.055);
function flyStep(q,dt){const R=q.R,L=R.len,tv=q.d>L-1800?PLN.app:86;
  q.v+=clamp(tv-q.v,-dt*1.2,dt*1.5);q.d+=q.v*dt;
  const [u,v,h]=planePathAt(R,q.d),om=wrapA(h-q.h)/Math.max(dt,1e-3);q.pu=u;q.pv=v;q.h=h;
  q.roll+=(clamp(Math.atan(q.v*om/9.8),-0.45,0.45)-q.roll)*(1-Math.exp(-dt*1.5));  // (banking into turns)
  q.y=flyAlt(q,q.d);q.pitch+=(Math.atan((flyAlt(q,q.d+8)-q.y)/8)+0.04-q.pitch)*(1-Math.exp(-dt*1.5));
  if(q.y>40&&q.d<L-3000)q.gear=false;if(q.d>L-3000)q.gear=true;if(RWY_LOCK===q&&q.y>20)RWY_LOCK=null;
  if(q.d>=L){q.ph='app';q.rw=q.dest==='PA'?RW_PA:RW_PC;q.ax=R.axEnd;q.gear=true;}}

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
// where you board: the cab of a shuttle gate's jet bridge (Pocket City), or the airstairs of a stand (Port Amber):
// {q: the shuttle boarding there or null, at}
function boardablePlane(){const p=player;if(p.car||p.plane||p.ship||p.train||p.bus||p.wheel||p.inside||p.deck)return null;
  for(const G of AIR_GATES)if(G.shuttle){const x=AIR_X+G.u-G.d*4.45,z=AIR_Z+G.cv-G.d*14;
    if(Math.hypot(p.x-x,p.z-z)<2.6&&Math.abs(p.y-PLANE_SILL)<1)return {q:PLANES.find(q=>q.shuttle&&q.G===G&&q.ph==='gate'&&q.at==='PC')||null,at:'PC',gate:G.name};}
  for(let i=0;i<2;i++){const z=PA_ST[i]+AIR_Z;
    if(Math.hypot(p.x-873,p.z-(z-10.4))<2.2&&p.y<1||Math.hypot(p.x-873,p.z-(z-2.8))<1.6&&Math.abs(p.y-PLANE_SILL)<1)
      return {q:PLANES.find(q=>q.shuttle&&q.S===i&&q.ph==='gate'&&q.at==='PA')||null,at:'PA',gate:String(i+1)};}
  return null;}
const validFlight=q=>{const f=player.flight;return !!q&&!!f&&f.q===q.id&&f.dep===q.dep&&q.at===f.from&&q.t>12;};
function noFlight(b){const q=b.q;
  toast(!q?'No plane at gate '+b.gate+' right now: check the departures board':q.t<=12?'Boarding has closed for flight '+flightName(q)
    :'You need a ticket for flight '+flightName(q)+' to '+cityName(other(q.at))+': '+(b.at==='PC'?'check-in is downstairs':'the ticket desk is inside'));}
function boardPlane(q){const fno=flightName(q),to=other(q.at);fadeSwap(()=>{const p=player;p.plane={q,view:'in',fno,to};p.vy=0;cam.yaw=LOOK0;cam.pitch=0.05;cabinMesh();carThud(0.05);
  toast('Welcome aboard Amber Wings flight '+fno+' to '+cityName(to)+' · look out of the window with the mouse · V: watch from outside');});}
function planeExit(){const q=player.plane.q;
  if(q.ph!=='gate'){toast(q.ph==='fly'||q.ph==='app'||q.ph==='roll'?'Please stay in your seat: we land in '+cityName(player.plane.to)+' soon':'Please stay in your seat until we reach the gate');return;}
  leavePlane(player.plane.done?'Thank you for flying Amber Wings!':'');}
// off the plane: into the jet bridge's cab (Pocket City) or onto the top of the airstairs (Port Amber)
function leavePlane(msg){const q=player.plane.q;fadeSwap(()=>{const p=player;
  if(q.at==='PA'){p.x=873;p.z=PA_ST[q.S]+AIR_Z-2.8;p.h=0;}else{const G=q.G;p.x=AIR_X+G.u-G.d*4.45;p.z=AIR_Z+G.cv-G.d*14;p.h=Math.atan2(0,G.d);}
  p.y=PLANE_SILL;p.vy=0;p.plane=null;camera.up.set(0,1,0);p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.2;
  if(cabin)cabin.visible=false;if(msg)toast(msg);});}

/* tickets: at Pocket City's check-in islands, or Port Amber's ticket desk */
function nearCheckIn(){const p=player;if(p.car||p.plane||p.inside||p.deck||p.y>1)return null;
  const u=p.x-AIR_X,v=p.z-AIR_Z;
  if(u>211&&u<249&&[-90,-55,55,90].some(iv=>Math.abs(Math.abs(v-iv)-3.8)<1.2))return 'PC';
  if(Math.abs(p.x-921)<5.5&&Math.abs(p.z-4172.6)<1.3)return 'PA';
  return null;}
// the next flight from `at` you can still make (the earliest departure of a shuttle parked there or on its way there)
function nextFlight(at){let best=null;
  for(const q of PLANES)if(q.shuttle&&q.dest===at&&!(q.ph==='gate'&&q.at!==at)){const go=shuttleGo(q);
    if(go-FCLK<(at==='PC'?40:20))continue;
    if(!best||q.dep<best.q.dep)best={q,go,fno:flightNo(at,q.dep),gate:gateFor(at,q.dep)};}
  return best;}
function buyFlight(at){const f=nextFlight(at);if(!f){toast('No more flights right now, sorry: check the departures board');return;}const q=f.q;
  if(player.flight&&player.flight.q===q.id&&player.flight.dep===q.dep){toast('You already have a ticket for flight '+f.fno);return;}
  player.flight={q:q.id,dep:q.dep,fno:f.fno,to:other(at),from:at};carThud(0.03);
  const late=f.go>q.dep+1?' (delayed, about '+clockStr(f.go)+')':'';
  toast('One ticket to '+cityName(other(at))+' · flight '+f.fno+' at '+clockStr(q.dep)+late+' from '+f.gate+' · '
    +(q.ph==='gate'?'boarding now':'boarding when the plane gets in')+' · flights leave every 3 hours, on the hour');}
// the HUD's words for it
function flightMode(){const P=player.plane,q=P.q,st=q.ph==='gate'?(P.done?'arrived at '+gateName(q):'boarding · departs '+clockStr(q.go)+(q.go>q.dep+1?' (delayed)':''))
    :q.ph==='push'?'pushing back':q.ph==='taxi'?(q.P.end==='gate'?'taxiing to '+gateName(q,q.dest):'taxiing to the runway'):q.ph==='roll'?'taking off':q.ph==='app'?'landing':'in the air';
  return 'Flight '+P.fno+' · to '+cityName(P.to)+' · '+st;}
const flightTicket=()=>{const f=player.flight;if(!f)return '';const q=PLANES.find(o=>o.id===f.q),go=q&&q.dep===f.dep?shuttleGo(q):f.dep;
  return ' · ticket: flight '+f.fno+' to '+cityName(f.to)+' at '+clockStr(f.dep)+(go>f.dep+1?' (delayed, '+clockStr(go)+')':'')+', '+gateFor(f.from,f.dep);};

/* departures boards (a canvas, redrawn every couple of seconds while you're near): the shuttle, and a few more */
const BOARDS=[];
function flightBoard(at,x,y,z,ry,w,h){const cv=document.createElement('canvas');cv.width=512;cv.height=Math.round(512*h/w);
  const tex=new THREE.CanvasTexture(cv),m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));
  m.position.set(x,y,z);m.rotation.y=ry;m.visible=false;scene.add(m);BOARDS.push({at,m,cv,tex,t:0});}
flightBoard('PC',AIR_X+249.15,11.5,AIR_Z,-Math.PI/2,24,4.6);flightBoard('PA',920,3.3,4166.42,0,8,2.2);
// a few made-up flights to elsewhere, each at the same times every day (every 6 hours from `t0`)
const MORE=[['PC','NORTHWICK','A3',35,'PA'],['PC','SALT BAY','B6',95,'BL'],['PC','KESTREL ISLES','A7',160,'PA'],['PC','LINDEN','B4',230,'BL'],['PC','HOLLOWAY','A2',300,'PA'],['PA','SAN TERRA','2',130,'AW'],['PA','OLIVE COAST','1',250,'AW']];
// the shuttles' next departures (on time, boarding, closed, or delayed with the new time), then the others
function updateFlightBoards(){const now=FCLK;
  for(const B of BOARDS){const d=Math.hypot(camera.position.x-B.m.position.x,camera.position.z-B.m.position.z);B.m.visible=d<350;if(!B.m.visible||performance.now()/1000<B.t)continue;B.t=performance.now()/1000+2;
    const c=B.cv.getContext('2d'),W=B.cv.width,H=B.cv.height,at=B.at,to=cityName(other(at)).toUpperCase();
    const sh=PLANES.filter(q=>q.shuttle&&q.dest===at&&!(q.ph==='gate'&&q.at!==at)).sort((a,b)=>a.dep-b.dep).slice(0,3);
    const rows=sh.map(q=>{const go=shuttleGo(q),late=go>q.dep+1;
      return [q.dep,flightNo(at,q.dep),to,gateFor(at,q.dep).split(' ')[1],q.ph==='gate'?(q.t>12?'BOARDING':'CLOSED'):late?'EXP '+clockStr(go):'ON TIME'];});
    const more=MORE.filter(m=>m[0]===at).map(([,dest,g,t0,al],i)=>{const t=t0+Math.ceil((now+5-t0)/360)*360;return [t,al+(210+i*23+Math.round(t0/90)),dest,g,''];});
    more.sort((a,b)=>a[0]-b[0]);rows.push(...more.slice(0,6-rows.length));
    rows.sort((a,b)=>a[0]-b[0]);
    c.fillStyle='#14161b';c.fillRect(0,0,W,H);c.fillStyle='#ffd46b';c.font='bold '+Math.round(H*0.13)+'px monospace';c.textBaseline='top';c.fillText('DEPARTURES',W*0.03,H*0.04);
    c.font=Math.round(H*0.1)+'px monospace';
    rows.slice(0,6).forEach((r,i)=>{const y=H*(0.24+i*0.125);c.fillStyle=r[4]==='BOARDING'?'#7dff9a':'#fff1d0';
      c.fillText(clockStr(r[0])+' '+r[1].padEnd(6)+' '+r[2].padEnd(13)+' '+String(r[3]).padEnd(3)+' '+r[4],W*0.03,y);});
    B.tex.needsUpdate=true;}}

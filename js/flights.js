/* ---------- flights between Pocket City and Port Amber ---------- */
// Two Amber Wings shuttles (flights AW101 and AW102) fly back and forth between the cities. At Pocket City they use
// gates B1 and B2 (jet bridges) and the big airport's taxiways, runways and locks like every other plane
// (js/planes.js); at Port Amber they use its two stands (PA_ST), where you walk out to the airstairs. In the air a
// shuttle follows a route (routePA, routePC: corners in airport coordinates, rounded off with a wide radius), climbing
// to cruise and coming down onto the other city's glide path (`app`), banking into the turns.
// You buy a ticket at a check-in desk (nearCheckIn, buyFlight: player.flight = {q, legs}, for that plane's next
// take-off), board at its gate while it's boarding (boardablePlane, at the jet bridge's door or the airstairs) and sit
// at a window (player.plane, the cabin: cabinGeo); the mouse looks round, V shows the plane from outside. When it's
// parked at the other end, E gets you off; a ticket is good for one flight, so if you stay aboard the crew see you off.
const RW_PA={d:[0,1],td:[-200,5370]};               // Port Amber's runway 18 (in airport coordinates: x - AIR_X, z - AIR_Z)
const PA_ST=[4180,4220].map(z=>z+1400),PA_SU=59;    // its stands (the plane's middle, facing east to the terminal)
const PLANE_SILL=3.5;                               // a plane's floor at its front door (the jet bridge cab's floor)
let PA_LOCK=null;                                    // Port Amber's taxiway: one shuttle moving on it at a time
const flightName=q=>'AW'+(101+q.sid),cityName=c=>c==='PA'?'Port Amber':'Pocket City',gateName=(q,at)=>(at||q.at)==='PA'?'gate '+(q.S+1):'gate '+q.G.name;
function initShuttles(){
  const G1=AIR_GATES.find(g=>g.name==='B1'),G2=AIR_GATES.find(g=>g.name==='B2');
  const a=newPlane(1,'gate',G1.u,G1.cv,G1.h);Object.assign(a,{shuttle:true,sid:0,G:G1,S:0,at:'PC',dest:'PA',t:170});G1.plane=a;
  const b=newPlane(1,'gate',PA_SU,PA_ST[1],-Math.PI/2);Object.assign(b,{shuttle:true,sid:1,G:G2,S:1,at:'PA',dest:'PC',t:520});G2.plane=b;}
// a shuttle on its way to `at` (flying there, or rolling out and taxiing in after landing)
const shuttleInbound=(at,ex)=>PLANES.some(o=>o.shuttle&&o!==ex&&o.dest===at&&(o.ph==='fly'||o.ph==='app'||o.ph==='taxi'&&o.P.end==='gate'));

/* on the ground at Port Amber */
// landing: the rollout on 18, off at the exit (z 4780), north up the taxiway, onto the stand (holding for the taxiway)
function paArrivalPath(q){const pv=PA_ST[q.S],P=planePath([[-200,5370],[-200,6180],[-100,6180],[-100,pv],[PA_SU,pv]]);
  P.fastEnd=planePathNear(P,-200,6120);P.end='gate';
  P.holds=[{d:planePathNear(P,-150,6180),ok:o=>PA_LOCK===null||PA_LOCK===o,pass:o=>{PA_LOCK=o;}}];return P;}
// pushed back off the stand, tail swinging north, so it ends up facing south
const paPushPath=q=>{const pv=PA_ST[q.S];return planePath([[PA_SU,pv],[5,pv],[5,pv-30]],18);};
// then south across the apron, down the taxiway to the south end, onto the runway facing north (waiting while the
// other shuttle is landing or still on the runway)
function paDeparturePath(q){const pv=PA_ST[q.S],P=planePath([[5,pv-30],[5,5640],[-100,5640],[-100,6460],[-200,6460],[-200,6390]]);P.end='roll';P.rd=[0,-1];
  P.holds=[{d:planePathNear(P,-100,6400),ok:o=>!PLANES.some(w=>w!==o&&w.shuttle&&w.dest==='PA'&&(w.ph==='fly'||w.ph==='app'||w.ph==='taxi'&&w.P.end==='gate'&&Math.abs(w.pu+200)<32)),pass:()=>{}}];return P;}

/* the shuttle's turn-round */
function shuttleGate(q,dt){q.t-=dt;if(q.t>0)return;
  if(q.at==='PC'?LANE_LOCK.get(q.G.lane)!==null:PA_LOCK!==null||shuttleInbound('PA',q))return;
  if(player.plane&&player.plane.q===q&&player.plane.done)leavePlane('The crew saw you off the plane: a ticket is good for one flight');  // (still aboard after arriving)
  q.dest=q.at==='PC'?'PA':'PC';q.ph='push';q.d=0;q.v=0;q.rev=true;q.hold=0;
  if(q.at==='PC'){LANE_LOCK.set(q.G.lane,q);q.P=pushPath(q.G);}else{PA_LOCK=q;q.P=paPushPath(q);}}
function shuttleRoll(q){q.at=null;if(PA_LOCK===q)PA_LOCK=null;}
function shuttleParked(q){q.at=q.dest;q.t=q.at==='PC'?200:170;if(PA_LOCK===q)PA_LOCK=null;
  const o=PLANES.find(w=>w.shuttle&&w!==q);if(o&&o.at===q.at&&o.ph==='gate')q.t=Math.max(q.t,o.t+420);  // (keep the two shuttles apart, not flying together)
  if(player.plane&&player.plane.q===q){player.flight=null;player.plane.done=true;toast('Welcome to '+cityName(q.at)+'! Press E to get off');}}

/* in the air */
// to Port Amber: on west from 27R, a left turn south, over the city and out across the sea on a long straight final
const routePA=q=>Object.assign(planePath([[q.pu,q.pv],[-200,-400],[-200,1520]],600),{axEnd:3850});
// to Pocket City: north over the sea, east along the coast, north over the eastern suburbs, round west onto 27L
const routePC=q=>Object.assign(planePath([[q.pu,q.pv],[-200,2400],[4800,2400],[4800,400],[3380,400]],700),{axEnd:1500});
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
const validFlight=q=>!!q&&!!player.flight&&player.flight.q===q.id&&player.flight.legs===q.legs&&q.t>12;
function noFlight(b){const q=b.q;
  toast(!q?'No plane at gate '+b.gate+' right now: check the departures board':q.t<=12?'Boarding has closed for flight '+flightName(q)
    :'You need a ticket for flight '+flightName(q)+' to '+cityName(q.dest)+': '+(b.at==='PC'?'check-in is downstairs':'the ticket desk is inside'));}
function boardPlane(q){fadeSwap(()=>{const p=player;p.plane={q,view:'in'};p.vy=0;cam.yaw=LOOK0;cam.pitch=0.05;cabinMesh();carThud(0.05);
  toast('Welcome aboard Amber Wings flight '+flightName(q)+' to '+cityName(q.dest)+' · look out of the window with the mouse · V: watch from outside');});}
function planeExit(){const q=player.plane.q;
  if(q.ph!=='gate'){toast(q.ph==='fly'||q.ph==='app'||q.ph==='roll'?'Please stay in your seat: we land in '+cityName(q.dest)+' soon':'Please stay in your seat until we reach the gate');return;}
  leavePlane(q.at===q.dest?'Thank you for flying Amber Wings!':'');}
// off the plane: into the jet bridge's cab (Pocket City) or onto the top of the airstairs (Port Amber)
function leavePlane(msg){const q=player.plane.q;fadeSwap(()=>{const p=player;
  if(q.at==='PA'){p.x=873;p.z=PA_ST[q.S]+AIR_Z-2.8;p.h=0;}else{const G=q.G;p.x=AIR_X+G.u-G.d*4.45;p.z=AIR_Z+G.cv-G.d*14;p.h=Math.atan2(0,G.d);}
  p.y=PLANE_SILL;p.vy=0;p.plane=null;camera.up.set(0,1,0);p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.2;
  if(cabin)cabin.visible=false;if(msg)toast(msg);});}

/* tickets: at Pocket City's check-in islands, or Port Amber's ticket desk */
function nearCheckIn(){const p=player;if(p.car||p.plane||p.inside||p.deck||p.y>1)return null;
  const u=p.x-AIR_X,v=p.z-AIR_Z;
  if(u>211&&u<249&&[-90,-55,55,90].some(iv=>Math.abs(Math.abs(v-iv)-3.8)<1.2))return 'PC';
  if(Math.hypot(p.x-897,p.z-4172.6)<2.2)return 'PA';
  return null;}
// the next flight from `at`: the shuttle boarding there now, or the one coming next; and the take-off it's for
function nextFlight(at){let best=null;
  for(const q of PLANES){if(!q.shuttle)continue;let legs,wait;
    if(q.ph==='gate'&&q.at===at){if(q.t<=40)continue;legs=q.legs;wait=q.t;}
    else if(q.dest===at&&(q.ph==='fly'||q.ph==='app'||q.ph==='taxi'&&q.P.end==='gate')){legs=q.legs;wait=400;}
    else{legs=q.legs+1;wait=900;}
    if(!best||wait<best.wait)best={q,legs,wait};}
  return best;}
function buyFlight(at){const f=nextFlight(at);if(!f){toast('No flights today, sorry');return;}const q=f.q;
  if(player.flight&&player.flight.q===q.id&&player.flight.legs===f.legs){toast('You already have a ticket for flight '+flightName(q));return;}
  player.flight={q:q.id,legs:f.legs,to:at==='PC'?'PA':'PC',from:at};carThud(0.03);
  toast('One ticket to '+cityName(player.flight.to)+' · flight '+flightName(q)+' from '+gateName(q,at)+' · '+(q.ph==='gate'&&q.at===at?'boarding now, departs about '+clockStr(sailNow()+q.t):'boarding when it gets in'));}
// the HUD's words for it
function flightMode(){const q=player.plane.q,st=q.ph==='gate'?(q.at===q.dest?'arrived at '+gateName(q):'boarding · departs about '+clockStr(sailNow()+q.t))
    :q.ph==='push'?'pushing back':q.ph==='taxi'?(q.P.end==='gate'?'taxiing to '+gateName(q,q.dest):'taxiing to the runway'):q.ph==='roll'?'taking off':q.ph==='app'?'landing':'in the air';
  return 'Flight '+flightName(q)+' · to '+cityName(q.dest)+' · '+st;}
const flightTicket=()=>{const f=player.flight;if(!f)return '';const q=PLANES.find(o=>o.id===f.q);return q?' · ticket: flight '+flightName(q)+' to '+cityName(f.to)+', '+gateName(q,f.from):'';};

/* departures boards (a canvas, redrawn every couple of seconds while you're near): the shuttle, and a few more */
const BOARDS=[];
function flightBoard(at,x,y,z,ry,w,h){const cv=document.createElement('canvas');cv.width=512;cv.height=Math.round(512*h/w);
  const tex=new THREE.CanvasTexture(cv),m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));
  m.position.set(x,y,z);m.rotation.y=ry;m.visible=false;scene.add(m);BOARDS.push({at,m,cv,tex,t:0});}
flightBoard('PC',AIR_X+249.15,11.5,AIR_Z,-Math.PI/2,24,4.6);flightBoard('PA',920,3.3,4166.42,0,8,2.2);
const MORE=[['PC','NORTHWICK','A3'],['PC','SALT BAY','B6'],['PC','KESTREL ISLES','A7'],['PC','LINDEN','B4'],['PC','HOLLOWAY','A2'],['PA','SAN TERRA','2'],['PA','OLIVE COAST','1']];
function updateFlightBoards(dt){const now=sailNow();
  for(const B of BOARDS){const d=Math.hypot(camera.position.x-B.m.position.x,camera.position.z-B.m.position.z);B.m.visible=d<350;if(!B.m.visible||(B.t-=dt)>0)continue;B.t=2;
    const c=B.cv.getContext('2d'),W=B.cv.width,H=B.cv.height,rows=[];
    for(const q of PLANES)if(q.shuttle){const at=B.at;
      if(q.ph==='gate'&&q.at===at)rows.push([now+q.t,flightName(q),cityName(at==='PC'?'PA':'PC').toUpperCase(),gateName(q,at).replace('gate ',''),q.t>12?'BOARDING':'CLOSED']);
      else if(q.dest===at&&q.ph!=='gate')rows.push([now+460,flightName(q),cityName(at==='PC'?'PA':'PC').toUpperCase(),gateName(q,at).replace('gate ',''),'EXPECTED']);}
    MORE.forEach(([a,dest,g],i)=>{if(a!==B.at)return;const t=Math.ceil((now+40+i*37)/45)*45+i*7;rows.push([t,'PA'+(310+i*17),dest,g,'']);});
    rows.sort((a,b)=>a[0]-b[0]);
    c.fillStyle='#14161b';c.fillRect(0,0,W,H);c.fillStyle='#ffd46b';c.font='bold '+Math.round(H*0.13)+'px monospace';c.textBaseline='top';c.fillText('DEPARTURES',W*0.03,H*0.04);
    c.font=Math.round(H*0.1)+'px monospace';
    rows.slice(0,6).forEach((r,i)=>{const y=H*(0.24+i*0.125);c.fillStyle=r[4]==='BOARDING'?'#7dff9a':'#fff1d0';
      c.fillText(clockStr(r[0])+'  '+r[1].padEnd(6)+' '+r[2].padEnd(13)+' '+String(r[3]).padEnd(3)+' '+r[4],W*0.03,y);});
    B.tex.needsUpdate=true;}}

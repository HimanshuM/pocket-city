/* ---------- planes at the airport ---------- */
import * as THREE from 'three';
import {R0,clamp,pick,rng,wrapA} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat} from './textures.js';
import {GB} from './geometry.js';
import {STRUCTS} from './pier.js';
import {sailNow} from './cruise.js';
import {AIR_UE,AIR_VE,AIR_X,AIR_Z,AY,REG_AIR,RWY_MID,airIndoor} from './airport.js';
import {player} from './player.js';
import {playing} from './input.js';
import {mg} from './hud.js';
import {actx,master,noiseBuf} from './audio.js';
import {FCLK,FLAST,cabin,cabinMesh,flyStep,initShuttles,regArrivalPath,regDeparturePath,setFCLK,setFLAST,shuttleGate,
  shuttleParked,shuttlePushed,shuttleRoll,shuttleTd,startFlight} from './index.js';  // (files loaded later: index.js runs every module in order)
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

/* the model, facing -z, its wheels on y = 0: a round fuselage (a pointed nose with the cockpit windows, the tail
   sweeping up to the APU), low swept wings with an airfoil section and winglets, a belly fairing, two round engines
   on pylons, the fin and tailplane, cabin windows and lights (on the glow builder), the gear separately */
// the fuselage's sections [z, bottom, top, half width] from the nose back; fusAt(z) gives them smoothly in between
const FUS=[[-19.45,3.95,4.25,0.12],[-19.2,3.55,4.6,0.62],[-18.8,3.05,5.0,1.05],[-18.2,2.65,5.42,1.4],[-17.4,2.4,5.8,1.68],[-16.3,2.26,6.05,1.88],
  [-15,2.21,6.17,1.95],[-13.5,2.2,6.2,1.97],[9,2.2,6.2,1.97],[11,2.45,6.18,1.92],[13,2.95,6.1,1.78],[15,3.6,5.98,1.5],[17,4.35,5.85,1.08],[18.6,4.95,5.72,0.62],[19.6,5.3,5.62,0.25]];
function fusAt(z){const F=FUS;let i=0;while(i<F.length-2&&F[i+1][0]<z)i++;const t=clamp((z-F[i][0])/(F[i+1][0]-F[i][0]),0,1);
  const a=F[Math.max(0,i-1)],b=F[i],c=F[i+1],d=F[Math.min(F.length-1,i+2)],cr=(p0,p1,p2,p3)=>p1+0.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)));
  return [cr(a[1],b[1],c[1],d[1]),cr(a[2],b[2],c[2],d[2]),cr(a[3],b[3],c[3],d[3])];}
// a point on the fuselage at z, angle a round it (0: the right side, PI/2: the top), pushed out by o
function fusPt(z,a,o=0){const [y0,y1,w]=fusAt(z),h=(y1-y0)/2,c=Math.cos(a),s=Math.sin(a),nx=h*c,ny=w*s,nl=Math.hypot(nx,ny)||1;
  return [w*c+o*nx/nl,(y0+y1)/2+h*s+o*ny/nl,z];}
// a smooth surface from a grid of points (rows x cols, P(i, j)), normals from the grid itself, one colour (shade s(i, j))
function gridSurf(B,ni,nj,P,col,s){const V=[],I=[],pts=[];
  for(let i=0;i<=ni;i++)for(let j=0;j<=nj;j++)pts.push(P(i,j));
  const at=(i,j)=>pts[clamp(i,0,ni)*(nj+1)+clamp(j,0,nj)];
  for(let i=0;i<=ni;i++)for(let j=0;j<=nj;j++){const p=at(i,j),a=at(i+1,j),b=at(i-1,j),c=at(i,j+1),d=at(i,j-1);
    const ux=a[0]-b[0],uy=a[1]-b[1],uz=a[2]-b[2],vx=c[0]-d[0],vy=c[1]-d[1],vz=c[2]-d[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;V.push(p[0],p[1],p[2],nx/l,ny/l,nz/l,s?s(i,j):1);}
  for(let i=0;i<ni;i++)for(let j=0;j<nj;j++){const a=i*(nj+1)+j,b=a+nj+1;I.push(a,b,b+1,a,b+1,a+1);}
  B._emit(V,I,col);}
// a patch lying on the fuselage (z0..z1 along, angles a0..a1 round), o above it: doors, cockpit windows, the stripe
function fusPatch(B,z0,z1,a0,a1,col,o=0.02,n=4,m=4){gridSurf(B,n,m,(i,j)=>fusPt(z0+(z1-z0)*i/n,a1+(a0-a1)*j/m,o),col);}
// an airfoil surface between a root and a tip section: each [x, y, z] of its leading edge and its chord (back along z),
// thickness t (share of the chord) across `th` (the unit direction it's thick in: up for a wing, sideways for the fin)
function foil(B,root,rc,tip,tc,t,th,col,n=3){const K=12,us=[];for(let k=0;k<=K;k++){const a=k/K*Math.PI;us.push((1-Math.cos(a))/2);}
  const yt=u=>5*t*(0.2969*Math.sqrt(u)-0.126*u-0.3516*u*u+0.2843*u*u*u-0.1036*u*u*u*u);
  const ring=[];for(let k=K;k>=0;k--)ring.push([us[k],yt(us[k])]);for(let k=1;k<=K;k++)ring.push([us[k],-yt(us[k])]);  // (back along the top to the nose, then the bottom)
  const P=(i,j)=>{const f=i/n,L=root.map((v,q)=>v+(tip[q]-v)*f),c=rc+(tc-rc)*f,[u,y]=ring[j];return [L[0]+th[0]*y*c,L[1]+th[1]*y*c,L[2]+u*c+th[2]*y*c];};
  // (the normals wind one way for a wing whose tip is to the right, the other to the left: flip the root and tip)
  const sx=(tip[0]-root[0])*th[1]-(tip[1]-root[1])*th[0];
  if(sx>=0)gridSurf(B,n,ring.length-1,P,col);else gridSurf(B,n,ring.length-1,(i,j)=>P(n-i,j),col);
  // the tip closed flat
  const V=[],I=[],tp=ring.map((_,j)=>P(n,j)),ax=tip.map((v,q)=>v-root[q]),al=Math.hypot(...ax),N=ax.map(v=>v/al);
  for(const p of tp)V.push(p[0],p[1],p[2],N[0],N[1],N[2],1);
  for(let j=1;j<tp.length-1;j++)I.push(0,j,j+1);
  const [a,b,c]=[tp[0],tp[1],tp[2]],cx=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),cy=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),cz=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if(cx*N[0]+cy*N[1]+cz*N[2]<0)for(let q=0;q<I.length;q+=3){const w=I[q+1];I[q+1]=I[q+2];I[q+2]=w;}
  B._emit(V,I,col);}
// a turned shape round an axis along z through (x, y): a profile of [z, radius] (outside faces on the left going along)
function lathe(B,x,y,prof,col,n=16){gridSurf(B,prof.length-1,n,(i,j)=>{const [z,r]=prof[i],a=-j/n*Math.PI*2;return [x+r*Math.cos(a),y+r*Math.sin(a),z];},col);}
function planeGeo(L){
  const B=new GB(),G=new GB(),WH=0xf4f4f0,BELLY=0xc4c9d0,WING=0xd3d7dc,DARK=0x1d2530,C=L.col,TAU=Math.PI*2;
  // the fuselage in three colours round it: the belly, the airline's stripe, white above (rows denser at the nose and tail)
  const zs=[];for(let z=FUS[0][0];z<FUS[FUS.length-1][0];z+=z<-17?0.4:z<-13||z>9?0.7:2.25)zs.push(z);zs.push(FUS[FUS.length-1][0]);
  const band=(a0,a1,col,m)=>gridSurf(B,zs.length-1,m,(i,j)=>fusPt(zs[i],a1+(a0-a1)*j/m),col,(i,j)=>{const a=a1+(a0-a1)*j/m;return 0.86+0.14*(Math.sin(a)+1)/2;});
  const B0=-0.42,B1=-0.18;  // (the stripe, in sin of the angle: just under the windows)
  for(const s of [1,-1]){const f=a=>s>0?a:Math.PI-a,lo=f(Math.asin(B0)),hi=f(Math.asin(B1));
    band(Math.min(f(-Math.PI/2),lo),Math.max(f(-Math.PI/2),lo),BELLY,4);band(Math.min(lo,hi),Math.max(lo,hi),C,1);band(Math.min(hi,f(Math.PI/2)),Math.max(hi,f(Math.PI/2)),WH,6);}
  // the nose and tail closed (the tail's end is the APU exhaust, dark)
  B.blob(0,FUS[0][1]-0.02,FUS[0][0]+0.02,0.3,0.34,0.3,WH,{seg:8,rings:4,dark:0.9});B.tube(0,5.46,19.55,0,5.46,19.75,0.22,0.12,0x4a4f58,8);
  // the cockpit: the windscreen across the front, two side windows each side, dark frames between
  // (the windscreen sits further forward in the middle, so its bottom edge runs level instead of arching)
  gridSurf(B,3,8,(i,j)=>{const a=Math.PI-0.62-(Math.PI-1.24)*j/8,f=0.55*(Math.sin(a)-0.58);return fusPt(-18.8-f+0.48*i/3,a,0.025);},DARK);
  for(const s of [1,-1])for(const [z0,z1] of [[-18.3,-17.82],[-17.72,-17.25]])fusPatch(B,z0,z1,s>0?0.36:Math.PI-0.66,s>0?0.66:Math.PI-0.36,DARK,0.025,2,2);
  // cabin windows (round: a short tube each, on the glow builder), the doors and the cargo door
  if(!L.cargo)for(let z=-12.5;z<=10.6;z+=1.05)if(Math.abs(z+1)>2.2)for(const s of [-1,1]){const [x,y]=fusPt(z,s>0?0.08:Math.PI-0.08,0);G.tube(x-s*0.03,y+0.04,z,x+s*0.03,y+0.04,z,0.17,0.17,0xfff1c4,8);}
  const sideA=y=>Math.asin(clamp((y-4.2)/1.99,-1,1));
  for(const s of [-1,1])for(const z of [-14,10.5])fusPatch(B,z-0.46,z+0.46,s>0?sideA(3.55):Math.PI-sideA(5.45),s>0?sideA(5.45):Math.PI-sideA(3.55),0xb8bec6,0.03,2,8);
  if(L.cargo)fusPatch(B,-10.7,-7.3,Math.PI-sideA(5.8),Math.PI-sideA(3.4),0xb8bec6,0.03,2,8);
  // the belly fairing where the wings meet the fuselage
  B.blob(0,1.92,-0.4,3.7,2.6,12.5,BELLY,{seg:14,rings:7,dark:0.85});
  // the wings: swept back, rising to the tips, thinner toward them; winglets in the airline's colour
  for(const s of [-1,1]){foil(B,[s*1.2,2.85,-4.9],8.6,[s*17,3.7,3.2],2.4,0.13,[0,1,0],WING,4);
    foil(B,[s*16.95,3.7,3.25],2.3,[s*17.35,5.4,4.75],0.9,0.1,[s,0,0].map((v,q)=>q===0?v*0.97:q===1?-0.24:0),C,2);
    // the engine: a round nacelle (inlet lip, fan, the core and its cone behind), on a pylon under the wing
    const x=s*5.6,y=2.0;lathe(B,x,y,[[-5.55,0.8],[-6.05,0.86],[-6.28,0.93],[-6.2,1.02],[-5.7,1.06],[-4.2,1.04],[-2.6,0.94],[-1.95,0.82]],L.eng,20);
    lathe(B,x,y,[[-1.95,0.82],[-1.95,0.6]],0x3a3f48,12);lathe(B,x,y,[[-1.95,0.6],[-1.1,0.56],[-0.4,0.38],[0.05,0.12],[0.12,0.004]],0x8a9098,12);
    lathe(B,x,y,[[-5.95,0.004],[-5.58,0.25],[-5.55,0.8]],0x2a2f38,12);
    foil(B,[x,2.85,-5.1],4.2,[x,3.25,-3.4],3.6,0.1,[1,0,0],WING,1);}
  // the fin and the tailplane
  foil(B,[0,5.4,11.6],7.6,[0,12.4,17.3],2.3,0.11,[1,0,0],C,3);
  for(const s of [-1,1])foil(B,[s*0.4,5.15,14.1],4.4,[s*6.6,5.6,17.6],1.7,0.11,[0,1,0],WH,2);
  // lights: red on the left wingtip, green on the right, white on the tail, red beacons top and bottom, landing lights
  G.box(-17.1,3.8,4.2,0.28,0.28,0.28,0xff3030);G.box(17.1,3.8,4.2,0.28,0.28,0.28,0x30ff60);G.box(0,5.4,19.72,0.22,0.22,0.12,0xffffff);
  G.cyl(0,6.17,-2,0.16,0.18,0xff3030,8);G.cyl(0,1.74,-2,0.16,0.2,0xff3030,8);for(const s of [-1,1])G.box(s*3,2.7,-4.1,0.4,0.2,0.1,0xffffff);
  return [B.build(),G.build()];}
function gearGeo(){const B=new GB(),M=0xd8dbe0,T=0x1d1f24,H=0x9aa0a8,wheel=(x,z,r,w)=>{B.tube(x-w/2,r,z,x+w/2,r,z,r,r,T,10,{bot:true});for(const e of [-1,1])B.tube(x+e*w/2,r,z,x+e*(w/2+0.02),r,z,r*0.55,r*0.55,H,10);};
  B.tube(0,0.38,-15,0,2.5,-15,0.1,0.1,M,8);B.tube(0,1.4,-15,0,2.3,-14.2,0.06,0.06,M,6);for(const e of [-1,1])wheel(e*0.24,-15,0.38,0.26);
  for(const s of [-1,1]){const x=s*2.6;B.tube(x,0.55,1.2,x,2.6,1.2,0.16,0.16,M,8);B.tube(x,1.6,1.2,x-s*0.9,2.6,0.4,0.07,0.07,M,6);
    B.tube(x,0.52,0.3,x,0.52,2.1,0.09,0.09,M,6);for(const z of [0.55,1.85])for(const e of [-1,1])wheel(x+e*0.36,z,0.52,0.36);}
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
  const n=Math.ceil(Math.min(dc,900)/0.1);setFLAST(now);
  for(let i=0;i<n;i++){setFCLK(FCLK+(dc/n));planeStep(Math.min(dc,900)/n);}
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
    halo(...P(-17.1,3.8,4.2),1.2,0.9*on,0.1*on,0.08*on);halo(...P(17.1,3.8,4.2),1.2,0.1*on,0.9*on,0.2*on);halo(...P(0,5.5,19.8),1,0.8*on,0.8*on,0.8*on);
    if(lit&&(t+q.id*0.37)%1.3<0.15){halo(...P(0,6.4,-2),2,on,0.12*on,0.08*on);halo(...P(0,1.75,-2),2,on,0.12*on,0.08*on);}
    if(fly&&(t+q.id*0.21)%1.1<0.08)for(const e of [-1,1])halo(...P(e*17.1,3.8,4.6),3,on,on,on);
    if(fly||q.ph==='taxi'&&q.v>1)for(const e of [-1,1])halo(...P(e*3,2.8,-4.2),fly?6:3,on,0.95*on,0.85*on);}}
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
function setRWY_LOCK(v){return RWY_LOCK=v;}  // (other files can't assign an import: they call this)
export {PLN,PLANE_LIV,AIR_GATES,LANE_LOCK,RW_PC,RWY_LOCK,PLANES,planeId,nextArrival,FUS,fusAt,fusPt,gridSurf,fusPatch,
  foil,lathe,planeGeo,gearGeo,planeMat,PLANE_MESH,GEAR_MESH,PLANE_STRUCT,planePath,planePathAt,planePathNear,RWY_HOLD,
  arrivalPath,pushPath,departurePath,spineClear,newPlane,initPlanes,planeBlocked,_pd,updatePlanes,planeStep,drawPlanes,
  planeHalos,planesOnMap,planeSnd,updatePlaneSound,setRWY_LOCK};

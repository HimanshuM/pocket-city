import {CH,R0,clamp,wrapA} from './util.js';
import {roadLand} from './worldplan.js';
import {camera} from './renderer.js';
import {groundY} from './world.js';
import {roadOpen} from './parkway.js';
import {propHits} from './breakables.js';
import {nearCars,obbDist,obbLocal} from './collision.js';
import {chooseNext,detach,freeCars,traffic} from './cars.js';
import {cam,carBoxPush,player} from './player.js';
import {bikeSlide,carDent,carDentWall,carHorn,carThud,crashEvent,driverAtRest,ntfFit,ntfPlanBack,ntfRecover,roadAxis} from './index.js';  // (files loaded later: index.js runs every module in order)
/* ---------- crashes between cars ----------
   Cars are rigid bodies with a mass and a spin when they hit each other. A hit is an impulse (a sudden shove)
   at the point where they touch, along the line between them: both cars change speed by the same push divided
   by their own mass, and a push away from a car's middle also spins it. A little friction along the contact
   makes glancing hits spin cars round.
   Your car keeps its speed as c.v / c.vl (js/player.js) and its spin as c.wy (radians a second, like c.h).
   A car you hit (traffic, parked or free) is knocked: c.knock = {vx, vz, w, t} while it slides, spins and its
   tyres scrub it to a stop (it can knock into other cars too). Then a traffic driver rejoins the lane if the
   car came to rest in one, roughly facing the right way; otherwise it stays where it ended as a car left in
   the road (a free car, its driver still in it: c.wreck), which traffic goes round. Buses and coaches don't move. */
const KNOCKED=new Set(),CRASH_E=0.15,CRASH_MU=0.35;  // bounciness (crumpling soaks up most of it), friction along the contact
// a car's mass in kg: from its footprint, heavier for the big ones, a bike with its rider
const CRASH_KG={van:1.25,pickup:1.2,suv:1.2,muscle:1.1,city:0.9};
function carMass(c){const T=c.T;if(c.type==='bus')return 12000;if(T.bike)return 140+T.hl*40;return 160*(2*T.hw)*(2*T.hl)*(CRASH_KG[c.type]||1);}
const carInertia=(c,m)=>m*(c.T.hw*c.T.hw+c.T.hl*c.T.hl)/3;
// can it be shoved? (not a bus or coach on its line, nor a taxi on a job)
const crashFixed=c=>!!(c.bus||c.sched||c.type==='bus'||c.taxi&&c.taxi.job);
// a car's velocity in the world and spin, whatever moves it
function crashVel(c){
  if(c===player.car){const s=Math.sin(c.h),co=Math.cos(c.h);return [-s*c.v+co*c.vl,-co*c.v-s*c.vl,c.wy||0];}
  if(c.knock)return [c.knock.vx,c.knock.vz,c.knock.w];
  if(c.src==='traffic'&&!c.sched)return [-Math.sin(c.h)*c.v,-Math.cos(c.h)*c.v,0];
  return [0,0,0];}
function crashSetVel(c,vx,vz,w){
  if(c===player.car){const s=Math.sin(c.h),co=Math.cos(c.h);c.v=-s*vx-co*vz;c.vl=co*vx-s*vz;c.wy=w;return;}
  if(!c.knock){c.knock={t:0,rest:0};KNOCKED.add(c);c.honk=null;}
  Object.assign(c.knock,{vx,vz,w});}
// the deepest overlap between two cars: [depth, normal from b to a (x, z), contact point (x, z)] or null.
// Each car is three circles along its length tested against the other's box, both ways round.
function crashContact(a,b){let best=null;
  for(const [p,q,f] of [[a,b,1],[b,a,-1]]){const o=p.obj.position,s=Math.sin(p.h),co=Math.cos(p.h),e=p.T.hl-0.8,r=p.T.hw+0.05;
    for(const k of [-e,0,e]){const x=o.x+s*k,z=o.z+co*k,[lx,lz,qs,qc]=obbLocal(x,z,q),{hw,hl}=q.T;
      const cx=clamp(lx,-hw,hw),cz=clamp(lz,-hl,hl),ex=lx-cx,ez=lz-cz,d=Math.hypot(ex,ez);let nx,nz,dep;
      if(d>1e-4){if(d>=r)continue;nx=ex/d;nz=ez/d;dep=r-d;}
      else{const ax=hw-Math.abs(lx),az=hl-Math.abs(lz);if(ax<az){nx=Math.sign(lx||1);nz=0;dep=ax+r;}else{nx=0;nz=Math.sign(lz||1);dep=az+r;}}
      if(best&&dep<=best[0])continue;
      // back to the world (obbLocal turned by -h), the normal pointing from q to p, then from b to a
      const wx=nx*qc+nz*qs,wz=-nx*qs+nz*qc,px=cx*qc+cz*qs+q.obj.position.x,pz=-cx*qs+cz*qc+q.obj.position.z;
      best=[dep,wx*f,wz*f,px,pz];}}
  return best;}
// a's and b's overlap resolved: pushed apart (by their masses) and, if closing, an impulse. Returns how hard (m/s), or 0
function crashPair(a,b){
  const C=crashContact(a,b);if(!C)return 0;const [dep,nx,nz,px,pz]=C;
  const fa=crashFixed(a),fb=crashFixed(b),ma=carMass(a),mb=carMass(b),ia=fa?0:1/ma,ib=fb?0:1/mb,Ia=fa?0:1/carInertia(a,ma),Ib=fb?0:1/carInertia(b,mb);
  if(!ia&&!ib)return 0;
  const A=a.obj.position,B=b.obj.position,sh=dep/(ia+ib);A.x+=nx*sh*ia;A.z+=nz*sh*ia;B.x-=nx*sh*ib;B.z-=nz*sh*ib;
  // a point's velocity on a car turning at w (rotation.y) with offset r = v + w·(rz, -rx); k(r, n) its share along n
  const rax=px-A.x,raz=pz-A.z,rbx=px-B.x,rbz=pz-B.z,k=(rx,rz,x,z)=>rz*x-rx*z;
  let [vax,vaz,wa]=crashVel(a),[vbx,vbz,wb]=crashVel(b);
  const rvx=vax+wa*raz-vbx-wb*rbz,rvz=vaz-wa*rax-vbz+wb*rbx,vn=rvx*nx+rvz*nz;if(vn>=0)return 0;
  const kan=k(rax,raz,nx,nz),kbn=k(rbx,rbz,nx,nz),j=-(1+CRASH_E)*vn/(ia+ib+kan*kan*Ia+kbn*kbn*Ib);
  // friction along the contact: slows the sliding of the two surfaces, at most CRASH_MU of the push
  let tx=rvx-vn*nx,tz=rvz-vn*nz;const tl=Math.hypot(tx,tz);let jt=0;
  if(tl>0.05){tx/=tl;tz/=tl;const kat=k(rax,raz,tx,tz),kbt=k(rbx,rbz,tx,tz);jt=Math.min(CRASH_MU*j,tl/(ia+ib+kat*kat*Ia+kbt*kbt*Ib));}
  const Jx=j*nx-jt*tx,Jz=j*nz-jt*tz;
  {const J=Math.hypot(Jx,Jz);if(!fa)carDent(a,px,pz,nx,nz,J*ia);if(!fb)carDent(b,px,pz,-nx,-nz,J*ib);}  // dents where they touched (js/damage.js)
  if(!fa)crashSetVel(a,vax+Jx*ia,vaz+Jz*ia,wa+k(rax,raz,Jx,Jz)*Ia);
  if(!fb)crashSetVel(b,vbx-Jx*ib,vbz-Jz*ib,wb-k(rbx,rbz,Jx,Jz)*Ib);
  crashEvent(px,pz,-vn);  // (people nearby notice: js/reactions.js)
  return -vn;}
// cars within reach of c at its own height (other levels: a bridge above, the road below)
function crashNear(c){const o=c.obj.position,L=nearCars(o.x,o.z,10).filter(x=>x!==c&&Math.abs(x.obj.position.y-o.y)<2.5);
  if(player.car&&player.car!==c&&Math.abs(player.car.obj.position.x-o.x)<10&&Math.abs(player.car.obj.position.z-o.z)<10&&Math.abs(player.car.obj.position.y-o.y)<2.5)L.push(player.car);
  return L;}
// your car against every car near it (from drive(): after it has moved and been pushed out of walls)
function crashPlayer(c){let hit=0;const v0=Math.hypot(c.v,c.vl);
  for(const o of crashNear(c)){const s=crashPair(c,o);if(s>hit)hit=s;
    if(s>1.5&&o.src==='traffic'&&!o.knock&&!crashFixed(o)&&R0()<0.7)o.honkLater=1+R0();}  // (a driver you hit leans on the horn)
  if(hit>0.6){const dv=Math.abs(Math.hypot(c.v,c.vl)-v0),s=clamp(Math.max(dv,hit*0.5)/14,0.08,1);cam.shake=Math.max(cam.shake||0,s);carThud(s);
    c.svy-=hit*0.08;c.pw+=(c.v<0?-1:1)*hit*0.05;}}  // (the body jolts on its springs)
// knocked cars slide and spin to a stop: each frame from updateTraffic
function updateKnocked(dt){
  for(const c of KNOCKED){const K=c.knock;
    if(!K||!c.obj.parent||c===player.car){KNOCKED.delete(c);if(c!==player.car)c.knock=null;continue;}  // (its block unloaded, or you got in)
    const pos=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h),fx=-s,fz=-co,rx=-fz,rz=fx;
    // tyres: rolling forward they barely slow it (the driver brakes: 5 m/s²), sideways they scrub hard (8 m/s²)
    let vf=K.vx*fx+K.vz*fz,vs=K.vx*rx+K.vz*rz;const dec=(a,v)=>Math.sign(a)*Math.max(0,Math.abs(a)-v*dt);
    vf=dec(vf,c.down?6:c.T.bike?3:K.coast?1+0.02*Math.abs(vf):5);vs=dec(vs,8);K.w=dec(K.w,2.5)*Math.exp(-1.2*dt);  // (c.down: a bike on its side scrapes along, js/bikefall.js; K.coast: nobody at the wheel, it rolls on: js/carboard.js)
    K.vx=fx*vf+rx*vs;K.vz=fz*vf+rz*vs;
    pos.x+=K.vx*dt;pos.z+=K.vz*dt;c.h+=K.w*dt;c.obj.rotation.y=c.h;c.v=vf;
    {const hv=propHits(c,K.vx,K.vz);if(hv){K.vx=hv[0];K.vz=hv[1];}}  // (it knocks down posts too: js/breakables.js)
    // walls and posts: bounce off a little
    const [hx,hz]=carBoxPush(c);if(hx||hz){const n=Math.hypot(hx,hz),nx=hx/n,nz=hz/n,vn=K.vx*nx+K.vz*nz;if(vn<0){K.vx-=nx*vn*1.3;K.vz-=nz*vn*1.3;K.w*=0.6;if(vn<-2)carDentWall(c,nx,nz,-vn*1.3);}}
    // into other cars: a chain reaction
    for(const o of crashNear(c))if(o!==player.car){const h=crashPair(c,o);if(h>2){const d=Math.hypot(pos.x-camera.position.x,pos.z-camera.position.z);if(d<60)carThud(clamp(h/14,0.05,1)*(1-d/60));}}
    pos.y=groundY(pos.x,pos.z,pos.y,true);if(c.T.bike)bikeSlide(c,dt);
    K.t+=dt;const moving=Math.hypot(K.vx,K.vz)>0.9||Math.abs(K.w)>0.25;  // (a gentle nudge, say from your car still rolling against it, doesn't count)
   K.rest=moving?0:K.rest+dt;
    if(K.rest>1.2||K.t>(K.coast?60:20)){KNOCKED.delete(c);c.knock=null;c.v=0;if(c.src==='traffic'||c.wreck)driverAtRest(c);}}  // (the driver may get out: js/reactions.js)
  updateRejoin(dt);  // (drivers left in the road steer back into their lane)
  for(const c of traffic)if(c.honkLater!=null&&(c.honkLater-=dt)<=0){c.honkLater=null;carHorn(c.obj.position,c.T.pitch,true);}}
// a traffic car at rest after a crash (true if it got going again): back into its lane if it's in one (on a grid street, between the junctions,
// within a few metres of the lane and facing within ~35° of its way), easing back straight; otherwise left in the road
function crashRecover(c,loMin=-1.5){if(c.eng==='dead'){detach(c);c.src='free';c.wreck=true;freeCars.push(c);return false;}c.eng=null;  // (a wrecked engine: left where it is)
  if(c.nwr)return ntfRecover(c);  // (one of the new world's traffic: back into a lane there, js/nwtraffic.js)
  const L=laneFit(c,loMin);if(L){const {node,d,s,lo,off}=L;Object.assign(c,{mode:'road',node,d,s,lo,loT:lo,lov:0,v:0,stuck:0,ignore:0,held:0,link:null,goJ:null,hOff:off,shook:0});chooseNext(c);return true;}
  detach(c);c.src='free';c.wreck=true;freeCars.push(c);return false;}  // (its driver stays in it: carLod)
// where car c would join its lane, or null: on a grid street, mid-block, within a few metres of the lane (loMin: how far
// toward the kerb it may be; a car parked at the kerb is about 2 m in) and facing within ~35° of its way
function laneFit(c,loMin=-1.5){if(c.nwr)return ntfFit(c);const p=c.obj.position,fx=-Math.sin(c.h),fz=-Math.cos(c.h);
  const d=Math.abs(fx)>Math.abs(fz)?[Math.sign(fx),0]:[0,Math.sign(fz)],[dx,dz]=d;
  let node,s,lo;
  if(dx){const nz=Math.round(p.z/CH),nx=dx>0?Math.floor(p.x/CH):Math.ceil(p.x/CH);node=[nx,nz];s=(p.x-nx*CH)*dx-6;lo=(nz*CH+dx*3-p.z)/dx;}
  else{const nx=Math.round(p.x/CH),nz=dz>0?Math.floor(p.z/CH):Math.ceil(p.z/CH);node=[nx,nz];s=(p.z-nz*CH)*dz-6;lo=(p.x-nx*CH+dz*3)/dz;}
  const off=wrapA(c.h-Math.atan2(-dx,-dz));
  return !c.link&&Math.abs(off)<0.6&&lo>loMin&&lo<4&&s>2&&s<CH-12-20&&roadLand(node,d)&&roadOpen(node,d)?{node,d,s,lo,off}:null;}
/* drivers steering back into their lane: a car left in the road with its driver still in it (c.wreck; not a dead
   engine, a fire or a bike on its side) waits a moment (c.rj.wait), then drives on: straight away if laneFit says it's
   in its lane, else it crawls along a curve (rjPlan: a cubic Bezier from where it stands to a point on the lane
   10-20 m ahead, the way it faces most) and joins the traffic there (rjJoin). Something in front holds it up;
   a knock, you getting in or someone at its door ends it. Three failed tries and it stays where it is. */
function rjPlan(c){if(c.nwr)return ntfPlanBack(c);if(c.link)return null;const p=c.obj.position,fx=-Math.sin(c.h),fz=-Math.cos(c.h),[ax,az]=roadAxis(p.x,p.z);
  const sg=ax*fx+az*fz>=0?1:-1,dx=ax*sg,dz=az*sg,line=Math.round((dx?p.z:p.x)/CH);
  const u=dx?p.x*dx:p.z*dz,lat=dx?line*CH+dx*3-p.z:line*CH-dz*3-p.x;  // u: along the lane (signed, the way it runs); lat: across to it
  let tu=u+Math.max(12,Math.abs(lat)*2.2+8),k=Math.floor(tu/CH);
  if(tu>k*CH+42){if(k*CH+42>=u+10)tu=k*CH+42;else{k++;tu=k*CH+14;}}else if(tu<k*CH+12)tu=k*CH+12;  // (mid-block, clear of both junctions)
  const node=dx?[k*dx,line]:[line,k*dz],d=[dx,dz];if(!roadOpen(node,d)||!roadLand(node,d))return null;
  const T=dx?[tu*dx,line*CH+dx*3]:[line*CH-dz*3,tu*dz],D=Math.hypot(T[0]-p.x,T[1]-p.z),q=Math.min(D*0.45,6+Math.abs(lat));  // (short handles: a gentle swing back, not a wide loop)
  const B=[[p.x,p.z],[p.x+fx*q,p.z+fz*q],[T[0]-dx*q,T[1]-dz*q],T],pts=[],A=[0];
  for(let i=0;i<=40;i++){const t=i/40,m=1-t,w=[m*m*m,3*m*m*t,3*m*t*t,t*t*t];pts.push([w.reduce((a,b,j)=>a+b*B[j][0],0),w.reduce((a,b,j)=>a+b*B[j][1],0)]);
    if(i)A.push(A[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));}
  return {pts,A,d,s:0,v:0,blk:0};}
function rjJoin(c){const v=c.rj&&c.rj.v||0;c.rj=null;detach(c);c.src='traffic';traffic.push(c);c.wreck=false;
  if(crashRecover(c)){c.v=v;c.rjN=0;}else c.rjN=(c.rjN||0)+1;}  // (crashRecover leaves it in the road again if it doesn't fit after all)
// a car at rest after a crash whose driver stays in: in the road for a moment, then on its way (updateRejoin)
function rjRest(c){if(c.src==='traffic'){detach(c);c.src='free';freeCars.push(c);}c.wreck=true;c.rjN=0;c.rj={wait:1.5+R0()*2.5};}
// something in the way just ahead of car c
function rjBlocked(c){const p=c.obj.position,fx=-Math.sin(c.h),fz=-Math.cos(c.h),ax=p.x+fx*(c.T.hl+1.2),az=p.z+fz*(c.T.hl+1.2);
  for(const o of nearCars(ax,az,10))if(o!==c&&Math.abs(o.obj.position.y-p.y)<2.5&&obbDist(ax,az,o)<1.3)return true;
  const pc=player.car;if(pc&&pc!==c&&Math.abs(pc.obj.position.y-p.y)<2.5&&obbDist(ax,az,pc)<1.3)return true;
  return !pc&&!player.inside&&Math.abs(player.y-p.y)<2&&Math.hypot(player.x-ax,player.z-az)<1.8;}
function updateRejoin(dt){
  for(const c of freeCars.slice()){
    if(!c.wreck||c.drvOut||c.eng==='dead'||c.fire||c.burnt||c.knock||c.npcB||c.down||c.type==='bus'||(c.rjN||0)>=3){c.rj=null;continue;}
    const J=c.rj||(c.rj={wait:2+R0()*2.5});
    if(J.wait>0){J.wait-=dt;continue;}
    if(!J.pts){if(laneFit(c)){rjJoin(c);continue;}const P=rjPlan(c);if(!P){c.rjN=(c.rjN||0)+1;J.wait=6;continue;}Object.assign(J,P);}
    const blk=rjBlocked(c);J.blk=blk?J.blk+dt:0;J.v=blk?Math.max(0,J.v-8*dt):Math.min(J.v+2*dt,5);c.brk=blk;
    if(J.blk>15){c.rj={wait:3};c.v=0;continue;}  // (still in the way: think again in a moment)
    J.s+=J.v*dt;const L=J.A[J.A.length-1],pos=c.obj.position,h0=c.h;let x,z,h;
    if(J.s>=L){[x,z]=J.pts[J.pts.length-1];h=Math.atan2(-J.d[0],-J.d[1]);}
    else{let i=1;while(J.A[i]<J.s)i++;const a=J.pts[i-1],b=J.pts[i],t=(J.s-J.A[i-1])/((J.A[i]-J.A[i-1])||1);x=a[0]+(b[0]-a[0])*t;z=a[1]+(b[1]-a[1])*t;h=Math.atan2(-(b[0]-a[0]),-(b[1]-a[1]));}
    pos.x=x;pos.z=z;pos.y=groundY(x,z,pos.y,true);c.h=h;c.obj.rotation.y=h;c.v=J.v;
    c.wsteer+=(clamp(Math.atan(wrapA(h-h0)/Math.max(dt,1e-4)*2.76/Math.max(J.v,1)),-0.6,0.6)-c.wsteer)*(1-Math.exp(-dt*10));
    if(J.s>=L){c.brk=false;rjJoin(c);}}}
export {KNOCKED,CRASH_E,CRASH_MU,CRASH_KG,carMass,carInertia,crashFixed,crashVel,crashSetVel,crashContact,crashPair,
  crashNear,crashPlayer,updateKnocked,crashRecover,laneFit,rjPlan,rjJoin,rjRest,rjBlocked,updateRejoin};

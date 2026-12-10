/* ---------- world v2: traffic on Sunset Cay ---------- */
import {CAR_COLS,CH,OPT,R0,clamp,pick,wrapA} from './util.js';
import {obbDist} from './collision.js';
import {disposeCar,freeCars,makeCar,pickCarType,traffic} from './cars.js';
import {TAXI_COL} from './taxi.js';
import {player} from './player.js';
import {carHorn} from './audio.js';
import {v2Tile} from './v2.js';
import {RB_RI,RB_RO,RD_EDGES,RD_RT,RD_STEP,RD_Y,rdClass} from './v2roads.js';
import {TW_ZEB,onZeb} from './v2town.js';
import {cartObstacles} from './v2cart.js';
import {SG_BACK,sigFor} from './v2lights.js';
import {CT_SHARE,ctDrive,ctNext} from './index.js';  // (files loaded later: index.js runs every module in order)
// Cars drive the cay's road network (js/v2roads.js) on the right, CAY_LANE m from the middle. A car is on a road
// (c.cay: edge E, direction dir (+1 from E.a to E.b), s: metres along it from where it set off) or in a junction
// (mode 'turn': following a path T from one road's lane to the next one's; T is a polyline, turnPath). Every time it
// sets off along a road it picks where it goes at the far end (cayChoose), so the whole way ahead is known
// (cayAhead): it looks along it for the first thing in the way (any car, you) and keeps a gap, and slows for bends
// (each road's speed limit at every point, E.vl, from its curvature) and junctions (T.vl).
// Junctions: coming up to one, a car decides whether to go (cayCanGo, once it's within CAY_DECIDE of the line, until
// it does): never while a car already in that junction would come within 3 m of its path at about the same time;
// and it gives way to cars arriving on a road of a higher class (rdClass: minor roads to main ones, everyone coming
// into a roundabout to those on it) or of the same class arriving sooner (a fixed order, so two never wait for each
// other). Waiting over 12 s it goes anyway (it still won't drive into anything). Roundabouts and the turning circle
// are driven anticlockwise (seen from above), as with traffic on the right.
// The cars are ordinary traffic cars (in `traffic`, c.src 'traffic', so they get wheels, lights, halos, a driver,
// crashes and dents, and you can take one from its driver); updateTraffic leaves those with c.cay to this file.
// A crash (c.knock) or being taken ends c.cay for good. There are cayCount() of them while you're within CAY_SEE of
// the island; going further they're put away.
const CAY_LANE=1.8,CAY_SEE=1500,CAY_DECIDE=16,CAY_ACC=2.2,CAY_BRAKE=4.5,CAY_MID=[14750,-2050];
const CAY_V={'Coast Road':13.5,'Hill Road':12.5,'North Lane':9,'Cove Lane':9,'Jetty Road':8};
const CAYT=[];let cayN=0;
const cayCount=()=>Math.min(30,Math.round(OPT.traffic*0.5));
// each road's speed limit at every point: its cruising speed, slower round bends (sideways 2.2 m/s²)
for(const E of RD_EDGES){const P=E.pts,n=P.length,v=CAY_V[E.name]||10;
  E.vl=P.map((b,i)=>{const a=P[Math.max(0,i-4)],c=P[Math.min(n-1,i+4)],s=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
    const R=s<1e-6?1e9:Math.hypot(b[0]-a[0],b[1]-a[1])*Math.hypot(c[0]-b[0],c[1]-b[1])*Math.hypot(c[0]-a[0],c[1]-a[1])/(2*s);return Math.min(v,Math.sqrt(2.2*R));});}
// where a car's lane is p metres along road E (from E.a), going dir: position, height (on the asphalt), the way it runs
function cayLane(E,p,dir,o){const n=E.pts.length,u=clamp(p/RD_STEP,0,n-1-1e-6),i=Math.floor(u),f=u-i,A=E.pts[i],B=E.pts[i+1],NA=E.nrm[i],NB=E.nrm[i+1],l=dir*CAY_LANE;
  o.x=A[0]+(B[0]-A[0])*f+(NA[0]+(NB[0]-NA[0])*f)*l;o.z=A[1]+(B[1]-A[1])*f+(NA[1]+(NB[1]-NA[1])*f)*l;o.y=E.y[i]+(E.y[i+1]-E.y[i])*f+RD_Y;
  const tx=(B[0]-A[0])*dir,tz=(B[1]-A[1])*dir,tl=Math.hypot(tx,tz)||1;o.tx=tx/tl;o.tz=tz/tl;o.g=(E.y[i+1]-E.y[i])*dir/tl;o.vl=E.vl[i];return o;}
// along a road going dir: where its lane starts and ends (at the junctions' edges), and the nodes it leaves and reaches
const cayS0=(E,dir)=>dir>0?E.t0:E.len-E.t1,cayS1=(E,dir)=>dir>0?E.t1:E.len-E.t0,cayP=(E,dir,s)=>dir>0?s:E.len-s;
const cayTo=(E,dir)=>dir>0?E.b:E.a;
// the way through a node from one road's lane to another's: a smooth curve through a junction, or round the ring
// (anticlockwise: the angle falls) of a roundabout or turning circle; a polyline every ~1 m with distances and limits
function turnPath(E,dir,E2,dir2){
  const N=cayTo(E,dir),a=cayLane(E,cayP(E,dir,cayS1(E,dir)),dir,{}),b=cayLane(E2,cayP(E2,dir2,cayS0(E2,dir2)),dir2,{});let raw=[];
  if(N.kind==='x'){const k=Math.hypot(b.x-a.x,b.z-a.z)*0.45,p1=[a.x+a.tx*k,a.z+a.tz*k],p2=[b.x-b.tx*k,b.z-b.tz*k];
    for(let i=0;i<=24;i++){const t=i/24,u=1-t,w=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];raw.push([w[0]*a.x+w[1]*p1[0]+w[2]*p2[0]+w[3]*b.x,w[0]*a.z+w[1]*p1[1]+w[2]*p2[1]+w[3]*b.z]);}}
  else{const R=N.kind==='rb'?(RB_RO+RB_RI)/2+0.6:RD_RT-4,t1=Math.atan2(a.z-N.z,a.x-N.x),t2=Math.atan2(b.z-N.z,b.x-N.x);let D=t1-t2;while(D<0.9)D+=Math.PI*2;
    raw.push([a.x,a.z],[a.x+a.tx*3,a.z+a.tz*3]);for(let t=t1-0.3;t>t1-D+0.3;t-=0.05)raw.push([N.x+Math.cos(t)*R,N.z+Math.sin(t)*R]);raw.push([b.x-b.tx*3,b.z-b.tz*3],[b.x,b.z]);
    for(let pass=0;pass<3;pass++){const o=raw;raw=[o[0]];for(let i=0;i+1<o.length;i++){const p=o[i],q=o[i+1];raw.push([p[0]*0.75+q[0]*0.25,p[1]*0.75+q[1]*0.25],[p[0]*0.25+q[0]*0.75,p[1]*0.25+q[1]*0.75]);}raw.push(o[o.length-1]);}}  // (corners rounded: Chaikin)
  const pts=[raw[0]],s=[0];for(let i=1;i<raw.length;i++){const l=Math.hypot(raw[i][0]-pts[pts.length-1][0],raw[i][1]-pts[pts.length-1][1]);if(l<0.8&&i<raw.length-1)continue;pts.push(raw[i]);s.push(s[s.length-1]+l);}
  return {N,pts,s,len:s[s.length-1],y:N.y+RD_Y,vl:N.kind==='x'?5.5:N.kind==='rb'?6:4};}
function cayOnPath(T,u,o){const s=T.s;u=clamp(u,0,T.len);let lo=0,hi=s.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(s[m]<=u)lo=m;else hi=m;}
  const A=T.pts[lo],B=T.pts[hi],f=(u-s[lo])/Math.max(1e-6,s[hi]-s[lo]),tl=Math.hypot(B[0]-A[0],B[1]-A[1])||1;
  o.x=A[0]+(B[0]-A[0])*f;o.z=A[1]+(B[1]-A[1])*f;o.y=T.y;o.tx=(B[0]-A[0])/tl;o.tz=(B[1]-A[1])/tl;o.g=0;o.vl=T.vl;return o;}
// where to go at the end of a road: any other road from that node (back the way it came only at a turning circle)
function cayChoose(E,dir,c){if(c&&c.taxi&&c.taxi.cay){const n=ctNext(c,E,dir);if(n)return n;}  // (a cab on a job follows its route: js/v2taxi.js)
  const N=cayTo(E,dir),opts=N.edges.filter(e=>e!==E).map(e=>({E:e,dir:e.a===N?1:-1}));
  return opts.length?pick(opts,R0):{E,dir:-dir};}
// d metres along a car's way ahead: the rest of its road, the junction, the next road (or, in a junction, the rest of it and the road after)
function cayAhead(c,d,o){const C=c.cay;
  if(C.mode==='road'){const rem=cayS1(C.E,C.dir)-C.s;if(d<=rem)return cayLane(C.E,cayP(C.E,C.dir,C.s+d),C.dir,o);d-=rem;
    if(d<=C.T.len)return cayOnPath(C.T,d,o);d-=C.T.len;return cayLane(C.nx.E,cayP(C.nx.E,C.nx.dir,cayS0(C.nx.E,C.nx.dir)+d),C.nx.dir,o);}
  const rem=C.T.len-C.u;if(d<=rem)return cayOnPath(C.T,C.u+d,o);d-=rem;return cayLane(C.E,cayP(C.E,C.dir,cayS0(C.E,C.dir)+d),C.dir,o);}
// the times (s from now) a car reaches points of its way through node N: its remaining approach plus the junction path
function cayTimes(c,N,v){const C=c.cay,out=[];v=Math.max(v,3);
  if(C.mode==='road'){if(cayTo(C.E,C.dir)!==N)return out;const rem=cayS1(C.E,C.dir)-C.s;for(let i=0;i<C.T.pts.length;i+=2)out.push([C.T.pts[i][0],C.T.pts[i][1],(rem+C.T.s[i])/v]);}
  else if(C.T.N===N)for(let i=0;i<C.T.pts.length;i+=2)if(C.T.s[i]>=C.u-2)out.push([C.T.pts[i][0],C.T.pts[i][1],Math.max(0,C.T.s[i]-C.u)/v]);
  return out;}
const cayClash=(A,B)=>A.some(([x,z,t])=>B.some(([x2,z2,t2])=>Math.abs(t-t2)<2.2&&Math.abs(x-x2)<3.2&&Math.abs(z-z2)<3.2));
// may car c go into the junction it's coming up to?
function cayCanGo(c){const C=c.cay,N=cayTo(C.E,C.dir),rem=cayS1(C.E,C.dir)-C.s;
  if(N.sig){const st=sigFor(N,C.E);if(st==='r')return false;if(st==='y'&&c.v*c.v/(2*CAY_BRAKE)<rem-SG_BACK-c.T.hl)return false;}  // (traffic lights: stop on red, and on amber if it can: js/v2lights.js)
  const mine=cayTimes(c,N,Math.max(c.v,4)),cl=N.sig?1:rdClass(C.E,N),eta=rem/Math.max(c.v,4);
  for(const o of CAYT){if(o===c||!o.cay)continue;const O=o.cay;
    if(O.mode==='turn'){if(O.T.N===N&&cayClash(mine,cayTimes(o,N,o.v)))return false;continue;}
    if(cayTo(O.E,O.dir)!==N)continue;const orem=cayS1(O.E,O.dir)-O.s;if(orem>45)continue;
    if(N.sig&&sigFor(N,O.E)==='r')continue;  // (those held by a red light don't count)
    const ocl=N.sig?1:rdClass(O.E,N),oeta=orem/Math.max(o.v,3);
    const first=ocl>cl||ocl===cl&&(O.go||oeta<eta-0.3||Math.abs(oeta-eta)<=0.3&&O.id<C.id);
    if(first&&cayClash(mine,cayTimes(o,N,o.v)))return false;}
  return true;}
// a new car somewhere on the network, out of your way (at least `away` m from you and 30 m along from other cars)
function caySpawn(F,away,cab,far){
  const tot=RD_EDGES.reduce((a,E)=>a+E.len,0);
  for(let tries=0;tries<(far?60:12);tries++){let r=R0()*tot,E=RD_EDGES[0];for(const e of RD_EDGES){if(r<e.len){E=e;break;}r-=e.len;}
    const dir=R0()<0.5?1:-1,s0=cayS0(E,dir),s1=cayS1(E,dir);if(s1-s0<30)continue;const s=s0+10+R0()*(s1-s0-20),p=cayLane(E,cayP(E,dir,s),dir,{});
    if(Math.hypot(p.x-F.x,p.z-F.z)<away||Math.hypot(p.x-player.x,p.z-player.z)<away||far&&Math.hypot(p.x-F.x,p.z-F.z)>far)continue;  // (far: no further than that)
    if(CAYT.some(o=>Math.hypot(o.obj.position.x-p.x,o.obj.position.z-p.z)<30))continue;
    const c=cab||R0()<CT_SHARE?makeCar(TAXI_COL,'taxi',true):makeCar(pick(CAR_COLS,R0),pickCarType(R0),true);c.src='traffic';traffic.push(c);c.obj.rotation.order='YXZ';  // (some are cabs: js/v2taxi.js)
    const nx=cayChoose(E,dir);c.cay={id:cayN++,mode:'road',E,dir,s,nx,T:turnPath(E,dir,nx.E,nx.dir),u:0,go:false,wait:0,honk:0};c.v=Math.min(E.vl[Math.round(cayP(E,dir,s)/RD_STEP)]||8,8);c.acc=0;
    cayPose(c,p);CAYT.push(c);return c;}
  return null;}
function cayPose(c,p){const lo=c.cay.lo;if(lo){p.x-=p.tz*lo;p.z+=p.tx*lo;}  // (a cab pulled in to the kerb)
  const h=Math.atan2(-p.tx,-p.tz),o=c.obj;
  if(c.cay.h!==undefined){const dh=wrapA(h-c.cay.h);c.wsteer=clamp(dh/Math.max(0.016,c.cay.dt||0.016)*c.T.hl*2/Math.max(c.v,1),-0.5,0.5);}
  c.cay.h=h;c.h=h;o.position.set(p.x,p.y,p.z);o.rotation.y=h;o.rotation.x=Math.atan(p.g||0);}
// put every cay car away (you've gone far from the island)
function cayClear(){for(const c of CAYT){const i=traffic.indexOf(c);if(i>=0){traffic.splice(i,1);disposeCar(c);}}CAYT.length=0;}
const _ca={},_cb={};
function updateCayTraffic(dt,F){
  const bx=Math.floor(F.x/CH),bz=Math.floor(F.z/CH),near=v2Tile(bx,bz);  // (anywhere among the Sunset Islands: js/v2.js)
  if(!near){if(CAYT.length&&![-3,3].some(i=>[-3,3].some(j=>v2Tile(bx+i,bz+j))))cayClear();return;}
  // cars that crashed, were taken, or recycled stop being cay traffic
  for(let i=CAYT.length-1;i>=0;i--){const c=CAYT[i];if(c.knock||c.src!=='traffic'||!c.cay){if(c.cay)c.cay=null;CAYT.splice(i,1);}}
  if(CAYT.length<cayCount())caySpawn(F,CAYT.length?160:70);
  const pc=player.car,others=[];
  for(const o of traffic)others.push(o);for(const o of freeCars)others.push(o);if(pc&&others.indexOf(pc)<0)others.push(pc);for(const o of cartObstacles())others.push(o);  // (and Azure Isle's shuttle carts: js/v2cart.js)
  const zb=TW_ZEB.filter(Z=>Z.busy>0);  // (crossings with people on them, or about to step out: js/v2town.js)
  for(const c of CAYT){const C=c.cay;C.dt=dt;const q=c.obj.position;
    // the first thing in the way along where it's going: any car close to its lane, you on foot, or a zebra crossing in use
    const ob=[];for(const o of others)if(o!==c&&Math.abs(o.obj.position.x-q.x)<50&&Math.abs(o.obj.position.z-q.z)<50&&Math.abs(o.obj.position.y-q.y)<3)ob.push(o);
    const foot=!pc&&!player.cart&&!player.inside&&!player.ship&&!player.taxi&&!player.bus&&!player.board&&!player.boat&&!player.heli&&!player.train&&!player.plane&&Math.abs(player.x-q.x)<50&&Math.abs(player.z-q.z)<50&&Math.abs(player.y-q.y)<3;
    let gap=1e9,blk=null;
    for(let k=1;k<=30&&gap>1e8;k++){const d=k*1.5;cayAhead(c,d,_ca);
      for(const o of ob)if(obbDist(_ca.x,_ca.z,o)<c.T.hw*0.85){gap=d-c.T.hl;blk=o;break;}
      if(gap>1e8&&foot&&Math.hypot(_ca.x-player.x,_ca.z-player.z)<1.5){gap=d-c.T.hl;blk='you';}
      if(gap>1e8)for(const Z of zb)if(onZeb(Z,_ca.x,_ca.z,0.8)){gap=d-c.T.hl-0.5;blk='zebra';break;}}
    // how fast it may go: the limits along the way ahead (it can brake for them), the gap, the junction's line
    let vt=1e9;for(let d=0;d<=60;d+=4){cayAhead(c,d,_cb);vt=Math.min(vt,Math.sqrt(_cb.vl*_cb.vl+2*CAY_BRAKE*0.6*d));}
    vt=Math.min(vt,gap<3?0:Math.sqrt(2*CAY_BRAKE*0.6*(gap-3)));
    if(c.taxi&&c.taxi.cay)vt=Math.min(vt,ctDrive(c,dt));else if(C.lo)C.lo=Math.max(0,C.lo-dt*0.8);  // (a cab on a job: to its spot at the kerb, js/v2taxi.js)
    if(C.mode==='road'){const rem=cayS1(C.E,C.dir)-C.s;
      const sg=cayTo(C.E,C.dir).sig;  // (a crossroads with lights: decide further out, wait at the stop line behind the zebra, never give up on a red)
      if(!C.go&&rem<(sg?40:CAY_DECIDE)){C.go=cayCanGo(c)||C.wait>(sg?90:12);if(!C.go){vt=Math.min(vt,Math.sqrt(2*CAY_BRAKE*Math.max(0,rem-(sg?SG_BACK+c.T.hl:1.2))));if(c.v<0.5)C.wait+=dt;}}}
    // held up by you or a car left in the road: honk now and then
    if(c.v<0.3&&gap<12&&(blk==='you'||blk===pc||blk&&blk.src==='free')){C.honk+=dt;if(C.honk>3.5){C.honk=-3-R0()*4;carHorn(q,c.T.pitch,R0()<0.5);}}else if(C.honk>0)C.honk=0;
    const v0=c.v;c.v=c.v<vt?Math.min(vt,c.v+CAY_ACC*dt):Math.max(vt,c.v-(c.v-vt>3?8:CAY_BRAKE)*dt);c.v=Math.max(0,c.v);c.acc=(c.v-v0)/Math.max(dt,1e-3);
    // move along
    if(C.mode==='road'){C.s+=c.v*dt;const end=cayS1(C.E,C.dir);
      if(C.s>=end){if(!C.go){C.s=end;c.v=0;}else{C.mode='turn';C.u=C.s-end;C.E=C.nx.E;C.dir=C.nx.dir;C.go=false;C.wait=0;}}}
    else{C.u+=c.v*dt;
      if(C.u>=C.T.len){C.mode='road';C.s=cayS0(C.E,C.dir)+(C.u-C.T.len);C.nx=cayChoose(C.E,C.dir,c);C.T=turnPath(C.E,C.dir,C.nx.E,C.nx.dir);}}
    cayPose(c,C.mode==='road'?cayLane(C.E,cayP(C.E,C.dir,C.s),C.dir,_ca):cayOnPath(C.T,C.u,_ca));}}
export {CAY_LANE,CAY_SEE,CAY_DECIDE,CAY_ACC,CAY_BRAKE,CAY_MID,CAY_V,CAYT,cayN,cayCount,cayLane,cayS0,cayS1,cayP,cayTo,
  turnPath,cayOnPath,cayChoose,cayAhead,cayTimes,cayClash,cayCanGo,caySpawn,cayPose,cayClear,_ca,_cb,updateCayTraffic};

/* ---------- buses that come and go at their depot ---------- */
import {CH,R0} from './util.js';
import {chunks} from './world.js';
import {chooseNext,freeCars,legLen,tPose,traffic} from './cars.js';
import {BUSES,BUS_LINES,BUS_V} from './bus.js';
import {DEPOTS,depotT} from './depots.js';
import {interPath} from './intercity.js';
import {player} from './player.js';
// A city's buses don't only appear on their lines: they set out from their depot and go back to it (the owner,
// 2026-12-13). Each city bus line has a depot (L.depot, js/depots.js). While you're near a two-block depot
// (DPR_NEAR), a few of its lines' buses stand ready in a row on the lane across its back block; every so often the
// front one pulls out through the east gate, drives to its line showing NOT IN SERVICE and takes up service there;
// and every so often a bus of one of its lines that's on the road near by leaves its line, drives to the west gate,
// pulls in and joins the back of the row. The number of buses never changes: they're the same ones the lines have.
// Inside the depot a bus isn't traffic (c.sched: updateTraffic leaves it alone) but a bead on one path (drPath: in at
// the west gate, along the lane, out at the east gate), c.dr = {D, s (how far along it), v, t (how long it has
// stood), out, go}. On the road to or from the depot it's traffic as usual with c.bus.dead = {path (the streets
// still to take), k, join (the street of its line it takes up) or gate (the depot it's bound for)}: busChooseNext,
// busTurned and busDrive (js/bus.js) follow that. Away from you none of this runs: the buses are all on their lines.
const DPR_NEAR=260,DPR_FAR=330,DPR_SLOTS=[56.7,41.7,26.7],DPR_HOLD=64,DPR_V=4.5;  // (slots: where the ready buses stand, along the path; hold: where one waits for a gap before the pavement)
// the way through a depot, in the world: points [x, z, plan x] with the distance along
function drPath(D){if(D.runPath)return D.runPath;const T=depotT(D),pts=[],add=(x,z)=>{const [a,b]=T(x,z);pts.push([D.x+a,D.z+b,x]);};
  for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;add(-27-10*Math.cos(t),-70-10*Math.sin(t));}
  for(let x=-25;x<=25;x+=2)add(x,-80);
  for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;add(27+10*Math.sin(t),-70-10*Math.cos(t));}
  const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  return D.runPath={pts,cum,L:cum[cum.length-1]};}
// the way out of the garage's first bay (kept empty of parked buses: depotBack) onto the lane: straight out of the door,
// a quarter turn left; join: where on the main path it comes out
function drShed(D){if(D.shedPath)return D.shedPath;const T=depotT(D),pts=[],add=(x,z)=>{const [a,b]=T(x,z);pts.push([D.x+a,D.z+b,x]);};
  for(let z=-104;z<-90;z+=2)add(-24,z);
  for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;add(-14-10*Math.cos(t),-90+10*Math.sin(t));}
  const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  return D.shedPath={pts,cum,L:cum[cum.length-1],join:Math.PI*5+13};}
// a point on the way of the bus with run state d, `ahead` metres on from where it is (d.pre: still coming out of the garage)
function drOf(d,ahead,out){const s=d.s+ahead,Q=d.pre;if(Q&&s<Q.join)return drAt(d.D,s-Q.join+Q.L,out,Q);return drAt(d.D,s,out);}
function drAt(D,s,out,P=drPath(D)){const {pts,cum}=P;s=Math.min(Math.max(s,0),P.L-1e-3);let i=1;while(cum[i]<s)i++;
  const a=pts[i-1],b=pts[i],t=(s-cum[i-1])/(cum[i]-cum[i-1]),px=a[2]+(b[2]-a[2])*t;
  out.x=a[0]+(b[0]-a[0])*t;out.z=a[1]+(b[1]-a[1])*t;out.fx=b[0]-a[0];out.fz=b[1]-a[1];out.y=0.24*Math.min(1,Math.max(0,1-(Math.abs(px)-33.9)/2.5));return out;}
const _drp={},_drq={};
function drPose(c){const d=c.dr,q=drOf(d,0,_drp);c.h=Math.atan2(-q.fx,-q.fz);c.obj.position.set(q.x,q.y,q.z);c.obj.rotation.y=c.h;c.obj.visible=true;c.v=d.v;}
// a bus back in plain service somewhere on its line, out of sight
function drRelease(c,F){const b=c.bus;if(!b)return;const L=b.line,n=L.nodes.length;let bi=0,bd=-1;
  for(let k=0,st=(R0()*n)|0;k<n;k++){const i=(st+k)%n,x=L.nodes[i][0]*CH,z=L.nodes[i][1]*CH,d=Math.min(Math.hypot(x-F.x,z-F.z),400)-(BUSES.some(o=>o!==c&&Math.hypot(o.obj.position.x-x,o.obj.position.z-z)<120)?150:0);if(d>bd){bd=d;bi=i;}}
  c.sched=false;c.dr=null;b.dead=null;b.at=null;b.served=null;b.dwell=0;b.i=bi;
  Object.assign(c,{mode:'road',node:L.nodes[bi].slice(),d:L.dirs[bi].slice(),s:8,cruise:L.v||BUS_V,v:0,stuck:0,ignore:0,lo:0,loT:0,lov:0,busLo:null,held:0,link:null});chooseNext(c);tPose(c);}
// a bus put straight into the ready row (as you come near a depot: one from far off down its line)
// (shed: instead it starts inside the garage and drives out to the row: while you're there, that's where buses come from)
function drSeed(D,F,shed){const R=D.run,lines=BUS_LINES.filter(L=>L.ok&&!L.inter&&L.depot===D);if(!lines.length)return;
  for(let i=0;i<(shed?1:2);i++){const L=lines[(R0()*lines.length)|0];let best=null,bd=DPR_NEAR;
    for(const c of BUSES){if(c.bus.line!==L||c.bus.dead||c.sched||c.dr||player.bus&&player.bus.c===c)continue;const d=Math.hypot(c.obj.position.x-F.x,c.obj.position.z-F.z);if(d>bd){bd=d;best=c;}}
    if(!best)continue;const c=best;c.sched=true;c.busLo=null;c.lo=c.loT=0;c.bus.dead={depot:D};c.bus.at=null;c.bus.served=null;c.dr=shed?{D,s:drShed(D).join-drShed(D).L,v:0,t:0,pre:drShed(D)}:{D,s:DPR_SLOTS[R.q.length],v:0,t:R0()*15};R.q.push(c);drPose(c);}}
// how a bus of line L gets from the depot's east gate to its line: the streets to take, and the street of the line it joins
function drRoute(D,L){const M=D.routes||(D.routes=new Map());if(M.has(L))return M.get(L);const E=D.exit,end=[E.node[0]+E.d[0],E.node[1]+E.d[1]];let best=null;
  const on=L.nodes.findIndex((n,i)=>n[0]===E.node[0]&&n[1]===E.node[1]&&L.dirs[i][0]===E.d[0]&&L.dirs[i][1]===E.d[1]);
  if(on>=0)best={path:[],join:on};
  else for(const i of L.nodes.map((n,i)=>i).sort((a,b)=>Math.abs(L.nodes[a][0]-end[0])+Math.abs(L.nodes[a][1]-end[1])-Math.abs(L.nodes[b][0]-end[0])-Math.abs(L.nodes[b][1]-end[1])).slice(0,6)){
    const B={node:L.nodes[i],d:L.dirs[i]},p=interPath(E,B);if(p&&(!best||p.length<best.path.length+1))best={path:[...p.slice(1),B],join:i};}
  M.set(L,best);return best;}
// the front bus leaves: traffic again from the east gate, off to its line
function drLeave(c,D){const R=D.run,b=c.bus,E=D.exit,rt=drRoute(D,b.line);R.q.splice(R.q.indexOf(c),1);c.sched=false;c.dr=null;
  Object.assign(c,{mode:'road',node:E.node.slice(),d:E.d.slice(),s:E.s,cruise:b.line.v||BUS_V,v:3,stuck:0,ignore:0,lo:0,loT:0,lov:0,busLo:null,held:0,link:null});
  if(rt&&rt.path.length)b.dead={path:rt.path.slice(),k:0,join:rt.join};else{b.dead=null;if(rt)b.i=rt.join;}
  b.at=null;b.served=null;chooseNext(c);tPose(c);}
// call a bus in from the road: one of the depot's lines' buses near by, if there's a way from where it is to the west gate
function drCall(D,F){const R=D.run,bx=(D.back[0]+0.5)*CH,bz=(D.back[1]+0.5)*CH,G=D.enter,L=[];
  for(const c of BUSES){const b=c.bus;if(b.line.depot!==D||b.line.inter||b.dead||b.at||c.sched||c.dr||c.mode!=='road'||c.link||c.busLo||c.lo||c.s>legLen(c)-34||player.bus&&player.bus.c===c)continue;
    const d=Math.hypot(c.obj.position.x-bx,c.obj.position.z-bz);if(d<520&&d>70)L.push([d,c]);}
  L.sort((a,b)=>a[0]-b[0]);
  for(const [,c] of L.slice(0,4)){const here=c.node[0]===G.node[0]&&c.node[1]===G.node[1]&&c.d[0]===G.d[0]&&c.d[1]===G.d[1];
    let path;if(here){if(c.s>G.s-12)continue;path=[];}else{const p=interPath({node:c.node,d:c.d},G);if(!p||p.length>10)continue;path=[...p.slice(1),{node:G.node,d:G.d}];}
    c.bus.dead={path,k:0,gate:D};c.bus.served=null;chooseNext(c);R.call=c;return;}}
// a bus that has drawn up at the west gate (busDrive, js/bus.js): into the depot, or back to its line if there's no room now
function depotArrive(c,D,F){const R=D.run;if(R&&R.call===c)R.call=null;
  if(!R||!R.on||R.q.length>=DPR_SLOTS.length){drRelease(c,F);return;}
  c.sched=true;c.busLo=null;c.lo=c.loT=0;c.bus.dead={depot:D};c.dr={D,s:0,v:0,t:0};R.q.push(c);drPose(c);}
// is the street's lane clear for a bus to pull out at the east gate?
function drGap(D){const q=drAt(D,1e9,_drq),[dx,dz]=D.exit.d,busy=p=>{const ax=p.x-q.x,az=p.z-q.z,al=ax*dx+az*dz,la=Math.abs(ax*dz-az*dx);return la<4.5&&al>-30&&al<12;};
  for(const o of traffic)if(o&&!o.dr&&busy(o.obj.position))return false;
  for(const o of freeCars)if(busy(o.obj.position))return false;
  return !(player.car&&busy(player.car.obj.position));}
// is anything in a bus's way just ahead of it on the path (you, your car, a car left in the yard)?
function drBlocked(c){const d=c.dr,q=drOf(d,8.5,_drq),near=(p,r)=>Math.hypot(p.x-q.x,p.z-q.z)<r;
  if(player.car?near(player.car.obj.position,4.5):!player.inside&&!player.bus&&near(player,2.6))return true;
  for(const o of freeCars)if(near(o.obj.position,4))return true;
  if(d.s>DPR_HOLD)for(const o of traffic)if(o&&o!==c&&!o.dr&&near(o.obj.position,4.5))return true;
  return false;}
function drStep(D,dt,F){const R=D.run,P=drPath(D);
  for(const c of R.q)if(!c.bus||!c.dr||player.car===c){c.sched=false;c.dr=null;}  // (you've taken it)
  R.q=R.q.filter(c=>c.dr);
  if(R.call&&(!R.call.bus||!R.call.bus.dead||!R.call.bus.dead.gate))R.call=null;
  // time for the front one to go, or for one to come in
  if((R.T-=dt)<=0){const c=R.q[0];R.T=5;if(c&&!c.dr.out&&c.dr.t>10&&Math.abs(c.dr.s-DPR_SLOTS[0])<0.5){c.dr.out=true;R.T=35+R0()*45;}}
  if((R.callT-=dt)<=0){R.callT=30+R0()*40;if(!R.call&&R.q.length<DPR_SLOTS.length)drCall(D,F);}
  // the row is empty: before long one comes out of the garage (not while you're standing at its door)
  if(R.q.length)R.shedT=25+R0()*30;else if((R.shedT-=dt)<=0){R.shedT=20;const q=drAt(D,0,_drq,drShed(D));if(Math.hypot(q.x-F.x,q.z-F.z)>30)drSeed(D,F,true);}
  const lead=R.q[0]&&R.q[0].dr.out?1:0;
  R.q.forEach((c,i)=>{const d=c.dr;let goal=d.out?(d.go?P.L:DPR_HOLD):DPR_SLOTS[Math.max(0,i-lead)];
    if(i>0)goal=Math.min(goal,R.q[i-1].dr.s-14.5);
    if(d.out&&!d.go&&d.s>DPR_HOLD-0.6&&drGap(D)){d.go=true;goal=P.L;}
    const left=Math.max(0,goal-d.s),inArc=d.s<16.5||d.s>P.L-18||!!d.pre;
    d.v=drBlocked(c)?Math.max(0,d.v-6*dt):Math.min(d.v+1.3*dt,inArc?3:DPR_V,Math.sqrt(3*left));
    d.s+=d.v*dt;d.t=d.v<0.05?d.t+dt:0;if(d.pre&&d.s>=d.pre.join)d.pre=null;drPose(c);});
  const c=R.q[0];if(c&&c.dr.out&&c.dr.s>=P.L-0.05)drLeave(c,D);}
function updateDepotRuns(dt,F){
  for(const D of DEPOTS){if(!D.big)continue;const R=D.run||(D.run={q:[],T:8+R0()*10,callT:15+R0()*25,shedT:20,call:null,on:false});
    const bx=(D.back[0]+0.5)*CH,bz=(D.back[1]+0.5)*CH,d=Math.hypot(bx-F.x,bz-F.z),loaded=chunks.has(D.back+'')&&chunks.has(D.cx+','+D.cz);
    if(!loaded||d>(R.on?DPR_FAR:DPR_NEAR)){
      if(R.on){for(const c of R.q)if(c.bus)drRelease(c,F);R.q=[];R.on=false;
        if(R.call&&R.call.bus&&R.call.bus.dead&&Math.hypot(R.call.obj.position.x-F.x,R.call.obj.position.z-F.z)>DPR_NEAR)drRelease(R.call,F);
        R.call=null;}
      continue;}
    if(!R.on){R.on=true;drSeed(D,F);}
    drStep(D,dt,F);}}
export {DPR_NEAR,DPR_FAR,DPR_SLOTS,DPR_HOLD,DPR_V,drPath,drShed,drOf,drAt,drPose,drRelease,drSeed,drRoute,drLeave,drCall,depotArrive,
  drGap,drBlocked,drStep,updateDepotRuns,_drp,_drq};

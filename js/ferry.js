/* ---------- the Sunset Cay ferry ---------- */
import * as THREE from 'three';
import {CH,NEW_WORLD,OLD_WORLD,clamp,hash2,rng,smooth} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {groundY} from './world.js';
import {SEA_Y} from './coast.js';
import {STRUCTS} from './pier.js';
import {bakePerson,clockStr,sailNow,shipHorn,shipToWorld,wakeTex} from './cruise.js';
import {signText} from './depots.js';
import {glassMat} from './railkit.js';
import {player} from './player.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {downQuad} from './interiors.js';
import {toast} from './save.js';
import {seat} from './seats.js';
// Four fast passenger ferries between a jetty at East Point (Pocket Island's south-east corner) and one on Sunset
// Cay's west coast. A departure from each end every 3 game hours, on the hour (00:00, 03:00 ...); a crossing takes
// FERRY.cross game minutes (= real seconds), then a ferry stands at the far jetty for FERRY.dwell. Where a ferry is
// comes only from the clock (ferryAt), like the cruise ships, so they keep time when you hold T or sleep.
// The ferries are double-ended (the bridge in the middle, the same at both ends), so they never turn round: they
// always point east (FH) and run astern going back to East Point. Each way keeps to its own side of the route
// (FERRY.lane), so ferries meeting mid-sea pass well apart.
// No screen fade and no ticket: a docked ferry's gate is open, and you walk aboard over the gangway from the
// pontoon. Stepping into its footprint puts you in its frame (player.ship, walked like a cruise ship: shipStep in
// js/cruise.js, with the ferry's own decks, stairs and seats in F.int and F.seats); walking out through the gate
// while it's docked puts you back on the jetty.
// Jetties are structures (STRUCTS, js/pier.js), built the first time you come within 900 m; East Point's promenade
// opens its railing for it (coastBlock: ferryJettyBlock).
const FERRY={loop:720,cross:300,dwell:60,acc:0.5,lane:32};
const FY=1.4,FHL=22,FHW=5.5,FCAB=4.2,FCZ=13,FUP=FY+2.8;  // main deck height, half length and width; the cabin's half width and length; the upper deck
const FH=-Math.PI/2;  // a ferry's heading: always east
const JT={L1:100,P0:100,P1:140,PW:4.5,DW:2};  // a jetty: its deck to L1 (half width DW), the pontoon from P0 to P1 (half width PW)
const FBERTH_U=120,FBERTH_V=JT.PW+0.6+FHW;  // a docked ferry's middle: along the pontoon, and out from the jetty's middle line
// u along a jetty (out to sea), v across; a jetty at East Point points east (d 1), Sunset Cay's west (d -1)
const JETTIES=[
  {id:'ep',name:'East Point',dest:'Sunset Cay',x:8417.5,z:-120,d:1,wall:true},   // (from the promenade's sea wall, mid-block 105, -2)
  {id:'sc',name:'Sunset Cay',dest:'East Point',x:13670,z:-1700,d:-1,wall:false}];  // (from the beach, 25 m inland)
const jW=(J,u,v)=>[J.x+J.d*u,J.z+J.d*v];
const berthOf=J=>jW(J,FBERTH_U,-J.d*FBERTH_V);  // (on the north side of the pontoon at both ends)
const jettyGateOf=J=>jW(J,FBERTH_U,-J.d*JT.PW);  // the gap in the pontoon's railing, by the ferry's gate
for(const J of JETTIES){Object.assign(J,{raised:[],boxes:[],lamps:[],seats:[],built:false,gateBox:null,gateM:null});
  const [ax,az]=jW(J,-2,-JT.PW-14),[bx,bz]=jW(J,JT.P1+2,JT.PW+14);
  J.near=(x,z)=>x>Math.min(ax,bx)&&x<Math.max(ax,bx)&&z>Math.min(az,bz)&&z<Math.max(az,bz);if(OLD_WORLD||J.id==='sc')STRUCTS.push(J);}
// (in the new world, until its ferries come (Phase S): no ferries and no East Point; Sunset Cay's jetty stays, its gate shut)
// the shore block whose promenade the East Point jetty starts from (its railing opens: js/coast.js)
const ferryJettyBlock=(cx,cz)=>cx===Math.floor(JETTIES[0].x/CH)&&cz===Math.floor(JETTIES[0].z/CH);

/* the route */
// East Point to Sunset Cay, keeping `side` (1 right, -1 left of that way) of the middle line: a smooth S (a cubic
// Bezier) from one berth to the other, leaving and arriving heading east, eased onto its side over the first and
// last 600 m; its speed worked out so a crossing takes FERRY.cross with an even speed-up and slow-down
function ferryPath(side){
  const [ax,az]=berthOf(JETTIES[0]),[bx,bz]=berthOf(JETTIES[1]),K=1500,N=900,B=(t,a,b,c,d)=>{const u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;};
  const mid=[];for(let i=0;i<=N;i++){const t=i/N;mid.push([B(t,ax,ax+K,bx-K,bx),B(t,az,az,bz,bz)]);}
  const len0=[0];for(let i=1;i<=N;i++)len0.push(len0[i-1]+Math.hypot(mid[i][0]-mid[i-1][0],mid[i][1]-mid[i-1][1]));
  const L0=len0[N],pts=mid.map(([x,z],i)=>{const a=mid[Math.max(0,i-1)],b=mid[Math.min(N,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),
    e=smooth(0,600,len0[i])*smooth(0,600,L0-len0[i])*FERRY.lane*side;return [x-dz/l*e,z+dx/l*e];});  // (right of a way (dx, dz) is (-dz, dx))
  const s=[0];for(let i=1;i<=N;i++)s.push(s[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const len=s[N],C=FERRY.cross,a=FERRY.acc,disc=C*C-4*len/a,vmax=disc>0?(C-Math.sqrt(disc))*a/2:len/C*1.2;
  return {pts,s,len,vmax,ta:vmax/a};}
const FPATH=[ferryPath(1),ferryPath(-1)];  // [0] out to Sunset Cay, [1] back (driven from its far end)
// where along a crossing t seconds after leaving (back: from the far end), its heading (always the way East Point
// to Sunset Cay: the hull doesn't turn round) and speed
function ferryPathAt(P,t,back,out){
  const C=FERRY.cross,a=FERRY.acc,vm=P.vmax,ta=P.ta;
  let d,v;if(t<ta){d=0.5*a*t*t;v=a*t;}else if(t<C-ta){d=0.5*a*ta*ta+vm*(t-ta);v=vm;}else{const r=C-t;d=P.len-0.5*a*r*r;v=a*r;}
  d=clamp(d,0,P.len);if(back)d=P.len-d;
  let lo=0,hi=P.s.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(P.s[m]<=d)lo=m;else hi=m;}
  const f=(d-P.s[lo])/Math.max(1e-6,P.s[hi]-P.s[lo]),A=P.pts[lo],B=P.pts[hi];
  out.x=A[0]+(B[0]-A[0])*f;out.z=A[1]+(B[1]-A[1])*f;out.h=Math.atan2(-(B[0]-A[0]),-(B[1]-A[1]));out.v=v;return out;}
// where a ferry is now: position, heading, speed, the jetty it stands at (or null at sea), when it sails or arrives
function ferryAt(F,out){
  const L=FERRY.loop,half=L/2,C=FERRY.cross,now=sailNow(),ph=((now-F.off)%L+L)%L;
  if(ph<C){ferryPathAt(FPATH[0],ph,false,out);out.dock=null;out.to=JETTIES[1];out.arrive=now+C-ph;}
  else if(ph<half){ferryPathAt(FPATH[0],C,false,out);out.v=0;out.dock=JETTIES[1];out.to=JETTIES[0];out.depart=now+half-ph;}
  else if(ph<half+C){ferryPathAt(FPATH[1],ph-half,true,out);out.v=-out.v;out.dock=null;out.to=JETTIES[0];out.arrive=now+half+C-ph;}  // (astern)
  else{ferryPathAt(FPATH[1],C,true,out);out.v=0;out.dock=JETTIES[0];out.to=JETTIES[1];out.depart=now+L-ph;}
  out.depart=Math.round(out.depart);out.arrive=Math.round(out.arrive);  // (on the minute: clockStr rounds down)
  return out;}
// the next departure from a jetty (game minutes into the day, may run past midnight)
const ferryNext=J=>{const now=sailNow(),step=FERRY.loop/4;return Math.ceil((now+0.01)/step)*step;};

/* the ferry: a double-ended fast passenger ferry, 44 x 11 m, in its own frame facing -z */
const F_WH=0xf4f4f0,F_CORAL=0xf07a4a,F_GOLD=0xf2b33d,F_NAVY=0x1d2f5a,F_DECK=0x8d9a8a,F_SEAT=0x2f6fb3,F_RAIL=0xd8d2c4;
function ferryModel(seed){
  const r=rng(seed),P=new GB(),G=new GB(),GL=new GB(),boxes=[],surfs=[],ceils=[],lamps=[],seats=[];
  const solidB=(x0,z0,x1,z1,top,bot)=>boxes.push([x0,z0,x1,z1,top,bot]);
  // the hull: bands from the keel up (navy below the waterline, white, a coral and a gold stripe), narrowing in steps at both ends
  const band=(y0,y1,col,o=0)=>{P.box(0,y0,0,2*FHW+o,y1-y0,2*(FHL-4)+o,col);
    for(const s of [-1,1])for(let i=0;i<4;i++){const w=FHW*(1-0.13*(i+1)**1.25),y=y0+(y1-y0>1?0.25*(i+1)**1.2:0);if(y>=y1)continue;P.box(0,y,s*(FHL-3.5+i),2*w+o,y1-y,1,col);}};
  band(SEA_Y-1.1,SEA_Y+0.3,F_NAVY);band(SEA_Y+0.3,FY-0.12,F_WH,-0.02);band(FY-1.15,FY-0.8,F_CORAL,0.04);band(FY-0.8,FY-0.66,F_GOLD,0.04);
  // the main deck, with a rail all round and the gate (starboard, +x, midships) where the gangway comes
  P.box(0,FY-0.12,0,2*FHW-0.1,0.12,39,F_DECK);surfs.push({x0:-5.3,z0:-19.5,x1:5.3,z1:19.5,y:FY},{x0:5.2,z0:-1.3,x1:5.7,z1:1.3,y:FY});
  const rail=(x0,z0,x1,z1,y)=>{const sx=Math.max(0.08,Math.abs(x1-x0)),sz=Math.max(0.08,Math.abs(z1-z0)),mx=(x0+x1)/2,mz=(z0+z1)/2;
    P.box(mx,y,mz,sx,1,sz,F_RAIL);P.box(mx,y+1,mz,sx+0.06,0.07,sz+0.06,0x8a5a3a);
    solidB(Math.min(x0,x1)-0.05,Math.min(z0,z1)-0.05,Math.max(x0,x1)+0.05,Math.max(z0,z1)+0.05,y+1.2,y-0.1);};
  rail(-5.3,-19.5,-5.3,19.5,FY);rail(5.3,-19.5,5.3,-1.25,FY);rail(5.3,1.25,5.3,19.5,FY);rail(-5.3,-19.5,5.3,-19.5,FY);rail(-5.3,19.5,5.3,19.5,FY);
  for(const z of [-1.25,1.25])P.box(5.3,FY,z,0.14,1.15,0.14,F_GOLD);  // (the gate's posts)
  const gate=[5.15,-1.25,5.65,1.25,FY+1.2,FY-0.1];  // (shut at sea: F.int gets it while the ferry's away from a jetty)
  // the cabin: windows all round, doors on both sides by the middle and at both ends
  const wall=(ax,c,a0,a1,y,h,gaps)=>{let a=a0;const segs=[];for(const [g0,g1] of gaps.concat([[a1,a1]])){if(g0-a>0.01)segs.push([a,g0]);a=g1;}
    const bx=(m,yy,hh,len,col,gb=P,t=0.3)=>ax==='z'?gb.box(c,yy,m,t,hh,len,col):gb.box(m,yy,c,len,hh,t,col);
    for(const [s0,s1] of segs){solidB(...(ax==='z'?[c-0.17,s0,c+0.17,s1]:[s0,c-0.17,s1,c+0.17]),y+h,y-0.1);
      bx((s0+s1)/2,y,0.9,s1-s0,F_WH);const n=Math.max(1,Math.round((s1-s0)/2.2));
      for(let i=0;i<=n;i++)bx(s0+(s1-s0)*i/n,y+0.9,1.4,0.35,F_WH,P,0.34);
      for(let i=0;i<n;i++)bx(s0+(s1-s0)*(i+0.5)/n,y+0.9,1.4,(s1-s0)/n,0,GL,0.06);}
    bx((a0+a1)/2,y+2.3,h-2.3,a1-a0,F_WH);};
  wall('z',-FCAB,-FCZ,FCZ,FY,2.8,[[-1.2,1.2]]);wall('z',FCAB,-FCZ,FCZ,FY,2.8,[[-1.2,1.2]]);
  wall('x',-FCZ,-FCAB,FCAB,FY,2.8,[[-0.9,0.9]]);wall('x',FCZ,-FCAB,FCAB,FY,2.8,[[-0.9,0.9]]);
  P.box(0,FY,0,2*FCAB-0.3,0.02,2*FCZ-0.3,0x34506e);  // carpet
  downQuad(G,-FCAB,-FCZ,FCAB,FCZ,FUP-0.16,0xd8d2c4);ceils.push([-FCAB,-FCZ,FCAB,FCZ,FUP-0.16]);
  for(const z of [-7,7])lamps.push([0,FUP-0.4,z,9,0.32]);
  // seats in rows of three either side of the aisle, facing the nearer end; some with passengers
  const seatRow=(cx,z,fz,y)=>{P.box(cx,y,z,2.7,0.45,0.55,F_SEAT);P.box(cx,y+0.45,z-fz*0.24,2.7,0.55,0.1,F_SEAT);solidB(cx-1.35,z-0.3,cx+1.35,z+0.3,y+1.0,y-0.1);
    for(const dx of [-0.9,0,0.9]){const st={x:cx+dx,z:z+fz*0.05,y,top:y+0.45,fx:0,fz,pose:'sit',who:null};
      if(r()<0.3){st.who='npc';bakePerson(P,st.x,y,st.z,0,fz,'sit',r,false,0.45);}seats.push(st);}};
  for(const s of [-1,1])for(let i=0;i<4;i++){const z=s*(3.6+i*2.3);for(const cx of [-2.3,2.3])seatRow(cx,z,s,FY);}
  // the upper deck on the cabin roof: a rail round it, open over the stairs; benches along both sides looking out
  P.box(0,FUP-0.15,0,2*FCAB+0.3,0.15,2*FCZ+0.3,0xe4e4e0);surfs.push({x0:-FCAB,z0:-FCZ,x1:FCAB,z1:FCZ,y:FUP});
  rail(-FCAB+0.1,-FCZ,-FCAB+0.1,FCZ,FUP);rail(FCAB-0.1,-FCZ,FCAB-0.1,FCZ,FUP);
  rail(-FCAB,FCZ-0.1,1.15,FCZ-0.1,FUP);rail(2.65,FCZ-0.1,FCAB,FCZ-0.1,FUP);rail(-FCAB,-FCZ+0.1,-2.65,-FCZ+0.1,FUP);rail(-1.15,-FCZ+0.1,FCAB,-FCZ+0.1,FUP);
  for(const sx of [-1,1])for(const z of [-9,-5.5,5.5,9]){const x=sx*(FCAB-0.9);P.box(x,FUP,z,0.5,0.45,2.6,0x8a5a3a);P.box(x-sx*0.22,FUP+0.45,z,0.08,0.5,2.6,0x8a5a3a);solidB(x-0.3,z-1.3,x+0.3,z+1.3,FUP+0.95,FUP-0.1);
    for(const dz of [-0.75,0.75]){const st={x:x+sx*0.05,z:z+dz,y:FUP,top:FUP+0.45,fx:sx,fz:0,pose:'sit',who:null};if(r()<0.25){st.who='npc';bakePerson(P,st.x,FUP,st.z,sx,0,'sit',r,false,0.45);}seats.push(st);}}
  for(const z of [-8,8])lamps.push([0,FUP+2.4,z,11,0.28]);
  // the stairs up, one at each end (outside the cabin's end doors, to one side)
  const stairs=(x0,x1,zb,zt,y0,y1)=>{const n=Math.round((y1-y0)/0.19);
    for(let i=0;i<n;i++){const t0=zb+(zt-zb)*i/n,t1=zb+(zt-zb)*(i+1)/n;P.box((x0+x1)/2,y0,(t0+t1)/2,x1-x0,(y1-y0)*(i+1)/n,Math.abs(t1-t0),i&1?0x9aa3a0:0x8d9693);}
    surfs.push({x0,z0:Math.min(zb,zt),x1,z1:Math.max(zb,zt),ax:'z',b:zb,t:zt,y0,y1,n});};
  stairs(1.2,2.6,19,FCZ,FY,FUP);stairs(-2.6,-1.2,-19,-FCZ,FY,FUP);
  rail(1.15,FCZ,1.15,19,FY);rail(-1.15,-19,-1.15,-FCZ,FY);  // (a rail on the open side of each flight)
  // the wheelhouse in the middle of the upper deck, a mast with navigation lights
  P.box(0,FUP,0,4.4,1.0,5.2,F_WH);GL.box(0,FUP+1.0,0,4.42,1.0,5.22,0);P.box(0,FUP+2.0,0,4.8,0.25,5.6,F_WH);solidB(-2.3,-2.7,2.3,2.7,FUP+2.3,FUP-0.1);
  P.box(0,FUP+2.25,0,0.16,2.6,0.16,0xcfd3d6);P.box(-0.9,FUP+3.6,0,1.8,0.08,0.08,0xcfd3d6);P.box(0.9,FUP+3.6,0,1.8,0.08,0.08,0xcfd3d6);
  G.box(-2.45,FUP+1.5,0,0.12,0.16,0.3,0xff3030);G.box(2.45,FUP+1.5,0,0.12,0.16,0.3,0x30ff60);G.box(0,FUP+4.85,0,0.18,0.18,0.18,0xffffff);
  for(const s of [-1,1])G.box(0,FY+1.6,s*19.7,0.3,0.2,0.08,0xffffff);  // (stern / bow lights: either end can lead)
  for(const s of [-1,1])lamps.push([0,FY+2.6,s*17,10,0.3]);
  // life rings on the rails, a bit of colour
  for(const [x,z] of [[-5.33,-16],[-5.33,16],[5.33,-16],[5.33,16]])P.box(x,FY+0.35,z,0.12,0.6,0.6,0xff6a2a);
  return {P,G,GL,boxes,surfs,ceils,lamps,seats,gate};}

/* the ferries */
const FERRIES=['Coral Spirit','Sea Lark','Island Star','Sundancer'].map((name,k)=>({name,off:k*FERRY.loop/4,ferry:true,viewD:70,viewY:4}));
function buildFerries(){
  const tex=wakeTex();
  for(const F of FERRIES){const m=ferryModel(hash2(F.name.length,F.off+7));
    const g=new THREE.Group(),pm=new THREE.Mesh(m.P.build(),propMat),gm=new THREE.Mesh(m.G.build(),glowMat),glm=new THREE.Mesh(m.GL.build(),glassMat);pm.castShadow=true;pm.receiveShadow=true;
    const wm=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:0}),wake=new THREE.Mesh(new THREE.PlaneGeometry(14,70),wm);
    wake.rotation.x=-Math.PI/2;wake.position.set(0,SEA_Y+0.05,FHL+33);g.add(pm,gm,glm,wake);scene.add(g);
    Object.assign(F,{g,wake,base:m.boxes,gate:m.gate,int:{surfs:m.surfs,boxes:m.boxes.concat([m.gate]),ceils:m.ceils,ceil:1e9},seats:m.seats,lampsLocal:m.lamps,
      x:0,z:0,h:FH,v:0,dock:null,wasDock:undefined,raised:[],boxes:[],lamps:[],built:true,near:()=>false});
    STRUCTS.push(F);}}  // (only for its night lights)

/* the jetties */
// built in world coordinates through the jetty's frame (u out to sea, v across); boxes stay axis-aligned since a
// jetty points east or west
function buildJetty(J){
  const P=new GB(),G=new GB(),r=rng(hash2(J.x|0,J.z|0)),d=J.d;
  const W=(u,v)=>jW(J,u,v),box=(u0,u1,v0,v1,y,h,col)=>{const [x0,z0]=W(u0,v0),[x1,z1]=W(u1,v1);P.box((x0+x1)/2,y,(z0+z1)/2,Math.abs(x1-x0),h,Math.abs(z1-z0),col);return [Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1)];};
  const sol=(u0,u1,v0,v1,top,bot=-9)=>{const [x0,z0]=W(u0,v0),[x1,z1]=W(u1,v1);J.boxes.push([Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1),top,bot]);};
  const flat=(u0,u1,v0,v1,y)=>{const [x0,z0]=W(u0,v0),[x1,z1]=W(u1,v1);J.raised.push({x0:Math.min(x0,x1),z0:Math.min(z0,z1),x1:Math.max(x0,x1),z1:Math.max(z0,z1),y});};
  const railU=(u0,u1,v,y)=>{box(u0,u1,v-0.04,v+0.04,y+0.95,0.07,F_RAIL);box(u0,u1,v-0.03,v+0.03,y+0.5,0.05,F_RAIL);for(let u=u0;u<=u1+0.01;u+=2.5)box(u-0.05,u+0.05,v-0.05,v+0.05,y,1,F_RAIL);sol(u0,u1,v-0.15,v+0.15,y+1.3,y-0.2);};
  const railV=(u,v0,v1,y)=>{box(u-0.04,u+0.04,v0,v1,y+0.95,0.07,F_RAIL);box(u-0.03,u+0.03,v0,v1,y+0.5,0.05,F_RAIL);for(let v=v0;v<=v1+0.01;v+=2.5)box(u-0.05,u+0.05,v-0.05,v+0.05,y,1,F_RAIL);sol(u-0.15,u+0.15,v0,v1,y+1.3,y-0.2);};
  const WOOD=0x9a7a55,DW=JT.DW,PW=JT.PW,[gx,gz]=W(0,0),y0=J.wall?0.2:Math.max(0.1,groundY(gx,gz));
  // from the shore: (East Point) a landing over the gap in the promenade's sea wall, then a ramp up to the deck
  let u=0;
  if(J.wall){box(-1,4,-6.2,6.2,-0.4,0.6,0xb8ae9c);flat(-1,4,-6.2,6.2,0.2);railU(0,4,-6.2,0.2);railU(0,4,6.2,0.2);railV(4,-6.2,-DW,0.2);railV(4,DW,6.2,0.2);u=4;}
  const R0=u,R1=u+10;{const [x0,z0]=W(R0,-DW),[x1,z1]=W(R1,DW);  // the ramp: a slope you walk up (stairs-type surface along x, many small steps)
    J.raised.push({x0:Math.min(x0,x1),z0:Math.min(z0,z1),x1:Math.max(x0,x1),z1:Math.max(z0,z1),ax:'x',b:J.x+d*R0,t:J.x+d*R1,y0,y1:FY,n:60});
    for(let i=0;i<10;i++){const a=R0+i,yy=y0+(FY-y0)*(i+1)/10;box(a,a+1,-DW,DW,Math.min(y0,-0.4),yy-Math.min(y0,-0.4),WOOD);}
    railU(R0,R1,-DW,y0+0.3);railU(R0,R1,DW,y0+0.3);}
  for(const v of [-1.3,0,1.3]){const [x,z]=W(R0+0.4,v);P.cyl(x,y0,z,0.13,0.9,0x3a3d42,8);J.boxes.push([x-0.15,z-0.15,x+0.15,z+0.15,y0+0.9,y0-0.2]);}  // bollards: people, not cars
  // the deck on piles
  box(R1,JT.L1,-DW,DW,FY-0.3,0.3,WOOD);flat(R1,JT.L1,-DW,DW,FY);railU(R1,JT.L1,-DW,FY);railU(R1,JT.L1,DW,FY);
  for(let a=R1+4;a<JT.L1;a+=10)for(const v of [-1.7,1.7]){const [x,z]=W(a,v);P.cyl(x,SEA_Y-4,z,0.22,FY-0.3-(SEA_Y-4),0x5c4a38,8);}
  // the pontoon: floats, a deck, a rail all round (open to the jetty and at the ferry's gate), mooring bollards
  box(JT.P0,JT.P1,-PW,PW,SEA_Y-0.6,FY-0.3-(SEA_Y-0.6),0x6e7378);sol(JT.P0,JT.P1,-PW,PW,SEA_Y+0.3,SEA_Y-1.5);box(JT.P0,JT.P1,-PW,PW,FY-0.3,0.3,0xa58a63);flat(JT.P0,JT.P1,-PW,PW,FY);  // (its floats: solid for boats and swimmers, below your feet on the deck: js/v2boats.js)
  const nv=-d*PW,sv=d*PW;  // (the north edge, where the ferry lies, and the south)
  railU(JT.P0,JT.P1,sv,FY);railU(JT.P0,FBERTH_U-2.2,nv,FY);railU(FBERTH_U+2.2,JT.P1,nv,FY);railV(JT.P1,-PW,PW,FY);railV(JT.P0,-PW,-DW,FY);railV(JT.P0,DW,PW,FY);
  for(const a of [JT.P0+4,FBERTH_U-8,FBERTH_U+8,JT.P1-4]){const [x,z]=W(a,nv*0.92);P.cyl(x,FY,z,0.2,0.5,0x2e3136,8);}
  {const [x0,z0]=W(FBERTH_U-1.2,nv),[x1,z1]=W(FBERTH_U+1.2,nv-d*1.0);J.raised.push({x0:Math.min(x0,x1),z0:Math.min(z0,z1),x1:Math.max(x0,x1),z1:Math.max(z0,z1),y:FY});
    box(FBERTH_U-1.2,FBERTH_U+1.2,nv,nv-d*1.0,FY-0.1,0.1,0x8a8f94);}  // the gangway out to the ferry's side
  // the gate: a yellow bar across the gap, there (and solid) only while no ferry's in
  {const [x0,z0]=W(FBERTH_U-2.2,nv-0.06),[x1,z1]=W(FBERTH_U+2.2,nv+0.06);J.gateBox=[Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1),FY+1.3,FY-0.2];
    const gm=new GB();gm.box((x0+x1)/2,FY+0.9,(z0+z1)/2,Math.abs(x1-x0),0.12,Math.abs(z1-z0),F_GOLD);gm.box((x0+x1)/2,FY+0.45,(z0+z1)/2,Math.abs(x1-x0),0.08,Math.abs(z1-z0),F_GOLD);
    J.gateM=new THREE.Mesh(gm.build(),propMat);scene.add(J.gateM);}
  for(const a of [FBERTH_U-2.2,FBERTH_U+2.2]){box(a-0.08,a+0.08,nv-0.08,nv+0.08,FY,1.3,F_GOLD);}
  // a shelter on the south half: a roof on posts, benches facing the ferry, people waiting, a lit timetable
  const S0=JT.P0+10,S1=JT.P1-10,sa=sv*0.15,sb=sv*0.95;
  for(const a of [S0,(S0+S1)/2,S1])for(const v of [sa,sb]){box(a-0.08,a+0.08,v-0.08,v+0.08,FY,2.7,0xe8e8e8);sol(a-0.12,a+0.12,v-0.12,v+0.12,FY+2.7,FY-0.2);}
  box(S0-0.6,S1+0.6,Math.min(sa,sb)-0.5,Math.max(sa,sb)+0.5,FY+2.7,0.18,F_CORAL);
  {const [x0,z0]=W(S0,sa),[x1,z1]=W(S1,sb);downQuad(G,Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1),FY+2.69,0xf4efe4);J.lamps.push((x0+x1)/2,FY+2.5,(z0+z1)/2,10,0.35);}
  for(const [a0,a1] of [[S0+1.5,(S0+S1)/2-1.5],[(S0+S1)/2+1.5,S1-1.5]]){const v=sv*0.7;box(a0,a1,v-0.25,v+0.25,FY,0.45,0x8a5a3a);box(a0,a1,v+d*0.28-0.05,v+d*0.28+0.05,FY+0.45,0.5,0x8a5a3a);
    const [ax,az]=W(a0,v),[bx,bz]=W(a1,v);seat({seats:J.seats},ax,az,bx,bz,FY+0.45,0,-d*Math.sign(sv));sol(a0,a1,v-0.3,v+0.3,FY+0.5,FY-0.2);
    if(r()<0.8){const t=a0+(a1-a0)*(0.2+r()*0.6),[px,pz]=W(t,v);bakePerson(P,px,FY,pz,0,-d*Math.sign(sv),'sit',r,false,0.45);}}
  for(let i=0;i<3;i++){const [px,pz]=W(S0+3+r()*(S1-S0-6),nv*0.4);bakePerson(P,px,FY,pz,0,-d*Math.sign(sv)*-1,'stand',r,false);}
  // lamps along the deck and on the pontoon
  for(let a=R1+6;a<=JT.P1-4;a+=16){const v=a<JT.P0?DW-0.2:sv*0.98,[x,z]=W(a,v);P.cyl(x,FY,z,0.07,3.6,0x3a3d42,6);G.box(x,FY+3.6,z,0.35,0.2,0.35,0xfff1cc);J.lamps.push(x,FY+3.5,z,12,0.4);}
  // the name over the shore end, and the timetable at the shelter (lit letters: AGLYPH)
  {const [sx,sz]=W(R0+1,-DW-0.3),[tx,tz]=W(R0+1,DW+0.3),face=d>0?'-x':'+x',[mx,mz]=W(R0+1,0);
    for(const [x,z] of [[sx,sz],[tx,tz]])P.box(x,y0,z,0.16,4.1,0.16,0x3a3d42);
    P.box(mx,y0+3.3,mz,0.12,0.75,Math.abs(tz-sz)+0.2,F_NAVY);signText(G,(J.dest+' ferry').toUpperCase(),mx-d*0.08,y0+3.42,mz,0.08,0xfff1cc,face);}
  {const [mx,mz]=W(S0-0.3,sv*0.55),face=d>0?'-x':'+x';P.box(mx,FY,mz,0.1,2.4,2.4,F_NAVY);
    signText(G,'TO '+J.dest.toUpperCase(),mx-d*0.06,FY+1.85,mz,0.055,0xfff1cc,face);signText(G,'EVERY 3 HOURS',mx-d*0.06,FY+1.4,mz,0.045,F_GOLD,face);
    signText(G,'00 03 06 09',mx-d*0.06,FY+0.95,mz,0.045,0xfff1cc,face);signText(G,'12 15 18 21',mx-d*0.06,FY+0.6,mz,0.045,0xfff1cc,face);}
  const pm=new THREE.Mesh(P.build(),propMat),gl=new THREE.Mesh(G.build(),glowMat);pm.castShadow=true;pm.receiveShadow=true;scene.add(pm,gl);
  J.meshes=[pm,gl];J.built=true;}

/* every frame: the ferries, the jetties' gates, and you stepping aboard or ashore */
const _fa={};
function updateFerries(dt){
  const cx=camera.position.x,cz=camera.position.z,p=player;
  if(NEW_WORLD){const J=JETTIES[1];if(!J.built&&Math.hypot(J.x-p.x,J.z-p.z)<900&&Math.hypot(J.x-cx,J.z-cz)<900)buildJetty(J);return;}
  if(!FERRIES[0].g)buildFerries();
  for(const J of JETTIES)if(!J.built&&Math.hypot(J.x-p.x,J.z-p.z)<900&&Math.hypot(J.x-cx,J.z-cz)<900)buildJetty(J);
  for(const F of FERRIES){ferryAt(F,_fa);
    if(F.wasDock&&!_fa.dock)shipHorn(F);  // (casting off)
    const was=F.wasDock;Object.assign(F,{x:_fa.x,z:_fa.z,h:_fa.h,v:_fa.v,dock:_fa.dock,depart:_fa.depart,arrive:_fa.arrive,to:_fa.to});F.wasDock=F.dock;
    if(F.dock!==was)F.int.boxes=F.dock?F.base:F.base.concat([F.gate]);  // (the gate's open only at a jetty)
    if(F.dock&&!was&&was!==undefined&&p.ship&&p.ship.S===F)toast('Arrived at '+F.dock.name+' · walk ashore through the open gate (middle, right side) · the '+F.name+' sails back at '+clockStr(F.depart));
    F.g.position.set(F.x,0,F.z);F.g.rotation.y=F.h;F.g.visible=Math.hypot(F.x-cx,F.z-cz)<1600;
    F.wake.material.opacity=clamp(Math.abs(F.v)/10,0,1)*0.75;F.wake.visible=Math.abs(F.v)>0.3;
    F.wake.position.z=F.v<0?-(FHL+33):FHL+33;F.wake.rotation.z=F.v<0?Math.PI:0;  // (behind it whichever way it's going)
    const c=Math.cos(F.h),s=Math.sin(F.h);F.lamps.length=0;
    if(F.g.visible)for(const [x,y,z,rc,st] of F.lampsLocal)F.lamps.push(F.x+x*c+z*s,y,F.z-x*s+z*c,rc,st);}
  for(const J of JETTIES){if(!J.built)continue;const open=FERRIES.some(F=>F.dock===J);J.gateM.visible=!open;
    const i=J.boxes.indexOf(J.gateBox);if(open&&i>=0)J.boxes.splice(i,1);else if(!open&&i<0)J.boxes.push(J.gateBox);}
  // aboard: out through the gate while docked puts you on the gangway
  if(p.ship&&p.ship.S.ferry){const P=p.ship,F=P.S;
    if(F.dock&&P.lx>FHW-0.05&&Math.abs(P.lz)<1.3&&!p.sit){const [x,z]=shipToWorld(F,P.lx,P.lz);p.ship=null;p.x=x;p.z=z;p.y=FY;p.vy=0;p.h=P.lh+F.h;
      p.man.g.position.set(x,FY,z);p.man.g.rotation.y=p.h;p.man.g.visible=true;toast('Welcome to '+F.dock.name);}
    return;}
  // on foot: stepping into a docked ferry's footprint takes you aboard
  if(p.car||p.inside||p.deck||p.bus||p.train||p.taxi||p.plane||p.wheel||p.heli||p.board||p.sit||p.fall||p.y<FY-0.6||p.y>FY+0.8)return;
  for(const F of FERRIES){if(!F.dock||!F.g.visible)continue;const c=Math.cos(F.h),s=Math.sin(F.h),dx=p.x-F.x,dz=p.z-F.z,lx=dx*c-dz*s,lz=dx*s+dz*c;
    if(Math.abs(lx)<FHW-0.1&&Math.abs(lz)<FHL-2){p.ship={S:F,lx,lz,ly:FY,lh:p.h-F.h,lastH:F.h,view:'in'};p.vy=0;
      toast('Aboard the '+F.name+' to '+F.to.name+' · sails '+clockStr(F.depart)+' · seats inside and up top · V: see the whole ferry');return;}}}
// what to say on a jetty or aboard (null: nothing to add)
function ferryHint(){
  const p=player;
  if(p.ship&&p.ship.S.ferry){const P=p.ship,F=P.S;
    return F.dock&&P.lx>FHW-2.5&&Math.abs(P.lz)<2.5&&Math.abs(P.ly-FY)<0.5?'Walk through the gate to go ashore at '+F.dock.name:null;}
  if(p.ship||p.car||p.inside||p.y<FY-0.6)return null;
  for(const J of JETTIES){if(!J.built||!J.near(p.x,p.z))continue;if(NEW_WORLD)return 'No ferries yet: the new world\'s ferries start sailing in a later step';const F=FERRIES.find(f=>f.dock===J);
    return F?'The '+F.name+' to '+J.dest+' is boarding: walk on through the gate · sails '+clockStr(F.depart):'Ferry to '+J.dest+' · next sails '+clockStr(ferryNext(J))+' (every 3 hours)';}
  return null;}
// E aboard a ferry away from a seat
function ferryExitMsg(F){toast(F.dock?'Walk ashore through the gate in the middle of the right side':'At sea: the '+F.name+' arrives at '+F.to.name+' at '+clockStr(F.arrive));}

/* on the maps */
// the big map: the route (dashed) and a label
function ferryOnMap(g,ox,oz){if(NEW_WORLD)return;
  g.save();g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=2*BM.dpr;g.setLineDash([6*BM.dpr,5*BM.dpr]);g.beginPath();
  const P=FPATH[0].pts;for(let i=0;i<P.length;i+=15)i?g.lineTo(bmX(P[i][0]+ox),bmZ(P[i][1]+oz)):g.moveTo(bmX(P[i][0]+ox),bmZ(P[i][1]+oz));
  g.lineTo(bmX(P[P.length-1][0]+ox),bmZ(P[P.length-1][1]+oz));g.stroke();g.restore();
  const m=P[P.length>>1];bmLabel(g,'Ferry',bmX(m[0]+ox),bmZ(m[1]+oz)-10*BM.dpr,12,'700','rgba(255,255,255,.85)');}
// the minimap: the jetties and the ferries near you
function ferryOnMini(mg,F0){
  mg.fillStyle='#c9a77c';for(const J of JETTIES){if(NEW_WORLD&&J.id!=='sc'||Math.hypot(J.x-F0.x,J.z-F0.z)>400)continue;
    for(const [u0,u1,w] of [[0,JT.L1,JT.DW],[JT.P0,JT.P1,JT.PW]]){const [x0,z0]=jW(J,u0,-w),[x1,z1]=jW(J,u1,w);mg.fillRect(Math.min(x0,x1),Math.min(z0,z1),Math.abs(x1-x0),Math.abs(z1-z0));}}
  mg.fillStyle='#f4f4f0';for(const F of FERRIES){if(!F.g||Math.hypot(F.x-F0.x,F.z-F0.z)>400)continue;mg.save();mg.translate(F.x,F.z);mg.rotate(-F.h);mg.fillRect(-FHW,-FHL,2*FHW,2*FHL);mg.restore();}}
export {FERRY,FY,FHL,FHW,FCAB,FCZ,FUP,FH,JT,FBERTH_U,FBERTH_V,JETTIES,jW,berthOf,jettyGateOf,ferryJettyBlock,ferryPath,
  FPATH,ferryPathAt,ferryAt,ferryNext,F_WH,F_CORAL,F_GOLD,F_NAVY,F_DECK,F_SEAT,F_RAIL,ferryModel,FERRIES,buildFerries,
  buildJetty,_fa,updateFerries,ferryHint,ferryExitMsg,ferryOnMap,ferryOnMini};

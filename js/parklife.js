/* ---------- park life: picnics and a kickabout ---------- */
import * as THREE from 'three';
import {HAIRS,PANTS,R0,SHIRTS,SKINS,clamp,pick,rng,shade} from './util.js';
import {camera,scene} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,groundY,posRand,solid} from './world.js';
import {LANE_W,laneDist} from './lanes.js';
import {obbDist} from './collision.js';
import {MAXPLAY,PP,animPerson,makePed,ppArm,ppHair,ppHead,ppLeg,ppTorso} from './people.js';
import {KID_TOPS} from './pedkinds.js';
import {carThud,night,player,rain} from './index.js';  // (files loaded later: index.js runs every module in order)
// Parks (park in js/world.js, parkDrive in js/lanes.js) get people of their own (parkLife, from makeChunk):
//  - picnics: a chequered blanket with a basket, a bottle and a plate, and two or three people sitting on the grass
//    round it (groundSitter: legs out in front, leaning back on their hands), baked into the block's props (free);
//  - a lawn left open for a game (k.pitch: a 14 x 9 m patch clear of trees, the pond, lanes and paths' ends), with a
//    pile of jumpers at each end for goalposts. By day, within PG_SEE of the camera, a few children play football
//    there (PG_GAMES, at most PG_MAX games): whoever's nearest runs for the ball and kicks it to a friend or at the
//    goal, the others drift between their spot and the ball; they're drawn in the crowd (CROWD has room: PG_KIDS).
//    The ball (PG_BALL, one instanced mesh) bounces and rolls, and off the railing.
//  - round the pitch a park railing (pitchRailing: solid, and not breakable), PG_FL x PG_FS either way of its middle,
//    with a gate PG_GW wide in the side facing the park's middle (too narrow for any car). E beside it on foot
//    opens it (nearPitchGate, openPitchGate; the hint in js/hud.js); it swings in, and shuts by itself once you've
//    walked off or got on a bike or into a car (updatePitchGates). Its leaf is a mesh of its own (one draw call a
//    gate), its solid box in ch.boxes only while it's shut. Inside you can join in: walk into the ball to kick it, and
//    the children pass to you too.
// Everything placed comes from posRand, so the parks' layouts (their r()) don't change.
const PG_SEE=150,PG_MAX=3,PG_KIDS=MAXPLAY,PG_GAMES=[],PG_FL=10,PG_FS=6.5,PG_GW=1.2,PG_GATES=[];
const BLANKETS=[[0xd9372b,0xf4f1ea],[0x2d6fb8,0xf4f1ea],[0x3f9e57,0xf2e6c8],[0xf2b33d,0xf4f1ea],[0x8a5cd6,0xf4f1ea]];
function parkLife(k){const X=k.ox,Z=k.oz,q=n=>posRand(X,Z,300+n),ponds=k.ponds||[];
  const clear=(x,z,hw,hd,m)=>!k.boxes.some(b=>b[0]<X+x+hw+m&&b[2]>X+x-hw-m&&b[1]<Z+z+hd+m&&b[3]>Z+z-hd-m)
    &&!ponds.some(([px,pz,sx,sz])=>Math.abs(px-x)<sx/2+hw+m&&Math.abs(pz-z)<sz/2+hd+m)
    &&!k.lanes.some(l=>laneDist(X+x,Z+z,l)<LANE_W/2+Math.max(hw,hd)+m);
  // a pitch first (it needs the most room: its railing, PG_FL x PG_FS either way), then the picnics round it
  if(q(0)<0.9){for(let i=0;i<60&&!k.pitch;i++){const ax=q(1+i)<0.5,hw=ax?PG_FL:PG_FS,hd=ax?PG_FS:PG_FL,x=(q(30+i)-0.5)*2*(32-hw),z=(q(60+i)-0.5)*2*(32-hd);
      if(k.type==='park'&&(Math.abs(x)<2.2+hw||Math.abs(z)<2.2+hd))continue;  // (off the two paths across the park)
      if(clear(x,z,hw,hd,0.8))k.pitch=[X+x,Z+z,ax];}
    if(k.pitch){const [px,pz,ax]=k.pitch,x=px-X,z=pz-Z;  // jumpers for goalposts at each end
      for(const e of [-1,1])for(const s of [-1,1]){const gx=x+(ax?e*7:s*1.6),gz=z+(ax?s*1.6:e*7),c=pick(KID_TOPS,()=>posRand(gx,gz,1));
        k.P.blob(gx,0.24,gz,0.5,0.16,0.38,c,{seg:6,rings:3,lump:0.2});k.P.blob(gx+0.08,0.3,gz-0.05,0.36,0.12,0.3,shade(c,0.8),{seg:6,rings:3,lump:0.2});}
      pitchRailing(k,x,z,ax);}}
  const n=q(100)<0.3?0:q(100)<0.75?1:2;let placed=0;
  for(let i=0;i<24&&placed<n;i++){const x=(q(110+i)-0.5)*50,z=(q(140+i)-0.5)*50;
    if(k.type==='park'&&(Math.abs(x)<3.5||Math.abs(z)<3.5))continue;  // (off the paths)
    if(k.pitch&&Math.abs(X+x-k.pitch[0])<PG_FL+3&&Math.abs(Z+z-k.pitch[1])<PG_FL+3)continue;
    if(!clear(x,z,1.8,1.6,0.8))continue;picnic(k,x,z,posRand(X+x,Z+z,9));placed++;solid(k,x,z,1.3,1.3,0.6);}}
// a picnic at (x, z): blanket, basket, a bottle, a plate, and 2-3 people sitting round it
function picnic(k,x,z,seed){const {P}=k,r=rng(Math.floor(seed*1e9)),[c0,c1]=pick(BLANKETS,r),y=0.29,ax=r()<0.5,W=2.4,D=1.8;
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){const u=-W/2+(i+0.5)*W/4,v=-D/2+(j+0.5)*D/3;P.box(x+(ax?u:v),y-0.01,z+(ax?v:u),ax?W/4:D/3,0.02,ax?D/3:W/4,(i+j)%2?c0:c1);}
  const bx=x+(r()-0.5)*0.6,bz=z+(r()-0.5)*0.5;P.box(bx,y,bz,0.5,0.28,0.34,0x9a6a3a);P.box(bx,y+0.28,bz,0.54,0.04,0.38,0x7a5230);
  P.tube(bx-0.18,y+0.32,bz,bx,y+0.5,bz,0.02,0.02,0x7a5230,4);P.tube(bx,y+0.5,bz,bx+0.18,y+0.32,bz,0.02,0.02,0x7a5230,4);  // the handle
  P.cyl(x+0.5,y,z-0.3,0.05,0.26,0x2f7a3a,6,0.045);P.cyl(x+0.5,y+0.26,z-0.3,0.02,0.08,0x2f7a3a,5);  // a bottle
  P.cyl(x-0.4,y,z+0.25,0.14,0.02,0xf4f4f0,10);  // a plate
  const n=2+(r()<0.5?1:0),a0=r()*6.28;
  for(let i=0;i<n;i++){const a=a0+i*6.28/n,sx=Math.cos(a),sz=Math.sin(a),px=x+sx*(ax?1.45:1.15),pz=z+sz*(ax?1.15:1.45);groundSitter(P,px,y,pz,-sx,-sz,r);}}
// someone sitting on the ground facing (fx, fz): legs out in front, a little bent, leaning back on their hands
function groundSitter(gb,x,y,z,fx,fz,r){const shirt=pick(SHIRTS,r),pants=pick(PANTS,r),skin=pick(SKINS,r),hair=pick(HAIRS,r);
  const B=new GB(),dy=0.12-PP.hip[1],[hx,hy]=PP.hip,[sx,sy]=PP.sh;
  ppTorso(B,shirt,dy,0.04);ppHead(B,skin,dy,0.04);ppHair(B,hair,dy,0.04);
  for(const s of [-1,1]){ppLeg(B,s*hx,hy+dy,0,1.42,-0.35,pants);ppArm(B,s*sx,sy+dy,0.04,-0.55,0.05,shirt,skin);}
  gb.geo({attributes:{position:{array:B.p},normal:{array:B.n},color:{array:B.c}},index:{array:B.i}},x,y,z,Math.atan2(-fx,-fz));}
// the ball (a white instanced sphere with dark patches: shaded per vertex)
const PG_BALL=(()=>{const g=new THREE.IcosahedronGeometry(0.11,1),c=[];const P=g.attributes.position;
  for(let i=0;i<P.count;i++){const d=posRand(P.getX(i)*7,P.getY(i)*7+P.getZ(i)*3,2)<0.25?0.15:1;c.push(d,d,d);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  const m=new THREE.InstancedMesh(g,new THREE.MeshLambertMaterial({vertexColors:true}),PG_MAX);m.count=0;m.castShadow=true;m.frustumCulled=false;scene.add(m);return m;})();
// starting and ending the games near you, and playing them
function updateParkGames(dt,F){const cp=camera.position,day=night<0.4&&rain<0.5&&!player.inside;
  const want=[];if(day)for(const ch of chunks.values())if(ch.pitch){const d=Math.hypot(ch.pitch[0]-cp.x,ch.pitch[1]-cp.z);if(d<PG_SEE)want.push([d,ch]);}
  want.sort((a,b)=>a[0]-b[0]);const keep=new Set(want.slice(0,PG_MAX).map(w=>w[1]));
  for(let i=PG_GAMES.length-1;i>=0;i--)if(!keep.has(PG_GAMES[i].ch)||!chunks.has(PG_GAMES[i].ch.key))PG_GAMES.splice(i,1);
  for(const ch of keep)if(!PG_GAMES.some(g=>g.ch===ch))PG_GAMES.push(pgStart(ch));
  for(const g of PG_GAMES)pgStep(g,dt);
  updatePitchGates(dt);
  let n=0;const M=new THREE.Matrix4();for(const g of PG_GAMES){const b=g.ball;M.makeRotationFromEuler(b.rot).setPosition(b.x,b.y,b.z);PG_BALL.setMatrixAt(n++,M);}
  PG_BALL.count=n;PG_BALL.instanceMatrix.needsUpdate=true;}
function pgStart(ch){const [x,z,ax]=ch.pitch,n=3+Math.floor(posRand(x,z,5)*3),kids=[];
  for(let i=0;i<n;i++){const m=makePed(pick(KID_TOPS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0)),s=0.6+R0()*0.14;m.g.scale.setScalar(s);
    const t=(i+0.5)/n,hx=(ax?(t-0.5)*10:(R0()-0.5)*5),hz=(ax?(R0()-0.5)*5:(t-0.5)*10);
    m.g.position.set(x+hx,0.28,z+hz);kids.push({man:m,s,hx,hz,cool:0,v:0});}
  return {ch,x,z,ax,kids,ball:{x,z,y:0.39,vx:0,vy:0,vz:0,rot:new THREE.Euler()}};}
function pgStep(g,dt){const b=g.ball,FW=(g.ax?PG_FL:PG_FS)-0.25,FD=(g.ax?PG_FS:PG_FL)-0.25,R=0.11,gy=groundY(b.x,b.z)+R;
  // the ball: gravity, bounces, rolling to a stop, off the railing
  b.vy-=9.8*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
  if(b.y<gy){b.y=gy;if(b.vy<-1)b.vy*=-0.45;else b.vy=0;const sp=Math.hypot(b.vx,b.vz),k=sp>0?Math.max(0,sp-2.2*dt)/sp:0;b.vx*=k;b.vz*=k;}
  if(Math.abs(b.x-g.x)>FW){b.x=g.x+Math.sign(b.x-g.x)*FW;b.vx*=-0.55;}if(Math.abs(b.z-g.z)>FD){b.z=g.z+Math.sign(b.z-g.z)*FD;b.vz*=-0.55;}
  b.rot.x-=b.vz*dt/R;b.rot.z+=b.vx*dt/R;
  // you: walk into it and kick it; drive into it and it flies
  const p=player;if(!p.inside&&!p.bus&&!p.train&&!p.taxi&&!p.plane){
    if(p.car){const c=p.car;if(obbDist(b.x,b.z,c)<R+0.15){const sp=Math.abs(c.v),fx=-Math.sin(c.h),fz=-Math.cos(c.h);b.vx=fx*sp*1.4+(R0()-0.5)*2;b.vz=fz*sp*1.4+(R0()-0.5)*2;b.vy=2+sp*0.3;}}
    else if(Math.abs(p.y-b.y)<1.5){const dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);if(d<0.55&&d>0.01){const k=5+R0()*3;b.vx=dx/d*k;b.vz=dz/d*k;b.vy=1+R0()*2;b.x=p.x+dx/d*0.56;b.z=p.z+dz/d*0.56;}}}
  // the children: the nearest free one chases the ball, the rest drift between their spot and the ball
  const pin=!p.car&&!p.inside&&pgInside(g,p.x,p.z),pb=pin?Math.hypot(p.x-b.x,p.z-b.z):1e9;  // (you, in there playing)
  let chaser=null,cd=1e9;for(const k of g.kids){k.cool-=dt;const d=Math.hypot(k.man.g.position.x-b.x,k.man.g.position.z-b.z);if(k.cool<=0&&d<cd){cd=d;chaser=k;}}
  for(const k of g.kids){const m=k.man,P=m.g.position;let tx,tz,vmax;
    if(k===chaser&&pb<1.3){const d=Math.hypot(P.x-b.x,P.z-b.z)||1;tx=b.x+(P.x-b.x)/d*2.2;tz=b.z+(P.z-b.z)/d*2.2;vmax=2.5;}  // (it's at your feet: they close in, but leave it to you)
    else if(k===chaser){tx=b.x+b.vx*0.25;tz=b.z+b.vz*0.25;vmax=3.6;}
    else{tx=g.x+k.hx*0.6+(b.x-g.x)*0.4;tz=g.z+k.hz*0.6+(b.z-g.z)*0.4;vmax=2;}
    const pd=Math.hypot(P.x-p.x,P.z-p.z);if(!p.car&&pd<1.1&&pd>0.01){tx=P.x+(P.x-p.x)/pd*2;tz=P.z+(P.z-p.z)/pd*2;}  // (out of your way)
    tx=clamp(tx,g.x-FW+0.3,g.x+FW-0.3);tz=clamp(tz,g.z-FD+0.3,g.z+FD-0.3);  // (they stay inside the railing)
    const dx=tx-P.x,dz=tz-P.z,d=Math.hypot(dx,dz),v=d>0.25?Math.min(vmax,d*2):0;k.v+=(v-k.v)*Math.min(1,dt*5);
    if(k.v>0.05&&d>0.01){P.x+=dx/d*k.v*dt;P.z+=dz/d*k.v*dt;m.g.rotation.y=Math.atan2(-dx,-dz);}
    else{const a=Math.atan2(-(b.x-P.x),-(b.z-P.z));let e=a-m.g.rotation.y;e=Math.atan2(Math.sin(e),Math.cos(e));m.g.rotation.y+=e*Math.min(1,dt*4);}
    P.y=groundY(P.x,P.z);animPerson(m,k.v/k.s,dt);m.jog=k===chaser;
    // a kick: at the ball while it's slow enough to control, to a friend or at a goal
    if(k===chaser&&Math.hypot(P.x-b.x,P.z-b.z)<0.45&&Math.hypot(b.vx,b.vz)<4&&b.y<gy+0.15){
      const others=g.kids.filter(o=>o!==k),you=pin&&R0()<0.4,goal=!you&&R0()<0.3,o=others[Math.floor(R0()*others.length)];  // (to you, now and then, if you're playing)
      const e=Math.sign(P.x-g.x)||1,f=Math.sign(P.z-g.z)||1,gx=you?p.x:goal?g.x+(g.ax?-e*7:0):o.man.g.position.x,gz=you?p.z:goal?g.z+(g.ax?0:-f*7):o.man.g.position.z;
      const kx=gx-b.x,kz=gz-b.z,kd=Math.hypot(kx,kz)||1,sp=Math.min(9,3+kd*0.55)*(0.85+R0()*0.3);
      b.vx=kx/kd*sp;b.vz=kz/kd*sp;b.vy=R0()<0.3?2+R0()*2:0.5;k.cool=0.9;}}}
// the players to draw with the crowd
function parkKidList(out){for(const g of PG_GAMES)for(const k of g.kids)out.push(k);return out;}
// the railing round a pitch (middle x, z in the block; ax: its long sides run along x): posts, three rails and bars,
// dark green, solid; a gap PG_GW wide in the middle of the long side facing the park's middle, where the gate hangs
const PG_RAIL=0x2f4a35;
function pitchRailing(k,x,z,ax){const {P}=k,hw=ax?PG_FL:PG_FS,hd=ax?PG_FS:PG_FL,gs=ax?(z>0?-1:1):(x>0?-1:1),g=PG_GW/2;  // (gs: which long side has the gate)
  // a straight run of railing from (x0, z0) to (x1, z1), along x or z
  const run=(x0,z0,x1,z1)=>{const along=z0===z1,L=Math.abs(along?x1-x0:z1-z0);if(L<0.05)return;const mx=(x0+x1)/2,mz=(z0+z1)/2;
    for(const [y,h] of [[0.28,0.05],[0.7,0.04],[1.18,0.06]])P.box(mx,y,mz,along?L:0.05,h,along?0.05:L,PG_RAIL);
    const nb=Math.round(L/0.16);for(let i=1;i<nb;i++){const t=i/nb;P.box(x0+(x1-x0)*t,0.25,z0+(z1-z0)*t,0.025,0.98,0.025,PG_RAIL);}
    const np=Math.max(1,Math.round(L/2.5));for(let i=0;i<=np;i++){const t=i/np,px=x0+(x1-x0)*t,pz=z0+(z1-z0)*t;P.box(px,0.2,pz,0.08,1.12,0.08,PG_RAIL);P.blob(px,1.28,pz,0.11,0.11,0.11,PG_RAIL,{seg:5,rings:3});}
    solid(k,mx,mz,along?L/2:0.08,along?0.08:L/2,1.4);};
  if(ax){run(x-hw,z-gs*hd,x+hw,z-gs*hd);run(x-hw,z+gs*hd,x-g,z+gs*hd);run(x+g,z+gs*hd,x+hw,z+gs*hd);run(x-hw,z-hd,x-hw,z+hd);run(x+hw,z-hd,x+hw,z+hd);}
  else{run(x-gs*hw,z-hd,x-gs*hw,z+hd);run(x+gs*hw,z-hd,x+gs*hw,z-g);run(x+gs*hw,z+g,x+gs*hw,z+hd);run(x-hw,z-hd,x+hw,z-hd);run(x-hw,z+hd,x+hw,z+hd);}
  // the gate: hinged at one side of the gap, swinging in (k.pgGate: finished by pitchGateMake once the block's group exists)
  const ox=ax?0:gs,oz=ax?gs:0,cx=x+ox*(ax?0:hw),cz=z+oz*(ax?hd:0);  // (ox, oz: out of the pitch through the gate)
  // two sturdier gateposts with caps either side of the gap
  for(const e of [-1,1]){const px=cx+(ax?e*(g+0.02):0),pz=cz+(ax?0:e*(g+0.02));P.box(px,0.2,pz,0.13,1.3,0.13,PG_RAIL);P.blob(px,1.48,pz,0.17,0.15,0.17,PG_RAIL,{seg:6,rings:3});}
  k.pgGate={x:k.ox+cx,z:k.oz+cz,ox,oz,ax};}  // (ax: the gap, and the shut gate, run along x: in a long side, which runs along x if the pitch's does)
// the gate's leaf (a mesh of its own, so it can swing) and its solid box while it's shut
function pitchGateMake(k,ch){const G=k.pgGate;if(!G)return;const B=new GB(),w=PG_GW-0.2;  // (between the gateposts' inner faces, less a little play)
  // built along +u from its hinge (u across the gap, local x), bars up the middle
  for(const [y,h] of [[0.28,0.05],[0.7,0.04],[1.18,0.06]])B.box(w/2,y,0,w,h,0.05,PG_RAIL);
  for(let i=0;i<=6;i++)B.box(0.03+i*(w-0.06)/6,0.25,0,0.03,0.98,0.03,PG_RAIL);B.box(w-0.1,0.9,-0.06,0.08,0.08,0.06,0xb8bcc2);  // (and a latch)
  const m=new THREE.Mesh(B.build(),propMat);m.castShadow=true;
  const hx=G.x-(G.ax?w/2:0),hz=G.z-(G.ax?0:w/2);m.position.set(hx-ch.grp.position.x,0,hz-ch.grp.position.z);  // (the hinge: the inner face of one gatepost)
  G.h0=G.ax?0:-Math.PI/2;m.rotation.y=G.h0;ch.grp.add(m);  // (shut: its u along the gap)
  G.box=[G.x-(G.ax?PG_GW/2:0.08),G.z-(G.ax?0.08:PG_GW/2),G.x+(G.ax?PG_GW/2:0.08),G.z+(G.ax?0.08:PG_GW/2),1.4];ch.boxes.push(G.box);
  Object.assign(G,{m,ch,open:false,a:0,away:0});PG_GATES.push(G);}
// on foot beside a shut gate?
function nearPitchGate(){const p=player;if(p.car||p.inside||p.bus||p.train||p.taxi||p.ship||p.sit)return null;
  for(const G of PG_GATES)if(!G.open&&Math.hypot(p.x-G.x,p.z-G.z)<1.6)return G;return null;}
function openPitchGate(G){G.open=true;G.away=0;const i=G.ch.boxes.indexOf(G.box);if(i>=0)G.ch.boxes.splice(i,1);carThud(0.05);}
// the gates swinging, and shutting by themselves once you've gone (or got on a bike or into a car)
function updatePitchGates(dt){const p=player;
  for(let i=PG_GATES.length-1;i>=0;i--){const G=PG_GATES[i];if(!chunks.has(G.ch.key)){PG_GATES.splice(i,1);continue;}
    if(G.open){const d=Math.hypot(p.x-G.x,p.z-G.z);G.away=d>2.2||p.car?G.away+dt:0;
      if(G.away>1.2||(p.car&&d<4)){const bx=G.box,inGap=!p.car&&p.x>bx[0]-0.45&&p.x<bx[2]+0.45&&p.z>bx[1]-0.45&&p.z<bx[3]+0.45;
        if(!inGap){G.open=false;G.ch.boxes.push(G.box);}}}
    const t=G.open?1:0,was=G.a;G.a+=clamp(t-G.a,-dt*2.2,dt*2.2);if(was>0&&G.a===0)carThud(0.06);  // (the clang as it shuts)
    // swinging in (away from where it's opened from): about its hinge, to a right angle
    const sw=Math.PI/2*G.a*(G.ax?(G.oz>0?1:-1):(G.ox>0?-1:1));G.m.rotation.y=G.h0+sw;}}
// is (x, z) inside a pitch's railing? (pg: the game, for its pitch)
const pgInside=(g,x,z,m=0)=>Math.abs(x-g.x)<(g.ax?PG_FL:PG_FS)-m&&Math.abs(z-g.z)<(g.ax?PG_FS:PG_FL)-m;
export {PG_SEE,PG_MAX,PG_KIDS,PG_GAMES,PG_FL,PG_FS,PG_GW,PG_GATES,BLANKETS,parkLife,picnic,groundSitter,PG_BALL,
  updateParkGames,pgStart,pgStep,parkKidList,PG_RAIL,pitchRailing,pitchGateMake,nearPitchGate,openPitchGate,
  updatePitchGates,pgInside};

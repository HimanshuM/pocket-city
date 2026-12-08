/* ---------- park life: picnics and a kickabout ---------- */
// Parks (park in js/world.js, parkDrive in js/lanes.js) get people of their own (parkLife, from makeChunk):
//  - picnics: a chequered blanket with a basket, a bottle and a plate, and two or three people sitting on the grass
//    round it (groundSitter: legs out in front, leaning back on their hands), baked into the block's props (free);
//  - a lawn left open for a game (k.pitch: a 14 x 9 m patch clear of trees, the pond, lanes and paths' ends), with a
//    pile of jumpers at each end for goalposts. By day, within PG_SEE of the camera, a few children play football
//    there (PG_GAMES, at most PG_MAX games): whoever's nearest runs for the ball and kicks it to a friend or at the
//    goal, the others drift between their spot and the ball; they're drawn in the crowd (CROWD has room: PG_KIDS).
//    The ball (PG_BALL, one instanced mesh) bounces and rolls; walk into it and you kick it, drive into it and it flies.
// Everything placed comes from posRand, so the parks' layouts (their r()) don't change.
const PG_SEE=150,PG_MAX=3,PG_KIDS=MAXPLAY,PG_GAMES=[];
const BLANKETS=[[0xd9372b,0xf4f1ea],[0x2d6fb8,0xf4f1ea],[0x3f9e57,0xf2e6c8],[0xf2b33d,0xf4f1ea],[0x8a5cd6,0xf4f1ea]];
function parkLife(k){const X=k.ox,Z=k.oz,q=n=>posRand(X,Z,300+n),ponds=k.ponds||[];
  const clear=(x,z,hw,hd,m)=>!k.boxes.some(b=>b[0]<X+x+hw+m&&b[2]>X+x-hw-m&&b[1]<Z+z+hd+m&&b[3]>Z+z-hd-m)
    &&!ponds.some(([px,pz,sx,sz])=>Math.abs(px-x)<sx/2+hw+m&&Math.abs(pz-z)<sz/2+hd+m)
    &&!k.lanes.some(l=>laneDist(X+x,Z+z,l)<LANE_W/2+Math.max(hw,hd)+m);
  // a pitch first (it needs the most room), then the picnics round it
  if(q(0)<0.9){for(let i=0;i<40&&!k.pitch;i++){const ax=q(1+i)<0.5,hw=ax?7:4.5,hd=ax?4.5:7,x=(q(30+i)-0.5)*2*(31-hw),z=(q(60+i)-0.5)*2*(31-hd);
      if(k.type==='park'&&(Math.abs(x)<2.6+hw||Math.abs(z)<2.6+hd))continue;  // (off the two paths across the park)
      if(clear(x,z,hw,hd,1))k.pitch=[X+x,Z+z,ax];}
    if(k.pitch){const [px,pz,ax]=k.pitch,x=px-X,z=pz-Z;  // jumpers for goalposts at each end
      for(const e of [-1,1])for(const s of [-1,1]){const gx=x+(ax?e*7:s*1.6),gz=z+(ax?s*1.6:e*7),c=pick(KID_TOPS,()=>posRand(gx,gz,1));
        k.P.blob(gx,0.24,gz,0.5,0.16,0.38,c,{seg:6,rings:3,lump:0.2});k.P.blob(gx+0.08,0.3,gz-0.05,0.36,0.12,0.3,shade(c,0.8),{seg:6,rings:3,lump:0.2});}}}
  const n=q(100)<0.3?0:q(100)<0.75?1:2;let placed=0;
  for(let i=0;i<24&&placed<n;i++){const x=(q(110+i)-0.5)*50,z=(q(140+i)-0.5)*50;
    if(k.type==='park'&&(Math.abs(x)<3.5||Math.abs(z)<3.5))continue;  // (off the paths)
    if(k.pitch&&Math.abs(X+x-k.pitch[0])<10&&Math.abs(Z+z-k.pitch[1])<10)continue;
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
  let n=0;const M=new THREE.Matrix4();for(const g of PG_GAMES){const b=g.ball;M.makeRotationFromEuler(b.rot).setPosition(b.x,b.y,b.z);PG_BALL.setMatrixAt(n++,M);}
  PG_BALL.count=n;PG_BALL.instanceMatrix.needsUpdate=true;}
function pgStart(ch){const [x,z,ax]=ch.pitch,n=3+Math.floor(posRand(x,z,5)*3),kids=[];
  for(let i=0;i<n;i++){const m=makePed(pick(KID_TOPS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0)),s=0.6+R0()*0.14;m.g.scale.setScalar(s);
    const t=(i+0.5)/n,hx=(ax?(t-0.5)*10:(R0()-0.5)*5),hz=(ax?(R0()-0.5)*5:(t-0.5)*10);
    m.g.position.set(x+hx,0.28,z+hz);kids.push({man:m,s,hx,hz,cool:0,v:0});}
  return {ch,x,z,ax,kids,ball:{x,z,y:0.39,vx:0,vy:0,vz:0,rot:new THREE.Euler()}};}
function pgStep(g,dt){const b=g.ball,hw=g.ax?8.5:5.5,hd=g.ax?5.5:8.5,R=0.11,gy=groundY(b.x,b.z)+R;
  // the ball: gravity, bounces, rolling to a stop, kept to the pitch's surroundings
  b.vy-=9.8*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
  if(b.y<gy){b.y=gy;if(b.vy<-1)b.vy*=-0.45;else b.vy=0;const sp=Math.hypot(b.vx,b.vz),k=sp>0?Math.max(0,sp-2.2*dt)/sp:0;b.vx*=k;b.vz*=k;}
  if(Math.abs(b.x-g.x)>hw+3&&(b.x-g.x)*b.vx>0)b.vx*=-0.4;if(Math.abs(b.z-g.z)>hd+3&&(b.z-g.z)*b.vz>0)b.vz*=-0.4;
  b.rot.x-=b.vz*dt/R;b.rot.z+=b.vx*dt/R;
  // you: walk into it and kick it; drive into it and it flies
  const p=player;if(!p.inside&&!p.bus&&!p.train&&!p.taxi&&!p.plane){
    if(p.car){const c=p.car;if(obbDist(b.x,b.z,c)<R+0.15){const sp=Math.abs(c.v),fx=-Math.sin(c.h),fz=-Math.cos(c.h);b.vx=fx*sp*1.4+(R0()-0.5)*2;b.vz=fz*sp*1.4+(R0()-0.5)*2;b.vy=2+sp*0.3;}}
    else if(Math.abs(p.y-b.y)<1.5){const dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);if(d<0.55&&d>0.01){const k=5+R0()*3;b.vx=dx/d*k;b.vz=dz/d*k;b.vy=1+R0()*2;b.x=p.x+dx/d*0.56;b.z=p.z+dz/d*0.56;}}}
  // the children: the nearest free one chases the ball, the rest drift between their spot and the ball
  let chaser=null,cd=1e9;for(const k of g.kids){k.cool-=dt;const d=Math.hypot(k.man.g.position.x-b.x,k.man.g.position.z-b.z);if(k.cool<=0&&d<cd){cd=d;chaser=k;}}
  for(const k of g.kids){const m=k.man,P=m.g.position;let tx,tz,vmax;
    if(k===chaser){tx=b.x+b.vx*0.25;tz=b.z+b.vz*0.25;vmax=3.6;}
    else{tx=g.x+k.hx*0.6+(b.x-g.x)*0.4;tz=g.z+k.hz*0.6+(b.z-g.z)*0.4;vmax=2;}
    const pd=Math.hypot(P.x-p.x,P.z-p.z);if(!p.car&&pd<1.1&&pd>0.01){tx=P.x+(P.x-p.x)/pd*2;tz=P.z+(P.z-p.z)/pd*2;}  // (out of your way)
    const dx=tx-P.x,dz=tz-P.z,d=Math.hypot(dx,dz),v=d>0.25?Math.min(vmax,d*2):0;k.v+=(v-k.v)*Math.min(1,dt*5);
    if(k.v>0.05&&d>0.01){P.x+=dx/d*k.v*dt;P.z+=dz/d*k.v*dt;m.g.rotation.y=Math.atan2(-dx,-dz);}
    else{const a=Math.atan2(-(b.x-P.x),-(b.z-P.z));let e=a-m.g.rotation.y;e=Math.atan2(Math.sin(e),Math.cos(e));m.g.rotation.y+=e*Math.min(1,dt*4);}
    P.y=groundY(P.x,P.z);animPerson(m,k.v/k.s,dt);m.jog=k===chaser;
    // a kick: at the ball while it's slow enough to control, to a friend or at a goal
    if(k===chaser&&Math.hypot(P.x-b.x,P.z-b.z)<0.45&&Math.hypot(b.vx,b.vz)<4&&b.y<gy+0.15){
      const others=g.kids.filter(o=>o!==k),goal=R0()<0.3,o=others[Math.floor(R0()*others.length)];
      const e=Math.sign(P.x-g.x)||1,f=Math.sign(P.z-g.z)||1,gx=goal?g.x+(g.ax?-e*7:0):o.man.g.position.x,gz=goal?g.z+(g.ax?0:-f*7):o.man.g.position.z;
      const kx=gx-b.x,kz=gz-b.z,kd=Math.hypot(kx,kz)||1,sp=Math.min(9,3+kd*0.55)*(0.85+R0()*0.3);
      b.vx=kx/kd*sp;b.vz=kz/kd*sp;b.vy=R0()<0.3?2+R0()*2:0.5;k.cool=0.9;}}}
// the players to draw with the crowd
function parkKidList(out){for(const g of PG_GAMES)for(const k of g.kids)out.push(k);return out;}

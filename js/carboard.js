/* ---------- getting into and out of cars, onto and off bikes ---------- */
// player.board = {c, S, side, dx, out, ph, t, h0, L0, ...}: a short animation of your model on the car's rig, in the
// car's own frame (x right, z back, y up from the ground). Getting in: walk round to the door on the side you're on
// ('walk'), turn and lower yourself into the seat, ducking under the roof ('sit'), and from the passenger's side slide
// across ('slide'); the door shuts and the car dips under you. A bike: walk to its side, swing a leg over, and it comes
// up off its stand. Getting out plays it backwards and you stand by the door facing out. Meanwhile the car is a free
// car standing still (traffic goes round it), and nothing you press does anything. Buses (no driver's seat) are instant.
const BOARD_WALK=3.2,BOARD_SIT=0.85,BOARD_SLIDE=0.45,BOARD_MOUNT=0.75;
const _bdV=new THREE.Vector3(),bdS=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
// (where the driver sits is known once the open model has been built: carGeo with a cabin, js/cars.js)
const canBoard=c=>{if(c.T.bike)return true;if(c.type==='bus')return false;if(!c.T._drv)carGeo(c.type,c.col,false,false,'e');return !!c.T._drv;};
// where you sit on it and how (riderPose / drvPose), and how far along it you stand at its side
function boardSeat(c){
  if(c.T.bike){const P=riderPose(c.T),[y,z]=riderAt(c.T.ride,P.lean);return {P,x:0,y,z,s:1,door:c.T.ride.hz};}
  const D=c.T._drv,{P,y,z}=drvPose(D.ride);return {P,x:D.x,y,z,s:DRV_S,door:D.ride.hz};}
const limbs=m=>[m.legL,m.legR,m.armL,m.armR].map(L=>[L.rotation.x,L.low.rotation.x]);
function boardIn(c){const p=player,m=p.man,T=c.T;
  detach(c);c.knock=null;c.wreck=false;c.down=0;c.v=c.vl=c.wy=0;c.src='free';freeCars.push(c);  // (it stands still meanwhile)
  c.obj.updateMatrixWorld(true);const v=c.rig.worldToLocal(_bdV.set(p.x,p.y,p.z)),S=boardSeat(c);
  const side=T.bike?(v.x<0?-1:1):(v.x>0.2?1:-1),dx=side*(T.hw+(T.bike?0.35:0.5));  // (the driver's door is on the left)
  const pts=[];if(Math.abs(v.x)<Math.abs(dx)-0.1)pts.push([dx,clamp(v.z,-T.hl-0.6,T.hl+0.6)]);  // in front or behind: round the corner first
  pts.push([dx,S.door]);
  if(T.bike)rideOn(c);else c.rig.add(m.g);  // (rideOn: the traffic rider goes, you get your helmet)
  m.g.visible=true;m.g.scale.setScalar(1);m.g.rotation.order='YXZ';m.g.position.set(v.x,0,v.z);
  p.board={c,S,side,dx,pts,i:0,out:false,ph:'walk',t:0,h:wrapA(p.h-c.h)};p.vy=0;}
function boardOut(){const p=player,c=p.car,T=c.T,pos=c.obj.position,co=Math.cos(c.h),s=Math.sin(c.h),out=T.hw+(T.bike?0.35:0.5);
  let side=1;for(const sd of [-1,1]){const x=pos.x+sd*co*(out+0.3),z=pos.z-sd*s*(out+0.3);  // the driver's side unless something's there
    if(!gatherBoxes(x,z).some(b=>x>b[0]-0.4&&x<b[2]+0.4&&z>b[1]-0.4&&z<b[3]+0.4)){side=sd;break;}}
  c.v=c.vl=c.wy=0;c.steer=c.wsteer=0;c.sy=c.svy=c.pa=c.pw=0;c.brk=c.rev=false;c.rig.position.y=0;c.rig.rotation.set(0,0,0);
  c.src='free';freeCars.push(c);p.car=null;p.man.g.rotation.order='YXZ';
  p.board={c,S:boardSeat(c),side,dx:side*out,out:true,ph:!T.bike&&side>0?'slide':'sit',t:0,h0:Math.atan2(-side,0),
    L0:[[0,0],[0,0],[0,0.1],[0,0.1]]};  // (you end up standing, facing out)
  if(!T.bike)carThud(0.05);}
// u 0: standing at its side (heading h0, limbs L0), 1: in the seat
function boardPose(b,u){const c=b.c,S=b.S,P=S.P,m=player.man,g=m.g,bike=c.T.bike,PI=Math.PI;
  const turn=bdS(u/0.35),s=bdS((u-0.15)/0.85),legW=bdS((u-(bike?0.45:0.4))/0.6),armW=bdS(u/0.6),arc=Math.sin(PI*s);
  const sx=bike?0:b.side*Math.abs(S.x);  // (from the passenger's side you sit in the passenger seat, then slide across)
  g.position.set(lerp(b.dx,sx,s),lerp(0,S.y,s)+(bike?0.12*arc:0),lerp(S.door,S.z,s));g.scale.setScalar(lerp(1,S.s,s));
  g.rotation.set(-P.lean*s-(bike?0.15:0.5)*arc,b.h0*(1-turn),0);  // (ducking under the roof on the way in)
  const tg=[[P.leg,P.knee],[P.leg,P.knee],[P.arm,P.elbow],[P.arm,P.elbow]];
  [m.legL,m.legR,m.armL,m.armR].forEach((L,i)=>{const w=i<2?legW:armW;L.rotation.x=lerp(b.L0[i][0],tg[i][0],w);L.low.rotation.x=lerp(b.L0[i][1],tg[i][1],w);L.rotation.z=0;});
  if(bike){const L=b.side<0?m.legR:m.legL;  // the leg nearer the bike swings up and over the seat
    L.rotation.x=lerp(b.L0[b.side<0?1:0][0],P.leg,s)+0.9*arc;L.low.rotation.x=lerp(b.L0[b.side<0?1:0][1],P.knee,s)-1.3*arc;L.rotation.z=-b.side*1.1*arc;
    c.obj.rotation.z=lerp(BIKE_STAND,0,bdS((u-0.4)/0.6));}}  // (and the bike comes up off its stand)
function boardStep(dt){const p=player,b=p.board,c=b.c,m=p.man,g=m.g;b.t+=dt;
  if(b.ph==='walk'){const [tx,tz]=b.pts[b.i],dx=tx-g.position.x,dz=tz-g.position.z,d=Math.hypot(dx,dz),st=BOARD_WALK*dt;
    if(d>0.02)b.h+=wrapA(Math.atan2(-dx,-dz)-b.h)*(1-Math.exp(-dt*14));
    if(d<=st){g.position.x=tx;g.position.z=tz;if(++b.i>=b.pts.length){b.ph='sit';b.t=0;b.h0=b.h;b.L0=limbs(m);if(!c.T.bike)carThud(0.05);}}  // (the door opens)
    else{g.position.x+=dx/d*st;g.position.z+=dz/d*st;}
    g.position.y=0;g.rotation.set(0,b.h,0);animPerson(m,BOARD_WALK,dt);}
  else if(b.ph==='sit'){const D=c.T.bike?BOARD_MOUNT:BOARD_SIT,f=Math.min(1,b.t/D);boardPose(b,b.out?1-f:f);
    if(f>=1){if(!b.out&&!c.T.bike&&b.side>0){b.ph='slide';b.t=0;}else return boardDone(b);}}
  else{const f=bdS(b.t/BOARD_SLIDE),x=Math.abs(b.S.x),P=b.S.P;  // across from the passenger seat (in) or to it (out)
    g.position.set(b.out?lerp(-x,x,f):lerp(x,-x,f),b.S.y+0.06*Math.sin(Math.PI*f),b.S.z);g.rotation.set(-P.lean,0,0);setPose(m,P.leg,P.knee,P.arm,P.elbow);
    if(b.t>=BOARD_SLIDE){if(b.out){b.ph='sit';b.t=0;}else return boardDone(b);}}
  g.getWorldPosition(_bdV);p.x=_bdV.x;p.z=_bdV.z;p.y=c.obj.position.y;}
function boardDone(b){const p=player,c=b.c,m=p.man;p.board=null;m.legL.rotation.z=m.legR.rotation.z=0;
  if(!b.out){detach(c);p.car=c;p.myCar=c;cam.lastLook=0;
    if(c.T.bike){rideOn(c);c.obj.rotation.z=0;c.svy=(c.svy||0)-0.4;}
    else{carGeo(c.type,c.col,false,false,'e');carDriveOn(c);c.svy=(c.svy||0)-1.1;carThud(0.12);}  // (the door shuts and the car dips under you)
    p.x=c.obj.position.x;p.z=c.obj.position.z;p.y=c.obj.position.y;return;}
  m.g.getWorldPosition(_bdV);p.h=c.h+b.h0;
  if(c.T.bike)rideOff(c);else{carDriveOff(c);carThud(0.12);}
  p.x=_bdV.x;p.z=_bdV.z;p.y=groundY(p.x,p.z,c.obj.position.y);p.vy=0;m.g.visible=true;m.g.position.set(p.x,p.y,p.z);m.g.rotation.set(0,p.h,0);}

/* ---------- getting into and out of cars, onto and off bikes ---------- */
// player.board = {c, S, side, dx, out, ph, t, h0, L0, ...}: a short animation of your model on the car's rig, in the
// car's own frame (x right, z back, y up from the ground). Getting in: walk round to the door on the side you're on
// ('walk'), turn and lower yourself into the seat, ducking under the roof ('sit'), and from the passenger's side slide
// across ('slide'); the door shuts and the car dips under you. A bike: walk to its side, swing a leg over, and it comes
// up off its stand. Getting out plays it backwards and you stand by the door facing out. Meanwhile the car is a free
// car standing still (traffic goes round it), and nothing you press does anything. Buses (no driver's seat) are instant.
// Taking a car someone is driving (traffic, or a wreck with its driver in it): you run round to the driver's door, yank
// it open ('open') and drag them out ('pull': a crowd member borrowed to stand in for the baked-in driver, p.held while
// jackPuppet moves them, c.jackD keeping the baked one until then), throw them down (jackThrow: a fall, js/reactions.js);
// they get up, shout at you and storm off or run. A bike's rider is shoved off. Then the engine starts (c.ign: the
// starter, no power, no headlights; js/damage.js, js/audio.js). E at speed (over BAIL_V) is bailing out: you dive out of
// the door and tumble, and the car rolls on with nobody at the wheel (bailOut; a knocked car with K.coast, js/crash.js).
const BOARD_WALK=3.2,BOARD_RUN=4.6,JACK_OPEN=0.35,JACK_PULL=0.9,JACK_SHOVE=0.5,BAIL_V=4.5,BOARD_SIT=0.85,BOARD_SLIDE=0.45,BOARD_MOUNT=0.75;
const _bdV=new THREE.Vector3(),bdS=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
// (where the driver sits is known once the open model has been built: carGeo with a cabin, js/cars.js)
const canBoard=c=>{if(c.T.bike)return true;if(c.type==='bus')return false;if(!c.T._drv)carGeo(c.type,c.col,false,false,'e');return !!c.T._drv;};
// where you sit on it and how (riderPose / drvPose), and how far along it you stand at its side
function boardSeat(c){
  if(c.T.bike){const P=riderPose(c.T),[y,z]=riderAt(c.T.ride,P.lean);return {P,x:0,y,z,s:1,door:c.T.ride.hz};}
  const D=c.T._drv,{P,y,z}=drvPose(D.ride);return {P,x:D.x,y,z,s:DRV_S,door:D.ride.hz};}
const limbs=m=>[m.legL,m.legR,m.armL,m.armR].map(L=>[L.rotation.x,L.low.rotation.x]);
function boardIn(c){const p=player,m=p.man,T=c.T;
  // somebody at the wheel? (they're pulled out: someone from the crowd stands in for them, dressed the same)
  let jack=null;if(T.bike?c.rider&&!c.drvOut:(c.src==='traffic'||c.wreck)&&!c.drvOut){const q=pedBorrow();if(q){jack={p:q};
    const h=Math.imul(c.col+(T.bike?1:7),2654435761)>>>0,C=q.man.col;C[0].setHex(RIDER_TOPS[h%RIDER_TOPS.length]);C[2].setHex(SKINS[(h>>>9)%SKINS.length]);
    if(T.bike)C[1].setHex(RIDER_LEGS[(h>>>5)%RIDER_LEGS.length]);else C[3].setHex(HAIRS[(h>>>13)%HAIRS.length]);
    fwStart(q,c.obj.position.x,c.obj.position.z,[]);q.fw=null;q.held=true;q.man.g.visible=false;if(!T.bike)c.jackD=true;}}
  if(c.taxi)c.taxi=null;  // (a cab on a job is just a car now)
  detach(c);c.knock=null;c.wreck=false;c.down=0;c.v=c.vl=c.wy=0;c.src='free';freeCars.push(c);  // (it stands still meanwhile)
  c.obj.updateMatrixWorld(true);const v=c.rig.worldToLocal(_bdV.set(p.x,p.y,p.z)),S=boardSeat(c);
  // (the driver's door is on the left; taking a car from its driver, always that one)
  const side=T.bike?(v.x<0?-1:1):jack?-1:(v.x>0.2?1:-1),dx=side*(T.hw+(T.bike?0.35:0.5)),pts=[];
  if(v.x*side<0&&Math.abs(v.x)>0.3){const ez=(v.z<0?-1:1)*(T.hl+0.7);pts.push([-dx,ez],[dx,ez]);}  // on the other side: round the nearer end
  else if(Math.abs(v.x)<Math.abs(dx)-0.1)pts.push([dx,clamp(v.z,-T.hl-0.6,T.hl+0.6)]);  // in front or behind: round the corner first
  pts.push([dx,S.door]);
  c.rig.add(m.g);m.g.visible=true;m.g.scale.setScalar(1);m.g.rotation.order='YXZ';m.g.position.set(v.x,0,v.z);
  p.board={c,S,side,dx,pts,i:0,out:false,ph:'walk',t:0,h:wrapA(p.h-c.h),jack,z0:c.obj.rotation.z};p.vy=0;}
// the driver being dragged out: from the seat (f 0) to beside the door, behind you (f 1), in the car's frame, flailing
function jackPuppet(b,f){const c=b.c,q=b.jack.p,g=q.man.g,S=b.S,P=S.P,s=bdS(f);
  _bdV.set(lerp(S.x,b.side*(c.T.hw+1),s),lerp(S.y,0,s)+0.25*Math.sin(Math.PI*s),lerp(S.z,S.door+0.9,s));c.rig.localToWorld(_bdV);
  g.visible=true;g.position.copy(_bdV);g.scale.setScalar(lerp(S.s,1,s));g.rotation.order='YXZ';g.rotation.set(lerp(-P.lean,0.3,s),c.h+b.side*Math.PI/2*s,0);
  setPose(q.man,lerp(P.leg,0.4,s),lerp(P.knee,-0.6,s),lerp(P.arm,2.3,s)+0.35*Math.sin(f*24),lerp(P.elbow,0.5,s));}
// ...thrown down along dir (+1: the car's right, -1 its left), facing back; up again, they shout at you and go
function jackThrow(b,dir,x,z){const c=b.c,q=b.jack.p,g=q.man.g,s=Math.sin(c.h),co=Math.cos(c.h),ox=dir*co,oz=-dir*s;
  q.held=false;g.visible=true;g.scale.setScalar(1);g.rotation.order='YXZ';const you=()=>[player.x,player.z];
  q.fall={t:0,x,z,vx:ox*2.3+s*0.5,vz:oz*2.3+co*0.5,vy:2,y:0,h:c.h+dir*Math.PI/2,ang:0,lie:0.9+R0()*1.2,fw:false,
    after:(q,f)=>{fwStart(q,f.x,f.z,[{wait:0.3+R0()*0.4,look:you},{wait:2+R0()*1.5,look:you,pose:'angry'}]);fwRejoin(q,R0()<0.5?2.8:1.4);}};
  crashEvent(x,z,5);}  // (people nearby stop and stare)
function boardOut(){const p=player,c=p.car,T=c.T,pos=c.obj.position,co=Math.cos(c.h),s=Math.sin(c.h),out=T.hw+(T.bike?0.35:0.5);
  let side=1;for(const sd of [-1,1]){const x=pos.x+sd*co*(out+0.3),z=pos.z-sd*s*(out+0.3);  // the driver's side unless something's there
    if(!gatherBoxes(x,z).some(b=>x>b[0]-0.4&&x<b[2]+0.4&&z>b[1]-0.4&&z<b[3]+0.4)){side=sd;break;}}
  c.v=c.vl=c.wy=0;c.steer=c.wsteer=0;c.sy=c.svy=c.pa=c.pw=0;c.brk=c.rev=false;c.ign=0;c.rig.position.y=0;c.rig.rotation.set(0,0,0);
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
    c.obj.rotation.z=lerp(b.z0??BIKE_STAND,0,bdS((u-0.4)/0.6));}}  // (and the bike comes up off its stand)
function boardStep(dt){const p=player,b=p.board,c=b.c,m=p.man,g=m.g;b.t+=dt;
  if(b.ph==='walk'){const [tx,tz]=b.pts[b.i],dx=tx-g.position.x,dz=tz-g.position.z,d=Math.hypot(dx,dz);
    if(d>0.02)b.h+=wrapA(Math.atan2(-dx,-dz)-b.h)*(1-Math.exp(-dt*14));
    const v=b.jack?BOARD_RUN:BOARD_WALK,st=v*dt;  // (to take it from someone: running)
    if(d<=st){g.position.x=tx;g.position.z=tz;if(++b.i>=b.pts.length){b.t=0;b.h0=b.h;b.L0=limbs(m);
      if(b.jack){b.ph=c.T.bike?'shove':'open';if(!c.T.bike)carThud(0.08);}else boardSit(b);}}  // (the door opens)
    else{g.position.x+=dx/d*st;g.position.z+=dz/d*st;}
    g.position.y=0;g.rotation.set(0,b.h,0);animPerson(m,v,dt);}
  else if(b.ph==='open'||b.ph==='pull'||b.ph==='shove'){const face=b.side*Math.PI/2,P=b.ph==='open',f=Math.min(1,b.t/(P?JACK_OPEN:b.ph==='pull'?JACK_PULL:JACK_SHOVE));
    // turn to the car and reach for the handle; pull, leaning back and stepping out; on a bike, a shove
    const k=P?bdS(f):1,w=b.ph==='pull'?Math.sin(Math.PI*f):b.ph==='shove'?Math.sin(Math.PI*Math.min(1,f*1.6)):0;
    g.position.set(b.dx+b.side*0.3*w,0,b.S.door);g.rotation.set(b.ph==='pull'?0.2*w:-0.15*w,lerp(b.h0,face,k),0);
    [m.legL,m.legR].forEach((L,i)=>{L.rotation.x=lerp(b.L0[i][0],i?0.25*w:-0.25*w,k);L.low.rotation.x=lerp(b.L0[i][1],-0.2*w,k);});
    [m.armL,m.armR].forEach((A,i)=>{A.rotation.x=lerp(b.L0[i+2][0],b.ph==='shove'?1.55:1.4-0.5*(b.ph==='pull'?bdS(f):0),k);A.low.rotation.x=lerp(b.L0[i+2][1],b.ph==='shove'?0.05+0.6*(1-w):0.25,k);});
    if(b.ph==='pull')jackPuppet(b,f);
    if(b.ph==='shove'&&f>0.3&&!b.thrown){b.thrown=true;const r=c.rig.localToWorld(_bdV.set(0,0,b.S.door));
      if(c.rider){c.rider=false;c.rig.children[0].geometry=carGeo(c.type,c.col)[0];}c.drvOut=false;jackThrow(b,-b.side,r.x,r.z);}  // (shoved off the far side)
    if(f>=1){b.t=0;b.h0=wrapA(g.rotation.y);b.L0=limbs(m);
      if(P){b.ph='pull';c.jackD=false;}  // (the baked-in driver goes: the stand-in takes over)
      else{if(b.ph==='pull'){const q=b.jack.p.man.g.position;jackThrow(b,b.side,q.x,q.z);}boardSit(b);}}}
  else if(b.ph==='sit'){const D=c.T.bike?BOARD_MOUNT:BOARD_SIT,f=Math.min(1,b.t/D);boardPose(b,b.out?1-f:f);
    if(f>=1){if(!b.out&&!c.T.bike&&b.side>0){b.ph='slide';b.t=0;}else return boardDone(b);}}
  else{const f=bdS(b.t/BOARD_SLIDE),x=Math.abs(b.S.x),P=b.S.P;  // across from the passenger seat (in) or to it (out)
    g.position.set(b.out?lerp(-x,x,f):lerp(x,-x,f),b.S.y+0.06*Math.sin(Math.PI*f),b.S.z);g.rotation.set(-P.lean,0,0);setPose(m,P.leg,P.knee,P.arm,P.elbow);
    if(b.t>=BOARD_SLIDE){if(b.out){b.ph='sit';b.t=0;}else return boardDone(b);}}
  g.getWorldPosition(_bdV);p.x=_bdV.x;p.z=_bdV.z;p.y=c.obj.position.y;}
// on into the seat (a bike: you put your helmet on, rideOn, and get on)
function boardSit(b){const c=b.c;b.ph='sit';b.t=0;if(c.T.bike){rideOn(c);boardPose(b,0);}}
function boardDone(b){const p=player,c=b.c,m=p.man;p.board=null;m.legL.rotation.z=m.legR.rotation.z=0;
  if(!b.out){detach(c);p.car=c;p.myCar=c;cam.lastLook=0;
    if(c.T.bike){rideOn(c);c.obj.rotation.z=0;c.svy=(c.svy||0)-0.4;}
    else{carGeo(c.type,c.col,false,false,'e');carDriveOn(c);c.svy=(c.svy||0)-1.1;carThud(0.12);}  // (the door shuts and the car dips under you)
    c.jackD=false;c.wreck=false;c.drvOut=false;if(!c.eng)c.ign=c.T.bike?0.4:0.6+R0()*0.4;  // (then the engine starts: js/damage.js)
    p.x=c.obj.position.x;p.z=c.obj.position.z;p.y=c.obj.position.y;return;}
  m.g.getWorldPosition(_bdV);p.h=c.h+b.h0;
  if(c.T.bike)rideOff(c);else{carDriveOff(c);carThud(0.12);}
  p.x=_bdV.x;p.z=_bdV.z;p.y=groundY(p.x,p.z,c.obj.position.y);p.vy=0;m.g.visible=true;m.g.position.set(p.x,p.y,p.z);m.g.rotation.set(0,p.h,0);}
// E at speed: you dive out of the door (a bike: you jump off sideways) and tumble along the road; the car rolls on
function bailOut(){const p=player,c=p.car,T=c.T,s=Math.sin(c.h),co=Math.cos(c.h),[vx,vz,w]=crashVel(c),lx=-co,lz=s;c.ign=0;
  if(T.bike){c.throwQ={vx:vx*0.8+lx*2.5,vz:vz*0.8+lz*2.5};bikeThrowPlayer(c);return;}  // (js/bikefall.js: the bike falls over)
  const D=T._drv,[x,z]=carPt(c,-(T.hw+0.2),D.ride.hz),y=c.obj.position.y;
  c.steer=c.wsteer=0;c.sy=c.svy=c.pa=c.pw=0;c.brk=c.rev=false;c.rig.position.y=0;c.rig.rotation.set(0,0,0);carDriveOff(c);
  c.src='free';freeCars.push(c);p.car=null;crashSetVel(c,vx,vz,w*0.5);c.knock.coast=true;  // (nobody at the wheel: js/crash.js)
  const f=riderFall(x,z,vx+lx*3/0.85,vz+lz*3/0.85);f.hy=0.85;f.vy=2;f.lie=1.2;f.you=true;p.fall=f;p.x=x;p.z=z;p.y=y;
  const m=p.man;m.g.visible=true;m.g.rotation.order='YXZ';cam.shake=Math.max(cam.shake||0,0.6);carThud(0.1);crashEvent(x,z,5);}

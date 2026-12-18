/* ---------- player ---------- */
import {loadPeople,visualAssets} from './visuals.js';
import {clamp,lerp,wrapA} from './util.js';
import {FOOT_DROP,FOOT_FALL,FOOT_MAX,FOOT_OFF,FOOT_SLIDE,FOOT_SLOW,FOOT_TUMBLE,footSlope,groundY,outBlocked,slopeY} from './world.js';
import {SEA_Y} from './coast.js';
import {boardWheel,nearWheelGate,wheelExit} from './pier.js';
import {boardShip,boardableShip,buyTicket,nearGangway,nearTicketDesk,noTicket,shipExit,validTicket} from './cruise.js';
import {propHits} from './breakables.js';
import {ML_ST,showRailTickets} from './mainline.js';
import {nearRailCounter} from './terminus.js';
import {nearStationTickets} from './mltrack.js';
import {boardTrain,boardableTrain,trainExit} from './trains.js';
import {boardMetro,boardableMetro} from './metro.js';
import {boxNear,gatherBoxes,nearCars,obbDist,pushBoxes,pushCarOBB} from './collision.js';
import {carDriveOff,carDriveOn} from './carparts.js';
import {carGeo,detach,freeCars,layTyreMarks} from './cars.js';
import {animPerson,makePerson,peds,poseRig} from './people.js';
import {nearPitchGate,openPitchGate} from './parklife.js';
import {bikeLean,bikeWheelie,bikeWheelieRig,rideOff,rideOn} from './bikes.js';
import {boardBus,boardableBus,busExit,takeBus} from './bus.js';
import {boardTaxi,boardableTaxi,taxiExit} from './taxi.js';
import {interBoardNo,nearDepotCounter,showBusTickets} from './intercity.js';
import {BAIL_V,airFolkPush,azFolkPush,bailOut,beachFolkPush,bikeFoot,bikeThrowPlayer,boardIn,boardOut,boardPlane,
  boardablePlane,boatEnter,boatExit,buyFlight,canBoard,carDentWall,carThud,cartBoard,cartExit,castleFolkPush,
  ckFolkPush,crashPlayer,dmgPull,engineStep,enterInterior,exitInterior,fading,footFall,heliEnter,heliExit,intBlocked,
  intBoxes,intFloor,liftDown,liftUp,liftUse,nearBed,nearBoat,nearCart,nearCheckIn,nearCounter,nearDoor,nearExit,
  nearHeli,nearLift,nearSafari,nearSeat,nfkPush,noFlight,npcBusy,ntrBoard,ntrBoardable,ntrShowTickets,ntrTixAt,
  planeExit,playing,safariBoard,seaUse,serviceUse,shopTalk,sitDown,sleep,standUp,swimStep,thingUse,toast,touristPush,
  townFolkPush,validFlight} from './index.js';  // (files loaded later: index.js runs every module in order)
const player={x:40,z:66,y:0.2,vy:0,h:0,car:null,man:makePerson(0xff7a45,0x2d3a55,0xe8b996,0x2b1d14,true)};
visualAssets.ready=loadPeople(player.man);
const cam={yaw:0,pitch:0.32,lastLook:0,shake:0};
function walk(dt,inp){
  if(swimStep(dt,inp))return;  // (in deep water round Sunset Cay: swimming and diving, js/v2sea.js)
  const p=player,sy=Math.sin(cam.yaw),cy=Math.cos(cam.yaw);
  let mx=-sy*inp.y+cy*inp.x,mz=-cy*inp.y-sy*inp.x;const m=Math.hypot(mx,mz),want=(inp.run?7.5:3.4)*Math.min(1,m)*(p.y<SEA_Y-0.2&&!p.inside?0.55:1);  // (wading: slower)
  // you get up to speed and come to a stop over a few steps (p.ws, along the way you last went: p.wx, p.wz), not at once
  const now=performance.now();if(now-(p.wt||0)>300)p.ws=p.sl=0;p.wt=now;  // (not walking a moment ago: a car, a seat, a jump somewhere)
  let turn=0;if(m>0.01){mx/=m;mz/=m;p.wx=mx;p.wz=mz;turn=wrapA(Math.atan2(-mx,-mz)-p.h)*(1-Math.exp(-dt*12));p.h+=turn;}else{mx=p.wx||0;mz=p.wz||0;}
  const sp=p.ws=want===0&&(p.ws||0)<0.15?0:(p.ws||0)+(want-(p.ws||0))*(1-Math.exp(-dt*(want>(p.ws||0)?10:14)));
  const t={x:p.x+mx*sp*dt,z:p.z+mz*sp*dt};
  const ins=p.inside||p.deck;  // indoors or on the tower deck: only its own walls and furniture, a flat floor, no cars or people
  // steep ground (footSlope in js/world.js): a climb gets slower from FOOT_SLOW; beyond FOOT_MAX there's no way up,
  // and you slide down it (p.sl m/s along the slope, the way p.slx, p.slz), tumbling once it's fast (footFall)
  const g0=ins?0:groundY(p.x,p.z,p.y),fs=ins?null:footSlope(p.x,p.z,p.y,g0);let steep=false;
  if(fs){const g=Math.hypot(fs[0],fs[1]);
    if(g>FOOT_DROP){t.x-=fs[0]/g*FOOT_OFF*dt;t.z-=fs[1]/g*FOOT_OFF*dt;}  // (too steep to hold you: pushed off it, you fall: FOOT_DROP in js/world.js)
    if(g>FOOT_SLOW){const ux=fs[0]/g,uz=fs[1]/g,up=(t.x-p.x)*ux+(t.z-p.z)*uz;
      if(up>0){const cut=g>=FOOT_MAX?1:0.65*(g-FOOT_SLOW)/(FOOT_MAX-FOOT_SLOW);t.x-=ux*up*cut;t.z-=uz*up*cut;}
      if(g>FOOT_MAX){steep=true;const l=Math.sqrt(1+g*g);p.sl=Math.min(FOOT_SLIDE,(p.sl||0)+9.8*(g-0.85)/l*dt);p.slx=-ux/l;p.slz=-uz/l;}}}
  if(p.sl>0){if(!steep)p.sl=Math.max(0,p.sl-14*dt);t.x+=p.slx*p.sl*dt;t.z+=p.slz*p.sl*dt;if(p.sl>FOOT_TUMBLE){footFall(p.slx*p.sl,p.slz*p.sl);return;}}
  pushBoxes(t,0.4,p.inside?intBoxes(p.inside,p.y):ins?ins.boxes:gatherBoxes(t.x,t.z),p.inside?undefined:p.y);
  if(!ins&&outBlocked(t.x,t.z,p.y)){if(!outBlocked(t.x,p.z,p.y))t.z=p.z;else if(!outBlocked(p.x,t.z,p.y))t.x=p.x;else{t.x=p.x;t.z=p.z;}}
  if(p.inside&&intBlocked(p.inside,t.x,t.z,p.y)){  // the side of a staircase or the edge of a floor: slide along it, or stop
    if(!intBlocked(p.inside,t.x,p.z,p.y))t.z=p.z;else if(!intBlocked(p.inside,p.x,t.z,p.y))t.x=p.x;else{t.x=p.x;t.z=p.z;}}if(!ins)for(const c of nearCars(t.x,t.z,6))if(Math.abs(c.obj.position.y-p.y)<2)pushCarOBB(t,0.4,c);  // (not a car on the street below a platform)
  if(!ins)for(const q of peds)if(q.ok&&Math.abs(q.man.g.position.y-p.y)<2){const g=q.man.g.position,dx=t.x-g.x,dz=t.z-g.z,d=Math.hypot(dx,dz);if(d<0.72&&d>1e-4){t.x+=dx/d*(0.72-d);t.z+=dz/d*(0.72-d);}}  // people are solid
  if(!ins){airFolkPush(t,p.y);castleFolkPush(t,p.y);townFolkPush(t,p.y);nfkPush(t,p.y);beachFolkPush(t,p.y);ckFolkPush(t,p.y);azFolkPush(t,p.y);touristPush(t,p.y);}  // (and the people at the airports: js/airfolk.js, at the castle: js/castlefolk.js, in Sunset Cay's town: js/v2folk.js)
  // (off the ground, or on open ground: not into ground that stands more than a step over your feet, a cliff's face)
  let gt=ins?0:groundY(t.x,t.z,p.y);if(!ins&&(fs||p.y>g0+0.05)&&gt>p.y+0.6+1.3*Math.hypot(t.x-p.x,t.z-p.z)){t.x=p.x;t.z=p.z;gt=g0;}
  const moved=Math.hypot(t.x-p.x,t.z-p.z)/Math.max(dt,1e-4),vx=(t.x-p.x)/Math.max(dt,1e-4),vz=(t.z-p.z)/Math.max(dt,1e-4);p.x=t.x;p.z=t.z;
  const gy=p.inside?intFloor(p.inside,p.x,p.z,p.y):p.deck?p.deck.y:gt;if(inp.jump&&p.y<=gy+0.01&&!steep)p.vy=6.5;
  p.vy-=20*dt;p.y+=p.vy*dt;
  if(p.y<=gy||(p.vy<=0&&p.y-gy<0.45&&!steep)){const hit=p.vy;p.y=gy;p.vy=0;if(hit<-FOOT_FALL&&!ins){footFall(vx,vz);return;}}  // (you walk down stairs and kerbs instead of hopping; not down a cliff: there you fall)
  // your model (js/people.js): a leap while you're off the ground, leaning into a turn, the head turning to where the camera looks
  const M=p.man,air=p.y>gy+0.05,dl=wrapA(cam.yaw-p.h);M.air=air?p.vy:null;M.rollT=clamp(turn/Math.max(dt,1e-3)*moved*0.006,-0.14,0.14);
  M.look=Math.abs(dl)<1.9?[clamp(dl,-1.1,1.1)*0.85,clamp((0.14-cam.pitch)*0.5,-0.35,0.35)]:null;
  M.g.position.set(p.x,p.y,p.z);M.g.rotation.y=p.h;animPerson(M,air?0:moved,dt);
  if(cam.fp){M.lean=M.tw=M.roll=0;poseRig(M);}  // (first person: the camera is at your eyes, so the chest stays under them)
}
// a car pushed out of walls and posts (other cars are crashes: js/crash.js); returns how far it was pushed
function carBoxPush(c){
  const pos=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h),boxes=gatherBoxes(pos.x,pos.z);let tx=0,tz=0;
  const e=c.T.hl-0.8,rad=c.T.hw+0.05;  // three circles along the car's length
  for(const o of [-e,0,e]){const t={x:pos.x+s*o,z:pos.z+co*o},bx=t.x,bz=t.z;
    pushBoxes(t,rad,boxes,pos.y);
    const dx=t.x-bx,dz=t.z-bz;pos.x+=dx;pos.z+=dz;tx+=dx;tz+=dz;}
  return [tx,tz];}
function drive(dt,inp){
  const c=player.car,T=c.T,v0=c.v,hb=inp.jump,th=engineStep(c,dt,inp.y);  // (a stalled or dead engine gives no power: js/damage.js)
  // damage (js/damage.js): less top speed and pull, and a smashed front corner pulls the steering its way
  const dm=c.dmg||0,top=T.top*(1-0.45*dm),acc=T.accel*(1-0.4*dm),st=-inp.x-(Math.abs(c.v)>2?dmgPull(c):0);
  // each type accelerates at its own rate, fading out as it nears its own top speed
  if(th>0)c.v+=(c.v<0?24:acc*(1-Math.pow(clamp(c.v/top,0,1),4)))*th*dt;else if(th<0)c.v-=(c.v>0.5?26:7)*(-th)*dt;else c.v-=c.v*0.5*dt;
  if(hb)c.v*=Math.exp(-1.2*dt);  // handbrake: slows you, but mostly makes the back slide
  if(c.obj.position.y<SEA_Y-0.15&&!c.vy)c.v*=Math.exp(-1.6*dt);  // wheels in the water (a river, the shallows): heavy going
  if(th<=0)c.v-=c.v*Math.abs(c.v)*0.006*dt;  // air drag when coasting; on the throttle the fade above sets the top speed
  c.v=clamp(c.v,-9,top);
  c.brk=(th<0&&v0>0.5)||(hb&&Math.abs(v0)>0.5);c.rev=c.v<-0.3||(th<0&&v0<=0.5);  // brake and reversing lights (updateCarLamps in js/carparts.js)
  c.steer+=(st-c.steer)*(1-Math.exp(-dt*8));c.wsteer=c.steer*(T.bike?0.25:0.55);
  const sp=Math.abs(c.v),turn=(1-0.75*Math.min(1,(c.wh||0)/0.3))*c.steer*1.9*T.steer*Math.min(1,sp/6)*(1-0.5*Math.min(1,sp/34))*Math.sign(c.v)*(hb?1.7:1);
  // drift: the car keeps its momentum when it turns, so it picks up sideways speed (vl, + = to the right),
  // and tyre grip removes it over time. Grip drops at high speed and a lot with the handbrake, so the back slides.
  let Vx=-Math.sin(c.h)*c.v+Math.cos(c.h)*c.vl,Vz=-Math.cos(c.h)*c.v-Math.sin(c.h)*c.vl;
  // spin from a crash (c.wy, js/crash.js): the tyres slow it, much less with the handbrake
  c.wy=(c.wy||0)*Math.exp(-(hb?0.8:2.2)*T.grip*dt);if(Math.abs(c.wy)<0.01)c.wy=0;
  c.h+=turn*dt+c.wy*dt;const fx=-Math.sin(c.h),fz=-Math.cos(c.h),rx=-fz,rz=fx,pos=c.obj.position;
  c.v=Vx*fx+Vz*fz;c.vl=Vx*rx+Vz*rz;
  c.vl*=Math.exp(-(hb?1.1:lerp(9,3.5,clamp((sp-14)/20,0,1)))*T.grip*dt);
  pos.x+=(fx*c.v+rx*c.vl)*dt;pos.z+=(fz*c.v+rz*c.vl)*dt;
  // (a wall of ground, the foot of a cliff: where the smooth ground (slopeY, js/world.js) has risen more on the way
  // than a slope of about 55 degrees would, with the car on it: the car is put back, and bounces off or scrapes along
  // the face. Otherwise a fast car was carried up any cliff: its face is only a few metres across)
  {const mx=(fx*c.v+rx*c.vl)*dt,mz=(fz*c.v+rz*c.vl)*dt,st=Math.hypot(mx,mz);
    if(st>1e-4&&c.th!==undefined&&Math.abs(pos.y-c.th)<0.6&&slopeY(pos.x,pos.z,pos.y)>c.th+0.35+1.45*st){
      const gx=slopeY(pos.x+1.5,pos.z,pos.y)-slopeY(pos.x-1.5,pos.z,pos.y),gz=slopeY(pos.x,pos.z+1.5,pos.y)-slopeY(pos.x,pos.z-1.5,pos.y),gl=Math.hypot(gx,gz)||1,nx=-gx/gl,nz=-gz/gl;
      pos.x-=mx;pos.z-=mz;Vx=fx*c.v+rx*c.vl;Vz=fz*c.v+rz*c.vl;const vn=Vx*nx+Vz*nz;
      if(vn<-2){Vx-=nx*vn*1.25;Vz-=nz*vn*1.25;cam.shake=Math.min(1,-vn/15);carThud(cam.shake);carDentWall(c,nx,nz,-vn*1.25);}
      else{if(vn<0){Vx-=nx*vn;Vz-=nz*vn;}Vx*=0.96;Vz*=0.96;}
      c.v=Vx*fx+Vz*fz;c.vl=Vx*rx+Vz*rz;}}
  {const hv=propHits(c,fx*c.v+rx*c.vl,fz*c.v+rz*c.vl);if(hv){c.v=hv[0]*fx+hv[1]*fz;c.vl=hv[0]*rx+hv[1]*rz;}}  // knocking down lamp posts, bins... (js/breakables.js)
  const [hx,hz]=carBoxPush(c);
  if(hx||hz){const n=Math.hypot(hx,hz),nx=hx/n,nz=hz/n;Vx=fx*c.v+rx*c.vl;Vz=fz*c.v+rz*c.vl;const vn=Vx*nx+Vz*nz;
    if(vn<-2){Vx-=nx*vn*1.25;Vz-=nz*vn*1.25;cam.shake=Math.min(1,-vn/15);carThud(cam.shake);carDentWall(c,nx,nz,-vn*1.25);}  // hit: bounce off a little
    else{if(vn<0){Vx-=nx*vn;Vz-=nz*vn;}Vx*=0.96;Vz*=0.96;}  // scrape: slide along it
    c.v=Vx*fx+Vz*fz;c.vl=Vx*rx+Vz*rz;}
  crashPlayer(c);  // other cars: both shoved and spun by their masses (js/crash.js)
  layTyreMarks(c,Math.abs(c.vl)>2.5||(hb&&sp>6)||Math.abs(c.wy)>1);
  // suspension: the wheels follow the ground at once and the body lags on springs, so kerbs make it bob;
  // the nose lifts when you accelerate and dips when you brake, and the body leans in turns
  // (where the ground drops away, off the end of a bank, say, the car flies and falls: c.vy; it lands with a thud and a bounce)
  // (on a hill, js/terrain.js: the drop of the slope itself doesn't count, so the car follows it without hopping or
  // bobbing, and the car tilts with the ground and runs faster downhill)
  // (the same on the islands' open ground and roads: slopeY, js/world.js. Only as much of the ground's rise or fall as
  // a slope of about 50 degrees would give in this frame counts as slope: off a cliff or a bridge's edge the car falls)
  const g=groundY(pos.x,pos.z,pos.y,true),hh=slopeY(pos.x,pos.z,pos.y),sl=Math.hypot(c.v,c.vl||0)*dt*1.2+0.03,tdy=c.th===undefined?0:clamp(hh-c.th,-sl,sl);c.th=hh;c.vy=c.vy||0;
  if(pos.y>g+0.08-Math.min(0,tdy)||c.vy<0){c.vy-=20*dt;pos.y+=c.vy*dt;if(pos.y<=g){if(c.vy<-4){carThud(Math.min(1,-c.vy/14));c.svy+=c.vy*0.3;}if(T.bike&&c.vy<-9&&!c.throwQ)c.throwQ={vx:-Math.sin(c.h)*c.v,vz:-Math.cos(c.h)*c.v};pos.y=g;c.vy=0;}}
  else{c.sy-=g-pos.y-tdy;pos.y=g;}
  {const T=c.T,fx=-Math.sin(c.h),fz=-Math.cos(c.h),hl=T.hl*0.8,hw=T.hw*0.9;
    const tp=Math.atan2(slopeY(pos.x+fx*hl,pos.z+fz*hl,pos.y)-slopeY(pos.x-fx*hl,pos.z-fz*hl,pos.y),2*hl),tr=Math.atan2(slopeY(pos.x-fz*hw,pos.z+fx*hw,pos.y)-slopeY(pos.x+fz*hw,pos.z-fx*hw,pos.y),2*hw),e=1-Math.exp(-dt*10);
    const lean=T.bike?bikeLean(turn,c.v)+(c.foot||0)*0.09:0;  // a bike leans into the turn (js/bikes.js), and onto your foot when stopped (js/carboard.js)
    c.obj.rotation.order='YXZ';c.obj.rotation.x+=(tp-c.obj.rotation.x)*e;c.obj.rotation.z+=(tr+lean-c.obj.rotation.z)*e;
    // (gravity along the slope; from about 25 degrees it pulls harder and harder, so nothing drives up a slope steeper
    // than about 40 degrees, it rolls back; on a steep side slope the car slides down sideways)
    if(pos.y<=g+0.01){const st=clamp((Math.abs(tp)-0.42)/0.33,0,1),sr=clamp((Math.abs(tr)-0.4)/0.3,0,1);c.v-=9.8*Math.sin(tp)*(0.6+1.6*st*st*(3-2*st))*dt;if(sr>0)c.vl=(c.vl||0)-9.8*Math.sin(tr)*1.2*sr*dt;}}
  c.obj.rotation.y=c.h;
  c.svy+=(-160*c.sy-10*c.svy)*dt;c.sy=clamp(c.sy+c.svy*dt,-0.25,0.25);
  const pitch=clamp((c.v-v0)/Math.max(dt,1e-4)*0.004,-0.06,0.045);
  c.pw+=(-90*(c.pa-pitch)-9*c.pw)*dt;c.pa+=c.pw*dt;
  c.rig.position.y=c.sy;c.rig.rotation.x=c.pa;
  if(T.wheelie){bikeWheelie(c,dt,inp,th,!c.vy);bikeWheelieRig(c);}  // a wheelie on Shift (js/bikes.js)
  c.rig.rotation.z+=((c.T.bike?0:clamp(turn*c.v*0.01,-0.07,0.07))-c.rig.rotation.z)*(1-Math.exp(-dt*6));
  player.x=pos.x;player.z=pos.z;player.y=pos.y;
  if(T.bike)bikeFoot(c,dt,th);
  if(c.throwQ)bikeThrowPlayer(c);  // thrown off your bike (js/bikefall.js)
}
function interact(){
  if(!playing()||fading)return;const p=player;
  if(p.fall||p.board)return;
  if(p.boat){boatExit();return;}  // at the helm of a boat (js/v2boats.js)
  {const B=nearBoat();if(B){boatEnter(B);return;}}
  if(p.cart){cartExit();return;}  // riding Azure Isle's shuttle (js/v2cart.js)
  {const C=nearCart();if(C){cartBoard(C);return;}}
  {const C=nearSafari();if(C){safariBoard(C);return;}}  // a safari truck at Safari Station (js/v2safari.js)
  if(p.heli){heliExit();return;}  // flying a helicopter (js/helicopter.js)
  {const H=nearHeli();if(H){heliEnter(H);return;}}  // (down on the ground after falling off a bike: js/bikefall.js; getting in or out: js/carboard.js)
  if(serviceUse())return;  // at a café's table with the waiter there: the menu (js/v2service.js)
  if(p.sit){standUp();return;}  // sitting on a bench (js/seats.js)
  {const B=nearCounter();if(B){shopTalk(B);return;}}  // (its staff: buy, or chat, js/v2things.js)
  if(seaUse())return;  // a pearl or the wreck's chest, diving round Sunset Cay (js/v2sea.js)
  if(thingUse())return;  // a newspaper, the hotel's computer, a sign, someone to talk to on Sunset Cay (js/v2things.js)
  if(liftUse())return;  // the hotel's lift on Sunset Cay: call it, or choose a floor (js/v2hotel.js)  // at a shop's counter on Sunset Cay (js/v2shops.js)
  if(p.plane){planeExit();return;}  // on a flight (js/flights.js)
  {const b=boardablePlane();if(b){if(validFlight(b.q))boardPlane(b.q);else noFlight(b);return;}}
  {const at=nearCheckIn();if(at){buyFlight(at);return;}}
  if(nearRailCounter()){showRailTickets(ML_ST.gpt);return;}
  {const st=nearStationTickets();if(st){showRailTickets(st);return;}}
  {const st=ntrTixAt();if(st){ntrShowTickets(st);return;}}  // (the new world's ticket windows and machines: js/nwtrains.js)
  if(p.train){trainExit();return;}
  {const nb=ntrBoardable();if(nb){ntrBoard(nb);return;}}  // (a new world train at your platform)  // on a train (js/trains.js)
  {const tb=boardableTrain();if(tb){boardTrain(tb);return;}}
  {const mb=boardableMetro();if(mb){boardMetro(mb);return;}}  // a metro train standing at your platform (js/metro.js)  // a train standing at your platform  // the terminus's ticket counters and machines (js/terminus.js)
  if(p.ship){if(!nearGangway()){const st=nearSeat();if(st){sitDown(st);return;}}shipExit();return;}  // aboard a cruise ship (js/cruise.js); a seat (js/seats.js)
  {const sb=boardableShip();if(sb){if(validTicket(sb))boardShip(sb);else noTicket(sb);return;}}  // (only with a ticket)
  {const td=nearTicketDesk();if(td){buyTicket(td);return;}}
  if(p.bus){busExit();return;}  // on a bus (js/bus.js)
  if(p.taxi){taxiExit();return;}  // in a taxi (js/taxi.js)
  {const tx=boardableTaxi();if(tx){boardTaxi(tx);return;}}
  {const bb=boardableBus();if(bb){const no=bb.bus.line.inter&&interBoardNo(bb,bb.bus.at);if(no){toast(no);return;}boardBus(bb);return;}}  // (an intercity coach needs a ticket: js/intercity.js)
  {const D=nearDepotCounter();if(D){showBusTickets(D);return;}}  // a depot's ticket office (js/intercity.js)
  if(p.wheel){wheelExit();return;}  // on the big wheel (js/pier.js)
  if(nearWheelGate()){boardWheel();return;}
  if(p.inside){if(nearExit())exitInterior();else if(nearLift())liftUp();else if(nearBed())sleep();return;}  // indoors, E leaves (at the door you came in by) or takes the lift
  if(p.deck){if(nearLift())liftDown();return;}
  {const G=nearPitchGate();if(G){openPitchGate(G);return;}}  // a park pitch's gate (js/parklife.js)
  if(!p.car){const d=nearDoor(p.x,p.z,1.4);if(d){enterInterior(d);return;}}
  if(p.car&&canBoard(p.car)){if(Math.abs(p.car.v)>BAIL_V)bailOut();else boardOut();return;}  // (climbing out, or at speed diving out: js/carboard.js)
  if(p.car){const c=p.car,pos=c.obj.position,co=Math.cos(c.h),s=Math.sin(c.h);
    for(const side of [-1,1]){const t={x:pos.x+side*co*(c.T.hw+1.2),z:pos.z-side*s*(c.T.hw+1.2)};
      const blocked=gatherBoxes(t.x,t.z).some(b=>boxNear(b,t.x,t.z,0.4));
      if(!blocked||side===1){p.x=t.x;p.z=t.z;break;}}
    c.v=c.vl=c.wy=0;c.steer=0;c.sy=c.svy=c.pa=c.pw=0;c.rig.position.y=0;c.rig.rotation.set(0,0,0);if(c.T.bike)rideOff(c);else carDriveOff(c);c.src='free';freeCars.push(c);
    carThud(0.12);p.car=null;p.h=c.h;p.y=groundY(p.x,p.z,c.obj.position.y);p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);return;}
  let best=null,bd=1.8;for(const c of nearCars(p.x,p.z,7)){if(npcBusy(c))continue;const d=obbDist(p.x,p.z,c);if(d<bd){bd=d;best=c;}}  // (not one somebody else is getting into or out of: js/carboard.js)
  if(!best){const st=nearSeat();if(st)sitDown(st);return;}if(canBoard(best)){boardIn(best);return;}  // (no car: a bench to sit on? js/seats.js) (walking to the door and climbing in: js/carboard.js)
  carThud(0.12);if(best.bus)takeBus(best);  // (a bus: instant; it leaves its line: js/bus.js)
  detach(best);best.knock=null;best.wreck=false;best.down=0;p.car=best;p.myCar=best;p.man.g.visible=false;cam.lastLook=0;if(best.T.bike)rideOn(best);else{carGeo(best.type,best.col,false,false,'e');carDriveOn(best);}  // (on a bike you're seen riding it: js/bikes.js; in a car, at the wheel: js/carparts.js)
}
export {player,cam,walk,carBoxPush,drive,interact};

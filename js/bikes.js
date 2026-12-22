import * as THREE from 'three';
import {SKINS,clamp,lerp} from './util.js';
import {scene} from './renderer.js';
import {propMat} from './textures.js';
import {riderHelmet} from './riderhelmet.js';
import {detailed} from './visuals.js';
import {GB} from './geometry.js';
import {CAR_TYPES,CHROME,GLASS,HEAD,TAIL,TRIM,carGeo} from './cars.js';
import {FA,PP,SH,TH,UA,ppArm,ppHead,ppLeg,ppTorso,setPose,standPose} from './people.js';
import {carThud,player,toast} from './index.js';  // (files loaded later: index.js runs every module in order)
/* ---------- two-wheelers ----------
   Scooters, motorbikes and cruisers are CAR_TYPES with bike set, so traffic, parking, getting on, driving, collisions
   and saving all work as for cars. What's different: two wheels in the middle (wx 0; ww how wide the tyres are,
   updateWheels), one headlamp, and they lean into turns (traffic: from how fast it turns, updateTraffic; yours: from
   your speed and steering, drive()); standing, a bike leans a little onto its stand (BIKE_STAND). Traffic bikes carry
   a rider baked into their model (carGeo(type, col, false, true): bikeRider); riding one yourself, your own model
   sits on it (rideOn / rideOff, js/player.js). ride: where the rider sits (hy, hz: the hips), the footrests (foot: y,
   z) and the handlebar grips (bar: y, z), and how far forward they lean (lean, radians); riderPose works the knees and
   elbows out from those. */
const BIKE_MIX=['scooter','scooter','scooter','motorbike','motorbike','cruiser'],BIKE_SHARE=0.12,BIKE_STAND=0.1;
// how far a bike leans (radians) turning at w rad/s at v m/s. The true lean, atan(w·v/g), is far too much here: the
// game's bikes turn much tighter than real ones (a 4 m circle at 30 km/h would mean 60°). So it's eased in (rising
// gently, levelling off toward BIKE_LEAN, ~36°) and smaller at low speed: ~12° round a corner at 20 km/h, ~18° at
// 30, ~25-30° sweeping fast
const BIKE_LEAN=0.62;
function bikeLean(w,v){const L=Math.atan(Math.abs(w*v)/9.8),k=0.4+0.6*clamp((Math.abs(v)-3)/12,0,1);
  return Math.sign(w*v)*BIKE_LEAN*Math.tanh(0.55*L/BIKE_LEAN)*k;}
const RIDER_TOPS=[0x24262b,0x3b2a20,0x2d3a55,0x6b1f1f,0x2f4a2f,0x4a4f57],RIDER_LEGS=[0x23262e,0x2d3a55,0x3a3a3a];
Object.assign(CAR_TYPES,{
  scooter:{name:'Scooter',bike:1,top:16.5,accel:7.5,steer:1.45,grip:1.1,hw:0.36,hl:0.95,wr:0.25,wx:0,wz:0.64,ww:0.45,pitch:1.7,cam:-3.4,hy:0.98,ty:0.68,
    ride:{hy:0.92,hz:0.2,foot:[0.33,-0.2],bar:[1.12,-0.4],lean:0.2},build(B,L,col){
    B.loft([[-0.78,0.3,1.02,0.12],[-0.7,0.26,1.06,0.21],[-0.56,0.3,1.0,0.19],[-0.46,0.3,0.62,0.15]],col,{nT:3,nB:3,tumble:0.8,seg:10});  // the leg shield
    B.box(0,0.24,-0.06,0.32,0.08,0.78,TRIM);  // the floorboard
    B.loft([[-0.02,0.28,0.4,0.14],[0.16,0.28,0.7,0.2],[0.55,0.3,0.8,0.22],[0.85,0.42,0.78,0.17],[0.97,0.56,0.74,0.08]],col,{nT:3,nB:3,tumble:0.85,seg:10});  // the body under the seat
    B.blob(0,0.77,0.36,0.32,0.12,0.66,0x2a2422,{seg:8,rings:4});  // the seat
    B.tube(0,0.88,-0.66,0,1.08,-0.45,0.05,0.045,col,6);B.blob(0,0.96,-0.58,0.3,0.18,0.24,col,{seg:8,rings:4});  // the steering column and headset
    B.tube(-0.36,1.1,-0.42,0.36,1.1,-0.42,0.022,0.022,CHROME,5);for(const sx of [-1,1])B.tube(sx*0.26,1.1,-0.42,sx*0.38,1.1,-0.42,0.032,0.032,TRIM,6);  // the handlebar and grips
    for(const sx of [-1,1]){B.tube(sx*0.2,1.1,-0.46,sx*0.26,1.3,-0.48,0.012,0.012,CHROME,4);B.blob(sx*0.27,1.28,-0.49,0.11,0.07,0.03,CHROME,{seg:6,rings:3});}  // mirrors
    B.tube(0,0.25,-0.64,0,0.9,-0.68,0.035,0.035,TRIM,5);B.blob(0,0.5,-0.66,0.15,0.08,0.44,col,{seg:8,rings:3});  // the fork, the front mudguard
    B.blob(0.08,0.16,0.48,0.16,0.22,0.42,0x44464c,{seg:6,rings:3});B.tube(-0.12,0.24,0.3,-0.14,0.28,0.88,0.04,0.045,CHROME,6);  // the engine, the exhaust
    L.blob(0,0.92,-0.71,0.17,0.12,0.05,HEAD,{seg:8,rings:3,dark:1});L.blob(0,0.66,0.97,0.15,0.07,0.04,TAIL,{seg:6,rings:3,dark:1});}},
  motorbike:{name:'Motorbike',bike:1,wheelie:1,top:45,accel:20,steer:1.35,grip:1.2,hw:0.4,hl:1.06,wr:0.31,wx:0,wz:0.7,ww:0.6,pitch:1.5,cam:-3,hy:0.83,ty:0.88,
    ride:{hy:0.98,hz:0.3,foot:[0.4,0.22],bar:[1.0,-0.38],lean:0.6},build(B,L,col){
    B.blob(0,0.7,-0.26,0.42,0.33,0.62,col,{seg:10,rings:5});  // the tank
    B.loft([[-1.03,0.62,0.86,0.06],[-0.96,0.5,1.0,0.17],[-0.76,0.44,1.05,0.24],[-0.52,0.5,1.0,0.24],[-0.4,0.6,0.92,0.2]],col,{nT:3,nB:3,tumble:0.75,seg:10});  // the fairing
    B.loft([[-0.9,0.98,1.0,0.12],[-0.72,1.0,1.17,0.17],[-0.6,1.0,1.18,0.15]],GLASS,{nT:3,nB:3,tumble:0.8,seg:8,dark:1});  // the screen
    B.box(0,0.24,0,0.3,0.4,0.52,0x3c3e44);B.blob(0,0.26,-0.28,0.3,0.34,0.3,0x55585e,{seg:6,rings:3});  // the engine
    B.loft([[0.1,0.64,0.8,0.16],[0.4,0.7,0.86,0.15],[0.8,0.78,0.94,0.12],[1.07,0.86,0.96,0.04]],col,{nT:3,nB:3,tumble:0.8,seg:8});  // the tail
    B.blob(0,0.8,0.3,0.3,0.13,0.52,0x1b1b1d,{seg:8,rings:4});  // the seat
    for(const sx of [-1,1]){B.tube(sx*0.09,0.31,-0.7,sx*0.09,1.0,-0.5,0.035,0.035,CHROME,5);  // the forks
      B.tube(sx*0.11,0.48,0.2,sx*0.1,0.31,0.7,0.035,0.03,TRIM,5);B.tube(sx*0.14,0.4,0.22,sx*0.28,0.4,0.22,0.02,0.02,CHROME,4);  // the swingarm, footrests
      B.tube(sx*0.08,1.0,-0.42,sx*0.36,0.98,-0.38,0.022,0.022,TRIM,5);}  // the clip-on bars
    B.blob(0,0.6,-0.72,0.14,0.06,0.42,col,{seg:8,rings:3});B.tube(0.16,0.3,0.15,0.2,0.62,0.98,0.06,0.075,CHROME,8);  // the mudguard, the exhaust
    L.blob(0,0.78,-1.0,0.22,0.1,0.05,HEAD,{seg:8,rings:3,dark:1});L.blob(0,0.86,1.06,0.14,0.05,0.04,TAIL,{seg:6,rings:3,dark:1});}},
  cruiser:{name:'Cruiser',bike:1,top:37,accel:13,steer:1,grip:1.05,hw:0.45,hl:1.2,wr:0.33,wx:0,wz:0.82,ww:0.7,pitch:0.7,cam:-2.8,hy:0.84,ty:0.74,
    ride:{hy:0.8,hz:0.24,foot:[0.43,-0.42],bar:[1.12,-0.26],lean:-0.05},build(B,L,col){
    B.blob(0,0.72,-0.3,0.4,0.28,0.66,col,{seg:10,rings:5});  // the teardrop tank
    B.tube(0,0.95,-0.58,0,0.35,-0.28,0.04,0.04,TRIM,5);B.tube(0,0.3,-0.28,0,0.42,0.75,0.035,0.035,TRIM,5);  // the frame
    B.blob(0,0.18,-0.06,0.3,0.26,0.5,0x55585e,{seg:6,rings:3});
    B.tube(0,0.34,-0.12,0,0.7,-0.34,0.12,0.11,CHROME,8);B.tube(0,0.34,0.02,0,0.7,0.18,0.12,0.11,CHROME,8);  // the V-twin
    B.blob(0,0.64,0.18,0.38,0.13,0.62,0x2a2422,{seg:8,rings:4});  // the low seat
    B.loft([[0.42,0.62,0.7,0.17],[0.82,0.66,0.74,0.18],[1.16,0.44,0.6,0.15]],col,{nT:3,nB:3,tumble:0.8,seg:8});  // the rear mudguard
    B.blob(0,0.6,-0.84,0.16,0.08,0.5,col,{seg:8,rings:3});  // the front one
    for(const sx of [-1,1]){B.tube(sx*0.1,0.33,-0.82,sx*0.1,1.0,-0.54,0.04,0.04,CHROME,5);  // the raked forks
      B.tube(sx*0.1,1.0,-0.5,sx*0.14,1.13,-0.3,0.024,0.024,CHROME,5);B.tube(sx*0.14,1.13,-0.3,sx*0.42,1.12,-0.24,0.022,0.022,CHROME,5);  // the wide bars
      B.box(sx*0.28,0.38,-0.42,0.16,0.03,0.3,TRIM);}  // the footboards
    for(const y of [0.26,0.36])B.tube(0.2,y,-0.1,0.22,y+0.06,1.12,0.05,0.05,CHROME,6);  // twin pipes
    B.tube(0,0.94,-0.62,0,0.95,-0.74,0.14,0.15,CHROME,10);L.blob(0,0.82,-0.76,0.26,0.26,0.06,HEAD,{seg:10,rings:4,dark:1});  // the big round headlamp
    L.blob(0,0.7,1.17,0.12,0.06,0.04,TAIL,{seg:6,rings:3,dark:1});}},
});
// two joints (hip and knee, or shoulder and elbow) reaching from the first joint to a point dy, dz away: the upper
// part's angle (as ppDir) and the lower part's bend; knee: the joint points forward and the lower part swings back
function ik2(dy,dz,L1,L2,knee){const d=clamp(Math.hypot(dy,dz),0.05,L1+L2-0.005),phi=Math.atan2(-dz,-dy);
  const al=Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)),be=Math.PI-Math.acos(clamp((L1*L1+L2*L2-d*d)/(2*L1*L2),-1,1));
  return knee?[phi+al,-be]:[phi-al,be];}
// how a rider sits on a type: the whole body is turned forward by lean about the hips, so the limbs' angles count from it
function riderPose(T){if(T._pose)return T._pose;const R=T.ride,lean=R.lean,sh=PP.sh[1]-PP.hip[1];
  const [leg,knee]=ik2(R.foot[0]-R.hy,R.foot[1]-R.hz,TH,SH+0.05,true);
  const sy=R.hy+sh*Math.cos(lean),sz=R.hz-sh*Math.sin(lean),[arm,elbow]=ik2(R.bar[0]-sy,R.bar[1]-sz,UA,FA+0.08,false);
  return T._pose={lean,leg:leg+lean,knee,arm:arm+lean,elbow};}
// where a standing person's origin (the feet) goes so that their hips are on the seat, turned forward by lean
const riderAt=(R,lean)=>[R.hy-PP.hip[1]*Math.cos(lean),R.hz+PP.hip[1]*Math.sin(lean)];
function ppHelmet(B,c){B.blob(0,1.535,0.012,0.3,0.35,0.34,c,{seg:10,rings:5,n:2.2});B.blob(0,1.64,-0.135,0.235,0.1,0.075,0x1a1d22,{seg:8,rings:3,dark:1});}
// a rider baked into a traffic bike's model: clothes and skin picked from the bike's colour, a helmet
function bikeRider(B,T,col){const P=riderPose(T),R=T.ride,G=new GB(),h=Math.imul(col+1,2654435761)>>>0;
  const top=RIDER_TOPS[h%RIDER_TOPS.length],legs=RIDER_LEGS[(h>>>5)%RIDER_LEGS.length],skin=SKINS[(h>>>9)%SKINS.length];
  ppTorso(G,top);ppHead(G,skin);ppHelmet(G,(h>>>13)%3?col:0x1c1d22);
  for(const sx of [-1,1]){ppLeg(G,sx*PP.hip[0],PP.hip[1],0,P.leg,P.knee,legs);ppArm(G,sx*PP.sh[0],PP.sh[1],0,P.arm,P.elbow,top,skin);}
  const g=G.build(),[y,z]=riderAt(R,P.lean);g.applyMatrix4(new THREE.Matrix4().makeRotationX(-P.lean).setPosition(0,y,z));B.geo(g,0,0,0,0);g.dispose();}
// you get on: the traffic rider (if any) goes, and your own model sits on the bike, wearing a helmet
let _helmet=null;
function rideOn(c){const m=player.man,P=riderPose(c.T),[y,z]=riderAt(c.T.ride,P.lean);
  if(c.rider){c.rider=false;c.rig.children[0].geometry=carGeo(c.type,c.col)[0];}
  if(!_helmet){_helmet=new THREE.Mesh(helmGeo(),propMat);_helmet.castShadow=true;}
  _helmet.position.set(0,0,0);_helmet.rotation.set(0,0,0);(m.hat||m.g).add(_helmet);c.rig.add(m.g);m.g.visible=true;m.g.position.set(0,y,z);m.g.rotation.set(-P.lean,0,0);setPose(m,P.leg,P.knee,P.arm,P.elbow);}
function rideOff(c){c.wh=c.whv=0;c.rig.position.z=0;const m=player.man;if(_helmet&&_helmet.parent)_helmet.parent.remove(_helmet);m.legL.rotation.z=m.legR.rotation.z=0;scene.add(m.g);m.g.rotation.set(0,0,0);standPose(m);c.obj.rotation.z=BIKE_STAND;}
// a white helmet resting on the seat of every bike nobody is riding (unless c.helm is false: someone took it): one
// instanced mesh for all of them (HELM, 1 draw call), placed by updateWheels (js/cars.js). You pick it up as you get
// on and put it back as you get off (the 'helmet' phase, js/carboard.js). The model is your own helmet's (helmGeo),
// built round a head at full height, so helmMid is its middle and helmSeat where that goes on a type's seat.
let _helmGeo=null,HELM=null;const HELM_MAX=64,_hm=new THREE.Matrix4();
function helmGeo(){if(!_helmGeo){const B=new GB();if(detailed('player'))riderHelmet(B);else ppHelmet(B,0xeef0f2);_helmGeo=B.build();_helmGeo.computeBoundingBox();}return _helmGeo;}
const helmMid=()=>{const b=helmGeo().boundingBox;return [(b.min.x+b.max.x)/2,(b.min.y+b.max.y)/2,(b.min.z+b.max.z)/2];};
const helmSeat=T=>{const b=helmGeo().boundingBox;return [0,T.ride.hy-0.06+(b.max.y-b.min.y)/2,T.ride.hz+0.04];};
const helmOn=c=>c.T.bike&&c.helm!==false&&!c.rider&&!c.down&&!c.knock&&c!==player.car&&Math.abs(c.obj.rotation.z)<0.5;
function helmPut(c){if(!HELM){HELM=new THREE.InstancedMesh(helmGeo(),propMat,HELM_MAX);HELM.castShadow=true;HELM.frustumCulled=false;HELM.count=0;HELM.n=0;scene.add(HELM);}
  if(HELM.n>=HELM_MAX)return;const [sx,sy,sz]=helmSeat(c.T),[mx,my,mz]=helmMid();c.rig.updateMatrix();
  HELM.setMatrixAt(HELM.n++,_hm.makeTranslation(sx-mx,sy-my,sz-mz).premultiply(c.rig.matrix).premultiply(c.obj.matrix));}
function helmDone(){if(!HELM)return;HELM.count=HELM.n;HELM.n=0;HELM.instanceMatrix.needsUpdate=true;}
// wheelies (the motorbike: T.wheelie): hold Shift on the throttle above WH_V and the front wheel lifts, the bike
// pivoting on its rear tyre. c.wh is the angle (radians), c.whv how fast it changes: a soft spring toward a balance
// point (higher on full throttle, lower coasting), so it bobs a little; let go of Shift, brake or slow down and it
// drops back onto the front wheel with a thump. While up, steering is much weaker. drive() pivots the rig
// (bikeWheelieRig) and updateWheels lifts the front wheel (wheelieFront). The HUD counts how long it's up.
const WH_V=4,WH_BAL=0.42,WH_MAX=0.62;let WH_BEST=0;
function bikeWheelie(c,dt,inp,th,onGround){
  const up=inp.run&&th>0&&c.v>WH_V&&onGround&&!c.eng;let a=c.wh||0,w=c.whv||0;
  if(up&&a<0.02&&w<=0)w=0.9;  // the pop as the front comes up
  if(up){const tgt=lerp(WH_BAL*0.7,WH_BAL*1.25,th)+0.05*Math.sin(performance.now()*0.0021);w+=(26*(tgt-a)-4.5*w)*dt;}
  else if(a>0)w-=(th<0?14:7)*dt;  // let go: it falls, faster when you brake
  a+=w*dt;if(a>WH_MAX){a=WH_MAX;w=Math.min(w,0);}
  if(a<=0){if(c.wh>0.05&&w<-1){carThud(Math.min(0.35,-w*0.08));c.svy-=w*0.4;c.pw-=w*1.2;
      const t=c.whT||0;if(t>2){WH_BEST=Math.max(WH_BEST,t);toast('Wheelie: '+t.toFixed(1)+' s'+(t>=WH_BEST?' (best!)':' (best '+WH_BEST.toFixed(1)+' s)'));}}
    a=0;w=0;c.whT=0;}
  else if(a>0.15)c.whT=(c.whT||0)+dt;
  c.wh=a;c.whv=w;}
// the rig turned about the rear tyre's contact point (z = wz, y = 0) by the wheelie's angle, on top of the springs
function bikeWheelieRig(c){const a=c.wh||0,wz=c.T.wz;c.rig.rotation.x+=a;c.rig.position.y+=wz*Math.sin(a);c.rig.position.z=wz*(1-Math.cos(a));}
// where the front wheel's hub is in a wheelie (y, z in the bike's frame)
function wheelieFront(T,a){return [T.wr*Math.cos(a)+2*T.wz*Math.sin(a),T.wz+T.wr*Math.sin(a)-2*T.wz*Math.cos(a)];}
export {BIKE_MIX,BIKE_SHARE,BIKE_STAND,BIKE_LEAN,bikeLean,RIDER_TOPS,RIDER_LEGS,ik2,riderPose,riderAt,ppHelmet,
  bikeRider,_helmet,rideOn,rideOff,_helmGeo,HELM,HELM_MAX,_hm,helmGeo,helmMid,helmSeat,helmOn,helmPut,helmDone,WH_V,
  WH_BAL,WH_MAX,WH_BEST,bikeWheelie,bikeWheelieRig,wheelieFront};

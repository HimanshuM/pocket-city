/* ---------- people ---------- */
import {phoneGeometry} from './grips.js';
import {streetCrowd,dressBatch} from './streetcrowd.js';
import {streetPose} from './streetmotion.js';
import {crowdCandidates,detailed} from './visuals.js';
import * as THREE from 'three';
import {CH,FAR_Z,HAIRS,PANTS,R0,SHIRTS,SKINS,clamp,pick} from './util.js';
import {scene} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,districtAt,groundY} from './world.js';
import {PIER_CX} from './pier.js';
import {termPedStep} from './cruise.js';
import {clutterBlocked} from './details.js';
import {blvdLoop,blvdNode} from './boulevard.js';
import {mtBlocked} from './metro.js';
import {nearCars,obbDist} from './collision.js';
import {hasSignals,walkAt} from './signals.js';
import {busPedStep,drawDogs,drawSticks,fallStep,focus,fwPose,fwStep,hornOn,kidList,kindBase,kindStep,knockDown,
  maybeWaitForBus,night,parkKidList,pedDive,pedHitter,pedKind,player,reactDir} from './index.js';  // (files loaded later: index.js runs every module in order)
/* the body, shared by you (makePerson), the crowds (makeCrowd) and the still people (bakePerson in js/cruise.js):
   rounded pieces standing on y 0, facing -z. The legs hang from the hips and the arms from the shoulders (PP: x out
   from the middle, y), so they can swing; dy/dz move the torso and head (sitting). */
const PP={hip:[0.1,0.84],sh:[0.205,1.47],shoe:0x2b2b2e},LIMB=0.84;
/* Proportions (2026-12-11): about 1.85 m tall with hair, the head a seventh of that, shoulders 0.55 m across, slim limbs
   (the first body was 2.05 m with a head 0.42 m tall and limbs twice as thick: a toy's). The joints' heights and the
   limbs' lengths (PP's y, TH, SH, UA, FA) are as they were, so every pose, seat and walk still fits. The pieces come
   in two grades: the plain ones here for the crowds and still people (one colour a piece, tinted per person), and
   finer ones with their own colours (ppFaceHi, ppClothesHi, hi in the limbs: a face, ears, a haircut, a collar,
   cuffs, trainers, thumbs) for makePerson's few real models: you, people indoors, the waiter. */
const ppShade=(c,k)=>(Math.min(255,((c>>16)&255)*k)<<16)|(Math.min(255,((c>>8)&255)*k)<<8)|Math.min(255,(c&255)*k);
// a smooth shape through rounded cross-sections stacked up y: S = [[y, half width, half depth, z of its middle], ...]
// from the bottom up, closed with a point at each end (n sides; e: how square the sections are, 2 an ellipse)
function ppLoft(B,S,col,n=10,dy=0,dz=0,e=2.3,R=null,s0=0.82,s1=1.02,start=0){const V=[],I=[],m=S.length,pw=v=>Math.sign(v)*Math.pow(Math.abs(v),2/e),gr=v=>Math.sign(v)*Math.pow(Math.abs(v),e-1);
  for(let i=0;i<m;i++){const [y,rx,rz,zc=0]=S[i],A=S[Math.max(0,i-1)],C=S[Math.min(m-1,i+1)],sl=(C[1]+C[2]-A[1]-A[2])/2/Math.max(1e-4,C[0]-A[0]);
    for(let j=0;j<=n;j++){const a=start+j/n*Math.PI*2,c=pw(Math.cos(a)),s=pw(Math.sin(a));let nx=gr(c)/rx,nz=gr(s)/rz;const l=Math.hypot(nx,nz)||1;nx/=l;nz/=l;const nl=Math.hypot(1,sl);
      V.push(c*rx,y+dy,zc+dz+s*rz,nx/nl,-sl/nl,nz/nl,s0+(s1-s0)*i/(m-1));}}
  for(let i=0;i<m-1;i++)for(let j=0;j<n;j++){const a=i*(n+1)+j,b=a+n+1;I.push(b,b+1,a,b+1,a+1,a);}
  const t=V.length/7;V.push(0,S[m-1][0]+dy,(S[m-1][3]||0)+dz,0,1,0,s1,0,S[0][0]+dy,(S[0][3]||0)+dz,0,-1,0,s0-0.02);
  for(let j=0;j<n;j++){I.push(t,(m-1)*(n+1)+j+1,(m-1)*(n+1)+j,j,j+1,t+1);}
  // (R = [x, y, z, a]: the shape hangs from a joint there, swung forward by a: a limb)
  if(R){const [x,y,z,a]=R,c=Math.cos(a),q=Math.sin(a);for(let i=0;i<V.length;i+=7){const vy=V[i+1],vz=V[i+2],ny=V[i+4],nz=V[i+5];V[i]+=x;V[i+1]=y+vy*c-vz*q;V[i+2]=z+vy*q+vz*c;V[i+4]=ny*c-nz*q;V[i+5]=ny*q+nz*c;}}
  B._emit(V,I,col);}
/* The body's shape (2026-12-13): the chest is a ribcage, not a slab: narrowest at the waist, deepest at the chest (which
   sits a little forward, the seat a little back), and its top slopes from the neck out to the shoulders, where the
   arm's own rounded top (PP_UPPER) makes the corner. The limbs are lofts too, thicker where the muscle is, and each
   lower part's top is a dome exactly as wide as the joint, so a knee or an elbow bends without a knot or a gap. */
const PP_HIPS=[[0.71,0.06,0.07,0.004],[0.75,0.13,0.098,0.006],[0.81,0.17,0.108,0.006],[0.87,0.17,0.106,0.005],[0.9,0.16,0.1,0.004]];
const PP_CHEST=[[0.87,0.172,0.108,0.005],[0.95,0.162,0.103,0.003],[1.05,0.152,0.099],[1.17,0.162,0.108,-0.008],[1.28,0.178,0.123,-0.014],[1.38,0.19,0.12,-0.008],[1.465,0.2,0.106],[1.5,0.178,0.09,0.006],[1.524,0.115,0.072,0.01],[1.54,0.062,0.058,0.012]];
// the limbs' sections, from the far end up to the joint (y 0) and over it: [y, half width, half depth, z of its middle]
const PP_THIGH=[[-0.42,0.058,0.06],[-0.3,0.068,0.072,0.002],[-0.16,0.082,0.088,0.005],[-0.05,0.084,0.096,0.007],[0.02,0.068,0.084,0.008],[0.06,0.04,0.05,0.008]];
const PP_SHIN=[[-0.38,0.04,0.044],[-0.26,0.047,0.052,0.006],[-0.13,0.056,0.064,0.012],[0,0.058,0.06,0.002],[0.036,0.04,0.042]];
const PP_UPPER=[[-0.3,0.04,0.042],[-0.2,0.046,0.05],[-0.1,0.052,0.056],[-0.03,0.055,0.059],[0.008,0.05,0.054],[0.03,0.026,0.03]];
const PP_FORE=[[-0.28,0.029,0.03],[-0.2,0.034,0.035],[-0.08,0.043,0.044],[0,0.041,0.042],[0.03,0.028,0.029]];
const ppLimb=(B,S,x,y,z,a,c,n)=>ppLoft(B,S,c,n,0,0,2,[x,y,z,a],0.92,1);
const PP_SKULL=[[1.568,0.035,0.04,-0.045],[1.6,0.07,0.085,-0.02],[1.64,0.086,0.105,-0.008],[1.69,0.094,0.115],[1.74,0.098,0.118,0.002],[1.79,0.09,0.11,0.006],[1.825,0.06,0.075,0.008]];
// (pc: the hips too, in the trousers' colour: makePerson. Without it the body ends at the shirt's hem, and the hips are
// the two rounds at the tops of the thighs, ppThigh: a crowd's torso is one colour, its shirt's)
function ppTorso(B,c,dy=0,dz=0,pc=null,n=9){if(pc!==null)ppLoft(B,PP_HIPS,pc,n,dy,dz,2.4);ppLoft(B,PP_CHEST,c,n,dy,dz,2.3);}
function ppHead(B,c,dy=0,dz=0){
  B.cyl(0,1.46+dy,dz+0.012,0.06,0.14,c,6,0.052,{top:false});ppLoft(B,PP_SKULL,c,8,dy,dz,2.2);
  B.blob(0,1.652+dy,dz-0.122,0.03,0.055,0.04,c,{seg:5,rings:3});  // nose
  for(const sx of [-1,1])B.blob(sx*0.04,1.704+dy,dz-0.108,0.034,0.028,0.02,0x1a1a1a,{seg:5,rings:3,dark:1});}  // eyes
function ppHair(B,c,dy=0,dz=0){B.blob(0,1.7+dy,dz+0.016,0.216,0.157,0.258,c,{seg:9,rings:5,n:2.4});B.blob(0,1.585+dy,dz+0.062,0.208,0.24,0.132,c,{seg:6,rings:4,n:2.3});}
// the finer head: a skull that narrows to a chin, ears, a nose, eyes with whites under brows, a mouth
function ppFaceHi(B,c,dy=0,dz=0,hair=0x2b1d14){const y=dy,z=dz;
  B.cyl(0,1.46+y,z+0.012,0.06,0.14,c,10,0.053,{top:false});ppLoft(B,PP_SKULL,c,16,dy,dz,2.2);
  for(const sx of [-1,1]){B.blob(sx*0.098,1.655+y,z+0.012,0.022,0.06,0.04,ppShade(c,0.93),{seg:6,rings:4});
    B.blob(sx*0.04,1.708+y,z-0.107,0.036,0.019,0.02,0xf2efe8,{seg:8,rings:4,dark:0.95});B.blob(sx*0.04,1.709+y,z-0.114,0.017,0.017,0.012,0x33241a,{seg:8,rings:4,dark:1});
    B.blob(sx*0.041,1.733+y,z-0.111,0.048,0.011,0.02,ppShade(hair,0.8),{seg:6,rings:3,dark:1});}
  B.blob(0,1.654+y,z-0.12,0.026,0.05,0.036,c,{seg:8,rings:5,dark:0.93});
  B.blob(0,1.612+y,z-0.105,0.05,0.011,0.016,0x9a5a4e,{seg:8,rings:3,dark:0.9});}
// the finer hair: a short cut, fuller on top, a fringe swept to one side
function ppHairHi(B,c,dy=0,dz=0){const y=dy,z=dz;
  B.blob(0,1.7+y,z+0.016,0.216,0.157,0.258,c,{seg:14,rings:7,n:2.4});B.blob(0,1.585+y,z+0.062,0.208,0.24,0.132,c,{seg:10,rings:5,n:2.3});
  B.blob(0.02,1.765+y,z-0.085,0.18,0.058,0.09,c,{seg:9,rings:4,n:2.2});B.blob(-0.045,1.8+y,z-0.02,0.11,0.058,0.19,ppShade(c,1.12),{seg:8,rings:4});
  for(const sx of [-1,1])B.blob(sx*0.097,1.69+y,z+0.004,0.02,0.06,0.05,c,{seg:6,rings:4});}
// the finer clothes on the body: a collar, a belt, back pockets
function ppClothesHi(B,shirt,pants,C=B){  // (C: the chest's builder, if it's a mesh of its own)
  C.blob(0,1.518,0.013,0.152,0.05,0.15,ppShade(shirt,0.86),{seg:12,rings:4,n:2.2});  // collar
  ppLoft(B,[[0.858,0.181,0.116,0.005],[0.926,0.181,0.116,0.005]],0x2a2420,12,0,0,2.4,null,0.9,1);  // belt (the hips stay put while the chest leans: it covers where they meet)
  for(const sx of [-1,1])B.box(sx*0.075,0.745,0.102,0.085,0.075,0.012,ppShade(pants,0.86));}  // back pockets
// the limbs come in two parts each, so knees and elbows bend: TH the thigh, SH the shin, UA the upper arm, FA the
// forearm. Each part hangs from its joint at (x, y, z), swung forward by a (radians); a lower part's angle is its own
// plus the joint above's (the crowd's parts are placed joint by joint: drawCrowd)
const TH=0.42,SH=0.38,UA=0.3,FA=0.28,ppDir=a=>[-Math.cos(a),-Math.sin(a)];
// (the dome at a thigh's top is half the hips: about as deep as it's tall, so it looks the same however the leg swings)
function ppThigh(B,x,y,z,a,c,hi){ppLimb(B,PP_THIGH,x,y,z,a,c,hi?10:7);}
function ppShin(B,x,y,z,a,c,hi){const [dy,dz]=ppDir(a),fy=y+dy*SH,fz=z+dz*SH;ppLimb(B,PP_SHIN,x,y,z,a,c,hi?10:6);
  if(!hi){B.blob(x,fy-0.06,fz-0.052,0.108,0.1,0.28,PP.shoe,{seg:6,rings:3,dark:0.8});return;}  // (the shoe stays flat)
  B.tube(x,fy+0.012,fz,x,fy+0.06,fz,0.05,0.049,ppShade(c,0.86),10,{top:false});  // the trouser leg's hem
  B.blob(x,fy-0.062,fz-0.052,0.112,0.038,0.29,0xe9e6df,{seg:10,rings:3,n:2.6});  // a trainer: its sole,
  B.blob(x,fy-0.04,fz-0.048,0.1,0.092,0.268,0x3b4252,{seg:10,rings:5,n:2.3,dark:0.85});B.blob(x,fy-0.036,fz-0.15,0.09,0.05,0.07,0xdad6cc,{seg:7,rings:3});}  // upper and toe cap
function ppUpper(B,x,y,z,a,c,hi){ppLimb(B,PP_UPPER,x,y,z,a,c,hi?10:6);}
function ppFore(B,x,y,z,a,c,hi){const [dy,dz]=ppDir(a);ppLimb(B,PP_FORE,x,y,z,a,c,hi?9:5);
  if(hi)B.tube(x,y+dy*(FA+0.004),z+dz*(FA+0.004),x,y+dy*(FA-0.04),z+dz*(FA-0.04),0.033,0.036,ppShade(c,0.84),9,{top:false});}  // a cuff
function ppHand(B,x,y,z,a,c,hi){const [dy,dz]=ppDir(a),d=FA+0.07,hy=y+dy*d,hz=z+dz*d;
  if(!hi){B.blob(x,hy-0.085,hz,0.045,0.17,0.09,c,{seg:5,rings:3});return;}
  B.blob(x,hy-0.1,hz+0.002,0.036,0.175,0.082,c,{seg:8,rings:6,n:2.5,dark:0.9});  // palm and fingers
  B.blob(x,hy-0.058,hz-0.044,0.028,0.085,0.03,c,{seg:5,rings:4,dark:0.9});}  // thumb (forward)
// a whole leg or arm in one go (still people): the upper part at a, the lower at a + the knee's or elbow's bend
function ppLeg(B,x,y,z,a,knee,c){const [dy,dz]=ppDir(a);ppThigh(B,x,y,z,a,c);ppShin(B,x,y+dy*TH,z+dz*TH,a+knee,c);}
function ppArm(B,x,y,z,a,elbow,c,skin){const [dy,dz]=ppDir(a),e=[x,y+dy*UA,z+dz*UA];ppUpper(B,x,y,z,a,c);ppFore(B,...e,a+elbow,c);if(skin!==undefined)ppHand(B,...e,a+elbow,skin);}
/* A model of its own (you; people in the old interiors, the waiter, seated passengers). Yours (split) is rigged: the
   chest, arms and head are in a group that turns about the hips (m.up, at UPY; m.top inside it is back in the body's
   own coordinates), and the head and hair in one that turns about the neck (m.neck at NKY; m.hat inside it, where a
   helmet goes), so the body can lean and twist and the head look round (animPerson; poseRig sets them from m.lean,
   m.tw, m.roll and m.nk). With every angle 0 everything is exactly where it is on a plain model, which is what the
   code that poses you by hand (cars, bikes, seats, swimming) counts on: rigRest, each frame, sees to that. */
const UPY=0.9,NKY=1.5;
function makePerson(shirt,pants,skin,hair,split){  // (split: the head and hair a mesh of their own, m.head: yours, for first person)
  const g=new THREE.Group(),mesh=(L,parent)=>{const m=new THREE.Mesh(L.build(),propMat);if(split)m.userData.originalBody=true;m.castShadow=true;parent.add(m);return m;};
  let up=null,top=g,neck=null,hat=g,head=null;
  if(split){up=new THREE.Group();up.position.y=UPY;g.add(up);top=new THREE.Group();top.position.y=-UPY;up.add(top);
    neck=new THREE.Group();neck.position.set(0,NKY,0.012);top.add(neck);hat=new THREE.Group();hat.position.set(0,-NKY,-0.012);neck.add(hat);}
  const B=new GB(),C=split?new GB():B,H=split?new GB():B;
  ppLoft(B,PP_HIPS,pants,split?12:9,0,0,2.4);ppTorso(C,shirt,0,0,null,split?12:9);ppClothesHi(B,shirt,pants,C);ppFaceHi(H,skin,0,0,hair);ppHairHi(H,hair);
  mesh(B,g);if(split){mesh(C,top);head=mesh(H,hat);}
  const part=(f,parent,x,y)=>{const L=new GB();f(L);const m=mesh(L,parent);m.position.set(x,y,0);return m;};
  const leg=x=>{const t=part(L=>ppThigh(L,0,0,0,0,pants,true),g,x,PP.hip[1]);t.low=part(L=>ppShin(L,0,0,0,0,pants,true),t,0,-TH);return t;};
  const arm=x=>{const u=part(L=>ppUpper(L,0,0,0,0,shirt,true),top,x,PP.sh[1]);u.low=part(L=>{ppFore(L,0,0,0,0,shirt,true);ppHand(L,0,0,0,0,skin,true);},u,0,-UA);return u;};
  const m={g,legL:leg(-PP.hip[0]),legR:leg(PP.hip[0]),armL:arm(-PP.sh[0]),armR:arm(PP.sh[0]),head,up,top,neck,hat,phase:0,bob:0,solid:true};  // (solid: a real model, animPerson moves it itself)
  scene.add(g);return m;}
// the rig's groups from the model's numbers (lean: forward from the hips; tw: the shoulders turned, + to the left;
// roll: leaning to the left; nk: the head [turned left, tipped back]); the head stays level and looks ahead
function poseRig(m){const u=m.up;if(!u)return;const l=m.lean||0,t=m.tw||0,r=m.roll||0,n=m.nk;u.rotation.set(-l,t,r);u.scale.z=1+(m.breath||0);
  m.neck.rotation.set((n?n[1]:0)+l*0.65,(n?n[0]:0)-t*0.8,-r*0.6);}
// straight again (each frame, before whatever moves you: only walking leans and turns the head)
function rigRest(m){m.striding=false;if(!m.up)return;m.up.rotation.set(0,0,0);m.up.scale.z=1;m.neck.rotation.set(0,0,0);m.air=null;m.look=null;m.rollT=0;}
// walking or running: the legs swing, each knee bending as its leg swings through; the arms swing the other way
// with a little bend at the elbows (more when running). The steps keep pace with the ground: while a foot is down it
// moves back exactly as far as the body moves on (the stride: 2 x leg x sin(swing), longer when running, as both feet
// leave the ground), so it doesn't slide; and the body dips as the legs spread, so that foot stays on the ground
// (m.bob: drawCrowd adds it, and your own model here, since its position is set just before)
const LEGL=TH+SH+0.06;
// The swing isn't a plain sine: the foot's distance ahead of the hip goes back and forth at an even pace (a triangle
// wave, rounded a little at the turns), so a foot on the ground keeps pace with it.
const TRI_K=0.985,TRI_N=Math.asin(TRI_K);
/* How it moves (2026-12-13). The size of the swing eases in and out (m.amp), so starting and stopping aren't a snap.
   The knee of the leg coming through folds as a real one does (it starts to bend before the foot leaves the ground,
   most just after, straight again for the heel to land; much more when running: the heel kicks up behind). An arm
   bends more at the elbow as it swings forward; running, the elbows stay bent and the arms pump. The body leans
   forward from the hips (a little walking, a lot running: m.lean) and the shoulders turn against the hips with each
   step (m.tw): drawCrowd turns a crowd member's chest, head and arms by them, poseRig your own.
   Only yours: m.air (your upward speed while off the ground, else null) is a leap, legs apart and arms up, with a dip
   in the knees on landing (m.dip); m.look, where the head should turn [left, back]; m.rollT, leaning into a turn;
   and standing still, breathing. */
const AIR_UP=[0.8,-1.3,-0.15,-0.75,-0.5,1.0,1.0,1.1,0.12],AIR_DN=[0.4,-0.55,0.05,-0.3,0.5,0.5,0.55,0.55,0.5];  // [thigh, knee, thigh, knee, arm, arm, elbow, elbow, arms out] going up and coming down
function animPerson(m,speed,dt){m.seatHeight=0;m.striding=true;
  if(m.col&&detailed('npc')){
    m.pace=speed;
    m.metres=(m.metres||0)+speed*dt;
  }
  const run=Math.max(clamp((speed-3)/3,0,1),m.jog&&speed>1.5?0.8:0),a=Math.min(0.9,0.3+speed*0.12)*Math.min(1,speed/0.6),sa=Math.sin(Math.max(a,0.05)),stride=2*LEGL*sa*(1+0.25*run);
  m.phase+=dt*speed*Math.PI/stride;const e=1-Math.exp(-dt*12),amp=m.amp=(m.amp||0)+(a-(m.amp||0))*e,rn=m.runK=(m.runK||0)+(run-(m.runK||0))*e,ak=Math.min(1,amp/0.37);
  const tri=Math.asin(TRI_K*Math.sin(m.phase))/TRI_N,s=Math.asin(tri*Math.sin(amp)),c=Math.cos(m.phase);
  let bob=-LEGL*(1-Math.cos(s))*(1-0.6*rn);
  // the foot coming through bends its knee at least enough to clear the ground by a little arc (the hips are LEGL x
  // cos s up, from the foot that's down); the foot that's down keeps its leg nearly straight
  const up=LEGL*Math.cos(s),lift=(0.05+0.08*rn)*ak,L2=LEGL-TH,c2=Math.cos(m.phase+0.15+0.3*rn),kf=(0.55+0.2*Math.min(1,speed/3)+1.05*rn)*ak;
  const swingKnee=(t,w)=>{const reach=up-lift*w,b=-Math.acos(clamp((reach-TH*Math.cos(t))/L2,-1,1));return Math.min(-0.04,b-t);};
  let LL=s,RL=-s,LK=-Math.max(0.04,c>0?-swingKnee(s,c):0,kf*Math.max(0,c2)),RK=-Math.max(0.04,c<0?-swingKnee(-s,-c):0,kf*Math.max(0,-c2));
  // arms: against the legs; running they hang a little back from the shoulder and the elbows stay bent
  const ka=0.62+0.18*rn,off=-0.16*rn,eb=0.12+0.2*ak+1.05*rn;
  let AL=-s*ka+off,AR=s*ka+off,EL=eb+0.5*Math.max(0,-s),ER=eb+0.5*Math.max(0,s),az=(0.05+0.07*rn)*ak;
  let lean=0.035*ak+0.2*rn,tw=s*(0.14+0.12*rn);
  if(m.solid&&m.up){  // yours: a leap, a landing, the head, breathing
    const air=m.air!=null,ek=1-Math.exp(-dt*(air?14:18)),k=m.airK=(m.airK||0)+((air?1:0)-(m.airK||0))*ek;
    if(air){m.airV=m.air;m.airS=m.airS||(Math.sin(m.phase)<0?-1:1);}else{if(m.wasAir)m.dip=clamp(-(m.airV||0)*0.022,0,0.17);if(k<0.02)m.airS=0;}
    m.wasAir=air;
    if(k>0.01){const f=clamp(0.5-(m.airV||0)/9,0,1),P=AIR_UP.map((v,i)=>v+(AIR_DN[i]-v)*f),sw=m.airS<0,mix=(v,i)=>v+(P[i]-v)*k;
      LL=mix(LL,sw?2:0);LK=mix(LK,sw?3:1);RL=mix(RL,sw?0:2);RK=mix(RK,sw?1:3);AL=mix(AL,sw?5:4);AR=mix(AR,sw?4:5);EL=mix(EL,6);ER=mix(ER,7);az=mix(az,8);
      lean+=0.1*k;tw*=1-k;bob*=1-k;}
    const d=m.dip=(m.dip||0)*Math.exp(-dt*7);
    if(d>0.002){const t=Math.acos(1-d/LEGL);LL+=t;RL+=t;LK-=2*t;RK-=2*t;bob-=d;lean+=d*1.5;EL+=d*3;ER+=d*3;}
    m.idle=(m.idle||0)+dt;const br=Math.sin(m.idle*1.7)*(1-ak);m.breath=0.014*br;EL+=0.02*br;ER+=0.02*br;az+=0.012*(br+1)*(1-ak);
    const q=1-Math.exp(-dt*9),n=m.nk||(m.nk=[0,0]),lk=m.look||[0,0];n[0]+=(lk[0]-n[0])*q;n[1]+=(lk[1]-n[1])*q;
    m.roll=(m.roll||0)+((m.rollT||0)-(m.roll||0))*q;
    m.armL.rotation.z=-az;m.armR.rotation.z=az;}
  m.lean=m.leanS=(m.leanS||0)+(lean-(m.leanS||0))*e;m.tw=tw;m.bob=bob;if(m.solid)m.g.position.y+=bob;
  m.legL.rotation.x=LL;m.legR.rotation.x=RL;m.legL.low.rotation.x=LK;m.legR.low.rotation.x=RK;
  if(m.col&&detailed('npc')){
    m.walkLeft=AL;
    m.walkRight=AR;
  }
  m.armL.rotation.x=AL;m.armR.rotation.x=AR;m.armL.low.rotation.x=EL;m.armR.low.rotation.x=ER;poseRig(m);}
// still poses for anyone made by makePerson or makePed: sitting (thighs on the seat, shins down, hands in the lap),
// standing, and leaning on something in front (a rail, a counter)
function setPose(m,leg,knee,arm,elbow){m.seatHeight=0;m.striding=false;m.standing=false;m.bob=0;m.lean=m.tw=0;if(m.up){m.roll=m.breath=0;if(m.nk)m.nk[0]=m.nk[1]=0;poseRig(m);}  // (m.amp, m.leanS, what animPerson eases, are left: some call this and then animPerson every frame)
  for(const L of [m.legL,m.legR]){L.rotation.x=leg;L.low.rotation.x=knee;L.rotation.z=0;}for(const A of [m.armL,m.armR]){A.rotation.x=arm;A.low.rotation.x=elbow;A.rotation.z=0;}}
function sitPose(m,height=0,base=.74,lounge=0){
  setPose(m,1.5,-1.5,.3,.85);
  m.seatHeight=height;
  m.seatBase=base;
  m.lounge=lounge;
}
const standPose=m=>{setPose(m,0,0,0,0.1);m.standing=true;},leanPose=m=>{
  if(!detailed('npc'))return setPose(m,0,0,.95,.5);
  setPose(m,0,0,1.12,.95);
  m.lean=.52;
};
const peds=[],MAXP=72,MAXKIDS=24,MAXPLAY=15;  // (and the children playing in the parks: js/parklife.js)  // (the children walking with a parent are drawn in the crowd too: js/pedkinds.js)
/* the crowd is drawn with instancing: every pedestrian's torso, head, hair, thighs, shins, upper arms, forearms and
   hands share one mesh per part, so the whole crowd costs 8 draw calls instead of 8 per person. A pedestrian (makePed) is just a position,
   heading and limb angles; drawPeds() writes them into the instance slots every frame. (You, the player, still
   use the ordinary model from makePerson.) */
// (its own material: three.js r128 won't switch a material shared with ordinary meshes over to instance colours)
const crowdMat=new THREE.MeshLambertMaterial({vertexColors:true});
function crowdPart(boxes,n){
  const B=new GB();boxes(B);const m=new THREE.InstancedMesh(B.build(),crowdMat,n);
  m.userData.crowdPart=true;m.setColorAt(0,new THREE.Color());m.count=0;m.castShadow=true;m.frustumCulled=false;scene.add(m);return m;}
// a crowd of up to n people: white parts are tinted per person by the instance colour; the eyes stay dark
// (the shoes and eyes keep their own dark colour, tinted a little; the hands are a part of their own, in the skin colour)
const makeCrowd=n=>detailed('npc')?streetCrowd(n,crowdMat,crowdPart,ppLoft):({
  torso:crowdPart(B=>ppTorso(B,0xffffff),n),
  head:crowdPart(B=>ppHead(B,0xffffff),n),
  hair:crowdPart(B=>ppHair(B,0xffffff),n),
  leg:crowdPart(B=>ppThigh(B,0,0,0,0,0xffffff),n*2),shin:crowdPart(B=>ppShin(B,0,0,0,0,0xffffff),n*2),
  arm:crowdPart(B=>ppUpper(B,0,0,0,0,0xffffff),n*2),fore:crowdPart(B=>ppFore(B,0,0,0,0,0xffffff),n*2),hand:crowdPart(B=>ppHand(B,0,0,0,0,0xffffff),n*2)});
const CROWD=makeCrowd(MAXP+MAXKIDS+MAXPLAY);
function makePed(shirt,pants,skin,hair,styleSeed){
  const limb=()=>({rotation:{x:0},low:{rotation:{x:0}}}),C=h=>new THREE.Color(h);
  return {styleSeed,g:new THREE.Object3D(),legL:limb(),legR:limb(),armL:limb(),armR:limb(),phase:0,col:[C(shirt),C(pants),C(skin),C(hair)]};}
const _phoneWhite=new THREE.Color();
const _headPose=new THREE.Matrix4(),_pm=new THREE.Matrix4(),_pl=new THREE.Matrix4(),_pu=new THREE.Matrix4(),_pe=new THREE.Euler(),_crowdList=[];
// one more person in the crowd (up to MAXP, the 'Pedestrians' setting picks how many)
function addPed(){const p={man:makePed(pick(SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0))};pedKind(p);spawnPed(p,focus(),true);peds.push(p);}  // (a jogger, an older person, a parent with a child...: js/pedkinds.js)
function drawPeds(){_crowdList.length=0;for(const p of peds)_crowdList.push(p);drawCrowd(CROWD,parkKidList(kidList(_crowdList)));drawSticks();drawDogs();}  // (with the children and the walking sticks: js/pedkinds.js)
// write everyone in list (things with a .man) who's visible into crowd C's instances
function drawCrowd(C,list){
  crowdCandidates(C,list);
  let n=0,l=0;const {torso,head,hair,leg,shin,arm,fore,hand}=C,[hx,hy]=PP.hip,[sx,sy]=PP.sh;
  const custom=!!torso.geometry.attributes.wardrobe;
  let phones=torso.userData.phones;
  if(phones)phones.count=0;
  hair.count=0;
  const slots=hair.userData.slots??=[];
  for(const p of list){const m=p.man;if(!m.g.visible)continue;m.g.updateMatrix();const M=m.g.matrix,[cs,cp,ck,ch]=m.appearance?.col??m.col;
    if(m.appearance)M.scale(m.appearance.scale);
    m.photo=custom&&p.pose==='photo';
    m.rail=custom&&p.mode==='sit'&&p.seat?.rail;
    if(m.photo){
      if(!phones){
        phones=torso.userData.phones=crowdPart(phoneGeometry,torso.instanceMatrix.count);
        phones.name='Camera phone';
        torso.add(phones);
      }
      phones.setMatrixAt(phones.count,M);
      phones.setColorAt(phones.count++,_phoneWhite);
    }
    // A reaction, a photo or a drink can override the normal walk after animPerson.
    const free=m.striding?m.pace<=2.25&&!m.jog&&m.armL.rotation.x===m.walkLeft&&m.armR.rotation.x===m.walkRight:
      m.standing&&!m.armL.rotation.x&&!m.armR.rotation.x;
    m.streetPose=m.appearance&&free&&!m.armL.rotation.z&&!m.armR.rotation.z&&!p.fw&&!p.stare&&!m.g.rotation.x&&!m.g.rotation.z?streetPose(m):null;
    const pose=m.streetPose||m;
    if(pose.shift){
      const shift=pose.shift*m.appearance.scale.x*m.g.scale.x;
      M.elements[12]+=Math.cos(m.g.rotation.y)*shift;
      M.elements[14]-=Math.sin(m.g.rotation.y)*shift;
    }
    if(pose.bob)M.elements[13]+=pose.bob*m.g.scale.y*(m.streetPose?m.appearance.scale.y:1);  // (dipping as the legs spread: animPerson)
    // the chest, head and arms lean and turn about the hips (m.lean, m.tw: animPerson)
    let U=M;if(pose.lean||pose.tw){_pu.makeRotationFromEuler(_pe.set(-(pose.lean||0),pose.tw||0,pose.roll||0));const ue=_pu.elements;_pu.setPosition(-ue[4]*UPY,UPY-ue[5]*UPY,-ue[6]*UPY).premultiply(M);U=_pu;}
    let H=U;
    if(m.streetPose||m.rail){
      _headPose.makeRotationFromEuler(m.rail?_pe.set(.43,0,0):_pe.set(pose.pitch,pose.yaw,pose.tilt));
      const e=_headPose.elements;
      H=_headPose.setPosition(-1.5*e[4],1.5*(1-e[5]),-1.5*e[6]).premultiply(U);
    }
    torso.setMatrixAt(n,U);torso.setColorAt(n,cs);head.setMatrixAt(n,H);head.setColorAt(n,ck);
    slots[n]=hair.count;
    if(custom)dressBatch(C,n,m.appearance,cp,ck,ch);
    if(!custom||m.appearance?.variant===3){
      hair.setMatrixAt(hair.count,H);
      hair.setColorAt(hair.count++,ch);
    }
    n++;
    // limbs swing from the hip and shoulder (person matrix x joint position x rotation), and their lower parts from
    // the knee and elbow at the end of the upper part (upper part's matrix x its length down x the joint's bend)
    const limb=(o,lo,x,y,len,a,col,h,W=M)=>{
      if(m.streetPose)_pm.makeRotationFromEuler(_pe.set(a.rotation.x,0,a.rotation.z));
      else _pm.makeRotationX(m.photo&&h ? .96 : a.rotation.x);
      _pm.setPosition(x,y,0).premultiply(W);o.setMatrixAt(l,_pm);o.setColorAt(l,col);
      if(m.photo&&h)_pl.makeRotationFromEuler(_pe.set(1.53,0,-Math.sign(x)*.42));
      else if(m.streetPose&&h)_pl.makeRotationFromEuler(_pe.set(a.low.rotation.x,0,a.low.rotation.z));
      else _pl.makeRotationX(a.low.rotation.x);
      _pl.setPosition(0,-len,0).premultiply(_pm);lo.setMatrixAt(l,_pl);lo.setColorAt(l,(h?m.appearance?.shortSleeves:m.appearance?.shorts)?ck:col);if(h){h.setMatrixAt(l,_pl);h.setColorAt(l,ck);}};
    limb(leg,shin,-hx,hy,TH,pose.legL,cp);limb(arm,fore,-sx,sy,UA,pose.armL,cs,hand,U);l++;
    limb(leg,shin,hx,hy,TH,pose.legR,cp);limb(arm,fore,sx,sy,UA,pose.armR,cs,hand,U);l++;
    if(m.stick||m.leash)(m.handR||(m.handR=new THREE.Matrix4())).copy(_pl);}  // (where the right hand is, for a walking stick: js/pedkinds.js)
  if(phones){
    phones.visible=phones.count>0;
    phones.instanceMatrix.needsUpdate=phones.instanceColor.needsUpdate=true;
  }
  slots[n]=hair.count;
  torso.count=head.count=n;for(const o of [leg,shin,arm,fore,hand])o.count=l;
  for(const o of [torso,head,hair,leg,shin,arm,fore,hand]){o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true;
    if(o.geometry.attributes.wardrobe)o.geometry.attributes.wardrobe.needsUpdate=true;}
}
// (R: the loop's rectangle [x0, x1, z0, z1] where it isn't the usual ±32: the boulevard's blocks, js/boulevard.js)
const pathAt=(s,R)=>{const side=Math.floor(s/64)%4,t=s%64-32;if(!R)return side===0?[t,-32]:side===1?[32,t]:side===2?[-t,32]:[-32,-t];
  const u=(t+32)/64,[x0,x1,z0,z1]=R;return side===0?[x0+(x1-x0)*u,z0]:side===1?[x1,z0+(z1-z0)*u]:side===2?[x1-(x1-x0)*u,z1]:[x0,z1-(z1-z0)*u];};
// outward (toward the street) direction of the pavement loop at loop position s
const pathOut=s=>{const side=Math.floor(s/64)%4;return side===0?[0,-1]:side===1?[1,0]:side===2?[0,1]:[-1,0];};
// how busy a block's pavements are: downtown is crowded, the suburbs and industry quiet, the seafront busy by day
function pedWeight(ch){
  if(ch.shoreRow==='pc')return 0.85*(1-0.8*night);
  if(ch.shoreRow==='pa')return 0.6*(1-0.8*night);  // Port Amber's quay
  if(!ch.peds)return 0;if(ch.type==='boulevard')return 0.9*(1-0.4*night);  // (34 East: busy into the evening)
  const d=districtAt(ch.cx,ch.cz);return d==='downtown'?1:d==='oldtown'?0.8:d==='city'?0.5:d==='residential'?0.25:0.12;}
// on the shore, people walk straight lines along x (local z), continuing into the next shore block when it has the
// same kind of path: 'walk' the paved walkway (every shore block), 'prom' the sea side of a promenade, 'sand' the
// beach near the waterline. The lines dodge the palms, lamps, benches and umbrellas.
const SHORE_LINES={walk:-31,prom:-27.5,sand:-8.6,qedge:-19.6,qfront:32.3};  // (qedge, qfront: Port Amber's quay, by the water and along the pavement)
const lineOk=(lk,ch)=>!!ch&&(lk[0]==='q'?ch.shoreRow==='pa':ch.shoreRow==='pc'&&(lk==='walk'||(lk==='sand')===(ch.type==='beach')));
function spawnPed(p,F,init){
  const fcx=Math.floor(F.x/CH),fcz=Math.floor(F.z/CH);
  for(let tries=0;tries<24;tries++){
    const cx=fcx+((R0()*5)|0)-2,cz=fcz+((R0()*5)|0)-2,ch=chunks.get(cx+','+cz);if(!ch||R0()>=pedWeight(ch))continue;
    const ox=(cx+0.5)*CH,oz=(cz+0.5)*CH;let s,ln=null,lk=null,lx,lz;
    if(ch.shoreRow==='pc'){lk=R0()<0.5?'walk':ch.type==='beach'?'sand':'prom';ln=SHORE_LINES[lk];s=(R0()-0.5)*70;lx=s;lz=ln;}
    else if(ch.shoreRow==='pa'){lk=R0()<0.5?'qedge':'qfront';ln=SHORE_LINES[lk];s=(R0()-0.5)*70;lx=s;lz=ln;}
    else{s=R0()*256;[lx,lz]=pathAt(s,blvdLoop(cx,cz));}
    if(!init&&Math.hypot(ox+lx-F.x,oz+lz-F.z)<30)continue;
    Object.assign(p,{key:ch.key,ox,oz,R:ch.shoreRow?null:blvdLoop(cx,cz),s,ln,lk,dir:R0()<0.5?-1:1,base:kindBase(p),offx:0,offz:0,panic:0,hy:0,vy:0,lat:0,latT:0,blockT:0,cr:null,crCool:0,ok:true,bus:null,busCool:0,tw:null,fw:null,fall:null,stare:null,react:null,noDive:0});p.man.g.visible=true;p.man.g.rotation.x=0;return;}  // (fw, fall, stare, react: reacting to crashes, js/reactions.js)
  p.ok=false;p.man.g.visible=false;}
// a point on a person's path s metres along (pavement loop or shore line), and the sideways direction there
const pPos=(p,s)=>p.ln!==null?[s,p.ln]:pathAt((s%256+256)%256,p.R);
const pOut=(p,s)=>p.ln!==null?[0,-1]:pathOut((s%256+256)%256);
// is the spot (x,z) free for pedestrian p? Checks you, your car, cars on or beside the pavement, and other people.
// On a crossing, a car that's waiting for people gets a smaller margin, so they can walk past its nose.
const _pc=[];
function pedSpotFree(p,x,z,cars,others){
  if(mtBlocked(x,z))return false;  // (a metro station's stairs: js/metro.js)
  if(clutterBlocked(x,z))return false;  // (hydrants, bins and the like: js/details.js)
  if(!player.car&&!player.bus&&!player.train&&!player.taxi&&player.y<3&&Math.hypot(x-player.x,z-player.z)<0.85)return false;
  for(const c of cars)if(obbDist(x,z,c)<(p.cr&&c.bk==='ped'?0.3:0.5))return false;
  for(const o of others)if(Math.hypot(x-o.man.g.position.x,z-o.man.g.position.z)<0.6)return false;
  return true;
}

/* crossing the road: at a corner of the pavement loop, people sometimes cross to the next block on the zebra
   crossing. They wait at the kerb until the walk signal (walkAt) shows, cross, and join that block's loop. */
const CORNERS=[[-1,-1],[1,-1],[1,1],[-1,1]];  // pavement corner i is at loop position s = i*64
const cornerIdx=(sx,sz)=>sz<0?(sx<0?0:1):(sx>0?2:3);
function startCross(p,ci,x,z){
  const [sx,sz]=CORNERS[ci],cx=Math.round(p.ox/CH-0.5),cz=Math.round(p.oz/CH-0.5),nx=cx+(sx>0?1:0),nz=cz+(sz>0?1:0);
  if(!hasSignals(nx,nz)||blvdNode(nx,nz))return;  // (not across the boulevard: js/boulevard.js)
  const ax=R0()<0.5,ncx=cx+(ax?sx:0),ncz=cz+(ax?0:sz),nch=chunks.get(ncx+','+ncz);if(!nch||!nch.peds)return;
  // the walking line runs 16 m from this corner to the far one; w is the sideways spot on the 3 m wide zebra,
  // kept clear of the lamp post at its outer edge
  const c={dx:ax?sx:0,dz:ax?0:sz,px:ax?0:sx,pz:ax?sz:0,ew:ax?0:1,nx,nz,u:0,go:false,back:false,blockT:0,
    x0:p.ox+sx*(ax?32:31.9),z0:p.oz+sz*(ax?31.9:32),cs:ci*64,nkey:ncx+','+ncz,nox:(ncx+0.5)*CH,noz:(ncz+0.5)*CH,ns:cornerIdx(ax?-sx:sx,ax?sz:-sz)*64};
  c.w=c.w0=-1.2+R0()*1.5;p.cr=c;
  p.offx+=x-(c.x0+c.px*c.w);p.offz+=z-(c.z0+c.pz*c.w);  // glide from the walking line onto the crossing
}
// one step along the crossing; returns the walking speed (0 while waiting) and sets p.cx/p.cz/p.ch
function crossStep(p,dt,spd,cars,others){
  const c=p.cr,at=(u,w,o)=>{o[0]=c.x0+c.dx*u+c.px*w;o[1]=c.z0+c.dz*u+c.pz*w;return o;},_a=[0,0];
  let v=0,dir=c.back?-1:1;
  if(!c.go&&!c.back&&c.u>=1.5){c.u=1.5;if(walkAt(c.nx,c.nz,c.ew)==='w')c.go=true;}  // at the kerb: wait for "walk"
  if(c.go||c.back||c.u<1.5){
    // hurry once the signal starts flashing; step around people and cars like on the pavement
    v=spd*(c.go&&!c.back&&walkAt(c.nx,c.nz,c.ew)!=='w'?1.7:1.15);
    const fx=c.dx*dir,fz=c.dz*dir,right=Math.sign(-fz*c.px+fx*c.pz)||1;
    const free=w=>{for(const d of [0.7,1.4])if(!pedSpotFree(p,...at(c.u+dir*d,w,_a),cars,others))return false;return true;};
    let ok=false;for(const w of [c.w0,c.w0+right*1.1,c.w0-right*1.1])if(w>=-1.5&&w<=0.35&&free(w)){c.wT=w;ok=true;break;}
    c.w+=clamp((c.wT??c.w)-c.w,-1.6*dt,1.6*dt);
    if(!ok||!pedSpotFree(p,...at(c.u+dir*0.45,c.w,_a),cars,others)){v=0;c.blockT+=dt;
      // blocked: give up and go back (before stepping off, or after a long wait out in the road)
      if(c.blockT>(c.go?4:2.5)){c.back=!c.back;c.blockT=0;}}
    else c.blockT=0;
    c.u+=dir*v*dt;}
  const [x,z]=at(c.u,c.w,_a);p.cx=x;p.cz=z;p.ch=c.go||c.back||c.u<1.5?Math.atan2(-c.dx*dir,-c.dz*dir):Math.atan2(-c.dx,-c.dz);
  // reached the far corner (or back at the start): join that block's pavement loop
  if(c.u>=16||(c.back&&c.u<=0)){const far=c.u>=16;
    if(far&&!chunks.has(c.nkey)){c.back=true;return v;}
    if(far){p.key=c.nkey;p.ox=c.nox;p.oz=c.noz;p.s=c.ns;p.R=blvdLoop(Math.floor(c.nox/CH),Math.floor(c.noz/CH));}else p.s=c.cs;p.ln=null;
    const [lx,lz]=pathAt(p.s,p.R);p.cx=p.ox+lx;p.cz=p.oz+lz;p.offx+=x-p.cx;p.offz+=z-p.cz;p.lat=p.latT=0;p.cr=null;p.crCool=6;}
  return v;
}
function updatePeds(dt,F){
  const pc=player.car;
  for(const p of peds){
    if(p.held)continue;  // (being pulled out of a car you're taking: moved by js/carboard.js)
    if(!p.ok||!chunks.has(p.key)){spawnPed(p,F,false);if(!p.ok)continue;}
    const cur=p.man.g.position;
    // knocked over by a car, or lying there, or getting up (js/reactions.js)
    if(p.fall){fallStep(p,dt);continue;}
    if(!p.tw&&!p.bus){if(pedDive(p,dt)){fallStep(p,dt);continue;}const hit=pedHitter(p,dt);if(hit){knockDown(p,...hit);fallStep(p,dt);continue;}}  // (diving clear first, if they can)
    if(pc){const q=pc.obj.position,dx=cur.x-q.x,dz=cur.z-q.z,d=Math.hypot(dx,dz),sp=Math.abs(pc.v);
      if(sp>4&&d<11)p.panic=2.5;
      if(d<2.7&&sp>0.8){const k=(2.7-d)/(d||1);p.offx+=dx*k;p.offz+=dz*k;if(p.hy===0)p.vy=5;p.panic=3;}
      // your horn startles people nearby: a jump, then they hurry off
      if(hornOn&&d<18){if(!p.startled){p.startled=true;if(p.hy===0)p.vy=4;p.panic=2.5;}}else p.startled=false;}
    let spd=p.base*(p.panic>0?2.7:1);p.panic-=dt;
    // look a little ahead along the walking line for something in the way, and step around it: back onto the line
    // if that's clear, else to our own right (so two people pass each other naturally), else to the left. If the
    // whole pavement is blocked, wait, and after 2 s turn around.
    const cars=_pc;cars.length=0;for(const c of nearCars(cur.x,cur.z,8))cars.push(c);if(pc&&Math.abs(pc.obj.position.x-cur.x)<8&&Math.abs(pc.obj.position.z-cur.z)<8)cars.push(pc);
    const others=peds.filter(o=>o!==p&&o.ok&&Math.abs(o.man.g.position.x-cur.x)<3&&Math.abs(o.man.g.position.z-cur.z)<3);
    let x,z,h;p.busCool=(p.busCool||0)-dt;
    if(p.tw){const r=termPedStep(p,dt);if(!r)continue;[x,z,h,spd]=r;}  // walking through a cruise terminal (js/cruise.js)
    else if(p.bus){const r=busPedStep(p,dt);if(!r)continue;[x,z,h,spd]=r;}  // waiting for a bus, or getting on (js/bus.js)
    else if(p.fw){const r=fwStep(p,dt);if(!r)continue;[x,z,h,spd]=r;}  // a scripted walk: a driver out of a crashed car (js/reactions.js)
    else if(p.cr){spd=crossStep(p,dt,spd,cars,others);x=p.cx;z=p.cz;h=p.ch;}
    else{
    // reacting to a crash or a fire (js/reactions.js): standing and staring, or walking along the loop toward it (or away)
    if(p.stare){p.stare.t-=dt;if(p.stare.fire&&!p.stare.fire.fire)p.stare.t=Math.min(p.stare.t,0.5);if(p.stare.t<=0)p.stare=null;}
    if(p.react&&!p.stare){const v=reactDir(p,dt);if(v!==null)spd=v;}
    if(p.stare){const [lx,lz]=pPos(p,p.s),[ox,oz]=pOut(p,p.s);x=p.ox+lx+ox*p.lat;z=p.oz+lz+oz*p.lat;h=Math.atan2(-(p.stare.x-x),-(p.stare.z-z));spd=0;}
    else{
    const [l0x,l0z]=pPos(p,p.s),[l1x,l1z]=pPos(p,p.s+p.dir*0.6),tx=l1x-l0x,tz=l1z-l0z,[nx,nz]=pOut(p,p.s);
    const right=Math.sign(-tz*nx+tx*nz)||1;  // which way along the outward normal is "to my right"
    const free=lat=>{for(const d of [0.7,1.4]){const [ax,az]=pPos(p,p.s+p.dir*d),[mx,mz]=pOut(p,p.s+p.dir*d);
      if(!pedSpotFree(p,p.ox+ax+mx*lat,p.oz+az+mz*lat,cars,others))return false;}return true;};
    let go=false;
    for(const lat of [0,right*1.3,-right*1.3,right*2.1])if(free(lat)){p.latT=lat;go=true;break;}
    p.lat+=clamp(p.latT-p.lat,-1.6*dt,1.6*dt);
    const nearAhead=(()=>{const [ax,az]=pPos(p,p.s+p.dir*0.45),[mx,mz]=pOut(p,p.s+p.dir*0.45);return pedSpotFree(p,p.ox+ax+mx*p.lat,p.oz+az+mz*p.lat,cars,others);})();
    if(!go||!nearAhead){spd=0;p.blockT+=dt;if(p.blockT>2){p.dir=-p.dir;p.blockT=0;}}else p.blockT=0;
    const s0=p.s;p.s+=p.dir*spd*dt;
    if(p.ln===null)p.s=(p.s+256)%256;
    else if(p.lk!=='walk'&&p.oz<FAR_Z&&Math.round(p.ox/CH-0.5)===PIER_CX&&Math.abs(p.s)<9&&p.s*p.dir<0)p.dir=-p.dir;  // (the pier is in the way: turn back)
    else if(Math.abs(p.s)>36&&Math.sign(p.s)===p.dir){
      // end of the line in this block: walk on into the next shore block if its path continues, else turn back
      const ncx=Math.round(p.ox/CH-0.5)+p.dir,nch=chunks.get(ncx+','+Math.round(p.oz/CH-0.5));
      if(!lineOk(p.lk,nch))p.dir=-p.dir;else if(Math.abs(p.s)>=40){p.key=nch.key;p.ox+=p.dir*CH;p.s-=p.dir*CH;}}
    const [lx,lz]=pPos(p,p.s),[ax,az]=pPos(p,p.s+p.dir*0.6),[ox,oz]=pOut(p,p.s);
    x=p.ox+lx+ox*p.lat;z=p.oz+lz+oz*p.lat;h=Math.atan2(-(ax-lx),-(az-lz));
    // passing a corner of the pavement loop: sometimes cross the road there
    const k0=Math.floor(s0/64),k1=Math.floor(p.s/64);p.crCool-=dt;
    if(p.ln===null&&k0!==k1&&p.crCool<=0&&!p.react&&R0()<0.4){startCross(p,p.dir>0?k1:k0,x,z);if(p.cr){x=p.cr.x0+p.cr.px*p.cr.w;z=p.cr.z0+p.cr.pz*p.cr.w;}}
    if(!p.cr&&!p.react)maybeWaitForBus(p,x,z);  // passing a bus stop: sometimes wait there
    }}
    const dec=Math.exp(-dt*1.5);p.offx*=dec;p.offz*=dec;p.vy-=20*dt;p.hy=Math.max(0,p.hy+p.vy*dt);if(p.hy===0)p.vy=0;
    x+=p.offx;z+=p.offz;
    p.man.g.position.set(x,(p.tw?p.tw.y:groundY(x,z))+p.hy,z);p.man.g.rotation.y=h;
    animPerson(p.man,spd,dt);fwPose(p);if(!p.fw&&!p.stare)kindStep(p,spd,dt);  // (holding their head, arms up, pointing: js/reactions.js)
    if(Math.hypot(x-F.x,z-F.z)>190)p.ok=false;
  }
  drawPeds();
}
export {PP,LIMB,ppTorso,ppHead,ppHair,TH,SH,UA,FA,ppDir,ppThigh,ppShin,ppUpper,ppFore,ppHand,ppLeg,ppArm,makePerson,
  LEGL,TRI_K,TRI_N,animPerson,setPose,sitPose,standPose,leanPose,peds,MAXP,MAXKIDS,MAXPLAY,crowdMat,crowdPart,
  makeCrowd,CROWD,makePed,_pm,_pl,_crowdList,addPed,drawPeds,drawCrowd,pathAt,pathOut,pedWeight,SHORE_LINES,lineOk,
  spawnPed,pPos,pOut,_pc,pedSpotFree,CORNERS,cornerIdx,startCross,crossStep,updatePeds,ppShade,ppFaceHi,ppHairHi,
  ppClothesHi,ppLoft,PP_HIPS,PP_CHEST,PP_SKULL,PP_THIGH,PP_SHIN,PP_UPPER,PP_FORE,ppLimb,UPY,NKY,poseRig,rigRest,AIR_UP,
  AIR_DN,_pu,_pe};

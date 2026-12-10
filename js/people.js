/* ---------- people ---------- */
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
const PP={hip:[0.14,0.84],sh:[0.355,1.47],shoe:0x2b2b2e},LIMB=0.84;
function ppTorso(B,c,dy=0,dz=0){B.blob(0,0.66+dy,dz,0.42,0.3,0.27,c,{seg:8,rings:4,n:2.4});B.blob(0,0.73+dy,dz,0.6,0.88,0.34,c,{seg:9,rings:6,n:3});}
function ppHead(B,c,dy=0,dz=0){
  B.cyl(0,1.5+dy,dz,0.075,0.14,c,6,0.07,{top:false});B.blob(0,1.58+dy,dz,0.36,0.42,0.38,c,{seg:9,rings:5,n:2.3,dark:0.85});
  B.blob(0,1.69+dy,dz-0.2,0.06,0.09,0.06,c,{seg:5,rings:3});  // nose
  for(const sx of [-1,1])B.blob(sx*0.075,1.74+dy,dz-0.185,0.06,0.07,0.04,0x1a1a1a,{seg:5,rings:3,dark:1});}  // eyes
function ppHair(B,c,dy=0,dz=0){B.blob(0,1.73+dy,dz+0.015,0.39,0.32,0.41,c,{seg:9,rings:5,n:2.3});B.blob(0,1.6+dy,dz+0.1,0.35,0.34,0.2,c,{seg:6,rings:4});}
// the limbs come in two parts each, so knees and elbows bend: TH the thigh, SH the shin, UA the upper arm, FA the
// forearm. Each part hangs from its joint at (x, y, z), swung forward by a (radians); a lower part's angle is its own
// plus the joint above's (the crowd's parts are placed joint by joint: drawCrowd)
const TH=0.42,SH=0.38,UA=0.3,FA=0.28,ppDir=a=>[-Math.cos(a),-Math.sin(a)];
function ppThigh(B,x,y,z,a,c){const [dy,dz]=ppDir(a);B.tube(x,y+dy*TH,z+dz*TH,x,y,z,0.1,0.12,c,7,{top:false});B.blob(x,y+dy*TH-0.1,z+dz*TH,0.2,0.2,0.2,c,{seg:6,rings:3});}
function ppShin(B,x,y,z,a,c){const [dy,dz]=ppDir(a);B.tube(x,y+dy*SH,z+dz*SH,x,y,z,0.08,0.095,c,7,{top:false});
  B.blob(x,y+dy*SH-0.06,z+dz*SH-0.06,0.17,0.13,0.3,PP.shoe,{seg:6,rings:3,dark:0.8});}  // (the shoe stays flat)
function ppUpper(B,x,y,z,a,c){const [dy,dz]=ppDir(a);B.blob(x,y-0.11,z,0.21,0.2,0.21,c,{seg:6,rings:3});
  B.tube(x,y+dy*UA,z+dz*UA,x,y,z,0.066,0.075,c,7,{top:false});B.blob(x,y+dy*UA-0.07,z+dz*UA,0.14,0.14,0.14,c,{seg:6,rings:3});}
function ppFore(B,x,y,z,a,c){const [dy,dz]=ppDir(a);B.tube(x,y+dy*FA,z+dz*FA,x,y,z,0.058,0.066,c,7,{top:false});}
function ppHand(B,x,y,z,a,c){const [dy,dz]=ppDir(a),d=FA+0.07;B.blob(x,y+dy*d-0.08,z+dz*d,0.13,0.16,0.13,c,{seg:5,rings:3});}
// a whole leg or arm in one go (still people): the upper part at a, the lower at a + the knee's or elbow's bend
function ppLeg(B,x,y,z,a,knee,c){const [dy,dz]=ppDir(a);ppThigh(B,x,y,z,a,c);ppShin(B,x,y+dy*TH,z+dz*TH,a+knee,c);}
function ppArm(B,x,y,z,a,elbow,c,skin){const [dy,dz]=ppDir(a),e=[x,y+dy*UA,z+dz*UA];ppUpper(B,x,y,z,a,c);ppFore(B,...e,a+elbow,c);if(skin!==undefined)ppHand(B,...e,a+elbow,skin);}
function makePerson(shirt,pants,skin,hair,split){  // (split: the head and hair a mesh of their own, m.head: yours, for first person)
  const g=new THREE.Group(),B=new GB(),H=split?new GB():B;ppTorso(B,shirt);ppHead(H,skin);ppHair(H,hair);
  const body=new THREE.Mesh(B.build(),propMat);body.castShadow=true;g.add(body);
  let head=null;if(split){head=new THREE.Mesh(H.build(),propMat);head.castShadow=true;g.add(head);}
  const part=(f,parent,x,y)=>{const L=new GB();f(L);const m=new THREE.Mesh(L.build(),propMat);m.castShadow=true;m.position.set(x,y,0);parent.add(m);return m;};
  const leg=x=>{const t=part(L=>ppThigh(L,0,0,0,0,pants),g,x,PP.hip[1]);t.low=part(L=>ppShin(L,0,0,0,0,pants),t,0,-TH);return t;};
  const arm=x=>{const u=part(L=>ppUpper(L,0,0,0,0,shirt),g,x,PP.sh[1]);u.low=part(L=>{ppFore(L,0,0,0,0,shirt);ppHand(L,0,0,0,0,skin);},u,0,-UA);return u;};
  const m={g,legL:leg(-PP.hip[0]),legR:leg(PP.hip[0]),armL:arm(-PP.sh[0]),armR:arm(PP.sh[0]),head,phase:0,bob:0,solid:true};  // (solid: a real model, animPerson moves it itself)
  scene.add(g);return m;}
// walking or running: the legs swing, each knee bending as its leg swings through; the arms swing the other way
// with a little bend at the elbows (more when running). The steps keep pace with the ground: while a foot is down it
// moves back exactly as far as the body moves on (the stride: 2 x leg x sin(swing), longer when running, as both feet
// leave the ground), so it doesn't slide; and the body dips as the legs spread, so that foot stays on the ground
// (m.bob: drawCrowd adds it, and your own model here, since its position is set just before)
const LEGL=TH+SH+0.06;
// The swing isn't a plain sine: the foot's distance ahead of the hip goes back and forth at an even pace (a triangle
// wave, rounded a little at the turns), so a foot on the ground keeps pace with it.
const TRI_K=0.985,TRI_N=Math.asin(TRI_K);
function animPerson(m,speed,dt){const run=Math.max(clamp((speed-3)/3,0,1),m.jog&&speed>1.5?0.8:0),a=Math.min(0.9,0.3+speed*0.12)*Math.min(1,speed/0.6),sa=Math.sin(Math.max(a,0.05)),stride=2*LEGL*sa*(1+0.25*run);
  m.phase+=dt*speed*Math.PI/stride;const tri=Math.asin(TRI_K*Math.sin(m.phase))/TRI_N,s=Math.asin(tri*Math.sin(a)),c=Math.cos(m.phase),k=a*(1.1+0.8*run);
  m.bob=-LEGL*(1-Math.cos(s))*(1-0.6*run);if(m.solid)m.g.position.y+=m.bob;
  // the foot coming through bends its knee just enough to clear the ground by a little arc (the hips are LEGL x cos s
  // up, from the foot that's down); the foot that's down keeps its leg nearly straight
  const up=LEGL*Math.cos(s),lift=(0.05+0.08*run)*Math.min(1,speed/0.6),L2=LEGL-TH;
  const swingKnee=(t,w)=>{const reach=up-lift*w,b=-Math.acos(clamp((reach-TH*Math.cos(t))/L2,-1,1));return Math.min(-0.04,b-t);};
  m.legL.rotation.x=s;m.legR.rotation.x=-s;
  m.legL.low.rotation.x=c>0?swingKnee(s,c):-0.04;m.legR.low.rotation.x=c<0?swingKnee(-s,-c):-0.04;
  m.armL.rotation.x=-s*0.9;m.armR.rotation.x=s*0.9;m.armL.low.rotation.x=m.armR.low.rotation.x=0.12+a*0.35+run*0.9;}
// still poses for anyone made by makePerson or makePed: sitting (thighs on the seat, shins down, hands in the lap),
// standing, and leaning on something in front (a rail, a counter)
function setPose(m,leg,knee,arm,elbow){m.bob=0;for(const L of [m.legL,m.legR]){L.rotation.x=leg;L.low.rotation.x=knee;L.rotation.z=0;}for(const A of [m.armL,m.armR]){A.rotation.x=arm;A.low.rotation.x=elbow;A.rotation.z=0;}}
const sitPose=m=>setPose(m,1.5,-1.5,0.3,0.85),standPose=m=>setPose(m,0,0,0,0.1),leanPose=m=>setPose(m,0,0,0.95,0.5);
const peds=[],MAXP=72,MAXKIDS=24,MAXPLAY=15;  // (and the children playing in the parks: js/parklife.js)  // (the children walking with a parent are drawn in the crowd too: js/pedkinds.js)
/* the crowd is drawn with instancing: every pedestrian's torso, head, hair, thighs, shins, upper arms, forearms and
   hands share one mesh per part, so the whole crowd costs 8 draw calls instead of 8 per person. A pedestrian (makePed) is just a position,
   heading and limb angles; drawPeds() writes them into the instance slots every frame. (You, the player, still
   use the ordinary model from makePerson.) */
// (its own material: three.js r128 won't switch a material shared with ordinary meshes over to instance colours)
const crowdMat=new THREE.MeshLambertMaterial({vertexColors:true});
function crowdPart(boxes,n){
  const B=new GB();boxes(B);const m=new THREE.InstancedMesh(B.build(),crowdMat,n);
  m.setColorAt(0,new THREE.Color());m.count=0;m.castShadow=true;m.frustumCulled=false;scene.add(m);return m;}
// a crowd of up to n people: white parts are tinted per person by the instance colour; the eyes stay dark
// (the shoes and eyes keep their own dark colour, tinted a little; the hands are a part of their own, in the skin colour)
const makeCrowd=n=>({
  torso:crowdPart(B=>ppTorso(B,0xffffff),n),head:crowdPart(B=>ppHead(B,0xffffff),n),hair:crowdPart(B=>ppHair(B,0xffffff),n),
  leg:crowdPart(B=>ppThigh(B,0,0,0,0,0xffffff),n*2),shin:crowdPart(B=>ppShin(B,0,0,0,0,0xffffff),n*2),
  arm:crowdPart(B=>ppUpper(B,0,0,0,0,0xffffff),n*2),fore:crowdPart(B=>ppFore(B,0,0,0,0,0xffffff),n*2),hand:crowdPart(B=>ppHand(B,0,0,0,0,0xffffff),n*2)});
const CROWD=makeCrowd(MAXP+MAXKIDS+MAXPLAY);
function makePed(shirt,pants,skin,hair){
  const limb=()=>({rotation:{x:0},low:{rotation:{x:0}}}),C=h=>new THREE.Color(h);
  return {g:new THREE.Object3D(),legL:limb(),legR:limb(),armL:limb(),armR:limb(),phase:0,col:[C(shirt),C(pants),C(skin),C(hair)]};}
const _pm=new THREE.Matrix4(),_pl=new THREE.Matrix4(),_crowdList=[];
// one more person in the crowd (up to MAXP, the 'Pedestrians' setting picks how many)
function addPed(){const p={man:makePed(pick(SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0))};pedKind(p);spawnPed(p,focus(),true);peds.push(p);}  // (a jogger, an older person, a parent with a child...: js/pedkinds.js)
function drawPeds(){_crowdList.length=0;for(const p of peds)_crowdList.push(p);drawCrowd(CROWD,parkKidList(kidList(_crowdList)));drawSticks();drawDogs();}  // (with the children and the walking sticks: js/pedkinds.js)
// write everyone in list (things with a .man) who's visible into crowd C's instances
function drawCrowd(C,list){
  let n=0,l=0;const {torso,head,hair,leg,shin,arm,fore,hand}=C,[hx,hy]=PP.hip,[sx,sy]=PP.sh;
  for(const p of list){const m=p.man;if(!m.g.visible)continue;m.g.updateMatrix();const M=m.g.matrix,[cs,cp,ck,ch]=m.col;if(m.bob)M.elements[13]+=m.bob*m.g.scale.y;  // (dipping as the legs spread: animPerson)
    torso.setMatrixAt(n,M);torso.setColorAt(n,cs);head.setMatrixAt(n,M);head.setColorAt(n,ck);hair.setMatrixAt(n,M);hair.setColorAt(n,ch);n++;
    // limbs swing from the hip and shoulder (person matrix x joint position x rotation), and their lower parts from
    // the knee and elbow at the end of the upper part (upper part's matrix x its length down x the joint's bend)
    const limb=(o,lo,x,y,len,a,col,h)=>{_pm.makeRotationX(a.rotation.x).setPosition(x,y,0).premultiply(M);o.setMatrixAt(l,_pm);o.setColorAt(l,col);
      _pl.makeRotationX(a.low.rotation.x).setPosition(0,-len,0).premultiply(_pm);lo.setMatrixAt(l,_pl);lo.setColorAt(l,col);if(h){h.setMatrixAt(l,_pl);h.setColorAt(l,ck);}};
    limb(leg,shin,-hx,hy,TH,m.legL,cp);limb(arm,fore,-sx,sy,UA,m.armL,cs,hand);l++;
    limb(leg,shin,hx,hy,TH,m.legR,cp);limb(arm,fore,sx,sy,UA,m.armR,cs,hand);l++;
    if(m.stick||m.leash)(m.handR||(m.handR=new THREE.Matrix4())).copy(_pl);}  // (where the right hand is, for a walking stick: js/pedkinds.js)
  for(const o of [torso,head,hair])o.count=n;for(const o of [leg,shin,arm,fore,hand])o.count=l;
  for(const o of [torso,head,hair,leg,shin,arm,fore,hand]){o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true;}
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
  spawnPed,pPos,pOut,_pc,pedSpotFree,CORNERS,cornerIdx,startCross,crossStep,updatePeds};

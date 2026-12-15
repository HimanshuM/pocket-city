/* ---------- helicopters ---------- */
import * as THREE from 'three';
import {CH,clamp,lerp,rng,shade,wrapA} from './util.js';
import {nwDist} from './nwworld.js';
import {isLand} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {CUSTOM,bench,groundY,lamp,solid,tree} from './world.js';
import {SEA_Y} from './coast.js';
import {bakePerson} from './cruise.js';
import {boxNear,gatherBoxes,pushBoxes} from './collision.js';
import {signText} from './depots.js';
import {cam,player} from './player.js';
import {playing} from './input.js';
import {actx,carThud,master,noiseBuf} from './audio.js';
import {nwHere,toast,v2Dist,v2Tile} from './index.js';  // (files loaded later: index.js runs every module in order)
// A helicopter you can fly, parked at Pocket City Heliport (block HELIPORT, next to the town square), and the same
// model for the ones that fly round the city by themselves (js/helitraffic.js).
// The model (heliModel, facing -z, skids at y 0, ~12 m long, rotor 11 m across): a rounded cabin with a glass nose,
// an engine fairing, a tapering tail boom with a fin and a tailplane, skids on struts, the airline's name on the boom
// (signText on the body), lights (a red beacon on top and under the belly, red and green at the sides, white at the
// tail: on the glow mesh) and a pilot. Its main rotor (4 blades, plus a faint disc while it spins fast) and tail rotor
// are meshes of their own that turn. A helicopter is ~6 draw calls.
// Flying (heliStep, instead of driving): W/S fly forwards and backwards, A/D turn, Space climbs, Shift descends; the
// rotor spools up first (H.rs, a few seconds), it tilts with its speed and turns (H.pitch, H.roll), lands on whatever
// is under its skids (heliGround: the ground, a highway, any building's roof), and bumps off walls (HELI_R). E on the
// ground gets you out (on a roof or over the sea it won't: land on the ground first). The camera follows behind
// (heliCamera); the fog opens up with height (js/interiors.js); the HUD shows height and speed (heliMode).
// Parked helicopters are solid (heliBoxes, in gatherBoxes).
const HELI_LIV={
  tour:{body:0xc8322b,trim:0xf4f1ea,text:'POCKET HELI',tcol:0xf4f1ea},
  police:{body:0x1f3a6b,trim:0xf4f1ea,text:'POLICE',tcol:0xf4f1ea},
  news:{body:0xf4f1ea,trim:0xf28a1e,text:'NEWS 7',tcol:0xf28a1e},
  azure:{body:0x1f6fb2,trim:0xf4f1ea,text:'AZURE AIR',tcol:0xf4f1ea}};  // (on Azure Isle's helipad: js/v2azure.js)
const HELI_MAXV=250/3.6,HELI_R=2.3,HELI_CEIL=900,HELIS=[];
const HELI_GLASS=0x1d2a3a,HELI_DARK=0x2b2f36;
function heliModel(liv){const L=HELI_LIV[liv],B=new GB(),G=new GB(),C=L.body,T=L.trim;
  // skids, on two struts each, curving up at the front
  for(const s of [-1,1]){B.tube(s*1.05,0.08,-1.95,s*1.05,0.08,1.75,0.055,0.055,HELI_DARK,6);B.tube(s*1.05,0.08,-1.95,s*1.05,0.32,-2.35,0.055,0.05,HELI_DARK,6);
    for(const z of [-1.15,0.95])B.tube(s*1.05,0.08,z,s*0.68,0.8,z+0.12,0.045,0.045,HELI_DARK,5);}
  B.blob(0,0.6,-0.45,2.0,1.85,4.5,C,{seg:12,rings:8,n:2.3});  // the cabin
  B.blob(0,0.82,-1.95,1.74,1.5,2.05,HELI_GLASS,{seg:12,rings:6,n:2.2});  // the glass nose and windscreen
  for(const s of [-1,1])B.box(s*0.985,1.25,-0.75,0.04,0.75,1.5,HELI_GLASS);  // side windows
  for(const s of [-1,1])B.box(s*1.0,0.75,0.45,0.03,1.45,0.05,shade(C,0.7));  // the door's edge
  B.blob(0,2.15,0.35,1.35,0.8,2.7,T,{seg:10,rings:5,n:2.3});  // the engine fairing
  B.cyl(0,2.75,-0.2,0.13,0.5,HELI_DARK,8);  // the rotor mast
  B.tube(0,1.62,1.45,0,2.02,6.8,0.42,0.16,T,10);  // the tail boom
  B.box(0,1.95,6.9,0.09,1.5,0.85,C);B.box(0,3.2,7.25,0.08,0.55,0.55,C);B.box(0,1.98,6.15,1.7,0.06,0.45,C);  // fin, its tip, the tailplane
  B.cyl(0.28,2.52,6.95,0.1,0.14,HELI_DARK,6);  // the tail rotor's hub
  for(const s of [-1,1])signText(B,L.text,s*0.335,1.66,3.4,0.055,L.tcol,s>0?'+x':'-x');  // the name along the boom
  // lights: beacons, navigation lights, the tail light, a landing light
  G.box(0,2.58,1.35,0.18,0.12,0.18,0xff3030);G.box(0,0.52,-0.4,0.18,0.1,0.18,0xff3030);
  G.box(-1.0,1.05,-1.4,0.08,0.1,0.12,0xff2020);G.box(1.0,1.05,-1.4,0.08,0.1,0.12,0x20ff40);G.box(0,2.1,7.32,0.1,0.1,0.06,0xffffff);
  G.box(0,0.6,-2.5,0.25,0.08,0.18,0xfff4d0);
  // the pilot, sitting on the right at the front (a mesh of its own: shown only while someone's flying it)
  const Pb=new GB();bakePerson(Pb,0.45,0.62,-1.3,0,-1,'sit',rng(liv.length*7+3),liv==='police'?[0x1f2a44,0x1f2a44,0x2b1d14]:null,0.45);
  // the rotor: four blades round the hub; the tail rotor: two crossed blades
  // (a blade is a box with a bottom face too: GB boxes have none, and you see the rotor from below)
  const blade=(G,x,y,z,sx,sy,sz)=>{G.box(x,y,z,sx,sy,sz,0x3a3d42);G.quad([[x-sx/2,y,z-sz/2],[x+sx/2,y,z-sz/2],[x+sx/2,y,z+sz/2],[x-sx/2,y,z+sz/2]],[0,-1,0],0x3a3d42);};
  const R=new GB();R.cyl(0,-0.05,0,0.3,0.25,HELI_DARK,10);for(let i=0;i<4;i++){const a=i*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
    blade(R,c*2.85,0.08,s*2.85,Math.abs(c)>0.5?5.3:0.36,0.09,Math.abs(c)>0.5?0.36:5.3);}
  const TR=new GB();blade(TR,0,-0.7,-0.08,0.06,1.4,0.18);blade(TR,0,-0.09,-0.7,0.06,0.18,1.4);
  return {body:B.build(),glow:G.build(),pilot:Pb.build(),rotor:R.build(),trot:TR.build()};}
const HELI_GEO={},HELI_DISC=new THREE.CircleGeometry(5.55,32).rotateX(-Math.PI/2);
const heliDiscMat=new THREE.MeshBasicMaterial({color:0x1a1c20,transparent:true,opacity:0.1,depthWrite:false,side:THREE.DoubleSide});
function makeHeli(liv,x,z,h,y){const M=HELI_GEO[liv]||(HELI_GEO[liv]=heliModel(liv)),g=new THREE.Group();g.rotation.order='YXZ';
  const mk=(geo,mat,cast)=>{const m=new THREE.Mesh(geo,mat);m.castShadow=cast;m.receiveShadow=true;g.add(m);return m;};
  mk(M.body,propMat,true);mk(M.glow,glowMat,false);const pilot=mk(M.pilot,propMat,true);
  const rotor=mk(M.rotor,propMat,true);rotor.position.set(0,3.25,-0.2);
  const disc=new THREE.Mesh(HELI_DISC,heliDiscMat);disc.position.set(0,3.32,-0.2);disc.renderOrder=4;g.add(disc);
  const trot=mk(M.trot,propMat,false);trot.position.set(0.36,2.52,6.95);
  scene.add(g);
  const H={liv,g,rotor,trot,disc,pilot,x,y:0,z,h,vx:0,vy:0,vz:0,rs:0,pitch:0,roll:0,spin:0,ground:true,crew:false};
  H.y=y??heliGround(H,x,z,50);heliPose(H);HELIS.push(H);return H;}
// the highest thing under the skids at most a step above them: the ground (and highways, raised areas), a roof
function heliGround(H,x,z,y){let g=Math.max(groundY(x,z,y),isLand(Math.floor(x/CH),Math.floor(z/CH))?-1:SEA_Y+0.3);
  for(const b of gatherBoxes(x,z)){if(b[4]>y+0.6||b===H.box0||b===H.box1)continue;if(boxNear(b,x,z,0.6))g=Math.max(g,b[4]);}
  return g;}
function heliPose(H){H.g.position.set(H.x,H.y,H.z);H.g.rotation.set(H.pitch,H.h,H.roll);
  H.rotor.rotation.y=H.spin;H.trot.rotation.x=H.spin*1.7;H.disc.visible=H.rs>0.55;H.pilot.visible=H.crew;}
// spinning: the rotor's speed (rs 0..1) eased toward on or off; the blades turn, the disc shows when it's fast
function heliSpin(H,on,dt){H.rs=clamp(H.rs+(on?dt/3.2:-dt/6),0,1);H.spin+=H.rs*dt*24;}
// parked helicopters are solid (their body and tail), so you walk round them and cars stop
function heliBoxes(x,z){const out=[];for(const H of HELIS){if(!H.ground||Math.abs(H.x-x)>60||Math.abs(H.z-z)>60||(player.heli&&player.heli===H))continue;
    const fx=-Math.sin(H.h),fz=-Math.cos(H.h),y0=H.y,b=(cx,cz,r,top)=>[cx-r,cz-r,cx+r,cz+r,top,y0-0.5];
    out.push(H.box0=b(H.x+fx*0.4,H.z+fz*0.4,1.15,y0+2.6),H.box1=b(H.x-fx*4,H.z-fz*4,0.5,y0+2.4));}return out;}
// --- you flying it
function nearHeli(){const p=player;if(p.car||p.heli||p.inside||p.bus||p.train||p.taxi||p.ship||p.plane||p.deck||p.board||p.sit||p.fall)return null;
  for(const H of HELIS)if(H.ground&&!H.ai&&Math.hypot(p.x-H.x,p.z-H.z)<4.2&&Math.abs(p.y-H.y)<2)return H;return null;}
function heliEnter(H){const p=player;p.heli=H;H.crew=true;p.man.g.visible=false;p.x=H.x;p.z=H.z;p.y=H.y;cam.lastLook=0;carThud(0.1);}
// getting out: only standing on the ground (not a roof, not the sea)
function heliExit(){const p=player,H=p.heli;
  if(!H.ground||Math.hypot(H.vx,H.vz)>1){toast('Land first, then press E to get out');return;}
  if(H.y>groundY(H.x,H.z)+1||!(isLand(Math.floor(H.x/CH),Math.floor(H.z/CH))||v2Dist(H.x,H.z)>0&&v2Tile(Math.floor(H.x/CH),Math.floor(H.z/CH))||nwHere(H.x,H.z)&&nwDist(H.x,H.z)>0)){toast('Land on the ground to get out');return;}
  const rx=Math.cos(H.h),rz=-Math.sin(H.h);p.x=H.x-rx*2.4;p.z=H.z-rz*2.4;p.y=groundY(p.x,p.z);p.h=H.h;p.vy=0;
  H.crew=false;p.heli=null;p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);carThud(0.1);}
function heliStep(dt,inp){const H=player.heli,fx=-Math.sin(H.h),fz=-Math.cos(H.h);
  heliSpin(H,true,dt);const lift=H.rs>0.85;
  // what the controls ask for: a speed forward (or back), a rate of climb, a rate of turn
  const tv=inp.y*HELI_MAXV*(inp.y<0?0.35:1),tvy=lift?(inp.jump?9:0)-(inp.run?7:0):(H.ground?0:-3);
  const turn=-inp.x*(1.05-0.35*clamp(Math.hypot(H.vx,H.vz)/HELI_MAXV,0,1));
  if(!H.ground||tvy>0)H.h+=turn*dt*(lift?1:0);
  const k=1-Math.exp(-dt*0.85),ax=(fx*tv-H.vx)*k,az=(fz*tv-H.vz)*k;
  if(!H.ground){H.vx+=ax;H.vz+=az;}else{H.vx=H.vz=0;}
  H.vy+=(tvy-H.vy)*(1-Math.exp(-dt*2.2));
  H.x+=H.vx*dt;H.z+=H.vz*dt;H.y+=H.vy*dt;if(H.y>HELI_CEIL){H.y=HELI_CEIL;H.vy=Math.min(0,H.vy);}
  // walls: the body bumps off them (and off anything taller than its skids)
  const t={x:H.x,z:H.z};pushBoxes(t,HELI_R,gatherBoxes(H.x,H.z),H.y);
  if(t.x!==H.x||t.z!==H.z){const dx=t.x-H.x,dz=t.z-H.z,d=Math.hypot(dx,dz),nx=dx/d,nz=dz/d,vn=H.vx*nx+H.vz*nz;
    if(vn<0){H.vx-=nx*vn*1.5;H.vz-=nz*vn*1.5;if(vn<-3){carThud(clamp(-vn/25,0.1,0.8));cam.shake=Math.min(1,-vn/20);}}H.x=t.x;H.z=t.z;}
  // the ground (or a roof) under the skids
  const g=heliGround(H,H.x,H.z,H.y);
  if(H.y<=g){if(!H.ground&&H.vy<-5){carThud(clamp(-H.vy/14,0.15,0.8));cam.shake=Math.min(1,-H.vy/16);}H.y=g;if(H.vy<0)H.vy=0;H.ground=tvy<=0;}
  else if(H.y>g+0.05)H.ground=false;
  // the tilt: nose down to speed up and as it flies forward, banking into turns
  const lf=H.vx*fx+H.vz*fz,af=(ax*fx+az*fz)/Math.max(dt,1e-3);
  H.pitch+=((H.ground?0:clamp(-lf/HELI_MAXV*0.22-af*0.012,-0.4,0.3))-H.pitch)*(1-Math.exp(-dt*3));
  H.roll+=((H.ground?0:clamp(-inp.x*0.22*clamp(Math.abs(lf)/12,0.2,1),-0.35,0.35))-H.roll)*(1-Math.exp(-dt*3));
  heliPose(H);const p=player;p.x=H.x;p.z=H.z;p.y=H.y;p.h=H.h;}
// the camera: behind and a little above, swinging round behind it once you stop looking round with the mouse
const _hcd=new THREE.Vector3();
function heliCamera(dt,now){const H=player.heli,sp=Math.hypot(H.vx,H.vz);
  if(now-cam.lastLook>1200){cam.yaw+=wrapA(H.h-cam.yaw)*(1-Math.exp(-dt*(1.6+sp*0.05)));cam.pitch=lerp(cam.pitch,0.22,1-Math.exp(-dt*1.5));}
  const pt=Math.max(-0.3,cam.pitch),d=17+sp*0.08;_hcd.set(Math.sin(cam.yaw)*Math.cos(pt),Math.sin(pt),Math.cos(cam.yaw)*Math.cos(pt));
  const tx=H.x+_hcd.x*d,ty=H.y+2.2+_hcd.y*d,tz=H.z+_hcd.z*d,k=1-Math.exp(-dt*8);
  camera.position.set(lerp(camera.position.x,tx,k),Math.max(lerp(camera.position.y,ty,k),groundY(camera.position.x,camera.position.z)+1.2),lerp(camera.position.z,tz,k));
  camera.lookAt(H.x,H.y+2.2,H.z);}
const heliMode=()=>{const H=player.heli;return 'Helicopter · '+Math.round(Math.max(0,H.y-groundY(H.x,H.z)))+' m up · '+Math.round(Math.hypot(H.vx,H.vz)*3.6)+' km/h'+(H.rs<0.85?' · starting up…':'');};
// the rotors' sound: a thudding beat of low noise (the blades going round) and a turbine's whine, from yours or the
// loudest one near you
let heliSnd=null;
function updateHeliSound(){if(!actx)return;
  if(!heliSnd){const s=actx.createBufferSource(),lp=actx.createBiquadFilter(),g=actx.createGain(),lfo=actx.createOscillator(),lg=actx.createGain(),o=actx.createOscillator(),bp=actx.createBiquadFilter(),og=actx.createGain();
    s.buffer=noiseBuf;s.loop=true;s.playbackRate.value=0.6;lp.type='lowpass';lp.frequency.value=260;lp.Q.value=0.7;g.gain.value=0;
    lfo.type='sine';lfo.frequency.value=18;lg.gain.value=0;lfo.connect(lg);lg.connect(g.gain);s.connect(lp);lp.connect(g);g.connect(master);s.start();lfo.start();
    o.type='triangle';o.frequency.value=900;bp.type='bandpass';bp.frequency.value=1200;bp.Q.value=3;og.gain.value=0;o.connect(bp);bp.connect(og);og.connect(master);o.start();
    heliSnd={g,lg,lfo,o,og};}
  const L=camera.position;let loud=0,rs=0;
  for(const H of HELIS){if(H.rs<0.02)continue;const d=Math.hypot(L.x-H.x,L.y-H.y,L.z-H.z),v=H.rs/(1+(d/(H===player.heli?18:60))**2);if(v>loud){loud=v;rs=H.rs;}}
  const t=actx.currentTime,on=playing()&&!player.inside?1:0,a=on*Math.min(0.55,loud*0.55);
  heliSnd.g.gain.setTargetAtTime(a*0.5,t,0.15);heliSnd.lg.gain.setTargetAtTime(a*0.5,t,0.15);heliSnd.lfo.frequency.setTargetAtTime(6+13*rs,t,0.3);
  heliSnd.o.frequency.setTargetAtTime(300+900*rs,t,0.3);heliSnd.og.gain.setTargetAtTime(a*0.05,t,0.15);}
// every helicopter: hidden far away; the rotors of parked ones running down
function updateHelis(dt){const cp=camera.position;
  for(const H of HELIS){H.g.visible=Math.hypot(H.x-cp.x,H.z-cp.z)<1500;if(H===player.heli||H.ai)continue;heliSpin(H,false,dt);if(H.rs>0)heliPose(H);}
  updateHeliSound();}

/* ---------- Pocket City Heliport ---------- */
// Block HELIPORT (next to the town square): a concrete apron with two landing pads (yellow ring, white H, lights round
// the edge), a glass terminal along the north side with HELIPORT in lights, a windsock, benches and trees. Your
// helicopter waits on the west pad (made the first time the block is built: HELI_PAD).
const HELIPORT=[1,0],HELI_PADS=[[-13,6],[14,6]];
let PHELI=null;
function heliportBlock(k){const {P,G,B}=k;k.type='custom';
  P.box(0,0.2,4,62,0.04,44,0xa9a59b);  // the apron
  for(const [x,z] of HELI_PADS){P.cyl(x,0.24,z,9.3,0.03,0xf2c230,40);P.cyl(x,0.25,z,8.8,0.03,0x8a8780,40);
    P.box(x-1.6,0.28,z,0.8,0.02,5,0xf4f4f0);P.box(x+1.6,0.28,z,0.8,0.02,5,0xf4f4f0);P.box(x,0.28,z,2.4,0.02,0.8,0xf4f4f0);  // the H
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;G.box(x+Math.cos(a)*9.6,0.24,z+Math.sin(a)*9.6,0.22,0.1,0.22,i%3?0x60ff80:0xffffff);}}
  // the terminal: glass, a flat roof, HELIPORT in lights over the doors
  B.box(0,0.2,-25,40,7,9,0x8fb4c8,'glass');P.box(0,7.2,-25,40.6,0.5,9.6,0x6b6f7a);solid(k,0,-25,20,4.5,7.7);
  P.box(0,0.2,-20.4,3,2.6,0.1,0x2b3340);P.box(0,2.9,-19.6,6,0.15,2,0x3e444c);signText(G,'HELIPORT',0,4.2,-20.42,0.28,0xffd36a,'+z');
  // a windsock, benches, a few trees, lamps along the apron
  P.cyl(26,0.2,-14,0.07,6,0xd8d4c8,6);P.tube(26,6,-14,27.6,5.7,-14,0.32,0.12,0xf28a1e,8);
  for(const x of [-10,10])bench(k,x,-17.5,true);
  for(const x of [-28,28])for(const z of [-28,26])tree(k,x,z,0.9);
  for(const x of [-24,0,24])lamp(k,x,26.5);
  if(!PHELI){const [x,z]=HELI_PADS[0];PHELI=makeHeli('tour',k.ox+x,k.oz+z,0,0.27);}}  // (on its pad: the block isn't in `chunks` yet to measure)
CUSTOM[HELIPORT.join(',')]=heliportBlock;
export {HELI_LIV,HELI_MAXV,HELI_R,HELI_CEIL,HELIS,HELI_GLASS,HELI_DARK,heliModel,HELI_GEO,HELI_DISC,heliDiscMat,
  makeHeli,heliGround,heliPose,heliSpin,heliBoxes,nearHeli,heliEnter,heliExit,heliStep,_hcd,heliCamera,heliMode,
  heliSnd,updateHeliSound,updateHelis,HELIPORT,HELI_PADS,PHELI,heliportBlock};

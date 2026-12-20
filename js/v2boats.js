/* ---------- boats on Sunset Cay ---------- */
import * as THREE from 'three';
import {OLD_WORLD,clamp,lerp,rng,wrapA} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {marinaArt,marinaMaterial,marinaModel,helmPose,pierLamp,dockBench,dockTrim,CROSS,LONG} from './marina.js';
import {GB} from './geometry.js';
import {groundY} from './world.js';
import {SEA_Y} from './coast.js';
import {STRUCTS} from './pier.js';
import {bakePerson} from './cruise.js';
import {gatherBoxes,pushBoxes} from './collision.js';
import {sitPose,standPose} from './people.js';
import {signText} from './depots.js';
import {cam,player} from './player.js';
import {night} from './daynight.js';
import {playing} from './input.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {actx,carThud,master,noiseBuf} from './audio.js';
import {toast} from './save.js';
import {seat} from './seats.js';
import {v2H} from './v2.js';
import {nwH,nwHere} from './nwland.js';
import {seaHere} from './v2sea.js';
import {SIGNS,THINGS,drawSign,readSign} from './v2things.js';
import {FERRIES} from './index.js';  // (files loaded later: index.js runs every module in order)
// Sunset Cay Marina (MARINA), on the beach 130 m south of the ferry jetty: a walkway on piles from the sand out to a
// pontoon in 2.5 m of water (laid along the world's axes: the sea is to the west, -x), finger pontoons, lamps, a bench,
// a sign to read; a structure (STRUCTS, js/pier.js: raised decks, solid floats and railings, lamps), built the first
// time you come within 900 m. Moored there: two speedboats, two jet skis and two rowing boats (BOATS), yours to take.
// A boat (BOAT_T: size, top speed, how it turns, its draft) is a group of one or two meshes in its own frame (front
// -z, waterline y 0, like a car), drawn within BOAT_SEE. Driving one (player.boat, boatStep instead of walking or
// driving, like the helicopter): W throttle, S slows and goes astern, A/D steer; it skids a little in turns, the bow
// lifts as it speeds up (a speedboat planes), it banks into turns and bobs on the swell; it runs aground where the
// water's shallower than its draft (v2H), stops at the edge of the cay's sea (seaHere; in the new world it sails on, NEW_WORLD), bumps off the marina, the
// jetty and other boats, and a ferry pushes it aside. Your model sits in it (at the wheel, astride the jet ski, or
// rowing facing the stern, the oars working). E gets you out: onto a deck or the shore beside you if there is one,
// else over the side into the sea (you swim, js/v2sea.js); E by a boat (on foot or swimming) gets you in. A foam
// wake (BOAT_FOAM: one instanced mesh of puffs dropped behind every moving boat), a motor and the wash of the water
// (boatSound). The camera follows behind (boatCamera); the HUD shows the speed (boatMode). Boats stay where you
// leave them (this visit only).

const MARINA={zc:-1830,MY:-0.25,raised:[],boxes:[],lamps:[],seats:[],built:false,meshes:[]};
MARINA.near=(x,z)=>x>13520&&x<13720&&z>MARINA.zc-60&&z<MARINA.zc+60;STRUCTS.push(MARINA);
const BOAT_SEE=900,BOATS=[];
const BOAT_T={
  speed:{name:'speedboat',hl:3.1,hw:1.15,top:22,acc:4.5,rev:3.5,turn:0.8,draft:0.45,cam:10,camY:3,seat:[-0.42,0.66,0.45],ride:'wheel',plane:1},
  jet:{name:'jet ski',hl:1.55,hw:0.58,top:42,acc:16,rev:2.5,turn:1.5,draft:0.2,cam:7,camY:2.2,seat:[0,0.86,0.35],ride:'jet',plane:0.6},  // (top 42 m/s for now, ~150 km/h, to get round the islands quickly while testing: it was 18)
  row:{name:'rowing boat',hl:1.9,hw:0.74,top:2.3,acc:1.1,rev:1.4,turn:0.65,draft:0.2,cam:7,camY:2.4,seat:[0,0.66,0.2],ride:'row',plane:0}};
const BOAT_GEO={};
const B_WH=0xf4f1ea,B_DARK=0x2b2f36,B_GLASS=0x22364a,B_WOOD=0x9a6a44,B_TEAK=0xa8815a;
// the models (front -z, waterline y 0); a loft's sections are [z, bottom, top, half width]: a V under the waterline (nB)
function boatModel(kind,col){
  if(marinaArt)return marinaModel(kind,col);
  const B=new GB(),G=new GB(),OL=kind==='row'?new GB():null,OR=kind==='row'?new GB():null;
  const quad2=(p,n,c)=>{B.quad(p,n,c);B.quad(p.slice().reverse(),n.map(a=>-a),c);};
  if(kind==='speed'){
    B.loft([[-3.15,0.4,0.78,0.04],[-2.8,0.02,0.82,0.5],[-2.0,-0.32,0.84,0.96],[-0.8,-0.44,0.82,1.14],[1.0,-0.46,0.78,1.17],[3.0,-0.43,0.74,1.12],[3.12,-0.4,0.72,1.08]],B_WH,{nB:1.25,nT:8,seg:16});
    B.loft([[-2.75,0.12,0.3,0.52],[-2.0,0.05,0.3,1.0],[-0.8,0.02,0.3,1.18],[1.0,0.02,0.3,1.2],[3.0,0.04,0.3,1.15],[3.14,0.05,0.3,1.1]],col,{nB:4,nT:4,seg:16});  // (a stripe along the side)
    B.box(0,0.8,0.75,1.9,0.04,4.4,B_TEAK);B.box(0,0.8,-2.1,1.2,0.05,1.2,B_WH);  // (the cockpit floor, the foredeck)
    B.box(-0.42,0.82,-0.35,0.7,0.62,0.55,B_WH);B.box(0.42,0.82,-0.35,0.7,0.5,0.55,B_WH);  // (the consoles)
    B.tube(-0.42,1.44,-0.25,-0.42,1.6,-0.08,0.15,0.15,B_DARK,10);  // (the wheel)
    for(const s of [-1,1]){B.box(s*0.42,0.82,0.45,0.62,0.3,0.6,col);B.box(s*0.42,1.12,0.72,0.62,0.45,0.12,col);}  // (two seats)
    B.box(0,0.82,2.25,2.0,0.32,0.6,col);B.box(0,1.14,2.5,2.0,0.4,0.12,col);  // (the bench across the stern)
    quad2([[-0.95,0.95,-0.68],[0.95,0.95,-0.68],[0.85,1.42,-0.3],[-0.85,1.42,-0.3]],[0,0.6,-0.8],B_GLASS);  // (the windscreen)
    B.box(0,0.05,3.32,0.42,0.85,0.4,B_DARK);B.box(0,0.85,3.32,0.5,0.32,0.55,B_WH);  // (the outboard motor)
    G.box(-1.12,0.7,-1.6,0.06,0.08,0.18,0xff3030);G.box(1.12,0.7,-1.6,0.06,0.08,0.18,0x30ff60);B.tube(0,0.78,3.0,0,1.55,3.0,0.025,0.025,0xcfd3d8,5);G.box(0,1.55,3.0,0.1,0.1,0.1,0xffffff);}
  else if(kind==='jet'){
    B.loft([[-1.6,0.18,0.46,0.04],[-1.3,-0.1,0.52,0.38],[-0.6,-0.2,0.56,0.56],[0.6,-0.2,0.52,0.58],[1.5,-0.15,0.46,0.55],[1.55,-0.12,0.44,0.5]],col,{nB:1.4,nT:6,seg:14});
    B.loft([[-0.2,0.5,0.86,0.05],[0.0,0.5,0.88,0.24],[0.9,0.48,0.84,0.24],[1.15,0.46,0.7,0.12]],B_DARK,{seg:10});  // (the seat)
    B.blob(0,0.45,-0.75,0.85,0.35,1.0,B_WH,{seg:10,rings:5});  // (the hood)
    B.tube(0,0.62,-0.55,0,1.0,-0.38,0.07,0.05,B_DARK,6);B.tube(-0.36,1.0,-0.36,0.36,1.0,-0.36,0.03,0.03,B_DARK,6);
    B.box(0,0.25,1.52,0.36,0.2,0.1,B_DARK);}
  else{
    B.loft([[-1.95,0.28,0.58,0.04],[-1.6,-0.05,0.58,0.45],[-0.8,-0.2,0.54,0.72],[0.6,-0.2,0.53,0.75],[1.6,-0.12,0.55,0.6],[1.92,-0.06,0.56,0.5]],col,{nB:1.5,nT:7,seg:14});
    B.box(0,0.53,0.1,1.25,0.04,3.0,0x5a3c26);  // (the inside, darker)
    for(const [z,w] of [[-1.0,1.1],[0.2,1.38],[1.35,1.1]])B.box(0,0.56,z,w,0.07,0.32,B_TEAK);  // (the thwarts)
    for(const s of [-1,1])B.box(s*0.74,0.56,0.2,0.08,0.12,0.08,B_DARK);  // (the rowlocks)
    // the oars: one each side, built round its rowlock (the mesh's origin) so it can sweep and dip (boatPose)
    for(const [O,s] of [[OL,-1],[OR,1]]){O.tube(0,0,0,s*1.5,-0.6,0,0.03,0.03,0xc9a06a,5);O.box(s*1.72,-0.72,0,0.5,0.03,0.16,0xc9a06a);O.tube(0,0,0,s*-0.55,0.1,0,0.03,0.03,0xc9a06a,5);}}
  return {body:B.build(),glow:G.build(),oars:OL?[OL.build(),OR.build()]:null};}
function makeBoat(kind,col,x,z,h){const key=kind+col,M=BOAT_GEO[key]||(BOAT_GEO[key]=boatModel(kind,col)),T=BOAT_T[kind],g=new THREE.Group();g.rotation.order='YXZ';
  const b=new THREE.Mesh(M.body,marinaMaterial());b.castShadow=true;b.receiveShadow=true;g.add(b);g.add(new THREE.Mesh(M.glow,glowMat));
  let oars=null;if(M.oars){oars=M.oars.map((geo,i)=>{const o=new THREE.Mesh(geo,marinaMaterial());o.castShadow=true;o.position.set(i?0.74:-0.74,0.62,0.2);g.add(o);return o;});}
  scene.add(g);const B={kind,T,g,oars,x,z,h,y:SEA_Y,v:0,vl:0,vx:0,vz:0,pitch:0,roll:0,t:Math.random()*9,row:0,crew:false,aground:false,foam:0};
  boatPose(B);BOATS.push(B);return B;}
function boatPose(B){B.g.position.set(B.x,B.y,B.z);B.g.rotation.set(B.pitch,B.h,B.roll);
  // the oars: swept toward the bow (the catch), dipped and pulled toward the stern; shipped, blades up, when nobody's rowing
  if(marinaArt&&B.oars&&!B.crew){
    for(const [i,o] of B.oars.entries()){
      const s=i?1:-1;
      o.rotation.set(0,s*1.824,s*.311,'YXZ');
    }
    return;
  }
  if(marinaArt&&B.oars){
    // Feather the blade above the pontoon until the rowlock is clear.
    const a=.55*Math.sin(B.row),b=.16*Math.cos(B.row)+.04;
    for(let i=0;i<2;i++){
      const s=i?1:-1;
      const x=B.x+s*Math.cos(B.h)*1.7,z=B.z-s*Math.sin(B.h)*1.7;
      let gap=.87;
      for(const q of MARINA.raised)gap=Math.min(gap,Math.hypot(Math.max(0,q.x0-x,x-q.x1),Math.max(0,q.z0-z,z-q.z1)));
      B.oars[i].rotation.set(0,s*a,s*lerp(.48,b,clamp(gap/.87,0,1)),'YXZ');
    }
    return;
  }
  if(B.oars){const a=B.crew?0.55*Math.sin(B.row):0,b=B.crew?0.16*Math.cos(B.row)+0.04:0.28;
    B.oars[0].rotation.set(0,-a,-b);B.oars[1].rotation.set(0,a,b);}}
// the water under a point: how deep (on the cay's tiles, from its ground: v2H)
const boatDepth=(x,z)=>SEA_Y-(nwHere(x,z)?nwH(x,z):v2H(x,z));  // (or the new world's islands', js/nwland.js)

/* the marina (world coordinates; the sea is west, -x) */
function buildMarina(){const M=MARINA,P=new GB(),G=new GB(),r=rng(4417),zc=M.zc,MY=M.MY;
  let xc=13500;for(let x=13560;x<13760;x+=0.5)if(v2H(x,zc)>SEA_Y){xc=x;break;}  // (the waterline)
  let x0=xc;for(let x=xc;x<xc+40;x+=0.25)if(v2H(x,zc)>=MY-0.08){x0=x;break;}  // (where the sand's as high as the deck: the walkway starts)
  const XE=xc-50,XW=XE-3,box=(xa,xb,za,zb,y,h,col)=>P.box((xa+xb)/2,y,(za+zb)/2,xb-xa,h,zb-za,col);
  const flat=(xa,xb,za,zb)=>M.raised.push({x0:xa,z0:za,x1:xb,z1:zb,y:MY});
  const sol=(xa,xb,za,zb,top,bot)=>M.boxes.push([xa,za,xb,zb,top,bot]);
  const DECK=marinaArt?0xae8057:0xa58a63,FLOAT=marinaArt?0x414d50:0x7c8288,RAIL=marinaArt?0x83522e:0xd8d2c4;
  // the walkway on piles, railings both sides (solid for boats too)
  if(marinaArt)P.uvy=CROSS;
  box(XE,x0,zc-1.5,zc+1.5,MY-0.25,0.25,DECK);flat(XE,x0+0.3,zc-1.5,zc+1.5);
  P.uvy=.48;
  for(let x=XE+3;x<x0;x+=6)for(const s of [-1,1])P.cyl(x,SEA_Y-3,zc+s*1.35,0.16,MY-0.25-(SEA_Y-3),0x5c4a38,7);
  for(const s of [-1,1]){const z=zc+s*1.5;box(XE,x0,z-0.04,z+0.04,MY+0.95,0.07,RAIL);box(XE,x0,z-0.03,z+0.03,MY+0.5,0.05,RAIL);
    for(let x=XE;x<=x0;x+=2.5)box(x-0.05,x+0.05,z-0.05,z+0.05,MY,1,RAIL);sol(XE,x0,z-0.15,z+0.15,MY+1.3,SEA_Y-1.5);}
  // the pontoon across its end, the fingers out west; floats under the deck (solid for boats, below your feet on it)
  const pont=(xa,xb,za,zb)=>{box(xa,xb,za,zb,SEA_Y-0.45,MY-0.12-(SEA_Y-0.45),FLOAT);
    if(marinaArt)P.uvy=xb-xa>zb-za?CROSS:LONG;
    box(xa,xb,za,zb,MY-0.12,0.12,DECK);P.uvy=.48;flat(xa,xb,za,zb);sol(xa,xb,za,zb,MY-0.3,SEA_Y-1.5);};
  pont(XW,XE,zc-30,zc+30);for(const dz of [-24,-12,12,24])pont(XW-8,XW,zc+dz-0.6,zc+dz+0.6);
  if(!marinaArt)for(const dz of [-29,-18,-6,6,18,29])for(const x of [XE-0.25,XW+0.25])P.cyl(x,MY,zc+dz,0.11,0.32,0x2e3136,7);  // (cleats)
  if(!marinaArt)for(const dz of [-24,-12,12,24])P.cyl(XW-7.7,MY,zc+dz,0.1,0.3,0x2e3136,7);
  // lamps (night lights), a bench on the pontoon looking out, a sign at the walkway's start, the name over it
  const lampAt=(x,z)=>{
    if(marinaArt)pierLamp(P,G,x,MY,z);
    else {P.cyl(x,MY,z,0.07,3.4,0x3a3d42,6);G.box(x,MY+3.4,z,0.32,0.18,0.32,0xfff1cc);}
    M.lamps.push(x,MY+3.3,z,12,0.4);};
  for(let x=XE+8;x<x0-2;x+=14)lampAt(x,zc+1.3);for(const dz of [-28,0,28])lampAt(XE-0.3,zc+dz+(dz?0:2.2));
  {const z0=zc+3.5,z1=zc+7.5,x=XE-0.9;
    if(marinaArt)dockBench(P,x,MY,zc+5.5);
    else {box(x-0.25,x+0.25,z0,z1,MY,0.45,0x8a5a3a);box(x+0.2,x+0.3,z0,z1,MY+0.45,0.5,0x8a5a3a);}
    seat({seats:M.seats},x,z0,x,z1,MY+0.45,-1,0);sol(x-0.3,x+0.3,z0,z1,MY+0.5,MY-0.2);if(r()<0.9)bakePerson(P,x,MY,zc+5,-1,0,'sit',r,false,0.45);}
  if(marinaArt)signText(G,'SUNSET CAY MARINA',x0-.367,MY+2.95,zc,.066,0xfff1cc,'+x',true);
  else {
    for(const s of [-1,1])box(x0-0.6,x0-0.44,zc+s*1.7-0.08,zc+s*1.7+0.08,MY,3.4,0x3a3d42);
    box(x0-0.6,x0-0.48,zc-1.8,zc+1.8,MY+2.75,0.7,0x1d2f5a);signText(G,'SUNSET CAY MARINA',x0-0.42,MY+2.98,zc,0.07,0xfff1cc,'+x');
  }
  for(let i=0;i<2;i++)bakePerson(P,XE-1.5,MY,zc-14+i*26+r()*3,-1,0,'stand',r,false);
  if(marinaArt)M.far=dockTrim(P,{x0,XE,XW,MY,zc});
  const pm=new THREE.Mesh(P.build(),marinaMaterial()),gl=new THREE.Mesh(G.build(),glowMat);pm.castShadow=true;pm.receiveShadow=true;scene.add(pm,gl);M.meshes=[pm,gl];
  Object.assign(M,{xc,x0,XE,XW,built:true});
  // the boats in their berths, bows out to sea
  const H=Math.PI/2;
  // (alongside a finger pontoon each: a speedboat outside it, a rowing boat inside; the jet skis off the pontoon's ends)
  makeBoat('speed',0x2b6fb3,XW-4.2,zc-14.05,H);makeBoat('speed',0xd94141,XW-4.2,zc+14.05,H);
  makeBoat('row',0x2e7d5b,XW-3.4,zc-10.4,H);makeBoat('row',0xd9a23d,XW-3.4,zc+10.4,H);
  makeBoat('jet',0xe8c23d,XE-1.5,zc-31.0,H);makeBoat('jet',0x23a39a,XE-1.5,zc+31.0,H);}
// the sign at the walkway's start: a thing to read (js/v2things.js)
SIGNS.marina=['Sunset Cay Marina','<h3>Sunset Cay Marina</h3><p>Speedboats, jet skis and rowing boats: help yourself, and bring them back!</p><p>E by a boat to get in. W to go, S to slow down and go astern, A and D to steer. E to get out: onto a pontoon or the shore if you\'re beside one, otherwise over the side for a swim.</p><p>The reef is round the south of the island, off the hotel\'s beach. Mind the ferries.</p>'];
{const x=13664,z=MARINA.zc-3.4;THINGS.push({kind:'sign',id:'marina',tile:Math.floor(x/80)+','+Math.floor(z/80),x,z,y:Math.max(v2H(x,z),-0.6),r:2.2,h:-Math.PI/2,name:'read the sign',use:()=>readSign('marina'),draw:drawSign,title:'SUNSET CAY MARINA'});}

/* you, at the helm */
function nearBoat(){const p=player;if(p.boat||p.car||p.heli||p.inside||p.bus||p.train||p.taxi||p.ship||p.plane||p.deck||p.board||p.sit||p.fall)return null;
  let best=null,bd=1e9;
  for(const B of BOATS){if(B.crew)continue;const dx=p.x-B.x,dz=p.z-B.z;if(dx*dx+dz*dz>64)continue;const c=Math.cos(B.h),s=Math.sin(B.h),lx=dx*c-dz*s,lz=dx*s+dz*c;
    if(Math.abs(lx)<B.T.hw+1.6&&Math.abs(lz)<B.T.hl+1.2&&p.y>B.y-2.4&&p.y<B.y+1.8){const d=Math.hypot(dx,dz);if(d<bd){bd=d;best=B;}}}
  return best;}
let boatTold=false;
function boatEnter(B){const p=player;p.boat=B;B.crew=true;if(p.swim){p.swim=null;p.vy=0;}p.sit=null;cam.lastLook=0;carThud(0.06);
  p.man.g.rotation.order='YXZ';boatSeat(B,0);
  if(!boatTold){boatTold=true;toast('The '+B.T.name+': W to go, S to slow down or go astern, A and D to steer · E to get out');}}
// getting out: onto a deck or dry land beside it, else over the side into the sea
function boatExit(){const p=player,B=p.boat,T=B.T;if(Math.abs(B.v)>1.6){toast('Slow down first, then press E to get out');return;}
  if(!seaHere(B.x,B.z)){toast('Too far out to swim: take the boat back toward the islands to get out');return;}  // (the new world's open sea beyond the islands' own waters)
  const c=Math.cos(B.h),s=Math.sin(B.h),W=(lx,lz)=>[B.x+lx*c+lz*s,B.z-lx*s+lz*c];let land=null,ld=1e9;
  for(const lz of [-T.hl*0.5,0,T.hl*0.5])for(const sd of [-1,1]){const [x,z]=W(sd*(T.hw+0.8),lz),g=groundY(x,z,B.y+1.4);
    if(g>SEA_Y+0.05&&g<B.y+1.8){const d=Math.abs(lz);if(d<ld){ld=d;land=[x,z,g];}}}
  for(const sd of [-1,1]){const [x,z]=W(0,sd*(T.hl+0.8)),g=groundY(x,z,B.y+1.4);if(!land&&g>SEA_Y+0.05&&g<B.y+1.8)land=[x,z,g];}
  const leave=()=>{B.crew=false;p.boat=null;standPose(p.man);p.man.g.rotation.set(0,p.h,0);p.man.g.position.set(p.x,p.y,p.z);p.vy=0;carThud(0.06);};
  if(land){[p.x,p.z,p.y]=land;p.h=B.h;leave();return;}
  const [x,z]=W(T.hw+0.9,0),deep=boatDepth(x,z);p.x=x;p.z=z;p.h=B.h;
  if(deep>1.5){p.y=SEA_Y-1.72;leave();toast('Splash! Swim back and press E by the boat to climb in');}
  else{p.y=groundY(x,z);leave();}}
// where you sit, and how: at the wheel, astride, or rowing facing the stern (oars swinging with the stroke)
function boatSeat(B,dt){const m=player.man,T=B.T,[sx,sy,sz]=T.seat,c=Math.cos(B.h),s=Math.sin(B.h);
  m.g.position.set(B.x+sx*c+sz*s,B.y+sy-0.74,B.z-sx*s+sz*c);m.g.rotation.set(B.pitch,B.h+(T.ride==='row'?Math.PI:0),T.ride==='row'?-B.roll:B.roll);
  sitPose(m);
  if(T.ride==='wheel'){m.armL.rotation.x=m.armR.rotation.x=0.95;m.armL.low.rotation.x=m.armR.low.rotation.x=0.55;}
  else if(T.ride==='jet'){for(const L of [m.legL,m.legR]){L.rotation.x=1.0;L.low.rotation.x=-1.4;}m.legL.rotation.z=0.28;m.legR.rotation.z=-0.28;
    m.armL.rotation.x=m.armR.rotation.x=1.15;m.armL.low.rotation.x=m.armR.low.rotation.x=0.35;}
  else{const ph=B.row,k=Math.sin(ph);m.armL.rotation.x=m.armR.rotation.x=0.9+0.55*k;m.armL.low.rotation.x=m.armR.low.rotation.x=0.35+0.5*(1+k)/2;
    m.legL.low.rotation.x=m.legR.low.rotation.x=-1.5+0.35*k;}
  if(marinaArt)helmPose(m,B);}
function boatStep(dt,inp){const B=player.boat,T=B.T,p=player;
  // the throttle (or the oars), the drag of the water
  const th=inp.y;
  if(th>0)B.v+=T.acc*th*(1-clamp(B.v/T.top,0,1)**2)*dt;
  else if(th<0)B.v=Math.max(-T.rev,B.v-T.acc*(B.v>0?1.4:0.6)*dt);
  B.v*=Math.exp(-dt*(th?0.08:T.ride==='row'?0.5:0.35));if(!th&&Math.abs(B.v)<0.05)B.v=0;
  if(T.ride==='row'&&(th||inp.x))B.row+=dt*(2.2+Math.abs(th)*1.2);else if(T.ride==='row')B.row+=(Math.round(B.row/Math.PI/2)*Math.PI*2-B.row)*(1-Math.exp(-dt*3));
  // steering: better with way on; the hull slides sideways a little in a turn
  const way=clamp(Math.abs(B.v)/(T.top*0.3),T.ride==='row'?0.6:0.15,1),rate=-inp.x*T.turn*way*(B.v<-0.2?-1:1);
  B.h+=rate*dt;B.vl+=-rate*B.v*0.22*dt;B.vl*=Math.exp(-dt*2.2);
  const fx=-Math.sin(B.h),fz=-Math.cos(B.h),rx=Math.cos(B.h),rz=-Math.sin(B.h);
  B.vx=fx*B.v+rx*B.vl;B.vz=fz*B.v+rz*B.vl;
  {const n=Math.min(8,Math.ceil(Math.hypot(B.vx,B.vz)*dt/0.5)||1);for(let i=0;i<n;i++)boatMove(B,dt/n,true);}  // (in steps of at most half a metre, so a fast one can't slip through a pier)
  // the swell, the bow lifting with speed (a speedboat climbs onto the plane), banking into turns
  B.t+=dt;const sp=clamp(B.v/T.top,-1,1),plane=T.plane*(0.09*Math.sin(clamp(sp,0,1)*Math.PI)+0.035*clamp(sp*2-0.6,0,1));
  B.pitch+=((plane+0.025*Math.sin(B.t*1.7)*(1-0.6*Math.abs(sp)))-B.pitch)*(1-Math.exp(-dt*3));
  B.roll+=((clamp(rate*Math.abs(sp)*(T.ride==='jet'?0.5:0.22),-0.3,0.3)+0.03*Math.sin(B.t*1.3+1))-B.roll)*(1-Math.exp(-dt*3));
  B.y=SEA_Y+0.025*Math.sin(B.t*1.9)+T.plane*0.12*clamp(sp,0,1)-T.draft*0.15;
  boatPose(B);boatSeat(B,dt);p.x=B.x;p.z=B.z;p.y=B.y;p.h=B.h;}
// moving a boat (yours, or one drifting after a bump): aground in shallow water, the cay's edge, the marina and
// jetty, other boats, the ferries
function boatMove(B,dt,mine){const T=B.T,nx=B.x+B.vx*dt,nz=B.z+B.vz*dt,d0=boatDepth(B.x,B.z),fx=-Math.sin(B.h),fz=-Math.cos(B.h);
  const ahead=Math.sign(B.v||1)*T.hl*0.8,d1=boatDepth(nx+fx*ahead,nz+fz*ahead);
  if(OLD_WORLD&&!seaHere(nx,nz)){B.v=0;B.vl=0;B.vx=B.vz=0;if(mine&&!B.edgeTold){B.edgeTold=true;toast('The open sea\'s too rough for this boat: turn back toward the island');}return;}
  B.edgeTold=false;
  if(d1<T.draft+0.05&&d1<d0){if(mine&&Math.abs(B.v)>3)carThud(clamp(Math.abs(B.v)/20,0.1,0.5));B.v*=-0.15;B.vl*=0.3;B.vx=B.vz=0;B.aground=true;return;}
  B.aground=false;B.x=nx;B.z=nz;
  // two circles along the hull against solid boxes at the waterline (the marina's floats and railings, the jetty)
  const r=T.hw*0.95,o=T.hl-r,boxes=gatherBoxes(B.x,B.z);let px=0,pz=0;
  for(const s of [-1,1]){const t={x:B.x+fx*o*s,z:B.z+fz*o*s},ox=t.x,oz=t.z;pushBoxes(t,r,boxes,SEA_Y-0.2);px+=t.x-ox;pz+=t.z-oz;}
  for(const O of BOATS){if(O===B)continue;const dx=B.x-O.x,dz=B.z-O.z,d=Math.hypot(dx,dz),rr=(T.hl+O.T.hl)*0.55;
    if(d<rr&&d>1e-4){const k=(rr-d)/d*0.5;px+=dx*k;pz+=dz*k;O.x-=dx*k;O.z-=dz*k;O.vx-=dx/d*Math.abs(B.v)*0.3;O.vz-=dz/d*Math.abs(B.v)*0.3;}}
  for(const F of FERRIES){if(!F.g||!F.g.visible||Math.abs(F.x-B.x)>40||Math.abs(F.z-B.z)>40)continue;const c=Math.cos(F.h),s=Math.sin(F.h),dx=B.x-F.x,dz=B.z-F.z,lx=dx*c-dz*s,lz=dx*s+dz*c,ex=5.5+T.hw,ez=22+T.hl*0.6;
    if(Math.abs(lx)<ex&&Math.abs(lz)<ez){const qx=ex-Math.abs(lx),qz=ez-Math.abs(lz);let mx=0,mz=0;if(qx<qz)mx=Math.sign(lx)*qx;else mz=Math.sign(lz)*qz;px+=mx*c+mz*s;pz+=-mx*s+mz*c;}}
  const pd=Math.hypot(px,pz);
  if(pd>1e-4){B.x+=px;B.z+=pz;const nxn=px/pd,nzn=pz/pd,vn=B.vx*nxn+B.vz*nzn;
    if(vn<0){if(mine&&vn<-2.5){carThud(clamp(-vn/18,0.1,0.6));cam.shake=Math.min(0.6,-vn/25);}
      const f=-Math.sin(B.h)*nxn-Math.cos(B.h)*nzn;B.v-=f*vn*1.3;B.vx-=nxn*vn*1.3;B.vz-=nzn*vn*1.3;}}}
// the camera: behind and above, swinging round behind once you stop looking round with the mouse
const _bcd=new THREE.Vector3();
function boatCamera(dt,now){const B=player.boat,T=B.T,sp=Math.abs(B.v);
  if(now-cam.lastLook>1200){cam.yaw+=wrapA(B.h-cam.yaw)*(1-Math.exp(-dt*(1.4+sp*0.08)));cam.pitch=lerp(cam.pitch,0.2,1-Math.exp(-dt*1.5));}
  const pt=Math.max(-0.1,cam.pitch),d=T.cam+sp*0.12;_bcd.set(Math.sin(cam.yaw)*Math.cos(pt),Math.sin(pt),Math.cos(cam.yaw)*Math.cos(pt));
  const ty=B.y+T.camY*0.55,k=1-Math.exp(-dt*7);
  camera.position.set(lerp(camera.position.x,B.x+_bcd.x*d,k),Math.max(SEA_Y+0.7,lerp(camera.position.y,ty+_bcd.y*d,k)),lerp(camera.position.z,B.z+_bcd.z*d,k));
  camera.lookAt(B.x,ty,B.z);}
const boatMode=()=>{const B=player.boat;return B.T.name[0].toUpperCase()+B.T.name.slice(1)+' · '+Math.round(Math.abs(B.v)*3.6)+' km/h'+(B.v<-0.2?' · astern':'')+(B.aground?' · aground: back off with S':'');};
function boatHint(tap){const p=player;
  if(p.boat){const B=p.boat;return Math.abs(B.v)>1.6?null:tap+' to get out';}
  const B=nearBoat();return B?tap+' to take the '+B.T.name:null;}

/* the wake: puffs of foam dropped behind every moving boat, spreading and fading (one instanced mesh, additive) */
const FOAM_N=260;let BOAT_FOAM=null,foamI=0;const BFOAM=[];
function foamMesh(){const cv=document.createElement('canvas');cv.width=cv.height=64;const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,31);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.5,'rgba(255,255,255,0.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);
  const mat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:true});
  const m=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),mat,FOAM_N);m.frustumCulled=false;m.renderOrder=3;
  const c=new THREE.Color(0,0,0);for(let i=0;i<FOAM_N;i++){m.setColorAt(i,c);BFOAM.push({x:0,z:0,t:9,life:1,s0:1,s1:1,a:0});}scene.add(m);return m;}
const _bfm=new THREE.Matrix4(),_bfc=new THREE.Color();
function foamStep(dt){if(!BOAT_FOAM)BOAT_FOAM=foamMesh();const lit=1-0.8*night;  // (dimmer at night: it's added to the water's colour)
  for(const B of BOATS){const sp=Math.hypot(B.vx,B.vz);if(sp<0.8||!B.g.visible)continue;const T=B.T;B.foam+=dt*(T.ride==='row'?4:8+sp*0.6);
    while(B.foam>1){B.foam-=1;const F=BFOAM[foamI=(foamI+1)%FOAM_N],fx=-Math.sin(B.h),fz=-Math.cos(B.h),lat=(Math.random()-0.5)*T.hw*1.2;
      F.x=B.x-fx*T.hl*0.95+Math.cos(B.h)*lat;F.z=B.z-fz*T.hl*0.95-Math.sin(B.h)*lat;F.t=0;F.life=T.ride==='row'?1.4:2.2+sp*0.08;F.s0=T.hw*1.1;F.s1=T.hw*(2.2+sp*0.15);F.a=clamp(sp/(T.ride==='row'?2.5:9),0.25,0.8);}}
  for(let i=0;i<FOAM_N;i++){const F=BFOAM[i];F.t+=dt;const u=F.t/F.life;
    if(u>=1){_bfm.makeScale(0.001,1,0.001);_bfm.setPosition(0,-99,0);BOAT_FOAM.setMatrixAt(i,_bfm);_bfc.setRGB(0,0,0);BOAT_FOAM.setColorAt(i,_bfc);continue;}
    const s=lerp(F.s0,F.s1,Math.sqrt(u)),a=F.a*(1-u)*lit;_bfm.makeScale(s,1,s);_bfm.setPosition(F.x,SEA_Y+0.04,F.z);BOAT_FOAM.setMatrixAt(i,_bfm);_bfc.setRGB(a*0.8,a*0.85,a*0.85);BOAT_FOAM.setColorAt(i,_bfc);}
  BOAT_FOAM.instanceMatrix.needsUpdate=true;BOAT_FOAM.instanceColor.needsUpdate=true;}

/* the sound: a motor (a low buzz rising with the speed; higher for the jet ski) and the wash of the water */
let boatSnd=null;
function boatSound(){if(!actx)return;
  if(!boatSnd){const o=actx.createOscillator(),lp=actx.createBiquadFilter(),og=actx.createGain(),s=actx.createBufferSource(),bp=actx.createBiquadFilter(),sg=actx.createGain();
    o.type='sawtooth';o.frequency.value=50;lp.type='lowpass';lp.frequency.value=420;og.gain.value=0;o.connect(lp);lp.connect(og);og.connect(master);o.start();
    s.buffer=noiseBuf;s.loop=true;bp.type='bandpass';bp.frequency.value=700;bp.Q.value=0.6;sg.gain.value=0;s.connect(bp);bp.connect(sg);sg.connect(master);s.start();
    boatSnd={o,lp,og,sg,bp};}
  const B=player.boat,t=actx.currentTime,on=playing()&&B?1:0,T=B&&B.T,sp=B?clamp(Math.abs(B.v)/T.top,0,1):0,motor=B&&T.ride!=='row'?1:0;
  boatSnd.o.frequency.setTargetAtTime((T&&T.ride==='jet'?75:48)+sp*(T&&T.ride==='jet'?150:110),t,0.2);boatSnd.lp.frequency.setTargetAtTime(300+sp*700,t,0.2);
  boatSnd.og.gain.setTargetAtTime(on*motor*(0.05+sp*0.08),t,0.15);
  boatSnd.sg.gain.setTargetAtTime(on*(0.015+(B?clamp(Math.abs(B.v)/12,0,1):0)*0.09),t,0.2);boatSnd.bp.frequency.setTargetAtTime(500+sp*900,t,0.3);}

/* every frame: build the marina when near, boats nobody's in drift to a stop and bob, the foam, the sound */
function updateBoats(dt){const p=player,cx=camera.position.x,cz=camera.position.z;
  if(!MARINA.built){if(Math.hypot(13640-p.x,MARINA.zc-p.z)<900&&Math.hypot(13640-cx,MARINA.zc-cz)<900)buildMarina();else return;}
  if(marinaArt){
    const d=Math.hypot(cx-MARINA.XE,cz-MARINA.zc);
    MARINA.meshes[0].geometry.setDrawRange(0,d<180?Infinity:MARINA.far);
  }
  for(const B of BOATS){
    const d=Math.hypot(B.x-cx,B.z-cz);
    B.g.visible=d<BOAT_SEE;
    if(marinaArt){
      const geo=B.g.children[0].geometry;
      geo.setDrawRange(0,d<72?Infinity:geo.userData.far);
    }
    if(B===p.boat)continue;
    B.t+=dt;const sp=Math.hypot(B.vx,B.vz);if(sp>0.01){B.vx*=Math.exp(-dt*0.6);B.vz*=Math.exp(-dt*0.6);B.v=0;boatMove(B,dt,false);}
    if(!B.g.visible)continue;B.y=SEA_Y+0.025*Math.sin(B.t*1.9)-B.T.draft*0.15;B.pitch=0.02*Math.sin(B.t*1.7);B.roll=0.03*Math.sin(B.t*1.3+1);boatPose(B);}
  foamStep(dt);boatSound();}
// the maps: the marina's walkway and pontoon
function marinaOnMap(g,ox,oz){if(!MARINA.built)return;const M=MARINA;g.fillStyle='#a58a63';
  g.fillRect(bmX(M.XE+ox),bmZ(M.zc-1.5+oz),Math.max(1,bmX(M.x0+ox)-bmX(M.XE+ox)),Math.max(1,bmZ(M.zc+1.5+oz)-bmZ(M.zc-1.5+oz)));
  g.fillRect(bmX(M.XW+ox),bmZ(M.zc-30+oz),Math.max(1,bmX(M.XE+ox)-bmX(M.XW+ox)),Math.max(1,bmZ(M.zc+30+oz)-bmZ(M.zc-30+oz)));
  if(BM.s>0.4)bmLabel(g,'Marina',bmX(M.XE+ox),bmZ(M.zc+oz)-14,12,'700','rgba(20,23,31,.75)');}
function marinaOnMini(mg){if(!MARINA.built)return;const M=MARINA;mg.fillStyle='#a58a63';mg.fillRect(M.XE,M.zc-1.5,M.x0-M.XE,3);mg.fillRect(M.XW,M.zc-30,M.XE-M.XW,60);
  mg.fillStyle='#f4f1ea';for(const B of BOATS)mg.fillRect(B.x-1.5,B.z-1.5,3,3);}
export {MARINA,BOAT_SEE,BOATS,BOAT_T,BOAT_GEO,B_WH,B_DARK,B_GLASS,B_WOOD,B_TEAK,boatModel,makeBoat,boatPose,boatDepth,buildMarina,nearBoat,boatEnter,boatExit,boatSeat,boatStep,boatMove,
  _bcd,boatCamera,boatMode,boatHint,FOAM_N,BFOAM,foamI,boatTold,boatSnd,BOAT_FOAM,foamMesh,_bfm,_bfc,foamStep,boatSound,updateBoats,marinaOnMap,marinaOnMini};

/* ---------- cruises between Pocket City and Port Amber ---------- */
import * as THREE from 'three';
import {AWN,CH,COAST_CZ,COAST_Z,DAY_LEN,FAR_CZ,FAR_Z,HAIRS,PANTS,R0,SHIRTS,SKINS,clamp,hash2,pick,rng,shade,wrapA} from './util.js';
import {camera,scene} from './renderer.js';
import {canvasTex,facadeMat,glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {groundY,solid} from './world.js';
import {SEA_Y,walkway} from './coast.js';
import {STRUCTS,beam,oQuad} from './pier.js';
import {FP_IN,FP_OUT,PP,SHORE_LINES,actx,animPerson,cam,carThud,dayT,downQuad,drawCrowd,fadeSwap,fading,ferryExitMsg,
  fpLook,glassMat,hornVoice,intCeil,leanPose,makeCrowd,makePed,peds,player,ppArm,ppHair,ppHead,ppLeg,ppTorso,seat,
  sitPose,sitStep,standPose,toast,walk} from './index.js';  // (files loaded later: index.js runs every module in order)
// Two cruise ships sail a loop between the two cities on a fixed timetable that follows the game clock: each one
// leaves a city, crosses in SAIL.cross seconds (game minutes), stands at the other city's terminal for SAIL.dwell
// while people get off and on, and comes back. They're half a loop apart, so each city has a sailing every 6 hours
// (00:00, 06:00, 12:00, 18:00) and a ship standing at its terminal for the hour and a half before.
// Each city has a cruise terminal straight out from the street x = TERM_X: a concrete deck over the water (level with
// the walkway, y 0.2) with the terminal hall on it (benches, a ticket desk, a café, a departures board out front)
// and the berth along its sea edge, where the ship ties up with its gangway at the gate. Like the pier, a terminal
// belongs to no block: it's built once, the first time you come near, in world coordinates (in STRUCTS, so you walk
// on it and bump into it). It's laid out in its own frame: u along the berth (the way a docked ship points) and v out
// to sea from the shore line; Port Amber's is the same layout turned round (so the ships' loop closes: southbound
// east of the terminals, northbound west of them).
const SAIL={loop:720,cross:240,dwell:120};
const TERM_X=400,TERM_U=45,BERTH_V=55.5,STAIR_V0=42.6,STAIR_V1=53.6;  // (the boarding stairs run from v STAIR_V0 up to STAIR_V1)  // the terminal's middle, half its width, and its sea edge (v)
const TERMS=[{name:'Pocket City',dest:'Port Amber',x:TERM_X,z0:COAST_Z+12,s:1},  // (from Pocket City's promenade sea wall)
             {name:'Port Amber',dest:'Pocket City',x:TERM_X,z0:FAR_Z,s:-1}];     // (from Port Amber's quay edge)
for(const T of TERMS){Object.assign(T,{raised:[],boxes:[],lamps:[],built:false,meshes:[],board:''});
  T.near=(x,z)=>Math.abs(x-T.x)<TERM_U+6&&(z-T.z0)*T.s>-6&&(z-T.z0)*T.s<BERTH_V+6;STRUCTS.push(T);}
// the shore blocks the Pocket City terminal stands in front of
const termCol=cx=>cx===Math.floor(TERM_X/CH)-1||cx===Math.floor(TERM_X/CH);

/* the timetable */
const sailNow=()=>dayT*DAY_LEN;  // seconds into the day (= game minutes since midnight)
const nextSailing=t=>Math.ceil((t+0.01)/(SAIL.loop/2))*(SAIL.loop/2);  // the next departure from either city
const clockStr=t=>{const m=((Math.floor(t)%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};

/* still people, built into a structure's own meshes (no extra draw calls): standing, sitting (on a seat sh above
   their feet) or leaning on a rail; (x, y, z) is where their feet are, (fx, fz) the way they face (along x or z) */
function bakePerson(gb,x,y,z,fx,fz,pose,r,crew,sh=0.45){
  const cc=Array.isArray(crew)?crew:null;  // (crew: true for a ship's crew, or [shirt, pants, hair] for a uniform)
  const shirt=cc?cc[0]:crew?0xf4f4f0:pick(SHIRTS,r),pants=cc?cc[1]:crew?0x1d2f5a:pick(PANTS,r),skin=pick(SKINS,r),hair=cc&&cc[2]?cc[2]:pick(HAIRS,r);
  // the shared rounded body (js/people.js), built facing -z and then turned to face (fx, fz) as it's copied in
  const B=new GB(),sit=pose==='sit',dy=sit?sh-0.82:0,dz=sit?0.05:0,[hx,hy]=PP.hip,[sx,sy]=PP.sh;
  ppTorso(B,shirt,dy,dz);ppHead(B,skin,dy,dz);ppHair(B,hair,dy,dz);
  for(const s of [-1,1]){
    if(sit)ppLeg(B,s*hx,hy+dy,dz,1.5,-1.5,pants);else ppLeg(B,s*hx,hy,0,0,0,pants);  // (sitting: thighs on the seat, shins down)
    ppArm(B,s*sx,sy+dy,dz,pose==='lean'?0.95:sit?0.3:0,pose==='lean'?0.5:sit?0.85:0.1,shirt,skin);}
  gb.geo({attributes:{position:{array:B.p},normal:{array:B.n},color:{array:B.c}},index:{array:B.i}},x,y,z,Math.atan2(-fx,-fz));}

/* building a terminal */
function buildTerminal(T){
  T.built=true;
  const P=new GB(),B=new GB(),G=new GB(),CL=new GB(),CONC=0xc9c3b6,WHITE=0xf2efe8,DARK=0x3e444c,WOOD=0x8a5a3a;
  const W=(u,v)=>[T.x+T.s*u,T.z0+T.s*v];
  const box=(gb,u,y,v,su,h,sv,col,wall)=>{const [x,z]=W(u,v);gb.box(x,y,z,su,h,sv,col,wall);};
  const rect=(u0,v0,u1,v1)=>{const [a,b]=W(u0,v0),[c,d]=W(u1,v1);return [Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d)];};
  const flat=(u0,v0,u1,v1,y)=>{const [x0,z0,x1,z1]=rect(u0,v0,u1,v1);T.raised.push({x0,z0,x1,z1,y});};
  const solid=(u0,v0,u1,v1,top,bot=0)=>{const [x0,z0,x1,z1]=rect(u0,v0,u1,v1);T.boxes.push([x0,z0,x1,z1,top,bot]);};
  const under=(u0,v0,u1,v1,y,col)=>{const [x0,z0,x1,z1]=rect(u0,v0,u1,v1);downQuad(P,x0,z0,x1,z1,y,col);};
  const light=(u,y,v,reach,str)=>{const [x,z]=W(u,v);T.lamps.push(x,y,z,reach,str);};
  // a solid box from (u0,v0) to (u1,v1)
  const block=(gb,u0,v0,u1,v1,y,h,col,wall)=>{box(gb,(u0+u1)/2,y,(v0+v1)/2,Math.abs(u1-u0),h,Math.abs(v1-v0),col,wall);solid(u0,v0,u1,v1,y+h,y);};
  const rail=(u0,v0,u1,v1)=>{const ax=v0===v1,len=Math.abs(ax?u1-u0:v1-v0),n=Math.max(1,Math.round(len/2)),um=(u0+u1)/2,vm=(v0+v1)/2;
    for(let i=0;i<=n;i++)box(P,u0+(u1-u0)*i/n,0.2,v0+(v1-v0)*i/n,0.1,1.1,0.1,WHITE);
    box(P,um,1.25,vm,ax?len:0.08,0.08,ax?0.08:len,WHITE);box(P,um,0.75,vm,ax?len:0.05,0.05,ax?0.05:len,WHITE);
    solid(Math.min(u0,u1)-0.1,Math.min(v0,v1)-0.1,Math.max(u0,u1)+0.1,Math.max(v0,v1)+0.1,1.4);};
  const lampPost=(u,v)=>{box(P,u,0.2,v,0.22,6,0.22,DARK);box(P,u,6.2,v,0.9,0.14,0.9,DARK);box(G,u,5.95,v,0.62,0.25,0.62,0xfff1c4);solid(u-0.2,v-0.2,u+0.2,v+0.2,6.4);light(u,5.8,v,14,0.6);};

  /* the deck: concrete on piles, level with the walkway; bollards keep cars off it */
  box(P,0,-0.3,BERTH_V/2,TERM_U*2,0.5,BERTH_V,CONC);under(-TERM_U,0,TERM_U,BERTH_V,-0.3,0x8a8478);flat(-TERM_U,0,TERM_U,BERTH_V,0.2);
  box(P,0,-0.3,BERTH_V-0.2,TERM_U*2+0.1,0.6,0.5,0x9c9488);  // its sea edge
  for(let u=-TERM_U+1;u<=TERM_U-1;u+=11)for(const v of [4,16,28,40,52])box(P,u,-4,v,0.7,3.7,0.7,0x8a8478);
  for(let u=-TERM_U+0.75;u<=TERM_U;u+=1.5){box(P,u,0.2,0.6,0.28,0.85,0.28,DARK);solid(u-0.14,0.46,u+0.14,0.74,1.1);}
  rail(-TERM_U,1.2,-TERM_U,BERTH_V);rail(TERM_U,1.2,TERM_U,BERTH_V);
  // the berth: the edge rail, mooring bollards, and the boarding stairs up to a landing level with a ship's deck, with
  // the yellow gate at its sea end (where the ship's gangway door comes) under a blue canopy
  rail(-TERM_U,BERTH_V-0.3,TERM_U,BERTH_V-0.3);
  for(let u=-40;u<=40;u+=16)if(Math.abs(u)>6)box(P,u,0.2,BERTH_V-1.3,0.6,0.55,0.6,0x2a2d33);
  const SY=SHIP_DECK.y,n=Math.round((SY-0.2)/0.19);
  for(let i=0;i<n;i++){const a=STAIR_V0+(STAIR_V1-STAIR_V0)*i/n,b=STAIR_V0+(STAIR_V1-STAIR_V0)*(i+1)/n;box(P,0,0.2,(a+b)/2,3.2,(SY-0.2)*(i+1)/n,b-a,i&1?0xd8d2c4:0xc9c3b6);}
  {const [x0,z0,x1,z1]=rect(-1.6,STAIR_V0,1.6,STAIR_V1);T.raised.push({x0,z0,x1,z1,ax:'z',b:W(0,STAIR_V0)[1],t:W(0,STAIR_V1)[1],y0:0.2,y1:SY,n});}
  box(P,0,0.2,(STAIR_V1+BERTH_V)/2,3.2,SY-0.2,BERTH_V-STAIR_V1,0xc9c3b6);flat(-1.6,STAIR_V1,1.6,BERTH_V,SY);solid(-1.6,STAIR_V1,1.6,BERTH_V,SY-0.4,0);  // the landing (a solid tower)
  for(const s of [-1,1]){const [x0,z0]=W(s*1.65,STAIR_V0),[x1,z1]=W(s*1.65,STAIR_V1);beam(P,[x0,1.15,z0],[x1,SY+1,z1],0.08,WHITE);
    box(P,s*1.65,SY,(STAIR_V1+BERTH_V)/2,0.1,1.1,BERTH_V-STAIR_V1,WHITE);solid(s*1.65-0.1,STAIR_V1,s*1.65+0.1,BERTH_V,SY+1.3,SY-0.2);
    box(P,s*2.1,0.2,STAIR_V1+0.2,0.2,SY+2.6,0.2,DARK);box(P,s*2.1,0.2,BERTH_V-0.3,0.2,SY+2.6,0.2,DARK);}
  box(P,0,SY,BERTH_V-0.15,3.2,1.2,0.12,0xe8b830);solid(-1.6,BERTH_V-0.3,1.6,BERTH_V,SY+1.3,SY-0.2);  // the gate (you board with E)
  box(P,0,SY+2.8,(STAIR_V1+BERTH_V)/2,4.8,0.22,BERTH_V-STAIR_V1+1.2,0x2f5bb8);under(-2.4,STAIR_V1-0.6,2.4,BERTH_V+0.6,SY+2.8,0x24489a);
  box(G,0,SY+2.65,(STAIR_V1+BERTH_V)/2,0.5,0.1,1.2,0xfff1c4);light(0,SY+2.5,(STAIR_V1+BERTH_V)/2,7,0.35);
  for(const u of [-40,-22,22,40])lampPost(u,47);for(const u of [-40,40])lampPost(u,3);

  /* the terminal hall: glass walls with two doorways each side, a roof with three white sails on it */
  const H=9,V0=6,V1=34,U1=32,D=[[-14,-10],[10,14]],GL=0xcfe2ee;
  for(const v of [V0,V1]){let a=-U1;for(const [d0,d1] of D.concat([[U1,U1]])){if(d0>a)block(B,a,v-0.2,d0,v+0.2,0.2,H,GL,'glass');a=d1;}
    for(const [d0,d1] of D){box(B,(d0+d1)/2,3.4,v,d1-d0,H-3.2,0.4,GL,'glass');box(P,(d0+d1)/2,0.2,v,d1-d0,0.02,0.6,0x8f897e);}}
  for(const u of [-U1,U1])block(B,u-0.2,V0,u+0.2,V1,0.2,H,GL,'glass');
  box(P,0,H+0.2,(V0+V1)/2,U1*2+0.6,0.6,V1-V0+0.6,0xe8e4dc);
  // the ceiling faces down but is lit as if it faced up (in the roof's shadow), so it reads as a light, airy ceiling, not a black one
  {const [x0,z0,x1,z1]=rect(-U1,V0,U1,V1),q=[[x0,H+0.2,z0],[x1,H+0.2,z0],[x1,H+0.2,z1],[x0,H+0.2,z1]];CL.quad(q,[0,1,0],0xf4f1ea);under(-U1,V0,U1,V1,H+0.3,0xf4f1ea);}  // (its own mesh, casting no shadow: else it shadows itself in stripes; a hidden face just above it casts the roof's shadow)
  for(const u of [-21,0,21]){const [x,z]=W(u,(V0+V1)/2);P.roof(x,H+0.8,z,16,4,V1-V0-4,WHITE,false,WHITE);}
  // canopies over both sides' doors
  for(const [v,c] of [[V0-3,V0],[V1,V1+3]]){box(P,0,3.6,(v+c)/2,36,0.25,3,0x2f5bb8);under(-18,v,18,c,3.6,0x24489a);}
  // the name over the shore-side doors, in blocky letters, and the departures board below it (js: termBoard)
  box(P,0,7.3,V0-0.3,26,1.7,0.3,0x24272d);
  for(let i=0;i<15;i++){if(i===6)continue;const h=0.8+((i*7)%3)*0.12;box(G,-11.2+i*1.6,8.15-h/2,V0-0.5,1,h,0.08,0xfff6ea);}
  // inside: a lighter floor, rows of benches, the ticket desk, a café counter, plants, ceiling lights
  box(P,0,0.2,(V0+V1)/2,U1*2-0.4,0.02,V1-V0-0.4,0xe4ded2);
  for(const u of [-17,-6,6,17])for(const v of [14,20,26]){const [ax,az]=W(u-3.2,v-0.05),[bx,bz]=W(u+3.2,v-0.05);seat(T,ax,az,bx,bz,0.65,0,-T.s);box(P,u,0.2,v,7,0.45,0.7,0x2f5bb8);box(P,u,0.65,v+0.3,7,0.55,0.12,0x2f5bb8);solid(u-3.5,v-0.4,u+3.5,v+0.4,1.2);}
  block(P,-29.5,11,-27.5,29,0.2,1.1,WOOD);box(G,-27.45,0.4,20,0.06,0.7,17,0x7ad0ff);box(P,-31.5,0.2,20,0.6,4,18,0x2f5bb8);box(G,-31.15,4.6,20,0.1,0.9,8,0xfff1c4);
  block(P,27.5,12,29.5,24,0.2,1.1,0xd8cdb8);box(G,31.15,4.2,18,0.1,0.9,6,0xe8b27a);
  for(const [u,v] of [[-30,8],[30,8],[-30,32],[30,32]]){box(P,u,0.2,v,1,0.8,1,0x8a6a45);box(P,u,1,v,1.4,1.2,1.4,0x4f8f3f);solid(u-0.5,v-0.5,u+0.5,v+0.5,2);}
  for(const u of [-20,0,20])for(const v of [13,27]){box(G,u,H+0.05,v,6,0.1,2,0xffffff);light(u,H-0.5,v,15,0.35);}
  // people: the ticket clerk and a queue at one window (the other, at v 22, is yours), the café's staff and
  // customers, people sitting on the benches or looking out at the berth, a crew member by the gate
  const r=rng(hash2(T.x,Math.round(T.z0))),man=(u,v,fu,fv,pose,crew,sh)=>{const [x,z]=W(u,v);bakePerson(P,x,0.2,z,T.s*fu,T.s*fv,pose,r,crew,sh);};
  for(const v of [14,22])box(G,-27.45,1.4,v,0.06,0.5,2.4,0xfff1c4);
  man(-30.5,14,1,0);man(-30.5,22,1,0);man(-26.4,14,-1,0);man(-25.2,14.2,-1,0);man(-24,13.8,-1,0);
  man(30.6,18,-1,0);man(26.4,15,1,0);man(26.4,20,1,0);
  for(const u of [-17,-6,6,17])for(const v of [14,20,26])for(const d of [-2.4,0,2.4])if(r()<0.35)man(u+d,v-0.05,0,-1,'sit',false,0.45);
  for(const u of [-24,-3,19])man(u+r()*3,32.6,0,1);man(4.6,BERTH_V-2.6,-1,0,'stand',true);

  const pm=new THREE.Mesh(P.build(),propMat),bm=new THREE.Mesh(B.build(),facadeMat),gm=new THREE.Mesh(G.build(),glowMat);
  for(const m of [pm,bm]){m.castShadow=true;m.receiveShadow=true;}
  // the departures board: a canvas that's redrawn when its text changes
  const cv=document.createElement('canvas');cv.width=512;cv.height=256;T.cv=cv;T.tex=canvasTex(cv);
  const bd=new THREE.Mesh(new THREE.PlaneGeometry(6.4,3.2),new THREE.MeshBasicMaterial({map:T.tex}));
  const [bx,bz]=W(0,V0-0.25);bd.position.set(bx,5.55,bz);bd.rotation.y=T.s>0?Math.PI:0;
  const cm=new THREE.Mesh(CL.build(),propMat);cm.receiveShadow=true;
  T.meshes.push(pm,bm,gm,bd,cm);scene.add(pm,bm,gm,bd,cm);
}
// the board's text: where to, when it leaves, and whether the ship is in
function termBoard(T){
  const t=sailNow(),dep=nextSailing(t),docked=dep-t<=SAIL.dwell;
  const lines=['CRUISES TO '+T.dest.toUpperCase(),'Next sailing  '+clockStr(dep),docked?'Now boarding at the gate':'Ship due in  '+clockStr(dep-SAIL.dwell),'Crossing about 4 hours'];
  const key=lines.join('|');if(key===T.board)return;T.board=key;
  const g=T.cv.getContext('2d');g.fillStyle='#14233f';g.fillRect(0,0,512,256);g.fillStyle='#24489a';g.fillRect(0,0,512,62);
  g.font='bold 34px sans-serif';g.textAlign='center';g.fillStyle='#ffd34a';g.fillText(lines[0],256,44);
  g.font='bold 40px sans-serif';g.fillStyle='#ffffff';g.fillText(lines[1],256,122);
  g.font='30px sans-serif';g.fillStyle=docked?'#7dff9a':'#bcd6ff';g.fillText(lines[2],256,180);
  g.font='24px sans-serif';g.fillStyle='#9fb0c8';g.fillText(lines[3],256,232);T.tex.needsUpdate=true;
}
// each frame: build a terminal when you first come near, hide it when you're far, keep its board up to date
function updateTerminals(dt,F){
  for(const T of TERMS){const near=Math.hypot(F.x-T.x,F.z-(T.z0+T.s*28))<900;
    if(!T.built){if(!near)continue;buildTerminal(T);}
    for(const m of T.meshes)m.visible=near;if(near)termBoard(T);
    if(Math.hypot(F.x-T.x,F.z-(T.z0+T.s*28))<300)termLife(T,dt);}
}

/* the shore blocks in front of Pocket City's terminal: a promenade with a gap in the sea wall's railing */
function terminalShore(k){
  const {P}=k,g0=TERM_X-TERM_U-k.ox,g1=TERM_X+TERM_U-k.ox;
  walkway(k,12,-23.4);P.box(0,-2.4,-21.7,80,2.6,0.6,0xb8ae9c);
  for(const [a,b] of [[-40,Math.max(-40,g0)],[Math.min(40,g1),40]]){if(b-a<0.5)continue;const m=(a+b)/2,w=b-a;
    for(let x=a;x<=b;x+=2.5)P.box(x,0.2,-22.2,0.1,1.1,0.1,0xe8e8e8);
    P.box(m,1.25,-22.2,w,0.07,0.07,0xe8e8e8);P.box(m,0.75,-22.2,w,0.05,0.05,0xe8e8e8);solid(k,m,-22.2,w/2,0.2,1.3);}
}

/* ---------- the ships ---------- */
// The two ships, Amber Star and Pocket Pearl, are built once (each its own colour of funnel) as two meshes and a wake.
// Model frame: facing -z like every vehicle (port side -x, where the gangway is), 130 m long, 21 m wide, the main
// deck at SHIP_DECK.y; a promenade goes right round it outside the superstructure (three tiers of cabins, the bridge,
// the funnel, lifeboats overhead, a pool on top), with deck chairs at the bow and stern.
// Where a ship is comes from the clock (shipAt): a crossing follows a path of points every ~2 m (shipPath): out along
// the berth (SHIP_RUN m), a quarter turn of radius SHIP_R out to sea, straight across, and the mirror image in at the
// other end, alongside the berth with the gangway at its gate. Along it the ship speeds up and slows down evenly
// (SHIP_ACC) and cruises at whatever speed makes the crossing take exactly SAIL.cross.
const SHIP_HW=10.5,SHIP_HL=65,SHIP_V=BERTH_V+0.4+SHIP_HW,SHIP_R=180,SHIP_RUN=80,SHIP_ACC=0.35;
const SHIP_DECK={y:6.2};  // the main deck's height (each ship's S.int has its decks, walls and ceilings, in its own frame)
const SHIPS=[{name:'Amber Star',funnel:0xe8892b,off:0},{name:'Pocket Pearl',funnel:0x1aa6a6,off:SAIL.loop/2}];
// the hull's outline seen from above (model frame): square stern, straight sides, a pointed bow
const SHIP_OUT=(()=>{const o=[[SHIP_HW,SHIP_HL]];for(let z=SHIP_HL-3;z>-35;z-=3)o.push([SHIP_HW,z]);
  for(let i=0;i<=12;i++){const t=i/12;o.push([SHIP_HW*Math.pow(Math.cos(t*Math.PI/2),0.75),-35-30*t]);}
  const n=o.length;for(let i=n-2;i>=0;i--)o.push([-o[i][0],o[i][1]]);return o;})();
// The superstructure's three decks, in the ship's frame, with what you walk on (surfs), bump into (boxes) and the
// ceilings that keep the camera in (ceils), in the same shapes as an interior (js/interiors.js), so walking aboard is
// walk() with these as an interior. Deck A (the main deck, y 6.2): a lobby with reception and a grand staircase up,
// the restaurant forward, a café and a gift shop aft, doors to the promenade both sides and at each end. Deck B
// (9.32): a cinema lounge forward, cabins along a corridor (a gallery round the stairwell midships), stairs aft up
// to the sun deck. Deck C (12.44): the open sun deck (pool, funnel, deck chairs) and the glass observation lounge
// under the bridge. Outside walls have real windows (glass on glassMat), so you see the sea from inside.
function shipDecks(P,G,GL,boxes,surfs,ceils,lamps,r,man,funnel){
  const WH=0xf4f4f0,A=SHIP_DECK.y,B=A+3.12,C=B+3.12,PAN=0xe4d8c0,W2=7.5;
  // a wall along z (ax 'z': at x = c) or along x (ax 'x': at z = c), from a0 to a1 on the floor at y, h tall, with
  // doorways [g0, g1] (2.3 m tall); 'win' walls have windows between pillars, others are plain panels
  const bx=(ax,c,m,y,t,h,len,col,gb=P)=>ax==='z'?gb.box(c,y,m,t,h,len,col):gb.box(m,y,c,len,h,t,col);
  const wall=(ax,c,a0,a1,y,h,gaps,win,col=WH)=>{let a=a0;const segs=[];
    for(const [g0,g1] of gaps.concat([[a1,a1]])){if(g0-a>0.01)segs.push([a,g0]);a=g1;}
    for(const [s0,s1] of segs){boxes.push(ax==='z'?[c-0.17,s0,c+0.17,s1,y+h,y-0.1]:[s0,c-0.17,s1,c+0.17,y+h,y-0.1]);
      if(!win){bx(ax,c,(s0+s1)/2,y,0.3,2.3,s1-s0,col);continue;}
      bx(ax,c,(s0+s1)/2,y,0.3,0.9,s1-s0,col);const n=Math.max(1,Math.round((s1-s0)/2.6));
      for(let i=0;i<=n;i++)bx(ax,c,s0+(s1-s0)*i/n,y+0.9,0.34,1.4,0.5,col);
      for(let i=0;i<n;i++)bx(ax,c,s0+(s1-s0)*(i+0.5)/n,y+0.9,0.06,1.4,(s1-s0)/n,0,GL);}
    bx(ax,c,(a0+a1)/2,y+2.3,0.3,h-2.3,a1-a0,col);};
  // a floor slab (top at y) over a rectangle, a ceiling (glowing panels at night) under it, and what you walk on
  const slab=(x0,z0,x1,z1,y,col,walk=true)=>{P.box((x0+x1)/2,y-0.12,(z0+z1)/2,x1-x0,0.12,z1-z0,col);if(walk)surfs.push({x0,z0,x1,z1,y});};
  const ceil=(x0,z0,x1,z1,y)=>{downQuad(G,x0,z0,x1,z1,y,0xd8d2c4);ceils.push([x0,z0,x1,z1,y]);};
  const carpet=(x0,z0,x1,z1,y,col)=>P.box((x0+x1)/2,y,(z0+z1)/2,x1-x0,0.02,z1-z0,col);
  const solid=(x,y,z,sx,h,sz,col)=>{P.box(x,y,z,sx,h,sz,col);boxes.push([x-sx/2,z-sz/2,x+sx/2,z+sz/2,y+h,y]);};
  const stairs=(x0,x1,zb,zt,y0,y1,col)=>{const n=Math.round((y1-y0)/0.19);
    for(let i=0;i<n;i++){const t0=zb+(zt-zb)*i/n,t1=zb+(zt-zb)*(i+1)/n;P.box((x0+x1)/2,y0,(t0+t1)/2,x1-x0,(y1-y0)*(i+1)/n,Math.abs(t1-t0),i&1?col:shade(col,0.92));}
    surfs.push({x0,z0:Math.min(zb,zt),x1,z1:Math.max(zb,zt),ax:'z',b:zb,t:zt,y0,y1,n});};
  const rail=(x0,z0,x1,z1,y)=>{const sx=Math.max(0.08,Math.abs(x1-x0)),sz=Math.max(0.08,Math.abs(z1-z0));P.box((x0+x1)/2,y,(z0+z1)/2,sx,1,sz,0xd8d2c4);P.box((x0+x1)/2,y+1,(z0+z1)/2,sx+0.06,0.07,sz+0.06,0x8a5a3a);
    boxes.push([Math.min(x0,x1)-0.05,Math.min(z0,z1)-0.05,Math.max(x0,x1)+0.05,Math.max(z0,z1)+0.05,y+1.2,y-0.1]);};
  const light=(x,y,z)=>{G.box(x,y-0.05,z,0.9,0.05,0.9,0xffffff);lamps.push([x,y-0.1,z,9,0.35]);};
  const table=(x,y,z,w,d,col=0xf4f1ea)=>solid(x,y,z,w,0.75,d,col);

  /* deck A */
  wall('z',-W2,-35,50,A,3,[[-2,1]],true);wall('z',W2,-35,50,A,3,[[-2,1]],true);
  wall('x',-35,-W2,W2,A,3,[[-1.5,1.5]],true);wall('x',50,-W2,W2,A,3,[[-1.5,1.5]],true);
  for(const z of [-6,12,32])wall('x',z,-W2,W2,A,3,[[-1.5,1.5]],false,PAN);
  for(const [z0,z1] of [[-35,1],[11,50]])ceil(-W2,z0,W2,z1,B-0.12);ceil(-W2,1,-1.6,11,B-0.12);ceil(1.6,1,W2,11,B-0.12);
  // the restaurant: tables with diners, a waiter
  carpet(-W2,-35,W2,-6,A,0x8a3a3a);
  for(const x of [-4.4,4.4])for(const z of [-31,-26,-21,-16,-11]){table(x,A,z,1.4,1.4);
    for(const s of [-1,1]){P.box(x+s*1.05,A,z,0.5,0.45,0.5,0x6b4a2f);P.box(x+s*1.3,A+0.45,z,0.08,0.6,0.5,0x6b4a2f);}}
  man(2,A,-18.5,0,1,'stand',true);for(const z of [-28,-14])light(0,B-0.12,z);
  // the lobby: the grand staircase up to deck B, reception, plants
  carpet(-W2,-6,W2,12,A,0x2f4f7f);stairs(-1.6,1.6,11,1,A,B,0xe8e0d0);
  solid(5.8,A,4.5,1.2,1.1,5,0x8a5a3a);man(6.9,A,4.5,-1,0,'stand',true);G.box(7.3,A+1.6,4.5,0.06,0.6,3,0xfff1c4);
  for(const [x,z] of [[-6.6,-5],[6.6,-5],[-6.6,11],[6.6,11]]){solid(x,A,z,0.7,0.6,0.7,0x8a6a45);P.box(x,A+0.6,z,1,1,1,0x4f8f3f);}
  light(-4,B-0.12,4);light(4,B-0.12,-2);
  // the café: a counter and tables
  carpet(-W2,12,W2,32,A,0x6b4a2f);solid(-6,A,21,1.2,1.1,10,0xd8cdb8);man(-7,A,19,1,0,'stand',true);G.box(-7.3,A+1.6,21,0.06,0.7,4,0xe8b27a);
  for(const x of [1,4.6])for(const z of [15,20,25,29]){table(x,A,z,1,1);for(const s of [-1,1])P.box(x+s*0.95,A,z,0.45,0.45,0.45,0x6b4a2f);}
  light(0,B-0.12,17);light(0,B-0.12,27);
  // the gift shop: shelves of colourful things, a counter and its clerk
  carpet(-W2,32,W2,50,A,0x3f6f5a);
  for(const s of [-1,1]){solid(s*6.8,A,41,0.9,1.8,14,0xd8cdb8);for(let z=35;z<=47;z+=1.2)for(const y of [0.5,1.1])P.box(s*6.3,A+y,z,0.2,0.35,0.6,pick(AWN.concat(SHIRTS),r));}
  solid(3.6,A,46.5,3,1,1,0x8a5a3a);man(3.6,A,47.6,0,-1,'stand',true);light(0,B-0.12,41);

  /* deck B */
  for(const [x0,z0,x1,z1] of [[-W2,-35,W2,1],[-W2,11,W2,50],[-W2,1,-1.6,11],[1.6,1,W2,11]])slab(x0,z0,x1,z1,B,0xd8d2c4,false);
  for(const [x0,z0,x1,z1] of [[-W2,-33,W2,1],[-W2,11,W2,47],[-W2,1,-1.6,11],[1.6,1,W2,11]])surfs.push({x0,z0,x1,z1,y:B});
  wall('z',-W2,-33,47,B,3,[],true);wall('z',W2,-33,47,B,3,[],true);wall('x',-33,-W2,W2,B,3,[],true);wall('x',47,-W2,W2,B,3,[],true);
  for(const [z0,z1] of [[-33,35],[45,47]])ceil(-W2,z0,W2,z1,C-0.12);ceil(-W2,35,3,45,C-0.12);ceil(5.4,35,W2,45,C-0.12);
  rail(-1.75,1,-1.75,11,B);rail(1.75,1,1.75,11,B);rail(-1.6,11.05,1.6,11.05,B);  // round the stairwell
  // the cinema lounge: a screen and rows of seats
  wall('x',-14,-W2,W2,B,3,[[-1.5,1.5]],false,PAN);carpet(-W2,-33,W2,-14,B,0x3a2f5a);G.box(0,B+0.7,-32.7,9,2.2,0.08,0x9fd0ff);
  for(const z of [-28,-25,-22,-19]){for(const s of [-1,1]){const x0=s*1,x1=s*6.6;P.box((x0+x1)/2,B,z,Math.abs(x1-x0),0.45,0.8,0x8a3a3a);P.box((x0+x1)/2,B+0.45,z+0.35,Math.abs(x1-x0),0.55,0.12,0x8a3a3a);
    boxes.push([Math.min(x0,x1),z-0.45,Math.max(x0,x1),z+0.45,B+1,B-0.1]);}}
  light(0,C-0.12,-24);
  // cabins either side of the corridor (forward and aft of the gallery round the stairwell), each with its door open
  carpet(-2.2,-14,2.2,-1,B,0x7a2f3f);carpet(-2.2,13,2.2,33,B,0x7a2f3f);
  for(const [x0,z0,x1,z1] of [[-W2,-1,W2,1],[-W2,11,W2,13],[-W2,1,-1.6,11],[1.6,1,W2,11]])carpet(x0,z0,x1,z1,B,0x7a2f3f);  // (not over the stairwell)
  const cabins=(z0,z1,n)=>{for(const s of [-1,1]){const L=(z1-z0)/n,gaps=[];
    for(let i=0;i<n;i++){const za=z0+i*L,zm=za+L/2;gaps.push([zm-0.6,zm+0.6]);if(i)wall('x',za,s>0?2.2:-W2,s>0?W2:-2.2,B,3,[],false,PAN);
      carpet(s>0?2.3:-W2,za,s>0?W2:-2.3,za+L,B+0.01,0x5a7f9a);solid(s*5.9,B,zm,2.6,0.55,2.2,0xf4f1ea);P.box(s*7.05,B+0.55,zm,0.5,0.3,1.8,0xffffff);
      solid(s*3,B,za+0.5,0.8,0.7,0.6,0x8a5a3a);lamps.push([s*4.8,C-0.3,zm,6,0.25]);G.box(s*4.8,C-0.17,zm,0.6,0.05,0.6,0xffffff);}
    wall('z',s*2.2,z0,z1,B,3,gaps,false,PAN);}};
  cabins(-14,-1,3);cabins(13,33,5);
  for(const s of [-1,1]){wall('x',-1,s>0?2.2:-W2,s>0?W2:-2.2,B,3,[],false,PAN);wall('x',13,s>0?2.2:-W2,s>0?W2:-2.2,B,3,[],false,PAN);}
  light(-4.5,C-0.12,6);light(4.5,C-0.12,6);light(0,C-0.12,-8);light(0,C-0.12,24);
  // aft: the stair hall, up to the sun deck
  wall('x',33,-W2,W2,B,3,[[-1.5,1.5]],false,PAN);carpet(-W2,33,W2,47,B,0x7a2f3f);stairs(3,5.4,35,45,B,C,0xe8e0d0);
  rail(2.9,35,2.9,45,B);light(-2,C-0.12,40);

  /* deck C: the sun deck and the observation lounge */
  for(const [x0,z0,x1,z1] of [[-W2,-33,W2,35],[-W2,45,W2,47],[-W2,35,3,45],[5.4,35,W2,45]])slab(x0,z0,x1,z1,C,0xc9b08a,false);
  for(const [x0,z0,x1,z1] of [[-6.5,-31,6.5,0],[-W2,0,W2,35],[-W2,45,W2,47],[-W2,35,3,45],[5.4,35,W2,45]])surfs.push({x0,z0,x1,z1,y:C});
  for(const s of [-1,1]){rail(s*7.35,0,s*7.35,47,C);rail(s*6.5,-0.05,s*7.5,-0.05,C);}rail(-W2,46.9,W2,46.9,C);
  rail(2.85,35,2.85,45,C);rail(5.55,35,5.55,45,C);rail(3,34.95,5.4,34.95,C);  // round the top of the stairs
  solid(0,C,13,8,0.5,10,0xe8e4dc);P.box(0,C+0.5,13,7.4,0.03,9.4,0x3fa3d9);  // the pool
  solid(0,C,24,6,10.6,9,funnel);P.box(0,C+10.6,24,6.1,1.2,9.1,0x222222);  // the funnel
  for(const [x,z] of [[-5.8,2.5],[5.8,2.5],[-5.8,5],[5.8,5],[-5.8,30],[5.8,30],[-5.8,33],[-5.8,36],[-5.8,39],[-5.8,42]]){
    P.box(x,C,z,1,0.35,1.8,0xf4f1ea);P.box(x+(x<0?-0.4:0.4),C+0.35,z,0.15,0.6,1.8,0xf4f1ea);boxes.push([x-0.5,z-0.9,x+0.5,z+0.9,C+0.8,C-0.1]);
    }
  lamps.push([0,C+4,10,14,0.4],[0,C+4,40,14,0.4]);
  wall('z',-6.5,-31,0,C,3,[],true);wall('z',6.5,-31,0,C,3,[],true);wall('x',-31,-6.5,6.5,C,3,[],true);wall('x',0,-6.5,6.5,C,3,[[-1.5,1.5]],true);
  carpet(-6.5,-31,6.5,0,C,0x2f4f7f);ceil(-6.5,-31,6.5,0,C+3);P.box(0,C+3,-15.5,13.4,0.12,31.4,0xdcdad4);
  solid(0,C,-29.3,8,1.1,1.2,0x8a5a3a);man(0,C,-30.3,0,1,'stand',true);  // the bar, under the bridge
  for(const [x,z] of [[-3.8,-23],[3.8,-23],[-3.8,-15],[3.8,-15],[-3.8,-7],[3.8,-7]]){table(x,C,z,1.2,1.2,0x8a5a3a);
    for(const s of [-1,1])solid(x+s*1.3,C,z,0.8,0.45,1.4,0x2f6f9e);}
  light(0,C+3,-24);light(0,C+3,-10);
}
function buildShipModel(funnel,seed){
  const P=new GB(),G=new GB(),GL=new GB(),boxes=[],surfs=[{x0:-SHIP_HW-0.2,z0:-SHIP_HL-1,x1:SHIP_HW+0.2,z1:SHIP_HL+1,y:SHIP_DECK.y}],ceils=[],WHITE=0xf4f4f0,NAVY=0x1d2f5a,DY=SHIP_DECK.y,O=SHIP_OUT,n=O.length;
  const lamps=[];
  // the hull: sides in bands (navy below, a red stripe, white above) and the wooden deck on top
  for(const [y0,y1,col] of [[-3.5,1.6,NAVY],[1.6,2.2,0xc0392b],[2.2,DY,WHITE]])
    for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n],nx=b[1]-a[1],nz=a[0]-b[0];oQuad(P,[[a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]]],[nx,0,nz].map(v=>v*(nx*(a[0]+b[0])+nz*(a[1]+b[1])>=0?1:-1)),col);}
  for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n];oQuad(P,[[0,DY,0],[a[0],DY,a[1]],[b[0],DY,b[1]],[b[0],DY,b[1]]],[0,1,0],0xb08a62);}
  for(let z=-30;z<=60;z+=3)for(const s of [-1,1])G.box(s*(SHIP_HW+0.02),3.5,z,0.06,0.7,0.7,0x9fb8d0);  // portholes
  // the rail round the deck edge (you go ashore through the yellow gangway gate in it with E), and what stops you at it
  for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n],ia=[a[0]*0.985,a[1]*0.995],ib=[b[0]*0.985,b[1]*0.995];
    const rc=a[0]<0&&b[0]<0&&Math.abs(a[1]+b[1])/2<4?0xe8b830:WHITE;  // (yellow at the gangway, midships on the port side)
    beam(P,[ia[0],DY+1.1,ia[1]],[ib[0],DY+1.1,ib[1]],0.09,rc);beam(P,[ia[0],DY+0.6,ia[1]],[ib[0],DY+0.6,ib[1]],0.06,rc);P.box(ia[0],DY,ia[1],0.1,1.15,0.1,rc);
    boxes.push([Math.min(ia[0],ib[0])-0.3,Math.min(ia[1],ib[1])-0.3,Math.max(ia[0],ib[0])+0.3,Math.max(ia[1],ib[1])+0.3,DY+2,DY-1]);}
  const r=rng(seed),man=(x,y,z,fx,fz,pose,crew,sh)=>bakePerson(P,x,y,z,fx,fz,pose,r,crew,sh);
  // the superstructure, hollow so you can go in: three decks you walk through (see shipDecks)
  const TOP=DY+9.36;shipDecks(P,G,GL,boxes,surfs,ceils,lamps,r,man,funnel);
  P.box(0,TOP,-30,21,3,6,WHITE);downQuad(P,-10.5,-33,10.5,-27,TOP,0xdcdad4);for(let x=-9.5;x<=9.5;x+=1.9)G.box(x,TOP+1.2,-33.02,1.5,1.2,0.06,0x9fb8d0);  // the bridge, with its wings
  G.box(-10.52,TOP+1.5,-30,0.06,0.6,0.6,0xff3030);G.box(10.52,TOP+1.5,-30,0.06,0.6,0.6,0x30ff60);  // port (red) and starboard (green) lights
  P.box(0,DY,-52,0.5,12,0.5,0xdcdad4);G.box(0,DY+12,-52,0.5,0.5,0.5,0xffffff);  // a mast at the bow, with its light
  // lifeboats hanging over the walkways (above your head)
  for(const z of [-22,-10,2,14,26,38])for(const s of [-1,1]){P.box(s*8.6,DY+3.6,z,2,1.5,6.5,0xf08020);downQuad(P,s*8.6-1,z-3.25,s*8.6+1,z+3.25,DY+3.6,0xc8661a);P.box(s*8.6,DY+5.1,z,2.1,0.25,6.6,0xf4f4f0);
    for(const d of [-2.5,2.5])P.box(s*7.9,DY+3.1,z+d,0.15,2.6,0.15,0x8a8f99);}
  // the bow: winches and a bench or two; the stern: rows of deck chairs (solid)
  for(const s of [-1,1]){P.box(s*3,DY,-56,2,1,2.4,0x3e444c);boxes.push([s*3-1,-57.2,s*3+1,-54.8,DY+1.2,DY-1]);}
  for(const s of [-1,1])for(const z of [-44,-40]){P.box(s*5,DY,z,0.7,0.5,2.4,0x8a5a3a);boxes.push([s*5-0.35,z-1.2,s*5+0.35,z+1.2,DY+0.6,DY-1]);}
  for(const x of [-7,-4,-1,2,5])for(const z of [55,59]){P.box(x+0.5,DY,z,1,0.35,1.8,0xf4f1ea);P.box(x+0.5,DY+0.35,z+0.8,1,0.6,0.15,0xf4f1ea);boxes.push([x,z-0.9,x+1,z+0.9,DY+0.8,DY-1]);}
  // deck lamps (lit at night through the night-light slots, moved with the ship)
  for(const z of [-45,-20,10,40,58])lamps.push([0,DY+5,z]);for(const z of [-15,15,45])for(const s of [-1,1])lamps.push([s*9,DY+2.8,z]);
  for(const l of lamps)if(l.length===3)G.box(l[0],l[1],l[2],0.5,0.15,0.5,0xfff1c4);  // (the deck lamps' heads; indoor lights have their own fittings)
  // the crew on the bridge (passengers are real people who move: see 'passengers aboard')
  man(0,TOP,-31.6,0,-1,'stand',true);man(4,TOP,-31.6,0,-1,'stand',true);
  return {P,G,GL,boxes,surfs,ceils,lamps};
}
// the foam behind a moving ship: a white streak that fades out away from the stern
function wakeTex(){const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
  for(let y=0;y<256;y++){const a=0.85*Math.pow(1-y/256,1.6);for(let x=0;x<64;x++){const w=Math.abs(x-31.5)/32,edge=Math.max(0,1-Math.abs(w-(0.35+0.6*y/256))*4);
    g.fillStyle=`rgba(255,255,255,${(a*(0.35+0.65*edge)*(0.75+0.25*Math.random())).toFixed(3)})`;g.fillRect(x,y,1,1);}}
  return canvasTex(c);}
// a crossing from terminal A to terminal B: points [x, z, heading] about every 2 m, and the distance to each
function shipPath(A,B){
  const pts=[],W=(T,u,v)=>[T.x+T.s*u,T.z0+T.s*v],add=(T,u,v,du,dv)=>{const [x,z]=W(T,u,v);pts.push([x,z,Math.atan2(-T.s*du,-T.s*dv)]);};
  const V=SHIP_V,R=SHIP_R,U=SHIP_RUN,st=2/R;
  for(let u=0;u<U;u+=2)add(A,u,V,1,0);
  for(let a=0;a<Math.PI/2;a+=st)add(A,U+R*Math.sin(a),V+R*(1-Math.cos(a)),Math.cos(a),Math.sin(a));
  const [x0,z0]=W(A,U+R,V+R),[x1,z1]=W(B,-U-R,V+R),L=Math.hypot(x1-x0,z1-z0),h=Math.atan2(-(x1-x0),-(z1-z0));
  for(let d=0;d<L;d+=2)pts.push([x0+(x1-x0)*d/L,z0+(z1-z0)*d/L,h]);
  for(let b=0;b<Math.PI/2;b+=st)add(B,-U-R*Math.cos(b),V+R*(1-Math.sin(b)),Math.sin(b),-Math.cos(b));
  for(let u=-U;u<=0.001;u+=2)add(B,u,V,1,0);
  const s=[0];for(let i=1;i<pts.length;i++)s.push(s[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const len=s[s.length-1],C=SAIL.cross,a=SHIP_ACC,disc=C*C-4*len/a,vmax=disc>0?(C-Math.sqrt(disc))*a/2:len/C*1.2;
  return {pts,s,len,vmax,ta:vmax/a};
}
const SHIP_PATHS=[shipPath(TERMS[0],TERMS[1]),shipPath(TERMS[1],TERMS[0])];
// where along a crossing (metres) t seconds after leaving, and how fast
function shipPathAt(P,t,out){
  const C=SAIL.cross,a=SHIP_ACC,vm=P.vmax,ta=P.ta;
  let d,v;if(t<ta){d=0.5*a*t*t;v=a*t;}else if(t<C-ta){d=0.5*a*ta*ta+vm*(t-ta);v=vm;}else{const r=C-t;d=P.len-0.5*a*r*r;v=a*r;}
  d=clamp(d,0,P.len);let lo=0,hi=P.s.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(P.s[m]<=d)lo=m;else hi=m;}
  const f=(d-P.s[lo])/Math.max(1e-6,P.s[hi]-P.s[lo]),A=P.pts[lo],B=P.pts[hi];
  out.x=A[0]+(B[0]-A[0])*f;out.z=A[1]+(B[1]-A[1])*f;out.h=A[2]+wrapA(B[2]-A[2])*f;out.v=v;return out;}
// where ship i is now: position, heading, speed, the terminal it's standing at (or null at sea), seconds to departure
function shipAt(S,out){
  const ph=((sailNow()-S.off)%SAIL.loop+SAIL.loop)%SAIL.loop,C=SAIL.cross,half=SAIL.loop/2;
  const leg=ph<half?0:1,t=ph-leg*half;  // leg 0: Pocket City to Port Amber, 1: back
  if(t<C){shipPathAt(SHIP_PATHS[leg],t,out);out.dock=null;out.to=TERMS[1-leg];out.arrive=sailNow()+C-t;}
  else{shipPathAt(SHIP_PATHS[leg],C,out);out.v=0;out.dock=TERMS[1-leg];out.depart=sailNow()+half-t;out.to=TERMS[leg];}
  return out;}

function buildShips(){
  const tex=wakeTex();
  for(const S of SHIPS){const m=buildShipModel(S.funnel,hash2(S.name.length,S.off));
    const g=new THREE.Group(),pm=new THREE.Mesh(m.P.build(),propMat),gm=new THREE.Mesh(m.G.build(),glowMat),glm=new THREE.Mesh(m.GL.build(),glassMat);pm.castShadow=true;pm.receiveShadow=true;
    const wm=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:0}),wake=new THREE.Mesh(new THREE.PlaneGeometry(30,150),wm);
    wake.rotation.x=-Math.PI/2;wake.position.set(0,SEA_Y+0.04,SHIP_HL+70);
    g.add(pm,gm,glm,wake);scene.add(g);
    Object.assign(S,{g,wake,pax:[],paxKey:null,int:{surfs:m.surfs,boxes:m.boxes,ceils:m.ceils,ceil:1e9},lampsLocal:m.lamps,x:0,z:0,h:0,v:0,dock:null,raised:[],boxes:[],lamps:[],built:true,near:()=>false,wasDock:null});
    STRUCTS.push(S);}  // (only for its night lights)
}
// a ship's horn: two long, deep blasts, heard a long way off
function shipHorn(S){
  if(!actx)return;const d=Math.hypot(S.x-camera.position.x,S.z-camera.position.z),vol=0.16*Math.pow(clamp(1-d/1400,0,1),1.5);if(vol<0.004)return;
  const v=hornVoice(0.3),t=actx.currentTime;
  for(const [t0,len] of [[0,1.6],[2.2,1.6]]){v.g.gain.setValueAtTime(0,t+t0);v.g.gain.linearRampToValueAtTime(vol,t+t0+0.12);v.g.gain.setValueAtTime(vol,t+t0+len);v.g.gain.linearRampToValueAtTime(0,t+t0+len+0.3);}
  v.os.forEach(o=>o.stop(t+4.2));}
const _sh={};
function updateShips(dt){
  if(!SHIPS[0].g)buildShips();
  const cx=camera.position.x,cz=camera.position.z;
  for(const S of SHIPS){shipAt(S,_sh);
    if(S.wasDock&&!_sh.dock)shipHorn(S);  // casting off
    Object.assign(S,{x:_sh.x,z:_sh.z,h:_sh.h,v:_sh.v,dock:_sh.dock,depart:_sh.depart,arrive:_sh.arrive,to:_sh.to});ticketRules(S);S.wasDock=_sh.dock;
    S.g.position.set(S.x,0,S.z);S.g.rotation.y=S.h;S.g.visible=Math.hypot(S.x-cx,S.z-cz)<1600;
    S.wake.material.opacity=clamp(S.v/12,0,1)*0.8;S.wake.visible=S.v>0.3;
    const c=Math.cos(S.h),s=Math.sin(S.h);S.lamps.length=0;
    if(S.g.visible)for(const [x,y,z,rc,st] of S.lampsLocal)S.lamps.push(S.x+x*c+z*s,y,S.z-x*s+z*c,rc||12,st||0.45);}
}
// the world position of a point in a ship's frame
const shipToWorld=(S,lx,lz)=>[S.x+lx*Math.cos(S.h)+lz*Math.sin(S.h),S.z-lx*Math.sin(S.h)+lz*Math.cos(S.h)];

/* ---- going aboard ---- */
// a ship standing at the terminal you're at, with you by its gate
// (at the gate on top of the boarding stairs, or at the foot of the stairs)
function boardableShip(){
  if(player.car||player.inside||player.deck||player.ship)return null;
  for(const S of SHIPS){if(!S.dock)continue;const T=S.dock,[tx,tz]=termPt(T,0,BERTH_V-1),[bx,bz]=termPt(T,0,STAIR_V0-1);
    if(player.y>5&&Math.hypot(player.x-tx,player.z-tz)<2.5||player.y<1.5&&Math.hypot(player.x-bx,player.z-bz)<2.5)return S;}
  return null;}
function boardShip(S){
  fadeSwap(()=>{const p=player;p.ship={S,lx:-SHIP_HW+2,lz:0,ly:SHIP_DECK.y,lh:-Math.PI/2,lastH:S.h,view:'in'};p.vy=0;
    const [x,z]=shipToWorld(S,p.ship.lx,p.ship.lz);p.x=x;p.z=z;p.y=SHIP_DECK.y;cam.yaw=S.h-Math.PI/2;cam.pitch=0.15;
    carThud(0.05);toast('Welcome aboard the '+S.name+' · sails for '+S.to.name+' at '+clockStr(S.depart)+' · V: see the whole ship');});}
const nearGangway=()=>player.ship&&!player.ship.S.ferry&&Math.abs(player.ship.ly-SHIP_DECK.y)<0.5&&Math.hypot(player.ship.lx+SHIP_HW-1,player.ship.lz)<4;
function shipExit(){
  const P=player.ship,S=P.S;
  if(S.ferry){ferryExitMsg(S);return;}  // (a ferry: walk ashore through its gate, js/ferry.js)
  if(!S.dock){toast('The '+S.name+' is at sea: it docks at '+clockStr(S.arrive));return;}
  if(!nearGangway()){toast('Go ashore at the gangway: the yellow gate, port side, in the middle of the ship');return;}
  goAshore(S,'Welcome to '+S.dock.name);}
// off the ship onto the landing at the top of the terminal's boarding stairs, facing the shore
function goAshore(S,msg){
  const T=S.dock;fadeSwap(()=>{const p=player;p.ship=null;[p.x,p.z]=termPt(T,0,BERTH_V-1.4);p.y=SHIP_DECK.y;p.vy=0;p.h=Math.atan2(0,T.s);cam.yaw=p.h;
    p.man.g.position.set(p.x,p.y,p.z);p.man.g.rotation.y=p.h;p.man.g.visible=true;toast(msg);});}
// a ticket is good for one crossing: it's used up when you arrive. Still aboard without a new one when the ship's
// about to sail back, the crew see you ashore
function ticketRules(S){
  if(!player.ship||player.ship.S!==S)return;
  if(S.dock&&!S.wasDock){player.ticket=null;toast('Arrived in '+S.dock.name+'. All passengers ashore, please: this ship sails back at '+clockStr(S.depart));}
  if(S.dock&&S.depart-sailNow()<15&&!validTicket(S)&&!fading)goAshore(S,'The crew saw you ashore: you need a new ticket to sail again');}
// walking aboard: you keep your place in the ship's own frame; each frame walk() runs in that frame as if you were
// indoors (the ship's S.int: its decks, stairs, walls and ceilings), then you're put back in the world where the ship now is
function shipStep(dt,inp){
  const P=player.ship,S=P.S,p=player;cam.yaw+=wrapA(S.h-P.lastH);P.lastH=S.h;  // (your view turns with the ship)
  const yaw=cam.yaw;p.x=P.lx;p.z=P.lz;p.y=P.ly;p.h=P.lh;p.inside=S.int;cam.yaw=yaw-S.h;
  if(p.sit)sitStep(dt,P.view==='in'?inp:{x:0,y:0});else walk(dt,P.view==='in'?inp:{x:0,y:0});  // (sitting on one of its seats: js/seats.js)
  P.lx=p.x;P.lz=p.z;P.ly=p.y;P.lh=p.h;p.inside=null;cam.yaw=yaw;
  const [x,z]=shipToWorld(S,P.lx,P.lz),st=p.sit&&p.sit.ship;p.x=x;p.z=z;p.h=P.lh+S.h;p.man.g.position.set(x,p.y+(st?st.top-0.74:0),z);p.man.g.rotation.y=p.h;}
const toggleShipView=()=>{const P=player.ship;P.view=P.view==='in'?'out':'in';};
// aboard: the usual camera behind you (kept out of the cabins), or (V) a wide view circling the whole ship
const _scv=new THREE.Vector3();
function shipCamera(dt){
  const P=player.ship,S=P.S,p=player,pit=clamp(cam.pitch,-0.2,1.2);
  if(P.view==='out'){const d=S.viewD||150;camera.position.set(S.x+Math.sin(cam.yaw)*Math.cos(pit)*d,6+Math.max(0.15,pit)*d*0.6,S.z+Math.cos(cam.yaw)*Math.cos(pit)*d);camera.lookAt(S.x,S.viewY||8,S.z);p.man.g.visible=true;return;}
  // behind you, pulled in where a wall's in the way and kept under the ceiling (closer indoors)
  const ty=p.y+1.7,dx=Math.sin(cam.yaw)*Math.cos(pit),dy=Math.sin(pit),dz=Math.cos(cam.yaw)*Math.cos(pit),c=Math.cos(S.h),s=Math.sin(S.h);
  const loc=(wx,wz)=>[(wx-S.x)*c-(wz-S.z)*s,(wx-S.x)*s+(wz-S.z)*c],indoor=intCeil(S.int,P.lx,P.lz,p.y)<p.y+5,dist=indoor?3.6:5.5;let d=dist;
  for(let k=0.4;k<=dist;k+=0.2){const [lx,lz]=loc(p.x+dx*k,p.z+dz*k),y=ty+dy*k;
    if(S.int.boxes.some(b=>y<b[4]+0.2&&y>b[5]-0.2&&lx>b[0]-0.25&&lx<b[2]+0.25&&lz>b[1]-0.25&&lz<b[3]+0.25)||y>intCeil(S.int,lx,lz,p.y)-0.3){d=Math.max(0.3,k-0.3);break;}}
  cam.fp=cam.fp?d<FP_OUT:d<FP_IN;if(cam.fp&&!p.sit){fpLook(p.x,p.y,p.z,true);return;}  // (a tight spot: first person, js/camera.js)
  camera.position.set(p.x+dx*d,Math.max(p.y+0.4,ty+dy*d),p.z+dz*d);camera.lookAt(_scv.set(p.x,ty,p.z));p.man.g.visible=true;}

/* ---- tickets ---- */
// the free window at the ticket desk (v 22): E there buys a ticket for the next sailing from this terminal. The
// yellow gate only lets you aboard with a ticket for the ship standing there; it's used up when you go ashore
const tickWin=T=>[T.x+T.s*-26.6,T.z0+T.s*22];
function nearTicketDesk(){
  if(player.car||player.ship||player.inside||player.deck||player.y>1)return null;
  for(const T of TERMS){if(!T.built)continue;const [x,z]=tickWin(T);if(Math.hypot(player.x-x,player.z-z)<1.8)return T;}
  return null;}
const sameSail=(a,b)=>Math.abs(((a-b)%1440+2160)%1440-720)<1;  // (two times of day, allowing for midnight)
const validTicket=S=>!!player.ticket&&player.ticket.from===S.dock.name&&sameSail(player.ticket.sail,S.depart);
function buyTicket(T){
  const dep=nextSailing(sailNow())%1440,tk=player.ticket;
  if(tk&&tk.from===T.name&&sameSail(tk.sail,dep)){toast('You already have a ticket for the '+clockStr(dep)+' sailing to '+T.dest);return;}
  player.ticket={from:T.name,to:T.dest,sail:dep};carThud(0.03);
  const S=SHIPS.find(s=>s.dock===T);
  toast('One ticket to '+T.dest+', the '+clockStr(dep)+' sailing · '+(S?'the '+S.name+' is boarding now at the yellow gate':'the ship comes in at '+clockStr(dep-SAIL.dwell)));}
function noTicket(S){const tk=player.ticket;
  toast(tk&&tk.from===S.dock.name?'Your ticket was for the '+clockStr(tk.sail)+' sailing, which has gone. Buy a new one at the ticket desk inside':'You need a ticket: buy one at the ticket desk inside the terminal');}

/* ---- passengers walking through the terminals ---- */
// When a ship comes in, its passengers walk off through the gate, through the hall and out onto the walkway or
// quay, where they become ordinary shore walkers; while it's in, people walking past sometimes go in and board.
// They're the crowd's people (js/people.js) with p.tw = {pts, i, x, z, end: 'board' | 'line', lk}: walk the points in turn.
// someone from the crowd to play a part: an idle one, else whoever's furthest from you (if at least 40 m off)
function spareCrowd(){let best=null,bd=40;for(const q of peds){if(q.tw||q.bus||q.cr)continue;if(!q.ok)return q;
  const d=Math.hypot(q.man.g.position.x-player.x,q.man.g.position.z-player.z);if(d>bd){bd=d;best=q;}}return best;}
const termLines=T=>T.s>0?[['prom',-5.5],['walk',-9]]:[['qedge',-6.4]];  // the shore lines outside (v)
const termPt=(T,u,v)=>[T.x+T.s*u,T.z0+T.s*v];
const termRoute=(T,du)=>[[0,BERTH_V-0.4],[0,STAIR_V1],[0,STAIR_V0-0.8],[du*0.5,39.5],[du,37.5],[du,30],[du,10],[du,2]].map(([u,v])=>termPt(T,u,v));  // the landing at the ship's side, down the stairs, to the shore-side doors
function termPedStep(p,dt){
  const w=p.tw,[tx,tz]=w.pts[w.i],dx=tx-w.x,dz=tz-w.z,d=Math.hypot(dx,dz),v=w.end==='board'?1.5:1.3;  // (boarding, they hurry a little)
  w.y=groundY(w.x,w.z,w.y??0.2);  // (up and down the boarding stairs)
  if(d<0.3){w.i++;if(w.i<w.pts.length)return [w.x,w.z,w.h||0,0];
    if(w.end==='board'){p.ok=false;p.man.g.visible=false;p.tw=null;const S=SHIPS.find(s=>s.dock===w.T);  // aboard: one of the ship's passengers now
      if(S&&S.paxKey!==null){const q=newPax(S,p.man.col);q.at=[SHIP_NAV.door[0],SHIP_NAV.door[1],SHIP_DECK.y];paxGoSeat(q);}return null;}
    const cx=Math.floor(w.x/CH),cz=Math.floor(w.z/CH),ox=(cx+0.5)*CH,oz=(cz+0.5)*CH,ln=SHORE_LINES[w.lk];  // out on the line: walk on along it
    Object.assign(p,{key:cx+','+cz,ox,oz,ln,lk:w.lk,s:w.x-ox,dir:R0()<0.5?-1:1,lat:0,latT:0,offx:0,offz:w.z-(oz+ln),tw:null});return [w.x,w.z,w.h||0,0];}
  w.x+=dx/d*Math.min(d,v*dt);w.z+=dz/d*Math.min(d,v*dt);w.h=Math.atan2(-dx,-dz);return [w.x,w.z,w.h,v];}
function termArrival(T,col){
  const p=spareCrowd();if(!p)return;
  if(col)p.man.col.forEach((c,i)=>c.copy(col[i]));  // (the same person who walked off the ship)
  const du=(R0()<0.5?-12:12)+(R0()-0.5)*1.6,[lk,vl]=pick(termLines(T),R0),pts=termRoute(T,du).concat([termPt(T,du+(R0()-0.5)*6,vl)]);
  Object.assign(p,{ok:true,key:Math.floor(T.x/CH)+','+(T.s>0?COAST_CZ:FAR_CZ),tw:{pts,i:1,x:pts[0][0],z:pts[0][1],y:SHIP_DECK.y,end:'line',lk,T},bus:null,cr:null,
    offx:0,offz:0,panic:0,hy:0,vy:0,lat:0,latT:0,blockT:0,crCool:4,busCool:30});p.man.g.visible=true;}
function termBoarder(T){
  const lks=termLines(T).map(l=>l[0]),row=T.s>0?COAST_CZ:FAR_CZ,du=(R0()<0.5?-12:12)+(R0()-0.5)*1.6;
  const c=peds.filter(q=>q.ok&&!q.tw&&!q.bus&&!q.cr&&q.ln!==null&&lks.includes(q.lk)&&Math.round(q.oz/CH-0.5)===row&&Math.abs(q.man.g.position.x-T.x)<32);
  let p,x,z;if(c.length){p=pick(c,R0);x=p.man.g.position.x;z=p.man.g.position.z;}
  else{  // nobody passing: someone from further along the seafront heads for the terminal
    p=spareCrowd();if(!p)return;
    [x,z]=termPt(T,(R0()<0.5?-1:1)*(18+R0()*12),pick(termLines(T),R0)[1]);
    Object.assign(p,{ok:true,key:Math.floor(T.x/CH)+','+row,bus:null,cr:null,panic:0,hy:0,vy:0,lat:0,latT:0,blockT:0,crCool:4,busCool:30});p.man.g.visible=true;}
  const pts=[[T.x+T.s*du,z]].concat(termRoute(T,du).reverse());
  p.tw={pts,i:0,x,z,y:0.2,end:'board',T};p.offx=p.offz=0;}
// each frame, at a terminal near you with a ship in: people off, people on
function termLife(T,dt){
  const S=SHIPS.find(s=>s.dock===T);if(!S){T.life=null;return;}
  // (people getting off come from the ship's passengers: paxOff). New passengers head for the ship while it's in
  const left=S.depart-sailNow(),since=SAIL.dwell-left;if(!T.life||T.life.S!==S)T.life={S,cb:2};const L=T.life;
  L.cb-=dt;if(since>4&&left>65&&L.cb<=0&&S.pax.length<SHIP_PAX){termBoarder(T);L.cb=1.2+R0()*1.4;}}  // (leaving time to walk aboard)

/* ---------- passengers aboard ---------- */
// The ships' passengers are real people who move (the crew stay put, built into the ship). They walk a map of the
// ship (SHIP_NAV: points on the decks joined where you can walk straight between them, through the doors and up
// both staircases) between seats (SHIP_NAV.seats: deck chairs, restaurant and café chairs, the cinema, the cabins,
// the lounge, places at the rails, the pool, the shop): sit or stand a while, then go somewhere else. When the ship
// docks everyone walks to the gangway and off (onto the terminal's boarding stairs as one of the city's crowd, when
// you're near), and new passengers come up the stairs and find a seat. They're drawn with their own instanced crowd
// (SHIP_CROWD), in the ship's frame turned into the world each frame, and only simulated near you (shipLife).
const SHIP_PAX=28;
const SHIP_NAV=(()=>{
  const A=SHIP_DECK.y,B=A+3.12,C=B+3.12,nodes=[],adj=[],seats=[],id={};
  const N=(name,x,z,y)=>{id[name]=nodes.length;nodes.push([x,z,y]);adj.push([]);};
  const E=(...names)=>{for(let i=1;i<names.length;i++){const a=id[names[i-1]],b=id[names[i]];if(a===undefined||b===undefined)throw new Error('nav '+names[i-1]+' '+names[i]);adj[a].push(b);adj[b].push(a);}};
  const seat=(x,z,y,top,fx,fz,pose,node)=>seats.push({x,z,y,top,fx,fz,pose,node:id[node],who:null});
  // deck A outside: the promenade both sides, the bow and the stern
  const PZ=[-34,-29,-25,-20,-16,-11,-7,0,8,12,17,21,26,30,35,39,44,47,52];
  for(const s of [-1,1]){for(const z of PZ)N('p'+s+z,s*9.1,z,A);E(...PZ.map(z=>'p'+s+z));}
  N('bwl',-6,-38,A);N('bwc',0,-38,A);N('bwr',6,-38,A);N('bwt',0,-48,A);N('bbl',-3,-42,A);N('bbr',3,-42,A);
  E('p-1-34','bwl','bwc','bwr','p1-34');E('bwc','bwt');E('bwc','bbl','bwt');E('bwc','bbr','bwt');
  N('stl',-4,53.2,A);N('stc',0,53.2,A);N('str',4,53.2,A);E('p-152','stl','stc','str','p152');
  // deck A inside: lobby (side doors, the grand staircase), restaurant forward, café and shop aft
  N('dl',-6.3,-0.5,A);N('dr',6.3,-0.5,A);E('p-10','dl');E('p10','dr');
  N('la',-4,-3.5,A);N('lb',4,-3.5,A);N('lc',-4.5,8,A);N('ld',4.5,8,A);N('sb',0,11.7,A);N('st',0,0.4,B);
  E('dl','la','lb','dr');E('la','lc','sb');E('lb','ld','sb');E('sb','st');
  const RZ=[-11,-16,-21,-26,-31];N('rd0',0,-5,A);N('rd1',0,-7.5,A);for(const z of RZ)N('r'+z,0,z,A);N('fd0',0,-34,A);N('fd1',0,-36.5,A);
  E('la','rd0');E('lb','rd0');E('rd0','rd1',...RZ.map(z=>'r'+z),'fd0','fd1','bwc');
  const CZ=[15,20,25,29];N('cd',0,13,A);for(const z of CZ)N('c'+z,-2.2,z,A);N('sd0',0,31.2,A);N('sd1',0,33,A);N('sh38',0,38,A);N('sh44',0,44,A);N('ad0',0,49,A);N('ad1',0,51.5,A);
  E('sb','cd',...CZ.map(z=>'c'+z),'sd0','sd1','sh38','sh44','ad0','ad1','stc');
  // deck B: the gallery round the stairwell, the corridors, cabins, the cinema, the aft stairs
  N('ga',-4.5,0.4,B);N('gb',4.5,0.4,B);N('gc',-4.5,12,B);N('gd',4.5,12,B);N('ge',0,12.3,B);E('st','ga','gc','ge');E('st','gb','gd','ge');
  const KF=[-3.17,-7.5,-11.83],KA=[15,19,23,27,31];for(const z of KF.concat(KA))N('k'+z,0,z,B);
  E('st',...KF.map(z=>'k'+z));E('ge',...KA.map(z=>'k'+z));
  for(const z of KF.concat(KA))for(const s of [-1,1]){N('cab'+s+z,s*3.8,z,B);E('k'+z,'cab'+s+z);seat(s*5.2,z,B,0.55,-s,0,'sit','cab'+s+z);}
  N('ci0',0,-13,B);N('ci1',0,-15.5,B);const NZ=[-19,-22,-25,-28];for(const z of NZ)N('cn'+z,0,z+0.6,B);E('k-11.83','ci0','ci1',...NZ.map(z=>'cn'+z));
  for(const z of NZ)for(const s of [-1,1])for(let k=0;k<5;k++)seat(s*(1.5+1.1*k),z,B,0.45,0,-1,'sit','cn'+z);
  N('ah',0,34.2,B);N('sb2',4.2,34.4,B);N('st2',4.2,45.8,C);E('k31','ah','sb2','st2');
  // deck C: round the sun deck, the observation lounge
  const UP=[1.5,2.5,5,12,20,30,33,36,39,42,45.8],US=[1.5,2.5,5,12,20,30,33,40,45.8];
  for(const z of UP)N('up'+z,-6.85,z,C);for(const z of US)N('us'+z,6.85,z,C);E(...UP.map(z=>'up'+z));E(...US.map(z=>'us'+z));
  E('up45.8','st2','us45.8');N('uc',0,1.5,C);E('up1.5','uc','us1.5');
  const LZ=[-7,-15,-23];N('lo0',0,-0.8,C);for(const z of LZ)N('lo'+z,0,z,C);N('lo-27',0,-27,C);E('uc','lo0',...LZ.map(z=>'lo'+z),'lo-27');
  // seats and places to stand
  for(const x of [-7,-4,-1,2,5])for(const z of [55,59])seat(x+0.5,z+0.1,A,0.35,0,-1,'sit',x<-2?'stl':x<2?'stc':'str');
  for(const s of [-1,1])for(const z of [-44,-40])seat(s*5,z,A,0.5,-s,0,'sit',s<0?'bbl':'bbr');
  for(const s of [-1,1])for(const z of [-29,-20,-11,12,21,30,39,47]){
    seat(s*9.6,z,A,0,s,0,'lean','p'+s+z);
    seats[seats.length-1].rail=SHIP_HW*.985-9.6;
  }
  for(const z of RZ)for(const t of [-4.4,4.4])for(const s of [-1,1])seat(t+s*1.05,z,A,0.45,-s,0,'sit','r'+z);
  for(const z of CZ)for(const t of [1,4.6])for(const s of [-1,1])seat(t+s*0.95,z,A,0.45,-s,0,'sit','c'+z);
  for(const z of [37,41,45])seat(-5.6,z,A,0,-1,0,'stand',z<41?'sh38':'sh44');for(const z of [37,41])seat(5.6,z,A,0,1,0,'stand','sh38');
  for(const z of LZ)for(const [x,f] of [[-5.1,1],[-2.5,-1],[2.5,1],[5.1,-1]])seat(x,z,C,0.45,f,0,'sit','lo'+z);
  for(const [x,z] of [[-5.8,2.5],[-5.8,5],[-5.8,30],[-5.8,33],[-5.8,36],[-5.8,39],[-5.8,42]])seat(x,z,C,0.35,1,0,'sit','up'+z);
  for(const [x,z] of [[5.8,2.5],[5.8,5],[5.8,30],[5.8,33]])seat(x,z,C,0.35,-1,0,'sit','us'+z);
  for(const x of [-4.5,-2,0.5,3])seat(x,6.6,C,0,0,1,'stand','uc');
  return {nodes,adj,seats,gang:id['p-10'],door:[-10.4,0]};
})();
// the shortest way between two points of the map (it's small: a breadth-first search is plenty)
function navPath(a,b){
  const prev=new Array(SHIP_NAV.nodes.length).fill(-1),q=[a];prev[a]=a;
  while(q.length){const n=q.shift();if(n===b)break;for(const m of SHIP_NAV.adj[n])if(prev[m]<0){prev[m]=n;q.push(m);}}
  if(prev[b]<0)return [b];const out=[];for(let n=b;n!==a;n=prev[n])out.push(n);out.push(a);return out.reverse();}
let SHIP_CROWD=null;  // (made on first use: js/people.js loads after this file)
// a new passenger: q.at = where they are ([x, z, y] in the ship's frame), q.route = points still to walk to
function newPax(S,col){
  const man=makePed(pick(SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0));if(col)man.col=col.map(c=>c.clone());
  const q={S,man,at:[0,0,SHIP_DECK.y],h:0,route:[],seat:null,mode:'go',t:0,node:SHIP_NAV.gang,v:1.05+R0()*0.35};S.pax.push(q);return q;}
// send a passenger to a free seat (or, leaving, to the gangway): along the map from their node, then to the seat
function paxGoSeat(q){
  const free=SHIP_NAV.seats.filter(s=>!s.who);if(!free.length){q.mode='sit';q.t=20;return;}
  const s=pick(free,R0);if(q.seat)q.seat.who=null;q.seat=s;s.who=q;
  q.route=navPath(q.node,s.node).map(n=>SHIP_NAV.nodes[n]).concat([[s.x,s.z,s.y]]);q.node=s.node;q.mode='go';}
function paxLeave(q){if(q.seat){q.seat.who=null;q.seat=null;}q.mode='leave';
  const [dx,dz]=SHIP_NAV.door;q.route=navPath(q.node,SHIP_NAV.gang).map(n=>SHIP_NAV.nodes[n]).concat([[dx,dz,SHIP_DECK.y]]);q.node=SHIP_NAV.gang;}
// put a passenger straight into a seat (when the ship's people are made up as you arrive)
function paxSeat(q){const free=SHIP_NAV.seats.filter(s=>!s.who);if(!free.length)return;const s=pick(free,R0);
  s.who=q;q.seat=s;q.node=s.node;q.at=[s.x,s.z,s.y];q.mode='sit';q.t=R0()*60;q.h=Math.atan2(-s.fx,-s.fz);}
function paxStep(q,dt){
  const m=q.man;
  if(q.mode==='sit'){q.t-=dt;if(q.t<=0&&!q.S.dock)paxGoSeat(q);return;}
  if(!q.route.length){if(q.mode==='leave'){paxOff(q);return;}q.mode='sit';q.t=40+R0()*80;const s=q.seat;if(s){q.at=[s.x,s.z,s.y];q.h=Math.atan2(-s.fx,-s.fz);}return;}
  const [tx,tz,ty]=q.route[0],dx=tx-q.at[0],dz=tz-q.at[1],d=Math.hypot(dx,dz),st=q.v*dt;
  if(d<=st){q.at=[tx,tz,ty];q.route.shift();return;}
  q.at[0]+=dx/d*st;q.at[1]+=dz/d*st;q.at[2]+=(ty-q.at[2])*Math.min(1,st/d);q.h=Math.atan2(-dx,-dz);
  animPerson(m,q.v,dt);}
// off the ship at the gangway: onto the terminal's landing as one of the city's crowd (if one's free), else gone
function paxOff(q){const S=q.S;if(!S.dock){paxGoSeat(q);return;}  // (too late: the ship's sailed, so back to a seat)
  const i=S.pax.indexOf(q);if(i>=0)S.pax.splice(i,1);const T=S.dock;if(T)termArrival(T,q.man.col);}
// each frame, for a ship near you: people get on and off, sit, get up and wander, and are drawn
const _paxList=[];
function shipLife(dt){
  _paxList.length=0;
  for(const S of SHIPS){
    const near=S.g.visible&&Math.min(Math.hypot(S.x-camera.position.x,S.z-camera.position.z),Math.hypot(S.x-player.x,S.z-player.z))<260;
    if(!near){if(S.pax.length){for(const s of SHIP_NAV.seats)if(s.who&&s.who.S===S)s.who=null;S.pax.length=0;}S.paxKey=null;continue;}
    // made up fresh when you come near: at sea a full ship; at a terminal, those still getting off and those already on
    const key=S.dock?'d'+Math.round(S.depart):'s';
    if(S.paxKey===null){S.paxKey=key;const since=S.dock?SAIL.dwell-(S.depart-sailNow()):0;
      const on=S.dock?Math.round(SHIP_PAX*clamp((since-50)/60,0,1)):SHIP_PAX,off=S.dock?Math.round(SHIP_PAX*clamp(1-since/70,0,1)):0;
      for(let i=0;i<on;i++)paxSeat(newPax(S));for(let i=0;i<off;i++){const q=newPax(S);paxSeat(q);paxLeave(q);}}
    else if(key!==S.paxKey){S.paxKey=key;if(S.dock)for(const q of S.pax)paxLeave(q);}  // docked: everyone off
    for(const q of S.pax.slice())paxStep(q,dt);
    const c=Math.cos(S.h),s=Math.sin(S.h);
    for(const q of S.pax){const m=q.man,[lx,lz,ly]=q.at,sit=q.mode==='sit'&&q.seat;
      m.g.position.set(S.x+lx*c+lz*s,sit&&q.seat.pose==='sit'?ly+q.seat.top-0.75:ly,S.z-lx*s+lz*c);m.g.rotation.y=q.h+S.h;m.g.visible=true;
      if(sit){const sp=q.seat.pose;if(sp==='sit')sitPose(m,q.seat.top,.75);else (sp==='lean'?leanPose:standPose)(m);}
      _paxList.push(q);}}
  if(!SHIP_CROWD)SHIP_CROWD=makeCrowd(64);drawCrowd(SHIP_CROWD,_paxList.length>64?_paxList.slice(0,64):_paxList);}
export {SAIL,TERM_X,TERM_U,BERTH_V,STAIR_V0,STAIR_V1,TERMS,termCol,sailNow,nextSailing,clockStr,bakePerson,
  buildTerminal,termBoard,updateTerminals,terminalShore,SHIP_HW,SHIP_HL,SHIP_V,SHIP_R,SHIP_RUN,SHIP_ACC,SHIP_DECK,
  SHIPS,SHIP_OUT,shipDecks,buildShipModel,wakeTex,shipPath,SHIP_PATHS,shipPathAt,shipAt,buildShips,shipHorn,_sh,
  updateShips,shipToWorld,boardableShip,boardShip,nearGangway,shipExit,goAshore,ticketRules,shipStep,toggleShipView,
  _scv,shipCamera,tickWin,nearTicketDesk,sameSail,validTicket,buyTicket,noTicket,spareCrowd,termLines,termPt,termRoute,
  termPedStep,termArrival,termBoarder,termLife,SHIP_PAX,SHIP_NAV,navPath,SHIP_CROWD,newPax,paxGoSeat,paxLeave,paxSeat,
  paxStep,paxOff,_paxList,shipLife};

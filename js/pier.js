/* ---------- the pier and funfair ---------- */
import * as THREE from 'three';
import {CH,clamp,lerp,rng,wrapA} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {cam,carThud,downQuad,fadeSwap,fading,player,seat,slopeQuad,toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// Straight south of the town square, a pier runs out to sea from the promenade (or beach) of shore block PIER_CX:
// an entrance arch, a long deck with railings, lamps and strings of bulbs, and at the end a wide platform with a
// funfair: a big wheel that slowly turns (its gondolas stay level), a carousel with horses that bob up and down, a
// striped helter-skelter, food stalls and festoon lights between masts. It isn't part of any block: it's built
// once (the first time it's needed) as a few meshes of its own, in world coordinates, and hidden when you're far
// away. What you walk on (PIER.raised) and bump into (PIER.boxes) are checked by groundY, raisedAt and gatherBoxes
// near the pier (nearPier). Its lights are added to the shore block's night lights (k.hlamps) when that's built.
const PIER_CX=0,PIER_X=(PIER_CX+0.5)*CH,PIER_Y=1.0;
const PIER_NECK=[PIER_X-6,330,PIER_X+6,470],PIER_FAIR=[PIER_X-50,470,PIER_X+50,565];
const WHEEL={x:PIER_X,y:21.3,z:545,R:17,n:16,period:70,a:0};  // the big wheel: hub, radius, gondolas, seconds per turn
const CAROUSEL={x:PIER_X-28,z:528,R:7,a:0};
const PIER={raised:[],boxes:[],lamps:[],built:false,meshes:[]};
// structures over the water that aren't part of any block (the pier, the cruise terminals in js/cruise.js): each has
// raised (surfaces), boxes (solids), lamps (night lights: x, y, z, reach, strength), built, and near(x,z)
const STRUCTS=[PIER];
const WHEEL_FOCUS={x:PIER_X,y:0,z:420};  // on the wheel the city is built around a point nearer the shore, so you see more of it
const nearPier=(x,z)=>x>PIER_FAIR[0]-12&&x<PIER_FAIR[2]+12&&z>PIER_NECK[1]-6&&z<PIER_FAIR[3]+12;PIER.near=nearPier;

// one face, turned so it faces along n (GB.quad wants its corners counter-clockwise seen from outside)
function oQuad(G,v,n,col){const e1=[v[1][0]-v[0][0],v[1][1]-v[0][1],v[1][2]-v[0][2]],e2=[v[2][0]-v[0][0],v[2][1]-v[0][1],v[2][2]-v[0][2]];
  const c=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],l=Math.hypot(...n)||1;
  G.quad(c[0]*n[0]+c[1]*n[1]+c[2]*n[2]<0?v.slice().reverse():v,n.map(x=>x/l),col);}
// a long box between two points a and b (beams, legs, spokes), w thick
function beam(G,a,b,w,col){
  const f=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],fl=Math.hypot(...f)||1;f.forEach((v,i)=>f[i]=v/fl);
  const up=Math.abs(f[1])<0.9?[0,1,0]:[1,0,0],cr=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]],nz=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
  const S=nz(cr(f,up)),U=nz(cr(S,f)),h=w/2,c=(p,i,j)=>[p[0]+(S[0]*i+U[0]*j)*h,p[1]+(S[1]*i+U[1]*j)*h,p[2]+(S[2]*i+U[2]*j)*h];
  for(const [n,q] of [[S,[[1,1],[1,-1]]],[S.map(v=>-v),[[-1,1],[-1,-1]]],[U,[[1,1],[-1,1]]],[U.map(v=>-v),[[1,-1],[-1,-1]]]])
    oQuad(G,[c(a,...q[0]),c(a,...q[1]),c(b,...q[1]),c(b,...q[0])],n,col);
  oQuad(G,[c(b,1,1),c(b,1,-1),c(b,-1,-1),c(b,-1,1)],f,col);oQuad(G,[c(a,1,1),c(a,1,-1),c(a,-1,-1),c(a,-1,1)],f.map(v=>-v),col);
}

function buildPier(){
  PIER.built=true;
  const P=new GB(),G=new GB(),r=rng(4471),Y=PIER_Y,WOOD=0xb08a62,WOOD2=0xa07c56,WHITE=0xf2efe8,DARK=0x3e444c;
  const BULBS=[0xfff1c4,0xff6b5a,0xffd34a,0x7ad0ff,0x9cff8a];
  const flat=(x0,z0,x1,z1,y)=>PIER.raised.push({x0,z0,x1,z1,y});
  const solid=(x0,z0,x1,z1,top,bot=Y)=>PIER.boxes.push([x0,z0,x1,z1,top,bot]);
  const light=(x,y,z,reach,str)=>PIER.lamps.push(x,y,z,reach,str);
  // a deck: planks across, its underside, and piles down into the sea every 8 m
  const deck=(x0,z0,x1,z1,along)=>{
    P.box((x0+x1)/2,Y-0.5,(z0+z1)/2,x1-x0,0.5,z1-z0,WOOD);downQuad(P,x0,z0,x1,z1,Y-0.5,0x7a5c3b);flat(x0,z0,x1,z1,Y);
    if(along)for(let z=z0+1;z<z1;z+=2)P.box((x0+x1)/2,Y,z,x1-x0-0.1,0.012,1,WOOD2);else for(let x=x0+1;x<x1;x+=2)P.box(x,Y,(z0+z1)/2,1,0.012,z1-z0-0.1,WOOD2);
    for(let x=x0+1;x<=x1-1;x+=(x1-x0-2)/Math.max(1,Math.round((x1-x0-2)/8)))for(let z=z0+4;z<z1;z+=8)P.box(x,-4,z,0.5,Y-0.5+4,0.5,0x6b5136);};
  // a railing with posts and a string of coloured bulbs along its top (they glow at night)
  const railing=(x0,z0,x1,z1)=>{const ax=z0===z1,len=Math.abs(ax?x1-x0:z1-z0),n=Math.max(1,Math.round(len/2)),x=(x0+x1)/2,z=(z0+z1)/2;
    for(let i=0;i<=n;i++){const t=i/n;P.box(x0+(x1-x0)*t,Y,z0+(z1-z0)*t,0.12,1.1,0.12,WHITE);}
    P.box(x,Y+1.05,z,ax?len:0.1,0.08,ax?0.1:len,WHITE);P.box(x,Y+0.55,z,ax?len:0.06,0.05,ax?0.06:len,WHITE);
    for(let i=0;i<len/1.5;i++){const t=(i+0.5)/(len/1.5);G.box(x0+(x1-x0)*t,Y+1.13,z0+(z1-z0)*t,0.14,0.14,0.14,BULBS[i%BULBS.length]);}
    solid(Math.min(x0,x1)-0.1,Math.min(z0,z1)-0.1,Math.max(x0,x1)+0.1,Math.max(z0,z1)+0.1,Y+1.3,-5);};
  // a lamp post on the deck: a pool of light at night
  const lampPost=(x,z)=>{P.box(x,Y,z,0.2,4.6,0.2,DARK);P.box(x,Y+4.6,z,0.7,0.12,0.7,DARK);G.box(x,Y+4.4,z,0.5,0.22,0.5,0xfff1c4);solid(x-0.2,z-0.2,x+0.2,z+0.2,Y+5);light(x,Y+4.3,z,11,0.5);};

  /* the way on: a ramp up from the walkway, bollards (people only), an arch with the pier's name */
  slopeQuad(P,[[PIER_X-6,0.2,330],[PIER_X+6,0.2,330],[PIER_X+6,Y,338],[PIER_X-6,Y,338]],WOOD);
  PIER.raised.push({x0:PIER_X-6,x1:PIER_X+6,z0:330,z1:338,ax:'z',b:330,t:338,y0:0.2,y1:Y,n:200});
  for(let x=PIER_X-5.25;x<=PIER_X+5.3;x+=1.5){P.box(x,0.2,330.6,0.28,0.85,0.28,DARK);PIER.boxes.push([x-0.14,330.46,x+0.14,330.74,1.1,0]);}
  for(const s of [-1,1]){const x=PIER_X+s*6.6;P.box(x,0.2,331,1,7.4,1,WHITE);P.box(x,7.6,331,1.3,0.5,1.3,0xe8483c);PIER.boxes.push([x-0.5,330.5,x+0.5,331.5,8,0]);
    for(let y=1;y<7;y+=0.8)G.box(x,y,330.45,0.16,0.16,0.08,BULBS[(y*5|0)%BULBS.length]);}
  P.box(PIER_X,6.2,331,14.2,1.6,0.6,0x2f5bb8);G.box(PIER_X,6.35,330.66,12.4,1.25,0.1,0xffd34a);
  for(let i=0;i<10;i++){const x=PIER_X-5+i*1.1,h=0.6+((i*7)%3)*0.1;G.box(x,6.98-h/2,330.58,0.7,h,0.06,0xe8483c);}  // (the name, in blocky letters)

  /* the long deck out to sea */
  deck(PIER_NECK[0],338,PIER_NECK[2],PIER_FAIR[1],true);
  railing(PIER_NECK[0]+0.1,334,PIER_NECK[0]+0.1,PIER_FAIR[1]);railing(PIER_NECK[2]-0.1,334,PIER_NECK[2]-0.1,PIER_FAIR[1]);
  for(let z=350,s=1;z<PIER_FAIR[1];z+=16,s=-s)lampPost(PIER_X+s*5.2,z);
  for(let z=360;z<PIER_FAIR[1]-10;z+=36)for(const s of [-1,1]){P.box(PIER_X+s*4.9,Y+0.25,z,0.7,0.45,2.4,0x8a5a3a);seat(PIER,PIER_X+s*4.9,z-1,PIER_X+s*4.9,z+1,Y+0.7,-s,0,true);}  // benches (to sit on: js/seats.js)

  /* the funfair platform */
  const [FX0,FZ0,FX1,FZ1]=PIER_FAIR;deck(FX0,FZ0,FX1,FZ1,false);
  railing(FX0+0.1,FZ0,FX0+0.1,FZ1);railing(FX1-0.1,FZ0,FX1-0.1,FZ1);railing(FX0,FZ1-0.1,FX1,FZ1-0.1);
  railing(FX0,FZ0+0.1,PIER_NECK[0],FZ0+0.1);railing(PIER_NECK[2],FZ0+0.1,FX1,FZ0+0.1);
  // the big wheel's legs (two A-frames either side of it) and the boarding platform under it
  for(const dz of [-3.2,3.2]){const hub=[WHEEL.x,WHEEL.y,WHEEL.z+dz];
    for(const s of [-1,1]){const foot=[WHEEL.x+s*11,Y,WHEEL.z+dz*1.35];beam(P,foot,hub,0.7,WHITE);solid(foot[0]-0.6,foot[2]-0.6,foot[0]+0.6,foot[2]+0.6,Y+4);}
    beam(P,[WHEEL.x-7.3,Y+7,WHEEL.z+dz*1.24],[WHEEL.x+7.3,Y+7,WHEEL.z+dz*1.24],0.4,WHITE);}
  beam(P,[WHEEL.x,WHEEL.y,WHEEL.z-3.6],[WHEEL.x,WHEEL.y,WHEEL.z+3.6],1.1,0x9aa1aa);  // the axle
  P.box(WHEEL.x,Y,WHEEL.z,8,0.4,6,0xd8cdb8);flat(WHEEL.x-4,WHEEL.z-3,WHEEL.x+4,WHEEL.z+3,Y+0.4);
  P.box(WHEEL.x,Y,WHEEL.z-4.6,8,1.1,0.1,0x9fc3d8);  // (a little fence in front, with a gap to walk in from the sides)
  P.box(WHEEL.x-5.5,Y,WHEEL.z-1.5,1.6,2.4,1.4,0x2f5bb8);G.box(WHEEL.x-5.5,Y+1.5,WHEEL.z-2.22,1.2,0.6,0.04,0xffd34a);solid(WHEEL.x-6.3,WHEEL.z-2.2,WHEEL.x-4.7,WHEEL.z-0.8,Y+2.4);  // ticket booth
  light(WHEEL.x,Y+5,WHEEL.z-6,16,0.7);
  // the carousel: a striped canopy on a central column (the turning part is built below)
  {const {x,z,R}=CAROUSEL;P.box(x,Y,z,R*2+0.6,0.25,R*2+0.6,0x8a5a3a);solid(x-R-0.3,z-R-0.3,x+R+0.3,z+R+0.3,Y+5);
   P.box(x,Y,z,1.4,5.6,1.4,0xffd34a);light(x,Y+5,z,14,0.6);}
  // the helter-skelter: a striped tower with a slide spiralling down round it
  {const x=PIER_X+34,z=FZ1-22;for(let i=0;i<8;i++){const w=6-i*0.45;P.box(x,Y+i*1.8,z,w,1.8,w,i&1?WHITE:0xe8483c);}
   P.roof(x,Y+14.4,z,2.6,3,2.6,0x2f5bb8,true);P.box(x,Y+17.2,z,0.08,1.6,0.08,DARK);P.box(x+0.4,Y+18.2,z,0.8,0.5,0.04,0xffd34a);
   let prev=null;for(let t=0;t<=3*24;t++){const a=t/24*Math.PI*2,h=Y+13-t/72*11.6,p=[x+Math.cos(a)*4.4,h,z+Math.sin(a)*4.4];if(prev)beam(P,prev,p,0.9,0xffd34a);prev=p;}
   solid(x-5.5,z-5.5,x+5.5,z+5.5,Y+16);light(x,Y+9,z-7,14,0.5);}
  // food stalls along the sides: striped roofs, a counter and a glowing sign
  const STALL=[[0xe8483c,'candy floss'],[0x2f8f83,'ice cream'],[0xd98e04,'hot dogs'],[0x8e44ad,'prizes'],[0x3f6fd9,'drinks'],[0xe8483c,'doughnuts']];
  for(let i=0;i<6;i++){const s=i<3?1:-1,sx=PIER_X+s*34,z=FZ0+14+(i%3)*14,[col]=STALL[i],f=-s;  // two rows facing the middle (f: which way the front faces)
    P.box(sx,Y,z,3.4,2.6,4,0xf2efe8);P.box(sx+f*1.8,Y,z,0.5,1.1,4,col);P.box(sx+f*1.71,Y+1.1,z,0.04,1.2,3.2,0x3e3328);  // booth, counter, the dark hatch behind it
    for(let k=0;k<5;k++)P.box(sx+f*0.4,Y+2.6+0.1,z-1.6+k*0.8,4.4,0.3,0.8,k&1?WHITE:col);
    G.box(sx+f*1.75,Y+2.2,z,0.06,0.4,3,0xfff1c4);solid(sx-2,z-2.1,sx+2,z+2.1,Y+3);light(sx+f*3,Y+3.5,z,9,0.45);}
  // festoon lights: bulbs on sagging strings between masts across the platform
  const masts=[[FX0+6,FZ0+6],[FX1-6,FZ0+6],[FX0+6,FZ1-30],[FX1-6,FZ1-30],[PIER_X,FZ0+30]];
  for(const [x,z] of masts){P.box(x,Y,z,0.3,7.5,0.3,DARK);solid(x-0.2,z-0.2,x+0.2,z+0.2,Y+7.6);}
  for(const [a,b] of [[0,4],[1,4],[2,4],[3,4],[0,1],[2,3]]){const [x0,z0]=masts[a],[x1,z1]=masts[b],n=Math.round(Math.hypot(x1-x0,z1-z0)/1.6);
    for(let i=1;i<n;i++){const t=i/n;G.box(x0+(x1-x0)*t,Y+7.4-Math.sin(t*Math.PI)*2.2,z0+(z1-z0)*t,0.15,0.15,0.15,BULBS[i%BULBS.length]);}}
  for(let i=0;i<8;i++){const x=PIER_X-40+r()*80,z=FZ0+8+r()*60;if(Math.abs(x-CAROUSEL.x)<10&&Math.abs(z-CAROUSEL.z)<10||Math.abs(x-PIER_X)<8)continue;
    P.box(x,Y+0.25,z,2.4,0.45,0.7,0x8a5a3a);seat(PIER,x-1,z,x+1,z,Y+0.7,0,1,true);}  // benches
  for(const [x,z] of [[PIER_X-20,FZ0+40],[PIER_X+20,FZ0+40],[PIER_X,FZ0+55]])light(x,Y+6,z,16,0.5);

  /* the moving parts */
  // the wheel: two rims joined by spokes, all edged with bulbs; one mesh that turns about its axle (z)
  {const W=new GB(),WG=new GB(),{R,n}=WHEEL,seg=32;
   for(const dz of [-2,2]){for(let i=0;i<seg;i++){const a0=i/seg*Math.PI*2,a1=(i+1)/seg*Math.PI*2;
       beam(W,[Math.cos(a0)*R,Math.sin(a0)*R,dz],[Math.cos(a1)*R,Math.sin(a1)*R,dz],0.45,WHITE);
       WG.box(Math.cos(a0)*(R+0.35),Math.sin(a0)*(R+0.35)-0.1,dz,0.25,0.25,0.25,BULBS[i%BULBS.length]);}
     for(let i=0;i<n;i++){const a=i/n*Math.PI*2;beam(W,[0,0,dz],[Math.cos(a)*R,Math.sin(a)*R,dz],0.3,0xd0d4da);
       for(let t=0.25;t<1;t+=0.25)WG.box(Math.cos(a)*R*t,Math.sin(a)*R*t,dz,0.18,0.18,0.18,0xfff1c4);}}
   for(let i=0;i<n;i++){const a=i/n*Math.PI*2;beam(W,[Math.cos(a)*R,Math.sin(a)*R,-2],[Math.cos(a)*R,Math.sin(a)*R,2],0.25,0x9aa1aa);}
   W.box(0,-1.2,0,2.4,2.4,4.6,0xe8483c);
   const g=new THREE.Group();g.position.set(WHEEL.x,WHEEL.y,WHEEL.z);g.add(new THREE.Mesh(W.build(),propMat),new THREE.Mesh(WG.build(),glowMat));g.children[0].castShadow=true;
   scene.add(g);WHEEL.g=g;PIER.meshes.push(g);}
  // the gondolas: they hang level from the rim (one instanced mesh, placed every frame); open-sided cabins
  {const C=new GB(),col=[0xe8483c,0x2f5bb8];
   C.box(0,-3.1,0,2.4,0.15,2.4,0x8a5a3a);for(const sx of [-1,1])for(const sz of [-1,1])C.box(sx*1.1,-3,sz*1.1,0.1,2.1,0.1,WHITE);
   for(const sx of [-1,1])C.box(sx*1.15,-2.95,0,0.1,0.9,2.4,col[0]);C.box(0,-2.95,1.15,2.4,0.9,0.1,col[0]);
   C.box(0,-0.9,0,2.7,0.25,2.7,col[1]);C.box(0,-0.65,0,0.15,0.65,0.15,DARK);C.box(0,-2.95,0,1.6,0.5,0.6,0xcfc9bf);  // (a seat in the middle)
   const m=new THREE.InstancedMesh(C.build(),propMat,WHEEL.n);m.castShadow=true;m.frustumCulled=false;scene.add(m);WHEEL.gond=m;PIER.meshes.push(m);}
  // the carousel's turning part: the floor, the canopy with its scalloped rim and bulbs, and the horses on poles
  {const T=new GB(),TG=new GB(),{R}=CAROUSEL,seg=20;
   for(let i=0;i<seg;i++){const a0=i/seg*Math.PI*2,a1=(i+1)/seg*Math.PI*2,c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1),col=i&1?WHITE:0xe8483c;
     oQuad(T,[[0,0.45,0],[c1*R,0.45,s1*R],[c0*R,0.45,s0*R],[0,0.45,0]],[0,1,0],0xc9a66b);  // floor (a fan of triangles)
     oQuad(T,[[0,5.6,0],[c0*(R+0.4),4.6,s0*(R+0.4)],[c1*(R+0.4),4.6,s1*(R+0.4)],[0,5.6,0]],[c0+c1,1.2,s0+s1],col);  // the canopy, a shallow cone
     oQuad(T,[[0,4.6,0],[c0*(R+0.4),4.6,s0*(R+0.4)],[c1*(R+0.4),4.6,s1*(R+0.4)],[0,4.6,0]],[0,-1,0],0xf2efe8);  // (its underside)
     oQuad(T,[[c0*(R+0.4),4.1,s0*(R+0.4)],[c1*(R+0.4),4.1,s1*(R+0.4)],[c1*(R+0.4),4.6,s1*(R+0.4)],[c0*(R+0.4),4.6,s0*(R+0.4)]],[c0+c1,0,s0+s1],col);  // its valance
     TG.box(c0*(R+0.45),4.3,s0*(R+0.45),0.2,0.2,0.2,BULBS[i%BULBS.length]);}
   const g=new THREE.Group();g.position.set(CAROUSEL.x,Y,CAROUSEL.z);g.add(new THREE.Mesh(T.build(),propMat),new THREE.Mesh(TG.build(),glowMat));scene.add(g);CAROUSEL.g=g;PIER.meshes.push(g);
   const H=new GB();H.box(0,1.3,0,0.5,0.6,1.5,WHITE);H.box(0,1.75,-0.75,0.35,0.7,0.35,WHITE);H.box(0,2.2,-0.95,0.3,0.3,0.6,WHITE);H.box(0,2.1,-0.6,0.1,0.5,0.4,0xd98e04);
   for(const sx of [-0.15,0.15])for(const sz of [-0.55,0.55])H.box(sx,0.75,sz,0.12,0.6,0.12,WHITE);H.box(0,1.62,0.1,0.55,0.08,0.6,0xe8483c);H.box(0,0.5,0,0.06,4.2,0.06,0xffd34a);
   const hm=new THREE.InstancedMesh(H.build(),propMat,12);hm.frustumCulled=false;scene.add(hm);CAROUSEL.horses=hm;PIER.meshes.push(hm);}

  const pm=new THREE.Mesh(P.build(),propMat);pm.castShadow=true;pm.receiveShadow=true;const gm=new THREE.Mesh(G.build(),glowMat);
  scene.add(pm,gm);PIER.meshes.push(pm,gm);
}

// each frame: turn the wheel and the carousel (and hide everything when you're far away)
const _pirM=new THREE.Matrix4(),_pirQ=new THREE.Quaternion(),_pirS=new THREE.Vector3(1,1,1),_pirP=new THREE.Vector3(),_pirE=new THREE.Euler();
function updatePier(dt,F){
  const near=Math.hypot(F.x-PIER_X,F.z-500)<900;
  if(!PIER.built){if(!near)return;buildPier();}
  for(const m of PIER.meshes)m.visible=near;if(!near)return;
  WHEEL.a=(WHEEL.a+dt*Math.PI*2/WHEEL.period)%(Math.PI*2);WHEEL.g.rotation.z=WHEEL.a;
  for(let i=0;i<WHEEL.n;i++){const a=WHEEL.a+i/WHEEL.n*Math.PI*2;_pirP.set(WHEEL.x+Math.cos(a)*WHEEL.R,WHEEL.y+Math.sin(a)*WHEEL.R,WHEEL.z);_pirQ.identity();
    WHEEL.gond.setMatrixAt(i,_pirM.compose(_pirP,_pirQ,_pirS));}
  WHEEL.gond.instanceMatrix.needsUpdate=true;
  CAROUSEL.a=(CAROUSEL.a+dt*0.55)%(Math.PI*2);CAROUSEL.g.rotation.y=CAROUSEL.a;
  for(let i=0;i<12;i++){const a=CAROUSEL.a+i/12*Math.PI*2,rr=i&1?5.6:4.2,bob=Math.sin(CAROUSEL.a*4+i*1.7)*0.35;
    _pirP.set(CAROUSEL.x+Math.cos(a)*rr,PIER_Y+bob,CAROUSEL.z-Math.sin(a)*rr);_pirQ.setFromEuler(_pirE.set(0,a+Math.PI,0));CAROUSEL.horses.setMatrixAt(i,_pirM.compose(_pirP,_pirQ,_pirS));}
  CAROUSEL.horses.instanceMatrix.needsUpdate=true;
}
// the surfaces of the structures over the water where you are (empty away from them)
const _sR=[];
function structRaised(x,z){let one=null,n=0;for(const S of STRUCTS)if(S.built&&S.near(x,z)){one=S.raised;n++;}
  if(n<2)return one||_sR;const out=[];for(const S of STRUCTS)if(S.built&&S.near(x,z))out.push(...S.raised);return out;}

/* ---- riding the big wheel ---- */
// Stand on the platform under the wheel and press E: you climb into the gondola nearest the bottom and ride round
// and round as long as you like, looking out with the mouse: the city to the north, the sea to the south. V watches
// the wheel from outside. E asks to get off: you step out next time your gondola reaches the bottom.
// While riding, player.wheel = {i: your gondola, turned, leave, view}.
const nearWheelGate=()=>{const p=player;return PIER.built&&!p.car&&!p.inside&&!p.wheel&&Math.abs(p.x-WHEEL.x)<4.2&&Math.abs(p.z-WHEEL.z)<3.2&&p.y>1.2&&p.y<2;};
const gondolaAngle=i=>WHEEL.a+i/WHEEL.n*Math.PI*2;
const atBottom=i=>Math.abs(wrapA(gondolaAngle(i)+Math.PI/2))<0.1;
function boardWheel(){
  fadeSwap(()=>{let best=0,bd=9;for(let i=0;i<WHEEL.n;i++){const d=Math.abs(wrapA(gondolaAngle(i)+Math.PI/2));if(d<bd){bd=d;best=i;}}
    player.wheel={i:best,turned:0,leave:false,view:'in'};player.man.g.visible=false;cam.yaw=0;cam.pitch=-0.05;carThud(0.05);
    toast('Up you go! Look around with the mouse · V: view from outside · E: get off at the bottom');});
}
function leaveWheel(){
  fadeSwap(()=>{const p=player;p.wheel=null;p.x=WHEEL.x;p.z=WHEEL.z-2.4;p.y=PIER_Y+0.4;p.vy=0;p.h=0;
    p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=0;cam.pitch=0.25;carThud(0.05);});
}
function wheelExit(){const w=player.wheel;if(!w||w.leave)return;if(atBottom(w.i)&&w.turned>0.3)leaveWheel();else{w.leave=true;toast("You'll get off when your gondola reaches the bottom");}}
// where your seat is: the gondola hangs level below its point on the rim
function gondolaSeat(i,o){const a=gondolaAngle(i);return o.set(WHEEL.x+Math.cos(a)*WHEEL.R,WHEEL.y+Math.sin(a)*WHEEL.R-2.95,WHEEL.z);}
const _pirW=new THREE.Vector3(),_pirT=new THREE.Vector3();
function wheelStep(dt){
  const w=player.wheel,p=player;gondolaSeat(w.i,_pirW);p.x=_pirW.x;p.y=_pirW.y;p.z=_pirW.z;p.man.g.position.copy(_pirW);
  if(fading)return;w.turned+=dt*Math.PI*2/WHEEL.period;
  if(w.leave&&w.turned>0.3&&atBottom(w.i))leaveWheel();
}
function wheelCamera(dt){
  const w=player.wheel;gondolaSeat(w.i,_pirW);
  if(w.view==='in'){camera.position.set(_pirW.x,_pirW.y+1.5,_pirW.z);const p=clamp(cam.pitch,-1.2,1.1);
    _pirT.set(camera.position.x-Math.sin(cam.yaw)*Math.cos(p),camera.position.y-Math.sin(p),camera.position.z-Math.cos(cam.yaw)*Math.cos(p));camera.lookAt(_pirT);}
  else{const p=Math.max(0.02,cam.pitch),d=46;_pirT.set(WHEEL.x,WHEEL.y,WHEEL.z);
    _pirW.set(_pirT.x+Math.sin(cam.yaw)*Math.cos(p)*d,_pirT.y+Math.sin(p)*d,_pirT.z+Math.cos(cam.yaw)*Math.cos(p)*d);
    camera.position.lerp(_pirW,1-Math.exp(-dt*6));camera.lookAt(_pirT);}
  if(Math.abs(camera.fov-62)>0.05){camera.fov=lerp(camera.fov,62,0.1);camera.updateProjectionMatrix();}
}
function toggleWheelView(){const w=player.wheel;w.view=w.view==='in'?'out':'in';if(w.view==='out'){cam.yaw=Math.PI;cam.pitch=0.25;}else{cam.yaw=0;cam.pitch=-0.05;}}
export {PIER_CX,PIER_X,PIER_Y,PIER_NECK,PIER_FAIR,WHEEL,CAROUSEL,PIER,STRUCTS,WHEEL_FOCUS,nearPier,oQuad,beam,
  buildPier,_pirM,_pirQ,_pirS,_pirP,_pirE,updatePier,_sR,structRaised,nearWheelGate,gondolaAngle,atBottom,boardWheel,
  leaveWheel,wheelExit,gondolaSeat,_pirW,_pirT,wheelStep,wheelCamera,toggleWheelView};

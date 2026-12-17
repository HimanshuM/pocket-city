/* ---------- new world cities: the market square ---------- */
import {CH,rng} from './util.js';
import {leafTree} from './world.js';
import {bakePerson} from './cruise.js';
import {oBoxMake} from './collision.js';
import {seat} from './seats.js';
import {NRD,NRD_PVH,NRD_Y} from './nwroads.js';
/* Step P4 of docs/new-world-build.md, part 3 (2026-12-17): the middle of a city's market square (the grower's 'square':
   a ring road of radius K.plaza round the plan's middle, js/nwstreets.js). Laid out at the end of the city's job
   (nsqLayout, from ncyJob in js/nwcity.js, before its tiles are made again):
   - the ground inside the ring's inner pavement is levelled to the pavement's top (nsqLevel, last in nwH, js/nwland.js),
     so cars, people and the camera find it as it's drawn; paved in rings of stone setts and flags;
   - in the middle a clock tower (a stepped base, a sandstone shaft with string courses, four lit clock faces, an open
     belfry, a slate spire and a weather vane; solid);
   - an arc of market stalls on its north side (striped canopies, a counter of goods, a stallholder each); a ring of trees,
     lanterns, benches facing the tower (seats); bollards round the edge, too close for a car, so cars keep to the ring road.
   Each piece goes to the tile its middle is in (NSQ.tiles), drawn by nsqDraw (from nrdDraw, js/nwroads.js): no draw
   calls of its own. The walkers' city patches cross it (js/nwfolk.js, NSQ.list). */
const NSQ_SANDST=0xc9b48e,NSQ_DARK=0xa8946e,NSQ_SLATE=0x4b5058,NSQ_SETT=0x9a958c,NSQ_FLAG=0xbdb6a8;
const NSQ={list:[],tiles:new Map()};
const nsqPut=(x,z,it)=>{const k=Math.floor(x/CH)+','+Math.floor(z/CH);let L=NSQ.tiles.get(k);if(!L)NSQ.tiles.set(k,L=[]);L.push(it);};

// the ground levelled to the square's paving inside its inner pavement (called last in nwH, js/nwland.js); h the ground so far
function nsqLevel(x,z,h){for(const S of NSQ.list){const dx=x-S.x,dz=z-S.z;if(Math.abs(dx)>S.r+6||Math.abs(dz)>S.r+6)continue;const d=Math.hypot(dx,dz);
    if(d<S.r)return S.y;if(d<S.r+6)return Math.max(h,S.y-(d-S.r)*0.05);}  // (on under the pavement: no lower than a gentle fall from it)
  return h;}
// is (x, z) on a square's paving? (its height, or null)
function nsqAt(x,z){for(const S of NSQ.list){const d=Math.hypot(x-S.x,z-S.z);if(d<S.r)return S.y+0.02;}return null;}

function* nsqLayout(C){const E=NRD.roads.find(E=>E.city===C.name&&E.kind==='square');NSQ.list=NSQ.list.filter(S=>S.city!==C.name);
  for(const L of NSQ.tiles.values())for(let i=L.length-1;i>=0;i--)if(L[i].S&&L[i].S.city===C.name)L.splice(i,1);
  if(!E)return;const x=C.P.x,z=C.P.z;let R=1e9;for(const q of E.pts)R=Math.min(R,Math.hypot(q[0]-x,q[1]-z));
  const pv=Math.max(E.pv[0][0],E.pv[1][0]),yTop=E.y[0]+NRD_Y+NRD_PVH,S={city:C.name,x,z,r:R-E.C.hw-pv,y:yTop-0.03,R};NSQ.list.push(S);
  const r=rng(4471),put=(px,pz,it)=>{it.S=S;nsqPut(px,pz,it);},ri=S.r;
  // paving: rings of quads, setts and flags in turn, a dark band round the tower's base
  const NA=72;for(let k=0;k*2<ri;k++){const r0=k*2,r1=Math.min(ri,k*2+2),col=k===3||r1>=ri-7&&r0<ri-5?NSQ_SETT:NSQ_FLAG;
    for(let a=0;a<NA;a+=4){const a0=a/NA*Math.PI*2,a1=(a+4)/NA*Math.PI*2,am=(a0+a1)/2,rm=(r0+r1)/2;put(x+Math.cos(am)*rm,z+Math.sin(am)*rm,{k:'pave',r0,r1,a0,a1,col});}}
  yield 'square paving';
  put(x,z,{k:'tower'});
  // stalls: an arc on the north side (-z), facing the middle, 9 m to 16 m out of it, each its colours
  const STR=[[0xc23a32,0xf2efe6],[0x2f6b3e,0xf2efe6],[0x2a4f86,0xf2efe6],[0xd99a2b,0xf6f0dc],[0x7a3a6a,0xf2efe6]];
  // (two arcs facing each other across an aisle: the outer facing in, the inner facing out)
  for(const [d,n,span,sg] of [[22,11,1.25,-1],[14.5,6,1.0,1]])for(let i=0;i<n;i++){const a=-Math.PI/2+(i/(n-1)-0.5)*2*span,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
    put(px,pz,{k:'stall',x:px,z:pz,fx:sg*Math.cos(a),fz:sg*Math.sin(a),c:STR[(i+(sg>0?2:0))%STR.length],g:i+(sg>0?1:0),seed:Math.floor(r()*1e6)});}
  // trees round the edge (not by the stalls), lanterns between them, benches facing the tower
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2+0.13;if(Math.sin(a)<-0.55)continue;const d=ri-4.5,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;put(px,pz,{k:'tree',x:px,z:pz,s:0.95+r()*0.3,g:[0x4f7a34,0x5c8a3a,0x46703a][i%3]});}
  for(const a of [0.15,0.95,1.38,1.8,2.62]){const d=21,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;put(px,pz,{k:'tree',x:px,z:pz,s:0.9+r()*0.25,g:[0x4f7a34,0x5c8a3a,0x46703a][Math.floor(r()*3)]});}  // (an inner ring on the south side)
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2+0.4,d=ri-9,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;put(px,pz,{k:'lamp',x:px,z:pz});}
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2+0.2;if(Math.sin(a)<-0.6)continue;const d=11,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;put(px,pz,{k:'bench',x:px,z:pz,fx:-Math.cos(a),fz:-Math.sin(a)});}
  // bollards round the edge, 1.5 m apart
  {const n=Math.round(ri*Math.PI*2/1.5);for(let i=0;i<n;i++){const a=i/n*Math.PI*2,d=ri-0.35,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;put(px,pz,{k:'bollard',x:px,z:pz});}}
  yield 'square';}

// (from nrdDraw, js/nwroads.js) the squares' pieces in tile key; v(x, y, z) world -> the tile's own, wq a face wound to face n
function nsqDraw(key,P,G,boxes,hl,gl,seats,v,wq){const L=NSQ.tiles.get(key);if(!L)return;
  const gq=(q,n,col)=>{const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)q=[q[0],q[3],q[2],q[1]];G.quad(q,n,col);};
  for(const it of L){const S=it.S,y=S.y+0.02;
    if(it.k==='pave'){const {r0,r1,a0,a1,col}=it;for(let a=0;a<4;a++){const b0=a0+(a1-a0)*a/4,b1=a0+(a1-a0)*(a+1)/4,p=(r,b)=>v(S.x+Math.cos(b)*r,y,S.z+Math.sin(b)*r);
        wq([p(r0,b0),p(r1,b0),p(r1,b1),p(r0,b1)],[0,1,0],(Math.floor(b0*12)+Math.floor(r0))%2?col:(col===NSQ_FLAG?0xb9b2a4:0x96918a));}continue;}
    if(it.k==='tower'){nsqTower(S,P,G,boxes,hl,gl,v,wq,gq);continue;}
    if(it.k==='stall'){nsqStall(it,y,P,boxes,v,wq);continue;}
    if(it.k==='tree'){const [lx,,lz]=v(it.x,0,it.z);P.cyl(lx,y,lz,0.75,0.35,0x8a8478,10,0.7);leafTree(P,lx,y+0.3,lz,it.s,it.g);boxes.push([it.x-0.7,it.z-0.7,it.x+0.7,it.z+0.7,y+3,y-1]);continue;}
    if(it.k==='lamp'){const [lx,,lz]=v(it.x,0,it.z),D=0x23302b;P.cyl(lx,y,lz,0.2,0.5,D,8,0.15);P.cyl(lx,y+0.5,lz,0.08,3.6,D,8,0.06,{top:false});P.box(lx,y+4.1,lz,0.34,0.05,0.34,D);
      G.box(lx,y+4.15,lz,0.32,0.55,0.32,0xfff1d0);P.cyl(lx,y+4.7,lz,0.32,0.22,D,8,0.05);hl.push(it.x,y+4.3,it.z,15,0.45);gl.push(it.x,y+4.4,it.z,1.3,1,0.9,0.7);
      boxes.push([it.x-0.15,it.z-0.15,it.x+0.15,it.z+0.15,y+3,y-1]);continue;}
    if(it.k==='bench'){const {x,z,fx,fz}=it,ux=-fz,uz=fx;for(const a of [-0.8,0.8]){const [bx,,bz]=v(x+ux*a,0,z+uz*a);P.box(bx,y,bz,0.1,0.45,0.42,0x2a2f33);}
      const q=(a,b,h)=>v(x+ux*a+fx*b,h,z+uz*a+fz*b);
      for(const b of [-0.15,0,0.15])wq([q(-1,b-0.06,y+0.45),q(1,b-0.06,y+0.45),q(1,b+0.06,y+0.45),q(-1,b+0.06,y+0.45)],[0,1,0],0x7a5232);
      wq([q(-1,-0.24,y+0.55),q(1,-0.24,y+0.55),q(1,-0.24,y+0.9),q(-1,-0.24,y+0.9)],[fx,0,fz],0x7a5232);wq([q(-1,-0.25,y+0.55),q(1,-0.25,y+0.55),q(1,-0.25,y+0.9),q(-1,-0.25,y+0.9)],[-fx,0,-fz],0x6a4628);
      seat({seats},x-ux*0.9,z-uz*0.9,x+ux*0.9,z+uz*0.9,y+0.45,fx,fz);boxes.push(oBoxMake(x,z,Math.atan2(-uz,ux),1,0.3,y+0.5,y-1));continue;}
    if(it.k==='bollard'){const [lx,,lz]=v(it.x,0,it.z);P.cyl(lx,y,lz,0.12,0.8,0x2b3034,8,0.1);P.cyl(lx,y+0.8,lz,0.13,0.08,0xb59a4a,8,0.06);boxes.push([it.x-0.13,it.z-0.13,it.x+0.13,it.z+0.13,y+0.9,y-1]);continue;}}}

// the clock tower in the square's middle: a stepped base, a shaft in courses, clock faces lit at night, an open belfry, a spire
function nsqTower(S,P,G,boxes,hl,gl,v,wq,gq){const y=S.y+0.02,[cx,,cz]=v(S.x,0,S.z);
  for(let s=0;s<3;s++){const w=4.4-s*0.5;P.box(cx,y+s*0.25,cz,w,0.25,w,s%2?NSQ_DARK:0xb8a682);}
  const y0=y+0.75,H=11,W=1.6;P.box(cx,y0,cz,W,H,W,NSQ_SANDST);
  // (string courses, a plinth, buttress-like corners)
  for(const h of [0,3.8,7.6])P.box(cx,y0+h,cz,W+0.12,0.3,W+0.12,NSQ_DARK);
  for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])P.box(cx+a*(W-0.15),y0,cz+b*(W-0.15),0.28,H,0.28,0xbfa982);
  // (a door, its arch dark; windows up the shaft)
  for(const [fx,fz] of [[0,1],[0,-1],[1,0],[-1,0]]){const ox=cx+fx*(W+0.01),oz=cz+fz*(W+0.01),q=(a,h)=>[ox+fz*a,h,oz-fx*a];
    if(fz===1)wq([q(-0.55,y0+0.3),q(0.55,y0+0.3),q(0.55,y0+2.4),q(-0.55,y0+2.4)],[fx,0,fz],0x3a2a1c);
    for(const h of [4.4,8.2])wq([q(-0.25,y0+h),q(0.25,y0+h),q(0.25,y0+h+1.6),q(-0.25,y0+h+1.6)],[fx,0,fz],0x2b2f36);}
  // the clock stage, wider, with a face on each side (lit white at night, a dark ring, hands at ten past ten)
  const yc=y0+H,Wc=1.95;P.box(cx,yc,cz,Wc,3.2,Wc,NSQ_SANDST);P.box(cx,yc,cz,Wc+0.1,0.25,Wc+0.1,NSQ_DARK);P.box(cx,yc+3.2,cz,Wc+0.15,0.3,Wc+0.15,NSQ_DARK);
  for(const [fx,fz] of [[0,1],[0,-1],[1,0],[-1,0]]){const ox=cx+fx*(Wc+0.02),oz=cz+fz*(Wc+0.02),hy=yc+1.6,R=1.25,n=[fx,0,fz],q=(a,h,o=0)=>[ox+fz*a+fx*o,h,oz-fx*a+fz*o];
    for(let i=0;i<16;i++){const t0=i/16*Math.PI*2,t1=(i+1)/16*Math.PI*2;gq([q(0,hy),q(Math.cos(t0)*R,hy+Math.sin(t0)*R),q(Math.cos(t1)*R,hy+Math.sin(t1)*R),q(Math.cos(t1)*R,hy+Math.sin(t1)*R)],n,0xfff6dc);
      wq([q(Math.cos(t0)*R,hy+Math.sin(t0)*R,0.01),q(Math.cos(t0)*(R+0.14),hy+Math.sin(t0)*(R+0.14),0.01),q(Math.cos(t1)*(R+0.14),hy+Math.sin(t1)*(R+0.14),0.01),q(Math.cos(t1)*R,hy+Math.sin(t1)*R,0.01)],n,0x1e2226);}
    for(const [ang,len,w] of [[Math.PI/2-Math.PI*2*(10.17/12),0.7,0.07],[Math.PI/2-Math.PI*2*(2/12),1.05,0.05]]){const ux=Math.cos(ang),uy=Math.sin(ang),px=-uy*w,py=ux*w;
      wq([q(px,hy+py,0.03),q(-px,hy-py,0.03),q(ux*len-px,hy+uy*len-py,0.03),q(ux*len+px,hy+uy*len+py,0.03)],n,0x14171a);}
    gl.push(S.x+fx*(Wc+0.3),hy,S.z+fz*(Wc+0.3),2.2,1,0.95,0.8);}
  // the belfry: four corner piers, open between them, a bell; then the spire
  const yb=yc+3.5;for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])P.box(cx+a*1.45,yb,cz+b*1.45,0.4,2.8,0.4,NSQ_SANDST);
  P.box(cx,yb,cz,1.3,0.15,1.3,NSQ_DARK);P.cyl(cx,yb+0.9,cz,0.55,1.1,0x8a6a2a,10,0.25);P.box(cx,yb+2.8,cz,Wc+0.05,0.4,Wc+0.05,NSQ_DARK);
  const ys=yb+3.2;P.cyl(cx,ys,cz,2.6,7.5,NSQ_SLATE,4,0.05);P.tube(cx,ys+7.4,cz,cx,ys+8.6,cz,0.04,0.04,0x2a2a2a,4);P.box(cx,ys+8.2,cz,0.5,0.04,0.04,0x2a2a2a);P.box(cx,ys+8.2,cz,0.04,0.04,0.5,0x2a2a2a);
  hl.push(S.x,yc-0.5,S.z,16,0.35);
  boxes.push([S.x-2.3,S.z-2.3,S.x+2.3,S.z+2.3,y+0.5,y-1],[S.x-W,S.z-W,S.x+W,S.z+W,ys+8,y-1]);}
// a market stall facing (fx, fz): four posts, a striped canopy sloping to the front, a counter of goods, its holder behind it
function nsqStall(it,y,P,boxes,v,wq){const {x,z,fx,fz,c}=it,ux=-fz,uz=fx,W=1.5,D=1.1,r=rng(it.seed);
  const at=(a,b,h)=>v(x+ux*a+fx*b,h,z+uz*a+fz*b);
  for(const [a,b] of [[-W,-D],[W,-D],[-W,D],[W,D]]){const [px,py,pz]=at(a,b,y);P.box(px,py,pz,0.05,b<0?2.6:2.2,0.05,0x5a4a3a);}
  // (the canopy in stripes from back to front, its valance along the front)
  const k=8;for(let i=0;i<k;i++){const a0=-W-0.15+(2*W+0.3)*i/k,a1=-W-0.15+(2*W+0.3)*(i+1)/k,col=c[i%2];
    for(const n of [[0,1,0],[0,-1,0]])wq([at(a0,-D-0.15,y+2.6),at(a1,-D-0.15,y+2.6),at(a1,D+0.25,y+2.2),at(a0,D+0.25,y+2.2)],n,col);
    wq([at(a0,D+0.25,y+2.2),at(a1,D+0.25,y+2.2),at(a1,D+0.25,y+1.95),at(a0,D+0.25,y+1.95)],[fx,0,fz],col);}
  // (the counter: a trestle with a cloth, crates of goods on it)
  const cq=(a0,a1,b0,b1,h,col,n)=>wq([at(a0,b0,h),at(a1,b0,h),at(a1,b1,h),at(a0,b1,h)],n||[0,1,0],col);
  cq(-W+0.1,W-0.1,D-0.7,D-0.05,y+0.85,0xeae3d0);wq([at(-W+0.1,D-0.05,y+0.2),at(W-0.1,D-0.05,y+0.2),at(W-0.1,D-0.05,y+0.85),at(-W+0.1,D-0.05,y+0.85)],[fx,0,fz],0xeae3d0);
  const GOODS=[[0xd8402a,0xe8c23a,0x5a9a3a],[0xe07a2a,0x8a3a6a,0xd8d0a0],[0x4a7a3a,0x8ab84a,0xc8a050]][it.g%3];
  for(let i=0;i<4;i++){const a=-W+0.5+i*(2*W-1)/3,[gx,,gz]=at(a,D-0.38,0);P.box(gx,y+0.85,gz,0.32,0.12,0.24,0x8a6a42);P.blob(gx,y+0.95,gz,0.28,0.12,0.2,GOODS[i%3],{seg:6,rings:3,lump:0.3});}
  {const [hx,,hz]=at((r()-0.5)*1.2,-0.4,0);bakePerson(P,hx,y,hz,fx,fz,'stand',r,false);}
  boxes.push(oBoxMake(x+fx*(D-0.38),z+fz*(D-0.38),Math.atan2(-uz,ux),W,0.4,y+0.9,y-1));
  for(const [a,b] of [[-W,-D],[W,-D],[-W,D],[W,D]]){const px=x+ux*a+fx*b,pz=z+uz*a+fz*b;boxes.push([px-0.07,pz-0.07,px+0.07,pz+0.07,y+2.2,y-1]);}}
export {NSQ_SANDST,NSQ_DARK,NSQ_SLATE,NSQ_SETT,NSQ_FLAG,NSQ,nsqPut,nsqLevel,nsqAt,nsqLayout,nsqDraw,nsqTower,nsqStall};

/* ---------- the town kit: cottages, terraces and their gardens, each street side in its own frame ---------- */
import {BRICK_COLS,CAR_COLS,GREENS,HOUSE_PAL,ROOF_PAL,hash2,pick,rng,shade} from './util.js';
import {door,leafTree,shrub,solid,solidUp} from './world.js';
import {CHIM_COLS} from './details.js';
import {oBoxMake} from './collision.js';
import {makeCar,pickCarType,placeCar} from './cars.js';
import {aoRect} from './contact.js';
import {trFace,trRail} from './trim.js';
import {FR_CREAM,FR_DOORS,frKit,frPlinth,frShops} from './fronts.js';
import {twFrame} from './index.js';  // (files loaded later: index.js runs every module in order)
/* A town isn't a small city: its houses stand close to the street in rows, behind little front gardens with a wall,
   a hedge or a fence and a gate, with long narrow gardens behind (sheds, vegetable beds, washing lines, apple trees).
   Everything here is built in a frame of its own (tkKit: u across, v toward the street; the street's edge is v 0 and
   the houses stand at negative v), turned and moved into place with twFrame (js/v2town.js), so the same builders work
   on a grid block's four sides (townHomes below) and at any angle on the new islands. Nothing here asks which block
   or city it's in: a builder gets its frame, its sizes and its own random numbers (K.r, from the row's place). */
const TK_Y=0.2,TK_SOIL=0x5a4636,TK_FENCE=0x8a6a48,TK_STONE=0xa9a59b,TK_BINS=[0x3d6b4a,0x4a4f57,0x2f5d8a,0x6b4a3a];
const TK_BLOOMS=[0xd8362f,0xe86aa0,0xe8b830,0xf2f2f2,0x9a5fd0,0xf08a2a,0x6aa0e8];
// a frame at (x, z) in block or tile k, turned by h (0: the street is toward +z); r: its random numbers
function tkKit(k,x,z,h,r){const c=Math.cos(h),s=Math.sin(h),W=(u,v)=>[x+u*c+v*s,z-u*s+v*c],sq=Math.abs(s)<1e-6||Math.abs(c)<1e-6,side=Math.abs(s)>0.5;
  return {k,B:k.B,P:k.P,G:k.G,r,h,W,
    // (solid: half sizes hu x hv round (u, v), up to top, from bot if given; square to the grid a plain box, else a turned one)
    sol(u,v,hu,hv,top,bot){const [X,Z]=W(u,v);if(!sq){k.boxes.push(oBoxMake(k.ox+X,k.oz+Z,h,hu,hv,top,bot));return;}
      const a=side?hv:hu,b=side?hu:hv;if(bot===undefined)solid(k,X,Z,a,b,top);else solidUp(k,X,Z,a,b,top,bot);
      if(k.P.ao&&top>0.9&&bot===undefined&&Math.min(a,b)>1)aoRect(k.P.ao,X-a,Z-b,X+a,Z+b,top);},  // (a building darkens the ground round its foot: js/contact.js)
    door(u,v,kind,floors){const [X,Z]=W(u,v);return door(k,X,Z,Math.round(s*1e6)/1e6,Math.round(c*1e6)/1e6,kind,floors);},
    smoke(u,y,v){const [X,Z]=W(u,v);(k.chimneys||(k.chimneys=[])).push(k.ox+X,y,k.oz+Z);},
    // a car parked at (u, v), its nose turned hd from facing away from the street
    car(u,v,hd){const [X,Z]=W(u,v),cr=makeCar(pick(CAR_COLS,r),pickCarType(r));if(cr.T.bike)return;placeCar(cr,k.ox+X,k.oz+Z,h+hd);k.cars.push(cr);},
    run(f){twFrame([k.B,k.P,k.G],x,z,h,f);}};}
// a tree in the frame (not one of the block's own: no r() of the block's)
function tkTree(K,u,v,s){leafTree(K.P,u,TK_Y,v,s,pick(GREENS,K.r));K.sol(u,v,0.25*s,0.25*s,TK_Y+4*s);}
/* a boundary from (u0, v0) to (u1, v1), along u or along v. kind: 'wall' (brick, a coping), 'stone', 'hedge',
   'picket' (white palings), 'rail' (iron railings on a dwarf wall), 'fence' (tall boards). gaps: [[t0, t1], ...]
   metres along it left open (gates, drives); piers: gate piers at a gap's sides (walls) */
function tkBound(K,u0,v0,u1,v1,kind,col,gaps=[]){const {P}=K,alongU=Math.abs(u1-u0)>=Math.abs(v1-v0),L=alongU?u1-u0:v1-v0,sg=Math.sign(L)||1,len=Math.abs(L);
  const pt=t=>alongU?[u0+sg*t,v0]:[u0,v0+sg*t],G=gaps.slice().sort((a,b)=>a[0]-b[0]),n=alongU?[0,0,1]:[1,0,0];let t0=0;
  const piece=(a,b)=>{if(b-a<0.15)return;const [x0,z0]=pt(a),[x1,z1]=pt(b),cx=(x0+x1)/2,cz=(z0+z1)/2,l=b-a,bx=(th,h,c,y=TK_Y)=>P.box(cx,y,cz,alongU?l:th,h,alongU?th:l,c);
    let top=1;
    if(kind==='wall'){bx(0.24,0.78,col);bx(0.32,0.08,shade(TK_STONE,1.1),TK_Y+0.78);top=0.86;}
    else if(kind==='stone'){bx(0.36,0.9,col);top=0.9;}
    else if(kind==='hedge'){bx(0.62,1.05,col);bx(0.5,0.1,shade(col,1.15),TK_Y+1.05);top=1.15;}
    else if(kind==='fence'){bx(0.06,1.7,col);bx(0.1,0.08,shade(col,0.8),TK_Y+1.7);top=1.78;}
    else{const y=kind==='rail'?TK_Y+0.34:TK_Y+0.04,A=[Math.min(x0,x1),y,Math.max(z0,z1)],B=[Math.max(x0,x1),y,Math.min(z0,z1)];if(kind==='rail')bx(0.26,0.34,TK_STONE);
      trRail(P,alongU?[A[0],y,z0]:[x0,y,A[2]],alongU?[B[0],y,z0]:[x0,y,B[2]],n,col,0);top=kind==='rail'?1.34:1.04;}  // (bars cut out by the props' shader: js/trim.js)
    K.sol(cx,cz,alongU?l/2:0.12,alongU?0.12:l/2,TK_Y+top);};
  const pier=t=>{if(kind!=='wall'&&kind!=='stone'&&kind!=='rail')return;const [x,z]=pt(t);P.box(x,TK_Y,z,0.4,1.12,0.4,kind==='rail'?TK_STONE:col);P.box(x,TK_Y+1.12,z,0.48,0.08,0.48,shade(TK_STONE,1.1));};
  for(const [a,b] of G){piece(t0,Math.max(t0,a));if(a>0.2&&a<len-0.2)pier(a);if(b>0.2&&b<len-0.2)pier(b);t0=Math.max(t0,b);}
  piece(t0,len);}
// flowers: a strip of soil from (u0, v) to (u1, v), dv deep, with clumps of colour
function tkBorder(K,u0,u1,v,dv,n){const {P,r}=K;P.box((u0+u1)/2,TK_Y+0.06,v,u1-u0,0.05,dv,TK_SOIL);
  for(let i=0;i<n;i++){const u=u0+(i+0.5)*(u1-u0)/n,s=0.4+r()*0.25;P.blob(u,TK_Y+0.08,v,s,s*0.75,Math.min(dv,s),r()<0.3?0x4f8a43:pick(TK_BLOOMS,r),{seg:5,rings:3,dark:0.75});}}
/* a cottage door in the wall F (a frame from frKit) at a along it: a painted door, its frame, a step, a lamp, and a
   porch (0 a stone lintel, 1 a flat hood on brackets, 2 a little gabled roof on posts) */
function tkDoor(K,FK,a,o){const {slab,face,text,P,G,at}=FK,r=K.r,y0=TK_Y,hw=0.47,yd=2.28,dc=o.door??pick(FR_DOORS,r),trim=o.trim,jw=0.11,jo=0.08;
  slab(P,a-hw-jw,a-hw,y0,yd+jw,0,jo,trim,'flr');slab(P,a+hw,a+hw+jw,y0,yd+jw,0,jo,trim,'flr');slab(P,a-hw,a+hw,yd,yd+jw,0,jo,trim,'fb');
  face(P,a-hw,a+hw,y0,yd,0.035,dc);
  if(r()<0.5){for(const [p,q,c,d] of [[-0.36,-0.05,0.3,1.0],[0.05,0.36,0.3,1.0],[-0.36,-0.05,1.15,1.95],[0.05,0.36,1.15,1.95]])face(P,a+p,a+q,y0+c,y0+d,0.043,shade(dc,0.8));}  // four panels,
  else{face(P,a-0.36,a+0.36,y0+0.3,y0+1.05,0.043,shade(dc,0.8));face(G,a-0.3,a+0.3,y0+1.3,y0+1.9,0.043,0xcabd98);face(P,a-0.015,a+0.015,y0+1.3,y0+1.9,0.048,dc);}  // or a glazed top
  slab(P,a+0.33,a+0.38,1.2,1.32,0.04,0.085,0xc9a84a,'flr');face(P,a-0.13,a+0.13,1.02,1.06,0.046,0xc9a84a);
  slab(P,a-hw-0.25,a+hw+0.25,y0,y0+0.07,0,0.45,0xa9a59b,'ftlr');
  const [dx,,dz]=at(a,0,0);
  if(o.porch===1){slab(P,a-0.95,a+0.95,yd+jw+0.1,yd+jw+0.2,0,0.7,trim,'ftblr');for(const s of [-1,1])slab(P,a+s*0.8-0.04,a+s*0.8+0.04,yd-0.25,yd+jw+0.1,0,0.45,trim,'fblr');}
  else if(o.porch===2){for(const s of [-1,1])P.box(dx+s*0.82,y0,dz+1.02,0.11,yd+0.12,0.11,trim);P.roof(dx,y0+yd+0.12,dz+0.6,2.05,0.62,1.3,o.roof,false,trim);P.box(dx,y0+yd+0.04,dz+0.6,1.9,0.08,1.2,trim);}
  else slab(P,a-hw-jw-0.12,a+hw+jw+0.12,yd+jw,yd+jw+0.16,0,0.1,trim,'ftblr');
  const la=a+(r()<0.5?-1:1)*(hw+jw+0.3);slab(P,la-0.05,la+0.05,2.02,2.12,0,0.14,0x24272c,'ftblr');face(G,la-0.05,la+0.05,1.84,2.02,0.1,0xffe9b8);slab(G,la-0.05,la+0.05,1.84,2.02,0.04,0.1,0xffe9b8,'lr');
  if(o.num){const pa=a-(la-a);face(P,pa-0.13,pa+0.13,1.62,1.82,0.012,0x24272c);text(G,String(o.num),pa,1.665,0.02,0.022,FR_CREAM);}}
/* a house, or a terrace of them under one roof: its front wall from u0, w wide, at v = vf, d deep, floors high.
   o: {fs, col (the wall's style and colour), roof, across (the ridge runs front to back: a gable to the street), rh,
       doors: [metres along the front wall], porch, trim, chim: [u, ...] stacks along the ridge, num: the first number}
   Each door is a real one ('house': js/interiors.js) with a window box or two beside it. Returns its box. */
function tkHouse(K,u0,vf,w,d,floors,o){const {B,P,r}=K,h=floors*3.5,uc=u0+w/2,vc=vf-d/2,rh=o.rh||1.7+r()*0.8,y1=TK_Y+h;
  B.box(uc,TK_Y,vc,w,h,d,o.col,o.fs);P.roof(uc,y1,vc,w+0.6,rh,d+0.6,o.roof,!o.across,o.col);K.sol(uc,vc,w/2,d/2,y1+rh);frPlinth(P,uc,vc,w,d,o.fs,o.col);
  for(const cu of o.chim||[]){const cc=CHIM_COLS[Math.floor(r()*CHIM_COLS.length)],top=y1+rh+0.55,cv=o.across?vc+(r()<0.5?-1:1)*d*0.2:vc,x=o.across?uc:cu;
    P.box(x,y1+rh*0.35,cv,0.75,top-y1-rh*0.35,0.6,cc);P.box(x,top,cv,0.88,0.12,0.72,shade(cc,0.8));for(const s of [-0.17,0.17])P.cyl(x+s,top+0.12,cv,0.1,0.3,0xb8653f,6,0.085);K.smoke(x,top+0.5,cv);}
  const FK=frKit(K.k,trFace(uc,vc,w,d,2)),win=o.fs==='classic'?[2.5,0.375]:o.fs==='brick'?[1.75,0.375]:[1.5,0.75];
  (o.doors||[]).forEach((a,i)=>{tkDoor(K,FK,a,{...o,door:undefined,num:o.num?o.num+i*2:0,porch:o.porch??0});K.door(u0+a,vf,'house',Math.min(2,floors));});
  // a window box under some ground-floor windows (the bays no door stands in), a climber up the wall now and then
  for(let b=0;b*4+3.9<=w+0.01;b++){const c=b*4+2;if((o.doors||[]).some(a=>Math.abs(a-c)<1.6))continue;
    if(r()<0.4){const y=TK_Y+win[1],hw=win[0]/2-0.12;FK.slab(P,c-hw,c+hw,y-0.2,y-0.03,0.02,0.2,r()<0.5?0x7a4b32:0x3d5a45,'fblr');
      const fc=pick(TK_BLOOMS,r);for(let i=0;i<3;i++)P.blob(u0+c+(i-1)*hw*0.62,y-0.06,vf+0.11,hw*0.6,0.24,0.2,i===1&&r()<0.5?0x4f8a43:fc,{seg:5,rings:3,dark:0.8});}}
  if(r()<0.22&&w>=8){const a=4+(r()<0.5?-1:1)*0.05,g=0x4c8540;P.blob(u0+a,TK_Y,vf+0.04,1.0,Math.min(h-0.4,3.2+r()*2.5),0.14,g,{seg:6,rings:5,lump:0.3,dark:0.8});}
  return {uc,vc,w,d,h,rh};}
// a garden shed, its door toward +v
function tkShed(K,u,v){const {P,r}=K,c=pick([0x7a5a3c,0x5d6b4a,0x6b5a48,0x8a6a48],r);P.box(u,TK_Y,v,2.1,1.9,1.7,c);P.roof(u,TK_Y+1.9,v,2.4,0.55,2.0,0x4a4640,true,c);P.box(u-0.3,TK_Y,v+0.86,0.75,1.7,0.04,shade(c,0.75));K.sol(u,v,1.05,0.85,TK_Y+2.4);}
/* the garden behind a house, from u0 to u1 and from v0 (the house's back) to v1 (the plot's end, v1 < v0): a lawn
   and what a garden has, by its own roll: a shed, a vegetable bed, a washing line, an apple tree, a patio */
function tkBack(K,u0,u1,v0,v1){const {P,r}=K,w=u1-u0,dep=v0-v1,uc=(u0+u1)/2;if(w<2.5||dep<3)return;
  P.box(uc,TK_Y,(v0+v1)/2,w,0.06,dep,pick(GREENS,r));
  P.box(uc,TK_Y+0.06,v0-0.9,Math.min(w-0.6,3.2),0.03,1.6,0xb9b2a5);  // a patio by the back door
  const far=v1+1.3,side=r()<0.5?-1:1;let used=false;
  if(dep>6&&r()<0.6){tkShed(K,uc+side*(w/2-1.35),far);used=true;}
  if(dep>7&&r()<0.5){const bu=uc-side*(w/2-1.2)*(used?1:0.2),bw=Math.min(2.2,w-1),bl=Math.min(4,dep-5);  // a vegetable bed: rows of green
    P.box(bu,TK_Y+0.06,far+bl/2-0.4,bw,0.07,bl,TK_SOIL);for(let i=0;i<Math.floor(bl/0.7);i++)P.box(bu,TK_Y+0.13,far-0.1+i*0.7,bw-0.3,0.16+r()*0.2,0.18,r()<0.3?0x7aa83a:0x4f8a43);}
  if(dep>5&&w>3.4&&r()<0.5){const lv=v0-2.6-r()*1.5,a=u0+0.5,b=u1-0.5;  // a washing line between two posts
    for(const x of [a,b])P.box(x,TK_Y,lv,0.07,1.9,0.07,0x9a9a96);P.box(uc,TK_Y+1.86,lv,b-a,0.02,0.02,0xdedede);
    for(let i=0,m=2+Math.floor(r()*3);i<m;i++){const x=a+0.4+(b-a-0.8)*(i+0.5)/m,hh=0.5+r()*0.5;P.box(x,TK_Y+1.86-hh,lv,0.45+r()*0.3,hh,0.03,pick([0xf2f2ee,0xd94141,0x3f7fd9,0xf2b33d,0xe8e2d0,0x7cb85a],r));}}
  if(dep>8&&r()<0.45)tkTree(K,uc-side*(w/2-1.4),v1+dep*0.45,0.55+r()*0.2);}
/* the garden in front of a house: from u0 to u1, between the street's edge (v 0) and the house's front (vf < 0).
   kind, col: its boundary along the street; paths: [u, ...] where a path runs from a gate to a door; drive: [ua, ub]
   a drive left open (or none) */
function tkFront(K,u0,u1,vf,kind,col,paths,drive){const {P,r}=K,dep=-vf,uc=(u0+u1)/2;if(dep<0.9)return;
  const g=pick(GREENS,r),pc=pick([0xcfc7b8,0xa5694f,0xb9ad93,0x8e8a84],r);P.box(uc,TK_Y,vf/2,u1-u0,0.06,dep,dep<2.2&&r()<0.35?0xb9ad93:g);
  const gaps=paths.map(u=>[u-u0-0.55,u-u0+0.55]);if(drive){gaps.push([drive[0]-u0,drive[1]-u0]);P.box((drive[0]+drive[1])/2,TK_Y+0.06,vf/2,drive[1]-drive[0],0.03,dep,0x8e8a84);}
  for(const u of paths)P.box(u,TK_Y+0.06,vf/2,0.95,0.035,dep,pc);
  tkBound(K,u0,-0.14,u1,-0.14,kind,col,gaps);
  // flowers under the windows, a shrub, the bins
  const free=(a,b)=>!paths.some(u=>u>a-0.6&&u<b+0.6)&&!(drive&&drive[0]<b&&drive[1]>a);
  if(dep>1.6)for(let a=u0+0.3;a+1.4<u1;a+=2+r()*1.5){const b=Math.min(u1-0.3,a+1.2+r()*1.4);if(free(a,b)&&r()<0.6)tkBorder(K,a,b,vf+0.38,0.5,Math.max(2,Math.round((b-a)/0.55)));}
  if(dep>3&&r()<0.5){const u=u0+0.9+r()*(u1-u0-1.8);if(free(u-0.8,u+0.8))shrub(P,u,TK_Y+0.04,vf/2-0.2,0.5+r()*0.25,0x4c8540);}
  if(r()<0.55){const u=paths.length?paths[0]+(r()<0.5?-1:1)*1.15:uc;if(free(u-0.4,u+0.4)){const c=pick(TK_BINS,r);P.box(u,TK_Y+0.04,vf+0.42,0.5,0.95,0.6,c);P.box(u,TK_Y+0.99,vf+0.44,0.54,0.06,0.66,shade(c,0.8));}}}
/* one side of a street: houses in a row from u = -len/2 to len/2, their plots dep deep. o: {styles: the wall styles
   to pick from, brick, render: colours for each, roofs, kinds: what to build ('terrace', 'cots', 'semi', 'cottage',
   'villa') with each kind's share, num: the first house number}. Each group of houses gets its front garden, its
   boundary, the fences between its gardens and what's in them. */
function tkRow(K,len,dep,o){const {r,P}=K,groups=[];let tot=0,guard=0;
  const kinds=o.kinds,sum=kinds.reduce((a,q)=>a+q[1],0),roll=()=>{let t=r()*sum;for(const q of kinds){t-=q[1];if(t<=0)return q[0];}return kinds[0][0];};
  while(tot<len-4&&guard++<40){const rem=len-tot,kd=roll();let w=0,g={kd};
    if(kd==='terrace'){g.n=Math.min(Math.floor(rem/4),3+Math.floor(r()*4));w=g.n*4;}
    else if(kd==='cots'){g.n=Math.min(Math.floor(rem/8),1+Math.floor(r()*3));w=g.n*8;}
    else if(kd==='semi')w=16;else if(kd==='villa')w=12;else w=8;
    if(w<4||w>rem){if(rem<8)break;continue;}
    g.w=w;g.gap=kd==='terrace'||kd==='cots'?(r()<0.5?1.1:3.2):3.2;if(tot+w+g.gap>len)g.gap=Math.max(0,len-tot-w);groups.push(g);tot+=w+g.gap;}
  if(!groups.length)return;tot-=groups[groups.length-1].gap;groups[groups.length-1].gap=0;
  let u=-tot/2,num=o.num||1;const bk=pick(['wall','wall','hedge','picket','rail','stone'],r);
  groups.forEach((g,gi)=>{const brick=r()<(o.pBrick??0.5),fs=brick?'brick':r()<(o.pRender??0.2)?'classic':'house',roof=pick(o.roofs,r),trim=brick?0xe6e0d2:0xf4f1ea,u0=u,u1=u+g.w;
    const kind=r()<0.7?bk:pick(['wall','hedge','picket','rail','stone'],r),bcol=kind==='hedge'?pick([0x3d6b3a,0x477a3f,0x386334],r):kind==='picket'?0xf4f1ea:kind==='rail'?0x2b2e34:kind==='stone'?TK_STONE:brick?shade(pick(o.brick,r),0.92):0xb9b2a4;
    const back=(a,b,v0)=>{tkBack(K,a,b,v0,-dep+0.2);tkBound(K,a,v0,a,-dep+0.2,'fence',TK_FENCE);};
    if(g.kd==='terrace'){const vf=-(1.6+r()*1.6),d=8,fl=2,col=pick(o.brick,r),doors=[],chim=[];  // one long house, a door every 4 m
      for(let i=0;i<g.n;i++){doors.push(i*4+2);if(i)chim.push(u0+i*4);}
      tkHouse(K,u0,vf,g.w,d,fl,{fs:brick?'brick':'house',col:brick?col:pick(o.house,r),roof,doors,chim,trim,num,porch:r()<0.3?1:0});num+=g.n*2;
      for(let i=0;i<g.n;i++){const a=u0+i*4;tkFront(K,a,a+4,vf,kind,bcol,[a+2]);if(i)tkBound(K,a,vf,a,-0.3,kind==='hedge'?'hedge':'wall',bcol);back(a,a+4,vf-d);}}
    else if(g.kd==='cots'){for(let i=0;i<g.n;i++){const a=u0+i*8,vf=-(2+r()*2.2),d=8,fl=r()<0.8?2:1;  // cottages side by side, each its own colour and height
        tkHouse(K,a,vf,8,d,fl,{fs,col:brick?pick(o.brick,r):pick(o.house,r),roof:pick(o.roofs,r),doors:[4],chim:[a+(r()<0.5?0.6:7.4)],trim,num,porch:Math.floor(r()*3),rh:fl===1?2.6:0});num+=2;
        tkFront(K,a,a+8,vf,kind,bcol,[a+4]);if(i)tkBound(K,a,vf,a,-0.3,kind,bcol);back(a,a+8,vf-d);}}
    else{const semi=g.kd==='semi',vf=-(3.2+r()*2.4),d=8,fl=g.kd==='cottage'&&r()<0.3?1:2,col=brick?pick(o.brick,r):pick(o.house,r),across=!semi&&r()<0.3;  // a pair, a cottage or a villa, a drive beside it
      tkHouse(K,u0,vf,g.w,d,fl,{fs,col,roof,doors:semi?[4,12]:[g.w/2],chim:semi?[u0+8]:[u0+(r()<0.5?0.7:g.w-0.7)],trim,num,porch:1+Math.floor(r()*2),across,rh:fl===1?2.6:0});num+=semi?4:2;
      const drv=g.gap>=3?[u1,u1+g.gap]:null;tkFront(K,u0,u1+(drv?g.gap:0),vf,kind,bcol,semi?[u0+4,u0+12]:[u0+g.w/2],drv);
      if(drv&&r()<0.4)K.car(u1+g.gap/2,vf-1.5-r()*2,Math.PI);
      if(semi){back(u0,u0+8,vf-d);back(u0+8,u1,vf-d);}else back(u0,u1,vf-d);}
    if(g.gap>0.5&&g.gap<3)P.box(u1+g.gap/2,TK_Y,-dep/2,g.gap,0.05,dep,0xb9ad93);  // a passage through to the back
    u=u1+g.gap;});
  tkBound(K,u,-13.8,u,-dep+0.2,'fence',TK_FENCE);tkBound(K,-tot/2,-dep+0.1,tot/2,-dep+0.1,'fence',TK_FENCE);}
/* one side of a high street: shops with rooms over them and town houses in an unbroken row straight on the pavement,
   each its own width (4, 8 or 12 m), height, wall and roof, their yards behind. A shop's front is frShops' (js/fronts.js)
   and its door a real one. o as tkRow's, and pShop: the share that are shops; sx, sz: where it is, for the fronts' rolls */
function tkShopRow(K,len,dep,o){const {r,P,k}=K,items=[];let tot=0,lane=r()<0.6?1:0;
  while(tot<len-3.9){const rem=len-tot,q=r();let w=q<0.4?4:q<0.9?8:12;if(w>rem)w=rem>=8?8:4;if(lane&&tot>len*0.3&&r()<0.3&&rem>w+3.4){items.push({gap:3.2});tot+=3.2;lane=0;continue;}items.push({w});tot+=w;}
  let u=-tot/2;P.box(0,TK_Y,-dep/2-4,tot,0.04,dep-8,0xa9a59b);  // the yards' paving
  for(const it of items){if(it.gap){P.box(u+1.6,TK_Y,-dep/2,3.2,0.05,dep,0x8e8a84);u+=3.2;continue;}
    const w=it.w,fl=r()<0.3?3:2,brick=r()<(o.pBrick??0.5),fs=brick?'brick':r()<0.5?'classic':'house',col=brick?pick(o.brick,r):pick(o.house,r),roof=pick(o.roofs,r),shop=r()<(o.pShop??0.7),vf=shop?-0.3:-1.1,d=9;
    const chim=[u+(r()<0.5?0.5:w-0.5)];
    if(shop){tkHouse(K,u,vf,w,d,fl,{fs,col,roof,chim});const dr=K.door(u+w/2,vf,'shop'),[X,Z]=K.W(u+w/2,vf);frShops(k,frKit(k,trFace(u+w/2,vf-d/2,w,d,2)),dr,fs,col,k.ox+X,k.oz+Z);}
    else{tkHouse(K,u,vf,w,d,fl,{fs,col,roof,chim,doors:[w/2],trim:brick?0xe6e0d2:0xf4f1ea,num:o.num+Math.floor(r()*40)*2,porch:r()<0.5?1:0});
      P.box(u+w/2,TK_Y,vf/2,w,0.05,-vf,0x9a968c);tkBound(K,u,-0.14,u+w,-0.14,'rail',0x2b2e34,[[w/2-0.6,w/2+0.6]]);}
    // the yard behind: a wall between neighbours, an outhouse or bins
    tkBound(K,u,vf-d,u,-dep+0.2,'wall',shade(pick(o.brick,r),0.9));if(r()<0.5)tkShed(K,u+w/2+(r()-0.5)*(w-2.6),-dep+1.3);
    if(r()<0.6){const c=pick(TK_BINS,r);P.box(u+0.6,TK_Y,vf-d-0.5,0.5,0.95,0.6,c);P.box(u+0.6,TK_Y+0.95,vf-d-0.5,0.54,0.06,0.66,shade(c,0.8));}
    u+=w;}
  tkBound(K,-tot/2,-dep+0.1,tot/2,-dep+0.1,'wall',shade(o.brick[0],0.85),[[tot*0.4,tot*0.4+3]]);}
/* a town's high street block on the street grid: shops and town houses along all four sides, and in the middle a
   yard to park in with a tree or two */
function townShops(k,C){const {P}=k,r0=rng(hash2(Math.round(k.ox)-41,Math.round(k.oz)+53)),ns=r0()<0.5,L=60,D=14,o=tkPal(C);
  for(let s=0;s<4;s++){const long=(s%2===0)===ns,len=long?L:L-2*D-1,h=s*Math.PI/2,x=s===1?30:s===3?-30:0,z=s===0?30:s===2?-30:0;
    const K=tkKit(k,x,z,h,rng(hash2(Math.round(k.ox+x)*7+s,Math.round(k.oz+z)*3-s)));
    K.run(()=>tkShopRow(K,len,D,{...o,pShop:0.72,num:1+s*40}));}
  const m=L-2*D-2;P.box(0,TK_Y,0,m,0.05,m,0x6b6f76);for(let i=-2;i<=2;i++)P.box(i*2.6,TK_Y+0.05,-m/2+2.6,0.1,0.01,4.6,0xe8e8e8);  // a car park: bays along one side
  for(let i=-2;i<2;i++)if(r0()<0.5){const c=makeCar(pick(CAR_COLS,r0),pickCarType(r0));if(!c.T.bike){placeCar(c,k.ox+i*2.6+1.3,k.oz-m/2+2.6,r0()<0.5?0:Math.PI);k.cars.push(c);}}
  for(const [x,z] of [[-m/2+2,m/2-2],[m/2-2,m/2-2]]){leafTree(P,x,TK_Y,z,0.8+r0()*0.3,pick(GREENS,r0));solid(k,x,z,0.25,0.25,4);}}
// what a town's walls and roofs are made of, from its palette (js/worldplan.js, PALS in js/util.js)
const tkPal=C=>{const north=C.pal==='north',soft=C.pal==='warm'||C.pal==='garden';
  return {brick:north?[0xb5604a,0xa85a48,0x9c5c4c,0xc0705a]:BRICK_COLS,house:HOUSE_PAL,roofs:ROOF_PAL,pBrick:north?0.75:soft?0.2:0.5,pRender:soft?0.5:0.2};};
/* a town's block of homes on the street grid: a row of houses along each of its four sides (the two longer rows
   opposite each other, by the block's roll), and in the middle a green with a tree or two, or allotments.
   C: the town (its palette picks the walls: js/worldplan.js) */
function townHomes(k,C){const {P}=k,r0=rng(hash2(Math.round(k.ox)+17,Math.round(k.oz)-29)),ns=r0()<0.5,L=60,D=21;
  const o=tkPal(C);
  const inner=r0()<0.55?[['terrace',3],['cots',3],['semi',1],['cottage',1]]:[['semi',3],['cottage',2],['villa',2],['cots',2]];
  // (sides: 0 the street to +z, 1 to +x, 2 to -z, 3 to -x; long rows on two opposite sides, short ones between them)
  for(let s=0;s<4;s++){const long=(s%2===0)===ns,len=long?L:L-2*D-1,h=s*Math.PI/2,x=s===1?30:s===3?-30:0,z=s===0?30:s===2?-30:0;
    const K=tkKit(k,x,z,h,rng(hash2(Math.round(k.ox+x)*3+s,Math.round(k.oz+z)*5-s)));
    K.run(()=>tkRow(K,len,long?D:D-2,{...o,kinds:inner,num:1+s*40+Math.floor(K.r()*20)*2}));}
  // the middle: a green with trees and a bench, or allotments
  const mw=ns?L-2*D-1:17,md=ns?17:L-2*D-1;P.box(0,TK_Y,0,mw+1.5,0.06,md+1.5,pick(GREENS,r0));
  if(r0()<0.5){for(let i=0;i<3;i++)leafTree(P,(r0()-0.5)*(mw-4),TK_Y,(r0()-0.5)*(md-4),0.7+r0()*0.4,pick(GREENS,r0));}
  else for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j+=2){const x=(ns?i*5:j*4),z=(ns?j*4:i*5);P.box(x,TK_Y+0.06,z,ns?4:3.2,0.07,ns?3.2:4,TK_SOIL);
      for(let q=-1;q<=1;q++)P.box(x+(ns?q*1.2:0),TK_Y+0.13,z+(ns?0:q*1.2),ns?0.2:2.6,0.2+r0()*0.25,ns?2.6:0.2,r0()<0.3?0x7aa83a:0x4f8a43);}}
export {TK_Y,TK_SOIL,TK_FENCE,TK_STONE,TK_BINS,TK_BLOOMS,tkKit,tkTree,tkBound,tkBorder,tkDoor,tkHouse,tkShed,tkBack,tkFront,tkRow,tkShopRow,townShops,tkPal,townHomes};

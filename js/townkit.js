/* ---------- the town kit: cottages, terraces and their gardens, each street side in its own frame ---------- */
import {BRICK_COLS,CAR_COLS,CH,GREENS,HOUSE_PAL,ROOF_PAL,hash2,pick,rng,shade} from './util.js';
import {door,leafTree,posRand,shrub,solid,solidUp,townCore} from './world.js';
import {CHIM_COLS} from './details.js';
import {oBoxMake} from './collision.js';
import {disposeCar,makeCar,pickCarType,placeCar,townCar} from './cars.js';
import {aoRect} from './contact.js';
import {trFace,trMix,trRail,trRing,trWall} from './trim.js';
import {FR_CREAM,FR_DOORS,frKit,frPlinth,frShops} from './fronts.js';
import {twFrame} from './index.js';  // (files loaded later: index.js runs every module in order)
/* A town isn't a small city: its houses stand close to the street in rows, behind little front gardens with a wall,
   a hedge or a fence and a gate, with long narrow gardens behind (sheds, vegetable beds, washing lines, apple trees).
   Everything here is built in a frame of its own (tkKit: u across, v toward the street; the street's edge is v 0 and
   the houses stand at negative v), turned and moved into place with twFrame (js/v2town.js), so the same builders work
   on a grid block's four sides (townHomes below) and at any angle on the new islands. Nothing here asks which block
   or city it's in: a builder gets its frame, its sizes and its own random numbers (K.r, from the row's place). */
const TK_Y=0.2,TK_SOIL=0x5a4636,TK_FENCE=0x8a6a48,TK_STONE=0xa9a59b,TK_COBBLE=0x8a857c;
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
    car(u,v,hd){const [X,Z]=W(u,v),cr=k.town?townCar(r):makeCar(pick(CAR_COLS,r),pickCarType(r));if(cr.T.bike){disposeCar(cr);return;}  // (a town's plain cars, or a city's mix: js/cars.js)
      placeCar(cr,k.ox+X,k.oz+Z,h+hd);k.cars.push(cr);},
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
// a dustbin: galvanised, ribbed, a lid with a handle
function tkBin(P,u,v){P.cyl(u,TK_Y+0.04,v,0.23,0.68,0x8f959b,8,0.26);P.cyl(u,TK_Y+0.72,v,0.28,0.07,0x7d838a,8,0.22);P.box(u,TK_Y+0.79,v,0.16,0.04,0.04,0x5a5f66);}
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
       doors: [metres along the front wall], porch, trim, chim: [u, ...] stacks along the ridge, num: the first number,
       shop: true for a shopfront across its ground floor (no window boxes or climbers there; plain: none either)}
   Each door is a real one ('house': js/interiors.js) with a window box or two beside it. Returns its box. */
function tkHouse(K,u0,vf,w,d,floors,o){const {B,P,r}=K,h=floors*3.5,uc=u0+w/2,vc=vf-d/2,rh=o.rh||1.7+r()*0.8,y1=TK_Y+h;
  B.box(uc,TK_Y,vc,w,h,d,o.col,o.fs);P.roof(uc,y1,vc,w+0.6,rh,d+0.6,o.roof,!o.across,o.col);K.sol(uc,vc,w/2,d/2,y1+rh);frPlinth(P,uc,vc,w,d,o.fs,o.col);
  for(const cu of o.chim||[]){const cc=CHIM_COLS[Math.floor(r()*CHIM_COLS.length)],top=y1+rh+0.55,cv=o.across?vc+(r()<0.5?-1:1)*d*0.2:vc,x=o.across?uc:cu;
    P.box(x,y1+rh*0.35,cv,0.75,top-y1-rh*0.35,0.6,cc);P.box(x,top,cv,0.88,0.12,0.72,shade(cc,0.8));for(const s of [-0.17,0.17])P.cyl(x+s,top+0.12,cv,0.1,0.3,0xb8653f,6,0.085);K.smoke(x,top+0.5,cv);}
  const FK=frKit(K.k,trFace(uc,vc,w,d,2)),win=o.fs==='classic'?[2.5,0.375]:o.fs==='brick'?[1.75,0.375]:o.fs==='house'?[1.5,0.75]:[1.15,0.93];
  (o.doors||[]).forEach((a,i)=>{tkDoor(K,FK,a,{...o,door:undefined,num:o.num?o.num+i*2:0,porch:o.porch??0});K.door(u0+a,vf,'house',Math.min(2,floors));});
  // a window box under some ground-floor windows (the bays no door stands in), a climber up the wall now and then
  for(let b=0;!o.shop&&!o.plain&&b*4+3.9<=w+0.01;b++){const c=b*4+2;if((o.doors||[]).some(a=>Math.abs(a-c)<1.6))continue;
    if(r()<0.4){const y=TK_Y+win[1],hw=win[0]/2-0.12;FK.slab(P,c-hw,c+hw,y-0.2,y-0.03,0.02,0.2,r()<0.5?0x7a4b32:0x3d5a45,'fblr');
      const fc=pick(TK_BLOOMS,r);for(let i=0;i<3;i++)P.blob(u0+c+(i-1)*hw*0.62,y-0.06,vf+0.11,hw*0.6,0.24,0.2,i===1&&r()<0.5?0x4f8a43:fc,{seg:5,rings:3,dark:0.8});}}
  if(!o.shop&&!o.plain&&r()<0.22&&w>=8){const a=4+(r()<0.5?-1:1)*0.05,g=0x4c8540;P.blob(u0+a,TK_Y,vf+0.04,1.0,Math.min(h-0.4,3.2+r()*2.5),0.14,g,{seg:6,rings:5,lump:0.3,dark:0.8});}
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
  for(const u of paths){P.box(u,TK_Y+0.06,vf/2,0.95,0.035,dep,pc);if(K.flight)K.flight(u,vf,pc);}  // (on a slope, steps up from the pavement: js/nwtown.js)
  tkBound(K,u0,-0.14,u1,-0.14,kind,col,gaps);
  // flowers under the windows, a shrub, the bins
  const free=(a,b)=>!paths.some(u=>u>a-0.6&&u<b+0.6)&&!(drive&&drive[0]<b&&drive[1]>a);
  if(dep>1.6)for(let a=u0+0.3;a+1.4<u1;a+=2+r()*1.5){const b=Math.min(u1-0.3,a+1.2+r()*1.4);if(free(a,b)&&r()<0.6)tkBorder(K,a,b,vf+0.38,0.5,Math.max(2,Math.round((b-a)/0.55)));}
  if(dep>3&&r()<0.5){const u=u0+0.9+r()*(u1-u0-1.8);if(free(u-0.8,u+0.8))shrub(P,u,TK_Y+0.04,vf/2-0.2,0.5+r()*0.25,0x4c8540);}
  if(r()<0.55){const u=paths.length?paths[0]+(r()<0.5?-1:1)*1.15:uc;if(free(u-0.4,u+0.4)){tkBin(P,u,vf+0.4);}}}
/* one side of a street: houses in a row from u = -len/2 to len/2, their plots dep deep. o: {styles: the wall styles
   to pick from, brick, render: colours for each, roofs, kinds: what to build ('terrace', 'cots', 'semi', 'cottage',
   'villa') with each kind's share, num: the first house number}. Each group of houses gets its front garden, its
   boundary, the fences between its gardens and what's in them. */
/* the groups of houses tkRow builds along len (its first rolls of r, so a caller can know them beforehand with a fresh
   rng of the same seed: js/nwtown.js): [{kd, w, n, gap}], their total length tot; and on a slope (o.step) the stretches
   that each stand at a level of their own, units: [[u0, u1], ...] from u = -tot/2 (each house of a terrace or a pair, each
   cottage, a villa) */
function tkRowPlan(r,len,kinds){const groups=[];let tot=0,guard=0;
  const sum=kinds.reduce((a,q)=>a+q[1],0),roll=()=>{let t=r()*sum;for(const q of kinds){t-=q[1];if(t<=0)return q[0];}return kinds[0][0];};
  while(tot<len-4&&guard++<40){const rem=len-tot,kd=roll();let w=0,g={kd};
    if(kd==='terrace'){g.n=Math.min(Math.floor(rem/4),3+Math.floor(r()*4));w=g.n*4;}
    else if(kd==='cots'){g.n=Math.min(Math.floor(rem/8),1+Math.floor(r()*3));w=g.n*8;}
    else if(kd==='semi')w=16;else if(kd==='villa')w=12;else w=8;
    if(w<4||w>rem){if(rem<8)break;continue;}
    g.w=w;g.gap=kd==='terrace'||kd==='cots'?(r()<0.5?1.1:3.2):3.2;if(tot+w+g.gap>len)g.gap=Math.max(0,len-tot-w);groups.push(g);tot+=w+g.gap;}
  if(groups.length){tot-=groups[groups.length-1].gap;groups[groups.length-1].gap=0;}
  const units=[];let u=-tot/2;for(const g of groups){const p=g.kd==='terrace'?4:g.kd==='cots'||g.kd==='semi'?8:g.w;for(let a=0;a<g.w-0.01;a+=p)units.push([u+a,u+a+p]);u+=g.w+g.gap;}
  return {groups,tot,units};}
/* one side of a street (see above). On a slope (o.step) each unit of tkRowPlan stands at its own level: K.at(u0, u1) before
   its things are built (the frame lifts them: ntwKit), each house of a terrace or a pair built on its own so its roof steps
   with it, the front garden deep enough for the steps up from the pavement (K.flight at each gate), the passages and drives
   between groups laid on the slope (K.ramp) and the back fence one piece a house */
function tkRow(K,len,dep,o){const {r,P}=K,st=!!o.step,{groups,tot}=tkRowPlan(r,len,o.kinds);
  if(!groups.length)return;const at=(a,b)=>{if(st)K.at(a,b);},fmin=st?2.4:0;
  let u=-tot/2,num=o.num||1;const bk=pick(['wall','wall','hedge','picket','rail','stone'],r);
  groups.forEach((g,gi)=>{const [fs,col0,trim]=tkWall(o,r),brick=fs==='brick'||fs==='rubble',roof=pick(o.roofs,r),u0=u,u1=u+g.w;
    const kind=r()<0.7?bk:pick(['wall','hedge','picket','rail','stone'],r),bcol=kind==='hedge'?pick([0x3d6b3a,0x477a3f,0x386334],r):kind==='picket'?0xf4f1ea:kind==='rail'?0x2b2e34:kind==='stone'?TK_STONE:fs==='brick'?shade(col0,0.92):fs==='rubble'?shade(col0,0.9):0xb9b2a4;
    const back=(a,b,v0)=>{tkBack(K,a,b,v0,-dep+0.2);tkBound(K,a,v0,a,-dep+0.2,'fence',TK_FENCE);if(st)tkBound(K,a,-dep+0.1,b,-dep+0.1,'fence',TK_FENCE);};
    if(g.kd==='terrace'){const vf=Math.min(-(1.6+r()*1.6),-fmin),d=8,fl=2,doors=[],chim=[],porch=r()<0.3?1:0;  // one long house, a door every 4 m
      for(let i=0;i<g.n;i++){doors.push(i*4+2);if(i)chim.push(u0+i*4);}
      if(!st){tkHouse(K,u0,vf,g.w,d,fl,{fs,col:col0,roof,doors,chim,trim,num,porch});num+=g.n*2;}
      for(let i=0;i<g.n;i++){const a=u0+i*4;at(a,a+4);if(st){tkHouse(K,a,vf,4,d,fl,{fs,col:col0,roof,doors:[2],chim:i?[a]:[],trim,num,porch,rh:2});num+=2;}
        tkFront(K,a,a+4,vf,kind,bcol,[a+2]);if(i)tkBound(K,a,vf,a,-0.3,kind==='hedge'?'hedge':'wall',bcol);back(a,a+4,vf-d);}}
    else if(g.kd==='cots'){for(let i=0;i<g.n;i++){const a=u0+i*8,vf=Math.min(-(2+r()*2.2),-fmin),d=8,fl=r()<0.8?2:1,[fs2,col2,trim2]=tkWall(o,r);at(a,a+8);  // cottages side by side, each its own wall, colour and height
        tkHouse(K,a,vf,8,d,fl,{fs:fs2,col:col2,roof:pick(o.roofs,r),doors:[4],chim:[a+(r()<0.5?0.6:7.4)],trim:trim2,num,porch:Math.floor(r()*3),rh:fl===1?2.6:0});num+=2;
        tkFront(K,a,a+8,vf,kind,bcol,[a+4]);if(i)tkBound(K,a,vf,a,-0.3,kind,bcol);back(a,a+8,vf-d);}}
    else{const semi=g.kd==='semi',vf=-(3.2+r()*2.4),d=8,fl=g.kd==='cottage'&&r()<0.3?1:2,col=col0,across=!semi&&r()<0.3,rh=fl===1?2.6:0;  // a pair, a cottage or a villa, a drive beside it
      const chim=semi?[u0+8]:[u0+(r()<0.5?0.7:g.w-0.7)],porch=1+Math.floor(r()*2),drv=g.gap>=3?[u1,u1+g.gap]:null;
      if(st&&semi){for(const i of [0,1]){const a=u0+i*8;at(a,a+8);tkHouse(K,a,vf,8,d,fl,{fs,col,roof,doors:[4],chim:[u0+8],trim,num:num+i*2,porch,rh:rh||2.2});tkFront(K,a,a+8,vf,kind,bcol,[a+4]);if(i)tkBound(K,a,vf,a,-0.3,kind,bcol);back(a,a+8,vf-d);}num+=4;}
      else{at(u0,u1);tkHouse(K,u0,vf,g.w,d,fl,{fs,col,roof,doors:semi?[4,12]:[g.w/2],chim,trim,num,porch,across,rh});num+=semi?4:2;
        tkFront(K,u0,u1+(drv&&!st?g.gap:0),vf,kind,bcol,semi?[u0+4,u0+12]:[u0+g.w/2],drv&&!st?drv:null);
        if(semi){back(u0,u0+8,vf-d);back(u0+8,u1,vf-d);}else back(u0,u1,vf-d);}
      if(drv&&st)K.ramp(u1,u1+g.gap,0,vf-0.5,0x8e8a84);
      if(drv&&r()<0.4)K.car(u1+g.gap/2,vf-1.5-r()*2,Math.PI);}
    if(g.gap>0.5&&g.gap<3){if(st)K.ramp(u1,u1+g.gap,0,-dep,0xb9ad93);else P.box(u1+g.gap/2,TK_Y,-dep/2,g.gap,0.05,dep,0xb9ad93);}  // a passage through to the back
    u=u1+g.gap;});
  tkBound(K,u,-13.8,u,-dep+0.2,'fence',TK_FENCE);if(!st)tkBound(K,-tot/2,-dep+0.1,tot/2,-dep+0.1,'fence',TK_FENCE);}
/* one side of a high street: shops with rooms over them and town houses in an unbroken row straight on the pavement,
   each its own width (4, 8 or 12 m), height, wall and roof, their yards behind. A shop's front is frShops' (js/fronts.js)
   and its door a real one. o as tkRow's, and pShop: the share that are shops; yard: false for no yards behind (the
   row backs onto a street); pub: true makes the first wide building a pub, with tables out in front; modern: true for
   the cities' shopfronts instead of an old town's painted timber ones; floors(r): how many floors each (else 2 or 3) */
function tkShopRow(K,len,dep,o){const {r,P,k}=K,items=[];const yard=o.yard!==false;let tot=0,lane=yard&&r()<0.6?1:0,pub=!!o.pub;
  while(tot<len-3.9){const rem=len-tot,q=r();let w=q<0.4?4:q<0.9?8:12;if(w>rem)w=rem>=8?8:4;if(lane&&tot>len*0.3&&r()<0.3&&rem>w+3.4){items.push({gap:3.2});tot+=3.2;lane=0;continue;}items.push({w});tot+=w;}
  let u=-tot/2;if(yard)P.box(0,TK_Y,-dep/2-4,tot,0.04,dep-8,0xa9a59b);  // the yards' paving
  for(const it of items){if(it.gap){P.box(u+1.6,TK_Y,-dep/2,3.2,0.05,dep,0x8e8a84);u+=3.2;continue;}
    const w=it.w,fl=o.floors?o.floors(r):r()<0.3?3:2,[fs,col,trim]=tkWall(o,r,true),roof=pick(o.roofs,r),inn=pub&&w>=8,shop=inn||r()<(o.pShop??0.7),vf=shop?-0.3:-1.1,d=9;if(inn)pub=false;
    const chim=[u+(r()<0.5?0.5:w-0.5)];
    if(shop){tkHouse(K,u,vf,w,d,fl,{fs,col,roof,chim,shop:true});const dr=K.door(u+w/2,vf,'shop'),[X,Z]=K.W(u+w/2,vf);if(inn)dr.shop='cafe';frShops(k,frKit(k,trFace(u+w/2,vf-d/2,w,d,2)),dr,fs,col,k.ox+X,k.oz+Z,inn?'pub':undefined,!o.modern);
      if(inn)for(const s of [-1,1]){const tu=u+w/2+s*2.6;P.box(tu,TK_Y+0.66,2.2,1.7,0.07,0.75,0x8a6a45);P.box(tu,TK_Y,2.2,1.3,0.66,0.1,0x6f5436);for(const q of [-1,1])P.box(tu,TK_Y+0.36,2.2+q*0.62,1.7,0.06,0.28,0x8a6a45);K.sol(tu,2.2,0.85,0.75,TK_Y+0.75);}}  // (tables out in front)
    else{tkHouse(K,u,vf,w,d,fl,{fs,col,roof,chim,doors:[w/2],trim,num:o.num+Math.floor(r()*40)*2,porch:r()<0.5?1:0});
      P.box(u+w/2,TK_Y,vf/2,w,0.05,-vf,0x9a968c);tkBound(K,u,-0.14,u+w,-0.14,'rail',0x2b2e34,[[w/2-0.6,w/2+0.6]]);}
    // the yard behind: a wall between neighbours, an outhouse or bins
    if(yard){tkBound(K,u,vf-d,u,-dep+0.2,'wall',shade(pick(o.brick,r),0.9));if(r()<0.5)tkShed(K,u+w/2+(r()-0.5)*(w-2.6),-dep+1.3);}
    if(yard&&r()<0.6)tkBin(P,u+0.6,vf-d-0.5);
    u+=w;}
  if(yard)tkBound(K,-tot/2,-dep+0.1,tot/2,-dep+0.1,'wall',shade(o.brick[0],0.85),[[tot*0.4,tot*0.4+3]]);}
/* a town hall, its front wall's middle at (0, 0), facing the street side (+v): two tall floors of stone under a slate
   roof, a portico of four columns on a low platform with the town's name in lights (name) and a clock in its
   pediment, panelled double doors under a fanlight (a real door: an office's lobby), a white clock turret on the
   ridge with a copper cap and a flag. o: {stone, roof, flag: colours} */
function tkTownHall(K,name,o){const {B,P,G,k}=K,w=24,d=10,h=7,y0=TK_Y,vc=-d/2,st=o.stone,tr=trMix(st,0xffffff,0.4),sl=o.roof,pw=12,pd=3,W=0xf1eee6,DK=0x24272c;
  B.box(0,y0,vc,w,h,d,st,'classic');P.roof(0,y0+h,vc,w+0.8,3.2,d+0.8,sl,true,st);K.sol(0,vc,w/2,d/2,y0+h+3.2);frPlinth(P,0,vc,w,d,'classic',st);
  trRing(P,0,vc,w,d,y0+3.3,0.3,0.15,tr);trRing(P,0,vc,w,d,y0+h-0.36,0.36,0.32,tr);  // a band between the floors, a cornice
  // the portico
  P.box(0,y0,pd/2,pw+0.9,0.1,pd+0.7,0xb9b2a4);
  for(const u of [-5.2,-1.9,1.9,5.2]){P.box(u,y0+0.1,pd-0.45,0.9,0.3,0.9,tr);P.cyl(u,y0+0.4,pd-0.45,0.36,5,tr,10,0.3);P.box(u,y0+5.4,pd-0.45,0.86,0.25,0.86,tr);K.sol(u,pd-0.45,0.4,0.4,y0+5.6);}
  const ye=y0+5.65,ze=pd-0.15;P.box(0,ye,pd/2-0.1,pw,0.85,pd-0.1,tr);P.quad([[-pw/2,ye,0],[pw/2,ye,0],[pw/2,ye,ze],[-pw/2,ye,ze]],[0,-1,0],shade(tr,0.8));
  P.roof(0,ye+0.85,pd/2-0.1,pw+0.5,2.1,pd+0.3,sl,false,tr);
  const EK=frKit(k,trWall(0,ze,0,1,pw)),c=Math.min(0.11,(pw-1)/(name.length*4-1));EK.face(P,0.35,pw-0.35,ye+0.1,ye+0.75,0.006,0x26352f);EK.text(G,name,pw/2,ye+0.42-2.5*c,0.016,c,FR_CREAM);  // (on a dark board, so it reads by day)
  const clock=(x,y,z,nx,nz,hands)=>{G.tube(x,y,z,x+nx*0.04,y,z+nz*0.04,0.66,0.66,0xfff2c8,12);
    if(hands){P.box(x,y,z+0.06,0.06,0.5,0.03,DK);P.box(x+0.19,y-0.03,z+0.06,0.44,0.06,0.03,DK);}};
  clock(0,ye+1.6,pd+0.06,0,1,true);
  for(const u of [-1.9,1.9])G.box(u,y0+3.1,pd-0.02,0.2,0.34,0.2,0xffe9b8);  // lanterns on the middle columns
  // the doors, under a fanlight in a stone surround
  const FK=frKit(k,trFace(0,vc,w,d,2)),m=w/2,dc=o.door||0x2f4a3a;
  FK.slab(P,m-1.5,m-1.15,y0,3.75,0,0.14,tr,'flr');FK.slab(P,m+1.15,m+1.5,y0,3.75,0,0.14,tr,'flr');FK.slab(P,m-1.5,m+1.5,3.75,4.1,0,0.16,tr,'ftblr');
  FK.face(P,m-1.15,m+1.15,y0,3.05,0.04,dc);FK.face(P,m-0.02,m+0.02,y0,3.05,0.05,shade(dc,0.6));
  for(const s of [-1,1])for(const [a,b] of [[0.3,1.25],[1.45,2.75]])FK.face(P,m+s*0.58-0.4,m+s*0.58+0.4,y0+a,y0+b,0.048,shade(dc,0.8));
  for(const s of [-1,1])FK.slab(P,m+s*0.14-0.02,m+s*0.14+0.02,1.15,1.5,0.045,0.1,0xc9a84a,'flr');
  FK.slab(P,m-1.15,m+1.15,3.05,3.13,0,0.1,tr,'fb');FK.face(G,m-1.15,m+1.15,3.13,3.75,0.04,0xe6d7b0);for(const a of [-0.4,0.4])FK.face(P,m+a-0.02,m+a+0.02,3.13,3.75,0.05,tr);
  K.door(0,0,'office');
  // the clock turret on the ridge, a copper cap, a flag
  const yr=y0+h+2.3;P.box(0,yr,vc,2.8,3.3,2.8,W);P.box(0,yr+3.3,vc,3.2,0.22,3.2,W);P.cyl(0,yr+3.52,vc,1.75,2.3,0x5f9a86,8,0.1);
  clock(0,yr+2.1,vc+1.41,0,1,true);clock(0,yr+2.1,vc-1.41,0,-1);clock(1.41,yr+2.1,vc,1,0);clock(-1.41,yr+2.1,vc,-1,0);
  P.cyl(0,yr+5.8,vc,0.05,2.6,0xd0d4da,5);P.box(0.58,yr+7.7,vc,1.05,0.62,0.03,o.flag||0xb52a24);
  // a notice board, flowers along the front
  P.box(9.4,y0,0.9,0.1,1.9,0.1,0x3d5a45);P.box(11.2,y0,0.9,0.1,1.9,0.1,0x3d5a45);P.box(10.3,y0+0.9,0.9,1.9,1.1,0.08,0x3d5a45);P.box(10.3,y0+1.0,0.95,1.6,0.9,0.02,0xe8e2d0);
  tkBorder(K,-11.4,-6.8,0.55,0.7,7);tkBorder(K,6.8,8.8,0.55,0.7,3);}
// a bandstand on a green: eight posts on a low round platform, a railing, a copper roof
function tkBandstand(K,u,v){const {P}=K,R=3.1,y=TK_Y,W=0xf1eee6;P.cyl(u,y,v,R+0.35,0.45,0xb9b2a4,8);P.cyl(u,y+0.45,v,R+0.1,0.07,0x8a6a48,8);
  for(let i=0;i<8;i++){const a=(i+0.5)/8*Math.PI*2,b=(i+1.5)/8*Math.PI*2,x=u+Math.cos(a)*R,z=v+Math.sin(a)*R,x2=u+Math.cos(b)*R,z2=v+Math.sin(b)*R;
    P.cyl(x,y+0.5,z,0.07,2.75,W,6);if(i!==1)trRail(P,[x,y+0.52,z],[x2,y+0.52,z2],[Math.cos((a+b)/2),0,Math.sin((a+b)/2)],W,2);}
  P.cyl(u,y+3.2,v,R+0.55,1.5,0x4f8573,8,0.14,{bot:true});P.cyl(u,y+4.7,v,0.09,0.55,0xc9a84a,5);K.sol(u,v,R*0.74,R*0.74,y+0.95);}
/* a town's street lamp at (x, z) in a builder's own coordinates: a cast-iron column on a pedestal, a ladder bar, a
   four-sided lantern under a little roof (the light itself at 6 m, where the night lights and halos expect a lamp:
   js/nightlights.js), and on some a pair of hanging baskets. lamp() in js/world.js draws this in a town's blocks */
function tkLamp(P,G,x,z,sx=x,sz=z){const D=0x23302b,y=TK_Y,q=posRand(sx,sz,61);
  P.cyl(x,y,z,0.21,0.26,D,8,0.18);P.cyl(x,y+0.26,z,0.13,0.78,D,8,0.1);P.cyl(x,y+1.04,z,0.15,0.08,D,8);P.cyl(x,y+1.12,z,0.075,4.25,D,8,0.052,{top:false});
  P.box(x,y+4.85,z,q<0.5?0.8:0.045,0.045,q<0.5?0.045:0.8,D);P.cyl(x,y+5.37,z,0.1,0.1,D,8);P.box(x,y+5.47,z,0.38,0.05,0.38,D);
  G.box(x,y+5.52,z,0.36,0.6,0.36,0xfff1d0);for(const a of [-1,1])for(const b of [-1,1])P.box(x+a*0.19,y+5.52,z+b*0.19,0.035,0.6,0.035,D);
  P.cyl(x,y+6.12,z,0.36,0.26,D,8,0.06);P.cyl(x,y+6.38,z,0.028,0.18,D,5);
  if(posRand(sx,sz,62)<0.6){const ax=q<0.5,c=TK_BLOOMS[Math.floor(posRand(sx,sz,63)*TK_BLOOMS.length)];P.box(x,y+3.45,z,ax?1.15:0.04,0.04,ax?0.04:1.15,D);  // hanging baskets
    for(const s of [-1,1]){const bx=x+(ax?s*0.52:0),bz=z+(ax?0:s*0.52);P.blob(bx,y+2.98,bz,0.46,0.4,0.46,0x3f6b3a,{seg:6,rings:4,dark:0.7});P.blob(bx,y+3.2,bz,0.5,0.26,0.5,c,{seg:6,rings:3,dark:0.85});}}}
/* bunting from a to b ([x, y, z] in a builder's coordinates): a cord sagging by sag in the middle with n little
   flags hanging from it in turn of colour, seen from both sides */
const TK_FLAGS=[0xd8362f,0xf4f1ea,0x2f5d9a,0xe8b830,0x3f9e57];
function tkBunting(P,a,b,n,sag){const dx=b[0]-a[0],dz=b[2]-a[2],L=Math.hypot(dx,dz)||1,ux=dx/L,uz=dz/L,nx=-uz,nz=ux,at=t=>[a[0]+dx*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+dz*t];
  for(let i=0;i<8;i++){const p=at(i/8),q=at((i+1)/8);P.tube(p[0],p[1],p[2],q[0],q[1],q[2],0.012,0.012,0x3a3a3a,3,{top:false});}
  for(let i=0;i<n;i++){const p=at((i+0.5)/n),w=0.17,A=[p[0]-ux*w,p[1],p[2]-uz*w],B=[p[0]+ux*w,p[1],p[2]+uz*w],T=[p[0],p[1]-0.44,p[2]],c=TK_FLAGS[i%TK_FLAGS.length];
    P.quad([A,B,T,T],[nx,0,nz],c);P.quad([B,A,T,T],[-nx,0,-nz],c);}}
/* a town's sign on its green at (u, v): an oak post on a stone base carrying a painted board under a little roof, the
   town's name on both sides */
function tkTownSign(K,u,v,name,col){const {P,G,k}=K,y=TK_Y,W=1.9,c=Math.min(0.075,(W-0.3)/(name.length*4-1));
  P.box(u,y,v,1.3,0.4,1.3,TK_STONE);P.box(u,y+0.4,v,0.8,0.3,0.8,shade(TK_STONE,1.08));P.box(u,y+0.7,v,0.2,2.7,0.2,0x5a4636);
  P.box(u,y+3.3,v,W,1.15,0.12,0x26352f);P.roof(u,y+4.45,v,W+0.4,0.4,0.5,0x4c3d30,true,0x26352f);
  for(const s of [1,-1]){const F=frKit(k,trWall(u,v+s*0.06,0,s,W));F.face(P,0.08,W-0.08,y+3.38,y+4.37,0.004,col);F.face(P,0.14,W-0.14,y+3.44,y+3.95,0.008,0x26352f);
    F.text(G,name,W/2,y+3.7-2.5*c,0.014,c,FR_CREAM);G.tube(...F.at(W/2,0.01,y+4.16),...F.at(W/2,0.03,y+4.16),0.17,0.17,0xffe9b8,8);}
  K.sol(u,v,0.65,0.65,y+4.8);}
/* a town's high street block on the street grid: shops and town houses along all four sides, and in the middle a
   cobbled yard with a few cars and a tree or two */
function townShops(k,C){const {P}=k,r0=rng(hash2(Math.round(k.ox)-41,Math.round(k.oz)+53)),ns=r0()<0.5,L=60,D=14,o=tkPal(C);
  for(let s=0;s<4;s++){const long=(s%2===0)===ns,len=long?L:L-2*D-1,h=s*Math.PI/2,x=s===1?30:s===3?-30:0,z=s===0?30:s===2?-30:0;
    const K=tkKit(k,x,z,h,rng(hash2(Math.round(k.ox+x)*7+s,Math.round(k.oz+z)*3-s)));
    K.run(()=>tkShopRow(K,len,D,{...o,pShop:0.72,num:1+s*40}));}
  // bunting across the streets to the next high street block east and south (this block hangs it for both)
  {const cx=Math.floor(k.ox/CH),cz=Math.floor(k.oz/CH);
    if(townCore(cx+1,cz))for(let i=0;i<4;i++){const z=-21+i*14;tkBunting(P,[29.6,6.4,z+(i&1?2.5:-2.5)],[50.4,6.4,z+(i&1?-2.5:2.5)],22,1.1);}
    if(townCore(cx,cz+1))for(let i=0;i<4;i++){const x=-21+i*14;tkBunting(P,[x+(i&1?2.5:-2.5),6.4,29.6],[x+(i&1?-2.5:2.5),6.4,50.4],22,1.1);}}
  const m=L-2*D-2;P.box(0,TK_Y,0,m,0.05,m,TK_COBBLE);  // a cobbled yard, a few cars left in it
  for(let i=-2;i<2;i++)if(r0()<0.5){const c=townCar(r0);if(!c.T.bike){placeCar(c,k.ox+i*2.6+1.3,k.oz-m/2+2.6,r0()<0.5?0:Math.PI);k.cars.push(c);}}
  for(const [x,z] of [[-m/2+2,m/2-2],[m/2-2,m/2-2]]){leafTree(P,x,TK_Y,z,0.8+r0()*0.3,pick(GREENS,r0));solid(k,x,z,0.25,0.25,4);}}
/* what a town's walls and roofs are made of, from its palette (js/worldplan.js, PALS in js/util.js): walls: the styles
   to pick from with each one's share (more stone and brick in the north, more colour wash by the sea); the colours of
   each. tkWall(o, r, shop) rolls one: [style, colour, trim] (a shop-house may be plaster with tall windows too) */
const TK_WASH=[0xf4efe4,0xf7f2e6,0xf0d9c8,0xf3e3b0,0xdfe8e6,0xe9d4c4,0xe4e9d6,0xfbf8f2,0xf2c9b8,0xcfe0e8],TK_RUBBLE=[0xd9cdb4,0xcfc4ae,0xe0d2b6,0xc9bfae],TK_GRIT=[0xb9b0a0,0xa9a296,0xc4b9a4,0xb0a590],TK_PANEL=[0xf6f1e4,0xf3ead6,0xf0dcc0,0xf7f3ea,0xead9c4];
const tkPal=C=>{const north=C.pal==='north',soft=C.pal==='warm'||C.pal==='garden';
  return {brick:north?[0xb5604a,0xa85a48,0x9c5c4c,0xc0705a]:BRICK_COLS,house:HOUSE_PAL,roofs:ROOF_PAL,rubble:north?TK_GRIT:TK_RUBBLE,
    walls:north?[['rubble',4],['brick',3],['cottage',1.5],['timber',0.5]]:soft?[['cottage',5],['house',2],['brick',1],['timber',1],['rubble',1]]:[['brick',3.5],['cottage',3],['timber',1.5],['rubble',1],['house',1]]};};
function tkWall(o,r,shop){const W=shop?o.walls.concat([['classic',1.5]]):o.walls,sum=W.reduce((a,q)=>a+q[1],0);let t=r()*sum,fs=W[0][0];for(const q of W){t-=q[1];if(t<=0){fs=q[0];break;}}
  const col=fs==='brick'?pick(o.brick,r):fs==='cottage'?pick(TK_WASH,r):fs==='rubble'?pick(o.rubble,r):fs==='timber'?pick(TK_PANEL,r):pick(o.house,r);
  return [fs,col,fs==='timber'?0x4c3d30:fs==='brick'?0xe6e0d2:fs==='rubble'?0xd8d0c0:0xf4f1ea];}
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
export {TK_Y,TK_SOIL,TK_FENCE,TK_STONE,TK_COBBLE,TK_BLOOMS,tkBin,tkKit,tkTree,tkBound,tkBorder,tkDoor,tkHouse,tkShed,
  tkBack,tkFront,tkRow,tkShopRow,TK_WASH,TK_RUBBLE,TK_GRIT,TK_PANEL,tkWall,tkTownHall,tkBandstand,tkLamp,TK_FLAGS,
  tkBunting,tkTownSign,townShops,tkPal,townHomes,tkRowPlan};

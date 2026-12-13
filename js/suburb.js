/* ---------- suburbs: a city's streets of houses, each street side in its own frame ---------- */
import {BRICK_COLS,CH,GREENS,HOUSE_PAL,ROOF_PAL,hash2,pick,rng,shade} from './util.js';
import {cityAt} from './worldplan.js';
import {shrub} from './world.js';
import {trFace,trRail} from './trim.js';
import {FR_ROOM,frKit,frPlinth} from './fronts.js';
import {TK_BLOOMS,TK_SOIL,TK_Y,tkBorder,tkBound,tkDoor,tkHouse,tkKit,tkShed,tkTree} from './townkit.js';
/* A city's residential blocks were eight identical boxes round a shared pond. Now they're suburban streets (the
   owner, 2026-12-13): detached houses with a garage and a drive, pairs of semis, bungalows with a car port, flat-roofed
   modern houses, each on its own plot with an open front lawn, a path, flower beds, a letter box and the bins, and a
   fenced back garden with a patio and what families keep there (a table under a parasol, a barbecue, a trampoline,
   swings, a paddling pool, a shed, a rotary washing line, trees). Which houses and walls a city has comes from its
   palette (sbPal). Built with the town kit's frames (tkKit in js/townkit.js: u across, v toward the street, the
   street's edge v 0, houses at negative v; the pavement is v 0 to 4), so a row is one street side at any angle:
   nothing here asks which block it's in. suburbHomes is the only part on the street grid. */
const SB_PAVE=0xa39c90,SB_TAR=0x62656b,SB_FENCE=0x8a6a48,SB_CLAD=[0x9a6a44,0x6f5a48,0x4a4f55,0x8a7a62],SB_GDOOR=[0xf2f0ea,0x5a6068,0x3a3f46,0xd9d2c0,0x7a4a32],SB_WHITE=[0xf2f2ee,0xe9e9e4,0xdfe3e6,0xf4f1ea];
// what a city's houses are, from its palette (PALS in js/util.js): the kinds of plot and the walls, each with its share
function sbPal(C){const p=C&&C.pal||'std',north=p==='north';
  return {roofs:ROOF_PAL,house:HOUSE_PAL,brick:north?[0xb5604a,0xa85a48,0x9c5c4c,0xc0705a]:BRICK_COLS,hedge:p==='garden'?0.6:p==='modern'?0.1:0.25,
    kinds:p==='modern'?[['modern',5],['detached',3],['bungalow',1]]:p==='garden'?[['detached',4],['bungalow',3],['semi',2],['modern',0.5]]:north?[['semi',4],['detached',4],['bungalow',1]]:[['detached',5],['semi',2.5],['bungalow',2],['modern',1]],
    walls:p==='modern'?[['house',3],['classic',1]]:p==='warm'?[['classic',5],['house',2]]:north?[['brick',6],['house',2]]:p==='garden'?[['house',5],['brick',1.5],['classic',1]]:[['house',5],['brick',3]]};}
const sbRoll=(list,r)=>{let t=r()*list.reduce((a,q)=>a+q[1],0);for(const q of list){t-=q[1];if(t<=0)return q[0];}return list[0][0];};
function sbWall(o,r){const fs=sbRoll(o.walls,r);return [fs,fs==='brick'?pick(o.brick,r):pick(o.house,r),fs==='brick'?0xe9e4d8:0xf4f1ea];}
// a garage: its front wall from u0, w wide, at v = vf, d deep; an up-and-over door; a flat roof with a fascia, or a pitched one
function sbGarage(K,u0,vf,w,d,col,roof,trim){const {P,r}=K,h=2.75,uc=u0+w/2,vc=vf-d/2,dc=pick(SB_GDOOR,r);
  P.box(uc,TK_Y,vc,w,h,d,col);K.sol(uc,vc,w/2,d/2,TK_Y+h+0.5);
  if(r()<0.5)P.box(uc,TK_Y+h,vc,w+0.3,0.22,d+0.3,0x4a4f55);else P.roof(uc,TK_Y+h,vc,w+0.4,1.0,d+0.4,roof,false,col);
  const FK=frKit(K.k,trFace(uc,vc,w,d,2)),a0=(w-2.6)/2,a1=a0+2.6;FK.face(P,a0,a1,TK_Y,TK_Y+2.15,0.03,dc);
  for(let y=0.55;y<2.1;y+=0.52)FK.face(P,a0,a1,TK_Y+y,TK_Y+y+0.03,0.036,shade(dc,0.8));
  FK.slab(P,a0-0.1,a1+0.1,TK_Y+2.15,TK_Y+2.3,0,0.06,trim,'fb');}
// a car port: a flat roof on four posts
function sbPort(K,u0,vf,w,d,trim){const {P}=K,uc=u0+w/2,vc=vf-d/2;P.box(uc,TK_Y+2.5,vc,w+0.3,0.18,d+0.3,trim);
  P.quad([[u0,TK_Y+2.5,vf-d],[u0+w,TK_Y+2.5,vf-d],[u0+w,TK_Y+2.5,vf],[u0,TK_Y+2.5,vf]],[0,-1,0],shade(trim,0.8));
  for(const u of [u0+0.1,u0+w-0.1])for(const v of [vf-0.1,vf-d+0.1]){P.box(u,TK_Y,v,0.12,2.3,0.12,0x5a6068);K.sol(u,v,0.1,0.1,TK_Y+2.6);}}
// a bay window on the front wall (FK: the wall's frame), its middle a along it: a base, glass that's lit at night, a little roof
function sbBay(K,FK,a,trim,cap){const {P,G}=K,w=2.5,o=0.62,y0=TK_Y+0.5,y1=TK_Y+2.55;
  FK.slab(P,a-w/2,a+w/2,TK_Y,y0,0,o,trim,'ftlr');FK.slab(G,a-w/2+0.06,a+w/2-0.06,y0,y1,0,o-0.05,FR_ROOM,'flr');
  for(const t of [-w/2,-w/6-0.035,w/6-0.035,w/2-0.07])FK.slab(P,a+t,a+t+0.07,y0,y1,0,o,trim,'flr');FK.slab(P,a-w/2,a+w/2,y0+1.35,y0+1.41,0,o,trim,'f');
  FK.slab(P,a-w/2-0.1,a+w/2+0.1,y1,y1+0.22,0,o+0.1,cap,'ftblr');}
// two wheelie bins; a letter box on a post
function sbBins(K,u,v){const {P,r}=K;for(const [du,c] of [[0,0x2f5a3c],[0.62,pick([0x24272c,0x1f3552,0x6a4a2a],r)]]){P.box(u+du,TK_Y+0.06,v,0.5,0.95,0.6,c);P.box(u+du,TK_Y+1.01,v,0.54,0.06,0.64,shade(c,0.8));}}
function sbPost(K,u,v){const {P,r}=K;P.box(u,TK_Y,v,0.08,1.05,0.08,0x5a4636);P.box(u,TK_Y+1.05,v,0.24,0.2,0.42,pick([0x24272c,0xa8231f,0x2f5a3c,0xd9d2c0,0x1f3552],r));}
/* the garden behind a house, from u0 to u1 and from v0 (the house's back) to v1 (the plot's end): a lawn, a patio by
   the back door, and by its own rolls a table under a parasol, a barbecue, a trampoline, swings, a paddling pool, a
   shed, a rotary washing line, a vegetable bed, trees */
function sbBack(K,u0,u1,v0,v1){const {P,r}=K,w=u1-u0,dep=v0-v1,uc=(u0+u1)/2;if(w<4||dep<4)return;
  const pw=Math.min(w-1.5,4.5),pu=uc+(r()-0.5)*(w-pw-1.2);P.box(pu,TK_Y+0.06,v0-1.5,pw,0.03,3,pick([0xb9b2a5,0xa39c90,0xc4b9a4,0x8e8a84],r));
  if(r()<0.7){const tu=pu+(r()-0.5)*(pw-2),tv=v0-1.5,pc=pick([0xd8362f,0x2f6d8a,0xf2f0ea,0x4d7a4a,0xe8b830],r);  // a table, chairs, a parasol
    P.cyl(tu,TK_Y+0.09,tv,0.05,0.62,0x5a6068,6);P.cyl(tu,TK_Y+0.71,tv,0.55,0.05,0xd9d2c0,10);for(const [a,b] of [[0.85,0],[-0.85,0],[0,0.85],[0,-0.85]]){P.box(tu+a,TK_Y+0.09,tv+b,0.42,0.4,0.42,0x6f757c);P.box(tu+a*1.22,TK_Y+0.49,tv+b*1.22,a?0.06:0.42,0.4,a?0.42:0.06,0x6f757c);}
    if(r()<0.6){P.cyl(tu,TK_Y+0.76,tv,0.025,1.6,0x9a9a96,5);P.cyl(tu,TK_Y+2.1,tv,1.25,0.4,pc,8,0.05,{twoSided:true});}
    K.sol(tu,tv,0.6,0.6,TK_Y+0.9);}
  if(r()<0.45){const bu=pu+(r()<0.5?-1:1)*(pw/2-0.4),bv=v0-2.6;for(const [a,b] of [[-0.2,-0.2],[0.2,-0.2],[0,0.22]])P.cyl(bu+a,TK_Y+0.09,bv+b,0.02,0.6,0x3a3d42,4);P.blob(bu,TK_Y+0.6,bv,0.6,0.5,0.6,0x24272c,{seg:8,rings:4});}  // a barbecue
  // the lawn beyond: one or two big things, clear of each other
  const far=v1+1.4,slots=[[u0+2.4,v0-6.2],[u1-2.4,v0-6.2],[u0+2.4,far+1.6],[u1-2.4,far+1.6]].filter(([a,b])=>b<v0-4.2&&b>v1+2.2);
  const things=['tramp','swing','pool','shed','line','veg','tree','tree'];
  for(const [su,sv] of slots){if(r()<0.25)continue;const t=things.splice(Math.floor(r()*things.length),1)[0];
    if(t==='tramp'){P.cyl(su,TK_Y+0.7,sv,1.5,0.05,0x1c1e22,12);P.cyl(su,TK_Y+0.68,sv,1.75,0.1,0x2f6d8a,12,1.75,{top:false,twoSided:true});for(let i=0;i<6;i++){const a=i*1.047,x=su+Math.cos(a)*1.7,z=sv+Math.sin(a)*1.7;P.cyl(x,TK_Y,z,0.03,i%2?0.7:2.3,0x6f757c,4);}K.sol(su,sv,1.6,1.6,TK_Y+0.8);}
    else if(t==='swing'){for(const s of [-1,1])for(const q of [-1,1])P.tube(su+s*1.3,TK_Y+2.1,sv,su+s*1.5,TK_Y,sv+q*0.9,0.04,0.04,pick([0x2f6d8a,0xd8362f,0x4d7a4a],r),5);P.tube(su-1.3,TK_Y+2.1,sv,su+1.3,TK_Y+2.1,sv,0.04,0.04,0x6f757c,5,{bot:true});
      for(const s of [-0.5,0.5]){for(const q of [-0.2,0.2])P.box(su+s+q,TK_Y+0.55,sv,0.015,1.55,0.015,0x9a9a96);P.box(su+s,TK_Y+0.5,sv,0.46,0.05,0.2,0x24272c);}K.sol(su,sv,1.5,0.4,TK_Y+0.6);}
    else if(t==='pool'){const R=1.5+r()*0.6;P.cyl(su,TK_Y,sv,R,0.75,0x2f7fbf,12,R,{top:false});P.cyl(su,TK_Y+0.66,sv,R-0.06,0.02,0x7fd0e8,12);P.cyl(su,TK_Y+0.72,sv,R+0.06,0.07,0xf2f2ee,12,R+0.06,{top:false,twoSided:true});K.sol(su,sv,R*0.9,R*0.9,TK_Y+0.8);}
    else if(t==='shed')tkShed(K,su,sv);
    else if(t==='line'){P.cyl(su,TK_Y,sv,0.035,1.9,0x9a9a96,5);for(let i=0;i<4;i++){const a=i*1.571+0.4;P.tube(su,TK_Y+1.5,sv,su+Math.cos(a)*1.1,TK_Y+1.95,sv+Math.sin(a)*1.1,0.02,0.02,0x9a9a96,4);}
      for(let i=0;i<3;i++){const a=i*2.1+r(),x=su+Math.cos(a)*0.75,z=sv+Math.sin(a)*0.75;P.box(x,TK_Y+1.2,z,0.5,0.6,0.04,pick([0xf2f2ee,0xd94141,0x3f7fd9,0xf2b33d,0x7cb85a],r));}}
    else if(t==='veg'){P.box(su,TK_Y+0.06,sv,2.4,0.16,1.6,0x6f5a48);P.box(su,TK_Y+0.2,sv,2.2,0.04,1.4,TK_SOIL);for(let i=-1;i<=1;i++)P.box(su,TK_Y+0.24,sv+i*0.45,2,0.16+r()*0.2,0.16,r()<0.3?0x7aa83a:0x4f8a43);}
    else tkTree(K,su,sv,0.6+r()*0.3);}
  for(let i=0,n=Math.floor(r()*4);i<n;i++)shrub(P,u0+0.8+r()*(w-1.6),TK_Y+0.04,v1+0.9,0.5+r()*0.3,pick([0x4c8540,0x3d6b3a,0x5a8a46],r));}
/* one plot: from u0, pw wide, dep deep; kind 'detached' (two floors, a garage at one side), 'semi' (a pair under one
   roof, a drive each side), 'bungalow' (one floor, a car port), 'modern' (a flat-roofed box with a clad wing and a
   roof terrace). The house with its real door (or two), its drive with sometimes a car, the front lawn, the back garden */
function sbPlot(K,u0,pw,dep,kind,o,num){const {P,B,G,r}=K,[fs0,col0,trim0]=sbWall(o,r),roof=pick(o.roofs,r),flip=r()<0.5,u1=u0+pw,pav=pick([SB_PAVE,0xb9ad93,0x8e8a84,SB_TAR],r);
  P.box(u0+pw/2,TK_Y,-dep/2,pw,0.06,dep,pick(GREENS,r));
  // a drive from u = a to b, from the street (and over the pavement to the kerb) back to v = back; sometimes a car on it
  const drive=(a,b,back,carV)=>{P.box((a+b)/2,TK_Y+0.06,back/2,b-a,0.035,-back,pav);P.box((a+b)/2,TK_Y+0.004,1.95,b-a+0.6,0.012,3.9,pav);if(r()<0.55)K.car((a+b)/2,carV,r()<0.75?Math.PI:0);};
  // a path from the door at u: straight to the street, or a few steps out and across to the drive's edge at `to`
  const path=(u,vf,to)=>{if(to===u){P.box(u,TK_Y+0.062,vf/2,1.05,0.035,-vf,0xcfc7b8);return;}P.box(u,TK_Y+0.062,vf+0.95,1.05,0.035,1.9,0xcfc7b8);P.box((u+to)/2,TK_Y+0.062,vf+1.38,Math.abs(to-u),0.035,1.05,0xcfc7b8);};
  const beds=(a,b,vf,skip)=>{for(let x=a+0.3;x+1.4<b;x+=1.8+r()*1.6){const y=Math.min(b-0.3,x+1.2+r()*1.2);if(!skip.some(s=>s>x-0.9&&s<y+0.9)&&r()<0.65)tkBorder(K,x,y,vf+0.42,0.55,Math.max(2,Math.round((y-x)/0.55)));}};
  let hu,hw,vf,dv=[],doorU=[];const d=8;
  if(kind==='modern'){hw=8;vf=-(5+r()*2);const ww=4.2,tot=hw+ww,m=(pw-tot)/2,col=pick(SB_WHITE,r),clad=pick(SB_CLAD,r),h=7,wu=flip?u0+m:u0+m+hw;hu=flip?u0+m+ww:u0+m;const uc=hu+hw/2,vc=vf-d/2;
    B.box(uc,TK_Y,vc,hw,h,d,col,'ribbon');P.box(uc,TK_Y+h,vc,hw+0.5,0.3,d+0.5,0x4a4f55);K.sol(uc,vc,hw/2,d/2,TK_Y+h+0.3);frPlinth(P,uc,vc,hw,d,'ribbon',col);
    const FK=frKit(K.k,trFace(uc,vc,hw,d,2));tkDoor(K,FK,4,{trim:0x3a3f46,porch:1,num,roof:0x4a4f55});K.door(hu+4,vf,'house',2);doorU.push(hu+4);
    // the wing: clad in timber, the garage in it, a terrace on its roof with a glass rail
    const wv=vf-1.2,wd=6.4,wc=wu+ww/2;P.box(wc,TK_Y,wv-wd/2,ww,3.1,wd,clad);P.box(wc,TK_Y+3.1,wv-wd/2,ww+0.2,0.16,wd+0.2,0xb9b2a5);K.sol(wc,wv-wd/2,ww/2,wd/2,TK_Y+3.3);
    const WK=frKit(K.k,trFace(wc,wv-wd/2,ww,wd,2)),dc=pick([0x3a3f46,0x5a6068,0xf2f0ea],r);WK.face(P,0.7,ww-0.7,TK_Y,TK_Y+2.2,0.03,dc);for(let y=0.55;y<2.1;y+=0.52)WK.face(P,0.7,ww-0.7,TK_Y+y,TK_Y+y+0.03,0.036,shade(dc,0.8));
    for(const [a,b] of [[[wu,wv],[wu+ww,wv]],[[flip?wu:wu+ww,wv],[flip?wu:wu+ww,wv-wd]]])trRail(P,[a[0],TK_Y+3.26,a[1]],[b[0],TK_Y+3.26,b[1]],a[1]===b[1]?[0,0,1]:[flip?-1:1,0,0],0x9fb6c4,1);
    drive(wu+0.4,wu+ww-0.4,wv,wv+2.6+r()*1.2);dv=[[wu+0.4,wu+ww-0.4]];hu=Math.min(hu,wu);hw=tot;path(doorU[0],vf,doorU[0]);}
  else if(kind==='bungalow'){hw=12;vf=-(5+r()*2);const cw=3.4,m=(pw-hw-cw)/2,cu=flip?u0+m:u0+m+hw;hu=flip?u0+m+cw:u0+m;
    tkHouse(K,hu,vf,hw,d,1,{fs:fs0,col:col0,roof,doors:[6],chim:r()<0.5?[hu+(flip?11.2:0.8)]:[],trim:trim0,num,porch:2,rh:2.5,plain:true});doorU.push(hu+6);
    sbPort(K,cu,vf-0.5,cw,5.4,trim0);drive(cu+0.2,cu+cw-0.2,vf-5.6,vf-3.2);dv=[[cu,cu+cw]];path(hu+6,vf,hu+6);beds(hu,hu+hw,vf,[hu+6]);hu=Math.min(hu,cu);hw+=cw;}
  else if(kind==='semi'){hw=16;vf=-(5+r()*2);const m=(pw-hw)/2;hu=u0+m;const FKb=r()<0.6;
    tkHouse(K,hu,vf,hw,d,2,{fs:fs0,col:col0,roof,doors:[4,12],chim:[hu+8],trim:trim0,num,porch:1+Math.floor(r()*2),plain:true});doorU.push(hu+4,hu+12);
    if(FKb){const FK=frKit(K.k,trFace(hu+hw/2,vf-d/2,hw,d,2));sbBay(K,FK,1.9,trim0,roof);sbBay(K,FK,14.1,trim0,roof);}
    if(m>=2.6){drive(u0+0.2,hu-0.2,vf-4,vf-1.5-r()*1.5);drive(hu+hw+0.2,u1-0.2,vf-4,vf-1.5-r()*1.5);dv=[[u0,hu],[hu+hw,u1]];}
    for(const u of doorU)path(u,vf,u);tkBound(K,hu+8,vf,hu+8,-0.3,'hedge',pick([0x3d6b3a,0x477a3f,0x386334],r));beds(hu,hu+hw,vf,doorU.concat(FKb?[hu+1.9,hu+14.1]:[]));}
  else{hw=8;vf=-(5.5+r()*2);const gw=3.6,m=(pw-hw-gw)/2,gu=flip?u0+m:u0+m+hw,bay=r()<0.65,ba=flip?6.05:1.95;hu=flip?u0+m+gw:u0+m;
    tkHouse(K,hu,vf,hw,d,2,{fs:fs0,col:col0,roof,doors:[4],chim:r()<0.55?[hu+(flip?7.3:0.7)]:[],trim:trim0,num,porch:1+Math.floor(r()*2),across:r()<0.25,plain:true});doorU.push(hu+4);
    if(bay)sbBay(K,frKit(K.k,trFace(hu+hw/2,vf-d/2,hw,d,2)),ba,trim0,roof);
    sbGarage(K,gu,vf-1,gw,6,r()<0.5?col0:trim0,roof,trim0);drive(gu+0.1,gu+gw-0.1,vf-1,vf+1.8+r()*1.4);dv=[[gu,gu+gw]];
    path(hu+4,vf,r()<0.5?hu+4:(flip?gu+gw:gu));beds(hu,hu+hw,vf,[hu+4].concat(bay?[hu+ba]:[]));if(r()<0.7)sbBins(K,flip?gu-0.5:gu+gw+0.3,vf-1.6);hu=Math.min(hu,gu);hw+=gw;}
  // the front: a letter box by the path, a small tree or shrubs on the lawn, sometimes a low hedge along the pavement
  const onDrive=u=>dv.some(([a,b])=>u>a-0.8&&u<b+0.8);
  if(doorU.length&&r()<0.8)sbPost(K,doorU[0]+0.85,-0.5);
  if(r()<o.hedge)tkBound(K,u0+0.2,-0.4,u1-0.2,-0.4,'hedge',pick([0x3d6b3a,0x477a3f,0x386334],r),dv.map(([a,b])=>[a-u0-0.6,b-u0+0.2]).concat(doorU.map(u=>[u-u0-0.9,u-u0+0.5])));
  for(let i=0;i<2;i++){const u=u0+1.5+r()*(pw-3),v=-1.4-r()*Math.max(0.2,-vf-3.4);if(onDrive(u)||doorU.some(q=>Math.abs(q-u)<1.6))continue;
    if(r()<0.4)tkTree(K,u,v,0.5+r()*0.25);else if(r()<0.6)shrub(P,u,TK_Y+0.04,v,0.5+r()*0.3,pick([0x4c8540,0x3d6b3a,0x5a8a46],r));else P.blob(u,TK_Y+0.04,v,0.9,0.5,0.9,pick(TK_BLOOMS,r),{seg:6,rings:3,lump:0.2});}
  // behind: the garden between its fences; a gate in the fence beside the house
  const vb=vf-d;sbBack(K,u0+0.15,u1-0.15,vb,-dep+0.3);
  tkBound(K,u0,vf-2,u0,-dep+0.2,'fence',SB_FENCE);
  if(hu-u0>0.9)tkBound(K,u0,vf-2,hu,vf-2,'fence',SB_FENCE,hu-u0>1.6?[[hu-u0-1.1,hu-u0-0.1]]:[]);
  if(u1-hu-hw>0.9)tkBound(K,hu+hw,vf-2,u1,vf-2,'fence',SB_FENCE,u1-hu-hw>1.6?[[0.1,1.1]]:[]);
  return {dv};}
/* one side of a suburban street: plots side by side from u = -len/2 to len/2, each dep deep, of the kinds in o.kinds
   (sbPal); street trees on the pavement between the drives */
function sbRow(K,len,dep,o){const {r}=K,W={detached:15,semi:22,bungalow:17,modern:15},plots=[];let tot=0,guard=0;
  while(len-tot>=14.4&&guard++<30){let kd=sbRoll(o.kinds,r);if(W[kd]>len-tot)kd=o.kinds.some(q=>q[0]==='modern')&&r()<0.5?'modern':'detached';plots.push(kd);tot+=Math.min(W[kd],len-tot);}
  if(!plots.length)return;const extra=(len-plots.reduce((a,kd)=>a+W[kd],0))/plots.length;let u=-len/2,num=o.num||1;const drives=[];
  for(const kd of plots){const pw=W[kd]+extra,P=sbPlot(K,u,pw,dep,kd,o,num);drives.push(...P.dv);num+=kd==='semi'?4:2;u+=pw;}
  tkBound(K,len/2,-9,len/2,-dep+0.2,'fence',SB_FENCE);tkBound(K,-len/2,-dep+0.1,len/2,-dep+0.1,'fence',SB_FENCE);
  for(let t=-len/2+4;t<len/2-3;t+=9+r()*5){if(drives.some(([a,b])=>t>a-1.6&&t<b+1.6))continue;if(r()<0.75)tkTree(K,t,3.1,0.7+r()*0.25);}}
/* a house on its own beside a winding lane or road (js/lanes.js, js/parkway.js): its front wall's middle at (x, z) in
   block k, facing (fdx, fdz); 8 m wide, d deep. The same houses as a suburb's rows: a real door under a porch, often a
   bay window, flowers under the windows, the bins */
function sbLaneHouse(k,x,z,fdx,fdz,d,floors){const K=tkKit(k,x,z,Math.atan2(fdx,fdz),rng(hash2(Math.round((k.ox+x)*3),Math.round((k.oz+z)*5)))),r=K.r,o=sbPal(cityAt(Math.floor(k.ox/CH),Math.floor(k.oz/CH)));
  K.run(()=>{const [fs,col,trim]=sbWall(o,r),roof=pick(o.roofs,r),bay=r()<0.6,side=r()<0.5?-1:1;
    tkHouse(K,-4,0,8,d,floors,{fs,col,roof,doors:[4],chim:r()<0.6?[side*3.3]:[],trim,porch:1+Math.floor(r()*2),across:r()<0.25,plain:true,rh:floors===1?2.5:0,num:1+Math.floor(r()*30)*2});
    if(bay)sbBay(K,frKit(k,trFace(0,-d/2,8,d,2)),side>0?1.95:6.05,trim,roof);
    if(r()<0.7){const s=bay?side:(r()<0.5?-1:1);tkBorder(K,s>0?0.95:-3.6,s>0?3.6:-0.95,0.42,0.55,4);}
    if(r()<0.5)sbBins(K,side*4.7-0.3,-1.3);});}
/* a city's block of homes on the street grid: either a row along each of its four sides (the two between the long
   rows one deep plot each, reaching to the middle), or two rows back to back with long gardens. C: the city */
function suburbHomes(k,C){const r0=rng(hash2(Math.round(k.ox)+31,Math.round(k.oz)-47)),ns=r0()<0.5,four=r0()<0.55,L=60,D=four?22:29.6,o=sbPal(C);
  for(let s=0;s<4;s++){const long=(s%2===0)===ns;if(!long&&!four)continue;const len=long?L:L-2*D-0.4,h=s*Math.PI/2,x=s===1?30:s===3?-30:0,z=s===0?30:s===2?-30:0;
    const K=tkKit(k,x,z,h,rng(hash2(Math.round(k.ox+x)*3+s+7,Math.round(k.oz+z)*5-s)));
    K.run(()=>sbRow(K,len,long?D:29.7,{...o,num:1+s*30+Math.floor(K.r()*15)*2}));}
  // (with two rows only, the other two sides are the end plots' fences: a few trees on those pavements)
  if(!four)for(const sd of [-1,1])for(const t of [-20,-7,7,20])if(r0()<0.7){const K=tkKit(k,ns?sd*33.1:t,ns?t:sd*33.1,0,r0);K.run(()=>tkTree(K,0,0,0.7+r0()*0.25));}}
export {SB_PAVE,SB_TAR,SB_FENCE,SB_CLAD,SB_GDOOR,SB_WHITE,sbPal,sbRoll,sbWall,sbGarage,sbPort,sbBay,sbBins,sbPost,sbBack,sbPlot,sbRow,sbLaneHouse,suburbHomes};

/* ---------- 34 East: Pocket City's upscale boulevard, from 3 South (the Goldcrest Bridge) up to Main Street ---------- */
import {B_PAL,FAC_PAL,LOT,NEW_WORLD,TALL_PAL,pick,shade} from './util.js';
import {door,lamp} from './world.js';
import {bakePerson} from './cruise.js';
import {eFrame} from './estate.js';
import {night,signText} from './index.js';  // (files loaded later: index.js runs every module in order)
// The street x = BLVD.x·80 between junctions (34, 0) and (34, 3) is 20 m wide like Goldcrest's: the blocks either side,
// (33, 0..2) and (34, 0..2), pull their kerb on its side back to ±BLVD_K (30) instead of ±LOT (34) (blvdCover, through
// pwCover, so groundY and the minimap follow; kerbX for the corner lamps, signals and street signs), with a parking
// lane outside a white line at the old kerb. Their pavement walkers keep 2 m inside the new kerb (blvdLoop, the loop's
// rectangle: pathAt in js/people.js) and don't cross at its junctions (no zebras there either: blvdZebra, the land
// map's alpha). Each block (blvdBlock) faces the boulevard with hotels (a tower with a canopy, red carpet, doorman,
// its name in neon) and restaurants (striped awnings, neon names, terraces of tables with parasols, people eating,
// string lights, planters along the walk), and mid-rise buildings at the back on the next street.
const BLVD={x:34,z0:0,z1:3},BLVD_K=30;
// which side of block (cx, cz) faces the boulevard: 1 its east side (block column 33), -1 its west side (34), else 0
function blvdSide(cx,cz){if(NEW_WORLD||cz<BLVD.z0||cz>=BLVD.z1)return 0;return cx===BLVD.x-1?1:cx===BLVD.x?-1:0;}
const blvdNode=(nx,nz)=>nx===BLVD.x&&nz>=BLVD.z0&&nz<=BLVD.z1;
// the kerb's distance from the block's middle on its x side sx
const kerbX=(cx,cz,sx)=>blvdSide(cx,cz)===sx?BLVD_K:LOT;
const blvdCover=(cx,cz)=>{const s=blvdSide(cx,cz);return s?(s>0?[-LOT,BLVD_K,-LOT,LOT]:[-BLVD_K,LOT,-LOT,LOT]):null;};
const blvdLoop=(cx,cz)=>{const s=blvdSide(cx,cz);return s?(s>0?[-32,BLVD_K-2,-32,32]:[2-BLVD_K,32,-32,32]):null;};
// the corners of block (cx, cz) at a boulevard junction (bits: 1 north-west, 2 north-east, 4 south-east, 8 south-west):
// no zebras painted there
function blvdZebra(cx,cz){return (blvdNode(cx,cz)?1:0)|(blvdNode(cx+1,cz)?2:0)|(blvdNode(cx+1,cz+1)?4:0)|(blvdNode(cx,cz+1)?8:0);}
const NEON=[0xff3fa4,0x3ff0ff,0xb45cff,0xffd23f,0x5cff8a,0xff6a3d];
const HOTEL_NAMES=['THE AURELIA','GRAND MERIDIAN','HOTEL LUMEN','THE ORCHID','BELLEVUE','THE SAPPHIRE'];
const DINE_NAMES=['BISTRO NOIR','SUSHI ZEN','TRATTORIA','LE JARDIN','THE GRILL','OYSTER BAR','TAPAS','NOODLE HOUSE','STEAKHOUSE','CAFE ROSE','LA LUNA','SPICE ROUTE'];
// a word in neon letters stacked down a blade sign, readable from both ways along the street (faces ±u)
function blvdBlade(F,u,v,y,word,col,c){const {k}=F,fp=F.fx?(F.fx>0?'-z':'+z'):(F.fz>0?'+x':'-x'),fm=fp[0]==='+'?'-'+fp[1]:'+'+fp[1],n=word.length,h=n*6*c+0.6;
  F.box(u,y,v,0.3,h,1.6,0x1e2128);
  for(let i=0;i<n;i++){const ch=word[i],yy=y+h-0.3-(i+1)*6*c;for(const [s,f] of [[1,fp],[-1,fm]]){const [x,z]=F.pt(u+s*0.17,v);signText(k.G,ch,x,yy,z,c,col,f);}}
  F.box(u,y-0.06,v,0.36,0.06,1.66,col,undefined,k.G);F.box(u,y+h,v,0.36,0.06,1.66,col,undefined,k.G);}
// a table for two or four on the terrace at (u, v), maybe with a parasol, and some people eating at it
function blvdTable(F,u,v,parasol,busy){const {k,r}=F;
  F.box(u,0.2,v,0.12,0.72,0.12,0x2b2d33);F.box(u,0.92,v,0.95,0.05,0.95,0xf4f1ea);F.sol(u,v,0.9,0.9,1);
  for(const s of [-1,1]){const cu=u+s*0.85;F.box(cu,0.2,v,0.42,0.45,0.42,0x3e3a36);F.box(cu+s*0.2,0.65,v,0.06,0.45,0.42,0x3e3a36);
    if(busy&&r()<0.7){const [x,z]=F.pt(cu,v),wx=-s*F.fz,wz=s*F.fx;bakePerson(k.P,x,0.2,z,wx,wz,'sit',r,false,0.45);}}
  if(parasol){F.box(u,0.97,v,0.07,1.6,0.07,0x8a8f96);F.box(u,2.55,v,2.6,0.1,2.6,pick([0xf4efe4,0x1d3557,0x8e1b2a,0x2b4b3a],r));}}
// a restaurant from u0 to u1, its front at v = 19: a two- or three-storey building with a lit glass front, a striped
// awning, its name in neon above it, neon tubes along its roofline, and its terrace out to the planters
function blvdDine(F,u0,u1,name){const {k,r}=F,W=u1-u0,u=(u0+u1)/2,fl=2+(r()<0.5?1:0),H=fl*3.5,col=pick(B_PAL,r),neon=pick(NEON,r),aw=pick([0x8e1b2a,0x1d3557,0x2b4b3a,0x5a2d6e,0x1e2128],r);
  F.box(u,0.2,11,W-0.4,H,16,col,pick(FAC_PAL,r),k.B);F.box(u,0.2+H,11,W,0.5,16.4,shade(col,0.8));F.sol(u,11,W-0.4,16,H+0.7);
  F.box(u,0.3,19.02,W-2,2.9,0.08,0xffd9a0,undefined,k.G);for(let x=u0+1;x<=u1-1+0.01;x+=(W-2)/Math.max(1,Math.round((W-2)/3)))F.box(x,0.2,19.08,0.14,3.1,0.12,0x2b2d33);
  {const [x,z]=F.pt(u,19);door(k,x,z,F.fx,F.fz,'shop');}
  // the awning: stripes out to v 23.5, a valance along its front, lights under it
  const n=Math.max(2,Math.round(W-1));for(let i=0;i<n;i++){const su=u0+0.5+(i+0.5)*(W-1)/n,c=i&1?0xf4f1ea:aw;F.box(su,3.4,21.25,(W-1)/n,0.12,4.5,c);F.box(su,3.05,23.5,(W-1)/n,0.36,0.08,c);}
  for(const s of [-1,1]){const [x,z]=F.pt(u+s*W/4,21.5);k.hlamps.push(k.ox+x,3.2,k.oz+z,9,0.3);}
  {const [x,z]=F.pt(u,19.1);signText(k.G,name,x,4.1,z,Math.min(0.22,(W-2.4)/(name.length*4)),neon,F.face());}
  F.box(u,H-0.1,19.15,W,0.14,0.14,neon,undefined,k.G);for(const s of [-1,1])F.box(u+s*(W/2-0.07),3.9,19.15,0.14,H-4,0.14,neon,undefined,k.G);
  // the terrace: tables under the awning and under parasols beyond it, a waiter, planters along the walk
  const busy=1-0.5*night;
  for(let tu=u0+1.8;tu<=u1-1.8;tu+=3.4){blvdTable(F,tu,21.6,false,r()<busy);blvdTable(F,tu,24.9,true,r()<busy);}
  if(r()<0.8){const [x,z]=F.pt(u0+1,23.2);bakePerson(k.P,x,0.2,z,F.fx,F.fz,'stand',r,true);}
  for(const [a,b] of [[u0+0.3,u-1.1],[u+1.1,u1-0.3]]){const m=(a+b)/2,l=b-a;if(l<1)continue;F.box(m,0.2,26.55,l,0.45,0.7,0x8a6f5a);F.box(m,0.65,26.55,l-0.1,0.5,0.55,0x3f6e34);F.sol(m,26.55,l,0.7,1.1);}
  // string lights over the terrace, sagging between posts at its corners
  for(const s of [-1,1]){F.box(u+s*(W/2-0.4),0.2,26.1,0.1,3.6,0.1,0x2b2d33);}
  for(let t=0;t<=1.001;t+=1/Math.round(W/0.9)){const uu=u0+0.4+t*(W-0.8);F.box(uu,3.55-0.45*Math.sin(Math.PI*t),26.1,0.16,0.16,0.16,0xffe2a0,undefined,k.G);}}
// a hotel from u0 to u1: a two-storey lit glass lobby, the tower above (its crown outlined in neon), a canopy on
// columns over the pavement with the hotel's name in neon, a red carpet, a doorman, a neon HOTEL blade at its corner
function blvdHotel(F,u0,u1,name){const {k,r}=F,W=u1-u0,u=(u0+u1)/2,fl=12+(r()*8|0),H=7+(fl-2)*3.5,col=pick([0xe8e2d6,0xd6dce2,0xcfc6b4,0x2f3640],r),neon=pick(NEON,r);
  F.box(u,0.2,6,W,7,24,0xf2e6cf,'glass',k.B);F.box(u,7.2,5.5,W-1.2,H-7,23,col,pick(['glass','deco','classic'],r),k.B);F.sol(u,6,W,24,H+1.6);
  F.box(u,0.2+H,5.5,W-0.8,1.2,22.6,shade(col,0.75));
  F.box(u,H+1.3,17.1,W-1.2,0.18,0.18,neon,undefined,k.G);F.box(u,H+1.3,-6.1,W-1.2,0.18,0.18,neon,undefined,k.G);
  for(const s of [-1,1])F.box(u+s*(W/2-0.7),H+1.3,5.5,0.18,0.18,23.2,neon,undefined,k.G);
  {const [x,z]=F.pt(u,17.15);signText(k.G,name,x,H-3,z,Math.min(0.5,(W-3)/(name.length*4)),neon,F.face());}
  // the entrance: canopy, columns, the name lit along its fascia, the carpet and a doorman
  F.box(u,4.2,22.6,11,0.5,9.2,0x3b2f25);F.box(u,4.0,27.15,11,0.2,0.1,0xffe2a0,undefined,k.G);
  for(const s of [-1,1]){F.box(u+s*4.9,0.2,26.6,0.4,4,0.4,0xc9a45c);F.sol(u+s*4.9,26.6,0.45,0.45,4.4);}
  {const [x,z]=F.pt(u,27.25);signText(k.G,name,x,4.25,z,Math.min(0.08,9.6/(name.length*4)),0xffe4a8,F.face());}
  F.box(u,0.205,22.5,2.4,0.03,9,0x8e1b2a);
  {const [x,z]=F.pt(u,18);door(k,x,z,F.fx,F.fz,'office');}
  for(const s of [-1,1]){const [x,z]=F.pt(u+s*2.2,19.2);bakePerson(k.P,x,0.2,z,F.fx,F.fz,'stand',r,true);k.hlamps.push(k.ox+x,3.9,k.oz+z,10,0.4);}
  for(const s of [-1,1]){F.box(u+s*7.5,0.2,19.8,1.4,0.7,1.4,0x8a6f5a);F.box(u+s*7.5,0.9,19.8,0.9,1.6,0.9,0x3f6e34);F.sol(u+s*7.5,19.8,1.4,1.4,1.2);}
  blvdBlade(F,u0+1.2,18.4,9,'HOTEL',neon,0.32);}
// a block on the boulevard: the lot (its kerb on the boulevard's side at BLVD_K), a tiled terrace along the front,
// the parking lane's line, then the frontage (a hotel and restaurants, or restaurants all along) and mid-rise
// buildings on the street behind
function blvdBlock(k,cx,cz){const s=blvdSide(cx,cz),F=eFrame(k,0,0,s,0),{r}=k;k.type='boulevard';k.cover=blvdCover(cx,cz);
  F.box(0,0,-2,68,0.2,64,0xb9b2a5);
  F.box(0,0,29.85,68,0.24,0.3,0x8f897e);F.box(0,0,-33.85,68,0.24,0.3,0x8f897e);for(const e of [-1,1])F.box(e*33.85,0,-2,0.3,0.24,64,0x8f897e);
  F.box(0,0.2,24.5,66,0.02,10.6,0xd9cdb5);for(let t=-32;t<32;t+=4)F.box(t+1,0.205,24.5,2,0.02,10.6,0xcbbd9f);
  F.box(0,0.005,34.1,56,0.02,0.15,0xe8e6df);  // (the parking lane's line)
  // the frontage: a hotel at one end on alternate blocks, else restaurants all along
  const names=DINE_NAMES.slice(),pickName=()=>names.splice(r()*names.length|0,1)[0];
  const hotel=(cz+(s>0?0:1))%2===0,he=r()<0.5?-1:1;let a=-30,b=30;
  if(hotel){const h0=he<0?-30:6,h1=he<0?-6:30;blvdHotel(F,h0,h1,HOTEL_NAMES[(cz*2+(s>0?0:1))%HOTEL_NAMES.length]);if(he<0)a=-5;else b=5;}
  const n=Math.max(1,Math.round((b-a)/17));for(let i=0;i<n;i++){const u0=a+(b-a)*i/n,u1=a+(b-a)*(i+1)/n;blvdDine(F,u0+0.3,u1-0.3,pickName());}
  // the back: one or two mid-rise buildings on the street behind, a service lane between
  const two=r()<0.6;for(let i=0;i<(two?2:1);i++){const u0=two?(i?1:-30):-30,u1=two?(i?30:-1):30,u=(u0+u1)/2,W=u1-u0,fl=4+(r()*5|0),H=fl*3.5,col=pick(B_PAL,r);
    F.box(u,0.2,-19.5,W,H,19,col,pick(TALL_PAL,r),k.B);F.box(u,0.2+H,-19.5,W+0.3,0.5,19.3,shade(col,0.8));F.sol(u,-19.5,W,19,H+0.7);
    F.box(u,0.2,-29.06,2,2.6,0.12,0x2b2d33);{const [x,z]=F.pt(u,-29);door(k,x,z,-F.fx,-F.fz,r()<0.5?'apartment':'shop');}}
  // street lamps on the boulevard's kerb (besides the corner ones)
  {const [x,z]=F.pt(0,BLVD_K-1.2);lamp(k,x,z);}}
export {BLVD,BLVD_K,blvdSide,blvdNode,kerbX,blvdCover,blvdLoop,blvdZebra,NEON,HOTEL_NAMES,DINE_NAMES,blvdBlade,
  blvdTable,blvdDine,blvdHotel,blvdBlock};

/* ---------- parkways: one long winding road through a patch of several blocks ---------- */
import {BRICK_COLS,B_PAL,CAR_COLS,CH,COAST_CZ,GREENS,HALF,HOUSE_PAL,LOT,ROOF_PAL,clamp,hash2,pick,rng,shade} from './util.js';
import {cityAt,countryOpen,isCountry,landAround,roadKey} from './worldplan.js';
import {CUSTOM,SHOP_COLS,door,shopAwning,shopSign,solid,tree} from './world.js';
import {LANE_W,drawLane,laneCurve,laneDist} from './lanes.js';
import {DEPOT_CLOSED,ELOT,GC_CLOSED,ML_CLOSED,airportAt,bldTrim,blvdCover,blvdSide,castleNode,castleTouch,chimney,
  estateAt,gptAt,makeCar,mlBlock,pickCarType,placeCar} from './index.js';  // (files loaded later: index.js runs every module in order)
// Here and there, a rectangle of 2-3 x 2-3 blocks has no grid streets inside it. Instead one winding road snakes
// all the way through, from a street on one side to the street on the opposite side, with houses, small shops,
// trees and lamps along it. The streets around the area stay normal. Traffic never turns into the removed streets
// (roadOpen), pedestrians don't walk there, and the ground over those streets is raised grass (pwCover, groundY).
// Each block draws only its own stretch of the shared road (drawLane's `own`), so the road joins up seamlessly.
const PW_CELL=7;  // the map is split into 7 x 7-block cells; some cells hold one parkway, never touching a cell edge
const _pwCache=new Map();
function parkwayRegion(gx,gz){
  const key=gx+','+gz;if(_pwCache.has(key))return _pwCache.get(key);
  const r=rng(hash2(gx+501,gz-733));let reg=null;
  // one fixed parkway a few blocks north-west of the start, so it's easy to find; elsewhere 45% of cells
  if(gx===-1&&gz===-1)reg={x0:-6,z0:-4,w:3,h:3};
  else if(r()<0.45){const w=2+(r()*2|0),h=2+(r()*2|0);
    reg={x0:gx*PW_CELL+1+(r()*(PW_CELL-w-1)|0),z0:gz*PW_CELL+1+(r()*(PW_CELL-h-1)|0),w,h};
    // not downtown, not near the coast, and never over a landmark
    for(let i=0;i<w&&reg;i++)for(let j=0;j<h&&reg;j++){const cx=reg.x0+i,cz=reg.z0+j;
      if(Math.hypot(cx+0.5,cz+0.5)<4.5||cityAt(cx,cz)&&Math.hypot(cx+0.5-cityAt(cx,cz).c[0],cz+0.5-cityAt(cx,cz).c[1])<4.5||cz>=COAST_CZ-1||!landAround(cx,cz,2)||!cityAt(cx,cz)||CUSTOM[cx+','+cz]||airportAt(cx,cz)||gptAt(cx,cz)||mlBlock(cx,cz))reg=null;}}  // (nor where a main line runs: js/mainline.js)
  if(reg)reg.seed=hash2(reg.x0*7+3,reg.z0*11-5);
  _pwCache.set(key,reg);return reg;
}
// the parkway this block belongs to, or null
function parkwayAt(cx,cz){
  const reg=parkwayRegion(Math.floor(cx/PW_CELL),Math.floor(cz/PW_CELL));
  return reg&&cx>=reg.x0&&cx<reg.x0+reg.w&&cz>=reg.z0&&cz<reg.z0+reg.h?reg:null;
}
// is the street from junction `node` one block in direction d open? (Closed if both blocks beside it are one parkway.)
function roadOpen(node,d){
  const [nx,nz]=node,[dx,dz]=d;let a,b;
  const at=(x,z)=>parkwayAt(x,z)||airportAt(x,z)||gptAt(x,z);  // (the airports and the terminus have no streets inside either)
  if(dx){const x=Math.min(nx,nx+dx);a=at(x,nz-1);b=at(x,nz);}
  else{const z=Math.min(nz,nz+dz);a=at(nx-1,z);b=at(nx,z);}
  return !(a&&a===b)&&countryOpen(node,d)&&!ML_CLOSED.has(roadKey(node,d))&&!GC_CLOSED.has(roadKey(node,d))&&!DEPOT_CLOSED.has(roadKey(node,d))&&!castleNode(nx,nz)&&!castleNode(nx+dx,nz+dz);  // (and the streets inside Rivermeet Castle's grounds: js/castle.js)  // (and the countryside's missing streets: js/worldplan.js)
}
// the raised ground of a parkway block, in block coordinates [minX, maxX, minZ, maxZ]: to the block's edge (over
// the removed street) on sides inside the parkway, to the kerb (34) on sides facing a real street
const _pwCover=new Map();
function pwCover(cx,cz){
  const key=cx+','+cz;if(_pwCover.has(key))return _pwCover.get(key);
  const reg=parkwayAt(cx,cz)||airportAt(cx,cz)||gptAt(cx,cz);let c=null;
  if(reg){const op=(n,d,L)=>roadOpen(n,d)?L:Math.sign(L)*HALF;  // (an outer edge reaches over a street that isn't there: an airport out in the countryside)
    c=[cx>reg.x0?-HALF:op([cx,cz],[0,1],-LOT),cx<reg.x0+reg.w-1?HALF:op([cx+1,cz],[0,1],LOT),cz>reg.z0?-HALF:op([cx,cz],[1,0],-LOT),cz<reg.z0+reg.h-1?HALF:op([cx,cz+1],[1,0],LOT)];}
  else if(isCountry(cx,cz)||castleTouch(cx,cz)||[[[cx,cz],[0,1]],[[cx+1,cz],[0,1]],[[cx,cz],[1,0]],[[cx,cz+1],[1,0]]].some(([n,d])=>ML_CLOSED.has(roadKey(n,d))||DEPOT_CLOSED.has(roadKey(n,d))))c=[roadOpen([cx,cz],[0,1])?-LOT:-HALF,roadOpen([cx+1,cz],[0,1])?LOT:HALF,roadOpen([cx,cz],[1,0])?-LOT:-HALF,roadOpen([cx,cz+1],[1,0])?LOT:HALF];  // countryside: grass over the streets that aren't there (a main line's station: paving over the street it closes)
  else if(estateAt(cx,cz))c=[-ELOT,ELOT,-ELOT,ELOT];
  else if(blvdSide(cx,cz))c=blvdCover(cx,cz);  // the boulevard's kerb further back (js/boulevard.js)  // Goldcrest Island's smaller lots: wider streets (js/estate.js)
  _pwCover.set(key,c);return c;
}
// the road: from the middle of a block on one side to the opposite side, wandering in between (world coordinates)
const _pwRoad=new Map();
function parkwayRoad(reg){
  if(_pwRoad.has(reg))return _pwRoad.get(reg);
  const r=rng(reg.seed),ax=reg.w>=reg.h,n=ax?reg.w:reg.h,m=ax?reg.h:reg.w,U0=(ax?reg.x0:reg.z0)*CH,V0=(ax?reg.z0:reg.x0)*CH,UL=n*CH,VL=m*CH;
  const vAt=()=>V0+((r()*m|0)+0.5)*CH+(r()-0.5)*20,vin=vAt(),vout=vAt();
  const cp=[[U0+HALF-LOT,vin],[U0+18,vin]];let v=vin;
  for(let u=U0+52;u<U0+UL-46;u+=32){v=clamp(v+(r()-0.5)*80,V0+20,V0+VL-20);cp.push([u,v]);}
  cp.push([U0+UL-18,vout],[U0+UL-(HALF-LOT),vout]);
  const pts=laneCurve(ax?cp:cp.map(([u,v])=>[v,u]));
  _pwRoad.set(reg,pts);return pts;
}

/* one block of a parkway: grass over everything (including the removed streets), its stretch of the road, and
   houses, small shops and trees along it */
function parkwayBlock(k,cx,cz,reg){
  const {B,P,r}=k,[x0,x1,z0,z1]=pwCover(cx,cz),hw=LANE_W/2;
  P.box((x0+x1)/2,0,(z0+z1)/2,x1-x0,0.2,z1-z0,GREENS[reg.seed%GREENS.length]);  // one shade for the whole parkway, so no seams
  // a pavement and kerb along each side that faces a real street
  if(x0===-LOT){P.box(-LOT+1,0.2,(z0+z1)/2,2,0.02,z1-z0,0xb9b2a5);P.box(-LOT+0.15,0,(z0+z1)/2,0.3,0.24,z1-z0,0x8f897e);}
  if(x1===LOT){P.box(LOT-1,0.2,(z0+z1)/2,2,0.02,z1-z0,0xb9b2a5);P.box(LOT-0.15,0,(z0+z1)/2,0.3,0.24,z1-z0,0x8f897e);}
  if(z0===-LOT){P.box((x0+x1)/2,0.2,-LOT+1,x1-x0,0.02,2,0xb9b2a5);P.box((x0+x1)/2,0,-LOT+0.15,x1-x0,0.24,0.3,0x8f897e);}
  if(z1===LOT){P.box((x0+x1)/2,0.2,LOT-1,x1-x0,0.02,2,0xb9b2a5);P.box((x0+x1)/2,0,LOT-0.15,x1-x0,0.24,0.3,0x8f897e);}
  // this block's stretch of the road
  const pts=parkwayRoad(reg).map(([x,z])=>[x-k.ox,z-k.oz]),lines=[pts];
  const own=([x,z])=>x>=-HALF&&x<HALF&&z>=-HALF&&z<HALF;
  drawLane(k,pts,false,0,[],[],own,38);
  // does a w x d footprint fit: on this block's grass, off the road, and clear of what's already here?
  const placed=[],fits=(x,z,w,d,m)=>x-w/2>x0+1.5&&x+w/2<x1-1.5&&z-d/2>z0+1.5&&z+d/2<z1-1.5&&
    placed.every(([a,b,c,e])=>Math.abs(x-a)>(w+c)/2+2||Math.abs(z-b)>(d+e)/2+2)&&
    [[0,0],[-1,-1],[1,-1],[-1,1],[1,1],[0,-1],[0,1],[-1,0],[1,0]].every(([a,b])=>laneDist(x+a*w/2,z+b*d/2,pts)>hw+m);
  // walk along our stretch and line it with houses, small shops and clumps of trees, all facing the road
  for(let i=4;i<pts.length-4;i+=6){if(!own(pts[i]))continue;
    for(const s of [-1,1]){
      const a=pts[i-1],b=pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*s,nz=dx/l*s,fx=Math.abs(nx)>Math.abs(nz),roll=r();
      if(roll<0.5){  // a house with a front path
        const w=8+r()*3,d=7+r()*2,[sx,sz]=fx?[d,w]:[w,d],off=hw+5.5+(fx?sx:sz)/2,x=pts[i][0]+nx*off,z=pts[i][1]+nz*off;
        if(!fits(x,z,sx,sz,2.5))continue;placed.push([x,z,sx,sz]);
        const h=(r()<0.55?2:1)*3.5,col=pick(HOUSE_PAL,r);
        const rh=2+r()*1.2;B.box(x,0.2,z,sx,h,sz,col,'house');P.roof(x,0.2+h,z,sx+0.8,rh,sz+0.8,pick(ROOF_PAL,r),!fx,col);solid(k,x,z,sx/2,sz/2,0.2+h+3.2);chimney(k,x,z,sx,sz,h,rh,!fx);
        const fdx=fx?-Math.sign(nx):0,fdz=fx?0:-Math.sign(nz),fx0=x+fdx*sx/2,fz0=z+fdz*sz/2,gap=Math.max(0.5,laneDist(fx0,fz0,pts)-hw);
        P.box(fx0+fdx*0.05,0.2,fz0+fdz*0.05,fx?0.12:1.2,2.3,fx?1.2:0.12,0x6b4a2f);door(k,fx0,fz0,fdx,fdz,'house',h>4?2:1);
        P.box(fx0+fdx*gap/2,0.2,fz0+fdz*gap/2,fx?gap:3,0.08,fx?3:gap,0x8e8a84);
        if(gap>4.8&&r()<0.3){const c=makeCar(pick(CAR_COLS,r),pickCarType(r));placeCar(c,k.ox+fx0+fdx*gap/2,k.oz+fz0+fdz*gap/2,Math.atan2(-fdx,-fdz));k.cars.push(c);}}
      else if(roll<0.7){  // a small shop or café: two or three floors, an awning and a little forecourt toward the road
        const w=11+r()*4,d=9+r()*3,[sx,sz]=fx?[d,w]:[w,d],off=hw+4+(fx?sx:sz)/2,x=pts[i][0]+nx*off,z=pts[i][1]+nz*off;
        if(!fits(x,z,sx,sz,2))continue;placed.push([x,z,sx,sz]);
        const fl=2+(r()*2|0),h=fl*3.5,fs=pick(['brick','classic','ribbon'],r),col=fs==='brick'?pick(BRICK_COLS,r):pick(B_PAL,r);
        B.box(x,0.2,z,sx,h,sz,col,fs);P.box(x,0.2+h,z,sx+0.3,0.45,sz+0.3,shade(col,0.82));solid(k,x,z,sx/2,sz/2,h+0.65);
        const fdx=fx?-Math.sign(nx):0,fdz=fx?0:-Math.sign(nz),fx0=x+fdx*sx/2,fz0=z+fdz*sz/2;
        bldTrim(k,x,z,sx,sz,0.2,fl,fs,col,{kind:'shop',front:fdx>0?0:fdx<0?1:fdz>0?2:3,f0:2});  // ledges and balconies (js/trim.js)
        P.box(fx0+fdx*0.05,0.2,fz0+fdz*0.05,fx?0.1:1.6,2.4,fx?1.6:0.1,0x2b2d33);const sd=door(k,fx0,fz0,fdx,fdz,'shop'),sc=SHOP_COLS[sd.shop];
        shopAwning(k,fx0,fz0,fdx,fdz,(fx?sz:sx)*0.8,2.95,sc);shopSign(k,fx0,fz0,fdx,fdz,Math.min((fx?sz:sx)*0.5,4.5),3.5,sc);
        P.box(fx0+fdx*1.9,0.2,fz0+fdz*1.9,fx?3.8:sx,0.05,fx?sz:3.8,0xcfc9bf);}
      else{  // a clump of trees
        const off=hw+4+r()*4,x=pts[i][0]+nx*off,z=pts[i][1]+nz*off;
        for(let t=0;t<3;t++){const tx=x+(r()-0.5)*7,tz=z+(r()-0.5)*7;if(fits(tx,tz,2.6,2.6,1.5)){tree(k,tx,tz,0.8+r()*0.5);placed.push([tx,tz,2.6,2.6]);}}}}}
  // and trees scattered over the rest of the grass
  for(let n=0;n<26;n++){const x=x0+3+r()*(x1-x0-6),z=z0+3+r()*(z1-z0-6);if(fits(x,z,2.6,2.6,2)){tree(k,x,z,0.8+r()*0.5);placed.push([x,z,2.6,2.6]);}}
  k.type='parkway';k.cover=[x0,x1,z0,z1];
}
export {PW_CELL,_pwCache,parkwayRegion,parkwayAt,roadOpen,_pwCover,pwCover,_pwRoad,parkwayRoad,parkwayBlock};

/* ---------- countryside: the land between the cities ---------- */
import {CAR_COLS,CH,GREENS,HOUSE_PAL,LOT,ROOF_PAL,SLATE_COLS,hash2,pick,rng,shade} from './util.js';
import {cityAt} from './worldplan.js';
import {swayed} from './geometry.js';
import {bench,door,fence,lamp,posRand,raised,solid,tree} from './world.js';
import {SEA_Y} from './coast.js';
import {pwCover} from './parkway.js';
import {HW_BLOCKS,ML_FW,MPR,RIVER_BED,RIV_BLOCKS,chimney,drawRiver,hills,hwEdge,makeCar,mlDist,mlRail,mprIn,mprMeadow,
  mrKey,oBox,onRiverBridge,placeCar,railMeadow,riverAt,riverGround,terBlock,tkBandstand,tkKit,tkPal,tkShopRow,
  tkTownHall,tkTownSign} from './index.js';  // (files loaded later: index.js runs every module in order)
// Outside the cities (CITIES in js/worldplan.js) an island is countryside: fields, woods, meadows and farms. A country
// road runs only every COUNTRY_EVERY blocks each way (countryOpen) and round the coast, so most blocks are grass right
// over the streets that aren't there (pwCover; makeChunk lays it). No pavements, street lamps or traffic lights, and
// country roads have no zebra crossings (landUv in js/coast.js). Hedges are solid, with gates, so you can drive into a
// field through a gap.
const CROPS=[[0xd9c25a,0xc8b049],[0x7fae4a,0x709e3f],[0x8a6a45,0x7a5c3b],[0xa8c460,0x97b452],[0xc9b46a,0xb8a35c]];  // wheat, green crop, ploughed, young shoots, stubble
const HEDGE=0x4f7d38;
function countryBlock(k,cx,cz){
  const {r}=k,[x0,x1,z0,z1]=pwCover(cx,cz);k.type='country';
  // which sides face a road (the grass stops at the verge there)
  const open={w:x0===-LOT,e:x1===LOT,n:z0===-LOT,s:z1===LOT};
  if(RIV_BLOCKS.has(cx+','+cz)){riverside(k,x0,x1,z0,z1,cx,cz);return;}  // a river runs through it (js/river.js)
  if(terBlock(cx,cz)){hills(k,cx,cz);return;}
  if(MPR.blk.has(mrKey(cx,cz))&&mprIn(cx,cz)){mprMeadow(k,x0,x1,z0,z1);return;}  // the pass road runs through it (js/mountains.js)  // open country away from everything: hills (js/terrain.js), maybe over a tunnel (js/mountains.js)
  if(mlRail(cx,cz)){railMeadow(k,x0,x1,z0,z1);if(HW_BLOCKS.has(cx+','+cz))k.type='roadside';return;}  // a main line runs through it (js/mltrack.js)
  if(HW_BLOCKS.has(cx+','+cz)){roadside(k,x0,x1,z0,z1);return;}  // a highway crosses it (js/highway.js)
  const roll=r();
  if(roll<0.5)fields(k,x0,x1,z0,z1,open);
  else if(roll<0.68)woods(k,x0,x1,z0,z1);
  else if(roll<0.86)farm(k,x0,x1,z0,z1,open);
  else meadow(k,x0,x1,z0,z1);
  // now and then a row of tall poplars along a road
  for(const [side,on] of Object.entries(open))if(on&&r()<0.25){const ax=side==='n'||side==='s',o=side==='n'||side==='w'?-31.5:31.5;
    for(let t=-28;t<=28;t+=8)if(r()<0.85)poplar(k,ax?t:o,ax?o:t);}
}
// a hedge from (a) to (b) along x (alongX) or z at `at`, with gaps [from, to] left open; solid
function hedge(k,a,b,at,alongX,gaps=[]){const {P}=k;let s=a;
  for(const [g0,g1] of gaps.concat([[b,b]]).sort((p,q)=>p[0]-q[0])){const e=Math.min(g0,b);
    if(e-s>0.5){const m=(s+e)/2;P.box(alongX?m:at,0.2,alongX?at:m,alongX?e-s:1.1,1.3,alongX?1.1:e-s,HEDGE);solid(k,alongX?m:at,alongX?at:m,alongX?(e-s)/2:0.55,alongX?0.55:(e-s)/2,1.5);}
    s=Math.max(s,g1);}}
// fields: two or three, side by side, each in rows of one crop, with hedges between and along the roads (a gate in each)
function fields(k,x0,x1,z0,z1,open){
  const {P,r}=k,ax=r()<0.5,n=2+(r()*2|0),A0=ax?z0:x0,A1=ax?z1:x1,B0=ax?x0:z0,B1=ax?x1:z1,w=(A1-A0)/n;
  for(let i=0;i<n;i++){const a0=A0+i*w+0.8,a1=A0+(i+1)*w-0.8,crop=pick(CROPS,r),rowAx=r()<0.5;
    // rows of the crop (light and dark stripes), along or across the field
    const L0=rowAx?B0+1:a0,L1=rowAx?B1-1:a1,W0=rowAx?a0:B0+1,W1=rowAx?a1:B1-1;
    for(let t=W0,j=0;t<W1-0.3;t+=2.2,j++){const tw=Math.min(2.2,W1-t),m=t+tw/2,lm=(L0+L1)/2,ll=L1-L0;
      const [u,v,su,sv]=rowAx?[m,lm,tw,ll]:[lm,m,ll,tw];P.box(ax?v:u,0.2,ax?u:v,ax?sv:su,0.06,ax?su:sv,crop[j%2]);}  // (u along A, v along B)
    if(crop===CROPS[0]||crop===CROPS[4])for(let b=0;b<4;b++)if(r()<0.6){const u=a0+2+r()*(a1-a0-4),v=B0+3+r()*(B1-B0-6);  // hay bales
      const [x,z]=ax?[v,u]:[u,v];P.box(x,0.26,z,1.5,1.2,1.5,0xd9c27a);solid(k,x,z,0.75,0.75,1.5);}
    if(i>0)hedge(k,B0,B1,A0+i*w,ax,[[B0+(B1-B0)*0.3,B0+(B1-B0)*0.3+5]]);}
  roadHedges(k,x0,x1,z0,z1,open);
}
// hedges along the sides that face a road, with a field gate in each
function roadHedges(k,x0,x1,z0,z1,open){const {r}=k,g=()=>{const c=(r()-0.5)*40;return [[c-3,c+3]];};
  if(open.n)hedge(k,x0+1,x1-1,z0+1,true,g());if(open.s)hedge(k,x0+1,x1-1,z1-1,true,g());
  if(open.w)hedge(k,z0+1,z1-1,x0+1,false,g());if(open.e)hedge(k,z0+1,z1-1,x1-1,false,g());}
// woods: trees of mixed sizes, thinner near the roads
function woods(k,x0,x1,z0,z1){const {P,r}=k;
  P.box((x0+x1)/2,0.2,(z0+z1)/2,x1-x0-2,0.04,z1-z0-2,0x5f9446);  // darker grass under the trees
  for(let i=0;i<46;i++){const x=x0+3+r()*(x1-x0-6),z=z0+3+r()*(z1-z0-6);if(r()<0.18)poplar(k,x,z);else tree(k,x,z,0.9+r()*0.7);}
  for(let i=0;i<10;i++)P.box(x0+3+r()*(x1-x0-6),0.2,z0+3+r()*(z1-z0-6),1.4+r(),0.7,1.4+r(),pick(GREENS,r));}  // undergrowth
// a farm: a farmhouse and a barn round a gravel yard reached by a track from a road, a silo, a fenced paddock and
// trees; sometimes a pickup in the yard (you can take it). Laid out in (f, s): f toward the road, s along it.
function farm(k,x0,x1,z0,z1,open){
  const {B,P,r}=k,sides=Object.keys(open).filter(q=>open[q]),side=sides.length?pick(sides,r):'n';
  const fx=side==='e'?1:side==='w'?-1:0,fz=side==='s'?1:side==='n'?-1:0,sx=fz?1:0,sz=fx?1:0,hs=r()<0.5?-1:1,j=(r()-0.5)*12;
  const at=(f,s)=>[fx*f+sx*(s+j),fz*f+sz*(s+j)],dim=(df,ds)=>fx?[df,ds]:[ds,df];
  const box=(gb,f,s,y,df,h,ds,c,w)=>{const [x,z]=at(f,s),[a,b]=dim(df,ds);gb.box(x,y,z,a,h,b,c,w);return [x,z,a,b];};
  box(P,14,0,0.2,22,0.05,22,0xa89a82);box(P,29.5,0,0.2,9,0.05,4,0xa89a82);  // the yard, and the track out to the road
  // the farmhouse on one side of the yard, its door facing the yard
  {const col=pick(HOUSE_PAL,r),[x,z,a,b]=box(B,14,hs*16,0.2,8,7,9,col,'house');P.roof(x,7.2,z,a+0.8,2.8,b+0.8,pick(ROOF_PAL,r),!!fz,col);solid(k,x,z,a/2,b/2,10);chimney(k,x,z,a,b,7,2.8,!!fz);
    const [dx,dz]=[-sx*hs,-sz*hs];box(P,14,hs*11.45,0.2,1.2,2.3,0.12,0x6b4a2f);const [ex,ez]=at(14,hs*11.5);door(k,ex,ez,dx,dz,'house',2);}
  // the barn behind the yard (big doors toward it), and a silo beside it
  {const bc=pick([0xa8432f,0x9c3b2a,0x8a6a45],r),[x,z,a,b]=box(P,-2,0,0.2,10,7,12,bc);P.roof(x,7.2,z,a+0.8,4,b+0.8,0x5a5f66,!!fz,bc);solid(k,x,z,a/2,b/2,11);
    box(P,3.06,0,0.2,0.14,4.6,5,0xe8e0d0);box(P,3.12,0,0.4,0.06,4.2,4.4,shade(bc,0.8));
    const [qx,qz]=at(-2,-hs*13);P.box(qx,0.2,qz,4,12,4,0xc9ccd0);for(const y of [4,8])P.box(qx,0.2+y,qz,4.1,0.3,4.1,0x9aa1aa);P.box(qx,12.2,qz,3,1,3,0x8a9098);solid(k,qx,qz,2,2,13.2);}
  // a fenced paddock behind the farmhouse
  {const [x,z]=at(-24,hs*14);P.box(x,0.2,z,16,0.04,16,0x8fbf62);fence(k,x,z-8,16,true);fence(k,x,z+8,16,true);fence(k,x-8,z,16,false);fence(k,x+8,z,16,false);tree(k,x+(r()-0.5)*10,z+(r()-0.5)*10,0.8);}
  for(let i=0;i<6;i++){const [x,z]=at(-28+r()*8,-hs*(18+r()*10));if(Math.abs(x)<32&&Math.abs(z)<32)tree(k,x,z,0.9+r()*0.4);}
  if(r()<0.5){const [x,z]=at(16,-hs*5);const c=makeCar(pick(CAR_COLS,r),'pickup');placeCar(c,k.ox+x,k.oz+z,Math.atan2(-fx,-fz));k.cars.push(c);}
  roadHedges(k,x0,x1,z0,z1,Object.fromEntries(Object.entries(open).map(([q,o])=>[q,o&&q!==side])));
}
// a meadow: long grass, scattered trees, wild flowers and often a pond
function meadow(k,x0,x1,z0,z1){const {P,r}=k;
  for(let i=0;i<9;i++)tree(k,x0+4+r()*(x1-x0-8),z0+4+r()*(z1-z0-8),0.9+r()*0.6);
  for(let i=0;i<40;i++){const x=x0+2+r()*(x1-x0-4),z=z0+2+r()*(z1-z0-4);P.box(x,0.2,z,0.5,0.1,0.5,pick([0xf4f1ea,0xe8b830,0xd96aa0,0xb07ad9],r));}
  if(r()<0.6){const x=(r()-0.5)*30,z=(r()-0.5)*30;P.box(x,0.2,z,14,0.06,10,0x8a7a5a);P.box(x,0.22,z,12.6,0.06,8.6,0x4a8fb8);}
}
// a block a highway crosses: meadow, with trees and flowers kept well off the road
function roadside(k,x0,x1,z0,z1){const {P,r}=k,clear=(x,z,m)=>hwEdge(k.ox+x,k.oz+z)>m;  // (m: metres clear of the road's edge)
  for(let i=0;i<16;i++){const x=x0+4+r()*(x1-x0-8),z=z0+4+r()*(z1-z0-8);if(clear(x,z,5))tree(k,x,z,0.9+r()*0.6);}
  for(let i=0;i<40;i++){const x=x0+2+r()*(x1-x0-4),z=z0+2+r()*(z1-z0-4);if(clear(x,z,1.5))P.box(x,0.2,z,0.5,0.1,0.5,pick([0xf4f1ea,0xe8b830,0xd96aa0,0xb07ad9],r));}
  if(r()<0.5){const x=(r()-0.5)*40,z=(r()-0.5)*40;if(clear(x,z,14)){P.box(x,0.2,z,12,0.06,9,0x8a7a5a);P.box(x,0.22,z,10.6,0.06,7.6,0x4a8fb8);}}}
// a block a river runs through (js/river.js): its banks and bridges, then a meadow with willows leaning over the water,
// reeds in the shallows, other trees and flowers kept back from it, and now and then a little wooden jetty
function riverside(k,x0,x1,z0,z1,cx,cz){const {P,r}=k,at=(x,z)=>riverAt(k.ox+x,k.oz+z),rl=mlRail(cx,cz),hw=HW_BLOCKS.has(cx+','+cz),e=(x,z)=>{const v=at(x,z);return Math.min(v?v.e:99,rl?mlDist(k.ox+x,k.oz+z)-ML_FW-1:99,hw?hwEdge(k.ox+x,k.oz+z)-2:99);};  // (kept off a main line too: js/mltrack.js)
  drawRiver(k,cx,cz);if(rl)k.type='railside';
  const inside=(x,z,m)=>x>x0+m&&x<x1-m&&z>z0+m&&z<z1-m;
  for(let i=0;i<14;i++){const x=x0+3+r()*(x1-x0-6),z=z0+3+r()*(z1-z0-6),d=e(x,z);if(d>3.6&&d<8&&inside(x,z,3))willow(k,x,z,0.9+r()*0.4);}
  for(let i=0;i<14;i++){const x=x0+4+r()*(x1-x0-8),z=z0+4+r()*(z1-z0-8);if(e(x,z)>9)tree(k,x,z,0.9+r()*0.6);}
  for(let i=0;i<50;i++){const x=x0+2+r()*(x1-x0-4),z=z0+2+r()*(z1-z0-4);if(e(x,z)>3.6)P.box(x,0.2,z,0.5,0.1,0.5,pick([0xf4f1ea,0xe8b830,0xd96aa0,0xb07ad9],r));}
  // reeds: clumps standing in the shallows along both banks
  for(let i=0;i<70;i++){const x=x0+r()*(x1-x0),z=z0+r()*(z1-z0),v=at(x,z);if(!v||v.e>-0.8||v.e<-1.7||onRiverBridge(k.ox+x,k.oz+z)||!inside(x,z,0.5)||(rl&&mlDist(k.ox+x,k.oz+z)<ML_FW+1))continue;
    const y=riverGround(k.ox+x,k.oz+z);if(y===null)continue;
    for(let j=0;j<4;j++){const h=0.9+r()*0.8;P.box(x+(r()-0.5)*0.9,y,z+(r()-0.5)*0.9,0.09,SEA_Y+h-y,0.09,j&1?0x6f8a3a:0x86a046);}}
  // a jetty: planks on posts out over the water from the bank, square to it
  if(r()<0.35)for(let n=0;n<20;n++){const x=x0+8+r()*(x1-x0-16),z=z0+8+r()*(z1-z0-16),v=at(x,z);if(!v||v.e<3||v.e>4.5||(rl&&mlDist(k.ox+x,k.oz+z)<ML_FW+8))continue;
    const R=v.R,i=v.i,[ax,az]=R.C[i],[bx,bz]=R.C[i+1],tl=Math.hypot(bx-ax,bz-az)||1,tx=(bx-ax)/tl,tz=(bz-az)/tl;
    let nx=-tz,nz=tx;const wx=k.ox+x,wz=k.oz+z;if((wx-ax)*nx+(wz-az)*nz>0){nx=-nx;nz=-nz;}  // (toward the water)
    if(Math.abs(nx)>Math.abs(nz)){nx=Math.sign(nx);nz=0;}else{nz=Math.sign(nz);nx=0;}  // (square to the grid, so its walkable area is exact)
    const len=v.e+3.5,mx=x+nx*len/2,mz=z+nz*len/2;oBox(P,mx,mz,nx,nz,len/2,0.9,0.05,0.25,0x8a6a45);
    for(const s of [0.15,0.55,0.95])for(const o of [-0.8,0.8]){const px=x+nx*len*s-nz*o,pz=z+nz*len*s+nx*o;P.box(px,RIVER_BED,pz,0.18,0.15-RIVER_BED,0.18,0x5a4a3a);}
    raised(k,mx,mz,Math.abs(nx)*len/2+Math.abs(nz)*0.9,Math.abs(nz)*len/2+Math.abs(nx)*0.9,0.25);break;}
}
// a weeping willow: a short trunk, a broad crown and long hanging fronds all round
function willow(k,x,z,s=1){swayed(0.2,4.6*s,0.13*s,()=>willow0(k,x,z,s));}
function willow0(k,x,z,s){const {P,r}=k,g=pick([0x8fb04a,0x7fa23f,0x9cba55],r);
  P.cyl(x,0.2,z,0.32*s,3.4*s,0x6b5a40,6,0.2*s,{top:false});
  P.blob(x,0.2+2.7*s,z,4.2*s,2*s,4.2*s,g,{seg:9,lump:0.1});P.blob(x,0.2+3.8*s,z,2.8*s,1.4*s,2.8*s,shade(g,1.1),{seg:7,rings:4,lump:0.12});
  // weeping branches: strands arching out from the crown and hanging nearly to the ground
  const a0=posRand(x,z)*Math.PI*2;
  for(let f=0;f<12;f++){const a=a0+f/12*Math.PI*2+(posRand(x,z,f)-0.5)*0.3,c=Math.cos(a),sn=Math.sin(a),lo=0.7+posRand(x,z,f+12)*0.6;
    const pts=[[1.2,4.3],[2.2,4.4],[2.7,3.5],[2.85,2.3],[2.9,lo]].map(([d,h])=>[x+c*d*s,0.2+h*s,z+sn*d*s]);
    P.leaf(pts,[0.5,1.2,1.1,0.9,0.4].map(w=>w*s),f%2?shade(g,0.92):g,0.1,{s0:1,s1:0.75});}
  solid(k,x,z,0.35*s,0.35*s,5*s);}
function poplar(k,x,z){swayed(0.2,11.2,0.22,()=>poplar0(k,x,z));}
function poplar0(k,x,z){const {P,r}=k,g=pick(GREENS,r);P.cyl(x,0.2,z,0.22,2.4,0x6b4a2f,5,0.15,{top:false});
  P.blob(x,1.6,z,2.3,8.4,2.3,shade(g,0.85),{seg:7,rings:6,lump:0.08});P.blob(x,7.6,z,1.5,3.6,1.5,shade(g,0.95),{seg:6,rings:4,lump:0.1});solid(k,x,z,0.3,0.3,11);}
// a small town's village green: grass crossed by paths, the town hall on the north side (its name over its portico, a
// clock turret: tkTownHall in js/townkit.js), a pub and shops in a row facing the green, a pond, an obelisk, a
// bandstand, benches, trees and lamps
function villageGreen(k){
  const {P,r}=k,STONE=0xcfc4b0,SL=pick(SLATE_COLS,r),C=cityAt(Math.floor(k.ox/CH),Math.floor(k.oz/CH))||{name:'Town',pal:'std'},sd=(a,b)=>rng(hash2(Math.round(k.ox)+a,Math.round(k.oz)+b));
  P.box(0,0.2,0,60,0.06,40,0x6aab4f);P.box(0,0.27,0,3,0.03,40,0xdccfae);P.box(0,0.27,0,60,0.03,3,0xdccfae);
  {const K=tkKit(k,0,-21,0,sd(5,-21));K.run(()=>{tkTownHall(K,C.name.toUpperCase()+' TOWN HALL',{stone:STONE,roof:SL,flag:pick([0xb52a24,0x2a4f8a,0x2f6a3f,0xc9a227],r)});tkBandstand(K,-16,13.5);tkTownSign(K,21,31,C.name.toUpperCase(),pick([0x2f5d8a,0x8a2430,0x2f6a3f,0x6a4a7a],r));});}
  // the pub and shops along the south side, facing the green (the row's own frame is turned to face it)
  {const K=tkKit(k,0,20.6,Math.PI,sd(-9,20));K.run(()=>tkShopRow(K,56,10.4,{...tkPal(C),pShop:0.85,yard:false,pub:true,num:1}));}
  // a pond with reeds, a memorial, benches, trees and lamps
  P.box(16,0.2,-6,12,0.06,9,0x8a7a5a);P.box(16,0.22,-6,10.6,0.06,7.6,0x4a8fb8);for(let i=0;i<6;i++)P.box(10.8+r()*10.4,0.2,-9.6+r()*0.6,0.2,0.9,0.2,0x6f8a3a);
  P.box(-14,0.2,6,2.4,0.6,2.4,STONE);P.box(-14,0.8,6,1,3.6,1,STONE);for(const [ax,az,bx,bz,nx,nz] of [[-1,1,1,1,0,1],[1,1,1,-1,1,0],[1,-1,-1,-1,0,-1],[-1,-1,-1,1,-1,0]])P.quad([[-14+ax*0.5,4.4,6+az*0.5],[-14+bx*0.5,4.4,6+bz*0.5],[-14,5.4,6],[-14,5.4,6]],[nx*0.9,0.45,nz*0.9],STONE);solid(k,-14,6,1.2,1.2,4.6);  // (an obelisk)
  for(const [x,z,ax] of [[-6,5,true],[6,-5,true],[-24,-6,false],[24,5,false]])bench(k,x,z,ax);
  for(const [x,z] of [[-26,-14],[26,-14],[-26,13],[26,13],[-6,-13],[6,13]])tree(k,x,z,1+r()*0.3);
  for(const [x,z] of [[-3,-12],[3,12],[-28,1],[28,-1]])lamp(k,x,z);
}
export {CROPS,HEDGE,countryBlock,hedge,fields,roadHedges,woods,farm,meadow,roadside,riverside,willow,willow0,poplar,
  poplar0,villageGreen};

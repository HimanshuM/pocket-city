/* ---------- countryside: the land between the cities ---------- */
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
  {const col=pick(HOUSE_PAL,r),[x,z,a,b]=box(B,14,hs*16,0.2,8,7,9,col,'house');P.roof(x,7.2,z,a+0.8,2.8,b+0.8,pick(ROOF_PAL,r),!!fz,col);solid(k,x,z,a/2,b/2,10);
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
function poplar(k,x,z){const {P,r}=k,g=pick(GREENS,r);P.box(x,0.2,z,0.4,2.2,0.4,0x6b4a2f);P.box(x,2,z,2,7.5,2,shade(g,0.85));P.box(x,9.5,z,1.3,2,1.3,shade(g,0.95));solid(k,x,z,0.3,0.3,11);}
// a small town's village green: grass crossed by paths, an old stone church with a spire on the north side, a pub and
// shops facing the green, a pond, a memorial, benches, trees and lamps
function villageGreen(k){
  const {B,P,G,r}=k,STONE=0xcfc4b0,SL=pick(SLATE_COLS,r);
  P.box(0,0.2,0,60,0.06,40,0x6aab4f);P.box(0,0.27,0,3,0.03,40,0xdccfae);P.box(0,0.27,0,60,0.03,3,0xdccfae);
  // the church: nave, porch, tower and spire, with a little churchyard
  B.box(-8,0.2,-26,22,9,10,STONE,'classic');P.roof(-8,9.2,-26,22.8,5,10.8,SL,true,STONE);solid(k,-8,-26,11,5,14);
  P.box(-8,0.2,-20.6,3.2,3.4,1.2,STONE);P.roof(-8,3.6,-20.6,3.6,1.4,1.6,SL,false,STONE);  // (the porch)
  B.box(8,0.2,-26,6,15,6,STONE,'classic');P.box(8,15.2,-26,6.6,0.5,6.6,0xbdb2a0);P.roof(8,15.7,-26,5.4,9,5.4,SL,true);solid(k,8,-26,3,3,25);
  G.box(8,12,-22.95,1.6,1.6,0.08,0xfff2c8);  // the church clock
  for(let i=0;i<8;i++){const x=-22+i*2.2+(r()-0.5),z=-31.5+(r()-0.5)*1.2;P.box(x,0.2,z,0.7,0.9,0.18,0x9a958a);}  // gravestones
  // the pub and two shops along the south side, facing the green
  for(const [x,kind] of [[-20,'pub'],[0,'shop'],[20,'shop']]){const col=kind==='pub'?0xf1e3c6:pick(HOUSE_PAL,r),w=16,h=7;
    B.box(x,0.2,26,w,h,10,col,'house');P.roof(x,0.2+h,26,w+0.6,3,10.6,pick(ROOF_PAL,r),true,col);solid(k,x,26,w/2,5,h+3.2);
    P.box(x,0.2,20.95,1.4,2.4,0.12,0x2b3340);const dr=kind==='shop'?door(k,x,21,0,-1,'shop'):null;
    if(kind==='pub'){P.box(x,2.9,20.6,10,0.7,0.12,0x2f4f3a);G.box(x,3,20.5,8,0.5,0.06,0xffe0a0);for(const s of [-1,1])G.box(x+s*4,1.4,20.88,2.6,1.4,0.06,0xffd9a0);
      for(const s of [-1,1]){P.box(x+s*5.5,0.2,17.5,1.8,0.75,1,0x8a6a45);P.box(x+s*5.5,0.2,16.6,1.8,0.45,0.4,0x8a6a45);P.box(x+s*5.5,0.2,18.4,1.8,0.45,0.4,0x8a6a45);}}  // pub tables
    else{const c=SHOP_COLS[dr.shop];shopAwning(k,x,21,0,-1,9,2.95,c);shopSign(k,x,21,0,-1,5,3.45,c);}}
  // a pond with reeds, a memorial, benches, trees and lamps
  P.box(16,0.2,-6,12,0.06,9,0x8a7a5a);P.box(16,0.22,-6,10.6,0.06,7.6,0x4a8fb8);for(let i=0;i<6;i++)P.box(10.8+r()*10.4,0.2,-9.6+r()*0.6,0.2,0.9,0.2,0x6f8a3a);
  P.box(-14,0.2,6,2.4,0.6,2.4,STONE);P.box(-14,0.8,6,1,3.4,1,STONE);P.box(-14,3.4,6,2.2,0.35,0.35,STONE);solid(k,-14,6,1.2,1.2,4.2);
  for(const [x,z,ax] of [[-6,5,true],[6,-5,true],[-24,-6,false],[24,5,false]])bench(k,x,z,ax);
  for(const [x,z] of [[-26,-14],[26,-14],[-26,13],[26,13],[-6,-13],[6,13]])tree(k,x,z,1+r()*0.3);
  for(const [x,z] of [[-3,-12],[3,12],[-28,1],[28,-1]])lamp(k,x,z);
}

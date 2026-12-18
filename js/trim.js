/* ---------- ledges and balconies on buildings ---------- */
import {flowerBox} from './islandgarden.js';
import {shade} from './util.js';
import {posRand} from './world.js';
import {SD_RAIL} from './surface.js';
/* A building is a box with a picture of a wall on it (GB.box with a facade style), so its outline was a plain box.
   bldTrim adds what sticks out of a real wall, baked into the block's props (no draw calls):
     ledges    a band above the ground floor, a stepped cornice under the roofline, by the wall's style (stone bands on
               plaster and brick, corner piers on art deco, a sunshade over every row of ribbon windows, slim metal
               brims on glass). Each is a ring round the building with a front, a top and an underside (trRing):
               24 triangles, mitred at the corners.
     balconies on flats and over shops (never offices), lined up with the window bays (a bay is 4 m, a floor 3.5 m,
               counted from the wall's left end as you face it: GB.box's facade UVs): a slab with a railing, in
               columns by a pattern of the building's own (every bay, every other, the two ends), or one long balcony
               a floor on modern blocks, or just a railing across each window (classic 'French' balconies); some with
               flower boxes. Which, where and what colour come from posRand of the building's place, never the
               block's r(), so no layout changed.
   A railing is one flat face each way (SD_RAIL in js/surface.js): the props' shader cuts the gaps between its bars
   out of it, so a balcony is ~50 triangles however fine its ironwork. Nothing here is solid: it's all above head
   height. */
const TRM_N=[[1,0],[-1,0],[0,1],[0,-1]];  // (the walls of a box: +x, -x, +z, -z)
// a wall L long whose middle is (x, z), facing (nx, nz), as a frame: a along it from its left end (as you face it),
// o out from it
function trWall(x,z,nx,nz,L){const tx=nz,tz=-nx,ox=x-tx*L/2,oz=z-tz*L/2;
  return {n:[nx,0,nz],t:[tx,0,tz],L,ax:nx!==0,at:(a,o,y)=>[ox+tx*a+nx*o,y,oz+tz*a+nz*o]};}
// wall f (0 +x, 1 -x, 2 +z, 3 -z) of the box w x d round (px, pz)
function trFace(px,pz,w,d,f){const [nx,nz]=TRM_N[f];return trWall(px+nx*w/2,pz+nz*d/2,nx,nz,f<2?d:w);}
// the wall a tower's door is on (towerDoor in js/world.js: the side facing the nearest street)
const trDoorFace=(px,pz)=>Math.abs(px)>=Math.abs(pz)?((Math.sign(px)||1)>0?0:1):((Math.sign(pz)||1)>0?2:3);
// the walls of a block's building that look out over a street: its door's, and any other within 3.5 m of the building line
const trStreetFaces=(px,pz,w,d,front)=>[0,1,2,3].filter(f=>f===front||[px+w/2,w/2-px,pz+d/2,d/2-pz][f]>=26.5);
const trMix=(a,b,t)=>{const m=s=>Math.round(((a>>s)&255)*(1-t)+((b>>s)&255)*t);return m(16)<<16|m(8)<<8|m(0);};
// a ledge all round the box w x d at (px, pz): from y up h, out from the walls
function trRing(P,px,pz,w,d,y,h,out,col){
  for(let f=0;f<4;f++){const {at,L,n}=trFace(px,pz,w,d,f);
    P.quad([at(-out,out,y),at(L+out,out,y),at(L+out,out,y+h),at(-out,out,y+h)],n,col);
    P.quad([at(-out,out,y+h),at(L+out,out,y+h),at(L,0,y+h),at(0,0,y+h)],[0,1,0],col);
    P.quad([at(0,0,y),at(L,0,y),at(L+out,out,y),at(-out,out,y)],[0,-1,0],col);}}
// a railing from A to B (points [x, y, z] at its foot, A on the left as you face the side n points to), 1 m high,
// seen from both sides. kind: 0 upright bars, 1 posts and wires, 2 a lattice; -1 a plain panel. rev: its posts are
// counted from B (so a side piece has one at the outer corner)
function trRail(P,A,B,n,col,kind,rev){const L=Math.hypot(B[0]-A[0],B[2]-A[2]),h=1,U=Math.max(1,Math.round(L)),A1=[A[0],A[1]+h,A[2]],B1=[B[0],B[1]+h,B[2]];
  const put=(u0,u1)=>{if(kind<0)return;const uv=P.uv,b=uv.length-8,k=kind*100,[lo,hi]=SD_RAIL;
    uv[b]=k+u0;uv[b+1]=lo;uv[b+2]=k+u1;uv[b+3]=lo;uv[b+4]=k+u1;uv[b+5]=hi;uv[b+6]=k+u0;uv[b+7]=hi;};
  P.quad([A,B,B1,A1],n,col);put(rev?U:0,rev?0:U);
  P.quad([B,A,A1,B1],[-n[0],0,-n[2]],col);put(rev?0:U,rev?U:0);}
// a balcony on the wall F from a0 to a1 along it, its floor at y, dep deep.
// o: {slab, rail (colours), kind (the railing's), flowers (a colour, or none), brackets}
function trBalcony(P,F,a0,a1,y,dep,o){const {at,n,t}=F,nt=[-t[0],0,-t[2]],b=y-0.16,c=o.slab,r=dep-0.05,e=0.05;
  P.quad([at(a0,dep,b),at(a1,dep,b),at(a1,dep,y),at(a0,dep,y)],n,c);
  P.quad([at(a1,dep,b),at(a1,0,b),at(a1,0,y),at(a1,dep,y)],t,c);
  P.quad([at(a0,0,b),at(a0,dep,b),at(a0,dep,y),at(a0,0,y)],nt,c);
  P.quad([at(a0,dep,y),at(a1,dep,y),at(a1,0,y),at(a0,0,y)],[0,1,0],shade(c,1.08));
  P.quad([at(a0,0,b),at(a1,0,b),at(a1,dep,b),at(a0,dep,b)],[0,-1,0],c);
  trRail(P,at(a0+e,r,y),at(a1-e,r,y),n,o.rail,o.kind);
  trRail(P,at(a1-e,r,y),at(a1-e,0.02,y),t,o.rail,o.kind);
  trRail(P,at(a0+e,0.02,y),at(a0+e,r,y),nt,o.rail,o.kind,true);
  if(o.brackets)for(const a of [a0+0.3,a1-0.3]){const p=at(a,0,b),q=at(a,dep*0.8,b),s=at(a,0,b-0.5);P.quad([p,s,q,q],t,c);P.quad([p,q,s,s],nt,c);}  // (a console under each end)
  if(o.flowers!==undefined){const m=at((a0+a1)/2,dep+0.1,y+0.62),len=Math.min(a1-a0-0.5,1.8),sx=F.ax?0.24:len,sz=F.ax?len:0.24;
    P.box(m[0],m[1],m[2],sx,0.2,sz,0x7a4b32);
    if(o.garden){
      flowerBox(o.garden,m[0],m[1]+.22,m[2],len,o.flowers);
      return;
    }
    P.box(m[0],m[1]+0.2,m[2],sx*0.92,0.1,sz*0.92,0x4f8a43);P.box(m[0],m[1]+0.3,m[2],sx*0.8,0.09,sz*0.8,o.flowers);}}
// a 'French' balcony: only a railing across the window, on a sill
function trJuliet(P,F,a0,a1,y,o){const {at,n,t}=F,nt=[-t[0],0,-t[2]],dep=0.24,b=y-0.08,c=o.slab;
  P.quad([at(a0,dep,b),at(a1,dep,b),at(a1,dep,y),at(a0,dep,y)],n,c);
  P.quad([at(a0,dep,y),at(a1,dep,y),at(a1,0,y),at(a0,0,y)],[0,1,0],c);
  P.quad([at(a0,0,b),at(a1,0,b),at(a1,dep,b),at(a0,dep,b)],[0,-1,0],c);
  trRail(P,at(a0+0.03,dep-0.04,y),at(a1-0.03,dep-0.04,y),n,o.rail,o.kind);}
// the ledges at a flat roof's edge (top: where the wall ends and the roof slab begins)
function trCornice(P,px,pz,w,d,top,fs,col){
  if(fs==='classic'){const c=trMix(col,0xffffff,0.45);trRing(P,px,pz,w,d,top-0.62,0.2,0.12,c);trRing(P,px,pz,w,d,top-0.42,0.42,0.42,c);}
  else if(fs==='brick'){trRing(P,px,pz,w,d,top-0.64,0.2,0.09,shade(col,0.74));trRing(P,px,pz,w,d,top-0.44,0.24,0.2,shade(col,0.68));trRing(P,px,pz,w,d,top-0.2,0.2,0.36,TRM_STONE);}
  else if(fs==='deco'){const c=trMix(col,0xffffff,0.4);trRing(P,px,pz,w,d,top-0.42,0.42,0.2,c);
    for(const sx of [-1,1])for(const sz of [-1,1])P.box(px+sx*(w/2-0.24),top-1.2,pz+sz*(d/2-0.24),0.76,2.1,0.76,c);}  // (corner piers standing up past the roof)
  else if(fs==='ribbon')trRing(P,px,pz,w,d,top-0.14,0.14,0.26,trMix(col,0xffffff,0.3));
  else if(fs==='glass')trRing(P,px,pz,w,d,top+0.16,0.11,0.42,TRM_METAL);}
const TRM_STONE=0xd6cfc0,TRM_METAL=0x58606b,TRM_IRON=0x2b2e34,TRM_WHITE=0xf1eee6,TRM_FLOWERS=[0xd8362f,0xe86aa0,0xe8b830,0xf2f2f2,0x9a5fd0];
/* everything for one building: the box w x d round (px, pz) (in the builder's own coordinates), its wall from y0,
   floors of 3.5 m, style fs, colour col.
   o: kind ('office': no balconies; 'shop', 'apartment', 'house'); front: the wall its door is on (0..3); faces: the
      walls that may have balconies (default: the front); ad: a wall with an advert (none there); f0: the lowest
      floor with balconies (default 1); roof: 'gable' (no cornice); seed: [x, z] to roll from (default the block's
      place plus px, pz); tier: [w, d, top] of a narrower top part with its own cornice; town: the harbour town's
      look (white trim, painted railings, more flowers); p: the chance of balconies */
function bldTrim(k,px,pz,w,d,y0,floors,fs,col,o={}){
  const P=k.P,top=y0+floors*3.5;if(k.keep&&!k.keep(px-w/2,pz-d/2,px+w/2,pz+d/2,top))return;  // (not built under the metro: js/metro.js)
  const sd=o.seed||[k.ox+px,k.oz+pz],q=n=>posRand(sd[0],sd[1],110+n),lvl=f=>y0+3.5*f;
  // ledges
  if(o.town){const c=TRM_WHITE;if(floors>1)trRing(P,px,pz,w,d,lvl(1)-(fs==='classic'?0:0.1),0.15,fs==='classic'?0.2:0.09,c);
    if(o.roof!=='gable')trRing(P,px,pz,w,d,top-0.28,0.28,0.24,c);}
  else{
    if(fs==='classic'||fs==='brick'||fs==='deco'){const c=fs==='brick'?TRM_STONE:trMix(col,0xffffff,fs==='deco'?0.4:0.45);
      if(floors>1)trRing(P,px,pz,w,d,lvl(1)-0.2,0.3,0.15,c);
      if(floors>=5&&fs!=='deco')trRing(P,px,pz,w,d,top-3.5-0.12,0.2,0.12,c);}  // (and one under the top floor)
    else if(fs==='ribbon'){const c=trMix(col,0xffffff,0.3);for(let f=1;f<floors;f++)trRing(P,px,pz,w,d,lvl(f)+2.66,0.08,0.34,c);}  // (a sunshade over each row of windows)
    else if(fs==='glass'){if(floors>1)trRing(P,px,pz,w,d,lvl(1)-0.12,0.12,0.3,TRM_METAL);for(let f=6;f<floors-2;f+=5)trRing(P,px,pz,w,d,lvl(f)-0.1,0.12,0.16,TRM_METAL);}
    if(o.roof!=='gable'){trCornice(P,px,pz,w,d,top,fs,col);if(o.tier)trCornice(P,px,pz,o.tier[0],o.tier[1],o.tier[2],fs,col);}}
  // balconies
  if(o.kind==='office'||floors<2||fs==='stone'||fs==='ashlar')return;
  if(k.keep&&!k.keep(px-w/2-1.4,pz-d/2-1.4,px+w/2+1.4,pz+d/2+1.4,top))return;
  if(q(0)>(o.p??(o.kind==='apartment'?0.7:o.kind==='shop'?0.45:0.5)))return;
  const front=o.front??2,long=fs==='ribbon'||fs==='glass',jul=fs==='classic'&&!o.town&&q(3)<0.26;
  let faces=(o.faces||[front]).filter(f=>f!==o.ad),pat=q(1)<0.3?0:q(1)<0.78?1:2;
  const f1=floors-1-(floors>3&&q(4)<0.3?1:0),fb=f=>f===front?(o.f0??1):1,off=q(2)<0.5?0:1;
  const cols=F=>{const nb=Math.floor((F.L+0.05)/4),c=[];for(let n=0;n<nb;n++)if(nb<2||pat===0||(pat===1?(n+off)%2===0||nb===2&&q(7)<0.5:n===0||n===nb-1))c.push(n);return c;};
  const count=()=>faces.reduce((s,f)=>s+(long?1:cols(trFace(px,pz,w,d,f)).length)*Math.max(0,f1-fb(f)+1),0);
  if(count()>36)faces=faces.filter(f=>f===front);if(count()>36)pat=2;
  const paint=o.town||fs==='house'?[TRM_IRON,TRM_WHITE,0x3d5a45,0x35506b][Math.floor(q(6)*4)]:TRM_IRON;
  const B={slab:long?0xc9c5bc:fs==='brick'?TRM_STONE:trMix(col,0xffffff,0.25),rail:long?(fs==='glass'?0xdfe3e6:TRM_METAL):fs==='deco'?trMix(col,0xffffff,0.4):paint,
    kind:long?(fs==='glass'&&q(5)<0.5?-1:1):fs==='deco'?-1:(o.town||fs==='house')&&q(5)<0.4?2:0,brackets:!long&&fs!=='deco'};
  const bw=fs==='house'?2.5:3,fl=k.garden?0.86:o.town?0.45:fs==='classic'||fs==='house'?0.28:0.14;
  for(const f of faces){const F=trFace(px,pz,w,d,f);
    for(let i=fb(f);i<=f1;i++){const y=lvl(i)+0.02;
      if(long){trBalcony(P,F,0.35,F.L-0.35,y,1.3,B);continue;}
      for(const n of cols(F)){const a=4*n+2,h=posRand(sd[0]+n*7.3+f,sd[1]+i*3.1,131);
        if(jul)trJuliet(P,F,a-1.4,a+1.4,y+0.04,B);
        else{
          const bracket={...B,garden:k.garden,brackets:B.brackets&&!(o.clearSign&&i===1)};
          trBalcony(P,F,a-bw/2,a+bw/2,y,1.1,h<fl?{...bracket,flowers:TRM_FLOWERS[Math.floor(h/fl*5)]}:bracket);
        }}}}}
export {trWall,trFace,trDoorFace,trStreetFaces,trMix,trRing,trRail,trBalcony,trJuliet,trCornice,bldTrim,TRM_N,TRM_STONE,
  TRM_METAL,TRM_IRON,TRM_WHITE,TRM_FLOWERS};

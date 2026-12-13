/* ---------- old shops' insides ---------- */
import * as THREE from 'three';
import {GREENS,HAIRS,PANTS,SHIRTS,SKINS,pick,shade} from './util.js';
import {scene} from './renderer.js';
import {GB} from './geometry.js';
import {makePerson,sitPose} from './people.js';
import {AGLYPH} from './airport.js';
import {FR_GOLD,FR_OLD} from './fronts.js';
import {INTERIORS} from './interiors.js';
// A town's shops are old trades with painted timber fronts (FR_OLD, frOldUnit in js/fronts.js), so what's behind the
// door is old too: INTERIORS.oldshop, which enterInterior (js/interiors.js) picks for a shop door that has door.old
// (set by frShops: the trade, the name over the door, the paint). Each trade in OS_SHOPS has its own room: beams,
// boards or tiles underfoot, panelling or tiled walls, the small-paned window and door of the front seen from inside
// in the front's own paint, a wooden counter with a brass till and scales, the trade's goods, hanging lamps, the
// shop's name in gold on a board. Nothing here knows about blocks or towns: a layout takes only the door.
// Everything is drawn in a frame: a wall of the room, or a spot on its floor (osFrame: a along it to the right as you
// look at it, o out from it into the room, y up), so one fitting (shelves, a bench, a fireplace) stands against any
// wall. The interior kit mirrors some rooms (K.fx): frames go through it, and lettering is laid out the other way
// round in a mirrored room so it still reads.
const OS_N=[[0,1],[1,0],[0,-1],[-1,0]];  // which way a frame faces: 0 +z (toward the street door), 1 +x, 2 -z, 3 -x
const OS_OAK=0x4a3320,OS_WOOD=0x7a5636,OS_PINE=0xb08a5a,OS_BRASS=0xa98a3c,OS_IRON=0x24262a,OS_CREAM=0xece3cf,OS_MARBLE=0xe6e3dc,
  OS_STEEL=0x9aa2a8,OS_WHITE=0xf2f0e8,OS_SACK=0xb9a47a,OS_STONE=0xa89f8f,OS_TERRA=0xb5613c;
const OS_PRODUCE=[0xd8362f,0xf08a2a,0x6aa83a,0xe8c830,0x8a3a6a,0xc9e060,0xb08a5a,0xe8e6d8],OS_BLOOMS=[0xd8362f,0xe86aa0,0xe8b830,0xf2f2f2,0x9a5fd0,0xf08a2a],
  OS_CLOTH=[0x7a1f24,0x1f3552,0x2f5a3c,0xb5812f,0x6a4a7a,0xd9d2c0,0x2f6d8a,0x8a5a32,0xb5412f,0x3d444a],OS_BOOKS=[0xb5412f,0x2f6d8a,0xd9b44a,0x4d7a4a,0x6a4a7a,0xe8e2d0,0x5a3a22,0x1f3552,0x7a1f24],
  OS_GLASS=[0x2f5a3a,0x6a3a1c,0x2f4f7a,0xb5812f,0xd9d6c8,0x7a1f1f],OS_CANDY=[0xe86aa0,0xe8c830,0xd8362f,0x7fc9c0,0x9a5fd0,0xf2f2ee,0xf08a2a,0x6aa83a];
const osGlowMat=new THREE.MeshBasicMaterial({vertexColors:true});  // fires, lamp globes, a chemist's coloured carboys: lit whatever the light

/* ---- frames ---- */
function osFrame(K,E,ox,oz,q){
  const [nx,nz]=OS_N[q],tx=nz,tz=-nx,fx=K.fx,G=K.G,sw=q&1,X=(a,o)=>ox+a*tx+o*nx,Z=(a,o)=>oz+a*tz+o*nz,P=(a,y,o)=>[X(a,o)*fx,y,Z(a,o)],out=[nx*fx,0,nz];
  // a flat face through four points, wound to face the direction `want`
  const face=(B,v,want,col)=>{const [p,a,b]=v,ux=a[0]-p[0],uy=a[1]-p[1],uz=a[2]-p[2],vx=b[0]-p[0],vy=b[1]-p[1],vz=b[2]-p[2];
    let n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];const l=Math.hypot(n[0],n[1],n[2])||1;n=n.map(c=>c/l);
    if(n[0]*want[0]+n[1]*want[1]+n[2]*want[2]<0){v=[v[3],v[2],v[1],v[0]];n=n.map(c=>-c);}
    B.quad(v,n,col);};
  const f={q,X,Z,P,
    box(a,y,o,sa,sy,so,col,solid){K.box(X(a,o),y,Z(a,o),sw?so:sa,sy,sw?sa:so,col,solid);},
    // something you can't walk through, a along and o out, up to `top`
    solid(a,o,sa,so,top,bot=0){const x=X(a,o)*fx,z=Z(a,o),hx=(sw?so:sa)/2,hz=(sw?sa:so)/2;K.boxes.push([x-hx,z-hz,x+hx,z+hz,top,bot]);},
    cyl(a,y,o,r,h,col,n=8,r1=r,op){G.cyl(X(a,o)*fx,y,Z(a,o),r,h,col,n,r1,op);},
    blob(a,y,o,sa,sy,so,col,op){G.blob(X(a,o)*fx,y,Z(a,o),sw?so:sa,sy,sw?sa:so,col,op);},
    tube(a0,y0,o0,a1,y1,o1,r0,r1,col,n=6,op){G.tube(...P(a0,y0,o0),...P(a1,y1,o1),r0,r1,col,n,op);},
    front(a0,a1,y0,y1,o,col,B=G){face(B,[P(a0,y0,o),P(a1,y0,o),P(a1,y1,o),P(a0,y1,o)],out,col);},
    top(a0,a1,o0,o1,y,col){face(G,[P(a0,y,o0),P(a1,y,o0),P(a1,y,o1),P(a0,y,o1)],[0,1,0],col);},
    under(a0,a1,o0,o1,y,col){face(G,[P(a0,y,o0),P(a1,y,o0),P(a1,y,o1),P(a0,y,o1)],[0,-1,0],col);},
    slope(pts,col){face(G,pts.map(p=>P(p[0],p[1],p[2])),[0,1,0],col);},  // (a sloping face through four [a, y, o], facing up)
    lit(a,y,o,sa,sy,so,col){E.box(X(a,o)*fx,y,Z(a,o),sw?so:sa,sy,sw?sa:so,col);},
    orb(a,y,o,sa,sy,so,col,dark=1){E.blob(X(a,o)*fx,y,Z(a,o),sw?so:sa,sy,sw?sa:so,col,{seg:8,rings:5,dark});},
    // lettering on the frame's plane: AGLYPH's letters, a face for each run of dots, c a dot's size, y its foot
    text(s,ac,y,o,c,col,B=G){const a0=ac-(s.length*4-1)*c/2;
      for(let i=0;i<s.length;i++){const g=AGLYPH[s[i]];if(!g)continue;
        for(let rr=0;rr<5;rr++)for(let cc=0;cc<3;cc++)if(g[rr*3+cc]==='1'){let n=1;while(cc+n<3&&g[rr*3+cc+n]==='1')n++;
          let a=a0+(i*4+cc)*c,b=a+n*c;if(fx<0)[a,b]=[2*ac-b,2*ac-a];
          f.front(a,b,y+(4-rr)*c,y+(5-rr)*c,o,col,B);cc+=n-1;}}}};
  return f;
}

/* ---- what goes on a shelf: each fills one shelf from a0 to a1, standing on y at o out, h of room over it ---- */
const OSF={
  tins:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0;a<a1-0.1;){const w=0.08+r()*0.06,hh=Math.min(h,0.1+r()*0.09);if(r()<0.08){a+=w;continue;}
    const c=pick(pal,r);f.box(a+w/2,y,o,w,hh,w,c);if(hh*2<h&&r()<0.4)f.box(a+w/2,y+hh,o,w,hh,w,c);a+=w+0.012;}},
  jars:pal=>(f,a0,a1,y,o,h,r)=>{const hh=Math.min(h-0.04,0.2);for(let a=a0+0.07;a<a1-0.06;a+=0.15){f.cyl(a,y,o,0.058,hh,pick(pal,r),7);f.cyl(a,y+hh,o,0.045,0.025,OS_IRON,7);}},
  bottles:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.05;a<a1-0.04;a+=0.085+r()*0.03){const hh=Math.min(h-0.08,0.13+r()*0.07),c=pick(pal,r);f.cyl(a,y,o,0.032,hh,c,6);f.cyl(a,y+hh,o,0.012,0.06,c,5);}},
  books:(f,a0,a1,y,o,h,r)=>{for(let a=a0;a<a1-0.06;){if(r()<0.04){a+=0.1;continue;}const w=0.026+r()*0.034,hh=Math.min(h-0.01,0.17+r()*0.09),c=pick(OS_BOOKS,r);
    f.front(a,a+w-0.004,y,y+hh,o+0.08,c);f.top(a,a+w-0.004,o-0.08,o+0.08,y+hh,shade(c,0.8));a+=w;}},
  loaves:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.16;a<a1-0.13;a+=0.31){if(r()<0.12)continue;f.blob(a,y,o,r()<0.3?0.29:0.23,0.11+r()*0.04,0.16,pick(pal,r),{seg:7,rings:4,dark:0.8});}},
  bolts:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.13;a<a1-0.11;a+=0.25){const n=1+Math.floor(r()*Math.min(3,h/0.09));for(let i=0;i<n;i++)f.box(a,y+i*0.085,o,0.22,0.075,0.26,pick(pal,r));}},
  boxes:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0;a<a1-0.2;){const w=0.2+r()*0.12,hh=0.08+r()*0.05,n=1+Math.floor(r()*Math.min(3,h/hh-0.2));if(r()<0.1){a+=w;continue;}
    for(let i=0;i<n;i++)f.box(a+w/2,y+i*hh,o,w-0.02*i,hh-0.006,0.2,pick(pal,r));a+=w+0.02;}},
  shoes:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.15;a<a1-0.13;a+=0.3){const c=pick(pal,r),boot=r()<0.5;for(const s of [-1,1]){f.box(a+s*0.055,y,o,0.085,0.07,0.24,c);f.box(a+s*0.055,y+0.07,o-0.06,0.08,boot?0.16:0.05,0.11,c);}}},
  wool:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0;a<a1-0.2;a+=0.3){const c=pick(pal,r);f.box(a+0.29,y,o,0.014,h,0.24,OS_PINE);
    for(let i=0,n=2+Math.floor(r()*4);i<n;i++)f.blob(a+0.08+(i%2)*0.13,y+Math.floor(i/2)*0.1,o,0.12,0.105,0.14,shade(c,0.92+r()*0.16),{seg:6,rings:3});}},
  china:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.14;a<a1-0.1;a+=0.27){const c=pick(pal,r);f.tube(a,y+0.11,o-0.1,a,y+0.125,o-0.08,0.1,0.1,OS_WHITE,8);f.tube(a,y+0.11,o-0.079,a,y+0.123,o-0.076,0.06,0.06,c,8);
    if(r()<0.6)f.cyl(a+0.03,y,o+0.05,0.035,0.06,r()<0.5?OS_WHITE:c,6,0.045);else f.blob(a,y,o+0.04,0.14,0.11,0.11,r()<0.5?OS_WHITE:c,{seg:6,rings:4});}},
  cheeses:(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.2;a<a1-0.17;a+=0.4){const c=pick([0xe8c860,0xd9a030,0xf0e0a0,0xb5412f,0xe6d28a],r),R=0.12+r()*0.05;f.cyl(a,y,o,R,0.09,c,9);if(h>0.2&&r()<0.4)f.cyl(a,y+0.09,o,R*0.85,0.08,pick([0xe8c860,0xf0e0a0],r),9);}},
  hats:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.2;a<a1-0.17;a+=0.38){const c=pick(pal,r);f.cyl(a,y,o,0.012,0.11,OS_PINE,5);f.cyl(a,y+0.11,o,0.14,0.012,c,9);f.blob(a,y+0.115,o,0.17,0.11,0.17,c,{seg:7,rings:4});}},
  pots:(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.16;a<a1-0.12;a+=0.3){f.cyl(a,y,o,0.06,0.1,OS_TERRA,6,0.078);f.blob(a,y+0.08,o,0.2,Math.min(h-0.1,0.2+r()*0.1),0.2,pick(GREENS,r),{seg:6,rings:4,lump:0.15});
    if(r()<0.5)f.blob(a+0.03,y+0.22,o+0.03,0.07,0.07,0.07,pick(OS_BLOOMS,r),{seg:5,rings:3});}},
  letters:(f,a0,a1,y,o,h,r)=>{for(let a=a0;a<a1-0.18;a+=0.22){f.box(a+0.215,y,o,0.012,h,0.24,OS_WOOD);for(let i=0,n=Math.floor(r()*5);i<n;i++)f.box(a+0.1,y+i*0.014,o+0.02,0.15,0.01,0.2,pick([OS_WHITE,0xe8dcb8,0xd9c9a0,0xc9d6e0],r));}},
  crates:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.28;a<a1-0.24;a+=0.56)osCrate(f,a,y,o,0.5,0.3,r,pal);},
  trays:(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.3;a<a1-0.26;a+=0.62)osTray(f,a,y,o,r);},
  buckets:pal=>(f,a0,a1,y,o,h,r)=>{for(let a=a0+0.18;a<a1-0.15;a+=0.34)osBucket(f,a,y,o,r,pal);},
  carboys:(f,a0,a1,y,o,h,r)=>{const C=[0xd83a3a,0x3a6ad8,0x3aa860,0xe8a830];for(let a=a0+0.35,i=Math.floor(r()*4);a<a1-0.3;a+=0.8,i++){osCarboy(f,a,y,o,C[i%4]);
    for(const d of [-0.3,0.3])if(a+d>a0+0.1&&a+d<a1-0.1){f.cyl(a+d,y,o+0.04,0.05,0.14,OS_WHITE,7);f.cyl(a+d,y+0.14,o+0.04,0.04,0.03,OS_BRASS,7);}}},
  fish:(f,a0,a1,y,o,h,r)=>{osIce(f,a0,a1,y,y,o-0.2,o+0.2,r);}};

/* ---- fittings ---- */
// shelves against a wall from a0 to a1 between y0 and y1: n shelves dep deep; fill stocks each (one of OSF, or a list: one a row)
function osShelves(f,r,a0,a1,y0,y1,n,dep,col,fill,o={}){const w=a1-a0,am=(a0+a1)/2,gap=(y1-y0)/n,bays=Math.max(1,Math.round(w/1.3)),bw=w/bays;
  f.box(am,y0,0.016,w,y1-y0,0.032,shade(col,0.7));
  for(let i=0;i<=bays;i++)f.box(a0+i*bw,y0,dep/2,0.04,y1-y0,dep,col);
  for(let i=0;i<=n;i++){const y=y0+i*gap;f.box(am,y-0.03,dep/2,w+(i===n?0.06:0),0.03,dep+(i===n?0.03:0),col);if(y>1.4)f.under(a0,a1,0.03,dep,y-0.03,shade(col,0.72));
    if(i<n&&fill)for(let b=0;b<bays;b++)(typeof fill==='function'?fill:fill[i%fill.length])(f,a0+b*bw+0.05,a0+(b+1)*bw-0.05,y,dep/2+0.01,gap-0.06,r);}
  if(o.solid!==false)f.solid(am,dep/2,w,dep,y1,y0>0.6?y0:0);}
// a chest of small drawers with brass knobs
function osDrawers(f,a0,a1,y0,y1,cols,rows,dep,col){const w=a1-a0,am=(a0+a1)/2,cw=w/cols,rh=(y1-y0-0.04)/rows;
  f.box(am,y0,dep/2,w,y1-y0,dep,col,true);
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){const a=a0+(i+0.5)*cw,y=y0+0.02+j*rh;f.front(a-cw/2+0.02,a+cw/2-0.02,y+0.015,y+rh-0.015,dep+0.004,shade(col,1.14));f.box(a,y+rh/2-0.012,dep+0.012,0.035,0.024,0.018,OS_BRASS);}}
// a low cupboard with panelled doors
function osCupboard(f,a0,a1,h,dep,col){const w=a1-a0,am=(a0+a1)/2,n=Math.max(1,Math.round(w/0.6)),dw=w/n;
  f.box(am,0,dep/2,w,h-0.04,dep,col,true);f.box(am,h-0.04,dep/2+0.01,w+0.04,0.04,dep+0.04,shade(col,0.8));
  for(let i=0;i<n;i++){const a=a0+(i+0.5)*dw;f.front(a-dw/2+0.05,a+dw/2-0.05,0.12,h-0.12,dep+0.004,shade(col,0.86));f.box(a+dw/2-0.09,h*0.55,dep+0.012,0.03,0.03,0.018,OS_BRASS);}}
// a shop counter: a panelled front on the side customers stand (side: +1 the far side from the wall, -1 the near)
function osCounter(f,a0,a1,o0,o1,h,col,top,side=1){const am=(a0+a1)/2,om=(o0+o1)/2,w=a1-a0,d=o1-o0,n=Math.max(1,Math.round(w/0.7)),of=side>0?o1:o0;
  f.box(am,0,om,w,h-0.05,d,col,true);f.box(am,h-0.05,om,w+0.08,0.05,d+0.1,top);f.box(am,0,of+side*0.012,w+0.02,0.1,0.024,shade(col,0.7));
  for(let i=0;i<n;i++)f.box(a0+(i+0.5)*w/n,0.18,of+side*0.008,w/n-0.14,h-0.42,0.016,shade(col,0.82));}
// a brass frame on a counter top (the glass of a display case isn't drawn)
function osCase(f,a0,a1,y,o0,o1,h,col=OS_BRASS){const t=0.018,am=(a0+a1)/2,om=(o0+o1)/2;
  for(const a of [a0,a1])for(const o of [o0,o1])f.box(a,y,o,t,h,t,col);
  for(const o of [o0,o1])f.box(am,y+h-t,o,a1-a0,t,t,col);for(const a of [a0,a1])f.box(a,y+h-t,om,t,t,o1-o0,col);}
// a brass till (d: which way along o its keys face, toward whoever works it) and a pair of scales with weights
function osTill(f,a,y,o,d=-1){f.box(a,y,o,0.38,0.1,0.38,0x6a4a2a);f.box(a,y+0.1,o-d*0.07,0.34,0.24,0.2,OS_BRASS);f.box(a,y+0.34,o-d*0.1,0.3,0.1,0.08,OS_BRASS);
  for(let i=0;i<3;i++)f.box(a,y+0.1+i*0.04,o+d*(0.14-i*0.045),0.3,0.03,0.04,OS_CREAM);f.box(a+0.19,y+0.2,o-d*0.07,0.03,0.03,0.1,OS_IRON);}
function osScales(f,a,y,o){f.box(a,y,o,0.34,0.05,0.16,OS_IRON);f.box(a,y+0.05,o,0.04,0.16,0.04,OS_IRON);f.box(a,y+0.2,o,0.44,0.025,0.03,OS_BRASS);
  for(const s of [-1,1]){f.cyl(a+s*0.2,y+0.225,o,0.025,0.03,OS_BRASS,6);f.cyl(a+s*0.2,y+0.255,o,s<0?0.1:0.07,0.02,OS_BRASS,8,s<0?0.13:0.07);}
  for(let i=0;i<3;i++)f.cyl(a+0.17+i*0.032,y+0.275,o,0.012+i*0.004,0.03+i*0.01,OS_IRON,6);}
function osSack(f,a,o,col=OS_SACK,fill){f.blob(a,0,o,0.5,0.66,0.46,col,{seg:8,rings:5,lump:0.1,n:2.6});if(fill)f.cyl(a,0.6,o,0.15,0.045,fill,8);f.solid(a,o,0.4,0.4,0.66);}
function osBarrel(f,a,o,s=1,col=OS_WOOD,y=0){const R=0.27*s,h=0.36*s;f.cyl(a,y,o,R*0.84,h,col,10,R,{top:false});f.cyl(a,y+h,o,R,h,col,10,R*0.84);
  for(const [yy,k] of [[0.06,0.875],[0.29,0.98],[0.4,0.98],[0.63,0.875]])f.cyl(a,y+yy*s,o,R*k+0.006,0.035*s,OS_IRON,10,R*k+0.006,{top:false});
  f.solid(a,o,R*1.7,R*1.7,y+2*h,y);}
// a wooden crate of fruit or vegetables; an enamel tray of meat; a bucket of cut flowers; a chemist's carboy
function osCrate(f,a,y,o,w,d,r,pal,h=0.15){f.box(a,y,o,w,0.02,d,OS_PINE);for(const s of [-1,1]){f.box(a,y,o+s*(d/2-0.01),w,h,0.02,OS_PINE);f.box(a+s*(w/2-0.01),y,o,0.02,h,d-0.04,OS_PINE);}
  const c=pick(pal,r),na=Math.max(2,Math.round(w/0.125)),no=Math.max(2,Math.round(d/0.13));
  for(let i=0;i<na;i++)for(let j=0;j<no;j++)f.blob(a-w/2+(i+0.5)*w/na,y+h-0.08+r()*0.03,o-d/2+(j+0.5)*d/no,0.115,0.1,0.115,shade(c,0.9+r()*0.2),{seg:6,rings:3});}
function osTray(f,a,y,o,r){f.box(a,y,o,0.5,0.025,0.34,OS_WHITE);const c=pick([0xb04a48,0xc9605a,0xd98a80,0x9a3a3a],r);
  for(let i=0;i<3;i++)f.blob(a-0.15+i*0.15,y+0.02,o+(r()-0.5)*0.08,0.13,0.07+r()*0.04,0.2,shade(c,0.9+r()*0.2),{seg:6,rings:3,lump:0.1});}
function osBucket(f,a,y,o,r,pal){f.cyl(a,y,o,0.1,0.26,0x8f979c,8,0.13);f.cyl(a,y+0.24,o,0.05,0.2,pick(GREENS,r),6,0.14,{top:false});const c=pick(pal,r);
  for(let i=0;i<6;i++){const t=i*1.05+r(),d=i?0.09:0;f.blob(a+Math.cos(t)*d,y+0.4+r()*0.1,o+Math.sin(t)*d,0.09,0.08,0.09,shade(c,0.9+r()*0.2),{seg:6,rings:3});}}
function osCarboy(f,a,y,o,col,s=1){f.cyl(a,y,o,0.07*s,0.03,OS_BRASS,8);f.orb(a,y+0.03,o,0.26*s,0.28*s,0.26*s,col,0.55);f.orb(a,y+0.26*s,o,0.08*s,0.2*s,0.08*s,col,0.7);f.blob(a,y+0.44*s,o,0.07*s,0.07*s,0.07*s,OS_BRASS,{seg:6,rings:3});}
// crushed ice with fish on it, on a slab sloping from y0 at o0 down to y1 at o1
function osIce(f,a0,a1,y0,y1,o0,o1,r){const yo=o=>y0+(y1-y0)*(o-o0)/(o1-o0);
  for(let a=a0+0.2;a<a1-0.1;a+=0.36){const o=(o0+o1)/2;f.blob(a,yo(o)-0.035,o,0.44,0.07,(o1-o0)*0.95,0xd6e0e6,{seg:7,rings:3,lump:0.2});}
  for(let a=a0+0.22;a<a1-0.2;a+=0.24+r()*0.1){const o=o0+(o1-o0)*(0.25+r()*0.5),k=r();
    if(k<0.12)f.blob(a,yo(o)+0.03,o,0.07,0.06,0.07,0xe8c830,{seg:5,rings:3});
    else if(k<0.22)f.blob(a,yo(o)+0.03,o,0.16,0.07,0.13,0xc9482f,{seg:6,rings:3,lump:0.15});
    else{const c=pick([0xc9d3d9,0x9fb6c4,0x8a9aa6,0xe8a8a0,0xb8c4b0],r),L=0.24+r()*0.12;f.blob(a,yo(o)+0.02,o,0.085,0.06,L,shade(c,0.85),{seg:6,rings:4});f.blob(a,yo(o+L*0.52)+0.03,o+L*0.52,0.11,0.015,0.07,shade(c,0.7),{seg:5,rings:3});}}}
// a hanging lamp: a cord, a shade, a glowing globe, and its pool of light
function osLamp(S,x,z,drop=0.72,col=0x2f5a44){const {K,E,H}=S,X=x*K.fx,y=H-drop;K.G.box(X,y+0.12,z,0.014,drop-0.12,0.014,OS_IRON);K.G.cyl(X,y,z,0.2,0.13,col,10,0.05,{twoSided:true});
  E.blob(X,y-0.05,z,0.1,0.12,0.1,0xffe7b0,{seg:6,rings:4,dark:1});K.lights.push([X,H-0.25,z]);}
function osChair(f,a,o,ba,bo,col=OS_OAK){f.box(a,0.42,o,0.4,0.035,0.4,col);for(const i of [-1,1])for(const j of [-1,1])f.box(a+i*0.17,0,o+j*0.17,0.035,0.42,0.035,col);
  for(const s of [-1,1])f.box(a+ba*0.18+bo*s*0.17,0.455,o+bo*0.18+ba*s*0.17,0.035,0.45,0.035,col);
  f.box(a+ba*0.18,0.78,o+bo*0.18,bo?0.38:0.03,0.1,ba?0.38:0.03,col);f.solid(a,o,0.4,0.4,0.9);}
function osStool(f,a,o,h=0.48,col=OS_OAK){f.cyl(a,h-0.04,o,0.16,0.04,col,8);for(let i=0;i<3;i++){const t=i*2.094+0.4,c=Math.cos(t),s=Math.sin(t);f.tube(a+c*0.15,0,o+s*0.15,a+c*0.09,h-0.04,o+s*0.09,0.018,0.018,col,4);}
  f.solid(a,o,0.3,0.3,h);}
function osRound(f,a,o,cloth,R=0.42){f.cyl(a,0,o,0.2,0.03,OS_IRON,8);f.cyl(a,0.03,o,0.035,0.68,OS_IRON,6);
  if(cloth){f.cyl(a,0.71,o,R+0.02,0.025,cloth,12);f.cyl(a,0.5,o,R+0.07,0.21,shade(cloth,0.92),12,R+0.02,{top:false,twoSided:true});}else f.cyl(a,0.69,o,R,0.045,OS_OAK,12);
  f.solid(a,o,R*1.5,R*1.5,0.75);}
function osTable(f,a,o,w,d,col=OS_OAK,top=col,h=0.72){f.box(a,h-0.045,o,w,0.045,d,top);for(const i of [-1,1])for(const j of [-1,1])f.box(a+i*(w/2-0.07),0,o+j*(d/2-0.07),0.06,h-0.045,0.06,col);f.solid(a,o,w,d,h);}
// a bench along a wall (back: the height of a settle's back board, or 0)
function osBench(f,a0,a1,dep,col,back=0){const am=(a0+a1)/2,w=a1-a0;f.box(am,0.4,dep/2+0.02,w,0.05,dep,col);f.box(am,0,dep-0.01,w,0.4,0.03,shade(col,0.85));
  for(const a of [a0+0.02,a1-0.02])f.box(a,0,dep/2+0.02,0.04,back?0.68:0.4,dep,col);if(back)f.box(am,0,0.03,w,back,0.05,col);f.solid(am,dep/2,w,dep,0.9);}
// a fireplace: a chimney breast with a real opening, a stone surround, a mantel shelf, a fire burning in the grate
function osFire(f,a,H,wall){const w=1.7,d=0.42,op=0.48,DK=0x191512;
  for(const s of [-1,1])f.box(a+s*(w/2+op)/2,0,d/2,w/2-op,H,d,wall);f.box(a,0.95,d/2,2*op,H-0.95,d,wall);f.solid(a,d/2,w,d,H);
  f.front(a-op,a+op,0,0.95,0.03,DK);f.top(a-op,a+op,0.03,d,0.003,0x2a2622);f.under(a-op,a+op,0.03,d,0.95,DK);
  for(const s of [-1,1]){f.box(a+s*(op+0.09),0,d+0.02,0.18,1.0,0.04,OS_STONE);f.box(a+s*(op-0.006),0,d/2+0.015,0.012,0.95,d-0.03,DK);f.box(a+s*0.3,0,d*0.55,0.03,0.2,0.26,OS_IRON);}
  f.box(a,0.95,d+0.02,2*op+0.36,0.16,0.04,OS_STONE);f.box(a,1.14,d/2+0.08,w+0.14,0.06,d+0.16,OS_OAK);f.box(a,0,d+0.3,w,0.04,0.6,0x6f6a62);f.box(a,0.08,d*0.55,0.6,0.03,0.26,OS_IRON);
  f.tube(a-0.25,0.15,d*0.5,a+0.25,0.16,d*0.6,0.05,0.05,0x3a2a1c,6,{bot:true});f.tube(a-0.2,0.22,d*0.62,a+0.22,0.2,d*0.48,0.045,0.045,0x2e2218,6,{bot:true});
  f.orb(a,0.2,d*0.55,0.42,0.3,0.14,0xff7a22);f.orb(a-0.03,0.22,d*0.55,0.22,0.22,0.1,0xffc04a);f.lit(a,0.11,d*0.55,0.5,0.03,0.2,0xff5a1a);}
// a baker's brick oven: an arched iron door with the fire showing under it, an ash door, a peel leaning beside it
function osOven(f,a,H){const w=1.8,d=0.5,BR=0x9a4f38;f.box(a,0,d/2,w,H,d,BR,true);for(let y=0.3;y<H;y+=0.3)f.front(a-w/2,a+w/2,y,y+0.012,d+0.002,shade(BR,0.7));
  f.box(a,0.9,d+0.05,0.96,0.06,0.1,0x6f6a62);f.front(a-0.36,a+0.36,0.96,1.4,d+0.004,OS_IRON);f.tube(a,1.4,d-0.02,a,1.4,d+0.008,0.36,0.36,OS_IRON,12);
  f.lit(a,1.0,d+0.012,0.52,0.05,0.01,0xff8a2a);f.box(a,1.34,d+0.03,0.2,0.03,0.04,OS_BRASS);f.front(a-0.18,a+0.18,0.3,0.52,d+0.004,OS_IRON);
  f.tube(a+1.15,0,0.5,a+1.15,1.9,0.12,0.018,0.018,OS_PINE,5);f.box(a+1.15,1.85,0.11,0.3,0.4,0.02,OS_PINE);}
function osPicture(f,a,y,w,h,r){f.box(a,y,0.02,w,h,0.04,pick([OS_OAK,OS_BRASS,0x2a2420],r));const s=pick([[0x9fc4d8,0x6f8f5a],[0xd9c9a0,0x8a6a48],[0x7fa0b8,0xc9b98a],[0xe6dcc0,0x5a6a7a]],r);
  f.front(a-w/2+0.04,a+w/2-0.04,y+h*0.45,y+h-0.04,0.041,s[0]);f.front(a-w/2+0.04,a+w/2-0.04,y+0.04,y+h*0.45,0.041,s[1]);}
function osClock(f,a,y){f.tube(a,y,0.01,a,y,0.07,0.19,0.19,OS_OAK,12);f.tube(a,y,0.07,a,y,0.075,0.155,0.155,OS_CREAM,12);f.front(a-0.008,a+0.008,y,y+0.12,0.077,OS_IRON);f.front(a,a+0.08,y-0.008,y+0.008,0.0772,OS_IRON);}
// a chalk board with words on it
function osBoard(f,a,y,w,h,lines,c=0.03){f.box(a,y,0.02,w,h,0.04,OS_WOOD);f.front(a-w/2+0.03,a+w/2-0.03,y+0.03,y+h-0.03,0.041,0x23272a);
  lines.forEach((s,i)=>{const cs=Math.min(c,(w-0.16)/(s.length*4-1));f.text(s,a,y+h-0.1-(i+1)*c*7+c,0.042,cs,0xe8e6dc);});}
// a painted board with the shop's own name in gold, as over its door
function osName(S,f,a0,a1,y){const w=a1-a0,am=(a0+a1)/2,c=Math.min(0.045,(w-0.5)/(S.name.length*4-1));f.box(am,y,0.17,w+0.06,0.3,0.34,S.paint);
  for(const yy of [y+0.03,y+0.26])f.front(a0+0.06,a1-0.06,yy,yy+0.01,0.341,FR_GOLD);f.text(S.name,am,y+0.15-2.5*c,0.342,c,FR_GOLD);}
// tools hung on a board: spades, forks, rakes, brooms, mallets
function osTools(f,a0,a1,r){f.box((a0+a1)/2,0.85,0.02,a1-a0,1.45,0.04,OS_PINE);
  for(let a=a0+0.22;a<a1-0.18;a+=0.36){const t=Math.floor(r()*5);f.tube(a,0.95,0.07,a,1.85,0.07,0.016,0.016,0xc9a877,5);
    if(t===0)f.box(a,1.85,0.07,0.19,0.27,0.012,OS_STEEL);
    else if(t===1){f.box(a,2.05,0.07,0.2,0.025,0.02,OS_STEEL);for(let i=-1;i<=1;i++)f.box(a+i*0.085,1.85,0.07,0.016,0.2,0.016,OS_STEEL);}
    else if(t===2){f.box(a,1.85,0.07,0.32,0.03,0.03,OS_IRON);for(let i=-3;i<=3;i++)f.box(a+i*0.048,1.88,0.07,0.012,0.07,0.012,OS_IRON);}
    else if(t===3){f.box(a,1.85,0.08,0.3,0.06,0.07,OS_WOOD);f.box(a,1.91,0.08,0.28,0.13,0.06,0xc9a860);}
    else f.box(a,1.85,0.07,0.14,0.08,0.06,OS_IRON);}}
// things hanging from an iron rail: hams, strings of sausages, copper pots, bunches of herbs, boots, lanterns
function osHang(f,a0,a1,y,o,r,kind){f.tube(a0,y,o,a1,y,o,0.012,0.012,OS_IRON,5,{bot:true});
  for(let a=a0+0.2;a<a1-0.1;a+=0.3+r()*0.15){f.box(a,y-0.1,o,0.008,0.1,0.008,OS_IRON);
    if(kind==='ham')f.blob(a,y-0.44,o,0.2,0.36,0.15,pick([0x9a5a48,0xb87a5a,0x8a4a3a,0xc98a70],r),{seg:7,rings:4,lump:0.06});
    else if(kind==='saus')for(let i=0;i<4;i++)f.blob(a+(i&1?0.02:-0.02),y-0.2-i*0.1,o,0.05,0.11,0.05,0xb86a5a,{seg:5,rings:3});
    else if(kind==='pots')f.cyl(a,y-0.26,o,0.09,0.16,pick([OS_TERRA,OS_IRON,OS_STEEL,0xb87333],r),8,0.11);
    else if(kind==='herbs')f.cyl(a,y-0.4,o,0.09,0.3,pick(GREENS,r),6,0.02);
    else if(kind==='boots'){const c=pick([0x5a3a22,0x24272c,0x8a5a32],r);f.box(a,y-0.38,o,0.08,0.28,0.1,c);f.box(a,y-0.38,o+0.07,0.08,0.07,0.14,c);}
    else{f.cyl(a,y-0.36,o,0.07,0.2,OS_IRON,6,0.07);f.cyl(a,y-0.16,o,0.07,0.06,OS_IRON,6,0.01);}}}
// a dressmaker's form (dress: with a skirt)
function osForm(f,a,o,cloth,dress){f.cyl(a,0,o,0.2,0.03,OS_OAK,8);f.cyl(a,0.03,o,0.022,0.95,OS_OAK,5);if(dress)f.cyl(a,0.25,o,0.34,0.78,cloth,10,0.15,{top:false});
  f.blob(a,0.95,o,0.38,0.6,0.25,cloth,{seg:8,rings:5,n:2.5});f.cyl(a,1.53,o,0.05,0.07,OS_PINE,6);f.solid(a,o,0.4,0.4,1.6);}
// an iron stove with its flue up through the ceiling
function osStove(S,x,z){const {Rm,H}=S;Rm.cyl(x,0,z,0.16,0.1,OS_IRON,8);Rm.cyl(x,0.1,z,0.2,0.3,OS_IRON,10,0.25,{top:false});Rm.cyl(x,0.4,z,0.25,0.35,OS_IRON,10,0.2);Rm.cyl(x,0.75,z,0.23,0.04,0x33363a,10);
  Rm.cyl(x,0.79,z,0.06,H-0.79,0x33363a,6,0.06,{top:false});Rm.lit(x,0.3,z+0.238,0.14,0.1,0.02,0xff7a22);Rm.solid(x,z,0.5,0.5,1);}
function osLadder(f,a,h=2.3){for(const s of [-1,1])f.tube(a+s*0.2,0,0.85,a+s*0.2,h,0.33,0.02,0.02,OS_PINE,5);
  for(let t=0.12;t<1;t+=0.13)f.tube(a-0.2,h*t,0.85-0.52*t,a+0.2,h*t,0.85-0.52*t,0.014,0.014,OS_PINE,4);}
// the door through to the back: shut
function osDoor(f,a,col){const dk=shade(col,0.75);f.box(a,0,0.02,0.84,2.0,0.04,col);for(const s of [-1,1])f.box(a+s*0.46,0,0.03,0.08,2.08,0.06,dk);f.box(a,2.0,0.03,1.0,0.08,0.06,dk);
  for(const [y0,y1] of [[0.14,0.9],[1.02,1.86]])for(const s of [-1,1])f.front(a+s*0.2-0.15,a+s*0.2+0.15,y0,y1,0.041,shade(col,0.84));
  f.blob(a+0.32,0.96,0.04,0.06,0.06,0.06,OS_BRASS,{seg:6,rings:3});}
function osCake(f,a,y,o,r){f.cyl(a,y,o,0.07,0.012,OS_WHITE,8);f.cyl(a,y+0.012,o,0.012,0.13,OS_WHITE,5);f.cyl(a,y+0.14,o,0.13,0.012,OS_WHITE,10);
  f.cyl(a,y+0.152,o,0.09,0.07,pick([0xf0d8b0,0xe86aa0,0x6a3a1c,0xf2f0e8,0xe8c830],r),9);f.blob(a,y+0.215,o,0.035,0.03,0.035,0xd8362f,{seg:5,rings:3});}
function osUrn(f,a,y,o){f.cyl(a,y,o,0.09,0.03,OS_IRON,8);f.cyl(a,y+0.03,o,0.11,0.3,OS_BRASS,10);f.cyl(a,y+0.33,o,0.11,0.06,OS_BRASS,10,0.03);f.box(a,y+0.1,o+0.12,0.02,0.02,0.05,OS_BRASS);}
// tea things on a table: a pot, cups, a small vase with a flower
function osTea(f,a,o,y,r){f.blob(a+0.08,y,o,0.13,0.1,0.11,OS_WHITE,{seg:6,rings:4});for(const [da,dz] of [[-0.14,0.1],[0.02,-0.16]]){f.cyl(a+da,y,o+dz,0.055,0.008,OS_WHITE,7);f.cyl(a+da,y+0.008,o+dz,0.03,0.05,OS_WHITE,6,0.04);}
  f.cyl(a-0.1,y,o-0.1,0.022,0.09,0x7fa0b8,6);f.blob(a-0.1,y+0.1,o-0.1,0.06,0.06,0.06,pick(OS_BLOOMS,r),{seg:5,rings:3});}
// someone in the shop: standing, or sitting on a seat whose top is o.sit
function osWho(S,x,z,dq,o={}){const {K,r}=S,p=makePerson(o.shirt??pick(SHIRTS,r),o.pants??pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));scene.remove(p.g);
  const [dx,dz]=OS_N[dq],h=Math.atan2(-dx,-dz);p.g.position.set(x*K.fx,o.sit!==undefined?o.sit-0.7:0,z);p.g.rotation.y=K.fx<0?-h:h;if(o.sit!==undefined)sitPose(p);K.people.push(p);}

/* ---- the room ---- */
const OS_LN=0.19;  // how far the front wall's lining stands in from the wall (the kit's window panes are that thick)
function osShell(S,T){const {K,r,W,D,H,hw,hd,paint,Rm,Bk,Lf,Rt,Fr}=S,wall=T.wall||OS_CREAM,dk=shade(paint,0.7),pw=T.pw||OS_WOOD,LN=OS_LN;
  // underfoot: boards, stone flags, or tiles (two colours chequered, or one colour a little uneven)
  if(T.floor==='boards'){const c=T.fcol||0x8a6844;for(let x=-W/2;x<W/2;x+=0.17)Rm.top(x,x+0.17,-D/2,D/2,0,shade(c,0.86+r()*0.24));}
  else if(T.floor==='flags'){Rm.top(-W/2,W/2,-D/2,D/2,-0.004,0x5f5a52);for(let z=-D/2,j=0;z<D/2;z+=0.55,j++)for(let x=-W/2-(j&1?0.35:0);x<W/2;){const w=0.55+r()*0.4;Rm.top(Math.max(x,-W/2),Math.min(x+w-0.012,W/2),z,z+0.538,0,shade(T.fcol||0x9c968a,0.86+r()*0.24));x+=w;}}
  else{const s=T.floor==='quarry'?0.3:0.36,tc=T.tiles||[0x2a2a2a,0xe8e2d0];Rm.top(-W/2,W/2,-D/2,D/2,-0.004,0x6a655c);
    for(let x=-W/2,i=0;x<W/2;x+=s,i++)for(let z=-D/2,j=0;z<D/2;z+=s,j++)Rm.top(x,x+s-0.008,z,z+s-0.008,0,T.floor==='quarry'?shade(T.fcol||0x9a5a44,0.9+r()*0.18):tc[(i+j)&1]);}
  K.wallX(D/2,-W/2,W/2,H,wall);K.wallX(-D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall);
  K.ceiling(-W/2,-D/2,W/2,D/2,H,T.ceil||0xefe7d6);
  // beams across the ceiling (boxes have no underside, so each gets one)
  for(let z=-D/2+0.8;z<D/2-0.3;z+=T.beams||1.45){Rm.box(0,H-0.17,z,W-0.25,0.17,0.15,OS_OAK);Rm.under(-hw,hw,z-0.075,z+0.075,H-0.17,shade(OS_OAK,0.8));}
  if(T.summer){Rm.box(0,H-0.26,0,0.24,0.26,D-0.25,OS_OAK);Rm.under(-0.12,0.12,-hd,hd,H-0.26,shade(OS_OAK,0.8));}
  // the walls' lower part: panelling or tiles
  for(const [f,hl] of [[Bk,hw],[Lf,hd],[Rt,hd]]){f.box(0,0,0.02,2*hl,0.12,0.04,T.dado==='tile'?shade(T.band,0.8):shade(pw,0.7));
    if(T.dado==='tile'){f.box(0,0.12,0.01,2*hl,1.4,0.02,0xf0eee6);f.box(0,1.52,0.014,2*hl,0.07,0.028,T.band);
      for(let y=0.27;y<1.5;y+=0.15)f.front(-hl,hl,y,y+0.008,0.021,0xc9c6bc);for(let a=-hl+0.15;a<hl;a+=0.3)f.front(a,a+0.008,0.12,1.52,0.0212,0xc9c6bc);}
    else{f.box(0,0.12,0.008,2*hl,0.83,0.016,pw);f.box(0,0.95,0.025,2*hl,0.06,0.05,shade(pw,0.8));for(let a=-hl+0.3;a<hl;a+=0.6)f.box(a,0.12,0.02,0.07,0.83,0.012,shade(pw,0.88));}
    f.box(0,2.2,0.012,2*hl,0.04,0.024,shade(pw,0.75));}
  // the front: the door and the small-paned windows seen from inside, in the front's own paint
  const F=Fr,we=hw-0.45,wi=0.75,wm=(wi+we)/2,ww=we-wi,leaf=shade(paint,1.25);
  F.box(0,2.62,LN/2,2*hw,H-2.62,LN,wall);F.solid(0,LN/2,2*hw,LN,H);
  for(const s of [-1,1]){F.box(s*(we+hw)/2,0,LN/2,hw-we,2.62,LN,wall);F.box(s*0.665,0,LN/2,0.17,2.62,LN,wall);F.box(s*wm,0,LN/2,ww,0.64,LN,dk);
    K.winX(D/2-0.16,s*wm,ww,0.64,2.62);
    const m=Math.max(2,Math.round(ww/0.55));for(let i=0;i<=m;i++)F.box(s*(wi+ww*i/m),0.64,LN+0.012,0.045,1.98,0.03,paint);
    for(const y of [0.64,1.28,1.94,2.575])F.box(s*wm,y,LN+0.012,ww,0.045,0.03,paint);
    F.box(s*0.54,0,LN/2+0.01,0.08,2.62,LN+0.02,paint);F.box(s*0.44,1.06,LN/2,0.12,1.0,LN,leaf);F.front(s*0.21-0.17,s*0.21+0.17,0.16,0.92,LN+0.001,shade(leaf,0.8));
    if(T.bed!==false){F.box(s*wm,0.6,LN+0.24,ww+0.08,0.05,0.5,shade(paint,1.1));F.box(s*wm,0,LN+0.46,ww+0.08,0.6,0.04,dk);F.solid(s*wm,LN+0.24,ww+0.08,0.5,1.0);
      if(T.win)T.win(S)(F,s*wm-ww/2+0.08,s*wm+ww/2-0.08,0.65,LN+0.25,0.5,r);}}
  F.box(0,0,LN/2,1,1.06,LN,leaf);F.box(0,1.94,LN/2,0.76,0.12,LN,leaf);F.box(0,2.06,LN/2+0.01,1.16,0.07,LN+0.02,paint);F.box(0,1.06,LN+0.008,0.03,0.88,0.016,leaf);
  K.winX(D/2-0.16,0,0.76,1.06,1.94);K.winX(D/2-0.16,0,1.0,2.13,2.62);
  F.blob(-0.4,0.97,LN+0.02,0.06,0.06,0.07,OS_BRASS,{seg:6,rings:3});F.box(0.3,2.2,LN+0.07,0.02,0.02,0.14,OS_IRON);F.blob(0.3,2.1,LN+0.11,0.08,0.09,0.08,OS_BRASS,{seg:6,rings:3});
  Rm.top(-0.6,0.6,hd-LN-0.95,hd-LN-0.08,0.004,0x6a5a3a);
  for(const [x,z] of T.lamps||[[-W/4,-D/4-0.1],[W/4,-D/4-0.1],[-W/4,D/5],[W/4,D/5]])osLamp(S,x,z,T.drop,T.lampCol);}
// the usual arrangement: shelves along the back wall over a cupboard or drawers, the name over them, a counter across
// in front with the till and scales, the keeper between, the door through to the back at the end
function osBack(S,c={}){const {Bk,hw,r,T}=S,a0=-hw+0.02,a1=hw-1.25,col=c.wood||OS_WOOD,c1=hw-2.05;
  if(c.shelves!==false){if(c.base==='drawers')osDrawers(Bk,a0,a1,0,0.9,Math.round((a1-a0)/0.44),4,0.42,col);else osCupboard(Bk,a0,a1,0.9,0.42,col);
    osShelves(Bk,r,a0,a1,0.93,2.4,c.rows||4,0.3,col,c.fill);osName(S,Bk,a0,a1,2.42);}
  osCounter(Bk,a0,c1,1.5,2.15,0.95,col,c.top||shade(col,0.7));osTill(Bk,c1-0.5,0.95,1.82);if(c.scales!==false)osScales(Bk,c1-1.6,0.95,1.82);
  osDoor(Bk,hw-0.62,shade(col,0.9));osWho(S,-0.8+r()*1.2,-S.hd+1.0,0,{shirt:T.apron});}
// for a shop you browse: a short counter in the back corner with a few shelves behind it; the rest of the back wall is free
function osSmall(S,c={}){const {Bk,hw,r,T}=S,col=c.wood||OS_WOOD,a0=hw-2.9,a1=hw-0.75;
  osCupboard(Bk,a0-0.1,hw-0.03,0.9,0.4,col);osShelves(Bk,r,a0-0.1,hw-0.03,0.93,2.4,4,0.28,col,c.fill);osName(S,Bk,a0-0.1,hw-0.03,2.42);
  osCounter(Bk,a0,a1,1.3,1.9,0.95,col,c.top||shade(col,0.7));osTill(Bk,a1-0.4,0.95,1.6);if(c.scales)osScales(Bk,a0+0.5,0.95,1.6);
  osDoor(Bk,-hw+0.62,shade(col,0.9));osWho(S,hw-1.9,-S.hd+0.85,0,{shirt:T.apron});}
// a stand of three steps against a wall, stocked by fill
function osStand(f,a0,a1,r,fill,col=0x3f5a44){const am=(a0+a1)/2,w=a1-a0;[[0.2,0.82],[0.55,0.56],[0.9,0.3]].forEach(([o,h])=>{f.box(am,0,o,w,h,0.36,col,true);fill(f,a0,a1,h,o,0.3,r);});}

/* ---- the trades: each a room (its floor, walls and what's in the window) and what stands in it ---- */
const OS_SHOPS={
  baker:{floor:'quarry',dado:'tile',band:0xb5613c,wall:0xf3ead6,apron:OS_WHITE,win:S=>OSF.loaves(S.U.goods),
    build(S){const {Bk,Lf,Rt,r,U}=S,pal=U.goods;osBack(S,{fill:OSF.loaves(pal),top:OS_OAK,scales:false});
      osCase(Bk,-3.9,-2.3,0.95,1.6,2.06,0.34);
      for(let a=-3.75;a<-2.4;a+=0.19)for(const o of [1.72,1.94]){Bk.cyl(a,0.955,o,0.07,0.05,pick([0xe6c07a,0xc98a44,0xf0d8b0,0x8a4a2a],r),7);if(r()<0.5)Bk.blob(a,1.0,o,0.05,0.04,0.05,pick([0xd8362f,0xf2f2ee,0xe86aa0],r),{seg:5,rings:3});}
      for(const a of [-0.9,0.2])osCake(Bk,a,0.95,1.85,r);
      for(const a of [-1.9,-1.2]){Lf.cyl(a,0,0.42,0.2,0.5,0xa9844f,8,0.26,{top:false});for(let i=0;i<5;i++)Lf.blob(a+(r()-0.5)*0.22,0.28,0.42+(r()-0.5)*0.22,0.09,0.75,0.09,pick(pal,r),{seg:5,rings:4});Lf.solid(a,0.42,0.5,0.5,1);}
      osShelves(Lf,r,-0.5,1.1,0.45,2.15,4,0.36,OS_PINE,OSF.loaves(pal));
      osOven(Rt,-0.9,S.H);for(const a of [0.75,1.3])osSack(Rt,a,0.42,0xe2dccb,0xf6f3ea);osBoard(Rt,1.75,1.25,1.1,0.9,['FRESH BREAD','BUNS','CAKES','PIES']);}},
  butcher:{floor:'tiles',tiles:[0x8f3f34,0xddd6c4],dado:'tile',band:0x2f5a8a,wall:0xf2f0e8,apron:OS_WHITE,win:()=>OSF.trays,
    build(S){const {Bk,Lf,Rt,r}=S;osBack(S,{shelves:false,top:OS_MARBLE,wood:0xe8e4da});
      osHang(Bk,-4.1,2.9,2.35,0.4,r,'ham');osName(S,Bk,-4.3,3.1,2.42);
      Bk.box(-3.6,0,0.45,0.7,0.82,0.6,OS_PINE,true);Bk.box(-3.5,0.82,0.4,0.28,0.012,0.09,OS_STEEL);Bk.box(-3.32,0.82,0.4,0.1,0.03,0.035,OS_OAK);
      Bk.box(-0.9,0,0.36,3.4,0.86,0.6,0xe8e4da,true);Bk.box(-0.9,0.86,0.36,3.5,0.04,0.66,OS_MARBLE);for(let a=-2.3;a<0.6;a+=0.62)osTray(Bk,a,0.9,0.36,r);
      Bk.box(1.9,1.5,0.045,0.9,0.05,0.03,OS_OAK);for(let i=0;i<6;i++)Bk.box(1.55+i*0.14,1.24+(i%2)*0.04,0.05,0.035,0.26-(i%2)*0.04,0.006,OS_STEEL);
      for(let a=-3.8;a<1.0;a+=0.62)osTray(Bk,a,0.955,1.82,r);
      osHang(Lf,-2.3,1.0,2.3,0.35,r,'saus');osBench(Lf,-2.2,-0.4,0.42,OS_OAK);
      osBoard(Rt,0.1,1.2,1.3,1.05,['BEEF','PORK','LAMB','SAUSAGES','BACON']);Rt.box(1.7,0,0.32,1.1,1.85,0.6,0xe8e4da,true);for(const s of [-1,1])Rt.front(1.7+s*0.27-0.23,1.7+s*0.27+0.23,0.1,1.75,0.624,0xd9d5ca);
      Rt.box(1.7,0.9,0.63,0.04,0.2,0.02,OS_STEEL);}},
  greengrocer:{floor:'boards',dado:'panel',pw:0x4f6a4a,wall:0xe9e4cc,apron:0x4f6a4a,win:()=>OSF.crates(OS_PRODUCE),
    build(S){const {Bk,Lf,Rt,Rm,r,H}=S,cr=OSF.crates(OS_PRODUCE);osSmall(S,{fill:OSF.jars([0xb5412f,0xd9b44a,0x6aa83a,0x8a3a6a]),scales:true});
      osStand(Bk,-3.0,1.1,r,cr);osStand(Lf,-2.45,1.9,r,cr);osStand(Rt,-0.9,2.45,r,cr);osBoard(Bk,-0.95,1.25,1.7,0.92,['APPLES','PEARS','PLUMS','NEW POTATOES']);
      for(const [x,z] of [[-1.3,0.3],[-0.7,-0.35],[0.9,0.5]])osSack(Rm,x,z,OS_SACK,pick([0xb08a5a,0x8a6a48,0xd9c9a0],r));
      Rm.box(1.2,2.0,-1.85,0.012,H-2.0,0.012,OS_IRON);Rm.cyl(1.2,1.72,-1.85,0.13,0.03,OS_BRASS,10,0.16);Rm.cyl(1.2,1.75,-1.85,0.012,0.25,OS_IRON,4);}},
  grocer:{floor:'boards',dado:'panel',wall:0xe9dfc6,apron:OS_WHITE,win:S=>OSF.tins(S.U.goods),
    build(S){const {Bk,Lf,Rt,r,U}=S,pal=U.goods;
      osBack(S,{fill:[OSF.tins(pal),OSF.jars([0xb5412f,0xd9b44a,0x6a4a2a,0xe8e2d0,0x4d7a4a]),OSF.tins(pal),OSF.boxes([0xc9a877,0xb08f5f,0xd9c9a0,0x8a3a2a])],base:'drawers'});
      osHang(Bk,-3.9,1.4,2.5,1.82,r,'ham');for(const a of [-3.7,-3.2])Bk.box(a,0.955,1.8,0.22,0.2,0.22,pick(pal,r));osLadder(Bk,-2.2);
      osBarrel(Lf,-2.0,0.42);osBarrel(Lf,-1.3,0.42);for(const a of [-0.5,0.1,0.7])osSack(Lf,a,0.42,OS_SACK,pick([0xf2ead8,0x8a6a48,0xd9c9a0,0x5a3a22],r));
      osDrawers(Rt,-1.9,0.6,0,0.95,6,4,0.4,OS_WOOD);osShelves(Rt,r,-1.9,0.6,0.98,2.3,4,0.26,OS_WOOD,OSF.boxes([0x2f6d8a,0xb5412f,0xd9b44a,0xe8e2d0,0x4d7a4a]));
      osChair(Rt,1.3,0.45,0,-1);osClock(Rt,1.7,1.9);}},
  post:{floor:'boards',dado:'panel',pw:0x5a3a22,wall:0xe6dcc0,win:S=>OSF.boxes(S.U.goods),
    build(S){const {Bk,Lf,Rt,r,paint,hw}=S,c1=hw-2.05;osBack(S,{fill:OSF.letters,rows:5,scales:false});
      // a brass grille along the counter with two hatches
      for(let a=-hw+0.1;a<c1;a+=0.11){const hatch=Math.abs(a+2.6)<0.32||Math.abs(a-0.1)<0.32;Bk.box(a,hatch?1.5:0.95,2.08,0.014,hatch?0.45:1.0,0.014,OS_BRASS);}
      Bk.box((c1-hw)/2,1.95,2.08,c1+hw,0.05,0.04,OS_BRASS);for(const [a,s] of [[-2.6,'STAMPS'],[0.1,'PARCELS']]){Bk.box(a,2.02,2.08,0.9,0.2,0.03,paint);Bk.text(s,a,2.065,2.096,0.022,FR_GOLD);}
      osScales(Bk,-1.25,0.95,1.75);for(const a of [3.0,2.5])osSack(Bk,a,0.8,0x8a8f96);
      // the posting box, a bench under the notices
      Lf.box(-1.95,0.85,0.13,0.44,0.68,0.26,0xb5231f);Lf.front(-2.1,-1.8,1.3,1.345,0.262,0x1a1a1a);Lf.front(-2.07,-1.83,1.0,1.2,0.262,OS_CREAM);Lf.box(-1.95,1.53,0.13,0.48,0.05,0.3,0x8a1a18);
      osBench(Lf,-1.3,0.5,0.42,OS_OAK);Lf.box(-0.4,1.3,0.02,1.5,0.8,0.04,OS_OAK);Lf.front(-1.1,0.3,1.34,2.06,0.041,0xb89a6a);
      for(let i=0;i<7;i++){const a=-0.95+(i%4)*0.36+r()*0.05,y=1.4+Math.floor(i/4)*0.34+r()*0.04;Lf.front(a,a+0.24,y,y+0.28,0.042,pick([OS_WHITE,0xe8dcb8,0xd9e2c8,0xe8c8c0],r));}
      // a writing desk with forms and ink, the clock, a rack of cards
      Rt.box(0,0,0.3,1.6,0.96,0.56,OS_WOOD,true);Rt.slope([[-0.8,1.1,0.02],[0.8,1.1,0.02],[0.8,0.97,0.6],[-0.8,0.97,0.6]],shade(OS_WOOD,1.15));
      for(const a of [-0.5,0.05,0.5])Rt.slope([[a-0.1,1.068,0.18],[a+0.1,1.068,0.18],[a+0.1,1.012,0.42],[a-0.1,1.012,0.42]],OS_WHITE);
      for(const a of [-0.7,0.7])Rt.cyl(a,1.09,0.08,0.03,0.05,0x1a1a2a,6);osClock(Rt,0,1.95);osShelves(Rt,r,1.2,2.2,0.9,2.0,5,0.14,OS_WOOD,OSF.boxes([OS_WHITE,0xe8dcb8,0xc9d6e0,0xe8c8c0]),{solid:false});}},
  chemist:{floor:'tiles',tiles:[0x2a2a2a,0xe8e2d0],dado:'panel',pw:0x3a2a1c,wall:0xe9e4d2,apron:OS_WHITE,win:()=>OSF.carboys,
    build(S){const {Bk,Lf,Rt,r,U}=S,DW=0x3a2a1c;
      osBack(S,{fill:[OSF.bottles(OS_GLASS),OSF.jars([OS_WHITE,0xe8e2d0,0xd9d2b8]),OSF.bottles(OS_GLASS),OSF.bottles([0x6a3a1c,0x2f4f7a,0x2f5a3a])],base:'drawers',wood:DW,top:0x2a1c12});
      Bk.cyl(-2.9,0.955,1.8,0.07,0.1,OS_WHITE,8,0.11);Bk.tube(-2.9,1.0,1.8,-2.8,1.16,1.86,0.014,0.02,OS_WHITE,5);osCarboy(Bk,-3.8,0.955,1.8,0x3a6ad8);
      osCase(Bk,-2.2,-0.9,0.95,1.6,2.06,0.3);for(let a=-2.05;a<-1.0;a+=0.17)for(const o of [1.72,1.94])Bk.box(a,0.955,o,0.11,0.04+r()*0.04,0.08,pick(U.goods,r));
      osShelves(Lf,r,-2.3,1.1,0.1,2.3,6,0.26,DW,[OSF.jars([OS_WHITE,0xe8e2d0]),OSF.bottles(OS_GLASS)]);
      osBench(Rt,0.9,2.3,0.42,DW);osShelves(Rt,r,-1.9,0.4,0.95,2.3,4,0.24,DW,OSF.boxes(U.goods));osCupboard(Rt,-1.9,0.4,0.92,0.4,DW);osPicture(Rt,1.6,1.4,0.6,0.75,r);}},
  sweets:{floor:'boards',fcol:0x9a7450,dado:'panel',pw:0xf0e2e2,wall:0xf6e6e2,win:()=>OSF.jars(OS_CANDY),
    build(S){const {Bk,Lf,Rt,Rm,r}=S,jars=OSF.jars(OS_CANDY);osBack(S,{fill:jars,rows:5,wood:0xf2ece0,top:OS_OAK});
      for(let a=-3.9;a<-2.9;a+=0.24){Bk.cyl(a,0.955,1.85,0.07,0.2,pick(OS_CANDY,r),8);Bk.cyl(a,1.155,1.85,0.055,0.03,OS_BRASS,8);}
      osCase(Bk,-2.5,-1.1,0.95,1.6,2.06,0.26);for(let a=-2.38;a<-1.2;a+=0.13)for(const o of [1.7,1.83,1.96])Bk.box(a,0.955,o,0.08,0.03,0.08,pick([0x3a2418,0x5a3a22,0x2a1a12,0xe8dcc0],r));
      osShelves(Lf,r,-2.3,1.1,0.5,2.3,5,0.26,0xf2ece0,[jars,OSF.boxes([0x7a1f24,0x1f3552,0xe86aa0,0xe8c830,0x4d7a4a])]);
      osTable(Rt,0.3,0.55,1.8,0.8,OS_WOOD);for(let a=-0.4;a<1.1;a+=0.3)for(const o of [0.35,0.72]){const c=pick(OS_CANDY,r);Rt.box(a,0.72,o,0.24,0.05,0.18,c);Rt.box(a,0.77,o,0.03,0.006,0.18,OS_WHITE);}
      // a stand of lollipops
      Rm.cyl(2.2,0,1.6,0.2,0.04,OS_WOOD,8);Rm.cyl(2.2,0.04,1.6,0.03,1.15,OS_WOOD,6);for(let i=0;i<14;i++){const t=i*0.9,y=0.75+(i%5)*0.1;Rm.tube(2.2,y,1.6,2.2+Math.cos(t)*0.2,y+0.14,1.6+Math.sin(t)*0.2,0.006,0.006,OS_WHITE,4);
        Rm.blob(2.2+Math.cos(t)*0.22,y+0.11,1.6+Math.sin(t)*0.22,0.08,0.08,0.08,pick(OS_CANDY,r),{seg:6,rings:3});}
      Rm.solid(2.2,1.6,0.4,0.4,1.3);osBoard(Rt,1.9,1.3,0.9,0.75,['TOFFEE','FUDGE','HUMBUGS']);}},
  iron:{floor:'boards',fcol:0x7a5c3c,dado:'panel',pw:0x5a4630,wall:0xe2d8c0,apron:0x6a5a48,win:S=>OSF.tins(S.U.goods),
    build(S){const {Bk,Lf,Rt,Rm,r,U,H}=S,pal=U.goods;
      osBack(S,{fill:[OSF.tins([0xb5412f,0x2f6d8a,0xd9b44a,0x4d7a4a,0xe8e2d0]),OSF.boxes(pal),OSF.tins(pal),OSF.boxes(pal)],base:'drawers'});
      Bk.tube(-3.9,1.03,1.8,-3.4,1.03,1.8,0.08,0.08,0xb08a5a,8,{bot:true});Bk.blob(-2.9,0.955,1.8,0.14,0.13,0.14,0xc9b98a,{seg:6,rings:4});
      osTools(Lf,-2.4,1.1,r);
      osShelves(Rt,r,-1.9,0.3,0.1,2.3,5,0.3,OS_WOOD,[OSF.boxes(pal),OSF.tins([0xb5412f,0x2f6d8a,0xd9b44a,0xe8e2d0])]);
      // buckets, a barrel of brooms, a coil of rope, the stove
      for(const [a,o,n] of [[0.9,0.4,3],[1.4,0.45,2]])for(let i=0;i<n;i++)Rt.cyl(a,i*0.09,o,0.13,0.28,0x8f979c,8,0.17,{top:false,twoSided:true});
      Rt.solid(1.15,0.42,0.9,0.4,0.5);osBarrel(Rt,2.1,0.42);for(let i=0;i<4;i++){const t=i*1.6;Rt.tube(2.1+Math.cos(t)*0.08,0.7,0.42+Math.sin(t)*0.08,2.1+Math.cos(t)*0.16,1.75,0.42+Math.sin(t)*0.16,0.014,0.014,0xc9a877,4);
        Rt.box(2.1+Math.cos(t)*0.17,1.75,0.42+Math.sin(t)*0.17,0.12,0.2,0.12,0xc9a860);}
      for(let i=0;i<4;i++)Rm.cyl(-2.6,i*0.05,0.6,0.26-(i&1)*0.01,0.05,0xc9b98a,10);Rm.solid(-2.6,0.6,0.5,0.5,0.3);
      osStove(S,-0.9,0.3);osHang(Rm,-3.6,1.6,H-0.19,-1.55,r,'pots');osHang(Rt,0.6,2.5,H-0.19,0.5,r,'lantern');}},
  books:{floor:'boards',fcol:0x6f5236,dado:'panel',pw:OS_OAK,wall:0xe2d8c0,win:()=>OSF.books,
    build(S){const {Bk,Lf,Rt,Rm,r}=S;osSmall(S,{fill:OSF.books,wood:OS_OAK});
      osShelves(Bk,r,-3.1,1.2,0.1,2.5,7,0.28,OS_OAK,OSF.books);osShelves(Lf,r,-2.45,2.3,0.1,2.5,7,0.28,OS_OAK,OSF.books);osShelves(Rt,r,-0.9,2.45,0.1,2.5,7,0.28,OS_OAK,OSF.books);osLadder(Bk,-1.6,2.45);
      // a table of books in piles, an armchair by a lamp, a globe
      osTable(Rm,-1.2,0.5,1.8,0.9,OS_OAK);for(let x=-1.95;x<-0.45;x+=0.27)for(const z of [0.25,0.52,0.78])for(let i=0,n=1+Math.floor(r()*5);i<n;i++)Rm.box(x+r()*0.03,0.72+i*0.035,z,0.17,0.032,0.23,pick(OS_BOOKS,r));
      const fab=pick([0x7a1f24,0x2f5a3c,0x1f3552],r);Rm.box(1.5,0,1.0,0.8,0.42,0.8,fab,0.9);Rm.box(1.5,0.42,0.68,0.8,0.55,0.16,shade(fab,0.85));for(const s of [-1,1])Rm.box(1.5+s*0.34,0.42,1.0,0.14,0.2,0.8,shade(fab,0.9));
      Rm.cyl(2.25,0,0.75,0.15,0.03,OS_BRASS,8);Rm.cyl(2.25,0.03,0.75,0.015,1.45,OS_BRASS,5);Rm.cyl(2.25,1.4,0.75,0.2,0.2,0xd9c9a0,10,0.1,{twoSided:true});Rm.orb(2.25,1.38,0.75,0.1,0.12,0.1,0xffe7b0);
      Bk.cyl(S.hw-2.6,0.955,1.6,0.08,0.02,OS_OAK,8);Bk.cyl(S.hw-2.6,0.975,1.6,0.012,0.1,OS_BRASS,5);Bk.blob(S.hw-2.6,1.06,1.6,0.26,0.26,0.26,0x4a7a9a,{seg:9,rings:6});Bk.blob(S.hw-2.56,1.1,1.66,0.14,0.14,0.14,0x6a8a4a,{seg:6,rings:4,lump:0.2});
      Rm.cyl(-3.4,0,-2.3,0.17,0.5,0x6a4a2a,8,0.2,{top:false,twoSided:true});for(let i=0;i<5;i++)Rm.cyl(-3.4+(r()-0.5)*0.18,0.05,-2.3+(r()-0.5)*0.18,0.025,0.8+r()*0.2,0xe8dcb8,5);}},
  florist:{floor:'flags',dado:'panel',pw:0x6a8a6a,wall:0xeef0e2,apron:0x4f6a4a,win:()=>OSF.buckets(OS_BLOOMS),
    build(S){const {Bk,Lf,Rt,Rm,r,H}=S,bk=OSF.buckets(OS_BLOOMS);osSmall(S,{fill:OSF.pots});
      osStand(Bk,-3.0,1.1,r,bk);osStand(Lf,-2.45,1.9,r,bk);osShelves(Rt,r,-0.9,2.45,0.3,2.2,4,0.32,OS_PINE,OSF.pots);
      // a work table with paper and ribbon, baskets hanging from the beams, a tub of tall grasses
      osTable(Rm,-0.4,0.3,1.5,0.8,OS_PINE);Rm.tube(-0.9,0.78,0.3,-0.3,0.78,0.3,0.06,0.06,0xc9a877,8,{bot:true});for(let i=0;i<4;i++)Rm.cyl(0.05+i*0.09,0.72,0.1,0.035,0.05,pick(OS_BLOOMS,r),7);
      for(const [x,z] of [[-2.2,-0.7],[0.6,-0.7],[-2.2,1.5],[2.4,1.5]]){Rm.box(x,H-0.62,z,0.01,0.45,0.01,OS_IRON);Rm.blob(x,H-0.95,z,0.42,0.36,0.42,pick(GREENS,r),{seg:8,rings:5,lump:0.18});
        for(let i=0;i<7;i++){const t=i*0.9;Rm.blob(x+Math.cos(t)*0.16,H-0.74+Math.sin(t*2)*0.06,z+Math.sin(t)*0.16,0.09,0.08,0.09,pick(OS_BLOOMS,r),{seg:5,rings:3});}}
      Rm.cyl(1.9,0,-0.6,0.22,0.4,OS_TERRA,9,0.27);Rm.blob(1.9,0.35,-0.6,0.6,1.0,0.6,pick(GREENS,r),{seg:8,rings:5,lump:0.2});Rm.solid(1.9,-0.6,0.5,0.5,1.2);}},
  fish:{floor:'tiles',tiles:[0x3a5f86,0xdde3e4],dado:'tile',band:0x2f5a8a,wall:0xf0f2f0,apron:OS_WHITE,win:()=>OSF.fish,
    build(S){const {Bk,Lf,Rt,r,hw}=S,c1=hw-2.05;osBack(S,{shelves:false,top:OS_MARBLE,wood:0xe8e8e4,scales:false});
      // the slab: marble sloping toward you, ice and the catch on it
      Bk.slope([[-hw+0.1,1.2,1.5],[c1-1.0,1.2,1.5],[c1-1.0,0.97,2.18],[-hw+0.1,0.97,2.18]],OS_MARBLE);Bk.front(-hw+0.1,c1-1.0,0.95,0.97,2.181,OS_MARBLE);osIce(Bk,-hw+0.2,c1-1.1,1.2,0.97,1.52,2.16,r);
      osName(S,Bk,-hw+0.05,hw-1.25,2.42);osBoard(Bk,-2.6,1.25,1.5,1.0,['COD','PLAICE','HERRING','CRAB','KIPPERS']);
      osShelves(Bk,r,-0.9,2.9,1.3,2.2,2,0.24,0xe8e8e4,OSF.jars([0xc9d3a0,0xe8dcc0,0xb5a070]),{solid:false});Bk.box(1.0,0,0.36,3.8,0.86,0.6,0xe8e8e4,true);Bk.box(1.0,0.86,0.36,3.9,0.04,0.66,OS_MARBLE);
      Bk.box(-0.2,0.9,0.36,0.6,0.04,0.4,OS_PINE);Bk.box(0.6,0.9,0.36,0.5,0.14,0.36,0xe8e8e4);
      osBarrel(Lf,-1.9,0.42,1,0x6a5a48);Lf.cyl(-1.9,0.7,0.42,0.2,0.03,0x9fb6c4,9);for(const a of [-1.0,-0.3,0.5]){osCrate(Lf,a,0,0.42,0.6,0.42,r,[0xf2f6f8,0xdfe8ee],0.26);Lf.solid(a,0.42,0.6,0.42,0.35);}
      osBench(Rt,0.2,1.8,0.42,OS_PINE);Rt.box(-1.2,0,0.3,1.0,0.85,0.56,0xe8e8e4,true);Rt.box(-1.2,0.85,0.3,1.06,0.04,0.6,OS_MARBLE);osScales(Rt,-1.2,0.89,0.3);}},
  dairy:{floor:'tiles',tiles:[0x3a3a3a,0xeeeae0],dado:'tile',band:0x4a7a9a,wall:0xf2f2ec,apron:OS_WHITE,win:()=>OSF.cheeses,
    build(S){const {Bk,Lf,Rt,r,U}=S;
      osBack(S,{fill:[OSF.cheeses,OSF.jars([OS_WHITE,0xf3e7c0]),OSF.cheeses,OSF.boxes(U.goods)],top:OS_MARBLE,wood:0xdfe4e0});
      Bk.cyl(-3.6,0.955,1.82,0.2,0.12,0xe8c860,10);Bk.cyl(-2.9,0.955,1.82,0.15,0.1,0xb5412f,10);Bk.box(-2.2,0.955,1.8,0.2,0.07,0.12,0xf0e0a0);
      Bk.cyl(-1.3,0.955,1.82,0.14,0.1,0xa9844f,9,0.17,{top:false});for(let i=0;i<9;i++)Bk.blob(-1.3+(r()-0.5)*0.2,1.02+r()*0.03,1.82+(r()-0.5)*0.2,0.055,0.07,0.055,pick([0xf2ead8,0xd9b48a,0xe8d8c0],r),{seg:5,rings:3});
      // churns
      for(const a of [-1.9,-1.3,-0.7]){Lf.cyl(a,0,0.42,0.2,0.55,OS_STEEL,10);Lf.cyl(a,0.55,0.42,0.2,0.15,OS_STEEL,10,0.13);Lf.cyl(a,0.7,0.42,0.13,0.1,OS_STEEL,10);Lf.cyl(a,0.8,0.42,0.15,0.03,0x858d93,10);Lf.solid(a,0.42,0.42,0.42,0.85);}
      osShelves(Lf,r,0,1.1,0.95,2.1,3,0.24,0xdfe4e0,OSF.bottles([OS_WHITE,0xf3ecd8]));
      osBoard(Rt,-0.9,1.25,1.3,0.95,['MILK','BUTTER','EGGS','CHEESE']);osTable(Rt,1.2,0.5,1.5,0.7,0xdfe4e0,OS_MARBLE,0.85);for(const a of [0.75,1.2,1.65])Rt.cyl(a,0.85,0.5,0.15,0.1,pick([0xe8c860,0xf0e0a0,0xd9a030],r),10);}},
  draper:{floor:'boards',dado:'panel',pw:0x5a3a22,wall:0xe9e0cc,win:()=>OSF.bolts(OS_CLOTH),
    build(S){const {Bk,Lf,Rt,Rm,r}=S,DW=0x5a3a22;osSmall(S,{fill:OSF.hats(OS_CLOTH),wood:DW});
      osShelves(Lf,r,-2.45,2.3,0.4,2.4,6,0.34,DW,OSF.bolts(OS_CLOTH));osDrawers(Bk,-3.1,1.2,0,0.9,10,4,0.42,DW);osShelves(Bk,r,-3.1,1.2,0.93,2.3,4,0.28,DW,[OSF.boxes([OS_WHITE,0xe8dcb8,0xd9c9a0]),OSF.bolts(OS_CLOTH)]);
      // the cutting table: a length of cloth run out over it, a bolt, a brass yard
      const c=pick(OS_CLOTH,r);osTable(Rm,-1.4,0.4,2.4,0.9,DW,shade(DW,1.2),0.86);Rm.box(-1.1,0.86,0.4,1.3,0.012,0.7,c);Rm.box(-0.45,0.3,0.4,0.012,0.57,0.7,c);Rm.tube(-2.35,0.92,0.1,-2.35,0.92,0.7,0.06,0.06,c,8,{bot:true});
      Rm.box(-1.4,0.861,0.82,2.2,0.008,0.03,OS_BRASS);osForm(Rm,1.3,1.6,pick(OS_CLOTH,r),true);osForm(Rm,2.2,0.9,pick(OS_CLOTH,r));
      // spools of ribbon, a long mirror
      Rt.box(0.2,1.0,0.02,1.6,1.1,0.04,DW);for(let j=0;j<3;j++)for(let a=-0.45;a<0.9;a+=0.17)Rt.tube(a,1.2+j*0.33,0.04,a,1.2+j*0.33,0.1,0.06,0.06,pick(OS_CLOTH.concat(OS_BLOOMS),r),8);
      Rt.box(1.8,0.15,0.06,0.62,1.75,0.05,DW);Rt.front(1.54,2.06,0.2,1.85,0.086,0xb9c6cc);}},
  cobbler:{floor:'boards',fcol:0x6f5236,dado:'panel',pw:0x4a3320,wall:0xe2d8c0,apron:0x5a4630,win:S=>OSF.shoes(S.U.goods),
    build(S){const {Bk,Lf,Rt,Rm,r,U}=S,sh=OSF.shoes(U.goods);osSmall(S,{fill:sh});
      osShelves(Lf,r,-2.45,2.3,0.3,2.3,6,0.3,OS_WOOD,sh);
      // the bench: a last, a boot on the go, hammer and tins; boots hanging over it
      Bk.box(-1.0,0,0.36,3.6,0.84,0.62,OS_WOOD,true);Bk.box(-1.0,0.84,0.36,3.7,0.05,0.68,OS_PINE);Bk.cyl(-1.9,0.89,0.36,0.09,0.03,OS_IRON,8);Bk.cyl(-1.9,0.92,0.36,0.025,0.2,OS_IRON,6);Bk.blob(-1.9,1.1,0.36,0.09,0.07,0.24,OS_IRON,{seg:6,rings:4});
      Bk.box(-1.2,0.89,0.36,0.09,0.2,0.26,0x5a3a22);Bk.box(-0.6,0.89,0.4,0.28,0.03,0.03,OS_PINE);Bk.box(-0.47,0.89,0.4,0.05,0.05,0.1,OS_IRON);for(let a=-0.1;a<0.7;a+=0.18)Bk.cyl(a,0.89,0.3,0.05,0.06,pick([0x24272c,0x5a3a22,0xb5412f],r),7);
      osHang(Bk,-2.8,0.8,2.2,0.3,r,'boots');osLamp(S,-1.0,-S.hd+0.6,1.15,OS_BRASS);
      osShelves(Rt,r,-0.9,0.9,0.1,2.2,7,0.3,OS_WOOD,OSF.boxes([OS_WHITE,0xe8dcb8,0xc9a877,0x8a3a2a]));osBench(Rt,1.2,2.4,0.42,OS_OAK);
      Rm.box(2.9,0,1.8,0.3,0.25,0.4,OS_OAK,0.4);Rm.slope([[2.75,0.36,1.6],[3.05,0.36,1.6],[3.05,0.26,2.0],[2.75,0.26,2.0]],OS_OAK);Rm.top(0.6,2.6,0.6,2.2,0.004,pick([0x7a2a2a,0x2f4f5a,0x6a2a3a],r));
      osTable(Rm,-1.5,0.6,1.7,0.8,OS_WOOD);sh(Rm,-2.3,-0.7,0.72,0.42,0.3,r);sh(Rm,-2.3,-0.7,0.72,0.8,0.3,r);
      for(const [x,z,n] of [[-0.2,-0.9,3],[0.25,-0.8,2],[-0.1,-0.45,1]])for(let i=0;i<n;i++)Rm.box(x,i*0.13,z,0.36,0.125,0.22,pick([OS_WHITE,0xe8dcb8,0xc9a877],r),i?false:n*0.13);}},
  wool:{floor:'boards',dado:'panel',pw:0xd9d2c0,wall:0xf0e8da,win:()=>OSF.hats(OS_CLOTH),
    build(S){const {Bk,Lf,Rt,Rm,r}=S,pal=OS_CLOTH.concat(OS_CANDY),w=OSF.wool(pal);osSmall(S,{fill:OSF.hats(OS_CLOTH),wood:OS_PINE});
      osShelves(Lf,r,-2.45,2.3,0.3,2.4,6,0.3,OS_PINE,w);osShelves(Bk,r,-3.1,1.2,0.3,2.3,5,0.3,OS_PINE,[w,OSF.bolts(pal)]);
      // baskets of wool, knitwear on forms, a table of folded things, a chair to sit and knit
      for(const [x,z] of [[-1.6,1.2],[-0.8,0.4],[-2.3,0.2]]){const c=pick(pal,r);Rm.cyl(x,0,z,0.2,0.26,0xa9844f,9,0.27,{top:false,twoSided:true});
        for(let i=0;i<7;i++){const t=i*0.9;Rm.blob(x+Math.cos(t)*0.11*(i?1:0),0.14+(i%3)*0.06,z+Math.sin(t)*0.11*(i?1:0),0.14,0.12,0.14,shade(c,0.88+r()*0.24),{seg:6,rings:3});}Rm.solid(x,z,0.4,0.4,0.4);}
      osForm(Rt,1.9,0.5,pick(pal,r));osForm(Rt,1.2,0.6,pick(pal,r));osTable(Rt,-0.2,0.55,1.5,0.8,OS_PINE);for(let a=-0.75;a<0.5;a+=0.36)for(const o of [0.35,0.72])for(let i=0,n=1+Math.floor(r()*3);i<n;i++)Rt.box(a,0.72+i*0.06,o,0.3,0.055,0.26,pick(pal,r));
      osChair(Rm,0.9,1.5,0,-1);}},
  teas:{size:[11,8,2.9],floor:'boards',fcol:0x9a7450,dado:'panel',pw:0xcfd8c2,wall:0xf3e8dc,lampCol:0xd9c9a0,win:()=>OSF.pots,
    build(S){const {Bk,Lf,Rt,Rm,r,hw,hd,H,T}=S,cloth=pick([OS_WHITE,0xf2e6e6,0xe6eef2,0xf2f0d8],r),wall=T.wall;
      // the counter and the dresser behind it; the hearth
      osCupboard(Bk,0.9,hw-1.3,0.9,0.42,OS_WOOD);osShelves(Bk,r,0.9,hw-1.3,0.93,2.4,4,0.26,OS_WOOD,OSF.china([0x2f6d8a,0xb5412f,0x4d7a4a,0xd9b44a]));osName(S,Bk,0.9,hw-1.3,2.42);
      osCounter(Bk,1.0,hw-1.9,1.45,2.05,0.95,OS_WOOD,OS_OAK);osTill(Bk,hw-2.4,0.95,1.75);osUrn(Bk,1.4,0.95,1.75);for(const a of [2.0,2.55])osCake(Bk,a,0.95,1.78,r);
      osDoor(Bk,hw-0.62,0x8a6a48);osWho(S,2.2,-hd+0.95,0,{shirt:OS_WHITE,pants:0x24272c});osWho(S,0.3,-hd+2.6,0,{shirt:0x24272c,pants:0x24272c});
      osFire(Bk,-2.6,H,wall);osPicture(Bk,-2.6,1.5,0.9,0.65,r);for(const a of [-4.4,-0.8])osPicture(Bk,a,1.35,0.6,0.75,r);
      // tables with cloths, tea laid, chairs round them; a few people at their tea
      const tabs=[[-3.9,-0.9],[-1.5,-0.4],[-3.9,1.5],[-1.5,1.7],[1.5,1.2],[3.9,1.3],[3.8,-0.6]];
      tabs.forEach(([x,z],i)=>{osRound(Rm,x,z,cloth);osTea(Rm,x,z,0.735,r);for(const [dx,dz] of i%3===1?[[-1,0],[1,0],[0,-1]]:[[-1,0],[1,0]])osChair(Rm,x+dx*0.72,z+dz*0.72,dx,dz);});
      osWho(S,tabs[0][0]-0.72,tabs[0][1],1,{sit:0.455});osWho(S,tabs[0][0]+0.72,tabs[0][1],3,{sit:0.455});osWho(S,tabs[4][0]+0.72,tabs[4][1],3,{sit:0.455});osWho(S,tabs[3][0]-0.72,tabs[3][1],1,{sit:0.455});
      for(const a of [-2.0,0.3])osPicture(Lf,a,1.35,0.8,0.6,r);osClock(Rt,-0.4,1.9);osPicture(Rt,1.4,1.35,0.8,0.6,r);
      // a coat stand by the door
      Rm.cyl(1.2,0,hd-0.8,0.2,0.03,OS_OAK,8);Rm.cyl(1.2,0.03,hd-0.8,0.025,1.75,OS_OAK,6);for(let i=0;i<4;i++){const t=i*1.57+0.5;Rm.tube(1.2,1.6,hd-0.8,1.2+Math.cos(t)*0.16,1.74,hd-0.8+Math.sin(t)*0.16,0.012,0.012,OS_OAK,4);}
      Rm.box(1.36,0.9,hd-0.8,0.14,0.75,0.3,pick(OS_CLOTH,r));Rm.solid(1.2,hd-0.8,0.4,0.4,1.8);},
    lamps:[[-3.7,-0.6],[0,-0.6],[3.6,-0.4],[-3.7,1.7],[0,1.9],[3.6,1.6]]},
  pub:{size:[12,9,2.75],floor:'flags',dado:'panel',pw:OS_OAK,wall:0xdccfae,ceil:0xe6dcc0,beams:1.1,summer:true,bed:false,lampCol:0x7a5a2a,drop:0.6,
    build(S){const {K,E,Bk,Lf,Rt,Rm,r,hw,hd,H,T}=S,b0=-0.2,b1=hw-1.4,TOP=0x2e1f14,BOT=[0x2f5a3a,0x6a3a1c,0x1f3a2a,0xb5812f,0x7a1f1f];
      // the bar: its front and the end that returns to the wall, a brass foot rail, the pumps, glasses
      osCounter(Bk,b0,b1,1.7,2.35,1.08,OS_OAK,TOP);Bk.box(b0+0.325,0,0.85,0.65,1.03,1.7,OS_OAK,true);Bk.box(b0+0.325,1.03,0.85,0.73,0.05,1.78,TOP);
      Bk.tube(b0,0.16,2.5,b1,0.16,2.5,0.02,0.02,OS_BRASS,6,{bot:true});for(let a=b0+0.1;a<b1;a+=1.1)Bk.box(a,0,2.5,0.03,0.16,0.03,OS_BRASS);
      for(const a of [1.3,1.6,1.9,3.1,3.4]){Bk.box(a,1.08,1.95,0.07,0.1,0.07,OS_BRASS);Bk.cyl(a,1.18,1.95,0.02,0.26,pick([OS_CREAM,0x1e2022,0x7a1f1f],r),6);Bk.cyl(a,1.44,1.95,0.026,0.04,OS_BRASS,6);}
      for(let i=0;i<9;i++)Bk.cyl(b0+0.9+r()*(b1-b0-1.6),1.08,2.08+r()*0.2,0.035,0.12,r()<0.6?0xc98a2a:0xd9e2e0,6,0.04);osTill(Bk,b1-0.5,1.08,1.95);
      // behind it: bottles over a cupboard, the name; the landlord
      osCupboard(Bk,0.6,b1+0.25,0.95,0.42,OS_OAK);osShelves(Bk,r,0.6,b1+0.25,0.98,2.26,3,0.26,OS_OAK,OSF.bottles(BOT));osName(S,Bk,0.6,b1+0.25,2.28);osDoor(Bk,hw-0.62,OS_OAK);
      osWho(S,2.3,-hd+1.1,0,{shirt:OS_WHITE,pants:0x24272c});
      for(const a of [0.8,1.9,3.0,4.0])osStool(Bk,a,2.9,0.74);osWho(S,1.9,-hd+2.9,2,{sit:0.74});
      // the hearth between two settles, tables before them; the dartboard
      osFire(Lf,0.3,H,T.wall);osPicture(Lf,0.3,1.5,0.9,0.6,r);osBench(Lf,1.5,3.4,0.5,OS_OAK,1.35);osBench(Lf,-3.0,-0.9,0.5,OS_OAK,1.35);
      for(const a of [2.45,-1.95]){osTable(Lf,a,1.2,1.3,0.6);osStool(Lf,a-0.3,1.9);osStool(Lf,a+0.4,1.9);for(let i=0;i<2;i++)Lf.cyl(a-0.3+i*0.5,0.72,1.2+(r()-0.5)*0.2,0.035,0.12,0xc98a2a,6,0.04);}
      osWho(S,-hw+0.3,-2.2,1,{sit:0.45});osWho(S,-hw+0.3,-2.75,1,{sit:0.45});
      Bk.tube(-3.4,1.73,0.02,-3.4,1.73,0.06,0.23,0.23,0x1a1a1a,14);for(const [R,c,o] of [[0.2,OS_CREAM,0.064],[0.13,0x1a1a1a,0.068],[0.115,OS_CREAM,0.072],[0.03,0xb5231f,0.076]])Bk.tube(-3.4,1.73,o-0.004,-3.4,1.73,o,R,R,c,14);
      osBoard(Bk,-2.5,1.4,0.6,0.7,['301','180']);osPicture(Bk,-1.3,1.45,0.7,0.55,r);
      osBarrel(Bk,-4.9,0.5,1.25);osBarrel(Bk,-4.2,0.5,1.25);
      // window seats along the front with tables, round tables in the middle, a settle on the right
      const Fw=osFrame(K,E,0,hd-OS_LN,2);for(const s of [-1,1]){osBench(Fw,s*3.1-2.0,s*3.1+2.0,0.46,OS_OAK);for(const a of [s*2.2,s*4.0]){osTable(Fw,a,1.05,1.0,0.6);osStool(Fw,a,1.75);}}
      osRound(Rm,-1.6,0.4,null);for(const [dx,dz] of [[-1,0],[1,0],[0,1]])osChair(Rm,-1.6+dx*0.72,0.4+dz*0.72,dx,dz);osRound(Rm,2.0,0.7,null);for(const [dx,dz] of [[-1,0],[0,-1]])osStool(Rm,2.0+dx*0.7,0.7+dz*0.7);
      osBench(Rt,-1.6,1.9,0.5,OS_OAK,1.35);osTable(Rt,0.15,1.2,1.3,0.6);osStool(Rt,0.15,1.9);osPicture(Rt,0.15,1.55,1.0,0.5,r);
      osBarrel(Rm,3.3,2.4,1.25);for(const dx of [-0.6,0.6])osStool(Rm,3.3+dx,2.4,0.6);},
    lamps:[[-3.6,-1.6],[0.4,-1.9],[3.6,-1.9],[-3.6,1.4],[0,1.6],[3.6,1.4]]},
  pie:{size:[10,7.5,2.9],floor:'tiles',tiles:[0x2a2a2a,0xeeeae0],dado:'tile',band:0x2f6a4a,wall:0xf0eee2,apron:OS_WHITE,bed:false,
    build(S){const {K,E,Bk,Lf,Rt,Rm,r,hw,hd}=S,c1=hw-2.05;osBack(S,{shelves:false,top:OS_MARBLE,wood:0xe2e2dc,scales:false});
      // the range, plates over it, the menu; the hot cabinet of pies and the urn on the counter
      Bk.box(-2.9,0,0.38,2.2,0.9,0.7,0x1e2022,true);Bk.box(-2.9,0.9,0.38,2.3,0.03,0.74,0x33363a);Bk.tube(-3.9,0.72,0.76,-1.9,0.72,0.76,0.014,0.014,OS_BRASS,5,{bot:true});for(const a of [-3.5,-2.3]){Bk.front(a-0.4,a+0.4,0.15,0.62,0.734,0x33363a);Bk.lit(a,0.2,0.74,0.4,0.03,0.01,0xff7a22);}
      for(const a of [-3.5,-2.9,-2.3])Bk.cyl(a,0.93,0.38,0.15,0.16,pick([OS_IRON,0xb87333,OS_STEEL],r),9);
      osShelves(Bk,r,-0.9,3.0,1.3,2.2,2,0.26,0xe2e2dc,OSF.china([0x2f6a4a,0x2f6d8a]),{solid:false});Bk.box(1.05,0,0.36,3.9,0.86,0.6,0xe2e2dc,true);Bk.box(1.05,0.86,0.36,4.0,0.04,0.66,OS_MARBLE);
      osName(S,Bk,-hw+0.05,hw-1.25,2.42);osBoard(Bk,-2.9,1.35,1.7,0.95,['PIE AND MASH','EELS','PEAS','TEA']);
      osCase(Bk,-3.4,-1.6,0.95,1.58,2.08,0.5,OS_STEEL);Bk.box(-2.5,1.18,1.83,1.76,0.012,0.46,OS_STEEL);for(const y of [0.955,1.195])for(let a=-3.2;a<-1.7;a+=0.2)for(const o of [1.72,1.94])Bk.cyl(a,y,o,0.075,0.05,pick([0xd9a35c,0xc98a44,0xe6c07a],r),8);
      osUrn(Bk,-0.6,0.95,1.8);for(let i=0;i<5;i++)Bk.cyl(0.1+i*0.11,0.955,1.9,0.04,0.07,OS_WHITE,6,0.045);
      // booths along the left wall: high-backed benches either side of a marble table
      for(const a of [-1.9,0.2]){for(const s of [-1,1]){Lf.box(a+s*0.52,0.4,0.72,0.4,0.05,1.3,OS_OAK);Lf.box(a+s*0.52,0,0.72,0.36,0.4,1.26,shade(OS_OAK,0.85));Lf.box(a+s*0.74,0,0.72,0.05,1.3,1.36,OS_OAK);Lf.solid(a+s*0.56,0.72,0.44,1.36,1.3);}
        Lf.box(a,0.7,0.66,0.6,0.04,1.2,OS_MARBLE);Lf.box(a,0,0.66,0.08,0.7,0.9,OS_IRON,0.74);for(const o of [0.2,0.32])Lf.cyl(a,0.74,o,0.03,0.14,pick([0x7a1f1f,0x6a3a1c,0xd9d6c8],r),6);}
      osWho(S,-hw+0.72,1.9+0.52,2,{sit:0.45});osWho(S,-hw+0.72,1.9-0.52,0,{sit:0.45});
      // a shelf to eat at along the right wall, stools under it, a mirror; window seats at the front
      Rt.box(0.4,1.0,0.2,3.2,0.05,0.4,OS_MARBLE);for(const a of [-1.1,0.4,1.9])Rt.box(a,0.6,0.1,0.05,0.4,0.2,OS_IRON);for(const a of [-0.7,0.1,0.9,1.7])osStool(Rt,a,0.7,0.72);Rt.solid(0.4,0.2,3.2,0.4,1.1,0.9);
      Rt.box(0.4,1.3,0.02,2.2,0.8,0.04,OS_OAK);Rt.front(-0.62,1.42,1.36,2.04,0.041,0xb9c6cc);
      const Fw=osFrame(K,E,0,hd-OS_LN,2);for(const s of [-1,1]){osBench(Fw,s*2.6-1.6,s*2.6+1.6,0.44,OS_OAK);osTable(Fw,s*2.6,1.0,1.1,0.6,OS_IRON,OS_MARBLE);osStool(Fw,s*2.6,1.7);}},
    lamps:[[-2.6,-1.9],[1.6,-1.9],[-2.4,1.0],[2.4,1.0]]}};

// a town's old shop: the room and what's in it by the trade painted over its door
INTERIORS.oldshop=(K,door)=>{const T=OS_SHOPS[door.old.k]||OS_SHOPS.grocer,U=FR_OLD.find(u=>u.k===door.old.k)||FR_OLD[3],[W,D,H]=T.size||[9,7,2.9],E=new GB(),hw=W/2-0.125,hd=D/2-0.125;
  const S={K,E,r:K.r,W,D,H,hw,hd,T,U,paint:door.old.paint,name:door.old.name,
    Rm:osFrame(K,E,0,0,0),Bk:osFrame(K,E,0,-hd,0),Lf:osFrame(K,E,-hw,0,1),Fr:osFrame(K,E,0,hd,2),Rt:osFrame(K,E,hw,0,3)};
  osShell(S,T);T.build(S);
  // (the glowing things are a mesh of their own, added to the room's group)
  const build=K.build;K.build=()=>{const g=build();if(E.i.length)g.add(new THREE.Mesh(E.build(),osGlowMat));return g;};
  return {spawn:[0,D/2-1.5],exit:[0,D/2-0.78]};};

export {OS_N,osGlowMat,osFrame,OSF,osShelves,osCounter,osShell,OS_SHOPS,OS_OAK,OS_WOOD,OS_PINE,OS_BRASS,OS_IRON,
  OS_CREAM,OS_MARBLE,OS_STEEL,OS_WHITE,OS_SACK,OS_STONE,OS_TERRA,OS_PRODUCE,OS_BLOOMS,OS_CLOTH,OS_BOOKS,OS_GLASS,
  OS_CANDY,osDrawers,osCupboard,osCase,osTill,osScales,osSack,osBarrel,osCrate,osTray,osBucket,osCarboy,osIce,osLamp,
  osChair,osStool,osRound,osTable,osBench,osFire,osOven,osPicture,osClock,osBoard,osName,osTools,osHang,osForm,osStove,
  osLadder,osDoor,osCake,osUrn,osTea,osWho,OS_LN,osBack,osSmall,osStand};

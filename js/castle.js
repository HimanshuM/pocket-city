/* ---------- Rivermeet Castle: the castle between the Fleet and the Serpentine ---------- */
import {CH,HALF,NEW_WORLD,OLD_WORLD,hash2,pick,rng,shade} from './util.js';
import {door,lamp,solid,tree} from './world.js';
import {bakePerson} from './cruise.js';
import {RIVER_TOP,riverAt} from './river.js';
import {alongLine,lineStrip,oBox} from './index.js';  // (files loaded later: index.js runs every module in order)
// The grounds are all the land between the two rivers: the Serpentine down column -14 (west), along row -21 (north)
// and along row -14 (south), the Fleet down column -8 (east). The only way in by land is the neck in the north-east,
// between the Serpentine's bend at (-7, -21) and the Fleet's at (-8, -20): the gate wall there faces the street at
// x = -560 (CASTLE: X0..X1, Z0..Z1, the rivers' middles and the gate wall; castleIn(x, z) = the castle's land).
// The streets inside are closed: every street touching a junction in castleNode (roadOpen, hasSignals), and grass
// covers them (pwCover for castleTouch blocks). The inner blocks (castleInner, district 'castle') are castleBlock;
// the river blocks round them are riverCity, which builds nothing on the castle's side, and drawRiver raises the
// outer curtain wall on that side of the embankment (castleRiverWall).
// It's a concentric castle: the outer curtain on the embankments (a wall-walk all round, OH, with towers every 70 m
// of river) and the gate wall with its gatehouse; inside the outer bailey (a hedge maze, a tiltyard, stables and a
// paddock, a smithy, a market, a church, barracks, an archery range, a windmill, gardens with fish ponds, an
// orchard); then the higher inner ward (wall-walk IH, corner towers with turrets, its own gatehouse) round the keep,
// a great hall, a chapel and the palace. You walk up onto both walls by stairs inside them (CASTLE.gaps: where the
// parapet opens onto a flight). The keep has a door into its great hall (INTERIORS.keep, js/interiors.js), and
// stairs from there up onto its roof (door.roof, like an office tower's: player.deck).
// Everything but the river walls is one list in world coordinates (castleSetup -> CASTLE_ITEMS): boxes and roofs
// (drawn by the block their middle is in: long ones are cut at block edges when listed), solids, walkable areas and
// stairs (cut to each block they reach), lamps, trees and the keep's door. castleDraw draws one block's share.
const CASTLE={name:'Rivermeet Castle',X0:-1080,X1:-570,Z0:-1640,Z1:-1080,OH:9.23,IH:12.2,gate:-1600,
  STONE:0xc9bfa8,DARK:0xa89e88,ROOF:0x4d535c,keep:[-840,-1330],gaps:[]};
const castleNode=(nx,nz)=>OLD_WORLD&&nx>=-13&&nx<=-8&&nz>=-20&&nz<=-14;
const castleInner=(cx,cz)=>OLD_WORLD&&cx>=-13&&cx<=-9&&cz>=-20&&cz<=-15;
const castleTouch=(cx,cz)=>OLD_WORLD&&cx>=-14&&cx<=-8&&cz>=-21&&cz<=-14;
// is (x, z) the castle's land (inside the grounds, not in a river, not across the Fleet)?
function castleIn(x,z){const C=CASTLE;if(NEW_WORLD||x<=C.X0||x>=C.X1||z<=C.Z0||z>=C.Z1||(x>-600&&z>-1556-0.6*(x+590)))return false;const v=riverAt(x,z);return !v||v.e>0;}
// from (x, z), step along (dx, dz) until clear of the river by `m` metres: where a river wall's inner face is
function castleFace(x,z,dx,dz,m=4.5){for(let t=0;t<120;t+=0.25){const v=riverAt(x+dx*t,z+dz*t);if(!v||v.e>=m)return [x+dx*t,z+dz*t];}return [x,z];}
// clothes for the castle's people [shirt, pants, hair (0: their own)]: guards in red tabards and steel helmets
const CASTLE_DRESS={guard:[0xb3262a,0x34363a,0x9aa0a8],archer:[0x3f6b3a,0x5a4a35,0x6b5a3a],smith:[0x4a3a2c,0x2e2a26,0]};
const CASTLE_TUNICS=[0x7a5a3a,0x4f6b3a,0x8a3a2a,0x5a4a6a,0xa08a5a,0x3a5a7a];
let CASTLE_ITEMS=null;
function castleSetup(){
  if(CASTLE_ITEMS)return CASTLE_ITEMS;const I=[],C=CASTLE,S=C.STONE,D=C.DARK,OH=C.OH,IH=C.IH;
  // cut [a0, a1] at block edges
  const cuts=(a0,a1)=>{const o=[];let a=a0;for(let b=Math.floor(a0/CH+1)*CH;b<a1;b+=CH){o.push([a,b]);a=b;}o.push([a,a1]);return o;};
  // a box (bottom y), cut at block edges along its long side; wall: a facade style (drawn on the building mesh)
  const box=(x,y,z,sx,sy,sz,col,wall)=>{if(sx>=sz)for(const [a,b] of cuts(x-sx/2,x+sx/2))I.push({x:(a+b)/2,y,z,sx:b-a,sy,sz,col,wall});
    else for(const [a,b] of cuts(z-sz/2,z+sz/2))I.push({x,y,z:(a+b)/2,sx,sy,sz:b-a,col,wall});};
  const sol=(x0,z0,x1,z1,top,bot=0)=>I.push({sol:[x0,z0,x1,z1,top,bot]});
  const solid=(x,y,z,sx,sy,sz,col,wall,bot)=>{box(x,y,z,sx,sy,sz,col,wall);sol(x-sx/2,z-sz/2,x+sx/2,z+sz/2,y+sy,bot===undefined?0:bot);};
  const walk=(x0,z0,x1,z1,y)=>I.push({ra:{x0,z0,x1,z1,y}});
  const roof=(x,y,z,sx,sy,sz,col,al)=>I.push({roof:1,x,y,z,sx,sy,sz,col,al});
  const lampAt=(x,z)=>I.push({lamp:1,x,z}),treeAt=(x,z,s=1)=>I.push({tree:1,x,z,s});
  // a still person (feet at y, facing along fx/fz): kind picks the clothes (CASTLE_DRESS), guards hold a spear
  const man=(x,y,z,fx,fz,kind,pose='stand')=>I.push({man:kind,x,y,z,fx,fz,pose});
  const ground=(x0,z0,x1,z1,col,h=0.05)=>box((x0+x1)/2,0.2,(z0+z1)/2,x1-x0,h,z1-z0,col);
  // stairs along x or z: across c0..c1, rising from b (y0) to t (y1); solid steps, a walkable slope
  const stairs=(ax,c0,c1,b,t,y0,y1,col=D,land=0)=>{const n=Math.max(2,Math.round((y1-y0)/0.19)),cm=(c0+c1)/2,cw=Math.abs(c1-c0);
    if(land){const e=t+Math.sign(t-b)*land,lo=Math.min(t,e),hi=Math.max(t,e),q0=Math.min(c0,c1),q1=Math.max(c0,c1);  // (a landing at the top)
      if(ax==='x'){box((lo+hi)/2,0.2,cm,hi-lo,y1-0.2,cw,col);sol(lo,q0,hi,q1,y1-0.4);walk(lo,q0,hi,q1,y1);}
      else{box(cm,0.2,(lo+hi)/2,cw,y1-0.2,hi-lo,col);sol(q0,lo,q1,hi,y1-0.4);walk(q0,lo,q1,hi,y1);}}
    for(let i=0;i<n;i++){const p0=b+(t-b)*i/n,p1=b+(t-b)*(i+1)/n,m=(p0+p1)/2,l=Math.abs(p1-p0),h=(y1-y0)*(i+1)/n;
      I.push(ax==='x'?{x:m,y:y0,z:cm,sx:l,sy:h,sz:cw,col:i&1?col:shade(col,0.94)}:{x:cm,y:y0,z:m,sx:cw,sy:h,sz:l,col:i&1?col:shade(col,0.94)});}
    I.push({ra:ax==='x'?{x0:Math.min(b,t),x1:Math.max(b,t),z0:Math.min(c0,c1),z1:Math.max(c0,c1),ax,b,t,y0,y1,n}:{x0:Math.min(c0,c1),x1:Math.max(c0,c1),z0:Math.min(b,t),z1:Math.max(b,t),ax,b,t,y0,y1,n}});};
  // battlements along an edge from a0 to a1 (along x at z = c, or along z at x = c), on top of a wall at y
  const merlons=(ax,a0,a1,c,y,th=0.8)=>{for(let t=a0+0.6;t<a1-0.5;t+=2.2)I.push(ax==='x'?{x:t,y,z:c,sx:1.1,sy:1.1,sz:th,col:D}:{x:c,y,z:t,sx:th,sy:1.1,sz:1.1,col:D});
    ax==='x'?sol(a0,c-th/2,a1,c+th/2,y+1.1,y-0.6):sol(c-th/2,a0,c+th/2,a1,y+1.1,y-0.6);};
  // a low wall on the inner side of a wall-walk, with openings (along ranges) where stairs arrive
  const parapet=(ax,a0,a1,c,y,open=[])=>{let a=a0;for(const [g0,g1] of open.concat([[a1,a1]]).sort((p,q)=>p[0]-q[0])){const e=Math.min(g0,a1);
    if(e-a>0.2){ax==='x'?solid((a+e)/2,y,c,e-a,1.0,0.4,D,undefined,y-0.6):solid(c,y,(a+e)/2,0.4,1.0,e-a,D,undefined,y-0.6);}a=Math.max(a,g1);}};
  // a straight wall with a wall-walk on top at H: along x (at z = c) or along z (at x = c), T thick; out: which way
  // (+1/-1 across) is outside (battlements there, the parapet inside); gates: passages through it (along ranges),
  // with an arch over each from 7 m up; open: openings in the parapet for stairs
  const wallRun=(ax,a0,a1,c,T,H,out,gates=[],open=[])=>{let a=a0;
    for(const [g0,g1] of gates.concat([[a1,a1]])){if(g0-a>0.1){ax==='x'?box((a+g0)/2,0.2,c,g0-a,H-0.2,T,S,'ashlar'):box(c,0.2,(a+g0)/2,T,H-0.2,g0-a,S,'ashlar');
        ax==='x'?sol(a,c-T/2,g0,c+T/2,H-0.4):sol(c-T/2,a,c+T/2,g0,H-0.4);}  // (solid to just under the walk, so you step onto it from the stairs)
      if(g0<a1)ax==='x'?solid((g0+g1)/2,7.2,c,g1-g0,H-7.2,T,S,'ashlar',7.2):solid(c,7.2,(g0+g1)/2,T,H-7.2,g1-g0,S,'ashlar',7.2);a=g1;}
    for(const g of gates)ax==='x'?ground(g[0],c-T/2,g[1],c+T/2,0x9a8f78):ground(c-T/2,g[0],c+T/2,g[1],0x9a8f78);
    ax==='x'?walk(a0,c-T/2,a1,c+T/2,H):walk(c-T/2,a0,c+T/2,a1,H);
    merlons(ax,a0,a1,c+out*(T/2-0.4),H);parapet(ax,a0,a1,c-out*(T/2-0.2),H,open);};
  // a tower with a walkable top at H: battlements round its edge, open in the middle of the sides in `open`
  // ('x': the two sides facing along x, 'z': along z) where wall-walks come in; turret: a taller middle you walk round
  const tower=(x,z,w,H,open='',turret=0)=>{box(x,0.2,z,w,H-0.2,w,S,'stone');sol(x-w/2,z-w/2,x+w/2,z+w/2,H-0.4);walk(x-w/2,z-w/2,x+w/2,z+w/2,H);
    for(const s of [-1,1])for(const ax of ['x','z']){const along=ax==='x'?'z':'x',c=ax==='x'?x+s*(w/2-0.4):z+s*(w/2-0.4),m=ax==='x'?z:x;  // (ax: the side facing along ax)
      if(open.includes(ax)){merlons(along,m-w/2,m-3,c,H);merlons(along,m+3,m+w/2,c,H);}else merlons(along,m-w/2,m+w/2,c,H);}
    if(turret){const t=w*0.42;solid(x,H,z,t,turret,t,S,'stone',H-0.1);box(x,H+turret,z,t+0.5,0.4,t+0.5,D);
      for(const s of [-1,1]){merlons('x',x-t/2,x+t/2,z+s*t/2,H+turret+0.4,0.6);merlons('z',z-t/2,z+t/2,x+s*t/2,H+turret+0.4,0.6);}
      box(x,H+turret+0.4,z,0.25,7,0.25,0x3e444c);box(x+1.6,H+turret+5,z,3,1.8,0.1,0xb3262a);}};

  /* the outer gate: the gate wall across the neck, facing the street at x = -560, with a gatehouse */
  const GX=-572.25,OT=4.5;
  // from the gate, out to where each river's curtain starts (1 m into it, so they join)
  const edge=s=>{let z=C.gate;for(;Math.abs(z-C.gate)<120;z+=s*0.25){const v=riverAt(GX,z);if(v&&v.e<1)break;}return z;};
  const zs=edge(-1),zf=edge(1);C.gateWall=[zs,zf];
  wallRun('z',zs,C.gate-12,GX,OT,OH,1);wallRun('z',C.gate+12,zf,GX,OT,OH,1);
  for(const s of [-1,1])tower(GX-2,C.gate+s*12,12,14.2,'',6);
  solid(GX-2,7.2,C.gate,12,7,12,S,'ashlar',7.2);walk(GX-8,C.gate-6,GX+4,C.gate+6,14.2);merlons('z',C.gate-6,C.gate+6,GX+3.6,14.2);
  ground(GX-8,C.gate-6,GX+4,C.gate+6,0x9a8f78);box(GX+3.6,6.2,C.gate,0.4,1,12,0x3a3328);for(let z=C.gate-5.3;z<C.gate+6;z+=1.4)box(GX+3.6,6.2,z,0.25,1.8,0.2,0x3a3328);
  for(const s of [-1,1])box(GX+4.4,8,C.gate+s*4,0.1,5,2.2,0xb3262a);
  /* the outer wall's stairs: one flight up the inside of each side (the walls themselves: castleRiverWall) */
  {const [xw]=castleFace(-1080,-1380,1,0),[,zn]=castleFace(-1000,-1640,0,1),[,zs2]=castleFace(-700,-1080,0,-1),[xe]=castleFace(-600,-1250,-1,0);
    stairs('z',xw,xw+3,-1356,-1380,0.2,OH,D,4);C.gaps.push([xw-1.5,-1382]);
    stairs('x',zn,zn+3,-976,-1000,0.2,OH,D,4);C.gaps.push([-1002,zn-1.5]);
    stairs('x',zs2-3,zs2,-724,-700,0.2,OH,D,4);C.gaps.push([-698,zs2+1.5]);
    stairs('z',xe-3,xe,-1226,-1250,0.2,OH,D,4);C.gaps.push([xe+1.5,-1252]);}

  /* the inner ward: higher walls with corner towers (turrets), towers mid-way along three sides, a gatehouse */
  const WX0=-970,WX1=-710,WZ0=-1450,WZ1=-1230,WT=5,wc=WT/2;
  wallRun('x',WX0+wc,WX1-wc,WZ0+wc,WT,IH,-1,[[-846,-834]],[[-908,-901]]);
  wallRun('x',WX0+wc,WX1-wc,WZ1-wc,WT,IH,1,[],[[-767,-760]]);
  wallRun('z',WZ0+wc,WZ1-wc,WX0+wc,WT,IH,-1,[],[[-1423,-1416]]);
  wallRun('z',WZ0+wc,WZ1-wc,WX1-wc,WT,IH,1,[],[[-1283,-1276]]);
  for(const x of [WX0+wc,WX1-wc])for(const z of [WZ0+wc,WZ1-wc])tower(x,z,14,IH,'xz',9);
  for(const x of [WX0+wc,WX1-wc])tower(x,-1340,10,IH,'z');tower(-840,WZ1-wc,10,IH,'x');
  for(const s of [-1,1])tower(-840+s*12,WZ0+1,12,IH,'x',5);
  stairs('x',WZ0+WT,WZ0+WT+3,-930,-906,0.2,IH,D,4);stairs('x',WZ1-WT-3,WZ1-WT,-790,-766,0.2,IH,D,4);
  stairs('z',WX0+WT,WX0+WT+3,-1396,-1418,0.2,IH,D,4);stairs('z',WX1-WT-3,WX1-WT,-1256,-1278,0.2,IH,D,4);
  for(const s of [-1,1])box(-840+s*3.8,8,WZ0-0.2,2.2,5,0.1,0xb3262a);

  /* the keep: a great tower with corner towers and flags; its door into the great hall, its roof you can walk on */
  const [kx,kz]=C.keep,KW=76,KD=56,KH=30,KT=16,KTH=42;
  solid(kx,0.2,kz,KW,KH-0.2,KD,S,'stone');box(kx,KH,kz,KW+0.8,0.4,KD+0.8,D);
  for(const s of [-1,1]){for(let t=kx-KW/2+0.6;t<kx+KW/2;t+=2.2){box(t,KH+0.4,kz+s*(KD/2-0.2),1.1,1.1,0.8,D);}for(let t=kz-KD/2+0.6;t<kz+KD/2;t+=2.2)box(kx+s*(KW/2-0.2),KH+0.4,t,0.8,1.1,1.1,D);}
  for(const sx of [-1,1])for(const sz of [-1,1]){const x=kx+sx*KW/2,z=kz+sz*KD/2;solid(x,0.2,z,KT,KTH-0.2,KT,S,'stone');box(x,KTH,z,KT+0.6,0.4,KT+0.6,D);
    for(const s of [-1,1]){merlons('x',x-KT/2,x+KT/2,z+s*(KT/2-0.3),KTH+0.4,0.6);merlons('z',z-KT/2,z+KT/2,x+s*(KT/2-0.3),KTH+0.4,0.6);}
    roof(x,KTH+1.5,z,KT-4,7,KT-4,C.ROOF,true);box(x,KTH+8.5,z,0.3,6,0.3,0x3e444c);box(x+1.8,KTH+12,z,3.4,2,0.1,sz<0?0xb3262a:0xe8b830);}
  box(kx,0.2,kz-KD/2-0.4,8,9,1,0x3a3328);box(kx,9.2,kz-KD/2-0.5,10,1.2,1.2,D);  // the great door
  box(kx,0.2,kz-KD/2-5,14,0.4,9,D);box(kx,0.2,kz-KD/2-2.5,14,0.8,4,D);walk(kx-7,kz-KD/2-9.5,kx+7,kz-KD/2-0.5,0.6);walk(kx-7,kz-KD/2-4.5,kx+7,kz-KD/2-0.5,1.0);
  box(kx+24,KH+0.4,kz+16,4,3,4,D);box(kx+24,KH+0.4,kz+13.98,1.4,2.3,0.06,0x3a3328);  // the stair house on the roof
  {const y=KH+0.4,X=kx,Z=kz,b=(x0,z0,x1,z1,h)=>[x0,z0,x1,z1,y+h],lamps=[];
    for(const sx of [-1,1])for(const sz of [-1,1])lamps.push([X+sx*(KW/2-6),y+1.5,Z+sz*(KD/2-6)]);
    I.push({door:1,x:kx,z:kz-KD/2-0.45,ox:0,oz:-1,roof:{x:X,z:Z,y,lamps,spawn:[X+24,Z+12.4],lift:[X+24,Z+13.2],
      boxes:[b(X-KW/2,Z-KD/2,X+KW/2,Z-KD/2+0.8,1.1),b(X-KW/2,Z+KD/2-0.8,X+KW/2,Z+KD/2,1.1),b(X-KW/2,Z-KD/2,X-KW/2+0.8,Z+KD/2,1.1),b(X+KW/2-0.8,Z-KD/2,X+KW/2,Z+KD/2,1.1),
        ...[-1,1].flatMap(sx=>[-1,1].map(sz=>b(X+sx*KW/2-KT/2,Z+sz*KD/2-KT/2,X+sx*KW/2+KT/2,Z+sz*KD/2+KT/2,KTH-KH))),b(X+22,Z+14,X+26,Z+18,3)]}});}
  for(const s of [-1,1]){box(kx+s*6,9,kz-KD/2-0.6,2.6,7,0.1,0xb3262a);lampAt(kx+s*10,kz-KD/2-8);}

  /* inside the inner ward: the great hall, the chapel and its bell tower, the palace, a fountain court */
  solid(-930,0.2,-1330,22,12.8,80,0xd6c9ad,'stone');roof(-930,13,-1330,23,7,81,C.ROOF,false);
  solid(-750,0.2,-1335,20,13.8,46,0xd6c9ad,'stone');roof(-750,14,-1335,21,8,47,C.ROOF,false);
  solid(-750,0.2,-1305,9,25.8,9,S,'stone');roof(-750,26,-1305,9.6,10,9.6,C.ROOF,true);box(-750,36,-1305,0.3,3,0.3,0xe8b830);
  solid(-840,0.2,-1255,170,13.8,16,0xd6c9ad,'stone');roof(-840,14,-1255,171,6,17,C.ROOF,true);
  for(let x=-910;x<=-770;x+=20)box(x,0.2,-1263.1,2.4,3.6,0.2,0x3a3328);
  ground(-870,-1440,-810,-1360,0xd3c6a6);ground(-860,-1300,-820,-1290,0xd3c6a6);
  solid(-840,0.2,-1410,14,0.8,14,D);box(-840,1.0,-1410,12.6,0.1,12.6,0x4aa3cf);solid(-840,0.2,-1410,1.6,4.5,1.6,S);box(-840,4.7,-1410,3.4,0.4,3.4,D);
  for(const [x,z] of [[-900,-1420],[-780,-1420],[-900,-1290],[-780,-1290]])treeAt(x,z,1.1);
  for(const [x,z] of [[-868,-1430],[-812,-1430],[-868,-1390],[-812,-1390],[-905,-1380],[-775,-1380],[-840,-1280]])lampAt(x,z);

  /* the outer bailey: the way in from the gate, round to the inner gatehouse */
  ground(-845,-1606,-578,-1594,0xd3c6a6);ground(-846,-1600,-834,-1452,0xd3c6a6);
  for(let x=-820;x>-600;x-=36)for(const z of [-1611,-1589])lampAt(x,z);for(let z=-1570;z>-1460;z+=36)for(const x of [-851,-829])lampAt(x,z);
  // the market: stalls either side of the road just inside the gate, and a well
  for(let i=0;i<6;i++){const x=-720+i*14,c=[0xb3262a,0x2f6fd8,0xe8b830,0x2e9b4f,0xd9579a,0x9a5f38][i];
    for(const z of [-1584,-1617]){solid(x,0.2,z,6,1,3,0x8a6a45);box(x,2.4,z,6.6,0.25,3.8,c);for(const sx of [-1,1])box(x+sx*2.9,0.2,z+(z>-1600?1.6:-1.6),0.2,2.3,0.2,0x6b4a2f);}}
  solid(-640,0.2,-1575,3,1,3,D);box(-640,1.2,-1575,0.2,2,0.2,0x6b4a2f);box(-640,3,-1575,3.4,0.3,1.2,0x6b4a2f);
  // stables and a paddock with horses; a smithy with its forge
  solid(-760,0.2,-1545,50,6.8,12,0xcfc2a6,'ashlar');roof(-760,7,-1545,51,3,13,C.ROOF,true);for(let x=-780;x<=-740;x+=8)box(x,0.2,-1538.9,3,3,0.2,0x6b4a2f);
  ground(-785,-1530,-735,-1505,0x8fbf62);
  for(const [ax,a0,a1,c] of [['x',-785,-735,-1530],['x',-785,-735,-1505],['z',-1530,-1505,-785],['z',-1530,-1505,-735]]){
    for(let t=a0;t<=a1;t+=3)box(ax==='x'?t:c,0.2,ax==='x'?c:t,0.2,1.3,0.2,0x6b4a2f);
    ax==='x'?solid((a0+a1)/2,1.0,c,a1-a0,0.15,0.15,0x8a6a45,undefined,0):solid(c,1.0,(a0+a1)/2,0.15,0.15,a1-a0,0x8a6a45,undefined,0);}
  for(const [x,z,c,h] of [[-770,-1520,0x6b4a2f,0],[-752,-1512,0x3a2a20,1],[-745,-1524,0xd9c8a0,0]]){
    box(x,1.1,z,h?0.8:2.2,0.9,h?2.2:0.8,c);for(const a of [-0.8,0.8])for(const b of [-0.25,0.25])box(x+(h?b:a),0.2,z+(h?a:b),0.2,0.9,0.2,c);
    box(x+(h?0:1.3),1.6,z+(h?1.3:0),h?0.5:0.9,0.9,h?0.9:0.5,c);sol(x-1.1,z-1.1,x+1.1,z+1.1,2);}
  solid(-640,0.2,-1525,14,5.8,10,0x9c917f,'ashlar');roof(-640,6,-1525,14.6,2.5,10.6,C.ROOF,true);solid(-635,6,-1528,2,5,2,D);
  I.push({x:-640,y:0.4,z:-1519.9,sx:3,sy:1.6,sz:0.1,col:0xff8a30,glow:1});box(-643,0.2,-1517,1.4,0.9,0.8,0x3e444c);
  // a church in the outer bailey, near the maze
  solid(-905,0.2,-1540,16,11.8,32,0xd6c9ad,'stone');roof(-905,12,-1540,17,7,33,C.ROOF,false);
  solid(-905,0.2,-1520,7,21.8,7,S,'stone');roof(-905,22,-1520,7.6,9,7.6,C.ROOF,true);box(-905,31,-1520,0.3,2.5,0.3,0xe8b830);
  for(let i=0;i<10;i++)box(-890+(i%5)*2.6,0.2,-1560+(i>4?3:0),0.7,0.9,0.18,0x9a958a);
  // the hedge maze (north-west): 15 x 15 cells of 6 m, carved by a fixed random walk; in at its east side; a statue in the middle
  {const N=15,M=6,X0=-1052,Z0=-1612,r=rng(4711),seen=new Uint8Array(N*N),E=new Uint8Array(N*N).fill(1),Sx=new Uint8Array(N*N).fill(1),st=[[7,7]];seen[7*N+7]=1;
    while(st.length){const [i,j]=st[st.length-1],nb=[[1,0],[-1,0],[0,1],[0,-1]].filter(([a,b])=>i+a>=0&&i+a<N&&j+b>=0&&j+b<N&&!seen[(j+b)*N+i+a]);
      if(!nb.length){st.pop();continue;}const [a,b]=nb[Math.floor(r()*nb.length)];
      if(a===1)E[j*N+i]=0;else if(a===-1)E[j*N+i-1]=0;else if(b===1)Sx[j*N+i]=0;else Sx[(j-1)*N+i]=0;seen[(j+b)*N+i+a]=1;st.push([i+a,j+b]);}
    E[7*N+N-1]=0;C.maze={N,M,X0,Z0,E,Sx};ground(X0,Z0,X0+N*M,Z0+N*M,0x7aa85a);
    const hedge=(x,z,sx,sz)=>solid(x,0.2,z,sx,2.4,sz,0x3f7a33);
    for(let i=0;i<N;i++){hedge(X0+(i+0.5)*M,Z0,M+1.2,1.2);hedge(X0,Z0+(i+0.5)*M,1.2,M+1.2);}
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){if(E[j*N+i])hedge(X0+(i+1)*M,Z0+(j+0.5)*M,1.2,M+1.2);if(Sx[j*N+i])hedge(X0+(i+0.5)*M,Z0+(j+1)*M,M+1.2,1.2);}
    const mx=X0+7.5*M,mz=Z0+7.5*M;solid(mx,0.2,mz,2.4,1.2,2.4,D);solid(mx,1.4,mz,1,2.6,1,S);box(mx,4,mz,0.7,0.7,0.7,0xe8b830);lampAt(X0+N*M+3,mz-4);lampAt(X0+N*M+3,mz+4);}
  // the tiltyard (west): a sanded lane with the tilt down the middle, a covered stand with striped awnings
  ground(-1046,-1470,-1018,-1310,0xd9c58f);
  for(let z=-1466;z<=-1314;z+=4)box(-1032,0.25,z,0.25,1.4,0.25,0x6b4a2f);box(-1032,1.3,-1390,0.18,0.18,152,0xf4f1ea);sol(-1032.3,-1466,-1031.7,-1314,1.5);
  solid(-1005,0.2,-1390,7,2.6,60,0x8a6a45);for(let i=0;i<10;i++)box(-1005,4.6,-1417+i*6,8,0.3,6,i&1?0xf4f1ea:0xb3262a);
  for(const z of [-1418,-1362])box(-1001.5,0.2,z,0.3,4.6,0.3,0x6b4a2f);
  // the orchard (south-west), the gardens (south: a parterre and fountain, fish ponds, a pavilion)
  for(let x=-1050;x<=-990;x+=10)for(let z=-1265;z<=-1115;z+=10)treeAt(x+((z/10)&1)*4,z,0.8);
  ground(-900,-1195,-780,-1125,0x6aa84f);for(let x=-890;x<=-790;x+=14)for(const z of [-1180,-1140])if(Math.abs(x+840)>12)solid(x,0.2,z,10,1.1,10,0x3f7a33);
  solid(-840,0.2,-1160,12,0.7,12,D);box(-840,0.9,-1160,10.8,0.1,10.8,0x4aa3cf);solid(-840,0.2,-1160,1.4,3.6,1.4,S);
  for(const [x,z,w,d] of [[-950,-1170,30,18],[-950,-1135,22,14]]){solid(x,0.2,z,w+1.2,0.35,d+1.2,D);box(x,0.36,z,w,0.1,d,0x3f86ad);}
  for(const sx of [-1,1])for(const sz of [-1,1])box(-745+sx*4,0.2,-1150+sz*4,0.3,3.4,0.3,0xf4f1ea);box(-745,3.6,-1150,9.4,0.3,9.4,0xf4f1ea);roof(-745,3.9,-1150,9.4,2.2,9.4,0x5a7a8a,true);sol(-745.4,-1154.4,-744.6,-1153.6,3);
  // the east: barracks, an archery range with targets, practice dummies, a windmill, a dovecote
  solid(-650,0.2,-1420,14,7.8,44,0xcfc2a6,'ashlar');roof(-650,8,-1420,14.6,3.5,44.6,C.ROOF,false);
  ground(-695,-1385,-668,-1260,0x9fb873);for(const x of [-690,-681.5,-673]){for(const [c,s] of [[0xd9c27a,2.4],[0xf4f1ea,1.8],[0xb3262a,1.1],[0xe8b830,0.5]])box(x,0.6,-1262-(2.4-s)*0.02,s,s,0.3+(2.4-s)*0.04,c);sol(x-1.2,-1262.3,x+1.2,-1261.7,2);}
  for(let x=-692;x<=-670;x+=4)box(x,0.2,-1380,0.15,1,0.15,0xf4f1ea);
  for(let i=0;i<5;i++){const x=-680+i*5,z=-1440;box(x,0.2,z,0.25,1.6,0.25,0x6b4a2f);box(x,1.4,z,1.4,0.2,0.2,0x6b4a2f);box(x,1.6,z,0.6,0.7,0.5,0xd9c27a);sol(x-0.3,z-0.3,x+0.3,z+0.3,2.2);}
  solid(-640,0.2,-1170,9,15.8,9,0xe8e0d0,'ashlar');roof(-640,16,-1170,9.6,4,9.6,C.ROOF,true);
  box(-640,14,-1175.2,0.6,0.6,0.6,0x6b4a2f);for(const [sx,sy] of [[12,1],[1,12]])box(-640,14.3-sy/2,-1175.6,sx,sy,0.15,0xf4f1ea);
  solid(-650,0.2,-1245,5,5.8,5,0xe8e0d0);roof(-650,6,-1245,5.6,2.5,5.6,C.ROOF,true);
  for(const [x,z] of [[-700,-1620],[-620,-1460],[-620,-1240],[-1000,-1500],[-990,-1300],[-980,-1150],[-700,-1140],[-860,-1560],[-760,-1480],[-950,-1460]])treeAt(x,z,1);
  for(const [x,z] of [[-1010,-1515],[-1020,-1300],[-960,-1210],[-720,-1210],[-660,-1290],[-660,-1480],[-900,-1475],[-780,-1460]])lampAt(x,z);
  // people who stay put (the moving ones: js/castlefolk.js): guards at the gates and the keep's door, traders at
  // their stalls, the smith, a groom, archers and soldiers at practice, a gardener, spectators on the tiltyard's stand
  for(const s of [-1,1]){man(GX+3.2,0.2,C.gate+s*5.2,1,0,'guard');man(-840+s*5,0.2,WZ0-2.5,0,-1,'guard');man(kx+s*5.5,1.0,kz-KD/2-3,0,-1,'guard');}
  for(let i=0;i<6;i++){const x=-720+i*14+(i&1?1.2:-1.2);man(x,0.2,-1581,0,-1,'folk');if(i!==2)man(x,0.2,-1619.5,0,1,'folk');}
  man(-643,0.2,-1515.6,0,-1,'smith');man(-756,0.2,-1514,1,0,'folk');man(-865,0.2,-1160,1,0,'folk');
  for(const x of [-690,-681.5,-673])man(x,0.2,-1381,0,1,'archer');
  for(const x of [-680,-670,-660])man(x,0.2,-1442.4,0,1,'guard');
  for(let z=-1414;z<=-1366;z+=5.4)man(-1004.2,2.8,z,-1,0,null);
  // big stand-ins for the skyline
  C.big=[[kx,kz,KW+KT,KD+KT,KTH],[-930,-1330,22,80,18],[-750,-1335,20,46,20],[-840,-1255,170,16,18],[-840,WZ0,260,6,IH],[-840,WZ1,260,6,IH],[WX0,-1340,6,220,IH],[WX1,-1340,6,220,IH],[GX,C.gate,14,40,16],[-640,-1170,9,9,20]];
  CASTLE_ITEMS=I;return I;}
// draw this block's share of the castle (walkable areas and solids are cut to the block, so each block has its own part)
function castleDraw(k,cx,cz){
  const {B,P,G}=k,X=k.ox,Z=k.oz,x0=cx*CH,z0=cz*CH,x1=x0+CH,z1=z0+CH,mine=(x,z)=>x>=x0&&x<x1&&z>=z0&&z<z1;
  for(const q of castleSetup()){
    if(q.sol){const [a,b,c,d,t,bt]=q.sol,A=Math.max(a,x0),Bz=Math.max(b,z0),Cx=Math.min(c,x1),Dz=Math.min(d,z1);if(Cx>A&&Dz>Bz)k.boxes.push([A,Bz,Cx,Dz,t,bt]);continue;}
    if(q.ra){const f=q.ra,A=Math.max(f.x0,x0),Bz=Math.max(f.z0,z0),Cx=Math.min(f.x1,x1),Dz=Math.min(f.z1,z1);if(Cx>A&&Dz>Bz)k.raised.push(Object.assign({},f,{x0:A,z0:Bz,x1:Cx,z1:Dz}));continue;}
    if(!mine(q.x,q.z))continue;const x=q.x-X,z=q.z-Z;
    if(q.lamp){lamp(k,x,z);continue;}
    if(q.tree){tree(k,x,z,q.s);continue;}
    if(q.man!==undefined){const kind=q.man,y=q.y,r=rng(hash2(Math.round(q.x*7),Math.round(q.z*7)));bakePerson(P,x,y,z,q.fx,q.fz,q.pose,r,CASTLE_DRESS[kind]||(kind==='folk'?[pick(CASTLE_TUNICS,r),0x5a4a35,0]:false));
      if(kind==='guard'){const sx=x-q.fz*0.52,sz=z+q.fx*0.52;P.box(sx,y,sz,0.08,2.5,0.08,0x6b4a2f);P.box(sx,y+2.5,sz,0.14,0.36,0.14,0xc8ccd2);}continue;}
    if(q.door){const d=door(k,x,z,q.ox,q.oz,'keep');d.roof=q.roof;continue;}
    if(q.roof){P.roof(x,q.y,z,q.sx,q.sy,q.sz,q.col,q.al,CASTLE.STONE);continue;}
    (q.glow?G:q.wall?B:P).box(x,q.y,z,q.sx,q.sy,q.sz,q.col,q.wall);}}
// an inner block of the grounds: grass right over the closed streets, then its share
function castleBlock(k,cx,cz){const {P}=k,[x0,x1,z0,z1]=k.cover;k.type='castle';
  P.box((x0+x1)/2,0,(z0+z1)/2,x1-x0,0.2,z1-z0,0x7cb35c);castleDraw(k,cx,cz);}
// the outer curtain wall on a river's embankment, on the castle's side (called by drawRiver): a wall 4.5 m thick with
// its wall-walk at OH (walkable, cut to this block), battlements on the water side, a parapet on the inside (open
// where stairs come up: CASTLE.gaps), solid; a tower every 70 m along the river with a walkable top
function castleRiverWall(k,S,N,s,w,own,cas,R,lo){castleSetup();const {P}=k,OH=CASTLE.OH,X=k.ox,Z=k.oz,at=(i,o)=>[S[i][0]+N[i][0]*o*s,S[i][1]+N[i][1]*o*s];
  const W0=i=>s>0?w(i):-w(i)-4.5,W1=i=>s>0?w(i)+4.5:-w(i);
  lineStrip(P,S,N,W0,W1,()=>RIVER_TOP,()=>OH,CASTLE.STONE,own);
  const gap=(x,z)=>CASTLE.gaps.some(([gx,gz])=>Math.hypot(X+x-gx,Z+z-gz)<3.4);
  for(let i=0;i<S.length-1;i++){if(!cas(i))continue;  // the wall-walk, cut to this block
    const ps=[at(i,w(i)+0.6),at(i,w(i)+4.4),at(i+1,w(i+1)+0.6),at(i+1,w(i+1)+4.4)];
    const a=Math.max(-HALF,Math.min(...ps.map(p=>p[0]))),b=Math.max(-HALF,Math.min(...ps.map(p=>p[1]))),c=Math.min(HALF,Math.max(...ps.map(p=>p[0]))),d=Math.min(HALF,Math.max(...ps.map(p=>p[1])));
    if(c>a&&d>b)k.raised.push({x0:X+a,z0:Z+b,x1:X+c,z1:Z+d,y:OH});}
  alongLine(S,1.6,0.8,(x,z,y,tx,tz)=>{const v=riverAt(X+x,Z+z),o=v?v.w:w(0),p=(d)=>[x-tz*d*s,z+tx*d*s];
    const [mx,mz]=p(o+0.45),[bx,bz]=p(o+2.25),[qx,qz]=p(o+4.3);
    if(Math.abs(bx)>HALF||Math.abs(bz)>HALF)return;
    solid(k,bx,bz,1.6,1.6,OH-0.4);
    oBox(P,mx,mz,tx,tz,0.55,0.45,OH,OH+1.1,CASTLE.DARK);k.boxes.push([X+mx-0.5,Z+mz-0.5,X+mx+0.5,Z+mz+0.5,OH+1.1,OH-0.6]);
    if(!gap(qx,qz)){oBox(P,qx,qz,tx,tz,0.82,0.2,OH,OH+1.0,CASTLE.DARK);k.boxes.push([X+qx-0.4,Z+qz-0.4,X+qx+0.4,Z+qz+0.4,OH+1.0,OH-0.6]);}},own);
  for(let i=0;i<S.length-1;i++){if(!own(i))continue;const a=R.A[lo+i],b=R.A[lo+i+1];if(Math.floor(a/70)===Math.floor(b/70))continue;
    const [x,z]=at(i,w(i)+2.25),T=10,H=OH,alongX=Math.abs(N[i][1])>Math.abs(N[i][0]);if(CASTLE.gaps.some(([gx,gz])=>Math.hypot(X+x-gx,Z+z-gz)<14))continue;  // (not on a flight's landing)
    P.box(x,0.2,z,T,H-0.2,T,CASTLE.STONE);P.box(x,H,z,T+0.6,0.3,T+0.6,CASTLE.DARK);solid(k,x,z,T/2,T/2,H-0.4);
    if(Math.abs(x)<HALF&&Math.abs(z)<HALF)k.raised.push({x0:X+x-T/2,z0:Z+z-T/2,x1:X+x+T/2,z1:Z+z+T/2,y:H});
    for(const u of [-1,1])for(let t=-T/2+0.6;t<T/2-0.4;t+=2.2){  // battlements round the top, open where the wall-walk passes through
      if(alongX){P.box(x+t,H+0.3,z+u*(T/2),1.1,1.1,0.7,CASTLE.DARK);if(Math.abs(t)>2.5)P.box(x+u*(T/2),H+0.3,z+t,0.7,1.1,1.1,CASTLE.DARK);}
      else{P.box(x+u*(T/2),H+0.3,z+t,0.7,1.1,1.1,CASTLE.DARK);if(Math.abs(t)>2.5)P.box(x+t,H+0.3,z+u*(T/2),1.1,1.1,0.7,CASTLE.DARK);}}
    for(const u of [-1,1])k.boxes.push(alongX?[X+x-T/2,Z+z+u*T/2-0.4,X+x+T/2,Z+z+u*T/2+0.4,H+1.4,H-0.6]:[X+x+u*T/2-0.4,Z+z-T/2,X+x+u*T/2+0.4,Z+z+T/2,H+1.4,H-0.6]);}}
// in the skyline: its big shapes
function castleFar(cx,cz,add){castleSetup();for(const [x,z,w,d,h] of CASTLE.big)if(Math.floor(x/CH)===cx&&Math.floor(z/CH)===cz)add(x-(cx+0.5)*CH,0,z-(cz+0.5)*CH,w,h,d);}
export {CASTLE,castleNode,castleInner,castleTouch,castleIn,castleFace,CASTLE_DRESS,CASTLE_TUNICS,CASTLE_ITEMS,
  castleSetup,castleDraw,castleBlock,castleRiverWall,castleFar};

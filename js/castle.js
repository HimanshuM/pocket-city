/* ---------- Rivermeet Castle: the castle where the Fleet meets the Serpentine ---------- */
// The grounds are all the land between the two rivers: the Serpentine down column -14 on the west and along row -14
// on the south, the Fleet down column -8 on the east, and the street at z = -1280 (row -16's north street) on the
// north. The streets inside are closed (CASTLE_NODES: every street touching one of these junctions; roadOpen,
// hasSignals), grass covers them (pwCover), and nothing else is built there. Along the rivers the castle's walls
// stand on the embankments (drawRiver, js/river.js, where castleIn says the land side is the castle's); along the
// street a north wall with a gatehouse you can walk or drive through. Inside: a keep with corner turrets, a great
// hall, a chapel with a bell tower, barracks along the north wall, gardens, a gravel drive and lamps. The inner
// blocks (columns -13..-9, rows -16..-15) are castleBlock; the river blocks round them draw their share too
// (riverCity). Everything is laid out in world coordinates (CASTLE_ITEMS) and each block draws the pieces whose
// middle is inside it, like the yard.
const CASTLE={name:'Rivermeet Castle',X0:-1080,X1:-600,Z0:-1280,Z1:-1080,gate:-840,WALL_H:9,STONE:0xc9bfa8,DARK:0xa89e88,ROOF:0x4d535c};
const castleNode=(nx,nz)=>nx>=-13&&nx<=-8&&nz>=-15&&nz<=-14;
const castleInner=(cx,cz)=>cx>=-13&&cx<=-9&&cz>=-16&&cz<=-15;
const castleTouch=(cx,cz)=>cx>=-14&&cx<=-8&&cz>=-16&&cz<=-14;
// is (x, z) the castle's land (inside the grounds, not in a river)?
function castleIn(x,z){if(x<=CASTLE.X0||x>=CASTLE.X1||z<=CASTLE.Z0+ROADW||z>=CASTLE.Z1)return false;const v=riverAt(x,z);return !v||v.e>0;}
// the north wall runs along z = CASTLE_NZ, from the Serpentine's bank to the Fleet's (found at boot)
const CASTLE_NZ=-1269.5;
let CASTLE_ITEMS=null;
function castleSetup(){
  if(CASTLE_ITEMS)return CASTLE_ITEMS;const I=[],C=CASTLE,H=C.WALL_H,S=C.STONE,D=C.DARK;
  // a box in world coordinates (bottom y, sizes), optionally solid (top; bottom for things up off the ground)
  const box=(x,y,z,sx,sy,sz,col,sol,bot,wall)=>I.push({x,y,z,sx,sy,sz,col,sol,bot,wall});
  const roof=(x,y,z,sx,sy,sz,col,al)=>I.push({roof:1,x,y,z,sx,sy,sz,col,al});
  const lampAt=(x,z)=>I.push({lamp:1,x,z});
  const merlons=(x0,x1,z,y,alongX)=>{for(let t=x0+0.6;t<x1-0.5;t+=2.2)box(alongX?t:z,y,alongX?z:t,alongX?1.1:3.2,1.1,alongX?3.2:1.1,D);};
  // a square tower: battlements round the top
  const tower=(x,z,w,h,col=S)=>{box(x,0.2,z,w,h,w,col,h+1.2,0,'stone');box(x,0.2+h,z,w+0.6,0.4,w+0.6,D);
    for(const s of [-1,1]){merlons(x-w/2-0.3,x+w/2+0.3,z+s*(w/2),0.6+h,true);merlons(z-w/2+1,z+w/2-1,x+s*(w/2),0.6+h,false);}};
  // the north wall, from bank to bank, with a gap for the gate
  let xa=C.X0,xb=C.X1;for(let x=C.X0;x<C.X1;x+=0.5){const v=riverAt(x,CASTLE_NZ);if(!v||v.e>1.5){xa=x;break;}}
  for(let x=C.X1;x>C.X0;x-=0.5){const v=riverAt(x,CASTLE_NZ);if(!v||v.e>1.5){xb=x;break;}}
  const g0=C.gate-6,g1=C.gate+6,cuts=[xa];for(let b=Math.ceil(xa/CH)*CH;b<xb;b+=CH)cuts.push(b);cuts.push(xb);
  for(let i=0;i<cuts.length-1;i++)for(const [a,b] of [[cuts[i],Math.min(cuts[i+1],g0)],[Math.max(cuts[i],g1),cuts[i+1]]])if(b-a>0.3){
    box((a+b)/2,0.2,CASTLE_NZ,b-a,H,3,S,H+1,0,'ashlar');merlons(a,b,CASTLE_NZ-1,0.2+H,true);merlons(a,b,CASTLE_NZ+1,0.2+H,true);}
  // the gatehouse: two big towers either side of the arch, the arch above the way in, a portcullis raised in it
  for(const s of [-1,1])tower(C.gate+s*11,CASTLE_NZ+1,10,15);
  box(C.gate,7.2,CASTLE_NZ+1,12,8,9,S,15.2,7.2,'ashlar');box(C.gate,15.2,CASTLE_NZ+1,12.6,0.4,9.6,D);merlons(g0,g1,CASTLE_NZ-3.6,15.6,true);
  box(C.gate,6.2,CASTLE_NZ-3.2,12,1,0.4,0x3a3328);for(let x=g0+0.8;x<g1;x+=1.4)box(x,6.2,CASTLE_NZ-3.2,0.2,1.8,0.25,0x3a3328);
  box(C.gate,0.22,CASTLE_NZ+1,12,0.05,9,0x9a8f78);  // the cobbles through the arch
  // banners over the gate
  for(const s of [-1,1])box(C.gate+s*4.5,9,CASTLE_NZ-4.6,2.2,5,0.1,0xb3262a);
  // the corner towers where the north wall meets the river walls
  tower(xa+3,CASTLE_NZ+2,9,13);tower(xb-3,CASTLE_NZ+2,9,13);
  // the keep: a great square tower with turrets at its corners and a flag on each
  const kx=C.gate,kz=-1170,KW=40,KD=30,KH=24;
  box(kx,0.2,kz,KW,KH,KD,S,KH+1,0,'stone');box(kx,0.2+KH,kz,KW+0.8,0.5,KD+0.8,D);
  for(const s of [-1,1]){merlons(kx-KW/2,kx+KW/2,kz+s*(KD/2),0.7+KH,true);merlons(kz-KD/2+1,kz+KD/2-1,kx+s*(KW/2),0.7+KH,false);}
  for(const sx of [-1,1])for(const sz of [-1,1]){const x=kx+sx*(KW/2-1),z=kz+sz*(KD/2-1);tower(x,z,8,KH+8);
    box(x,KH+9.6,z,0.25,7,0.25,0x3e444c);box(x+1.6,KH+14.2,z,3,1.8,0.1,sz<0?0xb3262a:0xe8b830);}
  box(kx,0.2,kz-KD/2-0.5,6,7,1.2,0x3a3328);box(kx,7.2,kz-KD/2-0.6,8,1,1.4,D);  // the great door
  box(kx,0.2,kz-KD/2-4,10,0.5,6,D);box(kx,0.2,kz-KD/2-1.5,10,0.9,2,D);  // its steps
  // the inner ward round the keep: a lower wall with corner towers and its own gate facing the main one
  {const x0=-895,x1=-785,z0=-1215,z1=-1125,h=7;
    for(const [a,c] of [[x0,kx-5],[kx+5,x1]]){box((a+c)/2,0.2,z0,c-a,h,2.5,S,h+1,0,'ashlar');merlons(a,c,z0,0.2+h,true);}
    box(kx,5.2,z0,10,h-5,2.5,S,h+1,5.2,'ashlar');box(kx,0.22,z0,10,0.05,2.5,0x9a8f78);
    box((x0+x1)/2,0.2,z1,x1-x0,h,2.5,S,h+1,0,'ashlar');merlons(x0,x1,z1,0.2+h,true);
    for(const x of [x0,x1]){box(x,0.2,(z0+z1)/2,2.5,h,z1-z0,S,h+1,0,'ashlar');merlons(z0,z1,x,0.2+h,false);}
    for(const x of [x0,x1])for(const z of [z0,z1])tower(x,z,8,12);
    for(const s of [-1,1])tower(kx+s*8,z0,6,10);}
  // the tiltyard (west): a sanded lane with the tilt barrier down the middle, and a covered stand with striped awnings
  box(-940,0.2,-1225,72,0.05,22,0xd9c58f);
  for(let x=-972;x<=-908;x+=4)box(x,0.25,-1225,0.25,1.4,0.25,0x6b4a2f);box(-940,1.3,-1225,66,0.18,0.18,0xf4f1ea,1.5);
  box(-940,0.2,-1243,46,2.4,6,0x8a6a45,2.6);for(let i=0;i<8;i++)box(-940-20+i*5.7,4.2,-1243,5.7,0.3,7,i&1?0xf4f1ea:0xb3262a);
  for(const x of [-962,-918])box(x,0.2,-1240,0.3,4.2,0.3,0x6b4a2f);
  // market stalls and a well by the main gate, inside
  for(let i=0;i<4;i++){const x=-812+i*9,c=[0xb3262a,0x2f6fd8,0xe8b830,0x2e9b4f][i];box(x,0.2,-1248,6,1,3,0x8a6a45,1.2);box(x,2.4,-1248,6.6,0.25,3.8,c);
    for(const sx of [-1,1])box(x+sx*2.9,0.2,-1249.6,0.2,2.3,0.2,0x6b4a2f);}
  box(-872,0.2,-1246,3,1,3,D,1.2);box(-872,1.2,-1246,0.2,2,0.2,0x6b4a2f);box(-872,3,-1246,3.4,0.3,1.2,0x6b4a2f);
  // the great hall (west), the chapel and its bell tower (east), barracks along the inside of the north wall
  box(-965,0.2,-1150,46,11,16,0xd6c9ad,11.2,0,'stone');roof(-965,11.2,-1150,47,6,17,C.ROOF,true);
  box(-965,0.2,-1158.6,4,5,0.6,0x3a3328);
  box(-712,0.2,-1160,28,10,13,0xd6c9ad,10.2,0,'stone');roof(-712,10.2,-1160,29,6,14,C.ROOF,true);
  box(-694,0.2,-1160,7,20,7,S,20.2,0,'stone');roof(-694,20.2,-1160,7.6,9,7.6,C.ROOF,true);box(-694,29.2,-1160,0.3,3,0.3,0xe8b830);
  for(const x of [-1010,-950,-730,-670]){box(x,0.2,-1259,26,6,9,0xcfc2a6,6.2,0,'ashlar');roof(x,6.2,-1259,26.6,3,9.6,C.ROOF,true);}
  // the gravel drive from the gate to the keep, and a forecourt round it
  box(C.gate,0.2,-1236,12,0.05,52,0xd3c6a6);box(kx,0.2,-1170,KW+24,0.04,KD+24,0xd3c6a6);
  // lawns and gardens: a parterre with clipped hedges and a fountain (east), an orchard (west)
  box(-660,0.2,-1220,64,0.05,40,0x6aa84f);for(let x=-684;x<=-636;x+=12)for(const z of [-1232,-1208])box(x,0.25,z,9,0.9,9,0x3f7a33,1.2);
  box(-760,0.2,-1222,10,0.6,10,D,0.9);box(-760,0.8,-1222,8.8,0.1,8.8,0x4aa3cf);box(-760,0.8,-1222,1.2,3,1.2,S,3.8);
  for(let x=-1045;x<=-985;x+=12)for(let z=-1240;z<=-1205;z+=12)I.push({tree:1,x:x+((z/12)&1)*4,z,s:0.85});
  for(let x=-1030;x<=-640;x+=30)if(x<-905||x>-775)I.push({tree:1,x,z:-1110,s:1});
  for(const z of [-1250,-1230])for(const s of [-1,1])lampAt(C.gate+s*8,z);
  for(const [x,z] of [[-965,-1130],[-712,-1145],[-760,-1240],[-1000,-1200]])lampAt(x,z);
  // big stand-ins for the skyline
  CASTLE_ITEMS=I;CASTLE.big=[[kx,kz,KW,KD,KH+8],[-965,-1150,46,16,14],[-712,-1160,28,13,13],[-694,-1160,7,7,28],[C.gate,CASTLE_NZ+1,32,10,16],[(xa+xb)/2,CASTLE_NZ,xb-xa,3,H]];
  return I;}
// draw this block's share of the castle
function castleDraw(k,cx,cz){
  const {B,P}=k,X=k.ox,Z=k.oz,mine=(x,z)=>Math.floor(x/CH)===cx&&Math.floor(z/CH)===cz;
  for(const q of castleSetup()){if(!mine(q.x,q.z))continue;const x=q.x-X,z=q.z-Z;
    if(q.lamp){lamp(k,x,z);continue;}
    if(q.tree){tree(k,x,z,q.s);continue;}
    if(q.roof){P.roof(x,q.y,z,q.sx,q.sy,q.sz,q.col,q.al,CASTLE.STONE);continue;}
    (q.wall?B:P).box(x,q.y,z,q.sx,q.sy,q.sz,q.col,q.wall);
    if(q.sol)k.boxes.push([q.x-q.sx/2,q.z-q.sz/2,q.x+q.sx/2,q.z+q.sz/2,q.sol,q.bot||0]);}}
// an inner block of the grounds: grass right over the closed streets (kerb on the open north side), then its share
function castleBlock(k,cx,cz){const {P}=k,[x0,x1,z0,z1]=k.cover;k.type='castle';
  P.box((x0+x1)/2,0,(z0+z1)/2,x1-x0,0.2,z1-z0,0x7cb35c);
  if(z0===-LOT)P.box((x0+x1)/2,0,-LOT+0.15,x1-x0,0.24,0.3,0x8f897e);
  castleDraw(k,cx,cz);}
// the castle's walls on a river's embankment (called by drawRiver for a castle-side stretch): a stone wall on the
// edge, battlements on the water side, solid; a tower every 70 m along the river
function castleRiverWall(k,S,N,s,w,on,R,lo){const {P}=k,H=CASTLE.WALL_H,W0=i=>s>0?w(i):-w(i)-3,W1=i=>s>0?w(i)+3:-w(i);
  lineStrip(P,S,N,W0,W1,()=>RIVER_TOP,()=>RIVER_TOP+H,CASTLE.STONE,on);
  alongLine(S,2.2,1.1,(x,z,y,tx,tz)=>{const v=riverAt(k.ox+x,k.oz+z),o=(v?v.w:w(0)),px=x-tz*(o+0.45)*s,pz=z+tx*(o+0.45)*s,ix=x-tz*(o+1.5)*s,iz=z+tx*(o+1.5)*s;
    if(!castleIn(k.ox+ix,k.oz+iz+0)&&!castleIn(k.ox+x-tz*(o+5)*s,k.oz+z+tx*(o+5)*s))return;
    oBox(P,px,pz,tx,tz,0.55,0.45,RIVER_TOP+H,RIVER_TOP+H+1.1,CASTLE.DARK);solid(k,ix,iz,1.1,1.1,RIVER_TOP+H+1);},on);
  for(let i=0;i<S.length-1;i++){if(!on(i))continue;const a=R.A[lo+i],b=R.A[lo+i+1];if(Math.floor(a/70)===Math.floor(b/70))continue;
    const o=w(i)+1.5,x=S[i][0]+N[i][0]*o*s,z=S[i][1]+N[i][1]*o*s;
    P.box(x,0.2,z,8,H+5,8,CASTLE.STONE);P.box(x,H+5.2,z,8.6,0.4,8.6,CASTLE.DARK);solid(k,x,z,4,4,H+5.5);
    for(const t of [-3,-1,1,3])for(const u of [-1,1]){P.box(x+t,H+5.6,z+u*4,1,1.1,0.6,CASTLE.DARK);P.box(x+u*4,H+5.6,z+t,0.6,1.1,1,CASTLE.DARK);}}}
// in the skyline: its big shapes
function castleFar(cx,cz,add){castleSetup();for(const [x,z,w,d,h] of CASTLE.big)if(Math.floor(x/CH)===cx&&Math.floor(z/CH)===cz)add(x-(cx+0.5)*CH,0,z-(cz+0.5)*CH,w,h,d);}

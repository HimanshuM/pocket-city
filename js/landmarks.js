/* ---------- landmarks: hand-built blocks at fixed places ---------- */
import {AWN,CAR_COLS,CH,GREENS,NORTH_HOUSE,SLATE_COLS,pick,shade} from './util.js';
import {CUSTOM,bench,bollard,door,lamp,raised,solid,towerDoor,tree} from './world.js';
import {makeCar,pickCarType,placeCar} from './index.js';  // (files loaded later: index.js runs every module in order)
// Each one replaces the generator for its block. Spawn is in block 0,0 (the town square).

// Pocket Tower: a stepped skyscraper on a plaza, north-east of the square. Its tiers [width, floors, colour, facade]
// are sizes in multiples of the 4 m window bay; on top is an observation deck you reach by the lifts in its lobby.
const TOWER_TIERS=[[28,3,0xd8d2c4,'deco'],[20,22,0x8fa9c4,'glass'],[16,16,0x9ab4cc,'glass'],[12,10,0xa6bfd6,'glass']];
const DECK_Y=TOWER_TIERS.reduce((y,[,f])=>y+f*3.5+0.5,0.2)+0.5;  // the deck floor: each tier plus its ledge, plus the deck slab
const DECK_RAIL=9.1;  // the deck's railing, from the tower's middle
// the deck, in world coordinates: what you bump into up there (railing, the lift house, telescopes, benches),
// where the lift lets you out, and where you press E to go back down
const DECK=(()=>{const X=1.5*CH,Z=-0.5*CH,y=DECK_Y,b=(x,z,hx,hz,h)=>[X+x-hx,Z+z-hz,X+x+hx,Z+z+hz,y+h],R=DECK_RAIL;
  return {x:X,z:Z,y,spawn:[X,Z+5.8],lift:[X,Z+4.9],lamps:[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,c])=>[X+a*(R-0.7),y+2.2,Z+c*(R-0.7)]),
    boxes:[b(0,R,R,0.1,1.2),b(0,-R,R,0.1,1.2),b(R,0,0.1,R,1.2),b(-R,0,0.1,R,1.2),b(0,0,4,4,40),
      b(-6.6,6.6,0.3,0.3,1.5),b(6.6,-6.6,0.3,0.3,1.5),b(-6.6,-6.6,0.3,0.3,1.5),b(6.6,6.6,0.3,0.3,1.5),
      b(0,-5.2,1.2,0.35,0.5),b(5.2,0,0.35,1.2,0.5),b(-5.2,0,0.35,1.2,0.5)]};})();
CUSTOM['1,-1']=k=>{
  const {B,P,G}=k;
  P.box(0,0.2,0,62,0.05,62,0xcfc9bf);P.box(0,0.22,0,44,0.04,44,0xbdb6a9);
  for(const s of [-1,1])for(const t of [-24,-8,8,24]){tree(k,t,s*26,0.9);tree(k,s*26,t,0.9);}
  bench(k,-8,20,true);bench(k,8,20,true);bench(k,-8,-20,true);bench(k,8,-20,true);
  // podium, then three setbacks, each with a ledge on top: dark blue glass with gold ledges, so it stands out
  let y=0.2;
  for(const [w,floors,col,fs] of TOWER_TIERS){const h=floors*3.5;B.box(0,y,0,w,h,w,col,fs);y+=h;P.box(0,y,0,w+0.6,0.5,w+0.6,0xd9b25c);y+=0.5;}
  P.box(0,4,14.9,10,0.3,3,0x3e444c);  // entrance canopy
  P.box(0,0.2,14.05,3.2,3,0.1,0x2b3340);P.box(0,3.2,14.05,3.6,0.25,0.12,0xd9b25c);door(k,0,14,0,1,'pockettower');  // the glass doors
  // the observation deck: a slab wider than the top tier, a stone floor, a glass railing on posts, lamps at the corners
  P.box(0,y,0,19.4,0.4,19.4,0xd9b25c);P.box(0,y+0.4,0,19,0.1,19,0xcfc9bf);y+=0.5;
  const R=DECK_RAIL;
  for(const s of [-1,1]){
    P.box(0,y+1.1,s*R,R*2+0.1,0.08,0.14,0xd0d4da);P.box(s*R,y+1.1,0,0.14,0.08,R*2+0.1,0xd0d4da);  // top rails
    P.box(0,y+0.12,s*R,R*2,0.9,0.04,0x9fc3d8);P.box(s*R,y+0.12,0,0.04,0.9,R*2,0x9fc3d8);         // glass panels
    for(let t=-R;t<=R+0.01;t+=R/4){P.box(t,y,s*R,0.1,1.1,0.1,0x6b6f7a);P.box(s*R,y,t,0.1,1.1,0.1,0x6b6f7a);}}
  for(const [x,z] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const lx=x*(R-0.7),lz=z*(R-0.7);P.box(lx,y,lz,0.14,2.2,0.14,0x3e444c);G.box(lx,y+2.2,lz,0.36,0.28,0.36,0xffffff);}
  // coin telescopes in the other corners of the walk, and benches against the lift house
  for(const [x,z] of [[-6.6,6.6],[6.6,-6.6],[-6.6,-6.6],[6.6,6.6]]){P.box(x,y,z,0.18,1.05,0.18,0x3e444c);P.box(x,y+1.05,z,0.32,0.32,0.62,0x2f8f83);P.box(x,y+1.12,z,0.2,0.2,0.7,0x24272d);}
  P.box(5.2,y,0,0.7,0.45,2.4,0x8a5a3a);P.box(-5.2,y,0,0.7,0.45,2.4,0x8a5a3a);P.box(0,y,-5.2,2.4,0.45,0.7,0x8a5a3a);
  // the lift house in the middle (gold crown), with the lift doors facing south, then the spire
  P.box(0,y,0,8,4,8,0xd9b25c);P.box(0,y,4.04,2,2.6,0.1,0xb8bdc4);P.box(0,y,4.1,0.04,2.6,0.04,0x6b6f7a);P.box(1.4,y+1.2,4.05,0.25,0.4,0.1,0x2b2d33);
  G.box(0,y+2.9,4.06,1.2,0.3,0.06,0xffd27a);  // the lit sign over the doors
  P.box(0,y+4,0,5,2,5,0xc9a24c);
  P.box(0,y+6,0,0.8,22,0.8,0xd0d4da);G.box(0,y+28,0,1.1,1.1,1.1,0xff3030);  // spire with a red warning light
  solid(k,0,0,14,14,y+28);
};

// City Hall: columns, a gable over the entrance and a stepped green dome, facing the town square to the east (+x)
CUSTOM['-1,0']=k=>{
  const {B,P}=k,STONE=0xefe6d6,TRIM=0xd9cfbd,WHITE=0xf6f1e8,DOME=0x5f9e8f;
  P.box(0,0.2,0,62,0.05,62,0x6aab4f);P.box(19,0.22,0,22,0.05,32,0xd9cdb6);  // lawn and forecourt
  B.box(-6,0.2,0,26,14,40,STONE,true);P.box(-6,14.2,0,27,0.8,41,TRIM);solid(k,-6,0,13,20,35);
  // portico: three steps, six columns, a beam and the triangular gable on top
  P.box(11,0.2,0,9,0.25,24,0xd9d2c4);P.box(10.6,0.45,0,8.2,0.25,23,0xd9d2c4);P.box(10.2,0.7,0,7.4,0.25,22,0xd9d2c4);
  raised(k,11,0,4.5,12,0.45);raised(k,10.6,0,4.1,11.5,0.7);raised(k,10.2,0,3.7,11,0.95);  // you walk up the steps
  for(let z=-12.6;z<=12.61;z+=1.5)bollard(k,16.3,z);for(let x=7.8;x<=15;x+=1.5)for(const s of [-1,1])bollard(k,x,s*12.9);  // and cars can't
  for(let z=-10;z<=10;z+=4){P.box(13,0.95,z,1.1,9.2,1.1,WHITE);solid(k,13,z,0.55,0.55,10.2);}
  P.box(10.2,10.15,0,7.6,1.2,23,TRIM);P.roof(10.2,11.35,0,7.6,3.2,23,TRIM,true,WHITE);
  P.box(7.06,0.95,0,0.12,4.2,3,0x6b4a2f);P.box(7.08,5.15,0,0.12,0.3,3.6,TRIM);door(k,7,0,1,0,'cityhall');  // the great door (walk in between the columns)
  // dome: a drum with windows, then stepped rings, a lantern and a flag
  B.box(-6,15,0,14,5,14,STONE,true);P.box(-6,20,0,15,0.5,15,TRIM);
  let y=20.5;for(const s of [13,11,9,6.5,4]){P.box(-6,y,0,s,1.3,s,DOME);y+=1.3;}
  P.box(-6,y,0,2.2,2.4,2.2,WHITE);P.box(-6,y+2.4,0,2.8,0.4,2.8,DOME);
  P.box(-6,y+2.8,0,0.15,5,0.15,0xdddddd);P.box(-6,y+6.4,0.95,0.05,1.3,1.8,0xe8483c);
  // forecourt: fountain, flagpoles, benches, trees
  P.box(22,0.2,0,6,0.5,6,0xcfc7b8);P.box(22,0.7,0,5,0.05,5,0x4fb0d9);solid(k,22,0,3,3,0.7);
  for(const [z,c] of [[-9,0x3f6fd9],[9,0xf2b33d]]){P.box(26,0.2,z,0.2,10,0.2,0xdddddd);P.box(26,8.6,z+1,0.05,1.3,1.8,c);solid(k,26,z,0.15,0.15,10.2);}
  bench(k,18,14,true);bench(k,18,-14,true);
  for(const x of [-24,-14,-4,6])for(const s of [-1,1])tree(k,x,s*26,1);
  for(const s of [-1,1])tree(k,-26,s*12,1);
};

// Stadium: pitch and track, tiered stands with an entrance at each end (walk or drive in), floodlights
CUSTOM['3,-2']=k=>{
  const {P,G}=k,WALL=0xcfc9bf,SEAT=[0x3f6fd9,0x2f5bb8],LINE=0xf4f4f0;
  P.box(0,0.2,0,62,0.04,58,0x9a958c);P.box(0,0.24,0,44,0.04,32,0xb5553f);  // concourse and running track
  for(let i=0;i<9;i++)P.box(-16+i*4,0.28,0,4,0.04,24,i%2?0x5aa848:0x4f9a3f);  // striped pitch, 36 x 24
  P.box(0,0.32,0,0.15,0.02,24,LINE);P.box(0,0.32,-3,6,0.02,0.15,LINE);P.box(0,0.32,3,6,0.02,0.15,LINE);P.box(-3,0.32,0,0.15,0.02,6,LINE);P.box(3,0.32,0,0.15,0.02,6,LINE);
  for(const s of [-1,1]){
    P.box(0,0.32,s*12,36,0.02,0.15,LINE);P.box(s*18,0.32,0,0.15,0.02,24,LINE);  // touchlines, goal lines
    P.box(s*15,0.32,-5,6,0.02,0.15,LINE);P.box(s*15,0.32,5,6,0.02,0.15,LINE);P.box(s*12,0.32,0,0.15,0.02,10,LINE);  // penalty box
    for(const z of [-3,3]){P.box(s*18.2,0.32,z,0.15,2.4,0.15,LINE);solid(k,s*18.2,z,0.1,0.1,2.7);}
    P.box(s*18.2,2.72,0,0.15,0.15,6.15,LINE);  // goal
  }
  // five tiers of seats, each step higher; the long sides (z) run the full width, the ends (x) leave a 7 m entrance
  for(let t=0;t<5;t++){const h=1.2+t*1.5,c=SEAT[t%2],L=12.5+t*2.2;
    for(const s of [-1,1]){P.box(0,0.2,s*(17.1+t*2.2),2*(23.6+t*1.6),h,2.2,c);
      for(const e of [-1,1])P.box(s*(22.8+t*1.6),0.2,e*(3.5+L/2),1.6,h,L,c);}}
  for(const s of [-1,1]){
    P.box(0,0.2,s*27.7,61,9.5,1,WALL);solid(k,0,s*22.1,31,6.1,9.7);
    for(const e of [-1,1]){P.box(s*30.5,0.2,e*15.85,1,9.5,24.7,WALL);solid(k,s*26.5,e*15.85,4.5,12.35,9.7);}
    P.box(s*30.5,6.2,0,1,3.5,7,WALL);G.box(s*31.05,7,0,0.1,1.6,5,0x9fd4ff);  // entrance with a glowing sign
    for(const e of [-1,1]){const x=s*31.5,z=e*29.2;  // floodlight towers
      P.box(x,0.2,z,0.8,26,0.8,0x8a9098);P.box(x,26.2,z,4,0.6,4,0x5a6068);G.box(x,25.9,z,3.6,0.3,3.6,0xffffff);solid(k,x,z,0.4,0.4,26.8);}
  }
  P.box(-30.5,9.7,0,1,6,14,0x2b2d33);G.box(-29.95,10.4,0,0.1,4.4,12.4,0x9fd4ff);  // scoreboard above the west entrance
};

// Your home: a brick apartment block in a residential street in the middle of the city (HOME_B, its block), facing
// north (-z), toward the way out to Kingsford Road. Your flat is behind the blue door; in front is a small car park
// where your own car waits for you (the yellow bay), and a garden behind.
// HOME is in world coordinates: where you stand outside the door, and your parking bay (x, z, heading).
const HOME_B=[3,-14],HOME={door:[(HOME_B[0]+0.5)*CH,(HOME_B[1]+0.5)*CH-4.9],car:[(HOME_B[0]+0.5)*CH+7,(HOME_B[1]+0.5)*CH-13,Math.PI]};
CUSTOM[HOME_B.join(',')]=k=>{
  const {B,P,G,r}=k,BRICK=0xc98a6a;
  k.type='home';
  P.box(0,0.2,-19,62,0.04,30,0xcfc9bf);P.box(0,0.24,-19,3,0.02,30,0xe2dcd2);  // the forecourt, and a pale path to the door
  P.box(0,0.2,23,66,0.06,18,0x6aab4f);                                         // the garden behind
  // the building: five floors of brick, a roof ledge and a few rooftop boxes
  B.box(0,0.2,6,44,17.5,20,BRICK,'brick');P.box(0,17.7,6,44.6,0.5,20.6,shade(BRICK,0.8));solid(k,0,6,22,10,18.2);
  P.box(-12,18.2,8,6,2,5,0x9aa1aa);P.box(14,18.2,4,3,2.6,3,0x8a8f99);
  // your front door: blue, with a canopy, a lit house number and a doormat
  P.box(0,0.2,-4.05,1.6,2.5,0.1,0x3f6fd9);P.box(0,2.7,-4.05,2,0.2,0.12,0xf4f1ea);P.box(0,3,-4.9,3.4,0.15,1.8,0x3e444c);
  G.box(1.4,2.2,-4.08,0.35,0.35,0.04,0xffd27a);P.box(0,0.26,-4.7,1.6,0.03,0.9,0x8a3a2a);door(k,0,-4,0,-1,'home');
  // the car park: six bays (yours is yellow), with a few neighbours' cars
  for(const x of [-14,-10.5,-7,7,10.5,14]){const yours=x===7,c=yours?0xf2c443:0xf4f4f0;
    for(const s of [-1,1])P.box(x+s*1.75,0.245,-13,0.12,0.01,5,c);P.box(x,0.245,-15.45,3.5,0.01,0.12,c);
    if(yours){P.box(x,0.245,-13,1.6,0.01,0.12,c);P.box(x,0.245,-13,0.12,0.01,1.6,c);}  // a cross marks your bay
    else if(r()<0.5){const car=makeCar(pick(CAR_COLS,r),pickCarType(r));placeCar(car,k.ox+x,k.oz-13,Math.PI);k.cars.push(car);}}
  // planters with shrubs by the door, benches, lamps along the forecourt, trees round the sides
  for(const s of [-1,1]){P.box(s*3.2,0.2,-5.2,1.4,0.6,1.4,0x9aa1aa);P.box(s*3.2,0.8,-5.2,1.1,0.7,1.1,pick(GREENS,r));solid(k,s*3.2,-5.2,0.7,0.7,1.4);
    bench(k,s*4.5,-24,true);lamp(k,s*20,-22);lamp(k,s*20,-7);
    for(const z of [-26,-10,6,20])tree(k,s*28,z,0.9);}
  for(const x of [-18,-6,6,18])tree(k,x,25,1);bench(k,0,24,true);
};
// Kingsford's market square, in the middle of the city: cobbles, a brick clock tower whose four faces light up at night,
// market stalls under striped canopies, trees and benches, and brick buildings with shops on the four corners
CUSTOM['7,-98']=k=>{
  const {B,P,G,r}=k,BR=0xb5604a,ST=0xd8c3a0,SL=0x4a5160;
  P.box(0,0.2,0,62,0.05,62,0xb8ad9c);P.box(0,0.22,0,26,0.05,26,0xa89c8a);
  // the tower: a brick shaft, a stone band, the clock stage, an open belfry and a slate spire
  P.box(0,0.25,0,9,1.2,9,ST);B.box(0,1.45,0,7,20,7,BR,'brick');P.box(0,21.45,0,7.6,0.6,7.6,ST);
  P.box(0,22.05,0,7,5,7,BR);P.box(0,27.05,0,7.6,0.5,7.6,ST);
  for(const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]])P.box(sx*3,27.55,sz*3,1,4,1,BR);P.box(0,27.55,0,3.4,3,3.4,0x6b6f7a);  // belfry posts, the bell
  P.box(0,31.55,0,7.6,0.5,7.6,ST);P.roof(0,32.05,0,7.2,6,7.2,SL,true);P.box(0,37.6,0,0.25,4,0.25,0x3e444c);G.box(0,41.6,0,0.5,0.5,0.5,0xffd36a);
  for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){const at=d=>[nx*(3.5+d),nz*(3.5+d)],[fx,fz]=at(0.06),[hx,hz]=at(0.14);
    P.box(fx-nx*0.02,22.8,fz-nz*0.02,nx?0.1:3.8,3.8,nx?3.8:0.1,ST);  // a stone surround
    G.box(fx,23,fz,nx?0.08:3.2,3.2,nx?3.2:0.08,0xfff2c8);  // the clock face, lit at night
    P.box(hx,24.5,hz,nx?0.06:0.18,1.3,nx?0.18:0.06,0x24272d);P.box(hx+(nz?0.45:0),24.55,hz+(nx?0.45:0),nx?0.06:0.9,0.16,nx?0.9:0.06,0x24272d);}  // the hands: ten past twelve
  solid(k,0,0,4.5,4.5,38);
  // brick buildings on the corners, three or four floors, shops and flats, slate roofs
  for(const sx of [-1,1])for(const sz of [-1,1]){const x=sx*23,z=sz*23,f=3+(r()*2|0),h=f*3.5,col=pick(NORTH_HOUSE,r);
    B.box(x,0.2,z,13,h,13,col,'brick');P.roof(x,0.2+h,z,13.6,3,13.6,pick(SLATE_COLS,r),r()<0.5,col);solid(k,x,z,6.5,6.5,h+3.4);towerDoor(k,x,z,13,13,f,'brick',col);}
  // market stalls along two sides, and trees, benches and lamps round the middle
  for(const s of [-1,1])for(let i=0;i<3;i++){const x=-9+i*9,z=s*16,c=pick(AWN,r);
    P.box(x,0.25,z,4,0.9,2,0x8a6a45);for(const a of [-1.9,1.9])for(const b of [-0.9,0.9])P.box(x+a,0.25,z+b,0.1,2.4,0.1,0x6b4a2f);
    for(let j=0;j<4;j++)P.box(x-1.5+j,2.65,z,1,0.12,2.6,j%2?0xf4f1ea:c);P.box(x,1.15,z,3.6,0.15,1.6,pick([0xd8362f,0xe8b830,0x7fae4a,0xe86f2d],r));solid(k,x,z,2,1,2.7);}
  for(const [x,z] of [[-16,-8],[16,-8],[-16,8],[16,8],[-8,-24],[8,-24],[-8,24],[8,24]])tree(k,x,z,0.9);
  for(const [x,z,ax] of [[0,9,true],[0,-9,true],[9,0,false],[-9,0,false]])bench(k,x,z,ax);
  for(const [x,z] of [[-12,-12],[12,-12],[-12,12],[12,12]])lamp(k,x,z);
};
export {TOWER_TIERS,DECK_Y,DECK_RAIL,DECK,HOME_B,HOME};

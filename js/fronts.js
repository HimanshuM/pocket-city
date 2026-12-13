/* ---------- building fronts: the ground floor at street level ---------- */
import {shade} from './util.js';
import {SHOP_COLS,posRand,solid} from './world.js';
import {AGLYPH} from './airport.js';
import {trDoorFace,trFace,trMix,trWall} from './trim.js';
/* A building is a box with a picture of a wall on it, the same picture at the pavement as on the tenth floor, and its
   door was a dark slab. bldFront gives a city building a ground floor of its own, baked into the block's props and
   glow meshes (no draw calls; nothing solid but an office's planters):
     a base course  a plinth round the foot of the walls, by the wall's style;
     shops          a shopfront right across the door's wall: piers, and between them one unit (a narrow building),
                    three or five, each its own shop (FR_UNITS: what it sells, a made-up name, a colour): a fascia with
                    the name in lights, a door, display windows on a riser with things in them (frDisplay), maybe a
                    striped awning and a hanging sign. The middle unit is the real one: the door you go in at, the kind
                    its inside is (door.shop); the others are only fronts.
     offices        a glazed lobby front with a reception desk and plants behind it, glass doors under a canopy with
                    a lit soffit, the building's name over them, planters;
     flats          a doorway with a surround and a hood by the wall's style, a painted panelled door, a fanlight, a
                    lamp, the number, an entry panel, a step.
   Windows are a lit panel on the glow mesh (k.G: dull by day, glowing at night) with the things in them on the props
   in front of it, so by night they stand dark against the light. There's no see-through glass in a city block.
   Everything is rolled with posRand from the building's place, never the block's r(), so no layout changes.
   Everything is drawn in the wall's own frame (trFace in js/trim.js: a along the wall from its left end as you face
   it, o out from it), so it works on any of the four walls. */
const FR_OUT=0.13,FR_FRAME=0x2a2e35,FR_GLASS=0x26323e,FR_METAL=0xb9bdc3,FR_CREAM=0xfff3dc,FR_ROOM=0x8a7f6e,FR_ROOM2=0x5f584d,FR_WOOD=0x7b5a3c;
// what a shop unit is: k its kind (the first three are the real shops' kinds: SHOP_KINDS), names for its fascia, tag
// for its hanging sign, col, disp what's in its window (frDisplay), awn: how likely an awning
// (in: the kind of inside a real shop with this front has, SHOP_KINDS in js/world.js: a real door's front is one of its
// kind's; a unit without one is only ever a front)
const FR_UNITS=[
  {k:'grocery',in:'grocery',names:['FRESH MART','GREENS','CORNER SHOP','DAILY MARKET','GROCER'],tag:'FOOD',col:SHOP_COLS.grocery,disp:'crates',awn:0.8},
  {k:'cafe',in:'cafe',names:['CAFE','COFFEE BAR','THE BEAN','ESPRESSO','TEA ROOMS'],tag:'CAFE',col:SHOP_COLS.cafe,disp:'cafe',awn:0.7},
  {k:'clothes',in:'clothes',names:['BOUTIQUE','MODA','THREADS','STYLE CO','OUTFITTERS'],tag:'MODA',col:SHOP_COLS.clothes,disp:'manne',awn:0.4},
  {k:'bakery',in:'grocery',names:['BAKERY','DAILY BREAD','THE CRUST'],tag:'BREAD',col:0xd08a3a,disp:'shelf',goods:[0xd9a35c,0xc98a44,0xe6c07a,0xb87a3c],awn:0.7},
  {k:'books',in:'grocery',names:['BOOKS','PAGE ONE','READERS'],tag:'BOOKS',col:0x2f5d8a,disp:'shelf',goods:[0xb5412f,0x2f6d8a,0xd9b44a,0x4d7a4a,0x6a4a7a,0xe8e2d0],awn:0.3},
  {k:'chemist',in:'grocery',names:['PHARMACY','CHEMIST'],tag:'CHEM',col:0x2e9e8f,disp:'shelf',goods:[0xf2f2ee,0x7fc9c0,0xe8e8e8,0xf0b8b8],awn:0.2},
  {k:'flowers',in:'grocery',names:['FLORIST','BLOOM','PETALS'],tag:'BLOOM',col:0x7a4fa8,disp:'flowers',awn:0.7},
  {k:'barber',names:['BARBER','CUTS','SALON'],tag:'CUTS',col:0x9a2f2f,disp:'chairs',awn:0.3},
  {k:'bank',names:['CITY BANK','UNION BANK','SAVINGS'],tag:'BANK',col:0x2a3f5f,disp:'bank',awn:0},
  {k:'food',in:'cafe',names:['PIZZA','NOODLES','GRILL','DINER','TACOS','FISH BAR'],tag:'EAT',col:0xc23b2a,disp:'cafe',awn:0.6},
  {k:'phones',names:['PHONES','ELECTRO','GADGETS'],tag:'TECH',col:0x30343c,disp:'screens',awn:0.1},
  {k:'laundry',names:['LAUNDRETTE','WASH HOUSE'],tag:'WASH',col:0x3a8fc9,disp:'machines',awn:0.2},
  {k:'pub',in:'cafe',names:['THE RED LION','THE CROWN','THE PLOUGH','THE SWAN','KINGS ARMS','THE BELL','THE ANCHOR'],tag:'INN',col:0x5a2a22,disp:'cafe',awn:0},
  {k:'post',in:'grocery',names:['POST OFFICE'],tag:'POST',col:0xb52a24,disp:'shelf',goods:[0xf2f2ee,0xd9b44a,0xb5412f,0xe8e2d0],awn:0.1},
  {k:'butcher',in:'grocery',names:['BUTCHER','FAMILY BUTCHER'],tag:'MEAT',col:0x8a2430,disp:'shelf',goods:[0xc9605a,0xd98a80,0xb04a48,0xe8d8c8],awn:0.8},
  {k:'outdoor',in:'clothes',names:['COUNTRY WEAR','BOOTS','THE TAILOR'],tag:'WEAR',col:0x4a5a3a,disp:'manne',awn:0.3}];
/* an old town's shops (frShops' old: painted timber fronts, js/townkit.js's high streets): the trades a market town
   has, each with the kind of inside a real one gets (in), names, a word for its hanging sign, what's in its window.
   Its paint is one of FR_PAINTS unless it has a col of its own */
const FR_OLD=[
  {k:'baker',in:'grocery',names:['BAKER','THE BAKERY','DAILY BREAD','BREAD AND CAKES'],tag:'BREAD',disp:'shelf',goods:[0xd9a35c,0xc98a44,0xe6c07a,0xb87a3c],awn:0.7},
  {k:'butcher',in:'grocery',names:['BUTCHER','FAMILY BUTCHER','PORK BUTCHER'],tag:'MEAT',disp:'shelf',goods:[0xc9605a,0xd98a80,0xb04a48,0xe8d8c8],awn:0.8},
  {k:'greengrocer',in:'grocery',names:['GREENGROCER','FRUITERER','FRUIT AND VEG'],tag:'FRUIT',disp:'crates',awn:0.85},
  {k:'grocer',in:'grocery',names:['GENERAL STORES','PROVISIONS','GROCER','VILLAGE STORES'],tag:'STORES',disp:'shelf',goods:[0xd8362f,0xe8c830,0xf2f2ee,0x3a7fc0,0x4d7a4a],awn:0.5},
  {k:'post',in:'grocery',names:['POST OFFICE'],tag:'POST',col:0xa8231f,disp:'shelf',goods:[0xf2f2ee,0xd9b44a,0xb5412f,0xe8e2d0],awn:0.1},
  {k:'chemist',in:'grocery',names:['CHEMIST','APOTHECARY','DISPENSARY'],tag:'CHEMIST',disp:'shelf',goods:[0x3a7fc0,0x4d9a6a,0xb5412f,0xd9b44a,0xf2f2ee],awn:0.2},
  {k:'sweets',in:'grocery',names:['SWEET SHOP','CONFECTIONER','TOFFEE SHOP'],tag:'SWEETS',disp:'shelf',goods:[0xe86aa0,0xe8c830,0xd8362f,0x7fc9c0,0x9a5fd0,0xf2f2ee],awn:0.6},
  {k:'iron',in:'grocery',names:['IRONMONGER','HARDWARE','TOOLS AND SEEDS'],tag:'TOOLS',disp:'shelf',goods:[0x5a5f66,0x8a6a48,0x3a3d42,0xa9a59b,0x7a4b32],awn:0.2},
  {k:'books',in:'grocery',names:['BOOKSELLER','OLD BOOKS','BOOKS AND MAPS'],tag:'BOOKS',disp:'shelf',goods:[0xb5412f,0x2f6d8a,0xd9b44a,0x4d7a4a,0x6a4a7a,0xe8e2d0],awn:0.3},
  {k:'florist',in:'grocery',names:['FLORIST','FLOWERS','SEEDSMAN'],tag:'BLOOMS',disp:'flowers',awn:0.7},
  {k:'fish',in:'grocery',names:['FISHMONGER','FRESH FISH'],tag:'FISH',disp:'shelf',goods:[0xc9d3d9,0x9fb6c4,0xf2f2ee,0xe8a0a0],awn:0.8},
  {k:'dairy',in:'grocery',names:['DAIRY','CHEESEMONGER'],tag:'DAIRY',disp:'shelf',goods:[0xf3e7c0,0xe8c830,0xf2f2ee,0xd9a35c],awn:0.6},
  {k:'teas',in:'cafe',names:['TEA ROOMS','THE COPPER KETTLE','COFFEE HOUSE','THE TEA SHOP'],tag:'TEAS',disp:'cafe',awn:0.5},
  {k:'pub',in:'cafe',names:['THE RED LION','THE CROWN','THE PLOUGH','THE SWAN','KINGS ARMS','THE BELL','THE ANCHOR','THE WHITE HART','THE GEORGE'],tag:'INN',disp:'pub',awn:0},
  {k:'pie',in:'cafe',names:['PIE SHOP','CHOP HOUSE','FISH AND CHIPS'],tag:'PIES',disp:'cafe',awn:0.4},
  {k:'draper',in:'clothes',names:['DRAPER','HABERDASHER','OUTFITTERS','THE TAILOR','MILLINER'],tag:'CLOTH',disp:'manne',awn:0.4},
  {k:'cobbler',in:'clothes',names:['BOOTMAKER','COBBLER','SHOES AND BOOTS'],tag:'BOOTS',disp:'shelf',goods:[0x5a3a22,0x24272c,0x8a5a32,0x3a2a20],awn:0.3},
  {k:'wool',in:'clothes',names:['WOOL SHOP','COUNTRY WEAR','HATTER'],tag:'WOOL',disp:'manne',awn:0.3}];
const FR_PAINTS=[0x1f3d2e,0x5a1f1f,0x1c2a44,0x1e2022,0x1f4a4a,0x40243a,0x3d444a,0x4a3020,0x2f4f3a,0x6a2a2a],FR_GOLD=0xe9c46a;
const FR_OFFICES=['HARBOUR HOUSE','UNION TOWER','MERIDIAN','ATLAS HOUSE','NORTHGATE','CITY POINT','ONE PLAZA','KINGS COURT','THE EXCHANGE','PACIFIC HOUSE','CROWN HOUSE','BAY CENTRE'];
const FR_DOORS=[0x7a1f24,0x1f3552,0x2f5a3c,0x24272c,0x8a5a32,0x1f6a6a,0x5a3a6a,0xd9d2c0];
const FR_PRODUCE=[0xd8362f,0xf08a2a,0x6aa83a,0xe8c830,0x8a3a6a,0xc9e060],FR_BLOOMS=[0xd8362f,0xe86aa0,0xe8b830,0xf2f2f2,0x9a5fd0,0xf08a2a];
const FR_SCREENS=[0x6ec8ff,0xff8a5a,0x9aff9a,0xffe27a,0xd08aff,0xffffff];
// the plinth round a building's foot, by its wall's style: [height, how far out, colour]
const frBase=(fs,col)=>fs==='brick'?[0.55,0.06,0xb9b2a4]:fs==='deco'?[0.7,0.06,0x3d4047]:fs==='glass'?[0.32,0.05,0x4a5058]:fs==='ribbon'?[0.5,0.05,0x9a968c]:
  fs==='house'?[0.4,0.05,0x8a8478]:fs==='classic'?[0.8,0.06,shade(col,0.7)]:fs==='cottage'?[0.42,0.04,0x36363a]:fs==='rubble'?[0.3,0.05,0x8f897e]:fs==='timber'?[0.55,0.06,0x8a8478]:null;  // (a cottage's foot is tarred black)
// the trim a wall's style goes with (piers, surrounds)
const frTrim=(fs,col)=>fs==='brick'?0xcfc8b8:fs==='glass'||fs==='ribbon'?0x4d535b:fs==='timber'?0x4c3d30:fs==='rubble'?0xd8d0c0:trMix(col,0xffffff,0.42);
// drawing on the wall F: blocks, flat faces and lettering in its frame
function frKit(k,F){const {at,n,t}=F,nt=[-t[0],0,-t[2]],UP=[0,1,0],DN=[0,-1,0],P=k.P,G=k.G;
  // a block from a0 to a1 along the wall, y0 to y1, from o0 out to o1; s: its faces (f front, t top, b underside, l, r)
  const slab=(M,a0,a1,y0,y1,o0,o1,col,s='ftlr')=>{
    if(s.includes('f'))M.quad([at(a0,o1,y0),at(a1,o1,y0),at(a1,o1,y1),at(a0,o1,y1)],n,col);
    if(s.includes('t'))M.quad([at(a0,o1,y1),at(a1,o1,y1),at(a1,o0,y1),at(a0,o0,y1)],UP,col);
    if(s.includes('b'))M.quad([at(a0,o0,y0),at(a1,o0,y0),at(a1,o1,y0),at(a0,o1,y0)],DN,col);
    if(s.includes('r'))M.quad([at(a1,o1,y0),at(a1,o0,y0),at(a1,o0,y1),at(a1,o1,y1)],t,col);
    if(s.includes('l'))M.quad([at(a0,o0,y0),at(a0,o1,y0),at(a0,o1,y1),at(a0,o0,y1)],nt,col);};
  const face=(M,a0,a1,y0,y1,o,col)=>M.quad([at(a0,o,y0),at(a1,o,y0),at(a1,o,y1),at(a0,o,y1)],n,col);
  // lettering (AGLYPH: 3 x 5 cells a letter, each row's runs one face), its middle at aM, its foot at y, cells c big
  const text=(M,str,aM,y,o,c,col)=>{let a=aM-(str.length*4-1)*c/2;
    for(const ch of str){const g=AGLYPH[ch];
      if(g)for(let r=0;r<5;r++){let run=-1;for(let cl=0;cl<=3;cl++){const on=cl<3&&g[r*3+cl]==='1';if(on&&run<0)run=cl;
        if(!on&&run>=0){face(M,a+run*c,a+cl*c,y+(4-r)*c,y+(5-r)*c,o,col);run=-1;}}}
      a+=4*c;}};
  return {F,at,n,t,nt,P,G,slab,face,text,ax:F.ax};}
// a thin thing standing in a window (a blob flattened against the wall, whichever way the wall faces)
const frBlob=(K,a,o,y,w,h,th,col,opt)=>{const [x,,z]=K.at(a,o,0);K.P.blob(x,y,z,K.ax?th:w,h,K.ax?w:th,col,opt);};
/* what's in a shop window from s0 to s1 along the wall (its sill at 0.8, its head at 2.8), standing between the lit
   back (o 0.03) and the frame (FR_OUT). rn(j): the unit's own random numbers */
function frDisplay(K,U,s0,s1,rn){const {P,G,slab,face,at}=K,len=s1-s0,pickc=(A,j)=>A[Math.floor(rn(j)*A.length)%A.length],dp=U.disp;
  const shelves=(ys,goods,j0)=>{ys.forEach((y,r)=>{face(P,s0,s1,y,y+0.04,0.06,0x3a332b);const m=Math.min(13,Math.floor(len/0.3));
    for(let i=0;i<m;i++){if(rn(j0+r*17+i)<0.12)continue;const a=s0+(i+0.15)*len/m,gh=0.16+0.2*rn(j0+40+r*17+i);face(P,a,a+len/m*0.72,y+0.04,y+0.04+gh,0.07,pickc(goods,j0+80+r*17+i));}});};
  if(dp==='shelf')shelves([1.02,1.55,2.08],U.goods,10);
  else if(dp==='crates'){const m=Math.max(1,Math.min(7,Math.floor(len/0.55)));  // crates of fruit and vegetables tipped toward the glass, a shelf of tins over them
    for(let i=0;i<m;i++){const a=s0+(i+0.08)*len/m,b=a+len/m*0.84;face(P,a,b,0.8,1.12,0.115,FR_WOOD);
      P.quad([at(a,0.115,1.12),at(b,0.115,1.12),at(b,0.04,1.42),at(a,0.04,1.42)],[K.n[0]*0.7,0.7,K.n[2]*0.7],pickc(FR_PRODUCE,20+i));}
    shelves([1.75,2.2],[0xd8362f,0xe8c830,0xf2f2ee,0x3a7fc0],30);}
  else if(dp==='manne'){const m=Math.max(1,Math.min(3,Math.floor(len/1.25)));  // mannequins on stands
    for(let i=0;i<m;i++){const a=s0+(i+0.5)*len/m,c=pickc([0xd9579a,0x2f5d8a,0xe8e2d0,0x24272c,0xc23b2a,0xe8b830,0x4d7a4a],40+i);
      face(P,a-0.02,a+0.02,0.8,1.05,0.07,0x5d6168);frBlob(K,a,0.075,1.02,0.46,1.0,0.1,c,{seg:6,rings:4,n:2.6,dark:0.85});frBlob(K,a,0.075,2.04,0.18,0.24,0.1,0x4a4640,{seg:5,rings:3,dark:0.9});}}
  else if(dp==='cafe'){const c0=s0+len*0.08,c1=s0+len*0.55;  // a counter with cups, a menu board, hanging lamps
    slab(P,c0,c1,0.8,1.42,0.04,0.11,U.k==='food'?0x8a2f24:FR_WOOD,'ft');for(let i=0;i<3;i++){const a=c0+(i+0.5)*(c1-c0)/3;face(P,a-0.05,a+0.05,1.42,1.52,0.09,0xf2f2ee);}
    if(len>1.6){face(P,c1+0.2,s1-0.1,1.65,2.5,0.05,0x1d2a24);for(let i=0;i<4;i++)face(G,c1+0.3,c1+0.3+(s1-c1-0.5)*(0.5+0.5*rn(50+i)),2.3-i*0.17,2.34-i*0.17,0.06,FR_CREAM);}
    for(let i=0;i<2;i++){const a=c0+(i+0.5)*(c1-c0)/2;face(P,a-0.008,a+0.008,2.3,2.8,0.05,0x24272c);face(G,a-0.09,a+0.09,2.16,2.3,0.06,0xffe9b8);}}
  else if(dp==='flowers'){for(let r=0;r<2;r++){const m=Math.max(1,Math.min(6,Math.floor(len/0.42))),y=0.8+r*0.5,o=0.095-r*0.035;  // buckets of flowers on two steps
      if(r)face(P,s0,s1,y-0.04,y,o-0.01,0x4a4038);
      for(let i=0;i<m;i++){const a=s0+(i+0.5)*len/m;face(P,a-0.08,a+0.08,y,y+0.22,o,0x5a5f66);frBlob(K,a,o,y+0.2,0.3,0.28,0.07,pickc(FR_BLOOMS,60+r*9+i),{seg:5,rings:3,dark:0.8});}}}
  else if(dp==='chairs'){const m=Math.max(1,Math.min(3,Math.floor(len/1.3)));  // a barber's: a mirror and a chair at each place
    for(let i=0;i<m;i++){const a=s0+(i+0.5)*len/m;face(G,a-0.28,a+0.28,1.5,2.4,0.04,0xc9dce6);slab(P,a-0.24,a+0.24,0.8,1.3,0.04,0.11,0x7a1f24,'ft');face(P,a-0.2,a+0.2,1.3,1.85,0.06,0x8a2a2e);}}
  else if(dp==='pub'){face(G,s0,s1,0.8,1.72,0.04,0xb5ac92);face(P,s0,s1,1.72,1.78,0.05,0xc9a84a);  // frosted glass below a brass rail, lamps over it
    for(let i=0,m=Math.max(1,Math.floor(len/1.2));i<m;i++){const a=s0+(i+0.5)*len/m;face(P,a-0.008,a+0.008,2.36,2.8,0.05,0x24272c);face(G,a-0.1,a+0.1,2.2,2.36,0.06,0xffdf9a);}}
  else if(dp==='bank'){face(G,s0,s1,0.8,1.95,0.04,0xc5d0d6);face(P,s0,s1,1.95,2.0,0.05,FR_METAL);  // frosted glass, a cash machine
    if(len>1.5){const a=s0+0.25;slab(P,a,a+0.8,0.8,2.2,0.03,0.11,0x4d535b,'ftlr');face(G,a+0.14,a+0.66,1.45,1.85,0.115,0x7fd0ff);face(P,a+0.2,a+0.6,1.15,1.35,0.115,0x24272c);}}
  else if(dp==='screens'){face(P,s0,s1,0.8,2.8,0.04,0x15181d);const m=Math.max(1,Math.min(6,Math.floor(len/0.72)));  // lit screens on a dark wall
    for(let r=0;r<2;r++)for(let i=0;i<m;i++){const a=s0+(i+0.12)*len/m;face(G,a,a+len/m*0.76,1.05+r*0.75,1.05+r*0.75+0.42,0.05,pickc(FR_SCREENS,70+r*9+i));}}
  else if(dp==='machines'){const m=Math.max(1,Math.min(6,Math.floor(len/0.72)));  // a row of washing machines
    for(let i=0;i<m;i++){const a=s0+(i+0.07)*len/m,b=a+len/m*0.86,c=(a+b)/2;slab(P,a,b,0.8,1.62,0.04,0.105,0xe6e8ea,'ft');
      const p=at(c,0.105,1.18),q=at(c,0.12,1.18);P.tube(p[0],p[1],p[2],q[0],q[1],q[2],0.2,0.2,0x2a3038,8);}}}
// a glazed door in a frame from d0 to d1 (leaves: 1 or 2), up to yh; a lit pane over it to yt
function frGlassDoor(K,d0,d1,yh,yt,frame,room){const {P,G,slab,face}=K,j=0.07,y0=0.2,mid=(d0+d1)/2,two=d1-d0>1.5;
  slab(P,d0,d0+j,y0,yt,0,FR_OUT,frame,'fr');slab(P,d1-j,d1,y0,yt,0,FR_OUT,frame,'fl');slab(P,d0+j,d1-j,yh,yh+0.07,0,FR_OUT,frame,'fb');
  face(P,d0+j,d1-j,y0,yh,0.04,FR_GLASS);face(P,d0+j,d1-j,y0,y0+0.22,0.05,frame);face(G,d0+j,d1-j,yh+0.07,yt,0.04,room);
  if(two)face(P,mid-0.03,mid+0.03,y0,yh,0.055,frame);
  for(const a of two?[mid-0.12,mid+0.12]:[d1-j-0.14])slab(P,a-0.02,a+0.02,1.0,1.45,0.05,0.1,FR_METAL,'flr');  // handles
  slab(P,d0-0.08,d1+0.08,y0,y0+0.035,0,0.4,0x8d8a84,'ftlr');}  // the threshold
// an awning from u0 to u1: striped canvas sloping out over the pavement, a valance along its edge
function frAwning(K,u0,u1,cA,cB){const {P,face,at,n,t}=K,ya=2.93,yb=2.48,o0=FR_OUT,o1=1.3,m=Math.max(3,Math.round((u1-u0)/0.62)),nn=[n[0]*0.35,0.94,n[2]*0.35];
  for(let q=0;q<m;q++){const a=u0+(u1-u0)*q/m,b=u0+(u1-u0)*(q+1)/m,cc=q&1?cB:cA;
    P.quad([at(a,o1,yb),at(b,o1,yb),at(b,o0,ya),at(a,o0,ya)],nn,cc);face(P,a,b,yb-0.2,yb,o1,cc);}
  P.quad([at(u0,o0,ya),at(u1,o0,ya),at(u1,o1,yb),at(u0,o1,yb)],[0,-1,0],shade(cA,0.6));  // its underside
  P.quad([at(u1,o1,yb),at(u1,o0,yb),at(u1,o0,ya),at(u1,o0,ya)],t,shade(cA,0.8));P.quad([at(u0,o0,yb),at(u0,o1,yb),at(u0,o0,ya),at(u0,o0,ya)],K.nt,shade(cA,0.8));}  // (its ends)
/* one old shop: painted timber from l0 (its left pilaster's edge; the unit itself is u0 to u1, and it draws the pilaster
   at its right end too if endR). Pilasters with a console under a cornice, a fascia board with the name in gold, a
   panelled half-glazed door in the middle under a fanlight, small-paned windows on panelled risers with a lamp
   hanging in each, maybe an awning, lamps on swan necks over the fascia, a painted sign on an iron bracket */
function frOldUnit(k,K,U,l0,u0,u1,rn,endR){const {P,G,slab,face,text,at,t}=K,y0=0.2,mid=(u0+u1)/2,pw=u0-l0,paint=U.col||FR_PAINTS[Math.floor(rn(1)*FR_PAINTS.length)],dk=shade(paint,0.68);
  const pale=!U.col&&rn(2)<0.2,fc=pale?0xe6dcc0:paint,lc=pale?shade(paint,0.95):rn(9)<0.7?FR_GOLD:FR_CREAM,name=U.names[Math.floor(rn(0)*U.names.length)],IR=0x1e2022;
  const pil=a=>{slab(P,a,a+pw,y0,2.92,0,FR_OUT+0.05,paint,'flr');slab(P,a-0.02,a+pw+0.02,y0,y0+0.32,0,FR_OUT+0.09,dk,'ftlr');slab(P,a,a+pw,2.92,3.47,0,FR_OUT+0.17,paint,'fblr');};
  pil(l0);if(endR)pil(u1);
  slab(P,u0,u1,2.95,3.47,0,FR_OUT+0.02,fc,'fb');slab(P,l0-0.04,u1+(endR?pw:0)+0.04,3.47,3.55,0,FR_OUT+0.2,dk,'ftblr');
  const c=Math.min(0.075,(u1-u0-0.4)/(name.length*4-1));text(G,name,mid,3.21-2.5*c,FR_OUT+0.032,c,lc);
  // the door
  const d0=mid-0.5,d1=mid+0.5,leaf=rn(3)<0.5?paint:shade(paint,1.5);
  slab(P,d0-0.07,d0,y0,2.82,0,FR_OUT,paint,'fr');slab(P,d1,d1+0.07,y0,2.82,0,FR_OUT,paint,'fl');slab(P,d0,d1,2.26,2.33,0,FR_OUT,paint,'fb');
  face(P,d0,d1,y0,2.26,0.04,leaf);for(const s of [-1,1])face(P,mid+s*0.24-0.17,mid+s*0.24+0.17,y0+0.14,y0+0.92,0.048,shade(leaf,0.75));
  face(G,d0+0.12,d1-0.12,y0+1.08,y0+1.94,0.048,FR_ROOM);face(P,mid-0.015,mid+0.015,y0+1.08,y0+1.94,0.054,leaf);face(P,d0+0.12,d1-0.12,y0+1.5,y0+1.53,0.054,leaf);
  slab(P,d1-0.16,d1-0.11,1.18,1.3,0.045,0.09,0xc9a84a,'flr');face(P,mid-0.13,mid+0.13,y0+0.98,y0+1.02,0.05,0xc9a84a);
  face(G,d0,d1,2.33,2.82,0.04,FR_ROOM);slab(P,d0-0.1,d1+0.1,y0,y0+0.05,0,0.4,0x9a968c,'ftlr');
  // the windows either side
  for(const [s0,s1] of [[u0,d0-0.07],[d1+0.07,u1]]){const len=s1-s0;if(len<0.6)continue;
    slab(P,s0,s1,y0,0.78,0,FR_OUT+0.04,paint,'ft');for(let i=0,m=Math.max(1,Math.round(len/0.9));i<m;i++)face(P,s0+(i+0.1)*len/m,s0+(i+0.9)*len/m,y0+0.12,0.66,FR_OUT+0.045,dk);
    slab(P,s0-0.02,s1+0.02,0.78,0.84,0,FR_OUT+0.1,dk,'ftb');face(G,s0,s1,0.84,2.2,0.03,FR_ROOM);face(G,s0,s1,2.2,2.82,0.03,FR_ROOM2);
    if(U.disp!=='pub'){const a=(s0+s1)/2;face(P,a-0.008,a+0.008,2.62,2.82,0.05,IR);face(G,a-0.09,a+0.09,2.46,2.62,0.055,0xffdf9a);}
    frDisplay(K,U,s0+0.1,s1-0.1,rn);
    slab(P,s0,s1,2.8,2.95,0,FR_OUT+0.06,paint,'fb');const m=Math.max(2,Math.round(len/0.55));
    for(let q=0;q<=m;q++){const a=s0+len*q/m;slab(P,Math.max(s0,a-0.025),Math.min(s1,a+0.025),0.84,2.8,0.03,FR_OUT+0.06,paint,q===0||q===m?'flr':'f');}
    for(const y of [1.48,2.14])face(P,s0,s1,y,y+0.04,FR_OUT+0.06,paint);}
  const awn=rn(5)<U.awn;if(awn)frAwning(K,u0,u1,rn(6)<0.5?paint:trMix(paint,0xffffff,0.25),0xf1ede2);
  // lamps over the fascia
  for(const a of u1-u0>5?[u0+(u1-u0)*0.25,u0+(u1-u0)*0.75]:[mid]){slab(P,a-0.014,a+0.014,3.66,3.69,0,0.44,IR,'ftb');slab(P,a-0.09,a+0.09,3.56,3.67,0.36,0.54,IR,'ftblr');face(G,a-0.05,a+0.05,3.5,3.56,0.5,0xffe9b8);}
  // the hanging sign: a bar and a stay of iron, a painted board with an emblem and a word
  if(U.k==='pub'||rn(7)<0.7){const ab=rn(8)<0.5?l0+pw/2:u1-0.1,c0=at(ab,0.66,0),ec=[FR_GOLD,0xb52a24,0xf1ede2,0x2f6a3f,0x2a4f8a][Math.floor(rn(10)*5)];
    slab(P,ab-0.018,ab+0.018,4.52,4.56,0,1.08,IR,'ftb');P.quad([at(ab,0.04,4.1),at(ab,0.8,4.5),at(ab,0.8,4.54),at(ab,0.04,4.14)],t,IR);P.quad([at(ab,0.8,4.5),at(ab,0.04,4.1),at(ab,0.04,4.14),at(ab,0.8,4.54)],K.nt,IR);
    for(const s of [1,-1]){const B=frKit(k,trWall(c0[0]+t[0]*0.025*s,c0[2]+t[2]*0.025*s,t[0]*s,t[2]*s,0.72)),cs=Math.min(0.04,0.6/(U.tag.length*4-1));
      B.face(P,0,0.72,3.62,4.46,0,FR_GOLD);B.face(P,0.04,0.68,3.66,4.42,0.004,paint);B.text(G,U.tag,0.36,3.74,0.012,cs,FR_GOLD);
      P.tube(...B.at(0.36,0.006,4.14),...B.at(0.36,0.02,4.14),0.16,0.16,ec,8);}
    for(const o of [0.4,0.92])face(P,ab-0.01,ab+0.01,4.46,4.52,o,IR);}
  return {k:U.k,name,paint};}  // (what the inside needs to match: js/oldshops.js)
// a shopfront across the wall K.F, its middle unit the real shop (dr.shop)
// (unit: the kind the real shop's front must be, e.g. 'pub'; old: an old town's painted timber fronts and trades, FR_OLD)
function frShops(k,K,dr,fs,col,sx,sz,unit,old){const {P,G,slab,face,text,at,n,t}=K,L=K.F.L,nu=L<10.5?1:L<19.5?3:5,pier=0.32,W=(L-pier)/nu,y0=0.2,trim=frTrim(fs,col);
  const fam=FR_UNITS.filter(U=>unit?U.k===unit:U.in===dr.shop),real=FR_UNITS.indexOf(fam[Math.floor(posRand(sx,sz,303)*fam.length)]||FR_UNITS[0]),base=Math.floor(posRand(sx,sz,301)*FR_UNITS.length),step=[1,5,7,11][Math.floor(posRand(sx,sz,302)*4)];
  if(old){const fo=unit?FR_OLD.filter(U=>U.k===unit):FR_OLD,ro=FR_OLD.indexOf(fo[Math.floor(posRand(sx,sz,303)*fo.length)]||FR_OLD[0]);
    for(let i=0;i<nu;i++){const rn=j=>posRand(sx+i*5.13+j*0.371,sz-i*2.9+j*1.31,320+j),mine=i===(nu-1)/2;let ui=mine?ro:(base+i*step)%FR_OLD.length;if(!mine&&ui===ro)ui=(ui+1)%FR_OLD.length;
      const made=frOldUnit(k,K,FR_OLD[ui],i*W,i*W+pier,(i+1)*W,rn,i===nu-1);if(mine){dr.old=made;dr.shop=FR_OLD[ui].in;}}  // (any trade: its inside is its own, js/oldshops.js; dr.shop only colours its dot on the minimap)
    return;}
  for(let i=0;i<=nu;i++)slab(P,i*W,i*W+pier,y0,3.52,0,FR_OUT+0.04,trim,'flr');  // piers
  for(let i=0;i<nu;i++){const rn=j=>posRand(sx+i*5.13+j*0.371,sz-i*2.9+j*1.31,320+j),mine=i===(nu-1)/2;
    let ui=mine?real:(base+i*step)%FR_UNITS.length;if(!mine&&ui===real)ui=(ui+1)%FR_UNITS.length;
    const U=FR_UNITS[ui],u0=i*W+pier,u1=(i+1)*W,mid=(u0+u1)/2,name=U.names[Math.floor(rn(0)*U.names.length)],dark=rn(1)<0.35;
    const fc=dark?0x24272c:shade(U.col,0.82),lc=dark?trMix(U.col,0xffffff,0.45):FR_CREAM,frame=dark?shade(U.col,0.6):rn(2)<0.5?FR_FRAME:shade(U.col,0.5);
    // the fascia and the name in lights
    slab(P,u0,u1,2.95,3.52,0,FR_OUT,fc,'ftb');const c=Math.min(0.085,(u1-u0-0.5)/(name.length*4-1));text(G,name,mid,3.235-2.5*c,FR_OUT+0.012,c,lc);
    // the door: the real shop's in the middle of its unit, two leaves; the others' at one side
    const dw=mine&&W>5?2.1:1.05,d0=mine?mid-dw/2:rn(3)<0.5?u0:u1-dw,d1=d0+dw;frGlassDoor(K,d0,d1,2.32,2.95,frame,FR_ROOM);
    // the windows either side of it: a riser, the lit room behind, what's on show, a frame with uprights
    for(const [s0,s1] of [[u0,d0],[d1,u1]]){if(s1-s0<0.7)continue;
      slab(P,s0,s1,y0,0.8,0,FR_OUT,rn(4)<0.5?shade(U.col,0.55):0x3a3d42,'ft');face(G,s0,s1,0.8,2.15,0.03,U.disp==='screens'?0x30343c:FR_ROOM);face(G,s0,s1,2.15,2.82,0.03,U.disp==='screens'?0x30343c:FR_ROOM2);  // (dimmer up under the ceiling)
      if(U.disp!=='bank'&&U.disp!=='screens')face(G,s0+0.25,s1-0.25,2.7,2.76,0.04,0xffffff);  // a strip light
      frDisplay(K,U,s0+0.1,s1-0.1,rn);
      slab(P,s0,s1,2.82,2.95,0,FR_OUT,frame,'fb');const m=Math.max(1,Math.round((s1-s0)/1.7));
      for(let q=0;q<=m;q++){const a=s0+(s1-s0)*q/m;slab(P,Math.max(s0,a-0.03),Math.min(s1,a+0.03),0.8,2.82,0.03,FR_OUT,frame,'flr');}}
    if(rn(5)<U.awn)frAwning(K,u0,u1,U.col,rn(6)<0.6?0xf1ede2:shade(U.col,0.72));
    // a sign hanging out over the pavement above the fascia, read from along the street
    if(rn(7)<0.6){const ab=rn(8)<0.5?u0+0.12:u1-0.12,c0=at(ab,0.62,0),bc=dark?shade(U.col,0.85):0x24272c;slab(P,ab-0.02,ab+0.02,4.36,4.4,0,1.08,FR_FRAME,'ftb');
      for(const s of [1,-1]){const B=frKit(k,trWall(c0[0]+t[0]*0.03*s,c0[2]+t[2]*0.03*s,t[0]*s,t[2]*s,0.84)),cs=Math.min(0.05,0.7/(U.tag.length*4-1));
        B.face(P,0,0.84,3.72,4.36,0,bc);B.face(P,0.03,0.81,3.75,4.33,0.004,shade(U.col,0.9));B.text(G,U.tag,0.42,4.04-2.5*cs,0.012,cs,FR_CREAM);}}}}
// an office building's entrance: a glazed lobby, doors under a canopy, the building's name, planters
function frOffice(k,K,fs,col,sx,sz){const {P,G,slab,face,text,at}=K,L=K.F.L,y0=0.2,mid=L/2,gw=Math.min(L-1.2,10),a0=mid-gw/2,a1=mid+gw/2,trim=frTrim(fs,col),yt=3.08;
  const name=FR_OFFICES[Math.floor(posRand(sx,sz,340)*FR_OFFICES.length)],room=0x7d868a,room2=0x565e62;
  slab(P,a0,a0+0.34,y0,3.52,0,0.2,trim,'flr');slab(P,a1-0.34,a1,y0,3.52,0,0.2,trim,'flr');slab(P,a0+0.34,a1-0.34,yt,3.52,0,0.2,trim,'fb');  // the portal
  frGlassDoor(K,mid-1.1,mid+1.1,2.4,yt,FR_METAL,room);
  for(const [s0,s1,sg] of [[a0+0.34,mid-1.1,-1],[mid+1.1,a1-0.34,1]]){if(s1-s0<0.5)continue;  // the lobby's glass either side: a desk, plants
    face(G,s0,s1,y0,2.4,0.03,room);face(G,s0,s1,2.4,yt,0.03,room2);face(G,s0+0.2,s1-0.2,2.86,2.92,0.04,0xffffff);
    if(sg<0&&s1-s0>2){slab(P,s0+0.3,s1-0.5,y0,1.25,0.04,0.11,0x5a4a3a,'ft');face(P,s0+0.3,s1-0.5,1.25,1.3,0.11,0xd9d2c4);}
    else if(s1-s0>1.2){const a=(s0+s1)/2;face(P,a-0.16,a+0.16,y0,0.62,0.09,0x4a4f57);frBlob(K,a,0.08,0.6,0.5,0.95,0.09,0x3f7a3a,{seg:6,rings:4,dark:0.75});}
    face(P,s0,s1,2.4,2.47,0.07,FR_METAL);const m=Math.max(1,Math.round((s1-s0)/1.5));
    for(let q=0;q<=m;q++){const a=s0+(s1-s0)*q/m;slab(P,Math.max(s0,a-0.03),Math.min(s1,a+0.03),y0,yt,0.03,0.09,FR_METAL,'flr');}}
  // the canopy, lit underneath
  slab(P,mid-2.4,mid+2.4,2.9,3.22,0.2,1.9,0x30343b,'ftblr');G.quad([at(mid-2.1,0.4,2.895),at(mid+2.1,0.4,2.895),at(mid+2.1,1.7,2.895),at(mid-2.1,1.7,2.895)],[0,-1,0],0xfff1d0);
  const c=Math.min(0.046,4.4/(name.length*4-1));text(G,name,mid,3.06-2.5*c,1.912,c,FR_CREAM);  // (its name along the canopy's edge)
  for(const s of [-1,1]){const a=mid+s*Math.min(2.9,gw/2-0.6),[x,,z]=at(a,0.5,0);  // planters either side
    P.box(x,y0,z,0.62,0.52,0.62,0x565b63);P.blob(x,0.66,z,0.74,0.62,0.74,0x3f7a3a,{seg:7,rings:4,lump:0.12,dark:0.7});solid(k,x,z,0.31,0.31,1.2);}}
// the door of a block of flats: a surround and a hood by the wall's style, a painted door, a fanlight, a lamp, the number
function frFlats(k,K,fs,col,sx,sz){const {P,G,slab,face,text}=K,y0=0.2,mid=K.F.L/2,trim=frTrim(fs,col),rn=j=>posRand(sx+j*0.71,sz-j*1.9,350+j);
  const dc=FR_DOORS[Math.floor(rn(0)*FR_DOORS.length)],hw=0.64,yd=2.36,yf=2.78,plain=fs==='glass'||fs==='ribbon',jw=plain?0.1:fs==='deco'?0.34:0.24,jo=plain?0.08:0.15,yh=yf+(plain?0.1:0.36);
  slab(P,mid-hw-jw,mid-hw,y0,yf,0,jo,trim,'flr');slab(P,mid+hw,mid+hw+jw,y0,yf,0,jo,trim,'flr');slab(P,mid-hw-jw,mid+hw+jw,yf,yh,0,jo+0.02,trim,'ftblr');  // the surround
  if(fs==='deco'){for(const s of [-1,1])slab(P,mid+s*(hw+jw+0.2)-0.1,mid+s*(hw+jw+0.2)+0.1,y0,yh+0.5,0,0.1,trim,'ftlr');slab(P,mid-0.5,mid+0.5,yh,yh+0.3,0,jo,trim,'ftlr');}  // (fins, a stepped top)
  // the hood over it
  if(plain)slab(P,mid-1.5,mid+1.5,yh,yh+0.1,0,1.25,0x3a3f47,'ftblr');
  else if(fs==='classic'){slab(P,mid-hw-jw-0.14,mid+hw+jw+0.14,yh,yh+0.12,0,0.36,trim,'ftblr');slab(P,mid-hw-jw-0.06,mid+hw+jw+0.06,yh+0.12,yh+0.2,0,0.26,trim,'ftlr');}
  else if(fs!=='deco'){slab(P,mid-hw-jw-0.2,mid+hw+jw+0.2,yh,yh+0.1,0,0.62,trim,'ftblr');for(const s of [-1,1]){const a=mid+s*(hw+jw+0.06);slab(P,a-0.05,a+0.05,yh-0.4,yh,0,0.4,trim,'fblr');}}
  // the door: panels, a brass handle and letter slot; a fanlight over it; a step
  face(P,mid-hw,mid+hw,y0,yd,0.04,dc);for(const [a,b,c,d] of [[-0.5,-0.07,0.42,1.12],[0.07,0.5,0.42,1.12],[-0.5,-0.07,1.28,2.12],[0.07,0.5,1.28,2.12]])face(P,mid+a,mid+b,y0+c,y0+d,0.048,shade(dc,0.8));
  slab(P,mid+0.5,mid+0.56,1.2,1.36,0.045,0.09,0xc9a84a,'flr');face(P,mid-0.16,mid+0.16,1.22,1.27,0.05,0xc9a84a);
  slab(P,mid-hw,mid+hw,yd,yd+0.06,0,jo,trim,'fb');face(G,mid-hw,mid+hw,yd+0.06,yf,0.04,0xe6d7b0);face(P,mid-0.02,mid+0.02,yd+0.06,yf,0.05,trim);
  slab(P,mid-hw-jw-0.15,mid+hw+jw+0.15,y0,y0+0.05,0,0.55,0x9a968c,'ftlr');
  // a lamp, the number on a plate, an entry panel
  const la=mid-hw-jw-0.34;slab(P,la-0.07,la+0.07,2.25,2.5,0,0.16,0x24272c,'ftblr');face(G,la-0.05,la+0.05,2.05,2.25,0.1,0xffe9b8);slab(G,la-0.05,la+0.05,2.05,2.25,0.05,0.1,0xffe9b8,'lr');
  const num=String(1+Math.floor(rn(1)*160)),pa=mid+hw+jw+0.3;face(P,pa-0.17,pa+0.17,1.7,1.95,0.015,0x24272c);text(G,num,pa,1.76,0.025,0.026,FR_CREAM);
  face(P,pa-0.1,pa+0.1,1.2,1.55,0.02,0xa9aeb4);for(let i=0;i<4;i++)face(P,pa-0.06,pa+0.06,1.24+i*0.075,1.28+i*0.075,0.026,0x3a3f47);}
// the base course round the box w x d at (px, pz)
function frPlinth(P,px,pz,w,d,fs,col){const base=frBase(fs,col);if(!base)return;const [h,out,c]=base;
  for(let f=0;f<4;f++){const {at,L,n}=trFace(px,pz,w,d,f);
    P.quad([at(-out,out,0.2),at(L+out,out,0.2),at(L+out,out,0.2+h),at(-out,out,0.2+h)],n,c);P.quad([at(-out,out,0.2+h),at(L+out,out,0.2+h),at(L,0,0.2+h),at(0,0,0.2+h)],[0,1,0],shade(c,1.1));}}
/* the ground floor of one city building: the box w x d round (px, pz) in block k, its wall style fs and colour col,
   dr its door (towerDoor in js/world.js, which calls this: the door is in the middle of the wall trDoorFace gives) */
function bldFront(k,px,pz,w,d,floors,fs,col,dr){
  if(k.keep&&!k.keep(px-w/2,pz-d/2,px+w/2,pz+d/2,0.2+floors*3.5))return;  // (not built under the metro: js/metro.js)
  const P=k.P,sx=k.ox+px,sz=k.oz+pz,front=trDoorFace(px,pz);
  frPlinth(P,px,pz,w,d,fs,col);
  const K=frKit(k,trFace(px,pz,w,d,front));
  if(dr.kind==='shop')frShops(k,K,dr,fs,col,sx,sz);else if(dr.kind==='office')frOffice(k,K,fs,col,sx,sz);else frFlats(k,K,fs,col,sx,sz);}
export {FR_OUT,FR_FRAME,FR_GLASS,FR_METAL,FR_CREAM,FR_ROOM,FR_ROOM2,FR_WOOD,FR_UNITS,FR_OFFICES,FR_DOORS,FR_PRODUCE,FR_BLOOMS,FR_SCREENS,
  frBase,frTrim,frPlinth,frKit,FR_OLD,FR_PAINTS,FR_GOLD,frAwning,frOldUnit,frBlob,frDisplay,frGlassDoor,frShops,frOffice,frFlats,bldFront};

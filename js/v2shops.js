/* ---------- world v2: walk-in shops in Sunset Cay's town ---------- */
import {$,CH,HAIRS,PANTS,R0,SHIRTS,SKINS,clamp,hash2,pick,rng,shade} from './util.js';
import {detailed} from './visuals.js';
import {cafeCup,prepareRoom,roomFloor,shelfRow,counterDetail} from './shoproom.js';
import {chunks} from './world.js';
import {oBoxMake} from './collision.js';
import {drawCrowd,makeCrowd,makePed,sitPose,standPose} from './people.js';
import {signText} from './depots.js';
import {player} from './player.js';
import {keys} from './input.js';
import {setTK_AT} from './flights.js';
import {toast} from './save.js';
import {seat} from './seats.js';
import {TW_BLD} from './v2town.js';
import {upFloor} from './index.js';  // (files loaded later: index.js runs every module in order)
// Every shop in the harbour town (js/v2town.js, B.shop) has a real ground floor you walk into: no door to press E
// at, no fade. It's built with the rest of its tile (in the building's own frame, front +z: shopDraw), so it's there
// from afar and costs no extra draw calls beyond the tile's indoor mesh (k.I: no shadows fall on it, so a room
// under the floors above isn't dark) and its glass (k.GL):
//   - walls with a doorway and big windows at the front (glass you see through both ways), a floor (the plinth's
//     top, SH_FLOOR above it: twFloor says where you stand), a ceiling with lights (glowing panels, and a night light
//     in k.hlamps), the floors above solid only from SH_CEIL up;
//   - a counter across the back with the staff behind it (and seated customers: B.ppl, still people drawn as one
//     instanced crowd for the shops within SF_SEE of the camera, updateShopFolk; baked ones cost ~730 triangles each) and
//     what the shop sells (shopPlan: its kind from SHOP_DEF): café tables with chairs (seats you can sit on, some
//     taken by baked customers), shelves of goods, clothes rails, surfboards, bikes, buckets of flowers;
//   - E at the counter (nearCounter) opens its menu (the tickets card, TK_AT 'shop'): what it sells and the price,
//     paid from your purse (WALLET, kept in the browser), into your bag.
// The ground under a shop is cut down to its floor (twCut, in v2H), so the hill behind never pokes up through it.
// People in the town walk in, go to the counter or browse, and walk out again (js/v2folk.js, B.plan's spots).
const SH_WALL=0.25,SH_CEIL=3.3,SH_FLOOR=0.02,SH_DOOR=1.4;
const SHOP_DEF={
  CAFE:{kind:'cafe',floor:0xb08a5e,items:[['Flat white',3.2,'A flat white, nice and hot.'],['Pot of tea',2.8,'A pot of tea for one.'],['Croissant',2.5,'A warm croissant, flaky and buttery.'],['Carrot cake',3.8,'A slice of carrot cake.']]},
  TAVERN:{kind:'cafe',floor:0x7a5a3c,items:[['Pint of ale',4.6,'A pint of the island ale.'],['Cider',4.4,'A cold cider.'],['Lemonade',2.2,'A glass of lemonade.'],["Ploughman's lunch",9,"A ploughman's lunch with crusty bread."]]},
  PIZZA:{kind:'cafe',floor:0xc9b9a0,items:[['Margherita',9,'A margherita, straight from the oven.'],['Slice to go',3.5,'A slice to go.'],['Garlic bread',4,'Garlic bread, still sizzling.'],['Lemon soda',2,'A lemon soda.']]},
  'FISH BAR':{kind:'cafe',floor:0xd9d4c4,items:[['Fish and chips',8.5,'Fish and chips, wrapped in paper.'],['Chips',3.2,'A cone of chips with salt and vinegar.'],['Mushy peas',1.8,'A pot of mushy peas.'],['Battered sausage',3.5,'A battered sausage.']]},
  'ICE CREAM':{kind:'counter',floor:0xf0e6ec,items:[['One scoop',2.5,'One scoop of strawberry in a cone.'],['Two scoops',3.8,'Two scoops: mint and chocolate.'],['Knickerbocker glory',6.5,'A knickerbocker glory, with a long spoon.'],['Ice lolly',1.8,'An orange ice lolly.']]},
  BAKERY:{kind:'counter',floor:0xd8c8ae,items:[['Sourdough loaf',4.5,'A sourdough loaf, still warm.'],['Cinnamon bun',2.6,'A sticky cinnamon bun.'],['Sausage roll',2.9,'A sausage roll.'],['Baguette',2.2,'A crusty baguette.']]},
  DELI:{kind:'counter',floor:0xcfc6b4,items:[['Olives',4,'A tub of olives.'],['Cheese board',9.5,'A cheese board for two.'],['Baguette sandwich',5.2,'A baguette sandwich, made to order.'],['Smoked salmon',7.8,'A pack of smoked salmon.']]},
  FLORIST:{kind:'flowers',floor:0xd2d8c8,items:[['Bunch of tulips',8,'A bunch of tulips, wrapped in paper.'],['Single rose',3,'A single red rose.'],['Potted fern',12,'A potted fern.'],['Sunflowers',9,'An armful of sunflowers.']]},
  BOOKS:{kind:'shelves',floor:0x9a7a5a,items:[['Island guide',9.99,'A guide to Sunset Cay.'],['Paperback novel',8.99,'A paperback for the beach.'],['Map of the cay',4.5,'A folding map of the cay.'],['Newspaper',1.5,"Today's paper."]]},
  CHEMIST:{kind:'shelves',floor:0xe6e8ea,items:[['Sun cream',7.5,'A bottle of sun cream, factor 30.'],['Plasters',2.8,'A box of plasters.'],['Toothbrush',2.2,'A toothbrush.'],['Aspirin',3,'A packet of aspirin.']]},
  GROCER:{kind:'shelves',floor:0xd4d0c6,items:[['Apples',2.4,'A bag of apples.'],['Bananas',1.6,'A bunch of bananas.'],['Bottle of water',1,'A bottle of water.'],['Loaf of bread',1.8,'A loaf of bread.']]},
  GIFTS:{kind:'shelves',floor:0xe2d6c6,items:[['Postcard',1.2,'A postcard of the harbour.'],['Fridge magnet',3.5,'A Sunset Cay fridge magnet.'],['Snow globe',12,'A snow globe with a tiny ferry in it.'],['Seashell box',8,'A little box covered in seashells.']]},
  HARDWARE:{kind:'shelves',floor:0xbab6ae,items:[['Torch',9,'A torch.'],['Rope',6,'Ten metres of rope.'],['Fishing line',4.5,'A spool of fishing line.'],['Screwdriver',5,'A screwdriver.']]},
  BOUTIQUE:{kind:'rails',floor:0xe8e0d4,items:[['Sun hat',22,'A straw sun hat.'],['Linen shirt',38,'A linen shirt.'],['Summer dress',45,'A summer dress.'],['Scarf',18,'A silk scarf.']]},
  'SURF SHOP':{kind:'surf',floor:0xc8b890,items:[['Surf wax',6,'A bar of surf wax.'],['Sunglasses',24,'A pair of sunglasses.'],['Beach towel',15,'A striped beach towel.'],['Bodyboard',45,'A bodyboard.']]},
  BIKES:{kind:'bikes',floor:0xa8aab0,items:[['Bike bell',6,'A bike bell. Ding!'],['Water bottle',8,'A water bottle.'],['Cycle helmet',35,'A cycle helmet.'],['Puncture kit',5,'A puncture repair kit.']]}};
const GOODS=[0xd94141,0x3f7fd9,0xf2b33d,0x3fae6a,0x8a5cd6,0xe86f2d,0xf4f1ea,0x2b5d9a,0xe86fa0,0x6a4a2a];
const SH_WALL_IN=0xf1ebdf,SH_WOOD=0x8a6440,SH_DARK=0x3e444c;
const shops=()=>TW_BLD.filter(B=>B.shop);
// a shop's layout in its own frame (u across, v from the back (-d/2) to the front (+d/2)), worked out once
// st: the stairs up (and down to a cellar, B.bs), a strip along the side wall away from the door: u0..u1 across, a flight
// from the front (vB, a floor's height) to the back (vT, the next floor's); the floor above has a hole over its back
// part (vT..vH), where the flight below comes within head height (js/v2upstairs.js)
const BSMT_SHOPS=['TAVERN','BOOKS','DELI','HARDWARE','BAKERY','GIFTS','GROCER','CHEMIST'];
function shopPlan(B){if(B.plan)return B.plan;const def=SHOP_DEF[B.shop[0]]||SHOP_DEF.GIFTS,iw=B.w/2-SH_WALL,id=B.d/2-SH_WALL,dx=clamp(B.door,-B.w/2+1.2,B.w/2-1.2);
  let st=null;if(B.d>=7.6&&B.w>=5.8){const sg=dx>0.3?-1:1,vB=id-1.0,vT=vB-5.4;st={sg,u0:sg>0?iw-1.05:-iw,u1:sg>0?iw:-iw+1.05,vB,vT,vH:vB-0.4*(vB-vT)};}
  B.st=st;B.bs=!!st&&BSMT_SHOPS.includes(B.shop[0])&&Math.abs(Math.floor(B.x*3+B.z*7))%20<3;  // (a few: about one in eight of those)
  const L=Math.min(B.w-2.6-(st?1.3:0),4.6);let uc=clamp(-dx*0.3,-iw+L/2+0.3,iw-L/2-0.3);const vc=-id+1.75;  // (the counter, a little to the side away from the door, clear of the stairs)
  if(st)uc=st.sg>0?Math.min(uc,st.u0-0.25-L/2):Math.max(uc,st.u1+0.25+L/2);
  const browse=[];for(const s of [-1,1])if(iw>2.2&&!(st&&s===st.sg))browse.push({u:s*(iw-1.1),v:(vc+0.8+id)/2,fu:s,fv:0});
  B.plan={st,def,iw,id,dx,L,uc,vc,spot:{u:uc,v:vc+1.2},staff:{u:uc,v:vc-0.85},browse,mid:{u:dx*0.4,v:vc+2.2},door:{u:dx,v:id-0.6}};return B.plan;}
// building point (u, v) -> world [x, z]
const shopW=(B,u,v)=>[B.x+u*B.c+v*B.s,B.z-u*B.s+v*B.c];
const shopL=(B,x,z)=>{const dx=x-B.x,dz=z-B.z;return [dx*B.c-dz*B.s,dx*B.s+dz*B.c];};
// a person's heading to face local direction (fu, fv)
const shopH=(B,fu,fv)=>{const x=fu*B.c+fv*B.s,z=-fu*B.s+fv*B.c;return Math.atan2(-x,-z);};
// the shop (B) whose room (x, z) is in, or null
// (the shops by 16 m grid square, SHOP_GRID: each in every square within 15 m of its middle, made the first time; so a
// lookup checks only the one or two shops there, not every shop on the islands)
const SHOP_GRID=new Map(),SG=16;
function shopGrid(){for(const B of TW_BLD){if(!B.shop)continue;for(let i=Math.floor((B.x-15)/SG);i<=Math.floor((B.x+15)/SG);i++)for(let j=Math.floor((B.z-15)/SG);j<=Math.floor((B.z+15)/SG);j++){const k=i+','+j;let L=SHOP_GRID.get(k);if(!L)SHOP_GRID.set(k,L=[]);L.push(B);}}SHOP_GRID.done=TW_BLD.length;}
function shopAt(x,z,m=0){if(SHOP_GRID.done!==TW_BLD.length){SHOP_GRID.clear();shopGrid();}const L=SHOP_GRID.get(Math.floor(x/SG)+','+Math.floor(z/SG));if(!L)return null;
  for(const B of L){const dx=x-B.x,dz=z-B.z;if(dx*dx+dz*dz>200)continue;
  const [u,v]=shopL(B,x,z);if(Math.abs(u)<B.w/2-SH_WALL+m&&Math.abs(v)<B.d/2-SH_WALL+m)return B;}return null;}
// the floor's height in a shop (v2Ground), and is (x, z) indoors (no rain: js/weather.js)
function twFloor(x,z,y){const B=shopAt(x,z,0.15);if(!B)return null;shopPlan(B);return B.st?upFloor(B,x,z,y):B.y0+SH_FLOOR;}  // (with stairs: the floor you're on, js/v2upstairs.js)
// the ceiling of the floor you're on in a shop's building (upstairs and cellars too)
function shopCeil(x,z,y){const B=shopAt(x,z,0.3);if(!B)return null;const f=Math.floor((y-B.y0+0.3)/3.5);return B.y0+3.5*(f+1)-0.2;}
// the ground cut down round each shop's floor (it's a 5 m grid, so a margin of a cell, then sloping back up)
const _cutCells=new Map();  // (40 m cells -> the shops near enough to cut the ground there)
function twCut(x,z,h){const key=Math.floor(x/40)+','+Math.floor(z/40);let L=_cutCells.get(key);
  if(!L){const cx=(Math.floor(x/40)+0.5)*40,cz=(Math.floor(z/40)+0.5)*40;L=TW_BLD.filter(B=>B.shop&&Math.hypot(B.x-cx,B.z-cz)<70);_cutCells.set(key,L);}
  for(const B of L){const dx=x-B.x,dz=z-B.z;if(dx*dx+dz*dz>1600)continue;
  const [u,v]=shopL(B,x,z),e=Math.hypot(Math.max(0,Math.abs(u)-B.w/2),Math.max(0,Math.abs(v)-B.d/2)),lim=B.y0-0.25+Math.max(0,e-5.5)*0.8;if(h>lim)h=lim;}
  return h;}
// draw shop B's ground floor in its own frame (inside twFrame(), js/v2town.js); returns its solid parts and seats
function shopDraw(k,B,P,G,I,GL){const pl=shopPlan(B),{def,iw,id,dx,L,uc,vc}=pl,{w,d,y0,col}=B,r=rng(hash2(B.x*7|0,B.z*7|0)),y1=y0+3.5,yc=y0+SH_CEIL,yf=y0+SH_FLOOR;
  const rich=detailed('buildings');
  if(rich)prepareRoom(I,SHOP_DEF);
  const st=pl.st,onStrip=(u0,v0,u1,v1)=>!!st&&u1>st.u0-0.15&&u0<st.u1+0.15&&v1>st.vT-0.3&&v0<id+0.1;let keepOff=false;  // (keepOff: while the middle's filled, nothing on the stairs)
  const sol=[],seats=[],ppl=[];const S=(u0,v0,u1,v1,top,bot=y0-0.5)=>{if(keepOff&&onStrip(Math.min(u0,u1),Math.min(v0,v1),Math.max(u0,u1),Math.max(v0,v1)))return;sol.push([Math.min(u0,u1),Math.min(v0,v1),Math.max(u0,u1),Math.max(v0,v1),top,bot]);};
  // an inside face (on I, lit as if facing n): corners a, b ([u, v]) from y a to y b, a centimetre off the wall (or the two flicker)
  const face=(a,b,ya,yb,n,c)=>{a=[a[0]+n[0]*0.012,a[1]+n[1]*0.012];b=[b[0]+n[0]*0.012,b[1]+n[1]*0.012];let p=a,q=b;if(-(q[1]-p[1])*n[0]+(q[0]-p[0])*n[1]<0)[p,q]=[q,p];I.quad([[p[0],ya,p[1]],[q[0],ya,q[1]],[q[0],yb,q[1]],[p[0],yb,p[1]]],[n[0]*0.45,0.89,n[1]*0.45],c);
    if(rich)for(let j=I.uv.length-8;j<I.uv.length;j+=2){
      I.uv[j]=64+I.p[j*1.5]+I.p[j*1.5+2];I.uv[j+1]=I.p[j*1.5+1]-y0;
    }
  };  // (lit mostly as if facing up: a room's light is even, whichever way its walls face)
  const wallC=shade(SH_WALL_IN,0.96+r()*0.06),fr=d/2-SH_WALL;
  // the walls: back, sides (outside faces on P, so they take shadows; linings inside on I)
  P.box(0,y0,-d/2+SH_WALL/2,w,3.5,SH_WALL,col);P.box(-w/2+SH_WALL/2,y0,0,SH_WALL,3.5,d,col);P.box(w/2-SH_WALL/2,y0,0,SH_WALL,3.5,d,col);
  face([-iw,-id],[iw,-id],yf,yc,[0,1],wallC);face([-iw,-id],[-iw,id],yf,yc,[1,0],wallC);face([iw,-id],[iw,id],yf,yc,[-1,0],wallC);
  S(-w/2,-d/2,w/2,-id,y1);S(-w/2,-d/2,-iw,d/2,y1);S(iw,-d/2,w/2,d/2,y1);
  // the front: a doorway, and windows either side of it (a sill, glass, a band above)
  const seg=[[-w/2+SH_WALL,dx-SH_DOOR/2],[dx+SH_DOOR/2,w/2-SH_WALL]];
  for(const [a,b] of seg){if(b-a<0.05)continue;const m=(a+b)/2,l=b-a;
    P.box(m,y0,fr+SH_WALL/2,l,0.55,SH_WALL,shade(col,0.8));P.box(m,y0+2.65,fr+SH_WALL/2,l,0.85,SH_WALL,col);
    face([a,fr],[b,fr],yf,y0+0.55,[0,-1],wallC);face([a,fr],[b,fr],y0+2.65,yc,[0,-1],wallC);
    if(l>0.7){GL.box(m,y0+0.55,fr+SH_WALL/2,l-0.1,2.1,0.04,0xcfe6f0);for(const u of [a+0.04,b-0.04])P.box(u,y0+0.55,fr+SH_WALL/2,0.08,2.1,SH_WALL*0.6,SH_DARK);}
    S(a,fr,b,d/2,y1);}
  P.box(-w/2+SH_WALL/2,y0,fr+SH_WALL/2,SH_WALL+0.02,3.5,SH_WALL+0.02,col);P.box(w/2-SH_WALL/2,y0,fr+SH_WALL/2,SH_WALL+0.02,3.5,SH_WALL+0.02,col);
  P.box(dx,y0+2.5,fr+SH_WALL/2,SH_DOOR,1,SH_WALL,col);face([dx-SH_DOOR/2,fr],[dx+SH_DOOR/2,fr],y0+2.5,yc,[0,-1],wallC);  // (over the doorway)
  for(const s of [-1,1]){P.box(dx+s*(SH_DOOR/2+0.04),y0,fr+SH_WALL/2,0.08,2.5,SH_WALL+0.04,SH_DARK);face([dx+s*SH_DOOR/2,fr],[dx+s*SH_DOOR/2,d/2],yf,y0+2.5,[-s,0],wallC);}
  I.box(dx,y0,d/2-0.02,SH_DOOR,0.03,0.5,0x5a4a3a);  // (a doormat across the threshold)
  // the floor, the ceiling (seen from below, lit as if facing up), lights in it
  // (with stairs: a hole in the ceiling over them, and in the floor too over a cellar)
  const [ru0,ru1]=st?st.sg>0?[-iw,st.u0]:[st.u1,iw]:[-iw,iw];
  const floorStart=I.p.length;
  if(!st)I.box(0,y0,0,2*iw,SH_FLOOR,2*id,def.floor);else{I.box((ru0+ru1)/2,y0,0,ru1-ru0,SH_FLOOR,2*id,def.floor);
    for(const [a,b] of B.bs?[[st.vB,id]]:[[-id,id]])I.box((st.u0+st.u1)/2,y0,(a+b)/2,st.u1-st.u0,SH_FLOOR,b-a,def.floor);}
  const floorEnd=I.p.length;
  for(const [u0,v0,u1,v1] of st?[[ru0,-id,ru1,id],[st.u0,-id,st.u1,st.vT],[st.u0,st.vH,st.u1,id]]:[[-iw,-id,iw,id]])I.quad([[u0,yc,v0],[u1,yc,v0],[u1,yc,v1],[u0,yc,v1]],[0,1,0],0xf4f1ea);
  for(let u=-iw+1.6;u<iw-0.8;u+=3.2)for(let v=-id+1.6;v<id-0.8;v+=3.2){if(st&&u>st.u0-0.7&&u<st.u1+0.7)continue;I.box(u,yc-0.05,v,1.2,0.05,0.55,0xdfe0e2);G.box(u,yc-0.07,v,1.1,0.02,0.45,0xfff4e0);}
  k.hlamps.push(...(()=>{const [x,z]=shopW(B,0,0);return [x,yc-0.3,z,Math.max(w,d)*0.75,0.35];})());
  // the counter, the staff behind it, shelves on the back wall
  const wood=shade(SH_WOOD,0.8+r()*0.4),acc=B.shop[1];
  I.box(uc,y0,vc,L,1.0,0.7,wood);I.box(uc,y0+1.0,vc,L+0.1,0.05,0.8,shade(wood,1.25));I.box(uc,y0+0.02,vc+0.351,L-0.2,0.9,0.01,rich?0x46342b:shade(acc,0.8));
  I.box(uc+L/2-0.5,y0+1.05,vc-0.1,0.4,0.3,0.35,0x2b2d33);S(uc-L/2,vc-0.35,uc+L/2,vc+0.4,y0+1.05);  // (a till)
  ppl.push([uc,pl.staff.v,0,1,'stand',acc]);  // (the staff, and seated customers: drawn as a crowd near you, updateShopFolk)
  keepOff=true;const nP=ppl.length,nS=seats.length,M0={box:I.box,cyl:I.cyl,blob:I.blob,tube:I.tube};
  if(st){I.box=function(x,y,z,sx,sy,sz,...a){if(onStrip(x-sx/2,z-sz/2,x+sx/2,z+sz/2))return;return M0.box.call(this,x,y,z,sx,sy,sz,...a);};
    I.cyl=function(x,y,z,r0,...a){if(onStrip(x-r0,z-r0,x+r0,z+r0))return;return M0.cyl.call(this,x,y,z,r0,...a);};
    I.blob=function(x,y,z,sx,sy,sz,...a){if(onStrip(x-sx/2,z-sz/2,x+sx/2,z+sz/2))return;return M0.blob.call(this,x,y,z,sx,sy,sz,...a);};
    I.tube=function(ax,ay,az,bx,by,bz,...a){if(onStrip(Math.min(ax,bx)-0.3,Math.min(az,bz)-0.3,Math.max(ax,bx)+0.3,Math.max(az,bz)+0.3))return;return M0.tube.call(this,ax,ay,az,bx,by,bz,...a);};}
  if(rich){
    counterDetail(I,G,B);
    // Consume the original stock colours so seats and customers keep their seed.
    for(let s=0;s<3;s++)for(let u=uc-L/2-.3;u<uc+L/2+.4;u+=.55)pick(GOODS,r);
  }else{
    I.box(uc,y0,-id+0.25,Math.min(2*iw-0.4,L+1.4),2.2,0.4,shade(wood,0.9));for(let s=0;s<3;s++)for(let u=uc-L/2-0.3;u<uc+L/2+0.4;u+=0.55)I.box(u,y0+0.5+s*0.6,-id+0.3,0.45,0.3,0.25,pick(GOODS,r));
    I.box(uc,y0+2.35,-id+0.05,Math.min(L,3),0.7,0.06,0x24272d);signText(G,B.shop[0].length<=10?B.shop[0]:'MENU',uc,y0+2.5,-id+0.1,0.06,0xfff4dc,'+z');
  }
  // what fills the middle (kept off the stairs: the builder's shapes on the strip are left out meanwhile)
  const zone0=vc+2.1,zone1=id-1.4;
  const tabs=[];
  if(def.kind==='cafe'){
    for(let u=-iw+1.3;u<iw-1.0;u+=2.6)for(let v=zone0+0.5;v<zone1;v+=2.4){if(Math.abs(u-dx)<1.3&&v>zone1-1.6)continue;  // (the way in kept clear)
      tabs.push([u,v]);  // (its tables, for the waiter: js/v2service.js)
      I.cyl(u,y0,v,0.08,0.72,SH_DARK,6);I.cyl(u,y0+0.72,v,0.45,0.04,0xf4f1ea,10);S(u-0.45,v-0.45,u+0.45,v+0.45,y0+0.76);
      if(rich&&!onStrip(u-.45,v-.45,u+.45,v+.45))cafeCup(I,u,y0,v+.128);
      for(const s of [-1,1]){const cu=u+s*0.78;I.box(cu,y0+0.42,v,0.44,0.05,0.44,rich?0x6a4230:shade(acc,0.85));I.box(cu+s*0.2,y0+0.42,v,0.05,0.5,0.44,rich?0x6a4230:shade(acc,0.85));
        for(const [lu,lv] of [[-0.18,-0.18],[0.18,-0.18],[-0.18,0.18],[0.18,0.18]])I.box(cu+lu,y0,v+lv,0.04,0.42,0.04,SH_DARK);
        if(r()<0.45)ppl.push([cu,v,-s,0,'sit',null]);else seats.push([cu,v,-s,0]);}}}
  else if(def.kind==='shelves'||def.kind==='counter'||def.kind==='flowers'){
    for(const s of [-1,1]){const u=s*(iw-0.3);I.box(u,y0,(zone0+zone1)/2,0.55,2.0,zone1-zone0,shade(wood,0.95));S(u-0.3,zone0,u+0.3,zone1,y0+2);
      if(rich&&def.kind!=='flowers'){
        for(let sh=0;sh<4;sh++){
          if(!onStrip(u-.275,zone0,u+.275,zone1))shelfRow(I,B,u-s*.28,y0+.13+sh*.45,(zone0+zone1)/2,s,zone1-zone0,.45,sh);
          for(let v=zone0+.25;v<zone1-.2;v+=.55){r();r();pick(GOODS,r);}
        }
      }else for(let sh=0;sh<4;sh++)for(let v=zone0+0.25;v<zone1-0.2;v+=0.55)I.box(u-s*0.28,y0+0.25+sh*0.45,v,0.04+r()*0.05,0.22+r()*0.12,0.46,def.kind==='flowers'?pick([0xe8483c,0xf2b33d,0xd96aa0,0xffffff,0x8a5cd6],r):pick(GOODS,r));}
    if(def.kind==='shelves'&&iw>3.2){const l=Math.max(1,zone1-zone0-2.2),v=(zone0+zone1)/2-0.4;I.box(0,y0,v,0.9,1.45,l,shade(wood,1.05));S(-0.45,v-l/2,0.45,v+l/2,y0+1.45);
      if(rich)for(const s of [-1,1])for(let sh=0;sh<3;sh++){
        shelfRow(I,B,-s*.457,y0+.1+sh*.425,v,s,l,.425,sh);
        for(let vv=v-l/2+.25;vv<v+l/2-.2;vv+=.5)pick(GOODS,r);
      }else for(const s of [-1,1])for(let sh=0;sh<3;sh++)for(let vv=v-l/2+0.25;vv<v+l/2-0.2;vv+=0.5)I.box(s*0.47,y0+0.2+sh*0.42,vv,0.04,0.24,0.44,pick(GOODS,r));}
    if(def.kind==='counter'){
      if(rich){
        const width=L-1.18,center=uc-.4;
        for(const h of [1.06,1.394])I.box(center,y0+h,vc+.13,width,.027,.415,0x65402a);
        for(const s of [-1,1])I.box(center+s*width/2,y0+1.06,vc+.13,.035,.34,.415,0xbb9359);
        GL.box(center,y0+1.09,vc+.32,width,.303,.012,0xd7edf1);
        for(let u=center-width/2+.16;u<center+width/2-.1;u+=.27){
          I.blob(u,y0+1.09,vc+.13,.242,.18,.21,pick([0xd9a35a,0xc8874a,0xf0d8a8],r),{seg:7,rings:4});
          I.box(u,y0+1.09,vc+.283,.104,.059,.015,0xffe7ba);
        }
      }else{
        I.box(uc,y0+1.05,vc+0.15,L-0.3,0.35,0.4,0xcfe6f0);for(let u=uc-L/2+0.4;u<uc+L/2-0.3;u+=0.3)I.blob(u,y0+1.06,vc+0.15,0.22,0.12,0.18,pick([0xd9a35a,0xc8874a,0xf0d8a8,0xe86fa0,0x8a5a3a],r),{seg:6,rings:3});}}
    if(def.kind==='flowers')for(let u=-iw+1.4;u<iw-1.2;u+=1.1){const v=zone1-0.6;I.cyl(u,y0,v,0.22,0.4,0x3e5a7a,8,0.18);I.blob(u,y0+0.4,v,0.5,0.55,0.5,pick([0xe8483c,0xf2b33d,0xd96aa0,0xffffff],r),{seg:7,rings:4});I.blob(u,y0+0.35,v,0.55,0.3,0.55,0x3f8a4a,{seg:7,rings:3});S(u-0.25,v-0.25,u+0.25,v+0.25,y0+0.9);}}
  else if(def.kind==='rails'){for(const s of [-1,1]){const u=s*(iw-0.6),v0=zone0,v1=zone1;I.box(u,y0+1.6,(v0+v1)/2,0.05,0.05,v1-v0,0xb8bcc4);for(const v of [v0,v1])I.box(u,y0,v,0.06,1.65,0.06,0xb8bcc4);
      for(let v=v0+0.2;v<v1-0.1;v+=0.22)I.box(u,y0+0.6,v,0.5,0.95,0.06,pick([0xe8483c,0xf4f1ea,0x2f8f83,0xf2b33d,0x1f4d7a,0xd96aa0],r));S(u-0.3,v0,u+0.3,v1,y0+1.7);}
    I.box(0,y0,(zone0+zone1)/2,1.2,0.8,1.2,shade(wood,1.1));S(-0.6,(zone0+zone1)/2-0.6,0.6,(zone0+zone1)/2+0.6,y0+0.8);for(let i=0;i<4;i++)I.box((i-1.5)*0.25,y0+0.8,(zone0+zone1)/2,0.22,0.08,0.3,pick(GOODS,r));}
  else if(def.kind==='surf'){for(const s of [-1,1])for(let v=zone0;v<zone1;v+=0.75){const u=s*(iw-0.15);I.blob(u,y0+0.05,v,0.1,2.1,0.55,pick([0xf2b33d,0x23a39a,0xe8483c,0xf4f1ea,0x3f7fd9],r),{seg:8,rings:6});}
    for(const s of [-1,1])S(s*iw-0.2,zone0-0.3,s*iw+0.2,zone1,y0+2.1);}
  else if(def.kind==='bikes'){for(const s of [-1,1])for(let v=zone0+0.3;v<zone1-0.4;v+=0.9){const u=s*(iw-0.9),c=pick(GOODS,r);
      for(const o of [-0.52,0.52]){I.tube(u-0.03,y0+0.34,v+o,u+0.03,y0+0.34,v+o,0.33,0.33,0x24272d,12);}
      I.tube(u,y0+0.34,v-0.52,u,y0+0.85,v,0.03,0.03,c,5);I.tube(u,y0+0.85,v,u,y0+0.34,v+0.52,0.03,0.03,c,5);I.tube(u,y0+0.85,v-0.1,u,y0+0.85,v+0.45,0.03,0.03,c,5);
      S(u-0.2,v-0.85,u+0.2,v+0.85,y0+1.0);}}
  keepOff=false;if(st){delete I.box;delete I.cyl;delete I.blob;delete I.tube;}  // (back to the builder's own)
  const keep=q=>!onStrip(q[0]-0.3,q[1]-0.3,q[0]+0.3,q[1]+0.3);const pk=ppl.slice(nP).filter(keep),sk=seats.slice(nS).filter(keep);ppl.length=nP;ppl.push(...pk);seats.length=nS;seats.push(...sk);
  B.tables=tabs.filter(t=>!onStrip(t[0]-0.5,t[1]-0.5,t[0]+0.5,t[1]+0.5));
  if(rich)roomFloor(I,B,sol,floorStart,floorEnd);
  B.ppl=ppl;return {sol,seats};}
// its solid parts as turned boxes, and its seats, into the tile (world coordinates)
function shopSolids(k,B,out){for(const [u0,v0,u1,v1,top,bot] of out.sol){const [x,z]=shopW(B,(u0+u1)/2,(v0+v1)/2);k.boxes.push(oBoxMake(x,z,B.h,(u1-u0)/2,(v1-v0)/2,top,bot));}
  for(const [u,v,fu,fv] of out.seats){const [ax,az]=shopW(B,u-fv*0.2,v+fu*0.2),[bx,bz]=shopW(B,u+fv*0.2,v-fu*0.2),fx=fu*B.c+fv*B.s,fz=-fu*B.s+fv*B.c;seat(k,ax,az,bx,bz,B.y0+0.47,fx,fz);}}

/* the people who stay put in the shops (staff, seated customers): one instanced crowd, for the shops nearest the
   camera (within SF_SEE, up to SF_MAX people), worked out again every half second */
const SF_MAX=48,SF_SEE=50,SF={crowd:null,list:[],t:0},SH_SEE=120;  // (SH_SEE: a tile's insides (k.I) are drawn while the camera is this near its middle)
function updateShopFolk(dt,cx,cz){if(!SF.crowd)SF.crowd=makeCrowd(SF_MAX);SF.t-=dt;if(SF.t>0)return;SF.t=0.5;
  for(const ch of chunks.values())if(ch.inner)ch.inner.visible=Math.hypot((ch.cx+0.5)*CH-cx,(ch.cz+0.5)*CH-cz)<SH_SEE;  // (the shops' insides only near: from further off you can't see in)
  const near=TW_BLD.filter(B=>B.ppl&&Math.hypot(B.x-cx,B.z-cz)<SF_SEE).sort((a,b)=>Math.hypot(a.x-cx,a.z-cz)-Math.hypot(b.x-cx,b.z-cz)),list=[];
  for(const B of near){if(!B.men)B.men=B.ppl.map(([u,v,fu,fv,pose,uni])=>{const m=makePed(uni||pick(SHIRTS,R0),uni?0x2d3a55:pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0)),[x,z]=shopW(B,u,v);
      if(pose==='sit'){sitPose(m,.47-SH_FLOOR);m.g.position.set(x,B.y0+0.47-0.74,z);}else{standPose(m);m.g.position.set(x,B.y0+SH_FLOOR,z);}
      m.g.rotation.y=shopH(B,fu,fv);m.g.visible=true;return {man:m};});
    if(list.length+B.men.length>SF_MAX)break;list.push(...B.men);}
  const same=list.length===SF.list.length&&list.every((p,i)=>p===SF.list[i]);SF.list=list;if(same)return;
  drawCrowd(SF.crowd,list);for(const o of Object.values(SF.crowd))o.visible=o.count>0;}

// indoor light is even: every face of an indoor builder lit mostly as if it faced up (its own way a little), so a
// room's walls and fittings aren't dark on the side away from the sun (the shops' k.I, the hotel's floors)
function evenLight(g){g.indoor=true;const n=g.n;for(let i=0;i<n.length;i+=3){const x=n[i]*0.5,y=n[i+1]*0.5+0.85,z=n[i+2]*0.5,l=Math.hypot(x,y,z);n[i]=x/l;n[i+1]=y/l;n[i+2]=z/l;}}

/* buying */
const WALLET_KEY='pocketCity.wallet';
const WALLET=(()=>{try{const s=JSON.parse(localStorage.getItem(WALLET_KEY));if(s&&typeof s.cash==='number')return {cash:s.cash,bag:Array.isArray(s.bag)?s.bag:[]};}catch(e){}return {cash:60,bag:[]};})();
const walletSave=()=>{try{localStorage.setItem(WALLET_KEY,JSON.stringify(WALLET));}catch(e){}};
const money=v=>'$'+v.toFixed(2);
// standing at a shop's counter, on foot: the shop
function nearCounter(){const p=player;if(p.car||p.inside||p.sit||p.bus||p.ship||p.taxi)return null;const B=shopAt(p.x,p.z);if(!B||Math.abs(p.y-B.y0-SH_FLOOR)>1.2)return null;  // (on the shop floor, not upstairs or in the cellar)
  const pl=shopPlan(B),[u,v]=shopL(B,p.x,p.z);return Math.abs(u-pl.uc)<pl.L/2+0.4&&v>pl.vc+0.3&&v<pl.vc+2.3?B:null;}
const shopTitle=B=>B.shop[0].toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
const counterHint=(B,tap)=>tap+' to talk to the staff at the '+shopTitle(B);  // (they sell you things: js/v2things.js, staffTalk)
// buying one thing ([name, price, words]) from your purse into your bag; false if you can't afford it (the shop menu, the staff, a bar)
function shopBuy([name,price,msg]){if(WALLET.cash+1e-9<price){toast("You haven't got enough money for that ("+money(price)+').');return false;}
  WALLET.cash=Math.round((WALLET.cash-price)*100)/100;WALLET.bag.push(name.toLowerCase());if(WALLET.bag.length>40)WALLET.bag.shift();walletSave();
  toast(msg+' '+money(price)+' · you have '+money(WALLET.cash)+' left');return true;}
function showShop(B){setTK_AT('shop');const el=$('tickets');el.classList.remove('hidden');el.querySelector('h2').textContent=shopTitle(B);
  if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  const def=shopPlan(B).def,rows=$('tkRows'),note=()=>{$('tkNote').textContent='You have '+money(WALLET.cash)+'. '+(WALLET.bag.length?'In your bag: '+WALLET.bag.slice(-6).join(', ')+(WALLET.bag.length>6?' and more':'')+'.':'Your bag is empty.');};
  note();rows.innerHTML='';
  def.items.forEach(([name,price,msg],i)=>{const b=document.createElement('button');b.className='tkrow';
    b.innerHTML='<span class="tkn">'+(i+1)+'</span><span><b>'+name+'</b><small>'+msg+'</small></span><span class="tkt">'+money(price)+'</span>';
    b.addEventListener('click',()=>{if(shopBuy([name,price,msg]))note();});
    rows.appendChild(b);});}
export {SHOP_GRID,SG,shopGrid,SH_WALL,SH_CEIL,SH_FLOOR,SH_DOOR,SHOP_DEF,GOODS,SH_WALL_IN,SH_WOOD,SH_DARK,shops,shopPlan,shopW,shopL,shopH,shopAt,
  twFloor,_cutCells,twCut,shopDraw,evenLight,SF_MAX,SF_SEE,SF,SH_SEE,updateShopFolk,shopSolids,WALLET_KEY,WALLET,walletSave,money,nearCounter,counterHint,showShop,shopTitle,shopBuy,BSMT_SHOPS,shopCeil};

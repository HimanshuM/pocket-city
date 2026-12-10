/* ---------- world v2: Azure Isle's resorts and helipad ---------- */
import {CH,clamp,pick,rng} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {bakePerson} from './cruise.js';
import {ESTONE,ESTONE2,EWATER} from './estate.js';
import {signText} from './depots.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {makeHeli} from './helicopter.js';
import {seat} from './seats.js';
import {v2Hn,v2Wrap} from './v2.js';
import {RD_EDGES,RD_FLAT,RD_HW,RD_NODES,RD_RT,RD_STEP,RD_Y,rdNear} from './v2roads.js';
import {twFrame} from './v2town.js';
import {CK_PLASTER,CK_TERRA,ckKit,ckWall} from './v2coral.js';
// Azure Isle (the third of the Sunset Islands, js/v2.js) is the islands' resort island. The Azure Bridge comes in from
// the south to a crossroads (az, js/v2roads.js), and a road runs from it to each resort's gate: Lagoon Road west to The
// Lagoon (timber and thatch), Bay Road north to Azure Bay Resort (white and modern) past the helipad, Cove Road east to
// Palm Cove Resort (pastel plaster and terracotta). Each site (AZ_SITES) is a rectangle in its own frame like Coral
// Key's plots (azW/azL: u across, v from its back, the sea, -D/2, to its front, the road, +D/2), its ground levelled to
// one height (azLevel in v2H, a bank round it), trees kept off (azClear). A resort: a wall and gate on the road with
// its name, a forecourt with cars, the main building (a porte-cochere over the door, the name on its roof), behind it a
// pool terrace (a big pool with round ends, a children's pool, loungers you can sit on, parasols, guests, a pool bar
// with a barman), villas down both sides facing the sea (each with its terrace and plunge pool), and by the beach an
// open-sided restaurant (tables you can sit at, diners, a waiter at the counter). Its beach is one of js/v2beach.js's
// (BEACHES: parasols, loungers, swimmers, a beach bar, a lifeguard). The helipad: a pad with an H and lights, a glass
// lounge, a windsock and a helicopter you can fly (js/helicopter.js). A site is too big for one tile, so it's drawn
// in pieces (AZ_PIECES: each drawn by the tile its middle is in, so its solid boxes are found near you).
const AZ_GAP=RD_RT+RD_FLAT+6,AZ_FB=6,AZ_BANK=12;  // (a resort's front from its turning circle's middle; the bank in front and round its other sides)
const AZ_PAVE=0xe6dccb,AZ_WOOD=0x9a6a44,AZ_DARK=0x5a3a24,AZ_THATCH=0xc9a96a,AZ_LAWN=0x6f9a4a,AZ_BLUE=0x1f6fb2;
// the resorts: their gate's road end, the way from the site to the road, size, style, names and menus
const AZ_RESORTS=[
  {id:'bay',node:'an',f:[0,1],W:150,D:130,style:'modern',title:'Azure Bay Resort',sign:'AZURE BAY RESORT',rest:'The Blue Terrace',seed:9101,
    menu:[['Grilled sea bass',18,'Sea bass off the grill, with lemon and herbs.'],['Lobster salad',24,'Half a lobster on a crisp salad.'],['Mango sorbet',6,'Three scoops of mango sorbet.'],['Sparkling water',3,'A bottle of sparkling water, ice cold.']]},
  {id:'lagoon',node:'aw',f:[1,0],W:150,D:116,style:'tropic',title:'The Lagoon',sign:'THE LAGOON',rest:'Bamboo Grill',seed:9102,
    menu:[['Coconut curry',14,'A fragrant coconut curry with rice.'],['Grilled prawns',16,'Skewers of prawns, charred and smoky.'],['Pineapple fritters',6,'Hot pineapple fritters with honey.'],['Fresh juice',4,'Papaya, lime and mint, just pressed.']]},
  {id:'cove',node:'ae',f:[0,-1],W:150,D:110,style:'medi',title:'Palm Cove Resort',sign:'PALM COVE RESORT',rest:'Casa Palma',seed:9103,
    menu:[['Seafood paella',17,'A pan of saffron rice, mussels and prawns.'],['Tapas plate',12,'Olives, ham, cheese and warm bread.'],['Lemon tart',6,'A slice of tart lemon tart.'],['Glass of wine',7,'A glass of cold white wine.']]}];
const AZ_BAR=[['Pina colada',8,'A pina colada with a paper umbrella.'],['Iced tea',4,'A tall glass of iced tea.'],['Island ale',5,'A cold bottle of the island ale.'],['Smoothie',6,'A banana and passion fruit smoothie.']];
// a site's frame: world point from (u, v) and back
const azW=(S,u,v)=>[S.x+u*S.c+v*S.s,S.z-u*S.s+v*S.c];
const azL=(S,x,z)=>{const dx=x-S.x,dz=z-S.z;return [dx*S.c-dz*S.s,dx*S.s+dz*S.c];};
// its level: the natural ground's average over it, kept within 1.5 m of the road at its gate
function azSiteY(S,ry){let s=0,n=0;for(let a=0;a<=8;a++)for(let b=0;b<=8;b++){const [x,z]=azW(S,(a/8-0.5)*S.W,(b/8-0.5)*S.D);s+=v2Hn(x,z);n++;}return clamp(s/n,ry-1.5,ry+1.5)+0.12;}
const AZ_SITES=[];
for(const R of AZ_RESORTS){const N=RD_NODES[R.node],[fx,fz]=R.f,h=Math.atan2(fx,fz),x=N.x-fx*(AZ_GAP+R.D/2),z=N.z-fz*(AZ_GAP+R.D/2);
  const S={...R,kind:'resort',x,z,h,c:Math.cos(h),s:Math.sin(h),fb:AZ_FB};S.Y=azSiteY(S,N.y);S.gate=[0,9];AZ_SITES.push(S);}
// the helipad: beside Bay Road on its east side, a little over half way up, its front on the road
const AZ_HELI=(()=>{const E=RD_EDGES.find(e=>e.name==='Bay Road'),i=Math.round(E.pts.length*0.55),[px,pz]=E.pts[i],[nx,nz]=E.nrm[i],sd=nx>0?1:-1,W=44,D=46,g=RD_HW+RD_FLAT+AZ_FB;  // (nrm: the road's right; east is +x)
  const x=px+nx*sd*(g+D/2),z=pz+nz*sd*(g+D/2),h=Math.atan2(-nx*sd,-nz*sd);
  const S={id:'heli',kind:'heli',title:'Azure Helipad',W,D,x,z,h,c:Math.cos(h),s:Math.sin(h),fb:AZ_FB,seed:9104,gate:[W/2-8,4]};S.Y=azSiteY(S,E.y[i]);AZ_SITES.push(S);return S;})();
const AZ_CELL=32,AZ_GRID=new Map();
for(const S of AZ_SITES){const m=AZ_BANK+2,ex=Math.abs(S.c)*S.W/2+Math.abs(S.s)*S.D/2+m,ez=Math.abs(S.s)*S.W/2+Math.abs(S.c)*S.D/2+m;
  for(let gx=Math.floor((S.x-ex)/AZ_CELL);gx<=Math.floor((S.x+ex)/AZ_CELL);gx++)for(let gz=Math.floor((S.z-ez)/AZ_CELL);gz<=Math.floor((S.z+ez)/AZ_CELL);gz++){const k=gx+','+gz;let L=AZ_GRID.get(k);if(!L)AZ_GRID.set(k,L=[]);L.push(S);}}
const azNear=(x,z)=>{let L=AZ_GRID.get(Math.floor(x/AZ_CELL)+','+Math.floor(z/AZ_CELL));if(!L){[x,z]=v2Wrap(x,z);L=AZ_GRID.get(Math.floor(x/AZ_CELL)+','+Math.floor(z/AZ_CELL));}return L?[L,x,z]:null;};
// the ground levelled under the sites (in v2H): flat at the site's level, a bank AZ_BANK wide round its back and sides and fb in front
function azLevel(x,z,h){const q=azNear(x,z);if(!q)return h;const [L,X,Z]=q;let best=0,Y=0;
  for(const S of L){const [u,v]=azL(S,X,Z),k=1-Math.max(clamp((Math.abs(u)-S.W/2)/AZ_BANK,0,1),clamp((-S.D/2-v)/AZ_BANK,0,1),clamp((v-S.D/2)/S.fb,0,1));if(k>best){best=k;Y=S.Y;}}
  if(best<=0)return h;best=best*best*(3-2*best);return h+(Y-h)*best;}
// trees keep off the sites (m: the tree's own room)
function azClear(x,z,m=0){const q=azNear(x,z);if(!q)return true;const [L,X,Z]=q;for(const S of L){const [u,v]=azL(S,X,Z);if(Math.abs(u)<S.W/2+m&&v>-S.D/2-m&&v<S.D/2+S.fb+m)return false;}return true;}

/* the pieces: each a part of a site drawn by the tile its middle is in, with its own random numbers */
const AZ_PIECES=[],AZ_TILES=new Map(),AZ_PPL=[];  // (AZ_PPL: the still people you can talk to: {x, z, y, role, S})
function azPiece(S,u,v,f){const [x,z]=azW(S,u,v),P={S,u,v,f,seed:S.seed*977+AZ_PIECES.length},t=Math.floor(x/CH)+','+Math.floor(z/CH);AZ_PIECES.push(P);let L=AZ_TILES.get(t);if(!L)AZ_TILES.set(t,L=[]);L.push(P);}
// a kit for a site: Coral Key's plot kit (js/v2coral.js) plus a seat, an underside and a lantern on a post
function azKit(k,S,r){const K=ckKit(k,S,r);
  // a seat from a to b (frame), its top y above the site, facing (fu, fv)
  K.seat=(ua,va,ub,vb,y,fu,fv)=>{const [ax,az]=azW(S,ua,va),[bx,bz]=azW(S,ub,vb);seat(k,ax,az,bx,bz,S.Y+y,fu*S.c+fv*S.s,-fu*S.s+fv*S.c);};
  // a face looking down (a roof's underside), lit as if facing up so it isn't black
  K.under=(u,v,su,sv,y,col)=>{const Y=S.Y+y,q=[[u-su/2,Y,v-sv/2],[u+su/2,Y,v-sv/2],[u+su/2,Y,v+sv/2],[u-su/2,Y,v+sv/2]];k.P.quad(q,[0,1,0],col);};
  K.post=(u,v)=>{K.b(u,0,v,0.12,1.5,0.12,0x2b2d33);K.lamp(u,1.5,v,0.26);K.sol(u,v,0.2,0.2,1.8);};
  K.person=(u,v,fu,fv,pose,crew)=>K.man(u,v,fu,fv,crew,pose);
  // someone standing in a pool, in to the waist (a baked person stands on the site's level otherwise)
  K.swimmer=(u,v,fu,fv)=>bakePerson(k.P,u,S.Y-0.95,v,fu,fv,'stand',r);
  return K;}
// role: 'azdesk' (reception), 'azbar' (the pool bar), 'azwaiter' (the restaurant), 'azguest'; at: the hint's words
const AZ_AT={azdesk:S=>'at reception',azbar:S=>'at the pool bar',azwaiter:S=>'at '+S.rest,azguest:S=>''};
const AZ_SEEN=new Set();  // (a tile built again draws its people again: each is listed once)
const azPeople=(S,u,v,role)=>{const [x,z]=azW(S,u,v),key=S.id+':'+u.toFixed(2)+':'+v.toFixed(2);if(AZ_SEEN.has(key))return;AZ_SEEN.add(key);AZ_PPL.push({x,z,y:S.Y,role,S,where:'resort',at:AZ_AT[role](S)});};

// the main building, by style; returns the v of its front
function azMain(K,S,vb){const {r}=K,st=S.style;
  if(st==='modern'){const MW=64,MD=16,H=14,vf=vb+MD/2;
    K.w(0,-0.5,vb,MW,H+0.5,MD,0xf4f4f2,'ribbon');K.b(0,H,vb,MW+0.4,0.6,MD+0.4,0xe9eef2);K.b(0,H+0.6,vb,MW+0.6,0.25,MD+0.6,AZ_BLUE);K.sol(0,vb,MW,MD,H+0.9);
    for(let f=1;f<4;f++){const y=f*3.5,bv=vb-MD/2-1;K.b(0,y-0.12,bv,MW,0.2,2,0xf4f4f2);K.b(0,y+0.08,bv-0.95,MW,1.0,0.06,0xbfe0ee,K.k.GL);
      for(let u=-MW/2;u<=MW/2+0.1;u+=8)K.b(u,y+0.08,bv,0.16,1.0,2,0xf4f4f2);}
    K.b(0,4.4,vf+4,14,0.45,8,0xf4f4f2);K.b(0,4.85,vf+4,14.2,0.14,8.2,AZ_BLUE);K.under(0,vf+4,14,8,4.39,0xf4f4f2);
    for(const s of [-1,1]){K.b(s*6.4,0,vf+7.4,0.5,4.4,0.5,0xf4f4f2);K.sol(s*6.4,vf+7.4,0.5,0.5,4.4);}
    K.b(0,0,vf+0.08,8,3.2,0.12,0x9ec4d0,K.k.GL);K.b(0,3.2,vf+0.1,8.2,0.2,0.16,0x2b2d33);
    const L=S.sign.length*4*0.42;K.b(0,H+0.85,vf-0.5,L+0.6,0.12,0.4,0x2b2d33);signText(K.k.G,S.sign,0,S.Y+H+0.95,vf-0.3,0.42,0xbfe8ff,'+z');
    for(const s of [-1,1])K.lamp(s*4,4.0,vf+4,0.3);
    return vf;}
  if(st==='medi'){const MW=64,MD=16,H=10.5,vf=vb+MD/2,col=pick(CK_PLASTER,r),rc=pick(CK_TERRA,r);
    K.w(0,-0.5,vb,MW,H+0.5,MD,col,'classic');K.b(0,H,vb,MW+0.5,0.35,MD+0.5,0xf4efe6);K.rf(0,H+0.35,vb,MW+1.2,3,MD+1.2,rc,true,col);K.sol(0,vb,MW,MD,H+3.3);
    for(let f=1;f<3;f++)for(let u=-MW/2+4;u<MW/2-2;u+=6){K.b(u,f*3.5,vb-MD/2-0.5,2.6,0.15,1,0xf4efe6);K.b(u,f*3.5+0.15,vb-MD/2-0.95,2.6,0.9,0.06,0x2b2d33);}  // (little balconies on the sea side)
    K.b(0,-0.3,vf+1.9,MW-2,0.45,3.8,0xd8cdb6);
    for(let u=-MW/2+2;u<=MW/2-2+0.1;u+=4){K.b(u,0.15,vf+3.5,0.5,3.85,0.5,0xf4efe6);K.sol(u,vf+3.5,0.55,0.55,4);}
    K.b(0,4,vf+1.9,MW-1,1.0,4.0,col);K.under(0,vf+1.9,MW-1,4,3.99,0xf4efe6);K.rf(0,5,vf+1.9,MW-0.6,0.9,4.4,rc,true,col);
    signText(K.k.G,S.sign,0,S.Y+4.1,vf+3.93,0.16,0xffe2a8,'+z');
    for(let u=-MW/2+6;u<MW/2-4;u+=12)K.lamp(u,3.4,vf+2.4,0.3);
    K.b(0,0.15,vf+0.07,3,2.8,0.12,AZ_DARK);
    return vf+4;}
  // tropic: an open-sided lobby under a big thatched roof, a timber wing with a thatched roof either side
  const vf=vb+9;
  K.b(0,-0.1,vb,34,0.18,18,AZ_WOOD);
  for(const a of [-16,-8,0,8,16])for(const bb of [-8.5,8.5]){K.b(a,0,vb+bb,0.5,6,0.5,AZ_DARK);K.sol(a,vb+bb,0.5,0.5,6);}
  K.rf(0,6,vb,37,6.5,21,AZ_THATCH,true,AZ_THATCH);K.under(0,vb,36,20,5.99,0xb08c58);
  K.b(0,0,vb-4,10,1.1,1.2,AZ_DARK);K.sol(0,vb-4,10,1.2,1.1);K.b(0,1.1,vb-4,10.3,0.08,1.4,0xe8dcc4);  // (reception)
  K.person(-2,vb-4.9,0,1,'stand',[0x2a6f5a,0x3a2a20,0x1a1a1a]);azPeople(S,-2,vb-4.9,'azdesk');
  for(const s of [-1,1]){K.b(s*8,0,vb+2,4,0.45,1.6,0xe8dcc4);K.b(s*8,0.45,vb+2.7,4,0.5,0.25,0xe8dcc4);K.sol(s*8,vb+2,4,1.6,0.9);K.seat(s*8-1.6,vb+2,s*8+1.6,vb+2,0.45,0,-1);}
  for(const s of [-1,1]){const wu=s*30;K.w(wu,-0.5,vb,22,8,14,0xe8dcc4,'house');K.rf(wu,7.5,vb,23.5,4,15.5,AZ_THATCH,true,AZ_THATCH);K.sol(wu,vb,22,14,11);}
  K.b(0,4.6,vf+0.4,15,1.3,0.25,AZ_DARK);signText(K.k.G,S.sign,0,S.Y+4.8,vf+0.55,0.2,0xffe2a8,'+z');
  for(const a of [-12,0,12])K.lamp(a,5.2,vb,0.32);
  return vf;}
// a pool with round ends (L the straight between them, w across) on paving
function azPool(K,u,v,L,w){K.b(u,-0.15,v,L+w+3,0.24,w+3,ESTONE);K.b(u,0.09,v,L,0.02,w,EWATER);for(const s of [-1,1])K.cyl(u+s*L/2,0.09,v,w/2,0.02,EWATER,20);}
// a sun lounger (its head toward +v unless flipped) you can sit on
function azLounger(K,u,v,fv){K.b(u,0.12,v,0.8,0.3,1.9,0xf4f1ea);K.b(u,0.42,v+fv*0.75,0.8,0.4,0.3,0xf4f1ea);K.sol(u,v,0.8,1.9,0.5);K.seat(u-0.25,v,u+0.25,v,0.42,0,-fv);}
function azParasol(K,u,v,col){K.b(u,0.07,v,0.08,2.3,0.08,0x777777);K.cyl(u,2.3,v,1.5,0.5,col,10,0.05);K.sol(u,v,0.2,0.2,2.3);}
// a villa facing the sea (-v): the house, a terrace with a plunge pool and two loungers
function azVilla(K,S,u,v){const {r}=K,st=S.style;
  if(st==='modern'){K.w(u,-0.3,v,9,3.9,7,0xf6f6f4,'ribbon');K.b(u,3.6,v,9.6,0.3,7.6,0xf6f6f4);K.b(u,3.9,v,9.7,0.12,7.7,AZ_BLUE);K.b(u,0.1,v-3.54,6,2.6,0.06,0x9ec4d0,K.k.GL);}
  else if(st==='medi'){const col=pick(CK_PLASTER,r);K.w(u,-0.3,v,9,3.7,7,col,'classic');K.b(u,3.4,v,9.4,0.2,7.4,0xf4efe6);K.rf(u,3.6,v,9.8,1.8,7.8,pick(CK_TERRA,r),true,col);}
  else{K.w(u,-0.3,v,8,3.3,6,0xd9c4a0,'house');K.rf(u,3.0,v,10,2.8,8.4,AZ_THATCH,true,AZ_THATCH);for(const s of [-1,1])K.b(u+s*4.6,0,v-3.9,0.25,3,0.25,AZ_DARK);}
  K.sol(u,v,9,7,4.2);
  K.b(u,-0.1,v-5.5,9,0.18,4,st==='tropic'?AZ_WOOD:ESTONE);K.b(u+1.8,0.09,v-5.7,3.6,0.02,2.4,EWATER);
  for(const a of [-3.4,-2.2])azLounger(K,u+a,v-5.6,1);
  K.b(u,0,v+3.58,1.2,2.3,0.1,AZ_DARK);K.lamp(u+1.1,2.2,v+3.7,0.22);  // (its door on the path side, a lantern)
  if(r()<0.6)K.palm(u+(r()<0.5?-6:6),v-1);}
// the pool bar: a round thatched hut with a counter round it, stools, the barman
function azPoolBar(K,S,u,v){K.cyl(u,0,v,2.6,1.1,AZ_WOOD,16);K.cyl(u,1.1,v,2.75,0.08,0xe8dcc4,16);K.sol(u,v,5.0,5.0,1.2);
  for(let i=0;i<4;i++){const a=i/4*Math.PI*2+0.4;K.b(u+Math.cos(a)*2.2,1.18,v+Math.sin(a)*2.2,0.18,1.8,0.18,AZ_DARK);}
  K.cyl(u,3.0,v,4.0,1.9,AZ_THATCH,14,0.15);K.lamp(u,2.6,v,0.3);
  for(let i=0;i<5;i++){const a=Math.PI*(0.55+i*0.22),x=u+Math.cos(a)*3.4,z=v+Math.sin(a)*3.4;K.cyl(x,0,z,0.22,0.75,0x777777,8);}
  K.person(u-1.3,v,-1,0,'stand',[0xf4f4f0,0x1d2233,0x1a1a1a]);azPeople(S,u-1.3,v,'azbar');}
// the restaurant: an open-sided pavilion facing the sea, tables with chairs (seats) and diners, the counter at the back with the waiter
function azRestaurant(K,S,u,v){const {r}=K,st=S.style,RW=20,RD=14,rc=st==='tropic'?AZ_THATCH:st==='medi'?pick(CK_TERRA,r):0xf4f4f2;
  K.b(u,-0.1,v,RW,0.18,RD,st==='medi'?ESTONE:AZ_WOOD);
  for(const a of [-RW/2+0.4,0,RW/2-0.4])for(const b of [-RD/2+0.4,RD/2-0.4]){K.b(u+a,0,v+b,0.4,3.6,0.4,st==='modern'?0xf4f4f2:AZ_DARK);K.sol(u+a,v+b,0.4,0.4,3.6);}
  if(st==='modern'){K.b(u,3.6,v,RW+1,0.4,RD+1,0xf4f4f2);K.b(u,3.95,v,RW+1.1,0.12,RD+1.1,AZ_BLUE);}else K.rf(u,3.6,v,RW+1.4,st==='tropic'?3.4:2.2,RD+1.4,rc,true,st==='tropic'?AZ_THATCH:0xf4efe6);
  K.under(u,v,RW+0.8,RD+0.8,3.59,st==='tropic'?0xb08c58:0xf4f1ea);
  // the counter at the back (+v), shelves behind it, the name over it facing the tables
  const cv=v+RD/2-2.2;K.b(u,0,cv,9,1.1,0.9,AZ_DARK);K.b(u,1.1,cv,9.2,0.08,1.1,0xe8dcc4);K.sol(u,cv,9,0.9,1.15);
  K.b(u,0,v+RD/2-0.4,9,2.2,0.4,AZ_DARK);for(const y of [1.0,1.6])K.b(u,y,v+RD/2-0.7,8.5,0.05,0.3,0xe8dcc4);
  K.b(u,2.45,v+RD/2-0.45,Math.max(6,S.rest.length*0.48+1),0.75,0.12,0x2f3640);signText(K.k.G,S.rest.toUpperCase(),u,S.Y+2.6,v+RD/2-0.52,0.12,0xffe2a8,'-z');
  K.person(u+1.5,cv+0.95,0,-1,'stand',[0xf4f4f0,0x1d2233,0x1a1a1a]);azPeople(S,u+1.5,cv+0.95,'azwaiter');
  // tables: two rows of three, four chairs each, diners at some
  for(const a of [-6,0,6])for(const b of [-3.6,0.6]){const tu=u+a,tv=v+b;K.cyl(tu,0,tv,0.07,0.72,0x2b2d33,6);K.cyl(tu,0.72,tv,0.6,0.05,0xf4f1ea,14);K.sol(tu,tv,0.9,0.9,0.77);
    const [hx,hz]=azW(S,tu,tv);K.k.hlamps.push(hx,S.Y+3.2,hz,8,0.3);K.b(tu,3.0,tv,0.3,0.3,0.3,0xffe7b0,K.k.G);K.b(tu,3.3,tv,0.03,0.3,0.03,0x2b2d33);
    for(const [du,dv] of [[-1,0],[1,0],[0,-1],[0,1]]){const cu=tu+du*0.95,cvv=tv+dv*0.95;K.b(cu,0,cvv,0.45,0.45,0.45,AZ_WOOD);K.b(cu+du*0.2,0.45,cvv+dv*0.2,du?0.06:0.45,0.5,dv?0.06:0.45,AZ_WOOD);
      K.seat(cu-dv*0.1,cvv-du*0.1,cu+dv*0.1,cvv+du*0.1,0.45,-du,-dv);
      if(r()<0.38){K.person(cu,cvv,-du,-dv,'sit');azPeople(S,cu,cvv,'azguest');}}}}
// a resort's plan: its pieces
function azResortPlan(S){const W=S.W,D=S.D,st=S.style,r=rng(S.seed),vb=D/2-22-8,vf0=vb+8,tv0=vb-10,tv1=-D/2+26,pv=(tv0+tv1)/2;
  // the ground: a lawn in cells, each its own piece
  for(let a=-W/2;a<W/2-0.1;a+=25)for(let b=-D/2;b<D/2-0.1;b+=26){const su=Math.min(25,W/2-a),sv=Math.min(26,D/2-b);azPiece(S,a+su/2,b+sv/2,K=>K.b(a+su/2,-0.15,b+sv/2,su,0.2,sv,AZ_LAWN));}
  // the wall along the road (in pieces), the gate's pillars with lanterns, the name on a stone panel inside
  for(const [a,b] of [[-W/2,-W/4],[-W/4,-5],[5,W/4],[W/4,W/2]])azPiece(S,(a+b)/2,D/2,K=>ckWall(K,a,b,D/2,[],1.4));
  azPiece(S,0,D/2,K=>{for(const s of [-1,1]){K.b(s*5,-0.4,D/2,1.1,3.2,1.1,ESTONE2);K.b(s*5,2.8,D/2,1.3,0.16,1.3,ESTONE);K.lamp(s*5,2.96,D/2,0.4);K.sol(s*5,D/2,1.1,1.1,3.2);}
    const L=S.sign.length*4*0.12;K.b(-12,0,D/2-2.5,L+1.2,1.4,0.7,ESTONE2);K.sol(-12,D/2-2.5,L+1.2,0.7,1.4);signText(K.k.G,S.sign,-12,S.Y+0.45,D/2-2.13,0.12,st==='modern'?0xbfe8ff:0xffe2a8,'+z');});
  // the hedges down the sides and along the beach (gaps for the paths to the beach)
  for(const s of [-1,1])for(let b=-D/2+1;b<D/2-1.5;b+=32){const e=Math.min(b+32,D/2-1.5);azPiece(S,s*(W/2-0.5),(b+e)/2,K=>K.hedge(s*(W/2-0.5),(b+e)/2,1,e-b,1.6));}
  for(const [a,b] of [[-W/2+1,-49],[-45,-2.5],[2.5,45],[49,W/2-1]])azPiece(S,(a+b)/2,-D/2+0.5,K=>K.hedge((a+b)/2,-D/2+0.5,b-a,1,1.1));
  // the forecourt: paving from the gate to the door, cars parked either side, flowers, palms
  azPiece(S,0,(vf0+D/2)/2,K=>{const {r}=K;K.b(0,-0.1,(vf0+D/2)/2,34,0.17,D/2-vf0,AZ_PAVE);
    for(const s of [-1,1]){K.b(s*19.5,-0.05,(vf0+D/2)/2+2,3,0.3,D/2-vf0-8,pick([0xb84a6a,0xe0a33a,0x9b5fc0,0xd9574a],r));K.palm(s*23,D/2-5);K.palm(s*23,vf0+5);
      for(const dv of [6,10.5])if(r()<0.75)K.car(s*13.5,vf0+dv+4,-s,0);}});
  // the main building
  azPiece(S,0,vb,K=>azMain(K,S,vb));
  // the pool terrace: paving, the pool and a children's pool, loungers in rows both sides, parasols, guests, the pool bar
  azPiece(S,0,pv,K=>{const {r}=K,L=26,w=11,cols=[0xf2f2f2,AZ_BLUE,0xe8d6a8,0xc8322b,0x2a8f7a];K.b(0,-0.1,(tv0+tv1)/2,72,0.17,tv0-tv1,AZ_PAVE);azPool(K,0,pv,L,w);
    K.cyl(-29,-0.12,pv,4.3,0.22,ESTONE,18);K.cyl(-29,0.1,pv,3.4,0.02,EWATER,18);
    for(const s of [-1,1])for(let a=-18;a<=18;a+=2.4){const lv=pv+s*(w/2+3.4);azLounger(K,a,lv,s);if(Math.round(a/2.4)%2===0)azParasol(K,a+1.2,lv+s*1.3,pick(cols,r));
      if(r()<0.3){K.person(a,lv,0,-s,'sit');azPeople(S,a,lv,'azguest');}}
    for(let i=0;i<5;i++)K.swimmer((r()-0.5)*(L+4),pv+(r()-0.5)*(w-3),r()-0.5,r()-0.5);
    for(let i=0;i<2;i++)K.swimmer(-29+(r()-0.5)*3,pv+(r()-0.5)*3,1,0);
    for(const s of [-1,1])for(const b of [tv0-2,tv1+2])K.palm(s*34,b);
    for(const a of [-30,-10,10,30])K.post(a,tv0-1.2);});
  azPiece(S,31,pv,K=>azPoolBar(K,S,31,pv));
  // the paths: down each side between the terrace and the villas, and from the terrace to the beach
  for(const s of [-1,1])azPiece(S,s*47,0,K=>{K.b(s*47,-0.1,(vf0-D/2)/2,2.4,0.18,vf0+D/2,AZ_PAVE);for(let b=vf0-4;b>-D/2+6;b-=14)K.post(s*45.6,b);});
  azPiece(S,0,(tv1-D/2)/2,K=>K.b(0,-0.1,(tv1-D/2)/2,3,0.18,tv1+D/2,AZ_PAVE));
  // the villas: a column down each side, facing the sea, a path to each door
  for(const s of [-1,1])for(let b=vf0-3,i=0;b>-D/2+18;b-=15,i++){const vu=s*60;azPiece(S,vu,b,K=>{azVilla(K,S,vu,b);K.b((s*47+vu)/2,-0.1,b+4.6,Math.abs(vu-s*47)-2,0.18,1.6,AZ_PAVE);});}
  // the restaurant on the beach side, and palms on the lawn there
  azPiece(S,-22,-D/2+13,K=>azRestaurant(K,S,-22,-D/2+12.5));
  azPiece(S,22,-D/2+13,K=>{const {r}=K;for(let i=0;i<6;i++)K.palm(10+r()*24,-D/2+5+r()*14);});
  azDrivePiece(S);}
// the helipad's plan: one piece (it fits in a tile's reach)
function azHeliPlan(S){const W=S.W,D=S.D,pv=-5;
  azPiece(S,0,0,K=>{const {k}=K;K.b(0,-0.15,0,W,0.22,D,0xa9a59b);
    K.cyl(0,0.07,pv,9.3,0.02,0xf2c230,40);K.cyl(0,0.08,pv,8.8,0.02,0x8a8780,40);
    K.b(-1.6,0.1,pv,0.8,0.01,5,0xf4f4f0);K.b(1.6,0.1,pv,0.8,0.01,5,0xf4f4f0);K.b(0,0.1,pv,2.4,0.01,0.8,0xf4f4f0);  // (the H)
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;K.b(Math.cos(a)*9.7,0.07,pv+Math.sin(a)*9.7,0.22,0.1,0.22,i%3?0x60ff80:0xffffff,k.G);}
    // the lounge on the road side: glass, a flat roof, the name over its door
    const lv=D/2-8;K.w(-8,-0.3,lv,14,4.3,6,0x8fb4c8,'glass');K.b(-8,4.0,lv,14.6,0.4,6.6,0x2f3a48);K.sol(-8,lv,14,6,4.4);
    K.b(-8,0,lv+3.05,2,2.4,0.1,0x2b3340);K.b(-8,3.05,lv+3.08,9.5,0.85,0.12,0x2f3a48);signText(k.G,'AZURE HELIPAD',-8,S.Y+3.2,lv+3.16,0.12,0x8fd8ff,'+z');
    K.b(-8,-0.3,lv-4.2,3,2.6,0.1,0x2b3340);  // (its door onto the pad)
    for(const a of [-13,-3])K.seat(a-0.8,lv+4.2,a+0.8,lv+4.2,0.45,0,1);
    for(const a of [-13,-3]){K.b(a,0,lv+4.2,1.7,0.45,0.45,AZ_WOOD);}
    // a windsock, lamps at the corners, a palm or two
    K.cyl(W/2-3,0,-D/2+3,0.07,6,0xd8d4c8,6);K.k.P.tube(W/2-3,S.Y+6,-D/2+3,W/2-1.4,S.Y+5.7,-D/2+3,0.32,0.12,0xf28a1e,8);K.sol(W/2-3,-D/2+3,0.2,0.2,6);
    for(const [a,b] of [[-W/2+1,-D/2+1],[W/2-1,-D/2+1],[W/2-1,D/2-1]])K.post(a,b);
    K.palm(-W/2+3,D/2-3);K.palm(W/2-12,D/2-3);});
  azDrivePiece(S);}
// the drive or path from the road across the front bank to the gate: level with the road over its verge, then up to the site
function azDrivePiece(S){const [gu,gw]=S.gate;
  azPiece(S,gu,S.D/2+2,K=>{const {k}=K,v0=S.D/2,v1=v0+S.fb,v2=v1+RD_FLAT+0.4,R=rdNear(...azW(S,gu,v2)),ry=R?R.y:S.Y;
    const q=(a,b,ya,yb)=>k.P.quad([[gu-gw/2,yb,b],[gu+gw/2,yb,b],[gu+gw/2,ya,a],[gu-gw/2,ya,a]],[0,1,0],AZ_PAVE);  // (u, v: drawn inside the site's frame; wound to face up)
    q(v0,v1,S.Y+0.09,ry+0.09);q(v1,v2,ry+0.09,ry+RD_Y-0.01);});}
for(const S of AZ_SITES)if(S.kind==='resort')azResortPlan(S);else azHeliPlan(S);
// a tile's share (from v2Chunk): its pieces, each in its site's frame, and the lamps along the island's roads
const AZ={heli:null};
function azDraw(k,cx,cz){const key=wrapCX(cx)+','+wrapCZ(cz),X=k.ox+(wrapCX(cx)-cx)*CH,Z=k.oz+(wrapCZ(cz)-cz)*CH;
  for(const P of AZ_TILES.get(key)||[]){const S=P.S,K=azKit(k,S,rng(P.seed));twFrame([k.B,k.P,k.G,k.I,k.GL],S.x-X,S.z-Z,S.h,()=>P.f(K));}
  // the helicopter on its pad: made the first time its tile is built (the tile isn't in `chunks` yet to measure)
  const H=AZ_HELI;if(!AZ.heli&&Math.floor(H.x/CH)+','+Math.floor(H.z/CH)===key){const [x,z]=azW(H,0,-5);AZ.heli=makeHeli('azure',x,z,H.h-Math.PI/2,H.Y+0.08);}
  azLamps(k,key,X,Z);}
// lamps along Azure Isle's roads: every 40 m on alternate sides, kept off the helipad's path
const AZ_ROADS=['Lagoon Road','Bay Road','Cove Road'];
function azLamps(k,key,X,Z){for(const E of RD_EDGES){if(!AZ_ROADS.includes(E.name))continue;
  for(let i=0;i<E.pts.length;i++){const s=i*RD_STEP;if(s%40!==0||s<E.t0+10||s>E.t1-10)continue;const side=(s/40)%2?1:-1,x=E.pts[i][0]+E.nrm[i][0]*side*(RD_HW+1.2),z=E.pts[i][1]+E.nrm[i][1]*side*(RD_HW+1.2);
    if(Math.floor(x/CH)+','+Math.floor(z/CH)!==key)continue;const [gx,gz]=azW(AZ_HELI,AZ_HELI.gate[0],AZ_HELI.D/2+8);if(Math.hypot(x-gx,z-gz)<9)continue;
    const y=E.y[i]+RD_Y-0.1,lx=x-X,lz=z-Z;
    k.P.cyl(lx,y,lz,0.14,0.4,0x22262c,8,0.1);k.P.cyl(lx,y+0.4,lz,0.07,3.6,0x22262c,8,0.05,{top:false});k.P.box(lx,y+3.95,lz,0.42,0.12,0.42,0x22262c);k.G.box(lx,y+4.07,lz,0.32,0.42,0.32,0xffe7b0);k.P.box(lx,y+4.49,lz,0.5,0.1,0.5,0x22262c);
    k.hlamps.push(x,y+4.2,z,13,0.45);k.glows.push(x,y+4.25,z,1.2,1,0.9,0.7);k.boxes.push([x-0.18,z-0.18,x+0.18,z+0.18,y+4.6,y-1]);}}}
// the maps: each site pale over the land, its name once zoomed in
const azPoly=S=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>azW(S,a*S.W/2,b*S.D/2));
function azOnMap(g,ox,oz){g.fillStyle='rgba(214,206,186,.85)';
  for(const S of AZ_SITES){g.beginPath();azPoly(S).forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](bmX(x+ox),bmZ(z+oz)));g.fill();}
  if(BM.s>0.15)for(const S of AZ_SITES)bmLabel(g,S.title,bmX(S.x+ox),bmZ(S.z+oz)+(S.kind==='heli'?22:0),11,'700','rgba(20,23,31,.75)');}  // (the helipad's under it: the island's name is just above)
function azOnMini(mg){mg.fillStyle='#d8cfbe';for(const S of AZ_SITES){mg.beginPath();azPoly(S).forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.fill();}}
// the restaurant or bar you're by (for js/v2things.js): its menu
const azMenu=o=>o.role==='azbar'?AZ_BAR:o.S.menu;
export {AZ_GAP,AZ_FB,AZ_BANK,AZ_PAVE,AZ_WOOD,AZ_DARK,AZ_THATCH,AZ_LAWN,AZ_BLUE,AZ_RESORTS,AZ_BAR,azW,azL,azSiteY,AZ_SITES,AZ_HELI,
  AZ_CELL,AZ_GRID,azNear,azLevel,azClear,AZ_PIECES,AZ_TILES,AZ_PPL,azPiece,azKit,AZ_AT,AZ_SEEN,azPeople,azMain,azPool,azLounger,azParasol,
  azVilla,azPoolBar,azRestaurant,azResortPlan,azHeliPlan,azDrivePiece,AZ,azDraw,AZ_ROADS,azLamps,azPoly,azOnMap,azOnMini,
  azMenu};

/* ---------- world v2: Azure Isle's resorts and helipad ---------- */
import {CH,HAIRS,PANTS,SHIRTS,SKINS,clamp,pick,rng} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera} from './renderer.js';
import {groundY} from './world.js';
import {bakePerson} from './cruise.js';
import {ESTONE,ESTONE2,EWATER} from './estate.js';
import {animPerson,drawCrowd,makeCrowd,makePed,setPose,sitPose,standPose} from './people.js';
import {signText} from './depots.js';
import {dayT} from './daynight.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {rain} from './weather.js';
import {makeHeli} from './helicopter.js';
import {seat} from './seats.js';
import {v2Hn,v2Wrap} from './v2.js';
import {addSpace} from './v2space.js';
import {RD_EDGES,RD_FLAT,RD_HW,RD_NODES,RD_RT,RD_STEP,RD_Y,rdNear} from './v2roads.js';
import {twFrame} from './v2town.js';
import {CK_PLASTER,CK_TERRA,ckKit,ckWall} from './v2coral.js';
import {crowdK,inView} from './index.js';  // (files loaded later: index.js runs every module in order)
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

/* the rooms you walk into (js/v2space.js): each resort's lobby and villas, in its frame: {cu, cv, W, D, g0, H} */
function azRoom(x,z){const q=azNear(x,z);if(!q)return null;const [L,X,Z]=q;for(const S of L){if(!S.rooms)continue;const [u,v]=azL(S,X,Z);
  for(const R of S.rooms)if(Math.abs(u-R.cu)<R.W/2&&Math.abs(v-R.cv)<R.D/2)return [S,R];}return null;}
const azFloor=(x,z,y)=>{const q=azRoom(x,z);return q?q[0].Y+q[1].g0:null;};
const azCeil=(x,z,y)=>{const q=azRoom(x,z);return q?q[0].Y+q[1].H-0.05:null;};
const azIn=(x,z,y)=>{const q=azRoom(x,z);return !!q&&(y===undefined||y<q[0].Y+q[1].H);};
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

// a resort's layout down its middle (v): the main building's middle vb, the forecourt's start vf0, the pool terrace
// from tv0 down to tv1 with the pool at pv; the villa rows (vr); the restaurant's middle (ru, rv)
function azGeo(S){const D=S.D,vb=D/2-30,vf0=vb+8,tv0=vb-10,tv1=-D/2+26,vr=[];for(let b=vf0-3;b>-D/2+18;b-=15)vr.push(b);
  return {vb,vf0,tv0,tv1,pv:(tv0+tv1)/2,vr,ru:-22,rv:-D/2+12.5,lx:S.style==='tropic'?-5.6:0};}
// is a lounger or chair taken by one of the baked (still) guests? fixed by its place, so the moving guests know too
const azOcc=(S,u,v,p)=>{const h=Math.sin(S.seed*12.9898+u*78.233+v*37.719)*43758.5453;return h-Math.floor(h)<p;};
// a room you walk into (one storey): outer walls in pieces round their openings (outside on k.P, a lining inside on
// k.I), glass in the windows, frames, a floor g0 up, a ceiling at H, ceiling lights; solid but for the doorways (one a
// wall at most). R: {cu, cv (its middle), W, D, H, T (wall), g0, col, floor, f, b, l, r (each wall's openings, [s0,
// s1, y0, y1] along it: along u for f (+v) and b (-v), along v for l (-u) and r (+u); a doorway starts at g0), lights}
function azShell(K,R){const {k}=K,{cu,cv,W,D,H,T,g0,col}=R,LIN=R.lin||0xf3f0ea,FR=0x2b2f36;
  const box=(G,a,y,b,sa,h,sb,c)=>K.b(cu+a,y,cv+b,sa,h,sb,c,G),I=(a,y,b,sa,h,sb,c)=>box(k.I,a,y,b,sa,h,sb,c),S=(a,b,sa,sb,top,bot)=>K.sol(cu+a,cv+b,sa,sb,top,bot);
  const walls=[{ax:'a',at:D/2-T/2,inn:-1,len:W/2,op:R.f||[]},{ax:'a',at:-D/2+T/2,inn:1,len:W/2,op:R.b||[]},{ax:'b',at:W/2-T/2,inn:-1,len:D/2,op:R.r||[]},{ax:'b',at:-W/2+T/2,inn:1,len:D/2,op:R.l||[]}];
  for(const Wl of walls){const L=Wl.len,piece=(s0,s1,y0,y1)=>{if(s1-s0<0.01||y1-y0<0.01)return;const m=(s0+s1)/2,l=s1-s0,li=Wl.at+Wl.inn*(T/2+0.012);
      if(Wl.ax==='a'){box(k.P,m,y0,Wl.at,l,y1-y0,T,col);if(y1>g0)I(m,Math.max(y0,g0),li,l,Math.min(y1,H)-Math.max(y0,g0),0.02,LIN);}
      else{box(k.P,Wl.at,y0,m,T,y1-y0,l,col);if(y1>g0)I(li,Math.max(y0,g0),m,0.02,Math.min(y1,H)-Math.max(y0,g0),l,LIN);}};
    const op=Wl.op.slice().sort((p,q)=>p[0]-q[0]),cuts=[-L,L];for(const o of op)cuts.push(o[0],o[1]);cuts.sort((p,q)=>p-q);
    for(let i=0;i+1<cuts.length;i++){const s0=cuts[i],s1=cuts[i+1];if(s1-s0<0.01)continue;const sm=(s0+s1)/2,hit=op.filter(o=>o[0]<sm&&o[1]>sm).sort((p,q)=>p[2]-q[2]);
      let y=-0.3;for(const o of hit){piece(s0,s1,y,o[2]);y=o[3];}piece(s0,s1,y,H+0.05);}
    for(const [s0,s1,y0,y1] of op){const m=(s0+s1)/2,l=s1-s0,door=y0===g0;
      const fr=(a,y,b,sa,h,sb)=>Wl.ax==='a'?box(k.P,a,y,b,sa,h,sb,FR):box(k.P,b,y,a,sb,h,sa,FR);
      if(!door){if(Wl.ax==='a')box(k.GL,m,y0,Wl.at,l,y1-y0,0.04,0xcfe6f0);else box(k.GL,Wl.at,y0,m,0.04,y1-y0,l,0xcfe6f0);}
      if(!door)fr(m,y0-0.04,Wl.at,l+0.06,0.09,T+0.08);fr(m,y1-0.05,Wl.at,l+0.06,0.09,T+0.08);fr(s0+0.01,y0,Wl.at,0.08,y1-y0,T+0.08);fr(s1-0.01,y0,Wl.at,0.08,y1-y0,T+0.08);  // (deeper than the wall and its lining: no face of it lies close to theirs)
      if(!door&&l>3)for(let q=1;q<Math.round(l/2.2);q++)fr(s0+l*q/Math.round(l/2.2),y0,Wl.at,0.06,y1-y0,T+0.07);}
    const solid=(s0,s1,bot,top)=>{if(s1-s0<0.01)return;const m=(s0+s1)/2,l=s1-s0;if(Wl.ax==='a')S(m,Wl.at,l,T,top,bot);else S(Wl.at,m,T,l,top,bot);};
    const dr=op.find(o=>o[2]===g0);if(dr){solid(-L,dr[0],-0.5,H);solid(dr[1],L,-0.5,H);solid(dr[0],dr[1],dr[3],H);}else solid(-L,L,-0.5,H);}
  box(k.P,0,-0.3,0,W+0.1,g0+0.27,D+0.1,R.plinth||0xb9b2a4);I(0,g0-0.04,0,W-2*T+0.03,0.04,D-2*T+0.03,R.floor);
  {const a=W/2-T,b=D/2-T,Y=K.Y+H-0.01,q=[[cu-a,Y,cv-b],[cu+a,Y,cv-b],[cu+a,Y,cv+b],[cu-a,Y,cv+b]];k.I.quad(q,[0,1,0],LIN);}  // (the ceiling, facing down)
  for(const [a,b] of R.lights||[]){box(k.G,a,H-0.04,b,1.1,0.03,1.1,0xfff1cc);const [x,z]=azW(K.P,cu+a,cv+b);k.hlamps.push(x,K.Y+H-0.4,z,7,0.32);}}
// the main building, by style; returns the v of its front
function azMain(K,S,vb){const {r}=K,st=S.style;
  if(st==='modern'){const MW=64,MD=16,H=14,vf=vb+MD/2;
    azBlock(K,vb,MW,MD,H,0xf4f4f2,'ribbon');K.b(0,H,vb,MW+0.4,0.6,MD+0.4,0xe9eef2);K.b(0,H+0.6,vb,MW+0.6,0.25,MD+0.6,AZ_BLUE);azLobby(K,S,vb,0xf4f4f2);
    for(let f=1;f<4;f++){const y=f*3.5,bv=vb-MD/2-1;K.b(0,y-0.12,bv,MW,0.2,2,0xf4f4f2);K.b(0,y+0.08,bv-0.95,MW,1.0,0.06,0xbfe0ee,K.k.GL);
      for(let u=-MW/2;u<=MW/2+0.1;u+=8)K.b(u,y+0.08,bv,0.16,1.0,2,0xf4f4f2);}
    K.b(0,4.4,vf+4,14,0.45,8,0xf4f4f2);K.b(0,4.85,vf+4,14.2,0.14,8.2,AZ_BLUE);K.under(0,vf+4,14,8,4.39,0xf4f4f2);
    for(const s of [-1,1]){K.b(s*6.4,0,vf+7.4,0.5,4.4,0.5,0xf4f4f2);K.sol(s*6.4,vf+7.4,0.5,0.5,4.4);}
    const L=S.sign.length*4*0.42;K.b(0,H+0.85,vf-0.5,L+0.6,0.12,0.4,0x2b2d33);signText(K.k.G,S.sign,0,S.Y+H+0.95,vf-0.3,0.42,0xbfe8ff,'+z');
    for(const s of [-1,1])K.lamp(s*4,4.0,vf+4,0.3);
    return vf;}
  if(st==='medi'){const MW=64,MD=16,H=10.5,vf=vb+MD/2,col=pick(CK_PLASTER,r),rc=pick(CK_TERRA,r);
    azBlock(K,vb,MW,MD,H,col,'classic');K.b(0,H,vb,MW+0.5,0.35,MD+0.5,0xf4efe6);K.rf(0,H+0.35,vb,MW+1.2,3,MD+1.2,rc,true,col);K.sol(0,vb,MW,MD,H+3.3,H);azLobby(K,S,vb,col);
    for(let f=1;f<3;f++)for(let u=-MW/2+4;u<MW/2-2;u+=6){K.b(u,f*3.5,vb-MD/2-0.5,2.6,0.15,1,0xf4efe6);K.b(u,f*3.5+0.15,vb-MD/2-0.95,2.6,0.9,0.06,0x2b2d33);}  // (little balconies on the sea side)
    K.b(0,-0.3,vf+1.9,MW-2,0.45,3.8,0xd8cdb6);
    for(let u=-MW/2+2;u<=MW/2-2+0.1;u+=4){K.b(u,0.15,vf+3.5,0.5,3.85,0.5,0xf4efe6);K.sol(u,vf+3.5,0.55,0.55,4);}
    K.b(0,4,vf+1.9,MW-1,1.0,4.0,col);K.under(0,vf+1.9,MW-1,4,3.99,0xf4efe6);K.rf(0,5,vf+1.9,MW-0.6,0.9,4.4,rc,true,col);
    signText(K.k.G,S.sign,0,S.Y+4.1,vf+3.93,0.16,0xffe2a8,'+z');
    for(let u=-MW/2+6;u<MW/2-4;u+=12)K.lamp(u,3.4,vf+2.4,0.3);
    return vf+4;}
  // tropic: an open-sided lobby under a big thatched roof, a timber wing with a thatched roof either side
  const vf=vb+9;
  K.b(0,-0.1,vb,34,0.18,18,AZ_WOOD);
  for(const a of [-16,-8,0,8,16])for(const bb of [-8.5,8.5]){K.b(a,0,vb+bb,0.5,6,0.5,AZ_DARK);K.sol(a,vb+bb,0.5,0.5,6);}
  K.rf(0,6,vb,37,6.5,21,AZ_THATCH,true,AZ_THATCH);K.under(0,vb,36,20,5.99,0xb08c58);
  K.b(0,0,vb-4,8,1.1,1.2,AZ_DARK);K.sol(0,vb-4,8,1.2,1.1);K.b(0,1.1,vb-4,8.3,0.08,1.4,0xe8dcc4);  // (reception)
  K.person(-2,vb-4.9,0,1,'stand',[0x2a6f5a,0x3a2a20,0x1a1a1a]);azPeople(S,-2,vb-4.9,'azdesk');
  for(const s of [-1,1]){K.b(s*11,0,vb+2,4,0.45,1.6,0xe8dcc4);K.b(s*11,0.45,vb+2.7,4,0.5,0.25,0xe8dcc4);K.sol(s*11,vb+2,4,1.6,0.9);K.seat(s*11-1.6,vb+2,s*11+1.6,vb+2,0.45,0,-1);}
  for(const s of [-1,1]){const wu=s*30;K.w(wu,-0.5,vb,22,8,14,0xe8dcc4,'house');K.rf(wu,7.5,vb,23.5,4,15.5,AZ_THATCH,true,AZ_THATCH);K.sol(wu,vb,22,14,11);}
  K.b(0,4.6,vf+0.4,15,1.3,0.25,AZ_DARK);signText(K.k.G,S.sign,0,S.Y+4.8,vf+0.55,0.2,0xffe2a8,'+z');
  for(const a of [-12,0,12])K.lamp(a,5.2,vb,0.32);
  return vf;}
// the building's ends (solid from the ground) and the floors over the lobby (solid from its ceiling up)
const AZ_LW=30,AZ_LH=4.2;  // (the lobby's width, its ceiling)
function azBlock(K,vb,MW,MD,H,col,fac){const ew=(MW-AZ_LW)/2;for(const s of [-1,1]){K.w(s*(AZ_LW/2+ew/2),-0.5,vb,ew,H+0.5,MD,col,fac);K.sol(s*(AZ_LW/2+ew/2),vb,ew,MD,H+0.9);}
  K.w(0,AZ_LH,vb,AZ_LW,H-AZ_LH,MD,col,fac);K.sol(0,vb,AZ_LW,MD,H+0.9,AZ_LH);}
// the lobby: glass walls front and back with a doorway in each, reception (the receptionist), sofas, columns, plants
function azLobby(K,S,vb,col){const g0=0.15,win=[[-13.4,-2.4,g0+0.25,3.8],[2.4,13.4,g0+0.25,3.8]],door=[-1.6,1.6,g0,g0+2.9];
  azShell(K,{cu:0,cv:vb,W:AZ_LW,D:16,H:AZ_LH,T:0.3,g0,col,floor:0xe4ddd0,f:[door,...win],b:[door,...win],lights:[[-8,-3],[8,-3],[-8,3],[8,3],[0,0]]});
  const I=(a,y,b,sa,h,sb,c)=>K.b(a,y,vb+b,sa,h,sb,c,K.k.I);
  I(-8,g0,-2,6,1.1,1,0x6b4a2f);I(-8,g0+1.1,-2,6.2,0.06,1.2,0xe8dcc4);K.sol(-8,vb-2,6,1,g0+1.15);I(-8,g0,-6.9,5,2.4,0.3,0x2f3640);
  signText(K.k.G,S.title.toUpperCase(),-8,S.Y+g0+2.75,vb-7.0,0.07,0xffe2a8,'+z');I(-8,g0+2.6,-7.0,S.title.length*0.28+0.6,0.55,0.08,0x2f3640);
  K.person(-8,vb-3.1,0,1,'stand',[0x1f4a6b,0x1d2233,0x1a1a1a]);azPeople(S,-8,vb-3.1,'azdesk');
  I(8,g0,0,4,0.012,5,0xc9b89a);for(const s of [-1,1]){I(8,g0,s*1.9,3.2,0.45,0.9,0x5d6b7a);I(8,g0+0.45,s*2.25,3.2,0.45,0.2,0x55626f);K.sol(8,vb+s*1.9,3.2,0.9,g0+0.9);K.seat(6.8,vb+s*1.9,9.2,vb+s*1.9,g0+0.45,0,-s);}
  I(8,g0,0,1.4,0.4,0.8,0x8a6240);K.sol(8,vb,1.4,0.8,g0+0.4);
  for(const a of [-5,5])for(const b of [-4.5,4.5]){I(a,g0,b,0.6,AZ_LH-g0,0.6,0xe9e4da);K.sol(a,vb+b,0.6,0.6,AZ_LH);}
  for(const [a,b] of [[-13.6,6.6],[13.6,6.6],[13.6,-6.6]]){I(a,g0,b,0.5,0.55,0.5,0x8a5a3a);K.k.I.blob(a,S.Y+g0+0.55,vb+b,0.9,1.4,0.9,0x3f7a3a,{seg:7,rings:4});K.sol(a,vb+b,0.6,0.6,1.8);}}
// a pool with round ends (L the straight between them, w across) on paving
function azPool(K,u,v,L,w){K.b(u,-0.15,v,L+w+3,0.24,w+3,ESTONE);K.b(u,0.09,v,L,0.02,w,EWATER);for(const s of [-1,1])K.cyl(u+s*L/2,0.09,v,w/2,0.02,EWATER,20);}
// a sun lounger (its head toward +v unless flipped) you can sit on
function azLounger(K,u,v,fv){K.b(u,0.12,v,0.8,0.3,1.9,0xf4f1ea);K.b(u,0.42,v+fv*0.75,0.8,0.4,0.3,0xf4f1ea);K.sol(u,v,0.8,1.9,0.5);K.seat(u-0.25,v,u+0.25,v,0.42,0,-fv);}
function azParasol(K,u,v,col){K.b(u,0.07,v,0.08,2.3,0.08,0x777777);K.cyl(u,2.3,v,1.5,0.5,col,10,0.05);K.sol(u,v,0.2,0.2,2.3);}
// a villa facing the sea (-v), one you walk into (AZ_VW x AZ_VD): a door on the path side, a wide opening onto the
// terrace and a big window on the sea side, a window at each end; inside a bed, bedside lamps, a sofa (a seat), a
// coffee table, a desk under the front window, a wardrobe, a rug; the roof by style; outside its terrace with a
// plunge pool and two loungers
const AZ_VW=9,AZ_VD=7,AZ_VH=3.1,AZ_VG=0.15;
function azVilla(K,S,u,v){const {r,k}=K,st=S.style,g0=AZ_VG,H=AZ_VH,col=st==='modern'?0xf6f6f4:st==='medi'?pick(CK_PLASTER,r):0xd9c4a0;
  azShell(K,{cu:u,cv:v,W:AZ_VW,D:AZ_VD,H,T:0.2,g0,col,floor:st==='tropic'?0xb08a62:0xe4ddd0,lin:st==='tropic'?0xe8dcc4:0xf3f0ea,
    f:[[-0.55,0.55,g0,g0+2.3],[1.9,3.7,g0+0.9,g0+2.3]],b:[[-3.8,-1.0,g0,g0+2.45],[0.2,3.8,g0+0.45,g0+2.45]],l:[[-1.4,1.4,g0+0.9,g0+2.3]],r:[[-1.4,1.4,g0+0.9,g0+2.3]],lights:[[0,0]]});
  if(st==='modern'){K.b(u,H,v,AZ_VW+0.6,0.3,AZ_VD+0.6,0xf6f6f4);K.b(u,H+0.3,v,AZ_VW+0.7,0.12,AZ_VD+0.7,AZ_BLUE);}
  else if(st==='medi'){K.b(u,H,v,AZ_VW+0.4,0.2,AZ_VD+0.4,0xf4efe6);K.rf(u,H+0.2,v,AZ_VW+0.8,1.8,AZ_VD+0.8,pick(CK_TERRA,r),true,col);}
  else{K.b(u,H,v,AZ_VW+0.2,0.15,AZ_VD+0.2,AZ_DARK);K.rf(u,H+0.15,v,AZ_VW+1.2,2.8,AZ_VD+1.4,AZ_THATCH,true,AZ_THATCH);for(const s of [-1,1])K.b(u+s*4.9,0,v-4.1,0.25,H,0.25,AZ_DARK);}
  K.sol(u,v,AZ_VW,AZ_VD,H+2.5,H);
  // inside (a across from u, b from v): the bed's head against the right end wall, the sofa against the left
  const I=(a,y,b,sa,h,sb,c)=>K.b(u+a,g0+y,v+b,sa,h,sb,c,k.I),bed=pick([0x7fa3c4,0xc98a6a,0x8fb07a,0xd8c27a],r);
  I(3.2,0,0.4,2.1,0.45,1.7,0xf4f1ea);I(3.35,0.45,0.4,1.8,0.12,1.75,bed);I(4.2,0.45,0.4,0.4,0.12,1.4,0xffffff);I(4.32,0,0.4,0.1,1.1,1.9,st==='tropic'?AZ_DARK:0x8a6240);K.sol(u+3.2,v+0.4,2.1,1.7,g0+0.6);
  for(const sd of [-1,1]){I(4.05,0,0.4+sd*1.25,0.45,0.5,0.45,0x8a6240);I(4.05,0.5,0.4+sd*1.25,0.16,0.28,0.16,0xfff1cc,k.G);}
  I(-3.85,0,0,0.85,0.45,2.0,0x5d6b7a);I(-4.2,0.45,0,0.22,0.5,2.0,0x55626f);K.sol(u-3.85,v,0.85,2.0,g0+0.9);K.seat(u-3.8,v-0.7,u-3.8,v+0.7,g0+0.45,1,0);
  I(-2.6,0,0,0.6,0.38,1.1,0x8a6240);K.sol(u-2.6,v,0.6,1.1,g0+0.4);I(-1.2,0,0.2,2.6,0.012,2.0,pick([0xc9b89a,0xb7a3c9,0x9ec4c0],r));
  I(2.8,0,3.0,1.6,0.75,0.6,0x8a6240);I(2.8,0,2.35,0.45,0.45,0.45,0x2f3640);K.sol(u+2.8,v+3.0,1.6,0.6,g0+0.8);
  I(-3.6,0,2.95,1.3,2.1,0.6,0xe2ddd2);K.sol(u-3.6,v+2.95,1.3,0.6,g0+2.1);
  // the terrace: its deck, a plunge pool, two loungers; a lantern by the door
  K.b(u,-0.1,v-5.5,AZ_VW,0.18,4,st==='tropic'?AZ_WOOD:ESTONE);K.b(u+1.8,0.09,v-5.7,3.6,0.02,2.4,EWATER);
  for(const a of [-3.4,-2.2])azLounger(K,u+a,v-5.6,1);
  K.lamp(u+1.0,2.3,v+AZ_VD/2+0.12,0.22);
  if(r()<0.6)K.palm(u+(r()<0.5?-8:8),v-1);}  // (clear of the roof: its fronds reach 3 m or more)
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
      if(azOcc(S,cu,cvv,0.3)){K.person(cu,cvv,-du,-dv,'sit');azPeople(S,cu,cvv,'azguest');}}}}
// a resort's plan: its pieces
function azResortPlan(S){const W=S.W,D=S.D,st=S.style,{vb,vf0,tv0,tv1,pv,vr}=azGeo(S);
  S.rooms=[st==='tropic'?{cu:0,cv:vb,W:34,D:18,g0:0.08,H:5.9}:{cu:0,cv:vb,W:AZ_LW,D:16,g0:0.15,H:AZ_LH}];
  for(const s of [-1,1])for(const b of vr)S.rooms.push({cu:s*60,cv:b,W:AZ_VW,D:AZ_VD,g0:AZ_VG,H:AZ_VH});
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
    for(const s of [-1,1]){K.b(s*19.5,-0.05,(vf0+D/2)/2+2,3,0.3,D/2-vf0-8,pick([0xb84a6a,0xe0a33a,0x9b5fc0,0xd9574a],r));K.palm(s*23,D/2-5);K.palm(s*26,vf0+9);
      for(const dv of [6,10.5])if(r()<0.75)K.car(s*13.5,vf0+dv+4,-s,0);}});
  // the main building
  azPiece(S,0,vb,K=>azMain(K,S,vb));
  // the pool terrace: paving, the pool and a children's pool, loungers in rows both sides, parasols, guests, the pool bar
  azPiece(S,0,pv,K=>{const {r}=K,L=26,w=11,cols=[0xf2f2f2,AZ_BLUE,0xe8d6a8,0xc8322b,0x2a8f7a];K.b(0,-0.1,(tv0+tv1)/2,72,0.17,tv0-tv1,AZ_PAVE);azPool(K,0,pv,L,w);
    K.cyl(-29,-0.12,pv,4.3,0.22,ESTONE,18);K.cyl(-29,0.1,pv,3.4,0.02,EWATER,18);
    for(const s of [-1,1])for(let a=-18;a<=18;a+=2.4){const lv=pv+s*(w/2+3.4);azLounger(K,a,lv,s);if(Math.round(a/2.4)%2===0)azParasol(K,a+1.2,lv+s*1.3,pick(cols,r));
      if(azOcc(S,a,lv,0.2)){K.person(a,lv,0,-s,'sit');azPeople(S,a,lv,'azguest');}}
    for(let i=0;i<5;i++)K.swimmer((r()-0.5)*(L+4),pv+(r()-0.5)*(w-3),r()-0.5,r()-0.5);
    for(let i=0;i<2;i++)K.swimmer(-29+(r()-0.5)*3,pv+(r()-0.5)*3,1,0);
    for(const s of [-1,1])for(const b of [tv0-2,tv1+2])K.palm(s*34,b);
    for(const a of [-30,-10,10,30])K.post(a,tv0-1.2);});
  azPiece(S,31,pv,K=>azPoolBar(K,S,31,pv));
  // the paths: down each side between the terrace and the villas, and from the terrace to the beach
  for(const s of [-1,1])azPiece(S,s*47,0,K=>{K.b(s*47,-0.1,(vf0-D/2)/2,2.4,0.18,vf0+D/2,AZ_PAVE);for(let b=vf0-4;b>-D/2+6;b-=14)K.post(s*45.6,b);});
  azPiece(S,0,(tv1-D/2)/2,K=>K.b(0,-0.1,(tv1-D/2)/2,3,0.18,tv1+D/2,AZ_PAVE));
  // the villas: a column down each side, facing the sea, a path to each door
  for(const s of [-1,1])for(const b of vr){const vu=s*60;azPiece(S,vu,b,K=>{azVilla(K,S,vu,b);K.b((s*47+vu)/2,-0.1,b+4.6,Math.abs(vu-s*47)-2,0.18,1.6,AZ_PAVE);});}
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
addSpace({name:'Azure Isle resorts',floor:azFloor,ceil:azCeil,indoor:azIn});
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
/* the guests: up to AZF_N for the resort nearest the camera (within AZF_SEE of it), walking a map of its paths
   (azNav: nodes in its frame joined where the way is clear) between places to be (spots): a free lounger by the pool,
   a swim, the pool bar, a free chair in the restaurant, their own villa (inside, or out on its terrace's lounger), the
   beach (they go down onto the sand: hidden there), a stroll. What they choose follows the hour and the rain; at night
   most are in their villas. Someone goes out of sight (into a villa, onto the beach) only where you aren't looking.
   Their own instanced crowd (8 draw calls); you can't walk through them (azFolkPush) */
const AZF_N=26,AZF_MAX=40,AZF_SEE=170,AZF={S:null,crowd:null};
function azNav(S){const {vb,vf0,tv0,tv1,pv,vr,ru,rv,lx}=azGeo(S),D=S.D,N={};
  const n=(id,u,v)=>N[id]={id,u,v,nb:[]},link=(a,b)=>{const A=N[a],B=N[b],d=Math.hypot(A.u-B.u,A.v-B.v);A.nb.push([b,d]);B.nb.push([a,d]);};
  n('gate',0,D/2-2);n('fc',0,vf0+6);n('lf',lx,vb+9.5);n('lc',lx,vb);n('lb',lx,vb-9.5);n('t0',0,tv0-3.5);n('tl',-31,tv0-3.5);n('tr',31,tv0-3.5);
  for(const [id,u] of [['l',-22],['c',0],['r',22]]){n('pn'+id,u,pv+11.5);n('ps'+id,u,pv-11.5);}
  n('bl',-31,tv1+3.5);n('b0',0,tv1+3.5);n('br',31,tv1+3.5);n('bp',0,rv);n('gap',0,-D/2+1);n('sea',0,-D/2-14);
  n('re',ru+11.5,rv-1.5);n('ra1',ru+6,rv-1.5);n('ra2',ru,rv-1.5);n('ra3',ru-6,rv-1.5);
  for(const [a,b] of [['gate','fc'],['fc','lf'],['lf','lc'],['lc','lb'],['lb','t0'],['t0','tl'],['t0','tr'],['t0','pnc'],['pnl','pnc'],['pnc','pnr'],['tl','pnl'],['tr','pnr'],
    ['pnl','psl'],['pnr','psr'],['psl','psc'],['psc','psr'],['psl','bl'],['psr','br'],['psc','b0'],['b0','bl'],['b0','br'],['b0','bp'],['bp','gap'],['gap','sea'],['bp','re'],['re','ra1'],['ra1','ra2'],['ra2','ra3']])link(a,b);
  for(const s of [-1,1]){const side=[];const m=(id,u,v)=>{side.push(n(id,u,v));};
    m('st'+s,s*47,vf0+4);m('s0'+s,s*47,tv0-3.5);m('sp'+s,s*47,pv);m('s1'+s,s*47,tv1+3.5);m('sb'+s,s*47,-D/2+2);
    vr.forEach((b,i)=>{m('v'+s+i,s*47,b+4.6);n('vd'+s+i,s*60,b+4.6);n('vi'+s+i,s*60,b+1.2);link('v'+s+i,'vd'+s+i);link('vd'+s+i,'vi'+s+i);});
    side.sort((a,b)=>b.v-a.v);for(let i=0;i+1<side.length;i++)link(side[i].id,side[i+1].id);
    n('ss'+s,s*47,-D/2-14);link('sb'+s,'ss'+s);link('fc','st'+s);link(s<0?'tl':'tr','s0'+s);link(s<0?'bl':'br','s1'+s);}
  // the places to be
  const SP=[],w=11;
  for(const s of [-1,1])for(let a=-18;a<=18;a+=2.4){const lv=pv+s*(w/2+3.4);if(!azOcc(S,a,lv,0.2))SP.push({kind:'lounger',u:a,v:lv,via:s>0?'pnc':'psc',pre:[[a,pv+s*11.5]],fu:0,fv:-s});}
  for(const a of [-6,0,6])for(const b of [-3.6,0.6])for(const [du,dv] of [[-1,0],[1,0],[0,-1],[0,1]]){const cu=ru+a+du*0.95,cv=rv+b+dv*0.95;
    if(dv===(b<0?-1:1))continue;  // (the chair across the table from the aisle: no way round to it)
    if(!azOcc(S,cu,cv,0.3))SP.push({kind:'chair',u:cu,v:cv,via:'ra'+(a===6?1:a===0?2:3),pre:[],fu:-du,fv:-dv});}
  for(const t of [-0.5,0,0.5]){const a=Math.PI+t;SP.push({kind:'bar',u:31+3.1*Math.cos(a),v:pv+3.1*Math.sin(a),via:t<0?'psr':'pnr',pre:[],fu:-Math.cos(a),fv:-Math.sin(a)});}
  for(const s of [-1,1])SP.push({kind:'swim',u:s*19.5,v:pv,via:s>0?'pnr':'pnl',pre:[],many:true});
  for(const s of [-1,1])vr.forEach((b,i)=>{const vu=s*60;SP.push({kind:'villa',u:vu+0.8,v:b+0.6,via:'vi'+s+i,pre:[],fu:0,fv:-1,villa:s+''+i});
    SP.push({kind:'vlounge',u:vu-3.4,v:b-5.6,via:'vi'+s+i,pre:[[vu-2.4,b-1.5],[vu-2.4,b-4.2]],fu:0,fv:-1,villa:s+''+i});});
  for(const id of ['sea','ss-1','ss1'])SP.push({kind:'beach',u:N[id].u,v:N[id].v,via:id,pre:[],many:true});
  return {N,SP,villas:vr.length*2};}
// the shortest way between two nodes (a few dozen of them: a plain Dijkstra)
function azPath(nav,a,b){const N=nav.N,d={[a]:0},prev={},done=new Set();
  for(;;){let c=null,cd=1e18;for(const k in d)if(!done.has(k)&&d[k]<cd){cd=d[k];c=k;}if(c===null||c===b)break;done.add(c);
    for(const [m,l] of N[c].nb)if(!(m in d)||d[c]+l<d[m]){d[m]=d[c]+l;prev[m]=c;}}
  const out=[];for(let c=b;c!==undefined;c=prev[c]){out.unshift(N[c]);if(c===a)break;}return out;}
// what a guest feels like doing now: a weighted pick by the hour and the weather
function azChoose(S,p){const h=dayT*24,wet=rain>0.3,day=h>8&&h<19,eve=h>=19&&h<23,lunch=h>12&&h<15;
  const W=wet?{villa:5,chair:3,bar:1}:day?{lounger:3,swim:2,bar:1,chair:lunch?3:0.6,villa:1,vlounge:1.2,beach:2.5,stroll:1}:eve?{chair:3,bar:2,villa:2,stroll:1,swim:0.3}:{villa:10,bar:0.6};
  const nav=S.nav,opts=nav.SP.filter(o=>W[o.kind]&&(o.many||!o.who)&&(!o.villa||o.villa===p.villa)),strolls=W.stroll||0;
  const wt=o=>W[o.kind]/(o.kind==='lounger'||o.kind==='chair'?nav.cnt[o.kind]/4:1);  // (so there being many loungers doesn't make the pool more likely)
  let tot=strolls;for(const o of opts)tot+=wt(o);
  let q=Math.random()*tot;if(q<strolls)return null;q-=strolls;
  for(const o of opts){q-=wt(o);if(q<=0)return o;}return opts[0]||null;}
const azTime={lounger:[90,300],swim:[40,120],bar:[30,90],chair:[80,200],villa:[60,240],vlounge:[60,200],beach:[60,200]};
// send a guest from where they are to a new spot (or a stroll to a node): their way as world points
function azGo(S,p){const nav=S.nav,o=azChoose(S,p);if(p.spot&&!p.spot.many)p.spot.who=null;p.spot=o;if(o&&!o.many)o.who=p;
  const to=o?o.via:pick(Object.keys(nav.N),Math.random),way=azPath(nav,p.node,to).map(n=>[n.u,n.v]);
  if(o){for(const q of o.pre)way.push(q);way.push([o.u,o.v]);}
  p.way=way.map(([u,v])=>azW(S,u,v));p.wi=0;p.node=to;p.st='walk';}
// leaving a spot: back out the way they came in (its approach points), to its node
function azLeave(S,p){const o=p.spot,way=[];if(o){for(let i=o.pre.length-1;i>=0;i--)way.push(o.pre[i]);const N=S.nav.N[o.via];way.push([N.u,N.v]);}
  p.way=way.map(([u,v])=>azW(S,u,v));p.wi=0;p.st='leave';if(o&&!o.many)o.who=null;p.spot=null;}
function azfMake(S){S.nav=azNav(S);const r=rng(S.seed+77),L=[],nv=S.nav.villas/2;
  S.nav.cnt={};for(const o of S.nav.SP)S.nav.cnt[o.kind]=(S.nav.cnt[o.kind]||0)+1;
  for(let i=0;i<AZF_N;i++){const m=makePed(pick(SHIRTS,r),pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));  // (two or three guests to a villa)
    L.push({man:m,villa:(i%2?'1':'-1')+(Math.floor(i/2)%nv),node:'lc',st:'new',x:S.x,z:S.z,h:0,v:0.9+r()*0.35});}
  return L;}
// a guest starting where they'd be: straight into something, at its spot
function azfPlace(S,p){azGo(S,p);const o=p.spot;if(o){const [x,z]=azW(S,o.u,o.v);p.x=x;p.z=z;p.wi=p.way.length;p.st='arrive';}else{const n=S.nav.N[p.node],[x,z]=azW(S,n.u,n.v);p.x=x;p.z=z;p.st='walk';p.wi=p.way.length;}}
function updateAzureFolk(dt){const c=camera.position;let S=null,bd=1e9;
  for(const R of AZ_SITES){if(R.kind!=='resort')continue;const d=Math.hypot(c.x-R.x,c.z-R.z)-Math.max(R.W,R.D)/2;if(d<AZF_SEE&&d<bd){bd=d;S=R;}}
  if(AZF.S&&AZF.S!==S&&AZF.crowd)for(const o of Object.values(AZF.crowd))o.visible=false;
  const fresh=S&&AZF.S!==S;AZF.S=S;if(!S)return;
  if(!S.guests)S.guests=azfMake(S);if(!AZF.crowd)AZF.crowd=makeCrowd(AZF_MAX);
  const n=Math.round(AZF_N*crowdK()),list=[];
  S.guests.forEach((p,i)=>{const m=p.man,g=m.g;if(i>=n){g.visible=false;return;}
    if(p.st==='new'||fresh){p.hide=false;p.sw=null;azfPlace(S,p);}  // (coming near: everyone where they'd be by now)
    let sp=0;const o=p.spot;
    if(p.st==='walk'||p.st==='leave'){const q=p.way[p.wi];if(!q){if(p.st==='leave'){azGo(S,p);}else p.st='arrive';}
      else{const dx=q[0]-p.x,dz=q[1]-p.z,d=Math.hypot(dx,dz),step=p.v*dt;sp=p.v;p.h=Math.atan2(-dx,-dz);if(d<=step){p.x=q[0];p.z=q[1];p.wi++;}else{p.x+=dx/d*step;p.z+=dz/d*step;}}}
    if(p.st==='arrive'){const T=o?azTime[o.kind]:[4,12];p.t=T[0]+Math.random()*(T[1]-T[0]);p.st='do';p.hide=false;p.sw=null;
      if(o&&o.fv!==undefined){const fx=o.fu*S.c+o.fv*S.s,fz=-o.fu*S.s+o.fv*S.c;p.h=Math.atan2(-fx,-fz);}
      if(o&&o.kind==='swim'){const s=Math.sign(o.u);p.sw={u:s*15,v:0,tu:s*15,tv:0};}}
    if(p.st==='do'){p.t-=dt;
      if(o&&(o.kind==='villa'||o.kind==='beach')&&!p.hide&&!inView(p.x,p.z))p.hide=true;
      if(p.sw){const w=p.sw,{pv}=azGeo(S),dx=w.tu-w.u,dv=w.tv-w.v,d=Math.hypot(dx,dv);if(d<0.2){w.tu=(Math.random()-0.5)*30;w.tv=(Math.random()-0.5)*7;}else{const st=0.45*dt;w.u+=dx/d*Math.min(st,d);w.v+=dv/d*Math.min(st,d);sp=0.45;
          const fx=dx*S.c+dv*S.s,fz=-dx*S.s+dv*S.c;p.h=Math.atan2(-fx,-fz);}
        [p.x,p.z]=azW(S,w.u,pv+w.v);}
      if(p.t<=0&&(!p.hide||!inView(p.x,p.z))){if(p.sw){[p.x,p.z]=azW(S,o.u,o.v);p.sw=null;}p.hide=false;p.t=null;azLeave(S,p);}}
    if(p.hide||list.length>=AZF_MAX||Math.hypot(p.x-c.x,p.z-c.z)>AZF_SEE+40){g.visible=false;return;}
    let y=groundY(p.x,p.z,S.Y+0.5);g.rotation.set(0,p.h,0);standPose(m);
    if(p.st==='do'&&o){if(o.kind==='chair'){sitPose(m);y=S.Y+0.45-0.74;sp=0;}
      else if(o.kind==='lounger'||o.kind==='vlounge'){setPose(m,1.35,-0.1,0.25,0.5);g.rotation.x=0.45;y=S.Y+0.42-0.62;sp=0;}
      else if(o.kind==='bar'){m.armR.rotation.x=0.6;sp=0;}
      else if(p.sw){y=S.Y-0.95;m.armL.rotation.z=0.5;m.armR.rotation.z=-0.5;}}
    g.position.set(p.x,y,p.z);if(!(p.st==='do'&&o&&(o.kind==='chair'||o.kind==='lounger'||o.kind==='vlounge')))animPerson(m,sp,dt);g.position.y=y+(m.bob||0);g.visible=true;list.push(p);});
  drawCrowd(AZF.crowd,list);for(const o of Object.values(AZF.crowd))o.visible=o.count>0;}
// you can't walk through them
function azFolkPush(t,y){const S=AZF.S;if(!S||!S.guests)return;for(const p of S.guests){const g=p.man.g;if(!g.visible)continue;const q=g.position,dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(Math.abs(q.y-y)>1.6)continue;if(d<0.55&&d>1e-4){t.x+=dx/d*(0.55-d);t.z+=dz/d*(0.55-d);}}}
// the guests sitting, lying or standing about, for a chat (js/v2things.js)
const azfStill=()=>{const S=AZF.S;return S&&S.guests?S.guests.filter(p=>p.st==='do'&&p.man.g.visible&&!p.sw).map(p=>({x:p.x,z:p.z,y:S.Y,role:'azguest',S,where:'resort',at:''})):[];};
// the restaurant or bar you're by (for js/v2things.js): its menu
const azMenu=o=>o.role==='azbar'?AZ_BAR:o.S.menu;
export {AZ_GAP,AZ_FB,AZ_BANK,AZ_PAVE,AZ_WOOD,AZ_DARK,AZ_THATCH,AZ_LAWN,AZ_BLUE,AZ_RESORTS,AZ_BAR,azW,azL,azSiteY,AZ_SITES,AZ_HELI,
  AZ_CELL,AZ_GRID,azNear,azLevel,azClear,AZ_PIECES,AZ_TILES,AZ_PPL,azRoom,azFloor,azCeil,azIn,AZF_N,AZF_MAX,AZF_SEE,AZF,azNav,azPath,azChoose,azTime,azGo,azLeave,azfMake,azfPlace,updateAzureFolk,azFolkPush,azfStill,azGeo,azOcc,azShell,AZ_LW,AZ_LH,azBlock,azLobby,AZ_VW,AZ_VD,AZ_VH,AZ_VG,azPiece,azKit,AZ_AT,AZ_SEEN,azPeople,azMain,azPool,azLounger,azParasol,
  azVilla,azPoolBar,azRestaurant,azResortPlan,azHeliPlan,azDrivePiece,AZ,azDraw,AZ_ROADS,azLamps,azPoly,azOnMap,azOnMini,
  azMenu};

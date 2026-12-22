/* ---------- world v2: Azure Isle's resorts and helipad ---------- */
import {CH,HAIRS,PANTS,SHIRTS,SKINS,clamp,pick,rng} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera} from './renderer.js';
import {groundY,leafTree} from './world.js';
import {SEA_Y} from './coast.js';
import {bakePerson} from './cruise.js';
import {ESTONE,ESTONE2,EWATER} from './estate.js';
import {animPerson,drawCrowd,makeCrowd,makePed,setPose,sitPose,standPose} from './people.js';
import {signText} from './depots.js';
import {dayT} from './daynight.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {poolAdd,poolBasin} from './pools.js';
import {rain} from './weather.js';
import {makeHeli} from './helicopter.js';
import {seat} from './seats.js';
import {v2Hn,v2Wrap} from './v2.js';
import {addSpace} from './v2space.js';
import {RD_EDGES,RD_FLAT,RD_HW,RD_NODES,RD_RT,RD_STEP,RD_Y,rdNear} from './v2roads.js';
import {resortArt,parasol,daybed} from './resort.js';
import {twFrame} from './v2town.js';
import {CK_PLASTER,CK_TERRA,ckFountain,ckKit,eCourtAt} from './v2coral.js';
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
  {id:'lagoon',node:'aw',f:[1,0],W:150,D:116,ext:272,style:'tropic',title:'The Lagoon',sign:'THE LAGOON',rest:'Bamboo Grill',seed:9102,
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
// a site on the grid (another file's too: Wildwood's park, js/v2wild.js)
function azGridAdd(S){const m=AZ_BANK+2,Dh=Math.max(S.D/2,S.ext||0),ex=Math.abs(S.c)*S.W/2+Math.abs(S.s)*Dh+m,ez=Math.abs(S.s)*S.W/2+Math.abs(S.c)*Dh+m;  // (ext: how far out it reaches beyond its back: The Lagoon's boardwalk)
  for(let gx=Math.floor((S.x-ex)/AZ_CELL);gx<=Math.floor((S.x+ex)/AZ_CELL);gx++)for(let gz=Math.floor((S.z-ez)/AZ_CELL);gz<=Math.floor((S.z+ez)/AZ_CELL);gz++){const k=gx+','+gz;let L=AZ_GRID.get(k);if(!L)AZ_GRID.set(k,L=[]);L.push(S);}}
for(const S of AZ_SITES)azGridAdd(S);
const azNear=(x,z)=>{let L=AZ_GRID.get(Math.floor(x/AZ_CELL)+','+Math.floor(z/AZ_CELL));if(!L){[x,z]=v2Wrap(x,z);L=AZ_GRID.get(Math.floor(x/AZ_CELL)+','+Math.floor(z/AZ_CELL));}return L?[L,x,z]:null;};
// the ground levelled under the sites (in v2H): flat at the site's level, a bank AZ_BANK wide round its back and sides and fb in front
function azLevel(x,z,h){const q=azNear(x,z);if(!q)return h;const [L,X,Z]=q;let best=0,Y=0;
  for(const S of L){const [u,v]=azL(S,X,Z),k=1-Math.max(clamp((Math.abs(u)-S.W/2)/AZ_BANK,0,1),clamp((-S.D/2-v)/AZ_BANK,0,1),clamp((v-S.D/2)/S.fb,0,1));if(k>best){best=k;Y=S.Y;}}
  if(best<=0)return h;best=best*best*(3-2*best);return h+(Y-h)*best;}
// trees keep off the sites (m: the tree's own room)
function azClear(x,z,m=0){const q=azNear(x,z);if(!q)return true;const [L,X,Z]=q;for(const S of L){const [u,v]=azL(S,X,Z);if(Math.abs(u)<S.W/2+m&&v>-S.D/2-m&&v<S.D/2+S.fb+m)return false;
    for(const [u0,u1,v0,v1] of S.keep||[])if(u>u0-m&&u<u1+m&&v>v0-m&&v<v1+m)return false;}return true;}  // (keep: more of it, in its frame, e.g. a boardwalk over the beach)

/* the rooms you walk into (js/v2space.js): each resort's lobby and villas, in its frame: {cu, cv, W, D, g0, H} */
// (a room in a frame of its own, R.F: a villa turned on its own; its level is that frame's)
function azRoom(x,z){const q=azNear(x,z);if(!q)return null;const [L,X,Z]=q;for(const S of L){if(!S.rooms)continue;
  for(const R of S.rooms){const F=R.F||S,[u,v]=azL(F,X,Z);if(Math.abs(u-R.cu)<R.W/2&&Math.abs(v-R.cv)<R.D/2)return [F,R];}}return null;}
const azFloor=(x,z,y)=>{const q=azRoom(x,z);return q?q[0].Y+q[1].g0:null;};
const azCeil=(x,z,y)=>{const q=azRoom(x,z);return q?q[0].Y+q[1].H-0.05:null;};
const azIn=(x,z,y)=>{const q=azRoom(x,z);return !!q&&(y===undefined||y<q[0].Y+q[1].H);};
// a frame inside a site: at (u, v) of S, turned hr from it, at level Y (S's unless given); a point of frame F in S's frame
function azSub(S,u,v,hr,Y){const [x,z]=azW(S,u,v),h=S.h+hr;return {x,z,h,c:Math.cos(h),s:Math.sin(h),Y:Y??S.Y};}
const azTo=(S,F,a,b)=>azL(S,...azW(F,a,b));
/* the pieces: each a part of a site drawn by the tile its middle is in, with its own random numbers */
const AZ_PIECES=[],AZ_TILES=new Map(),AZ_PPL=[];  // (AZ_PPL: the still people you can talk to: {x, z, y, role, S})
function azPiece(S,u,v,f,F=S){const [x,z]=azW(F,u,v),P={S,F,u,v,f,seed:S.seed*977+AZ_PIECES.length},t=Math.floor(x/CH)+','+Math.floor(z/CH);AZ_PIECES.push(P);let L=AZ_TILES.get(t);if(!L)AZ_TILES.set(t,L=[]);L.push(P);}  // (F: drawn in a frame of its own)
// a kit for a site: Coral Key's plot kit (js/v2coral.js) plus a seat, an underside and a lantern on a post
function azKit(k,S,r,site=S){const K=ckKit(k,S,r);K.site=site;  // (S: the frame it draws in; site: the resort)
  // a seat from a to b (frame), its top y above the site, facing (fu, fv)
  K.seat=(ua,va,ub,vb,y,fu,fv)=>{const [ax,az]=azW(S,ua,va),[bx,bz]=azW(S,ub,vb);seat(k,ax,az,bx,bz,S.Y+y,fu*S.c+fv*S.s,-fu*S.s+fv*S.c);};
  // a face looking down (a roof's underside), lit as if facing up so it isn't black
  K.under=(u,v,su,sv,y,col)=>{const Y=S.Y+y,q=[[u-su/2,Y,v-sv/2],[u+su/2,Y,v-sv/2],[u+su/2,Y,v+sv/2],[u-su/2,Y,v+sv/2]];k.P.quad(q,[0,1,0],col);};
  K.post=(u,v)=>{K.b(u,0,v,0.12,1.5,0.12,0x2b2d33);K.lamp(u,1.5,v,0.26);K.sol(u,v,0.2,0.2,1.8);};
  K.person=(u,v,fu,fv,pose,crew)=>K.man(u,v,fu,fv,crew,pose);
  K.who=(u,v,role,y)=>azPeople(site,u,v,role,S,y);  // (someone you can talk to here)
  // someone standing in a pool, in to the waist (a baked person stands on the site's level otherwise)
  K.swimmer=(u,v,fu,fv)=>bakePerson(k.PL,u,S.Y-1.4,v,fu,fv,'stand',r);  // (on the basin's builder: the deck over a pool is cut away round them)
  // a swimming pool you can swim in (js/pools.js): a rectangle (u, v, half sizes hu, hv) or a disc (hv < 0, radius hu), its rim y above the level
  K.pool=(u,v,hu,hv,y,depth,o)=>{const [x,z]=azW(S,u,v);poolAdd(hv<0?{x,z,r:hu,top:S.Y+y,depth}:{x,z,h:S.h,hu,hv,top:S.Y+y,depth});poolBasin(k.PL,k.PW,u,v,hu,hv,S.Y+y,depth,o);};
  return K;}
// role: 'azdesk' (reception), 'azbar' (the pool bar), 'azwaiter' (the restaurant), 'azguest'; at: the hint's words
const AZ_AT={azdesk:S=>'at reception',azbar:S=>'at the pool bar',azwaiter:S=>'at '+S.rest,azguest:S=>''};
const AZ_SEEN=new Set();  // (a tile built again draws its people again: each is listed once)
const azPeople=(S,u,v,role,F=S,y=0)=>{const [x,z]=azW(F,u,v),key=S.id+':'+x.toFixed(2)+':'+z.toFixed(2);if(AZ_SEEN.has(key))return;AZ_SEEN.add(key);AZ_PPL.push({x,z,y:F.Y+y,role,S,where:S.where||'resort',at:AZ_AT[role](S)});};  // (y: a floor above the site's level)

// is a lounger or chair taken by one of the baked (still) guests? fixed by its place, so the moving guests know too
const azOcc=(S,u,v,p)=>{const h=Math.sin(S.seed*12.9898+u*78.233+v*37.719)*43758.5453;return h-Math.floor(h)<p;};
// a room you walk into (one storey): outer walls in pieces round their openings (outside on k.P, a lining inside on
// k.I), glass in the windows, frames, a floor g0 up, a ceiling at H, ceiling lights; solid but for the doorways (one a
// wall at most). R: {cu, cv (its middle), W, D, H, T (wall), g0, col, floor, f, b, l, r (each wall's openings, [s0,
// s1, y0, y1] along it: along u for f (+v) and b (-v), along v for l (-u) and r (+u); a doorway starts at g0), lights}
function azShell(K,R){const {k}=K,{cu,cv,W,D,H,T,g0,col}=R,LIN=R.lin||0xf3f0ea,FR=0x2b2f36;
  const box=(G,a,y,b,sa,h,sb,c)=>K.b(cu+a,y,cv+b,sa,h,sb,c,G),I=(a,y,b,sa,h,sb,c)=>box(k.I,a,y,b,sa,h,sb,c),S=(a,b,sa,sb,top,bot)=>K.sol(cu+a,cv+b,sa,sb,top,bot);
  const walls=[{ax:'a',at:D/2-T/2,inn:-1,len:W/2,op:R.f||[]},{ax:'a',at:-D/2+T/2,inn:1,len:W/2,op:R.b||[]},{ax:'b',at:W/2-T/2,inn:-1,len:D/2,op:R.r||[]},{ax:'b',at:-W/2+T/2,inn:1,len:D/2,op:R.l||[]}];
  for(const Wl of walls){const L=Wl.len,piece=(s0,s1,y0,y1)=>{if(s1-s0<0.01||y1-y0<0.01)return;const m=(s0+s1)/2,l=s1-s0,li=Wl.at+Wl.inn*(T/2+(R.lo||0.012));  // (lo: the lining's gap from the wall; more in a big room, where the wall showed through)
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
function azLounger(K,u,v,fv){
  if(resortArt)daybed(K.k.P,u,K.Y+.42,v,fv,AZ_BLUE,true);
  else{K.b(u,0.12,v,0.8,0.3,1.9,0xf4f1ea);K.b(u,0.42,v+fv*0.75,0.8,0.4,0.3,0xf4f1ea);}
  K.sol(u,v,0.8,1.9,0.5);K.seat(u-0.25,v,u+0.25,v,0.42,0,-fv);}
function azParasol(K,u,v,col){
  if(resortArt)parasol(K.k.P,u,K.Y+2.3,v,1.5,col,1,true);
  else{K.b(u,0.07,v,0.08,2.3,0.08,0x777777);K.cyl(u,2.3,v,1.5,0.5,col,10,0.05);}
  K.sol(u,v,0.2,0.2,2.3);}
// a villa facing the sea (-v), one you walk into (AZ_VW x AZ_VD): a door on the path side, a wide opening onto the
// terrace and a big window on the sea side, a window at each end; inside a bed, bedside lamps, a sofa (a seat), a
// coffee table, a desk under the front window, a wardrobe, a rug; the roof by style; outside its terrace with a
// plunge pool and two loungers
const AZ_VW=9,AZ_VD=7,AZ_VH=3.1,AZ_VG=0.15;
function azVilla(K,S,u,v,o={}){const {r,k}=K,st=S.style,g0=AZ_VG,H=AZ_VH,col=st==='modern'?0xf6f6f4:st==='medi'?pick(CK_PLASTER,r):0xd9c4a0;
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
  K.b(u,-0.1,v-5.5,AZ_VW,0.18,4,st==='tropic'?AZ_WOOD:ESTONE);K.pool(u+1.8,v-5.7,1.8,1.2,0.08,o.water?1.4:1.6);
  for(const a of [-3.4,-2.2])azLounger(K,u+a,v-5.6,1);
  K.lamp(u+1.0,2.3,v+AZ_VD/2+0.12,0.22);
  if(!o.water&&r()<0.6)K.palm(u+(r()<0.5?-8:8),v-1);}  // (clear of the roof: its fronds reach 3 m or more)
// the pool bar, by style: a round thatched hut (tropic), a white curved counter under a round canopy (modern), a stone
// counter under a terracotta pergola (medi); stools on its open side (toward -u), the barman inside
function azPoolBar(K,S,u,v){const st=S.style;
  if(st==='tropic'){K.cyl(u,0,v,2.6,1.1,AZ_WOOD,16);K.cyl(u,1.1,v,2.75,0.08,0xe8dcc4,16);for(let i=0;i<4;i++){const a=i/4*Math.PI*2+0.4;K.b(u+Math.cos(a)*2.2,1.18,v+Math.sin(a)*2.2,0.18,1.8,0.18,AZ_DARK);}K.cyl(u,3.0,v,4.0,1.9,AZ_THATCH,14,0.15);}
  else if(st==='modern'){K.cyl(u,0,v,2.6,1.1,0xf6f6f4,24);K.cyl(u,1.1,v,2.75,0.06,0x2f3640,24);K.cyl(u,0,v,0.18,3.2,0xd8d8d8,10);K.cyl(u,3.2,v,4.2,0.22,0xf6f6f4,28);K.cyl(u,3.42,v,4.25,0.08,AZ_BLUE,28);}
  else{K.cyl(u,0,v,2.6,1.1,ESTONE,8);K.cyl(u,1.1,v,2.75,0.08,0xe8dcc4,8);for(const [a,b] of [[-2.9,-2.9],[2.9,-2.9],[-2.9,2.9],[2.9,2.9]])K.b(u+a,0,v+b,0.35,2.9,0.35,0xf4efe6);
    K.rf(u,2.9,v,6.6,1.4,6.6,pick(CK_TERRA,K.r),true,0xf4efe6);for(const [a,b] of [[-2.9,-2.9],[2.9,-2.9],[-2.9,2.9],[2.9,2.9]])K.sol(u+a,v+b,0.4,0.4,2.9);}
  K.sol(u,v,5.0,5.0,1.2);K.lamp(u,2.6,v,0.3);
  for(let i=0;i<5;i++){const a=Math.PI*(0.55+i*0.22),x=u+Math.cos(a)*3.4,z=v+Math.sin(a)*3.4;K.cyl(x,0,z,0.22,0.75,0x777777,8);}
  K.person(u-1.3,v,-1,0,'stand',[0xf4f4f0,0x1d2233,0x1a1a1a]);K.who(u-1.3,v,'azbar');}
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
  K.person(u+1.5,cv+0.95,0,-1,'stand',[0xf4f4f0,0x1d2233,0x1a1a1a]);K.who(u+1.5,cv+0.95,'azwaiter');
  // tables: two rows of three, four chairs each, diners at some
  for(const a of [-6,0,6])for(const b of [-3.6,0.6]){const tu=u+a,tv=v+b;K.cyl(tu,0,tv,0.07,0.72,0x2b2d33,6);K.cyl(tu,0.72,tv,0.6,0.05,0xf4f1ea,14);K.sol(tu,tv,0.9,0.9,0.77);
    const [hx,hz]=azW(S,tu,tv);K.k.hlamps.push(hx,S.Y+3.2,hz,8,0.3);K.b(tu,3.0,tv,0.3,0.3,0.3,0xffe7b0,K.k.G);K.b(tu,3.3,tv,0.03,0.3,0.03,0x2b2d33);
    for(const [du,dv] of [[-1,0],[1,0],[0,-1],[0,1]]){const cu=tu+du*0.95,cvv=tv+dv*0.95;K.b(cu,0,cvv,0.45,0.45,0.45,AZ_WOOD);K.b(cu+du*0.2,0.45,cvv+dv*0.2,du?0.06:0.45,0.5,dv?0.06:0.45,AZ_WOOD);
      K.seat(cu-dv*0.1,cvv-du*0.1,cu+dv*0.1,cvv+du*0.1,0.45,-du,-dv);
      if(azOcc(S,cu,cvv,0.3)){K.person(cu,cvv,-du,-dv,'sit');K.who(cu,cvv,'azguest');}}}}
/* the resorts' plans: each its own layout of pieces, its rooms (S.rooms), the map its guests walk (S.nav: nodes in its
   frame, links where the way is clear, the places to be) */
const AZ_SAND=0xe2cf9c,AZ_GRAVEL=0xd8cdb6;
function azNavMake(){const nav={N:{},SP:[],villas:[]};
  nav.n=(id,u,v)=>(nav.N[id]={id,u,v,nb:[]});
  nav.link=(a,b)=>{const A=nav.N[a],B=nav.N[b],d=Math.hypot(A.u-B.u,A.v-B.v);A.nb.push([b,d]);B.nb.push([a,d]);};
  nav.chain=(...ids)=>{for(let i=0;i+1<ids.length;i++)nav.link(ids[i],ids[i+1]);};
  return nav;}
// a strip of paving from a to b (S's frame), w wide: a piece turned along it (alternate ones a few mm higher, so their overlapping ends don't flicker)
function azSeg(S,a,b,w,col,i=0){const du=b[0]-a[0],dv=b[1]-a[1],L=Math.hypot(du,dv),F=azSub(S,(a[0]+b[0])/2,(a[1]+b[1])/2,Math.atan2(du,dv));
  azPiece(S,0,0,K=>K.b(0,-0.09+(i%2)*0.006,0,w,0.18,L+w*0.4,col),F);}
const azWalk=(S,pts,w,col)=>{for(let i=0;i+1<pts.length;i++)azSeg(S,pts[i],pts[i+1],w,col,i);};
// a villa in a frame of its own (at (u, v), turned hr: its door toward its local +v; at level Y over the water): drawn,
// a room, and on the guests' map (its door from node `from`, inside, its terrace's lounger)
function azVillaAt(S,nav,id,u,v,hr,from,o={}){const F=azSub(S,u,v,hr,o.Y);azPiece(S,0,0,K=>azVilla(K,S,0,0,o),F);
  S.rooms.push({F,cu:0,cv:0,W:AZ_VW,D:AZ_VD,g0:AZ_VG,H:AZ_VH});
  const t=(a,b)=>azTo(S,F,a,b),fu=-Math.sin(hr),fv=-Math.cos(hr);
  nav.n('vd'+id,...t(0,AZ_VD/2+1.1));nav.n('vi'+id,...t(0,1.2));nav.link(from,'vd'+id);nav.link('vd'+id,'vi'+id);
  const [iu,iv]=t(0.8,0.6),[lu,lv]=t(-3.4,-5.6);
  nav.SP.push({kind:'villa',u:iu,v:iv,via:'vi'+id,pre:[],fu,fv,villa:id,Y:o.Y},{kind:'vlounge',u:lu,v:lv,via:'vi'+id,pre:[t(-2.4,-1.5),t(-2.4,-4.2)],fu,fv,villa:id,Y:o.Y});
  nav.villas.push(id);return F;}
// a row of loungers along u (a0..a1) at v, facing -fv, parasols between every other pair, baked guests on some; the
// moving guests reach the free ones from the lane at laneV (node via on it)
function azLoungers(S,nav,a0,a1,v,fv,laneV,via){const cols=[0xf2f2f2,AZ_BLUE,0xe8d6a8,0xc8322b,0x2a8f7a];
  azPiece(S,(a0+a1)/2,v,K=>{let i=0;for(let a=a0;a<=a1+0.01;a+=2.4,i++){azLounger(K,a,v,fv);if(i%2===0&&a+1.2<=a1)azParasol(K,a+1.2,v+fv*1.3,pick(cols,K.r));
    if(azOcc(S,a,v,0.2)){K.person(a,v,0,-fv,'sit');K.who(a,v,'azguest');}}});
  for(let a=a0;a<=a1+0.01;a+=2.4)if(!azOcc(S,a,v,0.2))nav.SP.push({kind:'lounger',u:a,v,via,pre:[[a,laneV]],fu:0,fv:-fv});}
// the pool bar at (u, v), its open side toward -u (the guests come to it from node via)
function azBarAt(S,nav,u,v,via){azPiece(S,u,v,K=>azPoolBar(K,S,u,v));
  for(const t of [-0.5,0,0.5]){const a=Math.PI+t;nav.SP.push({kind:'bar',u:u+3.1*Math.cos(a),v:v+3.1*Math.sin(a),via,pre:[],fu:-Math.cos(a),fv:-Math.sin(a)});}}
// the restaurant at (ru, rv), entered from its +u side (from node `from`): its aisle on the guests' map, its free chairs
function azRestAt(S,nav,ru,rv,from){azPiece(S,ru,rv,K=>azRestaurant(K,S,ru,rv));
  nav.n('re',ru+11.5,rv-1.5);nav.n('ra1',ru+6,rv-1.5);nav.n('ra2',ru,rv-1.5);nav.n('ra3',ru-6,rv-1.5);nav.chain(from,'re','ra1','ra2','ra3');
  for(const a of [-6,0,6])for(const b of [-3.6,0.6])for(const [du,dv] of [[-1,0],[1,0],[0,-1],[0,1]]){if(dv===(b<0?-1:1))continue;  // (the chair across the table from the aisle: no way round to it)
    const cu=ru+a+du*0.95,cv=rv+b+dv*0.95;if(!azOcc(S,cu,cv,0.3))nav.SP.push({kind:'chair',u:cu,v:cv,via:'ra'+(a===6?1:a===0?2:3),pre:[],fu:-du,fv:-dv});}}
// a swim: in at (u, v) from node via, then wading about in the rectangle (cu, cv, hu, hv)
const azSwim=(nav,u,v,via,pool)=>nav.SP.push({kind:'swim',u,v,via,pre:[],pool,many:true});
// a way down to the beach through a gap in the back boundary at u (from node `from`)
function azBeach(S,nav,id,u,from){nav.n('gap'+id,u,-S.D/2+1);nav.n('sea'+id,u,-S.D/2-14);nav.chain(from,'gap'+id,'sea'+id);nav.SP.push({kind:'beach',u,v:-S.D/2-14,via:'sea'+id,pre:[],many:true});}
// a straight run of the boundary from (u0, v0) to (u1, v1) (along u or v), by style: a white rendered wall with a blue
// coping (modern), a bamboo fence (tropic), a stone wall with bougainvillea over it (medi); solid
function azFence(K,S,u0,v0,u1,v1){const cu=(u0+u1)/2,cv=(v0+v1)/2,su=Math.max(Math.abs(u1-u0),0.4),sv=Math.max(Math.abs(v1-v0),0.4),st=S.style,{r}=K;
  if(st==='modern'){K.b(cu,-0.4,cv,su,1.5,sv,0xf2f2ee);K.b(cu,1.1,cv,su+0.08,0.1,sv+0.08,AZ_BLUE);K.sol(cu,cv,su,sv,1.2);}
  else if(st==='tropic'){K.b(cu,0,cv,su,1.7,sv,0xc8b06a);for(const y of [0.35,1.3])K.b(cu,y,cv,su+0.06,0.08,sv+0.06,0x8a6a3a);
    const L=Math.max(su,sv),n=Math.max(1,Math.round(L/3));for(let i=0;i<=n;i++){const t=i/n-0.5;K.b(cu+(su>sv?t*su:0),0,cv+(sv>su?t*sv:0),0.16,1.95,0.16,AZ_DARK);}K.sol(cu,cv,su,sv,1.7);}
  else{K.b(cu,-0.4,cv,su,2.2,sv,ESTONE);K.b(cu,1.8,cv,su+0.2,0.14,sv+0.2,ESTONE2);K.sol(cu,cv,su,sv,1.9);
    const L=Math.max(su,sv);for(let x=-L/2+2;x<L/2-1;x+=5+r()*4)if(r()<0.6){const a=su>sv?cu+x:cu,b=sv>su?cv+x:cv;K.k.P.blob(a,K.Y+1.6,b,2.2,0.9,1.0,pick([0xd04a8a,0xe0609a,0xb83a78],r),{seg:7,rings:4});}}}
// what every resort has: the ground, its boundary (gaps in the back for the beach, the gate in front), the main building,
// the drive in; the guests' way in (gate, forecourt, through the lobby)
function azCommon(S,nav,o){const W=S.W,D=S.D,vb=D/2-30,vf0=vb+8,lx=S.style==='tropic'?-5.6:0;
  S.rooms=[S.style==='tropic'?{cu:0,cv:vb,W:34,D:18,g0:0.08,H:5.9}:{cu:0,cv:vb,W:AZ_LW,D:16,g0:0.15,H:AZ_LH}];
  for(let a=-W/2;a<W/2-0.1;a+=25)for(let b=-D/2;b<D/2-0.1;b+=26){const su=Math.min(25,W/2-a),sv=Math.min(26,D/2-b);azPiece(S,a+su/2,b+sv/2,K=>K.b(a+su/2,-0.15,b+sv/2,su,0.2,sv,o.lawn));}
  for(const s of [-1,1])for(let b=-D/2+0.5;b<D/2-0.6;b+=32){const e=Math.min(b+32,D/2-0.5);azPiece(S,s*(W/2-0.3),(b+e)/2,K=>azFence(K,S,s*(W/2-0.3),b,s*(W/2-0.3),e));}
  const runs=[],gs=o.gaps.slice().sort((p,q)=>p[0]-q[0]);let u=-W/2+0.3;for(const [g0,g1] of gs){runs.push([u,g0]);u=g1;}runs.push([u,W/2-0.3]);
  for(const [a,b] of runs)for(let c=a;c<b-0.1;c+=32){const e=Math.min(c+32,b);azPiece(S,(c+e)/2,-D/2+0.3,K=>azFence(K,S,c,-D/2+0.3,e,-D/2+0.3));}
  const gw=o.gate||5.5;for(const [a,b] of [[-W/2+0.3,-W/4],[-W/4,-gw],[gw,W/4],[W/4,W/2-0.3]])azPiece(S,(a+b)/2,D/2-0.3,K=>azFence(K,S,a,D/2-0.3,b,D/2-0.3));
  azPiece(S,0,vb,K=>azMain(K,S,vb));azDrivePiece(S);
  nav.n('gate',0,D/2-2);nav.n('fc',0,vf0+6);nav.n('lf',lx,vb+9.5);nav.n('lc',lx,vb);nav.n('lb',lx,vb-9.5);nav.chain('gate','fc','lf','lc','lb');
  return {vb,vf0};}
// cars parked either side of the forecourt (taken from its own random numbers)
const azCars=(K,vf0)=>{for(const s of [-1,1])for(const dv of [10,14.5])if(K.r()<0.75)K.car(s*13.5,vf0+dv,-s,0);};

/* Azure Bay Resort (modern): a big lit sign outside its white wall; villas in a crescent round a lawn with reflecting
   pools; at the back a long infinity pool along the sea with a sun deck, the pool bar at its end, The Blue Terrace */
function azPlanBay(S,nav){const D=S.D,{vb,vf0}=azCommon(S,nav,{lawn:0x6f9a4a,gaps:[[-36,-32],[50,54]]});
  azPiece(S,-15,D/2+2.2,K=>{const {k}=K;K.b(-15,-1.8,D/2+2.2,11,4.0,0.7,0xf6f6f4);K.b(-15,2.2,D/2+2.2,11.1,0.1,0.8,AZ_BLUE);K.sol(-15,D/2+2.2,11,0.7,2.2,-1.8);
    signText(k.G,'AZURE BAY',-15,S.Y+1.0,D/2+2.57,0.17,0x5fb8ff,'+z');signText(k.G,'RESORT',-15,S.Y+0.45,D/2+2.57,0.08,0xbfe8ff,'+z');K.b(-15,0.25,D/2+2.57,8.6,0.05,0.03,0xbfe8ff,k.G);
    for(const s of [-1,1]){K.b(s*5.5,-0.4,D/2-0.3,0.9,2.9,0.9,0xf6f6f4);K.b(s*5.5,2.5,D/2-0.3,0.95,0.08,0.95,AZ_BLUE);K.lamp(s*5.5,2.58,D/2-0.3,0.3);K.sol(s*5.5,D/2-0.3,0.9,0.9,2.9);}});
  azPiece(S,0,(vf0+D/2)/2,K=>{K.b(0,-0.1,(vf0+D/2)/2,34,0.17,D/2-vf0,AZ_PAVE);azCars(K,vf0);for(const s of [-1,1]){K.palm(s*23,D/2-5);K.palm(s*26,vf0+9);K.b(s*20,-0.05,(vf0+D/2)/2+2,3,0.3,D/2-vf0-8,0xe9e4da);}});
  const C=[0,vb-14],R=44,RING=36,ph=d=>d*Math.PI/180,at=(r,d)=>[r*Math.sin(ph(d)),C[1]-r*Math.cos(ph(d))];
  // the lawn inside the crescent: reflecting pools either side of the walk down the middle, palms round the ring
  azPiece(S,0,C[1]-2,K=>{for(const s of [-1,1]){K.b(s*9,-0.12,C[1]-2,6.5,0.24,18,0xf2f2ee);K.b(s*9,0.12,C[1]-2,5.5,0.02,17,EWATER);K.sol(s*9,C[1]-2,6.5,18,0.3);}
    for(const d of [-90,-60,-35,35,60,90]){const [a,b]=at(RING-4,d);K.palm(a,b);}});
  azSeg(S,[0,vb-8],[0,-37],3,AZ_PAVE,0);const ring=[];for(let d=-105;d<=105;d+=15)ring.push(at(RING,d));azWalk(S,ring,2.2,AZ_PAVE);
  nav.n('c0',0,C[1]);nav.n('r0',...at(RING,0));nav.chain('lb','c0','r0');
  const ang=[25,50,75,100];let prev={'1':'r0','-1':'r0'};
  for(const d of ang)for(const sd of [-1,1]){const id='r'+sd*d;nav.n(id,...at(RING,sd*d));nav.link(prev[sd],id);prev[sd]=id;
    const [vu,vv]=at(R,sd*d);azVillaAt(S,nav,'b'+sd*d,vu,vv,-ph(sd*d),id);azSeg(S,at(RING,sd*d),at(R-AZ_VD/2-0.6,sd*d),1.6,AZ_PAVE,1);}
  // the infinity pool along the back, its glass edge to the sea, the deck, loungers facing the sea, the pool bar at its east end
  azPiece(S,6,-50,K=>{const {r}=K;K.b(6,-0.15,-50,67,0.24,12,ESTONE);K.pool(6,-50,32,4.5,0.09,1.8);
    K.b(6,0.09,-56.1,67,1.0,0.05,0xcfe6f0,K.k.GL);K.b(6,1.08,-56.1,67,0.05,0.08,0x2b2d33);K.sol(6,-56.1,67,0.2,1.1);
    for(let i=0;i<6;i++)K.swimmer(-20+r()*52,-50+(r()-0.5)*5,r()-0.5,r()-0.5);});
  azPiece(S,9,-40,K=>{K.b(9,-0.1,-40,78,0.18,8,AZ_WOOD);for(const a of [-28,-8,12,32])K.post(a,-36.6);for(const a of [-30,48])K.palm(a,-34);});
  nav.n('dk',0,-38);nav.n('dkw',-28,-38);nav.n('dke',46,-38);nav.n('bw',39.8,-43);nav.chain('r0','dk');nav.link('dkw','dk');nav.link('dk','dke');nav.link('dke','bw');
  azLoungers(S,nav,-22,35.6,-41,1,-37.6,'dk');azBarAt(S,nav,44,-49,'bw');azSwim(nav,-28.5,-50,'dkw',{cu:6,cv:-50,hu:29,hv:3});
  azRestAt(S,nav,-50,-47,'dkw');azBeach(S,nav,'w',-34,'dkw');azBeach(S,nav,'e',52,'dke');
  azPiece(S,-60,-25,K=>eCourtAt(K,-60,-25));azPiece(S,62,-22,K=>{for(const [a,b] of [[56,-28],[66,-18],[60,-12],[68,-30]])K.palm(a,b);});}  // (a tennis court on the west side, palms on the east)

/* The Lagoon (tropic): a bamboo fence and a thatched timber gateway with the name hanging under it, torches; a
   winding lagoon pool with a swim-up bar; bungalows among the palms on sandy paths; a boardwalk over the beach and
   out to sea to six bungalows standing in the water; the Bamboo Grill by the beach */
function azPlanLagoon(S,nav){const D=S.D,{vb,vf0}=azCommon(S,nav,{lawn:0x86a85a,gaps:[[-42,-38],[8.6,11.4]],gate:5.5});
  azPiece(S,0,D/2,K=>{const {k}=K;for(const s of [-1,1]){K.b(s*5.5,0,D/2,0.55,4.6,0.55,AZ_DARK);K.sol(s*5.5,D/2,0.55,0.55,4.6);
      K.b(s*7.6,0,D/2+0.9,0.1,1.9,0.1,AZ_DARK);K.b(s*7.6,1.9,D/2+0.9,0.22,0.3,0.22,0xffa040,k.G);const [x,z]=azW(S,s*7.6,D/2+0.9);k.hlamps.push(x,S.Y+2.2,z,8,0.35);k.glows.push(x,S.Y+2.1,z,1.0,1,0.6,0.25);}
    K.b(0,4.2,D/2,12.6,0.45,0.55,AZ_DARK);K.rf(0,4.65,D/2,13.8,1.7,2.8,AZ_THATCH,true,AZ_THATCH);
    for(const s of [-1,1])K.b(s*2.8,3.2,D/2+0.12,0.05,1.0,0.05,0x3a2a20);K.b(0,2.95,D/2+0.12,6.6,0.85,0.14,0x5a3a24);signText(k.G,'THE LAGOON',0,S.Y+3.05,D/2+0.2,0.13,0xffe2a8,'+z');});
  azPiece(S,0,(vf0+D/2)/2,K=>{K.b(0,-0.1,(vf0+D/2)/2,30,0.17,D/2-vf0,AZ_SAND);azCars(K,vf0);for(const s of [-1,1])for(const dv of [4,11,18])K.palm(s*19,vf0+dv);});
  // the lagoon: overlapping pools on sandy edges, rocks; swimmers
  const DISC=[[-22,4,8],[-8,-2,8.5],[7,2,7],[18,-8,7.5],[4,-12,6]];
  azPiece(S,0,-2,K=>{const {r}=K;DISC.forEach(([a,b,q],i)=>K.cyl(a,-0.12+i*0.004,b,q+1.4,0.22,AZ_SAND,26));DISC.forEach(([a,b,q],i)=>K.pool(a,b,q,-1,0.1,1.7,{dy:i*0.01,skip:(x,z)=>DISC.some(([c,d,w],j)=>j!==i&&Math.hypot(x-c,z-d)<w-0.05)}));
    for(let i=0;i<14;i++){const [a,b,q]=DISC[i%5],t=r()*6.28;K.k.P.blob(a+Math.cos(t)*(q+1.2),S.Y,b+Math.sin(t)*(q+1.2),0.9,0.6,0.8,0x8a8478,{seg:6,rings:3});}
    for(let i=0;i<7;i++){const [a,b,q]=DISC[i%5];K.swimmer(a+(r()-0.5)*q,b+(r()-0.5)*q,r()-0.5,r()-0.5);}});
  azBarAt(S,nav,30,-10,'bv');
  // sandy paths: round the west and east sides from the lobby, through the middle to the beach
  const W1=[[-5.6,17.5],[-34,16],[-42,-2],[-42,-30],[-36,-48]],E1=[[-5.6,17.5],[22,16],[40,-2],[38,-28]],M1=[[-42,-30],[-2,-24],[26,-24],[38,-28]],M2=[[-2,-24],[10,-56]];
  for(const P of [W1,E1,M1,M2])azWalk(S,P,2.2,AZ_SAND);
  nav.n('w1',-34,16);nav.n('w2',-42,-2);nav.n('w3',-42,-30);nav.n('w4',-36,-48);nav.n('e1',22,16);nav.n('e2',40,-2);nav.n('e3',38,-28);nav.n('cs',-2,-24);nav.n('bv',26,-24);nav.n('bw0',10,-56);
  nav.chain('lb','w1','w2','w3','w4');nav.chain('lb','e1','e2','e3');nav.chain('w3','cs','bv','e3');nav.link('cs','bw0');
  azSwim(nav,-8,-12.2,'cs',{cu:-8,cv:-2,hu:4.5,hv:4.5});
  azLoungers(S,nav,-24,-14.4,-17,-1,-19.5,'cs');azLoungers(S,nav,12,21.6,-20.5,-1,-23.2,'cs');
  // bungalows among the palms, each with a sandy path to its door
  for(const [id,u,v,hr,from] of [['l0',-55,10,0.25,'w1'],['l1',-52,-16,0.1,'w2'],['l2',-60,-40,-0.05,'w3'],['l3',54,12,-0.25,'e1'],['l4',57,-15,-0.1,'e2'],['l5',50,-40,0.05,'e3']]){
    const F=azVillaAt(S,nav,id,u,v,hr,from);const N=nav.N['vd'+id],f=nav.N[from];azSeg(S,[f.u,f.v],[N.u,N.v],1.6,AZ_SAND,1);
    azPiece(S,0,0,K=>{K.palm(-7.5,-4.5);K.palm(7.8,-6.5);K.palm(-6.5,-10);},F);}  // (palms behind it, clear of the way to its door)
  azRestAt(S,nav,-22,-44,'cs');azBeach(S,nav,'w',-40,'w4');
  // the boardwalk: from the gap in the back fence over the beach (a gentle slope down) and out over the sea, level;
  // the bungalows in the water either side of it, each on its own walkway
  const BU=10,deck=SEA_Y+1.5,y0=S.Y+0.25,v0=-D/2,vEnd=-262;let vW=v0;while(vW>-220&&v2Hn(...azW(S,BU,vW))>SEA_Y+0.4)vW-=2;
  const dY=v=>v>=v0?y0:v>=vW?deck+(y0-deck)*(v-vW)/(v0-vW):deck;  // (the deck's height at v, absolute)
  S.keep=[[BU-2,BU+2,vEnd-6,v0]];S.raised=[];
  const rect=(F,a0,b0,a1,b1,y)=>{const [x0,z0]=azW(F,a0,b0),[x1,z1]=azW(F,a1,b1);S.raised.push({x0:Math.min(x0,x1),z0:Math.min(z0,z1),x1:Math.max(x0,x1),z1:Math.max(z0,z1),y});};
  {const [xa,za]=azW(S,BU-1.2,vW),[xb,zb]=azW(S,BU+1.2,v0);S.raised.push({x0:Math.min(xa,xb),z0:Math.min(za,zb),x1:Math.max(xa,xb),z1:Math.max(za,zb),ax:'x',b:Math.min(xa,xb),t:Math.max(xa,xb),n:1000,y0:deck,y1:y0});}
  rect(S,BU-1.2,vEnd-3,BU+1.2,vW,deck);rect(S,BU-4,vEnd-3,BU+4,vEnd+3,deck);
  const OW=[-200,-225,-250],gapAt=[];for(const vk of OW)for(const sd of [-1,1])gapAt.push([vk,sd]);
  for(let a=v0;a>vEnd-3;a-=40){const b=Math.max(a-40,vEnd-3);azPiece(S,BU,(a+b)/2,K=>{
    for(let v=a;v>b+0.01;v-=4){const m=v-2,y=dY(m)-S.Y;K.b(BU,y-0.14,m,2.4,0.14,4.02,AZ_WOOD);const yb=SEA_Y-6-S.Y;for(const sd of [-1,1])K.b(BU+sd*1.05,yb,m,0.22,y-yb,0.22,AZ_DARK);
      for(const sd of [-1,1]){if(gapAt.some(([vk,s])=>s===sd&&Math.abs(vk-m)<2.1))continue;K.b(BU+sd*1.22,y,m,0.08,1.0,0.08,AZ_DARK);K.b(BU+sd*1.22,y+0.95,m,0.1,0.08,4.02,AZ_WOOD);K.sol(BU+sd*1.22,m,0.12,4.0,y+1.05,y-0.3);}
      if(Math.round(m)%16===0)K.lamp(BU+1.22,dY(m)-S.Y+1.05,m,0.24);}
    if(b<=vEnd-2)K.b(BU,deck-S.Y-0.14,vEnd,8,0.14,6,AZ_WOOD);});}
  nav.n('bw1',BU,vW);nav.link('bw0','bw1');let pv='bw1';
  for(const vk of OW){const id='bk'+(-vk);nav.n(id,BU,vk);nav.link(pv,id);pv=id;
    for(const sd of [-1,1]){const bid='o'+(-vk)+(sd>0?'n':'s'),cu=BU+sd*11;
      azVillaAt(S,nav,bid,cu,vk,sd>0?-Math.PI/2:Math.PI/2,id,{Y:deck,water:true});rect(S,BU+sd*1.2,vk-0.8,BU+sd*(11-AZ_VD/2),vk+0.8,deck);
      const F=azSub(S,cu,vk,sd>0?-Math.PI/2:Math.PI/2,deck);rect(F,-AZ_VW/2,-7.5,AZ_VW/2,-AZ_VD/2,deck);
      azPiece(S,BU+sd*4.35,vk,K=>{const y=deck-S.Y;K.b(BU+sd*4.35,y-0.14,vk,6.3,0.14,1.6,AZ_WOOD);for(const e of [-0.85,0.85]){K.b(BU+sd*4.35,y,vk+e,6.3,0.9,0.06,AZ_DARK);K.sol(BU+sd*4.35,vk+e,6.3,0.1,y+1.0,y-0.3);}});
      azPiece(S,0,0,K=>{for(const [a,b] of [[-4.3,-7.3],[4.3,-7.3],[-4.3,3.3],[4.3,3.3],[0,-7.3]])K.b(a,-7,b,0.3,7.0,0.3,AZ_DARK);},F);}}
  nav.n('bend',BU,vEnd);nav.link(pv,'bend');nav.SP.push({kind:'beach',u:BU+2.5,v:vEnd,via:'bend',pre:[],many:true});}  // (the end of the boardwalk: looking out to sea)

/* Palm Cove Resort (Mediterranean): a stone arch over the gate with its name, cypresses along the drive; a formal
   garden with a fountain and clipped parterres, olive trees; a classic pool with lemon trees in pots and a stone bar
   under a pergola; a row of casitas facing the sea; Casa Palma between them */
function azPlanCove(S,nav){const D=S.D,{vb,vf0}=azCommon(S,nav,{lawn:0x8f9e62,gaps:[[-20,-16],[16,20]],gate:6.6});
  azPiece(S,0,D/2,K=>{const {k}=K,rc=pick(CK_TERRA,K.r);for(const s of [-1,1]){K.b(s*6,-0.4,D/2-0.3,1.3,4.8,1.3,ESTONE2);K.sol(s*6,D/2-0.3,1.3,1.3,4.8);K.lamp(s*6,3.2,D/2+0.42,0.32);}
    K.b(0,4.4,D/2-0.3,13.3,1.3,1.0,ESTONE);K.b(0,5.7,D/2-0.3,13.6,0.14,1.2,ESTONE2);K.rf(0,5.84,D/2-0.3,13.6,0.8,1.3,rc,true,ESTONE);K.under(0,D/2-0.3,10.7,1.0,4.39,ESTONE);
    signText(k.G,'PALM COVE',0,S.Y+4.68,D/2+0.22,0.15,0xffe2a8,'+z');signText(k.G,'WELCOME',0,S.Y+4.75,D/2-0.82,0.1,0xffe2a8,'-z');});
  azPiece(S,0,(vf0+D/2)/2,K=>{const {k}=K;K.b(0,-0.1,(vf0+D/2)/2,30,0.17,D/2-vf0,AZ_GRAVEL);azCars(K,vf0);
    for(const s of [-1,1])for(let v=D/2-4;v>vf0+3;v-=5){K.cyl(s*8.5,0,v,0.15,1.2,0x5a4030,6);k.P.blob(s*8.5,K.Y+0.8,v,1.3,6.5,1.3,0x2f5a32,{seg:7,rings:5});K.sol(s*8.5,v,0.8,0.8,6);}});
  // the formal garden: gravel cross paths round a fountain, low clipped parterres, olive trees
  azPiece(S,0,6,K=>{const {k}=K;K.b(0,-0.1,6,50,0.18,2.6,AZ_GRAVEL);K.b(0,-0.1,6.3,2.6,0.18,17,AZ_GRAVEL);ckFountain(K,0,6);
    for(const su of [-1,1])for(const vv of [2,10]){K.hedge(su*14,vv,16,4,0.6);K.b(su*14,0.05,vv,13,0.2,2,0x9b6fc0);}
    for(const [a,b] of [[-28,12],[28,12],[-28,0],[28,0]]){leafTree(k.P,a,K.Y,b,0.9,0x8a9a70);K.sol(a,b,0.5,0.5,4.5);}});
  azSeg(S,[0,vb-8],[0,15],2.6,AZ_GRAVEL,0);azSeg(S,[-17,-2],[17,-2],2.4,AZ_GRAVEL,1);
  nav.n('g1',0,10.5);nav.n('gw',-4.5,10.5);nav.n('gs',-4.5,1.5);nav.n('g2',0,1.5);nav.n('l0',0,-2);nav.n('lw',-16,-2);nav.n('le',16,-2);
  nav.chain('lb','g1','gw','gs','g2','l0');nav.link('lw','l0');nav.link('l0','le');
  // the pool, loungers on its garden side facing the sea, lemon trees in pots along its far side, the bar
  azPiece(S,0,-13,K=>{const {r,k}=K;K.b(0,-0.15,-13,29,0.24,12,ESTONE);K.pool(0,-13,13,4.5,0.09,1.8);
    for(let a=-12;a<=12.1;a+=4){K.cyl(a,0,-21,0.45,0.6,0xb5563a,10);k.P.blob(a,K.Y+0.6,-21,1.1,1.3,1.1,0x3f7a3a,{seg:7,rings:4});K.sol(a,-21,0.9,0.9,1.6);}
    for(let i=0;i<4;i++)K.swimmer((r()-0.5)*20,-13+(r()-0.5)*5,r()-0.5,r()-0.5);});
  nav.n('pbw',-16,-13);nav.n('pbe',16,-13);nav.link('lw','pbw');nav.link('le','pbe');
  azLoungers(S,nav,-12,12,-4.5,1,-2,'l0');azBarAt(S,nav,21,-13,'pbe');azSwim(nav,-14,-13,'pbw',{cu:0,cv:-13,hu:11.5,hv:3});
  // the casitas: a row facing the sea, a path along their doors
  azWalk(S,[[-65,-23.5],[0,-23.5],[65,-23.5]],2.4,AZ_GRAVEL);
  const CU=[-60,-45,-30,30,45,60];let pw='pbw',pe='pbe';nav.n('rw0',-16,-23.5);nav.n('re0',16,-23.5);nav.link('pbw','rw0');nav.link('pbe','re0');pw='rw0';pe='re0';
  for(const cu of CU.filter(c=>c<0).reverse()){const id='rw'+cu;nav.n(id,cu,-23.5);nav.link(pw,id);pw=id;azVillaAt(S,nav,'c'+cu,cu,-30,0,id);}
  for(const cu of CU.filter(c=>c>0)){const id='rw'+cu;nav.n(id,cu,-23.5);nav.link(pe,id);pe=id;azVillaAt(S,nav,'c'+cu,cu,-30,0,id);}
  nav.n('rs',18,-23.5);nav.link('re0','rs');azRestAt(S,nav,0,-42,'rs');azBeach(S,nav,'w',-18,'rw0');azBeach(S,nav,'e',18,'rs');
  for(const a of [-37.5,37.5,-52.5,52.5])azPiece(S,a,-30,K=>K.palm(a,-30));
  // an olive grove down the west side, a tennis court on the east
  for(let a=-70;a<=-38;a+=8)azPiece(S,a,6,K=>{for(let b=-14;b<=27;b+=7){const j=Math.sin(a*3.1+b*1.7);leafTree(K.k.P,a+j,K.Y,b,0.85+0.15*j,0x8a9a70);K.sol(a+j,b,0.5,0.5,4.5);}});
  azPiece(S,58,10,K=>eCourtAt(K,58,10));}
function azResortPlan(S){const nav=S.nav=azNavMake();({bay:azPlanBay,lagoon:azPlanLagoon,cove:azPlanCove})[S.id](S,nav);}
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
  for(const P of AZ_TILES.get(key)||[]){const F=P.F,K=azKit(k,F,rng(P.seed),P.S);twFrame([k.B,k.P,k.G,k.I,k.GL,k.PL,k.PW],F.x-X,F.z-Z,F.h,()=>P.f(K));}
  // walkways and decks above the ground (The Lagoon's boardwalk): every tile they reach lists them (raisedAt asks the tile a point's in)
  const x0=k.ox-CH/2,z0=k.oz-CH/2;for(const S of AZ_SITES)for(const f of S.raised||[])if(f.x1>x0-1&&f.x0<x0+CH+1&&f.z1>z0-1&&f.z0<z0+CH+1)k.raised.push(f);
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
// the shortest way between two nodes (a few dozen of them: a plain Dijkstra)
function azPath(nav,a,b){const N=nav.N,d={[a]:0},prev={},done=new Set();
  for(;;){let c=null,cd=1e18;for(const k in d)if(!done.has(k)&&d[k]<cd){cd=d[k];c=k;}if(c===null||c===b)break;done.add(c);
    for(const [m,l] of N[c].nb)if(!(m in d)||d[c]+l<d[m]){d[m]=d[c]+l;prev[m]=c;}}
  const out=[];for(let c=b;c!==undefined;c=prev[c]){out.unshift(N[c]);if(c===a)break;}return out;}
// what a guest feels like doing now: a weighted pick by the hour and the weather
function azChoose(S,p){const h=dayT*24,wet=rain>0.3,day=h>8&&h<19,eve=h>=19&&h<23,lunch=h>12&&h<15;
  const W=S.wts?S.wts(h,wet):wet?{villa:5,chair:3,bar:1}:day?{lounger:3,swim:2,bar:1,chair:lunch?3:0.6,villa:1,vlounge:1.2,beach:2.5,stroll:1}:eve?{chair:3,bar:2,villa:2,stroll:1,swim:0.3}:{villa:10,bar:0.6};
  const nav=S.nav,opts=nav.SP.filter(o=>W[o.kind]&&(o.many||!o.who)&&(!o.villa||o.villa===p.villa)),strolls=W.stroll||0;
  const wt=o=>W[o.kind]/(S.wts||o.kind==='lounger'||o.kind==='chair'?nav.cnt[o.kind]/4:1);  // (so there being many loungers doesn't make the pool more likely)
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
function azfMake(S){const r=rng(S.seed+77),L=[],V=S.nav.villas;
  S.nav.cnt={};for(const o of S.nav.SP)S.nav.cnt[o.kind]=(S.nav.cnt[o.kind]||0)+1;
  for(let i=0;i<AZF_N;i++){const m=makePed(pick(SHIRTS,r),pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));  // (two or three guests to a villa)
    L.push({man:m,villa:V.length?V[Math.floor(i/2)%V.length]:null,node:S.nav.start||'lc',st:'new',x:S.x,z:S.z,h:0,v:0.9+r()*0.35});}
  return L;}
// a guest starting where they'd be: straight into something, at its spot
function azfPlace(S,p){azGo(S,p);const o=p.spot;if(o){const [x,z]=azW(S,o.u,o.v);p.x=x;p.z=z;p.wi=p.way.length;p.st='arrive';}else{const n=S.nav.N[p.node],[x,z]=azW(S,n.u,n.v);p.x=x;p.z=z;p.st='walk';p.wi=p.way.length;}}
function updateAzureFolk(dt){const c=camera.position;let S=null,bd=1e9;
  for(const R of AZ_SITES){if(!R.nav)continue;const d=Math.hypot(c.x-R.x,c.z-R.z)-Math.max(R.W,R.D)/2;if(d<AZF_SEE&&d<bd){bd=d;S=R;}}
  if(AZF.S&&AZF.S!==S&&AZF.crowd)for(const o of Object.values(AZF.crowd))o.visible=false;
  const fresh=S&&AZF.S!==S;AZF.S=S;if(!S)return;
  if(!S.guests)S.guests=azfMake(S);if(!AZF.crowd)AZF.crowd=makeCrowd(AZF_MAX);
  const n=Math.round(AZF_N*crowdK()),list=[];
  S.guests.forEach((p,i)=>{const m=p.man,g=m.g;if(i>=n){g.visible=false;return;}
    if(p.st==='new'||fresh){p.hide=false;p.sw=null;azfPlace(S,p);}  // (coming near: everyone where they'd be by now)
    let sp=0;const o=p.spot;
    if(p.st==='walk'||p.st==='leave'){const q=p.way[p.wi];if(!q){if(p.st==='leave'){azGo(S,p);}else p.st='arrive';}
      else{const dx=q[0]-p.x,dz=q[1]-p.z,d=Math.hypot(dx,dz),step=p.v*dt;sp=p.v;p.h=Math.atan2(-dx,-dz);if(d<=step){p.x=q[0];p.z=q[1];p.wi++;}else{p.x+=dx/d*step;p.z+=dz/d*step;}}}
    if(p.st==='arrive'){const T=o?o.T||azTime[o.kind]:[4,12];p.t=T[0]+Math.random()*(T[1]-T[0]);p.st='do';p.hide=false;p.sw=null;
      if(o&&o.fv!==undefined){const fx=o.fu*S.c+o.fv*S.s,fz=-o.fu*S.s+o.fv*S.c;p.h=Math.atan2(-fx,-fz);}
      if(o&&o.kind==='swim'){const P=o.pool,u=clamp(o.u,P.cu-P.hu,P.cu+P.hu),v=clamp(o.v,P.cv-P.hv,P.cv+P.hv);p.sw={u,v,tu:u,tv:v,P};}}
    if(p.st==='do'){p.t-=dt;
      if(o&&(o.kind==='villa'||o.kind==='beach'||o.hide)&&!p.hide&&!inView(p.x,p.z))p.hide=true;
      if(p.sw){const w=p.sw,P=w.P,dx=w.tu-w.u,dv=w.tv-w.v,d=Math.hypot(dx,dv);if(d<0.2){w.tu=P.cu+(Math.random()*2-1)*P.hu;w.tv=P.cv+(Math.random()*2-1)*P.hv;}else{const st=0.45*dt;w.u+=dx/d*Math.min(st,d);w.v+=dv/d*Math.min(st,d);sp=0.45;
          const fx=dx*S.c+dv*S.s,fz=-dx*S.s+dv*S.c;p.h=Math.atan2(-fx,-fz);}
        [p.x,p.z]=azW(S,w.u,w.v);}
      if(p.t<=0&&(!p.hide||!inView(p.x,p.z))){if(p.sw){[p.x,p.z]=azW(S,o.u,o.v);p.sw=null;}p.hide=false;p.t=null;azLeave(S,p);}}
    if(p.hide||list.length>=AZF_MAX||Math.hypot(p.x-c.x,p.z-c.z)>AZF_SEE+40){g.visible=false;return;}
    let y=groundY(p.x,p.z,(o&&o.Y)??S.Y+0.5);g.rotation.set(0,p.h,0);standPose(m);
    if(p.st==='do'&&o){if(o.kind==='chair'||o.sit){sitPose(m,.45);y=(o.sy??S.Y+0.45)-0.74;sp=0;}  // (sy: the seat's height, if it isn't on the site's level)
      else if(o.kind==='lounger'||o.kind==='vlounge'){setPose(m,1.35,-0.1,0.25,0.5);g.rotation.x=0.45;y=(o.Y??S.Y)+0.42-0.62;sp=0;}
      else if(o.kind==='bar'||o.arm){m.armR.rotation.x=0.6;sp=0;}
      else if(p.sw){y=S.Y-1.4;m.armL.rotation.z=0.5;m.armR.rotation.z=-0.5;}}
    g.position.set(p.x,y,p.z);if(!(p.st==='do'&&o&&(o.kind==='chair'||o.sit||o.kind==='lounger'||o.kind==='vlounge')))animPerson(m,sp,dt);g.position.y=y+(m.bob||0);g.visible=true;list.push(p);});
  drawCrowd(AZF.crowd,list);for(const o of Object.values(AZF.crowd))o.visible=o.count>0;}
// you can't walk through them
function azFolkPush(t,y){const S=AZF.S;if(!S||!S.guests)return;for(const p of S.guests){const g=p.man.g;if(!g.visible)continue;const q=g.position,dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(Math.abs(q.y-y)>1.6)continue;if(d<0.55&&d>1e-4){t.x+=dx/d*(0.55-d);t.z+=dz/d*(0.55-d);}}}
// the guests sitting, lying or standing about, for a chat (js/v2things.js)
const azfStill=()=>{const S=AZF.S;return S&&S.guests?S.guests.filter(p=>p.st==='do'&&p.man.g.visible&&!p.sw).map(p=>({x:p.x,z:p.z,y:p.spot&&p.spot.Y!==undefined?p.spot.Y:S.Y,role:S.guestRole||'azguest',S,where:S.where||'resort',at:''})):[];};
// the restaurant or bar you're by (for js/v2things.js): its menu
const azMenu=o=>o.role==='azbar'?AZ_BAR:o.S.menu;
export {azGridAdd,AZ_GAP,AZ_FB,AZ_BANK,AZ_PAVE,AZ_WOOD,AZ_DARK,AZ_THATCH,AZ_LAWN,AZ_BLUE,AZ_RESORTS,AZ_BAR,azW,azL,azSiteY,AZ_SITES,AZ_HELI,
  AZ_CELL,AZ_GRID,azNear,azLevel,azClear,AZ_PIECES,AZ_TILES,AZ_PPL,azRoom,azFloor,azCeil,azIn,AZF_N,AZF_MAX,AZF_SEE,AZF,azPath,azChoose,azTime,azGo,azLeave,azfMake,azfPlace,updateAzureFolk,azFolkPush,azfStill,azOcc,azShell,AZ_LW,AZ_LH,azBlock,azLobby,AZ_VW,AZ_VD,AZ_VH,AZ_VG,azPiece,azKit,AZ_AT,AZ_SEEN,azPeople,azMain,azPool,azLounger,azParasol,
  azVilla,azPoolBar,azRestaurant,azResortPlan,azHeliPlan,AZ_SAND,AZ_GRAVEL,azNavMake,azSeg,azWalk,azVillaAt,azLoungers,azBarAt,azRestAt,azSwim,azBeach,azFence,azCommon,azCars,azPlanBay,azPlanLagoon,azPlanCove,azSub,azTo,azDrivePiece,AZ,azDraw,AZ_ROADS,azLamps,azPoly,azOnMap,azOnMini,
  azMenu};

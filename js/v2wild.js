/* ---------- world v2: Wildwood Island's safari park ---------- */
import {CAR_COLS,CH,clamp,pick} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {bakePerson} from './cruise.js';
import {trClock} from './trains.js';
import {oBoxMake} from './collision.js';
import {bakeCar,makeCar,pickCarType,placeCar,sceneryCarType} from './cars.js';
import {signText} from './depots.js';
import {player} from './player.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {seat} from './seats.js';
import {v2Dist,v2H,v2Hn} from './v2.js';
import {RD_NODES} from './v2roads.js';
import {AZ_AT,AZ_DARK,AZ_FB,AZ_GAP,AZ_SITES,AZ_THATCH,azDrivePiece,azGridAdd,azL,azNavMake,azOcc,azPiece,azShell,
  azSiteY,azW} from './v2azure.js';
// Wildwood Island (the fourth of the Sunset Islands, js/v2.js), the biggest, is a safari park. The Wildwood Bridge
// comes in from the west to a turning circle (wd, js/v2roads.js) at the park's front: its arrival (WD_PARK) is one
// more of Azure Isle's sites (js/v2azure.js: a rectangle in its own frame, u across, v from the park at its back
// (-D/2) to the road (+D/2), its ground levelled, drawn in pieces by the tiles, rooms you walk into, visitors who move
// about on a map of its paths). From the road: the park's sign, a car park (visitors' cars, a few you can drive), a
// plaza with an elephant in bronze, the Wildwood Lodge (the visitor centre: the ticket desk, the Acacia Café, the gift
// shop), picnic tables under trees, and at the back the stockade with the main gates between two stone towers and
// turnstiles beside them that open with a day ticket (wildGateBoxes, while you're outside without one).
const WD_WOOD=0x7a5432,WD_LOG=0x8a6440,WD_STONE=0xa89c86,WD_ASPH=0x4a4c50,WD_PAVE=0xcdb592,WD_GRASS=0x7a9a4c,WD_BRONZE=0x7d6a4a,WD_SIGN=0x4a3020,WD_LIT=0xffd27a;
const WD_CAFE=[['Safari burger',9,'A big burger with everything on it.'],['Jungle juice',4,'Mango, pineapple and lime, very cold.'],['Ice lolly',2.5,'A lolly shaped like an elephant.'],['Coffee',3,'A strong coffee to keep you walking.']];
const WD_SHOP=[['Plush elephant',12,'A soft grey elephant with big ears.'],['Safari hat',15,'A wide-brimmed safari hat.'],['Binoculars',28,'A pair of binoculars, for spotting animals far off.'],['Park guidebook',6,'The Wildwood guidebook: every animal in the park.']];
const WD_TICKET=['Day ticket',25,'A day ticket to Wildwood Safari Park.'];
const WD_PARK=(()=>{const N=RD_NODES.wd,W=200,D=180,h=Math.atan2(-1,0),x=N.x+AZ_GAP+D/2,z=N.z;  // (its front faces west, onto the turning circle)
  const S={id:'wild',kind:'park',title:'Wildwood Safari Park',W,D,x,z,h,c:Math.cos(h),s:Math.sin(h),fb:AZ_FB,seed:9201,gate:[0,9],where:'park',guestRole:'wdvisitor'};
  S.Y=azSiteY(S,N.y);AZ_SITES.push(S);azGridAdd(S);return S;})();
Object.assign(AZ_AT,{wdtix:()=>'at the ticket desk',wdcafe:()=>'at the Acacia Café',wdshop:()=>'in the gift shop',wdgate:()=>'at the turnstiles'});
// the lodge (its middle in the site's frame, size, floor, ceiling) and the gate's line
const WD_L={cu:-38,cv:-10,W:40,D:22,g0:0.15,H:5.2},WD_GV=-86,WD_TS=[16,21.4];  // (WD_TS: the turnstiles' lanes across u)

/* an elephant (statues now; the park's animals later), facing +z in its builder's frame, s its size */
function wdElephant(G,x,y,z,s,col,tusk){G.blob(x,y+1.55*s,z,2.3*s,2.5*s,3.9*s,col,{seg:10,rings:6});
  for(const [a,b] of [[-0.7,1.2],[0.7,1.2],[-0.7,-1.2],[0.7,-1.2]])G.cyl(x+a*s,y,z+b*s,0.45*s,2.2*s,col,8,0.4*s);
  G.blob(x,y+2.4*s,z+2.0*s,1.7*s,1.8*s,1.6*s,col,{seg:9,rings:5});
  for(const a of [-1,1])G.blob(x+a*0.95*s,y+2.4*s,z+1.7*s,0.25*s,1.6*s,1.4*s,col,{seg:7,rings:4});
  G.tube(x,y+3.0*s,z+2.65*s,x,y+1.9*s,z+3.1*s,0.34*s,0.24*s,col,8);G.tube(x,y+1.9*s,z+3.1*s,x,y+0.8*s,z+3.3*s,0.24*s,0.16*s,col,8);G.tube(x,y+0.8*s,z+3.3*s,x,y+0.45*s,z+3.6*s,0.16*s,0.13*s,col,8);
  for(const a of [-1,1])G.tube(x+a*0.45*s,y+2.55*s,z+2.65*s,x+a*0.55*s,y+2.0*s,z+3.45*s,0.11*s,0.03*s,tusk,6);
  G.tube(x,y+3.1*s,z-1.9*s,x,y+2.0*s,z-2.1*s,0.06*s,0.04*s,col,4);}

/* the kit: the plot kit (js/v2coral.js, through js/v2azure.js) plus a visitor's car and a tall car park lamp */
function wdKitMore(K){const {k,P:S}=K;
  // a car you can drive away, its nose toward (du, dv)
  K.vcar=(u,v,du,dv)=>{const [x,z]=azW(S,u,v),wx=du*S.c+dv*S.s,wz=-du*S.s+dv*S.c,c=makeCar(pick(CAR_COLS,K.r),pickCarType(K.r));placeCar(c,x,z,Math.atan2(-wx,-wz));k.cars.push(c);};
  K.tall=(u,v)=>{K.cyl(u,0,v,0.16,0.5,0x2b2d33,8);K.cyl(u,0.5,v,0.1,7.5,0x2b2d33,8,0.07);K.b(u,7.9,v,1.0,0.16,0.45,0x2b2d33);K.b(u,7.78,v,0.8,0.12,0.35,0xfff1cc,k.G);K.sol(u,v,0.35,0.35,8);
    const [x,z]=azW(S,u,v);k.hlamps.push(x,S.Y+7.6,z,20,0.5);k.glows.push(x,S.Y+7.7,z,1.6,1,0.92,0.75);};
  // someone standing or sitting inside a room (their floor y up): baked on the indoor mesh, so the roof's shadow isn't on them
  K.inman=(u,v,fu,fv,pose,crew,y)=>bakePerson(k.I,u,S.Y+y,v,fu,fv,pose,K.r,crew);
  return K;}
const wdPiece=(u,v,f)=>azPiece(WD_PARK,u,v,K=>f(wdKitMore(K)));
const WD_STAFF=[0x3e5a2a,0x5a4a32,0x2a2018];  // (the park's khaki and olive)

/* the plan */
function wdPlan(S){const W=S.W,D=S.D,nav=S.nav=azNavMake(),L=WD_L;nav.start='p0';S.rooms=[{cu:L.cu,cv:L.cv,W:L.W,D:L.D,g0:L.g0,H:L.H}];
  // the ground: grass over it all; the plaza's paving; the car park's tarmac
  // (grass only where nothing's paved: 2 cm under the paving, it flickered through it from afar)
  const lawn=(u0,v0,u1,v1)=>{for(let a=u0;a<u1-0.1;a+=26)for(let b=v0;b<v1-0.1;b+=26){const su=Math.min(26,u1-a),sv=Math.min(26,v1-b);wdPiece(a+su/2,b+sv/2,K=>K.b(a+su/2,-0.15,b+sv/2,su,0.2,sv,WD_GRASS));}};
  lawn(-W/2,86,-4.5,D/2);lawn(4.5,86,W/2,D/2);lawn(-W/2,38,-84,86);lawn(84,38,W/2,86);lawn(-W/2,WD_GV,-62,38);lawn(62,WD_GV,W/2,38);lawn(-W/2,-D/2,W/2,WD_GV);
  for(let a=-62;a<62-0.1;a+=31)for(let b=WD_GV;b<38-0.1;b+=31){const sv=Math.min(31,38-b);wdPiece(a+15.5,b+sv/2,K=>K.b(a+15.5,-0.1,b+sv/2,31,0.17,sv,WD_PAVE));}
  for(let a=-84;a<84-0.1;a+=28)for(const [b0,b1] of [[38,62],[62,86]])wdPiece(a+14,(b0+b1)/2,K=>K.b(a+14,-0.1,(b0+b1)/2,28,0.17,b1-b0,WD_ASPH));
  wdPiece(0,88,K=>K.b(0,-0.1,88,9,0.17,4,WD_ASPH));
  wdCarPark(S,nav);wdFences(S);wdSign(S);wdPlaza(S,nav);wdLodge(S,nav);wdPicnic(S,nav);wdGate(S,nav);azDrivePiece(S);}

/* the car park: two aisles across, four rows of bays, a planted strip with lamps and trees between the middle rows */
function wdCarPark(S,nav){
  const rows=[[80,0],[68,Math.PI],[56,0],[44,Math.PI]];  // (each row's middle, and which way the cars in it face: toward its aisle)
  for(const [rv,h] of rows)for(const sd of [-1,1])for(let g=0;g<3;g++){const u0=sd*(6+g*26),u1=sd*(6+(g+1)*26);
    wdPiece((u0+u1)/2,rv,K=>{const n=10;for(let i=0;i<=n;i++){const u=u0+(u1-u0)*i/n;K.b(u,0.07,rv,0.12,0.012,5,0xf2f2ee);}
      for(let i=0;i<n;i++){const u=u0+(u1-u0)*(i+0.5)/n;if(K.r()>0.55)continue;const fv=h?1:-1;
        if(K.r()<0.1)K.vcar(u,rv,0,fv);else{bakeCar(K.k.P,sceneryCarType(K.r()),pick(CAR_COLS,K.r),u,S.Y+0.07,rv,h);K.sol(u,rv,2.0,4.5,1.5);}}});}
  for(const sd of [-1,1])for(let g=0;g<3;g++){const u0=sd*(5+g*26.4),u1=sd*(5+(g+1)*26.4),m=(u0+u1)/2;
    wdPiece(m,62,K=>{K.b(m,-0.1,62,Math.abs(u1-u0),0.32,7,0xb8b2a6);K.b(m,0.22,62,Math.abs(u1-u0)-0.3,0.02,6.7,0x6f9a4a);
      K.tall(m-sd*5,62);K.tree(m+sd*6,62,1.1);if(g<2)K.tree(m+sd*12.5,62,0.9);});}
  for(const s of [-1,1])wdPiece(s*6,86,K=>K.tall(s*6,86.5));
  nav.n('a1c',0,74);nav.n('a1w',-45,74);nav.n('a1e',45,74);nav.n('a2c',0,50);nav.n('a2w',-45,50);nav.n('a2e',45,50);
  nav.chain('a1w','a1c','a1e');nav.chain('a2w','a2c','a2e');nav.link('a1c','a2c');
  for(const [u,v,via] of [[-70,74,'a1w'],[-22,74,'a1w'],[22,74,'a1e'],[70,74,'a1e'],[-70,50,'a2w'],[-22,50,'a2w'],[22,50,'a2e'],[70,50,'a2e']])
    nav.SP.push({kind:'car',u,v,via,pre:[],many:true,hide:true,T:[60,240]});}

/* the boundary: a split-rail fence along the front and sides (the drive's gap in front) */
function wdRail(K,u0,v0,u1,v1){const L=Math.hypot(u1-u0,v1-v0),n=Math.max(1,Math.round(L/3)),cu=(u0+u1)/2,cv=(v0+v1)/2,au=u1!==u0;
  for(let i=0;i<=n;i++){const t=i/n;K.cyl(u0+(u1-u0)*t,-0.4,v0+(v1-v0)*t,0.11,1.65,WD_LOG,6);}
  for(const y of [0.55,1.05])K.b(cu,y,cv,au?L:0.1,0.12,au?0.1:L,WD_WOOD);K.sol(cu,cv,au?L:0.3,au?0.3:L,1.2);}
function wdFences(S){const W=S.W,D=S.D,f=D/2-1.5;
  for(const [a,b] of [[-W/2+0.5,-6],[6,W/2-0.5]])for(let c=a;c<b-0.1;c+=32){const e=Math.min(c+32,b);wdPiece((c+e)/2,f,K=>wdRail(K,c,f,e,f));}
  for(const s of [-1,1])for(let b=WD_GV;b<f-0.1;b+=32){const e=Math.min(b+32,f);wdPiece(s*(W/2-0.5),(b+e)/2,K=>wdRail(K,s*(W/2-0.5),b,s*(W/2-0.5),e));}}

/* the park's sign by the road: a board on two logs under a little thatch, the name lit at night */
function wdSign(S){const v=S.D/2+2.4,u=-15;
  wdPiece(u,v,K=>{const {k}=K;for(const s of [-1,1]){K.cyl(u+s*5.4,-1.6,v,0.26,5.8,WD_LOG,8);K.sol(u+s*5.4,v,0.5,0.5,4.2,-1.6);}
    K.b(u,1.1,v,11.6,2.9,0.3,WD_SIGN);K.rf(u,4.0,v,13,1.1,1.6,AZ_THATCH,true,AZ_THATCH);K.sol(u,v,11.6,0.3,4.0,1.1);
    signText(k.G,'WILDWOOD',u,S.Y+2.3,v+0.17,0.3,WD_LIT,'+z');signText(k.G,'SAFARI PARK',u,S.Y+1.45,v+0.17,0.13,0xf4e6c0,'+z');
    K.lamp(u-5.4,4.3,v+0.3,0.28);K.lamp(u+5.4,4.3,v+0.3,0.28);
    K.k.P.blob(u+8,S.Y-0.4,v+0.6,2.6,1.7,2.0,0x8d8676,{seg:8,rings:4,lump:0.2});K.sol(u+8,v+0.6,2.4,1.8,1.3);});}

/* the plaza: the elephant on its plinth in a round bed, lanterns, a toilet block */
function wdPlaza(S,nav){
  wdPiece(0,10,K=>{const {k}=K;K.cyl(0,0,10,6.2,0.45,WD_STONE,28);K.cyl(0,0.45,10,5.9,0.03,0x5c7f3a,28);
    for(let i=0;i<14;i++){const a=i/14*Math.PI*2;k.P.blob(Math.cos(a)*4.9,S.Y+0.45,10+Math.sin(a)*4.9,1.1,0.55,1.1,pick([0xd0503a,0xe8b23a,0xc65a9a,0x6fa040],K.r),{seg:6,rings:3});}
    K.b(0,0.45,10,3.6,1.1,6.2,0x9a8e78);K.b(0,1.5,10,3.8,0.12,6.4,WD_STONE);
    wdElephant(k.P,0,S.Y+1.62,9.4,1.0,WD_BRONZE,0xb8a888);
    K.sol(0,10,9,9,0.45);K.sol(0,10,3.6,6.2,5.8);
    signText(k.G,'WILDWOOD',0,S.Y+0.75,13.12,0.1,WD_LIT,'+z');});
  for(const [u,v] of [[-7,35],[7,35],[-6,-30],[6,-30],[-6,-62],[6,-62],[-26,-40],[26,-40]])wdPiece(u,v,K=>K.post(u,v));
  // shade trees in round stone planters, a bench on each side facing out
  for(const [u,v] of [[30,15],[-25,31],[40,-27],[30,-40],[-20,-62],[-48,-48]])wdPiece(u,v,K=>{K.cyl(u,0,v,2.4,0.55,WD_STONE,18);K.cyl(u,0.55,v,2.2,0.03,0x5a4a32,18);K.tree(u,v,1.5);K.sol(u,v,4.2,4.2,0.55);
    for(let i=0;i<4;i++){const a=i*Math.PI/2,bu=u+Math.cos(a)*3.2,bv=v+Math.sin(a)*3.2,tu=-Math.sin(a),tv=Math.cos(a);
      K.b(bu,0.4,bv,Math.abs(tu)*1.8+Math.abs(tv)*0.45,0.07,Math.abs(tv)*1.8+Math.abs(tu)*0.45,WD_LOG);K.b(bu,0,bv,0.3,0.4,0.3,WD_WOOD);K.sol(bu,bv,0.5,0.5,0.47);
      K.seat(bu-tu*0.8,bv-tv*0.8,bu+tu*0.8,bv+tv*0.8,0.47,Math.cos(a),Math.sin(a));}});
  // the toilet block
  wdPiece(40,-56,K=>{const {k}=K;K.b(40,-0.3,-56,10,3.3,5,WD_WOOD);K.rf(40,3.0,-56,11,1.6,6,AZ_THATCH,true,AZ_THATCH);K.sol(40,-56,10,5,4.4);
    for(const a of [-2.5,2.5])K.b(40+a,0,-53.45,1.1,2.2,0.1,AZ_DARK);K.b(40,2.45,-53.42,5.6,0.5,0.06,WD_SIGN);signText(k.G,'TOILETS',40,S.Y+2.55,-53.37,0.07,0xf4e6c0,'+z');});
  nav.n('p0',0,32);nav.n('sw',-9,10);nav.n('se',9,10);nav.n('p1',0,-12);nav.link('a2c','p0');nav.chain('p0','sw','p1');nav.chain('p0','se','p1');
  // (looking at the elephant: round the bed, each reached straight from the node on its side)
  for(const [a,via] of [[Math.PI,'sw'],[Math.PI-0.5,'sw'],[Math.PI+0.5,'sw'],[Math.PI-0.95,'sw'],[Math.PI+0.95,'sw'],[0,'se'],[0.5,'se'],[-0.5,'se'],[0.95,'se'],[-0.95,'se'],[Math.PI/2,'p0'],[-Math.PI/2,'p1']]){
    const u=Math.cos(a)*7.4,v=10+Math.sin(a)*7.4;nav.SP.push({kind:'look',u,v,via,pre:[],fu:-Math.cos(a),fv:-Math.sin(a),T:[15,40]});}}

/* the Wildwood Lodge, the visitor centre: timber under a deep thatched roof on posts (a veranda front and back); inside
   the ticket desk (front left), the Acacia Café (back left), the gift shop (right), an aisle down the middle from door to door */
function wdLodge(S,nav){const L=WD_L,{cu,cv,W,D,g0,H}=L;
  wdPiece(cu,cv,K=>{const {k}=K,I=(a,y,b,sa,h,sb,c)=>K.b(cu+a,g0+y,cv+b,sa,h,sb,c,k.I),sol=(a,b,sa,sb,top)=>K.sol(cu+a,cv+b,sa,sb,g0+top);
    const door=[-2,2,g0,g0+3],win=(a0,a1)=>[a0,a1,g0+0.9,g0+3.4];
    azShell(K,{cu,cv,W,D,H,T:0.35,lo:0.05,g0,col:0x6e4a2e,lin:0xe3cfa8,floor:0x8f6d4a,plinth:0x8d8676,f:[door,win(-17,-6),win(6,17)],b:[door,win(-17,-8),win(8,17)],l:[win(-8,-2),win(2,8)],r:[win(-8,-2),win(2,8)],
      lights:[[-12,5],[-12,-5],[0,0],[12,5],[12,-5],[0,7],[0,-7]]});
    K.rf(cu,H,cv,W+3,5.5,D+9,AZ_THATCH,true,AZ_THATCH);K.under(cu,cv,W+2.8,D+8.8,H+0.06,0xb08c58);K.sol(cu,cv,W+3,D+9,H+5.5,H);
    for(const sb of [-1,1]){K.b(cu,-0.25,cv+sb*(D/2+2.2),W+2,0.4,4.4,WD_WOOD);
      for(const a of [-19.5,-12,-4,4,12,19.5]){K.cyl(cu+a,0.15,cv+sb*(D/2+3.6),0.2,H-0.15,WD_LOG,8);K.sol(cu+a,cv+sb*(D/2+3.6),0.4,0.4,H);}}
    K.b(cu,3.55,cv+D/2+0.25,13,1.1,0.12,WD_SIGN);signText(k.G,'WILDWOOD LODGE',cu,S.Y+3.72,cv+D/2+0.33,0.17,WD_LIT,'+z');
    for(const a of [-3,3])K.lamp(cu+a,2.9,cv+D/2+0.3,0.26);
    // the ticket desk: a counter across, three clerks, a partition behind them with the sign
    I(-12,0,2.8,12.4,1.05,0.8,WD_WOOD);I(-12,1.05,2.8,12.6,0.06,1.0,0xe3cfa8);sol(-12,2.8,12.4,0.8,1.1);
    for(const a of [-18.2,-14,-10,-5.8])I(a,1.11,2.6,0.06,0.9,0.06,0x2b2d33);I(-12,1.95,2.6,12.4,0.06,0.1,0x2b2d33);
    I(-12,0,0.6,14,2.6,0.15,WD_WOOD);sol(-12,0.6,14,0.2,2.6);I(-12,1.9,0.7,6,0.6,0.04,WD_SIGN);signText(k.G,'TICKETS',cu-12,S.Y+g0+2.0,cv+0.74,0.09,WD_LIT,'+z');
    for(const a of [-16,-12,-8]){K.inman(cu+a,cv+1.8,0,1,'stand',WD_STAFF,g0);K.who(cu+a,cv+1.8,'wdtix',g0);}
    // the café: a counter along the left wall, the server behind it, shelves, four tables
    I(-18.2,0,-5.5,0.9,1.05,7,WD_WOOD);I(-18.2,1.05,-5.5,1.1,0.06,7.2,0xe3cfa8);sol(-18.2,-5.5,0.9,7,1.1);
    for(const y of [1.4,2.0])I(-19.5,y,-5.5,0.3,0.05,6,0xe3cfa8);for(let b=-8;b<-3;b+=0.7)I(-19.5,2.05,b,0.2,0.25,0.2,pick([0xc9502a,0x4a8a3a,0xe8c23a,0xf2f2ee],K.r));
    I(-19.6,2.7,-5.5,0.06,0.6,5.4,WD_SIGN);signText(k.G,'ACACIA CAFE',cu-19.55,S.Y+g0+2.8,cv-5.5,0.09,WD_LIT,'+x');
    K.inman(cu-19.15,cv-5.5,1,0,'stand',[0xf2f2ee,0x2a2018,0x1a1a1a],g0);K.who(cu-19.15,cv-5.5,'wdcafe',g0);
    for(const a of [-13,-7.5])for(const b of [-8.2,-3.4]){I(a,0,b,0.12,0.72,0.12,0x2b2d33);K.cyl(cu+a,g0+0.72,cv+b,0.6,0.05,0xf4f1ea,14);sol(a,b,0.9,0.9,0.77);
      for(const [du,dv] of [[-1,0],[1,0],[0,-1],[0,1]]){const ca=a+du*0.95,cb=b+dv*0.95;I(ca,0,cb,0.45,0.45,0.45,WD_LOG);I(ca+du*0.2,0.45,cb+dv*0.2,du?0.06:0.45,0.5,dv?0.06:0.45,WD_LOG);
        K.seat(cu+ca-dv*0.1,cv+cb-du*0.1,cu+ca+dv*0.1,cv+cb+du*0.1,g0+0.45,-du,-dv);
        if(azOcc(S,cu+ca,cv+cb,0.3))K.inman(cu+ca,cv+cb,-du,-dv,'sit',null,g0);}}
    // the gift shop: two rows of shelves, shelves along the wall, a basket of soft elephants, the counter by the front
    for(const a of [8,13]){I(a,0,-2,1.0,1.75,13,WD_WOOD);sol(a,-2,1.0,13,1.8);
      for(const y of [0.45,0.95,1.45])for(let b=-8.2;b<4.3;b+=0.62)for(const s of [-1,1])I(a+s*0.36,y,b,0.24,0.3,0.42,pick([0xd04a3a,0x3a7ab0,0xe8c23a,0x6a9a4a,0xf2f2ee,0x8a6a4a],K.r));}
    I(19.3,0,-2,0.6,2.2,14,WD_WOOD);sol(19.3,-2,0.6,14,2.2);for(const y of [0.5,1.1,1.7])for(let b=-8.6;b<4.8;b+=0.7)I(19.05,y,b,0.3,0.4,0.5,pick([0x8a8a86,0xc8a868,0x5a7a3a,0xd8c8a8],K.r));
    I(5,0,-6,1.4,0.5,1.4,0x9a7a4a);sol(5,-6,1.4,1.4,0.6);for(let i=0;i<5;i++)wdElephant(k.I,cu+4.6+(i%3)*0.4,S.Y+g0+0.5,cv-6.3+Math.floor(i/3)*0.55,0.12,0x9a9a98,0xf2f2ee);
    I(15,0,7.5,6,1.05,0.8,WD_WOOD);I(15,1.05,7.5,6.2,0.06,1.0,0xe3cfa8);sol(15,7.5,6,0.8,1.1);I(13.2,1.11,7.5,0.4,0.25,0.35,0x2b2d33);
    I(15,2.5,10.55,5,0.6,0.06,WD_SIGN);signText(k.G,'GIFT SHOP',cu+15,S.Y+g0+2.6,cv+10.5,0.1,WD_LIT,'-z');
    K.inman(cu+15.5,cv+8.6,0,-1,'stand',WD_STAFF,g0);K.who(cu+15.5,cv+8.6,'wdshop',g0);});
  // the visitors' map inside: the aisle, the ticket desk, the café, the shop's lanes
  const n=(id,a,b)=>nav.n(id,cu+a,cv+b),sp=(kind,a,b,via,fu,fv,o={})=>nav.SP.push({kind,u:cu+a,v:cv+b,via,pre:[],fu,fv,...o});
  n('lf',0,15);n('li',0,6);n('lm',0,-5.8);n('lbi',0,-9);n('lb',0,-15.5);nav.chain('lf','li','lm','lbi','lb');nav.link('lf','sw');nav.link('lf','p0');
  n('tq',-11,7);nav.link('li','tq');for(const a of [-16,-12,-8])sp('tix',a,4.0,'tq',0,-1,{arm:true,T:[8,20]});
  n('c1',-7.5,-5.8);n('c2',-13,-5.8);n('c3',-15.9,-5.8);nav.chain('lm','c1','c2','c3');
  for(const b of [-7,-4.6])sp('cafe',-16.9,b,'c3',-1,0,{arm:true,T:[10,25]});
  for(const a of [-13,-7.5])for(const b of [-8.2,-3.4])for(const [du,dv] of [[-1,0],[1,0],[0,b<-5?1:-1]]){const ca=a+du*0.95,cb=b+dv*0.95;
    if(!azOcc(S,cu+ca,cv+cb,0.3))sp('chair',ca,cb,a===-13?'c2':'c1',-du,-dv,{sy:S.Y+g0+0.45,T:[60,180]});}
  n('sh0',4,6);n('sh1',10.5,6);n('sh2',16.2,5.8);nav.chain('li','sh0','sh1','sh2');
  for(const b of [-6,-2,2]){sp('shop',5.7,b,'sh0',1,0,{T:[15,50]});sp('shop',10.5,b,'sh1',b===-2?-1:1,0,{T:[15,50]});sp('shop',16.2,b,'sh2',1,0,{T:[15,50]});}
  sp('shop',15,6.5,'sh2',0,1,{arm:true,T:[8,20]});}

/* picnic tables on the grass beside the plaza, under trees */
function wdPicnic(S,nav){const rows=[-50,-30,-10,10];
  for(const v of rows)wdPiece(79,v,K=>{for(const u of [72,86]){K.b(u,0.7,v,1.0,0.06,2.4,WD_LOG);for(const b of [-0.9,0.9])K.b(u,0,v+b,0.9,0.7,0.1,WD_WOOD);K.sol(u,v,1.0,2.4,0.76);
      for(const s of [-1,1]){K.b(u+s*0.9,0.42,v,0.35,0.05,2.4,WD_LOG);K.b(u+s*0.9,0,v,0.3,0.42,0.1,WD_WOOD);K.seat(u+s*0.9,v-0.9,u+s*0.9,v+0.9,0.47,-s,0);
        for(const b of [-0.6,0.6])if(azOcc(S,u+s*0.9,v+b,0.25))K.person(u+s*0.9,v+b,-s,0,'sit');}}
    K.tree(64.5,v,1.2);K.tree(93,v+10,1.4);});
  nav.n('pkx',62,-14);nav.link('p1','pkx');
  for(const v of rows){nav.n('pa'+v,67,v+10);nav.n('pb'+v,79,v+10);nav.link('pa'+v,'pb'+v);}
  for(let i=0;i+1<rows.length;i++){nav.link('pa'+rows[i],'pa'+rows[i+1]);nav.link('pb'+rows[i],'pb'+rows[i+1]);}nav.link('pkx','pa-30');nav.link('pkx','pa-10');
  for(const v of rows)for(const b of [-0.6,0.6])for(const [u,s,via] of [[72,-1,'pa'],[72,1,'pb'],[86,-1,'pb']])if(!azOcc(S,u+s*0.9,v+b,0.25))
    nav.SP.push({kind:'picnic',u:u+s*0.9,v:v+b,via:via+v,pre:[],fu:-s,fv:0,sit:true,T:[60,200]});}

/* the main gates: the stockade across the back, two round stone towers under thatch, the gates (shut: they're for the
   park's own vehicles) under a beam with the name, turnstiles beside them and the gatekeeper's hut */
function wdLogs(K,u0,u1,v){const L=u1-u0;for(let u=u0+0.2;u<u1;u+=0.4){const h=4.0+K.r()*0.5;K.cyl(u,-0.6,v,0.2,h+0.6,WD_LOG,6);K.cyl(u,h,v,0.2,0.55,0x6a4a2a,6,0.03);}
  for(const y of [1.0,3.0])for(const s of [-1,1])K.b((u0+u1)/2,y,v+s*0.24,L,0.22,0.1,WD_WOOD);K.sol((u0+u1)/2,v,L,0.5,4.4);}
function wdGate(S,nav){const v=WD_GV,W=S.W;
  for(const [a,b] of [[-W/2+0.5,-12],[12,WD_TS[0]],[WD_TS[1],W/2-0.5]])for(let c=a;c<b-0.1;c+=30){const e=Math.min(c+30,b);wdPiece((c+e)/2,v,K=>wdLogs(K,c,e,v));}
  wdPiece(0,v,K=>{const {k}=K;
    for(const s of [-1,1]){const u=s*12;K.cyl(u,-0.5,v,3.2,10.5,WD_STONE,16);K.cyl(u,9.9,v,3.5,0.35,WD_WOOD,16);K.cyl(u,10.2,v,3.9,4.2,AZ_THATCH,16,0.12);K.sol(u,v,6.2,6.2,14);
      for(const y of [3.5,6.6])K.b(u,y,v+3.17,0.55,1.3,0.1,0x2a2218);K.lamp(u-s*2.0,4.6,v+2.7,0.3);
      // the gates: a leaf each side, planks and iron straps, shut
      const m=s*4.4;K.b(m,0,v,8.7,6.2,0.35,WD_WOOD);for(let p=-4;p<=4;p+=0.6)K.b(m+p,0,v+0.19,0.06,6.2,0.04,0x5a3a20);for(const y of [0.9,3.0,5.1])K.b(m,y,v+0.2,8.5,0.24,0.06,0x2b2d33);K.sol(m,v,8.7,0.4,6.2);}
    K.b(0,7.3,v,21,1.0,1.1,WD_LOG);K.b(0,7.1,v+0.7,18.4,3.2,0.2,WD_SIGN);
    signText(k.G,'WILDWOOD',0,S.Y+8.45,v+0.82,0.32,WD_LIT,'+z');signText(k.G,'SAFARI PARK',0,S.Y+7.5,v+0.82,0.14,0xf4e6c0,'+z');
    // the turnstiles: four rails along the way through, a post with its arms in each lane; the hut
    for(let i=0;i<4;i++){const u=WD_TS[0]+i*1.8;K.b(u,0,v,0.1,1.0,4,0x8a8e94);K.sol(u,v,0.14,4,1.05);}
    for(let i=0;i<3;i++){const u=WD_TS[0]+0.9+i*1.8-0.6;K.cyl(u,0,v,0.12,0.95,0x8a8e94,8);for(const a of [0,2.1,4.2])K.k.P.tube(u,S.Y+0.95,v,u+Math.cos(a)*0.62,S.Y+0.95-0.25,v+Math.sin(a)*0.62,0.03,0.03,0xc8ccd0,5);}
    K.b(24.5,-0.3,v+3,4,3.3,4,WD_WOOD);K.rf(24.5,3.0,v+3,4.8,1.3,4.8,AZ_THATCH,true,AZ_THATCH);K.sol(24.5,v+3,4,4,4.3);
    K.b(22.48,1.1,v+3.4,0.06,1.0,2,0xcfe6f0,k.GL);K.person(21.9,v+4.6,-1,0,'stand',WD_STAFF);K.who(21.9,v+4.6,'wdgate');});
  nav.n('g0',0,-50);nav.n('g1',18.7,-78);nav.n('g2',18.7,-95);nav.chain('p1','g0','g1','g2');nav.link('lb','g0');
  nav.SP.push({kind:'park',u:18.7,v:-108,via:'g2',pre:[],many:true,hide:true,T:[150,500]});
  for(const [u,v] of [[-5,-73],[5,-73],[0,-69]])nav.SP.push({kind:'look',u,v,via:'g0',pre:[],fu:0,fv:-1,T:[10,30]});}
// what the visitors feel like doing: the park is open 09:00-18:00; outside those hours everyone goes back to their car
WD_PARK.wts=(h,wet)=>{if(h<9||h>=18)return {car:10};
  return wet?{car:1.5,park:0.8,tix:1,cafe:2,chair:2.5,shop:2,stroll:0.2}:{car:0.6,park:3,tix:1.5,cafe:1,chair:h>12&&h<14.5?2.5:1,picnic:h>12&&h<14.5?2.5:1,shop:1.2,look:1.5,stroll:0.6};};
wdPlan(WD_PARK);

/* your day ticket: bought at the ticket desk (js/v2things.js), good until midnight */
const WD={day:null,box:null};
const wdToday=()=>Math.floor(trClock()/1440);
const wdTicket=()=>WD.day===wdToday();
const wdBuyTicket=()=>{WD.day=wdToday();};
// the turnstiles while they're shut to you: from the park's side they always let you out
function wildGateBoxes(x,z){const S=WD_PARK;if(Math.abs(x-S.x)>130||Math.abs(z-S.z)>130||wdTicket())return [];const [u,v]=azL(S,x,z);if(v<WD_GV||Math.abs(u-18.7)>12||v>WD_GV+12)return [];
  if(!WD.box){const [bx,bz]=azW(S,(WD_TS[0]+WD_TS[1])/2,WD_GV);WD.box=oBoxMake(bx,bz,S.h,(WD_TS[1]-WD_TS[0])/2,0.25,S.Y+1.1,S.Y-0.5);}return [WD.box];}
function wildGateHint(){const p=player;if(p.car||p.cart||p.heli||p.boat)return null;const S=WD_PARK,[u,v]=azL(S,p.x,p.z);if(Math.abs(u-18.7)>3.5||v<WD_GV-1||v>WD_GV+3.5)return null;
  return wdTicket()?'Your day ticket opens the turnstiles. Enjoy the park!':'Ticket holders only: buy a day ticket at the Wildwood Lodge';}
/* inside the park: the stockade on to the sea either side, the paddocks (WD_PADS: world rectangles, each its own
   fence; a water hole in some), the walking path (WD_PATHS) from the turnstiles east through the middle with a branch
   to a lookout deck at each paddock (WD_DECKS: raised, railings, benches, a board about its animals). Drawn by the
   tiles (wildDraw from v2Chunk); trees keep off the paths, fences and decks (wildClear); the water holes are dips in
   the ground (wdLevel in v2H) */
const WD_PADS=[
  {id:'savanna',name:'The Savanna',x0:17050,z0:-2600,x1:17800,z1:-1840,fence:'rail',pond:{x:17440,z:-1925,r:16},herd:[['giraffe',6],['zebra',12],['antelope',14]]},
  {id:'elephants',name:'Elephant Valley',x0:17900,z0:-2600,x1:18500,z1:-1840,fence:'log',pond:{x:18180,z:-1930,r:18},herd:[['elephant',5],['calf',2]]},
  {id:'lions',name:'Lion Rock',x0:17150,z0:-1740,x1:17450,z1:-1450,fence:'wire',pond:null,herd:[['lion',1],['lioness',4]]},
  {id:'rhinos',name:'Rhino Plains',x0:17600,z0:-1740,x1:18000,z1:-1350,fence:'pipe',pond:{x:17760,z:-1520,r:9,mud:true},herd:[['rhino',4]]}];
// each water hole's level: just under the lowest natural ground round it, so the water never stands above its bank
for(const P of WD_PADS)if(P.pond){const W=P.pond;let lo=1e9;for(let i=0;i<24;i++){const a=i/24*Math.PI*2;lo=Math.min(lo,v2Hn(W.x+Math.cos(a)*(W.r+3),W.z+Math.sin(a)*(W.r+3)));}W.L=lo-0.15;}
function wdLevel(x,z,h){for(const P of WD_PADS){const W=P.pond;if(!W)continue;const d=Math.hypot(x-W.x,z-W.z);if(d>W.r+9)continue;
  if(d<W.r)return Math.min(h,W.L-1.3*(1-(d/W.r)**2)-0.05);return Math.min(h,W.L-0.05+(d-W.r)*0.4);}return h;}
// the lookout decks (on the path's side of each paddock's fence, f: +1 the paddock is to the deck's +z, -1 to its -z)
const WD_DECKS=[{pad:'savanna',x:17425,f:-1},{pad:'elephants',x:18200,f:-1},{pad:'lions',x:17300,f:1},{pad:'rhinos',x:17800,f:1}].map(D=>{const P=WD_PADS.find(p=>p.id===D.pad),zf=D.f<0?P.z1:P.z0;
  const o={...D,P,x0:D.x-7,x1:D.x+7,z0:D.f<0?zf+0.6:zf-9.6,z1:D.f<0?zf+9.6:zf-0.6};let m=-1e9;for(const [a,b] of [[o.x0,o.z0],[o.x1,o.z0],[o.x0,o.z1],[o.x1,o.z1],[D.x,(o.z0+o.z1)/2]])m=Math.max(m,v2Hn(a,b));o.y=m+0.35;return o;});
const WD_SPINE=-1790;
const WD_PATHS=[[[16971,-1721],[17000,-1735],[17040,-1775],[17080,WD_SPINE],[18650,WD_SPINE]],...WD_DECKS.map(D=>[[D.x,WD_SPINE],[D.x,D.f<0?D.z1:D.z0]]),[[16975,-1724],[16989,-1756],[16992,-1766]]];  // (the last: to Safari Station)
/* the safari track (js/v2safari.js's trucks): a loop of dirt from Safari Station, just inside the main gates, north
   through The Savanna, Elephant Valley, south over the path into Rhino Plains and through Lion Rock, back to the
   station; a smooth curve through WD_TRACK_CP, sampled every ~1.5 m (WD_TRACK, [x, z]); a gate wherever it crosses a
   paddock's fence (WD_TGATES: its middle, the way the fence runs, the paddock: the fence leaves a gap, js/v2safari.js
   slides its leaf open for a truck); the station's platform (WD_STATION) on its west side */
const WD_TRACK_CP=[[17000,-1760],[17000,-1800],[17000,-1840],[17006,-1900],[17028,-1945],[17120,-1985],[17300,-1992],[17440,-1972],[17600,-2030],[17730,-2008],[17850,-2005],
  [17960,-2025],[18070,-2065],[18230,-2045],[18262,-1975],[18200,-1890],[18060,-1872],[17975,-1866],[17950,-1800],[17950,-1730],[17925,-1650],[17880,-1535],[17790,-1490],
  [17680,-1445],[17540,-1465],[17420,-1490],[17330,-1540],[17220,-1600],[17110,-1630],[17045,-1680],[17008,-1725]];
const WD_TRACK=(()=>{const C=WD_TRACK_CP,n=C.length,out=[];
  for(let i=0;i<n;i++){const p0=C[(i-1+n)%n],p1=C[i],p2=C[(i+1)%n],p3=C[(i+2)%n],m=Math.max(1,Math.round(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/1.5));
    for(let j=0;j<m;j++){const t=j/m,t2=t*t,t3=t2*t,f=(a,b,c,d)=>0.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);}}
  return out;})();
const wdIn=(P,x,z)=>x>P.x0&&x<P.x1&&z>P.z0&&z<P.z1;
const WD_TGATES=[];
for(const P of WD_PADS)for(let i=0;i<WD_TRACK.length;i++){const a=WD_TRACK[i],b=WD_TRACK[(i+1)%WD_TRACK.length];if(wdIn(P,...a)===wdIn(P,...b))continue;
  const m=[(a[0]+b[0])/2,(a[1]+b[1])/2],dx=Math.min(Math.abs(m[0]-P.x0),Math.abs(m[0]-P.x1)),dz=Math.min(Math.abs(m[1]-P.z0),Math.abs(m[1]-P.z1));
  WD_TGATES.push(dx<dz?{P,ax:'z',x:Math.abs(m[0]-P.x0)<Math.abs(m[0]-P.x1)?P.x0:P.x1,z:m[1]}:{P,ax:'x',x:m[0],z:Math.abs(m[1]-P.z0)<Math.abs(m[1]-P.z1)?P.z0:P.z1});}
const WD_GW=3.3;  // (a gate's half width)
const wdGapAt=(P,x,z)=>WD_TGATES.some(G=>G.P===P&&Math.abs(x-G.x)+Math.abs(z-G.z)<WD_GW+0.2);
const WD_STATION={x0:16992.4,x1:16997.3,z0:-1832,z1:-1768};
// the stockade on from the arrival's back corners to the sea, north and south
const WD_STOCK=(()=>{const x=WD_PARK.x-WD_GV,out=[];for(const [z0,dz] of [[WD_PARK.z-WD_PARK.W/2,-1],[WD_PARK.z+WD_PARK.W/2,1]]){const L=[];for(let z=z0;v2Dist(x,z)>1;z+=dz*0.4)L.push([x,z]);out.push(L);}return out;})();
// what's drawn by which tile: path steps of 2 m, fence posts (each with the next one along its run), stockade logs
const WD_T=new Map(),wdT=(x,z)=>{const k=Math.floor(x/CH)+','+Math.floor(z/CH);let T=WD_T.get(k);if(!T)WD_T.set(k,T={path:[],post:[],log:[],deck:[],pond:[],track:[],gate:[],station:[]});return T;};
for(let i=0;i<WD_TRACK.length;i++){const [x0,z0]=WD_TRACK[i],[x1,z1]=WD_TRACK[(i+1)%WD_TRACK.length];wdT((x0+x1)/2,(z0+z1)/2).track.push([x0,z0,x1,z1]);}
for(const G of WD_TGATES)wdT(G.x,G.z).gate.push(G);
{const S=WD_STATION;for(const [a,b] of [[S.x0,S.z0],[S.x1,S.z1]]){const T=wdT(a,b);if(!T.station.includes(S))T.station.push(S);}}
for(const L of WD_PATHS)for(let i=0;i+1<L.length;i++){const [ax,az]=L[i],[bx,bz]=L[i+1],n=Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)/2));
  for(let j=0;j<n;j++){const t0=j/n,t1=(j+1)/n,x0=ax+(bx-ax)*t0,z0=az+(bz-az)*t0,x1=ax+(bx-ax)*t1,z1=az+(bz-az)*t1;wdT((x0+x1)/2,(z0+z1)/2).path.push([x0,z0,x1,z1]);}}
for(const P of WD_PADS){const C=[[P.x0,P.z0],[P.x1,P.z0],[P.x1,P.z1],[P.x0,P.z1]];
  for(let e=0;e<4;e++){const [ax,az]=C[e],[bx,bz]=C[(e+1)%4],n=Math.round(Math.hypot(bx-ax,bz-az)/3);
    for(let j=0;j<n;j++){const x=ax+(bx-ax)*j/n,z=az+(bz-az)*j/n;if(wdGapAt(P,x+(bx-ax)/n/2,z+(bz-az)/n/2))continue;wdT(x,z).post.push({P,x,z,nx:ax+(bx-ax)*(j+1)/n,nz:az+(bz-az)*(j+1)/n});}}
  if(P.pond)wdT(P.pond.x,P.pond.z).pond.push(P.pond);}
for(const L of WD_STOCK)for(let i=0;i<L.length;i++)wdT(L[i][0],L[i][1]).log.push([L[i][0],L[i][1],i]);
for(const D of WD_DECKS){const seen=new Set();for(const [a,b] of [[D.x0,D.z0],[D.x1,D.z0],[D.x0,D.z1],[D.x1,D.z1]]){const k=Math.floor(a/CH)+','+Math.floor(b/CH);if(!seen.has(k)){seen.add(k);wdT(a,b).deck.push(D);}}}
// trees keep off them (m: the tree's own room)
const wdSegD=(x,z,ax,az,bx,bz)=>{const dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-ax-dx*t,z-az-dz*t);};
function wildClear(x,z,m=0){if(x<16900||x>19100||z<-3050||z>-550)return true;
  for(const L of WD_PATHS)for(let i=0;i+1<L.length;i++)if(wdSegD(x,z,...L[i],...L[i+1])<3.5+m)return false;
  for(const P of WD_PADS){const inX=x>P.x0-2-m&&x<P.x1+2+m,inZ=z>P.z0-2-m&&z<P.z1+2+m;if(inX&&inZ&&Math.min(Math.abs(x-P.x0),Math.abs(x-P.x1),Math.abs(z-P.z0),Math.abs(z-P.z1))<2+m)return false;
    if(P.pond&&Math.hypot(x-P.pond.x,z-P.pond.z)<P.pond.r+6+m)return false;}
  for(const D of WD_DECKS)if(x>D.x0-3-m&&x<D.x1+3+m&&z>D.z0-3-m&&z<D.z1+3+m)return false;
  for(let i=0;i<WD_TRACK.length;i+=3){const p=WD_TRACK[i];if(Math.abs(x-p[0])<6+m&&Math.abs(z-p[1])<6+m)return false;}
  {const S=WD_STATION;if(x>S.x0-6-m&&x<S.x1+6+m&&z>S.z0-6-m&&z<S.z1+6+m)return false;}
  if(Math.abs(x-(WD_PARK.x-WD_GV))<2.5+m)return false;return true;}
// a tile's share (from v2Chunk)
const WD_FENCE={rail:{h:1.8,post:WD_LOG,rails:[0.45,0.85,1.25,1.65],rc:WD_WOOD,rr:0.06,pr:0.11},log:{h:2.3,post:0x6a4a2a,rails:[0.7,1.4,2.1],rc:WD_LOG,rr:0.13,pr:0.18},
  wire:{h:3.8,post:0x5a5e64,rails:[0.3,0.7,1.1,1.5,1.9,2.3,2.7,3.1,3.5],rc:0x9aa0a6,rr:0.015,pr:0.07},pipe:{h:1.6,post:0x6a6e74,rails:[0.5,1.0,1.5],rc:0x8a8e94,rr:0.06,pr:0.09}};
const WD_BOARDS=[];
function wildDraw(k,cx,cz){const key=wrapCX(cx)+','+wrapCZ(cz),T=WD_T.get(key);if(!T)return;const X=k.ox+(wrapCX(cx)-cx)*CH,Z=k.oz+(wrapCZ(cz)-cz)*CH,P=k.P;
  // the ground as the 5 m grid draws it: paths lie just on it
  const C=new Map(),cH=(i,j)=>{const q=i+','+j;let h=C.get(q);if(h===undefined)C.set(q,h=v2H(i*5,j*5));return h;},
    gY=(x,z)=>{const i=Math.floor(x/5),j=Math.floor(z/5),fx=x/5-i,fz=z/5-j,h=(a,b)=>cH(i+a,j+b);return fz>fx?h(0,0)+fz*(h(0,1)-h(0,0))+fx*(h(1,1)-h(0,1)):h(0,0)+fx*(h(1,0)-h(0,0))+fz*(h(1,1)-h(1,0));};
  const fq=(q,col)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],n=q[(i+1)%4];a+=p[0]*n[2]-n[0]*p[2];}P.quad(a>0?q.reverse():q,[0,1,0],col);};
  for(const [x0,z0,x1,z1] of T.path){const L=Math.hypot(x1-x0,z1-z0),nx=-(z1-z0)/L,nz=(x1-x0)/L,pt=(x,z,o,dy)=>[x+nx*o-X,gY(x+nx*o,z+nz*o)+0.07+dy,z+nz*o-Z];
    const st=(o0,o1,dy,col)=>fq([pt(x0,z0,o0,dy),pt(x0,z0,o1,dy),pt(x1,z1,o1,dy),pt(x1,z1,o0,dy)],col);
    st(-1.4,1.4,0,0xcbb48a);st(-1.6,-1.4,0.04,WD_WOOD);st(1.4,1.6,0.04,WD_WOOD);}
  // the safari track: dirt, two ruts worn into it (a little above the paths, where they cross)
  for(const [x0,z0,x1,z1] of T.track){const L=Math.hypot(x1-x0,z1-z0),nx=-(z1-z0)/L,nz=(x1-x0)/L,pt=(x,z,o,dy)=>[x+nx*o-X,gY(x+nx*o,z+nz*o)+0.09+dy,z+nz*o-Z];
    const st=(o0,o1,dy,col)=>fq([pt(x0,z0,o0,dy),pt(x0,z0,o1,dy),pt(x1,z1,o1,dy),pt(x1,z1,o0,dy)],col);
    st(-2.4,2.4,0,0xb0915e);st(-1.25,-0.65,0.01,0x8f7447);st(0.65,1.25,0.01,0x8f7447);}
  // the gates' posts (the leaves are js/v2safari.js's)
  for(const G of T.gate){const F=WD_FENCE[G.P.fence];for(const s of [-1,1]){const x=G.x+(G.ax==='x'?s*WD_GW:0),z=G.z+(G.ax==='z'?s*WD_GW:0),y=v2H(x,z);
      P.box(x-X,y-0.4,z-Z,0.36,F.h+0.9,0.36,F.post);P.box(x-X,y+F.h+0.5,z-Z,0.5,0.12,0.5,F.post);k.boxes.push([x-0.2,z-0.2,x+0.2,z+0.2,y+F.h+0.6,y-0.5]);}}
  // Safari Station: a raised platform beside the track, a roof on posts, the name, benches
  // (it slopes gently with the ground: a ramp surface from its north end, z0, to its south end, z1)
  for(const S of T.station){if(Math.floor((S.x0+S.x1)/2/CH)+','+Math.floor((S.z0+S.z1)/2/CH)!==key)continue;
    const gm=z=>Math.max(v2H(S.x0,z),v2H(S.x1,z)),y0=gm(S.z0)+0.45,y1=gm(S.z1)+0.45,yz=z=>y0+(y1-y0)*(z-S.z0)/(S.z1-S.z0),cx=(S.x0+S.x1)/2,cz=(S.z0+S.z1)/2,w=S.x1-S.x0,d=S.z1-S.z0;
    S.y=yz(cz);S.yz=yz;k.raised.push({x0:S.x0,z0:S.z0,x1:S.x1,z1:S.z1,ax:'z',b:S.z0,t:S.z1,n:1e6,y0,y1});
    fq([[S.x0-X,y0,S.z0-Z],[S.x1-X,y0,S.z0-Z],[S.x1-X,y1,S.z1-Z],[S.x0-X,y1,S.z1-Z]],0x9a7048);
    for(const [xa,c] of [[S.x1,0x8d8676],[S.x0,0x8d8676]])P.quad([[xa-X,y0-1.4,S.z0-Z],[xa-X,y1-1.4,S.z1-Z],[xa-X,y1,S.z1-Z],[xa-X,y0,S.z0-Z]],[xa===S.x1?1:-1,0,0],c);
    P.quad([[S.x0-X,y0-1.4,S.z0-Z],[S.x1-X,y0-1.4,S.z0-Z],[S.x1-X,y0,S.z0-Z],[S.x0-X,y0,S.z0-Z]],[0,0,-1],0x8d8676);
    fq([[S.x1-0.3-X,y0+0.01,S.z0-Z],[S.x1-X,y0+0.01,S.z0-Z],[S.x1-X,y1+0.01,S.z1-Z],[S.x1-0.3-X,y1+0.01,S.z1-Z]],0xf2c230);
    {const sy=y1-0.22;P.box(cx-X,sy-0.6,S.z1+0.5-Z,w,0.6,1.0,0x8a6440);k.raised.push({x0:S.x0,z0:S.z1,x1:S.x1,z1:S.z1+1,y:sy});}
    const top=Math.max(y0,y1)+3.2;
    for(let z=S.z0+1;z<=S.z1-1;z+=8){const y=yz(z);P.cyl(S.x0+0.4-X,y,z-Z,0.14,top-y,WD_LOG,6);k.boxes.push([S.x0+0.2,z-0.2,S.x0+0.6,z+0.2,top,y-1]);}
    P.box(cx-0.3-X,top,cz-Z,w+1.4,0.25,d+0.6,0x6a4a2a);P.roof(cx-0.3-X,top+0.25,cz-Z,w+1.8,1.0,d+1.0,AZ_THATCH,false,AZ_THATCH);
    for(let z=S.z0+1;z<S.z1-1;z+=4){const y=yz(z+2);P.box(S.x0+0.3-X,y,z+2-Z,0.12,1.1,4,WD_WOOD);}k.boxes.push([S.x0,S.z0,S.x0+0.45,S.z1,Math.max(y0,y1)+1.1,Math.min(y0,y1)-1]);
    P.box(cx-X,top-0.8,cz-Z,0.12,0.8,8,WD_SIGN);signText(k.G,'SAFARI STATION',cx+0.07-X,top-0.65,cz-Z,0.11,WD_LIT,'+x');signText(k.G,'SAFARI STATION',cx-0.07-X,top-0.65,cz-Z,0.11,WD_LIT,'-x');
    for(const z of [cz-18,cz+18]){const y=yz(z);P.box(S.x0+1.1-X,y+0.42,z-Z,0.45,0.06,2.2,WD_LOG);P.box(S.x0+1.1-X,y,z-Z,0.3,0.42,0.3,WD_WOOD);k.boxes.push([S.x0+0.85,z-1.1,S.x0+1.35,z+1.1,y+0.48,y-1]);seat(k,S.x0+1.1,z-1,S.x0+1.1,z+1,y+0.48,1,0);}
    k.hlamps.push(cx,top-0.2,cz-15,12,0.35,cx,top-0.2,cz+15,12,0.35);k.G.box(cx-X,top-0.1,cz-15-Z,0.3,0.08,0.3,0xffe7b0);k.G.box(cx-X,top-0.1,cz+15-Z,0.3,0.08,0.3,0xffe7b0);}
  // the paddocks' fences: a post, and the rails on to the next one; solid as turned boxes
  for(const q of T.post){const F=WD_FENCE[q.P.fence],ya=v2H(q.x,q.z),yb=v2H(q.nx,q.nz),lx=q.x-X,lz=q.z-Z;
    P.cyl(lx,ya-0.4,lz,F.pr,F.h+0.5,F.post,6);
    for(const y of F.rails)P.tube(lx,ya+y,lz,q.nx-X,yb+y,q.nz-Z,F.rr,F.rr,F.rc,4);
    const h=Math.atan2(q.nx-q.x,q.nz-q.z);k.boxes.push(oBoxMake((q.x+q.nx)/2,(q.z+q.nz)/2,h,0.2,Math.hypot(q.nx-q.x,q.nz-q.z)/2,Math.max(ya,yb)+F.h,Math.min(ya,yb)-0.5));}
  // the stockade's logs (a solid box every ten)
  for(const [x,z,i] of T.log){const y=v2H(x,z),h=4.0+((i*7919)%10)/20;P.cyl(x-X,y-0.6,z-Z,0.2,h+0.6,WD_LOG,6);P.cyl(x-X,y+h,z-Z,0.2,0.55,0x6a4a2a,6,0.03);
    if(i%10===0)k.boxes.push(wdStockBox(x,z,y));}
  // the water holes
  for(const W of T.pond){const n=28,y=W.L-0.25,col=W.mud?0x6a5238:0x3f7f92;for(let i=0;i<n;i++){const a0=i/n*Math.PI*2,a1=(i+1)/n*Math.PI*2,r=W.r+0.6;
      fq([[W.x-X,y,W.z-Z],[W.x+Math.cos(a0)*r-X,y,W.z+Math.sin(a0)*r-Z],[W.x+Math.cos(a1)*r-X,y,W.z+Math.sin(a1)*r-Z],[W.x+Math.cos(a1)*r-X,y,W.z+Math.sin(a1)*r-Z]],col);}}
  // the decks: planks on posts, railings round three sides (open to the path), two benches facing the paddock, a board
  for(const D of T.deck){const y=D.y,cxD=(D.x0+D.x1)/2,czD=(D.z0+D.z1)/2,w=D.x1-D.x0,d=D.z1-D.z0;k.raised.push({x0:D.x0,z0:D.z0,x1:D.x1,z1:D.z1,y});
    if(Math.floor(cxD/CH)+','+Math.floor(czD/CH)!==key)continue;const L=(x,z)=>[x-X,z-Z];
    {const [a,b]=L(cxD,czD);P.box(a,y-0.12,b,w,0.12,d,0x9a7048);for(let q=-w/2+0.3;q<w/2;q+=0.3)P.box(a+q,y,b,0.02,0.005,d,0x7a5432);
      for(const [px,pz] of [[D.x0+0.3,D.z0+0.3],[D.x1-0.3,D.z0+0.3],[D.x0+0.3,D.z1-0.3],[D.x1-0.3,D.z1-0.3],[cxD,D.z0+0.3],[cxD,D.z1-0.3]]){const g=v2H(px,pz),[pa,pb]=L(px,pz);P.cyl(pa,g-0.3,pb,0.12,y-g+0.2,WD_LOG,6);}}
    const zf=D.f<0?D.z0:D.z1,zb=D.f<0?D.z1:D.z0;
    // a half step up from the path in front of its open side
    {const sz0=Math.min(zb,zb-D.f*1.0),sz1=Math.max(zb,zb-D.f*1.0),[a,b]=L(D.x,(sz0+sz1)/2);P.box(a,y-0.9,b,4,0.65,1.0,0x8a6440);k.raised.push({x0:D.x-2,z0:sz0,x1:D.x+2,z1:sz1,y:y-0.25});}
    const rail=(ax,az,bx,bz)=>{const [a,b]=L(ax,az),[c,e]=L(bx,bz),len=Math.hypot(c-a,e-b);
      for(const t of [0,1])P.cyl(a+(c-a)*t,y,b+(e-b)*t,0.07,1.05,WD_LOG,6);for(let t=0.5;t<len-0.2;t+=1.5)P.cyl(a+(c-a)*t/len,y,b+(e-b)*t/len,0.04,1.0,WD_WOOD,5);
      P.tube(a,y+1.05,b,c,y+1.05,e,0.07,0.07,WD_WOOD,5);P.tube(a,y+0.55,b,c,y+0.55,e,0.04,0.04,WD_WOOD,4);
      k.boxes.push(oBoxMake((ax+bx)/2,(az+bz)/2,Math.atan2(bx-ax,bz-az),0.15,len/2,y+1.1,y-1));};
    rail(D.x0+0.1,zf,D.x1-0.1,zf);rail(D.x0+0.1,zf,D.x0+0.1,zb-D.f*0.0);rail(D.x1-0.1,zf,D.x1-0.1,zb);
    for(const bx of [D.x-3,D.x+3]){const bz=zf-D.f*3.2,[a,b]=L(bx,bz);P.box(a,y+0.4,b,2.0,0.06,0.45,WD_LOG);P.box(a,y,b,0.3,0.4,0.3,WD_WOOD);k.boxes.push([bx-1,bz-0.25,bx+1,bz+0.25,y+0.47,y-0.5]);
      seat(k,bx-0.9,bz,bx+0.9,bz,y+0.47,0,-D.f);}
    // binoculars on a post by the rail; the board at the path's end of the deck
    {const [a,b]=L(D.x+5.5,zf-D.f*0.6);P.cyl(a,y,b,0.06,1.2,0x2b2d33,6);P.box(a,y+1.2,b,0.36,0.14,0.2,0x2b2d33);}
    {const bx=D.x-5.6,bz=zb+D.f*1.2,[a,b]=L(bx,bz);for(const s of [-0.7,0.7])P.cyl(a+s,y,b,0.06,1.9,WD_LOG,6);P.box(a,y+1.0,b,1.7,0.9,0.08,WD_SIGN);
      k.G.box(a,y+1.62,b+D.f*0.05,1.3,0.06,0.02,0xffd27a);}}}
// the maps: the paddocks (named once zoomed in), the paths
function wildOnMap(g,ox,oz){g.fillStyle='rgba(196,186,120,.55)';for(const P of WD_PADS)g.fillRect(bmX(P.x0+ox),bmZ(P.z0+oz),bmX(P.x1+ox)-bmX(P.x0+ox),bmZ(P.z1+oz)-bmZ(P.z0+oz));
  g.strokeStyle='#cbb48a';g.lineWidth=Math.max(1,BM.s*3);for(const L of WD_PATHS){g.beginPath();L.forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](bmX(x+ox),bmZ(z+oz)));g.stroke();}
  g.strokeStyle='#a88a5a';g.lineWidth=Math.max(1,BM.s*4);g.beginPath();WD_TRACK.forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](bmX(x+ox),bmZ(z+oz)));g.closePath();g.stroke();
  if(BM.s>0.3)for(const P of WD_PADS)bmLabel(g,P.name,bmX((P.x0+P.x1)/2+ox),bmZ((P.z0+P.z1)/2+oz),11,'700','rgba(20,23,31,.7)');}
function wildOnMini(mg){mg.fillStyle='#c8c08a';for(const P of WD_PADS)mg.fillRect(P.x0,P.z0,P.x1-P.x0,P.z1-P.z0);
  mg.strokeStyle='#a88a5a';mg.lineWidth=4;mg.beginPath();WD_TRACK.forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.closePath();mg.stroke();
  mg.strokeStyle='#d8c8a0';mg.lineWidth=3;for(const L of WD_PATHS){mg.beginPath();L.forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.stroke();}}
// a solid box over ten of the stockade's logs (4 m along it)
function wdStockBox(x,z,y){const s=Math.sign(z-WD_PARK.z);return [x-0.3,Math.min(z,z+s*4),x+0.3,Math.max(z,z+s*4),y+4.4,y-0.6];}
// the board at each deck (read with E: js/v2things.js)
const WD_ABOUT={savanna:'<h3>The Savanna</h3><p><b>Giraffes</b> are the tallest animals on Earth: a grown male can be almost six metres tall. Their legs alone are taller than most people.</p><p><b>Zebras</b> live in herds. No two have the same stripes.</p><p><b>Impala</b> can leap three metres high and ten metres long when they run.</p><p>Watch them all come down to the water hole to drink.</p>',
  elephants:'<h3>Elephant Valley</h3><p><b>African elephants</b> are the largest land animals. An adult eats around 150 kg of plants a day and drinks up to 200 litres of water.</p><p>Our herd is led by the oldest female, the matriarch. The two youngest were born here on the island.</p>',
  lions:'<h3>Lion Rock</h3><p><b>Lions</b> sleep or rest for up to twenty hours a day, so don\'t be disappointed if they don\'t move much!</p><p>Our pride is one male (look for his mane) and four lionesses, who do most of the hunting.</p>',
  rhinos:'<h3>Rhino Plains</h3><p><b>White rhinos</b> are the second largest land animals after elephants. They have two horns and very poor eyesight, but excellent hearing and smell.</p><p>They love to roll in the mud wallow: it keeps them cool and protects their skin from the sun.</p>'};
for(const D of WD_DECKS){const zb=D.f<0?D.z1:D.z0;WD_BOARDS.push({x:D.x-5.6,z:zb+D.f*1.6,y:D.y,title:D.P.name,html:WD_ABOUT[D.pad]});}
// for pocketCity.wildwood(): on the plaza in front of the lodge
const wdSpot=()=>azW(WD_PARK,-20,20);
export {WD_TRACK_CP,WD_TRACK,wdIn,WD_TGATES,WD_GW,wdGapAt,WD_STATION,wildOnMap,wildOnMini,WD_PADS,wdLevel,WD_DECKS,WD_SPINE,WD_PATHS,WD_STOCK,WD_T,wdT,wdSegD,wildClear,WD_FENCE,WD_BOARDS,wildDraw,wdStockBox,WD_ABOUT,WD_WOOD,WD_LOG,WD_STONE,WD_ASPH,WD_PAVE,WD_GRASS,WD_BRONZE,WD_SIGN,WD_LIT,WD_CAFE,WD_SHOP,WD_TICKET,WD_PARK,WD_L,WD_GV,WD_TS,wdElephant,wdKitMore,wdPiece,WD_STAFF,
  wdPlan,wdCarPark,wdRail,wdFences,wdSign,wdPlaza,wdLodge,wdPicnic,wdLogs,wdGate,WD,wdToday,wdTicket,wdBuyTicket,wildGateBoxes,wildGateHint,wdSpot};

/* ---------- world v2: Wildwood Island's safari park ---------- */
import {CAR_COLS,pick} from './util.js';
import {bakePerson} from './cruise.js';
import {trClock} from './trains.js';
import {oBoxMake} from './collision.js';
import {bakeCar,makeCar,pickCarType,placeCar,sceneryCarType} from './cars.js';
import {signText} from './depots.js';
import {player} from './player.js';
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
// for pocketCity.wildwood(): on the plaza in front of the lodge
const wdSpot=()=>azW(WD_PARK,-20,20);
export {WD_WOOD,WD_LOG,WD_STONE,WD_ASPH,WD_PAVE,WD_GRASS,WD_BRONZE,WD_SIGN,WD_LIT,WD_CAFE,WD_SHOP,WD_TICKET,WD_PARK,WD_L,WD_GV,WD_TS,wdElephant,wdKitMore,wdPiece,WD_STAFF,
  wdPlan,wdCarPark,wdRail,wdFences,wdSign,wdPlaza,wdLodge,wdPicnic,wdLogs,wdGate,WD,wdToday,wdTicket,wdBuyTicket,wildGateBoxes,wildGateHint,wdSpot};

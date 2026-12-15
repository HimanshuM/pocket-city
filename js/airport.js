/* ---------- the airport: Pocket City International ---------- */
import * as THREE from 'three';
import {AWN,CAR_COLS,CH,HALF,LOT,NEW_WORLD,SHIRTS,clamp,pick,rng} from './util.js';
import {fence,lamp,posRand,solid,stairsOut,tree} from './world.js';
import {bakePerson} from './cruise.js';
import {pwCover} from './parkway.js';
import {bakeCar,makeCar,pickCarType,placeCar,sceneryCarType} from './cars.js';
import {TST,seat} from './index.js';  // (files loaded later: index.js runs every module in order)
// A fenced area of AIR.w x AIR.h blocks on the northern outskirts, east of the north-south railway (its station on
// row AIR_ROW is "Airport"). No streets inside (like the railway yard: roadOpen, pwCover). It's laid out in its own
// coordinates: u east from its west edge (x = AIR_X + u) and v south from its middle (z = AIR_Z + v).
//  - two parallel runways along u (RWY): 09L/27R to the north, 09R/27L to the south, with threshold stripes,
//    numbers, aiming point and touchdown zone markings, tyre rubber, edge and threshold lights, approach lights,
//    PAPI lights and windsocks
//  - a parallel taxiway on each runway's inner side (TWY_V), connectors at the ends and the middle with holding
//    points, angled high-speed exits, blue edge lights, and a cross taxiway
//  - the central apron between them (APRON), where the terminal's piers and the gates go
//  - landside (u < LAND_U) facing the station, a perimeter fence and a service road inside it
// Each block draws only its own share of the plan (airportBlock), like the yard.
const AIR={x0:10,z0:-24,w:29,h:13},AIR_X=800,AIR_Z=-1400,AIR_ROW=-18;
// The regional airports: Port Amber's (laid out in world coordinates, blocks x 6-11, z 46-63: the template) and copies
// of it elsewhere, each turned r quarter-turns about its middle (the template's landside faces east; r 1: south, 2:
// west, 3: north), in its city's colours (wall, roof, acc: signs and seats). T(x, z): a template point -> world;
// TI the other way; D turns a direction; dh is what to add to a heading (or a rotation.y).
const REG_TC=[720,4400];
const REG_AIR=[
  {id:'PA',city:'Port Amber',x0:6,z0:46,r:0,wall:0xf1e4cf,roof:0xc0623a,acc:0x8a3a2a},
  {id:'KF',city:'Kingsford',x0:-14,z0:-118,r:1,wall:0xdcc79f,roof:0x4f5660,acc:0x6b2f2a},   // north of the city: sandstone, slate
  {id:'LD',city:'Linden',x0:-90,z0:-93,r:1,wall:0xe6efdc,roof:0x6f8a78,acc:0x3f7a5a},       // north of the city: pastel, green-grey
  {id:'BW',city:'Brightwater',x0:99,z0:-87,r:2,wall:0xf4f6f8,roof:0x7f93a6,acc:0x2f6fbf}]; // east of the city, by the sea: white and glass
for(const A of REG_AIR){const odd=A.r&1;A.w=odd?18:6;A.h=odd?6:18;A.name=A.city+' Airport';A.dh=-A.r*Math.PI/2;
  A.cx=(A.x0+A.w/2)*CH;A.cz=(A.z0+A.h/2)*CH;
  A.D=(a,b)=>A.r===0?[a,b]:A.r===1?[-b,a]:A.r===2?[-a,-b]:[b,-a];
  A.DI=(a,b)=>A.r===0?[a,b]:A.r===1?[b,-a]:A.r===2?[-a,-b]:[-b,a];
  A.T=(x,z)=>{const [a,b]=A.D(x-REG_TC[0],z-REG_TC[1]);return [A.cx+a,A.cz+b];};
  A.TI=(x,z)=>{const [a,b]=A.DI(x-A.cx,z-A.cz);return [REG_TC[0]+a,REG_TC[1]+b];};}
const AIR2=REG_AIR[0],REG_BY_ID=Object.fromEntries(REG_AIR.map(A=>[A.id,A]));
const inAir=(A,cx,cz)=>cx>=A.x0&&cx<A.x0+A.w&&cz>=A.z0&&cz<A.z0+A.h;
const airportAt=(cx,cz)=>NEW_WORLD?null:inAir(AIR,cx,cz)?AIR:REG_AIR.find(A=>inAir(A,cx,cz))||null;
const AIR_UE=AIR.w*CH,AIR_VE=AIR.h*CH/2;   // its size: u 0..AIR_UE, v -AIR_VE..AIR_VE
const RWY={u0:280,u1:2180,hw:30,v:[-400,400],names:[['09L','27R'],['09R','27L']]};
const TWY_V=250,TWY_HW=11.5,APRON={u0:320,u1:1500,v:TWY_V-TWY_HW},LAND_U=200,LAND_V=205;
const RWY_MID=1230,RWY_EXITS=[[1350,1],[1700,1],[1100,-1],[800,-1]];  // the middle connector; exits [where they leave the runway, which way]
const CROSS_U=1600;                                                    // the cross taxiway between the two parallels
const AY={grass:0.2,pave:0.26,rub:0.285,paint:0.31};                   // heights: grass, asphalt and concrete, tyre rubber, paint
// see-through glass for the terminal and piers (k.GL: one extra mesh in the airport's blocks)
const airGlassMat=new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,opacity:0.2,depthWrite:false});
// is (x, z) under the terminal's roof, in a pier or a jet bridge? (no rain drawn there)
function airIndoor(x,z){const u=x-AIR_X,v=z-AIR_Z,av=Math.abs(v);return u>200&&u<320&&av<120||u>320&&u<644&&Math.abs(av-90)<(u>620?13:21)||REG_AIR.some(A=>{const [tx,tz]=A.TI(x,z);return tx>884&&tx<934&&tz>4166&&tz<4234;});}
// a regional airport's big buildings (template coordinates), for the skyline
const REG_BIG=[[881,4163,937,4237,9.2],[852,4062,868,4078,6.4],[857,4067,863,4073,24.4]];
// the big buildings as plain boxes [u0, v0, u1, v1, height], for the distant skyline (js/skyline.js)
const AIR_BIG=[[190,-128,326,128,19.6],[320,-98,620,-82,12],[320,82,620,98,12],[620,-104,645,-76,12.3],[620,76,645,104,12.3],[30,-190,130,-62,14],
  [1060,-100,1380,-40,16.6],[1060,40,1180,110,26],[1240,40,1400,110,26],[1525,-30,1565,10,8.7],[1538,-17,1552,-3,53.3],[1544.7,-10.3,1545.3,-9.7,62]];
// painted characters on a 5 x 3 grid (runway numbers, later signs)
const AGLYPH={'.':'000000000000010',0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',5:'111100111001111',
  6:'111100111101111',7:'111001010010010',8:'111101111101111',9:'111101111001111',A:'010101111101101',B:'110101110101110',C:'111100100100111',
  D:'110101101101110',E:'111100110100111',F:'111100110100100',G:'111100101101111',H:'101101111101101',I:'111010010010111',K:'101101110101101',
  L:'100100100100111',M:'101111101101101',N:'110101101101101',O:'111101101101111',P:'111101111100100',R:'110101110101101',S:'111100111001111',
  T:'111010010010010',U:'101101101101111',V:'101101101101010',W:'101101111111101',X:'101101010101101',Y:'101101010010010','-':'000000111000000',
  J:'001001001101111',Q:'111101101111001',Z:'111001010100111'};
// lay out characters: cell(u, v, y) for each filled cell of a 5 x 3 grid; right and up are unit vectors in (u, v, y),
// cw x ch the cell size, gap the space between characters, o the middle of the text
function glyphs(str,o,right,up,cw,ch,gap,cell){const Wd=str.length*3*cw+(str.length-1)*gap;
  for(let i=0;i<str.length;i++){const g=AGLYPH[str[i]];if(!g)continue;for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(g[r*3+c]==='1'){
    const a=-Wd/2+i*(3*cw+gap)+(c+0.5)*cw,b=(2-r)*ch;cell(o[0]+right[0]*a+up[0]*b,o[1]+right[1]*a+up[1]*b,o[2]+right[2]*a+up[2]*b);}}}
// a runway's number for planes heading (dx, dz): its compass bearing in tens of degrees (north is -z)
const rwName=(dx,dz)=>String((Math.round(((Math.atan2(dx,-dz)*180/Math.PI+360)%360)/10)+35)%36+1).padStart(2,'0');
// a flat face seen from above, its corners in any order round it
function flatQuad(G,p,col){const [a,b,c]=p,cr=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);G.quad(cr>0?p:p.slice().reverse(),[0,1,0],col);}

// what the people walking round the terminals (js/airfolk.js) need to know about the baked-in scenery: every seat
// (world position, facing, whether someone's baked into it) and Pocket City's check-in desks (whether a clerk is
// there). Recorded the first time a block of each airport is built (every block runs the whole plan).
const AIR_REG={PC:null,PA:null};
function airportBlock(k){
  const A=airportAt(Math.round(k.ox/CH-0.5),Math.round(k.oz/CH-0.5)),RG=A!==AIR,[OX,OZ]=RG?[0,0]:[AIR_X,AIR_Z];  // (a regional airport is laid out in the template's coordinates, turned by A.T)
  const RK=RG?A.id:'PC',reg=AIR_REG[RK]?null:(AIR_REG[RK]={seats:[],desks:[]});
  const X0=k.ox-HALF,X1=k.ox+HALF,Z0=k.oz-HALF,Z1=k.oz+HALF,mine=(x,z)=>x>=X0&&x<X1&&z>=Z0&&z<Z1;
  const cx=Math.round(k.ox/CH-0.5),cz=Math.round(k.oz/CH-0.5),[c0,c1,c2,c3]=pwCover(cx,cz);
  k.type='airport';k.cover=[c0,c1,c2,c3];
  k.P.box((c0+c1)/2,0,(c2+c3)/2,c1-c0,AY.grass,c3-c2,cx&1?0x78a95b:0x80b062);  // grass, mown in stripes
  const W=RG?A.T:(u,v)=>[OX+u,OZ+v],FD=RG?A.D:(a,b)=>[a,b],rgb=c=>[((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255];
  // the kit, in airport coordinates, cut to this block. wbox: the world box between two corners
  const wbox=(u0,v0,u1,v1)=>{const [x0,z0]=W(u0,v0),[x1,z1]=W(u1,v1);return [Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1)];};
  // rect: a flat box from (u0,v0) to (u1,v1), y0 up to y1
  const rect=(u0,v0,u1,v1,y0,y1,col,g='P',wall)=>{const [p,q,s,t]=wbox(u0,v0,u1,v1),a=Math.max(p,X0),b=Math.min(s,X1),c=Math.max(q,Z0),d=Math.min(t,Z1);
    if(b-a<0.01||d-c<0.01)return null;k[g].box((a+b)/2-k.ox,y0,(c+d)/2-k.oz,b-a,y1-y0,d-c,col,wall);return [a,c,b,d];};
  // pavement you drive on (raised a little above the grass; mc = its minimap colour), and paint on it
  const pave=(u0,v0,u1,v1,col,mc)=>{const q=rect(u0,v0,u1,v1,AY.grass,AY.pave,col);if(!q)return;
    k.raised.push({x0:q[0],z0:q[1],x1:q[2],z1:q[3],y:AY.pave});k.paved.push([mc,[[q[0],q[1]],[q[2],q[1]],[q[2],q[3]],[q[0],q[3]]]]);};
  const paint=(u0,v0,u1,v1,col=0xf2f2ee)=>rect(u0,v0,u1,v1,AY.pave,AY.paint,col);
  // an angled strip whose ends run along u: from v0 to v1, its middle going from u = a0 to a1, half-width hu
  // measured along u (high-speed exits). Drawn in short pieces, each kept by the block its middle is in
  const slant=(v0,v1,a0,a1,hu,y,col,mc)=>{const n=Math.ceil(Math.abs(v1-v0)/8);
    for(let i=0;i<n;i++){const va=v0+(v1-v0)*i/n,vb=v0+(v1-v0)*(i+1)/n,ua=a0+(a1-a0)*i/n,ub=a0+(a1-a0)*(i+1)/n,[mx,mz]=W((ua+ub)/2,(va+vb)/2);if(!mine(mx,mz))continue;
      const p=[W(ua-hu,va),W(ua+hu,va),W(ub+hu,vb),W(ub-hu,vb)];flatQuad(k.P,p.map(([x,z])=>[x-k.ox,y,z-k.oz]),col);if(mc)k.paved.push([mc,p]);}};
  // a light on a short stalk (it glows at night, with a halo)
  const light=(u,v,col,h=0.3,s=0.3,size=1.3)=>{const [x,z]=W(u,v);if(!mine(x,z))return;const lx=x-k.ox,lz=z-k.oz,[r,g,b]=rgb(col);
    k.P.box(lx,AY.grass,lz,0.12,h,0.12,0x3e444c);k.G.box(lx,AY.grass+h,lz,s,s*0.7,s,col);k.glows.push(x,AY.grass+h+s*0.35,z,size,r*0.8,g*0.8,b*0.8);};
  // painted characters, read by someone heading along (fu, fv) (one of them 0), centred at (uc, vc); ph x pw a cell
  const text=(str,uc,vc,fu,fv,ph=3,pw=1.6,gap=1.6)=>glyphs(str,[uc,vc,0],[-fv,fu,0],[fu,fv,0],pw,ph,gap,(u,v)=>{const eu=fu?ph:pw,ev=fu?pw:ph;paint(u-eu/2,v-ev/2,u+eu/2,v+ev/2);});
  // a fence along a straight line (along u or v), cut at the block edges; it's solid
  const fenceLine=(u0,v0,u1,v1)=>{const [x0,z0]=W(u0,v0),[x1,z1]=W(u1,v1),ax=Math.abs(z0-z1)<0.01,a=Math.min(ax?x0:z0,ax?x1:z1),b=Math.max(ax?x0:z0,ax?x1:z1);
    for(let s=Math.floor(a/CH)*CH;s<b;s+=CH){const p=Math.max(a,s),q=Math.min(b,s+CH);if(q-p<0.5)continue;const m=(p+q)/2,x=ax?m:x0,z=ax?z0:m;
      if(mine(x,z))fence(k,x-k.ox,z-k.oz,q-p,ax);}};
  const TW=0x4f5258,TWM='#5d6066',RW=0x45484e,RWM='#4c4f56',CON=0xb3b1aa,YEL=0xf2c443,WHITE=0xf2f2ee;

  /* ---- the buildings ---- */
  const r=rng(55117),GLS=0xcfe6f5,MUL=0x3e444c,ROOF=0xd9d7d1,CONC=0xc9c5bc,PAVE=0xcfc9bf,ROAD=0x4a4d52,UNDER=0xe8e6e0;
  const clipW=(u0,v0,u1,v1)=>{const [p,q,s,t]=wbox(u0,v0,u1,v1),a=Math.max(p,X0),b=Math.min(s,X1),c=Math.max(q,Z0),d=Math.min(t,Z1);return a<b&&c<d?[a,c,b,d]:null;};
  // something solid (top, and a bottom for things up in the air), somewhere to walk at height y, a roof's underside
  const sol=(u0,v0,u1,v1,top,bot=0)=>{const q=clipW(u0,v0,u1,v1);if(q)k.boxes.push([q[0],q[1],q[2],q[3],top,bot]);};
  const flat=(u0,v0,u1,v1,y)=>{const q=clipW(u0,v0,u1,v1);if(q)k.raised.push({x0:q[0],z0:q[1],x1:q[2],z1:q[3],y});};
  // (seen from below but lit as if it faced up, on the mesh that takes no shadows: a down-facing face would be dark)
  const under=(u0,v0,u1,v1,y,col=UNDER)=>{const q=clipW(u0,v0,u1,v1);if(!q)return;const [a,c,b,d]=[q[0]-k.ox,q[1]-k.oz,q[2]-k.ox,q[3]-k.oz];k.I.quad([[a,y,c],[b,y,c],[b,y,d],[a,y,d]],[0,1,0],col);};
  // build the insides of the terminal and the piers on k.I (no shadows fall on it), by pointing k.P at it for a while
  const indoor=f=>{const P0=k.P;k.P=k.I;f();k.P=P0;};
  const walkway=(u0,v0,u1,v1,col=PAVE)=>{if(rect(u0,v0,u1,v1,AY.grass,0.36,col))k.paved.push(['#cfc9bf',[W(u0,v0),W(u1,v0),W(u1,v1),W(u0,v1)].map(([x,z])=>[clamp(x,X0,X1),clamp(z,Z0,Z1)])]);flat(u0,v0,u1,v1,0.36);};
  const road=(u0,v0,u1,v1)=>pave(u0,v0,u1,v1,ROAD,'#3a3d42');
  const at=(u,v,f)=>{const [x,z]=W(u,v);if(mine(x,z))f(x-k.ox,z-k.oz,x,z);};
  // a see-through glass wall (panes on k.GL, mullions every 3 m, a frame): along v at u = c (ax 'v') or along u at
  // v = c, from y0 up to y1; gaps [g0, g1, h] are openings h tall (doors, the piers), with glass above them
  const pane=(ax,c,a0,a1,y0,y1,gaps=[])=>{const R=(p0,p1,t,ya,yb,col,g)=>ax==='v'?rect(c-t,p0,c+t,p1,ya,yb,col,g):rect(p0,c-t,p1,c+t,ya,yb,col,g);
    const S=(p0,p1,ya,yb)=>ax==='v'?sol(c-0.2,p0,c+0.2,p1,yb,ya):sol(p0,c-0.2,p1,c+0.2,yb,ya);
    let a=a0;for(const [g0,g1] of gaps.concat([[a1,a1]])){if(g0-a>0.01){R(a,g0,0.04,y0,y1,GLS,'GL');S(a,g0,y0,y1);}a=g1;}
    for(const [g0,g1,h] of gaps){if(y0+h<y1-0.01){R(g0,g1,0.04,y0+h,y1,GLS,'GL');S(g0,g1,y0+h,y1);}R(g0,g1,0.14,y0+h,y0+h+0.2,MUL);for(const e of [g0,g1])R(e-0.1,e+0.1,0.14,y0,y0+h,MUL);}
    for(let m=a0;m<=a1+0.01;m+=3)if(!gaps.some(([g0,g1])=>m>g0-0.2&&m<g1+0.2))R(m-0.07,m+0.07,0.1,y0,y1,MUL);
    R(a0,a1,0.12,y0,y0+0.12,MUL);R(a0,a1,0.12,y1-0.25,y1,MUL);};
  // people baked into the scenery (js/cruise.js: bakePerson), each with its own random numbers so every block agrees;
  // chance: how likely they're there
  let pid=0;const man=(u,v,y,f0,f1,pose,crew=false,chance=1)=>{const rr=rng(9001+pid++);if(rr()>chance)return false;const [fx,fz]=FD(f0,f1);
    at(u,v,(lx,lz)=>{bakePerson(k.P,lx,y,lz,fx,fz,pose,rr,crew);if(!crew&&pose==='stand'&&rr()<0.5)k.P.box(lx-fz*0.55,y,lz+fx*0.55,0.45,0.7,0.3,pick([0x2b2d33,0x3f6fd9,0xc0392b,0x5a6068,0x8a5a3a],rr));});return true;};  // (a suitcase)
  // a row of n seats along u from u0, at v, facing (0, fz), on the floor at y; some taken
  const seatRow=(u0,n,v,y,fz,busy=0.3,col=0x2f5fbf)=>{rect(u0,v-0.3,u0+n,v+0.3,y+0.1,y+0.45,col);rect(u0,v-fz*0.3-0.06,u0+n,v-fz*0.3+0.06,y+0.45,y+1,col);
    rect(u0+0.2,v-0.1,u0+n-0.2,v+0.1,y,y+0.1,MUL);sol(u0,v-0.35,u0+n,v+0.35,y+1,y);
    for(let i=0;i<n;i++){const t=man(u0+i+0.5,v,y,0,fz,'sit',false,busy),[x,z]=W(u0+i+0.5,v);if(reg)reg.seats.push({x,z,y,fz,tx:u0+i+0.5,tz:v,taken:t});
      if(!t)at(u0+i+0.5,v,()=>{const [ax,az]=W(u0+i+0.45,v),[bx,bz]=W(u0+i+0.55,v),[dx,dz]=RG?A.D(0,fz):[0,fz];seat(k,ax,az,bx,bz,y+0.45,dx,dz);});}};  // (a free seat you can sit on: js/seats.js)
  // a ceiling light: a glowing panel that lights the floor below at night (k.hlamps)
  const ceilLight=(u,v,y,reach,str=0.35)=>{rect(u-0.6,v-0.6,u+0.6,v+0.6,y-0.08,y,0xffffff,'G');at(u,v,(lx,lz,x,z)=>k.hlamps.push(x,y-0.3,z,reach,str));};
  // a slope you walk along v (the jet bridges), from y0 at vb to y1 at vt
  const slope=(u0,u1,vb,vt,y0,y1)=>{const q=clipW(u0,Math.min(vb,vt),u1,Math.max(vb,vt));if(q)k.raised.push({x0:q[0],z0:q[1],x1:q[2],z1:q[3],ax:'z',b:OZ+vb,t:OZ+vt,y0,y1,n:40});};
  // a lit sign on a wall facing (nu, nv): characters cw x chh a cell, on a dark panel (bg), centred at (u, v, y)
  const sign=(str,u,v,y,nu,nv,cw,chh,col=0xfff6ea,bg=0x24272d)=>{const L=str.length*4*cw+cw,ru=nv,pu=u+nu*0.2,pv=v+nv*0.2;
    if(bg!==null){if(ru)rect(pu-L/2,pv-0.15,pu+L/2,pv+0.15,y-3.4*chh,y+3.4*chh,bg);else rect(pu-0.15,pv-L/2,pu+0.15,pv+L/2,y-3.4*chh,y+3.4*chh,bg);}
    glyphs(str,[u+nu*0.42,v+nv*0.42,y],[ru,-nu,0],[0,0,1],cw,chh,cw,(a,b,yy)=>{const e=cw*0.45,t=chh*0.45;
      if(ru)rect(a-e,b-0.06,a+e,b+0.06,yy-t,yy+t,col,'G');else rect(a-0.06,b-e,a+0.06,b+e,yy-t,yy+t,col,'G');});};
  // a car baked into the scenery (car parks): body and cabin, along u or v
  // a parked car (scenery: bakeCar in js/cars.js), drawn by the block its middle is in; alongU: lengthwise along u
  const bakedCar=(u,v,y,alongU,col)=>at(u,v,(lx,lz)=>bakeCar(k.P,sceneryCarType(posRand(u,v,5)),col,lx,y+0.2,lz,(alongU?Math.PI/2:0)+(posRand(u,v,6)<0.5?0:Math.PI)+(RG?A.dh:0)));
  // a floodlight mast for the apron (it lights the ground around it at night)
  const mast=(u,v)=>at(u,v,(lx,lz,x,z)=>{k.P.box(lx,AY.pave,lz,0.7,24,0.7,0x8a9098);k.P.box(lx,24,lz,3.4,1.2,1.4,MUL);k.G.box(lx,23.75,lz,3,0.25,1.1,0xffffff);
    k.hlamps.push(x,23.5,z,48,0.45);k.glows.push(x,23.7,z,4,0.7,0.65,0.5);solid(k,lx,lz,0.35,0.35,25);});

  // a flight of stairs climbing along u (ax 'x') or v ('z') from b to t, across c0..c1 (turned to suit the world)
  const stairsT=(ax,c0,c1,b,t,y0,y1,col)=>{const c=(c0+c1)/2,E=(a,w)=>ax==='z'?W(w,a):W(a,w),P0=E(b,c),P1=E(t,c),C0=E(b,c0),C1=E(b,c1);
    if(!mine((P0[0]+P1[0])/2,(P0[1]+P1[1])/2))return;
    if(Math.abs(P1[0]-P0[0])>Math.abs(P1[1]-P0[1]))stairsOut(k,'x',C0[1]-k.oz,C1[1]-k.oz,P0[0]-k.ox,P1[0]-k.ox,y0,y1,col);
    else stairsOut(k,'z',C0[0]-k.ox,C1[0]-k.ox,P0[1]-k.oz,P1[1]-k.oz,y0,y1,col);};

  if(A===AIR){
  /* the runways */
  for(let ri=0;ri<2;ri++){const V=RWY.v[ri],{u0,u1}=RWY,out=ri?1:-1;  // out: away from the middle of the airport
    pave(u0,V-RWY.hw,u1,V+RWY.hw,RW,RWM);
    for(const s of [-1,1])paint(u0,V+s*22-0.45,u1,V+s*22+0.45);                      // edge lines
    for(let u=u0+110;u<u1-130;u+=50)paint(u,V-0.45,u+30,V+0.45);                       // the dashed centre line
    for(let u=u0;u<=u1+0.1;u+=60)for(const s of [-1,1])light(u,V+s*24,0xfff1d0);      // edge lights
    for(const [dir,T] of [[1,u0],[-1,u1]]){const at=d=>T+dir*d,name=RWY.names[ri][dir>0?0:1];
      paint(at(0.5),V-22,at(1.7),V+22);                                                // the threshold bar
      for(let i=0;i<6;i++)for(const s of [-1,1]){const vv=V+s*(3+i*3.5);paint(at(6),vv-0.9,at(36),vv+0.9);}  // threshold stripes
      text(name.slice(2),at(55),V,dir,0);text(name.slice(0,2),at(82),V,dir,0);              // the letter nearer the threshold, then the number
      for(const s of [-1,1])paint(at(300),V+s*5,at(345),V+s*11);                       // the aiming point
      for(const [d,n] of [[150,3],[450,2],[600,2],[750,1],[900,1]])for(const s of [-1,1])for(let i=0;i<n;i++){const vv=V+s*(5.5+i*3);paint(at(d),vv-0.9,at(d+22.5),vv+0.9);}  // touchdown zone
      rect(at(180),V-7,at(760),V+7,AY.pave,AY.rub,0x36383d);                          // tyre rubber where planes touch down
      for(let v=V-22;v<=V+22.1;v+=4)light(at(-2),v,0x40ff70);                           // threshold lights (green)
      const reach=dir>0?240:100;                                                        // approach lights, on posts (room for 100 m at the east end)
      for(let d=30;d<=reach;d+=30){for(let v=-2;v<=2;v++)light(at(-d),V+v,0xfff6e0,1.2,0.34,1.6);if(d===150)for(let v=-15;v<=15;v+=1.5)if(Math.abs(v)>2)light(at(-d),V+v,0xfff6e0,1.2,0.34,1.6);}
      // PAPI: four lights left of the runway at the aiming point (two white, two red when you're on the glide path)
      for(let i=0;i<4;i++){const [x,z]=W(at(300),V-dir*(36+i*3.5));if(mine(x,z)){k.P.box(x-k.ox,AY.grass,z-k.oz,1.6,0.5,1,0xd8d2c4);
        const c=i<2?0xff4030:0xffffff,[r,g,b]=rgb(c);k.G.box(x-k.ox,AY.grass+0.5,z-k.oz,1.2,0.35,0.7,c);k.glows.push(x,AY.grass+0.7,z,1.8,r,g,b);}}
      // a windsock beside the touchdown zone (the wind blows from the west, along +u)
      {const [x,z]=W(at(250),V+out*70);if(mine(x,z)){const lx=x-k.ox,lz=z-k.oz;k.P.box(lx,AY.grass,lz,1.2,0.3,1.2,0xd8d2c4);k.P.box(lx,0.5,lz,0.16,6,0.16,0xd8d2c4);
        for(let i=0;i<5;i++){const s=1.1-i*0.15;k.P.box(lx+0.7+i*0.75,5.7-s/2-i*0.12,lz,0.75,s,s,i&1?0xffffff:0xff6a1f);}}}}
    // glide slope antennas beside the touchdown zone, on the inner side
    for(const T of [u0+300,u1-300]){const [x,z]=W(T,V-out*60);if(mine(x,z)){const lx=x-k.ox,lz=z-k.oz;
      k.P.box(lx,AY.grass,lz,0.5,12,0.5,0xe8e4dc);for(let y=1;y<12;y+=2.4)k.P.box(lx,AY.grass+y,lz,0.55,1.2,0.55,0xd8362f);k.P.box(lx+3,AY.grass,lz,2.4,2.2,2.4,0xd8d2c4);solid(k,lx,lz,0.3,0.3,12);solid(k,lx+3,lz,1.2,1.2,2.4);}}
  }

  /* the taxiways: a parallel one inside each runway, connectors (at both ends and the middle) with holding points,
     and angled high-speed exits; blue edge lights except where something joins */
  for(const s of [-1,1]){const V=s*TWY_V,R=s*400,re=R-s*RWY.hw,te=V+s*TWY_HW,ie=V-s*TWY_HW;  // runway centre and edge, taxiway's runway-side and inner edges
    pave(RWY.u0,V-TWY_HW,RWY.u1,V+TWY_HW,TW,TWM);paint(RWY.u0+TWY_HW,V-0.25,RWY.u1-TWY_HW,V+0.25,YEL);
    const gapsOut=[],gapsIn=[[APRON.u0-2,APRON.u1+2],[CROSS_U-TWY_HW-2,CROSS_U+TWY_HW+2]];
    for(const uc of [RWY.u0+TWY_HW,RWY_MID,RWY.u1-TWY_HW]){gapsOut.push([uc-TWY_HW-2,uc+TWY_HW+2]);
      pave(uc-TWY_HW,te,uc+TWY_HW,re,TW,TWM);paint(uc-0.25,V,uc+0.25,re,YEL);
      for(let v=te+s*15;s>0?v<re-5:v>re+5;v+=s*25)for(const e of [-1,1])light(uc+e*(TWY_HW+1),v,0x3f7fff,0.25,0.26,1);
      const h=R-s*90;  // the holding point: two solid lines on the taxiway side, two dashed on the runway side
      for(const o of [-1.8,-0.6])paint(uc-TWY_HW,h+s*o-0.15,uc+TWY_HW,h+s*o+0.15,YEL);
      for(const o of [0.6,1.8])for(let u=uc-TWY_HW;u<uc+TWY_HW-0.5;u+=2)paint(u,h+s*o-0.15,u+1,h+s*o+0.15,YEL);
      {const [x,z]=W(uc+TWY_HW+4,h);if(mine(x,z)){const lx=x-k.ox,lz=z-k.oz;  // the red runway sign
        for(const d of [-1.2,1.2])k.P.box(lx+d,AY.grass,lz,0.12,0.7,0.12,0x3e444c);k.P.box(lx,0.9,lz,3.4,1.1,0.4,0xc0392b);k.G.box(lx,1.05,lz,2.6,0.8,0.42,0xffffff);solid(k,lx,lz,1.7,0.2,2);}}}
    for(const [a,dir] of RWY_EXITS){const d=dir*Math.abs(re-te)/Math.tan(Math.PI/6),hu=TWY_HW/Math.sin(Math.PI/6);  // leaving at 30 degrees
      slant(re,te,a,a+d,hu,AY.pave,TW,TWM);slant(re,te,a,a+d,0.5,AY.paint,YEL);gapsOut.push([a+d-hu-2,a+d+hu+2]);}
    const edgeLights=(v,gaps)=>{for(let u=RWY.u0+5;u<=RWY.u1-5;u+=30)if(!gaps.some(([g0,g1])=>u>g0&&u<g1))light(u,v,0x3f7fff,0.25,0.26,1);};
    edgeLights(te+s,gapsOut);edgeLights(ie-s,gapsIn);
  }
  pave(CROSS_U-TWY_HW,-APRON.v,CROSS_U+TWY_HW,APRON.v,TW,TWM);paint(CROSS_U-0.25,-TWY_V,CROSS_U+0.25,TWY_V,YEL);
  for(let v=-APRON.v+20;v<APRON.v-10;v+=30)for(const e of [-1,1])light(CROSS_U+e*(TWY_HW+1),v,0x3f7fff,0.25,0.26,1);

  /* the central apron: concrete slabs (with their joints), taxilanes along it and a yellow line round its edge */
  pave(APRON.u0,-APRON.v,APRON.u1,APRON.v,CON,'#a9a7a0');
  for(let u=APRON.u0+20;u<APRON.u1;u+=20)rect(u-0.06,-APRON.v,u+0.06,APRON.v,AY.pave,AY.pave+0.012,0x9c9a93);
  for(let v=-APRON.v+20;v<APRON.v;v+=20)rect(APRON.u0,v-0.06,APRON.u1,v+0.06,AY.pave,AY.pave+0.012,0x9c9a93);
  for(const v of [0,-172,172])paint(APRON.u0+10,v-0.25,APRON.u1,v+0.25,YEL);
  for(const v of [-APRON.v+0.6,APRON.v-0.6])paint(APRON.u0,v-0.15,APRON.u1,v+0.15,YEL);

  /* the perimeter: a fence just inside the kerb (landside is open to the street for now), a service road inside it,
     and street lamps outside */
  const FV=AIR_VE-8.5,FU=AIR_UE-8.5;
  fenceLine(8.5,-FV,FU,-FV);fenceLine(8.5,FV,FU,FV);fenceLine(FU,-FV,FU,FV);
  for(const s of [-1,1]){fenceLine(8.5,s>0?LAND_V:-FV,8.5,s>0?FV:-LAND_V);fenceLine(8.5,s*LAND_V,LAND_U,s*LAND_V);fenceLine(LAND_U,s>0?120:-LAND_V,LAND_U,s>0?LAND_V:-120);}
  const SR=0x55585e,SV=FV-6;
  pave(15,-SV-3.5,AIR_UE-15,-SV+3.5,SR,TWM);pave(15,SV-3.5,AIR_UE-15,SV+3.5,SR,TWM);pave(AIR_UE-18.5,-SV+3.5,AIR_UE-11.5,SV-3.5,SR,TWM);
  for(const s of [-1,1])pave(15,s>0?LAND_V+4:-SV+3.5,22,s>0?SV-3.5:-LAND_V-4,SR,TWM);
  for(const sx of [-1,1])for(const sz of [-1,1]){  // corners on the outer edge only
    const edge=(sx<0&&cx===AIR.x0)||(sx>0&&cx===AIR.x0+AIR.w-1)||(sz<0&&cz===AIR.z0)||(sz>0&&cz===AIR.z0+AIR.h-1);
    if(edge&&!(cx===AIR.x0&&sx<0&&Math.abs(k.oz+sz*(LOT-1.2)-OZ)<LAND_V))lamp(k,sx*(LOT-1.2),sz*(LOT-1.2));}

  /* the terminal: a glass hall under one big roof, a canopy over the kerb, its name in lights. Two floors: the
     check-in hall (full height) and baggage reclaim at the back on the ground, and above the back half (L1) security
     and the departure lounge, which opens into the piers */
  const T0=LAND_U,T1=APRON.u0,TV=120,TH=18,L1=5.6,DOORS=[-60,-20,20,60];
  const PU1=620,PHW=8,PH=11,GATES=[365,425,485,545];
  indoor(()=>{
  pave(T0,-TV,T1,TV,0xdedad2,'#d8d2c4');
  pane('v',T0,-TV,TV,AY.pave,TH,DOORS.map(v=>[v-4,v+4,3.2]));for(const s of [-1,1])pane('u',s*TV,T0,T1,AY.pave,TH);
  pane('v',T1,-TV,TV,AY.pave,L1-0.4);pane('v',T1,-TV,TV,L1,TH,[[-PHW-90+0.5,PHW-90-0.5,PH-L1],[90-PHW+0.5,90+PHW-0.5,PH-L1]]);rect(T1-0.25,-TV,T1+0.25,TV,L1-0.4,L1,MUL);
  rect(T0-10,-TV-8,T1+6,TV+8,TH,TH+1.6,ROOF);under(T0-10,-TV-8,T1+6,TV+8,TH);sol(T0-10,-TV-8,T1+6,TV+8,TH+1.6,TH);
  for(const u of [228,260,292])rect(u-3,-TV+4,u+3,TV-4,TH+1.6,TH+1.75,0xa9c8dc);           // skylights
  for(let i=0;i<8;i++){const u=215+r()*90,v=(r()-0.5)*200;rect(u-3,v-2,u+3,v+2,TH+1.6,TH+3,0xa9adb3);}  // machinery on the roof
  rect(150,-TV-8,T0-10,TV+8,9,9.6,ROOF);under(150,-TV-8,T0-10,TV+8,9);                         // the canopy over the kerb
  for(let v=-TV;v<=TV;v+=24){rect(177.6,v-0.4,178.4,v+0.4,0.36,9,MUL);sol(177.6,v-0.4,178.4,v+0.4,9);}
  for(let u=156;u<T0-10;u+=10)for(let v=-TV;v<=TV;v+=12){rect(u-0.5,v-0.5,u+0.5,v+0.5,8.9,9,0xffffff,'G');at(u,v,(lx,lz,x,z)=>k.hlamps.push(x,8.6,z,10,0.35));}
  sign('POCKET CITY AIRPORT',T0-0.5,0,14,-1,0,1.1,1.1);
  for(const [v,t] of [[-60,'DEPARTURES'],[60,'ARRIVALS']])sign(t,T0-0.5,v,6.4,-1,0,0.22,0.26,0xfff6ea,0x2f5fbf);

  /* inside, the ground floor: four check-in islands (a belt down the middle, desks and clerks both sides, queues),
     an information desk, a café, a newsagent, trees and benches, the departures board over the grand staircase */
  for(const [iv,lt] of [[-90,'A'],[-55,'B'],[55,'C'],[90,'D']]){
    rect(212,iv-0.6,248,iv+0.6,AY.pave,0.75,0x3e444c);rect(212,iv-0.7,248,iv+0.7,0.75,0.85,0x5a6068);sol(211,iv-2.7,249,iv+2.7,1.1);
    for(const s of [-1,1]){rect(212,iv+s*2.3-0.4,248,iv+s*2.3+0.4,AY.pave,1.1,0xd8d2c4);
      for(let u=213.5;u<248;u+=3){rect(u-0.3,iv+s*2.1-0.05,u+0.3,iv+s*2.1+0.05,1.1,1.5,0x24272d);const t=man(u,iv+s*1.3,AY.pave,0,s,'stand',true,0.7);if(reg)reg.desks.push({iv,s,u,open:t});}
      for(let u=212;u<=248;u+=4)rect(u-0.05,iv+s*6.5-0.05,u+0.05,iv+s*6.5+0.05,AY.pave,1,0x8a9098);rect(212,iv+s*6.5-0.03,248,iv+s*6.5+0.03,0.85,0.95,0x2f5fbf);}  // queue posts and belt
    for(const u of [216,244])rect(u-0.05,iv-0.05,u+0.05,iv+0.05,9,TH,MUL);rect(212,iv-0.25,248,iv+0.25,7.6,9,0x2f5fbf);
    sign(lt,211.6,iv,8.3,-1,0,0.3,0.24,0xffffff,0x2f5fbf);sign('CHECK-IN '+lt,248.4,iv,8.3,1,0,0.2,0.24,0xffffff,0x2f5fbf);}
  rect(232,-3,240,3,AY.pave,1.1,0xd8d2c4);sol(232,-3,240,3,1.1);man(236,1.6,AY.pave,0,-1,'stand',true);man(236,-1.6,AY.pave,0,1,'stand',true);  // information
  rect(235.9,-0.05,236.1,0.05,1.1,4,MUL);sign('INFO',236,0,4.4,-1,0,0.3,0.32,0xffffff,0x3f9f5a);
  {rect(206,103,236,104.2,AY.pave,1.1,0x8a5a3a);sol(206,103,236,104.2,1.1);man(214,102.3,AY.pave,0,-1,'stand',true);man(226,102.3,AY.pave,0,-1,'stand',true);  // the café
   sign('CAFE',221,104.4,3.2,0,-1,0.3,0.35,0xffffff,0x8a5a3a);
   for(const u of [208,216,224,232])for(const v of [110,116]){rect(u-0.6,v-0.6,u+0.6,v+0.6,AY.pave,0.75,0xf4f1ea);sol(u-0.6,v-0.6,u+0.6,v+0.6,0.75);
     for(const e of [-1,1])man(u+e*1.05,v,AY.pave,-e,0,'sit',false,0.6);}}
  {for(const u of [208,214,220,226])rect(u-2,-117,u+2,-116.2,AY.pave,2,0xd8cdb8);for(let u=206;u<228;u+=0.9)for(const y of [0.6,1.2])rect(u,-116.8,u+0.6,-116.5,y,y+0.4,pick(AWN.concat(SHIRTS),r));  // the newsagent
   sol(206,-117,228,-116.2,2);rect(228,-112,232,-108,AY.pave,1.1,0x8a5a3a);sol(228,-112,232,-108,1.1);man(230,-113,AY.pave,0,1,'stand',true);sign('NEWS',217,-115.9,3,0,1,0.3,0.35,0xffffff,0xc0392b);}
  for(const u of [206,218,230,242])for(const s of [-1,1]){rect(u-1.5,s*32-1.5,u+1.5,s*32+1.5,AY.pave,0.7,0xb9b2a5);sol(u-1.5,s*32-1.5,u+1.5,s*32+1.5,0.7);at(u,s*32,(lx,lz)=>tree(k,lx,lz,0.85));}
  for(const u of [210,222,234,246])for(const s of [-1,1]){seatRow(u-2,4,s*40,AY.pave,-s,0.12,0x8a9098);seatRow(u-2,4,s*41.2,AY.pave,s,0.35,0x8a9098);}
  for(let u=208;u<250;u+=10)for(let v=-110;v<=110;v+=20)ceilLight(u,v,13,22,0.4);
  for(const u of [208,248])for(const v of [-60,60])rect(u-0.05,v-0.05,u+0.05,v+0.05,13,TH,MUL);
  // the departures board, hanging over the foot of the stairs (its rows light up later, with real flights)
  rect(249.4,-12,249.8,12,9.2,13.8,0x24272d);sign('DEPARTURES',249.2,0,13.1,-1,0,0.16,0.18,0xffd46b,null);
  for(let i=0;i<7;i++){const y=12.2-i*0.45;for(const [a,b] of [[-11,-6],[-5,3],[4,8],[9,11]])rect(249.25,a,249.4,a+(b-a)*(0.5+0.5*r()),y-0.12,y+0.1,0xfff1d0,'G');}
  // the grand staircase up to security, with a balustrade each side
  at(260,0,()=>stairsOut(k,'x',OZ-10-k.oz,OZ+10-k.oz,OX+250-k.ox,OX+270-k.ox,AY.pave,L1,0xd8d2c4));
  for(const e of [-1,1])for(let i=0;i<5;i++){const ua=250+i*4,y=AY.pave+(L1-AY.pave)*(i+1)/5;rect(ua,e*10.2-0.2,ua+4,e*10.2+0.2,AY.pave,y+1,0xd8d2c4);sol(ua,e*10.2-0.25,ua+4,e*10.2+0.25,y+1.1);}

  /* the upper floor (L1) over the back half: the edge over the hall has a glass balustrade, open where the stairs come up */
  rect(270,-TV,T1,TV,L1-0.4,L1,0xd8d2c4);under(270,-TV,T1,TV,L1-0.4,0xe8e6e0);flat(270,-TV,T1,TV,L1);sol(270,-TV,T1,TV,L1,L1-0.4);
  for(const [a,b] of [[-TV,-10],[10,TV]]){rect(270.15,a,270.25,b,L1,L1+1.1,GLS,'GL');rect(270.1,a,270.3,b,L1+1.1,L1+1.2,0x8a9098);sol(270,a,270.4,b,L1+1.2,L1);}
  for(let u=276;u<T1;u+=12)for(let v=-110;v<=110;v+=20)ceilLight(u,v,L1-0.4,9,0.3);
  // under it, baggage reclaim: three carousels with bags going round
  for(const c of [-70,0,70]){rect(282,c-3,310,c+3,AY.pave,0.5,0x8a9098);rect(282.3,c-2.7,309.7,c+2.7,0.5,0.6,0x2b2d33);rect(284,c-1,308,c+1,0.6,1.4,0xb8bec6);sol(282,c-3,310,c+3,0.9);
    for(let u=283;u<309;u+=1.6)if(r()<0.4)for(const e of [-1,1])rect(u,c+e*2.1-0.3,u+0.9,c+e*2.1+0.3,0.6,1.05,pick([0x2b2d33,0x3f6fd9,0xc0392b,0x5a6068,0x8a5a3a,0xe8b830],r));
  }
  for(const s of [-1,1]){rect(T1-0.35,s*40-1.2,T1-0.2,s*40+1.2,AY.pave,2.6,0x3e444c);rect(T1-0.4,s*40-1.4,T1-0.15,s*40+1.4,2.6,2.8,MUL);sign('ARRIVALS',T1-0.45,s*40,3.4,-1,0,0.16,0.2,0xffffff,0x3f9f5a);}  // where arriving passengers come in
  sign('BAGGAGE RECLAIM',269.6,40,4.2,-1,0,0.2,0.22,0xffffff,0x2f5fbf);sign('BAGGAGE RECLAIM',269.6,-40,4.2,-1,0,0.2,0.22,0xffffff,0x2f5fbf);
  // security: six lanes (an x-ray belt, a walk-through arch and staff); a glass screen across the rest of the floor
  {const LANES=[-30,-18,-6,6,18,30],SU=289;pane('v',SU,-TV,TV,L1,L1+2.6,LANES.map(c=>[c-0.4,c+1.4,2.3]));
   for(const c of LANES){rect(279,c-1.7,299,c-0.5,L1,L1+0.85,0x8a9098);rect(286,c-1.8,292,c-0.4,L1+0.85,L1+2.1,0xd8d2c4);rect(285.9,c-1.6,286,c-0.6,L1+0.85,L1+2,0x24272d);sol(279,c-1.7,299,c-0.5,L1+2.1,L1);
     for(let u=280;u<285;u+=1.2)if(r()<0.6)rect(u,c-1.5,u+0.9,c-0.7,L1+0.85,L1+0.95,0x5a6068);  // trays
     rect(SU-0.3,c-0.45,SU+0.3,c+1.45,L1+2.3,L1+2.5,0x3fbf6a,'G');man(SU+1.4,c+1.6,L1,-1,0,'stand',true);man(282,c-2.3,L1,0,1,'stand',true);}
   for(const [a,b] of [[-28.5,-22],[-16.5,-10],[-4.5,2],[7.5,14],[19.5,26]])rect(279,a+0.5,299,a+1.5,L1,L1+1,0xb8bec6);
   sign('SECURITY',278.5,0,L1+3.6,-1,0,0.22,0.26,0xffffff,0x2f5fbf);sign('DEPARTURES',271,-40,L1+3.2,-1,0,0.2,0.24,0xffffff,0x2f5fbf);}
  // the departure lounge (airside): duty free, a café, seats, the way to the gates
  {for(const v of [-72,-60,-48,-36])rect(302,v-0.6,314,v+0.6,L1,L1+1.6,0xd8cdb8);for(const v of [-72,-60,-48,-36]){sol(302,v-0.6,314,v+0.6,L1+1.6,L1);for(let u=302.2;u<313.8;u+=0.7)for(const y of [0.4,0.9,1.3])rect(u,v-0.65,u+0.5,v+0.65,L1+y,L1+y+0.3,pick(AWN.concat(SHIRTS),r));}
   rect(304,-28,312,-26.8,L1,L1+1.1,0x8a5a3a);sol(304,-28,312,-26.8,L1+1.1,L1);man(308,-26.2,L1,0,-1,'stand',true);sign('DUTY FREE',307,-79.4,L1+3.2,0,1,0.25,0.3,0xffffff,0x8a3a6a);
   rect(302,30,314,31.2,L1,L1+1.1,0x8a5a3a);sol(302,30,314,31.2,L1+1.1,L1);man(306,29.4,L1,0,1,'stand',true);man(310,29.4,L1,0,1,'stand',true);sign('CAFE',308,29.3,L1+3,0,-1,0.3,0.35,0xffffff,0x8a5a3a);
   for(const u of [302,308,314])for(const v of [40,48,56,64]){rect(u-0.6,v-0.6,u+0.6,v+0.6,L1,L1+0.75,0xf4f1ea);sol(u-0.6,v-0.6,u+0.6,v+0.6,L1+0.75,L1);for(const e of [-1,1])man(u+e*1.05,v,L1,-e,0,'sit',false,0.55);}
   for(const v of [-118,-112,-106,100,106,112])seatRow(298,18,v,L1,v<0?1:-1,0.35);
   for(const v of [-10,-4,4,10])seatRow(304,12,v,L1,v<0?1:-1,0.15,0x8a9098);
   rect(300,-8,300.4,8,L1+3.2,L1+6.6,0x24272d);sign('GATES',299.8,0,L1+6,-1,0,0.18,0.2,0xffd46b,null);
   for(const [v,t] of [[-90,'GATES A1-A8'],[90,'GATES B1-B8']])sign(t,318.6,v,L1+6.2,-1,0,0.25,0.3,0xffffff,0x2f5fbf);
   for(let u=300;u<T1;u+=12)for(let v=-110;v<=110;v+=20)ceilLight(u,v,14,18,0.4);}
  });

  /* landside: the road in from the street, a drop-off kerb in front of the terminal, the road back out, a covered
     walkway from the station, a multi-storey car park and a surface car park */
  walkway(175,-125,T0,125);
  road(6,-46,150,-34);road(6,34,150,46);road(150,-125,175,125);
  for(let u=10;u<146;u+=8){paint(u,-40.1,u+4,-39.9);paint(u,39.9,u+4,40.1);}                    // lane lines
  for(const uu of [158.3,166.7])for(let v=-121;v<121;v+=8)if(Math.abs(v+2)>6)paint(uu-0.1,v,uu+0.1,v+4);
  for(let u=150.6;u<174.5;u+=1.2)paint(u,-3,u+0.6,3);                                           // a zebra crossing to the doors
  walkway(6,-2.5,150,2.5);rect(6,-3.2,150,3.2,4.2,4.5,ROOF);under(6,-3.2,150,3.2,4.2);
  for(let u=12;u<150;u+=12){for(const s of [-1,1]){rect(u-0.15,s*2.8-0.15,u+0.15,s*2.8+0.15,0.36,4.2,MUL);sol(u-0.15,s*2.8-0.15,u+0.15,s*2.8+0.15,4.2);}
    rect(u-0.4,-0.4,u+0.4,0.4,4.1,4.2,0xffffff,'G');at(u,0,(lx,lz,x,z)=>k.hlamps.push(x,4,z,8,0.35));}
  for(let u=22;u<146;u+=16)for(const s of [-1,1])at(u,s*18,(lx,lz)=>tree(k,lx,lz,0.9));
  if(mine(OX+10,OZ))for(let x=-45.4;x<-34.6;x+=1.2)k.P.box(x+0.3,0,0,0.6,0.02,6,0xf2f2ee);     // and over the street, to the station
  rect(21,-55,23,-53,AY.grass,9,0x2f3e5a);sol(21,-55,23,-53,9);sign('AIRPORT',20.8,-54,6.5,-1,0,0.3,0.35,0xffffff,0x2f3e5a);
  // the multi-storey car park: four decks and a roof, cars on every level (part of the scenery), lit at night
  {const P0=30,P1=130,Q0=-190,Q1=-62;road(70,-62,82,-46);rect(P0,Q0,P1,Q1,AY.grass,AY.pave,CONC);
   for(let i=0;i<=4;i++){const y=i*3.2+0.2;
     if(i){rect(P0,Q0,P1,Q1,y-0.4,y,CONC);under(P0,Q0,P1,Q1,y-0.4,0xb9b4aa);
       rect(P0,Q0,P1,Q0+0.3,y,y+1.1,0xd8d2c4);rect(P0,Q1-0.3,P1,Q1,y,y+1.1,0xd8d2c4);rect(P0,Q0,P0+0.3,Q1,y,y+1.1,0xd8d2c4);rect(P1-0.3,Q0,P1,Q1,y,y+1.1,0xd8d2c4);
       for(const q of [Q0+16,Q0+46,Q0+76,Q0+106])rect(P0+5,q-0.2,P1-5,q+0.2,y-0.5,y-0.4,0xffffff,'G');}
     for(const q of [Q0+4,Q0+28,Q0+34,Q0+58,Q0+64,Q0+88,Q0+94,Q0+118,Q0+124])for(let u=P0+3;u<P1-2;u+=2.8){const c=pick(CAR_COLS,r);if(r()<(i<4?0.55:0.3))bakedCar(u,q,y,false,c);}}
   for(let u=P0+0.3;u<P1;u+=16.6)for(let v=Q0+0.3;v<Q1;v+=16)rect(u-0.3,v-0.3,u+0.3,v+0.3,0.2,12.6,CONC);
   sol(P0,Q0,P1,Q1,13.9);sign('P',80,Q1+0.3,10.6,0,1,0.6,0.7,0xffffff,0x2f5fbf);}
  // the surface car park: rows of bays, mostly parked-up cars, a few you can drive away, lamps
  {pave(20,62,140,196,ROAD,'#45484e');road(70,46,82,62);
   for(const q of [66.5,78.5,83.5,95.5,100.5,112.5,117.5,129.5,134.5,146.5,151.5,163.5,168.5,180.5,185.5]){
     for(let u=24;u<=136.1;u+=2.8)paint(u-0.06,q-2.5,u+0.06,q+2.5);
     for(let u=25.4;u<136;u+=2.8){const c=pick(CAR_COLS,r),ty=pickCarType(r),x=r();
       if(x<0.012)at(u,q,(lx,lz,wx,wz)=>{const car=makeCar(c,ty);placeCar(car,wx,wz,Math.round(q)%2?0:Math.PI);k.cars.push(car);});
       else if(x<0.5){bakedCar(u,q,AY.pave-0.2,false,c);sol(u-0.9,q-2.15,u+0.9,q+2.15,1.6);}}}
   for(let u=40;u<140;u+=40)for(const v of [90,140,175])at(u,v,(lx,lz)=>lamp(k,lx,lz));}

  /* the piers: corridors out from the departure lounge on the upper floor (the ground floor is the baggage hall,
     closed), glass walls, a round end; along each side four gates, each with seats, a desk and its agent, and a
     door into its jet bridge, which slopes down to the cab where a plane's front door will be. Outside each gate:
     the stand for its plane (lead-in line, stop bar, number) and some baggage carts */
  const BL=9.5,BY=3.5;  // a jet bridge's length, and its floor at the plane's door
  indoor(()=>{for(const [s,L] of [[-1,'A'],[1,'B']]){const pv=s*90;
    for(const e of [-1,1]){const c=pv+e*PHW;rect(T1,c-0.2,PU1,c+0.2,AY.pave,L1-0.4,0xb8bec6);rect(T1,c-0.25,PU1,c+0.25,L1-0.4,L1,MUL);sol(T1,c-0.2,PU1,c+0.2,L1);
      pane('u',c,T1,PU1,L1,PH,GATES.map(g=>[g-e*5-1.4,g-e*5+1.4,2.7]));}
    for(const e of [-1,1]){const c=pv+e*13,a=e<0?pv-13:pv+PHW,b=e<0?pv-PHW:pv+13;
      rect(PU1,c-0.2,PU1+24,c+0.2,AY.pave,L1,0xb8bec6);pane('u',c,PU1,PU1+24,L1,PH);rect(PU1-0.2,a,PU1+0.2,b,AY.pave,L1,0xb8bec6);pane('v',PU1,a,b,L1,PH);}
    rect(PU1+23.8,pv-13,PU1+24.2,pv+13,AY.pave,L1,0xb8bec6);pane('v',PU1+24,pv-13,pv+13,L1,PH);
    // the floor of the upper level (the level below is solid), the roof and its underside, lights, a carpet down the middle
    rect(T1,pv-PHW,PU1,pv+PHW,L1-0.4,L1,CONC);flat(T1,pv-PHW,PU1,pv+PHW,L1);sol(T1,pv-PHW,PU1,pv+PHW,L1-0.4);
    rect(PU1,pv-13,PU1+24,pv+13,L1-0.4,L1,CONC);flat(PU1,pv-13,PU1+24,pv+13,L1);sol(PU1,pv-13,PU1+24,pv+13,L1-0.4);
    rect(T1,pv-2,PU1+18,pv+2,L1,L1+0.02,0x5a6a85);
    rect(T1,pv-PHW-1.5,PU1,pv+PHW+1.5,PH,PH+1,ROOF);under(T1,pv-PHW-1.5,PU1,pv+PHW+1.5,PH);sol(T1,pv-PHW-1.5,PU1,pv+PHW+1.5,PH+1,PH);
    rect(PU1,pv-14.5,PU1+25.5,pv+14.5,PH,PH+1.3,ROOF);under(PU1,pv-14.5,PU1+25.5,pv+14.5,PH);sol(PU1,pv-14.5,PU1+25.5,pv+14.5,PH+1.3,PH);
    for(let u=T1+6;u<PU1+24;u+=12)ceilLight(u,pv,PH,12,0.35);
    for(const e of [-1,1])for(let u=PU1+3;u<PU1+22;u+=3.2)seatRow(u,2,pv+e*9,L1,-e,0.3);  // the round end: seats and a coffee stand
    rect(PU1+20,pv-3,PU1+22,pv+3,L1,L1+1.1,0x8a5a3a);sol(PU1+20,pv-3,PU1+22,pv+3,L1+1.1,L1);man(PU1+22.8,pv,L1,-1,0,'stand',true);
    sign(s<0?'GATES A1-A8':'GATES B1-B8',T1+3,pv+s*(PHW+0.5),8.6,0,s,0.22,0.26,0xfff6ea,0x2f5fbf);
    {const w=pv-s*(PHW-0.3);rect(328.8,w-0.12,331.2,w+0.12,L1,L1+2.6,0x3e444c);rect(328.6,w-0.15,331.4,w+0.15,L1+2.6,L1+2.8,MUL);sign('ARRIVALS',330,w+s*0.05,L1+3.4,0,s,0.16,0.2,0xffffff,0x3f9f5a);}  // (down to baggage reclaim)
    GATES.forEach((g,i)=>{for(const outer of [1,0]){const d=outer?s:-s,fv=pv+d*PHW,tv=outer?s*172:0,num=L+(outer?i+1:i+5),stop=fv+d*11;
      paint(g-0.2,Math.min(stop,tv),g+0.2,Math.max(stop,tv),YEL);paint(g-3,stop-0.2,g+3,stop+0.2,YEL);
      text(num,g-9,fv+d*22,0,-d,1.8,1,1);
      if(!i)paint(g-30.15,Math.min(fv,fv+d*48),g-29.85,Math.max(fv,fv+d*48),0xd8362f);paint(g+29.85,Math.min(fv,fv+d*48),g+30.15,Math.max(fv,fv+d*48),0xd8362f);
      // inside: two rows of seats facing the window, the gate desk by the door, the gate number over it
      const bu=g-d*5;
      for(const [a,n] of [[g-24,bu-g-3+24],[bu+3,g+24-bu-3]])if(n>=2){seatRow(a,Math.floor(n),fv-d*2.6,L1,d,0.35);seatRow(a,Math.floor(n),fv-d*4.4,L1,-d,0.25);}
      const du=bu+d*3.6;rect(du-1.2,fv-d*1.4-0.45,du+1.2,fv-d*1.4+0.45,L1,L1+1.1,0xd8d2c4);sol(du-1.2,fv-d*1.4-0.5,du+1.2,fv-d*1.4+0.5,L1+1.1,L1);man(du,fv-d*0.55,L1,0,-d,'stand',true,0.8);
      sign(num,bu,fv-d*0.35,L1+3.6,0,-d,0.22,0.26,0xfff6ea,0x2f5fbf);sign(num,bu,fv+d*0.35,8.7,0,d,0.22,0.26,0xfff6ea,0x2f5fbf);
      // the jet bridge, on the plane's left (where its front door is): a tunnel with windows, sloping down to the cab
      for(let j=0;j<5;j++){const va=fv+d*BL*j/5,vb=fv+d*BL*(j+1)/5,y=L1+(BY-L1)*(j+0.5)/5,lo=Math.min(va,vb),hi=Math.max(va,vb);
        rect(bu-1.5,lo,bu+1.5,hi,y-0.35,y,0x8a9098);under(bu-1.5,lo,bu+1.5,hi,y-0.35,0x5a6068);
        for(const e of [-1,1]){const w=bu+e*1.5;rect(w-0.08,lo,w+0.08,hi,y,y+1,0xc4c8ce);rect(w-0.03,lo,w+0.03,hi,y+1,y+2,GLS,'GL');rect(w-0.08,lo,w+0.08,hi,y+2,y+2.7,0xc4c8ce);sol(w-0.1,lo,w+0.1,hi,y+2.7,y-0.3);}
        rect(bu-1.6,lo,bu+1.6,hi,y+2.7,y+3,0xc4c8ce);under(bu-1.5,lo,bu+1.5,hi,y+2.7,0xd8d2c4);sol(bu-1.6,lo,bu+1.6,hi,y+3,y+2.7);}
      slope(bu-1.4,bu+1.4,fv,fv+d*BL,L1,BY);
      // the cab: it turns toward the plane; its door (shut until a plane is here)
      const cn=fv+d*BL,cf=fv+d*(BL+3),c0=Math.min(cn,cf),c1=Math.max(cn,cf),ua=g-d*2.3,ub=g-d*6.6,ca=Math.min(ua,ub),cb=Math.max(ua,ub);
      rect(ca,c0,cb,c1,BY-0.35,BY,0x8a9098);under(ca,c0,cb,c1,BY-0.35,0x5a6068);flat(ca,c0,cb,c1,BY);
      rect(ca,cf-0.1,cb,cf+0.1,BY,BY+2.7,0xc4c8ce);sol(ca,cf-0.15,cb,cf+0.15,BY+2.7,BY-0.3);
      for(const [a,b] of [[ca,bu-1.5],[bu+1.5,cb]])if(b-a>0.1){rect(a,cn-0.1,b,cn+0.1,BY,BY+2.7,0xc4c8ce);sol(a,cn-0.15,b,cn+0.15,BY+2.7,BY-0.3);}
      rect(ub-0.1,c0,ub+0.1,c1,BY,BY+2.7,0xc4c8ce);sol(ub-0.15,c0,ub+0.15,c1,BY+2.7,BY-0.3);
      rect(ua-0.12,c0,ua+0.12,c1,BY,BY+2.7,0x3e444c);rect(ua-0.16,c0+0.6,ua+0.16,c1-0.6,BY+0.1,BY+2.2,0x5a6068);sol(ua-0.15,c0,ua+0.15,c1,BY+2.7,BY-0.3);
      rect(ca-0.1,c0-0.1,cb+0.1,c1+0.1,BY+2.7,BY+3,0xc4c8ce);under(ca,c0,cb,c1,BY+2.7,0xd8d2c4);sol(ca,c0,cb,c1,BY+3,BY+2.7);
      at(bu,fv+d*(BL+1.5),(lx,lz,x,z)=>k.hlamps.push(x,BY+2.4,z,5,0.3));
      const lv=fv+d*8.5;for(const e of [-1,1])rect(bu+e*1-0.2,lv-0.2,bu+e*1+0.2,lv+0.2,AY.pave,BY-0.4,MUL);rect(bu-1.5,lv-0.8,bu+1.5,lv+0.8,AY.pave,0.9,0x2b2d33);sol(bu-1.5,lv-0.8,bu+1.5,lv+0.8,0.9);
      // baggage carts and their tug, waiting beside the stand
      const eq=r()<0.75,n=2+(r()*3|0),cc=pick([0x5a6068,0x3f6fd9,0xd8d2c4],r);
      if(eq){const eu=g+d*12;for(let j=0;j<=n;j++){const cv=fv+d*(6+j*3.2);
        if(j===0){rect(eu-0.9,cv-1.2,eu+0.9,cv+1.2,AY.pave,1.3,0xe8b830);rect(eu-0.8,cv-0.3,eu+0.8,cv+0.9,1.3,2.1,0x2b3440);}
        else{rect(eu-0.75,cv-1.3,eu+0.75,cv+1.3,AY.pave+0.3,AY.pave+0.45,0x3e444c);rect(eu-0.7,cv-1.2,eu+0.7,cv+1.2,AY.pave+0.45,1.9,cc);}}
        sol(eu-0.9,Math.min(fv+d*4.8,fv+d*(7.2+n*3.2)),eu+0.9,Math.max(fv+d*4.8,fv+d*(7.2+n*3.2)),2.1);}}});
  }});
  // remote stands, east of the piers (planes park out here and passengers go by bus)
  for(const s of [-1,1])[700,760,820,880,940].forEach((g,i)=>{const tv=s*172,stop=s*45;
    paint(g-0.2,Math.min(stop,tv),g+0.2,Math.max(stop,tv),YEL);paint(g-3,stop-0.2,g+3,stop+0.2,YEL);text('R'+(s<0?i+1:i+6),g-9,s*62,0,-s,1.8,1,1);
    if(!i)paint(g-30.15,Math.min(s*40,s*150),g-29.85,Math.max(s*40,s*150),0xd8362f);paint(g+29.85,Math.min(s*40,s*150),g+30.15,Math.max(s*40,s*150),0xd8362f);});
  for(let u=380;u<APRON.u1;u+=120)for(const v of [-226,226])mast(u,v);

  /* cargo (north of the apron's far end) and maintenance hangars (south), each with stands in front */
  rect(1060,-100,1380,-40,AY.pave,16,0xc8ccd2);rect(1059.8,-100.2,1380.2,-39.8,11,12.2,0x2f5fbf);rect(1059,-101,1381,-39,16,16.6,0xa9adb3);sol(1060,-100,1380,-40,16.6);
  for(let u=1080;u<1370;u+=28)rect(u-5,-100.35,u+5,-100,AY.pave,7,0x5a6068);
  sign('CARGO',1220,-101.2,14,0,-1,0.7,0.7,0xffffff,0x2f5fbf);
  for(let u=1072;u<1370;u+=3.4)if(r()<0.5)rect(u-0.8,-104.4,u+0.8,-102.8,AY.pave,AY.pave+1.6,pick([0xb8bec6,0xa9adb3,0xc8ccd2],r));
  [1110,1190,1270,1350].forEach((g,i)=>{paint(g-0.2,-172,g+0.2,-111,YEL);paint(g-3,-111.2,g+3,-110.8,YEL);text('C'+(i+1),g-9,-150,0,1,1.8,1,1);});
  for(const [u0,u1,n] of [[1060,1180,1],[1240,1400,2]]){
    rect(u0,40,u1,110,AY.pave,22,0xd8dbe0);rect(u0,42,u1,108,22,24.5,0xc8ccd2);rect(u0,50,u1,100,24.5,26,0xb8bec6);sol(u0,40,u1,110,26);
    rect(u0+4,110,u1-4,110.4,AY.pave,18,0x8a9098);for(let u=u0+14;u<u1-4;u+=10)rect(u-0.15,110.2,u+0.15,110.55,AY.pave,18,0x5a6068);
    sign('HANGAR '+n,(u0+u1)/2,110.2,20.5,0,1,0.6,0.6,0xffffff,0x2f5fbf);
    paint((u0+u1)/2-0.2,121,(u0+u1)/2+0.2,172,YEL);paint((u0+u1)/2-3,120.8,(u0+u1)/2+3,121.2,YEL);text('H'+n,(u0+u1)/2-9,150,0,-1,1.8,1,1);}

  /* the control tower and the fire station, on the grass between the apron and the cross taxiway */
  {const tu=1545,tv=-10,cab=48;
   rect(1525,-30,1565,10,AY.grass,8.2,0xd8d2c4,'P','ribbon');rect(1524.7,-30.3,1565.3,10.3,8.2,8.7,0xa9adb3);sol(1525,-30,1565,10,8.7);
   rect(tu-3.5,tv-3.5,tu+3.5,tv+3.5,8.7,cab-2,0xe8e4dc);rect(tu-3.6,tv-0.6,tu+3.6,tv+0.6,10,cab-3,0x9fb8cc,'G');sol(tu-3.5,tv-3.5,tu+3.5,tv+3.5,cab+5.3);
   rect(tu-6,tv-6,tu+6,tv+6,cab-2,cab,0xd8d2c4);under(tu-6,tv-6,tu+6,tv+6,cab-2,0xb8b2a8);
   rect(tu-6.5,tv-6.5,tu+6.5,tv+6.5,cab,cab+4.5,0x8fc7e0,'G');for(const a of [-6.5,0,6.5])for(const b of [-6.5,6.5]){rect(tu+a-0.2,tv+b-0.2,tu+a+0.2,tv+b+0.2,cab,cab+4.5,MUL);rect(tu+b-0.2,tv+a-0.2,tu+b+0.2,tv+a+0.2,cab,cab+4.5,MUL);}
   rect(tu-7.5,tv-7.5,tu+7.5,tv+7.5,cab+4.5,cab+5.3,0xd8d2c4);under(tu-7.5,tv-7.5,tu+7.5,tv+7.5,cab+4.5,0xb8b2a8);
   rect(tu-0.2,tv-0.2,tu+0.2,tv+0.2,cab+5.3,cab+14,MUL);rect(tu-2.6,tv-0.3,tu+2.6,tv+0.3,cab+7,cab+7.8,0xe8e4dc);
   rect(tu-0.3,tv-0.3,tu+0.3,tv+0.3,cab+14,cab+14.5,0xff3030,'G');at(tu,tv,(lx,lz,x,z)=>k.glows.push(x,cab+14.3,z,3,1,0.15,0.1));
   sign('TOWER',1525-0.5,-10,5.6,-1,0,0.3,0.35);}
  {rect(1525,25,1570,55,AY.grass,8,0xf1ece2);rect(1524.7,24.7,1570.3,55.3,8,8.8,0xc0392b);sol(1525,25,1570,55,8.8);pave(1570,25,CROSS_U-TWY_HW,55,CON,'#a9a7a0');
   for(const v of [29,36.5,44,51.5]){rect(1570,v-3,1570.25,v+3,AY.grass,5.2,0xc0392b);for(let y=1;y<5;y+=0.8)rect(1570.2,v-3,1570.3,v+3,y,y+0.08,0x8a2a20);}
   sign('FIRE',1570,40,6.7,1,0,0.3,0.35,0xffffff,0xc0392b);
   for(const v of [32.75,47.75])rect(1574,v-1.3,1584,v+1.3,AY.pave,3.4,0xd8362f);sol(1574,31.4,1584,49.1,3.4);}

  /* the fuel farm, fenced, east of the cross taxiway */
  for(const [a,b,c,d] of [[1680,-205,1860,-205],[1680,-75,1860,-75],[1680,-205,1680,-75],[1860,-205,1860,-75]])fenceLine(a,b,c,d);
  for(const [c,d] of [[1725,-170],[1815,-170],[1725,-110],[1815,-110]]){
    rect(c-11,d-5,c+11,d+5,AY.grass,14,0xf1f1ee);rect(c-5,d-11,c+5,d+11,AY.grass,14,0xf1f1ee);rect(c-9,d-9,c+9,d+9,AY.grass,14,0xf1f1ee);
    rect(c-8,d-8,c+8,d+8,14,14.8,0xb8bec6);rect(c-11.1,d-1,c+11.1,d+1,6,7,0x2f5fbf);sol(c-11,d-11,c+11,d+11,14.8);}
  }else{
  /* a regional airport (in the template's coordinates, Port Amber's): one runway along z (18/36: planes land heading
     south, in over the sea, and take off heading south too), a parallel taxiway, a small apron with two stands where
     you walk out to the plane and up its airstairs, a terminal under a gable roof, a little control tower, two car
     parks; in the city's colours (Port Amber: plaster and terracotta) */
  const RX=600,RZ0=3720,RZ1=5080,TXX=700,ST=TST,PLS=A.wall,TERRA=A.roof,ACC=A.acc;
  pave(RX-30,RZ0,RX+30,RZ1,RW,RWM);
  for(const s of [-1,1])paint(RX+s*22-0.45,RZ0,RX+s*22+0.45,RZ1);
  for(let z=RZ0+110;z<RZ1-130;z+=50)paint(RX-0.45,z,RX+0.45,z+30);
  for(let z=RZ0;z<=RZ1+0.1;z+=60)for(const s of [-1,1])light(RX+s*24,z,0xfff1d0);
  for(const [dir,T,name] of [[1,RZ0,rwName(...A.D(0,1))],[-1,RZ1,rwName(...A.D(0,-1))]]){const at=d=>T+dir*d;
    paint(RX-22,at(0.5),RX+22,at(1.7));
    for(let i=0;i<6;i++)for(const s of [-1,1]){const xx=RX+s*(3+i*3.5);paint(xx-0.9,at(6),xx+0.9,at(36));}
    text(name,RX,at(70),0,dir);for(const s of [-1,1])paint(RX+s*5,at(300),RX+s*11,at(345));
    rect(RX-7,at(180),RX+7,at(700),AY.pave,AY.rub,0x36383d);for(let x=RX-22;x<=RX+22.1;x+=4)light(x,at(-2),0x40ff70);}
  {const x=RX-70,z=RZ0+260;rect(x-0.08,z-0.08,x+0.08,z+0.08,0.5,6.5,0xd8d2c4);  // a windsock
    for(let i=0;i<5;i++){const s=1.1-i*0.15,y=5.7-s/2-i*0.12,zz=z+0.7+i*0.75;rect(x-s/2,zz-0.375,x+s/2,zz+0.375,y,y+s,i&1?0xffffff:0xff6a1f);}}
  // the taxiway beside it, joined to the runway at both ends and at the exit (4780); blue edge lights
  pave(TXX-11.5,3748.5,TXX+11.5,5071.5,TW,TWM);paint(TXX-0.25,3760,TXX+0.25,5060,YEL);
  for(const z of [3760,4780,5060]){pave(RX+30,z-11.5,TXX-11.5,z+11.5,TW,TWM);paint(RX+30,z-0.25,TXX,z+0.25,YEL);}
  for(let z=3790;z<5040;z+=30){if([3760,4780,5060].every(c=>Math.abs(z-c)>16))light(TXX-12.5,z,0x3f7fff,0.25,0.26,1);if(z<4090||z>4310)light(TXX+12.5,z,0x3f7fff,0.25,0.26,1);}
  for(const o of [-1.8,-0.6])paint(660+o-0.15,5048.5,660+o+0.15,5071.5,YEL);for(const o of [0.6,1.8])for(let z=5048.5;z<5071;z+=2)paint(660-o-0.15,z,660-o+0.15,z+1,YEL);  // holding point
  // the apron: four stands nose-in to the terminal (TST in js/flights.js), each with airstairs to the plane's front door
  pave(TXX+11.5,4100,884,4300,CON,'#a9a7a0');
  for(let x=TXX+31.5;x<884;x+=20)rect(x-0.06,4100,x+0.06,4300,AY.pave,AY.pave+0.012,0x9c9a93);
  ST.forEach((zc,i)=>{paint(TXX+12,zc-0.2,874,zc+0.2,YEL);paint(873.8,zc-3,874.2,zc+3,YEL);text(String(i+1),830,zc+9,1,0,1.8,1,1);
    const s0=872.2,s1=873.8,zb=zc-9.6,zt=zc-3.4;
    stairsT('z',s0,s1,zb,zt,AY.pave,3.5,0xd8dbe0);
    rect(s0,zt,s1,zc-2.2,3.1,3.5,0xd8dbe0);flat(s0,zt,s1,zc-2.2,3.5);under(s0,zt,s1,zc-2.2,3.1,0x8a9098);
    for(const x of [s0-0.08,s1+0.08]){for(let j=0;j<6;j++){const za=zb+(zt-zb)*j/6,zz=zb+(zt-zb)*(j+1)/6,yy=AY.pave+(3.5-AY.pave)*(j+1)/6;
        rect(x-0.04,za,x+0.04,zz,yy+0.85,yy+0.95,0xe8b830);rect(x-0.04,za,x+0.04,za+0.08,yy-0.3,yy+0.9,0xe8b830);sol(x-0.07,za,x+0.07,zz,yy+1,0);}
      rect(x-0.04,zt,x+0.04,zc-2.2,4.35,4.45,0xe8b830);sol(x-0.07,zt,x+0.07,zc-2.2,4.5,3.4);}
    for(const x of [s0,s1-0.15])rect(x,zt,x+0.15,zt+0.15,AY.pave,3.1,0x8a9098);rect(871.6,zc-3.2,874.4,zc-2.4,AY.pave,1.4,0xe8b830);});
  // the control tower, north of the apron
  {rect(852,4062,868,4078,AY.grass,6,PLS);sol(852,4062,868,4078,6);rect(851.5,4061.5,868.5,4078.5,6,6.4,TERRA);
   rect(857,4067,863,4073,6.4,20,PLS);sol(857,4067,863,4073,24.4);rect(855.5,4065.5,864.5,4074.5,20,20.4,PLS);under(855.5,4065.5,864.5,4074.5,20,0xd8d2c4);
   rect(855.8,4065.8,864.2,4074.2,20.4,23.6,GLS,'GL');for(const [a,b] of [[855.8,4065.8],[864.2,4065.8],[855.8,4074.2],[864.2,4074.2]])rect(a-0.15,b-0.15,a+0.15,b+0.15,20.4,23.6,MUL);
   rect(855,4065,865,4075,23.6,24.4,TERRA);rect(859.8,4069.8,860.2,4070.2,24.4,28,MUL);rect(859.7,4069.7,860.3,4070.3,28,28.4,0xff3030,'G');at(860,4070,(lx,lz,x,z)=>k.glows.push(x,28.2,z,2.5,1,0.15,0.1));}
  // the terminal: one hall under a terracotta roof, an arcade along its front, doors to the apron. Inside: the
  // ticket desk, security, a little café, and the lounge by the gates
  indoor(()=>{const x0=884,x1=934,z0=4166,z1=4234,H=5;
    pave(x0,z0,x1,z1,0xe6dcc8,'#d8cdb8');
    pane('v',x0,z0,z1,AY.pave,H,[[4181,4187,3],[4217,4223,3]]);pane('v',x1,z0,z1,AY.pave,H,[[4195,4205,3]]);
    for(const z of [z0,z1]){rect(x0,z-0.25,x1,z+0.25,AY.pave,H,PLS);sol(x0,z-0.25,x1,z+0.25,H);}
    rect(x0-3,z0-3,x1+3,z1+3,H,H+0.25,PLS);under(x0-3,z0-3,x1+3,z1+3,H,0xf4efe6);sol(x0-3,z0-3,x1+3,z1+3,H+4.2,H);
    at((x0+x1)/2,(z0+z1)/2,(lx,lz)=>A.r&1?k.P.roof(lx,H+0.25,lz,z1-z0+6.4,4,x1-x0+6.4,TERRA,true,PLS):k.P.roof(lx,H+0.25,lz,x1-x0+6.4,4,z1-z0+6.4,TERRA,false,PLS));
    for(let z=4170;z<=4230;z+=6)if(Math.abs(z-4200)>5){rect(936.7,z-0.3,937.3,z+0.3,AY.pave,H,PLS);sol(936.7,z-0.3,937.3,z+0.3,H);}
    sign(A.name.toUpperCase(),x1+0.35,4200,4.2,1,0,A.name.length>18?0.17:0.2,0.24,0xffffff,ACC);
    rect(914,4170,928,4171.2,AY.pave,1.1,0x8a5a3a);sol(914,4170,928,4171.2,1.1);man(917,4168.6,AY.pave,0,1,'stand',true);man(925,4168.6,AY.pave,0,1,'stand',true);
    sign('TICKETS',921,z0+0.3,3.4,0,1,0.22,0.26,0xffffff,TERRA);seatRow(890,12,4170.6,AY.pave,1,0.3,ACC);
    pane('v',906,z0,z1,AY.pave,2.6,[[4198,4202,2.3],[4214,4218,2.3]]);rect(905.7,4197.6,906.3,4202.4,2.5,2.7,0x3fbf6a,'G');
    rect(907,4194.5,915,4195.8,AY.pave,0.85,0x8a9098);sol(907,4194.5,915,4195.8,0.9);man(907.6,4203,AY.pave,-1,0,'stand',true);man(911,4193.6,AY.pave,0,1,'stand',true);
    sign('SECURITY',906.35,4200,3.6,1,0,0.18,0.2,0xffffff,0x2f5fbf);sign('EXIT',905.65,4216,3.6,-1,0,0.18,0.2,0xffffff,0x3f9f5a);
    for(const [z,f] of [[4176,1],[4228,-1]])seatRow(888,12,z,AY.pave,f,0.4,ACC);
    for(const [z,n] of [[4184,'GATES 1-2'],[4220,'GATES 3-4']])sign(n,x0+0.4,z,3.7,1,0,0.16,0.2,0xffffff,TERRA);
    rect(920,4226,930,4227.2,AY.pave,1.1,0x8a5a3a);sol(920,4226,930,4227.2,1.1);man(925,4228.4,AY.pave,0,-1,'stand',true);sign('CAFE',925,z1-0.3,3.4,0,-1,0.22,0.26,0xffffff,0x8a5a3a);
    for(const x of [916,924])for(const z of [4212,4218]){rect(x-0.6,z-0.6,x+0.6,z+0.6,AY.pave,0.75,0xf4f1ea);sol(x-0.6,z-0.6,x+0.6,z+0.6,0.75);for(const e of [-1,1])man(x+e*1.05,z,AY.pave,-e,0,'sit',false,0.5);}
    for(const [x,z] of [[930,4172],[930,4186],[912,4172]]){rect(x-0.7,z-0.7,x+0.7,z+0.7,AY.pave,0.6,0xb86a4a);sol(x-0.7,z-0.7,x+0.7,z+0.7,0.6);at(x,z,(lx,lz)=>tree(k,lx,lz,0.6));}
    for(const x of [890,902,914,926])for(const z of [4176,4192,4208,4224])ceilLight(x,z,H,10,0.35);});
  // landside: the forecourt along the street, two car parks, the fence round the airfield
  walkway(937.5,4140,954,4260);
  for(const [a,b] of [[4084,4160],[4240,4316]]){pave(900,a,951,b,ROAD,'#45484e');
    for(let z=a+6;z<b-3;z+=12)for(let x=903;x<948;x+=2.8){const c=pick(CAR_COLS,r);if(r()<0.5)bakedCar(x,z,AY.pave-0.2,false,c);}
    at(925,(a+b)/2,(lx,lz)=>lamp(k,lx,lz));}
  for(const z of [4150,4250])for(let x=940;x<954;x+=7)at(x,z,(lx,lz)=>tree(k,lx,lz,0.8));
  const FN=3688.5,FS=5111.5,FW=488.5,FE=951.5;
  fenceLine(FW,FN,FE,FN);fenceLine(FW,FS,FE,FS);fenceLine(FW,FN,FW,FS);fenceLine(FE,FN,FE,4076);fenceLine(FE,4324,FE,FS);
  fenceLine(890,4076,FE,4076);fenceLine(890,4324,FE,4324);fenceLine(890,4076,890,4166);fenceLine(890,4234,890,4324);
  }
}
export {AIR,AIR_X,AIR_Z,AIR_ROW,REG_TC,REG_AIR,AIR2,REG_BY_ID,inAir,airportAt,AIR_UE,AIR_VE,RWY,TWY_V,TWY_HW,APRON,
  LAND_U,LAND_V,RWY_MID,RWY_EXITS,CROSS_U,AY,airGlassMat,airIndoor,REG_BIG,AIR_BIG,AGLYPH,glyphs,rwName,flatQuad,
  AIR_REG,airportBlock};

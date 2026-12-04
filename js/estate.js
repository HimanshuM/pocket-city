/* ---------- Goldcrest Island: mansions for the rich, on wide boulevards ---------- */
// The island south-east of Pocket City (ISLANDS 'gc' in js/worldplan.js), joined to the south coast by a causeway.
// The whole island is one city with estate: true (CITIES), so every land block on it is districtAt 'estate' and built
// here. Its streets are wider: a block's raised lot ends at ±ELOT (30) instead of ±LOT (34), so 20 m of the ground
// plane's asphalt shows; traffic keeps to its lanes 3 m from the middle, and the outer 4 m each side is a parking lane
// (a white line at the old kerb, ±34). pwCover returns the smaller lot, so groundY and the minimap follow it.
// No traffic lights, pavement walkers, bus stops, depots or taxis. Each plot is built in its own frame (eFrame): u
// across it, v toward the street it faces.
const ELOT=30,EWALL=27,EPAVE=0xd9d2c3,ESTONE=0xd8cdb6,ESTONE2=0xc4b79c,ELAWN=0x67a84c,EGRAVEL=0xd7ccb4,EWATER=0x3fb0d8,ECOL=0xf6f3ec;
const LUX_COLS=[0x15171c,0xf4f4f2,0xa9b0b8,0xb3121b,0x1d3557,0x2b4b3a,0xc9a45c,0x5a5f66];
const ESTATE_MIX=['sports','sports','sports','sedan','sedan','hatch'];
function estateAt(cx,cz){const C=cityAt(cx,cz);return !!(C&&C.estate)&&isLand(cx,cz);}
const luxCar=r=>makeCar(pick(LUX_COLS,r),pick(ESTATE_MIX,r));
// a plot's frame: its middle (px, pz) in block coordinates, facing (fx, fz), one of the four ways
function eFrame(k,px,pz,fx,fz){const sx=fz,sz=-fx,A=fx!==0;
  const pt=(u,v)=>[px+u*sx+v*fx,pz+u*sz+v*fz],dm=(su,sv)=>A?[sv,su]:[su,sv];
  return {k,r:k.r,fx,fz,pt,
    box(u,y,v,su,h,sv,col,wall,G=k.P){const [x,z]=pt(u,v),[a,b]=dm(su,sv);G.box(x,y,z,a,h,b,col,wall);},
    sol(u,v,su,sv,h){const [x,z]=pt(u,v),[a,b]=dm(su,sv);solid(k,x,z,a/2,b/2,h);},
    flat(u,v,su,sv,y){const [x,z]=pt(u,v),[a,b]=dm(su,sv);raised(k,x,z,a/2,b/2,y);},
    roof(u,y,v,su,h,sv,col,ridgeU,gcol){const [x,z]=pt(u,v),[a,b]=dm(su,sv);k.P.roof(x,y,z,a,h,b,col,ridgeU?!A:A,gcol);},
    tr(u,v,s){const [x,z]=pt(u,v);tree(k,x,z,s);},
    pm(u,v){const [x,z]=pt(u,v);palm(k,x,z);},
    // a car parked at (u, v), its nose toward (du, dv) in the frame
    car(u,v,du,dv){const [x,z]=pt(u,v),wx=du*sx+dv*fx,wz=du*sz+dv*fz,c=luxCar(k.r);placeCar(c,k.ox+x,k.oz+z,Math.atan2(-wx,-wz));k.cars.push(c);},
    face(){return fx?(fx>0?'+x':'-x'):(fz>0?'+z':'-z');}};}
// a stone garden wall with coping and pillars (solid), along u (at v = at) or along v (at u = at), from a0 to a1,
// leaving gaps [g0, g1]; lanterns on the pillars either side of a gap
function eWall(F,a0,a1,at,alongU,gaps=[],h=1.6){let s=a0;
  const B=(m,y,len,th,hh,col,G)=>alongU?F.box(m,y,at,len,hh,th,col,undefined,G):F.box(at,y,m,th,hh,len,col,undefined,G);
  const pillar=(m,lit)=>{B(m,0.2,0.8,0.8,h+0.4,ESTONE2);B(m,0.6+h,1,1,0.15,ESTONE);if(lit)B(m,0.75+h,0.34,0.34,0.4,0xffe7b0,F.k.G);};
  for(const [g0,g1] of gaps.concat([[a1,a1]]).sort((p,q)=>p[0]-q[0])){const e=Math.min(g0,a1);
    if(e-s>0.6){const m=(s+e)/2,len=e-s,n=Math.max(1,Math.round(len/7));
      B(m,0.2,len,0.5,h,ESTONE);B(m,0.2+h,len,0.7,0.12,ESTONE2);
      if(alongU)F.sol(m,at,len,0.5,h+0.4);else F.sol(at,m,0.5,len,h+0.4);
      for(let i=0;i<=n;i++)pillar(s+len*i/n,(i===0&&s>a0)||(i===n&&e<a1));}
    s=Math.max(s,g1);}}
// a swimming pool: stone paving, the water, two loungers and a parasol (cars and people go round the paving's rim)
function ePool(F,u,v,pu,pv){const {r}=F.k;
  F.box(u,0.2,v,pu+3,0.1,pv+3,ESTONE);F.box(u,0.3,v,pu,0.03,pv,EWATER);
  const lu=pu/2+1;for(const s of [-1,1]){F.box(u+lu,0.3,v+s*1.6,0.8,0.35,2,0xf4f1ea);}
  F.box(u-lu,0.3,v,0.08,2.3,0.08,0x777777);F.box(u-lu,2.4,v,2.4,0.12,2.4,pick([0xf2f2f2,0x2a6f9a,0xe8d6a8],r));}
// a tennis court along u, its middle at (u, v): a red surround, green court, white lines, the net, fences on its sides
function eCourt(F,u,v){
  F.box(u,0.2,v,24,0.06,11,0xb4583c);F.box(u,0.26,v,20,0.02,8,0x3f7f5c);
  const L=(a,b,su,sv)=>F.box(u+a,0.28,v+b,su,0.01,sv,0xf2f2f2);
  for(const s of [-1,1]){L(s*10,0,0.1,8);L(0,s*4,20,0.1);L(0,s*3,20,0.08);L(s*5.5,0,0.08,6);}L(0,0,11,0.08);
  F.box(u,0.28,v,0.05,0.9,9.2,0xeeeeee);for(const s of [-1,1])F.box(u,0.2,v+s*4.7,0.12,1.1,0.12,0x333333);
  for(const s of [-1,1]){F.box(u,0.2,v+s*5.4,24,3,0.05,0x2f4a3a);F.sol(u,v+s*5.4,24,0.2,3.2);
    for(let i=0;i<=6;i++)F.box(u-12+i*4,0.2,v+s*5.4,0.1,3.1,0.1,0x24382c);}}
// a classic mansion: a plastered body of `fl` floors on a stone plinth, a cornice, a slate roof with chimneys, a wing
// either side (ww wide, one floor lower) and a portico of columns with a pediment over the front door
function eMansion(F,u,vb,W,D,fl,ww){const {k,r}=F,col=pick(HOUSE_PAL,r),rc=pick(ROOF_PAL,r),H=fl*3.5,vf=vb+D/2;
  F.box(u,0.2,vb,W,H,D,col,'classic',k.B);F.box(u,0.2,vb,W+0.2,0.6,D+0.2,ESTONE2);F.box(u,0.2+H,vb,W+0.5,0.45,D+0.5,ESTONE);
  F.roof(u,0.65+H,vb,W+0.3,3.4,D+0.3,rc,true,col);F.sol(u,vb,W,D,H+4.1);
  for(const s of [-1,1])F.box(u+s*W*0.32,H+1.5,vb,1.2,3.4,1.2,ESTONE2);
  if(ww)for(const s of [-1,1]){const wu=u+s*(W/2+ww/2),wd=D-4,wh=H-3.5;
    F.box(wu,0.2,vb-1,ww,wh,wd,col,'classic',k.B);F.box(wu,0.2,vb-1,ww+0.2,0.6,wd+0.2,ESTONE2);F.box(wu,0.2+wh,vb-1,ww+0.4,0.4,wd+0.4,ESTONE);
    F.roof(wu,0.6+wh,vb-1,ww+0.3,2.6,wd+0.3,rc,false,col);F.sol(wu,vb-1,ww,wd,wh+3.2);}
  // the portico: a raised floor with a step, four columns two floors high, an entablature and a pediment
  const ch=Math.min(H,7)-0.3;
  F.box(u,0.2,vf+2.2,12,0.3,4.4,ESTONE);F.flat(u,vf+2.2,12,4.4,0.5);F.box(u,0.2,vf+4.8,8,0.15,0.8,ESTONE);F.flat(u,vf+4.8,8,0.8,0.35);
  for(const c of [-4.5,-1.5,1.5,4.5]){F.box(u+c,0.5,vf+3.6,1,0.3,1,ESTONE);F.box(u+c,0.8,vf+3.6,0.7,ch-0.6,0.7,ECOL);F.box(u+c,0.2+ch,vf+3.6,0.95,0.3,0.95,ECOL);F.sol(u+c,vf+3.6,0.8,0.8,ch+0.5);}
  F.box(u,0.5+ch,vf+2.2,12.4,0.9,4.6,ECOL);F.roof(u,1.4+ch,vf+2.2,12.8,2.2,4.8,rc,false,ECOL);
  F.box(u,0.5,vf+0.07,2.2,3.3,0.12,0x4a2f1f);F.box(u,3.85,vf+0.08,2.2,0.6,0.1,0xffe2a8,undefined,k.G);
  {const [x,z]=F.pt(u,vf);door(k,x,z,F.fx,F.fz,'house',2);}
  for(const s of [-1,1])F.box(u+s*7.6,0.2,vf+1.4,1.2,2.6,1.2,0x3f6e34);  // clipped topiary either side
  return vf;}
// a modern villa: two white boxes stacked off-centre with glass walls, thin flat roofs overhanging, a stone fin
function eModern(F,u,vb,W,D,side){const {k,r}=F,c1=pick([0xf7f7f5,0xeceae4,0xf2efe8],r),c2=pick([0xf7f7f5,0xd9dde0,0x3a3d42],r),vf=vb+D/2;
  F.box(u,0.2,vb,W,3.8,D,c1,'glass',k.B);F.box(u,4,vb,W+2.4,0.35,D+1.6,0xe9e9e6);
  const u2=u-side*2.5,W2=W-6,D2=D-1.5,v2=vb-0.75;
  F.box(u2,4.35,v2,W2,3.4,D2,c2,'glass',k.B);F.box(u2,7.75,v2,W2+1.6,0.35,D2+1.4,0xe9e9e6);F.sol(u,vb,W,D,8.1);
  F.box(u+side*(W/2-0.3),0.2,vb+0.5,0.6,7.2,D+1,0x8c8274);  // a stone fin up one end
  F.box(u-side*2,0.2,vf+0.06,1.6,2.9,0.12,0x6b4a2f);{const [x,z]=F.pt(u-side*2,vf);door(k,x,z,F.fx,F.fz,'house',2);}
  F.box(u2,8.1,v2,W2*0.5,0.12,D2*0.5,0x2c3e57);  // solar panels
  return vf;}
// one grand estate filling the block: walls with a gate, a drive and forecourt with a fountain, the mansion, a pool
// and a tennis court behind
function eGrand(k,F,gates){const {r}=k;
  F.box(0,0.2,0,54,0.05,54,ELAWN);
  eWall(F,-EWALL,EWALL,EWALL,true,[[-4,4]]);eWall(F,-EWALL,EWALL,-EWALL,true);eWall(F,-EWALL+0.5,EWALL-0.5,EWALL,false);eWall(F,-EWALL+0.5,EWALL-0.5,-EWALL,false);
  gates.push(F.pt(0,EWALL));
  F.box(0,0.2,13,28,0.07,14,EGRAVEL);F.box(0,0.2,23.5,7,0.07,7.2,EGRAVEL);
  F.box(0,0.2,13,5,0.6,5,ESTONE);F.box(0,0.8,13,4.4,0.03,4.4,EWATER);F.box(0,0.8,13,0.6,1.6,0.6,ESTONE);F.box(0,2.2,13,1.8,0.25,1.8,ESTONE);F.box(0,2.45,13,0.3,0.7,0.3,ESTONE);F.sol(0,13,5,5,1);
  for(const s of [-1,1]){F.box(s*12,0.2,23.5,12,0.14,3.6,pick([0xb84a6a,0xe0a33a,0x9b5fc0,0xd9574a],r));F.tr(s*22.5,22,0.9+r()*0.3);F.tr(s*22.5,13,0.9+r()*0.3);}
  const fl=r()<0.6?3:2,W=24+r()*4,ww=7+r()*3;eMansion(F,0,-5,W,14+r()*2,fl,ww);
  if(r()<0.85)F.car(-8,11,0,1);if(r()<0.6)F.car(8,12,1,0);
  ePool(F,-12,-20,13,5.5);eCourt(F,13.5,-20.5);
  F.tr(-24,-25,0.9+r()*0.3);F.tr(24,-11,0.9+r()*0.3);}
// a villa on a plot half 2U wide and 2V deep facing the street at v = V: a wall with a gate for the drive, a garage,
// the house (modern or classic), a pool, palms. back/inner: draw the wall at v = -V / at the inner side too
function eVilla(k,F,U,V,side,back,inner,gates){const {r}=k,big=U>20;
  F.box(0,0.2,0,2*U,0.05,2*V,ELAWN);
  const du=side*(U-(big?6:4.5)),dw=big?6:5;
  eWall(F,-U,U,V,true,[[du-dw/2,du+dw/2]],1.4);gates.push(F.pt(du,V));
  eWall(F,-V+0.5,V-0.5,side*U,false,[],1.4);if(inner)eWall(F,-V+0.5,V-0.5,-side*U,false,[],1.4);if(back)eWall(F,-U,U,-V,true,[],1.4);
  // the drive up to a garage
  const gd=big?7:6,gv=-V+gd/2+(big?3:1.5);F.box(du,0.2,(V+gv+gd/2)/2,dw-0.6,0.07,V-gv-gd/2,EGRAVEL);
  F.box(du,0.2,gv,dw,3,gd,pick(HOUSE_PAL,r),undefined,k.P);F.box(du,3.2,gv,dw+0.4,0.25,gd+0.4,0xe9e9e6);F.box(du,0.2,gv+gd/2+0.05,dw-1.2,2.5,0.1,0x8e9399);F.sol(du,gv,dw,gd,3.5);
  if(r()<0.8)F.car(du,gv+gd/2+3.2,0,-1);
  if(big){const W=17+r()*3,D=10+r()*1.5,hu=-side*(U-W/2-3),vb=-V+D/2+3.5;
    if(r()<0.55)eModern(F,hu,vb,W,D,side);else eMansion(F,hu,vb,W,D,2,0);
    const pu=Math.abs(du-hu)-W/2-dw/2-4.5;if(pu>4)ePool(F,(hu+side*W/2+du-side*dw/2)/2,vb+D/2+5,Math.min(pu,6),Math.min(9,V*2-D-10));
    for(const t of [-U+3,U-3])if(Math.abs(t-du)>4&&r()<0.8)F.pm(t,V-2.5);}
  else{const W=11,D=8,hu=-side*(U-W/2-2),vb=-V+D/2+2;
    if(r()<0.5)eModern(F,hu,vb,W+1,D,side);else{const col=pick(HOUSE_PAL,r),rc=pick(ROOF_PAL,r);
      F.box(hu,0.2,vb,W,7,D,col,'classic',k.B);F.box(hu,0.2,vb,W+0.2,0.5,D+0.2,ESTONE2);F.box(hu,7.2,vb,W+0.4,0.35,D+0.4,ESTONE);F.roof(hu,7.55,vb,W+0.3,2.8,D+0.3,rc,true,col);F.sol(hu,vb,W,D,10.5);
      F.box(hu,0.2,vb+D/2+1,3.6,0.3,2,ESTONE);F.flat(hu,vb+D/2+1,3.6,2,0.5);for(const c of [-1.4,1.4])F.box(hu+c,0.5,vb+D/2+1.6,0.45,3,0.45,ECOL);F.box(hu,3.5,vb+D/2+1,3.8,0.35,2.2,ECOL);
      F.box(hu,0.5,vb+D/2+0.06,1.6,2.7,0.12,0x4a2f1f);{const [x,z]=F.pt(hu,vb+D/2);door(k,x,z,F.fx,F.fz,'house',2);}}
    ePool(F,hu,V-5.5,5,3.5);if(r()<0.7)F.pm(du-side*3.5,V-2);}}
// the country club: a clubhouse with its name in lights, a terrace, a pool, a putting green, two tennis courts, parking
function eClub(k,F,gates){const {r}=k;
  F.box(0,0.2,0,54,0.05,54,ELAWN);
  eWall(F,-EWALL,EWALL,EWALL,true,[[-5,5]],1.1);eWall(F,-EWALL,EWALL,-EWALL,true,[],1.1);eWall(F,-EWALL+0.5,EWALL-0.5,EWALL,false,[],1.1);eWall(F,-EWALL+0.5,EWALL-0.5,-EWALL,false,[],1.1);
  gates.push(F.pt(0,EWALL));
  F.box(0,0.2,18.5,10,0.07,17,EGRAVEL);F.box(-13,0.2,19,16,0.07,12,0x7d7f84);
  for(let i=0;i<4;i++){if(r()<0.75)F.car(-19+i*4,15.5,0,1);}
  const col=pick(HOUSE_PAL,r),rc=pick(ROOF_PAL,r);
  F.box(0,0.2,-4,34,7,12,col,'classic',k.B);F.box(0,0.2,-4,34.2,0.6,12.2,ESTONE2);F.box(0,7.2,-4,34.5,0.4,12.5,ESTONE);F.roof(0,7.6,-4,34.3,3,12.3,rc,true,col);F.sol(0,-4,34,12,10.6);
  F.box(0,0.2,5,30,0.3,6,ESTONE);F.flat(0,5,30,6,0.5);
  for(let c=-14;c<=14;c+=4){F.box(c,0.5,7.7,0.35,3,0.35,ECOL);F.sol(c,7.7,0.4,0.4,3.5);}F.box(0,3.5,5,30.4,0.25,6.4,0xe9e4d8);
  F.box(0,0.5,2.07,2.4,3,0.12,0x4a2f1f);{const [x,z]=F.pt(0,2);door(k,x,z,F.fx,F.fz,'shop');}
  {const [x,z]=F.pt(0,2.05);signText(k.G,'GOLDCREST CLUB',x,4.7,z,0.26,0xffe4a8,F.face());}
  ePool(F,13,15,8,5);
  F.box(16,0.2,23,12,0.07,6,0x8fd06a);F.box(19,0.27,23,0.06,1.6,0.06,0xdddddd);F.box(19.25,1.5,23,0.5,0.3,0.03,0xd83a3a);
  eCourt(F,-13,-20.5);eCourt(F,13,-20.5);
  for(const s of [-1,1])F.pm(s*6.5,26);}
// the causeway from Pocket Island: a long garden between the two roads, a paved walk with lamps, palms, benches;
// at the mainland end a low stone wall with the island's name in lights
function eCauseway(k,cx,cz){const {P,r}=k;
  P.box(0,0.2,0,54,0.05,58,ELAWN);P.box(0,0.2,0,5,0.07,60,EGRAVEL);
  for(const z of [-25,-12.5,0,12.5,25]){palm(k,-14,z);palm(k,14,z);}
  for(const z of [-20,0,20]){lamp(k,-3.4,z);bench(k,4,z+4,false);}
  for(const z of [-26,-6,14])for(const s of [-1,1])P.box(s*22,0.2,z,7,0.14,3,pick([0xb84a6a,0xe0a33a,0x9b5fc0,0xd9574a],r));
  if(!estateAt(cx,cz-1)){  // an arch over the walk: two stone piers and a beam
    for(const s of [-1,1]){P.box(s*13.6,0.2,-22,1.6,5.8,1.6,ESTONE2);P.box(s*13.6,6,-22,2,0.3,2,ESTONE);P.box(s*13.6,6.3,-22,0.5,0.6,0.5,0xffe7b0,undefined);solid(k,s*13.6,-22,0.8,0.8,6.3);}
    P.box(0,4,-22,26,1.8,1,ESTONE);P.box(0,5.8,-22,27.4,0.25,1.3,ESTONE2);
    signText(k.G,'GOLDCREST ISLAND',0,4.2,-22.55,0.28,0xffe4a8,'-z');signText(k.G,'GOLDCREST ISLAND',0,4.2,-21.45,0.28,0xffe4a8,'+z');}}
// a block of Goldcrest Island (from makeChunk): the lot, kerbs and pavement, lane lines and corner lamps, then one
// grand estate, two villas back to back, four smaller villas or the club; palms along the pavement and cars parked
// along the wide streets, clear of the gates
function estateBlock(k,cx,cz){const {P,r}=k;k.type='estate';k.cover=[-ELOT,ELOT,-ELOT,ELOT];
  P.box(0,0,0,ELOT*2,0.2,ELOT*2,EPAVE);
  for(const s of [-1,1]){P.box(0,0,s*(ELOT-0.15),ELOT*2,0.24,0.3,0x8f897e);P.box(s*(ELOT-0.15),0,0,0.3,0.24,ELOT*2,0x8f897e);
    P.box(0,0.005,s*(LOT+0.1),ELOT*2-4,0.02,0.15,0xe8e6df);P.box(s*(LOT+0.1),0.005,0,0.15,0.02,ELOT*2-4,0xe8e6df);}  // (the parking lanes' lines)
  for(const sx of [-1,1])for(const sz of [-1,1])lamp(k,sx*(ELOT-1.2),sz*(ELOT-1.2));
  const gates=[];
  if(!isLand(cx-1,cz)&&!isLand(cx+1,cz)){k.type='causeway';eCauseway(k,cx,cz);}
  else{const f=[[0,1],[0,-1],[1,0],[-1,0]][r()*4|0],F=eFrame(k,0,0,f[0],f[1]),roll=r(),C=cityAt(cx,cz);
    if(cx===Math.floor(C.c[0])&&cz===Math.floor(C.c[1]))eClub(k,F,gates);
    else if(roll<0.42)eGrand(k,F,gates);
    else if(roll<0.78){for(const s of [1,-1]){const [px,pz]=F.pt(0,s*13.5),G=eFrame(k,px,pz,f[0]*s,f[1]*s);eVilla(k,G,27,13.5,r()<0.5?-1:1,s>0,true,gates);}}
    else{for(const su of [1,-1])for(const sv of [1,-1]){const [px,pz]=F.pt(su*13.5,sv*13.5),G=eFrame(k,px,pz,f[0]*sv,f[1]*sv);eVilla(k,G,13.5,13.5,su*sv,sv>0,su>0,gates);}}}
  // palms along the pavement, and cars in the parking lanes, both kept clear of the gates
  const clear=(x,z,d)=>!gates.some(([gx,gz])=>Math.hypot(gx-x,gz-z)<d);
  for(const [sx,sz] of [[1,0],[-1,0],[0,1],[0,-1]])for(const t of [-20,-10,0,10,20]){const x=sx?sx*28.6:t,z=sz?sz*28.6:t;if(clear(x,z,5.5)&&k.type!=='causeway')palm(k,x,z);}
  for(const [sx,sz,dx,dz] of [[1,0,0,1],[-1,0,0,-1],[0,1,-1,0],[0,-1,1,0]]){if(r()>0.45)continue;
    const al=(r()-0.5)*(CH-34),lx=sx*32+(sx?0:al),lz=sz*32+(sz?0:al);
    if(!clear(sx?sx*28:lx,sz?sz*28:lz,6))continue;
    const c=luxCar(r);placeCar(c,k.ox+lx,k.oz+lz,Math.atan2(-dx,-dz));k.cars.push(c);}}

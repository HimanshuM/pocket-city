/* ---------- the airport: Pocket City International ---------- */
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
const airportAt=(cx,cz)=>cx>=AIR.x0&&cx<AIR.x0+AIR.w&&cz>=AIR.z0&&cz<AIR.z0+AIR.h?AIR:null;
const AIR_UE=AIR.w*CH,AIR_VE=AIR.h*CH/2;   // its size: u 0..AIR_UE, v -AIR_VE..AIR_VE
const RWY={u0:280,u1:2180,hw:30,v:[-400,400],names:[['09L','27R'],['09R','27L']]};
const TWY_V=250,TWY_HW=11.5,APRON={u0:320,u1:1500,v:TWY_V-TWY_HW},LAND_U=200,LAND_V=205;
const RWY_MID=1230,RWY_EXITS=[[1350,1],[1700,1],[1100,-1],[800,-1]];  // the middle connector; exits [where they leave the runway, which way]
const CROSS_U=1600;                                                    // the cross taxiway between the two parallels
const AY={grass:0.2,pave:0.26,rub:0.285,paint:0.31};                   // heights: grass, asphalt and concrete, tyre rubber, paint
// the big buildings as plain boxes [u0, v0, u1, v1, height], for the distant skyline (js/skyline.js)
const AIR_BIG=[[190,-128,326,128,19.6],[320,-98,620,-82,12],[320,82,620,98,12],[620,-104,645,-76,12.3],[620,76,645,104,12.3],[30,-190,130,-62,14],
  [1060,-100,1380,-40,16.6],[1060,40,1180,110,26],[1240,40,1400,110,26],[1525,-30,1565,10,8.7],[1538,-17,1552,-3,53.3],[1544.7,-10.3,1545.3,-9.7,62]];
// painted characters on a 5 x 3 grid (runway numbers, later signs)
const AGLYPH={0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',5:'111100111001111',
  6:'111100111101111',7:'111001010010010',8:'111101111101111',9:'111101111001111',A:'010101111101101',B:'110101110101110',C:'111100100100111',
  D:'110101101101110',E:'111100110100111',F:'111100110100100',G:'111100101101111',H:'101101111101101',I:'111010010010111',K:'101101110101101',
  L:'100100100100111',M:'101111101101101',N:'110101101101101',O:'111101101101111',P:'111101111100100',R:'110101110101101',S:'111100111001111',
  T:'111010010010010',U:'101101101101111',V:'101101101101010',W:'101101111111101',X:'101101010101101',Y:'101101010010010','-':'000000111000000'};
// lay out characters: cell(u, v, y) for each filled cell of a 5 x 3 grid; right and up are unit vectors in (u, v, y),
// cw x ch the cell size, gap the space between characters, o the middle of the text
function glyphs(str,o,right,up,cw,ch,gap,cell){const Wd=str.length*3*cw+(str.length-1)*gap;
  for(let i=0;i<str.length;i++){const g=AGLYPH[str[i]];if(!g)continue;for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(g[r*3+c]==='1'){
    const a=-Wd/2+i*(3*cw+gap)+(c+0.5)*cw,b=(2-r)*ch;cell(o[0]+right[0]*a+up[0]*b,o[1]+right[1]*a+up[1]*b,o[2]+right[2]*a+up[2]*b);}}}
// a flat face seen from above, its corners in any order round it
function flatQuad(G,p,col){const [a,b,c]=p,cr=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);G.quad(cr>0?p:p.slice().reverse(),[0,1,0],col);}

function airportBlock(k){
  const X0=k.ox-HALF,X1=k.ox+HALF,Z0=k.oz-HALF,Z1=k.oz+HALF,mine=(x,z)=>x>=X0&&x<X1&&z>=Z0&&z<Z1;
  const cx=Math.round(k.ox/CH-0.5),cz=Math.round(k.oz/CH-0.5),[c0,c1,c2,c3]=pwCover(cx,cz);
  k.type='airport';k.cover=[c0,c1,c2,c3];
  k.P.box((c0+c1)/2,0,(c2+c3)/2,c1-c0,AY.grass,c3-c2,cx&1?0x78a95b:0x80b062);  // grass, mown in stripes
  const W=(u,v)=>[AIR_X+u,AIR_Z+v],rgb=c=>[((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255];
  // the kit, in airport coordinates, cut to this block. rect: a flat box from (u0,v0) to (u1,v1), y0 up to y1
  const rect=(u0,v0,u1,v1,y0,y1,col,g='P',wall)=>{const a=Math.max(AIR_X+Math.min(u0,u1),X0),b=Math.min(AIR_X+Math.max(u0,u1),X1),c=Math.max(AIR_Z+Math.min(v0,v1),Z0),d=Math.min(AIR_Z+Math.max(v0,v1),Z1);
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
  const fenceLine=(u0,v0,u1,v1)=>{const [x0,z0]=W(u0,v0),[x1,z1]=W(u1,v1),ax=z0===z1,a=ax?x0:z0,b=ax?x1:z1;
    for(let s=Math.floor(a/CH)*CH;s<b;s+=CH){const p=Math.max(a,s),q=Math.min(b,s+CH);if(q-p<0.5)continue;const m=(p+q)/2,x=ax?m:x0,z=ax?z0:m;
      if(mine(x,z))fence(k,x-k.ox,z-k.oz,q-p,ax);}};
  const TW=0x4f5258,TWM='#5d6066',RW=0x45484e,RWM='#4c4f56',CON=0xb3b1aa,YEL=0xf2c443,WHITE=0xf2f2ee;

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
    if(edge&&!(cx===AIR.x0&&sx<0&&Math.abs(k.oz+sz*(LOT-1.2)-AIR_Z)<LAND_V))lamp(k,sx*(LOT-1.2),sz*(LOT-1.2));}

  /* ---- the buildings ---- */
  const r=rng(55117),GLS=0xe4eef4,MUL=0x3e444c,ROOF=0xd9d7d1,CONC=0xc9c5bc,PAVE=0xcfc9bf,ROAD=0x4a4d52,UNDER=0xe8e6e0;
  const clipW=(u0,v0,u1,v1)=>{const a=Math.max(AIR_X+Math.min(u0,u1),X0),b=Math.min(AIR_X+Math.max(u0,u1),X1),c=Math.max(AIR_Z+Math.min(v0,v1),Z0),d=Math.min(AIR_Z+Math.max(v0,v1),Z1);return a<b&&c<d?[a,c,b,d]:null;};
  // something solid (top, and a bottom for things up in the air), somewhere to walk at height y, a roof's underside
  const sol=(u0,v0,u1,v1,top,bot=0)=>{const q=clipW(u0,v0,u1,v1);if(q)k.boxes.push([q[0],q[1],q[2],q[3],top,bot]);};
  const flat=(u0,v0,u1,v1,y)=>{const q=clipW(u0,v0,u1,v1);if(q)k.raised.push({x0:q[0],z0:q[1],x1:q[2],z1:q[3],y});};
  const under=(u0,v0,u1,v1,y,col=UNDER)=>{const q=clipW(u0,v0,u1,v1);if(q)downQuad(k.P,q[0]-k.ox,q[1]-k.oz,q[2]-k.ox,q[3]-k.oz,y,col);};
  const walkway=(u0,v0,u1,v1,col=PAVE)=>{if(rect(u0,v0,u1,v1,AY.grass,0.36,col))k.paved.push(['#cfc9bf',[W(u0,v0),W(u1,v0),W(u1,v1),W(u0,v1)].map(([x,z])=>[clamp(x,X0,X1),clamp(z,Z0,Z1)])]);flat(u0,v0,u1,v1,0.36);};
  const road=(u0,v0,u1,v1)=>pave(u0,v0,u1,v1,ROAD,'#3a3d42');
  const at=(u,v,f)=>{const [x,z]=W(u,v);if(mine(x,z))f(x-k.ox,z-k.oz,x,z);};
  // a glass wall (the city's glass facade: windows lit at night) with floor bands: along v at u = c (ax 'v'), or along u at v = c
  const glassWall=(ax,c,a0,a1,y0,h,floors=[])=>{const R=(p0,p1,t,ya,yb,col,g,w)=>ax==='v'?rect(c-t,p0,c+t,p1,ya,yb,col,g,w):rect(p0,c-t,p1,c+t,ya,yb,col,g,w);
    R(a0,a1,0.2,y0,y0+h,GLS,'B','glass');
    for(const f of floors)R(a0,a1,0.3,y0+f,y0+f+0.45,MUL);R(a0,a1,0.3,y0+h-0.5,y0+h,MUL);
    if(ax==='v')sol(c-0.3,a0,c+0.3,a1,y0+h);else sol(a0,c-0.3,a1,c+0.3,y0+h);};
  // a lit sign on a wall facing (nu, nv): characters cw x chh a cell, on a dark panel (bg), centred at (u, v, y)
  const sign=(str,u,v,y,nu,nv,cw,chh,col=0xfff6ea,bg=0x24272d)=>{const L=str.length*4*cw+cw,ru=nv,pu=u+nu*0.2,pv=v+nv*0.2;
    if(ru)rect(pu-L/2,pv-0.15,pu+L/2,pv+0.15,y-3.4*chh,y+3.4*chh,bg);else rect(pu-0.15,pv-L/2,pu+0.15,pv+L/2,y-3.4*chh,y+3.4*chh,bg);
    glyphs(str,[u+nu*0.42,v+nv*0.42,y],[ru,-nu,0],[0,0,1],cw,chh,cw,(a,b,yy)=>{const e=cw*0.45,t=chh*0.45;
      if(ru)rect(a-e,b-0.06,a+e,b+0.06,yy-t,yy+t,col,'G');else rect(a-0.06,b-e,a+0.06,b+e,yy-t,yy+t,col,'G');});};
  // a car baked into the scenery (car parks): body and cabin, along u or v
  const bakedCar=(u,v,y,alongU,col)=>{const L=4.3,Wd=1.8;
    if(alongU){rect(u-L/2,v-Wd/2,u+L/2,v+Wd/2,y+0.3,y+1.0,col);rect(u-1.2,v-0.8,u+1.1,v+0.8,y+1.0,y+1.55,0x2b3440);}
    else{rect(u-Wd/2,v-L/2,u+Wd/2,v+L/2,y+0.3,y+1.0,col);rect(u-0.8,v-1.2,u+0.8,v+1.1,y+1.0,y+1.55,0x2b3440);}};
  // a floodlight mast for the apron (it lights the ground around it at night)
  const mast=(u,v)=>at(u,v,(lx,lz,x,z)=>{k.P.box(lx,AY.pave,lz,0.7,24,0.7,0x8a9098);k.P.box(lx,24,lz,3.4,1.2,1.4,MUL);k.G.box(lx,23.75,lz,3,0.25,1.1,0xffffff);
    k.hlamps.push(x,23.5,z,48,0.45);k.glows.push(x,23.7,z,4,0.7,0.65,0.5);solid(k,lx,lz,0.35,0.35,25);});

  /* the terminal: a glass hall under one big roof, a canopy over the kerb, its name in lights */
  const T0=LAND_U,T1=APRON.u0,TV=120,TH=18;
  pave(T0,-TV,T1,TV,CONC,'#d8d2c4');
  for(const c of [T0,T1])glassWall('v',c,-TV,TV,AY.pave,TH-AY.pave,[5.6,11.6]);
  for(const s of [-1,1])glassWall('u',s*TV,T0,T1,AY.pave,TH-AY.pave,[5.6,11.6]);
  rect(T0-10,-TV-8,T1+6,TV+8,TH,TH+1.6,ROOF);under(T0-10,-TV-8,T1+6,TV+8,TH);
  for(const u of [228,260,292])rect(u-3,-TV+4,u+3,TV-4,TH+1.6,TH+1.75,0xa9c8dc);           // skylights
  for(let i=0;i<8;i++){const u=215+r()*90,v=(r()-0.5)*200;rect(u-3,v-2,u+3,v+2,TH+1.6,TH+3,0xa9adb3);}  // machinery on the roof
  rect(150,-TV-8,T0-10,TV+8,9,9.6,ROOF);under(150,-TV-8,T0-10,TV+8,9);                         // the canopy over the kerb
  for(let v=-TV;v<=TV;v+=24){rect(177.6,v-0.4,178.4,v+0.4,0.36,9,MUL);sol(177.6,v-0.4,178.4,v+0.4,9);}
  for(let u=156;u<T0-10;u+=10)for(let v=-TV;v<=TV;v+=12){rect(u-0.5,v-0.5,u+0.5,v+0.5,8.9,9,0xffffff,'G');at(u,v,(lx,lz,x,z)=>k.hlamps.push(x,8.6,z,10,0.35));}
  sign('POCKET CITY AIRPORT',T0-0.5,0,14,-1,0,1.1,1.1);
  for(const [v,t] of [[-60,'DEPARTURES'],[60,'ARRIVALS']])sign(t,T0-0.5,v,6.4,-1,0,0.22,0.26,0xfff6ea,0x2f5fbf);
  for(const v of [-60,-20,20,60])rect(T0-0.45,v-4,T0-0.3,v+4,AY.pave,3.4,0x2b2d33);              // doors (they open later)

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
  if(mine(AIR_X+10,AIR_Z))for(let x=-45.4;x<-34.6;x+=1.2)k.P.box(x+0.3,0,0,0.6,0.02,6,0xf2f2ee);     // and over the street, to the station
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

  /* the piers: glass corridors out from the terminal, two levels, a round end; on each side four gates, each with a
     jet bridge, a gate number, a stand for a plane (lead-in line, stop bar, number) and some baggage carts */
  const PU1=620,PHW=8,PH=11,GATES=[365,425,485,545];
  for(const [s,L] of [[-1,'A'],[1,'B']]){const pv=s*90;
    for(const e of [-1,1])glassWall('u',pv+e*PHW,T1,PU1,AY.pave,PH,[5.3]);
    for(const e of [-1,1]){glassWall('u',pv+e*13,PU1,PU1+24,AY.pave,PH,[5.3]);glassWall('v',PU1,e<0?pv-13:pv+PHW,e<0?pv-PHW:pv+13,AY.pave,PH,[5.3]);}
    glassWall('v',PU1+24,pv-13,pv+13,AY.pave,PH,[5.3]);
    rect(T1,pv-PHW-1.5,PU1,pv+PHW+1.5,PH,PH+1,ROOF);under(T1,pv-PHW-1.5,PU1,pv+PHW+1.5,PH);
    rect(PU1,pv-14.5,PU1+25.5,pv+14.5,PH,PH+1.3,ROOF);under(PU1,pv-14.5,PU1+25.5,pv+14.5,PH);
    sign(s<0?'GATES A1-A8':'GATES B1-B8',T1+3,pv+s*(PHW+0.5),8.6,0,s,0.22,0.26,0xfff6ea,0x2f5fbf);
    GATES.forEach((g,i)=>{for(const outer of [1,0]){const d=outer?s:-s,fv=pv+d*PHW,tv=outer?s*172:0,num=L+(outer?i+1:i+5),stop=fv+d*11;
      paint(g-0.2,Math.min(stop,tv),g+0.2,Math.max(stop,tv),YEL);paint(g-3,stop-0.2,g+3,stop+0.2,YEL);
      text(num,g-9,fv+d*22,0,-d,1.8,1,1);
      if(!i)paint(g-30.15,Math.min(fv,fv+d*48),g-29.85,Math.max(fv,fv+d*48),0xd8362f);paint(g+29.85,Math.min(fv,fv+d*48),g+30.15,Math.max(fv,fv+d*48),0xd8362f);
      // the jet bridge, on the plane's left (where its front door is), and the cab that turns to the door
      const bu=g-d*5,b0=Math.min(fv,fv+d*9.5),b1=Math.max(fv,fv+d*9.5);
      rect(bu-1.5,b0,bu+1.5,b1,3.9,6.9,0xc4c8ce);rect(bu-1.55,b0,bu+1.55,b1,5.3,5.9,0x9fb8cc,'G');under(bu-1.5,b0,bu+1.5,b1,3.9,0x8a9098);sol(bu-1.5,b0,bu+1.5,b1,6.9,3.9);
      const c0=Math.min(fv+d*9.5,fv+d*12.5),c1=Math.max(fv+d*9.5,fv+d*12.5),ca=Math.min(g-d*2.3,g-d*6.6),cb=Math.max(g-d*2.3,g-d*6.6);
      rect(ca,c0,cb,c1,3.7,6.9,0x8a9098);under(ca,c0,cb,c1,3.7,0x5a6068);sol(ca,c0,cb,c1,6.9,3.7);
      const lv=fv+d*8.5;for(const e of [-1,1])rect(bu+e*1-0.2,lv-0.2,bu+e*1+0.2,lv+0.2,AY.pave,3.9,MUL);rect(bu-1.5,lv-0.8,bu+1.5,lv+0.8,AY.pave,0.9,0x2b2d33);sol(bu-1.5,lv-0.8,bu+1.5,lv+0.8,3.9);
      sign(num,bu,fv+d*0.35,8.7,0,d,0.22,0.26,0xfff6ea,0x2f5fbf);
      // baggage carts and their tug, waiting beside the stand
      const eq=r()<0.75,n=2+(r()*3|0),cc=pick([0x5a6068,0x3f6fd9,0xd8d2c4],r);
      if(eq){const eu=g+d*12;for(let j=0;j<=n;j++){const cv=fv+d*(6+j*3.2);
        if(j===0){rect(eu-0.9,cv-1.2,eu+0.9,cv+1.2,AY.pave,1.3,0xe8b830);rect(eu-0.8,cv-0.3,eu+0.8,cv+0.9,1.3,2.1,0x2b3440);}
        else{rect(eu-0.75,cv-1.3,eu+0.75,cv+1.3,AY.pave+0.3,AY.pave+0.45,0x3e444c);rect(eu-0.7,cv-1.2,eu+0.7,cv+1.2,AY.pave+0.45,1.9,cc);}}
        sol(eu-0.9,Math.min(fv+d*4.8,fv+d*(7.2+n*3.2)),eu+0.9,Math.max(fv+d*4.8,fv+d*(7.2+n*3.2)),2.1);}}});
  }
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
}

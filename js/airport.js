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
// painted characters on a 5 x 3 grid (runway numbers, later signs)
const AGLYPH={0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',5:'111100111001111',
  6:'111100111101111',7:'111001010010010',8:'111101111101111',9:'111101111001111',L:'100100100100111',R:'110101110101101',C:'111100100100111'};
// a flat face seen from above, its corners in any order round it
function flatQuad(G,p,col){const [a,b,c]=p,cr=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);G.quad(cr>0?p:p.slice().reverse(),[0,1,0],col);}

function airportBlock(k){
  const X0=k.ox-HALF,X1=k.ox+HALF,Z0=k.oz-HALF,Z1=k.oz+HALF,mine=(x,z)=>x>=X0&&x<X1&&z>=Z0&&z<Z1;
  const cx=Math.round(k.ox/CH-0.5),cz=Math.round(k.oz/CH-0.5),[c0,c1,c2,c3]=pwCover(cx,cz);
  k.type='airport';k.cover=[c0,c1,c2,c3];
  k.P.box((c0+c1)/2,0,(c2+c3)/2,c1-c0,AY.grass,c3-c2,cx&1?0x78a95b:0x80b062);  // grass, mown in stripes
  const W=(u,v)=>[AIR_X+u,AIR_Z+v],rgb=c=>[((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255];
  // the kit, in airport coordinates, cut to this block. rect: a flat box from (u0,v0) to (u1,v1), y0 up to y1
  const rect=(u0,v0,u1,v1,y0,y1,col,g='P')=>{const a=Math.max(AIR_X+Math.min(u0,u1),X0),b=Math.min(AIR_X+Math.max(u0,u1),X1),c=Math.max(AIR_Z+Math.min(v0,v1),Z0),d=Math.min(AIR_Z+Math.max(v0,v1),Z1);
    if(b-a<0.01||d-c<0.01)return null;k[g].box((a+b)/2-k.ox,y0,(c+d)/2-k.oz,b-a,y1-y0,d-c,col);return [a,c,b,d];};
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
  // painted characters, read by someone heading along +u (dir 1) or -u (dir -1), centred at (uc,vc); ph x pw a cell
  const text=(str,uc,vc,dir,ph=3,pw=1.6,gap=1.6)=>{const Wd=str.length*3*pw+(str.length-1)*gap;
    for(let i=0;i<str.length;i++){const g=AGLYPH[str[i]];for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(g[r*3+c]==='1'){
      const right=-Wd/2+i*(3*pw+gap)+(c+0.5)*pw,up=(2-r)*ph,u=uc+dir*up,v=vc+dir*right;paint(u-ph/2,v-pw/2,u+ph/2,v+pw/2);}}};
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
      text(name.slice(2),at(55),V,dir);text(name.slice(0,2),at(82),V,dir);              // the letter nearer the threshold, then the number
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
}

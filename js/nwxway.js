/* ---------- new world expressways ---------- */
import * as THREE from 'three';
import {CH,clamp} from './util.js';
import {NW} from './nwplan.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {scene} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {meshOf} from './world.js';
import {HWS_ARROW} from './hwsigns.js';
import {oBoxMake} from './collision.js';
import {AGLYPH} from './airport.js';
import {player} from './player.js';
import {toast} from './save.js';
import {NRD,NRD_CLS,NRD_DDY,NRD_PVW,NRD_RF,NRD_STEEL,NRD_STEP,NRD_Y,nrdAt,nrdObox,nrdProfile,nrdRoad} from './nwroads.js';
import {WALLET,money,walletSave} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step R3 of docs/new-world-build.md (2026-12-15): expressways. The expressway itself is a road of class `mway`
   (js/nwroads.js: a dual carriageway, two lanes each way, hard shoulders, a concrete barrier down the middle); this
   file lays out its junctions and what goes with them.
   - A junction (NXW_JUNCS: its name, and the point `from` on a free road it's reached from, map km) is a diamond: a
     road crosses over the expressway on a bridge at the point nearest `from`, NXW_CLR over it; on each side a slip road
     (class `slip`, made in the expressway's own frame: it leaves the expressway's edge NXW_LD before the crossing,
     swings out NXW_OC from its middle over NXW_LT, runs past the crossing and back in to join it NXW_LD after; traffic
     uses it on that side's way: off before the crossing, on after it), the link road over the bridge joining the two
     slip roads, and a road from the free road to the slip road on its side. They meet at T-junctions (nrdJunc), never
     on the expressway.
   - Heights: a slip road follows the expressway's while it's beside it (pinned), is level with the bridge where the
     link roads meet it, and in between is held to its grade; the free road is level where the road from it leaves.
   - A toll plaza on each slip road's way on (NXW.plazas): a canopy, a booth, a barrier arm across the lane. Stop at it
     in a car and NXW_TOLL is taken from your purse (WALLET) and the arm lifts; a two-wheeler is turned away, and so is
     a car without the money (updateTolls, from the main loop; tollBoxes in gatherBoxes while the arm is down).
   - Signs (NXW.signs): blue boards beside the expressway before each exit and at its gore, "EXPRESSWAY TOLL" on the
     roads to the slip roads, NO MOTORCYCLES before each plaza (nxwDraw, from nrdDraw: baked into the tiles). */
const NXW_JUNCS=[{name:'Ashby',from:[46.19,16.1],at:[46.8,16.05]},{name:'Kingsford',from:[45.37,14.51],at:[46.13,14.51]}];  // (at: where it crosses the expressway, if not the point nearest `from`: Ashby's is on a steady slope north of the town, not in the hollow east of it)
const NXW_OC=60,NXW_LD=450,NXW_LT=300,NXW_CLR=7.6,NXW_PLZ=72,NXW_TOLL=4,NXW_GJ=0.03;
const NXW={plazas:[],signs:[]};
const NXW_BLUE=0x1d4f9c,NXW_WHITE=0xf2f4f6,NXW_RED=0xc8261e;

// a point on road X at distance sx along it: where, its right, its height, the index before it
function nxwAt(X,sx){const s=X.s,i=clamp(nrdAt(s,sx)-(s[nrdAt(s,sx)]>sx?1:0),0,X.n-2),t=clamp((sx-s[i])/(s[i+1]-s[i]),0,1),l=(a,b)=>a+(b-a)*t;
  return {x:l(X.pts[i][0],X.pts[i+1][0]),z:l(X.pts[i][1],X.pts[i+1][1]),nx:l(X.nrm[i][0],X.nrm[i+1][0]),nz:l(X.nrm[i][1],X.nrm[i+1][1]),y:l(X.y[i],X.y[i+1]),i};}
// a line every NRD_STEP m through points given densely (each [x, z, ...extra]): its points, and the extras carried along
function nxwResample(D){const P=[],X=[];let acc=0;P.push([D[0][0],D[0][1]]);X.push(D[0].slice(2));
  for(let i=1;i<D.length;i++){const a=D[i-1],b=D[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);let u=NRD_STEP-acc;
    while(u<=l){const t=u/l;P.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);X.push(a.slice(2).map((v,k)=>v+(b[k+2]-v)*t));u+=NRD_STEP;}acc=l-(u-NRD_STEP);}
  const e=D[D.length-1];if(acc>0.5){P.push([e[0],e[1]]);X.push(e.slice(2));}return {P,X};}
// a straight road from a to b (world [x, z])
function nxwStraight(a,b){const L=Math.hypot(b[0]-a[0],b[1]-a[1]),m=Math.max(2,Math.round(L/NRD_STEP)),P=[];for(let k=0;k<=m;k++)P.push([a[0]+(b[0]-a[0])*k/m,a[1]+(b[1]-a[1])*k/m]);return P;}
// the nearest point of road E to (x, z)
function nxwNearest(E,x,z){let b=0,bd=1e18;for(let i=0;i<E.n;i++){const d=(E.pts[i][0]-x)**2+(E.pts[i][1]-z)**2;if(d<bd){bd=d;b=i;}}return b;}
// side road S's end k joins road M at its point im: a junction (drawn by the tile it's in), M's edge broken there
function nxwJoin(S,k,M,im,rf=NRD_RF){S.live.add(k);S.jn.push({k,M,im});const [x,z]=M.pts[im];S.pts[k]=[x,z];
  const q=S.pts[clamp(k+(k===0?6:-6),0,S.n-1)],si=(q[0]-x)*M.nrm[im][0]+(q[1]-z)*M.nrm[im][1]>0?1:0;
  for(let i=0;i<M.n;i++)if(Math.abs(M.s[i]-M.s[im])<S.C.hw+rf+1)M.mouth[si][i]=1;
  const J={S,k,M,im,x,z,y:0,rf,side:si*2-1,R:S.C.hw+M.C.hw+rf+(S.C.pv||M.C.pv||M.pv[si][im]>0?NRD_PVW:0),key:wrapCX(Math.floor(x/CH))+','+wrapCZ(Math.floor(z/CH))};NRD.juncs.push(J);return J;}
// pin a road level at its point im over h metres either side (at its height there now), and work its height out again
function nxwLevel(E,im,h){const v=E.y[im],m=Math.ceil(h/NRD_STEP);E.pins.push({i0:im-m,i1:im+m,f:()=>v});nrdProfile(E);}

// the junctions (from nrdSetup, once the plan's roads have their heights; before their bridges, walls and so on)
function nxwLayout(){NXW.plazas.length=0;NXW.signs.length=0;
  const X=NRD.roads.find(E=>E.C.dual);if(!X)return;const S=NRD_CLS.slip,hX=X.C.hw,O0=hX-S.hw;
  const made=[];
  for(const J of NXW_JUNCS){const [fx,fz]=NW.toWorld(J.from[0],J.from[1]),[ax,az]=J.at?NW.toWorld(J.at[0],J.at[1]):[fx,fz],ic=nxwNearest(X,ax,az),sc=X.s[ic];
    if(sc-NXW_LD<40||sc+NXW_LD>X.len-40)continue;  // (not near its ends)
    let Fr=null,iF=0,fd=1e9;for(const E of NRD.roads)if(E.C===NRD_CLS.main&&!E.tun){const i=nxwNearest(E,fx,fz),d=Math.hypot(E.pts[i][0]-fx,E.pts[i][1]-fz);if(d<fd){fd=d;Fr=E;iF=i;}}
    if(!Fr||fd>150)continue;
    const c=nxwAt(X,sc),side=Math.sign((fx-c.x)*c.nx+(fz-c.z)*c.nz)||-1;
    made.push({J,ic,sc,c,side,Fr,iF});}  // (side: which side of the expressway the free road is)
  // the expressway no steeper than NXW_GJ round each junction, so its slip roads can climb to the bridge in time
  // (a straight line through its height there as it would be (following the ground), by least squares, its slope held to NXW_GJ; X pinned to it)
  for(const M of made){let n=0,sx=0,sy=0,sxx=0,sxy=0;const i0=nrdAt(X.s,M.sc-NXW_LD-60),i1=nrdAt(X.s,M.sc+NXW_LD+60);
    for(let i=i0;i<=i1;i++){const u=X.s[i]-M.sc,g=X.y[i];n++;sx+=u;sy+=g;sxx+=u*u;sxy+=u*g;}
    const bb=clamp((n*sxy-sx*sy)/(n*sxx-sx*sx||1),-NXW_GJ,NXW_GJ),aa=(sy-bb*sx)/n;X.pins.push({i0,i1,f:i=>aa+bb*(X.s[i]-M.sc)});}
  nxwDouble(X);  // (over the free road across the strait: its upper deck)
  nrdProfile(X);for(const M of made)M.c=nxwAt(X,M.sc);
  // the free roads level where a road leaves them (before anything takes its height from them)
  for(const M of made)nxwLevel(M.Fr,M.iF,NRD_CLS.main.hw+NRD_RF+14);
  for(const M of made){const {J,sc,c,side,Fr,iF}=M,under=c.y-X.g0[M.ic]>3,yB=c.y+(under?-NXW_CLR:NXW_CLR),col={};  // (under: where the expressway is up on an embankment the link road goes under it, the expressway on a short bridge over it)
    if(under){X.fb=X.fb||new Uint8Array(X.n);for(let i=0;i<X.n;i++)if(Math.abs(X.s[i]-sc)<NRD_CLS.main.hw+NRD_CLS.main.sh+6)X.fb[i]=1;}
    // the slip roads, one each side (sg: +1 on the expressway's right, for traffic going its way)
    for(const sg of [-1,1]){const D=[];
      for(let sx=sc-NXW_LD;sx<=sc+NXW_LD+1e-6;sx+=0.5){const u=Math.abs(sx-sc),t=u<=NXW_LD-NXW_LT?1:clamp((NXW_LD-u)/NXW_LT,0,1),off=O0+(NXW_OC-O0)*t*t*(3-2*t),p=nxwAt(X,sx);D.push([p.x+p.nx*sg*off,p.z+p.nz*sg*off,sx,sg*off]);}
      const R=nxwResample(D),E=nrdRoad(R.P,S,{keep:true,min:10,name:J.name+' slip road'});if(!E)continue;
      E.live.add(0);E.live.add(E.n-1);E.xs=R.X.map(q=>q[0]);E.att={X,sg,o:new Float32Array(E.n)};
      const si=sg>0?1:0;
      for(let i=0;i<E.n;i++){const o=R.X[i][1],gap=Math.abs(o)-S.hw-hX;E.att.o[i]=gap<9?o:NaN;
        if(gap<7.5){const xs=E.xs[i];E.pins.push({i0:i,i1:i,f:()=>nxwAt(X,xs).y});}
        const xi=nrdAt(X.s,E.xs[i]);for(let k=Math.max(0,xi-1);k<=Math.min(X.n-1,xi+1);k++){if(gap<X.C.sh+S.sh+0.2)X.noSh[si][k]=1;if(gap<0.5)X.attL[si][k]=1;}}
      let iT=0,bd=1e9;E.xs.forEach((xs,i)=>{if(Math.abs(xs-sc)<bd){bd=Math.abs(xs-sc);iT=i;}});
      E.pins.push({i0:iT-8,i1:iT+8,f:()=>yB});nrdProfile(E);
      // (its toll plaza on the way on: level, at the height the first try gave it)
      let iP=0;bd=1e9;E.xs.forEach((xs,i)=>{if(Math.abs(xs-(sc+sg*NXW_PLZ))<bd){bd=Math.abs(xs-(sc+sg*NXW_PLZ));iP=i;}});
      {const m=(Math.abs(iP-iT)-19)*NRD_STEP*S.grade*0.8,v=clamp(E.y[iP],yB-m,yB+m);E.pins.push({i0:iP-10,i1:iP+10,f:()=>v});nrdProfile(E);}  // (no further from the bridge's level than its grade allows between them)
      NRD.roads.push(E);col[sg]={E,iT,iP};}
    if(!col[-1]||!col[1])continue;
    // the link road over the expressway, level, a bridge over it (not by the slip roads: there it's on their embankments)
    {const a=col[-1],b=col[1],B=nrdRoad(nxwStraight(a.E.pts[a.iT],b.E.pts[b.iT]),NRD_CLS.main,{keep:true,min:10,name:J.name+' junction bridge'});
      if(B){B.pins.push({i0:0,i1:B.n-1,f:()=>yB});B.fb=new Uint8Array(B.n);B.nb=new Uint8Array(B.n);const xf=hX+X.C.sh+X.C.fl+2,cut=S.hw+S.sh+8;
        for(let i=0;i<B.n;i++){const off=Math.abs((B.pts[i][0]-c.x)*c.nx+(B.pts[i][1]-c.z)*c.nz);if(off<xf&&!under)B.fb[i]=1;if(B.s[i]<cut||B.len-B.s[i]<cut||under)B.nb[i]=1;}
        nxwJoin(B,0,a.E,a.iT).y=yB;nxwJoin(B,B.n-1,b.E,b.iT).y=yB;nrdProfile(B);NRD.roads.push(B);
        nxwSign(B,B.len-38,1,['EXPRESSWAY','TOLL']);nxwSign(B,38,-1,['EXPRESSWAY','TOLL']);}}
    // the road from the free road to the slip road on its side
    {const q=col[side],A=nrdRoad(nxwStraight(Fr.pts[iF],q.E.pts[q.iT]),NRD_CLS.main,{keep:true,min:10,name:J.name+' junction road'});
      if(A){const yF=Fr.y[iF],m0=Math.ceil(14/NRD_STEP),m1=Math.ceil(16/NRD_STEP);A.pins.push({i0:0,i1:m0,f:()=>yF},{i0:A.n-1-m1,i1:A.n-1,f:()=>yB});
        A.nb=new Uint8Array(A.n);for(let i=0;i<A.n;i++)if(A.s[i]<16||A.len-A.s[i]<16)A.nb[i]=1;
        nxwJoin(A,0,Fr,iF).y=yF;nxwJoin(A,A.n-1,q.E,q.iT).y=yB;nrdProfile(A);NRD.roads.push(A);
        nxwSign(A,A.len-38,1,['EXPRESSWAY','TOLL']);}}
    // the toll plazas, and the signs on the expressway: 220 m before each exit, and at its gore
    for(const sg of [-1,1]){const {E,iP}=col[sg];NXW.plazas.push({E,i:iP,dir:sg,name:J.name,price:NXW_TOLL,ang:0,open:false,t:0,said:0,m:null});
      nxwSign(E,E.s[iP]-sg*45,sg,['NO','MOTORCYCLES'],NXW_RED);
      const s0=sc-sg*(NXW_LD+220);if(s0>30&&s0<X.len-30)nxwSign(X,s0,sg,[J.name.toUpperCase(),'EXIT 200 M']);
      let ig=-1;for(let i=0;i<E.n;i++){const k=sg>0?i:E.n-1-i,o=E.att.o[k];if(!isNaN(o)&&Math.abs(o)-S.hw-hX>3.4){ig=k;break;}}
      if(ig>=0){const o=E.att.o[ig],gap=Math.abs(o)-S.hw-hX,p=nxwAt(X,E.xs[ig]),off=sg*(hX+gap/2);NXW.signs.push(nxwSpec(p.x+p.nx*off,p.z+p.nz*off,p.y,sg,p,['EXIT','/'],NXW_BLUE,0.16));}}}}
// an expressway that lies over a free road (step R3, part 2: the Great Strait Bridge's upper deck): the free road with most
// of its points within 4 m of X's is its lower road; wherever X is within 22 m of it X is pinned NRD_DDY over it (so it
// stays up until it's clear of it at the ends, then comes down at its grade), and where it's within 4 m it's stacked over
// it (X.ovk: the lower road's point under each of X's, or -1): the lower deck hangs from it on struts, X's piers and towers
// carry both, X's cables, and the lower road has no towers or cables of its own (lowDeck)
function nxwDouble(X){let F=null,fn=0;for(const E of NRD.roads){if(E===X||E.C!==NRD_CLS.main)continue;let c=0;for(let i=0;i<X.n;i+=5){const q=nxwNearest(E,...X.pts[i]);if(Math.hypot(E.pts[q][0]-X.pts[i][0],E.pts[q][1]-X.pts[i][1])<4)c++;}if(c>fn){fn=c;F=E;}}
  if(!F||fn<20)return;X.lowRoad=F;F.lowDeck=X;X.ovk=new Int32Array(X.n).fill(-1);let q=nxwNearest(F,...X.pts[0]);
  for(let i=0;i<X.n;i++){const [x,z]=X.pts[i];let bd=1e18;for(let j=Math.max(0,q-60);j<Math.min(F.n,q+60);j++){const d=(F.pts[j][0]-x)**2+(F.pts[j][1]-z)**2;if(d<bd){bd=d;q=j;}}
    if(i%200===0){const j=nxwNearest(F,x,z);if((F.pts[j][0]-x)**2+(F.pts[j][1]-z)**2<bd){q=j;bd=(F.pts[j][0]-x)**2+(F.pts[j][1]-z)**2;}}  // (now and then the whole road, in case the cursor lost it)
    const d=Math.sqrt(bd);if(d<22){const k=q;X.pins.push({i0:i,i1:i,f:()=>F.y[k]+NRD_DDY});}if(d<4)X.ovk[i]=q;}}
// after the roads' bridges are worked out: the lower road's points an upper deck covers (F.uv: no lamps or piers of its own there)
function nxwDecks(){for(const X of NRD.roads){if(!X.ovk)continue;const F=X.lowRoad;F.uv=new Uint8Array(F.n);for(let i=0;i<X.n;i++){const q=X.ovk[i];if(q>=0&&X.bk[i])for(let k=Math.max(0,q-2);k<=Math.min(F.n-1,q+2);k++)F.uv[k]=1;}}}
// a sign beside road E at distance s along it, for traffic going way dir (+1 along it): on that traffic's right, facing it
function nxwSign(E,s,dir,lines,col=NXW_BLUE){if(s<5||s>E.len-5)return;const p=nxwAt(E,s),o=dir*(E.C.hw+E.C.sh+1.6);NXW.signs.push(nxwSpec(p.x+p.nx*o,p.z+p.nz*o,p.y,dir,p,lines,col,0.2));}
// (facing back along the way its traffic comes: the road's direction is (nz, -nx) from its right (nx, nz))
function nxwSpec(x,z,y,dir,p,lines,col,c){const tx=p.nz,tz=-p.nx;return {x,z,y,fx:-tx*dir,fz:-tz*dir,lines,col,c,key:wrapCX(Math.floor(x/CH))+','+wrapCZ(Math.floor(z/CH))};}

// a tile's plazas and signs (nrdDraw): v world -> the tile's coordinates, wq a face wound to face n on P
function nxwDraw(key,P,G,boxes,hl,gl,v,wq){
  for(const Z of NXW.plazas){const E=Z.E,i=Z.i,[x,z]=E.pts[i];if(wrapCX(Math.floor(x/CH))+','+wrapCZ(Math.floor(z/CH))!==key)continue;nxwPlaza(Z,P,G,boxes,hl,gl,v,wq);}
  for(const S of NXW.signs)if(S.key===key)nxwBoard(S,P,G,boxes,v,wq);}
// (a face on builder B wound to face n)
function nxwQ(B,q,n,col){const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
  if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)q=[q[0],q[3],q[2],q[1]];B.quad(q,n,col);}
// a board: a panel on two posts, white letters (lit at night: on G) facing (fx, fz); c the letters' cell size
function nxwBoard(S,P,G,boxes,v,wq){const {x,z,fx,fz,lines,c}=S,rx=-fz,rz=fx,wOf=s=>[...s].reduce((a,ch)=>a+(HWS_ARROW[ch]?6:4),0)-1;
  const cols=Math.max(...lines.map(wOf)),W=(cols+4)*c,H=(lines.length*5+(lines.length-1)*2.5+4)*c,yb=S.y+NRD_Y+2.3,y1=yb+H;
  nrdObox(wq,v,x,z,rx,rz,W/2,0.05,yb,y1,0x8a9099,true);  // (the board: grey, its face in its colour)
  {const cx=x+fx*0.055,cz=z+fz*0.055;nxwQ(P,[v(cx-rx*W/2,yb,cz-rz*W/2),v(cx+rx*W/2,yb,cz+rz*W/2),v(cx+rx*W/2,y1,cz+rz*W/2),v(cx-rx*W/2,y1,cz-rz*W/2)],[fx,0,fz],S.col);}
  for(const sd of [-1,1]){const px=x+rx*sd*(W/2-0.3)-fx*0.12,pz=z+rz*sd*(W/2-0.3)-fz*0.12,[lx,,lz]=v(px,0,pz);P.cyl(lx,S.y,lz,0.07,y1-S.y-0.1,0x8a9099,6);}
  boxes.push(oBoxMake(x,z,Math.atan2(-rz,rx),W/2,0.15,y1,S.y-0.5));
  const fr=(a,y0,y1b,u)=>{const cx=x+rx*a+fx*0.07,cz=z+rz*a+fz*0.07,q=[v(cx-rx*u,y0,cz-rz*u),v(cx+rx*u,y0,cz+rz*u),v(cx+rx*u,y1b,cz+rz*u),v(cx-rx*u,y1b,cz-rz*u)];nxwQ(G,q,[fx,0,fz],NXW_WHITE);};
  fr(0,y1-0.6*c,y1-0.25*c,W/2-0.3*c);fr(0,yb+0.25*c,yb+0.6*c,W/2-0.3*c);fr(-W/2+0.45*c,yb+0.25*c,y1-0.25*c,0.18*c);fr(W/2-0.45*c,yb+0.25*c,y1-0.25*c,0.18*c);
  lines.forEach((s,li)=>{const top=y1-2*c-li*7.5*c;let a=-wOf(s)*c/2;
    for(const ch of s){const g=HWS_ARROW[ch]||AGLYPH[ch],n=HWS_ARROW[ch]?5:3;
      if(g)for(let r=0;r<5;r++){let run=-1;for(let k=0;k<=n;k++){const on=k<n&&g[r*n+k]==='1';if(on&&run<0)run=k;if(!on&&run>=0){fr(-(a+(run+k)/2*c),top-(r+1)*c,top-r*c,(k-run)*c/2);run=-1;}}}
      a+=(n+1)*c;}});}
// a toll plaza (nxwDraw): Z.E the slip road, Z.i where its barrier is, Z.dir the way its traffic goes. A raised island
// on the traffic's left with the booth (lit windows), the barrier's post, a canopy over the lane on four posts with
// TOLL in lights on both faces and lamps under it, guard rails both sides (solid) so you can't drive round
function nxwPlaza(Z,P,G,boxes,hl,gl,v,wq){const E=Z.E,i=Z.i,[x,z]=E.pts[i],[nx,nz]=E.nrm[i],d=Z.dir,ux=nz*d,uz=-nx*d,rx=-uz,rz=ux,y=E.y[i]+NRD_Y,hw=E.C.hw,sh=hw+E.C.sh;
  const at=(a,b)=>[x+ux*a+rx*b,z+uz*a+rz*b];  // (a along the traffic's way, b to its right)
  {const [cx,cz]=at(-3,-(hw+1.0));nrdObox(wq,v,cx,cz,ux,uz,9,0.9,y-0.3,y+0.2,0xb9b4aa);}  // (the island)
  {const [cx,cz]=at(-2.2,-(hw+1.0));nrdObox(wq,v,cx,cz,ux,uz,1.3,0.75,y+0.2,y+2.7,0xe8e4da);nrdObox(wq,v,cx,cz,ux,uz,1.35,0.8,y+2.7,y+2.9,NXW_BLUE);boxes.push(oBoxMake(cx,cz,Math.atan2(-uz,ux),9,0.9,y+2.9,y-1));
    const [gx,,gz]=v(cx+rx*0.78,0,cz+rz*0.78);G.box(gx,y+1.3,gz,0.08,0.9,1.6,0xfff0c8);}  // (the booth and its lit window toward the lane)
  {const [cx,cz]=at(0,-(hw+0.35)),[lx2,,lz2]=v(cx,0,cz);P.cyl(lx2,y+0.2,lz2,0.18,0.85,0xd8d5cd,8);}  // (the arm's post)
  // the canopy
  const ch=5.6,cw0=-(hw+2.2),cw1=hw+1.8;
  for(const a of [-6,6])for(const b of [-(hw+1.4),hw+1.3]){const [cx,cz]=at(a,b),[px,,pz]=v(cx,0,cz);P.cyl(px,y-0.2,pz,0.22,ch+0.2,0xd8d5cd,10);boxes.push([cx-0.25,cz-0.25,cx+0.25,cz+0.25,y+ch,y-1]);}
  {const [cx,cz]=at(0,(cw0+cw1)/2);nrdObox(wq,v,cx,cz,ux,uz,7.5,(cw1-cw0)/2,y+ch,y+ch+0.8,0xeeeeee);
    const nn=P.n,q=(a,b)=>{const [px,pz]=at(a,b);return v(px,y+ch-0.001,pz);};nxwQ(P,[q(-7.5,cw0),q(7.5,cw0),q(7.5,cw1),q(-7.5,cw1)],[0,-1,0],0xdcdad4);const m=nn.length;for(let e=0;e<4;e++){nn[m-12+e*3]=0;nn[m-11+e*3]=1;nn[m-10+e*3]=0;}  // (its underside, lit as if facing up)
    for(const a of [-3.5,3.5]){const [px,pz]=at(a,0),[gx,,gz]=v(px,0,pz);G.box(gx,y+ch-0.12,gz,0.8,0.1,0.8,0xfff4dc);hl.push(px,y+ch-0.2,pz,16,0.45);gl.push(px,y+ch-0.2,pz,1.2,1,0.95,0.85);}
    // (TOLL in lights along both faces)
    for(const sd of [-1,1]){const fxx=ux*sd,fzz=uz*sd,c=0.14,str='TOLL';let a=-(str.length*4-1)*c/2;const [ox,oz]=at(sd*7.56,(cw0+cw1)/2);
      for(const chr of str){const g=AGLYPH[chr];for(let r=0;r<5;r++)for(let k=0;k<3;k++)if(g[r*3+k]==='1'){const off=(a+(k+0.5)*c)*-sd,px=ox+rx*off,pz=oz+rz*off,yy=y+ch+0.75-(r+1)*c;
          const q=[v(px-rx*c/2,yy,pz-rz*c/2),v(px+rx*c/2,yy,pz+rz*c/2),v(px+rx*c/2,yy+c*0.9,pz+rz*c/2),v(px-rx*c/2,yy+c*0.9,pz-rz*c/2)];nxwQ(G,q,[fxx,0,fzz],0xffd040);}
        a+=4*c;}}}
  // guard rails: a steel rail on posts each side from 30 m before to 12 m after the barrier (solid)
  for(const b of [-(sh+1.2),sh+0.3]){const k0=clamp(i-15*d,0,E.n-1),k1=clamp(i+6*d,0,E.n-1),lo=Math.min(k0,k1),hi=Math.max(k0,k1),sgn=Math.sign(b)*d;
    for(let k=lo;k<hi;k++){const p=(kk,h)=>v(E.pts[kk][0]+E.nrm[kk][0]*sgn*Math.abs(b),E.y[kk]+NRD_Y+h,E.pts[kk][1]+E.nrm[kk][1]*sgn*Math.abs(b)),n=[E.nrm[k][0]*sgn,0,E.nrm[k][1]*sgn];
      for(const sd of [-1,1])nxwQ(P,[p(k,0.45),p(k+1,0.45),p(k+1,0.78),p(k,0.78)],[n[0]*sd,0,n[2]*sd],NRD_STEEL);
      if(k%2===0){const [px,,pz]=p(k,0);P.cyl(px,E.y[k]+NRD_Y-0.2,pz,0.06,0.95,0x6b737d,5);}
      if(k%4===0){const j=Math.min(k+4,hi),[ax,az]=E.pts[k],[bx,bz]=E.pts[j],o=sgn*Math.abs(b);boxes.push(oBoxMake((ax+bx)/2+E.nrm[k][0]*o,(az+bz)/2+E.nrm[k][1]*o,Math.atan2(-(bz-az),bx-ax),Math.hypot(bx-ax,bz-az)/2+0.1,0.2,E.y[k]+NRD_Y+0.9,E.y[k]-1));}}}
}

// the barrier arms: a mesh each while you're within 300 m; down until a car stops at it and pays
function nxwArm(Z){const E=Z.E,i=Z.i,[x,z]=E.pts[i],[nx,nz]=E.nrm[i],d=Z.dir,ux=nz*d,uz=-nx*d,rx=-uz,rz=ux,hw=E.C.hw,L=2*hw+0.6;
  Z.x=x;Z.z=z;Z.y=E.y[i]+NRD_Y;Z.ux=ux;Z.uz=uz;Z.rx=rx;Z.rz=rz;Z.L=L;
  const B=new GB();for(let a=0;a<L;a+=0.8)B.box(a+Math.min(0.8,L-a)/2,-0.06,0,Math.min(0.8,L-a),0.12,0.12,((a/0.8)|0)%2?NXW_WHITE:NXW_RED);
  const m=meshOf(B,propMat,true),g=new THREE.Group();g.add(m);g.position.set(x-rx*(hw+0.35),Z.y+1.05,z-rz*(hw+0.35));g.rotation.y=Math.atan2(-rz,rx);  // (its +x across the lane, to the traffic's right)
  return g;}
function updateTolls(dt){if(!NXW.plazas.length)return;const c=player.car,px=player.x,pz=player.z;
  for(const Z of NXW.plazas){const E=Z.E,[x,z]=E.pts[Z.i],far=Math.hypot(px-x,pz-z)>300;if(Z.tq>0)Z.tq-=dt;  // (Z.tq: lifted for a traffic car that has paid, js/nwtraffic.js)
    if(far){if(Z.m)Z.m.visible=false;continue;}
    if(!Z.m){Z.m=nxwArm(Z);scene.add(Z.m);}Z.m.visible=true;
    let near=false;
    if(c){const ox=c.obj.position.x-Z.x,oz=c.obj.position.z-Z.z,a=ox*Z.ux+oz*Z.uz,b=ox*Z.rx+oz*Z.rz,now=performance.now();
      if(Math.abs(b)<E.C.hw+2&&a>-60&&a<6)near=true;
      if(!Z.open&&Math.abs(b)<E.C.hw+2){
        if(a>-60&&a<-25&&now-Z.said>15000){Z.said=now;toast(c.T.bike?'Two-wheelers are not allowed on the expressway.':'Toll ahead: '+money(Z.price)+'. Stop at the barrier to pay.');}
        if(a>-14&&a<0.5&&Math.abs(c.v)<4){
          if(c.T.bike){if(now-Z.said>6000){Z.said=now;toast('Two-wheelers are not allowed on the expressway. The barrier stays down.');}}
          else if(WALLET.cash+1e-9<Z.price){if(now-Z.said>6000){Z.said=now;toast("You haven't got the toll ("+money(Z.price)+').');}}
          else{WALLET.cash=Math.round((WALLET.cash-Z.price)*100)/100;walletSave();Z.open=true;Z.t=0;toast('Toll paid: '+money(Z.price)+' · you have '+money(WALLET.cash)+' left. Have a good journey.');}}}
      if(Z.open&&a>5)Z.t+=dt;}
    if(Z.open&&(!near||Z.t>1.5)){Z.open=false;}
    Z.ang+=clamp((Z.open||Z.tq>0?1.45:0)-Z.ang,-dt*1.6,dt*1.6);Z.m.rotation.z=0;Z.m.children[0].rotation.z=Z.ang;}}
// the arms that are down, near (x, z): solid (gatherBoxes)
function tollBoxes(x,z){const out=[];for(const Z of NXW.plazas){if(Z.ang>0.9||Z.x===undefined||Math.abs(x-Z.x)>40||Math.abs(z-Z.z)>40)continue;
  const mx=Z.x+Z.rx*0.3,mz=Z.z+Z.rz*0.3;out.push(oBoxMake(mx,mz,Math.atan2(-Z.rz,Z.rx),Z.L/2+0.6,0.2,Z.y+1.3,Z.y-1));}return out;}
export {nxwDouble,nxwDecks,NXW_GJ,NXW_JUNCS,NXW_OC,NXW_LD,NXW_LT,NXW_CLR,NXW_PLZ,NXW_TOLL,NXW,NXW_BLUE,NXW_WHITE,NXW_RED,nxwAt,nxwResample,nxwStraight,
  nxwNearest,nxwJoin,nxwLevel,nxwLayout,nxwSign,nxwSpec,nxwDraw,nxwQ,nxwBoard,nxwPlaza,nxwArm,updateTolls,tollBoxes};

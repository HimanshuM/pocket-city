/* ---------- the new world's cities: buildings ---------- */
import {BCOLS,BRICK_COLS,CAR_COLS,CONT_COLS,GLASS_COLS,GREENS,PALS,clamp,hash2,pick,rng,shade} from './util.js';
import {NW} from './nwplan.js';
import {nwBuilt} from './nwworld.js';
import {nwPlace} from './nwregion.js';
import {shrub} from './world.js';
import {roofKit} from './details.js';
import {bakeCar,sceneryCarType} from './cars.js';
import {bldTrim} from './trim.js';
import {bldFront} from './fronts.js';
import {TK_FENCE,TK_Y,tkBound,tkPal,tkTree} from './townkit.js';
import {nwH} from './nwland.js';
import {NRD,NRD_CLS,NRD_PVH,NRD_STEP,NRD_Y,nrdCornerAt,nrdJs,nrdNear,nrdPt} from './nwroads.js';
import {nxwQ} from './nwxway.js';
import {NTW_DMIN,ntwAddPlot,ntwFrame,ntwOff,ntwOver,ntwSteps} from './nwtown.js';
import {NCY,ncyNear} from './nwcity.js';
import {ncsPlots,nstKeep,nstPlots,twFrame} from './index.js';  // (files loaded later: index.js runs every module in order)
// Step P4, part 1 of docs/new-world-build.md: a city's buildings. Once its roads are made (js/nwcity.js, ncyJob), every
// side of every city road is filled with plots (ncbPlots, a step at a time inside the city's job), each in a frame of its
// own like a town's (js/nwtown.js: the same levelling, ntwLevel; the same per-tile building, ntwBuild; the same kit,
// ntwKit), by district:
//  - the old town (within NCB_OLD of the market) and the market square: shop-houses of three or four floors, nearly all
//    shops on its main roads;
//  - the main roads (avenues) out to the outer ring: shop-houses of two or three floors;
//  - other streets in a belt round the old town (to NCB_MID): town houses of three or four floors straight on the pavement,
//    a shop now and then; out to the outer ring: terraces and cottages, no gaps; beyond it: semis, villas, cottages;
//  - by the docks (the plan's DOCKS): works, warehouses behind a yard (ncbWorks).
// (Districts since 2026-12-17, the owner: the city felt like a town spread out, with the same buildings everywhere. Now, by
// how far a plot is from the market (d) and what the plan says is there (nwBuilt): the old core (NCB_CORE) of old shop-
// houses; downtown (NCB_CBD, or the plan's downtown) of towers: offices, hotels, department stores and flats (ncbTower),
// tallest near the core; a ring of apartment blocks (NCB_MID: 'block', ncbTower too) with town houses between; terraces
// and suburbs beyond; industry (ncbWorks: warehouses, factories, tanks, yards) by the docks and on the outskirts along the
// railways and the expressway (NCB_IND of their line, beyond NCB_INDR).)
// (Denser since 2026-12-17, the owner: the city felt sparse. Plots run up to a junction's corners and NCB_CLR from another
// road's pavement.)
// A plot reaches back only half way to the road behind it (nrdNear), its sides to the next road's pavement (a corner's
// plots meet: the later one shallower), never the river valleys, parks, the station, the
// airport, the castle (the grower's raster: js/nwstreets.js), so no plot reaches into another road's.

const NCB_CLR=2,NCB_OLD=600,NCB_MID=850,NCB_OUT=1150,NCB_DMAX=46,NCB_SHOP=17,NCB_GAP=0.6;
const NCB_CORE=230,NCB_CBD=720,NCB_BLK=1100,NCB_IND=150,NCB_INDR=1050,NCB_TWD=56;
const B_WATER=2,B_OUT=3,B_SITE=4,B_LINE=5;  // (the grower's raster's barriers: js/nwstreets.js)

// the plots of city C (from ncyJob, after its roads): into NTW's grids (levelling and tiles), with T a town-like record
function* ncbPlots(C){const t0=performance.now(),G=C.G.raster,pl=nwPlace(C.P.x,C.P.z),look=pl&&pl.island,L0=NW.LOOKS[look]||{},P0=PALS[L0.pal||'std']||PALS.std;
  const T={name:C.name,city:true,R:0,x:C.P.x,z:C.P.z,look,plots:[],pwhy:{},pal:Object.assign(tkPal({pal:L0.pal||'std'}),{house:P0.house,roofs:P0.roof,bcol:P0.b,tall:P0.tall,fac:P0.fac})};C.T=T;
  const why=T.pwhy,W1=(k,m)=>{why[k]=(why[k]||0)+m;},r=rng(hash2(Math.round(C.P.x),Math.round(C.P.z))^0xc17b);
  const bar=(x,z)=>{const k=G.cell(x,z);if(k<0)return true;const v=G.bar[k];return v===B_WATER||v===B_OUT||v===B_SITE||v===B_LINE||nstKeep(x,z);};  // (and a station's hall and forecourt: js/nwstation.js)
  // (is a point E's to build on: in the city, off the barriers, off every road's verge (E's own only in front), out of the junctions' corners;
  // with vor, also nearer E than any other road: a plot reaches back only as far as half way to the road behind it)
  let no='';const ok=(x,z,E,front,m,vor)=>{if(bar(x,z)){no='bar';return false;}const q=nrdNear(x,z);
    if(q){if(q.N){if(Math.hypot(x-q.N.x,z-q.N.z)<q.C.rt+q.C.sh+(m??1.5)){no='ring';return false;}}
      else if(q.E!==E){if(vor&&!front){no='other';return false;}const w=q.C.hw+Math.max(q.C.sh,q.E.pv[q.sg>0?1:0][q.i]);if(q.d<w+(m??1.2)){no='verge';return false;}}
      else if(!front&&q.d<q.C.hw+Math.max(q.C.sh,q.E.pv[q.sg>0?1:0][q.i])){no='own';return false;}}
    for(const J of nrdJs(x,z))if(J.pave&&Math.abs(x-J.x)<J.R+1&&Math.abs(z-J.z)<J.R+1&&nrdCornerAt(J,x,z)!==null){no='corner';return false;}
    return true;};
  // (how far each raster cell is from a railway or the expressway: a chamfer pass each way, for the outskirts' industry)
  const rl=new Float32Array(G.nx*G.nz);for(let q=0;q<rl.length;q++)rl[q]=G.bar[q]===B_LINE?0:1e9;
  for(const pass of [0,1]){for(let jj=0;jj<G.nz;jj++){const j=pass?G.nz-1-jj:jj;for(let ii=0;ii<G.nx;ii++){const i=pass?G.nx-1-ii:ii,q=j*G.nx+i,sg=pass?1:-1;let v=rl[q];
      if(i+sg>=0&&i+sg<G.nx)v=Math.min(v,rl[q+sg]+G.C);if(j+sg>=0&&j+sg<G.nz){v=Math.min(v,rl[q+sg*G.nx]+G.C);if(i+sg>=0&&i+sg<G.nx)v=Math.min(v,rl[q+sg*G.nx+sg]+G.C*1.414);if(i-sg>=0&&i-sg<G.nx)v=Math.min(v,rl[q+sg*G.nx-sg]+G.C*1.414);}rl[q]=v;}}yield 'rail distance';}
  const railD=(x,z)=>{const q=G.cell(x,z);return q<0?1e9:rl[q];};
  const pg=new Map(),pkey=(x,z)=>Math.floor(x/24)*100003+Math.floor(z/24);
  const clash=Q=>{for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(const P of pg.get(pkey(Q.x+dx*24,Q.z+dz*24))||[])if(ntwOver(P,Q))return true;return false;};
  let ty=performance.now();const roads=NRD.roads.filter(E=>E.city===C.name||(E.cityR&&E.cityR.name===C.name));let n=0;
  for(const E of roads)for(const sg of [-1,1]){const si=sg>0?1:0,bad=[],  // (no stretch kept clear round a junction's corners: the checks against other roads' pavements (ok) do it, NCB_CLR)
    av=E.C===NRD_CLS.avenue||!!E.cityR,sq=E.kind==='square';
    const s0=Math.max(0,E.t0+2),s1=Math.min(E.len,E.t1-2);let s=s0+r()*4,num=1+Math.floor(r()*8)*2,wcap=1e9;  // (wcap: after a plot too shallow at this width, a narrower one is tried at the same place)
    while(s<s1-6){if(performance.now()-ty>4){yield 'plots';ty=performance.now();}
      const pv=E.pv[si][Math.min(E.n-1,Math.round(s/NRD_STEP))];if(!(pv>0)){s+=4;continue;}const W=E.C.hw+pv+0.1;
      // (what it is: by how far from the market, the road, the docks)
      const [cx,cz]=ntwOff(E,s,W+8,sg),d=Math.hypot(cx-T.x,cz-T.z),nb=nwBuilt(cx,cz),dock=nb.docks>0.5;
      const zone=dock?'ind':sq||d<NCB_CORE?'core':d<NCB_CBD||nb.downtown>0.4?'cbd':d>NCB_INDR&&railD(cx,cz)<NCB_IND?'ind':d<NCB_BLK?'inner':'out';
      const town=zone==='inner'&&!av&&r()<0.45;  // (town houses on the pavement between the apartment blocks, a shop now and then)
      const kind=zone==='ind'?'works':zone==='core'||(zone==='cbd'&&r()<0.12)||town||av&&d<NCB_OUT&&zone!=='cbd'&&zone!=='inner'?'shops':zone==='cbd'||zone==='inner'?'tower':'homes';
      const g=Math.abs(nrdPt(E,Math.min(s1,s+8)).y-nrdPt(E,s).y)/8;
      let w0=kind==='works'?28+Math.floor(r()*7)*4:kind==='tower'?Math.round(clamp(Math.min((zone==='cbd'?16:14)+r()*(zone==='cbd'?24:14),1.1/Math.max(g,0.01)),12,40)/4)*4:Math.round(clamp(kind==='shops'?Math.min(8+r()*12,0.9/Math.max(g,0.01)):8+r()*16,8,24)/4)*4,w=Math.min(w0,wcap);wcap=1e9;
      let F=null;
      for(;w>=8;w-=4){if(s+w>s1||bad.some(([p,q])=>s+w>p&&s<q))continue;const a=ntwOff(E,s,W,sg),b=ntwOff(E,s+w,W,sg),m=ntwOff(E,s+w/2,W,sg),ch=Math.hypot(b[0]-a[0],b[1]-a[1]);
        const dev=Math.abs((m[0]-(a[0]+b[0])/2)*(b[1]-a[1])-(m[1]-(a[1]+b[1])/2)*(b[0]-a[0]))/ch;if(dev>0.7)continue;F=ntwFrame(a,b,sg,E,s+w/2,nrdPt(E,s+w/2).y+NRD_Y+NRD_PVH-0.02);break;}
      if(!F){const nb=bad.find(([p,q])=>s+8>p&&s<q);W1(nb?'junction':'bend',nb?nb[1]+0.5-s:3);s=nb?nb[1]+0.5:s+3;continue;}
      if(!ok(F.x+F.nx*2,F.z+F.nz*2,E,false,NCB_CLR)){W1('front:'+no,4);s+=4;continue;}
      // (its depth: as far back as the ground is E's, along three lines straight back; at most NCB_DMAX, a shop's NCB_SHOP)
      const cap=kind==='shops'?(zone==='core'||zone==='cbd'?NCB_SHOP+8:NCB_SHOP):kind==='works'?NCB_DMAX+24:kind==='tower'?(zone==='cbd'?NCB_TWD:40):NCB_DMAX;let dmax=cap+1;
      let dc=cap;  // (dc: how deep its middle line goes: if that's enough, a narrower plot may fit where this one doesn't)
      for(const t of [0,-0.9,0.9]){const at=v=>ok(F.x+F.ux*t*F.hu+F.nx*v,F.z+F.uz*t*F.hu+F.nz*v,E,false,NCB_CLR,t===0);
        for(let v=2;v<dmax;v+=4)if(!at(v)){const nw=no;let e=Math.max(2,v-4);while(e<v&&at(e+1))e++;if(t===0)dc=e-1;if(e<dmax){dmax=e;F.no=nw;}break;}
        if(t===0&&dc<NTW_DMIN)break;}
      F.dep=Math.min(cap,dmax-1);
      if(F.dep<NTW_DMIN)W1('back:'+F.no,3);else{for(const t of [0.98,-0.98])for(let v=1;v<F.dep;v+=3)if(!ok(F.x+F.ux*t*F.hu+F.nx*v,F.z+F.uz*t*F.hu+F.nz*v,E,v<1.5)){F.dep=Math.min(F.dep,v-2);break;}
        if(F.dep<NTW_DMIN)W1('side:'+no,3);else if(clash(F)){const hi=F.dep;F.dep=NTW_DMIN;if(clash(F)){F.dep=0;W1('clash',3);}  // (the deepest that clashes with no plot laid already, halving)
          else{let lo=NTW_DMIN,h2=hi;while(h2-lo>1.5){const m=lo+Math.max(2,Math.floor((h2-lo)/4)*2);if(m>=h2)break;F.dep=m;if(clash(F))h2=m;else lo=m;}F.dep=lo;}}}
      if(F.dep<NTW_DMIN){if(w>(kind==='works'?20:8)&&dc>=NTW_DMIN){wcap=w-4;continue;}s+=3;continue;}
      // (its banks: at most 3 m, less where it isn't E's; the pavement's height at each end of its front)
      {const clr=(px,pz,dx,dz)=>{for(let v=0.5;v<=3;v+=1.25)if(!ok(px+dx*v,pz+dz*v,E,false,6.5))return Math.max(0,v-1.25);return 3;};
        F.bk=[-1,1].map(sd=>Math.min(...[2,F.dep*0.5,F.dep-1].map(v=>clr(F.x+F.ux*sd*F.hu+F.nx*v,F.z+F.uz*sd*F.hu+F.nz*v,F.ux*sd,F.uz*sd))));
        F.bb=Math.min(...[-0.9,0,0.9].map(t=>clr(F.x+F.ux*t*F.hu+F.nx*F.dep,F.z+F.uz*t*F.hu+F.nz*F.dep,F.nx,F.nz)));
        F.ya=nrdPt(E,s).y+NRD_Y+NRD_PVH-0.04;F.yb=nrdPt(E,s+w).y+NRD_Y+NRD_PVH-0.04;}
      Object.assign(F,{kind,zone,E,sg,s,w,seed:Math.floor(r()*1e9),num,near:d<NCB_OUT});
      if(kind==='shops'){F.ps=town?0.15:sq||av||zone==='cbd'?0.9:0.6;F.fl=zone==='cbd'?[4,5]:sq||town||zone==='core'?[3,4]:d<NCB_OLD?[3,4]:[2,3];}
      if(kind==='tower')ncbTowerPlan(F,zone,d,av,r);
      if(kind==='works')F.wk=pick(['shed','shed','factory','factory','tanks','yard'],r);
      num+=Math.round(w/4)*2;if(kind==='homes')ntwSteps(F);
      T.plots.push(F);{const k=pkey(F.x,F.z);let L=pg.get(k);if(!L)pg.set(k,L=[]);L.push(F);}
      W1('built',w);s+=w+NCB_GAP+(kind==='homes'&&d>=NCB_OUT?r()*2.5:0);}}
  // (what's left between the plots: backland, by district)
  const zoneAt=(x,z)=>{const d=Math.hypot(x-T.x,z-T.z),nb=nwBuilt(x,z);return nb.docks>0.5?'ind':d<NCB_CORE?'core':d<NCB_CBD||nb.downtown>0.4?'cbd':d>NCB_INDR&&railD(x,z)<NCB_IND?'ind':d<NCB_BLK?'inner':'out';};
  T.zoneAt=zoneAt;  // (also for how busy the streets are: ncbBusy)
  T.msPlots=performance.now()-t0;yield* ncbBackland(T,G,bar,pg,pkey,zoneAt,r);T.msBack=performance.now()-t0-T.msPlots;
  nstPlots(C,T);ncsPlots(C,T);  // (the station's hall and forecourt, the castle's pieces, laid out before: js/nwstation.js, js/nwcastle.js)
  yield 'plots';for(let i=0;i<T.plots.length;i++){ntwAddPlot(T.plots[i],T);if(i%200===199)yield 'plot grids';}
  T.ms=performance.now()-t0;}

/* ---------- downtown and the apartment blocks ---------- */
// what a tower plot F is (from ncbPlots): its use, floors and setback. Downtown (zone 'cbd') the tallest stand nearest the
// core (t 0 at NCB_CORE, 1 at NCB_CBD); a few are landmarks half as tall again; offices, flats, hotels, department stores.
// The ring of apartment blocks (zone 'inner'): flats of four to seven floors, shops under them on the main roads.
function ncbTowerPlan(F,zone,d,av,r){
  if(zone==='cbd'){const t=clamp((d-NCB_CORE)/(NCB_CBD-NCB_CORE),0,1),top=26-19*t,q=r();
    F.use=F.w>=28&&q<0.14?'store':q<0.6?'office':q<0.68?'hotel':'flats';
    let fl=Math.round(top*(0.4+r()*0.75));if(r()<0.06)fl=Math.round(fl*1.5);
    if(F.use==='store')fl=4+Math.floor(r()*3);F.fl=clamp(fl,5,Math.max(5,Math.min(38,Math.round(F.w*1.1))));  // (a narrow plot: not a needle)
    F.sb=F.use==='office'&&F.fl>12&&F.dep>=24&&r()<0.45?4+Math.floor(r()*4):0;}  // (a tall office sometimes stands back behind a plaza)
  else{F.use=av||r()<0.15?'flats-shops':'flats';F.fl=4+Math.floor(r()*(av?4:3));F.sb=av?0:r()<0.5?2.5:0;}}

const NCB_FAC={office:['glass','glass','ribbon','deco','glass','classic'],hotel:['deco','classic','glass'],store:['classic','deco','brick'],
  flats:['brick','brick','classic','ribbon','deco'],'flats-shops':['brick','brick','classic','ribbon']};
// a stand-in for a block's record, for the old city's pieces (shopfronts, ledges, roofs: js/fronts.js, js/trim.js, js/details.js)
// built inside a frame of their own: their random rolls from (sx, sz), their solids, adverts and lamps dropped (wrong place)
const ncbShim=(k,sx,sz)=>({B:k.B,P:k.P,G:k.G,ox:sx,oz:sz,boxes:[],hlamps:[],ads:[],keep:null,r:k.r,type:'city'});

/* a tower or block on plot P in the town kit's frame (u along its front, v toward the street, its front at v 0): the
   building from v -sb back, as wide as the plot, a wall style by its use, its ground floor of its own (bldFront: shopfronts,
   an office lobby, a doorway to flats), ledges and balconies (bldTrim), a narrower top on tall ones, things on the roof
   (roofKit); a plaza in front if it stands back, a car park behind if there's room */
function ncbTower(K,P,o){const {r,k}=K,L=P.w-0.2,sb=P.sb||0,fl=P.fl,use=P.use,h=fl*3.5;
  const D=clamp(P.dep-sb-(P.dep-sb>34?8:0.5),10,Math.max(10,P.dep-sb)),vc=-sb-D/2;
  const fs=pick(NCB_FAC[use]||NCB_FAC.flats,r),col=fs==='glass'?pick(GLASS_COLS,r):fs==='brick'?pick(BRICK_COLS,r):pick(o.bcol||BCOLS,r);
  const kind=use==='office'?'office':use==='flats'?'apartment':'shop';
  const dr=K.door(0,-sb,kind);const [sx,sz]=K.W(0,vc),kk=ncbShim(k,k.ox+sx,k.oz+sz);
  // (the stone under it where the pavement falls away along its front)
  const drop=Math.abs((P.ya??P.y)-(P.yb??P.y))+0.4;K.P.box(0,TK_Y-drop,vc,L,drop,D,0x8d877c);
  let top=TK_Y+h+0.45,tier=null,rw=D,rd=L;
  // (built along the frame's own x, which faces the street: so the old pieces' door wall, +x, is the front)
  twFrame([K.B,K.P,K.G],0,vc,-Math.PI/2,()=>{
    K.B.box(0,TK_Y,0,D,h,L,col,fs);K.P.box(0,TK_Y+h,0,D+0.3,0.45,L+0.3,shade(col,0.82));
    if(fl>11&&r()<0.6){const w2=D*(0.5+r()*0.25),d2=L*(0.5+r()*0.25),f2=Math.max(2,Math.round(fl*(0.2+r()*0.3))),x2=-(D-w2)/2*r();
      K.B.box(x2,top,0,w2,f2*3.5,d2,shade(col,1.06),fs);top+=f2*3.5;K.P.box(x2,top,0,w2+0.3,0.4,d2+0.3,shade(col,0.82));top+=0.4;tier=[w2,d2,top];rw=w2;rd=d2;
      if(fl>20&&r()<0.5){K.P.tube(x2,top,0,x2,top+8+r()*10,0,0.35,0.06,0xc8ccd2,6);}}  // (a spire on the tallest)
    if(dr)bldFront(kk,0,0,D,L,fl,fs,col,dr);
    roofKit(kk,tier?-(D-rw)/2*0:0,0,rw,rd,top,fl,fs);
    bldTrim(kk,0,0,D,L,TK_Y,fl,fs,col,{kind,front:0,faces:[0],tier,f0:kind==='shop'?2:1,seed:[k.ox+sx,k.oz+sz]});});
  K.sol(0,vc,L/2,D/2,top);
  if(sb>0)K.P.box(0,TK_Y,-sb/2,L,0.05,sb,0xc9c2b4);  // (paved up to the pavement: a forecourt, or a plaza with trees in planters)
  if(sb>=3)for(const u of [-L/2+2.5,L/2-2.5]){K.P.box(u,TK_Y,-sb/2,1.8,0.5,1.8,0x8d877c);tkTree(K,u,-sb/2,0.85);}
  const back=P.dep-sb-D;if(back>=7){const vb=-sb-D-back/2;K.P.box(0,TK_Y,vb,L,0.04,back-0.6,0x55585f);  // (a car park behind)
    for(let u=-L/2+1.6;u<L/2-1.2;u+=2.7)if(r()<0.55)bakeCar(K.P,sceneryCarType(r()),pick(CAR_COLS,r),u,TK_Y,vb,r()<0.5?0:Math.PI);}}

// how busy a city's streets are round (x, z), by district: the people on the pavements (js/nwfolk.js) and the cars (js/nwtraffic.js)
const NCB_BUSY={core:2,cbd:1.8,inner:1.3,out:0.8,ind:0.45};
function ncbBusy(x,z){for(const C of NCY.cities.values())if(C.state==='built'&&C.T&&C.T.zoneAt&&ncyNear(C,x,z,0))return NCB_BUSY[C.T.zoneAt(x,z)]??1;return 1;}

/* ---------- backland ---------- */
// the ground left between a city's plots (from ncbPlots, after them): the grower's raster's free 8 m cells NCB_BKM clear of
// every plot, road, pavement and junction, gathered greedily into rectangles of 2 to NCB_BKN cells a side (square to the
// world), each a plot of kind 'back' (P.bf: banked all round, ntwLevel) with what's there by district (P.what):
// downtown car parks and plazas; between the apartment blocks car parks, lock-up garages and courtyard gardens; in the
// suburbs allotments and copses; in industry storage yards
const NCB_BKM=4,NCB_BKN=6;
function* ncbBackland(T,G,bar,pg,pkey,zoneAt,r){const nx=G.nx,nz=G.nz,C8=G.C,free=new Uint8Array(nx*nz);let n=0,nb=0;
  const inPlot=(x,z)=>{for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const P of pg.get(pkey(x+dx*24,z+dz*24))||[]){const ex=x-P.x,ez=z-P.z,u=ex*P.ux+ez*P.uz,v=ex*P.nx+ez*P.nz;
    if(v>-NCB_BKM&&v<P.dep+NCB_BKM&&Math.abs(u)<P.hu+NCB_BKM)return true;}return false;};
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const q=j*nx+i,b=G.bar[q];if(b&&b!==1)continue;const x=G.X(i),z=G.Z(j);if(bar(x,z))continue;
    if(++n%1200===0)yield 'backland';
    const rq=nrdNear(x,z);if(rq&&rq.d<rq.C.hw+(rq.N?2:3.5)+NCB_BKM+C8/2)continue;
    if(nrdJs(x,z).some(J=>Math.hypot(x-J.x,z-J.z)<J.R+NCB_BKM+6))continue;
    if(inPlot(x,z))continue;free[q]=1;}
  for(let j=0;j<nz;j++){for(let i=0;i<nx;i++){if(!free[j*nx+i])continue;let w=1,h=1;
      while(w<NCB_BKN&&i+w<nx&&free[j*nx+i+w])w++;
      grow:while(h<NCB_BKN&&j+h<nz){for(let a=0;a<w;a++)if(!free[(j+h)*nx+i+a])break grow;h++;}
      for(let b=0;b<h;b++)for(let a=0;a<w;a++)free[(j+b)*nx+i+a]=0;
      if(w<2||h<2)continue;
      const W=w*C8,H=h*C8,x0=G.X(i)-C8/2,z0=G.Z(j)-C8/2,ys=[[0.1,0.1],[0.9,0.1],[0.5,0.5],[0.1,0.9],[0.9,0.9]].map(([a,c])=>nwH(x0+a*W,z0+c*H)),ymn=Math.min(...ys),ymx=Math.max(...ys);
      if(ymx-ymn>Math.max(2.5,0.12*Math.max(W,H)))continue;  // (too steep to level)
      const zone=zoneAt(x0+W/2,z0+H/2),q=r(),what=zone==='ind'?'yard':zone==='cbd'||zone==='core'?(q<0.7?'cars':'plaza'):zone==='inner'?(q<0.45?'cars':q<0.7?'garages':'court'):(q<0.45?'allot':q<0.6&&W*H>=1000?'pitch':'copse');
      const y=ys.reduce((a,b)=>a+b,0)/ys.length+0.05;
      T.plots.push({kind:'back',what,zone,x:x0+W/2,z:z0+0.4,nx:0,nz:1,ux:-1,uz:0,hu:W/2-0.4,dep:H-0.8,bf:true,bk:[3,3],bb:3,y,seed:Math.floor(r()*1e9),w:W});nb++;}
    if(j%20===19)yield 'backland';}
  T.back=nb;}

/* a backland plot P (the town kit's frame: u across, v from 0 back to -P.dep, which way is front doesn't matter) */
function ncbBack(K,P){const {r}=K,L=P.hu*2,D=P.dep,vc=-D/2,A=0x55585f;
  const tree=(u,v,s)=>tkTree(K,u,v,s);
  if(P.what==='cars'){K.P.box(0,TK_Y,vc,L,0.04,D,A);  // (a car park: rows of bays facing an aisle, a hedge round it, trees at the corners)
    for(let v0=-1;v0>-D+5;v0-=13){for(const side of [0,1]){const vr=v0-(side?7.5:0)-2.5;if(vr<-D+2.5)continue;
        for(let u=-L/2+2.6;u<L/2-1.6;u+=2.6){K.P.box(u-1.3,TK_Y+0.04,vr,0.1,0.01,5,0xe8e8e8);
          if(r()<0.65){const h=(side?0:Math.PI)+(r()-0.5)*0.06;bakeCar(K.P,sceneryCarType(r()),pick(CAR_COLS,r),u,TK_Y+0.04,vr,h);K.sol(u,vr,0.95,2.2,TK_Y+1.6);}}}}
    tkBound(K,-L/2,0,-L/2,-D,'hedge',0x3f6b35);tkBound(K,L/2,0,L/2,-D,'hedge',0x3f6b35);
    for(const [u,v] of [[-L/2+1.2,-1.2],[L/2-1.2,-D+1.2]])tree(u,v,0.9);}
  else if(P.what==='plaza'){K.P.box(0,TK_Y,vc,L,0.05,D,0xcfc6b5);  // (a pocket plaza: paving, trees in planters, a fountain or a sculpture)
    for(let u=-L/2+4;u<L/2-2;u+=8)for(let v=-4;v>-D+2;v-=8){if(Math.abs(u)<5&&Math.abs(v-vc)<5)continue;K.P.box(u,TK_Y,v,2,0.45,2,0x8d877c);tree(u,v,0.8);}
    if(r()<0.5){K.P.cyl(0,TK_Y,vc,3.2,0.6,0xcfc7b8,20);K.P.cyl(0,TK_Y+0.05,vc,2.7,0.6,0x4fb0d9,20);K.P.cyl(0,TK_Y,vc,0.4,2.4,0xcfc7b8,8);K.sol(0,vc,3.2,3.2,TK_Y+0.8);}
    else{K.P.box(0,TK_Y,vc,1.6,1.2,1.6,0x8d877c);K.P.blob(0,TK_Y+1.2,vc,1.3,2.6,1.0,pick([0xb87333,0x6b7a86,0xd9d4c7],r),{seg:10,rings:6,lump:0.25});K.sol(0,vc,0.8,0.8,TK_Y+3.8);}}
  else if(P.what==='garages'){const n=Math.floor((L-2)/3.2);K.P.box(0,TK_Y,vc,L,0.04,D,0x8e8a84);  // (lock-up garages in a row, a concrete apron)
    for(let i=0;i<n;i++){const u=-L/2+1+3.2*(i+0.5),v=-D+3.5;K.P.box(u,TK_Y,v,3.2,2.6,6.5,0xb9b2a5);K.P.box(u,TK_Y+2.6,v+0.2,3.3,0.15,7,0x6b6f72);
      K.P.box(u,TK_Y+0.1,v+3.27,2.5,2.1,0.06,pick([0x2e6da4,0x3f8f5a,0xc0392b,0xe8e4da,0x6b6f72,0xd98e04],r));}
    K.sol(0,-D+3.5,n*1.6,3.25,TK_Y+2.8);if(r()<0.5)bakeCar(K.P,sceneryCarType(r()),pick(CAR_COLS,r),-L/2+4+r()*(L-8),TK_Y+0.04,-D+10,Math.PI/2);}
  else if(P.what==='court'){K.P.box(0,TK_Y+0.02,vc,1.8,0.03,D,0xcfc7b8);K.P.box(0,TK_Y+0.02,vc,L,0.03,1.8,0xcfc7b8);  // (a courtyard garden: paths, trees, a washing line)
    for(let k=0;k<Math.max(2,Math.round(L*D/180));k++){const u=(r()-0.5)*(L-3),v=-1.5-r()*(D-3);if(Math.abs(u)>2&&Math.abs(v-vc)>2)tree(u,v,0.7+r()*0.5);}}
  else if(P.what==='allot'){const pw=4.5,ph=9;  // (allotments: beds of soil with rows of crops, sheds, a fence round)
    for(let u=-L/2+1+pw/2;u<L/2-pw/2;u+=pw+0.8)for(let v=-1.5-ph/2;v>-D+ph/2;v-=ph+1.2){K.P.box(u,TK_Y,v,pw,0.08,ph,0x5a4636);
      const c=pick([0x4f8a3a,0x6a9a3c,0x3f7a3a,0x8aa040],r);for(let k=-ph/2+0.8;k<ph/2-0.5;k+=1.1)K.P.box(u,TK_Y+0.08,v+k,pw-0.8,0.25,0.4,c);
      if(r()<0.3){K.P.box(u+pw/2-1,TK_Y,v-ph/2+1.2,1.6,2,1.8,pick([0x6b5640,0x3f6b35,0x8a6a45],r));K.P.roof(u+pw/2-1,TK_Y+2,v-ph/2+1.2,1.8,0.4,2,0x3e444c,true);K.sol(u+pw/2-1,v-ph/2+1.2,0.8,0.9,TK_Y+2.4);}}
    tkBound(K,-L/2,-0.2,L/2,-0.2,'fence',TK_FENCE,[[L/2-2,L/2+1]]);}
  else if(P.what==='pitch'){const pl=Math.min(L-6,D*1.4),pd=Math.min(D-6,pl*0.65);K.P.box(0,TK_Y,vc,pl,0.03,pd,0x5f9e45);  // (a playing field: lines, goals, trees round it)
    for(const e of [-1,1]){K.P.box(0,TK_Y+0.031,vc+e*pd/2,pl,0.01,0.12,0xf2f2ee);K.P.box(e*pl/2,TK_Y+0.031,vc,0.12,0.01,pd,0xf2f2ee);}K.P.box(0,TK_Y+0.031,vc,0.12,0.01,pd,0xf2f2ee);  // (touchlines, goal lines, halfway)
    for(const e of [-1,1]){K.P.box(e*pl/2,TK_Y,vc-3.6,0.12,2.4,0.12,0xffffff);K.P.box(e*pl/2,TK_Y,vc+3.6,0.12,2.4,0.12,0xffffff);K.P.box(e*pl/2,TK_Y+2.4,vc,0.12,0.12,7.3,0xffffff);}
    for(let k=0;k<6;k++){const u=(r()<0.5?-1:1)*(L/2-1.5),v=-2-r()*(D-4);tree(u,v,0.9);}}
  else if(P.what==='yard'){K.P.box(0,TK_Y,vc,L,0.04,D,0x8e8a84);  // (a storage yard: containers, pallets, a lorry or two, a fence round)
    for(let u=-L/2+4;u<L/2-3;u+=7)for(let v=-3;v>-D+2;v-=3.6){if(r()<0.45)continue;const hgt=1+Math.floor(r()*2);for(let l=0;l<hgt;l++)K.P.box(u,TK_Y+l*2.6,v,6.06,2.55,2.44,pick(CONT_COLS,r));K.sol(u,v,3.03,1.22,TK_Y+hgt*2.6);}
    tkBound(K,-L/2,-0.2,L/2,-0.2,'rail',0x3d4248,[[L/2-4,L/2+2]]);}
  else{const nt=Math.max(3,Math.round(L*D/90));  // (a copse: trees and bushes on the grass)
    for(let k=0;k<nt;k++)tree((r()-0.5)*(L-2),-1-r()*(D-2),0.7+r()*0.6);
    for(let k=0;k<nt;k++)shrub(K.P,(r()-0.5)*(L-2),TK_Y,-1-r()*(D-2),0.8+r()*0.6,pick(GREENS,r));}}

/* ---------- industry ---------- */
/* a works' plot (the town kit's frame: u along its front, v toward the street, its front at v 0), by kind wk: 'shed' (a
   warehouse in steel cladding with loading doors and lorries at them), 'factory' (brick sheds under saw-tooth roofs, offices
   in front, a tall chimney that smokes), 'tanks' (round tanks, pipes, a control hut), 'yard' (stacked containers, a
   gantry); a concrete yard, a fence along the front with a gate */
function ncbWorks(K,len,dep,o,wk='shed'){const {B,P,r}=K,yd=6+r()*4,gw=6,gu=(r()-0.5)*(len-gw-4);
  P.box(0,TK_Y,-dep/2,len,0.04,dep-0.2,0x8e8a84);  // (the yard)
  const back=-dep+1,room=dep-yd-1.5,u0=-len/2+1,u1=len/2-1,W=u1-u0;
  const van=(u,v,hd)=>bakeCar(P,r()<0.7?'van':'pickup',pick([0xf2f2f2,0xe8e4da,0x2e6da4,0xc0392b,0x3f8f5a],r),u,TK_Y,v,hd);
  if(wk==='shed'&&room>=12){const d=room,vc=back+d/2,h=8+r()*4,col=pick([0x9aa3ab,0xc9c3b6,0x7d8a96,0x5b7a99,0xb7a58a],r);
    B.box(0,TK_Y,vc,W,h,d,col,'ribbon');P.box(0,TK_Y+h,vc,W+0.4,0.6,d+0.4,shade(col,0.75));K.sol(0,vc,W/2,d/2,TK_Y+h+0.6);
    const nd=Math.max(1,Math.floor((W-4)/6));for(let i=0;i<nd;i++){const u=u0+2+(i+0.5)*(W-4)/nd;  // (loading doors with a lorry backed up to some)
      P.box(u,TK_Y,vc+d/2+0.05,3.6,4.2,0.12,pick([0x3b4a55,0x6b6f72,0xd98e04],r));P.box(u,TK_Y+4.3,vc+d/2+0.6,4.4,0.15,1.2,0x4a4f57);
      if(r()<0.4)van(u,vc+d/2+3.2,Math.PI);}
    P.box(u0+3,TK_Y,vc+d/2+1,0.4,7,0.4,0x3e444c);K.G.box(u0+3,TK_Y+7,vc+d/2+1.2,0.6,0.3,0.6,0xffffff);}
  else if(wk==='factory'&&room>=12){const d=room,vc=back+d/2,col=pick(o.brick,r),n=Math.max(2,Math.round(W/7)),bw=W/n,h=6.5+r()*2;
    B.box(0,TK_Y,vc,W,h,d,col,'brick');K.sol(0,vc,W/2,d/2,TK_Y+h+3);
    for(let i=0;i<n;i++){const a=u0+bw*i,b=a+bw,y0=TK_Y+h,y1=y0+2.6,v0=vc-d/2,v1=vc+d/2;  // (a saw-tooth roof: a slope of slate and a glazed face toward the north light)
      nxwQ(P,[[a,y0,v0],[a,y0,v1],[b,y1,v1],[b,y1,v0]],[-0.68,0.73,0],0x4a4f57);nxwQ(P,[[b,y0,v0],[b,y1,v0],[b,y1,v1],[b,y0,v1]],[1,0,0],0x6f8fa6);
      nxwQ(P,[[a,y0,v0],[b,y0,v0],[b,y1,v0],[b,y1,v0]],[0,0,-1],col);nxwQ(P,[[a,y0,v1],[b,y0,v1],[b,y1,v1],[b,y1,v1]],[0,0,1],col);}
    const cu=u0+2+r()*(W-4),cv=vc-d/2+2,ch=24+r()*14;P.cyl(cu,TK_Y,cv,1.5,ch,shade(col,0.9),10,0.95);P.cyl(cu,TK_Y+ch,cv,1.15,0.6,0x3a3530,10);K.sol(cu,cv,1.5,1.5,TK_Y+ch);K.smoke(cu,TK_Y+ch+0.6,cv);
    const ow=Math.min(16,W*0.4),ou=u0+ow/2+r()*(W-ow);B.box(ou,TK_Y,vc+d/2+2.5,ow,7,5,shade(col,1.08),'brick');K.sol(ou,vc+d/2+2.5,ow/2,2.5,TK_Y+7.5);P.box(ou,TK_Y+7,vc+d/2+2.5,ow+0.3,0.4,5.3,0x6b6f72);}
  else if(wk==='tanks'&&room>=10){const n=Math.max(1,Math.floor(W/13)),tr=Math.min(5.5,room/2-1,W/n/2-1);
    for(let i=0;i<n;i++){const u=u0+W/n*(i+0.5),v=back+room/2,th=7+r()*7,c=pick([0xe8e4da,0xc9c3b6,0xd6dde3,0x9aa3ab],r);
      P.cyl(u,TK_Y,v,tr,th,c,18,tr);P.cyl(u,TK_Y+th,v,tr,0.9,shade(c,0.9),18,tr*0.4);K.sol(u,v,tr*0.75,tr*0.75,TK_Y+th+1);
      for(let a=0;a<1;a+=0.5)P.box(u,TK_Y+th*(0.3+a),v,tr*2+0.1,0.12,0.12,0x8a9098);}
    P.box(0,TK_Y+3.5,back+room/2,W,0.35,0.35,0x8a9098);P.box(0,TK_Y+4.4,back+room/2+0.6,W,0.25,0.25,0xc0392b);  // (pipes along the row)
    for(let u=u0+4;u<u1;u+=8)P.box(u,TK_Y,back+room/2,0.3,4.4,0.3,0x6b6f72);
    B.box(u1-3,TK_Y,-yd+3,5,3.2,4,0xd6cfc2,'ribbon');K.sol(u1-3,-yd+3,2.5,2,TK_Y+3.4);}
  else{const nv=Math.max(1,Math.floor(room/3)),nu=Math.max(1,Math.floor(W/6.4));  // (a container yard: stacks two to four high)
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){if(r()<0.18)continue;const u=u0+6.4*(i+0.5),v=back+1.4+j*3,hgt=1+Math.floor(r()*3);
      for(let l=0;l<hgt;l++)P.box(u,TK_Y+l*2.6,v,6.06,2.55,2.44,pick(CONT_COLS,r));K.sol(u,v,3.03,1.22,TK_Y+hgt*2.6);}
    if(W>20){const gv=back+room/2;for(const u of [u0+1,u1-1])P.box(u,TK_Y,gv,0.6,12,0.6,0xd98e04);P.box(0,TK_Y+12,gv,W,0.8,0.8,0xd98e04);}}
  for(let j=0;j<2+Math.floor(r()*3);j++){const pu=u0+1+r()*(W-2),pv=-1-r()*(yd-2),c=pick([0x8a6a45,0x9a7a52,0x6f7a84],r);P.box(pu,TK_Y,pv,1.2,0.9+r()*0.6,1.0,c);K.sol(pu,pv,0.6,0.5,TK_Y+1.5);}  // (crates and pallets)
  if(r()<0.6)van(gu+(r()<0.5?-6:6),-yd/2,r()*6.28);
  tkBound(K,-len/2,-0.3,len/2,-0.3,'rail',0x3d4248,[[gu+len/2-gw/2,gu+len/2+gw/2]]);}

export {NCB_BUSY,ncbBusy,NCB_BKM,NCB_BKN,ncbBackland,ncbBack,NCB_CORE,NCB_CBD,NCB_BLK,NCB_IND,NCB_INDR,NCB_TWD,NCB_FAC,ncbTowerPlan,ncbShim,ncbTower,NCB_OLD,NCB_OUT,NCB_DMAX,NCB_SHOP,NCB_GAP,ncbPlots,ncbWorks,B_WATER,B_OUT,B_SITE,B_LINE,NCB_CLR,NCB_MID};

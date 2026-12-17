/* ---------- the new world's cities: buildings ---------- */
import {PALS,clamp,hash2,pick,rng,shade} from './util.js';
import {NW} from './nwplan.js';
import {nwBuilt} from './nwworld.js';
import {nwPlace} from './nwregion.js';
import {TK_Y,tkBin,tkBound,tkPal} from './townkit.js';
import {NRD,NRD_CLS,NRD_PVH,NRD_STEP,NRD_Y,nrdCornerAt,nrdJs,nrdNear,nrdPt} from './nwroads.js';
import {NTW_DMIN,ntwAddPlot,ntwFrame,ntwOff,ntwOver,ntwSteps} from './nwtown.js';
import {ncsPlots,nstKeep,nstPlots} from './index.js';  // (files loaded later: index.js runs every module in order)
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
// (Denser since 2026-12-17, the owner: the city felt sparse. Plots run up to a junction's corners and NCB_CLR from another
// road's pavement.)
// A plot reaches back only half way to the road behind it (nrdNear), its sides to the next road's pavement (a corner's
// plots meet: the later one shallower), never the river valleys, parks, the station, the
// airport, the castle (the grower's raster: js/nwstreets.js), so no plot reaches into another road's.

const NCB_CLR=2,NCB_OLD=600,NCB_MID=850,NCB_OUT=1150,NCB_DMAX=30,NCB_SHOP=17,NCB_GAP=0.6;
const B_WATER=2,B_OUT=3,B_SITE=4,B_LINE=5;  // (the grower's raster's barriers: js/nwstreets.js)

// the plots of city C (from ncyJob, after its roads): into NTW's grids (levelling and tiles), with T a town-like record
function* ncbPlots(C){const t0=performance.now(),G=C.G.raster,pl=nwPlace(C.P.x,C.P.z),look=pl&&pl.island,L0=NW.LOOKS[look]||{},P0=PALS[L0.pal||'std']||PALS.std;
  const T={name:C.name,city:true,R:0,x:C.P.x,z:C.P.z,look,plots:[],pwhy:{},pal:Object.assign(tkPal({pal:L0.pal||'std'}),{house:P0.house,roofs:P0.roof})};C.T=T;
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
  const pg=new Map(),pkey=(x,z)=>Math.floor(x/24)*100003+Math.floor(z/24);
  const clash=Q=>{for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(const P of pg.get(pkey(Q.x+dx*24,Q.z+dz*24))||[])if(ntwOver(P,Q))return true;return false;};
  const roads=NRD.roads.filter(E=>E.city===C.name||(E.cityR&&E.cityR.name===C.name));let n=0;
  for(const E of roads)for(const sg of [-1,1]){const si=sg>0?1:0,bad=[],  // (no stretch kept clear round a junction's corners: the checks against other roads' pavements (ok) do it, NCB_CLR)
    av=E.C===NRD_CLS.avenue||!!E.cityR,sq=E.kind==='square';
    const s0=Math.max(0,E.t0+2),s1=Math.min(E.len,E.t1-2);let s=s0+r()*4,num=1+Math.floor(r()*8)*2;
    while(s<s1-6){if(++n%30===0)yield 'plots';
      const pv=E.pv[si][Math.min(E.n-1,Math.round(s/NRD_STEP))];if(!(pv>0)){s+=4;continue;}const W=E.C.hw+pv+0.1;
      // (what it is: by how far from the market, the road, the docks)
      const [cx,cz]=ntwOff(E,s,W+8,sg),d=Math.hypot(cx-T.x,cz-T.z),dock=nwBuilt(cx,cz).docks>0.5;
      const town=!dock&&!sq&&!av&&d>=NCB_OLD&&d<NCB_MID;  // (the belt round the old town: town houses on the pavement, a shop now and then)
      const kind=dock?'works':sq||d<NCB_OLD||av&&d<NCB_OUT||town?'shops':'homes';
      const g=Math.abs(nrdPt(E,Math.min(s1,s+8)).y-nrdPt(E,s).y)/8;
      let w=kind==='works'?24+Math.floor(r()*4)*4:Math.round(clamp(kind==='shops'?Math.min(8+r()*12,0.9/Math.max(g,0.01)):8+r()*16,8,24)/4)*4;
      let F=null;
      for(;w>=8;w-=4){if(s+w>s1||bad.some(([p,q])=>s+w>p&&s<q))continue;const a=ntwOff(E,s,W,sg),b=ntwOff(E,s+w,W,sg),m=ntwOff(E,s+w/2,W,sg),ch=Math.hypot(b[0]-a[0],b[1]-a[1]);
        const dev=Math.abs((m[0]-(a[0]+b[0])/2)*(b[1]-a[1])-(m[1]-(a[1]+b[1])/2)*(b[0]-a[0]))/ch;if(dev>0.7)continue;F=ntwFrame(a,b,sg,E,s+w/2,nrdPt(E,s+w/2).y+NRD_Y+NRD_PVH-0.02);break;}
      if(!F){const nb=bad.find(([p,q])=>s+8>p&&s<q);W1(nb?'junction':'bend',nb?nb[1]+0.5-s:3);s=nb?nb[1]+0.5:s+3;continue;}
      if(!ok(F.x+F.nx*2,F.z+F.nz*2,E,false,NCB_CLR)){W1('front:'+no,4);s+=4;continue;}
      // (its depth: as far back as the ground is E's, along three lines straight back; at most NCB_DMAX, a shop's NCB_SHOP)
      const cap=kind==='shops'?(d<NCB_OLD||sq?NCB_SHOP+8:NCB_SHOP):kind==='works'?NCB_DMAX+10:NCB_DMAX;let dmax=cap+1;
      for(const t of [-0.9,0,0.9]){const at=v=>ok(F.x+F.ux*t*F.hu+F.nx*v,F.z+F.uz*t*F.hu+F.nz*v,E,false,NCB_CLR,t===0);
        for(let v=2;v<dmax;v+=4)if(!at(v)){const nw=no;let e=Math.max(2,v-4);while(e<v&&at(e+1))e++;if(e<dmax){dmax=e;F.no=nw;}break;}}
      F.dep=Math.min(cap,dmax-1);
      if(F.dep<NTW_DMIN)W1('back:'+F.no,3);else{for(const t of [0.98,-0.98])for(let v=1;v<F.dep;v+=3)if(!ok(F.x+F.ux*t*F.hu+F.nx*v,F.z+F.uz*t*F.hu+F.nz*v,E,v<1.5)){F.dep=Math.min(F.dep,v-2);break;}
        if(F.dep<NTW_DMIN)W1('side:'+no,3);else{while(F.dep>=NTW_DMIN&&clash(F))F.dep-=2;if(F.dep<NTW_DMIN)W1('clash',3);}}
      if(F.dep<NTW_DMIN){s+=3;continue;}
      // (its banks: at most 3 m, less where it isn't E's; the pavement's height at each end of its front)
      {const clr=(px,pz,dx,dz)=>{for(let v=0.5;v<=3;v+=1.25)if(!ok(px+dx*v,pz+dz*v,E,false,6.5))return Math.max(0,v-1.25);return 3;};
        F.bk=[-1,1].map(sd=>Math.min(...[2,F.dep*0.5,F.dep-1].map(v=>clr(F.x+F.ux*sd*F.hu+F.nx*v,F.z+F.uz*sd*F.hu+F.nz*v,F.ux*sd,F.uz*sd))));
        F.bb=Math.min(...[-0.9,0,0.9].map(t=>clr(F.x+F.ux*t*F.hu+F.nx*F.dep,F.z+F.uz*t*F.hu+F.nz*F.dep,F.nx,F.nz)));
        F.ya=nrdPt(E,s).y+NRD_Y+NRD_PVH-0.04;F.yb=nrdPt(E,s+w).y+NRD_Y+NRD_PVH-0.04;}
      Object.assign(F,{kind,E,sg,s,w,seed:Math.floor(r()*1e9),num,near:d<NCB_OUT});
      if(kind==='shops'){F.ps=town?0.15:sq||av?0.9:0.6;F.fl=sq||town?[3,4]:d<NCB_OLD?[3,4]:[2,3];}
      num+=Math.round(w/4)*2;if(kind==='homes')ntwSteps(F);
      T.plots.push(F);{const k=pkey(F.x,F.z);let L=pg.get(k);if(!L)pg.set(k,L=[]);L.push(F);}
      W1('built',w);s+=w+NCB_GAP+(kind==='homes'&&d>=NCB_OUT?r()*2.5:0);}}
  nstPlots(C,T);ncsPlots(C,T);  // (the station's hall and forecourt, the castle's pieces, laid out before: js/nwstation.js, js/nwcastle.js)
  yield 'plots';for(let i=0;i<T.plots.length;i++){ntwAddPlot(T.plots[i],T);if(i%200===199)yield 'plot grids';}
  T.ms=performance.now()-t0;}

/* a works' plot (the town kit's frame: u along its front, v toward the street, its front at v 0): one or two brick sheds
   under gables behind a yard, a big door each, a fence along the front with a gate */
function ncbWorks(K,len,dep,o){const {B,P,r}=K,n=len>=28&&r()<0.6?2:1,sw=len/n,yd=4+r()*2;
  P.box(0,TK_Y,-yd/2,len,0.04,yd,0x8e8a84);  // (the yard)
  for(let i=0;i<n;i++){const uc=-len/2+sw*(i+0.5),w=sw-2.4,d=Math.max(8,Math.min(dep-yd-1.5,16+r()*10)),vc=-yd-d/2,h=6+r()*3.5,col=pick(o.brick,r),roof=pick([0x5a5f66,0x6b6f72,0x7d6a58,0x4a4f57],r);
    B.box(uc,TK_Y,vc,w,h,d,col,'brick');P.roof(uc,TK_Y+h,vc,w+0.5,Math.min(3.2,w*0.18),d+0.5,roof,false,shade(col,0.9));
    const dw=Math.min(5,w-3);P.box(uc,TK_Y,-yd+0.03,dw,4.4,0.1,pick([0x3b4a55,0x5a4a3a,0x2f5a3c,0x6a2f2a],r));P.box(uc,TK_Y+4.4,-yd+0.03,dw+0.4,0.25,0.14,0x2b2e34);  // (the door and its lintel)
    K.sol(uc,vc,w/2,d/2,TK_Y+h+1.5);
    for(let j=0;j<2+Math.floor(r()*3);j++){const pu=uc+(r()-0.5)*(w-2),pv=-0.8-r()*(yd-1.6),c=pick([0x8a6a45,0x9a7a52,0x6f7a84],r);P.box(pu,TK_Y,pv,1.2,0.9+r()*0.6,1.0,c);K.sol(pu,pv,0.6,0.5,TK_Y+1.5);}}  // (crates and pallets)
  if(r()<0.6)tkBin(P,len/2-1,-yd+0.8);
  const gw=5,gu=len/2-gw/2-1-r()*(len-gw-2);tkBound(K,-len/2,-0.3,len/2,-0.3,'rail',0x3d4248,[[gu+len/2-gw/2,gu+len/2+gw/2]]);}

export {NCB_OLD,NCB_OUT,NCB_DMAX,NCB_SHOP,NCB_GAP,ncbPlots,ncbWorks,B_WATER,B_OUT,B_SITE,B_LINE,NCB_CLR,NCB_MID};

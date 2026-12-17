/* ---------- new world railways: the track ---------- */
import {clamp} from './util.js';
import {NW} from './nwplan.js';
import {NWW} from './nwworld.js';
import {oBoxMake} from './collision.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {trRail} from './trim.js';
import {MINI_R} from './v2.js';
import {rdSpline} from './v2roads.js';
import {NRD,NRD_CLS,NRD_STEP,NRD_WW,NRD_Y,nrdAt,nrdBox,nrdFinish,nrdGrass,nrdProfile,nrdRoad} from './nwroads.js';
/* Step S1 of docs/new-world-build.md, part 1 (2026-12-17): the track. A railway is a road of class `rail` (NRL_CLS)
   made by the road code (js/nwroads.js), so it gets what a road gets: a height held to its grade (2%, smoothed over
   600 m, far gentler than a road's), the ground levelled to it (cuttings, embankments, retaining walls), bridges where
   it's high over the ground or over water (girders, or stone arch viaducts on Greenholm), tunnels where the hill stands
   over it. It lives in its own list (NRD.rails), not NRD.roads, so traffic, walkers, signs, towns and cities don't take it
   for a road; but it's in the same grid (NRD.grid, NRD.tiles), so the levelling, plots, trees and the walking surface
   (nrdSurf: the ballast, the cess beside it) all see it.
   - The lines built (NRL_LINES): the plan's RAIL and BRANCH points, joined; each cut NRL_TAIL beyond its end stations.
   - Stations (nrlStations): the plan's STATIONS (not a junction) and every town within NTW reach of a line; the line is
     held level NRL_PLAT/2 + NRL_LV either side of each (pins), ready for the platforms (part 2).
   - Crossings (nrlCross, from nrdProfile: every road made after the railways): a road meeting the line at about its
     height is a level crossing (pinned to the rails' top, so its asphalt is flush with them; NRL.xs), else it bridges
     the line (pinned NRL_OVER over it, a forced bridge) or, where the line is on a bridge, passes under it. A main road
     or an expressway always bridges it.
   - Drawn by the tiles (nrlDraw from nrdDraw): the cess, ballast, concrete sleepers, two tracks NRL_G either side of the
     middle, a post-and-wire fence each side (solid), buffer stops at the ends; on a bridge the ballast on the deck
     (nrdDeck: parapets, no lamps); in a tunnel the tube's floor ballasted (nrdTube). At a level crossing: no ballast,
     the rails flush in concrete panels, the fence open.
   nrlCheck() in the console. */
const NRL_CLS={name:'railway',rail:true,hw:4.2,sh:1.4,fl:4,grade:0.02,rmin:200,rt:0,sm:150,sm2:40};
NRD_CLS.rail=NRL_CLS;
// heights over the formation (the line's E.y): the ballast's top, the sleepers' top, the rails' top
const NRL_G=1.9,NRL_GA=0.7175,NRL_BAL=0.32,NRL_SLP=0.42,NRL_TOP=0.58,NRL_BW=3.4;  // (half the gap between the tracks; half the gauge; NRL_BW: the ballast's top half width)
const NRL_PLAT=220,NRL_LV=40,NRL_TAIL=420,NRL_OVER=7.4,NRL_LX=2.8;  // (NRL_LX: within this of the ground at a crossing, a level crossing)
const NRL_BALC=0x77726a,NRL_CESS=0x8b857a,NRL_SLPC=0x9c978d,NRL_RAILC=0x5f5249,NRL_HEAD=0xb9bdc3,NRL_PANEL=0x8d8a83,NRL_FENCE=0x6b6f72;
// (the lines: each a list of [plan line, first point, last point] pieces joined in order (a piece backwards if first > last))
const NRL_LINES=[{name:'Ashby - Kingsford Central',parts:[['RAIL',0,7,12],['RAIL',1,2,0]]}];
const NRL_GC=32,nrlKey=(gx,gz)=>(gx+8192)*16384+gz+8192;
const NRL={g:new Map(),lines:[],stations:[],xs:[],ready:false};

// the plan's points of a line, in world metres
function nrlPlan(L){const out=[];for(const [k,li,a,b] of L.parts){const P=NW[k][li],step=a<=b?1:-1;for(let i=a;step>0?i<=b:i>=b;i+=step){const w=NW.toWorld(P[i][0],P[i][1]);
    if(out.length&&Math.hypot(out[out.length-1][0]-w[0],out[out.length-1][1]-w[1])<1)continue;out.push(w);}}return out;}
// (the stations on a line P (points): the plan's stations within 150 m, towns within 600 m; each at its nearest point)
function nrlFind(P,s){const S=[],near=(x,z)=>{let bi=0,bd=1e18;for(let i=0;i<P.length;i++){const d=(P[i][0]-x)**2+(P[i][1]-z)**2;if(d<bd){bd=d;bi=i;}}return [bi,Math.sqrt(bd)];};
  for(const St of NW.STATIONS){if(/Junction$/.test(St[0]))continue;const [x,z]=NW.toWorld(St[1],St[2]),[i,d]=near(x,z);if(d<150)S.push({name:St[0],i,s:s[i]});}
  for(const T of NW.TOWNS){const [x,z]=NW.toWorld(T[1],T[2]),[i,d]=near(x,z);if(d<600&&!S.some(q=>Math.abs(q.s-s[i])<400))S.push({name:T[0],i,s:s[i]});}
  return S.sort((a,b)=>a.s-b.s);}
// (from nrdSetup, before the roads' heights) the railways: made, held level at stations, finished (bridges, tunnels)
function nrlSetup(){const t0=performance.now();NRD.rails=[];NRL.g=new Map();NRL.lines.length=0;NRL.stations.length=0;NRL.xs.length=0;NRL.ready=false;if(!NWW.ready)return;
  for(const L of NRL_LINES){let P=rdSpline(nrlPlan(L),false);const s=[0];for(let i=1;i<P.length;i++)s.push(s[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
    const St=nrlFind(P,s);if(!St.length)continue;
    // (cut NRL_TAIL beyond the first and last stations, or at the line's own ends)
    const a=nrdAt(s,St[0].s-NRL_TAIL),b=nrdAt(s,St[St.length-1].s+NRL_TAIL);P=P.slice(a,b+1);
    const E=nrdRoad(P,NRL_CLS,{keep:true,name:L.name});if(!E)continue;E.rail=L;E.live.add(0);E.live.add(E.n-1);
    E.st=nrlFind(E.pts,E.s);
    // (level along each station's platforms and a little beyond: the natural ground's average there, smoothed)
    const g=nrdBox(E.g,60),h=Math.ceil((NRL_PLAT/2+NRL_LV)/NRD_STEP);
    for(const S of E.st){const i0=Math.max(0,S.i-h),i1=Math.min(E.n-1,S.i+h);let m=0;for(let i=i0;i<=i1;i++)m+=g[i];m/=i1-i0+1;S.y=m;E.pins.push({i0,i1,f:()=>m});
      S.E=E;S.p=E.pts[S.i];NRL.stations.push(S);}
    nrdProfile(E);nrdFinish(E);E.lx=[];NRD.rails.push(E);NRL.lines.push(E);
    // (its pieces into the crossing grid: every cell within a piece's length of it, so a road's piece's middle finds it)
    for(let k=1;k<E.n;k++){const mx=(E.pts[k-1][0]+E.pts[k][0])/2,mz=(E.pts[k-1][1]+E.pts[k][1])/2;
      for(let gx=Math.floor((mx-8)/NRL_GC);gx<=Math.floor((mx+8)/NRL_GC);gx++)for(let gz=Math.floor((mz-8)/NRL_GC);gz<=Math.floor((mz+8)/NRL_GC);gz++){const key=nrlKey(gx,gz);let L=NRL.g.get(key);if(!L)NRL.g.set(key,L=[]);L.push([E,k]);}}}
  NRL.ready=true;NRL.ms=performance.now()-t0;}
// (from nrdProfile, for every road but a railway, once) where road E crosses a railway: a level crossing (pinned to the
// rails' top), a bridge over it (pinned NRL_OVER over the rails, forced a bridge) or under its bridge (nothing to do)
function nrlCross(E){if(E._xc||!NRD.rails||!NRD.rails.length||E.C.rail)return;E._xc=true;
  // (the railways' pieces by NRL_GC m cell, NRL.g: only the pieces in the cells a road's piece is in are tried)
  for(let i=1;i<E.n;i++){const a=E.pts[i-1],b=E.pts[i],L=NRL.g.get(nrlKey(Math.floor((a[0]+b[0])/2/NRL_GC),Math.floor((a[1]+b[1])/2/NRL_GC)));if(!L)continue;
    for(const [R,k] of L){const c=R.pts[k-1],d=R.pts[k];
      const r=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0]);if(Math.abs(r)<1e-9)continue;const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/r,w=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/r;
      if(t<0||t>=1||w<0||w>1)continue;
      const kr=w<0.5?k-1:k,ie=t<0.5?i-1:i,yr=R.y[kr],ge=E.g[ie],ux=b[0]-a[0],uz=b[1]-a[1],vx=d[0]-c[0],vz=d[1]-c[1],sn=Math.abs(ux*vz-uz*vx)/(Math.hypot(ux,uz)*Math.hypot(vx,vz)||1);
      const X={R,k:kr,E,i:ie,x:a[0]+ux*t,z:a[1]+uz*t,sin:sn};if(NRL.xs.some(Q=>Q.E===E&&Q.R===R&&Math.abs(Q.x-X.x)+Math.abs(Q.z-X.z)<3))continue;NRL.xs.push(X);  // (found twice where it crosses at a point between two pieces)
      if(R.tn[kr]){X.kind='tunnel';continue;}
      if(R.bk[kr]){X.kind='under';continue;}
      const big=E.C===NRD_CLS.main||E.C.dual||E.C===NRD_CLS.slip,wR=R.C.hw+R.C.sh+2,wE=E.C.hw+Math.max(E.C.sh,3)+1.5;
      const m=Math.ceil(wR/Math.max(0.2,sn)/NRD_STEP);  // (longer at a slant)
      if(!big&&Math.abs(yr-ge)<NRL_LX){X.kind='level';const y=yr+NRL_TOP-NRD_Y;E.pins.push({i0:Math.max(0,ie-m),i1:Math.min(E.n-1,ie+m),f:()=>y});
        if(!E.nb)E.nb=new Uint8Array(E.n);E.nb.fill(1,Math.max(0,ie-m-4),Math.min(E.n,ie+m+5));
        // (the stretch of the line the road covers: no ballast or fence there)
        const a2=wE/Math.max(0.2,sn);R.lx.push([R.s[kr]-a2,R.s[kr]+a2,X]);continue;}
      X.kind='over';const y=Math.max(yr+NRL_OVER,ge);E.pins.push({i0:Math.max(0,ie-m),i1:Math.min(E.n-1,ie+m),f:()=>y});
      if(!E.fb)E.fb=new Uint8Array(E.n);E.fb.fill(1,Math.max(0,ie-m),Math.min(E.n,ie+m+1));}}}
// (the share t (0..1) from point i to i+1 of rail R within a level crossing, or null)
const nrlInX=(R,s)=>{if(R.lx)for(const L of R.lx)if(s>L[0]&&s<L[1])return L;return null;};

// one 2 m stretch of a railway (nrdDraw): v(x, y, z) world to the tile; wq(q, n, colour) a face toward n
function nrlDraw(E,i,bk,wq,P,boxes,v){const j=i+1,C=E.C,hw=C.hw,sh=hw+C.sh;
  const at=(k,o,dy)=>v(E.pts[k][0]+E.nrm[k][0]*o,E.y[k]+dy,E.pts[k][1]+E.nrm[k][1]*o);
  const up=(q,col)=>wq(q,[0,1,0],col);
  const lx=nrlInX(E,(E.s[i]+E.s[j])/2);
  const [na,ma]=E.nrm[i],tx=E.pts[j][0]-E.pts[i][0],tz=E.pts[j][1]-E.pts[i][1],tl=Math.hypot(tx,tz)||1;
  if(lx){// a level crossing: concrete panels between and beside the rails at the road's surface, the rails' heads in them
    const yt=NRL_TOP+0.004;for(const g of [-NRL_G,NRL_G]){up([at(i,g-1.25,yt),at(i,g+1.25,yt),at(j,g+1.25,yt),at(j,g-1.25,yt)],NRL_PANEL);
      for(const r of [-NRL_GA,NRL_GA]){up([at(i,g+r-0.04,yt+0.006),at(i,g+r+0.04,yt+0.006),at(j,g+r+0.04,yt+0.006),at(j,g+r-0.04,yt+0.006)],NRL_HEAD);
        up([at(i,g+r+0.04*Math.sign(-r),yt+0.005),at(i,g+r+0.11*Math.sign(-r),yt+0.005),at(j,g+r+0.11*Math.sign(-r),yt+0.005),at(j,g+r+0.04*Math.sign(-r),yt+0.005)],0x2c2a28);}}  // (the flangeway inside each rail)
    return;}
  // the cess each side (gravel, a little over the levelled ground) and its edge down into it; not on a bridge (the deck's walkway)
  if(!bk)for(const sg of [-1,1]){up([at(i,sg*hw,0.06),at(i,sg*sh,0.06),at(j,sg*sh,0.06),at(j,sg*hw,0.06)],NRL_CESS);
    wq([at(i,sg*sh,0.06),at(j,sg*sh,0.06),at(j,sg*sh,-0.25),at(i,sg*sh,-0.25)],[na*sg,0,ma*sg],NRL_CESS);}
  // the ballast: a flat top across both tracks, its shoulders sloping down to the cess
  up([at(i,-NRL_BW,NRL_BAL),at(i,NRL_BW,NRL_BAL),at(j,NRL_BW,NRL_BAL),at(j,-NRL_BW,NRL_BAL)],NRL_BALC);
  const yb=bk?NRD_Y:0.04;for(const sg of [-1,1])wq([at(i,sg*NRL_BW,NRL_BAL),at(j,sg*NRL_BW,NRL_BAL),at(j,sg*hw,yb),at(i,sg*hw,yb)],[na*sg*0.3,1,ma*sg*0.3],0x6c6760);
  // sleepers every metre (two a stretch), each track: top and its two long sides
  for(const f of [0.25,0.75]){const l=(a,b)=>a+(b-a)*f,px=l(E.pts[i][0],E.pts[j][0]),pz=l(E.pts[i][1],E.pts[j][1]),py=l(E.y[i],E.y[j]),nx=l(na,E.nrm[j][0]),nz=l(ma,E.nrm[j][1]),ux=tx/tl,uz=tz/tl;
    for(const g of [-NRL_G,NRL_G]){const c=(o,a,h)=>v(px+nx*(g+o)+ux*a,py+h,pz+nz*(g+o)+uz*a);
      up([c(-1.3,-0.13,NRL_SLP),c(1.3,-0.13,NRL_SLP),c(1.3,0.13,NRL_SLP),c(-1.3,0.13,NRL_SLP)],NRL_SLPC);
      for(const sd of [-1,1])wq([c(-1.3,sd*0.13,NRL_BAL),c(1.3,sd*0.13,NRL_BAL),c(1.3,sd*0.13,NRL_SLP),c(-1.3,sd*0.13,NRL_SLP)],[ux*sd,0,uz*sd],0x837e75);}}
  // the rails: a head on top and two sides down to the sleepers
  for(const g of [-NRL_G,NRL_G])for(const r of [-NRL_GA,NRL_GA]){const o=g+r;
    up([at(i,o-0.036,NRL_TOP),at(i,o+0.036,NRL_TOP),at(j,o+0.036,NRL_TOP),at(j,o-0.036,NRL_TOP)],NRL_HEAD);
    for(const sg of [-1,1])wq([at(i,o+sg*0.036,NRL_SLP),at(j,o+sg*0.036,NRL_SLP),at(j,o+sg*0.036,NRL_TOP),at(i,o+sg*0.036,NRL_TOP)],[na*sg,0,ma*sg],NRL_RAILC);}
  // the fence each side (posts and wires), at the cess's outer edge; solid in 4 m pieces; not on a bridge, by a wall or near a level crossing
  if(!bk)for(const sg of [-1,1]){const si=sg>0?1:0;if(E.wl[si][i]||E.wl[si][j])continue;if(nrlInX(E,E.s[i]-3)||nrlInX(E,E.s[j]+3))continue;
    if(E.st&&E.st.some(S=>Math.abs(E.s[i]-S.s)<NRL_PLAT/2+12))continue;  // (the stations: their platforms and buildings, part 2)
    const o=sg*(sh+0.35),A=at(i,o,0),B=at(j,o,0);trRail(P,sg>0?B:A,sg>0?A:B,[na*sg,0,ma*sg],NRL_FENCE,1);
    if(i%2===0){const k=Math.min(i+2,E.n-1),[ax,az]=E.pts[i],[cx,cz]=E.pts[k],mx=(ax+cx)/2+na*o,mz=(az+cz)/2+ma*o;boxes.push(oBoxMake(mx,mz,Math.atan2(-(cz-az),cx-ax),Math.hypot(cx-ax,cz-az)/2+0.05,0.12,Math.max(E.y[i],E.y[k])+1.05,Math.min(E.y[i],E.y[k])-1));}}
  // buffer stops at each end: a steel frame with a red beam on each track, solid
  for(const [k,d] of [[0,1],[E.n-1,-1]]){if(k!==i&&k!==j)continue;const k2=clamp(k+d*3,0,E.n-1),ux=(E.pts[k2][0]-E.pts[k][0]),uz=(E.pts[k2][1]-E.pts[k][1]),ul=Math.hypot(ux,uz)||1,fx=ux/ul,fz=uz/ul;
    for(const g of [-NRL_G,NRL_G]){const bx=E.pts[k][0]+E.nrm[k][0]*g+fx*1.5,bz=E.pts[k][1]+E.nrm[k][1]*g+fz*1.5,y=E.y[k],c=(a,o,h)=>v(bx+fx*a+E.nrm[k][0]*o,y+h,bz+fz*a+E.nrm[k][1]*o);
      for(const o of [-0.72,0.72]){const [lx,,lz]=c(0,o,0);P.box(lx-0.12,y+NRL_SLP,lz-0.12,0.24,0.75,0.24,0x3d4046);}
      const q=[c(-0.15,-1.1,0.95),c(-0.15,1.1,0.95),c(-0.15,1.1,1.3),c(-0.15,-1.1,1.3)];wq(q,[fx,0,fz],0xc8282a);wq([c(-0.15,-1.1,1.3),c(-0.15,1.1,1.3),c(0.15,1.1,1.3),c(0.15,-1.1,1.3)],[0,1,0],0xb02022);
      wq([c(0.15,-1.1,0.95),c(0.15,1.1,0.95),c(0.15,1.1,1.3),c(0.15,-1.1,1.3)],[-fx,0,-fz],0x3d4046);
      boxes.push(oBoxMake(bx,bz,Math.atan2(-fz,fx),0.4,1.2,y+1.35,y-0.5));}}}
// a railway's surface at (x, z) d metres from its middle (nrdSurf): the ballast's top, sloping down its shoulders to the cess
function nrlSurf(R,d,ry,k){if(R.bk[k])return d<R.C.hw?ry+NRL_BAL:d<R.C.hw+NRD_WW-0.25?ry+NRD_Y+0.15:null;
  if(d<NRL_BW)return ry+NRL_BAL;if(d<R.C.hw)return ry+NRL_BAL+(0.06-NRL_BAL)*(d-NRL_BW)/(R.C.hw-NRL_BW);if(d<R.C.hw+R.C.sh)return ry+0.06;return null;}

// the maps: a railway as a dark line with white dashes along it (the minimap in world metres; the big map through bmX/bmZ)
function nrlOnMini(mg,F){if(!NRD.rails)return;const R=MINI_R+40;mg.lineCap='butt';
  for(const E of NRD.rails)for(const [w,c,dash] of [[5,'#3b3632',null],[2.2,'#f2efe8',[8,8]]]){mg.strokeStyle=c;mg.lineWidth=w;mg.setLineDash(dash||[]);mg.beginPath();let on=false;
    for(let i=0;i<E.n;i+=3){const [x,z]=E.pts[i];if(Math.abs(x-F.x)>R||Math.abs(z-F.z)>R){on=false;continue;}on?mg.lineTo(x,z):mg.moveTo(x,z);on=true;}mg.stroke();}
  mg.setLineDash([]);}
function nrlOnMap(g,ox,oz,s){if(!NRD.rails)return;const d=BM.dpr,st=Math.max(1,Math.round(3/(s*NRD_STEP)));g.lineCap='butt';
  for(const E of NRD.rails)for(const [w,c,dash] of [[3.2,'#3b3632',null],[1.4,'#f2efe8',[5,5]]]){g.strokeStyle=c;g.lineWidth=Math.max(w*d,(w>2?9:4)*s);g.setLineDash(dash?dash.map(v=>v*d):[]);g.beginPath();
    for(let i=0;i<E.n;i+=st){const [x,z]=E.pts[i];i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));}g.stroke();}
  g.setLineDash([]);
  // (stations: a white square with a dark edge, named when there's room)
  for(const S of NRL.stations){const x=bmX(S.p[0]+ox),z=bmZ(S.p[1]+oz),r=Math.max(3*d,6*s);g.fillStyle='#f2efe8';g.strokeStyle='#3b3632';g.lineWidth=1.5*d;g.fillRect(x-r,z-r,2*r,2*r);g.strokeRect(x-r,z-r,2*r,2*r);
    if(s>0.02){g.fillStyle='#2b2622';g.font=`${Math.round(11*d)}px sans-serif`;g.fillText(S.name,x+r+3*d,z+4*d);}}}
// the console: each line's length, tightest curve, steepest grade, deepest cutting, highest bank, bridges, tunnels,
// stations (their level), crossings
function nrlCheck(){return (NRD.rails||[]).map(E=>{const P=E.pts;let mn=1e9,at=null,gr=0,cut=0,fill=0;
  for(let i=10;i+10<E.n;i++){const a=P[i-10],b=P[i],c=P[i+10],s=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));const R=s<1e-6?1e9:Math.hypot(b[0]-a[0],b[1]-a[1])*Math.hypot(c[0]-b[0],c[1]-b[1])*Math.hypot(c[0]-a[0],c[1]-a[1])/(2*s);if(R<mn){mn=R;at=b.map(Math.round);}}
  for(let i=5;i<E.n;i+=5)gr=Math.max(gr,Math.abs(E.y[i]-E.y[i-5])/(E.s[i]-E.s[i-5]));
  for(let i=0;i<E.n;i++){if(E.bk[i]||E.tn[i])continue;cut=Math.max(cut,E.g[i]-E.y[i]);fill=Math.max(fill,E.y[i]-E.g[i]);}
  return {line:E.name,length:Math.round(E.len),curve:Math.round(mn),at,curveOk:mn>=E.C.rmin,grade:+(gr*100).toFixed(2),cut:+cut.toFixed(1),fill:+fill.toFixed(1),
    walls:E.wl.reduce((a,W)=>a+W.reduce((b,v,i)=>b+(v&&!W[i-1]?1:0),0),0),
    bridges:E.runs.map(R=>({kind:['','girder','stone arch'][R.kind],length:Math.round(R.len),high:Math.round(R.hmax),at:P[R.i0].map(Math.round)})),
    tunnels:E.truns.map(T=>({length:Math.round(T.len),from:P[T.i0].map(Math.round)})),
    stations:E.st.map(S=>({name:S.name,s:Math.round(S.s),y:+S.y.toFixed(1),at:S.p.map(Math.round)})),
    grass:nrdGrass(E,i=>!!(nrlInX(E,E.s[i]-2)||nrlInX(E,E.s[i]+2))),  // (how far the ground as drawn comes over y + NRD_Y across the bed: under -0.08 it stays under the ballast's foot)
    crossings:NRL.xs.filter(X=>X.R===E).map(X=>({road:X.E.name,kind:X.kind,at:[Math.round(X.x),Math.round(X.z)],angle:Math.round(Math.asin(Math.min(1,X.sin))*180/Math.PI),rail:+X.R.y[X.k].toFixed(1),road_y:+X.E.y[X.i].toFixed(1)}))};});}
export {NRL_CLS,NRL_G,NRL_GA,NRL_BAL,NRL_SLP,NRL_TOP,NRL_BW,NRL_PLAT,NRL_LV,NRL_TAIL,NRL_OVER,NRL_LX,NRL_BALC,NRL_CESS,NRL_SLPC,
  NRL_RAILC,NRL_HEAD,NRL_GC,nrlKey,NRL_PANEL,NRL_FENCE,NRL_LINES,NRL,nrlPlan,nrlFind,nrlSetup,nrlCross,nrlInX,nrlDraw,nrlSurf,nrlCheck,nrlOnMini,nrlOnMap};

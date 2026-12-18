/* ---------- new world railways: the track ---------- */
import {clamp} from './util.js';
import {NW} from './nwplan.js';
import {NWW} from './nwworld.js';
import {oBoxMake} from './collision.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {SD_PAINT,sdPave} from './surface.js';
import {trRail,trWall} from './trim.js';
import {frKit} from './fronts.js';
import {seat} from './seats.js';
import {MINI_R} from './v2.js';
import {rdSpline} from './v2roads.js';
import {NRD,NRD_CLS,NRD_STEP,NRD_WW,NRD_Y,nrdAt,nrdBox,nrdFinish,nrdGrass,nrdObox,nrdProfile,nrdPt,nrdRoad} from './nwroads.js';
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
const NRL_PE=3.5,NRL_PH=NRL_TOP+0.8,NRL_PLAT=220,NRL_LV=40,NRL_TAIL=420,NRL_OVER=7.4,NRL_LX=2.8;  // (NRL_LX: within this of the ground at a crossing, a level crossing)
const NRL_BALC=0x77726a,NRL_CESS=0x8b857a,NRL_SLPC=0x9c978d,NRL_RAILC=0x5f5249,NRL_HEAD=0xb9bdc3,NRL_PANEL=0x8d8a83,NRL_FENCE=0x6b6f72;
// (the lines: each a list of [plan line, first point, last point] pieces joined in order (a piece backwards if first > last))
const NRL_LINES=[{name:'Ashby - Kingsford Central',parts:[['RAIL',0,7,12],['RAIL',1,2,0]]}];
const NRL_XO=80,NRL_XG=25;  // (a crossover's length, and how far beyond a terminus's platforms it starts: part 3)
const NRL_GC=32,nrlKey=(gx,gz)=>(gx+8192)*16384+gz+8192;
const NRL={g:new Map(),lines:[],stations:[],xs:[],ready:false};

// the plan's points of a line, in world metres
function nrlPlan(L){const out=[];for(const [k,li,a,b] of L.parts){const P=NW[k][li],step=a<=b?1:-1;for(let i=a;step>0?i<=b:i>=b;i+=step){const w=NW.toWorld(P[i][0],P[i][1]);
    if(out.length&&Math.hypot(out[out.length-1][0]-w[0],out[out.length-1][1]-w[1])<1)continue;out.push(w);}}return out;}
// (the stations on a line P (points): the plan's stations within 150 m, towns within 600 m; each at its nearest point)
function nrlFind(P,s){const S=[],near=(x,z)=>{let bi=0,bd=1e18;for(let i=0;i<P.length;i++){const d=(P[i][0]-x)**2+(P[i][1]-z)**2;if(d<bd){bd=d;bi=i;}}return [bi,Math.sqrt(bd)];};
  for(const St of NW.STATIONS){if(/Junction$/.test(St[0]))continue;const [x,z]=NW.toWorld(St[1],St[2]),[i,d]=near(x,z);if(d<150)S.push({name:St[0],i,s:s[i],kind:'city'});}
  for(const T of NW.TOWNS){const [x,z]=NW.toWorld(T[1],T[2]),[i,d]=near(x,z);if(d<600&&!S.some(q=>Math.abs(q.s-s[i])<400))S.push({name:T[0],i,s:s[i],kind:'town',at:[x,z]});}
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
    nrdProfile(E);nrdFinish(E);E.lx=[];NRD.rails.push(E);NRL.lines.push(E);nrlPlatforms(E);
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
function nrlDraw(E,i,bk,wq,P,boxes,v,G,hl,gl,seats){const j=i+1,C=E.C,hw=C.hw,sh=hw+C.sh;
  const at=(k,o,dy)=>v(E.pts[k][0]+E.nrm[k][0]*o,E.y[k]+dy,E.pts[k][1]+E.nrm[k][1]*o);
  const up=(q,col)=>wq(q,[0,1,0],col);
  const lx=nrlInX(E,(E.s[i]+E.s[j])/2);
  if(E.pf&&!bk&&!lx)nrlPlat(E,i,wq,P,G,boxes,hl,gl,seats,v);  // (a station's platforms, canopies or shed)
  const [na,ma]=E.nrm[i],tx=E.pts[j][0]-E.pts[i][0],tz=E.pts[j][1]-E.pts[i][1],tl=Math.hypot(tx,tz)||1;
  if(lx){// a level crossing: concrete panels between and beside the rails at the road's surface, the rails' heads in them
    const yt=NRL_TOP+0.004;for(const g of [-NRL_G,NRL_G]){up([at(i,g-1.25,yt),at(i,g+1.25,yt),at(j,g+1.25,yt),at(j,g-1.25,yt)],NRL_PANEL);
      for(const r of [-NRL_GA,NRL_GA]){up([at(i,g+r-0.04,yt+0.006),at(i,g+r+0.04,yt+0.006),at(j,g+r+0.04,yt+0.006),at(j,g+r-0.04,yt+0.006)],NRL_HEAD);
        up([at(i,g+r+0.04*Math.sign(-r),yt+0.005),at(i,g+r+0.11*Math.sign(-r),yt+0.005),at(j,g+r+0.11*Math.sign(-r),yt+0.005),at(j,g+r+0.04*Math.sign(-r),yt+0.005)],0x2c2a28);}}  // (the flangeway inside each rail)
    // the crossing's posts, drawn by the stretch it's in: a pole, a crossbuck, the lights' black board with two red lamps
    // (lit by js/nwtrains.js), the barrier's motor box on the right-hand ones (its boom: js/nwtrains.js); solid
    const X=lx[2];if(X.R===E&&X.k>=i&&X.k<j)for(const Q of nrlXPosts(X)){const [lx2,,lz2]=v(Q.x,0,Q.z),y=Q.y,[fx,fz]=Q.f,cx=-fz,cz=fx;
      P.cyl(lx2,y-0.4,lz2,0.09,3.75,0xe8e6e0,8,0.07);
      const bd=(o,h,w,hh,col,d)=>{const q=(a,b)=>v(Q.x+cx*a+fx*d,y+b,Q.z+cz*a+fz*d);wq([q(o-w,h),q(o+w,h),q(o+w,h+hh),q(o-w,h+hh)],[fx,0,fz],col);};
      bd(0,2.12,0.62,0.62,0x15171a,0.1);for(const e of [-0.38,0.38]){const [ex,ey,ez]=v(Q.x+cx*e+fx*0.13,y+2.43,Q.z+cz*e+fz*0.13);P.cyl(ex,ey-0.13,ez,0.14,0.26,0x3a1210,10);}
      for(const sgn of [-1,1]){const q=(a,b)=>v(Q.x+cx*a+fx*0.12,y+3.15+b,Q.z+cz*a+fz*0.12),L=0.62,W=0.09,c=Math.SQRT1_2;  // (a crossbuck: two boards crossing at 45 degrees)
        const p=(l,w)=>q((l*sgn-w)*c,(l+w*sgn)*c);wq([p(-L,-W),p(L,-W),p(L,W),p(-L,W)],[fx,0,fz],sgn>0?0xf4f2ec:0xf0eee6);}
      if(Q.boom){const [mx,,mz]=v(Q.x+Q.ax*0.35,0,Q.z+Q.az*0.35);P.box(mx-0.25,y,mz-0.25,0.5,1.15,0.5,0xe8e6e0);}
      boxes.push([Q.x-0.3,Q.z-0.3,Q.x+0.3,Q.z+0.3,y+3.6,y-0.5]);}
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
  // a crossover: two more rails along its S-curve between the tracks, and timbers across the gap under it
  {const Z=nrlXoAt(E,(E.s[i]+E.s[j])/2);if(Z){const o0=nrlXoOff(Z)(E.s[i]),o1=nrlXoOff(Z)(E.s[j]);
    for(const r of [-NRL_GA,NRL_GA]){up([at(i,o0+r-0.036,NRL_TOP+0.003),at(i,o0+r+0.036,NRL_TOP+0.003),at(j,o1+r+0.036,NRL_TOP+0.003),at(j,o1+r-0.036,NRL_TOP+0.003)],NRL_HEAD);
      for(const sg of [-1,1])wq([at(i,o0+r+sg*0.036,NRL_SLP),at(j,o1+r+sg*0.036,NRL_SLP),at(j,o1+r+sg*0.036,NRL_TOP+0.003),at(i,o0+r+sg*0.036,NRL_TOP+0.003)],[na*sg,0,ma*sg],NRL_RAILC);}
    for(const f of [0.25,0.75]){const l=(a,b)=>a+(b-a)*f,px=l(E.pts[i][0],E.pts[j][0]),pz=l(E.pts[i][1],E.pts[j][1]),py=l(E.y[i],E.y[j])+NRL_SLP,c=(o,a)=>v(px+na*o+tx/tl*a,py,pz+ma*o+tz/tl*a);
      up([c(-0.62,-0.13),c(0.62,-0.13),c(0.62,0.13),c(-0.62,0.13)],NRL_SLPC);}}}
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
function nrlSurf(R,d,ry,k,si){if(R.pf&&si!==undefined){const w=R.pf[si][k];if(w>0&&d>NRL_PE-0.05&&d<w)return ry+NRL_PH;}  // (a platform's top)
  if(R.bk[k])return d<R.C.hw?ry+NRL_BAL:d<R.C.hw+NRD_WW-0.25?ry+NRD_Y+0.15:null;
  if(d<NRL_BW)return ry+NRL_BAL;if(d<R.C.hw)return ry+NRL_BAL+(0.06-NRL_BAL)*(d-NRL_BW)/(R.C.hw-NRL_BW);if(d<R.C.hw+R.C.sh)return ry+0.06;return null;}

// stations' platforms (from nrlSetup): S.kind 'town' or 'city'; S.side (+1: the town or city is on the line's right, E.nrm);
// a side platform along each track from NRL_PE to S.pb from the middle, S.L either side of the station's point, its top
// NRL_PH over the formation (E.pf[side][i]: its back's distance, 0 none); S.yP the platforms' level; S.fbU where the
// footbridge crosses (the station's frame: u = S.side * (s - S.s), v toward the town or city); S.open: stretches [si, s0, s1]
// where a platform's back opens onto the building or concourse; S.can: canopies [si, s0, s1]; S.shed: a city's train shed
function nrlPlatforms(E){const n=E.n;E.pf=[new Float32Array(n),new Float32Array(n)];nrlXoSet(E);
  for(const S of E.st){const city=S.kind==='city',[px,pz]=S.p,[nx,nz]=E.nrm[S.i];
    let at=S.at;if(!at){let bd=1e18;for(const C of NW.CITIES){const [x,z]=NW.toWorld(C[1],C[2]),d=(x-px)**2+(z-pz)**2;if(d<bd){bd=d;at=[x,z];}}}
    S.side=Math.sign((at[0]-px)*nx+(at[1]-pz)*nz)||1;S.city=city;S.pb=city?11:9.2;S.L=city?110:95;S.yP=E.y[S.i]+NRL_PH;S.fbU=city?-30:30;S.si=S.side>0?1:0;
    for(let i=0;i<n;i++)if(Math.abs(E.s[i]-S.s)<=S.L)E.pf[0][i]=E.pf[1][i]=S.pb;
    const su=u=>S.s+S.side*u;  // (rail distance of frame u)
    S.open=[[S.si,...[su(city?-13:-18),su(city?13:18)].sort((a,b)=>a-b)]];
    S.can=city?[]:[[S.si,S.s-26,S.s+26],[1-S.si,S.s-14,S.s+14]];S.shed=city?[S.s-75,S.s+75]:null;
    // furniture along each platform: benches, lamps (not under a canopy or the shed), name boards, bins; clear of the
    // footbridge's stairs and the building's doors
    const fb=[su(S.fbU-2),su(S.fbU+11)].sort((a,b)=>a-b),busy=s=>s>fb[0]&&s<fb[1]||Math.abs(s-S.s)<5,cov=(si,s)=>S.shed&&s>S.shed[0]&&s<S.shed[1]||S.can.some(c=>c[0]===si&&s>c[1]&&s<c[2]);
    S.items=[];const md=(a,m)=>((a%m)+m)%m;for(const si of [0,1])for(let u=-2*Math.floor((S.L-6)/2);u<=S.L-6;u+=2){const s=S.s+u;if(busy(s))continue;const k=Math.round(u);
      if(md(k,18)===0)S.items.push({s,si,kind:'bench'});else if(md(k,14)===4&&!cov(si,s))S.items.push({s,si,kind:'lamp'});else if(md(k,40)===10)S.items.push({s,si,kind:'name'});else if(md(k,30)===16)S.items.push({s,si,kind:'bin'});}}}
// the station of rail E whose platforms reach distance s along it, or null
// the crossovers (part 3): before each end station a train coming in crosses from its own track (on its right) to the
// other one, so it leaves on its right again. E.xo: [s0, s1] zones; along them the crossing rails' offset from the middle
// eases from +NRL_G (at s0) to -NRL_G (at s1), whichever way a train runs through it
function nrlXoSet(E){E.xo=[];if(E.st.length<2)return;const A=E.st[0],B=E.st[E.st.length-1],a=A.s+A.L+NRL_XG,b=B.s-B.L-NRL_XG;
  E.xo.push({s0:a,s1:a+NRL_XO,S:A},{s0:b-NRL_XO,s1:b,S:B});}
const nrlXoOff=Z=>s=>{const t=clamp((s-Z.s0)/(Z.s1-Z.s0),0,1);return NRL_G*(1-2*t*t*(3-2*t));};
const nrlXoAt=(E,s)=>{if(E.xo)for(const Z of E.xo)if(s>=Z.s0&&s<=Z.s1)return Z;return null;};
// a level crossing's posts (world): on each side of the line, at each kerb, a post with flashing lights facing traffic
// coming up to it and a crossbuck; the one on traffic's right has a barrier whose boom, down, reaches across its half
// of the road (bx, bz the pivot, ax, az the way it points down, len). f: the way the lights face (toward traffic)
function nrlXPosts(X){if(X.posts)return X.posts;const E=X.E,R=X.R,i=clamp(X.i,1,E.n-2),[px,pz]=E.pts[i],tx0=E.pts[i+1][0]-E.pts[i-1][0],tz0=E.pts[i+1][1]-E.pts[i-1][1],tl=Math.hypot(tx0,tz0)||1,tx=tx0/tl,tz=tz0/tl;
  const [nx,nz]=E.nrm[i],hw=E.C.hw,a=(R.C.hw+R.C.sh+1.4)/Math.max(0.3,X.sin),out=[];
  for(const sg of [-1,1])for(const rt of [1,-1]){const o=-sg*rt*(hw+0.75),x=X.x+tx*sg*a+nx*o,z=X.z+tz*sg*a+nz*o,y=E.y[clamp(i+Math.round(sg*a/NRD_STEP),0,E.n-1)]+NRD_Y;
    out.push({x,z,y,f:[tx*sg,tz*sg],boom:rt===1,ax:sg*rt*nx,az:sg*rt*nz,len:hw+0.45});}  // (f: facing away from the line, toward traffic; the boom from its kerb toward the middle)
  return X.posts=out;}
const nrlStAt=(E,s)=>{for(const S of E.st)if(Math.abs(s-S.s)<=S.L+2)return S;return null;};
// one stretch's platforms (nrlDraw): paving with a white coping and a yellow line along the edge, the edge's face, the back's
// face and a railing (not where it opens onto the building), the ends closed by a railing; the furniture standing in this
// stretch; a town's canopies (iron columns, a ridged roof, a saw-tooth valance, lanterns under it), a city's train shed
function nrlPlat(E,i,wq,P,G,boxes,hl,gl,seats,v){const j=i+1,S=nrlStAt(E,(E.s[i]+E.s[j])/2);if(!S)return;const Y=NRL_PH,[na,ma]=E.nrm[i];
  const at=(k,o,dy)=>v(E.pts[k][0]+E.nrm[k][0]*o,E.y[k]+dy,E.pts[k][1]+E.nrm[k][1]*o);
  const pave=(q,mk,col)=>{let a=0;for(let e=0;e<4;e++){const p=q[e],nn=q[(e+1)%4];a+=p[0]*nn[2]-nn[0]*p[2];}if(a>0){q=q.slice().reverse();mk=mk.slice().reverse();}P.quad(q,[0,1,0],col);sdPave(P,mk);};
  const tx=E.pts[j][0]-E.pts[i][0],tz=E.pts[j][1]-E.pts[i][1],tl=Math.hypot(tx,tz)||1,ux=tx/tl,uz=tz/tl;
  const open=(si,s)=>S.open.some(o=>o[0]===si&&s>o[1]&&s<o[2]);
  for(const sg of [-1,1]){const si=sg>0?1:0,w0=E.pf[si][i],w1=E.pf[si][j];if(!(w0>0&&w1>0))continue;
    const s0=E.s[i],s1=E.s[j],sm=(s0+s1)/2;
    wq([at(i,sg*NRL_PE,Y),at(i,sg*(NRL_PE+0.45),Y),at(j,sg*(NRL_PE+0.45),Y),at(j,sg*NRL_PE,Y)],[0,1,0],0xdad5c7);  // (the coping)
    P.uvy=SD_PAINT;wq([at(i,sg*(NRL_PE+0.45),Y+0.003),at(i,sg*(NRL_PE+0.57),Y+0.003),at(j,sg*(NRL_PE+0.57),Y+0.003),at(j,sg*(NRL_PE+0.45),Y+0.003)],[0,1,0],0xe2bd2a);P.uvy=undefined;
    pave([at(i,sg*(NRL_PE+0.45),Y),at(i,sg*w0,Y),at(j,sg*w1,Y),at(j,sg*(NRL_PE+0.45),Y)],[[s0,0],[s0,w0-NRL_PE],[s1,w1-NRL_PE],[s1,0]],0xaaa59b);
    wq([at(i,sg*NRL_PE,0.3),at(j,sg*NRL_PE,0.3),at(j,sg*NRL_PE,Y),at(i,sg*NRL_PE,Y)],[-na*sg,0,-ma*sg],0x8d887e);  // (the edge, toward the track)
    const nout=[na*sg,0,ma*sg];
    if(!open(si,sm)){wq([at(i,sg*w0,-0.8),at(j,sg*w1,-0.8),at(j,sg*w1,Y),at(i,sg*w0,Y)],nout,0x8e6150);
      const A=at(i,sg*(w0-0.08),Y),B=at(j,sg*(w1-0.08),Y);trRail(P,sg>0?B:A,sg>0?A:B,nout,0x2e4a3c,0);
      const [ax,az]=E.pts[i],[bx,bz]=E.pts[j],o=sg*(w0-0.1);boxes.push(oBoxMake((ax+bx)/2+na*o,(az+bz)/2+ma*o,Math.atan2(-uz,ux),tl/2+0.05,0.1,E.y[i]+Y+1.05,E.y[i]+Y-0.5));}
    // (an end: its face, and a railing across the platform)
    for(const [k,d] of [[i,-1],[j,1]]){const kk=k+d;if(kk>=0&&kk<E.n&&E.pf[si][kk]>0)continue;const w=E.pf[si][k],nd=[ux*d,0,uz*d];
      wq([at(k,sg*NRL_PE,0.3),at(k,sg*w,0.3),at(k,sg*w,Y),at(k,sg*NRL_PE,Y)],nd,0x8d887e);
      const A=at(k,sg*NRL_PE,Y),B=at(k,sg*w,Y);trRail(P,A,B,nd,0x2e4a3c,0);
      const [px,pz]=E.pts[k],o=sg*(NRL_PE+w)/2;boxes.push(oBoxMake(px+na*o,pz+ma*o,Math.atan2(-uz,ux),0.1,(w-NRL_PE)/2,E.y[k]+Y+1.05,E.y[k]+Y-0.5));}
    // the furniture in this stretch
    for(const I of S.items){if(I.si!==si||I.s<s0||I.s>=s1)continue;const Q=nrdPt(E,I.s),fx=-Q.nx*sg,fz=-Q.nz*sg,qx=(o)=>Q.x+Q.nx*sg*o,qz=(o)=>Q.z+Q.nz*sg*o,y=Q.y+Y;
      if(I.kind==='bench'){const o=NRL_PE+3.1,x=qx(o),z=qz(o),bx=Q.nz,bz=-Q.nx;nrdObox(wq,v,x,z,bx,bz,1.0,0.22,y+0.42,y+0.48,0x7a5a3c);nrdObox(wq,v,x-fx*0.22,z-fz*0.22,bx,bz,1.0,0.04,y+0.48,y+0.95,0x7a5a3c);
        for(const e of [-0.85,0.85])nrdObox(wq,v,x+bx*e,z+bz*e,bx,bz,0.04,0.22,y,y+0.42,0x2e3236);boxes.push(oBoxMake(x,z,Math.atan2(-bz,bx),1.0,0.25,y+0.5,y-0.2));
        seat({seats},x-bx*0.95,z-bz*0.95,x+bx*0.95,z+bz*0.95,y+0.48,fx,fz);}
      else if(I.kind==='lamp'){const o=(sg>0?w1:w0)-0.55,x=qx(o),z=qz(o),[lx,,lz]=v(x,0,z);P.cyl(lx,y,lz,0.09,3.6,0x2e3a34,8,0.06);P.box(lx-0.17,y+3.6,lz-0.17,0.34,0.06,0.34,0x2e3a34);G.box(lx-0.14,y+3.66,lz-0.14,0.28,0.36,0.28,0xfff0c8);P.cyl(lx,y+4.02,lz,0.24,0.2,0x2e3a34,8,0.02);
        hl.push(x,y+3.7,z,12,0.45);gl.push(x,y+3.8,z,1.2,1,0.93,0.76);boxes.push([x-0.15,z-0.15,x+0.15,z+0.15,y+4,y-0.5]);}
      else if(I.kind==='bin'){const o=(sg>0?w1:w0)-0.7,[lx,,lz]=v(qx(o),0,qz(o));P.cyl(lx,y,lz,0.26,0.9,0x2c4a3a,10,0.24);P.cyl(lx,y+0.9,lz,0.28,0.06,0x1f3329,10);}
      else if(I.kind==='name'){const o=(sg>0?w1:w0)-0.35,x=qx(o),z=qz(o),Lb=Math.max(3.2,S.name.length*0.62+0.8),[lx,,lz]=v(x,0,z),F=trWall(lx,lz,fx,fz,Lb),EK=frKit({P,G},F);
        for(const e of [0.3,Lb-0.3]){const [cx2,,cz2]=F.at(e,-0.06,0);P.cyl(cx2,y,cz2,0.06,2.7,0x2e3a34,6);}
        EK.slab(P,0,Lb,y+1.85,y+2.6,-0.05,0.02,0x1f3f6e,'ftlrb');EK.text(G,S.name.toUpperCase(),Lb/2,y+2.02,0.03,0.08,0xf4f1e8);}}
    // a town's canopy: columns every 6 m, a roof sloping down toward the track, its underside, a white saw-tooth valance, lanterns
    if(S.can.some(c=>c[0]===si&&sm>c[1]&&sm<c[2])){const ob=sg*(Math.max(w0,w1)-0.1),of=sg*(NRL_PE+0.75),yb=Y+3.35,yf=Y+3.0;
      wq([at(i,ob,yb),at(j,ob,yb),at(j,of,yf),at(i,of,yf)],[-na*sg*0.1,1,-ma*sg*0.1],0x4d5560);
      wq([at(i,ob,yb-0.12),at(j,ob,yb-0.12),at(j,of,yf-0.12),at(i,of,yf-0.12)],[0,-1,0],0xd8d2c2);{const nn=P.n,m=nn.length;for(let e=0;e<4;e++){nn[m-12+e*3]=0;nn[m-11+e*3]=1;nn[m-10+e*3]=0;}}  // (underneath: lit as if facing up)
      for(const d of [1,-1]){const n=[-na*sg*d,0,-ma*sg*d];wq([at(i,of,yf-0.3),at(j,of,yf-0.3),at(j,of,yf),at(i,of,yf)],n,0xf0ece2);
        for(let q=0;q<4;q++){const t0=q/4,t1=(q+1)/4,tm=(t0+t1)/2,l=(a,b,t)=>a+(b-a)*t,p=(t,dy)=>{const x=l(E.pts[i][0],E.pts[j][0],t)+na*of,z=l(E.pts[i][1],E.pts[j][1],t)+ma*of;return v(x,l(E.y[i],E.y[j],t)+dy,z);};
          wq([p(t0,yf-0.3),p(t1,yf-0.3),p(tm,yf-0.55),p(tm,yf-0.55)],n,0xf0ece2);}}
      if(i%3===0){const oc=sg*(Math.max(w0,w1)-1.3),[cx2,cy2,cz2]=at(i,oc,Y);P.cyl(cx2,cy2,cz2,0.11,yb-Y-0.15,0x2e4a3c,8,0.09);P.cyl(cx2,cy2,cz2,0.16,0.5,0x2e4a3c,8,0.11);
        const t1=at(i,oc,yb-0.6),t2=at(i,(oc+of)/2,yf-0.15);P.tube(t1[0],t1[1],t1[2],t2[0],t2[1],t2[2],0.05,0.05,0x2e4a3c,4);
        const [px,pz]=E.pts[i];boxes.push([px+na*oc-0.15,pz+ma*oc-0.15,px+na*oc+0.15,pz+ma*oc+0.15,E.y[i]+yb,E.y[i]+Y-0.5]);}
      if(i%3===1){const ol=sg*(NRL_PE+2.6),[lx,ly,lz]=at(i,ol,yf-0.05);P.tube(lx,ly-0.5,lz,lx,ly,lz,0.02,0.02,0x2e3a34,4);G.box(lx-0.13,ly-0.85,lz-0.13,0.26,0.35,0.26,0xfff0c8);
        const [px,pz]=E.pts[i];hl.push(px+na*ol,E.y[i]+yf-0.7,pz+ma*ol,11,0.4);}}}
  // a city's train shed over both platforms and the tracks: an arched roof on iron ribs every 8 m from columns at the
  // platforms' backs, zinc with a glazed band along its crown, lamps hung from the ribs
  if(S.shed&&(E.s[i]+E.s[j])/2>S.shed[0]&&(E.s[i]+E.s[j])/2<S.shed[1]){const W=S.pb+0.6,ys=Y+6.5,yc=Y+14,N=12,ap=q=>{const th=Math.PI*q/N;return [W*Math.cos(th),ys+(yc-ys)*Math.sin(th)];};
    for(let q=0;q<N;q++){const [o0,h0]=ap(q),[o1,h1]=ap(q+1),om=(o0+o1)/2,hm=(h0+h1)/2,col=q>=4&&q<8?0xb8ccd4:0x59626b,nn=[na*om/W,(hm-ys)/(yc-ys)+0.2,ma*om/W];
      wq([at(i,o0,h0),at(i,o1,h1),at(j,o1,h1),at(j,o0,h0)],nn,col);
      wq([at(i,o0,h0-0.1),at(i,o1,h1-0.1),at(j,o1,h1-0.1),at(j,o0,h0-0.1)],[-nn[0],-nn[1],-nn[2]],q>=4&&q<8?0xd6e4ea:0x8a949c);{const pn=P.n,m=pn.length;for(let e=0;e<4;e++){pn[m-12+e*3]=0;pn[m-11+e*3]=1;pn[m-10+e*3]=0;}}
      if(i%4===0){const a=at(i,o0,h0-0.15),b=at(i,o1,h1-0.15);P.tube(a[0],a[1],a[2],b[0],b[1],b[2],0.14,0.14,0x2c3632,5);}}
    if(i%4===0){for(const sg of [-1,1]){const [cx2,cy2,cz2]=at(i,sg*(W-0.25),Y);P.cyl(cx2,cy2,cz2,0.24,ys-Y,0x2c3632,8,0.2);P.cyl(cx2,cy2,cz2,0.36,0.7,0x2c3632,8,0.26);
        const [px,pz]=E.pts[i];boxes.push([px+na*sg*(W-0.25)-0.3,pz+ma*sg*(W-0.25)-0.3,px+na*sg*(W-0.25)+0.3,pz+ma*sg*(W-0.25)+0.3,E.y[i]+ys,E.y[i]+Y-1]);}
      for(const o of [-6.5,6.5]){const [lx,ly,lz]=at(i,o,Y+6.2);P.tube(lx,ly,lz,lx,ly+2.5,lz,0.02,0.02,0x2e3a34,4);G.box(lx-0.3,ly-0.35,lz-0.3,0.6,0.35,0.6,0xfff4d8);const [px,pz]=E.pts[i];hl.push(px+na*o,E.y[i]+Y+5.6,pz+ma*o,16,0.45);}}}}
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
export {NRL_XO,NRL_XG,nrlXoSet,nrlXoOff,nrlXoAt,nrlXPosts,NRL_CLS,NRL_G,NRL_GA,NRL_BAL,NRL_SLP,NRL_TOP,NRL_BW,NRL_PLAT,NRL_LV,NRL_TAIL,NRL_OVER,NRL_LX,NRL_BALC,NRL_CESS,NRL_SLPC,
  NRL_RAILC,NRL_HEAD,NRL_PE,NRL_PH,nrlPlatforms,nrlStAt,nrlPlat,NRL_GC,nrlKey,NRL_PANEL,NRL_FENCE,NRL_LINES,NRL,nrlPlan,nrlFind,nrlSetup,nrlCross,nrlInX,nrlDraw,nrlSurf,nrlCheck,nrlOnMini,nrlOnMap};

/* ---------- the street grower (step P3 of docs/new-world-build.md) ---------- */
/* A plain script, like js/nwrelief.js: the map page (docs/world-map.html) and the game both load it, after js/nwdata.js
   and js/nwrelief.js, so the streets the owner reviews on the map are the ones the game grows. It sets the global NSG.
   NSG.grow(name, R): a city's street plan from the plan (NW: its point, its built-up outline, the plan's main roads,
   railways, expressways, rivers, landmarks) and the relief (R: hgt and cls, as js/nwrelief.js makes them; the game keeps
   the same as NWW). Everything is in world metres (x east, z south; NW.toWorld), worked out from fixed numbers only, so
   it comes out the same every time and in both places.
   How: 1. the main roads (arterials): each of the plan's main roads into the city carried on to a market square in the
   middle, and rings round it; 2. the city cut into districts by them and by water, railways, expressways, landmarks and
   the outline (a raster of NSG_CELL m cells, flood-filled); 3. in each district, on its own, streets traced along a
   cross field (a direction and the one square to it at every point: round the market and along the arterials, along the
   contours on a slope), each kept about a block (dsep) from the streets beside it, from seeds by the arterials and then
   beside every street traced, so blocks come out about dsep across; 4. cleaned: short tails cut back to their last
   junction, streets too short dropped. Not owned by NW (its fingerprint, nwHash, would change and the land be made again). */
(()=>{'use strict';
const NW=globalThis.NW,clamp=(v,a,b)=>v<a?a:v>b?b:v;
const NSG_STUB=110,NSG_RING=2,NSG_BACK=22,NSG_COAST=0.4,NSG_TURN=0.06,NSG_BANK=20,NSG_XW=200,NSG_XIN=0.7,NSG_JGAP=30,NSG_TAIL=60,NSG_CELL=8,NSG_STEP=4,NSG_MIN=36,NSG_ANG=50*Math.PI/180;
// each city's character (only Kingsford so far): rings (radius, wobble), how strongly streets run round its middle, its blocks
const NSG_CITIES={
  Kingsford:{rings:[[430,0.07],[1060,0.09]],radial:1.4,radR:900,dsep:70,dsepIn:52,inR:520,plaza:46,seed:7,
    parks:4,parkL:220,parkW:90,parkGap:600,parkR:650}};  // (riverside parks: how many, how long, how much wider each side, how far apart, the distance from the market they're best at)
// the barriers in the raster, by kind (a street stops at any; only at an arterial does it join)
const B_ART=1,B_WATER=2,B_OUT=3,B_SITE=4,B_LINE=5,B_STEEP=6;

/* ---------- small helpers ---------- */
const W2=(p)=>p.map(q=>NW.toWorld(q[0],q[1]));
function resample(P,step){const out=[P[0].slice()];let acc=0;for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);let t=step-acc;
  while(t<=l){out.push([a[0]+(b[0]-a[0])*t/l,a[1]+(b[1]-a[1])*t/l]);t+=step;}acc=l-(t-step);}const e=P[P.length-1],o=out[out.length-1];if(Math.hypot(e[0]-o[0],e[1]-o[1])>step*0.3)out.push(e.slice());return out;}
function inPoly(P,x,z){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function segD(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(a[0]+dx*t-x,a[1]+dz*t-z);}
function len(P){let l=0;for(let i=1;i<P.length;i++)l+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return l;}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

/* the relief at a point: its height (bilinear on R.hgt) and whether it's water (R.cls 255: the sea or a lake) */
function sampler(R){const {S,W,H,MX0,MY0}=NW;
  const at=(x,z)=>{const u=clamp((x/1000+MX0)*S,0,W-1.001),v=clamp((z/1000+MY0)*S,0,H-1.001),i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j,k=j*W+i,a=R.hgt;
    return (a[k]*(1-fx)+a[k+1]*fx)*(1-fz)+(a[k+W]*(1-fx)+a[k+W+1]*fx)*fz;};
  const wet=(x,z)=>{const i=clamp(Math.round((x/1000+MX0)*S),0,W-1),j=clamp(Math.round((z/1000+MY0)*S),0,H-1);return R.cls[j*W+i]===255;};
  const urb=(x,z)=>{if(!R.urb)return 0;const i=clamp(Math.round((x/1000+MX0)*S),0,W-1),j=clamp(Math.round((z/1000+MY0)*S),0,H-1);return R.urb[j*W+i]/255;};
  return {h:at,wet,urb};}

/* ---------- the city's plan: its middle, outline, the plan's lines near it ---------- */
function cityPlan(name,R){const C=NW.CITIES.find(c=>c[0]===name);if(!C)return null;const [cx,cz]=NW.toWorld(C[1],C[2]);
  // (its outline: the URBAN shape before the ellipse round its middle)
  let out=null;for(let i=1;i<NW.URBAN.length;i++){const [v,p]=NW.URBAN[i];if(v===1&&Math.hypot(p.reduce((a,q)=>a+q[0],0)/p.length-C[1],p.reduce((a,q)=>a+q[1],0)/p.length-C[2])<0.3&&NW.URBAN[i-1][0]<1)out=W2(NW.spline(NW.URBAN[i-1][1],true,8));}
  if(!out)return null;
  const near=p=>p.some(q=>Math.hypot(q[0]-cx,q[1]-cz)<4000),lines=L=>L.map(p=>W2(NW.spline(p,false,8))).filter(near);
  const sites=NW.MARKS.filter(m=>Math.hypot(NW.toWorld(m[1],m[2])[0]-cx,NW.toWorld(m[1],m[2])[1]-cz)<1800).map(m=>({name:m[0],x:NW.toWorld(m[1],m[2])[0],z:NW.toWorld(m[1],m[2])[1],r:170}));
  return {name,x:cx,z:cz,out,main:lines(NW.MAIN),mway:lines(NW.MWAY),rail:lines(NW.RAIL).concat(lines(NW.BRANCH)),rivers:lines(NW.RIVERS).map(L=>riverOn(L,R)),sites,
    airports:NW.AIRPORTS.map(a=>{const ang=a[4]!=null?a[4]:a[0].length%3*0.5,L=(a[3]?0.85:0.4)*1000,[x,z]=NW.toWorld(a[1],a[2]),ux=Math.cos(ang),uz=Math.sin(ang);return {name:a[0],x,z,pts:[[x-ux*L,z-uz*L],[x+ux*L,z+uz*L]],r:a[3]?300:150};}).filter(a=>Math.hypot(a.x-cx,a.z-cz)<5000),
    stations:(NW.STATIONS||[]).filter(s=>!/Junction$/.test(s[0])).map(s=>{const [x,z]=NW.toWorld(s[1],s[2]);return {name:s[0],x,z};}).filter(s=>Math.hypot(s.x-cx,s.z-cz)<4000)};}
// a river's line carried straight on from an end to the water it reaches within 1.5 km, as the game carries it to the sea
// (js/nwwater.js: its line can stop short of the coast)
// Also its valley, as the game carves it (js/nwwater.js, nwWaterSetup and nwCarve): the water's level along it (from its source,
// the lowest the ground has been so far, never under the sea where it ends in it), and on each side how far out the valley's
// side (a bank NWR_BANK_H high, then a slope of 0.3 to 0.8 a metre, steeper the deeper the cut) meets the natural ground:
// lip[side][i]. Streets keep out of the valley; the riverside roads run along its top.
// (the lakes' levels, as js/nwwater.js sets them: the lower quarter of the ground inside, no more than 2 m over the low ground
// round its shore; per relief, worked out once)
const LAKES=new WeakMap();
function lakes(R){let L=LAKES.get(R);if(L)return L;const sm=sampler(R);
  L=NW.LAKES.map(cp=>{const P=NW.spline(cp,true,12).map(([a,b])=>NW.toWorld(a,b));let cx=0,cz=0;for(const [x,z] of P){cx+=x;cz+=z;}cx/=P.length;cz/=P.length;
    const ring=P.map(([x,z])=>{const dx=x-cx,dz=z-cz,l=Math.hypot(dx,dz)||1;return sm.h(x+dx/l*40,z+dz/l*40);}).sort((a,b)=>a-b);
    const inner=[];for(let i=0;i<=8;i++)for(const [x,z] of P)inner.push(sm.h(cx+(x-cx)*i/9,cz+(z-cz)*i/9));inner.sort((a,b)=>a-b);
    return {P,level:Math.max(-0.3,Math.min(inner[Math.floor(inner.length*0.25)],ring[Math.floor(ring.length*0.15)]+2))};});
  LAKES.set(R,L);return L;}
function riverOn(L,R){const sm=R?sampler(R):null;let P=resample(L,10),mouth=-1;
  if(sm)for(const end of [1,0]){const a=end?P[P.length-1]:P[0],b=end?P[P.length-2]:P[1],l=Math.hypot(a[0]-b[0],a[1]-b[1])||1,ux=(a[0]-b[0])/l,uz=(a[1]-b[1])/l,ext=[];
    if(sm.wet(a[0],a[1]))continue;for(let s=10;s<=1500;s+=10){const q=[a[0]+ux*s,a[1]+uz*s];ext.push(q);if(sm.wet(q[0],q[1])){P=end?P.concat(ext):ext.reverse().concat(P);mouth=end;break;}}}
  const n=P.length,lip=[new Float32Array(n).fill(30),new Float32Array(n).fill(30)];if(!sm)return {pts:P,lip};
  const g0=P.map(q=>sm.h(q[0],q[1])),fwd=mouth===1?true:mouth===0?false:g0[n-1]<=g0[0],ord=fwd?[...Array(n).keys()]:[...Array(n).keys()].reverse();
  // (from a lake within 200 m of its source: the lake's level)
  const s0=P[ord[0]];let run=1e9;for(const K of lakes(R))if(inPoly(K.P,s0[0],s0[1])||K.P.some((q,i)=>i&&segD(s0[0],s0[1],K.P[i-1],q)<200))run=Math.min(run,K.level);
  const w=new Float32Array(n);for(const i of ord){run=Math.min(run,g0[i]-0.6);w[i]=Math.max(run,mouth>=0?-0.8:-1e9);}
  for(let i=0;i<n;i++){const q=P[Math.min(n-1,i+1)],o=P[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1,cut=Math.max(0,g0[i]-w[i]),t=clamp((cut-30)/120,0,1),bk=0.3+0.5*t*t*(3-2*t),W=NW.riverW(sm.urb(P[i][0],P[i][1]),(fwd?i:n-1-i)/n,n*10)+2;  // (its half width as the game's: js/nwrelief.js)
    for(const sd of [0,1]){const nx=-dz/l*(sd?1:-1),nz=dx/l*(sd?1:-1);let e=W;
      for(;e<320;e+=5){const v=w[i]+0.4+Math.min(e-W,3.75)*0.8+Math.max(0,e-W-3.75)*bk;if(v>=sm.h(P[i][0]+nx*e,P[i][1]+nz*e))break;}lip[sd][i]=e;}}
  for(const L2 of lip){const c=L2.slice();for(let i=0;i<n;i++){let m=0;for(let j=Math.max(0,i-4);j<=Math.min(n-1,i+4);j++)m=Math.max(m,c[j]);L2[i]=m;}}  // (the widest within 40 m)
  return {pts:P,lip};}

/* ---------- 1. the arterials ---------- */
function arterials(P,K,sm,r){const g=arterialsG(P,K,sm,r);for(;;){const q=g.next();if(q.done)return q.value;}}
function* arterialsG(P,K,sm,r){const A=[],c=[P.x,P.z],inO=(x,z)=>x<1e8&&inPoly(P.out,x,z);
  // (a line kept to land and the outline: the pieces of it that are, at least min long)
  const pieces=(pts,min)=>{const out=[];let cur=[];for(const q of pts){if(inO(q[0],q[1])&&!sm.wet(q[0],q[1])&&!P.sites.some(s=>Math.hypot(q[0]-s.x,q[1]-s.z)<s.r))cur.push(q);else{if(cur.length)out.push(cur);cur=[];}}if(cur.length)out.push(cur);return out.filter(p=>len(p)>=min);};
  // radials: each main road's part inside the outline, carried on from its inner end to the market (straight, bent a little
  // round water: up to 40 degrees either way, whichever crosses least)
  const ends=[];
  for(const L of P.main){const pts=resample(L,10),ins=pts.map(q=>inO(q[0],q[1]));if(!ins.some(Boolean))continue;
    for(const [e,dir] of [[0,1],[pts.length-1,-1]]){if(!ins[e])continue;let k=e;while(k+dir>=0&&k+dir<pts.length&&ins[k+dir])k+=dir;
      const run=e<k?pts.slice(e,k+1):pts.slice(k,e+1).reverse();ends.push({run,a:Math.atan2(run[0][1]-c[1],run[0][0]-c[0])});}}
  // (from the main road's inner end on the way it was going, turning at most NSG_TURN a step toward the market, so the main
  // road runs on into it without a kink: the game carries the built road on along it, ext; away from water and the landmarks)
  for(const E of ends){const s=E.run[0],path=[s.slice()],q=E.run[Math.min(1,E.run.length-1)];let x=s[0],z=s[1],h=Math.atan2(s[1]-q[1],s[0]-q[0]);
    for(let n=0;n<600;n++){const d=Math.hypot(c[0]-x,c[1]-z);if(d<K.plaza+2)break;let best=null,bs=1e9,bh=h;const h0=Math.atan2(c[1]-z,c[0]-x);
      for(const da of [0,-0.5,0.5,-1].map(f=>f*NSG_TURN).concat([NSG_TURN])){const hh=h+da,nx=x+Math.cos(hh)*10,nz=z+Math.sin(hh)*10,dev=Math.abs(Math.atan2(Math.sin(h0-hh),Math.cos(h0-hh)));let sc=dev*4+(sm.wet(nx,nz)?50:0)+Math.abs(sm.h(nx,nz)-sm.h(x,z))*2;
        for(const S of P.sites)if(Math.hypot(nx-S.x,nz-S.z)<S.r+20)sc+=40;if(sc<bs){bs=sc;best=[nx,nz];bh=hh;}}
      [x,z]=best;h=bh;path.push(best);}
    const ext=smoothL(path,2);A.push({kind:'radial',pts:E.run.slice().reverse().concat(ext.slice(1)),ext,end:s.slice()});}
  yield 'radials';
  // the market square: a ring road round it (closed: its first point is its last), first, so the radials meet it
  {const pts=[];for(let i=0;i<=72;i++){const a=i/72*Math.PI*2;pts.push([c[0]+Math.cos(a)*K.plaza,c[1]+Math.sin(a)*K.plaza]);}pts[72]=pts[0].slice();A.unshift({kind:'square',pts,closed:true});}
  // rings: a wobbling circle round the market, kept to the outline and land, out round the landmarks
  for(const [R0,wob] of K.rings){const ph=r()*6.28,ph2=r()*6.28,pts=[];
    for(let i=0;i<=720;i++){const a=i/720*Math.PI*2;let R1=R0*(1+wob*Math.sin(3*a+ph)+wob*0.5*Math.sin(5*a+ph2));
      for(const S of P.sites){const dx=c[0]+Math.cos(a)*R1-S.x,dz=c[1]+Math.sin(a)*R1-S.z;if(Math.hypot(dx,dz)<S.r+40){const sd=Math.hypot(S.x-c[0],S.z-c[1]);R1=Math.max(R1,sd+S.r+40);}}
      pts.push([c[0]+Math.cos(a)*R1,c[1]+Math.sin(a)*R1]);}
    // (pulled in where an expressway runs within NSG_XW of it, but no nearer the middle than NSG_XIN of its radius)
    const xw=(x,z)=>P.mway.some(L=>L.some((m,i)=>i&&Math.abs(m[0]-x)<NSG_XW+300&&segD(x,z,L[i-1],m)<NSG_XW));
    const sp=smoothL(pts.map(q=>{const dx=q[0]-c[0],dz=q[1]-c[1],d=Math.hypot(dx,dz);let k=1;while(xw(c[0]+dx*k,c[1]+dz*k)&&k*d>R0*NSG_XIN)k-=12/d;return k*d>R0*NSG_XIN?[c[0]+dx*k,c[1]+dz*k]:[1e9,1e9];}),8);
    // (the circle's seam: a piece from its first point and one to its last are one road; all of it, a closed one)
    const ps=pieces(sp,0),f=ps[0],l=ps[ps.length-1];if(ps.length>1&&f[0]===sp[0]&&l[l.length-1]===sp[sp.length-1]){ps.pop();ps[0]=l.concat(f.slice(1));}
    for(const p of ps.filter(p=>len(p)>=260))A.push(ps.length===1&&p[0]===sp[0]&&p[p.length-1]===sp[sp.length-1]?{kind:'ring',pts:p,closed:true}:{kind:'ring',pts:p});}
  // riverside parks (K.parks of them; the owner, 2026-12-16): where a river's valley is narrowest to bridge, well away from the
  // market, the landmarks, each other and where arterials, railways and expressways cross it, its green is widened by K.parkW each side over K.parkL
  // (eased in and out over 60 m), the riverside roads going round its edge (Rv.park: the metres added at each point); a
  // footbridge across it in the middle, from one valley top to the other (bridge). P.parks: {ri, i, q, span, bridge, poly}
  yield 'rings';
  P.parks=[];for(const Rv of P.rivers)Rv.park=new Float32Array(Rv.pts.length);
  const nrm=(Q,i,sd)=>{const q=Q[Math.min(Q.length-1,i+1)],o=Q[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;return [-dz/l*(sd?1:-1),dx/l*(sd?1:-1)];};
  if(K.parks){const h=Math.round(K.parkL/20),cands=[],xs=A.filter(a=>a.kind!=='bank').concat(P.rail.concat(P.mway).map(L=>({pts:resample(L,10)}))),xg=new Map(),XC=40;
    for(const a of xs)for(const p of a.pts){const k=Math.floor(p[0]/XC)*65536+Math.floor(p[1]/XC);let L=xg.get(k);if(!L)xg.set(k,L=[]);L.push(p);}
    const xnear=(q,R)=>{const n=Math.ceil(R/XC),i=Math.floor(q[0]/XC),j=Math.floor(q[1]/XC);for(let u=-n;u<=n;u++)for(let v=-n;v<=n;v++)for(const p of xg.get((i+u)*65536+j+v)||[])if(Math.hypot(p[0]-q[0],p[1]-q[1])<R)return true;return false;};
    P.rivers.forEach((Rv,ri)=>{const Q=Rv.pts,n=Q.length;
      for(let i=h;i<n-h;i+=2){const q=Q[i],d=Math.hypot(q[0]-c[0],q[1]-c[1]);if(d<K.plaza+250)continue;let ok=true;
        for(let k=Math.max(0,i-h-6);k<=Math.min(n-1,i+h+6)&&ok;k++){const p=Q[k];if(!inO(p[0],p[1])||sm.wet(p[0],p[1])||P.sites.some(S=>Math.hypot(p[0]-S.x,p[1]-S.z)<S.r+80))ok=false;}
        if(!ok||xnear(q,K.parkL/2+60))continue;
        // (nor where its riverside roads, pushed out round it, would come within 40 m of another main road)
        for(let k=i-h;k<=i+h&&ok;k+=2)for(const sd of [0,1]){const [nx,nz]=nrm(Q,k,sd),e=Rv.lip[sd][k]+NSG_BANK+K.parkW;if(xnear([Q[k][0]+nx*e,Q[k][1]+nz*e],40)){ok=false;break;}}
        if(!ok)continue;
        const span=Rv.lip[0][i]+Rv.lip[1][i];cands.push({ri,i,q,span,sc:span+Math.abs(d-K.parkR)*0.08});}});
    cands.sort((a,b)=>a.sc-b.sc);
    for(const C of cands){if(P.parks.length>=K.parks)break;if(!P.parks.some(o=>Math.hypot(o.q[0]-C.q[0],o.q[1]-C.q[1])<K.parkGap))P.parks.push(C);}
    for(const C of P.parks){const Rv=P.rivers[C.ri],Q=Rv.pts,n=Q.length,k0=Math.max(0,C.i-h-6),k1=Math.min(n-1,C.i+h+6);
      for(let k=k0;k<=k1;k++){const e=Math.abs(k-C.i)-h,t=e<=0?1:1-e/6;Rv.park[k]=Math.max(Rv.park[k],K.parkW*t*t*(3-2*t));}
      C.bridge=[0,1].map(sd=>{const [nx,nz]=nrm(Q,C.i,sd),e=Rv.lip[sd][C.i]+4;return [Q[C.i][0]+nx*e,Q[C.i][1]+nz*e];});
      const edge=sd=>{const out=[];for(let k=k0;k<=k1;k++){const [nx,nz]=nrm(Q,k,sd),e=Rv.lip[sd][k]+NSG_BANK+Rv.park[k]-8;out.push([Q[k][0]+nx*e,Q[k][1]+nz*e]);}return out;};
      C.poly=edge(0).concat(edge(1).reverse());}}
  yield 'parks';
  // riverside roads: along each bank of a river through the city, NSG_BANK from its middle (and round its parks), where
  // there's land in the outline
  for(const Rv of P.rivers){const pts=Rv.pts;for(const sd of [-1,1]){const off=pts.map((p,i)=>{const q=pts[Math.min(pts.length-1,i+1)],o=pts[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1,d=Rv.lip[sd>0?1:0][i]+NSG_BANK+Rv.park[i];return [p[0]-dz/l*sd*d,p[1]+dx/l*sd*d];});
    for(const p of pieces(smoothL(off,3),200))A.push({kind:'bank',pts:p});}}
  // (a riverside road or ring running on under NSG_STUB past the last main road it crosses (to the shore, the outline): cut
  // there, so it ends on that road (the owner, 2026-12-17: a junction with lights and hardly any road between the rivers' mouths))
  yield 'banks';
  const AG=new Map(),AC=40;A.forEach(b=>{for(let j=1;j<b.pts.length;j++){const u=b.pts[j-1],v=b.pts[j];for(let gi=Math.floor(Math.min(u[0],v[0])/AC);gi<=Math.floor(Math.max(u[0],v[0])/AC);gi++)for(let gj=Math.floor(Math.min(u[1],v[1])/AC);gj<=Math.floor(Math.max(u[1],v[1])/AC);gj++){const k=gi*65536+gj;let L=AG.get(k);if(!L)AG.set(k,L=[]);L.push([b,u,v]);}}});
  for(const a of A){if(a.kind!=='bank'&&a.kind!=='ring')continue;const P=a.pts,c=[0];for(let i=1;i<P.length;i++)c.push(c[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const xs=[];
    {for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i],seen=new Set();for(let gi=Math.floor(Math.min(p[0],q[0])/AC);gi<=Math.floor(Math.max(p[0],q[0])/AC);gi++)for(let gj=Math.floor(Math.min(p[1],q[1])/AC);gj<=Math.floor(Math.max(p[1],q[1])/AC);gj++)for(const S of AG.get(gi*65536+gj)||[]){const [b,u,v]=S;if(b===a||seen.has(S))continue;seen.add(S);if(Math.max(p[0],q[0])<Math.min(u[0],v[0])||Math.max(u[0],v[0])<Math.min(p[0],q[0])||Math.max(p[1],q[1])<Math.min(u[1],v[1])||Math.max(u[1],v[1])<Math.min(p[1],q[1]))continue;
      const r=(q[0]-p[0])*(v[1]-u[1])-(q[1]-p[1])*(v[0]-u[0]);if(Math.abs(r)<1e-9)continue;const t=((u[0]-p[0])*(v[1]-u[1])-(u[1]-p[1])*(v[0]-u[0]))/r,w=((u[0]-p[0])*(q[1]-p[1])-(u[1]-p[1])*(q[0]-p[0]))/r;
      if(t>=0&&t<=1&&w>=0&&w<=1)xs.push({i,t,s:c[i-1]+t*(c[i]-c[i-1]),x:p[0]+(q[0]-p[0])*t,z:p[1]+(q[1]-p[1])*t});}}}
    if(!xs.length)continue;xs.sort((u,v)=>u.s-v.s);const T=c[c.length-1],f=xs[0],l=xs[xs.length-1];let pts=P;
    if(T-l.s<NSG_STUB&&T-l.s>1)pts=pts.slice(0,l.i).concat([[l.x,l.z]]);if(f.s<NSG_STUB&&f.s>1&&f!==l)pts=[[f.x,f.z]].concat(pts.slice(f.i));a.pts=pts;}
  return A;}
function smoothL(P,w){const n=P.length,Q=P.map(p=>p.slice());for(let i=1;i<n-1;i++){let sx=0,sz=0,c=0;for(let j=Math.max(0,i-w);j<=Math.min(n-1,i+w);j++){sx+=P[j][0];sz+=P[j][1];c++;}Q[i]=[sx/c,sz/c];}return Q;}

/* ---------- 2. the raster: barriers and districts ---------- */
function* raster(P,A,K,sm){let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const q of P.out){x0=Math.min(x0,q[0]);z0=Math.min(z0,q[1]);x1=Math.max(x1,q[0]);z1=Math.max(z1,q[1]);}
  x0-=40;z0-=40;const C=NSG_CELL,nx=Math.ceil((x1+40-x0)/C),nz=Math.ceil((z1+40-z0)/C),bar=new Uint8Array(nx*nz),hh=new Float32Array(nx*nz);
  const X=i=>x0+(i+0.5)*C,Z=j=>z0+(j+0.5)*C;
  // (outside the outline, row by row: where its edges cross each row)
  for(let j=0;j<nz;j++){const z=Z(j),xs=[];for(let a=0,b=P.out.length-1;a<P.out.length;b=a++){const p=P.out[a],q=P.out[b];if((p[1]>z)!==(q[1]>z))xs.push(p[0]+(z-p[1])*(q[0]-p[0])/(q[1]-p[1]));}xs.sort((a,b)=>a-b);
    for(let i=0;i<nx;i++){const x=X(i);let k=0;while(k<xs.length&&xs[k]<x)k++;if(k%2===0)bar[j*nx+i]=B_OUT;hh[j*nx+i]=sm.h(x,Z(j));}if(j%24===23)yield 'raster rows';}
  // (water, kept back a cell or two; ground steeper than 1 in 4)
  const wet=new Uint8Array(nx*nz);for(let j=0;j<nz;j++){for(let i=0;i<nx;i++)if(sm.wet(X(i),Z(j)))wet[j*nx+i]=1;if(j%48===47)yield;}
  // (how far each cell is from water: a chamfer pass each way. Near the sea the game lets the land rise only so steeply from
  // the shore (nwH0, js/nwland.js: about 0.32 to 0.7 a metre), so a cell whose ground that would cut down by more than 2 m is
  // the coast's slope, not for streets)
  const dw=new Float32Array(nx*nz);for(let k=0;k<nx*nz;k++)dw[k]=wet[k]?0:1e9;const C1=C,C2=C*1.414;
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;let v=dw[k];if(i>0)v=Math.min(v,dw[k-1]+C1);if(j>0){v=Math.min(v,dw[k-nx]+C1);if(i>0)v=Math.min(v,dw[k-nx-1]+C2);if(i<nx-1)v=Math.min(v,dw[k-nx+1]+C2);}dw[k]=v;}
  for(let j=nz-1;j>=0;j--)for(let i=nx-1;i>=0;i--){const k=j*nx+i;let v=dw[k];if(i<nx-1)v=Math.min(v,dw[k+1]+C1);if(j<nz-1){v=Math.min(v,dw[k+nx]+C1);if(i<nx-1)v=Math.min(v,dw[k+nx+1]+C2);if(i>0)v=Math.min(v,dw[k+nx-1]+C2);}dw[k]=v;}
  yield 'raster water';
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;if(bar[k])continue;if(dw[k]<18||0.6+dw[k]*NSG_COAST<hh[k]-2){bar[k]=B_WATER;continue;}
    if(i>0&&j>0&&i<nx-1&&j<nz-1){const g=Math.hypot(hh[k+1]-hh[k-1],hh[k+nx]-hh[k-nx])/(2*C);if(g>0.25)bar[k]=B_STEEP;}}
  const stamp=(pts,r,v)=>{for(let s=1;s<pts.length;s++){const a=pts[s-1],b=pts[s],i0=Math.max(0,Math.floor((Math.min(a[0],b[0])-r-x0)/C)),i1=Math.min(nx-1,Math.floor((Math.max(a[0],b[0])+r-x0)/C)),j0=Math.max(0,Math.floor((Math.min(a[1],b[1])-r-z0)/C)),j1=Math.min(nz-1,Math.floor((Math.max(a[1],b[1])+r-z0)/C));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*nx+i;if(bar[k]&&bar[k]!==B_STEEP)continue;if(segD(X(i),Z(j),a,b)<r)bar[k]=v;}}};
  // (each river's valley and parks, green as far as its riverside roads: discs along each side covering 0 to its lip plus NSG_BANK)
  for(const Rv of P.rivers){const Q=Rv.pts;for(let i=0;i<Q.length;i++){const q=Q[Math.min(Q.length-1,i+1)],o=Q[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;
      for(const sd of [0,1]){const r=(Rv.lip[sd][i]+NSG_BANK+Rv.park[i]-12)/2,nx=-dz/l*(sd?1:-1),nz=dx/l*(sd?1:-1),cx=Q[i][0]+nx*r,cz=Q[i][1]+nz*r;stamp([[cx,cz],[cx+0.01,cz]],r+4,B_WATER);}}
    yield 'raster river';}for(const L of P.rail){stamp(L,16,B_LINE);yield 'raster rail';}for(const L of P.mway){stamp(L,30,B_LINE);yield 'raster mway';}
  for(const S of P.sites)stamp([[S.x,S.z],[S.x+0.01,S.z]],S.r,B_SITE);
  // (an airport: its runway and 300 m round it, as the relief makes it: js/nwrelief.js)
  for(const S of P.airports)stamp(S.pts,S.r,B_SITE);
  // (a station: its tracks within 170 m of its middle, 45 m either side, for its platforms, building and forecourt)
  for(const S of P.stations)for(const L of P.rail){const run=resample(L,10).filter(q=>Math.hypot(q[0]-S.x,q[1]-S.z)<170);if(run.length>1)stamp(run,45,B_SITE);}stamp([[P.x,P.z],[P.x+0.01,P.z]],K.plaza,B_SITE);
  yield 'raster lines';for(const a of A)stamp(a.pts,11,B_ART);yield 'raster arterials';
  // districts: the free cells, 4-connected
  const dis=new Int32Array(nx*nz).fill(-1),D=[];
  for(let k0=0;k0<nx*nz;k0++){if(bar[k0]||dis[k0]>=0)continue;const id=D.length,st=[k0];dis[k0]=id;let n=0,sx=0,sz=0;
    while(st.length){const k=st.pop();n++;sx+=k%nx;sz+=(k/nx)|0;const i=k%nx,j=(k/nx)|0;for(const q of [i>0?k-1:-1,i<nx-1?k+1:-1,j>0?k-nx:-1,j<nz-1?k+nx:-1])if(q>=0&&!bar[q]&&dis[q]<0){dis[q]=id;st.push(q);}}
    D.push({id,cells:n,ha:n*C*C/1e4,x:X(sx/n),z:Z(sz/n)});}
  return {x0,z0,nx,nz,C,bar,dis,D,X,Z,cell:(x,z)=>{const i=Math.floor((x-x0)/C),j=Math.floor((z-z0)/C);return i<0||j<0||i>=nx||j>=nz?-1:j*nx+i;}};}

/* ---------- 3. a district's streets ---------- */
// the cross field at (x, z): an angle (only mod 90 degrees matters), as the sum of each influence's (cos 4a, sin 4a)
function fieldAt(F,x,z){let s=0,c=0;const add=(a,w)=>{s+=Math.sin(4*a)*w;c+=Math.cos(4*a)*w;};
  const dx=x-F.P.x,dz=z-F.P.z,d=Math.hypot(dx,dz);add(Math.atan2(dz,dx),F.K.radial*Math.exp(-d/F.K.radR));
  for(const q of F.artNear(x,z))add(q.a,1.6/(1+(q.d/55)**2));
  const e=6,gx=(F.sm.h(x+e,z)-F.sm.h(x-e,z))/(2*e),gz=(F.sm.h(x,z+e)-F.sm.h(x,z-e))/(2*e),g=Math.hypot(gx,gz);if(g>0.01)add(Math.atan2(gx,-gz),Math.min(4,(g/0.05)**2));
  add(F.base,0.25);return Math.atan2(s,c)/4;}
function* grow(P,A,K,sm,G,did,r){const D=G.D[did],dsep=Math.hypot(D.x-P.x,D.z-P.z)<K.inR?K.dsepIn:K.dsep,dtest=dsep*0.5,lines=[],samp=new Map(),SC=16;
  // (the arterials' pieces near a point, with their direction)
  const ag=new Map();for(const a of A)for(let i=1;i<a.pts.length;i++){const p=a.pts[i-1],q=a.pts[i],k=Math.floor((p[0]+q[0])/2/64)*65536+Math.floor((p[1]+q[1])/2/64);let L=ag.get(k);if(!L)ag.set(k,L=[]);L.push([p,q]);}
  const F={P,K,sm,base:r()*Math.PI/2,artNear:(x,z)=>{const out=[];const gi=Math.floor(x/64),gj=Math.floor(z/64);for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(const [p,q] of ag.get((gi+a)*65536+gj+b)||[]){const d=segD(x,z,p,q);if(d<180)out.push({d,a:Math.atan2(q[1]-p[1],q[0]-p[0])});}
    out.sort((u,v)=>u.d-v.d);return out.slice(0,2);}};
  const key=(x,z)=>Math.floor(x/SC)*65536+Math.floor(z/SC);
  // (is there a street's point within d of (x, z) running nearly the same way (dx, dz)? own: the line being traced, its last few points skipped)
  const close=(x,z,dx,dz,d,own,from)=>{const R=Math.ceil(d/SC);const gi=Math.floor(x/SC),gj=Math.floor(z/SC);
    for(let a=-R;a<=R;a++)for(let b=-R;b<=R;b++)for(const s of samp.get((gi+a)*65536+gj+b)||[]){if(s.l===own&&s.i>from-8)continue;if(Math.abs(s.dx*dx+s.dz*dz)<0.7)continue;if(Math.hypot(s.x-x,s.z-z)<d)return true;}return false;};
  const free=(x,z)=>{const k=G.cell(x,z);return k>=0&&G.dis[k]===did;};
  // (one way along the field from (x, z) heading (hx, hz); returns its points and how it ended)
  const trace=(x,z,hx,hz,own)=>{const pts=[[x,z]];let end='long',run=0;
    for(let n=0;n<400;n++){const a=fieldAt(F,x,z);let bx=0,bz=0,bd=-2;for(let q=0;q<4;q++){const ux=Math.cos(a+q*Math.PI/2),uz=Math.sin(a+q*Math.PI/2),d=ux*hx+uz*hz;if(d>bd){bd=d;bx=ux;bz=uz;}}
      hx=hx*0.35+bx*0.65;hz=hz*0.35+bz*0.65;const l=Math.hypot(hx,hz);hx/=l;hz/=l;const nx=x+hx*NSG_STEP,nz=z+hz*NSG_STEP;
      if(!free(nx,nz)){const k=G.cell(nx,nz);end=k>=0&&G.bar[k]===B_ART?'art':'bar';break;}
      if(close(nx,nz,hx,hz,dtest,own,pts.length)){end='near';break;}
      const g=Math.abs(sm.h(nx,nz)-sm.h(x,z))/NSG_STEP;run=g>0.11?run+1:0;if(run>3){end='steep';break;}
      x=nx;z=nz;pts.push([x,z]);}
    return {pts,end,hx,hz};};
  const add=(L)=>{const id=lines.length;lines.push(L);for(let i=0;i<L.pts.length;i++){const p=L.pts[i],q=L.pts[Math.min(L.pts.length-1,i+1)],o=L.pts[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;
    const k=key(p[0],p[1]);let S=samp.get(k);if(!S)samp.set(k,S=[]);S.push({x:p[0],z:p[1],dx:dx/l,dz:dz/l,l:id,i});}return id;};
  // (the arterials count as streets for the spacing: no street runs along one closer than dtest)
  for(const a of A){const ap=resample(a.pts,NSG_STEP);for(let i=0;i<ap.length;i++){const p=ap[i],q=ap[Math.min(ap.length-1,i+1)],o=ap[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;if(!free(p[0]+12,p[1])&&!free(p[0]-12,p[1])&&!free(p[0],p[1]+12)&&!free(p[0],p[1]-12))continue;
    const k=key(p[0],p[1]);let S=samp.get(k);if(!S)samp.set(k,S=[]);S.push({x:p[0],z:p[1],dx:dx/l,dz:dz/l,l:-2,i});}}
  // seeds: beside the arterials bounding the district (heading away from them), then beside every street traced
  const seeds=[];for(const a of A){const pts=resample(a.pts,dsep);for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[Math.min(pts.length-1,i+1)],o=pts[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;
    for(const s of [-1,1]){const nx=-dz/l*s,nz=dx/l*s,x=p[0]+nx*15,z=p[1]+nz*15;if(free(x,z))seeds.push([x,z,nx,nz,'art']);}}}
  if(!seeds.length)seeds.push([D.x,D.z,Math.cos(F.base),Math.sin(F.base),'mid']);
  for(let guard=0;seeds.length&&guard<4000;guard++){if(guard%20===19)yield 'district seeds';const [x,z,hx,hz,from]=seeds.shift();if(!free(x,z))continue;
    if(close(x,z,hx,hz,dsep*0.9,-1,0))continue;
    const own=lines.length,f=trace(x,z,hx,hz,own),b=trace(x,z,-hx,-hz,own);
    const pts=smoothL(b.pts.slice().reverse().concat(f.pts.slice(1)),2);if(len(pts)<NSG_MIN)continue;
    const L={pts,e0:b.end,e1:f.end,d:did};add(L);
    const rs=resample(pts,dsep);for(let i=0;i<rs.length;i++){const p=rs[i],q=rs[Math.min(rs.length-1,i+1)],o=rs[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;
      for(const s of [-1,1])seeds.push([p[0]-dz/l*s*6,p[1]+dx/l*s*6,-dz/l*s,dx/l*s,'line']);}}
  return {lines,dsep};}

/* ---------- 4. joining and cleaning ---------- */
// where two streets cross or one ends on another (within a step), and on an arterial; tails beyond the last junction cut back
function* tidy(all,A,sm,G,K,P){const J=[],ends=[];
  const segs=[];all.forEach((L,id)=>{for(let i=1;i<L.pts.length;i++)segs.push([id,i]);});
  const g=new Map(),SC=24;for(const [id,i] of segs){const p=all[id].pts[i];const k=Math.floor(p[0]/SC)*65536+Math.floor(p[1]/SC);let L=g.get(k);if(!L)g.set(k,L=[]);L.push([id,i]);}
  const at=new Map();const mark=(id,i,x,z,with_)=>{let L=at.get(id);if(!L)at.set(id,L=[]);L.push({i,x,z,with:with_});};
  let nseg=0;for(const [id,i] of segs){if(++nseg%2500===0)yield 'tidy crossings';const a=all[id].pts[i-1],b=all[id].pts[i];const gi=Math.floor(b[0]/SC),gj=Math.floor(b[1]/SC);
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const [jd,j] of g.get((gi+u)*65536+gj+v)||[]){if(jd<=id)continue;const c=all[jd].pts[j-1],d=all[jd].pts[j];
      const r=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0]);if(Math.abs(r)<1e-9)continue;const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/r,s=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/r;
      if(t>=0&&t<=1&&s>=0&&s<=1){const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;mark(id,i-1+t,x,z,jd);mark(jd,j-1+s,x,z,id);
        const an=Math.acos(Math.min(1,Math.abs(((b[0]-a[0])*(d[0]-c[0])+(b[1]-a[1])*(d[1]-c[1]))/(Math.hypot(b[0]-a[0],b[1]-a[1])*Math.hypot(d[0]-c[0],d[1]-c[1])))));J.push({x,z,a:an,k:'x'});}}}
  // an end that stops at an arterial is carried on to it (up to 22 m) and joins it there, square enough (NSG_ANG) and at least
  // NSG_JGAP along it from its other junctions (with streets and with the other arterials: those first, then in turn)
  const cum=A.map(a=>{const c=[0];for(let i=1;i<a.pts.length;i++)c.push(c[i-1]+Math.hypot(a.pts[i][0]-a.pts[i-1][0],a.pts[i][1]-a.pts[i-1][1]));return c;});
  const artD=(x,z)=>{let best=null;A.forEach((a,ai)=>{for(let i=1;i<a.pts.length;i++){const p=a.pts[i-1],q=a.pts[i];if(Math.abs(p[0]-x)>60||Math.abs(p[1]-z)>60)continue;const dx=q[0]-p[0],dz=q[1]-p[1],t=clamp(((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz),0,1),px=p[0]+dx*t,pz=p[1]+dz*t,d=Math.hypot(px-x,pz-z);if(!best||d<best.d)best={d,x:px,z:pz,dx,dz,ai,s:cum[ai][i-1]+t*Math.hypot(dx,dz)};}});return best;};
  const kept=A.map(()=>[]);
  for(let ai=0;ai<A.length;ai++)for(let bi=ai+1;bi<A.length;bi++){yield 'tidy arterials';const P1=A[ai].pts,P2=A[bi].pts;for(let i=1;i<P1.length;i++)for(let j=1;j<P2.length;j++){const a=P1[i-1],b=P1[i],c=P2[j-1],d=P2[j];
    if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))continue;
    const r=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0]);if(Math.abs(r)<1e-9)continue;const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/r,u=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/r;
    if(t>=0&&t<=1&&u>=0&&u<=1){kept[ai].push(cum[ai][i-1]+t*Math.hypot(b[0]-a[0],b[1]-a[1]));kept[bi].push(cum[bi][j-1]+u*Math.hypot(d[0]-c[0],d[1]-c[1]));}}}
  for(let ai=0;ai<A.length;ai++)if(A[ai].kind==='radial')kept[ai].push(cum[ai][cum[ai].length-1]);  // (where a radial meets the market)
  const join=new Map(),ks=A.map(()=>[]);  // (ks: the street joins on each arterial, and the side they come from)
  yield 'tidy joins';for(let id=0;id<all.length;id++){const L=all[id];if(id%60===59)yield 'tidy joins';for(const [e,k] of [[L.e0,0],[L.e1,1]]){if(e!=='art')continue;const pts=L.pts,p=k?pts[pts.length-1]:pts[0],o=k?pts[Math.max(0,pts.length-2)]:pts[Math.min(1,pts.length-1)],q=artD(p[0],p[1]);if(!q||q.d>22)continue;
    const hx=p[0]-o[0],hz=p[1]-o[1],an=Math.acos(Math.min(1,Math.abs((hx*q.dx+hz*q.dz)/(Math.hypot(hx,hz)*Math.hypot(q.dx,q.dz)||1))));
    if(an<NSG_ANG||kept[q.ai].some(s=>Math.abs(s-q.s)<NSG_JGAP)){L['b'+k]=1;continue;}  // (refused: cut back, below)
    kept[q.ai].push(q.s);ks[q.ai].push({s:q.s,side:Math.sign(q.dx*(p[1]-q.z)-q.dz*(p[0]-q.x))||1});join.set(id*2+k,{x:q.x,z:q.z,an});}}
  const out=[];
  all.forEach((L,id)=>{let pts=L.pts.slice();const js=(at.get(id)||[]).sort((p,q)=>p.i-q.i);let i0=0,i1=pts.length-1;const j0=join.get(id*2),j1=join.get(id*2+1);
    // (a tail beyond its last junction that joins nothing: cut back if it's short, NSG_TAIL; else a dead end, short of any arterial)
    if(!j1&&js.length){const j=js[js.length-1];if(len(pts.slice(Math.ceil(j.i)))<NSG_TAIL){i1=Math.ceil(j.i);pts[i1]=[j.x,j.z];L.c1=1;}}
    if(!j0&&js.length){const j=js[0];if(len(pts.slice(0,Math.floor(j.i)+1))<NSG_TAIL){i0=Math.floor(j.i);pts[i0]=[j.x,j.z];L.c0=1;}}
    pts=pts.slice(i0,i1+1);
    // (an end refused a junction on an arterial: cut back NSG_BACK, so its turning circle stands clear of it)
    for(const k of [0,1])if(L['b'+k]&&!L['c'+k]&&(k?!j1:!j0)){  // (not where its tail was cut back to a crossing: it ends there)
   const c=[0];for(let i=1;i<pts.length;i++)c.push(c[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const T=c[c.length-1];if(T<NSG_BACK+NSG_MIN){pts=[];break;}
      if(k){let e=pts.length-1;while(e>0&&c[e]>T-NSG_BACK)e--;pts=pts.slice(0,e+1);}else{let e=0;while(e<pts.length-1&&c[e]<NSG_BACK)e++;pts=pts.slice(e);}}
    if(pts.length<2)return;
    // (a dead end on steep ground: cut back 10 m at a time while the ground round its turning circle varies by over NSG_RING m)
    if(sm)for(const k of [0,1])if(k?!j1:!j0){const steep=p=>{const h=sm.h(p[0],p[1]);for(let a=0;a<6.28;a+=0.785)if(Math.abs(sm.h(p[0]+Math.cos(a)*14,p[1]+Math.sin(a)*14)-h)>NSG_RING)return true;return false;};
      for(let g=0;g<12&&pts.length>2;g++){const p=k?pts[pts.length-1]:pts[0];if(!steep(p))break;let c=0,e=k?pts.length-1:0;while(c<10&&(k?e>0:e<pts.length-1)){const q=k?pts[e-1]:pts[e+1];c+=Math.hypot(q[0]-pts[e][0],q[1]-pts[e][1]);e+=k?-1:1;}pts=k?pts.slice(0,e+1):pts.slice(e);}}
    if(pts.length<2)return;
    if(j0){J.push({x:j0.x,z:j0.z,a:j0.an,k:'t'});pts.unshift([j0.x,j0.z]);}if(j1){J.push({x:j1.x,z:j1.z,a:j1.an,k:'t'});pts.push([j1.x,j1.z]);}
    if(len(pts)<NSG_MIN)return;out.push({pts,d:L.d,e0:j0||L.c0?'art':L.b0?'refused':L.e0,e1:j1||L.c1?'art':L.b1?'refused':L.e1});});
  if(G){const lk=yield* link(out,A,J,kept,ks,cum,G,K,P,sm);out.length=0;out.push(...lk);}
  for(const L of out)for(const [e,p] of [[L.e0,L.pts[0]],[L.e1,L.pts[L.pts.length-1]]])if(e!=='art'&&!J.some(j=>Math.hypot(j.x-p[0],j.z-p[1])<2))ends.push({x:p[0],z:p[1],k:e});
  return {streets:out,J,ends};}

/* ---------- 5. dead ends joined up ---------- */
// (the owner, 2026-12-17: far too many dead ends, stretches joined to nothing.) Each street end that joins nothing is carried
// on along a smooth curve (no bend under NSG_LRAD, no steeper than NSG_LG over it, clear of barriers and NSG_LCLR of other
// streets) to the street or arterial ahead of it, square onto it and NSG_SJ from that street's other junctions (on an
// arterial NSG_JGAP, or exactly opposite a street joining it from the other side: a crossroads), or round to another dead
// end near it (the two streets become one). Then whatever doesn't reach the market by road is left out.
const NSG_LR=1.5,NSG_LCLR=11,NSG_LRAD=18,NSG_LG=0.09,NSG_SJ=22,NSG_SNAP=30;
function* link(out,A,J,kept,ks,cum,G,K,P,sm){
  const dsOf=L=>{const D=G.D[L.d];return D&&Math.hypot(D.x-P.x,D.z-P.z)<K.inR?K.dsepIn:K.dsep;};
  // (every piece of every line in a grid: {o: a street, or {art} for an arterial, a, b, i its index})
  const SC=24,sg=new Map(),put=(o,a,b,i)=>{const s={o,a,b,i},i0=Math.floor(Math.min(a[0],b[0])/SC),i1=Math.floor(Math.max(a[0],b[0])/SC),j0=Math.floor(Math.min(a[1],b[1])/SC),j1=Math.floor(Math.max(a[1],b[1])/SC);
    for(let u=i0;u<=i1;u++)for(let v=j0;v<=j1;v++){const k=u*65536+v;let L=sg.get(k);if(!L)sg.set(k,L=[]);L.push(s);}};
  const putL=(o,pts)=>{for(let i=1;i<pts.length;i++)put(o,pts[i-1],pts[i],i);};
  const AO=A.map((a,ai)=>({art:ai,pts:a.pts}));AO.forEach(o=>putL(o,o.pts));out.forEach(L=>putL(L,L.pts));
  const own=o=>{while(o.into)o=o.into;return o;};
  const each=(x,z,R,f)=>{const n=Math.ceil(R/SC),gi=Math.floor(x/SC),gj=Math.floor(z/SC),seen=new Set();for(let u=-n;u<=n;u++)for(let v=-n;v<=n;v++)for(const s of sg.get((gi+u)*65536+gj+v)||[]){if(seen.has(s))continue;seen.add(s);if(f(s))return true;}return false;};
  const JS=J.map(j=>[j.x,j.z]);yield 'linking';
  const xing=(a,b,c,d)=>{const r=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0]);if(Math.abs(r)<1e-9)return null;const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/r,u=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/r;return t>=0&&t<=1&&u>=0&&u<=1?[t,u]:null;};
  // (an end: its point, the way out of it (from 8 m back), the street trimmed back m metres there)
  const endOf=(L,k,m)=>{let P=k?L.pts.slice():L.pts.slice().reverse();if(m>0){let c=0;while(P.length>2&&c<m){const a=P[P.length-1],b=P[P.length-2];c+=Math.hypot(a[0]-b[0],a[1]-b[1]);P.pop();}}
    const p=P[P.length-1];let i=P.length-1,c=0;while(i>0&&c<8){c+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);i--;}const dx=p[0]-P[i][0],dz=p[1]-P[i][1],l=Math.hypot(dx,dz)||1;return {P,p,h:[dx/l,dz/l]};};
  const bez=(p,h,T,n)=>{const d=Math.hypot(T[0]-p[0],T[1]-p[1]),c=clamp(d*0.42,5,60),P1=[p[0]+h[0]*c,p[1]+h[1]*c],P2=[T[0]-n[0]*c,T[1]-n[1]*c],raw=[];
    for(let i=0;i<=60;i++){const t=i/60,u=1-t,a=u*u*u,b=3*u*u*t,e=3*u*t*t,f=t*t*t;raw.push([a*p[0]+b*P1[0]+e*P2[0]+f*T[0],a*p[1]+b*P1[1]+e*P2[1]+f*T[1]]);}
    const C=resample(raw,NSG_STEP);C[C.length-1]=T.slice();return C;};
  const artAt=(ai,s)=>{const Q=A[ai].pts,c=cum[ai];let i=1;while(i<Q.length-1&&c[i]<s)i++;const t=clamp((s-c[i-1])/((c[i]-c[i-1])||1),0,1),dx=Q[i][0]-Q[i-1][0],dz=Q[i][1]-Q[i-1][1],l=Math.hypot(dx,dz)||1;return {x:Q[i-1][0]+dx*t,z:Q[i-1][1]+dz*t,dx:dx/l,dz:dz/l};};
  // (is the curve C, from p (the end of self, trimmed back m) to T on tgt (or the end of mate), a street that can be built?)
  const ok=(C,self,m,mate,mm,tgt,art)=>{const n=C.length,p=C[0],T=C[n-1],Lc=len(C);if(Lc<4)return false;
    for(let i=2;i<n;i++){const l=Math.hypot(C[i][0]-C[i-1][0],C[i][1]-C[i-1][1]);let d=Math.abs(Math.atan2(C[i][1]-C[i-1][1],C[i][0]-C[i-1][0])-Math.atan2(C[i-1][1]-C[i-2][1],C[i-1][0]-C[i-2][0]));if(d>Math.PI)d=2*Math.PI-d;if(d>Math.max(l,2)/NSG_LRAD+0.01)return false;}
    if(Math.abs(sm.h(T[0],T[1])-sm.h(p[0],p[1]))>Lc*NSG_LG)return false;
    for(let i=1;i<n;i++){const l=Math.hypot(C[i][0]-C[i-1][0],C[i][1]-C[i-1][1]);if(Math.abs(sm.h(C[i][0],C[i][1])-sm.h(C[i-1][0],C[i-1][1]))>Math.max(l,1)*0.13)return false;}
    for(const q of C){const dp=Math.hypot(q[0]-p[0],q[1]-p[1]),dT=Math.hypot(q[0]-T[0],q[1]-T[1]);if(dp<6||dT<6)continue;const k=G.cell(q[0],q[1]);if(k<0)return false;const b=G.bar[k];if(!b||b===B_OUT||(b===B_ART&&art&&dT<16))continue;return false;}
    for(let i=1;i<n;i++){const a=C[i-1],b=C[i],dp=Math.hypot(b[0]-p[0],b[1]-p[1]),dT=Math.hypot(b[0]-T[0],b[1]-T[1]);
      if(each(b[0],b[1],NSG_LCLR,s=>{const o=own(s.o);
        if(o===self&&segD(p[0],p[1],s.a,s.b)<m+12)return false;if(mate&&o===mate&&segD(T[0],T[1],s.a,s.b)<mm+12)return false;
        if(tgt&&o===tgt&&segD(T[0],T[1],s.a,s.b)<14)return false;
        if(xing(a,b,s.a,s.b))return true;return dp>12&&dT>12&&segD(b[0],b[1],s.a,s.b)<NSG_LCLR;}))return false;}
    return true;};
  // the dead ends
  const E=[];out.forEach(L=>{for(const k of [0,1])if((k?L.e1:L.e0)!=='art')E.push({L,k});});
  let made=0,merged=0;
  for(const pass of [0,1])for(let ei=0;ei<E.length;ei++){const e=E[ei];if(ei%8===7)yield 'linking';if(e.done||e.L.dead)continue;const L=e.L,ds=dsOf(L),R=ds*NSG_LR,e0=endOf(L,e.k,0),p=e0.p,h=e0.h,cands=[];
    // (ahead: rays out to R; the first line each meets)
    const ha=Math.atan2(h[1],h[0]);
    const mk=(S,o,u,x,z,extra)=>{const tx=S.b[0]-S.a[0],tz=S.b[1]-S.a[1],tl=Math.hypot(tx,tz)||1,d=Math.hypot(x-p[0],z-p[1]),ux=(x-p[0])/(d||1),uz=(z-p[1])/(d||1);let nx=-tz/tl,nz=tx/tl;if(nx*ux+nz*uz<0){nx=-nx;nz=-nz;}
      const pen=d+extra;
      if(o.art===undefined){const e1=o.pts[0],e2=o.pts[o.pts.length-1];if(Math.hypot(x-e1[0],z-e1[1])<15||Math.hypot(x-e2[0],z-e2[1])<15)return;
        if(JS.some(j=>Math.hypot(j[0]-x,j[1]-z)<NSG_SJ))return;cands.push({T:[x,z],n:[nx,nz],tgt:o,sc:pen});return;}
      const ai=o.art,s0=cum[ai][S.i-1]+u*tl,side=Math.sign(tx*(p[1]-S.a[1])-tz*(p[0]-S.a[0]))||1,tot=cum[ai][cum[ai].length-1];
      const free=s=>s>NSG_JGAP*0.5&&s<tot-NSG_JGAP*0.5&&!kept[ai].some(q=>Math.abs(q-s)<NSG_JGAP);
      const at=s=>{const q=artAt(ai,s);let mx=-q.dz,mz=q.dx;if(mx*ux+mz*uz<0){mx=-mx;mz=-mz;}return {T:[q.x,q.z],n:[mx,mz],tgt:o,ai,s,side,sc:pen+Math.abs(s-s0)*0.5};};
      if(free(s0))cands.push(at(s0));
      const cf=kept[ai].filter(q=>Math.abs(q-s0)<NSG_JGAP);
      // (exactly opposite one street from the other side, nothing else near: a crossroads)
      const op=ks[ai].filter(q=>Math.abs(q.s-s0)<NSG_SNAP);if(op.length===1&&op[0].side===-side&&!kept[ai].some(q=>Math.abs(q-op[0].s)<NSG_JGAP&&Math.abs(q-op[0].s)>0.5))cands.push(Object.assign(at(op[0].s),{snap:true}));
      if(cf.length){for(const s of [Math.min(...cf)-NSG_JGAP-1,Math.max(...cf)+NSG_JGAP+1])if(Math.abs(s-s0)<NSG_SNAP&&free(s))cands.push(at(s));}};
    for(const da of [0,-0.25,0.25,-0.5,0.5,-0.8,0.8]){const ux=Math.cos(ha+da),uz=Math.sin(ha+da);let hit=null;
      for(let s=3;s<=R&&!hit;s+=3){const a=[p[0]+ux*(s-3),p[1]+uz*(s-3)],b=[p[0]+ux*s,p[1]+uz*s];let bt=2;
        each(b[0],b[1],SC,S=>{const o=own(S.o);if(o===L&&segD(p[0],p[1],S.a,S.b)<10)return false;const x=xing(a,b,S.a,S.b);if(x&&x[0]<bt){bt=x[0];hit={S,o,x:S.a[0]+(S.b[0]-S.a[0])*x[1],z:S.a[1]+(S.b[1]-S.a[1])*x[1],u:x[1]};}return false;});}
      if(hit&&hit.o!==L)mk(hit.S,hit.o,hit.u,hit.x,hit.z,Math.abs(da)*25);}
    // (beside it: the nearest point of each line within R, up to 75 degrees off the way it points)
    {const best=new Map();each(p[0],p[1],R,S=>{const o=own(S.o);if(o===L)return false;const dx=S.b[0]-S.a[0],dz=S.b[1]-S.a[1],t=clamp(((p[0]-S.a[0])*dx+(p[1]-S.a[1])*dz)/(dx*dx+dz*dz||1),0,1),x=S.a[0]+dx*t,z=S.a[1]+dz*t,d=Math.hypot(x-p[0],z-p[1]);
      if(d<6||d>R||((x-p[0])*h[0]+(z-p[1])*h[1])/d<0.26)return false;const B=best.get(o);if(!B||d<B.d)best.set(o,{S,o,u:t,x,z,d});return false;});
      for(const B of best.values())mk(B.S,B.o,B.u,B.x,B.z,12);}
    // (another dead end near it, facing it or beside it: the two streets become one)
    for(const f of E){if(f===e||f.done||f.L.dead||f.L===L)continue;const fe=endOf(f.L,f.k,0),q=fe.p,d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<6||d>R)continue;const ux=(q[0]-p[0])/d,uz=(q[1]-p[1])/d;
      if(h[0]*ux+h[1]*uz<-0.15||-(fe.h[0]*ux+fe.h[1]*uz)<-0.15)continue;cands.push({mate:f,sc:d*1.15});}
    cands.sort((a,b)=>a.sc-b.sc);let done=false;
    for(const c of cands){if(done)break;for(const m of c.mate?[0,12,24]:c.ai!==undefined?[0,10,20]:[0,10]){const a=endOf(L,e.k,m);let C,mm=0,b=null;
      if(c.mate){if(c.mate.done||c.mate.L.dead)break;for(mm of [m]){b=endOf(c.mate.L,c.mate.k,mm);C=bez(a.p,a.h,b.p,[-b.h[0],-b.h[1]]);}}else C=bez(a.p,a.h,c.T,c.n);
      if(!ok(C,L,m,c.mate?c.mate.L:null,mm,c.tgt||null,c.ai!==undefined))continue;
      // (made: the street carried on, its end joined; or the two streets one)
      if(c.mate){const M=c.mate.L,Pa=a.P,Pb=b.P.slice().reverse(),ea=e.k?L.e0:L.e1,eb=c.mate.k?M.e0:M.e1;
        L.pts=Pa.concat(C.slice(1,-1),Pb);L.e0=ea;L.e1=eb;M.dead=true;M.into=L;e.done=c.mate.done=true;
        for(const x of E){if(x.L===L&&x!==e)x.k=0;if(x.L===M&&x!==c.mate){x.L=L;x.k=1;}}merged++;}
      else{L.pts=e.k?a.P.concat(C.slice(1)):C.slice().reverse().concat(a.P.slice().reverse().slice(1));if(e.k)L.e1='art';else L.e0='art';e.done=true;
        J.push({x:c.T[0],z:c.T[1],a:Math.PI/2,k:'t'});JS.push(c.T.slice());if(c.ai!==undefined){kept[c.ai].push(c.s);ks[c.ai].push({s:c.s,side:c.side});}made++;}
      putL(L,C);done=true;break;}}}
  let res=out.filter(L=>!L.dead);yield 'tails';
  // (a tail still dead at its end that runs on under 0.8 dsep past the last line it meets: cut back to that line)
  {const g3=new Map(),K3=(x,z)=>Math.floor(x/SC)*65536+Math.floor(z/SC);for(const o of AO.concat(res))for(let i=1;i<o.pts.length;i++){const a=o.pts[i-1],b=o.pts[i],k=K3((a[0]+b[0])/2,(a[1]+b[1])/2);let L=g3.get(k);if(!L)g3.set(k,L=[]);L.push([o,a,b]);}
    let tr=0;for(const L of res)for(const k of [1,0]){if((k?L.e1:L.e0)==='art')continue;const Q=k?L.pts.slice().reverse():L.pts.slice(),lim=dsOf(L)*0.8;let acc=0,cutAt=null;
      for(let i=1;i<Q.length&&acc<lim&&!cutAt;i++){const a=Q[i-1],b=Q[i],gi=Math.floor((a[0]+b[0])/2/SC),gj=Math.floor((a[1]+b[1])/2/SC);let bt=2;
        for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const [o,c,d] of g3.get((gi+u)*65536+gj+v)||[]){if(o===L)continue;const x=xing(a,b,c,d);if(x&&x[0]<bt){bt=x[0];cutAt=[i,[a[0]+(b[0]-a[0])*x[0],a[1]+(b[1]-a[1])*x[0]]];}}
        acc+=Math.hypot(b[0]-a[0],b[1]-a[1]);}
      if(!cutAt||acc>=lim&&!cutAt)continue;const R2=[cutAt[1]].concat(Q.slice(cutAt[0]));if(len(R2)<NSG_MIN){L.dead=true;break;}L.pts=k?R2.reverse():R2;if(k)L.e1='art';else L.e0='art';tr++;}
    res=res.filter(L=>!L.dead);link.trim=tr;}
  yield 'corners';
  // (two streets ending at one point with nothing else through it (where both tails were cut back to the same crossing):
  // one street, round the corner)
  {const onOther=(q,A1,B1)=>each(q[0],q[1],4,S=>{const o=own(S.o);return o!==A1&&o!==B1&&!o.dead&&segD(q[0],q[1],S.a,S.b)<3;});
    const EP=[];res.forEach(L=>{EP.push({L,k:0});EP.push({L,k:1});});let rc=0;
    for(let i=0;i<EP.length;i++){if(i%120===119)yield 'corners';for(let j=i+1;j<EP.length;j++){const a=EP[i],b=EP[j];if(a.L===b.L||a.L.dead||b.L.dead)continue;const pa=a.k?a.L.pts[a.L.pts.length-1]:a.L.pts[0],pb=b.k?b.L.pts[b.L.pts.length-1]:b.L.pts[0];
      if(Math.abs(pa[0]-pb[0])>1.5||Math.hypot(pa[0]-pb[0],pa[1]-pb[1])>1.5||onOther(pa,a.L,b.L))continue;
      const m=Math.min(16,(len(a.L.pts)-NSG_MIN)/2,(len(b.L.pts)-NSG_MIN)/2);if(m<4)continue;const ea=endOf(a.L,a.k,m),eb=endOf(b.L,b.k,m),C=bez(ea.p,ea.h,eb.p,[-eb.h[0],-eb.h[1]]);
      const A1=a.L,B1=b.L,fa=a.k?A1.e0:A1.e1,fb=b.k?B1.e0:B1.e1;A1.pts=ea.P.concat(C.slice(1,-1),eb.P.slice().reverse());A1.e0=fa;A1.e1=fb;B1.dead=true;B1.into=A1;putL(A1,C);
      for(const x of EP){if(x.L===A1&&x!==a)x.k=0;if(x.L===B1&&x!==b){x.L=A1;x.k=1;}}a.L={dead:true};b.L={dead:true};rc++;}}
    res=res.filter(L=>!L.dead);link.corner=rc;}
  // whatever doesn't reach the market square by road (the square, arterial 0, and everything crossing or meeting it in turn) is left out
  const N=A.length+res.length,par=new Int32Array(N).map((_,i)=>i),fd=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i;},un=(a,b)=>{a=fd(a);b=fd(b);if(a!==b)par[a]=b;};
  const g2=new Map(),put2=(id,a,b)=>{const k=Math.floor((a[0]+b[0])/2/SC)*65536+Math.floor((a[1]+b[1])/2/SC);let L=g2.get(k);if(!L)g2.set(k,L=[]);L.push([id,a,b]);};
  yield 'reach';  A.forEach((a,ai)=>{for(let i=1;i<a.pts.length;i++)put2(ai,a.pts[i-1],a.pts[i]);});res.forEach((L,li)=>{for(let i=1;i<L.pts.length;i++)put2(A.length+li,L.pts[i-1],L.pts[i]);});
  yield 'reach';
  let nc=0;for(const [k,L] of g2){if(++nc%250===0)yield 'reach';const gi=Math.floor(k/65536),gj=k-gi*65536;for(const [id,a,b] of L)for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const [jd,c,d] of g2.get((gi+u)*65536+gj+v)||[]){if(jd<=id||fd(jd)===fd(id))continue;
    if(xing(a,b,c,d)||(id>=A.length&&(segD(a[0],a[1],c,d)<1||segD(b[0],b[1],c,d)<1))||(jd>=A.length&&(segD(c[0],c[1],a,b)<1||segD(d[0],d[1],a,b)<1)))un(id,jd);}}
  for(let ai=0;ai<A.length;ai++)if(A[ai].kind==='radial')un(ai,0);  // (a radial meets the market)
  const root=fd(0),cut=res.filter((L,li)=>fd(A.length+li)!==root).length;res=res.filter((L,li)=>fd(A.length+li)===root);
  for(let ai=A.length-1;ai>0;ai--)if(A[ai].kind!=='radial'&&fd(ai)!==root)A.splice(ai,1);
  link.last={made,merged,cut,trim:link.trim,corner:link.corner};
  return res;}

/* ---------- the whole city ---------- */
function* growSteps(name,R){const t0=(globalThis.performance||Date).now(),K=NSG_CITIES[name],P=cityPlan(name,R);if(!K||!P)return null;
  yield 'city plan';const sm=sampler(R),r=rng(hash(name)^K.seed),A=yield* arterialsG(P,K,sm,r);yield 'arterials';const G=yield* raster(P,A,K,sm),t1=(globalThis.performance||Date).now();
  const all=[],per=[];for(const D of G.D){if(D.ha<1.2)continue;const t=(globalThis.performance||Date).now(),g=yield* grow(P,A,K,sm,G,D.id,rng(hash(name+'/'+D.id)^K.seed));for(const L of g.lines)all.push(L);per.push({id:D.id,ha:+D.ha.toFixed(1),dsep:g.dsep,streets:g.lines.length,ms:+((globalThis.performance||Date).now()-t).toFixed(1)});yield 'district '+D.id;}
  const T=yield* tidy(all,A,sm,G,K,P),t2=(globalThis.performance||Date).now();
  // (numbers to judge it by: lengths, junction angles, how far apart junctions are along a street)
  let km=0;for(const s of T.streets)km+=len(s.pts)/1000;let akm=0;for(const a of A)akm+=len(a.pts)/1000;
  const minA=T.J.length?Math.min(...T.J.map(j=>j.a))*180/Math.PI:0,low=T.J.filter(j=>j.a<NSG_ANG).length;
  let tight=0,t40=0;for(let i=0;i<T.J.length;i++)for(let k=i+1;k<T.J.length;k++)if(Math.abs(T.J[i].x-T.J[k].x)<40){const d=Math.hypot(T.J[i].x-T.J[k].x,T.J[i].z-T.J[k].z);if(d<25)tight++;if(d<40)t40++;}
  let sig=0;for(const L of T.streets)for(const q of L.pts)sig=(sig*31+Math.round(q[0]*10)+Math.round(q[1]*10)*7)%1000000007;
  return {name,plan:P,raster:G,arterials:A,streets:T.streets,junctions:T.J,ends:T.ends,districts:per,
    stats:{arterialKm:+akm.toFixed(2),streets:T.streets.length,km:+km.toFixed(2),junctions:T.J.length,deadEnds:T.ends.length,linked:link.last,minAngle:+minA.toFixed(0),under50:low,closePairs:tight,under40:t40,sig,districts:per.length,msArt:+(t1-t0).toFixed(0),msAll:+(t2-t0).toFixed(0)}};}

// the whole city at once (the map page), or step by step (the game: a few milliseconds a frame, js/nwcity.js)
function growCity(name,R){const g=growSteps(name,R);for(;;){const q=g.next();if(q.done)return q.value;}}
// only the radials (at boot: the game carries the plan's built main roads on along them, js/nwroads.js)
function radials(name,R){const K=NSG_CITIES[name],P=cityPlan(name,R);if(!K||!P)return [];const sm=sampler(R),A=[],c=[P.x,P.z];return arterials(P,K,sm,rng(hash(name)^K.seed)).filter(a=>a.kind==='radial').map(a=>Object.assign(a,{city:name,out:P.out}));}
globalThis.NSG={grow:growCity,steps:growSteps,radials,CITIES:NSG_CITIES,cityPlan,sampler,fieldAt};
})();

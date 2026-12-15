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
const NSG_BANK=44,NSG_XW=200,NSG_XIN=0.7,NSG_JGAP=40,NSG_TAIL=60,NSG_CELL=8,NSG_STEP=4,NSG_MIN=36,NSG_ANG=50*Math.PI/180;
// each city's character (only Kingsford so far): rings (radius, wobble), how strongly streets run round its middle, its blocks
const NSG_CITIES={
  Kingsford:{rings:[[430,0.07],[1060,0.09]],radial:1.4,radR:900,dsep:92,dsepIn:66,inR:520,plaza:46,seed:7}};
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
  return {h:at,wet};}

/* ---------- the city's plan: its middle, outline, the plan's lines near it ---------- */
function cityPlan(name){const C=NW.CITIES.find(c=>c[0]===name);if(!C)return null;const [cx,cz]=NW.toWorld(C[1],C[2]);
  // (its outline: the URBAN shape before the ellipse round its middle)
  let out=null;for(let i=1;i<NW.URBAN.length;i++){const [v,p]=NW.URBAN[i];if(v===1&&Math.hypot(p.reduce((a,q)=>a+q[0],0)/p.length-C[1],p.reduce((a,q)=>a+q[1],0)/p.length-C[2])<0.3&&NW.URBAN[i-1][0]<1)out=W2(NW.spline(NW.URBAN[i-1][1],true,8));}
  if(!out)return null;
  const near=p=>p.some(q=>Math.hypot(q[0]-cx,q[1]-cz)<4000),lines=L=>L.map(p=>W2(NW.spline(p,false,8))).filter(near);
  const sites=NW.MARKS.filter(m=>Math.hypot(NW.toWorld(m[1],m[2])[0]-cx,NW.toWorld(m[1],m[2])[1]-cz)<1800).map(m=>({name:m[0],x:NW.toWorld(m[1],m[2])[0],z:NW.toWorld(m[1],m[2])[1],r:170}));
  return {name,x:cx,z:cz,out,main:lines(NW.MAIN),mway:lines(NW.MWAY),rail:lines(NW.RAIL).concat(lines(NW.BRANCH)),rivers:lines(NW.RIVERS),sites};}

/* ---------- 1. the arterials ---------- */
function arterials(P,K,sm,r){const A=[],c=[P.x,P.z],inO=(x,z)=>x<1e8&&inPoly(P.out,x,z);
  // (a line kept to land and the outline: the pieces of it that are, at least min long)
  const pieces=(pts,min)=>{const out=[];let cur=[];for(const q of pts){if(inO(q[0],q[1])&&!sm.wet(q[0],q[1])&&!P.sites.some(s=>Math.hypot(q[0]-s.x,q[1]-s.z)<s.r))cur.push(q);else{if(cur.length)out.push(cur);cur=[];}}if(cur.length)out.push(cur);return out.filter(p=>len(p)>=min);};
  // radials: each main road's part inside the outline, carried on from its inner end to the market (straight, bent a little
  // round water: up to 40 degrees either way, whichever crosses least)
  const ends=[];
  for(const L of P.main){const pts=resample(L,10),ins=pts.map(q=>inO(q[0],q[1]));if(!ins.some(Boolean))continue;
    for(const [e,dir] of [[0,1],[pts.length-1,-1]]){if(!ins[e])continue;let k=e;while(k+dir>=0&&k+dir<pts.length&&ins[k+dir])k+=dir;
      const run=e<k?pts.slice(e,k+1):pts.slice(k,e+1).reverse();ends.push({run,a:Math.atan2(run[0][1]-c[1],run[0][0]-c[0])});}}
  for(const E of ends){const s=E.run[0],path=[s];let x=s[0],z=s[1];
    for(let n=0;n<600;n++){const d=Math.hypot(c[0]-x,c[1]-z);if(d<K.plaza+2)break;let best=null,bs=1e9;const h0=Math.atan2(c[1]-z,c[0]-x);
      for(const da of [0,-0.12,0.12,-0.25,0.25,-0.4,0.4,-0.6,0.6]){const h=h0+da,nx=x+Math.cos(h)*10,nz=z+Math.sin(h)*10;let sc=Math.abs(da)*3+(sm.wet(nx,nz)?50:0)+Math.abs(sm.h(nx,nz)-sm.h(x,z))*2;
        for(const S of P.sites)if(Math.hypot(nx-S.x,nz-S.z)<S.r+20)sc+=40;if(sc<bs){bs=sc;best=[nx,nz];}}
      [x,z]=best;path.push(best);}
    const run=E.run.slice().reverse().concat(path.slice(1));A.push({kind:'radial',pts:smoothL(run,3)});}
  // rings: a wobbling circle round the market, kept to the outline and land, out round the landmarks
  for(const [R0,wob] of K.rings){const ph=r()*6.28,ph2=r()*6.28,pts=[];
    for(let i=0;i<=720;i++){const a=i/720*Math.PI*2;let R1=R0*(1+wob*Math.sin(3*a+ph)+wob*0.5*Math.sin(5*a+ph2));
      for(const S of P.sites){const dx=c[0]+Math.cos(a)*R1-S.x,dz=c[1]+Math.sin(a)*R1-S.z;if(Math.hypot(dx,dz)<S.r+40){const sd=Math.hypot(S.x-c[0],S.z-c[1]);R1=Math.max(R1,sd+S.r+40);}}
      pts.push([c[0]+Math.cos(a)*R1,c[1]+Math.sin(a)*R1]);}
    // (pulled in where an expressway runs within NSG_XW of it, but no nearer the middle than NSG_XIN of its radius)
    const xw=(x,z)=>P.mway.some(L=>L.some((m,i)=>i&&Math.abs(m[0]-x)<NSG_XW+300&&segD(x,z,L[i-1],m)<NSG_XW));
    const sp=smoothL(pts.map(q=>{const dx=q[0]-c[0],dz=q[1]-c[1],d=Math.hypot(dx,dz);let k=1;while(xw(c[0]+dx*k,c[1]+dz*k)&&k*d>R0*NSG_XIN)k-=12/d;return k*d>R0*NSG_XIN?[c[0]+dx*k,c[1]+dz*k]:[1e9,1e9];}),8);
    for(const p of pieces(sp,260))A.push({kind:'ring',pts:p});}
  // riverside roads: along each bank of a river through the city, NSG_BANK from its middle, where there's land in the outline
  for(const L of P.rivers){const pts=resample(L,10);for(const sd of [-1,1]){const off=pts.map((p,i)=>{const q=pts[Math.min(pts.length-1,i+1)],o=pts[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;return [p[0]-dz/l*sd*NSG_BANK,p[1]+dx/l*sd*NSG_BANK];});
    for(const p of pieces(smoothL(off,3),200))A.push({kind:'bank',pts:p});}}
  return A;}
function smoothL(P,w){const n=P.length,Q=P.map(p=>p.slice());for(let i=1;i<n-1;i++){let sx=0,sz=0,c=0;for(let j=Math.max(0,i-w);j<=Math.min(n-1,i+w);j++){sx+=P[j][0];sz+=P[j][1];c++;}Q[i]=[sx/c,sz/c];}return Q;}

/* ---------- 2. the raster: barriers and districts ---------- */
function raster(P,A,K,sm){let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const q of P.out){x0=Math.min(x0,q[0]);z0=Math.min(z0,q[1]);x1=Math.max(x1,q[0]);z1=Math.max(z1,q[1]);}
  x0-=40;z0-=40;const C=NSG_CELL,nx=Math.ceil((x1+40-x0)/C),nz=Math.ceil((z1+40-z0)/C),bar=new Uint8Array(nx*nz),hh=new Float32Array(nx*nz);
  const X=i=>x0+(i+0.5)*C,Z=j=>z0+(j+0.5)*C;
  // (outside the outline, row by row: where its edges cross each row)
  for(let j=0;j<nz;j++){const z=Z(j),xs=[];for(let a=0,b=P.out.length-1;a<P.out.length;b=a++){const p=P.out[a],q=P.out[b];if((p[1]>z)!==(q[1]>z))xs.push(p[0]+(z-p[1])*(q[0]-p[0])/(q[1]-p[1]));}xs.sort((a,b)=>a-b);
    for(let i=0;i<nx;i++){const x=X(i);let k=0;while(k<xs.length&&xs[k]<x)k++;if(k%2===0)bar[j*nx+i]=B_OUT;hh[j*nx+i]=sm.h(x,Z(j));}}
  // (water, kept back a cell or two; ground steeper than 1 in 4)
  const wet=new Uint8Array(nx*nz);for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)if(sm.wet(X(i),Z(j)))wet[j*nx+i]=1;
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;if(bar[k])continue;let w=false;for(let dj=-2;dj<=2&&!w;dj++)for(let di=-2;di<=2&&!w;di++){const a=i+di,b=j+dj;if(a>=0&&b>=0&&a<nx&&b<nz&&wet[b*nx+a])w=true;}if(w){bar[k]=B_WATER;continue;}
    if(i>0&&j>0&&i<nx-1&&j<nz-1){const g=Math.hypot(hh[k+1]-hh[k-1],hh[k+nx]-hh[k-nx])/(2*C);if(g>0.25)bar[k]=B_STEEP;}}
  const stamp=(pts,r,v)=>{for(let s=1;s<pts.length;s++){const a=pts[s-1],b=pts[s],i0=Math.max(0,Math.floor((Math.min(a[0],b[0])-r-x0)/C)),i1=Math.min(nx-1,Math.floor((Math.max(a[0],b[0])+r-x0)/C)),j0=Math.max(0,Math.floor((Math.min(a[1],b[1])-r-z0)/C)),j1=Math.min(nz-1,Math.floor((Math.max(a[1],b[1])+r-z0)/C));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*nx+i;if(bar[k]&&bar[k]!==B_STEEP)continue;if(segD(X(i),Z(j),a,b)<r)bar[k]=v;}}};
  for(const L of P.rivers)stamp(L,26,B_WATER);for(const L of P.rail)stamp(L,16,B_LINE);for(const L of P.mway)stamp(L,30,B_LINE);
  for(const S of P.sites)stamp([[S.x,S.z],[S.x+0.01,S.z]],S.r,B_SITE);stamp([[P.x,P.z],[P.x+0.01,P.z]],K.plaza,B_SITE);
  for(const a of A)stamp(a.pts,11,B_ART);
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
function grow(P,A,K,sm,G,did,r){const D=G.D[did],dsep=Math.hypot(D.x-P.x,D.z-P.z)<K.inR?K.dsepIn:K.dsep,dtest=dsep*0.5,lines=[],samp=new Map(),SC=16;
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
  for(let guard=0;seeds.length&&guard<4000;guard++){const [x,z,hx,hz,from]=seeds.shift();if(!free(x,z))continue;
    if(close(x,z,hx,hz,dsep*0.9,-1,0))continue;
    const own=lines.length,f=trace(x,z,hx,hz,own),b=trace(x,z,-hx,-hz,own);
    const pts=smoothL(b.pts.slice().reverse().concat(f.pts.slice(1)),2);if(len(pts)<NSG_MIN)continue;
    const L={pts,e0:b.end,e1:f.end,d:did};add(L);
    const rs=resample(pts,dsep);for(let i=0;i<rs.length;i++){const p=rs[i],q=rs[Math.min(rs.length-1,i+1)],o=rs[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;
      for(const s of [-1,1])seeds.push([p[0]-dz/l*s*6,p[1]+dx/l*s*6,-dz/l*s,dx/l*s,'line']);}}
  return {lines,dsep};}

/* ---------- 4. joining and cleaning ---------- */
// where two streets cross or one ends on another (within a step), and on an arterial; tails beyond the last junction cut back
function tidy(all,A){const J=[],ends=[];
  const segs=[];all.forEach((L,id)=>{for(let i=1;i<L.pts.length;i++)segs.push([id,i]);});
  const g=new Map(),SC=24;for(const [id,i] of segs){const p=all[id].pts[i];const k=Math.floor(p[0]/SC)*65536+Math.floor(p[1]/SC);let L=g.get(k);if(!L)g.set(k,L=[]);L.push([id,i]);}
  const at=new Map();const mark=(id,i,x,z,with_)=>{let L=at.get(id);if(!L)at.set(id,L=[]);L.push({i,x,z,with:with_});};
  for(const [id,i] of segs){const a=all[id].pts[i-1],b=all[id].pts[i];const gi=Math.floor(b[0]/SC),gj=Math.floor(b[1]/SC);
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const [jd,j] of g.get((gi+u)*65536+gj+v)||[]){if(jd<=id)continue;const c=all[jd].pts[j-1],d=all[jd].pts[j];
      const r=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0]);if(Math.abs(r)<1e-9)continue;const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/r,s=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/r;
      if(t>=0&&t<=1&&s>=0&&s<=1){const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;mark(id,i-1+t,x,z,jd);mark(jd,j-1+s,x,z,id);
        const an=Math.acos(Math.min(1,Math.abs(((b[0]-a[0])*(d[0]-c[0])+(b[1]-a[1])*(d[1]-c[1]))/(Math.hypot(b[0]-a[0],b[1]-a[1])*Math.hypot(d[0]-c[0],d[1]-c[1])))));J.push({x,z,a:an,k:'x'});}}}
  // an end that stops at an arterial is carried on to it (up to 22 m) and joins it there, square enough (NSG_ANG) and at least
  // NSG_JGAP along it from its other junctions (with streets and with the other arterials: those first, then in turn)
  const cum=A.map(a=>{const c=[0];for(let i=1;i<a.pts.length;i++)c.push(c[i-1]+Math.hypot(a.pts[i][0]-a.pts[i-1][0],a.pts[i][1]-a.pts[i-1][1]));return c;});
  const artD=(x,z)=>{let best=null;A.forEach((a,ai)=>{for(let i=1;i<a.pts.length;i++){const p=a.pts[i-1],q=a.pts[i];if(Math.abs(p[0]-x)>60||Math.abs(p[1]-z)>60)continue;const dx=q[0]-p[0],dz=q[1]-p[1],t=clamp(((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz),0,1),px=p[0]+dx*t,pz=p[1]+dz*t,d=Math.hypot(px-x,pz-z);if(!best||d<best.d)best={d,x:px,z:pz,dx,dz,ai,s:cum[ai][i-1]+t*Math.hypot(dx,dz)};}});return best;};
  const kept=A.map(()=>[]);
  for(let ai=0;ai<A.length;ai++)for(let bi=ai+1;bi<A.length;bi++){const P1=A[ai].pts,P2=A[bi].pts;for(let i=1;i<P1.length;i++)for(let j=1;j<P2.length;j++){const a=P1[i-1],b=P1[i],c=P2[j-1],d=P2[j];
    if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))continue;
    const r=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0]);if(Math.abs(r)<1e-9)continue;const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/r,u=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/r;
    if(t>=0&&t<=1&&u>=0&&u<=1){kept[ai].push(cum[ai][i-1]+t*Math.hypot(b[0]-a[0],b[1]-a[1]));kept[bi].push(cum[bi][j-1]+u*Math.hypot(d[0]-c[0],d[1]-c[1]));}}}
  for(let ai=0;ai<A.length;ai++)if(A[ai].kind==='radial')kept[ai].push(cum[ai][cum[ai].length-1]);  // (where a radial meets the market)
  const join=new Map();
  all.forEach((L,id)=>{for(const [e,k] of [[L.e0,0],[L.e1,1]]){if(e!=='art')continue;const pts=L.pts,p=k?pts[pts.length-1]:pts[0],o=k?pts[Math.max(0,pts.length-2)]:pts[Math.min(1,pts.length-1)],q=artD(p[0],p[1]);if(!q||q.d>22)continue;
    const hx=p[0]-o[0],hz=p[1]-o[1],an=Math.acos(Math.min(1,Math.abs((hx*q.dx+hz*q.dz)/(Math.hypot(hx,hz)*Math.hypot(q.dx,q.dz)||1))));
    if(an<NSG_ANG||kept[q.ai].some(s=>Math.abs(s-q.s)<NSG_JGAP)){ends.push({x:p[0],z:p[1],k:an<NSG_ANG?'shallow':'crowded'});continue;}
    kept[q.ai].push(q.s);join.set(id*2+k,{x:q.x,z:q.z,an});}});
  const out=[];
  all.forEach((L,id)=>{let pts=L.pts.slice();const js=(at.get(id)||[]).sort((p,q)=>p.i-q.i);let i0=0,i1=pts.length-1;const j0=join.get(id*2),j1=join.get(id*2+1);
    // (a tail beyond its last junction that joins nothing: cut back if it's short, NSG_TAIL; else a dead end, short of any arterial)
    if(!j1&&js.length){const j=js[js.length-1];if(len(pts.slice(Math.ceil(j.i)))<NSG_TAIL){i1=Math.ceil(j.i);pts[i1]=[j.x,j.z];}}
    if(!j0&&js.length){const j=js[0];if(len(pts.slice(0,Math.floor(j.i)+1))<NSG_TAIL){i0=Math.floor(j.i);pts[i0]=[j.x,j.z];}}
    pts=pts.slice(i0,i1+1);
    if(j0){J.push({x:j0.x,z:j0.z,a:j0.an,k:'t'});pts.unshift([j0.x,j0.z]);}if(j1){J.push({x:j1.x,z:j1.z,a:j1.an,k:'t'});pts.push([j1.x,j1.z]);}
    if(len(pts)<NSG_MIN)return;out.push({pts,d:L.d,e0:j0?'art':L.e0,e1:j1?'art':L.e1});});
  for(const L of out)for(const [e,p] of [[L.e0,L.pts[0]],[L.e1,L.pts[L.pts.length-1]]])if(e!=='art'&&!J.some(j=>Math.hypot(j.x-p[0],j.z-p[1])<2))ends.push({x:p[0],z:p[1],k:e});
  return {streets:out,J,ends};}

/* ---------- the whole city ---------- */
function growCity(name,R){const t0=(globalThis.performance||Date).now(),K=NSG_CITIES[name],P=cityPlan(name);if(!K||!P)return null;
  const sm=sampler(R),r=rng(hash(name)^K.seed),A=arterials(P,K,sm,r),G=raster(P,A,K,sm),t1=(globalThis.performance||Date).now();
  const all=[],per=[];for(const D of G.D){if(D.ha<1.2)continue;const t=(globalThis.performance||Date).now(),g=grow(P,A,K,sm,G,D.id,rng(hash(name+'/'+D.id)^K.seed));for(const L of g.lines)all.push(L);per.push({id:D.id,ha:+D.ha.toFixed(1),dsep:g.dsep,streets:g.lines.length,ms:+((globalThis.performance||Date).now()-t).toFixed(1)});}
  const T=tidy(all,A),t2=(globalThis.performance||Date).now();
  // (numbers to judge it by: lengths, junction angles, how far apart junctions are along a street)
  let km=0;for(const s of T.streets)km+=len(s.pts)/1000;let akm=0;for(const a of A)akm+=len(a.pts)/1000;
  const minA=T.J.length?Math.min(...T.J.map(j=>j.a))*180/Math.PI:0,low=T.J.filter(j=>j.a<NSG_ANG).length;
  let tight=0,t40=0;for(let i=0;i<T.J.length;i++)for(let k=i+1;k<T.J.length;k++)if(Math.abs(T.J[i].x-T.J[k].x)<40){const d=Math.hypot(T.J[i].x-T.J[k].x,T.J[i].z-T.J[k].z);if(d<25)tight++;if(d<40)t40++;}
  let sig=0;for(const L of T.streets)for(const q of L.pts)sig=(sig*31+Math.round(q[0]*10)+Math.round(q[1]*10)*7)%1000000007;
  return {name,plan:P,arterials:A,streets:T.streets,junctions:T.J,ends:T.ends,districts:per,
    stats:{arterialKm:+akm.toFixed(2),streets:T.streets.length,km:+km.toFixed(2),junctions:T.J.length,deadEnds:T.ends.length,minAngle:+minA.toFixed(0),under50:low,closePairs:tight,under40:t40,sig,districts:per.length,msArt:+(t1-t0).toFixed(0),msAll:+(t2-t0).toFixed(0)}};}

globalThis.NSG={grow:growCity,CITIES:NSG_CITIES,cityPlan,sampler,fieldAt};
})();

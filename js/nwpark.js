/* ---------- new world cities: the riverside parks ---------- */
import {CH,clamp,rng} from './util.js';
import {leafTree,shrub} from './world.js';
import {oBoxMake} from './collision.js';
import {trRail} from './trim.js';
import {seat} from './seats.js';
import {nwWaterAt} from './nwwater.js';
import {nwH} from './nwland.js';
import {nrdNear} from './nwroads.js';
/* Step P4 of docs/new-world-build.md, part 3 (2026-12-17): the parks the street grower lays out along a city's rivers
   (js/nwstreets.js: P.parks, each {ri, i, q, bridge, poly}; the river's valley widened there, the riverside roads round it).
   Laid out once at the end of the city's job (npkLayout, from ncyJob in js/nwcity.js, before its tiles are made again):
   - paths (NPK_PW wide, gravel): one winding along each bank's park between the valley's lip and the road round it, its
     ends at that road's pavement; from it out to any road or street's turning circle within NPK_LINK; and to each end of
     the footbridge. Each a strip laid on the ground as its 5 m grid draws it (npkGH), a little over it.
   - trees in clumps, a few bushes; benches beside the path facing the river (seats), lamps along it.
   - the footbridge across the valley from one lip to the other: a timber deck with railings under two white arches with
     hangers (a bowstring arch: nothing stands in the river), bollards at each end so no car gets on; walked on through
     npkFloor (in nwGround, js/nwland.js), its railings solid.
   Everything goes to the tile its middle is in (NPK.tiles), drawn by npkDraw (from nrdDraw, js/nwroads.js): no draw calls
   of its own. */
const NPK_PW=2.4,NPK_LIFT=0.09,NPK_LINK=90,NPK_BW=1.7,NPK_GRAVEL=0xc4b496,NPK_EDGE=0x9e9078,NPK_DECK=0x8e6e4a,NPK_STEEL=0xeceae4;
const NPK={parks:[],tiles:new Map(),floors:[],ver:0};
const npkKey=(x,z)=>Math.floor(x/CH)+','+Math.floor(z/CH);
const npkPut=(x,z,it)=>{const k=npkKey(x,z);let L=NPK.tiles.get(k);if(!L)NPK.tiles.set(k,L=[]);L.push(it);};

// the ground as a tile's 5 m grid draws it at (x, z): its two triangles a cell, split from (i, j) to (i+1, j+1)
const NPK_HC=new Map();
function npkGH(x,z){const s=CH/16,i=Math.floor(x/s),j=Math.floor(z/s),fx=x/s-i,fz=z/s-j,h=(a,b)=>{const k=a*100003+b;let v=NPK_HC.get(k);if(v===undefined)NPK_HC.set(k,v=nwH(a*s,b*s));return v;};
  const h00=h(i,j),h11=h(i+1,j+1);return fz>fx?h00+fz*(h(i,j+1)-h00)+fx*(h11-h(i,j+1)):h00+fx*(h(i+1,j)-h00)+fz*(h11-h(i+1,j));}
// is (x, z) clear of every road and its pavement by m?
function npkClear(x,z,m){const r=nrdNear(x,z);return !r||r.d>r.C.hw+(r.E.pv?3.0:r.C.sh)+m;}
const npkSlope=(x,z)=>Math.hypot(npkGH(x+1,z)-npkGH(x-1,z),npkGH(x,z+1)-npkGH(x,z-1))/2;
// a line resampled every st metres
function npkRes(L,st){const out=[L[0]];let carry=0;for(let i=1;i<L.length;i++){const a=L[i-1],b=L[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);let s=st-carry;
    while(s<=d){out.push([a[0]+(b[0]-a[0])*s/d,a[1]+(b[1]-a[1])*s/d]);s+=st;}carry=d-(s-st);}
  const e=L[L.length-1],l=out[out.length-1];if(Math.hypot(e[0]-l[0],e[1]-l[1])>0.5)out.push(e);return out;}
// a path along points L (resampled): strips across it, each corner on the drawn ground; quads to the tiles they're in
function npkPath(Pk,L,lift){const Q=npkRes(L,2);if(Q.length<2)return null;const W=NPK_PW/2,pts=[];
  for(let i=0;i<Q.length;i++){const a=Q[Math.max(0,i-1)],b=Q[Math.min(Q.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;
    pts.push([-W,-W+0.15,0,W-0.15,W].map(o=>{const x=Q[i][0]+nx*o,z=Q[i][1]+nz*o;return [x,npkGH(x,z)+lift,z];}));}
  for(let i=1;i<pts.length;i++){const A=pts[i-1],B=pts[i],mx=(Q[i][0]+Q[i-1][0])/2,mz=(Q[i][1]+Q[i-1][1])/2;npkPut(mx,mz,{k:'pq',A,B});}
  const P={pts:Q};Pk.paths.push(P);return P;}

// (from the end of a city's job) every park of city C's plan
function* npkLayout(C){const G=C.G,P=G.plan;NPK.ver++;
  // (a city laid out again: its parks' old pieces go)
  for(const Pk of NPK.parks.filter(q=>q.city===C.name))for(const L of NPK.tiles.values())for(let i=L.length-1;i>=0;i--)if(L[i].park===Pk)L.splice(i,1);
  NPK.parks=NPK.parks.filter(q=>q.city!==C.name);NPK.floors=NPK.floors.filter(f=>f.city!==C.name);
  for(const [n,K] of (P.parks||[]).entries()){const Pk=yield* npkPark(C,P,K,n);if(Pk)NPK.parks.push(Pk);yield 'park';}
  NPK_HC.clear();}

function* npkPark(C,P,K,n){const Rv=P.rivers[K.ri],Q=Rv.pts,N=Q.length,r=rng(9173+n*131),Pk={city:C.name,K,paths:[],n:0};
  const put=(x,z,it)=>{it.park=Pk;npkPut(x,z,it);Pk.n++;};
  const nrm=(i,sd)=>{const q=Q[Math.min(N-1,i+1)],o=Q[Math.max(0,i-1)],dx=q[0]-o[0],dz=q[1]-o[1],l=Math.hypot(dx,dz)||1;return [-dz/l*(sd?1:-1),dx/l*(sd?1:-1)];};
  let ka=K.i,kb=K.i;while(ka>0&&Rv.park[ka-1]>25)ka--;while(kb<N-1&&Rv.park[kb+1]>25)kb++;
  const usable=(x,z,m)=>npkClear(x,z,m)&&nwWaterAt(x,z)===null;
  const tops=[];
  // the main path along each bank: winding between the lip (+8) and the road round the park (14 short of it); each end on to the road's pavement
  for(const sd of [0,1]){const ph=r()*6,L=[];
    for(let k=ka;k<=kb;k++){const e0=Rv.lip[sd][k]+8,e1=Rv.lip[sd][k]+20+Rv.park[k]-14,e=e0+(e1-e0)*(0.45+0.25*Math.sin(k*0.28+ph)),[nx,nz]=nrm(k,sd);L.push([Q[k][0]+nx*e,Q[k][1]+nz*e]);}
    // (smoothed twice)
    for(let t=0;t<2;t++)for(let i=1;i<L.length-1;i++)L[i]=[(L[i-1][0]+L[i][0]*2+L[i+1][0])/4,(L[i-1][1]+L[i][1]*2+L[i+1][1])/4];
    // (cut where it meets a road: from the middle outward, up to its pavement's back)
    const R=npkRes(L,2),mid=R.length>>1;let a=mid,b=mid;while(a>0&&usable(R[a-1][0],R[a-1][1],0.2))a--;while(b<R.length-1&&usable(R[b+1][0],R[b+1][1],0.2))b++;
    const M=R.slice(a,b+1);if(M.length<10)continue;const Pm=npkPath(Pk,M,NPK_LIFT);if(!Pm)continue;Pm.main=true;Pm.sd=sd;tops.push(Pm);yield 'park path';}
  if(!tops.length)return null;
  // the footbridge, and a path from each end to the main path on its side
  const [B0,B1]=K.bridge,bok=Math.hypot(B1[0]-B0[0],B1[1]-B0[1])>12&&usable(B0[0],B0[1],1)&&usable(B1[0],B1[1],1);
  if(bok){npkBridge(C,Pk,B0,B1,put);
    for(const [sd,B] of [[0,B0],[1,B1]]){const Pm=tops.find(t=>t.sd===sd);if(!Pm)continue;let bi=0,bd=1e9;Pm.pts.forEach((q,i)=>{const d=Math.hypot(q[0]-B[0],q[1]-B[1]);if(d<bd){bd=d;bi=i;}});
      const ux=B1[0]-B0[0],uz=B1[1]-B0[1],l=Math.hypot(ux,uz),s=sd?1:-1,E=[B[0]+ux/l*s*1.2,B[1]+uz/l*s*1.2];  // (from just off the deck's end)
      if(bd>3){const q=Pm.pts[bi],dx=E[0]-q[0],dz=E[1]-q[1],l=Math.hypot(dx,dz)||1,o=NPK_PW/2-0.1;npkPath(Pk,[E,[q[0]+dx/l*o,q[1]+dz/l*o]],NPK_LIFT+0.02);}}}
  yield 'park bridge';
  // links out from the main paths: to each road's pavement or street's turning circle within NPK_LINK, at most one every 60 m of path
  for(const Pm of tops){let last=-1e9;
    for(let i=4;i<Pm.pts.length-4;i++){if((i-last)*2<60)continue;const q=Pm.pts[i],a=Pm.pts[i-1],b=Pm.pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
      // (away from the river: the side the lip isn't)
      const c=Q[clamp(Math.round(ka+(kb-ka)*i/Pm.pts.length),0,N-1)],ox=-dz/l,oz=dx/l,away=(q[0]-c[0])*ox+(q[1]-c[1])*oz>0?1:-1;
      let hit=null;for(let s=4;s<=NPK_LINK;s+=2){const x=q[0]+ox*away*s,z=q[1]+oz*away*s;if(nwWaterAt(x,z)!==null)break;if(!npkClear(x,z,0.2)){hit=[x,z];break;}}
      if(!hit)continue;const len=Math.hypot(hit[0]-q[0],hit[1]-q[1]);
      // (only where it's a way somewhere the main path's own ends aren't: not near them)
      const e0=Pm.pts[0],e1=Pm.pts[Pm.pts.length-1];if(Math.hypot(hit[0]-e0[0],hit[1]-e0[1])<50||Math.hypot(hit[0]-e1[0],hit[1]-e1[1])<50)continue;
      if(len>6){const o=NPK_PW/2-0.1;npkPath(Pk,[[q[0]+ox*away*o,q[1]+oz*away*o],hit],NPK_LIFT+0.01);last=i;}}}  // (from the main path's edge, so its edges don't cross it)
  yield 'park links';
  // benches (on the river's side of a main path, facing it) every ~38 m, a bin by every other; lamps on the other side every ~30 m
  for(const Pm of tops){let nb=0;
    for(let i=6;i<Pm.pts.length-6;i++){const q=Pm.pts[i],a=Pm.pts[i-1],b=Pm.pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,ox=-dz/l,oz=dx/l;
      const c=Q[clamp(Math.round(ka+(kb-ka)*i/Pm.pts.length),0,N-1)],riv=(c[0]-q[0])*ox+(c[1]-q[1])*oz>0?1:-1;
      if(i%19===0){const o=NPK_PW/2+1.1,x=q[0]+ox*riv*o,z=q[1]+oz*riv*o;if(npkSlope(x,z)<0.25&&usable(x,z,1)){put(x,z,{k:'bench',x,z,fx:ox*riv,fz:oz*riv});nb++;
          if(nb%2===0){const bx=x+dx/l*1.8,bz=z+dz/l*1.8;put(bx,bz,{k:'bin',x:bx,z:bz});}}}
      if(i%15===7){const o=NPK_PW/2+0.7,x=q[0]-ox*riv*o,z=q[1]-oz*riv*o;if(usable(x,z,0.5))put(x,z,{k:'lamp',x,z});}}}
  yield 'park benches';
  const PG=new Map();for(const Pth of Pk.paths)for(const q of Pth.pts){const k=Math.floor(q[0]/8)*65536+Math.floor(q[1]/8);let L=PG.get(k);if(!L)PG.set(k,L=[]);L.push(q);}
  const pathD=(x,z,R)=>{const i=Math.floor(x/8),j=Math.floor(z/8);let d=1e9;for(let u=-1;u<=1;u++)for(let w=-1;w<=1;w++)for(const q of PG.get((i+u)*65536+j+w)||[])d=Math.min(d,Math.hypot(q[0]-x,q[1]-z));return d;};
  // trees in clumps over the lawns (not on paths, the valley's steep sides, water, roads), a few bushes under them
  {const poly=K.poly;let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const [x,z] of poly){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}
    const clumps=[];for(let t=0;t<40;t++)clumps.push([x0+r()*(x1-x0),z0+r()*(z1-z0),14+r()*16]);
    const G=[0x4f7a34,0x5c8a3a,0x46703a,0x6a8f3e,0x3f6a35];
    const bl=bok?[B0,B1]:null,nearBridge=(x,z)=>{if(!bl)return false;const ux=B1[0]-B0[0],uz=B1[1]-B0[1],L2=ux*ux+uz*uz,t=clamp(((x-B0[0])*ux+(z-B0[1])*uz)/L2,0,1);return Math.hypot(B0[0]+ux*t-x,B0[1]+uz*t-z)<9;};
    for(let z=z0;z<z1;z+=7){yield 'park trees';for(let x=x0;x<x1;x+=7){const px=x+(r()-0.5)*6,pz=z+(r()-0.5)*6,u=r();if(!inPolyP(poly,px,pz))continue;
      let w=0;for(const [cx,cz,cr] of clumps){const d=Math.hypot(px-cx,pz-cz);if(d<cr)w=Math.max(w,1-d/cr);}
      if(u>w*0.9+0.04)continue;
      if(pathD(px,pz)<4.5||nearBridge(px,pz)||npkSlope(px,pz)>0.42||!usable(px,pz,3))continue;
      const y=npkGH(px,pz)-0.05,s=0.85+r()*0.55,g=G[Math.floor(r()*G.length)];put(px,pz,{k:'tree',x:px,z:pz,y,s,g});
      if(r()<0.25){const sx=px+(r()-0.5)*5,sz=pz+(r()-0.5)*5;if(pathD(sx,sz)>2.5&&usable(sx,sz,2))put(sx,sz,{k:'bush',x:sx,z:sz,y:npkGH(sx,sz)-0.05,s:0.7+r()*0.6,g:0x4a6e34});}}}}
  return Pk;}
// is (x, z) in one of the parks? (wild trees keep out: js/nwplants.js)
function npkIn(x,z){for(const Pk of NPK.parks){const b=Pk.bb||(Pk.bb=(()=>{let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const [a,c] of Pk.K.poly){x0=Math.min(x0,a);z0=Math.min(z0,c);x1=Math.max(x1,a);z1=Math.max(z1,c);}return [x0,z0,x1,z1];})());
    if(x>b[0]&&x<b[2]&&z>b[1]&&z<b[3]&&inPolyP(Pk.K.poly,x,z))return true;}return false;}
function inPolyP(P,x,z){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}

// the footbridge from B0 to B1: its deck's height along it (t 0..len), a gentle hump over the ground at its ends
function npkBridge(C,Pk,B0,B1,put){const ux0=B1[0]-B0[0],uz0=B1[1]-B0[1],len=Math.hypot(ux0,uz0),ux=ux0/len,uz=uz0/len,y0=npkGH(B0[0],B0[1])+0.12,y1=npkGH(B1[0],B1[1])+0.12,
    hump=Math.min(2.5,len*0.025),A=clamp(len*0.15,6,22),F={city:C.name,x0:B0[0],z0:B0[1],ux,uz,len,hw:NPK_BW,y0,y1,hump,A};
  F.y=t=>{const f=clamp(t/len,0,1);return y0+(y1-y0)*f+hump*4*f*(1-f);};
  NPK.floors.push(F);Pk.bridge=F;
  // (in 2 m pieces, each to its tile; the arches' and hangers' pieces too)
  const n=Math.max(2,Math.round(len/2));for(let i=0;i<n;i++){const t0=i/n*len,t1=(i+1)/n*len,mx=B0[0]+ux*(t0+t1)/2,mz=B0[1]+uz*(t0+t1)/2;put(mx,mz,{k:'deck',F,t0,t1,i,n});}
  for(const e of [0,1]){const t=e?len:0,x=B0[0]+ux*t,z=B0[1]+uz*t;put(x,z,{k:'abut',F,e});}}
// the footbridges' decks: the deck's height at (x, z) for someone at most lim high (a step over their feet), else null
function npkFloor(x,z,lim){for(const F of NPK.floors){const dx=x-F.x0,dz=z-F.z0,t=dx*F.ux+dz*F.uz;if(t<-0.3||t>F.len+0.3)continue;const l=Math.abs(-dx*F.uz+dz*F.ux);if(l>F.hw+0.1)continue;
    const y=F.y(t);if(y<=lim)return y;}return null;}

// (from nrdDraw, js/nwroads.js) the parks' pieces in tile key: P props, G glowing, boxes, hl/gl night lights and halos, seats; v(x, y, z) world -> the tile's own
function npkDraw(key,P,G,boxes,hl,gl,seats,v,wq){const L=NPK.tiles.get(key);if(!L)return;
  for(const it of L){
    if(it.k==='pq'){const {A,B}=it;for(let c=0;c<4;c++){const col=c===0||c===3?NPK_EDGE:NPK_GRAVEL;wq([v(...A[c]),v(...A[c+1]),v(...B[c+1]),v(...B[c])],[0,1,0],col);}continue;}
    if(it.k==='tree'){const [lx,,lz]=v(it.x,0,it.z);leafTree(P,lx,it.y,lz,it.s,it.g);boxes.push([it.x-0.3*it.s,it.z-0.3*it.s,it.x+0.3*it.s,it.z+0.3*it.s,it.y+3,it.y-1]);continue;}
    if(it.k==='bush'){const [lx,,lz]=v(it.x,0,it.z);shrub(P,lx,it.y,lz,it.s,it.g);continue;}
    if(it.k==='bench'){const {x,z,fx,fz}=it,ux=-fz,uz=fx,y=npkGH(x,z)-0.02;
      for(const a of [-0.8,0.8]){const [bx,,bz]=v(x+ux*a,0,z+uz*a);P.box(bx,y-0.2,bz,0.1,0.65,0.42,0x3e444c);}
      const q=(a,b,h)=>v(x+ux*a+fx*b,h,z+uz*a+fz*b);
      for(const b of [-0.15,0,0.15])wq([q(-1,b-0.06,y+0.45),q(1,b-0.06,y+0.45),q(1,b+0.06,y+0.45),q(-1,b+0.06,y+0.45)],[0,1,0],0x8a5a3a);
      wq([q(-1,-0.24,y+0.55),q(1,-0.24,y+0.55),q(1,-0.24,y+0.9),q(-1,-0.24,y+0.9)],[fx,0,fz],0x8a5a3a);wq([q(-1,-0.25,y+0.55),q(1,-0.25,y+0.55),q(1,-0.25,y+0.9),q(-1,-0.25,y+0.9)],[-fx,0,-fz],0x7a4e32);
      seat({seats},x-ux*0.9,z-uz*0.9,x+ux*0.9,z+uz*0.9,y+0.45,fx,fz);boxes.push(oBoxMake(x,z,Math.atan2(-uz,ux),1,0.3,y+0.5,y-1));continue;}
    if(it.k==='bin'){const y=npkGH(it.x,it.z)-0.05,[lx,,lz]=v(it.x,0,it.z);P.cyl(lx,y,lz,0.25,0.9,0x2f4f3a,10,0.23);P.cyl(lx,y+0.9,lz,0.27,0.06,0x26402f,10);boxes.push([it.x-0.28,it.z-0.28,it.x+0.28,it.z+0.28,y+0.95,y-1]);continue;}
    if(it.k==='lamp'){const y=npkGH(it.x,it.z)-0.05,[lx,,lz]=v(it.x,0,it.z),D=0x23302b;
      P.cyl(lx,y,lz,0.18,0.5,D,8,0.13);P.cyl(lx,y+0.5,lz,0.07,3.2,D,8,0.05,{top:false});P.box(lx,y+3.7,lz,0.3,0.05,0.3,D);
      G.box(lx,y+3.75,lz,0.28,0.48,0.28,0xfff1d0);P.cyl(lx,y+4.23,lz,0.28,0.2,D,8,0.05);hl.push(it.x,y+3.9,it.z,13,0.4);gl.push(it.x,y+4,it.z,1.2,1,0.9,0.7);
      boxes.push([it.x-0.15,it.z-0.15,it.x+0.15,it.z+0.15,y+3,y-1]);continue;}
    if(it.k==='deck'){npkDeck(it,P,G,boxes,v,wq);continue;}
    if(it.k==='abut'){const F=it.F,t=it.e?F.len:0,x=F.x0+F.ux*t,z=F.z0+F.uz*t,y=F.y(t),rx=-F.uz,rz=F.ux,s=it.e?1:-1;
      // (a stone block under the deck's end, and bollards across it, too close for a car)
      const q=(a,b,h)=>v(x+rx*a+F.ux*b,h,z+rz*a+F.uz*b),gy=npkGH(x,z);
      for(const [n,a0,a1,b0,b1] of [[[rx,0,rz],F.hw+0.3,F.hw+0.3,-2,2],[[-rx,0,-rz],-F.hw-0.3,-F.hw-0.3,2,-2]])wq([q(a0,b0,gy-2),q(a1,b1,gy-2),q(a1,b1,y-0.1),q(a0,b0,y-0.1)],n,0x9c9488);
      for(const b of [-2,2])wq([q(-F.hw-0.3,b,gy-2),q(F.hw+0.3,b,gy-2),q(F.hw+0.3,b,y-0.1),q(-F.hw-0.3,b,y-0.1)],[F.ux*Math.sign(b),0,F.uz*Math.sign(b)],0x9c9488);
      for(const a of [-1.2,0,1.2]){const bx=x+rx*a-F.ux*s*1.5,bz=z+rz*a-F.uz*s*1.5,by=Math.max(npkGH(bx,bz),F.y(clamp(t-s*1.5,0,F.len))),[lx,,lz]=v(bx,0,bz);
        P.cyl(lx,by,lz,0.11,0.9,0x3a3f44,8,0.1);boxes.push([bx-0.12,bz-0.12,bx+0.12,bz+0.12,by+0.9,by-1]);}
      continue;}}}
// one 2 m piece of a footbridge: the deck (timber on a white steel edge beam, its underside), railings (solid), and its
// share of the two arches (leaning in toward each other) and their hangers, and the struts between them overhead
function npkDeck(it,P,G,boxes,v,wq){const F=it.F,{t0,t1}=it,rx=-F.uz,rz=F.ux,hw=F.hw,len=F.len;
  const at=(t,a,h)=>v(F.x0+F.ux*t+rx*a,F.y(t)+h,F.z0+F.uz*t+rz*a),up=[0,1,0];
  wq([at(t0,-hw,0),at(t1,-hw,0),at(t1,hw,0),at(t0,hw,0)],up,NPK_DECK);
  for(const s of [-1,1]){const n=[rx*s,0,rz*s];wq([at(t0,s*(hw+0.15),-0.55),at(t1,s*(hw+0.15),-0.55),at(t1,s*(hw+0.15),0.08),at(t0,s*(hw+0.15),0.08)],n,NPK_STEEL);
    wq([at(t0,s*hw,0),at(t1,s*hw,0),at(t1,s*(hw+0.15),0.08),at(t0,s*(hw+0.15),0.08)],up,NPK_STEEL);
    trRail(P,at(t0,s*(hw-0.05),0),at(t1,s*(hw-0.05),0),n,0x5d646b,0);P.tube(...at(t0,s*(hw-0.05),1.05),...at(t1,s*(hw-0.05),1.05),0.035,0.035,0x8e959c,5,{top:false});
    if(it.i%2===0){const [px,py,pz]=at(t0,s*(hw-0.05),0);P.box(px,py,pz,0.04,1.08,0.04,0x5d646b);}
    const [ax,az]=[F.x0+F.ux*t0+rx*s*(hw-0.05),F.z0+F.uz*t0+rz*s*(hw-0.05)],[bx,bz]=[F.x0+F.ux*t1+rx*s*(hw-0.05),F.z0+F.uz*t1+rz*s*(hw-0.05)];
    boxes.push(oBoxMake((ax+bx)/2,(az+bz)/2,Math.atan2(-(bz-az),bx-ax),(t1-t0)/2+0.05,0.08,Math.max(F.y(t0),F.y(t1))+1.1,Math.min(F.y(t0),F.y(t1))-0.4));}
  // (the underside, facing down)
  wq([at(t0,hw+0.15,-0.55),at(t1,hw+0.15,-0.55),at(t1,-hw-0.15,-0.55),at(t0,-hw-0.15,-0.55)],[0,-1,0],0xbab7b0);
  // the arches: over the deck, their feet at its ends just outside the railings, rising A, leaning in to 0.6 of the way at the top
  const ar=t=>{const f=clamp(t/len,0,1),k=4*f*(1-f);return [F.A*Math.pow(k,0.85),hw+0.45-(0.4*hw)*k];};
  for(const s of [-1,1]){const [h0,o0]=ar(t0),[h1,o1]=ar(t1),a=at(t0,s*o0,h0),b=at(t1,s*o1,h1);P.tube(...a,...b,0.32,0.32,NPK_STEEL,8,{top:false});
    // (a hanger from the arch down to the deck's edge every 4 m)
    if(it.i%2===1&&h0>1.3){const d=at(t0,s*(hw+0.05),0.05);P.tube(...d,...a,0.025,0.025,0x9aa0a6,4,{top:false});}}
  {const [h0,o0]=ar(t0);if(it.i%4===2&&h0>4.6){P.tube(...at(t0,-o0,h0),...at(t0,o0,h0),0.12,0.12,NPK_STEEL,6,{top:false});}}
  // (lights along the handrails at night, every 6 m)
  if(it.i%3===1){const t=(t0+t1)/2;for(const s of [-1,1]){const [x,y,z]=at(t,s*(hw-0.05),1.0);G.box(x,y,z,0.05,0.03,0.05,0xfff1d0);}}}
export {NPK_PW,NPK_LIFT,NPK_LINK,NPK_BW,NPK_GRAVEL,NPK_EDGE,NPK_DECK,NPK_STEEL,NPK,npkKey,npkPut,NPK_HC,npkGH,npkClear,npkSlope,npkRes,npkPath,
  npkLayout,npkPark,npkIn,inPolyP,npkBridge,npkFloor,npkDraw,npkDeck};

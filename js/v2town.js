/* ---------- world v2: Sunset Cay's harbour town ---------- */
import {nearFittings,shopRange} from './distance.js';
import {climbingRose} from './islandgarden.js';
import {detailed} from './visuals.js';
import {shopDisplay,shopFacade,shopLetters} from './shopfront.js';
import {doorLight,tileRoof,townJoinery} from './townart.js';
import {CH,clamp,hash2,pick,rng,shade} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {shopAwning} from './world.js';
import {oBoxMake} from './collision.js';
import {signText} from './depots.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {SD_PAINT,sdPave} from './surface.js';
import {bldTrim} from './trim.js';
import {MINI_R,v2Dist,v2Hn,v2Wrap} from './v2.js';
import {RB_RO,RD_EDGES,RD_HW,RD_NODES,RD_STEP,RD_Y,rdNear,v2Flatten} from './v2roads.js';
import {SH_CEIL,SH_DOOR,shopDraw,shopSolids,upShell,homeArt,homeGarden,townWalls,serviceArt,serviceRoof,serviceYard,marketTroughs} from './index.js';  // (files loaded later: index.js runs every module in order)
// The harbour town round the roundabout by the jetty: the streets within TW_R of TW_C get pavements, and plots along
// them get buildings. Nothing here follows the 80 m grid (tiles only say which one draws what).
//   - Pavements (TW_TRI, triangles in world coordinates; TW_KERB, their kerb faces): a strip PV_W wide each side of
//     a street (from its edge out), PV_H above the asphalt, ending at a junction's mouth, where a corner piece joins
//     it to the next street's (the inner edge exactly the junction's asphalt edge), and round the roundabout an
//     annulus between its streets' mouths (a strip's inner edge follows the ring where it comes in). twPave is the
//     pavement's height at a point (v2Ground uses it, so you walk on it); a strip ends where the town does.
//   - Buildings (TW_BLD): plots along each street side, frontage TW_FRONT from the middle, turned to face the street
//     wherever it runs (built in their own frame, front +z, then turned: twFrame), kept off other streets, junctions,
//     pads, the beach and each other; a plinth down to the ground where it falls away. Ground-floor shops (more near
//     the middle) have a shopfront: windows, a door, an awning and a lit name. Solid as turned boxes (oBoxMake).
const PV_W=3,PV_H=0.15,TW_C=[13990,-1720],TW_R=470,TW_FRONT=RD_HW+PV_W+0.05;  // (buildings stand at the pavement's back edge)
const PV_COL=0xbdb8ad,KERB_COL=0xd6d2c8;
const twIn=(x,z)=>Math.hypot(x-TW_C[0],z-TW_C[1])<TW_R;
// a road's point at distance s along it: middle, right normal, height
function edgeAt(E,s){const n=E.pts.length,f=clamp(s/RD_STEP,0,n-1),i=Math.min(Math.floor(f),n-2),t=f-i,a=E.pts[i],b=E.pts[i+1],na=E.nrm[i],nb=E.nrm[i+1];
  let nx=na[0]+(nb[0]-na[0])*t,nz=na[1]+(nb[1]-na[1])*t;const l=Math.hypot(nx,nz)||1;nx/=l;nz/=l;
  return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,y:E.y[i]+(E.y[i+1]-E.y[i])*t,nx,nz};}
const sideOK=(E,sg)=>!(E.name==='Jetty Road'&&sg<0);  // (the car hire lot is on the jetty road's left)
const circR=N=>N.kind==='rb'?RB_RO:N.kind==='turn'?11:0;

/* pavements */
const TW_TRI=[],TW_KERB=[],pavementArt=detailed('pavement');
// Keep pavement U below the roof texture range (4096 and up). The
// pattern repeats every 512 m, and the crossing uses its own local origin.
const strips=new Map(),stripBase=s=>2048-512*Math.floor(s/512);
const tri=(a,b,c)=>TW_TRI.push([a,b,c]);
// a vertical face from a to b ([x, z]), top ya/yb, bottom ba/bb, facing n
const kerb=(a,b,ya,yb,ba,bb,n)=>TW_KERB.push({a,b,ya,yb,ba,bb,n});
for(const E of RD_EDGES)for(const sg of [1,-1]){if(!sideOK(E,sg))continue;
  const L=RD_HW+PV_W;
  // where it starts and ends: a junction's mouth corner (its sample, like the asphalt polygon), or where its outer edge meets a ring
  const endS=(N,first)=>{if(N.kind==='x')return Math.round((first?E.t0:E.t1)/RD_STEP)*RD_STEP;const R=circR(N);
    const out=s=>{const p=edgeAt(E,s);return Math.hypot(p.x+sg*p.nx*L-N.x,p.z+sg*p.nz*L-N.z)-R;};
    let lo=first?0:E.len-R-10,hi=first?R+10:E.len;if(!first)[lo,hi]=[hi,lo];
    for(let k=0;k<30;k++){const m=(lo+hi)/2;if(out(m)<0)lo=m;else hi=m;}return (lo+hi)/2;};
  const sA=endS(E.a,true),sB=endS(E.b,false);if(sB<=sA)continue;
  const ss=[sA];for(let s=Math.ceil(sA/RD_STEP+1e-6)*RD_STEP;s<sB-1e-6;s+=RD_STEP)ss.push(s);ss.push(sB);
  // each section: inner and outer points; the inner edge follows a ring where it comes in
  const sec=s=>{const p=edgeAt(E,s);let li=RD_HW;
    for(const N of [E.a,E.b]){const R=circR(N);if(!R)continue;const qx=p.x-N.x,qz=p.z-N.z,qn=(qx*p.nx+qz*p.nz)*sg,disc=qn*qn-(qx*qx+qz*qz)+R*R;
      if(disc>0)li=Math.max(li,Math.min(L,-qn+Math.sqrt(disc)));}
    const y=p.y+RD_Y+PV_H;
    return {s,y,yr:p.y+RD_Y,i:[p.x+sg*p.nx*li,y,p.z+sg*p.nz*li,s,li-RD_HW],o:[p.x+sg*p.nx*L,y,p.z+sg*p.nz*L,s,PV_W],n:[sg*p.nx,sg*p.nz],g:p.y,inn:twIn(p.x,p.z)};};
  const S=ss.map(sec);
  for(let k=0;k+1<S.length;k++){const a=S[k],b=S[k+1];if(!a.inn||!b.inn)continue;
    tri(a.i,a.o,b.o);tri(a.i,b.o,b.i);
    kerb([a.i[0],a.i[2]],[b.i[0],b.i[2]],a.y,b.y,a.yr,b.yr,[-a.n[0],-a.n[1]]);
    if(pavementArt){
      strips.set(a.i,{E,s:(a.s+b.s)/2});
      TW_KERB[TW_KERB.length-1].along=[a.s,b.s];
    }
    kerb([a.o[0],a.o[2]],[b.o[0],b.o[2]],a.y,b.y,a.g-0.3,b.g-0.3,a.n);
    // a strip's end where the town ends: a face across it
    for(const [c,d,sgn] of [[a,S[k-1],-1],[b,S[k+2],1]])if(!d||!d.inn){const tx=(b.i[0]-a.i[0]),tz=(b.i[2]-a.i[2]),l=Math.hypot(tx,tz)||1;
      if((sgn<0&&k===0)||(sgn>0&&k+2===S.length))continue;
      kerb([c.i[0],c.i[2]],[c.o[0],c.o[2]],c.y,c.y,c.g-0.3,c.g-0.3,[sgn*tx/l,sgn*tz/l]);}}}
// the arms at a node: outward direction's angle, the road and which end, their mouth point
function arms(N){const A=[];for(const E of N.edges)for(const first of [true,false]){if((first?E.a:E.b)!==N)continue;
  const s=N.kind==='x'?Math.round((first?E.t0:E.t1)/RD_STEP)*RD_STEP:first?E.t0:E.t1,p=edgeAt(E,s);
  A.push({E,first,p,s,th:Math.atan2(p.z-N.z,p.x-N.x)});}
  return A.sort((a,b)=>a.th-b.th);}
// the side of arm A facing the next arm round (increasing angle), and the side of B facing the one before
const sgNext=A=>A.first?1:-1,sgPrev=A=>A.first?-1:1;
for(const N of Object.values(RD_NODES)){if(!twIn(N.x,N.z)||N.kind==='turn')continue;const A=arms(N),y=N.y+RD_Y+PV_H,L=RD_HW+PV_W;
  for(let k=0;k<A.length;k++){const a=A[k],b=A[(k+1)%A.length],sa=sgNext(a),sb=sgPrev(b);
    const pa=sideOK(a.E,sa),pb=sideOK(b.E,sb);
    if(N.kind==='x'){if(!pa||!pb)continue;
      const P=(m,sg,l)=>[m.p.x+sg*m.p.nx*l,y,m.p.z+sg*m.p.nz*l],ai=P(a,sa,RD_HW),ao=P(a,sa,L),bi=P(b,sb,RD_HW),bo=P(b,sb,L);
      const mx=(ai[0]+bi[0])/2,mz=(ai[2]+bi[2])/2;let ox=mx-N.x,oz=mz-N.z;const ol=Math.hypot(ox,oz)||1;ox/=ol;oz/=ol;
      const mi=[mx,y,mz],mo=[mx+ox*PV_W,y,mz+oz*PV_W];
      // (each half is laid like the street beside it: a point's place along that street and in from its kerb; the two meet along the corner's middle)
      const fr=(m,sg)=>q=>[q[0],q[1],q[2],m.s+(q[0]-m.p.x)*m.p.nz-(q[2]-m.p.z)*m.p.nx,sg*((q[0]-m.p.x)*m.p.nx+(q[2]-m.p.z)*m.p.nz)-RD_HW],fa=fr(a,sa),fb=fr(b,sb);
      tri(fa(mi),fa(ai),fa(ao));tri(fa(mi),fa(ao),fa(mo));tri(fb(mi),fb(mo),fb(bo));tri(fb(mi),fb(bo),fb(bi));
      kerb([ai[0],ai[2]],[bi[0],bi[2]],y,y,N.y+RD_Y,N.y+RD_Y,[-ox,-oz]);
      for(const [p,q] of [[ao,mo],[mo,bo]]){const dx=q[0]-p[0],dz=q[2]-p[2],l=Math.hypot(dx,dz)||1;let nx=dz/l,nz=-dx/l;if(nx*ox+nz*oz<0){nx=-nx;nz=-nz;}
        kerb([p[0],p[2]],[q[0],q[2]],y,y,N.y-0.3,N.y-0.3,[nx,nz]);}}
    else{// the roundabout: an annulus from one street's mouth to the next's (out to its pavement's outer edge, if it has one)
      const R0=RB_RO,R1=RB_RO+PV_W,la=pa?L:RD_HW,lb=pb?L:RD_HW;let tb=b.th;if(tb<=a.th)tb+=Math.PI*2;
      const a0=a.th+Math.asin(la/R0),a1=a.th+Math.asin(la/R1),b0=tb-Math.asin(lb/R0),b1=tb-Math.asin(lb/R1);if(b0<=a0)continue;
      const n=Math.max(2,Math.ceil((b0-a0)*R1/2)),pt=(r,t)=>[N.x+Math.cos(t)*r,y,N.z+Math.sin(t)*r,(t+7)*(R0+PV_W/2),r-R0];  // (and where it is round the ring and out from its kerb, for the slabs)
      for(let i=0;i<n;i++){const ti0=a0+(b0-a0)*i/n,ti1=a0+(b0-a0)*(i+1)/n,to0=a1+(b1-a1)*i/n,to1=a1+(b1-a1)*(i+1)/n;
        const p0=pt(R0,ti0),p1=pt(R0,ti1),q0=pt(R1,to0),q1=pt(R1,to1);tri(p0,q0,q1);tri(p0,q1,p1);
        const tm=(ti0+ti1)/2,tn=(to0+to1)/2;
        kerb([p0[0],p0[2]],[p1[0],p1[2]],y,y,N.y+RD_Y,N.y+RD_Y,[-Math.cos(tm),-Math.sin(tm)]);
        kerb([q0[0],q0[2]],[q1[0],q1[2]],y,y,N.y-0.3,N.y-0.3,[Math.cos(tn),Math.sin(tn)]);}
      // where a street without a pavement on that side comes in, the annulus's end faces it
      for(const [t0,t1,on,e] of [[a0,a1,pa,-1],[b0,b1,pb,1]])if(!on){const p=pt(R0,t0),q=pt(R1,t1),tm=(t0+t1)/2;
        kerb([p[0],p[2]],[q[0],q[2]],y,y,N.y-0.3,N.y-0.3,[-e*Math.sin(tm),e*Math.cos(tm)]);}}}}
// finding a pavement triangle: a grid of 16 m cells
const TW_CELL=16,TW_GRID=new Map();
TW_TRI.forEach((t,ti)=>{const xs=t.map(p=>p[0]),zs=t.map(p=>p[2]);
  for(let gx=Math.floor(Math.min(...xs)/TW_CELL);gx<=Math.floor(Math.max(...xs)/TW_CELL);gx++)for(let gz=Math.floor(Math.min(...zs)/TW_CELL);gz<=Math.floor(Math.max(...zs)/TW_CELL);gz++){
    const k=gx+','+gz;let L=TW_GRID.get(k);if(!L)TW_GRID.set(k,L=[]);L.push(ti);}});
// the pavement's height at (x, z), or null
function twPave(x,z){[x,z]=v2Wrap(x,z);const L=TW_GRID.get(Math.floor(x/TW_CELL)+','+Math.floor(z/TW_CELL));if(!L)return null;
  for(const ti of L){const [a,b,c]=TW_TRI[ti],d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-9)continue;
    const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d,w=1-u-v;
    if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6)return a[1]*u+b[1]*v+c[1]*w;}
  return null;}

/* zebra crossings: across each town street a few metres out from each junction's mouth, and half way along long
   stretches, where it has a pavement on both sides. busy: how many people are on it or have claimed it (traffic stops
   for it: js/v2traffic.js; people wait at the kerb until the cars can stop: js/v2folk.js) */
const ZB_HALF=1.5,TW_ZEB=[];
for(const E of RD_EDGES){if(!sideOK(E,1)||!sideOK(E,-1))continue;const at=[];
  const nodeOf=new Map();for(const [N,first] of [[E.a,true],[E.b,false]])if(twIn(N.x,N.z)&&N.kind!=='turn'){const off=N.kind==='rb'?5.5:4.5,s=first?E.t0+off:E.t1-off;at.push(s);nodeOf.set(s,N);}
  const ends=[E.t0,...at,E.t1].sort((a,b)=>a-b);for(let i=0;i+1<ends.length;i++)if(ends[i+1]-ends[i]>170)at.push((ends[i]+ends[i+1])/2);
  for(const s of at){const p=edgeAt(E,s),L=RD_HW+PV_W/2;if(!twIn(p.x,p.z))continue;
    if(twPave(p.x+p.nx*L,p.z+p.nz*L)===null||twPave(p.x-p.nx*L,p.z-p.nz*L)===null)continue;
    TW_ZEB.push({E,s,N:nodeOf.get(s),x:p.x,z:p.z,y:p.y,nx:p.nx,nz:p.nz,tx:p.nz,tz:-p.nx,busy:0});}}  // (N: the junction it's beside, if any: js/v2lights.js)
// is (x, z) on a crossing's stripes (with margin m)?
const onZeb=(Z,x,z,m)=>Math.abs((x-Z.x)*Z.tx+(z-Z.z)*Z.tz)<ZB_HALF+m&&Math.abs((x-Z.x)*Z.nx+(z-Z.z)*Z.nz)<RD_HW+m;

// Encode straight runs separately from junction corners, rear yards and
// beach paths. Centre the two-metre tactile inset inside the three-metre zebra.
for(const [point,{E,s}] of strips){
  const crossing=TW_ZEB.find(z=>z.E===E&&Math.abs(z.s-s)<3);
  strips.set(point,crossing?3072-Math.round(crossing.s):stripBase(s));
}

/* buildings */
const TW_PAL=[0xf2c6a0,0xece4cc,0xa9d4cc,0xf0d68a,0xe8a598,0xb8cde8,0xf4f1ea,0xd7c1e0,0xc9dfb0],TW_ROOF=[0xb5553a,0xa34a32,0xc06a45,0x5a6470,0x8a4a3a];
const TW_SHOPS=[['CAFE',0x7a4a2a],['BAKERY',0xd08a3a],['FISH BAR',0x2a6fa8],['SURF SHOP',0x23a39a],['GIFTS',0xd9558a],['ICE CREAM',0xe86fa0],
  ['DELI',0x3f8a4a],['BOOKS',0x6a4aa8],['CHEMIST',0x2e9e5a],['GROCER',0x4f9a3a],['BOUTIQUE',0xb04a7a],['TAVERN',0x8a3a2a],['PIZZA',0xd94141],
  ['BIKES',0x2b5d9a],['FLORIST',0xc85a8a],['HARDWARE',0x8a6a3a]];
if(detailed('buildings'))shopLetters(TW_SHOPS);
const TW_BLD=[];
// do two buildings' footprints (with margin m) overlap? (separating axes)
function bOverlap(A,B,m){for(const Q of [A,B]){for(const [ax,az] of [[Q.c,-Q.s],[Q.s,Q.c]]){
  const pr=P=>Math.abs(ax*P.c-az*P.s)*P.w/2+Math.abs(ax*P.s+az*P.c)*P.d/2;
  const dist=Math.abs((B.x-A.x)*ax+(B.z-A.z)*az);if(dist>pr(A)+pr(B)+m)return false;}}return true;}
// the footprint's points to test: corners, along the edges every 2 m, the middle
function bPts(B){const pts=[];const at=(u,v)=>[B.x+u*B.c+v*B.s,B.z-u*B.s+v*B.c];
  const nu=Math.ceil(B.w/2),nv=Math.ceil(B.d/2);
  for(let i=0;i<=nu;i++)for(const v of [-B.d/2,B.d/2])pts.push(at(-B.w/2+B.w*i/nu,v));
  for(let j=1;j<nv;j++)for(const u of [-B.w/2,B.w/2])pts.push(at(u,-B.d/2+B.d*j/nv));
  pts.push(at(0,0));return pts;}
for(const E of RD_EDGES)for(const sg of [1,-1]){
  const r=rng(hash2(E.pts[0][0]|0,E.pts[0][1]|0)+(sg>0?7:13));let s=8;
  while(s<E.len-8){const w=7+r()*7,d=9+r()*5,gap=r()<0.15?5+r()*4:0.8+r()*1.6,fl=2+(r()<0.55?1:0)+(r()<0.2?1:0),u=r(),col=pick(TW_PAL,r),rc=pick(TW_ROOF,r),flat=r()<0.22,shopR=r(),sh=pick(TW_SHOPS,r);
    const sm=s+w/2,p=edgeAt(E,sm);s+=w+gap;
    if(!twIn(p.x,p.z)||!sideOK(E,sg)||twPave(p.x+sg*p.nx*(RD_HW+PV_W/2),p.z+sg*p.nz*(RD_HW+PV_W/2))===null)continue;
    // facing the street: its own +z toward the road
    const fx=-sg*p.nx,fz=-sg*p.nz,h=Math.atan2(fx,fz);
    for(const dd of [d,d*0.7]){const lat=TW_FRONT+dd/2,B={x:p.x+sg*p.nx*lat,z:p.z+sg*p.nz*lat,h,c:Math.cos(h),s:Math.sin(h),w,d:dd};
      const pts=bPts(B);
      if(pts.some(([x,z])=>{const q=rdNear(x,z);return (q&&q.d<TW_FRONT-0.3)||v2Dist(x,z)<22;}))continue;  // (a front corner may stand a little onto the pavement on the inside of a bend)
      if(TW_BLD.some(o=>bOverlap(o,B,0.6)))continue;
      const gs=pts.map(([x,z])=>v2Flatten(x,z,v2Hn(x,z))),y0=p.y+RD_Y+PV_H+0.02;if(Math.max(...gs)>y0+3)continue;
      Object.assign(B,{y0,yb:Math.min(y0,...gs)-0.6,fl:clamp(fl-(Math.hypot(B.x-TW_C[0],B.z-TW_C[1])>220?1:0),2,4),col,rc,flat:flat&&fl>=3,
        shop:shopR<(Math.hypot(B.x-TW_C[0],B.z-TW_C[1])<170?0.7:0.25)?sh:null,door:(u-0.5)*(w-3),road:E.name,E,sg,
        key:Math.floor(B.x/CH)+','+Math.floor(B.z/CH)});
      TW_BLD.push(B);break;}}}
// clear of the buildings (for trees): (x, z) at least m outside every footprint
function twClear(x,z,m){[x,z]=v2Wrap(x,z);for(const B of TW_BLD){const dx=x-B.x,dz=z-B.z;if(dx*dx+dz*dz>900)continue;
  if(Math.abs(dx*B.c-dz*B.s)<B.w/2+m&&Math.abs(dx*B.s+dz*B.c)<B.d/2+m)return false;}return twPave(x,z)===null;}

/* drawing: each tile draws the pavement triangles and kerbs whose middle is in it, and the buildings whose middle is */
const keyOf=(x,z)=>Math.floor(x/CH)+','+Math.floor(z/CH);
const TW_TILES=new Map(),tileL=k=>{let T=TW_TILES.get(k);if(!T)TW_TILES.set(k,T={tri:[],kerb:[],bld:[],zeb:[]});return T;};
for(const t of TW_TRI)tileL(keyOf((t[0][0]+t[1][0]+t[2][0])/3,(t[0][2]+t[1][2]+t[2][2])/3)).tri.push(t);
for(const q of TW_KERB)tileL(keyOf((q.a[0]+q.b[0])/2,(q.a[1]+q.b[1])/2)).kerb.push(q);
for(const B of TW_BLD)tileL(B.key).bld.push(B);
for(const Z of TW_ZEB)tileL(keyOf(Z.x,Z.z)).zeb.push(Z);
// build f's shapes on the builders gbs round (0, 0), front +z, then turn them by h and move them to (x, z)
function twFrame(gbs,x,z,h,f){const st=gbs.map(g=>g.p.length),ao=gbs.map(g=>g.ao);gbs.forEach(g=>g.ao=null);f();gbs.forEach((g,j)=>g.ao=ao[j]);
  const c=Math.cos(h),s=Math.sin(h);
  gbs.forEach((g,j)=>{for(let i=st[j];i<g.p.length;i+=3){const u=g.p[i],w=g.p[i+2];g.p[i]=x+u*c+w*s;g.p[i+2]=z-u*s+w*c;const nu=g.n[i],nw=g.n[i+2];g.n[i]=nu*c+nw*s;g.n[i+2]=-nu*s+nw*c;}});}
// Suspend pennants between pairs of existing houses on Market Street. Choose
// the mounts once in world space so both ends agree across tile boundaries.
const marketLines=new Map();
if(detailed('street')){
  const row=TW_BLD.filter(B=>B.road==='Market Street');
  const anchor=B=>{
    const u=B.sg*(B.w/2-.16);
    return [B.x+B.s*B.d/2+u*B.c,B.y0+6.38,B.z+B.c*B.d/2-u*B.s];
  };
  let last=null;
  for(const B of row){
    if(B.sg<0)continue;
    const a=anchor(B);
    const distance=b=>Math.hypot(b[0]-a[0],b[2]-a[2]);
    if(last&&distance(last)<24)continue;
    let end=null;
    for(const other of row){
      if(other.sg>0||other.E!==B.E)continue;
      const b=anchor(other);
      if(distance(b)<2*TW_FRONT+2&&(!end||distance(b)<distance(end)))end=b;
    }
    if(end){marketLines.set(B,[a,end]);last=a;}
  }
}
function marketPennants(P,[a,b],X,Z){
  const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
  const pt=t=>[a[0]-X+dx*t,a[1]+(b[1]-a[1])*t-3.44*t*(1-t),a[2]-Z+dz*t];
  const colors=[0x278c8b,0xffe5ae,0xca5035,0xe3a737,0x4b83a2],n=Math.round(length/.85);
  for(let i=0;i<n;i++){
    P.tube(...pt(i/n),...pt((i+1)/n),.022,.022,0x554738,4,{top:false});
    if(!i||i===n-1)continue;
    const left=pt((i+.14)/n),right=pt((i+.86)/n),tip=pt((i+.44)/n);
    const billow=.16+.13*Math.sin(i*4+a[0]);
    tip[0]+=nx*billow;tip[2]+=nz*billow;tip[1]-=.79-billow;
    const tint=colors[i%colors.length];
    P.quad([right,left,tip,tip],[nx,0,nz],tint);
    P.quad([left,right,tip,tip],[-nx,0,-nz],tint);
  }
}

function twDraw(k,cx,cz){const T=TW_TILES.get(wrapCX(cx)+','+wrapCZ(cz));if(!T)return;
  const P=k.P,G=k.G,X=k.ox+(wrapCX(cx)-cx)*CH,Z=k.oz+(wrapCZ(cz)-cz)*CH,v=p=>[p[0]-X,p[1],p[2]-Z];
  for(const [a,b,c] of T.tri){const A=v(a),B=v(b),C=v(c),cr=(B[0]-A[0])*(C[2]-A[2])-(B[2]-A[2])*(C[0]-A[0]);P.quad(cr>0?[A,C,B,B]:[A,B,C,C],[0,1,0],PV_COL);
    sdPave(P,(cr>0?[a,c,b,b]:[a,b,c,c]).map(q=>[q[3],q[4]]),strips.get(a));}
  for(const q of T.kerb){let a=q.a,b=q.b,ya=q.ya,yb=q.yb,ba=q.ba,bb=q.bb;const dx=b[0]-a[0],dz=b[1]-a[1];
    if(-dz*q.n[0]+dx*q.n[1]<0){[a,b]=[b,a];[ya,yb]=[yb,ya];[ba,bb]=[bb,ba];}
    P.quad([[a[0]-X,ba,a[1]-Z],[b[0]-X,bb,b[1]-Z],[b[0]-X,yb,b[1]-Z],[a[0]-X,ya,a[1]-Z]],[q.n[0],0,q.n[1]],KERB_COL);
    if(q.along){
      const u=q.along[a===q.a?0:1],w=q.along[a===q.a?1:0];
      sdPave(P,[[u,-PV_H],[w,-PV_H],[w,0],[u,0]],stripBase((u+w)/2));
    }
  }
  for(const C of T.zeb){const y=C.y+RD_Y+0.013,q=(a0,a1,l0,l1)=>{const c=(a,l)=>[C.x+C.tx*a+C.nx*l-X,y,C.z+C.tz*a+C.nz*l-Z];const Q=[c(a0,l0),c(a1,l0),c(a1,l1),c(a0,l1)];
      const cr=(Q[1][0]-Q[0][0])*(Q[2][2]-Q[0][2])-(Q[1][2]-Q[0][2])*(Q[2][0]-Q[0][0]);P.uvy=SD_PAINT;P.quad(cr>0?Q.reverse():Q,[0,1,0],0xf2f2ee);P.uvy=undefined;};  // (paint: it wears, js/surface.js)
    for(let l=-RD_HW+0.35;l<RD_HW-0.3;l+=0.9)q(-ZB_HALF,ZB_HALF,l,l+0.5);}  // (the stripes along the road, across it in a row)
  if(pavementArt)marketTroughs(P,k.V,wrapCX(cx)+","+wrapCZ(cz),X,Z);
  const kk={P,G,garden:detailed('vegetation')?k.V:null},heights=homeArt||serviceArt?new Map():null;
  for(const B of T.bld){const {w,d,y0,yb,fl,col}=B,top=y0+fl*3.5,front=d/2;let inside=null;
    if(marketLines.has(B))marketPennants(P,marketLines.get(B),X,Z);
    twFrame([k.B,P,G,k.I,k.GL,k.V],B.x-X,B.z-Z,B.h,()=>{
      if(y0-yb>0.05)P.box(0,yb,0,w+0.1,y0-yb,d+0.1,0x9a958a);  // a stone plinth where the ground falls away
      if(B.shop){const [name,sc]=B.shop;
        const roomStart=k.I.i.length;
        // the shop you walk into (js/v2shops.js), the floors above it, a fascia with the name in lights, an awning
        inside=shopDraw(k,B,P,G,k.I,k.GL);townWalls(k.B,B);
        if(detailed('street'))shopDisplay(k.I,B,SH_DOOR);
        shopRange(k.I,roomStart);
        if(detailed('buildings'))shopFacade(P,G,B,SH_DOOR);
        else{
          P.box(0,y0+2.75,front+0.08,w-0.3,0.75,0.16,shade(sc,0.55));
          const cs=Math.min(0.11,(w-1.4)/(name.length*4-1));signText(G,name,0,y0+2.86,front+0.17,cs,0xfff4dc,'+z');
          shopAwning(kk,0,front,0,1,w-0.6,y0+2.55,sc);
        }
      }
      else{townWalls(k.B,B);const dx=clamp(B.door,-w/2+1,w/2-1);P.box(dx,y0,front+0.02,1.1,2.3,0.08,shade(col,0.45));P.box(dx,y0+2.3,front+0.06,1.5,0.14,0.2,0xf4f1ea);}
      if(B.flat){P.box(0,top,0,w+0.2,0.25,d+0.2,shade(col,0.85));for(const [x,z,sx,sz] of [[0,d/2,w+0.2,0.25],[0,-d/2,w+0.2,0.25],[w/2,0,0.25,d],[-w/2,0,0.25,d]])P.box(x,top+0.25,z,sx,0.6,sz,shade(col,0.85));}
      else{P.box(0,top-0.05,0,w+0.3,0.2,d+0.3,0xf4f1ea);P.roof(0,top+0.15,0,w+0.5,Math.min(4,d*0.32),d+0.7,B.rc,true,col);if(detailed('buildings'))tileRoof(P,B);}
      if(B.shop&&serviceArt)serviceRoof(P,B);
      const propStart=P.i.length,plantStart=k.V.i.length;
      if(detailed('buildings'))townJoinery(P,B);
      if(B.shop&&serviceArt){
        const start=P.i.length;
        serviceYard(P,G,k.V,B,heights);
        nearFittings(P,start,true);
      }
      if(!B.shop&&homeArt)homeGarden(P,k.V,G,B,heights);
      if(!B.shop&&kk.garden&&(B.road==='Market Street'||hash2(B.x,B.z)%3===0))climbingRose(P,k.V,B);
      if(!B.shop&&detailed('street'))doorLight(P,G,B);
      bldTrim(kk,0,0,w,d,y0,fl,B.shop?'classic':'house',col,{town:true,clearSign:B.shop&&detailed('buildings'),seed:[B.x,B.z],front:2,kind:B.shop?'shop':'house',roof:B.flat?'flat':'gable',p:0.62});
      nearFittings(P,propStart,true);nearFittings(k.V,plantStart,true);
    });
    if(inside){shopSolids(k,B,inside);if(B.st)k.boxes.push(...upShell(B,top));else k.boxes.push(oBoxMake(B.x,B.z,B.h,w/2+0.05,d/2+0.05,top+(B.flat?0.9:4),y0+SH_CEIL+0.1));}  // (with stairs: only its outer walls, roof and cellar walls, js/v2upstairs.js)  // (its walls and fittings; the floors above, solid only from its ceiling up)
    else k.boxes.push(oBoxMake(B.x,B.z,B.h,w/2+0.05,d/2+0.05,top+(B.flat?0.9:4),yb-1));}}
// the maps: buildings as footprints (the minimap in world metres; the big map through bmX/bmZ when zoomed in)
const TW_MINI={seen:null,stamp:0};  // (pavement triangles already drawn this time: one may be in several cells)
function twOnMini(mg,F){const R=MINI_R,g0=Math.floor((F.x-R)/TW_CELL),g1=Math.floor((F.x+R)/TW_CELL),h0=Math.floor((F.z-R)/TW_CELL),h1=Math.floor((F.z+R)/TW_CELL);
  if(!TW_MINI.seen||TW_MINI.seen.length<TW_TRI.length)TW_MINI.seen=new Int32Array(TW_TRI.length);const st=++TW_MINI.stamp,S=TW_MINI.seen;
  mg.fillStyle='#bdb8ad';mg.beginPath();for(let gx=g0;gx<=g1;gx++)for(let gz=h0;gz<=h1;gz++){const L=TW_GRID.get(gx+','+gz);if(!L)continue;
    for(const ti of L){if(S[ti]===st)continue;S[ti]=st;const [a,b,c]=TW_TRI[ti];mg.moveTo(a[0],a[2]);mg.lineTo(b[0],b[2]);mg.lineTo(c[0],c[2]);mg.closePath();}}mg.fill();
  mg.fillStyle='#867a6b';mg.beginPath();for(const B of TW_BLD){if(Math.abs(B.x-F.x)>R+30||Math.abs(B.z-F.z)>R+30)continue;[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([u,v],i)=>{const x=u*B.w/2,z=v*B.d/2;mg[i?'lineTo':'moveTo'](B.x+x*B.c+z*B.s,B.z-x*B.s+z*B.c);});mg.closePath();}mg.fill();}
function twOnMap(g,ox,oz){if(BM.s<0.5)return;g.fillStyle='#c9bfae';
  for(const B of TW_BLD){g.beginPath();for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const x=u*B.w/2,z=v*B.d/2;g.lineTo(bmX(B.x+x*B.c+z*B.s+ox),bmZ(B.z-x*B.s+z*B.c+oz));}g.fill();}}
export {PV_W,PV_H,TW_C,TW_R,TW_FRONT,PV_COL,KERB_COL,pavementArt,twIn,edgeAt,sideOK,circR,TW_TRI,TW_KERB,tri,kerb,arms,sgNext,
  sgPrev,TW_CELL,TW_GRID,twPave,TW_PAL,TW_ROOF,TW_SHOPS,TW_BLD,bOverlap,bPts,twClear,keyOf,TW_TILES,tileL,twFrame,twDraw,
  TW_MINI,twOnMini,twOnMap,ZB_HALF,TW_ZEB,onZeb};

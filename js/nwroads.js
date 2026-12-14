/* ---------- new world roads ---------- */
import * as THREE from 'three';
import {CH,NEW_WORLD,clamp,smooth} from './util.js';
import {NW} from './nwplan.js';
import {NWW,nwDist} from './nwworld.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {oBoxMake} from './collision.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {SD_PAINT,SD_ROAD} from './surface.js';
import {MINI_R} from './v2.js';
import {nwGroundCol,nwH} from './nwland.js';
import {rdSpline} from './v2roads.js';
/* Step R1 of docs/new-world-build.md (2026-12-14): trunk roads at scale. The plan's main roads (NW.MAIN) inside the
   area being built (NRD_AREA, map km: for now the pilot, Greenholm's south from the Great Strait Bridge's landing
   through Ashby to Kingsford's edge) are laid on the new islands' ground at boot (nrdSetup, about 0.1 s for 5 km):
   - lines that meet end to end are one road; a smooth line through the plan's points (rdSpline, js/v2roads.js), a
     point every NRD_STEP m; an end that reaches the sea stops NRD_SHORE m short of it (bridges come in step R2);
   - its height: the natural ground along it (nwH before any road), smoothed over about 200 m, held to its class's
     steepest grade (NRD_CLS: `grade`), then smoothed again over 40 m for gentle crests and dips (smoothing keeps the
     grade); level for the last stretch at a dead end, where a turning circle is;
   - the ground is levelled to it (nrdLevel, in nwH, js/nwland.js): flat out to the verge's edge (`hw` asphalt, `sh`
     gravel shoulder, `fl` grass verge), then a bank back to the natural ground, 1 in NRD_CUT up a cutting, 1 in
     NRD_FILL down an embankment (eased at both ends); where a cutting would be deeper than NRD_WALL a stone retaining
     wall stands at the verge's edge instead (`E.wl`, its top the ground behind it);
   - found through a grid of NRD_CELL m cells (nrdNear), like the cay's RD_GRID.
   You drive on its asphalt (nrdSurf: nwGround, nwSlope); the tiles draw the stretches whose middle is in them (nrdDraw,
   from nwChunk: asphalt, shoulders, edge lines, a dashed centre line, turning circles and a barrier at dead ends, the
   walls); trees, undergrowth, grass and field boundaries keep off it (nrdClear); from afar its line is tinted into the
   far view's ground (nrdTint); the maps draw it (nrdOnMap, nrdOnMini). nrdCheck() in the console: each road's
   length, tightest bend, steepest grade, nearest approach to the sea, deepest cutting and highest embankment, walls,
   and how far the ground as drawn comes up through the asphalt (nrdGrass). */
const NRD_AREA=[45.0,14.0,47.2,19.3];  // (map km: x0, y0, x1, y1)
// classes: half width of the asphalt, the shoulder, the level grass verge beyond; steepest grade; tightest bend wanted (m)
const NRD_CLS={main:{name:'main road',hw:3.6,sh:1.0,fl:5,grade:0.08,rmin:150}};
const NRD_STEP=2,NRD_Y=0.12,NRD_RT=11,NRD_CELL=32,NRD_SHORE=40,NRD_MINY=1.6;  // (sample spacing; asphalt over the levelled ground; a turning circle's radius; grid cell; how far a road ends from the sea; lowest it runs)
const NRD_CUT=2.0,NRD_FILL=2.6,NRD_WALL=4.5,NRD_WT=4,NRD_SK=7;  // (banks: run per metre of height; a cutting deeper than this gets a wall; the wall's depth back into the hill)
const NRD_ASPH=0x4b4e53,NRD_LINE=0xeeeeea,NRD_GRAVEL=0x8e877a,NRD_STONE=0x9a9184,NRD_CAP=0xb3aa9c;
const NRD={roads:[],ends:[],grid:new Map(),tiles:new Map(),ready:false,ms:0,wallH:0};  // (wallH: a lower depth for walls, to try them out from the console)

// the plan's main roads in the area, joined where one's end is another's start (or end)
function nrdLines(){const A=NRD_AREA,inA=([x,y])=>x>=A[0]&&x<=A[2]&&y>=A[1]&&y<=A[3],near=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<0.06;
  const L=NW.MAIN.filter(l=>l.every(inA)).map(l=>l.slice());
  for(let go=true;go;){go=false;
    for(let i=0;i<L.length&&!go;i++)for(let j=0;j<L.length&&!go;j++){if(i===j)continue;const a=L[i],b=L[j],ae=a[a.length-1];let m=null;
      if(near(ae,b[0]))m=[...a,...b.slice(1)];else if(near(ae,b[b.length-1]))m=[...a,...b.slice(0,-1).reverse()];else if(near(a[0],b[0]))m=[...a.slice().reverse(),...b.slice(1)];
      if(m){L[i]=m;L.splice(j,1);go=true;}}}
  return L;}
// a moving average over w points either side (it never makes a slope steeper than the steepest it averages)
function nrdBox(y,w){const n=y.length,c=new Float64Array(n+1);for(let i=0;i<n;i++)c[i+1]=c[i]+y[i];
  return Array.from(y,(_,i)=>{const a=Math.max(0,i-w),b=Math.min(n-1,i+w);return (c[b+1]-c[a])/(b-a+1);});}

function nrdSetup(){if(!NEW_WORLD||!NWW.ready)return;const t0=performance.now();NRD.ready=false;NRD.roads.length=0;NRD.ends.length=0;NRD.grid.clear();NRD.tiles.clear();
  for(const l of nrdLines()){const C=NRD_CLS.main;let P=rdSpline(l.map(([mx,my])=>NW.toWorld(mx,my)),false);
    let a=0,b=P.length-1;while(a<b&&nwDist(P[a][0],P[a][1])<NRD_SHORE)a++;while(b>a&&nwDist(P[b][0],P[b][1])<NRD_SHORE)b--;P=P.slice(a,b+1);
    const n=P.length;if(n<30)continue;
    const E={C,pts:P,n,name:C.name},s=new Float64Array(n);for(let i=1;i<n;i++)s[i]=s[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);E.s=s;E.len=s[n-1];
    E.nrm=P.map((p,i)=>{const q=P[Math.max(0,i-1)],r=P[Math.min(n-1,i+1)],dx=r[0]-q[0],dz=r[1]-q[1],l=Math.hypot(dx,dz)||1;return [-dz/l,dx/l];});  // (the right of the way it runs)
    // its height
    const g=P.map(([x,z])=>Math.max(NRD_MINY,nwH(x,z)));E.g=g;
    let y=nrdBox(nrdBox(g,50),50);const gs=C.grade*NRD_STEP*0.98;
    for(let i=1;i<n;i++)y[i]=clamp(y[i],y[i-1]-gs,y[i-1]+gs);for(let i=n-2;i>=0;i--)y[i]=clamp(y[i],y[i+1]-gs,y[i+1]+gs);
    y=nrdBox(nrdBox(y,10),10);
    // dead ends: level over the turning circle and a little before it
    const hold=Math.ceil((NRD_RT+6)/NRD_STEP);for(let i=0;i<hold;i++){y[i]=y[hold];y[n-1-i]=y[n-1-hold];}
    E.y=y;
    E.t0=Math.sqrt(NRD_RT*NRD_RT-C.hw*C.hw);E.t1=E.len-E.t0;  // (the asphalt strips stop where they meet the turning circles)
    for(const [k,dir] of [[0,1],[n-1,-1]]){const [x,z]=P[k],N={x,z,y:y[k],E,k,dir,C};NRD.ends.push(N);(E.ends||(E.ends=[])).push(N);}
    // retaining walls: where the cutting at the verge's edge (each side) would be deeper than NRD_WALL, for at least 16 m
    const f=C.hw+C.sh+C.fl;E.wl=[0,1].map(si=>{const sg=si?1:-1,w=new Uint8Array(n);
      for(let i=0;i<n;i++){const [x,z]=P[i],[nx,nz]=E.nrm[i];w[i]=nwH(x+nx*sg*(f+NRD_WT+1),z+nz*sg*(f+NRD_WT+1))-y[i]>(NRD.wallH||NRD_WALL)&&i>hold&&i<n-1-hold?1:0;}
      const o=w.slice();for(let i=0;i<n;i++)if(o[i])for(let j=Math.max(hold+1,i-3);j<=Math.min(n-2-hold,i+3);j++)w[j]=1;  // (a little longer each end)
      for(let i=0;i<n;){if(!w[i]){i++;continue;}let j=i;while(j<n&&w[j])j++;if(j-i<8)w.fill(0,i,j);i=j;}
      return w;});
    // (each wall's top: the natural ground just behind it, a little over it)
    E.wt=[0,1].map(si=>{const sg=si?1:-1,t=new Float32Array(n);for(let i=0;i<n;i++)if(E.wl[si][i]){const [x,z]=P[i],[nx,nz]=E.nrm[i],o=sg*(f+NRD_WT+0.5);t[i]=Math.max(y[i]+1,nwH(x+nx*o,z+nz*o))+0.25;}return t;});
    // how far the levelling reaches from its middle (for the grid): the verge, and the bank back to the ground out to 40 m
    E.reach=new Float32Array(n);
    for(let i=0;i<n;i++){const [x,z]=P[i],[nx,nz]=E.nrm[i];let dh=Math.abs(g[i]-y[i]);
      for(const o of [f+3,f+12,f+25,f+40])for(const sg of [-1,1])dh=Math.max(dh,Math.abs(nwH(x+nx*sg*o,z+nz*sg*o)-y[i]));
      E.reach[i]=f+NRD_WT+Math.min(70,dh*Math.max(NRD_CUT,NRD_FILL))+4;}
    NRD.roads.push(E);}
  // the grid: each 32 m cell lists the pieces whose levelling can reach it, and the ends whose turning circle can
  const add=(gx,gz,v)=>{const k=nrdKey(gx,gz);let L=NRD.grid.get(k);if(!L)NRD.grid.set(k,L=[]);L.push(v);};
  for(const E of NRD.roads)for(let i=0;i+1<E.n;i++){const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],R=Math.max(E.reach[i],E.reach[i+1]);
    for(let gx=Math.floor((Math.min(ax,bx)-R)/NRD_CELL);gx<=Math.floor((Math.max(ax,bx)+R)/NRD_CELL);gx++)for(let gz=Math.floor((Math.min(az,bz)-R)/NRD_CELL);gz<=Math.floor((Math.max(az,bz)+R)/NRD_CELL);gz++)add(gx,gz,[E,i]);
    const mx=(ax+bx)/2,mz=(az+bz)/2,key=wrapCX(Math.floor(mx/CH))+','+wrapCZ(Math.floor(mz/CH));let T=NRD.tiles.get(key);if(!T)NRD.tiles.set(key,T=[]);
    const last=T[T.length-1];if(last&&last.E===E&&last.i1===i-1)last.i1=i;else T.push({E,i0:i,i1:i});}
  for(const N of NRD.ends){const R=NRD_RT+N.E.reach[N.k];for(let gx=Math.floor((N.x-R)/NRD_CELL);gx<=Math.floor((N.x+R)/NRD_CELL);gx++)for(let gz=Math.floor((N.z-R)/NRD_CELL);gz<=Math.floor((N.z+R)/NRD_CELL);gz++)add(gx,gz,N);}
  NRD.ready=true;NRD.ms=performance.now()-t0;}

// a grid cell's key (a number: much quicker to look up than a string; nwH asks for every point of ground)
const nrdKey=(gx,gz)=>(gx+8192)*16384+gz+8192;
// the nearest road to (x, z): {d: metres from its middle line (in a turning circle: as if from the middle of a road whose edge is the circle's), y: its height there, E, i, t,
// sg: which side (+1 its right), C: its class}; null if none reaches
function nrdNear(x,z){const L=NRD.grid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)));if(!L)return null;let best=null,bd=1e9;
  for(const v of L){if(Array.isArray(v)){const [E,i]=v,[ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),px=ax+dx*t-x,pz=az+dz*t-z,d=Math.hypot(px,pz);
      if(d<bd){bd=d;best={d,y:E.y[i]+(E.y[i+1]-E.y[i])*t,E,i,t,sg:-px*dz+pz*dx<0?1:-1,C:E.C};}}
    else{const d=Math.max(0,Math.hypot(x-v.x,z-v.z)-NRD_RT+v.C.hw);if(d<bd){bd=d;best={d,y:v.y,E:v.E,i:v.k,t:0,sg:1,C:v.C,N:v};}}}
  return best;}
// the ground levelled to the roads (nwH, js/nwland.js): h is the natural ground at (x, z)
function nrdLevel(x,z,h){if(!NRD.ready)return h;const r=nrdNear(x,z);if(!r)return h;const C=r.C,f=C.hw+C.sh+C.fl;if(r.d<=f)return r.y;
  const dh=h-r.y;
  if(!r.N&&dh>0&&r.E.wl[r.sg>0?1:0][r.i+(r.t>0.5?1:0)]){return r.d<=f+NRD_WT?r.y:h;}  // (a retaining wall: level under it, the hill behind it)
  const w=Math.max(3,Math.abs(dh)*(dh>0?NRD_CUT:NRD_FILL)),t=(r.d-f)/w;if(t>=1)return h;return r.y+dh*t*t*(3-2*t);}
// the asphalt's (or the shoulder's) height at (x, z), or null off the road
function nrdSurf(x,z){if(!NRD.ready)return null;const r=nrdNear(x,z);if(!r)return null;return r.d<r.C.hw+r.C.sh?r.y+NRD_Y:null;}
// the top of a retaining wall at (x, z) (you can stand on it, coming from the hill behind), or null
function nrdWallTop(x,z){if(!NRD.ready)return null;const r=nrdNear(x,z);if(!r||r.N)return null;const C=r.C,f=C.hw+C.sh+C.fl,si=r.sg>0?1:0;
  if(r.d<=f||r.d>f+NRD_WT+NRD_SK||!r.E.wl[si][r.i]||!r.E.wl[si][r.i+1])return null;const t=r.E.wt[si][r.i]+(r.E.wt[si][r.i+1]-r.E.wt[si][r.i])*r.t-0.06;
  return r.d<=f+NRD_WT?t:t-0.24*(r.d-f-NRD_WT)/NRD_SK;}  // (on the grassed slope behind it too)
// is (x, z) m metres or more beyond a road's shoulder? (trees, plants, grass, hedges)
function nrdClear(x,z,m){if(!NRD.ready)return true;const r=nrdNear(x,z);return !r||r.d>r.C.hw+r.C.sh+m;}
// the far view's ground colour c ([r, g, b] 0..1) tinted by a road through it, softly (its cells are 20 m and more)
function nrdTint(x,z,c){if(!NRD.ready)return c;const r=nrdNear(x,z);if(!r)return c;const k=0.8*(1-smooth(r.C.hw,r.C.hw+12,r.d));if(k<=0)return c;
  const a=[0.31,0.32,0.34];return c.map((v,i)=>v+(a[i]-v)*k);}

// a tile's stretches of road (from nwChunk): P the props builder, boxes its solid boxes (world)
function nrdDraw(P,boxes,cx,cz){if(!NRD.ready)return;const key=wrapCX(cx)+','+wrapCZ(cz),L=NRD.tiles.get(key),X=(cx+0.5)*CH,Z=(cz+0.5)*CH,wx=(wrapCX(cx)-cx)*CH,wz=(wrapCZ(cz)-cz)*CH;
  const v=(x,y,z)=>[x-wx-X,y,z-wz-Z];
  // (a face up, its corners turned anticlockwise seen from above; m: each corner's mark across the road for the surface detail)
  const fq=(q,col,m)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],n=q[(i+1)%4];a+=p[0]*n[2]-n[0]*p[2];}if(col===NRD_LINE)P.uvy=SD_PAINT;P.quad(a>0?q.reverse():q,[0,1,0],col);P.uvy=undefined;
    if(m){const u=P.uv,n=u.length;if(a>0)m.reverse();for(let i=0;i<4;i++)u[n-7+i*2]=m[i];}};
  // (a face wound to face n)
  const wq=(q,n,col)=>{const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)q=[q[0],q[3],q[2],q[1]];P.quad(q,n,col);};
  for(const S of L||[]){const E=S.E,C=E.C,hw=C.hw,sh=C.hw+C.sh,f=C.hw+C.sh+C.fl;
    const at=(i,o,dy)=>v(E.pts[i][0]+E.nrm[i][0]*o,E.y[i]+dy,E.pts[i][1]+E.nrm[i][1]*o);
    const strip=(i,o0,o1,dy,col,m0,m1)=>fq([at(i,o0,dy),at(i,o1,dy),at(i+1,o1,dy),at(i+1,o0,dy)],col,m0!==undefined&&[m0,m1,m1,m0]);
    for(let i=S.i0;i<=S.i1;i++){const s=E.s[i];if(s+NRD_STEP<=E.t0||s>=E.t1)continue;
      strip(i,hw,-hw,NRD_Y,NRD_ASPH,SD_ROAD[1],SD_ROAD[0]);
      for(const sg of [-1,1]){strip(i,sg*sh,sg*hw,NRD_Y-0.004,NRD_GRAVEL);
        const n=[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg];wq([at(i,sg*sh,NRD_Y-0.004),at(i+1,sg*sh,NRD_Y-0.004),at(i+1,sg*sh,-0.25),at(i,sg*sh,-0.25)],n,NRD_GRAVEL);}  // (the shoulder's edge, down into the verge)
      // lines: a solid edge line each side, a dashed line down the middle (3 m in 12)
      if(s>E.t0+2&&s<E.t1-2){strip(i,hw-0.2,hw-0.35,NRD_Y+0.012,NRD_LINE);strip(i,-hw+0.35,-hw+0.2,NRD_Y+0.012,NRD_LINE);
        if(s%12<3)strip(i,0.07,-0.07,NRD_Y+0.012,NRD_LINE);}
      // retaining walls: coursed stone at the verge's edge, its top the ground behind it, capped; solid
      for(const si of [0,1]){const W=E.wl[si];if(!W[i]||!W[i+1])continue;const sg=si?1:-1,o=sg*f,ob=sg*(f+NRD_WT);
        const ta=E.wt[si][i],tb=E.wt[si][i+1],oc=sg*(f+0.6),gc=nwGroundCol(E.pts[i][0]+E.nrm[i][0]*ob,E.pts[i][1]+E.nrm[i][1]*ob,ta,99,1),grass=new THREE.Color(...gc).getHex();
        const p=(k,oo,y)=>v(E.pts[k][0]+E.nrm[k][0]*oo,y,E.pts[k][1]+E.nrm[k][1]*oo),nin=[-E.nrm[i][0]*sg,0,-E.nrm[i][1]*sg],nout=[-nin[0],0,-nin[2]];
        wq([p(i,o,E.y[i]-0.3),p(i+1,o,E.y[i+1]-0.3),p(i+1,o,tb),p(i,o,ta)],nin,NRD_STONE);  // (its face, toward the road)
        wq([p(i,o,ta),p(i+1,o,tb),p(i+1,oc,tb),p(i,oc,ta)],[0,1,0],NRD_CAP);  // (its coping)
        wq([p(i,oc,ta-0.06),p(i+1,oc,tb-0.06),p(i+1,ob,tb-0.06),p(i,ob,ta-0.06)],[0,1,0],grass);wq([p(i,oc,ta),p(i+1,oc,tb),p(i+1,oc,tb-0.06),p(i,oc,ta-0.06)],nout,NRD_CAP);  // (behind it, the hill's grass over its top)
        {const os=sg*(f+NRD_WT+NRD_SK);wq([p(i,ob,ta-0.06),p(i+1,ob,tb-0.06),p(i+1,os,tb-0.3),p(i,os,ta-0.3)],[0,1,0],grass);}  // (behind it, grass sloping onto the hill: the ground's 5 m grid dips there between the level under the wall and the hill)
        if(i%2===0){const j=Math.min(i+2,E.n-1),[ax,az]=E.pts[i],[bx,bz]=E.pts[j],[nx,nz]=E.nrm[i],dx=bx-ax,dz=bz-az,o2=sg*(f+NRD_WT/2);  // (solid: a turned box every 4 m)
          boxes.push(oBoxMake((ax+bx)/2+nx*o2,(az+bz)/2+nz*o2,Math.atan2(-dz,dx),Math.hypot(dx,dz)/2+0.1,NRD_WT/2,Math.max(ta,tb),Math.min(E.y[i],E.y[j])-1));}}}}
  // the ends: a turning circle, and a barrier across the way on (the road isn't built beyond yet)
  for(const N of NRD.ends){if(wrapCX(Math.floor(N.x/CH))+','+wrapCZ(Math.floor(N.z/CH))!==key)continue;const y=N.y+NRD_Y-0.006,seg=36;
    for(let a=0;a<seg;a++){const t0=a/seg*Math.PI*2,t1=(a+1)/seg*Math.PI*2,R=NRD_RT,r1=NRD_RT-0.35,r2=NRD_RT-0.5;
      fq([v(N.x,y,N.z),v(N.x+Math.cos(t0)*R,y,N.z+Math.sin(t0)*R),v(N.x+Math.cos(t1)*R,y,N.z+Math.sin(t1)*R),v(N.x+Math.cos(t1)*R,y,N.z+Math.sin(t1)*R)],NRD_ASPH);
      fq([v(N.x+Math.cos(t0)*r2,y+0.016,N.z+Math.sin(t0)*r2),v(N.x+Math.cos(t0)*r1,y+0.016,N.z+Math.sin(t0)*r1),v(N.x+Math.cos(t1)*r1,y+0.016,N.z+Math.sin(t1)*r1),v(N.x+Math.cos(t1)*r2,y+0.016,N.z+Math.sin(t1)*r2)],NRD_LINE);}
    // the barrier: red and white boards on posts across the far side of the circle
    const E=N.E,k=N.k,j=clamp(k+N.dir*4,0,E.n-1),dx=(E.pts[k][0]-E.pts[j][0]),dz=(E.pts[k][1]-E.pts[j][1]),l=Math.hypot(dx,dz)||1,fx=dx/l,fz=dz/l,rx=-fz,rz=fx;
    const bx=N.x+fx*(NRD_RT+1.2),bz=N.z+fz*(NRD_RT+1.2);
    for(let q=-4;q<=4;q++){const [lx,,lz]=v(bx+rx*q*1.1,0,bz+rz*q*1.1);if(q%2===0)P.cyl(lx,N.y,lz,0.07,1.05,0x5a5650,6);
      if(q<4)for(const sd of [-1,1]){const p=(a,y)=>v(bx+rx*a+fx*sd*0.05,N.y+y,bz+rz*a+fz*sd*0.05);wq([p(q*1.1,0.62),p(q*1.1+1.1,0.62),p(q*1.1+1.1,0.95),p(q*1.1,0.95)],[fx*sd,0,fz*sd],(q+8)%2?0xd8342c:0xf2f0ea);}}
    boxes.push(oBoxMake(bx,bz,Math.atan2(-rz,rx),5,0.3,N.y+1.2,N.y-1));}}

// the maps: the built roads as lines (the minimap in world metres, the big map through bmX/bmZ)
function nrdOnMini(mg,F){if(!NRD.ready)return;mg.strokeStyle='#3a3d43';mg.lineCap='round';mg.lineJoin='round';const R=MINI_R+40;
  for(const E of NRD.roads){mg.lineWidth=E.C.hw*2+1;mg.beginPath();let on=false;
    for(let i=0;i<E.n;i+=3){const [x,z]=E.pts[i];if(Math.abs(x-F.x)>R||Math.abs(z-F.z)>R){on=false;continue;}on?mg.lineTo(x,z):mg.moveTo(x,z);on=true;}mg.stroke();}}
function nrdOnMap(g,ox,oz,s){if(!NRD.ready)return;const d=BM.dpr,st=Math.max(1,Math.round(3/(s*NRD_STEP)));g.lineCap='round';g.lineJoin='round';
  for(const [w,c] of [[2.6,'rgba(60,52,40,.8)'],[1.6,'#f4e7b8']])for(const E of NRD.roads){g.strokeStyle=c;g.lineWidth=Math.max(w*d,(E.C.hw*2+(w>2?2:0))*s);g.beginPath();
    for(let i=0;i<E.n;i+=st){const [x,z]=E.pts[i];i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));}const [x,z]=E.pts[E.n-1];g.lineTo(bmX(x+ox),bmZ(z+oz));g.stroke();}}

// how far the ground as the 5 m grid draws it comes up through the asphalt (m; negative: it stays under), sampled every
// metre along each road, five points across: the worst and where
function nrdGrass(E){const S=CH/16,C=new Map(),gh=(i,j)=>{const k=i+','+j;let h=C.get(k);if(h===undefined)C.set(k,h=nwH(i*S,j*S));return h;};
  let worst=-1e9,at=null;
  for(let i=0;i+1<E.n;i++)for(const t of [0,0.5])for(const o of [-0.98,-0.5,0,0.5,0.98]){const p=E.pts[i],q=E.pts[i+1],o2=o*(E.C.hw+E.C.sh-0.05);
    const x=p[0]+(q[0]-p[0])*t+E.nrm[i][0]*o2,z=p[1]+(q[1]-p[1])*t+E.nrm[i][1]*o2,ya=E.y[i]+(E.y[i+1]-E.y[i])*t+NRD_Y,u=x/S,w=z/S,a=Math.floor(u),b=Math.floor(w),fx=u-a,fz=w-b;
    const g=fz>fx?gh(a,b)+fz*(gh(a,b+1)-gh(a,b))+fx*(gh(a+1,b+1)-gh(a,b+1)):gh(a,b)+fx*(gh(a+1,b)-gh(a,b))+fz*(gh(a+1,b+1)-gh(a+1,b));
    if(g-ya>worst){worst=g-ya;at=[Math.round(x),Math.round(z)];}}
  return {worst:+worst.toFixed(3),at};}
// the console's check after changing the roads
function nrdCheck(grass=true){return NRD.roads.map(E=>{const P=E.pts;let mn=1e9,at=null,gr=0,sea=1e9,cut=0,fill=0,walls=0;
  for(let i=5;i+5<E.n;i++){const a=P[i-5],b=P[i],c=P[i+5],s=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
    const R=s<1e-6?1e9:Math.hypot(b[0]-a[0],b[1]-a[1])*Math.hypot(c[0]-b[0],c[1]-b[1])*Math.hypot(c[0]-a[0],c[1]-a[1])/(2*s);if(R<mn){mn=R;at=b.map(Math.round);}}
  for(let i=1;i<E.n;i++)gr=Math.max(gr,Math.abs(E.y[i]-E.y[i-1])/(E.s[i]-E.s[i-1]));
  for(let i=0;i<E.n;i++){const [x,z]=P[i];sea=Math.min(sea,nwDist(x,z));cut=Math.max(cut,E.g[i]-E.y[i]);fill=Math.max(fill,E.y[i]-E.g[i]);}
  for(const W of E.wl)for(let i=1;i<E.n;i++)if(W[i]&&!W[i-1])walls++;
  const r={road:E.name,length:Math.round(E.len),bend:Math.round(mn),at,bendOk:mn>=E.C.rmin,grade:+(gr*100).toFixed(1),gradeOk:gr<=E.C.grade+1e-6,sea:Math.round(sea),seaOk:sea>0,
    cut:+cut.toFixed(1),fill:+fill.toFixed(1),walls,setupMs:+NRD.ms.toFixed(1)};
  if(grass)r.grass=nrdGrass(E);return r;});}
export {NRD_AREA,NRD_CLS,NRD_STEP,NRD_Y,NRD_RT,NRD_CELL,NRD_SHORE,NRD_MINY,NRD_CUT,NRD_FILL,NRD_WALL,NRD_WT,NRD_SK,NRD_ASPH,
  NRD_LINE,NRD_GRAVEL,NRD_STONE,NRD_CAP,NRD,nrdKey,nrdWallTop,nrdLines,nrdBox,nrdSetup,nrdNear,nrdLevel,nrdSurf,nrdClear,nrdTint,nrdDraw,
  nrdOnMini,nrdOnMap,nrdGrass,nrdCheck};

/* ---------- the mountains: the Northern Range ---------- */
import * as THREE from 'three';
import {CH,OPT,clamp,pick} from './util.js';
import {REFL_LAYER,scene} from './renderer.js';
import {tree} from './world.js';
import {laneCurve,upQuad} from './lanes.js';
import {HW_LINKS,HW_TOP,hwKey,mkLink} from './highway.js';
import {RIVERS} from './river.js';
import {ML,mlLinkBuilt} from './mainline.js';
import {ML_TB,ML_TRK} from './mltrack.js';
import {lineNormals,oBox} from './railkit.js';
import {AIR_X,AIR_Z,REG_BY_ID,RWY} from './airport.js';
import {TER_FAR,terColor,terDist,terFarMat,terFarUniforms,terH,terNormal,terVN} from './terrain.js';
import {PLN,ROUTES,RP,flightRoute,flyAlt,planePathAt,player,rwOf} from './index.js';  // (files loaded later: index.js runs every module in order)
// A high range across the north of Pocket Island, between Kingsford and Hartley: from the River Wend (west) to the
// Ashwater (east), past Hollins and Northwick. MTN_SPINE is its crest: points in blocks with the peaks' height there
// (m) and the range's half width (blocks); the height falls away from the crest (mtnProfile) and ridged noise breaks it
// into peaks and saddles. Two things keep it off what's built: like the hills (js/terrain.js), it only stands on free
// countryside and rises over the first few blocks from anything built (terDist); and it stays well under every flight
// path (MTN_CAP: worked out at boot from the routes the planes fly, the same as their timetables use: 80 m below a
// plane, rising 0.9 m a metre to the side: TER_CAP, js/terrain.js). setupRoads keeps the country roads out of it (mtnNoRoad). It's worked out
// once at boot on a 20 m grid (MTN_H, setupMountains) and terH takes the higher of it and the hills. Snow lies above
// the snow line (terColor), and the whole range is drawn from afar as one hazy mesh (mtnFar), so you see it from
// anywhere in the north.
const MTN_SPINE=[[-47,-112,260,5],[-41,-117,620,8],[-31,-121,540,7],[-19,-123.5,430,6],[-8,-125,330,5],[3,-124.5,240,4.5],
  [13,-123,380,5.5],[23,-123,420,5],[35,-122,470,6],[48,-120,540,7.5],[61,-115,500,7],[72,-112,430,6],[81,-117,330,4.5]];
const MTN_BOX=[-56*CH,-138*CH,94*CH,-98*CH],MTN_STEP=20;  // (x0, z0, x1, z1 in metres: where it can be)
let MTN_H=null,MTN_NX=0,MTN_NZ=0;
// the range's shape before the noise: how high the crest makes it here (0 away from it)
function mtnProfile(x,z){let best=0;
  for(let i=0;i+1<MTN_SPINE.length;i++){const [ax,az,ah,aw]=MTN_SPINE[i],[bx,bz,bh,bw]=MTN_SPINE[i+1];
    const Ax=ax*CH,Az=az*CH,dx=bx*CH-Ax,dz=bz*CH-Az,L2=dx*dx+dz*dz,t=clamp(((x-Ax)*dx+(z-Az)*dz)/L2,0,1);
    const d=Math.hypot(x-Ax-dx*t,z-Az-dz*t),w=(aw+(bw-aw)*t)*CH,u=d/w;if(u>=1.6)continue;
    const f=(1-u*u/2.56)**2,h=(ah+(bh-ah)*t)*f;if(h>best)best=h;}
  return best;}
const _ridge=(x,z)=>1-Math.abs(2*terVN(x,z)-1);
function mtnNoise(x,z){return 0.3+0.5*_ridge(x/650+4.1,z/650-2.7)**1.5+0.3*_ridge(x/260-7.7,z/260+1.3)+0.08*terVN(x/90,z/90);}
// no country road through the range (setupRoads, at boot before the rest of this)
function mtnNoRoad(cx,cz){return mtnProfile((cx+0.5)*CH,(cz+0.5)*CH)>70;}
// the flight paths: every route both ways, as the planes fly them (flightRoute, flyAlt), with the approach down the
// glide path to the runway; returns [x, z, y] points every 60 m
function mtnFlights(){const out=[];
  for(const R of ROUTES)for(const to of [R.a,R.b]){const fr=R.a===to?R.b:R.a,A=REG_BY_ID[fr],q={pu:0,pv:0,rd:A?A.rw.d:[-1,0],dest:to,rt:R};
    if(A)[q.pu,q.pv]=RP(A,600,4430);else{q.pu=900;q.pv=-400;}
    const P=flightRoute(q);q.R=P;q.y0=0;P.yEnd=P.axEnd*PLN.glide;
    for(let s=0;s<=P.len;s+=60){const [u,v]=planePathAt(P,s);out.push([AIR_X+u,AIR_Z+v,flyAlt(q,s)]);}
    const rw=rwOf(to);for(let s=0;s<=P.axEnd;s+=60)out.push([AIR_X+rw.td[0]-rw.d[0]*s,AIR_Z+rw.td[1]-rw.d[1]*s,s*PLN.glide]);}
  // Pocket City's other traffic: in from the east down the glide path onto 27L, out west off 27R
  for(let s=0;s<=7000;s+=60){out.push([AIR_X+PLN.td+s,AIR_Z+RWY.v[1],s*PLN.glide]);out.push([AIR_X+800-s,AIR_Z+RWY.v[0],s*PLN.climb]);}
  return out;}
// at boot (after the terrain's distances): the height grid (terH keeps it under the flight paths)
function setupMountains(){const [X0,Z0,X1,Z1]=MTN_BOX,S=MTN_STEP,NX=MTN_NX=Math.round((X1-X0)/S)+1,NZ=MTN_NZ=Math.round((Z1-Z0)/S)+1;
  const H=MTN_H=new Float32Array(NX*NZ);
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=X0+i*S,z=Z0+j*S,p=mtnProfile(x,z);if(p<=0)continue;
    H[j*NX+i]=p*mtnNoise(x,z);}
  mtnTunnels();mprPlan();}
// the range's height at (x, z), before the hills: the grid, rising over the first 4 blocks from anything built
function mtnH(x,z){if(!MTN_H)return 0;const [X0,Z0]=MTN_BOX,gx=(x-X0)/MTN_STEP,gz=(z-Z0)/MTN_STEP,i=Math.floor(gx),j=Math.floor(gz);
  if(i<0||j<0||i+1>=MTN_NX||j+1>=MTN_NZ)return 0;const W=MTN_NX,H=MTN_H,a=H[j*W+i],b=H[j*W+i+1],c=H[(j+1)*W+i],d=H[(j+1)*W+i+1];
  if(a+b+c+d===0)return 0;const u=gx-i,v=gz-j,h=(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v;
  const e=clamp(terDist(x,z)/4,0,1);return h*e*e*(3-2*e);}
// from afar: the whole range as one mesh of 80 m cells, coloured like the near ground and hazy with distance (the
// hills' far-mesh material, js/terrain.js). It's far beyond the camera's reach, so the vertex shader pulls each point
// toward the camera along its line of sight (it stays where it is on the screen) into the last few hundred metres
// before the far plane; nearer than the hills' own far mesh reaches it isn't drawn at all
const mtnFarMat=terFarMat.clone();mtnFarMat.polygonOffsetFactor=3;mtnFarMat.polygonOffsetUnits=6;
const mtnFar=new THREE.Mesh(new THREE.BufferGeometry(),mtnFarMat);mtnFar.frustumCulled=false;mtnFar.layers.enable(REFL_LAYER);scene.add(mtnFar);
function buildMtnFar(){const [X0,Z0,X1,Z1]=MTN_BOX,S=80,NX=Math.round((X1-X0)/S)+1,NZ=Math.round((Z1-Z0)/S)+1,pos=[],nor=[],col=[],idx=[];
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=X0+i*S,z=Z0+j*S,h=terH(x,z),n=terNormal(x,z,30);pos.push(x,h-1.5,z);nor.push(...n);col.push(...terColor(x,z,h,n[1]));}
  for(let j=0;j+1<NZ;j++)for(let i=0;i+1<NX;i++){const a=j*NX+i,c=a+NX;
    if(pos[a*3+1]+pos[(a+1)*3+1]+pos[c*3+1]+pos[(c+1)*3+1]<2)continue;idx.push(a,c,c+1,a,c+1,a+1);}  // (nothing where it's flat)
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('col',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);mtnFar.geometry.dispose();mtnFar.geometry=g;}
// every frame: the same haze as the hills' far mesh, and not over the blocks that mesh covers
function updateMtnFar(){mtnFar.visible=OPT.skyline&&!player.inside&&!!MTN_H;if(mtnFar.visible)terFarUniforms(mtnFarMat,(TER_FAR-0.5)*CH);}

// the rivers' springs (js/river.js: a river's `spring`, in blocks, up the valley head above where it starts): a
// stream tumbles down the slope to the river, white where it's steep. Worked out at boot (setupSprings, after the
// mountains): pieces of ribbon kept by block (MTN_STREAMS), drawn by the block they're in (mtnStreamDraw, from
// makeChunk); mtnStreamDist keeps trees and rocks off it
const MTN_STREAMS=new Map(),MTN_STREAM_LINES=[];
function setupSprings(){
  for(const R of RIVERS){if(!R.spring)continue;const [sx,sz]=[R.spring[0]*CH,R.spring[1]*CH],[ex,ez]=R.C[0],L=Math.hypot(ex-sx,ez-sz),n=Math.ceil(L/2),line=[];
    // a little wander, so it isn't ruler-straight
    const px=-(ez-sz)/L,pz=(ex-sx)/L;
    for(let i=0;i<=n;i++){const t=i/n,w=Math.sin(t*Math.PI)*(9*Math.sin(t*7.3)+5*Math.sin(t*17.1)),x=sx+(ex-sx)*t+px*w,z=sz+(ez-sz)*t+pz*w;line.push([x,z,terH(x,z)+0.2,1.4+2.6*t]);}
    MTN_STREAM_LINES.push(line);
    for(let i=0;i<n;i++){const [x0,z0,y0,w0]=line[i],[x1,z1,y1,w1]=line[i+1],cx=Math.floor((x0+x1)/2/CH),cz=Math.floor((z0+z1)/2/CH),key=cx+','+cz;
      if(!MTN_STREAMS.has(key))MTN_STREAMS.set(key,[]);MTN_STREAMS.get(key).push([x0,z0,y0,w0,x1,z1,y1,w1,Math.abs(y1-y0)/2]);}}}
function mtnStreamDist(x,z){let d=1e9;for(const L of MTN_STREAM_LINES){if(Math.abs(L[0][0]-x)>600&&Math.abs(L[L.length-1][0]-x)>600)continue;
  for(let i=0;i<L.length;i+=2)d=Math.min(d,Math.hypot(L[i][0]-x,L[i][1]-z));}return d;}
function mtnStreamDraw(k,key){const S=MTN_STREAMS.get(key);if(!S)return;const {r}=k,P=k.T;
  for(const [x0,z0,y0,w0,x1,z1,y1,w1,sl] of S){const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz)||1,px=-dz/l,pz=dx/l,o=0.45;
    const foam=clamp((sl-0.12)/0.4,0,1),c=Math.round(0x5a+(0xe6-0x5a)*foam)*65536+Math.round(0x8c+(0xf0-0x8c)*foam)*256+Math.round(0xb4+(0xf6-0xb4)*foam);
    P.quad([[x0+px*w0-k.ox,y0+o,z0+pz*w0-k.oz],[x1+px*w1-k.ox,y1+o,z1+pz*w1-k.oz],[x1-px*w1-k.ox,y1+o,z1-pz*w1-k.oz],[x0-px*w0-k.ox,y0+o,z0-pz*w0-k.oz]],[0,1,0],c);
    if(foam>0.5&&r()<0.25){const t=r(),x=x0+dx*t-k.ox+px*(w0+0.4)*(r()<0.5?1:-1),z=z0+dz*t-k.oz+pz*(w0+0.4)*(r()<0.5?1:-1);P.box(x,y0+(y1-y0)*t-0.2,z,0.9,0.7,0.9,0x7d7a72);}}}

// the main lines through the range (every built line the crest comes near: MTN_RAIL). Their blocks don't count as
// built for the terrain (terFreeBlock), so the mountains stand over them; instead the ground is cut down to a flat
// strip MR_W either side of the line, with banks 1 : 1/MR_K (mtnRailCut, in terH), except in a tunnel: wherever the
// ground over the line would be more than MR_TUN high (mtnTunnels, at boot), from MR_IN past each portal. A tunnel
// is a lined tube with lights (mtnRailDraw), a stone headwall with an arch at each portal; inside it groundY keeps
// you on the bed (mtnInTunnel) and the camera under the roof
const MTN_RAIL=[],MTN_RAIL_BLK=new Map(),MR_W=14,MR_K=1.3,MR_REACH=90,MR_IN=8,MR_TUN=16,MR_TW=6.1,MR_TH=7.6;
let MR_OFF=false;
const mrKey=(cx,cz)=>(cx+2000)*10000+(cz+2000);
function mtnRailSetup(){
  for(const L of ML.links){if(!mlLinkBuilt(L))continue;let top=0;for(const [x,z] of L.C)top=Math.max(top,mtnProfile(x,z));if(top<100)continue;
    const M=L.tr[0].map((p,i)=>[(p[0]+L.tr[1][i][0])/2,(p[1]+L.tr[1][i][1])/2]),S=[0];for(let i=1;i<M.length;i++)S.push(S[i-1]+Math.hypot(M[i][0]-M[i-1][0],M[i][1]-M[i-1][1]));
    const tis=new Set();ML_TRK.forEach((t,ti)=>{if(t===L.tr[0]||t===L.tr[1]||Object.values(L.xo||{}).some(x=>x.includes(t)))tis.add(ti);});
    const R={L,M,S,N:lineNormals(M),tun:[],tis};MTN_RAIL.push(R);
    for(let i=0;i<M.length-1;i++){const [ax,az]=M[i],[bx,bz]=M[i+1],m=MR_REACH;
      for(let cx=Math.floor((Math.min(ax,bx)-m)/CH);cx<=Math.floor((Math.max(ax,bx)+m)/CH);cx++)for(let cz=Math.floor((Math.min(az,bz)-m)/CH);cz<=Math.floor((Math.max(az,bz)+m)/CH);cz++){
        const k=mrKey(cx,cz);if(!MTN_RAIL_BLK.has(k))MTN_RAIL_BLK.set(k,[]);MTN_RAIL_BLK.get(k).push([R,i]);}}}}
// is every bit of track in this block one of the lines through the range? (then the terrain may cover it)
const mtnRailOnly=key=>{const L=ML_TB.get(key);return !!L&&L.every(s=>MTN_RAIL.some(R=>R.tis.has(s[4])));};
// the nearest point of a line through the range: [R, distance, s along it]
function mtnRailNear(x,z){const E=MTN_RAIL_BLK.get(mrKey(Math.floor(x/CH),Math.floor(z/CH)));if(!E)return null;let best=null;
  for(const [R,i] of E){const [ax,az]=R.M[i],[bx,bz]=R.M[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1),d=Math.hypot(x-ax-dx*t,z-az-dz*t);
    if(!best||d<best[1])best=[R,d,R.S[i]+(R.S[i+1]-R.S[i])*t];}
  return best;}
const mrTun=(R,s,m=0)=>R.tun.some(([a,b])=>s>a+m&&s<b-m);
function mtnRailCut(x,z,h){if(MR_OFF)return h;const n=mtnRailNear(x,z);if(!n)return h;const [R,d,s]=n;if(mrTun(R,s,MR_IN))return h;return Math.min(h,Math.max(0,d-MR_W)*MR_K);}
// inside a tunnel's tube (x, z)?
function mtnInTunnel(x,z){if(!MTN_RAIL.length)return false;const n=mtnRailNear(x,z);return !!n&&n[1]<MR_TW&&mrTun(n[0],n[2]);}
// is (x, z) over a tunnel's tube near a portal? (the hills' ground leaves its triangles out there: the ground's
// slope up from the cutting to the hillside would show inside the arch)
function mtnTube(x,z){const n=mtnRailNear(x,z);if(!n||n[1]>MR_TW+0.5)return false;const [R,,s]=n;
  return R.tun.some(([a,b])=>(s>a-1&&s<a+MR_IN+9)||(s>b-MR_IN-9&&s<b+1));}
// at boot, after the mountains: where the ground over each line is high enough for a tunnel (gaps under 120 m are
// closed; tunnels under 120 m long are left as cuttings)
function mtnTunnels(){MR_OFF=true;
  for(const R of MTN_RAIL){const L=R.S[R.S.length-1],at=s=>{let i=0;while(i<R.S.length-2&&R.S[i+1]<s)i++;const t=(s-R.S[i])/(R.S[i+1]-R.S[i]||1);return [R.M[i][0]+(R.M[i+1][0]-R.M[i][0])*t,R.M[i][1]+(R.M[i+1][1]-R.M[i][1])*t,i];};
    let run=null;const T=[];for(let s=0;s<=L;s+=5){const [x,z]=at(s),hi=terH(x,z)>MR_TUN;if(hi&&!run)run=[s,s];if(hi)run[1]=s;if(!hi&&run){T.push(run);run=null;}}if(run)T.push(run);
    const M=[];for(const t of T){if(M.length&&t[0]-M[M.length-1][1]<120)M[M.length-1][1]=t[1];else M.push(t);}
    R.tun=M.filter(([a,b])=>b-a>=120);R.at=at;}
  MR_OFF=false;
  console.log('tunnels: '+MTN_RAIL.map(R=>R.L.a.name+' – '+R.L.b.name+': '+(R.tun.map(([a,b])=>Math.round(b-a)+' m').join(', ')||'none')).join('; '));}
// a block's share: the tube (walls, a vaulted roof, lights) along every bit of tunnel whose middle is in it, and the
// portals standing in it
function mtnRailDraw(k,cx,cz){if(!MTN_RAIL.length)return;const {P,G}=k,X0=cx*CH,Z0=cz*CH,mine=(x,z)=>x>=X0&&x<X0+CH&&z>=Z0&&z<Z0+CH;
  const WALL=0x4d4a45,ROOF=0x403d39,STONE=0xa49d8e,TRIM=0x7d776c;
  for(const R of MTN_RAIL)for(const [s0,s1] of R.tun){
    for(let i=0;i<R.M.length-1;i++){if(R.S[i+1]<s0||R.S[i]>s1)continue;const a=R.M[i],b=R.M[i+1];if(!mine((a[0]+b[0])/2,(a[1]+b[1])/2))continue;
      const na=R.N[i],nb=R.N[i+1],p=(q,n,o)=>[q[0]+n[0]*o-k.ox,q[1]+n[1]*o-k.oz];
      for(const sd of [-1,1]){const A=p(a,na,sd*MR_TW),B=p(b,nb,sd*MR_TW),C=p(a,na,sd*(MR_TW-1.6)),D=p(b,nb,sd*(MR_TW-1.6)),n=[-sd*(na[0]+nb[0])/2,0,-sd*(na[1]+nb[1])/2];
        const wall=sd<0?[[A[0],0,A[1]],[B[0],0,B[1]],[B[0],MR_TH-1.6,B[1]],[A[0],MR_TH-1.6,A[1]]]:[[B[0],0,B[1]],[A[0],0,A[1]],[A[0],MR_TH-1.6,A[1]],[B[0],MR_TH-1.6,B[1]]];
        P.quad(wall,n,WALL);
        const hn=[n[0]*0.7,0.7,n[2]*0.7],hq=sd<0?[[A[0],MR_TH-1.6,A[1]],[B[0],MR_TH-1.6,B[1]],[D[0],MR_TH,D[1]],[C[0],MR_TH,C[1]]]:[[B[0],MR_TH-1.6,B[1]],[A[0],MR_TH-1.6,A[1]],[C[0],MR_TH,C[1]],[D[0],MR_TH,D[1]]];
        P.quad(hq,[-hn[0],-hn[1],-hn[2]].map((v,j)=>j===1?0.7:v),ROOF);  // (the haunch: lit as if it faced up, like the roof)
        k.boxes.push([Math.min(A[0],B[0])+k.ox-0.3,Math.min(A[1],B[1])+k.oz-0.3,Math.max(A[0],B[0])+k.ox+0.3,Math.max(A[1],B[1])+k.oz+0.3,MR_TH,-1]);}
      {const C=p(a,na,-(MR_TW-1.6)),D=p(b,nb,-(MR_TW-1.6)),E=p(b,nb,MR_TW-1.6),F=p(a,na,MR_TW-1.6);P.quad([[C[0],MR_TH,C[1]],[D[0],MR_TH,D[1]],[E[0],MR_TH,E[1]],[F[0],MR_TH,F[1]]],[0,1,0],ROOF);}  // (facing down, lit as if it faced up)
      for(const sd of [-1,1]){const A=p(a,na,sd*MR_TW),B=p(b,nb,sd*MR_TW),C=p(a,na,sd*5.5),D=p(b,nb,sd*5.5),y=0.22;  // a walkway of dark ballast along each wall
        upQuad(P,A,B,D,C,y,0x57544e);}
      // near a portal the ground's left out over the tube (mtnTube), so its top shows: concrete
      if(R.S[i]<s0+MR_IN+10||R.S[i+1]>s1-MR_IN-10){const C=p(a,na,-MR_TW-0.3),D=p(b,nb,-MR_TW-0.3),E=p(b,nb,MR_TW+0.3),F=p(a,na,MR_TW+0.3),y=MR_TH+0.25;
        upQuad(P,C,D,E,F,y,0x8f8a80);}
      // a light on each wall every 20 m or so
      if(Math.floor(R.S[i]/20)!==Math.floor(R.S[i+1]/20))for(const sd of [-1,1]){const q=p(a,na,sd*(MR_TW-0.15));G.box(q[0],4.6,q[1],0.35,0.25,0.35,0xffe2b0);}}
    // the portals: a stone headwall across the cutting, its top level with the hillside just inside, an arched opening
    for(const [sp,dir] of [[s0,1],[s1,-1]]){const [x,z,i]=R.at(sp);if(!mine(x,z))continue;const dx=R.M[i+1][0]-R.M[i][0],dz=R.M[i+1][1]-R.M[i][1],dl=Math.hypot(dx,dz)||1,tx=dx/dl*dir,tz=dz/dl*dir;
      const OW=5.2,OH=7.2,Hp=OH+4.6,W=MR_W+(Hp-3)/MR_K,lx=x-k.ox,lz=z-k.oz,nx=-tz,nz=tx;
      // (in courses of stone, a little lighter and darker in turn)
      const piece=(u0,u1,v0,v1,col,th=0.8)=>{const u=(u0+u1)/2;for(let v=v0;v<v1-0.01;v+=1.1){const w=Math.min(v1,v+1.1);oBox(P,lx+nx*u,lz+nz*u,tx,tz,th,(u1-u0)/2,v,w,col===STONE&&Math.floor(v/1.1)%2?0x968f80:col);}};
      // (across the cutting, its top stepping down with the cutting's sides, 3 m above them, into the banks)
      piece(-OW,OW,OH,Hp,STONE);
      for(const sd of [-1,1])for(let u=OW;u<W;u+=2){const u1=Math.min(W,u+2),top=Math.min(Hp,Math.max(OH+2.5,(u1-MR_W)*MR_K+3));sd<0?piece(-u1,-u,0,top,STONE):piece(u,u1,0,top,STONE);}
      for(let a=0;a<4;a++){const w=0.3*(a+1)**1.4,v0=5.4+0.45*a;piece(-OW,-OW+w,v0,OH,STONE);piece(OW-w,OW,v0,OH,STONE);}
      piece(-OW-1,OW+1,Hp,Hp+0.5,TRIM,1);piece(-OW-0.6,-OW,0,OH+0.6,TRIM,0.95);piece(OW,OW+0.6,0,OH+0.6,TRIM,0.95);
      for(let u=-MR_W-2;u<MR_W+2;u+=1.5){if(Math.abs(u+0.75)<OW+0.4)continue;const px=x+nx*(u+0.75),pz=z+nz*(u+0.75);k.boxes.push([px-0.9,pz-0.9,px+0.9,pz+0.9,Hp,-1]);}}}}

// the pass road (Kingsford Pass): from Kingsford's north edge (MPR_A) north up the Serpentine's valley, in hairpin
// bends up its head, over the ridge, down hairpins into the Alder's valley and along the foot of the range into
// Hartley (MPR_B, from the west). Laid out at boot (mprPlan, after the tunnels): each climb follows the slope at a
// steady grade (mprClimb: across the slope, turning back in a half circle where it reaches the side of its strip),
// so it hugs the hillside; its height (MPR.y, the surface) is the ground along it, smoothed, at most MPR_G steep.
// terH cuts and fills the ground to it (mprCut: level MPR_W either side, banks 1 : 1/MPR_K). It's a link each way
// for traffic, like a highway's (one lane each way, cruising slower: L.cv), drawn by the blocks it crosses (mprDraw:
// tarmac, lines, guard rails where the ground falls away), on the minimap and the big map
const MPR={pts:[],y:[],S:[],N:[],blk:new Map(),name:'Kingsford Pass'},MPR_A=[7,-112],MPR_B=[25,-130],MPR_W=10,MPR_K=1.3,MPR_HW=4,MPR_G=0.1,MPR_RUN=30;
let MPR_OFF=false;
function mprClimb(x,z,sx,x0,x1,top,up,R=15,g=0.085,h=terH){const out=[[x,z]];let n=0,yr=h(x,z);
  // (yr: the road's own height, rising g a metre; each step steers so the ground under it keeps level with that:
  // after a hairpin, which climbs fast by itself, the next leg runs nearly level until the road catches up)
  while((yr<top||h(x,z)<top-6)&&n++<6000){const e=3,gx=(h(x+e,z)-h(x-e,z))/(2*e),gz=(h(x,z+e)-h(x,z-e))/(2*e),G0=Math.hypot(gx,gz),G=Math.max(G0,0.02),ux=G0>0.01?gx/G0:up[0],uz=G0>0.01?gz/G0:up[1];  // (on the flat: `up`)
    let tx=-uz,tz=ux;if(tx*sx<0){tx=-tx;tz=-tz;}yr+=g*3;
    // (but never back down onto the road already laid, beyond the hairpin just made: keep 2R - 3 m clear of it)
    let u=clamp((yr-h(x,z))/(3*G),-0.5,1);for(let j=0;j<out.length-30;j+=2)if(Math.hypot(out[j][0]-x,out[j][1]-z)<2*R-3){u=Math.max(u,0.5);break;}
    const c=Math.sqrt(1-u*u),vx=c*tx+u*ux,vz=c*tz+u*uz;
    x+=vx*3;z+=vz*3;out.push([x,z]);
    if((sx>0&&x>x1)||(sx<0&&x<x0)){  // a hairpin: half a circle round toward uphill, then back the other way
      let nx=-vz,nz=vx;if(nx*ux+nz*uz<0){nx=-nx;nz=-nz;}const cx=x+nx*R,cz=z+nz*R,a0=Math.atan2(z-cz,x-cx),sg=Math.sign((x-cx)*vz-(z-cz)*vx)||1;
      for(let k=1;k<=16;k++){const a=a0+sg*Math.PI*k/16;out.push([cx+Math.cos(a)*R,cz+Math.sin(a)*R]);}
      [x,z]=out[out.length-1];sx=-sx;yr+=g*Math.PI*R;}}
  return out;}
function mprPlan(){MPR_OFF=true;const top=182,A=[MPR_A[0]*CH,MPR_A[1]*CH],B=[MPR_B[0]*CH,MPR_B[1]*CH],raw=[];
  // each side worked out from the col at the head of the two valleys down (a climb on the ground upside down), so
  // both start there; the south side is then turned round to run up
  const col=[506,-9910],neg=(x,z)=>-terH(x,z),bot=-8;
  const up=mprClimb(512,-9850,1,548,715,bot,[0,1],15,0.085,neg).reverse(),dn=mprClimb(516,-9962,1,588,770,bot,[0,-1],15,0.085,neg);  // (each starting a little down its own face)
  for(let z=A[1];z>up[0][1]+60;z-=20)raw.push([A[0],z]);  // north up the valley
  raw.push([A[0],up[0][1]+30],...up,col,...dn);  // up the head of the Serpentine's valley, over the col, down into the Alder's
  // then north past the end of the hairpins and east along the foot into Hartley
  const e=dn[dn.length-1],zt=Math.min(...dn.map(p=>p[1]))-45,xr=Math.max(...dn.map(p=>p[0]))+40;
  for(let z=e[1]-20;z>zt;z-=20)raw.push([e[0],z]);raw.push([e[0]+25,zt-15],[xr,zt-20],[xr+80,(zt-20+B[1])/2]);for(let x=xr+160;x<=B[0];x+=20)raw.push([x,B[1]]);
  // smoothed (the climbs wobble a little as they steer), then evenly every 3 m
  const sm=raw.map((p,i)=>{if(i<3||i>raw.length-4)return p;let x=0,z=0;for(let j=i-3;j<=i+3;j++){x+=raw[j][0];z+=raw[j][1];}return [x/7,z/7];});
  const C=laneCurve(sm.filter((p,i)=>i===0||Math.hypot(p[0]-sm[i-1][0],p[1]-sm[i-1][1])>1.5)),pts=[C[0]];
  for(const c of C){const l=pts[pts.length-1];if(Math.hypot(c[0]-l[0],c[1]-l[1])>=3)pts.push(c);}
  pts[0]=A;pts.push(B);
  // its height: the ground along it, smoothed, no steeper than MPR_G either way
  let y=pts.map(([x,z])=>terH(x,z));for(let it=0;it<3;it++)y=y.map((v,i)=>{let a=0,n=0;for(let j=Math.max(0,i-6);j<=Math.min(y.length-1,i+6);j++){a+=y[j];n++;}return a/n;});
  const S=[0];for(let i=1;i<pts.length;i++)S.push(S[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  for(let i=1;i<y.length;i++)y[i]=Math.min(y[i],y[i-1]+MPR_G*(S[i]-S[i-1]));for(let i=y.length-2;i>=0;i--)y[i]=Math.min(y[i],y[i+1]+MPR_G*(S[i+1]-S[i]));
  y[0]=y[y.length-1]=0;MPR.pts=pts;MPR.S=S;MPR.y=y.map(v=>Math.max(0,v)+0.27);MPR.N=lineNormals(pts);
  for(let i=0;i<pts.length-1;i++){const [ax,az]=pts[i],[bx,bz]=pts[i+1],m=MR_REACH;
    for(let cx=Math.floor((Math.min(ax,bx)-m)/CH);cx<=Math.floor((Math.max(ax,bx)+m)/CH);cx++)for(let cz=Math.floor((Math.min(az,bz)-m)/CH);cz<=Math.floor((Math.max(az,bz)+m)/CH);cz++){
      const k=mrKey(cx,cz);if(!MPR.blk.has(k))MPR.blk.set(k,[]);MPR.blk.get(k).push(i);}}
  MPR_OFF=false;
  // the links for traffic, one each way (lane 1.8 m right of the middle; at Kingsford's edge north, at Hartley's east)
  const lift=a=>a.map(v=>v+0.08-HW_TOP),n=pts.length,F=mkLink(pts.slice(),lift(MPR.y),pts.map(()=>0),pts.map(()=>1.8),[1,0]),
    Bk=mkLink(pts.slice().reverse(),lift(MPR.y.slice().reverse()),pts.map(()=>0),pts.map(()=>1.8),[0,1]);
  F.A=MPR_A;F.B=MPR_B;Bk.A=MPR_B;Bk.B=MPR_A;F.cv=Bk.cv=1;F.pass=Bk.pass=true;HW_LINKS.set(hwKey(MPR_A,[0,-1]),F);HW_LINKS.set(hwKey(MPR_B,[-1,0]),Bk);
  console.log('Kingsford Pass: '+(S[n-1]/1000).toFixed(1)+' km, top '+Math.round(Math.max(...MPR.y))+' m');}
// the road's surface nearest (x, z): [distance, y], from the pieces near its block
function mprNear(x,z){const E=MPR.blk.get(mrKey(Math.floor(x/CH),Math.floor(z/CH)));if(!E)return null;let bd=1e9,by=0;
  for(const i of E){const [ax,az]=MPR.pts[i],[bx,bz]=MPR.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1),d=Math.hypot(x-ax-dx*t,z-az-dz*t);
    if(d<bd){bd=d;by=MPR.y[i]+(MPR.y[i+1]-MPR.y[i])*t;}}
  return [bd,by];}
// the ground cut and filled to the road: for each stretch of it nearby (MPR_RUN pieces at a time), the nearest point,
// farthest first, so the nearest has the last word
function mprCut(x,z,h){if(MPR_OFF||!MPR.blk.size)return h;const E=MPR.blk.get(mrKey(Math.floor(x/CH),Math.floor(z/CH)));if(!E)return h;
  const best=new Map();
  for(const i of E){const [ax,az]=MPR.pts[i],[bx,bz]=MPR.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1),d=Math.hypot(x-ax-dx*t,z-az-dz*t),r=(i/MPR_RUN)|0,b=best.get(r);
    if(!b||d<b[0])best.set(r,[d,MPR.y[i]+(MPR.y[i+1]-MPR.y[i])*t-0.2]);}
  for(const [d,y] of [...best.values()].sort((a,b)=>b[0]-a[0])){const m=Math.max(0,d-MPR_W)*MPR_K;h=clamp(h,y-m,y+m);}
  return Math.max(0,h);}
const mprDist=(x,z)=>{const n=mprNear(x,z);return n?n[0]:1e9;};
// a block's share of the road: every piece whose middle is in it
function mprDraw(k,cx,cz){if(!MPR.pts.length)return;const {P}=k,X0=cx*CH,Z0=cz*CH,M=MPR.pts,Y=MPR.y,N=MPR.N,n=M.length;
  const q4=(a,b,c,d,col)=>{const cr=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);P.quad(cr>0?[a,b,c,d]:[d,c,b,a],[0,1,0],col);};
  const at=(i,o,dy)=>[M[i][0]+N[i][0]*o-k.ox,Y[i]+dy,M[i][1]+N[i][1]*o-k.oz];
  const ramp=i=>Math.min(1,MPR.S[i]/3,(MPR.S[n-1]-MPR.S[i])/3);  // (down onto the street at each end)
  for(let i=0;i<n-1;i++){const mx=(M[i][0]+M[i+1][0])/2,mz=(M[i][1]+M[i+1][1])/2;if(mx<X0||mx>=X0+CH||mz<Z0||mz>=Z0+CH)continue;
    const r0=ramp(i),r1=ramp(i+1),dy0=0.08*r0-0.27*(1-r0),dy1=0.08*r1-0.27*(1-r1),A=(o,d0=dy0,d1=dy1)=>[at(i,o,d0),at(i+1,o,d1)];
    {const [a,b]=A(-MPR_HW),[c,d]=A(MPR_HW);q4(a,b,d,c,0x4a4d52);}  // the tarmac
    for(const s of [-1,1]){const [a,b]=A(s*(MPR_HW-0.35),dy0+0.01,dy1+0.01),[c,d]=A(s*(MPR_HW-0.2),dy0+0.01,dy1+0.01);q4(a,b,d,c,0xe8e8e0);  // edge lines
      const [e,f]=A(s*MPR_HW,dy0-0.05,dy1-0.05),[g,h]=A(s*(MPR_HW+1.4),dy0-0.15,dy1-0.15);q4(e,f,h,g,0x8f8778);}  // gravel verge
    if(Math.floor(MPR.S[i]/6)%2===0){const [a,b]=A(-0.08,dy0+0.01,dy1+0.01),[c,d]=A(0.08,dy0+0.01,dy1+0.01);q4(a,b,d,c,0xe0b83a);}  // the dashed centre line
    // guard rails where the ground falls away beside it: posts every 3 m, a steel rail, solid
    for(const s of [-1,1]){const ox=M[i][0]+N[i][0]*s*(MPR_HW+3),oz=M[i][1]+N[i][1]*s*(MPR_HW+3);if(terH(ox,oz)+0.2>Y[i]-1.2||r0<1)continue;
      const [a,b]=A(s*(MPR_HW+0.9),0,0);const y0=Math.min(a[1],b[1]);
      oBox(P,(a[0]+b[0])/2,(a[2]+b[2])/2,(b[0]-a[0])/(Math.hypot(b[0]-a[0],b[2]-a[2])||1),(b[2]-a[2])/(Math.hypot(b[0]-a[0],b[2]-a[2])||1),Math.hypot(b[0]-a[0],b[2]-a[2])/2+0.05,0.06,y0+0.5,y0+0.85,0xb9bec4);
      if(i%2===0)P.box(a[0],a[1]-0.3,a[2],0.14,1.05,0.14,0x8a8f96);
      k.boxes.push([Math.min(a[0],b[0])+k.ox-0.25,Math.min(a[2],b[2])+k.oz-0.25,Math.max(a[0],b[0])+k.ox+0.25,Math.max(a[2],b[2])+k.oz+0.25,y0+1,y0-1]);}}
  // the minimap
  let run=null;for(let i=0;i<n-1;i++){const mx=(M[i][0]+M[i+1][0])/2,mz=(M[i][1]+M[i+1][1])/2;if(mx<X0||mx>=X0+CH||mz<Z0||mz>=Z0+CH){run=null;continue;}
    if(!run){run=[M[i].slice()];k.lanes.push(run);}run.push(M[i+1].slice());}}

// does the pass road run through block (cx, cz)? (its flat country blocks are meadow, kept off it: mprMeadow)
function mprIn(cx,cz){const X0=cx*CH-12,Z0=cz*CH-12,X1=X0+CH+24,Z1=Z0+CH+24;return MPR.pts.some(([x,z])=>x>X0&&x<X1&&z>Z0&&z<Z1);}
function mprMeadow(k,x0,x1,z0,z1){const {P,r}=k;k.type='country';const ok=(x,z,m)=>mprDist(k.ox+x,k.oz+z)>MPR_HW+m;
  for(let i=0;i<12;i++){const x=x0+4+r()*(x1-x0-8),z=z0+4+r()*(z1-z0-8);if(ok(x,z,8))tree(k,x,z,0.9+r()*0.6);}
  for(let i=0;i<40;i++){const x=x0+2+r()*(x1-x0-4),z=z0+2+r()*(z1-z0-4);if(ok(x,z,3))P.box(x,0.2,z,0.3,0.1,0.3,pick([0xf4f1ea,0xe8b830,0xd96aa0,0xb07ad9],r));}}
export {MTN_SPINE,MTN_BOX,MTN_STEP,MTN_H,MTN_NX,MTN_NZ,mtnProfile,_ridge,mtnNoise,mtnNoRoad,mtnFlights,setupMountains,
  mtnH,mtnFarMat,mtnFar,buildMtnFar,updateMtnFar,MTN_STREAMS,MTN_STREAM_LINES,setupSprings,mtnStreamDist,mtnStreamDraw,
  MTN_RAIL,MTN_RAIL_BLK,MR_W,MR_K,MR_REACH,MR_IN,MR_TUN,MR_TW,MR_TH,MR_OFF,mrKey,mtnRailSetup,mtnRailOnly,mtnRailNear,
  mrTun,mtnRailCut,mtnInTunnel,mtnTube,mtnTunnels,mtnRailDraw,MPR,MPR_A,MPR_B,MPR_W,MPR_K,MPR_HW,MPR_G,MPR_RUN,MPR_OFF,
  mprClimb,mprPlan,mprNear,mprCut,mprDist,mprDraw,mprIn,mprMeadow};

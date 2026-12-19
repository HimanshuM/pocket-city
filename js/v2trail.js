/* ---------- world v2: the trail up Lone Peak ---------- */
import {ridgeBeds,peakStones,bankStones} from './trailstone.js';
import {nearFittings} from './distance.js';
import {terrainArt} from './groundcover.js';
import {CH,clamp,hash2,rng,shade,smooth} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {SEA_Y} from './coast.js';
import {oBoxMake} from './collision.js';
import {makeCar,placeCar} from './cars.js';
import {terVN} from './terrain.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {seat} from './seats.js';
import {MOUNT} from './v2mount.js';
import {V2_HOOK,v2Dist,v2Drawn,v2Fine,v2FineAdd,v2H,v2Hn,v2Open,v2Rock} from './v2.js';
import {FOREST_KEEP} from './v2forest.js';
import {RD_EDGES,RD_HW,RD_STEP} from './v2roads.js';
import {twFrame} from './v2town.js';
import {SIGNS,THINGS,drawSign,readSign} from './v2things.js';
// Step T4 of docs/new-world-build.md. A footpath from a small car park on the coast road behind the mountain (its
// north side, away from the town), up through the jungle (js/v2forest.js) round the east side in zig-zags, over a
// gully on a footbridge, up the east ridge on log steps, to the top of the ridge above the face, where there's a
// marker and the view over the town.
//  - the way is worked out once (trailPlan, a step of the boot, ~0.5 s): a search (trSearch) over a 5 m grid of the
//    ground as built (v2H) for the cheapest way from the car park to the top: each point and the way it was reached
//    is a state, so a turn costs (long legs, wide hairpins, not tiny zig-zags); a climb costs more the steeper it is
//    (up to 0.72 on the narrow ridge near the top, where there's no room to zig-zag: steps); never over ground too
//    steep to stand on, the sea, roads or anything built. Smoothed, sampled every TRL_STEP m (TRAIL.pts, .y, .nrm, .s).
//  - a shelf is cut along it (trailLevel in v2H, through V2_HOOK in js/v2.js: level across at TRAIL.yc, banked back
//    to the ground beyond, the bank steep enough to show as rock), and the tiles it crosses are drawn in 2.5 m cells
//    (v2FineAdd) so the shelf is level. Walking on it is walking on the ground: the rules for steep ground as anywhere.
//  - it's drawn exactly on the ground's triangles (trDrape: each piece clipped to the mesh's triangles), so the
//    ground never pokes through it.
//  - drawn by the tiles it crosses (trailDraw from v2Chunk): packed earth with darker edges, log steps where it's
//    steep, rope rails (solid) where the ground falls away beside it, benches at the viewpoints (seats), the
//    footbridge (trBridge: its deck walked through trailSurf), the car park (trPad: gravel, wheel stops, two cars),
//    a sign at its foot; at the top (trTop) a trig pillar, a cairn, a bench and a rope rail along the cliff's lip
//    (solid), and a sign.
//  - trees, bushes and grass keep off it, the benches' views and the top (trailClear in v2Open; FOREST_KEEP).
//  - hikers walk it by day (a run of js/v2tourists.js); the maps draw it (trailOnMap, trailOnMini).

const TRL_STEP=RD_STEP;  // (the same spacing as a road's points, so js/v2tourists.js walks it like a road's side)
const TRAIL_W=0.8,TRL_GRID=5,TRL_CELL=8;
const TRL_WALL=0x8c857a,TRL_EARTH=0x7a5d40,TRL_EDGE=0x5e4a33,TRL_LOG=0x5a3d24,TRL_ROPE=0xc9b48a,TRL_POST=0x6b4b2e,TRL_GRAVEL=0x9c968a,TRL_BAY=0xe8e4d8;
const TRAIL={yc:null,pts:null,y:null,nrm:null,s:null,len:0,grid:null,box:null,planning:false,pad:null,benches:[],rails:[],lip:[],bridge:null,top:null,tiles:null,ms:0,stats:null};

/* where it starts: on the coast road behind the mountain, the point of it nearest the shoulder */
function trailHead(){const M=MOUNT,SH=[M.x+M.sx*M.su,M.z+M.sz*M.su];let best=null;
  for(const E of RD_EDGES){if(E.bridge||E.tun||E.minor)continue;
    for(let i=1;i+1<E.pts.length;i++){const s=i*RD_STEP;if(s<E.t0+40||s>E.t1-40)continue;const [x,z]=E.pts[i],d=Math.hypot(x-SH[0],z-SH[1]);if(!best||d<best.d)best={E,i,d};}}
  const {E,i}=best,[x,z]=E.pts[i];let [nx,nz]=E.nrm[i];if(nx*(SH[0]-x)+nz*(SH[1]-z)<0){nx=-nx;nz=-nz;}
  const ax=-nz,az=nx,o=RD_HW+2.7;
  // the pad: u along the road (ax, az), v away from it (nx, nz); its middle o from the road's middle
  return {E,i,x:x+nx*o,z:z+nz*o,ax,az,nx,nz,y:E.y[i],U:12,V:2.6,sx:x+nx*(o+5.5),sz:z+nz*(o+5.5),SH};}

/* the search: A* over a TRL_GRID grid, 16 ways out of each point (so a way can run at a slant without a zig-zag) */
const TRL_NB=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1],[2,1],[1,2],[-1,2],[-2,1],[-2,-1],[-1,-2],[1,-2],[2,-1]];
// (the state is a point and the way it was reached: a turn costs TRL_TURN m per 45 degrees, and more than about 100
// degrees at once isn't allowed, so it makes long legs with wide hairpins rather than many tiny zig-zags)
const TRL_SEP=8,TRL_TURN=6,TRL_ANG=TRL_NB.map(([i,j])=>Math.atan2(j,i));
function trSearch(G,a,b){const {nx,nz,h,nc}=G,N=nx*nz,D=TRL_NB.length,S=N*D,cost=new Float32Array(S).fill(1e30),from=new Int32Array(S).fill(-1),done=new Uint8Array(S);
  // (a binary heap in typed arrays: keys and states)
  let HK=new Float64Array(1<<16),HV=new Int32Array(1<<16),hn=0;
  const push=(v,f)=>{if(hn===HK.length){const k=new Float64Array(hn*2),w=new Int32Array(hn*2);k.set(HK);w.set(HV);HK=k;HV=w;}let i=hn++;
      while(i>0){const p=(i-1)>>1;if(HK[p]<=f)break;HK[i]=HK[p];HV[i]=HV[p];i=p;}HK[i]=f;HV[i]=v;},
    pop=()=>{const v=HV[0],f=HK[--hn],w=HV[hn];let i=0;for(;;){let c=2*i+1;if(c>=hn)break;if(c+1<hn&&HK[c+1]<HK[c])c++;if(HK[c]>=f)break;HK[i]=HK[c];HV[i]=HV[c];i=c;}HK[i]=f;HV[i]=w;return v;};
  const bi=b%nx,bj=(b/nx)|0,hz=n=>Math.hypot(n%nx-bi,((n/nx)|0)-bj)*TRL_GRID;
  // the turn between two ways, 0..pi
  const turn=new Float32Array(D*D);for(let p=0;p<D;p++)for(let q=0;q<D;q++){let t=Math.abs(TRL_ANG[p]-TRL_ANG[q]);if(t>Math.PI)t=2*Math.PI-t;turn[p*D+q]=t;}
  for(let d=0;d<D;d++){cost[a*D+d]=0;push(a*D+d,hz(a));}
  let end=-1;
  while(hn>0){const st=pop();if(done[st])continue;done[st]=1;const n=(st/D)|0,dw=st%D;if(n===b){end=st;break;}const i=n%nx,j=(n/nx)|0;
    for(let d=0;d<D;d++){const [di,dj]=TRL_NB[d],p=i+di,q=j+dj;if(p<0||q<0||p>=nx||q>=nz)continue;const m=q*nx+p;if(nc[m]<=0)continue;
      const tn=n===a?0:turn[dw*D+d];if(tn>2.4)continue;const ms=m*D+d;if(done[ms])continue;
      // (a knight's move: the two points it passes between must be open too)
      if(Math.abs(di)+Math.abs(dj)===3){const ci=i+Math.sign(di)*(Math.abs(di)>1?1:0),cj=j+Math.sign(dj)*(Math.abs(dj)>1?1:0);if(nc[cj*nx+ci]<=0)continue;}
      const L=Math.hypot(di,dj)*TRL_GRID,g=Math.abs(h[m]-h[n])/L;if(g>0.72)continue;
      const c=cost[st]+L*0.5*(nc[n]+nc[m])*(1+60*Math.min(Math.max(0,g-0.12),0.24)**2+8*Math.max(0,g-0.36))+TRL_TURN*tn/(Math.PI/4);  // (steeper than 0.36 is steps: dearer, but less so than winding up a ridge with no room for it)
      if(c<cost[ms]){cost[ms]=c;from[ms]=st;push(ms,c+hz(m));}}}
  if(end<0){let bn=a,bd=1e9;for(let st=0;st<S;st++)if(done[st]){const d=hz((st/D)|0);if(d<bd){bd=d;bn=(st/D)|0;}}TRAIL.dbg={reached:Math.round(bd),h:h[bn]};return null;}
  const out=[];for(let st=end;st>=0;st=from[st])out.push((st/D)|0);return out.reverse();}

function trailPlan(){if(TRAIL.pts||TRAIL.planning)return TRAIL;TRAIL.planning=true;const t0=performance.now(),M=MOUNT;
  const hd=TRAIL.pad=TRL_HEAD,TOP=[M.px,M.pz],SH=hd.SH;
  // the grid over the mountain and the car park
  const x0=Math.floor((Math.min(M.x-M.RX,hd.sx)-30)/TRL_GRID)*TRL_GRID,x1=Math.ceil((Math.max(M.x+M.RX,hd.sx)+30)/TRL_GRID)*TRL_GRID,
    z0=Math.floor((Math.min(M.z-M.RX,hd.sz)-30)/TRL_GRID)*TRL_GRID,z1=Math.ceil((Math.max(M.z+M.RX,hd.sz)+30)/TRL_GRID)*TRL_GRID,
    nx=(x1-x0)/TRL_GRID+1,nz=(z1-z0)/TRL_GRID+1,h=new Float32Array(nx*nz),nc=new Float32Array(nx*nz);
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)h[j*nx+i]=v2H(x0+i*TRL_GRID,z0+j*TRL_GRID);
  // what a point costs to pass: 0 if it can't be passed (too steep to stand on, the sea, a road, anything built)
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const n=j*nx+i,x=x0+i*TRL_GRID,z=z0+j*TRL_GRID;
    const gx=(h[j*nx+Math.min(i+1,nx-1)]-h[j*nx+Math.max(i-1,0)])/(2*TRL_GRID),gz=(h[Math.min(j+1,nz-1)*nx+i]-h[Math.max(j-1,0)*nx+i])/(2*TRL_GRID),g=Math.hypot(gx,gz);
    const nearHead=Math.hypot(x-hd.sx,z-hd.sz)<14;
    if(g>1.15||v2Dist(x,z)<20||(!nearHead&&!v2Open(x,z,4,4,4,4,2))){nc[n]=0;continue;}
    const rk=v2Rock(1/Math.sqrt(1+g*g),x,z)[0];nc[n]=1+3*Math.max(0,g-0.55)+0.6*rk;}
  const G={nx,nz,h,nc,x0,z0},at=(x,z)=>clamp(Math.round((z-z0)/TRL_GRID),0,nz-1)*nx+clamp(Math.round((x-x0)/TRL_GRID),0,nx-1);
  const nearOpen=(x,z)=>{let best=-1,bd=1e9;for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const n=j*nx+i;if(nc[n]<=0)continue;const d=Math.hypot(x0+i*TRL_GRID-x,z0+j*TRL_GRID-z);if(d<bd){bd=d;best=n;}}return best;};
  const A=at(hd.sx,hd.sz),C=nearOpen(...TOP);nc[A]=Math.max(nc[A],1);
  // the search, then again where two legs of it would pass within TRL_SEP m of each other at different heights
  // (a hairpin crammed in: the shelf for one would undercut the other), those places made dearer, up to three times
  const legsClose=l=>{const P=[];for(let k=0;k+1<l.length;k++){const a=l[k],b=l[k+1],ax=x0+(a%nx)*TRL_GRID,az=z0+((a/nx)|0)*TRL_GRID,bx=x0+(b%nx)*TRL_GRID,bz=z0+((b/nx)|0)*TRL_GRID,L=Math.hypot(bx-ax,bz-az),m=Math.max(1,Math.round(L/2));
      for(let q=0;q<m;q++){const f=q/m;P.push([ax+(bx-ax)*f,az+(bz-az)*f,h[a]+(h[b]-h[a])*f,f<0.5?a:b]);}}
    const S=[0];for(let i=1;i<P.length;i++)S.push(S[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const out=new Set();
    for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){if(S[j]-S[i]<14)continue;if(Math.hypot(P[i][0]-P[j][0],P[i][1]-P[j][1])<TRL_SEP&&Math.abs(P[i][2]-P[j][2])>1.2){out.add(P[i][3]);out.add(P[j][3]);}}
    return [...out];};
  let l1=trSearch(G,A,C),bestN=l1?legsClose(l1).length:0,best=l1;
  for(let it=0;it<4&&l1&&bestN>0;it++){for(const n of legsClose(l1)){const ci=n%nx,cj=(n/nx)|0;for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const m=(cj+dj)*nx+ci+di;if(m>=0&&m<nx*nz&&nc[m]>0&&m!==A&&m!==C)nc[m]*=1.6;}}
    l1=trSearch(G,A,C);if(!l1)break;const k=legsClose(l1).length;if(k<bestN){bestN=k;best=l1;}}
  l1=best;TRAIL.close=bestN;
  if(!l1){console.warn('Lone Peak trail: no way found');TRAIL.pts=[];TRAIL.planning=false;return TRAIL;}
  let way=l1.map(n=>[x0+(n%nx)*TRL_GRID,z0+((n/nx)|0)*TRL_GRID]);{let bi=0,bd=1e9;way.forEach(([x,z],i)=>{const d=Math.hypot(x-TOP[0],z-TOP[1]);if(d<bd){bd=d;bi=i;}});way=way.slice(0,bi+1);if(bd<4)way.pop();}  // (it ends where it comes nearest the top, then straight to it)
  let raw=[[hd.x+hd.nx*3.1,hd.z+hd.nz*3.1],...way,TOP];
  // smoothed (twice cut round its corners), then a point every TRL_STEP m
  for(let it=0;it<3;it++){const o=[raw[0]];for(let i=0;i+1<raw.length;i++){const [ax,az]=raw[i],[bx,bz]=raw[i+1];if(i>0)o.push([ax*0.75+bx*0.25,az*0.75+bz*0.25]);if(i+2<raw.length)o.push([ax*0.25+bx*0.75,az*0.25+bz*0.75]);}o.push(raw[raw.length-1]);raw=o;}
  const pts=[raw[0]];let carry=0;
  for(let i=0;i+1<raw.length;i++){const [ax,az]=raw[i],[bx,bz]=raw[i+1],L=Math.hypot(bx-ax,bz-az);let s=TRL_STEP-carry;
    while(s<=L){pts.push([ax+(bx-ax)*s/L,az+(bz-az)*s/L]);s+=TRL_STEP;}carry=L-(s-TRL_STEP);}
  if(Math.hypot(pts[pts.length-1][0]-TOP[0],pts[pts.length-1][1]-TOP[1])>0.5)pts.push(TOP.slice());
  // the ground along it as it is (no shelf yet); a gully on the way: the deepest dip under a straight line 8 to 26 m
  // long, 2 m or more, gently enough up: a footbridge (straight, so the points over it go on its line)
  let hn=pts.map(([x,z])=>v2H(x,z)),br=null;
  for(let i=15;i+15<pts.length;i++)for(let L=4;L<=13;L++){const j=i+L;let dm=0;for(let k=i+1;k<j;k++)dm=Math.max(dm,hn[i]+(hn[j]-hn[i])*(k-i)/L-hn[k]);
    const st=Math.hypot(pts[j][0]-pts[i][0],pts[j][1]-pts[i][1]);
    if(dm>2&&st>L*TRL_STEP*0.9&&Math.abs(hn[j]-hn[i])/st<0.3&&(!br||dm-0.15*L>br.dm-0.15*(br.j-br.i)))br={i,j,dm};}
  if(br){const {i,j}=br;for(let k=i+1;k<j;k++){const f=(k-i)/(j-i);pts[k]=[pts[i][0]+(pts[j][0]-pts[i][0])*f,pts[i][1]+(pts[j][1]-pts[i][1])*f];hn[k]=v2H(...pts[k]);}}
  // the shelf's height along it: the ground as it was, evened out along the way (so the path cuts through bumps and
  // fills dips a little); from now on v2H levels the ground across it to this (trailLevel); over the gully, the
  // bridge's deck from one end to the other (the ground under it left as it is)
  let yc=hn.slice();for(let it=0;it<3;it++)yc=yc.map((v,i)=>{let a=0,n=0;for(let j=Math.max(0,i-2);j<=Math.min(yc.length-1,i+2);j++){a+=yc[j];n++;}return a/n;});
  if(br){const {i,j}=br,[ax,az]=pts[i],[bx,bz]=pts[j],L=Math.hypot(bx-ax,bz-az);for(let k=i+1;k<j;k++)yc[k]=yc[i]+(yc[j]-yc[i])*(k-i)/(j-i);
    TRAIL.bridge={i,j,ax,az,bx,bz,L,ux:(bx-ax)/L,uz:(bz-az)/L,ya:yc[i],yb:yc[j],dm:br.dm};}
  TRAIL.yc=yc;TRAIL.pts=pts;TRAIL.top={x:TOP[0],z:TOP[1],y:yc[yc.length-1]};trIndex();TRAIL.planning=false;
  // the tiles it crosses are drawn in 2.5 m cells, so the shelf across it is level (v2Fine)
  for(let i=0;i<pts.length;i+=10)v2FineAdd(pts[i][0],pts[i][1],8);
  // its height as drawn: on the ground's mesh, on the bridge its deck
  const y=pts.map(([x,z],i)=>{const d=trailSurf(x,z);return d!==null&&br&&i>br.i&&i<br.j?d:yc[i]+TRL_TH;}),
    nrm=pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [-(b[1]-a[1])/l,(b[0]-a[0])/l];});
  const s=[0];for(let i=1;i<pts.length;i++)s.push(s[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  Object.assign(TRAIL,{y,nrm,s,len:s[s.length-1]});TRAIL.top.y=yc[yc.length-1]+TRL_TH;
  trFeatures();TRAIL.ms=performance.now()-t0;return TRAIL;}

/* lookups: which segments are near a point (a TRL_CELL grid), the nearest one */
function trIndex(){const T=TRAIL,g=new Map(),add=(key,v)=>{let l=g.get(key);if(!l)g.set(key,l=[]);if(l[l.length-1]!==v)l.push(v);};
  let bx0=1e9,bz0=1e9,bx1=-1e9,bz1=-1e9;
  for(let i=0;i+1<T.pts.length;i++){const [ax,az]=T.pts[i],[bx,bz]=T.pts[i+1],m=8;
    bx0=Math.min(bx0,ax);bz0=Math.min(bz0,az);bx1=Math.max(bx1,ax);bz1=Math.max(bz1,az);
    for(let cx=Math.floor((Math.min(ax,bx)-m)/TRL_CELL);cx<=Math.floor((Math.max(ax,bx)+m)/TRL_CELL);cx++)for(let cz=Math.floor((Math.min(az,bz)-m)/TRL_CELL);cz<=Math.floor((Math.max(az,bz)+m)/TRL_CELL);cz++)add(cx+','+cz,i);}
  T.grid=g;T.box=[bx0-60,bz0-60,bx1+60,bz1+60];}
const _tn={d:1e9,i:0,f:0};
function trailNear(x,z){_tn.d=1e9;const T=TRAIL;if(!T.grid)return _tn;const l=T.grid.get(Math.floor(x/TRL_CELL)+','+Math.floor(z/TRL_CELL));if(!l)return _tn;
  for(const i of l){const [ax,az]=T.pts[i],[bx,bz]=T.pts[i+1],dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz||1,f=clamp(((x-ax)*dx+(z-az)*dz)/L2,0,1),d=Math.hypot(ax+dx*f-x,az+dz*f-z);
    if(d<_tn.d){_tn.d=d;_tn.i=i;_tn.f=f;}}
  return _tn;}
// the ground as built along the trail (in v2H): level across it at its own height (TRAIL.yc), banked back to the
// ground as it was beyond, the bank wider the further it has to go; and a little level spot round the top
// (the path is a tread of its own, TRL_TH over the shelf's height yc, flat across; the ground is level TRL_LV beyond
// its edge and banked back to the ground as it was beyond that; and within TRL_CL of the path's middle the ground is
// kept just under the tread beside it: the ground is drawn in 2.5 m cells, so a cell's corner that far off can still
// lift a triangle over the tread's edge. Only the nearest stretch's tread counts: on steep steps the stretches a few
// metres further down would dig a trench beside them. Legs of a hairpin are kept TRL_SEP apart by the planner)
const TRL_LV=1.0,TRL_CL=2.9,TRL_TH=0.08;
const trBr=i=>TRAIL.bridge&&i>=TRAIL.bridge.i&&i<TRAIL.bridge.j;
function trailLevel(x,z,h){const T=TRAIL;if(T.planning||!T.yc)return h;const b=T.box;if(x<b[0]||x>b[2]||z<b[1]||z>b[3])return h;
  const n=trailNear(x,z);if(n.d>TRAIL_W+TRL_LV+16)return h;if(trBr(n.i))return h;const yc=T.yc[n.i]+(T.yc[n.i+1]-T.yc[n.i])*n.f,B=3+Math.abs(h-yc)*0.8,k=smooth(TRAIL_W+TRL_LV,TRAIL_W+TRL_LV+B,n.d);
  let g=yc+(h-yc)*k;
  if(T.top){const d=Math.hypot(x-T.top.x,z-T.top.z);if(d<16){const yt=T.yc[T.yc.length-1];g=yt+(g-yt)*smooth(5,5+3+Math.abs(g-yt)*0.8,d);}}
  if(n.d<TRAIL_W+TRL_CL){if(g>yc-0.04)g=yc-0.04;  // (under the tread of the stretch it's beside, not those further up or down a straight slope)
    // (on the inside of a bend, also under the stretches either side whose span it's beside: their tread may be lower)
    const i0=n.i,ni=n.i;for(let i=Math.max(0,ni-3);i<=Math.min(T.pts.length-2,ni+3);i++){if(i===i0||trBr(i))continue;const [ax,az]=T.pts[i],[bx,bz]=T.pts[i+1],dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz||1,f=((x-ax)*dx+(z-az)*dz)/L2;
      if(f<=0.02||f>=0.98)continue;if(Math.hypot(ax+dx*f-x,az+dz*f-z)<TRAIL_W+TRL_CL){const y=T.yc[i]+(T.yc[i+1]-T.yc[i])*f-0.04;if(g>y)g=y;}}}
  return g;}
// the tread's height at (x, z) if it's on the path (not the bridge), else null: of every stretch whose tread is
// there (at a hairpin the two legs' may overlap), the highest no more than a step over feet at y, like floors (without
// y, the nearest stretch's)
function trTread(x,z,y){const T=TRAIL;if(!T.yc||T.planning)return null;const b=T.box;if(!b||x<b[0]||x>b[2]||z<b[1]||z>b[3])return null;
  if(y===undefined){const n=trailNear(x,z);if(n.d>TRAIL_W+0.1||trBr(n.i))return null;return T.yc[n.i]+(T.yc[n.i+1]-T.yc[n.i])*n.f+TRL_TH;}
  const l=T.grid.get(Math.floor(x/TRL_CELL)+','+Math.floor(z/TRL_CELL));if(!l)return null;let best=null;
  for(const i of l){if(trBr(i))continue;const [ax,az]=T.pts[i],[bx,bz]=T.pts[i+1],dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz||1,f=clamp(((x-ax)*dx+(z-az)*dz)/L2,0,1);
    if(Math.hypot(ax+dx*f-x,az+dz*f-z)>TRAIL_W+0.1)continue;const t=T.yc[i]+(T.yc[i+1]-T.yc[i])*f+TRL_TH;if(t<=y+0.6&&(best===null||t>best))best=t;}
  return best;}
// is (x, z) clear of the trail (m metres beyond its edge), its car park, its benches' views and the top?
function trailClear(x,z,m=2){const T=TRAIL;if(T.planning||!T.pts)return true;const b=T.box;if(!b||x<b[0]||x>b[2]||z<b[1]||z>b[3])return true;
  if(trailNear(x,z).d<TRAIL_W+m)return false;
  if(T.top&&Math.hypot(x-T.top.x,z-T.top.z)<14+m)return false;
  for(const V of T.benches){const dx=x-V.x,dz=z-V.z,d=Math.hypot(dx,dz);if(d<3||(d<38&&(dx*V.fx+dz*V.fz)>d*0.72))return false;}
  return true;}

// walking on the path's tread or the footbridge's deck (in v2Ground and v2Slope: js/v2.js): its height at (x, z),
// or null; not for someone below it (y, their feet: in the gully under the bridge)
function trailSurf(x,z,y){const t=trTread(x,z,y);if(t!==null)return t;
  const B=TRAIL.bridge;if(!B)return null;const dx=x-B.ax,dz=z-B.az,u=dx*B.ux+dz*B.uz,w=-dx*B.uz+dz*B.ux;
  if(u<-0.3||u>B.L+0.3||Math.abs(w)>0.85)return null;const d=B.ya+(B.yb-B.ya)*clamp(u/B.L,0,1)+0.12;return y===undefined||d<=y+0.6?d:null;}

/* what stands along it, worked out once the way is known */
function trFeatures(){const T=TRAIL,P=T.pts,n=P.length,W=TRAIL_W,inBr=i=>T.bridge&&i>=T.bridge.i-1&&i<=T.bridge.j+1;
  // benches where the view opens: the ground falling away well beside the path; at most three, 180 m apart
  const cand=[];for(let i=0;i<n;i++){if(T.s[i]<80||T.s[i]>T.len-60||inBr(i))continue;const [x,z]=P[i],[nx,nz]=T.nrm[i];
    for(const sd of [-1,1]){if(v2H(x+nx*sd*6,z+nz*sd*6)>T.y[i]-0.5)continue;const d25=T.y[i]-v2H(x+nx*sd*25,z+nz*sd*25);if(d25<5)continue;cand.push({i,sd,sc:d25+0.04*T.y[i]});}}
  cand.sort((a,b)=>b.sc-a.sc);
  for(const c of cand){if(T.benches.length>=3)break;if(T.benches.some(b=>Math.abs(T.s[b.i]-T.s[c.i])<180))continue;
    const [x,z]=P[c.i],[nx,nz]=T.nrm[c.i],o=W+0.95;T.benches.push({i:c.i,x:x+nx*c.sd*o,z:z+nz*c.sd*o,y:T.y[c.i],fx:nx*c.sd,fz:nz*c.sd});}
  // rope rails where the ground falls away steeply beside it (runs of 3 points or more)
  const drop=(i,sd)=>{const [x,z]=P[i],[nx,nz]=T.nrm[i];return T.y[i]-v2H(x+nx*sd*(W+2.2),z+nz*sd*(W+2.2));};
  for(const sd of [-1,1]){let run=null;const flush=()=>{if(run&&run.b-run.a>=3)T.rails.push({a:run.a,b:run.b,sd});run=null;};
    for(let i=1;i<n-1;i++){const ok=!inBr(i)&&T.s[i]>15&&T.s[i]<T.len-14&&drop(i,sd)>1.3&&!T.benches.some(b=>Math.abs(b.i-i)<2);
      if(ok){if(!run)run={a:i,b:i};run.b=i;}else flush();}flush();}
  // along the cliff's lip at the top: from the ridge out toward the face, the first place the ground drops away
  const M=MOUNT;for(let q=-1.4;q<=1.41;q+=0.07){const rx=M.x-M.fz*M.L*q,rz=M.z+M.fx*M.L*q;let lip=null;
    for(let r=2;r<45;r+=0.5){const x=rx+M.fx*r,z=rz+M.fz*r;if(v2H(x,z)-v2H(x+M.fx,z+M.fz)>0.9){lip=r;break;}}
    if(lip===null)continue;const r=Math.max(1,lip-1.2),x=rx+M.fx*r,z=rz+M.fz*r;
    if(T.top.y-v2H(x,z)>14||trailNear(x,z).d<TRAIL_W+0.8)continue;T.lip.push([x,z]);}
  // the signs: their height on the ground as it now is
  for(const t of THINGS)if(t.id==='trail'||t.id==='summit')t.y=v2Drawn(t.x,t.z);
  // which tile draws what (by its middle)
  const tk=(x,z)=>Math.floor(x/CH)+','+Math.floor(z/CH),tl=new Map(),at=k=>{let o=tl.get(k);if(!o)tl.set(k,o={segs:[],rails:[],benches:[],lip:[],bridge:false,pad:false,top:false});return o;};
  for(let i=0;i+1<n;i++){if(T.bridge&&i>=T.bridge.i&&i<T.bridge.j)continue;at(tk((P[i][0]+P[i+1][0])/2,(P[i][1]+P[i+1][1])/2)).segs.push(i);}
  for(const R of T.rails)for(let i=R.a;i<R.b;i+=2){const j=Math.min(i+2,R.b);at(tk(...P[i])).rails.push([i,j,R.sd]);}
  for(const B of T.benches)at(tk(B.x,B.z)).benches.push(B);
  for(let q=0;q+1<T.lip.length;q++)if(Math.hypot(T.lip[q+1][0]-T.lip[q][0],T.lip[q+1][1]-T.lip[q][1])<5)at(tk(...T.lip[q])).lip.push(q);
  if(T.bridge)at(tk((T.bridge.ax+T.bridge.bx)/2,(T.bridge.az+T.bridge.bz)/2)).bridge=true;
  at(tk(T.pad.x,T.pad.z)).pad=true;at(tk(T.top.x,T.top.z)).top=true;T.tiles=tl;}

/* drawing: a tile's share (from v2Chunk) */
// a flat convex shape (world x, z corners) laid exactly on the ground as its mesh draws it: cut into its pieces over
// each of the mesh's triangles (5 m or 2.5 m cells, the diagonal from a cell's low corner to its high one), each
// piece's corners on the ground (v2Drawn, flat within a triangle), lift metres up; faces up
const _tc=(poly,a,b)=>{const out=[],side=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],sp=side(p),sq=side(q);if(sp>=0)out.push(p);
    if((sp>=0)!==(sq>=0)){const t=sp/(sp-sq);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}}return out;};
function trDrape(P,poly,col,lift,X,Z,C){let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const [x,z] of poly){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}
  const cr=((col>>16)&255)/255,cg=((col>>8)&255)/255,cb=(col&255)/255;
  for(let tx=Math.floor(x0/CH);tx<=Math.floor(x1/CH);tx++)for(let tz=Math.floor(z0/CH);tz<=Math.floor(z1/CH);tz++){const s=v2Fine(tx,tz)?CH/32:CH/16;
    for(let i=Math.floor(Math.max(x0,tx*CH)/s);i*s<Math.min(x1,(tx+1)*CH);i++)for(let j=Math.floor(Math.max(z0,tz*CH)/s);j*s<Math.min(z1,(tz+1)*CH);j++){
      const a=[i*s,j*s],b=[i*s,(j+1)*s],c=[(i+1)*s,(j+1)*s],d=[(i+1)*s,j*s];
      for(const tri of [[a,c,b],[a,d,c]]){let q=poly;for(let e=0;e<3&&q.length;e++)q=_tc(q,tri[e],tri[(e+1)%3]);if(q.length<3)continue;
        // (the cell's own triangle decides; points on its edges are on the ground there whichever side)
        let ar=0;for(let e=0;e<q.length;e++){const p=q[e],n=q[(e+1)%q.length];ar+=p[0]*n[1]-n[0]*p[1];}if(Math.abs(ar)<1e-6)continue;if(ar>0)q=q.slice().reverse();
        const cx=(q[0][0]+q[1][0]+q[2][0])/3,cz=(q[0][1]+q[1][1]+q[2][1])/3,b0=P.p.length/3;
        for(const [x,z] of q){const y=v2Drawn(x+(cx-x)*1e-4,z+(cz-z)*1e-4,C)+lift;P.p.push(x-X,y,z-Z);P.n.push(0,1,0);P.c.push(cr,cg,cb);P.uv.push(0.02,0.48);}
        for(let e=1;e+1<q.length;e++)P.i.push(b0,b0+e,b0+e+1);}}}}

// Fit the two short timber approaches to the centreline the hiker actually
// walks. The original terrain grid stays intact for navigation and collision.
// Sample once per bridge, including a short lead-in at either end.
const bridgeFits=new WeakMap();
function trLanding(B){
  if(bridgeFits.has(B))return bridgeFits.get(B);
  const C=new Map(),deck=u=>B.ya+(B.yb-B.ya)*u/B.L+.12;
  const n=Math.ceil(B.L*8),step=B.L/n;
  const heights=[];
  for(let j=-10;j<=n+10;j++){
    const u=j*step,x=B.ax+B.ux*u,z=B.az+B.uz*u;
    heights.push(Math.max(v2Drawn(x,z,C)+.039,deck(u)));
  }
  const profile=heights.map((h,i)=>i<2||i>=heights.length-2?h:
    (heights[i-2]+2*heights[i-1]+3*h+2*heights[i+1]+heights[i+2])/9);
  const level=u=>{
    const t=clamp(u/step+10,1,profile.length-2),i=Math.floor(t);
    return profile[i]+(profile[i+1]-profile[i])*(t-i);
  };
  bridgeFits.set(B,level);
  return level;
}

function bankWeight(end,side){
  return smooth(-3.35,-.1,end)*smooth(3.6,2.9,end)*smooth(2.15,1.09,Math.abs(side));
}
function bankCut(end,above){
  return end<0?.15+Math.max(0,above)*smooth(-1,0,end):Math.max(0,above+.175);
}

// Only subdivide the terrain cells at the abutments. The outside vertices
// interpolate the original triangle, including across neighbouring tiles.
function trBankCell(T,a,c,x,z,s){
  const B=TRAIL.bridge;
  if(!B)return false;
  const dx=x+s/2-B.ax,dz=z+s/2-B.az;
  const u=dx*B.ux+dz*B.uz,e=-dx*B.uz+dz*B.ux;
  if(Math.abs(e)>2.2+s*.71||Math.min(Math.abs(u),Math.abs(u-B.L))>3.6+s*.71)return false;
  const floor=trLanding(B),N=8,start=T.p.length/3,weights=[];
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
    const f=i/N,g=j/N,along=u+s*((f-.5)*B.ux+(g-.5)*B.uz);
    const side=Math.abs(e+s*((g-.5)*B.ux-(f-.5)*B.uz));
    const end=Math.min(along,B.L-along);
    const mask=bankWeight(end,side);
    weights.push(mask);
    const mid=f>g?a+1:c,lo=1-Math.max(f,g),hi=Math.min(f,g);
    const blend=(v,d,k)=>lo*v[a*d+k]+Math.abs(f-g)*v[mid*d+k]+hi*v[(c+1)*d+k];
    const h=blend(T.p,3,1);
    const cut=mask*bankCut(end,h-floor(along));
    T.p.push(T.p[a*3]+f*s,h-cut,T.p[3*a+2]+g*s);
    for(let k=0;k<3;k++){
      T.n.push(blend(T.n,3,k));
      T.c.push(blend(T.c,3,k)*(1-mask*.36));
    }
    T.uv.push(Math.max(blend(T.uv,2,0),mask),blend(T.uv,2,1));
  }
  const height=k=>T.p[3*k+1];
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
    const k=start+j*(N+1)+i,l=k+N+1;
    if(i<N&&j<N)T.i.push(k,l,l+1,k,l+1,k+1);
    if(i&&j&&i<N&&j<N){
      const gx=height(k-1)-height(k+1),gz=height(k-N-1)-height(l);
      const ny=2*s/N,len=Math.hypot(gx,ny,gz);
      const w=weights[k-start];
      T.n[3*k]+=w*(gx/len-T.n[3*k]);
      T.n[3*k+1]+=w*(ny/len-T.n[3*k+1]);
      T.n[3*k+2]+=w*(gz/len-T.n[3*k+2]);
    }
  }
  return true;
}

// A strip with irregular shoulders. Heights follow the same maximum of ground
// and tread as v2Ground, including where the gully banks rise over the deck.
function trailSurface(P,X,Z,gy,segments){
  const T=TRAIL,B=T.bridge;
  function row(i,f){
    const a=T.pts[i],b=T.pts[i+1],m=T.nrm[i],n=T.nrm[i+1];
    const x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;
    const dx=m[0]+(n[0]-m[0])*f,dz=m[1]+(n[1]-m[1])*f;
    const l=Math.hypot(dx,dz),h=T.y[i]+(T.y[i+1]-T.y[i])*f;
    const dist=B?Math.min(Math.abs(i+f-B.i),Math.abs(i+f-B.j))*TRL_STEP:Infinity;
    const blend=smooth(1.15,0,dist);
    const landing=blend?trLanding(B)(i<B.i?-dist:B.L+dist):0;
    const r=rng(hash2(785,Math.round((i+f)*8)));
    const width=.33+terVN(x*1.04,z*1.04)*.21;
    const w=TRAIL_W;
    return [-w-width-r()*.14,-w,-.39,0,.39,w,w+width+r()*.14].map(e=>{
      const offset=clamp(e,-.83,.83);
      const u=x+dx/l*e*(1-blend)-(B?.uz||0)*offset*blend;
      const v=z+dz/l*e*(1-blend)+(B?.ux||0)*offset*blend,ground=gy(u,v);
      const margin=Math.abs(e)>w;
      const earth=margin?ground-.014:Math.max(h,ground+(dist<3?.064:.027));
      const y=earth+blend*((margin?Math.min(ground-.014,landing-.14):landing)-earth);
      return [u-X,y,v-Z,e];
    });
  }
  function join(a,b){
    // UV stores signed distance from the centre and a trail material tag.
    const start=P.p.length/3;
    for(const line of [a,b])for(const [x,y,z,e] of line){
      const k=P.p.length/3-start,j=k%a.length;
      const L=line[Math.max(0,j-1)],R=line[Math.min(a.length-1,j+1)];
      const u=R[0]-L[0],v=R[1]-L[1],w=R[2]-L[2];
      const dx=b[j][0]-a[j][0],dy=b[j][1]-a[j][1],dz=b[j][2]-a[j][2];
      let nx=v*dz-w*dy,ny=w*dx-u*dz,nz=u*dy-v*dx;
      const scale=(ny<0?-1:1)/(Math.hypot(nx,ny,nz)||1);
      P.p.push(x,y,z);P.n.push(nx*scale,ny*scale,nz*scale);
      const tone=1-.26*Math.abs(e)+.17*terVN(x+X,z+Z);
      P.c.push(.59*tone,.45*tone,.31*tone);P.uv.push(e,2);
    }
    for(let j=0;j<a.length-1;j++){
      const k=start+j,h=k+a.length;
      P.i.push(k,k+1,h+1,k,h+1,h);
    }
  }
  for(const i of segments){
    let a=row(i,0);
    if(!i){
      const D=T.pad;
      const apron=a.map(([x,y,z,e])=>{
        const u=D.x+D.nx*2.48+D.ax*e*1.23,v=D.z+D.nz*2.48+D.az*e*1.23;
        return [u-X,gy(u,v)+.045,v-Z,e];
      });
      join(apron,a);
    }
    const count=B&&Math.min(Math.abs(i-B.i),Math.abs(i-B.j))<=2?12:4;
    const rise=T.y[i+1]-T.y[i];
    const random=rng(hash2(i,824));
    for(let j=0;j<count;j++){
      const b=row(i,(j+1)/count);
      join(a,b);
      if(Math.abs(rise)>.4&&j%(count/2)===0&&(!B||i!==B.j)){
        const lo=rise>0?a:b;
        const [x,y,z]=lo[1],[u,h,v]=lo[5],rad=.055+random()*.02;
        // Partially buried timber water bars, cut ends and anchoring pegs.
        P.tube(x,y+.012,z,u,h+.012,v,rad,rad*.94,shade(TRL_LOG,1.06+random()*.29),8);
        const pegs=P.i.length;
        for(const q of [.075,.925]){
          const px=x+(u-x)*q,pz=z+(v-z)*q,py=y+(h-y)*q;
          P.cyl(px,py-.03,pz,.024,.125,0x967955,5);
        }
        nearFittings(P,pegs);
      }
      // Small stone groups sit partly buried in the sloping shoulder.
      const side=random()<.5?1:5;
      if(random()<.28){
        const stones=P.i.length;
        const t=random(),p=a[side],q=b[side],r=a[side===1?0:6];
        const size=.044+random()**2*.148;
        for(let k=0;k<2;k++){
          const f=random()*.58,s=size/(1+k*.7);
          const at=d=>p[d]+(q[d]-p[d])*t+(r[d]-p[d])*f;
          const x=at(0),z=at(2),y=Math.max(gy(x+X,z+Z),at(1));
          P.blob(x,y-s*.16,z,s,s*.56,s*(.67+random()*.43),shade(0x90816a,.68+.52*random()),
            {seg:5,rings:2,lump:.29,dark:.56});
        }
        nearFittings(P,stones);
      }
      a=b;
    }
  }
}

function trailDraw(k,cx,cz){const T=TRAIL;if(!T.tiles)return;const key=wrapCX(cx)+','+wrapCZ(cz),o=T.tiles.get(key);if(!o)return;
  const X=k.ox+(wrapCX(cx)-cx)*CH,Z=k.oz+(wrapCZ(cz)-cz)*CH,P=k.P,C=new Map(),gy=(x,z)=>v2Drawn(x,z,C),v=(x,y,z)=>[x-X,y,z-Z],W=TRAIL_W,Q=T.pts;
  const fq=(q,col)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],m=q[(i+1)%4];a+=p[0]*m[2]-m[0]*p[2];}P.quad(a>0?q.reverse():q,[0,1,0],col);};
  const post=(x,z,y,h)=>P.cyl(x-X,y-0.35,z-Z,0.06,h+0.35,TRL_POST,5);
  const rope=(ax,ay,az,bx,by,bz)=>{const mx=(ax+bx)/2,mz=(az+bz)/2,my=(ay+by)/2-0.07;P.tube(ax-X,ay,az-Z,mx-X,my,mz-Z,0.022,0.022,TRL_ROPE,4,{top:false});P.tube(mx-X,my,mz-Z,bx-X,by,bz-Z,0.022,0.022,TRL_ROPE,4,{top:false});};
  // a solid fence between two posts, top above the ground at a: so you can't walk through a rail
  const fence=(ax,az,bx,bz,yb,yt)=>{const dx=bx-ax,dz=bz-az,L=Math.hypot(dx,dz);if(L<0.2)return;k.boxes.push(oBoxMake((ax+bx)/2,(az+bz)/2,Math.atan2(-dz,dx),L/2,0.07,yt,yb));};
  // the path: a tread of packed earth, flat across at its own height, a metre a piece; down each side an edge of darker
  // earth to the ground (laid on its triangles: trDrape's v2Drawn), steeper where the ground falls away; where two
  // legs of a hairpin overlap, a piece is drawn only by the leg it's nearest; log steps where it's steep
  const two=(q,col)=>{const [a,b,c]=q,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;
    P.quad(q,[nx/l,ny/l,nz/l],col);P.quad(q.slice().reverse(),[-nx/l,-ny/l,-nz/l],col);};
  if(terrainArt){
    trailSurface(P,X,Z,gy,o.segs);
    ridgeBeds(k.T,X,Z,gy,o.segs);
  }
  else for(const i of o.segs){const [ax,az]=Q[i],[bx,bz]=Q[i+1],na=T.nrm[i],nb=T.nrm[i+1],O=[-W,-W/3,W/3,W],row=[],eg=[],yt=[];
    for(let t=0;t<=2;t++){const f=t/2,px=ax+(bx-ax)*f,pz=az+(bz-az)*f,nx=na[0]+(nb[0]-na[0])*f,nz=na[1]+(nb[1]-na[1])*f,l=Math.hypot(nx,nz)||1,y=T.yc[i]+(T.yc[i+1]-T.yc[i])*f+TRL_TH;
      yt.push(y);row.push(O.map(e=>[px+nx/l*e,y,pz+nz/l*e]));
      eg.push([-1,1].map(sd=>{const e=sd*(W+0.28),x=px+nx/l*e,z=pz+nz/l*e;return [x,Math.min(y-0.01,gy(x,z)+0.02),z];}));}
    for(let t=0;t<2;t++){const mx=(row[t][1][0]+row[t+1][2][0])/2,mz=(row[t][1][2]+row[t+1][2][2])/2,nn=trailNear(mx,mz);if(Math.abs(nn.i-i)>2&&nn.d<W)continue;  // (another leg's piece here)
      for(let c=0;c<3;c++){const sh=0.88+0.22*terVN((ax+t)*0.37+c,(az+t)*0.41),q=[row[t][c],row[t][c+1],row[t+1][c+1],row[t+1][c]].map(([x,y,z])=>[x-X,y,z-Z]);fq(q,shade(TRL_EARTH,sh));}
      // (an edge more than half a metre high is a drystone retaining wall: grey stone, each metre a little different)
      for(const [sd,c] of [[0,0],[1,3]]){const hgt=Math.max(row[t][c][1]-eg[t][sd][1],row[t+1][c][1]-eg[t+1][sd][1]),q=[row[t][c],row[t+1][c],eg[t+1][sd],eg[t][sd]].map(([x,y,z])=>[x-X,y,z-Z]);
        two(q,hgt>0.5?shade(TRL_WALL,0.86+0.24*terVN((ax+t)*1.3+sd*5,(az+t)*1.1)):TRL_EDGE);}
      if(Math.abs(yt[t+1]-yt[t])>0.2){const lo=yt[t+1]<yt[t]?t+1:t,A=row[lo][0],B=row[lo][3];P.tube(A[0]-X,A[1]+0.05,A[2]-Z,B[0]-X,B[1]+0.05,B[2]-Z,0.075,0.075,TRL_LOG,5);}}}
  // rope rails beside drops: a post every 4 m, two ropes, solid
  for(const [i,j,sd] of o.rails){const pa=[Q[i][0]+T.nrm[i][0]*sd*(W+0.35),Q[i][1]+T.nrm[i][1]*sd*(W+0.35)],pb=[Q[j][0]+T.nrm[j][0]*sd*(W+0.35),Q[j][1]+T.nrm[j][1]*sd*(W+0.35)],ya=gy(...pa),yb=gy(...pb);
    post(pa[0],pa[1],ya,1.05);post(pb[0],pb[1],yb,1.05);for(const hh of [0.5,0.95])rope(pa[0],ya+hh,pa[1],pb[0],yb+hh,pb[1]);fence(pa[0],pa[1],pb[0],pb[1],Math.min(ya,yb)-0.4,Math.max(ya,yb)+1.0);}
  // the rail along the cliff's lip at the top
  for(const q of o.lip){const [ax,az]=T.lip[q],[bx,bz]=T.lip[q+1],ya=gy(ax,az),yb=gy(bx,bz);post(ax,az,ya,1.05);if(q+2===T.lip.length||!o.lip.includes(q+1))post(bx,bz,yb,1.05);
    for(const hh of [0.5,0.95])rope(ax,ya+hh,az,bx,yb+hh,bz);fence(ax,az,bx,bz,Math.min(ya,yb)-0.4,Math.max(ya,yb)+1.0);}
  // benches at the viewpoints, facing out
  for(const B of o.benches){const g=gy(B.x,B.z),h=Math.atan2(-B.fx,-B.fz),y=B.y;
    twFrame([P],B.x-X,B.z-Z,h,()=>{for(const e of [-0.75,0.75])P.box(e,g-0.15,0,0.08,y+0.45-(g-0.15),0.42,0x4a3a2a);for(let j=0;j<3;j++)P.box(0,y+0.4,-0.14+j*0.14,1.7,0.05,0.12,0x8a6040);P.box(0,y+0.5,0.2,1.7,0.4,0.05,0x8a6040);});
    const tx=B.fz,tz=-B.fx;seat(k,B.x-tx*0.7,B.z-tz*0.7,B.x+tx*0.7,B.z+tz*0.7,y+0.45,B.fx,B.fz);}
  if(o.bridge)trBridge(k,X,Z,gy,post,rope,fence);
  if(o.pad)trPad(k,X,Z,gy,C);
  if(o.top)trTop(k,X,Z,gy);}
// the footbridge over the gully: a timber deck on two stringers, posts and rails both sides (solid), two trestles
function trBridge(k,X,Z,gy,post,rope,fence){const B=TRAIL.bridge,P=k.P,dy=(u)=>B.ya+(B.yb-B.ya)*u/B.L,h=Math.atan2(B.ux,B.uz);
  const deck=terrainArt?trLanding(B):u=>dy(u)+.12;
  twFrame([P],B.ax-X,B.az-Z,h,()=>{
    if(terrainArt){
      const random=rng(2578),count=Math.ceil(B.L/.265),step=B.L/count;
      for(let j=0;j<count;j++){
        const u=j*step,v=u+step-.012,w=.81+random()*.035;
        // Local +x is the opposite of the bridge's lateral direction.
        // On the steep last few boards use overlapping step nosings.
        const low=deck(u),high=deck(v),rise=high-low;
        const tread=clamp(rise,-.048,.048),mid=(low+high)*.5;
        const plank=[[w,v],[w,u],[-w,u],[-w,v]].map(([x,z])=>[x,mid+(z===u?-.5:.5)*tread,z]);
        const tint=shade(0xa98762,.8+.23*random());
        const grade=-tread/(v-u),len=Math.hypot(1,grade);
        P.quad(plank,[0,1/len,grade/len],tint);
        for(let i=0;i<4;i++){
          const a=plank[i],b=plank[(i+1)%4],down=([x,y,z])=>[x,y-.09-Math.abs(rise-tread),z];
          P.quad([a,down(a),down(b),b],[[1,0,0],[0,0,-1],[-1,0,0],[0,0,1]][i],shade(tint,.58));
        }
        for(const x of [-.65,.65])P.cyl(x,mid-.001,u+step*.5,.018,.006,0x493f34,5);
      }
      for(const z of [0,B.L])P.box(0,deck(z)-.31,z,1.79,.32,.15,0x755134);
      for(const x of [-.67,.67])for(let j=0;j<count;j+=2){
        const u=j*step,v=Math.min(B.L,u+2*step);
        P.tube(x,deck(u)-.16,u,x,deck(v)-.16,v,.105,.105,0x523728,6,{top:false});
      }
      return;
    }
    for(let u=0;u<B.L-0.3;u+=0.5)P.box(0,dy(u+0.22)+0.04,u+0.22,1.6,0.08,0.44,u%1?0x8a6a48:0x7d5f40);
    for(const e of [-0.7,0.7])P.tube(e,B.ya-0.12,-0.3,e,B.yb-0.12,B.L+0.3,0.11,0.11,0x4f3a26,6);});
  if(terrainArt)bankStones(k.T,X,Z,gy,B,deck,(x,z)=>{
    const u=(x-B.ax)*B.ux+(z-B.az)*B.uz,e=(z-B.az)*B.ux-(x-B.ax)*B.uz;
    const end=Math.min(u,B.L-u),y=gy(x,z);
    return y-bankWeight(end,e)*bankCut(end,y-deck(u));
  });
  const W2=(u,e)=>[B.ax+B.ux*u-B.uz*e,B.az+B.uz*u+B.ux*e];
  for(const e of [-0.82,0.82]){let pu=0;for(let u=0;u<=B.L+0.01;u+=B.L/Math.ceil(B.L/2.2)){const [x,z]=W2(u,e),y=deck(u);
      post(x,z,y,1.05);
      if(terrainArt)for(const offset of [.49,.94]){
        for(let a=0;a<3;a++)P.cyl(x-X,y+offset+.021*a,z-Z,.071,.017,TRL_ROPE,8);
      }
      if(u>0){const [ax,az]=W2(pu,e);rope(ax,deck(pu)+0.95,az,x,y+0.95,z);rope(ax,deck(pu)+0.5,az,x,y+0.5,z);fence(ax,az,x,z,Math.min(dy(pu),dy(u))-0.1,Math.max(dy(pu),dy(u))+1.15);}pu=u;}}
  for(const f of [1/3,2/3]){const u=B.L*f,yd=dy(u);for(const e of [-0.75,0.75]){const [tx,tz]=W2(u,e),[bx,bz]=W2(u,e*1.6),g=gy(bx,bz)-0.3;
      P.tube(bx-X,g,bz-Z,tx-X,yd-0.1,tz-Z,0.12,0.1,0x4f3a26,6);k.boxes.push(oBoxMake(bx,bz,h,0.15,0.15,yd-0.2,g));}
    const [ax,az]=W2(u,-1.0),[bx,bz]=W2(u,1.0),ym=(yd+Math.min(gy(ax,az),gy(bx,bz)))/2;P.tube(ax-X,ym,az-Z,bx-X,yd-0.3,bz-Z,0.06,0.06,0x4f3a26,5);}}
// the car park at the trail's foot: gravel beside the road, four bays with log wheel stops, two cars
const TRL_CARS=[[0x2f6f4f,'suv'],[0xc9c3b6,'hatch']];
function trPad(k,X,Z,gy,C){const D=TRAIL.pad,W=(u,v)=>[D.x+D.ax*u+D.nx*v,D.z+D.az*u+D.nz*v],P=k.P;
  for(let u=-D.U;u<D.U;u+=3)for(let v=-D.V;v<D.V;v+=D.V){trDrape(P,[[u,v],[u+3,v],[u+3,v+D.V],[u,v+D.V]].map(([a,b])=>W(a,b)),shade(TRL_GRAVEL,0.94+0.1*terVN(u*0.3+1.7,v*0.5)),0.035,X,Z,C);}
  for(let b=0;b<4;b++){const u=-5.6+b*2.8+1.4,[ax,az]=W(u-0.75,D.V-0.55),[bx,bz]=W(u+0.75,D.V-0.55);P.tube(ax-X,gy(ax,az)+0.1,az-Z,bx-X,gy(bx,bz)+0.1,bz-Z,0.1,0.1,TRL_LOG,6);}
  TRL_CARS.forEach(([col,type],b)=>{const [x,z]=W(-5.6+(b*2+1)*2.8-1.4,0.2),c=makeCar(col,type);placeCar(c,x,z,Math.atan2(-D.nx,-D.nz));k.cars.push(c);});}
// the top: a trig pillar, a cairn, a bench looking out over the face to the town
function trTop(k,X,Z,gy){const T=TRAIL.top,M=MOUNT,P=k.P,y=gy(T.x,T.z);
  P.box(T.x-X,y-0.3,T.z-Z,0.6,1.55,0.6,0xd9d4c8);P.box(T.x-X,y+1.25,T.z-Z,0.7,0.08,0.7,0xcfc9bb);P.box(T.x-X+0.31,y+0.9,T.z-Z,0.02,0.16,0.22,0xb08d3c);
  k.boxes.push(oBoxMake(T.x,T.z,0,0.35,0.35,y+1.35,y-0.3));
  const cx=T.x-M.fz*2.4,cz=T.z+M.fx*2.4,cy=gy(cx,cz);
  if(terrainArt){
    peakStones(k.T,X,Z,gy,cx,cz,cy);
    const x=T.x-X,z=T.z-Z;
    P.box(x,y-.13,z,.78,.31,.78,0x817769);
    P.box(x,y+.18,z,.68,.07,.68,0xbdb5a7);
    P.box(x,y+1.20,z,.645,.05,.645,0x68604d);
    P.cyl(x,y+1.33,z,.19,.024,0xa8853b,16);
    P.cyl(x,y+1.354,z,.13,.012,0xe1b96e,16);
    P.box(x,y+.73,z+.305,.39,.31,.021,0x564832);
    for(const dx of [-.15,.15])for(const dy of [.77,1])
      P.box(x+dx,y+dy,z+.318,.02,.02,.009,0xefca81);
    for(const side of [-1,1])P.tube(x+.115*side,y+.812,z+.32,x,y+.96,z+.32,.014,.014,0xd8b565,5);
  }else [[1.5,0.55],[1.15,0.45],[0.8,0.4],[0.45,0.35]].reduce((yy,[w,hh])=>{P.blob(cx-X,yy,cz-Z,w,hh,w*0.9,0x8d877c,{seg:7,rings:4,lump:0.25,dark:0.7});return yy+hh*0.8;},cy-0.15);
  k.boxes.push(oBoxMake(cx,cz,0,0.75,0.75,cy+1.4,cy-0.3));
  const bx=T.x+M.fx*3.2,bz=T.z+M.fz*3.2,g=gy(bx,bz),h=Math.atan2(-M.fx,-M.fz);
  twFrame([P],bx-X,bz-Z,h,()=>{for(const e of [-0.75,0.75])P.box(e,g-0.15,0,0.08,0.6,0.42,0x4a3a2a);for(let j=0;j<3;j++)P.box(0,g+0.4,-0.14+j*0.14,1.7,0.05,0.12,0x8a6040);P.box(0,g+0.5,0.2,1.7,0.4,0.05,0x8a6040);});
  seat(k,bx-M.fz*0.7,bz+M.fx*0.7,bx+M.fz*0.7,bz-M.fx*0.7,g+0.45,M.fx,M.fz);}

/* the signs: at the car park and at the top (things to read, js/v2things.js) */
const TRL_HEAD=trailHead();
SIGNS.trail=['Lone Peak Trail','<h3>Lone Peak Trail</h3><p>To the summit: about ${L} km and ${U} m up, ${T} minutes on foot. The path climbs through the forest in zig-zags, crosses a gully on a footbridge and goes up the east ridge on steps to the top of the cliff.</p><p>Stay on the path: the ground beside it is steep, and the cliff above the town is sheer. Benches on the way where the view opens.</p><p>Please take your litter home.</p>'];
SIGNS.summit=['Lone Peak','<h3>Lone Peak, ${H} m</h3><p>The highest point of the Sunset Islands. Below you to the south the harbour town, the jetty and the hotel; across the water Coral Key, Azure Isle and Wildwood Island, and Pocket Island far to the west on a clear day.</p><p>Keep behind the rope: the face drops eighty metres.</p>'];
{const D=TRL_HEAD,x=D.x+D.ax*(-3.4)+D.nx*3.2,z=D.z+D.az*(-3.4)+D.nz*3.2;
  THINGS.push({kind:'sign',id:'trail',tile:Math.floor(x/CH)+','+Math.floor(z/CH),x,z,y:v2H(x,z),r:2.2,h:Math.atan2(-D.nx,-D.nz),name:'read the sign',use:()=>trRead('trail'),draw:drawSign,title:'LONE PEAK TRAIL'});}
{const M=MOUNT,x=M.px-M.fx*3.4+M.fz*1.5,z=M.pz-M.fz*3.4-M.fx*1.5;
  THINGS.push({kind:'sign',id:'summit',tile:Math.floor(x/CH)+','+Math.floor(z/CH),x,z,y:v2H(x,z),r:2.2,h:Math.atan2(-M.fx,-M.fz),name:'read the sign',use:()=>trRead('summit'),draw:drawSign,title:'LONE PEAK '+Math.round(v2Hn(M.px,M.pz)-SEA_Y)+' M'});}
function trRead(id){const T=trailPlan(),S=SIGNS[id],up=Math.round(T.y[T.y.length-1]-T.y[0]);
  const f=h=>h.replace('${L}',(T.len/1000).toFixed(1)).replace('${U}',up).replace('${T}',Math.round(T.len/1000*20+up/10)).replace('${H}',Math.round(T.top.y-SEA_Y));
  const was=S.slice();S[0]=f(S[0]);S[1]=f(S[1]);readSign(id);S[0]=was[0];S[1]=was[1];}

/* the maps */
function trailOnMap(g,ox,oz){const T=TRAIL;if(!T.pts||!T.pts.length||BM.s<0.12)return;g.save();g.strokeStyle='#8a5a2b';g.lineWidth=BM.dpr*Math.max(1.5,2.2*BM.s);g.setLineDash([4*BM.dpr,3*BM.dpr]);
  g.beginPath();T.pts.forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](bmX(x+ox),bmZ(z+oz)));g.stroke();g.restore();}
function trailOnMini(mg,F){const T=TRAIL;if(!T.pts||!T.pts.length||Math.hypot(F.x-MOUNT.x,F.z-MOUNT.z)>MOUNT.RX+300)return;mg.save();mg.strokeStyle='#8a5a2b';mg.lineWidth=2.5;mg.setLineDash([5,4]);
  mg.beginPath();T.pts.forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.stroke();mg.restore();}

// trees and the forest's undergrowth keep off it (js/v2forest.js)
FOREST_KEEP.push((x,z)=>!trailClear(x,z,1.8));
V2_HOOK.level=trailLevel;V2_HOOK.clear=trailClear;V2_HOOK.surf=trailSurf;V2_HOOK.draw=trailDraw;
// for the console: how long, how steep, how high
function trailCheck(){const T=trailPlan();if(!T.pts.length)return 'no trail';let gmax=0,steep=0,gsum=0,cross=0;
  for(let i=1;i<T.pts.length;i++){const g=Math.abs(T.y[i]-T.y[i-1])/TRL_STEP;gmax=Math.max(gmax,g);gsum+=g;if(g>0.25)steep+=TRL_STEP;}
  for(let i=0;i<T.pts.length;i++){const [x,z]=T.pts[i],[nx,nz]=T.nrm[i],e=1.5,g=(v2Drawn(x+nx*e,z+nz*e)-v2Drawn(x-nx*e,z-nz*e))/(2*e);cross=Math.max(cross,Math.abs(g));}
  return {len:Math.round(T.len),points:T.pts.length,from:+T.y[0].toFixed(1),to:+T.y[T.y.length-1].toFixed(1),maxGrade:+gmax.toFixed(2),avgGrade:+(gsum/(T.pts.length-1)).toFixed(3),
    steepMetres:steep,maxCrossDeg:+(Math.atan(cross)*57.3).toFixed(1),ms:Math.round(T.ms),benches:T.benches.length};}

export {trBankCell,TRL_STEP,TRAIL_W,TRL_GRID,TRL_CELL,TRAIL,trailHead,TRL_NB,trSearch,trailPlan,trIndex,trailNear,trailClear,
  trailCheck,TRL_EARTH,TRL_EDGE,TRL_LOG,TRL_ROPE,TRL_POST,TRL_GRAVEL,TRL_BAY,_tn,TRL_LV,trailLevel,TRL_TURN,TRL_ANG,
  trailSurf,trFeatures,trailDraw,trBridge,TRL_CARS,trPad,trTop,TRL_HEAD,trRead,trailOnMap,trailOnMini,_tc,trDrape,
  TRL_CL,TRL_TH,trBr,trTread,TRL_WALL,TRL_SEP};

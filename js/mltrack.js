/* ---------- the main lines in the world: track, level crossings, stations (docs/railway-plan.md) ---------- */
import {CH,HALF,LOT,ROADW,clamp,hash2,pick,rng,smooth} from './util.js';
import {roadKey,roadLand} from './worldplan.js';
import {bollard,districtAt,lamp,solid,stairsOut,tree} from './world.js';
import {beam} from './pier.js';
import {bakePerson} from './cruise.js';
import {pwCover,roadOpen} from './parkway.js';
import {hwEdge} from './highway.js';
import {cityStrips,riverAt} from './river.js';
import {ML,ML_BUILT,ML_PLAT,ML_STATIONS,ML_THROAT,mlHallBlocks,mlLinkBuilt,mlMid} from './mainline.js';
import {GPT_BED,gptAt} from './terminus.js';
import {TR_TURNS,alongLine,downQuad,glyphs,lineNormals,lineStrip,mtnInTunnel,oBox,offsetLine,player,seat} from './index.js';  // (files loaded later: index.js runs every module in order)
// Builds what's in ML_BUILT (js/mainline.js): those stations and every stretch between two of them. Everything is on
// the ground. Each line is a pair of tracks ML_G either side of its middle (the terminus's three lines leave side by
// side: a link's `o`); a station has four, the two through tracks in line with the stretches and the two platform
// tracks out at ML_PO, easing in to join them over its throats. At a station end with nothing built beyond, buffers.
// Every track is a line of world points (ML_TRK); ML_TB maps each block to the pieces of track near it, for
// mlDist (how far a point is from the nearest track). Through a block the track lies on a gravel bed at ground level
// (the block's raised lot is cut away round it: mlLot, or riverCover in a river block), with a kerb along the edge
// of the bed and a fence beyond it (solid), so you can only get onto the line at a level crossing. Where a track
// crosses a street (ML_XING: one per street, all the tracks there), its rails lie flush in the road on a rubber
// panel, with a barrier post on each side for the traffic coming up to it (booms up: there are no trains yet), and
// lights. Over a river, a low girder bridge. A block a line runs through is `railside` (railCity: buildings in
// strips along the streets, clear of the line), with no pedestrians, street-side cars or bus stops.
// Stations in the city (two blocks long, on the closed street between them: ML_CLOSED): a side platform for each
// platform track with a canopy, benches, lamps and name boards, and on each side a station building on the old
// street, with steps up inside to the platform's level.
const ML_G=1.9,ML_PO=6.5;                          // half the gap between a line's two tracks; a station's platform tracks
const ML_PE=8.1,ML_PB=12.6,ML_PH=0.95,ML_PL=72;    // its platforms: edge and back (from the middle), top, half length
const ML_P2=9.6,ML_P1=13.4,ML_BY=6.2;
const ML_HALL={U:30,V0:47,V1:86,SQ:114,H:13};      // a station hall: half as long (u), from the street to the town side (v), the square to the kerb, its walls' height              // a big station's platform tracks (inner, outer), its footbridge's floor
const ML_CW=2.7,ML_EW=3.8,ML_FW=4.2;               // round a track: its gravel, the kerb at the bed's edge, the fence
const ML_RT=0.24,ML_RX=0.04;                       // the rails' top on the bed, and flush in a street
const ML_TRK=[],ML_TB=new Map(),ML_XING=[],ML_BUF=[],ML_STB=new Map();
const mlRail=(cx,cz)=>ML_TB.has(cx+','+cz);
// a station's frame: u along its platforms, v across; W(u, v) -> world, UV(x, z) -> [u, v]
// L: its layout across (v, each side): platforms (e: the edge by the track, b: the back), the platform tracks (po), the
// station building (B0..B1), the steps inside it (ST: top, bottom), its ticket counter (TC) and machines (TM). A big
// station (S.big): two platform tracks each side, each with its own platform; the inner platform's back is a railing
// along the through tracks, a footbridge (u FB) over every track reaches it, with stairs down to each platform; with a
// station hall (hall: its side) across the street (ML_HALL), the footbridge carries on over the street into it
// Every station has a footbridge (FB, its pillars at v FP): a small one's crosses all four tracks between its two platforms
function mlFrame(S){const [mx,mz]=mlMid(S),a=S.ax==='x'?[1,0]:[0,1],n=[-a[1],a[0]],H=(S.plat||ML_PLAT)+(S.thr||ML_THROAT);
  const L=S.big?{pf:[{e:8,b:3.9,rail:true},{e:15,b:19.5}],po:[ML_P2,ML_P1],PB:19.5,B0:19.5,B1:30.5,ST:[20.5,24],TC:[24.8,29.6],TM:[25.6,28.9],FB:[8,12],FP:[6.95,16.2],hall:S.hall||0}
    :{pf:[{e:ML_PE,b:ML_PB}],po:[ML_PO],PB:ML_PB,B0:13,B1:29,ST:[18,21.8],TC:[22.6,27.4],TM:[23.4,26.6],FB:[8,12],FP:[9.6]};
  return {S,mx,mz,a,n,H,L,W:(u,v)=>[mx+a[0]*u+n[0]*v,mz+a[1]*u+n[1]*v],UV:(x,z)=>[(x-mx)*a[0]+(z-mz)*a[1],(x-mx)*n[0]+(z-mz)*n[1]]};}
// a platform track's offset from the middle at u along a station: o along the platforms, easing in to the line's
// track (ML_G) over the throat
function mlPOff(S,o,u){const t=(Math.abs(u)-(S.plat||ML_PLAT))/(S.thr||ML_THROAT);return t<=0?o:t>=1?ML_G:ML_G+(o-ML_G)*(0.5+0.5*Math.cos(Math.PI*t));}
function mlAddTrack(P){const ti=ML_TRK.length;ML_TRK.push(P);
  for(let i=0;i<P.length-1;i++){const [x0,z0]=P[i],[x1,z1]=P[i+1],m=8;
    for(let bx=Math.floor((Math.min(x0,x1)-m)/CH);bx<=Math.floor((Math.max(x0,x1)+m)/CH);bx++)
      for(let bz=Math.floor((Math.min(z0,z1)-m)/CH);bz<=Math.floor((Math.max(z0,z1)+m)/CH);bz++){const key=bx+','+bz;
        if(!ML_TB.has(key))ML_TB.set(key,[]);ML_TB.get(key).push([x0,z0,x1,z1,ti]);}}}
// at boot (setupMainLines): every built track, the level crossings and the dead ends
function mlTrackSetup(){
  ML.frames=ML_STATIONS.filter(S=>ML_BUILT.has(S.id)&&S.id!=='gpt').map(mlFrame);
  for(const L of ML.links){if(!mlLinkBuilt(L))continue;
    const C=L.C,N=lineNormals(C),off=i=>!L.o?0:L.oe?L.o*(1-smooth(L.oe[0],L.oe[1],L.A[i])):L.o;
    const T=C.map((p,i)=>[p[0]+N[i][0]*off(i),p[1]+N[i][1]*off(i)]),NT=lineNormals(T);
    L.tr=[-ML_G,ML_G].map(g=>T.map((p,i)=>[p[0]+NT[i][0]*g,p[1]+NT[i][1]*g]));L.tr.forEach(mlAddTrack);  // (L.tr[1]: the track for trains from a to b, on their right)
    // a crossover between the two tracks near an end that's the terminus or a dead end, or where a service turns back:
    // the first 26 m clear of streets (L.xo[end] = [i0, i1]: from L.tr[0] at i0 to L.tr[1] at i1)
    L.xo={};for(const [end,S] of [['a',L.a],['b',L.b]]){if(!(S.buf||!Object.values(S.ends).flat().some(M=>M!==L&&mlLinkBuilt(M))||TR_TURNS.has(S.id+'>'+(end==='a'?L.b:L.a).id)))continue;  // (or a service turns back at S and leaves along L: js/trains.js)
      const n=C.length,clear=i=>L.tr.every(t=>mlRoadD(t[i][0],t[i][1])>4&&!gptAt(Math.floor(t[i][0]/CH),Math.floor(t[i][1]/CH)));
      for(let k0=1;k0<n-1;k0++){const i=end==='a'?k0:n-1-k0;let j=i,ok=true;
        while(ok&&j>0&&j<n-1&&Math.abs(L.A[j]-L.A[i])<26){ok=clear(j);j+=end==='a'?1:-1;}
        if(!ok||!clear(j))continue;const i0=Math.min(i,j),i1=Math.max(i,j),pts=[];
        for(let m=i0;m<=i1;m++){const f=smooth(L.A[i0],L.A[i1],L.A[m]);pts.push([L.tr[0][m][0]+(L.tr[1][m][0]-L.tr[0][m][0])*f,L.tr[0][m][1]+(L.tr[1][m][1]-L.tr[0][m][1])*f]);}
        L.xo[end]=[i0,i1,pts];mlAddTrack(pts);
        // at the terminus a second one the other way, making a scissors (from L.tr[1] at i0 to L.tr[0] at i1), so trains
        // can come in to the platforms of the outbound track too
        if(S.id==='gpt'){const q=[];for(let m=i0;m<=i1;m++){const f=smooth(L.A[i0],L.A[i1],L.A[m]);q.push([L.tr[1][m][0]+(L.tr[0][m][0]-L.tr[1][m][0])*f,L.tr[1][m][1]+(L.tr[0][m][1]-L.tr[1][m][1])*f]);}L.xo2=q;mlAddTrack(q);}
        break;}}}
  for(const F of ML.frames){const {S,H,W}=F;
    for(const s of [-1,1]){const th=[];for(let u=-H;u<=H+0.01;u+=2)th.push(W(u,s*ML_G));mlAddTrack(th);
      for(const o of F.L.po){const pl=[];for(let u=-H;u<=H+0.01;u+=2)pl.push(W(u,s*mlPOff(S,o,u)));mlAddTrack(pl);}}
    // the station's own ground: platforms, buildings, the forecourts on the old street
    for(let u=-H;u<=H;u+=8)for(let v=-34;v<=34;v+=8){const [x,z]=W(u,v),key=Math.floor(x/CH)+','+Math.floor(z/CH);
      if(Math.abs(u)<=ML_PL+8||Math.abs(v)<=F.L.PB+1.5){if(!ML_STB.has(key))ML_STB.set(key,[]);if(!ML_STB.get(key).includes(F))ML_STB.get(key).push(F);}}
    // a station hall's blocks: the station's too (drawn by mlStation), with no track (so they're railside blocks)
    for(const key of mlHallBlocks(S)){if(!ML_STB.has(key))ML_STB.set(key,[]);if(!ML_STB.get(key).includes(F))ML_STB.get(key).push(F);if(!ML_TB.has(key))ML_TB.set(key,[]);}
    // buffers where nothing is built beyond an end
    for(const e of S.ax==='x'?['w','e']:['n','s'])if(!(S.ends[e]||[]).some(mlLinkBuilt)){const sg=e==='e'||e==='s'?1:-1;
      for(const v of [-ML_G,ML_G])ML_BUF.push([...W(sg*(H-1),v),F.a[0]*sg,F.a[1]*sg]);}}
  // level crossings: every street a track crosses (where the street is there), one crossing for all its tracks
  const X=new Map();
  ML_TRK.forEach((P,ti)=>{for(let i=0;i<P.length-1;i++){const [ax,az]=P[i],[bx,bz]=P[i+1];
    for(const [p0,p1,q0,q1,vert] of [[ax,bx,az,bz,true],[az,bz,ax,bx,false]]){const k0=Math.floor(p0/CH),k1=Math.floor(p1/CH);if(k0===k1)continue;
      const line=Math.max(k0,k1),t=(line*CH-p0)/(p1-p0),q=q0+(q1-q0)*t,n=Math.floor(q/CH),node=vert?[line,n]:[n,line],d=vert?[0,1]:[1,0];
      if(!roadLand(node,d)||!roadOpen(node,d))continue;
      const key=roadKey(node,d),l=Math.hypot(bx-ax,bz-az),tr=[vert?line*CH:q,vert?q:line*CH,(bx-ax)/l,(bz-az)/l];
      if(!X.has(key))X.set(key,{st:vert?'z':'x',at:line*CH,tr:[]});X.get(key).tr.push(tr);}}});
  // (lo, hi: where the tracks are along the street, at a kerb ac across it: a slanted line is further along there)
  for(const c of X.values()){const at=ac=>c.tr.map(([x,z,tx,tz])=>{const ta=c.st==='x'?tx:tz,tc=(c.st==='x'?tz:tx)||1e-6;return (c.st==='x'?x:z)+ac*ta/tc;});
    c.lo=ac=>Math.min(...at(ac))-(ML_FW+1.2)/c.cs;c.hi=ac=>Math.max(...at(ac))+(ML_FW+1.2)/c.cs;
    c.cs=Math.min(...c.tr.map(([,,tx,tz])=>Math.abs(c.st==='x'?tz:tx)))||1;ML_XING.push(c);
    // its posts: on each side of the line at each kerb, facing the traffic coming up to it; the one on that traffic's
    // right has the barrier (boom: the way it comes down, across the street)
    const K=ROADW+0.9,S=(al,ac)=>c.st==='x'?[al,c.at+ac]:[c.at+ac,al],acr=c.st==='x'?[0,1]:[1,0];c.on=false;c.t=0;c.ang=0;
    c.posts=[[c.lo(K),K,1],[c.lo(-K),-K,1],[c.hi(K),K,-1],[c.hi(-K),-K,-1]].map(([al,ac,dir])=>{const [x,z]=S(al,ac),f=c.st==='x'?[-dir,0]:[0,-dir];
      const boom=(c.st==='x'?ac*-dir:ac*dir)<0;  // (traffic drives on the right)
      return {x,z,f,acr,ac,boom,bx:x-acr[0]*0.5*Math.sign(ac),bz:z-acr[1]*0.5*Math.sign(ac)};});}
  ML.xroad=X;
}
// how far (x, z) is from the nearest track (leaving out track `skip`): 99 when none is near
function mlDist(x,z,skip){const L=ML_TB.get(Math.floor(x/CH)+','+Math.floor(z/CH));let best=99;if(!L)return best;
  for(const [x0,z0,x1,z1,ti] of L){if(ti===skip)continue;const dx=x1-x0,dz=z1-z0,t=clamp(((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1),0,1),d=Math.hypot(x-x0-dx*t,z-z0-dz*t);if(d<best)best=d;}
  return best;}
// how far (x, z) is inside a block from the edge of a street that's there (< 0: in the street)
function mlRoadD(x,z){let d=99;const X=Math.round(x/CH),Z=Math.round(z/CH),dx=Math.abs(x-X*CH),dz=Math.abs(z-Z*CH);
  if(dx<20){const n=[X,Math.floor(z/CH)];if(roadLand(n,[0,1])&&roadOpen(n,[0,1]))d=Math.min(d,dx-ROADW);}
  if(dz<20){const n=[Math.floor(x/CH),Z];if(roadLand(n,[1,0])&&roadOpen(n,[1,0]))d=Math.min(d,dz-ROADW);}
  return d;}
// the rails' top: flush in a street, rising to the bed over the first 3 m off it (in the terminus, to its higher bed)
function mlRailTop(x,z){const d=mlRoadD(x,z);if(d<=0)return ML_RX;
  return gptAt(Math.floor(x/CH),Math.floor(z/CH))?ML_RX+(GPT_BED+0.37-ML_RX)*clamp(d/2,0,1):ML_RX+(ML_RT-ML_RX)*smooth(0,3,d);}
// in a station's ground (its platforms and buildings, and the forecourts on the old street)
function mlInStation(x,z,m=0){for(const F of ML_STB.get(Math.floor(x/CH)+','+Math.floor(z/CH))||[]){const [u,v]=F.UV(x,z),au=Math.abs(u),av=Math.abs(v);
  if((au<ML_PL+2+m&&av<F.L.PB+1+m)||(au<9+m&&av<36))return true;
  const h=F.L.hall,vs=v*h;if(h&&((au<ML_HALL.U+1+m&&vs>ML_HALL.V0-1-m&&vs<ML_HALL.SQ+m)||(u>F.L.FB[0]-1-m&&u<F.L.FB[1]+1+m&&vs>0&&vs<ML_HALL.V0+m)))return true;}  // (its hall and square, the footbridge over to it)
  return false;}
// the ground on the bed (or the bridge's deck); null elsewhere (groundY, js/world.js)
function mlGround(x,z){if(gptAt(Math.floor(x/CH),Math.floor(z/CH)))return null;const d=mlDist(x,z);if(d>=ML_EW||mlRoadD(x,z)<=0)return null;
  if(d<ML_CW)return 0.03;const v=riverAt(x,z);return v&&v.e<1.5?0.03:null;}
// is (x, z) cut out of the lot for the line (river blocks: riverCover, riverCurbs, the railings along the wall)
const mlCut=(x,z,m=0)=>mlRail(Math.floor(x/CH),Math.floor(z/CH))&&!gptAt(Math.floor(x/CH),Math.floor(z/CH))&&mlDist(x,z)<(m||ML_CW+0.5);
// can a building go here (a rectangle round (x, z), half sizes hx, hz, m to spare)
function mlClear(x,z,hx,hz,m){for(const [a,b] of [[-1,-1],[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1],[1,1]]){const px=x+a*hx,pz=z+b*hz;
  if(mlDist(px,pz)<ML_FW+m||mlInStation(px,pz,m))return false;}return true;}

/* the lot of a block a line runs through: in 1 m rows, only the cells clear of the bed (the kerb along the bed's
   edge hides their stepped edge), then the kerbs round it, broken where the line comes through */
function mlLot(k,cx,cz,col=0xb9b2a5,kerbs=true){const {P}=k,c=pwCover(cx,cz)||[-LOT,LOT,-LOT,LOT],[x0,x1,z0,z1]=c,cut=(x,z)=>mlDist(k.ox+x,k.oz+z)<ML_CW+0.5;
  for(let z=z0;z<z1-0.01;z+=1){const z2=Math.min(z1,z+1);let a=null;
    for(let x=x0;x<=x1;x+=1){const x2=Math.min(x1,x+1),open=x<x1-0.01&&!cut((x+x2)/2,(z+z2)/2);
      if(open&&a===null)a=x;if(!open&&a!==null){P.box((a+x)/2,0,(z+z2)/2,x-a,0.2,z2-z,col);a=null;}}}
  if(kerbs)for(const [ax,o] of [[1,LOT-0.15],[1,-LOT+0.15],[0,LOT-0.15],[0,-LOT+0.15]]){if(Math.abs(ax?(o>0?z1:z0):(o>0?x1:x0))>LOT)continue;let a=null;
    for(let t=-LOT;t<=LOT+0.01;t+=1){const x=ax?t:o,z=ax?o:t,on=t<LOT&&mlDist(k.ox+x,k.oz+z)>ML_EW;
      if(on&&a===null)a=t;if(!on&&a!==null){const m=(a+t)/2,l=t-a;if(ax)P.box(m,0,o,l,0.24,0.3,0x8f897e);else P.box(o,0,m,0.3,0.24,l,0x8f897e);a=null;}}}}
// a city block the line runs through: buildings in strips along the streets wherever they're clear of it
function railCity(k,cx,cz){k.type='railside';
  cityStrips(k,cx,cz,(px,pz,hx,hz)=>mlClear(k.ox+px,k.oz+pz,hx,hz,2.5));
  for(let i=0;i<6;i++){const x=(k.r()-0.5)*60,z=(k.r()-0.5)*60;if(mlClear(k.ox+x,k.oz+z,2,2,1.5)&&!k.boxes.some(b=>k.ox+x>b[0]-2&&k.ox+x<b[2]+2&&k.oz+z>b[1]-2&&k.oz+z<b[3]+2))tree(k,x,z,0.9);}}

// a country block the line runs through: meadow either side, a few trees and wild flowers, kept off the line (and a
// highway's embankments where one crosses: js/highway.js)
function railMeadow(k,x0,x1,z0,z1){const {P,r}=k;k.type='railside';
  const ok=(x,z,m)=>mlDist(k.ox+x,k.oz+z)>ML_FW+m&&hwEdge(k.ox+x,k.oz+z)>m+1;
  for(let i=0;i<10;i++){const x=x0+4+r()*(x1-x0-8),z=z0+4+r()*(z1-z0-8),s=0.9+r()*0.6;if(ok(x,z,3))tree(k,x,z,s);}
  for(let i=0;i<40;i++){const x=x0+2+r()*(x1-x0-4),z=z0+2+r()*(z1-z0-4),c=pick([0xf4f1ea,0xe8b830,0xd96aa0,0xb07ad9],r);if(ok(x,z,1))P.box(x,0.2,z,0.5,0.1,0.5,c);}}

/* drawing a block's share of the line */
function mlDraw(k,cx,cz){
  const L=ML_TB.get(cx+','+cz);if(!L)return;const {P}=k,X0=cx*CH,Z0=cz*CH,mine=(x,z)=>x>=X0&&x<X0+CH&&z>=Z0&&z<Z0+CH,gpt=gptAt(cx,cz);
  const GRAVEL=0x8c857a,SLEEPER=0x5a4a3a,RAIL=0x9aa1aa,KERB=districtAt(cx,cz)==='country'?0x7fb35f:0xb9b2a5,FENCE=0x5d646c;  // (the bed's edge: paving in a town, grass out in the country)
  const wet=(x,z)=>{const v=riverAt(x,z);return v&&v.e<1.5;};
  const tis=[...new Set(L.map(s=>s[4]))];
  for(const ti of tis){const W=ML_TRK[ti],own0=i=>mine((W[i][0]+W[i+1][0])/2,(W[i][1]+W[i+1][1])/2);
    let i0=W.length,i1=-1;for(let i=0;i<W.length-1;i++)if(own0(i)){i0=Math.min(i0,i);i1=Math.max(i1,i);}
    if(i1<0)continue;const lo=Math.max(0,i0-1),hi=Math.min(W.length-1,i1+2),Wp=W.slice(lo,hi+1);
    const C=Wp.map(([x,z])=>[x-k.ox,z-k.oz,mlRailTop(x,z)]),N=lineNormals(C),own=i=>own0(lo+i);
    const mid=(i,o)=>[k.ox+(C[i][0]+C[i+1][0])/2+(N[i][0]+N[i+1][0])/2*o,k.oz+(C[i][1]+C[i+1][1])/2+(N[i][1]+N[i+1][1])/2*o];
    const bed=i=>{const [x,z]=mid(i,0);return !gpt&&mlRoadD(x,z)>0;};
    // the gravel, and over a river the bridge's deck under it
    lineStrip(P,C,N,-ML_CW,ML_CW,()=>0,()=>0.03,GRAVEL,i=>own(i)&&bed(i));
    lineStrip(P,C,N,-ML_FW-0.3,ML_FW+0.3,()=>-0.75,()=>0,0x8a867d,i=>own(i)&&bed(i)&&wet(...mid(i,0)),()=>true);
    // sleepers and rails
    alongLine(C,1.6,0.8,(x,z,y,tx,tz)=>{if(y>0.15)oBox(P,x,z,tx,tz,0.13,1.2,y-0.15,y-0.07,SLEEPER);},own);
    for(const g of [-0.72,0.72])lineStrip(P,C,N,g-0.04,g+0.04,y=>y-0.12,y=>y,RAIL,own);
    // each side: the kerb at the bed's edge, the fence (or over a river the girder), where no other track is
    for(const s of [-1,1]){const free=(i,o)=>{const [x,z]=mid(i,s*o);return mlDist(x,z,ti)>ML_EW+0.2;};
      const o0=s<0?-ML_EW:ML_CW-0.1,o1=s<0?-ML_CW+0.1:ML_EW;
      const tun=i=>mtnInTunnel(...mid(i,0));  // (in a tunnel through the mountains: dark ballast, js/mountains.js)
      lineStrip(P,C,N,o0,o1,()=>0,()=>0.21,KERB,i=>own(i)&&bed(i)&&free(i,3.2)&&!wet(...mid(i,s*3.2))&&!tun(i));
      lineStrip(P,C,N,o0,o1,()=>0,()=>0.21,0x57544e,i=>own(i)&&bed(i)&&free(i,3.2)&&tun(i));
      const fon=i=>own(i)&&free(i,ML_FW)&&!mtnInTunnel(...mid(i,0))&&!mlInStation(...mid(i,s*ML_FW))&&!gpt&&mlRoadD(...mid(i,s*ML_FW))>0.6,
        g0=s<0?-ML_FW-0.05:ML_FW-0.05,g1=g0+0.1;
      const river=i=>wet(...mid(i,s*ML_FW));
      lineStrip(P,C,N,g0,g1,()=>0.85,()=>0.95,FENCE,i=>fon(i)&&!river(i));lineStrip(P,C,N,g0,g1,()=>1.65,()=>1.75,FENCE,i=>fon(i)&&!river(i));
      lineStrip(P,C,N,g0-0.15,g1+0.15,()=>0,()=>1.15,0x55606a,i=>fon(i)&&river(i));
      const F=offsetLine(C,N,s*ML_FW);
      alongLine(F,2.4,1.2,(x,z,y,tx,tz)=>{if(!wet(k.ox+x,k.oz+z))P.box(x,0,z,0.1,1.85,0.1,FENCE);},fon);
      for(let i=0;i<C.length-1;i++)if(fon(i)){const a=F[i],b=F[i+1];k.boxes.push([k.ox+Math.min(a[0],b[0])-0.15,k.oz+Math.min(a[1],b[1])-0.15,k.ox+Math.max(a[0],b[0])+0.15,k.oz+Math.max(a[1],b[1])+0.15,1.9,-1]);}}
    // the minimap
    let run=null;for(let i=0;i<C.length-1;i++){if(!own(i)){run=null;continue;}if(!run){run=[[Wp[i][0],Wp[i][1]]];k.rails.push(run);}run.push([Wp[i+1][0],Wp[i+1][1]]);}}
  for(const c of ML_XING)mlXing(k,c,mine);
  for(const [x,z,dx,dz] of ML_BUF)if(mine(x,z)){P.box(x-k.ox,0,z-k.oz,2.6,0.9,0.6,0x5a5f68);P.box(x-k.ox+dx*0.3,0.55,z-k.oz+dz*0.3,2,0.35,0.3,0xc0392b);solid(k,x-k.ox,z-k.oz,1.3,1.3,1.2);}
  for(const F of ML_STB.get(cx+','+cz)||[])mlStation(k,F,mine);
}
// a level crossing: the rubber panels in the road, and on each side of the line a post with lights and a crossbuck
// at each kerb, the one on traffic's right (as it comes up to the line) with the barrier, raised
function mlXing(k,c,mine){const {P}=k;
  for(const [x,z,tx,tz] of c.tr)if(mine(x,z)){const cs=Math.abs(c.st==='x'?tz:tx)||1;oBox(P,x-k.ox,z-k.oz,tx,tz,(ROADW+0.2)/cs,1.3,-0.01,0.025,0x3c3c3e);}
  for(const {x,z,f,acr,boom,bx,bz} of c.posts){if(!mine(x,z))continue;const lx=x-k.ox,lz=z-k.oz;
    P.box(lx,0.2,lz,0.18,3.4,0.18,0x30343a);solid(k,lx,lz,0.2,0.2,3.6);
    P.box(lx+f[0]*0.12,2.2,lz+f[1]*0.12,f[0]?0.08:1.3,0.5,f[0]?1.3:0.08,0x1d1f22);  // the lights' backboard, facing the traffic
    for(const s of [-0.38,0.38])P.box(lx+f[0]*0.18+acr[0]*s,2.3,lz+f[1]*0.18+acr[1]*s,f[0]?0.06:0.26,0.26,f[0]?0.26:0.06,0x6e1d1d);
    for(const s of [-1,1])beam(P,[lx+acr[0]*0.55*s+f[0]*0.1,2.75,lz+acr[1]*0.55*s+f[1]*0.1],[lx-acr[0]*0.55*s+f[0]*0.1,3.65,lz-acr[1]*0.55*s+f[1]*0.1],0.16,0xf2f2ee);  // the crossbuck
    if(boom){P.box(bx-k.ox,0.2,bz-k.oz,0.5,1.1,0.5,0xe8e2d4);solid(k,bx-k.ox,bz-k.oz,0.3,0.3,1.3);}}}  // (the boom itself moves: js/trains.js)

/* a station in the city: its share of this block (the frame's u along the platforms, v across) */
const ML_TC=-4.4;  // (the ticket counter's front, u)
function mlStation(k,F,mine){const {P}=k,{S,W,L}=F,r=rng(hash2(S.at[0]*10|0,S.at[1]*10|0)),X0=k.ox-HALF,Z0=k.oz-HALF;
  const STONE=0xcfc6b4,EDGE=0xf2d24b,BRICK=0xa8604a,ROOF=0x4a5560,NAVY=0x1f3b63,IRON=0x3b4652,name=S.name.toUpperCase();
  // a rectangle in u, v -> a world rectangle cut to this block
  const R=(u0,u1,v0,v1)=>{const [ax,az]=W(u0,v0),[bx,bz]=W(u1,v1),a=Math.max(Math.min(ax,bx),X0),b=Math.min(Math.max(ax,bx),X0+CH),c=Math.max(Math.min(az,bz),Z0),d=Math.min(Math.max(az,bz),Z0+CH);return a<b&&c<d?[a,c,b,d]:null;};
  const blk=(g,u0,u1,v0,v1,y0,y1,col,wall)=>{const q=R(u0,u1,v0,v1);if(q)k[g].box((q[0]+q[2])/2-k.ox,y0,(q[1]+q[3])/2-k.oz,q[2]-q[0],y1-y0,q[3]-q[1],col,wall);};
  const sol=(u0,u1,v0,v1,top,bot=0)=>{const q=R(u0,u1,v0,v1);if(q)k.boxes.push([...q,top,bot]);};
  const flat=(u0,u1,v0,v1,y)=>{const q=R(u0,u1,v0,v1);if(q)k.raised.push({x0:q[0],z0:q[1],x1:q[2],z1:q[3],y});};
  const ceil=(u0,u1,v0,v1,y,col)=>{const q=R(u0,u1,v0,v1);if(q)k.I.quad([[q[0]-k.ox,y,q[1]-k.oz],[q[2]-k.ox,y,q[1]-k.oz],[q[2]-k.ox,y,q[3]-k.oz],[q[0]-k.ox,y,q[3]-k.oz]],[0,1,0],col);};
  const at=(u,v,f)=>{const [x,z]=W(u,v);if(mine(x,z))f(x-k.ox,z-k.oz);};
  // lit letters on a board facing (fx, fz) (world), centred at (u, v)
  const sign=(str,u,v,y,fx,fz,cw,chh,col=0xfff3d6)=>{const [x,z]=W(u,v);if(!mine(x,z))return;
    glyphs(str,[x-k.ox,y,z-k.oz],[fz,0,-fx],[0,1,0],cw,chh,cw,(a,b,c)=>k.G.box(a,b-chh*0.45,c,fx?0.1:cw*0.9,chh*0.9,fx?cw*0.9:0.1,col));};
  // a flight of stairs along u (rising toward u1) between v0 and v1 (both cut to this block by its middle)
  // (along 'v' instead: rising from v0 to v1, between u0 and u1; kk: k, or one drawing on k.I)
  const flight=(u0,u1,v0,v1,y0,y1,col,along='u',kk=k)=>at((u0+u1)/2,(v0+v1)/2,()=>{const [ax,az]=W(u0,v0),[bx,bz]=W(u1,v1),wa=along==='u'?S.ax:S.ax==='x'?'z':'x';
    if(wa==='x')stairsOut(kk,'x',az-k.oz,bz-k.oz,ax-k.ox,bx-k.ox,y0,y1,col);else stairsOut(kk,'z',ax-k.ox,bx-k.ox,az-k.oz,bz-k.oz,y0,y1,col);});
  const VD=s=>[F.n[0]*s,F.n[1]*s];  // (the world direction of +v times s)
  const FB=L.FB,SU=FB?FB[1]+(ML_BY-ML_PH)/0.6:0;  // (the footbridge, and how far its stairs run along the platforms)
  const stairV=pf=>{const d=Math.sign(pf.b-pf.e);return [pf.b-2.1*d,pf.b-0.1*d];};  // (a platform's stairs to the footbridge: at its back)
  const nearStair=u=>FB&&u>FB[0]-1&&u<SU+1;
  for(const s of [-1,1]){const v=t=>s*t,[fx,fz]=VD(s);
    for(const pf of L.pf){const {e,b}=pf,d=Math.sign(b-e),[tx,tz]=VD(-s*d);  // (d: toward its back; t: the way its edge faces)
      /* the platform */
      blk('P',-ML_PL,ML_PL,v(e),v(b),0,ML_PH,STONE);blk('P',-ML_PL,ML_PL,v(e),v(e+0.4*d),ML_PH,ML_PH+0.01,EDGE);
      flat(-ML_PL,ML_PL,v(e),v(b),ML_PH);sol(-ML_PL,ML_PL,v(e-0.1*d),v(e+0.05*d),ML_PH+2.5,ML_PH-0.3);  // (an invisible wall along the edge)
      for(const u0 of [-1,1]){blk('P',u0*ML_PL-0.08,u0*ML_PL+0.08,v(e+0.5*d),v(b),ML_PH,ML_PH+1.1,IRON);sol(u0*ML_PL-0.15,u0*ML_PL+0.15,v(e),v(b),ML_PH+1.2,ML_PH-0.3);}  // the railings at its ends
      // its back: a railing along the through tracks, or a wall open into the station building
      if(pf.rail){blk('P',-ML_PL,ML_PL,v(b),v(b-0.1*d),ML_PH+1.0,ML_PH+1.1,IRON);for(let u=-ML_PL;u<=ML_PL;u+=2.4)blk('P',u-0.05,u+0.05,v(b),v(b-0.1*d),ML_PH,ML_PH+1.0,IRON);
        sol(-ML_PL,ML_PL,v(b-0.05*d),v(b+0.2*d),ML_PH+1.2,ML_PH-0.3);}
      else for(const [u0,u1] of [[-ML_PL,-7],[7,ML_PL]]){blk('P',u0,u1,v(b),v(b+0.35*d),0,ML_PH+1.3,BRICK);sol(u0,u1,v(b),v(b+0.35*d),ML_PH+1.4);}
      // the canopy: posts, the roof (open over the stairs up to the footbridge), lights under it
      const pv=b-1.2*d,st=FB?stairV(pf):null;
      for(let u=-48;u<=48;u+=12){if(nearStair(u))continue;blk('P',u-0.12,u+0.12,v(pv-0.12),v(pv+0.12),ML_PH,ML_PH+3.4,IRON);sol(u-0.15,u+0.15,v(pv-0.18),v(pv+0.18),ML_PH+3.4,ML_PH-0.3);}
      const roof=(u0,u1,a0,a1)=>{blk('P',u0,u1,v(a0),v(a1),ML_PH+3.4,ML_PH+3.62,ROOF);ceil(u0,u1,v(a0),v(a1),ML_PH+3.39,0xdedad0);};
      const r0=e+0.4*d,r1=pf.rail?b:b+0.5*d;
      if(FB){roof(-50,FB[0]-0.5,r0,r1);roof(SU+0.5,50,r0,r1);roof(FB[0]-0.5,SU+0.5,r0,st[0]-0.1*d);}else roof(-50,50,r0,r1);
      for(let u=-40;u<=40;u+=10){if(nearStair(u))continue;const lv=(e+b)/2-0.4*d;blk('G',u-2,u+2,v(lv-0.1),v(lv+0.1),ML_PH+3.24,ML_PH+3.36,0xfff4dc);if(u%20===0)at(u,v(lv),(x,z)=>k.hlamps.push(x+k.ox,ML_PH+3,z+k.oz,13,0.45));}
      // the next-train display hanging from the canopy (its picture: js/trains.js, PF_BOARDS), on two rods
      {const m=(e+b)/2;blk('P',-22.04,-21.96,v(m-1.36),v(m+1.36),ML_PH+2.19,ML_PH+3.12,0x1d1f22);for(const o of [-1.1,1.1])blk('P',-22.03,-21.97,v(m+o-0.03),v(m+o+0.03),ML_PH+3.12,ML_PH+3.4,IRON);}
      // benches, name boards (facing the tracks), people waiting
      for(const u of FB?[-40,-22,28,46]:[-36,-18,18,36]){at(u,v(b-d),()=>{const [ax,az]=W(u-1.1,v(b-d)),[bx,bz]=W(u+1.1,v(b-d));seat(k,ax,az,bx,bz,ML_PH+0.45,tx,tz);});blk('P',u-1.3,u+1.3,v(b-1.3*d),v(b-0.7*d),ML_PH,ML_PH+0.45,0x7a5a3a);blk('P',u-1.3,u+1.3,v(b-0.75*d),v(b-0.6*d),ML_PH+0.45,ML_PH+1.05,0x7a5a3a);sol(u-1.3,u+1.3,v(b-1.3*d),v(b-0.6*d),ML_PH+1,ML_PH-0.3);}
      for(const u of [-60,-27,27,60]){const bv=b-0.4*d;blk('P',u-0.1,u+0.1,v(bv-0.1),v(bv+0.1),ML_PH,ML_PH+2.4,IRON);blk('P',u-2.6,u+2.6,v(bv-0.1),v(bv+0.1),ML_PH+2.1,ML_PH+2.9,NAVY);sign(name,u,v(bv-0.11*d),ML_PH+2.75,tx,tz,0.09,0.11);}
      for(let i=0;i<6;i++){const u=(r()-0.5)*120,vv=e+(0.9+r()*Math.max(0.3,Math.abs(b-e)-2.6))*d,face=r()<0.5,rr=rng(r()*1e9|0);if(nearStair(u))continue;at(u,v(vv),(x,z)=>bakePerson(P,x,ML_PH,z,face?tx:F.a[0],face?tz:F.a[1],'stand',rr));}}
    /* the station building on the old street: walls, roof, steps up inside to the platform, the name over the door */
    const {B0,B1,ST,TC,TM}=L;
    for(const u0 of [-1,1]){blk('B',u0*6.6,u0*7,v(B0),v(B1),0.2,5.4,BRICK,'brick');sol(u0*6.6,u0*7,v(B0),v(B1),5.6);}
    for(const [u0,u1] of [[-7,-2.5],[2.5,7]]){blk('B',u0,u1,v(B1-0.4),v(B1),0.2,5.4,BRICK,'brick');sol(u0,u1,v(B1-0.4),v(B1),5.6);}
    blk('B',-2.5,2.5,v(B1-0.4),v(B1),3.6,5.4,BRICK,'brick');
    for(const [u0,u1] of [[-7,-3],[3,7]]){blk('B',u0,u1,v(B0),v(B0+0.4),0.2,5.4,BRICK,'brick');sol(u0,u1,v(B0),v(B0+0.4),5.6);}
    blk('B',-3,3,v(B0),v(B0+0.4),ML_PH+3,5.4,BRICK,'brick');
    blk('P',-7.3,7.3,v(B0-0.3),v(B1+0.3),5.4,5.8,ROOF);ceil(-6.6,6.6,v(B0+0.4),v(B1-0.4),5.3,0xe8e2d6);
    blk('I',-6.6,6.6,v(L.PB-0.1),v(ST[0]),0,ML_PH,STONE);flat(-6.6,6.6,v(L.PB-0.1),v(ST[0]),ML_PH);
    at(0,v((ST[0]+ST[1])/2),()=>{const ac=S.ax==='z'?'x':'z',[c0x,c0z]=W(-6.6,v(ST[1])),[c1x,c1z]=W(6.6,v(ST[0]));
      if(ac==='x')stairsOut(k,'x',c0z-k.oz,c1z-k.oz,c0x-k.ox,c1x-k.ox,0.2,ML_PH,STONE);else stairsOut(k,'z',c0x-k.ox,c1x-k.ox,c0z-k.oz,c1z-k.oz,0.2,ML_PH,STONE);});
    // ticket machines (one wall), the ticket counter with a clerk behind glass (the other): E at either (nearStationTickets)
    for(const c of TM){blk('I',5.4,6.6,v(c-0.5),v(c+0.5),0.2,2,0x2d5c8a);blk('G',5.3,5.42,v(c-0.3),v(c+0.3),1.3,1.8,0xbfe3ff);sol(5.3,6.6,v(c-0.55),v(c+0.55),2.1);}
    const [t0,t1]=TC,tm=(t0+t1)/2;
    blk('I',ML_TC-0.6,ML_TC,v(t0),v(t1),0.2,1.05,0x7a5a3a);blk('I',ML_TC-0.65,ML_TC+0.05,v(t0),v(t1),1.05,1.12,0xd8cdb8);sol(-6.6,ML_TC,v(t0),v(t1),2.6);
    blk('GL',ML_TC-0.33,ML_TC-0.27,v(t0),v(t1),1.12,2.5,0xffffff);blk('I',ML_TC-0.6,ML_TC,v(t0),v(t1),2.5,2.9,NAVY);
    for(const e of TC)blk('I',-6.6,ML_TC,v(e-0.1),v(e+0.1),0.2,2.9,0xe8e2d6);
    blk('I',-6.6,ML_TC-0.6,v(t0+0.1),v(t1-0.1),0.2,0.22,0x8a7a62);sign('TICKETS',ML_TC+0.01,v(tm),2.76,F.a[0],F.a[1],0.09,0.12);
    at(-5.8,v(tm),(x,z)=>bakePerson(k.I,x,0.2,z,F.a[0],F.a[1],'stand',rng(hash2(S.at[0]*7|0,s))));
    at(0,v(tm),(x,z)=>k.hlamps.push(x+k.ox,4.8,z+k.oz,12,0.5));blk('G',-1.5,1.5,v(tm-0.5),v(tm+0.5),5.15,5.28,0xfff4dc);
    blk('P',-6,6,v(B1),v(B1+0.2),4.2,5.2,NAVY);sign(name,0,v(B1+0.21),5.05,fx,fz,0.1,0.13);
    blk('P',-3.4,3.4,v(B1),v(B1+2.2),3.6,3.8,ROOF);  // a canopy over the door
    // the forecourt: bollards along the kerb, so cars stay in the street
    for(let u=-8.4;u<=8.41;u+=1.4)at(u,v(33.4),(x,z)=>bollard(k,x,z));
    /* a big station's footbridge: stairs up from each platform at its back, a covered deck across the whole station */
    if(FB){for(const pf of L.pf){const [a0,a1]=stairV(pf);flight(SU,FB[1],v(a0),v(a1),ML_PH,ML_BY,STONE);}
      for(const pv of L.FP)for(const u of [FB[0]+0.3,FB[1]-0.3]){blk('P',u-0.2,u+0.2,v(pv-0.2),v(pv+0.2),ML_PH,ML_BY-0.4,IRON);sol(u-0.25,u+0.25,v(pv-0.25),v(pv+0.25),ML_BY-0.4,ML_PH-0.3);}}}
  if(FB){const BV=L.PB,[f0,f1]=FB,Y=ML_BY,open=L.pf.map(stairV),h=L.hall,lo=h>0?-BV:-(h?ML_HALL.V0+0.4:BV),hi=h<0?BV:h?ML_HALL.V0+0.4:BV;  // (lo..hi: on over the street into the hall)
    blk('P',f0,f1,lo,hi,Y-0.4,Y,0x9a948a);flat(f0,f1,lo,hi,Y);ceil(f0,f1,lo,hi,Y-0.41,0xbdb6aa);
    blk('P',f0-0.2,f1+0.2,lo-0.2,hi+0.2,Y+2.7,Y+2.9,ROOF);ceil(f0+0.1,f1-0.1,lo,hi,Y+2.69,0xe8e2d6);
    if(h)for(const u of [f0+0.3,f1-0.3]){const pv=h*32;blk('P',u-0.2,u+0.2,pv-0.2,pv+0.2,0.2,Y-0.4,IRON);sol(u-0.25,u+0.25,pv-0.25,pv+0.25,Y-0.4,0);}  // (a pier in the forecourt)
    // its sides: a low wall with glass above, open on the stairs' side where they come up
    const side=(u,v0,v1)=>{if(v1-v0<0.05)return;blk('P',u-0.1,u+0.1,v0,v1,Y,Y+1.05,0x7d8790);blk('GL',u-0.03,u+0.03,v0,v1,Y+1.05,Y+2.7,0xffffff);sol(u-0.15,u+0.15,v0,v1,Y+2.7,Y-0.3);};
    side(f0,lo,hi);
    const gaps=[];for(const s of [-1,1])for(const [a0,a1] of open)gaps.push([Math.min(s*a0,s*a1),Math.max(s*a0,s*a1)]);gaps.sort((a,b)=>a[0]-b[0]);
    let v0=lo;for(const [g0,g1] of gaps){side(f1,v0,g0);v0=g1;}side(f1,v0,hi);
    for(const e of [-1,1]){if(h===e)continue;blk('P',f0,f1,e*BV-0.1,e*BV+0.1,Y,Y+2.7,BRICK);sol(f0,f1,e*BV-0.15,e*BV+0.15,Y+2.7,Y-0.3);}
    for(let t=lo+3;t<hi;t+=6){at((f0+f1)/2,t,(x,z)=>k.hlamps.push(x+k.ox,Y+2.4,z+k.oz,8,0.35));blk('G',(f0+f1)/2-0.6,(f0+f1)/2+0.6,t-0.3,t+0.3,Y+2.6,Y+2.68,0xfff4dc);}}
  if(L.hall)mlHall(k,F,{R,blk,sol,flat,ceil,at,sign,flight,VD,r});
}
/* A big station's hall, across the street from its station building (h: its side; V(t): t metres from the middle that
   way): a hall in its city's colours (S.hc: walls, trim, roof; Kingsford's sandstone and slate unless given), a gallery along its station side where the footbridge comes in, a grand
   stair down; ticket counters and machines, the departures board (js/trains.js), a café, a newsagent and a bakery,
   a waiting area, people. Its town side faces a square (trees, a fountain, benches) with the name and a clock over the
   main door. The insides are on k.I (no shadows, so the hall isn't dark under its roof). */
function mlHall(k,F,{R,blk,sol,flat,ceil,at,sign,flight,VD}){const {S,W,L}=F,h=L.hall,V=t=>h*t,{U,V0,V1,SQ,H}=ML_HALL,Y=ML_BY,r=rng(hash2(S.at[0]*13|0,S.at[1]*13|0));
  const [SAND,SAND2,SLATE]=S.hc||[0xd9c7a0,0xc9b48a,0x4a5560],TILE=0xd8d0c0,WOOD=0x7a5a3a,NAVY=0x1f3b63,IRON=0x3b4652,LIN=0xeee6d4;
  const [ox,oz]=VD(h),[ix,iz]=VD(-h),kI={P:k.I,ox:k.ox,oz:k.oz,raised:k.raised},man=(u,v,fx,fz,pose='stand')=>{const rr=rng(r()*1e9|0);at(u,V(v),(x,z)=>bakePerson(k.I,x,0.2,z,fx,fz,pose,rr));};
  // a wall along u at v (va..vb thick) or along v at u, from a0 to a1, with holes [b0, b1, y0, y1, glass]
  // (on k.I: inside, its faces are never in the roof's shadow; outside it still casts one)
  const wall=(along,c0,c1,a0,a1,holes,col)=>{const cuts=[...new Set([a0,a1,...holes.flatMap(q=>[q[0],q[1]])])].filter(t=>t>=a0&&t<=a1).sort((a,b)=>a-b);
    const box=(g,b0,b1,y0,y1,c)=>along==='u'?blk(g,b0,b1,V(c0),V(c1),y0,y1,c):blk(g,c0,c1,V(b0),V(b1),y0,y1,c);
    const sbox=(b0,b1,y0,y1)=>along==='u'?sol(b0,b1,V(c0),V(c1),y1,y0):sol(c0,c1,V(b0),V(b1),y1,y0);
    for(let i=0;i<cuts.length-1;i++){const b0=cuts[i],b1=cuts[i+1],m=(b0+b1)/2,hs=holes.filter(q=>m>q[0]&&m<q[1]).sort((a,b)=>a[2]-b[2]);let y=0.2;
      for(const q of [...hs,[0,0,H,H]]){if(q[2]>y){box('I',b0,b1,y,q[2],col);sbox(b0,b1,y,q[2]);}
        if(q[4]&&q[3]>q[2]){box('GL',b0,b1,q[2],q[3],0xffffff);sbox(b0,b1,q[2],q[3]);}y=Math.max(y,q[3]);}}};
  const win=(a,b,y0,y1)=>[a,b,y0,y1,true];
  /* the walls: the station side (doors to the street, the footbridge's opening, windows), the town side (the main
     doors, tall windows), the two ends */
  wall('u',V0,V0+0.4,-U,U,[[-3,3,0.2,3.6],[F.L.FB[0],F.L.FB[1],Y,Y+2.8],win(-28,-24,2.6,5.6),win(-22,-18,2.6,5.6),win(-16,-12,2.6,5.6),win(15,19,8,11.6),win(21,25,8,11.6)],SAND);
  wall('u',V1-0.4,V1,-U,U,[[-6,6,0.2,4.4],win(-5,5,5.2,7.9),win(-28,-24,4.4,11),win(-22,-18,4.4,11),win(-16,-12,4.4,11),win(10,14,2.4,11),win(16,20,2.4,11),win(22,26,2.4,11)],SAND);
  for(const e of [-1,1])wall('v',e<0?-U:U-0.4,e<0?-U+0.4:U,V0+0.4,V1-0.4,[52,60,68,76].map(c=>win(c,c+4,e<0?4.2:3,11)),SAND);
  for(const e of [-1,1])blk('P',e*U-0.4,e*U+0.4,V(V0-0.4),V(V1+0.4),0.2,0.9,SAND2);  // (a plinth along the ends)
  blk('P',-U-0.4,U+0.4,V(V0-0.4),V(V0+0.4),H-0.6,H,SAND2);blk('P',-U-0.4,U+0.4,V(V1-0.4),V(V1+0.4),H-0.6,H,SAND2);  // (a cornice)
  // the roof: a slate gable along the hall; inside, a ceiling with lights
  at(0.5,V((V0+V1)/2),(x,z)=>{const [x0,z0]=W(-U-0.6,V(V0-0.6)),[x1,z1]=W(U+0.6,V(V1+0.6));k.P.roof((x0+x1)/2-k.ox,H,(z0+z1)/2-k.oz,Math.abs(x1-x0),7,Math.abs(z1-z0),SLATE,S.ax==='x',SAND);});
  ceil(-U+0.4,U-0.4,V(V0+0.4),V(V1-0.4),H-0.02,0xf3ecdf);
  const glowDown=(u0,u1,v0,v1,y)=>{const q=R(u0,u1,v0,v1);if(q)downQuad(k.G,q[0]-k.ox,q[1]-k.oz,q[2]-k.ox,q[3]-k.oz,y,0xfff4dc);};  // (a light panel seen from below)
  for(let u=-24;u<=24;u+=12)for(const v of [55,64,73,82]){glowDown(u-1.6,u+1.6,V(v-0.4),V(v+0.4),H-0.1);if(u%24===0&&v!==82)at(u,V(v),(x,z)=>k.hlamps.push(x+k.ox,H-1.5,z+k.oz,18,0.4));}
  // the floor: tiles with a darker border
  blk('I',-U+0.4,U-0.4,V(V0+0.4),V(V1-0.4),0.2,0.215,0xa89c86);blk('I',-U+1.4,U-1.4,V(V0+1.4),V(V1-1.4),0.2,0.22,TILE);
  /* the gallery along the station side, where the footbridge comes in, and the grand stair down into the hall */
  const G0=6,G1=U-0.4,GV=52.5,SU0=14,SU1=18,SV=GV+(Y-0.2)/0.6;
  blk('I',G0,G1,V(V0+0.4),V(GV),Y-0.35,Y,0xcfc6b4);flat(G0,G1,V(V0+0.4),V(GV),Y);ceil(G0,G1,V(V0+0.4),V(GV),Y-0.36,0xe8e2d6);
  const rail=(along,c,a0,a1)=>{if(a1-a0<0.05)return;if(along==='u'){blk('I',a0,a1,V(c-0.05),V(c+0.05),Y+1.0,Y+1.1,IRON);for(let t=a0;t<=a1;t+=1.2)blk('I',t-0.03,t+0.03,V(c-0.03),V(c+0.03),Y,Y+1,IRON);sol(a0,a1,V(c-0.1),V(c+0.1),Y+1.2,Y-0.3);}
    else{blk('I',c-0.05,c+0.05,V(a0),V(a1),Y+1.0,Y+1.1,IRON);for(let t=a0;t<=a1;t+=1.2)blk('I',c-0.03,c+0.03,V(t-0.03),V(t+0.03),Y,Y+1,IRON);sol(c-0.1,c+0.1,V(a0),V(a1),Y+1.2,Y-0.3);}};
  rail('u',GV,G0,SU0);rail('u',GV,SU1,G1);rail('v',G0,V0+0.4,GV);
  for(let u=G0+2;u<G1;u+=6){if(u>SU0-1&&u<SU1+1)continue;blk('I',u-0.18,u+0.18,V(GV-0.5),V(GV-0.14),0.2,Y-0.35,IRON);sol(u-0.2,u+0.2,V(GV-0.52),V(GV-0.12),Y-0.35,0);}
  flight(SU0,SU1,V(SV),V(GV),0.2,Y,0xcfc6b4,'v',kI);
  at((SU0+SU1)/2,V((GV+SV)/2),()=>{for(const u of [SU0,SU1]){const [ax,az]=W(u,V(GV)),[bx,bz]=W(u,V(SV));beam(k.I,[ax-k.ox,Y+1,az-k.oz],[bx-k.ox,1.2,bz-k.oz],0.1,IRON);}});
  sign('TO PLATFORMS',(F.L.FB[0]+F.L.FB[1])/2,V(V0+0.55),Y+3.2,ox,oz,0.12,0.16);
  /* ticket office (one end): counters with clerks behind glass, people queuing; ticket machines by the station door */
  const TU=-U+3,[t0,t1]=[54,74];
  blk('I',TU-0.6,TU,V(t0),V(t1),0.2,1.1,WOOD);blk('I',TU-0.65,TU+0.05,V(t0),V(t1),1.1,1.17,0xd8cdb8);blk('GL',TU-0.33,TU-0.27,V(t0),V(t1),1.17,2.6,0xffffff);
  blk('I',TU-0.6,TU,V(t0),V(t1),2.6,3.2,NAVY);sign('TICKETS',TU+0.01,V((t0+t1)/2),3.05,F.a[0],F.a[1],0.11,0.14);
  for(const e of [t0,t1])blk('I',-U+0.4,TU,V(e-0.1),V(e+0.1),0.2,3.2,LIN);sol(-U,TU,V(t0),V(t1),3.2);
  for(const v of [58,64,70]){man(-U+1.6,v,F.a[0],F.a[1]);blk('G',TU-0.62,TU-0.58,V(v-0.8),V(v+0.8),2.65,2.75,0xbfe3ff);}
  for(const [u,v] of [[TU+1.4,64],[TU+2.4,64],[TU+3.4,64.3],[TU+1.4,58]])man(u,v,-F.a[0],-F.a[1]);
  for(const c of [-13,-10,-7]){blk('I',c-0.5,c+0.5,V(V0+0.4),V(V0+1.4),0.2,2,0x2d5c8a);blk('G',c-0.3,c+0.3,V(V0+1.4),V(V0+1.45),1.3,1.8,0xbfe3ff);sol(c-0.55,c+0.55,V(V0+0.4),V(V0+1.45),2.1);}
  // the departures and arrivals boards over the station door (their pictures: js/trains.js) on dark frames
  blk('I',-9.4,3.4,V(V0+0.4),V(V0+0.6),6.9,10.5,0x1d1f22);blk('I',-23.4,-10.6,V(V0+0.4),V(V0+0.6),6.9,10.5,0x1d1f22);
  /* the waiting area: benches back to back, people sitting and standing */
  for(const u of [-6,2])for(const v of [65,70,75]){for(const e of [-1,1])at(u,V(v+e*0.3),()=>{const [ax,az]=W(u-2.2,V(v+e*0.3)),[bx,bz]=W(u+2.2,V(v+e*0.3)),[fx,fz]=VD(h*e);seat(k,ax,az,bx,bz,0.62,fx,fz);});blk('I',u-2.5,u+2.5,V(v-0.55),V(v+0.55),0.2,0.62,WOOD);blk('I',u-2.5,u+2.5,V(v-0.06),V(v+0.06),0.62,1.25,WOOD);for(const e of [-1,1])blk('I',u+e*2.5-0.06,u+e*2.5+0.06,V(v-0.55),V(v+0.55),0.2,0.85,IRON);sol(u-2.5,u+2.5,V(v-0.55),V(v+0.55),0.9);
    for(const e of [-1,1])for(const du of [-1.6,0,1.6])if(r()<0.35)man(u+du,v+e*0.75,...VD(-h*e).map(q=>q),'sit');}
  for(const [u,v] of [[-14,60],[-15,61],[6,58],[8,80],[-2,80],[12,66],[-18,77],[0,59],[24,58],[-22,62]]){const f=r()<0.5?VD(h*(r()<0.5?1:-1)):[F.a[0]*(r()<0.5?1:-1),F.a[1]*(r()<0.5?1:-1)];if(r()<0.8)man(u,v,f[0],f[1]);}
  /* the café (by the town side): its counter and a barista, tables with people */
  const CU0=19,CU1=U-0.4;blk('I',CU0,CU1,V(V1-2.4),V(V1-1.6),0.2,1.1,0x5a3e2a);blk('I',CU0,CU1,V(V1-2.45),V(V1-1.55),1.1,1.16,0xe8e0d0);sol(CU0,CU1,V(V1-2.45),V(V1-0.4),1.2);
  blk('I',CU0,CU1,V(V1-0.9),V(V1-0.4),0.2,2.4,0x6b4a32);for(let u=CU0+0.6;u<CU1-0.5;u+=1.1)blk('I',u-0.2,u+0.2,V(V1-0.95),V(V1-0.9),1.5,1.8,pick([0xd9534f,0xf0ad4e,0x5bc0de,0xffffff],r));
  man((CU0+CU1)/2-2,V1-1.2,ix,iz);man((CU0+CU1)/2+2.5,V1-1.2,ix,iz);blk('I',CU0+1,CU0+2.2,V(V1-2.3),V(V1-1.7),1.16,1.6,0x9aa1aa);
  blk('I',CU0,CU1,V(V1-2.5),V(V1-2.3),3,3.8,0x6b3e26);sign('CAFE',(CU0+CU1)/2,V(V1-2.52),3.55,ix,iz,0.14,0.18,0xffe2b0);
  for(const u of [20.5,24,27.5])for(const v of [71,75.5,80]){blk('I',u-0.45,u+0.45,V(v-0.45),V(v+0.45),0.95,1.0,0xe8e0d0);blk('I',u-0.06,u+0.06,V(v-0.06),V(v+0.06),0.2,0.95,IRON);sol(u-0.5,u+0.5,V(v-0.5),V(v+0.5),1.0);
    for(const e of [-1,1]){blk('I',u-0.25,u+0.25,V(v+e*0.95-0.25),V(v+e*0.95+0.25),0.2,0.65,WOOD);if(r()<0.5)man(u,v+e*1.05,...VD(-h*e),'sit');}}
  /* the shops along the town side: a newsagent and a bakery (counters, shelves, staff, lit names) */
  for(const [a0,a1,name,col,goods] of [[-U+0.4,-20,'NEWS',0x2f6f4f,[0xd9534f,0x5bc0de,0xf0ad4e,0xffffff,0x9b59b6]],[-18,-10,'BAKERY',0x8a5a2b,[0xe0b070,0xc98a4b,0xf3d9a4,0xa0642d]]]){
    for(const e of [a0,a1])blk('I',e-0.1,e+0.1,V(V1-5),V(V1-0.4),0.2,3.4,LIN);sol(a0-0.1,a1+0.1,V(V1-5),V(V1-0.4),3.4);
    blk('I',a0+0.1,a1-0.1,V(V1-5),V(V1-4.3),0.2,1.05,col);blk('I',a0+0.1,a1-0.1,V(V1-5.05),V(V1-4.25),1.05,1.1,0xe8e0d0);
    blk('I',a0+0.1,a1-0.1,V(V1-1),V(V1-0.4),0.2,2.6,0x8a7a62);for(let u=a0+0.5;u<a1-0.4;u+=0.6)for(const y of [0.9,1.5,2.1])blk('I',u-0.2,u+0.2,V(V1-1.05),V(V1-0.98),y,y+0.35,pick(goods,r));
    blk('I',a0,a1,V(V1-5.1),V(V1-4.9),2.9,3.6,col);sign(name,(a0+a1)/2,V(V1-5.12),3.35,ix,iz,0.12,0.16,0xfff3d6);man((a0+a1)/2,V1-3,ix,iz);if(r()<0.7)man((a0+a1)/2+1.5,V1-6.2,ox,oz);}
  // potted trees
  for(const [u,v] of [[-25,58],[25,58],[-25,78],[8,62]]){blk('I',u-0.5,u+0.5,V(v-0.5),V(v+0.5),0.2,0.8,0x8a7a62);blk('I',u-0.9,u+0.9,V(v-0.9),V(v+0.9),1.6,3.2,0x3f7a3a);blk('I',u-0.1,u+0.1,V(v-0.1),V(v+0.1),0.8,1.6,0x5a4a3a);sol(u-0.55,u+0.55,V(v-0.55),V(v+0.55),1);}
  /* outside: canopies over the doors, the name and a clock over the main door, a zebra over the street */
  blk('P',-4,4,V(V0-2.4),V(V0),3.9,4.15,SLATE);blk('P',-7.5,7.5,V(V1),V(V1+3.2),4.6,4.9,SLATE);for(const e of [-1,1])blk('P',e*7.2-0.15,e*7.2+0.15,V(V1+2.9),V(V1+3.2),0.2,4.6,IRON);
  // the name on navy boards, on both sides (each as wide as its lettering)
  const nm=S.name.toUpperCase(),bw=(n,cw)=>(n*3*cw+(n-1)*cw)/2+0.6;
  // (a letter is 3 x 5 cells, y its middle)
  blk('P',-bw(nm.length,0.36),bw(nm.length,0.36),V(V1),V(V1+0.15),8.2,12.4,NAVY);sign(nm,0,V(V1+0.2),11.25,ox,oz,0.36,0.42,0xfff3d6);sign('STATION',0,V(V1+0.2),9.15,ox,oz,0.2,0.22,0xfff3d6);
  blk('P',-bw(nm.length,0.28),bw(nm.length,0.28),V(V0-0.15),V(V0),9.1,11.7,NAVY);sign(nm,0,V(V0-0.2),10.4,ix,iz,0.28,0.38,0xfff3d6);
  blk('P',-4,4,V(V1-0.4),V(V1+0.5),H,H+5,SAND2);blk('G',-1.6,1.6,V(V1+0.5),V(V1+0.56),H+1,H+4.2,0xfff8e8);
  // (its hands at ten past ten: along the wall is u, the hour hand up and to one side, the minute hand up and to the other)
  at(0,V(V1+0.6),(x,z)=>{const c=[x,H+2.6,z],[ax,az]=F.a;beam(k.P,c,[x-ax*0.75,H+3.05,z-az*0.75],0.12,0x1d1f22);beam(k.P,c,[x+ax*0.95,H+3.15,z+az*0.95],0.08,0x1d1f22);});
  for(let v=35;v<=45;v+=1)blk('P',-2.6,2.6,V(v),V(v+0.5),0.005,0.02,0xf2f2ee);
  /* the square on the town side: paving, trees, benches, lamps, a fountain, bollards along the kerb */
  blk('P',-U,U,V(V1+0.4),V(SQ-0.6),0.2,0.215,0xc8bfae);
  for(const [u,v] of [[-22,94],[-22,104],[22,94],[22,104],[-12,108],[12,108]])at(u,V(v),(x,z)=>tree(k,x,z,1.1));
  for(const [u,v] of [[-26,99],[26,99],[-8,90],[8,90]])at(u,V(v),(x,z)=>lamp(k,x,z));
  for(const [u,v,a] of [[-15,99,1],[15,99,1]]){at(u,V(v),()=>{const [ax,az]=W(u-1.1,V(v)),[bx,bz]=W(u+1.1,V(v)),[fx,fz]=VD(1);seat(k,ax,az,bx,bz,0.65,fx,fz,true);});blk('P',u-1.4,u+1.4,V(v-0.35),V(v+0.35),0.2,0.65,WOOD);sol(u-1.4,u+1.4,V(v-0.35),V(v+0.35),0.9);}
  {const fv=100;for(const e of [-1,1]){blk('P',-4,4,V(fv+e*3.75-0.25),V(fv+e*3.75+0.25),0.2,0.75,SAND2);blk('P',e*3.75-0.25,e*3.75+0.25,V(fv-3.5),V(fv+3.5),0.2,0.75,SAND2);}
    blk('P',-3.5,3.5,V(fv-3.5),V(fv+3.5),0.2,0.6,0x4f8fb5);blk('P',-0.5,0.5,V(fv-0.5),V(fv+0.5),0.7,2.6,SAND);blk('P',-1.2,1.2,V(fv-1.2),V(fv+1.2),2.0,2.25,SAND);sol(-4,4,V(fv-4),V(fv+4),0.9);}
  for(let u=-U+0.7;u<U;u+=1.4)if(Math.abs(u)>4)at(u,V(SQ-0.6),(x,z)=>bollard(k,x,z));
}
// standing at a city station's ticket counter or machines: that station
// under a roof at a city station (no rain drawn): its building on either side, a big station's covered footbridge,
// its station hall
function mlIndoor(x,z){if(!ML.frames)return false;
  for(const F of ML.frames){if(Math.abs(x-F.mx)>140||Math.abs(z-F.mz)>140)continue;const [u,v]=F.UV(x,z),av=Math.abs(v),L=F.L,h=L.hall;
    if(Math.abs(u)<7&&av>L.B0&&av<L.B1)return true;
    if(L.FB&&u>L.FB[0]&&u<L.FB[1]&&(av<L.PB||h&&v*h>0&&v*h<ML_HALL.V0+1))return true;
    if(h&&Math.abs(u)<ML_HALL.U&&v*h>ML_HALL.V0&&v*h<ML_HALL.V1)return true;}
  return false;}
function nearStationTickets(){const p=player;if(p.car||p.inside||p.train||p.y>1.2||!ML.frames)return null;
  for(const F of ML.frames){if(Math.abs(p.x-F.mx)>130||Math.abs(p.z-F.mz)>130)continue;const [u,v0]=F.UV(p.x,p.z),v=Math.abs(v0);
    if(F.L.hall&&v0*F.L.hall>0){const U=ML_HALL.U,V0=ML_HALL.V0;if(u>-U+3&&u<-U+4.4&&v>54&&v<74)return F.S;if(v>V0+1.4&&v<V0+2.7&&[-13,-10,-7].some(c=>Math.abs(u-c)<0.6))return F.S;}  // (the hall's counters and machines)
    if(u>ML_TC&&u<ML_TC+1.3&&v>F.L.TC[0]&&v<F.L.TC[1])return F.S;
    if(u>4.1&&u<5.3&&F.L.TM.some(c=>Math.abs(v-c)<0.7))return F.S;}
  return null;}
export {ML_G,ML_PO,ML_PE,ML_PB,ML_PH,ML_PL,ML_P2,ML_P1,ML_BY,ML_HALL,ML_CW,ML_EW,ML_FW,ML_RT,ML_RX,ML_TRK,ML_TB,
  ML_XING,ML_BUF,ML_STB,mlRail,mlFrame,mlPOff,mlAddTrack,mlTrackSetup,mlDist,mlRoadD,mlRailTop,mlInStation,mlGround,
  mlCut,mlClear,mlLot,railCity,railMeadow,mlDraw,mlXing,ML_TC,mlStation,mlHall,mlIndoor,nearStationTickets};

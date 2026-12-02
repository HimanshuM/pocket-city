/* ---------- the main lines in the world: track, level crossings, stations (docs/railway-plan.md) ---------- */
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
const ML_P2=9.6,ML_P1=13.4,ML_BY=6.2;              // a big station's platform tracks (inner, outer), its footbridge's floor
const ML_CW=2.7,ML_EW=3.8,ML_FW=4.2;               // round a track: its gravel, the kerb at the bed's edge, the fence
const ML_RT=0.24,ML_RX=0.04;                       // the rails' top on the bed, and flush in a street
const ML_TRK=[],ML_TB=new Map(),ML_XING=[],ML_BUF=[],ML_STB=new Map();
const mlRail=(cx,cz)=>ML_TB.has(cx+','+cz);
// a station's frame: u along its platforms, v across; W(u, v) -> world, UV(x, z) -> [u, v]
// L: its layout across (v, each side): platforms (e: the edge by the track, b: the back), the platform tracks (po), the
// station building (B0..B1), the steps inside it (ST: top, bottom), its ticket counter (TC) and machines (TM). A big
// station (S.big): two platform tracks each side, each with its own platform; the inner platform's back is a railing
// along the through tracks, a footbridge (u FB) over every track reaches it, with stairs down to each platform
function mlFrame(S){const [mx,mz]=mlMid(S),a=S.ax==='x'?[1,0]:[0,1],n=[-a[1],a[0]],H=(S.plat||ML_PLAT)+(S.thr||ML_THROAT);
  const L=S.big?{pf:[{e:8,b:3.9,rail:true},{e:15,b:19.5}],po:[ML_P2,ML_P1],PB:19.5,B0:19.5,B1:30.5,ST:[20.5,24],TC:[24.8,29.6],TM:[25.6,28.9],FB:[8,12]}
    :{pf:[{e:ML_PE,b:ML_PB}],po:[ML_PO],PB:ML_PB,B0:13,B1:29,ST:[18,21.8],TC:[22.6,27.4],TM:[23.4,26.6]};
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
  if((au<ML_PL+2+m&&av<F.L.PB+1+m)||(au<9+m&&av<36))return true;}return false;}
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
      lineStrip(P,C,N,o0,o1,()=>0,()=>0.21,KERB,i=>own(i)&&bed(i)&&free(i,3.2)&&!wet(...mid(i,s*3.2)));
      const fon=i=>own(i)&&free(i,ML_FW)&&!mlInStation(...mid(i,s*ML_FW))&&!gpt&&mlRoadD(...mid(i,s*ML_FW))>0.6,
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
  const flight=(u0,u1,v0,v1,y0,y1,col)=>at((u0+u1)/2,(v0+v1)/2,()=>{const [ax,az]=W(u0,v0),[bx,bz]=W(u1,v1);
    if(S.ax==='x')stairsOut(k,'x',az-k.oz,bz-k.oz,ax-k.ox,bx-k.ox,y0,y1,col);else stairsOut(k,'z',ax-k.ox,bx-k.ox,az-k.oz,bz-k.oz,y0,y1,col);});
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
      // benches, name boards (facing the tracks), people waiting
      for(const u of FB?[-40,-22,28,46]:[-36,-18,18,36]){blk('P',u-1.3,u+1.3,v(b-1.3*d),v(b-0.7*d),ML_PH,ML_PH+0.45,0x7a5a3a);blk('P',u-1.3,u+1.3,v(b-0.75*d),v(b-0.6*d),ML_PH+0.45,ML_PH+1.05,0x7a5a3a);sol(u-1.3,u+1.3,v(b-1.3*d),v(b-0.6*d),ML_PH+1,ML_PH-0.3);}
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
      for(const pv of [5.95+1.0,17.2-1.0])for(const u of [FB[0]+0.3,FB[1]-0.3]){blk('P',u-0.2,u+0.2,v(pv-0.2),v(pv+0.2),ML_PH,ML_BY-0.4,IRON);sol(u-0.25,u+0.25,v(pv-0.25),v(pv+0.25),ML_BY-0.4,ML_PH-0.3);}}}
  if(FB){const BV=L.PB,[f0,f1]=FB,Y=ML_BY,open=L.pf.map(stairV);
    blk('P',f0,f1,-BV,BV,Y-0.4,Y,0x9a948a);flat(f0,f1,-BV,BV,Y);ceil(f0,f1,-BV,BV,Y-0.41,0xbdb6aa);
    blk('P',f0-0.2,f1+0.2,-BV-0.2,BV+0.2,Y+2.7,Y+2.9,ROOF);ceil(f0+0.1,f1-0.1,-BV,BV,Y+2.69,0xe8e2d6);
    // its sides: a low wall with glass above, open on the stairs' side where they come up
    const side=(u,v0,v1)=>{if(v1-v0<0.05)return;blk('P',u-0.1,u+0.1,v0,v1,Y,Y+1.05,0x7d8790);blk('GL',u-0.03,u+0.03,v0,v1,Y+1.05,Y+2.7,0xffffff);sol(u-0.15,u+0.15,v0,v1,Y+2.7,Y-0.3);};
    side(f0,-BV,BV);
    const gaps=[];for(const s of [-1,1])for(const [a0,a1] of open)gaps.push([Math.min(s*a0,s*a1),Math.max(s*a0,s*a1)]);gaps.sort((a,b)=>a[0]-b[0]);
    let v0=-BV;for(const [g0,g1] of gaps){side(f1,v0,g0);v0=g1;}side(f1,v0,BV);
    for(const e of [-1,1]){blk('P',f0,f1,e*BV-0.1,e*BV+0.1,Y,Y+2.7,BRICK);sol(f0,f1,e*BV-0.15,e*BV+0.15,Y+2.7,Y-0.3);}
    for(let t=-BV+3;t<BV;t+=6){at((f0+f1)/2,t,(x,z)=>k.hlamps.push(x+k.ox,Y+2.4,z+k.oz,8,0.35));blk('G',(f0+f1)/2-0.6,(f0+f1)/2+0.6,t-0.3,t+0.3,Y+2.6,Y+2.68,0xfff4dc);}}
}
// standing at a city station's ticket counter or machines: that station
function nearStationTickets(){const p=player;if(p.car||p.inside||p.train||p.y>1.2||!ML.frames)return null;
  for(const F of ML.frames){if(Math.abs(p.x-F.mx)>40||Math.abs(p.z-F.mz)>40)continue;const [u,v0]=F.UV(p.x,p.z),v=Math.abs(v0);
    if(u>ML_TC&&u<ML_TC+1.3&&v>F.L.TC[0]&&v<F.L.TC[1])return F.S;
    if(u>4.1&&u<5.3&&F.L.TM.some(c=>Math.abs(v-c)<0.7))return F.S;}
  return null;}

/* ---------- the metro (being built: docs/metro-plan.md) ---------- */
import * as THREE from 'three';
import {CH,clamp,lerp,rng,shade} from './util.js';
import {isLand,roadKey} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {CUSTOM,raised,solid,solidUp} from './world.js';
import {HOME_B} from './landmarks.js';
import {clockStr,sailNow} from './cruise.js';
import {parkwayAt,roadOpen} from './parkway.js';
import {RIVER_BANK,riverAt} from './river.js';
import {castleIn} from './castle.js';
import {ML_CLOSED} from './mainline.js';
import {gptAt} from './terminus.js';
import {ML_STB,mlDist} from './mltrack.js';
import {_rt,_rv,pfBoardGeo,trClock} from './trains.js';
import {AIR,AIR_X,AIR_Z,BM,BM_COL,DEPOT_AT,LAND_U,LAND_V,addNightLights,airportAt,alongLine,bmLabel,bmX,bmZ,cam,
  carThud,fadeSwap,glassMat,lineNormals,lineStrip,oBox,player,railNose,railShell,seat,seatedPerson,sideQuad,signText,
  toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// Elevated lines on viaducts about 10 m above the streets, each running down the middle of a street (so it crosses
// the other streets over their junctions) and turning at a junction in a curve of radius MT_R over the corner of the
// block inside the turn. Stations sit over one street between two junctions (platforms MT_PL either side of the
// middle). setupMetro (boot) lays the lines out, mtCheck reports what they run into (METRO.report in the console),
// mtBuild works out the heights (where two lines cross, one climbs over the other), the pillars and each block's
// share, which makeChunk draws (mtDraw); mtOnMap draws the lines on the big map.
const MT_R=50,MT_PL=30,MT_STEP=2;  // curve radius (m), half a platform's length, spacing of the laid-out points
// METRO_LINES: pts are corners in blocks (street junctions, or anywhere for the airport's spur), an optional third
// value a corner's own radius in metres; st the stations [name, x, z] in blocks, put on the nearest point of the line.
// air: the line may run inside the airport's landside strip (Pocket City airport: u < LAND_U). high: stretches that
// must be on the high level ([x, z] in blocks, half its length in metres).
const METRO_LINES=[
  // Red: along the seafront (row 3), up past the terminus's west side, east along row -1 and up to Pocket East (the
  // main line's south side; the Blue Line ends on its north side)
  {id:'red',name:'Red Line',col:'#d8362f',pts:[[-17.95,3],[6,3],[6,-1],[35,-1],[35,-6.925]],
   st:[['Westside',-17.5,3],['Seaview',-12.5,3],['Harbour Street',-7.5,3],['Southgate',-2.5,3],['Pier',1.5,3],['Cruise Terminal',4.5,3],
       ['Eastgate',11.5,-1],['Foundry Lane',16.5,-1],['Ironworks',21.5,-1],['Mill Street',26.5,-1],['Docklands',31.5,-1],['Wharf Road',35,-2.5],['Pocket East',35,-6.5]]},
  // Blue: across the middle (row -9), along the airport's south fence (row -11), down to Pocket East
  {id:'blue',name:'Blue Line',col:'#2f6fd8',pts:[[-18.9,-9],[13,-9],[13,-11],[35,-11],[35,-8.075]],
   st:[['Pocket West',-18.5,-9],['Brookfield',-13.5,-9],['Serpentine',-8.5,-9],['Elm Park',-3.5,-9],['Northfield',1.5,-9],['Northeast Depot',6.5,-9],
       ['Airport Road',11.5,-9],['Runway View',17.5,-11],['Skyfield',23.5,-11],['Eastfield',29.5,-11],['Pocket East',35,-8.5]]},
  // Green: from the seafront north through downtown (column 2), past home, over the Fleet to the castle and Northgate
  {id:'green',name:'Green Line',col:'#2e9b4f',pts:[[2,2.92],[2,-19],[-6,-19],[-6,-26.92]],
   st:[['Pier',2,2.5],['Town Square',2,-0.5],['Midtown',2,-4.5],['Northfield',2,-8.5],['Hillcrest',2,-13.5],['Fleetside',-1.5,-19],
       ['Rivermeet Castle',-6,-21.5],['Northgate',-6,-26.5]]},
  // Orange: the airport line, from Grand Pocket Terminus north (column 11), over to column 10 (the airport's west
  // street), in above the covered walkway to a station in front of the terminal, then north up the drop-off road
  // (in line with column 12), over the end of the north runway's approach lights and out of the airport to Pocket North;
  // high through the airport, over the canopy along the kerb
  {id:'orange',name:'Orange Line',col:'#ee8a1e',air:true,high:[[12,-18.5,110]],pts:[[11,2.92],[11,-10,40],[10,-10,40],[10,-17.5],[12,-17.5,30],[12,-28],[10.075,-28]],
   st:[['Grand Pocket Terminus',11,2.5],['Eastgate',11,-1.5],['Lowfield',11,-5.5],['Airport Road',11,-8.5],['Airport',11.2,-17.5],['Pocket North',10.5,-28]]},
  // Purple: up the west side (column -17) and right along the north (row -27) to the north-east
  {id:'purple',name:'Purple Line',col:'#8a4fc4',pts:[[-17,2.92],[-17,-27],[36.93,-27]],
   st:[['Westside',-17,2.5],['West Depot',-17,-3.5],['Pocket West',-17,-9.5],['Westfield',-17,-14.5],['Moorside',-17,-19.5],['Northwood',-17,-24.5],
       ['Upper Park',-12.5,-27],['Northgate',-5.5,-27],['Hilltop',1.5,-27],['Pocket North',8.5,-27],['Fleet Bridge',15.5,-27],['Northbank',22.5,-27],
       ['Cranfield',29.5,-27],['North End',36.5,-27]]},
  // Teal: from the West Depot east along row -4 past the gardens (the parkway at 6 West & 4 North), down column -2 to
  // row -1 and Town Square (by Pocket Tower), up past the stadium (column 5) and over to column 8: the Northeast
  // Depot, up beside the Fleet to Pocket North
  {id:'teal',name:'Teal Line',col:'#17a2a8',pts:[[-17.925,-4],[-2,-4],[-2,-1],[5,-1],[5,-6],[8,-6],[8,-28.925]],
   st:[['West Depot',-17.5,-4],['Westbrook',-12.5,-4],['Elmwood',-8.5,-4],['The Gardens',-4.5,-4],['Town Square',1.5,-1],['Stadium',5,-2.5],
       ['Northeast Depot',8,-9.5],['Brookside',8,-13.5],['Fleetway',8,-18.5],['Northmoor',8,-23.5],['Pocket North',8,-28.5]]},
];
const METRO={lines:[],stations:[],cross:[],report:''};

// a line laid out: its points every MT_STEP m (C, with A the distance along it and K true on curves), corners
// rounded with quarter (or any) arcs, and its stations (s along it)
function mtLay(L){const P=L.pts.map(p=>[p[0]*CH,p[1]*CH,p[2]||MT_R]),C=[],K=[],warn=[];
  const add=(x,z,k)=>{const q=C[C.length-1];if(q&&Math.hypot(x-q[0],z-q[1])<0.01)return;C.push([x,z]);K.push(k);};
  const straight=(a,b)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(l/MT_STEP));for(let i=0;i<=n;i++)add(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,false);};
  let from=P[0];
  for(let i=1;i<P.length-1;i++){const p=P[i],R=p[2],u=norm2(p[0]-P[i-1][0],p[1]-P[i-1][1]),v=norm2(P[i+1][0]-p[0],P[i+1][1]-p[1]);
    const th=Math.acos(clamp(u[0]*v[0]+u[1]*v[1],-1,1)),t=R*Math.tan(th/2);
    if(t>Math.hypot(p[0]-from[0],p[1]-from[1])+0.01||t>Math.hypot(P[i+1][0]-p[0],P[i+1][1]-p[1])/(i+1<P.length-1?2:1)+0.01)warn.push(`corner ${i} (${(p[0]/CH).toFixed(1)}, ${(p[1]/CH).toFixed(1)}) has no room for its ${R} m curve`);
    const A=[p[0]-u[0]*t,p[1]-u[1]*t],B=[p[0]+v[0]*t,p[1]+v[1]*t];let n=[-u[1],u[0]];if(n[0]*v[0]+n[1]*v[1]<0)n=[-n[0],-n[1]];
    const c=[A[0]+n[0]*R,A[1]+n[1]*R],a0=Math.atan2(A[1]-c[1],A[0]-c[0]);let a1=Math.atan2(B[1]-c[1],B[0]-c[0]);
    while(a1-a0>Math.PI)a1-=2*Math.PI;while(a1-a0<-Math.PI)a1+=2*Math.PI;
    straight(from,A);const m=Math.max(2,Math.round(Math.abs(a1-a0)*R/MT_STEP));
    for(let j=1;j<=m;j++){const a=a0+(a1-a0)*j/m;add(c[0]+R*Math.cos(a),c[1]+R*Math.sin(a),true);}
    from=B;}
  straight(from,P[P.length-1]);
  const A=[0];for(let i=1;i<C.length;i++)A.push(A[i-1]+Math.hypot(C[i][0]-C[i-1][0],C[i][1]-C[i-1][1]));
  const M={L,id:L.id,name:L.name,col:L.col,C,A,K,warn,st:[]};
  for(const [name,bx,bz] of L.st){const x=bx*CH,z=bz*CH;let bi=0,bd=1e9;C.forEach((q,i)=>{const d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;bi=i;}});
    const S={name,line:M,i:bi,s:A[bi],x:C[bi][0],z:C[bi][1],ix:[]};M.st.push(S);if(bd>3)warn.push(`${name} is ${bd.toFixed(0)} m off the line`);}
  return M;}
function norm2(x,z){const l=Math.hypot(x,z)||1;return [x/l,z/l];}
// the point and heading s along a laid-out line
function mtAt(M,s){const A=M.A;let lo=0,hi=A.length-1;s=clamp(s,0,A[hi]);while(hi-lo>1){const m=(lo+hi)>>1;if(A[m]<=s)lo=m;else hi=m;}
  const f=(s-A[lo])/((A[hi]-A[lo])||1),a=M.C[lo],b=M.C[hi];return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,b[0]-a[0],b[1]-a[1]];}

function setupMetro(){METRO.lines=METRO_LINES.map(mtLay);METRO.stations=METRO.lines.flatMap(M=>M.st);
  // interchanges: stations of other lines with the same name (within 250 m)
  for(const S of METRO.stations)for(const T of METRO.stations)if(T.line!==S.line&&T.name===S.name&&Math.hypot(T.x-S.x,T.z-S.z)<250)S.ix.push(T);
  mtCheck();mtBuild();for(const M of METRO.lines)mtTimetable(M);
  mtBoardsSetup();
  METRO.report+='\ntrains: '+METRO.lines.map(M=>`${M.name.split(' ')[0]} ${M.run.N} (every ${Math.round(M.run.H/60*10)/10} min, ${Math.round(M.run.O.T/60)} min end to end)`).join(', ');console.log(METRO.report.split('\n').pop());}

// what each line runs into, as a report in the console (METRO.report) with warnings for anything to fix
function mtCheck(){const out=[],W=[];METRO.cross=[];
  const blockWhy=(M,x,z)=>{const cx=Math.floor(x/CH),cz=Math.floor(z/CH),k=cx+','+cz;
    if(!isLand(cx,cz))return 'the sea';if(castleIn(x,z))return 'the castle';if(gptAt(cx,cz))return 'the terminus';
    if(airportAt(cx,cz)){const u=x-AIR_X;return M.L.air&&airportAt(cx,cz)===AIR&&u<LAND_U?null:'the airport';}
    if(CUSTOM[k])return 'a landmark';if(cx===HOME_B[0]&&cz===HOME_B[1])return 'home';if(DEPOT_AT.has(k))return 'a bus depot';
    if(ML_STB.has(k))return 'a main-line station';if(parkwayAt(cx,cz))return 'a parkway';return null;};
  for(const M of METRO.lines){const seen=new Set(),corners=new Set();let closed=0,river=0,rail=0;
    for(let s=0;s<=M.A[M.A.length-1];s+=4){const [x,z,dx,dz]=mtAt(M,s),fx=x/CH,fz=z/CH,onX=Math.abs(fx-Math.round(fx))*CH<1.5,onZ=Math.abs(fz-Math.round(fz))*CH<1.5;
      const alongZ=Math.abs(dz)>Math.abs(dx)*4,alongX=Math.abs(dx)>Math.abs(dz)*4;
      if((onX&&alongZ)||(onZ&&alongX)){  // over a street: is it open?
        const node=alongZ?[Math.round(fx),Math.floor(fz)]:[Math.floor(fx),Math.round(fz)],d=alongZ?[0,1]:[1,0],near=(alongZ?fz:fx)%1;
        const j=Math.abs(near-Math.round(near))*CH<7;  // (in a junction)
        if(!j&&!roadOpen(node,d)&&!(M.L.air&&airportAt(Math.floor(fx),Math.floor(fz))===AIR&&x-AIR_X<LAND_U)){const why=ML_CLOSED.has(roadKey(node,d))?'a street closed by a main-line station or curve':(blockWhy(M,x+(alongZ?-1:0)*2,z+(alongX?-1:0)*2)||'a closed street');
          if(why==='a street closed by a main-line station or curve')closed++;else{const t=`${M.name} runs along ${why} at (${fx.toFixed(1)}, ${fz.toFixed(1)})`;if(!seen.has(t)){seen.add(t);W.push(t);}}}}
      else{const why=blockWhy(M,x,z),cx=Math.floor(fx),cz=Math.floor(fz);corners.add(cx+','+cz);
        if(why){const t=`${M.name} crosses ${why} in block (${cx}, ${cz})`;if(!seen.has(t)){seen.add(t);W.push(t);}}}
      if(riverAt(x,z))river++;if(mlDist(x,z)<6)rail++;}
    // stations: on a straight, between two junctions, not too close to the next
    for(const S of M.st){
      for(let u=-MT_PL;u<=MT_PL;u+=2){const s=S.s+u,i=Math.round(s/MT_STEP);
        if(s<0||s>M.A[M.A.length-1]){W.push(`${S.name} (${M.name}): the platform runs off the end of the line`);break;}
        const [x,z]=mtAt(M,s);if(M.K[clamp(i,0,M.K.length-1)]){W.push(`${S.name} (${M.name}): the platform is on a curve`);break;}
        if(Math.hypot(x-Math.round(x/CH)*CH,z-Math.round(z/CH)*CH)<7){W.push(`${S.name} (${M.name}): the platform reaches over a junction`);break;}}}
    M.st.forEach((S,i)=>{const T=M.st[i+1];if(T&&T.s-S.s<200)W.push(`${S.name} and ${T.name} (${M.name}) are only ${(T.s-S.s).toFixed(0)} m apart`);});
    const len=M.A[M.A.length-1],gaps=M.st.slice(1).map((S,i)=>S.s-M.st[i].s);
    out.push(`${M.name}: ${(len/1000).toFixed(1)} km, ${M.st.length} stations (${gaps.length?Math.round(Math.min(...gaps))+'-'+Math.round(Math.max(...gaps)):'-'} m apart), `+
      `${M.L.pts.length-2} curves; over ${Math.round(closed*4)} m of streets closed for the main lines, ${Math.round(river*4)} m of river, `+
      `${Math.round(rail*4)} m near main-line track; curves cross the corners of blocks ${[...corners].join(' ')}`);
    W.push(...M.warn.map(w=>`${M.name}: ${w}`));}
  // where two lines cross (one will have to climb over the other): never on a curve or at a platform
  const L=METRO.lines;
  for(let a=0;a<L.length;a++)for(let b=a+1;b<L.length;b++){const P=L[a],Q=L[b];
    for(const [i0,bp] of mtBoxes(P))for(const [j0,bq] of mtBoxes(Q)){if(bp[0]>bq[2]||bq[0]>bp[2]||bp[1]>bq[3]||bq[1]>bp[3])continue;
     for(let i=i0;i<Math.min(i0+16,P.C.length);i++)for(let j=j0;j<Math.min(j0+16,Q.C.length);j++){const p=segX(P.C[i-1],P.C[i],Q.C[j-1],Q.C[j]);if(!p)continue;
      const at=`(${(p[0]/CH).toFixed(1)}, ${(p[1]/CH).toFixed(1)})`;out.push(`${P.name} crosses ${Q.name} at ${at}`);METRO.cross.push({P,Q,i,j,x:p[0],z:p[1]});
      if(P.K[i]||Q.K[j])W.push(`${P.name} and ${Q.name} cross on a curve at ${at}`);
      for(const S of [...P.st,...Q.st])if(Math.hypot(S.x-p[0],S.z-p[1])<MT_PL+6)W.push(`${P.name} and ${Q.name} cross at ${S.name}'s platform`);}}}
  out.push('interchanges: '+[...new Set(METRO.stations.filter(S=>S.ix.length).map(S=>S.name+' ('+[S,...S.ix].map(T=>T.line.name.split(' ')[0]).sort().join('/')+')'))].join(', '));
  METRO.report=out.join('\n');console.log('Metro plan:\n'+METRO.report);for(const w of W)console.warn('Metro: '+w);METRO.warnings=W;}
// a line's pieces of 16 segments, each [first segment's end index, its bounding box]
function mtBoxes(M){if(M._bx)return M._bx;M._bx=[];for(let i=1;i<M.C.length;i+=16){const b=[1e9,1e9,-1e9,-1e9];
    for(let k=i-1;k<Math.min(i+16,M.C.length);k++){const [x,z]=M.C[k];b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],z);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],z);}M._bx.push([i,b]);}
  return M._bx;}
// where segments ab and cd cross (not just touch), or null
function segX(a,b,c,d){const r=[b[0]-a[0],b[1]-a[1]],q=[d[0]-c[0],d[1]-c[1]],den=r[0]*q[1]-r[1]*q[0];if(Math.abs(den)<1e-9)return null;
  const t=((c[0]-a[0])*q[1]-(c[1]-a[1])*q[0])/den,u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/den;
  return t>0&&t<=1&&u>0&&u<=1?[a[0]+r[0]*t,a[1]+r[1]*t]:null;}

/* ---- the viaduct: heights, pillars, and what each block draws ---- */
// deck top on the low and high levels, the length of a climb between them (a cosine, steepest 5%), the deck's half
// width and thickness, each track's offset from the middle, pillar spacing, and how high things may stand under a
// curve (it crosses the corner of a block: buildings, trees and anything taller go)
const MT_Y=9,MT_YH=15.5,MT_RAMP=200,MT_HW=4.2,MT_DK=1,MT_TG=1.85,MT_SPAN=24,MT_CLR=2.2,MT_CON=0xc2bdb3,MT_WALL=0xd3cec4;
const MT_TB=new Map(),MT_PB=new Map(),MT_KEEP=new Map(),MT_ST=new Set(),MT_SB=new Map(),MT_BLK=new Map();  // block key -> [{M, i0, i1}] / [pillars] / keep-out pieces / [{S, side}] station halves / rects people walk round; streets with pillars down the middle
// the nearest point of a line to (x, z), as a distance along it
function mtNear(M,x,z){let bi=0,bd=1e9;M.C.forEach((q,i)=>{const d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;bi=i;}});return M.A[bi];}
// how high (0 low .. 1 high) a line is s along it, from its high stretches Z
function mtHigh(Z,s){let f=0;for(const [a,b] of Z){const d=s<a?a-s:s>b?s-b:0;if(d<MT_RAMP)f=Math.max(f,(1+Math.cos(Math.PI*d/MT_RAMP))/2);}return f;}
// a line's high stretches, grown to take in any station a climb would reach (a station is level) and merged where
// the climbs would meet
function mtZones(M,Z){const len=M.A[M.A.length-1];Z=Z.map(z=>[Math.max(0,z[0]),Math.min(len,z[1])]);
  for(let changed=true;changed;){changed=false;Z.sort((a,b)=>a[0]-b[0]);
    for(const z of Z)for(const S of M.st){const a=S.s-MT_PL-8,b=S.s+MT_PL+8;
      if(b>z[0]-MT_RAMP&&a<z[1]+MT_RAMP){const n0=Math.max(0,Math.min(z[0],a)),n1=Math.min(len,Math.max(z[1],b));if(n0<z[0]||n1>z[1]){z[0]=n0;z[1]=n1;changed=true;}}}
    for(let i=0;i+1<Z.length;i++)if(Z[i+1][0]-Z[i][1]<2*MT_RAMP+40){Z[i][1]=Math.max(Z[i][1],Z[i+1][1]);Z.splice(i+1,1);changed=true;i--;}}
  return Z;}
const mtZLen=Z=>Z.reduce((a,z)=>a+z[1]-z[0],0);
// can a pillar of line M stand at (x, z)? In the middle of a street (not near a junction, its zebras and turning
// traffic), or out on a lot beyond the pavement; never in a river, on a main line's track, in the sea, under the deck
// where this line is the one on top at a crossing; in the airport, off its roads, fences and approach lights, and over
// the covered walkway a portal ('portal': a leg either side, a beam across)
function mtPierOk(M,x,z){const fx=x/CH,fz=z/CH,ex=Math.abs(fx-Math.round(fx))*CH,ez=Math.abs(fz-Math.round(fz))*CH,cx=Math.floor(fx),cz=Math.floor(fz);
  if(!isLand(cx,cz))return false;
  if(airportAt(cx,cz)===AIR){const u=x-AIR_X,v=Math.abs(z-AIR_Z);if(u<150&&v<5)return 'portal';if(u<150&&Math.abs(v-40)<8||Math.abs(v-400)<6||Math.abs(v-LAND_V)<3||v>480)return false;}  // (over the covered walkway: legs either side of it)
  else if(Math.min(ex,ez)<0.6){if(Math.max(ex,ez)<13)return false;}
  else if(Math.min(ex,ez)<10)return false;
  const rv=riverAt(x,z);if(rv&&rv.e<RIVER_BANK+1)return false;
  if(mlDist(x,z)<5)return false;
  for(const c of METRO.cross)if(c.up===M&&Math.hypot(x-c.x,z-c.z)<12)return false;
  return true;}
function mtBuild(){const W=[],L=METRO.lines;
  // heights: forced high stretches, then at each crossing the line it costs least to lift (never one that must stay
  // low at another crossing)
  const Z=new Map(L.map(M=>[M,mtZones(M,(M.L.high||[]).map(([bx,bz,h])=>{const s=mtNear(M,bx*CH,bz*CH);return [s-h,s+h];}))])),low=new Map(L.map(M=>[M,[]]));
  for(const c of METRO.cross){const sP=mtNear(c.P,c.x,c.z),sQ=mtNear(c.Q,c.x,c.z);
    const opts=[[c.P,sP,c.Q,sQ],[c.Q,sQ,c.P,sP]].map(([U,su,D,sd])=>{const nz=mtZones(U,[...Z.get(U).map(z=>z.slice()),[su-16,su+16]]);
      return {U,D,sd,nz,cost:mtZLen(nz)-mtZLen(Z.get(U)),ok:mtHigh(Z.get(D),sd)===0&&low.get(U).every(s=>mtHigh(nz,s)===0)};}).sort((a,b)=>(b.ok-a.ok)||(a.cost-b.cost));
    const o=opts[0];Z.set(o.U,o.nz);low.get(o.D).push(o.sd);c.up=o.U;}
  for(const M of L){M.Z=Z.get(M);M.Y=M.A.map(s=>MT_Y+(MT_YH-MT_Y)*mtHigh(M.Z,s));M.N=lineNormals(M.C);}
  for(const c of METRO.cross){const yP=c.P.Y[c.i],yQ=c.Q.Y[c.j];if(Math.abs(yP-yQ)<MT_YH-MT_Y-0.5)W.push(`${c.P.name} and ${c.Q.name} cross without room at (${(c.x/CH).toFixed(1)}, ${(c.z/CH).toFixed(1)})`);}
  const add=(map,key,v)=>{let a=map.get(key);if(!a)map.set(key,a=[]);a.push(v);};
  for(const M of L){const n=M.C.length;
    // each block's segments (by their middles), as runs of points
    let cur=null;
    for(let i=0;i<n-1;i++){const key=Math.floor((M.C[i][0]+M.C[i+1][0])/2/CH)+','+Math.floor((M.C[i][1]+M.C[i+1][1])/2/CH);
      if(cur&&cur.key===key&&cur.i1===i)cur.i1=i+1;else{cur={M,key,i0:i,i1:i+1};add(MT_TB,key,cur);}}
    // keep-out: segments off the streets (curves over a block's corner, the airport's strip), in every block the deck
    // reaches; in the airport only above the deck's underside (its canopies and walkways stay)
    for(let i=0;i<n-1;i++){const [ax,az]=M.C[i],[bx,bz]=M.C[i+1],mx=(ax+bx)/2,mz=(az+bz)/2,ex=Math.abs(mx/CH-Math.round(mx/CH))*CH,ez=Math.abs(mz/CH-Math.round(mz/CH))*CH;
      const air=airportAt(Math.floor(mx/CH),Math.floor(mz/CH))===AIR;if(!air&&Math.min(ex,ez)<1)continue;
      const e=[ax,az,bx,bz,air?M.Y[i]-MT_DK-0.4:MT_CLR,air],m=MT_HW+1;
      for(let cx=Math.floor((Math.min(ax,bx)-m)/CH);cx<=Math.floor((Math.max(ax,bx)+m)/CH);cx++)for(let cz=Math.floor((Math.min(az,bz)-m)/CH);cz<=Math.floor((Math.max(az,bz)+m)/CH);cz++)add(MT_KEEP,cx+','+cz,e);}
    // streets the line runs along: no overtaking there (the pillars are in the middle)
    for(let i=0;i<n;i++){const [x,z]=M.C[i],fx=x/CH,fz=z/CH,ex=Math.abs(fx-Math.round(fx))*CH,ez=Math.abs(fz-Math.round(fz))*CH;
      if(ex<0.6&&ez>6)MT_ST.add(roadKey([Math.round(fx),Math.floor(fz)],[0,1]));else if(ez<0.6&&ex>6)MT_ST.add(roadKey([Math.floor(fx),Math.round(fz)],[1,0]));}
    // pillars: about every MT_SPAN m where one may stand (and one near each end)
    const P=[];let last=-1e9;const put=(i,ok)=>{const [x,z]=M.C[i],N=M.N[i];P.push({x,z,y:M.Y[i],tx:N[1],tz:-N[0],portal:ok==='portal'});last=M.A[i];};
    for(let i=0;i<n;i++){if(M.A[i]-last<MT_SPAN)continue;const ok=mtPierOk(M,...M.C[i]);if(ok)put(i,ok);}
    if(M.A[n-1]-last>10)for(let i=n-1;i>0&&M.A[n-1]-M.A[i]<14;i--){const ok=mtPierOk(M,...M.C[i]);if(ok){put(i,ok);break;}}
    for(const p of P)add(MT_PB,Math.floor(p.x/CH)+','+Math.floor(p.z/CH),p);
    const spans=P.map(p=>mtNear(M,p.x,p.z)).sort((a,b)=>a-b).map((s,i,a)=>i?s-a[i-1]:0);M.piers=P.length;M.maxSpan=Math.max(...spans);
    if(M.maxSpan>80)W.push(`${M.name}: a ${Math.round(M.maxSpan)} m span with no pillar`);
    // stations: each side's platform belongs to the block it's over (the street between them is the blocks' edge);
    // its stairs keep the pavement clear of trees and shelters, and people walk round them
    for(const S of M.st){const N=M.N[S.i];S.y=M.Y[S.i];S.py=S.y+MT_PY;S.t=[N[1],-N[0]];S.n=N;S.stair=Math.round((S.py-0.2)/0.19)*0.3;
      for(const side of [-1,1]){const [x,z]=mtW(S,0,side*5);add(MT_SB,Math.floor(x/CH)+','+Math.floor(z/CH),{S,side});
        const r=mtRect(S,side*(MT_PL-2-S.stair),side*(MT_PL+0.5),side*(MT_PLB-0.2),side*(MT_PLB+MT_SW+0.4));add(MT_KEEP,Math.floor(x/CH)+','+Math.floor(z/CH),{r,ym:0.3});
        const t=mtRect(S,side*(MT_PL-1-S.stair),side*(MT_PL-0.5),side*MT_PLB,side*(MT_PLB+MT_SW));add(MT_BLK,Math.floor(x/CH)+','+Math.floor(z/CH),t);}}}
  METRO.report+='\nviaduct: '+L.map(M=>`${M.name.split(' ')[0]} ${M.piers} pillars (longest span ${Math.round(M.maxSpan)} m), high ${Math.round(mtZLen(M.Z))} m`).join('; ')+
    '\ncrossings: '+METRO.cross.map(c=>`${c.up.name.split(' ')[0]} over ${(c.up===c.P?c.Q:c.P).name.split(' ')[0]}`).join(', ');
  console.log(METRO.report.split('\n').slice(-2).join('\n'));for(const w of W)console.warn('Metro: '+w);METRO.warnings.push(...W);}
// a block's keep-out test (null if the metro doesn't cross it off the streets): is a box (block coordinates, its top)
// allowed? any: a building's walls (k.B), gone whatever their height
function mtKeep(k,key){const L=MT_KEEP.get(key);if(!L)return null;const X=k.ox,Z=k.oz,r=MT_HW+0.6;
  return (x0,z0,x1,z1,top,any)=>{x0+=X;x1+=X;z0+=Z;z1+=Z;
    for(const e of L){if(e.r){if(top>e.ym&&x0<e.r[2]&&x1>e.r[0]&&z0<e.r[3]&&z1>e.r[1])return false;continue;}  // (a station's stairs)
      const [ax,az,bx,bz,ym,air]=e;if(top<=ym&&!(any&&!air))continue;
      for(const t of [0,0.5,1]){const px=ax+(bx-ax)*t,pz=az+(bz-az)*t,dx=Math.max(x0-px,0,px-x1),dz=Math.max(z0-pz,0,pz-z1);if(dx*dx+dz*dz<r*r)return false;}}
    return true;};}
// this block's share of the viaduct: the deck (and its underside, on k.I), low walls along both edges, two tracks (a plinth,
// sleepers and rails), buffer stops and an end wall where a line ends, and the pillars (column and crosshead, solid)
function mtDraw(k,key){const T=MT_TB.get(key),PL=MT_PB.get(key);if(!T&&!PL&&!MT_SB.has(key))return;const {P}=k,X=k.ox,Z=k.oz;
  for(const {M,i0,i1} of T||[]){const C=[],N=[];for(let i=i0;i<=i1;i++){C.push([M.C[i][0]-X,M.C[i][1]-Z,M.Y[i]]);N.push(M.N[i]);}
    lineStrip(P,C,N,-MT_HW,MT_HW,y=>y-MT_DK,y=>y,MT_CON);
    for(let i=0;i<C.length-1;i++){const a=C[i],b=C[i+1],na=N[i],nb=N[i+1],y0=a[2]-MT_DK,y1=b[2]-MT_DK;  // the underside: facing down, lit as if up, never in shadow (k.I), so it isn't black
      let q=[[a[0]-na[0]*MT_HW,y0,a[1]-na[1]*MT_HW],[a[0]+na[0]*MT_HW,y0,a[1]+na[1]*MT_HW],[b[0]+nb[0]*MT_HW,y1,b[1]+nb[1]*MT_HW],[b[0]-nb[0]*MT_HW,y1,b[1]-nb[1]*MT_HW]];
      let ar=0;for(let j=0;j<4;j++){const p=q[j],o=q[(j+1)%4];ar+=p[0]*o[2]-o[0]*p[2];}if(ar<0)q=q.reverse();k.I.quad(q,[0,1,0],0x8f8b82);}
    const wall=j=>!M.st.some(S=>Math.abs(M.A[i0+j]-S.s)<MT_PL+1&&Math.abs(M.A[i0+j+1]-S.s)<MT_PL+1);  // (no low walls along a station's platforms)
    for(const s of [-1,1])lineStrip(P,C,N,s<0?-MT_HW:MT_HW-0.22,s<0?-MT_HW+0.22:MT_HW,y=>y,y=>y+1.05,MT_WALL,wall);
    for(const t of [-MT_TG,MT_TG]){lineStrip(P,C,N,t-1.15,t+1.15,y=>y,y=>y+0.1,0x8a857c);
      for(const g of [-0.72,0.72])lineStrip(P,C,N,t+g-0.04,t+g+0.04,y=>y+0.1,y=>y+0.28,0x9aa1aa);}
    if(M.run)for(const [a,b,out] of [[M.run.xo0,M.run.xo0+MT_XO,true],[M.run.xi1-MT_XO,M.run.xi1,false]]){  // a crossover's rails, where trains change track before an end station
      const s0=Math.max(a,M.A[i0]),s1=Math.min(b,M.A[i1]);if(s1-s0<0.5)continue;const C2=[];
      for(let q=s0;q<=s1+1e-6;q+=Math.min(1,s1-q||1)){const [x,z,y]=mtTrackPt(M,q,out);C2.push([x-X,z-Z,y]);if(q>=s1)break;}
      if(C2.length<2)continue;const N2=lineNormals(C2);lineStrip(P,C2,N2,-1.1,1.1,y=>y,y=>y+0.095,0x8a857c);
      for(const g of [-0.72,0.72])lineStrip(P,C2,N2,g-0.04,g+0.04,y=>y+0.1,y=>y+0.28,0x9aa1aa);}
    const f=(1.5-M.A[i0]%1.5)%1.5;
    alongLine(C,1.5,f,(x,z,y,tx,tz)=>{for(const t of [-MT_TG,MT_TG])oBox(P,x-tz*t,z+tx*t,tx,tz,0.12,1.05,y+0.1,y+0.17,0x6e6a63);});
    for(const [e,i,d] of [[i0===0,0,-1],[i1===M.C.length-1,C.length-1,1]]){if(!e)continue;
      const [x,z,y]=C[i],[nx,nz]=N[i],tx=nz*d,tz=-nx*d;  // (out of the end)
      sideQuad(P,[x+nx*MT_HW,z+nz*MT_HW],[x-nx*MT_HW,z-nz*MT_HW],y-MT_DK,y,y-MT_DK,y,[tx,tz],MT_CON);
      oBox(P,x-tx*0.11,z-tz*0.11,tx,tz,0.11,MT_HW,y,y+1.05,MT_WALL);
      for(const t of [-MT_TG,MT_TG]){const bx=x-tx*2.2+nx*t,bz=z-tz*2.2+nz*t;oBox(P,bx,bz,tx,tz,0.35,1.0,y+0.1,y+1.2,0xc23a2e);oBox(P,bx-tx*0.36,bz-tz*0.36,tx,tz,0.02,0.9,y+0.55,y+0.85,0xf2c230);}}}
  for(const h of MT_SB.get(key)||[])mtStation(k,h.S,h.side);
  for(const p of PL||[]){const x=p.x-X,z=p.z-Z,yb=p.y-MT_DK;
    if(p.portal){for(const s of [-5.6,5.6]){const lx=x-p.tz*s,lz=z+p.tx*s;oBox(P,lx,lz,p.tx,p.tz,0.55,0.55,0,yb-0.9,MT_CON);solid(k,lx,lz,0.8,0.8,yb);}
      oBox(P,x,z,p.tx,p.tz,0.7,6.2,yb-0.9,yb,MT_CON);continue;}
    oBox(P,x,z,p.tx,p.tz,0.6,0.6,0,yb-0.9,MT_CON);oBox(P,x,z,p.tx,p.tz,0.8,3.3,yb-0.9,yb,MT_CON);solid(k,x,z,0.85,0.85,yb);}}

/* ---- stations ---- */
// open stairs (like stairsOut, walked the same way): thin treads, a sloped underside (k.I) and a glass balustrade
// sloping up each side, so from the street they're stairs, not a wall
function mtStairs(k,ax,c0,c1,b,t,y0,y1,col){const n=Math.max(2,Math.round((y1-y0)/0.19)),{P}=k,c=(c0+c1)/2,w=Math.abs(c1-c0),at=(p,q)=>ax==='x'?[p,q]:[q,p];
  for(let i=0;i<n;i++){const p0=b+(t-b)*i/n,p1=b+(t-b)*(i+1)/n,m=(p0+p1)/2,l=Math.abs(p1-p0)+0.02,h=y0+(y1-y0)*(i+1)/n;
    const [x,z]=at(m,c);P.box(x,h-0.24,z,ax==='x'?l:w,0.24,ax==='x'?w:l,i&1?col:shade(col,0.94));}
  const rb=y0+(y1-y0)/n-0.24,A=at(b,c0),B=at(b,c1),C=at(t,c1),D=at(t,c0),q=[[A[0],rb,A[1]],[B[0],rb,B[1]],[C[0],y1-0.24,C[1]],[D[0],y1-0.24,D[1]]];
  let ar=0;for(let j=0;j<4;j++){const u=q[j],o=q[(j+1)%4];ar+=u[0]*o[2]-o[0]*u[2];}k.I.quad(ar<0?q.reverse():q,[0,1,0],0x9a958c);
  for(const cc of [c0,c1]){const a=at(b,cc),e=at(t,cc),d=ax==='x'?[0,Math.sign(cc-c)]:[Math.sign(cc-c),0];
    for(const f of [1,-1])sideQuad(P,a,e,y0-0.05,y0+1.0,y1-0.3,y1+1.0,[d[0]*f,d[1]*f],0xa9c3d0);}
  k.raised.push(ax==='x'?{x0:k.ox+Math.min(b,t),x1:k.ox+Math.max(b,t),z0:k.oz+Math.min(c0,c1),z1:k.oz+Math.max(c0,c1),ax,b:k.ox+b,t:k.ox+t,y0,y1,n}
    :{x0:k.ox+Math.min(c0,c1),x1:k.ox+Math.max(c0,c1),z0:k.oz+Math.min(b,t),z1:k.oz+Math.max(b,t),ax,b:k.oz+b,t:k.oz+t,y0,y1,n});}
// a station's frame: u along the line from its middle, v across (+ to the line's right); platforms either side of the
// tracks from MT_PLE to MT_PLB across, MT_PY above the deck; a canopy MT_CAN over them; stairs MT_SW wide beside each
// platform's back, from the pavement up to its far end (one at each end, on opposite sides)
const MT_PY=1,MT_PLE=3.35,MT_PLB=6.9,MT_CAN=4,MT_SW=1.8;
const mtW=(S,u,v)=>[S.x+S.t[0]*u+S.n[0]*v,S.z+S.t[1]*u+S.n[1]*v];
function mtRect(S,u0,u1,v0,v1){const a=mtW(S,u0,v0),b=mtW(S,u1,v1);return [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];}
const mtCol=M=>parseInt(M.col.slice(1),16);
// is (x, z) on a station's stairs? (people walk round them: js/people.js)
function mtBlocked(x,z){const L=MT_BLK.get(Math.floor(x/CH)+','+Math.floor(z/CH));if(!L)return false;for(const r of L)if(x>r[0]&&x<r[2]&&z>r[1]&&z<r[3])return true;return false;}
// the face (for signText) pointing along (fx, fz)
const mtFace=(fx,fz)=>Math.abs(fx)>Math.abs(fz)?(fx>0?'+x':'-x'):(fz>0?'+z':'-z');
// one side of a station, drawn by the block it's over: the platform (paved, a yellow edge line, an invisible barrier
// at the edge, railings at the ends and along the back with a gap onto the stairs), benches, the canopy (posts, a roof
// with its underside on k.I, fascias in the line's colour, a strip of light and night lights), name boards facing the
// tracks and the name along the outside, the stairs down to the pavement and a lit M sign at their foot
function mtStation(k,S,s){const {P,G}=k,X=k.ox,Z=k.oz,M=S.line,col=mtCol(M),y=S.y,py=S.py,PL=MT_PL,ax=Math.abs(S.t[0])>0.5;
  const R=(u0,u1,v0,v1)=>{const r=mtRect(S,u0,u1,v0,v1);return [(r[0]+r[2])/2-X,(r[1]+r[3])/2-Z,r[2]-r[0],r[3]-r[1]];};
  const box=(u0,u1,v0,v1,y0,y1,c,g=P)=>{const [x,z,sx,sz]=R(u0,u1,v0,v1);g.box(x,y0,z,sx,y1-y0,sz,c);};
  const sol=(u0,u1,v0,v1,top,bot)=>{const [x,z,sx,sz]=R(u0,u1,v0,v1);solidUp(k,x,z,sx/2,sz/2,top,bot);};
  const under=(u0,u1,v0,v1,yy,c)=>{const [x,z,sx,sz]=R(u0,u1,v0,v1);k.I.quad([[x-sx/2,yy,z-sz/2],[x+sx/2,yy,z-sz/2],[x+sx/2,yy,z+sz/2],[x-sx/2,yy,z+sz/2]],[0,1,0],c);};  // (facing down, lit as if up)
  const v0=s*MT_PLE,v1=s*MT_PLB,vb=s*(MT_PLB+0.25);
  // the platform
  box(-PL,PL,v0,v1,y-MT_DK,py,0xcfcac0);under(-PL,PL,v0,v1,y-MT_DK,0x8f8b82);
  box(-PL,PL,s*(MT_PLE+0.12),s*(MT_PLE+0.32),py,py+0.012,0xf2c230);
  {const [x,z,sx,sz]=R(-PL,PL,v0,v1);raised(k,x,z,sx/2,sz/2,py);}
  sol(-PL,PL,s*(MT_PLE-0.1),v0,py+2.6,py-0.4);  // (the edge: you can't walk onto the track)
  for(const u of [-PL,PL]){const ve=u*s>0?v1+s*MT_SW:v1;box(u-0.05,u+0.05,v0,ve,py,py+1.1,0x7d8a94);sol(u-0.1,u+0.1,v0,ve,py+1.2,py-0.4);}  // (at the stairs' end, across their top too)
  const gap=[s*(PL-3.2),s*(PL-0.1)].sort((a,b)=>a-b);  // (onto the stairs)
  for(const [a,b] of [[-PL,gap[0]],[gap[1],PL]]){if(b-a<0.2)continue;
    box(a,b,v1-s*0.06,v1+s*0.04,py,py+1.1,0x9fbccc);box(a,b,v1-s*0.08,v1+s*0.06,py+1.05,py+1.15,0x5b6670);sol(a,b,v1-s*0.1,v1+s*0.1,py+1.2,py-0.4);}
  for(const u of [-10,8]){box(u-1.2,u+1.2,s*(MT_PLB-1.1),s*(MT_PLB-0.6),py,py+0.5,0x7a5a3c);const [ax,az]=mtW(S,u-1,s*(MT_PLB-0.85)),[bx,bz]=mtW(S,u+1,s*(MT_PLB-0.85));seat(k,ax,az,bx,bz,py+0.5,-s*S.n[0],-s*S.n[1]);}  // (to sit on, facing the tracks: js/seats.js)
  // the canopy
  const yr=py+MT_CAN;
  for(let u=-PL+3;u<=PL-3;u+=9){box(u-0.1,u+0.1,s*(MT_PLB-0.55),s*(MT_PLB-0.35),py,yr,0x5b6670);}
  box(-PL+1,PL-1,s*(MT_PLE-0.7),vb,yr,yr+0.22,0xe9e6df);under(-PL+1,PL-1,s*(MT_PLE-0.7),vb,yr,0xd8d4cc);
  box(-PL+1,PL-1,vb,vb+s*0.12,yr-0.3,yr+0.35,col);box(-PL+1,PL-1,s*(MT_PLE-0.82),s*(MT_PLE-0.7),yr-0.3,yr+0.35,col);
  box(-PL+4,PL-4,s*(MT_PLE+1.1),s*(MT_PLE+1.35),yr-0.06,yr,0xffffff,G);
  for(const u of [-18,0,18]){const [x,z]=mtW(S,u,s*(MT_PLE+1.8));k.hlamps.push(x,yr-0.2,z,9,0.32);}
  // the name: on boards facing the tracks, and along the outside of the canopy
  const name=S.name.toUpperCase(),fIn=mtFace(-s*S.n[0],-s*S.n[1]),fOut=mtFace(s*S.n[0],s*S.n[1]);
  {const c=0.075,w=name.length*4*c+0.5;
    for(const u of [-14,14]){box(u-w/2,u+w/2,s*(MT_PLE+0.3),s*(MT_PLE+0.38),py+2.45,py+3.1,0x1f2a3a);box(u-w/2,u+w/2,s*(MT_PLE+0.28),s*(MT_PLE+0.4),py+3.1,py+3.2,col);
      for(const t of [-1,1])box(u+t*(w/2-0.3)-0.03,u+t*(w/2-0.3)+0.03,s*(MT_PLE+0.32),s*(MT_PLE+0.36),py+3.2,yr,0x5b6670);
      const [x,z]=mtW(S,u,s*(MT_PLE+0.27));signText(G,name,x-X,py+2.59,z-Z,c,0xffffff,fIn);}}
  {const c=0.1,[x,z]=mtW(S,0,vb+s*0.14);signText(G,name,x-X,yr-0.22,z-Z,c,0xffffff,fOut);}
  // the next-train display's frame and the two rods it hangs from (its picture: MT_BOARDS)
  box(MT_BU-0.05,MT_BU+0.05,s*(MT_BV-1.38),s*(MT_BV+1.38),py+MT_BY-0.47,py+MT_BY+0.47,0x1d1f22);
  for(const d of [-1.1,1.1])box(MT_BU-0.025,MT_BU+0.025,s*(MT_BV+d)-0.025,s*(MT_BV+d)+0.025,py+MT_BY+0.47,yr,0x5b6670);
  // the stairs, from the pavement up to the platform's far end, and the M sign at their foot
  {const L=S.stair,ut=s*(PL-0.4),ub=s*(PL-0.4-L),[xa,za]=mtW(S,ub,v1),[xb,zb]=mtW(S,ut,v1+s*MT_SW);
    if(ax)mtStairs(k,'x',za-Z,zb-Z,xa-X,xb-X,0.2,py,0xbdb8ae);else mtStairs(k,'z',xa-X,xb-X,za-Z,zb-Z,0.2,py,0xbdb8ae);
    sol(ub,ut,v1+s*(MT_SW-0.05),v1+s*(MT_SW+0.12),py+1.2,0);  // (the outer side: you can't step off)
    const um=ub-s*1.2,vm=s*6.45,[x,z]=mtW(S,um,vm);  // (by the kerb, in front of their foot)
    P.box(x-X,0.2,z-Z,0.18,3.1,0.18,0x3e444c);solid(k,x-X,z-Z,0.15,0.15,3.3);
    G.box(x-X,3.0,z-Z,ax?0.16:0.9,0.9,ax?0.9:0.16,col);
    for(const f of [1,-1]){const fx=S.t[0]*-s*f,fz=S.t[1]*-s*f;signText(G,'M',x-X+fx*0.09,3.18,z-Z+fz*0.09,0.11,0xffffff,mtFace(fx,fz));}}}

/* ---- trains: a timetable kept by the game clock ---- */
// Each line has its own two tracks, so its trains only shuttle end to end: out on the right-hand track (+N), calling
// at every station, over a crossover onto the other track just before the far end's platform, standing MT_TURN s,
// back the same way, over the crossover at the near end. Where a train is comes only from the clock (trClock, game
// minutes counted as seconds), so they keep time when you hold T or sleep. The motion of a trip is worked out once
// (mtProfile: speed limits, accelerating and braking, MT_DWELL s at each stop) as keyframes of [time, distance]; a
// line's N trains are evenly spaced round its cycle (about every MT_HEAD s).
const MT_CL=16.6,MT_CG=0.8,MT_CARS=3,MT_TL=MT_CARS*MT_CL+(MT_CARS-1)*MT_CG,MT_V=17,MT_VC=8.5,MT_ACC=1,MT_BRK=0.9,MT_DWELL=20,MT_TURN=40,MT_HEAD=240;
const MT_XO=46;  // a crossover's length, ending 8 m before the end station's platform
// a trip's motion: from distance 0 to D along it, with a speed limit vmax(d) and stops (distances, ascending); returns
// keyframes K [[t, d], ...] (standing at a stop: two with the same d) and the stops' arrival and departure times
function mtProfile(D,vmax,stops,dwell){const n=Math.ceil(D),ds=D/n,v=new Float32Array(n+1),stop=new Set(stops.map(d=>Math.round(d/ds)));
  for(let j=0;j<=n;j++)v[j]=vmax(j*ds);v[0]=0;v[n]=0;for(const j of stop)v[j]=0;
  for(let j=1;j<=n;j++)if(!stop.has(j)&&j<n)v[j]=Math.min(v[j],Math.sqrt(v[j-1]*v[j-1]+2*MT_ACC*ds));
  for(let j=n-1;j>=0;j--)if(!stop.has(j)&&j>0)v[j]=Math.min(v[j],Math.sqrt(v[j+1]*v[j+1]+2*MT_BRK*ds));
  const K=[[0,0]],at=[];let t=0;
  for(let j=1;j<=n;j++){t+=2*ds/Math.max(0.6,v[j-1]+v[j]);K.push([t,j*ds]);if(stop.has(j)&&j<n){at.push([t,t+dwell]);t+=dwell;K.push([t,j*ds]);}}
  return {K,T:t,D,at};}
// distance along a trip at time t (binary search of its keyframes)
function mtProfAt(Pf,t){const K=Pf.K;if(t<=0)return 0;if(t>=Pf.T)return Pf.D;let lo=0,hi=K.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(K[m][0]<=t)lo=m;else hi=m;}
  const a=K[lo],b=K[hi];return a[1]+(b[1]-a[1])*((t-a[0])/((b[0]-a[0])||1));}
// sideways offset of a train's track at s: + going out, - coming back; easing across at the crossovers
const mtSmooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
function mtLat(M,s,out){const R=M.run;
  if(out)return s>R.xo0?MT_TG-2*MT_TG*mtSmooth((s-R.xo0)/MT_XO):MT_TG;
  return s<R.xi1?-MT_TG+2*MT_TG*mtSmooth((R.xi1-s)/MT_XO):-MT_TG;}
function mtTimetable(M){const st=M.st,first=st[0],last=st[st.length-1],len=M.A[M.A.length-1];
  const R=M.run={xo0:last.s-MT_PL-8-MT_XO,xi1:first.s+MT_PL+8+MT_XO};
  const curve=s=>M.K[clamp(Math.round(s/MT_STEP),0,M.K.length-1)];
  const vm=s=>(curve(s)||curve(s-MT_TL)?MT_VC:(s>R.xo0-4&&s<R.xo0+MT_XO+MT_TL)||(s<R.xi1+4&&s>R.xi1-MT_XO-MT_TL)?MT_VC:MT_V);
  // out: the front from just inside the first platform's far end to the last platform's far end
  const o0=first.s-MT_PL+2+MT_TL,o1=last.s+MT_PL-2,i0=last.s+MT_PL-2-MT_TL,i1=first.s-MT_PL+2;
  R.o0=o0;R.i0=i0;
  R.O=mtProfile(o1-o0,d=>vm(o0+d),st.slice(1,-1).map(S=>S.s+MT_PL-2-o0),MT_DWELL);
  R.I=mtProfile(i0-i1,d=>vm(i0-d),st.slice(1,-1).reverse().map(S=>i0-(S.s-MT_PL+2)),MT_DWELL);
  R.P=R.O.T+MT_TURN+R.I.T+MT_TURN;R.N=Math.max(1,Math.round(R.P/MT_HEAD));R.H=R.P/R.N;
  // when a train stands at each platform in one cycle (from the start of a trip out): {ta, td, dest, via}; the
  // platforms trains use: the + side going out, the - side coming back, and at each end the one they cross over to
  for(const S of st)S.ev={'1':[],'-1':[]};const n=st.length,ib=R.O.T+MT_TURN;
  R.O.at.forEach(([ta,td],k)=>st[k+1].ev['1'].push({ta,td,dest:last,via:st.slice(k+2)}));
  last.ev['-1'].push({ta:R.O.T,td:ib,dest:first,via:st.slice(0,-1).reverse()});
  R.I.at.forEach(([ta,td],k)=>st[n-2-k].ev['-1'].push({ta:ib+ta,td:ib+td,dest:first,via:st.slice(0,n-2-k).reverse()}));
  first.ev['1'].push({ta:ib+R.I.T,td:R.P,dest:last,via:st.slice(1)});
  R.trains=Array.from({length:R.N},(_,k)=>({k,M}));}
// where train t is now: its front's s, which way (out), and the station it stands at (or null)
function mtTrainState(t,now){const R=t.M.run,c=((now+t.k*R.H)%R.P+R.P)%R.P;let out,d,stand=null;
  if(c<R.O.T){out=true;d=mtProfAt(R.O,c);t.s=R.o0+d;}
  else if(c<R.O.T+MT_TURN){out=true;t.s=R.o0+R.O.D;stand=t.M.st[t.M.st.length-1];}
  else if(c<R.O.T+MT_TURN+R.I.T){out=false;d=mtProfAt(R.I,c-R.O.T-MT_TURN);t.s=R.i0-d;}
  else{out=false;t.s=R.i0-R.I.D;stand=t.M.st[0];}
  t.out=out;
  if(!stand)for(const S of t.M.st){const f=out?S.s+MT_PL-2:S.s-MT_PL+2;if(Math.abs(t.s-f)<0.7&&t.c%1>=0){stand=S;break;}}
  t.stand=stand;t.c=c;return t;}
// the cars: a cab car (cab at -z) and a middle car, in a line's colours (body), and their windows and lamps shared by
// every line (lit: glowMat); all instanced, so every metro train is a few draw calls
const MT_NOSE={len:1.4,sy:0.82,p:4};  // (a cab's front: js/railkit.js railShell)
function mtCarGeo(cab,col){const B=new GB(),hl=MT_CL/2,W=1.4,BODY=0xe9ebec,ROOF=0xc9ccd0,DARK=0x2b2e33;
  for(const z of [-hl+2.6,hl-2.6])B.box(0,0.3,z,2.2,0.6,2.4,DARK);
  B.box(0,0.65,0,2.5,0.3,MT_CL-1,0x3a3d44);
  // the body: rounded under the sides and over the roof, stripes in the line's colour; a cab's front rounded and
  // a little sloped, its lower half in the line's colour under a dark windscreen
  const prof=[[1.24,0.95],[1.34,1.0],[1.39,1.08],[1.4,1.15],[1.4,1.45],[1.4,3.3],[1.4,3.45],[1.37,3.62],[1.29,3.77],[1.15,3.87],[0.9,3.93],[0.45,3.96],[0,3.97]];
  railShell(B,prof,cab?-hl:-hl+0.1,hl-0.1,(x,y,t)=>t<0.75&&y>2.2&&y<3.5?0x2a3440:t<0.75&&y<2.2?col:(y>1.15&&y<1.45)||(y>3.3&&y<3.45)?col:y<3.62?BODY:ROOF,
    {nose:cab?MT_NOSE:null,end:()=>BODY});
  for(const sd of [-1,1])for(const z of [-hl/2-0.4,hl/2+0.4])B.box(sd*(W+0.02),1.15,z,0.04,2.1,1.4,col);  // (doors in the line's colour)
  for(const e of cab?[1]:[-1,1])B.box(0,1.0,e*(hl-0.05),1.4,2.4,0.2,DARK);
  return B.build();}
function mtGlowGeo(cab,lamp){const G=new GB(),hl=MT_CL/2,W=1.4;
  if(lamp!=null){const t=0.1,[sx,sy]=railNose(MT_NOSE,t),z=-hl+MT_NOSE.len*t;for(const sd of [-1,1])G.box(sd*0.85,0.95+0.5*sy-0.1,z-0.06,0.32,0.2,0.2,lamp);return G.build();}
  for(const sd of [-1,1])for(let z=-hl+(cab?2.6:1.2);z<hl-1.1;z+=2.05)if(Math.abs(Math.abs(z)-(hl/2+0.4))>1.1)G.box(sd*(W+0.015),1.95,z,0.03,1.05,1.6,0xa9b8c4);
  return G.build();}
const MTR={mesh:null};
function mtTrainsInit(){const mat=new THREE.MeshLambertMaterial({vertexColors:true});if(typeof addNightLights==='function')addNightLights(mat);
  const inst=(geo,m,n)=>{const x=new THREE.InstancedMesh(geo,m,n);x.frustumCulled=false;x.castShadow=m===mat;x.receiveShadow=m===mat;x.count=0;scene.add(x);return x;};
  const tot=METRO.lines.reduce((a,M)=>a+M.run.N,0);
  MTR.body=METRO.lines.map(M=>{const c=mtCol(M),n=M.run.N;return {cab:inst(mtCarGeo(true,c),mat,n*2),mid:inst(mtCarGeo(false,c),mat,n*(MT_CARS-2))};});
  MTR.win={cab:inst(mtGlowGeo(true),glowMat,tot*2),mid:inst(mtGlowGeo(false),glowMat,tot*(MT_CARS-2))};
  MTR.lamp={w:inst(mtGlowGeo(true,0xffffff),glowMat,tot),r:inst(mtGlowGeo(true,0xff2a2a),glowMat,tot)};MTR.mesh=true;}
const _mtq=new THREE.Quaternion(),_mte=new THREE.Euler(0,0,0,'YXZ'),_mtp=new THREE.Vector3(),_mts=new THREE.Vector3(1,1,1),_mtm=new THREE.Matrix4();
// a point on the track of a train going out (or back) at s: [x, z, y]
function mtTrackPt(M,s,out){const [x,z,dx,dz]=mtAt(M,s),l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,o=mtLat(M,s,out),A=M.A;
  let i=Math.min(A.length-2,Math.max(0,Math.floor(s/MT_STEP)));while(i>0&&A[i]>s)i--;while(i<A.length-2&&A[i+1]<s)i++;
  const f=clamp((s-A[i])/((A[i+1]-A[i])||1),0,1);return [x+nx*o,z+nz*o,M.Y[i]+(M.Y[i+1]-M.Y[i])*f];}
// a car's pose: the train's cars counted from its low-s end (j 0..MT_CARS-1, so a car keeps its place when the train
// reverses), each between its two bogies on the track: middle [x, y, z], h the heading toward +s, p its pitch
function mtCarPose(t,j){const M=t.M,lo=t.out?t.s-MT_TL:t.s,sc=lo+j*(MT_CL+MT_CG)+MT_CL/2,a=mtTrackPt(M,sc+MT_CL/2-2.6,t.out),b=mtTrackPt(M,sc-MT_CL/2+2.6,t.out);
  const dx=a[0]-b[0],dz=a[1]-b[1];return {x:(a[0]+b[0])/2,y:(a[2]+b[2])/2,z:(a[1]+b[1])/2,h:Math.atan2(-dx,-dz),p:Math.atan2(a[2]-b[2],Math.hypot(dx,dz)),sc};}
// every frame: place each train within MT_SEE of the camera (the cab cars face out of each end, the lamps white at the
// front and red at the back); the windows of the car you're riding in are left out, so you see out
const MT_SEE=1100;
function updateMetro(){if(!METRO.lines.length)return;if(!MTR.mesh)mtTrainsInit();const now=trClock(),cx=camera.position.x,cz=camera.position.z,R=player.train&&player.train.metro?player.train:null;
  const set=(mesh,i,x,y,z,h,p)=>{_mte.set(p,h,0);_mtq.setFromEuler(_mte);_mtp.set(x,y,z);_mtm.compose(_mtp,_mtq,_mts);mesh.setMatrixAt(i,_mtm);};
  let wc=0,wm=0,lw=0,lr=0;
  METRO.lines.forEach((M,li)=>{const B=MTR.body[li];let nc=0,nm=0;
    for(const t of M.run.trains){mtTrainState(t,now);const c=mtCarPose(t,1);t.x=c.x;t.z=c.z;
      if(Math.hypot(c.x-cx,c.z-cz)>MT_SEE&&!(R&&R.t===t)){t.vis=false;continue;}t.vis=true;
      for(let j=0;j<MT_CARS;j++){const q=j===1?c:mtCarPose(t,j),inside=R&&R.t===t&&R.j===j&&R.view==='in';
        if(j===0||j===MT_CARS-1){const back=j===0,h=back?q.h+Math.PI:q.h,p=back?-q.p:q.p,lead=back!==t.out;  // (the low-s cab faces -s)
          set(B.cab,nc++,q.x,q.y,q.z,h,p);if(!inside)set(MTR.win.cab,wc++,q.x,q.y,q.z,h,p);if(lead)set(MTR.lamp.w,lw++,q.x,q.y,q.z,h,p);else set(MTR.lamp.r,lr++,q.x,q.y,q.z,h,p);}
        else{set(B.mid,nm++,q.x,q.y,q.z,q.h,q.p);if(!inside)set(MTR.win.mid,wm++,q.x,q.y,q.z,q.h,q.p);}}}
    B.cab.count=nc;B.mid.count=nm;B.cab.visible=nc>0;B.mid.visible=nm>0;B.cab.instanceMatrix.needsUpdate=B.mid.instanceMatrix.needsUpdate=true;});
  for(const [m,n] of [[MTR.win.cab,wc],[MTR.win.mid,wm],[MTR.lamp.w,lw],[MTR.lamp.r,lr]]){m.count=n;m.visible=n>0;m.instanceMatrix.needsUpdate=true;}
  updateMetroBoards(now);}

/* ---- next-train displays: one per platform, hanging from the canopy, read from either end of the platform ---- */
// Each is two faces back to back on its own canvas (pfBoardGeo, js/trains.js), made the first time you're near and
// redrawn every second within MT_BSEE. The times come from the platform's events (S.ev, worked out by mtTimetable)
// and where each train is in its cycle, so they're exact; shown on the game clock like every other board.
const MT_BU=4,MT_BV=MT_PLE+1.65,MT_BY=2.75,MT_BSEE=130,MT_BOARDS=[];
function mtBoardsSetup(){const geo=pfBoardGeo(2.6,0.85,0.05);
  for(const S of METRO.stations)for(const side of [-1,1]){const [x,z]=mtW(S,MT_BU,side*MT_BV),m=new THREE.Mesh(geo,null);
    m.position.set(x,S.py+MT_BY,z);m.rotation.y=Math.atan2(S.t[0],S.t[1]);m.visible=false;scene.add(m);MT_BOARDS.push({S,side,m,cv:null,tex:null,t:0});}}
// the next trains at a platform: [{dt (game minutes till it leaves), ta (till it gets in; <= 0: standing there), dest, via}]
function mtNextAt(S,side,now){const R=S.line.run,ev=S.ev[side>0?'1':'-1'],out=[];
  for(const t of R.trains){const c=((now+t.k*R.H)%R.P+R.P)%R.P;
    for(const e of ev){let ta=((e.ta-c)%R.P+R.P)%R.P,td=((e.td-c)%R.P+R.P)%R.P;if(td<ta){ta-=R.P;}out.push({ta,td,dest:e.dest,via:e.via});}}
  return out.sort((a,b)=>a.td-b.td);}
function updateMetroBoards(now){const cx=camera.position.x,cz=camera.position.z,T=performance.now()/1000,wall=sailNow();
  for(const B of MT_BOARDS){const p=B.m.position;B.m.visible=Math.abs(p.x-cx)<MT_BSEE&&Math.abs(p.z-cz)<MT_BSEE;if(!B.m.visible||T<B.t)continue;B.t=T+1;
    if(!B.cv){B.cv=document.createElement('canvas');B.cv.width=512;B.cv.height=168;B.tex=new THREE.CanvasTexture(B.cv);B.m.material=new THREE.MeshBasicMaterial({map:B.tex});}
    const c=B.cv.getContext('2d'),M=B.S.line,d=mtNextAt(B.S,B.side,now),n=d[0],at=m=>clockStr(((wall+m)%1440+1440)%1440);
    const fit=(txt,fs,min,y,col,bold)=>{const f=()=>(bold?'bold ':'')+fs+'px monospace';c.font=f();while(c.measureText(txt).width>488&&fs>min){fs--;c.font=f();}
      if(c.measureText(txt).width>488)txt=txt.slice(0,Math.floor(488/c.measureText('M').width)-1)+'…';c.fillStyle=col;c.fillText(txt,12,y);};
    c.fillStyle='#101114';c.fillRect(0,0,512,168);c.fillStyle=M.col;c.fillRect(0,0,512,32);c.textBaseline='top';
    c.font='bold 19px monospace';c.fillStyle='#ffffff';c.fillText(M.name.toUpperCase(),12,7);c.textAlign='right';c.fillText(at(0),500,7);c.textAlign='left';
    if(!n){fit('No trains from this platform',26,14,52,'#ffd46b',true);fit('Trains to '+(B.S===M.st[0]?M.st[M.st.length-1]:M.st[0]).name+' leave from the other side',17,11,96,'#e8dcc0');}
    else{const on=n.ta<=0;
      fit((on?'NOW  ':at(n.td)+'  ')+n.dest.name,32,20,44,on?'#7dff9a':'#ffd46b',true);
      fit(on?'Doors open, departs '+at(n.td):'Arrives '+at(n.ta)+', departs '+at(n.td),17,11,86,'#9fd3ff');
      fit(n.via.length>1?'Calling at '+n.via.map(S=>S.name).join(', '):'Then '+n.dest.name+' only',17,11,112,'#e8dcc0');
      if(d[1])fit('Then '+at(d[1].td)+' '+d[1].dest.name,15,11,142,'#9a8f78');}
    B.tex.needsUpdate=true;}}

/* ---- riding: player.train is the ride, with metro set (js/trains.js hands its ride functions over to these) ---- */
const mtDest=t=>t.out?t.M.st[t.M.st.length-1]:t.M.st[0];
function mtNext(t){const L=t.M.st;return t.out?L.find(S=>S.s+MT_PL-2>t.s+0.7)||L[L.length-1]:[...L].reverse().find(S=>S.s-MT_PL+2<t.s-0.7)||L[0];}
// a car's inside, in its own frame (facing -z, its floor MT_PY above the deck): walls with windows, a floor, a lit
// ceiling, benches along both sides between the doors (in the line's colour), poles, the doors and the end walls;
// and its window glass
function mtInsideGeo(col){const P=new GB(),Gl=new GB(),hl=MT_CL/2,W=1.3,F=MT_PY+0.05,CE=3.55,WIN0=1.95,WIN1=3.0,dz=hl/2+0.4;
  const U=[0,1,0];  // (walls face in, lit as if facing up: an evenly lit inside, whichever way the sun is)
  const wx=(X,z0,z1,y0,y1,c,g=P)=>X>0?g.quad([[X,y0,z0],[X,y0,z1],[X,y1,z1],[X,y1,z0]],U,c):g.quad([[X,y0,z1],[X,y0,z0],[X,y1,z0],[X,y1,z1]],U,c);
  const wz=(Z,x0,x1,y0,y1,c)=>Z>0?P.quad([[x1,y0,Z],[x0,y0,Z],[x0,y1,Z],[x1,y1,Z]],U,c):P.quad([[x0,y0,Z],[x1,y0,Z],[x1,y1,Z],[x0,y1,Z]],U,c);
  P.quad([[-W,F,hl],[W,F,hl],[W,F,-hl],[-W,F,-hl]],[0,1,0],0x5d636b);
  P.quad([[-W,CE,-hl],[W,CE,-hl],[W,CE,hl],[-W,CE,hl]],[0,1,0],0xeef0f2);  // (the ceiling: facing down, lit as if up)
  for(const X of [-W,W]){wx(X,-hl,hl,F,WIN0,0xdfe3e6);wx(X,-hl,hl,WIN1,CE,0xdfe3e6);
    let z=-hl;for(const [a,b] of [[-dz-0.7,-dz+0.7],[dz-0.7,dz+0.7]]){wx(X,a,b,WIN0,WIN1,col);wx(X,z,a,WIN0,WIN1,0xdfe3e6,Gl);z=b;}wx(X,z,hl,WIN0,WIN1,0xdfe3e6,Gl);
    for(const z0 of [-dz,dz])wx(X*0.995,z0-0.7,z0+0.7,F,WIN0,col);}
  for(const Z of [-hl,hl]){wz(Z,-W,W,F,CE,0xd3d7da);P.box(0,F,Z-Math.sign(Z)*0.06,1.0,2.1,0.1,0x9aa0a8);}
  for(const sd of [-1,1])for(const [a,b] of [[-hl+0.6,-dz-0.8],[-dz+0.8,dz-0.8],[dz+0.8,hl-0.6]]){
    P.box(sd*1.02,F,(a+b)/2,0.5,0.42,b-a,0x9aa0a8);P.box(sd*1.02,F+0.42,(a+b)/2,0.52,0.08,b-a,shade(col,0.85));P.box(sd*1.22,F+0.5,(a+b)/2,0.1,0.55,b-a,shade(col,0.75));}
  for(const z of [-dz,0,dz])P.box(0,F,z,0.06,CE-F,0.06,0xc9ccd0);
  P.box(0,CE-0.04,0,0.06,0.04,MT_CL-1.2,0xc9ccd0);
  const G=new GB();for(const sd of [-0.55,0.55])G.box(sd,CE-0.05,0,0.22,0.04,MT_CL-1.6,0xffffff);
  return [P.build(),Gl.build(),G.build()];}
const MT_IN={};
// a train standing at your platform with you beside one of its cars: {t, j}
function boardableMetro(){const p=player;if(p.car||p.inside||p.deck||p.bus||p.ship||p.plane||p.wheel||p.train||p.taxi||p.y<3)return null;
  for(const M of METRO.lines)for(const t of M.run.trains){if(!t.stand||!t.vis)continue;
    for(let j=0;j<MT_CARS;j++){const q=mtCarPose(t,j),fx=-Math.sin(q.h),fz=-Math.cos(q.h),dx=p.x-q.x,dz=p.z-q.z;
      if(Math.abs(dx*fx+dz*fz)<MT_CL/2-0.3&&Math.abs(dx*fz-dz*fx)<3.9&&Math.abs(p.y-q.y-MT_PY)<1.3)return {t,j};}}
  return null;}
const mtBoardHint=(b,key)=>key+' to board the '+b.t.M.name+' to '+mtDest(b.t).name;
function boardMetro(b){const {t,j}=b;
  fadeSwap(()=>{const M=t.M,IN=MT_IN[M.id]||(MT_IN[M.id]=mtInsideGeo(mtCol(M))),g=new THREE.Group();g.rotation.order='YXZ';
    const body=new THREE.Mesh(IN[0],propMat),glass=new THREE.Mesh(IN[1],glassMat),glow=new THREE.Mesh(IN[2],glowMat);glass.renderOrder=3;g.add(body,glass,glow);scene.add(g);
    const q=mtCarPose(t,j),fx=-Math.sin(q.h),fz=-Math.cos(q.h),u=(player.x-q.x)*fx+(player.z-q.z)*fz,v=(player.x-q.x)*-fz+(player.z-q.z)*fx;  // (v: + to the car's right)
    // your seat: on the bench nearest where you got on, on the platform's side; a few others taken
    const sx=v>0?1.0:-1.0,seats=[];for(const [a,b] of [[-MT_CL/2+0.6,-MT_CL/4-1.2],[-MT_CL/4+0.4,MT_CL/4-0.4],[MT_CL/4+1.2,MT_CL/2-0.6]])for(let z=a+0.3;z<b;z+=0.62)seats.push(z);
    let sz=seats[0];for(const z of seats)if(Math.abs(-u-z)<Math.abs(-u-sz))sz=z;  // (the car's z runs backward: -z is +s)
    const r=rng((Date.now()&0xffff)+7),people=[];
    for(const z of seats)for(const sd of [-1,1])if(!(sd===Math.sign(sx)&&Math.abs(z-sz)<0.9)&&r()<0.28){const pg=seatedPerson(sd*1.0,z,r);pg.position.y+=MT_PY+0.55-1.52;pg.rotation.y=sd*Math.PI/2;g.add(pg);people.push(pg);}
    player.train={metro:true,t,j,M,g,seat:[sx,sz],people,view:'in'};
    player.man.g.visible=false;const h=q.h-Math.sign(sx)*Math.PI/2;cam.yaw=h+Math.PI;cam.pitch=0.05;mtRideStep();carThud(0.05);
    toast('The '+M.name+' to '+mtDest(t).name+'. V: view from outside · E at a station: get off');});}
// each frame: you move with your seat (and the inside with your car)
function mtRideStep(){const R=player.train,t=mtTrainState(R.t,trClock()),q=mtCarPose(t,R.j),g=R.g;
  g.position.set(q.x,q.y,q.z);g.rotation.set(q.p,q.h,0);g.visible=R.view==='in';g.updateMatrixWorld(true);
  _rv.set(R.seat[0],MT_PY+1.6,R.seat[1]);g.localToWorld(_rv);player.x=_rv.x;player.z=_rv.z;player.y=_rv.y;player.man.g.position.copy(_rv);}
// the camera: at your eyes on the bench, looking where the mouse points; or (V) outside, circling the train
function mtRideCamera(dt){const R=player.train,g=R.g;
  if(R.view==='in'){_rv.set(R.seat[0]*0.92,MT_PY+1.35,R.seat[1]);g.localToWorld(_rv);camera.position.copy(_rv);
    const p=clamp(cam.pitch,-1.1,1.1);_rt.set(_rv.x-Math.sin(cam.yaw)*Math.cos(p),_rv.y-Math.sin(p),_rv.z-Math.cos(cam.yaw)*Math.cos(p));camera.lookAt(_rt);}
  else{const q=mtCarPose(R.t,1),p=Math.max(0.05,cam.pitch),d=34;_rt.set(q.x,q.y+2.5,q.z);
    _rv.set(_rt.x+Math.sin(cam.yaw)*Math.cos(p)*d,_rt.y+Math.sin(p)*d,_rt.z+Math.cos(cam.yaw)*Math.cos(p)*d);camera.position.lerp(_rv,1-Math.exp(-dt*8));camera.lookAt(_rt);}
  if(Math.abs(camera.fov-62)>0.05){camera.fov=lerp(camera.fov,62,0.1);camera.updateProjectionMatrix();}}
const mtMode=()=>{const t=player.train.t;return t.M.name+' to '+mtDest(t).name+' · '+(t.stand?'at '+t.stand.name+' · doors open':'next: '+mtNext(t).name);};
// E: off at a station, onto the platform beside your car (the one on the train's side); otherwise, wait for the next
function mtExit(){const R=player.train,t=R.t;if(!t.stand){toast('Wait for the next station: '+mtNext(t).name);return;}
  fadeSwap(()=>{const S=t.stand,q=mtCarPose(t,R.j),M=t.M,[x,z,dx,dz]=mtAt(M,q.sc),l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,side=Math.sign(mtLat(M,q.sc,t.out))||1;
    const p=player,v=side*(MT_PLE+1.3);p.x=x+nx*v;p.z=z+nz*v;p.y=S.py;p.vy=0;p.h=Math.atan2(nx*side,nz*side);
    p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.25;
    scene.remove(R.g);for(const pg of R.people)pg.traverse(o=>{if(o.geometry)o.geometry.dispose();});
    p.train=null;carThud(0.05);toast(S.name+(S.ix.length?' · change for the '+S.ix.map(T=>T.line.name).join(', '):''));});}
// the car's ceiling lights at night (night-light slots, js/nightlights.js)
function mtRideLights(U,n,on){const R=player.train;if(R.view!=='in'||on<=0)return n;
  for(const z of [-4,4]){_rv.set(0,3.4,z);R.g.localToWorld(_rv);U.nlP.value[n].set(_rv.x,_rv.y,_rv.z,5);U.nlD.value[n].set(0,-1,0,0);U.nlC.value[n].set(0.55,0.55,0.52).multiplyScalar(on);n++;}
  return n;}

// the big map (js/worldmap.js): each line in its colour on a white casing, stations as white dots ringed in the line's
// colour (an interchange: bigger, ringed in black, its name once), names once there's room, and a key of the lines
function mtOnMap(g,s,d,ox,oz){if(!METRO.lines.length)return;
  const path=M=>{g.beginPath();M.C.forEach(([x,z],i)=>{if(i%3&&i<M.C.length-1)return;i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));});};
  const w=Math.max(3*d,10*s);g.lineCap='round';g.lineJoin='round';g.setLineDash([]);
  for(const M of METRO.lines){path(M);g.strokeStyle='#fff';g.lineWidth=w+3*d;g.stroke();}
  for(const M of METRO.lines){path(M);g.strokeStyle=M.col;g.lineWidth=w;g.stroke();}
  const r=Math.max(3.5*d,7*s),named=new Set(),big=s*CH>=4*d;
  for(const S of METRO.stations){const ix=S.ix.length>0,px=bmX(S.x+ox),pz=bmZ(S.z+oz);
    g.fillStyle='#fff';g.strokeStyle=ix?'#1d2129':S.line.col;g.lineWidth=(ix?2.5:2)*d;g.beginPath();g.arc(px,pz,ix?r*1.35:r,0,7);g.fill();g.stroke();}
  if(big)for(const S of METRO.stations){if(named.has(S.name))continue;named.add(S.name);
    const [,,dx,dz]=mtAt(S.line,S.s),l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,off=r+9*d,ix=S.ix.length>0;  // (beside the line, to its left)
    const px=bmX(S.x+ox)+nx*off,pz=bmZ(S.z+oz)+nz*off;
    bmLabel(g,S.name,px,pz,ix?12:11,ix?'800':'700',ix?'#1d2129':shadeHex(S.line.col,0.7),Math.abs(nx)>0.5?(nx>0?'left':'right'):'center');}
  if(METRO.stations.some(S=>{const px=bmX(S.x+ox),pz=bmZ(S.z+oz);return px>0&&px<g.canvas.width&&pz>0&&pz<g.canvas.height;}))METRO.inView=true;}
// the key, top left under the hint, while any of the metro is in view (drawn after everything else)
function mtMapKey(g){if(!METRO.inView)return;METRO.inView=false;const d=BM.dpr,bx=16*d,lh=18*d,by=140*d;
  g.fillStyle='rgba(255,246,234,.9)';g.fillRect(bx-6*d,by-24*d,150*d,METRO.lines.length*lh+30*d);
  g.textAlign='left';g.textBaseline='middle';g.font=`800 ${12*d}px Rubik,sans-serif`;g.fillStyle=BM_COL.text;g.fillText('Metro (planned)',bx,by-11*d);
  METRO.lines.forEach((M,i)=>{const y=by+i*lh+6*d;g.strokeStyle=M.col;g.lineCap='round';g.lineWidth=5*d;g.beginPath();g.moveTo(bx,y);g.lineTo(bx+26*d,y);g.stroke();
    g.font=`700 ${11*d}px Rubik,sans-serif`;g.fillStyle=BM_COL.text;g.fillText(M.name,bx+34*d,y);});}
function shadeHex(h,f){const n=parseInt(h.slice(1),16),c=v=>Math.round(v*f).toString(16).padStart(2,'0');return '#'+c(n>>16)+c((n>>8)&255)+c(n&255);}
export {MT_R,MT_PL,MT_STEP,METRO_LINES,METRO,mtLay,norm2,mtAt,setupMetro,mtCheck,mtBoxes,segX,MT_Y,MT_YH,MT_RAMP,MT_HW,
  MT_DK,MT_TG,MT_SPAN,MT_CLR,MT_CON,MT_WALL,MT_TB,MT_PB,MT_KEEP,MT_ST,MT_SB,MT_BLK,mtNear,mtHigh,mtZones,mtZLen,
  mtPierOk,mtBuild,mtKeep,mtDraw,mtStairs,MT_PY,MT_PLE,MT_PLB,MT_CAN,MT_SW,mtW,mtRect,mtCol,mtBlocked,mtFace,mtStation,
  MT_CL,MT_CG,MT_CARS,MT_TL,MT_V,MT_VC,MT_ACC,MT_BRK,MT_DWELL,MT_TURN,MT_HEAD,MT_XO,mtProfile,mtProfAt,mtSmooth,mtLat,
  mtTimetable,mtTrainState,MT_NOSE,mtCarGeo,mtGlowGeo,MTR,mtTrainsInit,_mtq,_mte,_mtp,_mts,_mtm,mtTrackPt,mtCarPose,
  MT_SEE,updateMetro,MT_BU,MT_BV,MT_BY,MT_BSEE,MT_BOARDS,mtBoardsSetup,mtNextAt,updateMetroBoards,mtDest,mtNext,
  mtInsideGeo,MT_IN,boardableMetro,mtBoardHint,boardMetro,mtRideStep,mtRideCamera,mtMode,mtExit,mtRideLights,mtOnMap,
  mtMapKey,shadeHex};

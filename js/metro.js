/* ---------- the metro (being planned: step 1, the lines as data on the big map) ---------- */
// Elevated lines on viaducts about 10 m above the streets, each running down the middle of a street (so it crosses
// the other streets over their junctions) and turning at a junction in a curve of radius MT_R over the corner of the
// block inside the turn. Stations sit over one street between two junctions (platforms MT_PL either side of the
// middle). For now this is only the plan: setupMetro (boot) lays the lines out, mtCheck reports what they run into
// (METRO.report in the console), and mtOnMap draws them on the big map.
const MT_R=50,MT_PL=30,MT_STEP=2;  // curve radius (m), half a platform's length, spacing of the laid-out points
// METRO_LINES: pts are corners in blocks (street junctions, or anywhere for the airport's spur), an optional third
// value a corner's own radius in metres; st the stations [name, x, z] in blocks, put on the nearest point of the line.
// air: the line may run inside the airport's landside strip (Pocket City airport: u < LAND_U).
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
  // (in line with column 12), over the end of the north runway's approach lights and out of the airport to Pocket North
  {id:'orange',name:'Orange Line',col:'#ee8a1e',air:true,pts:[[11,2.92],[11,-10,40],[10,-10,40],[10,-17.5],[12,-17.5,30],[12,-28],[10.075,-28]],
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
const METRO={lines:[],stations:[],report:''};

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
  mtCheck();}

// what each line runs into, as a report in the console (METRO.report) with warnings for anything to fix
function mtCheck(){const out=[],W=[];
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
      const at=`(${(p[0]/CH).toFixed(1)}, ${(p[1]/CH).toFixed(1)})`;out.push(`${P.name} crosses ${Q.name} at ${at}`);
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

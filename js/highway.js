/* ---------- highways: winding roads between the cities ---------- */
// A highway runs from a junction on one city's edge to one on the next city's (the first and last of its nodes).
// It doesn't follow the grid but winds through the fields as one link (HW_LINKS): a curve, both ways, that traffic
// drives like a street (js/cars.js: c.link). The nodes between are where it crosses the east-west country roads: it
// goes over each on a bridge (no junction), heading straight along the grid there. Between them it stays between two
// north-south country roads (columns x0..x1), so it never meets another road. Each stretch is an S-shaped glide from
// one crossing's x to the next plus a few waves, all flat at both ends. It's a dual carriageway: two lanes each way
// (HW_LANE, the inner one HW_LANE2 nearer the middle) either side of a grass median with a concrete barrier, 21 m
// across in all. Near each end it narrows (hwE: 0 at the junction, 1 at full width from HW_T in) to an ordinary 12 m
// street with one lane each way, so the junctions there work as usual. It's drawn by the blocks it crosses
// (drawHighways) on top of their grass, with a short (1.2 m) ramp down onto the street at each end.
// Bridges: at each crossing the road rises HW_LIFT on an embankment (grass slopes, 1 : HW_SLOPE) to a deck over
// the country road (HW_DECK either side of it), with abutment walls, parapets and guard rails; the lift eases in and
// out (a cosine) over up to HW_RAMP metres. Countryside blocks keep their fields, trees and hedges off its footprint.
// Each highway: its nodes [nx, nz, axis] (axis 'z': it heads along z there, the default; 'x': along x); the first and
// last are junctions on two cities' edges, the ones between are where it may cross a country road's line (on a bridge,
// if a road is there). Between two nodes heading the same way it glides sideways (smoothstep, plus gentle waves
// between columns x0..x1 where given); between a node heading one way and one heading the other it turns in a quarter
// of an ellipse. exits: the crossings (node rows) with an interchange.
const HIGHWAYS=[
  {name:'Kingsford Road',x0:14,x1:21,nodes:[[17,-30],[16,-32],[18,-39],[17,-46],[18,-53],[17,-60],[18,-67],[17,-74],[18,-81],[17,-83]],exits:[-46,-67]},  // (the roads to Ashby and Fernley)
  {name:'West Road',nodes:[[-20,-27,'x'],[-28,-27,'x'],[-35,-27,'x'],[-42,-27,'x'],[-60,-51,'z']],exits:[]},  // Pocket City to Linden
  {name:'East Road',nodes:[[41,-27,'x'],[49,-27,'x'],[70,-57,'z']],exits:[]},  // Pocket City to Brightwater
  {name:'Linden Way',nodes:[[-14,-100,'x'],[-21,-100,'x'],[-28,-100,'x'],[-55,-82,'z']],exits:[]},  // Kingsford to Linden
  {name:'Brightwater Way',nodes:[[29,-100,'x'],[35,-100,'x'],[42,-100,'x'],[70,-90,'z']],exits:[]}];  // Kingsford to Brightwater
const HW_W=6,HW_Y=0.2,HW_TOP=HW_Y+0.07;  // half width at a junction; the grass it lies on, and its surface (7 cm up, so it never flickers against the grass)
const HW_FULL=10.5,HW_MED=2,HW_LANE=7.75,HW_LANE2=3.5,HW_T=55;  // full half width, half the median, the outer lane's centre (from the middle), how far in the inner lane is, where full width starts
const HW_LIFT=5.6,HW_DECK=8.6,HW_FLAT=16,HW_RAMP=170,HW_SLOPE=1.6;  // a bridge: rise (5 m clear under the deck), the deck either side of the road below, level either side, ramp, embankment slope
const HW_X=300,HW_XS=290,HW_RW=3.5;  // an interchange: the highway runs straight this far either side of it; where its slip roads leave and join; a slip road's half width
const hwE=d=>{const t=clamp((d-10)/45,0,1);return t*t*(3-2*t);};  // how wide (0..1) d metres from the nearest end
const hwHalf=e=>HW_W+(HW_FULL-HW_W)*e;
const HW_LINKS=new Map(),HW_ALL=[],HW_DRAW=[],HW_BLOCKS=new Map();  // 'nx,nz,dx,dz' -> the link leaving that junction; every link; every line drawn ({pts, w: width}); 'cx,cz' -> [{w: a draw line, i0, i1: its points near that block}]
const hwKey=(n,d)=>n[0]+','+n[1]+','+d[0]+','+d[1];
const linkAt=(node,d)=>HW_LINKS.get(hwKey(node,d));
const ss=t=>t*t*(3-2*t);
// The highway's links: each direction is a chain of pieces, cut where a slip road leaves or joins; a piece ending at a
// cut goes on into the next piece (L.next[0]) or, where a slip road leaves, onto it (L.next[1]). Slip roads are links
// too (L.ramp 'off' or 'on'), one lane along their centre line, from a cut to a junction on the country road (an off
// slip, arriving like a street) or from that junction to a cut (an on slip). A link that starts or ends at a grid
// junction has A or B (and only those are in HW_LINKS, for linkAt). Each link carries per-point arrays: lift (height
// above the grass), e (how wide the highway is there, 0..1) and off (the outer lane's centre from the centre line).
// Built in two goes round the country roads (setupRoads, js/worldplan.js): first every highway's line (hwLine), so the
// roads can keep off it except where they cross at a node (HW_NOGO); then the rest (hwFinish): bridges where a road
// crosses, the links and slip roads, and the lines to draw.
const HW_NOGO=new Set();  // country streets (roadKey) too near a highway for a road
function setupHighways(){const G=HIGHWAYS.map(hwLine);setupRoads();HIGHWAYS.forEach((H,i)=>hwFinish(H,G[i]));}
const axOf=n=>n[2]||'z';
function hwDir(H,i){const n=H.nodes,a=axOf(n[i])==='x'?0:1,o=i<n.length-1?n[i+1][a]-n[i][a]:n[i][a]-n[i-1][a];return a?[0,Math.sign(o)]:[Math.sign(o),0];}
function hwLine(H){const r=rng(hash2((H.x0||0)*31+7,H.nodes[0][1]*17-3)),pts=[],inner=[],isX=n=>H.exits.includes(n[1]);
  for(let i=0;i+1<H.nodes.length;i++){
    const A=H.nodes[i],B=H.nodes[i+1],dA=hwDir(H,i),dB=hwDir(H,i+1),P0=[A[0]*CH+dA[0]*6,A[1]*CH+dA[1]*6],P1=[B[0]*CH-dB[0]*6,B[1]*CH-dB[1]*6];
    if(i>0){for(let j=-4;j<=4;j+=2)pts.push([A[0]*CH+dA[0]*j,A[1]*CH+dA[1]*j]);inner.push({i:pts.length-3,node:A,d:dA});}  // straight over the crossing line (j = 0: the crossing)
    let seg=[];
    if(axOf(A)===axOf(B)){
      // the same way at both ends: in (u along it, v across) an S-shaped glide from one node's v to the other's
      // (smoothstep), straight for HW_X from an interchange, plus a few gentle waves sin(k pi t) sin(pi t) where it has
      // columns to stay between. Flat at both ends: it meets each crossing square on and can never loop back.
      const a=axOf(A)==='x'?0:1,b=1-a,au=A[a]*CH,bu=B[a]*CH,av=A[b]*CH,bv=B[b]*CH,hA=isX(A)?HW_X:0,hB=isX(B)?HW_X:0,U=Math.abs(bu-au),Gl=U-hA-hB;
      const u0=P0[a],u1=P1[a],len=Math.abs(u1-u0),m=H.x0!==undefined?Math.max(0,Math.round((Gl-200)/150)):0,amp=[];
      for(let k=1;k<=m;k++)amp.push((r()-0.5)*2*Math.min(80,Gl/(5*k)));
      const lo=(H.x0||0)*CH+24,hi=(H.x1||0)*CH-24;let f=1;
      do{seg=[];for(let q=0,n=Math.ceil(len/2);q<=n;q++){const u=u0+(u1-u0)*q/n,t=clamp((Math.abs(u-au)-hA)/Gl,0,1);let v=av+(bv-av)*ss(t);
          amp.forEach((w,k)=>{v+=w*f*Math.sin((k+1)*Math.PI*t)*Math.sin(Math.PI*t);});const p=[0,0];p[a]=u;p[b]=v;seg.push(p);}
        f*=0.8;}while(m&&f>0.05&&seg.some(p=>p[b]<lo||p[b]>hi));}
    else{  // turning: a quarter of an ellipse, leaving along A's way and arriving along B's
      const a=axOf(A)==='x'?0:1,b=1-a,n=Math.ceil((Math.abs(P1[0]-P0[0])+Math.abs(P1[1]-P0[1]))/2);
      for(let q=0;q<=n;q++){const t=q/n*Math.PI/2,p=[0,0];p[a]=P0[a]+(P1[a]-P0[a])*Math.sin(t);p[b]=P0[b]+(P1[b]-P0[b])*(1-Math.cos(t));seg.push(p);}}
    pts.push(...seg);}
  // the country streets too near it for a road (within 32 m of its middle), except the ones crossing at its nodes
  const ok=new Set();for(const {node:[nx,nz],d} of inner)if(d[0])ok.add('v'+nx+','+(nz-1)).add('v'+nx+','+nz);else ok.add('h'+(nx-1)+','+nz).add('h'+nx+','+nz);
  for(const [x,z] of pts){for(const nz of [Math.round(z/CH)])if(Math.abs(nz*CH-z)<32)for(const ox of [-32,0,32])HW_NOGO.add('h'+Math.floor((x+ox)/CH)+','+nz);
    for(const nx of [Math.round(x/CH)])if(Math.abs(nx*CH-x)<32)for(const oz of [-32,0,32])HW_NOGO.add('v'+nx+','+Math.floor((z+oz)/CH));}
  for(const k of ok)HW_NOGO.delete(k);
  return {pts,inner};}
function hwFinish(H,{pts,inner}){
  const isX=n=>H.exits.includes(n[1]),cross=[],exits=[];
  for(const q of inner){const [nx,nz]=q.node,o=q.d[0]?[[0,1],[0,-1]]:[[1,0],[-1,0]];
    if(o.some(d=>roadOpen([nx,nz],d)))cross.push(q.i);if(isX(q.node))exits.push({ci:q.i,node:q.node});}  // (a bridge only where a road crosses)
  const A=H.nodes[0],B=H.nodes[H.nodes.length-1],dA=hwDir(H,0),dB=hwDir(H,H.nodes.length-1),cum=cumOf(pts),L=cum[cum.length-1],neg=d=>[-d[0],-d[1]];
  // how high the road is along it: a bridge at each crossing, its ramps as long as there's room (to the next, or the end)
  const sc=cross.map(i=>cum[i]),lift=cum.map(s=>{let y=0;
    sc.forEach((c,j)=>{const room=Math.min(HW_RAMP,(j?(c-sc[j-1])/2:c-12)-HW_FLAT,(j<sc.length-1?(sc[j+1]-c)/2:L-c-12)-HW_FLAT),d=Math.abs(s-c);
      y=Math.max(y,d<HW_FLAT?HW_LIFT:d<HW_FLAT+room?HW_LIFT*(1+Math.cos(Math.PI*(d-HW_FLAT)/room))/2:0);});return y;});
  const deck=cum.map(s=>sc.some(c=>Math.abs(s-c)<HW_DECK)),E=cum.map(s=>hwE(Math.min(s,L-s)));
  // the pieces, both ways (a car keeps the direction it arrives in at the far end: L.d)
  const near=s=>{let b=0;cum.forEach((c,i)=>{if(Math.abs(c-s)<Math.abs(cum[b]-s))b=i;});return b;};
  for(const X of exits){X.kS=near(cum[X.ci]-HW_XS);X.kN=near(cum[X.ci]+HW_XS);}
  const cuts=[0,...exits.flatMap(X=>[X.kS,X.kN]),pts.length-1].sort((a,b)=>a-b);
  const piece=(i0,i1,rev)=>{const idx=[];for(let i=i0;i<=i1;i++)idx.push(i);if(rev)idx.reverse();
    return mkLink(idx.map(i=>pts[i]),idx.map(i=>lift[i]),idx.map(i=>E[i]),idx.map(i=>3+(HW_LANE-3)*E[i]),rev?neg(dA):dB);};
  const F=[],Bk=[];for(let j=0;j+1<cuts.length;j++){F.push(piece(cuts[j],cuts[j+1],false));Bk.push(piece(cuts[j],cuts[j+1],true));}
  F.forEach((P,j)=>{if(j+1<F.length)P.next=[F[j+1]];});Bk.forEach((P,j)=>{if(j>0)P.next=[Bk[j-1]];});
  F[0].A=A;Bk[Bk.length-1].A=B;F[F.length-1].B=B;Bk[0].B=A;HW_LINKS.set(hwKey(A,dA),F[0]);HW_LINKS.set(hwKey(B,neg(dB)),Bk[Bk.length-1]);
  // the line to draw: [x, z, base y (the surface is 7 cm above), width 0..1, lift, on a bridge deck], with 2.4 m
  // more at each end sloping down onto the street
  const w=[[A[0]*CH+dA[0]*4.8,A[1]*CH+dA[1]*4.8,-0.07,0,0,false],...pts.map(([x,z],i)=>[x,z,HW_Y+lift[i],E[i],lift[i],deck[i]]),[B[0]*CH-dB[0]*4.8,B[1]*CH-dB[1]*4.8,-0.07,0,0,false]];
  hwRegister(w,HW_FULL,21);
  // the slip roads (on highways running along z): off before the bridge and on after it, on the right of each
  // carriageway, to junctions on the country road one block either side (sR: which side is right going along pts).
  // Off one lane's width (a) from the highway's middle, gliding out (smoothstep) to the junction's lane, arriving
  // square on like a street
  const dz=dB[1],sR=-dz,lane=CH+3;
  for(const X of exits){const [nx,nz]=X.node,cx=nx*CH,cz=nz*CH,jF=cuts.indexOf(X.kS),jN=cuts.indexOf(X.kN),Ef=[nx+sR,nz],Wb=[nx-sR,nz];
    const slip=(from,to,a0,a1,side,rev)=>{const idx=[];for(let i=from;i<=to;i++)idx.push(i);if(rev)idx.reverse();const s0=cum[idx[0]],s1=cum[idx[idx.length-1]];
      const a=idx.map(i=>a0+(a1-a0)*ss((cum[i]-s0)/(s1-s0))),P=idx.map((i,q)=>[cx+side*a[q],pts[i][1]]),z=idx.map(()=>0);
      const Lk=mkLink(P,z,z,z,[0,rev?-dz:dz]);Lk.a=a;return Lk;};
    const offF=slip(X.kS,X.ci-3,HW_LANE,lane,sR,false),onF=slip(X.ci+3,X.kN,lane,HW_LANE,sR,false);
    const offB=slip(X.ci+3,X.kN,HW_LANE,lane,-sR,true),onB=slip(X.kS,X.ci-3,lane,HW_LANE,-sR,true);
    offF.ramp=offB.ramp='off';onF.ramp=onB.ramp='on';offF.B=Ef;onF.A=Ef;offB.B=Wb;onB.A=Wb;
    F[jF-1].next.push(offF);onF.next=[F[jN]];Bk[jN].next.push(offB);onB.next=[Bk[jF-1]];
    HW_LINKS.set(hwKey(Ef,[0,dz]),onF);HW_LINKS.set(hwKey(Wb,[0,-dz]),onB);
    for(const R of [offF,onF,offB,onB]){const end=R.ramp==='off'?R.pts.length-1:0,[ex,ez]=R.pts[end],x=[ex,ez+(cz-ez)*0.2,-0.07,0,0,false,R.a[end]];
      const rw=R.pts.map(([x,z],i)=>[x,z,HW_Y,0,0,false,R.a[i]]);if(R.ramp==='off')rw.push(x);else rw.unshift(x);rw.ramp=true;hwRegister(rw,HW_RW*2,7);}}}
function cumOf(pts){const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));return cum;}
function mkLink(pts,lift,e,off,d){const cum=cumOf(pts),L={pts,cum,L:cum[cum.length-1],lift,e,off,d,A:null,B:null,next:null,ramp:null};HW_ALL.push(L);return L;}
// a line to draw (and keep things off): its normals, the map's list, and every block its footprint (within m metres) touches
function hwRegister(w,width,m){w.N=lineNormals(w);HW_DRAW.push({pts:w.map(([x,z])=>[x,z]),w:width});const O=[-m,-m/2,0,m/2,m];
  w.forEach(([x,z],i)=>{for(const ox of O)for(const oz of O){const k=Math.floor((x+ox)/CH)+','+Math.floor((z+oz)/CH);
    let e=HW_BLOCKS.get(k);if(!e)HW_BLOCKS.set(k,e=[]);let q=e.find(q=>q.w===w);if(!q)e.push(q={w,i0:i,i1:i});q.i0=Math.min(q.i0,i);q.i1=Math.max(q.i1,i);}});}
// a value along a link (one of its per-point arrays) s metres along it
function linkVal(L,arr,s){const {cum}=L;s=clamp(s,0,L.L);let a=0,b=cum.length-1;while(b-a>1){const m=(a+b)>>1;if(cum[m]<=s)a=m;else b=m;}
  const t=(s-cum[a])/((cum[b]-cum[a])||1);return arr[a]+(arr[b]-arr[a])*t;}
const linkW=(L,s)=>L.ramp?0:linkVal(L,L.e,s);  // how wide the highway is there (1: two lanes each way)
// a point on a link s metres along it, lo metres from the outer lane's centre toward the middle (HW_LANE2: the inner
// lane, where the road is full width; a slip road has one lane); out.fx, out.fz: the way along it there; out.y: lift
function linkPt(L,s,lo,out){const {pts,cum}=L;s=clamp(s,0,L.L);
  let a=0,b=cum.length-1;while(b-a>1){const m=(a+b)>>1;if(cum[m]<=s)a=m;else b=m;}
  const p=pts[a],q=pts[b],l=(cum[b]-cum[a])||1,t=(s-cum[a])/l,fx=(q[0]-p[0])/l,fz=(q[1]-p[1])/l,o=L.off[a]+(L.off[b]-L.off[a])*t-lo;
  out.x=p[0]+(q[0]-p[0])*t-fz*o;out.z=p[1]+(q[1]-p[1])*t+fx*o;out.fx=fx;out.fz=fz;out.y=L.lift[a]+(L.lift[b]-L.lift[a])*t;return out;}
// the highway or slip road (x, z) is on, or nearest, in its block: [distance from its centre line, half width, lift,
// on a deck, base y], or null
const _hw=[0,0,0,false,0];
function hwAt(x,z){const L=HW_BLOCKS.get(Math.floor(x/CH)+','+Math.floor(z/CH));if(!L)return null;let best=1e9;
  for(const {w,i0,i1} of L)for(let i=Math.max(0,i0-1);i<Math.min(i1+1,w.length-1);i++){const a=w[i],b=w[i+1];
    if(a[0]-x>25&&b[0]-x>25||x-a[0]>25&&x-b[0]>25||a[1]-z>25&&b[1]-z>25||z-a[1]>25&&z-b[1]>25)continue;
    const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,t=clamp(((x-a[0])*dx+(z-a[1])*dz)/l2,0,1),d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
    const hw=w.ramp?HW_RW:hwHalf(a[3]+(b[3]-a[3])*t),m=d-hw;
    if(m<best){best=m;_hw[0]=d;_hw[1]=hw;_hw[2]=a[4]+(b[4]-a[4])*t;_hw[3]=a[5]&&b[5];_hw[4]=a[2]+(b[2]-a[2])*t;}}  // (nearest to its road's edge: where a slip road meets the highway, the one it's most inside)
  return best<1e9?_hw:null;}
function hwFoot(w,lift,deck){return deck?w+0.8:lift>0.01?w+0.3+HW_SLOPE*lift:w;}  // how far out the footprint reaches
// how far (x, z) is outside any highway's footprint (the road and its embankment) in its block; negative: on it
function hwEdge(x,z){const h=hwAt(x,z);return h?h[0]-hwFoot(h[1],h[2],h[3]):1e9;}
// the height of the highway's surface (or its embankment's slope) at (x, z), or null if it isn't there
function hwGround(x,z){const h=hwAt(x,z);if(!h)return null;const [d,w,lift,deck,y]=h;
  if(d<=w+(deck?0.8:0))return y+0.07;if(deck||d>=hwFoot(w,lift,false))return null;
  return Math.max(HW_Y,y+0.07-(d-w)/HW_SLOPE);}
// the highways' stretches in block k: both carriageways, the median with its barrier, white edge lines outside,
// yellow ones along the median (a double yellow line where it narrows to a street) and dashes between the lanes; on a
// bridge, the embankment's slopes and an abutment wall where it ends, then the deck (concrete sides and underside,
// parapets), and guard rails along the raised road
function drawHighways(k,cx,cz){
  const L=HW_BLOCKS.get(cx+','+cz);if(!L)return;const {P}=k;
  for(const {w,i0,i1} of L){const a=Math.max(0,i0-2),b=Math.min(w.length-1,i1+2),S=w.slice(a,b+1);
    if(w.ramp){drawSlip(k,S,w.N.slice(a,b+1));continue;}
    const C=S.map(([x,z,y])=>[x-k.ox,z-k.oz,y]),N=w.N.slice(a,b+1),E=S.map(p=>p[3]),H=S.map(p=>p[4]),D=S.map(p=>p[5]),W=i=>hwHalf(E[i]),M=i=>HW_MED*E[i];
    // every piece whose footprint reaches into this block, even one mostly in the next: then the block's road always
    // lies on its own grass, never under the neighbour's (where two blocks overlap, both draw the same piece in the same place)
    const own=i=>{const m=hwFoot(HW_FULL,Math.max(H[i],H[i+1]),false)+0.5;return Math.max(C[i][0],C[i+1][0])+m>-HALF&&Math.min(C[i][0],C[i+1][0])-m<HALF&&Math.max(C[i][1],C[i+1][1])+m>-HALF&&Math.min(C[i][1],C[i+1][1])-m<HALF;};
    const lo=y=>y-0.05,top=y=>y+0.07,paint=y=>y+0.1,flat=i=>own(i)&&C[i][2]>0&&C[i+1][2]>0,neg=f=>i=>-f(i);  // (y: the base it lies on)
    const dk=i=>D[i]&&D[i+1],road=i=>own(i)&&!dk(i),onDeck=i=>own(i)&&dk(i);
    lineStrip(P,C,N,M,W,lo,top,0x3b3e45,road);lineStrip(P,C,N,neg(W),neg(M),lo,top,0x3b3e45,road);  // the carriageways
    lineStrip(P,C,N,neg(M),M,lo,top,0x5f9446,i=>road(i)&&E[i]+E[i+1]>0.02);  // the median's grass
    // a bridge deck: asphalt right across (the median paved over), concrete fascias down its sides, its underside
    lineStrip(P,C,N,i=>-W(i)-0.7,i=>W(i)+0.7,y=>y-0.75,top,0x3b3e45,onDeck,()=>true);
    for(const s of [-1,1])lineStrip(P,C,N,i=>s>0?W(i)+0.7:-W(i)-0.8,i=>s>0?W(i)+0.8:-W(i)-0.7,y=>y-0.8,y=>y+1.0,0xc9c4ba,onDeck,()=>true);
    for(const s of [-1,1])lineStrip(P,C,N,i=>s>0?W(i)+0.25:-W(i)-0.7,i=>s>0?W(i)+0.7:-W(i)-0.25,top,y=>y+1.0,0xc9c4ba,onDeck);  // parapets
    // the embankment: a grass slope down each side, and an abutment wall facing the road below where it meets a deck
    for(let i=0;i<C.length-1;i++){if(!road(i)||H[i]<0.01&&H[i+1]<0.01)continue;
      for(const s of [-1,1]){const at=(j,o,y)=>[C[j][0]+N[j][0]*o*s,y,C[j][1]+N[j][1]*o*s];
        slopeQuad(P,[at(i,W(i),C[i][2]+0.07),at(i+1,W(i+1),C[i+1][2]+0.07),at(i+1,W(i+1)+0.3+HW_SLOPE*H[i+1],HW_Y),at(i,W(i)+0.3+HW_SLOPE*H[i],HW_Y)],0x5f9a45);}}
    for(let i=1;i<C.length-1;i++){if(!D[i]||D[i-1]===D[i+1])continue;  // the first point of a deck
      const n=D[i-1]?i-1:i+1,tx=C[n][0]-C[i][0],tz=C[n][1]-C[i][1],tl=Math.hypot(tx,tz)||1,fx=tx/tl,fz=tz/tl;  // facing the deck
      const ox=-fz,oz=fx,y=C[i][2]+0.07,wf=W(i)+0.3+HW_SLOPE*H[i],wt=W(i)+0.8,cx0=C[i][0],cz0=C[i][1],q=(o,yy)=>[cx0+ox*o,yy,cz0+oz*o];
      vQuad(P,[q(-wf,0),q(wf,0),q(wt,y-0.12),q(-wt,y-0.12)],[fx,0,fz],0xb9b4aa);  // (its top just under the road: the deck's end)
      // solid only low down (and a few metres back into the bank, so nothing gets through it fast): it stops you
      // driving into the bank from the road below, but a car up on the slope drives off its end and falls
      // (in 5 m pieces, so they follow the wall even where the road isn't quite square to the grid)
      if(cx0>=-HALF&&cx0<HALF&&cz0>=-HALF&&cz0<HALF)for(let u=-wf+2.5;u<wf;u+=5)solidUp(k,cx0+ox*u-fx*1.8,cz0+oz*u-fz*1.8,Math.abs(ox)*2.5+Math.abs(fx)*1.8,Math.abs(oz)*2.5+Math.abs(fz)*1.8,1,0);}
    // the median's barrier, and guard rails along the raised road (solid only at the road's height)
    const bar=i=>own(i)&&E[i]>0.6&&E[i+1]>0.6;lineStrip(P,C,N,-0.2,0.2,top,y=>y+0.85,0xbdb9b0,bar);
    const rail=i=>road(i)&&H[i]>1&&H[i+1]>1;
    for(const s of [-1,1])lineStrip(P,C,N,i=>s>0?W(i)-0.35:-W(i)+0.2,i=>s>0?W(i)-0.2:-W(i)+0.35,y=>y+0.55,y=>y+0.85,0xb8bcc2,rail);
    for(let i=0;i<C.length-1;i++){const [ax,az,ay]=C[i],[bx,bz]=C[i+1],mx=(ax+bx)/2,mz=(az+bz)/2,y=ay+0.07;if(mx<-HALF||mx>=HALF||mz<-HALF||mz>=HALF)continue;  // (half-open: a piece right on the edge between two blocks belongs to one of them)
      const box=(o,h)=>{const px=mx+N[i][0]*o,pz=mz+N[i][1]*o;solidUp(k,px,pz,Math.abs(bx-ax)/2+0.2,Math.abs(bz-az)/2+0.2,y+h,y-0.3);};
      if(bar(i))box(0,0.85);if(rail(i)||onDeck(i))for(const s of [-1,1])box(s*(W(i)+(onDeck(i)?0.45:-0.28)),1);
      if(rail(i)&&i%2===0)for(const s of [-1,1]){const px=ax+N[i][0]*s*(W(i)-0.28),pz=az+N[i][1]*s*(W(i)-0.28);P.box(px,y,pz,0.15,0.6,0.15,0x8a8f96);}}  // (rail posts)
    const o0=i=>W(i)-0.55-0.5*E[i],o1=i=>W(i)-0.4-0.5*E[i],y0=i=>M(i)+0.4,y1=i=>M(i)+0.55;
    lineStrip(P,C,N,o0,o1,top,paint,0xe8e8e8,flat);lineStrip(P,C,N,neg(o1),neg(o0),top,paint,0xe8e8e8,flat);
    lineStrip(P,C,N,y0,y1,top,paint,0xf2c443,flat);lineStrip(P,C,N,neg(y1),neg(y0),top,paint,0xf2c443,flat);
    const lane=HW_LANE-HW_LANE2/2;  // the line between the two lanes
    alongLine(C.map((p,i)=>[p[0],p[1],E[i],p[2]]),9,3,(x,z,e,tx,tz)=>{if(e>0.99){const y=hwGround(k.ox+x,k.oz+z)??HW_TOP;for(const s of [-1,1])oBox(P,x-tz*s*lane,z+tx*s*lane,tx,tz,1.5,0.08,y,y+0.03,0xe8e8e8);}},own);
    k.hwy.push({p:S.map(([x,z])=>[x,z]),w:HW_FULL*2});}}
// a stretch of slip road: one lane, cut back where it meets the highway (it peels off its edge, or joins it), with
// white edge lines, and a ramp down onto the street at its junction
function drawSlip(k,S,N){const {P}=k,C=S.map(([x,z,y])=>[x-k.ox,z-k.oz,y]),A=S.map(p=>p[6]);
  const own=i=>{const m=HW_RW+1;return Math.max(C[i][0],C[i+1][0])+m>-HALF&&Math.min(C[i][0],C[i+1][0])-m<HALF&&Math.max(C[i][1],C[i+1][1])+m>-HALF&&Math.min(C[i][1],C[i+1][1])-m<HALF;};
  const inner=i=>Math.min(HW_RW,Math.max(-HW_RW,HW_FULL-A[i])),shows=i=>own(i)&&(inner(i)<HW_RW-0.05||inner(i+1)<HW_RW-0.05);  // (inner: the side toward the highway, cut at its edge)
  lineStrip(P,C,N,inner,HW_RW,y=>y-0.05,y=>y+0.07,0x3b3e45,shows);
  const flat=i=>own(i)&&C[i][2]>0&&C[i+1][2]>0,top=y=>y+0.07,paint=y=>y+0.1;
  lineStrip(P,C,N,HW_RW-0.55,HW_RW-0.4,top,paint,0xe8e8e8,flat);
  lineStrip(P,C,N,-HW_RW+0.4,-HW_RW+0.55,top,paint,0xe8e8e8,i=>flat(i)&&A[i]-HW_RW>HW_FULL+0.3&&A[i+1]-HW_RW>HW_FULL+0.3);
  k.hwy.push({p:S.map(([x,z])=>[x,z]),w:HW_RW*2});}
// a flat face with corners v, wound to face n
function vQuad(P,v,n,col){const [a,b,c]=v,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],wx=c[0]-a[0],wy=c[1]-a[1],wz=c[2]-a[2];
  if((uy*wz-uz*wy)*n[0]+(uz*wx-ux*wz)*n[1]+(ux*wy-uy*wx)*n[2]<0)v=v.slice().reverse();P.quad(v,n,col);}

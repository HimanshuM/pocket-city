/* ---------- highways: winding roads between the cities ---------- */
import {CH,HALF,clamp,hash2,rng} from './util.js';
import {setupRoads} from './worldplan.js';
import {solid,solidUp} from './world.js';
import {laneCurve,slopeQuad} from './lanes.js';
import {roadOpen} from './parkway.js';
import {ML,RIVERS,RIVER_BANK,RIVER_LIP,alongLine,drawHwSigns,hwDest,hwTownNear,lineNormals,lineStrip,mlLinkBuilt,oBox,
  riverAllPts,setupHwSigns} from './index.js';  // (files loaded later: index.js runs every module in order)
// A highway runs from a junction on one city's edge to one on the next city's (the first and last of its nodes).
// It doesn't follow the grid but winds through the fields as one link (HW_LINKS): a curve, both ways, that traffic
// drives like a street (js/cars.js: c.link). The nodes between are where it crosses the east-west country roads: it
// goes over each on a bridge (no junction), heading straight along the grid there. Between them it stays between two
// north-south country roads (columns x0..x1), so it never meets another road. Each stretch is an S-shaped glide from
// one crossing's x to the next plus a few waves, all flat at both ends. It's a dual carriageway: three lanes each way
// (HW_LANE the outer one, each next one HW_LANE2 nearer the middle) either side of a grass median with a concrete
// barrier, 28 m across in all. Near each end it narrows (hwE: 0 at the junction, 1 at full width from HW_T in) to an ordinary 12 m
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
  {name:'Kingsford Road',x0:14,x1:21,nodes:[[17,-30],[16,-32],[18,-39],[17,-46],[17,-57],[17,-67],[17,-74],[18,-81],[17,-83]],exits:[-46,-67],sys:[[17,-57]]},  // (the roads to Ashby and Fernley; Midland Way crosses at row -57)
  {name:'West Road',nodes:[[-20,-27,'x'],[-28,-27,'x'],[-35,-27,'x'],[-42,-27,'x'],[-72,-57,'z']],exits:[]},  // Pocket City to Linden
  {name:'East Road',nodes:[[41,-27,'x'],[49,-27,'x'],[70,-57,'z']],exits:[]},  // Pocket City to Brightwater
  {name:'Linden Way',nodes:[[-14,-100,'x'],[-21,-100,'x'],[-28,-100,'x'],[-35,-100,'x'],[-42,-100,'x'],[-49,-100,'x'],[-56,-100,'x'],[-70,-87,'z']],exits:[]},  // Kingsford to Linden, over the road from Thornbury
  {name:'Brightwater Way',nodes:[[29,-100,'x'],[35,-100,'x'],[42,-100,'x'],[70,-90,'z']],exits:[]},  // Kingsford to Brightwater
  // Linden to Brightwater, across the island's middle, over Kingsford Road at a four-level interchange (sys, over)
  {name:'Midland Way',nodes:[[-56,-60,'x'],[-49,-60,'x'],[-42,-60,'x'],[-35,-57,'x'],[-28,-57,'x'],[-21,-57,'x'],[-14,-57,'x'],[-7,-57,'x'],[0,-57,'x'],[7,-57,'x'],[17,-57,'x'],[28,-57,'x'],[35,-57,'x'],[42,-57,'x'],[49,-60,'x'],[56,-60,'x'],[60,-60,'x']],exits:[],sys:[[17,-57]],over:true}];
// A system interchange (where two highways cross, H.sys on both, the one with `over` on the bridge): every turn from
// one to the other. Right turns are slip roads at ground level (off SYS_SLIP before the crossing, on SYS_SLIP after);
// left turns are flyovers: off on the right SYS_FLY before it, out to SYS_LAT beside the highway, then a quarter
// ellipse turning left over both highways (from SYS_Q before the crossing to SYS_Q after, on the other), then in to
// join from the right SYS_FLY after it. The flyovers from the east-west highway run at SYS_LV[0], the others at
// SYS_LV[1], so where two of them cross one is always well above the other (a four-level stack).
const SYS_SLIP=390,SYS_FLY=470,SYS_Q=300,SYS_LAT=24,SYS_LV=[6.6,13],SYS_BOX=7;
const HW_W=6,HW_Y=0.2,HW_TOP=HW_Y+0.07;  // half width at a junction; the grass it lies on, and its surface (7 cm up, so it never flickers against the grass)
const HW_FULL=14,HW_MED=2,HW_LANE=11.25,HW_LANE2=3.5,HW_LANES=3,HW_T=80;  // full half width, half the median, the outer lane's centre (from the middle), one lane's width (the next lane in), lanes each way, where full width starts
const HW_LIFT=5.6,HW_DECK=8.6,HW_FLAT=16,HW_RAMP=170,HW_SLOPE=1.6;  // a bridge: rise (5 m clear under the deck), the deck either side of the road below, level either side, ramp, embankment slope
const HW_X=300,HW_XS=290,HW_RW=3.5;  // an interchange: the highway runs straight this far either side of it; where its slip roads leave and join; a slip road's half width
const hwE=d=>{const t=clamp((d-10)/70,0,1);return t*t*(3-2*t);};  // how wide (0..1) d metres from the nearest end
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
function setupHighways(){const G=HIGHWAYS.map(hwLine);setupRoads();HIGHWAYS.forEach((H,i)=>hwFinish(H,G[i]));HIGHWAYS.forEach(H=>{if(H.over)for(const n of H.sys)hwSystem(H,n);});setupHwSigns();}
const axOf=n=>n[2]||'z';
function hwDir(H,i){const n=H.nodes,a=axOf(n[i])==='x'?0:1,o=i<n.length-1?n[i+1][a]-n[i][a]:n[i][a]-n[i-1][a];return a?[0,Math.sign(o)]:[Math.sign(o),0];}
function hwLine(H){const r=rng(hash2((H.x0||0)*31+7,H.nodes[0][1]*17-3)),pts=[],inner=[],isX=n=>H.exits.includes(n[1]),isS=n=>(H.sys||[]).some(m=>m[0]===n[0]&&m[1]===n[1]);
  for(let i=0;i+1<H.nodes.length;i++){
    const A=H.nodes[i],B=H.nodes[i+1],dA=hwDir(H,i),dB=hwDir(H,i+1),P0=[A[0]*CH+dA[0]*6,A[1]*CH+dA[1]*6],P1=[B[0]*CH-dB[0]*6,B[1]*CH-dB[1]*6];
    if(i>0){for(let j=-4;j<=4;j+=2)pts.push([A[0]*CH+dA[0]*j,A[1]*CH+dA[1]*j]);inner.push({i:pts.length-3,node:A,d:dA});}  // straight over the crossing line (j = 0: the crossing)
    let seg=[];
    if(axOf(A)===axOf(B)){
      // the same way at both ends: in (u along it, v across) an S-shaped glide from one node's v to the other's
      // (smoothstep), straight for HW_X from an interchange, plus a few gentle waves sin(k pi t) sin(pi t) where it has
      // columns to stay between. Flat at both ends: it meets each crossing square on and can never loop back.
      const a=axOf(A)==='x'?0:1,b=1-a,au=A[a]*CH,bu=B[a]*CH,av=A[b]*CH,bv=B[b]*CH,hA=isX(A)?HW_X:isS(A)?SYS_FLY+40:0,hB=isX(B)?HW_X:isS(B)?SYS_FLY+40:0,U=Math.abs(bu-au),Gl=Math.max(1,U-hA-hB);  // (straight near an interchange)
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
  for(const [cx,cz] of H.sys||[])for(let nx=cx-SYS_BOX;nx<=cx+SYS_BOX;nx++)for(let nz=cz-SYS_BOX;nz<=cz+SYS_BOX;nz++)HW_NOGO.add('h'+nx+','+nz).add('v'+nx+','+nz);  // (no roads near an interchange)
  return {pts,inner};}
function hwFinish(H,{pts,inner}){
  const isX=n=>H.exits.includes(n[1]),isS=n=>(H.sys||[]).some(m=>m[0]===n[0]&&m[1]===n[1]),cross=[],exits=[],sys=[];
  for(const q of inner){const [nx,nz]=q.node,o=q.d[0]?[[0,1],[0,-1]]:[[1,0],[-1,0]];
    if(isS(q.node))sys.push(q);if(isS(q.node)?H.over:o.some(d=>roadOpen([nx,nz],d)))cross.push(q.i);if(isX(q.node))exits.push({ci:q.i,node:q.node});}  // (a bridge only where a road (or, at an interchange, the other highway) crosses)
  const A=H.nodes[0],B=H.nodes[H.nodes.length-1],dA=hwDir(H,0),dB=hwDir(H,H.nodes.length-1),cum=cumOf(pts),L=cum[cum.length-1],neg=d=>[-d[0],-d[1]];
  // a bridge too wherever it crosses a main line that's built (js/mainline.js)
  // (its pieces by 50 m cell, so each piece of line is only tested against the highway's pieces near it)
  const HG=new Map();
  for(let j=0;j<pts.length-1;j++){const [hx,hz]=pts[j],[gx,gz]=pts[j+1];
    for(let x=Math.floor(Math.min(hx,gx)/50);x<=Math.floor(Math.max(hx,gx)/50);x++)for(let z=Math.floor(Math.min(hz,gz)/50);z<=Math.floor(Math.max(hz,gz)/50);z++){const k=x*100000+z;if(!HG.has(k))HG.set(k,[]);HG.get(k).push(j);}}
  for(const M of ML.links){if(!mlLinkBuilt(M))continue;const C=M.C;
    for(let i=0;i<C.length-1;i+=2){const [ax,az]=C[i],[bx,bz]=C[Math.min(C.length-1,i+2)],ex=bx-ax,ez=bz-az,near=new Set();
      for(let x=Math.floor(Math.min(ax,bx)/50);x<=Math.floor(Math.max(ax,bx)/50);x++)for(let z=Math.floor(Math.min(az,bz)/50);z<=Math.floor(Math.max(az,bz)/50);z++)for(const j of HG.get(x*100000+z)||[])near.add(j);
      for(const j of near){const [hx,hz]=pts[j],[gx,gz]=pts[j+1],fx=gx-hx,fz=gz-hz,den=ex*fz-ez*fx;if(!den)continue;
        const t=((hx-ax)*fz-(hz-az)*fx)/den,u=((hx-ax)*ez-(hz-az)*ex)/den;
        if(t>=0&&t<1&&u>=0&&u<1){const k=u<0.5?j:j+1;if(!cross.some(c=>Math.abs(cum[c]-cum[k])<40))cross.push(k);}}}}
  // and over every river (js/river.js), on a longer deck that spans the water and its banks, square on or not
  const rdeck=new Map();
  for(const R of RIVERS){const C=laneCurve(riverAllPts(R).map(([x,z])=>[x*CH,z*CH])),hw=Math.max(R.w[0],R.w[1])+RIVER_BANK+RIVER_LIP+2;
    for(let i=0;i<C.length-1;i++){const [ax,az]=C[i],[bx,bz]=C[i+1],ex=bx-ax,ez=bz-az,near=new Set();
      for(let x=Math.floor(Math.min(ax,bx)/50);x<=Math.floor(Math.max(ax,bx)/50);x++)for(let z=Math.floor(Math.min(az,bz)/50);z<=Math.floor(Math.max(az,bz)/50);z++)for(const j of HG.get(x*100000+z)||[])near.add(j);
      for(const j of near){const [hx,hz]=pts[j],[gx,gz]=pts[j+1],fx=gx-hx,fz=gz-hz,den=ex*fz-ez*fx;if(!den)continue;
        const t=((hx-ax)*fz-(hz-az)*fx)/den,u=((hx-ax)*ez-(hz-az)*ex)/den;
        if(t>=0&&t<1&&u>=0&&u<1){const k=u<0.5?j:j+1,sin=Math.abs(den)/Math.hypot(ex,ez)/Math.hypot(fx,fz);if(!cross.some(c=>Math.abs(cum[c]-cum[k])<40)){cross.push(k);rdeck.set(k,hw/Math.max(0.5,sin));}}}}}
  cross.sort((a,b)=>a-b);
  // how high the road is along it: a bridge at each crossing, its ramps as long as there's room (to the next, or the end)
  // (a bridge over the other highway is longer: its deck spans that one's whole width)
  const wide=cross.map(i=>sys.some(q=>q.i===i)),dk=cross.map((i,j)=>rdeck.get(i)||(wide[j]?HW_FULL+3:HW_DECK)),sc=cross.map(i=>cum[i]),lift=cum.map(s=>{let y=0;
    sc.forEach((c,j)=>{const room=Math.min(HW_RAMP,(j?(c-sc[j-1])/2:c-12)-HW_FLAT,(j<sc.length-1?(sc[j+1]-c)/2:L-c-12)-HW_FLAT),d=Math.abs(s-c);
      const fl=Math.max(HW_FLAT,dk[j]+1);y=Math.max(y,d<fl?HW_LIFT:d<fl+room?HW_LIFT*(1+Math.cos(Math.PI*(d-fl)/room))/2:0);});return y;});
  const deck=cum.map(s=>sc.some((c,j)=>Math.abs(s-c)<dk[j])),E=cum.map(s=>hwE(Math.min(s,L-s)));
  // the pieces, both ways (a car keeps the direction it arrives in at the far end: L.d)
  const near=s=>{let b=0;cum.forEach((c,i)=>{if(Math.abs(c-s)<Math.abs(cum[b]-s))b=i;});return b;};
  for(const X of exits){X.kS=near(cum[X.ci]-HW_XS);X.kN=near(cum[X.ci]+HW_XS);}
  const sysS=new Map(sys.map(q=>[q.node[0]+","+q.node[1],cum[q.i]])),sysCuts=[...sysS.values()].flatMap(c=>[-SYS_FLY,-SYS_SLIP,SYS_SLIP,SYS_FLY].map(o=>near(c+o)));
  const cuts=[...new Set([0,...exits.flatMap(X=>[X.kS,X.kN]),...sysCuts,pts.length-1])].sort((a,b)=>a-b);
  const piece=(i0,i1,rev)=>{const idx=[];for(let i=i0;i<=i1;i++)idx.push(i);if(rev)idx.reverse();
    return mkLink(idx.map(i=>pts[i]),idx.map(i=>lift[i]),idx.map(i=>E[i]),idx.map(i=>3+(HW_LANE-3)*E[i]),rev?neg(dA):dB);};
  const F=[],Bk=[];for(let j=0;j+1<cuts.length;j++){F.push(piece(cuts[j],cuts[j+1],false));Bk.push(piece(cuts[j],cuts[j+1],true));}
  F.forEach((P,j)=>{if(j+1<F.length)P.next=[F[j+1]];});Bk.forEach((P,j)=>{if(j>0)P.next=[Bk[j-1]];});
  F[0].A=A;Bk[Bk.length-1].A=B;F[F.length-1].B=B;Bk[0].B=A;HW_LINKS.set(hwKey(A,dA),F[0]);HW_LINKS.set(hwKey(B,neg(dB)),Bk[Bk.length-1]);
  H._p={pts,cum,F,Bk,cuts,near,sysS,lift,E,exits:[]};  // (for its system interchanges, built once every highway is done, and its signs)
  // its exits, for the signs (js/hwsigns.js): which way (fw: along pts), where it splits off and where it crosses (along pts), how far after the crossing traffic joins again
  for(const X of exits){const t=hwTownNear(X.node);H._p.exits.push({fw:true,s:cum[X.kS],cross:cum[X.ci],join:HW_XS,name:t},{fw:false,s:cum[X.kN],cross:cum[X.ci],join:HW_XS,name:t});}
  // the line to draw: [x, z, base y (the surface is 7 cm above), width 0..1, lift, on a bridge deck], with 2.4 m
  // more at each end sloping down onto the street
  const w=[[A[0]*CH+dA[0]*4.8,A[1]*CH+dA[1]*4.8,-0.07,0,0,false],...pts.map(([x,z],i)=>[x,z,HW_Y+lift[i],E[i],lift[i],deck[i]]),[B[0]*CH-dB[0]*4.8,B[1]*CH-dB[1]*4.8,-0.07,0,0,false]];
  hwRegister(w,HW_FULL,25);H._p.w=w;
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
const linkW=(L,s)=>L.ramp?0:linkVal(L,L.e,s);  // how wide the highway is there (1: three lanes each way)
// a point on a link s metres along it, lo metres from the outer lane's centre toward the middle (HW_LANE2: the inner
// lane, where the road is full width; a slip road has one lane); out.fx, out.fz: the way along it there; out.y: lift
function linkPt(L,s,lo,out){const {pts,cum}=L;s=clamp(s,0,L.L);
  let a=0,b=cum.length-1;while(b-a>1){const m=(a+b)>>1;if(cum[m]<=s)a=m;else b=m;}
  const p=pts[a],q=pts[b],l=(cum[b]-cum[a])||1,t=(s-cum[a])/l,fx=(q[0]-p[0])/l,fz=(q[1]-p[1])/l,o=L.off[a]+(L.off[b]-L.off[a])*t-lo;
  out.x=p[0]+(q[0]-p[0])*t-fz*o;out.z=p[1]+(q[1]-p[1])*t+fx*o;out.fx=fx;out.fz=fz;out.y=L.lift[a]+(L.lift[b]-L.lift[a])*t;return out;}
// each highway or slip road line in (x, z)'s block, at its piece nearest (x, z) (by distance from its road's edge):
// calls f(distance from its centre line, half width, lift, on a deck (no slopes), base y)
function hwEach(x,z,f){const L=HW_BLOCKS.get(Math.floor(x/CH)+','+Math.floor(z/CH));if(!L)return false;
  for(const {w,i0,i1} of L){let best=1e9,r=null;
    for(let i=Math.max(0,i0-1);i<Math.min(i1+1,w.length-1);i++){const a=w[i],b=w[i+1];
      if(a[0]-x>25&&b[0]-x>25||x-a[0]>25&&x-b[0]>25||a[1]-z>25&&b[1]-z>25||z-a[1]>25&&z-b[1]>25)continue;
      const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,t=clamp(((x-a[0])*dx+(z-a[1])*dz)/l2,0,1),d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
      const hw=w.ramp?HW_RW:hwHalf(a[3]+(b[3]-a[3])*t);if(d-hw<best){best=d-hw;r=[d,hw,a[4]+(b[4]-a[4])*t,a[5]&&b[5],a[2]+(b[2]-a[2])*t];}}
    if(r)f(...r,w);}
  return true;}
function hwFoot(w,lift,deck){return deck?w+0.8:lift>0.01?w+0.3+HW_SLOPE*lift:w;}  // how far out the footprint reaches
// how far (x, z) is outside every highway's (and slip road's) footprint, the road and its embankment; negative: on one
function hwEdge(x,z){let e=1e9;hwEach(x,z,(d,w,lift,deck)=>{e=Math.min(e,d-hwFoot(w,lift,deck));});return e;}
// the highest highway surface (or embankment slope) at (x, z) no higher than lim (several levels at an interchange), or null
function hwGround(x,z,lim=1e9){let g=null;
  hwEach(x,z,(d,w,lift,deck,y)=>{let h=null;if(d<=w+(deck?0.8:0))h=y+0.07;else if(!deck&&d<hwFoot(w,lift,false))h=Math.max(HW_Y,y+0.07-(d-w)/HW_SLOPE);
    if(h!==null&&h<=lim&&(g===null||h>g))g=h;});
  return g;}
// is (x, z) clear of every highway line but `self` (with a margin m)? (for flyover pillars)
function hwClearOf(x,z,self,m){let ok=true;hwEach(x,z,(d,w,lift,deck,y,line)=>{if(line!==self&&d<hwFoot(w,lift,deck)+m)ok=false;});return ok;}
// the highways' stretches in block k: both carriageways, the median with its barrier, white edge lines outside,
// yellow ones along the median (a double yellow line where it narrows to a street) and dashes between the lanes; on a
// bridge, the embankment's slopes and an abutment wall where it ends, then the deck (concrete sides and underside,
// parapets), and guard rails along the raised road
function drawHighways(k,cx,cz){
  drawHwSigns(k,cx,cz);  // (js/hwsigns.js)
  const L=HW_BLOCKS.get(cx+','+cz);if(!L)return;const {P}=k;
  for(const {w,i0,i1} of L){const a=Math.max(0,i0-2),b=Math.min(w.length-1,i1+2),S=w.slice(a,b+1);
    if(w.fly){drawFly(k,S,w.N.slice(a,b+1),w);continue;}if(w.ramp){drawSlip(k,S,w.N.slice(a,b+1));continue;}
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
    const lanes=[];for(let j=1;j<HW_LANES;j++)lanes.push(HW_LANE-HW_LANE2*(j-0.5));  // the lines between the lanes
    alongLine(C.map((p,i)=>[p[0],p[1],p[2]+(E[i]>0.99?1000:0)]),9,3,(x,z,v,tx,tz)=>{if(v>999){const y=v-1000+0.07;for(const lane of lanes)for(const s of [-1,1])oBox(P,x-tz*s*lane,z+tx*s*lane,tx,tz,1.5,0.08,y,y+0.03,0xe8e8e8);}},own);  // (y + 1000 where it's full width)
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
// a system interchange at node n of highway H1 (on the bridge) and the other highway through it: the eight turns
function hwSystem(H1,n){
  const H2=HIGHWAYS.find(G=>G!==H1&&(G.sys||[]).some(m=>m[0]===n[0]&&m[1]===n[1])),C=[n[0]*CH,n[1]*CH],key=n[0]+","+n[1],dot=(p,u)=>(p[0]-C[0])*u[0]+(p[1]-C[1])*u[1];
  const dirs=[];for(const H of [H1,H2]){const P=H._p,i=P.near(P.sysS.get(key)),f=[P.pts[i+1][0]-P.pts[i-1][0],P.pts[i+1][1]-P.pts[i-1][1]],l=Math.hypot(...f),u=[Math.round(f[0]/l),Math.round(f[1]/l)];
    dirs.push({H,u,fw:true},{H,u:[-u[0],-u[1]],fw:false});}
  const cutAt=(D,s)=>{const P=D.H._p;return P.near(P.sysS.get(key)+(D.fw?s:-s));};
  const ending=(D,k)=>{const P=D.H._p,j=P.cuts.indexOf(k);return D.fw?P.F[j-1]:P.Bk[j];},starting=(D,k)=>{const P=D.H._p,j=P.cuts.indexOf(k);return D.fw?P.F[j]:P.Bk[j-1];};
  const lines=[[C,dirs[0].u],[C,dirs[2].u]],nearA=p=>Math.min(...lines.map(([c,u])=>Math.abs((p[0]-c[0])*u[1]-(p[1]-c[1])*u[0])));  // (distance from either highway's middle)
  for(const A of dirs)for(const B of dirs){if(A.H===B.H)continue;
    const a=A.u,b=B.u,rA=[-a[1],a[0]],rB=[-b[1],b[0]],right=b[0]===rA[0]&&b[1]===rA[1],D0=right?SYS_SLIP:SYS_FLY;
    const from=ending(A,cutAt(A,-D0)),to=starting(B,cutAt(B,D0)),p0=linkPt(from,from.L,0,{}),p1=linkPt(to,0,0,{}),P=[],at=(u,s,v,l)=>[C[0]+u[0]*s+v[0]*l,C[1]+u[1]*s+v[1]*l];
    const arc=(q0,q1)=>{const da=(q1[0]-q0[0])*a[0]+(q1[1]-q0[1])*a[1],db=(q1[0]-q0[0])*b[0]+(q1[1]-q0[1])*b[1],n=Math.ceil((Math.abs(da)+Math.abs(db))/2);
      for(let q=0;q<=n;q++){const t=q/n*Math.PI/2,sa=da*Math.sin(t),sb=db*(1-Math.cos(t));P.push([q0[0]+a[0]*sa+b[0]*sb,q0[1]+a[1]*sa+b[1]*sb]);}};
    let lv=0;
    if(right)arc([p0.x,p0.z],[p1.x,p1.z]);
    else{  // a flyover: out beside the highway, a left turn over both, in beside the other
      const q0=[p0.x,p0.z],q1=[p1.x,p1.z],s0=dot(q0,a),l0=dot(q0,rA),s1=dot(q1,b),l1=dot(q1,rB);lv=SYS_LV[a[0]?0:1];
      for(let s=s0;s<-SYS_Q;s+=2)P.push(at(a,s,rA,l0+(SYS_LAT-l0)*ss(clamp((s-s0)/60,0,1))));
      arc(at(a,-SYS_Q,rA,SYS_LAT),at(b,SYS_Q,rB,SYS_LAT));P.pop();
      for(let s=SYS_Q;s<=s1+0.01;s+=2)P.push(at(b,s,rB,SYS_LAT+(l1-SYS_LAT)*ss(clamp((s-(s1-60))/60,0,1))));
      P[P.length-1]=[p1.x,p1.z];}
    if(right){P[0]=[p0.x,p0.z];P[P.length-1]=[p1.x,p1.z];}
    // a flyover stays at ground level until it's clear of the highway's edge (so it peels off the outer lane like a slip
    // road, never rising across it), and is back down before it joins the other one
    const clear=P.map(p=>nearA(p)>HW_FULL+HW_RW+1),i0=Math.max(0,clear.indexOf(true)),i1=Math.min(P.length-1,clear.lastIndexOf(true));
    const cum=cumOf(P),c0=cum[i0],c1=cum[i1],R=21*lv,lift=cum.map(c=>lv?lv*ss(clamp((c-c0)/R,0,1))*ss(clamp((c1-c)/R,0,1)):0),z=P.map(()=>0);
    const Lk=mkLink(P,lift,z,z,b);Lk.ramp='on';Lk.fly=!right;from.next.push(Lk);Lk.next=[to];
    const PA=A.H._p;PA.exits.push({fw:A.fw,s:PA.cum[cutAt(A,-D0)],cross:PA.sysS.get(key),join:SYS_FLY,name:hwDest(B.H,B.fw)});  // (for the signs: the city that way)
    const rw=P.map((p,i)=>[p[0],p[1],HW_Y+lift[i],0,lift[i],lift[i]>0.3,lift[i]>0.3?1e9:nearA(p)]);rw.ramp=true;rw.fly=!right;hwRegister(rw,HW_RW*2,8);}}
// a stretch of flyover: one lane on a deck (its underside, concrete sides and parapets) on pillars, with walls down to
// the ground where it's low; at ground level at its ends, cut back where it meets a highway like a slip road
function drawFly(k,S,N,w){const {P}=k,C=S.map(([x,z,y])=>[x-k.ox,z-k.oz,y]),A=S.map(p=>p[6]),Hh=S.map(p=>p[4]);
  const own=i=>{const m=HW_RW+1;return Math.max(C[i][0],C[i+1][0])+m>-HALF&&Math.min(C[i][0],C[i+1][0])-m<HALF&&Math.max(C[i][1],C[i+1][1])+m>-HALF&&Math.min(C[i][1],C[i+1][1])-m<HALF;};
  const up=i=>Hh[i]>0.3||Hh[i+1]>0.3,clr=i=>A[i]-HW_RW>HW_FULL+0.3&&A[i+1]-HW_RW>HW_FULL+0.3,inner=i=>Hh[i]>0.3?-HW_RW-0.3:Math.min(HW_RW,Math.max(-HW_RW,HW_FULL-A[i]));
  const low=y=>y-HW_Y<2.5,top=y=>y+0.07,paint=y=>y+0.1;
  lineStrip(P,C,N,inner,i=>Hh[i]>0.3?HW_RW+0.3:HW_RW,y=>low(y)?y-0.05:y-0.8,top,0x3b3e45,i=>own(i)&&(up(i)||inner(i)<HW_RW-0.05||inner(i+1)<HW_RW-0.05),y=>!low(y));
  // its sides: a parapet on the deck, down to the ground where it's low (a wall); not where it still overlaps the highway
  for(const s of [-1,1])lineStrip(P,C,N,s>0?HW_RW+0.3:-HW_RW-0.6,s>0?HW_RW+0.6:-HW_RW-0.3,y=>low(y)?HW_Y:y-0.85,y=>y+0.95,0xc9c4ba,i=>own(i)&&up(i)&&(s>0||clr(i)),y=>!low(y));
  lineStrip(P,C,N,HW_RW-0.55,HW_RW-0.4,top,paint,0xe8e8e8,own);lineStrip(P,C,N,-HW_RW+0.4,-HW_RW+0.55,top,paint,0xe8e8e8,i=>own(i)&&(up(i)||clr(i)));
  // solid sides (only at its height where it's up high: roads pass beneath), and pillars where nothing runs below
  for(let i=0;i<C.length-1;i++){if(!up(i))continue;const [ax,az,ay]=C[i],[bx,bz]=C[i+1],mx=(ax+bx)/2,mz=(az+bz)/2,y=ay+0.07;if(mx<-HALF||mx>=HALF||mz<-HALF||mz>=HALF)continue;
    for(const s of [-1,1]){if(s<0&&!clr(i))continue;const px=mx+N[i][0]*s*(HW_RW+0.45),pz=mz+N[i][1]*s*(HW_RW+0.45);solidUp(k,px,pz,Math.abs(bx-ax)/2+0.2,Math.abs(bz-az)/2+0.2,y+0.95,low(ay)?0:y-0.5);}}
  alongLine(C,26,13,(x,z,y,tx,tz)=>{if(y-HW_Y<3||!hwClearOf(k.ox+x,k.oz+z,w,1.5))return;P.box(x,HW_Y,z,1.4,y-0.8-HW_Y,1.4,0xb9b4aa);if(x>=-HALF&&x<HALF&&z>=-HALF&&z<HALF)solid(k,x,z,0.7,0.7,y-0.8);},own);
  k.hwy.push({p:S.map(([x,z])=>[x,z]),w:HW_RW*2});}
export {HIGHWAYS,SYS_SLIP,SYS_FLY,SYS_Q,SYS_LAT,SYS_LV,SYS_BOX,HW_W,HW_Y,HW_TOP,HW_FULL,HW_MED,HW_LANE,HW_LANE2,
  HW_LANES,HW_T,HW_LIFT,HW_DECK,HW_FLAT,HW_RAMP,HW_SLOPE,HW_X,HW_XS,HW_RW,hwE,hwHalf,HW_LINKS,HW_ALL,HW_DRAW,HW_BLOCKS,
  hwKey,linkAt,ss,HW_NOGO,setupHighways,axOf,hwDir,hwLine,hwFinish,cumOf,mkLink,hwRegister,linkVal,linkW,linkPt,hwEach,
  hwFoot,hwEdge,hwGround,hwClearOf,drawHighways,drawSlip,vQuad,hwSystem,drawFly};

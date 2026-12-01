/* ---------- highways: winding roads between the cities ---------- */
// A highway is a chain of junctions on the road grid (nodes): where it leaves one city, one on each east-west
// country road it crosses, and where it enters the next city. Between two of them it doesn't follow the grid but
// winds through the fields as a link (HW_LINKS): a curve, both ways, that traffic drives like a street (js/cars.js:
// c.link). Each link leaves and arrives heading straight along the grid (north or south), so the junctions at its ends
// work as usual, and it stays between two north-south country roads (columns x0..x1), so it never crosses another
// road. It's a dual carriageway: two lanes each way (HW_LANE, the inner one HW_LANE2 nearer the middle) either side
// of a grass median with a concrete barrier, 21 m across in all. Near each junction it narrows (hwE: 0 at the
// junction, 1 at full width from HW_T in) to an ordinary 12 m street with one lane each way, so the junctions work
// as usual. It's drawn by the blocks it crosses (drawHighways) on top of their grass, with a short (1.2 m) ramp down
// onto the street at each end. Countryside blocks keep their fields, trees and hedges off it.
const HIGHWAYS=[{name:'Kingsford Road',x0:14,x1:21,nodes:[[17,-30],[16,-32],[18,-39],[16,-46],[18,-53],[17,-60],[19,-67],[16,-74],[18,-81],[17,-83]]}];
const HW_W=6,HW_Y=0.2,HW_TOP=HW_Y+0.07;  // half width at a junction; the grass it lies on, and its surface (7 cm up, so it never flickers against the grass)
const HW_FULL=10.5,HW_MED=2,HW_LANE=7.75,HW_LANE2=3.5,HW_T=55;  // full half width, half the median, the outer lane's centre (from the middle), how far in the inner lane is, where full width starts
const hwE=d=>{const t=clamp((d-10)/45,0,1);return t*t*(3-2*t);};  // how wide (0..1) d metres from the nearest junction
const hwHalf=e=>HW_W+(HW_FULL-HW_W)*e;
const linkE=(L,s)=>hwE(Math.min(s,L.L-s));
const HW_LINKS=new Map(),HW_BLOCKS=new Map();  // 'nx,nz,dx,dz' -> a link; 'cx,cz' -> the centre lines crossing that block
const hwKey=(n,d)=>n[0]+','+n[1]+','+d[0]+','+d[1];
const linkAt=(node,d)=>HW_LINKS.get(hwKey(node,d));
function setupHighways(){
  for(const H of HIGHWAYS){const r=rng(hash2(H.x0*31+7,H.nodes[0][1]*17-3));
    for(let i=0;i+1<H.nodes.length;i++){
      const A=H.nodes[i],B=H.nodes[i+1],dz=Math.sign(B[1]-A[1]),ax=A[0]*CH,az=A[1]*CH,bx=B[0]*CH,bz=B[1]*CH;
      // the line, as x along z: an S-shaped glide from one junction's x to the other's (smoothstep), plus a few gentle
      // waves sin(k pi t) sin(pi t). Every part is flat at both ends, so the road leaves and meets each street square
      // on, and it can never loop back on itself. Waves are scaled down until it stays inside its columns.
      const z0=az+dz*6,z1=bz-dz*6,len=Math.abs(z1-z0),m=Math.max(0,Math.round((len-200)/150)),amp=[];
      for(let k=1;k<=m;k++)amp.push((r()-0.5)*2*Math.min(80,len/(5*k)));
      const lo=H.x0*CH+24,hi=H.x1*CH-24;let pts,f=1;
      do{pts=[];for(let i=0,n=Math.ceil(len/2);i<=n;i++){const t=i/n,e=t*t*(3-2*t);let x=ax+(bx-ax)*e;
          amp.forEach((a,k)=>{x+=a*f*Math.sin((k+1)*Math.PI*t)*Math.sin(Math.PI*t);});pts.push([x,z0+(z1-z0)*t]);}
        f*=0.8;}while(f>0.05&&pts.some(([x])=>x<lo||x>hi));
      const Lk=addLink(A,[0,dz],B,pts);addLink(B,[0,-dz],A,pts.slice().reverse());
      // the line to draw: 2.4 m more at each end, sloping down onto the street (y: the surface's base; e: how wide)
      const draw=[[ax,az+dz*4.8,-0.07,0],...pts.map(([x,z],i)=>[x,z,HW_Y,linkE(Lk,Lk.cum[i])]),[bx,bz-dz*4.8,-0.07,0]];
      // every block the road (all 21 m of it, and a little more) touches: they draw it and keep things off it
      const keys=new Set(),O=[-12,-6,0,6,12];for(const [x,z] of draw)for(const ox of O)for(const oz of O)keys.add(Math.floor((x+ox)/CH)+','+Math.floor((z+oz)/CH));
      for(const k of keys){if(!HW_BLOCKS.has(k))HW_BLOCKS.set(k,[]);HW_BLOCKS.get(k).push(draw);}}}}
function addLink(A,d,B,pts){const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const L={pts,cum,L:cum[cum.length-1],A,B,d};HW_LINKS.set(hwKey(A,d),L);return L;}
// a point on a link s metres along it, lo metres from the outer lane's centre toward the middle (HW_LANE2: the inner
// lane, where the road is full width); out.fx, out.fz: the way along it there
function linkPt(L,s,lo,out){const {pts,cum}=L;s=clamp(s,0,L.L);
  let a=0,b=cum.length-1;while(b-a>1){const m=(a+b)>>1;if(cum[m]<=s)a=m;else b=m;}
  const p=pts[a],q=pts[b],l=(cum[b]-cum[a])||1,t=(s-cum[a])/l,fx=(q[0]-p[0])/l,fz=(q[1]-p[1])/l,o=3+(HW_LANE-3)*linkE(L,s)-lo;
  out.x=p[0]+(q[0]-p[0])*t-fz*o;out.z=p[1]+(q[1]-p[1])*t+fx*o;out.fx=fx;out.fz=fz;return out;}
// how far (x, z) is outside any highway's edge in its block (negative: on it)
function hwEdge(x,z){const L=HW_BLOCKS.get(Math.floor(x/CH)+','+Math.floor(z/CH));if(!L)return 1e9;let d=1e9;
  for(const w of L)for(let i=0;i<w.length-1;i++){const a=w[i],b=w[i+1];
    if(a[0]-x>12&&b[0]-x>12||x-a[0]>12&&x-b[0]>12||a[1]-z>12&&b[1]-z>12||z-a[1]>12&&z-b[1]>12)continue;
    const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,t=clamp(((x-a[0])*dx+(z-a[1])*dz)/l2,0,1);
    d=Math.min(d,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)-hwHalf(a[3]+(b[3]-a[3])*t));}
  return d;}
// the highways' stretches in block k: both carriageways, the median with its barrier, white edge lines outside,
// yellow ones along the median (a double yellow line where it narrows to a street) and dashes between the lanes
function drawHighways(k,cx,cz){
  const L=HW_BLOCKS.get(cx+','+cz);if(!L)return;const {P}=k;
  for(const w of L){const C=w.map(([x,z,y])=>[x-k.ox,z-k.oz,y]),N=lineNormals(C),E=w.map(p=>p[3]),W=i=>hwHalf(E[i]),M=i=>HW_MED*E[i];
    // every piece that reaches into this block, even one mostly in the next: then the block's road always lies on its
    // own grass, never under the neighbour's (where the two blocks overlap, both draw the same piece in the same place)
    const m=HW_FULL+0.5,own=i=>Math.max(C[i][0],C[i+1][0])+m>-HALF&&Math.min(C[i][0],C[i+1][0])-m<HALF&&Math.max(C[i][1],C[i+1][1])+m>-HALF&&Math.min(C[i][1],C[i+1][1])-m<HALF;
    const lo=y=>y-0.05,top=y=>y+0.07,paint=y=>y+0.1,flat=i=>own(i)&&C[i][2]>0&&C[i+1][2]>0,neg=f=>i=>-f(i);  // (y: the grass it lies on)
    lineStrip(P,C,N,M,W,lo,top,0x3b3e45,own);lineStrip(P,C,N,neg(W),neg(M),lo,top,0x3b3e45,own);  // the carriageways
    lineStrip(P,C,N,neg(M),M,lo,top,0x5f9446,i=>own(i)&&E[i]+E[i+1]>0.02);  // the median's grass
    const bar=i=>own(i)&&E[i]>0.6&&E[i+1]>0.6;lineStrip(P,C,N,-0.2,0.2,top,y=>y+0.85,0xbdb9b0,bar);  // and its concrete barrier
    for(let i=0;i<C.length-1;i++)if(bar(i)){const [ax,az]=C[i],[bx,bz]=C[i+1],mx=(ax+bx)/2,mz=(az+bz)/2;
      if(Math.abs(mx)<HALF&&Math.abs(mz)<HALF)solid(k,mx,mz,Math.abs(bx-ax)/2+0.2,Math.abs(bz-az)/2+0.2,1.05);}
    const o0=i=>W(i)-0.55-0.5*E[i],o1=i=>W(i)-0.4-0.5*E[i],y0=i=>M(i)+0.4,y1=i=>M(i)+0.55;
    lineStrip(P,C,N,o0,o1,top,paint,0xe8e8e8,flat);lineStrip(P,C,N,neg(o1),neg(o0),top,paint,0xe8e8e8,flat);
    lineStrip(P,C,N,y0,y1,top,paint,0xf2c443,flat);lineStrip(P,C,N,neg(y1),neg(y0),top,paint,0xf2c443,flat);
    const lane=HW_LANE-HW_LANE2/2;  // the line between the two lanes
    alongLine(C.map((p,i)=>[p[0],p[1],E[i]]),9,3,(x,z,e,tx,tz)=>{if(e>0.99)for(const s of [-1,1])oBox(P,x-tz*s*lane,z+tx*s*lane,tx,tz,1.5,0.08,HW_Y+0.07,HW_Y+0.1,0xe8e8e8);},own);
    k.hwy.push(w.map(([x,z])=>[x,z]));}}

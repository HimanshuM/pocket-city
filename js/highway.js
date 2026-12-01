/* ---------- highways: winding roads between the cities ---------- */
// A highway is a chain of junctions on the road grid (nodes): where it leaves one city, one on each east-west
// country road it crosses, and where it enters the next city. Between two of them it doesn't follow the grid but
// winds through the fields as a link (HW_LINKS): a curve, both ways, that traffic drives like a street (js/cars.js:
// c.link). Each link leaves and arrives heading straight along the grid (north or south), so the junctions at its ends
// work as usual, and it stays between two north-south country roads (columns x0..x1), so it never crosses another
// road. The road is 12 m wide like a street, drawn by the blocks it crosses (drawHighways) on top of their grass, with
// a short (1.2 m) ramp down onto the street at each end. Countryside blocks keep their fields, trees and hedges off it.
const HIGHWAYS=[{name:'Kingsford Road',x0:14,x1:21,nodes:[[17,-30],[16,-32],[18,-39],[16,-46],[18,-53],[17,-60],[19,-67],[16,-74],[18,-81],[17,-83]]}];
const HW_W=6,HW_Y=0.2,HW_TOP=HW_Y+0.07;  // half width; the grass it lies on, and its surface (7 cm up, so it never flickers against the grass)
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
      addLink(A,[0,dz],B,pts);addLink(B,[0,-dz],A,pts.slice().reverse());
      // the line to draw: 2.4 m more at each end, sloping down onto the street (y: the surface's base)
      const draw=[[ax,az+dz*4.8,-0.07],...pts.map(([x,z])=>[x,z,HW_Y]),[bx,bz-dz*4.8,-0.07]];
      // every block the road (all 12 m of it, and a little more) touches: they draw it and keep things off it
      const keys=new Set();for(const [x,z] of draw)for(const ox of [-8,0,8])for(const oz of [-8,0,8])keys.add(Math.floor((x+ox)/CH)+','+Math.floor((z+oz)/CH));
      for(const k of keys){if(!HW_BLOCKS.has(k))HW_BLOCKS.set(k,[]);HW_BLOCKS.get(k).push(draw);}}}}
function addLink(A,d,B,pts){const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  HW_LINKS.set(hwKey(A,d),{pts,cum,L:cum[cum.length-1],A,B,d});}
// a point on a link s metres along it, lo metres from the right-hand lane's centre toward the oncoming one; out.fx,
// out.fz: the way along it there
function linkPt(L,s,lo,out){const {pts,cum}=L;s=clamp(s,0,L.L);
  let a=0,b=cum.length-1;while(b-a>1){const m=(a+b)>>1;if(cum[m]<=s)a=m;else b=m;}
  const p=pts[a],q=pts[b],l=(cum[b]-cum[a])||1,t=(s-cum[a])/l,fx=(q[0]-p[0])/l,fz=(q[1]-p[1])/l,o=3-lo;
  out.x=p[0]+(q[0]-p[0])*t-fz*o;out.z=p[1]+(q[1]-p[1])*t+fx*o;out.fx=fx;out.fz=fz;return out;}
// how far (x, z) is from any highway's centre line in its block (for keeping things off the road)
function hwDist(x,z){const L=HW_BLOCKS.get(Math.floor(x/CH)+','+Math.floor(z/CH));if(!L)return 1e9;
  let d=1e9;for(const pts of L)d=Math.min(d,laneDist(x,z,pts));return d;}
// the highways' stretches in block k: the surface, a dashed yellow centre line and white edge lines
function drawHighways(k,cx,cz){
  const L=HW_BLOCKS.get(cx+','+cz);if(!L)return;const {P}=k;
  for(const w of L){const C=w.map(([x,z,y])=>[x-k.ox,z-k.oz,y]),N=lineNormals(C);
    // every piece that reaches into this block, even one mostly in the next: then the block's road always lies on its
    // own grass, never under the neighbour's (where the two blocks overlap, both draw the same piece in the same place)
    const m=HW_W+0.5,own=i=>Math.max(C[i][0],C[i+1][0])+m>-HALF&&Math.min(C[i][0],C[i+1][0])-m<HALF&&Math.max(C[i][1],C[i+1][1])+m>-HALF&&Math.min(C[i][1],C[i+1][1])-m<HALF;
    lineStrip(P,C,N,-HW_W,HW_W,y=>y-0.05,y=>y+0.07,0x3b3e45,own);  // (y: the grass it lies on)
    for(const s of [-1,1])lineStrip(P,C,N,s>0?5.45:-5.6,s>0?5.6:-5.45,y=>y+0.07,y=>y+0.1,0xe8e8e8,i=>own(i)&&C[i][2]>0&&C[i+1][2]>0);
    alongLine(C,6,3,(x,z,y,tx,tz)=>{if(y>0)oBox(P,x,z,tx,tz,1.5,0.08,y+0.07,y+0.1,0xf2c443);},own);
    k.hwy.push(w.map(([x,z])=>[x,z]));}}

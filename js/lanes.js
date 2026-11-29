/* ---------- curvy lanes: winding roads inside some blocks ---------- */
// The main streets stay a grid (traffic, lights and pedestrians depend on it), but some blocks get a winding lane
// through them that joins their street edges: a crescent of houses in the suburbs, or a drive through a park. You
// can drive them; traffic doesn't use them. A lane is a smooth curve through a few points (Catmull-Rom), drawn as a
// strip of road with a dashed centre line, with lamps beside it. Everything else in the block is kept off it.
const LANE_W=7,LANE_Y=0.26;  // lane width, and its surface height (just above the lawn)
const LANE_SHAPES={  // control points in block coordinates, entering and leaving at the lot edge (+-34)
  crescent:[[-16,34],[-16,16],[-12,-2],[0,-11],[12,-2],[16,16],[16,34]],          // in and back out on one street
  sbend:[[-34,-12],[-20,-12],[-8,-6],[0,0],[8,6],[20,12],[34,12]],                 // across, from one street to the opposite one
  sweep:[[-10,34],[-10,20],[-6,4],[4,-6],[20,-10],[34,-10]]};                      // round the corner, between two neighbouring streets
// a Catmull-Rom curve through the points, about every 1.6 m
function laneCurve(cp){
  const out=[];
  for(let i=0;i<cp.length-1;i++){const p0=cp[Math.max(0,i-1)],p1=cp[i],p2=cp[i+1],p3=cp[Math.min(cp.length-1,i+2)];
    const n=Math.max(2,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/1.6));
    for(let s=0;s<n;s++){const t=s/n,t2=t*t,t3=t2*t,f=(a,b,c,d)=>0.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
      out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);}}
  out.push(cp[cp.length-1]);return out;
}
// distance from (x,z) to the lane's centre line
function laneDist(x,z,pts){
  let best=1e9;
  for(let i=0;i<pts.length-1;i++){const [ax,az]=pts[i],[bx,bz]=pts[i+1],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1,t=clamp(((x-ax)*dx+(z-az)*dz)/l2,0,1);
    best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t));}
  return best;
}
// a flat face on top (y), wound so it faces up whichever way the corners come in
function upQuad(P,a,b,c,d,y,col){
  const q=[a,b,c,d];let area=0;for(let i=0;i<4;i++){const [x0,z0]=q[i],[x1,z1]=q[(i+1)%4];area+=x0*z1-x1*z0;}
  if(area>0)q.reverse();P.quad(q.map(([x,z])=>[x,y,z]),[0,1,0],col);
}
// pick a shape, turn it to a random side (0-3 quarter turns) and build the lane; returns its centre line
function buildLane(k,shape){
  const {P,r}=k,rot=r()*4|0,turn=([x,z])=>rot===0?[x,z]:rot===1?[-z,x]:rot===2?[-x,-z]:[z,-x];
  const pts=laneCurve(LANE_SHAPES[shape].map(turn)),n=pts.length,L=[],Rt=[];
  for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;
    L.push([nx,nz]);Rt.push([pts[i][0],pts[i][1]]);}
  const at=(i,o)=>[pts[i][0]+L[i][0]*o,pts[i][1]+L[i][1]*o],hw=LANE_W/2;
  for(let i=0;i<n-1;i++){
    upQuad(P,at(i,-hw),at(i,hw),at(i+1,hw),at(i+1,-hw),LANE_Y,0x3b3e45);                        // asphalt
    for(const s of [-1,1])upQuad(P,at(i,s*(hw-0.35)),at(i,s*(hw-0.2)),at(i+1,s*(hw-0.2)),at(i+1,s*(hw-0.35)),LANE_Y+0.01,0xd9d9d4);  // edge lines
    if(i%3===0&&i+2<n)upQuad(P,at(i,-0.08),at(i,0.08),at(i+2,0.08),at(i+2,-0.08),LANE_Y+0.01,0xf2c443);}  // dashed centre line
  // lamps every ~28 m along alternate sides, just off the edge
  for(let i=6,s=1;i<n-4;i+=17,s=-s){const [x,z]=at(i,s*(hw+1));if(Math.abs(x)<31&&Math.abs(z)<31)lamp(k,x,z);}
  k.lanes.push(pts.map(([x,z])=>[k.ox+x,k.oz+z]));  // for the minimap
  return pts;
}
// is a w x d footprint at (x,z) clear of the lane (plus a margin) and inside the block's lot?
const laneClear=(x,z,w,d,pts,m)=>Math.abs(x)+w/2<30&&Math.abs(z)+d/2<30&&
  [[0,0],[-1,-1],[1,-1],[-1,1],[1,1],[0,-1],[0,1],[-1,0],[1,0]].every(([a,b])=>laneDist(x+a*w/2,z+b*d/2,pts)>LANE_W/2+m);

/* a suburban crescent: lawn, a winding lane, and houses along it facing the lane, with trees in the gaps */
function laneHouses(k){
  const {B,P,r}=k;
  P.box(0,0.2,0,62,0.05,62,pick(GREENS,r));
  const pts=buildLane(k,pick(['crescent','crescent','sbend','sweep'],r)),placed=[];
  const free=(x,z,w,d)=>placed.every(([a,b,c,e])=>Math.abs(x-a)>(w+c)/2+2||Math.abs(z-b)>(d+e)/2+2);
  // walk along the lane and try a house on each side every ~12 m, set back from the edge
  for(let i=3;i<pts.length-3;i+=7)for(const s of [-1,1]){
    const a=pts[i-1],b=pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*s,nz=dx/l*s;
    const fx=Math.abs(nx)>Math.abs(nz),w=8+r()*3,d=7+r()*2,[sx,sz]=fx?[d,w]:[w,d],off=LANE_W/2+5.5+(fx?sx:sz)/2;  // 5.5 m front yard: room for a car on the path
    const x=pts[i][0]+nx*off,z=pts[i][1]+nz*off;
    if(!laneClear(x,z,sx,sz,pts,2.5)||!free(x,z,sx,sz))continue;placed.push([x,z,sx,sz]);
    const h=(r()<0.55?2:1)*3.5,col=pick(HOUSE_COLS,r);
    B.box(x,0.2,z,sx,h,sz,col,'house');P.roof(x,0.2+h,z,sx+0.8,2+r()*1.2,sz+0.8,pick(ROOF_COLS,r),!fx,col);solid(k,x,z,sx/2,sz/2,0.2+h+3.2);
    // the front faces the lane (toward -n): a door, and a path to the lane edge; sometimes a car on it
    const fdx=fx?-Math.sign(nx):0,fdz=fx?0:-Math.sign(nz),fx0=x+fdx*sx/2,fz0=z+fdz*sz/2,gap=off-(fx?sx:sz)/2-LANE_W/2;
    P.box(fx0+fdx*0.05,0.2,fz0+fdz*0.05,fx?0.12:1.2,2.3,fx?1.2:0.12,0x6b4a2f);
    P.box(fx0+fdx*gap/2,0.2,fz0+fdz*gap/2,fx?gap:3,0.08,fx?3:gap,0x8e8a84);
    if(r()<0.3){const c=makeCar(pick(CAR_COLS,r),pickCarType(r));placeCar(c,k.ox+fx0+fdx*gap/2,k.oz+fz0+fdz*gap/2,Math.atan2(-fdx,-fdz));k.cars.push(c);}}
  // trees wherever there's room
  for(let n=0;n<22;n++){const x=(r()*2-1)*27,z=(r()*2-1)*27;if(laneClear(x,z,2.6,2.6,pts,1.5)&&free(x,z,2.6,2.6))tree(k,x,z,0.8+r()*0.4);}
  // street trees along the kerb, except in the lane's mouth
  const st=(x,z)=>{if(r()<0.6&&laneDist(x,z,pts)>LANE_W/2+2)tree(k,x,z,0.8);};
  for(const t of [-21,-7,7,21]){st(33,t);st(-33,t);st(t,33);st(t,-33);}
}

/* a park with a winding drive through it: lawn, the lane, a pond and trees kept off it, benches beside it */
function parkDrive(k){
  const {P,r}=k;
  P.box(0,0.2,0,LOT*2-2,0.05,LOT*2-2,0x74b55c);
  const pts=buildLane(k,pick(['sbend','sweep'],r));
  for(let tries=0;tries<12;tries++){const wx=(r()*2-1)*18,wz=(r()*2-1)*18;
    if(laneClear(wx,wz,17,12,pts,2)){P.box(wx,0.2,wz,17,0.1,12,0xb9ad93);P.box(wx,0.27,wz,16,0.04,11,0x4aa3cf);break;}}
  for(let n=0;n<30;n++){const x=(r()*2-1)*28,z=(r()*2-1)*28;if(laneClear(x,z,2.6,2.6,pts,1.5))tree(k,x,z,0.8+r()*0.5);}
  for(let i=10;i<pts.length-6;i+=14){const a=pts[i-1],b=pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,x=pts[i][0]-dz/l*(LANE_W/2+2.2),z=pts[i][1]+dx/l*(LANE_W/2+2.2);
    if(Math.abs(x)<30&&Math.abs(z)<30)bench(k,x,z,Math.abs(dx)>Math.abs(dz));}
}

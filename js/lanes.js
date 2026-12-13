/* ---------- curvy lanes: winding roads inside some blocks ---------- */
import {BRICK_COLS,B_PAL,CAR_COLS,FAC_PAL,GLASS_COLS,GREENS,HOUSE_PAL,LOT,ROOF_PAL,TALL_PAL,clamp,pick,shade} from './util.js';
import {bench,door,lamp,officeRoof,pond,solid,towerDoor,tree} from './world.js';
import {bldTrim,chimney,makeCar,pickCarType,placeCar,roofKit,trDoorFace} from './index.js';  // (files loaded later: index.js runs every module in order)
// The main streets stay a grid (traffic, lights and pedestrians depend on it), but some blocks get a winding lane
// through them that joins their street edges: crescents, cul-de-sacs and loop drives in the suburbs, drives through
// parks, and lanes through paved plazas downtown. You can drive them; traffic doesn't use them. A lane is made of
// pieces: smooth curves through a few points (Catmull-Rom) or rings, drawn as strips of road with a dashed centre
// line and lamps beside them. Everything else in the block is kept off them.
const LANE_W=7,LANE_Y=0.26;  // lane width, and its surface height (just above the lawn)
// each layout is a list of pieces: {cp: control points} for a curve, or {ring: [x, z, radius]} for a ring road.
// Block coordinates; curves enter and leave at the lot edge (+-34). Pieces that join a ring end on it.
const LANE_SHAPES={
  crescent:[{cp:[[-16,34],[-16,16],[-12,-2],[0,-11],[12,-2],[16,16],[16,34]]}],   // in and back out on one street
  sbend:[{cp:[[-34,-12],[-20,-12],[-8,-6],[0,0],[8,6],[20,12],[34,12]]}],          // across, from one street to the opposite one
  sweep:[{cp:[[-10,34],[-10,20],[-6,4],[4,-6],[20,-10],[34,-10]]}],                // round the corner, between two neighbouring streets
  culdesac:[{ring:[0,-6,6]},{cp:[[0,34],[2,24],[-2,12],[0,0]]}],                   // a dead end with a turning circle
  loop:[{ring:[0,0,15]},{cp:[[0,34],[3,26],[0,15]]},{cp:[[0,-34],[-3,-26],[0,-15]]}]};  // a ring road joined to two opposite streets
// a Catmull-Rom curve through the points, about every 1.6 m
function laneCurve(cp){
  const out=[];
  for(let i=0;i<cp.length-1;i++){const p0=cp[Math.max(0,i-1)],p1=cp[i],p2=cp[i+1],p3=cp[Math.min(cp.length-1,i+2)];
    const n=Math.max(2,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/1.6));
    for(let s=0;s<n;s++){const t=s/n,t2=t*t,t3=t2*t,f=(a,b,c,d)=>0.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
      out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);}}
  out.push(cp[cp.length-1]);return out;
}
// a ring as a closed line (the first point repeated at the end)
function laneRing(cx,cz,rad){const n=Math.ceil(Math.PI*2*rad/1.6),out=[];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;out.push([cx+Math.cos(a)*rad,cz+Math.sin(a)*rad]);}return out;}
// distance from (x,z) to a centre line, and to the nearest of several
function laneDist(x,z,pts){
  let best=1e9;
  for(let i=0;i<pts.length-1;i++){const [ax,az]=pts[i],[bx,bz]=pts[i+1],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1,t=clamp(((x-ax)*dx+(z-az)*dz)/l2,0,1);
    best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t));}
  return best;
}
const lanesDist=(x,z,list)=>Math.min(...list.map(p=>laneDist(x,z,p)));
// a flat face on top (y), wound so it faces up whichever way the corners come in
function upQuad(P,a,b,c,d,y,col){
  const q=[a,b,c,d];let area=0;for(let i=0;i<4;i++){const [x0,z0]=q[i],[x1,z1]=q[(i+1)%4];area+=x0*z1-x1*z0;}
  if(area>0)q.reverse();P.quad(q.map(([x,z])=>[x,y,z]),[0,1,0],col);
}
// a sloped face (corners with their own heights), wound to face up
function slopeQuad(P,q,col){let area=0;for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4];area+=a[0]*b[2]-b[0]*a[2];}if(area>0)q=q.slice().reverse();P.quad(q,[0,1,0],col);}
// draw one piece of lane along a centre line. layer lifts pieces that join a ring above it, so their asphalt covers
// the ring's edge line where they meet (and nothing flickers where they overlap). A piece that joins a ring is
// trimmed to end just inside the ring's outer edge, and its own markings stop at that edge, so the ring's markings
// carry on across the joint. Where a piece reaches the street, a short ramp (a dropped kerb) runs down to it.
// own (optional): a test for which points belong to this block, when one long road crosses several blocks (each
// block draws the segments whose middle is in it); bound: how far from the block centre lamps may stand.
function drawLane(k,pts,closed,layer,rings,avoid=[],own=null,bound=31){
  const all=pts,hw=LANE_W/2,y=LANE_Y+layer*0.012,inRing=(p,m)=>rings.some(([x,z,R])=>Math.hypot(p[0]-x,p[1]-z)<R+hw+m);
  if(!closed&&rings.length){let a=0,e=pts.length;while(e>2&&inRing(pts[e-2],-0.6))e--;while(a<e-2&&inRing(pts[a+1],-0.6))a++;pts=pts.slice(a,e);}
  const {P}=k,n=pts.length,L=[];
  for(let i=0;i<n;i++){
    const a=pts[closed&&i===0?n-2:Math.max(0,i-1)],b=pts[closed&&i===n-1?1:Math.min(n-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
    L.push([-dz/l,dx/l]);}
  const at=(i,o)=>[pts[i][0]+L[i][0]*o,pts[i][1]+L[i][1]*o];
  for(let i=0;i<n-1;i++){
    if(own&&!own([(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2]))continue;
    upQuad(P,at(i,-hw),at(i,hw),at(i+1,hw),at(i+1,-hw),y,0x3b3e45);                        // asphalt
    if(!closed&&(inRing(pts[i],0)||inRing(pts[i+1],0)))continue;                          // (no markings inside a ring)
    for(const s of [-1,1])upQuad(P,at(i,s*(hw-0.35)),at(i,s*(hw-0.2)),at(i+1,s*(hw-0.2)),at(i+1,s*(hw-0.35)),y+0.008,0xd9d9d4);  // edge lines
    if(i%3===0&&i+2<n)upQuad(P,at(i,-0.08),at(i,0.08),at(i+2,0.08),at(i+2,-0.08),y+0.008,0xf2c443);}  // dashed centre line
  // dropped kerbs: at an end on the lot edge, a ramp 2 m out over the kerb down to the street, widening a little
  if(!closed)for(const [i,j] of [[0,1],[n-1,n-2]]){const p=pts[i];if(Math.max(Math.abs(p[0]),Math.abs(p[1]))<33.5||(own&&!own(p)))continue;
    const tx=p[0]-pts[j][0],tz=p[1]-pts[j][1],tl=Math.hypot(tx,tz)||1,ox=tx/tl*2.2,oz=tz/tl*2.2,[nx,nz]=L[i],w2=hw+1.3;
    slopeQuad(P,[[p[0]-nx*hw,y,p[1]-nz*hw],[p[0]+nx*hw,y,p[1]+nz*hw],[p[0]+ox+nx*w2,0.012,p[1]+oz+nz*w2],[p[0]+ox-nx*w2,0.012,p[1]+oz-nz*w2]],0x3b3e45);}
  // lamps every ~28 m along alternate sides, just off the edge
  for(let i=6,s=1;i<n-4;i+=17,s=-s){const [x,z]=at(i,s*(hw+1));if(Math.abs(x)<bound&&Math.abs(z)<bound&&(!own||own(pts[i]))&&!inRing([x,z],-hw-1.5)&&!(avoid.length&&lanesDist(x,z,avoid)<hw+1.5))lamp(k,x,z);}
  k.lanes.push(all.map(([x,z])=>[k.ox+x,k.oz+z]));  // for the minimap, and to keep street-side things off it
}
// build a layout, turned to a random side (0-3 quarter turns); returns its centre lines and its rings
function buildLane(k,shape){
  const r=k.r,rot=r()*4|0,turn=([x,z])=>rot===0?[x,z]:rot===1?[-z,x]:rot===2?[-x,-z]:[z,-x],lines=[],rings=[];
  // rings first, so the pieces that join them know where they are (and the rings keep their lamps off those pieces)
  const curves=LANE_SHAPES[shape].filter(p=>!p.ring).map(p=>laneCurve(p.cp.map(turn)));
  for(const p of LANE_SHAPES[shape])if(p.ring){const [x,z]=turn(p.ring),pts=laneRing(x,z,p.ring[2]);drawLane(k,pts,true,0,[],curves);lines.push(pts);rings.push([x,z,p.ring[2]]);}
  for(const pts of curves){drawLane(k,pts,false,rings.length?1:0,rings);lines.push(pts);}
  return {lines,rings};
}
// is a w x d footprint at (x,z) clear of the lane (plus a margin) and inside the block's lot?
const laneClear=(x,z,w,d,lines,m)=>Math.abs(x)+w/2<30&&Math.abs(z)+d/2<30&&
  [[0,0],[-1,-1],[1,-1],[-1,1],[1,1],[0,-1],[0,1],[-1,0],[1,0]].every(([a,b])=>lanesDist(x+a*w/2,z+b*d/2,lines)>LANE_W/2+m);
// the middle of a ring: a planted island (cul-de-sac) or a green with a fountain (loop drive)
function ringMiddle(k,[x,z,rad],paved){
  const {P,r}=k,ir=rad-LANE_W/2-0.3;
  P.box(x,0.2,z,ir*1.4,0.12,ir*1.4,paved?0xcfc9bf:0x6aab4f);
  if(ir<4){tree(k,x,z,0.75);return;}
  P.cyl(x,0.2,z,2.5,0.5,0xb9ad93,18);P.cyl(x,0.2,z,2.1,0.55,0x4aa3cf,18);P.cyl(x,0.7,z,0.4,1.7,0xd8d2c4,8,0.25);P.blob(x,2.3,z,0.7,0.35,0.7,0xd8d2c4,{seg:8,rings:4});solid(k,x,z,2.5,2.5,0.7);  // fountain
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2+0.5;tree(k,x+Math.cos(a)*ir*0.72,z+Math.sin(a)*ir*0.72,0.7+r()*0.3);}
}
// the middle of each ring is kept for ringMiddle: a footprint for the 'placed' lists below
const ringKeep=rings=>rings.map(([x,z,rad])=>{const s=2*(rad-LANE_W/2);return [x,z,s,s];});
// street trees along the kerb, except in a lane's mouth
function laneStreetTrees(k,lines,p){
  const st=(x,z)=>{if(k.r()<p&&lanesDist(x,z,lines)>LANE_W/2+2)tree(k,x,z,0.8);};
  for(const t of [-21,-7,7,21]){st(33,t);st(-33,t);st(t,33);st(t,-33);}
}

/* suburban lanes (crescent, S-bend, corner, cul-de-sac or loop): lawn, the lane, and houses along it facing it */
function laneHouses(k){
  const {B,P,r}=k;
  P.box(0,0.2,0,62,0.05,62,pick(GREENS,r));
  const {lines,rings}=buildLane(k,pick(['crescent','crescent','sbend','sweep','culdesac','culdesac','loop'],r)),placed=[];
  rings.forEach(g=>ringMiddle(k,g,false));placed.push(...ringKeep(rings));
  const free=(x,z,w,d)=>placed.every(([a,b,c,e])=>Math.abs(x-a)>(w+c)/2+2||Math.abs(z-b)>(d+e)/2+2);
  // walk along each piece and try a house on each side every ~11 m, set back from the edge
  for(const pts of lines)for(let i=3;i<pts.length-3;i+=7)for(const s of [-1,1]){
    const a=pts[i-1],b=pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*s,nz=dx/l*s;
    const fx=Math.abs(nx)>Math.abs(nz),w=8+r()*3,d=7+r()*2,[sx,sz]=fx?[d,w]:[w,d],off=LANE_W/2+5.5+(fx?sx:sz)/2;  // 5.5 m front yard: room for a car on the path
    const x=pts[i][0]+nx*off,z=pts[i][1]+nz*off;
    if(!laneClear(x,z,sx,sz,lines,2.5)||!free(x,z,sx,sz))continue;placed.push([x,z,sx,sz]);
    const h=(r()<0.55?2:1)*3.5,col=pick(HOUSE_PAL,r);
    const rh=2+r()*1.2;B.box(x,0.2,z,sx,h,sz,col,'house');P.roof(x,0.2+h,z,sx+0.8,rh,sz+0.8,pick(ROOF_PAL,r),!fx,col);solid(k,x,z,sx/2,sz/2,0.2+h+3.2);chimney(k,x,z,sx,sz,h,rh,!fx);
    // the front faces the lane (toward -n): a door, and a path to the lane edge; sometimes a car on it
    const fdx=fx?-Math.sign(nx):0,fdz=fx?0:-Math.sign(nz),fx0=x+fdx*sx/2,fz0=z+fdz*sz/2,gap=Math.max(0.5,lanesDist(fx0,fz0,lines)-LANE_W/2);
    P.box(fx0+fdx*0.05,0.2,fz0+fdz*0.05,fx?0.12:1.2,2.3,fx?1.2:0.12,0x6b4a2f);door(k,fx0,fz0,fdx,fdz,'house',h>4?2:1);
    P.box(fx0+fdx*gap/2,0.2,fz0+fdz*gap/2,fx?gap:3,0.08,fx?3:gap,0x8e8a84);
    if(gap>4.8&&r()<0.3){const c=makeCar(pick(CAR_COLS,r),pickCarType(r));placeCar(c,k.ox+fx0+fdx*gap/2,k.oz+fz0+fdz*gap/2,Math.atan2(-fdx,-fdz));k.cars.push(c);}}
  // trees wherever there's room
  for(let n=0;n<22;n++){const x=(r()*2-1)*27,z=(r()*2-1)*27;if(laneClear(x,z,2.6,2.6,lines,1.5)&&free(x,z,2.6,2.6))tree(k,x,z,0.8+r()*0.4);}
  laneStreetTrees(k,lines,0.6);
}

/* a park with a winding drive (or a loop drive round a fountain): lawn, the lane, a pond and trees kept off it */
function parkDrive(k){
  const {P,r}=k;
  P.box(0,0.2,0,LOT*2-2,0.05,LOT*2-2,0x74b55c);
  const {lines,rings}=buildLane(k,pick(['sbend','sweep','loop'],r));
  rings.forEach(g=>ringMiddle(k,g,false));
  const keep=ringKeep(rings),free=(x,z,w,d)=>keep.every(([a,b,c,e])=>Math.abs(x-a)>(w+c)/2+1||Math.abs(z-b)>(d+e)/2+1);
  for(let tries=0;tries<12;tries++){const wx=(r()*2-1)*18,wz=(r()*2-1)*18;
    if(laneClear(wx,wz,17,12,lines,2)&&free(wx,wz,17,12)){pond(P,wx,wz,17,12);k.ponds=[[wx,wz,17,12]];break;}}
  for(let n=0;n<30;n++){const x=(r()*2-1)*28,z=(r()*2-1)*28;if(laneClear(x,z,2.6,2.6,lines,1.5)&&free(x,z,2.6,2.6))tree(k,x,z,0.8+r()*0.5);}
  for(const pts of lines)for(let i=10;i<pts.length-6;i+=14){const a=pts[i-1],b=pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,x=pts[i][0]-dz/l*(LANE_W/2+2.2),z=pts[i][1]+dx/l*(LANE_W/2+2.2);
    if(Math.abs(x)<30&&Math.abs(z)<30&&lanesDist(x,z,lines)>LANE_W/2+1.2)bench(k,x,z,Math.abs(dx)>Math.abs(dz));}
}

/* a downtown plaza: paving, a lane winding through (or a loop round a fountain), and towers fitted around the
   curves (same heights and facade styles as city blocks), with trees in planters and benches along the lane */
function lanePlaza(k,ht){
  const {B,P,r}=k;
  P.box(0,0.2,0,62,0.04,62,0xcfc9bf);
  const {lines,rings}=buildLane(k,pick(['sbend','sweep','loop','crescent'],r));
  rings.forEach(g=>ringMiddle(k,g,true));
  const placed=ringKeep(rings),free=(x,z,w,d)=>placed.every(([a,b,c,e])=>Math.abs(x-a)>(w+c)/2+3||Math.abs(z-b)>(d+e)/2+3);
  // try a tower in each cell of a 3 x 3 grid, shrinking it until it fits beside the lane
  for(const px of [-19,0,19])for(const pz of [-19,0,19])for(const sz of [17,13,10,7.5]){
    const w=sz-r()*2,d=sz-r()*2;if(!laneClear(px,pz,w,d,lines,2)||!free(px,pz,w,d))continue;placed.push([px,pz,w,d]);
    const floors=Math.max(2,Math.round((2+r()*5)*ht*(0.55+r()*0.9))),h=floors*3.5;
    const fs=pick(floors>12?TALL_PAL:FAC_PAL,r);  // (the city's own mix)
    const col=fs==='glass'?pick(GLASS_COLS,r):fs==='brick'?pick(BRICK_COLS,r):pick(B_PAL,r);
    B.box(px,0.2,pz,w,h,d,col,fs);P.box(px,0.2+h,pz,w+0.3,0.45,d+0.3,shade(col,0.82));solid(k,px,pz,w/2,d/2,h+0.65);const dr=towerDoor(k,px,pz,w,d,floors,fs,col);if(dr.kind==='office')officeRoof(k,dr,px,pz,w,d,h+0.65);else roofKit(k,px,pz,w,d,h+0.65,floors,fs);
    bldTrim(k,px,pz,w,d,0.2,floors,fs,col,{kind:dr.kind,front:trDoorFace(px,pz),f0:dr.kind==='shop'?2:1});break;}
  // planters with trees, and benches, along the lane
  for(const pts of lines)for(let i=5,s=1;i<pts.length-3;i+=9,s=-s){
    const a=pts[i-1],b=pts[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,x=pts[i][0]-dz/l*s*(LANE_W/2+2.4),z=pts[i][1]+dx/l*s*(LANE_W/2+2.4);
    if(!laneClear(x,z,2,2,lines,0.8)||!free(x,z,2,2))continue;
    if(r()<0.6){P.box(x,0.2,z,2,0.6,2,0x9a948a);tree(k,x,z,0.7);}else bench(k,x,z,Math.abs(dx)>Math.abs(dz));}
  laneStreetTrees(k,lines,0.5);
}
export {LANE_W,LANE_Y,LANE_SHAPES,laneCurve,laneRing,laneDist,lanesDist,upQuad,slopeQuad,drawLane,buildLane,laneClear,
  ringMiddle,ringKeep,laneStreetTrees,laneHouses,parkDrive,lanePlaza};

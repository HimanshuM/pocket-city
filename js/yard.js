/* ---------- the railway yard and Harbour Junction ---------- */
// A fenced yard of 4 x 3 blocks by the sea (YARD), with no streets inside (like a parkway: roadOpen, pwCover).
// The main line ramps down off its viaduct into it (EW_RAMPS, railY), runs through on the ground and climbs out
// again. In the middle is Harbour Junction, a station on the ground: two through platforms on the main line with a
// footbridge between them, and two bay platforms where the north-south line ends at buffers, opening onto a
// concourse and the station front on the seaside road. Around it: sidings with parked trains and wagons, a depot
// shed, a container terminal with a crane, floodlights, and a car park for the station.
// The whole yard is laid out once in world coordinates (yardPlan); each block draws only the pieces inside it.
const YARD={x0:7,z0:1,w:4,h:3};
const yardAt=(cx,cz)=>cx>=YARD.x0&&cx<YARD.x0+YARD.w&&cz>=YARD.z0&&cz<YARD.z0+YARD.h?YARD:null;
const yardCol=cx=>cx>=YARD.x0&&cx<YARD.x0+YARD.w;
const JUNCTION_CX=7,JUNCTION_X=685;           // the station counts as the main line's stop for column 7; its platforms' middle
const EW_RAMPS=[510,660,770,920];              // the main line: down from the deck (510-660), on the ground, up again (770-920)
const GPLAT_Y=1.3;                             // the platforms' height on the ground (0.73 above the rails, like the viaduct's)
const NS_W=718.1,NS_E=721.9;                   // the north-south line's two tracks (southbound west, northbound east)
const BAY_END=297.5;                           // where the bay tracks end, at the buffers

function yardBlock(k){
  const X0=k.ox-HALF,X1=k.ox+HALF,Z0=k.oz-HALF,Z1=k.oz+HALF,mine=(x,z)=>x>=X0&&x<X1&&z>=Z0&&z<Z1,r=rng(91370);
  const STONE=0xcfc9bf,DARK=0x3e444c,BLUE=0x3f6fd9,STEP=0xbfb6a8,GRAVEL=0x9a948a,BRICK=0xa8624a;
  k.type='yard';const [cx0,cx1,cz0,cz1]=pwCover(Math.round(k.ox/CH-0.5),Math.round(k.oz/CH-0.5));k.cover=[cx0,cx1,cz0,cz1];
  k.P.box((cx0+cx1)/2,0,(cz0+cz1)/2,cx1-cx0,0.2,cz1-cz0,GRAVEL);  // gravel over everything, the removed streets too
  // the kit: everything in world coordinates, kept only if it's in this block
  const box=(g,x,y,z,sx,sy,sz,col,wall)=>{if(mine(x,z))k[g].box(x-k.ox,y,z-k.oz,sx,sy,sz,col,wall);};
  const clip=(x0,z0,x1,z1)=>{const a=Math.max(x0,X0),b=Math.min(x1,X1),c=Math.max(z0,Z0),d=Math.min(z1,Z1);return a<b&&c<d?[a,c,b,d]:null;};
  const flat=(x0,z0,x1,z1,y)=>{const c=clip(x0,z0,x1,z1);if(c)k.raised.push({x0:c[0],z0:c[1],x1:c[2],z1:c[3],y});};
  const wall=(x0,z0,x1,z1,top,bot=0)=>{const c=clip(x0,z0,x1,z1);if(c)k.boxes.push([c[0],c[1],c[2],c[3],top,bot]);};
  // the underside of a roof or deck (boxes have no bottom face, so roofs you stand under need one)
  const under=(x,z,sx,sz,y,col)=>{if(mine(x,z))downQuad(k.P,x-sx/2-k.ox,z-sz/2-k.oz,x+sx/2-k.ox,z+sz/2-k.oz,y,col);};
  const hl=(x,y,z,reach,str)=>{if(mine(x,z))k.hlamps.push(x,y,z,reach,str);};
  const lampAt=(x,z)=>{if(mine(x,z))lamp(k,x-k.ox,z-k.oz);};
  // a straight line cut into short pieces (so each block draws its own share), and an arc
  const line=(x0,z0,x1,z1)=>{const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,z1-z0)/4)),o=[];for(let i=0;i<=n;i++)o.push([x0+(x1-x0)*i/n,z0+(z1-z0)*i/n]);return o;};
  const arc=(cx,cz,rad,a0,a1)=>{const n=Math.ceil(Math.abs(a1-a0)*rad/2),o=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;o.push([cx+Math.cos(a)*rad,cz+Math.sin(a)*rad]);}return o;};
  const track=(pts,y=0.2)=>{const own=i=>mine((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2);let any=false;for(let i=0;i<pts.length-1;i++)if(own(i)){any=true;break;}
    if(!any)return;drawTrack(k.P,pts.map(([x,z])=>[x-k.ox,z-k.oz,y]),own);k.rails.push(pts);};
  const buffers=(x,z,ax,s)=>{box('P',x,0.35,z,ax?0.6:2.6,0.9,ax?2.6:0.6,0x5a5f68);box('P',x-(ax?s*0.35:0),0.85,z-(ax?0:s*0.35),ax?0.3:2,0.35,ax?2:0.3,0xc0392b);};
  // a fence along a straight line, cut at the block edges
  const fenceLine=(x0,z0,x1,z1)=>{const ax=z0===z1,a=ax?x0:z0,b=ax?x1:z1;
    for(let s=Math.floor(a/CH)*CH;s<b;s+=CH){const p=Math.max(a,s),q=Math.min(b,s+CH);if(q-p<0.5)continue;const m=(p+q)/2,x=ax?m:x0,z=ax?z0:m;
      if(mine(x,z))fence(k,x-k.ox,z-k.oz,q-p,ax);}};
  // a railing on a platform from (x0,z0) to (x1,z1) at height y (it stops you)
  const railing=(x0,z0,x1,z1,y)=>{const x=(x0+x1)/2,z=(z0+z1)/2,sx=Math.max(0.08,Math.abs(x1-x0)),sz=Math.max(0.08,Math.abs(z1-z0)),n=Math.max(1,Math.round(Math.max(sx,sz)/2));
    box('P',x,y+1,z,sx+0.04,0.08,sz+0.04,0x6b6f7a);box('P',x,y+0.15,z,sx,0.6,sz,0x9fc3d8);
    for(let i=0;i<=n;i++)box('P',x0+(x1-x0)*i/n,y,z0+(z1-z0)*i/n,0.08,1,0.08,0x6b6f7a);wall(x-sx/2,z-sz/2,x+sx/2,z+sz/2,y+1.2,y);};
  // a flight of steps (along 'x' or 'z', across c0..c1, from b at y0 to t at y1), split at block edges across it
  const steps=(ax,c0,c1,b,t,y0,y1,col)=>{const along=(b+t)/2;
    for(let s=Math.floor(c0/CH)*CH;s<c1;s+=CH){const p=Math.max(c0,s),q=Math.min(c1,s+CH);if(q-p<0.3)continue;const m=(p+q)/2;
      if(ax==='x'?mine(along,m):mine(m,along)){const ox=k.ox,oz=k.oz;ax==='x'?stairsOut(k,'x',p-oz,q-oz,b-ox,t-ox,y0,y1,col):stairsOut(k,'z',p-ox,q-ox,b-oz,t-oz,y0,y1,col);}}};
  // a plain shed wall (no windows) from (x0,z0) to (x1,z1), h tall: sheet cladding with an upright rib every 4 m
  const shedWall=(x0,z0,x1,z1,h,col)=>{const ax=z0===z1,len=Math.abs(ax?x1-x0:z1-z0),x=(x0+x1)/2,z=(z0+z1)/2,n=Math.round(len/4);
    box('P',x,0.2,z,ax?len:0.5,h,ax?0.5:len,col);for(let i=0;i<=n;i++){const t=-len/2+i*len/n;box('P',ax?x+t:x,0.2,ax?z:z+t,ax?0.3:0.8,h,ax?0.8:0.3,shade(col,0.85));}};
  // a parked wagon or coach on a siding, centred at (x,z) along x (ax) or z; returns its length
  const wagon=(x,z,ax,kind,col)=>{const L=kind==='coach'?14:kind==='tank'?11:13,b=(dx,y,dz,sl,sy,sw,c,g='P')=>box(g,x+(ax?dx:dz),0.57+y,z+(ax?dz:dx),ax?sl:sw,sy,ax?sw:sl,c);
    for(const e of [-1,1])b(e*(L/2-2.4),-0.3,0,2.4,0.7,2.2,0x2b2d33);b(0,0.4,0,L-0.6,0.4,2.6,0x3e3a36);
    if(kind==='coach'){b(0,0.8,0,L-0.3,2.9,2.9,0xf1ece2);b(0,3.7,0,L-1.2,0.3,2.5,0xc8c2b6);b(0,1.25,0,L-0.5,0.32,2.98,col);b(0,1.9,0,L-2.5,0.95,2.96,0xa9b8c4,'G');}
    else if(kind==='tank'){b(0,0.9,0,L-1.6,2.3,2.5,col);b(0,1.4,0,L-1.4,1.3,2.8,col);b(0,3.2,0,1.2,0.4,1.2,shade(col,0.8));}
    else if(kind==='box'){b(0,0.8,0,L-0.6,3,2.9,col);b(0,3.8,0,L-0.4,0.12,3,shade(col,0.8));}
    else{const n=r()<0.5?2:1;for(let i=0;i<n;i++)b(n===2?(i-0.5)*6.3:0,0.8,0,6.1,2.6,2.44,pick(CONT_COLS,r));}  // container flat
    return L;};
  // a string of wagons along a straight siding from a to b (along x or z), with gaps; mixed: 'coach' or freight
  const parked=(ax,c,a,b,kinds)=>{let p=a;while(true){const kind=pick(kinds,r),col=pick([0xff7a45,0x2e6da4,0x8a3a2e,0x3f8f5a,0x4a4f58,0xd98e04],r),L=kind==='coach'?14:kind==='tank'?11:13;
    if(p+L>b)break;wagon(ax?p+L/2:c,ax?c:p+L/2,ax,kind,col);p+=L+0.7;if(r()<0.12)p+=8+r()*14;}};

  /* the main line through the yard (rows of blocks along RAIL_Z draw it, ramps and all) */
  if(Math.floor(k.oz/CH)===RAIL_CZ)railCurve(k);

  /* the north-south line's tracks on the ground: two tracks from the throat to the bay platforms' buffers, a
     scissors crossover, and the double-track curve onto the main line toward the east (all just above the main
     line's bed where they cross it) */
  const NSY=0.23;
  // (the line from the north comes down its ramp into the yard)
  {let any=false;for(let z=80;z<184;z+=2)if(mine(NS_X-1,z+1))any=true;
   if(any){nsLine(k,80,184,i=>mine(NS_X-1,80+i*2+1));k.rails.push([[NS_W,80],[NS_W,184]],[[NS_E,80],[NS_E,184]]);}}
  track(line(NS_W,184,NS_W,BAY_END),NSY);track(line(NS_E,184,NS_E,BAY_END),NSY);
  track(line(NS_W,184,NS_E,197),NSY+0.01);track(line(NS_E,184,NS_W,197),NSY+0.01);
  track(arc(755,205,755-NS_W,Math.PI,Math.PI/2),NSY);track(arc(755,205,755-NS_E,Math.PI,Math.PI/2),NSY);
  for(const x of [NS_W,NS_E])buffers(x,BAY_END+0.3,false,1);

  /* sidings */
  // west of the north-south line: a ladder off the southbound track, six sidings running north, the depot shed over three
  const lad=[[NS_W,224],[683,200]];track(line(lad[0][0],lad[0][1],lad[1][0],lad[1][1]),0.21);
  const sid=[708,703,698,693,688,683];
  for(const x of sid){const z0=224-(NS_W-x)*24/(NS_W-683);track(line(x,z0,x,100));buffers(x,99.6,false,-1);}
  parked(false,708,112,200,['tank','box']);parked(false,703,104,190,['flat','flat','box']);parked(false,698,104,195,['coach']);
  parked(false,693,112,160,['coach']);parked(false,688,108,150,['coach']);
  // the depot shed (x 679.5-696.5, z 104-166): brick sides, an end wall, open toward the ladder, lights inside
  for(const x of [679.5,696.5]){shedWall(x,104,x,166,8,0x8f6a55);wall(x-0.25,104,x+0.25,166,8.2);}
  shedWall(679.5,104,696.5,104,8,0x8f6a55);box('P',688,8.2,135,18.4,0.5,63,0x5a6068);under(688,135,18.4,63,8.2,0x6b6f7a);box('P',688,8.7,135,4,0.6,58,0x9fc3d8);
  for(const z of [112,128,144,160])hl(688,7,z,10,0.35);
  // east, off the westbound main line: five carriage sidings with parked trains
  track(line(776,238.1,806,204),0.21);
  for(const z of [230,224,218,212,206]){const x0=776+(238.1-z)*30/34.1;track(line(x0,z,868,z));buffers(868.4,z,true,1);}
  parked(true,230,800,866,['coach']);parked(true,218,805,866,['coach']);parked(true,212,808,860,['coach','box']);parked(true,206,812,866,['flat','tank']);
  // south-east, off the eastbound main line: freight sidings and a goods shed by the seaside road
  track(line(776,241.9,806,276),0.21);
  for(const z of [250,256,262,268,274]){const x0=776+(z-241.9)*30/34.1;track(line(x0,z,868,z));buffers(868.4,z,true,1);}
  parked(true,256,795,866,['flat','tank','box']);parked(true,268,806,866,['flat','flat','tank']);parked(true,274,812,850,['box']);
  box('P',825,0.2,296,70,7,22,0xb7a58a);for(let x=792;x<=858;x+=6)box('P',x,0.2,296,0.4,7,22.4,0x9c8d73);box('P',800,0.2,284.9,6,4.5,0.1,0x5a5f68);box('P',836,0.2,284.9,6,4.5,0.1,0x5a5f68);  // (loading doors)
  box('P',825,7.2,296,71,0.5,23,0x6b6f7a);
  // north-east: the maintenance depot, a big hall with four tracks in, fed by a lead off the northbound track
  track([...line(NS_E,178,745,160),...line(745,160,762,150).slice(1)],0.21);
  for(const z of [116,126,136,146]){track([...line(762,150,775,z),...line(775,z,856,z).slice(1)]);buffers(856.4,z,true,1);}
  for(const z of [111,151]){shedWall(770,z,862,z,10,0x8a9098);wall(770,z-0.3,862,z+0.3,10.2);}
  shedWall(862,111,862,151,10,0x8a9098);box('P',816,10.2,131,94,0.5,42,0x5a6068);under(816,131,94,42,10.2,0x6b6f7a);
  for(const x of [786,806,826,846]){box('P',x,10.7,131,6,0.8,36,0x9fc3d8);hl(x,9,126,12,0.35);hl(x,9,140,12,0.35);}
  box('P',771,7.2,131,0.6,3,41,0x8a9098);  // (over the doorways)
  parked(true,126,790,855,['coach']);parked(true,146,800,855,['coach']);
  // piles of rails and sleepers, and a staff building, between the depot and the carriage sidings
  for(let i=0;i<6;i++){const x=790+i*13,z=172+(i%2)*10;for(let s=0;s<3;s++)box('P',x,0.2+s*0.3,z,10,0.3,2.6-s*0.4,i%3?0x5a4a3a:0x9aa1aa);}
  box('B',852,0.2,184,12,7,8,0xc9c3b6,'classic');box('P',852,7.2,184,12.4,0.4,8.4,0x6b6f7a);
  // the container terminal (north-west): stacks of containers under a big gantry crane
  for(let i=0;i<5;i++)for(let j=0;j<15;j++){if(r()<0.18)continue;const x=592+i*3.1+(i>2?14:0),z=110+j*7,n=1+(r()*3|0);for(let s=0;s<n;s++)box('P',x,0.2+s*2.6,z,2.44,2.6,6.1,pick(CONT_COLS,r));}
  for(const z of [118,162,200]){for(const x of [586,626])box('P',x,0.2,z,1,15,1,0xd98e04);box('P',606,15.2,z,42,1.2,1.2,0xd98e04);}
  box('P',606,16.4,159,42,1,84,0xc77f04);box('P',612,13,140,4,2.6,4,0x3e444c);
  // a signal box inside the curve, and signals beside the tracks
  box('B',745,0.2,222,6,6,4,0xb5604a,'brick');box('P',745,6.2,222,6.6,0.4,4.6,0x4a4f58);box('G',745,3.6,220,4.8,1.4,0.04,0xffd9a0);
  for(const [x,z] of [[714.5,176],[725.5,176],[712,214],[652,233.6],[652,246.4],[775,233],[775,247]]){box('P',x,0.2,z,0.2,4,0.2,DARK);box('P',x,4.2,z,0.5,0.9,0.4,0x24272d);box('G',x,4.6,z,0.3,0.25,0.42,0x40ff70);}
  // floodlight masts
  for(const [x,z] of [[650,150],[740,150],[850,175],[850,282],[760,292],[630,214]]){box('P',x,0.2,z,0.45,16,0.45,DARK);box('P',x,16.2,z,2.4,0.9,0.6,0x3e444c);box('G',x,16.1,z,2.2,0.2,0.5,0xffffff);hl(x,15.5,z,40,0.55);}

  /* Harbour Junction */
  const PY=GPLAT_Y,BY=5.6,PX0=656,PX1=716.4;
  // the through platforms on the main line (north and south), with yellow lines, a barrier along the track edge,
  // canopies, lights, benches, departure boards and name signs
  for(const [z0,z1,edge] of [[230.4,236.4,236.4],[243.6,249.6,243.6]]){const zm=(z0+z1)/2,io=edge===z1?-1:1;
    box('P',(PX0+PX1)/2,0.2,zm,PX1-PX0,PY-0.2,z1-z0,STONE);flat(PX0,z0,PX1,z1,PY);
    box('P',(PX0+PX1)/2,PY,edge+io*0.25,PX1-PX0,0.012,0.3,0xf2c443);wall(PX0,edge-0.05,PX1,edge+0.05,PY+1.6,PY);
    const zp=zm+io*1.3;for(const x of [672,684,696,708]){box('P',x,PY,zp,0.25,3,0.25,DARK);wall(x-0.15,zp-0.15,x+0.15,zp+0.15,PY+3,PY);}
    box('P',690,PY+3,zm,44,0.25,4.8,DARK);under(690,zm,44,4.8,PY+3,0x5a6068);for(let x=672;x<=708;x+=7.2){box('G',x,PY+2.9,zm,3,0.1,0.35,0xffffff);hl(x,PY+2.8,zm,8,0.4);}
    for(const x of [678,690,702]){box('P',x,PY,zm+io*1.4,2,0.45,0.55,0x8a5a3a);wall(x-1,zm+io*1.4-0.28,x+1,zm+io*1.4+0.28,PY+0.9,PY);}
    box('P',696,PY+2.2,zm,3.2,0.75,0.12,0x24272d);box('G',696,PY+2.27,zm,2.9,0.6,0.15,0xffb347);
    for(const x of [684,708]){box('P',x,PY+2.05,zm,3.4,0.8,0.1,BLUE);box('G',x,PY+2.15,zm,3,0.6,0.14,0xfff6ea);}
    railing(PX0,z0,PX0,z1,PY);}
  railing(PX0,230.45,PX1-2.4,230.45,PY);railing(PX1-0.05,230.4,PX1-0.05,236.4,PY);  // the north platform: closed in
  railing(PX0,249.55,668,249.55,PY);railing(674,249.55,710.5,249.55,PY);           // the south one: steps down to the car park
  steps('z',668,674,252.8,249.6,0.2,PY,STEP);
  // the footbridge between them, with stairs on each platform
  steps('x',246.9,249.4,667,659.2,PY,BY,STEP);steps('x',230.6,233.1,667,659.2,PY,BY,STEP);
  box('P',657.6,BY-0.4,240,3.2,0.4,19.4,0xa8a49a);under(657.6,240,3.2,19.4,BY-0.4,0x8a867d);flat(656,230.4,659.2,249.6,BY);
  railing(656.05,230.4,656.05,249.6,BY);railing(659.15,233.1,659.15,246.9,BY);
  box('P',657.6,BY+2.6,240,3.8,0.2,19.8,DARK);under(657.6,240,3.8,19.8,BY+2.6,0x5a6068);for(const z of [234,240,246])hl(657.6,BY+2.4,z,8,0.35);
  // the bay platforms either side of the north-south tracks, ending at the concourse
  for(const [x0,x1,edge] of [[710.5,716.4,716.4],[723.6,729.5,723.6]]){const xm=(x0+x1)/2,io=edge===x1?-1:1;
    box('P',xm,0.2,273.6,x1-x0,PY-0.2,48,STONE);flat(x0,249.6,x1,BAY_END+0.1,PY);
    box('P',edge+io*0.25,PY,273.6,0.3,0.012,48,0xf2c443);wall(edge-0.05,243.6,edge+0.05,BAY_END,PY+1.6,PY);
    const xp=xm+io*1.3;for(const z of [258,270,282,294]){box('P',xp,PY,z,0.25,3,0.25,DARK);wall(xp-0.15,z-0.15,xp+0.15,z+0.15,PY+3,PY);}
    box('P',xm,PY+3,275,4.8,0.25,46,DARK);under(xm,275,4.8,46,PY+3,0x5a6068);for(let z=256;z<=294;z+=7.6){box('G',xm,PY+2.9,z,0.35,0.1,3,0xffffff);hl(xm,PY+2.8,z,8,0.4);}
    box('P',xm+io*1.4,PY,266,0.55,0.45,2,0x8a5a3a);wall(xm+io*1.4-0.28,265,xm+io*1.4+0.28,267,PY+0.9,PY);
    railing(edge===x1?x0:x1,249.6,edge===x1?x0:x1,BAY_END,PY);}
  railing(723.6,249.65,729.5,249.65,PY);
  // the concourse at the end of the bays, the station front on the seaside road, and steps down to the pavement
  box('P',723,0.2,304.3,44,PY-0.2,13.4,STONE);flat(701,BAY_END,745,311,PY);wall(716.4,BAY_END-0.1,723.6,BAY_END+0.1,PY+1.6,PY);
  steps('z',708,738,314,311,0.2,PY,STEP);railing(701,BAY_END+0.05,710.5,BAY_END+0.05,PY);railing(729.5,BAY_END+0.05,745,BAY_END+0.05,PY);
  for(const s of [-1,1]){const x=723+s*22.2;box('B',x,0.2,304,0.6,9,14.6,BRICK,'brick');wall(x-0.3,297,x+0.3,311.3,9.2);}
  box('P',723,9.2,304,46,0.5,15.4,0x5a6068);under(723,304,46,15.4,9.2,0xe8e4dc);box('P',723,9.7,304,20,1.2,10,0x9fc3d8);
  for(const x of [712,723,734])for(const z of [301,307])hl(x,6.5,z,12,0.6);
  for(const x of [713,733])box('G',x,8.2,303,2.2,0.1,6,0xffffff);
  if(mine(723,311.8))shopSign(k,723-k.ox,311.8-k.oz,0,1,12,7.2,BLUE);
  box('P',705,PY,301,0.6,1.8,4,0x2f8f83);box('G',704.68,PY+1,301,0.03,0.5,3,0xa9d8ff);wall(704.6,299,705.4,303,PY+1.8,PY);  // ticket machines
  box('P',741,PY+2.2,303,0.12,1,6,0x24272d);box('G',740.9,PY+2.3,303,0.06,0.8,5.6,0xffb347);  // a big departures board
  // the car park behind the south platform, with an entrance from the seaside road
  box('P',648,0.2,281,100,0.04,58,0x4a4d55);
  for(const z of [266,290])for(let x=602;x<=696;x+=3){box('P',x,0.24,z-5,0.12,0.01,5,0xeeeeee);box('P',x,0.24,z+5,0.12,0.01,5,0xeeeeee);}
  for(const z of [262,270,286,294])for(let x=603.5;x<=695;x+=3){if(r()>0.55)continue;
    if(mine(x,z)){const c=makeCar(pick(CAR_COLS,r),pickCarType(r));placeCar(c,x,z,z===262||z===286?0:Math.PI);k.cars.push(c);}}
  fenceLine(596,252,596,312);fenceLine(596,252,668,252);fenceLine(674,252,700,252);fenceLine(700,252,700,297);
  for(let i=0;i<7;i++){const x=575+r()*16,z=256+r()*52;if(mine(x,z))tree(k,x-k.ox,z-k.oz,0.8+r()*0.4);}

  /* the yard's edge: a pavement with lamps along the streets around it, and a fence with gaps only for the car park
     and the station front */
  const E0=YARD.x0*CH+(HALF-LOT)+2,E1=(YARD.x0+YARD.w)*CH-(HALF-LOT)-2,N0=YARD.z0*CH+(HALF-LOT)+2,N1=(YARD.z0+YARD.h)*CH-(HALF-LOT)-2;
  for(const [x0,z0,x1,z1] of [[E0,N0,E1,N0],[E0,N0,E0,N1],[E1,N0,E1,N1],[E0,N1,640,N1],[652,N1,701,N1],[745,N1,E1,N1]])fenceLine(x0,z0,x1,z1);
  for(let x=E0+10;x<E1;x+=24){lampAt(x,N0-1);if(x<698||x>748)lampAt(x,N1+1);}
  for(let z=N0+10;z<N1;z+=24){lampAt(E0-1,z);lampAt(E1+1,z);}
}

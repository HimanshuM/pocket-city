/* ---------- the railway: an elevated line with trains ---------- */
// One line runs east-west forever, on a viaduct 8 m up. Through every station it runs straight above the street at
// z = RAIL_Z (one block in from the seafront); between two stations it may sweep away in one long, gentle bend, out
// north over the next street (z = 160) or south over the seaside road (z = 320), and back (railZ). Straight
// stretches are drawn by the block in row RAIL_CZ just south of that street (railBlock); a bend is drawn by the row of
// blocks it crosses, which become railway land: grass and trees under the viaduct (railLand). The viaduct has
// pillars clear of the junctions and traffic lanes, a concrete deck, two tracks with sleepers and rails, and low
// walls. Trains keep to the right like cars: eastbound on the south track, westbound on the north one. A few
// trains run each way; like traffic, a train that gets far from you is moved back to come past again.
const RAIL_CZ=3,RAIL_Z=RAIL_CZ*CH,DECK_TOP=8.2,RAIL_TOP=8.57,TRACK=1.9;  // (track centres: either side of the line)
const TRAIN_V=22,TRAIN_CARS=4,CAR_L=14,CAR_GAP=0.7;

// stations: one every STATION_EVERY blocks along the line, each with a name (the one by the town square is Pocket Central)
const STATION_EVERY=7,PLAT_Y=9.3,PLAT_HALF=32,BRIDGE_Y=14.6;
const STATION_NAMES=['Pocket Central','Harbour Road','Lighthouse','Seaview','Old Mill','Park Lane',"Fisher's Wharf",'Eastgate','Westfield','Northbank'];
const isStation=cx=>((cx%STATION_EVERY)+STATION_EVERY)%STATION_EVERY===0;
const stationX=cx=>cx===JUNCTION_CX?JUNCTION_X:(cx+0.5)*CH;  // the middle of its platforms (Harbour Junction's are in the yard)
const stationName=cx=>{if(cx===JUNCTION_CX)return 'Harbour Junction';const n=STATION_NAMES.length,i=Math.round(cx/STATION_EVERY);return STATION_NAMES[((i%n)+n)%n];};

// the bends: between station n*S and the next one the line may swing D metres north (-) or south (+) and back, as
// one smooth wave over the 6 blocks in between (a curve radius of about 150 m at its tightest). Never across a
// landmark or a parkway. Just east of Pocket Central it bends north, just west of it, south to the sea.
const BEND_L=(STATION_EVERY-1)*CH,_bends=new Map();
function bendOf(n){
  if(_bends.has(n))return _bends.get(n);
  let D=n===0?-CH:n===-1?CH:0;
  if(n!==0&&n!==-1){const v=rng(hash2(n*7+3,5151))();D=v<0.4?-CH:v<0.7?CH:0;}
  const row=D<0?RAIL_CZ-1:RAIL_CZ;
  if(D)for(let c=n*STATION_EVERY+1;c<(n+1)*STATION_EVERY;c++)if(CUSTOM[c+','+row]||parkwayAt(c,row)||yardCol(c)||isStation(c)&&row===RAIL_CZ)D=0;
  _bends.set(n,D);return D;
}
// which row of blocks a bend in column cx crosses (null: the line is straight there)
function bendRow(cx){if(isStation(cx))return null;const D=bendOf(Math.floor(cx/STATION_EVERY));return D?(D<0?RAIL_CZ-1:RAIL_CZ):null;}
// the line's centre z at x, its slope dz/dx, and (railBack) the x reached going d metres back along it from x
function _bendU(x){const n=Math.floor(x/(CH*STATION_EVERY)),D=bendOf(n),u=(x-(n*STATION_EVERY+1)*CH)/BEND_L;return u>0&&u<1&&D?[D,u]:null;}
function railZ(x){const b=_bendU(x);return b?RAIL_Z+b[0]*(1-Math.cos(2*Math.PI*b[1]))/2:RAIL_Z;}
function railSlope(x){const b=_bendU(x);return b?b[0]*Math.PI/BEND_L*Math.sin(2*Math.PI*b[1]):0;}
function railBack(x,dir,d){while(d>1e-6){const st=Math.min(2,d),s=railSlope(x);x-=dir*st/Math.sqrt(1+s*s);d-=st;}return x;}
// a point on a track (dir +1: the eastbound track, south of the centre line; -1 the westbound one) and the heading
// of a train going that way there
function trackAt(x,dir,out){const s=railSlope(x),l=Math.sqrt(1+s*s);out[0]=x-dir*TRACK*s/l;out[1]=railZ(x)+dir*TRACK/l;out[2]=Math.atan2(-dir,-dir*s);return out;}

// this block's stretch of viaduct (k is a block in row RAIL_CZ; the street's centre line is its local z = -HALF).
// At a station the edge walls leave room for the platforms, and the crossheads are wider to carry them.
function railBlock(k,station){
  const {P}=k,z=-HALF,CON=0xa8a49a;
  P.box(0,7.4,z,CH,0.8,8.2,CON);downQuad(P,-HALF,z-4.1,HALF,z+4.1,7.4,0x8a867d);  // the deck (and its underside)
  for(const s of [-1,1]){
    for(const [x,l] of station?[[-36,8],[36,8]]:[[0,CH]]){P.box(x,DECK_TOP,z+s*3.95,l,0.9,0.2,0xb8b2a6);P.box(x,DECK_TOP+0.9,z+s*3.95,l,0.08,0.3,0x8a867d);}  // walls along the edges
    const tz=z+s*TRACK;P.box(0,DECK_TOP,tz,CH,0.15,3,0x6b655c);  // ballast
    for(let x=-HALF+0.8;x<HALF;x+=1.6)P.box(x,DECK_TOP+0.15,tz,0.26,0.08,2.4,0x5a4a3a);  // sleepers
    for(const g of [-0.72,0.72])P.box(0,DECK_TOP+0.23,tz+g,CH,0.14,0.08,0x9aa1aa);}  // rails
  // pillars on the centre line, mid-block (the junctions at the block corners stay clear), with a crosshead on top
  for(const x of [-24,-8,8,24]){P.box(x,0,z,1.2,6.6,1.2,CON);P.box(x,6.6,z,1.6,0.8,station?15.4:7.4,CON);solid(k,x,z,0.6,0.6,7.4);}
}

/* ---- drawing track along any line, at any height ---- */
// A line is a list of local points [x, z, y] (y: the top of the bed under the track: the viaduct's deck, or the
// ground); lineNormals gives the unit sideways direction at each point. own(i) (optional) picks which segments this
// block draws, when a line runs through several blocks.
function lineNormals(C){return C.map((p,i)=>{const a=C[Math.max(0,i-1)],b=C[Math.min(C.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return [-dz/l,dx/l];});}
const offsetLine=(C,N,o)=>C.map((p,i)=>[p[0]+N[i][0]*o,p[1]+N[i][1]*o,p[2]]);
// a vertical face along the bottom edge a-b (heights a: ya0-ya1, b: yb0-yb1), facing n (wound like GB.box's sides)
function sideQuad(P,a,b,ya0,ya1,yb0,yb1,n,col){
  if((b[0]-a[0])*n[1]-(b[1]-a[1])*n[0]<0){[a,b]=[b,a];[ya0,yb0]=[yb0,ya0];[ya1,yb1]=[yb1,ya1];}
  P.quad([[a[0],ya0,a[1]],[b[0],yb0,b[1]],[b[0],yb1,b[1]],[a[0],ya1,a[1]]],[n[0],0,n[1]],col);}
// a strip along the line from offset o0 to o1 across (o0 < o1), from lo(y) up to hi(y): its top and both sides,
// and its underside if under(y) says so
function lineStrip(P,C,N,o0,o1,lo,hi,col,own,under){
  const at=(i,o)=>[C[i][0]+N[i][0]*o,C[i][1]+N[i][1]*o];
  for(let i=0;i<C.length-1;i++){if(own&&!own(i))continue;
    const a0=at(i,o0),a1=at(i,o1),b0=at(i+1,o0),b1=at(i+1,o1),ya=C[i][2],yb=C[i+1][2],n=N[i],la=lo(ya),lb=lo(yb),ha=hi(ya),hb=hi(yb);
    if(ha-la<0.01&&hb-lb<0.01)continue;
    slopeQuad(P,[[a0[0],ha,a0[1]],[a1[0],ha,a1[1]],[b1[0],hb,b1[1]],[b0[0],hb,b0[1]]],col);
    sideQuad(P,a0,b0,la,ha,lb,hb,[-n[0],-n[1]],col);sideQuad(P,a1,b1,la,ha,lb,hb,n,col);
    if(under&&under(ya)){let q=[a0,a1,b1,b0],ar=0;for(let j=0;j<4;j++){const p=q[j],o=q[(j+1)%4];ar+=p[0]*o[1]-o[0]*p[1];}if(ar<0)q=q.reverse();
      P.quad(q.map(([x,z],j)=>[x,j===0||j===1?la:lb,z]),[0,-1,0],0x8a867d);}}}
// an oriented box (sleepers, crossheads): centre (x,z), tx,tz along the line, half-length u along, half-width w across
function oBox(P,x,z,tx,tz,u,w,y0,y1,col){const c=(a,b)=>[x+tx*a-tz*b,z+tz*a+tx*b],q=[c(-u,-w),c(u,-w),c(u,w),c(-u,w)];
  upQuad(P,q[0],q[1],q[2],q[3],y1,col);
  for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],mx=(a[0]+b[0])/2-x,mz=(a[1]+b[1])/2-z,ml=Math.hypot(mx,mz)||1;sideQuad(P,a,b,y0,y1,y0,y1,[mx/ml,mz/ml],col);}}
// call f(x, z, y, tx, tz) every `step` metres along the line, starting `first` metres in
function alongLine(C,step,first,f,own){let arc=0,next=first;
  for(let i=0;i<C.length-1;i++){const [x0,z0,y0]=C[i],[x1,z1,y1]=C[i+1],l=Math.hypot(x1-x0,z1-z0)||1e-6,tx=(x1-x0)/l,tz=(z1-z0)/l;
    while(next<arc+l){const f2=(next-arc)/l;if(!own||own(i))f(x0+(x1-x0)*f2,z0+(z1-z0)*f2,y0+(y1-y0)*f2,tx,tz);next+=step;}arc+=l;}}
// one track: ballast, sleepers every 1.6 m and two rails (rail tops 0.37 above the bed)
function drawTrack(P,C,own){const N=lineNormals(C);
  lineStrip(P,C,N,-1.5,1.5,y=>y,y=>y+0.15,0x6b655c,own);
  alongLine(C,1.6,0.8,(x,z,y,tx,tz)=>oBox(P,x,z,tx,tz,0.13,1.2,y+0.15,y+0.23,0x5a4a3a),own);
  for(const g of [-0.72,0.72])lineStrip(P,C,N,g-0.04,g+0.04,y=>y+0.23,y=>y+0.37,0x9aa1aa,own);}
// the viaduct under a double track (C: its centre line): a deck 0.8 thick with walls along its edges and pillars
// about every 12 m where pillarOk(world x, world z) allows. Where it gets low (an approach ramp) it becomes a solid
// embankment between retaining walls, and on the ground there's nothing to draw.
const LOWDECK=2.4;
function drawViaduct(k,C,own,pillarOk){const {P}=k,N=lineNormals(C),CON=0xa8a49a;
  lineStrip(P,C,N,-4.1,4.1,y=>y-0.8<LOWDECK?0.2:y-0.8,y=>y,CON,own,y=>y-0.8>=LOWDECK);
  const up=i=>(!own||own(i))&&C[i][2]>2&&C[i+1][2]>2;  // walls only up high
  for(const s of [-1,1]){lineStrip(P,C,N,s<0?-4.05:3.85,s<0?-3.85:4.05,y=>y,y=>y+0.9,0xb8b2a6,up);lineStrip(P,C,N,s<0?-4.1:3.8,s<0?-3.8:4.1,y=>y+0.9,y=>y+0.98,0x8a867d,up);}
  let last=[1e9,1e9];alongLine(C,1,6,(x,z,y,tx,tz)=>{const wx=k.ox+x,wz=k.oz+z;if(y-0.8<LOWDECK||!pillarOk(wx,wz))return;
    const d=Math.hypot(x-last[0],z-last[1]);if(d<11)return;last=[x,z];
    P.box(x,0,z,1.2,y-1.6,1.2,CON);oBox(P,x,z,tx,tz,0.8,3.7,y-1.6,y-0.8,CON);solid(k,x,z,0.6,0.6,y-0.8);},own);}
// the main line's pillars stay out of the way: never within 10 m of a north-south street, and either right on an
// east-west street's centre line (between its lanes) or well inside a block
function ewPillarOk(wx,wz){const mx=((wx%CH)+CH)%CH,mz=((wz%CH)+CH)%CH,offX=Math.min(mx,CH-mx),offZ=Math.min(mz,CH-mz);return offX>10&&(offZ<0.8||offZ>10.5);}
// the main line's stretch in this block's column, wherever it runs (a bend, a ramp, the ground), drawn along the
// curve: the viaduct and both tracks. own: optional filter on the segments.
function railCurve(k,own){
  const C=[];for(let x=-HALF;x<=HALF+0.01;x+=2)C.push([x,railZ(k.ox+x)-k.oz,railY(k.ox+x)]);
  drawViaduct(k,C,own,ewPillarOk);const N=lineNormals(C);
  for(const s of [-1,1])drawTrack(k.P,offsetLine(C,N,s*TRACK),own);
}
// the main line's height: the deck (DECK_TOP) everywhere, except where it ramps down into the railway yard and runs
// through it on the ground (js/yard.js)
const easeRamp=t=>{const e=0.15;t=clamp(t,0,1);return t<e?t*t/(2*e*(1-e)):t>1-e?1-(1-t)*(1-t)/(2*e*(1-e)):(t-e/2)/(1-e);};
function railY(x){const [a,b,c,d]=EW_RAMPS;if(x<=a||x>=d)return DECK_TOP;if(x<b)return DECK_TOP-(DECK_TOP-0.2)*easeRamp((x-a)/(b-a));if(x<=c)return 0.2;return 0.2+(DECK_TOP-0.2)*easeRamp((x-c)/(d-c));}
// does the line change height in this column? (then the block draws it with railCurve instead of railBlock's boxes)
const rampCol=cx=>railY(cx*CH)!==DECK_TOP||railY(cx*CH+CH)!==DECK_TOP||railY(cx*CH+HALF)!==DECK_TOP;
// a block a bend crosses: railway land, grass with trees and a few bushes kept clear of the viaduct, and a little
// brick signal box (or a substation behind a fence) wherever there's the most room
function railLand(k){
  const {P,B,r}=k;k.type='railland';
  P.box(0,0.2,0,LOT*2-1,0.06,LOT*2-1,0x7fb35f);
  const pts=[];for(let x=-HALF;x<=HALF;x+=2)pts.push([x,railZ(k.ox+x)-k.oz]);
  const room=(x,z)=>laneDist(x,z,pts);
  // the building first: the spot farthest from the line
  let best=null,bd=0;for(let x=-20;x<=20;x+=5)for(let z=-20;z<=20;z+=5){const d=room(x,z);if(d>bd){bd=d;best=[x,z];}}
  if(best&&bd>13){const [x,z]=best;
    if(r()<0.6){B.box(x,0.26,z,7,6,5,pick(BRICK_COLS,r),'brick');P.box(x,6.26,z,7.6,0.4,5.6,0x4a4f58);solid(k,x,z,3.5,2.5,6.7);
      k.G.box(x,3.6,z+2.52,5.4,1.4,0.04,0xffd9a0);}  // a signal box with a long lit window
    else{P.box(x,0.26,z,8,0.15,8,0x9c968c);for(const [a,b] of [[-3.2,-3.2],[1.8,-2.2],[-2,2]])P.box(x+a,0.41,z+b,2.4,2.6,2.2,0x8f969e);
      fence(k,x,z-4.5,10,true);fence(k,x,z+4.5,10,true);fence(k,x-5,z,9,false);fence(k,x+5,z,9,false);}}  // a substation
  const used=best&&bd>13?[best]:[];
  for(let i=0;i<34;i++){const x=(r()-0.5)*58,z=(r()-0.5)*58;if(room(x,z)<7.5||used.some(([a,b])=>Math.hypot(x-a,z-b)<8))continue;
    if(r()<0.65)tree(k,x,z,0.8+r()*0.45);else{P.box(x,0.26,z,1.6,0.9,1.6,pick(GREENS,r));}}
  railCurve(k);
}

/* a station block: platforms on both sides of the tracks (with canopies, lights, benches, boards and name signs),
   a footbridge over the tracks between them, and the station hall on the street below: open entrances, a grand
   staircase up to the south platform, a ticket office and machines. Shops either side, a plaza behind. All of it
   is walkable at every level (raised areas and stairs, js/world.js). Local coordinates: the street is at z = -40. */
function stationBlock(k,cx){
  const {B,P,G}=k,Z=-HALF,PY=PLAT_Y,BY=BRIDGE_Y,CON=0xa8a49a,STONE=0xcfc9bf,STEP=0xbfb6a8,DARK=0x3e444c,BLUE=0x3f6fd9,BRICK=0xa8624a;
  k.type='station';
  // a railing (with posts) on the floor at y from (x0,z0) to (x1,z1); it stops you
  const railing=(x0,z0,x1,z1,y)=>{const x=(x0+x1)/2,z=(z0+z1)/2,sx=Math.max(0.08,Math.abs(x1-x0)),sz=Math.max(0.08,Math.abs(z1-z0)),n=Math.max(1,Math.round(Math.max(sx,sz)/2));
    P.box(x,y+1,z,sx+0.04,0.08,sz+0.04,0x6b6f7a);P.box(x,y+0.15,z,sx,0.6,sz,0x9fc3d8);
    for(let i=0;i<=n;i++)P.box(x0+(x1-x0)*i/n,y,z0+(z1-z0)*i/n,0.08,1,0.08,0x6b6f7a);solidUp(k,x,z,sx/2,sz/2,y+1.2,y);};
  // the platforms: south (eastbound trains) and north (westbound); the edge toward the tracks has a yellow line and
  // an invisible barrier, so you can't step onto the tracks
  for(const [z0,z1,edge] of [[Z+3.4,Z+7.4,Z+3.4],[Z-7.4,Z-3.4,Z-3.4]]){const zm=(z0+z1)/2,out=edge===z0?z1:z0,io=Math.sign(out-zm);
    P.box(0,8.6,zm,PLAT_HALF*2,0.7,z1-z0,STONE);downQuad(P,-PLAT_HALF,z0,PLAT_HALF,z1,8.6,0x8a867d);raised(k,0,zm,PLAT_HALF,(z1-z0)/2,PY);
    P.box(0,PY,edge+io*0.25,PLAT_HALF*2,0.012,0.3,0xf2c443);solidUp(k,0,edge+io*0.05,PLAT_HALF,0.05,PY+1.6,PY);
    for(const s of [-1,1])railing(s*PLAT_HALF,z0,s*PLAT_HALF,z1,PY);
    // the canopy (stopping short of the footbridge stairs), its lights, benches, a departures board and name signs
    const zp=zm+io*1.3;for(const x of [-28,-16,-4,8]){P.box(x,PY,zp,0.25,3,0.25,DARK);solidUp(k,x,zp,0.15,0.15,PY+3,PY);}
    P.box(-7.5,PY+3,zm,47,0.25,4.8,DARK);downQuad(P,-31,zm-2.4,16,zm+2.4,PY+3,0x5a6068);
    for(let x=-26;x<=12;x+=7.6){G.box(x,PY+2.9,zm,3,0.1,0.35,0xffffff);k.hlamps.push(k.ox+x,PY+2.8,k.oz+zm,8,0.4);}
    for(const x of [-22,-10,4]){P.box(x,PY,zm+io*1.4,2,0.45,0.55,0x8a5a3a);solidUp(k,x,zm+io*1.4,1,0.28,PY+0.9,PY);}
    P.box(-12,PY+2.2,zm,3.2,0.75,0.12,0x24272d);G.box(-12,PY+2.27,zm,2.9,0.6,0.15,0xffb347);
    for(const x of [0,-24]){P.box(x,PY+2.05,zm,3.4,0.8,0.1,BLUE);G.box(x,PY+2.15,zm,3,0.6,0.14,0xfff6ea);}}
  // the south platform's outer railing leaves a gap for the walkway to the hall; the north one is closed
  railing(-PLAT_HALF,Z+7.35,-2,Z+7.35,PY);railing(2,Z+7.35,PLAT_HALF,Z+7.35,PY);railing(-PLAT_HALF,Z-7.35,PLAT_HALF,Z-7.35,PY);
  // the footbridge: stairs up from each platform (along x) to a covered bridge over the tracks
  stairsOut(k,'x',Z+5.5,Z+7.25,18,27,PY,BY,STEP);stairsOut(k,'x',Z-7.25,Z-5.5,18,27,PY,BY,STEP);
  P.box(28.5,BY-0.4,Z,3,0.4,14.6,CON);downQuad(P,27,Z-7.3,30,Z+7.3,BY-0.4,0x8a867d);raised(k,28.5,Z,1.5,7.3,BY);
  railing(30,Z-7.3,30,Z+7.3,BY);railing(27,Z-5.5,27,Z+5.5,BY);railing(27,Z+7.3,30,Z+7.3,BY);railing(27,Z-7.3,30,Z-7.3,BY);
  P.box(28.5,BY+2.7,Z,3.6,0.2,15,DARK);for(const [x,z] of [[27.1,Z-7.2],[29.9,Z-7.2],[27.1,Z+7.2],[29.9,Z+7.2]])P.box(x,BY,z,0.15,2.7,0.15,DARK);
  for(let z=-5;z<=5;z+=5){G.box(28.5,BY+2.6,Z+z,0.4,0.08,1.6,0xffffff);k.hlamps.push(k.ox+28.5,BY+2.5,k.oz+Z+z,8,0.4);}
  // the walkway from the south platform into the hall's upper floor
  P.box(0,8.6,-30.8,4,0.7,3.6,STONE);downQuad(P,-2,-32.6,2,-29,8.6,0x8a867d);raised(k,0,-30.8,2,1.8,PY);
  railing(-2,-32.6,-2,-30.2,PY);railing(2,-32.6,2,-30.2,PY);P.box(0,PY+3,-31,4.6,0.2,4.2,DARK);
  // the station hall: brick walls, a roof, two big entrances from the street and an opening up top for the walkway
  P.box(0,0.2,-19,23.6,0.04,21.6,0xd8d2c4);
  for(const [a,b,y0,y1] of [[-12,-10,0.2,12.5],[-10,-4,4.4,12.5],[-4,-2,0.2,12.5],[-2,2,0.2,8.6],[-2,2,12.1,12.5],[2,4,0.2,12.5],[4,10,4.4,12.5],[10,12,0.2,12.5]]){
    B.box((a+b)/2,y0,-30,b-a,y1-y0,0.4,BRICK,'brick');if(y0<1)solid(k,(a+b)/2,-30,(b-a)/2,0.2,y1);}
  for(const s of [-1,1]){B.box(s*12,0.2,-19,0.4,12.3,22,BRICK,'brick');solid(k,s*12,-19,0.2,11,12.5);}
  B.box(0,0.2,-8,24.4,12.3,0.4,BRICK,'brick');solid(k,0,-8,12.2,0.2,12.5);
  P.box(0,12.5,-19,25,0.5,22.8,0x5a6068);downQuad(P,-12,-30,12,-8,12.5,0xe8e4dc);P.box(0,13,-19,10,1.2,16,0x9fc3d8);  // (a glass lantern on the roof)
  for(const s of [-1,1])shopSign(k,s*7,-30.2,0,-1,5,5.4,BLUE);
  for(const s of [-1,1])for(let x=4.5;x<=9.6;x+=1.5)bollard(k,s*x,-31);  // people walk in, cars don't
  // the grand staircase up to the walkway, a ticket office, ticket machines, boards, benches and lights
  stairsOut(k,'z',-2,2,-15,-29,0.2,PY,STEP);
  P.box(-8,0.2,-10,6,3,3.2,DARK);G.box(-8,1.4,-11.62,4.6,1,0.04,0xe8d9b8);solid(k,-8,-10,3,1.6,3.2);
  for(const x of [5,6.5,8]){P.box(x,0.2,-8.6,1,1.8,0.6,0x2f8f83);G.box(x,1.2,-8.92,0.6,0.5,0.03,0xa9d8ff);solid(k,x,-8.6,0.5,0.3,2);}
  P.box(11.75,3.4,-19,0.1,1.6,6,0x24272d);G.box(11.68,3.5,-19,0.06,1.3,5.6,0xffb347);P.box(-11.75,2.4,-20,0.1,3,5,BLUE);
  for(const [x,z] of [[-8,-17],[-8,-23],[8,-17],[8,-23]]){P.box(x,0.2,z,2.4,0.45,0.6,0x8a5a3a);solid(k,x,z,1.2,0.3,0.65);}
  for(const x of [-7,7])for(const z of [-12,-19,-26]){G.box(x,12.3,z,2,0.1,0.6,0xffffff);k.hlamps.push(k.ox+x,6.5,k.oz+z,14,0.7);}
  // shops either side of the hall, and a plaza with trees, a fountain and benches behind
  for(const s of [-1,1]){const col=pick(BRICK_COLS,k.r);B.box(s*22,0.2,-22,14,7,14,col,'brick');P.box(s*22,7.2,-22,14.3,0.45,14.3,shade(col,0.82));
    solid(k,s*22,-22,7,7,7.65);towerDoor(k,s*22,-22,14,14,2);}
  P.box(0,0.2,13,62,0.04,38,STONE);P.box(0,0.2,13,6,0.5,6,0xcfc7b8);P.box(0,0.7,13,5,0.05,5,0x4fb0d9);solid(k,0,13,3,3,0.7);
  for(const x of [-24,-12,12,24])for(const z of [0,14,27])tree(k,x,z,0.9);
  for(const x of [-6,6])for(const z of [6,20])bench(k,x,z,true);
}
// is (x,z) on the street under the viaduct? (traffic doesn't overtake there: the pillars are on the centre line)
const underRail=(x,z)=>Math.abs(z-railZ(x))<7;

/* ---- the trains ---- */
// one car of a train, built facing -z around its middle, its floor on the rails. cab: the driving cab at the front
// (windscreen, headlights). Two builders: B for the body, L for what glows at night (windows, lights)
function trainCarGeo(cab){
  const B=new GB(),L=new GB(),W=1.45,CREAM=0xf1ece2,DARK=0x2b2d33,ORANGE=0xff7a45,hl=CAR_L/2;
  B.box(0,0.25,-hl+2.6,2.2,0.65,2.4,DARK);B.box(0,0.25,hl-2.6,2.2,0.65,2.4,DARK);  // bogies
  B.box(0,0.6,0,2.6,0.4,CAR_L-0.8,0x3e3a36);  // underframe
  B.box(0,1,0,2.9,2.9,CAR_L-(cab?1.4:0.2),CREAM,);B.box(0,3.9,0,2.5,0.3,CAR_L-1.2,0xc8c2b6);  // body and roof
  for(const s of [-1,1]){B.box(s*W,1.45,0,0.04,0.32,CAR_L-0.4,ORANGE);  // a stripe along each side
    for(let zz=-hl+2.2;zz<hl-1.5;zz+=2.1)if(Math.abs(Math.abs(zz)-3.2)>1)L.box(s*(W+0.01),2.1,zz,0.03,0.95,1.5,0xa9b8c4);  // windows
    for(const d of [-3.2,3.2])B.box(s*(W+0.01),1.05,d,0.03,2.35,1.3,0xd9d2c4);}  // doors
  if(cab){  // a sloping nose with a big windscreen, headlights and small red tail lights
    B.box(0,1,-hl+0.4,2.9,1.6,0.8,CREAM);B.box(0,2.6,-hl+0.9,2.9,1.3,0.6,CREAM);B.box(0,1.45,-hl+0.02,2.9,0.32,0.04,ORANGE);
    L.box(0,2.75,-hl+0.58,2.4,0.9,0.04,0xa9b8c4);
    for(const s of [-1,1]){L.box(s*0.95,1.15,-hl-0.01,0.42,0.22,0.04,0xffffff);L.box(s*0.4,1.15,-hl-0.01,0.18,0.14,0.04,0xff3030);}}
  else for(const e of [-1,1])B.box(0,1.2,e*(hl-0.05),1.4,2.4,0.3,DARK);  // gangways between cars
  return [B.build(),L.build()];
}
const TRAIN_GEO={cab:trainCarGeo(true),car:trainCarGeo(false)};
const trains=[];
function makeTrain(){
  const g=new THREE.Group();
  for(let i=0;i<TRAIN_CARS;i++){const cab=i===0||i===TRAIN_CARS-1,[bg,lg]=cab?TRAIN_GEO.cab:TRAIN_GEO.car,c=new THREE.Group();
    const body=new THREE.Mesh(bg,propMat);body.castShadow=true;c.add(body,new THREE.Mesh(lg,glowMat));
    c.rotation.order='YXZ';g.add(c);}  // (turn, then lean into the bends)
  scene.add(g);return {g,x:0,dir:1,v:TRAIN_V,wait:0,at:null,done:null,ends:[0,0,0,0]};
}
const TRAIN_LEN=TRAIN_CARS*(CAR_L+CAR_GAP)-CAR_GAP,_tp=[0,0,0],_tq=[0,0,0];
// put a train on its track at x (dir +1 = eastbound, south track; -1 = westbound, north track); x is its front.
// Each car is placed on its own along the curve (its middle on the track, facing along it), and leans a little
// into a bend at speed. The last cab faces backwards. t.ends: the front and back of the train (for the minimap).
function placeTrain(t,x,dir){t.x=x;t.dir=dir;
  trackAt(x,dir,_tp);t.ends[0]=_tp[0];t.ends[1]=_tp[1];
  let cx=x,done=0;const lean=0.6*t.v/TRAIN_V;
  for(let i=0;i<TRAIN_CARS;i++){const back=CAR_L/2+i*(CAR_L+CAR_GAP),c=t.g.children[i];cx=railBack(cx,dir,back-done);done=back;
    trackAt(cx,dir,_tp);trackAt(cx+dir*2,dir,_tq);const turn=wrapA(_tq[2]-_tp[2])/2*lean*10;  // (heading change per metre)
    const y=railY(cx),pitch=Math.atan(dir*(railY(cx+1)-railY(cx-1))/2);
    c.position.set(_tp[0],y+0.37,_tp[1]);const last=i===TRAIN_CARS-1;c.rotation.y=_tp[2]+(last?Math.PI:0);c.rotation.z=clamp(last?-turn:turn,-0.07,0.07);c.rotation.x=last?-pitch:pitch;}
  trackAt(railBack(cx,dir,CAR_L/2),dir,_tp);t.ends[2]=_tp[0];t.ends[3]=_tp[1];}
// two trains each way, spread out along the line around you
function initTrains(F){for(const [dir,off] of [[1,-120],[1,-620],[-1,180],[-1,700]]){const t=makeTrain();placeTrain(t,F.x+off,dir);trains.push(t);}}
// where a train stops at the station in block cx: its middle level with the platforms' middle
const stopX=(cx,dir)=>stationX(cx)+dir*TRAIN_LEN/2;
const TRAIN_ACC=0.8,TRAIN_BRAKE=0.9,TRAIN_DWELL=15;
function updateTrains(dt,F){
  const near=Math.abs(F.z-RAIL_Z)<900;
  for(const t of trains){
    if(t.wait>0){t.wait-=dt;t.v=0;if(t.wait<=0)t.done=t.at;}  // standing at a platform
    else{
      // the next station ahead it hasn't just stopped at: brake so it stops exactly there (v = sqrt(2 a d))
      let dd=1e9,sc=null;const c0=Math.floor(t.x/CH);
      for(let c=c0-STATION_EVERY-1;c<=c0+STATION_EVERY+1;c++)if(isStation(c)&&c!==t.done){const d=t.dir*(stopX(c,t.dir)-t.x);if(d>-0.5&&d<dd){dd=d;sc=c;}}
      const want=Math.min(TRAIN_V,Math.sqrt(2*TRAIN_BRAKE*Math.max(0,dd)));
      t.v=Math.min(t.v+TRAIN_ACC*dt,want);
      t.next=sc;
      if(dd<0.4&&t.v<0.8){t.x=stopX(sc,t.dir);t.v=0;t.wait=TRAIN_DWELL;t.at=sc;}}
    {const s=railSlope(t.x);t.x+=t.dir*t.v*dt/Math.sqrt(1+s*s);}  // (its speed is along the curve)
    // once it's far past you, send it round again: back the other side of you, out of sight, to come past again
    if(t.dir*(t.x-F.x)>700+TRAIN_LEN){t.x=F.x-t.dir*(500+R0()*350);t.v=TRAIN_V;t.wait=0;t.done=null;}
    placeTrain(t,t.x,t.dir);t.g.visible=near;}
  // arriving on a platform: say which station it is
  const p=player,jn=Math.abs(p.x-JUNCTION_X)<40;if(!p.car&&!p.inside&&p.y>(jn?1:8)&&Math.abs(p.z-RAIL_Z)<(jn?12:9)){const c=jn?JUNCTION_CX:Math.floor(p.x/CH);
    if(isStation(c)&&c!==_lastStation&&Math.abs(p.x-stationX(c))<PLAT_HALF){_lastStation=c;toast(stationName(c)+' station');}}
  else if(p.y<1)_lastStation=null;
}
let _lastStation=null;
// halos for the trains' head and tail lights at night (called from updateNightLights)
const _hv=new THREE.Vector3();
function trainHalos(halo,on){
  for(const t of trains){if(!t.g.visible)continue;const f=t.g.children[0],b=t.g.children[TRAIN_CARS-1];f.updateWorldMatrix(true,false);b.updateWorldMatrix(true,false);
    for(const s of [-1,1]){_hv.set(s*0.95,1.15,-CAR_L/2-0.05);f.localToWorld(_hv);halo(_hv.x,_hv.y,_hv.z,1.8,0.95*on,0.9*on,0.75*on);
      _hv.set(s*0.4,1.15,-CAR_L/2-0.05);b.localToWorld(_hv);halo(_hv.x,_hv.y,_hv.z,0.9,0.8*on,0.06*on,0.04*on);}}
}
// the rumble of trains going past: low filtered noise, louder the closer the nearest train is (muffled indoors)
let trainSnd=null;
function updateTrainSound(){
  if(!actx)return;
  if(!trainSnd){const s=actx.createBufferSource(),lp=actx.createBiquadFilter(),g=actx.createGain();
    s.buffer=noiseBuf;s.loop=true;s.playbackRate.value=0.6;lp.type='lowpass';lp.frequency.value=260;lp.Q.value=0.7;g.gain.value=0;
    s.connect(lp);lp.connect(g);g.connect(master);s.start();trainSnd={g,lp};}
  const L=player.inside?null:camera.position;let loud=0;
  if(L)for(const t of trains)for(const c of t.g.children){  // the distance to the nearest point of any car
    const dx=L.x-c.position.x,dz=L.z-c.position.z,fx=-Math.sin(c.rotation.y),fz=-Math.cos(c.rotation.y),a=dx*fx+dz*fz,ca=clamp(a,-CAR_L/2,CAR_L/2);
    const d=Math.hypot(dx-fx*ca,(L.y-c.position.y)*0.7,dz-fz*ca);loud=Math.max(loud,1/(1+(d/22)**2));}
  if(ride)loud=Math.max(loud,0.12+0.3*ride.t.v/TRAIN_V);  // riding: a steady rumble that rises with speed
  const t=actx.currentTime;trainSnd.g.gain.setTargetAtTime(playing()?loud*0.55:0,t,0.15);
  trainSnd.lp.frequency.setTargetAtTime(220+loud*320,t,0.2);
}

/* ---- riding the train ---- */
// Board a train standing at your platform (E near its doors); you take a window seat in its second car, facing the
// sea. That car swaps to a version with an inside you can see (open windows with faint glass, rows of seats, poles,
// ceiling lights, a few passengers). You look around from your seat with the mouse, or press V to watch the train
// from outside. E while it's stopped at a station gets you off onto that platform. The ride is the real train
// in the real city: you're carried along with it, and the city streams around you as it goes.
const RIDE_CAR=1,SEAT_ROWS=[-5.6,-4.7,-1.8,-0.9,0,0.9,1.8,4.7,5.6],RIDE_SEAT_Z=-0.9;  // (your seat: level with a window)
function trainInsideGeo(){
  const B=new GB(),L=new GB(),Gl=new GB(),CREAM=0xf1ece2,DARK=0x2b2d33,ORANGE=0xff7a45,hl=CAR_L/2,W=1.41;
  B.box(0,0.25,-hl+2.6,2.2,0.65,2.4,DARK);B.box(0,0.25,hl-2.6,2.2,0.65,2.4,DARK);B.box(0,0.6,0,2.6,0.4,CAR_L-0.8,0x3e3a36);
  B.box(0,1,0,2.82,0.1,CAR_L-0.3,0x5a5f68);B.box(0,1.101,0,1,0.005,CAR_L-0.6,0x6b4a2f);  // floor, and a strip of carpet up the aisle
  const wins=[];for(let zz=-hl+2.2;zz<hl-1.5;zz+=2.1)if(Math.abs(Math.abs(zz)-3.2)>1)wins.push(zz);
  for(const s of [-1,1]){
    B.box(s*W,1,0,0.08,0.62,CAR_L-0.2,CREAM);B.box(s*W,2.58,0,0.08,1.32,CAR_L-0.2,CREAM);  // the wall below and above the windows
    let a=-hl+0.1;for(const w of wins.concat([hl-0.1+0.75])){const b=w-0.75;if(b-a>0.01)B.box(s*W,1.62,(a+b)/2,0.08,0.96,b-a,CREAM);a=w+0.75;}  // pillars between them
    for(const w of wins)Gl.box(s*W,1.62,w,0.03,0.96,1.5,0xbfe3ff);
    B.box(s*(W+0.05),1.45,0,0.03,0.32,CAR_L-0.4,ORANGE);for(const d of [-3.2,3.2])B.box(s*(W+0.05),1.05,d,0.03,2.35,1.3,0xd9d2c4);}
  B.box(0,3.9,0,2.9,0.12,CAR_L-0.2,0xc8c2b6);B.box(0,4.02,0,2.5,0.2,CAR_L-1.2,0xc8c2b6);downQuad(B,-W,-hl+0.1,W,hl-0.1,3.86,0xe8e4dc);
  for(const e of [-1,1]){B.box(0,1,e*(hl-0.1),2.9,2.9,0.12,CREAM);B.box(0,1.1,e*(hl-0.17),0.9,2.1,0.03,0x9aa1aa);B.box(0,1.2,e*(hl+0.05),1.4,2.4,0.3,DARK);}
  // seats in pairs either side of the aisle, all facing forward (-z), and grab poles by the doors
  for(const z of SEAT_ROWS)for(const s of [-1,1]){B.box(s*0.92,1.1,z,0.95,0.42,0.5,0x2f5bb8);B.box(s*0.92,1.52,z+0.22,0.95,0.6,0.1,0x3f6fd9);B.box(s*0.92,2.08,z+0.22,0.95,0.12,0.12,0x2f5bb8);}
  for(const d of [-3.2,3.2])for(const s of [-1,1])B.box(s*0.4,1.1,d,0.05,2.76,0.05,0xb8bdc4);
  L.box(0,3.78,0,0.35,0.06,CAR_L-1.6,0xffffff);
  return [B.build(),L.build(),Gl.build()];
}
let RIDE_GEO=null;  // (built the first time you board)
const glassMat=new THREE.MeshBasicMaterial({color:0xbfe3ff,transparent:true,opacity:0.12,depthWrite:false});
// a person sitting in a seat (car coordinates), legs forward, facing -z
function seatedPerson(x,z,r){const p=makePerson(pick(SHIRTS,r),pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));scene.remove(p.g);
  p.g.position.set(x,1.52-0.82,z+0.02);p.legL.rotation.x=p.legR.rotation.x=1.45;p.armL.rotation.x=p.armR.rotation.x=0.35;return p.g;}
let ride=null;  // {t, car, seat:[x,z], glass, people:[], view:'in'|'out'}
const _rv=new THREE.Vector3(),_rt=new THREE.Vector3();
// a train standing at a platform you're on, with you close to its side: the one you'd board
function boardableTrain(){
  const p=player;if(p.car||p.inside||p.deck||ride||p.y<1)return null;
  for(const t of trains){if(t.wait<=0)continue;const a=Math.min(t.x,t.x-t.dir*TRAIN_LEN),b=Math.max(t.x,t.x-t.dir*TRAIN_LEN);
    if(p.x>a&&p.x<b&&Math.abs(p.z-(RAIL_Z+t.dir*TRACK))<3.2)return t;}
  return null;
}
function boardTrain(t){
  fadeSwap(()=>{
    RIDE_GEO=RIDE_GEO||trainInsideGeo();const car=t.g.children[RIDE_CAR],[body,glow]=car.children,r=rng((Date.now()&0xffff)+7);
    body.geometry=RIDE_GEO[0];glow.geometry=RIDE_GEO[1];const glass=new THREE.Mesh(RIDE_GEO[2],glassMat);glass.renderOrder=3;car.add(glass);
    // a few other passengers, never in your seat
    const sx=t.dir>0?0.92:-0.92,people=[];
    for(const z of SEAT_ROWS)for(const s of [-1,1]){if(z===RIDE_SEAT_Z&&s*0.92===sx)continue;if(r()<0.28){const g=seatedPerson(s*0.92,z,r);car.add(g);people.push(g);}}
    ride={t,car,seat:[sx,RIDE_SEAT_Z],glass,people,view:'in'};player.train=ride;
    // your seat is on the sea side (south) whichever way the train goes, so start looking out of that window
    player.man.g.visible=false;cam.yaw=Math.PI;cam.pitch=0.05;carThud(0.06);toast('All aboard! V: view from outside · E at a station: get off');});
}
function leaveTrain(){
  fadeSwap(()=>{
    const {t,car,glass,people}=ride,[body,glow]=car.children;
    body.geometry=TRAIN_GEO.car[0];glow.geometry=TRAIN_GEO.car[1];car.remove(glass);for(const g of people){car.remove(g);g.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
    car.getWorldPosition(_rv);const p=player;p.x=_rv.x;p.z=RAIL_Z+t.dir*4.6;p.y=t.at===JUNCTION_CX?GPLAT_Y:PLAT_Y;p.vy=0;p.h=t.dir>0?Math.PI:0;
    p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.25;
    ride=null;player.train=null;carThud(0.06);});
}
// each frame while riding: you move with your seat (so the city streams around you)
function rideStep(){
  const {car,seat}=ride;car.updateWorldMatrix(true,false);_rv.set(seat[0],1.55,seat[1]);car.localToWorld(_rv);
  player.x=_rv.x;player.z=_rv.z;player.y=_rv.y;player.man.g.position.copy(_rv);
}
// the camera while riding: at your eyes in the seat, looking where the mouse points; or (V) outside, circling the train
function rideCamera(dt){
  const {t,car,seat}=ride;
  if(ride.view==='in'){car.updateWorldMatrix(true,false);_rv.set(seat[0]*0.95,2.32,seat[1]);car.localToWorld(_rv);camera.position.copy(_rv);
    const p=clamp(cam.pitch,-1.1,1.1);_rt.set(_rv.x-Math.sin(cam.yaw)*Math.cos(p),_rv.y-Math.sin(p),_rv.z-Math.cos(cam.yaw)*Math.cos(p));camera.lookAt(_rt);}
  else{const a=t.g.children[1].position,b=t.g.children[2].position,p=Math.max(0.05,cam.pitch),d=30;_rt.set((a.x+b.x)/2,(a.y+b.y)/2+2.5,(a.z+b.z)/2);
    _rv.set(_rt.x+Math.sin(cam.yaw)*Math.cos(p)*d,_rt.y+Math.sin(p)*d,_rt.z+Math.cos(cam.yaw)*Math.cos(p)*d);
    camera.position.lerp(_rv,1-Math.exp(-dt*8));camera.lookAt(_rt);}
  if(Math.abs(camera.fov-62)>0.05){camera.fov=lerp(camera.fov,62,0.1);camera.updateProjectionMatrix();}
}
function toggleRideView(){if(!ride)return;ride.view=ride.view==='in'?'out':'in';if(ride.view==='out'){cam.yaw+=Math.PI*0.5;cam.pitch=0.3;}else cam.pitch=0.05;}
// the carriage's ceiling lights light its inside at night (two night-light slots, like an interior's)
function rideLights(U,n,on){if(!ride||on<=0)return n;
  for(const z of [-3.5,3.5]){ride.car.updateWorldMatrix(true,false);_rv.set(0,3.7,z);ride.car.localToWorld(_rv);
    U.nlP.value[n].set(_rv.x,_rv.y,_rv.z,4.5);U.nlD.value[n].set(0,-1,0,0);U.nlC.value[n].set(0.5,0.45,0.36).multiplyScalar(on);n++;}
  return n;}

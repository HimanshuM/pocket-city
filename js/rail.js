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
// The lines end before the island's coasts, at a terminus station in the last block (EW_W_CX, EW_E_CX; the north-south
// line's NS_N_ROW). Its track stops at buffers 6 m before the block edge (EW_W_X, EW_E_X, NS_N_Z), and a crossover in
// the next block lets a train that has turned back cross to the other track (TERMINI).
const EW_W_CX=-91,EW_E_CX=98,EW_W_X=(EW_W_CX+0.5)*CH-33.5,EW_E_X=(EW_E_CX+0.5)*CH+33.5;
const ewOn=cx=>cx>=EW_W_CX&&cx<=EW_E_CX;  // is the main line in this column?
const isStation=cx=>ewOn(cx)&&((cx%STATION_EVERY)+STATION_EVERY)%STATION_EVERY===0;
const stationX=cx=>cx===JUNCTION_CX?JUNCTION_X:(cx+0.5)*CH;  // the middle of its platforms (Harbour Junction's are in the yard)
const stationName=cx=>{if(cx===JUNCTION_CX)return 'Harbour Junction';if(cx===EW_W_CX)return 'Westcliff';if(cx===EW_E_CX)return 'East Point';const n=STATION_NAMES.length,i=Math.round(cx/STATION_EVERY);return STATION_NAMES[((i%n)+n)%n];};

// the bends: between station n*S and the next one the line may swing D metres north (-) or south (+) and back, as
// one smooth wave over the 6 blocks in between (a curve radius of about 150 m at its tightest). Never across a
// landmark or a parkway. Just east of Pocket Central it bends north, just west of it, south to the sea.
const BEND_L=(STATION_EVERY-1)*CH,_bends=new Map();
function bendOf(n){
  if(_bends.has(n))return _bends.get(n);
  let D=n===0?-CH:n===-1?CH:0;
  if(n*STATION_EVERY<=EW_W_CX||(n+1)*STATION_EVERY>=EW_E_CX)D=0;  // (straight into the termini, for their crossovers)
  else if(n!==0&&n!==-1){const v=rng(hash2(n*7+3,5151))();D=v<0.4?-CH:v<0.7?CH:0;}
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
function railBlock(k,station,cx){
  const {P}=k,z=-HALF,CON=0xa8a49a,end=cx===EW_E_CX?1:cx===EW_W_CX?-1:0,a=end<0?-34:-HALF,b=end>0?34:HALF,m=(a+b)/2,w=b-a;  // (a terminus: the deck stops short of the junction)
  P.box(m,7.4,z,w,0.8,8.2,CON);downQuad(P,a,z-4.1,b,z+4.1,7.4,0x8a867d);  // the deck (and its underside)
  for(const s of [-1,1]){
    for(const [x,l] of station?[[-36,8],[36,8]].filter(([x])=>x*end<=0):[[0,CH]]){P.box(x,DECK_TOP,z+s*3.95,l,0.9,0.2,0xb8b2a6);P.box(x,DECK_TOP+0.9,z+s*3.95,l,0.08,0.3,0x8a867d);}  // walls along the edges
    const tz=z+s*TRACK;P.box(m,DECK_TOP,tz,w,0.15,3,0x6b655c);  // ballast
    for(let x=-HALF+0.8;x<HALF;x+=1.6)if(x>a&&x<b)P.box(x,DECK_TOP+0.15,tz,0.26,0.08,2.4,0x5a4a3a);  // sleepers
    for(const g of [-0.72,0.72])P.box(m,DECK_TOP+0.23,tz+g,w,0.14,0.08,0x9aa1aa);}  // rails
  if(end)railEnd(k,end*33.6,z,end,1);
  for(const T of TERMINI)if(T.ew&&T.xo[0]===cx)drawTrack(P,T.xo[1].map(([x,zz])=>[x-k.ox,zz-k.oz,DECK_TOP+0.01]));  // a crossover
  // pillars on the centre line, mid-block (the junctions at the block corners stay clear), with a crosshead on top
  for(const x of [-24,-8,8,24]){const v=riverAt(k.ox+x,k.oz+z),y0=v&&v.e<0.5?RIVER_BED:0;P.box(x,y0,z,1.2,6.6-y0,1.2,CON);P.box(x,6.6,z,1.6,0.8,station?15.4:7.4,CON);solid(k,x,z,0.6,0.6,7.4);}  // (a pillar in a river reaches down to its bed: js/river.js)
}

// the end of a line: buffer stops on both tracks (red lamps facing back up the line) and the deck's end wall, at
// local (x, z); s: the way the line ends (+1 toward +x, or +z when alongZ is 0)
function railEnd(k,x,z,s,alongX){const {P,G}=k,at=(a,b)=>alongX?[x+a*s,z+b]:[x+b,z+a*s];
  {const [ex,ez]=at(0.6,0);P.box(ex,7.4,ez,alongX?0.6:8.2,2.4,alongX?8.2:0.6,0xb8b2a6);}
  for(const t of [-TRACK,TRACK]){const [bx,bz]=at(-0.4,t),[lx,lz]=at(-0.95,t);
    P.box(bx,DECK_TOP+0.15,bz,alongX?1:2.4,0.9,alongX?2.4:1,0x6b4a2f);P.box(lx,DECK_TOP+0.55,lz,alongX?0.15:1.9,0.35,alongX?1.9:0.15,0xd8362f);
    G.box(lx-(alongX?s*0.06:0),DECK_TOP+1.1,lz-(alongX?0:s*0.06),alongX?0.1:0.3,0.3,alongX?0.3:0.1,0xff2a1a);}}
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
  const f0=typeof o0==='function'?o0:()=>o0,f1=typeof o1==='function'?o1:()=>o1,at=(i,o)=>[C[i][0]+N[i][0]*o,C[i][1]+N[i][1]*o];  // (an offset may be a function of the point: a strip that widens)
  for(let i=0;i<C.length-1;i++){if(own&&!own(i))continue;
    const a0=at(i,f0(i)),a1=at(i,f1(i)),b0=at(i+1,f0(i+1)),b1=at(i+1,f1(i+1)),ya=C[i][2],yb=C[i+1][2],n=N[i],la=lo(ya),lb=lo(yb),ha=hi(ya),hb=hi(yb);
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
/* ---- the north-south line ---- */
// A second line runs north-south above the street at x = NS_X, from far in the north down to the railway yard: it
// ramps down to the ground from z 30 to 180 (nsY) and ends there (js/yard.js: terminus bays and a curve onto the main
// line). Blocks in column NS_CX (whose west street it runs over) draw it (nsBlock). Its trains keep right too:
// southbound on the west track (NS_X - TRACK), northbound on the east one. Stations every STATION_EVERY blocks
// (nsStationRow), built like the main line's but turned to face the street (stationBlock with swap).
const NS_X=720,NS_CX=9,NS_RAMP=[30,180],NS_GROUND=0.23;
const NS_NAMES=['Market Street','Canal Row','North Park','Hilltop','Quarry Lane','Elm Cross','Mill Pond','Cathedral'];
const NS_N_ROW=-144,NS_N_Z=NS_N_ROW*CH+6;  // its north end: a terminus in row NS_N_ROW, buffers at z NS_N_Z
const nsStationRow=cz=>cz<=-4&&cz>=NS_N_ROW&&(((-4-cz)%STATION_EVERY)===0)&&(cz===NS_N_ROW||!!cityAt(NS_CX,cz));  // (only in a city or town, and the terminus)
const nsStationZ=cz=>(cz+0.5)*CH;
const NS_SPECIAL={[-46]:'Ashby',[-67]:'Fernley',[-88]:'Kingsford Park',[-95]:'Kingsford Central',[-102]:'Castle Hill',[-109]:'Kingsford North'};  // (Kingsford's stations)
const nsStationName=cz=>cz===AIR_ROW?'Airport':cz===NS_N_ROW?'North Cape':NS_SPECIAL[cz]||NS_NAMES[Math.round((-4-cz)/STATION_EVERY)%NS_NAMES.length];
function nsY(z){const [a,b]=NS_RAMP;return z<=a?DECK_TOP:z>=b?NS_GROUND:DECK_TOP-(DECK_TOP-NS_GROUND)*easeRamp((z-a)/(b-a));}
// pillars on the street's centre line, clear of the junctions
const nsPillarOk=(wx,wz)=>{const mz=((wz%CH)+CH)%CH,v=riverAt(wx,wz);return Math.min(mz,CH-mz)>10&&hwEdge(wx,wz)>2&&(!v||v.e>1.5);};  // (clear of junctions, highways and rivers)
// the line from z0 to z1 (world) drawn into block k: viaduct (or ramp) and both tracks; own: optional segment filter
function nsLine(k,z0,z1,own){
  const C=[];for(let z=z0;z<=z1+0.01;z+=2)C.push([NS_X-k.ox,z-k.oz,nsY(z)]);
  drawViaduct(k,C,own,nsPillarOk);const N=lineNormals(C);for(const s of [-1,1])drawTrack(k.P,offsetLine(C,N,s*TRACK),own);
}
function nsBlock(k,cz){const end=cz===NS_N_ROW;nsLine(k,k.oz-(end?34:HALF),k.oz+HALF);if(end)railEnd(k,NS_X-k.ox,-33.6,-1,0);
  for(const T of TERMINI)if(!T.ew&&T.xo[0]===cz)drawTrack(k.P,T.xo[1].map(([x,z])=>[x-k.ox,z-k.oz,DECK_TOP+0.01]));}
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
function stationBlock(k,cx,swap=false){
  // the station is designed facing a street along x at local z = -40; with swap, x and z trade places, so the same
  // station faces a street along z at local x = -40 (the north-south line's stations)
  const S=swap?{P:(x,y,z,sx,sy,sz,c,w)=>k.P.box(z,y,x,sz,sy,sx,c,w),B:(x,y,z,sx,sy,sz,c,w)=>k.B.box(z,y,x,sz,sy,sx,c,w),G:(x,y,z,sx,sy,sz,c,w)=>k.G.box(z,y,x,sz,sy,sx,c,w),
      dq:(x0,z0,x1,z1,y,c)=>k.P.quad([[z0,y,x0],[z1,y,x0],[z1,y,x1],[z0,y,x1]],[0,-1,0],c),  // (turning the station round mirrors it, so the corners go the other way round)
      raised:(x,z,hx,hz,y)=>raised(k,z,x,hz,hx,y),
      solidUp:(x,z,hx,hz,t,b)=>solidUp(k,z,x,hz,hx,t,b),solid:(x,z,hx,hz,h)=>solid(k,z,x,hz,hx,h),stairs:(ax,...a)=>stairsOut(k,ax==='x'?'z':'x',...a),
      sign:(x,z,ox,oz,w,y,c)=>shopSign(k,z,x,oz,ox,w,y,c),bollard:(x,z)=>bollard(k,z,x),door:(x,z,w,d,f)=>towerDoor(k,z,x,d,w,f),tree:(x,z,sc)=>tree(k,z,x,sc),
      bench:(x,z,ax)=>bench(k,z,x,!ax),hl:(x,y,z,r,st)=>k.hlamps.push(k.ox+z,y,k.oz+x,r,st)}
    :{P:(...a)=>k.P.box(...a),B:(...a)=>k.B.box(...a),G:(...a)=>k.G.box(...a),dq:(...a)=>downQuad(k.P,...a),raised:(...a)=>raised(k,...a),solidUp:(...a)=>solidUp(k,...a),
      solid:(...a)=>solid(k,...a),stairs:(...a)=>stairsOut(k,...a),sign:(...a)=>shopSign(k,...a),bollard:(...a)=>bollard(k,...a),door:(...a)=>towerDoor(k,...a),
      tree:(...a)=>tree(k,...a),bench:(...a)=>bench(k,...a),hl:(x,y,z,r,st)=>k.hlamps.push(k.ox+x,y,k.oz+z,r,st)};
  const Z=-HALF,PY=PLAT_Y,BY=BRIDGE_Y,CON=0xa8a49a,STONE=0xcfc9bf,STEP=0xbfb6a8,DARK=0x3e444c,BLUE=0x3f6fd9,BRICK=0xa8624a;
  k.type='station';
  // a railing (with posts) on the floor at y from (x0,z0) to (x1,z1); it stops you
  const railing=(x0,z0,x1,z1,y)=>{const x=(x0+x1)/2,z=(z0+z1)/2,sx=Math.max(0.08,Math.abs(x1-x0)),sz=Math.max(0.08,Math.abs(z1-z0)),n=Math.max(1,Math.round(Math.max(sx,sz)/2));
    S.P(x,y+1,z,sx+0.04,0.08,sz+0.04,0x6b6f7a);S.P(x,y+0.15,z,sx,0.6,sz,0x9fc3d8);
    for(let i=0;i<=n;i++)S.P(x0+(x1-x0)*i/n,y,z0+(z1-z0)*i/n,0.08,1,0.08,0x6b6f7a);S.solidUp(x,z,sx/2,sz/2,y+1.2,y);};
  // the platforms: south (eastbound trains) and north (westbound); the edge toward the tracks has a yellow line and
  // an invisible barrier, so you can't step onto the tracks
  for(const [z0,z1,edge] of [[Z+3.4,Z+7.4,Z+3.4],[Z-7.4,Z-3.4,Z-3.4]]){const zm=(z0+z1)/2,out=edge===z0?z1:z0,io=Math.sign(out-zm);
    S.P(0,8.6,zm,PLAT_HALF*2,0.7,z1-z0,STONE);S.dq(-PLAT_HALF,z0,PLAT_HALF,z1,8.6,0x8a867d);S.raised(0,zm,PLAT_HALF,(z1-z0)/2,PY);
    S.P(0,PY,edge+io*0.25,PLAT_HALF*2,0.012,0.3,0xf2c443);S.solidUp(0,edge+io*0.05,PLAT_HALF,0.05,PY+1.6,PY);
    for(const s of [-1,1])railing(s*PLAT_HALF,z0,s*PLAT_HALF,z1,PY);
    // the canopy (stopping short of the footbridge stairs), its lights, benches, a departures board and name signs
    const zp=zm+io*1.3;for(const x of [-28,-16,-4,8]){S.P(x,PY,zp,0.25,3,0.25,DARK);S.solidUp(x,zp,0.15,0.15,PY+3,PY);}
    S.P(-7.5,PY+3,zm,47,0.25,4.8,DARK);S.dq(-31,zm-2.4,16,zm+2.4,PY+3,0x5a6068);
    for(let x=-26;x<=12;x+=7.6){S.G(x,PY+2.9,zm,3,0.1,0.35,0xffffff);S.hl(x,PY+2.8,zm,8,0.4);}
    for(const x of [-22,-10,4]){S.P(x,PY,zm+io*1.4,2,0.45,0.55,0x8a5a3a);S.solidUp(x,zm+io*1.4,1,0.28,PY+0.9,PY);}
    S.P(-12,PY+2.2,zm,3.2,0.75,0.12,0x24272d);S.G(-12,PY+2.27,zm,2.9,0.6,0.15,0xffb347);
    for(const x of [0,-24]){S.P(x,PY+2.05,zm,3.4,0.8,0.1,BLUE);S.G(x,PY+2.15,zm,3,0.6,0.14,0xfff6ea);}}
  // the south platform's outer railing leaves a gap for the walkway to the hall; the north one is closed
  railing(-PLAT_HALF,Z+7.35,-2,Z+7.35,PY);railing(2,Z+7.35,PLAT_HALF,Z+7.35,PY);railing(-PLAT_HALF,Z-7.35,PLAT_HALF,Z-7.35,PY);
  // the footbridge: stairs up from each platform (along x) to a covered bridge over the tracks
  S.stairs('x',Z+5.5,Z+7.25,18,27,PY,BY,STEP);S.stairs('x',Z-7.25,Z-5.5,18,27,PY,BY,STEP);
  S.P(28.5,BY-0.4,Z,3,0.4,14.6,CON);S.dq(27,Z-7.3,30,Z+7.3,BY-0.4,0x8a867d);S.raised(28.5,Z,1.5,7.3,BY);
  railing(30,Z-7.3,30,Z+7.3,BY);railing(27,Z-5.5,27,Z+5.5,BY);railing(27,Z+7.3,30,Z+7.3,BY);railing(27,Z-7.3,30,Z-7.3,BY);
  S.P(28.5,BY+2.7,Z,3.6,0.2,15,DARK);S.dq(26.7,Z-7.5,30.3,Z+7.5,BY+2.7,0x5a6068);for(const [x,z] of [[27.1,Z-7.2],[29.9,Z-7.2],[27.1,Z+7.2],[29.9,Z+7.2]])S.P(x,BY,z,0.15,2.7,0.15,DARK);
  for(let z=-5;z<=5;z+=5){S.G(28.5,BY+2.6,Z+z,0.4,0.08,1.6,0xffffff);S.hl(28.5,BY+2.5,Z+z,8,0.4);}
  // the walkway from the south platform into the hall's upper floor
  S.P(0,8.6,-30.8,4,0.7,3.6,STONE);S.dq(-2,-32.6,2,-29,8.6,0x8a867d);S.raised(0,-30.8,2,1.8,PY);
  railing(-2,-32.6,-2,-30.2,PY);railing(2,-32.6,2,-30.2,PY);S.P(0,PY+3,-31,4.6,0.2,4.2,DARK);S.dq(-2.3,-33.1,2.3,-28.9,PY+3,0x5a6068);
  // the station hall: brick walls, a roof, two big entrances from the street and an opening up top for the walkway
  S.P(0,0.2,-19,23.6,0.04,21.6,0xd8d2c4);
  for(const [a,b,y0,y1] of [[-12,-10,0.2,12.5],[-10,-4,4.4,12.5],[-4,-2,0.2,12.5],[-2,2,0.2,8.6],[-2,2,12.1,12.5],[2,4,0.2,12.5],[4,10,4.4,12.5],[10,12,0.2,12.5]]){
    S.B((a+b)/2,y0,-30,b-a,y1-y0,0.4,BRICK,'brick');if(y0<1)S.solid((a+b)/2,-30,(b-a)/2,0.2,y1);}
  for(const s of [-1,1]){S.B(s*12,0.2,-19,0.4,12.3,22,BRICK,'brick');S.solid(s*12,-19,0.2,11,12.5);}
  S.B(0,0.2,-8,24.4,12.3,0.4,BRICK,'brick');S.solid(0,-8,12.2,0.2,12.5);
  S.P(0,12.5,-19,25,0.5,22.8,0x5a6068);S.dq(-12,-30,12,-8,12.5,0xe8e4dc);S.P(0,13,-19,10,1.2,16,0x9fc3d8);  // (a glass lantern on the roof)
  for(const s of [-1,1])S.sign(s*7,-30.2,0,-1,5,5.4,BLUE);
  for(const s of [-1,1])for(let x=4.5;x<=9.6;x+=1.5)S.bollard(s*x,-31);  // people walk in, cars don't
  // the grand staircase up to the walkway, a ticket office, ticket machines, boards, benches and lights
  S.stairs('z',-2,2,-15,-29,0.2,PY,STEP);
  S.P(-8,0.2,-10,6,3,3.2,DARK);S.G(-8,1.4,-11.62,4.6,1,0.04,0xe8d9b8);S.solid(-8,-10,3,1.6,3.2);
  for(const x of [5,6.5,8]){S.P(x,0.2,-8.6,1,1.8,0.6,0x2f8f83);S.G(x,1.2,-8.92,0.6,0.5,0.03,0xa9d8ff);S.solid(x,-8.6,0.5,0.3,2);}
  S.P(11.75,3.4,-19,0.1,1.6,6,0x24272d);S.G(11.68,3.5,-19,0.06,1.3,5.6,0xffb347);S.P(-11.75,2.4,-20,0.1,3,5,BLUE);
  for(const [x,z] of [[-8,-17],[-8,-23],[8,-17],[8,-23]]){S.P(x,0.2,z,2.4,0.45,0.6,0x8a5a3a);S.solid(x,z,1.2,0.3,0.65);}
  for(const x of [-7,7])for(const z of [-12,-19,-26]){S.G(x,12.3,z,2,0.1,0.6,0xffffff);S.hl(x,6.5,z,14,0.7);}
  // shops either side of the hall, and a plaza with trees, a fountain and benches behind
  for(const s of [-1,1]){const col=pick(BRICK_COLS,k.r);S.B(s*22,0.2,-22,14,7,14,col,'brick');S.P(s*22,7.2,-22,14.3,0.45,14.3,shade(col,0.82));
    S.solid(s*22,-22,7,7,7.65);S.door(s*22,-22,14,14,2);}
  S.P(0,0.2,13,62,0.04,38,STONE);S.P(0,0.2,13,6,0.5,6,0xcfc7b8);S.P(0,0.7,13,5,0.05,5,0x4fb0d9);S.solid(0,13,3,3,0.7);
  for(const x of [-24,-12,12,24])for(const z of [0,14,27])S.tree(x,z,0.9);
  for(const x of [-6,6])for(const z of [6,20])S.bench(x,z,true);
}
// is (x,z) on the street under the viaduct? (traffic doesn't overtake there: the pillars are on the centre line)
const underRail=(x,z)=>Math.abs(z-railZ(x))<7||Math.abs(x-NS_X)<7&&z<NS_RAMP[1];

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
// a train of n cars (cab cars at both ends); its state: where it is on its route, speed, stops
function makeTrain(n){
  const g=new THREE.Group();
  for(let i=0;i<n;i++){const cab=i===0||i===n-1,[bg,lg]=cab?TRAIN_GEO.cab:TRAIN_GEO.car,c=new THREE.Group();
    const body=new THREE.Mesh(bg,propMat);body.castShadow=true;c.add(body,new THREE.Mesh(lg,glowMat));
    c.rotation.order='YXZ';g.add(c);}  // (turn, then lean into the bends)
  scene.add(g);
  return {g,n,len:n*(CAR_L+CAR_GAP)-CAR_GAP,route:null,si:0,p:0,v:TRAIN_V,wait:0,at:null,atName:'',nextName:'',done:null,rev:false,svc:null,sleep:false,ends:[0,0,0,0],bb:[0,0,0,0]};
}
const TRAIN_LEN=TRAIN_CARS*(CAR_L+CAR_GAP)-CAR_GAP;  // a main-line train; north-south trains are a car shorter

/* ---- routes ---- */
// A train follows a route: pieces of track joined end to end. On each piece a number p grows in the direction of
// travel, from a to b: 'ew' is the main line (p = dir*x), 'ns' the north-south line (p = dir*z), and 'poly' a fixed
// line of world points [x, z, y] such as a curve in the yard (p = metres along it).
const pcEW=dir=>({k:'ew',dir}),pcNS=dir=>({k:'ns',dir});
function pcPoly(pts){const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));return {k:'poly',pts,cum,L:cum[cum.length-1]};}
// a point on a piece: o = [x, z, heading, height of the bed]
function pieceAt(pc,p,o){
  if(pc.k==='ew'){const x=p*pc.dir;trackAt(x,pc.dir,o);o[3]=railY(x);}
  else if(pc.k==='ns'){const z=p*pc.dir;o[0]=NS_X-pc.dir*TRACK;o[1]=z;o[2]=pc.dir>0?Math.PI:0;o[3]=nsY(z);}
  else{const {pts,cum}=pc;let i=1;while(i<pts.length-1&&cum[i]<p)i++;const a=pts[i-1],b=pts[i],f=clamp((p-cum[i-1])/((cum[i]-cum[i-1])||1),0,1);
    o[0]=a[0]+(b[0]-a[0])*f;o[1]=a[1]+(b[1]-a[1])*f;o[2]=Math.atan2(-(b[0]-a[0]),-(b[1]-a[1]));o[3]=a[2]+(b[2]-a[2])*f;}
  return o;}
// metres of track per unit of p (the main line's bends make it a little more than 1)
const pieceF=(pc,p)=>{if(pc.k!=='ew')return 1;const s=railSlope(p*pc.dir);return Math.sqrt(1+s*s);};
// move a cursor {si, p} m metres along a route (backwards if m < 0), in steps of up to 2 m; it stops at the route's ends
function routeMove(R,c,m){
  while(Math.abs(m)>1e-6){const st=Math.max(-2,Math.min(2,m)),s=R.segs[c.si],f=pieceF(s.pc,c.p);m-=st;
    let np=c.p+st/f;
    if(np>s.b){if(c.si===R.segs.length-1){c.p=s.b;return c;}const over=(np-s.b)*f;c.si++;c.p=R.segs[c.si].a+over/pieceF(R.segs[c.si].pc,R.segs[c.si].a);}
    else if(np<s.a){if(c.si===0){c.p=s.a;return c;}const over=(s.a-np)*f;c.si--;c.p=R.segs[c.si].b-over/pieceF(R.segs[c.si].pc,R.segs[c.si].b);}
    else c.p=np;}
  return c;}
// the routes, made once: the main line each way; from the north round the curve onto the main line eastward (ne);
// from the east round the curve and away north (wn); into either bay at Harbour Junction (inW, inE: they end at
// the buffers) and out again northward (outW over the scissors crossover, outE straight)
let _routes=null;
function routes(){
  if(_routes)return _routes;const G=NS_GROUND,STOP=BAY_END-1;
  const arc=(cx,cz,r,a0,a1)=>{const n=Math.ceil(Math.abs(a1-a0)*r/2),o=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;o.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r,G]);}return o;};
  const poly=pts=>{const pc=pcPoly(pts);return {pc,a:0,b:pc.L};};
  return _routes={
    ewE:{segs:[{pc:pcEW(1),a:EW_W_X,b:EW_E_X}]},ewW:{segs:[{pc:pcEW(-1),a:-EW_E_X,b:-EW_W_X}]},
    ne:{segs:[{pc:pcNS(1),a:NS_N_Z,b:205},poly(arc(755,205,755-NS_W,Math.PI,Math.PI/2)),{pc:pcEW(1),a:755,b:EW_E_X}]},
    wn:{segs:[{pc:pcEW(-1),a:-EW_E_X,b:-755},poly(arc(755,205,755-NS_E,Math.PI/2,Math.PI)),{pc:pcNS(-1),a:-205,b:-NS_N_Z}]},
    inW:{segs:[{pc:pcNS(1),a:NS_N_Z,b:STOP}],end:'bay'},
    inE:{segs:[{pc:pcNS(1),a:NS_N_Z,b:184},poly([[NS_W,184,G],[NS_E,197,G],[NS_E,STOP,G]])],end:'bay'},
    outW:{segs:[poly([[NS_W,STOP,G],[NS_W,197,G],[NS_E,184,G]]),{pc:pcNS(-1),a:-184,b:-NS_N_Z}]},
    outE:{segs:[{pc:pcNS(-1),a:-STOP,b:-NS_N_Z}]}};
}

// The termini: where the line ends (the train's route stops at the buffers), the block holding the crossover and its
// track (world [x, z]), the zone only one train may be in at a time (arrivals wait outside it while a train stands
// at the platform or leaves), and the route a train that turns back there takes (out over the crossover).
const TERMINI=[
  {ew:true,dir:1,cx:EW_E_CX,zone:[EW_E_X-125,RAIL_Z-6,EW_E_X+6,RAIL_Z+6],xo:[EW_E_CX-1,[[EW_E_X-79,RAIL_Z+TRACK],[EW_E_X-119,RAIL_Z-TRACK]]]},
  {ew:true,dir:-1,cx:EW_W_CX,zone:[EW_W_X-6,RAIL_Z-6,EW_W_X+125,RAIL_Z+6],xo:[EW_W_CX+1,[[EW_W_X+79,RAIL_Z-TRACK],[EW_W_X+119,RAIL_Z+TRACK]]]},
  {ew:false,dir:-1,cx:NS_N_ROW,zone:[NS_X-6,NS_N_Z-6,NS_X+6,NS_N_Z+125],xo:[NS_N_ROW+1,[[NS_X+TRACK,NS_N_Z+79],[NS_X-TRACK,NS_N_Z+119]]]}];
// turning back at a terminus: the last car leads, back along the same track, over the crossover and away. From the
// east end a train goes west (or, if it came from the north, west and up the north-south line again); from the
// west end east; from the north end south, round onto the main line or into a bay at Harbour Junction
function turnBack(t,T){
  const R=routes(),fx=t.ends[2],fz=t.ends[3],[a,b]=T.xo[1],D=DECK_TOP,end=T.ew?[T.dir>0?EW_E_X:EW_W_X,a[1]]:[a[0],NS_N_Z];
  const out=pcPoly([[...end,D],[a[0],a[1],D],[b[0],b[1],D]]),kind=T.ew?(T.dir>0&&t.svc[0]==='ne'?'wn':'ew'):R0()<0.5?'ne':'nt';
  const tail=kind==='ew'?(T.dir>0?R.ewW:R.ewE):kind==='wn'?R.wn:kind==='ne'?R.ne:R0()<0.5?R.inW:R.inE;
  const segs=tail.segs.map(s=>({...s}));segs[0].a=T.ew?-T.dir*b[0]:b[1];
  t.route={segs:[{pc:out,a:0,b:out.L},...segs],end:tail.end};t.si=0;t.p=clamp(Math.hypot(fx-end[0],fz-end[1]),0,out.L);
  t.rev=!t.rev;t.v=0;t.svc=[kind,kind==='ew'?-T.dir:kind==='wn'?-1:1,t.n];}

/* ---- placing a train ---- */
// Each car goes on the track on its own (its middle on the track, facing along it), pitched on slopes and leaning a
// little into bends at speed. The cab at the back faces backwards; after a train reverses (rev) the other end leads.
// t.ends: the front and back (for the minimap); t.bb: a box round the whole train (a quick test for other trains).
const _tpc={si:0,p:0},_tpa=[0,0,0,0],_tpb=[0,0,0,0];
function placeTrain(t){
  const R=t.route;_tpc.si=t.si;_tpc.p=t.p;pieceAt(R.segs[_tpc.si].pc,_tpc.p,_tpa);t.ends[0]=_tpa[0];t.ends[1]=_tpa[1];
  const lean=0.6*Math.min(1,t.v/TRAIN_V);let done=0,x0=_tpa[0],x1=_tpa[0],z0=_tpa[1],z1=_tpa[1];
  for(let i=0;i<t.n;i++){const back=CAR_L/2+i*(CAR_L+CAR_GAP);routeMove(R,_tpc,-(back-done));done=back;
    const pc=R.segs[_tpc.si].pc;pieceAt(pc,_tpc.p,_tpa);pieceAt(pc,_tpc.p+1/pieceF(pc,_tpc.p),_tpb);  // (and a metre on: the slope and the turn)
    const turn=wrapA(_tpb[2]-_tpa[2])*lean*10,pitch=Math.atan(_tpb[3]-_tpa[3]);
    const j=t.rev?t.n-1-i:i,flip=t.rev?j!==t.n-1:j===t.n-1,c=t.g.children[j];
    c.position.set(_tpa[0],_tpa[3]+0.37,_tpa[1]);c.rotation.y=_tpa[2]+(flip?Math.PI:0);c.rotation.z=clamp(flip?-turn:turn,-0.07,0.07);c.rotation.x=flip?-pitch:pitch;
    x0=Math.min(x0,_tpa[0]);x1=Math.max(x1,_tpa[0]);z0=Math.min(z0,_tpa[1]);z1=Math.max(z1,_tpa[1]);}
  routeMove(R,_tpc,-CAR_L/2);pieceAt(R.segs[_tpc.si].pc,_tpc.p,_tpa);t.ends[2]=_tpa[0];t.ends[3]=_tpa[1];
  t.bb[0]=x0-9;t.bb[1]=z0-9;t.bb[2]=x1+9;t.bb[3]=z1+9;}
// the train's cars from front to back
const carsInOrder=t=>t.rev?t.g.children.slice().reverse():t.g.children;
// is (x,z) on the track a car of train o stands on (within 2 m of the line along its middle)?
function onTrain(o,x,z){if(o.sleep||x<o.bb[0]||x>o.bb[2]||z<o.bb[1]||z>o.bb[3])return false;
  for(const c of o.g.children){const dx=x-c.position.x,dz=z-c.position.z,fx=-Math.sin(c.rotation.y),fz=-Math.cos(c.rotation.y),a=clamp(dx*fx+dz*fz,-CAR_L/2,CAR_L/2);
    if(Math.hypot(dx-fx*a,dz-fz*a)<2)return true;}
  return false;}

/* ---- services: which trains run where ---- */
// Four main-line trains (two each way) and three on the north-south line: one that ends at Harbour Junction's bays
// and goes back north (nt), one from the north onto the main line eastward (ne), one from the east away north (wn).
// spawnTrain puts a train where it will come toward you; off: how far away (otherwise 500-850 m).
const SERVICES=[['ew',1,4,-120],['ew',1,4,-620],['ew',-1,4,180],['ew',-1,4,700],['nt',1,3,300],['ne',1,3,650],['wn',-1,3,350]];
function spawnTrain(t,F,off){
  const R=routes(),[kind,dir]=t.svc,far=off||500+R0()*350;
  if(kind==='ew'){let x=F.x-dir*far;if(x>520&&x<930)x-=dir*450;x=clamp(x,EW_W_X+150,EW_E_X-150);t.route=dir>0?R.ewE:R.ewW;t.p=dir*x;}  // (not in the yard, nor past the ends)
  else if(kind==='wn'){t.route=R.wn;t.p=-Math.min(Math.max(F.x,800)+far,EW_E_X-150);}
  else{t.route=kind==='ne'?R.ne:R0()<0.5?R.inW:R.inE;t.p=Math.max(Math.min(F.z,0)-far,NS_N_Z+150);}
  t.si=0;t.v=TRAIN_V;t.wait=0;t.at=null;t.done=null;t.rev=false;t.sleep=false;for(const Z of ZONES)if(Z.own===t)Z.own=null;
  placeTrain(t);
  // (near the end of a line several may be put in the same place: move it on until it's clear of the others)
  for(let i=0;i<8&&trains.some(o=>o!==t&&!o.sleep&&o.bb[0]<t.bb[2]&&o.bb[2]>t.bb[0]&&o.bb[1]<t.bb[3]&&o.bb[3]>t.bb[1]);i++){routeMove(t.route,t,t.len+60);placeTrain(t);}}
function initTrains(F){for(const svc of SERVICES){const t=makeTrain(svc[2]);t.svc=svc;spawnTrain(t,F,Math.abs(svc[3]));trains.push(t);}}

/* ---- running the trains ---- */
// Stops: main-line stations (Harbour Junction for the yard's column), north-south stations, and the buffers at the
// end of a bay. A train brakes so it stops exactly there (v = sqrt(2 a d)), waits TRAIN_DWELL seconds, and won't stop
// at the same one twice (t.done). At the bays it then reverses and heads back north.
const TRAIN_ACC=0.8,TRAIN_BRAKE=0.9,TRAIN_DWELL=15,YARD_V=11,TRAIN_FAST=36;  // (TRAIN_FAST: out in the country, between the cities)
function nextStop(t,maxM){
  const R=t.route;let acc=0;
  for(let si=t.si;si<R.segs.length;si++){const s=R.segs[si],p0=si===t.si?t.p:s.a,f=pieceF(s.pc,p0),pe=Math.min(s.b,p0+maxM/f+2);let best=null;
    if(s.pc.k!=='poly'){const dir=s.pc.dir,w0=Math.min(p0*dir,pe*dir),w1=Math.max(p0*dir,pe*dir);
      for(let c=Math.floor(w0/CH)-1;c<=Math.floor(w1/CH)+1;c++){
        const ok=s.pc.k==='ew'?isStation(c):nsStationRow(c),id=s.pc.k+c;if(!ok||id===t.done)continue;
        const sp=dir*((s.pc.k==='ew'?stationX(c):nsStationZ(c))+dir*t.len/2);
        if(sp>p0-0.5&&sp<=s.b&&(!best||sp<best.p))best={p:sp,id,name:s.pc.k==='ew'?stationName(c):nsStationName(c)};}}
    if(!best&&si===R.segs.length-1&&R.end==='bay'&&t.done!=='bay')best={p:s.b,id:'bay',name:'Harbour Junction'};
    if(best)return {d:acc+(best.p-p0)*f,si,p:best.p,id:best.id,name:best.name};
    acc+=(s.b-p0)*f;if(acc>maxM)return null;}
  return null;}
// Zones only one train may be in at a time (Z.own): the junction, where the north-south tracks cross and join the
// main line, and each terminus. A train takes a zone only when its way is clear right through and out the other side
// (or, at a terminus, when no other train is in it); otherwise it waits before it.
const ZONES=[{b:[716,182,760,250],own:null},...TERMINI.map(T=>({b:T.zone,own:null,term:true}))];
const inZ=(Z,x,z)=>x>Z.b[0]&&x<Z.b[2]&&z>Z.b[1]&&z<Z.b[3];
const inYardArea=(x,z)=>x>YARD.x0*CH-10&&x<(YARD.x0+YARD.w)*CH+10&&z>YARD.z0*CH-10&&z<(YARD.z0+YARD.h)*CH;
const trainInZ=(t,Z)=>inZ(Z,t.ends[0],t.ends[1])||inZ(Z,t.ends[2],t.ends[3])||t.g.children.some(c=>inZ(Z,c.position.x,c.position.z));
// look along the route ahead (every 2.5 m): the first other train in the way, where the first zone ahead starts and
// ends (zone: which one), where the yard starts, where the next city or town starts (city), and how far the route goes
const _lc={si:0,p:0},_lo=[0,0,0,0];
function lookAhead(t,maxM){
  _lc.si=t.si;_lc.p=t.p;let d=0,obs=null,jIn=null,jOut=null,yd=null,zone=null,city=null,bk='';const R=t.route;
  while(d<maxM){const ps=_lc.p,ss=_lc.si;routeMove(R,_lc,2.5);if(_lc.p===ps&&_lc.si===ss)break;d+=2.5;  // (the end of the route)
    pieceAt(R.segs[_lc.si].pc,_lc.p,_lo);const x=_lo[0],z=_lo[1];
    if(obs===null)for(const o of trains)if(o!==t&&onTrain(o,x,z)){obs=d;break;}
    if(zone===null){for(const Z of ZONES)if(inZ(Z,x,z)){zone=Z;jIn=d;break;}}
    else if(jOut===null&&!inZ(zone,x,z))jOut=d;
    if(yd===null&&inYardArea(x,z))yd=d;
    if(city===null){const cx=Math.floor(x/CH),cz=Math.floor(z/CH),key=cx+','+cz;if(key!==bk){bk=key;if(cityAt(cx,cz))city=d;}}}
  return {obs,jIn,jOut,yd,zone,city,reach:d};}
const inCity=(x,z)=>!!cityAt(Math.floor(x/CH),Math.floor(z/CH));
function reverseTrain(t){  // at the buffers: the back becomes the front, and it sets off north again
  const R=routes();t.route=t.route===R.inW?R.outW:R.outE;t.si=0;t.p=0;routeMove(t.route,t,t.len);t.rev=!t.rev;t.svc=['tn',-1,t.n];}
function updateTrains(dt,F){
  for(const t of trains){
    const ridden=ride&&ride.t===t,fd=Math.hypot(t.ends[0]-F.x,t.ends[1]-F.z);
    // far away: send it round to come past you again (or, if there's nowhere near you for it, let it sleep)
    if(!ridden&&(t.sleep?R0()<0.02:fd>1000&&(movingAway(t,F)||fd>1600))){
      if(t.svc[0]==='tn')t.svc=['nt',1,t.n];spawnTrain(t,F);if(Math.hypot(t.ends[0]-F.x,t.ends[1]-F.z)>1500)t.sleep=true;}
    if(t.sleep){t.g.visible=false;continue;}
    if(t.wait>0){t.wait-=dt;t.v=0;if(t.wait<=0){t.done=t.at;if(t.at==='bay')reverseTrain(t);else{const T=termAt(t);if(T)turnBack(t,T);}}}
    else{
      const la=lookAhead(t,Math.max(200,t.v*t.v/(2*TRAIN_BRAKE)+60)),st=nextStop(t,600);
      t.nextName=st?st.name:t.nextName;
      // faster out in the country (all of the train out of the city), slowing down in time for the next city or town
      let want=inCity(t.ends[0],t.ends[1])||inCity(t.ends[2],t.ends[3])?TRAIN_V:la.city===null?TRAIN_FAST:Math.min(TRAIN_FAST,Math.sqrt(TRAIN_V*TRAIN_V+2*TRAIN_BRAKE*la.city));
      if(st)want=Math.min(want,Math.sqrt(2*TRAIN_BRAKE*Math.max(0,st.d)));
      if(la.obs!==null)want=Math.min(want,Math.sqrt(2*TRAIN_BRAKE*Math.max(0,la.obs-10)));  // a train ahead: stop well short of it
      // the zones: hold one while in it; ask for the next one ahead (unless stopping before it)
      for(const Z of ZONES){if(trainInZ(t,Z))Z.own=t;else if(Z.own===t&&la.zone!==Z)Z.own=null;}
      const Z=la.zone;
      if(Z&&Z.own!==t&&!(st&&st.d<la.jIn)){
        const clearTo=(la.jOut===null?la.jIn+80:la.jOut)+t.len+8;
        if(Z.own===null&&(Z.term||la.obs===null||la.obs>clearTo))Z.own=t;
        else want=Math.min(want,Math.sqrt(2*TRAIN_BRAKE*Math.max(0,la.jIn-6)));}
      // slower through the yard
      if(inYardArea(t.ends[0],t.ends[1]))want=Math.min(want,YARD_V);else if(la.yd!==null)want=Math.min(want,Math.sqrt(YARD_V*YARD_V+2*TRAIN_BRAKE*la.yd));
      t.v=Math.min(t.v+TRAIN_ACC*dt,want);
      if(st&&st.d<0.4&&t.v<0.8){t.si=st.si;t.p=st.p;t.v=0;t.wait=TRAIN_DWELL;t.at=st.id;t.atName=st.name;}
      else routeMove(t.route,t,t.v*dt);}
    placeTrain(t);t.g.visible=fd<1100;}
  // arriving on a platform: say which station it is
  const p=player;let here=null;
  if(!p.car&&!p.inside&&!p.train&&p.y>1){
    if(Math.abs(p.x-JUNCTION_X)<50&&p.z>225&&p.z<312&&p.y<3)here='Harbour Junction';
    else if(p.y>8&&Math.abs(p.z-RAIL_Z)<9){const c=Math.floor(p.x/CH);if(isStation(c)&&Math.abs(p.x-stationX(c))<PLAT_HALF)here=stationName(c);}
    else if(p.y>8&&Math.abs(p.x-NS_X)<9){const c=Math.floor(p.z/CH);if(nsStationRow(c)&&Math.abs(p.z-nsStationZ(c))<PLAT_HALF)here=nsStationName(c);}}
  if(here&&here!==_lastStation){_lastStation=here;toast(here+' station');}else if(p.y<1&&!p.train)_lastStation=null;
}
// the terminus a train is standing at, heading into its buffers (null if it isn't)
function termAt(t){const pc=t.route.segs[t.si].pc;if(pc.k==='poly')return null;
  return TERMINI.find(T=>T.ew===(pc.k==='ew')&&T.dir===pc.dir&&t.at===(T.ew?'ew':'ns')+T.cx)||null;}
// is the train heading away from you? (its leading car faces the way it goes)
const movingAway=(t,F)=>{const c=carsInOrder(t)[0],fx=-Math.sin(c.rotation.y),fz=-Math.cos(c.rotation.y);return fx*(F.x-t.ends[0])+fz*(F.z-t.ends[1])<0;};
let _lastStation=null;
// halos for the trains' head and tail lights at night (called from updateNightLights)
const _hv=new THREE.Vector3();
function trainHalos(halo,on){
  for(const t of trains){if(!t.g.visible)continue;const o=carsInOrder(t),f=o[0],b=o[t.n-1];f.updateWorldMatrix(true,false);b.updateWorldMatrix(true,false);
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
  if(ride)loud=Math.max(loud,0.12+0.3*Math.min(1.3,ride.t.v/TRAIN_V));  // riding: a steady rumble that rises with speed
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
// a train standing at a platform you're on, with you close beside one of its cars: the one you'd board
function boardableTrain(){
  const p=player;if(p.car||p.inside||p.deck||ride||p.y<1)return null;
  for(const t of trains){if(t.wait<=0||t.sleep)continue;
    for(const c of t.g.children){const dx=p.x-c.position.x,dz=p.z-c.position.z,fx=-Math.sin(c.rotation.y),fz=-Math.cos(c.rotation.y),a=dx*fx+dz*fz,sd=Math.abs(dx*fz-dz*fx);
      if(Math.abs(a)<CAR_L/2+0.3&&sd<3.3&&Math.abs(p.y-c.position.y-0.73)<1.2)return t;}}
  return null;
}
function boardTrain(t){
  fadeSwap(()=>{
    RIDE_GEO=RIDE_GEO||trainInsideGeo();const car=t.g.children[RIDE_CAR],[body,glow]=car.children,r=rng((Date.now()&0xffff)+7);
    body.geometry=RIDE_GEO[0];glow.geometry=RIDE_GEO[1];const glass=new THREE.Mesh(RIDE_GEO[2],glassMat);glass.renderOrder=3;car.add(glass);
    // your seat: on the sea side (south) on the main line, otherwise on the right; a few other passengers, never in it
    const h=car.rotation.y,rz=-Math.sin(h),sx=Math.abs(rz)>0.5&&rz<0?-0.92:0.92,people=[];
    for(const z of SEAT_ROWS)for(const s of [-1,1]){if(z===RIDE_SEAT_Z&&s*0.92===sx)continue;if(r()<0.28){const g=seatedPerson(s*0.92,z,r);car.add(g);people.push(g);}}
    ride={t,car,seat:[sx,RIDE_SEAT_Z],glass,people,view:'in'};player.train=ride;
    // start out looking out of your window
    const wx=Math.cos(h)*Math.sign(sx),wz=-Math.sin(h)*Math.sign(sx);
    player.man.g.visible=false;cam.yaw=Math.atan2(-wx,-wz);cam.pitch=0.05;carThud(0.06);toast('All aboard! V: view from outside · E at a station: get off');});
}
function leaveTrain(){
  fadeSwap(()=>{
    const {car,glass,people,seat}=ride,[body,glow]=car.children;
    body.geometry=TRAIN_GEO.car[0];glow.geometry=TRAIN_GEO.car[1];car.remove(glass);for(const g of people){car.remove(g);g.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
    // step out onto the platform: on your side of the train if there is one there, otherwise the other side
    car.getWorldPosition(_rv);const h=car.rotation.y,rx=Math.cos(h),rz=-Math.sin(h),s0=Math.sign(seat[0])||1,p=player;let out=null;
    for(const s of [s0,-s0]){const x=_rv.x+rx*s*2.7,z=_rv.z+rz*s*2.7,y=groundY(x,z,_rv.y+1.5);if(y>_rv.y+0.3){out=[x,z,y,s];break;}}
    if(!out)out=[_rv.x+rx*s0*2.7,_rv.z+rz*s0*2.7,_rv.y+0.73,s0];
    p.x=out[0];p.z=out[1];p.y=out[2];p.vy=0;p.h=Math.atan2(-out[3]*rx,-out[3]*rz);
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

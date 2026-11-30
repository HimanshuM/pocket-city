/* ---------- the railway: an elevated line with trains ---------- */
// One straight line runs east-west forever, on a viaduct above the street at z = RAIL_Z (one block in from the
// seafront). Every block in the row just south of that street (cz = RAIL_CZ) draws its 80 m of viaduct: pillars on
// the street's centre line (clear of the junctions), a concrete deck 8 m up, two tracks with sleepers and rails,
// and low walls. Trains keep to the right like cars: eastbound on the south track, westbound on the north one.
// A few trains run each way; like traffic, a train that gets far from you is moved back to come past again.
const RAIL_CZ=3,RAIL_Z=RAIL_CZ*CH,DECK_TOP=8.2,RAIL_TOP=8.57,TRACK=1.9;  // (track centres: RAIL_Z -/+ TRACK)
const TRAIN_V=22,TRAIN_CARS=4,CAR_L=14,CAR_GAP=0.7;

// stations: one every STATION_EVERY blocks along the line, each with a name (the one by the town square is Pocket Central)
const STATION_EVERY=6,PLAT_Y=9.3,PLAT_HALF=32,BRIDGE_Y=14.6;
const STATION_NAMES=['Pocket Central','Harbour Road','Lighthouse','Seaview','Old Mill','Park Lane',"Fisher's Wharf",'Eastgate','Westfield','Northbank'];
const isStation=cx=>((cx%STATION_EVERY)+STATION_EVERY)%STATION_EVERY===0;
const stationX=cx=>(cx+0.5)*CH;  // the middle of its platforms
const stationName=cx=>{const n=STATION_NAMES.length,i=Math.round(cx/STATION_EVERY);return STATION_NAMES[((i%n)+n)%n];};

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
const underRail=(x,z)=>Math.abs(z-RAIL_Z)<7;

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
    c.position.z=i*(CAR_L+CAR_GAP);if(i===TRAIN_CARS-1)c.rotation.y=Math.PI;  // the last cab faces backwards
    g.add(c);}
  scene.add(g);return {g,x:0,dir:1,v:TRAIN_V,wait:0,at:null,done:null};
}
const TRAIN_LEN=TRAIN_CARS*(CAR_L+CAR_GAP)-CAR_GAP;
// put a train on its track at x (dir +1 = eastbound, south track; -1 = westbound, north track); x is its front
function placeTrain(t,x,dir){t.x=x;t.dir=dir;t.g.rotation.y=dir>0?-Math.PI/2:Math.PI/2;
  t.g.position.set(x-dir*CAR_L/2,RAIL_TOP,RAIL_Z+dir*TRACK);}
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
      if(dd<0.4&&t.v<0.8){t.x=stopX(sc,t.dir);t.v=0;t.wait=TRAIN_DWELL;t.at=sc;}}
    t.x+=t.dir*t.v*dt;
    // once it's far past you, send it round again: back the other side of you, out of sight, to come past again
    if(t.dir*(t.x-F.x)>700+TRAIN_LEN){t.x=F.x-t.dir*(500+R0()*350);t.v=TRAIN_V;t.wait=0;t.done=null;}
    placeTrain(t,t.x,t.dir);t.g.visible=near;}
  // arriving on a platform: say which station it is
  const p=player;if(!p.car&&!p.inside&&p.y>8&&Math.abs(p.z-RAIL_Z)<9){const c=Math.floor(p.x/CH);
    if(isStation(c)&&c!==_lastStation&&Math.abs(p.x-stationX(c))<PLAT_HALF){_lastStation=c;toast(stationName(c)+' station');}}
  else if(p.y<1)_lastStation=null;
}
let _lastStation=null;
// halos for the trains' head and tail lights at night (called from updateNightLights)
function trainHalos(halo,on){
  for(const t of trains){if(!t.g.visible)continue;const z=RAIL_Z+t.dir*TRACK,y=RAIL_TOP+1.15,fx=t.x,bx=t.x-t.dir*TRAIN_LEN;
    for(const s of [-0.95,0.95]){halo(fx+t.dir*0.05,y,z+s,1.8,0.95*on,0.9*on,0.75*on);halo(bx-t.dir*0.05,y,z+s*0.4,0.9,0.8*on,0.06*on,0.04*on);}}
}
// the rumble of trains going past: low filtered noise, louder the closer the nearest train is (muffled indoors)
let trainSnd=null;
function updateTrainSound(){
  if(!actx)return;
  if(!trainSnd){const s=actx.createBufferSource(),lp=actx.createBiquadFilter(),g=actx.createGain();
    s.buffer=noiseBuf;s.loop=true;s.playbackRate.value=0.6;lp.type='lowpass';lp.frequency.value=260;lp.Q.value=0.7;g.gain.value=0;
    s.connect(lp);lp.connect(g);g.connect(master);s.start();trainSnd={g,lp};}
  const L=player.inside?null:camera.position;let loud=0;
  if(L)for(const t of trains){const cx=clamp(L.x,Math.min(t.x,t.x-t.dir*TRAIN_LEN),Math.max(t.x,t.x-t.dir*TRAIN_LEN)),d=Math.hypot(L.x-cx,(L.y-RAIL_TOP)*0.7,L.z-(RAIL_Z+t.dir*TRACK));
    loud=Math.max(loud,1/(1+(d/22)**2));}
  const t=actx.currentTime;trainSnd.g.gain.setTargetAtTime(playing()?loud*0.55:0,t,0.15);
  trainSnd.lp.frequency.setTargetAtTime(220+loud*320,t,0.2);
}

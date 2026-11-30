/* ---------- the railway: an elevated line with trains ---------- */
// One straight line runs east-west forever, on a viaduct above the street at z = RAIL_Z (one block in from the
// seafront). Every block in the row just south of that street (cz = RAIL_CZ) draws its 80 m of viaduct: pillars on
// the street's centre line (clear of the junctions), a concrete deck 8 m up, two tracks with sleepers and rails,
// and low walls. Trains keep to the right like cars: eastbound on the south track, westbound on the north one.
// A few trains run each way; like traffic, a train that gets far from you is moved back to come past again.
const RAIL_CZ=3,RAIL_Z=RAIL_CZ*CH,DECK_TOP=8.2,RAIL_TOP=8.57,TRACK=1.9;  // (track centres: RAIL_Z -/+ TRACK)
const TRAIN_V=22,TRAIN_CARS=4,CAR_L=14,CAR_GAP=0.7;

// this block's stretch of viaduct (k is a block in row RAIL_CZ; the street's centre line is its local z = -HALF)
function railBlock(k){
  const {P}=k,z=-HALF,CON=0xa8a49a;
  P.box(0,7.4,z,CH,0.8,8.2,CON);downQuad(P,-HALF,z-4.1,HALF,z+4.1,7.4,0x8a867d);  // the deck (and its underside)
  for(const s of [-1,1]){
    P.box(0,DECK_TOP,z+s*3.95,CH,0.9,0.2,0xb8b2a6);P.box(0,DECK_TOP+0.9,z+s*3.95,CH,0.08,0.3,0x8a867d);  // walls along the edges
    const tz=z+s*TRACK;P.box(0,DECK_TOP,tz,CH,0.15,3,0x6b655c);  // ballast
    for(let x=-HALF+0.8;x<HALF;x+=1.6)P.box(x,DECK_TOP+0.15,tz,0.26,0.08,2.4,0x5a4a3a);  // sleepers
    for(const g of [-0.72,0.72])P.box(0,DECK_TOP+0.23,tz+g,CH,0.14,0.08,0x9aa1aa);}  // rails
  // pillars on the centre line, mid-block (the junctions at the block corners stay clear), with a crosshead on top
  for(const x of [-24,-8,8,24]){P.box(x,0,z,1.2,6.6,1.2,CON);P.box(x,6.6,z,1.6,0.8,7.4,CON);solid(k,x,z,0.6,0.6,7.4);}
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
  scene.add(g);return {g,x:0,dir:1,v:TRAIN_V};
}
const TRAIN_LEN=TRAIN_CARS*(CAR_L+CAR_GAP)-CAR_GAP;
// put a train on its track at x (dir +1 = eastbound, south track; -1 = westbound, north track); x is its front
function placeTrain(t,x,dir){t.x=x;t.dir=dir;t.g.rotation.y=dir>0?-Math.PI/2:Math.PI/2;
  t.g.position.set(x-dir*CAR_L/2,RAIL_TOP,RAIL_Z+dir*TRACK);}
// two trains each way, spread out along the line around you
function initTrains(F){for(const [dir,off] of [[1,-120],[1,-620],[-1,180],[-1,700]]){const t=makeTrain();placeTrain(t,F.x+off,dir);trains.push(t);}}
function updateTrains(dt,F){
  const near=Math.abs(F.z-RAIL_Z)<900;
  for(const t of trains){
    t.x+=t.dir*t.v*dt;
    // once it's far past you, send it round again: back the other side of you, out of sight, to come past again
    if(t.dir*(t.x-F.x)>700+TRAIN_LEN){t.x=F.x-t.dir*(500+R0()*350);}
    placeTrain(t,t.x,t.dir);t.g.visible=near;}
}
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

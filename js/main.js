/* ---------- boot ---------- */
// the point the city streams and simulates around: you, your car, or (indoors) the door you came in by
const focus=()=>player.wheel?WHEEL_FOCUS:player.car?player.car.obj.position:player.inside?{x:player.inside.door.x,y:0,z:player.inside.door.z}:{x:player.x,y:player.y,z:player.z};
setupHighways();setupRivers();setupMainLines();setupBusLines();  // (before any block is built: highways and the country roads (js/highway.js), the rivers (js/river.js), the main lines (js/mainline.js), then bus stops)
// a saved game: start outside your home at the saved time of day, with your car in your bay (js/save.js)
const saved=loadGame();
if(saved){dayT=saved.t;player.x=HOME.door[0];player.z=HOME.door[1]-2.5;
  $('introNote').textContent="Welcome back! You're outside your home, and your car is waiting in your yellow parking bay.";}
for(let rr=0;rr<=R;rr++)for(let i=-rr;i<=rr;i++)for(let j=-rr;j<=rr;j++){
  if(Math.max(Math.abs(i),Math.abs(j))!==rr)continue;const cx=Math.floor(player.x/CH)+i,cz=Math.floor(player.z/CH)+j;if(!chunks.has(cx+','+cz))makeChunk(cx,cz);}
{const sc=saved&&saved.car,c=sc?makeCar(sc.col,sc.type):makeCar(0x19b3a6);
  if(sc){placeCar(c,...HOME.car);player.myCar=c;}else placeCar(c,75,62,Math.PI);c.src='free';freeCars.push(c);}
for(let i=0;i<OPT.traffic;i++)spawnTraffic(null,focus(),true);
for(let i=0;i<OPT.crowd;i++)addPed();
initBuses();
player.man.g.position.set(player.x,player.y,player.z);
camera.position.set(player.x,4,player.z+7);
window.pocketCity={player,chunks,traffic,peds,freeCars,interact,setTime:t=>{dayT=t;},setRain,saveGame,
  // jump somewhere on foot (for testing): goTo(x, z), portAmber() for the city across the sea, or airport()
  goTo(x,z){if(player.plane||player.ship||player.car||player.inside||player.bus||player.train||player.wheel||player.deck)return 'only on foot, outdoors';player.x=x;player.z=z;player.y=groundY(x,z)+0.01;player.vy=0;return 'ok';},
  portAmber(){return this.goTo(FAR_OX,(FAR_CZ+1)*CH+12);},
  airport(){return this.goTo(AIR_X+150,AIR_Z);},
  castle(){return this.goTo(-550,CASTLE.gate);},  // outside Rivermeet Castle's gate (js/castle.js)
  // a regional airport's landside, in front of the terminal: 'PA', 'KF' (Kingsford), 'LD' (Linden), 'BW' (Brightwater)
  regAirport(id){return this.goTo(...REG_BY_ID[id].T(946,4200));},
  kingsford(){return this.goTo(600,-7786);}};
// the world wraps round (js/worldplan.js): crossing a seam, out in the middle of a sea, takes you (and the car you're
// in) a whole world's width or height back, to the same spot seen from the other side. Nothing is near the seams, so
// the blocks round you just stream in again and the jump can't be seen.
function wrapPlayer(){
  if(player.inside||player.deck||player.bus||player.train||player.wheel||player.ship||player.plane)return;
  const W=WORLD_CW*CH,H=WORLD_CH*CH,x0=WRAP_X0*CH,z0=WRAP_Z0*CH,c=player.car,p=c?c.obj.position:player;
  const dx=p.x<x0?W:p.x>=x0+W?-W:0,dz=p.z<z0?H:p.z>=z0+H?-H:0;if(!dx&&!dz)return;
  player.x+=dx;player.z+=dz;player.man.g.position.x+=dx;player.man.g.position.z+=dz;
  if(c){c.obj.position.x+=dx;c.obj.position.z+=dz;}
  camera.position.x+=dx;camera.position.z+=dz;}
let last=performance.now(),frame=0;
function loop(now){
  requestAnimationFrame(loop);
  const raw=(now-last)/1000,dt=clamp(raw,0,0.05);last=now;  // (never negative: the first frame's time can come from before last was set)
  frame++;tickFps(raw);
  const inp=readInput();
  updateShips(dt);  // (before you: aboard, you move with your ship)
  if(player.ship)shipStep(dt,inp);else if(player.plane)planeRideStep();else if(player.bus)busStep();else if(player.train)rideStep();else if(player.wheel)wheelStep(dt);else if(player.car)drive(dt,inp);else walk(dt,inp);
  wrapPlayer();const F=focus();
  updateStreaming(F);updateSignals(dt);updateTraffic(dt,F);updateTrains(F);updateGptGates(dt);updatePlanes();updateAirFolk(dt);updateCastleFolk(dt);updateFlightBoards();updateDrivenBus(dt,F);updateWheels(dt,F);updatePeds(dt,F);updateSky(dt,F);updateCamera(dt,player.inside?{x:player.x,y:player.y,z:player.z}:F,now);updateWeather(dt);updateSkyline(F);updateNightLights();updateInterior();updateAudio(dt,inp);updatePlaneSound();updateWater(dt,F);updatePier(dt,F);updateTerminals(dt,F);shipLife(dt);
  ground.position.set(Math.round(F.x/CH)*CH,0,Math.round(F.z/CH)*CH);
  sky.position.copy(camera.position);stars.position.copy(camera.position);
  if(frame%4===0)drawMap(F);if(frame%10===0)updateHud();updateBigMap();
  renderFrame();
}
requestAnimationFrame(loop);

/* ---------- boot ---------- */
import {stepStreetClock} from './streetmotion.js';
import {$,CH,FAR_CZ,NEW_WORLD,OLD_WORLD,OPT,R,WORLD_KEY,clamp} from './util.js';
import {nwBuild,nwOverlay} from './nwworld.js';
import {updateRegions} from './nwregion.js';
import {WORLD_CH,WORLD_CW,WRAP_X0,WRAP_Z0} from './worldplan.js';
import {camera,renderFrame,sky,stars} from './renderer.js';
import {ground} from './textures.js';
import {chunks,groundY,makeChunk,updateStreaming} from './world.js';
import {HOME} from './landmarks.js';
import {updateWater} from './coast.js';
import {FAR_OX} from './port.js';
import {WHEEL_FOCUS,updatePier,wheelStep} from './pier.js';
import {shipLife,shipStep,updateShips,updateTerminals} from './cruise.js';
import {setupPylons,updateChimneySmoke} from './details.js';
import {updateBreakables} from './breakables.js';
import {GC_A,GC_X,gcSetup} from './estate.js';
import {setupHighways} from './highway.js';
import {setupRivers} from './river.js';
import {CASTLE} from './castle.js';
import {mlCheck} from './mainline.js';
import {updateGptGates} from './terminus.js';
import {mlTrackSetup} from './mltrack.js';
import {rideStep,setupTrains,updateTrains} from './trains.js';
import {setupMetro,updateMetro} from './metro.js';
import {freeCars,makeCar,placeCar,spawnTraffic,traffic,updateTraffic,updateWheels} from './cars.js';
import {updateSignals} from './signals.js';
import {addPed,peds,rigRest,updatePeds} from './people.js';
import {updateParkGames} from './parklife.js';
import {busFast,busStep,initBuses,setupBusLines,updateBusSigns,updateDrivenBus} from './bus.js';
import {taxiFast,taxiStep,updateTaxi} from './taxi.js';
import {setupDepots} from './depots.js';
import {setupIntercity,updateDepotBoards,updateInterSched} from './intercity.js';
import {AIR_X,AIR_Z,REG_BY_ID} from './airport.js';
import {setupTerrain,updateFarTerrain} from './terrain.js';
import {buildMtnFar,setupMountains,setupSprings,updateMtnFar} from './mountains.js';
import {terrainArt} from './groundcover.js';
import {cam,drive,interact,player,walk} from './player.js';
import {updateDepotRuns} from './depotruns.js';
import {boardStep,updateDepartures,updateNpcBoards} from './carboard.js';
import {updateDamage} from './damage.js';
import {updateReactions} from './reactions.js';
import {playerFallStep} from './bikefall.js';
import {setDayT,updateSky} from './daynight.js';
import {updateCamera} from './camera.js';
import {keys,playing,readInput} from './input.js';
import {drawMap,updateHud} from './hud.js';
import {updateBigMap} from './worldmap.js';
import {updateAudio} from './audio.js';
import {updateInstruments} from './driverdisplay.js';
import {updateNightLights} from './nightlights.js';
import {updateClouds} from './clouds.js';
import {updateGrass} from './grass.js';
import {updateShore} from './shore.js';
import {updatePools} from './pools.js';
import {setFog,setRain,updateWeather} from './weather.js';
import {updateSkyline} from './skyline.js';
import {fadeDark,updateInterior} from './interiors.js';
import {updatePlaneSound,updatePlanes} from './planes.js';
import {planeRideStep,updateFlightBoards} from './flights.js';
import {updateAirFolk} from './airfolk.js';
import {updateCastleFolk} from './castlefolk.js';
import {HELIPORT,HELI_PADS,heliStep,updateHelis} from './helicopter.js';
import {updateHeliTraffic} from './helitraffic.js';
import {loadGame,saveGame} from './save.js';
import {sitStep} from './seats.js';
import {tickFps} from './settings.js';
import {MOUNT} from './v2mount.js';
import {V2_ISLES,V2_START} from './v2.js';
import {nwWaterSetup,updateNwWater} from './nwwater.js';
import {updateNwFar} from './nwfar.js';
import {updateForest} from './v2forest.js';
import {updateNwPlants} from './nwplants.js';
import {nwFly,nwFlyStep,nwPlaceGo,nwPlaceNames} from './nwmap.js';
import {nrdSetup} from './nwroads.js';
import {updateNwShips} from './nwships.js';
import {updateTolls} from './nwxway.js';
import {updateNwTown} from './nwtown.js';
import {updateNwCity} from './nwcity.js';
import {updateNwTraffic} from './nwtraffic.js';
import {updateNwLights} from './nwsignals.js';
import {updateNwTrains} from './nwtrains.js';
import {updateNwFolk} from './nwfolk.js';
import {TUN} from './v2tunnel.js';
import {CK_HOME,updateCoralFolk} from './v2coral.js';
import {AZ_HELI,AZ_SITES,azW,updateAzureFolk} from './v2azure.js';
import {cartStep,updateCarts} from './v2cart.js';
import {wdSpot} from './v2wild.js';
import {updateAnimals} from './v2animals.js';
import {updateSafari} from './v2safari.js';
import {updateCayLights} from './v2lights.js';
import {updateUpstairs} from './v2upstairs.js';
import {updateCayTraffic} from './v2traffic.js';
import {updateTownFolk} from './v2folk.js';
import {D2,HOTEL,htW,updateHotel} from './v2hotel.js';
import {ruinsArt} from './ruins.js';
import {caHead,caW,updateCastle} from './v2castle.js';
import {REEF,SW_TOP,updateSea} from './v2sea.js';
import {updateThings} from './v2things.js';
import {updateService} from './v2service.js';
import {updateShopDoors} from './v2doors.js';
import {marinaArt} from './marina.js';
import {MARINA,boatStep,updateBoats} from './v2boats.js';
import {accessArt} from './beachaccess.js';
import {homeArt,rearPoint,yardPlan,serviceArt} from './homegardens.js';
import {TW_BLD,edgeAt,pavementArt} from './v2town.js';
import {RD_EDGES} from './v2roads.js';
import {resortArt} from './resort.js';
import {BEACH,beachLayout,updateBeach} from './v2beach.js';
import {beaconArt} from './beacon.js';
import {LIGHT,updateLight} from './v2light.js';
import {TRAIL,trailPlan} from './v2trail.js';
import {updateTourists} from './v2tourists.js';
import {updateFerries} from './ferry.js';
// the point the city streams and simulates around: you, your car, or (indoors) the door you came in by
const focus=()=>player.wheel?WHEEL_FOCUS:player.car?player.car.obj.position:player.inside?{x:player.inside.door.x,y:0,z:player.inside.door.z}:{x:player.x,y:player.y,z:player.z};
let saved=null;  // (a saved game, js/save.js: loaded during boot)
window.pocketCity={player,chunks,traffic,peds,freeCars,interact,setTime:t=>{setDayT(t);},setRain,setFog,setStorm:on=>setRain(on,true),saveGame,ready:false,
  // jump somewhere on foot (for testing): goTo(x, z), portAmber() for the city across the sea, or airport()
  heliport(){return this.goTo((HELIPORT[0]+0.5)*CH+HELI_PADS[0][0]+3.2,(HELIPORT[1]+0.5)*CH+HELI_PADS[0][1]+1);},  // (beside the helicopter on its pad: js/helicopter.js)
  place:q=>nwPlaceGo(q),places:q=>nwPlaceNames(q),fly:on=>nwFly(on),  // the new world: jump to a named place, list them, a debug fly-over (js/nwmap.js)
  goTo(x,z){if(player.boat||player.heli||player.board||player.taxi||player.plane||player.ship||player.car||player.inside||player.bus||player.train||player.wheel||player.deck)return 'only on foot, outdoors';player.x=x;player.z=z;player.y=groundY(x,z)+0.01;player.vy=0;return 'ok';},
  portAmber(){return this.goTo(FAR_OX,(FAR_CZ+1)*CH+12);},
  airport(){return this.goTo(AIR_X+150,AIR_Z);},
  castle(){return this.goTo(-550,CASTLE.gate);},  // outside Rivermeet Castle's gate (js/castle.js)
  v2(){return this.goTo(14900,-2050);},  // Sunset Cay, the World v2 island (js/v2.js)
  sunsetCay(){return this.v2();},
  hotel(){return this.goTo(...htW(-7,D2+7));},  // in front of the Sunset Cay Hotel (js/v2hotel.js)
  tunnel(){return this.goTo(TUN.P0-30,TUN.zc+5);},
  ruins(){return this.goTo(...caW(0,-34));},  // outside the castle ruins' gate on the sea cliff (js/v2castle.js)
  lighthouse(){return this.goTo(LIGHT.x-24,LIGHT.z+2);},
  mountain(){return this.goTo(MOUNT.x+MOUNT.fx*300,MOUNT.z+MOUNT.fz*300);},summit(){return this.goTo(MOUNT.px,MOUNT.pz);},trail(){const D=TRAIL.pad;return this.goTo(D.x+D.nx*3.8,D.z+D.nz*3.8);},  // (at the foot of the trail up Lone Peak, by its sign: js/v2trail.js)
  forest(){return this.goTo(MOUNT.x-MOUNT.fx*250,MOUNT.z-MOUNT.fz*250);},  // below the face of Lone Peak, the mountain on Sunset Cay, and on its top (js/v2mount.js)
  resort(i=0){const S=AZ_SITES.filter(S=>S.kind==='resort')[i];return S&&this.goTo(...azW(S,4,S.D/2-12));},  // inside the gate of one of Azure Isle's resorts (0 Azure Bay, 1 The Lagoon, 2 Palm Cove: js/v2azure.js)
  helipad(){return this.goTo(...azW(AZ_HELI,AZ_HELI.gate[0],AZ_HELI.D/2-4));},  // on Azure Isle's helipad, by its helicopter
  wildwood(){return this.goTo(...wdSpot());},  // on the plaza of Wildwood Safari Park, by the lodge (js/v2wild.js)
  isle(id){const I=V2_ISLES.find(I=>I.id===id);return I&&this.goTo(I.label[0],I.label[1]);},  // the middle of one of the Sunset Islands ('coral', 'azure', 'wild': js/v2.js)  // by the lighthouse's sign on Sunset Cay's eastern tip (js/v2light.js)
  marina(){return this.goTo(13668,MARINA.zc-2.5);},  // at the start of Sunset Cay Marina's walkway (js/v2boats.js)
  reef(){const r=this.goTo(REEF.x,REEF.z);if(r==='ok')player.y=SW_TOP;return r;},  // swimming over the reef off the hotel's cove (js/v2sea.js)  // by the Ridge Tunnel's west mouth (js/v2tunnel.js)
  goldcrest(){return this.goTo(GC_X+9,GC_A[1]*CH-12);},  // by the Goldcrest Bridge's city end (js/estate.js)
  // a regional airport's landside, in front of the terminal: 'PA', 'KF' (Kingsford), 'LD' (Linden), 'BW' (Brightwater)
  regAirport(id){return this.goTo(...REG_BY_ID[id].T(946,4200));},
  kingsford(){return this.goTo(600,-7786);}};
// the old world's places aren't in the new world; setWorld('new' | 'old') switches world and reloads (js/util.js)
if(NEW_WORLD)for(const k of ['heliport','portAmber','airport','castle','goldcrest','regAirport','kingsford'])pocketCity[k]=()=>'not in the new world';
pocketCity.world=NEW_WORLD?'new':'old';
pocketCity.nwOverlay=nwOverlay;  // (the new world's land on the big map from its arrays: js/nwworld.js)
pocketCity.setWorld=w=>{if(w!=='new'&&w!=='old')return "'new' or 'old'";localStorage.setItem(WORLD_KEY,w);const u=new URL(location.href);u.searchParams.delete('world');location.href=u.href;return 'reloading';};
// the blocks round you to start with, nearest first: ring rr (0: the one you're in)
function bootRing(rr){for(let i=-rr;i<=rr;i++)for(let j=-rr;j<=rr;j++){
  if(Math.max(Math.abs(i),Math.abs(j))!==rr)continue;const cx=Math.floor(player.x/CH)+i,cz=Math.floor(player.z/CH)+j;if(!chunks.has(cx+','+cz))makeChunk(cx,cz);}}
// Boot: laying out the world takes a few seconds, so it runs in steps, each with a line on the loading screen
// (#loader) and a share of its bar (w: roughly how long it takes, in tenths of a second as measured), letting the page redraw between them. Before any
// block is built: the highways and country roads (js/highway.js), the rivers (js/river.js), the main lines
// (js/mainline.js, js/mltrack.js, js/trains.js), then bus stops.
// (a step marked 'old' is the old world's alone: skipped in the new world, NEW_WORLD; 'new' the other way round. A step
// may be async (it returns a promise): boot waits for it)
const preview=new URLSearchParams(location.search).get('start');
const accessStart=NEW_WORLD&&accessArt&&preview==='access';
const homesStart=NEW_WORLD&&homeArt&&preview==='homes';
const serviceStart=NEW_WORLD&&serviceArt&&preview==='service';
const marketStart=NEW_WORLD&&pavementArt&&preview==='market';
const resortStart=NEW_WORLD&&resortArt&&preview==='resort';
const marinaStart=NEW_WORLD&&marinaArt&&preview==='marina';
const beaconStart=NEW_WORLD&&beaconArt&&preview==='beacon';
const trailStart=NEW_WORLD&&terrainArt&&preview==='trail',ruinsStart=NEW_WORLD&&ruinsArt&&preview==='ruins';
const BOOT=[
  ['Laying out the highways and country roads',16,()=>{setupHighways();gcSetup();},'old'],  // (and the Goldcrest Bridge: js/estate.js)
  ['Digging the rivers',12,setupRivers,'old'],
  ['Surveying the railway',5,mlCheck,'old'],
  ['Laying the railway track',3.5,mlTrackSetup,'old'],
  ['Raising the hills',2,setupTerrain,'old'],
  ['Raising the mountains',3,()=>{setupMountains();setupSprings();buildMtnFar();},'old'],
  ['Stringing the power lines',0.2,setupPylons,'old'],  // (js/details.js)
  ['Writing the train timetables',6,setupTrains,'old'],
  ['Planning the bus routes',0.3,setupBusLines,'old'],
  ['Opening the bus depots',0.3,setupDepots,'old'],
  ['Planning the coach routes',1,setupIntercity,'old'],
  ['Planning the metro',0.3,setupMetro,'old'],
  ['Shaping the new world',40,async()=>{await nwBuild();nwWaterSetup();nrdSetup();},'new'],  // (and its lakes and rivers: js/nwwater.js; its roads: js/nwroads.js)  // (the whole world's land from the plan: js/nwworld.js)
  ['Clearing the trail up Lone Peak',0.7,trailPlan],  // (js/v2trail.js)
  // a saved game: start outside your home at the saved time of day, with your car in your bay (js/save.js)
  ['Opening your saved game',0.2,()=>{saved=loadGame();if(saved){setDayT(saved.t);if(saved.home==='coral'&&CK_HOME){player.home='coral';return;}if(NEW_WORLD)return;player.x=HOME.door[0];player.z=HOME.door[1]-2.5;
    $('introNote').textContent="Welcome back! You're outside your home, and your car is waiting in your yellow parking bay.";}}],
  // for now the game starts on Sunset Cay, by the car hire lot at the ferry jetty (V2_START in js/v2.js), with your car there
  ['Sailing to Sunset Cay',0.1,()=>{
    // Outdoor previews leave saved homes and parking intact.
    if(marketStart){
      const e=RD_EDGES.find(e=>e.name==="Market Street"),p=edgeAt(e,54);
      pocketCity.goTo(p.x+5.18*p.nx,p.z+5.18*p.nz);
      cam.yaw=player.h=Math.atan2(-p.nz,p.nx);
      $("introNote").textContent="Follow the terracotta paving past the shops on Market Street.";
      return;
    }
    if(serviceStart){
      const bakery=TW_BLD.find(b=>b.shop?.[0]==='BAKERY'&&Math.hypot(b.x-13980,b.z+1835)<3);
      if(bakery){
        pocketCity.goTo(...rearPoint(bakery,1,7));
        cam.yaw=player.h=bakery.h+Math.PI-.14;
        $('introNote').textContent="You're behind the Market Street bakery. Follow the delivery signs along the shop row.";
        return;
      }
    }
    if(homesStart){
      const house=TW_BLD.find(b=>!b.shop&&Math.hypot(b.x-13771,b.z+1868)<3);
      if(house){
        pocketCity.goTo(...rearPoint(house,yardPlan(house).gate,11));
        cam.yaw=player.h=house.h+Math.PI;
        $('introNote').textContent="You're behind Coast Road in Harbour Town. Follow the gardens along the back of the houses.";
        return;
      }
    }
    if(accessStart){
      pocketCity.goTo(...htW(-26,-29));
      cam.yaw=player.h=HOTEL.h-.13;
      $('introNote').textContent="You're beside Sunset Cay Hotel. Follow the sandy path through the palms to Cove Beach.";
      return;
    }
    if(resortStart){
      beachLayout();
      const bar=BEACH.bars.find(b=>b.beach.id==='town');
      if(bar){
        pocketCity.goTo(bar.x-6*Math.sin(bar.h),bar.z-6*Math.cos(bar.h));
        cam.yaw=player.h=bar.h+Math.PI;
        $('introNote').textContent="You're at Town Beach on Sunset Cay. Walk up to the beach bar or follow the shore to the lifeguard station.";
        return;
      }
    }
    if(marinaStart){
      pocketCity.goTo(13655,MARINA.zc);
      cam.yaw=player.h=Math.PI/2;
      $('introNote').textContent="You're at Sunset Cay Marina. Walk down the pier and press E beside a boat to take it out.";
      return;
    }
    if(beaconStart){
      pocketCity.goTo(LIGHT.x-28,LIGHT.z+3);
      cam.yaw=player.h=-1.43;
      $('introNote').textContent="You're at Sunset Point. Follow the gravel path around the keeper's cottage and climb the lighthouse.";
      return;
    }
    if(ruinsStart){
      pocketCity.ruins();
      cam.yaw=player.h=caHead(0,1);
      $('introNote').textContent="You're at the castle on Sunset Cay. Walk through the arch and look for the carved stone.";
      return;
    }
    if(trailStart&&TRAIL.pts?.length){
      pocketCity.trail();
      cam.yaw=player.h=Math.atan2(-TRAIL.pad.nx,-TRAIL.pad.nz);
      $('introNote').textContent="You're at the Lone Peak trailhead on Sunset Cay. Follow the path through the forest to the summit.";
      return;
    }
    if(player.home==='coral'){player.x=CK_HOME.door[0];player.z=CK_HOME.door[1];player.h=CK_HOME.h;player.y=groundY(player.x,player.z)+0.01;  // (saved at your house on Coral Key: js/v2coral.js)
      $('introNote').textContent="Welcome back! You're outside your house on Coral Key, and your car is on the drive.";return;}
    if(!V2_START.on&&OLD_WORLD)return;player.x=V2_START.x;player.z=V2_START.z;player.h=V2_START.h;player.y=groundY(player.x,player.z)+0.01;
    $('introNote').textContent="You're on Sunset Cay, by the car hire lot at the ferry jetty. Your car is in the bay in front of you"+(saved&&OLD_WORLD?" (your home is back in Pocket City: take the ferry).":NEW_WORLD?". This is the new world: so far only the Sunset Islands, in an empty sea.":".");}],
  ...Array.from({length:R+1},(_,rr)=>['Building the streets around you',0.2+rr*0.2,()=>bootRing(rr)]),
  ['Filling the streets with cars and people',0.5,()=>{
    {const sc=saved&&saved.car,c=sc?makeCar(sc.col,sc.type):makeCar(0x19b3a6);
      if(player.home==='coral'){placeCar(c,...CK_HOME.car);player.myCar=c;}else if(V2_START.on||NEW_WORLD){placeCar(c,...V2_START.car);player.myCar=c;}else if(sc){placeCar(c,...HOME.car);player.myCar=c;}else placeCar(c,75,62,Math.PI);c.src='free';freeCars.push(c);}
    if(OLD_WORLD)for(let i=0;i<OPT.traffic;i++)spawnTraffic(null,focus(),true);
    if(OLD_WORLD)for(let i=0;i<OPT.crowd;i++)addPed();
    if(OLD_WORLD)initBuses();
    player.man.g.position.set(player.x,player.y,player.z);
    if(trailStart||ruinsStart||beaconStart||marinaStart||resortStart||accessStart||homesStart||serviceStart||marketStart)camera.position.set(player.x+Math.sin(cam.yaw)*4,player.y+2.7,player.z+Math.cos(cam.yaw)*4);
    else camera.position.set(player.x,4,player.z+7);}]];
const BOOT_NOW=BOOT.filter(s=>s[3]!==(OLD_WORLD?'new':'old'));
const bootPaint=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));  // (the next frame drawn)
async function boot(){const total=BOOT_NOW.reduce((a,s)=>a+s[1],0);let done=0;pocketCity.bootTimes=[];
  for(const [text,w,f] of BOOT_NOW){$('ldStep').textContent=text+'…';$('ldFill').style.width=Math.round(100*done/total)+'%';await bootPaint();
    const t0=performance.now();
    try{const res=f();if(res&&typeof res.then==='function')await res;}catch(e){$('loader').classList.add('err');$('ldStep').textContent='Something went wrong: '+e.message;$('ldNote').textContent='Reloading the page may help. Details are in the browser console (F12).';throw e;}
    pocketCity.bootTimes.push([text,Math.round(performance.now()-t0)]);done+=w;}
  $('ldStep').textContent='Ready!';$('ldFill').style.width='100%';
  last=performance.now();requestAnimationFrame(loop);pocketCity.ready=true;
  await bootPaint();$('loader').classList.add('done');setTimeout(()=>$('loader').remove(),600);}
// the world wraps round (js/worldplan.js): crossing a seam, out in the middle of a sea, takes you (and the car you're
// in) a whole world's width or height back, to the same spot seen from the other side. Nothing is near the seams, so
// the blocks round you just stream in again and the jump can't be seen.
function wrapPlayer(){
  if(player.taxi||player.inside||player.deck||player.bus||player.train||player.wheel||player.ship||player.plane)return;
  const W=WORLD_CW*CH,H=WORLD_CH*CH,x0=WRAP_X0*CH,z0=WRAP_Z0*CH,c=player.car,p=c?c.obj.position:player;
  const dx=p.x<x0?W:p.x>=x0+W?-W:0,dz=p.z<z0?H:p.z>=z0+H?-H:0;if(!dx&&!dz)return;
  player.x+=dx;player.z+=dz;player.man.g.position.x+=dx;player.man.g.position.z+=dz;
  if(c){c.obj.position.x+=dx;c.obj.position.z+=dz;}
  if(player.heli){player.heli.x+=dx;player.heli.z+=dz;}
  if(player.boat){player.boat.x+=dx;player.boat.z+=dz;}  // (sailing across it: in the new world boats go anywhere at sea, js/v2boats.js)  // (flying across the world's edge: js/helicopter.js)
  camera.position.x+=dx;camera.position.z+=dz;}
// holding T (the clock 40x) in a taxi or on a bus or coach: the one you're on keeps pace with the clock (taxiFast in
// js/taxi.js, busFast in js/bus.js) instead of driving at real speed in the traffic
function updateRideFast(dt){const fast=keys.KeyT&&playing(),c=player.taxi?player.taxi.c:player.bus?player.bus.c:null;if(!c)return;
  c.sched=fast;if(!fast)return;if(player.taxi)taxiFast(c,dt*40);else busFast(c,dt*40);}
let last=performance.now(),frame=0;
function loop(now){
  requestAnimationFrame(loop);
  const raw=(now-last)/1000,dt=clamp(raw,0,0.05);last=now;  // (never negative: the first frame's time can come from before last was set)
  frame++;tickFps(raw);
  stepStreetClock(dt);
  const inp=readInput();
  rigRest(player.man);  // (your body straight and your head level, unless walking says otherwise: js/people.js)
  OLD_WORLD&&updateShips(dt);  // (the old world's things: skipped in the new world, NEW_WORLD) (before you: aboard, you move with your ship)
  updateFerries(dt);  // (the Sunset Cay ferry: js/ferry.js)
  if(player.fly)nwFlyStep(dt,inp);else if(player.ship)shipStep(dt,inp);else if(player.plane)planeRideStep();else if(player.bus)busStep();else if(player.taxi)taxiStep();else if(player.train)rideStep();else if(player.wheel)wheelStep(dt);else if(player.board)boardStep(dt);else if(player.boat)boatStep(dt,inp);else if(player.heli)heliStep(dt,inp);else if(player.car)drive(dt,inp);else if(player.fall)playerFallStep(dt,inp);else if(player.cart)cartStep();else if(player.sit)sitStep(dt,inp);else walk(dt,inp);
  wrapPlayer();const F=focus();
  updateStreaming(F);updateNwTown(F);NEW_WORLD&&updateNwCity(F);updateRegions(F);OLD_WORLD&&updateSignals(dt);OLD_WORLD&&updateInterSched(dt);updateRideFast(dt);OLD_WORLD&&updateDepotRuns(dt,F);updateTraffic(dt,F);updateCayTraffic(dt,F);NEW_WORLD&&updateNwTraffic(dt,F);NEW_WORLD&&updateNwLights();updateNwShips();NEW_WORLD&&updateTolls(dt);NEW_WORLD&&updateNwTrains();updateCayLights();updateNpcBoards(dt);updateDepartures(dt);updateDamage(dt);updateChimneySmoke(dt);updateBreakables(dt);OLD_WORLD&&updateHeliTraffic(dt);updateHelis(dt);updateTaxi(dt);OLD_WORLD&&updateTrains(F);OLD_WORLD&&updateMetro();OLD_WORLD&&updateGptGates(dt);OLD_WORLD&&updatePlanes();OLD_WORLD&&updateAirFolk(dt);OLD_WORLD&&updateCastleFolk(dt);updateTownFolk(dt);updateNwFolk(dt);updateHotel(dt);updateSea(dt);updateBoats(dt);updateBeach(dt);updateCoralFolk(dt);updateAzureFolk(dt);updateAnimals(dt);updateSafari(dt);updateCarts(dt);updatePools(dt);updateTourists(dt);updateLight(dt);updateThings();updateService(dt);updateShopDoors(dt);updateUpstairs();updateCastle(dt);OLD_WORLD&&updateFlightBoards();OLD_WORLD&&updateDepotBoards();OLD_WORLD&&updateDrivenBus(dt,F);OLD_WORLD&&updateBusSigns();updateWheels(dt,F);OLD_WORLD&&updateParkGames(dt,F);updatePeds(dt,F);updateReactions(dt);updateSky(dt,F);updateCamera(dt,player.inside?{x:player.x,y:player.y,z:player.z}:F,now);updateWeather(dt);updateClouds(dt);updateGrass();updateForest(dt);NEW_WORLD&&updateNwPlants(dt);updateShore(dt,F);updateSkyline(F);updateFarTerrain(F);NEW_WORLD&&updateNwFar(F);NEW_WORLD&&updateNwWater();OLD_WORLD&&updateMtnFar();updateNightLights();updateInterior();updateAudio(dt,inp);OLD_WORLD&&updatePlaneSound();updateWater(dt,F);OLD_WORLD&&updatePier(dt,F);OLD_WORLD&&updateTerminals(dt,F);OLD_WORLD&&shipLife(dt);
  ground.position.set(Math.round(F.x/CH)*CH,0,Math.round(F.z/CH)*CH);
  sky.position.copy(camera.position);stars.position.copy(camera.position);
  if(frame%4===0)drawMap(F);if(frame%10===0)updateHud();updateBigMap();updateInstruments(dt);
  if(!fadeDark)renderFrame();  // (nothing to draw while the screen is black after a jump: the blocks load faster)
}
boot();
export {focus,saved,bootRing,BOOT,bootPaint,boot,wrapPlayer,updateRideFast,last,frame,loop,BOOT_NOW};

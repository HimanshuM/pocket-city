/* ---------- HUD and minimap ---------- */
import {$,CH,COAST_Z,HALF,LOT,NEW_WORLD,ROADW,coarse} from './util.js';
import {nwBadge} from './nwregion.js';
import {cityAt,islandAt} from './worldplan.js';
import {SHOP_COLS,chunks} from './world.js';
import {HOME} from './landmarks.js';
import {CAROUSEL,PIER_FAIR,PIER_NECK,PIER_X,WHEEL,nearPier,nearWheelGate} from './pier.js';
import {BERTH_V,TERMS,TERM_U,boardableShip,clockStr,nearGangway,nearTicketDesk,nextSailing,sailNow,validTicket} from './cruise.js';
import {LANE_W} from './lanes.js';
import {railTicketText} from './mainline.js';
import {nearGptGates,nearRailCounter} from './terminus.js';
import {nearStationTickets} from './mltrack.js';
import {boardableTrain,trainBoardHint,trainMode} from './trains.js';
import {boardableMetro,mtBoardHint} from './metro.js';
import {nearCars,obbDist} from './collision.js';
import {CAR_TYPES,freeCars,traffic} from './cars.js';
import {peds} from './people.js';
import {nearPitchGate} from './parklife.js';
import {BUSES,BUS_STOPS,boardableBus} from './bus.js';
import {TAXI,boardableTaxi,taxiMode,taxiWaitText} from './taxi.js';
import {busTicketText,interBoardHint,nearDepotCounter,nearParkedBus,onCoach} from './intercity.js';
import {airportAt} from './airport.js';
import {cam,player} from './player.js';
import {npcBusy} from './carboard.js';
import {engineText} from './damage.js';
import {dayT} from './daynight.js';
import {keys,playing,runBtn} from './input.js';
import {TF,boardablePlane,boatHint,boatMode,cartHint,cartMode,cartStopped,checkInHint,cityName,counterHint,curInt,
  ferryHint,ferryOnMini,flightMode,flightName,flightTicket,focus,heliMode,homeSpot,liftHint,nearBed,nearBoat,
  nearCheckIn,nearCounter,nearDoor,nearExit,nearHeli,nearLift,nearSeat,nrdOnMini,ntrBoardHint,ntrBoardable,ntrTixAt,
  nwFlyMode,nwMiniBack,oth,planesOnMap,safariHint,seaHint,serviceHint,swimMode,thingHint,v2Island,v2OnMini,v2Tile,
  validFlight,wildGateHint} from './index.js';  // (files loaded later: index.js runs every module in order)
const map=$('map'),mg=map.getContext('2d');
const MAP_COLS={boulevard:'#d8cdb8',estate:'#c9dfae',causeway:'#9cc27a',country:'#9cc27a',hills:'#93b86f',oldtown:'#e3c29b',park:'#6fae57',parkway:'#93c57c',custom:'#e9dcc0',home:'#e9dcc0',station:'#d8cdb8',yard:'#a49d90',terminus:'#b9b1a2',airport:'#86b86a',railland:'#8fbf72',riverside:'#cfc6b4',castle:'#93c47a',residential:'#a9c98f',industrial:'#8d8f94'},SEA_COL='#3b7fae',SHOP_CSS=Object.fromEntries(Object.entries(SHOP_COLS).map(([k,v])=>[k,'#'+v.toString(16).padStart(6,'0')]));
function sizeMap(){const s=map.clientWidth*Math.min(2,devicePixelRatio||1);if(map.width!==s){map.width=map.height=s;}}
function drawMap(F){
  sizeMap();const W=map.width,sc=W/240;mg.setTransform(1,0,0,1,0,0);mg.fillStyle='#2f3238';mg.fillRect(0,0,W,W);
  mg.translate(W/2,W/2);mg.rotate(cam.yaw);mg.scale(sc,sc);mg.translate(-F.x,-F.z);
  let v2m=false;
  nwMiniBack(mg);  // the new world: the whole map's picture under the loaded tiles (js/nwmap.js)
  for(const ch of chunks.values()){const x0=ch.cx*CH+ROADW,z0=ch.cz*CH+ROADW;if(Math.abs(x0+LOT-F.x)>220||Math.abs(z0+LOT-F.z)>220)continue;
    if(ch.type==='v2'){mg.fillStyle=SEA_COL;mg.fillRect(ch.cx*CH,ch.cz*CH,CH,CH);v2m=true;continue;}  // the new island's tiles: sea, its land drawn below (js/v2.js)
    if(ch.type==='nw'){mg.imageSmoothingEnabled=false;mg.drawImage(ch.mini,ch.cx*CH,ch.cz*CH,CH,CH);mg.imageSmoothingEnabled=true;continue;}  // the new world's islands: their tile's own picture (js/nwland.js)
    if(ch.type==='sea'){mg.fillStyle=SEA_COL;mg.fillRect(ch.cx*CH,ch.cz*CH,CH,CH);continue;}
    if(ch.coast){const X=ch.cx*CH,Z=ch.cz*CH,{sides:s,corners:q,wl,col}=ch.coast;  // a coast block: sea, the shore along each land edge, and the road
      mg.fillStyle=SEA_COL;mg.fillRect(X,Z,CH,CH);
      for(const [w,c] of [[wl,col],[ROADW,'#2f3238']]){mg.fillStyle=c;
        if(s&1)mg.fillRect(X,Z,CH,w);if(s&4)mg.fillRect(X,Z+CH-w,CH,w);if(s&8)mg.fillRect(X,Z,w,CH);if(s&2)mg.fillRect(X+CH-w,Z,w,CH);
        const v=c===col?12:ROADW;if(q&1)mg.fillRect(X,Z,v,v);if(q&2)mg.fillRect(X+CH-v,Z,v,v);if(q&4)mg.fillRect(X+CH-v,Z+CH-v,v,v);if(q&8)mg.fillRect(X,Z+CH-v,v,v);}
      continue;}
    if(ch.type==='harbour'||ch.type==='waterfront'){mg.fillStyle=SEA_COL;mg.fillRect(ch.cx*CH,ch.cz*CH,CH,HALF-26);mg.fillStyle='#d8cdb8';mg.fillRect(ch.cx*CH,ch.cz*CH+HALF-26,CH,26+LOT);}  // Port Amber's quay
    else if(ch.type==='beach'||ch.type==='promenade'||ch.type==='terminal'){const wl=ch.type==='beach'?34:18;  // land, then sea from the waterline
      mg.fillStyle=ch.type==='beach'?'#e9d7a6':'#d8cdb8';mg.fillRect(ch.cx*CH,z0,CH,wl-ROADW);mg.fillStyle=SEA_COL;mg.fillRect(ch.cx*CH,ch.cz*CH+wl,CH,CH-wl);}
    else if(ch.cover){const [a,b,c,d]=ch.cover,ox=ch.cx*CH+HALF,oz=ch.cz*CH+HALF;mg.fillStyle=MAP_COLS[ch.type]||MAP_COLS.parkway;mg.fillRect(ox+a,oz+c,b-a,d-c);}  // parkway: grass over the removed streets
    else{mg.fillStyle=MAP_COLS[ch.type]||'#bdb5a6';mg.fillRect(x0,z0,LOT*2,LOT*2);}
    for(const [c,pts] of ch.paved){mg.fillStyle=c;mg.beginPath();pts.forEach(([x,z],i)=>i?mg.lineTo(x,z):mg.moveTo(x,z));mg.fill();}  // the airport's runways, taxiways and aprons
    // curvy lanes, drawn as thick road-coloured lines
    if(ch.lanes.length){mg.strokeStyle='#2f3238';mg.lineWidth=LANE_W;mg.lineCap='round';mg.lineJoin='round';
      for(const l of ch.lanes){mg.beginPath();l.forEach(([x,z],i)=>i?mg.lineTo(x,z):mg.moveTo(x,z));mg.stroke();}}
    if(ch.hwy.length){mg.strokeStyle='#2f3238';mg.lineCap='butt';mg.lineJoin='round';
      for(const l of ch.hwy){mg.lineWidth=l.w;mg.beginPath();l.p.forEach(([x,z],i)=>i?mg.lineTo(x,z):mg.moveTo(x,z));mg.stroke();}}  // highways and slip roads
    if(ch.rails.length){mg.strokeStyle='#6b6f78';mg.lineWidth=1.6;mg.lineCap='butt';for(const l of ch.rails){mg.beginPath();l.forEach(([x,z],i)=>i?mg.lineTo(x,z):mg.moveTo(x,z));mg.stroke();}}  // yard tracks
    mg.fillStyle='#867a6b';for(const b of ch.boxes)if(b[4]>6){if(!b.o){mg.fillRect(b[0],b[1],b[2]-b[0],b[3]-b[1]);continue;}
      const [x,z,c,s,hu,hv]=b.o;mg.beginPath();for(const [u,v] of [[-hu,-hv],[hu,-hv],[hu,hv],[-hu,hv]])mg.lineTo(x+u*c+v*s,z-u*s+v*c);mg.fill();}}  // (a turned box: World v2)
  if(v2m)v2OnMini(mg,F);  // (js/v2.js)
  nrdOnMini(mg,F);  // the new world's roads (js/nwroads.js)
  // rivers, and the streets that bridge them (js/river.js)
  mg.strokeStyle=SEA_COL;mg.lineCap='round';mg.lineJoin='round';
  for(const ch of chunks.values())for(const l of ch.river){if(!l.p)continue;mg.lineWidth=l.w;mg.beginPath();l.p.forEach(([x,z],i)=>i?mg.lineTo(x,z):mg.moveTo(x,z));mg.stroke();}
  mg.fillStyle='#2f3238';for(const ch of chunks.values())for(const l of ch.river)if(l.b)mg.fillRect(...l.b);
  planesOnMap(F);  // the airport's planes (js/planes.js)
  // the pier and funfair: the deck in wood, the wheel as a short bar, the carousel as a circle
  for(const T of TERMS)if(T.built&&Math.abs(F.x-T.x)<300&&Math.abs(F.z-T.z0)<300){const z0=Math.min(T.z0,T.z0+T.s*BERTH_V);mg.fillStyle='#cfc8b8';mg.fillRect(T.x-TERM_U,z0,TERM_U*2,BERTH_V);
    mg.fillStyle='#8fa3b5';mg.fillRect(T.x-32,Math.min(T.z0+T.s*6,T.z0+T.s*34),64,28);}  // the cruise terminals
  ferryOnMini(mg,F);  // the ferry jetties and ferries (js/ferry.js)
  if(nearPier(F.x,F.z)||Math.abs(F.x-PIER_X)<240&&F.z>COAST_Z-240){mg.fillStyle='#c9a77c';mg.fillRect(PIER_NECK[0],PIER_NECK[1],PIER_NECK[2]-PIER_NECK[0],PIER_NECK[3]-PIER_NECK[1]);
    mg.fillRect(PIER_FAIR[0],PIER_FAIR[1],PIER_FAIR[2]-PIER_FAIR[0],PIER_FAIR[3]-PIER_FAIR[1]);mg.fillStyle='#e8483c';mg.fillRect(WHEEL.x-WHEEL.R,WHEEL.z-2.5,WHEEL.R*2,5);
    mg.beginPath();mg.arc(CAROUSEL.x,CAROUSEL.z,CAROUSEL.R,0,7);mg.fill();}
  // shops: a dot in the shop's colour (green grocery, brown café, pink clothes)
  mg.strokeStyle='#fff6ea';mg.lineWidth=1.2;for(const ch of chunks.values())for(const d of ch.doors)if(d.shop&&Math.abs(d.x-F.x)<130&&Math.abs(d.z-F.z)<130){
    mg.fillStyle=SHOP_CSS[d.shop];mg.beginPath();mg.arc(d.x,d.z,5,0,7);mg.fill();mg.stroke();}
  // bus stops (a white square in the line's colour) and buses (longer, in the line's colour)
  for(const st of BUS_STOPS){if(Math.abs(st.shelter[0]-F.x)>130||Math.abs(st.shelter[1]-F.z)>130)continue;mg.fillStyle='#fff6ea';mg.fillRect(st.shelter[0]-3.5,st.shelter[1]-3.5,7,7);
    mg.fillStyle='#'+st.line.col.toString(16).padStart(6,'0');mg.fillRect(st.shelter[0]-2,st.shelter[1]-2,4,4);}
  mg.fillStyle='#ffffff';for(const c of traffic){if(c.bus)continue;mg.fillRect(c.obj.position.x-2,c.obj.position.z-2,4,4);}
  for(const c of BUSES){const q=c.obj.position;if(Math.abs(q.x-F.x)>130||Math.abs(q.z-F.z)>130)continue;mg.save();mg.translate(q.x,q.z);mg.rotate(-c.h);
    mg.fillStyle='#'+c.bus.line.col.toString(16).padStart(6,'0');mg.fillRect(-2.6,-6,5.2,12);mg.restore();}
  mg.fillStyle='#19b3a6';for(const c of freeCars){mg.beginPath();mg.arc(c.obj.position.x,c.obj.position.z,4,0,7);mg.fill();}
  if(TAXI.c&&!player.taxi){const q=TAXI.c.obj.position;mg.fillStyle='#f2c12e';mg.strokeStyle='#14171f';mg.lineWidth=1.5;mg.beginPath();mg.arc(q.x,q.z,5,0,7);mg.fill();mg.stroke();}  // (the taxi you called: js/taxi.js)
  // home: a blue house marker, kept on the map's rim when it's further away, so you can always find your way back
  {const hd=homeSpot()&&(NEW_WORLD||player.home==='coral'||v2Tile(Math.floor(F.x/CH),Math.floor(F.z/CH)))?homeSpot():HOME.door;  // (on the Sunset Islands, or once you've slept there: your house on Coral Key, js/v2coral.js)
  let hx=hd[0]-F.x,hz=hd[1]-F.z;const d=Math.hypot(hx,hz);if(d>98){hx*=98/d;hz*=98/d;}
   mg.save();mg.translate(F.x+hx,F.z+hz);mg.rotate(-cam.yaw);mg.scale(1.8,1.8);mg.fillStyle='#3f6fd9';mg.strokeStyle='#fff6ea';mg.lineWidth=1.5;  // (big enough to see at a glance)
   mg.beginPath();mg.arc(0,0,7,0,7);mg.fill();mg.stroke();mg.fillStyle='#fff6ea';
   mg.beginPath();mg.moveTo(0,-4.2);mg.lineTo(4,-0.6);mg.lineTo(2.6,-0.6);mg.lineTo(2.6,3.4);mg.lineTo(-2.6,3.4);mg.lineTo(-2.6,-0.6);mg.lineTo(-4,-0.6);mg.closePath();mg.fill();mg.restore();}
  const h=player.car?player.car.h:player.h;mg.translate(F.x,F.z);mg.rotate(-h);
  mg.fillStyle='#ff7a45';mg.strokeStyle='#14171f';mg.lineWidth=1.5;mg.beginPath();mg.moveTo(0,-9);mg.lineTo(6.5,7);mg.lineTo(0,3.5);mg.lineTo(-6.5,7);mg.closePath();mg.fill();mg.stroke();
  // N marker on the rim, pointing to world north (-z); it travels around the edge as the map turns
  const nr=W*0.4,nx=W/2+Math.sin(cam.yaw)*nr,ny=W/2-Math.cos(cam.yaw)*nr;
  mg.setTransform(1,0,0,1,0,0);mg.fillStyle='#14171f';mg.beginPath();mg.arc(nx,ny,W*0.075,0,7);mg.fill();
  mg.fillStyle='#fff6ea';mg.font=`800 ${Math.round(W*0.095)}px Rubik,sans-serif`;mg.textAlign='center';mg.textBaseline='middle';mg.fillText('N',nx,ny+W*0.005);
}
function updateHud(){
  const hrs=dayT*24,hh=Math.floor(hrs),mm=Math.floor((hrs-hh)*60);
  $('clock').textContent=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
  {const F=focus(),bx=Math.floor(F.x/CH),bz=Math.floor(F.z/CH),C=cityAt(bx,bz),I=islandAt(bx,bz)||v2Island(bx,bz),Ap=!C&&airportAt(bx,bz),nm=Ap?Ap.name:C?C.name:I?I.name:NEW_WORLD&&nwBadge(F.x,F.z);if(nm&&$('brand').textContent!==nm)$('brand').textContent=nm;}  // the city you're in (or an airport out of town), or the island (at sea: the last one; in the new world the settlement, island or sea, js/nwregion.js)
  $('mode').textContent=player.fly?nwFlyMode():player.cart?cartMode():player.boat?boatMode():player.heli?heliMode():player.train?trainMode():player.plane?flightMode():player.ship?(S=>S.name+' · '+(S.dock?'at '+S.dock.name+' · sails '+clockStr(S.depart):'to '+S.to.name+' · arrives '+clockStr(S.arrive)))(player.ship.S):player.taxi?taxiMode():player.bus?(player.bus.c.bus.line.inter?'Coach ':'Bus ')+player.bus.c.bus.line.name+' · '+(player.bus.c.bus.at?'at '+player.bus.c.bus.at.name:'next: '+((player.bus.c.bus.next||{}).name||'')):player.wheel?'Big wheel':player.car?player.car.T.name+' · '+Math.round(Math.abs(player.car.v)*3.6)+' km/h'+(player.car.ind?(player.car.ind===-1?' ◀':player.car.ind===1?' ▶':' ◀▶'):'')+(player.car.dmg>0.02?' · damage '+Math.round(player.car.dmg*100)+'%':'')+engineText(player.car)+(player.car.whT>0.3?' · wheelie '+player.car.whT.toFixed(1)+' s':'')+(player.car.T===CAR_TYPES.bus?' · '+(player.car.pax||0)+' passengers':''):(player.swim?swimMode():keys.ShiftLeft||keys.ShiftRight?'Running':'On foot')+(player.ticket?' · ticket: '+player.ticket.to+' '+clockStr(player.ticket.sail):'')+flightTicket()+railTicketText()+busTicketText()+taxiWaitText();
  $('stream').textContent=`Streaming ${chunks.size} blocks · ${traffic.length} cars · ${peds.filter(p=>p.ok).length+TF.people.length} people`;  // (and the people in Sunset Cay's town: js/v2folk.js)
  let near=false,text=coarse?'Tap Car to drive':'Press E to drive';
  const bp=boardablePlane(),ci=nearCheckIn();
  if(player.board){}  // (getting in or out: no hint meanwhile, js/carboard.js)
  else if(player.boat||nearBoat()){const t=boatHint(coarse?'Tap Car':'Press E');near=!!t;text=t||'';}  // (a boat at Sunset Cay's marina: js/v2boats.js)
  else if(player.cart){near=cartStopped();text=coarse?'Tap Car to get off':'Press E to get off';}  // (Azure Isle's shuttle: js/v2cart.js)
  else if(cartHint('E')){near=true;text=cartHint(coarse?'Tap Car':'Press E');}
  else if(safariHint('E')){near=true;text=safariHint(coarse?'Tap Car':'Press E');}  // (js/v2safari.js)
  else if(player.heli){near=player.heli.ground;text=coarse?'Tap Car to get out':'Press E to get out';}  // (js/helicopter.js)
  else if(nearHeli()){near=true;text=coarse?'Tap Car to fly the helicopter':'Press E to fly the helicopter';}
  else if(serviceHint(coarse?'Tap Car':'Press E')){near=true;text=serviceHint(coarse?'Tap Car':'Press E');}  // (at a café's table: js/v2service.js)
  else if(player.sit&&!player.ship){near=true;text=coarse?'Tap Car to stand up':'Press E to stand up';}  // (sitting on a bench: js/seats.js)
  else if(player.plane){near=player.plane.q.ph==='gate';text=coarse?'Tap Car to get off':'Press E to get off';}
  else if(bp){near=true;text=validFlight(bp.q)?(coarse?'Tap Car':'Press E')+' to board flight '+flightName(bp.q)+' to '+cityName(oth(bp.q.rt,bp.q.at)):bp.q?'You need a ticket for flight '+flightName(bp.q)+(bp.at==='PC'?' (check-in is downstairs)':' (the ticket desk is inside)'):'No plane at this gate right now';}
  else if(ci){near=true;text=checkInHint(ci,coarse?'Tap Car':'Press E');}
  else if(player.train){near=!!(player.train.metro?player.train.t.stand:player.train.t.stop);text=coarse?'Tap Car to get off':'Press E to get off';}
  else if(boardableTrain()){near=true;text=trainBoardHint(boardableTrain(),coarse?'Tap Car':'Press E');}
  else if(ntrBoardable()){near=true;text=ntrBoardHint(ntrBoardable(),coarse?'Tap Car':'Press E');}  // a new world train at your platform (js/nwtrains.js)
  else if(ntrTixAt()){near=true;text=(coarse?'Tap Car':'Press E')+' to buy a train ticket';}
  else if(boardableMetro()){near=true;text=mtBoardHint(boardableMetro(),coarse?'Tap Car':'Press E');}  // a metro train at your platform (js/metro.js)
  else if(nearRailCounter()||nearStationTickets()){near=true;text=(coarse?'Tap Car':'Press E')+' to buy a train ticket';}
  else if(nearGptGates()){near=true;text=player.railTicket?'Your ticket to '+player.railTicket.name+' opens the gates':'Ticket holders only beyond here: buy a ticket at the counters';}
  else if(wildGateHint()){near=true;text=wildGateHint();}  // (the safari park's turnstiles: js/v2wild.js)
  else if(liftHint(coarse?'Tap Car':'Press E')){near=true;text=liftHint(coarse?'Tap Car':'Press E');}  // (the hotel's lift: js/v2hotel.js)
  else if(thingHint('x')){near=true;text=thingHint(coarse?'Tap Car':'Press E');}  // (something to read or use, someone to talk to: js/v2things.js)
  else if(seaHint('x')){near=true;text=seaHint(coarse?'Tap Car':'Press E');}  // (a pearl or the chest under the sea: js/v2sea.js)
  else if(nearCounter()){near=true;text=counterHint(nearCounter(),coarse?'Tap Car':'Press E');}  // (a shop's counter on Sunset Cay: js/v2shops.js)
  else if(ferryHint()){near=true;text=ferryHint();}  // (on a jetty, or by a docked ferry's gate: js/ferry.js)
  else if(player.ship){near=!!player.ship.S.dock&&nearGangway();text=coarse?'Tap Car to go ashore':'Press E to go ashore';
    if(!near&&player.sit){near=true;text=coarse?'Tap Car to stand up':'Press E to stand up';}else if(!near&&!nearGangway()&&nearSeat()){near=true;text=coarse?'Tap Car to sit down':'Press E to sit down';}}  // (js/seats.js)
  else if(boardableShip()){near=true;const S=boardableShip();text=validTicket(S)?(coarse?'Tap Car':'Press E')+' to board the '+S.name+' to '+S.to.name:'You need a ticket: the ticket desk is inside';}
  else if(nearTicketDesk()){near=true;const T=nearTicketDesk();text=(coarse?'Tap Car':'Press E')+' to buy a ticket to '+T.dest+' ('+clockStr(nextSailing(sailNow()))+' sailing)';}
  else if(player.taxi){const c=player.taxi.c,go=c.taxi.ph==='go',stopped=Math.abs(c.v)<0.5;near=true;  // (on the way: N to skip the rest, js/taxi.js)
    text=(stopped?(coarse?'Tap Car':'Press E')+' to get out · ':'')+(c.taxi.cay?'N: where to?':go?(coarse?'Tap the map to skip the ride':'N: map, skip the rest of the ride'):'N to pick where to go');}  // (an islands' cab: js/v2taxi.js)
  else if(boardableTaxi()){near=true;text=coarse?'Tap Car to get in the taxi':'Press E to get in the taxi';}
  else if(player.bus){const b=player.bus.c.bus;near=!!b.at;text=coarse?'Tap Car to get off':'Press E to get off';
    if(onCoach()&&!b.at&&b.next){near=true;text=(coarse?'Tap Skip':'Press F')+' to skip to '+b.next.name;}}  // (js/intercity.js)
  else if(boardableBus()){near=true;const bb=boardableBus();text=bb.bus.line.inter?interBoardHint(bb,coarse?'Tap Car':'Press E'):coarse?'Tap Car to get on the bus':'Press E to get on the bus';}
  else if(nearDepotCounter()){near=true;text=(coarse?'Tap Car':'Press E')+' to buy a coach ticket';}
  else if(player.wheel){near=!player.wheel.leave;text=coarse?'Tap Car to get off at the bottom':'Press E to get off at the bottom';}
  else if(nearWheelGate()){near=true;text=coarse?'Tap Car to ride the big wheel':'Press E to ride the big wheel';}
  else if(player.inside){near=nearExit();text=coarse?'Tap Car to leave':'Press E to leave';
    if(!near&&nearLift()){near=true;const up=curInt.door.kind==='keep'?'climb to the battlements':'ride the lift up';text=coarse?'Tap Car to '+up:'Press E to '+up;}
    if(!near&&nearBed()){near=true;text=coarse?'Tap Car to sleep and save':'Press E to sleep and save';}}
  else if(player.deck){near=nearLift();text=coarse?'Tap Car to go down':'Press E to go down';}
  else if(!player.car&&playing()){if(nearPitchGate()){near=true;text=coarse?'Tap Car to open the gate':'Press E to open the gate';}  // (js/parklife.js)
    else if(nearDoor(player.x,player.z,1.4)){near=true;text=coarse?'Tap Car to go in':'Press E to go in';}
    else if(nearParkedBus()){near=true;text=nearParkedBus();}  // (a bus parked in a depot's yard: js/intercity.js)
    else for(const c of nearCars(player.x,player.z,7))if(!npcBusy(c)&&obbDist(player.x,player.z,c)<1.8){near=true;if(c.T===CAR_TYPES.bus)text=coarse?'Tap Car to drive the bus':'Press E to drive the bus';else if(c.T.bike)text=coarse?'Tap Car to ride':'Press E to ride';break;}
    if(!near&&nearSeat()){near=true;text=coarse?'Tap Car to sit down':'Press E to sit down';}}  // (a bench: js/seats.js)
  const hint=$('hint');hint.style.display=near&&playing()?'block':'none';hint.textContent=text;
  runBtn.textContent=player.car?'Brake':'Run';$('btnTaxi').textContent=onCoach()?'Skip':'Taxi';
}
export {map,mg,MAP_COLS,SEA_COL,SHOP_CSS,sizeMap,drawMap,updateHud};

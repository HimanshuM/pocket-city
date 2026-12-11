/* ---------- input ---------- */
import {$,clamp,coarse} from './util.js';
import {camera,canvas,renderer} from './renderer.js';
import {toggleWheelView} from './pier.js';
import {toggleShipView} from './cruise.js';
import {toggleTrainView} from './trains.js';
import {setIndicator} from './carparts.js';
import {toggleBusView} from './bus.js';
import {hailTaxi,taxiKey} from './taxi.js';
import {interSkip,onCoach} from './intercity.js';
import {interact,player} from './player.js';
import {look} from './camera.js';
import {BM,TK_AT,ctMenu,cycleCam,cyclePreset,cycleWeather,initAudio,muted,setMuted,showBigMap,showPhone,showSettings,
  ticketKey,togglePlaneView} from './index.js';  // (files loaded later: index.js runs every module in order)
const keys={};let started=false,dragging=false,hold=false;
const playing=()=>started&&$('intro').classList.contains('hidden')&&$('settings').classList.contains('hidden')&&!BM.open&&!TK_AT;  // (not with the big map or the flight tickets open)
const PREVENT=new Set(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
addEventListener('keydown',e=>{if(PREVENT.has(e.code))e.preventDefault();keys[e.code]=true;if(e.repeat)return;
  if(ticketKey(e)){keys[e.code]=false;return;}  // (the flight ticket menu is open: js/flights.js)
  if(taxiKey(e)){keys[e.code]=false;return;}  // (picking a taxi ride on the big map: js/taxi.js)
  if(e.code==='KeyC')hailTaxi();
  if(player.car&&playing()&&!e.repeat&&(e.code==='KeyZ'||e.code==='KeyX'||e.code==='KeyB'))setIndicator(player.car,e.code==='KeyZ'?-1:e.code==='KeyX'?1:2);  // indicators (js/carparts.js)
  if(e.code==='KeyF')interSkip();  // (on an intercity coach: skip to the next stop, js/intercity.js)
  if(e.code==='KeyE')interact();if(e.code==='KeyG'&&playing())cyclePreset();if(e.code==='KeyO'&&started)showSettings($('settings').classList.contains('hidden'));if(e.code==='KeyH'&&started)showIntro(!playing());if(e.code==='KeyM')setMuted(!muted);if(e.code==='KeyN'&&started&&$('intro').classList.contains('hidden')){if(!ctMenu())showBigMap(!BM.open);}if(e.code==='Escape'&&BM.open)showBigMap(false);if(e.code==='KeyV'&&playing()){if(player.train)toggleTrainView();else if(player.ship)toggleShipView();else if(player.plane)togglePlaneView();else if(player.bus)toggleBusView();else if(player.wheel)toggleWheelView();else if(!player.boat&&!player.heli)cycleCam();}if(e.code==='KeyR'&&playing())cycleWeather();if(e.code==='KeyP'&&playing())showPhone();initAudio();});
addEventListener('keyup',e=>{keys[e.code]=false;});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;hold=false;});
canvas.addEventListener('mousedown',()=>{dragging=true;if(playing()&&!coarse&&document.pointerLockElement!==canvas){try{const r=canvas.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch(err){}}});
addEventListener('mouseup',()=>{dragging=false;});
addEventListener('mousemove',e=>{if(!playing())return;if(document.pointerLockElement===canvas||dragging)look(e.movementX,e.movementY);});
const joy={id:null,x0:0,y0:0,x:0,y:0},lk={id:null,x:0,y:0},joyEl=$('joy'),knob=$('knob');
canvas.addEventListener('pointerdown',e=>{initAudio();if(e.pointerType==='mouse'||!playing())return;
  if(e.clientX<innerWidth*0.45&&joy.id===null){Object.assign(joy,{id:e.pointerId,x0:e.clientX,y0:e.clientY,x:0,y:0});joyEl.style.display='block';joyEl.style.left=e.clientX+'px';joyEl.style.top=e.clientY+'px';knob.style.transform='';}
  else if(lk.id===null)Object.assign(lk,{id:e.pointerId,x:e.clientX,y:e.clientY});});
addEventListener('pointermove',e=>{
  if(e.pointerId===joy.id){let dx=(e.clientX-joy.x0)/55,dy=(e.clientY-joy.y0)/55;const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}joy.x=dx;joy.y=dy;knob.style.transform=`translate(${dx*32}px,${dy*32}px)`;}
  else if(e.pointerId===lk.id){look((e.clientX-lk.x)*1.8,(e.clientY-lk.y)*1.4);lk.x=e.clientX;lk.y=e.clientY;}});
const endP=e=>{if(e.pointerId===joy.id){joy.id=null;joy.x=joy.y=0;joyEl.style.display='none';}if(e.pointerId===lk.id)lk.id=null;};
addEventListener('pointerup',endP);addEventListener('pointercancel',endP);
$('btnCar').addEventListener('pointerdown',e=>{e.preventDefault();interact();});
$('btnTaxi').addEventListener('pointerdown',e=>{e.preventDefault();initAudio();if(onCoach())interSkip();else hailTaxi();});  // (on a coach it skips to the next stop)
let hornHold=false;const hornBtn=$('btnHorn');hornBtn.addEventListener('pointerdown',e=>{e.preventDefault();initAudio();hornHold=true;});
['pointerup','pointercancel','pointerleave'].forEach(t=>hornBtn.addEventListener(t,()=>{hornHold=false;}));
const runBtn=$('btnRun');runBtn.addEventListener('pointerdown',e=>{e.preventDefault();hold=true;});
['pointerup','pointercancel','pointerleave'].forEach(t=>runBtn.addEventListener(t,()=>{hold=false;}));
function readInput(){
  if(!playing())return{x:0,y:0,run:false,jump:false,horn:false};
  let x=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),y=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
  if(joy.id!==null){x+=joy.x;y-=joy.y;}
  const touchRun=!player.car&&(hold||Math.hypot(joy.x,joy.y)>0.95);
  return{x:clamp(x,-1,1),y:clamp(y,-1,1),run:!!(keys.ShiftLeft||keys.ShiftRight||touchRun),jump:!!(keys.Space||(player.car&&hold)),horn:!!(keys.Digit2||keys.Numpad2||hornHold)};
}
function showIntro(show){$('intro').classList.toggle('hidden',!show);document.body.classList.toggle('playing',!show);
  if(show&&document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;}
$('go').addEventListener('click',()=>{initAudio();started=true;$('go').textContent='Back to the city';showIntro(false);
  if(!coarse){try{const r=canvas.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch(err){}}});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
export {keys,started,dragging,hold,playing,PREVENT,joy,lk,joyEl,knob,endP,hornHold,hornBtn,runBtn,readInput,showIntro};

/* ---------- settings: tune the detail so the game runs smoothly ---------- */
import {$,OPT,PRESETS,SETTINGS_KEY,setR} from './util.js';
import {fitShadowBias,renderer,sun,sunNear} from './renderer.js';
import {FAC_U,facadeMat,groundMat,propMat} from './textures.js';
import {disposeCar,traffic} from './cars.js';
import {addPed,crowdMat,peds} from './people.js';
import {BUSES} from './bus.js';
import {CAM_MODES,camMode,setCam,canDriveView,cameraChoice} from './camera.js';
import {keys,playing} from './input.js';
import {SD_U} from './surface.js';
import {grassMat} from './grass.js';
import {setSkyKey} from './skyline.js';
import {toast} from './save.js';
import {CAYT,NTF} from './index.js';  // (files loaded later: index.js runs every module in order)
// O (or the Settings button on the help card) opens the screen; G steps through the presets. Changes apply at once,
// with the game still running behind the screen, so you can watch the FPS counter while you try them. OPT (the
// values in use) and PRESETS live in js/util.js; everything is saved in localStorage.
const SET_ROWS=[
  ['scale','Resolution','How sharp the picture is. The biggest speed-up when lowered.',[[0.6,'60%'],[0.75,'75%'],[1,'100%'],[1.5,'Sharp']]],
  ['shadows','Shadows','Shadows from the sun. High adds sharp shadows close to you.',[[0,'Off'],[1,'Low'],[2,'High']]],
  ['bloom','Glow','Soft glow around bright lights.',[[false,'Off'],[true,'On']]],
  ['blur','Speed blur','Streaks when driving fast.',[[false,'Off'],[true,'On']]],
  ['lights','Night lights','How many lamps and headlights light up the world at night.',[[8,'Few'],[16,'Some'],[32,'Many']]],
  ['weather','Rain effects','Raindrops, splashes and tyre spray.',[[0,'Simple'],[1,'Full']]],
  ['dist','Draw distance','How far around you the city is built.',[[2,'Near'],[3,'Normal'],[4,'Far']]],
  ['traffic','Traffic','How many cars drive around.',[[14,'Light'],[22,'Normal'],[30,'Busy']]],
  ['crowd','Pedestrians','How many people walk around.',[[30,'Few'],[48,'Some'],[72,'Many']]],
  ['refl','Reflections','Controls car reflections and live rear and side mirrors in Driver view.',[[0,'Off'],[1,'Low'],[2,'High']]],
  ['detail','Surface detail','Grain and cracks on roads, paving joints, patchy grass; windows with depth and rooms behind them.',[[false,'Off'],[true,'On']]],
  ['plants','Plants','Leaves on the trees and bushes; tufts of grass and wild flowers near you on open ground.',[[0,'Plain'],[1,'Some'],[2,'Lush']]],
  ['film','Film look','Colours like a camera: soft highlights, richer colour. Costs one extra step a frame.',[[false,'Off'],[true,'On']]],
  ['skyline','Distant skyline','The far-off city beyond the streets around you.',[[false,'Off'],[true,'On']]],
  ['cam','Camera','V changes the view. Walking and driving distances are saved separately.',[[0,'Close'],[1,'Medium'],[2,'Far']]],
  ['fps','Show FPS','Frames per second, top left. About 30 or more feels smooth.',[[false,'Off'],[true,'On']]]];
const PRESET_NAMES={low:'Low',medium:'Medium',high:'High',custom:'Custom'};

// which preset the current values match, if any
function matchPreset(){for(const [k,p] of Object.entries(PRESETS))if(Object.keys(p).every(o=>OPT[o]===p[o]))return k;return 'custom';}
function saveSettings(){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(OPT));}catch(e){}}

// resolution and shadows (also at start)
let _shadowSize=0;
function applyRender(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,OPT.scale));renderer.setSize(innerWidth,innerHeight);
  const on=OPT.shadows>0,size=OPT.shadows>1?2048:1024;
  if(on&&size!==_shadowSize){
    // Keep the single-map preset near 11 cm per texel. High adds its own
    // close-up map, so its outer map can cover a larger area.
    const shadow=sun.shadow,extent=size===1024?56:90;
    shadow.mapSize.set(size,size);
    Object.assign(shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent});
    shadow.camera.updateProjectionMatrix();
    fitShadowBias(shadow);
    if(shadow.map){shadow.map.dispose();shadow.map=null;}
    _shadowSize=size;
  }
  sunNear.castShadow=on&&OPT.shadows>1;
  if(renderer.shadowMap.enabled!==on){renderer.shadowMap.enabled=on;sun.castShadow=on;[facadeMat,propMat,groundMat,crowdMat,grassMat].forEach(m=>m.needsUpdate=true);}
  SD_U.sdOn.value=FAC_U.fwOn.value=OPT.detail?1:0;SD_U.sdFol.value=OPT.plants?1:0;
  $('fps').style.display=OPT.fps?'':'none';
}
// the world: draw distance (the streaming fills in or drops blocks by itself), how many cars and people
function applyWorld(){
  setR(OPT.dist);setSkyKey('');  // (rebuild the skyline for the new distance)
  while(traffic.length-BUSES.length-CAYT.length-NTF.cars.length>OPT.traffic){const i=traffic.findLastIndex(c=>!c.bus&&!c.cay&&!c.nwt);disposeCar(traffic[i]);traffic.splice(i,1);}  // (buses stay)
  while(peds.length>OPT.crowd)peds.pop();while(peds.length<OPT.crowd)addPed();
}
function setOpt(key,val){if(key==='cam')setCam(val);else OPT[key]=val;OPT.preset=matchPreset();applyRender();applyWorld();saveSettings();drawSettings();}
function setPreset(name){Object.assign(OPT,PRESETS[name]);OPT.preset=name;applyRender();applyWorld();saveSettings();drawSettings();}
// G: Low -> Medium -> High -> Low
function cyclePreset(){const order=['low','medium','high'],i=order.indexOf(OPT.preset);setPreset(order[(i+1)%3]);toast('Graphics: '+PRESET_NAMES[OPT.preset]+' (O for settings)');}

// V adds Driver after Far when the player's cabin is available.
function cycleCam(){
  const count=CAM_MODES.length+(canDriveView()?1:0);
  setCam((cameraChoice()+1)%count);saveSettings();
  if(!$('settings').classList.contains('hidden'))drawSettings();
  const name=cameraChoice()===CAM_MODES.length?'Driver':camMode().name;
  toast('Camera: '+name+' (V to change)');
}

// the screen: a row of preset buttons, then one row per setting with a button for each choice
function drawSettings(){
  const pr=$('setPresets');pr.innerHTML='';
  for(const k of ['low','medium','high']){const b=document.createElement('button');b.textContent=PRESET_NAMES[k];b.className=OPT.preset===k?'on':'';b.onclick=()=>setPreset(k);pr.appendChild(b);}
  $('setPresetNote').textContent=OPT.preset==='custom'?'Custom: your own mix of settings.':'Low is the smoothest; High looks best.';
  const rows=$('setRows');rows.innerHTML='';
  for(const [key,label,help,choices] of SET_ROWS){
    const row=document.createElement('div');row.className='setrow';
    const driver=key==='cam'&&canDriveView();
    const hint=driver?'V changes the view. Your driving view is remembered across cars.':help;
    row.innerHTML=`<div><b>${label}</b><small>${hint}</small></div>`;const seg=document.createElement('div');seg.className='seg';
    const views=driver?[...choices,[CAM_MODES.length,'Driver']]:choices;
    const selected=key==='cam'?cameraChoice():OPT[key];
    for(const [v,t] of views){const b=document.createElement('button');b.textContent=t;b.className=selected===v?'on':'';b.onclick=()=>setOpt(key,v);seg.appendChild(b);}
    row.appendChild(seg);rows.appendChild(row);}
}
function showSettings(show){
  $('settings').classList.toggle('hidden',!show);
  if(show){drawSettings();if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;}
}
$('openSettings').addEventListener('click',()=>showSettings(true));
$('setDone').addEventListener('click',()=>showSettings(false));

// frames per second, averaged over half a second; and a one-time tip if the game is struggling
let _fpsN=0,_fpsT=0,fpsNow=60,_slowT=0,_slowTold=false;
function tickFps(rawDt){
  _fpsN++;_fpsT+=rawDt;if(_fpsT<0.5)return;
  fpsNow=_fpsN/_fpsT;_fpsN=0;_fpsT=0;if(OPT.fps)$('fps').textContent=Math.round(fpsNow)+' fps';
  if(!_slowTold&&playing()){_slowT=fpsNow<26?_slowT+0.5:0;
    if(_slowT>=12&&OPT.preset!=='low'){_slowTold=true;toast('Running slowly? Press O for settings (or G for a lower preset)');}}
}
applyRender();
export {SET_ROWS,PRESET_NAMES,matchPreset,saveSettings,_shadowSize,applyRender,applyWorld,setOpt,setPreset,cyclePreset,
  cycleCam,drawSettings,showSettings,_fpsN,_fpsT,fpsNow,_slowT,_slowTold,tickFps};

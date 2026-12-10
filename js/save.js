/* ---------- saving: sleep in your bed at home ---------- */
import {$} from './util.js';
import {CAR_TYPES} from './cars.js';
import {player} from './player.js';
import {dayT,setDayT} from './daynight.js';
import {curInt,fadeEl,fading,setFading} from './interiors.js';
// The game is saved in the browser (localStorage) when you sleep: the time of day, your car (the last one you
// drove: its type and colour) and which home you slept in (`home`: null your flat in Pocket City, HOME in
// js/landmarks.js; 'coral' your house on Coral Key, CK_HOME in js/v2coral.js). Next time you start, you're outside
// that home at that time, with your car waiting in its parking bay or on its drive.
const SAVE_KEY='pocketCity.save';
const nearBed=()=>!!(curInt&&curInt.bed&&Math.hypot(player.x-curInt.bed[0],player.z-curInt.bed[1])<1.6);
function saveGame(){
  const c=player.myCar;
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({v:1,t:dayT,car:c?{type:c.type,col:c.col}:null,home:player.home||null}));return true;}catch(e){return false;}
}
function loadGame(){
  try{const s=JSON.parse(localStorage.getItem(SAVE_KEY));return s&&s.v===1&&CAR_TYPES[s.car?s.car.type:'sedan']?s:null;}catch(e){return null;}
}
// a short message in the middle of the screen
let toastT=0;
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),3200);}
// sleep: fade out, sleep until 7:00 if it's evening or night (otherwise a 3-hour nap), save, wake up; where: which home's bed
function sleep(where=null){
  if(fading)return;player.home=where;setFading(true);fadeEl.classList.add('on');
  setTimeout(()=>{
    const h=dayT*24;setDayT(h>=19||h<6?7/24:(dayT+3/24)%1);
    const ok=saveGame(),hh=Math.floor(dayT*24),mm=Math.floor((dayT*24-hh)*60);
    setTimeout(()=>{fadeEl.classList.remove('on');setTimeout(()=>{setFading(false);},350);
      toast(ok?`Slept until ${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')} · Game saved`:'Could not save (browser storage is blocked)');},900);},400);
}
export {SAVE_KEY,nearBed,saveGame,loadGame,toastT,toast,sleep};

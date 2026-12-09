/* ---------- globals: every module's names on window, for the browser console and tests ---------- */
// e.g. renderer.info.render.calls or groundY(x, z) typed in the console. Live: each reads the module's current value.
// Only for poking at the game by hand: game code imports what it uses instead.
import * as ALL from './index.js';
// (after a moment: in the built bundle the list of names only exists once every module has run)
setTimeout(()=>{
  for(const k of Object.keys(ALL)){const d=Object.getOwnPropertyDescriptor(window,k);if(d&&!d.configurable)continue;
    try{Object.defineProperty(window,k,{get:()=>ALL[k],set:()=>{throw new Error(k+' is a module binding: assign it in its own file');},configurable:true});}catch(e){}}},0);

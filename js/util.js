/* ---------- shared helpers and constants ---------- */
const $ = id => document.getElementById(id);
const coarse = matchMedia('(pointer:coarse)').matches;
if (coarse) document.body.classList.add('coarse');

/* ---------- world constants ---------- */
const CH = 80, HALF = 40, ROADW = 6, LOT = 34, BLD = 30;  // chunk size, road half-width, lot half-size, building zone
const COAST_CZ = 4, COAST_Z = COAST_CZ*CH + HALF - LOT;  // shore block row (seaside road along its north edge); shore surfaces start at z = COAST_Z
// Port Amber, the city across the sea (js/port.js): block row FAR_CZ is its quay (its seaside road along the row's
// south edge), and its island goes on south from there. (Which blocks are land: js/worldplan.js.)
const FAR_CZ = 44, FAR_Z = FAR_CZ*CH + HALF - 26;
// the player's settings (the screen is in js/settings.js): read here, because some are needed while the game loads.
// PRESETS are the Low / Medium / High starting points; OPT is what's in use (saved in localStorage)
const SETTINGS_KEY='pocketCity.settings';
const PRESETS={
  low:   {scale:0.75,shadows:0,bloom:false,blur:false,lights:8, weather:0,dist:2,traffic:14,crowd:30,skyline:true,refl:0,film:false,detail:false,plants:0},
  medium:{scale:1,   shadows:1,bloom:false,blur:true, lights:16,weather:0,dist:3,traffic:22,crowd:48,skyline:true,refl:1,film:true,detail:true,plants:1},
  high:  {scale:1.5, shadows:2,bloom:true, blur:true, lights:32,weather:1,dist:3,traffic:30,crowd:72,skyline:true,refl:2,film:true,detail:true,plants:2}};
// (a setting the saved ones don't have yet, because it's newer than they are, takes its value from their preset;
// fps and cam, how closely the camera follows (js/camera.js), belong to no preset)
const OPT=(()=>{let s={};try{s=JSON.parse(localStorage.getItem(SETTINGS_KEY))||{};}catch(e){}
  return Object.assign({preset:coarse?'low':'high',fps:false,cam:0},PRESETS[s.preset]||PRESETS[coarse?'low':'high'],s);})();
// Which world (docs/new-world-build.md, step G2): the old grid world, or the new world of four big islands being
// built (for now only the Sunset Islands in an empty sea). ?world=new or ?world=old in the address bar chooses and is
// remembered (localStorage); pocketCity.setWorld('new' | 'old') in the console switches and reloads. Old by default.
const WORLD_KEY='pocketCity.world';
const NEW_WORLD=(()=>{let w=null;try{w=new URLSearchParams(location.search).get('world');
  if(w==='new'||w==='old')localStorage.setItem(WORLD_KEY,w);else w=localStorage.getItem(WORLD_KEY);}catch(e){}return w==='new';})();
const OLD_WORLD=!NEW_WORLD;
let R = OPT.dist;                  // stream radius in chunks (3 = 7x7 around you); the 'Draw distance' setting
const SEED = 20261127, DAY_LEN = 1440;  // seconds per in-game day: 1 game minute = 1 real second, as in classic GTA
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const wrapA=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
function hash2(x,z){let h=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(SEED,1442695041);h=Math.imul(h^(h>>>13),1274126177);return(h^(h>>>16))>>>0;}
function rng(s){let a=s>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
const R0 = rng((Date.now()&0xffffff)+1);
const pick=(arr,r)=>arr[(r()*arr.length)|0];
function shade(c,k){const f=v=>Math.min(255,v*k)|0;return f((c>>16)&255)<<16|f((c>>8)&255)<<8|f(c&255);}
const BCOLS=[0xe8d5b5,0xd99a6c,0xc9d6df,0xb8c4a8,0xe6b8a2,0xf1e3c6,0xa9b8c9,0xd4a5a5,0xcfc2e0,0xf0c987];
const AWN=[0xe8483c,0x2f8f83,0xf2b33d,0x3f6fd9,0xffffff];
const GREENS=[0x5c9e48,0x4f8f3f,0x6aab4f,0x7cb85a];
const GLASS_COLS=[0xc4d6e6,0xb3c9da,0xd2dce6,0xbcc8d2,0xa8bfd0,0xd6dde3], BRICK_COLS=[0xc0705a,0xb5604a,0xa85a48,0xc98a6a,0x9c5c4c,0xd09a7a];
const HOUSE_COLS=[0xf3e7d3,0xe9c9a8,0xcfe0e8,0xf1d6d6,0xd8e4c8,0xf5e1a4,0xe0d4ec,0xfbf8f2], ROOF_COLS=[0x9c4a3a,0x6e4b3a,0x4a5563,0x7a3f3f,0x5b6b4a];
// Port Amber's warm colours: whitewash, ochre, apricot, salmon, pale blue, and terracotta roofs
const WARM_COLS=[0xfbf4e6,0xf6cf6e,0xf0a860,0xec8f72,0xf9e08e,0xe07a58,0xa8dcc4,0x9cc8ec,0xf3aeb0,0xfff6e8], TERRA_COLS=[0xb5532f,0xc0643a,0xa8492c,0x9c5236,0xb8603e];
// Kingsford's: brick, sandstone and stone grey, with slate roofs
const NORTH_COLS=[0xd8c3a0,0xc9a27e,0xe2d6c0,0xb9a487,0xa9b2b8,0xd6cfc2,0xc2b49a], NORTH_HOUSE=[0xc98a6a,0xb5604a,0xd8c3a0,0xe6dccb,0xc0705a,0xa85a48,0xd9cbb0], SLATE_COLS=[0x3e444c,0x4a5160,0x535a63,0x5c4a42];
// Linden's (a garden city): pastel houses with green-grey roofs, light buildings
const GARDEN_HOUSE=[0xf4efe4,0xdfe8d2,0xcfe3e0,0xe8dccf,0xf2e6c9,0xd9d4e8,0xe4efe6], GARDEN_ROOF=[0x55705a,0x4a5d6b,0x6b7b5c,0x5e5a52,0x7d8c8a], GARDEN_COLS=[0xe9e4da,0xdde3d6,0xd2dbdf,0xece2cf,0xc9d1c4,0xe3e8e0];
// Brightwater's (modern): white, pale blue and grey, dark roofs
const MODERN_HOUSE=[0xffffff,0xe6edf2,0xd2dde6,0xf1f1ec,0xc8d4dc,0xb9c7d3], MODERN_ROOF=[0x3a4450,0x2f3640,0x55606b,0x4a5a68], MODERN_COLS=[0xf4f6f7,0xdfe6ec,0xc5d2dc,0xe9edf0,0xaab9c6,0xd8dcd6];
// a city's palette (CITIES in js/worldplan.js): house, roof and building colours, and the facade styles of shorter
// buildings (fac) and towers over 12 floors (tall)
const PALS={
  std:  {house:HOUSE_COLS,roof:ROOF_COLS,b:BCOLS,fac:['brick','brick','classic','classic','ribbon','deco'],tall:['glass','glass','deco','classic']},
  warm: {house:WARM_COLS,roof:TERRA_COLS,b:WARM_COLS,fac:['classic','classic','deco','classic','ribbon','deco'],tall:['glass','glass','deco','classic']},
  north:{house:NORTH_HOUSE,roof:SLATE_COLS,b:NORTH_COLS,fac:['brick','brick','brick','classic','deco','ribbon'],tall:['deco','deco','classic','glass','brick']},
  garden:{house:GARDEN_HOUSE,roof:GARDEN_ROOF,b:GARDEN_COLS,fac:['classic','ribbon','classic','house','deco','ribbon'],tall:['glass','ribbon','deco','glass']},
  rich: {house:[0xf6f1e6,0xefe6d2,0xe9dfca,0xf3ede4,0xe2d8c6,0xf7f4ee],roof:[0x3f4650,0x4b4f58,0x5b4b42,0xa65a3e,0x394049],b:[0xf6f1e6,0xefe6d2,0xe9dfca],fac:['classic'],tall:['glass']},
  modern:{house:MODERN_HOUSE,roof:MODERN_ROOF,b:MODERN_COLS,fac:['ribbon','glass','ribbon','classic','glass','deco'],tall:['glass','glass','glass','ribbon']}};
// the palettes block generators pick from: makeChunk switches them for the block it's building
let HOUSE_PAL=HOUSE_COLS, ROOF_PAL=ROOF_COLS, B_PAL=BCOLS, FAC_PAL=PALS.std.fac, TALL_PAL=PALS.std.tall;
const IND_COLS=[0x9aa3ab,0xb7a58a,0x7d8a96,0xa15c3e,0xc9c3b6], CONT_COLS=[0xc0392b,0x2e6da4,0x3f8f5a,0xd98e04,0x8e44ad,0x7f8c8d];
const CAR_COLS=[0xd94141,0x3f7fd9,0xf2f2f2,0x2b2d33,0xf2b33d,0x3fae6a,0x8a5cd6,0xa7b1bc,0xe86f2d,0x1f4d7a];
const SKINS=[0xf1c9a5,0xd9a77e,0xa87554,0x7a4f35,0xe8b996], HAIRS=[0x2b1d14,0x5a3a22,0x111111,0xc9a15a,0x8a8a8a];
const SHIRTS=[0x3f7fd9,0xe8483c,0x2f8f83,0xf2b33d,0xffffff,0x8a5cd6,0x333a45,0x7cb85a], PANTS=[0x2d3a55,0x3a3a3a,0x6b5a45,0x1f2a44,0x8a8a8a];
function setB_PAL(v){return B_PAL=v;}  // (other files can't assign an import: they call this)
function setFAC_PAL(v){return FAC_PAL=v;}  // (other files can't assign an import: they call this)
function setHOUSE_PAL(v){return HOUSE_PAL=v;}  // (other files can't assign an import: they call this)
function setR(v){return R=v;}  // (other files can't assign an import: they call this)
function setROOF_PAL(v){return ROOF_PAL=v;}  // (other files can't assign an import: they call this)
function setTALL_PAL(v){return TALL_PAL=v;}  // (other files can't assign an import: they call this)
export {WORLD_KEY,NEW_WORLD,OLD_WORLD,$,coarse,CH,HALF,ROADW,LOT,BLD,COAST_CZ,COAST_Z,FAR_CZ,FAR_Z,SETTINGS_KEY,PRESETS,OPT,R,SEED,DAY_LEN,clamp,
  lerp,smooth,wrapA,hash2,rng,R0,pick,shade,BCOLS,AWN,GREENS,GLASS_COLS,BRICK_COLS,HOUSE_COLS,ROOF_COLS,WARM_COLS,
  TERRA_COLS,NORTH_COLS,NORTH_HOUSE,SLATE_COLS,GARDEN_HOUSE,GARDEN_ROOF,GARDEN_COLS,MODERN_HOUSE,MODERN_ROOF,
  MODERN_COLS,PALS,HOUSE_PAL,ROOF_PAL,B_PAL,FAC_PAL,TALL_PAL,IND_COLS,CONT_COLS,CAR_COLS,SKINS,HAIRS,SHIRTS,PANTS,
  setHOUSE_PAL,setROOF_PAL,setB_PAL,setFAC_PAL,setTALL_PAL,setR};

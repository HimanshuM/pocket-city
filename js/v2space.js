/* ---------- world v2: spaces (places with floors, ceilings and insides) ---------- */
import {player} from './player.js';
// Every place on Sunset Cay you can go into (the tunnel, the shops with their upstairs and cellars, the hotel and its
// basements, the castle's tower and passages, the lighthouse) registers itself here once, with addSpace, and the rest
// of the game asks through these functions instead of asking each place in turn:
//   floor(x, z, y)    the floor under someone whose feet are at y (or null); it replaces the ground when it's
//                     higher, or when down(x, z, f, y) says so (a floor below the ground: a cellar, a car park)
//   ceil(x, z, y)     the ceiling over (x, z) for someone on the floor at y (the camera stays under it)
//   indoor(x, z, y)   under a roof: no rain, the camera closer
//   under(x, z, y)    under the ground: no sun, no sea drawn
//   tight(x, z, y)    a tight spot for the camera (close up, first person when there's no room; indoor and under
//                     count already)
//   cam(x, y, z)      a point the camera can't be at, for shapes the solid boxes don't cover (spiral stairs, a roof)
// Each is optional. A new place: build it, then addSpace({...}) at the end of its file, and it works with walking,
// the camera, the rain, the light and the sea at once.
const SPACES=[];
function addSpace(S){SPACES.push(S);return S;}
function spaceFloor(x,z,y,g){for(const S of SPACES){if(!S.floor)continue;const f=S.floor(x,z,y);if(f!==null&&(f>g||S.down&&S.down(x,z,f,y)))g=f;}return g;}
function spaceCeil(x,z,y){for(const S of SPACES){if(!S.ceil)continue;const c=S.ceil(x,z,y);if(c!==null)return c;}return null;}
function spaceIndoor(x,z,y){for(const S of SPACES)if(S.indoor&&S.indoor(x,z,y))return true;return false;}
function spaceUnder(x,z,y){for(const S of SPACES)if(S.under&&S.under(x,z,y))return true;return false;}
function spaceTight(x,z,y){for(const S of SPACES)if(S.tight&&S.tight(x,z,y))return true;return spaceIndoor(x,z,y)||spaceUnder(x,z,y);}
function spaceCam(x,y,z){for(const S of SPACES)if(S.cam&&S.cam(x,y,z))return true;return false;}
// the old names, still used round the game
const v2Indoor=(x,z,y=player.y)=>spaceIndoor(x,z,y);
const v2Ceil=spaceCeil;
export {SPACES,addSpace,spaceFloor,spaceCeil,spaceIndoor,spaceUnder,spaceTight,spaceCam,v2Indoor,v2Ceil};

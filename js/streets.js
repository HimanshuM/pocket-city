/* ---------- street names ---------- */
import {LOT} from './util.js';
import {cityAt,isLand,roadLand} from './worldplan.js';
import {AGLYPH,CUSTOM,airportAt,castleNode,districtAt,gptAt,kerbX,parkwayAt,roadOpen} from './index.js';  // (files loaded later: index.js runs every module in order)
// The grid streets of the five cities (not the towns or the country roads) are named from each city's middle, like
// a grid city: the streets running east-west are numbered by how many blocks north or south of the middle they are
// (1 North, 2 North, ..., 1 South, ...), the ones running north-south east or west of it (1 East, ..., 1 West), and
// the two through the middle have the city's own names (CITY_ST). A junction is named by its two streets,
// east-west first: "3 North & 2 East". A few numbered streets have names instead (CITY_NAMED), without changing
// the others' numbers. Each city counts from its own middle: the grid junction nearest its `c`.
// Used by the bus stops (js/bus.js), taxi destinations (js/taxi.js), the big map (js/worldmap.js) and the green
// name signs on a lamp post at every city junction (drawStreetSigns, from makeChunk).
const CITY_ST={  // [east-west, north-south, and the same as they're written on the signs]
  pocket:['Main Street','Pier Avenue','MAIN ST','PIER AVE'],
  amber:['Quay Street','Amber Avenue','QUAY ST','AMBER AVE'],
  kings:['Market Street','Kings Road','MARKET ST','KINGS RD'],
  linden:['Garden Row','Lind Avenue','GARDEN ROW','LIND AVE'],
  bright:['Sun Street','Glass Avenue','SUN ST','GLASS AVE']};
// a few numbered streets have names instead, by their number (the others keep theirs: naming 2 North doesn't move 3 North)
const CITY_NAMED={  // number: [name, as written on the signs]
  pocket:{'4 South':['Seafront Road','SEAFRONT RD'],'2 North':['Stadium Way','STADIUM WAY'],'2 East':['Tower Street','TOWER ST'],  // (the coast road; past the stadium; beside Pocket Tower)
    '1 West':['Hall Street','HALL ST'],'7 East':['Station Road','STATION RD'],'6 North':['Elm Street','ELM ST'],'5 West':['Rose Lane','ROSE LN']},  // (behind City Hall; along Grand Pocket Terminus)
  amber:{'3 North':['Harbour Road','HARBOUR RD'],'2 East':['Lemon Street','LEMON ST'],'2 West':['Olive Street','OLIVE ST'],'3 South':['Vine Street','VINE ST']},  // (the quay road)
  kings:{'4 West':['Riverside','RIVERSIDE'],'3 North':['Abbey Road','ABBEY RD'],'2 South':['Wool Street','WOOL ST'],'3 East':['Mill Lane','MILL LN'],'5 North':['Guild Street','GUILD ST']},  // (along the Serpentine)
  linden:{'1 North':['Willow Walk','WILLOW WALK'],'3 West':['Orchard Road','ORCHARD RD'],'2 East':['Blossom Street','BLOSSOM ST'],'3 South':['Fern Road','FERN RD'],'5 North':['Meadow Lane','MEADOW LN']},  // (beside the River Lind)
  bright:{'2 East':['Skyline Avenue','SKYLINE AVE'],'3 North':['Lumen Street','LUMEN ST'],'4 South':['Harbour Way','HARBOUR WAY'],'5 West':['Crystal Row','CRYSTAL ROW'],'6 East':['Bay Street','BAY ST']}};
const stCity=(cx,cz)=>{const C=cityAt(cx,cz);return C&&!C.town&&CITY_ST[C.id]?C:null;};
const stMid=C=>C._mid||(C._mid=[Math.round(C.c[0]),Math.round(C.c[1])]);
// the name of city C's street along grid line `line` (ax 'x': the east-west street at z = line·CH; 'z': the
// north-south one at x = line·CH); sign: as written on a sign (capitals, short)
function lineName(C,ax,line,sign){
  const m=stMid(C),n=line-m[ax==='x'?1:0],N=CITY_ST[C.id];
  if(!n)return N[(ax==='x'?0:1)+(sign?2:0)];
  const t=Math.abs(n)+' '+(ax==='x'?n<0?'North':'South':n>0?'East':'West'),nm=(CITY_NAMED[C.id]||{})[t];  // (named instead of numbered)
  return nm?nm[sign?1:0]:sign?t.toUpperCase():t;}
// the city a street piece belongs to (the piece from node (nx, nz) one block along ax): a city on either side of it
const segCity=(nx,nz,ax)=>ax==='x'?stCity(nx,nz-1)||stCity(nx,nz):stCity(nx-1,nz)||stCity(nx,nz);
const streetName=(nx,nz,ax,sign)=>{const C=segCity(nx,nz,ax);return C?lineName(C,ax,ax==='x'?nz:nx,sign):null;};
// a junction's city (a city block at any of its corners) and name, or null
const junctionCity=(nx,nz)=>stCity(nx,nz)||stCity(nx-1,nz)||stCity(nx,nz-1)||stCity(nx-1,nz-1);
function junctionName(nx,nz){const C=junctionCity(nx,nz);return C?lineName(C,'x',nz)+' & '+lineName(C,'z',nx):null;}

/* ---- the signs: two green blades (one per street, each along its street, the name on both faces) on one of a
   junction's corner lamp posts, above the traffic lights. A junction's sign is on the first of its corners (south-east,
   south-west, north-east, north-west of it) whose block has corner lamps, so each junction gets one. The blades are in
   the block's prop mesh and the white letters (AGLYPH, js/airport.js) in its glow mesh: no extra draw calls. */
const SIGN_C=0.055,SIGN_GREEN=0x1d6b3c;  // letter cell size (m), blade colour
// does block (cx, cz) put lamps on its corners (makeChunk)?
function cornerLamps(cx,cz){if(CUSTOM[cx+','+cz])return true;
  return isLand(cx,cz)&&!airportAt(cx,cz)&&!gptAt(cx,cz)&&!parkwayAt(cx,cz)&&districtAt(cx,cz)!=='country';}
// one blade, its middle at (x, y bottom, z), along ax
function signBlade(k,str,x,y,z,ax){
  const c=SIGN_C,cols=str.length*4-1,L=(cols+3)*c,H=8*c,T=0.05;
  k.P.box(x,y,z,ax==='x'?L:T,H,ax==='x'?T:L,SIGN_GREEN);
  for(const s of [-1,1]){const nx=ax==='x'?0:s,nz=ax==='x'?s:0,rx=nz,rz=-nx,off=T/2+0.004;  // (the face toward (nx, nz); right as you read it)
    let a=-cols*c/2;
    for(const ch of str){const g=AGLYPH[ch];
      if(g)for(let r=0;r<5;r++){let run=-1;for(let col=0;col<=3;col++){const on=col<3&&g[r*3+col]==='1';  // (each row's runs of cells as one box)
          if(on&&run<0)run=col;if(!on&&run>=0){const m=a+(run+col)/2*c,len=(col-run)*c;
            k.G.box(x+rx*m+nx*off,y+H-1.5*c-(r+1)*c,z+rz*m+nz*off,rx?len:0.008,c,rz?len:0.008,0xffffff);run=-1;}}}
      a+=4*c;}}
  return L;}
function drawStreetSigns(k,cx,cz){
  for(const sx of [-1,1])for(const sz of [-1,1]){const nx=cx+(sx>0?1:0),nz=cz+(sz>0?1:0);
    if(castleNode(nx,nz))continue;const C=junctionCity(nx,nz);if(!C)continue;
    const own=[[nx,nz],[nx-1,nz],[nx,nz-1],[nx-1,nz-1]].find(([a,b])=>cornerLamps(a,b));if(!own||own[0]!==cx||own[1]!==cz)continue;
    const open=(a,b)=>roadLand([nx,nz],[a,b])&&roadOpen([nx,nz],[a,b]),lx=sx*(kerbX(cx,cz,sx)-1.2),lz=sz*(LOT-1.2);  // (the lamp; the junction is toward (sx, sz))
    if(open(1,0)||open(-1,0)){const t=lineName(C,'x',nz,true),L=(t.length*4+2)*SIGN_C;signBlade(k,t,lx+sx*(L/2+0.13),4.45,lz,'x');}
    if(open(0,1)||open(0,-1)){const t=lineName(C,'z',nx,true),L=(t.length*4+2)*SIGN_C;signBlade(k,t,lx,4.95,lz+sz*(L/2+0.13),'z');}}}
export {CITY_ST,CITY_NAMED,stCity,stMid,lineName,segCity,streetName,junctionCity,junctionName,SIGN_C,SIGN_GREEN,
  cornerLamps,signBlade,drawStreetSigns};

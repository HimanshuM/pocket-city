/* ---------- new world maps and getting about ---------- */
import {NEW_WORLD,clamp} from './util.js';
import {NW,nwPlaces} from './nwplan.js';
import {NWW,nwDist,nwFlags,nwMapImage} from './nwworld.js';
import {camera} from './renderer.js';
import {groundY} from './world.js';
import {cam,player} from './player.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {fadeSwap} from './interiors.js';
import {NWK_NAMES,NWR_NAMES,NWWAT,nwWaterAt} from './nwwater.js';
import {NWL_SPOTS,nwH} from './nwland.js';
import {nrdOnMap} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step L5 of docs/new-world-build.md (2026-12-14): the maps and getting about the new world for testing.
   The big map (N): the land as before (nwOnMap, js/nwworld.js: the arrays' colours shaded by the relief), and over it
   (nwMapLayer) the lakes and rivers as built (js/nwwater.js), the names: islands and seas from afar, cities always,
   towns, peaks and lakes nearer, villages, rivers and viewpoints close up. The minimap: the same picture under the
   loaded tiles (nwMiniBack), so it's never blank at its edge.
   Getting about (console): pocketCity.place('Ashby') jumps to any named place on the plan (cities, towns, villages,
   airports, peaks, landmarks, viewpoints, lakes, rivers, islands, dive sites and the test spots), on foot on dry land
   near it; pocketCity.places('ash') lists names; pocketCity.fly() a debug fly-over: you're a camera, flying where you
   look (W/S, A/D sideways, Space up, Shift six times faster), the world streaming in under you; fly() again lands you. */

// --- the big map
function nwMapLayer(g,ox,oz,s){if(!NEW_WORLD||!NWW.ready)return;const d=BM.dpr,z=s/d;  // (z: css pixels a metre)
  // lakes and rivers as built
  if(NWWAT.ready){g.fillStyle='#4f8fbf';for(const L of NWWAT.lakes){g.beginPath();L.P.forEach(([x,zz],i)=>i?g.lineTo(bmX(x+ox),bmZ(zz+oz)):g.moveTo(bmX(x+ox),bmZ(zz+oz)));g.closePath();g.fill();}
    g.strokeStyle='#4f8fbf';g.lineCap='round';g.lineJoin='round';
    for(const R of NWWAT.rivers){g.lineWidth=Math.max(1.1*d,2*R.W[R.W.length>>1]*s);g.beginPath();const st=Math.max(1,Math.round(6/(z*10)));
      R.pts.forEach(([x,zz],i)=>{if(i%st&&i<R.pts.length-1)return;i?g.lineTo(bmX(x+ox),bmZ(zz+oz)):g.moveTo(bmX(x+ox),bmZ(zz+oz));});g.stroke();}}
  nrdOnMap(g,ox,oz,s);  // the roads as built (js/nwroads.js)
  const at=(mx,my)=>{const [x,zz]=NW.toWorld(mx,my);return [bmX(x+ox),bmZ(zz+oz)];};
  // seas and islands from afar
  if(z<0.08)for(const S of NW.SEAS){const [px,pz]=at(S[1],S[2]);bmLabel(g,S[0],px,pz,S[4]?11:13,'italic 700','#1d4f78');}
  if(z<0.05)for(const I of NW.ISLES)if(I.name&&I.lab){const [px,pz]=at(I.lab[0],I.lab[1]);bmLabel(g,I.name,px,pz,15,'800','rgba(20,23,31,.62)');}
  // peaks
  if(z>0.025)for(const P of NW.PEAKS){const [px,pz]=at(P[2],P[3]);g.fillStyle='#5a4632';g.beginPath();g.moveTo(px,pz-6*d);g.lineTo(px+5*d,pz+3*d);g.lineTo(px-5*d,pz+3*d);g.closePath();g.fill();
    bmLabel(g,z>0.06?P[0]+' '+P[1]:P[0],px,pz+12*d,10,'600','#4a3a28');}
  // lakes' and rivers' names
  if(z>0.04&&NWWAT.ready){for(const L of NWWAT.lakes){const n=NWK_NAMES[L.k];if(n)bmLabel(g,n,bmX(L.cx+ox),bmZ(L.cz+oz),11,'italic 600','#1d4f78');}
    for(const R of NWWAT.rivers){const n=NWR_NAMES[R.k];if(!n)continue;const [x,zz]=R.pts[R.pts.length>>1];bmLabel(g,n,bmX(x+ox)+8*d,bmZ(zz+oz),11,'italic 600','#1d4f78','left');}}
  // viewpoints close up
  if(z>0.12)for(const V of NW.VIEWS){const [px,pz]=at(V[1],V[2]);g.fillStyle='#ff7a45';g.beginPath();g.arc(px,pz,3*d,0,7);g.fill();bmLabel(g,V[0],px,pz+12*d,10,'600','#5a2a14');}
  // settlements: cities always, towns and villages as there's room
  const dot=(px,pz,r,col)=>{g.fillStyle=col;g.strokeStyle='#fff';g.lineWidth=1.5*d;g.beginPath();g.arc(px,pz,r*d,0,7);g.fill();g.stroke();};
  if(z>0.08)for(const p of nwPlaces('villages')){const px=bmX(p.x+ox),pz=bmZ(p.z+oz);dot(px,pz,2.5,'#7a6a58');bmLabel(g,p.name,px,pz-10*d,10,'600','#3a3226');}
  if(z>0.022)for(const p of nwPlaces('towns')){const px=bmX(p.x+ox),pz=bmZ(p.z+oz);dot(px,pz,3.5,'#5a4a3a');bmLabel(g,p.name,px,pz-12*d,12,'700','#14171f');}
  for(const p of nwPlaces('cities')){const px=bmX(p.x+ox),pz=bmZ(p.z+oz);dot(px,pz,5,'#c0392b');bmLabel(g,p.name,px,pz-14*d,z<0.03?13:16,'800','#14171f');}}

// --- the minimap: the map's picture under the loaded tiles (mg is in world metres there: js/hud.js)
function nwMiniBack(mg){if(!NEW_WORLD||!NWW.ready)return;mg.imageSmoothingEnabled=true;mg.drawImage(nwMapImage(),-NW.MX0*1000,-NW.MY0*1000,NW.KW*1000,NW.KH*1000);}

// --- places by name (console: pocketCity.place(name), pocketCity.places(part))
let _npl=null;
function nwPlaceList(){if(_npl)return _npl;const L=[],w=(name,kind,mx,my)=>{const [x,z]=NW.toWorld(mx,my);L.push({name,kind,x:Math.round(x),z:Math.round(z)});};
  for(const k of ['cities','towns','villages','airports'])for(const p of nwPlaces(k))L.push({name:p.name+(k==='airports'?' Airport':''),kind:k.replace(/s$/,'').replace('citie','city').replace('village','village'),x:p.x,z:p.z});
  for(const P of NW.PEAKS)w(P[0],'peak',P[2],P[3]);for(const M of NW.MARKS)w(M[0],'landmark',M[1],M[2]);for(const V of NW.VIEWS)w(V[0],'viewpoint',V[1],V[2]);
  for(const D of NW.DIVES)w(D[0],'dive',D[1],D[2]);for(const I of NW.ISLES)if(I.name&&I.lab)w(I.name.replace(/\w\S*/g,t=>t[0]+t.slice(1).toLowerCase()),'island',I.lab[0],I.lab[1]);
  for(const [n,[mx,my]] of Object.entries(NWL_SPOTS))w(n,'test spot',mx,my);
  if(NWWAT.ready){for(const Lk of NWWAT.lakes)if(NWK_NAMES[Lk.k])L.push({name:NWK_NAMES[Lk.k],kind:'lake',x:Math.round(Lk.cx),z:Math.round(Lk.cz)});
    for(const R of NWWAT.rivers)if(NWR_NAMES[R.k]){const [x,z]=R.pts[R.pts.length>>1];L.push({name:NWR_NAMES[R.k],kind:'river',x:Math.round(x),z:Math.round(z)});}}
  return _npl=L;}
function nwFindPlace(q){const s=String(q).toLowerCase().trim(),L=nwPlaceList();
  return L.find(p=>p.name.toLowerCase()===s)||L.find(p=>p.name.toLowerCase().startsWith(s))||L.find(p=>p.name.toLowerCase().includes(s))||null;}
// dry, gentle ground near (x, z): the nearest point outward in rings, off the beach's edge, out of the water, not on rock or snow
function nwLandSpot(x,z){const F=NW.FLAG;
  for(let r=0;r<=3000;r+=r<200?10:40)for(let a=0,n=r?Math.max(8,Math.round(r/12)):1;a<n;a++){const px=x+Math.cos(a/n*6.2832)*r,pz=z+Math.sin(a/n*6.2832)*r;
    if(nwDist(px,pz)<12||nwWaterAt(px,pz)!==null||nwFlags(px,pz)&(F.rock|F.snow|F.lake))continue;
    const h=nwH(px,pz),gx=nwH(px+2,pz)-h,gz=nwH(px,pz+2)-h;if(gx*gx+gz*gz>1.2)continue;return [px,pz];}
  return null;}
function nwPlaceGo(q){if(!NEW_WORLD)return 'only in the new world (?world=new)';if(!NWW.ready)return 'the new world is still being made';
  const p=nwFindPlace(q);if(!p)return `no place called "${q}": try pocketCity.places('${String(q).slice(0,3)}')`;
  const S=nwLandSpot(p.x,p.z);if(!S)return `${p.name}: no dry ground near it`;
  if(player.fly){player.x=S[0];player.z=S[1];player.y=groundY(S[0],S[1])+60;return `${p.name} (${p.kind}): flying over it`;}
  const busy=globalThis.pocketCity.goTo(player.x,player.z);if(busy!=='ok')return busy;
  // (behind the fade, which waits for the ground round you to be built; facing the place itself if it's off to one side: a
  // lake, a peak, the sea)
  const dx=p.x-S[0],dz=p.z-S[1];fadeSwap(()=>{globalThis.pocketCity.goTo(S[0],S[1]);if(Math.hypot(dx,dz)>20)cam.yaw=player.h=Math.atan2(-dx,-dz);});
  return `${p.name} (${p.kind}), ${Math.round(Math.hypot(dx,dz))} m from its middle`;}
function nwPlaceNames(q=''){const s=String(q).toLowerCase();return nwPlaceList().filter(p=>p.name.toLowerCase().includes(s)).map(p=>p.name+' ('+p.kind+')').join(', ');}

// --- the debug fly-over: you're a camera, flying where you look
const NWFLY_V=30,NWFLY_FAST=6;
function nwFly(on=!player.fly){
  if(on){if(player.car||player.boat||player.heli||player.inside||player.bus||player.train||player.plane||player.ship||player.taxi||player.wheel||player.board)return 'only on foot, outdoors';
    player.fly={v:0};player.sit=null;player.swim=null;player.fall=null;player.y+=20;return 'flying: W/S where you look, A/D sideways, Space up, Shift faster; pocketCity.fly() to land';}
  player.fly=null;player.y=groundY(player.x,player.z)+0.01;player.vy=0;player.man.g.visible=true;return 'landed';}
function nwFlyStep(dt,inp){const p=cam.pitch,sy=Math.sin(cam.yaw),cy=Math.cos(cam.yaw),v=NWFLY_V*(inp.run?NWFLY_FAST:1);
  const fx=-sy*Math.cos(p),fyy=-Math.sin(p),fz=-cy*Math.cos(p),rx=cy,rz=-sy;
  player.x+=(fx*inp.y+rx*inp.x)*v*dt;player.z+=(fz*inp.y+rz*inp.x)*v*dt;player.y+=(fyy*inp.y+(inp.jump?1:0))*v*dt;
  player.y=Math.max(player.y,groundY(player.x,player.z)+2);player.h=cam.yaw;player.vy=0;player.fly.v=v;}
// the camera (from updateCamera, js/camera.js): at you, looking where the mouse points; your model hidden
function nwFlyCamera(){const p=clamp(cam.pitch,-1.45,1.45),sy=Math.sin(cam.yaw),cy=Math.cos(cam.yaw);player.man.g.visible=false;
  camera.position.set(player.x,player.y+1.7,player.z);camera.lookAt(player.x-sy*Math.cos(p),player.y+1.7-Math.sin(p),player.z-cy*Math.cos(p));
  if(Math.abs(camera.fov-70)>0.05){camera.fov=70;camera.updateProjectionMatrix();}}
const nwFlyMode=()=>'Flying (debug) · '+Math.round(player.y-groundY(player.x,player.z))+' m above the ground'+(NEW_WORLD&&NWW.ready&&nwDist(player.x,player.z)<0?' · over the sea':'');
export {nwMapLayer,nwMiniBack,_npl,nwPlaceList,nwFindPlace,nwLandSpot,nwPlaceGo,nwPlaceNames,NWFLY_V,NWFLY_FAST,nwFly,nwFlyStep,nwFlyCamera,nwFlyMode};

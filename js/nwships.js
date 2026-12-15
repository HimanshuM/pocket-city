/* ---------- new world ships ---------- */
import * as THREE from 'three';
import {NEW_WORLD} from './util.js';
import {NW} from './nwplan.js';
import {NWW} from './nwworld.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {buildShipModel} from './cruise.js';
import {trClock} from './trains.js';
import {glassMat} from './railkit.js';
/* Step R2 of docs/new-world-build.md (2026-12-15): a ship in the new world's seas, so the Great Strait Bridge has one to
   pass under. NWS_ROUTES: each ship sails to and fro along its route (map km), at `v` m/s, where it is coming only from the
   game's clock (trClock, as the trains: hold T or sleep and it's where it should be): out along the route, a turn, back.
   The model is the cruise ships' (buildShipModel, js/cruise.js: 130 m long, its funnel's top about 30 m over the sea); a
   group of three meshes, hidden beyond NWS_SEE. Not solid yet, and nobody can board it: ferries and ships are Phase S.
   nwShipAt(mx) in the console puts it at map x mx now (it then carries on from there). */
const NWS_SEE=6000;
const NWS_ROUTES=[{name:'Coral Star',funnel:0x2f8f83,pts:[[38.0,22.62],[54.0,22.62]],v:8}];
const NWS={ships:[],off:0};
function nwsMake(R){const pts=R.pts.map(([a,b])=>NW.toWorld(a,b)),L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const m=buildShipModel(R.funnel,7),g=new THREE.Group(),pm=new THREE.Mesh(m.P.build(),propMat),gm=new THREE.Mesh(m.G.build(),glowMat),glm=new THREE.Mesh(m.GL.build(),glassMat);
  pm.castShadow=pm.receiveShadow=true;g.add(pm,gm,glm);scene.add(g);return {R,pts,L,len:L[L.length-1],g,x:0,z:0,h:0};}
// where a ship is at time t (the game's clock in minutes, so about a real second each at the usual pace): along its route there and back, turning at the ends
function nwsPlace(S,t){const d=((t*S.R.v+NWS.off)%(2*S.len)+2*S.len)%(2*S.len),back=d>S.len,u=back?2*S.len-d:d;
  let i=1;while(i<S.L.length-1&&S.L[i]<u)i++;const a=S.pts[i-1],b=S.pts[i],f=(u-S.L[i-1])/(S.L[i]-S.L[i-1]),dx=(b[0]-a[0])*(back?-1:1),dz=(b[1]-a[1])*(back?-1:1);
  S.x=a[0]+(b[0]-a[0])*f;S.z=a[1]+(b[1]-a[1])*f;S.h=Math.atan2(-dx,-dz);}
function updateNwShips(){if(!NEW_WORLD||!NWW.ready)return;if(!NWS.ships.length)for(const R of NWS_ROUTES)NWS.ships.push(nwsMake(R));
  const t=trClock(),c=camera.position;for(const S of NWS.ships){nwsPlace(S,t);S.g.position.set(S.x,0,S.z);S.g.rotation.y=S.h;S.g.visible=Math.hypot(S.x-c.x,S.z-c.z)<NWS_SEE;}}
// (console) put the first ship at map x mx, going east
function nwShipAt(mx){const S=NWS.ships[0];if(!S)return 'no ship yet';const [x]=NW.toWorld(mx,0),u=Math.max(0,Math.min(S.len,x-S.pts[0][0])),t=trClock();
  NWS.off=((u-t*S.R.v)%(2*S.len)+2*S.len)%(2*S.len);return 'the '+S.R.name+' at map x '+mx;}
export {NWS_SEE,NWS_ROUTES,NWS,nwsMake,nwsPlace,updateNwShips,nwShipAt};

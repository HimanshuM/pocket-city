/* ---------- new world plants ---------- */
import {detailed} from './visuals.js';
import * as THREE from 'three';
import {CH,NEW_WORLD,OPT,clamp,rng,smooth} from './util.js';
import {NW} from './nwplan.js';
import {NWW,nwBuilt,nwDist,nwFlags} from './nwworld.js';
import {biomeAt,nwPlace} from './nwregion.js';
import {camera,scene} from './renderer.js';
import {GB,swayed} from './geometry.js';
import {SEA_Y} from './coast.js';
import {oBoxMake} from './collision.js';
import {terVN} from './terrain.js';
import {player} from './player.js';
import {addNightLights} from './nightlights.js';
import {addContact} from './contact.js';
import {WIND_GLSL,WIND_SWAY,WIND_U,addClouds,propDepthMat} from './clouds.js';
import {addSurface} from './surface.js';
import {fadeDark} from './interiors.js';
import {fmEdgeKind,fmPieces,nwField} from './nwfarm.js';
import {nwWaterAt} from './nwwater.js';
import {nwFlagW,nwH,nwSunset,nwTreeDens} from './nwland.js';
import {FO,foA,foB,foBush,foFern,foFernlet,foLeafy,foMid,foPalm,forestSound} from './v2forest.js';
import {NCS_BANK,ncsIn,npkIn,nrdClear,nsqAt,nstKeep,ntwIn} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step L4 of docs/new-world-build.md (2026-12-14), first part: trees and undergrowth on the new islands, by landscape.
   What grows where comes from the plan: each landscape (NW.BIOMES: woodland, pine forest, moorland, desert, cloud
   forest...) says how thickly trees grow and which kinds ('island': the island's own, NW.LOOKS[island].trees); NWP_NAMES
   turns the plan's tree names into models here (NWP_KINDS), NWP_UNDER says what grows under them.

   Where (worked out per 80 m cell, the tiles' squares, the first time the camera is within NWP_FAR of it, NWP_BUDGET ms a
   frame, a few rows at a time: nwpNext, nwpCellGen): one chance of a tree in each NWP_TC m square, kept by the landscape's density, glades from noise, never on
   steep ground or rock, in water, on the beach (but palms), on the Sunset Islands' own tiles; thinning out toward the
   tree line (NWP_LINE: below the island's snow line); each with its own rank (rk), so the lower Plants settings and the far
   view keep only some. Undergrowth (one chance in each NWP_UC m square) only for cells near the camera. Every tree's height
   is the ground's (nwH), so near and far use the same trees.

   Drawn: every kind is one instanced mesh of its model near the camera (within nwpShow's near reach; refilled when the camera
   moves NWP_MOVE m or turns: nwpFillNear), and beyond it (refilled every NWP_FMOVE m, a little a frame: nwpFarJob) one of three plain far shapes (a round crown, a cone, a column), tinted per tree
   (instance colours), out to NWP_FAR; from NWP_THIN on fewer and bigger (a tree shows to NWP_THIN / sqrt(its rank), its
   crown grown by d / NWP_THIN), so the forest keeps its look with far fewer shapes. Each instance carries the band of
   distance it shows in (fT: from, to, shrink), and the near and far forms dissolve into each other by the same screen
   pattern, so nothing pops (the jungle's way, js/v2forest.js, whose models the tropical kinds reuse). Undergrowth shrinks
   away toward its reach. Trunks are solid (nwPlantBoxes in gatherBoxes); under a canopy the light and haze close in and
   you hear the forest (the jungle's forestDim and forestSound, through FO.cover and FO.amt). */

const NWP_HREACH=300,NWP_FMOVE=16,NWP_TC=4.5,NWP_UC=3,NWP_FAR=1000,NWP_THIN=210,NWP_MOVE=4,NWP_KEEP=1500,NWP_UNEAR=70,NWP_BUDGET=1.5;
const NWP={job:null,until:0,idle:false,FMARG:NWP_FMOVE+10,fjob:null,fUntil:0,st:null,C:new Map(),q:[],sx:1e9,sz:1e9,lvl:-1,x:1e9,z:1e9,fx:1e9,fz:1e9,va:9,fa:9,lastFill:0,dirty:true,ready:false,n:{near:0,under:0,far:0},cover:0,amt:0,on:false};

// --- the models: each at its own origin, about its real size at scale 1, inside swayed (they move in the wind, their crowns
// get leaves: folDetail in js/surface.js). Broadleaf crowns are lumpy blobs, conifers stacked cones.
function tOak(P,g){swayed(0,13,0.1,()=>{P.cyl(0,0,0,0.42,5.2,0x6a5a48,7,0.3,{top:false});
  for(const [a,L,h] of [[0.4,2.6,8.2],[2.5,2.4,8.6],[4.4,2.7,8]]){const c=Math.cos(a),s=Math.sin(a);P.tube(0,4.6,0,c*L,h,s*L,0.24,0.12,0x665646,5,{top:false});}
  P.blob(0,5.2,0,8.6,5.6,8.4,g,{seg:8,rings:5,lump:0.16});P.blob(-1.9,7.4,0.9,5.2,3.8,5,0x4f7a32,{seg:7,rings:4,lump:0.18});
  P.blob(1.8,7.6,-1.1,5,3.6,5.2,0x3f6a2c,{seg:7,rings:4,lump:0.18});P.blob(0.2,9.4,0.1,4.4,2.8,4.4,0x5a8436,{seg:7,rings:4,lump:0.15});});}
function tAsh(P,g){swayed(0,15,0.12,()=>{P.cyl(0,0,0,0.34,8,0x7d7568,7,0.22,{top:false});
  for(const [a,L,h] of [[1,2,10.5],[3.1,2.2,11],[5.1,1.8,12]]){const c=Math.cos(a),s=Math.sin(a);P.tube(0,6.5,0,c*L,h,s*L,0.18,0.09,0x777064,5,{top:false});}
  P.blob(0,6.8,0,6.8,6.4,6.6,g,{seg:8,rings:5,lump:0.2});P.blob(1.5,9.6,0.8,4.4,4,4.2,0x6a9440,{seg:7,rings:4,lump:0.2});
  P.blob(-1.4,10,-0.9,4,3.8,4.2,0x56823a,{seg:7,rings:4,lump:0.2});});}
function tThorn(P,g){swayed(0,5.5,0.06,()=>{P.cyl(0,0,0,0.2,1.6,0x5e5044,6,0.15,{top:false});P.tube(0,1.2,0,0.9,2.6,0.3,0.12,0.07,0x5e5044,4,{top:false});
  P.blob(0,1.4,0,4.6,3.6,4.2,g,{seg:7,rings:4,lump:0.22,dark:0.6});P.blob(0.8,2.6,0.4,2.8,2.2,2.6,0x4f7030,{seg:6,rings:3,lump:0.2});});}
function tBirch(P,g){swayed(0,13,0.16,()=>{for(let i=0;i<5;i++)P.cyl(0,i*2.2,0,0.19-i*0.025,2.2,i%2?0xe6e2d8:0xd2cec2,6,0.17-i*0.025,{top:i===4});
  P.blob(0.1,1.6,0,0.42,0.3,0.42,0x3a3632,{seg:5,rings:3});P.blob(0,6,0,3.8,6.6,3.6,g,{seg:7,rings:5,lump:0.22});
  P.blob(0.6,8.6,0.3,2.6,3.6,2.6,0x8ab04e,{seg:6,rings:4,lump:0.22});});}
function tSpruce(P,g){swayed(0,19,0.08,()=>{P.cyl(0,0,0,0.3,17,0x5a4636,6,0.06,{top:false});
  const T=[[1.6,3.4,3.4],[3.8,3.0,3.2],[6,2.6,3],[8.2,2.2,2.8],[10.4,1.8,2.6],[12.4,1.3,2.6],[14.4,0.8,3]];
  T.forEach(([y,r,h],i)=>P.cyl(0,y,0,r,h,i%2?0x284630:g,8,0.08,{bot:true}));});}
function tLarch(P,g){swayed(0,17,0.1,()=>{P.cyl(0,0,0,0.28,16,0x6a5440,6,0.05,{top:false});
  const T=[[2.4,4,3.2],[4.8,3.4,3],[7.2,2.8,2.8],[9.6,2.1,2.8],[12,1.3,3]];
  T.forEach(([y,r,h],i)=>P.cyl(0,y,0,r,h,i%2?0x7a9a4a:g,7,0.1,{bot:true}));});}
function tPine(P,g){swayed(0,17,0.12,()=>{P.cyl(0,0,0,0.32,9,0x8a5e40,6,0.24,{top:false});P.tube(0,9,0,0.5,13.8,0.2,0.24,0.12,0x9a6a48,5,{top:false});
  P.tube(0,10,0,-1.8,12.6,0.6,0.14,0.08,0x8a5e40,4,{top:false});P.tube(0,11,0,1.6,13,-0.8,0.13,0.08,0x8a5e40,4,{top:false});
  P.blob(-1.6,11.6,0.5,3.8,2.4,3.4,g,{seg:7,rings:4,lump:0.2});P.blob(1.5,12.2,-0.7,3.6,2.4,3.6,0x34573a,{seg:7,rings:4,lump:0.2});
  P.blob(0.4,13.6,0.1,3.4,2.4,3.2,0x3e6440,{seg:7,rings:4,lump:0.18});});}
function tCypress(P,g){swayed(0,11,0.08,()=>{P.cyl(0,0,0,0.2,1.4,0x5a4a3a,5,0.16,{top:false});
  P.blob(0,0.8,0,2.2,9.4,2.2,g,{seg:8,rings:6,lump:0.08,n:2.2});P.blob(0.1,6.6,0,1.4,4,1.4,0x34502e,{seg:7,rings:4,lump:0.1});});}
function tOlive(P,g){swayed(0,6,0.06,()=>{P.tube(0,0,0,0.35,1.4,0.2,0.36,0.26,0x6e665a,6,{top:false});P.tube(0.35,1.4,0.2,-0.4,2.6,-0.1,0.26,0.18,0x6a6256,6,{top:false});
  P.tube(0.2,1.6,0.1,1.4,2.8,0.4,0.16,0.1,0x6a6256,5,{top:false});
  P.blob(0,2.2,0,5.6,2.8,5.2,g,{seg:8,rings:4,lump:0.24,dark:0.65});P.blob(1.2,3.4,0.5,3.2,1.8,3,0x8a9a72,{seg:6,rings:3,lump:0.22});
  P.blob(-1.1,3.2,-0.6,3,1.8,3.2,0x6e8060,{seg:6,rings:3,lump:0.22});});}
function tCactus(P,g){swayed(0,7,0.01,()=>{P.cyl(0,0,0,0.34,6.2,g,8,0.3,{top:false});P.blob(0,5.9,0,0.62,0.6,0.62,g,{seg:8,rings:3});
  for(const [s,h,u] of [[1,2.4,4.6],[-1,3.1,5.3]]){P.tube(0,h,0,s*0.95,h+0.3,0,0.22,0.22,g,7,{top:false});P.tube(s*0.95,h+0.25,0,s*1.0,u,0,0.23,0.2,g,7,{top:false});
    P.blob(s*1.0,u-0.25,0,0.42,0.45,0.42,g,{seg:7,rings:3});}});}
function tScrub(P,g){swayed(0,3.2,0.05,()=>{for(const [a,L] of [[0.4,0.8],[2.4,0.9],[4.4,0.7]]){const c=Math.cos(a),s=Math.sin(a);P.tube(0,0,0,c*L,1.6,s*L,0.1,0.06,0x6a5a46,4,{top:false});}
  P.blob(0,0.6,0,3.4,2.2,3.2,g,{seg:7,rings:4,lump:0.25,dark:0.6});P.blob(0.7,1.5,0.3,2,1.5,2.1,0x7a8650,{seg:6,rings:3,lump:0.22});});}
function tWillow(P,g){swayed(0,10,0.16,()=>{P.cyl(0,0,0,0.42,3.4,0x6a604e,7,0.3,{top:false});
  for(const [a,L] of [[0.5,1.6],[2.2,1.8],[4,1.5],[5.4,1.7]]){const c=Math.cos(a),s=Math.sin(a);P.tube(0,3,0,c*L,6.2,s*L,0.2,0.1,0x665c4a,5,{top:false});}
  P.blob(0,4.6,0,6.8,4.6,6.6,g,{seg:8,rings:4,lump:0.16});
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2+0.2,c=Math.cos(a),s=Math.sin(a),R=2.9+0.3*(i%3);  // (hanging strands)
    P.leaf([[c*R,7.6,s*R],[c*(R+0.4),5.6,s*(R+0.4)],[c*(R+0.5),3.4,s*(R+0.5)],[c*(R+0.5),1.6,s*(R+0.5)]],[0.9,0.8,0.6,0.2],i%2?0x8aa452:g,0);}});}
function tBanana(P,g){swayed(0,4.6,0.14,()=>{P.cyl(0,0,0,0.18,2.6,0x6e7a42,6,0.14,{top:false});
  for(let f=0;f<7;f++){const a=f/7*Math.PI*2,c=Math.cos(a),s=Math.sin(a),L=2.2+0.3*(f%2);
    P.leaf([0,0.4,0.8,1].map(t=>[c*L*t,2.5+1.6*t-1.4*t*t,s*L*t]),[0.15,0.75,0.65,0.2],f%2?g:0x6a9a3a,0.05);}});}
// undergrowth
function uHeather(P,g){swayed(0,0.5,0.03,()=>{const M=[[0,0,0.7],[0.45,0.2,0.55],[-0.4,0.3,0.5],[0.15,-0.45,0.55],[-0.3,-0.35,0.45],[0.5,-0.3,0.4]],C=[0x8a5a86,0x5a5438,0x74506a,0x8e6090,0x4e4c30,0x7a5276];
  M.forEach(([x,z,w],i)=>P.blob(x,-0.08,z,w,w*0.6,w*0.95,C[i],{seg:6,rings:3,lump:0.3,dark:0.85}));});}
function uBracken(P,g){swayed(0,1.2,0.06,()=>{for(let f=0;f<7;f++){const a=f/7*Math.PI*2+0.3,c=Math.cos(a),s=Math.sin(a),L=0.8+0.2*(f%3);
  P.leaf([[0,0,0],[c*L*0.4,0.9,s*L*0.4],[c*L,0.75,s*L],[c*L*1.2,0.4,s*L*1.2]],[0.04,0.4,0.36,0.05],f%2?g:0x8a8a3a,0.05);}});}
function uReeds(P,g){swayed(0,2,0.12,()=>{for(let f=0;f<9;f++){const a=f*2.4,r=0.15+0.12*(f%3),c=Math.cos(a)*r,s=Math.sin(a)*r,h=1.5+0.3*(f%4);
  P.leaf([[c,0,s],[c*1.3,h*0.5,s*1.3],[c*1.8,h,s*1.8]],[0.07,0.06,0.02],f%3?g:0xa09a5a,0.02);
  if(f%3===0)P.tube(c*1.8,h,s*1.8,c*1.85,h+0.3,s*1.85,0.04,0.03,0x5a4430,4);}});}
function uAgave(P,g){swayed(0,1.2,0.005,()=>{for(let f=0;f<11;f++){const a=f/11*Math.PI*2+(f%2)*0.3,c=Math.cos(a),s=Math.sin(a),L=0.9+0.2*(f%2),up=f%2?0.9:0.6;
  P.leaf([[0,0.05,0],[c*L*0.45,up*0.6,s*L*0.45],[c*L,up,s*L]],[0.24,0.18,0.02],f%3?g:0x8aa090,0.2);}});}
function uGorse(P,g){swayed(0,1.4,0.04,()=>{P.blob(0,0,0,1.8,1.3,1.7,g,{seg:7,rings:4,lump:0.3,dark:0.6});
  for(const [x,y,z] of [[0.5,1,0.3],[-0.4,0.9,-0.4],[0.1,1.2,-0.1],[-0.6,0.6,0.4],[0.7,0.6,-0.5],[-0.1,1.1,0.5],[0.3,0.8,-0.6],[-0.7,0.9,-0.1]])P.blob(x,y,z,0.24,0.18,0.24,0xe0c030,{seg:5,rings:2,lump:0.3});});}
function uDwarf(P,g){swayed(0,0.9,0.03,()=>{P.blob(0,0,0,1.4,0.8,1.3,g,{seg:6,rings:3,lump:0.28,dark:0.6});P.blob(0.3,0.3,0.1,0.8,0.6,0.8,0x5a7040,{seg:5,rings:3,lump:0.25});});}

// field boundaries and vine rows (js/nwfarm.js): a piece FM_STEP (vines FM_VSTEP) m long along x, its middle at the origin,
// laid along the ground (posts stay upright)
function bHedge(P,g){swayed(0,2,0.03,()=>{P.blob(0,-0.3,0,7,2.3,1.8,g,{seg:10,rings:4,lump:0.14,dark:0.6,n:2.6});
  P.blob(-1.3,0.5,0.1,2.8,1.6,1.5,0x3f6a2c,{seg:7,rings:3,lump:0.22});P.blob(1.4,0.4,-0.1,2.9,1.7,1.5,0x355a26,{seg:7,rings:3,lump:0.22});});}
function bWall(P,g){P.box(0,-0.5,0,5.02,1.55,0.66,g);
  for(let i=0;i<10;i++){const sh=[0x8e8a7e,0x7a776c,0x9a9688][i%3];P.box(-2.25+i*0.5,1.02,0,0.44,0.2+0.07*(i%3),0.5,sh);}
  for(const [x,y,z] of [[-1.6,0.3,0.31],[0.4,0.6,-0.31],[1.7,0.15,0.31],[-0.6,0.75,-0.31],[2.2,0.55,0.31]])P.box(x,y,z,0.55,0.24,0.06,0x77746a);}
function bFence(P,g){
  if(detailed('farm')){
    for(const x of [-2.5,0]){
      P.box(x,-.43,0,.14,1.61,.14,0x67503c);
      P.box(x,1.18,0,.15,.035,.15,0x99836c);
      for(const y of [.39,.92])P.cyl(x,y,.102,.022,.036,0x453931,5);
    }
    for(const y of [.35,.88])P.box(0,y,.076,5.02,.138,.058,g);
    P.tube(-2.5,.35,-.075,0,1,-.075,.061,.061,g,4);
    return;
  }
  P.cyl(-2.5,-0.4,0,0.07,1.55,0x6a5a44,5,0.06);for(const y of [0.35,0.7,1.02])P.tube(-2.5,y,0,2.5,y,0,0.04,0.04,g,4,{top:false});}
function bVine(P,g){P.cyl(-2,-0.3,0,0.04,1.9,0x6a5a44,4);P.tube(-2,1.45,0,2,1.45,0,0.012,0.012,0x555555,3,{top:false});
  for(const x of [-1.3,0,1.3])P.tube(x,0,0,x+0.1,0.6,0,0.05,0.04,0x5a4a36,4,{top:false});
  swayed(0,1.6,0.03,()=>{P.blob(0,0.5,0,4.1,1.05,0.7,g,{seg:8,rings:3,lump:0.3,dark:0.7});P.blob(0.6,0.9,0.05,1.8,0.55,0.55,0x6a8a3a,{seg:6,rings:3,lump:0.3});});}
// the far shapes, height and width 1 (scaled per tree), white so each tree's own colour tints them
function farRound(){const P=new GB();swayed(0,1,0.0001,()=>{P.tube(0,0,0,0,0.6,0,0.05,0,0x9a8c80,3,{top:false});P.blob(0,0.42,0,1,0.58,1,0xffffff,{seg:5,rings:3,lump:0.2});});return P.build();}
function farCone(){const P=new GB();swayed(0,1,0.0001,()=>{P.cyl(0,0,0,0.04,0.12,0x9a8c80,3,0.04,{top:false});P.cyl(0,0.08,0,0.5,0.92,0xffffff,6,0.03,{bot:true});});return P.build();}
function farCol(){const P=new GB();swayed(0,1,0.0001,()=>{P.cyl(0,0,0,0.5,0.9,0xffffff,5,0.45,{top:false});P.blob(0,0.8,0,0.9,0.2,0.9,0xffffff,{seg:5,rings:2});});return P.build();}
const NWP_FARS=[farRound,farCone,farCol];

// the kinds: f model, g its main green, far [height, width] at scale 1 and its shape (0 round, 1 cone, 2 column) and colour,
// r trunk radius, top how high the trunk is solid, can how much canopy (the light under it), size [min, max] scale
const NWP_KINDS={
  oak:{f:tOak,g:0x46702c,far:[12.6,9.2],fs:0,fc:0x4b7030,r:0.42,top:5,can:1,size:[0.75,1.2]},
  maple:{f:tOak,g:0x5a7a2c,far:[12.6,9.2],fs:0,fc:0x5c7a30,r:0.42,top:5,can:1,size:[0.7,1.1]},
  ash:{f:tAsh,g:0x5f8a3a,far:[14,7],fs:0,fc:0x5e8a3c,r:0.34,top:6,can:0.8,size:[0.8,1.2]},
  thorn:{f:tThorn,g:0x3f6428,far:[5,4.6],fs:0,fc:0x43662a,r:0.2,top:1.5,can:0.4,size:[0.8,1.2]},
  birch:{f:tBirch,g:0x7aa646,far:[12.6,3.8],fs:0,fc:0x76a248,r:0.19,top:6,can:0.5,size:[0.75,1.15]},
  spruce:{f:tSpruce,g:0x24402c,far:[18,6.4],fs:1,fc:0x2a4630,r:0.3,top:8,can:1,size:[0.7,1.2]},
  larch:{f:tLarch,g:0x6a8a3e,far:[16,7],fs:1,fc:0x66863e,r:0.28,top:8,can:0.6,size:[0.75,1.15]},
  pine:{f:tPine,g:0x2e4e30,far:[16,6],fs:0,fc:0x355636,r:0.32,top:9,can:0.7,size:[0.8,1.2]},
  cypress:{f:tCypress,g:0x2a4426,far:[10.6,2.2],fs:2,fc:0x2e4a2a,r:0.2,top:1,can:0.3,size:[0.8,1.25]},
  olive:{f:tOlive,g:0x7a8a66,far:[5.6,5.4],fs:0,fc:0x7a8866,r:0.36,top:1.4,can:0.5,size:[0.8,1.2]},
  cactus:{f:tCactus,g:0x5e7a48,far:[6.4,1.6],fs:2,fc:0x5e7a48,r:0.34,top:6,can:0,size:[0.6,1.25]},
  scrub:{f:tScrub,g:0x6a7448,far:[2.8,3.2],fs:0,fc:0x6a7448,r:0.15,top:1,can:0.1,size:[0.7,1.3]},
  willow:{f:tWillow,g:0x7a9a48,far:[9,7],fs:0,fc:0x7a9a4a,r:0.42,top:3,can:0.8,size:[0.8,1.15]},
  palm:{f:foPalm,g:0x46712c,far:[12.6,7],fs:0,fc:0x4c722e,r:0.26,top:9,can:0.5,size:[0.75,1.15]},
  giant:{f:foA,g:0x2f5a2a,far:[17,8.5],fs:0,fc:0x355c2c,r:0.6,top:9,can:1,size:[0.75,1.1]},
  forked:{f:foB,g:0x2b4f30,far:[13,9],fs:0,fc:0x325830,r:0.5,top:5,can:1,size:[0.75,1.15]},
  mid:{f:foMid,g:0x3a6a2d,far:[7.5,3.6],fs:0,fc:0x3c682e,r:0.28,top:3,can:0.5,size:[0.8,1.2]},
  treefern:{f:foFern,g:0x3d6428,far:[4.8,4.4],fs:0,fc:0x44682c,r:0.22,top:3,can:0.4,size:[0.8,1.3]},
  banana:{f:tBanana,g:0x5a8a34,far:[4.4,4.4],fs:0,fc:0x5c8a36,r:0.18,top:2,can:0.3,size:[0.8,1.2]},
  // undergrowth (u: never far, shrinks away near the camera's reach for it)
  bush:{f:foBush,g:0x3a6428,u:1},fernlet:{f:foFernlet,g:0x46712c,u:1},leafy:{f:foLeafy,g:0x3a6a2d,u:1},heather:{f:uHeather,g:0x5a5a3a,u:1},
  bracken:{f:uBracken,g:0x7a8a3a,u:1},reeds:{f:uReeds,g:0x7a8a4a,u:1},agave:{f:uAgave,g:0x7a9a88,u:1},gorse:{f:uGorse,g:0x3e5a2a,u:1},dwarf:{f:uDwarf,g:0x4a6030,u:1},
  // boundaries (b: drawn out to nwpShow's br, solid: half width w, height h)
  hedge:{f:bHedge,g:0x2f5426,b:1,w:0.8,h:1.9},wall:{f:bWall,g:0x86827a,b:1,w:0.34,h:1.15},fence:{f:bFence,g:0x7a6a50,b:1,w:0.12,h:1.15},vine:{f:bVine,g:0x4e7a30,b:1,w:0.32,h:1.5,vine:1}};
const NWP_KEYS=Object.keys(NWP_KINDS),NWP_KA=Object.values(NWP_KINDS),NWP_KI=Object.fromEntries(NWP_KEYS.map((k,i)=>[k,i]));
// the plan's tree names (NW.BIOMES, NW.LOOKS) as kinds with shares; by island where it differs
const NWP_NAMES={oak:{oak:1},ash:{ash:1},hawthorn:{thorn:1},maple:{maple:1},plane:{ash:1},broadleaf:{oak:0.6,ash:0.4},
  pine:{pine:0.7,spruce:0.3},'pine@sil':{spruce:0.65,pine:0.35},larch:{larch:1},birch:{birch:1},palm:{palm:1},jungle:{giant:0.25,forked:0.35,mid:0.4},
  fern:{treefern:1},'broadleaf@amb':{forked:0.45,mid:0.55},cactus:{cactus:1},agave:{scrub:1},scrub:{scrub:1},olive:{olive:1},cypress:{cypress:0.7,olive:0.3},
  willow:{willow:1},gorse:{thorn:1},hedgerow:{oak:0.6,thorn:0.4},vine:{olive:1}};
// what grows under the trees, by landscape: kinds with shares, and how thickly (0..1)
const NWP_UNDER={woodland:[{bush:0.35,fernlet:0.35,bracken:0.3},0.5],pine:[{dwarf:0.4,fernlet:0.3,bracken:0.3},0.45],cloud:[{fernlet:0.45,leafy:0.4,bush:0.15},0.85],
  tropic:[{leafy:0.5,fernlet:0.3,bush:0.2},0.75],moor:[{heather:0.75,bracken:0.15,gorse:0.1},0.55],marsh:[{reeds:0.85,dwarf:0.15},0.7],alpine:[{dwarf:0.6,heather:0.4},0.25],
  desert:[{agave:0.6,dwarf:0.4},0.06],canyon:[{agave:0.7,dwarf:0.3},0.05],scrub:[{dwarf:0.5,agave:0.2,gorse:0.3},0.35],meadow:[{bush:0.5,dwarf:0.5},0.05],
  farmland:[{bush:1},0.02],vineyard:[{dwarf:1},0.08],tundra:[{heather:0.5,dwarf:0.5},0.15],town:[{bush:1},0.04],beach:[{dwarf:1},0.02]};
// a landscape's trees on an island, as [kind index, share] (worked out once each)
const _nwpMix=new Map();
function nwpMix(bm,isle){const q=bm+'@'+isle;let M=_nwpMix.get(q);if(M)return M;const B=NW.BIOMES[bm]||{},L=NW.LOOKS[isle]||{},acc={};
  for(const t of B.trees||[])for(const n of t==='island'?(L.trees&&L.trees.length?L.trees:['broadleaf']):[t]){const K=NWP_NAMES[n+'@'+isle]||NWP_NAMES[n];if(!K)continue;
    for(const [k,w] of Object.entries(K))acc[k]=(acc[k]||0)+w;}
  const s=Object.values(acc).reduce((a,b)=>a+b,0);M=s?Object.entries(acc).map(([k,w])=>[NWP_KI[k],w/s]):[];_nwpMix.set(q,M);return M;}
function nwpPick(M,u){for(const [k,w] of M){if(u<w)return k;u-=w;}return M.length?M[M.length-1][0]:-1;}
const _nwpU=new Map();
function nwpUnder(bm){let M=_nwpU.get(bm);if(M)return M;const U=NWP_UNDER[bm];M=U?[Object.entries(U[0]).map(([k,w])=>[NWP_KI[k],w]),U[1]]:[[],0];_nwpU.set(bm,M);return M;}
// the tree line (m): below the island's snow line, else high
const nwpLine=isle=>{const L=NW.LOOKS[isle];return L&&L.snow?L.snow-250:1500;};
const CONIFER=new Set(['spruce','larch','pine'].map(k=>NWP_KI[k]));

// --- where: a cell's trees, then (near the camera) its undergrowth. A tree is [x, y, z, scale, angle, kind, rank, its reach's share, brightness] (NWP_S numbers), sorted by rank
const nwpKey=(i,j)=>i+','+j,NWP_S=9;
// (as generators: the work stops between rows when the frame's share is spent, NWP.until, and goes on next frame; a cell's
// trees (C.T) are null until it's done, so nothing draws a half-made cell)
function nwpCellMake(i,j){const C={i,j,x0:i*CH,z0:j*CH,T:null,U:null,boxes:null};const g=nwpCellGen(C);while(!g.next().done);return C;}
function* nwpCellGen(C){const {i,j,x0,z0}=C;
  if(nwSunset(i,j)||nwDist(x0+CH/2,z0+CH/2)<-CH){C.T=new Float32Array(0);return;}
  const r=rng((Math.imul(i,73856093)^Math.imul(j,19349663)^0x5bd1e995)|0),T=[],n=CH/NWP_TC,F=NW.FLAG;let isle=null,line=1500;
  {const P=nwPlace(x0+CH/2,z0+CH/2);isle=P&&P.island;line=nwpLine(isle);}
  for(let b=0;b<n;b++){if(b&&performance.now()>NWP.until)yield;for(let a=0;a<n;a++){const x=x0+(a+r())*NWP_TC,z=z0+(b+r())*NWP_TC,u=r(),q=r(),s=r(),an=r(),rk=r();
    const bm=biomeAt(x,z),B=NW.BIOMES[bm];if(!B||!B.dense)continue;
    // (glades in thick forest, clumps where it's thin)
    if(bm==='farmland'&&ntwIn(x,z)<0.4){if(nwField(x,z).edge>2.2||u>nwTreeDens(x,z,bm)*5)continue;}  // (farmland's trees stand in its hedgerows)
    else if(u>nwTreeDens(x,z,bm))continue;
    const d=nwDist(x,z),M=nwpMix(bm,isle);if(!M.length)continue;let k=nwpPick(M,q);
    if(d<30&&NWP_KEYS[k]!=='palm')continue;
    const fl=nwFlags(x,z);if(fl&(F.rock|F.snow|F.lake))continue;
    const y=nwH(x,z,d);if(y<SEA_Y+0.5)continue;
    if(y>line-300){const t=smooth(line-300,line,y);if(rk<t)continue;if(M.some(([kk])=>CONIFER.has(kk))&&!CONIFER.has(k)&&r()<t*2){const c=M.find(([kk])=>CONIFER.has(kk));k=c[0];}}
    if(nwWaterAt(x,z)!==null||!nrdClear(x,z,7))continue;  // (not on a road or its verge: js/nwroads.js)
    const e=2,gx=(nwH(x+e,z)-y)/e,gz=(nwH(x,z+e)-y)/e;if(gx*gx+gz*gz>1.1)continue;  // (no trees over ~46 degrees)
    if(nwBuilt(x,z).urban>0.35&&rk>0.3)continue;  // (towns aren't built yet: a few trees only)
    if(rk>0.12&&ntwIn(x,z)>0.4)continue;  // (in a town that is laid out (js/nwtown.js): hardly any wild trees)
    if(nsqAt(x,z)!==null||npkIn(x,z)||nstKeep(x,z,4)||ncsIn(x,z,NCS_BANK))continue;  // (none on a city's market square, in its parks (they have their own) or on its station: js/nwsquare.js, js/nwpark.js, js/nwstation.js)
    const K=NWP_KINDS[NWP_KEYS[k]],sz=K.size[0]+(K.size[1]-K.size[0])*s;T.push(x,y-0.25,z,sz,an*6.2832,k,rk,0.85+0.3*nwpHash(x,z),0.88+0.24*nwpHash(z,x));}}
  const n9=T.length/9,ord=new Uint32Array(n9).map((_,q)=>q).sort((a,b)=>T[a*9+6]-T[b*9+6]);C.T=new Float32Array(T.length);ord.forEach((o,q)=>{for(let e=0;e<9;e++)C.T[q*9+e]=T[o*9+e];});
  C.isle=isle;}
function nwpUnderMake(C){const g=nwpUnderGen(C);while(!g.next().done);}
function* nwpUnderGen(C){if(nwSunset(C.i,C.j)){C.U=new Float32Array(0);return;}  // (the Sunset Islands grow their own: js/v2.js, js/v2forest.js)
  const r=rng((Math.imul(C.i,2654435761)^Math.imul(C.j,40503)^0x1234567)|0),U=[],n=CH/NWP_UC,F=NW.FLAG;
  for(let b=0;b<n;b++){if(b&&performance.now()>NWP.until)yield;for(let a=0;a<n;a++){const x=C.x0+(a+r())*NWP_UC,z=C.z0+(b+r())*NWP_UC,u=r(),q=r(),s=r(),an=r(),rk=r();
    const bm=biomeAt(x,z),[M,den]=nwpUnder(bm);if(!den)continue;
    if(u>den*clamp(0.25+1.2*terVN(x/60+1.7,z/60+9.3),0,1.2))continue;
    const d=nwDist(x,z);if(d<20||ntwIn(x,z)>0.3)continue;if(nwFlags(x,z)&(F.rock|F.snow|F.lake)||!nrdClear(x,z,1.5))continue;
    const k=nwpPick(M,q),reed=NWP_KEYS[k]==='reeds',wl=nwWaterAt(x,z),y=nwH(x,z,d);if(wl!==null&&!(reed&&y>wl-0.6))continue;
    U.push(x,Math.max(y,wl??-1e9)-0.05,z,0.7+0.6*s,an*6.2832,k,rk);}}
  C.U=new Float32Array(U);}
// a cell's field boundaries and vine rows (C.H: [x, y, z, along x, along z, rise a metre, kind] NWP_HS numbers each): the
// pieces nwfarm.js gives for its square, those that stand on farmland (not at the shore, in water, on rock or steep ground)
const NWP_HS=7,_fp=[];
function* nwpHedgeGen(C){if(nwSunset(C.i,C.j)){C.H=new Float32Array(0);return;}
  const P=fmPieces(C.x0,C.z0,C.x0+CH,C.z0+CH,_fp).slice(),H=[],F=NW.FLAG;
  for(let q=0;q<P.length;q+=6){if(q&&(q%120===0)&&performance.now()>NWP.until)yield;const x=P[q],z=P[q+1],ux=P[q+2],uz=P[q+3],len=P[q+4],vine=P[q+5];
    if(nwFlagW(x,z,F.farm)<0.5||ntwIn(x,z)>0.2||nwDist(x,z)<30||nwFlags(x,z)&(F.rock|F.snow|F.lake)||nwWaterAt(x,z)!==null)continue;
    if(!nrdClear(x,z,len/2+3)||!nrdClear(x-ux*len/2,z-uz*len/2,3)||!nrdClear(x+ux*len/2,z+uz*len/2,3))continue;  // (field boundaries stop short of a road: js/nwroads.js)
    const h0=nwH(x-ux*len/2,z-uz*len/2),h1=nwH(x+ux*len/2,z+uz*len/2),rise=(h1-h0)/len;if(Math.abs(rise)>0.7)continue;
    const Fd=nwField(x,z),kind=vine?'vine':fmEdgeKind(Fd.E,(h0+h1)/2,Fd.crop==='vines');
    // (across the slope: sunk to the lower side's ground)
    const sx=nwH(x-uz,z+ux)-nwH(x+uz,z-ux);H.push(x,(h0+h1)/2-0.05-Math.abs(sx)*0.4,z,ux,uz,rise,NWP_KI[kind]);}
  C.H=new Float32Array(H);}
// trunk boxes (built when first asked for)
function nwpBoxes(C){if(C.boxes)return C.boxes;const T=C.T,B=[];for(let q=0;q<T.length;q+=NWP_S){const K=NWP_KA[T[q+5]],rr=K.r*T[q+3];
  B.push([T[q]-rr,T[q+2]-rr,T[q]+rr,T[q+2]+rr,T[q+1]+K.top*T[q+3],T[q+1]-1,T[q+6]]);}return C.boxes=B;}

// how many show on each Plants setting (by rank), how far the near models reach, the undergrowth's reach
const nwpShow=lv=>lv>1?{t:1,u:1,near:85,ur:44,br:280,vr:110}:lv>0?{t:0.72,u:0.5,near:68,ur:30,br:180,vr:80}:{t:0.35,u:0,near:52,ur:0,br:130,vr:55};
const nwpHash=(x,z)=>{const h=Math.sin(x*12.9898+z*78.233)*43758.5453;return h-Math.floor(h);};

// --- the material: propMat's look for instanced meshes (night lights, cloud shadows, leaves, wind), and each instance's
// band of distance: fT = (from, to, mode: 0 dissolve in and out, 1 undergrowth shrinking away toward its reach, 2 a far shape
// dissolving in, shrinking away at its far end). Shown where from <= d < to, dissolving in and out over W(reach) by a screen
// pattern; the same reach on both sides of a hand-over gives the same W, so one form keeps the pixels the other leaves out
const NWP_U={fCam:{value:new THREE.Vector2()}};
const nwpMat=new THREE.MeshLambertMaterial({vertexColors:true});
addNightLights(nwpMat,0.55);addContact(nwpMat,0.5,0.4);addClouds(nwpMat);
{const prev=nwpMat.onBeforeCompile;nwpMat.onBeforeCompile=(sh,r)=>{prev(sh,r);Object.assign(sh.uniforms,WIND_U);sh.vertexShader=WIND_GLSL+sh.vertexShader.replace('#include <begin_vertex>',WIND_SWAY);};}
addSurface(nwpMat,'prop');
{const prev=nwpMat.onBeforeCompile;
  nwpMat.onBeforeCompile=(sh,r)=>{prev(sh,r);Object.assign(sh.uniforms,NWP_U);
    sh.vertexShader='attribute vec3 fT;uniform vec2 fCam;varying vec2 vFb;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  {vec3 ip=(modelMatrix*vec4(instanceMatrix[3].xyz,1.0)).xyz;float d=distance(ip.xz,fCam);
   float W0=clamp(fT.x*0.15,12.0,80.0),W1=clamp(fT.y*0.15,12.0,80.0);
   if(fT.z>1.5){transformed*=1.0-smoothstep(fT.y-W1,fT.y,d);vFb=vec2(fT.x>0.0?1.0-smoothstep(fT.x-W0,fT.x,d):0.0,2.0);}
   else if(fT.z>0.5){transformed*=1.0-smoothstep(fT.y*0.7,fT.y,d);vFb=vec2(0.0,2.0);}
   else vFb=vec2(fT.x>0.0?1.0-smoothstep(fT.x-W0,fT.x,d):0.0,1.0-smoothstep(fT.y-W1,fT.y,d));}`);
    sh.fragmentShader='varying vec2 vFb;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
  {float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));if(n<vFb.x||n>=vFb.y)discard;}`);};
  const key=nwpMat.customProgramCacheKey;nwpMat.customProgramCacheKey=()=>key.call(nwpMat)+'+nwplants';}
const NWP_MAX=3000,NWP_UMAX=4000,NWP_FMAX=24000,NWP_BMAX=6000;
function nwpMesh(geo,max,shadow){geo.setAttribute('fT',new THREE.InstancedBufferAttribute(new Float32Array(max*3),3));
  const m=new THREE.InstancedMesh(geo,nwpMat,max);m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(max*3).fill(1),3);
  m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.castShadow=!!shadow;if(shadow)m.customDepthMaterial=propDepthMat;m.visible=false;scene.add(m);return m;}
function nwpMeshes(){if(NWP.ready)return;
  for(const k of NWP_KEYS){const K=NWP_KINDS[k],P=new GB();K.f(P,K.g);K.tris=P.i.length/3;K.m=nwpMesh(P.build(),K.u?NWP_UMAX:K.b?NWP_BMAX:NWP_MAX,!K.u&&!K.b);
    if(K.fc)K.fcol=new THREE.Color(K.fc);}
  NWP.far=NWP_FARS.map(f=>nwpMesh(f(),NWP_FMAX,false));NWP.ready=true;}

// --- drawing: what the camera can see (a cone round the way it looks; everything within NWP_ALL, whose shadows fall in view)
const NWP_ALL=30,_nd=new THREE.Vector3();
function nwpView(){camera.getWorldDirection(_nd);const l=Math.hypot(_nd.x,_nd.z);if(l<0.6)return null;
  const h=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)+0.45;return h>=Math.PI?null:[_nd.x/l,_nd.z/l,Math.cos(h)];}
const nwpPut=(m,i,x,y,z,sx,sy,a,r0,r1,sh,col,v)=>{const A=m.instanceMatrix.array,o=i*16,c=Math.cos(a),s=Math.sin(a);
  A[o]=c*sx;A[o+1]=0;A[o+2]=-s*sx;A[o+3]=0;A[o+4]=0;A[o+5]=sy;A[o+6]=0;A[o+7]=0;A[o+8]=s*sx;A[o+9]=0;A[o+10]=c*sx;A[o+11]=0;
  A[o+12]=x;A[o+13]=y;A[o+14]=z;A[o+15]=1;const f=m.geometry.attributes.fT.array;f[i*3]=r0;f[i*3+1]=r1;f[i*3+2]=sh;
  const C=m.instanceColor.array;if(col){C[i*3]=col.r*v;C[i*3+1]=col.g*v;C[i*3+2]=col.b*v;}else{C[i*3]=C[i*3+1]=C[i*3+2]=v;}};
// the cells within reach of (cx, cz) and in view, each with its nearest distance
function nwpCells(cx,cz,reach,V){const out=[],R=Math.ceil(reach/CH)+1,ci=Math.floor(cx/CH),cj=Math.floor(cz/CH);
  for(let j=cj-R;j<=cj+R;j++)for(let i=ci-R;i<=ci+R;i++){const C=NWP.C.get(nwpKey(i,j));if(!C||!C.T||(!C.T.length&&!(C.U&&C.U.length)&&!(C.H&&C.H.length)))continue;
    const mx=C.x0+CH/2,mz=C.z0+CH/2,dd=Math.hypot(mx-cx,mz-cz),dc=Math.max(0,dd-CH*0.71);if(dc>reach)continue;
    if(V&&dc>NWP_ALL&&((mx-cx)*V[0]+(mz-cz)*V[1])<V[2]*dd-CH*0.75)continue;out.push([C,dc]);}
  return out;}
const nwpReach=(S,x,z)=>S.near*(0.85+0.3*nwpHash(x,z));
// near: each tree's model within its reach, the undergrowth (every NWP_MOVE m)
function nwpFillNear(cx,cz){const S=nwpShow(NWP.lvl),V=nwpView(),cnt=new Array(NWP_KEYS.length).fill(0);
  for(const [C,dc] of nwpCells(cx,cz,S.near*1.15+14,V)){const T=C.T;
    for(let q=0;q<T.length;q+=NWP_S){if(T[q+6]>S.t)break;const x=T[q],z=T[q+2],k=T[q+5],dx=x-cx,dz=z-cz,d=Math.hypot(dx,dz),Ti=S.near*T[q+7];
      if(d>=Ti+14||cnt[k]>=NWP_MAX||(V&&d>NWP_ALL&&(dx*V[0]+dz*V[1])<V[2]*d))continue;
      nwpPut(NWP_KA[k].m,cnt[k]++,x,T[q+1],z,T[q+3],T[q+3],T[q+4],0,Ti,0,null,T[q+8]);}
    if(S.ur>0&&C.U&&dc<S.ur+6){const U=C.U;for(let q=0;q<U.length;q+=7){if(U[q+6]>S.u)continue;const x=U[q],z=U[q+2],k=U[q+5],ri=S.ur*(0.6+0.4*nwpHash(z,x));
      if(Math.hypot(x-cx,z-cz)<ri+5&&cnt[k]<NWP_UMAX)nwpPut(NWP_KINDS[NWP_KEYS[k]].m,cnt[k]++,x,U[q+1],z,U[q+3],U[q+3],U[q+4],0,ri,1,null,0.9+0.2*nwpHash(x,z));}}}
  // boundaries and vine rows: out to br (vines vr), shrinking away toward it, laid along the ground
  for(const [C,dc] of nwpCells(cx,cz,S.br,V)){const H=C.H;if(!H||!H.length)continue;
    for(let q=0;q<H.length;q+=NWP_HS){const k=H[q+6],K=NWP_KA[k],x=H[q],z=H[q+2],dx=x-cx,dz=z-cz,d=Math.hypot(dx,dz),R=(K.vine?S.vr:S.br)*(0.85+0.15*nwpHash(x,z));
      if(d>R+4||cnt[k]>=NWP_BMAX||(V&&d>NWP_ALL+6&&(dx*V[0]+dz*V[1])<V[2]*d))continue;
      const i=cnt[k]++,m=K.m,A=m.instanceMatrix.array,o=i*16,ux=H[q+3],uz=H[q+4];
      A[o]=ux;A[o+1]=H[q+5];A[o+2]=uz;A[o+3]=0;A[o+4]=0;A[o+5]=1;A[o+6]=0;A[o+7]=0;A[o+8]=-uz;A[o+9]=0;A[o+10]=ux;A[o+11]=0;A[o+12]=x;A[o+13]=H[q+1];A[o+14]=z;A[o+15]=1;
      const f=m.geometry.attributes.fT.array;f[i*3]=0;f[i*3+1]=R;f[i*3+2]=1;const cl=m.instanceColor.array,v=0.9+0.2*nwpHash(z,x);cl[i*3]=cl[i*3+1]=cl[i*3+2]=v;}}
  NWP_KEYS.forEach((key,k)=>{const m=NWP_KINDS[key].m;m.count=cnt[k];m.visible=cnt[k]>0;m.instanceMatrix.needsUpdate=true;m.geometry.attributes.fT.needsUpdate=true;m.instanceColor.needsUpdate=true;});
  NWP.x=cx;NWP.z=cz;NWP.n.near=cnt.reduce((A,B,k)=>A+(NWP_KA[k].u||NWP_KA[k].b?0:B),0);NWP.n.bounds=cnt.reduce((A,B,k)=>A+(NWP_KA[k].b?B:0),0);NWP.n.under=cnt.reduce((A,B,k)=>A+(NWP_KINDS[NWP_KEYS[k]].u?B:0),0);}
// far: a plain shape for each tree from just inside its near reach (the camera may come NWP_FMOVE m closer, and a little more
// while the work goes on, before the next refill) to where it gives way (NWP_THIN / sqrt(rank)), grown with distance; it
// dissolves in where its model dissolves out and shrinks away at its far end. Every NWP_FMOVE m, worked out a little each
// frame (NWP_FMS ms) into spare copies of the instance arrays (NWP.st), which are copied into the meshes when it's done.
const NWP_FMS=1.2;
function* nwpFarJob(cx,cz){const S=nwpShow(NWP.lvl),V=nwpView(),nf=[0,0,0],M=NWP.FMARG;let w=0;
  if(!NWP.st)NWP.st=NWP.far.map(m=>({instanceMatrix:{array:new Float32Array(m.instanceMatrix.array.length)},geometry:{attributes:{fT:{array:new Float32Array(m.geometry.attributes.fT.array.length)}}},
    instanceColor:{array:new Float32Array(m.instanceColor.array.length)}}));
  for(const [C,dc] of nwpCells(cx,cz,NWP_FAR,V)){const T=C.T,lim=dc>NWP_THIN?S.t*(NWP_THIN/dc)**2:S.t;
    for(let q=0;q<T.length;q+=NWP_S){const rk=T[q+6];if(rk>lim||rk>S.t)break;
      const x=T[q],z=T[q+2],dx=x-cx,dz=z-cz,d=Math.hypot(dx,dz),Ti=S.near*T[q+7],dk=Math.min(NWP_FAR,NWP_THIN/Math.sqrt(Math.max(rk/S.t,1e-4)));
      if(d<Ti-14-M||d>dk+M||(V&&d>NWP_ALL&&(dx*V[0]+dz*V[1])<V[2]*d))continue;
      const K=NWP_KA[T[q+5]];if(nf[K.fs]>=NWP_FMAX)continue;const g=clamp(d/NWP_THIN,1,2.4),[fh,fw]=K.far,s=T[q+3];
      nwpPut(NWP.st[K.fs],nf[K.fs]++,x,T[q+1],z,fw*s*g,fh*s*Math.sqrt(g),T[q+4],Ti,dk,2,K.fcol,T[q+8]);
      if((++w&63)===0&&performance.now()>NWP.fUntil)yield;}
    if(performance.now()>NWP.fUntil)yield;}
  NWP.far.forEach((m,f)=>{const st=NWP.st[f],n=nf[f];m.instanceMatrix.array.set(st.instanceMatrix.array.subarray(0,n*16));m.geometry.attributes.fT.array.set(st.geometry.attributes.fT.array.subarray(0,n*3));
    m.instanceColor.array.set(st.instanceColor.array.subarray(0,n*3));m.count=n;m.visible=n>0;m.instanceMatrix.needsUpdate=true;m.geometry.attributes.fT.needsUpdate=true;m.instanceColor.needsUpdate=true;});
  NWP.n.far=nf.reduce((A,B)=>A+B);}
// start a far refill from (cx, cz); all at once (now) or a little each frame (nwpFarStep)
function nwpFillFar(cx,cz,now=true){NWP.fx=cx;NWP.fz=cz;NWP.fjob=nwpFarJob(cx,cz);NWP.fUntil=now?Infinity:performance.now()+NWP_FMS;if(now){while(!NWP.fjob.next().done);NWP.fjob=null;}else nwpFarStep(true);}
function nwpFarStep(started){if(!NWP.fjob)return;if(!started)NWP.fUntil=performance.now()+NWP_FMS;if(NWP.fjob.next().done)NWP.fjob=null;}
function nwpFill(cx,cz){nwpFillNear(cx,cz);nwpFillFar(cx,cz);NWP.dirty=false;}
function nwpHide(){if(!NWP.ready)return;for(const k of NWP_KEYS)NWP_KINDS[k].m.visible=false;for(const m of NWP.far)m.visible=false;NWP.on=false;}

// the next piece of work round the camera (a cell's trees, then near ones' undergrowth), as a generator, or null: nearest first,
// a ring at a time; looked for again only once the camera has moved 24 m since a look found nothing left to do
function nwpNext(c){if(NWP.idle&&Math.hypot(c.x-NWP.sx,c.z-NWP.sz)<24)return null;const ci=Math.floor(c.x/CH),cj=Math.floor(c.z/CH),R=Math.ceil(NWP_FAR/CH),UR=1+Math.ceil(NWP_UNEAR/CH);
  for(let ring=0;ring<=R;ring++)for(let j=cj-ring;j<=cj+ring;j++)for(let i=ci-ring;i<=ci+ring;i+=(j===cj-ring||j===cj+ring)?1:2*ring||1){
    const key=nwpKey(i,j),d=Math.hypot((i+0.5)*CH-c.x,(j+0.5)*CH-c.z);let C=NWP.C.get(key);
    if(!C){if(d>NWP_FAR+CH)continue;C={i,j,x0:i*CH,z0:j*CH,T:null,U:null,boxes:null};NWP.C.set(key,C);NWP.idle=false;return nwpCellGen(C);}
    if(C.T&&!C.U&&!C.uj&&ring<=UR&&d<NWP_UNEAR+CH*0.71){C.uj=1;NWP.idle=false;return nwpUnderGen(C);}
    if(C.T&&!C.H&&!C.hj&&d<NWP_HREACH+CH*0.71){C.hj=1;NWP.idle=false;return nwpHedgeGen(C);}}
  NWP.idle=true;NWP.sx=c.x;NWP.sz=c.z;return null;}
// --- every frame (main loop, new world): work out cells round the camera (nearest first, within NWP_BUDGET ms, more behind
// the fade), forget far ones, refill the instances when the camera has moved or turned, the canopy and the forest's sounds
function updateNwPlants(dt){if(!NEW_WORLD||!NWW.ready)return;const c=camera.position;NWP_U.fCam.value.set(c.x,c.z);
  nwpMeshes();const lv=OPT.plants|0;if(lv!==NWP.lvl){NWP.lvl=lv;NWP.dirty=true;}
  const t0=performance.now();NWP.until=t0+(fadeDark?40:NWP_BUDGET);let made=0;
  while(performance.now()<NWP.until){if(!NWP.job){NWP.job=nwpNext(c);if(!NWP.job)break;}if(NWP.job.next().done){NWP.job=null;made++;}}
  if(made){NWP.dirty=true;NWP_T.make=Math.max(NWP_T.make,performance.now()-t0);}
  if(NWP.C.size>2200)for(const [k,C] of NWP.C)if(C.T&&Math.hypot(C.x0+CH/2-c.x,C.z0+CH/2-c.z)>NWP_KEEP)NWP.C.delete(k);
  {const V=nwpView(),a=V?Math.atan2(V[1],V[0]):9,turn=Math.abs(Math.atan2(Math.sin(a-NWP.va),Math.cos(a-NWP.va))),flip=(a===9)!==(NWP.va===9),now=performance.now();
    const due=NWP.dirty&&(made===0||now-NWP.lastFill>400);
    if(due||Math.hypot(c.x-NWP.x,c.z-NWP.z)>NWP_MOVE||turn>0.18||flip){const t1=performance.now();nwpFillNear(c.x,c.z);NWP.va=a;NWP.on=true;NWP_T.near=Math.max(NWP_T.near,performance.now()-t1);}
    {const t1=performance.now();if(due||flip){nwpFillFar(c.x,c.z);NWP.fa=a;}else if(NWP.fjob)nwpFarStep();
      else if(Math.hypot(c.x-NWP.fx,c.z-NWP.fz)>NWP_FMOVE||Math.abs(Math.atan2(Math.sin(a-NWP.fa),Math.cos(a-NWP.fa)))>0.3){nwpFillFar(c.x,c.z,false);NWP.fa=a;}
      NWP_T.far=Math.max(NWP_T.far,performance.now()-t1);}
    if(due){NWP.dirty=false;NWP.lastFill=now;}}
  // the canopy over the camera (for the light: FO.cover, js/v2forest.js's forestDim), how much forest is round you (its sounds)
  let cv=0,am=0;const S=nwpShow(NWP.lvl);
  for(const C of nwpNear(c.x,c.z,12)){const T=C.T;for(let q=0;q<T.length;q+=NWP_S){if(T[q+6]>S.t)break;const d=Math.hypot(T[q]-c.x,T[q+2]-c.z);if(d>12)continue;
    const K=NWP_KA[T[q+5]];if(c.y>T[q+1]+K.far[0]*T[q+3])continue;cv+=K.can*(1-d/12);}}
  {const bm=biomeAt(player.x,player.z),B=NW.BIOMES[bm];am=B&&B.dense>0.5?clamp((B.dense-0.4)*2,0,1):0;}
  NWP.cover=clamp(cv/2.2,0,1)*(player.inside?0:1);NWP.amt+=(am-NWP.amt)*Math.min(1,dt*0.8);
  if(NWP.cover>FO.cover)FO.cover=NWP.cover;
  if(NWP.amt>0.02&&FO.amt<0.02){const a0=FO.amt;FO.amt=NWP.amt;forestSound(dt);FO.amt=a0;}}
// the slowest of each part of the work so far (nwPlantStats; reset there)
const NWP_T={make:0,near:0,far:0};
const _nn=[];
function nwpNear(x,z,R){_nn.length=0;const i0=Math.floor((x-R)/CH),i1=Math.floor((x+R)/CH),j0=Math.floor((z-R)/CH),j1=Math.floor((z+R)/CH);
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const C=NWP.C.get(nwpKey(i,j));if(C&&C.T&&(C.T.length||C.H&&C.H.length))_nn.push(C);}return _nn;}
// the trunks near (x, z) that are showing (gatherBoxes in js/collision.js)
const _nb=[];
function nwPlantBoxes(x,z){_nb.length=0;if(!NEW_WORLD||!NWP.ready)return _nb;const S=nwpShow(NWP.lvl<0?OPT.plants|0:NWP.lvl);
  for(const C of nwpNear(x,z,10)){for(const b of nwpBoxes(C)){if(b[6]>S.t)break;if(Math.abs(b[0]-x)<12&&Math.abs(b[1]-z)<12)_nb.push(b);}
    const H=C.H;if(H)for(let q=0;q<H.length;q+=NWP_HS){if(Math.abs(H[q]-x)>12||Math.abs(H[q+2]-z)>12)continue;
      if(!C.HB)C.HB=[];let b=C.HB[q/NWP_HS];if(!b){const K=NWP_KA[H[q+6]];b=C.HB[q/NWP_HS]=oBoxMake(H[q],H[q+2],Math.atan2(-H[q+4],H[q+3]),K.vine?2:2.5,K.w,H[q+1]+K.h,H[q+1]-1);}_nb.push(b);}}
  return _nb;}
// for the console: how many, what they cost
function nwPlantStats(){const tris=NWP_KEYS.reduce((A,k)=>{const K=NWP_KINDS[k];return A+(K.m?K.m.count*K.tris:0);},0)+(NWP.far||[]).reduce((A,m)=>A+m.count*m.geometry.index.count/3,0);
  let trees=0;for(const C of NWP.C.values())trees+=C.T?C.T.length/NWP_S:0;
  return {cells:NWP.C.size,trees,...NWP.n,tris,calls:NWP_KEYS.filter(k=>NWP_KINDS[k].m&&NWP_KINDS[k].m.visible).length+(NWP.far||[]).filter(m=>m.visible).length,
    kinds:Object.fromEntries(NWP_KEYS.map(k=>[k,NWP_KINDS[k].tris])),cover:+NWP.cover.toFixed(2),worst:Object.fromEntries(Object.entries(NWP_T).map(([k,v])=>{NWP_T[k]=0;return [k,+v.toFixed(1)];}))};}
export {NWP_TC,NWP_UC,NWP_FAR,NWP_THIN,NWP_MOVE,NWP_KEEP,NWP_UNEAR,NWP_BUDGET,NWP,tOak,tAsh,tThorn,tBirch,tSpruce,
  tLarch,tPine,tCypress,tOlive,tCactus,tScrub,tWillow,tBanana,uHeather,uBracken,uReeds,uAgave,uGorse,uDwarf,farRound,
  farCone,farCol,NWP_FARS,NWP_KINDS,NWP_KEYS,NWP_KI,NWP_NAMES,NWP_UNDER,_nwpMix,nwpMix,nwpPick,_nwpU,nwpUnder,nwpLine,
  CONIFER,nwpKey,nwpCellMake,nwpUnderMake,nwpBoxes,nwpShow,nwpHash,NWP_U,nwpMat,NWP_MAX,NWP_UMAX,NWP_FMAX,nwpMesh,
  nwpMeshes,NWP_ALL,_nd,nwpView,nwpFill,nwpHide,updateNwPlants,_nn,nwpNear,_nb,nwPlantBoxes,nwPlantStats,NWP_FMOVE,
  nwpPut,nwpCells,nwpReach,nwpFillNear,nwpFillFar,NWP_T,NWP_KA,NWP_S,NWP_FMS,nwpFarJob,nwpFarStep,nwpCellGen,
  nwpUnderGen,nwpNext,NWP_HREACH,bHedge,bWall,bFence,bVine,NWP_HS,_fp,nwpHedgeGen,NWP_BMAX};

/* ---------- new world lakes and rivers ---------- */
import * as THREE from 'three';
import {smooth} from './util.js';
import {NW} from './nwplan.js';
import {NWW,nwBuilt,nwDist} from './nwworld.js';
import {REFL,REFL_GLSL,REFL_LAYER,scene,skyMat} from './renderer.js';
import {SEA_Y,WATER_U} from './coast.js';
import {nwH0} from './index.js';  // (files loaded later: index.js runs every module in order)
// Water above the sea in the new world (docs/new-world-build.md, step L3): the plan's LAKES (outlines) and RIVERS
// (lines of points), worked out the first time the ground is asked for (nwWaterSetup, about 50 ms) and cut into it
// (nwCarve, from nwH in js/nwland.js), with water drawn on top (one mesh for every lake, one for every river: 2 draw
// calls) and swimming in it (nwWaterAt, from swimStep in js/v2sea.js).
//   - The map's heights don't follow the water (a lake's bed can be higher than the ground round it, a stream can
//     arrive lower than the lake it feeds), so the water decides: a lake's level is the lower quarter of the ground
//     inside its outline (NWK_P), the bed is cut down below it, shelving to NWK_DEEP, higher ground round it is cut back
//     to a slope rising from the shore (NWK_RISE), and where the shore is lower than the level a natural sill is raised
//     to hold it (NWK_SILL), down which its outflow falls.
//   - A river runs from its source (a lake it leaves, or its higher end) to its mouth (the sea, carried on out to it
//     if the line stops short; a lake; else its lower end). Along it, every NWR_STEP m, the water's level is the
//     lowest the ground has been so far (less a little), never below where it ends: it only ever goes down. Where the
//     ground falls steeply it drops in steps of NWR_FALL m (pools and waterfalls) rather than sliding.
//   - The ground beside a river is cut to a channel 6 to 18 m wide (wider toward the mouth; up to about 60 m through a
//     town or city: NW.riverW in js/nwrelief.js, which also gives each river its valley in the plan's heights), a steep bank NWR_BANK_H high
//     and beyond it the valley's sides (R.bk: gentle, steeper where the cut is deep): where the land rises across its
//     way that's a valley or a gorge; where it falls away, a low embankment holds it.
//   - Lakes and rivers are seen from afar too: the far view (js/nwfar.js) draws water's colour at a lake's level.
// Names (proposals, as on the map): NWK_NAMES, NWR_NAMES. nwWaterCheck() in the console walks every river.


const NWK_P=0.25,NWK_DEEP=22,NWK_SILL=0.35,NWK_RISE=0.5,NWK_CURVE=0.0015,NWK_REACH=600;  // a lake's level from its shore's lowest fifth; deepest; how steeply a sill falls away
const NWR_STEP=10,NWR_FALL=3,NWR_BANK=0.8,NWR_BANK_H=3,NWR_BLEND=150,NWR_MIX=40,NWR_NB=8,NWR_CELL=100;
// sheer faces round a lake, by bearing from its middle (degrees, x east, z south: 90 is south), fading in and out over fade
// degrees: the Silverhorn's northern lake has one along its south end, about 170 to 260 m high, where the ground is highest
const NWK_RIM=30,NWK_CLIFFS={1:{a0:45,a1:150,fade:22,strip:10,face:5,under:1.6,deep:48}};
const NWK_NAMES={0:'Lake Aurel',3:'Wendwater',7:'Cinder Crater Lake'},NWR_NAMES={5:'River Wend'};
const NWWAT={ready:false,lakes:[],rivers:[],grid:new Map(),mesh:null};

/* the outlines: a lake's distance (m, + outside) and whether a point is inside */
function polyDistW(P,x,z){let b=1e9,c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [ax,az]=P[j],[bx,bz]=P[i],dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz;
    let t=l>0?((x-ax)*dx+(z-az)*dz)/l:0;t=t<0?0:t>1?1:t;const q=Math.hypot(ax+dx*t-x,az+dz*t-z);if(q<b)b=q;
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)c=!c;}
  return c?-b:b;}
// the lake round (x, z) within reach m of its outline: [lake, signed distance] or null
const _nk=[null,0];
function nwLakeNear(x,z,reach){for(const L of NWWAT.lakes){const b=L.box;if(x<b[0]-reach||x>b[2]+reach||z<b[1]-reach||z>b[3]+reach)continue;const d=polyDistW(L.P,x,z);if(d<reach){_nk[0]=L;_nk[1]=d;return _nk;}}return null;}

/* the ground with the lakes cut and held (g: the natural ground there) */
// (reach NWK_REACH: the slope up from the shore steepens with distance (NWK_RISE + NWK_CURVE d) until it meets the natural
// ground, and what's cut or raised blends back into the natural ground over the last 250 m, so nothing changes in a step: a
// cut that stopped dead at 260 m left a 286 m wall south of the Silverhorn's northern lake, 2026-12-14)
function nwLakeCut(x,z,g){const q=nwLakeNear(x,z,NWK_REACH);if(!q)return g;const [L,d]=q,n=nwLakeShore(L,d,g),C=L.cliff;if(!C)return n;
  // (a cliff: how much of it there is at this point's bearing from the lake's middle, fading in and out at its ends)
  const a=((Math.atan2(z-L.cz,x-L.cx)*180/Math.PI-C.a0)%360+360)%360,span=(C.a1-C.a0+360)%360,w=a>span?0:smooth(0,C.fade,a)*smooth(span,span-C.fade,a);if(w<=0)return n;
  return n+(nwLakeCliff(L,d,g)-n)*w;}
// the usual shore: the bed shelving down, the shore just over the water, higher ground cut back to a slope (never a wall at the
// water), a sill where the ground's lower than the water, all blending back into the natural ground by NWK_REACH
function nwLakeShore(L,d,g){
  if(d<0)return Math.max(Math.min(g,L.level-Math.min(0.4+(-d)*0.1,NWK_DEEP)),L.level-0.4-(-d)*0.6);  // (the bed: and where the ground's deeper still, falling away no steeper than 0.6 a metre)
  if(d<6)g=Math.min(g,L.level+0.25+d*0.1);
  const c=Math.max(Math.min(g,L.level+0.6+d*NWK_RISE+d*d*NWK_CURVE),L.level+0.4-Math.max(0,d-12)*NWK_SILL-d*d*NWK_CURVE);
  return c+(g-c)*smooth(NWK_REACH-250,NWK_REACH,d);}
// a cliff shore (NWK_CLIFFS, on purpose, 2026-12-14: the owner wants it for its mystery, for climbing and for what's under the
// water): under the water the bed plunges steeply (C.under a metre, down to C.deep), a strip of shingle C.strip m wide just over
// the water, then a sheer face (from C.strip to C.strip + C.face m out) up to the natural ground, which isn't cut back at all
function nwLakeCliff(L,d,g){const C=L.cliff;
  if(d<0)return Math.min(g,L.level-Math.min(1.5+(-d)*C.under,C.deep));
  if(d<C.strip)return L.level+0.4+d*0.06;
  const top=Math.max(g,L.level+1);if(d>=C.strip+C.face)return top;
  return L.level+0.4+C.strip*0.06+(top-L.level-0.4-C.strip*0.06)*smooth(C.strip,C.strip+C.face,d);}

/* setup: lakes' levels, rivers' courses and levels, the grid that finds them */
function nwWaterSetup(){if(NWWAT.ready||!NWW.ready)return NWWAT.ready;NWWAT.ready=true;const t0=performance.now();
  NWWAT.lakes=NW.LAKES.map((cp,k)=>{const P=NW.spline(cp,true,12).map(([a,b])=>NW.toWorld(a,b));let cx=0,cz=0,x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
    for(const [x,z] of P){cx+=x;cz+=z;x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}cx/=P.length;cz/=P.length;
    const ring=P.map(([x,z])=>{const dx=x-cx,dz=z-cz,l=Math.hypot(dx,dz)||1;return nwH0(x+dx/l*40,z+dz/l*40);}).sort((a,b)=>a-b);
    const inner=[];for(let i=0;i<=8;i++)for(const [x,z] of P)inner.push(nwH0(cx+(x-cx)*i/9,cz+(z-cz)*i/9));inner.sort((a,b)=>a-b);const bed=inner[0];
    const level=Math.max(SEA_Y+0.5,Math.min(inner[Math.floor(inner.length*NWK_P)],ring[Math.floor(ring.length*0.15)]+2));  // (and not far over its shore's low ground: no high dam round a lake)
    return {k,name:NWK_NAMES[k]||null,cliff:NWK_CLIFFS[k]||null,P,box:[x0,z0,x1,z1],cx,cz,level,ring:[ring[0],ring[ring.length-1]],bed};});
  const lakeG=(x,z)=>nwLakeCut(x,z,nwH0(x,z));
  const plan=NW.RIVERS.map((cp,k)=>{let P=NW.spline(cp,false,8).map(([a,b])=>NW.toWorld(a,b));
    // (resampled every NWR_STEP m)
    const S=[P[0]];let acc=0;for(let i=1;i<P.length;i++){const [ax,az]=P[i-1],[bx,bz]=P[i],l=Math.hypot(bx-ax,bz-az);let t=NWR_STEP-acc;
      while(t<=l){S.push([ax+(bx-ax)*t/l,az+(bz-az)*t/l]);t+=NWR_STEP;}acc=l-(t-NWR_STEP);}
    // what's at each end: a lake (within 200 m of its outline), the sea (straight on from the end within 1.5 km)
    const end=(a,b)=>{const [x,z]=S[a],[px,pz]=S[b],l=Math.hypot(x-px,z-pz)||1,ux=(x-px)/l,uz=(z-pz)/l,q=nwLakeNear(x,z,200);
      if(q)return {lake:q[0],h:nwH0(x,z)};const ext=[];for(let s=NWR_STEP;s<=1500;s+=NWR_STEP){const X=x+ux*s,Z=z+uz*s;ext.push([X,Z]);if(nwDist(X,Z)<-15)return {sea:true,ext,h:nwH0(x,z)};}
      return {h:nwH0(x,z)};};
    const A=end(0,1),B=end(S.length-1,S.length-2);
    // which way it flows: to the sea; else out of a lake to its other end if that's lower, into one if it's higher; else downhill
    let fwd=B.sea?true:A.sea?false:A.lake&&!B.lake?B.h<A.lake.level+5:B.lake&&!A.lake?A.h>B.lake.level-5:B.h<=A.h;
    const src=fwd?A:B,mouth=fwd?B:A;let pts=fwd?S:S.slice().reverse();if(mouth.sea)pts=pts.concat(mouth.ext);
    return {k,src,mouth,pts};});
  // (a lake fed by a river that can't get down to it any higher is lowered to where that river arrives: water can't
  // climb into a lake; Lake Aurel's stream from the west comes in 150 m under its bed's lower quarter)
  for(const {src,mouth,pts} of plan)if(mouth.lake){let run=src.lake?src.lake.level:1e9;for(const [x,z] of pts){if(nwLakeNear(x,z,0))break;run=Math.min(run,nwH0(x,z)-0.6);}
    if(run<mouth.lake.level){mouth.lake.level=Math.max(run,SEA_Y+0.5);mouth.lake.fed=true;}}
  NWWAT.rivers=plan.map(({k,src,mouth,pts})=>{
    const n=pts.length,low=mouth.sea?SEA_Y:mouth.lake?mouth.lake.level:-1e9,len=n*NWR_STEP;
    const g0=pts.map(([x,z])=>lakeG(x,z));
    // the water's level: the lowest the ground's been so far (less 0.6), never under where it ends; steps where it's steep
    // (not its points inside a lake: that ground is the lake's bed, cut below its level, js/nwwater.js nwLakeCut; counting it put the Wend 11 m under Wendwater)
    const inL0=pts.map(([x,z])=>nwLakeNear(x,z,0)?1:0),t=new Float32Array(n);let run=src.lake?src.lake.level:g0[0]-0.6;
    for(let i=0;i<n;i++){if(!inL0[i])run=Math.min(run,g0[i]-0.6);t[i]=Math.max(run,low);}
    const w=new Float32Array(n);
    for(let i=0;i<n;i++){const a=Math.max(0,i-5),b=Math.min(n-1,i+5),sl=(g0[a]-g0[b])/((b-a)*NWR_STEP||1);
      w[i]=sl>0.04&&t[i]-low>NWR_FALL?low+NWR_FALL*Math.floor((t[i]-low)/NWR_FALL):t[i];if(i)w[i]=Math.min(w[i],w[i-1]);}
    const W0=pts.map(([x,z],i)=>NW.riverW(nwBuilt(x,z).urban,i/n,len)),W=new Float32Array(n);for(let i=0;i<n;i++){let a=0,c=0;for(let j=Math.max(0,i-6);j<=Math.min(n-1,i+6);j++){a+=W0[j];c++;}W[i]=a/c;}  // (its half width: NW.riverW, js/nwrelief.js; wide through towns and cities)
    const inL=new Uint8Array(n);for(let i=0;i<n;i++)inL[i]=nwLakeNear(pts[i][0],pts[i][1],0)?1:0;  // (where it's in a lake: the lake's water)
    const R={k,name:NWR_NAMES[k]||null,pts,w,W,g0,inL,src:src.lake?'lake '+src.lake.k:'spring',mouth:mouth.sea?'sea':mouth.lake?'lake '+mouth.lake.k:'land',reach:new Float32Array(n)};
    // (the valley's sides beyond a steep bank NWR_BANK_H high: gentle where the cut is shallow, steeper where it's a deep gorge)
    R.bk=new Float32Array(n);for(let i=0;i<n;i++){const cut=Math.max(0,g0[i]-w[i]);R.bk[i]=0.3+0.5*smooth(30,150,cut);R.reach[i]=W[i]+NWR_BANK_H/NWR_BANK+Math.max(0,cut-NWR_BANK_H)/R.bk[i]+70+NWR_BLEND;}  // (and NWR_BLEND m over which it blends into the natural ground)
    return R;});
  // the grid: each piece of river in every cell within its reach
  for(const R of NWWAT.rivers)for(let i=0;i<R.pts.length-1;i++){const [ax,az]=R.pts[i],[bx,bz]=R.pts[i+1],r=Math.max(R.reach[i],R.reach[i+1]);
    for(let cx=Math.floor((Math.min(ax,bx)-r)/NWR_CELL);cx<=Math.floor((Math.max(ax,bx)+r)/NWR_CELL);cx++)for(let cz=Math.floor((Math.min(az,bz)-r)/NWR_CELL);cz<=Math.floor((Math.max(az,bz)+r)/NWR_CELL);cz++){
      const q=cx+','+cz;let L=NWWAT.grid.get(q);if(!L)NWWAT.grid.set(q,L=[]);L.push(R,i);}}
  NWWAT.ms=Math.round(performance.now()-t0);return true;}

/* a river near (x, z): calls f(R, i, e, s) for each piece within its reach: e the distance across, s along it (0..1) */
function nwRiverEach(x,z,f){const L=NWWAT.grid.get(Math.floor(x/NWR_CELL)+','+Math.floor(z/NWR_CELL));if(!L)return;
  for(let q=0;q<L.length;q+=2){const R=L[q],i=L[q+1],[ax,az]=R.pts[i],[bx,bz]=R.pts[i+1],dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz;
    let s=l>0?((x-ax)*dx+(z-az)*dz)/l:0;s=s<0?0:s>1?1:s;const e=Math.hypot(ax+dx*s-x,az+dz*s-z);if(e<R.reach[i])f(R,i,e,s);}}

/* the ground as the water leaves it: lakes, then rivers (from nwH, js/nwland.js) */
function nwCarve(x,z,g){if(!NWWAT.ready&&!nwWaterSetup())return g;
  g=nwLakeCut(x,z,g);
  // (the pieces of river near shape the ground: their banks and valley sides from the level read smoothly along each, and an
  // embankment where the land's lower than the water, blended back into the ground toward the edge of each one's reach
  // (t); the pieces within NWR_MIX m of the nearest averaged, nearer ones counting more, so the valley has no step where
  // the nearest piece changes (a bend doubling back). The channel comes from the nearest piece alone, at the level of its
  // nearer sample, so a fall stays a step and the channel isn't averaged with its banks. Taking the lowest cut of every
  // piece in reach and the highest raise instead let a stretch below a fall and one above it fight over the same spot)
  const C=_nwC;C.length=0;let em=1e9,qn=0;nwRiverEach(x,z,(R,i,e,s)=>{if(R.inL[i]&&R.inL[i+1])return;C.push(R,i,e,s);if(e<em){em=e;qn=C.length-4;}});if(!C.length)return g;
  let sw=0,sv=0;
  for(let q=0;q<C.length;q+=4){const R=C[q],i=C[q+1],e=C[q+2],s=C[q+3];if(e>em+NWR_MIX)continue;const k=(1-(e-em)/NWR_MIX)**2;
    const W=R.W[i],wl=R.w[i]+(R.w[i+1]-R.w[i])*s,o=Math.max(0,e-W),ob=Math.min(o,NWR_BANK_H/NWR_BANK),t=smooth(R.reach[i]-NWR_BLEND,R.reach[i],e);
    let v=Math.min(g,wl+0.4+ob*NWR_BANK+(o-ob)*R.bk[i]);  // (banks and valley sides)
    v=Math.max(v,wl+0.3-Math.max(0,e-W-2)*0.5);  // (an embankment)
    sv+=k*(v+(g-v)*t);sw+=k;}
  let v=sv/sw;
  // (a river leaving a lake doesn't breach its rim: within NWK_RIM m of the shore the ground beside the channel stays over
  // the water, or from the valley below you saw the lake's surface from underneath)
  {const lq=nwLakeNear(x,z,NWK_RIM*2);if(lq&&lq[1]>0){const L=lq[0],k=smooth(NWK_RIM*2,NWK_RIM,lq[1]);v=Math.max(v,v+(L.level+0.4-v)*k);}}
  {const R=C[qn],i=C[qn+1],e=C[qn+2],s=C[qn+3],W=R.W[i];if(e<W){const ws=s<0.5?R.w[i]:R.w[i+1];v=Math.min(v,ws-(1.2+0.25*W)*(1-(e/W)**2));}}  // (the channel)
  return v;}
const _nwC=[];

/* the water's surface at (x, z), if it's in a lake or a river (for swimming): its level, else null */
function nwWaterAt(x,z){if(!NWWAT.ready)return null;const q=nwLakeNear(x,z,0);if(q)return q[0].level;let lv=null,be=1e9;
  nwRiverEach(x,z,(R,i,e,s)=>{if(e<R.W[i]+0.5&&e<be){be=e;lv=s<0.5?R.w[i]:R.w[i+1];}});return lv;}

/* drawing: every lake (its outline filled at its level) and every river (a ribbon along it, a sheet where it falls) */
const NWW_U={wT:WATER_U.wT,wTop:skyMat.uniforms.top,wHor:skyMat.uniforms.hor};
const nwWaterMat=new THREE.MeshPhongMaterial({color:0xffffff,vertexColors:true,specular:0x9fc4d6,shininess:70,side:THREE.DoubleSide});
nwWaterMat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,NWW_U,REFL.u);
  sh.vertexShader='attribute vec2 fl;varying vec3 vNwW;varying vec2 vFl;\n'+sh.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvNwW=(modelMatrix*vec4(transformed,1.0)).xyz;vFl=fl;');
  sh.fragmentShader='uniform vec3 wTop,wHor;uniform float wT;varying vec3 vNwW;varying vec2 vFl;\n'+REFL_GLSL+sh.fragmentShader.replace('#include <envmap_fragment>',`{
  // (as the sea's shader, js/coast.js: ripples, the sky and the reflection snapshot by the angle; a river's ripples run
  // downstream; lk: a lake, calmer)
  float lk=step(dot(vFl,vFl),1e-6);vec2 p=vNwW.xz-vFl*wT;float a=mix(0.022,0.008,lk);vec2 g=vec2(0.0);
  g+=vec2(0.8,0.6)*cos(dot(p,vec2(0.8,0.6))*0.9+wT*1.7)*0.9;g+=vec2(-0.5,0.85)*cos(dot(p,vec2(-0.5,0.85))*1.7+wT*2.3)*0.6;
  g+=vec2(0.95,-0.3)*cos(dot(p,vec2(0.95,-0.3))*3.1+wT*3.1)*0.4;g+=vec2(-0.2,-0.98)*cos(dot(p,vec2(-0.2,-0.98))*5.3+wT*4.0)*0.25;
  vec3 n=normalize(vec3(-g.x*a,1.0,-g.y*a)),P=vNwW,cv=normalize(cameraPosition-P),rf=reflect(-cv,n);rf.y=max(rf.y,0.02);
  float c=max(dot(n,cv),0.0),fr=0.04+0.96*pow(1.0-c,5.0),foam=clamp((vColor.r-0.5)*2.0,0.0,1.0),k=clamp(0.1+0.85*fr,0.0,0.92)*(1.0-foam);
  vec3 sky=mix(wHor,wTop,smoothstep(0.0,0.5,rf.y));float rw=reflAmt*(1.0-smoothstep(mix(420.0,1300.0,lk),mix(700.0,2200.0,lk),distance(P,reflPos)));
  vec3 env=mix(sky,reflAt(P,normalize(rf),0.25),rw);outgoingLight=mix(outgoingLight,env,k);
  // (seen from below, swimming: the surface a plain bright sheet, as the sea's from under it, js/v2sea.js)
  if(cameraPosition.y<P.y)outgoingLight=vec3(0.3,0.58,0.52)*(0.25+0.75*clamp(dot(wHor,vec3(0.33)),0.0,1.0));
  // (a fall's foam: streaks pouring down)
  if(foam>0.0){float st=sin(dot(vNwW.xz,vec2(1.7,2.3))*3.0)*0.5+0.5;outgoingLight*=mix(1.0,0.72+0.28*fract(st+vNwW.y*0.6+wT*1.6),foam);}}
#include <envmap_fragment>`);};
const NWW_COL=[0.16,0.36,0.42],NWW_FOAM=[0.92,0.95,0.96];  // (lake and river water: a little greener and darker than the sea; foam where it falls)
function nwWaterMesh(){const p=[],c=[],fl=[],idx=[];
  for(const L of NWWAT.lakes){const pts=L.P.map(([x,z])=>new THREE.Vector2(x,z)),tri=THREE.ShapeUtils.triangulateShape(pts,[]),b=p.length/3;
    for(const [x,z] of L.P){p.push(x,L.level,z);c.push(...NWW_COL);fl.push(0,0);}for(const t of tri)idx.push(b+t[0],b+t[1],b+t[2]);}
  for(const R of NWWAT.rivers){const n=R.pts.length;let prev=-1;
    const row=(x,z,y,nx,nz,W,col,ux,uz)=>{const b=p.length/3;p.push(x+nx*(W+0.6),y,z+nz*(W+0.6),x-nx*(W+0.6),y,z-nz*(W+0.6));c.push(...col,...col);fl.push(ux,uz,ux,uz);return b;};
    for(let i=0;i<n-1;i++){const [ax,az]=R.pts[i],[bx,bz]=R.pts[i+1],l=Math.hypot(bx-ax,bz-az)||1,ux=(bx-ax)/l,uz=(bz-az)/l,nx=-uz,nz=ux,mx=(ax+bx)/2,mz=(az+bz)/2,W=R.W[i];
      if(R.w[i]<SEA_Y+0.15&&R.w[i+1]<SEA_Y+0.15||R.inL[i]&&R.inL[i+1]){prev=-1;continue;}  // (where it's down to the sea's level the sea shows itself)
      // (the water's surface, a quad a step long per sample; a sheet of foam down where it steps)
      const [px,pz]=i?R.pts[i-1]:R.pts[0],sp=0.6;
      if(prev<0)prev=row(ax,az,R.w[i],nx,nz,W,NWW_COL,ux*sp,uz*sp);
      const drop=R.w[i]-R.w[i+1];
      if(drop>0.8){const t=row(mx,mz,R.w[i],nx,nz,W,NWW_COL,ux*sp,uz*sp);idx.push(prev,prev+1,t+1,prev,t+1,t);
        const f0=row(mx,mz,R.w[i]+0.05,nx,nz,W,NWW_FOAM,ux*2,uz*2),f1=row(mx+ux*0.8,mz+uz*0.8,R.w[i+1]+0.05,nx,nz,W,NWW_FOAM,ux*2,uz*2);idx.push(f0,f0+1,f1+1,f0,f1+1,f1);
        prev=row(mx+ux*0.8,mz+uz*0.8,R.w[i+1],nx,nz,W,NWW_COL,ux*sp,uz*sp);}
      const e=row(bx,bz,drop>0.8?R.w[i+1]:(R.w[i]+R.w[i+1])/2,nx,nz,R.W[i+1],NWW_COL,ux*sp,uz*sp);idx.push(prev,prev+1,e+1,prev,e+1,e);prev=e;}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setAttribute('fl',new THREE.Float32BufferAttribute(fl,2));g.setIndex(idx);g.computeVertexNormals();
  // (in the reflection snapshot too, as the sea is: else it saw the dark bed under a lake, and mirrored that)
  const m=new THREE.Mesh(g,nwWaterMat);m.frustumCulled=false;m.receiveShadow=true;m.layers.enable(REFL_LAYER);return m;}
// (main loop, new world: the water's mesh once the lakes and rivers are worked out)
function updateNwWater(){if(NWWAT.mesh||!nwWaterSetup())return;NWWAT.mesh=nwWaterMesh();scene.add(NWWAT.mesh);}

/* console: every river from source to mouth: its length, fall, steps, the most it cuts into or stands over the ground, and
   any place it goes uphill (there should be none) */
function nwWaterCheck(){nwWaterSetup();const out=NWWAT.lakes.map(L=>`lake ${L.k}${L.name?' ('+L.name+')':''}: level ${L.level.toFixed(1)} m, shore ${L.ring[0].toFixed(0)}..${L.ring[1].toFixed(0)}, bed ${L.bed.toFixed(0)}`);
  for(const R of NWWAT.rivers){let up=0,falls=0,cut=0,bank=0;for(let i=1;i<R.w.length;i++){if(R.w[i]>R.w[i-1]+1e-4)up++;if(R.w[i-1]-R.w[i]>0.8)falls++;}
    for(let i=0;i<R.w.length;i++){if(R.inL[i])continue;cut=Math.max(cut,R.g0[i]-R.w[i]);bank=Math.max(bank,R.w[i]-R.g0[i]);}
    out.push(`river ${R.k}${R.name?' ('+R.name+')':''}: ${R.src} to ${R.mouth}, ${(R.pts.length*NWR_STEP/1000).toFixed(1)} km, ${R.w[0].toFixed(0)} m down to ${R.w[R.w.length-1].toFixed(1)}, ${falls} falls, gorge up to ${cut.toFixed(0)} m, embankment up to ${bank.toFixed(1)} m, uphill: ${up}`);}
  return out.join('\n');}
export {NWK_RIM,NWK_CLIFFS,nwLakeShore,nwLakeCliff,NWR_NB,NWR_MIX,_nwC,NWR_BLEND,NWK_CURVE,NWK_REACH,NWR_BANK_H,NWK_RISE,NWK_P,NWK_DEEP,NWK_SILL,NWR_STEP,NWR_FALL,NWR_BANK,NWR_CELL,NWK_NAMES,NWR_NAMES,NWWAT,polyDistW,_nk,nwLakeNear,nwLakeCut,nwWaterSetup,nwRiverEach,
  nwCarve,nwWaterAt,NWW_U,nwWaterMat,NWW_COL,NWW_FOAM,nwWaterMesh,updateNwWater,nwWaterCheck};

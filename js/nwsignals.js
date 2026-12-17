/* ---------- the new world's traffic lights ---------- */
import * as THREE from 'three';
import {CH,hash2} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {SD_PAINT} from './surface.js';
import {NRD,NRD_CLS,NRD_PVH,NRD_STEP,NRD_Y} from './nwroads.js';
import {twFrame} from './index.js';  // (files loaded later: index.js runs every module in order)
// Step P4, part 2 of docs/new-world-build.md: traffic lights at a city's busy junctions: where one of its main roads
// (avenues, and the built road a radial carries on) meets another, but not round the market square (its ring has the
// right of way). A junction node is the side roads meeting one road at one point, as the traffic's (js/nwtraffic.js:
// a crossroads is two T-junctions at one point): the road's own two ways go together (group 0), the side roads' (group 1)
// half a cycle later; green NSL_G s, amber NSL_Y, all red NSL_AR, on the lights' own clock (NSL.t, run by
// updateNwTraffic). Cars stop at the line on red, and on amber if they can (nslLight, in updateNwTraffic and ntfCanGo).
// Each way in has a pole on its right at the kerb with a head facing the cars and a stop line across its lane (drawn by
// the tiles: nslDraw from nrdDraw); every lamp is one instanced mesh, lit by updateNwLights.

const NSL_G=14,NSL_Y=3,NSL_AR=2,NSL_CYC=2*(NSL_G+NSL_Y+NSL_AR),NSL_SEE=450,NSL_MAX=600;
const NSL={ver:-1,nodes:[],tiles:new Map(),lamps:[],t:0,mesh:null};
// (a city's main road: an avenue, or a built road carried on into it)
const nslBig=E=>!!(E.city||E.cityR)&&(E.C===NRD_CLS.avenue||!!E.cityR);
// does a junction node (its road M, the junctions J on it) get lights? the same for the traffic's nodes and the drawn ones
// (only where at least three of its ways lead somewhere: a way that ends within NSL_STUB without joining anything doesn't count;
// the owner, 2026-12-17: lights at a junction with hardly any road)
const NSL_STUB=150;
const nslWay=(E,i,k)=>E.closed||E.live.has(k)||Math.abs(E.s[k]-E.s[i])>NSL_STUB;
const nslWants=(M,J)=>{if(!nslBig(M)||M.kind==='square')return false;const im=J[0].im,S=J.filter(j=>nslBig(j.S)&&j.S.kind!=='square'&&nslWay(j.S,j.k,j.k===0?j.S.n-1:0));
  return S.length>0&&(nslWay(M,im,0)?1:0)+(nslWay(M,im,M.n-1)?1:0)+S.length>=3;};
const nslOff=(x,z)=>hash2(Math.round(x),Math.round(z))%(NSL_CYC*10)/10;
// the light for group g at a node with offset off: 'g', 'y' or 'r'
function nslAt(off,g){const t=((NSL.t+off+(g?NSL_CYC/2:0))%NSL_CYC+NSL_CYC)%NSL_CYC;return t<NSL_G?'g':t<NSL_G+NSL_Y?'y':'r';}
// the light for a traffic path P coming into its node (null: no lights there)
const nslLight=P=>P.node&&P.node.sig?nslAt(P.node.sig.off,P.E===P.node.M?0:1):null;

// the nodes with lights, each way in's pole and stop line, by tile (worked out again when the roads change)
function nslSetup(){NSL.ver=NRD.ms;NSL.nodes.length=0;NSL.tiles.clear();NSL.lamps.length=0;
  const G=[];for(const J of NRD.juncs){if(!J.S.city&&!J.M.city)continue;let N=G.find(N=>N.M===J.M&&Math.abs(N.im-J.im)<=3);if(!N)G.push(N={M:J.M,im:J.im,x:J.x,z:J.z,J:[]});N.J.push(J);}
  for(const N of G){if(!nslWants(N.M,N.J))continue;const M=N.M,g=Math.ceil((Math.max(...N.J.map(J=>J.S.C.hw))+5)/NRD_STEP),arms=[],off=nslOff(N.x,N.z);
    if(N.im-g>=1)arms.push({E:M,dir:1,i:N.im-g,grp:0});if(N.im+g<=M.n-2)arms.push({E:M,dir:-1,i:N.im+g,grp:0});
    for(const J of N.J){const S=J.S,c=Math.ceil((M.C.hw+1.8)/NRD_STEP);arms.push({E:S,dir:J.k===0?-1:1,i:J.k===0?c:S.n-1-c,grp:1});}
    for(const a of arms){const E=a.E,i=a.i,[px,pz]=E.pts[i],[nx,nz]=E.nrm[i],b=E.pts[Math.min(E.n-1,i+1)],f=E.pts[Math.max(0,i-1)];let tx=(b[0]-f[0])*a.dir,tz=(b[1]-f[1])*a.dir;const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
      const rx=nx*a.dir,rz=nz*a.dir,ox=-tx,oz=-tz,hw=E.C.hw,y=E.y[i]+NRD_Y;
      Object.assign(a,{px,pz,rx,rz,ox,oz,y,x:px+rx*(hw+0.6),z:pz+rz*(hw+0.6),yb:y+NRD_PVH,h:Math.atan2(ox,oz),hw,off});
      const key=wrapCX(Math.floor(a.x/CH))+','+wrapCZ(Math.floor(a.z/CH));let L=NSL.tiles.get(key);if(!L)NSL.tiles.set(key,L=[]);L.push(a);
      for(const [kind,dy] of [['r',3.55],['y',3.2],['g',2.85]])NSL.lamps.push({a,kind,x:a.x+ox*0.27,y:a.yb+dy,z:a.z+oz*0.27,h:a.h});}
    NSL.nodes.push({N,arms,off});}}
// a tile's poles and stop lines (from nrdDraw: P the props, boxes its solids, v the tile's coordinates)
function nslDraw(key,P,boxes,v){if(!NRD.ready)return;if(NSL.ver!==NRD.ms)nslSetup();
  for(const a of NSL.tiles.get(key)||[]){const [lx,,lz]=v(a.x,0,a.z),yb=a.yb;
    twFrame([P],lx,lz,a.h,()=>{P.cyl(0,yb,0,0.09,4.1,0x2b2d33,8,0.08,{top:false});P.box(0,yb+2.6,0.12,0.36,1.15,0.26,0x2b2d33);P.box(0,yb+3.78,0.12,0.42,0.06,0.34,0x2b2d33);});
    boxes.push([a.x-0.15,a.z-0.15,a.x+0.15,a.z+0.15,yb+4.1,yb-0.5]);
    // (the stop line across its lane, a little back from the way's end)
    const y=a.y+0.014,c=(al,ac)=>v(a.px+a.ox*al+a.rx*ac,y,a.pz+a.oz*al+a.rz*ac),q=[c(-0.2,0.15),c(0.2,0.15),c(0.2,a.hw-0.3),c(-0.2,a.hw-0.3)];
    const cr=(q[1][0]-q[0][0])*(q[2][2]-q[0][2])-(q[1][2]-q[0][2])*(q[2][0]-q[0][0]);P.uvy=SD_PAINT;P.quad(cr>0?q.reverse():q,[0,1,0],0xf2f2ee);P.uvy=undefined;}}
// (main loop) the lamps near the camera: one instanced mesh, each lit in its colour or dark
const NSL_COL={r:new THREE.Color(1,0.12,0.08),y:new THREE.Color(1,0.62,0.08),g:new THREE.Color(0.15,1,0.45),off:new THREE.Color(0.08,0.08,0.09)};
const _nslm=new THREE.Matrix4(),_nslq=new THREE.Quaternion(),_nsls=new THREE.Vector3(1,1,1),_nslp=new THREE.Vector3(),_nslu=new THREE.Vector3(0,1,0);
function updateNwLights(){if(!NRD.ready)return;if(NSL.ver!==NRD.ms)nslSetup();
  if(!NSL.mesh){const g=new THREE.SphereGeometry(0.13,10,6);g.scale(1,1,0.45);NSL.mesh=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:0xffffff}),NSL_MAX);NSL.mesh.frustumCulled=false;
    NSL.mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(NSL_MAX*3),3);NSL.mesh.count=0;scene.add(NSL.mesh);}  // (its colours made now, full size: setColorAt makes them only as long as count is)
  const cp=camera.position;let n=0;
  for(const L of NSL.lamps){if(n>=NSL_MAX)break;if(Math.abs(L.x-cp.x)>NSL_SEE||Math.abs(L.z-cp.z)>NSL_SEE)continue;
    _nslq.setFromAxisAngle(_nslu,L.h);_nslp.set(L.x,L.y,L.z);_nslm.compose(_nslp,_nslq,_nsls);NSL.mesh.setMatrixAt(n,_nslm);NSL.mesh.setColorAt(n,nslAt(L.a.off,L.a.grp)===L.kind?NSL_COL[L.kind]:NSL_COL.off);n++;}
  NSL.mesh.count=n;NSL.mesh.visible=n>0;NSL.mesh.instanceMatrix.needsUpdate=true;if(NSL.mesh.instanceColor)NSL.mesh.instanceColor.needsUpdate=true;}

export {NSL_G,NSL_Y,NSL_AR,NSL_CYC,NSL_SEE,NSL_MAX,NSL,nslBig,nslWants,nslOff,nslAt,nslLight,nslSetup,nslDraw,NSL_COL,
  updateNwLights,_nslm,_nslq,_nsls,_nslp,_nslu,NSL_STUB,nslWay};

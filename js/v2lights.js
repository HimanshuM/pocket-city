/* ---------- world v2: traffic lights on Sunset Cay ---------- */
import * as THREE from 'three';
import {CH,hash2} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {scene} from './renderer.js';
import {signalT} from './signals.js';
import {SD_PAINT} from './surface.js';
import {RD_HW,RD_NODES,RD_Y} from './v2roads.js';
import {TW_ZEB,arms,twFrame} from './v2town.js';
// The cay's busiest crossroads (RD_NODES with sig: the town's two on the Hill Road and the Coral Bridge's junction)
// have traffic lights. Each one's roads (arms(N), by angle) go in two groups, opposite roads together: one group green
// SG_G s, amber SG_Y, then all red SG_AR, then the other group the same (a cycle of SG_CYC s, each crossroads offset
// by its own amount), on the real clock (signalT, like the old world's lights). Cars (js/v2traffic.js, cayCanGo) stop
// at a stop line SG_BACK behind the mouth on red, and on amber if they can stop; on green they still give way to
// cars already in the junction. Every arm's zebra (js/v2town.js, Z.sigN, Z.arm) has a walk signal: walk from just
// after that road's traffic gets red until a few seconds before its green, then flashing (finish crossing), so the
// town's walkers (js/v2folk.js, tfZebOk) wait for it. On each arm a pole on the right of the incoming lane carries a
// head facing the traffic and a walk light facing across the road (drawn into the tiles: sigDraw); every lamp is one
// instanced mesh lit by updateCayLights (1 draw call).
const SG_G=11,SG_Y=3,SG_AR=1.5,SG_CYC=2*(SG_G+SG_Y+SG_AR),SG_BACK=6.8;
const CAY_SIG=Object.values(RD_NODES).filter(N=>N.sig);
for(const N of CAY_SIG){N.A=arms(N);N.A.forEach((a,k)=>a.grp=k%2);N.off=hash2(N.x|0,N.z|0)%SG_CYC;}
// the arm of node N a road comes in on
const sigArm=(N,E)=>N.A.findIndex(a=>a.E===E);
// seconds into group g's own cycle: green from 0, amber from SG_G, red from SG_G + SG_Y
const sgT=(N,g)=>{const t=(signalT+N.off)%SG_CYC;return g?(t-SG_CYC/2+SG_CYC)%SG_CYC:t;};
// the light for traffic coming in on arm k: 'g', 'y' or 'r'
function sigAt(N,k){const t=sgT(N,N.A[k].grp);return t<SG_G?'g':t<SG_G+SG_Y?'y':'r';}
const sigFor=(N,E)=>{const k=sigArm(N,E);return k<0?'g':sigAt(N,k);};
// the walk signal across arm k: 'w' walk, 'f' flashing (finish crossing), 'd' don't walk
function cayWalkAt(N,k){const t=sgT(N,N.A[k].grp),red=t-SG_G-SG_Y,toGreen=SG_CYC-t;if(red<1)return 'd';return toGreen>6?'w':toGreen>2?'f':'d';}
// each arm's zebra: which crossroads and arm it belongs to
for(const Z of TW_ZEB)if(Z.N&&Z.N.sig){Z.sigN=Z.N;Z.arm=Z.N.A.findIndex(a=>a.E===Z.E&&(a.first?Z.N===Z.E.a:Z.N===Z.E.b));if(Z.arm<0)Z.sigN=null;}
// where each arm's pole stands: on the right of the incoming lane, SG_BACK + 0.6 back from the mouth. out: along the
// road away from the junction (the head faces that way, at the cars coming in); rt: the right of the incoming lane
// (the road is the other way: the walk light faces it, across); h: twFrame's turn (its +z out, its +x rt)
function poleOf(N,a){const dx=a.p.nz,dz=-a.p.nx,ox=a.first?dx:-dx,oz=a.first?dz:-dz,rx=oz,rz=-ox,back=SG_BACK+0.6,side=RD_HW+0.7;
  return {x:a.p.x+ox*back+rx*side,z:a.p.z+oz*back+rz*side,y:a.p.y+RD_Y+0.15,h:Math.atan2(ox,oz),ox,oz,rx,rz};}
const SG_LAMPS=[];  // {N, k, kind: 'r' | 'y' | 'g' | 'w' (the walk light), x, y, z, h (the way it faces)}
for(const N of CAY_SIG)N.A.forEach((a,k)=>{const P=poleOf(N,a);a.pole=P;
  for(const [kind,dy] of [['r',3.55],['y',3.2],['g',2.85]])SG_LAMPS.push({N,k,kind,x:P.x+P.ox*0.27,y:P.y+dy,z:P.z+P.oz*0.27,h:P.h});
  SG_LAMPS.push({N,k,kind:'w',x:P.x-P.rx*0.23,y:P.y+2.0,z:P.z-P.rz*0.23,h:P.h-Math.PI/2});});
// the poles, heads and stop lines, drawn by the tile each pole is in
function sigDraw(k,cx,cz){const key=wrapCX(cx)+','+wrapCZ(cz),X=k.ox+(wrapCX(cx)-cx)*CH,Z=k.oz+(wrapCZ(cz)-cz)*CH;
  for(const N of CAY_SIG)for(const a of N.A){const P=a.pole;if(Math.floor(P.x/CH)+','+Math.floor(P.z/CH)!==key)continue;
    twFrame([k.P],P.x-X,P.z-Z,P.h,()=>{k.P.cyl(0,P.y,0,0.09,4.1,0x2b2d33,8,0.08,{top:false});k.P.box(0,P.y+2.6,0.12,0.36,1.15,0.26,0x2b2d33);k.P.box(0,P.y+3.78,0.12,0.42,0.06,0.34,0x2b2d33);
      k.P.box(-0.17,P.y+1.8,0,0.1,0.42,0.3,0x2b2d33);});  // (the head faces the traffic coming in; the walk light faces across the road)
    k.boxes.push([P.x-0.15,P.z-0.15,P.x+0.15,P.z+0.15,P.y+4.1,P.y-0.5]);
    // the stop line across the incoming lane
    const y=a.p.y+RD_Y+0.014,c=(along,across)=>[a.p.x+P.ox*along+P.rx*across-X,y,a.p.z+P.oz*along+P.rz*across-Z];
    const q=[c(SG_BACK-0.2,0.15),c(SG_BACK+0.2,0.15),c(SG_BACK+0.2,RD_HW-0.3),c(SG_BACK-0.2,RD_HW-0.3)],cr=(q[1][0]-q[0][0])*(q[2][2]-q[0][2])-(q[1][2]-q[0][2])*(q[2][0]-q[0][0]);
    k.P.uvy=SD_PAINT;k.P.quad(cr>0?q.reverse():q,[0,1,0],0xf2f2ee);k.P.uvy=undefined;}}
// the lamps: one instanced mesh, each lamp lit in its own colour or dark
const SG_COL={r:new THREE.Color(1,0.12,0.08),y:new THREE.Color(1,0.62,0.08),g:new THREE.Color(0.15,1,0.45),w:new THREE.Color(0.95,0.95,0.9),wr:new THREE.Color(1,0.3,0.1),off:new THREE.Color(0.08,0.08,0.09)};
const SGL={mesh:null};
function updateCayLights(){if(!SGL.mesh){const g=new THREE.SphereGeometry(0.13,10,6);g.scale(1,1,0.45);
    SGL.mesh=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:0xffffff}),SG_LAMPS.length);SGL.mesh.frustumCulled=false;scene.add(SGL.mesh);
    const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(1,1,1),up=new THREE.Vector3(0,1,0),p=new THREE.Vector3();
    SG_LAMPS.forEach((L,i)=>{q.setFromAxisAngle(up,L.h);p.set(L.x,L.y,L.z);m.compose(p,q,s);SGL.mesh.setMatrixAt(i,m);});SGL.mesh.instanceMatrix.needsUpdate=true;}
  const flash=Math.floor(signalT*2)%2===0;
  SG_LAMPS.forEach((L,i)=>{let c=SG_COL.off;if(L.kind==='w'){const w=cayWalkAt(L.N,L.k);c=w==='w'?SG_COL.w:w==='f'?(flash?SG_COL.wr:SG_COL.off):SG_COL.wr;}else if(sigAt(L.N,L.k)===L.kind)c=SG_COL[L.kind];SGL.mesh.setColorAt(i,c);});
  if(SGL.mesh.instanceColor)SGL.mesh.instanceColor.needsUpdate=true;}
export {SG_G,SG_Y,SG_AR,SG_CYC,SG_BACK,CAY_SIG,sigArm,sgT,sigAt,sigFor,cayWalkAt,poleOf,SG_LAMPS,sigDraw,SG_COL,SGL,updateCayLights};

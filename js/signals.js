/* ---------- traffic lights ---------- */
import * as THREE from 'three';
import {LOT,hash2} from './util.js';
import {cityAt,isCountry,isLand} from './worldplan.js';
import {scene} from './renderer.js';
import {chunks} from './world.js';
import {GC_A} from './estate.js';
import {kerbX} from './boulevard.js';
import {castleNode} from './castle.js';
import {DEPOT_NODES} from './index.js';  // (files loaded later: index.js runs every module in order)
// Junctions away from the coast have a signal head on the street-lamp pole at each corner. Each head faces the
// traffic that drives up to it on its right-hand side. A junction alternates north-south and east-west green, with
// yellow and a short all-red gap between, and each junction is offset in time so neighbours don't change together.
const SIG_CYCLE=28;let signalT=0;
const hasSignals=(nx,nz)=>!castleNode(nx,nz)&&!DEPOT_NODES.has(nx+','+nz)&&!(nx===GC_A[0]&&nz===GC_A[1])&&[[nx-1,nz-1],[nx,nz-1],[nx-1,nz],[nx,nz]].every(([x,z])=>isLand(x,z)&&!isCountry(x,z)&&!(cityAt(x,z)||{}).town&&!(cityAt(x,z)||{}).estate);  // (not in the countryside or a small town)  // only with land all round: no lights on the coast roads' junctions
// light for traffic on the north-south road (ew=0) or the east-west road (ew=1) at junction node (nx,nz)
const sigU=(nx,nz,ew)=>{const t=(signalT+hash2(nx,nz)%SIG_CYCLE)%SIG_CYCLE;return ew?(t+14)%SIG_CYCLE:t;};  // seconds into this road's cycle
function signalAt(nx,nz,ew){const u=sigU(nx,nz,ew);return u<10?'g':u<12.5?'y':'r';}
// the walk signal for people crossing the road whose traffic is `ew`: 'w' walk (from half a second after that traffic
// gets red), 'f' flashing (keep going, but don't start), 'd' don't walk. Flashing ends 2 s before its green.
function walkAt(nx,nz,ew){const u=sigU(nx,nz,ew);return u>=13&&u<19.5?'w':u>=19.5&&u<26?'f':'d';}
// called by makeChunk for the lamp at the chunk corner (sx,sz): a housing on the pole, facing the road
function signalHead(k,cx,cz,sx,sz){
  const nx=cx+(sx>0?1:0),nz=cz+(sz>0?1:0);if(!hasSignals(nx,nz))return;
  const jx=-sx,jz=-sz,fx=jx===jz?0:jx,fz=jx===jz?jz:0,lx=sx*(kerbX(cx,cz,sx)-1.2),lz=sz*(LOT-1.2);  // corner as seen from the junction
  k.P.box(lx+fx*0.25,2.6,lz+fz*0.25,fx?0.35:0.5,1.3,fx?0.5:0.35,0x2b2d33);
  k.signals.push({x:k.ox+lx+fx*0.46,z:k.oz+lz+fz*0.46,fx,fz,nx,nz,ew:fx?1:0});
  // two small walk signals lower down, each facing across a road for the people waiting on the far kerb
  for(const [px,pz] of [[sx,0],[0,sz]]){
    k.P.box(lx+px*0.2,1.7,lz+pz*0.2,px?0.26:0.36,0.55,px?0.36:0.26,0x2b2d33);
    k.signals.push({x:k.ox+lx+px*0.34,z:k.oz+lz+pz*0.34,fx:px,fz:pz,nx,nz,ew:px?0:1,walk:true});}
}
// the lit lamp of every head (and walk signal) is one instanced mesh: it moves to the red, yellow or green slot and takes that colour
const sigLamps=new THREE.InstancedMesh(new THREE.BoxGeometry(0.3,0.3,0.06),new THREE.MeshBasicMaterial(),1200);
sigLamps.frustumCulled=false;sigLamps.setColorAt(0,new THREE.Color());sigLamps.count=0;scene.add(sigLamps);
const SIG_COL={g:new THREE.Color(0x3dff6a),y:new THREE.Color(0xffc21a),r:new THREE.Color(0xff2a2a),w:new THREE.Color(0xd6fff0),d:new THREE.Color(0xff7a1a),off:new THREE.Color(0x2a1a10)},SIG_Y={r:3.55,y:3.25,g:2.95};
const _sm=new THREE.Matrix4(),_sq=new THREE.Quaternion(),_sp=new THREE.Vector3(),_s1=new THREE.Vector3(1,1,1),_sy=new THREE.Vector3(0,1,0);
// which lamp of a head (or walk signal) is lit: a SIG_COL key ('off' = a flashing walk signal's dark half)
function sigLampState(s){
  if(!s.walk)return signalAt(s.nx,s.nz,s.ew);
  const st=walkAt(s.nx,s.nz,s.ew);return st==='f'?(signalT%0.8<0.4?'d':'off'):st;}
function updateSignals(dt){
  signalT=(signalT+dt)%(SIG_CYCLE*1000);let n=0;
  for(const ch of chunks.values())for(const s of ch.signals){if(n>=1200)break;
    const st=sigLampState(s);_sp.set(s.x,s.walk?1.97:SIG_Y[st],s.z);_sq.setFromAxisAngle(_sy,Math.atan2(s.fx,s.fz));
    sigLamps.setMatrixAt(n,_sm.compose(_sp,_sq,_s1));sigLamps.setColorAt(n,SIG_COL[st]);n++;}
  sigLamps.count=n;sigLamps.instanceMatrix.needsUpdate=true;sigLamps.instanceColor.needsUpdate=true;
}
export {SIG_CYCLE,signalT,hasSignals,sigU,signalAt,walkAt,signalHead,sigLamps,SIG_COL,SIG_Y,_sm,_sq,_sp,_s1,_sy,
  sigLampState,updateSignals};

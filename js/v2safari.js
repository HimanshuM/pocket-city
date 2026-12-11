/* ---------- world v2: the safari trucks of Wildwood Safari Park ---------- */
import * as THREE from 'three';
import {clamp,rng} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {bakePerson} from './cruise.js';
import {oBoxMake} from './collision.js';
import {crowdMat,sitPose,standPose} from './people.js';
import {signText} from './depots.js';
import {player} from './player.js';
import {carThud} from './audio.js';
import {toast} from './save.js';
import {v2H} from './v2.js';
import {WD_FENCE,WD_GW,WD_STATION,WD_TGATES,WD_TRACK} from './v2wild.js';
import {AN} from './v2animals.js';
// Two open-top safari trucks (SFT) drive the park's track (WD_TRACK, js/v2wild.js) all day: from Safari Station just
// inside the main gates through The Savanna, Elephant Valley, Rhino Plains and Lion Rock and back, standing at the
// station (SF_DWELL) and a little while at each viewing stop (by the water holes, the mud wallow, the lions), where
// the driver tells you about the animals if you're aboard. The way (SF_PATH: the track's points, distance along it,
// heading, a speed limit from the bends and the gates; heights looked up the first time they're needed) is worked out
// at load. A truck stops for you on foot, the other truck, a gate that isn't open yet and an animal on the track (one
// that stays there long enough is nudged off it). The gates in the paddocks' fences (WD_TGATES) slide open as a truck
// comes and shut behind it: their leaves are one instanced mesh, solid while they're shut (safariBoxes, in
// gatherBoxes). Each truck is a model of its own (safariModel: 2 draw calls), hidden beyond SFT_SEE. Riding is the
// Azure shuttle's (js/v2cart.js): player.cart = {C, safari: true, seat}, so everything that knows you're on a cart
// knows; E beside a truck standing at the station climbs on (nearSafari), E at the station gets you off onto the
// platform (safariExit; nowhere else: it's a wild animal park).
const SF_V=5.5,SF_GATE_V=2.5,SF_ACC=0.9,SF_BRK=1.4,SF_LAT=1.0,SF_DWELL=30,SFT_SEE=650,SF_HW=1.15,SF_HL=3.1;
const SF_SEAT=[-0.5,1.72,0.4];  // (your seat: the second row, on the left: across, its top above the ground, along)
const SF_STOPS_AT=[[17000,-1800,'Safari Station',SF_DWELL,null],
  [17440,-1972,'the water hole',16,'The driver stops by the water hole. "Giraffes, zebras and impala all come down here to drink. The giraffes have to splay their legs to reach!"'],
  [18262,-1975,'Elephant Valley',16,'"Our elephants. The big female leading them is the matriarch: the herd goes where she goes."'],
  [17790,-1490,'the mud wallow',14,'"The rhinos love a roll in the mud. It keeps them cool and stops them getting sunburnt."'],
  [17330,-1540,'Lion Rock',18,'"Keep your arms inside, please! Lions sleep most of the day, but they can run at 80 km/h."']];
const SF_PATH=[],SF_STOPS=[];
(()=>{const P=SF_PATH,T=WD_TRACK,n=T.length;let s=0;
  for(let i=0;i<n;i++){if(i)s+=Math.hypot(T[i][0]-T[i-1][0],T[i][1]-T[i-1][1]);P.push({x:T[i][0],z:T[i][1],s,h:0,v:SF_V,y:null});}
  SF_PATH.len=s+Math.hypot(T[0][0]-T[n-1][0],T[0][1]-T[n-1][1]);
  for(let i=0;i<n;i++){const a=P[(i-2+n)%n],b=P[(i+2)%n];P[i].h=Math.atan2(-(b.x-a.x),-(b.z-a.z));}
  for(let i=0;i<n;i++){const a=P[(i-2+n)%n],b=P[(i+2)%n],da=Math.atan2(b.x-P[i].x,b.z-P[i].z)-Math.atan2(P[i].x-a.x,P[i].z-a.z),k=Math.abs(Math.atan2(Math.sin(da),Math.cos(da)))/Math.max(0.5,Math.hypot(b.x-a.x,b.z-a.z)/2);
    P[i].v=Math.min(SF_V,Math.sqrt(SF_LAT/Math.max(k,1e-4)));for(const G of WD_TGATES)if(Math.hypot(P[i].x-G.x,P[i].z-G.z)<10)P[i].v=Math.min(P[i].v,SF_GATE_V);}
  for(let pass=0;pass<2;pass++)for(let i=n-1;i>=0;i--){const b=P[(i+1)%n],d=b.s>P[i].s?b.s-P[i].s:1;P[i].v=Math.min(P[i].v,Math.sqrt(b.v*b.v+2*SF_BRK*d));}
  for(const [x,z,name,dwell,say] of SF_STOPS_AT){let bi=0,bd=1e9;P.forEach((p,i)=>{const d=Math.hypot(p.x-x,p.z-z);if(d<bd){bd=d;bi=i;}});SF_STOPS.push({name,dwell,say,s:P[bi].s,station:!say});}
  SF_STOPS.sort((a,b)=>a.s-b.s);})();
const sfY=p=>p.y===null?(p.y=v2H(p.x,p.z)):p.y;
function sfAt(s){const P=SF_PATH,L=P.len;s=((s%L)+L)%L;let lo=0,hi=P.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(P[m].s<=s)lo=m;else hi=m-1;}
  const a=P[lo],b=P[(lo+1)%P.length],d=(b.s>a.s?b.s:L)-a.s,t=clamp((s-a.s)/Math.max(d,1e-6),0,1);
  return {x:a.x+(b.x-a.x)*t,y:sfY(a)+(sfY(b)-sfY(a))*t,z:a.z+(b.z-a.z)*t,h:a.h+Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h))*t,v:Math.min(a.v,b.v)};}
function sfNext(s){const L=SF_PATH.len,m=((s%L)+L)%L;for(const T of SF_STOPS)if(T.s>m+0.02)return [T,T.s-m];return [SF_STOPS[0],SF_STOPS[0].s+L-m];}

/* the truck: facing -z, wheels on y 0; three rows of benches stepping up behind the cab, a canvas sunshade */
const SF_ROWS=[[-0.9,1.57],[0.4,1.72],[1.7,1.87]];  // (each row: along, its seat's top)
function safariModel(seed){const B=new GB(),G=new GB(),r=rng(seed),KH=0x7d7a4a,DK=0x2b2d33,CV=0xe6dcc0,WD=0x6a4a2a,SE=0x5a3a24;
  B.box(0,0.55,0.1,2.2,0.35,6.0,DK);
  for(const z of [-1.95,1.9])for(const s of [-1,1]){B.tube(s*0.85,0.5,z,s*1.2,0.5,z,0.5,0.5,0x1a1a1a,12);B.tube(s*1.2,0.5,z,s*1.23,0.5,z,0.25,0.25,0x9a9a90,8);}
  B.box(0,0.9,-2.45,2.1,0.6,1.2,KH);B.box(0,0.95,-3.07,1.6,0.42,0.05,DK);B.box(0,0.9,-1.4,2.24,0.75,1.0,KH);
  for(const s of [-1,1])B.box(s*1.0,1.5,-1.86,0.08,0.95,0.08,DK);B.box(0,2.42,-1.86,2.1,0.08,0.08,DK);B.box(0,1.62,-1.86,2.0,0.75,0.03,0xa9c4cc);
  B.box(-0.5,1.0,-1.25,0.6,0.45,0.5,SE);B.box(-0.5,1.45,-1.02,0.6,0.5,0.08,SE);B.tube(-0.5,1.75,-1.6,-0.5,1.8,-1.5,0.2,0.2,DK,10);
  B.box(0,1.0,0.8,2.3,0.12,4.4,WD);for(const s of [-1,1])B.box(s*1.12,1.12,0.8,0.08,0.6,4.4,KH);B.box(0,1.12,3.0,2.3,0.6,0.08,KH);B.box(0,0.62,3.2,1.0,0.08,0.35,DK);
  SF_ROWS.forEach(([z,top],i)=>{B.box(0,1.12,z,2.0,top-1.12,0.5,SE);B.box(0,top,z+0.28,2.0,0.5,0.08,SE);});
  for(const z of [-1.86,0.3,2.95])for(const s of [-1,1])B.box(s*1.1,1.12,z,0.07,1.75,0.07,DK);
  B.box(0,2.85,0.55,2.45,0.08,5.0,CV);for(const s of [-1,1])B.box(s*1.24,2.7,0.55,0.03,0.18,5.0,0xc8b88a);
  for(const s of [-1,1]){signText(G,'WILDWOOD SAFARI',s*1.17,1.3,0.8,0.04,0xf4e6c0,s>0?'+x':'-x');B.box(s*1.165,1.25,0.8,0.02,0.28,2.6,0x4a3020);}
  for(const s of [-1,1]){G.box(s*0.72,1.0,-3.1,0.26,0.18,0.04,0xfff4dc);G.box(s*0.9,0.75,3.05,0.18,0.1,0.04,0xff3a30);}
  bakePerson(B,-0.5,0,-1.25,0,-1,'sit',r,[0x5a4a32,0x3e5a2a,0x1a1a1a],1.45);
  SF_ROWS.forEach(([z,top],i)=>{for(const x of [-0.5,0.5]){if(i===1&&x<0)continue;if(r()<0.55)bakePerson(B,x,0,z,0,-1,'sit',r,undefined,top);}});
  return {body:B.build(),glow:G.build()};}
const SFT=[{s:0,v:0,wait:SF_DWELL*0.6,stop:null,blk:0,safari:true},{s:0,v:0,wait:8,stop:null,blk:0,safari:true}];
SFT[0].s=SF_STOPS.find(T=>T.station).s;SFT[1].s=SFT[0].s+SF_PATH.len/2;
function safariMake(C,k){const M=safariModel(5501+k*31),g=new THREE.Group();g.rotation.order='YXZ';
  const b=new THREE.Mesh(M.body,propMat);b.castShadow=true;b.receiveShadow=true;g.add(b);g.add(new THREE.Mesh(M.glow,glowMat));scene.add(g);C.obj=g;C.h=0;}

/* the gates: a leaf each, sliding along its fence beside the gap (open 0..1) */
const SFG={mesh:null,open:WD_TGATES.map(()=>0),box:WD_TGATES.map(()=>null),y:WD_TGATES.map(()=>null)};
function gateMesh(){const B=new GB(),w=WD_GW*2-0.1,DK=0x5a4a32;
  B.box(0,0,0,w,0.12,0.1,DK);B.box(0,0.94,0,w,0.1,0.1,DK);B.box(0,0.45,0,w,0.06,0.06,DK);for(const s of [-1,1])B.box(s*(w/2-0.05),0,0,0.12,1.04,0.12,DK);
  for(let x=-w/2+0.5;x<w/2;x+=0.5)B.box(x,0,0,0.05,1.0,0.05,0x6a5a42);
  const m=new THREE.InstancedMesh(B.build(),crowdMat,WD_TGATES.length);m.setColorAt(0,new THREE.Color());m.castShadow=true;m.frustumCulled=false;scene.add(m);return m;}
function gateLeaf(i){const G=WD_TGATES[i],F=WD_FENCE[G.P.fence],o=SFG.open[i],along=G.ax==='x'?[1,0]:[0,1],inn=G.ax==='x'?(G.z===G.P.z0?1:-1):(G.x===G.P.x0?1:-1),off=o*(WD_GW*2+0.2);
  const x=G.x+along[0]*off+(G.ax==='z'?inn*0.35:0)*o,z=G.z+along[1]*off+(G.ax==='x'?inn*0.35:0)*o;if(SFG.y[i]===null)SFG.y[i]=v2H(G.x,G.z);
  return {x,z,y:SFG.y[i],h:G.ax==='x'?0:Math.PI/2,sy:F.h};}
const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_p=new THREE.Vector3(),_s=new THREE.Vector3();
function updateGates(dt,on){if(!on){if(SFG.mesh)SFG.mesh.visible=false;return;}if(!SFG.mesh)SFG.mesh=gateMesh();SFG.mesh.visible=true;
  WD_TGATES.forEach((G,i)=>{let near=false;for(const C of SFT){const q=sfAt(C.s);if(Math.hypot(q.x-G.x,q.z-G.z)<24)near=true;}
    SFG.open[i]=clamp(SFG.open[i]+(near?dt:-dt)*0.45,0,1);const L=gateLeaf(i);
    _e.set(0,L.h,0);_q.setFromEuler(_e);_m.compose(_p.set(L.x,L.y,L.z),_q,_s.set(1,L.sy,1));SFG.mesh.setMatrixAt(i,_m);
    SFG.box[i]=oBoxMake(L.x,L.z,L.h,WD_GW,0.15,L.y+L.sy,L.y-0.5);});
  SFG.mesh.count=WD_TGATES.length;SFG.mesh.instanceMatrix.needsUpdate=true;}

/* driving */
// the distance to whatever's in the way ahead (or null): you on foot, the other truck, a gate not yet open, an animal (that one, too)
function sfBlocked(C){const p=player,foot=!p.car&&!p.cart&&!p.heli&&!p.boat&&!p.inside;
  for(let d=3.5;d<=16;d+=1.5){const q=sfAt(C.s+d);
    if(foot&&Math.hypot(p.x-q.x,p.z-q.z)<1.8&&Math.abs(p.y-q.y)<2.5)return [d,null];
    for(const o of SFT)if(o!==C&&o.obj&&Math.hypot(o.obj.position.x-q.x,o.obj.position.z-q.z)<3)return [d,null];
    for(let i=0;i<WD_TGATES.length;i++){const G=WD_TGATES[i];if(SFG.open[i]<0.97&&Math.hypot(G.x-q.x,G.z-q.z)<1.6)return [d,null];}
    for(const a of AN.list){if(Math.abs(a.x-q.x)>6||Math.abs(a.z-q.z)>6)continue;if(Math.hypot(a.x-q.x,a.z-q.z)<1.4+a.K.len*a.sc*0.45)return [d,a];}}
  return null;}
// an animal standing in the way a while: it wanders off to one side of the track
function sfNudge(a,q){const rx=Math.cos(q.h),rz=-Math.sin(q.h),sd=((a.x-q.x)*rx+(a.z-q.z)*rz)>=0?1:-1,P=a.P;
  a.tx=clamp(a.x+rx*sd*16,P.x0+7,P.x1-7);a.tz=clamp(a.z+rz*sd*16,P.z0+7,P.z1-7);a.st='walk';}
function updateSafari(dt){const c=camera.position;let near=false;
  for(let k=0;k<SFT.length;k++){const C=SFT[k];
    if(C.wait>0){C.wait-=dt;C.v=0;}
    else{const [T,dS]=sfNext(C.s),here=sfAt(C.s);let vt=Math.min(here.v,sfAt(C.s+5).v,Math.sqrt(2*SF_BRK*Math.max(0,dS-0.3)));
      const b=sfBlocked(C);if(b){const [d,a]=b;vt=Math.min(vt,d<4.5?0:Math.sqrt(2*SF_BRK*(d-4.5)));if(C.v<0.3){C.blk+=dt;if(a&&C.blk>4){sfNudge(a,here);C.blk=0;}}}else C.blk=0;
      C.v+=clamp(vt-C.v,-SF_BRK*2*dt,SF_ACC*dt);C.v=Math.max(0,C.v);
      if((dS<0.4||C.v*dt>=dS-0.05)&&C.v<2){C.s+=dS;C.v=0;C.wait=T.dwell;C.stop=T;if(player.cart&&player.cart.C===C&&T.say)toast(T.say);}else{C.s+=C.v*dt;if(C.v>0.5)C.stop=null;}}
    const q=sfAt(C.s),see=Math.hypot(q.x-c.x,q.z-c.z)<SFT_SEE;if(see)near=true;
    if(!C.obj){if(!see)continue;safariMake(C,k);}
    C.h=q.h;const ya=sfAt(C.s-2).y,yb=sfAt(C.s+2).y;C.obj.position.set(q.x,q.y,q.z);C.obj.rotation.set(Math.atan2(yb-ya,4),q.h,0);C.obj.visible=see;}
  updateGates(dt,near);}
// solid: the trucks (not the one you're on) and the gates' leaves
function safariBoxes(x,z){const out=[];if(x<16900||x>18700||z<-2200||z>-1300)return out;
  for(const C of SFT){if(!C.obj||player.cart&&player.cart.C===C)continue;const q=C.obj.position;if(Math.abs(q.x-x)>30||Math.abs(q.z-z)>30)continue;out.push(oBoxMake(q.x,q.z,C.h,SF_HW,SF_HL,q.y+2.9,q.y-0.3));}
  for(const b of SFG.box)if(b&&Math.abs(b[0]-x)<30&&Math.abs(b[1]-z)<30)out.push(b);return out;}
/* riding */
function nearSafari(){const p=player;if(p.car||p.cart||p.heli||p.boat||p.bus||p.taxi||p.train||p.inside||p.sit||p.swim||p.board)return null;
  for(const C of SFT)if(C.obj&&C.v<0.3&&C.stop&&C.stop.station&&C.wait>0){const q=C.obj.position,dx=p.x-q.x,dz=p.z-q.z,c=Math.cos(C.h),sn=Math.sin(C.h);  // (beside it, anywhere along its length)
    if(Math.abs(dx*c-dz*sn)<SF_HW+2.6&&Math.abs(dx*sn+dz*c)<SF_HL+0.5)return C;}return null;}
function safariBoard(C){const p=player;p.cart={C,safari:true,seat:SF_SEAT};if(C.wait<6)C.wait=6;p.vy=0;sitPose(p.man);carThud(0.05);
  toast('Aboard the safari truck: once round the park, about a quarter of an hour. Press E back at Safari Station to get off.');}
const safariCanExit=()=>{const C=player.cart.C;return C.v<0.3&&!!C.stop&&C.stop.station;};
function safariExit(){const p=player,C=p.cart.C;
  if(!safariCanExit()){toast(C.v>0.3?'Wait until the truck stops':'Not here: it\'s a wild animal enclosure! You can get off back at Safari Station.');return;}
  const rx=Math.cos(C.h),rz=-Math.sin(C.h),q=C.obj.position;p.x=q.x-rx*3.4;p.z=q.z-rz*3.4;p.y=(WD_STATION.yz?WD_STATION.yz(p.z):q.y)+0.05;p.h=C.h;p.cart=null;standPose(p.man);
  p.man.g.rotation.set(0,p.h,0);p.man.g.position.set(p.x,p.y,p.z);if(C.wait>0&&C.wait<3)C.wait=3;carThud(0.05);}
const safariMode=()=>{const C=player.cart.C;if(C.stop&&C.wait>0)return 'Safari truck · at '+C.stop.name+' · goes on in '+Math.ceil(C.wait)+' s';return 'Safari truck · next: '+sfNext(C.s)[0].name;};
const safariHint=tp=>{const C=nearSafari();return C?tp+' to ride the safari truck (leaves in '+Math.ceil(C.wait)+' s)':null;};
function safariOnMini(mg){mg.fillStyle='#7d7a4a';for(const C of SFT){if(!C.obj)continue;const q=C.obj.position;mg.beginPath();mg.arc(q.x,q.z,3.5,0,7);mg.fill();}}
export {SF_V,SF_GATE_V,SF_ACC,SF_BRK,SF_LAT,SF_DWELL,SFT_SEE,SF_HW,SF_HL,SF_SEAT,SF_STOPS_AT,SF_PATH,SF_STOPS,sfY,sfAt,
  sfNext,SF_ROWS,safariModel,SFT,safariMake,SFG,gateMesh,gateLeaf,updateGates,sfBlocked,sfNudge,updateSafari,
  safariBoxes,nearSafari,safariBoard,safariCanExit,safariExit,safariMode,safariHint,safariOnMini,_m,_q,_e,_p,_s};

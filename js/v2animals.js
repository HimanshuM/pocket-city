/* ---------- world v2: the safari park's animals ---------- */
import * as THREE from 'three';
import {rng} from './util.js';
import {camera,scene} from './renderer.js';
import {GB} from './geometry.js';
import {crowdMat} from './people.js';
import {dayT} from './daynight.js';
import {v2H} from './v2.js';
import {WD_DECKS,WD_PADS} from './v2wild.js';
// The animals of Wildwood Safari Park (js/v2wild.js): each kind a model in three parts, its body, its head (on a
// pivot at the neck, so it dips to graze or drink) and one leg (hung from its hip, swung as it walks, folded under it
// lying down), every animal of a kind one instance of each: three draw calls a kind (ANIM_KINDS), placed each frame by
// updateAnimals while the camera is near the park. Models face -z, standing on y 0. Each animal lives in its
// paddock (WD_PADS: its herd), with a life of its own: grazing, wandering near the herd, down to the water hole to
// drink, now and then a run (zebras, impala); lions mostly lie about; at night most stand still or lie down.
const GREY=0x8e8a84,EGREY=0x9a958d,IVORY=0xe8e0cc,TAN=0xd9a85a,PATCH=0x8a5426,ZW=0xf2f0ea,ZK=0x1e1e1e,IMP=0xbf8648,BELLY=0xf0e6d6,TAWNY=0xc8913a,MANE=0x6a3a1a,RGREY=0x8a8780,HORN=0x6a6258,HOOF=0x2a2018;
// a body part along z in stripes (alternate colours), round, from z0 to z1 at height y, radius r0..r1 (bulging by b in the middle)
function stripes(B,y0,y1,z0,z1,r0,r1,b,n,cols,x=0){for(let i=0;i<n;i++){const t0=i/n,t1=(i+1)/n,r=t=>r0+(r1-r0)*t+b*Math.sin(Math.PI*t);
  B.tube(x,y0+(y1-y0)*t0,z0+(z1-z0)*t0,x,y0+(y1-y0)*t1,z0+(z1-z0)*t1,r(t0),r(t1),cols[i%cols.length],10);}}
// a giraffe's coat: the vertices added since i0 darkened to its patches (a Voronoi pattern of seeds scattered over
// the box [x0, y0, z0] to [x1, y1, z1]), pale where two patches meet
function coat(B,i0,box,n,seed){const r=rng(seed),S=[];for(let i=0;i<n;i++)S.push([box[0]+r()*(box[3]-box[0]),box[1]+r()*(box[4]-box[1]),box[2]+r()*(box[5]-box[2])]);
  const k=[138/217,84/168,38/90];
  for(let i=i0;i<B.p.length/3;i++){const x=B.p[i*3],y=B.p[i*3+1],z=B.p[i*3+2];let d1=1e9,d2=1e9;for(const [a,b,c] of S){const d=Math.hypot(x-a,y-b,z-c);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
    if(d2-d1>0.07)for(let j=0;j<3;j++)B.c[i*3+j]*=k[j];}}
// the kinds: parts (built in their own frame: the head about its pivot, the leg hanging from its hip at 0), where the
// head and legs are on the body, how they move (speed, stride, how far the head goes down), how they behave
const ANIM_KINDS={
  elephant:{v:1.1,stride:2.4,graze:-0.25,drink:-0.4,turn:0.7,len:3.6,ai:'graze',head:[0,2.6,-1.6],legs:[[-0.68,1.7,-1.15],[0.68,1.7,-1.15],[-0.68,1.7,1.15],[0.68,1.7,1.15]],
    body:B=>{B.blob(0,1.05,0,2.3,2.4,3.8,GREY,{seg:10,rings:6});B.tube(0,2.6,1.85,0,1.5,2.05,0.07,0.04,GREY,4);},
    headB:B=>{B.blob(0,-0.95,-0.45,1.7,1.8,1.6,GREY,{seg:9,rings:5});for(const s of [-1,1]){B.blob(s*0.95,-0.85,-0.15,0.25,1.6,1.4,EGREY,{seg:7,rings:4});B.tube(s*0.42,-0.4,-0.95,s*0.5,-1.0,-1.7,0.11,0.03,IVORY,6);B.blob(s*0.55,0.0,-0.95,0.12,0.12,0.12,0x222222);}
      B.tube(0,-0.05,-1.1,0,-1.0,-1.45,0.32,0.24,GREY,8);B.tube(0,-1.0,-1.45,0,-1.85,-1.55,0.24,0.16,GREY,8);B.tube(0,-1.85,-1.55,0,-2.15,-1.8,0.16,0.13,GREY,8);},
    leg:B=>{B.cyl(0,-1.7,0,0.42,1.7,GREY,8,0.4);B.cyl(0,-1.7,0,0.46,0.12,0xb0aba0,8);}},
  giraffe:{v:1.5,stride:3.0,graze:-0.15,drink:-1.15,turn:0.8,len:2.2,ai:'browse',head:[0,2.75,-0.85],legs:[[-0.3,2.0,-0.8],[0.3,2.0,-0.8],[-0.3,2.0,0.8],[0.3,2.0,0.8]],
    body:B=>{const i0=B.p.length/3;B.blob(0,1.75,0,1.05,1.15,2.1,TAN,{seg:22,rings:14});coat(B,i0,[-0.6,1.75,-1.1,0.6,2.95,1.1],70,71);
      B.tube(0,2.5,1.05,0,1.6,1.2,0.04,0.03,TAN,4);B.blob(0,1.45,1.18,0.12,0.25,0.12,HOOF,{seg:5,rings:3});},
    headB:B=>{const i0=B.p.length/3;stripes(B,0,2.1,0,-0.75,0.3,0.15,0,16,[TAN]);coat(B,i0,[-0.35,-0.1,-0.9,0.35,2.2,0.35],40,72);
      B.tube(0,0.2,0.25,0,2.0,-0.6,0.05,0.04,0x7a4a20,4);  // (the mane)
      B.blob(0,1.95,-1.25,0.34,0.38,0.8,TAN,{seg:7,rings:4});B.blob(0,1.88,-1.55,0.26,0.26,0.3,0xb08040,{seg:6,rings:3});
      for(const s of [-1,1]){B.cyl(s*0.09,2.28,-1.05,0.04,0.25,0x4a2a10,5);B.blob(s*0.2,2.22,-1.0,0.2,0.08,0.12,TAN,{seg:5,rings:3});}},
    leg:B=>{B.cyl(0,-2.0,0,0.1,2.0,TAN,6,0.13);B.cyl(0,-2.0,0,0.11,0.12,HOOF,6);}},
  zebra:{v:1.3,stride:1.7,graze:-1.05,drink:-1.1,turn:1.4,len:1.9,ai:'graze',run:6.5,head:[0,1.45,-0.85],legs:[[-0.22,0.95,-0.68],[0.22,0.95,-0.68],[-0.22,0.95,0.7],[0.22,0.95,0.7]],
    body:B=>{stripes(B,1.2,1.22,-0.95,0.95,0.36,0.38,0.06,14,[ZW,ZK]);B.blob(0,0.86,-0.95,0.7,0.68,0.4,ZW,{seg:7,rings:4});B.blob(0,0.88,0.92,0.74,0.7,0.42,ZW,{seg:7,rings:4});
      B.tube(0,1.4,1.05,0,0.75,1.25,0.04,0.03,ZW,4);B.blob(0,0.62,1.24,0.1,0.2,0.1,ZK,{seg:5,rings:3});},
    headB:B=>{stripes(B,0,0.6,0,-0.42,0.24,0.17,0,4,[ZW,ZK]);B.tube(0,0.28,0.1,0,0.85,-0.38,0.06,0.05,ZK,4);
      B.tube(0,0.62,-0.44,0,0.43,-0.6,0.17,0.15,ZW,8);B.tube(0,0.43,-0.6,0,0.27,-0.73,0.15,0.13,ZK,8);B.tube(0,0.27,-0.73,0,0.1,-0.86,0.13,0.11,ZW,8);B.blob(0,0.0,-0.9,0.2,0.18,0.16,ZK,{seg:6,rings:3});
      for(const s of [-1,1])B.tube(s*0.08,0.7,-0.42,s*0.14,0.92,-0.36,0.05,0.02,ZW,4);},
    leg:B=>{stripes(B,0,-0.85,0,0,0.085,0.06,0,5,[ZW,ZK]);B.cyl(0,-0.95,0,0.065,0.1,ZK,6);}},
  antelope:{v:1.4,stride:1.5,graze:-1.0,drink:-1.05,turn:1.6,len:1.4,ai:'graze',run:8,head:[0,1.12,-0.68],legs:[[-0.15,0.78,-0.5],[0.15,0.78,-0.5],[-0.15,0.78,0.5],[0.15,0.78,0.5]],
    body:B=>{B.tube(0,0.98,-0.72,0,0.98,0.68,0.29,0.28,IMP,10);B.blob(0,0.7,-0.75,0.5,0.55,0.3,IMP,{seg:6,rings:3});B.blob(0,0.72,0.66,0.52,0.56,0.32,IMP,{seg:6,rings:3});B.blob(0,0.68,0,0.44,0.22,1.1,BELLY,{seg:7,rings:3});
      B.blob(0,0.78,0.78,0.3,0.36,0.12,BELLY,{seg:5,rings:3});},
    headB:B=>{B.tube(0,0,0,0,0.42,-0.26,0.13,0.09,IMP,6);B.tube(0,0.42,-0.27,0,0.16,-0.55,0.12,0.07,IMP,6);B.blob(0,0.08,-0.6,0.12,0.1,0.1,0x2a2018,{seg:5,rings:3});
      for(const s of [-1,1]){B.tube(s*0.05,0.48,-0.26,s*0.16,0.82,-0.14,0.03,0.012,0x3a2a1a,4);B.tube(s*0.16,0.82,-0.14,s*0.1,0.98,-0.22,0.012,0.008,0x3a2a1a,4);B.tube(s*0.07,0.45,-0.22,s*0.2,0.55,-0.16,0.05,0.02,IMP,4);}},
    leg:B=>{B.cyl(0,-0.78,0,0.045,0.78,IMP,5,0.07);B.cyl(0,-0.78,0,0.05,0.08,HOOF,5);}},
  lion:{v:1.1,stride:1.6,graze:0,drink:-0.7,turn:1.2,len:1.8,ai:'lion',head:[0,0.95,-0.85],legs:[[-0.22,0.72,-0.6],[0.22,0.72,-0.6],[-0.22,0.72,0.62],[0.22,0.72,0.62]],
    body:B=>{B.blob(0,0.55,0,0.74,0.72,1.85,TAWNY,{seg:8,rings:5});B.blob(0,0.55,0,0.6,0.25,1.3,0xe0b878,{seg:6,rings:3});B.tube(0,1.0,0.88,0,0.45,1.45,0.05,0.04,TAWNY,4);B.blob(0,0.32,1.48,0.14,0.22,0.14,MANE,{seg:5,rings:3});
      B.blob(0,0.38,-0.72,1.05,1.05,0.8,MANE,{seg:8,rings:5});},  // (the mane, on the body behind the head)
    headB:B=>{B.blob(0,-0.3,-0.25,0.55,0.55,0.6,TAWNY,{seg:7,rings:4});B.blob(0,-0.22,-0.55,0.3,0.25,0.25,0xe0b878,{seg:6,rings:3});B.blob(0,-0.07,-0.66,0.1,0.07,0.06,0x2a1a10,{seg:4,rings:2});
      for(const s of [-1,1])B.blob(s*0.2,0.18,-0.18,0.14,0.14,0.07,TAWNY,{seg:5,rings:3});},
    leg:B=>{B.cyl(0,-0.72,0,0.11,0.72,TAWNY,6,0.13);B.blob(0,-0.74,-0.06,0.22,0.12,0.26,TAWNY,{seg:5,rings:3});}},
  rhino:{v:0.9,stride:1.8,graze:-0.55,drink:-0.6,turn:0.8,len:3.0,ai:'graze',head:[0,1.25,-1.45],legs:[[-0.45,0.8,-0.9],[0.45,0.8,-0.9],[-0.45,0.8,0.9],[0.45,0.8,0.9]],
    body:B=>{B.blob(0,0.55,0,1.4,1.45,3.1,RGREY,{seg:10,rings:6});B.blob(0,1.72,-0.75,0.8,0.32,0.9,RGREY,{seg:6,rings:3});B.tube(0,1.4,1.5,0,0.9,1.65,0.05,0.03,RGREY,4);},
    headB:B=>{B.blob(0,-0.7,-0.6,0.72,0.72,1.25,RGREY,{seg:8,rings:5});B.tube(0,-0.32,-1.05,0,0.3,-1.2,0.16,0.0,HORN,6);B.tube(0,-0.18,-0.72,0,0.12,-0.76,0.11,0.0,HORN,5);
      for(const s of [-1,1]){B.tube(s*0.25,-0.05,-0.1,s*0.33,0.22,-0.02,0.08,0.03,RGREY,5);B.blob(s*0.3,-0.45,-0.75,0.07,0.07,0.07,0x1a1a1a,{seg:4,rings:2});}},
    leg:B=>{B.cyl(0,-0.8,0,0.25,0.8,RGREY,8,0.27);B.cyl(0,-0.8,0,0.27,0.08,0x5a564e,8);}}};
// the young and the lionesses share their kind's models at another size (or without the mane)
const ANIM_ALIAS={calf:['elephant',0.55],lioness:['lioness',0.9]};
ANIM_KINDS.lioness={...ANIM_KINDS.lion,body:B=>{B.blob(0,0.55,0,0.7,0.68,1.8,TAWNY,{seg:8,rings:5});B.blob(0,0.55,0,0.56,0.24,1.25,0xe0b878,{seg:6,rings:3});B.tube(0,0.98,0.86,0,0.45,1.4,0.05,0.04,TAWNY,4);B.blob(0,0.32,1.43,0.13,0.2,0.13,MANE,{seg:5,rings:3});}};

/* the instanced meshes: made the first time the camera comes near */
const AN={on:false,list:[],M:null};
function animMeshes(){const M={};const mk=(f,n)=>{const B=new GB();f(B);const m=new THREE.InstancedMesh(B.build(),crowdMat,n);m.setColorAt(0,new THREE.Color());m.count=0;m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;m.visible=false;scene.add(m);return m;};
  for(const id in ANIM_KINDS){const K=ANIM_KINDS[id],n=AN.list.filter(a=>a.id===id).length;if(!n)continue;M[id]={body:mk(K.body,n),head:mk(K.headB,n),leg:mk(K.leg,n*4)};}return M;}
// every animal: in its paddock, placed from a fixed seed (where they are when you first come)
function animMake(){const r=rng(4242);
  for(const P of WD_PADS){const H=animHome(P);for(const [kind,n] of P.herd){const [id,sc]=ANIM_ALIAS[kind]||[kind,1];const K=ANIM_KINDS[id],c=animSpot(P,r,H,60);
    for(let i=0;i<n;i++){const [x,z]=animSpot(P,r,c,18);AN.list.push({id,K,P,x,z,h:r()*Math.PI*2,sc:sc*(0.92+r()*0.16),tint:0.88+r()*0.12,st:'graze',t:r()*20,tx:x,tz:z,ph:r()*6.3,v:0,pitch:K.graze,tilt:0,low:0,r:rng(900+AN.list.length)});}}}}
// where a paddock's animals like to be: by its water hole, else toward the lookout's side (a herd drifts back to it)
function animHome(P){if(P.pond)return [P.pond.x,P.pond.z];const D=WD_DECKS.find(D=>D.P===P);return D?[D.x,D.f<0?P.z1-50:P.z0+50]:[(P.x0+P.x1)/2,(P.z0+P.z1)/2];}
// a free spot in the paddock (near (nx, nz) if given): clear of its fence and its water hole
function animSpot(P,r,near,rad=35){for(let k=0;k<30;k++){let x,z;if(near){x=near[0]+(r()*2-1)*rad;z=near[1]+(r()*2-1)*rad;}else{x=P.x0+8+r()*(P.x1-P.x0-16);z=P.z0+8+r()*(P.z1-P.z0-16);}
  if(x<P.x0+7||x>P.x1-7||z<P.z0+7||z>P.z1-7)continue;if(P.pond&&Math.hypot(x-P.pond.x,z-P.pond.z)<P.pond.r+2.5)continue;return [x,z];}return [(P.x0+P.x1)/2,(P.z0+P.z1)/2];}
// what an animal does next
function animNext(a){const K=a.K,P=a.P,r=a.r,night=dayT<0.25||dayT>0.83;
  const herd=AN.list.filter(b=>b.P===P&&b.id===a.id||b.P===P&&(a.id==='lioness'||a.id==='lion')&&(b.id==='lion'||b.id==='lioness'));let cx=0,cz=0;for(const b of herd){cx+=b.x;cz+=b.z;}cx/=herd.length;cz/=herd.length;{const H=animHome(P),d=Math.hypot(cx-H[0],cz-H[1]),k=d>70?0.5:0.15;cx+=(H[0]-cx)*k;cz+=(H[1]-cz)*k;}
  const go=(x,z,st='walk')=>{a.tx=x;a.tz=z;a.st=st;};
  if(K.ai==='lion'){const q=r();if(night?q<0.85:q<0.6){a.st='rest';a.t=40+r()*140;return;}if(q<0.75){a.st='stand';a.t=8+r()*20;return;}const [x,z]=animSpot(P,r,[cx,cz],45);go(x,z);return;}
  if(night){const q=r();if(q<0.85){a.st='stand';a.t=30+r()*90;return;}}
  const q=r();
  if(P.pond&&q<0.14){const g=Math.atan2(a.z-P.pond.z,a.x-P.pond.x)+(r()-0.5)*0.8,d=P.pond.r+1.6+K.len*0.3;go(P.pond.x+Math.cos(g)*d,P.pond.z+Math.sin(g)*d,'todrink');return;}
  if(K.run&&q<0.2){const [x,z]=animSpot(P,r,null);go(x,z,'run');return;}
  if(q<0.6){const [x,z]=animSpot(P,r,[cx,cz],K.ai==='browse'?50:28);go(x,z);return;}
  a.st=K.ai==='browse'&&r()<0.5?'stand':'graze';a.t=6+r()*22;}
const AN_T={mB:new THREE.Matrix4(),mP:new THREE.Matrix4(),mT:new THREE.Matrix4(),q:new THREE.Quaternion(),e:new THREE.Euler(0,0,0,'YXZ'),one:new THREE.Vector3(1,1,1),col:new THREE.Color(),p3:new THREE.Vector3(),s3:new THREE.Vector3(),h3:new THREE.Vector3()};  // (reused every frame)
function updateAnimals(dt){const c=camera.position;
  let near=false;for(const P of WD_PADS){const dx=Math.max(P.x0-c.x,0,c.x-P.x1),dz=Math.max(P.z0-c.z,0,c.z-P.z1);if(Math.hypot(dx,dz)<450){near=true;break;}}
  if(!near){if(AN.on){for(const id in AN.M)for(const m of Object.values(AN.M[id]))m.visible=false;AN.on=false;}return;}
  if(!AN.list.length)animMake();if(!AN.M)AN.M=animMeshes();AN.on=true;dt=Math.min(dt,0.1);
  const cnt={},{mB,mP,mT,q,e,one,col,p3,s3,h3}=AN_T;
  for(const a of AN.list){const K=a.K;let vt=0;
    // the state: standing about runs out of time; walking ends at its spot
    if(a.st==='walk'||a.st==='run'||a.st==='todrink'){const dx=a.tx-a.x,dz=a.tz-a.z,d=Math.hypot(dx,dz);
      if(d<1.2){if(a.st==='todrink'){a.st='drink';a.t=12+a.r()*25;a.h=Math.atan2(-(a.P.pond.x-a.x),-(a.P.pond.z-a.z));}else{a.st=K.ai==='lion'?'stand':'graze';a.t=6+a.r()*20;}}
      else{const want=Math.atan2(-dx,-dz);let dh=want-a.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));const tr=K.turn*(a.st==='run'?1.6:1)*dt;a.h+=Math.max(-tr,Math.min(tr,dh));
        vt=(a.st==='run'?K.run:K.v)*(Math.abs(dh)>1.2?0.3:1);}}
    else{a.t-=dt;if(a.t<=0)animNext(a);}
    a.v+=(vt-a.v)*Math.min(1,dt*(a.st==='run'?1.5:2.5));
    if(a.v>0.01){a.x-=Math.sin(a.h)*a.v*dt;a.z-=Math.cos(a.h)*a.v*dt;}
    // keep apart from the others (a little push), inside the fence
    for(const b of AN.list){if(b===a||b.P!==a.P)continue;const dx=a.x-b.x,dz=a.z-b.z,d=Math.hypot(dx,dz),m=(a.K.len*a.sc+b.K.len*b.sc)*0.45;if(d<m&&d>1e-3){const p=(m-d)*0.5*Math.min(1,dt*4);a.x+=dx/d*p;a.z+=dz/d*p;}}
    const P=a.P;a.x=Math.max(P.x0+3,Math.min(P.x1-3,a.x));a.z=Math.max(P.z0+3,Math.min(P.z1-3,a.z));
    // the pose: the head down grazing or drinking, the legs in step, lying down
    const pt=a.st==='graze'?K.graze:a.st==='drink'?K.drink:a.st==='rest'?-0.1:0;a.pitch+=(pt-a.pitch)*Math.min(1,dt*1.5);
    const lowT=a.st==='rest'?1:0;a.low+=(lowT-a.low)*Math.min(1,dt*0.8);
    a.ph+=a.v/(K.stride*(a.st==='run'?1.6:1))*Math.PI*2*dt/a.sc;
    const sw=a.v>0.05?Math.min(a.st==='run'?0.75:0.42,0.15+a.v*0.18):0;
    const s=a.sc,len=K.len*s;
    // the ground under it, front and back: looked up again only once it's moved or turned a little (v2H isn't cheap)
    if(!a.gy||Math.abs(a.x-a.gy[3])+Math.abs(a.z-a.gy[4])>0.5||Math.abs(a.h-a.gy[5])>0.2)a.gy=[v2H(a.x,a.z),v2H(a.x-Math.sin(a.h)*len*0.5,a.z-Math.cos(a.h)*len*0.5),v2H(a.x+Math.sin(a.h)*len*0.5,a.z+Math.cos(a.h)*len*0.5),a.x,a.z,a.h];
    const [y0,yf,yb]=a.gy;
    const hip=K.legs[0][1],drop=a.low*(hip-0.28)*s,bob=sw?Math.abs(Math.sin(a.ph))*0.04*a.v*s:0;
    e.set(Math.atan2(yf-yb,len),a.h,0);q.setFromEuler(e);mB.compose(p3.set(a.x,Math.min(y0,(yf+yb)/2)+0.02-drop+bob,a.z),q,s3.set(s,s,s));
    const ms=AN.M[a.id],i=cnt[a.id]=(cnt[a.id]||0);cnt[a.id]++;col.setScalar(a.tint);
    ms.body.setMatrixAt(i,mB);ms.body.setColorAt(i,col);
    e.set(a.pitch,0,0);q.setFromEuler(e);mT.compose(h3.fromArray(K.head),q,one);mP.multiplyMatrices(mB,mT);ms.head.setMatrixAt(i,mP);ms.head.setColorAt(i,col);
    for(let l=0;l<4;l++){const L=K.legs[l],ph=a.ph+(l===0||l===3?0:Math.PI),fold=a.low*(l<2?1.45:-1.45);
      e.set(Math.sin(ph)*sw*(1-a.low)+fold,0,0);q.setFromEuler(e);mT.compose(h3.fromArray(L),q,one);mP.multiplyMatrices(mB,mT);ms.leg.setMatrixAt(i*4+l,mP);ms.leg.setColorAt(i*4+l,col);}}
  for(const id in AN.M){const ms=AN.M[id],n=cnt[id]||0;ms.body.count=ms.head.count=n;ms.leg.count=n*4;for(const m of Object.values(ms)){m.visible=n>0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}}}
export {AN_T,animHome,GREY,EGREY,IVORY,TAN,PATCH,ZW,ZK,IMP,BELLY,TAWNY,MANE,RGREY,HORN,HOOF,stripes,ANIM_KINDS,
  ANIM_ALIAS,AN,animMeshes,animMake,animSpot,animNext,updateAnimals,coat};

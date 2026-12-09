import * as THREE from 'three';
import {R0,clamp} from './util.js';
import {camera,scene} from './renderer.js';
import {player} from './player.js';
import {bikeHit,driverFlee,fireSound,glassBreak,haloMat,toast} from './index.js';  // (files loaded later: index.js runs every module in order)
/* ---------- damage ----------
   Crashes (js/crash.js) dent cars. A dent is {x, y, z, nx, nz, d, r} in the car's own frame (facing -z, y up from the
   ground): where it was hit, the way the metal was pushed (inward, flat), how deep and how wide. The body's points
   near it move in (more toward its middle, a little uneven so it looks crumpled: dmgCrinkle), their normals tilt
   into the dent so the light shows its shape, and the paint there goes darker and scuffed.
   Car models are shared by every car of the same type and colour (carGeo), so a car gets its own copies the first
   time it's dented (dmgGeo: a copy of each model it wears, kept in c.dg by the shared one, with the untouched
   points in userData; every dent is worked out again from those, so dents add up but never run away).
   c.dmg (0..1) is how damaged it is: your car loses top speed and pull (drive()), pulls toward a smashed front
   corner, and from DMG_SMOKE up the bonnet smokes, darker the worse it is. A hard hit on a corner breaks that
   lamp (c.lampOut: front left, front right, rear left, rear right): it goes dark, no halo, no light from it.
   Hard hits throw sparks. Bikes don't dent. A traffic car recycled far away is mended (dmgRepair). */
const DMG_MAX=14,DMG_SMOKE=0.45,DMG_MOVE=0.5;  // dents a car keeps, damage from which it smokes, the furthest a point moves
const DAMAGED=new Set();
const dmgCrinkle=(x,y,z)=>{const h=Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453;return 0.7+0.6*(h-Math.floor(h));};
// a copy of shared model g that this car can dent (g itself while it's undamaged)
function dmgGeo(c,g){if(!c.dents||!c.dents.length||!g)return g;if(g.userData.dent)return g;
  const dg=c.dg||(c.dg=new Map());let d=dg.get(g);
  if(!d){d=g.clone();d.userData={dent:true,src:g,P:g.attributes.position.array.slice(),N:g.attributes.normal.array.slice(),C:g.attributes.color.array.slice(),lamps:g===c.rig.children[1].userData.src0};
    dg.set(g,d);dmgApply(c,d);}
  return d;}
// work out a dented copy again from its untouched points with all the car's dents
function dmgApply(c,g){const U=g.userData,P=U.P,N=U.N,C=U.C,p=g.attributes.position.array,n=g.attributes.normal.array,col=g.attributes.color.array,D=c.dents,lamp=U.lamps,T=c.T;
  for(let i=0;i<P.length;i+=3){const x=P[i],y=P[i+1],z=P[i+2];let mx=0,my=0,mz=0,gx=0,gy=0,gz=0,w=0;
    for(const e of D){const dx=x-e.x,dy=y-e.y,dz=z-e.z,R2=e.r*e.r,q=(dx*dx+dz*dz)/R2+dy*dy/(R2*2.2);if(q>=1)continue;
      const f=(1-q)*(1-q),k=e.d*f*dmgCrinkle(x,y,z);mx+=e.nx*k;mz+=e.nz*k;w=Math.max(w,f*Math.min(1,e.d/0.12));
      // the dent's slope: its height grows toward the middle, so the surface (and its normal) tilts that way
      const s=e.d*4*(1-q)*1.6;gx-=s*dx/R2;gy-=s*dy/(R2*2.2);gz-=s*dz/R2;}
    const m=Math.hypot(mx,my,mz);if(m>DMG_MOVE){const k=DMG_MOVE/m;mx*=k;mz*=k;}
    p[i]=x+mx;p[i+1]=y+my;p[i+2]=z+mz;
    let ax=N[i]+gx,ay=N[i+1]+gy,az=N[i+2]+gz;const al=Math.hypot(ax,ay,az)||1;n[i]=ax/al;n[i+1]=ay/al;n[i+2]=az/al;
    // scuffed paint (darker, greyer); a broken lamp goes dark
    const out=lamp&&c.lampOut&&Math.abs(z)>T.hl*0.6&&c.lampOut[(z<0?0:2)+(x<0?0:1)];
    // (burning, it chars toward black: c.burn)
    const ch=(c.burn||0)*0.93;
    if(out||lamp&&ch>0.5){col[i]=C[i]*0.08;col[i+1]=C[i+1]*0.08;col[i+2]=C[i+2]*0.08;}
    else{const s=0.5*w;for(let j=0;j<3;j++)col[i+j]=(C[i+j]*(1-s)+0.16*s)*(1-ch)+0.035*ch;}}
  for(const a of ['position','normal','color'])g.attributes[a].needsUpdate=true;g.computeBoundingSphere();}
// every mesh the car wears, and the models it switches between (carLod), to its own dented copies; then each worked out again
function dmgRefresh(c){
  const L=c.rig.children[1];if(L&&!L.userData.src0)L.userData.src0=L.geometry;
  for(const m of c.rig.children)if(m.isMesh&&m.geometry&&m.geometry.attributes.color)m.geometry=dmgGeo(c,m.geometry);
  if(c.gs)for(const k in c.gs)c.gs[k]=dmgGeo(c,c.gs[k]);
  for(const g of c.dg.values())dmgApply(c,g);}
// a dent where the car was hit: (px, pz) in the world, pushed in along (nx, nz) (into the car), dv its change of speed in m/s
function carDent(c,px,pz,nx,nz,dv){c.shook=Math.max(c.shook||0,dv);if(c.T.bike){bikeHit(c,dv,nx,nz);return;}if(dv<1.5)return;  // (a bike throws its rider: js/bikefall.js) (shook: how hard the driver was jolted, js/reactions.js)
  const s=Math.sin(c.h),co=Math.cos(c.h),q=c.obj.position,T=c.T,wx=px-q.x,wz=pz-q.z;
  const lx=clamp(wx*co-wz*s,-T.hw,T.hw),lz=clamp(wx*s+wz*co,-T.hl,T.hl),dx=nx*co-nz*s,dz=nx*s+nz*co,dl=Math.hypot(dx,dz)||1;
  const d=clamp(dv*0.028,0.03,0.32),r=clamp(0.45+dv*0.04,0.5,1.15),y=Math.min(0.62,(T.hy||0.75)*0.9);
  c.dents=c.dents||[];let e=c.dents.find(o=>Math.hypot(o.x-lx,o.z-lz)<0.45);
  if(e){e.d=Math.min(0.45,e.d+d*0.7);e.r=Math.max(e.r,r);}
  else{if(c.dents.length>=DMG_MAX){c.dents.sort((a,b)=>b.d-a.d);c.dents.pop();}c.dents.push({x:lx,y,z:lz,nx:dx/dl,nz:dz/dl,d,r});}
  // a lamp in the dent breaks on a hard hit
  let broke=false;if(dv>3.5){c.lampOut=c.lampOut||[false,false,false,false];
    for(let i=0;i<4;i++){const ax=(i%2?1:-1)*T.hw*0.68,az=(i<2?-1:1)*T.hl;if(!c.lampOut[i]&&Math.hypot(ax-lx,az-lz)<r*0.9){c.lampOut[i]=true;broke=true;}}}
  const dead0=c.eng==='dead';c.dmg=Math.min(1,(c.dmg||0)+dv/40);if(c.dmg>=DMG_SMOKE)DAMAGED.add(c);
  // the engine: dies for good at 100%; badly damaged, a hard hit may stall it; already dead, a hard hit may set it alight
  if(c.dmg>=1&&!dead0)engineDie(c);
  else if(!dead0&&c.dmg>=DMG_STALL_HIT&&dv>=5&&R0()<0.5)engineStall(c);
  else if(dead0&&dv>=FIRE_DV&&!c.fire&&!c.burnt&&R0()<FIRE_P)igniteCar(c);
  dmgRefresh(c);
  const cd=Math.hypot(q.x-camera.position.x,q.z-camera.position.z);if(broke&&cd<50)glassBreak(clamp(dv/12,0.2,1)*(1-cd/50));
  if(dv>3)sparks(px,q.y+y,pz,Math.min(40,dv*2.5|0),-nx,-nz);}
// a wall pushed the car along (nx, nz): dent it at the point of its outline facing the wall
function carDentWall(c,nx,nz,dv){const s=Math.sin(c.h),co=Math.cos(c.h),T=c.T,lx=-(nx*co-nz*s),lz=-(nx*s+nz*co);
  const t=Math.min(T.hw/Math.max(Math.abs(lx),1e-3),T.hl/Math.max(Math.abs(lz),1e-3)),ax=lx*t,az=lz*t,q=c.obj.position;
  carDent(c,q.x+ax*co+az*s,q.z-ax*s+az*co,nx,nz,dv);}
// as new: back to the shared models (a traffic car recycled out of sight)
function dmgRepair(c){c.eng=null;c.drvOut=false;c.shook=0;c.fire=null;c.burnt=false;c.burn=0;FIRES.delete(c);if(!c.dg)return;
  for(const m of c.rig.children)if(m.geometry&&m.geometry.userData.dent)m.geometry=m.geometry.userData.src;
  if(c.gs)for(const k in c.gs)if(c.gs[k].userData.dent)c.gs[k]=c.gs[k].userData.src;
  for(const g of c.dg.values())g.dispose();c.dg=null;c.dents=null;c.dmg=0;c.lampOut=null;DAMAGED.delete(c);}
const lampOk=(c,i)=>!c.lampOut||!c.lampOut[i];
// your car's steering pulls toward a smashed front corner (a share of a full turn; + = to the right)
function dmgPull(c){let s=0;if(c.dents)for(const e of c.dents)if(e.z<-c.T.hl*0.4)s+=Math.sign(e.x)*e.d;return clamp(s*0.25,-0.07,0.07);}

/* sparks and smoke: two pools of points simulated here (like the tyre spray, js/weather.js), sized in metres like
   the halos; sparks glow (added on top), smoke is soft and grey. Each is one draw call, only while any show. */
function dmgPoints(N,additive){const P=new Float32Array(N*3),G=new THREE.BufferGeometry();
  const S={k0:new Float32Array(N),N,P,V:new Float32Array(N*3),age:new Float32Array(N),life:new Float32Array(N),size:new Float32Array(N),a:new Float32Array(N),k:new Float32Array(N),fl:new Float32Array(N),next:0,G};
  G.setAttribute('position',new THREE.BufferAttribute(P,3).setUsage(THREE.DynamicDrawUsage));
  G.setAttribute('psize',new THREE.BufferAttribute(S.size,1).setUsage(THREE.DynamicDrawUsage));
  G.setAttribute('palpha',new THREE.BufferAttribute(S.a,1).setUsage(THREE.DynamicDrawUsage));
  G.setAttribute('pk',new THREE.BufferAttribute(S.k,1).setUsage(THREE.DynamicDrawUsage));
  S.mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
    uniforms:{scale:haloMat.uniforms.scale,c0:{value:new THREE.Color()},c1:{value:new THREE.Color()}},
    vertexShader:`attribute float psize,palpha,pk;uniform float scale;varying float vA,vK;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp(psize*scale/max(-mv.z,0.1),${additive?'1.5':'0.0'},300.0);vA=palpha;vK=pk;}`,
    fragmentShader:`uniform vec3 c0,c1;varying float vA,vK;void main(){vec2 p=gl_PointCoord*2.0-1.0;float r=dot(p,p);if(r>1.0)discard;
  gl_FragColor=vec4(mix(c0,c1,vK),vA*${additive?'(1.0-r)':'(1.0-r)*(1.0-r)'});}`});
  S.pts=new THREE.Points(G,S.mat);S.pts.frustumCulled=false;S.pts.renderOrder=3;S.pts.visible=false;scene.add(S.pts);return S;}
// (made on first use: haloMat comes from js/nightlights.js, loaded after this file)
let SPARK=null,SMOKE=null,FLAME=null;
function dmgInit(){if(SPARK)return;SPARK=dmgPoints(400,true);SMOKE=dmgPoints(900,false);FLAME=dmgPoints(500,true);
  FLAME.mat.uniforms.c0.value.setRGB(1,0.78,0.32);FLAME.mat.uniforms.c1.value.setRGB(0.75,0.14,0.02);
  SPARK.mat.uniforms.c0.value.setRGB(1,0.85,0.45);SPARK.mat.uniforms.c1.value.setRGB(0.9,0.25,0.05);}
function dmgEmit(S,x,y,z,vx,vy,vz,life,k,fl=-1e9){const i=S.next;S.next=(S.next+1)%S.N;S.fl[i]=fl;S.P[i*3]=x;S.P[i*3+1]=y;S.P[i*3+2]=z;S.V[i*3]=vx;S.V[i*3+1]=vy;S.V[i*3+2]=vz;S.age[i]=0;S.life[i]=life;S.k[i]=k;}
// n sparks at (x, y, z), thrown mostly along (fx, fz) and up
function sparks(x,y,z,n,fx,fz){dmgInit();for(let i=0;i<n;i++){const sp=3+R0()*7,a=(R0()-0.5)*2.4,c=Math.cos(a),s=Math.sin(a);
  dmgEmit(SPARK,x,y,z,(fx*c-fz*s)*sp,1+R0()*4,(fx*s+fz*c)*sp,0.3+R0()*0.5,0,y-0.55);}}  // (they bounce on the ground under the hit)
function updateDamage(dt){dmgInit();updateFires(dt);
  // smoke from the bonnets of badly damaged cars near the camera
  const cp=camera.position;
  for(const c of DAMAGED){if(!c.obj.parent||(c.dmg||0)<DMG_SMOKE){DAMAGED.delete(c);continue;}
    const q=c.obj.position;if(!c.obj.visible||Math.abs(q.x-cp.x)>120||Math.abs(q.z-cp.z)>120)continue;
    const k=clamp((c.dmg-DMG_SMOKE)/(1-DMG_SMOKE),0,1),s=Math.sin(c.h),co=Math.cos(c.h),b=c.T.hl-0.7;
    c.smk=(c.smk||0)+dt*(6+k*30);
    while(c.smk>=1){c.smk--;dmgEmit(SMOKE,q.x-s*b+(R0()-0.5)*0.6,q.y+1.0,q.z-co*b+(R0()-0.5)*0.6,(R0()-0.5)*0.5,1.1+R0()*0.8,(R0()-0.5)*0.5,1.8+R0()*1.6+k,k);}}
  for(const [S,smoke] of [[SPARK,false],[SMOKE,true],[FLAME,'f']]){let live=0;const {P,V,age,life,size,a,k}=S;
    for(let i=0;i<S.N;i++){if(life[i]<=0){a[i]=0;continue;}age[i]+=dt;const t=age[i]/life[i];if(t>=1){life[i]=0;a[i]=0;continue;}live++;
      if(smoke==='f'){V[i*3]+=(R0()-0.5)*6*dt;V[i*3+2]+=(R0()-0.5)*6*dt;V[i*3+1]+=2.5*dt;size[i]=S.k0[i]*(1-t*0.7);a[i]=0.55*Math.min(1,t*8)*(1-t);k[i]=t;}  // flames: lick upward, shrink, yellow to red
      else if(smoke){const d=Math.exp(-dt*0.8);V[i*3]*=d;V[i*3+2]*=d;V[i*3+1]*=Math.exp(-dt*0.4);size[i]=0.6+t*(2.6+k[i]*1.5);a[i]=(0.32+0.3*k[i])*Math.min(1,t*6)*(1-t);}
      else{V[i*3+1]-=12*dt;size[i]=0.09;a[i]=1-t;k[i]=t;}
      P[i*3]+=V[i*3]*dt;P[i*3+1]+=V[i*3+1]*dt;P[i*3+2]+=V[i*3+2]*dt;
      if(P[i*3+1]<S.fl[i]){P[i*3+1]=S.fl[i];if(V[i*3+1]<0){V[i*3+1]*=-0.3;V[i*3]*=0.6;V[i*3+2]*=0.6;}}}
    S.pts.visible=live>0;if(live)for(const n of ['position','psize','palpha','pk'])S.G.attributes[n].needsUpdate=true;}
  // grey smoke, lit like the haze around it (a darker grey at night), going black as the car gets worse
  SMOKE.mat.uniforms.c0.value.copy(scene.fog.color).multiplyScalar(0.7).addScalar(0.2);SMOKE.mat.uniforms.c1.value.setRGB(0.07,0.07,0.075);}

/* the engine (c.eng: null running, 'stall', 'crank' while you try to start it, 'dead'). Only matters for the car you
   drive: from DMG_STALL_RANDOM it cuts out now and then by itself, and from DMG_STALL_HIT a hard hit may stall it;
   holding W (or S) cranks it, and each DMG_CRANK seconds it catches or not, less likely the worse the damage.
   At 100% it dies for good: that car never starts again (traffic leaves such a car in the road: crashRecover). */
const DMG_STALL_HIT=0.75,DMG_STALL_RANDOM=0.8,DMG_CRANK=1.2;
const engineRuns=c=>!c.eng;
function engineSay(c,msg){if(c===player.car)toast(msg);}
function engineStall(c){if(c.eng)return;c.eng='stall';c.crank=0;engineSay(c,'The engine stalled. Hold W to restart it');}
function engineDie(c){c.eng='dead';engineSay(c,'The engine is wrecked. This car won\'t start again');}
// from drive(): your car's engine; returns the throttle the engine can give (braking always works)
function engineStep(c,dt,th){
  if(c.ign>0){c.ign-=dt;if(c.ign<=0){c.ign=0;c.blip=true;}return 0;}  // (starting up after you get in: js/carboard.js)
  if(!c.eng&&(c.dmg||0)>=DMG_STALL_RANDOM&&Math.abs(c.v)>1&&R0()<(c.dmg-DMG_STALL_RANDOM)*0.15*dt)engineStall(c);  // (about once a minute at 90%)
  if(c.eng==='stall'||c.eng==='crank'){
    if(th){c.eng='crank';c.crank+=dt;
      if(c.crank>=DMG_CRANK){c.crank=0;if(R0()<clamp(1-((c.dmg||0)-0.6)*1.6,0.3,0.95)){c.eng=null;engineSay(c,'The engine started');}}}
    else{c.eng='stall';c.crank=0;}}
  if(!c.eng)return th;
  return th<0&&c.v>0.5?th:0;}  // (stalled: you still have brakes, but no power, forward or back)
function engineText(c){return c.burnt?' · burnt out':c.fire?' · ON FIRE, get out (E)':c.eng==='dead'?' · engine dead':c.eng==='crank'||c.ign>0?' · starting…':c.eng==='stall'?' · stalled (hold W)':'';}

/* fire: hard to start. Only a car whose engine is already dead (100% damage) can catch fire, and only from another
   hard hit (a change of speed of FIRE_DV, ~25 km/h, or more), and then only FIRE_P of the time. It burns from the
   bonnet, spreading over the car, for FIRE_T seconds (flames, thick black smoke, a flickering orange light at night,
   crackling), charring the car black (c.burn), then goes out: c.burnt, a smoking shell. */
const FIRE_DV=7,FIRE_P=0.35,FIRE_T=32,FIRES=new Set();
function igniteCar(c){if(c.T.bike)return;c.fire={t:0};c.eng='dead';FIRES.add(c);DAMAGED.add(c);driverFlee(c);
  if(c===player.car)toast('Your car is on fire! Get out (E)');}
// how strongly a car burns, 0..1: catching over 5 s, full until 22 s, dying down by FIRE_T
const fireI=c=>{const t=c.fire?c.fire.t:0;return t<5?t/5:t<22?1:clamp((FIRE_T-t)/(FIRE_T-22),0,1);};
function updateFires(dt){const cp=camera.position;let near=1e9;
  for(const c of FIRES){const F=c.fire;if(!F||!c.obj.parent){FIRES.delete(c);continue;}
    F.t+=dt;const I=fireI(c),q=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h),T=c.T;
    c.burn=clamp(F.t/24,0,1);F.rc=(F.rc||0)-dt;if(F.rc<=0){F.rc=0.5;dmgRefresh(c);}  // (charring: the colours worked out again twice a second)
    if(F.t>=FIRE_T){c.fire=null;c.burnt=true;c.burn=1;FIRES.delete(c);dmgRefresh(c);continue;}
    const d=Math.hypot(q.x-cp.x,q.z-cp.z);near=Math.min(near,d/Math.max(I,0.05));if(d>150)continue;
    // flames: from the bonnet at first, then along the whole car
    const reach=clamp(F.t/10,0,1)*T.hl*1.6;F.fa=(F.fa||0)+dt*70*I;
    while(F.fa>=1){F.fa--;const along=-T.hl+0.6+R0()*reach,ac=(R0()-0.5)*T.hw*1.4,i=FLAME.next;
      dmgEmit(FLAME,q.x-s*-along+co*ac,q.y+0.8+R0()*0.4,q.z-co*-along-s*ac,(R0()-0.5)*0.6,1.5+R0()*1.5,(R0()-0.5)*0.6,0.5+R0()*0.6,0);FLAME.k0[i]=0.6+R0()*0.9*I;}
    F.sa=(F.sa||0)+dt*22*I;
    while(F.sa>=1){F.sa--;dmgEmit(SMOKE,q.x+(R0()-0.5)*T.hw*2,q.y+1.6,q.z+(R0()-0.5)*T.hw*2,(R0()-0.5)*0.8,2.2+R0()*1.2,(R0()-0.5)*0.8,3+R0()*2.5,1);}
    F.fl=0.75+0.25*Math.sin(F.t*23)*Math.sin(F.t*7.3+1);}  // (flicker, for its light: js/nightlights.js)
  fireSound(near<1e8?clamp(1-near/70,0,1):0);}
export {DMG_MAX,DMG_SMOKE,DMG_MOVE,DAMAGED,dmgCrinkle,dmgGeo,dmgApply,dmgRefresh,carDent,carDentWall,dmgRepair,lampOk,
  dmgPull,dmgPoints,SPARK,SMOKE,FLAME,dmgInit,dmgEmit,sparks,updateDamage,DMG_STALL_HIT,DMG_STALL_RANDOM,DMG_CRANK,
  engineRuns,engineSay,engineStall,engineDie,engineStep,engineText,FIRE_DV,FIRE_P,FIRE_T,FIRES,igniteCar,fireI,
  updateFires};

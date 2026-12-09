/* ---------- breakable street furniture ---------- */
import * as THREE from 'three';
import {CH,HALF,R0,clamp} from './util.js';
import {camera} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,groundY} from './world.js';
import {cam,carDentWall,carMass,carThud,dmgEmit,dmgPoints,glassBreak,player,propDepthMat,sparks} from './index.js';  // (files loaded later: index.js runs every module in order)
// Lamp posts (the corner ones carry the traffic lights and street-name signs), bollards and the street clutter
// (js/details.js) are baked into their block's meshes like everything else, but each is recorded as it's built:
// which shapes (primitives: every GB box, quad or curved shape) in the block's prop (k.P) and glow (k.G) builders are
// its own, its solid box, its signals and its lamp. Hit one with a car (yours, or one sliding after a crash):
//  - gently (under its kind's `bend` speed, BRK_KINDS): it's a post, it stops you like a wall;
//  - harder (up to `brk`): it bends over, away from the car, and still stands (a second hit adds to it);
//  - harder still, or a bent one hit again: it snaps at its foot and topples (lamps, posts, meters, phone boxes,
//    post boxes, bollards: 'topple', the stump stays) or is knocked flying, tumbling to rest ('fly': bins, newspaper
//    boxes, bike racks, hydrants, which then gush water); your car loses a little speed (by the two masses) and is dented.
// A lamp that's down goes dark, and a post's traffic lights go out. To move them, an item's shapes are copied out of
// the block's mesh (whose copies are collapsed to a point) into the block's own loose meshes (ch.loose: props and
// glow, rebuilt while anything in the block moves: up to 2 draw calls a block, only once something there is hit).
// Broken things stay broken while you play (BROKEN, by kind and place; a block built again puts them back as they lay).
const BRK_KINDS={
  lamp:{bend:4,brk:11,mass:150,mode:'topple',stump:0.7,glass:true},
  post:{bend:4.5,brk:12,mass:220,mode:'topple',stump:0.7,glass:true},  // (a corner post: lamp, signals, signs)
  bollard:{bend:6,brk:15,mass:120,mode:'topple',stump:0.15},
  meter:{bend:2.5,brk:7,mass:30,mode:'topple',stump:0.35},
  phone:{bend:5,brk:9,mass:250,mode:'topple',stump:0.3,glass:true},
  post_box:{bend:99,brk:8,mass:200,mode:'topple',stump:0.3},
  hyd:{bend:99,brk:6,mass:80,mode:'fly',water:true},
  bin:{bend:99,brk:1.8,mass:15,mode:'fly'},
  news:{bend:99,brk:2,mass:20,mode:'fly'},
  rack:{bend:2.5,brk:6,mass:40,mode:'fly'}};
const BROKEN=new Map(),BRK_ACTIVE=new Set(),BRK_MAX=500;
let BRK_REC=null;
// --- recording, while makeChunk builds a block
const BRK_PRIMS=['box','quad','_emit','tube','cyl','blob','leaf','roof','loft','geo'].filter(m=>GB.prototype[m]);
// every shape made while an item is being recorded is one primitive of it (a shape made of others, a roof of quads
// or a tube through _emit, counts once: the outermost call)
function brkStart(k){BRK_REC={k,cur:null,items:[],signs:null};
  for(const g of [k.P,k.G])for(const m of BRK_PRIMS){const f=GB.prototype[m];
    g[m]=function(...a){const c=BRK_REC&&BRK_REC.cur;if(!c||c.inPrim)return f.apply(this,a);
      const v0=this.p.length/3,i0=this.i.length;let r;c.inPrim=true;try{r=f.apply(this,a);}finally{c.inPrim=false;}
      if(this.p.length/3>v0)c.prims.push({g:this===k.P?'P':'G',v0,v1:this.p.length/3,i0,i1:this.i.length});return r;};}}
function brkOpen(){const R=BRK_REC;if(!R)return;if(R.cur){R.cur.depth++;return;}const k=R.k;
  R.cur={prims:[],depth:0,inPrim:false,b0:k.boxes.length,s0:k.signals.length,l0:k.lamps.length,c0:(k.clutter||[]).length};}
function brkClose(kind){const R=BRK_REC;if(!R||!R.cur)return null;const c=R.cur;if(c.depth){c.depth--;return null;}R.cur=null;
  if(!kind)return c.prims;if(!c.prims.length)return null;const k=R.k,boxes=k.boxes.slice(c.b0);if(!boxes.length)return null;
  const it={kind,K:BRK_KINDS[kind],prims:c.prims,boxes,sigs:k.signals.slice(c.s0),lamps:k.lamps.slice(c.l0),clut:(k.clutter||[]).slice(c.c0),state:'up',tilt:0,dmg:0,cool:0};
  R.items.push(it);return it;}
function brkEnd(ch,mP,mG){const R=BRK_REC;BRK_REC=null;if(!R)return;const k=R.k;
  for(const g of [k.P,k.G])for(const m of BRK_PRIMS)delete g[m];
  ch.brk=R.items;ch.brkM={P:mP,G:mG};
  for(const it of R.items){it.ch=ch;let y0=1e9,y1=-1e9;
    for(const p of it.prims){const A=(p.g==='P'?k.P:k.G).p;let sx=0,sy=0,sz=0;
      for(let v=p.v0;v<p.v1;v++){sx+=A[v*3];sy+=A[v*3+1];sz+=A[v*3+2];y0=Math.min(y0,A[v*3+1]);y1=Math.max(y1,A[v*3+1]);}const n=p.v1-p.v0;p.c=[sx/n,sy/n,sz/n];}
    let px=0,pz=0,n=0;for(const p of it.prims){const A=(p.g==='P'?k.P:k.G).p;for(let v=p.v0;v<p.v1;v++)if(A[v*3+1]<y0+0.3){px+=A[v*3];pz+=A[v*3+2];n++;}}
    it.o=[px/n,y0,pz/n];it.H=y1-y0;it.id=it.kind+'@'+Math.round((k.ox+it.o[0])*10)+','+Math.round((k.oz+it.o[2])*10);}
  // the street-name signs belong to the corner post they hang on
  if(R.signs)for(const p of R.signs){const A=(p.g==='P'?k.P:k.G).p;let sx=0,sz=0;for(let v=p.v0;v<p.v1;v++){sx+=A[v*3];sz+=A[v*3+2];}const n=p.v1-p.v0;p.c=[sx/n,0,sz/n];
    let best=null,bd=4;for(const it of R.items)if(it.kind==='post'){const d=Math.hypot(it.o[0]-p.c[0],it.o[2]-p.c[2]);if(d<bd){bd=d;best=it;}}
    if(best){let sy=0;for(let v=p.v0;v<p.v1;v++)sy+=A[v*3+1];p.c[1]=sy/n;best.prims.push(p);best.H=Math.max(best.H,p.c[1]+0.5-best.o[1]);}}
  for(const it of R.items){const s=BROKEN.get(it.id);if(s)brkRestore(it,s);}}
// --- taking an item out of its block's mesh
function brkDetach(it){if(it.det)return;it.det=true;const M=it.ch.brkM;
  for(const p of it.prims){const m=M[p.g];if(!m)continue;const G=m.geometry,P=G.attributes.position,N=G.attributes.normal,C=G.attributes.color,U=G.attributes.uv,I=G.index;
    const n=p.v1-p.v0;p.pos=P.array.slice(p.v0*3,p.v1*3);p.nor=N.array.slice(p.v0*3,p.v1*3);p.col=C.array.slice(p.v0*3,p.v1*3);p.uv=U.array.slice(p.v0*2,p.v1*2);
    p.idx=Array.from(I.array.slice(p.i0,p.i1),j=>j-p.v0);
    for(let v=p.v0;v<p.v1;v++){P.array[v*3]=it.o[0];P.array[v*3+1]=it.o[1];P.array[v*3+2]=it.o[2];}P.needsUpdate=true;}
  (it.ch.brkDet||(it.ch.brkDet=[])).push(it);}
// pieces: [{prims, o (local origin), p (offset), q (quaternion), ...}]
function brkPieces(it,mode){const K=it.K;
  if(mode==='bend')return [{prims:it.prims,o:it.o.slice(),p:[0,0,0],q:new THREE.Quaternion(),fixed:false}];
  if(K.mode==='topple'){const hs=it.o[1]+K.stump,lo=it.prims.filter(p=>p.c[1]<hs),hi=it.prims.filter(p=>p.c[1]>=hs);
    const out=[];if(lo.length)out.push({prims:lo,o:it.o.slice(),p:[0,0,0],q:new THREE.Quaternion(),fixed:true});
    if(hi.length)out.push({prims:hi,o:[it.o[0],hs,it.o[2]],p:[0,0,0],q:new THREE.Quaternion(),hinge:true});return out;}
  // fly: shapes standing close together (within 0.35 m across) go as one piece
  const groups=[];for(const p of it.prims){let g=groups.find(g=>Math.hypot(g.c[0]-p.c[0],g.c[2]-p.c[2])<0.35);if(!g)groups.push(g={c:p.c,prims:[]});g.prims.push(p);}
  return groups.map(g=>{let y0=1e9,mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];const c=[0,0,0];let n=0;
    for(const p of g.prims)for(let v=0;v<p.pos.length;v+=3){for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],p.pos[v+a]);mx[a]=Math.max(mx[a],p.pos[v+a]);c[a]+=p.pos[v+a];}n++;}
    const o=c.map(v=>v/n);y0=mn[1];const cor=[];for(const a of [mn[0],mx[0]])for(const b of [mn[1],mx[1]])for(const d of [mn[2],mx[2]])cor.push([a-o[0],b-o[1],d-o[2]]);
    return {prims:g.prims,o,p:[0,0,0],q:new THREE.Quaternion(),free:true,cor,v:[0,0,0],w:new THREE.Vector3()};});}
const _brQ=new THREE.Quaternion(),_brV=new THREE.Vector3(),_brA=new THREE.Vector3();
function brkTiltQ(q,d,a){_brA.set(d[1],0,-d[0]).normalize();return q.setFromAxisAngle(_brA,a);}  // (tilting the top toward d = [dx, dz])
// --- what a hit does
function brkBend(it,d,vi){brkDetach(it);const K=it.K;
  if(it.state!=='bent'){it.state='bent';it.pcs=brkPieces(it,'bend');it.dir=d.slice();}
  else{const a=it.tilt;it.dir=[it.dir[0]*a+d[0]*0.3,it.dir[1]*a+d[1]*0.3];const l=Math.hypot(...it.dir)||1;it.dir=[it.dir[0]/l,it.dir[1]/l];}
  it.tiltT=Math.min(0.6,(it.tiltT||it.tilt)+(vi-K.bend*0.6)*0.07);it.dmg+=vi;BRK_ACTIVE.add(it);
  if(it.tiltT>0.3)brkLightsOut(it);}
function brkBreak(it,d,vi,vx,vz){brkDetach(it);const K=it.K,old=it.state==='bent'&&Math.hypot(it.dir[0]-d[0],it.dir[1]-d[1])<1?it.tilt:0;
  it.state='down';it.pcs=brkPieces(it,'break');it.dir=d.slice();brkLightsOut(it);
  for(const b of it.boxes){const i=it.ch.boxes.indexOf(b);if(i>=0)it.ch.boxes.splice(i,1);}
  if(it.ch.clutter)for(const r of it.clut){const i=it.ch.clutter.indexOf(r);if(i>=0)it.ch.clutter.splice(i,1);}
  for(const pc of it.pcs){if(pc.hinge){pc.a=old;pc.w=0.5+vi*0.1;pc.sv=vi*0.25;pc.L=Math.max(0.6,it.H-K.stump);}
    if(pc.free){const s=1.1+R0()*0.35;pc.v=[vx*s+(R0()-0.5)*2,2+vi*0.25+R0()*1.5,vz*s+(R0()-0.5)*2];pc.w.set((R0()-0.5),(R0()-0.5),(R0()-0.5)).multiplyScalar(4+vi*0.8);}}
  if(K.water)it.water=30;
  BRK_ACTIVE.add(it);}
function brkLightsOut(it){const ch=it.ch;
  for(const s of it.sigs){const i=ch.signals.indexOf(s);if(i>=0)ch.signals.splice(i,1);}
  for(let j=0;j<it.lamps.length;j+=2)for(let i=0;i<ch.lamps.length;i+=2)if(ch.lamps[i]===it.lamps[j]&&ch.lamps[i+1]===it.lamps[j+1]){ch.lamps.splice(i,2);break;}}
// a car (yours, or one knocked sliding) with world velocity (vx, vz) against the breakables round it: returns its new
// velocity [vx, vz] if it broke through something, else null (the walls code still stops it on what's standing)
function propHits(c,vx,vz){
  const pos=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h),e=c.T.hl-0.8,rad=c.T.hw+0.05,now=performance.now(),cx0=Math.floor(pos.x/CH),cz0=Math.floor(pos.z/CH);
  if(Math.abs(vx)+Math.abs(vz)<1)return null;let out=null;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const ch=chunks.get((cx0+a)+','+(cz0+b));if(!ch||!ch.brk)continue;
    for(const it of ch.brk){if(it.state==='down'||now<it.cool)continue;const ox=ch.cx*CH+HALF+it.o[0],oz=ch.cz*CH+HALF+it.o[2];
      if(Math.abs(ox-pos.x)>c.T.hl+4||Math.abs(oz-pos.z)>c.T.hl+4)continue;
      let best=0,bn=null;
      for(const o of [-e,0,e]){const tx=pos.x+s*o,tz=pos.z+co*o;
        for(const bx of it.boxes){if(bx[4]<pos.y+0.35)continue;const qx=clamp(tx,bx[0],bx[2]),qz=clamp(tz,bx[1],bx[3]);let dx=tx-qx,dz=tz-qz,d=Math.hypot(dx,dz);
          if(d>=rad+0.1)continue;if(d<1e-4){dx=tx-ox;dz=tz-oz;d=Math.hypot(dx,dz)||1;}const nx=dx/d,nz=dz/d,vi=-(vx*nx+vz*nz);if(vi>best){best=vi;bn=[nx,nz];}}}
      if(!bn)continue;const K=it.K,vi=best;if(vi<Math.min(K.bend,K.brk))continue;
      it.cool=now+350;const M=carMass(c),m=K.mass,dir=[-bn[0],-bn[1]],dist=Math.hypot(ox-camera.position.x,oz-camera.position.z);
      if(vi>=K.brk||(it.state==='bent'&&it.tiltT>=0.45&&vi>=K.bend)||it.dmg+vi>=K.brk*1.6){
        brkBreak(it,dir,vi,vx,vz);const vn=vx*bn[0]+vz*bn[1],dv=vn*m/(M+m);vx-=bn[0]*dv*1.4;vz-=bn[1]*dv*1.4;out=[vx,vz];
        carDentWall(c,bn[0],bn[1],Math.min(9,vi*m/(M+m)*6+1.5));if(dist<80)carThud(clamp(vi*m/4000,0.08,0.7));
        if(it.K.mode==='topple'||it.kind==='hyd')sparks(ox,pos.y+0.6,oz,10,dir[0],dir[1]);if(c===player.car)cam.shake=Math.min(1,(cam.shake||0)+vi*m/(M+m)*0.4);}
      else brkBend(it,dir,vi);}}
  return out;}
// --- moving things
const BRK_WATER={S:null};
function updateBreakables(dt){
  if(!dt)return;const dirty=new Set();
  for(const it of BRK_ACTIVE){const ch=it.ch;if(!chunks.has(ch.key)){BRK_ACTIVE.delete(it);continue;}let busy=false;
    if(it.state==='bent'){it.tilt+=(it.tiltT-it.tilt)*Math.min(1,dt*14);brkTiltQ(it.pcs[0].q,it.dir,it.tilt);if(Math.abs(it.tiltT-it.tilt)>0.002)busy=true;}
    else for(const pc of it.pcs){if(pc.rest||pc.fixed)continue;busy=true;
      if(pc.hinge){const hs=pc.o[1],L=pc.L,amax=Math.acos(clamp(-(hs-0.05)/L,-1,1));  // (lying with its top on the ground)
        pc.w+=1.5*9.8/L*Math.sin(Math.max(pc.a,0.02))*dt;pc.a+=pc.w*dt;pc.sv*=Math.exp(-3*dt);pc.p[0]+=it.dir[0]*pc.sv*dt;pc.p[2]+=it.dir[1]*pc.sv*dt;
        if(pc.a>=amax){pc.a=amax;if(!pc.landed){pc.landed=true;const tx=ch.cx*CH+HALF+pc.o[0]+it.dir[0]*L,tz=ch.cz*CH+HALF+pc.o[2]+it.dir[1]*L,d=Math.hypot(tx-camera.position.x,tz-camera.position.z);
            if(d<90){carThud(clamp(it.K.mass/900,0.05,0.35)*(1-d/90));if(it.K.glass)glassBreak(0.5*(1-d/90));}sparks(tx,0.4,tz,8,it.dir[0],it.dir[1]);}
          pc.w=-pc.w*0.22;if(Math.abs(pc.w)<0.35&&pc.sv<0.2)pc.rest=true;}
        brkTiltQ(pc.q,it.dir,pc.a);}
      else if(pc.free){pc.v[1]-=20*dt;for(let a=0;a<3;a++)pc.p[a]+=pc.v[a]*dt;
        _brV.copy(pc.w).multiplyScalar(dt);const ang=_brV.length();if(ang>1e-5){_brQ.setFromAxisAngle(_brV.normalize(),ang);pc.q.premultiply(_brQ);}
        let low=1e9;for(const c of pc.cor){_brV.set(...c).applyQuaternion(pc.q);low=Math.min(low,_brV.y);}
        const wx=ch.cx*CH+HALF+pc.o[0]+pc.p[0],wz=ch.cz*CH+HALF+pc.o[2]+pc.p[2],g=groundY(wx,wz),y=pc.o[1]+pc.p[1]+low;
        if(y<g){pc.p[1]+=g-y;if(pc.v[1]<0)pc.v[1]*=-0.28;pc.v[0]*=0.55;pc.v[2]*=0.55;pc.w.multiplyScalar(0.55);
          if(Math.abs(pc.v[1])<0.6&&Math.hypot(pc.v[0],pc.v[2])<0.4&&pc.w.length()<0.6)pc.rest=true;}}}
    if(it.water>0){it.water-=dt;busy=true;brkWater(it,dt);}
    if(busy)dirty.add(ch);else{BRK_ACTIVE.delete(it);brkSave(it);dirty.add(ch);}}
  for(const ch of dirty)brkRebuild(ch);
  brkWaterStep(dt);}
// a block's loose meshes: every detached item's pieces where they are now
function brkRebuild(ch){const out={P:{p:[],n:[],c:[],u:[],i:[]},G:{p:[],n:[],c:[],u:[],i:[]}};
  for(const it of ch.brkDet||[])for(const pc of it.pcs||[])for(const pr of pc.prims){if(!pr.pos)continue;const O=out[pr.g],b=O.p.length/3,o=pc.o,P=pc.p;
    for(let v=0;v<pr.pos.length;v+=3){_brV.set(pr.pos[v]-o[0],pr.pos[v+1]-o[1],pr.pos[v+2]-o[2]).applyQuaternion(pc.q);O.p.push(_brV.x+o[0]+P[0],_brV.y+o[1]+P[1],_brV.z+o[2]+P[2]);
      _brV.set(pr.nor[v],pr.nor[v+1],pr.nor[v+2]).applyQuaternion(pc.q);O.n.push(_brV.x,_brV.y,_brV.z);O.c.push(pr.col[v],pr.col[v+1],pr.col[v+2]);}
    for(let v=0;v<pr.uv.length;v++)O.u.push(pr.uv[v]);for(const j of pr.idx)O.i.push(b+j);}
  const L=ch.loose||(ch.loose={});
  for(const g of ['P','G']){const O=out[g];if(L[g]){L[g].geometry.dispose();ch.grp.remove(L[g]);L[g]=null;}if(!O.i.length)continue;
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(O.p,3));G.setAttribute('normal',new THREE.Float32BufferAttribute(O.n,3));
    G.setAttribute('uv',new THREE.Float32BufferAttribute(O.u,2));G.setAttribute('color',new THREE.Float32BufferAttribute(O.c,3));G.setIndex(O.i);G.computeBoundingSphere();
    const m=new THREE.Mesh(G,g==='P'?propMat:glowMat);if(g==='P'){m.castShadow=true;m.receiveShadow=true;m.customDepthMaterial=propDepthMat;}ch.grp.add(m);L[g]=m;}}
function brkUnload(ch){if(ch.loose)for(const g of ['P','G'])if(ch.loose[g])ch.loose[g].geometry.dispose();for(const it of ch.brkDet||[])brkSave(it);}
// --- remembering broken things
function brkSave(it){if(it.state==='up')return;BROKEN.delete(it.id);
  BROKEN.set(it.id,{state:it.state,tilt:it.state==='bent'?it.tiltT:it.tilt,dir:it.dir.slice(),pcs:(it.pcs||[]).map(pc=>({p:pc.p.slice(),q:pc.q.toArray(),a:pc.a}))});
  if(BROKEN.size>BRK_MAX)BROKEN.delete(BROKEN.keys().next().value);}
function brkRestore(it,s){brkDetach(it);
  if(s.state==='bent'){it.state='bent';it.pcs=brkPieces(it,'bend');it.dir=s.dir;it.tilt=it.tiltT=s.tilt;it.dmg=it.K.bend*s.tilt*8;brkTiltQ(it.pcs[0].q,it.dir,it.tilt);if(it.tilt>0.3)brkLightsOut(it);}
  else{brkBreak(it,s.dir,0,0,0);it.water=0;BRK_ACTIVE.delete(it);it.pcs.forEach((pc,i)=>{const q=s.pcs[i];if(!q)return;pc.p=q.p.slice();pc.q.fromArray(q.q);pc.a=q.a;pc.rest=true;});}
  brkRebuild(it.ch);}
// --- a broken hydrant's water: a gushing jet from its foot, falling back as spray (one pool of points, like the smoke)
function brkWater(it,dt){let S=BRK_WATER.S;if(!S){S=BRK_WATER.S=dmgPoints(700,false);S.mat.uniforms.c0.value.setRGB(0.86,0.93,1);S.mat.uniforms.c1.value.setRGB(0.7,0.82,0.95);}
  const ch=it.ch,x=ch.cx*CH+HALF+it.o[0],z=ch.cz*CH+HALF+it.o[2],k=Math.min(1,it.water/6);it.wq=(it.wq||0)+dt*90*k;
  while(it.wq>=1){it.wq--;const a=R0()*6.283,r=R0()*0.8;dmgEmit(S,x,it.o[1]+0.3,z,Math.cos(a)*r,(7+R0()*3)*(0.5+0.5*k),Math.sin(a)*r,1.6+R0()*0.6,R0());S.k0[(S.next+S.N-1)%S.N]=0.35+R0()*0.3;}}
function brkWaterStep(dt){const S=BRK_WATER.S;if(!S)return;let live=0;const {P,V,age,life,size,a,k0}=S;
  for(let i=0;i<S.N;i++){if(life[i]<=0){a[i]=0;continue;}age[i]+=dt;const t=age[i]/life[i];if(t>=1){life[i]=0;a[i]=0;continue;}live++;
    V[i*3+1]-=9.8*dt;P[i*3]+=V[i*3]*dt;P[i*3+1]+=V[i*3+1]*dt;P[i*3+2]+=V[i*3+2]*dt;if(P[i*3+1]<0.25){P[i*3+1]=0.25;V[i*3+1]*=-0.2;V[i*3]*=1.15;V[i*3+2]*=1.15;}
    size[i]=k0[i]*(1+t*2.5);a[i]=0.55*(1-t);}
  S.pts.visible=live>0;if(live)for(const n of ['position','psize','palpha','pk'])S.G.attributes[n].needsUpdate=true;}
export {BRK_KINDS,BROKEN,BRK_ACTIVE,BRK_MAX,BRK_REC,BRK_PRIMS,brkStart,brkOpen,brkClose,brkEnd,brkDetach,brkPieces,
  _brQ,_brV,_brA,brkTiltQ,brkBend,brkBreak,brkLightsOut,propHits,BRK_WATER,updateBreakables,brkRebuild,brkUnload,
  brkSave,brkRestore,brkWater,brkWaterStep};

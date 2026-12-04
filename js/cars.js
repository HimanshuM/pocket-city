/* ---------- cars ---------- */
const traffic=[],freeCars=[];  // (how many traffic cars: OPT.traffic, the 'Traffic' setting)
/* car types. Models face -z, y is the bottom of each box. hw/hl = half width/length (collisions), wr = wheel
   radius, wx/wz = wheel positions, top = top speed in m/s (x 3.6 = km/h), accel/steer/grip = handling,
   pitch = engine sound, cam = extra camera distance. */
const GLASS=0x26303c,BUMP=0x34373e,HEAD=0xfff1c8,TAIL=0xff3030;
function carLights(L,hl,yf,yr,w,hr=0.16){for(const sx of [-1,1]){L.box(sx*w,yf,-hl+0.03,0.42,0.16,0.06,HEAD);L.box(sx*w,yr,hl-0.03,0.42,hr,0.06,TAIL);}}
const CAR_TYPES={
  sedan:{name:'Sedan',top:34,accel:12,steer:1,grip:1,hw:1,hl:2.25,wr:0.35,wx:0.95,wz:1.38,pitch:1,cam:0,build(B,L,col){
    B.box(0,0.35,0,2,0.7,4.4,col);B.box(0,1.05,0.25,1.75,0.6,2.3,GLASS);B.box(0,1.65,0.25,1.8,0.09,2.1,col);
    B.box(0,0.3,-2.25,2.02,0.32,0.14,BUMP);B.box(0,0.3,2.25,2.02,0.32,0.14,BUMP);carLights(L,2.25,0.72,0.78,0.65);}},
  hatch:{name:'Hatchback',top:29.2,accel:11,steer:1.15,grip:1,hw:0.93,hl:1.9,wr:0.32,wx:0.86,wz:1.15,pitch:1.12,cam:-0.5,build(B,L,col){
    B.box(0,0.32,0,1.85,0.68,3.7,col);B.box(0,1,0.35,1.66,0.62,2.3,GLASS);B.box(0,1.6,0.35,1.7,0.08,2.15,col);
    B.box(0,0.28,-1.88,1.87,0.3,0.12,BUMP);B.box(0,0.28,1.88,1.87,0.3,0.12,BUMP);carLights(L,1.9,0.7,0.85,0.6,0.3);}},
  sports:{name:'Sports',top:41,accel:17,steer:1.1,grip:1.25,hw:0.98,hl:2.2,wr:0.34,wx:0.97,wz:1.42,pitch:1.2,cam:0,build(B,L,col){
    B.box(0,0.3,0,1.95,0.5,4.4,col);B.box(0,0.8,0.3,1.55,0.42,1.8,GLASS);B.box(0,1.2,0.3,1.6,0.07,1.6,col);
    B.box(0,0.8,-1.2,0.4,0.012,2,0xf4f4f0);  // bonnet stripe
    for(const sx of [-1,1])B.box(sx*0.6,0.8,1.95,0.1,0.25,0.1,BUMP);B.box(0,1.05,1.95,1.9,0.07,0.45,col);  // spoiler
    B.box(0,0.25,-2.2,1.97,0.25,0.12,BUMP);B.box(0,0.25,2.2,1.97,0.25,0.12,BUMP);carLights(L,2.2,0.62,0.66,0.62,0.12);}},
  van:{name:'Van',top:26.4,accel:7.5,steer:0.85,grip:0.85,hw:1.03,hl:2.5,wr:0.38,wx:0.97,wz:1.75,pitch:0.8,cam:1.5,build(B,L,col){
    B.box(0,0.38,0,2.05,1.95,5,col);B.box(0,1.45,-2.47,1.8,0.65,0.08,GLASS);B.box(0,1.55,-1.6,2.07,0.5,1.4,GLASS);
    B.box(0,0.3,-2.5,2.07,0.35,0.14,BUMP);B.box(0,0.3,2.5,2.07,0.35,0.14,BUMP);carLights(L,2.5,0.85,1.1,0.75,0.45);}},
  pickup:{name:'Pickup',top:30.5,accel:9,steer:0.9,grip:0.95,hw:1.03,hl:2.5,wr:0.38,wx:0.98,wz:1.7,pitch:0.85,cam:1,build(B,L,col){
    B.box(0,0.4,0,2.05,0.75,5,col);B.box(0,1.15,-0.65,1.95,0.78,1.9,col);B.box(0,1.3,-0.65,1.97,0.45,1.5,GLASS);B.box(0,1.3,-1.61,1.7,0.45,0.04,GLASS);
    for(const sx of [-1,1])B.box(sx*0.96,1.15,1.3,0.12,0.42,2.3,col);B.box(0,1.15,2.44,2.05,0.42,0.12,col);B.box(0,1.15,1.3,1.8,0.02,2.3,0x3a3a3a);  // load bed
    B.box(0,0.32,-2.52,2.07,0.36,0.14,0xb8bdc4);B.box(0,0.32,2.52,2.07,0.36,0.14,0xb8bdc4);carLights(L,2.5,0.85,0.95,0.75,0.3);}},
};
const CAR_MIX=['sedan','sedan','sedan','hatch','hatch','hatch','van','van','pickup','pickup','sports'];  // traffic and parked cars
const pickCarType=r=>CAR_MIX[(r()*CAR_MIX.length)|0];
function makeCar(col,type='sedan'){
  const T=CAR_TYPES[type],B=new GB(),L=new GB();T.build(B,L,col);
  const obj=new THREE.Group(),rig=new THREE.Group(),body=new THREE.Mesh(B.build(),propMat),lights=new THREE.Mesh(L.build(),carLightMat);
  body.castShadow=true;body.receiveShadow=true;rig.add(body,lights);obj.add(rig);scene.add(obj);
  // spin/wsteer drive the wheels; sy/svy (bounce) and pa/pw (nose up/down) are the body's springs
  return {T,type,col,obj,rig,h:0,v:0,vl:0,steer:0,src:null,spin:0,wsteer:0,sy:0,svy:0,pa:0,pw:0,marks:[null,null]};
}

/* wheels: every car's wheels are drawn together as one instanced mesh, so the whole city's wheels cost one
   draw call. Each frame updateWheels places 4 wheels per nearby car, spinning with speed and steering at the front. */
const WHEEL_R=0.35,WMAX=1024;  // the wheel model's radius; each car type scales it to its own wr
function wheelGeometry(){  // a 12-sided tyre with a 5-sided hubcap (so you can see it turn), axle along x
  const pos=[],nor=[],col=[],idx=[];
  for(const [g,c] of [[new THREE.CylinderGeometry(WHEEL_R,WHEEL_R,0.3,12),0x1c1c20],[new THREE.CylinderGeometry(0.2,0.2,0.34,5),0xb8bdc4]]){
    const base=pos.length/3,cc=new THREE.Color(c);
    pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);
    for(let i=0;i<g.attributes.position.count;i++)col.push(cc.r,cc.g,cc.b);
    for(const i of g.index.array)idx.push(i+base);g.dispose();}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.rotateZ(Math.PI/2);return g;
}
const wheels=new THREE.InstancedMesh(wheelGeometry(),propMat,WMAX);
wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);wheels.frustumCulled=false;wheels.castShadow=true;wheels.receiveShadow=true;scene.add(wheels);
const _wm=new THREE.Matrix4(),_wq=new THREE.Quaternion(),_we=new THREE.Euler(0,0,0,'YXZ'),_wp=new THREE.Vector3(),_ws=new THREE.Vector3(1,1,1),_ms=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
/* tyre marks: dark strips laid behind the rear wheels while sliding. One instanced mesh holds the latest
   MARKS strips; when it is full the oldest strip is reused. */
const MARKS=600,tyreMarks=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
  new THREE.MeshBasicMaterial({color:0x0c0c0c,transparent:true,opacity:0.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}),MARKS);
tyreMarks.count=0;tyreMarks.frustumCulled=false;scene.add(tyreMarks);let markNext=0;
function layTyreMarks(c,sliding){
  const o=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h);
  for(let i=0;i<2;i++){const lx=i?c.T.wx:-c.T.wx,x=o.x+lx*co+c.T.wz*s,z=o.z-lx*s+c.T.wz*co,last=c.marks[i];  // rear wheel in world space
    c.marks[i]=sliding?{x,z}:null;if(!sliding||!last)continue;
    const dx=x-last.x,dz=z-last.z,len=Math.hypot(dx,dz);if(len<0.05||len>3)continue;
    _wp.set((x+last.x)/2,groundY(x,z,o.y,true)+0.14,(z+last.z)/2);  // high enough to sit on lawns, plazas and the stadium pitch
    _wq.setFromAxisAngle(_up,Math.atan2(dx,dz));_ms.set(0.26,1,len+0.05);
    tyreMarks.setMatrixAt(markNext,_wm.compose(_wp,_wq,_ms));markNext=(markNext+1)%MARKS;tyreMarks.count=Math.max(tyreMarks.count,markNext||MARKS);}
  tyreMarks.instanceMatrix.needsUpdate=true;
}
function updateWheels(dt,F){
  let n=0;
  const add=c=>{const o=c.obj;if(n>WMAX-4||Math.abs(o.position.x-F.x)>170||Math.abs(o.position.z-F.z)>170)return;  // far cars are hidden by fog anyway
    const T=c.T,k=T.wr/WHEEL_R;c.spin=(c.spin-c.v*dt/T.wr)%(Math.PI*2);o.updateMatrix();_ws.set(1,k,k);
    for(let i=0;i<4;i++){_we.set(c.spin,i<2?c.wsteer:0,0);_wq.setFromEuler(_we);_wp.set(i%2?T.wx:-T.wx,T.wr,i<2?-T.wz:T.wz);  // front pair first (cars face -z)
      wheels.setMatrixAt(n++,_wm.compose(_wp,_wq,_ws).premultiply(o.matrix));}};
  traffic.forEach(add);freeCars.forEach(add);if(player.car)add(player.car);
  for(const ch of chunks.values())ch.parked.forEach(add);
  wheels.count=n;wheels.instanceMatrix.needsUpdate=true;
}
function placeCar(c,x,z,h){c.obj.position.set(x,groundY(x,z),z);c.h=h;c.obj.rotation.y=h;}
function disposeCar(c){scene.remove(c.obj);c.rig.children.forEach(m=>m.geometry.dispose());}
function detach(c){
  if(c.src==='traffic')traffic.splice(traffic.indexOf(c),1);
  else if(c.src==='free')freeCars.splice(freeCars.indexOf(c),1);
  else if(c.src&&c.src.parked)c.src.parked.splice(c.src.parked.indexOf(c),1);
  c.src=null;}

/* traffic: cars follow lanes on the road grid and pick a turn at every junction */
function tPose(c){
  let x,z,fx,fz;
  // road: lane centre 3 m right of the road's centre line, shifted toward the oncoming lane by c.lo while overtaking
  let y=0;
  if(c.mode==='road'&&c.link){linkPt(c.link,c.s,c.lo,_tp);x=_tp.x;z=_tp.z;fx=_tp.fx;fz=_tp.fz;y=HW_TOP*clamp(Math.min(c.link.A?c.s:3,c.link.B?c.link.L-c.s:3)/3,0,1)+_tp.y;}  // a highway (js/highway.js), up on its grass (and its bridges)
  else if(c.mode==='road'){const [dx,dz]=c.d;x=c.node[0]*CH-dz*3+dx*(6+c.s)+dz*c.lo;z=c.node[1]*CH+dx*3+dz*(6+c.s)-dx*c.lo;fx=dx;fz=dz;}
  else{const t=c.t,u=1-t,E=c.E,P=c.P,X=c.X;x=u*u*E.x+2*u*t*P.x+t*t*X.x;z=u*u*E.z+2*u*t*P.z+t*t*X.z;
    fx=2*u*(P.x-E.x)+2*t*(X.x-P.x);fz=2*u*(P.z-E.z)+2*t*(X.z-P.z);}
  c.h=Math.atan2(-fx,-fz)+(c.mode==='road'?Math.atan2(c.lov,Math.max(c.v,1)):0);c.obj.position.set(x,y,z);c.obj.rotation.y=c.h;}  // nose into a lane change
const _tp={x:0,z:0,fx:0,fz:0};
// how long the street a car is on is (from the end of one junction curve to the start of the next): a block, or a highway link
const legLen=c=>c.link?c.link.L:CH-12;
// the curve through junction `node` from direction d to direction nd: a quadratic Bezier E -> P -> X
function turnGeom(node,d,nd){
  const [dx,dz]=d,cx=node[0]*CH,cz=node[1]*CH;
  const E={x:cx-dz*3-dx*6,z:cz+dx*3-dz*6},X={x:cx-nd[1]*3+nd[0]*6,z:cz+nd[0]*3+nd[1]*6};
  const P=(nd[0]===dx&&nd[1]===dz)?{x:(E.x+X.x)/2,z:(E.z+X.z)/2}:{x:cx-dz*3-nd[1]*3,z:cz+dx*3+nd[0]*3};
  let len=0,px=E.x,pz=E.z;for(let i=1;i<=8;i++){const t=i/8,u=1-t,x=u*u*E.x+2*u*t*P.x+t*t*X.x,z=u*u*E.z+2*u*t*P.z+t*t*X.z;len+=Math.hypot(x-px,z-pz);px=x;pz=z;}
  return {E,P,X,len,node};
}
// choose the direction at the next junction as soon as the car enters a street, so its whole path ahead is known
function chooseNext(c){
  if(c.bus)return busChooseNext(c);  // buses follow their line (js/bus.js)
  if(c.taxi&&taxiChooseNext(c))return;  // a taxi on a job takes the shortest way (js/taxi.js)
  // a highway piece that goes on into another (js/highway.js): straight on, or now and then off at a slip road
  if(c.link&&c.link.next){const n=c.link.next;c.nextLink=n.length>1&&R0()<0.3?n[1]:n[0];c.next=null;return;}
  c.nextLink=null;
  const [dx,dz]=c.d,node=c.link?c.link.B:[c.node[0]+dx,c.node[1]+dz];  // (a highway link ends at its far junction)
  // (never into the sea or a parkway's removed streets; a highway link counts as a street)
  c.nd=pick([[dx,dz],[dx,dz],[-dz,dx],[dz,-dx]].filter(o=>roadLand(node,o)&&roadOpen(node,o)||linkAt(node,o)),R0);c.next=turnGeom(node,c.d,c.nd);c.next.link=linkAt(node,c.nd)||null;
}
function tStartTurn(c){Object.assign(c,c.next,{mode:'turn',t:0,lo:0,loT:0,lov:0,nlink:c.next.link,link:null});}
// a point on the lane: s metres along the street leaving `node` in direction d, lo metres toward the oncoming lane
function roadPt(node,d,s,lo,out){const [dx,dz]=d;out.x=node[0]*CH-dz*3+dx*(6+s)+dz*lo;out.z=node[1]*CH+dx*3+dz*(6+s)-dx*lo;return out;}
function bzPt(G,t,out){const u=1-t;out.x=u*u*G.E.x+2*u*t*G.P.x+t*t*G.X.x;out.z=u*u*G.E.z+2*u*t*G.P.z+t*t*G.X.z;return out;}
// where the car's centre will be after driving `dist` metres further along its path (street, junction curve, next street)
function pathAhead(c,dist,out){
  let G,t;
  if(c.mode==='road'){const rem=legLen(c)-c.s;if(dist<=rem)return c.link?linkPt(c.link,c.s+dist,c.lo,out):roadPt(c.node,c.d,c.s+dist,c.lo,out);
    if(c.nextLink)return linkPt(c.nextLink,dist-rem,c.nextLink.ramp?0:c.lo,out);G=c.next;t=(dist-rem)/G.len;}
  else{G=c;t=c.t+dist/c.len;}
  const nl=c.mode==='road'?G.link:c.nlink;
  return t<=1?bzPt(G,t,out):nl?linkPt(nl,(t-1)*G.len,0,out):roadPt(G.node,c.nd,(t-1)*G.len,0,out);
}
function spawnTraffic(c,F,init){
  const fx=Math.round(F.x/CH),fz=Math.round(F.z/CH);
  if(R0()<0.4&&spawnOnHighway(c,F,init))return;  // (near a highway, some traffic starts out on it: it has no junctions on the way)
  for(let tries=0;tries<20;tries++){
    const node=[fx+((R0()*7)|0)-3,fz+((R0()*7)|0)-3],d=pick([[1,0],[-1,0],[0,1],[0,-1]],R0),s=R0()*(CH-12);
    const x=node[0]*CH-d[1]*3+d[0]*(6+s),z=node[1]*CH+d[0]*3+d[1]*(6+s),dist=Math.hypot(x-F.x,z-F.z);
    if(dist<(init?25:80)||dist>R*CH||!roadLand(node,d)||!roadOpen(node,d))continue;  // no roads into the sea or a parkway
    if(traffic.some(o=>o!==c&&Math.hypot(o.obj.position.x-x,o.obj.position.z-z)<12))continue;
    if(freeCars.some(o=>Math.hypot(o.obj.position.x-x,o.obj.position.z-z)<12)||Math.hypot(player.x-x,player.z-z)<12)continue;  // not on top of a car left in the road, or you
    if(!c){c=taxiCityAt(x,z)&&R0()<0.12?makeCar(TAXI_COL,'taxi'):estateAt(Math.floor(x/CH),Math.floor(z/CH))?luxCar(R0):makeCar(pick(CAR_COLS,R0),pickCarType(R0));c.src='traffic';traffic.push(c);}  // (some of a city's traffic is taxis: js/taxi.js)
    Object.assign(c,{mode:'road',node,d,s,cruise:8+R0()*4,v:6,stuck:0,ignore:0,lo:0,loT:0,lov:0,held:0,link:null});chooseNext(c);tPose(c);return;}
}
// a car somewhere on a highway link near F (in either lane where it's wide), if one passes close enough
function spawnOnHighway(c,F,init){
  const L=pick(HW_ALL,R0);if(!L||(L.pass&&traffic.filter(c=>c.link&&c.link.pass).length>=6))return false;let bi=-1,bd=1e9;  // (at most 6 on the pass road: js/mountains.js)
  for(let i=0;i<L.pts.length;i+=8){const d=Math.hypot(L.pts[i][0]-F.x,L.pts[i][1]-F.z);if(d<bd){bd=d;bi=i;}}
  if(bd>R*CH*0.8)return false;
  const s=clamp(L.cum[bi]+(R0()-0.5)*2*R*CH,Math.min(20,L.L/4),L.L-(L.B?80:20)),lo=linkW(L,s)>=1?HW_LANE2*[0,0,0,0,0,1,1,1,2,2][R0()*10|0]:0,p=linkPt(L,s,lo,{}),dist=Math.hypot(p.x-F.x,p.z-F.z);
  if(dist<(init?25:80)||dist>R*CH)return false;
  const near=o=>Math.hypot(o.obj.position.x-p.x,o.obj.position.z-p.z)<14;
  if(traffic.some(o=>o!==c&&near(o))||freeCars.some(near)||Math.hypot(player.x-p.x,player.z-p.z)<14)return false;
  if(!c){c=makeCar(pick(CAR_COLS,R0),pickCarType(R0));c.src='traffic';traffic.push(c);}
  Object.assign(c,{mode:'road',node:L.A||L.B||[0,0],d:L.d,s,cruise:8+R0()*4,v:15,stuck:0,ignore:0,lo,loT:lo,lov:0,held:0,link:L});chooseNext(c);tPose(c);return true;}
// is the oncoming lane free from just behind this car to len metres ahead of it?
function oncomingClear(c,len){
  const q=c.obj.position,[dx,dz]=c.d,ox=q.x+dz*6,oz=q.z-dx*6;  // the spot beside us in the oncoming lane
  const busy=(x,z)=>{const rx=x-ox,rz=z-oz,a=rx*dx+rz*dz;return a>-4&&a<len&&Math.abs(rx*dz-rz*dx)<1.6;};  // 1.6 m: in that lane, not parked at its kerb
  for(const o of traffic)if(o!==c&&busy(o.obj.position.x,o.obj.position.z))return false;
  for(const o of freeCars)if(busy(o.obj.position.x,o.obj.position.z))return false;
  const pc=player.car;return !(pc?busy(pc.obj.position.x,pc.obj.position.z):player.y<3&&!player.bus&&!player.train&&!player.taxi&&busy(player.x,player.z));
}
// on a highway: is the lane at offset lo free from `back` metres behind this car to `ahead` metres in front?
const _hlc={x:0,z:0};
function hwLaneClear(c,lo,back,ahead){
  const q=c.obj.position,pc=player.car,others=[];
  const by=o=>Math.abs(o.x-q.x)<ahead+20&&Math.abs(o.z-q.z)<ahead+20&&Math.abs(o.y-q.y)<3;  // (nearby, and not on the road under a bridge)
  for(const o of traffic)if(o!==c&&by(o.obj.position))others.push(o.obj.position);
  for(const o of freeCars)if(by(o.obj.position))others.push(o.obj.position);
  if(pc?by(pc.obj.position):by(player)&&!player.bus&&!player.train&&!player.taxi)others.push(pc?pc.obj.position:player);
  for(let a=-back;a<=ahead;a+=3){linkPt(c.link,c.s+a,lo,_hlc);for(const o of others)if(Math.hypot(o.x-_hlc.x,o.z-_hlc.z)<2.6)return false;}
  return true;
}
const _near=[],_ppl=[],_cross=[],_pa={x:0,z:0};
// are you (or your car) stopped right behind a traffic car, i.e. just part of a queue?
function youAreQueued(){
  const pc=player.car,o=pc?pc.obj.position:player,h=pc?pc.h:player.h,fx=-Math.sin(h),fz=-Math.cos(h);
  return traffic.some(t=>{const rx=t.obj.position.x-o.x,rz=t.obj.position.z-o.z,a=rx*fx+rz*fz;return a>0&&a<10&&Math.abs(rx*-fz+rz*fx)<1.6;});
}
// the first obstacle along the car's path: [free road ahead of its front bumper, what it is, the object (null = you on foot)]
// ppl: positions of people out on a crossing nearby; the car stops with room to spare for them ('ped')
function firstHit(c,near,ppl){
  const clear=c.T.hw*0.85,n=c.link?44:16;  // (on a highway, at speed, look further: 40 m)
  for(let k=1;k<=n;k++){const dist=k*0.9;pathAhead(c,dist,_pa);
    for(const g of ppl)if(Math.hypot(_pa.x-g.x,_pa.z-g.z)<clear+1.6)return [dist-c.T.hl,'ped',null];
    for(let i=0;i<near.length;i+=2){const o=near[i+1];
      if(o?obbDist(_pa.x,_pa.z,o)<clear:Math.hypot(_pa.x-player.x,_pa.z-player.z)<clear+0.5)return [dist-c.T.hl,near[i],o];}}
  return [1e9,null,null];
}
function updateTraffic(dt,F){
  if(traffic.length-BUSES.length<OPT.traffic)spawnTraffic(null,F,false);  // (buses don't count)
  const pc=player.car;
  // people out on a zebra crossing (walking across, or turning back once they've stepped off the kerb)
  _cross.length=0;for(const p of peds)if(p.ok&&p.cr&&(p.cr.go||p.cr.back&&p.cr.u>1.5))_cross.push(p.man.g.position);
  for(const c of traffic){
    if(c.sched)continue;  // (an intercity coach away from you keeps to its timetable instead: js/intercity.js)
    const q=c.obj.position;
    // look along the path we're about to drive (including the curve through the next junction) for the first thing
    // in the way: 'you' (you or your car), 'parked' (a car left in the road) or a traffic car. gap = free road ahead
    // of our front bumper. Traffic never drives through traffic, except a car stuck inside a junction behind other
    // traffic (gridlock, once we've been stuck 3.5 s). A car held up by you or a parked car is never driven through.
    const near=_near;near.length=0;const rr=c.link?46:22,close=o=>Math.abs(o.obj.position.x-q.x)<rr&&Math.abs(o.obj.position.z-q.z)<rr;
    if(pc){if(Math.abs(pc.obj.position.y-q.y)<3)near.push('you',pc);}else if(Math.abs(player.y-q.y)<3&&!player.inside&&!player.deck&&!player.bus&&!player.train&&!player.taxi&&!player.wheel)near.push('you',null);  // (not you up on a platform or roof, or on a bus)
    for(const o of freeCars)if(close(o)&&Math.abs(o.obj.position.y-q.y)<3)near.push('parked',o);  // (not a car on a bridge above, or below)
    for(const o of traffic)if(o!==c&&close(o)&&Math.abs(o.obj.position.y-q.y)<3&&(c.ignore<=0||o.mode!=='turn'||o.bk!=='car'))near.push(o.bus&&o.bus.at||o.taxi&&o.taxi.job&&o.taxi.ph!=='go'?'bus':o,o);  // (a bus at a stop, or a taxi at the kerb, can be overtaken)
    const ppl=_ppl;ppl.length=0;for(const g of _cross)if(Math.abs(g.x-q.x)<22&&Math.abs(g.z-q.z)<22)ppl.push(g);
    let [gap,blocker,hitObj]=firstHit(c,near,ppl);
    // something standing in the junction ahead (you, your car, a car left there): try another way through it
    const still=blocker==='parked'||blocker==='bus'||(blocker==='you'&&(!pc||Math.abs(pc.v)<0.5));
    // (works on the approach, or just after entering the junction, by switching to another exit's curve)
    const turning=c.mode==='turn';
    if(!c.bus&&still&&c.v<0.5&&(turning||c.next)&&(turning?c.t<0.35:gap+c.T.hl>legLen(c)-c.s)&&(c.rr=(c.rr||0)+dt)>1){c.rr=0;
      const [dx,dz]=c.d,node=turning?c.node:c.next.node,old=turning?[c.nd,c.E,c.P,c.X,c.len,c.nlink]:[c.nd,c.next];
      for(const nd of [[dx,dz],[-dz,dx],[dz,-dx]])if((roadLand(node,nd)&&roadOpen(node,nd)||linkAt(node,nd))&&(nd[0]!==c.nd[0]||nd[1]!==c.nd[1])){
        const G=turnGeom(node,c.d,nd);G.link=linkAt(node,nd)||null;c.nd=nd;if(turning){c.E=G.E;c.P=G.P;c.X=G.X;c.len=G.len;c.nlink=G.link;}else c.next=G;
        const h=firstHit(c,near,ppl);if(h[0]>8||(h[1]&&typeof h[1]==='object')){[gap,blocker,hitObj]=h;break;}
        if(turning)[c.nd,c.E,c.P,c.X,c.len,c.nlink]=old;else[c.nd,c.next]=old;}}
    c.bk=!blocker?null:typeof blocker==='string'?blocker:'car';  // what's holding us up: 'you', 'parked', 'ped' or 'car'
    // impatient drivers: held up by you or a car left in the road, honk after a few seconds, then every few seconds.
    // Not while our light ahead is red or yellow (you're probably waiting at it too), and not when you're just
    // queuing behind other traffic. Once it turns green and you still don't move, they honk.
    const redAhead=c.mode==='road'&&!c.link&&hasSignals(c.node[0]+c.d[0],c.node[1]+c.d[1])&&signalAt(c.node[0]+c.d[0],c.node[1]+c.d[1],c.d[0]?1:0)!=='g';
    if((c.bk==='you'||c.bk==='parked')&&c.v<0.5&&gap<6&&!redAhead&&!(c.bk==='you'&&youAreQueued())){c.honk=(c.honk??2.5+R0()*2)-dt;if(c.honk<=0){carHorn(q,c.T.pitch,R0()<0.4);c.honk=3+R0()*5;}}
    else c.honk=null;
    // (on a country road, well before the junction, a bit faster; on a highway faster still)
    const cr=c.cruise*(c.link?(c.link.ramp?1.4:(c.link.cv||2.2)):c.mode==='road'&&(!c.bus||c.bus.line.inter)&&c.s<legLen(c)-28&&countryRoad(c.node,c.d)?1.6:1);  // (intercity coaches too: js/intercity.js)
    let target=gap<1.5?0:gap<8?cr*0.35:cr;
    c.waitLight=false;
    // on a highway: keep a distance that grows with speed behind whatever is ahead, and slow down for the junction at the end
    if(c.link){const bv=blocker&&typeof blocker==='object'?Math.max(0,blocker.v):blocker==='you'&&pc?Math.max(0,pc.v):0;
      if(blocker)target=gap<1.5?0:Math.min(cr,bv+Math.max(0,gap-3)*0.6);
      if(!c.link.next)target=Math.min(target,c.cruise*1.2+Math.max(0,legLen(c)-c.s-12)*0.5);  // (a junction at the end)
      else if(c.nextLink&&c.nextLink.ramp)target=Math.min(target,c.cruise*1.5+Math.max(0,legLen(c)-c.s)*0.4);  // (taking the slip road)
      // joining from a slip road: give way to the highway's outer lane (a car level with the end, or coming up to it)
      if(c.link.ramp==='on'&&c.s>c.link.L-70){const nx=c.link.next[0],me=c.link.L-c.s;
        if(traffic.some(o=>o!==c&&o.mode==='road'&&o.lo<1.7&&(o.link===nx&&o.s<10||o.link&&o.link!==c.link&&o.link.next&&o.link.next[0]===nx&&o.link.L-o.s<me+40&&o.link.L-o.s>me-10))){
          target=Math.min(target,Math.max(0,c.link.L-4-c.s)*0.7);c.waitLight=true;}}}
    // a car coming toward us in our lane (one that's overtaking): stop well short so it has room to pull back in
    const o2=typeof blocker==='object'&&blocker;if(o2&&o2.lo>0.5&&Math.cos(o2.h-c.h)<-0.5&&gap<14)target=gap<10?0:c.cruise*0.3;
    // traffic lights: stop at the line on red, and on yellow if there's room to stop (about 6 m/s² of braking)
    if(c.mode==='road'&&!c.link){const nx=c.node[0]+c.d[0],nz=c.node[1]+c.d[1];
      if(hasSignals(nx,nz)){const st=signalAt(nx,nz,c.d[0]?1:0),dd=CH-16.2-c.T.hl-c.s;  // distance to the stop line
        const key=nx+','+nz;if(st==='y'&&c.v*c.v/12>=dd&&dd>-0.5)c.goJ=key;  // too close to stop on yellow: commit to going
        // (a car still pulling back into its lane after overtaking finishes that first)
        if(st!=='g'&&dd>-0.5&&c.goJ!==key&&c.lo<0.5&&(st==='r'||c.v*c.v/12<dd)){target=Math.min(target,dd<=0.3?0:Math.sqrt(10*dd));c.waitLight=true;}}}
    // a level crossing with its lights on (a train coming: js/trains.js): stop at the line, like at a red light
    if(c.mode==='road'&&!c.link){const dd=trXingStop(c);if(dd!==null&&(c.xw||c.v*c.v/12<dd+1)){c.xw=true;target=Math.min(target,dd<=0.3?0:Math.sqrt(10*dd));c.waitLight=true;}else c.xw=false;}
    if(c.bus)target=busDrive(c,dt,target);  // stopping at bus stops (js/bus.js)
    else if(c.taxi)target=taxiDrive(c,dt,target);  // a taxi picking you up or taking you somewhere (js/taxi.js)
    // queueing behind a car that waits at a light (or for people crossing) isn't "stuck", so it never pushes through the queue. Only a real
    // queue counts (same road, same direction), and anything still waiting after 30 s may unstick as a safety net.
    const o=typeof blocker==='object'?blocker:null;c.queued=!!(o&&gap<8&&o.mode==='road'&&c.mode==='road'&&o.d[0]===c.d[0]&&o.d[1]===c.d[1]&&(o.waitLight||o.queued||o.bk==='ped'));
    c.wait=c.v<0.3?(c.wait||0)+dt:0;
    // (giving way to people on a crossing isn't stuck either)
    if(c.v<0.3&&target===0&&((!c.waitLight&&!c.queued&&c.bk!=='ped')||c.wait>30))c.stuck+=dt;else c.stuck=0;
    if(c.stuck>3.5){c.ignore=2.5;c.stuck=0;} c.ignore-=dt;
    // overtaking: held up for 1.5 s mid-block by something that isn't moving and isn't traffic (you, your car, a car
    // left in the road), with the oncoming lane clear and room to finish before the junction: swing out, pass, pull in
    c.held=(!c.bus||c.busLo==null&&!c.bus.at)&&c.mode==='road'&&!c.link&&c.loT===0&&still&&c.v<0.5?c.held+dt:0;  // (no overtaking on a winding highway)
    if(c.held>1.5){c.held=0;
      // pull back in once our rear is past the obstacle's front; that, plus ~4 m to merge, must fit before the stop line
      const q2=hitObj?hitObj.obj.position:player,oa=(q2.x-q.x)*c.d[0]+(q2.z-q.z)*c.d[1],ohl=hitObj?hitObj.T.hl:0.4;
      const end=c.s+oa+ohl+c.T.hl+1,limit=hasSignals(c.node[0]+c.d[0],c.node[1]+c.d[1])?CH-16.2-c.T.hl-4:CH-14;
      if(end<limit&&!MT_ST.has(roadKey(c.node,c.d))&&oncomingClear(c,oa+ohl+70)){c.loT=6;c.passEnd=end;}}  // (not past the metro's pillars: js/metro.js)
    if(c.loT>0&&!c.link&&c.s>c.passEnd)c.loT=0;
    // changing lanes on a highway: catching up with something slower, move one lane in if it's clear (only where the
    // road is full width, with room to come back); one lane back out as soon as it's clear, and right out to the outer
    // lane before the road narrows again or the car takes a slip road (slowing down to find a gap). end: where it must be back by
    if(c.link&&c.mode==='road'&&!c.link.ramp){const L=c.link,end=c.nextLink&&c.nextLink.ramp?L.L-40:L.next?1e9:L.L-HW_T,inMax=HW_LANE2*(HW_LANES-1);c.lc=(c.lc||0)-dt;
      const must=c.loT>0&&c.s>end-30-30*c.loT/HW_LANE2,settled=Math.abs(c.lo-c.loT)<0.2;
      if(c.lc<=0&&settled){c.lc=0.5;
        if(!must&&c.loT<inMax&&blocker&&gap<30&&linkW(L,c.s)>=1&&c.s<end-120&&(typeof blocker!=='object'||blocker.v<cr*0.9)){if(hwLaneClear(c,c.loT+HW_LANE2,15,40))c.loT+=HW_LANE2;}
        else if(c.loT>0&&hwLaneClear(c,c.loT-HW_LANE2,10,must?12:30))c.loT-=HW_LANE2;}
      if(must)target=Math.min(target,cr*0.6);if(c.s>end-12)c.loT=0;}
    if(c.mode==='road'){const step=(c.link?3:4)*dt,dl=c.busLo!=null?c.busLo-c.lo:clamp(c.loT-c.lo,-step,step);c.lo+=dl;c.lov=dl/Math.max(dt,1e-4);}
    c.v+=clamp(target-c.v,-16*dt,4*dt);
    if(c.mode==='road'){c.s+=c.v*dt;const ln=legLen(c);
      if(c.s>=ln&&c.nextLink){let n=c.nextLink;if(n.ramp&&c.lo>0.5)n=c.link.next[0];  // (on into the next piece of highway, or onto the slip road; not yet in the outer lane, it can't)
        c.s-=ln;c.link=n;c.d=n.d;if(n.ramp){c.lo=c.loT=0;}c.node=n.A||n.B||c.node;chooseNext(c);}
      else if(c.s>=ln){const over=c.s-ln;tStartTurn(c);c.t=over/c.len;}}
    else{c.t+=c.v*dt/c.len;if(c.t>=1){const over=(c.t-1)*c.len;c.d=c.nd;c.mode='road';c.s=over;c.link=c.nlink||null;if(c.link)c.d=c.link.d;if(c.bus)c.bus.i=(c.bus.i+1)%c.bus.line.nodes.length;chooseNext(c);}}
    const h0=c.h;tPose(c);
    // front wheels follow the turn: steering angle from how fast the car is turning
    c.wsteer+=(clamp(Math.atan(wrapA(c.h-h0)/Math.max(dt,1e-4)*2.76/Math.max(c.v,1)),-0.6,0.6)-c.wsteer)*(1-Math.exp(-dt*10));
    if(c.bus)c.obj.visible=Math.hypot(q.x-F.x,q.z-F.z)<R*CH+60;  // buses keep to their line wherever you are
    else if(!(c.taxi&&c.taxi.job)&&Math.hypot(q.x-F.x,q.z-F.z)>R*CH+30){c.taxi=null;c.busLo=null;spawnTraffic(c,F,false);}  // (not a taxi on a job)
  }
  for(let i=freeCars.length-1;i>=0;i--){const c=freeCars[i];if(Math.hypot(c.obj.position.x-F.x,c.obj.position.z-F.z)>460){disposeCar(c);freeCars.splice(i,1);}}
}

/* ---------- intercity trains on the main lines (docs/railway-plan.md, step 4) ---------- */
// Each service (TR_LINES) runs from a platform at Grand Pocket Terminus to the end of what's built of its line and
// back, stopping at every station, a train every TR_HEAD s. Where a train is comes only from the clock (trClock: the
// game's seconds, = game minutes, counting on past midnight), so they keep time when you hold T or sleep. A trip is a leg: one line of
// world points (trLeg) from the platform out along the line (on the track on its right; across the crossover just
// outside the terminus) to the far station's platform, or back (across the crossover before that station). Its
// motion is worked out once (trSim: speeding up, keeping to the speed limits, braking to the stop) as the front's
// distance along the leg every TR_DT s. A train is TR_CARS cars, each its own two meshes (body, lights), placed by
// its two bogies on the leg; the first car is always the front cab (white lights), the last the rear one (red).
// Level crossings (ML_XING, js/mltrack.js) see trains coming: the lights flash from TR_WARN s before a train reaches
// one until it's past, the barriers come down a few seconds later (one instanced mesh of booms, one of lit lamps,
// near you), and traffic stops for them (trXingStop, from js/cars.js).
const TR_CARS=6,TR_CAR=20,TR_GAP=0.8,TR_LEN=TR_CARS*(TR_CAR+TR_GAP)-TR_GAP;
const TR_HEAD=240,TR_DWELL=40,TR_STOP=30,TR_ACC=0.7,TR_BRK=0.8,TR_V=22,TR_FAST=40,TR_SLOW=8,TR_XV=9,TR_DT=0.5,TR_WARN=16;
// the services: where to (the far station), the terminus platform (0..7: platform 1..8), when in the cycle the first leaves
const TR_LINES=[{to:'pw',pi:0,off:0},{to:'kin',pi:3,off:80},{to:'pe',pi:5,off:160}];
const TRAINS=[];

/* ---- the model: one car, facing -z round its middle, its floor level with the rails' top ---- */
function trainCarGeo(kind){  // kind: 'front' or 'rear' cab (lights white or red), or 'mid'
  const B=new GB(),L=new GB(),W=1.47,hl=TR_CAR/2,CREAM=0xece6da,RED=0x7a2f3b,DARK=0x24262b,cab=kind!=='mid';
  for(const z of [-hl+3,hl-3]){B.box(0,0.05,z,2.3,0.7,2.6,DARK);for(const s of [-1,1])B.box(s*1.0,0.05,z,0.25,0.75,2.9,0x3a3d44);}  // bogies
  B.box(0,0.75,0,2.7,0.35,TR_CAR-0.8,0x33302d);  // underframe
  B.box(0,1.1,0,2.94,1.0,TR_CAR-(cab?2.2:0.3),RED);B.box(0,2.1,0,2.94,1.7,TR_CAR-(cab?2.2:0.3),CREAM);B.box(0,3.8,0,2.6,0.35,TR_CAR-1.2,0xb7b2a8);  // body: red below, cream above, the roof
  for(const s of [-1,1]){B.box(s*W,2.0,0,0.04,0.12,TR_CAR-(cab?2.4:0.5),RED);
    for(let z=-hl+3.2;z<hl-2.4;z+=2.3)if(Math.abs(Math.abs(z)-hl+1.6)>1.6)L.box(s*(W+0.01),2.3,z,0.03,1.0,1.7,0xa9b8c4);  // windows
    for(const d of [-hl+1.6,hl-1.6])if(!(cab&&d<0))B.box(s*(W+0.015),1.15,d,0.03,2.5,1.2,0xd8d2c6);}  // doors near each end
  if(cab){  // the nose: a sloping front with a big windscreen, the lights
    B.box(0,1.1,-hl+1.4,2.94,1.5,0.8,RED);B.box(0,2.6,-hl+1.55,2.8,1.0,0.5,CREAM);B.box(0,0.85,-hl+0.7,2.6,1.0,0.7,RED);
    L.box(0,2.75,-hl+1.28,2.4,0.85,0.05,0x9fb4c4);B.box(0,3.55,-hl+1.4,2.7,0.25,0.6,0xb7b2a8);
    for(const s of [-1,1])L.box(s*0.95,1.35,-hl+0.33,0.42,0.22,0.05,kind==='front'?0xffffff:0xff2a2a);}
  else for(const e of [-1,1])B.box(0,1.2,e*(hl-0.1),1.5,2.5,0.35,DARK);  // gangways between cars
  return [B.build(),L.build()];}
let TR_GEO=null;
function makeTrainModel(){if(!TR_GEO)TR_GEO={front:trainCarGeo('front'),mid:trainCarGeo('mid'),rear:trainCarGeo('rear')};
  const cars=[];for(let i=0;i<TR_CARS;i++){const [bg,lg]=TR_GEO[i===0?'front':i===TR_CARS-1?'rear':'mid'],g=new THREE.Group();
    const body=new THREE.Mesh(bg,propMat);body.castShadow=true;body.receiveShadow=true;g.add(body,new THREE.Mesh(lg,glowMat));g.visible=false;scene.add(g);cars.push(g);}
  return cars;}

/* ---- the legs: lines of points with a speed limit each ---- */
// a leg: P (points [x, z]), A (distance along), V (speed limit), then its motion S (the front's distance every TR_DT s)
function trLeg(parts){const P=[],V=[],stops=[];
  for(const [pts,v,stop] of parts){for(const p of pts){const q=P[P.length-1];if(q&&Math.hypot(p[0]-q[0],p[1]-q[1])<0.3)continue;P.push(p);
      V.push(typeof v==='function'?v(p):v);}
    if(stop)stops.push({id:stop,i:P.length-1});}
  const A=[0];for(let i=1;i<P.length;i++)A.push(A[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
  // on a curve, no faster than a comfortable sideways pull allows (its radius over ~10 m either side)
  for(let i=0,a=0,b=0;i<P.length;i++){while(A[i]-A[a]>10)a++;while(b<P.length-1&&A[b]-A[i]<10)b++;if(a===i||b===i)continue;
    const [ax,az]=P[a],[bx,bz]=P[i],[cx,cz]=P[b],cr=Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax));if(cr<1e-3)continue;
    const R=Math.hypot(bx-ax,bz-az)*Math.hypot(cx-bx,cz-bz)*Math.hypot(cx-ax,cz-az)/(2*cr);V[i]=Math.min(V[i],Math.sqrt(2.5*R));}
  const G={P,A,V,len:A[A.length-1],stops:stops.map(o=>({id:o.id,s:A[o.i]}))};trSim(G);trLegXings(G);return G;}
// the speed limit at a point: slow in the terminus, a city's pace in a town or city, fast out in the country
const trLimit=p=>{const cx=Math.floor(p[0]/CH),cz=Math.floor(p[1]/CH);return gptAt(cx,cz)?TR_SLOW:cityAt(cx,cz)?TR_V:TR_FAST;};
// the motion: from standing (its rear at the leg's start) to standing with its front at the end, standing TR_STOP s
// at each stop on the way (each stop's arrival and departure, ta and td, in seconds from the start)
function trSim(G){let s=TR_LEN,v=0,k=0;const S=[s];
  for(let n=0;n<20000&&s<G.len-0.01;n++){const st=G.stops[k],to=st?st.s:G.len;let i=trIdx(G,s),vt=Math.min(G.V[i],Math.sqrt(2*TR_BRK*Math.max(0,to-s)));
    for(let j=i;j<G.P.length&&G.A[j]<s+700;j++)vt=Math.min(vt,Math.sqrt(G.V[j]*G.V[j]+2*TR_BRK*Math.max(0,G.A[j]-s)));
    for(let j=i;j>0&&G.A[j]>s-TR_LEN;j--)vt=Math.min(vt,G.V[j]);  // (the whole train keeps to a limit until its rear is past)
    v=v<vt?Math.min(vt,v+TR_ACC*TR_DT):Math.max(vt,v-TR_BRK*1.6*TR_DT);v=Math.max(v,0.4);s=Math.min(to,s+v*TR_DT);S.push(s);
    if(st&&s>=to-0.01){st.ta=(S.length-1)*TR_DT;for(let w=0;w<TR_STOP/TR_DT;w++)S.push(s);st.td=(S.length-1)*TR_DT;v=0;k++;}}
  G.S=S;G.dur=(S.length-1)*TR_DT;}
function trIdx(G,s){let a=0,b=G.A.length-1;while(b-a>1){const m=(a+b)>>1;if(G.A[m]<=s)a=m;else b=m;}return a;}
function trAt(G,s,out){s=clamp(s,0,G.len);const i=Math.min(trIdx(G,s),G.P.length-2),f=(s-G.A[i])/((G.A[i+1]-G.A[i])||1),a=G.P[i],b=G.P[i+1];
  out[0]=a[0]+(b[0]-a[0])*f;out[1]=a[1]+(b[1]-a[1])*f;return out;}
const trFront=(G,t)=>{const k=t/TR_DT,i=Math.min(G.S.length-2,Math.floor(k));return i<0?G.S[0]:G.S[i]+(G.S[i+1]-G.S[i])*Math.min(1,k-i);};
const trTimeAt=(G,s)=>{let i=0;while(i<G.S.length-1&&G.S[i]<s)i++;return i*TR_DT;};  // (when its front first gets to s)
// the level crossings a leg passes: [crossing, distance along, lights on from, until] (times from the leg's start)
function trLegXings(G){G.xs=[];
  for(let i=0;i<G.P.length-1;i++){const [ax,az]=G.P[i],[bx,bz]=G.P[i+1];
    for(const [p0,p1,q0,q1,vert] of [[ax,bx,az,bz,true],[az,bz,ax,bx,false]]){const k0=Math.floor(p0/CH),k1=Math.floor(p1/CH);if(k0===k1)continue;
      const line=Math.max(k0,k1),t=(line*CH-p0)/(p1-p0),q=q0+(q1-q0)*t,n=Math.floor(q/CH),c=ML.xroad.get(roadKey(vert?[line,n]:[n,line],vert?[0,1]:[1,0]));
      if(c){const sc=G.A[i]+(G.A[i+1]-G.A[i])*t;G.xs.push([c,sc,trTimeAt(G,sc-4)-TR_WARN,trTimeAt(G,sc+TR_LEN+12)]);}}}}
// the stations of a service, from the terminus out to where it goes (along built stretches), and the stretches
function trRoute(to){const prev=new Map([[ML_ST.gpt,null]]),q=[ML_ST.gpt];
  while(q.length){const S=q.shift();for(const e in S.ends)for(const L of S.ends[e]){if(!mlLinkBuilt(L))continue;const T=L.a===S?L.b:L.a;if(prev.has(T))continue;prev.set(T,[S,L]);q.push(T);}}
  const st=[],ln=[];let S=ML_ST[to];while(prev.get(S)){const [P,L]=prev.get(S);st.unshift(S);ln.unshift(L);if(L.a!==P)console.warn('trains: '+L.name+' should run away from the terminus');S=P;}
  return {st:[ML_ST.gpt,...st],ln};}
// the two legs of a service: out from the terminus platform to the far station, stopping at every station on the
// way, and back
function trLegs(sv){const {st,ln}=trRoute(sv.to),pi=sv.pi,n=ln.length,stopU=ue=>-ue*(ML_PL-3);
  const fr=S=>ML.frames.find(f=>f.S===S),sg=e=>e==='s'||e==='e'?1:-1;
  const plat=(F,side,u0,u1)=>{const S=F.S,P0=S.plat||ML_PLAT,TH=S.thr||ML_THROAT,o=[],m=Math.ceil(Math.abs(u1-u0)/2);
    const po=u=>{const t=(Math.abs(u)-P0)/TH;return t<=0?ML_PO:t>=1?ML_G:ML_G+(ML_PO-ML_G)*(0.5+0.5*Math.cos(Math.PI*t));};
    for(let i=0;i<=m;i++){const u=u0+(u1-u0)*i/m;o.push(F.W(u,side*po(u)));}return o;};
  const gpt=(z0,z1)=>{const o=[],m=Math.ceil(Math.abs(z1-z0)/2);for(let i=0;i<=m;i++){const z=z0+(z1-z0)*i/m;o.push([gptTrackX(pi,z),z]);}return o;};
  // out: platform, the throat, over the crossover onto the outbound track; at each station the platform on the right
  const out=[[gpt(GPT_PS-3,GPT_APZ),trLimit]];
  ln.forEach((L,k)=>{const t0=L.tr[0],t1=L.tr[1];
    if(k===0){const [a0,a1,ax]=L.xo.a;out.push([t0.slice(0,a0+1),trLimit],[ax,TR_XV],[t1.slice(a1),trLimit]);}else out.push([t1,trLimit]);
    const F=fr(L.b),ue=sg(L.eb);out.push([plat(F,-ue,ue*F.H,stopU(ue)),trLimit,k<n-1?L.b.id:null]);if(k<n-1)out.push([plat(F,-ue,stopU(ue),-ue*F.H),trLimit]);});
  // back: from the far platform over the crossover before it onto the inbound track, the other platform at each station
  const back=[];
  for(let k=n-1;k>=0;k--){const L=ln[k],t0=L.tr[0],t1=L.tr[1];
    if(k===n-1){const F=fr(L.b),ue=sg(L.eb),[b0,b1,bx]=L.xo.b;back.push([plat(F,-ue,stopU(ue),ue*F.H),trLimit],[t1.slice(b1).reverse(),trLimit],[bx.slice().reverse(),TR_XV],[t0.slice(0,b0+1).reverse(),trLimit]);}
    else back.push([t0.slice().reverse(),trLimit]);
    if(k>0){const F=fr(L.a),ue=sg(L.ea);back.push([plat(F,-ue,ue*F.H,stopU(ue)),trLimit,L.a.id],[plat(F,-ue,stopU(ue),-ue*F.H),trLimit]);}}
  back.push([gpt(GPT_APZ,GPT_PS-3),trLimit]);
  return {out:trLeg(out),back:trLeg(back)};}
// each service: its legs, and its timetable: a train every TR_HEAD s, as many as the round trip needs (it stands at
// the far end a little longer if that makes the times come out even); a train stands at the terminus less than
// TR_HEAD, so the next one finds its platform free
function setupTrains(){
  for(const sv of TR_LINES){if(!ML_BUILT.has(sv.to))continue;const {out,back}=trLegs(sv);sv.out=out;sv.back=back;
    const run=out.dur+TR_DWELL+back.dur;sv.N=Math.ceil((run+60)/TR_HEAD);sv.P=sv.N*TR_HEAD;sv.dwell=TR_DWELL+Math.max(0,(sv.N-1)*TR_HEAD-run+10);sv.cyc=out.dur+sv.dwell+back.dur;
    for(let i=0;i<sv.N;i++)TRAINS.push({sv,off:sv.off+i*TR_HEAD,cars:null,G:null,s:0,tau:0,stop:null,vis:false});}}

/* ---- every frame: where each train is (from the clock), the crossings, drawing ---- */
const _ta=[0,0],_tb=[0,0];
function trainState(t,now,wall=now){const sv=t.sv,c=((now-t.off)%sv.P+sv.P)%sv.P,o=sv.out,b=sv.back;
  let G,tau;if(c<o.dur){G=o;tau=c;}else if(c<o.dur+sv.dwell){G=o;tau=o.dur;}else if(c<sv.cyc){G=b;tau=c-o.dur-sv.dwell;}else{G=b;tau=b.dur;}
  t.G=G;t.tau=tau;t.s=trFront(G,tau);t.stop=null;t.dep=null;
  if(c>=o.dur&&c<o.dur+sv.dwell){t.stop=sv.to;t.dep=wall+o.dur+sv.dwell-c;}
  else if(c>=sv.cyc){t.stop='gpt';t.dep=wall+sv.P-c;}
  else for(const st of G.stops)if(tau>=st.ta&&tau<st.td){t.stop=st.id;t.dep=wall+st.td-tau;}
  // where it's going next (the end of this leg, or a stop on the way), and when it gets there
  const end=G===o?sv.to:'gpt';t.dest=t.stop===end?(end==='gpt'?sv.to:'gpt'):end;
  const nx=G.stops.find(st=>st.ta>tau);t.next=nx?nx.id:end;t.arr=wall+(nx?nx.ta:G.dur)-tau;
  t.moving=!t.stop&&tau<G.dur;}
// the rails' height where a car is (the terminus's bed is higher)
const trY=(x,z)=>gptAt(Math.floor(x/CH),Math.floor(z/CH))?ML_RX+(GPT_BED+0.37-ML_RX)*clamp((z-6)/4,0,1):ML_RT;
// the trains' clock: the game's seconds, counting on past midnight (a timetable needn't fit a day exactly)
let TRC=null,TRL=0;
function trClock(){const n=sailNow();if(TRC===null){TRC=TRL=n;}let d=n-TRL;if(d<-720)d+=1440;TRC+=d;TRL=n;return TRC;}
function updateTrains(F){
  if(!TRAINS.length)return;const now=trClock(),wall=sailNow(),cx=camera.position.x,cz=camera.position.z;
  for(const t of TRAINS){trainState(t,now,wall);const G=t.G;
    trAt(G,t.s,_ta);trAt(G,t.s-TR_LEN,_tb);
    const vis=Math.min(Math.hypot(_ta[0]-cx,_ta[1]-cz),Math.hypot(_tb[0]-cx,_tb[1]-cz),Math.hypot((_ta[0]+_tb[0])/2-cx,(_ta[1]+_tb[1])/2-cz))<1000||(ride&&ride.t===t);  // (the one you're on always)
    if(vis&&!t.cars)t.cars=makeTrainModel();
    // (going back the train doesn't turn round: its cars keep their places and the way they face, the last one leads)
    const back=G===t.sv.back;
    if(t.cars)for(let i=0;i<TR_CARS;i++){const pi=back?TR_CARS-1-i:i,g=t.cars[pi];g.visible=vis;if(!vis)continue;
      const f=t.s-i*(TR_CAR+TR_GAP);trAt(G,f-3,_ta);trAt(G,f-TR_CAR+3,_tb);
      const dx=_ta[0]-_tb[0],dz=_ta[1]-_tb[1];g.position.set((_ta[0]+_tb[0])/2,(trY(..._ta)+trY(..._tb))/2,(_ta[1]+_tb[1])/2);
      g.rotation.y=Math.atan2(-dx,-dz)+(pi===TR_CARS-1?Math.PI:0)+(back?Math.PI:0);
      if(pi===0||pi===TR_CARS-1){const lg=TR_GEO[(pi===0)!==back?'front':'rear'][1];if(g.children[1].geometry!==lg)g.children[1].geometry=lg;}}  // (white lights at the front, red at the back)
    t.vis=vis;}
  updateXings(now);trainPush();}
// you on foot don't stand inside a train: pushed out sideways from any car you're in
function trainPush(){const p=player;if(p.car||p.inside||p.deck||p.train)return;
  for(const t of TRAINS){if(!t.vis)continue;for(const g of t.cars){const h=g.rotation.y,fx=-Math.sin(h),fz=-Math.cos(h),dx=p.x-g.position.x,dz=p.z-g.position.z;
    const a=dx*fx+dz*fz,b=dx*-fz+dz*fx;if(Math.abs(a)>TR_CAR/2+0.2||Math.abs(b)>1.9||p.y>g.position.y+4)continue;
    const o=(b<0?-1.9:1.9)-b;p.x+=-fz*o;p.z+=fx*o;}}}

/* ---- level crossings ---- */
// the booms (a striped box, turned about the post's pivot) and the lit lamps, for the crossings near you
const XB_N=64,XL_N=160;
const XB_MESH=(()=>{const c=document.createElement('canvas');c.width=4;c.height=32;const g=c.getContext('2d');
  for(let i=0;i<8;i++){g.fillStyle=i&1?'#ffffff':'#c0392b';g.fillRect(0,i*4,4,4);}const tex=new THREE.CanvasTexture(c);tex.magFilter=THREE.NearestFilter;
  const geo=new THREE.BoxGeometry(1,1,1);geo.translate(0,0.5,0);
  const m=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({map:tex}),XB_N);m.count=0;m.frustumCulled=false;m.castShadow=true;scene.add(m);return m;})();
const XL_MESH=(()=>{const m=new THREE.InstancedMesh(new THREE.BoxGeometry(0.22,0.22,0.06),new THREE.MeshBasicMaterial({color:0xff2a1a}),XL_N);m.count=0;m.frustumCulled=false;scene.add(m);return m;})();
const _xo=new THREE.Object3D(),_xax=new THREE.Vector3();
let _xlast=0;
function updateXings(now){
  let dt=now-_xlast;_xlast=now;const jump=dt<0||dt>2;  // (after a jump in time: barriers straight to where they'd be)
  for(const c of ML_XING)c.on=false;
  for(const t of TRAINS)for(const [c,,on,off] of t.G.xs)if(t.tau>=on&&t.tau<off)c.on=true;
  const cx=camera.position.x,cz=camera.position.z,flash=Math.floor(performance.now()/500)&1;let nb=0,nl=0;
  for(const c of ML_XING){if(jump){c.t=c.on?99:0;c.ang=c.on?1:0;}else{c.t=c.on?c.t+dt:0;c.ang=clamp(c.ang+(c.on&&c.t>5?1:-1)*dt*0.35,0,1);}
    const p0=c.posts[0];if(Math.hypot(p0.x-cx,p0.z-cz)>320)continue;
    for(const P of c.posts){
      if(P.boom&&nb<XB_N){const a=[-P.acr[0]*Math.sign(P.ac),0,-P.acr[1]*Math.sign(P.ac)],th=c.ang*Math.PI/2*0.985;
        _xo.position.set(P.bx,1.2,P.bz);_xax.set(a[2],0,-a[0]);_xo.quaternion.setFromAxisAngle(_xax,th);_xo.scale.set(0.2,ROADW+0.3,0.2);_xo.updateMatrix();XB_MESH.setMatrixAt(nb++,_xo.matrix);}
      if(c.on&&nl<XL_N){const s=flash?0.38:-0.38;_xo.position.set(P.x+P.f[0]*0.22+P.acr[0]*s,2.43,P.z+P.f[1]*0.22+P.acr[1]*s);_xo.quaternion.setFromAxisAngle(_xax.set(0,1,0),P.f[0]?Math.PI/2:0);_xo.scale.set(1,1,1);_xo.updateMatrix();XL_MESH.setMatrixAt(nl++,_xo.matrix);}}}
  XB_MESH.count=nb;XB_MESH.instanceMatrix.needsUpdate=true;XL_MESH.count=nl;XL_MESH.instanceMatrix.needsUpdate=true;}
// traffic on a street with a crossing: how far a car (on c.node -> c.d, c.s along) has to its stop line, or null
// when the crossing is clear or it's already past the line (js/cars.js stops it like at a red light)
function trXingStop(car){const c=ML.xroad&&ML.xroad.get(roadKey(car.node,car.d));if(!c||!c.on)return null;
  const dir=car.d[0]||car.d[1],p=(car.d[0]?car.node[0]:car.node[1])*CH+dir*(6+car.s),K=ROADW+0.9;
  const line=dir>0?Math.min(c.lo(K),c.lo(-K))-0.5:Math.max(c.hi(K),c.hi(-K))+0.5,dd=dir*(line-p)-car.T.hl;
  return dd>-0.5?dd:null;}

/* ---- riding: board a train standing at your platform, sit by a window, get off at the next station ---- */
// A carriage you ride in swaps its body for one with an inside (seats, windows of glass, ceiling lights, a few other
// passengers). At the terminus you need a ticket for the line the train runs on (the gates let you onto the
// platforms only with one anyway); at the other stations anyone can get on. The ticket is used up when you get off at
// the station it's for. V: the view from outside, circling the train; E while it stands at a station: get off.
const TR_WINS=[];for(let z=-TR_CAR/2+3.2;z<TR_CAR/2-2.4;z+=2.3)if(Math.abs(Math.abs(z)-TR_CAR/2+1.6)>1.6)TR_WINS.push(z);
const TR_ROWS=TR_WINS.flatMap(w=>[+(w-0.62).toFixed(2),+(w+0.62).toFixed(2)]);  // (a bay at each window: two rows facing each other over a table)
function trainInsideGeo(){
  const B=new GB(),L=new GB(),Gl=new GB(),hl=TR_CAR/2,W=1.42,CREAM=0xece6da,RED=0x7a2f3b,WALL=0xe9e3d6,DARK=0x24262b;
  for(const z of [-hl+3,hl-3])B.box(0,0.05,z,2.3,0.7,2.6,DARK);B.box(0,0.75,0,2.7,0.35,TR_CAR-0.8,0x33302d);
  B.box(0,1.05,0,2.86,0.1,TR_CAR-0.3,0x5a5f68);B.box(0,1.151,0,0.9,0.005,TR_CAR-0.6,0x6b3a3f);  // the floor, a carpet up the aisle
  const wins=TR_WINS;
  for(const s of [-1,1]){
    B.box(s*W,1.1,0,0.08,1.2,TR_CAR-0.3,WALL);B.box(s*W,3.3,0,0.08,0.5,TR_CAR-0.3,WALL);  // the wall below and above the windows
    let a=-hl+0.15;for(const w of wins.concat([hl-0.15+0.85])){const b=w-0.85;if(b-a>0.01)B.box(s*W,2.3,(a+b)/2,0.08,1.0,b-a,WALL);a=w+0.85;}
    for(const w of wins)Gl.box(s*W,2.3,w,0.03,1.0,1.7,0xbfe3ff);
    B.box(s*(W+0.06),1.1,0,0.03,1.0,TR_CAR-0.4,RED);B.box(s*(W+0.06),3.3,0,0.03,0.5,TR_CAR-0.4,CREAM);  // (outside, under and over the windows)
    for(const d of [-hl+1.6,hl-1.6])B.box(s*(W-0.02),1.15,d,0.06,2.4,1.2,0xcfc8ba);}  // the doors, from inside
  B.box(0,3.8,0,2.94,0.12,TR_CAR-0.2,0xb7b2a8);B.quad([[-W,3.79,-hl+0.1],[W,3.79,-hl+0.1],[W,3.79,hl-0.1],[-W,3.79,hl-0.1]],[0,1,0],0xeeeae2);  // (the ceiling: facing down, lit as if it faced up)
  for(const e of [-1,1]){B.box(0,1.1,e*(hl-0.1),2.94,2.75,0.12,WALL);B.box(0,1.15,e*(hl-0.17),0.9,2.1,0.03,0x9aa1aa);B.box(0,1.2,e*(hl+0.05),1.5,2.5,0.3,DARK);}
  // seats in pairs either side of the aisle, half facing each way round a table in the middle of each bay
  TR_ROWS.forEach((z,i)=>{const f=i%2?-1:1;for(const s of [-1,1]){B.box(s*0.9,1.15,z,1.0,0.42,0.5,0x2f4f8a);B.box(s*0.9,1.57,z-f*0.22,1.0,0.65,0.1,0x3b5fa0);B.box(s*0.9,2.15,z-f*0.22,1.0,0.14,0.14,0xd9d2c4);}});
  for(const z of wins)for(const s of [-1,1]){B.box(s*1.05,1.83,z,0.7,0.05,0.5,0xd8cdb8);B.box(s*1.05,1.15,z,0.08,0.68,0.08,0x9aa1aa);}  // the tables
  for(const z of [-hl+0.8,hl-0.8])L.box(0,3.72,z,1.6,0.05,0.25,0xffffff);L.box(0,3.72,0,0.3,0.05,TR_CAR-2.6,0xffffff);
  return [B.build(),L.build(),Gl.build()];}
let TR_IN=null,ride=null;  // ride: {t, g (the carriage), pi (which one), seat [x, z], glass, people, view}
const _rv=new THREE.Vector3(),_rt=new THREE.Vector3();
// the line a service runs on, and whether your ticket is for it
const trLine=sv=>{const d=mlDests().find(([S])=>S.id===sv.to);return d?d[1]:'';};
const trTicketOk=t=>{const k=player.railTicket;if(!k)return false;const d=mlDests().find(([S])=>S.id===k.to);return !!d&&d[1]===trLine(t.sv);};
// a train standing at a platform you're on, with you beside one of its middle carriages
function boardableTrain(){const p=player;if(p.car||p.inside||p.deck||p.bus||p.ship||p.plane||p.wheel||ride||p.y<0.7)return null;
  for(const t of TRAINS){if(!t.stop||!t.vis)continue;
    for(let pi=1;pi<TR_CARS-1;pi++){const g=t.cars[pi],dx=p.x-g.position.x,dz=p.z-g.position.z,fx=-Math.sin(g.rotation.y),fz=-Math.cos(g.rotation.y);
      if(Math.abs(dx*fx+dz*fz)<TR_CAR/2&&Math.abs(dx*fz-dz*fx)<3.6&&Math.abs(p.y-g.position.y-1)<1.2)return {t,pi};}}
  return null;}
const trainBoardHint=(b,key)=>b.t.stop!=='gpt'||trTicketOk(b.t)?key+' to board the train to '+ML_ST[b.t.dest].name:
  player.railTicket?'Your ticket to '+player.railTicket.name+' isn\'t for the '+trLine(b.t.sv)+' (this train goes to '+ML_ST[b.t.sv.to].name+')':'You need a ticket: the counters are in the booking hall';
function boardTrain(b){const {t,pi}=b;
  if(t.stop==='gpt'&&!trTicketOk(t)){toast(trainBoardHint(b,''));return;}
  fadeSwap(()=>{TR_IN=TR_IN||trainInsideGeo();const g=t.cars[pi],[body,glow]=g.children,r=rng((Date.now()&0xffff)+11);
    body.geometry=TR_IN[0];glow.geometry=TR_IN[1];body.receiveShadow=false;const glass=new THREE.Mesh(TR_IN[2],glassMat);glass.renderOrder=3;g.add(glass);
    // your seat: the one nearest where you got on, on the platform's side; a few others, never in yours
    g.updateWorldMatrix(true,false);_rv.set(player.x,0,player.z);g.worldToLocal(_rv);const sx=_rv.x<0?-0.9:0.9;
    let sz=TR_ROWS[0];for(const z of TR_ROWS)if(Math.abs(z-_rv.z)<Math.abs(sz-_rv.z))sz=z;
    const people=[];for(const z of TR_ROWS)for(const s of [-1,1])if(!(s*0.9===sx&&Math.abs(z-sz)<1.3)&&r()<0.3){const pg=seatedPerson(s*0.9,z,r);if(TR_ROWS.indexOf(z)%2===0)pg.rotation.y=Math.PI;g.add(pg);people.push(pg);}
    ride={t,g,pi,seat:[sx,sz],glass,people,view:'in'};player.train=ride;
    const h=g.rotation.y,wx=Math.cos(h)*Math.sign(sx),wz=-Math.sin(h)*Math.sign(sx);
    player.man.g.visible=false;cam.yaw=Math.atan2(-wx,-wz);cam.pitch=0.05;carThud(0.06);
    toast('All aboard for '+ML_ST[t.dest].name+'! V: view from outside · E at a station: get off');});}
function leaveTrain(){
  fadeSwap(()=>{const {g,glass,people,seat,t,pi}=ride,[body,glow]=g.children,kind=pi===0?'front':pi===TR_CARS-1?'rear':'mid';
    body.geometry=TR_GEO[kind][0];glow.geometry=TR_GEO[kind][1];body.receiveShadow=true;g.remove(glass);for(const pg of people){g.remove(pg);pg.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
    // onto the platform: on your side of the train if it's there, otherwise the other side
    const h=g.rotation.y,rx=Math.cos(h),rz=-Math.sin(h),s0=Math.sign(seat[0])||1,p=player;let out=null;g.updateWorldMatrix(true,false);
    for(const s of [s0,-s0]){_rv.set(0,0,seat[1]);g.localToWorld(_rv);const x=_rv.x+rx*s*3.1,z=_rv.z+rz*s*3.1,y=groundY(x,z,_rv.y+1.5);if(y>_rv.y+0.4){out=[x,z,y,s];break;}}
    if(!out){_rv.set(0,0,seat[1]);g.localToWorld(_rv);out=[_rv.x+rx*s0*3.1,_rv.z+rz*s0*3.1,_rv.y+0.7,s0];}
    p.x=out[0];p.z=out[1];p.y=out[2];p.vy=0;p.h=Math.atan2(-out[3]*rx,-out[3]*rz);
    p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.25;
    if(p.railTicket&&p.railTicket.to===t.stop){p.railTicket=null;toast('Ticket used: welcome to '+ML_ST[t.stop].name+'!');}
    ride=null;p.train=null;carThud(0.06);});}
function trainExit(){if(ride.t.stop)leaveTrain();else toast('Wait until the train stops at '+ML_ST[ride.t.next].name+' (arrives '+clockStr(ride.t.arr)+')');}
// each frame while riding: you move with your seat (so the city streams round you)
function rideStep(){const {g,seat}=ride;g.updateWorldMatrix(true,false);_rv.set(seat[0],1.6,seat[1]);g.localToWorld(_rv);
  player.x=_rv.x;player.z=_rv.z;player.y=_rv.y;player.man.g.position.copy(_rv);}
// the camera: at your eyes in the seat, looking where the mouse points; or (V) outside, circling the train
function rideCamera(dt){const {t,g,seat}=ride;
  if(ride.view==='in'){g.updateWorldMatrix(true,false);_rv.set(seat[0]*0.95,2.4,seat[1]);g.localToWorld(_rv);camera.position.copy(_rv);
    const p=clamp(cam.pitch,-1.1,1.1);_rt.set(_rv.x-Math.sin(cam.yaw)*Math.cos(p),_rv.y-Math.sin(p),_rv.z-Math.cos(cam.yaw)*Math.cos(p));camera.lookAt(_rt);}
  else{const a=t.cars[2].position,b=t.cars[3].position,p=Math.max(0.05,cam.pitch),d=42;_rt.set((a.x+b.x)/2,(a.y+b.y)/2+2.5,(a.z+b.z)/2);
    _rv.set(_rt.x+Math.sin(cam.yaw)*Math.cos(p)*d,_rt.y+Math.sin(p)*d,_rt.z+Math.cos(cam.yaw)*Math.cos(p)*d);
    camera.position.lerp(_rv,1-Math.exp(-dt*8));camera.lookAt(_rt);}
  if(Math.abs(camera.fov-62)>0.05){camera.fov=lerp(camera.fov,62,0.1);camera.updateProjectionMatrix();}}
function toggleTrainView(){ride.view=ride.view==='in'?'out':'in';cam.pitch=ride.view==='out'?0.3:0.05;}
// the HUD: where you're going, and when
const trainMode=()=>{const t=ride.t;return 'Train · '+(t.stop?'at '+ML_ST[t.stop].name+' · departs '+clockStr(t.dep):'to '+ML_ST[t.next].name+' · arrives '+clockStr(t.arr));};
// the carriage's ceiling lights at night (night-light slots, js/nightlights.js)
function rideLights(U,n,on){if(!ride||ride.view!=='in'||on<=0)return n;ride.g.updateWorldMatrix(true,false);
  for(const z of [-5,5]){_rv.set(0,3.6,z);ride.g.localToWorld(_rv);U.nlP.value[n].set(_rv.x,_rv.y,_rv.z,5);U.nlD.value[n].set(0,-1,0,0);U.nlC.value[n].set(0.5,0.46,0.38).multiplyScalar(on);n++;}
  return n;}

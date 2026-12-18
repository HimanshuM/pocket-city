/* ---------- new world trains: the timetable, the trains, level crossings, live boards ---------- */
import * as THREE from 'three';
import {clamp} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {clockStr} from './cruise.js';
import {TR_CAR,TR_CARS,TR_FAST,TR_GAP,TR_LEN,TR_V,TR_WARN,TR_XV,XB_MESH,XB_N,XL_MESH,XL_N,trClock,trFront,trGeo,trIdx,
  trSim,trTimeAt} from './trains.js';
import {oBoxMake} from './collision.js';
import {nrdPt} from './nwroads.js';
import {NRL,NRL_G,NRL_TOP,nrlXPosts,nrlXoOff} from './nwrail.js';
import {NST} from './nwstation.js';
/* Step S1 of docs/new-world-build.md, part 3 (2026-12-18): trains on the new world's railways. Each line (NRL.lines) has
   one service from its first station to its last and back, calling at every station between. A trip is a leg (ntrLeg):
   points along the track on the train's right, a speed limit at each (TR_FAST out in the country, TR_V near a station,
   TR_XV over a crossover, lower on curves), its motion worked out once by the old world's trSim (speeding up, keeping to
   the limits, braking to stop with the train's middle at each station). Coming in to an end station a train crosses
   over to the other track (the crossover just outside its platforms: E.xo, js/nwrail.js), so it leaves on its right
   again. NTR_N trains run round the cycle (out, standing, back, standing) evenly spaced; where a train is comes only from
   the clock (trClock), so they keep time when you hold T or sleep. A train is TR_CARS cars (the old world's red and
   cream carriages, trGeo); the cab at the front shows white lights, the one at the back red, swapping at each end.
   Level crossings (NRL.xs, kind 'level'): their lights flash from TR_WARN s before a train reaches them until it's past,
   the barriers come down 5 s later (the old world's instanced booms and lamps, XB_MESH and XL_MESH), and the new world's
   traffic stops at the line (ntrPathX, from js/nwtraffic.js). The stations' boards (NST.boards, js/nwstation.js) show
   the next departures and arrivals. ntrCheck() and ntrSweep() in the console. */
const NTR_N=2,NTR_DW=50,NTR_STEP=2,NTR_NEAR=550,NTR_SEE=1500;  // (trains; at least this long standing at each end; points every NTR_STEP m along a leg)
const NTR={ready:false,svs:[],trains:[],xv:-1};

// a leg along rail E going d (+1: up its points) from station A to station B: the train's rear at A's middle less half
// its length, standing at the end with its middle at B's. G: P [x, z] and Y (the rails' top) every NTR_STEP m, A the
// distance along it, V the speed limit, stops (the stations between), then trSim's motion (S, dur, each stop's ta, td)
function ntrLeg(E,d,A,B){const s0=A.s-d*TR_LEN/2,s1=B.s+d*TR_LEN/2,L=Math.abs(s1-s0),n=Math.ceil(L/NTR_STEP),Z=E.xo.find(z=>z.S===B);
  const P=[],Y=[],AA=[],V=[];
  for(let k=0;k<=n;k++){const l=L*k/n,s=s0+d*l,Q=nrdPt(E,s),inZ=Z&&s>=Z.s0&&s<=Z.s1,past=Z&&(d>0?s>Z.s1:s<Z.s0);
    const o=inZ?nrlXoOff(Z)(s):past?-d*NRL_G:d*NRL_G,nl=Math.hypot(Q.nx,Q.nz)||1;
    P.push([Q.x+Q.nx/nl*o,Q.z+Q.nz/nl*o]);Y.push(Q.y+NRL_TOP);AA.push(l);
    V.push(inZ?TR_XV:E.st.some(S=>Math.abs(S.s-s)<NTR_NEAR)?TR_V:TR_FAST);}
  // (on a curve, no faster than a comfortable sideways pull allows: its radius over ~10 m either side)
  for(let i=5;i<P.length-5;i++){const [ax,az]=P[i-5],[bx,bz]=P[i],[cx,cz]=P[i+5],cr=Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax));if(cr<1e-3)continue;
    const R=Math.hypot(bx-ax,bz-az)*Math.hypot(cx-bx,cz-bz)*Math.hypot(cx-ax,cz-az)/(2*cr);V[i]=Math.min(V[i],Math.sqrt(2.5*R));}
  const mid=E.st.filter(S=>S!==A&&S!==B&&(S.s-A.s)*d>0&&(B.s-S.s)*d>0);
  const G={E,d,s0,P,Y,A:AA,V,len:L,from:A,to:B,stops:mid.map(S=>({id:S.name,S,s:Math.abs(S.s+d*TR_LEN/2-s0),w:30}))};
  trSim(G);G.xv=-1;return G;}
// a point ℓ along leg G: x, y (the rails' top), z
function ntrAt(G,l,out){l=clamp(l,0,G.len);const i=Math.min(trIdx(G,l),G.P.length-2),f=(l-G.A[i])/((G.A[i+1]-G.A[i])||1),a=G.P[i],b=G.P[i+1];
  out[0]=a[0]+(b[0]-a[0])*f;out[1]=G.Y[i]+(G.Y[i+1]-G.Y[i])*f;out[2]=a[1]+(b[1]-a[1])*f;return out;}
// which platform at station S a train at offset o (from the line's middle, along E.nrm) stands at: 1 on the station
// building's (or the concourse's) side, 2 the other
const ntrPlat=(S,o)=>Math.sign(o)===S.side?1:2;

// the services: each line out and back; the cycle P a whole number of minutes, the spare time standing at each end
function ntrSetup(){NTR.svs.length=0;for(const t of NTR.trains)for(const g of t.cars)scene.remove(g);NTR.trains.length=0;
  for(const E of NRL.lines){if(!E.st||E.st.length<2||!E.xo)continue;const A=E.st[0],B=E.st[E.st.length-1],L0=ntrLeg(E,1,A,B),L1=ntrLeg(E,-1,B,A);
    const P=Math.ceil((L0.dur+L1.dur+2*NTR_DW)/60)*60,W=(P-L0.dur-L1.dur)/2,sv={E,legs:[L0,L1],P,W,N:NTR_N,head:P/NTR_N,name:A.name+' - '+B.name};
    NTR.svs.push(sv);for(let k=0;k<NTR_N;k++)NTR.trains.push(ntrMake(sv,k*P/NTR_N,k));}
  NTR.ready=true;}
function ntrMake(sv,off,k){const GE=trGeo('reg'),cars=[];
  for(let i=0;i<TR_CARS;i++){const [bg,lg]=GE[i===0?'front':i===TR_CARS-1?'rear':'mid'],g=new THREE.Group(),body=new THREE.Mesh(bg,propMat),lt=new THREE.Mesh(lg,glowMat);
    body.castShadow=true;body.receiveShadow=true;g.add(body,lt);g.rotation.order='YXZ';g.visible=false;g.userData={body,lt};scene.add(g);cars.push(g);}
  return {sv,off,k,cars,leg:0,tau:0,G:sv.legs[0],boxes:[]};}
// where train t is at time now: its leg (0 out, 1 back) and time into it (tau), the station it stands at (stop, until
// dep), else the next it calls at (next, at arr)
function ntrState(t,now){const sv=t.sv,[L0,L1]=sv.legs,W=sv.W,c=((now-t.off)%sv.P+sv.P)%sv.P,base=now-c;
  t.stop=null;t.next=null;
  if(c<W){t.leg=0;t.tau=0;t.stop=L0.from;t.dep=base+W;}
  else if(c<W+L0.dur){t.leg=0;t.tau=c-W;}
  else if(c<2*W+L0.dur){t.leg=1;t.tau=0;t.stop=L1.from;t.dep=base+2*W+L0.dur;}
  else{t.leg=1;t.tau=c-2*W-L0.dur;}
  const G=t.G=sv.legs[t.leg],t0=base+(t.leg?2*W+L0.dur:W);  // (t0: when this leg leaves its first station)
  if(!t.stop){for(const st of G.stops){if(t.tau<st.ta){t.next=st.S;t.arr=t0+st.ta;break;}if(t.tau<st.td){t.stop=st.S;t.dep=t0+st.td;break;}}
    if(!t.stop&&!t.next){t.next=G.to;t.arr=t0+G.dur;}}
  return t;}

/* ---- placing the trains ---- */
const _ntrA=[0,0,0],_ntrB=[0,0,0],NTR_BOG=TR_CAR/2-3;
function ntrPlace(t,see){const G=t.G,front=trFront(G,t.tau),rev=t.leg===1,GE=trGeo('reg');t.boxes.length=0;
  for(let j=0;j<TR_CARS;j++){const g=t.cars[rev?TR_CARS-1-j:j];if(!see){g.visible=false;continue;}
    const lc=front-j*(TR_CAR+TR_GAP)-TR_CAR/2;ntrAt(G,lc+NTR_BOG,_ntrA);ntrAt(G,lc-NTR_BOG,_ntrB);
    const fx=_ntrA[0]-_ntrB[0],fz=_ntrA[2]-_ntrB[2],fl=Math.hypot(fx,fz)||1,cx=(_ntrA[0]+_ntrB[0])/2,cy=(_ntrA[1]+_ntrB[1])/2,cz=(_ntrA[2]+_ntrB[2])/2,back=j===TR_CARS-1;
    let h=Math.atan2(-fx,-fz),p=Math.atan2(_ntrA[1]-_ntrB[1],fl);if(back){h+=Math.PI;p=-p;}
    // (the cabs: the one in front a front cab facing the way it goes, the one behind a rear cab facing back)
    if(j===0||back){const [bg,lg]=GE[j===0?'front':'rear'];if(g.userData.body.geometry!==bg){g.userData.body.geometry=bg;g.userData.lt.geometry=lg;}}
    g.position.set(cx,cy,cz);g.rotation.set(p,h,0);g.visible=true;
    t.boxes.push(oBoxMake(cx,cz,Math.atan2(-fz/fl,fx/fl),TR_CAR/2,1.55,cy+4.3,cy-0.6));}}

/* ---- level crossings ---- */
// each leg's level crossings: [crossing, lights on from, off at] (times from the leg's start); worked out again when
// the crossings change (a city's roads are made after the railways)
function ntrLegX(G){if(G.xv===NRL.xs.length)return G.xs;G.xv=NRL.xs.length;G.xs=[];
  for(const X of NRL.xs){if(X.kind!=='level'||X.R!==G.E)continue;const lx=(X.R.s[X.k]-G.s0)*G.d;if(lx<=0||lx>=G.len)continue;
    G.xs.push([X,trTimeAt(G,lx-8)-TR_WARN,trTimeAt(G,lx+TR_LEN+10)]);}
  return G.xs;}
const _ntrXo=new THREE.Object3D(),_ntrAx=new THREE.Vector3();let _ntrXl=null;
function ntrXings(now){const dt=_ntrXl===null?99:now-_ntrXl;_ntrXl=now;const jump=dt<0||dt>2,XS=NRL.xs;
  for(const X of XS)if(X.kind==='level')X.on=false;
  for(const t of NTR.trains)for(const [X,on,off] of ntrLegX(t.G))if(t.tau>=on&&t.tau<off)X.on=true;
  const cx=camera.position.x,cz=camera.position.z,flash=Math.floor(performance.now()/500)&1;let nb=0,nl=0;
  for(const X of XS){if(X.kind!=='level')continue;if(jump){X.t=X.on?99:0;X.ang=X.on?1:0;}else{X.t=X.on?(X.t||0)+dt:0;X.ang=clamp((X.ang||0)+(X.on&&X.t>5?1:-1)*dt*0.35,0,1);}
    if(Math.hypot(X.x-cx,X.z-cz)>320)continue;
    for(const Q of nrlXPosts(X)){
      if(Q.boom&&nb<XB_N){const th=X.ang*Math.PI/2*0.985;_ntrXo.position.set(Q.x+Q.ax*0.35,Q.y+1.1,Q.z+Q.az*0.35);_ntrAx.set(Q.az,0,-Q.ax);
        _ntrXo.quaternion.setFromAxisAngle(_ntrAx,th);_ntrXo.scale.set(0.2,Q.len,0.2);_ntrXo.updateMatrix();XB_MESH.setMatrixAt(nb++,_ntrXo.matrix);}
      if(X.on&&nl<XL_N){const s=flash?0.38:-0.38,[fx,fz]=Q.f;_ntrXo.position.set(Q.x+fx*0.3-fz*s,Q.y+2.43,Q.z+fz*0.3+fx*s);_ntrXo.rotation.set(0,Math.atan2(fx,fz),0);_ntrXo.scale.set(1.3,1.3,1);_ntrXo.updateMatrix();XL_MESH.setMatrixAt(nl++,_ntrXo.matrix);}}}
  XB_MESH.count=nb;XB_MESH.instanceMatrix.needsUpdate=true;XL_MESH.count=nl;XL_MESH.instanceMatrix.needsUpdate=true;}
// (js/nwtraffic.js) the level crossings on traffic path P: [where a car's front stops (along P), crossing], nearest
// first; kept on the path until the crossings change
function ntrPathX(P){if(P.lxv===NRL.xs.length)return P.lxs;P.lxv=NRL.xs.length;P.lxs=[];if(!P.E||P.turn)return P.lxs;
  for(const X of NRL.xs){if(X.kind!=='level'||X.E!==P.E||X.i<P.a||X.i>P.b)continue;const k=P.dir>0?X.i-P.a:P.b-X.i;if(k<0||k>=P.n)continue;
    const R=X.R,w=(R.C.hw+R.C.sh+2.4)/Math.max(0.3,X.sin);P.lxs.push([P.s[k]-w,X]);}
  P.lxs.sort((a,b)=>a[0]-b[0]);return P.lxs;}

/* ---- boards ---- */
// every train at station S from a little before now: {t (arrives or leaves), dep (true: leaving), to, from, plat, on
// (standing there now)}
function ntrCalls(S,now){const out=[];
  for(const sv of NTR.svs){const [L0,L1]=sv.legs,W=sv.W;
    for(let k=0;k<NTR_N;k++){const off=k*sv.P/NTR_N,c=((now-off)%sv.P+sv.P)%sv.P;
      for(let n=-1;n<=2;n++){const base=now-c+n*sv.P;
        for(const [G,t0] of [[L0,base+W],[L1,base+2*W+L0.dur]]){const ob=G.d*NRL_G;
          if(G.from===S)out.push({t:t0,dep:true,to:G.to.name,from:G.from.name,plat:ntrPlat(S,ob),stand:W});
          if(G.to===S)out.push({t:t0+G.dur,dep:false,to:G.to.name,from:G.from.name,plat:ntrPlat(S,-ob),stand:W});
          for(const st of G.stops)if(st.S===S){out.push({t:t0+st.td,dep:true,to:G.to.name,from:G.from.name,plat:ntrPlat(S,ob),stand:st.w});out.push({t:t0+st.ta,dep:false,to:G.to.name,from:G.from.name,plat:ntrPlat(S,ob),stand:st.w});}}}}}
  return out;}
const ntrDepartures=(S,now,n)=>ntrCalls(S,now).filter(e=>e.dep&&e.t>=now-0.5).sort((a,b)=>a.t-b.t).slice(0,n).map(e=>({...e,on:e.t-now<e.stand}));
const ntrArrivals=(S,now,n)=>ntrCalls(S,now).filter(e=>!e.dep&&e.t>=now-30).sort((a,b)=>a.t-b.t).slice(0,n).map(e=>({...e,on:e.t<=now}));
// a board's picture: the rows (time, where to or from, platform, how it's doing), amber for departures, green arrivals
function ntrDrawBoard(B,now){const g=B.g,W=B.cv.width,H=B.cv.height,rows=B.rows,rh=H/rows,arr=B.kind==='arr';
  g.fillStyle='#10131a';g.fillRect(0,0,W,H);g.textBaseline='middle';
  // (the font as big as the row allows, and no wider than fits the columns: TIME at 2%, where 22%, platform 66%, state 73%)
  const L=arr?ntrArrivals(B.S,now,rows):ntrDepartures(B.S,now,rows),col=arr?'#9cf06a':'#ffb84a',nm=e=>(arr?e.from:e.to).toUpperCase();
  let fs=Math.round(rh*0.62);g.font=`bold ${fs}px monospace`;const k=Math.max(g.measureText('BOARDING').width/(W*0.26),...L.map(e=>g.measureText(nm(e)).width/(W*0.44)));if(k>1){fs=Math.floor(fs/k);g.font=`bold ${fs}px monospace`;}
  L.forEach((e,r)=>{const y=rh*(r+0.5);g.fillStyle=col;g.fillText(clockStr(e.t),W*0.02,y);g.fillText(nm(e),W*0.2,y);
    g.fillText(String(e.plat),W*0.66,y);g.fillStyle=e.on?'#f6f2e6':col;g.fillText(arr?(e.on?'ARRIVED':'ON TIME'):(e.on?'BOARDING':'ON TIME'),W*0.72,y);});
  if(!L.length){g.fillStyle=col;g.fillText('NO TRAINS',W*0.02,rh*0.5);}
  B.tex.needsUpdate=true;}
// the boards near you: a canvas each, made the first time you're near, redrawn every 2 s within NTR_BSEE
const NTR_BSEE=70;let _ntrBt=0;
function ntrBoards(now){const T=performance.now();if(T-_ntrBt<400)return;_ntrBt=T;
  const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;
  for(const B of NST.boards.values()){const d=Math.hypot(B.x-cx,B.y-cy,B.z-cz),see=d<NTR_BSEE;
    if(!see){if(B.m)B.m.visible=false;continue;}
    if(!B.m){B.cv=document.createElement('canvas');B.cv.width=512;B.cv.height=Math.round(512*B.h/B.w);B.g=B.cv.getContext('2d');B.tex=new THREE.CanvasTexture(B.cv);B.tex.anisotropy=4;
      B.m=new THREE.Mesh(new THREE.PlaneGeometry(B.w,B.h),new THREE.MeshBasicMaterial({map:B.tex,toneMapped:false}));B.m.position.set(B.x,B.y,B.z);B.m.rotation.y=Math.atan2(B.nx,B.nz);scene.add(B.m);B.last=-1e9;}
    B.m.visible=true;if(T-B.last>2000){B.last=T;ntrDrawBoard(B,now);}}}

/* ---- each frame ---- */
function updateNwTrains(){if(!NTR.ready){if(!NRL.ready||!NRL.lines.length)return;ntrSetup();}
  const now=trClock(),cx=camera.position.x,cz=camera.position.z;
  for(const t of NTR.trains){ntrState(t,now);const G=t.G;ntrAt(G,trFront(G,t.tau)-TR_LEN/2,_ntrA);ntrPlace(t,Math.hypot(_ntrA[0]-cx,_ntrA[2]-cz)<NTR_SEE);}
  ntrXings(now);ntrBoards(now);}
// (gatherBoxes) the cars near (x, z) as turned boxes, so you and cars bump into them
const _ntrNb=[];
function ntrBoxes(x,z){_ntrNb.length=0;for(const t of NTR.trains)for(const b of t.boxes)if(x>b[0]-30&&x<b[2]+30&&z>b[1]-30&&z<b[3]+30)_ntrNb.push(b);return _ntrNb;}

/* ---- the console ---- */
// each service: its legs' lengths and times, the cycle, how long trains stand at the ends, the level crossings
function ntrCheck(){if(!NTR.ready)return 'not set up';return NTR.svs.map(sv=>({service:sv.name,cycle:sv.P,every:sv.head,stand:Math.round(sv.W),
  legs:sv.legs.map(G=>({from:G.from.name,to:G.to.name,length:Math.round(G.len),secs:Math.round(G.dur),top:Math.round(Math.max(...G.V)*3.6)+' km/h',crossings:ntrLegX(G).map(([X,on,off])=>({road:X.E.name,on:Math.round(on),off:Math.round(off)}))}))}));}
// every second over two cycles: every car of every train against every car of every other (turned boxes overlapping:
// the separating axis test); the closest they come
function ntrSweep(){if(!NTR.ready)return 'not set up';const now0=trClock(),T=Math.max(...NTR.svs.map(sv=>sv.P))*2,saved=NTR.trains.map(t=>t.boxes.slice());let hits=[],close=1e9;
  const sep=(a,b)=>{const [ax,az,ac,as,ahu,ahv]=a.o,[bx,bz,bc,bs,bhu,bhv]=b.o,dx=bx-ax,dz=bz-az;
    for(const [ux,uz] of [[ac,-as],[as,ac],[bc,-bs],[bs,bc]]){const ra=ahu*Math.abs(ux*ac-uz*as)+ahv*Math.abs(ux*as+uz*ac),rb=bhu*Math.abs(ux*bc-uz*bs)+bhv*Math.abs(ux*bs+uz*bc),d=Math.abs(dx*ux+dz*uz);if(d>ra+rb)return d-ra-rb;}return -1;};
  for(let s=0;s<T;s++){for(const t of NTR.trains){ntrState(t,now0+s);ntrPlace(t,true);}
    for(let i=0;i<NTR.trains.length;i++)for(let j=i+1;j<NTR.trains.length;j++)for(const a of NTR.trains[i].boxes)for(const b of NTR.trains[j].boxes){if(Math.abs(a.o[0]-b.o[0])>40||Math.abs(a.o[1]-b.o[1])>40)continue;const g=sep(a,b);close=Math.min(close,g);if(g<0)hits.push({t:s,a:i,b:j});}}
  NTR.trains.forEach((t,i)=>{t.boxes=saved[i];});return {seconds:T,touching:hits.length,first:hits.slice(0,5),closest:+close.toFixed(2)};}
export {NTR_N,NTR_DW,NTR_STEP,NTR_NEAR,NTR_SEE,NTR,ntrLeg,ntrAt,ntrPlat,ntrSetup,ntrMake,ntrState,NTR_BOG,ntrPlace,
  ntrLegX,ntrXings,ntrPathX,ntrCalls,ntrDepartures,ntrArrivals,ntrDrawBoard,NTR_BSEE,ntrBoards,updateNwTrains,ntrBoxes,
  ntrCheck,ntrSweep,_ntrA,_ntrB,_ntrXo,_ntrAx,_ntrXl,_ntrBt,_ntrNb};

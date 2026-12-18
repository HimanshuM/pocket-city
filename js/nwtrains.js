/* ---------- new world trains: the timetable, the trains, level crossings, live boards ---------- */
import * as THREE from 'three';
import {$,clamp,lerp,rng} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {groundY} from './world.js';
import {clockStr} from './cruise.js';
import {TR_CAR,TR_CARS,TR_FAST,TR_GAP,TR_LEN,TR_LV,TR_ROWS,TR_V,TR_WARN,TR_XV,XB_MESH,XB_N,XL_MESH,XL_N,trClock,
  trFront,trGeo,trIdx,trSim,trTimeAt,trainInsideGeo} from './trains.js';
import {oBoxMake} from './collision.js';
import {glassMat,seatedPerson} from './railkit.js';
import {cam,player} from './player.js';
import {keys} from './input.js';
import {carThud} from './audio.js';
import {fadeSwap} from './interiors.js';
import {setTK_AT,showTickets} from './flights.js';
import {toast} from './save.js';
import {nrdPt} from './nwroads.js';
import {NRL,NRL_G,NRL_TOP,nrlXPosts,nrlXoOff} from './nwrail.js';
import {NST} from './nwstation.js';
import {WALLET,money,shopBuy} from './index.js';  // (files loaded later: index.js runs every module in order)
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
const NTR={ready:false,svs:[],trains:[],xv:-1,ride:null,IN:null};  // (ride: the train you're on, part 4)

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
    let h=Math.atan2(-fx,-fz),p=Math.atan2(_ntrA[1]-_ntrB[1],fl);if(back||rev&&j>0){h+=Math.PI;p=-p;}  // (the middle cars always face leg 0's way, so a seat doesn't swing round when it turns back)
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
          if(G.from===S)out.push({t:t0,d:G.d,dep:true,to:G.to.name,from:G.from.name,plat:ntrPlat(S,ob),stand:W});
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

/* ---- tickets and riding (part 4) ---- */
// a ticket costs NTR_FARE0 and NTR_FARE a km along the line; player.railTicket {to, name, nw}: good on any train that
// calls there next (the way it's going); used up when you get off there
const NTR_FARE0=2,NTR_FARE=1,ntrFare=(A,B)=>Math.round((NTR_FARE0+NTR_FARE*Math.abs(A.s-B.s)/1000)*2)/2;
// the station whose ticket window or machine you're standing at, or null
function ntrTixAt(){const p=player;if(p.car||p.inside||p.train||p.fly||!NST.tix.size)return null;
  for(const T of NST.tix.values()){if(Math.abs(p.y-T.y)>1.3)continue;const c=T.c;let pos=0,neg=0;
    for(let e=0;e<4;e++){const [ax,az]=c[e],[bx,bz]=c[(e+1)%4],x=(bx-ax)*(p.z-az)-(bz-az)*(p.x-ax);if(x>0)pos++;else neg++;}
    if(!pos||!neg)return T.S;}
  return null;}
// the ticket card: every other station on the line, its fare and the next train there
function ntrShowTickets(S){setTK_AT('rail');$('tickets').classList.remove('hidden');if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  $('tkNote').textContent='Train tickets from '+S.name+'. You have '+money(WALLET.cash)+'. The guard checks your ticket as you board; it\'s good on any train there.';
  const rows=$('tkRows'),now=trClock();rows.innerHTML='';
  S.E.st.filter(B=>B!==S).forEach((B,i)=>{const d=Math.sign(B.s-S.s),nx=ntrDepartures(S,now,8).find(e=>e.d===d),fare=ntrFare(S,B),b=document.createElement('button');b.className='tkrow';
    b.innerHTML='<span class="tkn">'+(i<9?i+1:'')+'</span><span><b>'+B.name+'</b><small>'+(nx?'Next train '+clockStr(nx.t)+' · platform '+nx.plat:'No trains')+'</small></span><span class="tkt">'+money(fare)+'</span>';
    b.addEventListener('click',()=>{if(!shopBuy(['train ticket',fare,'Ticket to '+B.name+(nx?', platform '+nx.plat+':':':')]))return;showTickets(null);player.railTicket={to:B.name,name:B.name,nw:true};});rows.appendChild(b);});}
// does train t (standing at a station) call at station `name` later on this trip?
function ntrGoesTo(t,name){if(!t.stop)return false;const G=t.G;let after=t.stop===G.from;
  for(const st of G.stops){if(after&&st.S.name===name)return true;if(st.S===t.stop)after=true;}return after&&G.to.name===name;}
// a train standing at your platform with you beside one of its middle cars: {t, pi}
function ntrBoardable(){const p=player;if(!NTR.ready||NTR.ride||p.car||p.inside||p.train||p.bus||p.ship||p.plane||p.wheel||p.fly||p.taxi||p.cart||p.boat||p.heli)return null;
  for(const t of NTR.trains){if(!t.stop)continue;
    for(let pi=1;pi<TR_CARS-1;pi++){const g=t.cars[pi];if(!g.visible)continue;const dx=p.x-g.position.x,dz=p.z-g.position.z,fx=-Math.sin(g.rotation.y),fz=-Math.cos(g.rotation.y);
      if(Math.abs(dx*fx+dz*fz)<TR_CAR/2&&Math.abs(dx*fz-dz*fx)<3.6&&Math.abs(p.y-g.position.y-0.8)<0.9)return {t,pi};}}
  return null;}
function ntrBoardHint(b,key){const k=player.railTicket,to=b.t.G.to.name;
  if(k&&k.nw)return ntrGoesTo(b.t,k.to)?key+' to board the train to '+to:'This train goes to '+to+', not '+k.name;
  return 'The train to '+to+': you need a ticket, from the windows or the machines in the station building';}
// getting on: the car gets its inside (the old world's carriage: bays of seats round tables), you sit in the seat nearest
// where you got on, on the platform's side, a few passengers round you
function ntrBoard(b){const {t,pi}=b,k=player.railTicket;
  if(!k||!k.nw||!ntrGoesTo(t,k.to)){toast(ntrBoardHint(b,''));return;}
  fadeSwap(()=>{const IN=NTR.IN||(NTR.IN=trainInsideGeo(TR_LV.reg)),g=t.cars[pi],{body,lt}=g.userData,r=rng((Date.now()&0xffff)+17);
    body.geometry=IN[0];lt.geometry=IN[1];body.receiveShadow=false;const glass=new THREE.Mesh(IN[2],glassMat);glass.renderOrder=3;g.add(glass);
    g.updateWorldMatrix(true,false);_ntrV.set(player.x,0,player.z);g.worldToLocal(_ntrV);const sx=_ntrV.x<0?-0.9:0.9;
    let sz=TR_ROWS[0];for(const z of TR_ROWS)if(Math.abs(z-_ntrV.z)<Math.abs(sz-_ntrV.z))sz=z;
    const people=[];for(const z of TR_ROWS)for(const s of [-1,1])if(!(s*0.9===sx&&Math.abs(z-sz)<1.3)&&r()<0.3){const pg=seatedPerson(s*0.9,z,r);if(TR_ROWS.indexOf(z)%2===0)pg.rotation.y=Math.PI;g.add(pg);people.push(pg);}
    NTR.ride={nw:true,t,g,pi,seat:[sx,sz],glass,people,view:'in',told:null};player.train=NTR.ride;
    const h=g.rotation.y,wx=Math.cos(h)*Math.sign(sx),wz=-Math.sin(h)*Math.sign(sx);player.man.g.visible=false;cam.yaw=Math.atan2(-wx,-wz);cam.pitch=0.05;carThud(0.06);
    toast('All aboard for '+t.G.to.name+'! V: view from outside · E at a station: get off');});}
// getting off at a station: onto the platform on your side of the car if it's there, else the other
function ntrLeave(){fadeSwap(()=>{const R=NTR.ride,{g,glass,people,seat,t}=R,{body,lt}=g.userData,GE=trGeo('reg'),p=player;
  body.geometry=GE.mid[0];lt.geometry=GE.mid[1];body.receiveShadow=true;g.remove(glass);for(const pg of people){g.remove(pg);pg.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
  const h=g.rotation.y,rx=Math.cos(h),rz=-Math.sin(h),s0=Math.sign(seat[0])||1;let out=null;g.updateWorldMatrix(true,false);
  for(const s of [s0,-s0]){_ntrV.set(0,0,seat[1]);g.localToWorld(_ntrV);const x=_ntrV.x+rx*s*3.1,z=_ntrV.z+rz*s*3.1,y=groundY(x,z,_ntrV.y+1.5);if(y>_ntrV.y+0.4){out=[x,z,y,s];break;}}
  if(!out){_ntrV.set(0,0,seat[1]);g.localToWorld(_ntrV);out=[_ntrV.x+rx*s0*3.1,_ntrV.z+rz*s0*3.1,_ntrV.y+0.8,s0];}
  p.x=out[0];p.z=out[1];p.y=out[2];p.vy=0;p.h=Math.atan2(-out[3]*rx,-out[3]*rz);p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.25;
  const here=t.stop.name;if(p.railTicket&&p.railTicket.nw&&p.railTicket.to===here){p.railTicket=null;toast('Ticket used: welcome to '+here+'!');}
  NTR.ride=null;p.train=null;carThud(0.06);});}
function ntrExit(){const t=NTR.ride.t;if(t.stop)ntrLeave();else toast('Wait until the train stops at '+t.next.name+' (arrives '+clockStr(t.arr)+')');}
// each frame while riding: you move with your seat; at the station your ticket is for, a reminder to get off
function ntrRideStep(){const R=NTR.ride,{g,seat,t}=R;g.updateWorldMatrix(true,false);_ntrV.set(seat[0],1.6,seat[1]);g.localToWorld(_ntrV);
  player.x=_ntrV.x;player.z=_ntrV.z;player.y=_ntrV.y;player.man.g.position.copy(_ntrV);
  const k=player.railTicket;if(t.stop&&k&&k.nw&&t.stop.name===k.to&&R.told!==t.dep){R.told=t.dep;toast(k.to+': press E to get off');}}
// the camera: at your eyes in the seat, looking where the mouse points; or (V) outside, circling the train
function ntrRideCamera(dt){const {t,g,seat}=NTR.ride;
  if(NTR.ride.view==='in'){g.updateWorldMatrix(true,false);_ntrV.set(seat[0]*0.95,2.4,seat[1]);g.localToWorld(_ntrV);camera.position.copy(_ntrV);
    const p=clamp(cam.pitch,-1.1,1.1);_ntrT.set(_ntrV.x-Math.sin(cam.yaw)*Math.cos(p),_ntrV.y-Math.sin(p),_ntrV.z-Math.cos(cam.yaw)*Math.cos(p));camera.lookAt(_ntrT);}
  else{const a=t.cars[2].position,b=t.cars[3].position,p=Math.max(0.05,cam.pitch),d=42;_ntrT.set((a.x+b.x)/2,(a.y+b.y)/2+2.5,(a.z+b.z)/2);
    _ntrV.set(_ntrT.x+Math.sin(cam.yaw)*Math.cos(p)*d,_ntrT.y+Math.sin(p)*d,_ntrT.z+Math.cos(cam.yaw)*Math.cos(p)*d);camera.position.lerp(_ntrV,1-Math.exp(-dt*8));camera.lookAt(_ntrT);}
  if(Math.abs(camera.fov-62)>0.05){camera.fov=lerp(camera.fov,62,0.1);camera.updateProjectionMatrix();}}
const ntrMode=()=>{const t=NTR.ride.t;return 'Train · '+(t.stop?'at '+t.stop.name+' · departs '+clockStr(t.dep):'to '+t.next.name+' · arrives '+clockStr(t.arr));};
// the car's ceiling lights at night (night-light slots)
function ntrRideLights(U,n,on){const R=NTR.ride;if(!R||R.view!=='in'||on<=0)return n;R.g.updateWorldMatrix(true,false);
  for(const z of [-5,5]){_ntrV.set(0,3.6,z);R.g.localToWorld(_ntrV);U.nlP.value[n].set(_ntrV.x,_ntrV.y,_ntrV.z,5);U.nlD.value[n].set(0,-1,0,0);U.nlC.value[n].set(0.5,0.46,0.38).multiplyScalar(on);n++;}
  return n;}
const _ntrV=new THREE.Vector3(),_ntrT=new THREE.Vector3();

/* ---- each frame ---- */
function updateNwTrains(){if(!NTR.ready){if(!NRL.ready||!NRL.lines.length)return;ntrSetup();}
  const now=trClock(),cx=camera.position.x,cz=camera.position.z;
  for(const t of NTR.trains){ntrState(t,now);const G=t.G;ntrAt(G,trFront(G,t.tau)-TR_LEN/2,_ntrA);ntrPlace(t,(NTR.ride&&NTR.ride.t===t)||Math.hypot(_ntrA[0]-cx,_ntrA[2]-cz)<NTR_SEE);}  // (the train you're on always: after a jump in time the camera is still where your seat was)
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
  ntrCheck,ntrSweep,_ntrA,_ntrB,_ntrXo,_ntrAx,_ntrXl,_ntrBt,_ntrNb,NTR_FARE0,NTR_FARE,ntrFare,ntrTixAt,ntrShowTickets,
  ntrGoesTo,ntrBoardable,ntrBoardHint,ntrBoard,ntrLeave,ntrExit,ntrRideStep,ntrRideCamera,ntrMode,ntrRideLights,_ntrV,
  _ntrT};

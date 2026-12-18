/* ---------- intercity trains on the main lines (docs/railway-plan.md, step 4) ---------- */
import * as THREE from 'three';
import {CH,ROADW,clamp,lerp,rng} from './util.js';
import {cityAt,roadKey} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {groundY} from './world.js';
import {clockStr,sailNow} from './cruise.js';
import {ML,ML_BUILT,ML_ST,mlLinkBuilt} from './mainline.js';
import {GPT_APZ,GPT_BED,GPT_HALL,GPT_ISL,GPT_MAP,GPT_PS,GPT_TR,GPT_X,GPT_Y,gptAt,gptTrackX} from './terminus.js';
import {ML_G,ML_HALL,ML_P1,ML_P2,ML_PH,ML_PL,ML_RT,ML_RX,ML_XING,mlPOff} from './mltrack.js';
import {cam,carThud,fadeSwap,glassMat,mtExit,mtMode,mtRideCamera,mtRideLights,mtRideStep,ntrExit,ntrMode,ntrRideCamera,
  ntrRideLights,ntrRideStep,player,railShell,seatedPerson,toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// Each service (TR_LINES) runs from a platform at Grand Pocket Terminus to the end of what's built of its line and
// back (or round a loop), stopping at every station, a train every `head` s. Where a train is comes only from the clock (trClock: the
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
const TR_DWELL=40,TR_STOP=30,TR_ACC=0.7,TR_BRK=0.8,TR_V=22,TR_FAST=40,TR_SLOW=8,TR_XV=9,TR_DT=0.5,TR_WARN=16;
// The services: the stations they run through (path), a train every `head` s. The city to city services run every
// 8 minutes (Kingsford, and Linden and Brightwater by either route in turn), the rest every 16. `circ`: round a loop one
// way only, like a circle line, the spare time standing longer at `hold` (a quiet station) instead of where it starts. From the
// terminus: its platforms (0..7: platforms 1..8) they leave from (pa) and, round a loop that comes back to it by another
// line, come in to (pb). A path ending at a dead end runs out and back; one ending where it started is a loop, run both
// ways round in turn (the second leg is always the first backwards; `alt`: the two ways leave the terminus half a
// `head` apart, so its trains go each way in turn). Services needn't start at the terminus: they turn back at a city
// station (Linden, Kingsford, Brightwater: a crossover just outside on the line they leave by), and you change trains
// there. `to` is where it's for (the tickets, the boards). `outer`: big stations where it calls at the outer platforms.
// `express`: calls only at the stations in `calls`, passing the rest on their through tracks. `inner`: big stations where
// it uses the inner platforms even to turn back (the outer ones are busy with the cross-country trains).
const TR_LINES=[
  // (the loops first: trStagger fits the services in this order, and they're the hardest to fit)
  {to:'puf',path:['lin','lne','mil','tho','snd','puf','rav','gul','lnw','lin'],circ:true,hold:'puf',head:960},
  {to:'eas',path:['bri','ke','kin','kne','hol','nwk','eas','bap','bri'],circ:true,hold:'eas',head:960,outer:['kin']},
  {to:'lin',path:['gpt','pn','ash','cob','lin','wha','sal','oak','pw','gpt'],pa:4,pb:0,head:960,alt:true},
  {to:'bri',path:['gpt','pe','elm','dun','bri','sea','elm','pe','gpt'],pa:7,pb:6,head:960,alt:true},
  {to:'nca',path:['gpt','pn','ash','fer','kin','har','nca'],pa:3,head:480},
  {to:'gan',path:['lin','lne','mil','kw','kin','har','gan'],head:480,outer:['kin']},
  // expresses between the cities: stopping only at the ends (`calls`), through every other station on its through
  // tracks, faster through the towns and cities on the way (TR_EXP), in their own colours (fitted early: they catch up
  // with the stopping trains, so they may only pass them while they stand at a station)
  {to:'kin',path:['gpt','pn','ash','fer','kin'],pa:4,head:960,express:true,calls:['gpt','kin'],inner:['kin']},
  {to:'lin',path:['gpt','pw','oak','sal','wha','lin'],pa:1,head:960,express:true,calls:['gpt','lin'],inner:['lin']},
  {to:'bri',path:['gpt','pe','elm','dun','bri'],pa:7,head:960,express:true,calls:['gpt','bri'],inner:['bri']},
  {to:'kin',path:['lin','lne','mil','kw','kin'],head:960,express:true,calls:['lin','kin'],inner:['lin','kin']},
  {to:'wcl',path:['gpt','pw','oak','san','wcl'],pa:2,head:960},
  {to:'ept',path:['gpt','pe','bsea','ept'],pa:5,head:960},
  // cross-country (through Kingsford: Linden - Gannet Head, placed above, and Brightwater - Rookhaven)
  {to:'roo',path:['bri','ke','kin','kne','hol','nwk','roo'],head:960,outer:['kin']}];
// where services turn back other than at the terminus or a dead end: 'station>next station' (js/mltrack.js lays a
// crossover there)
const TR_TURNS=new Set(TR_LINES.filter(sv=>!sv.circ).flatMap(sv=>{const p=sv.path,n=p.length;return [p[0]+'>'+p[1],p[n-1]+'>'+p[n-2]];}));
const TRAINS=[];

/* ---- the model: one car, facing -z round its middle, its floor level with the rails' top ---- */
function trainCarGeo(kind,lv=TR_LV.reg){  // kind: 'front' or 'rear' cab (lights white or red), or 'mid'; lv: its colours
  const B=new GB(),L=new GB(),W=1.47,hl=TR_CAR/2,CREAM=lv.hi,RED=lv.lo,ROOF=0xb7b2a8,DARK=0x24262b,cab=kind!=='mid';
  for(const z of [-hl+3,hl-3]){B.box(0,0.05,z,2.3,0.7,2.6,DARK);for(const s of [-1,1])B.box(s*1.0,0.05,z,0.25,0.75,2.9,0x3a3d44);}  // bogies
  B.box(0,0.75,0,2.7,0.35,TR_CAR-0.8,0x33302d);  // underframe
  // the body: rounded under the sides and over the roof, red below, cream above, a grey roof; a cab's nose slopes down
  // and narrows to a rounded front, its windscreen wrapping round the sides
  const prof=[[1.28,1.1],[1.4,1.16],[1.46,1.28],[1.47,1.45],[1.47,2.1],[1.47,2.8],[1.47,3.35],[1.45,3.55],[1.39,3.72],[1.28,3.88],[1.1,4.0],[0.82,4.09],[0.42,4.14],[0,4.16]];
  const pt=railShell(B,prof,cab?-hl+0.25:-hl+0.15,hl-0.15,(x,y,t)=>t<0.72&&y>2.25&&y<3.72?[L,0x9fb4c4]:t<0.45&&y<2.25?lv.nose:y<2.1?RED:y<3.72?CREAM:ROOF,
    {nose:cab?{len:3.8,sy:0.36,p:2.2}:null,end:()=>CREAM});
  for(const s of [-1,1]){
    for(let z=-hl+3.2;z<hl-2.4;z+=2.3)if(Math.abs(Math.abs(z)-hl+1.6)>1.6&&!(cab&&z<-hl+4.2))L.box(s*(W+0.01),2.3,z,0.03,1.0,1.7,0xa9b8c4);  // windows
    for(const d of [-hl+1.6,hl-1.6])if(!(cab&&d<0))B.box(s*(W+0.015),1.3,d,0.03,2.15,1.2,0xd8d2c6);}  // doors near each end
  if(cab){B.box(0,0.5,-hl+1.0,2.3,0.6,1.4,DARK);  // (a skirt under the nose)
    for(const s of [-1,1]){const [x,y,z]=pt(s*1.2,1.75,0.12);L.box(x-s*0.05,y-0.1,z-0.05,0.34,0.2,0.3,kind==='front'?0xffffff:0xff2a2a);}}  // the lights
  else for(const e of [-1,1])B.box(0,1.2,e*(hl-0.1),1.5,2.5,0.35,DARK);  // gangways between cars
  if(cab)B.box(0,1.2,hl-0.1,1.5,2.5,0.35,DARK);
  return [B.build(),L.build()];}
// the colours: regular trains red and cream, expresses deep blue and silver with a yellow nose
const TR_LV={reg:{lo:0x7a2f3b,hi:0xece6da,nose:0x7a2f3b},exp:{lo:0x1f3f7a,hi:0xdfe4ea,nose:0xf2c230}};
let TR_GEO={};
const trGeo=lv=>TR_GEO[lv]||(TR_GEO[lv]={front:trainCarGeo('front',TR_LV[lv]),mid:trainCarGeo('mid',TR_LV[lv]),rear:trainCarGeo('rear',TR_LV[lv])});
function makeTrainModel(lv='reg'){const GE=trGeo(lv),cars=[];for(let i=0;i<TR_CARS;i++){const [bg,lg]=GE[i===0?'front':i===TR_CARS-1?'rear':'mid'],g=new THREE.Group();
    const body=new THREE.Mesh(bg,propMat);body.castShadow=true;body.receiveShadow=true;g.add(body,new THREE.Mesh(lg,glowMat));g.visible=false;scene.add(g);cars.push(g);}
  return cars;}

/* ---- the legs: lines of points with a speed limit each ---- */
// a leg: P (points [x, z]), A (distance along), V (speed limit), then its motion S (the front's distance every TR_DT s)
function trLeg(parts,extra={}){const P=[],V=[],stops=[];  // (extra: seconds more standing at a stop, by station)
  for(const [pts,v,stop] of parts){for(const p of pts){const q=P[P.length-1];if(q&&Math.hypot(p[0]-q[0],p[1]-q[1])<0.3)continue;P.push(p);
      V.push(typeof v==='function'?v(p):v);}
    if(stop)stops.push({id:stop,i:P.length-1});}
  const A=[0];for(let i=1;i<P.length;i++)A.push(A[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
  // on a curve, no faster than a comfortable sideways pull allows (its radius over ~10 m either side)
  for(let i=0,a=0,b=0;i<P.length;i++){while(A[i]-A[a]>10)a++;while(b<P.length-1&&A[b]-A[i]<10)b++;if(a===i||b===i)continue;
    const [ax,az]=P[a],[bx,bz]=P[i],[cx,cz]=P[b],cr=Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax));if(cr<1e-3)continue;
    const R=Math.hypot(bx-ax,bz-az)*Math.hypot(cx-bx,cz-bz)*Math.hypot(cx-ax,cz-az)/(2*cr);V[i]=Math.min(V[i],Math.sqrt(2.5*R));}
  const G={P,A,V,len:A[A.length-1],stops:stops.map(o=>({id:o.id,s:A[o.i],w:TR_STOP+(extra[o.id]||0)}))};trSim(G);trLegXings(G);return G;}
// the speed limit at a point: slow in the terminus, a city's pace in a town or city, fast out in the country
const trLimit=p=>{const cx=Math.floor(p[0]/CH),cz=Math.floor(p[1]/CH);return gptAt(cx,cz)?TR_SLOW:cityAt(cx,cz)?TR_V:TR_FAST;};
// an express: the same, but faster through the towns and cities it doesn't stop in
const TR_EXP=32,trLimitX=p=>{const cx=Math.floor(p[0]/CH),cz=Math.floor(p[1]/CH);return gptAt(cx,cz)?TR_SLOW:cityAt(cx,cz)?TR_EXP:TR_FAST;};
// the motion: from standing (its rear at the leg's start) to standing with its front at the end, standing TR_STOP s
// at each stop on the way (each stop's arrival and departure, ta and td, in seconds from the start)
function trSim(G){let s=TR_LEN,v=0,k=0;const S=[s];
  for(let n=0;n<20000&&s<G.len-0.01;n++){const st=G.stops[k],to=st?st.s:G.len;let i=trIdx(G,s),vt=Math.min(G.V[i],Math.sqrt(2*TR_BRK*Math.max(0,to-s)));
    for(let j=i;j<G.P.length&&G.A[j]<s+700;j++)vt=Math.min(vt,Math.sqrt(G.V[j]*G.V[j]+2*TR_BRK*Math.max(0,G.A[j]-s)));
    for(let j=i;j>0&&G.A[j]>s-TR_LEN;j--)vt=Math.min(vt,G.V[j]);  // (the whole train keeps to a limit until its rear is past)
    v=v<vt?Math.min(vt,v+TR_ACC*TR_DT):Math.max(vt,v-TR_BRK*1.6*TR_DT);v=Math.max(v,0.4);s=Math.min(to,s+v*TR_DT);S.push(s);
    if(st&&s>=to-0.01){st.ta=(S.length-1)*TR_DT;for(let w=0;w<st.w/TR_DT;w++)S.push(s);st.td=(S.length-1)*TR_DT;v=0;k++;}}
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
// A leg: through the stations `ids` (consecutive ones joined by a built stretch), from terminus platform p0 if it
// starts at the terminus (else standing at the platform it came in on, at a dead end) to platform p1 if it ends there.
// Trains keep right: through each station on the platform on their right. Leaving a dead end, or a terminus platform
// on the inbound track, they run on the left as far as the crossover just outside (L.xo); coming in to a terminus
// platform on the outbound track, they cross over just outside it (L.xo2).
function trLegPath(ids,p0,p1,opt={}){const LIM=opt.lim||trLimit,CALL=opt.calls?new Set(opt.calls):null,st=ids.map(id=>ML_ST[id]),n=st.length-1,stopU=ue=>-ue*(ML_PL-3),parts=[];
  const fr=S=>ML.frames.find(f=>f.S===S),sg=e=>e==='s'||e==='e'?1:-1,inTrack=pi=>GPT_MAP[pi]%2===0;
  // along a station's platform track on `side` from u0 to u1: at a big station the inner one for a train calling on
  // its way, the outer one (end) where it starts, ends or turns back, or where the service says (opt.outer; opt.inner:
  // the inner one even there)
  const OUT=new Set(opt.outer||[]),IN=new Set(opt.inner||[]);
  const plat=(F,side,u0,u1,end)=>{end=!IN.has(F.S.id)&&(end||OUT.has(F.S.id));const S=F.S,P=F.L.po,po=P[end?P.length-1:0],o=[],m=Math.ceil(Math.abs(u1-u0)/2);
    for(let i=0;i<=m;i++){const u=u0+(u1-u0)*i/m;o.push(F.W(u,side*mlPOff(S,po,u)));}return o;};
  const gpt=(pi,z0,z1)=>{const o=[],m=Math.ceil(Math.abs(z1-z0)/2);for(let i=0;i<=m;i++){const z=z0+(z1-z0)*i/m;o.push([gptTrackX(pi,z),z]);}return o;};
  const R=a=>a.slice().reverse();
  if(st[0].id==='gpt')parts.push([gpt(p0,GPT_PS-3,GPT_APZ),LIM]);
  else if(opt.cont){const L=ML.links.find(M=>mlLinkBuilt(M)&&(M.a===st[0]&&M.b===st[1]||M.b===st[0]&&M.a===st[1])),ue=sg(L.a===st[0]?L.ea:L.eb),F=fr(st[0]);
    parts.push([plat(F,ue,ue*(ML_PL-3-TR_LEN),ue*F.H,true),LIM]);}  // (round a loop again: on from the platform it came in on, the way it was going)
  else{const L=ML.links.find(M=>mlLinkBuilt(M)&&(M.a===st[0]&&M.b===st[1]||M.b===st[0]&&M.a===st[1])),e=L.a===st[0]?L.ea:L.eb,F=fr(st[0]),ue=sg(e);
    parts.push([plat(F,-ue,stopU(ue),ue*F.H,true),LIM]);}  // (the platform it came in on, from where its front stood: on the left now)
  for(let k=0;k<n;k++){const X=st[k],Y=st[k+1],L=ML.links.find(M=>mlLinkBuilt(M)&&(M.a===X&&M.b===Y||M.b===X&&M.a===Y));
    if(!L){console.warn('trains: no line between '+X.name+' and '+Y.name);return null;}
    const fw=L.a===X,t0=L.tr[0],t1=L.tr[1],right=fw?t1:R(t0);
    if(k===0&&!opt.cont&&(X.id!=='gpt'||inTrack(p0))){  // (start on the left, cross over)
      if(fw){const [a0,a1,ax]=L.xo.a;parts.push([t0.slice(0,a0+1),LIM],[ax,TR_XV],[t1.slice(a1),LIM]);}
      else{const [b0,b1,bx]=L.xo.b;parts.push([R(t1.slice(b1)),LIM],[R(bx),TR_XV],[R(t0.slice(0,b0+1)),LIM]);}}
    else if(k===n-1&&Y.id==='gpt'&&!inTrack(p1)){const [a0,a1]=L.xo.a;parts.push([R(t0.slice(a1)),LIM],[R(L.xo2),TR_XV],[R(t1.slice(0,a0+1)),LIM]);}
    else parts.push([right,LIM]);
    if(Y.id==='gpt'){parts.push([gpt(p1,GPT_APZ,GPT_PS-3),LIM]);continue;}
    const F=fr(Y),ue=sg(fw?L.eb:L.ea);
    // (an express passing a station: straight through on its through track on that side)
    if(k<n-1&&CALL&&!CALL.has(Y.id)){const o=[],m=Math.ceil(F.H);for(let i=0;i<=m;i++){const u=ue*F.H-2*ue*F.H*i/m;o.push(F.W(u,-ue*ML_G));}parts.push([o,LIM]);continue;}
    parts.push([plat(F,-ue,ue*F.H,stopU(ue),k===n-1),LIM,k<n-1?Y.id:null]);
    if(k<n-1)parts.push([plat(F,-ue,stopU(ue),-ue*F.H),LIM]);}
  const G=trLeg(parts,opt.extra);G.ids=ids;
  // where it calls (the ends and its stops) and when it gets to each
  G.calls=[ids[0],...G.stops.map(st=>st.id),ids[ids.length-1]];G.ct=[0,...G.stops.map(st=>st.ta),G.dur];return G;}
// Each service's two legs and timetable: a train every `head` s. Each leg's start is placed within that (trStagger:
// out at sv.off, back at sv.offB) so that no two trains ever meet where services share track; the wait between the
// legs (at the far end, or between a loop's legs) makes up the difference, and so does the wait at the terminus
// platform before the next trip, always less than `head` so the next train finds the platform free.
const TR_TURN=70,TR_PAD=60,TR_HIST=600;  // (the shortest wait at either end; nothing where another train was in the last TR_PAD s, up to TR_HIST m behind it)
// the services' timings (sv.off, sv.offB) as trStagger last found them, by route, frequency and trip times: used as they
// are while those still match; otherwise found again at boot (a few seconds) and printed in the console to put here
const TR_TIMES={
  "lin-lne-mil-tho-snd-puf-rav-gul-lnw-lin@960:1850/1850":[0,0],
  "bri-ke-kin-kne-hol-nwk-eas-bap-bri@960:1850/1850":[0,0],
  "gpt-pn-ash-cob-lin-wha-sal-oak-pw-gpt@960:1462/1465":[264,648],
  "gpt-pe-elm-dun-bri-sea-elm-pe-gpt@960:1425/1431":[0,360],
  "gpt-pn-ash-fer-kin-har-nca@480:922/931":[474,132],
  "lin-lne-mil-kw-kin-har-gan@480:957/960":[78,210],
  "gpt-pn-ash-fer-kin@960:294/312":[912,462],
  "gpt-pw-oak-sal-wha-lin@960:474/492":[180,336],
  "gpt-pe-elm-dun-bri@960:447/465":[552,588],
  "lin-lne-mil-kw-kin@960:346/342":[378,870],
  "gpt-pw-oak-san-wcl@960:619/638":[0,0],
  "gpt-pe-bsea-ept@960:471/486":[90,72],
  "bri-ke-kin-kne-hol-nwk-roo@960:958/959":[366,150]};
function setupTrains(){
  for(const sv of TR_LINES){if(!sv.path.every(id=>ML_BUILT.has(id)))continue;const loop=sv.path[sv.path.length-1]===sv.path[0];
    if(!sv.head)sv.head=960;
    if(sv.circ){const A0=trLegPath(sv.path,null,null,{cont:true,outer:sv.outer});if(!A0)continue;  // (round one way only: a lap every M heads, the spare time standing at `hold`)
      const M=Math.ceil((A0.dur+TR_TURN)/sv.head),A=trLegPath(sv.path,null,null,{cont:true,outer:sv.outer,extra:{[sv.hold]:M*sv.head-TR_TURN-A0.dur}});
      sv.legs=[A,A];sv.dwell=M*sv.head-A.dur;sv.P=sv.cyc=M*sv.head;sv.N=M;sv.on=true;continue;}
    const o={outer:sv.outer,inner:sv.inner,calls:sv.calls,lim:sv.express?trLimitX:null},A=trLegPath(sv.path,sv.pa,loop?sv.pb:null,o),B=trLegPath(sv.path.slice().reverse(),loop?sv.pb:null,sv.pa,o);if(!A||!B)continue;sv.legs=[A,B];sv.on=true;}
  // the timings found last time (TR_TIMES: kept here, as finding them takes a few seconds), if they still fit
  const sig=sv=>sv.path.join('-')+'@'+sv.head+':'+sv.legs.map(G=>Math.round(G.dur)).join('/');
  if(TR_LINES.every(sv=>!sv.on||TR_TIMES[sig(sv)]))for(const sv of TR_LINES){if(sv.on)[sv.off,sv.offB]=TR_TIMES[sig(sv)];}
  else{trStagger();console.info('trains: new timings; to keep them, set TR_TIMES (js/trains.js) to '+JSON.stringify(Object.fromEntries(TR_LINES.filter(sv=>sv.on).map(sv=>[sig(sv),[sv.off,sv.offB]]))));}
  for(const sv of TR_LINES){if(!sv.on)continue;const h=sv.head,[A,B]=sv.legs,md=x=>((x%h)+h)%h;
    if(!sv.circ){sv.dwell=md(sv.offB-sv.off-A.dur);sv.cyc=A.dur+sv.dwell+B.dur;sv.P=sv.cyc+md(sv.off-sv.offB-B.dur);sv.N=Math.round(sv.P/h);}
    for(let i=0;i<sv.N;i++)TRAINS.push({sv,off:sv.off+i*h,cars:null,G:null,s:0,tau:0,stop:null,vis:false});}
  setupTrainBoards();setupPlatformBoards();}
// a service's trains at time t (its offset taken off): for each, its leg and time into it
function trSvAt(sv,t,out){out.length=0;const o=sv.legs[0],b=sv.legs[1];
  for(let i=0;i<sv.N;i++){const c=((t-i*sv.head)%sv.P+sv.P)%sv.P;
    if(c<o.dur)out.push(o,c);else if(c<o.dur+sv.dwell)out.push(o,o.dur);else if(c<sv.cyc)out.push(b,c-o.dur-sv.dwell);else out.push(b,b.dur);}
  return out;}
// Staggering: each service in turn (in TR_LINES order) picks when its legs start within `head` (out: sv.off, back:
// sv.offB, in 6 s steps) so its trains come nearest no other train, its own included. The whole repeat of the
// timetables is checked every 3 s on a grid of 2 m cells, each holding the times a train's body is there and the times
// one was there in the last TR_PAD s (a train mustn't touch another: ten points; nor come where one was a minute ago:
// one). Every start is scored for each leg on its own against the services already placed; the two legs against each
// other (which only depends on how far apart they start); and the train standing between legs. Then the best pair
// with both waits at least TR_TURN (`alt`: starting about half a head apart, within 2 minutes; a circle has one leg).
function trStagger(){const SV=TR_LINES.filter(sv=>sv.on),win=SV.reduce((a,sv)=>{let x=a,y=sv.head;while(y){[x,y]=[y,x%y];}return a*sv.head/x;},1),DT=3,n=win/DT,NW=Math.ceil(n/32),q=[0,0];
  const ck=(x,z)=>(Math.floor(x/2)+50000)*100000+Math.floor(z/2)+50000;
  // the cells a train covers at tau into leg G (every st m): its body, and behind it where it's been in the last TR_PAD s
  const cells=(G,tau,st,bo,hi)=>{const s=trFront(G,tau);for(let d=0;d<=TR_LEN;d+=st){trAt(G,s-d,q);bo.push(ck(q[0],q[1]));}
    const s0=Math.max(trFront(G,Math.max(0,tau-TR_PAD)),s-TR_HIST)-TR_LEN;for(let d=s-TR_LEN-st;d>=s0&&d>=0;d-=st){trAt(G,d,q);hi.push(ck(q[0],q[1]));}};
  const setb=(M,c,k)=>{let b=M.get(c);if(!b)M.set(c,b=new Uint32Array(NW));b[k>>5]|=1<<(k&31);};
  const has=(M,c,k)=>{const b=M.get(c);return b?(b[k>>5]>>>(k&31))&1:0;};
  const md=(x,h)=>((x%h)+h)%h;
  // a leg's trains at each time within the head: the cells (every 4 m) to look up
  const phases=(G,h)=>{const P=[];for(let t=0;t<h;t+=DT){const b=[],hh=[];for(let tau=t;tau<G.dur;tau+=h)cells(G,tau,4,b,hh);P.push({b,h:hh});}return P;};
  const score=(P,h,o,BO,HI)=>{let sc=0;const m=h/DT,oo=o/DT;for(let k=0;k<n;k++){const L=P[md(k-oo,m)];for(const c of L.b)sc+=10*has(BO,c,k)+has(HI,c,k);for(const c of L.h)sc+=has(BO,c,k);}return sc;};
  // put a leg's trains (starting at o, every h) on the grid
  const mark=(G,h,o,BO,HI)=>{for(let k=0;k<n;k++)for(let tau=md(k*DT-o,h);tau<G.dur;tau+=h){const b=[],hh=[];cells(G,tau,1,b,hh);for(const c of b)setb(BO,c,k);for(const c of hh)setb(HI,c,k);}};
  // a train standing at a leg's end, from t0 for len s (every h): on the grid; and how often it meets others there
  const endCells=(G,st)=>{const b=[];for(let d=0;d<=TR_LEN;d+=st){trAt(G,G.len-d,q);b.push(ck(q[0],q[1]));}return b;};
  const markStand=(G,h,t0,len,BO,HI)=>{const b=endCells(G,1);for(let r=0;r<win;r+=h)for(let t=t0;t<t0+len+TR_PAD;t+=DT){const k=Math.floor(md(t+r,win)/DT);for(const c of b)setb(t<t0+len?BO:HI,c,k);}};
  const cum=(b,w,BO,HI)=>{const c=[0];for(let k=0;k<n;k++){let x=0;for(const e of b)x+=w*has(BO,e,k)+(w>1?has(HI,e,k):0);c.push(c[k]+x);}return c;};
  const span=(c,h,t0,len)=>{let sum=0;for(let r=0;r<win;r+=h){const k0=Math.floor(md(t0+r,win)/DT),k1=k0+Math.ceil(len/DT);sum+=k1<=n?c[k1]-c[k0]:c[n]-c[k0]+c[k1-n];}return sum;};
  const BO=new Map(),HI=new Map();
  for(const sv of SV){const h=sv.head,[A,B]=sv.legs,O=[];for(let o=0;o<h;o+=DT*2)O.push(o);
    const PA=phases(A,h),sA=O.map(o=>score(PA,h,o,BO,HI)),eA=endCells(A,4),cA=cum(eA,10,BO,HI),dA=cum(eA,1,BO,HI);
    let best=null,bs=1e9;
    if(sv.circ){O.forEach((o,i)=>{const sc=sA[i]+span(cA,h,o+A.dur,sv.dwell)+span(dA,h,o+A.dur+sv.dwell,TR_PAD);if(sc<bs){bs=sc;best=[o,o];}});}
    else{const PB=phases(B,h),sB=O.map(o=>score(PB,h,o,BO,HI)),eB=endCells(B,4),cB=cum(eB,10,BO,HI),dB=cum(eB,1,BO,HI);
      // the two legs against each other: A starting at 0, B at d
      const oB=new Map(),oH=new Map();mark(A,h,0,oB,oH);const own=O.map(d=>score(PB,h,d,oB,oH));
      O.forEach((o,i)=>O.forEach((p,j)=>{const d=md(p-o,h),dw=md(p-o-A.dur,h),wt=md(o-p-B.dur,h);
        if(dw<TR_TURN||wt<TR_TURN||(sv.alt&&Math.abs(d-h/2)>120))return;
        const sc=sA[i]+sB[j]+own[d/(DT*2)]+span(cA,h,o+A.dur,dw)+span(dA,h,o+A.dur+dw,TR_PAD)+span(cB,h,p+B.dur,wt)+span(dB,h,p+B.dur+wt,TR_PAD);
        if(sc<bs||(sc===bs&&dw+wt<best[2])){bs=sc;best=[o,p,dw+wt];}}));}
    if(!best){console.warn('trains: no timing fits the '+sv.path.map(id=>ML_ST[id].name).join(' - ')+' service');best=[0,0];}
    sv.off=best[0];sv.offB=best[1];
    if(bs)console.warn('trains: the '+sv.path.map(id=>ML_ST[id].name).join(' - ')+' service still comes close to another '+bs+' times');
    mark(A,h,sv.off,BO,HI);
    if(sv.circ)markStand(A,h,sv.off+A.dur,sv.dwell,BO,HI);
    else{const dw=md(sv.offB-sv.off-A.dur,h),wt=md(sv.off-sv.offB-B.dur,h);mark(B,h,sv.offB,BO,HI);markStand(A,h,sv.off+A.dur,dw,BO,HI);markStand(B,h,sv.offB+B.dur,wt,BO,HI);}}}

/* ---- every frame: where each train is (from the clock), the crossings, drawing ---- */
const _ta=[0,0],_tb=[0,0];
function trainState(t,now,wall=now){const sv=t.sv,c=((now-t.off)%sv.P+sv.P)%sv.P,[o,b]=sv.legs;
  let G,tau,end=false;if(c<o.dur){G=o;tau=c;}else if(c<o.dur+sv.dwell){G=o;tau=o.dur;end=true;}else if(c<sv.cyc){G=b;tau=c-o.dur-sv.dwell;}else{G=b;tau=b.dur;end=true;}
  t.G=G;t.tau=tau;t.s=trFront(G,tau);t.stop=null;t.dep=null;
  if(end){t.stop=G.ids[G.ids.length-1];t.dep=wall+(G===o?o.dur+sv.dwell:sv.P)-c;}
  else for(const st of G.stops)if(tau>=st.ta&&tau<st.td){t.stop=st.id;t.dep=wall+st.td-tau;}
  // the stations still ahead (if it's standing at the end of a leg, the next leg's), where it's for, the next stop
  const nl=end?(G===o?b:o):G,ahead=end?nl.calls.slice(1):G.stops.filter(st=>st.ta>tau).map(st=>st.id).concat([G.ids[G.ids.length-1]]);t.AL=nl;
  t.ahead=ahead;t.dest=ahead.includes(sv.to)&&sv.to!==t.stop?sv.to:ahead[ahead.length-1];
  const nx=G.stops.find(st=>st.ta>tau);t.next=nx?nx.id:G.ids[G.ids.length-1];t.arr=wall+(nx?nx.ta:G.dur)-tau;
  t.moving=!t.stop&&tau<G.dur;}
// the rails' height where a car is (the terminus's bed is higher)
const trY=(x,z)=>gptAt(Math.floor(x/CH),Math.floor(z/CH))?ML_RX+(GPT_BED+0.37-ML_RX)*clamp((z-6)/4,0,1):ML_RT;
// the trains' clock: the game's seconds, counting on past midnight (a timetable needn't fit a day exactly)
let TRC=null,TRL=0;
function trClock(){const n=sailNow();if(TRC===null){TRC=TRL=n;}let d=n-TRL;if(d<-720)d+=1440;TRC+=d;TRL=n;return TRC;}
function updateTrains(F){
  if(!TRAINS.length)return;const now=trClock(),wall=sailNow(),cx=camera.position.x,cz=camera.position.z;
  updateTrainBoards(now,wall);updatePlatformBoards(now,wall);let nb=0;
  for(const t of TRAINS){trainState(t,now,wall);const G=t.G;
    trAt(G,t.s,_ta);trAt(G,t.s-TR_LEN,_tb);
    const vis=Math.min(Math.hypot(_ta[0]-cx,_ta[1]-cz),Math.hypot(_tb[0]-cx,_tb[1]-cz),Math.hypot((_ta[0]+_tb[0])/2-cx,(_ta[1]+_tb[1])/2-cz))<1000||(ride&&ride.t===t);  // (the one you're on always)
    if(vis&&!t.cars)t.cars=makeTrainModel(t.sv.express?'exp':'reg');
    // (going back the train doesn't turn round: its cars keep their places and the way they face, the last one leads)
    const back=G===t.sv.legs[1];
    if(t.cars)for(let i=0;i<TR_CARS;i++){const pi=back?TR_CARS-1-i:i,g=t.cars[pi];g.visible=vis;if(!vis)continue;
      const f=t.s-i*(TR_CAR+TR_GAP);trAt(G,f-3,_ta);trAt(G,f-TR_CAR+3,_tb);
      const dx=_ta[0]-_tb[0],dz=_ta[1]-_tb[1];g.position.set((_ta[0]+_tb[0])/2,(trY(..._ta)+trY(..._tb))/2,(_ta[1]+_tb[1])/2);
      g.rotation.y=Math.atan2(-dx,-dz)+(pi===TR_CARS-1?Math.PI:0)+(back?Math.PI:0);
      if(pi===0||pi===TR_CARS-1){const lg=trGeo(t.sv.express?'exp':'reg')[(pi===0)!==back?'front':'rear'][1];if(g.children[1].geometry!==lg)g.children[1].geometry=lg;}  // (white lights at the front, red at the back)
      if(Math.hypot(g.position.x-cx,g.position.z-cz)<400)nb=trRouteBoards(g,pi===0||pi===TR_CARS-1,trRow(trLabel(t)),nb);}
    t.vis=vis;}
  trRouteBoardsDone(nb);updateXings(now);trainPush();}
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
function trainInsideGeo(lv){  // lv: the train's colours (TR_LV), outside under and over the windows; an express has a blue carpet
  const B=new GB(),L=new GB(),Gl=new GB(),hl=TR_CAR/2,W=1.42,CREAM=lv.hi,RED=lv.lo,WALL=0xe9e3d6,DARK=0x24262b;
  for(const z of [-hl+3,hl-3])B.box(0,0.05,z,2.3,0.7,2.6,DARK);B.box(0,0.75,0,2.7,0.35,TR_CAR-0.8,0x33302d);
  B.box(0,1.05,0,2.86,0.1,TR_CAR-0.3,0x5a5f68);B.box(0,1.151,0,0.9,0.005,TR_CAR-0.6,lv===TR_LV.exp?0x2c3d63:0x6b3a3f);  // the floor, a carpet up the aisle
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
let TR_IN={},ride=null;  // TR_IN: the carriage with an inside, per livery
  // ride: {t, g (the carriage), pi (which one), seat [x, z], glass, people, view}
const _rv=new THREE.Vector3(),_rt=new THREE.Vector3();

// journeys by train: from every station the quickest way to `to` (seconds on the trains, plus TR_CHANGE for each train
// you take, so fewer changes win), riding any service's leg from where it calls to anywhere later it calls (G.calls,
// arriving G.ct seconds into the leg); worked out once per destination
const TR_CHANGE=150,TR_DIST={};
function trDist(to){if(TR_DIST[to])return TR_DIST[to];const D={[to]:0};
  const legs=[];for(const sv of TR_LINES)if(sv.on)for(const G of sv.legs)legs.push([G.calls,G.ct]);
  for(let go=true;go;){go=false;for(const [ids,c] of legs)for(let j=ids.length-1;j>0;j--){if(D[ids[j]]===undefined)continue;
    for(let i=0;i<j;i++){const d=c[j]-c[i]+TR_CHANGE+D[ids[j]];if(!(D[ids[i]]<=d)){D[ids[i]]=d;go=true;}}}}
  return TR_DIST[to]=D;}
// how this train helps you get to `to`: the station to get off at (`to`, or where to change), or null if it doesn't
// take you there about as well as the best way (the wrong way, the long way round a loop, many more changes; a
// stopping train where an express is quicker is fine)
function trRoute(t,to){const from=t.stop;if(!from||from===to)return null;const D=trDist(to);if(D[from]===undefined)return null;
  const AL=t.AL,k0=AL.calls.length-t.ahead.length-1;let best=null,bt=Infinity;
  t.ahead.forEach((id,j)=>{if(best===to)return;const cum=AL.ct[k0+1+j]-AL.ct[k0];
    // (on a tie, stay on)
    if(D[id]!==undefined&&cum+TR_CHANGE+D[id]<=bt+1){best=id;bt=cum+TR_CHANGE+D[id];}});
  return best&&bt<=D[from]*1.6+120?best:null;}
// a ticket's good on a train that takes you toward its station
const trTicketOk=t=>{const k=player.railTicket;return !!k&&!!trRoute(t,k.to);};
// a train standing at a platform you're on, with you beside one of its middle carriages
function boardableTrain(){const p=player;if(p.car||p.inside||p.deck||p.bus||p.ship||p.plane||p.wheel||ride||p.train||p.y<0.7)return null;
  for(const t of TRAINS){if(!t.stop||!t.vis)continue;
    for(let pi=1;pi<TR_CARS-1;pi++){const g=t.cars[pi],dx=p.x-g.position.x,dz=p.z-g.position.z,fx=-Math.sin(g.rotation.y),fz=-Math.cos(g.rotation.y);
      if(Math.abs(dx*fx+dz*fz)<TR_CAR/2&&Math.abs(dx*fz-dz*fx)<3.6&&Math.abs(p.y-g.position.y-1)<1.2)return {t,pi};}}
  return null;}
function trainBoardHint(b,key){const k=player.railTicket,go=key+' to board the train to '+ML_ST[b.t.dest].name;
  if(k){const via=trRoute(b.t,k.to);if(via)return go+(via===k.to?'':' (change at '+ML_ST[via].name+' for '+k.name+')');
    return 'This train doesn\'t take you to '+k.name+' (it goes to '+ML_ST[b.t.dest].name+')';}
  return 'You need a ticket: '+(b.t.stop==='gpt'?'the counters are in the booking hall':'from the counter or the machines in the station building');}
function boardTrain(b){const {t,pi}=b;
  if(!trTicketOk(t)){toast(trainBoardHint(b,''));return;}
  fadeSwap(()=>{const lv=t.sv.express?'exp':'reg',IN=TR_IN[lv]||(TR_IN[lv]=trainInsideGeo(TR_LV[lv]));const g=t.cars[pi],[body,glow]=g.children,r=rng((Date.now()&0xffff)+11);
    body.geometry=IN[0];glow.geometry=IN[1];body.receiveShadow=false;const glass=new THREE.Mesh(IN[2],glassMat);glass.renderOrder=3;g.add(glass);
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
    const GE=trGeo(t.sv.express?'exp':'reg');body.geometry=GE[kind][0];glow.geometry=GE[kind][1];body.receiveShadow=true;g.remove(glass);for(const pg of people){g.remove(pg);pg.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
    // onto the platform: on your side of the train if it's there, otherwise the other side
    const h=g.rotation.y,rx=Math.cos(h),rz=-Math.sin(h),s0=Math.sign(seat[0])||1,p=player;let out=null;g.updateWorldMatrix(true,false);
    for(const s of [s0,-s0]){_rv.set(0,0,seat[1]);g.localToWorld(_rv);const x=_rv.x+rx*s*3.1,z=_rv.z+rz*s*3.1,y=groundY(x,z,_rv.y+1.5);if(y>_rv.y+0.4){out=[x,z,y,s];break;}}
    if(!out){_rv.set(0,0,seat[1]);g.localToWorld(_rv);out=[_rv.x+rx*s0*3.1,_rv.z+rz*s0*3.1,_rv.y+0.7,s0];}
    p.x=out[0];p.z=out[1];p.y=out[2];p.vy=0;p.h=Math.atan2(-out[3]*rx,-out[3]*rz);
    p.man.g.visible=true;p.man.g.position.set(p.x,p.y,p.z);cam.yaw=p.h;cam.pitch=0.25;
    if(p.railTicket&&p.railTicket.to===t.stop){p.railTicket=null;toast('Ticket used: welcome to '+ML_ST[t.stop].name+'!');}
    else if(p.railTicket)toast(ML_ST[t.stop].name+': your ticket\'s still good for '+p.railTicket.name);
    ride=null;p.train=null;carThud(0.06);});}
function trainExit(){if(player.train.nw){ntrExit();return;}if(player.train.metro){mtExit();return;}if(ride.t.stop)leaveTrain();else toast('Wait until the train stops at '+ML_ST[ride.t.next].name+' (arrives '+clockStr(ride.t.arr)+')');}
// each frame while riding: you move with your seat (so the city streams round you)
function rideStep(){if(player.train.nw){ntrRideStep();return;}if(player.train.metro){mtRideStep();return;}const {g,seat}=ride;  // (the metro: js/metro.js)
 g.updateWorldMatrix(true,false);_rv.set(seat[0],1.6,seat[1]);g.localToWorld(_rv);
  player.x=_rv.x;player.z=_rv.z;player.y=_rv.y;player.man.g.position.copy(_rv);}
// the camera: at your eyes in the seat, looking where the mouse points; or (V) outside, circling the train
function rideCamera(dt){if(player.train.nw){ntrRideCamera(dt);return;}if(player.train.metro){mtRideCamera(dt);return;}const {t,g,seat}=ride;
  if(ride.view==='in'){g.updateWorldMatrix(true,false);_rv.set(seat[0]*0.95,2.4,seat[1]);g.localToWorld(_rv);camera.position.copy(_rv);
    const p=clamp(cam.pitch,-1.1,1.1);_rt.set(_rv.x-Math.sin(cam.yaw)*Math.cos(p),_rv.y-Math.sin(p),_rv.z-Math.cos(cam.yaw)*Math.cos(p));camera.lookAt(_rt);}
  else{const a=t.cars[2].position,b=t.cars[3].position,p=Math.max(0.05,cam.pitch),d=42;_rt.set((a.x+b.x)/2,(a.y+b.y)/2+2.5,(a.z+b.z)/2);
    _rv.set(_rt.x+Math.sin(cam.yaw)*Math.cos(p)*d,_rt.y+Math.sin(p)*d,_rt.z+Math.cos(cam.yaw)*Math.cos(p)*d);
    camera.position.lerp(_rv,1-Math.exp(-dt*8));camera.lookAt(_rt);}
  if(Math.abs(camera.fov-62)>0.05){camera.fov=lerp(camera.fov,62,0.1);camera.updateProjectionMatrix();}}
function toggleTrainView(){const r=player.train;r.view=r.view==='in'?'out':'in';cam.pitch=r.view==='out'?0.3:0.05;}
// the HUD: where you're going, and when
const trainMode=()=>{if(player.train.nw)return ntrMode();if(player.train.metro)return mtMode();const t=ride.t;return 'Train · '+(t.stop?'at '+ML_ST[t.stop].name+' · departs '+clockStr(t.dep):'to '+ML_ST[t.next].name+' · arrives '+clockStr(t.arr));};
// the carriage's ceiling lights at night (night-light slots, js/nightlights.js)
function rideLights(U,n,on){if(player.train&&player.train.nw)return ntrRideLights(U,n,on);if(player.train&&player.train.metro)return mtRideLights(U,n,on);if(!ride||ride.view!=='in'||on<=0)return n;ride.g.updateWorldMatrix(true,false);
  for(const z of [-5,5]){_rv.set(0,3.6,z);ride.g.localToWorld(_rv);U.nlP.value[n].set(_rv.x,_rv.y,_rv.z,5);U.nlD.value[n].set(0,-1,0,0);U.nlC.value[n].set(0.5,0.46,0.38).multiplyScalar(on);n++;}
  return n;}

/* ---- departures and arrivals boards in the station halls (like the airports': js/flights.js), side by side over the
   station door: a canvas each, redrawn every second while you're near ---- */
const TR_BOARDS=[];
function trBoard(id,arr,x,y,z,ry,w,h){const cv=document.createElement('canvas');cv.width=512;cv.height=Math.round(512*h/w);
  const tex=new THREE.CanvasTexture(cv),m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));
  m.position.set(x,y,z);m.rotation.y=ry;m.visible=false;scene.add(m);TR_BOARDS.push({id,m,cv,tex,t:0,arr});}
function setupTrainBoards(){for(const F of ML.frames){const h=F.L.hall;if(!h)continue;
    for(const [u,arr] of [[-3,false],[-17,true]]){const [x,z]=F.W(u,h*(ML_HALL.V0+0.62));trBoard(F.S.id,arr,x,8.7,z,Math.atan2(F.n[0]*h,F.n[1]*h),12,3.375);}}
  // Grand Pocket Terminus: over the ticket gates in the booking hall, and in the passengers' lobby (both facing south)
  for(const [y,z] of [[GPT_Y+4.7+1.9,GPT_HALL[2]+3.43],[GPT_Y+5.6+2.2,GPT_PS+8.34]])for(const arr of [false,true])trBoard('gpt',arr,GPT_X+(arr?5.1:-5.1),y,z,0,9.9,3.5);}
// a platform's number at a station, from a point on its track: numbered across from the hall's side (a big station:
// 1, 2 that side, 3, 4 the other; else 1 on +v, 2 on -v)
function trPlatOf(F,x,z){if(!F){let b=0;GPT_TR.forEach((t,i)=>{if(Math.abs(t-x)<Math.abs(GPT_TR[b]-x))b=i;});return b+1;}  // (the terminus: 1 to 8 west to east)
  const v=F.UV(x,z)[1]*(F.L.hall||1);if(F.L.po.length>1){const o=Math.abs(v)>(ML_P2+ML_P1)/2;return v>0?(o?1:2):(o?4:3);}return v>0?1:2;}
const trName=id=>id==='gpt'?'Pocket City':ML_ST[id].name;
// every train calling at station `id` (now: trClock, wall: the time of day), each the next time it's there: {ta (arrives,
// null if it starts here), td (leaves, null if it ends here), from (where its trip began), dest, pf (platform), on (standing
// there now), via (the stops after it), x (an express)}: stops on the way, trains starting a leg and trains ending one
function trCalls(id,now,wall){const out=[],F=ML.frames.find(f=>f.S.id===id),q=[0,0];
  for(const t of TRAINS){const sv=t.sv,[A,B]=sv.legs,c=((now-t.off)%sv.P+sv.P)%sv.P,md=x=>((x%sv.P)+sv.P)%sv.P,x=!!sv.express;
    const loop=sv.path[0]===sv.path[sv.path.length-1];
    // each leg: when it starts in the train's cycle, when the train got to where it starts (the last leg's end), when the next leg starts
    for(const [G,g0,arr,nx] of sv.circ?[[A,0,-sv.dwell,sv.P]]:[[A,0,A.dur+sv.dwell+B.dur-sv.P,A.dur+sv.dwell],[B,A.dur+sv.dwell,A.dur,sv.P]]){
      const ids=G.ids,last=ids[ids.length-1],via=k=>G.stops.slice(k).map(st=>trName(st.id)).concat([trName(last)]);
      // where it's for from stop k on (round a loop: its far end until it's been there), and where it came from at stop k
      // (both ways round a loop are for its far end, so say which: via the stop before it, unless that's here)
      const dest=k=>{const j=loop?G.stops.findIndex((st,i)=>i>=k&&st.id===sv.to):-1;if(j<0)return trName(last);
        const pr=j?G.stops[j-1].id:ids[0];return trName(sv.to)+(pr!==id?' via '+trName(pr):'');};
      const from=k=>trName(sv.circ?(k?G.stops[k-1].id:ids[0]):loop&&G.stops.slice(0,k).some(st=>st.id===sv.to)?sv.to:ids[0]);  // (k: the stops it has called at; a circle: the last of them)
      const pfAt=(o,s)=>{if(o.pf===undefined){trAt(G,s,q);o.pf=trPlatOf(F,q[0],q[1]);}return o.pf;};
      // (the next time it leaves, and when it got there for that; or, standing there now, when it did)
      const call=(a,d,o,s,k,fk,first)=>{const on=md(c-a)<md(d-a),td=wall+md(d-c),ta=on?wall-md(c-a):td-md(d-a);
        out.push({ta:first&&!sv.circ?null:ta,td,from:from(fk),dest:dest(k),pf:pfAt(o,s),on,via:via(k),x});};
      if(ids[0]===id){G._s0=G._s0||{};call(arr,g0,G._s0,TR_LEN,0,G.stops.length,true);}
      G.stops.forEach((st,k)=>{if(st.id===id)call(g0+st.ta,g0+st.td,st,st.s,k+1,k,false);});
      // the end of the leg (not a circle's: its end is where the next lap starts, above)
      if(last===id&&!sv.circ){G._s1=G._s1||{};const a=g0+G.dur,on=md(c-a)<md(nx-a);
        out.push({ta:on?wall-md(c-a):wall+md(a-c),td:null,from:from(G.stops.length),dest:trName(last),pf:pfAt(G._s1,trFront(G,G.dur)-TR_LEN/2),on,via:[],x});}}}
  return out;}
// the next n departures and arrivals, soonest first (standing trains first among the arrivals)
const trDepartures=(id,now,wall,n)=>trCalls(id,now,wall).filter(e=>e.td!==null).map(e=>({...e,t:e.td})).sort((a,b)=>a.t-b.t).slice(0,n);
const trArrivals=(id,now,wall,n)=>trCalls(id,now,wall).filter(e=>e.ta!==null).map(e=>({...e,t:e.ta})).sort((a,b)=>a.t-b.t).slice(0,n);
function updateTrainBoards(now,wall){for(const B of TR_BOARDS){const d=Math.hypot(camera.position.x-B.m.position.x,camera.position.z-B.m.position.z);B.m.visible=d<250;
  if(!B.m.visible||performance.now()/1000<B.t)continue;B.t=performance.now()/1000+1;
  const c=B.cv.getContext('2d'),W=B.cv.width,H=B.cv.height,rows=(B.arr?trArrivals:trDepartures)(B.id,now,wall,Math.floor((H-46)/16));
  c.fillStyle='#14161b';c.fillRect(0,0,W,H);c.textBaseline='top';c.fillStyle='#ffd46b';c.font='bold 17px monospace';c.fillText(B.arr?'ARRIVALS':'DEPARTURES',14,7);
  c.textAlign='right';c.fillText(clockStr(wall),W-14,7);c.textAlign='left';
  c.font='14px monospace';const cw=c.measureText('M').width;c.font='11px monospace';c.fillStyle='#8a8f99';
  c.fillText('TIME',14,30);c.fillText(B.arr?'FROM':'DESTINATION',14+7*cw,30);c.fillText('PLATFORM',14+32*cw,30);
  // (arrivals: ARRIVED while it stands there, TERMINATES if it goes no further; departures: BOARDING while it stands there)
  c.font='14px monospace';rows.forEach(({t,dest,from,pf,on,x,td},i)=>{const nm=B.arr?from:dest;c.fillStyle=on?'#7dff9a':'#fff1d0';
    const st=B.arr?(on?' ARRIVED':td===null?' TERMINATES':''):(on?' BOARDING':'');
    c.fillText(clockStr(t)+'  '+(x?nm.slice(0,20)+' Exp':nm).padEnd(24).slice(0,24)+' '+String(pf).padEnd(3)+st,14,46+i*16);});
  B.tex.needsUpdate=true;}}

/* ---- the route boards on the trains: From - To, on both sides of every car and over each cab's windscreen. Each label is
   a row of one shared canvas (TRB), each board an instance of one mesh showing its row: one draw call for them all ---- */
const TRB={rows:51,rh:40,map:new Map(),n:0,cv:null,tex:null,mesh:null,row:null,M:[]};
function trBoardInit(){const cv=document.createElement('canvas');cv.width=512;cv.height=2048;TRB.cv=cv;
  const tex=TRB.tex=new THREE.CanvasTexture(cv),mat=new THREE.MeshBasicMaterial({map:tex}),f=TRB.rh/2048;
  // (the row's slice of the canvas: canvas rows run down from the top, uv.y up from the bottom)
  mat.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float trRow;')
    .replace('#include <uv_vertex>','#include <uv_vertex>\nvUv.y=1.0-(trRow+1.0-uv.y)*'+f.toFixed(6)+';');};
  const geo=new THREE.PlaneGeometry(1,1),N=600;TRB.row=new THREE.InstancedBufferAttribute(new Float32Array(N),1);geo.setAttribute('trRow',TRB.row);
  const m=TRB.mesh=new THREE.InstancedMesh(geo,mat,N);m.count=0;m.frustumCulled=false;scene.add(m);
  // where they are on a car (facing -z, its floor at 0): each side above the windows, and over the windscreen (cabs)
  const L=(x,y,z,ry,w,h)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,0)),new THREE.Vector3(w,h,1));
  TRB.M=[L(1.49,3.55,0,Math.PI/2,3.2,0.25),L(-1.49,3.55,0,-Math.PI/2,3.2,0.25),L(0,3.45,-TR_CAR/2+1.24,Math.PI,2.2,0.172)];}
// a label's row (drawn the first time it's needed; when they run out, all over again)
function trRow(label){if(!TRB.cv)trBoardInit();let r=TRB.map.get(label);if(r!==undefined)return r;
  if(TRB.n>=TRB.rows){TRB.map.clear();TRB.n=0;}r=TRB.n++;TRB.map.set(label,r);
  const c=TRB.cv.getContext('2d'),y=r*TRB.rh;c.fillStyle='#111214';c.fillRect(0,y,512,TRB.rh);c.fillStyle='#ffb21e';
  let fs=26;c.font='bold '+fs+'px monospace';while(c.measureText(label).width>496&&fs>12){fs--;c.font='bold '+fs+'px monospace';}
  c.textAlign='center';c.textBaseline='middle';c.fillText(label,256,y+TRB.rh/2+1);TRB.tex.needsUpdate=true;return r;}
// what a train's boards say: where this trip began and where it's for (round a loop from the terminus: out to `to`,
// then back from it; a circle service: round from where it starts)
function trLabel(t){const sv=t.sv,G=t.G,end=t.tau>=G.dur;
  if(sv.circ)return trName(G.ids[0])+' circle via '+trName(sv.hold);
  const loop=sv.path[0]===sv.path[sv.path.length-1],from=loop&&!t.ahead.includes(sv.to)?sv.to:end?G.ids[G.ids.length-1]:G.ids[0];
  return (sv.express?'Express: ':'')+trName(from)+' - '+trName(t.dest);}
const _trm=new THREE.Matrix4();
function trRouteBoards(g,cab,row,n){const m=TRB.mesh;g.updateMatrix();
  for(let k=0;k<(cab?3:2);k++){if(n>=m.instanceMatrix.count)break;_trm.multiplyMatrices(g.matrix,TRB.M[k]);m.setMatrixAt(n,_trm);TRB.row.setX(n,row);n++;}
  return n;}
function trRouteBoardsDone(n){const m=TRB.mesh;if(!m)return;m.count=n;m.instanceMatrix.needsUpdate=true;TRB.row.needsUpdate=true;}

/* ---- the next-train displays over every platform (city stations): hanging under the canopy, the same both ways along the
   platform: its number, the time, the next train (its time, or NOW while it stands there, and where it's for), where it
   comes from and when it gets in (or that it starts or ends here), where it calls, the one after. A canvas each, made the
   first time you're near, redrawn every second while you are ---- */
const PF_BOARDS=[],PF_U=-22,PF_Y=ML_PH+2.66;
function pfBoardGeo(w,h,d){const g=new THREE.BufferGeometry(),x=w/2,y=h/2;  // (two faces back to back, each reading the right way)
  g.setAttribute('position',new THREE.Float32BufferAttribute([-x,-y,d,x,-y,d,x,y,d,-x,y,d, x,-y,-d,-x,-y,-d,-x,y,-d,x,y,-d],3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1, 0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);return g;}
function setupPlatformBoards(){const geo=pfBoardGeo(2.6,0.85,0.05);
  // the terminus: at the lobby end of each island, under its numbers (west platform on the west)
  GPT_ISL.forEach((xi,n)=>{for(const e of [0,1]){const m=new THREE.Mesh(geo,null);m.position.set(xi+(e?1.5:-1.5),GPT_Y+3.75,GPT_PS-0.5);m.visible=false;scene.add(m);PF_BOARDS.push({id:'gpt',pf:2*n+1+e,m,cv:null,tex:null,t:0});}});
  for(const F of ML.frames)for(const s of [-1,1])for(const pf of F.L.pf){const d=Math.sign(pf.b-pf.e),[tx,tz]=F.W(0,s*(pf.e-1.6*d)),[x,z]=F.W(PF_U,s*(pf.e+pf.b)/2);
    const m=new THREE.Mesh(geo,null);m.position.set(x,PF_Y,z);m.rotation.y=Math.atan2(F.a[0],F.a[1]);m.visible=false;scene.add(m);
    PF_BOARDS.push({id:F.S.id,pf:trPlatOf(F,tx,tz),m,cv:null,tex:null,t:0});}}
// (the trains using a platform in turn: one standing there first, then by when each gets in, or leaves if it starts here;
// a train that ended its trip here and stands waiting shows as its next trip)
const pfKey=e=>e.on?-1e9:e.ta!==null?e.ta:e.td;
function pfWhat(e){return e.td===null?'arr. from '+e.from+' (terminates)':e.dest;}
function updatePlatformBoards(now,wall){const cx=camera.position.x,cz=camera.position.z,T=performance.now()/1000;
  for(const B of PF_BOARDS){B.m.visible=Math.abs(B.m.position.x-cx)<160&&Math.abs(B.m.position.z-cz)<160;if(!B.m.visible||T<B.t)continue;B.t=T+1;
    if(!B.cv){B.cv=document.createElement('canvas');B.cv.width=512;B.cv.height=168;B.tex=new THREE.CanvasTexture(B.cv);B.m.material=new THREE.MeshBasicMaterial({map:B.tex});}
    const c=B.cv.getContext('2d'),d=trCalls(B.id,now,wall).filter(x=>x.pf===B.pf&&!(x.on&&x.td===null)).sort((a,b)=>pfKey(a)-pfKey(b)),n=d[0];
    const fit=(txt,fs,min,y,col,bold)=>{const f=()=>(bold?'bold ':'')+fs+'px monospace';c.font=f();while(c.measureText(txt).width>488&&fs>min){fs--;c.font=f();}
      if(c.measureText(txt).width>488)txt=txt.slice(0,Math.floor(488/c.measureText('M').width)-1)+'…';c.fillStyle=col;c.fillText(txt,12,y);};
    c.fillStyle='#101114';c.fillRect(0,0,512,168);c.textBaseline='top';c.font='bold 18px monospace';c.fillStyle='#ffb21e';
    c.fillText('PLATFORM '+B.pf,12,8);c.textAlign='right';c.fillText(clockStr(wall),500,8);c.textAlign='left';
    if(!n){c.font='bold 30px monospace';c.fillText('No trains',12,50);}
    else if(n.td===null){  // (a train ending here)
      fit((n.on?'NOW  ':clockStr(n.ta)+'  ')+'from '+n.from,32,20,36,n.on?'#7dff9a':'#ffd46b',true);
      fit(n.on?'This train terminates here. Please do not board':'Arriving from '+n.from+', terminates here',17,11,80,'#e8dcc0');}
    else{fit((n.on?'NOW  ':clockStr(n.td)+'  ')+n.dest+(n.x?' Express':''),32,20,36,n.on?'#7dff9a':'#ffd46b',true);
      fit(n.ta===null?'Starts here, departs '+clockStr(n.td):(n.on?'From '+n.from+', arrived ':'From '+n.from+', arrives ')+clockStr(n.ta)+', departs '+clockStr(n.td),17,11,80,'#9fd3ff');
      fit((n.x?'Express, calling at ':'Calling at ')+n.via.join(', '),17,11,106,'#e8dcc0');}
    if(d[1])fit('Then '+clockStr(d[1].td===null?d[1].ta:d[1].td)+' '+pfWhat(d[1]),15,11,138,'#9a8f78');
    B.tex.needsUpdate=true;}}
export {TR_CARS,TR_CAR,TR_GAP,TR_LEN,TR_DWELL,TR_STOP,TR_ACC,TR_BRK,TR_V,TR_FAST,TR_SLOW,TR_XV,TR_DT,TR_WARN,TR_LINES,
  TR_TURNS,TRAINS,trainCarGeo,TR_LV,TR_GEO,trGeo,makeTrainModel,trLeg,trLimit,TR_EXP,trLimitX,trSim,trIdx,trAt,trFront,
  trTimeAt,trLegXings,trLegPath,TR_TURN,TR_PAD,TR_HIST,TR_TIMES,setupTrains,trSvAt,trStagger,_ta,_tb,trainState,trY,
  TRC,TRL,trClock,updateTrains,trainPush,XB_N,XL_N,XB_MESH,XL_MESH,_xo,_xax,_xlast,updateXings,trXingStop,TR_WINS,
  TR_ROWS,trainInsideGeo,TR_IN,ride,_rv,_rt,TR_CHANGE,TR_DIST,trDist,trRoute,trTicketOk,boardableTrain,trainBoardHint,
  boardTrain,leaveTrain,trainExit,rideStep,rideCamera,toggleTrainView,trainMode,rideLights,TR_BOARDS,trBoard,
  setupTrainBoards,trPlatOf,trName,trCalls,trDepartures,trArrivals,updateTrainBoards,TRB,trBoardInit,trRow,trLabel,
  _trm,trRouteBoards,trRouteBoardsDone,PF_BOARDS,PF_U,PF_Y,pfBoardGeo,setupPlatformBoards,pfKey,pfWhat,
  updatePlatformBoards};

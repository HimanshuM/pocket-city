/* ---------- people at Rivermeet Castle ---------- */
import * as THREE from 'three';
import {HAIRS,PANTS,R0,SHIRTS,SKINS,pick} from './util.js';
import {RIVERS,riverAtEx} from './river.js';
import {CASTLE,CASTLE_TUNICS,castleIn} from './castle.js';
import {crowdPart,drawCrowd,makeCrowd,makePed,standPose} from './people.js';
import {night} from './daynight.js';
import {folkGraph,folkPath,folkStep,spotOf} from './airfolk.js';
import {focus} from './index.js';  // (files loaded later: index.js runs every module in order)
// While you're at the castle (CFOLK.on: within 200 m of its grounds) it's alive: visitors come in through the gate,
// walk a hand-made map of the grounds (castleMap: points joined where you can walk straight, the same kind of map
// as the airports', folkPath finds the way) to the sights (spots: the market stalls, the well, the smithy, the
// stables and paddock, the church, the tiltyard, the orchard, the ponds and gardens, the pavilion, the windmill,
// the archery range, the fountain, the great hall, the chapel and the palace), linger, walk the hedge maze to its
// statue (mazePath), go into the keep a while, and leave by the gate; at nightfall they all head home. Guards pace
// stretches of both rings of walls (wallRuns: the outer curtain along each river, the gate wall, the inner ward's
// four sides), stopping at each end to look out. Everyone runs a little script (a generator, run by folkStep from
// js/airfolk.js). Drawn as their own instanced crowd (5 draw calls) plus the guards' spears (1).
const CF_MAX=90,CF_GUARDS=24,CF_VISIT=58;
const CFOLK={on:false,people:[],W:null,tNew:0,crowd:null,spear:null};
const CF_GATE=[-571,-1600,0.2];
const CF_GUARD=[0xb3262a,0x34363a,0x9aa0a8];

/* the map of the grounds (world coordinates, ground y 0.2) */
function castleMap(){
  const G=folkGraph(),N=(nm,x,z,y=0.2)=>G.N(nm,x,z,y),E=G.E,g=0.2;
  for(const [nm,x,z] of [['gate',-578,-1600],['m1',-635,-1600],['m2',-690,-1600],['m3',-760,-1600],['j',-840,-1600],
    ['r1',-840,-1560],['r2',-840,-1515],['ig',-840,-1462],['igi',-840,-1440],
    ['e0',-625,-1560],['e1',-625,-1515],['e2',-632,-1462],['e3',-625,-1380],['e4',-625,-1280],['e5',-660,-1215],['st0',-725,-1534],['e2b',-700,-1480],
    ['g1',-840,-1210],['gw',-915,-1205],['or',-978,-1218],['w1',-982,-1330],['w2',-985,-1455],['w3',-950,-1510],['mz',-955,-1567],
    ['wA',-895,-1430],['wB',-785,-1430],['wC',-897,-1380],['wD',-777,-1385],['wE',-777,-1330],['wW',-902,-1330],['sA',-902,-1280],['sB',-840,-1278],['sC',-777,-1280],['kst',-840,-1375]])N(nm,x,z);
  E('gate','m1','m2','m3','j','r1','r2','ig','igi');E('m1','e0','e1','e2','e3','e4','e5','g1','gw','or','w1','w2','w3','mz','j');
  E('e0','st0','e2b','e2');E('r2','e2b');E('w3','r2');
  E('igi','wA','wC','wW','sA','sB','sC','wE','wD','wB','igi');E('wC','kst','wD');
  const S=[],id=G.id,sp=(kind,node,at,h,via=[],t=[15,45])=>{S.push(Object.assign(spotOf(at.length<3?[at[0],at[1],g]:at,h,'stand',id[node],via.map(([x,z,y])=>[x,z,y===undefined?g:y])),{kind,t}));};
  const PI=Math.PI,FZ=PI,BZ=0,FX=-PI/2,BX=PI/2;  // (facing +z, -z, +x, -x)
  for(let i=0;i<6;i++){const x=-720+i*14,nd=x>-662?'m1':x>-725?'m2':'m3';
    sp('market',nd,[x,-1588],FZ,[[x,-1600]],[6,18]);sp('market',nd,[x,-1613],BZ,[[x,-1600]],[6,18]);}
  sp('well','m1',[-636,-1579],BX,[],[8,20]);sp('smithy','e1',[-640,-1514],BZ,[],[10,30]);sp('smithy','e1',[-636,-1513.5],BZ);
  for(const x of [-775,-760,-745]){sp('stables','st0',[x,-1536.5],BZ,[],[8,25]);sp('paddock','st0',[x-3,-1532],FZ);}
  sp('church','w3',[-905,-1510],BZ);sp('church','w3',[-898,-1511],BZ);
  for(let z=-1350;z<=-1300;z+=10)sp('tilt','w1',[-1013,z],BX,[],[20,60]);
  for(const z of [-1240,-1180,-1150])sp('orchard','or',[-982,z],BX);
  sp('ponds','gw',[-931,-1170],BX);sp('ponds','gw',[-937,-1135],BX);
  sp('garden','g1',[-840,-1168.5],FZ);sp('garden','g1',[-848.5,-1160],FX,[[-850,-1172]]);
  sp('pavilion','e5',[-745,-1150],BZ,[],[20,50]);sp('windmill','e5',[-640,-1180],FZ);sp('dovecote','e4',[-650,-1251],FZ);
  for(const x of [-690,-681.5,-673])sp('archery','e3',[x,-1388.5],FZ,[],[15,40]);
  sp('training','e2',[-670,-1450],FZ);sp('training','e2',[-664,-1450.5],FZ);
  sp('fountain','igi',[-840,-1420.5],FZ);sp('fountain','wA',[-849.5,-1410],FX);sp('fountain','wB',[-830.5,-1410],BX);
  sp('hall','wW',[-916,-1330],BX);sp('chapel','wE',[-763,-1335],FX);sp('palace','sB',[-880,-1268],FZ);sp('palace','sB',[-800,-1268],FZ);
  for(let i=0;i<4;i++)sp('keep','kst',[-840,-1359.4,1.0],BZ,[[-840,-1366,0.6],[-840,-1361,1.0]],[25,70]);
  for(let i=0;i<4;i++)sp('maze','mz',[-955,-1567],BX,[],[10,25]);
  return {G,S,gate:id.gate,maze:mazePath()};}
// the way through the hedge maze from its entrance (east side) to the statue in the middle (a breadth-first search
// of the cells of CASTLE.maze), ending just short of the statue
function mazePath(){const {N,M,X0,Z0,E,Sx}=CASTLE.maze,c=(i,j)=>[X0+(i+0.5)*M,Z0+(j+0.5)*M,0.2],prev=new Map(),q=[[N-1,7]];prev.set((N-1)+','+7,null);
  while(q.length){const [i,j]=q.shift();if(i===7&&j===7)break;
    for(const [a,b,open] of [[1,0,i<N-1&&!E[j*N+i]],[-1,0,i>0&&!E[j*N+i-1]],[0,1,j<N-1&&!Sx[j*N+i]],[0,-1,j>0&&!Sx[(j-1)*N+i]]]){
      const k=(i+a)+','+(j+b);if(open&&!prev.has(k)){prev.set(k,[i,j]);q.push([i+a,j+b]);}}}
  const cells=[];for(let v=[7,7];v;v=prev.get(v[0]+','+v[1]))cells.push(v);cells.reverse();
  const pts=[[X0+N*M+1,Z0+7.5*M,0.2]].concat(cells.map(([i,j])=>c(i,j)));
  const L=pts.pop(),B=pts[pts.length-1],d=Math.hypot(L[0]-B[0],L[1]-B[1]),end=[L[0]+(B[0]-L[0])/d*2.6,L[1]+(B[1]-L[1])/d*2.6,0.2];
  pts.push(end);return {pts,h:Math.atan2(-(L[0]-end[0]),-(L[1]-end[1]))};}

/* the walls the guards walk: runs of points [x, z, y] along each wall-walk's middle, and the way out (a heading) */
function wallRuns(){const runs=[],C=CASTLE,OH=C.OH,IH=C.IH;
  for(const R of RIVERS){if(R.id!=='serp'&&R.id!=='fleet')continue;const P=R.C,W=R.W;
    for(const s of [-1,1]){let cur=null;
      for(let i=1;i<P.length-1;i++){const tx=P[i+1][0]-P[i-1][0],tz=P[i+1][1]-P[i-1][1],l=Math.hypot(tx,tz)||1,nx=-tz/l*s,nz=tx/l*s,[x,z]=P[i],w=W[i];
        const ok=castleIn(x+nx*(w+5),z+nz*(w+5))&&riverAtEx(x+nx*w,z+nz*w,R)>1.2;
        if(!ok){cur=null;continue;}if(!cur){cur={pts:[],out:[]};runs.push(cur);}
        cur.pts.push([x+nx*(w+2.4),z+nz*(w+2.4),OH]);cur.out.push(Math.atan2(nx,nz));}}}
  const line=(x0,z0,x1,z1,y,h)=>{const n=Math.max(2,Math.round(Math.hypot(x1-x0,z1-z0)/4)),r={pts:[],out:[]};
    for(let i=0;i<=n;i++){r.pts.push([x0+(x1-x0)*i/n,z0+(z1-z0)*i/n,y]);r.out.push(h);}runs.push(r);};
  const GX=-572.25,[zs,zf]=C.gateWall,PI=Math.PI;
  line(GX,zs+2,GX,C.gate-19,OH,-PI/2);line(GX,C.gate+19,GX,zf-2,OH,-PI/2);
  line(-959.5,-1447.5,-862,-1447.5,IH,0);line(-818,-1447.5,-720.5,-1447.5,IH,0);line(-959.5,-1232.5,-720.5,-1232.5,IH,PI);
  line(-967.5,-1439.5,-967.5,-1240.5,IH,PI/2);line(-712.5,-1439.5,-712.5,-1240.5,IH,-PI/2);
  for(const r of runs){r.s=[0];for(let i=1;i<r.pts.length;i++)r.s.push(r.s[i-1]+Math.hypot(r.pts[i][0]-r.pts[i-1][0],r.pts[i][1]-r.pts[i-1][1]));r.L=r.s[r.s.length-1];r.inner=r.pts[0][2]===IH;}
  return runs.filter(r=>r.L>20);}

/* the scripts */
function cfNew(script,x,z,y,dress){
  const man=dress?makePed(dress[0],dress[1],pick(SKINS,R0),dress[2]):makePed(pick(SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0));
  const p={man,x,z,y,h:0,v:1.0+R0()*0.4,gen:null,cmd:null,pose:'stand',hidden:false,spot:null};
  p.gen=script(p);CFOLK.people.push(p);return p;}
const cfFree=()=>CFOLK.W.S.filter(s=>!s.who);
// a guard: paces a stretch of a wall (30-110 m), looking out at each end
function* cfGuard(p,r){
  const len=Math.min(r.L,30+R0()*80),s0=R0()*(r.L-len),i0=r.s.findIndex(s=>s>=s0),i1=Math.max(i0+1,r.s.findIndex(s=>s>=s0+len-0.01));
  const k=i0+Math.floor(R0()*(i1-i0+1));[p.x,p.z,p.y]=r.pts[k];p.v=0.9+R0()*0.3;let fwd=R0()<0.5;
  for(;;){const pts=fwd?r.pts.slice(k0(p,r,i0,i1),i1+1):r.pts.slice(i0,k0(p,r,i0,i1)+1).reverse();
    yield {walk:pts.map(q=>q.slice())};const e=fwd?i1:i0;yield {wait:3+R0()*6,h:r.out[e]};fwd=!fwd;}}
// the point of a run (between i0 and i1) nearest where they stand
function k0(p,r,i0,i1){let b=i0,bd=1e9;for(let i=i0;i<=i1;i++){const d=Math.hypot(r.pts[i][0]-p.x,r.pts[i][1]-p.z);if(d<bd){bd=d;b=i;}}return b;}
// a visitor: a few sights, then out by the gate (at once when night falls). at: a spot they're already at
function* cfVisitor(p,at){
  const W=CFOLK.W,G=W.G;let node=W.gate,n=2+Math.floor(R0()*4);
  const visit=function*(s){s.who=p;p.spot=s;
    if(s.kind==='maze'){const M=W.maze;yield {walk:M.pts.map(q=>q.slice())};yield {wait:s.t[0]+R0()*(s.t[1]-s.t[0]),h:M.h};yield {walk:M.pts.slice(0,-1).reverse().map(q=>q.slice()).concat([s.at.slice()])};}
    else if(s.kind==='keep')yield {hide:s.t[0]+R0()*(s.t[1]-s.t[0]),to:s.at.slice()};
    else yield {wait:s.t[0]+R0()*(s.t[1]-s.t[0])*(night>0.4?0.3:1),h:s.h};
    s.who=null;p.spot=null;yield {walk:s.via.slice().reverse().map(q=>q.slice()).concat([G.nodes[s.node].slice()])};};
  if(at){node=at.node;yield* visit(at);n--;}
  while(n-->0&&night<0.45){const free=cfFree();if(!free.length)break;const s=pick(free,R0);s.who=p;
    yield {walk:folkPath(G,node,s.node).map(q=>q.slice()).concat(s.via.map(q=>q.slice()),[s.at.slice()])};node=s.node;yield* visit(s);}
  yield {walk:folkPath(G,node,W.gate).map(q=>q.slice()).concat([CF_GATE.slice()])};}

/* running them */
const cfNear=F=>F.x>CASTLE.X0-200&&F.x<CASTLE.X1+200&&F.z>CASTLE.Z0-200&&F.z<CASTLE.Z1+200;
function cfClear(){for(const s of CFOLK.W?CFOLK.W.S:[])s.who=null;CFOLK.people.length=0;}
function cfVisitors(){return CFOLK.people.filter(p=>!p.guard).length;}
function cfPopulate(){const W=CFOLK.W,runs=W.runs,out=runs.filter(r=>!r.inner),inn=runs.filter(r=>r.inner),tot=out.reduce((a,r)=>a+r.L,0);
  for(let i=0;i<CF_GUARDS;i++){let r;if(i<6)r=inn[i%inn.length];else{let t=R0()*tot;r=out.find(q=>(t-=q.L)<0)||out[0];}
    cfNew(p=>cfGuard(p,r),0,0,0,CF_GUARD).guard=true;}
  const n=Math.round(CF_VISIT*(1-night)*0.8);
  for(let i=0;i<n;i++){const free=cfFree();if(!free.length)break;const s=pick(free,R0);s.who=true;
    const p=cfNew(q=>cfVisitor(q,s),...s.at);if(R0()<0.25)cfTunic(p);}
  for(let i=0;i<120;i++)cfTick(0.25);}
// some visitors are dressed for the castle's living history (tunics)
function cfTunic(p){p.man.col[0].setHex(pick(CASTLE_TUNICS,R0));p.man.col[1].setHex(0x5a4a35);}
function cfTick(dt){const F=focus();
  CFOLK.tNew-=dt;
  if(CFOLK.tNew<=0){CFOLK.tNew=3+R0()*4;
    if(night<0.4&&cfVisitors()<CF_VISIT*(1-night)&&Math.hypot(F.x-CF_GATE[0],F.z-CF_GATE[1])>25){const p=cfNew(cfVisitor,...CF_GATE);if(R0()<0.25)cfTunic(p);}}
  for(const p of CFOLK.people)folkStep(p,dt);
  if(CFOLK.people.some(p=>p.gone))CFOLK.people=CFOLK.people.filter(p=>{if(p.gone&&p.spot&&p.spot.who===p)p.spot.who=null;return !p.gone;});}
function updateCastleFolk(dt){
  const F=focus(),on=cfNear(F);
  if(on!==CFOLK.on){CFOLK.on=on;cfClear();
    if(on){if(!CFOLK.W){CFOLK.W=castleMap();CFOLK.W.runs=wallRuns();}cfPopulate();}}
  if(on)cfTick(Math.min(dt,0.1));
  if(!CFOLK.crowd){CFOLK.crowd=makeCrowd(CF_MAX);
    CFOLK.spear=crowdPart(B=>{B.box(0.52,0.1,-0.12,0.08,2.6,0.08,0x6b4a2f);B.box(0.52,2.7,-0.12,0.14,0.36,0.14,0xc8ccd2);},CF_GUARDS);}
  const list=CFOLK.people.length>CF_MAX?CFOLK.people.slice(0,CF_MAX):CFOLK.people;
  for(const p of list){const m=p.man;m.g.position.set(p.x,p.y,p.z);m.g.rotation.y=p.h;m.g.visible=!p.hidden;
    if(p.pose!=='walk')standPose(m);}
  drawCrowd(CFOLK.crowd,list);
  let n=0;const S=CFOLK.spear;
  for(const p of list){if(!p.guard||n>=CF_GUARDS)continue;S.setMatrixAt(n,p.man.g.matrix);S.setColorAt(n,_cfWhite);n++;}
  S.count=n;S.instanceMatrix.needsUpdate=true;if(S.instanceColor)S.instanceColor.needsUpdate=true;
  for(const o of Object.values(CFOLK.crowd).concat([S]))o.visible=o.count>0;}
const _cfWhite=new THREE.Color(0xffffff);
// you can't walk through them (js/player.js)
function castleFolkPush(t,y){if(!CFOLK.on)return;for(const q of CFOLK.people){if(q.hidden||Math.abs(q.y-y)>1.5)continue;const dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(d<0.72&&d>1e-4){t.x+=dx/d*(0.72-d);t.z+=dz/d*(0.72-d);}}}
export {CF_MAX,CF_GUARDS,CF_VISIT,CFOLK,CF_GATE,CF_GUARD,castleMap,mazePath,wallRuns,cfNew,cfFree,cfGuard,k0,cfVisitor,
  cfNear,cfClear,cfVisitors,cfPopulate,cfTunic,cfTick,updateCastleFolk,_cfWhite,castleFolkPush};

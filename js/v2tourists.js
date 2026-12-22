/* ---------- world v2: tourists on the Sunset Islands ---------- */
import {CH,HAIRS,PANTS,R0,SHIRTS,SKINS,clamp,pick} from './util.js';
import {camera} from './renderer.js';
import {chunks,groundY} from './world.js';
import {SEA_Y} from './coast.js';
import {boxNear} from './collision.js';
import {animPerson,drawCrowd,makeCrowd,makePed,standPose} from './people.js';
import {dayT} from './daynight.js';
import {rain} from './weather.js';
import {MOUNT} from './v2mount.js';
import {v2Dist,v2Tile} from './v2.js';
import {RD_EDGES,RD_HW,RD_STEP,rdNear} from './v2roads.js';
import {tunStrip} from './v2tunnel.js';
import {TW_C,TW_R} from './v2town.js';
import {crowdK,spaceWalkers} from './v2folk.js';
import {detailed} from './visuals.js';
import {D2,HOTEL,HT_FC,W2,htW} from './v2hotel.js';
import {CA,caW} from './v2castle.js';
import {MARINA} from './v2boats.js';
import {inView} from './v2beach.js';
import {LIGHT} from './v2light.js';
import {trailPlan} from './v2trail.js';
// The islands are a busy holiday spot. Two kinds of tourist besides the town's walkers, the beaches' people and Coral
// Key's residents:
//  - sightseers walking the roads outside the town: on the verges of the coast road, the Hill Road and the lanes,
//    and the walkways over the bridges (TR_RUNS: stretches of road side clear of the town, the tunnel, junctions and
//    other roads). There are always about TR_N of them round the camera (fewer at night or in the rain): one who's
//    got far behind, out of view, comes back somewhere ahead within TR_SEE, also out of view.
//  - groups at the sights (TR_SIGHTS: the lighthouse, the castle ruins, the hotel's forecourt, the marina's walkway),
//    standing looking at it, some taking photos with their phones, some pointing; each spot is checked clear of
//    anything solid and the roads the first time its tile is there.
// Their own instanced crowd (8 draw calls), only while you're on the islands; you can't walk through them.
const TR_N=46,TR_SEE=300,TR_SIGHT_SEE=260,TR_MAX=110;
// holiday colours: bright shirts, white, pastels
const TR_SHIRTS=[...SHIRTS,0xffffff,0xf7d6e0,0xbfe3f2,0xf9e79f,0xff9f68,0x7fd1b9,0xe76f51,0xf4a261,0x2ec4b6];
const TR={crowd:null,walk:[],sight:[],on:false,t:0};
const trMan=()=>makePed(pick(TR_SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0));
// how busy: by the hour, fewer in the rain
const trAct=()=>{const h=dayT*24;return (h>8&&h<19?1:h>6.5&&h<22?0.55:0.12)*(rain>0.3?0.3:1)*crowdK();};  // (and the Crowd setting: js/v2folk.js)

/* the road sides they walk: runs of points along a road on one side, each with its offset from the middle */
let TR_RUNS=null;
function trRuns(){const out=[];
  for(const E of RD_EDGES){if(E.name==='Coral Drive'||E.name==='Point Road')continue;  // (Coral Key's own walkers: js/v2coral.js)
    for(const side of [-1,1]){let cur=null;
      for(let i=0;i<E.pts.length;i++){const s=i*RD_STEP,dk=E.deck&&E.deck[i],o=side*(dk?RD_HW+0.65:RD_HW+2.4),x=E.pts[i][0]+E.nrm[i][0]*o,z=E.pts[i][1]+E.nrm[i][1]*o;
        let ok=s>E.t0+10&&s<E.t1-10&&Math.hypot(x-TW_C[0],z-TW_C[1])>TW_R+15&&!(E.tun&&tunStrip(E,i))&&(dk||v2Dist(x,z)>2);
        if(ok){const r=rdNear(x,z);ok=!r||r.E===E||(r.E&&r.d>RD_HW+1.5)||(!r.E&&r.d>2);}
        if(ok){if(!cur)cur={E,side,i0:i,i1:i};cur.i1=i;}else if(cur){if(cur.i1-cur.i0>=15)out.push(cur);cur=null;}}
      if(cur&&cur.i1-cur.i0>=15)out.push(cur);}}
  // and the trail up Lone Peak (js/v2trail.js): one run along its middle, hikers keeping a little to either side
  {const T=trailPlan();if(T.pts&&T.pts.length>20)out.push({E:{pts:T.pts,nrm:T.nrm},side:1,off:0,i0:0,i1:T.pts.length-1,trail:true});}
  for(const R of out)R.len=(R.i1-R.i0)*RD_STEP;return out;}
// a point on a run, t points along from its start (fractional)
function tourAt(R,t,lo){const E=R.E,i=clamp(Math.floor(t),R.i0,R.i1-1),f=clamp(t-i,0,1),dk=E.deck&&E.deck[i],o=R.side*((R.off!==undefined?R.off:dk?RD_HW+0.65:RD_HW+2.4)+(R.trail?lo*0.45:lo));
  const a=E.pts[i],b=E.pts[i+1],n=E.nrm[i];return [a[0]+(b[0]-a[0])*f+n[0]*o,a[1]+(b[1]-a[1])*f+n[1]*o];}
// somewhere out of view between 60 m and TR_SEE from the camera (anywhere at all when `fresh`)
function trPlace(p,fresh){const c=camera.position,tot=TR_RUNS.reduce((a,R)=>a+R.len,0);
  for(let k=0;k<40;k++){let q=R0()*tot,R=TR_RUNS[0];for(const S of TR_RUNS){if(q<S.len){R=S;break;}q-=S.len;}
    const t=R.i0+R0()*(R.i1-R.i0),[x,z]=tourAt(R,t,p.lo),d=Math.hypot(x-c.x,z-c.z);
    if(d>TR_SEE||(!fresh&&(d<60||inView(x,z))))continue;p.R=R;p.t=t;return true;}
  return false;}

/* the sights: spots to stand looking at each, worked out once its structure is built */
function trSights(){const S=[];const face=(x,z,tx,tz)=>Math.atan2(-(tx-x),-(tz-z));
  if(LIGHT.built)for(let a=0;a<360;a+=22){const t=a*Math.PI/180,r=15+(a%44?2:0),x=LIGHT.x+Math.cos(t)*r,z=LIGHT.z+Math.sin(t)*r;S.push({x,z,h:face(x,z,LIGHT.x,LIGHT.z),k:'light'});}
  if(CA.built!==false)for(let u=-26;u<=26;u+=5){const [x,z]=caW(u,-44-(u%10?2:0)),[tx,tz]=caW(u*0.5,0);S.push({x,z,h:face(x,z,tx,tz),k:'castle'});}
  if(HOTEL.built)for(let u=-W2+4;u<=W2-4;u+=3.5){if(Math.abs(u)<3)continue;const [x,z]=htW(u,D2+HT_FC*(u%7<3.5?0.45:0.62)),[tx,tz]=htW(u*0.7,0);S.push({x,z,h:face(x,z,tx,tz),k:'hotel'});}
  if(MARINA.built){const M=MARINA;for(let x=M.XE+3;x<M.x0-3;x+=3.2)for(const sg of [-1,1])if(R0()<0.6)S.push({x,z:M.zc+sg*0.95,h:face(x,M.zc+sg*0.95,x,M.zc+sg*10),k:'marina'});}
  {const T=trailPlan();if(T.top&&T.pts.length)for(let a=0;a<360;a+=40){const t=a*Math.PI/180,r=4.5+(a%80?1:0),x=T.top.x+Math.cos(t)*r,z=T.top.z+Math.sin(t)*r;S.push({x,z,h:face(x,z,T.top.x+MOUNT.fx*60,T.top.z+MOUNT.fz*60),k:'summit'});}}  // (the top of Lone Peak, looking out over the town: js/v2trail.js)
  return S;}
// is a sight spot clear to stand on: its tile there, nothing solid, off the roads, not in the sea
function trClear(q){const cx=Math.floor(q.x/CH),cz=Math.floor(q.z/CH);if(!chunks.get(cx+','+cz))return null;
  const y=groundY(q.x,q.z,60);if(!(y>SEA_Y-0.2))return false;const r=rdNear(q.x,q.z);if(r&&r.d<(r.E?RD_HW+0.8:1))return false;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ch=chunks.get((cx+i)+','+(cz+j));if(!ch)continue;for(const b of ch.boxes){if((b[5]||0)>y+1.7||b[4]<y+0.35)continue;if(boxNear(b,q.x,q.z,0.45))return false;}}
  q.y=y;return true;}

function updateTourists(dt){const c=camera.position,on=v2Tile(Math.floor(c.x/CH),Math.floor(c.z/CH));
  if(!on){if(TR.on){TR.on=false;for(const o of Object.values(TR.crowd))o.visible=false;}return;}
  if(!TR_RUNS)TR_RUNS=trRuns();if(!TR.crowd)TR.crowd=makeCrowd(TR_MAX);const fresh=!TR.on;TR.on=true;
  const act=trAct();TR.t-=dt;const decide=fresh||TR.t<=0;if(decide)TR.t=1;
  // sightseers on the roads: TR_N of them, as many shown as it's busy
  if(!TR.walk.length)for(let i=0;i<TR_N;i++)TR.walk.push({man:trMan(),lo:(R0()-0.5)*1.2,v:0.95+R0()*0.4,dir:R0()<0.5?1:-1,th:i/TR_N,pause:0,vis:false,R:null,t:0,h:0});
  const list=[];
  for(const p of TR.walk){const g=p.man.g;
    if(p.R){const [x,z]=tourAt(p.R,p.t,p.lo),d=Math.hypot(x-c.x,z-c.z);if(d>TR_SEE+60&&!inView(x,z))p.R=null;}  // (left far behind: comes back elsewhere)
    if(!p.R&&!trPlace(p,fresh)){g.visible=false;continue;}
    if(decide){const want=p.th<act;if(want!==p.vis){const [x,z]=tourAt(p.R,p.t,p.lo);if(fresh||!inView(x,z))p.vis=want;}}
    if(!p.vis||list.length>=TR_MAX){g.visible=false;continue;}
    let sp=0;if(p.pause>0)p.pause-=dt;else{sp=p.v;const [x0,z0]=tourAt(p.R,p.t,p.lo);p.t+=p.dir*sp*dt/RD_STEP;
      if(p.t<p.R.i0+1||p.t>p.R.i1-1){p.dir*=-1;p.t=clamp(p.t,p.R.i0+1,p.R.i1-1);}else if(R0()<dt/35)p.pause=2+R0()*5;
      const [x1,z1]=tourAt(p.R,p.t,p.lo);if(Math.hypot(x1-x0,z1-z0)>1e-4)p.h=Math.atan2(-(x1-x0),-(z1-z0));}
    const [x,z]=tourAt(p.R,p.t,p.lo),y=groundY(x,z,(g.position.y||0)+1);standPose(p.man);g.position.set(x,y,z);g.rotation.set(0,p.h,0);animPerson(p.man,sp,dt);g.position.y=y+p.man.bob;g.visible=true;list.push(p);}
  // groups at the sights: spots checked once their tile's there; who's out by how busy it is
  if(decide){const S=trSights();for(const q of S){const key=q.k+(q.x|0)+','+(q.z|0);if(!TR.sight.some(o=>o.key===key))TR.sight.push({...q,key,ok:undefined,man:trMan(),th:R0(),pose:R0()<0.3?'photo':R0()<0.3?'point':'look',vis:false,dh:(R0()-0.5)*0.5});}}
  for(const q of TR.sight){const g=q.man.g,d=Math.hypot(q.x-c.x,q.z-c.z);
    if(d>TR_SIGHT_SEE){g.visible=false;continue;}
    if(q.ok===undefined||q.ok===null){q.ok=trClear(q);if(!q.ok){g.visible=false;continue;}}
    if(!q.ok){g.visible=false;continue;}
    if(decide){const want=q.th<act*0.9;if(want!==q.vis&&(fresh||!inView(q.x,q.z)))q.vis=want;}
    if(!q.vis||list.length>=TR_MAX){g.visible=false;continue;}
    const m=q.man;standPose(m);animPerson(m,0,dt);
    if(q.pose==='photo'){m.armR.rotation.x=m.armL.rotation.x=1.25;m.armR.low.rotation.x=m.armL.low.rotation.x=0.9;}  // (holding a phone up)
    else if(q.pose==='point'){m.armR.rotation.x=2.3;m.armR.low.rotation.x=0.1;}
    g.position.set(q.x,q.y,q.z);g.rotation.set(0,q.h+q.dh+0.15*Math.sin(performance.now()/4000+q.th*20),0);g.visible=true;list.push(q);}
  if(detailed('npc'))spaceWalkers(list,dt,groundY);
  drawCrowd(TR.crowd,list);
  // Keep touristPush and next frame's height query on the original route.
  if(detailed('npc'))for(const p of list)if(p.R?.trail&&p.avoid){
    const {x,y,z}=p.avoid;
    p.man.g.position.set(x,y,z);
  }
  for(const o of Object.values(TR.crowd))o.visible=o.count>0;}
// you can't walk through them
function touristPush(t,y){if(!TR.on)return;for(const L of [TR.walk,TR.sight])for(const p of L){const g=p.man.g;if(!g.visible)continue;const q=g.position,dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(Math.abs(q.y-y)>1.6)continue;if(d<0.6&&d>1e-4){t.x+=dx/d*(0.6-d);t.z+=dz/d*(0.6-d);}}}
export {TR_N,TR_SEE,TR_SIGHT_SEE,TR_MAX,TR_SHIRTS,TR,trMan,trAct,TR_RUNS,trRuns,tourAt,trPlace,trSights,trClear,updateTourists,touristPush};

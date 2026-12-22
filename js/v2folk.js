/* ---------- world v2: people in Sunset Cay's harbour town ---------- */
import {HAIRS,OPT,PANTS,R0,SHIRTS,SKINS,clamp,pick,hash2} from './util.js';
import {detailed} from './visuals.js';
import {camera} from './renderer.js';
import {drawCrowd,makeCrowd,makePed,standPose} from './people.js';
import {player} from './player.js';
import {night} from './daynight.js';
import {folkGraph,folkStep} from './airfolk.js';
import {RB_RO,RD_EDGES,RD_HW,RD_NODES,RD_Y} from './v2roads.js';
import {PV_H,TW_BLD,TW_C,TW_R,TW_ZEB,arms,edgeAt,onZeb,sgNext,sgPrev,sideOK,twIn,twPave} from './v2town.js';
import {cayWalkAt} from './v2lights.js';
import {SH_FLOOR,shopH,shopPlan,shopW,updateShopFolk} from './v2shops.js';
import {CAYT,cayAhead} from './v2traffic.js';
import {focus,inView} from './index.js';  // (files loaded later: index.js runs every module in order)
// People walk the town's pavements (js/v2town.js) on a map of them (tfMap: folkGraph from js/airfolk.js): a line
// TF_W from each street's middle, round every junction's corner and the roundabout, over the zebra crossings, and to
// every building's door and every shop's windows. Each comes out of a door, walks to a few places (the shortest way:
// tfPath), looks in shop windows, and goes in at another door. At a zebra they wait at the kerb until no car would
// have to stop hard for them (tfZebOk), then claim it (Z.busy: the cay's traffic stops for it) until they're over.
// Their own instanced crowd (8 draw calls), only while you're near the town; you can't walk through them.
const TF_MAX=280,TF_W=RD_HW+1.6,TF_DAY=220,TF_NIGHT=60,TF_DRAW=180;  // (TF_DRAW: only those this near the camera are drawn)
// the Crowd setting scales the Sunset Islands' crowds too: all of them on High (72), fewer on lower presets
const crowdK=()=>clamp(OPT.crowd/72,0.3,1);
const TF={on:false,people:[],G:null,crowd:null,tNew:0};
// the map: nodes [x, z, y] with a sideways direction each (G.side: people keep to their own offset along it)
function tfMap(){const G=folkGraph();let n=0;G.side=[];G.zb=[];G.doors=[];G.shops=[];G.wins=[];G.walk=[];
  const add=(x,z,y,sx=0,sz=0,zb=null)=>{const id='n'+n++;G.N(id,x,z,y);G.side.push([sx,sz]);G.zb.push(zb);return id;};
  const ends=new Map(),strips=[];
  // along each street side: a node every ~6 m where there's pavement, and at each zebra's middle
  RD_EDGES.forEach((E,ei)=>{for(const sg of [1,-1]){if(!sideOK(E,sg))continue;
    const ok=s=>{const p=edgeAt(E,s);return twPave(p.x+sg*p.nx*TF_W,p.z+sg*p.nz*TF_W)!==null;};
    const zs=TW_ZEB.filter(Z=>Z.E===E).map(Z=>Z.s);
    let run=null;const runs=[];for(let s=0;s<=E.len;s+=1){if(ok(s)){if(!run)runs.push(run=[s,s]);run[1]=s;}else run=null;}
    for(const [a,b] of runs){if(b-a<3)continue;const ss=[a,b,...zs.filter(s=>s>a&&s<b)];const k=Math.max(1,Math.round((b-a)/6));for(let i=1;i<k;i++)ss.push(a+(b-a)*i/k);ss.sort((x,y)=>x-y);
      const ids=ss.map(s=>{const p=edgeAt(E,s);return [s,add(p.x+sg*p.nx*TF_W,p.z+sg*p.nz*TF_W,p.y+RD_Y+PV_H,sg*p.nx,sg*p.nz)];});
      for(let i=1;i<ids.length;i++)G.E(ids[i-1][1],ids[i][1]);ids.forEach(([,id])=>G.walk.push(id));
      strips.push({E,sg,ids});
      if(a<E.t0+12)ends.set(ei+':'+sg+':a',ids[0][1]);if(b>E.t1-12)ends.set(ei+':'+sg+':b',ids[ids.length-1][1]);}}});
  // round the junctions' corners and the roundabout, from one street's pavement to the next one's
  for(const N of Object.values(RD_NODES)){if(!twIn(N.x,N.z)||N.kind==='turn')continue;const A=arms(N),y=N.y+RD_Y+PV_H;
    for(let k=0;k<A.length;k++){const a=A[k],b=A[(k+1)%A.length],sa=sgNext(a),sb=sgPrev(b);
      const ea=ends.get(RD_EDGES.indexOf(a.E)+':'+sa+':'+(a.first?'a':'b')),eb=ends.get(RD_EDGES.indexOf(b.E)+':'+sb+':'+(b.first?'a':'b'));
      if(N.kind==='x'){if(!ea||!eb)continue;const ai=[a.p.x+sa*a.p.nx*RD_HW,a.p.z+sa*a.p.nz*RD_HW],bi=[b.p.x+sb*b.p.nx*RD_HW,b.p.z+sb*b.p.nz*RD_HW];
        const mx=(ai[0]+bi[0])/2,mz=(ai[1]+bi[1])/2,ol=Math.hypot(mx-N.x,mz-N.z)||1,ox=(mx-N.x)/ol,oz=(mz-N.z)/ol;
        const c=add(mx+ox*1.6,mz+oz*1.6,y,ox,oz);G.E(ea,c,eb);G.walk.push(c);}
      else{const R=RB_RO+1.6;let tb=b.th;if(tb<=a.th)tb+=Math.PI*2;const t0=a.th+Math.asin(TF_W/R),t1=tb-Math.asin(TF_W/R);if(t1<=t0)continue;
        const m=Math.max(1,Math.round((t1-t0)*R/5));let prev=ea||null;
        for(let i=0;i<=m;i++){const t=t0+(t1-t0)*i/m,id=add(N.x+Math.cos(t)*R,N.z+Math.sin(t)*R,y,Math.cos(t),Math.sin(t));if(prev)G.E(prev,id);prev=id;G.walk.push(id);}
        if(eb)G.E(prev,eb);}}}
  // the zebras: walk node, the kerb, the road (marked with its crossing), the road, the kerb, the other walk node
  for(const Z of TW_ZEB){const side=sg=>{const st=strips.find(t=>t.E===Z.E&&t.sg===sg);const e=st&&st.ids.find(([s])=>Math.abs(s-Z.s)<0.01);return e&&e[1];};
    const wa=side(1),wb=side(-1);if(!wa||!wb)continue;const P=(l,y,zb)=>add(Z.x+Z.nx*l,Z.z+Z.nz*l,y,Z.tx,Z.tz,zb),yp=Z.y+RD_Y+PV_H,yr=Z.y+RD_Y;
    G.E(wa,P(RD_HW+0.2,yp),P(RD_HW-0.2,yr,Z),P(-RD_HW+0.2,yr,Z),P(-RD_HW-0.2,yp),wb);}
  // doors and shop windows: a node in front of each, joined to the nearest node of its street side
  const near=(B,x,z)=>{let best=null,bd=1e9;for(const st of strips)if(st.E===B.E&&st.sg===B.sg)for(const [,id] of st.ids){const q=G.nodes[G.id[id]],d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;best=id;}}return bd<12?best:null;};
  for(const B of TW_BLD){const at=(u,v)=>[B.x+u*B.c+v*B.s,B.z-u*B.s+v*B.c],dx=Math.max(-B.w/2+1.2,Math.min(B.w/2-1.2,B.door));
    const [x,z]=at(dx,B.d/2+0.7),w=near(B,x,z);if(!w)continue;const id=add(x,z,B.y0-0.02);G.E(id,w);
    if(B.shop){const pl=shopPlan(B),y=B.y0+SH_FLOOR,P=(u,v)=>[...shopW(B,u,v),y];  // a shop: in through the doorway to the counter or the shelves
      G.shops.push({B,node:id,way:[P(pl.door.u,pl.door.v),P(pl.mid.u,pl.mid.v)],spots:[{at:P(pl.spot.u,pl.spot.v),h:shopH(B,0,-1),jit:[B.c,-B.s]},...pl.browse.map(b=>({at:P(b.u-b.fu*0.4,b.v),h:shopH(B,b.fu,0),jit:[B.s,B.c]}))]});}
    else G.doors.push({node:id,in:[...at(dx,B.d/2-0.3),B.y0]});
    if(B.shop)for(const u of [-B.w/4,B.w/4])if(Math.abs(u-dx)>1.4){const [wx,wz]=at(u,B.d/2+0.9),w2=near(B,wx,wz);if(!w2)continue;const id2=add(wx,wz,B.y0-0.02);G.E(id2,w2);G.wins.push({node:id2,h:B.h});}}
  return G;}
// the shortest way from node a to node b (ids, after a): Dijkstra with a binary heap
function tfPath(G,a,b){const n=G.nodes.length,d=new Float64Array(n).fill(1e18),prev=new Int32Array(n).fill(-1),H=[];
  const push=(i,k)=>{H.push([k,i]);let j=H.length-1;while(j>0){const p=(j-1)>>1;if(H[p][0]<=H[j][0])break;[H[p],H[j]]=[H[j],H[p]];j=p;}};
  const pop=()=>{const t=H[0],e=H.pop();if(H.length){H[0]=e;let j=0;for(;;){const l=2*j+1,r=l+1;let m=j;if(l<H.length&&H[l][0]<H[m][0])m=l;if(r<H.length&&H[r][0]<H[m][0])m=r;if(m===j)break;[H[m],H[j]]=[H[j],H[m]];j=m;}}return t;};
  d[a]=0;push(a,0);while(H.length){const [k,u]=pop();if(k>d[u])continue;if(u===b)break;const [ux,uz]=G.nodes[u];
    for(const w of G.adj[u]){const [wx,wz]=G.nodes[w],nd=k+Math.hypot(wx-ux,wz-uz)+(G.zb[w]&&!G.zb[u]?12:0);if(nd<d[w]){d[w]=nd;prev[w]=u;push(w,nd);}}}  // (crossing a road costs a bit extra)
  const out=[];for(let v=b;v!==a&&v>=0;v=prev[v])out.push(v);return out.reverse();}
// may someone step onto crossing Z? Only if no car would reach it before it could stop comfortably
function tfZebOk(Z){
  if(Z.sigN&&cayWalkAt(Z.sigN,Z.arm)!=='w')return false;  // (at traffic lights: only on the walk signal, js/v2lights.js)
  for(const c of CAYT){if(!c.cay)continue;const q=c.obj.position;if(Math.abs(q.x-Z.x)>60||Math.abs(q.z-Z.z)>60)continue;
    if(onZeb(Z,q.x,q.z,c.T.hl+0.5))return false;if(c.v<0.5)continue;
    const sd=c.v*c.v/(2*3.2)+c.T.hl+2;for(let d=0;d<=sd;d+=1.5){cayAhead(c,d,_tz);if(onZeb(Z,_tz.x,_tz.z,0.8))return false;}}
  const pc=player.car;if(pc){const q=pc.obj.position,dx=Z.x-q.x,dz=Z.z-q.z,d=Math.hypot(dx,dz),v=Math.abs(pc.v||0);
    if(d<6||(d<40&&v>1.5&&(-Math.sin(pc.h)*dx-Math.cos(pc.h)*dz)>0.5*d))return false;}  // (your car coming at it)
  return true;}
const _tz={};
// walking from node a to node b, waiting at the kerb of each crossing on the way
function* tfGo(p,a,b){const G=TF.G,ids=tfPath(G,a,b);let seg=[];
  const pt=id=>{const q=G.nodes[id],[sx,sz]=G.side[id];return [q[0]+sx*p.lo,q[1]+sz*p.lo,q[2]];};
  for(const id of ids){const Z=G.zb[id];
    if(Z&&!p.zb){if(seg.length)yield {walk:seg};seg=[];const t0=performance.now(),q=G.nodes[id];  // (at the kerb, facing the road, till it's safe; after 25 s they go anyway)
      yield {crossing:Z,until:()=>{if(tfZebOk(Z)||performance.now()-t0>(Z.sigN?90000:25000)){Z.busy++;p.zb=Z;return true;}return false;},h:Math.atan2(-(q[0]-p.x),-(q[1]-p.z))};}
    seg.push(pt(id));
    if(!Z&&p.zb){yield {walk:seg};seg=[];p.zb.busy=Math.max(0,p.zb.busy-1);p.zb=null;}}
  if(seg.length)yield {walk:seg};}
// someone out and about: from a door (or where they are), to a few places, then in at a door
function* tfWalker(p,from,door){const G=TF.G;let node=from;
  if(door)yield {walk:[G.nodes[G.id[door]].slice()]};
  for(let k=1+(R0()*3|0);k>0;k--){
    const a=R0();
    if(a<0.5&&G.shops.length){const S=pick(G.shops,R0),sp=pick(S.spots,R0),j=(R0()-0.5)*1.2,at=[sp.at[0]+sp.jit[0]*j,sp.at[1]+sp.jit[1]*j,sp.at[2]];  // into a shop, to the counter or the shelves, and out again
      yield* tfGo(p,node,G.id[S.node]);node=G.id[S.node];yield {walk:S.way.map(q=>q.slice()).concat([at])};yield {wait:8+R0()*20,h:sp.h};
      yield {walk:S.way.slice().reverse().map(q=>q.slice()).concat([G.nodes[node].slice()])};}
    else if(a<0.7&&G.wins.length){const w=pick(G.wins,R0);yield* tfGo(p,node,G.id[w.node]);node=G.id[w.node];yield {wait:3+R0()*7,h:w.h};}
    else{const to=G.id[pick(G.walk,R0)];yield* tfGo(p,node,to);node=to;if(R0()<0.3)yield {wait:1+R0()*3};}}
  const d=pick(G.doors,R0);yield* tfGo(p,node,G.id[d.node]);yield {walk:[d.in.slice()]};}
function tfNew(x,z,y,from,door){if(TF.people.length>=TF_MAX)return null;
  const p={man:null,x,z,y,h:R0()*6.3,v:1.05+R0()*0.45,lo:(R0()-0.5)*1.1,gen:null,cmd:null,pose:'stand',hidden:false,zb:null};
  p.man=makePed(pick(SHIRTS,R0),pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0),hash2(p.lo*1e8,p.v*1e8));p.gen=tfWalker(p,from,door);TF.people.push(p);return p;}
const tfNear=F=>Math.hypot(F.x-TW_C[0],F.z-TW_C[1])<TW_R+220;
function tfClear(){for(const Z of TW_ZEB)Z.busy=0;TF.people.length=0;}
const tfWant=()=>Math.round((TF_DAY+(TF_NIGHT-TF_DAY)*night)*crowdK());
// arriving: people already about (somewhere along their way), then a minute of comings and goings
// most of them near you (TF_NEAR of the camera): the town is big, and they'd be thin on the ground spread right across it
const TF_NEAR=280,TF_FAR=380;
const tfNearPick=(L,at)=>{const c=camera.position;if(R0()<0.8){const N=L.filter(o=>{const [x,z]=at(o);return Math.abs(x-c.x)<TF_NEAR&&Math.abs(z-c.z)<TF_NEAR;});if(N.length)return pick(N,R0);}return pick(L,R0);};
function tfPopulate(){const G=TF.G;for(let i=0;i<tfWant();i++){const id=G.id[tfNearPick(G.walk,w=>G.nodes[G.id[w]])],[x,z,y]=G.nodes[id];tfNew(x,z,y,id,null);}
  for(let i=0;i<240;i++)tfTick(0.25);}
function tfTick(dt){const G=TF.G;TF.tNew-=dt;
  if(TF.tNew<=0){const short=TF.people.length<tfWant();TF.tNew=short?0.3+R0()*0.5:1.5+R0()*2.5;if(short&&G.doors.length){const d=tfNearPick(G.doors,o=>o.in),[x,z,y]=d.in;tfNew(x,z,y,G.id[d.node],d.node);}}  // (coming out of a door, most near you)
  // someone who's wandered far off, out of view, goes in (not on a crossing or talking): someone nearer comes out instead
  TF.tFar=(TF.tFar||0)-dt;if(TF.tFar<=0){TF.tFar=1;const c=camera.position;for(const p of TF.people)if(!p.zb&&!p.talk&&!p.hidden&&Math.hypot(p.x-c.x,p.z-c.z)>TF_FAR&&!inView(p.x,p.z))p.gone=true;}
  for(const p of TF.people){if(p.talk)continue;folkStep(p,dt);tfDodge(p);}  // (someone talking to you stays put: js/v2things.js)
  if(TF.people.some(p=>p.gone))TF.people=TF.people.filter(p=>{if(p.gone&&p.zb)p.zb.busy=Math.max(0,p.zb.busy-1);return !p.gone;});}
// a car coming at someone (yours, or one sliding after a crash): they jump aside, out of its way
function tfDodge(p){for(const c of [player.car,...CAYT]){if(!c)continue;const q=c.obj.position,v=Math.abs(c.v||0),dx=p.x-q.x,dz=p.z-q.z;
  if(v<2.5||Math.abs(dx)>8||Math.abs(dz)>8||Math.abs(p.y-q.y)>1.5)continue;
  const fx=-Math.sin(c.h),fz=-Math.cos(c.h),a=dx*fx+dz*fz,l=dx*fz-dz*fx,reach=c.T.hw+0.9;if(a<-c.T.hl||a>c.T.hl+v*0.6||Math.abs(l)>reach)continue;
  const sg=l>=0?1:-1,k=reach-Math.abs(l)+0.3;p.x+=fz*sg*k;p.z-=fx*sg*k;}}
// The routing graph has one waiting point per kerb. Keep those coordinates
// for signals, conversations and collision tests. Space the drawn bodies
// along the kerb, retaining their places when another walker leaves.
function spaceCrossings(people,dt){
  const occupied=new Map();
  for(const p of people){
    const Z=p.cmd?.crossing;
    if(!Z||p.hidden)continue;
    const side=(p.x-Z.x)*Z.nx+(p.z-Z.z)*Z.nz>0?1:-1;
    if(!occupied.has(Z))occupied.set(Z,[new Set(),new Set()]);
    const slots=occupied.get(Z)[side>0?0:1];
    if(p.place?.cmd!==p.cmd)p.place={cmd:p.cmd,slots,side};
    else{
      slots.add(p.place.slot);
      p.place.slots=slots;
    }
  }
  for(const p of people){
    const place=p.place;
    if(!place)continue;
    const {cmd,slots,side}=place,Z=cmd.crossing;
    if(cmd===p.cmd&&!p.hidden){
      if(place.slot===undefined){
        let i=0;
        while(slots.has(i))i++;
        place.slot=i;slots.add(i);
      }
      const along=[0,-.67,.67,-1.3,1.3][place.slot%5],back=.34+Math.floor(place.slot/5)*.65;
      const x=Z.x+Z.tx*along+Z.nx*side*(RD_HW+back),z=Z.z+Z.tz*along+Z.nz*side*(RD_HW+back);
      const y=twPave(x,z);
      if(y===null)continue;
      place.dx=x-p.x;place.dz=z-p.z;
      p.man.g.position.set(x,y,z);
      if(!p.talk)p.man.g.rotation.y=Math.atan2(side*Z.nx,side*Z.nz);
    }else if(p.zb===Z&&place.dx!==undefined){
      const fade=Math.exp(-dt*3);
      place.dx*=fade;place.dz*=fade;
      p.man.g.position.x+=place.dx;p.man.g.position.z+=place.dz;
    }else p.place=null;
  }
}
// Predict close passes from the route headings. Keep traffic reservations,
// conversations and the path planner on their original coordinates.
const lanes=new Map(),pairs=[],walkers=[];
function spaceWalkers(people,dt,trailGround){
  lanes.clear();pairs.length=0;walkers.length=0;
  for(const p of people){
    if(trailGround&&!p.R?.trail)continue;
    const g=p.man.g;
    if(!g.visible||p.hidden){p.avoid=null;continue;}
    const a=p.avoid??={dx:0,dz:0};
    a.p=p;a.x=g.position.x;a.z=g.position.z;
    a.y=g.position.y;
    if(trailGround)g.position.y-=p.man.bob||0;
    a.moving=trailGround?p.man.pace>0:p.pose==='walk'&&!p.talk&&!p.cmd?.crossing;
    a.vx=a.moving?-Math.sin(p.h)*p.v:0;
    a.vz=a.moving?-Math.cos(p.h)*p.v:0;
    a.goalX=a.goalZ=0;
    walkers.push(a);
    // Four metres covers two approaching walkers over the look-ahead.
    const key=Math.floor(a.x/4)*65536+Math.floor(a.z/4);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      for(let b=lanes.get(key+i*65536+j);b;b=b.next){
        if(!a.moving&&!b.moving||Math.abs(g.position.y-b.p.man.g.position.y)>.45)continue;
        const x=a.x-b.x,z=a.z-b.z;
        if(x*x+z*z>16)continue;
        pairs.push(a,b);
        const vx=a.vx-b.vx,vz=a.vz-b.vz,v2=vx*vx+vz*vz;
        if(v2<.001)continue;
        const time=-(x*vx+z*vz)/v2;
        if(time<0||time>.95)continue;
        const length=Math.sqrt(v2),nx=vz/length,nz=-vx/length;
        const side=x*nx+z*nz,gap=.81-Math.abs(side);
        if(gap<=0)continue;
        const offset=(side<-.001?-1:1)*gap*clamp((.95-time)/.55,0,1)*(a.moving&&b.moving?.5:1);
        a.goalX+=nx*offset;a.goalZ+=nz*offset;
        b.goalX-=nx*offset;b.goalZ-=nz*offset;
      }
    }
    a.next=lanes.get(key);lanes.set(key,a);
  }
  function shift(a,dx,dz){
    if(!a.moving)return false;
    const l=Math.hypot(dx,dz);
    const limit=trailGround?.53:.88;
    if(l>limit){dx*=limit/l;dz*=limit/l;}
    const x=a.x+dx,z=a.z+dz,p=a.p;
    if(trailGround){
      const y=p.man.g.position.y;
      if(Math.abs(trailGround(x,z,y)-y)>.26)return false;
    }else if(!p.zb||!onZeb(p.zb,x,z,-.04)){
      const y=twPave(x,z);
      if(y===null||Math.abs(y-p.y)>.22)return false;
    }
    a.dx=dx;a.dz=dz;
    return true;
  }
  const k=1-Math.exp(-dt*10);
  for(const a of walkers){
    if(!a.moving){a.dx=a.dz=0;continue;}
    const x=a.dx+k*(a.goalX-a.dx),z=a.dz+k*(a.goalZ-a.dz);
    if(x*x+z*z<1e-7||!shift(a,x,z))a.dx=a.dz=0;
  }
  // Account for stationary queues, parallel paths and late arrivals. If
  // the kerb blocks one sidestep, let the other walker take the extra room.
  for(let pass=0;pass<3;pass++)for(let i=0;i<pairs.length;i+=2){
    const a=pairs[i],b=pairs[i+1];
    const x=a.x+a.dx-b.x-b.dx,z=a.z+a.dz-b.z-b.dz;
    const d=Math.hypot(x,z);
    if(d>=.7)continue;
    const heading=a.moving?a.p.h:b.p.h;
    const nx=d>.0001?x/d:Math.cos(heading),nz=d>.0001?z/d:-Math.sin(heading);
    const gap=.7-d;
    const share=a.moving&&b.moving?.5:1;
    const ok=shift(a,a.dx+nx*gap*share,a.dz+nz*gap*share);
    const other=ok?share:1;
    if(!shift(b,b.dx-nx*gap*other,b.dz-nz*gap*other)&&ok&&share<1)
      shift(a,a.dx+nx*gap*share,a.dz+nz*gap*share);
  }
  for(const a of walkers){
    if(!a.dx&&!a.dz)continue;
    const pos=a.p.man.g.position;
    pos.x+=a.dx;pos.z+=a.dz;
    if(trailGround)pos.y=trailGround(pos.x,pos.z,pos.y);
    else if(!a.p.zb)pos.y=twPave(pos.x,pos.z);
  }
}
function updateTownFolk(dt){const F=focus(),on=tfNear(F);
  updateShopFolk(dt,camera.position.x,camera.position.z);  // (the staff and seated customers in the shops near you: js/v2shops.js)
  if(!TF.crowd)TF.crowd=makeCrowd(TF_MAX);
  if(on!==TF.on){TF.on=on;tfClear();if(on){if(!TF.G)TF.G=tfMap();tfPopulate();}}
  if(on)tfTick(Math.min(dt,0.1));
  const c=camera.position;for(const p of TF.people){const m=p.man;m.g.position.set(p.x,p.y,p.z);m.g.rotation.y=p.h;m.g.visible=!p.hidden&&Math.abs(p.x-c.x)<TF_DRAW&&Math.abs(p.z-c.z)<TF_DRAW;if(p.pose!=='walk')standPose(m);}
  if(detailed('npc')){
    spaceCrossings(TF.people,dt);
    spaceWalkers(TF.people,dt);
  }
  drawCrowd(TF.crowd,TF.people);for(const o of Object.values(TF.crowd))o.visible=o.count>0;}
// you can't walk through them (js/player.js)
function townFolkPush(t,y){if(!TF.on)return;for(const q of TF.people){if(q.hidden||Math.abs(q.y-y)>1.5)continue;const dx=t.x-q.x,dz=t.z-q.z,d=Math.hypot(dx,dz);
  if(d<0.72&&d>1e-4){t.x+=dx/d*(0.72-d);t.z+=dz/d*(0.72-d);}}}
export {TF_MAX,TF_W,TF_DAY,TF_NIGHT,TF_DRAW,crowdK,TF,tfMap,tfPath,tfZebOk,_tz,tfGo,tfWalker,tfNew,tfNear,tfClear,
  tfWant,tfPopulate,tfTick,spaceCrossings,spaceWalkers,updateTownFolk,townFolkPush,tfDodge,TF_NEAR,TF_FAR,tfNearPick};

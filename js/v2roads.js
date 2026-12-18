import {hireKiosk} from './shopfront.js';
import {gardenBed,palmCrown} from './islandgarden.js';
import {detailed} from './visuals.js';
import {hangingBasket,harbourLamp} from './townart.js';
/* ---------- world v2: Sunset Cay's roads ---------- */
import * as THREE from 'three';
import {CAR_COLS,CH,GREENS,clamp,hash2,pick,rng} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {REFL_LAYER} from './renderer.js';
import {leafTree,posRand,solidUp} from './world.js';
import {SEA_Y} from './coast.js';
import {drainGrate,manholeCover} from './details.js';
import {oBoxMake} from './collision.js';
import {makeCar,pickCarType,placeCar} from './cars.js';
import {signText} from './depots.js';
import {terFar,terFarMat} from './terrain.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {SD_PAINT,SD_ROAD,sdPave} from './surface.js';
import {MINI_R,v2Dist,v2H,v2Hn,v2Hn0,v2Wrap} from './v2.js';
import {F_CORAL,TW_C,TW_R,TW_ZEB,twFrame,tunFlat,tunStrip} from './index.js';  // (files loaded later: index.js runs every module in order)
// The cay's roads are a network, not a grid: nodes (a roundabout, junctions, road ends) joined by curved roads
// (RD_EDGES, each a list of points every RD_STEP m along its middle, with a height at each). So far:
//   - the coast road, all the way round about RD_LOOP m inland (the island's outline offset inward, smoothed),
//   - the jetty road from the ferry jetty to the roundabout on the coast road (west),
//   - the hill road across the middle to the east coast, with a crossroads half way (roads north and south to
//     the coast road).
// Heights: each road follows the ground smoothed and held to RD_GRADE, ending level with its nodes. The ground is
// levelled to the road for RD_FLAT beyond its edges and then banked back to the natural ground (v2Flatten, used by
// v2H in js/v2.js), so the 5 m ground grid never pokes through. The car hire lot by the jetty is a pad levelled the
// same way (RD_PADS). Each tile draws the stretches whose middle falls in it (rdDraw, from v2Chunk): asphalt, edge
// lines, a dashed centre line, give-way lines on minor roads, junctions as discs, the roundabout with its island,
// lamps near the jetty. You can drive them; traffic comes next (docs/world-v2-plan.md, step 3).
const RD_HW=3.6,RD_FLAT=6,RD_GRADE=0.08,RD_STEP=2,RD_LOOP=140;  // half width, level verge, steepest grade, sample spacing, coast road inland
const RB_RO=20,RB_RI=11.5,RD_JT=6.5,RD_RT=11;  // the roundabout's outer and island radius; how far back from a junction's middle its roads stop; a turning circle's radius
const RD_Y=0.12;  // the asphalt above the levelled ground (a margin: the ground's 5 m grid can rise a centimetre or two near a junction)
const RD_ASPH=0x4a4d52,RD_LINE=0xeeeeea;
const BR_Y=6.7,BR_GRADE=0.06,BR_SHORE=6,BR_W=RD_HW+1.5,BR_FILL=[8,33];  // (a bridge's deck: its height (7.5 m over the sea), ramps, how far ashore it stays up, half width (a walkway each side), where the embankment under its ramps begins and is full (m from the coast))
// a smooth line through points (Catmull-Rom; closed: a loop), resampled every RD_STEP m
function rdSpline(cp,closed){
  const n=cp.length,P=i=>closed?cp[(i+n)%n]:cp[clamp(i,0,n-1)],raw=[];
  for(let i=0;i<(closed?n:n-1);i++){const p0=P(i-1),p1=P(i),p2=P(i+1),p3=P(i+2),m=Math.max(2,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/1));
    for(let j=0;j<m;j++){const t=j/m,t2=t*t,t3=t2*t,f=(a,b,c,d)=>0.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);raw.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);}}
  raw.push(closed?raw[0]:cp[n-1]);
  const out=[raw[0]];let acc=0;
  for(let i=1;i<raw.length;i++){const a=raw[i-1],b=raw[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);let u=RD_STEP-acc;
    while(u<=l){out.push([a[0]+(b[0]-a[0])*u/l,a[1]+(b[1]-a[1])*u/l]);u+=RD_STEP;}acc=l-(u-RD_STEP);}
  if(!closed&&Math.hypot(out[out.length-1][0]-raw[raw.length-1][0],out[out.length-1][1]-raw[raw.length-1][1])>0.3)out.push(raw[raw.length-1]);
  return out;}
// the coast road: a loop about RD_LOOP m inland, laid by hand (an offset of the outline kinked where it rounded the
// bays); it cuts behind the cove rather than round it. rdCheck (console) reports how close it comes to the sea
const RD_RING_CP=[[14100,-2780],[14520,-2905],[15060,-2810],[15540,-2610],[15760,-2230],[15715,-1730],[15420,-1660],[15050,-1660],
  [14720,-1480],[14560,-1150],[14280,-1040],[13960,-1250],[13790,-1680],[13840,-2350]];
const RD_RING=rdSpline(RD_RING_CP,true);
const ringAt=(x,z)=>{let bi=0,bd=1e18;RD_RING.forEach(([a,b],i)=>{const d=(a-x)**2+(b-z)**2;if(d<bd){bd=d;bi=i;}});return bi;};
// the nodes: kind 'rb' (roundabout), 'x' (a junction), 'turn' (a turning circle at a road's end); on the coast road where noted
// Coral Key's ring road (Coral Drive) is an oval round the island's middle: centre, half widths x and z; ckE(angle)
// a point on it (angle in degrees: 270 its north side, 90 its south)
const CK_O=[15070,-340,370,185],ckE=a=>[CK_O[0]+CK_O[2]*Math.cos(a*Math.PI/180),CK_O[1]+CK_O[3]*Math.sin(a*Math.PI/180)];
const CK_CS=ckE(43),CK_CP=(()=>{const t=43*Math.PI/180,nx=Math.cos(t)/CK_O[2],nz=Math.sin(t)/CK_O[3],l=Math.hypot(nx,nz);return [CK_CS[0]+nx/l*80,CK_CS[1]+nz/l*80];})();
const RD_NODES={jt:{x:13692,z:-1700,kind:'turn'},w:{ring:[13830,-1700],kind:'rb'},j:{x:14800,z:-2100,kind:'x'},
  e:{ring:[15720,-2050],kind:'x'},n:{ring:[14750,-2900],kind:'x'},s:{ring:[14960,-1650],kind:'x'},
  a:{x:13990,z:-1760,kind:'x',sig:true},b:{ring:[13795,-1960],kind:'x'},c:{ring:[13850,-1460],kind:'x'},
  cb:{ring:[14560,-1150],kind:'x',sig:true},ab:{ring:[14100,-2780],kind:'x'},wb:{ring:[15715,-1730],kind:'x'},  // (where the bridges to the other Sunset Islands leave the coast road)
  d:{x:14150,z:-1820,kind:'x',sig:true},f:{x:14130,z:-2010,kind:'x'},g:{x:14130,z:-1580,kind:'x'},h:{ring:[13960,-1250],kind:'x'},k:{ring:[13818,-2130],kind:'x'},  // (the town's new streets east of a: d on the Hill Road, f to the north, g to the south)
  ck:{x:ckE(223)[0],z:ckE(223)[1],kind:'x'},cs:{x:CK_CS[0],z:CK_CS[1],kind:'x'},cp:{x:CK_CP[0],z:CK_CP[1],kind:'turn'},az:{x:14000,z:-3700,kind:'x'},aw:{x:13580,z:-3825,kind:'turn'},an:{x:14060,z:-4095,kind:'turn'},ae:{x:14300,z:-3665,kind:'turn'},wd:{x:16760,z:-1740,kind:'turn'}};  // (and where they end for now: on Coral Key the ring road (ck, where the bridge meets it; cs, Point Road out to the turning circle cp), on Azure Isle and Wildwood Island)  // (a, b, c: the harbour town's crossroads and the ends of its streets on the coast road)
for(const [id,N] of Object.entries(RD_NODES)){N.id=id;if(N.ring){N.ri=ringAt(...N.ring);[N.x,N.z]=RD_RING[N.ri];}
  N.y=0;let k=0;for(let a=0;a<8;a++)for(const r of [0,8,16]){N.y+=v2Hn(N.x+Math.cos(a)*r,N.z+Math.sin(a)*r);k++;}N.y=Math.max(0.5,N.y/k);}
// the roads: [from, to, points between, minor (give way at its ends)]; the coast road is cut at its nodes
const RD_EDGES=[];
{const ids=Object.values(RD_NODES).filter(N=>N.ring).sort((a,b)=>a.ri-b.ri),n=RD_RING.length-1;
  ids.forEach((A,i)=>{const B=ids[(i+1)%ids.length],pts=[];for(let k=A.ri;k!==B.ri;k=(k+1)%n)pts.push(RD_RING[k]);pts.push(RD_RING[B.ri]);RD_EDGES.push({a:A,b:B,pts,minor:false,name:'Coast Road'});});
  const N=RD_NODES,road=(a,b,via,minor,name)=>RD_EDGES.push({a:N[a],b:N[b],pts:rdSpline([[N[a].x,N[a].z],...via,[N[b].x,N[b].z]],false),minor,name});
  road('jt','w',[[13750,-1702]],false,'Jetty Road');
  for(const E of RD_EDGES)E.ring=E.name==='Coast Road';
  road('w','a',[],false,'Hill Road');road('a','d',[],false,'Hill Road');road('d','j',[[14480,-2050]],false,'Hill Road');
  road('a','b',[[13955,-1855],[13880,-1945]],true,'Market Street');road('c','a',[[13940,-1490],[14010,-1580],[14025,-1665]],true,'Harbour Lane');road('j','e',[[14950,-2070],[15100,-2070],[15250,-2070],[15400,-2070],[15550,-2070]],false,'Hill Road');RD_EDGES[RD_EDGES.length-1].tun=true;  // (straight through Sunset Ridge in the Ridge Tunnel: js/v2tunnel.js)
  road('j','n',[[14760,-2450]],true,'North Lane');road('j','s',[[14880,-1880]],true,'Cove Lane');
  // the town's new streets: North Road and Palm Avenue across the Hill Road at d; Church Street west from f to the coast road at k (square on: from b it left beside Market Street in a narrow wedge)
  // and Azure Road north to the Azure Bridge; Sea View Road from g to the coast road and Garden Road to the Coral Bridge
  road('d','f',[],false,'North Road');road('d','g',[[14140,-1700]],false,'Palm Avenue');road('k','f',[[13960,-2085]],false,'Church Street');
  road('f','ab',[[14140,-2350],[14120,-2600]],false,'Azure Road');road('g','h',[[14060,-1400]],false,'Sea View Road');road('g','cb',[[14300,-1450],[14450,-1300]],false,'Garden Road');
  // the bridges to the other islands (BR_Y over the water, js/v2roads.js below)
  for(const [a,b,via,name] of [['cb','ck',[[14600,-950],[14700,-650]],'Coral Bridge'],['ab','az',[[14060,-3000],[14020,-3300]],'Azure Bridge'],['wb','wd',[[15900,-1700],[16200,-1620]],'Wildwood Bridge']]){
    road(a,b,via,false,name);RD_EDGES[RD_EDGES.length-1].bridge=true;}
  // Coral Key: Coral Drive round the island in two halves (north and south of ck - cs), Point Road out to the point
  const arc=(a0,a1)=>{const o=[];for(let a=a0+15;a<a1-7;a+=15)o.push(ckE(a));return o;};
  road('ck','cs',arc(223,403),false,'Coral Drive');road('cs','ck',arc(43,223),false,'Coral Drive');road('cs','cp',[],false,'Point Road');
  // Azure Isle: the bridge ends at a crossroads (az); a road to each resort's gate (js/v2azure.js), Bay Road past the helipad
  road('az','aw',[[13800,-3745]],true,'Lagoon Road');road('az','an',[[14025,-3900]],false,'Bay Road');road('az','ae',[[14150,-3700]],true,'Cove Road');}
// the roads meeting at each node, and who gives way there: at a junction, a minor road, or (where the coast road
// runs through) any road that isn't the coast road (class 0 gives way to class 1); at a roundabout or turning circle,
// everyone coming in gives way to those already going round
for(const N of Object.values(RD_NODES))N.edges=RD_EDGES.filter(E=>E.a===N||E.b===N);
const rdClass=(E,N)=>N.kind!=='x'||E.minor?0:N.edges.some(e=>e.ring)?(E.ring?1:0):1;
// heights: the natural ground along it, smoothed, held to the steepest grade, and level with its nodes from where it
// meets them (the edge of a junction or the roundabout's ring: t0, t1) to their middles
for(const E of RD_EDGES){const P=E.pts,n=P.length;let y=P.map(([x,z])=>Math.max(0.5,(E.tun?v2Hn0:v2Hn)(x,z)));  // (a road through a tunnel: the ground without the hill over it)
  E.len=(n-1)*RD_STEP;
  const trim=N=>N.kind==='rb'?Math.sqrt(RB_RO*RB_RO-RD_HW*RD_HW):N.kind==='turn'?Math.sqrt(RD_RT*RD_RT-RD_HW*RD_HW):N.kind==='x'?RD_JT:0;E.t0=trim(E.a);E.t1=E.len-trim(E.b);
  for(let pass=0;pass<3;pass++){const w=12,o=y.slice();for(let i=0;i<n;i++){let s=0,c=0;for(let j=Math.max(0,i-w);j<=Math.min(n-1,i+w);j++){s+=o[j];c++;}y[i]=s/c;}}
  const ia=Math.ceil(E.t0/RD_STEP),ib=Math.floor(E.t1/RD_STEP);
  for(let i=0;i<n;i++){const ka=clamp(1-(i-ia)*RD_STEP/60,0,1),kb=clamp(1-(ib-i)*RD_STEP/60,0,1);y[i]+=(E.a.y-y[i])*ka*(1-kb)+(E.b.y-y[i])*kb*(1-ka);}
  // held to the grade: inside the band it can reach both ends from (lo/hi), never steeper than RD_GRADE from one point to the next
  const g=RD_GRADE*RD_STEP,lo=i=>Math.max(E.a.y-g*(i-ia),E.b.y-g*(ib-i)),hi=i=>Math.min(E.a.y+g*(i-ia),E.b.y+g*(ib-i));
  for(let i=0;i<n;i++)y[i]=i<=ia?E.a.y:i>=ib?E.b.y:clamp(y[i],Math.max(lo(i),y[i-1]-g),Math.min(hi(i),y[i-1]+g));
  // a bridge: over the water (and BR_SHORE m either side) its deck is at BR_Y, ramps at BR_GRADE down to the road as it
  // was; E.deck[i]: the road is up on the deck there (well above the natural ground or over the sea)
  if(E.bridge){const over=P.map(([x,z])=>v2Dist(x,z)<BR_SHORE);let last=-1e9;const sd=new Array(n).fill(1e9);
    for(let i=0;i<n;i++){if(over[i])last=i;sd[i]=(i-last)*RD_STEP;}last=1e9;for(let i=n-1;i>=0;i--){if(over[i])last=i;sd[i]=Math.min(sd[i],(last-i)*RD_STEP);}
    for(let i=0;i<n;i++)y[i]=Math.max(y[i],BR_Y-BR_GRADE*sd[i]);
    E.deck=P.map(([x,z],i)=>over[i]||y[i]-Math.max(v2Hn(x,z),SEA_Y)>1.2);}
  E.y=y;
  E.nrm=P.map((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(n-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return [-dz/l,dx/l];});}  // (the right of the way it runs)
// pads beside a road (the car hire lot and its driveway): x0, z0, x1, z1; each point is as high as the road nearest it
// (padY: its own road's, `road`), so a pad slopes with the road beside it and the ground meets both at the same height; one with a name
// gets bays, a kiosk with the name in lights and cars to hire
const RD_PADS=[{x0:13700,z0:-1740,x1:13748,z1:-1712,road:'Jetty Road',name:'CAY CAR HIRE'},{x0:13717,z0:-1713,x1:13727,z1:-1703,road:'Jetty Road'}];  // (the lot, and its driveway to the road)

/* finding the nearest road: a grid of 32 m cells, each listing the pieces of road whose levelling can reach it */
const RD_CELL=32,RD_REACH=RD_HW+RD_FLAT+40,RD_GRID=new Map();
function rdIndex(){for(const E of RD_EDGES)for(let i=0;i+1<E.pts.length;i++){const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1];
  for(let gx=Math.floor((Math.min(ax,bx)-RD_REACH)/RD_CELL);gx<=Math.floor((Math.max(ax,bx)+RD_REACH)/RD_CELL);gx++)
    for(let gz=Math.floor((Math.min(az,bz)-RD_REACH)/RD_CELL);gz<=Math.floor((Math.max(az,bz)+RD_REACH)/RD_CELL);gz++){const k=gx+','+gz;let L=RD_GRID.get(k);if(!L)RD_GRID.set(k,L=[]);L.push([E,i]);}}}
// the nearest road middle (or a node's disc, or a pad) to (x, z): {d: metres from its middle line (0 inside a disc or pad), y: its height}
function rdNearRaw(x,z){
  let best=null,bd=1e9;
  const L=RD_GRID.get(Math.floor(x/RD_CELL)+','+Math.floor(z/RD_CELL));
  if(L)for(const [E,i] of L){const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(ax+dx*t-x,az+dz*t-z);
    if(d<bd){bd=d;best={d,y:E.y[i]+(E.y[i+1]-E.y[i])*t,E,i,t,s:(i+t)*RD_STEP};}}
  for(const N of Object.values(RD_NODES)){const r=N.kind==='rb'?RB_RO-RD_HW:N.kind==='turn'?RD_RT-RD_HW:N.kind==='x'?RD_JT-RD_HW:0,d=Math.max(0,Math.hypot(x-N.x,z-N.z)-r);if(d<bd){bd=d;best={d,y:N.y,N};}}
  for(const D of RD_PADS){const d=Math.hypot(Math.max(D.x0-x,0,x-D.x1),Math.max(D.z0-z,0,z-D.z1));if(d<bd){bd=d;best={d,y:padY(D,x,z),D};}}
  return best;}
rdIndex();
// the height of the middle of the road nearest (x, z) (roads only), and of a pad at (x, z): the road nearest the point of it there
function rdEdgeY(x,z,name){let bd=1e9,y=0.6;const L=RD_GRID.get(Math.floor(x/RD_CELL)+','+Math.floor(z/RD_CELL));
  if(L)for(const [E,i] of L){if(name&&E.name!==name)continue;const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(ax+dx*t-x,az+dz*t-z);
    if(d<bd){bd=d;y=E.y[i]+(E.y[i+1]-E.y[i])*t;}}return y;}
const padY=(D,x,z)=>rdEdgeY(clamp(x,D.x0,D.x1),clamp(z,D.z0,D.z1),D.road);
const rdNear=(x,z)=>{[x,z]=v2Wrap(x,z);return rdNearRaw(x,z);};
// the ground levelled to the roads: flat RD_FLAT beyond the road's edge, then a bank back to the natural ground h
// (over the tunnel: the hill, js/v2tunnel.js)
function v2Flatten(x,z,h){const r=rdNear(x,z);if(!r)return h;if(r.E&&r.E.tun){const t=tunFlat(r,h);if(t!==null)return t;}const f=RD_HW+RD_FLAT,w=Math.max(4,Math.abs(h-r.y)*2.2);
  const g=r.d<=f?r.y:r.d>=f+w?h:r.y+(h-r.y)*(r.d-f)/w;
  if(r.E&&r.E.bridge&&g>h){const k=clamp((v2Dist(x,z)-BR_FILL[0])/(BR_FILL[1]-BR_FILL[0]),0,1);return h+(g-h)*k;}  // (under a bridge's ramps the embankment stops short of the shore: the deck goes on over it, js/v2roads.js)
  return g;}
// the asphalt's height at (x, z) if it's on a road, a junction, the roundabout's ring or a pad, else null
function rdSurf(x,z,y){const r=rdNear(x,z);if(!r)return null;
  if(r.N&&r.N.kind==='rb'){const d=Math.hypot(x-r.N.x,z-r.N.z);return d<RB_RI?null:d<RB_RO?r.y+RD_Y:null;}
  const dk=r.E&&r.E.deck&&r.E.deck[r.i];if(dk&&y!==undefined&&r.y+RD_Y>y+1.2)return null;  // (under a bridge's deck: not on it)
  return r.d<(r.E?(dk?BR_W-0.15:RD_HW+0.3):r.N?RD_HW:0.01)?r.y+RD_Y:null;}  // (a junction or turning circle: out to its edge; a bridge's deck: its walkways too)  // (a junction or turning circle: out to its edge)
const rdClear=(x,z,m)=>{const r=rdNear(x,z);return !r||r.d>RD_HW+m;};  // (for trees and the like)

/* drawing: each tile draws the stretches whose middle is in it, the nodes in it, and pads */
const RD_TILES=new Map();
for(const E of RD_EDGES){let cur=null;for(let i=0;i+1<E.pts.length;i++){const mx=(E.pts[i][0]+E.pts[i+1][0])/2,mz=(E.pts[i][1]+E.pts[i+1][1])/2,key=Math.floor(mx/CH)+','+Math.floor(mz/CH);
  if(!cur||cur.key!==key){cur={key,E,i0:i,i1:i};let L=RD_TILES.get(key);if(!L)RD_TILES.set(key,L=[]);L.push(cur);}cur.i1=i;}}
function rdDraw(k,cx,cz){
  const P=k.P,G=k.G,X=k.ox,Z=k.oz,key=wrapCX(cx)+','+wrapCZ(cz),wx=(wrapCX(cx)-cx)*CH,wz=(wrapCZ(cz)-cz)*CH;  // (wx, wz: this copy of the world)
  const v=(x,y,z)=>[x-wx-X,y,z-wz-Z];
  // (m: each corner's mark for the surface detail, js/surface.js: where across the road it is; lines are marked as paint)
  const fq=(q,col,m,pv)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],n=q[(i+1)%4];a+=p[0]*n[2]-n[0]*p[2];}if(col===RD_LINE)P.uvy=SD_PAINT;P.quad(a>0?q.reverse():q,[0,1,0],col);P.uvy=undefined;
    if(m){const u=P.uv,n=u.length;if(a>0)m.reverse();for(let i=0;i<4;i++)u[n-7+i*2]=m[i];}
    if(pv){if(a>0)pv.reverse();sdPave(P,pv);}};  // (pv: paving, each corner's place along and across it)  // (faces up: corners anticlockwise seen from above)
  const strip=(E,i,o0,o1,y,col,m0,m1,pv)=>{const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],[na,ma]=E.nrm[i],[nb,mb]=E.nrm[i+1],ya=E.y[i]+y,yb=E.y[i+1]+y;
    fq([v(ax+na*o0,ya,az+ma*o0),v(ax+na*o1,ya,az+ma*o1),v(bx+nb*o1,yb,bz+mb*o1),v(bx+nb*o0,yb,bz+mb*o0)],col,m0&&[m0,m1,m1,m0],pv&&[[i*RD_STEP,0.04],[i*RD_STEP,0.96],[(i+1)*RD_STEP,0.96],[(i+1)*RD_STEP,0.04]]);};
  for(const S of RD_TILES.get(key)||[]){const E=S.E;
    for(let i=S.i0;i<=S.i1;i++){const s=i*RD_STEP;if(s+RD_STEP<=E.t0||s>=E.t1)continue;
      if(E.tun&&tunStrip(E,i))continue;  // (in the tunnel its own floor is drawn: js/v2tunnel.js)
      strip(E,i,RD_HW,-RD_HW,RD_Y,RD_ASPH,SD_ROAD[1],SD_ROAD[0]);
      // a manhole cover in a lane every 90 m or so, and in the town drain gratings by the kerb every 40 m (js/details.js)
      if(s>E.t0+8&&s<E.t1-8&&!(E.deck&&(E.deck[i]||E.deck[i+1]))){const [px,pz]=E.pts[i],[nx,nz]=E.nrm[i],dx=E.pts[i+1][0]-px,dz=E.pts[i+1][1]-pz,l=Math.hypot(dx,dz),gr=(E.y[i+1]-E.y[i])/l,y=(E.y[i]+E.y[i+1])/2+RD_Y+0.01;
        const put=(f,o)=>{const [x,,z]=v(px+dx/2+nx*o,0,pz+dz/2+nz*o);f(P,x,y,z,dx/l,dz/l,gr);},zeb=TW_ZEB.some(Z=>Z.E===E&&Math.abs(Z.s-s-RD_STEP/2)<4);
        if(!zeb&&posRand(px,pz,41)<0.022)put(manholeCover,posRand(px,pz,42)<0.5?1.8:-1.8);
        if(!zeb&&i%20===7&&Math.hypot(px-TW_C[0],pz-TW_C[1])<TW_R)for(const o of [-1,1])put(drainGrate,o*(RD_HW-0.74));}
      if(E.deck&&(E.deck[i]||E.deck[i+1]))brDeck(k,E,i,v,fq,strip);  // (up on a bridge: its deck, walkways, parapets, piers, lamps)
      // (no lines across a zebra crossing: js/v2town.js)
      if(s>E.t0+3&&s<E.t1-3&&!TW_ZEB.some(Z=>Z.E===E&&Math.abs(Z.s-s-RD_STEP/2)<2.6)){strip(E,i,RD_HW-0.25,RD_HW-0.4,RD_Y+0.012,RD_LINE);strip(E,i,-RD_HW+0.4,-RD_HW+0.25,RD_Y+0.012,RD_LINE);
        if(s%9<3)strip(E,i,0.07,-0.07,RD_Y+0.012,RD_LINE);}
      // give way: a dashed double line across the lane coming in, where this road gives way (rdClass) or meets a roundabout
      for(const [t,dir,N,side] of [[E.t0,1,E.a,-1],[E.t1,-1,E.b,1]])if((N.kind==='rb'||N.kind==='x'&&!N.sig&&!rdClass(E,N))&&Math.abs(s+RD_STEP/2-t-dir*1.2)<RD_STEP/2){
        const j=i,[px,pz]=E.pts[j],[nx,nz]=E.nrm[j],dx=E.pts[j+1][0]-px,dz=E.pts[j+1][1]-pz,l=Math.hypot(dx,dz),y=E.y[j]+RD_Y+0.014;
        for(let a=side>0?0.2:-RD_HW+0.4;a<(side>0?RD_HW-0.4:-0.2);a+=0.9)for(const off of [0,0.45]){const cx0=px+nx*a+dx/l*off*dir,cz0=pz+nz*a+dz/l*off*dir;
          fq([v(cx0,y,cz0),v(cx0+nx*0.5,y,cz0+nz*0.5),v(cx0+nx*0.5+dx/l*0.2,y,cz0+nz*0.5+dz/l*0.2),v(cx0+dx/l*0.2,y,cz0+dz/l*0.2)],RD_LINE);}}}}
  // nodes in this tile
  for(const N of Object.values(RD_NODES)){if(Math.floor(N.x/CH)+','+Math.floor(N.z/CH)!==key)continue;
    const disc=(r0,r1,y,col,seg=40)=>{for(let a=0;a<seg;a++){const t0=a/seg*Math.PI*2,t1=(a+1)/seg*Math.PI*2,c0=Math.cos(t0),s0=Math.sin(t0),c1=Math.cos(t1),s1=Math.sin(t1);
      fq([v(N.x+c0*r1,y,N.z+s0*r1),v(N.x+c1*r1,y,N.z+s1*r1),v(N.x+c1*r0,y,N.z+s1*r0),v(N.x+c0*r0,y,N.z+s0*r0)],col);}};
    // a junction: the corners of every road's end round its middle, joined up (so the mouths meet the roads exactly)
    if(N.kind==='x'){const cs=[];for(const E of RD_EDGES)for(const [end,t] of [[E.a,E.t0],[E.b,E.t1]])if(end===N){const i=clamp(Math.round(t/RD_STEP),0,E.pts.length-1),[px,pz]=E.pts[i],[nx,nz]=E.nrm[i];
        for(const s of [-1,1])cs.push([px+nx*s*RD_HW,pz+nz*s*RD_HW]);}
      cs.sort((a,b)=>Math.atan2(a[1]-N.z,a[0]-N.x)-Math.atan2(b[1]-N.z,b[0]-N.x));const y=N.y+RD_Y;
      for(let i=0;i<cs.length;i++){const a=cs[i],b=cs[(i+1)%cs.length];fq([v(N.x,y,N.z),v(a[0],y,a[1]),v(b[0],y,b[1]),v(b[0],y,b[1])],RD_ASPH);}}
    if(N.kind==='turn'){disc(0,RD_RT,N.y+RD_Y-0.01,RD_ASPH,36);disc(RD_RT-0.4,RD_RT-0.25,N.y+RD_Y+0.004,RD_LINE,36);}
    if(N.kind==='rb'){disc(RB_RI,RB_RO,N.y+RD_Y-0.01,RD_ASPH,48);disc(RB_RO-0.4,RB_RO-0.25,N.y+RD_Y+0.004,RD_LINE,48);
      // the island: a kerb, grass, trees and flowers; solid (a plus of boxes, near enough a circle)
      const [lx,,lz]=v(N.x,0,N.z);P.cyl(lx,N.y-0.3,lz,RB_RI,0.62,0xc9c4b8,40);P.cyl(lx,N.y+0.32,lz,RB_RI-0.3,0.02,0x6aab4f,40);
      for(let a=0;a<5;a++){const t=a/5*Math.PI*2+0.4,r=a?RB_RI*0.55:0;const x=lx+Math.cos(t)*r,z=lz+Math.sin(t)*r;
        if(detailed('vegetation')){
          palmCrown(P,k.V,x,N.y+.3,z,a?5.3+a*.62:10.6,71*a+12);
          for(let j=0;j<6;j++)gardenBed(k.V,x+1.09*Math.cos(j),N.y+.31,z+1.09*Math.sin(j),1.26,j*17+a,j%3===0);
        }else leafTree(P,x,N.y+.3,z,a?.8:1.3,GREENS[a%GREENS.length]);}
      if(detailed('vegetation')){
        for(let i=0;i<74;i++){
          const t=i/74*Math.PI*2,R=RB_RI-1.65+.42*Math.sin(5*t);
          gardenBed(k.V,lx+Math.cos(t)*R,N.y+.32,lz+Math.sin(t)*R,.69+.15*Math.cos(9*t),i*29,i%4!==0);
        }
      }else for(let a=0;a<18;a++){const t=a/18*Math.PI*2;P.blob(lx+Math.cos(t)*(RB_RI-1.6),N.y+0.34,lz+Math.sin(t)*(RB_RI-1.6),1.1,0.6,1.1,[0xe8483c,0xf2b33d,0xd96aa0][a%3],{seg:6,rings:3});}
      for(const [hx,hz] of [[RB_RI-0.6,RB_RI*0.42],[RB_RI*0.42,RB_RI-0.6]])k.boxes.push([N.x-hx,N.z-hz,N.x+hx,N.z+hz,N.y+1.2,N.y-2]);}}
  // lamps: along the roads near the jetty, both sides in turn (night lights at their height: k.hlamps; halos: k.glows)
  for(const S of RD_TILES.get(key)||[]){const E=S.E;if(Math.hypot(E.pts[S.i0][0]-RD_NODES.w.x,E.pts[S.i0][1]-RD_NODES.w.z)>420)continue;
    for(let i=S.i0;i<=S.i1;i++){const s=i*RD_STEP;if(s%30!==0||s<E.t0+6||s>E.t1-6)continue;const side=(s/30)%2?1:-1,[px,pz]=E.pts[i],[nx,nz]=E.nrm[i],x=px+nx*side*(RD_HW+0.45),z=pz+nz*side*(RD_HW+0.45),y=E.y[i];  // (at the kerb, so people walk past)
      const [lx,,lz]=v(x,0,z);if(detailed('street')){
        harbourLamp(P,G,lx,y,lz,nx*side,nz*side);
        if(E.name==='Market Street')hangingBasket(P,lx,y,lz,nx*side,nz*side,s/30);
      }
      else{P.cyl(lx,y,lz,0.16,0.5,0x3e444c,8,0.12);P.cyl(lx,y+0.5,lz,0.1,5.6,0x3e444c,8,0.07,{top:false});
      P.box(lx-nx*side*0.9,y+6,lz-nz*side*0.9,Math.abs(nx)*1.8+0.12,0.12,Math.abs(nz)*1.8+0.12,0x3e444c);G.box(lx-nx*side*1.6,y+5.85,lz-nz*side*1.6,0.5,0.15,0.5,0xfff1cc);}
      const hx=x-nx*side*1.6,hz=z-nz*side*1.6;k.hlamps.push(hx,y+5.8,hz,16,0.5);k.glows.push(hx,y+5.8,hz,1.6,1,0.93,0.75);k.boxes.push([x-0.2,z-0.2,x+0.2,z+0.2,y+6.2,y-1]);}}
  // pads: the car hire lot (asphalt, bay lines, a kiosk with a lit sign, cars you can drive away)
  for(const D of RD_PADS){if(Math.floor((D.x0+D.x1)/2/CH)+','+Math.floor((D.z0+D.z1)/2/CH)!==key)continue;
    // its surface in 2 m cells following padY, bay lines on it
    const Y=(x,z)=>padY(D,x,z)+RD_Y,nx=Math.ceil((D.x1-D.x0)/2),nz=Math.ceil((D.z1-D.z0)/2);
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const x0=D.x0+(D.x1-D.x0)*i/nx,x1=D.x0+(D.x1-D.x0)*(i+1)/nx,z0=D.z0+(D.z1-D.z0)*j/nz,z1=D.z0+(D.z1-D.z0)*(j+1)/nz;
      fq([v(x0,Y(x0,z0),z0),v(x1,Y(x1,z0),z0),v(x1,Y(x1,z1),z1),v(x0,Y(x0,z1),z1)],RD_ASPH);}
    if(!D.name)continue;
    const [a0,,b0]=v(D.x0,0,D.z0),[a1]=v(D.x1,0,D.z0),y=Y(D.x1-3,D.z0+1.5);
    for(let x=D.x0+4;x<=D.x1-4+0.01;x+=3.2)fq([v(x-0.06,Y(x,D.z0+0.5)+0.012,D.z0+0.5),v(x+0.06,Y(x,D.z0+0.5)+0.012,D.z0+0.5),v(x+0.06,Y(x,D.z0+6.5)+0.012,D.z0+6.5),v(x-0.06,Y(x,D.z0+6.5)+0.012,D.z0+6.5)],RD_LINE);
    if(detailed('buildings')){
      twFrame([P,G],a1-3,b0+1.5,0,()=>hireKiosk(P,G,D.name,y));
    }else{
      P.box(a1-3,y-.4,b0+1.5,4,3,2.6,0xf4f4f0);
      P.box(a1-3,y+2.6,b0+1.5,4.6,.2,3.2,F_CORAL);
      signText(G,D.name,a1-3,y+2.85,b0+2.85,.07,0xfff1cc,'+z');
    }
    if(detailed('vegetation')){
      // Low planting behind the bays, broken at the two paths onto the lawn.
      for(let j=1;j<47;j++){
        if(j%16<3)continue;
        const x=.88*j;
        gardenBed(k.V,a0+x,Y(D.x0+x,D.z0)-.14,b0-.56,.85+.19*Math.sin(j),j*31,j%5>1);
      }
    }
    solidUp(k,a1-3,b0+1.5,2,1.3,y+2.8,y-.5);
    k.hlamps.push(D.x1-3,y+2.4,D.z0+4,9,0.4);
    const r=rng(hash2(cx,cz)+11);for(let i=0;i<4;i++){const x=D.x0+4+1.6+3.2*i*2,z=D.z0+3.5;  // (every other bay)
      const c=makeCar(pick(CAR_COLS,r),pickCarType(r));placeCar(c,x,z,0);k.cars.push(c);}}}
// one 2 m stretch of a bridge's deck (rdDraw): walkways either side of the road, the deck's sides and underside, a
// parapet each side (solid in 8 m pieces), and every 30 m a pier of two columns down to the sea bed (solid, so boats
// and swimmers bump them) and a lamp on alternate sides
const BR_CON=0xc9c6be,BR_DARK=0x8f8c86;
function brDeck(k,E,i,v,fq,strip){const P=k.P,G=k.G,[ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],[na,ma]=E.nrm[i],[nb,mb]=E.nrm[i+1],ya=E.y[i],yb=E.y[i+1],top=RD_Y+1.05;
  const wq=(q,n,col)=>{const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)q=[q[0],q[3],q[2],q[1]];P.quad(q,n,col);};
  const at=(o,dy,b)=>b?v(bx+nb*o,yb+dy,bz+mb*o):v(ax+na*o,ya+dy,az+ma*o);
  strip(E,i,BR_W-0.25,RD_HW,RD_Y+0.004,0x9c9a94,0,0,true);strip(E,i,-RD_HW,-BR_W+0.25,RD_Y+0.004,0x9c9a94,0,0,true);  // (the walkways: concrete slabs, a joint across every metre)
  for(const sg of [-1,1]){const n=[na*sg,0,ma*sg],o=sg*BR_W,oi=sg*(BR_W-0.25);
    wq([at(o,-1.0,0),at(o,-1.0,1),at(o,top,1),at(o,top,0)],n,BR_CON);  // (the side, up to the parapet's top)
    wq([at(oi,RD_Y,0),at(oi,RD_Y,1),at(oi,top,1),at(oi,top,0)],[-n[0],0,-n[2]],BR_CON);  // (the parapet's inner face)
    wq([at(oi,top,0),at(oi,top,1),at(o,top,1),at(o,top,0)],[0,1,0],0xd8d5cd);}
  wq([at(-BR_W,-1.0,0),at(BR_W,-1.0,0),at(BR_W,-1.0,1),at(-BR_W,-1.0,1)],[0,-1,0],BR_DARK);  // (underneath)
  const s=i*RD_STEP,lp=E.pts.length-1;
  if(i%4===0){const j=Math.min(i+4,lp),[cx,cz]=E.pts[j];if(E.deck[i]||E.deck[j]){const dx=cx-ax,dz=cz-az,L=Math.hypot(dx,dz)||1,h=Math.atan2(-dz,dx),y0=Math.min(ya,E.y[j]),y1=Math.max(ya,E.y[j]);
    for(const sg of [-1,1]){const o=sg*(BR_W-0.12),mx=(ax+cx)/2+(na+E.nrm[j][0])/2*o,mz=(az+cz)/2+(ma+E.nrm[j][1])/2*o;k.boxes.push(oBoxMake(mx,mz,h,L/2+0.1,0.14,y1+top,y0-1.0));}}}
  if(s%30===0&&E.deck[i]){const ground=Math.min(v2H(ax,az),SEA_Y)-0.6;
    if(ya-1.0-ground>1.5)for(const sg of [-1,1]){const x=ax+na*sg*(RD_HW-0.7),z=az+ma*sg*(RD_HW-0.7),[lx,,lz]=v(x,0,z);P.cyl(lx,ground,lz,0.6,ya-1.0-ground,BR_CON,10);k.boxes.push([x-0.6,z-0.6,x+0.6,z+0.6,ya-1.0,ground]);}
    if(ya-1.0-ground>1.5){const p0=v(ax-na*(RD_HW+0.3),0,az-ma*(RD_HW+0.3)),p1=v(ax+na*(RD_HW+0.3),0,az+ma*(RD_HW+0.3));P.tube(p0[0],ya-1.35,p0[2],p1[0],ya-1.35,p1[2],0.42,0.42,BR_CON,8);}
    const side=(s/30)%2?1:-1,x=ax+na*side*(BR_W-0.12),z=az+ma*side*(BR_W-0.12),[lx,,lz]=v(x,0,z),y=ya+top;  // (a lamp on the parapet, leaning over the road)
    P.cyl(lx,y,lz,0.09,5.0,0x3e444c,8,0.07,{top:false});P.tube(lx,y+5,lz,lx-na*side*1.4,y+5.2,lz-ma*side*1.4,0.06,0.06,0x3e444c,6);
    const hx=x-na*side*1.4,hz=z-ma*side*1.4,[gx,,gz]=v(hx,0,hz);G.box(gx,y+4.95,gz,0.45,0.15,0.45,0xfff1cc);k.hlamps.push(hx,y+4.9,hz,16,0.5);k.glows.push(hx,y+4.9,hz,1.6,1,0.93,0.75);}}
// the bridges from afar: loaded tiles draw them only near you, so each bridge's deck, parapets and piers are also a
// plain shape in 8 m pieces on the far hills' material (hazy, js/terrain.js), a child of terFar (shown and hidden with
// it); every part lies just inside the real one, so where the tile is drawn the real bridge covers it
function brFarGeo(){const p=[],n=[],c=[],idx=[],col=[0xc9/255,0xc6/255,0xbe/255];
  const quad=(q,nm)=>{const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*nm[0]+(e1[2]*e2[0]-e1[0]*e2[2])*nm[1]+(e1[0]*e2[1]-e1[1]*e2[0])*nm[2]<0)q=[q[0],q[3],q[2],q[1]];
    const b=p.length/3;for(const v of q){p.push(...v);n.push(...nm);c.push(...col);}idx.push(b,b+1,b+2,b,b+2,b+3);};
  for(const E of RD_EDGES){if(!E.bridge)continue;const lp=E.pts.length-1;
    for(let i=0;i<lp;i+=4){const j=Math.min(i+4,lp);if(!E.deck[i]&&!E.deck[j])continue;
      const at=(k,o,dy)=>[E.pts[k][0]+E.nrm[k][0]*o,E.y[k]+dy,E.pts[k][1]+E.nrm[k][1]*o],up=[0,1,0];
      // (a band between two offsets across, at two heights: a face up or down, or a side)
      const band=(o0,o1,y0,y1,nm)=>quad([at(i,o0,y0),at(j,o0,y0),at(j,o1,y1),at(i,o1,y1)],nm);
      const W=BR_W-0.05,yt=RD_Y-0.05,yb=-0.95,top=RD_Y+1.0;
      band(-W,W,yt,yt,up);band(-W,W,yb,yb,[0,-1,0]);
      for(const sg of [-1,1]){const nm=[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg],im=[-nm[0],0,-nm[2]];
        band(sg*W,sg*W,yb,yt,nm);  // (the deck's side)
        band(sg*(BR_W-0.04),sg*(BR_W-0.04),yt,top,nm);band(sg*(BR_W-0.21),sg*(BR_W-0.21),yt,top,im);band(sg*(BR_W-0.21),sg*(BR_W-0.04),top,top,up);}  // (the parapet)
      // the piers (every 30 m, as brDeck): a square column inside each round one
      if(E.deck[i])for(let m=i;m<j;m++)if((m*RD_STEP)%30===0){const [ax,az]=E.pts[m],[na,ma]=E.nrm[m],ya=E.y[m],g=Math.min(v2H(ax,az),SEA_Y)-0.6;if(ya-1.0-g<=1.5)continue;
        for(const sg of [-1,1]){const x=ax+na*sg*(RD_HW-0.7),z=az+ma*sg*(RD_HW-0.7),h=0.4,y1=ya-0.95;
          for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const ex=dz,ez=-dx;quad([[x+dx*h+ex*h,g,z+dz*h+ez*h],[x+dx*h-ex*h,g,z+dz*h-ez*h],[x+dx*h-ex*h,y1,z+dz*h-ez*h],[x+dx*h+ex*h,y1,z+dz*h+ez*h]],[dx,0,dz]);}}}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
  g.setAttribute('col',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeBoundingSphere();return g;}
// (built the first time the far hills are drawn, from updateFarTerrain: the piers need the ground, v2H, which needs files loaded later)
const BR_FAR={m:null};
function brFarBuild(){if(BR_FAR.m)return;BR_FAR.m=new THREE.Mesh(brFarGeo(),terFarMat);BR_FAR.m.layers.enable(REFL_LAYER);terFar.add(BR_FAR.m);}
// on the maps: the roads as lines (the minimap draws in world metres; the big map through bmX/bmZ)
function rdOnMini(mg,F){mg.strokeStyle='#2f3238';mg.lineWidth=RD_HW*2;mg.lineCap='round';mg.lineJoin='round';const R=MINI_R+RD_HW;
  for(const E of RD_EDGES){if(!E.mb){E.mb=[1e9,1e9,-1e9,-1e9];for(const [x,z] of E.pts){E.mb[0]=Math.min(E.mb[0],x);E.mb[1]=Math.min(E.mb[1],z);E.mb[2]=Math.max(E.mb[2],x);E.mb[3]=Math.max(E.mb[3],z);}}  // (its box, to skip it when it's off the minimap)
    if(F.x<E.mb[0]-R||F.x>E.mb[2]+R||F.z<E.mb[1]-R||F.z>E.mb[3]+R)continue;mg.beginPath();E.pts.forEach(([x,z],i)=>i?mg.lineTo(x,z):mg.moveTo(x,z));mg.stroke();}
  for(const N of Object.values(RD_NODES))if(N.kind==='rb'){mg.lineWidth=RB_RO-RB_RI;mg.beginPath();mg.arc(N.x,N.z,(RB_RO+RB_RI)/2,0,Math.PI*2);mg.stroke();}
  mg.fillStyle='#2f3238';for(const D of RD_PADS)mg.fillRect(D.x0,D.z0,D.x1-D.x0,D.z1-D.z0);}
function rdOnMap(g,ox,oz){const s=BM.s*BM.dpr;g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=Math.max(1.2*BM.dpr,RD_HW*2*s);g.lineCap='round';g.lineJoin='round';
  for(const E of RD_EDGES){g.beginPath();for(let i=0;i<E.pts.length;i+=s*CH<4?6:1){const [x,z]=E.pts[i];i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));}
    const [x,z]=E.pts[E.pts.length-1];g.lineTo(bmX(x+ox),bmZ(z+oz));g.stroke();}}
export {RD_HW,RD_FLAT,RD_GRADE,RD_STEP,RD_LOOP,RB_RO,RB_RI,RD_Y,RD_ASPH,RD_LINE,rdSpline,RD_RING,ringAt,RD_NODES,
  RD_EDGES,RD_PADS,RD_CELL,RD_REACH,RD_GRID,rdIndex,rdNearRaw,rdNear,v2Flatten,rdSurf,rdClear,RD_TILES,rdDraw,rdOnMini,
  rdOnMap,RD_JT,BR_Y,BR_GRADE,BR_SHORE,BR_W,BR_FILL,BR_CON,BR_DARK,brDeck,RD_RING_CP,rdCheck,RD_RT,rdClass,rdEdgeY,
  padY,brFarGeo,BR_FAR,brFarBuild,CK_O,ckE,CK_CS,CK_CP};
// the console's check after changing the roads: each road's tightest bend (radius, m, and where), steepest grade (%)
// and how near it comes to the sea (m)
function rdCheck(){return RD_EDGES.map(E=>{const P=E.pts;let mn=1e9,at=null,g=0,sea=1e9;
  for(let i=5;i+5<P.length;i++){const a=P[i-5],b=P[i],c=P[i+5],s=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
    const R=s<1e-6?1e9:Math.hypot(b[0]-a[0],b[1]-a[1])*Math.hypot(c[0]-b[0],c[1]-b[1])*Math.hypot(c[0]-a[0],c[1]-a[1])/(2*s);if(R<mn){mn=R;at=b.map(Math.round);}}
  for(let i=1;i<E.y.length;i++)g=Math.max(g,Math.abs(E.y[i]-E.y[i-1])/RD_STEP);for(const [x,z] of P)sea=Math.min(sea,v2Dist(x,z));
  return {road:E.name,from:E.a.id,to:E.b.id,length:Math.round(E.len),bend:Math.round(mn),at,grade:+(g*100).toFixed(1),sea:Math.round(sea)};});}

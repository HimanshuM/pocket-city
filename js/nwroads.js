/* ---------- new world roads ---------- */
import * as THREE from 'three';
import {CH,NEW_WORLD,clamp,smooth} from './util.js';
import {NW} from './nwplan.js';
import {NWW,nwDist} from './nwworld.js';
import {nwPlace} from './nwregion.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {REFL_LAYER} from './renderer.js';
import {SEA_Y} from './coast.js';
import {oBoxMake} from './collision.js';
import {terFar,terFarMat} from './terrain.js';
import {BM,bmX,bmZ} from './worldmap.js';
import {SD_PAINT,SD_ROAD,sdPave} from './surface.js';
import {MINI_R} from './v2.js';
import {nwWaterAt} from './nwwater.js';
import {_nwT,nwGroundCol,nwH} from './nwland.js';
import {addSpace} from './v2space.js';
import {rdSpline} from './v2roads.js';
import {NRL_BALC,NRL_G,NRL_GA,NRL_HEAD,NRL_SLP,NRL_SLPC,NRL_TOP,ncyExtend,npkDraw,nrlCross,nrlDraw,nrlOnMap,nrlOnMini,
  nrlSetup,nrlSurf,nrsDraw,nslDraw,nsqDraw,ntwFinish,ntwLayout,nxwDecks,nxwDraw,nxwLayout} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step R1 of docs/new-world-build.md (2026-12-14): trunk roads at scale. The plan's main roads (NW.MAIN) inside the
   area being built (NRD_AREAS, map km: for now the pilot, Greenholm's south from the Great Strait Bridge's landing
   through Ashby to Kingsford's edge) are laid on the new islands' ground at boot (nrdSetup, about 0.1 s for 5 km):
   - lines that meet end to end are one road; a smooth line through the plan's points (rdSpline, js/v2roads.js), a
     point every NRD_STEP m; an end that reaches the sea stops NRD_SHORE m short of it (bridges come in step R2);
   - its height: the natural ground along it (nwH before any road), smoothed over about 200 m, held to its class's
     steepest grade (NRD_CLS: `grade`), then smoothed again over 40 m for gentle crests and dips (smoothing keeps the
     grade); level for the last stretch at a dead end, where a turning circle is;
   - the ground is levelled to it (nrdLevel, in nwH, js/nwland.js): flat out to the verge's edge (`hw` asphalt, `sh`
     gravel shoulder, `fl` grass verge), then a bank back to the natural ground, 1 in NRD_CUT up a cutting, 1 in
     NRD_FILL down an embankment (eased at both ends); where a cutting would be deeper than NRD_WALL a stone retaining
     wall stands at the verge's edge instead (`E.wl`, its top the ground behind it);
   - found through a grid of NRD_CELL m cells (nrdNear), like the cay's RD_GRID.
   You drive on its asphalt (nrdSurf: nwGround, nwSlope); the tiles draw the stretches whose middle is in them (nrdDraw,
   from nwChunk: asphalt, shoulders, edge lines, a dashed centre line, turning circles and a barrier at dead ends, the
   walls); trees, undergrowth, grass and field boundaries keep off it (nrdClear); from afar its line is tinted into the
   far view's ground (nrdTint); the maps draw it (nrdOnMap, nrdOnMini). nrdCheck() in the console: each road's
   length, tightest bend, steepest grade, nearest approach to the sea, deepest cutting and highest embankment, walls,
   and how far the ground as drawn comes up through the asphalt (nrdGrass). */
// (map km: x0, y0, x1, y1 each): the pilot (Greenholm's south and the Great Strait), and round the Silverhorn's first
// tunnel, from Whitecombe west under the mountains to Deepwater's fjord (R2's test of tunnels: it has no roads to meet yet)
const NRD_AREAS=[[45.0,14.0,47.2,25.0],[10.5,9.5,13.2,11.0],[45.6,13.62,46.3,14.0],[45.9,24.9,46.5,25.3]];  // (the third: the expressway on to its bend by Kingsford, step R3; the fourth: off the strait's bridge onto Pocket Island)
// classes: half width of the asphalt, the shoulder, the level grass verge beyond; steepest grade; tightest bend wanted (m)
// (step R3: `mway` an expressway, a dual carriageway: `med` from the middle to the inner edge line (a concrete barrier
// down the middle, an inner shoulder), `lanes` of `lw` each way, a hard shoulder `hs`, so hw is its whole half width;
// `slip` a slip road, one lane; `rt`: a dead end's turning circle's radius)
const NRD_CLS={main:{name:'main road',hw:3.6,sh:1.0,fl:5,grade:0.08,rmin:150,rt:11},
  mway:{name:'expressway',dual:true,lanes:2,lw:3.65,med:1.35,hs:3.0,hw:11.65,sh:1.2,fl:6,grade:0.05,rmin:600,rt:12.8},
  slip:{name:'slip road',hw:3.0,sh:1.0,fl:3,grade:0.07,rmin:45,rt:11},
  street:{name:'street',hw:3.0,sh:2.4,fl:5,grade:0.1,rmin:25,rt:9,pv:true,v:30/3.6,lane:1.5},
  avenue:{name:'avenue',hw:4.2,sh:3.2,fl:5,grade:0.08,rmin:40,rt:12,pv:true,v:50/3.6,lane:2.1}};  // (a city's main roads: js/nwcity.js)
// (step P1: `street` a town's street (js/nwtown.js): `pv`, a raised pavement NRD_PVH high on its whole shoulder; `v` its
// traffic's speed, `lane` its lanes' middles from its own. Any road can have pavements in stretches: E.pv[side][i] their
// width (0: none), E.pcut[side] the stretches [s0, s1] left out at junctions, where a corner piece (J.cn) takes over)
const NRD_TRF=5,NRD_PVH=0.15,NRD_PVW=3.0,NRD_PVC=0xbdb8ad,NRD_KERB=0xd3cfc5;  // (NRD_PVW: the widest pavement)
// the expressways built so far (step R3): the plan's MWAY line `line`, from its point nearest `from` to its point nearest
// `to` (map km; null: its end), and only inside NRD_AREAS
const NRD_XWAYS=[{line:1,from:[46.11,25.15],to:[45.85,13.97],share:6,shareTo:[46.29,19.4]}];  // (share: across the strait it takes the very points of the road built from MAIN[6], the free lower deck's line, from its start to the point nearest shareTo, so it lies over it)
const NRD_RF=8,NRD_VC=24,NRD_DDY=9.5;  // (NRD_DDY: an upper deck's height over the lower one's)  // (NRD_VC: how long a grade takes to ease in from where a road is held level)  // (a junction's corners: the radius the side road's edges turn out to meet the road it joins)
const NRD_STEP=2,NRD_Y=0.12,NRD_RT=11,NRD_CELL=32,NRD_SHORE=40,NRD_MINY=1.6;  // (sample spacing; asphalt over the levelled ground; a turning circle's radius; grid cell; how far a road ends from the sea; lowest it runs)
const NRD_CUT=2.0,NRD_FILL=2.6,NRD_WALL=4.5,NRD_WT=4,NRD_SK=7;  // (banks: run per metre of height; a cutting deeper than this gets a wall; the wall's depth back into the hill)
const NRD_ASPH=0x4b4e53,NRD_LINE=0xeeeeea,NRD_GRAVEL=0x8e877a,NRD_STONE=0x9a9184,NRD_CAP=0xb3aa9c;
// bridges (step R2): higher than NRD_BH over the ground, or over water, a road is a bridge; its deck's underside NRD_CLR
// over the sea (NRD_RCLR over a lake or river); its approaches at most NRD_BG steep; walkways out to NRD_WW beyond
// the asphalt; girder spans of about NRD_PIER, stone arches of about NRD_ARCH (short, low bridges on the islands in
// NRD_STONE_ISLES); and the great spans (NRD_MAIN): a suspension bridge's main span, `span` long round the plan's point
// `at`, its deck `clr` over the sea, towers `H` over the deck, cables on over `back` m either side to anchorages
const NRD_BH=6,NRD_CLR=12,NRD_RCLR=4,NRD_BG=0.05,NRD_WW=1.8,NRD_PIER=42,NRD_ARCH=18,NRD_RISE=0.3;  // (NRD_RISE: an arch's rise, a share of its span)
const NRD_DEP=[0,1.7,1.3,3.2];  // (a deck's depth by kind: 1 girder, 2 stone arch, 3 suspension)
// tunnels: where the ground stands NRD_TC or more over the road all across it; the tube NRD_TW either side of the middle
// (walkways from the asphalt's edge), its walls NRD_TWH high, its vault's crown NRD_TTH; a tunnel road from the plan
// (NW.TUNNELS) climbs or falls at most NRD_TG
const NRD_TC=9,NRD_TW=5.2,NRD_TWH=4.6,NRD_TTH=7.0,NRD_TG=0.05,NRD_TKB=0.25;  // (NRD_TKB: the walkways' kerb)
const NRD_STONE_ISLES=new Set(['gre','half','sil']);
const NRD_MAIN=[{name:'Great Strait Bridge',at:[46.22,22.65],span:1100,clr:62,H:88,back:300}];
const NRD_CON=0xc4c1b9,NRD_CDARK=0x8f8c86,NRD_WALK=0x9e9b94,NRD_ARCHC=0xa89c88,NRD_STEEL=0x7b8794;
const NRD={roads:[],rails:[],ends:[],juncs:[],grid:new Map(),tiles:new Map(),ptiles:new Map(),cover:new Set(),portals:[],ready:false,ms:0,wallH:0};  // (ptiles: piers, towers and anchorages by the tile they stand in)  // (wallH: a lower depth for walls, to try them out from the console)

// the plan's main roads in the area, joined where one's end is another's start (or end)
// (and the plan's TUNNELS lines, each a road of its own: L.tun)
function nrdLines(){const inA=l=>NRD_AREAS.some(A=>l.every(([x,y])=>x>=A[0]&&x<=A[2]&&y>=A[1]&&y<=A[3])),near=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<0.06;
  const L=NW.MAIN.filter(inA).map(l=>l.slice()),T=NW.TUNNELS.filter(inA).map(l=>Object.assign(l.slice(),{tun:true}));
  for(let go=true;go;){go=false;
    for(let i=0;i<L.length&&!go;i++)for(let j=0;j<L.length&&!go;j++){if(i===j)continue;const a=L[i],b=L[j],ae=a[a.length-1];let m=null;
      if(near(ae,b[0]))m=[...a,...b.slice(1)];else if(near(ae,b[b.length-1]))m=[...a,...b.slice(0,-1).reverse()];else if(near(a[0],b[0]))m=[...a.slice().reverse(),...b.slice(1)];
      if(m){L[i]=m;L.splice(j,1);go=true;}}}
  return L.concat(T);}
// (the grids: a road's pieces into the levelling grid (NRD.grid), the tiles they're drawn by (NRD.tiles) and cover
// (NRD.cover); a dead end's turning circle; a junction's corners (NRD.jgrid). nrdSetup at boot, and a city's roads when
// they're grown: js/nwcity.js)
function nrdGridAdd(gx,gz,v){const k=nrdKey(gx,gz);let L=NRD.grid.get(k);if(!L)NRD.grid.set(k,L=[]);L.push(v);}
function nrdIndex(E){const add=nrdGridAdd;
  for(let i=0;i+1<E.n;i++){const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],R=Math.max(E.reach[i],E.reach[i+1]);
    for(let gx=Math.floor((Math.min(ax,bx)-R)/NRD_CELL);gx<=Math.floor((Math.max(ax,bx)+R)/NRD_CELL);gx++)for(let gz=Math.floor((Math.min(az,bz)-R)/NRD_CELL);gz<=Math.floor((Math.max(az,bz)+R)/NRD_CELL);gz++)add(gx,gz,[E,i]);
    {const W=E.C.hw+NRD_WW+2;for(let gx=Math.floor((Math.min(ax,bx)-W)/CH);gx<=Math.floor((Math.max(ax,bx)+W)/CH);gx++)for(let gz=Math.floor((Math.min(az,bz)-W)/CH);gz<=Math.floor((Math.max(az,bz)+W)/CH);gz++)NRD.cover.add(wrapCX(gx)+','+wrapCZ(gz));}  // (every tile its width reaches: NRD.cover)
    const mx=(ax+bx)/2,mz=(az+bz)/2,key=wrapCX(Math.floor(mx/CH))+','+wrapCZ(Math.floor(mz/CH));let T=NRD.tiles.get(key);if(!T)NRD.tiles.set(key,T=[]);
    const last=T[T.length-1];if(last&&last.E===E&&last.i1===i-1)last.i1=i;else T.push({E,i0:i,i1:i});}
}
function nrdIndexEnd(N){const add=nrdGridAdd;const R=N.C.rt+N.E.reach[N.k];for(let gx=Math.floor((N.x-R)/NRD_CELL);gx<=Math.floor((N.x+R)/NRD_CELL);gx++)for(let gz=Math.floor((N.z-R)/NRD_CELL);gz<=Math.floor((N.z+R)/NRD_CELL);gz++)add(gx,gz,N);}
// (a turning circle taken away: a city's road joined to the dead end, js/nwcity.js)
function nrdUnindexEnd(N){const R=N.C.rt+N.E.reach[N.k];for(let gx=Math.floor((N.x-R)/NRD_CELL);gx<=Math.floor((N.x+R)/NRD_CELL);gx++)for(let gz=Math.floor((N.z-R)/NRD_CELL);gz<=Math.floor((N.z+R)/NRD_CELL);gz++){const L=NRD.grid.get(nrdKey(gx,gz));if(!L)continue;const i=L.indexOf(N);if(i>=0)L.splice(i,1);}}
function nrdIndexJunc(J){const R=J.R+8;for(let gx=Math.floor((J.x-R)/NRD_CELL);gx<=Math.floor((J.x+R)/NRD_CELL);gx++)for(let gz=Math.floor((J.z-R)/NRD_CELL);gz<=Math.floor((J.z+R)/NRD_CELL);gz++){const k=nrdKey(gx,gz);let L=NRD.jgrid.get(k);if(!L)NRD.jgrid.set(k,L=[]);L.push(J);}}  // (the junctions by grid cell: nrdSurf, nrdClear)
// a moving average over w points either side (it never makes a slope steeper than the steepest it averages)
function nrdBox(y,w){const n=y.length,c=new Float64Array(n+1);for(let i=0;i<n;i++)c[i+1]=c[i]+y[i];
  return Array.from(y,(_,i)=>{const a=Math.max(0,i-w),b=Math.min(n-1,i+w);return (c[b+1]-c[a])/(b-a+1);});}

function nrdSetup(){if(!NEW_WORLD||!NWW.ready)return;const t0=performance.now();NRD.ready=false;NRD.roads.length=0;NRD.ends.length=0;NRD.grid.clear();NRD.tiles.clear();NRD.ptiles.clear();NRD.cover.clear();NRD.portals.length=0;NRD.juncs.length=0;
  for(const l of nrdLines()){let W=l.map(([mx,my])=>NW.toWorld(mx,my)),ty=null;
    if(l.tun){W=nrdTunLine(W);ty=W.y;const D=[W[0]];for(let i=1;i<W.length;i++){const [a,b]=W[i-1],[c,d]=W[i],m=Math.ceil(Math.hypot(c-a,d-b)/40);for(let k=1;k<=m;k++)D.push([a+(c-a)*k/m,b+(d-b)*k/m]);}W=D;}  // (in pieces of 40 m or less: a smooth line through a long piece then a short one overshoots)  // (a tunnel road: a steady grade from its start, on out of the far hillside onto a ledge)
    const P=rdSpline(W,false),X=l.tun?null:ncyExtend(P),E=nrdRoad(X?X.P:P,NRD_CLS.main,{tun:l.tun,ty});if(E){if(X)E.cityR=X.r;NRD.roads.push(E);}}  // (carried on into a city along its radial: js/nwcity.js)
  // the expressways (step R3): the plan's line as a smooth line, cut to the stretch wanted and the area
  for(const X of NRD_XWAYS){let P=rdSpline(NW.MWAY[X.line].map(([mx,my])=>NW.toWorld(mx,my)),false);
    if(X.share!==undefined){const S=NW.MAIN[X.share],w=q=>NW.toWorld(q[0],q[1]),nr=(L,[qx,qz])=>{let b=0,bd=1e18;L.forEach((p,i)=>{const d=(p[0]-qx)**2+(p[1]-qz)**2;if(d<bd){bd=d;b=i;}});return b;};
      const F=NRD.roads.reduce((a,E)=>{const d=E.tun?1e18:Math.min(...[S[1],S[S.length-2]].map(q=>{const [qx,qz]=w(q),j=nr(E.pts,[qx,qz]);return Math.hypot(E.pts[j][0]-qx,E.pts[j][1]-qz);}));return d<a[1]?[E,d]:a;},[null,1e18])[0];
      if(F){let fa=nr(F.pts,w(S[0])),fb=nr(F.pts,w(X.shareTo));if(fa>fb)[fa,fb]=[fb,fa];const FP=F.pts.slice(fa,fb+1);let ia=nr(P,FP[0]),ib=nr(P,FP[FP.length-1]);const rev=ia>ib;if(rev){FP.reverse();[ia,ib]=[nr(P,FP[0]),nr(P,FP[FP.length-1])];}
        // (its own line up to the shared stretch, the free road's points along it, its own line on; each join eased over 200 m either side)
        const D=[...P.slice(0,ia),...FP.map(p=>p.slice()),...P.slice(ib+1)],j0=ia,j1=ia+FP.length,E2=D.map(p=>p.slice());
        for(const jj of [j0,j1])for(let i=Math.max(0,jj-100);i<Math.min(D.length,jj+100);i++){let sx=0,sz=0,c=0;for(let k=Math.max(0,i-100);k<=Math.min(D.length-1,i+100);k++){sx+=D[k][0];sz+=D[k][1];c++;}const f=0.5+0.5*Math.cos(Math.PI*Math.abs(i-jj)/100);E2[i]=[D[i][0]*(1-f)+sx/c*f,D[i][1]*(1-f)+sz/c*f];}
        P=rdSpline(E2,false);}}
    const near=q=>{if(!q)return -1;const [qx,qz]=NW.toWorld(q[0],q[1]);let b=0,bd=1e18;P.forEach(([x,z],i)=>{const d=(x-qx)**2+(z-qz)**2;if(d<bd){bd=d;b=i;}});return b;};
    let a=Math.max(0,near(X.from)),b=X.to?near(X.to):P.length-1;if(a>b)[a,b]=[b,a];
    const inA=([x,z])=>{const [mx,my]=NW.toMap(x,z);return NRD_AREAS.some(A=>mx>=A[0]&&mx<=A[2]&&my>=A[1]&&my<=A[3]);};
    while(a<b&&!inA(P[a]))a++;let e=a;while(e<b&&inA(P[e+1]))e++;
    const E=nrdRoad(P.slice(a,e+1),NRD_CLS.mway,{keep:true});if(E)NRD.roads.push(E);}
  nrlSetup();  // (the railways first: every road made after them meets them at a level crossing or a bridge, js/nwrail.js)
  for(const E of NRD.roads)nrdProfile(E);
  nxwLayout();  // (the expressways' junctions: their slip roads and link roads, js/nwxway.js)
  ntwLayout();  // (the towns' streets: js/nwtown.js)
  for(const J of NRD.juncs)nrdCorners(J);  // (each junction's corners, and where pavements stop for them)
  for(const E of NRD.roads)nrdFinish(E);
  nxwDecks();  // (which points of a lower deck an upper one covers: js/nwxway.js)
  nrdLaybys();  // (lay-bys at the plan's viewpoints)
  // the grid: each 32 m cell lists the pieces whose levelling can reach it, and the ends whose turning circle can
  for(const E of NRD.roads)nrdIndex(E);for(const E of NRD.rails)nrdIndex(E);for(const N of NRD.ends)nrdIndexEnd(N);NRD.jgrid=new Map();for(const J of NRD.juncs)nrdIndexJunc(J);
  NRD.ready=true;
  ntwFinish();  // (the towns' plots: js/nwtown.js)
  // (no pier on another road: one that would stand on its asphalt or shoulder is left out, the girders span on)
  for(const E of NRD.roads.concat(NRD.rails))E.piers=E.piers.filter(Q=>{if(Q.kind!==1&&Q.kind!==2)return true;const [nx,nz]=E.nrm[Q.k];
    if(E.uv&&E.uv[Q.k]){const key=wrapCX(Math.floor(Q.x/CH))+','+wrapCZ(Math.floor(Q.z/CH)),L=NRD.ptiles.get(key);if(L)L.splice(L.indexOf(Q),1);return false;}  // (under an upper deck: its piers carry this one too)
    const ok=(Q.kind===2?[-1,0,1]:[-1,1]).every(f=>{const o=f*(Q.kind===2?E.C.hw+1:E.C.hw-0.9),r=nrdNearOther(Q.x+nx*o,Q.z+nz*o,E);return !r||r.d>r.C.hw+r.C.sh+2.5;});
    if(!ok){const key=wrapCX(Math.floor(Q.x/CH))+','+wrapCZ(Math.floor(Q.z/CH)),L=NRD.ptiles.get(key);if(L)L.splice(L.indexOf(Q),1);}return ok;});
  _nwT.clear();nrdFarMake();NRD.ms=performance.now()-t0;}  // (tiles a road crosses at sea are the new islands' now too: nwTile)
// a road from its line P (points about NRD_STEP apart, world metres) of class C (o.tun: a tunnel road, o.ty its grade;
// o.keep: don't cut its ends back from the sea; o.min: fewest points) with its distances, the way it faces and the
// natural ground under it (E.g0; E.g no lower than NRD_MINY); its height comes from nrdProfile
function nrdRoad(P,C,o={}){
  if(!o.tun&&!o.keep){let a=0,b=P.length-1;while(a<b&&nwDist(P[a][0],P[a][1])<NRD_SHORE)a++;while(b>a&&nwDist(P[b][0],P[b][1])<NRD_SHORE)b--;P=P.slice(a,b+1);}
  const n=P.length;if(n<(o.min||30))return null;
  const E={C,pts:P,n,name:o.name||(o.tun?'tunnel road':C.name),tun:!!o.tun,ty:o.ty||null,pins:[],live:new Set(),jn:[],att:null,fb:null,nb:null},s=new Float64Array(n);for(let i=1;i<n;i++)s[i]=s[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);E.s=s;E.len=s[n-1];
  E.nrm=P.map((p,i)=>{const q=P[Math.max(0,i-1)],r=P[Math.min(n-1,i+1)],dx=r[0]-q[0],dz=r[1]-q[1],l=Math.hypot(dx,dz)||1;return [-dz/l,dx/l];});  // (the right of the way it runs)
  E.g0=P.map(([x,z])=>nwH(x,z));E.g=E.g0.map(v=>Math.max(NRD_MINY,v));
  E.mouth=[new Uint8Array(n),new Uint8Array(n)];E.pv=[new Float32Array(n).fill(C.pv?C.sh:0),new Float32Array(n).fill(C.pv?C.sh:0)];E.pcut=[[],[]];E.noSh=[new Uint8Array(n),new Uint8Array(n)];E.attL=[new Uint8Array(n),new Uint8Array(n)];  // (by side, 0 left 1 right: a side road's mouth; no shoulder (a slip road beside it); the edge line broken)
  return E;}
// a road's height (E.y): the natural ground along it, smoothed over about 200 m, held to its class's grade, smoothed again
// over 40 m; over water raised to clear it (and a great span's ships), eased back at NRD_BG; then the pins (E.pins: {i0,
// i1, f(i)}, heights it must have there: a dead end's turning circle level, a junction level with the road it meets, a
// slip road beside its expressway), the rest held to the grade from them and smoothed again round them
function nrdProfile(E){nrlCross(E);const {n,C,s,g,pts:P}=E;  // (where it crosses a railway: a level crossing or a bridge, js/nwrail.js)
  let y=nrdBox(nrdBox(g,C.sm||50),C.sm||50);const gs=C.grade*NRD_STEP*0.98,G=i=>E.gmax?Math.min(gs,E.gmax[i]*NRD_STEP*0.98):gs;  // (E.gmax: a gentler grade here, e.g. round an expressway's junction)  // (C.sm, C.sm2: a railway's smoothing, far longer)
  for(let i=1;i<n;i++)y[i]=clamp(y[i],y[i-1]-G(i),y[i-1]+G(i));for(let i=n-2;i>=0;i--)y[i]=clamp(y[i],y[i+1]-G(i),y[i+1]+G(i));
  y=nrdBox(nrdBox(y,C.sm2||10),C.sm2||10);
  if(E.ty)for(let i=0;i<n;i++)y[i]=E.ty[0]+E.ty[1]*s[i];  // (a tunnel road: a straight grade from its start)
  // over water the deck must clear it (req: the least height there), and under a great span ships; raised to that
  // and eased back down at most NRD_BG a metre either side (each pass keeps the slope within it), smoothed for gentle
  // crests, raised again
  const wet=new Uint8Array(n),wl=new Float64Array(n).fill(SEA_Y),req=new Float64Array(n).fill(-1e9);
  for(let i=0;i<n;i++){const [x,z]=P[i],d=nwDist(x,z),w=nwWaterAt(x,z);
    if(d<6){wet[i]=1;req[i]=SEA_Y+NRD_CLR+NRD_DEP[1];}else if(w!==null){wet[i]=1;wl[i]=w;req[i]=w+NRD_RCLR+NRD_DEP[1];}}
  E.main=null;for(const M of NRD_MAIN){const [mx,mz]=NW.toWorld(M.at[0],M.at[1]);let im=-1,dm=300;for(let i=0;i<n;i++){const dd=Math.hypot(P[i][0]-mx,P[i][1]-mz);if(dd<dm){dm=dd;im=i;}}
    if(im<0||C!==NRD_CLS.main&&!C.dual)continue;const ia=nrdAt(s,s[im]-M.span/2),ib=nrdAt(s,s[im]+M.span/2);E.main={M,ia,ib,ba:nrdAt(s,s[ia]-M.back),bb:nrdAt(s,s[ib]+M.back)};
    for(let i=ia;i<=ib;i++)req[i]=SEA_Y+M.clr+NRD_DEP[3];}
  const gb=NRD_BG*NRD_STEP,spread=()=>{for(let i=0;i<n;i++)y[i]=Math.max(y[i],req[i]);for(let i=1;i<n;i++)y[i]=Math.max(y[i],y[i-1]-gb);for(let i=n-2;i>=0;i--)y[i]=Math.max(y[i],y[i+1]-gb);};
  spread();y=nrdBox(nrdBox(y,10),10);spread();
  // the pins: dead ends level over the turning circle and a little before it (not an end that joins another road)
  // (the turning circle's level: where another pin is there, that pin's height)
  const pins=E.pins.slice(),hold=Math.ceil((C.rt+6)/NRD_STEP),pv=k=>{for(const p of E.pins)if(k>=p.i0&&k<=p.i1)return p.f(k);return y[k];};
  // (and no further from the other pins than the grade allows, less room for the grade to ease in)
  let blo=null,bhi=null;if(E.pins.length){blo=new Float64Array(n).fill(-1e9);bhi=new Float64Array(n).fill(1e9);for(const p of E.pins)for(let i=Math.max(0,p.i0);i<=Math.min(n-1,p.i1);i++){const v=p.f(i);blo[i]=Math.max(blo[i],v);bhi[i]=Math.min(bhi[i],v);}
    for(let i=1;i<n;i++){blo[i]=Math.max(blo[i],blo[i-1]-G(i));bhi[i]=Math.min(bhi[i],bhi[i-1]+G(i));}for(let i=n-2;i>=0;i--){blo[i]=Math.max(blo[i],blo[i+1]-G(i));bhi[i]=Math.min(bhi[i],bhi[i+1]+G(i));}}
  const dv=k=>{const v=pv(k);if(!blo)return v;const mg=gs/NRD_STEP*NRD_VC;return blo[k]+mg<=bhi[k]-mg?clamp(v,blo[k]+mg,bhi[k]-mg):(blo[k]+bhi[k])/2;};
  if(!E.live.has(0)){const v=dv(hold);pins.unshift({i0:0,i1:hold,f:()=>v});}if(!E.live.has(n-1)){const v=dv(n-1-hold);pins.unshift({i0:n-1-hold,i1:n-1,f:()=>v});}
  if(pins.length){const fix=new Uint8Array(n),fv=new Float64Array(n);for(const p of pins)for(let i=Math.max(0,p.i0);i<=Math.min(n-1,p.i1);i++){fix[i]=1;fv[i]=p.f(i);}
    if(E.ty){for(let i=0;i<n;i++)if(fix[i])y[i]=fv[i];}  // (a tunnel road: its ends just held level, its grade as it was)
    else{// (every other point between the highest and lowest the pins allow it at the grade: lo, hi; where two pins ask too much, half way)
      const lo=new Float64Array(n).fill(-1e9),hi=new Float64Array(n).fill(1e9);for(let i=0;i<n;i++)if(fix[i])lo[i]=hi[i]=fv[i];
      for(let i=1;i<n;i++){lo[i]=Math.max(lo[i],lo[i-1]-G(i));hi[i]=Math.min(hi[i],hi[i-1]+G(i));}for(let i=n-2;i>=0;i--){lo[i]=Math.max(lo[i],lo[i+1]-G(i));hi[i]=Math.min(hi[i],hi[i+1]+G(i));}
      // (and near each end of a pinned stretch the grade eases in over NRD_VC m, a vertical curve: a kink from level to the full grade
      // put the 5 m ground grid's flat triangles over the crest's asphalt)
      // (only from a level stretch: a junction's mouth, a dead end; and never where it would leave no height possible; not on a slip
      // road, which climbs at its steepest between the bridge's level and its toll plaza's)
      const lo0=lo.slice(),hi0=hi.slice();
      if(C!==NRD_CLS.slip)for(let j=0;j<n;j++){if(!fix[j]||(j>0&&fix[j-1])&&(j<n-1&&fix[j+1]))continue;const k=j>0&&fix[j-1]?j-1:j+1;if(k<0||k>=n||!fix[k]||Math.abs(fv[k]-fv[j])>0.01)continue;const g=G(j)/NRD_STEP;
        for(let i=Math.max(0,j-60);i<=Math.min(n-1,j+60);i++){if(fix[i])continue;const d=Math.abs(s[i]-s[j]),B=d<NRD_VC?g*d*d/(2*NRD_VC):g*(d-NRD_VC/2),h2=Math.min(hi[i],fv[j]+B),l2=Math.max(lo[i],fv[j]-B);if(l2<=h2){hi[i]=h2;lo[i]=l2;}}}
      // (the curves held to the grade between themselves too; if that asks the impossible anywhere, none of them)
      for(let i=1;i<n;i++){lo[i]=Math.max(lo[i],lo[i-1]-G(i));hi[i]=Math.min(hi[i],hi[i-1]+G(i));}for(let i=n-2;i>=0;i--){lo[i]=Math.max(lo[i],lo[i+1]-G(i));hi[i]=Math.min(hi[i],hi[i+1]+G(i));}
      for(let i=0;i<n;i++)if(!fix[i]&&lo[i]>hi[i]+1e-6&&lo0[i]<=hi0[i]+1e-6){lo.set(lo0);hi.set(hi0);break;}
      const set=()=>{for(let i=0;i<n;i++)y[i]=fix[i]?fv[i]:lo[i]>hi[i]?(lo[i]+hi[i])/2:clamp(y[i],lo[i],hi[i]);};
      set();for(let r=0;r<2;r++){y=nrdBox(nrdBox(y,5),5);set();}
      // (and over water raised back to its clearance, eased in at NRD_BG: the smoothing may have taken a little off)
      if(wet.some(v=>v)){const up=new Uint8Array(n);for(let i=0;i<n;i++)if(!fix[i]&&req[i]>y[i]){y[i]=req[i];up[i]=1;}  // (eased out from where it was raised)
        for(let i=1;i<n;i++)if(!fix[i]&&up[i-1]&&y[i-1]-gb>y[i]){y[i]=y[i-1]-gb;up[i]=1;}for(let i=n-2;i>=0;i--)if(!fix[i]&&up[i+1]&&y[i+1]-gb>y[i]){y[i]=y[i+1]-gb;up[i]=1;}}}}
  E.y=y;E.wet=wet;E.wl0=wl;}
// lay-bys (step R5): at each of the plan's VIEWS within NRD_LBR of a main road (not on a bridge, in a tunnel or near a
// junction), on the side the view is: E.lay[side][i], how far the asphalt reaches beyond the shoulder there (NRD_LBW
// along NRD_LBL m, eased in and out over NRD_LBT m), inside the road's level verge, so the ground needn't change;
// NRD.laybys: {E, i, si, name, x, z}
const NRD_LBR=250,NRD_LBW=3.2,NRD_LBL=80,NRD_LBT=25;
function nrdLaybys(){NRD.laybys=[];for(const E of NRD.roads)E.lay=null;
  for(const V of NW.VIEWS){const [vx,vz]=NW.toWorld(V[1],V[2]);let best=null,bd=NRD_LBR;
    for(const E of NRD.roads){if(E.C!==NRD_CLS.main||E.tun||E.lowDeck&&!E.uv)continue;
      for(let i=40;i<E.n-40;i++){const d=Math.hypot(E.pts[i][0]-vx,E.pts[i][1]-vz);if(d>=bd)continue;
        let ok=true;for(let k=i-45;k<=i+45&&ok;k++)if(E.bk[k]||E.tn[k])ok=false;  // (no bridge or tunnel along it)
        if(!ok||NRD.juncs.some(J=>Math.hypot(J.x-E.pts[i][0],J.z-E.pts[i][1])<150))continue;bd=d;best={E,i};}}
    if(!best)continue;const {E,i}=best,[x,z]=E.pts[i],[nx,nz]=E.nrm[i],si=(vx-x)*nx+(vz-z)*nz>=0?1:0,n=E.n;
    if(!E.lay)E.lay=[new Float32Array(n),new Float32Array(n)];const L=E.lay[si];
    for(let k=0;k<n;k++){const u=Math.abs(E.s[k]-E.s[i]),t=clamp((NRD_LBL/2+NRD_LBT-u)/NRD_LBT,0,1);L[k]=Math.max(L[k],NRD_LBW*t*t*(3-2*t));}
    NRD.laybys.push({E,i,si,name:V[0],x,z});}}
// what's worked out from a road's height: its bridges and tunnels, turning circles at its dead ends, retaining walls, how
// far its levelling reaches
// (at once at boot; a step at a time for a city's roads, nrdFinishG: js/nwcity.js)
function nrdFinish(E){const g=nrdFinishG(E);while(!g.next().done);}
function* nrdFinishG(E){const {n,C,pts:P,y}=E;
  nrdBridges(E,E.wet,E.wl0);if(C===NRD_CLS.main||C.rail)nrdTunnels(E);else{E.tn=new Uint8Array(n);E.truns=[];}
  const t0=Math.sqrt(C.rt*C.rt-C.hw*C.hw);E.t0=E.live.has(0)?-1:t0;E.t1=E.live.has(n-1)?E.len+1:E.len-t0;  // (the asphalt strips stop where they meet the turning circles)
  for(const [k,dir] of [[0,1],[n-1,-1]]){if(E.live.has(k))continue;const [x,z]=P[k],N={x,z,y:y[k],E,k,dir,C};NRD.ends.push(N);(E.ends||(E.ends=[])).push(N);}
  const hold=Math.ceil((C.rt+6)/NRD_STEP);
  // retaining walls: where the cutting at the verge's edge (each side) would be deeper than NRD_WALL, for at least 16 m
  // (not an expressway's: its cuttings are banked, however deep)
  yield 'bridges';const f=C.hw+C.sh+C.fl;E.wl=[0,1].map(si=>{const sg=si?1:-1,w=new Uint8Array(n);
    for(let i=0;i<n;i++){const [x,z]=P[i],[nx,nz]=E.nrm[i];w[i]=!C.dual&&nwH(x+nx*sg*(f+NRD_WT+1),z+nz*sg*(f+NRD_WT+1))-y[i]>(NRD.wallH||NRD_WALL)&&i>hold&&i<n-1-hold&&!E.att&&!E.mouth[si][i]?1:0;}
    const o=w.slice();for(let i=0;i<n;i++)if(o[i])for(let j=Math.max(hold+1,i-3);j<=Math.min(n-2-hold,i+3);j++)w[j]=1;  // (a little longer each end)
    for(let i=0;i<n;){if(!w[i]){i++;continue;}let j=i;while(j<n&&w[j])j++;if(j-i<8)w.fill(0,i,j);i=j;}
    return w;});
  // (each wall's top: the natural ground just behind it, a little over it)
  E.wt=[0,1].map(si=>{const sg=si?1:-1,t=new Float32Array(n);for(let i=0;i<n;i++)if(E.wl[si][i]){const [x,z]=P[i],[nx,nz]=E.nrm[i],o=sg*(f+NRD_WT+0.5);t[i]=Math.max(y[i]+1,nwH(x+nx*o,z+nz*o))+0.25;}return t;});
  // how far the levelling reaches from its middle (for the grid): the verge, and the bank back to the ground out to 40 m
  yield 'walls';E.reach=new Float32Array(n);
  for(let i=0;i<n;i++){if(i%50===49)yield 'reach';const [x,z]=P[i],[nx,nz]=E.nrm[i];let dh=Math.abs(E.g[i]-y[i]);
    for(const o of [f+3,f+12,f+25,f+40])for(const sg of [-1,1])dh=Math.max(dh,Math.abs(nwH(x+nx*sg*o,z+nz*sg*o)-y[i]));
    E.reach[i]=f+NRD_WT+Math.min(70,dh*Math.max(NRD_CUT,NRD_FILL))+4;}}
// is tile (cx, cz) one a road or its bridge's supports cross? (nwTile, js/nwland.js: built as land, its sea floor and all)
const nrdTileHas=(cx,cz)=>{const k=wrapCX(cx)+','+wrapCZ(cz);return NRD.cover.has(k)||NRD.ptiles.has(k);};

// a grid cell's key (a number: much quicker to look up than a string; nwH asks for every point of ground)
const nrdKey=(gx,gz)=>(gx+8192)*16384+gz+8192;
// a tunnel road from the plan (W: its points, world metres): it starts on the ground at its first point and runs at a
// steady grade toward the ground just beyond its last (at most NRD_TG), and on past that point, straight, until it's out of
// the hillside and well clear of it: a ledge (if the ground has fallen away, a platform on the cliff) with a turning
// circle. W.y = [its height at the start, its grade]
function nrdTunLine(W){const n=W.length,[ax,az]=W[0],[px,pz]=W[n-2],[lx,lz]=W[n-1],dl=Math.hypot(lx-px,lz-pz),ux=(lx-px)/dl,uz=(lz-pz)/dl;
  let L=0;for(let i=1;i<n;i++)L+=Math.hypot(W[i][0]-W[i-1][0],W[i][1]-W[i-1][1]);
  const gA=nwH(ax,az),gr=clamp((Math.max(NRD_MINY,nwH(lx+ux*120,lz+uz*120))-gA)/L,-NRD_TG,NRD_TG),out=[W[0]];
  // (walked in 5 m steps: once it's been under the hill, it stops 18 m past where the ground has fallen 14 m under it)
  let d=0,under=false;
  for(let i=1;i<n;i++){const [px0,pz0]=W[i-1],[px1,pz1]=W[i],l=Math.hypot(px1-px0,pz1-pz0);
    for(let t=5;t<=l;t+=5){const x=px0+(px1-px0)*t/l,z=pz0+(pz1-pz0)*t/l,e=gA+gr*(d+t),g=nwH(x,z);if(g>e+NRD_TC)under=true;
      if(under&&g<e-14){const dx=(px1-px0)/l,dz=(pz1-pz0)/l;out.push([x+dx*18,z+dz*18]);out.y=[gA,gr];return out;}}
    d+=l;out.push(W[i]);}
  for(let k=1;k<=60;k++){const x=lx+ux*10*k,z=lz+uz*10*k;if(nwH(x,z)<gA+gr*(L+10*k)-14){out.push([x+ux*18,z+uz*18]);break;}if(k===60)out.push([x,z]);}
  out.y=[gA,gr];return out;}
// a road's tunnels (step R2): E.tn, the points under the hill (the ground NRD_TC or more over the road across the tube,
// for at least 20 m; gaps under 30 m closed); E.truns; and a portal at each end of each (NRD.portals: the point, the way in u)
function nrdTunnels(E){const n=E.n,t=new Uint8Array(n);E.tn=t;E.truns=[];
  for(let i=0;i<n;i++){if(E.bk[i])continue;const [x,z]=E.pts[i],[nx,nz]=E.nrm[i];let m=E.g0[i];for(const o of [-NRD_TW-2,-NRD_TW/2,NRD_TW/2,NRD_TW+2])m=Math.min(m,nwH(x+nx*o,z+nz*o));t[i]=m-E.y[i]>=NRD_TC?1:0;}
  for(let i=0;i<n;){if(t[i]){i++;continue;}let j=i;while(j<n&&!t[j])j++;if(i>0&&j<n&&j-i<15&&!E.bk.subarray(i,j).some(v=>v))t.fill(1,i,j);i=j;}
  // (each run carried on outward while there's still rock over any part of the tube's roof, so nothing hangs over a mouth)
  const roofed=k=>{if(E.bk[k])return false;const [x,z]=E.pts[k],[nx,nz]=E.nrm[k];let m=-1e9;for(const o of [-NRD_TW,-NRD_TW/2,0,NRD_TW/2,NRD_TW])m=Math.max(m,nwH(x+nx*o,z+nz*o));return m>E.y[k]+NRD_TTH;};
  for(let i=0;i<n;i++)if(t[i]){if(i>0&&!t[i-1])for(let k=i-1;k>=0&&roofed(k);k--)t[k]=2;if(i+1<n&&!t[i+1])for(let k=i+1;k<n&&!t[k]&&roofed(k);k++)t[k]=2;}
  for(let i=0;i<n;i++)if(t[i])t[i]=1;
  for(let i=0;i<n;){if(!t[i]){i++;continue;}let j=i;while(j+1<n&&t[j+1])j++;
    if(E.s[j]-E.s[i]<20){t.fill(0,i,j+1);i=j+1;continue;}
    E.truns.push({i0:i,i1:j,len:E.s[j]-E.s[i]});
    for(const [k,dir] of [[i,1],[j,-1]]){const [x,z]=E.pts[k],[nx,nz]=E.nrm[k],q=E.pts[clamp(k+dir*3,0,n-1)],dx=(q[0]-x)*dir,dz=(q[1]-z)*dir,l=Math.hypot(dx,dz)||1;
      const ux=dx/l*dir,uz=dz/l*dir,Po={E,k,x,z,y:E.y[k],ux,uz,nx:-uz,nz:ux};
      // the headwall's top: over the hillside it stands in front of (the ground just inside, over the tube and beside it)
      let T=E.y[k]+NRD_TTH+1.2;for(const a of [0,3,6,9])for(const b of [-NRD_TW-8,-NRD_TW,0,NRD_TW,NRD_TW+8])T=Math.max(T,nwH(x+ux*a+Po.nx*b,z+uz*a+Po.nz*b)+0.6);Po.T=T;
      // (and its foot: where the ground falls away in front of a mouth on a cliff, the headwall goes on down as a buttress)
      let lo=E.y[k]-0.5;for(const a of [-6,-3,0,3])for(const b of [-NRD_TW-8,-NRD_TW,0,NRD_TW,NRD_TW+8])lo=Math.min(lo,nwH(x+ux*a+Po.nx*b,z+uz*a+Po.nz*b)-1);Po.lo=lo;
      NRD.portals.push(Po);}
    i=j+1;}}
// a ground cell (its corners' world x0..x1, z0..z1) left out at a portal: the cells across the headwall's line within
// the portal's width (the hillside's slope down to the cutting would cover the arch)
function nrdHole(x0,z0,x1,z1){for(const Po of NRD.portals){const cx=(x0+x1)/2,cz=(z0+z1)/2;if(Math.abs(cx-Po.x)>40||Math.abs(cz-Po.z)>40)continue;
    if(Math.abs((cx-Po.x)*Po.nx+(cz-Po.z)*Po.nz)>NRD_TW+5)continue;let lo=1e9,hi=-1e9;  // (a cell reaches at most 3.6 m from its middle: within the walls, NRD_TW+8.7)
    for(const [x,z] of [[x0,z0],[x1,z0],[x0,z1],[x1,z1]]){const a=(x-Po.x)*Po.ux+(z-Po.z)*Po.uz;lo=Math.min(lo,a);hi=Math.max(hi,a);}
    if(lo<0.5&&hi>-0.5)return true;}
  return false;}
// the ground's height at (x, z) where its 5 m cell is left out at a portal (the apron there: nwLand, so walking, driving
// and the camera don't stand on the hillside that isn't drawn), or null
function nrdHoleAt(x,z){if(!NRD.portals.length)return null;let near=null;for(const Po of NRD.portals)if(Math.abs(x-Po.x)<40&&Math.abs(z-Po.z)<40){near=Po;break;}if(!near)return null;
  const S=CH/16,x0=Math.floor(x/S)*S,z0=Math.floor(z/S)*S;if(!nrdHole(x0,z0,x0+S,z0+S))return null;
  const r=nrdNear(x,z);return (r?r.y:near.y)+NRD_Y-0.03;}
// the vault's height over the road at b metres across
const nrdVault=b=>Math.abs(b)>=NRD_TW?NRD_TWH:NRD_TWH+(NRD_TTH-NRD_TWH)*Math.sqrt(1-(b/NRD_TW)**2);
// (as the tube draws it: twelve straight pieces; the portal's arch follows the same, so no gap shows between them)
const nrdVaultP=b=>{const t=clamp((b+NRD_TW)/(2*NRD_TW)*12,0,12),a=Math.min(11,Math.floor(t)),b0=-NRD_TW+2*NRD_TW*a/12,b1=-NRD_TW+2*NRD_TW*(a+1)/12,f=t-a;return nrdVault(b0)+(nrdVault(b1)-nrdVault(b0))*f;};
// in a tunnel's tube at (x, z), for feet or a point at y: the nearest road point there (or null)
function nrdTubeAt(x,z,y){if(!NRD.ready||!NRD.portals.length)return null;const r=nrdNear(x,z);if(!r||r.N||!r.E.tn)return null;const i=r.i+(r.t>0.5?1:0);
  if(!r.E.tn[i]||r.d>NRD_TW+0.4)return null;if(y!==undefined&&y>r.y+NRD_TTH+0.5)return null;return r;}
// the floor in a tunnel (nwGround, nwSlope: instead of the hill over it), its ceiling (the camera), in it at all
function nrdTunFloor(x,z,y){const r=nrdTubeAt(x,z,y);return r?(r.C.rail&&r.d<r.C.hw?nrlSurf(r.E,r.d,r.y,r.i):r.y+NRD_Y+(r.d>r.C.hw?NRD_TKB:0)):null;}
function nrdTunCeil(x,z,y){const r=nrdTubeAt(x,z,y);return r?r.y+NRD_Y+nrdVault(Math.min(r.d,NRD_TW)):null;}
const nrdTunIn=(x,z,y)=>y!==undefined&&!!nrdTubeAt(x,z,y);
// the index of the point at distance d along a road (s: the distances)
function nrdAt(s,d){let a=0,b=s.length-1;d=clamp(d,0,s[b]);while(b-a>1){const m=(a+b)>>1;if(s[m]<d)a=m;else b=m;}return d-s[a]<s[b]-d?a:b;}
// a road's bridges (step R2): which points are on one (E.bk: 0 no, 1 girder, 2 stone arch, 3 suspension main span), the runs
// (E.runs: {i0, i1, kind}), and what stands under them (E.piers, by the tile they're in: NRD.ptiles): piers, the towers,
// the cables' anchorages; E.so: a stone arch's soffit at each point
function nrdBridges(E,wet,wl){const n=E.n,y=E.y,b=new Uint8Array(n);
  for(let i=0;i<n;i++)b[i]=(wet[i]||y[i]-Math.max(E.g0[i],wl[i])>NRD_BH||E.fb&&E.fb[i])&&!(E.nb&&E.nb[i])?1:0;  // (E.fb: must be a bridge, over another road; E.nb: mustn't, by a junction)
  // (gaps under 40 m closed; each run a little longer at both ends, its abutments on the banks)
  for(let i=0;i<n;){if(b[i]){i++;continue;}let j=i;while(j<n&&!b[j])j++;if(i>0&&j<n&&j-i<20&&!(E.nb&&E.nb.subarray(i,j).some(v=>v)))b.fill(1,i,j);i=j;}
  const o=b.slice();for(let i=0;i<n;i++)if(o[i])for(let j=Math.max(0,i-2);j<=Math.min(n-1,i+2);j++)if(E.g0[j]<y[j]&&!(E.nb&&E.nb[j]))b[j]=1;  // (not into rock over the road: a tunnel's mouth on a cliff)
  E.runs=[];E.bk=new Uint8Array(n);E.so=new Float32Array(n);E.piers=[];
  const isle=(i)=>{const P=nwPlace(E.pts[i][0],E.pts[i][1]);return P&&P.island;};
  for(let i=0;i<n;){if(!b[i]){i++;continue;}let j=i;while(j+1<n&&b[j+1])j++;
    const len=E.s[j]-E.s[i];let hmax=0,sea=false;for(let k=i;k<=j;k++){hmax=Math.max(hmax,y[k]-Math.max(E.g0[k],wl[k]));if(wet[k]&&wl[k]===SEA_Y)sea=true;}
    const kind=len<(E.C.rail?900:400)&&hmax<26&&!sea&&(E.C===NRD_CLS.main||E.C.rail)&&!E.fb&&NRD_STONE_ISLES.has(isle((i+j)>>1))?2:1;E.bk.fill(kind,i,j+1);
    const R={i0:i,i1:j,kind,len,hmax};E.runs.push(R);
    // supports: evenly spaced (a girder's every NRD_PIER m or so, an arch's every NRD_ARCH), none between a great span's towers
    const sp=kind===2?NRD_ARCH:NRD_PIER,m=Math.max(1,Math.round(len/sp)),step=len/m;R.step=step;
    for(let q=1;q<m;q++){const k=nrdAt(E.s,E.s[i]+q*step);if(E.main&&k>E.main.ia+3&&k<E.main.ib-3)continue;if(E.main&&(Math.abs(k-E.main.ia)<=3||Math.abs(k-E.main.ib)<=3))continue;E.piers.push({k,kind});}
    if(kind===2)for(let k=i;k<=j;k++){const u=((E.s[k]-E.s[i])%step)/step;E.so[k]=y[k]-NRD_DEP[2]-NRD_RISE*step*(1-Math.sqrt(Math.max(0,1-(2*u-1)**2)));}  // (flattened half ellipses springing from the piers)
    i=j+1;}
  if(E.main){const M=E.main;E.bk.fill(3,M.ia,M.ib+1);if(!E.lowDeck)E.piers.push({k:M.ia,kind:'tower'},{k:M.ib,kind:'tower'},{k:M.ba,kind:'anchor'},{k:M.bb,kind:'anchor'});}
  for(const Q of E.piers){Q.x=E.pts[Q.k][0];Q.z=E.pts[Q.k][1];Q.E=E;const key=wrapCX(Math.floor(Q.x/CH))+','+wrapCZ(Math.floor(Q.z/CH));let L=NRD.ptiles.get(key);if(!L)NRD.ptiles.set(key,L=[]);L.push(Q);}}
// a suspension span's cable height at point i (absolute), or null outside its cables: from the towers' tops a parabola
// sagging to 2.5 m over the deck in the middle, and on the back spans down to 1.5 m over it at the anchorages
function nrdCable(E,i){const M=E.main;if(!M||E.lowDeck||i<M.ba||i>M.bb)return null;const s=E.s,H=M.M.H,yt=Math.max(E.y[M.ia],E.y[M.ib])+H;
  if(i>=M.ia&&i<=M.ib){const u=(s[i]-s[M.ia])/(s[M.ib]-s[M.ia]),lo=E.y[i]+2.5;return lo+(yt-lo)*(2*u-1)**2;}
  const [t,a]=i<M.ia?[M.ia,M.ba]:[M.ib,M.bb],v=(s[i]-s[t])/(s[a]-s[t]),lo=E.y[a]+1.5;return lo+(yt-lo)*(1-v)**1.6;}
// the nearest road to (x, z): {d: metres from its middle line (in a turning circle: as if from the middle of a road whose edge is the circle's), y: its height there, E, i, t,
// sg: which side (+1 its right), C: its class}; null if none reaches
function nrdNear(x,z){const L=NRD.grid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)));if(!L)return null;let best=null,be=1e9;
  for(const v of L){if(Array.isArray(v)){const [E,i]=v,[ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),px=ax+dx*t-x,pz=az+dz*t-z,d=Math.sqrt(px*px+pz*pz),e=d-E.C.hw-E.C.sh;
      if(e<be){be=e;best={d,y:E.y[i]+(E.y[i+1]-E.y[i])*t,E,i,t,sg:-px*dz+pz*dx<0?1:-1,C:E.C};}}
    else{const d=Math.max(0,Math.sqrt((x-v.x)*(x-v.x)+(z-v.z)*(z-v.z))-v.C.rt+v.C.hw),e=d-v.C.hw-v.C.sh;if(e<be){be=e;best={d,y:v.y,E:v.E,i:v.k,t:0,sg:1,C:v.C,N:v};}}}
  return best;}
// (nearest by how far outside its asphalt and shoulder, not its middle: an expressway's hard shoulder is nearer a slip road's middle than its own)
// the nearest point of road E0 to (x, z), or null where it doesn't reach
function nrdNearOn(x,z,E0){const L=NRD.grid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)));if(!L)return null;let best=null,bd=1e9;
  for(const v of L){if(!Array.isArray(v)||v[0]!==E0)continue;const [E,i]=v,[ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(ax+dx*t-x,az+dz*t-z);
    if(d<bd){bd=d;best={d,y:E.y[i]+(E.y[i+1]-E.y[i])*t,E,i,t,C:E.C};}}
  return best;}
// the nearest road but E (or null)
function nrdNearOther(x,z,E0){const L=NRD.grid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)));if(!L)return null;let best=null,be=1e9;
  for(const v of L){if(!Array.isArray(v)||v[0]===E0)continue;const [E,i]=v,[ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(ax+dx*t-x,az+dz*t-z),e=d-E.C.hw-E.C.sh;
    if(e<be){be=e;best={d,y:E.y[i]+(E.y[i+1]-E.y[i])*t,E,i,t,C:E.C};}}
  return best;}
// the ground levelled to the roads (nwH, js/nwland.js): h is the natural ground at (x, z)
// (near more than one road, e.g. between an expressway and its slip road: on anyone's asphalt or shoulder, that road's height;
// else each road's own levelling, weighted by how near its edge it is and faded out along its bank)
const _LV={k:[],d:[],y:[],i:[],t:[],sg:[],N:[]};
function nrdLevel(x,z,h){if(!NRD.ready)return h;const L=NRD.grid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)));if(!L)return h;
  const V=_LV;let m=0,lk=null,j=-1;
  // (each road's nearest piece: a cell lists a road's pieces one after another, so the road is looked up only when it changes;
  // distances squared until the nearest is known: a city has many roads in a cell)
  for(const v of L){let key,d2,yy,i,t,sg,N=null;
    if(Array.isArray(v)){const E=v[0];i=v[1];const P=E.pts,a=P[i],b=P[i+1],ax=a[0],az=a[1],dx=b[0]-ax,dz=b[1]-az;t=((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz);t=t<0?0:t>1?1:t;const px=ax+dx*t-x,pz=az+dz*t-z;
      d2=px*px+pz*pz;key=E;if(key===lk&&d2>=V.d[j])continue;yy=E.y[i]+(E.y[i+1]-E.y[i])*t;sg=-px*dz+pz*dx<0?1:-1;}
    else{key=v;N=v;const dd=Math.max(0,Math.sqrt((x-v.x)*(x-v.x)+(z-v.z)*(z-v.z))-v.C.rt+v.C.hw);d2=dd*dd;yy=v.y;i=v.k;t=0;sg=1;}
    if(key!==lk){j=0;while(j<m&&V.k[j]!==key)j++;if(j===m){m++;V.d[j]=1e18;V.k[j]=key;}lk=key;}
    if(d2<V.d[j]){V.d[j]=d2;V.y[j]=yy;V.i[j]=i;V.t[j]=t;V.sg[j]=sg;V.N[j]=N;}}
  for(let q=0;q<m;q++)V.d[q]=Math.sqrt(V.d[q]);
  let ae=1e9,ay=0,sw=0,sv=0,one=0,lc1=h,cap=1e9;
  for(let j=0;j<m;j++){const N=V.N[j],E=N?N.E:V.k[j],C=E.C,d=V.d[j],y=V.y[j],k=N?N.k:V.i[j]+(V.t[j]>0.5?1:0);
    if(E.bk[k])continue;  // (under a bridge: the ground as it is)
    if(!N&&E.tn[k]){if(d<NRD_TW+4)return Math.max(h,y+NRD_TTH+1.5);continue;}  // (over a tunnel: the hill, always over its roof)
    const e=d-C.hw-C.sh;if(e<=0){if(e<ae){ae=e;ay=y;}continue;}if(e<8)cap=Math.min(cap,y);  // (cap: within a grid cell (its diagonal) of a road's edge, no higher than it)
    const f=C.hw+C.sh+C.fl;let lc,fade;
    if(d<=f){lc=y-0.03;fade=1;}  // (the verge 3 cm under the road's base: a little room for the 5 m grid where a road curves and climbs)
    else{const dh=h-y;
      if(!N&&dh>0&&E.wl[V.sg[j]>0?1:0][k]){if(d>f+NRD_WT)continue;lc=y;fade=1;}  // (a retaining wall: level under it, the hill behind it)
      else{const w=Math.max(3,Math.abs(dh)*(dh>0?NRD_CUT:NRD_FILL)),tt=(d-f)/w;if(tt>=1)continue;lc=y+dh*tt*tt*(3-2*tt);fade=(1-tt)*(1-tt);}}
    const w=fade/((e+0.3)*(e+0.3));sw+=w;sv+=w*(lc-h);one++;lc1=lc;}
  // (under the asphalt, hidden: 3 cm lower too, for a road that curves while it climbs)
  if(ae<1e9)return ay-0.03;if(!one)return h;if(one===1)return lc1;return Math.min(cap,h+sv/sw);}  // (between two roads: none of the 5 m grid's triangles rising through the lower one's edge)
// the asphalt's (or the shoulder's) height at (x, z), or null off the road
// (y: the feet's height, if known: someone under a bridge isn't on its deck)
// (every road there: on a double deck the one at your height; the highest of those within reach of your feet)
const _SF={k:[],d:[],y:[],i:[],t:[],N:[],sg:[]};
function nrdSurf(x,z,y){if(!NRD.ready)return null;const L=NRD.grid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)));if(!L)return null;
  const V=_SF;let m=0;
  for(const v of L){let key,d,yy,i,t,N=null;
    let sg=1;if(Array.isArray(v)){const E=v[0];i=v[1];const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az;t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);const px=ax+dx*t-x,pz=az+dz*t-z;d=Math.sqrt(px*px+pz*pz);sg=-px*dz+pz*dx<0?1:-1;key=E;yy=E.y[i]+(E.y[i+1]-E.y[i])*t;}
    else{key=v;N=v;d=Math.max(0,Math.sqrt((x-v.x)*(x-v.x)+(z-v.z)*(z-v.z))-v.C.rt+v.C.hw);yy=v.y;i=v.k;t=0;}
    let j=0;while(j<m&&V.k[j]!==key)j++;if(j===m){m++;V.d[j]=1e9;V.k[j]=key;}
    if(d<V.d[j]){V.d[j]=d;V.y[j]=yy;V.i[j]=i;V.t[j]=t;V.N[j]=N;V.sg[j]=sg;}}
  let best=null,me=1e9;
  for(let j=0;j<m;j++){const N=V.N[j],E=N?N.E:V.k[j],C=E.C,d=V.d[j],ry=V.y[j],k=N?N.k:V.i[j]+(V.t[j]>0.5?1:0);let sf=null;me=Math.min(me,d-C.hw-C.sh);
    if(C.rail){sf=nrlSurf(E,d,ry,k,V.sg[j]>0?1:0);if(sf!==null&&E.bk[k]&&y!==undefined&&ry+NRD_Y>y+1.2)sf=null;}  // (a railway: its ballast, js/nwrail.js)
    else if(!N&&E.bk[k]){if(d<C.hw+NRD_WW-0.25&&(y===undefined||ry+NRD_Y<=y+1.2))sf=ry+NRD_Y+(d>C.hw?0.15:0);}  // (a bridge's deck: the walkways a kerb up; not for someone under it)
    else if(N?C.pv:E.pv[V.sg[j]>0?1:0][k]>0){  // (a pavement: the asphalt, then the pavement a kerb up, but not where it stops for a junction or round a turning circle)
      if(N){const r=Math.hypot(x-N.x,z-N.z);if(r<C.rt)sf=ry+NRD_Y;else if(r<C.rt+C.sh&&nrdRingOut(N,x,z))sf=ry+NRD_Y+NRD_PVH;}
      else if(d<C.hw)sf=ry+NRD_Y;else{const si=V.sg[j]>0?1:0,ss=E.s[V.i[j]]+(E.s[V.i[j]+1]-E.s[V.i[j]])*V.t[j];if(d<C.hw+E.pv[si][k]&&ss>E.t0&&ss<E.t1&&!nrdCut(E,si,ss))sf=ry+NRD_Y+NRD_PVH;}}
    else if(d<C.hw+C.sh+(!N&&E.lay?E.lay[V.sg[j]>0?1:0][k]:0))sf=ry+NRD_Y;  // (a lay-by's asphalt too)
    if(sf!==null&&(best===null||sf>best))best=sf;}
  if(best!==null)return best;
  for(const J of nrdJs(x,z))if(Math.abs(x-J.x)<J.R&&Math.abs(z-J.z)<J.R&&Math.hypot(x-J.x,z-J.z)<J.R){  // (a junction's corners)
    if(J.pave){const c=nrdCornerAt(J,x,z);if(c!==null)return c;}else if(me<(J.rf||NRD_RF)*0.45)return J.y+NRD_Y;}
  return null;}
// is s along road E's side si in a stretch where its pavement stops for a junction?
const nrdCut=(E,si,s)=>{for(const c of E.pcut[si])if(s>c[0]&&s<c[1])return true;return false;};
// is (x, z) outside the way into dead end N's turning circle (where the road's own pavement is)?
function nrdRingOut(N,x,z){const E=N.E,q=E.pts[clamp(N.k+N.dir*3,0,E.n-1)],ux=q[0]-N.x,uz=q[1]-N.z,dx=x-N.x,dz=z-N.z;
  return (ux*dx+uz*dz)/((Math.hypot(ux,uz)*Math.hypot(dx,dz))||1)<Math.cos(Math.asin(clamp(N.C.hw/N.C.rt,0,1)));}
// the surface at (x, z) in junction J's corners (a junction with pavements): the asphalt between the corner's point Q and its
// kerb's curve, the pavement beyond the curve (its width at that point); null elsewhere
function nrdCornerAt(J,x,z){for(const K of J.cn){const C=K.C;let bd=1e9,bi=0;
    for(let e=0;e+1<C.length;e++){const ax=C[e][0],az=C[e][1],dx=C[e+1][0]-ax,dz=C[e+1][1]-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(ax+dx*t-x,az+dz*t-z);if(d<bd){bd=d;bi=e;}}
    const N=K.N[bi],sd=(x-C[bi][0])*N[0]+(z-C[bi][1])*N[1],qa=(x-K.Q[0])*K.a[0]+(z-K.Q[1])*K.a[1],qb=(x-K.Q[0])*K.b[0]+(z-K.Q[1])*K.b[1];
    if(qa<-0.05||qb<-0.05||qa>K.R+NRD_PVW+0.5||qb>K.R+NRD_PVW+0.5)continue;
    if(sd<0)return nrdJy(J,x,z)+NRD_Y;if(K.w>0&&sd<K.w&&qa<K.R+0.05&&qb<K.R+0.05)return nrdJy(J,x,z)+NRD_Y+NRD_PVH;}
  return null;}
// the cells of a tile's 16 x 16 minimap picture a road covers (nwChunk): set(i, j) for each, from the stretches of this tile and
// its neighbours (each drawn every 2.5 m along and across its asphalt and pavements)
function nrdMini(cx,cz,set){if(!NRD.ready)return;const x0=cx*CH,z0=cz*CH,S=CH/16;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const T of NRD.tiles.get(wrapCX(cx+a)+','+wrapCZ(cz+b))||[]){const E=T.E;if(E.C.rail)continue;  // (railways: drawn over the minimap, nrlOnMini)
    for(let i=T.i0;i<=T.i1;i++){if(E.bk[i]||E.tn[i])continue;const W=E.C.hw+Math.max(E.C.dual?E.C.sh:0,E.pv[0][i],E.pv[1][i]);
      for(const t of [0,0.5])for(let o=-W;o<=W;o+=2.5){const x=E.pts[i][0]+(E.pts[i+1][0]-E.pts[i][0])*t+E.nrm[i][0]*o,z=E.pts[i][1]+(E.pts[i+1][1]-E.pts[i][1])*t+E.nrm[i][1]*o;set(Math.floor((x-x0)/S),Math.floor((z-z0)/S));}}}
  for(const N of NRD.ends){const R=N.C.rt;if(Math.abs(N.x-(x0+CH/2))>CH/2+R||Math.abs(N.z-(z0+CH/2))>CH/2+R)continue;for(let dx=-R;dx<=R;dx+=2.5)for(let dz=-R;dz<=R;dz+=2.5)if(dx*dx+dz*dz<=R*R)set(Math.floor((N.x+dx-x0)/S),Math.floor((N.z+dz-z0)/S));}}
// a junction's height at (x, z): level, or on the grade of the road it's on (J.gs, J.dm: its way there; a town's: js/nwtown.js)
const nrdJy=(J,x,z)=>J.y+(J.gs?J.gs*((x-J.x)*J.dm[0]+(z-J.z)*J.dm[1]):0);
// a junction's corners (nrdSetup, once every road is joined): J.cn, one each side of the side road, where its edge meets the road
// it joins (Q), a along that road away from the side road, b along the side road away from it, the kerb's curve from R along a
// to R along b bowed toward Q (C, its points; N, each one's normal away from Q: into the land), its pavement's width w; the
// pavements of both roads stop where the curve takes over (E.pcut)
function nrdCorners(J){const S=J.S,M=J.M,k=J.k,dir=k===0?1:-1,q=S.pts[clamp(k+dir*6,0,S.n-1)],jx=J.x,jz=J.z,R=J.rf||NRD_RF;
  let bx=q[0]-jx,bz=q[1]-jz;{const l=Math.hypot(bx,bz)||1;bx/=l;bz/=l;}
  const [nx,nz]=M.nrm[J.im],side=bx*nx+bz*nz>0?1:-1,tx=-nz,tz=nx,hm=M.C.hw,hs=S.C.hw,px=-bz,pz=bx,msi=side>0?1:0,sm=M.s[J.im];  // (t: back along M (its way is -t); p across the side road)
  J.cn=[];J.dm=[-tx,-tz];let ma=1e9,mb=-1e9;
  for(const sd of [-1,1]){const rx=px*sd*hs-nx*side*hm,rz=pz*sd*hs-nz*side*hm,det=tx*(-bz)-(-bx)*tz;if(Math.abs(det)<0.2)continue;
    const l=(rx*(-bz)-(-bx)*rz)/det,cx=jx+nx*side*hm+tx*l,cz=jz+nz*side*hm+tz*l,sa=Math.sign((px*tx+pz*tz)*sd)||1,ax=tx*sa,az=tz*sa;
    const p1=[cx+ax*R,cz+az*R],p2=[cx+bx*R,cz+bz*R],m=(cx-jx)*bx+(cz-jz)*bz,ssi=(k===0)===(sd>0)?1:0,wM=M.pv[msi][J.im],wS=S.pv[ssi][k],C=[],Nn=[];
    for(let e=0;e<=8;e++){const t=e/8,u=1-t;C.push([u*u*p1[0]+2*u*t*cx+t*t*p2[0],u*u*p1[1]+2*u*t*cz+t*t*p2[1]]);
      let gx=2*u*(cx-p1[0])+2*t*(p2[0]-cx),gz=2*u*(cz-p1[1])+2*t*(p2[1]-cz),g=Math.hypot(gx,gz)||1;let ox=-gz/g,oz=gx/g;if(ox*(ax+bx)+oz*(az+bz)<0){ox=-ox;oz=-oz;}Nn.push([ox,oz]);}
    const K={sd,Q:[cx,cz],a:[ax,az],b:[bx,bz],R,C,N:Nn,w:Math.max(wM,wS),wM,wS,ssi};J.cn.push(K);
    const s1=sm-((p1[0]-jx)*tx+(p1[1]-jz)*tz);ma=Math.min(ma,s1);mb=Math.max(mb,s1);
    if(wS>0){const L=m+R;S.pcut[ssi].push(k===0?[-1,L]:[S.len-L,S.len+1]);}}
  if(mb>ma)M.pcut[msi].push([ma,mb]);
  J.pave=J.cn.some(K=>K.w>0);}
// the top of a retaining wall at (x, z) (you can stand on it, coming from the hill behind), or null
function nrdWallTop(x,z){if(!NRD.ready)return null;const r=nrdNear(x,z);if(!r||r.N)return null;const C=r.C,f=C.hw+C.sh+C.fl,si=r.sg>0?1:0;
  if(r.d<=f||r.d>f+NRD_WT+NRD_SK||!r.E.wl[si][r.i]||!r.E.wl[si][r.i+1])return null;const t=r.E.wt[si][r.i]+(r.E.wt[si][r.i+1]-r.E.wt[si][r.i])*r.t-0.06;
  return r.d<=f+NRD_WT?t:t-0.24*(r.d-f-NRD_WT)/NRD_SK;}  // (on the grassed slope behind it too)
// is (x, z) m metres or more beyond a road's shoulder? (trees, plants, grass, hedges)
const _nrdJ0=[],nrdJs=(x,z)=>NRD.jgrid&&NRD.jgrid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)))||_nrdJ0;  // (the junctions whose corners may reach (x, z), within 8 m)
function nrdClear(x,z,m){if(!NRD.ready)return true;for(const J of m<=8?nrdJs(x,z):NRD.juncs)if(J.pave&&Math.abs(x-J.x)<J.R+m&&Math.abs(z-J.z)<J.R+m&&Math.hypot(x-J.x,z-J.z)<J.R+m)return false;const r=nrdNear(x,z);return !r||r.d>r.C.hw+Math.max(r.C.sh,r.N?0:r.E.pv[r.sg>0?1:0][r.i])+m+(!r.N&&r.E.lay?r.E.lay[r.sg>0?1:0][r.i]+1.5:0)||!r.N&&r.E.tn[r.i]&&r.E.tn[r.i+1];}  // (over a tunnel: the hill's own)
// the far view's ground colour c ([r, g, b] 0..1) tinted by a road through it, softly (its cells are 20 m and more)
function nrdTint(x,z,c){if(!NRD.ready)return c;const r=nrdNear(x,z);if(!r||!r.N&&(r.E.bk[r.i]||r.E.tn[r.i]))return c;const k=0.8*(1-smooth(r.C.hw,r.C.hw+12,r.d));if(k<=0)return c;
  const a=[0.31,0.32,0.34];return c.map((v,i)=>v+(a[i]-v)*k);}

// a tile's stretches of road (from nwChunk): P the props builder, boxes its solid boxes (world)
function nrdDraw(P,G,U,boxes,hl,gl,cx,cz,seats=[]){if(!NRD.ready)return;const key=wrapCX(cx)+','+wrapCZ(cz),L=NRD.tiles.get(key),X=(cx+0.5)*CH,Z=(cz+0.5)*CH,wx=(wrapCX(cx)-cx)*CH,wz=(wrapCZ(cz)-cz)*CH;
  const v=(x,y,z)=>[x-wx-X,y,z-wz-Z];
  // (a face up, its corners turned anticlockwise seen from above; m: each corner's mark across the road for the surface detail)
  const fq=(q,col,m)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],n=q[(i+1)%4];a+=p[0]*n[2]-n[0]*p[2];}if(col===NRD_LINE)P.uvy=SD_PAINT;P.quad(a>0?q.reverse():q,[0,1,0],col);P.uvy=undefined;
    if(m){const u=P.uv,n=u.length;if(a>0)m.reverse();for(let i=0;i<4;i++)u[n-7+i*2]=m[i];}};
  // (a pavement's face up, its corners' marks [along, in from the kerb] for the slabs: js/surface.js)
  const pq=(q,mk,col=NRD_PVC)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],n=q[(i+1)%4];a+=p[0]*n[2]-n[0]*p[2];}if(a>0){q=q.slice().reverse();mk=mk.slice().reverse();}P.quad(q,[0,1,0],col);sdPave(P,mk);};
  // (a face wound to face n)
  const wq=(q,n,col)=>{const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)q=[q[0],q[3],q[2],q[1]];P.quad(q,n,col);};
  for(const S of L||[]){const E=S.E,C=E.C,hw=C.hw,sh=C.hw+C.sh,f=C.hw+C.sh+C.fl;
    const at=(i,o,dy)=>v(E.pts[i][0]+E.nrm[i][0]*o,E.y[i]+dy,E.pts[i][1]+E.nrm[i][1]*o);
    const strip=(i,o0,o1,dy,col,m0,m1)=>fq([at(i,o0,dy),at(i,o1,dy),at(i+1,o1,dy),at(i+1,o0,dy)],col,m0!==undefined&&[m0,m1,m1,m0]);
    // (a point a share t of the way from point i to i+1, and a strip between shares ta and tb: where a side road stops at the road it joins)
    const atT=(i,t,o,dy)=>{const j=i+1,l=(a,b)=>a+(b-a)*t,nx=l(E.nrm[i][0],E.nrm[j][0]),nz=l(E.nrm[i][1],E.nrm[j][1]);return v(l(E.pts[i][0],E.pts[j][0])+nx*o,l(E.y[i],E.y[j])+dy,l(E.pts[i][1],E.pts[j][1])+nz*o);};
    const stripT=(i,ta,tb,o0,o1,dy,col,m0,m1)=>{if(tb-ta<1e-4)return;fq([atT(i,ta,o0,dy),atT(i,ta,o1,dy),atT(i,tb,o1,dy),atT(i,tb,o0,dy)],col,m0!==undefined&&[m0,m1,m1,m0]);};
    const mk=o=>SD_ROAD[0]+(SD_ROAD[1]-SD_ROAD[0])*(o+hw)/(2*hw);
    // a pavement (E.pv) along point i to i+1 on side si: its top a kerb up, the kerb's face, its outer edge down into the ground; not
    // where it stops for a junction (E.pcut) or a turning circle; an end face where it begins or ends along the road
    const pave=(i,si,sg)=>{const w0=E.pv[si][i]||E.pv[si][i+1],w1=E.pv[si][i+1]||w0,s0=E.s[i],s1=E.s[i+1],l=s1-s0;let pcs=[[Math.max(s0,E.t0),Math.min(s1,E.t1)]];
      for(const c of E.pcut[si]){const o=[];for(const [a,b] of pcs){if(c[1]<=a||c[0]>=b){o.push([a,b]);continue;}if(c[0]>a)o.push([a,c[0]]);if(c[1]<b)o.push([c[1],b]);}pcs=o;}
      const yk=NRD_Y+NRD_PVH,nO=[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg],nI=[-nO[0],0,-nO[2]],ux=E.pts[i+1][0]-E.pts[i][0],uz=E.pts[i+1][1]-E.pts[i][1],ul=Math.hypot(ux,uz)||1;
      for(const [a,b] of pcs){if(b-a<0.02)continue;const ta=(a-s0)/l,tb=(b-s0)/l,wa=w0+(w1-w0)*ta,wb=w0+(w1-w0)*tb;
        pq([atT(i,ta,sg*hw,yk),atT(i,ta,sg*(hw+wa),yk),atT(i,tb,sg*(hw+wb),yk),atT(i,tb,sg*hw,yk)],[[a,0],[a,wa],[b,wb],[b,0]]);
        wq([atT(i,ta,sg*hw,NRD_Y-0.01),atT(i,tb,sg*hw,NRD_Y-0.01),atT(i,tb,sg*hw,yk),atT(i,ta,sg*hw,yk)],nI,NRD_KERB);
        wq([atT(i,ta,sg*(hw+wa),-0.3),atT(i,tb,sg*(hw+wb),-0.3),atT(i,tb,sg*(hw+wb),yk),atT(i,ta,sg*(hw+wa),yk)],nO,NRD_PVC);
        for(const [e,t,w,d] of [[a===s0&&i>0&&!E.pv[si][i-1],ta,wa,-1],[b===s1&&i+2<E.n&&!E.pv[si][i+2],tb,wb,1]])if(e)
          wq([atT(i,t,sg*hw,NRD_Y-0.01),atT(i,t,sg*(hw+w),-0.3),atT(i,t,sg*(hw+w),yk),atT(i,t,sg*hw,yk)],[ux/ul*d,0,uz/ul*d],NRD_KERB);}};
    // (a junction end: nothing within the asphalt of the road it joins (cut), no lines or shoulders until its corners have turned out (cut + NRD_RF))
    let c0=-1,c1=-1;for(const J of E.jn){const c=J.M.C.hw;if(J.k===0)c0=c;else c1=E.len-c;}
    const share=(i,a,b)=>{const s0=E.s[i],l=E.s[i+1]-s0;return [clamp((a-s0)/l,0,1),clamp((b-s0)/l,0,1)];};
    const A=E.att;
    // retaining walls: coursed stone at the verge's edge, its top the ground behind it, capped; solid
    const walls=(i,bk)=>{for(const si of [0,1]){const W=E.wl[si];if(bk||E.tn[i]||!W[i]||!W[i+1])continue;const sg=si?1:-1,o=sg*f,ob=sg*(f+NRD_WT);
        const ta=E.wt[si][i],tb=E.wt[si][i+1],oc=sg*(f+0.6),gc=nwGroundCol(E.pts[i][0]+E.nrm[i][0]*ob,E.pts[i][1]+E.nrm[i][1]*ob,ta,99,1),grass=new THREE.Color(...gc).getHex();
        const p=(k,oo,y)=>v(E.pts[k][0]+E.nrm[k][0]*oo,y,E.pts[k][1]+E.nrm[k][1]*oo),nin=[-E.nrm[i][0]*sg,0,-E.nrm[i][1]*sg],nout=[-nin[0],0,-nin[2]];
        wq([p(i,o,E.y[i]-0.3),p(i+1,o,E.y[i+1]-0.3),p(i+1,o,tb),p(i,o,ta)],nin,NRD_STONE);  // (its face, toward the road)
        wq([p(i,o,ta),p(i+1,o,tb),p(i+1,oc,tb),p(i,oc,ta)],[0,1,0],NRD_CAP);  // (its coping)
        wq([p(i,oc,ta-0.06),p(i+1,oc,tb-0.06),p(i+1,ob,tb-0.06),p(i,ob,ta-0.06)],[0,1,0],grass);wq([p(i,oc,ta),p(i+1,oc,tb),p(i+1,oc,tb-0.06),p(i,oc,ta-0.06)],nout,NRD_CAP);  // (behind it, the hill's grass over its top)
        {const os=sg*(f+NRD_WT+NRD_SK);wq([p(i,ob,ta-0.06),p(i+1,ob,tb-0.06),p(i+1,os,tb-0.3),p(i,os,ta-0.3)],[0,1,0],grass);}  // (behind it, grass sloping onto the hill: the ground's 5 m grid dips there between the level under the wall and the hill)
        if(i%2===0){const j=Math.min(i+2,E.n-1),[ax,az]=E.pts[i],[bx,bz]=E.pts[j],[nx,nz]=E.nrm[i],dx=bx-ax,dz=bz-az,o2=sg*(f+NRD_WT/2);  // (solid: a turned box every 4 m)
          boxes.push(oBoxMake((ax+bx)/2+nx*o2,(az+bz)/2+nz*o2,Math.atan2(-dz,dx),Math.hypot(dx,dz)/2+0.1,NRD_WT/2,Math.max(ta,tb),Math.min(E.y[i],E.y[j])-1));}}};
    for(let i=S.i0;i<=S.i1;i++){const s=E.s[i];if(s+NRD_STEP<=E.t0||s>=E.t1)continue;
      if(E.tn[i]&&E.tn[i+1]){nrdTube(E,i,U,G,boxes,hl,v);continue;}  // (in a tunnel: its own lit tube, on the underground mesh)
      if(C.rail){const bk=E.bk[i]&&E.bk[i+1]?E.bk[i]:0;nrlDraw(E,i,bk,wq,P,boxes,v,G,hl,gl,seats);if(bk)nrdDeck(E,i,bk,at,strip,wq,P,G,boxes,hl,gl,v);walls(i,bk);continue;}  // (a railway: its ballast and track, js/nwrail.js)
      const [ta,tb]=share(i,c0<0?-1e9:c0,c1<0?1e9:c1),[la,lb]=share(i,c0<0?-1e9:c0+NRD_RF,c1<0?1e9:c1-NRD_RF);if(tb<=ta)continue;
      // a slip road beside its expressway: only the part of its asphalt outside the expressway's (o: its middle's offset from the expressway's)
      let o0=-hw,o1=hw,gap=1e9,inner=0;const ao=A?(A.o[i]+A.o[i+1])/2:NaN;
      if(!isNaN(ao)){const hX=A.X.C.hw;inner=A.sg>0?0:1;gap=Math.abs(ao)-hw-hX;if(A.sg>0)o0=Math.max(-hw,hX-ao);else o1=Math.min(hw,-hX-ao);
        // (the gore while it's narrow: asphalt between the two, hatched)
        if(gap>0&&gap<A.X.C.sh+C.sh+0.2){const qa=A.sg>0?hX-ao:-hX-ao,qb=A.sg>0?-hw:hw;stripT(i,ta,tb,qa,qb,NRD_Y-0.002,NRD_ASPH);if(i%3===0)stripT(i,0,0.25,qa,qb,NRD_Y+0.01,NRD_LINE);}}
      if(o1>o0+0.01)stripT(i,ta,tb,o1,o0,NRD_Y,NRD_ASPH,mk(o1),mk(o0));
      // (into the road it joins a little, just under its asphalt: where it meets it at a slant, no wedge of ground between)
      // (and a metre wider just under its corners where it bends as it meets the road, so no sliver of ground shows between its edge and the corner)
      if(C.pv)for(const [c,lo] of [[c0,true],[c1,false]])if(c>=0){const L=c+NRD_TRF+4,[xa,xb]=lo?share(i,c,L):share(i,E.len-L,c);if(xb>xa)for(const sg of [-1,1])stripT(i,xa,xb,sg*(hw-0.1),sg*(hw+1.1),NRD_Y-0.006,NRD_ASPH);}
      for(const [c,lo] of [[c0,true],[c1,false]])if(c>=0&&!A){const ext=C.hw+1,[xa,xb]=lo?share(i,c-ext,c):share(i,c,c+ext);if(xb>xa)stripT(i,xa,xb,hw,-hw,NRD_Y-0.005,NRD_ASPH);}
      const bk=E.bk[i]&&E.bk[i+1]?E.bk[i]:0;if(bk){nrdDeck(E,i,bk,at,strip,wq,P,G,boxes,hl,gl,v);}
      else for(const sg of [-1,1]){const si=sg>0?1:0;if(E.pv[si][i]>0||E.pv[si][i+1]>0){pave(i,si,sg);continue;}if(E.mouth[si][i]||E.noSh[si][i])continue;
        if(!isNaN(ao)&&(si===inner?gap<A.X.C.sh+C.sh+0.2:Math.abs(ao)+hw<A.X.C.hw))continue;
        if(E.lay&&(E.lay[si][i]>0.02||E.lay[si][i+1]>0.02)){const w0=sh+E.lay[si][i],w1=sh+E.lay[si][i+1];  // (a lay-by: asphalt out to its edge, a kerb down to the verge)
          fq([atT(i,la,sg*hw,NRD_Y-0.002),atT(i,la,sg*w0,NRD_Y-0.002),atT(i,lb,sg*w1,NRD_Y-0.002),atT(i,lb,sg*hw,NRD_Y-0.002)],NRD_ASPH);
          wq([atT(i,la,sg*w0,NRD_Y-0.002),atT(i,lb,sg*w1,NRD_Y-0.002),atT(i,lb,sg*w1,-0.25),atT(i,la,sg*w0,-0.25)],[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg],0xa8a49a);continue;}
        stripT(i,la,lb,sg*sh,sg*hw,NRD_Y-0.004,NRD_GRAVEL);
        const n=[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg];if(lb>la)wq([atT(i,la,sg*sh,NRD_Y-0.004),atT(i,lb,sg*sh,NRD_Y-0.004),atT(i,lb,sg*sh,-0.25),atT(i,la,sg*sh,-0.25)],n,NRD_GRAVEL);}  // (the shoulder's edge, down into the verge)
      // lines: a solid edge line each side (broken at a side road's mouth, dashed beside a slip road), a dashed line down the middle (3 m in 12);
      // an expressway's: the edge lines beside its hard shoulders, the inner edge lines by the barrier, dashes between its lanes (6 m in 18)
      if(s>E.t0+2&&s<E.t1-2&&lb>la){const ln=(a,b)=>stripT(i,la,lb,a,b,NRD_Y+0.012,NRD_LINE);
        if(C.dual){const eo=hw-C.hs,lo=C.med+C.lw;
          for(const sg of [-1,1]){const si=sg>0?1:0;if(!E.attL[si][i]||s%6<3)ln(sg*(eo+0.1),sg*(eo-0.1));ln(sg*(C.med+0.2),sg*C.med);if(s%18<6)ln(sg*(lo+0.07),sg*(lo-0.07));}}
        else{for(const sg of [-1,1]){const si=sg>0?1:0;if(E.mouth[si][i]||E.pv[si][i]>0)continue;if(!isNaN(ao)&&si===inner&&gap<-0.3)continue;if(E.lay&&E.lay[si][i]>0.02&&s%6>=3)continue;ln(sg*(hw-0.2),sg*(hw-0.35));}
          if(C===NRD_CLS.main&&s%12<3)ln(0.07,-0.07);}}
      // an expressway's middle: a concrete barrier (stopping short of a dead end's turning circle); solid in 8 m pieces
      if(C.dual&&s>E.t0+30&&s<E.t1-30){const bh=0.85,b0=0.3,b1=0.1,bc=0xbab6ad,j=i+1;
        for(const sg of [-1,1]){const n=[E.nrm[i][0]*sg,0.35,E.nrm[i][1]*sg];wq([at(i,sg*b0,NRD_Y),at(j,sg*b0,NRD_Y),at(j,sg*b1,NRD_Y+bh),at(i,sg*b1,NRD_Y+bh)],n,bc);}
        wq([at(i,-b1,NRD_Y+bh),at(j,-b1,NRD_Y+bh),at(j,b1,NRD_Y+bh),at(i,b1,NRD_Y+bh)],[0,1,0],0xcfccc4);
        if(i%4===0){const k=Math.min(i+4,E.n-1),[ax,az]=E.pts[i],[cx,cz]=E.pts[k];boxes.push(oBoxMake((ax+cx)/2,(az+cz)/2,Math.atan2(-(cz-az),cx-ax),Math.hypot(cx-ax,cz-az)/2+0.1,0.3,Math.max(E.y[i],E.y[k])+NRD_Y+bh,Math.min(E.y[i],E.y[k])-1));}}
      walls(i,bk);}}
  for(const Q of NRD.ptiles.get(key)||[])nrdSupport(Q,P,G,boxes,v,wq);
  for(const Po of NRD.portals)if(wrapCX(Math.floor(Po.x/CH))+','+wrapCZ(Math.floor(Po.z/CH))===key)nrdPortal(Po,P,boxes,v,wq);
  // the ends: a turning circle, and a barrier across the way on (the road isn't built beyond yet)
  for(const N of NRD.ends){if(wrapCX(Math.floor(N.x/CH))+','+wrapCZ(Math.floor(N.z/CH))!==key)continue;const y=N.y+NRD_Y-0.006,seg=36,RT=N.C.rt;
    for(let a=0;a<seg;a++){const t0=a/seg*Math.PI*2,t1=(a+1)/seg*Math.PI*2,R=RT,r1=RT-0.35,r2=RT-0.5;
      fq([v(N.x,y,N.z),v(N.x+Math.cos(t0)*R,y,N.z+Math.sin(t0)*R),v(N.x+Math.cos(t1)*R,y,N.z+Math.sin(t1)*R),v(N.x+Math.cos(t1)*R,y,N.z+Math.sin(t1)*R)],NRD_ASPH);
      if(N.C.pv)continue;
      fq([v(N.x+Math.cos(t0)*r2,y+0.016,N.z+Math.sin(t0)*r2),v(N.x+Math.cos(t0)*r1,y+0.016,N.z+Math.sin(t0)*r1),v(N.x+Math.cos(t1)*r1,y+0.016,N.z+Math.sin(t1)*r1),v(N.x+Math.cos(t1)*r2,y+0.016,N.z+Math.sin(t1)*r2)],NRD_LINE);}
    if(N.E.bk[N.k]){nrdLedge(N,P,boxes,v,wq);continue;}  // (on a bridge's deck: a platform with a railing all round)
    if(N.C.pv){nrdRing(N,pq,wq,v);continue;}  // (a street's: a pavement round it, no barrier)
    // the barrier: red and white boards on posts across the far side of the circle
    const E=N.E,k=N.k,j=clamp(k+N.dir*4,0,E.n-1),dx=(E.pts[k][0]-E.pts[j][0]),dz=(E.pts[k][1]-E.pts[j][1]),l=Math.hypot(dx,dz)||1,fx=dx/l,fz=dz/l,rx=-fz,rz=fx;
    const bx=N.x+fx*(RT+1.2),bz=N.z+fz*(RT+1.2),nq=Math.round(RT*0.4);
    for(let q=-nq;q<=nq;q++){const [lx,,lz]=v(bx+rx*q*1.1,0,bz+rz*q*1.1);if(q%2===0)P.cyl(lx,N.y,lz,0.07,1.05,0x5a5650,6);
      if(q<nq)for(const sd of [-1,1]){const p=(a,y)=>v(bx+rx*a+fx*sd*0.05,N.y+y,bz+rz*a+fz*sd*0.05);wq([p(q*1.1,0.62),p(q*1.1+1.1,0.62),p(q*1.1+1.1,0.95),p(q*1.1,0.95)],[fx*sd,0,fz*sd],(q+8)%2?0xd8342c:0xf2f0ea);}}
    boxes.push(oBoxMake(bx,bz,Math.atan2(-rz,rx),nq*1.1+0.6,0.3,N.y+1.2,N.y-1));}
  // junctions: the corners where a side road's edges turn out to meet the road it joins, and a give-way line across it
  for(const J of NRD.juncs)if(J.key===key)nrdJunc(J,fq,v,pq,wq);
  nxwDraw(key,P,G,boxes,hl,gl,v,wq);  // (an expressway's toll plazas and signs: js/nwxway.js)
  nrsDraw(key,P,G,boxes,hl,gl,seats,v,wq);nslDraw(key,P,boxes,v);npkDraw(key,P,G,boxes,hl,gl,seats,v,wq);nsqDraw(key,P,G,boxes,hl,gl,seats,v,wq);}  // (a city's riverside parks and market square: js/nwpark.js, js/nwsquare.js)
    // (and the traffic lights' poles: js/nwsignals.js)  // (signs, barriers, posts, lamps, power lines, lay-bys' furniture: js/nwroadside.js)
// a junction's corners (nrdDraw): J.S the side road ending (its end J.k) on J.M's middle at J.im. At each corner Q, where
// the side road's edge crosses the main road's asphalt edge, the asphalt is filled out to a curve from NRD_RF along the
// main road's edge to NRD_RF along the side road's (a fan from Q); and a give-way line across the side road
function nrdJunc(J,fq,v,pq,wq){const S=J.S,M=J.M,y=J.y+NRD_Y-0.003,k=J.k,dir=k===0?1:-1,q=S.pts[clamp(k+dir*6,0,S.n-1)],jx=J.x,jz=J.z;
  if(J.cn){const Y=(x,z,dy)=>nrdJy(J,x,z)+dy,V=(p,dy)=>v(p[0],Y(p[0],p[1],dy),p[1]),ya=NRD_Y-0.003,yp=NRD_Y+NRD_PVH;  // (from nrdCorners: the fan of asphalt, and a pavement round the kerb's curve; on the grade of the road it's on)
    for(const K of J.cn){const C=K.C,Q=V(K.Q,ya);for(let e=0;e+1<C.length;e++)fq([Q,V(C[e],ya),V(C[e+1],ya),V(C[e+1],ya)],NRD_ASPH);
      if(K.w>0){let al=0;const W=e=>{const t=e/(C.length-1);return K.wM>0&&K.wS>0?K.wM+(K.wS-K.wM)*t:K.w;};
        for(let e=0;e+1<C.length;e++){const a=C[e],b=C[e+1],na=K.N[e],nb=K.N[e+1],wa=W(e),wb=W(e+1),l=Math.hypot(b[0]-a[0],b[1]-a[1]),oa=[a[0]+na[0]*wa,a[1]+na[1]*wa],ob=[b[0]+nb[0]*wb,b[1]+nb[1]*wb];
          pq([V(a,yp),V(oa,yp),V(ob,yp),V(b,yp)],[[al,0],[al,wa],[al+l,wb],[al+l,0]]);
          const nm=[(na[0]+nb[0])/2,0,(na[1]+nb[1])/2];wq([V(a,ya-0.01),V(b,ya-0.01),V(b,yp),V(a,yp)],[-nm[0],0,-nm[2]],NRD_KERB);
          wq([V(oa,-0.3),V(ob,-0.3),V(ob,yp),V(oa,yp)],nm,NRD_PVC);al+=l;}}}
    const ql=Math.hypot(q[0]-jx,q[1]-jz)||1,bx=(q[0]-jx)/ql,bz=(q[1]-jz)/ql,px=-bz,pz=bx,hm=M.C.hw,hs=S.C.hw,d=hm+0.6;
    for(let w=-hs+0.3;w<hs-0.3;w+=1.0){const p=(o,dd)=>V([jx+bx*dd+px*o,jz+bz*dd+pz*o],ya+0.015);fq([p(w,d),p(w+0.6,d),p(w+0.6,d+0.3),p(w,d+0.3)],NRD_LINE);}
    return;}
  let bx=q[0]-jx,bz=q[1]-jz;{const l=Math.hypot(bx,bz)||1;bx/=l;bz/=l;}  // (b: along the side road away from the main road)
  const [nx,nz]=M.nrm[J.im],side=bx*nx+bz*nz>0?1:-1,tx=-nz,tz=nx,hm=M.C.hw,hs=S.C.hw,R=NRD_RF,px=-bz,pz=bx;  // (t along the main road; p across the side road)
  for(const sd of [-1,1]){
    // (Q: n*side*hm + t*l = b*m + p*sd*hs, solved for l and m)
    const rx=px*sd*hs-nx*side*hm,rz=pz*sd*hs-nz*side*hm,det=tx*(-bz)-(-bx)*tz;if(Math.abs(det)<0.2)continue;
    const l=(rx*(-bz)-(-bx)*rz)/det,cx=jx+nx*side*hm+tx*l,cz=jz+nz*side*hm+tz*l,sa=Math.sign((px*tx+pz*tz)*sd)||1,ax=tx*sa,az=tz*sa;  // (a: along the main road away from the side road)
    const p1x=cx+ax*R,p1z=cz+az*R,p2x=cx+bx*R,p2z=cz+bz*R,seg=6,Q=v(cx,y,cz),C=[];
    for(let e=0;e<=seg;e++){const t=e/seg,u=1-t;C.push(v(u*u*p1x+2*u*t*cx+t*t*p2x,y,u*u*p1z+2*u*t*cz+t*t*p2z));}  // (a curve from p1 to p2 bowed toward Q)
    for(let e=0;e<seg;e++)fq([Q,C[e],C[e+1],C[e+1]],NRD_ASPH);}
  // (the give-way line: broken, across the side road just outside the main road's asphalt)
  const d=hm+0.6;for(let w=-hs+0.3;w<hs-0.3;w+=1.0){const p=(o,dd)=>v(jx+bx*dd+px*o,y+0.015,jz+bz*dd+pz*o);fq([p(w,d),p(w+0.6,d),p(w+0.6,d+0.3),p(w,d+0.3)],NRD_LINE);}}
// a street's turning circle (nrdDraw): a pavement round it, from where its road's kerbs meet the circle on round the far side,
// joined to the road's own pavements by a triangle each side
function nrdRing(N,pq,wq,v){const E=N.E,C=N.C,q=E.pts[clamp(N.k+N.dir*3,0,E.n-1)],ti=Math.atan2(q[1]-N.z,q[0]-N.x),te=Math.asin(clamp(C.hw/C.rt,0,1)),w=C.sh,R=C.rt,y0=N.y+NRD_Y,yp=y0+NRD_PVH;
  const seg=28,a0=ti+te,a1=ti+Math.PI*2-te,P=(a,r,y)=>v(N.x+Math.cos(a)*r,y,N.z+Math.sin(a)*r);
  for(let e=0;e<seg;e++){const a=a0+(a1-a0)*e/seg,b=a0+(a1-a0)*(e+1)/seg,ca=Math.cos((a+b)/2),sa=Math.sin((a+b)/2);
    pq([P(a,R,yp),P(a,R+w,yp),P(b,R+w,yp),P(b,R,yp)],[[a*R,0],[a*R,w],[b*R,w],[b*R,0]]);
    wq([P(a,R,y0-0.01),P(b,R,y0-0.01),P(b,R,yp),P(a,R,yp)],[-ca,0,-sa],NRD_KERB);wq([P(a,R+w,N.y-0.3),P(b,R+w,N.y-0.3),P(b,R+w,yp),P(a,R+w,yp)],[ca,0,sa],NRD_PVC);}
  // (the gap between the ring's end and the road's own pavement's end, each side)
  const se=N.dir>0?E.t0:E.t1,p=nrdPt(E,se);
  for(const [a,sg] of [[a0,1],[a1,-1]]){const side=((Math.cos(a)*(p.nx)+Math.sin(a)*(p.nz))>0)?1:-1,o=[p.x+p.nx*side*(C.hw+w),p.z+p.nz*side*(C.hw+w)];
    pq([P(a,R,yp),P(a,R+w,yp),v(o[0],yp,o[1]),v(o[0],yp,o[1])],[[0,0],[0,w],[0,w],[0,w]]);}}
// a point s along road E: where, its right, its height
function nrdPt(E,s){const i=clamp(nrdAt(E.s,s)-(E.s[nrdAt(E.s,s)]>s?1:0),0,E.n-2),t=clamp((s-E.s[i])/(E.s[i+1]-E.s[i]),0,1),l=(a,b)=>a+(b-a)*t;
  return {x:l(E.pts[i][0],E.pts[i+1][0]),z:l(E.pts[i][1],E.pts[i+1][1]),nx:l(E.nrm[i][0],E.nrm[i+1][0]),nz:l(E.nrm[i][1],E.nrm[i+1][1]),y:l(E.y[i],E.y[i+1]),i};}
// a turned box in a tile (v: world to the tile's own coordinates): middle (x, z), u its way along (unit), half lengths
// along and across, from y0 to y1; sides and top (bottom too if `bot`)
function nrdObox(wq,v,x,z,ux,uz,hu,hv,y0,y1,col,bot){const vx=-uz,vz=ux,c=(a,b,y)=>v(x+ux*a*hu+vx*b*hv,y,z+uz*a*hu+vz*b*hv);
  wq([c(1,-1,y0),c(1,1,y0),c(1,1,y1),c(1,-1,y1)],[ux,0,uz],col);wq([c(-1,-1,y0),c(-1,1,y0),c(-1,1,y1),c(-1,-1,y1)],[-ux,0,-uz],col);
  wq([c(-1,1,y0),c(1,1,y0),c(1,1,y1),c(-1,1,y1)],[vx,0,vz],col);wq([c(-1,-1,y0),c(1,-1,y0),c(1,-1,y1),c(-1,-1,y1)],[-vx,0,-vz],col);
  wq([c(-1,-1,y1),c(1,-1,y1),c(1,1,y1),c(-1,1,y1)],[0,1,0],col);if(bot)wq([c(-1,-1,y0),c(1,-1,y0),c(1,1,y0),c(-1,1,y0)],[0,-1,0],col);}
// one 2 m stretch of a bridge's deck (nrdDraw): walkways a kerb up either side of the road, parapets (solid in 8 m pieces),
// the deck's sides and underside (a stone arch's: its spandrel walls down to the arch, the arch's barrel), lamps every
// 30 m on a girder or suspension deck; on a suspension bridge its cables and hangers
function nrdDeck(E,i,bk,at,strip,wq,P,G,boxes,hl,gl,v){const C=E.C,hw=C.hw,BW=hw+NRD_WW,arch=bk===2,top=NRD_Y+(arch?1.0:1.05),dep=NRD_DEP[bk],j=i+1;
  const pc=arch?NRD_ARCHC:NRD_CON,wc=arch?NRD_ARCHC:NRD_WALK,[na,ma]=E.nrm[i];
  const yy=(k,o,yabs)=>v(E.pts[k][0]+E.nrm[k][0]*o,yabs,E.pts[k][1]+E.nrm[k][1]*o);
  for(const sg of [-1,1]){const n=[na*sg,0,ma*sg],im=[-n[0],0,-n[2]],oi=sg*(BW-0.25),o=sg*BW;
    strip(i,oi,sg*hw,NRD_Y+0.15,wc);wq([at(i,sg*hw,NRD_Y),at(j,sg*hw,NRD_Y),at(j,sg*hw,NRD_Y+0.15),at(i,sg*hw,NRD_Y+0.15)],im,NRD_CDARK);  // (a walkway and its kerb)
    wq([at(i,oi,NRD_Y+0.15),at(j,oi,NRD_Y+0.15),at(j,oi,top),at(i,oi,top)],im,pc);wq([at(i,oi,top),at(j,oi,top),at(j,o,top),at(i,o,top)],[0,1,0],arch?0xb8ac98:0xd8d5cd);  // (the parapet)
    if(arch)wq([yy(i,o,E.so[i]),yy(j,o,E.so[j]),at(j,o,top),at(i,o,top)],n,pc);  // (a spandrel wall, down to the arch)
    else wq([at(i,o,-dep),at(j,o,-dep),at(j,o,top),at(i,o,top)],n,bk===3?NRD_STEEL:pc);}
  // (the underside: wound to face down, lit as if facing up, so it's in the deck's shadow but not black)
  const under=(q,col)=>{wq(q,[0,-1,0],col);const nn=P.n,m=nn.length;for(let e=0;e<4;e++){nn[m-12+e*3]=0;nn[m-11+e*3]=1;nn[m-10+e*3]=0;}};
  if(arch)under([yy(i,-BW,E.so[i]),yy(i,BW,E.so[i]),yy(j,BW,E.so[j]),yy(j,-BW,E.so[j])],0x8f8574);
  else under([at(i,-BW,-dep),at(i,BW,-dep),at(j,BW,-dep),at(j,-BW,-dep)],NRD_CDARK);
  if(i%4===0){const k=Math.min(i+4,E.n-1),[ax,az]=E.pts[i],[cx,cz]=E.pts[k],dx=cx-ax,dz=cz-az,L=Math.hypot(dx,dz)||1,h=Math.atan2(-dz,dx),y0=Math.min(E.y[i],E.y[k]),y1=Math.max(E.y[i],E.y[k]);
    for(const sg of [-1,1]){const oo=sg*(BW-0.12),mx=(ax+cx)/2+(na+E.nrm[k][0])/2*oo,mz=(az+cz)/2+(ma+E.nrm[k][1])/2*oo;boxes.push(oBoxMake(mx,mz,h,L/2+0.1,0.14,y1+top,y0-dep));}}
  // an abutment where the bridge meets the bank: a face across from the parapet's top down into the ground
  for(const [k,dir] of [[i,-1],[j,1]])if(!E.bk[k+dir]&&k+dir>=0&&k+dir<E.n){const [px,pz]=E.pts[k],[nx,nz]=E.nrm[k],ux=-nz,uz=nx,g=Math.min(E.g0[k],E.y[k]-2)-1.5;
    wq([yy(k,-BW,g),yy(k,BW,g),yy(k,BW,E.y[k]+top),yy(k,-BW,E.y[k]+top)],[ux*dir,0,uz*dir],arch?NRD_ARCHC:NRD_CDARK);}
  // lamps every 30 m, on alternate sides, leaning over the road (night lights: hl; halos: gl)
  if(!arch&&!C.rail&&i%15===0&&!(E.uv&&E.uv[i])){const side=(i/15)%2?1:-1,[px,pz]=E.pts[i],x=px+na*side*(BW-0.12),z=pz+ma*side*(BW-0.12),[lx,,lz]=v(x,0,z),y=E.y[i]+top;
    P.cyl(lx,y,lz,0.09,5.6,0x3e444c,8,0.07,{top:false});P.tube(lx,y+5.6,lz,lx-na*side*1.5,y+5.8,lz-ma*side*1.5,0.06,0.06,0x3e444c,6);
    const hx=x-na*side*1.5,hz=z-ma*side*1.5,[gx,,gz]=v(hx,0,hz);G.box(gx,y+5.55,gz,0.45,0.15,0.45,0xfff1cc);hl.push(hx,y+5.5,hz,18,0.5);gl.push(hx,y+5.5,hz,1.6,1,0.93,0.75);}
  // an upper deck (E.ovk: the lower road's point under each of its points, or -1): lights under it every 20 m, and struts
  // every 12 m from it down to the lower deck's edges (the lower deck hangs from it on the suspension span)
  if(E.ovk&&E.ovk[i]>=0){const F=E.lowRoad,q=E.ovk[i],uy=E.y[i]-dep-0.05,[fx,fz]=F.pts[q],[fnx,fnz]=F.nrm[q],FW=F.C.hw+NRD_WW;
    if(i%10===0){const [gx,,gz]=v(fx,0,fz);G.box(gx,uy-0.12,gz,0.6,0.1,1.2,0xfff1d8);hl.push(fx,F.y[q]+5,fz,16,0.4);}
    if(i%6===0)for(const sg of [-1,1]){const a2=v(fx+fnx*sg*(FW+0.35),F.y[q]+NRD_Y-0.2,fz+fnz*sg*(FW+0.35));P.tube(a2[0],a2[1],a2[2],a2[0],uy,a2[2],0.16,0.16,NRD_STEEL,6);}}
  // a suspension bridge's main cables, one each side just outside the parapets, and hangers down to the deck every 12 m
  const ca=nrdCable(E,i),cb=nrdCable(E,j);if(ca!==null&&cb!==null)for(const sg of [-1,1]){const o=sg*(BW+0.35),p0=yy(i,o,ca),p1=yy(j,o,cb);P.tube(p0[0],p0[1],p0[2],p1[0],p1[1],p1[2],0.42,0.42,NRD_STEEL,8);
    if(i%6===0&&ca-E.y[i]>3.2){const q=yy(i,o,E.y[i]+top);P.tube(q[0],q[1],q[2],p0[0],p0[1],p0[2],0.07,0.07,NRD_STEEL,5);}}}
// one 2 m stretch of a tunnel's tube (nrdDraw), on the underground mesh U (tunMat: unlit, the light of its lamps baked
// into the colours, so it looks the same day and night): asphalt and lines, walkways a kerb up, walls in two bands, the
// vault; a lamp at the top of the wall every 8 m on alternate sides (glowing, a night light), a green exit sign every
// 100 m; the walls solid in 8 m pieces
const NRD_TL=(s,b,h)=>{let L=0;for(let k=Math.ceil((s-16)/8)*8;k<=s+16;k+=8){const side=(k/8)%2?1:-1,ds=s-k,w=Math.sign(b)===side?1:0.55,dv=Math.max(0,NRD_TWH+0.3-h)*0.1;L+=w*Math.exp(-ds*ds/30)/(1+dv);}return clamp(0.22+0.55*L,0,1.05);};
function nrdTube(E,i,U,G,boxes,hl,v){const j=i+1,hw=E.C.hw,TW=NRD_TW,y0=E.y[i],y1=E.y[j];
  const pt=(k,b,h)=>v(E.pts[k][0]+E.nrm[k][0]*b,E.y[k]+h,E.pts[k][1]+E.nrm[k][1]*b);
  const col=(c,k,b,h)=>{const L=NRD_TL(E.s[k],b,h);return [((c>>16)&255)/255*L,((c>>8)&255)/255*L,(c&255)/255*L];};
  // (a band between two points of the cross-section, (b, h) each, as a face toward n's side: n given in the section's terms, [across, up])
  const band=(b0,h0,b1,h1,c,ny)=>{const p=[pt(i,b0,h0),pt(i,b1,h1),pt(j,b1,h1),pt(j,b0,h0)],cs=[col(c,i,b0,h0),col(c,i,b1,h1),col(c,j,b1,h1),col(c,j,b0,h0)];
    // (wound so its front faces the tube's inside: the middle of the section, a little up)
    const nb=-(b0+b1)/2,nh=NRD_TWH-(h0+h1)/2,[na,ma]=E.nrm[i],n=ny!==undefined?[0,ny,0]:[na*nb,nh,ma*nb],ln=Math.hypot(...n)||1;
    const e1=[p[1][0]-p[0][0],p[1][1]-p[0][1],p[1][2]-p[0][2]],e2=[p[2][0]-p[0][0],p[2][1]-p[0][1],p[2][2]-p[0][2]];let q=p,cc=cs;
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0){q=[p[0],p[3],p[2],p[1]];cc=[cs[0],cs[3],cs[2],cs[1]];}
    const b=U.p.length/3;for(let e=0;e<4;e++){U.p.push(...q[e]);U.n.push(n[0]/ln,n[1]/ln,n[2]/ln);U.c.push(...cc[e]);U.uv.push(0.02,0.48);}U.i.push(b,b+1,b+2,b,b+2,b+3);};
  const s=E.s[i],Y=NRD_Y;
  if(E.C.rail){// (a railway's: slab track, a concrete slab under each track with its rails, ballast between and beside: js/nwrail.js)
    band(-hw,Y,hw,Y,NRL_BALC,1);for(const g of [-NRL_G,NRL_G]){band(g-1.3,NRL_SLP,g+1.3,NRL_SLP,NRL_SLPC,1);for(const sg of [-1,1])band(g+sg*1.3,NRL_SLP,g+sg*1.3,Y,0x837e75);
      for(const r of [-NRL_GA,NRL_GA])band(g+r-0.036,NRL_TOP,g+r+0.036,NRL_TOP,NRL_HEAD,1);}}
  else{band(-hw,Y,hw,Y,0x45484d,1);
    band(hw-0.2,Y+0.012,hw-0.35,Y+0.012,0xe6e6e0,1);band(-hw+0.35,Y+0.012,-hw+0.2,Y+0.012,0xe6e6e0,1);if(s%12<3)band(0.07,Y+0.012,-0.07,Y+0.012,0xe6e6e0,1);}
  for(const sg of [-1,1]){band(sg*hw,Y,sg*hw,Y+NRD_TKB,0x77746e);band(sg*hw,Y+NRD_TKB,sg*TW,Y+NRD_TKB,0x8d8a84,1);
    band(sg*TW,Y+NRD_TKB,sg*TW,Y+1.4,0x56606a);band(sg*TW,Y+1.4,sg*TW,Y+NRD_TWH,0xc9c3b6);}  // (up to the vault's foot: NRD_Y + NRD_TWH)
  for(let a=0;a<12;a++){const b0=-TW+2*TW*a/12,b1=-TW+2*TW*(a+1)/12;band(b0,NRD_Y+nrdVault(b0),b1,NRD_Y+nrdVault(b1),0x80858b);}
  // lamps, signs
  if(i%4===0){const side=(i/4)%2?1:-1,[x,,z]=pt(i,side*(TW-0.12),0);G.box(x,y0+NRD_TWH+0.15,z,0.5,0.14,0.5,0xfff1d8);
    const [px,pz]=E.pts[i];hl.push(px+E.nrm[i][0]*side*(TW-0.4),y0+NRD_TWH,pz+E.nrm[i][1]*side*(TW-0.4),12,0.35);}
  if(i%50===25){const [x,,z]=pt(i,TW-0.06,0);G.box(x,y0+2.2,z,0.12,0.35,0.7,0x30d060);}
  if(i%4===0){const k=Math.min(i+4,E.n-1),[ax,az]=E.pts[i],[cx,cz]=E.pts[k],dx=cx-ax,dz=cz-az,L=Math.hypot(dx,dz)||1,h=Math.atan2(-dz,dx),ya=Math.min(y0,E.y[k]);
    for(const sg of [-1,1]){const o=sg*(TW+0.25),mx=(ax+cx)/2+E.nrm[i][0]*o,mz=(az+cz)/2+E.nrm[i][1]*o;boxes.push(oBoxMake(mx,mz,h,L/2+0.1,0.25,Math.max(y0,E.y[k])+NRD_TTH,ya-1));}}}
// a tunnel's portal (nrdDraw, the tile it's in): a concrete apron in front, a stone headwall across with the arch cut out
// of it, its top over the hillside (Po.T), a block reaching 8 m back over the tube's mouth (the ground's cells across its
// line are left out: nrdHole), wing walls along the cutting; solid beside the arch
const NRD_HEAD=0x8c877d,NRD_HEADD=0x6f6a62;
function nrdPortal(Po,P,boxes,v,wq){const {x,z,y,ux,uz,nx,nz,T}=Po,TW=NRD_TW,B=TW+8.8,at=(a,b,h)=>v(x+ux*a+nx*b,h,z+uz*a+nz*b);
  wq([at(-6,-B,y+NRD_Y-0.03),at(-6,B,y+NRD_Y-0.03),at(0,B,y+NRD_Y-0.03),at(0,-B,y+NRD_Y-0.03)],[0,1,0],NRD_CON);  // (the apron)
  const bs=[];for(let b=-B;b<B-1e-6;b+=0.5)bs.push(b);bs.push(B);for(let a=0;a<=12;a++)bs.push(-TW+2*TW*a/12);bs.sort((a,b)=>a-b);  // (slices, with breaks exactly at the tube's walls)
  if(Po.lo<y-0.6)wq([at(0,-TW,Po.lo),at(0,TW,Po.lo),at(0,TW,y-0.5),at(0,-TW,y-0.5)],[-ux,0,-uz],NRD_HEAD);  // (under the mouth, down the cliff)
  for(let q=0;q+1<bs.length;q++){const b=bs[q],b1=bs[q+1];if(b1-b<1e-6)continue;const inside=(b+b1)/2,lo=c=>Math.abs(inside)<TW?y+NRD_Y+nrdVaultP(c):Po.lo;
    wq([at(0,b,lo(b)),at(0,b1,lo(b1)),at(0,b1,T),at(0,b,T)],[-ux,0,-uz],Math.abs(inside)<TW+0.6?NRD_HEADD:NRD_HEAD);}  // (the face, a slice at a time round the arch; a darker ring round it)
  wq([at(0,-B,T),at(0,B,T),at(8,B,T),at(8,-B,T)],[0,1,0],NRD_HEAD);
  {const hw=Po.E.C.hw;for(const sg of [-1,1])wq([at(0,sg*hw,y+NRD_Y-0.05),at(0,sg*TW,y+NRD_Y-0.05),at(0,sg*TW,y+NRD_Y+NRD_TKB),at(0,sg*hw,y+NRD_Y+NRD_TKB)],[-ux,0,-uz],NRD_CDARK);}  // (the walkways' ends)
  for(const sg of [-1,1])wq([at(0,sg*B,Po.lo),at(8,sg*B,Po.lo),at(8,sg*B,T),at(0,sg*B,T)],[nx*sg,0,nz*sg],NRD_HEAD);
  wq([at(8,-B,y),at(8,B,y),at(8,B,T),at(8,-B,T)],[ux,0,uz],NRD_HEAD);
  // the wing walls: from the headwall's top down along the cutting
  for(const sg of [-1,1]){const lo=Math.max(y+1.2,nwH(x-ux*6+nx*sg*(B+1),z-uz*6+nz*sg*(B+1))+0.3);
    wq([at(-6,sg*B,Math.min(y-0.3,Po.lo)),at(0,sg*B,Math.min(y-0.3,Po.lo)),at(0,sg*B,T),at(-6,sg*B,lo)],[-nx*sg,0,-nz*sg],NRD_HEAD);
    wq([at(-6,sg*B,lo),at(0,sg*B,T),at(0,sg*(B+0.7),T),at(-6,sg*(B+0.7),lo)],[0,1,0],NRD_HEADD);
    boxes.push(oBoxMake(x+ux*4+nx*sg*(TW+3.2),z+uz*4+nz*sg*(TW+3.2),Math.atan2(-uz,ux),4,3,T,y-1));}}
// the turning circle at the end of a road out on a bridge (the tunnel's ledge over the fjord): its underside, a fascia,
// a railing all round but where the road comes in (solid), struts back down to the rock under the road
function nrdLedge(N,P,boxes,v,wq){const E=N.E,R=N.C.rt,y=N.y,seg=36,k0=clamp(N.k+N.dir*6,0,E.n-1),inA=Math.atan2(E.pts[k0][1]-N.z,E.pts[k0][0]-N.x);
  for(let a=0;a<seg;a++){const t0=a/seg*Math.PI*2,t1=(a+1)/seg*Math.PI*2,p=(t,r,h)=>v(N.x+Math.cos(t)*r,y+h,N.z+Math.sin(t)*r),tm=(t0+t1)/2;
    const q=[p(t0,R+0.6,-1.4),p(t0,0,-1.4),p(t1,0,-1.4),p(t1,R+0.6,-1.4)];wq(q,[0,-1,0],NRD_CDARK);{const nn=P.n,m=nn.length;for(let e=0;e<4;e++){nn[m-12+e*3]=0;nn[m-11+e*3]=1;nn[m-10+e*3]=0;}}  // (underneath, lit as if facing up)
    wq([p(t0,R+0.6,NRD_Y),p(t1,R+0.6,NRD_Y),p(t1,R,NRD_Y),p(t0,R,NRD_Y)],[0,1,0],NRD_WALK);
    wq([p(t0,R+0.6,-1.4),p(t1,R+0.6,-1.4),p(t1,R+0.6,NRD_Y),p(t0,R+0.6,NRD_Y)],[Math.cos(tm),0,Math.sin(tm)],NRD_CON);  // (the fascia)
    let d=Math.abs(tm-inA)%(Math.PI*2);if(d>Math.PI)d=Math.PI*2-d;if(d<0.42)continue;  // (no railing where the road comes in)
    wq([p(t0,R+0.45,NRD_Y),p(t1,R+0.45,NRD_Y),p(t1,R+0.45,NRD_Y+1.1),p(t0,R+0.45,NRD_Y+1.1)],[-Math.cos(tm),0,-Math.sin(tm)],NRD_STEEL);
    wq([p(t0,R+0.45,NRD_Y),p(t1,R+0.45,NRD_Y),p(t1,R+0.45,NRD_Y+1.1),p(t0,R+0.45,NRD_Y+1.1)],[Math.cos(tm),0,Math.sin(tm)],NRD_STEEL);
    if(a%2===0){const bx=N.x+Math.cos(tm)*(R+0.45),bz=N.z+Math.sin(tm)*(R+0.45);boxes.push([bx-0.9,bz-0.9,bx+0.9,bz+0.9,y+1.2,y-1.5]);}}
  // struts: from under the rim back and down to the rock under the road behind
  const kb=clamp(N.k+N.dir*Math.round(30/NRD_STEP),0,E.n-1),[bx,bz]=E.pts[kb],by=Math.min(E.y[kb]-18,nwH(bx,bz));
  for(const t of [inA+0.9,inA-0.9,inA+Math.PI*0.75,inA-Math.PI*0.75]){const a=v(N.x+Math.cos(t)*(R-1),y-1.4,N.z+Math.sin(t)*(R-1)),b=v(bx+Math.cos(t)*3,by,bz+Math.sin(t)*3);P.tube(a[0],a[1],a[2],b[0],b[1],b[2],0.35,0.35,NRD_STEEL,8);}}
// a bridge's support standing in a tile (nrdDraw): a girder bridge's pier (two round columns on a footing, a crosshead
// under the deck), a stone arch's pier (to the arches' springing), a suspension bridge's tower (two legs from a caisson
// in the sea, three cross beams, red lights on top) or a cable's anchorage (a concrete block each side); solid
function nrdSupport(Q,P,G,boxes,v,wq){const E=Q.E,k=Q.k,C=E.C,BW=C.hw+NRD_WW,[x,z]=[Q.x,Q.z],[nx,nz]=E.nrm[k],ux=-nz,uz=nx,yd=E.y[k],gr=nwH(x,z),base=Math.min(gr,SEA_Y)-0.5;
  if(Q.kind===1){const dep=NRD_DEP[1],top=yd-dep;if(top-gr<1.2||top-gr>90)return;  // (over 90 m: cantilevered, no pier)
    for(const sg of [-1,1]){const px=x+nx*sg*(C.hw-0.9),pz=z+nz*sg*(C.hw-0.9),[lx,,lz]=v(px,0,pz),r=top-base>25?1.5:1.1;P.cyl(lx,base,lz,r,top-1.1-base,NRD_CON,12);boxes.push([px-r,pz-r,px+r,pz+r,top,base]);}
    nrdObox(wq,v,x,z,ux,uz,1.1,BW-0.4,top-1.2,top,NRD_CDARK,true);
    if(E.ovk&&E.ovk[k]>=0){const yl=E.lowRoad.y[E.ovk[k]]-NRD_DEP[1];nrdObox(wq,v,x,z,ux,uz,1.1,BW-0.4,yl-1.2,yl,NRD_CDARK,true);}  // (and one under the deck below)
    if(gr<SEA_Y+0.3)nrdObox(wq,v,x,z,ux,uz,2.4,C.hw+0.6,Math.min(gr,SEA_Y)-1,SEA_Y+1.2,NRD_CDARK);}  // (a footing just out of the water)
  else if(Q.kind===2){const R=E.runs.find(R=>k>=R.i0&&k<=R.i1),spr=yd-NRD_DEP[2]-NRD_RISE*R.step;if(spr<gr-0.5)return;
    nrdObox(wq,v,x,z,ux,uz,1.0,BW,base,spr+0.05,NRD_ARCHC);nrdObox(wq,v,x,z,ux,uz,1.3,BW+0.25,base,Math.min(spr-1,gr+1.2),0x8f8574);boxes.push(oBoxMake(x,z,Math.atan2(-uz,ux),1.0,BW,spr,base));}
  else if(Q.kind==='tower'){const M=E.main.M,yt=Math.max(E.y[E.main.ia],E.y[E.main.ib])+M.H,lo=BW+2.6;
    nrdObox(wq,v,x,z,ux,uz,7,lo+4,Math.min(gr,SEA_Y)-1,SEA_Y+3,NRD_CDARK);  // (the caisson)
    for(const sg of [-1,1]){const px=x+nx*sg*lo,pz=z+nz*sg*lo;nrdObox(wq,v,px,pz,ux,uz,2.6,1.9,SEA_Y+3,yt+1,NRD_STEEL);boxes.push(oBoxMake(px,pz,Math.atan2(-uz,ux),2.6,1.9,yt,SEA_Y-1));
      const [gx,,gz]=v(px,0,pz);G.box(gx,yt+1,gz,0.5,0.4,0.5,0xff2a1a);}  // (a red light on each leg)
    const yb=E.ovk&&E.ovk[k]>=0?E.lowRoad.y[E.ovk[k]]-NRD_DEP[3]:yd-NRD_DEP[3];  // (with a deck below: the lowest beam under that)
    for(const [a,b] of [[yb-2.2,yb],[yd+M.H*0.5-1.4,yd+M.H*0.5+1.4],[yt-3.2,yt+1]])nrdObox(wq,v,x,z,ux,uz,2.2,lo,a,b,NRD_STEEL,true);}
  else if(Q.kind==='anchor'){for(const sg of [-1,1]){const px=x+nx*sg*(BW+3.4),pz=z+nz*sg*(BW+3.4);nrdObox(wq,v,px,pz,ux,uz,8,3,base,yd+3.5,NRD_CON);boxes.push(oBoxMake(px,pz,Math.atan2(-uz,ux),8,3,yd+3.5,base));}}}
// the bridges from afar: loaded tiles draw them only near you, so each bridge's deck, piers, towers and cables are also
// a plain shape on the far hills' material (hazy, js/terrain.js), a child of terFar (shown and hidden with it); every
// part lies just inside the real one, so where a tile is drawn the real bridge covers it
const NRD_FAR={m:null};
function nrdFarMake(){if(NRD_FAR.m){terFar.remove(NRD_FAR.m);NRD_FAR.m.geometry.dispose();NRD_FAR.m=null;}
  const p=[],n=[],c=[],idx=[],cl=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];
  const quad=(q,nm,col)=>{const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*nm[0]+(e1[2]*e2[0]-e1[0]*e2[2])*nm[1]+(e1[0]*e2[1]-e1[1]*e2[0])*nm[2]<0)q=[q[0],q[3],q[2],q[1]];
    const b=p.length/3;for(const v of q){p.push(...v);n.push(...nm);c.push(...col);}idx.push(b,b+1,b+2,b,b+2,b+3);};
  const v=(x,y,z)=>[x,y,z],wq=(q,nm,h)=>quad(q,nm,cl(h));
  for(const E of NRD.roads.concat(NRD.rails||[])){const BW=E.C.hw+NRD_WW-0.1;
    for(const R of E.runs)for(let i=R.i0;i<R.i1;i+=4){const j=Math.min(i+4,R.i1),dep=NRD_DEP[R.kind]-0.1,at=(k,o,dy)=>[E.pts[k][0]+E.nrm[k][0]*o,E.y[k]+dy,E.pts[k][1]+E.nrm[k][1]*o];
      const col=cl(R.kind===2?NRD_ARCHC:NRD_CON);quad([at(i,-BW,NRD_Y-0.08),at(i,BW,NRD_Y-0.08),at(j,BW,NRD_Y-0.08),at(j,-BW,NRD_Y-0.08)],[0,1,0],cl(NRD_ASPH));  // (under the real asphalt)
      for(const sg of [-1,1])quad([at(i,sg*BW,-dep),at(j,sg*BW,-dep),at(j,sg*BW,NRD_Y+0.9),at(i,sg*BW,NRD_Y+0.9)],[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg],col);
      // (cables: a ribbon each side, a metre deep)
      const ca=nrdCable(E,i),cb=nrdCable(E,j);if(ca!==null&&cb!==null)for(const sg of [-1,1]){const o=sg*(BW+0.4),A=(k,yy)=>[E.pts[k][0]+E.nrm[k][0]*o,yy,E.pts[k][1]+E.nrm[k][1]*o];
        quad([A(i,ca-0.4),A(j,cb-0.4),A(j,cb+0.4),A(i,ca+0.4)],[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg],cl(NRD_STEEL));}}
    // (the supports, a little thinner than the real ones)
    for(const Q of E.piers){const k=Q.k,[x,z]=[Q.x,Q.z],[nx,nz]=E.nrm[k],ux=-nz,uz=nx,yd=E.y[k],gr=nwH(x,z),base=Math.min(gr,SEA_Y)-0.5,BWr=E.C.hw+NRD_WW;
      if(Q.kind===1){const hh=yd-NRD_DEP[1]-gr;if(hh>1.2&&hh<=90)for(const sg of [-1,1])nrdObox(wq,v,x+nx*sg*(E.C.hw-0.9),z+nz*sg*(E.C.hw-0.9),ux,uz,0.8,0.8,base,yd-NRD_DEP[1]-0.1,NRD_CON);}  // (its two columns, inside the real ones)
      else if(Q.kind===2){const R=E.runs.find(R=>k>=R.i0&&k<=R.i1),spr=yd-NRD_DEP[2]-NRD_RISE*R.step;if(spr>gr)nrdObox(wq,v,x,z,ux,uz,0.9,BWr-0.1,base,spr,NRD_ARCHC);}
      else if(Q.kind==='tower'){const M=E.main.M,yt=Math.max(E.y[E.main.ia],E.y[E.main.ib])+M.H,lo=BWr+2.6;
        for(const sg of [-1,1])nrdObox(wq,v,x+nx*sg*lo,z+nz*sg*lo,ux,uz,2.4,1.7,SEA_Y,yt+0.8,NRD_STEEL);
        for(const [a,b] of [[yd+M.H*0.5-1.2,yd+M.H*0.5+1.2],[yt-3,yt+0.8]])nrdObox(wq,v,x,z,ux,uz,2.0,lo,a,b,NRD_STEEL);}}}
  if(!p.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
  g.setAttribute('col',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeBoundingSphere();
  NRD_FAR.m=new THREE.Mesh(g,terFarMat);NRD_FAR.m.frustumCulled=false;NRD_FAR.m.layers.enable(REFL_LAYER);terFar.add(NRD_FAR.m);}
// the maps: the built roads as lines (the minimap in world metres, the big map through bmX/bmZ)
function nrdOnMini(mg,F){if(!NRD.ready)return;mg.lineCap='round';mg.lineJoin='round';const R=MINI_R+40;
  for(const E of NRD.roads){mg.strokeStyle=E.C.dual?'#b86a2c':'#3a3d43';mg.lineWidth=E.C.hw*2+1;mg.beginPath();let on=false;
    for(let i=0;i<E.n;i+=3){const [x,z]=E.pts[i];if(Math.abs(x-F.x)>R||Math.abs(z-F.z)>R){on=false;continue;}on?mg.lineTo(x,z):mg.moveTo(x,z);on=true;}mg.stroke();}
  nrlOnMini(mg,F);}  // (the railways: js/nwrail.js)
// (expressways orange, as on the plan's map)
function nrdOnMap(g,ox,oz,s){if(!NRD.ready)return;const d=BM.dpr,st=Math.max(1,Math.round(3/(s*NRD_STEP)));g.lineCap='round';g.lineJoin='round';
  for(const [w,c,cx] of [[2.6,'rgba(60,52,40,.8)','#8a3b14'],[1.6,'#f4e7b8','#f7a63c']])for(const E of NRD.roads){g.strokeStyle=E.C.dual?cx:c;g.lineWidth=Math.max(w*d,(E.C.hw*2+(w>2?2:0))*s);g.beginPath();
    for(let i=0;i<E.n;i+=st){const [x,z]=E.pts[i];i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));}const [x,z]=E.pts[E.n-1];g.lineTo(bmX(x+ox),bmZ(z+oz));g.stroke();}
  nrdTunMap(g,ox,oz,s);nrlOnMap(g,ox,oz,s);}  // (tunnels dashed over it; the railways: js/nwrail.js)

// a tunnel on the big map: its stretch dashed over the road's line, grey
function nrdTunMap(g,ox,oz,s){const d=BM.dpr;for(const E of NRD.roads)for(const T of E.truns){g.strokeStyle='rgba(110,104,96,.95)';g.lineWidth=Math.max(3*d,(E.C.hw*2+3)*s);g.setLineDash([5*d,4*d]);g.beginPath();
  for(let i=T.i0;i<=T.i1;i+=4){const [x,z]=E.pts[i];i===T.i0?g.moveTo(bmX(x+ox),bmZ(z+oz)):g.lineTo(bmX(x+ox),bmZ(z+oz));}g.stroke();g.setLineDash([]);}}
// how far the ground as the 5 m grid draws it comes up through the asphalt (m; negative: it stays under), sampled every
// metre along each road, five points across: the worst and where
function nrdGrass(E,skip){const S=CH/16,C=new Map(),gh=(i,j)=>{const k=i+','+j;let h=C.get(k);if(h===undefined)C.set(k,h=nwH(i*S,j*S));return h;};
  let worst=-1e9,at=null;
  for(let i=0;i+1<E.n;i++)if(!E.bk[i]&&!E.bk[i+1]&&!E.tn[i]&&!E.tn[i+1])for(const t of [0,0.5])for(const o of [-0.98,-0.5,0,0.5,0.98]){if(skip&&skip(i))continue;  // (skip: e.g. a railway's level crossings, under the road's asphalt)
  // (not on a bridge: the ground isn't under it)
const p=E.pts[i],q=E.pts[i+1],o2=o*(E.C.hw+E.C.sh-0.05);
    const x=p[0]+(q[0]-p[0])*t+E.nrm[i][0]*o2,z=p[1]+(q[1]-p[1])*t+E.nrm[i][1]*o2;if(nrdHole(Math.floor(x/S)*S,Math.floor(z/S)*S,Math.floor(x/S)*S+S,Math.floor(z/S)*S+S))continue;  // (a cell left out at a portal: not drawn)
    const ya=E.y[i]+(E.y[i+1]-E.y[i])*t+NRD_Y,u=x/S,w=z/S,a=Math.floor(u),b=Math.floor(w),fx=u-a,fz=w-b;
    const g=fz>fx?gh(a,b)+fz*(gh(a,b+1)-gh(a,b))+fx*(gh(a+1,b+1)-gh(a,b+1)):gh(a,b)+fx*(gh(a+1,b)-gh(a,b))+fz*(gh(a+1,b+1)-gh(a+1,b));
    if(g-ya>worst){worst=g-ya;at=[Math.round(x),Math.round(z)];}}
  return {worst:+worst.toFixed(3),at};}
// the console's check after changing the roads
function nrdCheck(grass=true){return NRD.roads.map(E=>{const P=E.pts;let mn=1e9,at=null,gr=0,sea=1e9,cut=0,fill=0,walls=0;
  for(let i=5;i+5<E.n;i++){const a=P[i-5],b=P[i],c=P[i+5],s=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
    const R=s<1e-6?1e9:Math.hypot(b[0]-a[0],b[1]-a[1])*Math.hypot(c[0]-b[0],c[1]-b[1])*Math.hypot(c[0]-a[0],c[1]-a[1])/(2*s);if(R<mn){mn=R;at=b.map(Math.round);}}
  for(let i=1,a=0;i<E.n;i++){if(E.s[i]-E.s[a]<1.9)continue;gr=Math.max(gr,Math.abs(E.y[i]-E.y[a])/(E.s[i]-E.s[a]));a=i;}  // (over 2 m at least: the last point can be a few centimetres on)
  for(let i=0;i<E.n;i++){const [x,z]=P[i];if(!E.bk[i])sea=Math.min(sea,nwDist(x,z));cut=Math.max(cut,E.g[i]-E.y[i]);fill=Math.max(fill,E.y[i]-E.g[i]);}
  for(const W of E.wl)for(let i=1;i<E.n;i++)if(W[i]&&!W[i-1])walls++;
  const r={road:E.name,length:Math.round(E.len),bend:Math.round(mn),at,bendOk:mn>=E.C.rmin,grade:+(gr*100).toFixed(1),gradeOk:gr<=E.C.grade+1e-6,sea:Math.round(sea),seaOk:sea>0,
    cut:+cut.toFixed(1),fill:+fill.toFixed(1),walls,setupMs:+NRD.ms.toFixed(1),
    // (bridges: kind, length, highest over the ground or water, the least clearance over water under the deck)
    bridges:E.runs.map(R=>{let cl=1e9;for(let k=R.i0;k<=R.i1;k++){const [x,z]=P[k],w=nwDist(x,z)<6?SEA_Y:nwWaterAt(x,z);if(w!==null)cl=Math.min(cl,E.y[k]-NRD_DEP[E.bk[k]]-w);}
      return {kind:['','girder','stone arch','suspension'][R.kind]+(E.main&&R.i0<=E.main.ia&&R.i1>=E.main.ib?' + suspension main span':''),length:Math.round(R.len),high:Math.round(R.hmax),clear:cl<1e8?+cl.toFixed(1):null,at:P[R.i0].map(Math.round)};}),
    tunnels:E.truns.map(T=>{let cov=0;for(let k=T.i0;k<=T.i1;k++)cov=Math.max(cov,E.g0[k]-E.y[k]);return {length:Math.round(T.len),deepest:Math.round(cov),from:E.pts[T.i0].map(Math.round),to:E.pts[T.i1].map(Math.round)};}),
    mainSpan:E.main?{name:E.main.M.name,span:Math.round(E.s[E.main.ib]-E.s[E.main.ia]),clear:+Math.min(...Array.from({length:E.main.ib-E.main.ia+1},(_,q)=>E.y[E.main.ia+q]-NRD_DEP[3]-SEA_Y)).toFixed(1)}:null};
  if(grass)r.grass=nrdGrass(E);return r;});}
export {NRD_AREAS,NRD_CLS,NRD_STEP,NRD_Y,NRD_RT,NRD_CELL,NRD_SHORE,NRD_MINY,NRD_CUT,NRD_FILL,NRD_WALL,NRD_WT,NRD_SK,
  NRD_ASPH,NRD_LINE,NRD_GRAVEL,NRD_STONE,NRD_CAP,NRD,nrdKey,nrdWallTop,nrdHoleAt,nrdLines,nrdBox,nrdSetup,nrdNear,
  nrdLevel,nrdSurf,nrdClear,nrdTint,nrdDraw,nrdOnMini,nrdOnMap,nrdGrass,nrdCheck,NRD_BH,NRD_CLR,NRD_RCLR,NRD_BG,NRD_WW,
  NRD_PIER,NRD_ARCH,NRD_DEP,NRD_STONE_ISLES,NRD_MAIN,NRD_CON,NRD_CDARK,NRD_WALK,NRD_ARCHC,NRD_STEEL,nrdTileHas,nrdAt,
  nrdBridges,nrdCable,nrdObox,nrdDeck,nrdSupport,NRD_FAR,nrdFarMake,NRD_RISE,NRD_TC,NRD_TW,NRD_TWH,NRD_TTH,NRD_TG,
  NRD_TKB,nrdTunLine,nrdTunnels,nrdHole,nrdVault,nrdTubeAt,nrdTunFloor,nrdTunCeil,nrdTunIn,NRD_TL,nrdTube,NRD_HEAD,
  NRD_HEADD,nrdPortal,nrdLedge,nrdTunMap,nrdVaultP,NRD_XWAYS,NRD_RF,nrdRoad,nrdProfile,nrdFinish,nrdNearOther,_LV,
  nrdJunc,NRD_VC,NRD_DDY,nrdNearOn,_SF,nrdDeckOver,NRD_LBR,NRD_LBW,NRD_LBL,NRD_LBT,nrdLaybys,NRD_PVH,NRD_PVW,NRD_PVC,
  NRD_KERB,nrdCut,nrdRingOut,nrdCornerAt,nrdCorners,nrdRing,nrdPt,nrdJy,nrdMini,_nrdJ0,nrdJs,NRD_TRF,nrdGridAdd,
  nrdIndex,nrdIndexEnd,nrdIndexJunc,nrdUnindexEnd,nrdFinishG};
// a tunnel's tube is a space (js/v2space.js): its ceiling keeps the camera under the vault; in it you're indoors (no rain)
// and underground (no sun, no sea; the camera close)
addSpace({name:'new world tunnels',ceil:nrdTunCeil,indoor:nrdTunIn,under:nrdTunIn});
// on a lower deck (step R3: the free road under the expressway on the Great Strait Bridge) the deck above is a ceiling,
// and keeps the rain off
function nrdDeckOver(x,z,y){if(!NRD.ready||y===undefined)return null;for(const E of NRD.roads){if(!E.ovk)continue;const r=nrdNearOn(x,z,E);if(!r)continue;const k=r.i+(r.t>0.5?1:0);
    if(E.ovk[k]>=0&&E.bk[k]&&r.d<E.C.hw+NRD_WW&&y<r.y-3&&y>r.y-NRD_DDY-3)return r.y-NRD_DEP[E.bk[k]]-0.15;}return null;}
addSpace({name:'new world double decks',ceil:nrdDeckOver,indoor:(x,z,y)=>nrdDeckOver(x,z,y)!==null});

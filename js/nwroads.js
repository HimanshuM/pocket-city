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
import {SD_PAINT,SD_ROAD} from './surface.js';
import {MINI_R} from './v2.js';
import {nwWaterAt} from './nwwater.js';
import {_nwT,nwGroundCol,nwH} from './nwland.js';
import {addSpace} from './v2space.js';
import {rdSpline} from './v2roads.js';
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
const NRD_AREAS=[[45.0,14.0,47.2,25.0],[10.5,9.5,13.2,11.0]];
// classes: half width of the asphalt, the shoulder, the level grass verge beyond; steepest grade; tightest bend wanted (m)
const NRD_CLS={main:{name:'main road',hw:3.6,sh:1.0,fl:5,grade:0.08,rmin:150}};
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
const NRD={roads:[],ends:[],grid:new Map(),tiles:new Map(),ptiles:new Map(),cover:new Set(),portals:[],ready:false,ms:0,wallH:0};  // (ptiles: piers, towers and anchorages by the tile they stand in)  // (wallH: a lower depth for walls, to try them out from the console)

// the plan's main roads in the area, joined where one's end is another's start (or end)
// (and the plan's TUNNELS lines, each a road of its own: L.tun)
function nrdLines(){const inA=l=>NRD_AREAS.some(A=>l.every(([x,y])=>x>=A[0]&&x<=A[2]&&y>=A[1]&&y<=A[3])),near=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<0.06;
  const L=NW.MAIN.filter(inA).map(l=>l.slice()),T=NW.TUNNELS.filter(inA).map(l=>Object.assign(l.slice(),{tun:true}));
  for(let go=true;go;){go=false;
    for(let i=0;i<L.length&&!go;i++)for(let j=0;j<L.length&&!go;j++){if(i===j)continue;const a=L[i],b=L[j],ae=a[a.length-1];let m=null;
      if(near(ae,b[0]))m=[...a,...b.slice(1)];else if(near(ae,b[b.length-1]))m=[...a,...b.slice(0,-1).reverse()];else if(near(a[0],b[0]))m=[...a.slice().reverse(),...b.slice(1)];
      if(m){L[i]=m;L.splice(j,1);go=true;}}}
  return L.concat(T);}
// a moving average over w points either side (it never makes a slope steeper than the steepest it averages)
function nrdBox(y,w){const n=y.length,c=new Float64Array(n+1);for(let i=0;i<n;i++)c[i+1]=c[i]+y[i];
  return Array.from(y,(_,i)=>{const a=Math.max(0,i-w),b=Math.min(n-1,i+w);return (c[b+1]-c[a])/(b-a+1);});}

function nrdSetup(){if(!NEW_WORLD||!NWW.ready)return;const t0=performance.now();NRD.ready=false;NRD.roads.length=0;NRD.ends.length=0;NRD.grid.clear();NRD.tiles.clear();NRD.ptiles.clear();NRD.cover.clear();NRD.portals.length=0;
  for(const l of nrdLines()){const C=NRD_CLS.main;let W=l.map(([mx,my])=>NW.toWorld(mx,my)),ty=null;
    if(l.tun){W=nrdTunLine(W);ty=W.y;const D=[W[0]];for(let i=1;i<W.length;i++){const [a,b]=W[i-1],[c,d]=W[i],m=Math.ceil(Math.hypot(c-a,d-b)/40);for(let k=1;k<=m;k++)D.push([a+(c-a)*k/m,b+(d-b)*k/m]);}W=D;}  // (in pieces of 40 m or less: a smooth line through a long piece then a short one overshoots)  // (a tunnel road: a steady grade from its start, on out of the far hillside onto a ledge)
    let P=rdSpline(W,false);
    if(!l.tun){let a=0,b=P.length-1;while(a<b&&nwDist(P[a][0],P[a][1])<NRD_SHORE)a++;while(b>a&&nwDist(P[b][0],P[b][1])<NRD_SHORE)b--;P=P.slice(a,b+1);}
    const n=P.length;if(n<30)continue;
    const E={C,pts:P,n,name:l.tun?'tunnel road':C.name,tun:!!l.tun},s=new Float64Array(n);for(let i=1;i<n;i++)s[i]=s[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);E.s=s;E.len=s[n-1];
    E.nrm=P.map((p,i)=>{const q=P[Math.max(0,i-1)],r=P[Math.min(n-1,i+1)],dx=r[0]-q[0],dz=r[1]-q[1],l=Math.hypot(dx,dz)||1;return [-dz/l,dx/l];});  // (the right of the way it runs)
    // its height
    const g0=P.map(([x,z])=>nwH(x,z)),g=g0.map(v=>Math.max(NRD_MINY,v));E.g=g;E.g0=g0;
    let y=nrdBox(nrdBox(g,50),50);const gs=C.grade*NRD_STEP*0.98;
    for(let i=1;i<n;i++)y[i]=clamp(y[i],y[i-1]-gs,y[i-1]+gs);for(let i=n-2;i>=0;i--)y[i]=clamp(y[i],y[i+1]-gs,y[i+1]+gs);
    y=nrdBox(nrdBox(y,10),10);
    if(ty)for(let i=0;i<n;i++)y[i]=ty[0]+ty[1]*s[i];  // (a tunnel road: a straight grade from its start)
    // over water the deck must clear it (req: the least height there), and under a great span ships; raised to that
    // and eased back down at most NRD_BG a metre either side (each pass keeps the slope within it), smoothed for gentle
    // crests, raised again
    const wet=new Uint8Array(n),wl=new Float64Array(n).fill(SEA_Y),req=new Float64Array(n).fill(-1e9);
    for(let i=0;i<n;i++){const [x,z]=P[i],d=nwDist(x,z),w=nwWaterAt(x,z);
      if(d<6){wet[i]=1;req[i]=SEA_Y+NRD_CLR+NRD_DEP[1];}else if(w!==null){wet[i]=1;wl[i]=w;req[i]=w+NRD_RCLR+NRD_DEP[1];}}
    E.main=null;for(const M of NRD_MAIN){const [mx,mz]=NW.toWorld(M.at[0],M.at[1]);let im=-1,dm=300;for(let i=0;i<n;i++){const dd=Math.hypot(P[i][0]-mx,P[i][1]-mz);if(dd<dm){dm=dd;im=i;}}
      if(im<0)continue;const ia=nrdAt(s,s[im]-M.span/2),ib=nrdAt(s,s[im]+M.span/2);E.main={M,ia,ib,ba:nrdAt(s,s[ia]-M.back),bb:nrdAt(s,s[ib]+M.back)};
      for(let i=ia;i<=ib;i++)req[i]=SEA_Y+M.clr+NRD_DEP[3];}
    const gb=NRD_BG*NRD_STEP,spread=()=>{for(let i=0;i<n;i++)y[i]=Math.max(y[i],req[i]);for(let i=1;i<n;i++)y[i]=Math.max(y[i],y[i-1]-gb);for(let i=n-2;i>=0;i--)y[i]=Math.max(y[i],y[i+1]-gb);};
    spread();y=nrdBox(nrdBox(y,10),10);spread();
    // dead ends: level over the turning circle and a little before it
    const hold=Math.ceil((NRD_RT+6)/NRD_STEP);for(let i=0;i<hold;i++){y[i]=y[hold];y[n-1-i]=y[n-1-hold];}
    E.y=y;nrdBridges(E,wet,wl);nrdTunnels(E);
    E.t0=Math.sqrt(NRD_RT*NRD_RT-C.hw*C.hw);E.t1=E.len-E.t0;  // (the asphalt strips stop where they meet the turning circles)
    for(const [k,dir] of [[0,1],[n-1,-1]]){const [x,z]=P[k],N={x,z,y:y[k],E,k,dir,C};NRD.ends.push(N);(E.ends||(E.ends=[])).push(N);}
    // retaining walls: where the cutting at the verge's edge (each side) would be deeper than NRD_WALL, for at least 16 m
    const f=C.hw+C.sh+C.fl;E.wl=[0,1].map(si=>{const sg=si?1:-1,w=new Uint8Array(n);
      for(let i=0;i<n;i++){const [x,z]=P[i],[nx,nz]=E.nrm[i];w[i]=nwH(x+nx*sg*(f+NRD_WT+1),z+nz*sg*(f+NRD_WT+1))-y[i]>(NRD.wallH||NRD_WALL)&&i>hold&&i<n-1-hold?1:0;}
      const o=w.slice();for(let i=0;i<n;i++)if(o[i])for(let j=Math.max(hold+1,i-3);j<=Math.min(n-2-hold,i+3);j++)w[j]=1;  // (a little longer each end)
      for(let i=0;i<n;){if(!w[i]){i++;continue;}let j=i;while(j<n&&w[j])j++;if(j-i<8)w.fill(0,i,j);i=j;}
      return w;});
    // (each wall's top: the natural ground just behind it, a little over it)
    E.wt=[0,1].map(si=>{const sg=si?1:-1,t=new Float32Array(n);for(let i=0;i<n;i++)if(E.wl[si][i]){const [x,z]=P[i],[nx,nz]=E.nrm[i],o=sg*(f+NRD_WT+0.5);t[i]=Math.max(y[i]+1,nwH(x+nx*o,z+nz*o))+0.25;}return t;});
    // how far the levelling reaches from its middle (for the grid): the verge, and the bank back to the ground out to 40 m
    E.reach=new Float32Array(n);
    for(let i=0;i<n;i++){const [x,z]=P[i],[nx,nz]=E.nrm[i];let dh=Math.abs(g[i]-y[i]);
      for(const o of [f+3,f+12,f+25,f+40])for(const sg of [-1,1])dh=Math.max(dh,Math.abs(nwH(x+nx*sg*o,z+nz*sg*o)-y[i]));
      E.reach[i]=f+NRD_WT+Math.min(70,dh*Math.max(NRD_CUT,NRD_FILL))+4;}
    NRD.roads.push(E);}
  // the grid: each 32 m cell lists the pieces whose levelling can reach it, and the ends whose turning circle can
  const add=(gx,gz,v)=>{const k=nrdKey(gx,gz);let L=NRD.grid.get(k);if(!L)NRD.grid.set(k,L=[]);L.push(v);};
  for(const E of NRD.roads)for(let i=0;i+1<E.n;i++){const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],R=Math.max(E.reach[i],E.reach[i+1]);
    for(let gx=Math.floor((Math.min(ax,bx)-R)/NRD_CELL);gx<=Math.floor((Math.max(ax,bx)+R)/NRD_CELL);gx++)for(let gz=Math.floor((Math.min(az,bz)-R)/NRD_CELL);gz<=Math.floor((Math.max(az,bz)+R)/NRD_CELL);gz++)add(gx,gz,[E,i]);
    {const W=E.C.hw+NRD_WW+2;for(let gx=Math.floor((Math.min(ax,bx)-W)/CH);gx<=Math.floor((Math.max(ax,bx)+W)/CH);gx++)for(let gz=Math.floor((Math.min(az,bz)-W)/CH);gz<=Math.floor((Math.max(az,bz)+W)/CH);gz++)NRD.cover.add(wrapCX(gx)+','+wrapCZ(gz));}  // (every tile its width reaches: NRD.cover)
    const mx=(ax+bx)/2,mz=(az+bz)/2,key=wrapCX(Math.floor(mx/CH))+','+wrapCZ(Math.floor(mz/CH));let T=NRD.tiles.get(key);if(!T)NRD.tiles.set(key,T=[]);
    const last=T[T.length-1];if(last&&last.E===E&&last.i1===i-1)last.i1=i;else T.push({E,i0:i,i1:i});}
  for(const N of NRD.ends){const R=NRD_RT+N.E.reach[N.k];for(let gx=Math.floor((N.x-R)/NRD_CELL);gx<=Math.floor((N.x+R)/NRD_CELL);gx++)for(let gz=Math.floor((N.z-R)/NRD_CELL);gz<=Math.floor((N.z+R)/NRD_CELL);gz++)add(gx,gz,N);}
  NRD.ready=true;_nwT.clear();nrdFarMake();NRD.ms=performance.now()-t0;}  // (tiles a road crosses at sea are the new islands' now too: nwTile)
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
function nrdTunFloor(x,z,y){const r=nrdTubeAt(x,z,y);return r?r.y+NRD_Y+(r.d>r.C.hw?NRD_TKB:0):null;}
function nrdTunCeil(x,z,y){const r=nrdTubeAt(x,z,y);return r?r.y+NRD_Y+nrdVault(Math.min(r.d,NRD_TW)):null;}
const nrdTunIn=(x,z,y)=>y!==undefined&&!!nrdTubeAt(x,z,y);
// the index of the point at distance d along a road (s: the distances)
function nrdAt(s,d){let a=0,b=s.length-1;d=clamp(d,0,s[b]);while(b-a>1){const m=(a+b)>>1;if(s[m]<d)a=m;else b=m;}return d-s[a]<s[b]-d?a:b;}
// a road's bridges (step R2): which points are on one (E.bk: 0 no, 1 girder, 2 stone arch, 3 suspension main span), the runs
// (E.runs: {i0, i1, kind}), and what stands under them (E.piers, by the tile they're in: NRD.ptiles): piers, the towers,
// the cables' anchorages; E.so: a stone arch's soffit at each point
function nrdBridges(E,wet,wl){const n=E.n,y=E.y,b=new Uint8Array(n);
  for(let i=0;i<n;i++)b[i]=wet[i]||y[i]-Math.max(E.g0[i],wl[i])>NRD_BH?1:0;
  // (gaps under 40 m closed; each run a little longer at both ends, its abutments on the banks)
  for(let i=0;i<n;){if(b[i]){i++;continue;}let j=i;while(j<n&&!b[j])j++;if(i>0&&j<n&&j-i<20)b.fill(1,i,j);i=j;}
  const o=b.slice();for(let i=0;i<n;i++)if(o[i])for(let j=Math.max(0,i-2);j<=Math.min(n-1,i+2);j++)if(E.g0[j]<y[j])b[j]=1;  // (not into rock over the road: a tunnel's mouth on a cliff)
  E.runs=[];E.bk=new Uint8Array(n);E.so=new Float32Array(n);E.piers=[];
  const isle=(i)=>{const P=nwPlace(E.pts[i][0],E.pts[i][1]);return P&&P.island;};
  for(let i=0;i<n;){if(!b[i]){i++;continue;}let j=i;while(j+1<n&&b[j+1])j++;
    const len=E.s[j]-E.s[i];let hmax=0,sea=false;for(let k=i;k<=j;k++){hmax=Math.max(hmax,y[k]-Math.max(E.g0[k],wl[k]));if(wet[k]&&wl[k]===SEA_Y)sea=true;}
    const kind=len<400&&hmax<26&&!sea&&NRD_STONE_ISLES.has(isle((i+j)>>1))?2:1;E.bk.fill(kind,i,j+1);
    const R={i0:i,i1:j,kind,len,hmax};E.runs.push(R);
    // supports: evenly spaced (a girder's every NRD_PIER m or so, an arch's every NRD_ARCH), none between a great span's towers
    const sp=kind===2?NRD_ARCH:NRD_PIER,m=Math.max(1,Math.round(len/sp)),step=len/m;R.step=step;
    for(let q=1;q<m;q++){const k=nrdAt(E.s,E.s[i]+q*step);if(E.main&&k>E.main.ia+3&&k<E.main.ib-3)continue;if(E.main&&(Math.abs(k-E.main.ia)<=3||Math.abs(k-E.main.ib)<=3))continue;E.piers.push({k,kind});}
    if(kind===2)for(let k=i;k<=j;k++){const u=((E.s[k]-E.s[i])%step)/step;E.so[k]=y[k]-NRD_DEP[2]-NRD_RISE*step*(1-Math.sqrt(Math.max(0,1-(2*u-1)**2)));}  // (flattened half ellipses springing from the piers)
    i=j+1;}
  if(E.main){const M=E.main;E.bk.fill(3,M.ia,M.ib+1);E.piers.push({k:M.ia,kind:'tower'},{k:M.ib,kind:'tower'},{k:M.ba,kind:'anchor'},{k:M.bb,kind:'anchor'});}
  for(const Q of E.piers){Q.x=E.pts[Q.k][0];Q.z=E.pts[Q.k][1];Q.E=E;const key=wrapCX(Math.floor(Q.x/CH))+','+wrapCZ(Math.floor(Q.z/CH));let L=NRD.ptiles.get(key);if(!L)NRD.ptiles.set(key,L=[]);L.push(Q);}}
// a suspension span's cable height at point i (absolute), or null outside its cables: from the towers' tops a parabola
// sagging to 2.5 m over the deck in the middle, and on the back spans down to 1.5 m over it at the anchorages
function nrdCable(E,i){const M=E.main;if(!M||i<M.ba||i>M.bb)return null;const s=E.s,H=M.M.H,yt=Math.max(E.y[M.ia],E.y[M.ib])+H;
  if(i>=M.ia&&i<=M.ib){const u=(s[i]-s[M.ia])/(s[M.ib]-s[M.ia]),lo=E.y[i]+2.5;return lo+(yt-lo)*(2*u-1)**2;}
  const [t,a]=i<M.ia?[M.ia,M.ba]:[M.ib,M.bb],v=(s[i]-s[t])/(s[a]-s[t]),lo=E.y[a]+1.5;return lo+(yt-lo)*(1-v)**1.6;}
// the nearest road to (x, z): {d: metres from its middle line (in a turning circle: as if from the middle of a road whose edge is the circle's), y: its height there, E, i, t,
// sg: which side (+1 its right), C: its class}; null if none reaches
function nrdNear(x,z){const L=NRD.grid.get(nrdKey(Math.floor(x/NRD_CELL),Math.floor(z/NRD_CELL)));if(!L)return null;let best=null,bd=1e9;
  for(const v of L){if(Array.isArray(v)){const [E,i]=v,[ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1),px=ax+dx*t-x,pz=az+dz*t-z,d=Math.hypot(px,pz);
      if(d<bd){bd=d;best={d,y:E.y[i]+(E.y[i+1]-E.y[i])*t,E,i,t,sg:-px*dz+pz*dx<0?1:-1,C:E.C};}}
    else{const d=Math.max(0,Math.hypot(x-v.x,z-v.z)-NRD_RT+v.C.hw);if(d<bd){bd=d;best={d,y:v.y,E:v.E,i:v.k,t:0,sg:1,C:v.C,N:v};}}}
  return best;}
// the ground levelled to the roads (nwH, js/nwland.js): h is the natural ground at (x, z)
function nrdLevel(x,z,h){if(!NRD.ready)return h;const r=nrdNear(x,z);if(!r)return h;if(r.N?r.E.bk[r.N.k]:r.E.bk[r.i+(r.t>0.5?1:0)])return h;  // (under a bridge: the ground as it is)
  if(!r.N&&r.E.tn[r.i+(r.t>0.5?1:0)])return r.d<NRD_TW+4?Math.max(h,r.y+NRD_TTH+1.5):h;  // (over a tunnel: the hill, always over its roof)
  const C=r.C,f=C.hw+C.sh+C.fl;if(r.d<=f)return r.y;
  const dh=h-r.y;
  if(!r.N&&dh>0&&r.E.wl[r.sg>0?1:0][r.i+(r.t>0.5?1:0)]){return r.d<=f+NRD_WT?r.y:h;}  // (a retaining wall: level under it, the hill behind it)
  const w=Math.max(3,Math.abs(dh)*(dh>0?NRD_CUT:NRD_FILL)),t=(r.d-f)/w;if(t>=1)return h;return r.y+dh*t*t*(3-2*t);}
// the asphalt's (or the shoulder's) height at (x, z), or null off the road
// (y: the feet's height, if known: someone under a bridge isn't on its deck)
function nrdSurf(x,z,y){if(!NRD.ready)return null;const r=nrdNear(x,z);if(!r)return null;
  if(!r.N&&r.E.bk[r.i+(r.t>0.5?1:0)]){const hw=r.C.hw;if(r.d>=hw+NRD_WW-0.25||y!==undefined&&r.y+NRD_Y>y+1.2)return null;return r.y+NRD_Y+(r.d>hw?0.15:0);}  // (a bridge's deck: the walkways a kerb up)
  return r.d<r.C.hw+r.C.sh?r.y+NRD_Y:null;}
// the top of a retaining wall at (x, z) (you can stand on it, coming from the hill behind), or null
function nrdWallTop(x,z){if(!NRD.ready)return null;const r=nrdNear(x,z);if(!r||r.N)return null;const C=r.C,f=C.hw+C.sh+C.fl,si=r.sg>0?1:0;
  if(r.d<=f||r.d>f+NRD_WT+NRD_SK||!r.E.wl[si][r.i]||!r.E.wl[si][r.i+1])return null;const t=r.E.wt[si][r.i]+(r.E.wt[si][r.i+1]-r.E.wt[si][r.i])*r.t-0.06;
  return r.d<=f+NRD_WT?t:t-0.24*(r.d-f-NRD_WT)/NRD_SK;}  // (on the grassed slope behind it too)
// is (x, z) m metres or more beyond a road's shoulder? (trees, plants, grass, hedges)
function nrdClear(x,z,m){if(!NRD.ready)return true;const r=nrdNear(x,z);return !r||r.d>r.C.hw+r.C.sh+m||!r.N&&r.E.tn[r.i]&&r.E.tn[r.i+1];}  // (over a tunnel: the hill's own)
// the far view's ground colour c ([r, g, b] 0..1) tinted by a road through it, softly (its cells are 20 m and more)
function nrdTint(x,z,c){if(!NRD.ready)return c;const r=nrdNear(x,z);if(!r||!r.N&&(r.E.bk[r.i]||r.E.tn[r.i]))return c;const k=0.8*(1-smooth(r.C.hw,r.C.hw+12,r.d));if(k<=0)return c;
  const a=[0.31,0.32,0.34];return c.map((v,i)=>v+(a[i]-v)*k);}

// a tile's stretches of road (from nwChunk): P the props builder, boxes its solid boxes (world)
function nrdDraw(P,G,U,boxes,hl,gl,cx,cz){if(!NRD.ready)return;const key=wrapCX(cx)+','+wrapCZ(cz),L=NRD.tiles.get(key),X=(cx+0.5)*CH,Z=(cz+0.5)*CH,wx=(wrapCX(cx)-cx)*CH,wz=(wrapCZ(cz)-cz)*CH;
  const v=(x,y,z)=>[x-wx-X,y,z-wz-Z];
  // (a face up, its corners turned anticlockwise seen from above; m: each corner's mark across the road for the surface detail)
  const fq=(q,col,m)=>{let a=0;for(let i=0;i<4;i++){const p=q[i],n=q[(i+1)%4];a+=p[0]*n[2]-n[0]*p[2];}if(col===NRD_LINE)P.uvy=SD_PAINT;P.quad(a>0?q.reverse():q,[0,1,0],col);P.uvy=undefined;
    if(m){const u=P.uv,n=u.length;if(a>0)m.reverse();for(let i=0;i<4;i++)u[n-7+i*2]=m[i];}};
  // (a face wound to face n)
  const wq=(q,n,col)=>{const e1=[q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2]],e2=[q[2][0]-q[0][0],q[2][1]-q[0][1],q[2][2]-q[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)q=[q[0],q[3],q[2],q[1]];P.quad(q,n,col);};
  for(const S of L||[]){const E=S.E,C=E.C,hw=C.hw,sh=C.hw+C.sh,f=C.hw+C.sh+C.fl;
    const at=(i,o,dy)=>v(E.pts[i][0]+E.nrm[i][0]*o,E.y[i]+dy,E.pts[i][1]+E.nrm[i][1]*o);
    const strip=(i,o0,o1,dy,col,m0,m1)=>fq([at(i,o0,dy),at(i,o1,dy),at(i+1,o1,dy),at(i+1,o0,dy)],col,m0!==undefined&&[m0,m1,m1,m0]);
    for(let i=S.i0;i<=S.i1;i++){const s=E.s[i];if(s+NRD_STEP<=E.t0||s>=E.t1)continue;
      if(E.tn[i]&&E.tn[i+1]){nrdTube(E,i,U,G,boxes,hl,v);continue;}  // (in a tunnel: its own lit tube, on the underground mesh)
      strip(i,hw,-hw,NRD_Y,NRD_ASPH,SD_ROAD[1],SD_ROAD[0]);
      const bk=E.bk[i]&&E.bk[i+1]?E.bk[i]:0;if(bk){nrdDeck(E,i,bk,at,strip,wq,P,G,boxes,hl,gl,v);}
      else for(const sg of [-1,1]){strip(i,sg*sh,sg*hw,NRD_Y-0.004,NRD_GRAVEL);
        const n=[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg];wq([at(i,sg*sh,NRD_Y-0.004),at(i+1,sg*sh,NRD_Y-0.004),at(i+1,sg*sh,-0.25),at(i,sg*sh,-0.25)],n,NRD_GRAVEL);}  // (the shoulder's edge, down into the verge)
      // lines: a solid edge line each side, a dashed line down the middle (3 m in 12)
      if(s>E.t0+2&&s<E.t1-2){strip(i,hw-0.2,hw-0.35,NRD_Y+0.012,NRD_LINE);strip(i,-hw+0.35,-hw+0.2,NRD_Y+0.012,NRD_LINE);
        if(s%12<3)strip(i,0.07,-0.07,NRD_Y+0.012,NRD_LINE);}
      // retaining walls: coursed stone at the verge's edge, its top the ground behind it, capped; solid
      for(const si of [0,1]){const W=E.wl[si];if(bk||E.tn[i]||!W[i]||!W[i+1])continue;const sg=si?1:-1,o=sg*f,ob=sg*(f+NRD_WT);
        const ta=E.wt[si][i],tb=E.wt[si][i+1],oc=sg*(f+0.6),gc=nwGroundCol(E.pts[i][0]+E.nrm[i][0]*ob,E.pts[i][1]+E.nrm[i][1]*ob,ta,99,1),grass=new THREE.Color(...gc).getHex();
        const p=(k,oo,y)=>v(E.pts[k][0]+E.nrm[k][0]*oo,y,E.pts[k][1]+E.nrm[k][1]*oo),nin=[-E.nrm[i][0]*sg,0,-E.nrm[i][1]*sg],nout=[-nin[0],0,-nin[2]];
        wq([p(i,o,E.y[i]-0.3),p(i+1,o,E.y[i+1]-0.3),p(i+1,o,tb),p(i,o,ta)],nin,NRD_STONE);  // (its face, toward the road)
        wq([p(i,o,ta),p(i+1,o,tb),p(i+1,oc,tb),p(i,oc,ta)],[0,1,0],NRD_CAP);  // (its coping)
        wq([p(i,oc,ta-0.06),p(i+1,oc,tb-0.06),p(i+1,ob,tb-0.06),p(i,ob,ta-0.06)],[0,1,0],grass);wq([p(i,oc,ta),p(i+1,oc,tb),p(i+1,oc,tb-0.06),p(i,oc,ta-0.06)],nout,NRD_CAP);  // (behind it, the hill's grass over its top)
        {const os=sg*(f+NRD_WT+NRD_SK);wq([p(i,ob,ta-0.06),p(i+1,ob,tb-0.06),p(i+1,os,tb-0.3),p(i,os,ta-0.3)],[0,1,0],grass);}  // (behind it, grass sloping onto the hill: the ground's 5 m grid dips there between the level under the wall and the hill)
        if(i%2===0){const j=Math.min(i+2,E.n-1),[ax,az]=E.pts[i],[bx,bz]=E.pts[j],[nx,nz]=E.nrm[i],dx=bx-ax,dz=bz-az,o2=sg*(f+NRD_WT/2);  // (solid: a turned box every 4 m)
          boxes.push(oBoxMake((ax+bx)/2+nx*o2,(az+bz)/2+nz*o2,Math.atan2(-dz,dx),Math.hypot(dx,dz)/2+0.1,NRD_WT/2,Math.max(ta,tb),Math.min(E.y[i],E.y[j])-1));}}}}
  for(const Q of NRD.ptiles.get(key)||[])nrdSupport(Q,P,G,boxes,v,wq);
  for(const Po of NRD.portals)if(wrapCX(Math.floor(Po.x/CH))+','+wrapCZ(Math.floor(Po.z/CH))===key)nrdPortal(Po,P,boxes,v,wq);
  // the ends: a turning circle, and a barrier across the way on (the road isn't built beyond yet)
  for(const N of NRD.ends){if(wrapCX(Math.floor(N.x/CH))+','+wrapCZ(Math.floor(N.z/CH))!==key)continue;const y=N.y+NRD_Y-0.006,seg=36;
    for(let a=0;a<seg;a++){const t0=a/seg*Math.PI*2,t1=(a+1)/seg*Math.PI*2,R=NRD_RT,r1=NRD_RT-0.35,r2=NRD_RT-0.5;
      fq([v(N.x,y,N.z),v(N.x+Math.cos(t0)*R,y,N.z+Math.sin(t0)*R),v(N.x+Math.cos(t1)*R,y,N.z+Math.sin(t1)*R),v(N.x+Math.cos(t1)*R,y,N.z+Math.sin(t1)*R)],NRD_ASPH);
      fq([v(N.x+Math.cos(t0)*r2,y+0.016,N.z+Math.sin(t0)*r2),v(N.x+Math.cos(t0)*r1,y+0.016,N.z+Math.sin(t0)*r1),v(N.x+Math.cos(t1)*r1,y+0.016,N.z+Math.sin(t1)*r1),v(N.x+Math.cos(t1)*r2,y+0.016,N.z+Math.sin(t1)*r2)],NRD_LINE);}
    if(N.E.bk[N.k]){nrdLedge(N,P,boxes,v,wq);continue;}  // (on a bridge's deck: a platform with a railing all round)
    // the barrier: red and white boards on posts across the far side of the circle
    const E=N.E,k=N.k,j=clamp(k+N.dir*4,0,E.n-1),dx=(E.pts[k][0]-E.pts[j][0]),dz=(E.pts[k][1]-E.pts[j][1]),l=Math.hypot(dx,dz)||1,fx=dx/l,fz=dz/l,rx=-fz,rz=fx;
    const bx=N.x+fx*(NRD_RT+1.2),bz=N.z+fz*(NRD_RT+1.2);
    for(let q=-4;q<=4;q++){const [lx,,lz]=v(bx+rx*q*1.1,0,bz+rz*q*1.1);if(q%2===0)P.cyl(lx,N.y,lz,0.07,1.05,0x5a5650,6);
      if(q<4)for(const sd of [-1,1]){const p=(a,y)=>v(bx+rx*a+fx*sd*0.05,N.y+y,bz+rz*a+fz*sd*0.05);wq([p(q*1.1,0.62),p(q*1.1+1.1,0.62),p(q*1.1+1.1,0.95),p(q*1.1,0.95)],[fx*sd,0,fz*sd],(q+8)%2?0xd8342c:0xf2f0ea);}}
    boxes.push(oBoxMake(bx,bz,Math.atan2(-rz,rx),5,0.3,N.y+1.2,N.y-1));}}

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
  if(!arch&&i%15===0){const side=(i/15)%2?1:-1,[px,pz]=E.pts[i],x=px+na*side*(BW-0.12),z=pz+ma*side*(BW-0.12),[lx,,lz]=v(x,0,z),y=E.y[i]+top;
    P.cyl(lx,y,lz,0.09,5.6,0x3e444c,8,0.07,{top:false});P.tube(lx,y+5.6,lz,lx-na*side*1.5,y+5.8,lz-ma*side*1.5,0.06,0.06,0x3e444c,6);
    const hx=x-na*side*1.5,hz=z-ma*side*1.5,[gx,,gz]=v(hx,0,hz);G.box(gx,y+5.55,gz,0.45,0.15,0.45,0xfff1cc);hl.push(hx,y+5.5,hz,18,0.5);gl.push(hx,y+5.5,hz,1.6,1,0.93,0.75);}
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
  band(-hw,Y,hw,Y,0x45484d,1);
  band(hw-0.2,Y+0.012,hw-0.35,Y+0.012,0xe6e6e0,1);band(-hw+0.35,Y+0.012,-hw+0.2,Y+0.012,0xe6e6e0,1);if(s%12<3)band(0.07,Y+0.012,-0.07,Y+0.012,0xe6e6e0,1);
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
function nrdLedge(N,P,boxes,v,wq){const E=N.E,R=NRD_RT,y=N.y,seg=36,k0=clamp(N.k+N.dir*6,0,E.n-1),inA=Math.atan2(E.pts[k0][1]-N.z,E.pts[k0][0]-N.x);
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
    if(gr<SEA_Y+0.3)nrdObox(wq,v,x,z,ux,uz,2.4,C.hw+0.6,Math.min(gr,SEA_Y)-1,SEA_Y+1.2,NRD_CDARK);}  // (a footing just out of the water)
  else if(Q.kind===2){const R=E.runs.find(R=>k>=R.i0&&k<=R.i1),spr=yd-NRD_DEP[2]-NRD_RISE*R.step;if(spr<gr-0.5)return;
    nrdObox(wq,v,x,z,ux,uz,1.0,BW,base,spr+0.05,NRD_ARCHC);nrdObox(wq,v,x,z,ux,uz,1.3,BW+0.25,base,Math.min(spr-1,gr+1.2),0x8f8574);boxes.push(oBoxMake(x,z,Math.atan2(-uz,ux),1.0,BW,spr,base));}
  else if(Q.kind==='tower'){const M=E.main.M,yt=Math.max(E.y[E.main.ia],E.y[E.main.ib])+M.H,lo=BW+2.6;
    nrdObox(wq,v,x,z,ux,uz,7,lo+4,Math.min(gr,SEA_Y)-1,SEA_Y+3,NRD_CDARK);  // (the caisson)
    for(const sg of [-1,1]){const px=x+nx*sg*lo,pz=z+nz*sg*lo;nrdObox(wq,v,px,pz,ux,uz,2.6,1.9,SEA_Y+3,yt+1,NRD_STEEL);boxes.push(oBoxMake(px,pz,Math.atan2(-uz,ux),2.6,1.9,yt,SEA_Y-1));
      const [gx,,gz]=v(px,0,pz);G.box(gx,yt+1,gz,0.5,0.4,0.5,0xff2a1a);}  // (a red light on each leg)
    for(const [a,b] of [[yd-NRD_DEP[3]-2.2,yd-NRD_DEP[3]],[yd+M.H*0.5-1.4,yd+M.H*0.5+1.4],[yt-3.2,yt+1]])nrdObox(wq,v,x,z,ux,uz,2.2,lo,a,b,NRD_STEEL,true);}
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
  for(const E of NRD.roads){const BW=E.C.hw+NRD_WW-0.1;
    for(const R of E.runs)for(let i=R.i0;i<R.i1;i+=4){const j=Math.min(i+4,R.i1),dep=NRD_DEP[R.kind]-0.1,at=(k,o,dy)=>[E.pts[k][0]+E.nrm[k][0]*o,E.y[k]+dy,E.pts[k][1]+E.nrm[k][1]*o];
      const col=cl(R.kind===2?NRD_ARCHC:NRD_CON);quad([at(i,-BW,NRD_Y-0.08),at(i,BW,NRD_Y-0.08),at(j,BW,NRD_Y-0.08),at(j,-BW,NRD_Y-0.08)],[0,1,0],cl(NRD_ASPH));  // (under the real asphalt)
      for(const sg of [-1,1])quad([at(i,sg*BW,-dep),at(j,sg*BW,-dep),at(j,sg*BW,NRD_Y+0.9),at(i,sg*BW,NRD_Y+0.9)],[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg],col);
      // (cables: a ribbon each side, a metre deep)
      const ca=nrdCable(E,i),cb=nrdCable(E,j);if(ca!==null&&cb!==null)for(const sg of [-1,1]){const o=sg*(BW+0.4),A=(k,yy)=>[E.pts[k][0]+E.nrm[k][0]*o,yy,E.pts[k][1]+E.nrm[k][1]*o];
        quad([A(i,ca-0.4),A(j,cb-0.4),A(j,cb+0.4),A(i,ca+0.4)],[E.nrm[i][0]*sg,0,E.nrm[i][1]*sg],cl(NRD_STEEL));}}
    // (the supports, a little thinner than the real ones)
    for(const Q of E.piers){const k=Q.k,[x,z]=[Q.x,Q.z],[nx,nz]=E.nrm[k],ux=-nz,uz=nx,yd=E.y[k],gr=nwH(x,z),base=Math.min(gr,SEA_Y)-0.5,BWr=E.C.hw+NRD_WW;
      if(Q.kind===1){const hh=yd-NRD_DEP[1]-gr;if(hh>1.2&&hh<=90)nrdObox(wq,v,x,z,ux,uz,0.9,E.C.hw-0.3,base,yd-NRD_DEP[1]-0.1,NRD_CON);}
      else if(Q.kind===2){const R=E.runs.find(R=>k>=R.i0&&k<=R.i1),spr=yd-NRD_DEP[2]-NRD_RISE*R.step;if(spr>gr)nrdObox(wq,v,x,z,ux,uz,0.9,BWr-0.1,base,spr,NRD_ARCHC);}
      else if(Q.kind==='tower'){const M=E.main.M,yt=Math.max(E.y[E.main.ia],E.y[E.main.ib])+M.H,lo=BWr+2.6;
        for(const sg of [-1,1])nrdObox(wq,v,x+nx*sg*lo,z+nz*sg*lo,ux,uz,2.4,1.7,SEA_Y,yt+0.8,NRD_STEEL);
        for(const [a,b] of [[yd+M.H*0.5-1.2,yd+M.H*0.5+1.2],[yt-3,yt+0.8]])nrdObox(wq,v,x,z,ux,uz,2.0,lo,a,b,NRD_STEEL);}}}
  if(!p.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
  g.setAttribute('col',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeBoundingSphere();
  NRD_FAR.m=new THREE.Mesh(g,terFarMat);NRD_FAR.m.frustumCulled=false;NRD_FAR.m.layers.enable(REFL_LAYER);terFar.add(NRD_FAR.m);}
// the maps: the built roads as lines (the minimap in world metres, the big map through bmX/bmZ)
function nrdOnMini(mg,F){if(!NRD.ready)return;mg.strokeStyle='#3a3d43';mg.lineCap='round';mg.lineJoin='round';const R=MINI_R+40;
  for(const E of NRD.roads){mg.lineWidth=E.C.hw*2+1;mg.beginPath();let on=false;
    for(let i=0;i<E.n;i+=3){const [x,z]=E.pts[i];if(Math.abs(x-F.x)>R||Math.abs(z-F.z)>R){on=false;continue;}on?mg.lineTo(x,z):mg.moveTo(x,z);on=true;}mg.stroke();}}
function nrdOnMap(g,ox,oz,s){if(!NRD.ready)return;const d=BM.dpr,st=Math.max(1,Math.round(3/(s*NRD_STEP)));g.lineCap='round';g.lineJoin='round';
  for(const [w,c] of [[2.6,'rgba(60,52,40,.8)'],[1.6,'#f4e7b8']])for(const E of NRD.roads){g.strokeStyle=c;g.lineWidth=Math.max(w*d,(E.C.hw*2+(w>2?2:0))*s);g.beginPath();
    for(let i=0;i<E.n;i+=st){const [x,z]=E.pts[i];i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));}const [x,z]=E.pts[E.n-1];g.lineTo(bmX(x+ox),bmZ(z+oz));g.stroke();}
  nrdTunMap(g,ox,oz,s);}  // (tunnels dashed over it)

// a tunnel on the big map: its stretch dashed over the road's line, grey
function nrdTunMap(g,ox,oz,s){const d=BM.dpr;for(const E of NRD.roads)for(const T of E.truns){g.strokeStyle='rgba(110,104,96,.95)';g.lineWidth=Math.max(3*d,(E.C.hw*2+3)*s);g.setLineDash([5*d,4*d]);g.beginPath();
  for(let i=T.i0;i<=T.i1;i+=4){const [x,z]=E.pts[i];i===T.i0?g.moveTo(bmX(x+ox),bmZ(z+oz)):g.lineTo(bmX(x+ox),bmZ(z+oz));}g.stroke();g.setLineDash([]);}}
// how far the ground as the 5 m grid draws it comes up through the asphalt (m; negative: it stays under), sampled every
// metre along each road, five points across: the worst and where
function nrdGrass(E){const S=CH/16,C=new Map(),gh=(i,j)=>{const k=i+','+j;let h=C.get(k);if(h===undefined)C.set(k,h=nwH(i*S,j*S));return h;};
  let worst=-1e9,at=null;
  for(let i=0;i+1<E.n;i++)if(!E.bk[i]&&!E.bk[i+1]&&!E.tn[i]&&!E.tn[i+1])for(const t of [0,0.5])for(const o of [-0.98,-0.5,0,0.5,0.98]){  // (not on a bridge: the ground isn't under it)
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
  NRD_HEADD,nrdPortal,nrdLedge,nrdTunMap,nrdVaultP};
// a tunnel's tube is a space (js/v2space.js): its ceiling keeps the camera under the vault; in it you're indoors (no rain)
// and underground (no sun, no sea; the camera close)
addSpace({name:'new world tunnels',ceil:nrdTunCeil,indoor:nrdTunIn,under:nrdTunIn});

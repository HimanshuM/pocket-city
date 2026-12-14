/* ---------- new world regions ---------- */
import {NEW_WORLD} from './util.js';
import {NW,nwPlaces} from './nwplan.js';
import {NWW,nwBuilt,nwCover,nwDist,nwFlags,nwHeight} from './nwworld.js';
// Which island, which settlement, what kind of landscape (docs/new-world-build.md, step G4). The world is cut into
// regions RG m square (a grid for looking things up, not for laying anything out): each is worked out the first time
// it's asked for (nwRegion: which islands' outlines come near it, the settlements in or near it, the landscapes in it,
// from samples of the land arrays, js/nwworld.js) and kept; updateRegions (main loop, new world) works out the ones
// round you ahead of time, within NR_BUDGET ms a frame. nwPlace(x, z) answers for a point: its island and that
// island's settings (NW.LOOKS: palette, walls, trees, snow line, weather, cars), the nearest settlement (and whether
// you're in it), its landscape and that landscape's settings (NW.BIOMES). Everything that differs by place asks it.

const RG=2000,NR_BUDGET=1.5;  // a region's size (m); work a frame on regions ahead of you (ms)
const NR_X0=-NW.MX0*1000,NR_Z0=-NW.MY0*1000,NR_W=Math.round(NW.KW*1000/RG),NR_H=Math.round(NW.KH*1000/RG);
const NR=new Map();  // region index -> region

/* the islands: each one's outline (the plan's, smoothed as the map draws it), in map km, with its box */
const NR_ISLES=(()=>{const L=NW.ISLES.map(I=>{const key=I.grp||I.id,P=NW.spline(I.cp,true,10);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    for(const [x,y] of P){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
    return {key,id:I.id||I.grp,name:I.name?NW.LOOKS[key].name:NW.LOOKS[key].name,P,box:[x0,y0,x1,y1]};});
  // Halo Atoll: its ring of sand
  const A=NW.ATOLL,P=[];for(let i=0;i<48;i++){const a=i/48*Math.PI*2;P.push([A.c[0]+Math.cos(a)*A.r,A.c[1]+Math.sin(a)*A.r]);}
  L.push({key:'halo',id:'halo',name:NW.LOOKS.halo.name,P,box:[A.c[0]-A.r,A.c[1]-A.r,A.c[0]+A.r,A.c[1]+A.r],ring:true});return L;})();
const NR_REACH=3;  // km: how far out to sea a point still counts as an island's (its waters)
function inPoly(P,x,y){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [ax,ay]=P[i],[bx,by]=P[j];if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)c=!c;}return c;}
function polyDist(P,x,y){let b=1e9;for(let i=0,j=P.length-1;i<P.length;j=i++){const [ax,ay]=P[j],[bx,by]=P[i],dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
  let t=l>0?((x-ax)*dx+(y-ay)*dy)/l:0;t=t<0?0:t>1?1:t;const q=Math.hypot(ax+dx*t-x,ay+dy*t-y);if(q<b)b=q;}return b;}
// the island a point belongs to (inside its outline, else the nearest within NR_REACH km), among candidates L; null at open sea
function isleOf(L,x,z){const [mx,my]=NW.toMap(x,z);let best=null,bd=NR_REACH;
  for(const I of L){const [x0,y0,x1,y1]=I.box;if(mx<x0-bd||mx>x1+bd||my<y0-bd||my>y1+bd)continue;
    if(!I.ring&&inPoly(I.P,mx,my))return I;const d=polyDist(I.P,mx,my);if(d<bd){bd=d;best=I;}}
  return best;}

/* the settlements: cities, towns, villages in world metres */
const NR_PLACES=[...nwPlaces('cities').map(p=>({...p,kind:'city'})),...nwPlaces('towns').map(p=>({...p,kind:'town'})),...nwPlaces('villages').map(p=>({...p,kind:'village'}))];
const NR_SEE={city:5000,town:2500,village:1500};  // how far from its middle a settlement is still "near" (m)

/* the landscape at a point, from the land arrays (NW.BIOMES' keys) */
function biomeAt(x,z){const d=nwDist(x,z);if(d<=0)return 'sea';const f=nwFlags(x,z),F=NW.FLAG;if(f&F.lake)return 'lake';
  const B=nwBuilt(x,z);if(B.docks>0.5)return 'docks';if(B.urban>0.45)return B.downtown>0.5?'downtown':B.urban>0.8?'city':'town';
  if(f&F.snow)return 'snow';if(f&F.rock)return 'rock';if(f&F.beach&&d<250)return 'beach';
  return NW.COVER_BIOME[nwCover(x,z)]||'meadow';}

/* a region: worked out once (about 1 ms), kept */
const nrIndex=(x,z)=>{const i=((Math.floor((x-NR_X0)/RG)%NR_W)+NR_W)%NR_W,j=((Math.floor((z-NR_Z0)/RG)%NR_H)+NR_H)%NR_H;return j*NR_W+i;};
function regionMake(k){const i=k%NR_W,j=(k-i)/NR_W,x0=NR_X0+i*RG,z0=NR_Z0+j*RG,M=RG/1000;
  // islands whose outline (and waters) come near it
  const [mx,my]=NW.toMap(x0,z0),isles=NR_ISLES.filter(I=>{const [a,b,c,d]=I.box;return mx<c+NR_REACH&&mx+M>a-NR_REACH&&my<d+NR_REACH&&my+M>b-NR_REACH;});
  // samples every RG/16 m: the landscapes, how much is land, which island most of it is, the highest ground
  const N=16,bio={},votes={};let land=0,hmax=0;
  for(let a=0;a<N;a++)for(let b=0;b<N;b++){const x=x0+(a+0.5)*RG/N,z=z0+(b+0.5)*RG/N,bm=biomeAt(x,z);bio[bm]=(bio[bm]||0)+1/(N*N);
    if(bm!=='sea'){land++;hmax=Math.max(hmax,nwHeight(x,z));const I=isleOf(isles,x,z);if(I)votes[I.key]=(votes[I.key]||0)+1;}}
  const top=o=>Object.keys(o).sort((p,q)=>o[q]-o[p])[0]||null;
  const ci=isleOf(isles,x0+RG/2,z0+RG/2),key=top(votes)||(ci&&ci.key);
  const places=NR_PLACES.filter(p=>p.x>x0-NR_SEE[p.kind]&&p.x<x0+RG+NR_SEE[p.kind]&&p.z>z0-NR_SEE[p.kind]&&p.z<z0+RG+NR_SEE[p.kind]);
  return {k,i,j,x0,z0,isles,island:key,look:key?NW.LOOKS[key]:null,biome:top(bio),biomes:bio,land:land/(N*N),hmax:Math.round(hmax),places};}
// the region a point is in (worked out now if it isn't yet)
function nwRegion(x,z){const k=nrIndex(x,z);let R=NR.get(k);if(!R){R=regionMake(k);NR.set(k,R);}return R;}

/* a point: everything that differs by place */
function nwPlace(x,z){if(!NWW.ready)return null;const R=nwRegion(x,z),bm=biomeAt(x,z),B=nwBuilt(x,z),land=bm!=='sea'&&bm!=='lake';
  // (one island near the region: it's that one's if on land or in its waters, without testing its outline)
  const I=R.isles.length===1?(land||nwDist(x,z)>-NR_REACH*1000?R.isles[0]:null):isleOf(R.isles,x,z);
  let st=null,sd=1e9;for(const p of R.places){const d=Math.hypot(p.x-x,p.z-z);if(d<sd&&d<NR_SEE[p.kind]){sd=d;st=p;}}
  const inside=!!st&&land&&B.urban>0.3&&sd<NR_SEE[st.kind]*0.6;
  return {island:I?I.key:null,islandName:I?I.name:null,look:I?NW.LOOKS[I.key]:null,
    settlement:st?{name:st.name,kind:st.kind,dist:Math.round(sd),inside}:null,biome:bm,biomeName:NW.BIOMES[bm].name,land,region:R.k};}
// the name to show on the HUD's badge off the Sunset Islands' own tiles: the settlement you're in, else the island (on it or
// within NR_COAST m of its shore), else the sea (the nearest of the map's sea names)
const NR_COAST=800;
function nwBadge(x,z){const P=nwPlace(x,z);if(!P)return null;if(P.settlement&&P.settlement.inside)return P.settlement.name;if(P.islandName&&(P.land||nwDist(x,z)>-NR_COAST))return P.islandName;
  const [mx,my]=NW.toMap(x,z);let best=null,bd=1e9;for(const s of NW.SEAS){const d=Math.hypot(s[1]-mx,s[2]-my);if(d<bd){bd=d;best=s[0];}}
  return best?best.replace(/\w\S*/g,w=>w[0]+w.slice(1).toLowerCase()):'Open sea';}

/* ahead of time: the regions round the focus, a little at a time (main loop, new world) */
function updateRegions(F){if(!NEW_WORLD||!NWW.ready)return;const t0=performance.now();
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const k=nrIndex(F.x+a*RG,F.z+b*RG);if(NR.has(k))continue;NR.set(k,regionMake(k));if(performance.now()-t0>NR_BUDGET)return;}}

/* a check: walk a line between places and print what's there every so often (console: nwPath()) */
function nwPath(pts,step=1500){const P=pts||[['Highvale'],['Northaven'],['Kingsford'],['Ashby'],['Pocket City'],['Brightwater'],['Port Amber'],['Zenith']].map(([n])=>{const p=NR_PLACES.find(q=>q.name===n);return [p.x,p.z];});
  const out=[];for(let s=0;s<P.length-1;s++){const [ax,az]=P[s],[bx,bz]=P[s+1],L=Math.hypot(bx-ax,bz-az),n=Math.max(1,Math.round(L/step));
    for(let i=0;i<=n;i++){if(s&&!i)continue;const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n,q=nwPlace(x,z),st=q.settlement;
      out.push(`${Math.round(x)},${Math.round(z)}  ${q.islandName||'(open sea)'} · ${q.biomeName}`+(st?` · ${st.inside?'in':'near'} ${st.name} (${st.kind}, ${st.dist} m)`:''));}}
  return out.join('\n');}

export {NR_COAST,RG,NR_BUDGET,NR_X0,NR_Z0,NR_W,NR_H,NR,NR_ISLES,NR_REACH,inPoly,polyDist,isleOf,NR_PLACES,NR_SEE,biomeAt,nrIndex,regionMake,
  nwRegion,nwPlace,nwBadge,updateRegions,nwPath};

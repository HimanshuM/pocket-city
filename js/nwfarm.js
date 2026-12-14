/* ---------- new world farmland ---------- */
import {NW} from './nwplan.js';
import {NWW,nwCover} from './nwworld.js';
import {nwPlace} from './nwregion.js';
/* Step L4 of docs/new-world-build.md, part 3 (2026-12-14): the farmland as fields. The map paints where farmland is (its
   farm flag, cover 'farm' and 'vine'); here it's cut into fields, the same every time, from nothing but numbers:
     an estate is a square FM_E m across on a world grid, turned by its own angle (u along its fields, v across);
     across it rows of fields 70 to 160 m deep (E.V), each row cut along its length every 90 to 220 m (E.U[row]);
     a field's crop by the island (FM_CROPS: Greenholm mostly pasture and cereals, Pocket Island bigger arable fields with
     maize, the warm south dry pasture, wheat, stubble and red earth, the Silverhorn hay meadows), vines wherever the map
     says vineyard; its boundary by the island and height (fmEdgeKind: hedges, dry-stone walls, timber fences).
   nwField(x, z): the field at a point (its crop, how far to its nearest edge); used by the ground's colour (nwGroundCol,
   js/nwland.js), the grass (js/grass.js), the hedgerow trees and the boundaries and vine rows (fmPieces, js/nwplants.js).
   The estate squares' own edges are boundaries too (each estate draws its west and north ones). */

const FM_E=1200,FM_R=870,FM_STEP=5,FM_VSTEP=4,FM_VROW=2.8;
const _fmE=new Map();
// a hash of three integers, 0..1
const fmH=(a,b,c)=>{let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul((c|0)+0x9e37,2246822519);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
// crops by island, with shares; their ground colours
const FM_CROPS={gre:[['pasture',0.42],['wheat',0.14],['barley',0.12],['hay',0.1],['rape',0.07],['plough',0.15]],
  poc:[['wheat',0.25],['maize',0.2],['pasture',0.25],['beans',0.12],['plough',0.18]],
  amb:[['dry',0.3],['wheat',0.3],['redplough',0.2],['stubble',0.2]],sil:[['pasture',0.65],['hay',0.25],['plough',0.1]]};
FM_CROPS.saf=FM_CROPS.anc=FM_CROPS.amb;
const FM_COL={pasture:[0.44,0.62,0.3],wheat:[0.8,0.68,0.36],barley:[0.76,0.73,0.48],hay:[0.6,0.66,0.36],rape:[0.86,0.8,0.24],plough:[0.4,0.31,0.22],
  redplough:[0.56,0.36,0.24],maize:[0.36,0.54,0.22],beans:[0.42,0.58,0.28],dry:[0.7,0.66,0.42],stubble:[0.76,0.67,0.44],vines:[0.56,0.5,0.34]};
// an estate: worked out once, kept (a few dozen numbers)
function fmEstate(ei,ej){const key=ei+','+ej;let E=_fmE.get(key);if(E)return E;
  const x0=ei*FM_E,z0=ej*FM_E,cx=x0+FM_E/2,cz=z0+FM_E/2,a=fmH(ei,ej,1)*Math.PI,V=[-FM_R],U=[];
  while(V[V.length-1]<FM_R)V.push(V[V.length-1]+70+90*fmH(ei,ej,10+V.length));
  for(let k=0;k<V.length-1;k++){const L=[-FM_R];while(L[L.length-1]<FM_R)L.push(L[L.length-1]+90+130*fmH(ei,ej,1000+k*64+L.length));U.push(L);}
  const P=NWW.ready?nwPlace(cx,cz):null;
  E={ei,ej,x0,z0,cx,cz,a,c:Math.cos(a),s:Math.sin(a),V,U,isle:P&&P.island,crops:FM_CROPS[P&&P.island]||FM_CROPS.gre,crop:new Map()};_fmE.set(key,E);return E;}
const fmU=(E,x,z)=>(x-E.cx)*E.c+(z-E.cz)*E.s,fmV=(E,x,z)=>-(x-E.cx)*E.s+(z-E.cz)*E.c;
const fmX=(E,u,v)=>E.cx+u*E.c-v*E.s,fmZ=(E,u,v)=>E.cz+u*E.s+v*E.c;
const fmIdx=(A,t)=>{let i=0;while(i<A.length-2&&A[i+1]<=t)i++;return i;};
// a field's crop (worked out once): vines where the map says vineyard at its middle, else by the island's shares
function fmCrop(E,k,j){const q=k*256+j;let c=E.crop.get(q);if(c)return c;const L=E.U[k],um=(L[j]+L[j+1])/2,vm=(E.V[k]+E.V[k+1])/2,x=fmX(E,um,vm),z=fmZ(E,um,vm);
  if(nwCover(x,z)==='vine'&&fmH(E.ei*97+k,E.ej*89+j,5)<0.9)c='vines';
  else{let t=fmH(E.ei*131+k,E.ej*137+j,6);c=E.crops[E.crops.length-1][0];for(const [n,w] of E.crops){if(t<w){c=n;break;}t-=w;}}
  E.crop.set(q,c);return c;}
// the field at (x, z): {crop, edge (m to its nearest boundary), tone (0..1, its own shade), E, k, j}; one object, reused
const FM_OUT={crop:'',edge:0,tone:0,E:null,k:0,j:0};
function nwField(x,z){const E=fmEstate(Math.floor(x/FM_E),Math.floor(z/FM_E)),u=fmU(E,x,z),v=fmV(E,x,z),k=fmIdx(E.V,v),L=E.U[k],j=fmIdx(L,u);
  FM_OUT.edge=Math.min(v-E.V[k],E.V[k+1]-v,u-L[j],L[j+1]-u,x-E.x0,E.x0+FM_E-x,z-E.z0,E.z0+FM_E-z);
  FM_OUT.crop=fmCrop(E,k,j);FM_OUT.tone=fmH(E.ei*7+k,E.ej*11+j,9);FM_OUT.E=E;FM_OUT.k=k;FM_OUT.j=j;return FM_OUT;}
// what a boundary is made of at a point of height y: by island; walls on high ground and round vineyards
function fmEdgeKind(E,y,vine){const i=E.isle;if(vine||i==='amb'||i==='saf'||i==='anc'||i==='apex')return 'wall';
  if(i==='sil')return y>260?'wall':'fence';return y>160?'wall':'hedge';}
// a segment's pieces whose middles are in the box [x0, x1) x [z0, z1): FM_STEP m each, counted from the segment's start, so a
// boundary's pieces line up across cells; a few left out for gates. Each piece: [x, z, dx, dz (unit, along), length, vine]
function fmSeg(E,ax,az,bx,bz,id,x0,z0,x1,z1,step,out,vine){const dx=bx-ax,dz=bz-az,L=Math.hypot(dx,dz);if(L<1)return;
  // (the stretch of it inside the box, with a piece's margin)
  let t0=0,t1=1;const m=step;for(const [p,q] of [[-dx,ax-(x0-m)],[dx,(x1+m)-ax],[-dz,az-(z0-m)],[dz,(z1+m)-az]]){if(p===0){if(q<0)return;continue;}const r=q/p;if(p<0){if(r>t1)return;if(r>t0)t0=r;}else{if(r<t0)return;if(r<t1)t1=r;}}
  const ux=dx/L,uz=dz/L;for(let i=Math.floor(t0*L/step),n=Math.ceil(t1*L/step);i<n;i++){const s=(i+0.5)*step;if(s>L)break;const x=ax+ux*s,z=az+uz*s;
    if(x<x0||x>=x1||z<z0||z>=z1)continue;if(x<E.x0||x>=E.x0+FM_E||z<E.z0||z>=E.z0+FM_E)continue;
    if(!vine&&fmH(id,i,3)<0.05)continue;  // (a gateway)
    out.push(x,z,ux,uz,step,vine?1:0);}}
// every boundary piece and vine-row piece in the box (js/nwplants.js decides which stand: on farmland, not in water...)
function fmPieces(x0,z0,x1,z1,out){out.length=0;
  for(let ej=Math.floor(z0/FM_E);ej<=Math.floor((z1-1e-6)/FM_E);ej++)for(let ei=Math.floor(x0/FM_E);ei<=Math.floor((x1-1e-6)/FM_E);ei++){const E=fmEstate(ei,ej),V=E.V,id0=(ei*7919+ej*104729)|0;
    // (the box in the estate's own frame, to skip what can't reach it)
    let ua=1e9,ub=-1e9,va=1e9,vb=-1e9;for(const [x,z] of [[x0,z0],[x1,z0],[x0,z1],[x1,z1]]){const u=fmU(E,x,z),v=fmV(E,x,z);ua=Math.min(ua,u);ub=Math.max(ub,u);va=Math.min(va,v);vb=Math.max(vb,v);}
    for(let k=1;k<V.length-1;k++)if(V[k]>va-FM_STEP&&V[k]<vb+FM_STEP)fmSeg(E,fmX(E,-FM_R,V[k]),fmZ(E,-FM_R,V[k]),fmX(E,FM_R,V[k]),fmZ(E,FM_R,V[k]),id0+k,x0,z0,x1,z1,FM_STEP,out);
    for(let k=0;k<V.length-1;k++){if(V[k+1]<va-FM_STEP||V[k]>vb+FM_STEP)continue;const L=E.U[k];
      for(let j=1;j<L.length-1;j++)if(L[j]>ua-FM_STEP&&L[j]<ub+FM_STEP)fmSeg(E,fmX(E,L[j],V[k]),fmZ(E,L[j],V[k]),fmX(E,L[j],V[k+1]),fmZ(E,L[j],V[k+1]),id0+5000+k*64+j,x0,z0,x1,z1,FM_STEP,out);
      // vine rows along each vineyard field, FM_VROW m apart, 4 m in from its edges
      for(let j=0;j<L.length-1;j++){if(L[j+1]<ua||L[j]>ub||fmCrop(E,k,j)!=='vines')continue;
        for(let v=V[k]+4;v<V[k+1]-4;v+=FM_VROW){if(v<va-2||v>vb+2)continue;fmSeg(E,fmX(E,L[j]+4,v),fmZ(E,L[j]+4,v),fmX(E,L[j+1]-4,v),fmZ(E,L[j+1]-4,v),0,x0,z0,x1,z1,FM_VSTEP,out,true);}}}
    // the estate's west and north edges
    fmSeg(E,E.x0,E.z0,E.x0,E.z0+FM_E,id0+9001,x0,z0,x1,z1,FM_STEP,out);fmSeg(E,E.x0,E.z0,E.x0+FM_E,E.z0,id0+9002,x0,z0,x1,z1,FM_STEP,out);}
  return out;}
export {FM_E,FM_R,FM_STEP,FM_VSTEP,FM_VROW,_fmE,fmH,FM_CROPS,FM_COL,fmEstate,fmU,fmV,fmX,fmZ,fmIdx,fmCrop,FM_OUT,nwField,fmEdgeKind,fmSeg,fmPieces};

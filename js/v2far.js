/* ---------- world v2: the islands' buildings seen from afar ---------- */
import {landscape} from './distance.js';
import {CH,hash2} from './util.js';
import {V2_HOOK,v2H} from './v2.js';
import {RD_HW,RD_TILES} from './v2roads.js';
import {tunStrip} from './v2tunnel.js';
import {TW_BLD} from './v2town.js';
import {CK_PLOTS,ckW} from './v2coral.js';
import {HOTEL,HT_D,HT_TOP,HT_W,yf} from './v2hotel.js';
import {CA,CA_TW,caW} from './v2castle.js';
import {LH_HT,LIGHT} from './v2light.js';
// Beyond the loaded tiles the islands are the far view's mesh (v2FarBlock in js/v2.js, drawn with the far hills'
// material, terFarMat in js/terrain.js: lit by the sun and sky like the ground near you, hazed with distance). This
// adds what stands on them as plain shapes in their own colours: each of the harbour town's buildings (its walls and
// gable or flat roof), the hotel, the lighthouse, the castle's keep and watch tower, Coral Key's houses. Walls carry
// a number (win) so their windows light up at night (the material draws them). All one mesh with the far ground:
// no draw calls of their own. Worked out once (V2_FARB, by tile), then each far tile takes its own (v2FarAdd, the
// far hook in js/v2.js).

let V2_FARB=null;
// a plain building: middle (x, z), turned like the town's (c, s: its own u across, v toward its front), w by d,
// walls from y0 to y1 in col, a gable along u rising `rise` in rc (or flat: 0), win > 0 for windows
function farSpec(x,z,h,w,d,y0,y1,col,rise,rc,win){return {x,z,c:Math.cos(h),s:Math.sin(h),w,d,y0,y1,col,rise,rc,win};}
function farList(){if(V2_FARB)return V2_FARB;const M=new Map(),add=b=>{const key=Math.floor(b.x/CH)+','+Math.floor(b.z/CH);let l=M.get(key);if(!l)M.set(key,l=[]);l.push(b);};
  const hw=(x,z)=>1+((hash2(Math.round(x),Math.round(z))>>>0)%97);
  // the harbour town (js/v2town.js)
  for(const B of TW_BLD)add({x:B.x,z:B.z,c:B.c,s:B.s,w:B.w,d:B.d,y0:B.yb,y1:B.y0+B.fl*3.5,col:B.col,rise:B.flat?0:Math.min(4,B.d*0.32),rc:B.rc,win:hw(B.x,B.z)});
  // the hotel: white, flat, its roof terrace's parapet (js/v2hotel.js)
  add(farSpec(HOTEL.x,HOTEL.z,HOTEL.h,HT_W,HT_D,HOTEL.HY-1.5,yf(HT_TOP)+1.1,0xf1eee6,0,0,hw(HOTEL.x,HOTEL.z)));
  // the lighthouse: its white tower, the dark lantern and red roof on top (js/v2light.js)
  {const y=v2H(LIGHT.x,LIGHT.z);add(farSpec(LIGHT.x,LIGHT.z,0.4,4.2,4.2,y-0.5,y+LH_HT,0xf4f1ea,0,0,0));add(farSpec(LIGHT.x,LIGHT.z,0.4,3.4,3.4,y+LH_HT,y+LH_HT+2.6,0x3a3d40,1.4,0xb33a2e,0));}
  // the castle ruins: the keep's broken walls and the watch tower, grey stone (js/v2castle.js)
  {const [kx,kz]=caW(0,-1);add(farSpec(kx,kz,CA.h,30,24,CA.H-1,CA.H+7,0x9a948a,0,0,0));const [tx,tz]=caW(CA_TW.u,CA_TW.v);add(farSpec(tx,tz,CA.h,6.4,6.4,CA.H-1,CA.H+CA_TW.n*3.5+2.5,0x8f897f,0,0,0));}
  // Coral Key's houses: by the plot's kind, a little behind its middle, plaster under slate or terracotta (js/v2coral.js)
  for(const P of CK_PLOTS){const g=P.kind==='grand',v=P.kind==='villa',w=g?Math.min(28,P.W*0.45):v?Math.min(17,P.W*0.45):9,d=g?15:v?11:8,ht=g?8.5:v?6.8:4.6;
    const [x,z]=ckW(P,0,-P.D*0.08);add({x,z,c:P.c,s:P.s,w,d,y0:P.Y-0.5,y1:P.Y+ht,col:g?0xf3e9d8:v?0xf5f1e8:0xe6ece8,rise:v&&P.seed%3===0?0:Math.min(3.5,d*0.3),rc:g?0x4f5864:v?0xb5563a:0x5a6470,win:hw(x,z)});}
  return V2_FARB=M;}
// the roads, as plain strips of tarmac a little over the far ground (not in the tunnel, nor on the bridges' decks: they
// have their own far shape, js/v2roads.js)
const FAR_RD=[0.27,0.28,0.3];
function farRoads(F,cx,cz){
  for(const S of RD_TILES.get(cx+','+cz)||[]){
    const E=S.E;
    let last=-1,base=0;
    function section(i){
      const [x,z]=E.pts[i],[nx,nz]=E.nrm[i],dx=nx*RD_HW,dz=nz*RD_HW;
      // A crest on the coarse mesh may cross the strip between its two edges.
      // Lift just the distant road surface to clear all three samples.
      let y=E.y[i]-.05;
      if(F.roadHeight)y=Math.max(y,.33+Math.max(F.roadHeight(x,z),
        F.roadHeight(x-dx,z-dz),F.roadHeight(x+dx,z+dz)));
      for(const side of [-1,1]){
        F.p.push(x+side*dx,y,z+side*dz);F.n.push(0,1,0);F.c.push(...FAR_RD);F.w.push(0);
      }
    }
    for(let i=S.i0;i<=S.i1&&i+1<E.pts.length;i++){
      if((E.tun&&tunStrip(E,i))||(E.deck&&(E.deck[i]||E.deck[i+1])))continue;
      const [ax,az]=E.pts[i],[bx,bz]=E.pts[i+1],[na,ma]=E.nrm[i];
      if(i!==last){base=F.p.length/3;section(i);}
      last=i+1;section(last);
      const k=base;
      if(na*(bz-az)-ma*(bx-ax)<0)F.i.push(k,k+1,k+3,k,k+3,k+2);
      else F.i.push(k,k+3,k+1,k,k+2,k+3);
      base+=2;
    }
  }
}
// add a far tile's buildings to its far block F ({p, n, c, i, w}: points, normals, colours, triangles, windows)
function v2FarAdd(F,cx,cz){farRoads(F,cx,cz);const L=farList().get(cx+','+cz);if(!L)return;
  for(const b of L){const {x,z,c,s,w,d,y0,y1,rise}=b,W=(u,y,v)=>[x+u*c+v*s,y,z-u*s+v*c],N=(nu,ny,nv)=>[nu*c+nv*s,ny,-nu*s+nv*c];
    const col=[(b.col>>16&255)/255,(b.col>>8&255)/255,(b.col&255)/255],rc=[(b.rc>>16&255)/255,(b.rc>>8&255)/255,(b.rc&255)/255];
    const poly=(pts,n,cl,win)=>{const k=F.p.length/3;for(const P of pts){F.p.push(...P);F.n.push(...n);F.c.push(...cl);F.w.push(win);}for(let e=1;e+1<pts.length;e++)F.i.push(k,k+e,k+e+1);};
    const u=w/2,v=d/2;
    poly([W(-u,y0,v),W(u,y0,v),W(u,y1,v),W(-u,y1,v)],N(0,0,1),col,b.win);poly([W(u,y0,-v),W(-u,y0,-v),W(-u,y1,-v),W(u,y1,-v)],N(0,0,-1),col,b.win);
    poly([W(u,y0,v),W(u,y0,-v),W(u,y1,-v),W(u,y1,v)],N(1,0,0),col,b.win);poly([W(-u,y0,-v),W(-u,y0,v),W(-u,y1,v),W(-u,y1,-v)],N(-1,0,0),col,b.win);
    if(!rise){const dk=col.map(q=>q*0.86);poly([W(-u,y1,v),W(u,y1,v),W(u,y1,-v),W(-u,y1,-v)],[0,1,0],dk,0);continue;}
    // a gable: its ridge along u, the slopes down to the eaves front and back, the gable ends in the wall's colour
    const ry=y1+rise,l=Math.hypot(rise,v),tile=landscape?-2:0;
    poly([W(-u,y1,v),W(u,y1,v),W(u,ry,0),W(-u,ry,0)],N(0,v/l,rise/l),rc,tile);poly([W(u,y1,-v),W(-u,y1,-v),W(-u,ry,0),W(u,ry,0)],N(0,v/l,-rise/l),rc,tile);
    poly([W(u,y1,v),W(u,y1,-v),W(u,ry,0)],N(1,0,0),col,0);poly([W(-u,y1,-v),W(-u,y1,v),W(-u,ry,0)],N(-1,0,0),col,0);}}
V2_HOOK.far=v2FarAdd;
// for the console: how many buildings, in how many tiles
function farCheck(){const M=farList();let n=0;for(const l of M.values())n+=l.length;return {buildings:n,tiles:M.size};}
export {farSpec,farList,v2FarAdd,farCheck,V2_FARB,FAR_RD,farRoads};

/* Shore approaches use the existing landscape and the gaps in the resort
   walls. All distances here are metres. No walk surfaces or solids. */
import * as THREE from 'three';
import {CH,clamp,hash2,rng,shade,smooth} from './util.js';
import {detailed} from './visuals.js';
import {nearFittings} from './distance.js';
import {gardenBed,palmCrown} from './islandgarden.js';
import {terVN} from './terrain.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {v2Dist,v2Drawn,v2Open,v2Wrap} from './v2.js';
import {azW,AZ_SITES} from './v2azure.js';
import {htW} from './v2hotel.js';
import {THINGS} from './v2things.js';
import {along,BEACH,BEACHES,beachLayout} from './v2beach.js';
import {duneGrass} from './coastart.js';
import {horizonTree} from './index.js';

const accessArt=detailed('access');
const tiles=new Map(),accessPaths=[];
const key=(i,j)=>i+','+j;
function tile(i,j){
  const name=key(i,j);
  if(!tiles.has(name))tiles.set(name,{segments:[],shores:[],beds:[],palms:[],mats:[]});
  return tiles.get(name);
}
const owner=(x,z)=>tile(Math.floor(x/CH),Math.floor(z/CH));
function around(x,z,r,visit){
  for(let i=Math.floor((x-r)/CH);i<=Math.floor((x+r)/CH);i++)
    for(let j=Math.floor((z-r)/CH);j<=Math.floor((z+r)/CH);j++)visit(tile(i,j));
}

function pathDistance(t,x,z){
  let best=100;
  for(const s of t.segments){
    const dx=x-s.x,dz=z-s.z;
    if(Math.abs(dx)>12||Math.abs(dz)>12)continue;
    const u=clamp((dx*s.a+dz*s.b)*s.inv,0,1);
    best=Math.min(best,(dx-u*s.a)**2+(dz-u*s.b)**2);
  }
  return Math.sqrt(best);
}

function route(name,frame,controls){
  const curve=new THREE.CatmullRomCurve3(controls.map(([a,b])=>{
    const [x,z]=frame(a,b);
    return new THREE.Vector3(x,0,z);
  }));
  const length=curve.getLength();
  function at(d,side=0){
    const u=clamp(d/length,0,1),p=curve.getPointAt(u),n=curve.getTangentAt(u);
    return [p.x-side*n.z,p.z+side*n.x];
  }
  accessPaths.push({name,length,at});
  let [x,z]=at(0);
  const count=Math.ceil(length/2);
  for(let i=1;i<=count;i++){
    const [u,v]=at(length*i/count),a=u-x,b=v-z;
    const seg={x,z,a,b,inv:1/(a*a+b*b)};
    around(x,z,12,t=>t.segments.push(seg));
    x=u;z=v;
  }
  // One owner for the whole run, even when it straddles a tile boundary.
  const end=length-3,start=Math.max(3,end-15);
  owner(...at((start+end)/2)).mats.push({at,start,end});
}

function planAccess(){
  beachLayout();
  // Bend around existing trees. The bar path joins the marina approach
  // inland of its sign and leaves the volleyball court clear.
  const world=(x,z)=>[x,z];
  route('Market Street',world,[[13775,-1960],[13757,-1959],[13744,-1953],[13725,-1952],[13706,-1956],[13688,-1953],[13662,-1945]]);
  route('Marina',world,[[13774,-1822],[13756,-1821],[13739,-1822],[13722,-1827],[13703,-1825],[13685,-1828],[13660,-1830]]);
  route('Town Beach bar',world,[[13718,-1827],[13710,-1839],[13703,-1854],[13688,-1866],[13677,-1880],[13665,-1883]]);
  route('Sunset Cay Hotel',htW,[[-23,0],[-26,-10],[-26,-30],[-24,-43],[-17,-59],[-19,-72],[-16,-85]]);
  // Use the resort's navigation nodes for the exact gate centres. The
  // Lagoon's second exit already has its own raised walk over the water.
  const bends={
    bay:{w:[[-34,-79],[-29,-96],[-25,-116]],e:[[52,-79],[47,-98],[49,-111]]},
    lagoon:{w:[[-41,-69],[-45,-81],[-43,-97],[-35,-115],[-33,-137]]},
    cove:{w:[[-18,-64],[-16,-77]],e:[[18,-65],[15,-79]]}
  };
  for(const s of AZ_SITES)if(s.kind==='resort'){
    for(const [side,points] of Object.entries(bends[s.id])){
      const gate=s.nav.N['gap'+side];
      route(s.id+'-'+side,(u,v)=>azW(s,u,v),[[gate.u,gate.v],...points]);
    }
  }

  // Reserve open sand at every occupied spot, and broad sight lines
  // seaward of the chairs. Tall crowns sit behind the lower dune scrub.
  const clear=(x,z,room)=>{
    const t=tiles.get(key(Math.floor(x/CH),Math.floor(z/CH)));
    if(t&&pathDistance(t,x,z)<room)return false;
    return v2Open(x,z,4,3,3,3,2)&&v2Dist(x,z)>18&&
      !BEACH.items.some(i=>(x-i.x)**2+(z-i.z)**2<(i.r+room+1)**2)&&
      !THINGS.some(i=>(x-i.x)**2+(z-i.z)**2<25);
  };
  const trees=[];
  function bed(x,z,scale,tall){
    if(!clear(x,z,2.3))return;
    const seed=hash2(x*16,z*16),r=rng(seed);
    const patch={x,z,scale,seed};
    owner(x,z).beds.push(patch);
    if(!tall||!clear(x,z,3.7)||trees.some(p=>(x-p.x)**2+(z-p.z)**2<27))return;
    const tree={x,z,h:5.4+4.6*r(),seed};
    owner(x,z).palms.push(tree);
    trees.push(tree);
  }
  for(const b of BEACHES){
    for(let s=0;s<=b.L;s+=14){
      const q=along(b.P,s,33);
      around(q.x,q.z,32,t=>t.shores.push(q));
    }
    const r=rng(b.seed+8642);
    for(let s=3;s<b.L;s+=10+11*r()){
      const depth=26+18*r();
      for(let i=0;i<3;i++){
        const p=along(b.P,s+r()*10-5,depth+14*r()-7);
        bed(p.x,p.z,.8+r()*.65,i===0||i===1&&r()<.35);
      }
    }
  }
  for(const p of accessPaths){
    const r=rng(hash2(...p.at(0)));
    for(const side of [-1,1])for(let d=5+r()*4;d<p.length-4;d+=5+6*r()){
      const [x,z]=p.at(d,side*(3.6+r()*3.4));
      bed(x,z,.71+.55*r(),r()<.43);
    }
  }
}

function accessTile(cx,cz){
  if(!accessArt)return;
  if(!accessPaths.length)planAccess();
  return tiles.get(key(wrapCX(cx),wrapCZ(cz)));
}

// Colour the original coarse vertices on both sides of a tile boundary.
// The same world-space field moves the sand line inland and vegetation
// towards the shore in pockets, leaving the wet sand alone.
function strandTint(t,x,z,d,col){
  if(d<18||d>58||!t)return;
  [x,z]=v2Wrap(x,z);
  let nearest=32*32;
  for(const q of t.shores)nearest=Math.min(nearest,(q.x-x)**2+(q.z-z)**2);
  const weight=smooth(32,18,Math.sqrt(nearest));
  if(!weight)return;
  const patch=terVN(x*.044,z*.044),rough=terVN(x*.17,z*.17);
  const f=smooth(24,46,d+27*(patch-.5)+11*(rough-.5));
  const k=weight*smooth(18,26,d)*smooth(58,46,d);
  const tint=[.86-.43*f,.79-.18*f,.60-.335*f];
  for(let j=0;j<3;j++)col[j]+=(tint[j]-col[j])*k;
}

// Subdivide only cells crossed by a tread. Interpolate within the same
// two triangles as v2Grid, including their diagonal, normals and surface
// markers. The walkable height remains identical even on sloping banks.
function accessCell(T,t,a,c,x,z,size){
  if(!t?.segments.length)return false;
  [x,z]=v2Wrap(x,z);
  if(pathDistance(t,x+.5*size,z+.5*size)>2.85+.71*size)return false;
  const n=5,base=T.p.length/3;
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const u=i/n,v=j/n,wx=x+size*u,wz=z+size*v;
    const d=pathDistance(t,wx,wz),scatter=terVN(wx*.81,wz*.81)-.5;
    const edge=d+.31*scatter+.41*(terVN(wx*.19,wz*.19)-.5);
    const wear=smooth(2.1,1.04,edge),rim=smooth(2.45,1.48,edge)-wear;
    const light=.91+.11*scatter+.08*terVN(wx*.25,wz*.25)-.16*rim;
    const mid=u<v?c:a+1;
    const interpolate=(arr,stride,k)=>arr[a*stride+k]*(1-Math.max(u,v))+
      arr[mid*stride+k]*Math.abs(u-v)+arr[(c+1)*stride+k]*Math.min(u,v);
    for(let k=0;k<3;k++){
      T.p.push(interpolate(T.p,3,k));
      T.n.push(interpolate(T.n,3,k));
      const old=interpolate(T.c,3,k);
      T.c.push(old*(1-wear)*(1-.22*rim)+[.91,.777,.541][k]*light*wear);
    }
    T.uv.push(interpolate(T.uv,2,0),interpolate(T.uv,2,1));
    if(i&&j){
      const b=base+j*(n+1)+i;
      T.i.push(b-n-2,b-1,b,b-n-2,b,b-n-1);
    }
  }
  return true;
}

// Low removable slats over the loose sand. Sample both edges and the
// centre independently so a bank cannot lift a whole board off the ground.
function beachMat(P,X,Z,ground,{at,start,end}){
  const n=Math.round((end-start)/.274),step=(end-start)/n;
  const spot=(d,side,h)=>{
    const [x,z]=at(d,side);
    return [x-X,ground(x,z)+h,z-Z];
  };
  const r=rng(hash2(...at(start)));
  for(let i=0;i<n;i++){
    const a=start+i*step,b=a+step-.016,w=1.02+r()*.044;
    const col=shade(0xc59763,.8+.31*r());
    for(const s of [-1,1]){
      const l=Math.min(0,s*w),h=Math.max(0,s*w);
      P.quad([spot(a,l,.032),spot(a,h,.032),spot(b,h,.032),spot(b,l,.032)],[0,1,0],col);
    }
  }
  const detail=P.i.length;
  // Recessed dark edge and a pair of pegs in each slat. Both disappear
  // with the rope at distance, leaving the continuous strip of timber.
  for(let i=0;i<n;i++){
    const a=start+i*step,d=a+step*.45;
    for(const s of [-1,1]){
      const l=Math.min(0,s),h=Math.max(0,s),u=.84*s;
      P.quad([spot(a,l,.035),spot(a,h,.035),spot(a+.02,h,.035),spot(a+.02,l,.035)],[0,1,0],0x795236);
      P.quad([spot(d,u-.017,.039),spot(d,u+.017,.039),spot(d+.034,u+.017,.039),spot(d+.034,u-.017,.039)],[0,1,0],0x50412d);
    }
  }
  for(const side of [-1,1]){
    const runs=Math.round((end-start)/2.8);
    let last;
    for(let i=0;i<=runs;i++){
      const d=start+(end-start)*i/runs;
      const [x,y,z]=spot(d,1.35*side,0);
      P.cyl(x,y-.13,z,.079,1.03,0x916039,7,.065);
      P.cyl(x,y+.71,z,.076,.096,0xead495,7);
      P.cyl(x,y+.81,z,.073,.086,0x187471,7);
      const anchor=[x,y+.74,z];
      if(last){
        let prev=last;
        for(let j=1;j<=5;j++){
          const f=j/5,pt=anchor.map((v,k)=>last[k]+(v-last[k])*f);
          pt[1]-=.89*f*(1-f);
          P.tube(...prev,...pt,.019,.019,0xe4c58a,4,{top:false});
          prev=pt;
        }
      }
      last=anchor;
    }
  }
  nearFittings(P,detail);
}

function accessDraw(k,t){
  const [X,Z]=v2Wrap(k.ox,k.oz),cache=new Map();
  const ground=(x,z)=>v2Drawn(x,z,cache);
  const {T,V,P}=k;
  for(const p of t.mats)beachMat(P,X,Z,ground,p);
  for(const p of t.palms)palmCrown(T,V,p.x-X,ground(p.x,p.z)-.12,p.z-Z,p.h,p.seed);
  const grass=T.i.length,leaves=V.i.length;
  for(const b of t.beds){
    const r=rng(b.seed);
    for(let j=0;j<7;j++){
      const a=j*2.4+r(),d=j===0?0:Math.sqrt(j)*b.scale;
      const x=b.x+d*Math.cos(a),z=b.z+d*Math.sin(a);
      if(pathDistance(t,x,z)<2.55||v2Dist(x,z)<17||!v2Open(x,z,2,2,2,2,2))continue;
      const size=b.scale*(1.09-j*.073)*(.68+.54*r()),seed=hash2(23*x,23*z);
      const y=ground(x,z)-.07;
      if(j<5)gardenBed(V,x-X,y,z-Z,size,seed,j===1&&r()<.44);
      else duneGrass(T,x-X,y,z-Z,size*.81,seed);
    }
  }
  nearFittings(V,leaves);
  nearFittings(T,grass);
}

function accessFar(F,cx,cz){
  const t=accessTile(cx,cz);
  if(!t)return;
  for(const p of t.palms)horizonTree(F,p.x,F.roadHeight(p.x,p.z)-.22,p.z,p.h/7.5,false,p.seed,true);
}

export {accessArt,accessTile,accessPaths,pathDistance,strandTint,accessCell,accessDraw,accessFar};

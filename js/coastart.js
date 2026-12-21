/* The islands' shore follows the clockwise coast spline. Seed each stretch
   separately so streaming order and the simulation's random stream stay independent. */
import {CH,hash2,rng,shade,smooth} from './util.js';
import {detailed} from './visuals.js';
import {terVN} from './terrain.js';
import {nearFittings} from './distance.js';
import {palmCrown,gardenBed} from './islandgarden.js';
import {V2_ISLES,V2_CLIFF,v2Dist,v2Open,v2Drawn,v2Wrap} from './v2.js';
import {caL} from './v2castle.js';
import {THINGS} from './v2things.js';
import {BEACHES} from './v2beach.js';
import {horizonTree,slab,stoneFace} from './index.js';

const coastArt=detailed('coast');
let stretches;
function coastSites(cx,cz){
  if(!stretches){
    stretches=new Map();
    for(const {seg} of V2_ISLES)seg.forEach(([ax,az],i)=>{
      const [bx,bz]=seg[(i+1)%seg.length],len=Math.hypot(bx-ax,bz-az);
      const tx=(bx-ax)/len,tz=(bz-az)/len,x=(ax+bx)/2,z=(az+bz)/2;
      const at=(u,d)=>[x+tx*u-tz*d,z+tz*u+tx*d];
      const [mx,mz]=at(0,14),key=Math.floor(mx/CH)+','+Math.floor(mz/CH);
      if(!stretches.has(key))stretches.set(key,[]);
      stretches.get(key).push({x,z,len,at,seed:hash2(x,z),yaw:Math.atan2(tz,tx),
        cliff:Math.hypot(x-V2_CLIFF.x,z-V2_CLIFF.z)<V2_CLIFF.R2});
    });
  }
  return stretches.get(cx+','+cz);
}

// Keep the full width of the managed beaches clear, including their swimmers.
function freeShore(x,z){
  if(x<13740&&z>-2040&&z<-1680)return false;
  for(const b of BEACHES){
    const [ax,az]=b.a(),[bx,bz]=b.b();
    if(x>Math.min(ax,bx)-55&&x<Math.max(ax,bx)+55&&z>Math.min(az,bz)-55&&z<Math.max(az,bz)+55)return false;
  }
  return true;
}
function openSand(x,z){
  return v2Open(x,z,6,5,5,5,5)&&!THINGS.some(t=>Math.abs(x-t.x)<5&&Math.abs(z-t.z)<5);
}
function palms(site,plant){
  const r=rng(site.seed);
  if(r()>.39)return;
  const d=21+17*r(),count=1+Math.floor(2.3*r());
  for(let i=0;i<count;i++){
    const [x,z]=site.at((i-1)*4+r()*2,d+(r()-.5)*10),h=5.5+r()*4.3;
    if(openSand(x,z))plant(x,z,h,hash2(x,z));
  }
}
function farCoast(F,cx,cz){
  const sites=coastSites(cx,cz);
  if(!sites)return;
  for(const s of sites){
    if(s.cliff||!freeShore(s.x,s.z))continue;
    palms(s,(x,z,h,seed)=>horizonTree(F,x,F.roadHeight(x,z)-.22,z,h/7.5,false,seed,true));
  }
}

// The two sides of each bedding plane have different hardness. Let softer
// layers recede under shelves and step whole columns back at deep joints.
const beds=[0,.11,.18,.31,.39,.49,.55,.73,.78,.86,.94,.98,1];
function ledges(T,X,Z,gy,s){
  const count=Math.ceil(s.len/.95);
  let prev,prevWidth;
  for(let i=0;i<=count;i++){
    const [x,z]=s.at((i/count-.5)*s.len,0),[u]=caL(x,z);
    const nx=v2Dist(x+1,z)-v2Dist(x-1,z),nz=v2Dist(x,z+1)-v2Dist(x,z-1),l=Math.hypot(nx,nz);
    const top=gy(x+nx/l*18,z+nz/l*18);
    // Sink the ends into the existing face, leaving the cave arch intact.
    const width=smooth(9,22,Math.abs(u+185))*smooth(.5,5,top);
    const fault=smooth(.28,.55,terVN(x*.17,z*.17)),slope=terVN(x*.039,z*.039);
    const row=beds.map((t,j)=>{
      const noise=terVN(x*.57+j*43,z*.52),face=terVN(x*.17,z*.13+t*5);
      const joint=smooth(.22,.58,terVN(x*.27+t,z*.16+t*2));
      const rise=.22*(slope-.5)+.09*(fault-.5)+.08*(face-.5)+.03*(noise-.5);
      const v=t+Math.sin(t*Math.PI)*rise;
      const relief=(.65+2.3*face+1.45*fault+1.84*joint+1.1*noise+.65*(j%2))*width;
      const d=Math.max(4.9,9.5+6.5*v-relief)+(t===1?5:0)+3*(1-width);
      const y=-.95+(top+.67)*v+(j===beds.length-2?1.9*face*width:0);
      const light=.55+.26*joint+.25*face+.19*noise+.07*(j%2);
      return [x-X+nx/l*d,y,z-Z+nz/l*d,light*(.62+.38*smooth(0,.17,v))];
    });
    if(prev&&(width>0||prevWidth>0)){
      for(let j=1;j<row.length;j++){
        const tint=j%2?0xc6b69e:0xb9ac9a;
        stoneFace(T,prev[j-1],prev[j],row[j],tint,5);
        stoneFace(T,prev[j-1],row[j],row[j-1],tint,5);
      }
    }
    prev=row;prevWidth=width;
  }
}

// Narrow blades bend away from the root. Share the two sides of each
// blade and bury the darker base in the actual triangle under the tuft.
function duneGrass(T,x,y,z,size,seed){
  const r=rng(seed);
  for(let j=0;j<15;j++){
    const a=r()*6.28,c=Math.cos(a),s=Math.sin(a),w=.033*size;
    const h=size*(.28+.68*r()),reach=size*(.16+.45*r());
    const u=x+.32*reach*c,v=z+.32*reach*s;
    T._emit([u-s*w,y,v+c*w,0,1,0,.46,u+s*w,y,v-c*w,0,1,0,.46,
      u+reach*c+.13*size,y+h,v+reach*s,0,1,0,1.1],
      [0,1,2,2,1,0],shade(j%3?0x9eab58:0xdec27b,.76+.36*r()));
  }
}

function driftwood(T,X,Z,gy,r,s,d){
  const a=-3+r()*5,len=1.2+2*r(),bend=(r()-.5)*1.3;
  const point=(t,v,h)=>{
    const [x,z]=s.at(a+len*t,d+bend*t+v);
    return [x-X,gy(x,z)+h,z-Z];
  };
  const root=point(0,0,.08),fork=point(.58,-.1,.13);
  T.tube(...root,...fork,.14,.105,0x998065,7);
  T.tube(...fork,...point(1,0,.05),.103,.04,0xb6a083,7);
  T.tube(...fork,...point(.78,.33,.24),.062,.023,0xa79070,5);
  for(let j=0;j<4;j++)T.tube(...root,...point(-r()*.18,r()-.5,.42*r()),.064,.021,0x90775c,5);
}

function dressCoast(k){
  const [X,Z]=v2Wrap(k.ox,k.oz),sites=coastSites(Math.floor(X/CH),Math.floor(Z/CH));
  if(!sites)return;
  const cache=new Map(),gy=(x,z)=>v2Drawn(x,z,cache),{T,V}=k;
  for(const s of sites){
    if(!freeShore(s.x,s.z))continue;
    const r=rng(s.seed^0x5ad12);
    if(s.cliff){
      ledges(T,X,Z,gy,s);
      const rim=rng(s.seed);
      for(let i=0;i<5;i++){
        const [x,z]=s.at(rim()*12-6,16+rim()*5);
        if(openSand(x,z))gardenBed(V,x-X,gy(x,z)-.18,z-Z,.54+rim(),hash2(x,z),false);
      }
      if(Math.abs(caL(s.x,s.z)[0]+185)<18)continue;
    }else{
      palms(s,(x,z,h,seed)=>palmCrown(T,V,x-X,gy(x,z)-.15,z-Z,h,seed));
      const depth=13+21*r();
      const start=T.i.length;
      for(let i=0;i<16;i++){
        const [x,z]=s.at((r()+r()-1)*9,depth+(r()+r()-1)*8),size=.4+1.36*r();
        if(!openSand(x,z))continue;
        const y=gy(x,z)-.06,seed=hash2(3*x,3*z);
        if(i%3===0)gardenBed(V,x-X,y,z-Z,size*.82,seed,i===0);
        else duneGrass(T,x-X,y,z-Z,size,seed);
      }
      nearFittings(T,start);
    }
    // Fallen blocks in the shallows and scattered stones above the wet sand.
    const rocks=s.cliff||r()<.22,d=s.cliff?5.95:7+r()*5;
    if(!openSand(...s.at(0,d)))continue;
    if(rocks){
      const offshore=r()<.52,scale=s.cliff?1.4:.94;
      for(let i=0;i<6;i++){
        const [x,z]=s.at(r()*8-4,(offshore?-2.8:d)+r()*2-1),w=scale*(.31+r()**2*1.53);
        if(!openSand(x,z))continue;
        slab(T,X,Z,gy,r,x,z,w,w*(.48+.28*r()),w*(.45+.62*r()),s.yaw+r()*.65,shade(0x978875,.77+.32*r()));
      }
    }
    const start=T.i.length;
    if(!s.cliff&&r()<.29)driftwood(T,X,Z,gy,r,s,d);
    for(let i=0;i<(s.cliff?23:12);i++){
      const [x,z]=s.at((r()+r()-1)*7,d+(r()+r()-1)*3),w=.04+r()**4*(s.cliff?.34:.18);
      const tone=shade(i%3?0x897763:0xd4be9e,.73+.36*r());
      // Sink the rounded base a little into the sand.
      T.blob(x-X,gy(x,z)-.12*w,z-Z,1.72*w,.68*w,1.2*w,tone,{seg:5,rings:2,n:2.7,lump:.21});
    }
    nearFittings(T,start);
  }
}

export {coastArt,dressCoast,farCoast,duneGrass};

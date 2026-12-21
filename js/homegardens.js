/* Harbour Town plots. Work in the same local frame as the walls, with
   the street at +z. The yard extends from the back wall towards -z. */
import {CH,hash2,rng,shade} from './util.js';
import {detailed} from './visuals.js';
import {gardenBed,gardenSpray} from './islandgarden.js';
import {trBalcony,trFace} from './trim.js';
import {treeSites,v2Drawn,v2Open} from './v2.js';
import {TW_BLD,TW_C,TW_R,bOverlap,twClear} from './v2town.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {accessTile,pathDistance} from './beachaccess.js';

const homeArt=detailed('homes'),serviceArt=detailed('service');

// Keep the four-metre bays aligned with the joinery. If the wall ends
// inside a shutter or window, finish that bay with plain siding instead.
function townWalls(W,B){
  const {w,d,col,shop}=B,start=W.p.length/3;
  const y0=B.y0+(shop?3.5:0),fl=B.fl-(shop?1:0);
  W.box(0,y0,0,w,fl*3.5,d,col,shop?'classic':'house');
  if(shop?!serviceArt:!homeArt)return;
  for(let f=0;f<4;f++){
    const {at,L,n}=trFace(0,0,w,d,f),tail=L%4;
    if(tail<.6||tail>=3.4)continue;
    const a=L-tail,k=start+4*f;
    for(const j of [1,2]){
      const [x,,z]=at(a,0,0);
      W.p[3*(k+j)]=x;W.p[3*(k+j)+2]=z;
      W.uv[2*(k+j)]=W.uv[2*k]+a/16;
    }
    const top=y0+fl*3.5;
    W.quad([at(a,0,y0),at(L,0,y0),at(L,0,top),at(a,0,top)],n,col);
    for(let j=0;j<4;j++){
      const offset=W.uv.length-8+j*2;
      W.uv[offset]=W.uv[2*k]+(a+(j===1||j===2?.53:0))/16;
      W.uv[offset+1]=j>=2?fl/4:0;
    }
  }
}

const lots=new Map(),paths=new Map();
function rearPoint(B,u,v){
  return [B.x+B.c*u-B.s*(B.d/2+v),B.z-B.s*u-B.c*(B.d/2+v)];
}

// Test the rotated footprints in town order, even if a different tile
// streams first. Reserve open ends for crossing between neighbouring plots.
function planYards(){
  const taken=[],trees=new Map();
  function trunks(i,j){
    const key=i+','+j;
    if(!trees.has(key)){
      const row=[],x=(i+.5)*CH,z=(j+.5)*CH;
      treeSites(x,z,rng(hash2(i,j)),null,(u,v)=>row.push([x+u,z+v]));
      trees.set(key,row);
    }
    return trees.get(key);
  }
  for(const B of TW_BLD){
    if(B.shop)continue;
    const seed=hash2(B.x,B.z),w=B.w-1.32;
    const near=TW_BLD.filter(o=>o!==B&&Math.abs(o.x-B.x)<36&&Math.abs(o.z-B.z)<36);
    const sides=[1,-1].map(s=>{
      const u=s*(B.w/2+1.45);
      return twClear(B.x+B.c*u,B.z-B.s*u,.94);
    });
    let depth=0;
    for(const d of [5.8+seed%4,4.4,2.7]){
      const [x,z]=rearPoint(B,0,d/2);
      const rect={x,z,w,d,c:B.c,s:B.s};
      if(near.some(o=>bOverlap(rect,o,.8))||taken.some(o=>Math.abs(o.x-x)<25&&Math.abs(o.z-z)<25&&bOverlap(rect,o,.55)))continue;
      const clear=(u,v)=>{
        const [a,b]=rearPoint(B,u,v),tile=accessTile(Math.floor(a/CH),Math.floor(b/CH));
        return (!tile||pathDistance(tile,a,b)>3.25)&&v2Open(a,b,4,.55,2,2,2);
      };
      if(![-w/2,0,w/2].every(u=>clear(u,d)&&clear(u,d/2)))continue;
      taken.push(rect);depth=d;break;
    }
    const bays=Math.floor((B.w+.6)/4);
    let bay=2,gate=B.w/2-bay,door=false;
    // Try another window bay when a mature tree stands in the path or
    // the threshold would be too high above the lawn.
    for(let k=0;depth&&k<bays;k++){
      bay=2+4*(((seed>>>6)+k)%bays);
      gate=B.w/2-bay;
      const rise=v2Drawn(...rearPoint(B,gate,.15))-B.y0;
      if(rise<=-.86||rise>=.32)continue;
      door=true;
      for(let v=1;v<=depth+.4;v+=.6){
        const [x,z]=rearPoint(B,gate,v);
        if(trunks(Math.floor(x/CH),Math.floor(z/CH)).some(([a,b])=>Math.hypot(a-x,b-z)<1.32)){
          door=false;break;
        }
      }
      if(door)break;
    }
    lots.set(B,{seed,sides,depth,bays,bay,gate,door});
    if(door&&homeArt)reserve(B,gate,depth,0);
  }
  if(!serviceArt)return;
  // Fit delivery pads after gardens so no new work displaces a house plot.
  for(const B of TW_BLD){
    if(!B.shop)continue;
    const seed=hash2(B.x,B.z),s=seed%2?1:-1;
    const width=Math.min(6.2,B.w-1.24),gate=s*(B.w-width)*.26;
    let depth=0;
    for(const d of [2.65,1.55]){
      const [x,z]=rearPoint(B,gate,d/2);
      const rect={x,z,w:width,d,c:B.c,s:B.s};
      const overlaps=o=>o!==B&&Math.abs(o.x-x)<22&&Math.abs(o.z-z)<22&&bOverlap(rect,o,.4);
      if(TW_BLD.some(overlaps)||taken.some(overlaps))continue;
      const clear=(u,v)=>{
        const [a,b]=rearPoint(B,gate+u,v),tile=accessTile(Math.floor(a/CH),Math.floor(b/CH));
        return v2Open(a,b,3.6,.35,2,2,2)&&(!tile||pathDistance(tile,a,b)>2.9)&&
          !trunks(Math.floor(a/CH),Math.floor(b/CH)).some(([p,q])=>Math.hypot(p-a,q-b)<1.06);
      };
      if(![-.5,-.25,0,.25,.5].every(f=>clear(width*f,d)&&clear(width*f,d*.5)))continue;
      depth=d;taken.push(rect);
      reserve(B,gate,d,width/2);
      break;
    }
    lots.set(B,{seed,depth,gate,width});
  }
}

function reserve(B,gate,depth,width){
  const [x,z]=rearPoint(B,gate,0),half=depth/2,radius=half+width+2;
  const a=x-B.s*half,b=z-B.c*half;
  for(let i=Math.floor((a-radius)/CH);i<=Math.floor((a+radius)/CH);i++){
    for(let j=Math.floor((b-radius)/CH);j<=Math.floor((b+radius)/CH);j++){
      const key=i+','+j;
      if(!paths.has(key))paths.set(key,[]);
      paths.get(key).push({x,z,c:B.c,s:B.s,depth,width});
    }
  }
}

function yardPlan(B){
  if(!lots.size)planYards();
  return lots.get(B);
}

function yardPaths(cx,cz){
  if(!homeArt&&!serviceArt)return;
  const i=wrapCX(cx),j=wrapCZ(cz);
  if(Math.hypot((i+.5)*CH-TW_C[0],(j+.5)*CH-TW_C[1])>TW_R+CH+20)return;
  if(!lots.size)planYards();
  return paths.get(i+','+j);
}

function onStones(list,x,z,margin){
  for(const p of list){
    const u=x-p.x,v=z-p.z,d=-u*p.s-v*p.c;
    if(d>=0&&d<p.depth+(p.width?.5:0)&&Math.abs(u*p.c-v*p.s)<(p.width?p.width+.4:margin))return true;
  }
  return false;
}

// Slim painted frames and sills. Only the exposed surfaces need faces.
function windowTrim(P,F,a,y,paint){
  const {at,n}=F,h=y+1.54;
  const strip=(x,z,b,t,o)=>P.quad([at(x,o,b),at(z,o,b),at(z,o,t),at(x,o,t)],n,paint);
  strip(a-.85,a-.75,y,h,.025);strip(a+.75,a+.85,y,h,.025);
  strip(a-.91,a+.91,h,h+.11,.035);
  strip(a-.94,a+.94,y-.11,y,.18);
  P.quad([at(a-.94,.18,y),at(a+.94,.18,y),at(a+.94,0,y),at(a-.94,0,y)],[0,1,0],paint);
  P.quad([at(a-.94,0,y-.11),at(a+.94,0,y-.11),at(a+.94,.18,y-.11),at(a-.94,.18,y-.11)],[0,-1,0],shade(paint,.68));
}

function wallVine(V,F,a,y,r){
  const angle=Math.atan2(F.t[2],F.t[0]),tone=r()<.5?0xffcfaa:0xffedeb;
  for(let j=0;j<15;j++){
    const t=j/14,x=a+(t<.68?.13*Math.sin(12*t):(t-.68)*5);
    const pos=F.at(x,.24,y+Math.min(3.19,t*4.55));
    gardenSpray(V,j>3&&j%3===0?0:1,...pos,.79+r()*.79,j>9&&j%2?-.64:1.04,angle+r()*.45-.22,.17,tone);
  }
}

function rearDoor(P,V,G,B,x,ground,paint,trim,seed){
  const back=B.d/2,frame=shade(trim,.85),base=B.y0,bottom=ground-base;
  const panel=(u,y,o,w,h,d,c)=>P.box(x+u,base+y,-back-o,w,h,d,c);
  // Twin painted doors beneath the original transom and shutters.
  panel(0,bottom,.062,1.64,2.16-bottom,.105,shade(paint,.62));
  for(const s of [-1,1]){
    panel(s*.855,bottom,.071,.12,2.67-bottom,.126,trim);
    const h=(2.13-bottom)/2;
    for(const y of [bottom,bottom+h])panel(s*.405,y+.077,.118,.64,h-.154,.036,paint);
    panel(s*.089,bottom+h-.14,.15,.034,.28,.07,0xc69253);
  }
  panel(0,2.13,.079,1.64,.102,.105,frame);
  panel(0,2.64,.07,1.96,.13,.17,trim);
  panel(0,bottom-.17,.17,1.95,.22,.38,frame);
  const lamp=x>0?-1.47:1.47;
  panel(lamp,1.89,.12,.19,.32,.23,0x434c46);
  G.box(x+lamp,base+1.94,-back-.238,.13,.21,.042,0xffd898);
  if(seed%3===0)return;
  // A bracketed shade with a pitched canvas top or a vine-covered arbour.
  const leafy=seed%3===1;
  for(const s of [-1,1]){
    const u=x+s*1.24;
    P.tube(u,base+2.29,-back,u,base+2.79,-back-1.1,.055,.054,frame,4,{top:false});
    panel(s*1.24,2.78,.68,.11,.14,1.36,trim);
  }
  panel(0,2.77,1.24,2.98,.16,.12,trim);
  if(leafy){
    for(let i=-3;i<=3;i++)panel(i*.43,2.93,.69,.084,.11,1.48,frame);
    const r=rng(seed+7);
    for(let i=0;i<13;i++)gardenSpray(V,i%4?1:0,x-1.36+i*.22,base+3,-back-1.24*r()-.21,
      1.24,i%3?.39+r()*.49:-.37-r()*.49,Math.PI+.9*r()-.45,.32,0xffdbbd);
  }else{
    for(let i=0;i<7;i++){
      const a=x+1.54-i*.44,b=a-.44,y=base+2.98,z=-back-1.41;
      const col=i%2?trim:paint;
      const pts=[[a,y,z],[b,y,z],[b,y+.23,-back],[a,y+.23,-back]];
      P.quad(pts,[0,.987,-.161],col);
      P.quad(pts.slice().reverse(),[0,-.987,.161],shade(col,.69));
      panel(a-x-.22,2.74,1.41,.44,.24,.035,col);
    }
  }
}

// Low rails follow the ground between posts. Keep a broad gap in the
// middle of the plot and vary which end of the bed returns toward the wall.
function border(P,V,B,depth,ground,r,paint,gate){
  const half=B.w/2-.77,side=gate>0?-1:1;
  const at=(u,v,h)=>[u,ground(u,v)+h,-B.d/2-v];
  const tone=r()<.5?0xffc28d:0xffeded;
  const bed=(u,v,s,bloom)=>{
    const angle=r()*6.28;
    gardenBed(V,...at(u,v,-.075),s*.84,r()*1e6|0,false);
    if(bloom)for(let i=0;i<3;i++){
      gardenSpray(V,0,...at(u,v,-.04),1.17*s,s*(1.03+r()*.34),angle+i*2.1,.31*s,tone);
    }
  };
  const timber=r()<.51?0x946746:paint;
  const start=side*half,end=gate+1.48*side;
  const reach=Math.abs(start-end),length=Math.min(depth-1,2.3+3*r());
  const rail=r()<.78&&depth>3;
  function run(a,b,c,d,count,join){
    let last;
    for(let i=0;i<=count;i++){
      const t=i/count,x=a+(c-a)*t,v=b+(d-b)*t,pt=at(x,v,-.12);
      if(rail){
        if(i||!join)P.box(...pt,.128,1.03,.128,timber);
        if(last)for(const h of [.5,.86]){
          P.tube(last[0],last[1]+h,last[2],x,pt[1]+h,pt[2],.069,.069,shade(timber,.88),4,{top:false});
        }
      }
      if(last){
        for(const offset of [.22,.73]){
          const u=x-(c-a)*offset/count,z=v-(d-b)*offset/count;
          bed(u-side*r()*.5,z-r()*.45,.78+.53*r(),r()<.43);
        }
      }
      last=pt;
    }
  }
  run(start,depth-length,start,depth,Math.ceil(length/1.9),false);
  if(reach>1)run(start,depth,end,depth,Math.ceil(reach/2.05),true);
  for(let i=0;i<4;i++){
    const u=-start*.9+side*i*.64;
    if(Math.abs(u-gate)>1.32)bed(u,depth-.25-r()*.79,.74+.43*r(),i%3===0);
  }
  for(let a=1;a<B.w-1;a+=1.1+r()*.81){
    const u=a-B.w/2;
    if(Math.abs(u-gate)>1.46)bed(u,.69+r()*.32,.58+.44*r(),r()<.4);
  }
}

function stones(P,B,ground,gate,depth,r){
  const count=Math.floor((depth-.44)/.72),back=-B.d/2;
  const colour=r()<.5?0xc9b39a:0xc2bfb1;
  for(let i=0;i<count;i++){
    const x=gate+.36*Math.sin(i*.55),v=.78+.72*i,h=.265+r()*.05,w=.43+r()*.14;
    const p=(a,b)=>[x+a,ground(x+a,v+b)+.029,back-v-b];
    const c=shade(colour,.83+r()*.19);
    P.quad([p(-w,-h),p(w,-h),p(w-.06,h),p(-w+.025,h-.027)],[0,1,0],c);
  }
}

function homeGarden(P,V,G,B,heights){
  const {w,d,y0,fl}=B,{seed,sides,depth,bays,bay,gate:x,door}=yardPlan(B),r=rng(seed+818);
  const paint=[0x365d5a,0x4e6176,0x854936,0x57705c,0x795041][seed%5];
  const trim=[0xe8dfc4,0xddd8c7,0xefeada,0xccc4af][(seed>>4)&3];
  const ground=(u,v)=>v2Drawn(...rearPoint(B,u,v),heights);
  const top=y0+fl*3.5;
  for(const f of [0,1,3]){
    if(f!==3&&!sides[f])continue;
    const F=trFace(0,0,w,d,f),{L,at}=F;
    for(let a=2;a+1.4<=L;a+=4){
      for(let i=f===3&&door&&a===bay?1:0;i<fl;i++)windowTrim(P,F,a,y0+3.5*(i+20/64),trim);
    }
    if(f===3)continue;
    if(!B.flat){
      const h=top+.15+Math.min(4,d*.32)*.39;
      const [x,,z]=at(L/2,.271,h);
      P.box(x,h-.4,z,.077,.91,1.14,trim);
      P.box(x,h-.31,z,.088,.73,.95,paint);
      for(let j=0;j<5;j++)P.box(x,h-.26+.13*j,z,.137,.05,.91,shade(trim,.79));
    }
    const s=f===0?1:-1;
    const vine=f===0?3.98:L>9.5?7.96:3.98;
    wallVine(V,F,vine,y0-.25,r);
    for(let j=0;j<d-1.9;j+=1.2+r()*.77){
      const u=s*(w/2+.59+r()*.34),v=-d+1.25+j;
      const [x,z]=rearPoint(B,u,v);
      if(v2Open(x,z,3.3,.41,1,1,1))gardenBed(V,u,ground(u,v)-.08,-d/2-v,.62+r()*.51,r()*1e6|0,r()<.4);
    }
  }
  const F=trFace(0,0,w,d,3),z=-d/2,drain=(seed%2?1:-1)*(w/2-.25);
  for(const s of [-1,1])P.box(s*(w/2-.044),y0,z,.137,top-y0,.137,trim);
  P.cyl(drain,y0,z-.12,.061,top-y0,0x52615b,6);
  if(!B.flat){
    P.box(0,top-.06,z-.17,w+.42,.22,.26,trim);
    P.tube(-w/2-.21,top+.085,z-.34,w/2+.21,top+.085,z-.34,.095,.095,0x586561,6);
    P.tube(drain,top-.24,z-.12,drain,top+.07,z-.34,.062,.062,0x52615b,6);
  }
  if(!depth)return;
  if(door){
    rearDoor(P,V,G,B,x,ground(x,.15)+.048,paint,trim,seed);
    stones(P,B,ground,x,depth,r);
  }
  if(seed%4!==1){
    const a=2+4*((seed>>>9)%bays);
    trBalcony(P,F,a-1.38,a+1.38,y0+3.54,1.14,{
      slab:trim,rail:paint,kind:(seed>>>8)%3,brackets:false,flowers:seed,garden:V
    });
  }else wallVine(V,F,4,y0-.18,r);
  border(P,V,B,depth,ground,r,trim,x);
}

export {homeArt,serviceArt,townWalls,homeGarden,yardPlan,rearPoint,yardPaths,onStones};

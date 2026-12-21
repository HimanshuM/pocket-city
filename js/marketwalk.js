/* Market Street flower troughs, placed on the kerb side of the walking line. */
import {nearFittings} from './distance.js';
import {gardenSpray} from './islandgarden.js';
import {rng,shade} from './util.js';
import {RD_EDGES,RD_HW} from './v2roads.js';
import {edgeAt,keyOf,pavementArt,twFrame,twPave,TW_ZEB} from './v2town.js';

const troughs=new Map();
if(pavementArt)for(const E of RD_EDGES){
  if(E.name!=='Market Street')continue;
  for(let s=15;s<E.t1-11;s+=15){
    if(s<E.t0+11||TW_ZEB.some(z=>z.E===E&&Math.abs(z.s-s)<5))continue;
    // Opposite the lamps at 30 m intervals. Stagger the ones in between.
    const sign=s%30===0?(s%60? -1:1):(s%60===15?1:-1);
    const {x,z,nx,nz}=edgeAt(E,s);
    const at=(a,d)=>[x+a*nz+sign*d*nx,z-a*nx+sign*d*nz];
    const [cx,cz]=at(0,RD_HW+.4);
    const y=twPave(cx,cz);
    if(y===null||[-1,1].some(t=>{
      const h=twPave(...at(t,RD_HW+.4));
      return h===null||Math.abs(y-h)>.085;
    }))continue;
    const key=keyOf(cx,cz);
    if(!troughs.has(key))troughs.set(key,[]);
    troughs.get(key).push({x:cx,y,z:cz,h:Math.atan2(nx,nz),seed:s+Math.round(cx)});
  }
}

function marketTroughs(P,V,key,X,Z){
  const row=troughs.get(key);
  if(!row)return;
  for(const {x,y,z,h,seed} of row){
    const r=rng(seed),a=P.i.length,b=V.i.length;
    twFrame([P,V],x-X,z-Z,h,()=>{
      const frame=0x2f5251,metal=0x193739,brass=0xc09352;
      const timber=seed%3===0?0xa9673d:0x357773;
      P.box(0,y-.085,0,1.58,.22,.43,metal);
      P.box(0,y+.08,0,1.78,.46,.56,frame);
      for(let i=0;i<12;i++){
        const u=(i-5.5)*.143;
        const colour=shade(timber,.81+r()*.26);
        for(const t of [-1,1]){
          const d=.305*t;
          P.quad([[u-t*.066,y+.13,d],[u+t*.066,y+.13,d],[u+t*.066,y+.51,d],[u-t*.066,y+.51,d]],[0,0,t],colour);
        }
      }
      for(const t of [-1,1]){
        P.box(t*.86,y+.1,0,.084,.43,.624,metal);
        for(let j=-1;j<=1;j++)P.box(t*.907,y+.132,j*.181,.022,.37,.168,timber);
        P.box(t*.929,y+.266,0,.018,.135,.205,brass);
        P.box(t*.94,y+.286,0,.012,.092,.166,frame);
      }
      P.box(0,y+.084,0,1.83,.058,.634,metal);
      P.box(0,y+.499,0,1.83,.028,.636,brass);
      P.box(0,y+.527,0,1.86,.06,.65,metal);
      P.box(0,y+.583,0,1.74,.012,.54,0x433124);
      const tint=seed%2?0xffe7dc:0xffb77b;
      for(let i=0;i<9;i++){
        const u=(i-4)*.19;
        gardenSpray(V,3,u,y+.56,0,.65,.36+r()*.23,r()*3,.15,0xc0d5a6);
        gardenSpray(V,i%4?0:1,u,y+.55,.08-r()*.16,.52+r()*.28,.36+r()*.39,r()*2-.9,.13,tint);
        if(i%3===1)for(const t of [-1,1])
          gardenSpray(V,1,u,y+.67,t*.26,.48,-.24-r()*.19,r()*.65-.32,t*.13,0xe9f4ad);
      }
    });
    nearFittings(P,a,true);nearFittings(V,b,true);
  }
}

export {marketTroughs,troughs};

/* Fractured rock on Lone Peak. Build into the existing terrain batch so each
   exposed face continues the mountain's world-space grain and weathering. */
import {hash2,rng,shade} from './util.js';
import {terVN} from './terrain.js';
import {MOUNT} from './v2mount.js';
import {TRAIL,trailNear} from './index.js';

function stoneFace(T,a,b,c,tint,cover=3){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
  const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
  // Soften the light at chipped edges while retaining the broken outline.
  const ny=y+.32*Math.hypot(x,z);
  const l=Math.hypot(x,ny,z)||1,start=T.p.length/3;
  for(const v of [a,b,c]){
    T.p.push(v[0],v[1],v[2]);
    T.n.push(x/l,ny/l,z/l);
    T.c.push((tint>>16)*v[3]/255,((tint>>8)&255)*v[3]/255,(tint&255)*v[3]/255);
    T.uv.push(1.02,cover);
  }
  T.i.push(start,start+1,start+2);
}

// Cut a rough polygon through the local slope. Each lower corner extends
// into the hillside so a ledge cannot hang in the air at its downhill end.
function slab(T,X,Z,gy,r,x,z,width,depth,height,yaw,tint,base){
  const stack=base!==undefined,y=stack?base:gy(x,z);
  const c=Math.cos(yaw),s=Math.sin(yaw),lean=(r()-.5)*.24;
  const n=width>.45?7:5,foot=[],rim=[],cap=[];
  const peak=[x-X,y+height,z-Z,1.06];
  for(let i=0;i<n;i++){
    const angle=-(i+r()*.38)*Math.PI*2/n;
    const u=width*Math.cos(angle)*(.74+.26*r()),v=depth*Math.sin(angle)*(.76+.24*r());
    const dx=c*u-s*v,dz=s*u+c*v,px=x+dx,pz=z+dz;
    const ground=stack?y:gy(px,pz);
    const cut=.47+.31*r(),slope=stack?0:(ground-y)*.76;
    const top=y+height*(.83+.15*r()+lean*u/width);
    const root=stack?.69:1.19;
    foot.push([x-X+root*dx,stack?y-.025:Math.min(ground-.11,y-.045),z-Z+root*dz,.58]);
    rim.push([px-X,top+slope-height*(.28+.24*r()),pz-Z,.88]);
    cap.push([x-X+dx*cut,top+slope*cut,z-Z,1]);
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    if(width<.43&&!stack){
      stoneFace(T,foot[i],foot[j],cap[j],tint);
      stoneFace(T,foot[i],cap[j],cap[i],tint);
      stoneFace(T,cap[i],cap[j],peak,tint);
      continue;
    }
    stoneFace(T,foot[i],foot[j],rim[j],tint);
    stoneFace(T,foot[i],rim[j],rim[i],tint);
    stoneFace(T,rim[i],rim[j],cap[j],tint);
    stoneFace(T,rim[i],cap[j],cap[i],tint);
    stoneFace(T,cap[i],cap[j],peak,tint);
  }
}

// Broken beds recur in groups, with small fragments spilling onto the verge.
// Leave the walking line, seats and signposts clear.
function ridgeBeds(T,X,Z,gy,segments){
  for(const i of segments){
    if(TRAIL.y[i]<95||TRAIL.len-TRAIL.s[i]<5)continue;
    const r=rng(hash2(i,7441)),[x,z]=TRAIL.pts[i],[nx,nz]=TRAIL.nrm[i];
    const bare=TRAIL.y[i]>143;
    if(r()>(bare?.88:.39))continue;
    const side=r()<.5?1:-1,bed=terVN(x*.1,z*.1);
    const yaw=Math.atan2(-nx,nz)+.65*(bed-.5);
    const spread=1.1+1.4*bed,dist=1.88+spread*r();
    const ledge=bare&&r()<.6;
    for(let j=0;j<(bare?9:4);j++){
      const big=j<3;
      const size=big?spread*(.39+.48*r())/(1+.36*j):.09+.31*r();
      const d=big?dist+r()*1.45:1.21+r()*1.2;
      const along=(r()-.5)*(big?3.7:2.6);
      const u=x+nx*side*d+nz*along,v=z+nz*side*d-nx*along;
      const clearance=trailNear(u,v).d;
      if(clearance<1.05+size*1.06||TRAIL.benches.some(b=>Math.hypot(b.x-u,b.z-v)<size+1.25))continue;
      const tint=shade(bed<.5?0xb3a48f:0xa39b90,.87+.32*r());
      const h=size*(.13+.16*r()+(ledge&&big?.23:0));
      slab(T,X,Z,gy,r,u,v,size,size*(.43+.38*r()),h,yaw+r()*.51,tint);
    }
  }
}

function peakStones(T,X,Z,gy,cx,cz,cy){
  const r=rng(904),M=MOUNT;
  let y=cy-.045;
  for(const [size,h,col] of [[.75,.33,0x827668],[.63,.31,0xada08c],[.52,.25,0x776c60],
    [.39,.18,0xa79a89],[.28,.2,0x826f5d],[.19,.14,0xb4a794],[.108,.105,0x948374]]){
    slab(T,X,Z,gy,r,cx+.16*(r()-.5),cz-.13*(r()-.5),size,size*.8,h,r()*3,col,y);
    y+=h*.93;
  }
  for(let i=0;i<100;i++){
    const near=i<18,angle=r()*Math.PI*2,d=near?.65+r()*.52:3.9+r()*5;
    const x=(near?cx:M.px)+Math.cos(angle)*d,z=(near?cz:M.pz)+Math.sin(angle)*d;
    const size=near?.06+r()*.19:.1+.94*r()**2;
    if(trailNear(x,z).d<1.18+size||Math.hypot(x-M.px-M.fx*3.2,z-M.pz-M.fz*3.2)<1.25+size)continue;
    if(Math.hypot(x-M.px+M.fx*3.4-M.fz*1.5,z-M.pz+M.fz*3.4+M.fx*1.5)<1.72+size)continue;
    slab(T,X,Z,gy,r,x,z,size,size*.66,size*(.16+.28*r()),r()*2,shade(0x92887c,.76+.43*r()));
  }
}

// A few rows of riprap support the cut at each abutment. Use the same
// cross-section as the bank, so rock bases descend with the cut.
function bankStones(T,X,Z,gy,B,deck,bank){
  const r=rng(9430),yaw=Math.atan2(B.uz,B.ux);
  for(const start of [true,false])for(const side of [-1,1])for(let i=0;i<14;i++){
    const u=start?i*.23-.45:B.L-i*.23+.45;
    const size=.19+.38*r(),e=side*(1.03+.5*size+r()*.53);
    const x=B.ax+B.ux*u-B.uz*e,z=B.az+B.uz*u+B.ux*e;
    if(gy(x,z)<deck(u)-.46)continue;
    slab(T,X,Z,bank,r,x,z,size,size*.55,size*(.49+.28*r()),yaw+.34*r(),shade(0x978b75,.85+.28*r()));
  }
}

export {slab,stoneFace,ridgeBeds,peakStones,bankStones};

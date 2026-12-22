/* A seat changes ownership instantly. Animate only the visible skeleton.
   Track the actor, not the pooled model a nearby guest happens to wear. */
import {clamp,lerp,smooth,wrapA} from './util.js';
import {streetTime} from './streetmotion.js';
import {chairPose} from './seated.js';

const history=new WeakMap();

function seatMotion(model,m,height=0,base=.74,lounge=0,ship){
  const actor=m.visual===model?m.g:model.root;
  const seated=height>0;
  // Track both ends of the movement in deck coordinates on a moving ship.
  const yaw=ship?.h||0,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const px=actor.position.x-(ship?.x||0),pz=actor.position.z-(ship?.z||0);
  const x=px*cs-pz*sn,z=px*sn+pz*cs,h=m.g.rotation.y-yaw;
  let a=history.get(m);
  if(!a||a.ship!==ship||streetTime-a.last>.2||Math.hypot(x-a.x,z-a.z)>1.8){
    a={ship,t:+seated,last:streetTime};
    history.set(m,a);
  }
  let dt=streetTime-a.last;
  a.last=streetTime;
  if(seated){
    if(!a.seated){
      a.sx=x;a.sz=z;a.heading=h;a.floor=actor.position.y+base-height;
      a.height=height;a.base=base;a.lounge=lounge;
      a.turn=wrapA((a.h??h)-h);
      a.startX=a.x??x;a.startZ=a.z??z;
    }
  }else if(a.seated){
    a.exit=a.t;
    a.released=streetTime;
    // Movement can cancel a sit one tick before the actor leaves the
    // seat. Hold the pose until the standing transform is available.
    if(x===a.sx&&z===a.sz&&actor.position.y<a.floor-.05)dt=0;
    // On deck the player returns to the approach point. On land they
    // stand in front. Guests walk from the seat itself.
    const player=m.visual===model;
    a.exitX=player?(ship?a.startX:a.sx-.75*Math.sin(a.heading)):a.sx;
    a.exitZ=player?(ship?a.startZ:a.sz-.75*Math.cos(a.heading)):a.sz;
    a.moving=false;
    if(a.exit===1)a.turn=0;
  }
  a.x=x;a.z=z;a.h=h;a.seated=seated;
  if(!seated&&!a.t)return;
  // Carry the animation with a departing walker. Only the initial step
  // away from the cushion belongs to the sit animation.
  const age=seated?0:streetTime-a.released;
  if(!seated&&m.striding&&Math.hypot(x-a.exitX,z-a.exitZ)>.015)a.moving=true;
  const moving=!seated&&a.moving;
  const follow=moving?smooth(0,.18,age):0;
  if(seated)a.t=Math.min(1,a.t+dt/(1.08+.13*Math.abs(a.turn)+(lounge ? .51 : 0)));
  else a.t=Math.max(0,a.t-dt*(moving?2.2:1)/(a.lounge?1.38:.86));
  if(!seated&&!a.t)return;
  if(seated&&a.t===1){
    chairPose(model,height,base,lounge);
    return;
  }
  // Set each shoe down before bending the knees. A short reversal follows
  // the same arc back out, then blends into the current walking direction.
  const t=a.t,arrive=smooth(0,.35,t);
  const release=seated?0:smooth(0,Math.min(.25,.65*a.exit),age);
  const sx=moving?a.sx+(x-a.exitX)*follow:a.sx;
  const sz=moving?a.sz+(z-a.exitZ)*follow:a.sz;
  const fromX=lerp(a.startX,x,release),fromZ=lerp(a.startZ,z,release);
  const turn=lerp(a.turn,wrapA(h-a.heading),release);
  const heading=a.heading+turn*(1-arrive);
  const c=Math.cos(h),s=Math.sin(h),delta=heading-h;
  const dx=lerp(fromX,sx,arrive)-x,dz=lerp(fromZ,sz,arrive)-z;
  const b=model.bones,scale=actor.scale;
  a.step=arrive;
  a.walk=seated?0:1-smooth(0,moving ? .56 : .29,t);
  const across=fromX-sx,along=fromZ-sz;
  const cos=Math.cos(a.heading),sin=Math.sin(a.heading);
  a.front=a.lounge?(.72-a.lounge)/scale.z:a.height>.48 ? .085 : .052;
  a.across=clamp((across*cos-along*sin)/scale.x,-.36,.36);
  a.along=clamp((across*sin+along*cos)/scale.z+a.front+.425,-.36,.36);
  a.stride=Math.min(1,3*Math.hypot(a.across,a.along)+Math.abs(turn));
  chairPose(model,a.height,a.base,a.lounge,a);
  const offset=b.hips.position,back=offset.z*scale.z;
  offset.x=((dx*c-dz*s)+Math.sin(a.heading-h)*back)/scale.x;
  offset.z=((dx*s+dz*c)+Math.cos(a.heading-h)*back)/scale.z;
  const floorShift=a.floor-actor.position.y-a.base+a.height;
  offset.y+=(floorShift+(m.bob||0)*a.walk)/scale.y;
  b.hips.rotation.y=delta;
  model.seatFloor+=floorShift;
}

function forgetSeat(m){history.delete(m);}
export {seatMotion,forgetSeat};

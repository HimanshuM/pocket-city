/* Pose the detailed skeleton in car coordinates. The original boarding
   phases still own the actor, door angle, camera and timing. */
import * as THREE from 'three';
import {clamp,lerp,smooth,wrapA} from './util.js';
import {BOARD_T,doorAt} from './carboard.js';
import {doorHandle} from './cardoors.js';
import {boardFoot} from './seated.js';
import {reach,wheelContact} from './grips.js';

const up=new THREE.Vector3(0,1,0),hip=new THREE.Vector3(),target=new THREE.Vector3();
const inverse=new THREE.Quaternion(),facing=new THREE.Quaternion(),palm=new THREE.Quaternion();
const euler=new THREE.Euler();
const arc=x=>Math.sin(Math.PI*x);
const point=new THREE.Vector3(),doorPalm=new THREE.Quaternion();
const wheelPalm=new THREE.Quaternion();

// Only the visible body shrinks under the sports roof. Keep the door,
// camera and the actor's own boarding transform on the original timeline.
function cabinFit(c,a){
  const fit=c?.T.bucket?.fit??1;
  if(!a||fit===1)return fit;
  const u=a.t/BOARD_T.sit;
  return lerp(1,fit,a.ph==='sit'?smooth(.08,.73,a.out?1-u:u):a.ph==='dclose'||a.ph==='slide'?1:0);
}
function boardingPose(model,a){
  const {c,ph,side,D,g,S,pass}=a,d=c.T._drv;
  if(!d?.seat||!['dopen','sit','dclose','slide'].includes(ph))return;
  const b=model.bones,seat=d.seat,opening=ph==='dopen',slide=ph==='slide';
  const f=clamp(a.t/BOARD_T[ph],0,1),u=a.out?1-f:f;
  const t=opening?0:ph==='sit'?u:1;
  const pull=opening?smooth(0,.38,u):1;
  const close=ph==='dclose'?smooth(.04,.35,u)*(1-smooth(.68,.98,u)):0;
  const stretch=ph==='dclose'?smooth(0,.43,u)*(1-smooth(.49,1,u)):0;
  // Scale a nearby driver to the same cabin as the player, preserving
  // their individual height until the descent starts.
  const height=a.npc?model.root.scale.y/g.scale.y:1;
  const scale=g.scale.y*lerp(height,1,smooth(0,.8,t))*cabinFit(c,a);
  if(a.npc)model.root.scale.setScalar(scale);
  const start=D?S.door-.27:S.door;
  const z=seat.hz+(pass ? .9 : 0);
  // The wheel is close to the door post in a pickup, further back in
  // a wagon. Lean towards the pull as it travels around the hinge.
  const angle=doorAt(a,u,f);
  const grab=close?doorHandle(D,angle,true):null;
  const forward=grab?clamp(z-grab[1]-.42,0,.62)*stretch:0;
  const low=grab?clamp(seat.top+.09*scale-D.grab[2],0,.33)*close:0;
  const lateral=grab?clamp(Math.abs(grab[0])-1.4,0,.33)*stretch:0;
  const x=slide?g.position.x:side*Math.abs(S.x);
  const across=smooth(.16,.87,t),sit=smooth(.17,.73,t);
  const duck=smooth(.06,.48,t)*(1-smooth(.59,.96,t));
  const bend=opening?arc(u):0;
  const high=Math.max(0,seat.top-.62);
  // Pivot at the opening. Cross the sill in front of the door post,
  // then move back into the seat. Tall vehicles need a step up first.
  const through=D?clamp(z,D.zA+.19,D.zB-.21):z;
  const outside=a.dx+side*.09*bend;
  const standZ=lerp(S.door,start,opening?smooth(.25,1,u):1);
  const pivot=side*(-.51-.22*arc(t));
  const face=side*(a.out ? .15 : .61);
  const turn=a.h0+wrapA(face-a.h0)*smooth(0,a.out ? .54 : .32,u);
  const yaw=opening?turn+wrapA(pivot-turn)*smooth(.3,.85,u):
    lerp(D?pivot:a.h0,0,smooth(D ? .26 : 0,.95,t));
  const bounce=slide ? .06*arc(u) : 0;
  hip.set(lerp(outside,x,across)+side*(.19*stretch+.39*lateral+.2*forward),
    lerp(.84*height-.085*bend,seat.top+.09*scale,sit)-.056*duck+.25*high*arc(t)+bounce,
    lerp(lerp(standZ,through,smooth(0,.52,t)),z,smooth(.59,.96,t))-.59*forward-.23*low);
  facing.setFromAxisAngle(up,yaw);
  inverse.copy(facing).invert();
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  b.chest.rotation.set(-.33*bend-.68*duck+.04*sit-.54*stretch-.76*forward-.5*low,
    side*(.23*duck-.29*forward),-side*(.67*stretch+.38*lateral+.97*low-.15*duck));
  b.neck.rotation.set(.19*bend+.31*duck-.04*sit+.25*stretch,side*.36*(duck-close),0);

  for(const pad of seat.pads){
    const {s}=pad,outer=s===side;
    const which=s<0?'L':'R';
    const step=outer?smooth(.45,.97,t):smooth(.035,.64,t);
    // The leading foot goes through first. Keep the other heel on the
    // street until the body is supported, then bring it over the sill.
    const lift=arc(step);
    const pitch=pad.angle*smooth(.63,1,step)*(pass?0:1);
    const toe=1-step;
    const fromX=outside+s*.1*cos,fromZ=standZ-s*.1*sin;
    const footX=lerp(fromX,x+s*.13*scale,step);
    const footZ=lerp(fromZ,pad.z+z-seat.hz,step)-.16*lift;
    const sill=D?.yBot??seat.floor;
    const footY=seat.floor*step+lift*Math.max(.19,sill+.09-seat.floor*.45)+bounce;
    const dx=footX-hip.x,dz=footZ-hip.z;
    b['leg'+which].position.y=.84;
    boardFoot(b,s,(cos*dx-sin*dz)/scale,
      (footY-hip.y)/scale+.079*Math.cos(pitch)+.065*Math.sin(pitch),
      (sin*dx+cos*dz)/scale+.079*Math.sin(pitch)-.065*Math.cos(pitch)*step,
      .105+.35*lift,pitch,.06*toe);

    // Start at the side, draw the arms in while ducking, then reach
    // separately for the wheel and the inside of the open door.
    const grip=pass||!model.wheel?.visible?0:slide?smooth(.26,.98,u):side<0?smooth(outer ? .58 : .29,1,t):0;
    const inside=outer?close:0;
    const handle=opening&&!outer?pull*(1-smooth(.57,.99,u)):0;
    target.set(s*.26,.79+.074*duck,-.067-.5*duck);
    const lap=(pass||side>0||a.npc)?1-grip:0;
    target.lerp(point.set(s*.18,1.02,-.31),sit*lap);
    if(grip){
      wheelContact(model.wheel,s,point,wheelPalm);
      point.multiplyScalar(scale).applyQuaternion(g.quaternion).add(g.position);
      wheelPalm.premultiply(g.quaternion).premultiply(inverse);
      target.lerp(point.sub(hip).applyQuaternion(inverse).divideScalar(scale).addScaledVector(up,.84),grip);
    }
    if(handle||inside){
      const [hx,hz]=inside?grab:doorHandle(D,angle);
      point.set(hx,inside?D.grab[2]:D.yb-.1,hz);
      target.lerp(point.sub(hip).applyQuaternion(inverse).divideScalar(scale).addScaledVector(up,.84),handle||inside);
    }
    palm.setFromEuler(euler.set(.13+.47*duck+.84*handle+.71*inside,0,s*.08));
    if(grip)palm.slerp(wheelPalm,grip);
    if(inside)palm.slerp(doorPalm.setFromEuler(euler.set(.42+.78*forward,0,s*(1.29-.98*forward-1.7*low),'XYZ')),inside);
    reach(b,s,target,palm,.05,.2+.77*grip+.46*(handle+inside),.096+.018*grip,false,grip*(1-inside));
    const free=1-Math.max(sit,grip,handle,inside);
    if(free){
      const arm=b['arm'+which],fore=b['elbow'+which];
      palm.setFromEuler(euler.set(.05+.44*bend+.87*duck,0,s*(.06+.13*duck)));
      arm.quaternion.slerp(palm,free);
      fore.quaternion.slerp(palm.setFromEuler(euler.set(.13+.75*duck,0,0)),free);
    }
  }

  // The boarding actor is already rotating and leaning. Remove that
  // transform only on the skeleton, keeping the original actor intact.
  inverse.copy(g.quaternion).invert();
  b.hips.quaternion.multiplyQuaternions(inverse,facing);
  b.hips.position.copy(hip).sub(g.position).applyQuaternion(inverse).divideScalar(scale)
    .sub(point.set(0,.84,0).applyQuaternion(b.hips.quaternion));
}
export {boardingPose,cabinFit};

/* Ordinary adult walkers. The rendered pose never feeds back into navigation,
   phase, collisions, gestures or the player's controls. */
import * as THREE from 'three';
import {clamp,hash2,rng} from './util.js';

let seconds=0;
function stepStreetClock(dt){seconds+=dt;}
const ease=x=>x*x*(3-2*x);
const mix=(a,b,w)=>a+(b-a)*w;
function streetStyle(key){
  const r=rng(hash2(key,1739)),side=r()<.5?-1:1;
  return {
    phase:r()*2,step:.55+.15*r(),swing:.24+.19*r(),lift:.068+.05*r(),
    side,stance:.037+.065*r(),elbow:.14+.37*r(),turn:side*(.08+.27*r()),
    delay:r()*12,tempo:.83+.32*r(),blink:2.8+r()*2.5,
    jaw:2*r()-1,nose:2*r()-1,smile:r()*.96-.22,brow:2*r()-1,rest:Math.floor(r()*5)
  };
}

function newPose(){
  const limb=()=>({rotation:{},low:{rotation:{}}});
  return {legL:limb(),legR:limb(),armL:limb(),armR:limb()};
}

// Solve the thigh and shin for a target ankle in the sagittal plane.
// Lengths are the GLB's hip-to-knee and knee-to-ankle distances in metres.
function bendLeg(thigh,knee,forward,drop){
  const a=.42,b=.341;
  const bend=Math.acos(clamp((forward*forward+drop*drop-a*a-b*b)/(2*a*b),-1,1));
  thigh.rotation.x=Math.atan2(forward,drop)+Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend));
  knee.rotation.x=-bend;
}
function placeLeg(leg,forward,drop,shift){
  bendLeg(leg,leg.low,forward,drop);
  leg.rotation.z=-shift/drop;
}

function streetPose(m){
  const style=m.appearance.motion;
  const t=seconds*style.tempo+style.delay;
  const walking=m.striding&&m.pace>.08;
  const pose=m.appearance.pose??=newPose();
  if(pose.walking!==walking){
    // Ease in and out of a stride when the scene clock is ticking.
    pose.from=pose.last!==undefined&&seconds>pose.last&&seconds-pose.last<.25?pose.weight:+walking;
    pose.changed=seconds;
    pose.walking=walking;
  }
  pose.last=seconds;
  const w=pose.weight=mix(pose.from,+walking,ease(Math.min(1,(seconds-pose.changed)/.22)));
  const size=m.appearance.scale;
  const half=.5*style.step*size.y;
  const phase=(style.phase+(m.metres||0)/(2*half*size.z))%2;
  const swing=Math.cos(Math.PI*phase),sway=Math.sin(Math.PI*phase);
  const breath=Math.sin(1.63*t),balance=Math.sin(.84*t),rest=1-w;
  const glance=ease(clamp((Math.cos(1.08*t)-.32)*2.2,0,1))*Math.cos(.54*t);
  // Keep ankle levelling active even when both feet are at rest.
  pose.striding=true;
  pose.bob=mix(-.012,-.009-half*half/.761*.56*swing*swing,w);
  pose.shift=mix(.032*style.side+.013*balance,-.026*sway,w);
  pose.roll=-pose.shift*.93+rest*.012*balance;
  pose.lean=mix(.014+.014*breath,.045+.009*Math.cos(2*Math.PI*phase),w);
  pose.tw=mix(style.turn*.41+.048*glance,.115*swing,w);
  pose.yaw=rest*style.turn*.45+glance*(.43-.26*w)-pose.tw*.74;
  pose.pitch=.032*breath-.075*rest*Math.max(0,-balance);
  pose.tilt=-pose.roll*.6+rest*style.side*.037;
  pose.breath=.012*rest*breath;
  for(const sign of [-1,1]){
    const left=sign<0,leg=left?pose.legL:pose.legR,arm=left?pose.armL:pose.armR;
    const u=left?phase:(phase+1)%2;
    // During contact the foot travels backward by exactly the distance walked.
    // During recovery lift the heel and bring the ankle forward under the hip.
    const forward=u<1?1-2*u:-1+2*ease(u-1);
    const rise=u<1?0:style.lift*Math.sin(Math.PI*(u-1))**2;
    const relaxed=style.side===sign;
    placeLeg(leg,mix(relaxed?-style.stance:style.stance,half*forward,w),
      .761+pose.bob-w*rise,pose.shift);
    const arc=sign*Math.cos(Math.PI*phase-.19);
    const hip=style.rest===0&&relaxed,front=style.rest===1;
    // Offset the forearms in height and depth. The upper hand lies across
    // the opposite wrist, with the free thumb clear of the lower palm.
    const top=front&&relaxed;
    const reach=hip?-.216:front?(top?.237:.165):relaxed?-.16:.04;
    const spread=hip?.44:front?-.04:relaxed?.025:.005;
    arm.rotation.x=mix(reach+.024*breath,arc*style.swing-.08,w);
    arm.rotation.z=sign*mix(spread,.024,w)-.55*pose.roll;
    arm.low.rotation.x=mix((hip?1.04:front?(top?.44:.375):relaxed?style.elbow:.18)+.035*balance,.28+.26*Math.max(0,arc),w);
    arm.low.rotation.z=-sign*rest*(hip?.96:front?(top?.75:.60):0);
    arm.wrist=sign*rest*(hip?.63:front?(top?.56:.46):0);
    arm.turn=rest*(top?.71:front?-.05:hip?.16:0);
    arm.curl=rest*(top?.27:front?.025:hip?-.095:relaxed?.08:0);
  }
  return pose;
}
export {seconds as streetTime,stepStreetClock,streetStyle,streetPose,bendLeg};

// All six rigs share eye height and face forward along -Z. Shape the actual
// meshes in the bind pose once. Clones share these deltas, with independent
// weights for facial structure, expression and blinks.
function prepareFace(mesh){
  const g=mesh.geometry,part=mesh.material.name;
  const count=part==='face'?4:part==='eyes'||part==='brows'?1:0;
  if(!count)return;
  const p=g.attributes.position;
  const targets=Array.from({length:count},()=>new THREE.BufferAttribute(new Float32Array(3*p.count),3));
  const falloff=(d,inner,outer)=>1-ease(clamp((Math.abs(d)-inner)/(outer-inner),0,1));
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.abs(x);
    if(part==='eyes'){
      targets[0].setXYZ(i,0,(1.702-y)*.98,.006);
    }else if(part==='brows'){
      targets[0].setY(i,.002+.004*falloff(a-.044,.001,.025));
    }else{
      const front=clamp((-z-.035)/.045,0,1);
      const lower=front*falloff(y-1.621,.018,.083);
      const nose=front*falloff(a,0,.026)*falloff(y-1.665,.006,.037);
      const cheek=front*falloff(a-.026,.003,.029)*falloff(y-1.628,.008,.044);
      const lids=front*falloff(a-.03,.013,.022)*falloff(y-1.704,.008,.022);
      targets[0].setXYZ(i,x*.205*lower,-.009*lower,.004*lower);
      targets[1].setXYZ(i,x*.42*nose,.004*nose,-.008*nose);
      targets[2].setXYZ(i,x*.158*cheek,.009*cheek,.002*cheek);
      targets[3].setXYZ(i,0,(1.702-y)*lids,-.002*lids);
    }
  }
  g.morphTargetsRelative=true;
  g.morphAttributes.position=targets;
  mesh.updateMorphTargets();
  mesh.material.morphTargets=true;
}
function poseFace(head,style){
  // A quick close and a slower release. Sample the game clock so a second
  // camera or a shadow pass cannot advance the animation.
  const t=style?seconds*style.tempo+style.delay:0;
  const phase=style?t%style.blink:0;
  const blink=style?ease(clamp(Math.min(phase/.06,(.19-phase)/.11),0,1)):0;
  for(const mesh of head){
    const weights=mesh.morphTargetInfluences;
    if(!weights)continue;
    if(!style){weights.fill(0);continue;}
    switch(mesh.material.name){
      case 'face':
        weights[0]=style.jaw;
        weights[1]=style.nose;
        weights[2]=style.smile+.11*Math.sin(t*1.37);
        weights[3]=mix(.11+.04*style.brow,1,blink);
        break;
      case 'eyes':weights[0]=blink;break;
      case 'brows':weights[0]=style.brow+.16*Math.sin(t*1.53);break;
    }
  }
}
export {prepareFace,poseFace};

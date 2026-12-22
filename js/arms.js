/* Fit the seven local street rigs in their shared bind pose, facing -Z.
   Each template is fitted once. All instances share the geometry and weights. */
import * as THREE from 'three';
import {clamp} from './util.js';

const ramp=(a,b,x)=>{
  const u=clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};
const digits=['index','middle','ring','little'];

function fitArms(root){
  const pieces=[];
  root.traverse(o=>{if(o.isSkinnedMesh)pieces.push(o);});
  const bones=pieces[0].skeleton.bones.slice();
  const skin=pieces.find(o=>o.material.name==='skin').geometry.attributes;
  const outfit=pieces.find(o=>o.material.name==='outfit').geometry.attributes;
  const byName=Object.fromEntries(bones.map(b=>[b.name,b]));
  const v=new THREE.Vector3();
  // All rest transforms in these GLBs are translations in metres.
  function place(bone,parent,x,y,z){
    parent.add(bone);
    bone.position.set(x,y,z).sub(parent.getWorldPosition(v));
  }
  function joint(name,parent,x,y,z){
    const b=new THREE.Bone();
    b.name=name;
    place(b,parent,x,y,z);
    return bones.push(b)-1;
  }
  for(const side of ['L','R']){
    const sign=side==='L'?-1:1;
    const clavicle=joint('clavicle'+side,byName.chest,sign*.05,1.485,0);
    const arm=byName['arm'+side];
    place(arm,bones[clavicle],sign*.205,1.47,0);
    fitShoulder(outfit,sign,clavicle,bones.indexOf(byName.chest));
    fitShoulder(skin,sign,clavicle,bones.indexOf(byName.chest),true);

    const wrist=byName['wrist'+side];
    const {position:p,skinIndex:ids,skinWeight:w}=skin;
    const wristId=bones.indexOf(wrist);
    const hand=new Set(['wrist','knuckles','fingers','thumb'].map(key=>bones.indexOf(byName[key+side])));
    // Use each hand's span to locate the four fingers. The local models have
    // different proportions, but the thumb always ends above the finger tips.
    let low=Infinity,high=-Infinity;
    for(let i=0;i<p.count;i++){
      if(!hand.has(ids.getX(i))||p.getY(i)>.76)continue;
      low=Math.min(low,p.getZ(i));high=Math.max(high,p.getZ(i));
    }
    const span=high-low;
    if(!Number.isFinite(span)||span<=0)throw Error('Missing hand span for '+side);
    const fingerIds=digits.map((name,k)=>{
      const z=low+span*[.19,.448,.675,.858][k];
      const y=[.786,.787,.784,.779][k];
      const middle=y-[.043,.047,.044,.031][k];
      // Reuse the two grouped joints for the middle finger.
      function segment(label,parent,x,h,old){
        if(k!==1||!old)return joint(label+side,parent,x*sign,h,z);
        const b=byName[old+side];
        b.name=label+side;
        place(b,parent,x*sign,h,z);
        return bones.indexOf(b);
      }
      const base=segment(name,wrist,.237,y,'knuckles');
      const bend=segment(name+'Bend',bones[base],.225,middle,'fingers');
      const tipY=middle-[.026,.029,.027,.017][k];
      const tip=segment(name+'Tip',bones[bend],.218,tipY);
      return {base,bend,tip,y,middle,tipY};
    });
    const thumb=byName['thumb'+side];
    place(thumb,wrist,sign*.24,.853,low+.21*span);
    const thumbId=bones.indexOf(thumb);
    const tip=joint('thumbTip'+side,thumb,sign*.211,.816,low-.07*span);
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),z=p.getZ(i);
      if(!hand.has(ids.getX(i))||y>.854)continue;
      const u=(z-low)/span;
      if(y>.777&&u<.1){
        const a=Math.round(255*ramp(.854,.822,y)*ramp(.1,-.025,u));
        const b=Math.round(a*ramp(.827,.803,y));
        ids.setXYZW(i,wristId,thumbId,tip,0);
        w.setXYZW(i,255-a,a-b,b,0);
      }else if(y<.818){
        const f=fingerIds[u<.3?0:u<.555?1:u<.82?2:3];
        const a=Math.round(255*ramp(f.y+.023,f.y-.02,y));
        const b=Math.round(a*ramp(f.middle+.014,f.middle-.013,y));
        const c=Math.round(b*ramp(f.tipY+.011,f.tipY-.011,y));
        ids.setXYZW(i,wristId,f.base,f.bend,f.tip);
        w.setXYZW(i,255-a,a-b,b-c,c);
      }
    }
  }
  root.updateMatrixWorld(true);
  const rig=new THREE.Skeleton(bones);
  for(const mesh of pieces)mesh.bind(rig,mesh.bindMatrix);
}

// Share the shoulder seam between the upper arm, collarbone and chest.
// Leave clearance inside short sleeves and under the edge of the collar.
function fitShoulder(attrs,sign,clavicle,chest,skin=false){
  const {position:p,skinIndex:ids,skinWeight:weights}=attrs;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),x=sign*p.getX(i);
    if(x<.05||y<1.26||y>1.56)continue;
    const z=p.getZ(i);
    if(y<1.445&&x>.16){
      // Follow the centreline of the angled upper arm.
      const axis=.205+.16*(1.47-y);
      const under=ramp(1.264,1.338,y)*ramp(1.45,1.405,y);
      const scale=1+(skin?-.25:.09)*under;
      p.setXYZ(i,sign*(axis+(x-axis)*scale),y,z*scale);
    }else if(skin&&y>1.445){
      p.setY(i,y-.013*ramp(1.555,1.514,y)*ramp(.052,.092,x));
    }
    const strength=ramp(.055,.192,x)*ramp(1.28,1.45,y);
    for(let j=4*i;j<4*i+4;j++){
      if(ids.array[j]!==chest||!weights.array[j])continue;
      const amount=Math.round(weights.array[j]*strength);
      if(amount&&weights.getW(i)===0){
        ids.setW(i,clavicle);
        weights.setW(i,amount);
        weights.array[j]-=amount;
      }
      break;
    }
  }
}

const counter=new THREE.Quaternion();
const spread=[-.183,-.026,.083,.18];

// The fingers close progressively from the little finger to the index.
// The thumb comes around the outside of the curled fingers.
function poseArm(b,m,side,run,air){
  const sign=side==='L'?-1:1,arm=m['arm'+side];
  const swing=arm.rotation.x,lift=Math.max(0,swing);
  const reach=Math.min(1,lift*.52+Math.abs(arm.rotation.z||0)*.63);
  const collar=b['clavicle'+side];
  collar.rotation.set(0,sign*(.12*swing+.06*reach),sign*(.16*reach+.047*run));
  // Move the socket with the collarbone while preserving the direction
  // of a pointing arm, a wave, or the forearms resting across the body.
  b['arm'+side].quaternion.premultiply(counter.copy(collar.quaternion).invert());

  const grip=.19+.66*run+.22*air+.07*Math.abs(swing)+(arm.curl||0);
  b['wrist'+side].rotation.set(.04+.06*run,sign*(.09+(arm.turn||0)),(arm.wrist||0)-sign*(.014+.075*run));
  curlFingers(b,side,grip);
}
function curlFingers(b,side,grip){
  const sign=side==='L'?-1:1;
  for(let i=0;i<digits.length;i++){
    const name=digits[i],curl=Math.min(1,grip+.035*i);
    b[name+side].rotation.set(spread[i],0,-sign*(.69*curl-.045));
    b[name+'Bend'+side].rotation.z=-sign*(.045+.91*curl);
    b[name+'Tip'+side].rotation.z=-sign*(.035+.59*curl);
  }
  b['thumb'+side].rotation.set(-.24-.42*grip,sign*(.2+.22*grip),sign*.05);
  b['thumbTip'+side].rotation.x=-.15-.41*grip;
}
export {fitArms,poseArm,curlFingers};

/* ---------- kinds of people ---------- */
// The pavement crowd (js/people.js) isn't all the same any more. When a person is made (addPed), pedKind picks:
//  - a jogger (PK_MIX.jog): sportswear, running pace (m.jog makes animPerson run even at jogging speed); never waits
//    for a bus;
//  - an older person (PK_MIX.old): grey or white hair, muted clothes, a slow walk and a walking stick in the right
//    hand (STICKS: one instanced mesh for every stick, from the hand drawCrowd records in m.handR);
//  - a parent with a child (PK_MIX.kid): the child (p.kid, a smaller person: m.g.scale) walks at their side, kept
//    beside them every frame (kindStep), so wherever the parent goes (a crossing, a bus, a crash scene) the child
//    goes too; children are home at night (not drawn);
//  - anyone else walks as before.
// Children are drawn in the same instanced crowd (CROWD holds MAXP + PK_KIDS), but they're not in `peds`: nothing
// else moves them. A parent is never borrowed for another part (a crash's driver, a ship's passenger: pedBusy).
const PK_MIX={jog:0.09,old:0.12,kid:0.12},PK_KIDS=MAXKIDS;
const SPORT_TOPS=[0x9be03a,0xff7a1e,0xff4fa0,0x2fc8e0,0xf5e04a,0xffffff,0xe8483c],SPORT_PANTS=[0x1d2026,0x2b2f36,0x2d3a55,0x3a3a3a];
const OLD_TOPS=[0x6b5a45,0x5a6b7a,0x8a6a8a,0x4a5a3a,0xb0a890,0x7a3a3a,0x3f4f6b],OLD_HAIR=[0xb8b8b8,0xd8d8d8,0x9a9a9a,0xeeeeee];
const KID_TOPS=[0xff4f4f,0x3fa9f5,0xffd23a,0x7cdc5a,0xff8ad0,0xa070ff,0xff9a2e];
function pedKind(p){const q=R0(),m=p.man,C=m.col;let a=0;
  if(q<(a+=PK_MIX.jog)){p.kind='jog';m.jog=true;C[0].setHex(pick(SPORT_TOPS,R0));C[1].setHex(pick(SPORT_PANTS,R0));}
  else if(q<(a+=PK_MIX.old)){p.kind='old';m.stick=true;C[0].setHex(pick(OLD_TOPS,R0));C[3].setHex(pick(OLD_HAIR,R0));}
  else if(q<(a+=PK_MIX.kid)&&peds.filter(o=>o.kid).length<PK_KIDS){p.kind='parent';
    const k=makePed(pick(KID_TOPS,R0),pick(PANTS,R0),C[2].getHex(),R0()<0.7?C[3].getHex():pick(HAIRS,R0));  // (their own skin, often their hair)
    k.g.scale.setScalar(0.58+R0()*0.12);p.kid={man:k,side:R0()<0.5?-1:1};}
  else p.kind='walk';}
// a person's walking pace for their kind (spawnPed sets it each time they're placed)
function kindBase(p){return p.kind==='jog'?2.9+R0()*0.8:p.kind==='old'?0.72+R0()*0.22:p.kind==='parent'?0.95+R0()*0.25:1.1+R0()*0.6;}
// busy with a child: not to be borrowed for anything else (js/reactions.js, js/cruise.js)
const pedBusy=q=>!!q.kid;
// after a person has moved this frame (spd: how fast they walked): the child beside them, the stick-holding arm
function kindStep(p,spd,dt){const m=p.man;
  if(m.stick){m.armR.rotation.x=0.32+Math.sin(m.phase)*0.12;m.armR.low.rotation.x=0.45;}  // (the stick goes forward with each step)
  const K=p.kid;if(!K)return;const k=K.man,g=m.g,h=g.rotation.y,s=k.g.scale.x;
  k.g.visible=g.visible&&night<0.6;if(!k.g.visible)return;
  const rx=Math.cos(h),rz=-Math.sin(h),o=0.62*K.side;  // (at the parent's right or left)
  const x=g.position.x+rx*o,z=g.position.z+rz*o;k.g.position.set(x,groundY(x,z),z);k.g.rotation.y=h;
  animPerson(k,spd/s,dt);  // (its short legs step faster: animPerson's stride is for a grown-up)
  // the hand nearest the parent reaches up to hold theirs
  const A=K.side>0?k.armL:k.armR;A.rotation.x=0.25;A.low.rotation.x=0.2;}
// every child to draw with the crowd
function kidList(out){for(const p of peds)if(p.kid&&p.kid.man.g.visible&&p.ok)out.push(p.kid);return out;}
// the walking sticks: a thin dark rod from each stick-holder's right hand down to the ground just ahead
const STICKS=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018,0.022,1,5).translate(0,0.5,0),new THREE.MeshLambertMaterial({color:0x4a3322}),MAXP);
STICKS.count=0;STICKS.castShadow=true;STICKS.frustumCulled=false;scene.add(STICKS);
const _sk=new THREE.Vector3(),_sk2=new THREE.Vector3(),_skq=new THREE.Quaternion(),_skm=new THREE.Matrix4(),_skU=new THREE.Vector3(0,1,0),_skS=new THREE.Vector3();
function drawSticks(){let n=0;
  for(const p of peds){const m=p.man;if(!m.stick||!m.g.visible||!m.handR||p.fall)continue;
    _sk.set(0,-(FA+0.12),0).applyMatrix4(m.handR);const h=m.g.rotation.y,fx=-Math.sin(h),fz=-Math.cos(h);
    _sk2.set(_sk.x+fx*0.22,m.g.position.y,_sk.z+fz*0.22);const d=_sk.clone().sub(_sk2),L=d.length();
    _skq.setFromUnitVectors(_skU,d.normalize());_skm.compose(_sk2,_skq,_skS.set(1,L,1));STICKS.setMatrixAt(n++,_skm);}
  STICKS.count=n;STICKS.instanceMatrix.needsUpdate=true;}

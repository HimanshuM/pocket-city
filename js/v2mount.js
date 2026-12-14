/* ---------- Lone Peak: the mountain on Sunset Cay ---------- */
import {clamp,smooth} from './util.js';
import {SEA_Y} from './coast.js';
import {terVN} from './terrain.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {rdNear,v2Hn} from './index.js';  // (files loaded later: index.js runs every module in order)
// The lone mountain in the north-middle of Sunset Cay (the pilot for the new world's steep ground: docs/new-world-build.md,
// Phase T). A limestone peak about 190 m above the sea, in the open land between Azure Road, North Lane, the coast
// road and Hill Road (every road is 300 m or more from its middle, so none of them is touched). It is only a shape
// added to the natural ground (mountH, in v2Hn, js/v2.js), so everything else comes from the ground as usual: the
// tiles' mesh, walking, driving, the far view.
//   - the top is a short ridge, not a point: L either side of the middle, square to the way the face looks, a little
//     lower toward one end; everything is measured from the nearest point of it (mountFrom: how far, and which way);
//   - the peak: H high over a foot about R out from the ridge, steeper toward the top (the power p), rounded (top);
//   - the foot's outline is uneven, and reaches further out (fan) below the face: its scree;
//   - gullies run down it (gul: how deep, as a share of the height there), and it's rough (rough, m);
//   - the face: a sheer wall along one side of the ridge, looking the way of `face` (toward the town and the hotel):
//     beyond a line about rc from the ridge (ribbed: rib) the ground drops by the share q of its height within fw
//     metres, sharply at its lip (about 80 m, at about 80 degrees), with a bank of scree against its foot (tal high,
//     fading out over tl); the wall tapers away round the ridge's ends;
//   - the shoulder: a bench on the far side from the face (sh high, su out from the top), where a trail can rest.
// MOUNT.RX is the furthest its foot reaches from its middle. To move, rename or resize it, change these numbers and
// run mountCheck() in the console (how far its foot is from the nearest road, how steep the face is).
const MOUNT={name:'Lone Peak',x:14453,z:-2520,R:240,H:180,p:1.35,top:9,L:34,fan:40,gul:0.2,rough:8,
  face:2.02,rc:13,rib:7,fw:15,q:0.55,tal:13,tl:42,sh:30,su:118};
MOUNT.fx=Math.cos(MOUNT.face);MOUNT.fz=Math.sin(MOUNT.face);MOUNT.RX=MOUNT.R+MOUNT.fan+MOUNT.L;
MOUNT.px=MOUNT.x-MOUNT.fz*MOUNT.L*0.45;MOUNT.pz=MOUNT.z+MOUNT.fx*MOUNT.L*0.45;  // (the highest point, along the ridge)
{const a=MOUNT.face+Math.PI-0.55;MOUNT.sx=Math.cos(a);MOUNT.sz=Math.sin(a);}
// from the nearest point of the top's ridge to (x, z): [how far, the way (x), the way (z), where along the ridge -1..1]
const _mf=[0,1,0,0];
function mountFrom(x,z){const M=MOUNT,dx=x-M.x,dz=z-M.z,s=clamp((-dx*M.fz+dz*M.fx)/M.L,-1,1),qx=dx+M.fz*M.L*s,qz=dz-M.fx*M.L*s,r=Math.hypot(qx,qz);
  _mf[0]=r;_mf[1]=r>1e-6?qx/r:M.fx;_mf[2]=r>1e-6?qz/r:M.fz;_mf[3]=s;return _mf;}
// how far the face's lip is from the ridge at (x, z): ribs and corners along the wall
const mountRc=(x,z,cx,cz)=>MOUNT.rc+MOUNT.rib*Math.abs(2*terVN(x/19+5.5,z/19+1.9)-1)+5*terVN(cx*3.1+2.2,cz*3.1+7.4);
// how much of the face there is the way (cx, cz) from the ridge: 1 square to it, 0 from about 68 degrees to either side
const mountFaceW=(cx,cz)=>smooth(0.375,0.82,cx*MOUNT.fx+cz*MOUNT.fz);
// the height the mountain adds to the natural ground at (x, z)
function mountH(x,z){const M=MOUNT,dx=x-M.x,dz=z-M.z;if(dx*dx+dz*dz>=M.RX*M.RX)return 0;
  const [r,cx,cz,sr]=mountFrom(x,z),ca=cx*M.fx+cz*M.fz;
  const Rt=M.R*(0.9+0.1*terVN(cx*1.4+3.3,cz*1.4+8.1))+M.fan*Math.max(0,ca)**2;if(r>=Rt)return 0;
  const rho=(Math.sqrt(r*r+M.top*M.top)-M.top)/Rt,env=smooth(0.06,0.3,rho)*(1-smooth(0.7,1,rho));
  let h=M.H*(1-0.13*((sr-0.45)/1.45)**2)*Math.pow(1-rho,M.p);
  // gullies: creases where a noise round the mountain crosses its middle, wandering a little on the way down
  const g=1-Math.abs(2*terVN(cx*2.6+11.7+r*0.0035+sr*0.8,cz*2.6+4.2-r*0.002)-1);h*=1-M.gul*g*g*g*env;
  h+=env*((terVN(x/58+1.3,z/58+6.6)-0.5)*M.rough+(terVN(x/23+9.1,z/23+2.7)-0.5)*M.rough*0.22);
  // the shoulder
  {const u=dx*M.sx+dz*M.sz-M.su,v=-dx*M.sz+dz*M.sx;h+=M.sh*Math.exp(-(u*u/(2*34*34)+v*v/(2*44*44)));}
  // the face (a sharp lip, easing out at its foot), and the scree banked against it
  const a=mountFaceW(cx,cz);
  if(a>0){const rc=mountRc(x,z,cx,cz),u=r-rc-M.fw,t=1-Math.pow(1-clamp((r-rc)/M.fw,0,1),2.4);
    h=h*(1-a*M.q*t)+a*M.tal*t*(u>0?Math.exp(-u/M.tl):1)*(1-smooth(0.75,1,rho));}
  return Math.max(0,h);}
// bare ground on the mountain, whatever its slope: 0..1 (the top's rock, the scree under the face); and is it scree?
const _mb=[0,0];
function mountBare(x,z){const M=MOUNT,dx=x-M.x,dz=z-M.z;_mb[0]=_mb[1]=0;if(dx*dx+dz*dz>=M.RX*M.RX)return _mb;
  const [r,cx,cz]=mountFrom(x,z),n=terVN(x/14+4.4,z/14+9.9)-0.5;
  let b=1-smooth(10,26,r+n*14);  // the top
  const a=mountFaceW(cx,cz);
  if(a>0){const u=r-mountRc(x,z,cx,cz)-M.fw,s=a*smooth(-13,-5,u)*(1-smooth(22,62,u+n*36));if(s>b){b=s;_mb[1]=clamp(u/8,0,1);}}
  _mb[0]=b;return _mb;}
// how far the foot is from the nearest road, how steep the face is, how high the top (for the console)
function mountCheck(){const M=MOUNT;let foot=0,road=1e9,face=0;
  for(let a=0;a<360;a++){const c=Math.cos(a/57.3),s=Math.sin(a/57.3);let r=M.RX+5;while(r>0&&mountH(M.x+c*r,M.z+s*r)<=0)r-=1;foot=Math.max(foot,r);
    for(let q=r;q<r+120;q+=4){const n=rdNear(M.x+c*q,M.z+s*q);if(n)road=Math.min(road,q-r+n.d);}}
  for(let r=0;r<90;r+=0.5)face=Math.max(face,(mountH(M.x+M.fx*r,M.z+M.fz*r)-mountH(M.x+M.fx*(r+0.5),M.z+M.fz*(r+0.5)))/0.5);
  return {top:+(v2Hn(M.px,M.pz)-SEA_Y).toFixed(1),foot,road:road>1e8?'over 120 m':Math.round(road),faceDeg:+(Math.atan(face)*57.3).toFixed(1)};}
// the maps: the mountain as rings of height (every MNT_STEP m, found once: the furthest point at that height each way
// from the top), browner and greyer upward, close together on the face; a mark and the name at the top
const MNT_STEP=30,MNT_COLS=['#a8c487','#a4b784','#a6ab86','#a9a38b','#ada394','#b6afa4'];let MNT_RINGS=null;
function mountRings(){if(MNT_RINGS)return MNT_RINGS;const M=MOUNT;MNT_RINGS=[];
  for(let k=0;k<MNT_COLS.length;k++){const L=12+k*MNT_STEP,P=[];
    for(let a=0;a<96;a++){const c=Math.cos(a/96*6.2832),s=Math.sin(a/96*6.2832);let r=M.RX;while(r>0&&mountH(M.x+c*r,M.z+s*r)<L)r-=3;P.push([M.x+c*r,M.z+s*r]);}
    MNT_RINGS.push(P);}
  M.top_m=Math.round((v2Hn(M.px,M.pz)-SEA_Y)/5)*5;return MNT_RINGS;}
function mountOnMap(g,ox,oz){const M=MOUNT;mountRings().forEach((P,k)=>{g.fillStyle=MNT_COLS[k];g.beginPath();P.forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](bmX(x+ox),bmZ(z+oz)));g.closePath();g.fill();});
  const x=bmX(M.px+ox),y=bmZ(M.pz+oz),d=BM.dpr*Math.max(4,5*BM.s);g.fillStyle='#5d564c';g.beginPath();g.moveTo(x,y-d);g.lineTo(x+d*0.9,y+d*0.7);g.lineTo(x-d*0.9,y+d*0.7);g.closePath();g.fill();
  if(BM.s>0.25)bmLabel(g,M.name+' '+M.top_m+' m',x,y-d-9*BM.dpr,12,'700','rgba(20,23,31,.75)');}
function mountOnMini(mg,F){const M=MOUNT;if(Math.hypot(F.x-M.x,F.z-M.z)>M.RX+260)return;
  mountRings().forEach((P,k)=>{mg.fillStyle=MNT_COLS[k];mg.beginPath();P.forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.closePath();mg.fill();});
  mg.fillStyle='#5d564c';mg.beginPath();mg.moveTo(M.px,M.pz-7);mg.lineTo(M.px+6,M.pz+5);mg.lineTo(M.px-6,M.pz+5);mg.closePath();mg.fill();}
// is (x, z) on the mountain (its foot and m metres round it)?
const mountAt=(x,z,m=0)=>Math.hypot(x-MOUNT.x,z-MOUNT.z)<MOUNT.RX+m;
export {MOUNT,_mf,mountFrom,mountH,mountRc,mountFaceW,mountBare,mountCheck,mountAt,MNT_STEP,MNT_COLS,MNT_RINGS,mountRings,mountOnMap,mountOnMini,
  _mb};

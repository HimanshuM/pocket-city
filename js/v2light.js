/* ---------- Sunset Point Lighthouse ---------- */
import * as THREE from 'three';
import {clamp,lerp,rng,wrapA} from './util.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {beaconArt,beaconMaterial,beaconTower,beaconWindow,beaconStep,beaconHouse,beaconGround,softenBeam,WHITEWASH} from './beacon.js';
import {terMat} from './terrain.js';
import {GB} from './geometry.js';
import {STRUCTS} from './pier.js';
import {bakePerson} from './cruise.js';
import {oBoxMake} from './collision.js';
import {airGlassMat} from './airport.js';
import {night} from './daynight.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {mist,rain} from './weather.js';
import {seat} from './seats.js';
import {V2_KNOLL,v2H} from './v2.js';
import {addSpace} from './v2space.js';
import {RD_HW,rdNear} from './v2roads.js';
import {evenLight} from './v2shops.js';
import {SIGNS,THINGS,drawSign,readSign} from './v2things.js';
// On a grassy knoll at the island's eastern tip (V2_KNOLL in js/v2.js: the ground raised ~9 m, a steep bank to the
// sea), LIGHT: a round tower striped white and red (tapering from 3.5 m to 2.7 m across its walls, LH_HT high), a gallery
// round its top with a railing, the lantern (glass, a lamp on a pedestal, a dark roof with a ball on top); a door at
// the bottom facing inland and a spiral staircase inside (a helix round a central column, PITCH a turn) up through a
// hole in the lantern's floor; a door in the glass out onto the gallery. Beside it the keeper's cottage, the keeper
// (E: a chat), a bench, a sign to read (THINGS), boulders, and a gravel path down toward the coast road.
// Built once within LIGHT_BUILD, in world coordinates (meshes: the outside, the inside lit evenly, the glass, the
// glow, the beams). Walking: lightFloor (in v2Ground: the plinth, the base floor, the helix, the lantern's floor and
// the gallery) and lightCeil (in v2Ceil: the turn of the stairs above you, the lantern's roof); lightIn (indoors: the
// close camera, no rain). Solid: rings of turned boxes for the walls (inside and out at the bottom), the glass, the
// railing; a STRUCTS entry. At night (and in fog) the lamp glows, two beams sweep round (BEAM_T a turn), and from far
// off it flashes as a beam swings past you (the flare: brighter as the beam points at the camera).

const LIGHT={x:V2_KNOLL.x,z:V2_KNOLL.z,raised:[],boxes:[],lamps:[],seats:[],built:false,meshes:[],keeper:null};
LIGHT.near=(x,z)=>Math.abs(x-LIGHT.x)<140&&Math.abs(z-LIGHT.z)<140;STRUCTS.push(LIGHT);
const LIGHT_BUILD=2200,LH_HT=20,PITCH=3.0,R_IN=0.3,R_ST=2.15,R_GLASS=2.25,R_GAL=3.9,R_RAIL=3.8,R_PLINTH=4.6,BEAM_T=12;
const A_DOOR=Math.PI,A0=A_DOOR+0.9,A_GAL=A0+(LH_HT-0.3)/PITCH*Math.PI*2+1.25,DOOR_W=0.27,GAL_W=0.28;  // (the door faces west, inland; the stairs start beside it; the gallery door a little round from the top of the stairs, where the lantern's floor is whole)
const LH_WH=0xf4f1ea,LH_RED=0xc8322b,LH_DARK=0x23302b,LH_STONE=0xa8a196,LH_STEP=0xb7b1a6;
const rOut=t=>lerp(3.5,2.7,t),rInn=t=>rOut(t)-0.4;  // (the wall's outside and inside radius at a height share t of LH_HT)
const angIn=(a,c,w)=>Math.abs(wrapA(a-c))<w;
// a face wound to face its normal (the builder's quad keeps the order it's given)
function Q(B,p,n,col){const e1=[p[1][0]-p[0][0],p[1][1]-p[0][1],p[1][2]-p[0][2]],e2=[p[2][0]-p[0][0],p[2][1]-p[0][1],p[2][2]-p[0][2]];
  if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)p=[p[0],p[3],p[2],p[1]];B.quad(p,n,col);}
// a point's place in the tower's frame: angle (from +x toward +z) and distance from the middle
const polar=(x,z)=>[Math.atan2(z-LIGHT.z,x-LIGHT.x),Math.hypot(x-LIGHT.x,z-LIGHT.z)];
const frac=a=>{let f=(a-A0)/(Math.PI*2);f-=Math.floor(f);return f;};
// the stairs: the highest point of the helix at angle a no higher than lim (or null)
function helixAt(a,lim){const L=LIGHT,f=frac(a),T=(L.Yw-L.Ys)/PITCH;let k=Math.floor((lim-L.Ys)/PITCH-f);let t=k+f;while(t>T)t-=1;return t<0?null:L.Ys+t*PITCH;}
// the stretch of the lantern's floor left open over the top of the stairs (the last 0.6 of a turn)
function inHole(a){const L=LIGHT,T=(L.Yw-L.Ys)/PITCH,f=frac(a),f1=T-Math.floor(T),f0=f1-0.6;return f0>=0?f>=f0&&f<=f1:f>=f0+1||f<=f1;}
function lightFloor(x,z,y){const L=LIGHT;if(!L.built)return null;const dx=x-L.x,dz=z-L.z;if(dx*dx+dz*dz>R_GAL*R_GAL*1.6)return null;
  const [a,r]=polar(x,z),lim=y===undefined?L.y0+0.5:y+0.55;let g=null;const up=v=>{if(v!==null&&v<=lim&&(g===null||v>g))g=v;};
  if(r<R_PLINTH)up(L.y0+0.05);
  if(r<rInn(0.1))up(L.Ys);
  if(r<R_ST+0.05)up(helixAt(a,lim));
  if(r<R_GAL&&!(r<R_ST+0.1&&inHole(a)))up(L.Yw);
  return g;}
const lightIn=(x,z,y)=>{const L=LIGHT;if(!L.built)return false;const [,r]=polar(x,z);return r<rInn(0.1)&&y<L.Yw+3&&y>L.y0-0.5&&(y<L.Yw-0.3||r<R_GLASS);};
// the camera's ceiling: under the lantern's floor while your head is below it, then under the lantern's roof (out on
// the gallery too, so it never goes up over the roof); the turns of the stairs are lightCamBlock's
function lightCeil(x,z,y){const L=LIGHT;if(!L.built)return null;const [,r]=polar(x,z);if(r>R_GAL+2.5||y<L.y0-0.5||y>L.Yw+3)return null;
  if(y>L.Yw-1.8)return L.Yw+2.45;
  return r<rInn(0.05)?L.Yw-0.4:null;}
// a point the camera can't be at (camera.js tests every point along its line back from your head): the steps of the
// stairs (each turn), the middle column, the tower's wall, the lantern's floor (not over the stairs) and its roof
function lightCamBlock(x,y,z){const L=LIGHT;if(!L.built||y<L.y0-0.5||y>L.Yw+4.2)return false;const [a,r]=polar(x,z);if(r>rOut(0)+0.3)return false;
  if(r<2.8&&y>L.Yw+2.3)return true;
  if(r<R_GAL+0.1&&y>L.Yw-0.5&&y<L.Yw+0.15&&!(r<R_ST+0.1&&inHole(a)))return true;
  if(y>L.Yw-0.4)return false;
  const t=clamp((y-L.y0)/LH_HT,0,1);if(r>rInn(t)-0.15)return !(angIn(a,A_DOOR,DOOR_W)&&y<L.y0+2.3)&&r<rOut(t)+0.15;
  if(r<R_IN+0.15)return true;
  if(r<R_ST+0.15){const f=frac(a),T=(L.Yw-L.Ys)/PITCH,u=(y-L.Ys)/PITCH-f;
    for(let k=Math.floor(u)-1;k<=Math.floor(u)+1;k++){const tt=k+f;if(tt<0||tt>T)continue;const h=L.Ys+tt*PITCH;if(y>h-0.45&&y<h+0.15)return true;}}
  return false;}

/* building it */
function lightBuild(){const L=LIGHT,P=new GB(),I=new GB(),G=new GB(),GLs=new GB(),r=rng(9311),cx=L.x,cz=L.z;
  let y0=-9;for(let a=0;a<6.28;a+=0.5)for(const rr of [0,2,4.6])y0=Math.max(y0,v2H(cx+Math.cos(a)*rr,cz+Math.sin(a)*rr));
  L.y0=y0;L.Ys=y0+0.3;L.Yw=y0+LH_HT;const Ys=L.Ys,Yw=L.Yw,N=24,dA=Math.PI*2/N;
  const at=(a,rr,y)=>[cx+Math.cos(a)*rr,y,cz+Math.sin(a)*rr];
  const ring=(top,bot,rr,th,skip)=>{for(let i=0;i<N;i++){const a=(i+0.5)*dA;if(skip&&skip(a))continue;const p=at(a,rr,0);L.boxes.push(oBoxMake(p[0],p[2],-Math.PI/2-a,rr*Math.sin(dA/2)+0.06,th,top,bot));}};
  // the plinth: a round stone step the tower stands on
  if(beaconArt){beaconTower(L,P,G,at,N);P.uvy=I.uvy=WHITEWASH;}
  else P.cyl(cx,y0-1.2,cz,R_PLINTH,1.25,LH_STONE,28);
  // the tower's wall: outside in bands (white and red), inside lined (lit evenly); the doorway at the bottom
  const BANDS=[[0,2.4,LH_WH],[2.4,5,LH_WH],[5,9,LH_RED],[9,13,LH_WH],[13,17,LH_RED],[17,LH_HT,LH_WH]];
  for(const [h0,h1,col] of BANDS)for(let i=0;i<N;i++){const a0=i*dA,a1=a0+dA,am=a0+dA/2;if(h1<=2.4&&angIn(am,A_DOOR,DOOR_W))continue;
    const t0=h0/LH_HT,t1=h1/LH_HT,ya=y0+h0,yb=y0+h1;
    Q(P,[at(a0,rOut(t0),ya),at(a1,rOut(t0),ya),at(a1,rOut(t1),yb),at(a0,rOut(t1),yb)],[Math.cos(am),0.1,Math.sin(am)],col);
    Q(I,[at(a1,rInn(t0),ya),at(a0,rInn(t0),ya),at(a0,rInn(t1),yb),at(a1,rInn(t1),yb)],[-Math.cos(am),0,-Math.sin(am)],0xe8e2d4);}
  // the doorway's sides and lintel
  for(const s of [-1,1]){const a=A_DOOR+s*DOOR_W;Q(I,[at(a,rInn(0),y0),at(a,rOut(0),y0),at(a,rOut(0.12),y0+2.4),at(a,rInn(0.12),y0+2.4)],[-s*Math.sin(a),0,s*Math.cos(a)],0xd8d2c4);}
  {const a0=A_DOOR-DOOR_W,a1=A_DOOR+DOOR_W;Q(I,[at(a0,rInn(0.12),y0+2.4),at(a1,rInn(0.12),y0+2.4),at(a1,rOut(0.12),y0+2.4),at(a0,rOut(0.12),y0+2.4)],[0,-1,0],0xd8d2c4);}
  P.uvy=I.uvy=.48;
  // windows up the tower (lit at night)
  for(let k=0;k<5;k++){const a=A0+0.5+k*2.1,yy=y0+4+k*3.4,t=(yy-y0)/LH_HT,p=at(a,rOut(t)+0.03,yy);
    if(beaconArt)beaconWindow(P,G,at,a,rOut(t),yy);
    else G.box(p[0],yy,p[2],0.5*Math.abs(Math.sin(a))+0.08,0.9,0.5*Math.abs(Math.cos(a))+0.08,0xffe7a8);}
  // the base floor, the central column, the stairs (each step a wedge with its riser)
  I.cyl(cx,y0,cz,rInn(0),0.3,0xb8b2a6,N);
  I.cyl(cx,y0,cz,R_IN,Yw-y0,0xcfc9bb,10);
  const T=(Yw-Ys)/PITCH,SN=20,n=Math.ceil(T*SN);
  for(let i=0;i<n;i++){const t0=i/SN,t1=Math.min(T,(i+1)/SN),a0=A0+t0*Math.PI*2,a1=A0+t1*Math.PI*2,y=Ys+t1*PITCH;
    if(beaconArt)beaconStep(I,at,i,a0,a1,y,Yw);
    Q(I,[at(a0,R_IN,y),at(a0,R_ST,y),at(a1,R_ST,y),at(a1,R_IN,y)],[0,1,0],LH_STEP);
    Q(I,[at(a0,R_IN,y-PITCH/SN),at(a0,R_ST,y-PITCH/SN),at(a0,R_ST,y),at(a0,R_IN,y)],[Math.sin(a0),0,-Math.cos(a0)],0x9c968a);
    Q(I,[at(a0,R_IN,y-0.25),at(a1,R_IN,y-0.25),at(a1,R_ST,y-0.25),at(a0,R_ST,y-0.25)],[0,-1,0],0x8a8478);}
  // inside lamps up the stairs (night lights), and the base floor's lamp
  for(let k=0;k<6;k++){const a=A0+k*Math.PI*2+Math.PI,yy=Ys+(k+0.5)*PITCH,p=at(a,rInn((yy-y0)/LH_HT)-0.05,yy+1.6);G.box(p[0],p[1],p[2],0.18,0.12,0.18,0xfff1cc);L.lamps.push(p[0],p[1],p[2],5,0.25);}
  // the top: the gallery deck (out to R_GAL), its railing, the lantern's glass, the lamp, the roof
  for(let i=0;i<N;i++){const a0=i*dA,a1=a0+dA,am=a0+dA/2,hole=inHole(am);
    Q(P,[at(a0,R_GLASS,Yw),at(a0,R_GAL,Yw),at(a1,R_GAL,Yw),at(a1,R_GLASS,Yw)],[0,1,0],0x8f8a82);
    Q(P,[at(a0,R_GAL,Yw-0.35),at(a1,R_GAL,Yw-0.35),at(a1,R_GAL,Yw),at(a0,R_GAL,Yw)],[Math.cos(am),0,Math.sin(am)],LH_DARK);
    Q(P,[at(a0,rOut(1),Yw-0.35),at(a1,rOut(1),Yw-0.35),at(a1,R_GAL,Yw-0.35),at(a0,R_GAL,Yw-0.35)],[0,-1,0],LH_DARK);
    {const ri=hole?R_ST+0.1:0;Q(I,[at(a0,ri,Yw),at(a0,R_GLASS,Yw),at(a1,R_GLASS,Yw),at(a1,ri,Yw)],[0,1,0],0x9a948a);  // (over the stairs the floor is open only as far out as the stairs: lightFloor's hole)
      Q(I,[at(a0,ri,Yw-0.4),at(a1,ri,Yw-0.4),at(a1,rInn(1),Yw-0.4),at(a0,rInn(1),Yw-0.4)],[0,-1,0],0xd8d2c4);
      if(hole)Q(I,[at(a0,ri,Yw-0.4),at(a1,ri,Yw-0.4),at(a1,ri,Yw),at(a0,ri,Yw)],[-Math.cos(am),0,-Math.sin(am)],0xc8c2b4);
      for(const [ae,sg] of [[a0,1],[a1,-1]])if(hole!==inHole(ae+(sg>0?-dA/2:dA/2))&&hole)Q(I,[at(ae,R_IN,Yw-0.4),at(ae,ri,Yw-0.4),at(ae,ri,Yw),at(ae,R_IN,Yw)],[-sg*Math.sin(ae),0,sg*Math.cos(ae)],0xc8c2b4);}  // (the hole's edges: round its outside and across each end)
    if(!angIn(am,A_GAL,GAL_W))Q(GLs,[at(a0,R_GLASS,Yw+0.1),at(a1,R_GLASS,Yw+0.1),at(a1,R_GLASS,Yw+2.5),at(a0,R_GLASS,Yw+2.5)],[Math.cos(am),0,Math.sin(am)],0xcfe6f0);
    {const p=at(a0,R_GLASS,Yw);P.tube(p[0],Yw,p[2],p[0],Yw+2.5,p[2],0.045,0.045,LH_DARK,5);}
    const q0=at(a0,R_RAIL,0),q1=at(a1,R_RAIL,0);for(const hy of [0.5,1.05])P.tube(q0[0],Yw+hy,q0[2],q1[0],Yw+hy,q1[2],0.03,0.03,LH_DARK,5);
    if(i%2===0)P.tube(q0[0],Yw,q0[2],q0[0],Yw+1.05,q0[2],0.03,0.03,LH_DARK,5);}
  for(const s of [-1,1]){const p=at(A_GAL+s*GAL_W,R_GLASS,0);P.box(p[0],Yw,p[2],0.12,2.5,0.12,LH_DARK);}
  if(!beaconArt){
  P.cyl(cx,Yw+2.5,cz,2.6,1.4,LH_DARK,N,0.15,{bot:true});P.blob(cx-0.3,Yw+3.75,cz-0.3,0.6,0.6,0.6,LH_DARK,{seg:8,rings:5});
  P.cyl(cx,Yw,cz,0.35,1.0,0x8a6a3a,10);G.cyl(cx,Yw+1.0,cz,0.55,0.95,0xfff3c8,12,0.45);P.cyl(cx,Yw+1.95,cz,0.5,0.12,0x8a6a3a,10);
  }
  L.lamps.push(cx,Yw+1.5,cz,16,0.6);
  // solid: the walls (inside: a ring at the base and one above; outside at the bottom), the doorway's sides, the
  // lantern's glass (but its door), the railing, the lamp's pedestal, the column
  const dr=a=>angIn(a,A_DOOR,DOOR_W);
  ring(y0+3,y0-0.5,rInn(0.08)+0.12,0.12,dr);ring(Yw-0.3,y0+3,rInn(0.6)+0.1,0.12);ring(y0+3,y0-0.5,rOut(0)+0.05,0.12,dr);
  for(const s of [-1,1]){const a=A_DOOR+s*(DOOR_W+0.02),p=at(a,(rInn(0)+rOut(0))/2,0);L.boxes.push(oBoxMake(p[0],p[2],-a,0.35,0.08,y0+2.6,y0-0.5));}
  {const n0=L.boxes.length;ring(Yw+2.6,Yw+0.05,R_GLASS,0.06,a=>angIn(a,A_GAL,GAL_W));for(let i=n0;i<L.boxes.length;i++)L.boxes[i].noCam=true;}ring(Yw+1.1,Yw-0.2,R_RAIL,0.05);
  L.boxes.push([cx-0.42,cz-0.42,cx+0.42,cz+0.42,Yw+2.2,Yw-0.2],[cx-0.32,cz-0.32,cx+0.32,cz+0.32,Yw-0.3,y0-0.5]);
  // the keeper's cottage (west), its lamp, a bench, the keeper; boulders round the knoll's edge; the path down
  {const hx=cx-15,hz=cz+2,y=v2H(hx,hz);
    if(beaconArt)beaconHouse(P,G,hx,y,hz);
    else {P.box(hx,y-0.6,hz,7.2,3.4,5.2,0xf1ece0);P.roof(hx,y+2.8,hz,7.6,1.9,5.6,0x8a3a2a,true,0xf1ece0);
    P.box(hx+2.2,y+3.5,hz-1.2,0.6,1.6,0.6,0x9a8f80);P.box(hx+3.61,y,hz,0.06,2.1,0.95,0x2b5d3a);
    for(const dz of [-1.7,1.7])G.box(hx+3.61,y+1.0,hz+dz,0.06,0.9,0.8,0xffe2a0);for(const dx of [-2,1])G.box(hx+dx,y+1.0,hz-2.61,0.9,0.9,0.06,0xffe2a0);
    }
    L.boxes.push([hx-3.6,hz-2.6,hx+3.6,hz+2.6,y+3,y-1]);if(!beaconArt)G.box(hx+3.7,y+2.3,hz+0.8,0.2,0.2,0.2,0xfff1cc);L.lamps.push(hx+4,y+2.3,hz+0.8,8,0.35);
    const bx=hx+4.6,bz=hz+3.2;if(!beaconArt){P.box(bx,y,bz,1.8,0.45,0.5,0x8a5a3a);P.box(bx,y+0.45,bz+0.25,1.8,0.5,0.08,0x8a5a3a);}seat({seats:L.seats},bx-0.8,bz,bx+0.8,bz,y+0.45,0,-1);L.boxes.push([bx-0.9,bz-0.3,bx+0.9,bz+0.3,y+0.5,y-0.2]);
    const kx=hx+4.4,kz=hz-1.2;bakePerson(P,kx,v2H(kx,kz),kz,1,0,'stand',r,[0x2d3a55,0x2d3a55,0xd8d2c4]);L.keeper={x:kx,z:kz,y:v2H(kx,kz)};L.cottage={x:hx,z:hz};}
  if(!beaconArt)for(let i=0;i<22;i++){const a=r()*6.283,rr=24+r()*18,x=cx+Math.cos(a)*rr,z=cz+Math.sin(a)*rr;if(Math.abs(wrapA(a-Math.PI))<0.5)continue;const s=0.6+r()*1.4;P.blob(x,v2H(x,z)-0.4*s,z,s*1.6,s,s*1.3,0x8f8a82,{seg:7,rings:4,lump:0.35});}
  {let x=cx-19,z=cz+2,px=x,pz=z;L.path=[[x,z]];for(let i=0;i<90;i++){const n=rdNear(x,z);if(n&&n.d!==undefined&&n.d<RD_HW+1.5)break;x-=2;z+=Math.sin(i*0.15)*0.5;L.path.push([x,z]);}
    if(!beaconArt)for(let i=0;i+1<L.path.length;i++){const [ax,az]=L.path[i],[bx,bz]=L.path[i+1],ya=v2H(ax,az)+0.1,yb=v2H(bx,bz)+0.1,dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz)||1,nx=-dz/l*0.8,nz=dx/l*0.8;
      Q(P,[[ax-nx,ya,az-nz],[ax+nx,ya,az+nz],[bx+nx,yb,bz+nz],[bx-nx,yb,bz-nz]],[0,1,0],0xc9b99a);}}
  evenLight(I);
  const mk=(gb,mat,cast,recv)=>{const m=new THREE.Mesh(gb.build(),mat);m.castShadow=cast;m.receiveShadow=recv;scene.add(m);L.meshes.push(m);return m;};
  const paint=beaconArt?beaconMaterial(L):propMat;
  if(beaconArt){
    const T=new GB();
    L.beds=beaconGround(L,P,T);scene.add(L.beds);L.meshes.push(L.beds);
    L.rocks=mk(T,terMat,true,true);
  }
  L.mOut=mk(P,paint,true,true);L.mIn=mk(I,paint,false,false);L.mGlow=mk(G,glowMat,false,false);L.mGlass=mk(GLs,airGlassMat,false,false);
  // the beams: two long faint cones from the lamp, turning; the flare: a glow seen from afar as a beam swings past
  const cone=new THREE.ConeGeometry(9,240,18,8,true);cone.translate(0,-120,0);
  {const P=cone.attributes.position,C=[];for(let i=0;i<P.count;i++){const f=Math.pow(1+P.getY(i)/240,1.6);C.push(f,f,f);}cone.setAttribute('color',new THREE.Float32BufferAttribute(C,3));}  // (fading out along its length)
  cone.rotateZ(Math.PI/2);
  L.beamMat=new THREE.MeshBasicMaterial({color:0xfff0c0,vertexColors:true,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});  // (no fog: the light shows through the night's haze)
  if(beaconArt)softenBeam(L.beamMat);
  L.beam=new THREE.Group();for(const s of [0,Math.PI]){const m=new THREE.Mesh(cone,L.beamMat);m.rotation.y=s;m.frustumCulled=false;L.beam.add(m);}
  L.beam.position.set(cx,Yw+1.45,cz);scene.add(L.beam);
  const cv=document.createElement('canvas');cv.width=cv.height=64;{const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,1,32,32,31);gr.addColorStop(0,'rgba(255,250,225,1)');gr.addColorStop(0.25,'rgba(255,236,170,0.6)');gr.addColorStop(1,'rgba(255,220,140,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);}
  L.flare=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,fog:false}));
  L.flare.position.set(cx,Yw+1.45,cz);L.flare.scale.set(7,7,1);scene.add(L.flare);
  L.built=true;}
// the sign by the path: a thing to read (js/v2things.js)
SIGNS.lighthouse=['Sunset Point Lighthouse','<h3>Sunset Point Lighthouse</h3><p>Built in 1887 after the schooner <i>Mary Bell</i> was lost on the reef. Twenty metres to the lantern, 112 steps.</p><p>Its light turns every twelve seconds and can be seen from Pocket Island on a clear night.</p><p>Visitors welcome: mind the stairs, and please don\'t touch the lamp. The keeper lives in the cottage.</p>'];
{const x=V2_KNOLL.x-23,z=V2_KNOLL.z-1.6;THINGS.push({kind:'sign',id:'lighthouse',tile:Math.floor(x/80)+','+Math.floor(z/80),x,z,y:v2H(x,z),r:2.2,h:-Math.PI/2,name:'read the sign',use:()=>readSign('lighthouse'),draw:drawSign,title:'SUNSET POINT LIGHTHOUSE'});}
// trees keep off the knoll's top and the path
const lightClear=(x,z)=>Math.hypot(x-LIGHT.x,z-LIGHT.z)>32&&!(Math.abs(z-LIGHT.z-2)<6&&x<LIGHT.x&&x>LIGHT.x-200);

/* every frame: build it when near; the lamp and beams by night (and in fog), the flare toward you; the inside drawn only near */
function updateLight(dt){const L=LIGHT,c=camera.position,d=Math.hypot(c.x-L.x,c.z-L.z);
  if(!L.built){if(d<LIGHT_BUILD)lightBuild();else return;}
  const vis=d<3000;for(const m of L.meshes)m.visible=vis;L.mIn.visible=d<80;
  const on=clamp(night*1.4+mist*0.8-0.1,0,1);
  if(beaconArt){
    L.beds.visible=d<210;L.rocks.visible=d<510;
    L.optic.value[2]=on;
  }
  L.beam.visible=on>0.02&&vis;L.flare.visible=L.beam.visible;if(!L.beam.visible)return;
  L.beam.rotation.y=(performance.now()/1000/BEAM_T*Math.PI*2)%(Math.PI*2);
  if(beaconArt){L.optic.value[0]=Math.cos(L.beam.rotation.y);L.optic.value[1]=-Math.sin(L.beam.rotation.y);}
  L.beamMat.opacity=on*(0.1+0.06*mist+0.03*rain);
  // the flare: how nearly a beam points at the camera (both beams: either end), seen from outside the lantern
  const ang=Math.atan2(-(c.z-L.z),c.x-L.x),k=Math.abs(Math.cos(wrapA(ang-L.beam.rotation.y))),toward=Math.pow(k,30);
  L.flare.material.opacity=on*(0.25+0.75*toward);const s=lerp(6,26,toward)*clamp(d/300,0.4,2.2);L.flare.scale.set(s,s,1);}
// the keeper, for placePeople (js/v2things.js)
const lightKeeper=()=>LIGHT.built?LIGHT.keeper:null;
// the maps
function lightOnMap(g,ox,oz){const L=LIGHT;g.fillStyle='#f4f1ea';g.strokeStyle='#c8322b';g.lineWidth=2;g.beginPath();g.arc(bmX(L.x+ox),bmZ(L.z+oz),Math.max(3,4*BM.s),0,6.283);g.fill();g.stroke();
  if(BM.s>0.3)bmLabel(g,'Lighthouse',bmX(L.x+ox),bmZ(L.z+oz)-14,12,'700','rgba(20,23,31,.75)');}
function lightOnMini(mg){const L=LIGHT;mg.fillStyle='#f4f1ea';mg.beginPath();mg.arc(L.x,L.z,4,0,6.283);mg.fill();mg.fillStyle='#c8322b';mg.beginPath();mg.arc(L.x,L.z,2,0,6.283);mg.fill();}
addSpace({name:'lighthouse',floor:lightFloor,ceil:lightCeil,indoor:lightIn,tight:(x,z,y)=>lightCeil(x,z,y)!==null,cam:lightCamBlock});
export {LIGHT,LIGHT_BUILD,LH_HT,PITCH,R_IN,R_ST,R_GLASS,R_GAL,R_RAIL,R_PLINTH,BEAM_T,A_DOOR,A_GAL,A0,DOOR_W,GAL_W,LH_WH,LH_RED,LH_DARK,LH_STONE,LH_STEP,
  rOut,rInn,angIn,Q,polar,frac,helixAt,inHole,lightFloor,lightIn,lightCeil,lightCamBlock,lightBuild,lightClear,updateLight,lightKeeper,lightOnMap,lightOnMini};

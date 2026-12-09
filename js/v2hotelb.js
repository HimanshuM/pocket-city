/* ---------- world v2: under the Sunset Cay Hotel (the car park and the cinema) ---------- */
import * as THREE from 'three';
import {CAR_COLS,clamp,pick,rng} from './util.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {meshOf} from './world.js';
import {bakeCar,sceneryCarType} from './cars.js';
import {signText} from './depots.js';
import {player} from './player.js';
import {tunMat} from './v2tunnel.js';
import {D2,HOTEL,HT_FC,HT_SURF,LIFT,ST,htL,yf} from './v2hotel.js';
// Two levels under the hotel, in its own frame (u along the road, v from the sea to the road), lit by their own lamps
// (tunMat: the light baked into the colours, like the Ridge Tunnel; no sun down here):
//   - B1, the car park (HB.B1 = yf(-1)): an L of bays under the building, the forecourt and the terrace (HB_PARK),
//     columns, parked cars, lamps. Cars come down a ramp (HB_RAMP) along the hotel's east side from the forecourt's
//     east end, open to the sky, into a portal; the ground's cut down along it (hotelLevel: hbRampY).
//   - B2, the cinema (HB.B2 = yf(-2)): a double-height hall under the west half (HB_CIN) with raked rows of seats
//     you can sit in, still people watching, and a screen showing a film (a canvas redrawn while you're in there:
//     hotelFilm); a foyer by the lift (HB_FOY) and a corridor to the stairs.
//   - The main stairs and the glass lift go down to both (HT_LOW = -2 in js/v2hotel.js).
// Walls come from a scan of which room each half-metre cell is in (hbScan): a wall wherever two cells differ (but
// not between the car park and its ramp, or into the lift's shaft, or through the cinema's door).
const HB={B1:yf(-1),B2:yf(-2),TOP:yf(0)-0.45};
const HB_PARK=[[-4,-10,-2,18],[2,-10,18,18],[-2,-10,2,ST.va],[-2,D2,2,18],[-24,-22,24,-10],[-24,10,-4,18],[18,-10,24,-3]];  // (B1, round the stair bay)
const HB_BAY=[-2,ST.va,2,D2],HB_CIN=[-24,-10,-4,10],HB_FOY=[-4,-10,4,-2],HB_COR=[-2,-2,2,D2],HB_DOOR=[-8,-6];  // (B2; the cinema's door in its east wall, v from..to)
const HB_RAMP={u0:18.6,u1:23.4,top:21,bot:-3};
const inR=(r,u,v)=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3];
const hbRampY=v=>yf(0)+(HB.B1-yf(0))*clamp((HB_RAMP.top-v)/(HB_RAMP.top-HB_RAMP.bot),0,1);
// the cinema's raked floor: level at the front, rising 3.3 m from v -5 to v 8.5
const hbRake=v=>HB.B2+3.3*clamp((v+5)/13.5,0,1);
{const R=(r,y)=>HT_SURF.push([r[0],r[1],r[2],r[3],y]);
  for(const r of HB_PARK)R(r,HB.B1);R(HB_FOY,HB.B2);R([-2,-2,2,ST.va],HB.B2);
  R([-23.6,-9.6,-4.4,-5],HB.B2);HT_SURF.push({u0:-23.6,u1:-4.4,v0:-5,v1:8.5,vb:-5,vt:8.5,y0:HB.B2,y1:HB.B2+3.3});R([-23.6,8.5,-4.4,9.6],HB.B2+3.3);R([-4.4,HB_DOOR[0],-3.6,HB_DOOR[1]],HB.B2);
  HT_SURF.push({u0:HB_RAMP.u0,u1:HB_RAMP.u1,v0:HB_RAMP.bot,v1:HB_RAMP.top+1,vb:HB_RAMP.top,vt:HB_RAMP.bot,y0:yf(0),y1:HB.B1});}
// down there (under the ground, not on the open ramp): no rain, no sun, the close camera, the ceiling (js/v2hotel.js)
const hbIn=(u,v)=>HB_PARK.some(r=>inR(r,u,v))||inR(HB_BAY,u,v)||inR(HB_CIN,u,v)||inR(HB_FOY,u,v)||inR(HB_COR,u,v);
function hotelUnder(x,z,y){const dx=x-HOTEL.x,dz=z-HOTEL.z;if(dx*dx+dz*dz>2500||!(y<yf(0)-0.5))return false;const [u,v]=htL(x,z);return hbIn(u,v);}
// v2Ground: on the ramp, or down a level, the hotel's floor counts even though the ground's above it
function hbDown(x,z,hf){const [u,v]=htL(x,z);return u>18.3&&u<23.7&&v>HB_RAMP.bot&&v<HB_RAMP.top+1.5||hf<yf(0)-0.6&&hbIn(u,v);}

/* building it (from hotelBuild: its kit; everything in the hotel's frame) */
function hotelBasement(K){const {P,boxes,lamps,seats,ppl,sol,man}=K,U=new GB(),CB=new GB(),r=rng(2024);
  const wq=(g,p,n,col,k=1)=>{const c=[((col>>16)&255)/255*k,((col>>8)&255)/255*k,(col&255)/255*k],e1=[p[1][0]-p[0][0],p[1][1]-p[0][1],p[1][2]-p[0][2]],e2=[p[2][0]-p[0][0],p[2][1]-p[0][1],p[2][2]-p[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)p=[p[0],p[3],p[2],p[1]];
    const b=g.p.length/3;for(const q of p){g.p.push(...q);g.n.push(...n);g.c.push(...c);g.uv.push(0.02,0.48);}g.i.push(b,b+1,b+2,b,b+2,b+3);};
  const flat=(g,r,y,col,down,k)=>wq(g,[[r[0],y,r[1]],[r[2],y,r[1]],[r[2],y,r[3]],[r[0],y,r[3]]],[0,down?-1:1,0],col,k);
  const lit=(col,k)=>{const c=new THREE.Color(col).multiplyScalar(k);return (Math.round(clamp(c.r,0,1)*255)<<16)|(Math.round(clamp(c.g,0,1)*255)<<8)|Math.round(clamp(c.b,0,1)*255);};
  // floors and ceilings
  for(const q of HB_PARK){flat(U,q,HB.B1+0.005,0x6b6e72,false,0.8);flat(U,q,HB.TOP,0x9a9c9e,true,0.75);}
  flat(U,HB_FOY,HB.B2+0.005,0x8a6a5a,false,0.8);flat(U,[-2,-2,2,D2],HB.B2+0.005,0x8a6a5a,false,0.8);flat(U,HB_FOY,HB.B1-0.4,0x3a2a30,true,0.9);flat(U,[-2,-2,2,ST.va],HB.B1-0.4,0x3a2a30,true,0.9);
  flat(U,[-24,-10,-4,-5],HB.B2+0.005,0x4a2a2e,false,0.7);flat(U,[-24,8.5,-4,10],HB.B2+3.305,0x4a2a2e,false,0.7);flat(U,HB_CIN,HB.TOP,0x1f1a24,true,1);
  wq(U,[[-24,HB.B2+0.005,-5],[-4,HB.B2+0.005,-5],[-4,HB.B2+3.305,8.5],[-24,HB.B2+3.305,8.5]],[0,1,0],0x4a2a2e,0.7);
  // the walls: scan which room each half-metre cell is in, a wall where they differ
  const shaft=(u,v)=>Math.abs(u)<LIFT.u&&v>LIFT.v0&&v<LIFT.v1;
  const id1=(u,v)=>shaft(u,v)?9:u>HB_RAMP.u0&&u<HB_RAMP.u1&&v>HB_RAMP.bot&&v<HB_RAMP.top?4:inR(HB_BAY,u,v)?5:HB_PARK.some(q=>inR(q,u,v))?1:0;  // (5: the stairwell, walled off from the car park but for its south end)
  const id2=(u,v)=>shaft(u,v)?9:inR(HB_CIN,u,v)?2:inR(HB_FOY,u,v)||inR(HB_COR,u,v)?3:0;
  const span={1:[HB.B1,HB.TOP],2:[HB.B2,HB.TOP],3:[HB.B2,HB.B1-0.4]},col={1:0xb8b4aa,2:0x5a1f2a,3:0xc9a98a};
  const skip=(a,b,u,v,ax)=>a===b||a===9||b===9||(a===5||b===5)&&(a+b!==6||ax==='v'&&Math.abs(v-ST.va)<0.3)||(a===4||b===4)&&(a+b!==5||ax==='v'&&Math.abs(v-HB_RAMP.bot)<0.3)||  // (the ramp: open only at its foot, the portal; walled off from the car park beside it)
    (a===2&&b===3||a===3&&b===2)&&ax==='u'&&v>HB_DOOR[0]&&v<HB_DOOR[1];
  const emit=(ax,w)=>{const sp=[w.a,w.b].filter(x=>span[x]),lo=Math.min(...sp.map(x=>span[x][0])),hi=Math.max(...sp.map(x=>span[x][1]));
    for(const [id,sg] of [[w.a,-1],[w.b,1]]){if(!span[id])continue;const o=w.b0+sg*0.1,[y0,y1]=span[id],n=ax==='u'?[sg,0,0]:[0,0,sg];  // (each face 10 cm into its own room, facing into it)
      const s0=w.s-0.1,e0=w.e+0.1,at=(oo,ya,yb)=>ax==='u'?[[oo,ya,s0],[oo,ya,e0],[oo,yb,e0],[oo,yb,s0]]:[[s0,ya,oo],[e0,ya,oo],[e0,yb,oo],[s0,yb,oo]];  // (10 cm past each end, so outside corners close)
      wq(U,at(o,y0,y1),n,col[id],0.75);wq(U,at(o+sg*0.01,y0,y0+1),n,id===2?0x3a1018:0x5a6470,0.8);}  // (a darker band along the bottom)
    if(ax==='u')sol(w.b0-0.15,w.s,w.b0+0.15,w.e,hi,lo-0.2);else sol(w.s,w.b0-0.15,w.e,w.b0+0.15,hi,lo-0.2);};
  for(const idf of [id1,id2])for(const ax of ['u','v']){const C=0.5,[b0a,b0b,ca,cb]=ax==='u'?[-25,25,-23,19]:[-23,19,-25,25];  // (boundaries across ax; cells along the other way)
    for(let i=Math.round(b0a/C);i<=Math.round(b0b/C);i++){const b0=i*C;let cur=null;
      for(let j=Math.round(ca/C);j<Math.round(cb/C);j++){const c=(j+0.5)*C,[ua,va,ub,vb]=ax==='u'?[b0-C/2,c,b0+C/2,c]:[c,b0-C/2,c,b0+C/2],a=idf(ua,va),b=idf(ub,vb);
        const ok=!skip(a,b,ax==='u'?b0:c,ax==='u'?c:b0,ax);
        if(ok&&cur&&cur.a===a&&cur.b===b){cur.e=c+C/2;continue;}if(cur)emit(ax,cur);cur=ok?{b0,a,b,s:c-C/2,e:c+C/2}:null;}
      if(cur)emit(ax,cur);}}
  // the stair bay's end walls down here (the landing would open onto the car park)
  for(const y of [HB.B1,HB.B2]){wq(U,[[-2,y,D2-0.12],[2,y,D2-0.12],[2,y+3.1,D2-0.12],[-2,y+3.1,D2-0.12]],[0,0,-1],0xb8b4aa,0.7);sol(-2,D2-0.25,2,D2+0.05,y+3.4,y-0.2);}
  // the car park: bay lines, columns, lamps in rows, signs, parked cars
  const line=(u0,v0,u1,v1)=>flat(U,[u0,v0,u1,v1],HB.B1+0.012,0xf2f0e8,false,0.85);
  for(let u=-22;u<=22;u+=2.8){line(u-0.06,-21.8,u+0.06,-16.8);if(u<16)line(u-0.06,12.8,u+0.06,17.8);}
  line(-22,-16.9,22.6,-16.75);line(-22,12.75,15.8,12.9);
  for(const [cu,cv] of [[-18,-13],[-10,-13],[-2,-13],[6,-13],[14,-13],[-18,13],[-10,13],[8,4],[8,-4],[14,4],[14,-4],[-10,15.5],[8,13],[14,13]]){
    if(!HB_PARK.some(q=>inR(q,cu,cv))||Math.abs(cu)<LIFT.u+1&&cv<-9)continue;U.box(cu,HB.B1,cv,0.6,HB.TOP-HB.B1,0.6,lit(0xc9c5bb,0.75));U.box(cu,HB.B1,cv,0.62,0.9,0.62,lit(0xe8c23d,0.8));sol(cu-0.3,cv-0.3,cu+0.3,cv+0.3,HB.TOP,HB.B1-0.2);}
  for(let u=-20;u<=22;u+=7)for(const v of [-15,-5,5,15])if(HB_PARK.some(q=>inR(q,u,v))){U.box(u,HB.TOP-0.08,v,1.6,0.06,0.2,0xfff4dc);if((u+v)%14===0){const [x,z]=hbW(u,v);lamps.push({f:-1,l:[x,HB.TOP-0.3,z,12,0.4]});}}
  signText(U,'LEVEL -1  CAR PARK',6,HB.B1+2.1,-9.88,0.06,0xfff0c0,'+z');signText(U,'LIFT',0,HB.B1+2.45,-9.85,0.05,0xfff0c0,'+z');
  signText(U,'CINEMA  LEVEL -2',-8,HB.B1+2.1,-9.88,0.05,0xfff0c0,'+z');signText(U,'EXIT',21,HB.B1+2.0,-9.88,0.05,0x7dff9a,'+z');
  const parked=[];for(let u=-20.6;u<=21;u+=2.8)if(r()<0.6)parked.push([u,-19.3,0]);for(let u=-20.6;u<15;u+=2.8)if(r()<0.5)parked.push([u,15.3,Math.PI]);
  for(const [u,v,h] of parked){if(Math.abs(u)<2.2&&v<-16)continue;bakeCar(CB,sceneryCarType(r()),pick(CAR_COLS,r),u,HB.B1,v,h);sol(u-1,v-2.3,u+1,v+2.3,HB.B1+1.5,HB.B1-0.2);}
  // the ramp up to the forecourt: open to the sky, walled both sides, the portal into the car park, a lit sign over its top
  {const n=12,dv=(HB_RAMP.top+1-HB_RAMP.bot)/n;
    for(let i=0;i<n;i++){const va=HB_RAMP.bot+i*dv,vb=va+dv,ya=hbRampY(va)+0.005,yb=hbRampY(vb)+0.005;
      P.quad([[HB_RAMP.u0,ya,va],[HB_RAMP.u1,ya,va],[HB_RAMP.u1,yb,vb],[HB_RAMP.u0,yb,vb]].reverse(),[0,1,0],0x55585e);
      for(const [uw,s] of [[18.3,1],[23.7,-1]]){P.box(uw,Math.min(ya,yb)-0.3,(va+vb)/2,0.6,yf(0)+0.9-Math.min(ya,yb)+0.3,dv,0xc9c5bb);
        sol(uw-0.3,va,uw+0.3,vb,yf(0)+0.9,Math.min(ya,yb)-0.5);}}
    P.box(27.45,yf(0)-0.4,(D2+HT_FC-D2)/2,7.5,0.4,D2+HT_FC+D2,0xb9b5ab);P.box(21,yf(0)-0.4,(-D2+HB_RAMP.bot)/2,5.4,0.4,D2+HB_RAMP.bot,0xb9b5ab);  // (paving along the ramp's east side, and a cap over the car park beyond its foot, over the ground's hole: hotelHole)
    P.box(21,HB.B1+2.6,HB_RAMP.bot-0.2,6.2,yf(0)+0.3-HB.B1-2.6,0.4,0xc9c5bb);sol(18,HB_RAMP.bot-0.4,24,HB_RAMP.bot,yf(0)+0.3,HB.B1+2.5);
    P.box(21,yf(0)+2.3,HB_RAMP.top,5.6,0.35,0.3,0x2b2d33);for(const s of [-1,1])P.box(21+s*2.75,yf(0),HB_RAMP.top,0.15,2.3,0.15,0x2b2d33);
    signText(K.G,'P  CAR PARK',21,yf(0)+2.38,HB_RAMP.top+0.16,0.045,0xfff0c0,'+z');}
  // B2: the foyer (a ticket desk, posters, the film's name), the corridor to the stairs
  U.box(2.6,HB.B2,-6,1,1.1,3,0x6a3a2a);U.box(2.6,HB.B2+1.1,-6,1.2,0.06,3.2,0xe8d8c0);sol(2.1,-7.5,3.1,-4.5,HB.B2+1.15,HB.B2-0.2);man(3.4,-6,HB.B2,-1,0,'stand',0x8a1f2a);
  for(const v of [-8.6,-4.2])U.box(3.86,HB.B2+0.9,v,0.04,1.4,1,pick([0xd94141,0x2b5d9a,0xe8a03d],r));
  signText(U,'CINEMA',-3.85,HB.B2+2.4,-7,0.06,0xffd890,'+x');signText(U,'NOW SHOWING',0,HB.B2+2.55,-2.12,0.045,0xffd890,'-z');
  signText(U,'THE PEARL OF SUNSET CAY',0,HB.B2+2.2,-2.12,0.035,0xffffff,'-z');for(const u of [-3,-1,1,3])U.box(u,HB.B1-0.48,-6,0.5,0.06,0.5,0xfff0d0);
  {const [x,z]=hbW(0,-6);lamps.push({f:-2,l:[x,HB.B1-0.6,z,9,0.35]});}
  // the cinema: the screen (a film: hotelFilm), rows of seats up the rake (seats you can sit in, people watching), aisle lights
  for(let i=0;i<11;i++){const v=-4.4+i*1.25,y=hbRake(v);U.box(-14,y,v,13.6,0.45,0.55,0x9a1f2a);U.box(-14,y,v+0.35,13.6,0.95,0.12,0x7a1820);sol(-20.8,v-0.3,-7.2,v+0.42,y+0.48,y-0.3);
    const [ax,az]=hbW(-20.5,v),[bx,bz]=hbW(-7.5,v),f=[-HOTEL.s,-HOTEL.c];seats.push({ax,az,bx,bz,y:y+0.47,fx:f[0],fz:f[1]});
    for(let k=0;k<22;k++)if(r()<0.14)man(-20.4+k*0.62,v,y+0.47,0,-1,'sit');
    for(const u of [-21.4,-6.6])U.box(u,y+0.02,v,0.2,0.03,0.08,0xffc860);}
  const scr=new THREE.Mesh(new THREE.PlaneGeometry(16,5),new THREE.MeshBasicMaterial({color:0xffffff}));scr.position.set(-14,HB.B2+3.5,-9.75);
  U.box(-14,HB.B2+0.9,-9.85,17,5.2,0.1,0x111114);HOTEL.film={mesh:scr,cv:null,tex:null,t:0,next:0};
  for(const u of [-23.2,-4.8])for(const v of [-6,0,6])U.box(u,HB.B2+2.6,v,0.08,0.3,0.4,0xff9a50);
  {const [x,z]=hbW(-14,0);lamps.push({f:-2,l:[x,HB.B2+5,z,14,0.2]});}
  const mU=meshOf(U,tunMat,false),mC=meshOf(CB,propMat,false);if(mU)mU.receiveShadow=false;
  HOTEL.BU=[mU,mC,scr].filter(Boolean);return HOTEL.BU;}
const hbW=(u,v)=>[HOTEL.x+u*HOTEL.c+v*HOTEL.s,HOTEL.z-u*HOTEL.s+v*HOTEL.c];
// the film: a sunset over the sea, a ship sailing across, the title coming and going; redrawn while you're in the cinema
function hotelFilm(dt){const F=HOTEL.film;if(!F)return;const [u,v]=htL(player.x,player.z),on=inR(HB_CIN,u,v)&&player.y<HB.B1;if(!on)return;
  F.t+=dt;if(F.t<F.next)return;F.next=F.t+1/12;
  if(!F.cv){F.cv=document.createElement('canvas');F.cv.width=512;F.cv.height=160;F.tex=new THREE.CanvasTexture(F.cv);F.mesh.material.map=F.tex;F.mesh.material.needsUpdate=true;}
  const g=F.cv.getContext('2d'),t=F.t%60,sky=g.createLinearGradient(0,0,0,100);sky.addColorStop(0,'#2b1d4a');sky.addColorStop(0.6,'#e86f5a');sky.addColorStop(1,'#f8c36a');
  g.fillStyle=sky;g.fillRect(0,0,512,100);g.fillStyle='#ffe2a0';g.beginPath();g.arc(256,100-t*0.6,26,0,7);g.fill();
  g.fillStyle='#1d3a5a';g.fillRect(0,96,512,64);g.strokeStyle='rgba(255,210,150,.5)';for(let i=0;i<14;i++){const y=104+i*4,o=(t*20+i*37)%60;g.beginPath();g.moveTo(-60+o,y);for(let x=-60;x<560;x+=30)g.lineTo(x+o,y+Math.sin((x+t*40)/40)*1.5);g.stroke();}
  const sx=((t*9)%640)-60;g.fillStyle='#120c18';g.beginPath();g.moveTo(sx,92);g.lineTo(sx+46,92);g.lineTo(sx+38,100);g.lineTo(sx+6,100);g.fill();g.fillRect(sx+20,56,3,36);
  g.beginPath();g.moveTo(sx+23,58);g.lineTo(sx+42,88);g.lineTo(sx+23,88);g.fill();
  const a=clamp(Math.sin(t/60*Math.PI*2)*2,0,1);if(a>0.01){g.fillStyle='rgba(255,246,234,'+a+')';g.font='bold 26px Georgia';g.textAlign='center';g.fillText('THE PEARL OF SUNSET CAY',256,40);}
  F.tex.needsUpdate=true;}
export {HB,HB_PARK,HB_BAY,HB_CIN,HB_FOY,HB_COR,HB_DOOR,HB_RAMP,inR,hbRampY,hbRake,hbIn,hotelUnder,hbDown,hotelBasement,hbW,hotelFilm};

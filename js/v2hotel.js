/* ---------- world v2: the Sunset Cay Hotel (floors, stairs and a glass lift) ---------- */
import * as THREE from 'three';
import {$,HAIRS,PANTS,R0,SHIRTS,SKINS,clamp,pick,rng,shade} from './util.js';
import {scene} from './renderer.js';
import {facadeMat,glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {leafTree,meshOf} from './world.js';
import {STRUCTS} from './pier.js';
import {oBoxMake} from './collision.js';
import {drawCrowd,makeCrowd,makePed,sitPose,standPose} from './people.js';
import {resortArt,hotelScreens,parasol,daybed} from './resort.js';
import {signText} from './depots.js';
import {airGlassMat} from './airport.js';
import {player} from './player.js';
import {keys} from './input.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {poolAdd,poolBasin,poolMeshes} from './pools.js';
import {setTK_AT} from './flights.js';
import {toast} from './save.js';
import {addSpace} from './v2space.js';
import {RD_EDGES,RD_HW,RD_Y} from './v2roads.js';
import {edgeAt} from './v2town.js';
import {evenLight} from './v2shops.js';
import {hbDown,hbRampY,hotelBasement,hotelFilm,hotelUnder} from './index.js';  // (files loaded later: index.js runs every module in order)
// A resort hotel on the coast road above the cove: the first building with floors. Everything is real geometry in
// the world, built once when you come within HT_BUILD (like the pier): no fades anywhere.
//   - Its own frame: u along the road, v from the sea (-) to the road (+), floor f's top at yf(f) (HY + f·HT_H): 0 the
//     lobby, 1-5 guest floors, 6 the roof terrace. The group is turned by HOTEL.h, so it's built in local coordinates.
//   - Lobby: a glass front with the entrance, reception, sofas, a bar and tables by the glass wall to the pool
//     terrace (loungers, parasols, a pool). Guest floors: a corridor along the middle with numbered doors; the rooms
//     on the sea side (behind the glass you see from outside) are furnished, one on each floor is open. Roof: a
//     terrace with a pool, loungers, a bar, a parapet, the stair hut and the lift.
//   - Stairs: a switchback flight pair in the road side's middle bay from the lobby to the roof (HT_SURF: flat
//     slabs and sloped flights; hotelFloor gives the highest surface at most a step above your feet, so you walk up
//     and down them, and under a floor you stay on yours). The floors above have a hole over the stairs.
//   - The glass lift on the sea side (LIFT): a cabin that really moves up and down its glass shaft with you in it.
//     E at a landing calls it; inside, E opens the floor list (the tickets card); the doors close, it rides, they
//     open. Its doors and the landings' are solid while shut (dynamic boxes), and you're carried on its floor.
//   - Only the floors near you are drawn while you're inside (your floor and one above and below, HOTEL.I[f]); from
//     outside, every floor (you can see into the rooms through the glass). The night lights are your floor's.
// It's a STRUCTS entry (js/pier.js) for its solid boxes (turned: oBoxMake), seats and lights; v2Ground asks
// hotelFloor for its surfaces, v2H levels the ground under it (hotelLevel), the maps draw it.
const HT_W=36,HT_D=20,HT_H=3.5,HT_FC=12,HT_TER=14,HT_BUILD=800,HT_TOP=6,HT_LOW=-2;  // (HT_LOW: two levels under the lobby: the car park, the cinema: js/v2hotelb.js)
const HOTEL=(()=>{const E=RD_EDGES.find(e=>e.name==='Coast Road'&&e.a.id==='s'),p=edgeAt(E,430),nx=-p.nx,nz=-p.nz,off=RD_HW+HT_FC+HT_D/2;
  const h=Math.atan2(p.nx,p.nz);  // (its front, +v, faces the road)
  return {x:p.x+nx*off,z:p.z+nz*off,h,c:Math.cos(h),s:Math.sin(h),HY:p.y+RD_Y+0.03,grp:null,I:[],built:false,cab:null,S:null,fl:0,crowd:null};})();
const yf=f=>HOTEL.HY+f*HT_H;
const htW=(u,v)=>[HOTEL.x+u*HOTEL.c+v*HOTEL.s,HOTEL.z-u*HOTEL.s+v*HOTEL.c];
const htL=(x,z)=>{const dx=x-HOTEL.x,dz=z-HOTEL.z;return [dx*HOTEL.c-dz*HOTEL.s,dx*HOTEL.s+dz*HOTEL.c];};
const htHead=(fu,fv)=>{const x=fu*HOTEL.c+fv*HOTEL.s,z=-fu*HOTEL.s+fv*HOTEL.c;return Math.atan2(-x,-z);};
const W2=HT_W/2,D2=HT_D/2,SLOT=4,HT_PD=1.55;  // (HT_PD: the roof pool's deck, above the roof)
// the stairs (road side, middle bay): flight A up along +v on the left, a landing, flight B back along -v on the right
const ST={u0:-2,u1:2,va:2.6,vb:7.0,vl:D2-0.3};
// the lift: its shaft outside the sea wall, the cabin's floor inside it
const LIFT={u:1.45,v0:-D2-2.9,v1:-D2,cu:1.2,cv0:-D2-2.6,cv1:-D2-0.15,door:0.72};

/* surfaces: [u0, v0, u1, v1, y] flat, or {u0, v0, u1, v1, vb, vt, y0, y1} a flight along v */
const HT_SURF=[];
{const R=(u0,v0,u1,v1,y)=>HT_SURF.push([u0,v0,u1,v1,y]);
  R(-W2-6,-D2-HT_TER,W2+6,-D2,yf(0));R(-W2-6,D2,18.3,D2+HT_FC,yf(0));R(23.7,-D2,31.2,D2+HT_FC,yf(0));R(18.3,-D2,23.7,-3.4,yf(0));R(-W2-6,-D2,-W2,D2,yf(0));  // (the pool terrace, the forecourt either side of the car park's ramp)
  for(let f=0;f<=HT_TOP;f++){R(-W2,-D2,ST.u0,D2,yf(f));R(ST.u1,-D2,W2,D2,yf(f));R(ST.u0,-D2,ST.u1,ST.va,yf(f));}
  // the roof's pool stands on a raised deck (its basin can't go down into the rooms below), steps up to it
  R(2,-7,14,1,yf(HT_TOP)+HT_PD);HT_SURF.push({u0:5.8,v0:1,u1:8.2,v1:3.6,vb:3.6,vt:1,y0:yf(HT_TOP),y1:yf(HT_TOP)+HT_PD});
  for(let f=HT_LOW;f<HT_TOP;f++){const y=yf(f);HT_SURF.push({u0:-1.9,u1:-0.1,v0:ST.va,v1:ST.vb,vb:ST.va,vt:ST.vb,y0:y,y1:y+HT_H/2});
    R(-1.9,ST.vb,1.9,ST.vl,y+HT_H/2);HT_SURF.push({u0:0.1,u1:1.9,v0:ST.va,v1:ST.vb,vb:ST.vb,vt:ST.va,y0:y+HT_H/2,y1:y+HT_H});}}
const surfY=(s,u,v)=>{if(Array.isArray(s))return u>=s[0]&&u<=s[2]&&v>=s[1]&&v<=s[3]?s[4]:null;
  if(u<s.u0||u>s.u1||v<s.v0||v>s.v1)return null;const t=clamp((v-s.vb)/(s.vt-s.vb),0,1);return s.y0+(s.y1-s.y0)*t;};
const inCab=(u,v)=>Math.abs(u)<LIFT.cu&&v>LIFT.cv0&&v<LIFT.cv1;
// the hotel's floor under (x, z) for someone whose feet are at y (or, without y, the ground floor's), or null
function hotelFloor(x,z,y){const dx=x-HOTEL.x,dz=z-HOTEL.z;if(dx*dx+dz*dz>3600)return null;const [u,v]=htL(x,z);
  if(HOTEL.cab&&Math.abs(u)<LIFT.u&&v>LIFT.v0&&v<LIFT.v1)return inCab(u,v)&&(y===undefined||HOTEL.cab.y<=y+0.6)?HOTEL.cab.y:null;
  const lim=y===undefined?yf(0)+0.6:y+0.55;let best=null;
  for(const s of HT_SURF){const h=surfY(s,u,v);if(h!==null&&h<=lim&&(best===null||h>best))best=h;}return best;}
// the ground levelled under the hotel, its terrace and forecourt, banked back to the natural ground over 10 m
function hotelLevel(x,z,h){const dx=x-HOTEL.x,dz=z-HOTEL.z;if(dx*dx+dz*dz>4900)return h;const [u,v]=htL(x,z),y=yf(0)-0.15;
  const e=Math.hypot(Math.max(0,Math.abs(u)-W2-7),Math.max(0,-D2-HT_TER-1-v,v-D2-HT_FC));const lv=h+(y-h)*(1-clamp(e/10,0,1));
  return u>18.6&&u<23.4&&v>17&&v<22.5?Math.min(lv,hbRampY(v)-0.35):lv;}  // (cut down under the car park's ramp's top end: js/v2hotelb.js)
// the ground's 5 m cells left out under the hotel's grounds: its slabs and paving cover them (the grid isn't square to the
// hotel, so the ground cut down along the ramp sloped on into the car park beside and beyond it); the cells partly
// outside reach up to 3.6 m past a cell's middle, so the paving reaches that far: to the road in front
function hotelHole(x0,z0){const x=x0+2.5,z=z0+2.5,dx=x-HOTEL.x,dz=z-HOTEL.z;if(dx*dx+dz*dz>3600)return false;const [u,v]=htL(x,z);
  return u>-W2-6+3.6&&u<31.2-3.6&&v>-D2-HT_TER+3.6&&v<21.8;}
const hotelClear=(x,z)=>{const [u,v]=htL(x,z);return Math.abs(u)>W2+10||v<-D2-HT_TER-4||v>D2+HT_FC+2;};
// indoors (no rain): under its roof
const hotelIndoor=(x,z,y=player.y)=>{const [u,v]=htL(x,z);return Math.abs(u)<W2&&v>-D2-(Math.abs(u)<LIFT.u?2.9:0)&&v<D2&&y<yf(HT_TOP)-0.5||hotelUnder(x,z,y);};  // (or down in its car park or cinema: js/v2hotelb.js)
const hotelFloorOf=y=>clamp(Math.round((y-yf(0))/HT_H),HT_LOW,HT_TOP);
// the ceiling over (x, z) for someone whose feet are at y (the camera stays under it), or null: the underside of
// the lowest floor, landing or flight above their head; in the stairwell's hole at most a little over the floor above
function hotelCeil(x,z,y){const dx=x-HOTEL.x,dz=z-HOTEL.z;if(dx*dx+dz*dz>3600)return null;const [u,v]=htL(x,z);
  if((Math.abs(u)>W2+0.5||v<-D2-3||v>D2+0.5)&&!hotelUnder(x,z,y)||y>yf(HT_TOP)-0.5)return null;
  const head=y+1.7,fl=clamp(Math.floor((y-yf(0)+0.3)/HT_H),HT_LOW,HT_TOP-1);let c=Math.max(head+1,yf(fl+1)-0.35);
  for(const s of HT_SURF){const h=surfY(s,u,v);if(h!==null&&h-0.35>head&&h-0.35<c)c=h-0.35;}return c;}

/* building it */
const HCOL=0xf3ead8,HACC=0xe8826a,HWOOD=0x8a6440,HCARPET=0x4f6680,HDARK=0x3e444c;
function hotelBuild(){
  const P=new GB(),B=new GB(),G=new GB(),GL=new GB(),PL=new GB(),PW=new GB(),I=[...Array(HT_TOP-HT_LOW)].map(()=>new GB()),r=rng(90210),boxes=[],lamps=[],seats=[],ppl=[];
  const sol=(u0,v0,u1,v1,top,bot)=>{const [x,z]=htW((u0+u1)/2,(v0+v1)/2);boxes.push(oBoxMake(x,z,HOTEL.h,Math.abs(u1-u0)/2,Math.abs(v1-v0)/2,top,bot));};
  const lamp=(u,y,v,reach,str,f)=>{const [x,z]=htW(u,v);lamps.push({f,l:[x,y,z,reach,str]});};
  const seatAt=(u,v,y,fu,fv,f,lounge)=>{const [ax,az]=htW(u-fv*0.25,v+fu*0.25),[bx,bz]=htW(u+fv*0.25,v-fu*0.25),[x,z]=[fu*HOTEL.c+fv*HOTEL.s,-fu*HOTEL.s+fv*HOTEL.c];seats.push({ax,az,bx,bz,y,fx:x,fz:z,lounge:lounge?{back:.3,drop:.05}:undefined});};
  // an inside face on I (lit mostly as if facing up, so rooms are evenly lit), a centimetre off its wall
  const face=(g,a,b,ya,yb,n,c)=>{a=[a[0]+n[0]*0.012,a[1]+n[1]*0.012];b=[b[0]+n[0]*0.012,b[1]+n[1]*0.012];let p=a,q=b;if(-(q[1]-p[1])*n[0]+(q[0]-p[0])*n[1]<0)[p,q]=[q,p];
    g.quad([[p[0],ya,p[1]],[q[0],ya,q[1]],[q[0],yb,q[1]],[p[0],yb,p[1]]],[n[0]*0.45,0.89,n[1]*0.45],c);};
  const flat=(g,u0,v0,u1,v1,y,col,down)=>{const q=[[u0,y,v0],[u1,y,v0],[u1,y,v1],[u0,y,v1]];g.quad(down?q:q.reverse(),[0,1,0],col);};  // (down: seen from below, lit as if facing up)
  const man=(u,v,y,fu,fv,pose,uni,height,lounge)=>ppl.push({u,v,y,fu,fv,pose,uni,height,lounge});
  // the slabs, their edges, the ground floor's slab and the terrace and forecourt paving
  // (the terrace's paving round the lift's shaft, which goes on down; the forecourt's either side of the car park's ramp)
  P.box(-12.8,yf(0)-0.4,-D2-HT_TER/2,22.4,0.4,HT_TER,0xe2d6c0);P.box(12.8,yf(0)-0.4,-D2-HT_TER/2,22.4,0.4,HT_TER,0xe2d6c0);P.box(0,yf(0)-0.4,-D2-HT_TER/2-1.45,3.2,0.4,HT_TER-2.9,0xe2d6c0);
  P.box(-2.85,yf(0)-0.4,D2+HT_FC/2,42.3,0.4,HT_FC,0xb9b5ab);P.box(-W2-3,yf(0)-0.4,0,6,0.4,HT_D,0xb9b5ab);  // (and beside the west wall)
  for(let f=0;f<=HT_TOP;f++){const y=yf(f)-(f?0.3:0.4);for(const [u0,u1,v0,v1] of [[-W2,ST.u0,-D2,D2],[ST.u1,W2,-D2,D2],[ST.u0,ST.u1,-D2,ST.va]]){
      P.box((u0+u1)/2,y,(v0+v1)/2,u1-u0,f?0.3:0.4,v1-v0,f?0xf4f1ea:0xd8d2c4);if(f&&f<HT_TOP)flat(I[f-1-HT_LOW],u0+0.01,v0+0.01,u1-0.01,v1-0.01,y-0.01,0xf4f1ea,true);
      sol(u0,v0,u1,v1,y+(f?0.3:0.4),y);}
    if(f){P.box(0,y,-D2-0.1,HT_W+0.2,0.3,0.2,0xf4f1ea);P.box(0,y,D2+0.1,HT_W+0.2,0.3,0.2,0xf4f1ea);for(const s of [-1,1])P.box(s*(W2+0.1),y,0,0.2,0.3,HT_D+0.4,0xf4f1ea);}}
  // outside walls, floor by floor: the road side and ends in plaster with windows (B: facade), the sea side glass
  for(let f=0;f<HT_TOP;f++){const y=yf(f),hh=HT_H-0.3,g=I[f-HT_LOW];
    for(const s of [-1,1]){B.box(s*(W2-0.15),y,0,0.3,hh,HT_D,HCOL,'classic');face(g,[s*(W2-0.3),-D2],[s*(W2-0.3),D2],y,y+hh,[-s,0],0xf1ebdf);sol(s*W2-0.3*s,-D2,s*W2,D2,y+HT_H,y-0.1);}
    if(f>0){B.box(0,y,D2-0.15,HT_W-0.6,hh,0.3,HCOL,'classic');face(g,[-W2,D2-0.3],[W2,D2-0.3],y,y+hh,[0,-1],0xf1ebdf);sol(-W2,D2-0.3,W2,D2,y+HT_H,y-0.1);}
    else{// the lobby's glass front, the entrance in it, a canopy and the name over it
      const gap=[-8.2,-5.8];for(const [a,b] of [[-W2+0.3,gap[0]],[gap[1],W2-0.3]]){GL.box((a+b)/2,y,D2-0.1,b-a,hh,0.05,0xcfe6f0);sol(a,D2-0.2,b,D2,y+HT_H,y-0.1);
        for(let u=a;u<=b+0.01;u+=(b-a)/Math.max(1,Math.round((b-a)/3)))P.box(u,y,D2-0.1,0.12,hh,0.12,HDARK);}
      P.box(-7,y+3.0,D2+2,4.4,0.2,4,0xf4f1ea);for(const s of [-1,1])P.box(-7+s*2,y,D2+3.8,0.15,3.0,0.15,HDARK);G.box(-7,y+2.96,D2+2,3.8,0.04,3.4,0xfff4e0);
      lamp(-7,y+2.9,D2+2,8,0.5,0);}
    // the sea side: glass, mullions at each room's wall, the lift's door; in the lobby a door to the terrace
    const seaGap=f===0?[[-0.75,0.75],[8,10]]:[[-0.75,0.75]];let a=-W2+0.3;
    for(const [g0,g1] of [...seaGap,[W2-0.3,W2-0.3]]){if(g0-a>0.05){GL.box((a+g0)/2,y,-D2+0.1,g0-a,hh,0.05,0xcfe6f0);sol(a,-D2,g0,-D2+0.2,y+HT_H,y-0.1);}a=g1;}
    for(let u=-W2+SLOT;u<W2;u+=SLOT)P.box(u,y,-D2+0.1,0.14,hh,0.16,0xf4f1ea);
    P.box(0,y+2.3,-D2+0.1,1.5,hh-2.3,0.2,0xf4f1ea);if(f===0)P.box(9,y+2.5,-D2+0.1,2,hh-2.5,0.2,0xf4f1ea);}
  if(resortArt)hotelScreens(P,G,GL,yf(0),HT_H,HT_TOP);
  // the roof: a parapet with a gap for the lift, the stair hut, a pool, loungers, a bar; the name in lights
  {const y=yf(HT_TOP);
    for(const [u0,v0,u1,v1] of [[-W2,D2-0.25,W2,D2],[-W2,-D2,-0.75,-D2+0.25],[0.75,-D2,W2,-D2+0.25],[-W2,-D2,-W2+0.25,D2],[W2-0.25,-D2,W2,D2]]){P.box((u0+u1)/2,y,(v0+v1)/2,u1-u0,1.1,v1-v0,HCOL);sol(u0,v0,u1,v1,y+1.1,y-0.1);}
    for(const s of [-1,1])P.box(s*2.1,y,(ST.va+D2)/2,0.2,3,D2-ST.va,HCOL);P.box(0,y+3,(ST.va+D2)/2,4.6,0.2,D2-ST.va+0.3,0xf4f1ea);flat(P,-2,ST.va,2,D2,y+2.99,0xf4f1ea,true);  // (the stair hut: open toward the middle)
    for(const s of [-1,1])sol(s*2-0.15,ST.va,s*2+0.15,D2,y+3,y-0.1);
    const pu=8,pv=-3,pw=10,pd=6,yd=y+HT_PD;P.box(pu,y,pv,12,HT_PD,8,0xb89a74);P.box(pu,yd-0.04,pv,12.2,0.06,8.2,0xf4f1ea);sol(2,-7,14,1,yd,y-0.1);
    {const [x,z]=htW(pu,pv);poolAdd({x,z,h:HOTEL.h,hu:pw/2,hv:pd/2,top:yd+0.03,depth:1.45,cut:0.12});poolBasin(PL,PW,pu,pv,pw/2,pd/2,yd+0.03,1.45);}  // (a raised deck with the pool in it, one you can swim in: js/pools.js)
    for(let i=0;i<8;i++){const t=(i+1)/8;P.box(7,y,1+2.6*(1-(i+0.5)/8),2.4,HT_PD*t,2.6/8+0.01,0xb89a74);}  // (the steps up)
    for(const [u0,v0,u1,v1] of [[2,-7,14,-6.95],[2,-7,2.05,1],[13.95,-7,14,1],[2,0.95,5.8,1],[8.2,0.95,14,1]]){GL.box((u0+u1)/2,yd,(v0+v1)/2,u1-u0,1.0,v1-v0,0xcfe6f0);sol(u0,v0,u1,v1,yd+1.0,yd-0.1);}
    for(let i=0;i<4;i++){const u=-14+i*3.2,v=-6;
      if(resortArt)daybed(P,u,y+.35,v,-1,HACC);
      else{P.box(u,y,v,0.8,0.35,1.9,0xf4f1ea);P.box(u,y+0.35,v-0.75,0.8,0.4,0.4,HACC);}
      sol(u-0.4,v-0.95,u+0.4,v+0.95,y+0.4,y-0.1);
      if(i<2)man(u,v+0.2,y+0.35,0,1,'sit',null,.35,.2);else seatAt(u,v+0.3,y+0.4,0,1,HT_TOP,true);}
    P.box(-12,y,4.5,5,1.1,0.8,HWOOD);P.box(-12,y+1.1,4.5,5.2,0.06,1,0xf4f1ea);sol(-14.5,4.1,-9.5,4.9,y+1.15,y-0.1);man(-12,5.5,y,0,-1,'stand',HACC);
    if(resortArt)parasol(P,-16,y+2.32,1,1.6,HACC,0);
    else for(const s of [-1,1]){P.cyl(-16+s*0.2,y,1,0.05,2.4,HDARK,6);P.cyl(-16,y+2.4,1,1.6,0.08,HACC,10,0.2);}
    for(const s of [-1,1])P.box(0,y+1.1,s*(D2-0.12),10.8,1.1,0.1,0x2b2d33);  // (the name's backing boards, so from the roof it isn't backwards)
    signText(G,'SUNSET CAY HOTEL',0,y+1.25,D2+0.05,0.16,0xffe8c8,'+z');signText(G,'SUNSET CAY HOTEL',0,y+1.25,-D2-0.05,0.16,0xffe8c8,'-z');
    lamp(0,y+3,-4,12,0.4,HT_TOP);lamp(-12,y+3,3,10,0.4,HT_TOP);}
  // the stairs, floor by floor (on that floor's indoor mesh): steps, the landing, walls and the divider
  for(let f=HT_LOW;f<HT_TOP;f++){const g=I[f-HT_LOW],y=yf(f),n=10,dv=(ST.vb-ST.va)/n,dh=HT_H/2/n,sc=0xd8cfc0;
    for(let i=0;i<n;i++){g.box(-1,y+dh*(i+1)-0.35,ST.va+dv*(i+0.5),1.8,0.35,dv+0.01,shade(sc,i&1?1:0.94));g.box(1,y+HT_H/2+dh*(i+1)-0.35,ST.vb-dv*(i+0.5),1.8,0.35,dv+0.01,shade(sc,i&1?0.94:1));}
    g.box(0,y+HT_H/2-0.3,(ST.vb+ST.vl)/2,3.8,0.3,ST.vl-ST.vb,sc);
    g.box(0,y,(ST.va+ST.vb)/2,0.2,HT_H,ST.vb-ST.va,0xe6ded0);sol(-0.1,ST.va,0.1,ST.vb,y+HT_H,y-0.1);
    for(const s of [-1,1]){g.box(s*2,y,(1.2+D2)/2,0.15,HT_H-0.3,D2-1.2,0xe6ded0);sol(s*2-0.08,1.2,s*2+0.08,D2,y+HT_H,y-0.1);}
    lamp(0,y+HT_H-0.4,4.8,6,0.3,f);G.box(0,y+HT_H-0.35,4.8,0.8,0.04,0.3,0xfff4e0);}
  sol(-1.9,ST.vb,1.9,ST.vl,yf(HT_LOW)+1.6,yf(HT_LOW)-0.1);sol(0.1,ST.va,1.9,ST.vb,yf(HT_LOW)+1.6,yf(HT_LOW)-0.1);  // (nobody walks under the lowest landing and flight)
  // the lobby
  {const g=I[-HT_LOW],y=yf(0);for(const [u0,v0,u1,v1] of [[-W2+0.3,-D2+0.2,ST.u0,D2-0.2],[ST.u1,-D2+0.2,W2-0.3,D2-0.2],[ST.u0,-D2+0.2,ST.u1,ST.va]])flat(g,u0,v0,u1,v1,y+0.01,0xe6dccb);  // (its ceiling is floor 1's underside; the stairs go down in the middle bay)
    for(let u=-15;u<=15;u+=5)for(let v=-6;v<=6;v+=6){G.box(u,y+HT_H-0.35,v,1.2,0.04,1.2,0xfff4e0);if(v===0)lamp(u,y+HT_H-0.5,v,9,0.3,0);}
    // reception: a long desk, two clerks, a sign behind
    g.box(10,y,5,7,1.1,1,HWOOD);g.box(10,y+1.1,5,7.2,0.06,1.2,0xf4f1ea);sol(6.5,4.5,13.5,5.5,y+1.15,y-0.1);for(const u of [8.5,11.5])man(u,3.9,y,0,1,'stand',HACC);
    g.box(10,y+1.6,1.4,6,1.2,0.1,HACC);signText(G,'RECEPTION',10,y+1.85,1.47,0.09,0xfff4dc,'+z');
    // sofas round a low table, plants
    for(const [u,v,fu,fv] of [[3,-1.5,0,1],[3,3.5,0,-1]]){g.box(u,y,v,3,0.45,0.9,HACC);g.box(u,y+0.45,v-fv*0.35,3,0.5,0.2,shade(HACC,0.85));sol(u-1.5,v-0.45,u+1.5,v+0.45,y+0.5,y-0.1);
      seatAt(u-0.7,v,y+0.47,fu,fv,0);man(u+0.7,v,y+0.47,fu,fv,'sit');}
    g.box(3,y,1,1.6,0.4,1.2,HWOOD);sol(2.2,0.4,3.8,1.6,y+0.4,y-0.1);
    g.box(3.2,y+0.4,1,0.42,0.02,0.3,0xeeeae0);g.box(3.2,y+0.42,0.92,0.36,0.004,0.08,0x55585e);  // (today's paper on the table: js/v2things.js)
    // the guest computer: a desk by the east wall, a screen, a chair (js/v2things.js)
    g.box(14.8,y,-3,0.7,0.75,1.4,HWOOD);g.box(15.0,y+0.75,-3,0.06,0.5,0.75,HDARK);G.box(14.96,y+0.8,-3,0.02,0.4,0.66,0x9fe8ff);g.box(15.0,y+0.75,-3,0.2,0.04,0.3,HDARK);
    g.box(13.8,y+0.42,-3,0.45,0.06,0.45,HACC);g.box(13.58,y+0.42,-3,0.06,0.5,0.45,HACC);sol(14.45,-3.7,15.15,-2.3,y+0.8,y-0.1);
    for(const [u,v] of [[-3.5,8.5],[5.5,8.5],[16.5,8.5],[16.5,-8.5]]){g.cyl(u,y,v,0.35,0.6,0xb5553a,8,0.28);leafTree(g,u,y+0.4,v,0.45,0x4f8a3a);sol(u-0.35,v-0.35,u+0.35,v+0.35,y+1.5,y-0.1);}
    // the bar and its tables by the glass wall to the sea
    g.box(-16.8,y,-2,1,1.1,9,HWOOD);g.box(-16.8,y+1.1,-2,1.2,0.06,9.2,0xf4f1ea);sol(-17.3,-6.5,-16.3,2.5,y+1.15,y-0.1);man(-17.6,-2,y,1,0,'stand',HACC);
    for(let v=-6;v<=2;v+=0.8)g.box(-17.7,y+1.4+((v*7|0)%2)*0.5,v,0.3,0.3,0.12,pick([0x3fae6a,0xf2b33d,0xe8483c,0x8a5cd6],r));
    for(const [u,v] of [[-13,-7],[-9,-7],[-13,-3],[-9,-3],[-5.5,-7]]){g.cyl(u,y,v,0.07,0.74,HDARK,6);g.cyl(u,y+0.74,v,0.5,0.04,0xf4f1ea,10);sol(u-0.5,v-0.5,u+0.5,v+0.5,y+0.78,y-0.1);
      for(const s of [-1,1]){const cu=u+s*0.85;g.box(cu,y+0.42,v,0.45,0.06,0.45,HACC);g.box(cu+s*0.2,y+0.42,v,0.06,0.5,0.45,HACC);if(r()<0.5)man(cu,v,y+0.47,-s,0,'sit');else seatAt(cu,v,y+0.47,-s,0,0);}}
    G.box(0,y+2.7,-D2+0.35,1.6,0.25,0.04,0xfff4dc);}
  // the guest floors: a corridor with numbered doors; furnished rooms on the sea side, one open on each floor
  for(let f=1;f<HT_TOP;f++){const g=I[f-HT_LOW],y=yf(f),hh=HT_H-0.3,cw=1.2,open=-1;  // (open: the slot of the room left open, next to the lift)
    flat(g,-W2+0.3,-cw,W2-0.3,cw,y+0.01,HCARPET);
    for(const s of [-1,1]){const v=s*cw;
      for(const [a,b] of [[-W2+0.3,-2],[2,W2-0.3]]){const doorOpen=s<0&&a<0;
        if(doorOpen){face(g,[a,v],[-5.4,v],y,y+hh,[0,-s],0xece4d4);face(g,[-4.4,v],[b,v],y,y+hh,[0,-s],0xece4d4);face(g,[-5.4,v],[-4.4,v],y+2.2,y+hh,[0,-s],0xece4d4);
          g.box(-4.9,y+2.2,v+s*0.06,1,hh-2.2,0.12,0xece4d4);sol(a,v-0.06,-5.4,v+0.06,y+HT_H,y-0.1);sol(-4.4,v-0.06,b,v+0.06,y+HT_H,y-0.1);}
        else{face(g,[a,v],[b,v],y,y+hh,[0,-s],0xece4d4);sol(a,v-0.06,b,v+0.06,y+HT_H,y-0.1);}}
      for(let k=0;k<9;k++){if(k===4)continue;const uc=-W2+SLOT*(k+0.5)-0.8;if(s<0&&k===3)continue;
        g.box(uc,y,v-s*0.02,0.95,2.15,0.06,HWOOD);G.box(uc+0.75,y+1.5,v-s*0.06,0.22,0.14,0.02,0xfff4dc);}}
    for(let u=-16;u<=16;u+=4){G.box(u,y+hh-0.04,0,0.6,0.04,0.6,0xfff4e0);}lamp(-8,y+hh-0.2,0,7,0.3,f);lamp(8,y+hh-0.2,0,7,0.3,f);
    // the lift lobby on the sea side: open to the corridor, a number on the wall
    flat(g,-2,-D2+0.2,2,-cw,y+0.012,0xe6dccb);for(const s of [-1,1]){face(g,[s*2,-D2],[s*2,-cw],y,y+hh,[-s,0],0xece4d4);sol(s*2-0.07,-D2,s*2+0.07,-cw,y+HT_H,y-0.1);}
    signText(G,String(f),1.4,y+1.7,-D2+0.35,0.12,0xfff4dc,'+z');
    // the sea-side rooms behind the glass
    for(let k=0;k<9;k++){if(k===4)continue;const u0=-W2+SLOT*k,u1=u0+SLOT,uc=(u0+u1)/2,rc=pick([0xe9e4d8,0xdfe7e4,0xeee3d3],r);
      flat(g,u0+0.07,-D2+0.2,u1-0.07,-cw-0.06,y+0.01,pick([0xb08a5e,0x9a7a5a,0xc8b89a],r));
      for(const s of [-1,1])if(!(k===0&&s<0)&&!(k===8&&s>0))g.box(s<0?u0:u1,y,(-D2-cw)/2,0.12,hh,D2-cw-0.2,rc);
      // a bathroom by the door, the bed against the side wall facing the sea, a desk, an armchair by the window
      g.box(uc+1,y,-cw-1.3,1.9,hh,2.4,0xf4f1ea);
      g.box(u0+1.1,y,-6.3,2.0,0.55,1.7,0xf4f1ea);g.box(u0+0.2,y,-6.3,0.12,1.2,1.9,HWOOD);g.box(u0+1.1,y+0.55,-6.3,1.9,0.06,1.6,pick([HACC,0x2f8f83,0x3f7fd9],r));
      g.box(u0+0.4,y,-7.6,0.45,0.5,0.4,HWOOD);G.box(u0+0.4,y+0.6,-7.6,0.2,0.25,0.2,0xfff0c8);
      g.box(u1-0.4,y,-4.6,0.6,0.75,1.4,HWOOD);g.box(u1-0.9,y+0.42,-4.6,0.45,0.06,0.45,HDARK);
      g.box(uc+0.8,y,-D2+1.2,0.8,0.42,0.8,0x6b7f9a);g.box(uc+0.8,y+0.42,-D2+1.55,0.8,0.45,0.12,0x6b7f9a);
      if(k===3){sol(u0,-D2,u0+0.06,-cw,y+HT_H,y-0.1);sol(u1-0.06,-D2,u1,-cw,y+HT_H,y-0.1);sol(uc+0.05,-cw-2.5,uc+1.95,-cw-0.1,y+HT_H,y-0.1);
        sol(u0+0.1,-7.2,u0+2.1,-5.4,y+0.6,y-0.1);sol(u1-0.7,-5.3,u1-0.1,-3.9,y+0.8,y-0.1);seatAt(u0+1.1,-5.75,y+0.6,0,1,f);seatAt(uc+0.8,-D2+1.2,y+0.44,0,-1,f);}
      if(f%2&&k===6)man(u0+1.1,-5.7,y+0.6,0,1,'sit',null,.6);}}
  // the pool terrace
  {const y=yf(0),tv=-D2-HT_TER/2;
    const pu=10,pv=tv-1.5,pw=12,pd=6;P.box(pu,y-0.3,pv,pw+0.8,0.33,pd+0.8,0xf4f1ea);{const [x,z]=htW(pu,pv);poolAdd({x,z,h:HOTEL.h,hu:pw/2,hv:pd/2,top:y+0.03,depth:1.7,cut:0.3});poolBasin(PL,PW,pu,pv,pw/2,pd/2,y+0.03,1.7);}  // (sunk into the terrace: js/pools.js)
    for(let i=0;i<5;i++){const u=-15+i*3.4,v=tv-1;
      if(resortArt)daybed(P,u,y+.35,v,-1,HACC);
      else{P.box(u,y,v,0.8,0.35,1.9,0xf4f1ea);P.box(u,y+0.35,v-0.75,0.8,0.4,0.4,HACC);}
      sol(u-0.4,v-0.95,u+0.4,v+0.95,y+0.4,y-0.1);
      if(i%2)man(u,v+0.2,y+0.35,0,1,'sit',null,.35,.2);else seatAt(u,v+0.3,y+0.4,0,1,0,true);if(i%2===0){
        if(resortArt)parasol(P,u+1.3,y+2.32,v,1.5,HACC,i%4?0:1);
        else{P.cyl(u+1.3,y,v,0.05,2.4,HDARK,6);P.cyl(u+1.3,y+2.4,v,1.5,0.08,i%4?0xf4f1ea:HACC,10,0.15);}}}
    for(const s of [-1,1]){P.box(s*(W2+5.8),y,tv,0.2,1,HT_TER,0xf4f1ea);sol(s*(W2+5.8)-0.1,-D2-HT_TER,s*(W2+5.8)+0.1,-D2,y+1,y-0.1);}
    P.box(0,y,-D2-HT_TER+0.1,HT_W+11.8,1,0.2,0xf4f1ea);sol(-W2-6,-D2-HT_TER,W2+6,-D2-HT_TER+0.2,y+1,y-0.1);
    for(const u of [-18,0,18])lamp(u,y+3,tv,10,0.35,0);}
  // the forecourt: bollards, lamps, a sign
  {const y=yf(0);for(let u=-W2-2;u<=W2+2;u+=6){if(Math.abs(u+7)<4)continue;P.cyl(u,y,D2+HT_FC-1,0.14,0.8,HDARK,8);sol(u-0.15,D2+HT_FC-1.15,u+0.15,D2+HT_FC-0.85,y+0.9,y-0.1);}
    P.box(W2-2,y,D2+HT_FC-1.5,5,1.4,0.4,HACC);signText(G,'SUNSET CAY HOTEL',W2-2,y+0.75,D2+HT_FC-1.28,0.07,0xfff4dc,'+z');}
  // the lift's glass shaft (and its posts, the machine room on top)
  {const y0=yf(HT_LOW)-0.4,y1=yf(HT_TOP)+3.2,hh=y1-y0;
    GL.box(0,y0,LIFT.v0+0.03,2*LIFT.u,hh,0.05,0xcfe6f0);for(const s of [-1,1])GL.box(s*(LIFT.u-0.03),y0,(LIFT.v0+LIFT.v1)/2,0.05,hh,LIFT.v1-LIFT.v0,0xcfe6f0);
    for(const s of [-1,1])for(const v of [LIFT.v0,LIFT.v1-0.1])P.box(s*LIFT.u,y0,v,0.16,hh,0.16,0xf4f1ea);P.box(0,y1,(LIFT.v0+LIFT.v1)/2,2*LIFT.u+0.3,0.8,LIFT.v1-LIFT.v0+0.3,HCOL);
    for(let f=HT_LOW;f<=HT_TOP;f++)P.box(0,yf(f)-0.3,(LIFT.v0+LIFT.v1)/2,2*LIFT.u,0.08,0.4,0xf4f1ea);
    sol(-LIFT.u,LIFT.v0,LIFT.u,LIFT.v0+0.15,y1,y0);for(const s of [-1,1])sol(s*LIFT.u-0.15*s,LIFT.v0,s*LIFT.u,LIFT.v1,y1,y0);}
  // the group: turned like the hotel; each guest floor's insides a mesh of its own (no shadows on them)
  const bm=hotelBasement({P,G,boxes,lamps,seats,ppl,sol,man});  // (the car park and the cinema underneath, and the ramp down: js/v2hotelb.js)
  const grp=new THREE.Group();grp.position.set(HOTEL.x,0,HOTEL.z);grp.rotation.y=HOTEL.h;
  for(const m of [meshOf(P,propMat,true),meshOf(B,facadeMat,true),meshOf(G,glowMat,false)])if(m)grp.add(m);
  {const m=meshOf(GL,airGlassMat,false);if(m){m.renderOrder=3;grp.add(m);}}
  for(const m of poolMeshes(PL,PW,meshOf))grp.add(m);  // (the pools' basins and water)
  for(const m of bm)grp.add(m);
  HOTEL.I=I.map(g=>{evenLight(g);const m=meshOf(g,propMat,true);if(m){m.receiveShadow=false;grp.add(m);}return m;});
  // the cabin: floor, frame, glass, a lit ceiling, the door leaves (moved as it opens), a panel
  {const C=new GB(),CG=new GB(),CL=new GB(),cu=LIFT.cu,v0=LIFT.cv0,v1=LIFT.cv1,cm=(v0+v1)/2;
    C.box(0,-0.15,cm,2*cu,0.15,v1-v0,0x9aa0a8);C.box(0,2.5,cm,2*cu,0.2,v1-v0,0xd8dce0);CL.box(0,2.48,cm,1.6,0.03,1.6,0xfff4e0);
    for(const s of [-1,1])for(const v of [v0,v1-0.06])C.box(s*(cu-0.03),0,v,0.06,2.5,0.06,0xd8dce0);C.box(0,0.95,v0+0.05,2*cu,0.05,0.05,0xd8dce0);
    CG.box(0,0,v0+0.02,2*cu,2.5,0.03,0xcfe6f0);for(const s of [-1,1])CG.box(s*(cu-0.02),0,cm,0.03,2.5,v1-v0,0xcfe6f0);
    C.box(cu-0.3,1.0,v1-0.35,0.25,0.5,0.05,HDARK);CL.box(cu-0.3,1.1,v1-0.38,0.12,0.3,0.02,0xfff4dc);
    const cab=new THREE.Group();for(const m of [meshOf(C,propMat,true),meshOf(CL,glowMat,false)])if(m)cab.add(m);{const m=meshOf(CG,airGlassMat,false);if(m){m.renderOrder=3;cab.add(m);}}
    const leafG=new THREE.BoxGeometry(LIFT.door,2.2,0.05);leafG.translate(0,1.1,0);const leafM=new THREE.MeshLambertMaterial({color:0xc9ced6});
    const leaves=[0,1].map(()=>{const m=new THREE.Mesh(leafG,leafM);cab.add(m);return m;});grp.add(cab);
    const land=new THREE.InstancedMesh(leafG,leafM,2*(HT_TOP-HT_LOW+1));grp.add(land);
    HOTEL.cab={y:yf(0),f:0,to:0,state:'idle',door:1,vel:0,grp:cab,leaves,land};}
  scene.add(grp);HOTEL.grp=grp;
  HOTEL.static=boxes;HOTEL.lamps=lamps;HOTEL.ppl=ppl;
  HOTEL.S={raised:[],boxes:boxes.slice(),lamps:[],seats,built:true,near:(x,z)=>Math.hypot(x-HOTEL.x,z-HOTEL.z)<60};STRUCTS.push(HOTEL.S);
  HOTEL.built=true;liftPose();}

/* the lift */
function liftPose(){const C=HOTEL.cab,cu=LIFT.door;C.grp.position.y=C.y;
  C.leaves.forEach((m,i)=>{const s=i?1:-1;m.position.set(s*(cu/2+C.door*cu*0.95),0,LIFT.cv1-0.04);});
  const M=new THREE.Matrix4();for(let f=HT_LOW;f<=HT_TOP;f++)for(let i=0;i<2;i++){const s=i?1:-1,o=C.f===f&&C.state!=='moving'?C.door:0;M.makeTranslation(s*(cu/2+o*cu*0.95),yf(f),-D2+0.06);C.land.setMatrixAt((f-HT_LOW)*2+i,M);}
  C.land.instanceMatrix.needsUpdate=true;}
// call it to floor f (or, from inside, send it there)
function liftGo(f){const C=HOTEL.cab;if(!C)return;
  if(C.state==='idle'&&C.f===f){C.state='opening';return;}
  C.to=f;if(C.state==='idle'||C.state==='opening')C.state='closing';}
const playerInCab=()=>{if(!HOTEL.cab||player.car)return false;const [u,v]=htL(player.x,player.z);return inCab(u,v)&&Math.abs(player.y-HOTEL.cab.y)<1;};
function liftStep(dt){const C=HOTEL.cab;
  if(C.state==='closing'){C.door=Math.max(0,C.door-dt/1.3);if(C.door===0)C.state=C.to===C.f?'opening':'moving';}
  else if(C.state==='opening'){C.door=Math.min(1,C.door+dt/1.3);if(C.door===1){C.state='idle';C.t=0;}}
  else if(C.state==='moving'){const ty=yf(C.to),d=ty-C.y,vmax=Math.min(2,Math.sqrt(2*0.9*Math.abs(d)));C.vel+=clamp(Math.sign(d)*vmax-C.vel,-1.2*dt,1.2*dt);
    const ride=playerInCab();C.y+=C.vel*dt;if(Math.abs(ty-C.y)<0.01||Math.sign(ty-C.y)!==Math.sign(d)){C.y=ty;C.vel=0;C.f=C.to;C.state='opening';}
    if(ride){player.y=C.y;player.vy=0;}}
  if(playerInCab()&&C.state==='moving'){player.y=C.y;player.vy=0;}
  // the doors are solid while they're not open: the cabin's, and each landing's unless the cabin stands open there
  const dyn=[],[cx,cz]=htW(0,LIFT.cv1),open=C.state!=='moving'&&C.door>0.8;
  if(!open)dyn.push(oBoxMake(...htW(0,LIFT.cv1-0.02),HOTEL.h,LIFT.cu,0.08,C.y+2.5,C.y-0.2));
  for(let f=HT_LOW;f<=HT_TOP;f++)if(!(open&&C.f===f))dyn.push(oBoxMake(...htW(0,-D2+0.08),HOTEL.h,0.8,0.1,yf(f)+2.3,yf(f)-0.1));
  HOTEL.S.boxes=HOTEL.static.concat(dyn);liftPose();}
// standing at a landing's doors, or in the cabin
function liftHint(tap){if(!HOTEL.built||player.car)return null;const [u,v]=htL(player.x,player.z);if(Math.abs(u)>3||v<LIFT.v0||v>-D2+3)return null;
  if(playerInCab())return HOTEL.cab.state==='moving'?null:tap+' to choose a floor';
  if(v>-D2-0.1&&Math.abs(u)<1.6){const f=hotelFloorOf(player.y);if(Math.abs(player.y-yf(f))>0.6)return null;
    const C=HOTEL.cab;return C.f===f&&C.state!=='moving'&&C.door>0.5?null:tap+' to call the lift';}
  return null;}
const FLOOR_NAMES=['Cinema','Car park','Lobby and pool terrace','Floor 1','Floor 2','Floor 3','Floor 4','Floor 5','Roof terrace'];
function liftUse(){if(!liftHint('x'))return false;
  if(playerInCab()){showLift();return true;}
  liftGo(hotelFloorOf(player.y));toast('The lift is on its way');return true;}
function showLift(){setTK_AT('lift');const el=$('tickets');el.classList.remove('hidden');el.querySelector('h2').textContent='Lift';
  if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  $('tkNote').textContent='Sunset Cay Hotel. You\'re at the '+FLOOR_NAMES[HOTEL.cab.f-HT_LOW].toLowerCase()+'. Where to?';const rows=$('tkRows');rows.innerHTML='';
  FLOOR_NAMES.forEach((name,i)=>{const f=i+HT_LOW,b=document.createElement('button');b.className='tkrow';b.disabled=f===HOTEL.cab.f;
    b.innerHTML='<span class="tkn">'+(i+1)+'</span><span><b>'+name+'</b><small>'+['Tonight\'s film, two floors down','The underground car park','Reception, the bar, the pool','Guest rooms 101–117','Guest rooms 201–217','Guest rooms 301–317','Guest rooms 401–417','Guest rooms 501–517','The rooftop pool and bar'][i]+'</small></span><span class="tkt">'+(f===HOTEL.cab.f?'you\'re here':'')+'</span>';
    b.addEventListener('click',()=>{$('tickets').classList.add('hidden');setTK_AT(null);el.querySelector('h2').textContent='Where to?';liftGo(f);});rows.appendChild(b);});}

/* every frame: build it when near, the lift, which floors are drawn, the lights, the people */
function updateHotel(dt){const dx=player.x-HOTEL.x,dz=player.z-HOTEL.z,d=Math.hypot(dx,dz);
  if(!HOTEL.built){if(d<HT_BUILD)hotelBuild();else return;}
  HOTEL.grp.visible=d<1600;if(!HOTEL.grp.visible)return;
  liftStep(dt);
  const inside=!player.car&&(hotelIndoor(player.x,player.z)||playerInCab())||hotelUnder(player.x,player.z,player.y),fp=playerInCab()?hotelFloorOf(HOTEL.cab.y):hotelFloorOf(player.y);HOTEL.fl=fp;
  HOTEL.I.forEach((m,i)=>{if(m)m.visible=!inside||Math.abs(i+HT_LOW-fp)<=1;});
  const onRamp=(()=>{const [u,v]=htL(player.x,player.z);return u>16&&u<26&&v>-12&&v<30;})();  // (on the car park's ramp or at its top, so you see in through its portal)
  for(const m of HOTEL.BU||[])m.visible=inside&&fp<=0||onRamp||hotelUnder(player.x,player.z,player.y);  // (the car park and cinema: only from the lobby down)
  hotelFilm(dt);
  HOTEL.S.lamps=[];for(const L of HOTEL.lamps)if(!inside||L.f===fp||(fp===0&&L.f===0))HOTEL.S.lamps.push(...L.l);
  if(!HOTEL.crowd){HOTEL.crowd=makeCrowd(44);const list=HOTEL.ppl.slice(0,44).map(p=>{const m=makePed(p.uni||pick(SHIRTS,R0),p.uni?0x2d3a55:pick(PANTS,R0),pick(SKINS,R0),pick(HAIRS,R0)),[x,z]=htW(p.u,p.v);
      if(p.pose==='sit'){sitPose(m,p.height??.47,.74,p.lounge);m.g.position.set(x,p.y-0.74,z);}else{standPose(m);m.g.position.set(x,p.y,z);}  // (sitting: p.y is the seat's top)
      m.g.rotation.y=htHead(p.fu,p.fv);m.g.visible=true;return {man:m};});HOTEL.list=list;drawCrowd(HOTEL.crowd,list);}
  for(const o of Object.values(HOTEL.crowd))o.visible=d<120;}
// the maps: its footprint and terrace (minimap in world metres; big map through bmX/bmZ)
function hotelPoly(u0,v0,u1,v1){return [[u0,v0],[u1,v0],[u1,v1],[u0,v1]].map(([u,v])=>htW(u,v));}
function hotelOnMini(mg){mg.fillStyle='#d8cfbe';mg.beginPath();hotelPoly(-W2-6,-D2-HT_TER,W2+6,D2+HT_FC).forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.fill();
  mg.fillStyle='#e8826a';mg.beginPath();hotelPoly(-W2,-D2,W2,D2).forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.fill();}
function hotelOnMap(g,ox,oz){g.fillStyle='#e8826a';g.beginPath();hotelPoly(-W2,-D2,W2,D2).forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](bmX(x+ox),bmZ(z+oz)));g.fill();
  if(BM.s>0.4)bmLabel(g,'Sunset Cay Hotel',bmX(HOTEL.x+ox),bmZ(HOTEL.z+oz)-14,12,'700','rgba(20,23,31,.75)');}
addSpace({name:'hotel',floor:hotelFloor,down:(x,z,f)=>hbDown(x,z,f),ceil:hotelCeil,indoor:hotelIndoor,under:(x,z,y)=>hotelUnder(x,z,y)});  // (and its car park and cinema: js/v2hotelb.js)
export {HT_W,hotelHole,HT_D,HT_H,HT_FC,HT_TER,HT_BUILD,HT_TOP,HT_LOW,HOTEL,yf,htW,htL,htHead,W2,D2,SLOT,ST,LIFT,
  HT_SURF,surfY,inCab,hotelFloor,hotelLevel,hotelClear,hotelIndoor,hotelFloorOf,hotelCeil,HCOL,HACC,HWOOD,HCARPET,
  HDARK,hotelBuild,liftPose,liftGo,playerInCab,liftStep,liftHint,FLOOR_NAMES,liftUse,showLift,updateHotel,hotelPoly,
  hotelOnMini,hotelOnMap,HT_PD};

import {CH,clamp} from './util.js';
import {chunks} from './world.js';
import {STRUCTS} from './pier.js';
import {SHIP_NAV} from './cruise.js';
import {sitPose,standPose} from './people.js';
import {player} from './player.js';
import {playing} from './input.js';
import {carThud} from './audio.js';
/* ---------- seats ----------
   Benches you can sit on. Whatever builds a bench registers it as a seat: seat(k, ax, az, bx, bz, y, fx, fz, both),
   in world coordinates: a straight stretch from (ax, az) to (bx, bz) with its top at y, the way you face sitting on it
   (fx, fz), and both: backless, so you can sit facing either way. A block's seats go in ch.seats (makeChunk); the
   pier's and the cruise terminals' in their STRUCTS' seats; aboard a ship, its seats from SHIP_NAV (in the ship's
   own frame). E near one sits you down (player.sit), on the spot nearest you along it; E again, or moving, gets
   you up in front of it. */
function seat(k,ax,az,bx,bz,y,fx,fz,both=false){
  const spot={ax,az,bx,bz,y,fx,fz,both};
  (k.seats||(k.seats=[])).push(spot);
  return spot;
}
const SEAT_NEAR=1.3;
// the seat nearest (x, z) whose top is about a seat's height above feet at y: {s, x, z, y, fx, fz} or null
function seatNear(x,z,y,list){let best=null,bd=SEAT_NEAR;
  for(const s of list){if(Math.abs(s.y-y-0.5)>0.45)continue;
    const dx=s.bx-s.ax,dz=s.bz-s.az,L=Math.hypot(dx,dz),m=Math.min(0.3,L/2);  // (not right at its ends)
    const t=L>1e-6?clamp(((x-s.ax)*dx+(z-s.az)*dz)/L,m,L-m)/L:0,px=s.ax+dx*t,pz=s.az+dz*t;
    let fx=s.fx,fz=s.fz;const side=(x-px)*fx+(z-pz)*fz;
    if(s.both&&side<0){fx=-fx;fz=-fz;}else if(!s.both&&side<-0.15)continue;  // (in front of it, or either side of a backless one)
    const d=Math.hypot(x-px,z-pz);if(d<bd){bd=d;best={s,x:px,z:pz,y:s.y,fx,fz};}}
  return best;}
// every seat that might be near you: in the blocks round you and the structures over the water
function seatsAround(x,z){const out=[],cx=Math.floor(x/CH),cz=Math.floor(z/CH);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ch=chunks.get((cx+i)+','+(cz+j));if(ch&&ch.seats)out.push(...ch.seats);}
  for(const S of STRUCTS)if(S.seats&&S.built&&S.near(x,z))out.push(...S.seats);
  return out;}
// a ship's seats you could sit on, in its own frame (from SHIP_NAV: the ones people sit on, free)
function shipSeatNear(P){let best=null,bd=SEAT_NEAR;
  for(const s of P.S.seats||SHIP_NAV.seats){if(s.pose!=='sit'||s.who||Math.abs(s.y-P.ly)>0.6)continue;const d=Math.hypot(P.lx-s.x,P.lz-s.z);if(d<bd){bd=d;best=s;}}
  return best;}
// can you sit down here? (on foot, not on anything)
function nearSeat(){const p=player;if(!playing()||p.car||p.sit||p.bus||p.taxi||p.train||p.plane||p.wheel||p.inside||p.deck)return null;
  if(p.ship)return p.ship.view==='in'?shipSeatNear(p.ship):null;
  return seatNear(p.x,p.z,p.y,seatsAround(p.x,p.z));}
// sit down: on a bench, your hips over its middle line facing out; aboard a ship, on one of its seats
function sitDown(st){const p=player,P=p.ship;
  if(P){st.who='you';p.sit={ship:st,back:[P.lx,P.lz,P.ly,P.lh]};P.lx=st.x;P.lz=st.z;P.lh=Math.atan2(-st.fx,-st.fz);}
  else{p.sit={st,back:[p.x,p.z,p.y]};p.x=st.x;p.z=st.z;p.h=Math.atan2(-st.fx,-st.fz);}
  p.vy=0;sitPose(p.man);carThud(0.03);}
// stand up again in front of the seat (where you were before sitting down, if that's nearer)
function standUp(){const p=player,S=p.sit;if(!S)return;p.sit=null;standPose(p.man);
  if(S.ship){S.ship.who=null;const P=p.ship;if(P){[P.lx,P.lz,P.ly,P.lh]=S.back;[p.x,p.z,p.y,p.h]=S.back;}return;}
  const st=S.st,fx=st.x+st.fx*0.75,fz=st.z+st.fz*0.75;p.x=fx;p.z=fz;p.y=S.back[2];}
// while seated: stay put, posed, until E (interact) or a move gets you up
function sitStep(dt,inp){const p=player,S=p.sit;
  if(S.ship?!p.ship:Math.hypot(p.x-S.st.x,p.z-S.st.z)>1){if(S.ship)S.ship.who=null;p.sit=null;standPose(p.man);return;}  // (moved off it: a jump, or the crew saw you ashore)
  if(Math.hypot(inp.x,inp.y)>0.3||inp.jump){standUp();return;}
  sitPose(p.man);
  if(S.ship){const st=S.ship;p.x=st.x;p.z=st.z;p.y=p.ship.ly;p.h=Math.atan2(-st.fx,-st.fz);return;}  // (in the ship's frame: shipStep reads these back and places you)
  p.man.g.position.set(p.x,S.st.y-0.74,p.z);p.man.g.rotation.y=p.h;}
export {seat,SEAT_NEAR,seatNear,seatsAround,shipSeatNear,nearSeat,sitDown,standUp,sitStep};

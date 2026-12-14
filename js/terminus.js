/* ---------- Grand Pocket Terminus: the main lines' terminus by the sea ---------- */
import * as THREE from 'three';
import {CAR_COLS,CH,HALF,OLD_WORLD,clamp,pick,rng,shade} from './util.js';
import {scene} from './renderer.js';
import {bollard,fence,lamp,posRand,stairsOut,tree} from './world.js';
import {beam,oQuad} from './pier.js';
import {bakePerson} from './cruise.js';
import {pwCover} from './parkway.js';
import {bakeCar,drawTrack,glyphs,makeCar,pickCarType,placeCar,player,sceneryCarType,seat} from './index.js';  // (files loaded later: index.js runs every module in order)
// Where the intercity main lines start (docs/railway-plan.md, js/mainline.js). A site of 4 x 4 blocks (GPT_SITE)
// between the seaside road and the city, with no streets inside (like the airport: roadOpen, pwCover). From the
// sea inward: a paved forecourt; the station building (two sandstone halves either side of the booking hall, steps
// up to its three doors, a clock tower, the name in lights, an iron and glass canopy), a red-brick hotel wing to the
// west and an office wing to the east. The booking hall is open to everyone: ticket counters with clerks behind
// glass (E: buy a ticket, js/mainline.js mlTickets), ticket machines, an information desk, a departures board. Its
// back wall is a glazed screen with a line of ticket gates (GPT_GATES) that open only for you with a ticket
// (gptGateBoxes, updateGptGates; you can always walk out). Beyond them the passengers' lobby at the buffer end
// (departures board and clock, a café and a newsagent, seating) opens onto the platforms; there's no other way in.
// The train shed, an arched roof 80 m across (glass down the middle) over 8 platform tracks on four
// island platforms; north of it the throat, where the 8 tracks fan into the 6 of the approach (a pair each for the
// west, north and east lines), with crossovers and a signal box. To the east, carriage sidings off a ladder; to the
// west, a depot shed and the station car park (in from the street on the west side).
// Everything is laid out in world coordinates; each block draws only its share (the kit in terminusBlock). The
// station's floors (platforms, concourse, archway) are all at GPT_Y; the tracks' bed is at ground level (0.2).
const GPT_SITE={x0:7,z0:0,w:4,h:4};
const gptAt=(cx,cz)=>OLD_WORLD&&cx>=GPT_SITE.x0&&cx<GPT_SITE.x0+GPT_SITE.w&&cz>=GPT_SITE.z0&&cz<GPT_SITE.z0+GPT_SITE.h?GPT_SITE:null;
const GPT_X=760,GPT_Y=1.25,GPT_BED=0.2;
const GPT_PN=86,GPT_PS=214;                                      // the platforms: from z GPT_PN (north) to GPT_PS (the passengers' lobby)
const GPT_ISL=[-25.2,-8.4,8.4,25.2].map(o=>GPT_X+o),GPT_IW=4.5;  // island platforms' middles and half width
const GPT_TR=GPT_ISL.flatMap(x=>[x-6.15,x+6.15]);                // the 8 platform tracks, west to east (platforms 1 to 8)
const GPT_AP=[-10.5,-6.7,-1.9,1.9,6.7,10.5].map(o=>GPT_X+o);     // the approach: west line, north line, east line (pairs)
const GPT_APZ=8;                                                 // where the throat meets the approach (the main lines' start)
const GPT_SHED=[722,798,80,248];                                 // the train shed's walls (x) and ends (z)
const GPT_HALL=[690,830,248,290];                                // the station building
const GPT_ARCH=[724,796];                                        // its middle: the booking hall (x), between the two solid halves
const GPT_GZ=249,GPT_GATES=Array.from({length:12},(_,i)=>751.6+0.7+1.4*i);  // the ticket gates: their line (z), each aisle's middle (x)
// a platform track's way through the throat: straight from the platforms' north end, then an S to its approach
// track (two platform tracks share each of the middle approach tracks)
const GPT_MAP=[0,1,1,2,3,4,4,5];
function gptTrackX(i,z){if(z>=GPT_PN)return GPT_TR[i];const t=clamp((GPT_PN-z)/(GPT_PN-GPT_APZ),0,1);
  return GPT_TR[i]+(GPT_AP[GPT_MAP[i]]-GPT_TR[i])*(0.5-0.5*Math.cos(Math.PI*t));}

function terminusBlock(k){
  const X0=k.ox-HALF,X1=k.ox+HALF,Z0=k.oz-HALF,Z1=k.oz+HALF,mine=(x,z)=>x>=X0&&x<X1&&z>=Z0&&z<Z1,r=rng(77031);
  const SAND=0xd9c7a0,SAND2=0xc4ae86,SLATE=0x4a5560,IRON=0x3b4652,BRICK=0xb86b52,PAVE=0xc9c0ae,FLOOR=0xd8d0bf,EDGE=0xf2d24b,GRAVEL=0x8f897e;
  k.type='terminus';const [cx0,cx1,cz0,cz1]=k.cover=pwCover(Math.round(k.ox/CH-0.5),Math.round(k.oz/CH-0.5));
  k.P.box((cx0+cx1)/2,0,(cz0+cz1)/2,cx1-cx0,0.2,cz1-cz0,PAVE);  // paving over everything, the removed streets too
  // the kit: world coordinates, kept only in this block (big boxes are drawn by the block their middle is in)
  const box=(g,x,y,z,sx,sy,sz,col,wall)=>{if(mine(x,z))k[g].box(x-k.ox,y,z-k.oz,sx,sy,sz,col,wall);};
  const clip=(x0,z0,x1,z1)=>{const a=Math.max(x0,X0),b=Math.min(x1,X1),c=Math.max(z0,Z0),d=Math.min(z1,Z1);return a<b&&c<d?[a,c,b,d]:null;};
  const flat=(x0,z0,x1,z1,y)=>{const c=clip(x0,z0,x1,z1);if(c)k.raised.push({x0:c[0],z0:c[1],x1:c[2],z1:c[3],y});};
  const wall=(x0,z0,x1,z1,top,bot=0)=>{const c=clip(x0,z0,x1,z1);if(c)k.boxes.push([c[0],c[1],c[2],c[3],top,bot]);};
  // a slab cut at the block edges (floors, paving bands), from y0 up to y1
  const slab=(g,x0,z0,x1,z1,y0,y1,col)=>{const c=clip(x0,z0,x1,z1);if(c)k[g].box((c[0]+c[2])/2-k.ox,y0,(c[1]+c[3])/2-k.oz,c[2]-c[0],y1-y0,c[3]-c[1],col);};
  // a face wound to look along n, but lit as if it faced up (the roof seen from inside)
  const inQuad=(G,v,n,col)=>{const e1=[v[1][0]-v[0][0],v[1][1]-v[0][1],v[1][2]-v[0][2]],e2=[v[2][0]-v[0][0],v[2][1]-v[0][1],v[2][2]-v[0][2]];
    const c=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];G.quad(c[0]*n[0]+c[1]*n[1]+c[2]*n[2]<0?v.slice().reverse():v,[0,1,0],col);};
  // a ceiling: a face looking down, lit as if it faced up (on the indoor mesh, so it isn't in the roof's shadow)
  const ceil=(x0,z0,x1,z1,y,col)=>{const c=clip(x0,z0,x1,z1);if(c)k.I.quad([[c[0]-k.ox,y,c[1]-k.oz],[c[2]-k.ox,y,c[1]-k.oz],[c[2]-k.ox,y,c[3]-k.oz],[c[0]-k.ox,y,c[3]-k.oz]],[0,1,0],col);};
  const hl=(x,y,z,reach,str)=>{if(mine(x,z))k.hlamps.push(x,y,z,reach,str);};
  const lampAt=(x,z)=>{if(mine(x,z))lamp(k,x-k.ox,z-k.oz);};
  const treeAt=(x,z,s)=>{if(mine(x,z))tree(k,x-k.ox,z-k.oz,s);};
  const bollardAt=(x,z)=>{if(mine(x,z))bollard(k,x-k.ox,z-k.oz);};
  const fenceLine=(x0,z0,x1,z1)=>{const ax=z0===z1,a=ax?x0:z0,b=ax?x1:z1;
    for(let s=Math.floor(a/CH)*CH;s<b;s+=CH){const p=Math.max(a,s),q=Math.min(b,s+CH);if(q-p<0.5)continue;const m=(p+q)/2,x=ax?m:x0,z=ax?z0:m;
      if(mine(x,z))fence(k,x-k.ox,z-k.oz,q-p,ax);}};
  const steps=(ax,c0,c1,b,t,y0,y1,col)=>{const along=(b+t)/2;
    for(let s=Math.floor(c0/CH)*CH;s<c1;s+=CH){const p=Math.max(c0,s),q=Math.min(c1,s+CH);if(q-p<0.3)continue;const m=(p+q)/2;
      if(ax==='x'?mine(along,m):mine(m,along)){const ox=k.ox,oz=k.oz;ax==='x'?stairsOut(k,'x',p-oz,q-oz,b-ox,t-ox,y0,y1,col):stairsOut(k,'z',p-ox,q-ox,b-oz,t-oz,y0,y1,col);}}};
  // track along a line of world points [x, z] on the bed, each block drawing the pieces whose middle it holds
  const track=pts=>{const own=i=>mine((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2);let any=false;for(let i=0;i<pts.length-1;i++)if(own(i)){any=true;break;}
    if(!any)return;drawTrack(k.P,pts.map(([x,z])=>[x-k.ox,z-k.oz,GPT_BED]),own);k.rails.push(pts);};
  const line=(x0,z0,x1,z1)=>{const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,z1-z0)/4)),o=[];for(let i=0;i<=n;i++)o.push([x0+(x1-x0)*i/n,z0+(z1-z0)*i/n]);return o;};
  const buffers=(x,z)=>{box('P',x,0.35,z,2.6,0.9,0.6,0x5a5f68);box('P',x,0.85,z-0.35,2,0.35,0.3,0xc0392b);};
  // lit characters on a wall facing +z (south) or -z, centred at (x, y), cells cw across and ch up
  const sign=(str,x,y,z,face,cw,ch,col=0xfff3d6)=>glyphs(str,[x,y,z],[face,0,0],[0,1,0],cw,ch,cw,(a,b,c)=>box('G',a,b-ch*0.45,c,cw*0.9,ch*0.9,0.12,col));
  const signX=(str,x,y,z,face,cw,ch,col=0xfff3d6)=>glyphs(str,[x,y,z],[0,0,-face],[0,1,0],cw,ch,cw,(a,b,c)=>box('G',a,b-ch*0.45,c,0.12,ch*0.9,cw*0.9,col));  // (facing +x or -x)
  const person=(x,z,y,fx,fz,pose,rr)=>{if(mine(x,z))bakePerson(k.P,x-k.ox,y,z-k.oz,fx,fz,pose,rr);};

  /* ---- the forecourt, between the station and the seaside road ---- */
  for(let x=GPT_SITE.x0*CH+4;x<=(GPT_SITE.x0+GPT_SITE.w)*CH-4;x+=1.6)bollardAt(x,313.2);  // (cars stay on the road)
  for(const x of [590,640,690,830,870])lampAt(x,306);for(const x of [610,660,850])treeAt(x,301,1.1);
  {const fx=812,fz=304;  // a fountain
    box('P',fx,0.2,fz,9,0.6,9,SAND2);box('P',fx,0.2,fz,8,0.65,8,0x4f86b5);box('P',fx,0.2,fz,1.4,2.2,1.4,SAND);box('P',fx,2.4,fz,3,0.3,3,SAND);box('G',fx,2.7,fz,0.6,1,0.6,0xd6efff);
    wall(fx-4.5,fz-4.5,fx+4.5,fz+4.5,0.8);}
  const seatW=(ax,az,bx,bz,y,fx,fz,both)=>{if(mine((ax+bx)/2,(az+bz)/2))seat(k,ax,az,bx,bz,y,fx,fz,both);};  // (benches to sit on: js/seats.js)
  for(const x of [736,784])for(const z of [300,308]){box('P',x,0.2,z,3,0.5,1.2,0x7a5a3a);seatW(x-1.2,z,x+1.2,z,0.7,0,1,true);}  // benches
  /* ---- the station building ---- */
  const [HX0,HX1,HZ0,HZ1]=GPT_HALL,HH=18;
  for(const [a,b] of [[HX0,GPT_ARCH[0]],[GPT_ARCH[1],HX1]]){const x=(a+b)/2,w=b-a;
    box('B',x,0.2,(HZ0+HZ1)/2,w,HH,HZ1-HZ0,SAND,'ashlar');box('P',x,HH+0.2,(HZ0+HZ1)/2,w+1,0.6,HZ1-HZ0+1,SAND2);  // (a cornice)
    box('P',x,HH+0.8,(HZ0+HZ1)/2,w,6,HZ1-HZ0,SLATE);if(mine(x,(HZ0+HZ1)/2))k.P.roof(x-k.ox,HH+6.8,(HZ0+HZ1)/2-k.oz,w,4,HZ1-HZ0,SLATE,true,SAND);
    for(const z of [HZ0+0.4,HZ1-0.4])for(let px=a+5;px<b-3;px+=8)box('P',px,0.2,z,1.4,HH-1,0.8,SAND2);  // pilasters
    wall(a,HZ0,b,HZ1,HH+7);}
  // over the archway: the middle of the front, the clock tower, the name
  {const [a,b]=GPT_ARCH,x=(a+b)/2,w=b-a+4,TB=HH+0.2;
    box('B',x,12.2,(HZ0+HZ1)/2,w,TB-12.2,HZ1-HZ0,SAND,'ashlar');box('P',x,TB,(HZ0+HZ1)/2,w+1,0.6,HZ1-HZ0+1,SAND2);
    for(const s of [-1,1]){box('P',x+s*(w/2-1),0.2,HZ1+0.6,2.4,12.4,1.6,SAND2);box('P',x+s*(w/2-1),0.2,HZ0-0.6,2.4,12.4,1.6,SAND2);}  // the archway's piers
    box('P',x,11.4,HZ1+0.6,w,1.2,1.6,SAND2);box('P',x,11.4,HZ0-0.6,w,1.2,1.6,SAND2);
    const TX=x,TZ=HZ1-8,T=12;  // the clock tower, rising from the front
    box('B',TX,TB,TZ,T,22,T,SAND,'ashlar');box('P',TX,TB+22,TZ,T+1.2,0.8,T+1.2,SAND2);box('P',TX,TB+22.8,TZ,T-2,6,T-2,SAND);
    if(mine(TX,TZ))k.P.roof(TX-k.ox,TB+28.8,TZ-k.oz,T-1,9,T-1,SLATE,true,SAND2);box('P',TX,TB+37.8,TZ,0.3,4,0.3,IRON);
    for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){const cxx=TX+dx*(T/2+0.06),czz=TZ+dz*(T/2+0.06),Y=TB+15;  // four clock faces, lit at night
      box('P',cxx,Y-3.4,czz,dx?0.14:7.4,7.4,dz?0.14:7.4,IRON);box('G',cxx+dx*0.05,Y-3,czz+dz*0.05,dx?0.12:6.6,6.6,dz?0.12:6.6,0xfff8e6);
      box('P',cxx+dx*0.13,Y-0.15,czz+dz*0.13,dx?0.1:0.3,2.6,dz?0.1:0.3,0x22252a);box('P',cxx+dx*0.13+(dz?0.9:0),Y-0.15,czz+dz*0.13+(dx?0.9:0),dx?0.1:2,0.3,dz?0.1:2,0x22252a);}
    wall(TX-T/2,TZ-T/2,TX+T/2,TZ+T/2,TB+40,TB);
    sign('GRAND POCKET TERMINUS',x,15.6,HZ1+0.75,1,0.5,0.5);}
  // the booking hall: three doors in the front, steps up to them; ticket counters (west), machines (east), an
  // information desk; at the back a glazed screen with the ticket gates in it
  {const P0=k.P;k.P=k.I;  // (all of it on the indoor mesh: no shadows, so the hall is bright like a lit interior)
   const [a,b]=GPT_ARCH,y=GPT_Y,FZ=HZ1-2,BZ0=HZ0,BZ1=HZ0+2,top=12.2,PLASTER=0xeee5d3,WOOD=0x7a4b2c;
    flat(a,BZ0,b,HZ1,y);slab('P',a,BZ0,b,HZ1,0.2,y,FLOOR);for(let z=BZ1+6;z<FZ;z+=8)slab('P',a+1,z-0.3,b-1,z+0.3,y,y+0.01,0xc2b8a3);
    steps('z',a,b,HZ1+7,HZ1,0.2,y,SAND2);ceil(a,BZ1,b,FZ,top,0xe8dfcc);
    for(const x of [a+0.15,b-0.15])slab('I',x-0.15,BZ1,x+0.15,FZ,y,top,PLASTER);  // (plaster on the side walls inside)
    // the front wall and its doors (fanlights over them, lit at night)
    const doors=[[741,749],[756,764],[771,779]];let x0=a;
    for(const [d0,d1] of doors.concat([[b,b]])){if(d0>x0){slab('P',x0,FZ,d0,HZ1,0.2,top,SAND);wall(x0,FZ,d0,HZ1,top);}x0=d1;}
    for(const [d0,d1] of doors){slab('P',d0,FZ,d1,HZ1,y+6,top,SAND);box('G',(d0+d1)/2,y+6.4,HZ1+0.06,d1-d0-1.2,3.4,0.1,0xffe7b0);box('G',(d0+d1)/2,y+6.4,FZ-0.06,d1-d0-1.2,3.4,0.1,0xffe7b0);
      slab('P',d0-0.5,HZ1,d0,HZ1+0.4,0.2,y+6,SAND2);slab('P',d1,HZ1,d1+0.5,HZ1+0.4,0.2,y+6,SAND2);}
    // the ticket office: a counter with glass over it, clerks behind, partitions between the windows, a lit sign
    const OX=732.2,OZ0=254,OZ1=284;wall(a,OZ0,OX,OZ1,y+4.6,y);
    slab('P',OX-1.2,OZ0,OX,OZ1,y,y+1.1,WOOD);slab('P',a,OZ0,OX+0.2,OZ1,y+3.4,y+4.6,0x2f3540);
    {const c=clip(OX-0.7,OZ0,OX-0.65,OZ1);if(c)k.GL.box((c[0]+c[2])/2-k.ox,y+1.1,(c[1]+c[3])/2-k.oz,c[2]-c[0],2.3,c[3]-c[1],0xdfeaf2);}
    for(let z=OZ0;z<=OZ1;z+=5)slab('P',OX-1.3,z-0.08,OX,z+0.08,y+1.1,y+3.4,WOOD);
    [258.5,263.5,268.5,273.5,278.5].forEach((z,i)=>{person(OX-2.6,z,y,1,0,'stand',r);box('G',OX-0.05,y+2.9,z,0.06,0.35,1.6,0x9fe3a8);
      if(i!==2&&i!==4)person(OX+1.6,z,y,-1,0,'stand',r);});  // (customers at three windows; two are free for you)
    signX('TICKETS',OX+0.22,y+4,(OZ0+OZ1)/2,1,0.16,0.16);for(let z=OZ0+5;z<OZ1;z+=10)hl(OX+2,y+3.2,z,9,0.35);
    for(let i=0;i<7;i++)person(OX+5.2,262+i*2.2,y,0,-1,'stand',r);  // the queue, between ropes
    for(const x of [OX+4.3,OX+6.1])for(let z=258;z<=280;z+=2.75){box('P',x,y,z,0.12,1,0.12,IRON);if(z<280)box('P',x,y+0.85,z+1.375,0.05,0.06,2.75,0xa33a3a);}
    // ticket machines along the east wall
    for(let z=258;z<=280;z+=4.4){box('P',b-0.9,y,z,1.1,1.9,1.2,0x3c5f8a);box('G',b-1.47,y+1.05,z,0.06,0.6,0.75,0x9fd3ff);wall(b-1.5,z-0.6,b,z+0.6,y+1.9,y);}
    signX('TICKETS',b-0.25,y+3.4,269,-1,0.14,0.14);
    // the information desk, benches, a board over the gates, people, lights
    box('P',GPT_X,y,266,7,1.1,2.4,WOOD);box('P',GPT_X,y+1.1,266,7.2,0.1,2.6,0xd9c7a0);wall(GPT_X-3.5,264.8,GPT_X+3.5,267.2,y+1.2,y);person(GPT_X,264.3,y,0,1,'stand',r);
    sign('INFO',GPT_X,y+3.1,267.25,1,0.14,0.14);box('P',GPT_X,y+2.4,267.15,2.6,1.4,0.1,0x2e6da4);
    for(const z of [262,268,274]){box('P',b-6,y,z,1.2,0.45,4,WOOD);seatW(b-6,z-1.7,b-6,z+1.7,y+0.45,1,0,true);wall(b-6.6,z-2,b-5.4,z+2,y+0.6,y);if(r()<0.7)person(b-6,z+(r()-0.5)*2,y,-1,0,'sit',r);}
    for(const [x,z] of [[a+16,FZ-3],[b-16,FZ-3]]){box('P',x,y,z,2.2,0.8,2.2,SAND2);box('P',x,y+0.8,z,1.8,1.4,1.8,0x4f8a4b);wall(x-1.1,z-1.1,x+1.1,z+1.1,y+1.6,y);}
    box('P',GPT_X,y+4.7,BZ1+1.2,20.6,3.8,0.4,0x22252a);  // (the departures and arrivals boards' frame: their pictures are js/trains.js, TR_BOARDS)
    for(const s2 of [-1,1])box('P',GPT_X+s2*9,y+8.3,BZ1+1.2,0.1,top-y-8.3,0.1,IRON);
    for(let i=0;i<10;i++)person(744+r()*32,BZ1+6+r()*22,y,r()-0.5,r()-0.5,'stand',r);
    for(let x=a+12;x<b-6;x+=16)for(let z=BZ1+8;z<FZ-4;z+=12){box('G',x,top-1.6,z,1.4,0.5,1.4,0xfff1d0);box('P',x,top-1.1,z,0.06,1.1,0.06,IRON);hl(x,top-2.2,z,16,0.4);}
    // the back: a glazed screen; the gate line in its middle (cabinets here; the paddles move: updateGptGates)
    const G0=GPT_GATES[0]-0.88,G1=GPT_GATES[GPT_GATES.length-1]+0.88;
    for(const [p,q] of [[a,G0],[G1,b]]){slab('P',p,BZ0,q,BZ1,y,y+1.1,SAND2);wall(p,BZ0,q,BZ1,top,y);
      {const c=clip(p,GPT_GZ-0.03,q,GPT_GZ+0.03);if(c)k.GL.box((c[0]+c[2])/2-k.ox,y+1.1,(c[1]+c[3])/2-k.oz,c[2]-c[0],top-y-1.1,c[3]-c[1],0xdfeaf2);}
      for(let x=p;x<=q+0.01;x+=(q-p)/Math.max(1,Math.round((q-p)/4)))box('P',x,y+1.1,GPT_GZ,0.2,top-y-1.1,0.2,IRON);}
    slab('P',G0,BZ0,G1,BZ1,y+3.2,y+3.9,0x2f3540);{const c=clip(G0,GPT_GZ-0.03,G1,GPT_GZ+0.03);if(c)k.GL.box((c[0]+c[2])/2-k.ox,y+3.9,(c[1]+c[3])/2-k.oz,c[2]-c[0],top-y-3.9,c[3]-c[1],0xdfeaf2);}
    sign('PLATFORMS',GPT_X,y+3.55,BZ1+0.02,1,0.09,0.09);sign('WAY OUT',GPT_X,y+3.55,BZ0-0.02,-1,0.09,0.09,0xffd27a);
    for(const x of GPT_GATES.map(g=>g-0.7).concat([GPT_GATES[GPT_GATES.length-1]+0.7])){box('P',x,y,GPT_GZ,0.36,1.05,1.8,0x8d96a0);box('G',x,y+1.05,GPT_GZ+0.7,0.3,0.04,0.3,0x6fe08a);
      wall(x-0.18,GPT_GZ-0.9,x+0.18,GPT_GZ+0.9,y+1.1,y);}
  k.P=P0;}
  // the canopy over the front: iron posts and a glass roof
  {const z0=HZ1,z1=HZ1+8,y=6.4;for(let x=HX0+6;x<=HX1-6;x+=12)if(x<GPT_ARCH[0]-3||x>GPT_ARCH[1]+3){box('P',x,0.2,z1-0.4,0.3,y,0.3,IRON);wall(x-0.2,z1-0.6,x+0.2,z1-0.2,y);}
    slab('P',HX0,z1-0.6,HX1,z1-0.3,y,y+0.5,IRON);const c=clip(HX0,z0,HX1,z1);if(c)k.GL.box((c[0]+c[2])/2-k.ox,y+0.5,(c[1]+c[3])/2-k.oz,c[2]-c[0],0.1,c[3]-c[1],0xdfeaf2);}
  // the hotel wing (west) and the office wing (east)
  {const x0=600,x1=HX0,z0=236,z1=290,H=24.5;box('B',(x0+x1)/2,0.2,(z0+z1)/2,x1-x0,H,z1-z0,BRICK,'brick');box('P',(x0+x1)/2,H+0.2,(z0+z1)/2,x1-x0+1,0.6,z1-z0+1,SAND2);
    if(mine((x0+x1)/2,(z0+z1)/2))k.P.roof((x0+x1)/2-k.ox,H+0.8,(z0+z1)/2-k.oz,x1-x0,6,z1-z0,SLATE,true,BRICK);wall(x0,z0,x1,z1,H+7);
    box('B',x0+6,0.2,z1-6,13,H+6,13,BRICK,'brick');if(mine(x0+6,z1-6))k.P.roof(x0+6-k.ox,H+6.2,z1-6-k.oz,13,8,13,SLATE,true,BRICK);  // a corner turret
    sign('HOTEL',(x0+x1)/2+6,H-3,z1+0.1,1,0.45,0.45,0xffd9a0);box('P',(x0+x1)/2,0.2,z1+2,10,0.3,4,0x8a2f2f);box('P',(x0+x1)/2,3.6,z1+2,10,0.25,4.4,0x8a2f2f);  // (its door: a red awning)
    for(const x of [(x0+x1)/2-4.8,(x0+x1)/2+4.8])box('P',x,0.2,z1+3.9,0.15,3.5,0.15,IRON);}
  {const x0=HX1,x1=876,z0=HZ0,z1=HZ1,H=15;box('B',(x0+x1)/2,0.2,(z0+z1)/2,x1-x0,H,z1-z0,SAND,'ashlar');box('P',(x0+x1)/2,H+0.2,(z0+z1)/2,x1-x0+1,0.6,z1-z0+1,SAND2);
    if(mine((x0+x1)/2,(z0+z1)/2))k.P.roof((x0+x1)/2-k.ox,H+0.8,(z0+z1)/2-k.oz,x1-x0,4,z1-z0,SLATE,true,SAND);wall(x0,z0,x1,z1,H+5);}

  /* ---- the passengers' lobby, through the gates, at the buffer end of the platforms ---- */
  const [SX0,SX1,SZ0,SZ1]=GPT_SHED;
  flat(SX0+2,GPT_PS,SX1-2,HZ0,GPT_Y);slab('P',SX0+2,GPT_PS,SX1-2,HZ0,0.2,GPT_Y,FLOOR);
  {const y=GPT_Y;
    // the departures board, hung facing the gates, with a clock on top; a café and a newsagent; seating; people
    box('P',GPT_X,y+5.6,GPT_PS+8,22,4.4,0.6,0x22252a);  // (the boards themselves: js/trains.js, TR_BOARDS)
    for(const s of [-1,1])box('P',GPT_X+s*10,y+10,GPT_PS+8,0.12,4,0.12,IRON);
    {const cy=y+10;box('P',GPT_X,cy,GPT_PS+8,1.8,1.8,1.8,IRON);for(const dz of [0.92,-0.92])box('G',GPT_X,cy+0.2,GPT_PS+8+dz,1.4,1.4,0.04,0xfff8e6);}  // (a clock on top of the board)
    for(const [x,col,name] of [[SX0+12,0x7a4b2c,'CAFE'],[SX1-12,0x2e6da4,'NEWS']]){const z=HZ0-6;
      box('P',x,y,z,12,3.2,7,0xe9e2d2);box('P',x,y+3.2,z,12.6,0.5,7.6,col);box('G',x,y+1.1,z-3.52,10,1.6,0.06,0xfff1d0);box('P',x,y,z-4.2,10,1.1,1.2,col);
      sign(name,x,y+3.9,z-3.86,-1,0.13,0.13);wall(x-6.3,z-4.8,x+6.3,z+3.8,y+3.7,y);person(x,z-1.6,y,0,-1,'stand',r);hl(x,y+3.5,z-5,9,0.35);}
    for(const x0 of [737,773])for(const z of [226,229.5,233]){box('P',x0+5,y,z,10,0.45,1.2,0x7a5a3a);seatW(x0+0.4,z-0.1,x0+9.6,z-0.1,y+0.45,0,-1);box('P',x0+5,y+0.45,z+0.5,10,0.6,0.15,0x7a5a3a);wall(x0,z-0.6,x0+10,z+0.7,y+1,y);
      for(let i=0;i<4;i++)if(r()<0.4)person(x0+1.2+i*2.5,z,y,0,-1,'sit',r);}
    for(let i=0;i<12;i++){const x=GPT_X+(r()-0.5)*20,z=GPT_PS+4+r()*26;if(Math.abs(z-GPT_PS-8)<1.5)continue;person(x,z,y,r()-0.5,r()-0.5,'stand',r);}
    for(let x=SX0+8;x<SX1-4;x+=16)for(const z of [GPT_PS+6,HZ0-8]){box('G',x,y+9,z,1,0.35,1,0xfff1d0);hl(x,y+8.5,z,13,0.4);}}

  /* ---- the platforms and their tracks ---- */
  GPT_ISL.forEach((xi,n)=>{const a=xi-GPT_IW,b=xi+GPT_IW,y=GPT_Y;
    flat(a,GPT_PN,b,GPT_PS,y);slab('P',a,GPT_PN,b,GPT_PS,0.2,y-0.05,0xbab3a4);slab('P',a,GPT_PN,b,GPT_PS,y-0.05,y,FLOOR);
    for(const e of [a+0.3,b-0.3])slab('P',e-0.3,GPT_PN,e+0.3,GPT_PS,y,y+0.01,EDGE);  // the yellow line along each edge
    // you can't step off onto the track (an invisible barrier along both edges), nor off the north end
    for(const e of [a,b])wall(e-0.1,GPT_PN,e+0.1,GPT_PS,y+1.5,y);
    {const z=GPT_PN+0.3;slab('P',a,z-0.05,b,z+0.05,y,y+1.05,0x6b6f7a);wall(a,z-0.2,b,z+0.2,y+1.2,y);}
    // benches, lamps under the roof, and the platform numbers (on a board hung at the concourse end and on a post)
    for(let z=GPT_PN+18;z<GPT_PS-8;z+=24){box('P',xi,y,z,1.2,0.45,3.6,0x7a5a3a);seatW(xi,z-1.5,xi,z+1.5,y+0.45,1,0,true);box('P',xi,y,z+12,0.25,3.2,0.25,IRON);
      box('G',xi,y+6.6,z+12,0.8,0.3,0.8,0xfff1d0);hl(xi,y+6,z+12,14,0.4);wall(xi-0.6,z-1.8,xi+0.6,z+1.8,y+0.6,y);}
    const nums=(2*n+1)+'  '+(2*n+2);
    box('P',xi,y+4.4,GPT_PS-0.5,6.4,1.8,0.3,0x22252a);sign(nums,xi,y+5.65,GPT_PS-0.32,1,0.24,0.24);
    box('P',xi,y+3.1,GPT_PS-0.5,6.2,1.3,0.06,0x1d1f22);  // (under it, the two platforms' next-train displays: js/trains.js, PF_BOARDS)
    box('P',xi,y,GPT_PN+6,0.2,3.2,0.2,IRON);box('P',xi,y+3.2,GPT_PN+6,3,1.2,0.2,0x22252a);sign(nums,xi,y+4.15,GPT_PN+6.12,1,0.16,0.16);
    if(r()<0.8)for(let i=0;i<3;i++)person(xi+(r()-0.5)*5,GPT_PN+40+r()*80,y,0,r()<0.5?1:-1,'stand',r);});
  // between the platforms at the concourse end: buffers, and a barrier at the concourse edge
  {let a=GPT_SHED[0];for(const xi of GPT_ISL.concat([1e9])){const b=Math.min(xi-GPT_IW,GPT_SHED[1]);wall(a,GPT_PS-0.4,b,GPT_PS+0.1,GPT_Y+1.5,0);a=xi+GPT_IW;}}  // (the track ends: you can't step down onto them)
  GPT_TR.forEach((x,i)=>{buffers(x,GPT_PS-2.2);
    const pts=[];for(let z=GPT_PS-2;z>=GPT_APZ-0.01;z-=2)pts.push([gptTrackX(i,z),z]);track(pts);});
  // (the crossovers between each line's two tracks are just across the street: js/mltrack.js)

  /* ---- the train shed: side walls, an arched roof on iron ribs (glass down the middle), the north end's screen ---- */
  {const span=(SX1-SX0)/2,rise=18,spring=9.5,R=(span*span+rise*rise)/(2*rise),cy=spring+rise-R,a0=Math.asin(span/R),N=16;
    const P=a=>[GPT_X+R*Math.sin(a),cy+R*Math.cos(a)];  // a point on the arch at angle a (0 at the top)
    for(const x of [SX0+1,SX1-1]){box('B',x,0.2,(SZ0+HZ0)/2,2,spring,HZ0-SZ0,BRICK,'brick');wall(x-1,SZ0,x+1,HZ0,spring+0.2);}
    for(let z=SZ0;z<HZ0;z+=12){for(const x of [SX0+0.6,SX1-0.6])box('P',x,0.2,z,1.6,spring+0.6,1.6,SAND2);}
    for(let i=0;i<N;i++){const t0=-a0+2*a0*i/N,t1=-a0+2*a0*(i+1)/N,[xa,ya]=P(t0),[xb,yb]=P(t1),glass=i>=4&&i<N-4;
      for(let z=SZ0;z<HZ0;z+=20){const z1=Math.min(HZ0,z+20),zm=(z+z1)/2;if(!mine((xa+xb)/2,zm))continue;
        const v=[[xa-k.ox,ya,z-k.oz],[xb-k.ox,yb,z-k.oz],[xb-k.ox,yb,z1-k.oz],[xa-k.ox,ya,z1-k.oz]],n=[xa+xb-2*GPT_X,ya+yb-2*cy,0];
        if(glass)oQuad(k.GL,v,[n[0],n[1],0],0xdfeaf2);else{oQuad(k.P,v,[n[0],n[1],0],SLATE);inQuad(k.I,v,[-n[0],-n[1],0],0x9aa3ad);}}}
    // ribs every 12 m (and the purlins along the glass's edges), as iron beams
    for(let z=SZ0;z<=HZ0;z+=12){if(!mine(GPT_X,Math.min(z,HZ0-0.5)))continue;
      for(let i=0;i<N;i++){const [xa,ya]=P(-a0+2*a0*i/N),[xb,yb]=P(-a0+2*a0*(i+1)/N);beam(k.P,[xa-k.ox,ya-0.4,z-k.oz],[xb-k.ox,yb-0.4,z-k.oz],0.45,IRON);}}
    for(const i of [4,N-4])for(let z=SZ0;z<HZ0;z+=20){const [x,y]=P(-a0+2*a0*i/N),z1=Math.min(HZ0,z+20);if(mine(x,(z+z1)/2))beam(k.P,[x-k.ox,y-0.3,z-k.oz],[x-k.ox,y-0.3,z1-k.oz],0.4,IRON);}
    // the north end: an iron arch with a tie across, mullions, and glass above the tie
    if(mine(GPT_X,SZ0+1)){const z=SZ0-k.oz,tie=spring+3;
      for(let i=0;i<N;i++){const [xa,ya]=P(-a0+2*a0*i/N),[xb,yb]=P(-a0+2*a0*(i+1)/N);beam(k.P,[xa-k.ox,ya,z],[xb-k.ox,yb,z],0.8,IRON);
        if(ya>tie+0.1||yb>tie+0.1){const q=[[xa-k.ox,Math.max(ya,tie),z],[xb-k.ox,Math.max(yb,tie),z],[xb-k.ox,tie,z],[xa-k.ox,tie,z]];oQuad(k.GL,q,[0,0,-1],0xdfeaf2);}}
      beam(k.P,[SX0-k.ox,tie,z],[SX1-k.ox,tie,z],0.6,IRON);
      for(let x=SX0+8;x<SX1-4;x+=8){const h=P(Math.asin((x-GPT_X)/R))[1];beam(k.P,[x-k.ox,tie,z],[x-k.ox,h,z],0.25,IRON);}
      sign('GRAND POCKET TERMINUS',GPT_X,tie+1.7,z+k.oz-0.2,-1,0.32,0.32);}}

  /* ---- the throat: a signal box, the fence round the site ---- */
  {const x=711,z=46;box('P',x,0.2,z,7,4,6,BRICK);box('G',x,4.4,z,6.6,2.4,5.6,0xcfe3f0);box('P',x,4.2,z,7.2,0.2,6.2,SAND2);box('P',x,6.8,z,7.6,0.3,6.6,SLATE);
    if(mine(x,z))k.P.roof(x-k.ox,7.1,z-k.oz,7.6,1.6,6.6,SLATE,true,BRICK);wall(x-3.5,z-3,x+3.5,z+3,8.7);sign('POCKET',x,5.9,z+3.2,1,0.12,0.12);}
  {const W0=GPT_SITE.x0*CH,E0=(GPT_SITE.x0+GPT_SITE.w)*CH,N0=GPT_SITE.z0*CH+6.5;
    fenceLine(W0+4,N0,GPT_AP[0]-4,N0);fenceLine(GPT_AP[5]+4,N0,E0-4,N0);  // (the tracks go out through the gap)
    fenceLine(W0+4,N0,W0+4,168);fenceLine(W0+4,182,W0+4,236);fenceLine(E0-4,N0,E0-4,HZ0);
    fenceLine(716,N0,716,SZ0);fenceLine(716,SZ0,SX0,SZ0);fenceLine(SX1+2,230,E0-4,230);}  // (keeping people off the throat and the sidings)

  /* ---- carriage sidings (east), off a ladder from the outermost platform track ---- */
  {const zs=62,xs=gptTrackX(7,zs),SZ=[815,822,829,836,843],ze=125,xe=843,tz=x=>zs+(x-xs)*(ze-zs)/(xe-xs);
    const lad=[];for(let z=zs;z<=ze+0.01;z+=2)lad.push([xs+(xe-xs)*(z-zs)/(ze-zs),z]);
    const ext=[];for(let z=zs-14;z<=zs;z+=2)ext.push([gptTrackX(7,z),z]);track(ext.concat(lad.slice(1)));
    for(const x of SZ){const z0=tz(x);track(line(x,z0,x,GPT_PS-4));buffers(x,GPT_PS-3);}
    for(let z=140;z<=GPT_PS-6;z+=30){box('P',851,0.2,z,0.3,9,0.3,IRON);box('G',849.5,9,z,3,0.4,0.8,0xfff1d0);hl(849.5,8.5,z,22,0.5);}}

  /* ---- the depot shed and the station car park (west) ---- */
  {const x0=578,x1=700,z0=22,z1=112,H=11,col=0x8f9aa4;
    for(const [a,b,c,d] of [[x0,z0,x0+0.5,z1],[x1-0.5,z0,x1,z1],[x0,z1-0.5,x1,z1]]){box('P',(a+c)/2,0.2,(b+d)/2,c-a,H,d-b,col);wall(a,b,c,d,H);}
    for(const x of [x0,x1])for(let z=z0;z<=z1;z+=6)box('P',x+(x===x0?0.4:-0.4),0.2,z,0.5,H,0.3,shade(col,0.85));
    box('P',(x0+x1)/2,H+0.2,(z0+z1)/2,x1-x0+1,0.4,z1-z0+1,SLATE);if(mine((x0+x1)/2,(z0+z1)/2))k.P.roof((x0+x1)/2-k.ox,H+0.6,(z0+z1)/2-k.oz,x1-x0+1,5,z1-z0+1,SLATE,false,col);
    ceil(x0,z0,x1,z1,H+0.15,0xb5bcc4);box('P',(x0+x1)/2,H-3.2,z0+0.25,x1-x0,3.4,0.5,col);  // (the open north end, its lintel)
    for(const x of [610,640,670]){track(line(x,z0+2,x,z1-4));buffers(x,z1-3);hl(x,H-1,(z0+z1)/2,22,0.5);}
    sign('DEPOT',(x0+x1)/2,H-1.5,z0+0.05,-1,0.35,0.35);}
  {const x0=580,x1=704,z0=132,z1=224,y=0.2;  // the car park: painted bays, lamps, trees, a few cars you can take
    for(let x=x0+6;x<x1-4;x+=2.8)for(const z of [z0+6,z0+40,z0+52,z1-6])if(!(z===z0+40&&x>x1-30))slab('P',x-0.06,z-5,x+0.06,z+5,y,y+0.02,0xf4f1e8);
    for(const z of [z0+46,z1-22])for(const x of [x0+18,x0+58,x0+98])lampAt(x,z);
    for(const x of [x0+30,x0+80])treeAt(x,z0+20,1);
    const sp=[];for(let x=x0+7.4;x<x1-5;x+=2.8)for(const z of [z0+6,z0+52,z1-6])sp.push([x,z]);
    sp.forEach(([x,z],i)=>{if(r()>0.5)return;const col=pick(CAR_COLS,r);if(!mine(x,z))return;
      if(i%9===4){const c=makeCar(col,pickCarType(r));placeCar(c,x,z,r()<0.5?0:Math.PI);k.cars.push(c);return;}  // (a few you can take; the rest are scenery)
      bakeCar(k.P,sceneryCarType(posRand(x,z,5)),col,x-k.ox,0.2,z-k.oz,r()<0.5?0:Math.PI);wall(x-0.95,z-2.2,x+0.95,z+2.2,1.8);});  // (bakeCar: js/cars.js)
    // its way in from the street on the west side
    slab('P',GPT_SITE.x0*CH+4,168,x0,182,0.2,0.22,0x55585e);}
}

// the distant skyline's stand-ins (js/skyline.js): the building, the tower, the hotel, the shed (in block-local metres)
function terminusFar(cx,cz,add){const ox=(cx+0.5)*CH,oz=(cz+0.5)*CH,at=(x,z)=>Math.floor(x/CH)===cx&&Math.floor(z/CH)===cz;
  const B=(x,y,z,sx,sy,sz)=>{if(at(x,z))add(x-ox,y,z-oz,sx,sy,sz);};
  B(760,0,269,140,24,42);B(760,18,282,12,32,12);B(645,0,263,90,30,54);B(853,0,269,46,18,42);B(760,0,164,76,22,168);B(639,0,67,122,15,90);}

/* ---- the ticket gates: glass paddles that slide open for you with a ticket (one instanced mesh, 1 draw call) ---- */
// Each aisle has two paddles meeting in its middle. With a ticket, the one you walk up to opens; on the lobby side
// it always opens (the way out). Without a ticket the closed ones are solid from the hall's side (gptGateBoxes).
const GPT_GO=GPT_GATES.map(()=>0);  // how open each aisle is, 0..1
const GPT_PADDLES=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:0xcfe6f5,transparent:true,opacity:0.6}),GPT_GATES.length*2);
GPT_PADDLES.frustumCulled=false;scene.add(GPT_PADDLES);
const _gm=new THREE.Matrix4(),_gq=new THREE.Quaternion(),_gp=new THREE.Vector3(),_gs=new THREE.Vector3();
const gptNear=(x,z)=>Math.abs(x-GPT_X)<60&&Math.abs(z-GPT_GZ)<60;
let GPT_SIDE=1;  // which side of the gate line you came to it from: 1 the hall, -1 the lobby (set while you're clear of it)
function updateGptGates(dt){const p=player,near=gptNear(p.x,p.z);if(Math.abs(p.z-GPT_GZ)>1.3)GPT_SIDE=p.z>GPT_GZ?1:-1;GPT_PADDLES.visible=Math.hypot(p.x-GPT_X,p.z-GPT_GZ)<400;if(!GPT_PADDLES.visible)return;
  GPT_GATES.forEach((ax,i)=>{const at=near&&!p.car&&Math.abs(p.x-ax)<0.9&&Math.abs(p.z-GPT_GZ)<2.4&&Math.abs(p.y-GPT_Y)<0.8,want=at&&(p.railTicket||GPT_SIDE<0)?1:0;  // (on the way out it opens for anyone)
    GPT_GO[i]+=(want-GPT_GO[i])*Math.min(1,dt*7);const o=GPT_GO[i];
    for(const s of [-1,1]){const w=0.5*(1-o)+0.06,cx=ax+s*(0.52-w/2);_gp.set(cx,GPT_Y+0.35+0.45,GPT_GZ);_gs.set(w,0.9,0.05);
      GPT_PADDLES.setMatrixAt(i*2+(s>0?1:0),_gm.compose(_gp,_gq,_gs));}});
  GPT_PADDLES.instanceMatrix.needsUpdate=true;}
// the closed paddles as solid boxes, for you on the hall's side without a ticket (collision.js gatherBoxes)
const _gb=GPT_GATES.map(ax=>[ax-0.52,GPT_GZ-0.1,ax+0.52,GPT_GZ+0.1,GPT_Y+1.3,GPT_Y]);
function gptGateBoxes(x,z){return !gptNear(x,z)||player.railTicket||GPT_SIDE<0?[]:_gb.filter((b,i)=>GPT_GO[i]<0.5);}
// by the gates on the hall's side (for the hint), at the ticket counters or a machine (E: buy a ticket)
const nearGptGates=()=>{const p=player;return !p.car&&!p.inside&&p.z>GPT_GZ&&p.z<GPT_GZ+3&&p.x>GPT_GATES[0]-1.5&&p.x<GPT_GATES[GPT_GATES.length-1]+1.5&&Math.abs(p.y-GPT_Y)<0.8;};
const nearRailCounter=()=>{const p=player;if(p.car||p.inside||Math.abs(p.y-GPT_Y)>0.8||p.z<255||p.z>283)return false;return (p.x>732.2&&p.x<735.8)||(p.x>791.4&&p.x<794.8);};


// under the terminus's roofs (no rain drawn): the booking hall, the passengers' lobby and the train shed
function gptIndoor(x,z){return x>GPT_ARCH[0]&&x<GPT_ARCH[1]&&z>GPT_HALL[2]&&z<GPT_HALL[3]||x>GPT_SHED[0]&&x<GPT_SHED[1]&&z>GPT_SHED[2]&&z<GPT_SHED[3];}
export {GPT_SITE,gptAt,GPT_X,GPT_Y,GPT_BED,GPT_PN,GPT_PS,GPT_ISL,GPT_IW,GPT_TR,GPT_AP,GPT_APZ,GPT_SHED,GPT_HALL,
  GPT_ARCH,GPT_GZ,GPT_GATES,GPT_MAP,gptTrackX,terminusBlock,terminusFar,GPT_GO,GPT_PADDLES,_gm,_gq,_gp,_gs,gptNear,
  GPT_SIDE,updateGptGates,_gb,gptGateBoxes,nearGptGates,nearRailCounter,gptIndoor};

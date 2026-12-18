/* ---------- new world cities: the station's hall and forecourt ---------- */
import {clamp} from './util.js';
import {bakePerson} from './cruise.js';
import {SD_PAINT} from './surface.js';
import {trRail,trWall} from './trim.js';
import {FR_CREAM,frKit} from './fronts.js';
import {TK_Y,tkLamp,tkTree} from './townkit.js';
import {seat} from './seats.js';
import {addSpace} from './v2space.js';
import {NRD_PVH,NRD_Y,nrdNear} from './nwroads.js';
import {NRL,NRL_PE} from './nwrail.js';
import {nxwQ} from './nwxway.js';
import {npkGH} from './nwpark.js';
/* Step P4 of docs/new-world-build.md, part 3 (2026-12-17): a city's station as the city sees it, ahead of the railways
   (step S1: the track, platforms and trains, and the hall's inside). The grower keeps the station's ground free
   (js/nwstreets.js: P.stations, 45 m either side of the lines for 170 m); here (nstLayout, from ncyJob in js/nwcity.js,
   before the buildings' plots) it gets:
   - a frame along the line through it (u along it, v across toward the market: the city's side);
   - the hall: a plot (kind 'station', js/nwtown.js levels and builds it) in the line's frame, its front NST_HV from the
     line, its back toward the tracks: a sandstone middle with a great arched window over the entrance, the name in lights,
     brick wings with stone dressings, a clock tower at one end, a glass canopy over the way in;
   - its forecourt: a plot (kind 'forecourt') the hall's width, square to it, from its front out to just short of the
     nearest street on the city's side; beyond that, aprons of paving laid on the ground in 1 m slices out to whichever
     street each meets (a metre on under its pavement), since the streets there needn't run straight; a fountain on the
     hall's middle, trees, lamps, benches, bollards along its front.
   The buildings' plots keep off both (nstKeep, in ncbPlots' barriers, js/nwcityb.js). NST.list: each station's frame for S1. */
const NST_HL=42,NST_HV=40,NST_HD=22,NST_REACH=140;
const NST={list:[],boards:new Map(),tix:new Map()};  // (tix: where you stand to buy a ticket, js/nwtrains.js)  // (boards: the live departures and arrivals boards, drawn by js/nwtrains.js)

// (from ncyJob, before the plots) each of city C's stations: its frame, and its two plots (pushed into the plots by nstPlots)
function* nstLayout(C){NST.list=NST.list.filter(S=>S.city!==C.name);const P=C.G.plan;
  for(const St of P.stations||[]){
    // (the line through it: the plan's railway segment nearest its point)
    let best=null;for(const L of P.rail)for(let i=1;i<L.length;i++){const a=L[i-1],b=L[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz,t=clamp(((St.x-a[0])*dx+(St.z-a[1])*dz)/l2,0,1),px=a[0]+dx*t,pz=a[1]+dz*t,d=Math.hypot(px-St.x,pz-St.z);
      if(!best||d<best.d)best={d,px,pz,ux:dx/Math.sqrt(l2),uz:dz/Math.sqrt(l2)};}
    // (a built railway's station there (js/nwrail.js): its own point and way, so the hall stands square to the track)
    const Rs=NRL.stations.find(q=>q.name===St.name);if(Rs){const [nx,nz]=Rs.E.nrm[Rs.i];best={d:0,px:Rs.p[0],pz:Rs.p[1],ux:nz,uz:-nx};}
    if(!best||best.d>120)continue;
    let {px:ox,pz:oz,ux,uz}=best,vx=-uz,vz=ux;if((C.P.x-ox)*vx+(C.P.z-oz)*vz<0){vx=-vx;vz=-vz;}
    // (the street in front: rays straight out from along the hall's front on the city's side, every 4 m)
    const hx=ox+vx*NST_HV,hz=oz+vz*NST_HV,au=vz,aw=-vx,hits=[];
    for(let u=-NST_HL;u<=NST_HL+0.01;u+=4){const x0=hx+au*u,z0=hz+aw*u;let hit=null;
      for(let s=1;s<NST_REACH;s+=0.5){const x=x0+vx*s,z=z0+vz*s,q=nrdNear(x,z);if(q&&!q.N&&q.E.pv&&q.d<q.C.hw+q.E.pv[q.sg>0?1:0][q.i]+0.3){hit={u,s,x,z,E:q.E,q};break;}}
      hits.push(hit);}
    // (the hall's whole width, its front just short of the nearest street; the rays that reach a street)
    let c=-1;hits.forEach((H,k)=>{if(H&&(c<0||H.s<hits[c].s))c=k;});
    const S={city:C.name,name:St.name,ox,oz,ux,uz,vx,vz,plots:[]};NST.list.push(S);
    let y;if(c>=0){let i=0,j=hits.length-1;while(!hits[i])i++;while(!hits[j])j--;
      const d0=hits[c].s-0.5,uc=(hits[i].u+hits[j].u)/2,hu=(hits[j].u-hits[i].u)/2+2,fx=hx+au*uc+vx*d0,fz=hz+aw*uc+vz*d0,yp=hits[c].q.y+NRD_Y+NRD_PVH-0.04;y=yp+0.02;
      // (square to the hall: its front d0 out from the hall's front, its back a metre under the hall)
      const F={x:fx,z:fz,ux:au,uz:aw,nx:-vx,nz:-vz,hu,y,dep:d0+1,kind:'forecourt',seed:7121,S,bk:[3,3],bb:3,ya:yp,yb:yp};
      // (aprons: where the street is further off than its front, paving on the ground out to its pavement; [u in its frame, depth])
      F.aprons=[];F.uh=-uc;
      // (in 1 m slices, each out to its own street and a metre on under that street's pavement, which hides it)
      for(let u=-hu+0.5;u<hu;u+=1){const x0=fx+au*u,z0=fz+aw*u;for(let s=0;s<70;s+=0.25){const x=x0+vx*s,z=z0+vz*s,q=nrdNear(x,z);if(q&&q.E.pv&&!q.N&&q.d<q.C.hw+q.E.pv[q.sg>0?1:0][q.i]+0.05){if(s>0.2)F.aprons.push([u,s+1]);break;}}}  // (uh: the hall's middle, in its frame)
      S.plots.push(F);S.fore=F;}
    else y=null;
    // the hall: front at (hx, hz) facing the city, its back toward the line
    const Hp={x:hx,z:hz,ux:vz,uz:-vx,nx:-vx,nz:-vz,hu:NST_HL,dep:NST_HD,y:0,kind:'station',seed:5303,S,bk:[4,4],bb:4};
    if(y===null){let m=-1e9;for(const [a,b] of [[-1,0],[1,0],[0,0.5]]){const x=hx+Hp.ux*a*NST_HL+Hp.nx*b*NST_HD,z=hz+Hp.uz*a*NST_HL+Hp.nz*b*NST_HD;m=Math.max(m,nrdNear(x,z)?.y??-1e9);}y=m>-1e8?m:0;}
    Hp.y=y;S.plots.push(Hp);S.hall=Hp;S.y=y;
    // (S1: the railway's station: the footbridge and concourse plot; the hall's grand staircase and its room as floors)
    if(Rs){S.R=Rs;S.plots.push(nstRailPlot(Rs,S.name));const dH=Math.max(0,Rs.yP-y),F=nstFrame(S.name+':hall',Hp);F.keep=[[-NST_HL,NST_HL,-NST_HD,0]];F.floors.push({u0:-13,u1:13,v0:-NST_HD,v1:0,y:0.02});F.ins.push({u0:-13,u1:13,v0:-NST_HD,v1:0,y0:-0.5,y1:14.6});
      if(dH>0.2){const n=Math.ceil(dH/0.17),Ls=n*0.3;F.floors.push({u0:-6,u1:6,v0:-21.4,v1:-21.4+Ls,ax:'v',a:-21.4,y0:dH,b:-21.4+Ls,y1:0},{u0:-6,u1:6,v0:-22.6,v1:-21.4,y:dH});}}
    yield 'station';}}
// (from ncbPlots, js/nwcityb.js) is (x, z) on a station's hall or forecourt (with a margin)? The plots keep off
function nstKeep(x,z,m=2){for(const F of NST.fl)if(F.keep&&Math.abs(x-F.x)<F.R&&Math.abs(z-F.z)<F.R){const [u,v]=nstUV(F,x,z);for(const b of F.keep)if(u>b[0]-m&&u<b[1]+m&&v>b[2]-m&&v<b[3]+m)return true;}  // (a station's building and forecourt, its frame's keep: [u0, u1, v0, v1])
  for(const S of NST.list)for(const P of S.plots){const dx=x-P.x,dz=z-P.z,u=dx*P.ux+dz*P.uz,v=dx*P.nx+dz*P.nz;if(Math.abs(u)<P.hu+m&&v>-m&&v<P.dep+m)return true;
    if(P.aprons)for(const [au,g] of P.aprons)if(Math.abs(u-au)<0.5+m&&v>-g-m&&v<0)return true;}return false;}  // (and its aprons out to the street)
// (from ncbPlots, once its plots are laid) city C's stations' plots into its list, so they're levelled and built like the rest
function nstPlots(C,T){for(const S of NST.list)if(S.city===C.name)for(const P of S.plots)T.plots.push(P);}

// the forecourt (the town kit's frame: u along the street, v toward it, the street's pavement at v 0, the hall at -dep):
// paving, a fountain in the middle, trees, lamps, benches facing the fountain, bollards along the street
function nstForecourt(K,P,k){const {r}=K,L=P.hu,D=P.dep,y0=TK_Y,uh=clamp(P.uh||0,-L+6,L-6);
  K.run(()=>{const Pb=K.P;Pb.box(0,y0,-D/2,L*2,0.06,D,0xc4bcae);
    for(let i=0;i<Math.floor(D/4);i++)Pb.box(0,y0+0.061,-2-i*4,L*2-0.4,0.004,0.12,0xb0a898);  // (bands of darker setts across it)
    const fv=-D/2;Pb.cyl(uh,y0,fv,4.2,0.55,0xb5ab98,20);Pb.cyl(uh,y0+0.55,fv,4.0,0.05,0x4a7a92,20);Pb.cyl(uh,y0,fv,0.7,1.6,0xb5ab98,10,0.5);Pb.cyl(uh,y0+1.6,fv,1.5,0.25,0xb5ab98,12,1.2);Pb.cyl(uh,y0+1.85,fv,0.25,0.9,0xb5ab98,8,0.15);
    K.sol(uh,fv,3.1,3.1,y0+0.6);
    // (aprons: paving laid on the ground out to the street's pavement where it's further off than the front, in 4 m slices)
    for(const [u,g] of P.aprons||[])for(let v=-0.3;v<g;v+=0.5){const v1=Math.min(g,v+0.5),hy=(uu,vv)=>{const [X,Z]=K.W(uu,vv);return Math.max(npkGH(k.ox+X,k.oz+Z)+0.09,vv<0.5?P.y+0.061:-1e9)-(P.y-TK_Y);},a=u-0.5,b=u+0.5;
      nxwQ(Pb,[[a,hy(a,v),v],[b,hy(b,v),v],[b,hy(b,v1),v1],[a,hy(a,v1),v1]],[0,1,0],0xc4bcae);}
    for(const u of [-L+3,L-3])for(let v=-4;v>-D+3;v-=9)tkTree(K,u,v,0.9+r()*0.2);
    for(const u of [-L+6.5,L-6.5])for(const v of [-3,-D+4])tkLamp(Pb,K.G,u,v);
    for(const [u,f] of [[uh-7.5,1],[uh+7.5,-1]]){const v=fv;Pb.box(u,y0,v,0.45,0.42,2.2,0x7a5a3c);Pb.box(u,y0+0.42,v,0.5,0.06,2.2,0x8a6a48);Pb.box(u-f*0.24,y0+0.47,v,0.06,0.48,2.2,0x8a6a48);K.sol(u,v,0.25,1.1,y0+0.5);
      const [X,Z]=K.W(u,v-1),[X2,Z2]=K.W(u,v+1),[FX,FZ]=K.W(u+f,v);seat(k,k.ox+X,k.oz+Z,k.ox+X2,k.oz+Z2,P.y+0.48,FX-(X+X2)/2,FZ-(Z+Z2)/2);}
    for(let u=-L+1;u<=L-1;u+=1.6){Pb.cyl(u,y0,-0.6,0.12,0.8,0x2b3034,8,0.1);K.sol(u,-0.6,0.13,0.13,y0+0.9);}});}
// the hall (frame: u along the line, v toward the forecourt, its front at v 0): a sandstone middle with a great arched window
// over the doors and the name in lights, brick wings, a clock tower at the east end, a glass canopy out over the forecourt.
// (S1, part 2) The middle is a walk-in booking hall (nstHallIn): its walls are pieces round the doors, and at its back a
// grand staircase climbs to a doorway onto the concourse at the platforms' level (dH over the hall's floor)
function nstHall(K,P,k){const {B,G}=K,y0=TK_Y,D=NST_HD,ST=0xcdb994,TR=0xe0d2b2,BR=0x9c4f38,SL=0x4b5058,DK=0x24272c,name=P.S.name.toUpperCase(),R=P.S.R,dH=R?Math.max(0,R.yP-P.y):0;
  K.run(()=>{const Pb=K.P,mw=26,mh=15,ww=26,wh=10.5,vc=-D/2,aw=10,ah=11.5,fz=0.03;
    // the middle: sandstone walls round the hall (doors at the foot of the arch, the doorway to the concourse up the stairs), a slate roof; a band, a cornice
    nstShell(K,{u0:-mw/2,u1:mw/2,v0:-D,v1:0,y0,h:mh,t:0.6,st:'ashlar',c:ST,open:{f:[[-aw/2,aw/2,0,4.2]],b:dH>0.2?[[-6,6,dH,dH+3.8]]:[[-6,6,0,3.8]]},dado:0x6f5a44,up:0xe6dcc4,floor:0xd8d0bf,ceil:0xf3eee2,ch:mh-0.4});
    Pb.roof(0,y0+mh,vc,mw+0.8,4,D+0.8,SL,true,ST);K.sol(0,vc,mw/2,D/2,y0+mh+4,y0+mh-0.2);
    Pb.box(0,y0+5.2,0.1,mw+0.3,0.35,0.25,TR);Pb.box(0,y0+mh-0.5,vc,mw+0.5,0.5,D+0.5,TR);
    // the great arch: its stone frame round the doorway and the window over it (glazed, lit at night)
    for(const s of [-1,1])Pb.box(s*(aw/2+0.3),y0,fz+0.12,0.6,ah+0.6,0.25,TR);Pb.box(0,y0+4.2,fz+0.12,aw,0.35,0.25,TR);
    {const cy=y0+ah-aw/2,n=14;nxwQ(G,[[-aw/2,y0+4.55,fz+0.26],[aw/2,y0+4.55,fz+0.26],[aw/2,cy,fz+0.26],[-aw/2,cy,fz+0.26]],[0,0,1],0x9fb8c4);
      for(let i=0;i<n;i++){const a0=i/n*Math.PI,a1=(i+1)/n*Math.PI;nxwQ(G,[[0,cy,fz+0.26],[Math.cos(a0)*aw/2,cy+Math.sin(a0)*aw/2,fz+0.26],[Math.cos(a1)*aw/2,cy+Math.sin(a1)*aw/2,fz+0.26],[Math.cos(a1)*aw/2,cy+Math.sin(a1)*aw/2,fz+0.26]],[0,0,1],0x9fb8c4);}
      for(const u of [-aw/4,0,aw/4])Pb.box(u,y0+4.55,fz+0.28,0.12,ah-4.55-(u?0.9:0),0.05,DK);for(let y=y0+5.6;y<cy+aw/2-0.5;y+=1.4)Pb.box(0,y,fz+0.28,aw*Math.sqrt(Math.max(0,1-Math.max(0,y-cy)**2/(aw/2)**2)),0.08,0.05,DK);
      // (and from inside: the window as a pale panel with its bars)
      nxwQ(K.I,[[-aw/2,y0+4.6,-0.62],[aw/2,y0+4.6,-0.62],[aw/2,cy,-0.62],[-aw/2,cy,-0.62]],[0,0,-1],0xbcd0da);
      for(let i=0;i<n;i++){const a0=i/n*Math.PI,a1=(i+1)/n*Math.PI;nxwQ(K.I,[[0,cy,-0.62],[Math.cos(a0)*aw/2,cy+Math.sin(a0)*aw/2,-0.62],[Math.cos(a1)*aw/2,cy+Math.sin(a1)*aw/2,-0.62],[Math.cos(a1)*aw/2,cy+Math.sin(a1)*aw/2,-0.62]],[0,0,-1],0xbcd0da);}
      for(const u of [-aw/4,0,aw/4])K.I.box(u,y0+4.6,-0.66,0.1,ah-4.6-(u?0.9:0),0.04,0x5a5048);}
    // the doors: four glazed leaves folded back
    for(const u of [-aw/2+0.1,aw/2-0.1]){const s=Math.sign(u),uu=u-s*0.06;for(const d of [0,1]){const vc2=-0.6-0.55-d*1.15;
      for(const [yy,hh] of [[0,0.25],[3.45,0.15]])Pb.box(uu,y0+yy,vc2,0.08,hh,1.1,0x3a4a40);for(const e of [-0.5,0.5])Pb.box(uu,y0,vc2+e,0.08,3.6,0.1,0x3a4a40);
      for(const f of [1,-1])nxwQ(K.GL,[[uu,y0+0.25,vc2-0.45],[uu,y0+0.25,vc2+0.45],[uu,y0+3.45,vc2+0.45],[uu,y0+3.45,vc2-0.45]],[f,0,0],0xa9c8d4);}}
    // the name in lights over the arch, on a dark board
    {const c=0.16,EK=frKit(k,trWall(0,fz,0,1,mw));EK.face(Pb,mw/2-8.5,mw/2+8.5,y0+ah+0.7,y0+ah+2.0,0.3,0x26352f);EK.text(G,name,mw/2,y0+ah+0.86,0.32,c,FR_CREAM);}
    // the wings: red brick, stone bands and cornice, slate roofs
    for(const s of [-1,1]){const uc=s*(mw/2+ww/2);B.box(uc,y0,vc-1,ww,wh,D-2,BR,'brick');Pb.roof(uc,y0+wh,vc-1,ww+0.6,3,D-1.4,SL,true,BR);K.sol(uc,vc-1,ww/2,(D-2)/2,y0+wh+3);
      Pb.box(uc,y0+3.4,vc-1,ww+0.2,0.3,D-1.8,TR);Pb.box(uc,y0+wh-0.4,vc-1,ww+0.3,0.4,D-1.7,TR);}
    // the clock tower at the east end (+u): brick, stone quoins, a clock on each face, a pyramid roof, a finial
    {const tu=mw/2+ww-3,tv=-4,tw=6,th=26;B.box(tu,y0,tv,tw,th,tw,BR,'brick');for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])Pb.box(tu+a*(tw/2-0.2),y0,tv+b*(tw/2-0.2),0.45,th,0.45,TR);
      Pb.box(tu,y0+th,tv,tw+0.5,0.5,tw+0.5,TR);Pb.cyl(tu,y0+th+0.5,tv,tw*0.74,6,SL,4,0.05);Pb.tube(tu,y0+th+6.3,tv,tu,y0+th+8,tv,0.05,0.05,0x2a2a2a,4);K.sol(tu,tv,tw/2,tw/2,y0+th);
      const cy=y0+th-3.2;for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]])nstClock(Pb,G,tu+nx*(tw/2+0.03),cy,tv+nz*(tw/2+0.03),nx,nz,1.6);}
    // the canopy: slim iron columns, a glass roof sloping down from the hall's front out over the forecourt
    {const cw=22,cv=6;for(const u of [-cw/2,-cw/6,cw/6,cw/2]){Pb.cyl(u,y0,cv-0.3,0.14,4.4,0x2f3a36,8,0.11);K.sol(u,cv-0.3,0.15,0.15,y0+4.4);}
      Pb.box(0,y0+4.4,cv-0.3,cw+0.6,0.25,0.3,0x2f3a36);for(const n of [[0,1,0],[0,-1,0]])nxwQ(G,[[-cw/2-0.3,y0+5.3,0.3],[cw/2+0.3,y0+5.3,0.3],[cw/2+0.3,y0+4.6,cv],[-cw/2-0.3,y0+4.6,cv]],n,0xb8ccd4);}
    // lamps either side of the way in
    for(const u of [-8,8])tkLamp(Pb,K.G,u,2.2);
    nstHallIn(K,P,k,dH);});}
// a clock face (a lit disc facing (nx, nz)) with its hands
function nstClock(Pb,G,x,y,z,nx,nz,r){G.tube(x,y,z,x+nx*0.05,y,z+nz*0.05,r,r,0xfff2c8,16);const hx=-nz,hz=nx,o=0.08;
  Pb.tube(x+nx*o,y,z+nz*o,x+nx*o,y+r*0.7,z+nz*o,r*0.04,r*0.04,0x24272c,4);Pb.tube(x+nx*o,y,z+nz*o,x+nx*o+hx*r*0.47,y-r*0.12,z+nz*o+hz*r*0.47,r*0.045,r*0.045,0x24272c,4);}

/* ---------- railway stations (step S1, part 2, 2026-12-17) ----------
   The owner: no more basic stations; buildings with amenities, ticket counters. Each station of a built railway
   (js/nwrail.js: NRL.stations, platforms and canopies or a train shed drawn with the track) gets here:
   - a footbridge over the tracks, covered and glazed, with stairs down to both platforms (plot kind 'stn' in the station's
     frame, u along the line, v toward the town or city, its level the platforms'; not levelled: P.nl);
   - in a town, a station building on the town's side, on the platform (kind 'stnT', levelled to the platforms' height):
     a booking hall (two ticket windows with clerks, ticket machines, a departures board, a clock, benches, a newsagent's
     stand, the toilets' doors), the ticket office behind its windows, a café opening off the hall (counter, coffee
     machine, cakes, tables you sit at), doors onto the platform; a forecourt in front (paving, parking bays, a taxi
     rank, bikes, benches, trees, lamps, the station's sign);
   - in a city (Kingsford Central), the hall made walk-in (nstHallIn: four ticket windows, machines, an information desk,
     a café, a newsagent, a bakery, departures and arrivals boards, a hanging clock, benches) and a grand staircase up to
     a concourse at the platforms' level (in the 'stn' plot), under the train shed.
   Walkable floors (stairs, decks, the concourse) and rooms are frames (NST.fl: nstFloor in nwGround; a space: nstCeil,
   nstIn, so no rain falls and the camera stays under ceilings). Insides are drawn on the tiles' indoor mesh (k.I: lit
   evenly, no shadows), glass on k.GL. The ticket windows sell tickets from part 4. */
const NST_DY=5.0,NST_RISE=0.172,NST_TREAD=0.28,NST_SW=2.4;  // (the footbridge's deck over the platforms; its stairs' step and width)
NST.fl=[];
// frames: walkable floors and rooms in a plot's frame (its kit coords: W(u, v) = [x - u nz - v nx, z + u nx - v nz]); heights over F.y
function nstFrame(key,P){NST.fl=NST.fl.filter(F=>F.key!==key);const F={key,x:P.x,z:P.z,nx:P.nx,nz:P.nz,y:P.y,R:P.fr||180,floors:[],ins:[]};NST.fl.push(F);return F;}
const nstUV=(F,x,z)=>{const dx=x-F.x,dz=z-F.z;return [-dx*F.nz+dz*F.nx,-(dx*F.nx+dz*F.nz)];};
// the highest floor at (x, z) no higher than lim (nwGround), or null
function nstFloor(x,z,lim){let best=null;for(const F of NST.fl){const dx=x-F.x,dz=z-F.z;if(dx*dx+dz*dz>F.R*F.R)continue;const [u,v]=nstUV(F,x,z);
    for(const f of F.floors){if(u<f.u0||u>f.u1||v<f.v0||v>f.v1)continue;let y=f.y;if(f.ax){const c=f.ax==='u'?u:v;y=f.y0+(f.y1-f.y0)*clamp((c-f.a)/(f.b-f.a),0,1);}y+=F.y;if(y<=lim+0.01&&(best===null||y>best))best=y;}}
  return best;}
// the ceiling of the room (x, z, y) is in, or null
function nstRoom(x,z,y){if(y===undefined)return null;for(const F of NST.fl){const dx=x-F.x,dz=z-F.z;if(dx*dx+dz*dz>F.R*F.R)continue;const [u,v]=nstUV(F,x,z);
    for(const b of F.ins)if(u>b.u0&&u<b.u1&&v>b.v0&&v<b.v1&&y>F.y+b.y0-0.6&&y<F.y+b.y1)return F.y+b.y1;}return null;}
const nstIn=(x,z,y)=>nstRoom(x,z,y)!==null;
function nstCeil(x,z,y){const c=nstRoom(x,z,y);return c===null?null:c-0.15;}

// a room's shell in a kit frame: walls round u0..u1 x v0..v1 (their outer faces), its floor at y0, h high, t thick: the outside
// in style st and colour c on B; openings per side, o.open.f (v1), b (v0), l (u0), r (u1): [a0, a1, ya, yb] (a along the side, ya
// and yb over the floor); o.skip: sides not built; o.low: {side: height} below which a side is a partition (plain both ways,
// on the indoor mesh); inside, linings on I (a dado to 1.2 m, the wall over it), the openings' reveals, the floor, a ceiling
// at o.ch (h - 0.05); solid
function nstShell(K,o){const {u0,u1,v0,v1,y0,h,t=0.5,st,c}=o,dado=o.dado??0x3f6b55,up=o.up??0xe9e1cc,I=K.I,B=K.B,ch=o.ch??h-0.05;
  const sides=[['f',v1,1,true],['b',v0,-1,true],['l',u0,-1,false],['r',u1,1,false]];
  for(const [sd,pos,sg,alU] of sides){if(o.skip&&o.skip.includes(sd))continue;const A0=alU?u0:v0,A1=alU?u1:v1,ops=(o.open&&o.open[sd])||[],low=o.low&&o.low[sd]||0,mid=pos-sg*t/2,L=pos-sg*(t+0.015);
    const at=(a,y,p)=>alU?[a,y,p]:[p,y,a],nIn=alU?[0,0,-sg]:[-sg,0,0];
    // (a solid piece of the wall from a0 to a1, ya to yb over the floor: below `low` a partition, above it the outside)
    const piece=(a0,a1,ya,yb)=>{if(a1-a0<0.01||yb-ya<0.01)return;const cuts=low>ya&&low<yb?[[ya,low],[low,yb]]:[[ya,yb]];
      for(const [p,q] of cuts){const part=q<=low+1e-6,M=part?I:B,col=part?up:c,sty=part?undefined:st;
        if(alU)M.box((a0+a1)/2,y0+p,mid,a1-a0,q-p,t,col,sty);else M.box(mid,y0+p,(a0+a1)/2,t,q-p,a1-a0,col,sty);
        if(!part)for(const [lp,lq,lc] of [[p,Math.min(q,1.2),dado],[Math.max(p,1.2),q,up]])if(lq-lp>0.01)nxwQ(I,[at(a0,y0+lp,L),at(a1,y0+lp,L),at(a1,y0+lq,L),at(a0,y0+lq,L)],nIn,lc);}
      if(alU)K.sol((a0+a1)/2,mid,(a1-a0)/2,t/2,y0+yb,ya>0?y0+ya:undefined);else K.sol(mid,(a0+a1)/2,t/2,(a1-a0)/2,y0+yb,ya>0?y0+ya:undefined);};
    const br=[A0,A1];for(const q of ops)br.push(q[0],q[1]);br.sort((a,b)=>a-b);
    for(let e=0;e+1<br.length;e++){const a0=br[e],a1=br[e+1],m=(a0+a1)/2,q=ops.find(q=>m>q[0]&&m<q[1]);if(!q){piece(a0,a1,0,h);continue;}
      piece(a0,a1,0,q[2]);piece(a0,a1,q[3],h);
      // (its reveals: the sides, the head, the sill)
      const pi=pos-sg*t,po=pos,rv=up;
      if(a0===q[0])nxwQ(I,[at(a0,y0+q[2],pi),at(a0,y0+q[2],po),at(a0,y0+q[3],po),at(a0,y0+q[3],pi)],alU?[1,0,0]:[0,0,1],rv);
      if(a1===q[1])nxwQ(I,[at(a1,y0+q[2],pi),at(a1,y0+q[2],po),at(a1,y0+q[3],po),at(a1,y0+q[3],pi)],alU?[-1,0,0]:[0,0,-1],rv);
      nxwQ(I,[at(a0,y0+q[3],pi),at(a1,y0+q[3],pi),at(a1,y0+q[3],po),at(a0,y0+q[3],po)],[0,-1,0],rv);
      if(q[2]>0.01)nxwQ(I,[at(a0,y0+q[2],pi),at(a1,y0+q[2],pi),at(a1,y0+q[2],po),at(a0,y0+q[2],po)],[0,1,0],rv);}}
  const iu0=u0+(o.skip&&o.skip.includes('l')?0:t),iu1=u1-(o.skip&&o.skip.includes('r')?0:t),iv0=v0+t,iv1=v1-t;
  if(o.floor!==null)nxwQ(I,[[iu0,y0+0.02,iv0],[iu1,y0+0.02,iv0],[iu1,y0+0.02,iv1],[iu0,y0+0.02,iv1]],[0,1,0],o.floor??0xcfc6b4);
  nxwQ(I,[[iu0,y0+ch,iv0],[iu1,y0+ch,iv0],[iu1,y0+ch,iv1],[iu0,y0+ch,iv1]],[0,-1,0],o.ceil??0xf1ece0);
  return {iu0,iu1,iv0,iv1};}
// small kit pieces for insides (on M, kit coords)
const nstTxt=(K,M,str,u,y,v,nu,nv,c,col)=>{const L=str.length*4*c;frKit(K.k,trWall(u,v,nu,nv,L)).text(M,str,L/2,y,0.02,c,col);};
// a board on a wall (or hanging) facing (nu, nv): a dark panel with lines of lit text, a title first
function nstBoard(K,u,y,v,nu,nv,w,lines,o={}){const I=K.I,G=K.G,hb=0.5+lines.length*0.42,F=trWall(u,v,nu,nv,w),EK=frKit(K.k,F);
  EK.slab(I,0,w,y,y+hb,-0.08,0.02,o.bg??0x1b1f26,'ftlrb');
  // (a live board, o.live {P (the plot), S (the station), kind 'dep' or 'arr'}: only its title here; js/nwtrains.js draws its
  // rows on a picture just in front, registered in world terms in NST.boards)
  if(o.live){EK.text(G,lines[0],w/2,y+hb-0.42,0.03,0.07,0xf6f2e6);const L=o.live,k=K.k,[X,Z]=K.W(u,v),[X2,Z2]=K.W(u+nu,v+nv),nl=Math.hypot(X2-X,Z2-Z)||1,nx=(X2-X)/nl,nz=(Z2-Z)/nl,h=hb-0.62;
    NST.boards.set(L.S.name+'|'+L.kind,{S:L.S,kind:L.kind,x:k.ox+X+nx*0.035,z:k.oz+Z+nz*0.035,y:L.P.y-TK_Y+y+0.08+h/2,nx,nz,w:w-0.2,h,rows:lines.length-1});return;}
  lines.forEach((ln,q)=>{const c=q===0?0.07:0.055;EK.text(G,ln,w/2,y+hb-0.42-q*0.42,0.03,c,q===0?0xf6f2e6:(o.col??0xffb84a));});}
// where you stand to buy a ticket at station S (a ticket window's or a machine's): the frame's rectangle u0..u1, v0..v1,
// kept in world terms (its four corners) in NST.tix
function nstTix(K,P,S,u0,u1,v0,v1){const k=K.k,c=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]].map(([u,v])=>{const [X,Z]=K.W(u,v);return [k.ox+X,k.oz+Z];});
  NST.tix.set(S.name+'|'+u0+'|'+v0,{S,c,y:P.y});}
// a bench at (u, v) along u (or v, if alongV), seat facing (fu, fv); a seat you sit on
function nstBench(K,k,P,M,u,v,len,fu,fv,alongV){const y=TK_Y,c=0x7a5a3c,m=0x2e3236;
  if(!alongV){M.box(u,y+0.42,v,len,0.06,0.48,c);M.box(u,y+0.48,v-fv*0.24,len,0.45,0.06,c);for(const e of [-len/2+0.15,len/2-0.15])M.box(u+e,y,v,0.06,0.42,0.44,m);K.sol(u,v,len/2,0.26,y+0.5);}
  else{M.box(u,y+0.42,v,0.48,0.06,len,c);M.box(u-fu*0.24,y+0.48,v,0.06,0.45,len,c);for(const e of [-len/2+0.15,len/2-0.15])M.box(u,y,v+e,0.44,0.42,0.06,m);K.sol(u,v,0.26,len/2,y+0.5);}
  const a=alongV?[u,v-len/2+0.2]:[u-len/2+0.2,v],b=alongV?[u,v+len/2-0.2]:[u+len/2-0.2,v],[X,Z]=K.W(...a),[X2,Z2]=K.W(...b),[FX,FZ]=K.W(u+fu,v+fv),[CX,CZ]=K.W(u,v);
  seat(k,k.ox+X,k.oz+Z,k.ox+X2,k.oz+Z2,P.y+0.48,FX-CX,FZ-CZ);}
// a night light at kit (u, y, v) (k.hlamps: world), and a glowing fitting on G
function nstLight(K,k,P,u,y,v,reach=14,str=0.45){const [X,Z]=K.W(u,v);k.hlamps.push(k.ox+X,P.y+(y-TK_Y),k.oz+Z,reach,str);}
// a person standing or sitting at (u, v) facing (fu, fv), baked on the indoor mesh (staff: crew colours)
const nstMan=(K,u,v,fu,fv,pose,crew,y=TK_Y,sh)=>bakePerson(K.I,u,y,v,fu,fv,pose,K.r,crew,sh);
const NST_STAFF=[0x1f3a63,0x22252b,0x3a2a1e];  // (the railway's uniform: navy, dark trousers)

// a station's plots: from its railway station R (js/nwrail.js), the footbridge's ('stn': in the station's frame at the
// line's middle, kit v toward R.side); a town's building and forecourt ('stnT'); and their frames' floors and rooms
function nstRailPlot(R,key){const E=R.E,[nx,nz]=E.nrm[R.i],P={x:R.p[0],z:R.p[1],nx:-R.side*nx,nz:-R.side*nz,hu:R.L,dep:0.5,y:R.yP,kind:'stn',R,nl:true,seed:9091,fr:R.L+30};
  P.ux=-P.nz;P.uz=P.nx;const F=nstFrame(key+':stn',P),uf=R.fbU,pb=R.pb,DY=NST_DY,n=Math.ceil(DY/NST_RISE),Ls=n*NST_TREAD;
  F.floors.push({u0:uf-1.5,u1:uf+1.5,v0:-(pb-0.2),v1:pb-0.2,y:DY});
  for(const sg of [-1,1]){const va=sg*(pb-2.7),vb=sg*(pb-0.3);F.floors.push({u0:uf+1.4,u1:uf+1.5+Ls,v0:Math.min(va,vb),v1:Math.max(va,vb),ax:'u',a:uf+1.5,y0:DY,b:uf+1.5+Ls,y1:0});}
  F.ins.push({u0:uf-1.5,u1:uf+1.5,v0:-(pb-0.2),v1:pb-0.2,y0:DY-0.3,y1:DY+2.55});
  if(R.shed)F.ins.push({u0:-75,u1:75,v0:-(pb+0.6),v1:pb+0.6,y0:-2,y1:6.4});  // (under the train shed: no rain)
  if(R.city)F.floors.push({u0:-13,u1:13,v0:pb-0.3,v1:NST_HV-NST_HD+0.3,y:0});  // (the concourse, out to the hall's back)
  return P;}
// (from ntwFinish, js/nwtown.js) town T's station, if a built railway has one there: the footbridge's plot and the building's
function nstTownPlots(T){const R=NRL.stations.find(q=>q.kind==='town'&&q.name===T.name);if(!R)return [];const E=R.E,[nx,nz]=E.nrm[R.i],key=T.name;
  const out=[nstRailPlot(R,key)],D=32,o=R.pb+D,x=R.p[0]+nx*R.side*o,z=R.p[1]+nz*R.side*o;
  const Q={x,z,nx:-R.side*nx,nz:-R.side*nz,hu:20,dep:D,y:R.yP,kind:'stnT',R,seed:4417,bk:[3,3],bb:0.01};Q.ux=-Q.nz;Q.uz=Q.nx;
  // (its front's two ends: if a street's there, no higher than its pavement, as a plot's)
  {const ys=[-1,1].map(sd=>{const px=x+Q.ux*sd*Q.hu,pz=z+Q.uz*sd*Q.hu,q=nrdNear(px,pz);return q&&!q.N&&q.d<q.C.hw+6?q.y+NRD_Y+(q.E.pv&&q.E.pv[q.sg>0?1:0][q.i]>0?NRD_PVH:0)-0.04:null;});
    if(ys[0]!==null||ys[1]!==null){Q.ya=ys[0]??ys[1];Q.yb=ys[1]??ys[0];}}
  const F=nstFrame(key+':bld',Q);F.keep=[[-20,20,-D,0]];F.floors.push({u0:-18,u1:18,v0:-D,v1:-20,y:0.02});  // (its floor: the ground's 5 m grid dips toward the track beside it)
 F.ins.push({u0:-10,u1:10,v0:-D,v1:-20,y0:0,y1:6.95},{u0:-18,u1:-10,v0:-D,v1:-20,y0:0,y1:3.45},{u0:10,u1:18,v0:-D,v1:-20,y0:0,y1:3.45});
  out.push(Q);return out;}

// the footbridge and what's in the station's frame (plot 'stn'): a deck NST_DY over the platforms from back to back,
// walls of panels with glazing over them, a roof, lights; stairs down to each platform along u from its +u side; a city's
// concourse from the platform's back to the hall's; a town's shelter on the far platform
function nstDraw(K,P,k){const R=P.R,pb=R.pb,uf=R.fbU,DY=NST_DY,y0=TK_Y,n=Math.ceil(DY/NST_RISE),rise=DY/n,Ls=n*NST_TREAD,ub=uf+1.5,GR=0x2e4a3c,CR=0xe9e4d6;
  K.run(()=>{const Pb=K.P,I=K.I,GL=K.GL,G=K.G,yd=y0+DY,W=pb-0.2;
    // the deck: its floor, edges and underside (lit as if facing up)
    Pb.box(uf,yd-0.5,0,3.0,0.5,2*W,0x8a8f94);nxwQ(I,[[uf-1.45,yd+0.01,-W],[uf+1.45,yd+0.01,-W],[uf+1.45,yd+0.01,W],[uf-1.45,yd+0.01,W]],[0,1,0],0xb7ab92);
    nxwQ(I,[[uf-1.5,yd-0.5,-W],[uf+1.5,yd-0.5,-W],[uf+1.5,yd-0.5,W],[uf-1.5,yd-0.5,W]],[0,-1,0],0x7a8086);
    // its walls: panels to 1.1 m, glazing to 2.5, posts every 2 m; on the +u side open where the stairs come up
    const gaps=[-1,1].map(sg=>[Math.min(sg*(pb-2.7),sg*(pb-0.3)),Math.max(sg*(pb-2.7),sg*(pb-0.3))]);
    for(const su of [-1,1]){const u=uf+su*1.45,segs=[[-W,W]];
      if(su>0){segs.length=0;let a=-W;for(const [g0,g1] of gaps.sort((p,q)=>p[0]-q[0])){if(g0>a)segs.push([a,g0]);a=g1;}if(a<W)segs.push([a,W]);}
      for(const [a,b] of segs){Pb.box(u,yd,(a+b)/2,0.12,1.1,b-a,GR);K.sol(u,(a+b)/2,0.1,(b-a)/2,yd+2.5,yd-0.2);
        for(const d of [1,-1])nxwQ(GL,[[u,yd+1.1,a],[u,yd+1.1,b],[u,yd+2.5,b],[u,yd+2.5,a]],[d,0,0],0x9fc0cc);
        for(let v=a;v<=b+0.01;v+=2)Pb.box(u,yd+1.1,Math.min(v,b),0.1,1.45,0.1,GR);}}
    for(const sv of [-1,1]){Pb.box(uf,yd,sv*W,3.0,2.5,0.12,GR);K.sol(uf,sv*W,1.5,0.1,yd+2.5,yd-0.2);}
    Pb.box(uf,yd+2.55,0,3.5,0.18,2*W+0.4,0x4d5560);nxwQ(I,[[uf-1.5,yd+2.54,-W],[uf+1.5,yd+2.54,-W],[uf+1.5,yd+2.54,W],[uf-1.5,yd+2.54,W]],[0,-1,0],0xe8e2d2);
    for(let v=-W+3;v<W;v+=5){G.box(uf,yd+2.38,v,0.9,0.12,0.25,0xfff4d8);nstLight(K,k,P,uf,yd+2.2,v,9,0.35);}
    // its columns on the platforms
    for(const sv of [-1,1])for(const su of [-1,1]){const v=sv*(NRL_PE+1.3),u=uf+su*1.2;Pb.cyl(u,y0,v,0.16,DY-0.5,GR,8,0.13);K.sol(u,v,0.18,0.18,yd-0.5);}
    // the stairs down to each platform: treads, a stringer each side, balustrades, the soffit under them, an end under the deck
    for(const sv of [-1,1]){const va=Math.min(sv*(pb-2.7),sv*(pb-0.3)),vb=Math.max(sv*(pb-2.7),sv*(pb-0.3)),vm=(va+vb)/2;
      for(let q=0;q<n-1;q++){const top=y0+DY-(q+1)*rise;Pb.box(ub+(q+0.5)*NST_TREAD,top-0.22,vm,NST_TREAD,0.22,vb-va,q%2?0xa39d92:0x9a948a);}
      for(const v of [va,vb]){const nn=[0,0,v===va?-1:1];nxwQ(Pb,[[ub,yd+0.15,v],[ub+Ls,y0+0.15,v],[ub+Ls,y0,v],[ub,yd-0.6,v]],nn,GR);
        trRail(Pb,v===va?[ub,yd,v]:[ub+Ls,y0,v],v===va?[ub+Ls,y0,v]:[ub,yd,v],nn,GR,0);
        K.sol(ub+Ls/2,v,Ls/2,0.08,yd+1.1,y0-0.3);}
      nxwQ(Pb,[[ub,yd-0.6,va],[ub+Ls,y0,va],[ub+Ls,y0,vb],[ub,yd-0.6,vb]],[0.5,-1,0],0x7a8086);
      Pb.box(ub+0.05,y0,vm,0.1,DY-0.5,vb-va,GR);K.sol(ub+0.1,vm,0.1,(vb-va)/2,yd-0.5);}
    // a town's far platform: a glazed shelter with a bench; the platforms' numbers by the stairs
    if(!R.city){const v=-(pb-1.0),u=-6;Pb.box(u,y0,v-0.9,6,2.5,0.1,GR);K.sol(u,v-0.9,3,0.1,y0+2.5);for(const s of [-1,1]){for(const d of [1,-1])nxwQ(GL,[[u+s*3,y0+0.3,v-0.9],[u+s*3,y0+0.3,v+0.7],[u+s*3,y0+2.4,v+0.7],[u+s*3,y0+2.4,v-0.9]],[d,0,0],0x9fc0cc);Pb.box(u+s*3,y0,v-0.1,0.1,2.5,0.1,GR);K.sol(u+s*3,v-0.1,0.06,0.8,y0+2.5);}
      Pb.box(u,y0+2.5,v-0.1,6.4,0.12,2.0,0x4d5560);nstBench(K,k,P,Pb,u,v-0.5,4.5,0,1);G.box(u,y0+2.38,v,1.2,0.1,0.2,0xfff4d8);nstLight(K,k,P,u,y0+2.2,v,8,0.3);}
    for(const sv of [-1,1]){const v=sv*(pb-1.5),num=(sv>0)===true?'1':'2',F=trWall(ub+Ls+0.6,v,1,0,0.9),EK=frKit(k,F);Pb.cyl(ub+Ls+0.6,y0,v,0.05,2.6,GR,6);EK.slab(Pb,0,0.9,y0+2.0,y0+2.8,-0.04,0.03,0x1f3f6e,'ftlrb');EK.text(G,num,0.45,y0+2.15,0.04,0.1,0xf4f1e8);}
    // a city's concourse: from the platform's back to the hall's, at the platforms' level: paving on a stone base, railings at its ends
    if(R.city){const v0=pb-0.2,v1=NST_HV-NST_HD+0.05;Pb.box(0,y0-6,(v0+v1)/2,26,6,v1-v0,0xb9b2a5);nxwQ(I,[[-13,y0+0.01,v0],[13,y0+0.01,v0],[13,y0+0.01,v1],[-13,y0+0.01,v1]],[0,1,0],0xc9c1b0);
      for(const su of [-1,1]){trRail(Pb,[su*13,y0,su>0?v0:v1],[su*13,y0,su>0?v1:v0],[su,0,0],GR,0);K.sol(su*13,(v0+v1)/2,0.1,(v1-v0)/2,y0+1.05,y0-0.5);}
      nstBench(K,k,P,Pb,-8,v0+3.4,3,0,-1);nstBench(K,k,P,Pb,8,v0+3.4,3,0,-1);
      Pb.cyl(0,y0,v0+3.4,0.1,3.4,GR,8);nstClock(Pb,G,0,y0+3.9,v0+3.35,0,-1,0.5);nstClock(Pb,G,0,y0+3.9,v0+3.45,0,1,0.5);}});}
// the city hall's inside (kit frame of the hall: its front v 0, its back v -22, 26 m wide): the grand staircase at the back up dH
// to the concourse's doorway; the ticket office along the left (four windows, clerks), ticket machines, an information desk;
// along the right a bakery, a café and a newsagent's kiosk, the toilets; departures and arrivals boards over the doorway, a
// clock hanging in the middle, benches, a coffered ceiling with lamps, people
function nstHallIn(K,P,k,dH){const I=K.I,G=K.G,GL=K.GL,y0=TK_Y,R=P.S.R,WD=0x6b4a2e,MB=0xd9d1c0,GR=0x2e4a3c,ch=14.6,vb=-21.4;
  // the grand staircase: a flight 12 m wide from the doorway down into the hall, balustrades each side with brass rails
  if(dH>0.2){const n=Math.ceil(dH/0.17),r=dH/n,T=0.3,Ls=n*T;
    for(let q=0;q<n;q++)I.box(0,y0,vb+(q+0.5)*T,12,dH-q*r,T,q%2?MB:0xd0c8b6);
    for(const s of [-1,1]){const u=s*6.15;for(const d of [1,-1])nxwQ(I,[[u+d*0.15,y0,vb],[u+d*0.15,y0,vb+Ls],[u+d*0.15,y0+1.05,vb+Ls],[u+d*0.15,y0+dH+1.05,vb]],[d,0,0],0xc8bea8);
      nxwQ(I,[[u-0.15,y0+dH+1.05,vb],[u+0.15,y0+dH+1.05,vb],[u+0.15,y0+1.05,vb+Ls],[u-0.15,y0+1.05,vb+Ls]],[0,1,0.2],0xb08d3c);
      K.sol(u,vb+Ls/2,0.16,Ls/2,y0+dH+1.05);I.cyl(u,y0,vb+Ls+0.2,0.22,1.4,0xc8bea8,8);G.cyl(u,y0+1.4,vb+Ls+0.2,0.2,0.4,0xfff0c8,8);}}
  // the ticket office: a partition with four windows (glass), a counter ledge, TICKETS over it; behind, a desk, screens, clerks, shelves
  {const u=-8.4,va=-16,vz=-3,wins=[-14,-11,-8,-5],ht=3.2;
    const br=[va];for(const w of wins)br.push(w-0.8,w+0.8);br.push(vz);
    for(let e=0;e+1<br.length;e++){const a=br[e],b=br[e+1],win=e%2===1;if(win){I.box(u,y0,(a+b)/2,0.2,1.05,b-a,WD);I.box(u,y0+2.3,(a+b)/2,0.2,ht-2.3,b-a,WD);for(const d of [1,-1])nxwQ(GL,[[u,y0+1.05,a],[u,y0+1.05,b],[u,y0+2.3,b],[u,y0+2.3,a]],[d,0,0],0xa9c8d4);}
      else I.box(u,y0,(a+b)/2,0.2,ht,b-a,WD);}
    K.sol(u,(va+vz)/2,0.12,(vz-va)/2,y0+ht);for(const v of [va,vz]){I.box((u-12.4)/2,y0,v,12.4+u,ht,0.2,WD);K.sol((u-12.4)/2,v,(12.4+u)/2,0.12,y0+ht);}
    I.box(u+0.25,y0+1.0,(va+vz)/2,0.4,0.06,vz-va-0.4,0x8a6a48);nxwQ(I,[[-12.4,y0+ht,va],[u,y0+ht,va],[u,y0+ht,vz],[-12.4,y0+ht,vz]],[0,-1,0],0xf1ece0);nxwQ(I,[[-12.4,y0+ht+0.01,va],[u,y0+ht+0.01,va],[u,y0+ht+0.01,vz],[-12.4,y0+ht+0.01,vz]],[0,1,0],0x8a6a48);
    nstBoard(K,u+0.13,y0+2.35,(va+vz)/2,1,0,6,['TICKETS']);
    I.box(u-0.6,y0,(va+vz)/2,0.7,0.95,vz-va-0.6,0x5a3c24);for(const w of wins){G.box(u-0.7,y0+0.95,w-0.3,0.05,0.35,0.45,0x9fd2ff);nstMan(K,u-1.3,w,1,0,'sit',NST_STAFF,y0,0.5);I.cyl(u-1.3,y0,w,0.22,0.5,0x2e3236,8);}
    I.box(-12.1,y0,(va+vz)/2,0.5,2.2,10,0x6b4a2e);for(let q=0;q<8;q++)I.box(-11.95,y0+0.6+(q%4)*0.4,va+2+Math.floor(q/4)*5+(q%3),0.3,0.25,1.2,[0xd8cfa8,0x9a3b30,0x2f5a8a][q%3]);
    G.box(-10.4,y0+ht-0.08,(va+vz)/2,1.2,0.05,8,0xfff4d8);nstLight(K,k,P,-10.4,y0+ht-0.3,(va+vz)/2,9,0.35);
    // (a queue's brass posts and ropes in front of the windows)
    for(let q=0;q<5;q++){I.cyl(u+2.2,y0,-14+q*2.25,0.05,0.95,0xb08d3c,6);if(q<4)I.tube(u+2.2,y0+0.85,-14+q*2.25,u+2.2,y0+0.75,-14+(q+1)*2.25,0.03,0.03,0x8a1f2a,4);}
    nstMan(K,u+0.9,-11,-1,0,'stand',null);nstMan(K,u+1.0,-5,-1,0,'stand',null);if(R)nstTix(K,P,R,u+0.1,u+1.9,va+1,vz-1);}
  // ticket machines along the left wall by the stairs
  for(const v of [-20.4,-19.0,-17.6]){I.box(-12.0,y0,v,0.55,1.75,1.0,0xb83a2a);G.box(-11.71,y0+1.1,v,0.02,0.45,0.6,0x9fd2ff);K.sol(-12.0,v,0.3,0.52,y0+1.8);}
  nstBoard(K,-12.35,y0+2.3,-19,1,0,3.4,['TICKET MACHINES'],{col:0xf6f2e6});if(R)nstTix(K,P,R,-11.75,-10.4,-21,-17);
  // the information desk
  {const u=-4.5,v=-6;I.cyl(u,y0,v,1.2,1.0,0x6b4a2e,16);I.cyl(u,y0+1.0,v,1.3,0.06,0x8a6a48,16);K.sol(u,v,1.1,1.1,y0+1.05);nstMan(K,u,v,0,1,'stand',NST_STAFF);
    I.cyl(u,y0+1.06,v,0.06,2.0,0x2e3236,6);G.cyl(u,y0+3.0,v,0.45,0.5,0x3a7bd5,12);nstTxt(K,G,'I',u,y0+3.07,v+0.47,0,1,0.07,0xffffff);nstTxt(K,G,'I',u,y0+3.07,v-0.47,0,-1,0.07,0xffffff);}
  // kiosks along the right wall: a bakery, a café, a newsagent's (each a counter facing the hall, goods, someone serving, a sign)
  const kiosk=(va,vz,name,goods,col)=>{const u=8.6,vm=(va+vz)/2;I.box(u,y0,vm,0.6,1.05,vz-va,col);I.box(u,y0+1.05,vm,0.7,0.05,vz-va+0.1,0xd8cfc0);K.sol(u,vm,0.35,(vz-va)/2,y0+1.1);
    for(const e of [va,vz]){I.box((u+12.4)/2,y0,e,12.4-u,3.0,0.15,col);K.sol((u+12.4)/2,e,(12.4-u)/2,0.1,y0+3);}
    nxwQ(I,[[u-0.3,y0+3.0,va],[12.4,y0+3.0,va],[12.4,y0+3.0,vz],[u-0.3,y0+3.0,vz]],[0,1,0],col);nxwQ(I,[[u-0.3,y0+2.98,va],[12.4,y0+2.98,va],[12.4,y0+2.98,vz],[u-0.3,y0+2.98,vz]],[0,-1,0],0xf1ece0);
    nstBoard(K,u-0.32,y0+2.2,vm,-1,0,Math.min(vz-va-0.4,4.5),[name],{bg:col,col:0xfff4d8});goods(u,vm);nstMan(K,u+1.2,vm,-1,0,'stand',[0xf2eee4,0x2a2c30,0x5a3a22]);G.box(u+1.5,y0+2.9,vm,1.2,0.05,0.8,0xfff4d8);};
  kiosk(-20.8,-17,'BAKERY',(u,vm)=>{for(let q=0;q<6;q++)I.blob(u+0.05,y0+1.1,vm-1.2+q*0.48,0.32,0.14,0.18,[0xc89a5a,0xb07838,0xd8b070][q%3]);I.box(12.2,y0,vm,0.4,1.9,3.2,0x6b4a2e);},0x7a3b2a);
  kiosk(-16,-9.5,'CAFE',(u,vm)=>{I.box(u+0.1,y0+1.1,vm-1.5,0.45,0.55,0.8,0xb9bcc0);G.box(u+0.1,y0+1.5,vm-1.5,0.47,0.06,0.3,0xff6a3a);for(let q=0;q<5;q++)I.cyl(u+0.05,y0+1.1,vm+0.2+q*0.42,0.15,0.1,[0xd8a6a0,0x8a5a3a,0xf2e2b8][q%3],8);
    nstBoard(K,12.35,y0+1.6,vm,-1,0,2.6,['MENU','TEA  COFFEE','CAKES'],{bg:0x2a2f2a,col:0xf0e6c8});},0x2f5a4a);
  for(const [u,v] of [[5.6,-14.6],[5.6,-11.2]]){I.cyl(u,y0,v,0.08,0.72,0x2e3236,6);I.cyl(u,y0+0.72,v,0.45,0.04,0xe8e2d4,12);K.sol(u,v,0.45,0.45,y0+0.76);
    for(const d of [-1,1]){const cu=u+d*0.85;I.box(cu,y0,v,0.42,0.45,0.42,0x7a5a3c);I.box(cu+d*0.19,y0+0.45,v,0.05,0.5,0.42,0x7a5a3c);const [X,Z]=K.W(cu,v),[FX,FZ]=K.W(cu-d,v);seat(k,k.ox+X,k.oz+Z-0.01,k.ox+X,k.oz+Z+0.01,P.y+0.45,FX-X,FZ-Z);}}
  nstMan(K,4.75,-14.6,1,0,'sit',null,y0,0.45);
  kiosk(-7,-3,'NEWS',(u,vm)=>{for(let q=0;q<12;q++)I.box(12.15,y0+0.5+(q%4)*0.42,vm-1.5+Math.floor(q/4)*1.0,0.12,0.32,0.8,[0xd33a2a,0x2f6ad0,0xf2d23a,0x2aa05a][q%4]);for(let q=0;q<4;q++)I.box(u+0.05,y0+1.1,vm-1.2+q*0.7,0.5,0.06+q*0.02,0.55,0xf2f0ea);},0x1f3f6e);
  // the toilets, between the café and the newsagent's
  I.box(12.33,y0,-8.25,0.06,2.3,1.2,GR);nstBoard(K,12.32,y0+2.45,-8.25,-1,0,1.5,['TOILETS'],{col:0xf6f2e6});
  // departures and arrivals over the doorway to the stairs; a clock hanging in the middle
  nstBoard(K,-3.2,y0+dH+4.4,vb+0.05,0,1,5.8,['DEPARTURES','','',''],R?{live:{P,S:R,kind:'dep'}}:{});
  nstBoard(K,3.2,y0+dH+4.4,vb+0.05,0,1,5.8,['ARRIVALS','','',''],R?{live:{P,S:R,kind:'arr'}}:{col:0x9cf06a});
  I.tube(0,y0+ch,-9,0,y0+8.6,-9,0.04,0.04,0x2e3236,4);I.cyl(0,y0+7.7,-9,0.18,0.9,0xb08d3c,8);nstClock(I,G,0,y0+8.2,-8.86,0,1,0.75);nstClock(I,G,0,y0+8.2,-9.14,0,-1,0.75);
  // benches along the front wall either side of the doors (facing in), people waiting and looking at the boards
  for(const u of [-9.6,9.6]){nstBench(K,k,P,I,u,-1.3,3.4,0,-1);}nstMan(K,-9.6,-1.4,0,-1,'sit',null,y0,0.48);
  nstMan(K,-2.5,-15.5,0,-1,'stand',null);nstMan(K,1.8,-16,0,-1,'stand',null);nstMan(K,3.5,-5,-0.4,1,'stand',null);
  // the ceiling: a grid of coffers, three great lamps
  for(let u=-8;u<=8;u+=4)I.box(u,y0+ch-0.45,-11,0.3,0.43,20.8,0xe2dac8);for(let v=-19;v<=-3;v+=4)I.box(0,y0+ch-0.45,v,24.8,0.43,0.3,0xe2dac8);
  for(const v of [-16,-11,-5]){I.tube(0,y0+ch,v,0,y0+ch-3,v,0.03,0.03,0x2e3236,4);G.cyl(0,y0+ch-3.6,v,0.7,0.6,0xfff0c8,12,0.4);nstLight(K,k,P,0,y0+ch-4,v,22,0.55);}
  for(const [u,v] of [[-8,-19],[8,-19],[-8,-3],[8,-3]])nstLight(K,k,P,u,y0+4,v,10,0.3);}

// a town's station building and forecourt (plot 'stnT': its front v 0 on the town's side, the building's back v -32 on the
// platform): a brick booking hall of two floors' height with a slate roof, the ticket office and a café in the wings either
// side; insides as nstTown's comments say; the forecourt in front
function nstTown(K,P,k){const R=P.R,y0=TK_Y,BR=0x9c4f38,ST=0xd8ccb0,SL=0x4b5058,GR=0x2e4a3c,WD=0x6b4a2e,D=P.dep,vF=-20,vB=-D,vm=(vF+vB)/2,name=R.name.toUpperCase();
  K.run(()=>{const Pb=K.P,I=K.I,G=K.G,GL=K.GL,B=K.B;
    // the forecourt: paving on the ground as drawn, in 2 m squares
    const hy=(u,v)=>{const [X,Z]=K.W(u,v);return npkGH(k.ox+X,k.oz+Z)+0.07-(P.y-TK_Y);};
    for(let u=-20;u<20;u+=2)for(let v=vF;v<0;v+=2){const v1=Math.min(0,v+2);nxwQ(Pb,[[u,hy(u,v),v],[u+2,hy(u+2,v),v],[u+2,hy(u+2,v1),v1],[u,hy(u,v1),v1]],[0,1,0],(Math.floor(u/2)+Math.floor(v/2))%2?0xbdb5a6:0xc4bcae);}
    // the building: the hall in the middle, the ticket office (left) and the café (right) in one-floor wings
    nstShell(K,{u0:-10,u1:10,v0:vB,v1:vF,y0,h:7,t:0.45,st:'brick',c:BR,open:{f:[[-2,2,0,3.2]],b:[[-2,2,0,3.2]],l:[[-27.6,-26.2,1.05,2.3],[-25.4,-24.0,1.05,2.3]],r:[[-28,-24,0,2.8]]},low:{l:3.5,r:3.5},ch:6.95,dado:0x2f5e4a,floor:0xc9bfa9});
    nstShell(K,{u0:-18,u1:-10,v0:vB,v1:vF,y0,h:3.5,t:0.45,st:'brick',c:BR,skip:['r'],ch:3.45,floor:0xa88a62,dado:0xc8bba0});
    nstShell(K,{u0:10,u1:18,v0:vB,v1:vF,y0,h:3.5,t:0.45,st:'brick',c:BR,skip:['l'],open:{b:[[13.6,15.2,0,2.6]]},ch:3.45,floor:0xb08d64,dado:0x6a2c2a});
    Pb.roof(0,y0+7,vm,20.8,3.4,D-20+0.8,SL,true,BR);Pb.roof(-14,y0+3.5,vm,8.5,2.0,D-20+0.6,SL,true,BR);Pb.roof(14,y0+3.5,vm,8.5,2.0,D-20+0.6,SL,true,BR);
    K.sol(0,vm,10,(D-20)/2,y0+10.4,y0+6.9);for(const s of [-1,1])K.sol(s*14,vm,4,(D-20)/2,y0+5.5,y0+3.4);
    for(const s of [-1,1]){Pb.box(s*15.5,y0+4.2,vm,0.7,1.8,0.9,BR);Pb.box(s*15.5,y0+6,vm,0.85,0.2,1.05,ST);}  // (chimneys on the wings)
    // stone dressings: a plinth, a string course, a cornice, quoins; round each block's outside
    const band=(u0,u1,v0,v1,y,h,col)=>{Pb.box((u0+u1)/2,y,v1+0.05,u1-u0+0.2,h,0.1,col);Pb.box((u0+u1)/2,y,v0-0.05,u1-u0+0.2,h,0.1,col);Pb.box(u0-0.05,y,(v0+v1)/2,0.1,h,v1-v0,col);Pb.box(u1+0.05,y,(v0+v1)/2,0.1,h,v1-v0,col);};
    band(-18,18,vB,vF,y0,0.4,ST);band(-10,10,vB,vF,y0+3.5,0.25,ST);band(-10,10,vB,vF,y0+6.75,0.3,ST);band(-18,-10,vB,vF,y0+3.25,0.3,ST);band(10,18,vB,vF,y0+3.25,0.3,ST);
    for(const [u,v] of [[-10,vF],[10,vF],[-10,vB],[10,vB]])Pb.box(u+(u<0?0.15:-0.15),y0,v+(v>vm?0.05:-0.05),0.45,7,0.25,ST);
    // the way in: a glazed canopy on brackets over the doors, the name over it, a clock; lamps
    Pb.box(0,y0+3.45,vF+1.4,6,0.12,2.8,GR);for(const d of [1,-1])nxwQ(GL,[[-2.9,y0+3.58,vF],[2.9,y0+3.58,vF],[2.9,y0+3.4,vF+2.7],[-2.9,y0+3.4,vF+2.7]],[0,d,0],0xb8ccd4);
    for(const u of [-2.8,2.8])Pb.tube(u,y0+2.4,vF+0.05,u,y0+3.45,vF+2.6,0.05,0.05,GR,4);
    {const EK=frKit(k,trWall(0,vF+0.06,0,1,11));EK.slab(Pb,0,11,y0+3.95,y0+4.85,-0.02,0.06,0x1f3a2e,'ftlrb');EK.text(G,name+' STATION',5.5,y0+4.13,0.08,Math.min(0.11,10/((name.length+8)*4)),0xf2d27a);}
    nstClock(Pb,G,0,y0+5.85,vF+0.06,0,1,0.6);nstClock(Pb,G,0,y0+5.4,vB-0.06,0,-1,0.6);
    for(const u of [-6,6])tkLamp(Pb,G,u,vF+3.2);
    // the booking hall: the ticket windows in the left partition (glass, a ledge, TICKETS over them), ticket machines by the
    // door, the departures board and a clock over the platform's doors, benches, a newsagent's stand, the toilets, lamps
    for(const [a,b] of [[-27.6,-26.2],[-25.4,-24.0]])for(const d of [1,-1])nxwQ(GL,[[-9.78,y0+1.05,a],[-9.78,y0+1.05,b],[-9.78,y0+2.3,b],[-9.78,y0+2.3,a]],[d,0,0],0xa9c8d4);
    I.box(-9.38,y0+1.0,-25.8,0.36,0.06,3.8,0x8a6a48);nstBoard(K,-9.53,y0+2.5,-25.8,1,0,3.4,['TICKETS']);
    nstMan(K,-8.6,-26.9,-1,0,'stand',null);nstTix(K,P,R,-9.6,-8.0,-28,-23.6);
    for(const u of [3.4,4.7]){I.box(u,y0,vF-0.73,1.0,1.75,0.55,0xb83a2a);G.box(u,y0+1.1,vF-1.02,0.6,0.45,0.02,0x9fd2ff);K.sol(u,vF-0.73,0.52,0.3,y0+1.8);}nstTix(K,P,R,2.7,5.4,vF-2.3,vF-0.95);
    nstBoard(K,0,y0+3.55,vB+0.47,0,1,5.6,['DEPARTURES','',''],{live:{P,S:R,kind:'dep'}});
    nstClock(I,G,0,y0+6.3,vB+0.48,0,1,0.55);
    for(const u of [-6,6])nstBench(K,k,P,I,u,vB+1.1,3.2,0,1);nstMan(K,6,vB+1.05,0,1,'sit',null,y0,0.48);nstMan(K,1.5,vB+4.5,0,-1,'stand',null);
    {const u=7.9,v=vF-2.0;I.box(u,y0,v,2.6,1.0,0.5,WD);for(let q=0;q<4;q++)I.box(u-0.9+q*0.6,y0+1.0,v,0.5,0.04+q*0.02,0.4,0xf2f0ea);K.sol(u,v,1.3,0.26,y0+1.05);
      I.box(u,y0,vF-0.6,2.8,1.8,0.25,WD);for(let q=0;q<12;q++)I.box(u-1.1+(q%4)*0.72,y0+0.4+Math.floor(q/4)*0.45,vF-0.74,0.55,0.35,0.04,[0xd33a2a,0x2f6ad0,0xf2d23a,0x2aa05a][q%4]);
      nstMan(K,u,vF-1.25,0,-1,'stand',[0xf2eee4,0x2a2c30,0x5a3a22]);nstBoard(K,u,y0+2.2,vF-0.5,0,-1,1.6,['NEWS'],{bg:0x1f3f6e,col:0xfff4d8});}
    I.box(-6.2,y0,vF-0.48,1.1,2.2,0.06,GR);nstBoard(K,-6.2,y0+2.35,vF-0.49,0,-1,1.5,['TOILETS'],{col:0xf6f2e6});
    for(const [u,c] of [[-4,0xd8a040],[-3.2,0x3a7bd5]])I.box(u,y0+1.4,vF-0.48,0.7,1.0,0.03,c);  // (posters)
    for(const v of [-29,-23]){I.tube(0,y0+6.95,v,0,y0+5.6,v,0.02,0.02,0x2e3236,4);G.cyl(0,y0+5.2,v,0.35,0.4,0xfff0c8,10,0.15);nstLight(K,k,P,0,y0+5,v,12,0.45);}
    // the ticket office behind its windows: a desk, screens, two clerks, shelves, a safe, a lamp
    I.box(-10.95,y0,-25.8,0.7,0.95,4.4,0x5a3c24);for(const v of [-26.9,-24.7]){G.box(-10.85,y0+0.95,v-0.3,0.05,0.35,0.45,0x9fd2ff);nstMan(K,-11.7,v,1,0,'sit',NST_STAFF,y0,0.5);I.cyl(-11.7,y0,v,0.22,0.5,0x2e3236,8);}
    I.box(-17.3,y0,-26,0.4,2.2,5,WD);for(let q=0;q<6;q++)I.box(-17.12,y0+0.6+(q%3)*0.5,-27.6+Math.floor(q/3)*2.6+(q%2),0.1,0.3,0.9,[0xd8cfa8,0x9a3b30,0x2f5a8a][q%3]);
    I.box(-16.9,y0,-30.6,0.9,1.1,0.9,0x2e3236);G.box(-14,y0+3.38,-26,1.4,0.05,0.5,0xfff4d8);nstLight(K,k,P,-14,y0+3.1,-26,8,0.3);
    // the café: STATION CAFE over its doorway, a counter with a coffee machine and cakes, a menu, someone serving, tables and chairs
    nstBoard(K,9.52,y0+2.85,-26,-1,0,3.6,['STATION CAFE'],{bg:0x6a2c2a,col:0xf6e7b8});
    I.box(16,y0,-27,0.7,1.0,7.6,0x7a4e2e);I.box(16,y0+1.0,-27,0.8,0.05,7.7,0xd8cfc0);K.sol(16,-27,0.4,3.85,y0+1.05);
    I.box(17.3,y0,-27,0.45,0.95,7,WD);I.box(17.25,y0+0.95,-26,0.45,0.55,0.9,0xb9bcc0);G.box(17.0,y0+1.35,-26,0.02,0.06,0.35,0xff6a3a);
    for(let q=0;q<5;q++)I.cyl(15.9,y0+1.05,-29.5+q*0.45,0.15,0.1,[0xd8a6a0,0x8a5a3a,0xf2e2b8][q%3],8);for(const d of [1,-1])nxwQ(GL,[[15.65,y0+1.05,-29.8],[15.65,y0+1.05,-27.6],[15.65,y0+1.45,-27.6],[15.65,y0+1.45,-29.8]],[d,0,0],0xc8dde4);
    nstBoard(K,17.5,y0+1.8,-23.6,-1,0,2.8,['MENU','TEA  COFFEE','CAKES  ROLLS'],{bg:0x2a2f2a,col:0xf0e6c8});nstMan(K,16.75,-25.4,-1,0,'stand',[0xf2eee4,0x2a2c30,0x5a3a22]);
    for(const v of [-29.6,-26.4,-23.2]){const u=12.6;I.cyl(u,y0,v,0.07,0.72,0x2e3236,6);I.cyl(u,y0+0.72,v,0.42,0.04,0xe8e2d4,12);K.sol(u,v,0.42,0.42,y0+0.76);
      for(const d of [-1,1]){const cu=u+d*0.8;I.box(cu,y0,v,0.42,0.45,0.42,0x7a5a3c);I.box(cu+d*0.19,y0+0.45,v,0.05,0.5,0.42,0x7a5a3c);const [X,Z]=K.W(cu,v),[FX,FZ]=K.W(cu-d,v);seat(k,k.ox+X,k.oz+Z-0.01,k.ox+X,k.oz+Z+0.01,P.y+0.45,FX-X,FZ-Z);}}
    nstMan(K,11.8,-26.4,1,0,'sit',null,y0,0.45);nstMan(K,13.4,-29.6,-1,0,'sit',null,y0,0.45);
    G.box(13.5,y0+3.38,-26,1.4,0.05,0.5,0xfff4d8);nstLight(K,k,P,13.5,y0+3.1,-26,9,0.35);
    // the forecourt's things: parking bays (two cars), a taxi rank, bike stands, benches, trees, lamps, a post box, the station's sign
    const fy=(u,v)=>hy(u,v)-0.07;
    for(let q=0;q<=5;q++){const u=7+q*2.5;Pb.uvy=SD_PAINT;nxwQ(Pb,[[u-0.06,fy(u,-9)+0.09,-9],[u+0.06,fy(u,-9)+0.09,-9],[u+0.06,fy(u,-4)+0.09,-4],[u-0.06,fy(u,-4)+0.09,-4]],[0,1,0],0xf2f0ea);Pb.uvy=undefined;}
    K.car(8.25,-6.5,Math.PI/2);K.car(15.75,-6.5,-Math.PI/2);
    {const u=4.2,v=-15;Pb.cyl(u,fy(u,v),v,0.06,2.6,GR,6);const EK=frKit(k,trWall(u,v,0,1,1.4));EK.slab(Pb,0,1.4,fy(u,v)+2.0,fy(u,v)+2.6,-0.04,0.03,0x111111,'ftlrb');EK.text(G,'TAXI',0.7,fy(u,v)+2.15,0.04,0.075,0xf2d23a);}
    for(let q=0;q<5;q++){const u=-17+q*1.1,v=-17.5;Pb.tube(u,fy(u,v),v-0.35,u,fy(u,v)+0.8,v-0.35,0.03,0.03,0x8a8f94,4);Pb.tube(u,fy(u,v),v+0.35,u,fy(u,v)+0.8,v+0.35,0.03,0.03,0x8a8f94,4);Pb.tube(u,fy(u,v)+0.8,v-0.35,u,fy(u,v)+0.8,v+0.35,0.03,0.03,0x8a8f94,4);}
    for(const u of [-8,-2.5])nstBench(K,k,P,Pb,u,-12,3,0,-1);
    for(const [u,v] of [[-18,-4],[-11,-4],[19,-14],[-18,-12]])tkTree(K,u,v,0.9);
    for(const [u,v] of [[-4.5,-9],[4.5,-9],[-14,-9]])tkLamp(Pb,G,u,v);
    Pb.cyl(-12.5,y0,-18.6,0.28,1.1,0xc8282a,10,0.28);Pb.cyl(-12.5,y0+1.1,-18.6,0.3,0.12,0xc8282a,10,0.18);K.sol(-12.5,-18.6,0.3,0.3,y0+1.2);
    {const u=-3,v=-2.5,yb=fy(u,v);Pb.cyl(u-1,yb,v,0.07,3.6,GR,6);Pb.cyl(u+1,yb,v,0.07,3.6,GR,6);const EK=frKit(k,trWall(u,v,0,1,2.6));
      EK.slab(Pb,0,2.6,yb+2.4,yb+3.5,-0.06,0.06,0x9a2a24,'ftlrb');EK.text(G,name,1.3,yb+3.0,0.08,Math.min(0.1,2.3/(name.length*4)),0xffffff);EK.text(G,'STATION',1.3,yb+2.6,0.08,0.065,0xffffff);}});}
export {NST_HL,NST_HV,NST_HD,NST_REACH,NST,nstLayout,nstKeep,nstPlots,nstForecourt,nstHall,nstClock,NST_DY,NST_RISE,
  NST_TREAD,NST_SW,nstFrame,nstUV,nstFloor,nstRoom,nstIn,nstCeil,nstShell,nstTxt,nstBoard,nstBench,nstLight,nstMan,
  NST_STAFF,nstRailPlot,nstTownPlots,nstDraw,nstHallIn,nstTown,nstTix};
// a station's rooms are a space (js/v2space.js): their ceilings keep the camera in; inside, no rain
addSpace({name:'stations',ceil:nstCeil,indoor:nstIn});

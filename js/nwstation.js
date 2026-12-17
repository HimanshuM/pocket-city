/* ---------- new world cities: the station's hall and forecourt ---------- */
import {clamp} from './util.js';
import {trWall} from './trim.js';
import {FR_CREAM,frKit} from './fronts.js';
import {TK_Y,tkLamp,tkTree} from './townkit.js';
import {seat} from './seats.js';
import {NRD_PVH,NRD_Y,nrdNear} from './nwroads.js';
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
const NST={list:[]};

// (from ncyJob, before the plots) each of city C's stations: its frame, and its two plots (pushed into the plots by nstPlots)
function* nstLayout(C){NST.list=NST.list.filter(S=>S.city!==C.name);const P=C.G.plan;
  for(const St of P.stations||[]){
    // (the line through it: the plan's railway segment nearest its point)
    let best=null;for(const L of P.rail)for(let i=1;i<L.length;i++){const a=L[i-1],b=L[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz,t=clamp(((St.x-a[0])*dx+(St.z-a[1])*dz)/l2,0,1),px=a[0]+dx*t,pz=a[1]+dz*t,d=Math.hypot(px-St.x,pz-St.z);
      if(!best||d<best.d)best={d,px,pz,ux:dx/Math.sqrt(l2),uz:dz/Math.sqrt(l2)};}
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
    Hp.y=y;S.plots.push(Hp);S.hall=Hp;S.y=y;yield 'station';}}
// (from ncbPlots, js/nwcityb.js) is (x, z) on a station's hall or forecourt (with a margin)? The plots keep off
function nstKeep(x,z,m=2){for(const S of NST.list)for(const P of S.plots){const dx=x-P.x,dz=z-P.z,u=dx*P.ux+dz*P.uz,v=dx*P.nx+dz*P.nz;if(Math.abs(u)<P.hu+m&&v>-m&&v<P.dep+m)return true;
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
// over the doors and the name in lights, brick wings, a clock tower at the east end, a glass canopy out over the forecourt
function nstHall(K,P,k){const {B,G}=K,y0=TK_Y,D=NST_HD,ST=0xcdb994,TR=0xe0d2b2,BR=0x9c4f38,SL=0x4b5058,DK=0x24272c,name=P.S.name.toUpperCase();
  K.run(()=>{const Pb=K.P,mw=26,mh=15,ww=26,wh=10.5,vc=-D/2;
    // the middle: sandstone, a slate roof; a band, a cornice
    B.box(0,y0,vc,mw,mh,D,ST,'ashlar');Pb.roof(0,y0+mh,vc,mw+0.8,4,D+0.8,SL,true,ST);K.sol(0,vc,mw/2,D/2,y0+mh+4);
    Pb.box(0,y0+5.2,vc,mw+0.3,0.35,D+0.3,TR);Pb.box(0,y0+mh-0.5,vc,mw+0.5,0.5,D+0.5,TR);
    // the great arch: a dark recess up the middle of the front, glazed in its upper part (lit at night), the doors at its foot
    const aw=10,ah=11.5,fz=0.03,EK=frKit(k,trWall(0,fz,0,1,mw));
    Pb.box(0,y0,fz,aw+1.2,ah+0.6,0.25,TR);
    nxwQ(Pb,[[-aw/2,y0,fz+0.26],[aw/2,y0,fz+0.26],[aw/2,y0+4.2,fz+0.26],[-aw/2,y0+4.2,fz+0.26]],[0,0,1],0x2a2420);
    for(let i=0;i<4;i++){const u=-aw/2+aw*(i+0.5)/4;Pb.box(u,y0,fz+0.27,2.1,3.6,0.05,0x3a4a40);Pb.box(u,y0+3.6,fz+0.27,2.3,0.12,0.06,TR);}
    {const cy=y0+ah-aw/2,n=14;nxwQ(G,[[-aw/2,y0+4.2,fz+0.26],[aw/2,y0+4.2,fz+0.26],[aw/2,cy,fz+0.26],[-aw/2,cy,fz+0.26]],[0,0,1],0x9fb8c4);
      for(let i=0;i<n;i++){const a0=i/n*Math.PI,a1=(i+1)/n*Math.PI;nxwQ(G,[[0,cy,fz+0.26],[Math.cos(a0)*aw/2,cy+Math.sin(a0)*aw/2,fz+0.26],[Math.cos(a1)*aw/2,cy+Math.sin(a1)*aw/2,fz+0.26],[Math.cos(a1)*aw/2,cy+Math.sin(a1)*aw/2,fz+0.26]].map(p=>p),[0,0,1],0x9fb8c4);}
      for(const u of [-aw/4,0,aw/4])Pb.box(u,y0+4.2,fz+0.28,0.12,ah-4.2-(u?0.9:0),0.05,DK);for(let y=y0+5.6;y<cy+aw/2-0.5;y+=1.4)Pb.box(0,y,fz+0.28,aw*Math.sqrt(Math.max(0,1-Math.max(0,y-cy)**2/(aw/2)**2)),0.08,0.05,DK);}
    // the name in lights over the arch, on a dark board
    {const c=0.16;EK.face(Pb,mw/2-8.5,mw/2+8.5,y0+ah+0.7,y0+ah+2.0,0.3,0x26352f);EK.text(G,name,mw/2,y0+ah+0.86,0.32,c,FR_CREAM);}
    // the wings: red brick, stone bands and cornice, slate roofs
    for(const s of [-1,1]){const uc=s*(mw/2+ww/2);B.box(uc,y0,vc-1,ww,wh,D-2,BR,'brick');Pb.roof(uc,y0+wh,vc-1,ww+0.6,3,D-1.4,SL,true,BR);K.sol(uc,vc-1,ww/2,(D-2)/2,y0+wh+3);
      Pb.box(uc,y0+3.4,vc-1,ww+0.2,0.3,D-1.8,TR);Pb.box(uc,y0+wh-0.4,vc-1,ww+0.3,0.4,D-1.7,TR);}
    // the clock tower at the east end (+u): brick, stone quoins, a clock on each face, a pyramid roof, a finial
    {const tu=mw/2+ww-3,tv=-4,tw=6,th=26;B.box(tu,y0,tv,tw,th,tw,BR,'brick');for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])Pb.box(tu+a*(tw/2-0.2),y0,tv+b*(tw/2-0.2),0.45,th,0.45,TR);
      Pb.box(tu,y0+th,tv,tw+0.5,0.5,tw+0.5,TR);Pb.cyl(tu,y0+th+0.5,tv,tw*0.74,6,SL,4,0.05);Pb.tube(tu,y0+th+6.3,tv,tu,y0+th+8,tv,0.05,0.05,0x2a2a2a,4);K.sol(tu,tv,tw/2,tw/2,y0+th);
      const cy=y0+th-3.2;for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){const x=tu+nx*(tw/2+0.03),z=tv+nz*(tw/2+0.03);G.tube(x,cy,z,x+nx*0.05,cy,z+nz*0.05,1.6,1.6,0xfff2c8,16);
        const hx=-nz,hz=nx;Pb.tube(x+nx*0.08,cy,z+nz*0.08,x+nx*0.08,cy+1.1,z+nz*0.08,0.06,0.06,DK,4);Pb.tube(x+nx*0.08,cy,z+nz*0.08,x+nx*0.08+hx*0.75,cy-0.2,z+nz*0.08+hz*0.75,0.07,0.07,DK,4);}}
    // the canopy: slim iron columns, a glass roof sloping down from the hall's front out over the forecourt
    {const cw=22,cv=6;for(const u of [-cw/2,-cw/6,cw/6,cw/2]){Pb.cyl(u,y0,cv-0.3,0.14,4.4,0x2f3a36,8,0.11);K.sol(u,cv-0.3,0.15,0.15,y0+4.4);}
      Pb.box(0,y0+4.4,cv-0.3,cw+0.6,0.25,0.3,0x2f3a36);for(const n of [[0,1,0],[0,-1,0]])nxwQ(G,[[-cw/2-0.3,y0+5.3,0.3],[cw/2+0.3,y0+5.3,0.3],[cw/2+0.3,y0+4.6,cv],[-cw/2-0.3,y0+4.6,cv]],n,0xb8ccd4);}
    // lamps either side of the way in
    for(const u of [-8,8])tkLamp(Pb,K.G,u,2.2);});}
export {NST_HL,NST_HV,NST_HD,NST_REACH,NST,nstLayout,nstKeep,nstPlots,nstForecourt,nstHall};

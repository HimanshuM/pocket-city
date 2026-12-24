/* ---------- cars ---------- */
import {updateOccupants,releaseOccupant} from './trafficpeople.js';
import {detailed} from './visuals.js';
import * as THREE from 'three';
import {CAR_COLS,CH,OLD_WORLD,OPT,R,R0,clamp,pick,shade,wrapA} from './util.js';
import {cityAt,countryRoad,roadKey,roadLand} from './worldplan.js';
import {camera,scene,TRAFFIC_LAYER} from './renderer.js';
import {carLightMat,carMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,groundY} from './world.js';
import {roadOpen} from './parkway.js';
import {estateAt,luxCar} from './estate.js';
import {HW_ALL,HW_LANE2,HW_LANES,HW_T,HW_TOP,linkAt,linkPt,linkW} from './highway.js';
import {trXingStop} from './trains.js';
import {MT_ST} from './metro.js';
import {obbDist} from './collision.js';
import {tyreContact} from './wheelcontact.js';
import {skinPanel,wrapBumper} from './carcontours.js';
import {roadWheel,roadsterBody,sportsBody,sportsIntake,vanBody} from './bodywork.js';
import {trimFinish} from './cabintrim.js';
import {AMBER,CAB,CAR_FADE,CSHADOW_SEE,LR,carFadeMat,carGlassMat,carGrille,carParts,carShadowAdd,carShadowDone,lampRole,
  lampUnit,sideSeam,updateCarLamps,wheelModel,wheelModelLo} from './carparts.js';
import {BIKE_MIX,BIKE_SHARE,BIKE_STAND,BUSES,CAYT,DAMAGED,TAXI_COL,bikeBody,bikeLean,bikeRider,busChooseNext,busDrive,busTurned,
  carHorn,dmgGeo,dmgRepair,hasSignals,helmDone,helmOn,helmPut,lookScenes,lookSlow,peds,player,signalAt,taxiChooseNext,
  taxiCityAt,taxiDrive,updateKnocked,updateWindscreen,wheelieFront} from './index.js';  // (files loaded later: index.js runs every module in order)
const traffic=[],freeCars=[];  // (how many traffic cars: OPT.traffic, the 'Traffic' setting)
/* car types. Models face -z, y is the bottom of each box. hw/hl = half width/length (collisions), wr = wheel
   radius, wx/wz = wheel positions, top = top speed in m/s (x 3.6 = km/h), accel/steer/grip = handling,
   pitch = engine sound, cam = extra camera distance; hy/ty: the head and tail lights' height (halos, js/nightlights.js).
   Bodies are lofted (GB.loft: rounded cross-sections along the car, nose first), with flat glass panels, pillars and a roof in
   the body colour (carGlass). */
const GLASS=0x26303c,BUMP=0x34373e,HEAD=0xfff1c8,TAIL=0xff3030,CHROME=0xb8bdc4,TRIM=0x1c1e22;
function carLights(L,hl,yf,yr,w,hr=0.16){for(const sx of [-1,1]){L.box(sx*w,yf,-hl+0.03,0.42,0.16,0.06,HEAD);L.box(sx*w,yr,hl-0.03,0.42,hr,0.06,TAIL);}}
// the body: sections [z, yBottom, yTop, halfWidth] from the nose back
// (B.lo: the low-detail model baked into scenery: fewer sides, no mirrors: bakeCar)
const carBody=(B,secs,col,o)=>{const O={nT:4,nB:10,tumble:0.9,...o};B._body={secs,nT:O.nT,t:O.tumble};carShell(B,secs,col,O);};  // (B._body: for carGlass)
// a loft that's part of the car's outside: drawn, and kept in B._lofts so the parts can lie on it (js/carparts.js)
// (xo: a pair, either side of the middle: wings bulging over the front wheels of a low car)
const carShell=(B,secs,col,o,xo)=>{const O={nT:4,nB:10,tumble:0.9,...o};(B._lofts||(B._lofts=[])).push({secs,nT:O.nT,nB:O.nB,t:O.tumble,xo});
  if(B.panels)O.seg=32;
  // The occupied cabin needs a recess in the main shell. Wait for the
  // window positions before emitting it. Surface queries keep the outer profile.
  if(B.pilot&&B._lofts.length===1){
    B.openCabin=(front,rear)=>{
      const rings=secs.slice();
      for(const z of [front,rear]){
        const cut=bodySec(B,z);
        // Interpolating z can round past the cut and seal the footwell.
        if(cut&&!rings.some(r=>r[0]===z)){cut[0]=z;rings.push(cut);}
      }
      rings.sort((a,b)=>a[0]-b[0]);
      const start=B.p.length;
      skinPanel(B,()=>B.loft(rings,col,{...O,skipFace:(k,i,n)=>
        rings[k][0]>=front&&rings[k+1][0]<=rear&&i>=n/8&&i<3*n/8}));
      // Retain the exact edge of the cut for the inner door sill. The
      // opposite side mirrors the same points at 3n/8 around each ring.
      if(B.liveScreen){
        const n=O.seg||16;
        B.sill=[];
        for(let k=0;k<rings.length;k++)if(rings[k][0]>=front&&rings[k][0]<=rear){
          const offset=start+3*(k*n+n/8);
          B.sill.push(B.p.slice(offset,offset+3));
        }
      }
    };
    return;
  }
  for(const x of xo?[-xo,xo]:[0])skinPanel(B,()=>B.loft(secs,col,{...O,x,...(B.lo?{seg:6}:{})}));};
// the glasshouse (carGlass): flat glass panels like a real car's, each its own face so each catches the light its
// own way: the windscreen, a side window each side (split by the B pillar, and a D pillar on an estate), the rear
// window; a roof slab on top, and pillars as straight bars along the edges where two panels meet. g: zf/zr where the
// glass leaves the body at the front and back, rf/rr where the roof starts and ends, yr/wr the roof's height and
// half width, bz/dz the B and D pillars (none: a coupe), cw the C pillars' width, roof/pillar colours, rear: false
// for no rear window (the van's box covers it), roofSlab: false for no roof; belt: the glass's bottom edge (else just
// under the body's top, from the body's own sections: carBody keeps them on B._body), wb: its half width there
// (else just inside the body at that height)
const v3={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],add:(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l];}};
// a flat face through 3 or 4 points, wound to face `out`
function facet(B,P,col,out){let n=v3.norm(v3.cross(v3.sub(P[1],P[0]),v3.sub(P[2],P[0])));
  if(n[0]*out[0]+n[1]*out[1]+n[2]*out[2]<0){P=[...P].reverse();n=[-n[0],-n[1],-n[2]];}
  const V=[];for(const q of P)V.push(q[0],q[1],q[2],n[0],n[1],n[2],1);B._emit(V,P.length===4?[0,1,2,0,2,3]:[0,1,2],col);}
// a straight bar from a to b lying on a surface facing n: w wide, d deep (half in, half out of the surface)
function carBar(B,a,b,n,w,d,col){const u=v3.norm(v3.cross(v3.sub(b,a),n)),c=(p,su,sn)=>v3.add(v3.add(p,u,su*w/2),n,sn*d/2);
  const q=[[1,1],[-1,1],[-1,-1],[1,-1]],dir=v3.norm(v3.sub(b,a));
  for(let i=0;i<4;i++){const [u0,n0]=q[i],[u1,n1]=q[(i+1)%4];facet(B,[c(a,u0,n0),c(b,u0,n0),c(b,u1,n1),c(a,u1,n1)],col,v3.add(v3.add([0,0,0],u,(u0+u1)/2),n,(n0+n1)/2));}
  facet(B,q.map(([su,sn])=>c(a,su,sn)),col,[-dir[0],-dir[1],-dir[2]]);facet(B,q.map(([su,sn])=>c(b,su,sn)),col,dir);}
// the body's section at z (interpolated), and its half width at height y there (0 above its top)
function bodySec(B,z){const S=B._body&&B._body.secs;if(!S)return null;
  for(let k=0;k<S.length-1;k++){const A=S[k],C=S[k+1];if(z>=A[0]&&z<=C[0]){const f=(z-A[0])/(C[0]-A[0]||1);return A.slice(0,4).map((v,i)=>v+(C[i]-v)*f);}}return null;}
function bodyW(B,z,y){const S=bodySec(B,z);if(!S)return 0;const {nT,t}=B._body,[,y0,y1,w]=S,yc=(y0+y1)/2,h=(y1-y0)/2,f=(y-yc)/h;
  if(f>=1)return 0;if(f<=0)return w;const s=Math.pow(f,nT/2),c=Math.sqrt(1-s*s);return w*Math.pow(c,2/nT)*(1-(1-t)*s);}
function carGlass(B,col,g){const {zf,zr,rf,rr,yr,wr}=g,pc=g.pillar??g.roof??col,rc=g.roof??col,N=8,zs=[];
  if(B.openCabin)B.openCabin(zf+.17,zr-.045);
  for(let i=0;i<=N;i++)zs.push(zf+(zr-zf)*i/N);
  const yb=g.belt??Math.min(...zs.map(z=>{const S=bodySec(B,z);return S?S[2]:yr;}))-0.05;
  const wb=g.wb??Math.min(...zs.map(z=>bodyW(B,z,yb)||1e9))-0.02;
  const P=(sx,y,z,w)=>[sx*w,y,z],F=sx=>P(sx,yb,zf,wb),R=sx=>P(sx,yb,zr,wb),TF=sx=>P(sx,yr,rf,wr),TR=sx=>P(sx,yr,rr,wr);
  const face=(a,b,c,want)=>{const n=v3.norm(v3.cross(v3.sub(b,a),v3.sub(c,a)));return n[0]*want[0]+n[1]*want[1]+n[2]*want[2]<0?n.map(v=>-v):n;};
  const nW=face(F(-1),F(1),TF(-1),[0,0,-1]),nR=face(R(-1),R(1),TR(-1),[0,0,1]),side=sx=>face(F(sx),R(sx),TF(sx),[sx,0,0]);B._glass={g,yb,wb};
  // the glass
  facet(B,[F(-1),F(1),TF(1),TF(-1)],GLASS,nW);if(g.rear!==false)facet(B,[R(-1),R(1),TR(1),TR(-1)],GLASS,nR);
  for(const sx of [-1,1])facet(B,[F(sx),R(sx),TR(sx),TF(sx)],GLASS,side(sx));
  // the roof: a slab a little bigger than the glass's top, its top edges bevelled
  if(g.roofSlab!==false){const o=0.035,i=0.07,y0=yr-0.03,y1=yr+0.055,zm=(rf+rr)/2;
    const b=[[-wr-o,y0,rf-o],[wr+o,y0,rf-o],[wr+o,y0,rr+o],[-wr-o,y0,rr+o]],t=[[-wr+i,y1,rf+i*1.4],[wr-i,y1,rf+i*1.4],[wr-i,y1,rr-i*1.4],[-wr+i,y1,rr-i*1.4]];
    facet(B,t,rc,[0,1,0]);for(let k=0;k<4;k++){const m=(k+1)%4,cx=(b[k][0]+b[m][0])/2,cz=(b[k][2]+b[m][2])/2-zm;facet(B,[b[k],b[m],t[m],t[k]],rc,v3.norm([cx,0.5,cz]));}
    facet(B,b,rc,[0,-1,0]);}  // its underside too: shadows are drawn from the faces turned away from the sun, so without it only the pillars cast one
  // (the low-detail model keeps the pillars, so the glass doesn't turn into one dark band when a car swaps to it: carLod)
  // the pillars, flat panels lying on the glass so they end exactly at the belt and under the roof: A and C fold round
  // the corner where two panes meet (a strip on each pane, the fold pushed out a little so it catches the light), B
  // and D are strips up the side windows with a soft ridge down their middle. Points on a pane by its own measures:
  // t 0..1 from the belt up to the roof's edge; on a side window by z, on the windscreen or rear window by the distance
  // in from its side edge
  const yt=t=>yb+(yr-yb)*t,wt=t=>wb+(wr-wb)*t,za=t=>zf+(rf-zf)*t,zc=t=>zr+(rr-zr)*t;
  const SD=(sx,z,t,o=0.004)=>v3.add([sx*wt(t),yt(t),z],side(sx),o),END=(z0,z1,n)=>(sx,d,t,o=0.004)=>v3.add([sx*(wt(t)-d),yt(t),z0+(z1-z0)*t],n,o);
  const WS=END(zf,rf,nW),RS=END(zr,rr,nR);
  const fold=(sx,pane,pn,ze,dp,ds)=>{const sn=side(sx),bis=v3.norm(v3.add(sn,pn)),ds_=ze===za?ds:-ds,C=t=>v3.add([sx*wt(t),yt(t),ze(t)],bis,0.018);
    facet(B,[pane(sx,dp,0),C(0),C(1),pane(sx,dp,1)],pc,pn);facet(B,[C(0),SD(sx,ze(0)+ds_,0),SD(sx,ze(1)+ds_,1),C(1)],pc,sn);
    const down=v3.norm(v3.sub(C(0),C(1)));for(const t of [0,1])facet(B,[pane(sx,dp,t),C(t),SD(sx,ze(t)+ds_,t)],pc,t?v3.mul(down,-1):down);};
  for(const sx of [-1,1]){const sn=side(sx);
    fold(sx,WS,nW,za,0.075,0.06);
    if(B.pilot){
      // Return the pillars and the belt moulding into the cabin so the
      // window surround is visible from both seats.
      facet(B,[WS(sx,.071,0,-.012),SD(sx,zf+.054,0,-.012),
        SD(sx,rf+.054,1,-.012),WS(sx,.071,1,-.012)],TRIM,[-sx,0,1]);
      facet(B,[SD(sx,zf,0,-.018),SD(sx,zr,0,-.018),SD(sx,zc(.062),.062,-.018),
        SD(sx,za(.062),.062,-.018)],TRIM,[-sx,0,0]);
      if(g.bz!=null){
        const bz=g.bz,bt=bz+(rf+(rr-rf)*(bz-zf)/(zr-zf)-bz)*.25;
        facet(B,[SD(sx,bz-.048,0,-.013),SD(sx,bz+.048,0,-.013),SD(sx,bt+.048,1,-.013),
          SD(sx,bt-.048,1,-.013)],TRIM,[-sx,0,0]);
      }
    }
    if(g.rear!==false)fold(sx,RS,nR,zc,(g.cw||0.17)*0.55,g.sail?0.03:(g.cw||0.17)*0.45);
    for(const z of [g.bz,g.dz])if(z!=null){const z1=z+(rf+(rr-rf)*(z-zf)/(zr-zf)-z)*0.25,zm=t=>z+(z1-z)*t,h=0.05;
      for(const e of [-1,1])facet(B,[SD(sx,zm(0)+e*h,0),SD(sx,zm(0),0,0.016),SD(sx,zm(1),1,0.016),SD(sx,zm(1)+e*h,1)],pc,sn);}
    // the black rubber along the bottom of the side windows
    const tr=0.04/(yr-yb);if(!B.lo)facet(B,[SD(sx,zf,0,0.006),SD(sx,zr,0,0.006),SD(sx,zc(tr),tr,0.006),SD(sx,za(tr),tr,0.006)],TRIM,sn);
    // a saloon's C pillar: bodywork filling the back of the side glass (g.sail: [z on the belt where it starts, how far
    // in front of the roof's back edge its top is]), the window's rubber along its front edge
    if(g.sail){const [cz,ct]=g.sail;facet(B,[SD(sx,cz,0,0.008),SD(sx,zr,0,0.008),SD(sx,rr,1,0.008),SD(sx,rr-ct,1,0.008)],pc,sn);
      facet(B,[SD(sx,cz-0.035,0,0.01),SD(sx,cz,0,0.01),SD(sx,rr-ct,1,0.01),SD(sx,rr-ct-0.035,1,0.01)],TRIM,sn);}}
  if(B.lo)return;
  if(B.liveScreen){
    B.screen={yb,zf,yr,rf,wb,wr,side:.074};
    // Recess the seal inside the painted pillars and under the roof lip.
    for(const s of [-1,1])carBar(B,WS(s,.077,.015,-.003),WS(s,.077,.976,-.003),nW,.017,.021,TRIM);
    carBar(B,WS(-1,.071,.965,-.004),WS(1,.071,.965,-.004),nW,.024,.02,TRIM);
    return;
  }
  // wipers resting at the bottom of the windscreen
  const ws=(a,t)=>v3.add(v3.add(v3.add(F(-1),v3.sub(F(1),F(-1)),a),v3.sub(v3.add(TF(-1),v3.sub(TF(1),TF(-1)),a),v3.add(F(-1),v3.sub(F(1),F(-1)),a)),t),nW,0.012);
  for(const a of [0.08,0.52])carBar(B,ws(a,0.05),ws(a+0.38,0.16),nW,0.022,0.02,TRIM);}
// head and tail lamps: flattened blobs on the glow mesh, a pair each end (x: their middle either side; o.noHead:
// the type draws its own headlamps)
// (each split into its parts with their roles: lampUnit in js/carparts.js)
function carLamps(L,zf,zr,yf,yr,x,o={}){const hf=o.hf||0.13,hr=o.hr||0.15,wf=o.wf||0.4,wr=o.wr||0.42;
  if(!o.noHead)lampUnit(L,true,x,yf,zf,wf,hf,0.14);lampUnit(L,false,o.xr||x,yr,zr,wr,hr,0.14);}
// a bumper: a moulded bar across the car at z (its middle), y (its middle) and w half wide, its face rounded, wrapping
// back round the corners (short pieces along the sides, back metres long); r: half its height and depth
function carBumper(B,z,y,w,col=BUMP,r=0.1,back=0.18){const f=Math.sign(z);if(B.lo){B.box(0,y-r,z,w*2,r*2,r*2,col);return;}
  if(B.panels)return wrapBumper(B,z,y,w,col,r,back);
  const h=r*1.1,zo=z+f*r,zi=z-f*r*0.6,S=[[zo,y-h*0.72,y+h*0.72,w-0.09],[zo-f*0.035,y-h,y+h,w-0.02],[zi,y-h,y+h,w]];
  B.loft(f<0?S:S.reverse(),col,{nT:6,nB:6,seg:16,dark:0.7});
  for(const sx of [-1,1]){const P=[[z,y-h*0.98,y+h*0.98,0.045],[z-f*back,y-h*0.85,y+h*0.85,0.035]];B.loft(f<0?P:P.reverse(),col,{x:sx*(w-0.035),nT:6,nB:6,seg:8,dark:0.7});}}
// door mirrors, a dark grille and the dark sills under the doors
function carDetails(B,col,o){const {mw,my,mz,gz,gy,gw,gh=0.16,sl}=o;if(B.lo)return;
  if(B.pilot||detailed('vehicles'))B.mirrors={mw,my,mz,col};
  else for(const sx of [-1,1]){
    B.tube(sx*(mw-.05),my,mz,sx*(mw+.12),my+.02,mz+.06,.035,.03,col,4);
    B.blob(sx*(mw+.13),my-.06,mz+.06,.08,.13,.17,col,{seg:6,rings:3});
  }
  if(B.pilot&&B._glass&&!B._glass.g.anchor){
    const {g,yb,wb}=B._glass,t=clamp((my-yb)/(g.yr-yb),0,1);
    for(const side of [-1,1]){
      B.tube(side*(wb+(g.wr-wb)*t-.022),my,g.zf+(g.rf-g.zf)*t,
        side*(mw+.012),my,mz+.02,.049,.032,TRIM,6,{top:false});
    }
  }
  if(detailed('vehicles')&&gz!==undefined){
    for(const edge of [gy,gy+gh])B.box(0,edge-.012,gz-.035,gw+.033,.024,.019,CHROME);
    for(let i=1;i<4;i++)B.box(0,gy+gh*i/4,gz-.041,gw,.012,.014,0x56616a);
    const mid=gy+gh/2;
    // Frame the slats and set a dark enamel medallion into the centre.
    for(const s of [-1,1])B.box(s*gw/2,gy,gz-.038,.019,gh,.019,CHROME);
    B.tube(0,mid,gz-.042,0,mid,gz-.065,.059,.053,CHROME,20);
    B.tube(0,mid,gz-.065,0,mid,gz-.069,.044,.042,0x0c141e,20);
    for(const s of [-1,1])carBar(B,[0,mid-.018,gz-.071],[s*.032,mid+.016,gz-.071],[0,0,-1],.01,.007,CHROME);
  }
  if(gz!==undefined){B.box(0,gy,gz,gw,gh,0.06,TRIM);carGrille(B,gz-0.03,gy,gw,gh,o.gk||0);}
  if(B.panels)B.sillTrim=sl;
  else if(sl)for(const sx of [-1,1])B.box(sx*(sl[0]),0.22,sl[1],0.06,0.1,sl[2],TRIM);}
const CAR_TYPES={
  sedan:{name:'Sedan',top:34,accel:12,steer:1,grip:1,hw:1,hl:2.25,wr:0.37,wx:0.95,wz:1.38,pitch:1,cam:0,hy:0.68,ty:0.76,build(B,L,col,detail){
    // a three-box saloon: a long level bonnet, the cabin in the middle under a low roof, a proper boot; a squarish nose
    // and tail; bumpers in the body colour with a dark strip along them
    carBody(B,[[-2.28,0.34,0.8,0.86],[-2.22,0.25,0.86,0.96],[-2.02,0.22,0.89,1],[-1.2,0.22,0.93,1],[-0.85,0.22,0.95,1],[0.6,0.22,0.97,1],[1.6,0.22,0.98,1],[2.08,0.24,0.97,0.99],[2.22,0.3,0.94,0.95],[2.28,0.38,0.91,0.87]],col,{nT:5,tumble:0.92});
    carGlass(B,col,{zf:-0.92,zr:1.5,rf:-0.22,rr:0.92,yr:1.47,wr:0.73,bz:0.36,cw:0.2,sail:[1.02,0.12]});
    const bc=shade(col,0.92);carBumper(B,-2.24,0.38,0.99,bc,0.11,0.24);carBumper(B,2.24,0.4,0.99,bc,0.11,0.24);
    for(const z of [-2.355,2.355])B.box(0,0.36,z,1.5,0.045,0.03,TRIM);  // the rubbing strips
    if(!B.lo&&detailed('vehicles')){
      for(const sx of [-1,1]){
        B.box(.645*sx,.313,-2.351,.234,.122,.03,TRIM);
        B.tube(.645*sx,.376,-2.364,.645*sx,.376,-2.38,.055,.051,CHROME,10);
        B.tube(.645*sx,.376,-2.38,.645*sx,.376,-2.383,.038,.038,0x778995,10);
        carBar(B,[sx*.462,.917,-1.17],[sx*.315,.861,-2.142],[0,1,0],.026,.022,shade(col,1.18));
      }
    }
    // wide rectangular lamps in dark housings
    lampUnit(L,true,0.61,0.6,-2.275,0.5,0.17,0.07,true);lampUnit(L,false,0.6,0.64,2.285,0.52,0.2,0.07,true);
    for(const sx of [-1,1]){B.box(sx*0.61,0.58,-2.262,0.55,0.21,0.06,TRIM);B.box(sx*0.6,0.62,2.262,0.57,0.24,0.06,TRIM);}
    carDetails(B,col,{mw:0.87,my:1.0,mz:-0.72,gz:-2.25,gy:0.58,gw:0.66,gh:0.17,sl:[0.99,0.2,2.4]});
    carParts(B,L,col,this,{doors:[-0.9,0.36,0.93],detail,bonnet:[-2.17,-0.98],boot:[1.56,2.17],pf:[-2.36,0.45],pr:[2.286,0.56],aerial:1});}},
  hatch:{name:'Hatchback',top:29.2,accel:11,steer:1.15,grip:1,hw:0.93,hl:1.9,wr:0.33,wx:0.86,wz:1.15,pitch:1.12,cam:-0.5,hy:0.68,ty:0.76,build(B,L,col){
    // a crisp hatch: square nose, flat bonnet, the cabin over most of it with a near-upright tailgate, lamps at the
    // corners below the back window
    carBody(B,[[-1.92,0.32,0.77,0.79],[-1.86,0.24,0.83,0.89],[-1.6,0.21,0.87,0.93],[-0.95,0.21,0.92,0.93],[0.6,0.21,0.96,0.93],[1.6,0.22,0.97,0.93],[1.82,0.26,0.96,0.91],[1.9,0.34,0.94,0.85]],col,{nT:5,tumble:0.92});
    carGlass(B,col,{zf:-0.92,zr:1.84,rf:-0.16,rr:1.64,yr:1.47,wr:0.7,bz:0.55,cw:0.26});
    const bc=shade(col,0.92);carBumper(B,-1.86,0.38,0.92,bc,0.1,0.2);carBumper(B,1.86,0.4,0.92,bc,0.1,0.2);
    for(const z of [-1.965,1.965])B.box(0,0.3,z,1.2,0.04,0.03,TRIM);  // the rubbing strips
    lampUnit(L,true,0.56,0.6,-1.92,0.42,0.16,0.07,true);lampUnit(L,false,0.66,0.6,1.915,0.24,0.31,0.07,true);
    for(const sx of [-1,1]){B.box(sx*0.56,0.58,-1.905,0.46,0.2,0.06,TRIM);B.box(sx*0.66,0.58,1.905,0.28,0.35,0.06,TRIM);}
    carDetails(B,col,{mw:0.8,my:1,mz:-0.66,gz:-1.9,gy:0.58,gw:0.58,gh:0.15,sl:[0.92,0.05,1.9],gk:1});
    carParts(B,L,col,this,{doors:[-0.72,0.72],bonnet:[-1.82,-0.96],gate:[0.48,0.58,0.92],pf:[-1.97,0.41],pr:[1.906,0.5],aerial:1});}},
  sports:{name:'Sports',top:41,accel:17,steer:1.1,grip:1.25,hw:0.98,hl:2.2,wr:0.34,wx:0.97,wz:1.42,pitch:1.2,cam:0,hy:0.48,ty:0.62,
    seatZ:.183,bucket:{floor:.23,cushion:.29,wheelY:.754,fit:.86},build(B,L,col){
    carBody(B,[[-2.22,0.3,0.52,0.82],[-2.08,0.22,0.6,0.95],[-1.6,0.2,0.68,0.98],[-0.7,0.2,0.74,0.98],[0.5,0.2,0.82,1],[1.45,0.2,0.86,1],[2.0,0.22,0.86,0.97],[2.2,0.28,0.82,0.9],[2.24,0.36,0.76,0.78]],col,{tumble:0.85});
    carShell(B,[[-2.08,0.3,0.6,0.1],[-1.95,0.25,0.74,0.19],[-1.42,0.22,0.84,0.23],[-0.95,0.22,0.79,0.22],[-0.6,0.24,B.panels?.64:.74,0.1]],col,{nT:3,nB:6,tumble:0.8},0.76);  // the front wings
    carGlass(B,col,{zf:-0.85,zr:1.65,rf:-0.15,rr:0.75,yr:1.16,wr:0.64});
    const fitted=!B.lo&&detailed('vehicles');
    if(fitted)sportsBody(B,L,col);
    else{
      for(const sx of [-1,1])B.loft([[-2.04,0.58,0.62,0.06],[-1.9,0.6,0.67,0.07],[-0.82,0.66,0.775,0.07]],0xf4f4f0,{x:sx*0.14,seg:8});  // bonnet stripes
      for(const sx of [-1,1])B.box(sx*0.6,0.82,1.95,0.08,0.2,0.1,BUMP);B.box(0,1.0,1.98,1.86,0.06,0.42,col);  // spoiler
    }
    B.box(0,0.24,-2.18,1.4,0.14,0.08,TRIM);carBumper(B,2.21,0.32,0.94,shade(col,0.92),0.08);
    // slim wide head lamps in dark housings at the nose's corners; a tail-light bar across a dark panel
    if(!fitted){
      lampUnit(L,true,0.62,0.44,-2.19,0.42,0.09,0.06,true);
      for(const sx of [-1,1])B.box(sx*0.62,0.42,-2.18,0.46,0.13,0.06,TRIM);
    }
    B.box(0,0.56,2.236,1.5,0.16,0.04,TRIM);lampUnit(L,false,0.5,0.58,2.252,0.5,0.1,0.04,true);
    if(B.panels)wrapBumper(B,-2.136,.335,.936,col,.082,.15);
    else for(const sx of [-1,1])sideSeam(B,sx,[[0.5,0.5],[0.98,0.6]],TRIM,0.15);  // air intakes in front of the back wheels
    carDetails(B,col,{mw:0.84,my:0.84,mz:-0.55,sl:[0.98,0.2,2.3]});carGrille(B,-2.22,0.24,1.4,0.14,1);
    carParts(B,L,col,this,{doors:[-0.97,0.97],detail:fitted?sportsIntake:null,bonnet:[-2.08,-0.9],boot:[1.7,2.12],pf:[-2.228,0.45],pr:[2.246,0.45],ex:fitted?false:[0.45,0.22],crease:false});}},
  van:{name:'Van',seatZ:-1.27,cushion:.9,top:26.4,accel:7.5,steer:0.85,grip:0.85,hw:1.03,hl:2.5,wr:0.38,wx:0.97,wz:1.75,pitch:0.8,cam:1.5,hy:0.85,ty:1.1,build(B,L,col){
    carBody(B,[[-2.52,0.4,0.88,0.92],[-2.4,0.3,1.06,1.02],[-1.9,0.28,1.15,1.03],[2.35,0.28,1.15,1.03],[2.52,0.34,1.12,0.98]],col,{nT:6});
    // Keep the original glass measurements for the actor's boarding path.
    const cab={zf:-2.38,zr:-1.5,rf:-1.6,rr:-1.5,yr:2.12,wr:.92,rear:false,roofSlab:false};
    const fitted=detailed('vehicles')||detailed('npc')||detailed('player');
    if(fitted){
      carShell(B,[[-.78,1.04,2.21,1],[-.66,1.04,2.28,1.01],[2.38,1.05,2.3,1],[2.52,1.05,2.26,.97]],col,{nT:10,nB:12,tumble:.96});
      carGlass(B,col,{zf:cab.zf,zr:-.758,rf:-1.89,rr:-.68,yr:2.205,wr:.916,wb:.95,belt:1.175,rear:false,anchor:cab});
      // Join the raised belt to the nose and close the window surround.
      B.box(0,.912,-2.313,1.927,.264,.138,col);
      for(const s of [-1,1]){
        B.box(s*.931,.912,-1.559,.087,.264,1.543,col);
        B.box(s*.927,1.04,-.796,.103,1.17,.108,col);
        if(!B.lo){
          B.box(s*.949,1.159,-.856,.03,1.04,.027,TRIM);
          B.box(s*.952,1.164,-1.592,.04,.041,1.491,TRIM);
          B.tube(s*.962,1.219,-2.35,s*.929,2.17,-1.9,.018,.019,TRIM,6);
          B.tube(s*.935,1.51,-2.197,s*1.021,1.51,-2.05,.046,.037,TRIM,7);
        }
      }
    }else{
      carShell(B,[[-1.55,1.05,1.15,.98],[-1.15,1.05,2.27,1],[2.38,1.05,2.3,1],[2.52,1.05,2.26,.97]],col,{nT:6,nB:12,tumble:.95});
      carGlass(B,col,cab);
      for(const sx of [-1,1])B.box(sx,1.4,-1.25,.04,.62,.6,GLASS);
    }
    if(!B.lo&&detailed('vehicles'))vanBody(B,L,col);
    else B.box(0,1.45,2.535,1.6,.6,.03,GLASS);
    carBumper(B,-2.5,0.38,1.02);carBumper(B,2.52,0.38,1.02);carLamps(L,-2.42,2.5,0.78,1.0,0.72,{noHead:1,hr:0.42,wr:0.22,xr:0.88});
    lampUnit(L,true,0.68,0.66,-2.535,0.42,0.18,0.06,true);for(const sx of [-1,1])B.box(sx*0.68,0.64,-2.52,0.46,0.22,0.05,TRIM);  // head lamps in dark housings
    carDetails(B,col,{mw:1.0,my:1.5,mz:fitted?-2.06:-1.6,gz:-2.5,gy:0.62,gw:0.9,gh:0.22,sl:[1.03,0.1,3]});
    // the cab door (cut round the front wheel), the sliding door and its rail, the back doors
    if(fitted){
      carParts(B,L,col,this,{lines:[[[-2.19,1.09],[-2.19,.94],[-1.34,.94],[-1.24,.63],[-1.24,.42],[-.797,.42],[-.797,1.11]],
        [[-.61,2.09],[-.61,.42],[.91,.42],[.91,2.09],[-.61,2.09]],[[.91,1.08],[2.1,1.08]]],
        handles:[[-1.01,.976],[-.4,1.29]],gate:[.85,.45,2.15],endLines:[[[0,.45],[0,2.15]]],pf:[-2.605,.38],pr:[2.526,.62],fuelZ:1.15});
      return;
    }
    carParts(B,L,col,this,{lines:[[[-1.56,1.95],[-1.56,0.93],[-1.24,0.62],[-1.24,0.42]],[[-0.62,1.95],[-0.62,0.42]],[[0.9,1.95],[0.9,0.42]],[[-1.24,0.42],[0.9,0.42]],[[-1.56,1.95],[0.9,1.95]],[[0.9,1.08],[2.1,1.08]]],
      handles:[[-0.75,1.3],[0.75,1.3]],gate:[0.85,0.45,2.15],endLines:[[[0,0.45],[0,2.15]]],pf:[-2.605,0.38],pr:[2.526,0.62],fuelZ:1.15});}},
  pickup:{name:'Pickup',seatZ:-.578,top:30.5,accel:9,steer:0.9,grip:0.95,hw:1.03,hl:2.5,wr:0.38,wx:0.98,wz:1.7,pitch:0.85,cam:1,hy:0.85,ty:0.95,build(B,L,col){
    carBody(B,[[-2.52,0.42,0.9,0.92],[-2.4,0.32,1.06,1.02],[-1.9,0.3,1.13,1.03],[-0.15,0.3,1.16,1.03],[0.05,0.3,1.16,1.03]],col,{nT:6});B._flat=[[0.04,2.5,1.0,0.3,1.16]];  // (the load bed's sides, for the parts)
    carGlass(B,col,{zf:-1.6,zr:0.04,rf:-1.05,rr:-0.02,yr:1.94,wr:0.86});
    skinPanel(B,()=>B.box(0,0.3,1.27,2.0,0.86,2.46,col));B.box(0,1.14,1.27,1.8,0.02,2.3,0x3a3a3a);for(const sx of [-1,1])B.box(sx*0.96,1.15,1.27,0.12,0.06,2.46,shade(col,0.85));  // the load bed
    carBumper(B,-2.5,0.4,1.02,CHROME,0.12);carBumper(B,2.52,0.4,1.0,CHROME,0.12);carLamps(L,-2.42,2.51,0.8,0.86,0.72,{noHead:1,hr:0.3,wr:0.18,xr:0.9});
    lampUnit(L,true,0.74,0.66,-2.54,0.34,0.18,0.06,true);for(const sx of [-1,1])B.box(sx*0.74,0.64,-2.525,0.4,0.23,0.05,CHROME);  // head lamps in chrome surrounds
    carDetails(B,col,{mw:0.98,my:1.4,mz:-1.25,gz:-2.5,gy:0.6,gw:1.0,gh:0.3,sl:[1.03,-0.9,1.6]});
    carParts(B,L,col,this,{doors:[-1.21,0.0],bonnet:[-2.38,-1.65],tail:2.5,gate:[0.85,0.52,1.08],pf:[-2.625,0.4],pr:[2.506,0.66],hc:CHROME,fuelZ:1.05});}},
  suv:{name:'SUV',top:31,accel:9.5,steer:0.9,grip:0.92,hw:1.07,hl:2.6,wr:0.44,wx:1.0,wz:1.62,pitch:0.85,cam:1.3,hy:1.0,ty:1.06,build(B,L,col){
    // a big square off-roader: a long, high, flat bonnet with a bulge down its middle, an upright windscreen set well
    // back, a tall grille between square lamps, black plastic bumpers, arches and sills, a spare wheel on the back
    carBody(B,[[-2.58,0.46,1.28,1.0],[-2.54,0.34,1.37,1.06],[-2.32,0.32,1.4,1.07],[-0.9,0.32,1.42,1.07],[2.36,0.32,1.42,1.07],[2.52,0.35,1.39,1.05],[2.56,0.46,1.31,1.0]],col,{nT:10,nB:14,tumble:0.98});
    carGlass(B,col,{zf:-0.92,zr:2.5,rf:-0.62,rr:2.4,yr:2.04,wr:0.9,bz:0.42,dz:1.66,cw:0.2});
    B.blob(0,1.32,-1.72,0.86,0.15,1.5,col,{seg:8,rings:4,n:4});  // the bulge down the bonnet
    for(const sx of [-1,1])B.box(sx*1.06,0.32,0,0.08,0.26,2.15,TRIM);  // sills (round plastic arches: carParts' lips)
    if(B.panels){
      wrapBumper(B,-2.46,.46,1.07,TRIM,.18,.14);
      wrapBumper(B,2.45,.46,1.07,TRIM,.18,.14);
    }else{
      B.box(0,0.28,-2.56,2.14,0.36,0.16,TRIM);B.box(0,0.28,2.55,2.14,0.36,0.16,TRIM);
    }
    B.box(0,0.2,-2.5,1.2,0.12,0.24,0x3a3d44);  // bumpers, a skid plate
    // the grille, tall and upright, between square lamps in dark housings
    B.box(0,0.72,-2.57,1.12,0.46,0.04,TRIM);carGrille(B,-2.59,0.72,1.12,0.46,0);for(const y of [0.84,0.98,1.1])B.box(0,y,-2.594,1.06,0.035,0.02,CHROME);
    lampUnit(L,true,0.78,0.96,-2.605,0.38,0.22,0.06,true);for(const sx of [-1,1])B.box(sx*0.78,0.94,-2.588,0.42,0.26,0.05,TRIM);
    lampUnit(L,false,0.9,0.86,2.575,0.16,0.42,0.06,true);
    B.tube(0,1.06,2.56,0,1.06,2.86,0.44,0.44,TRIM,12);B.tube(0,1.06,2.86,0,1.06,2.89,0.2,0.2,CHROME,8);  // the spare wheel on the back
    for(const sx of [-1,1])B.tube(sx*0.7,2.17,-0.45,sx*0.7,2.17,2.2,0.035,0.035,CHROME,4);for(const z of [0.35,1.55])B.box(0,2.15,z,1.48,0.04,0.07,TRIM);  // roof rails, crossbars
    for(const sx of [-1,1])for(const z of [-0.45,2.2])B.box(sx*0.7,2.08,z,0.06,0.1,0.06,TRIM);
    carDetails(B,col,{mw:1.0,my:1.52,mz:-0.7});
    carParts(B,L,col,this,{doors:[-0.88,0.42,1.08],bonnet:[-2.46,-0.98],gate:[0.8,0.66,1.34],pf:[-2.646,0.46],pr:[2.636,0.46],lip:TRIM,lipH:0.045,sill:0.64,ex:[0.5,0.24]});}},
  wagon:{name:'Estate',top:33,accel:11,steer:1,grip:1,hw:1,hl:2.4,wr:0.36,wx:0.95,wz:1.5,pitch:0.95,cam:0.3,hy:0.68,ty:0.76,build(B,L,col){
    // the saloon's front, a long roof running back to an upright tailgate, lamps up the back corners, roof rails
    carBody(B,[[-2.42,0.34,0.8,0.86],[-2.36,0.25,0.86,0.96],[-2.16,0.22,0.89,1],[-1.3,0.22,0.93,1],[-1.0,0.22,0.95,1],[0.6,0.22,0.97,1],[2.1,0.22,0.98,1],[2.32,0.27,0.97,0.97],[2.42,0.36,0.95,0.88]],col,{nT:5,tumble:0.92});
    carGlass(B,col,{zf:-1.07,zr:2.36,rf:-0.37,rr:2.2,yr:1.48,wr:0.72,bz:0.25,dz:1.38,cw:0.22});
    for(const sx of [-1,1]){B.tube(sx*0.6,1.57,-0.3,sx*0.6,1.57,1.95,0.025,0.025,CHROME,4);for(const z of [-0.3,1.95])B.box(sx*0.6,1.52,z,0.05,0.06,0.07,TRIM);}  // roof rails
    const bc=shade(col,0.92);carBumper(B,-2.38,0.38,0.99,bc,0.11,0.24);carBumper(B,2.38,0.4,0.99,bc,0.11,0.24);
    for(const z of [-2.5,2.5])B.box(0,0.3,z,1.5,0.04,0.03,TRIM);  // the rubbing strips
    lampUnit(L,true,0.61,0.6,-2.425,0.5,0.17,0.07,true);lampUnit(L,false,0.72,0.56,2.435,0.24,0.36,0.07,true);
    for(const sx of [-1,1]){B.box(sx*0.61,0.58,-2.412,0.55,0.21,0.06,TRIM);B.box(sx*0.72,0.54,2.425,0.28,0.4,0.06,TRIM);}
    carDetails(B,col,{mw:0.87,my:1,mz:-0.86,gz:-2.4,gy:0.58,gw:0.66,gh:0.17,sl:[0.99,0.25,2.6]});
    carParts(B,L,col,this,{doors:[-1.04,0.25,1.04],bonnet:[-2.31,-1.12],gate:[0.52,0.58,0.92],pf:[-2.5,0.41],pr:[2.426,0.5],aerial:1});}},
  muscle:{name:'Muscle',seatZ:.386,top:39,accel:16,steer:0.95,grip:0.95,hw:1.02,hl:2.4,wr:0.37,wx:0.98,wz:1.52,pitch:0.72,cam:0.3,hy:0.6,ty:0.74,build(B,L,col){
    // a fastback: long bonnet with a low scoop, a low roof sloping down to a short deck, a full-width grille with four
    // round head lamps, a full-width tail panel
    carBody(B,[[-2.42,0.34,0.76,0.92],[-2.34,0.26,0.84,1.0],[-1.8,0.22,0.87,1.02],[-0.6,0.22,0.9,1.02],[0.9,0.22,0.95,1.02],[1.9,0.22,0.97,1.02],[2.3,0.26,0.95,0.98],[2.42,0.34,0.91,0.9]],col,{nT:5});
    carGlass(B,col,{zf:-0.56,zr:1.78,rf:0.04,rr:0.86,yr:1.37,wr:0.72,cw:0.3,sail:[0.98,0.05]});
    B.blob(0,0.84,-1.3,0.62,0.13,0.95,col,{seg:8,rings:4,n:3});B.box(0,0.88,-1.76,0.46,0.07,0.04,TRIM);  // the bonnet scoop
    for(const sx of [-1,1]){
      const stripe={x:sx*.17,seg:8};
      if(B.pilot){
        B.loft([[-2.38,.72,.8,.08],[-.57,.86,.914,.08]],0x16181c,stripe);
        B.loft([[1.78,.91,.985,.08],[1.9,.93,1,.08]],0x16181c,stripe);
      }else B.loft([[-2.38,.72,.8,.08],[1.9,.93,1,.08]],0x16181c,stripe);
    }
    B.box(0,0.96,2.28,1.7,0.05,0.22,col);  // a lip spoiler
    carBumper(B,-2.4,0.34,1.0,CHROME,0.08);carBumper(B,2.42,0.36,1.0,CHROME,0.08);
    B.box(0,0.44,-2.4,1.7,0.32,0.06,TRIM);carGrille(B,-2.43,0.46,1.0,0.28,0);B.box(0,0.44,-2.432,1.74,0.025,0.02,CHROME);B.box(0,0.755,-2.432,1.74,0.025,0.02,CHROME);
    for(const sx of [-1,1])for(const x of [0.6,0.8]){B.tube(sx*x,0.6,-2.42,sx*x,0.6,-2.445,0.095,0.095,CHROME,10);L.blob(sx*x,0.52,-2.44,0.15,0.15,0.05,HEAD,{seg:10,rings:4,dark:1});}  // four round head lamps
    carLamps(L,0,2.4,0,0.62,0,{noHead:1,hr:0.13,wr:0.64,xr:0.52});B.box(0,0.58,2.408,1.72,0.22,0.04,TRIM);
    carDetails(B,col,{mw:0.86,my:1.0,mz:-0.38,sl:[1.02,0.15,2.5]});
    for(const sx of [-1,1])lampRole(L,sx<0?LR.indL:LR.indR,()=>L.blob(sx*0.7,0.3,-2.47,0.14,0.05,0.05,AMBER,{seg:6,rings:3,dark:1}));  // front indicators, under the bumper
    for(const sx of [-1,1])B.tube(sx*0.45,0.2,2.25,sx*0.45,0.21,2.5,0.06,0.06,CHROME,6);  // twin exhausts
    carParts(B,L,col,this,{doors:[-0.95,0.62],bonnet:[-2.26,-0.66],boot:[1.84,2.3],pf:[-2.486,0.34],pr:[2.426,0.47],ex:false,hc:CHROME,aerial:1});}},
  city:{name:'City car',top:24.5,accel:9,steer:1.3,grip:1.05,hw:0.8,hl:1.4,wr:0.28,wx:0.72,wz:0.88,pitch:1.3,cam:-1,hy:0.66,ty:0.72,build(B,L,col){
    const top=col===0xf2f2f2||col===0xf2b33d?0x2b2d33:0xf4f4f0;  // a two-tone roof (dark on a light car)
    carBody(B,[[-1.43,0.32,0.6,0.58],[-1.37,0.25,0.72,0.73],[-1.18,0.2,0.82,0.79],[-0.75,0.2,0.9,0.8],[0.5,0.2,0.95,0.8],[1.18,0.21,0.96,0.79],[1.37,0.27,0.93,0.73],[1.44,0.36,0.86,0.6]],col,{nT:3,tumble:0.92});
    // The bonnet and tail roll in sharply at the top. Seat the glass on
    // the wider shoulder below them so the doors clear both front seats.
    const compact=detailed('vehicles')||detailed('npc')||B.pilot;
    carGlass(B,col,{zf:-0.9,zr:compact?1.28:1.38,rf:-0.35,rr:1.15,yr:1.53,wr:0.62,bz:0.45,roof:top,
      belt:compact ? .72 : undefined,doorDepth:compact ? .044 : undefined});
    // round headlamps like eyes on the front of the bonnet, chrome rims; a little grille below like a smile
    for(const sx of [-1,1]){B.tube(sx*0.5,0.66,-1.24,sx*0.5,0.68,-1.36,0.17,0.15,CHROME,10);L.blob(sx*0.5,0.53,-1.38,0.26,0.27,0.1,HEAD,{seg:10,rings:4,dark:1});}
    B.box(0,0.4,-1.41,0.56,0.08,0.05,TRIM);B.box(0,0.5,-1.42,0.34,0.05,0.04,CHROME);
    for(const sx of [-1,1]){
      if(B.panels)sideSeam(B,sx,[[-.48,.5],[.48,.5]],CHROME,.018);
      else B.box(sx*0.795,0.5,0,0.025,0.05,1.9,CHROME);
    }
    lampUnit(L,false,0.56,0.58,1.37,0.14,0.3,0.1);  // the side strip, tall round tail lamps
    for(const sx of [-1,1])lampRole(L,sx<0?LR.indL:LR.indR,()=>L.blob(sx*0.48,0.41,-1.41,0.13,0.06,0.06,AMBER,{seg:6,rings:3,dark:1}));  // front indicators
    carBumper(B,-1.38,0.3,0.76,CHROME,0.07,0.12);carBumper(B,1.4,0.32,0.76,CHROME,0.07,0.12);  // chrome, like its trim
    carDetails(B,top,{mw:0.72,my:1.0,mz:-0.62,sl:[0.8,0.05,1.5]});carGrille(B,-1.435,0.4,0.56,0.08,1);
    carParts(B,L,col,this,{doors:[-0.5,0.5],bonnet:[-1.3,-0.95],gate:true,pf:[-1.465,0.3],pr:[1.446,0.5]});}},
  roadster:{name:'Roadster',top:40,accel:16,steer:1.2,grip:1.2,hw:0.92,hl:2,wr:0.33,wx:0.9,wz:1.3,pitch:1.25,cam:-0.3,hy:0.55,ty:0.68,cockpit:{seat:[0.94,0.42],wheel:[0.98,-0.2],floor:.56,cushion:.875},
    bucket:{floor:.247,cushion:.482,wheelY:.936,fit:1},build(B,L,col){
    carBody(B,[[-2.02,0.3,0.54,0.72],[-1.9,0.22,0.64,0.88],[-1.4,0.2,0.72,0.92],[-0.3,0.2,0.78,0.92],[0.9,0.2,0.82,0.92],[1.75,0.22,0.84,0.9],[2.0,0.3,0.8,0.8]],col,{tumble:0.85});
    carShell(B,[[-1.95,0.3,0.6,0.1],[-1.82,0.25,0.72,0.18],[-1.3,0.2,0.83,0.21],[-0.8,0.2,0.8,0.19],[-0.45,0.22,0.76,0.08]],col,{nT:3,nB:6,tumble:0.8},0.7);  // the front wings
    if(B.pilot){
      B.openCabin(-.5,.79);
      const floor=this.bucket.floor;
      B.box(0,floor-.04,.15,1.45,.04,1.4,0x2a2422);
      B.box(0,floor,.15,.18,.345,1.4,TRIM);
      if(!B.liveScreen){
        B.box(0,.592,.33,.145,.034,.354,0x533b30);
        B.tube(0,.579,.012,0,.73,-.016,.023,.018,0x55585e,7);
        B.blob(0,.694,-.016,.067,.062,.069,TRIM,{seg:8,rings:4});
      }
      for(const side of [-1,1]){
        B.box(0,floor,side<0?-.47:.78,1.45,.8-floor,.1,TRIM);
        B.box(side*.696,floor,.15,.06,.81-floor,1.4,0x2a2422);
        B.tube(side*.724,.718,-.36,side*.815,.86,-.34,.046,.035,col,8);
        B.box(side*.36,floor,.49,.41,.17,.4,TRIM);
        const seatStart=B.uv.length;
        B.blob(side*.37,this.bucket.cushion-.085,.42,.49,.085,.52,0x82513a,{seg:12,rings:4,n:4});
        B.blob(side*.37,.42,.69,.49,.625,.19,0x82513a,{seg:12,rings:6,n:4});
        B.blob(side*.37,1.015,.708,.311,.192,.16,0x613826,{seg:12,rings:4,n:3});
        if(B.liveScreen)trimFinish(B,seatStart,8);
      }
    }else{
      B.box(0,.78,.15,1.45,.03,1.4,0x2a2422);
      for(const sx of [-1,1]){
        B.box(sx*.36,.8,.42,.5,.14,.5,0xa8754e);
        B.blob(sx*.36,.8,.74,.5,.52,.18,0xa8754e,{seg:8,rings:4});
      }
    }
    B.box(0,.78,-.48,1.45,.2,.16,TRIM);
    if(!B.pilot)B.tube(-.36,.98,-.2,-.36,1.04,-.13,.15,.15,TRIM,8);
    if(B.pilot||detailed('vehicles')){
      B.box(0,.73,-.526,1.56,.133,.14,TRIM);
      const corners=[[-.78,.854,-.582],[.78,.854,-.582],[.699,1.351,-.294],[-.699,1.351,-.294]];
      facet(B,corners,GLASS,[0,0,-1]);
      if(B.liveScreen)B.screen={yb:corners[0][1],zf:corners[0][2],yr:corners[2][1],rf:corners[2][2],wb:corners[1][0],wr:corners[2][0],side:.026};
      for(const i of [1,2,3])B.tube(...corners[i],...corners[(i+1)%4],.027,.027,TRIM,7);
    }else B.loft([[-0.62,0.8,0.86,0.78],[-0.45,0.8,1.18,0.76]],GLASS,{nT:3,tumble:0.9,seg:12,dark:1});  // windscreen
    for(const sx of [-1,1])B.loft([[0.95,0.8,0.98,0.22],[1.6,0.78,0.88,0.16]],col,{x:sx*0.36,seg:8});  // humps behind the seats
    carBumper(B,-1.99,0.3,0.88,BUMP,0.08);carBumper(B,2.0,0.32,0.86,BUMP,0.08);
    if(!B.lo&&detailed('vehicles'))roadsterBody(B,L);
    else carLamps(L,-1.94,1.98,0.5,0.64,0.6,{hf:0.1,wf:0.36,hr:0.1,wr:0.36});
    carDetails(B,col,{mw:0.84,my:0.86,mz:-0.35,sl:[0.92,0.1,1.9]});
    carParts(B,L,col,this,{doors:[-0.86,0.3],bonnet:[-1.88,-0.68],boot:[1.62,1.9],pf:[-2.075,0.3],pr:[2.006,0.5]});}},
};
const CAR_MIX=['sedan','sedan','sedan','hatch','hatch','city','city','wagon','wagon','suv','suv','van','van','pickup','sports','muscle','roadster'];  // traffic and parked cars
// (a share of them two-wheelers: BIKE_MIX, js/bikes.js)
const pickCarType=r=>{const f=r();return f<BIKE_SHARE?BIKE_MIX[f/BIKE_SHARE*BIKE_MIX.length|0]:CAR_MIX[(f-BIKE_SHARE)/(1-BIKE_SHARE)*CAR_MIX.length|0];};
// A town's cars are plain, cheap ones (the owner, 2026-12-13: no sports cars, roadsters or SUVs in towns, more budget
// cars): small hatchbacks and city cars, a few saloons and estates, vans and pickups, the odd scooter, in sober colours.
// townCar makes one; townAt says a spot is in a town; townFits says a car already made may be seen there.
const TOWN_MIX=['hatch','hatch','hatch','hatch','hatch','city','city','city','city','sedan','sedan','wagon','van','van','pickup','pickup'];
const TOWN_COLS=[0xa7b1bc,0xf2f2f2,0x2b2d33,0x1f4d7a,0x7a2a2a,0x2f5a44,0xc9b98a,0x6f7a86,0x8a5a32,0xd9d2c0,0x3f6a8a,0x9a3a30];
const townCarType=r=>{const f=r();return f<0.06?'scooter':TOWN_MIX[Math.min(TOWN_MIX.length-1,(f-0.06)/0.94*TOWN_MIX.length|0)];};
const townCar=(r,rider)=>{const c=makeCar(pick(TOWN_COLS,r),townCarType(r),rider);c.plain=true;return c;};  // (plain: made for a town)
const townAt=(x,z)=>!!(cityAt(Math.floor(x/CH),Math.floor(z/CH))||{}).town;
const townFits=c=>TOWN_MIX.includes(c.type)||c.type==='scooter'||c.type==='bus';
// how shiny a part of a car is, from its colour (carMat in js/textures.js): glass, chrome, dark plastic and rubber, paint
// Tag painted panels separately from dark plastic, trim and upholstery.
const paintGloss=detailed('vehicles') ? .113 : .1;
const carGloss=c=>c===GLASS?0.85:c===CHROME?0.6:c===TRIM||c===BUMP||c===0x16181c||c===0x3a3a3a||c===0x2a2422||c===0x15171a?0.06:0.1;
// every car of the same type and colour shares one model (body and lights), made the first time it's needed
const CAR_GEO=new Map();
// (rider: a bike with its rider on it, for traffic: bikeRider in js/bikes.js. open: the model for a car near you, its
// glass a third geometry of its own (see-through: carGlassMat) and its cabin inside (carCabin in js/carparts.js), with
// a driver if open is 'd', the recessed cabin if 'p' or the active car with moving wipers if 'w')
function carGeo(type,col,lo=false,rider=false,open=false){const key=type+'|'+col+(lo?'|lo':'')+(rider?'|r':'')+(open?'|o'+open:'');let g=CAR_GEO.get(key);
  if(!g){const T=CAR_TYPES[type],B=new GB(),L=new GB();B.glossOf=carGloss;B.lo=lo;L.lo=lo;if(lo)B.minSize=0.5;
    if(!lo&&!T.bike&&type!=='bus'&&detailed('vehicles'))B.panels=[];
    if(!T.bike&&detailed('vehicles'))B.glossOf=c=>c===col?paintGloss:carGloss(c);
    if(open){B.gl=new GB();B.gl.glossOf=carGloss;B.glCol=GLASS;B.open=true;B.driver=open==='d';
      B.liveScreen=open==='w';
      if(B.liveScreen)B.cabinType=type;
      B.pilot=B.liveScreen||open==='p'||detailed('vehicles')||detailed('npc');
      B.empty=open==='e';
    }
    if(T.bike&&detailed('vehicles')){
      B.minSize=0;
      bikeBody(B,L,type,col);
    }else T.build(B,L,col);
    if(rider)bikeRider(B,T,col);if(B._drv)T._drv=B._drv;
    if(B.screen)T.screen=B.screen;
    g=open?[B.build(),L.build(),B.gl.build()]:[B.build(),L.build()];for(const x of g)x.userData.shared=true;CAR_GEO.set(key,g);}
  return g;}
// a parked car that's only scenery, baked into a block's builder gb (no draw call of its own): the low-detail model
// and four simple wheels, at (x, y, z) (y: the ground) facing heading h
function bakeCar(gb,type,col,x,y,z,h){const T=CAR_TYPES[type],c=Math.cos(h),s=Math.sin(h);gb.geo(carGeo(type,col,true)[0],x,y,z,h);
  for(const sx of [-1,1])for(const sz of [-1,1]){const at=a=>[x+a*c+sz*T.wz*s,z-a*s+sz*T.wz*c],[ax,az]=at(sx*(T.wx-0.12)),[bx,bz]=at(sx*(T.wx+0.15));
    gb.tube(ax,y+T.wr,az,bx,y+T.wr,bz,T.wr,T.wr,0x1c1c20,5);}}
// a type for a scenery car, from a number 0..1 (posRand: so it doesn't use the block's random numbers)
const sceneryCarType=f=>CAR_MIX[Math.min(CAR_MIX.length-1,f*CAR_MIX.length|0)];
function makeCar(col,type='sedan',rider=false){
  const T=CAR_TYPES[type],ridden=rider&&!!T.bike,[bg,lg]=carGeo(type,col,!!T.bike&&detailed('vehicles'),ridden);
  const obj=new THREE.Group(),rig=new THREE.Group(),body=new THREE.Mesh(bg,carMat),lights=new THREE.Mesh(lg,carLightMat);
  body.layers.enable(TRAFFIC_LAYER);lights.layers.enable(TRAFFIC_LAYER);
  body.castShadow=true;body.receiveShadow=true;rig.add(body,lights);obj.add(rig);scene.add(obj);if(T.bike)obj.rotation.order='YXZ';  // (a bike leans about its own length: rotation.z)
  // spin/wsteer drive the wheels; sy/svy (bounce) and pa/pw (nose up/down) are the body's springs
  return {T,type,col,rider:ridden,obj,rig,h:0,v:0,vl:0,steer:0,src:null,spin:0,wsteer:0,sy:0,svy:0,pa:0,pw:0,marks:[null,null]};
}

/* Distant wheels share the inexpensive mesh. Nearby cars share one
   instanced mesh per rim design. Motorbikes retain their narrow tyres.
   All batches share the same total instance limit. */
const WHEEL_R=0.35,WMAX=1024,WHEEL_NEAR=40,CAR_NEAR=70,CAR_IN=28;  // the wheel model's radius; each car type scales it to its own wr
const wheels=new THREE.InstancedMesh(wheelModel(WHEEL_R),propMat,WMAX),wheelsLo=new THREE.InstancedMesh(wheelModelLo(WHEEL_R),propMat,WMAX);  // (the models: js/carparts.js)
const rimBatches=detailed('vehicles')?['alloy','sport','steel'].map(style=>
  new THREE.InstancedMesh(roadWheel(WHEEL_R,style),propMat,WMAX)):[];
const wheelBatches=[wheels,wheelsLo,...rimBatches];
function nearWheels(c){
  if(!rimBatches.length||c.T.bike)return wheels;
  if(c.type==='van'||c.type==='pickup')return rimBatches[2];
  if(c.type==='sports'||c.type==='roadster'||c.type==='muscle')return rimBatches[1];
  return rimBatches[0];
}
for(const w of wheelBatches){w.layers.enable(TRAFFIC_LAYER);w.instanceMatrix.setUsage(THREE.DynamicDrawUsage);w.frustumCulled=false;w.castShadow=true;w.receiveShadow=true;w.count=0;scene.add(w);}
const _wm=new THREE.Matrix4(),_wq=new THREE.Quaternion(),_we=new THREE.Euler(0,0,0,'YXZ'),_wp=new THREE.Vector3(),_ws=new THREE.Vector3(1,1,1),_ms=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
/* tyre marks: dark strips laid behind the rear wheels while sliding. One instanced mesh holds the latest
   MARKS strips; when it is full the oldest strip is reused. */
const MARKS=600,tyreMarks=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
  new THREE.MeshBasicMaterial({color:0x0c0c0c,transparent:true,opacity:0.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}),MARKS);
tyreMarks.count=0;tyreMarks.frustumCulled=false;scene.add(tyreMarks);let markNext=0;
function layTyreMarks(c,sliding){
  const o=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h);
  for(let i=0;i<(c.T.bike?1:2);i++){const lx=i?c.T.wx:-c.T.wx,x=o.x+lx*co+c.T.wz*s,z=o.z-lx*s+c.T.wz*co,last=c.marks[i];  // rear wheel in world space
    c.marks[i]=sliding?{x,z}:null;if(!sliding||!last)continue;
    const dx=x-last.x,dz=z-last.z,len=Math.hypot(dx,dz);if(len<0.05||len>3)continue;
    _wp.set((x+last.x)/2,groundY(x,z,o.y,true)+0.14,(z+last.z)/2);  // high enough to sit on lawns, plazas and the stadium pitch
    _wq.setFromAxisAngle(_up,Math.atan2(dx,dz));_ms.set(0.26,1,len+0.05);
    tyreMarks.setMatrixAt(markNext,_wm.compose(_wp,_wq,_ms));markNext=(markNext+1)%MARKS;tyreMarks.count=Math.max(tyreMarks.count,markNext||MARKS);}
  tyreMarks.instanceMatrix.needsUpdate=true;
}
function updateWheels(dt,F){
  updateOccupants(traffic,camera,OPT.preset);
  for(const w of wheelBatches)w.count=0;
  let total=0;const cp=camera.position;
  const add=c=>{const o=c.obj,d2=(o.position.x-cp.x)**2+(o.position.z-cp.z)**2,d=Math.sqrt(d2);carLod(c,d);
    if(total>WMAX-4||Math.abs(o.position.x-F.x)>170||Math.abs(o.position.z-F.z)>170)return;  // far cars are hidden by fog anyway
    const T=c.T,k=T.wr/WHEEL_R,near=d<WHEEL_NEAR,W=near?nearWheels(c):wheelsLo;
    o.updateMatrix();
    const fit=rimBatches.length&&!T.bike&&c.type!=='bus'?tyreContact(c,d):null;
    updateCarLamps(c,dt);if(d<CSHADOW_SEE)carShadowAdd(c,fit);
    c.spin=(c.spin-c.v*dt/T.wr)%(Math.PI*2);_ws.set(T.ww||1,k,k);if(helmOn(c))helmPut(c);  // (a helmet on its seat: js/bikes.js)
    total+=T.bike?2:4;
    const put=()=>W.setMatrixAt(W.count++,_wm.compose(_wp,_wq,_ws).premultiply(fit?fit.world:o.matrix));
    if(T.bike)for(let i=0;i<2;i++){_we.set(c.spin,i?0:c.wsteer,0);_wq.setFromEuler(_we);if(!i&&c.wh){const f=wheelieFront(T,c.wh);_wp.set(0,f[0],f[1]);}else _wp.set(0,T.wr,i?T.wz:-T.wz);put();}  // (a bike: two thin ones in the middle)
    else for(let i=0;i<4;i++){
      _we.set(c.spin,i<2?c.wsteer:0,0);_wq.setFromEuler(_we);
      const travel=fit?(i===0||i===3?fit.travel:-fit.travel):0;
      _wp.set(i%2?T.wx:-T.wx,T.wr+travel,i<2?-T.wz:T.wz);put();
    }
  };
  traffic.forEach(add);freeCars.forEach(add);if(player.car)add(player.car);
  updateWindscreen(dt);
  const car=player.car;
  CAB.u.selector.value=!car||car.eng||car.ign>0?0:car.rev||car.v<-.3?-1:1;
  for(const ch of chunks.values())ch.parked.forEach(add);
  carShadowDone();helmDone();
  for(const w of wheelBatches){
    w.visible=w.count>0;
    if(w.count)w.instanceMatrix.needsUpdate=true;
  }
}
// a car's body by its distance d from the camera: within CAR_IN the open model, its cabin seen through glass of its
// own (traffic with a driver), then the detailed model, beyond CAR_NEAR the low-detail one; within CAR_FADE either
// side of CAR_NEAR both, dissolving from one to the other (carFadeMat in js/carparts.js; the low-detail one is the
// extra mesh c.lm). Only cars (not bikes or buses) and only while it's wearing one of them (a bus you ride swaps in
// its inside: js/bus.js)
function carLod(c,d){
  if(c.T.bike){
    if(!detailed('vehicles')&&!detailed('npc'))return;
    // Start small. Swap both meshes together, retaining any baked traffic rider.
    const [body,lamps]=c.rig.children,far=detailed('vehicles')&&d>(c.bikeFar===false?36:32);
    const baked=c.rider&&!c.occupant;
    if(c.bikeFar!==far||c.bikeRider!==baked){
      [body.geometry,lamps.geometry]=carGeo(c.type,c.col,far,baked);
      c.bikeFar=far;c.bikeRider=baked;
    }
    return;
  }
  if(c.type==='bus')return;
  const body=c.rig.children[0],b=player.board;
  // Keep the recessed footwell and cushions visible through the doorway.
  const pilot=(b?b.c===c&&!b.pass&&!c.jackD&&b.ph!=='walk':c.drv&&c===player.car)&&player.man.visual,
  drv=pilot&&c===player.car&&c.drv?'w':pilot||c.occupant?'p':(c.src==='traffic'||c.wreck||c.jackD)&&!c.drvOut?'d':'e',gs=c.gs||(c.gs={});
  const get=k=>gs[k]||(gs[k]=dmgGeo(c,k==='n'?carGeo(c.type,c.col)[0]:k==='f'?carGeo(c.type,c.col,true)[0]:carGeo(c.type,c.col,false,false,k[1])[0]));  // (a dented car's own copies: js/damage.js)
  get('n');if(!Object.values(gs).includes(body.geometry))return;
  // The open roadster has no roof to hide an empty cabin at medium range.
  const inside=c.T.cockpit&&(detailed('vehicles')||detailed('npc'))?CAR_NEAR-CAR_FADE:CAR_IN;
  const band=Math.abs(d-CAR_NEAR)<CAR_FADE,tier=d<inside?2:d<CAR_NEAR||band?1:0,key=tier===2?'o'+drv:tier?'n':'f',g=get(key);
  if(body.geometry!==g){body.geometry=g;
    if(tier===2){const gl=dmgGeo(c,carGeo(c.type,c.col,false,false,drv)[2]);if(!c.gm){c.gm=new THREE.Mesh(gl,carGlassMat());c.gm.layers.enable(TRAFFIC_LAYER);c.gm.renderOrder=2;c.rig.add(c.gm);}else c.gm.geometry=gl;}
    if(c.gm)c.gm.visible=tier===2;}
  const mat=band?carFadeMat(false):c.dcOn?c.dcM:carMat;if(body.material!==mat)body.material=mat;  // (a door open: js/cardoors.js)
  if(band&&!c.lm){c.lm=new THREE.Mesh(get('f'),carFadeMat(true));c.lm.receiveShadow=true;c.rig.add(c.lm);}
  if(c.lm)c.lm.visible=band;}
function placeCar(c,x,z,h){c.obj.position.set(x,groundY(x,z),z);c.h=h;c.obj.rotation.y=h;if(c.T.bike)c.obj.rotation.z=BIKE_STAND;}  // (a bike leans on its stand)
function disposeCar(c){releaseOccupant(c);scene.remove(c.obj);if(c.dg)for(const g of c.dg.values())g.dispose();DAMAGED.delete(c);c.rig.children.forEach(m=>{if(!m.geometry.userData.shared)m.geometry.dispose();if(m.material!==carLightMat&&m.material.userData.lu)m.material.dispose();});}  // (the shared models stay: carGeo; a car's own lamp material goes: updateCarLamps)
function detach(c){
  if(c.src==='traffic')traffic.splice(traffic.indexOf(c),1);
  else if(c.src==='free')freeCars.splice(freeCars.indexOf(c),1);
  else if(c.src&&c.src.parked)c.src.parked.splice(c.src.parked.indexOf(c),1);
  c.src=null;}

/* traffic: cars follow lanes on the road grid and pick a turn at every junction */
function tPose(c){
  let x,z,fx,fz;
  // road: lane centre 3 m right of the road's centre line, shifted toward the oncoming lane by c.lo while overtaking
  let y=0;
  if(c.mode==='road'&&c.link){linkPt(c.link,c.s,c.lo,_tp);x=_tp.x;z=_tp.z;fx=_tp.fx;fz=_tp.fz;y=HW_TOP*clamp(Math.min(c.link.A?c.s:3,c.link.B?c.link.L-c.s:3)/3,0,1)+_tp.y;}  // a highway (js/highway.js), up on its grass (and its bridges)
  else if(c.mode==='road'){const [dx,dz]=c.d;x=c.node[0]*CH-dz*3+dx*(6+c.s)+dz*c.lo;z=c.node[1]*CH+dx*3+dz*(6+c.s)-dx*c.lo;fx=dx;fz=dz;}
  else{const t=c.t,u=1-t,E=c.E,P=c.P,X=c.X;x=u*u*E.x+2*u*t*P.x+t*t*X.x;z=u*u*E.z+2*u*t*P.z+t*t*X.z;
    fx=2*u*(P.x-E.x)+2*t*(X.x-P.x);fz=2*u*(P.z-E.z)+2*t*(X.z-P.z);}
  c.h=Math.atan2(-fx,-fz)+(c.mode==='road'?Math.atan2(c.lov,Math.max(c.v,1)):0);c.obj.position.set(x,y,z);c.obj.rotation.y=c.h;}  // nose into a lane change
const _tp={x:0,z:0,fx:0,fz:0};
// how long the street a car is on is (from the end of one junction curve to the start of the next): a block, or a highway link
const legLen=c=>c.link?c.link.L:CH-12;
// the curve through junction `node` from direction d to direction nd: a quadratic Bezier E -> P -> X
function turnGeom(node,d,nd){
  const [dx,dz]=d,cx=node[0]*CH,cz=node[1]*CH;
  const E={x:cx-dz*3-dx*6,z:cz+dx*3-dz*6},X={x:cx-nd[1]*3+nd[0]*6,z:cz+nd[0]*3+nd[1]*6};
  const P=(nd[0]===dx&&nd[1]===dz)?{x:(E.x+X.x)/2,z:(E.z+X.z)/2}:{x:cx-dz*3-nd[1]*3,z:cz+dx*3+nd[0]*3};
  let len=0,px=E.x,pz=E.z;for(let i=1;i<=8;i++){const t=i/8,u=1-t,x=u*u*E.x+2*u*t*P.x+t*t*X.x,z=u*u*E.z+2*u*t*P.z+t*t*X.z;len+=Math.hypot(x-px,z-pz);px=x;pz=z;}
  return {E,P,X,len,node};
}
// choose the direction at the next junction as soon as the car enters a street, so its whole path ahead is known
function chooseNext(c){
  if(c.bus)return busChooseNext(c);  // buses follow their line (js/bus.js)
  if(c.taxi&&taxiChooseNext(c))return;  // a taxi on a job takes the shortest way (js/taxi.js)
  // a highway piece that goes on into another (js/highway.js): straight on, or now and then off at a slip road
  if(c.link&&c.link.next){const n=c.link.next;c.nextLink=n.length>1&&R0()<0.3?n[1]:n[0];c.next=null;return;}
  c.nextLink=null;
  const [dx,dz]=c.d,node=c.link?c.link.B:[c.node[0]+dx,c.node[1]+dz];  // (a highway link ends at its far junction)
  // (never into the sea or a parkway's removed streets; a highway link counts as a street)
  c.nd=pick([[dx,dz],[dx,dz],[-dz,dx],[dz,-dx]].filter(o=>roadLand(node,o)&&roadOpen(node,o)||linkAt(node,o)),R0);c.next=turnGeom(node,c.d,c.nd);c.next.link=linkAt(node,c.nd)||null;
}
function tStartTurn(c){Object.assign(c,c.next,{mode:'turn',t:0,lo:0,loT:0,lov:0,nlink:c.next.link,link:null});}
// a point on the lane: s metres along the street leaving `node` in direction d, lo metres toward the oncoming lane
function roadPt(node,d,s,lo,out){const [dx,dz]=d;out.x=node[0]*CH-dz*3+dx*(6+s)+dz*lo;out.z=node[1]*CH+dx*3+dz*(6+s)-dx*lo;return out;}
function bzPt(G,t,out){const u=1-t;out.x=u*u*G.E.x+2*u*t*G.P.x+t*t*G.X.x;out.z=u*u*G.E.z+2*u*t*G.P.z+t*t*G.X.z;return out;}
// where the car's centre will be after driving `dist` metres further along its path (street, junction curve, next street)
function pathAhead(c,dist,out){
  let G,t;
  if(c.mode==='road'){const rem=legLen(c)-c.s;if(dist<=rem)return c.link?linkPt(c.link,c.s+dist,c.lo,out):roadPt(c.node,c.d,c.s+dist,c.lo,out);
    if(c.nextLink)return linkPt(c.nextLink,dist-rem,c.nextLink.ramp?0:c.lo,out);G=c.next;t=(dist-rem)/G.len;}
  else{G=c;t=c.t+dist/c.len;}
  const nl=c.mode==='road'?G.link:c.nlink;
  return t<=1?bzPt(G,t,out):nl?linkPt(nl,(t-1)*G.len,0,out):roadPt(G.node,c.nd,(t-1)*G.len,0,out);
}
// the car to put into the traffic at (x, z), round F: c itself (one being recycled), or a new one if there's none, or if
// c doesn't belong where it would be seen (a sports car coming back in a town, or anywhere while you're in one; a
// town's plain car coming back somewhere else): the new one takes its place in the list
function trafficCar(c,x,z,F){const town=townAt(x,z)||townAt(F.x,F.z);
  if(c&&(town?!townFits(c):c.plain)&&!c.bus&&!c.taxi&&!c.knock&&!c.npcB&&c!==player.car){const i=traffic.indexOf(c);if(i>=0){disposeCar(c);traffic.splice(i,1,null);c=null;}}  // (its place in the list is kept for the new one)
  if(!c){c=taxiCityAt(x,z)&&R0()<0.12?makeCar(TAXI_COL,'taxi'):estateAt(Math.floor(x/CH),Math.floor(z/CH))?luxCar(R0):town?townCar(R0,true):makeCar(pick(CAR_COLS,R0),pickCarType(R0),true);c.src='traffic';const i=traffic.indexOf(null);if(i>=0)traffic[i]=c;else traffic.push(c);}  // (some of a city's traffic is taxis: js/taxi.js)
  return c;}
function spawnTraffic(c,F,init){
  const fx=Math.round(F.x/CH),fz=Math.round(F.z/CH);
  if(R0()<0.4&&spawnOnHighway(c,F,init))return;  // (near a highway, some traffic starts out on it: it has no junctions on the way)
  for(let tries=0;tries<20;tries++){
    const node=[fx+((R0()*7)|0)-3,fz+((R0()*7)|0)-3],d=pick([[1,0],[-1,0],[0,1],[0,-1]],R0),s=R0()*(CH-12);
    const x=node[0]*CH-d[1]*3+d[0]*(6+s),z=node[1]*CH+d[0]*3+d[1]*(6+s),dist=Math.hypot(x-F.x,z-F.z);
    if(dist<(init?25:80)||dist>R*CH||!roadLand(node,d)||!roadOpen(node,d))continue;  // no roads into the sea or a parkway
    if(traffic.some(o=>o!==c&&Math.hypot(o.obj.position.x-x,o.obj.position.z-z)<12))continue;
    if(freeCars.some(o=>Math.hypot(o.obj.position.x-x,o.obj.position.z-z)<12)||Math.hypot(player.x-x,player.z-z)<12)continue;  // not on top of a car left in the road, or you
    c=trafficCar(c,x,z,F);
    Object.assign(c,{mode:'road',node,d,s,cruise:8+R0()*4,v:6,stuck:0,ignore:0,lo:0,loT:0,lov:0,held:0,link:null});chooseNext(c);tPose(c);return;}
}
// a car somewhere on a highway link near F (in either lane where it's wide), if one passes close enough
function spawnOnHighway(c,F,init){
  const L=pick(HW_ALL,R0);if(!L||(L.pass&&traffic.filter(c=>c.link&&c.link.pass).length>=6))return false;let bi=-1,bd=1e9;  // (at most 6 on the pass road: js/mountains.js)
  for(let i=0;i<L.pts.length;i+=8){const d=Math.hypot(L.pts[i][0]-F.x,L.pts[i][1]-F.z);if(d<bd){bd=d;bi=i;}}
  if(bd>R*CH*0.8)return false;
  const s=clamp(L.cum[bi]+(R0()-0.5)*2*R*CH,Math.min(20,L.L/4),L.L-(L.B?80:20)),lo=linkW(L,s)>=1?HW_LANE2*[0,0,0,0,0,1,1,1,2,2][R0()*10|0]:0,p=linkPt(L,s,lo,{}),dist=Math.hypot(p.x-F.x,p.z-F.z);
  if(dist<(init?25:80)||dist>R*CH)return false;
  const near=o=>Math.hypot(o.obj.position.x-p.x,o.obj.position.z-p.z)<14;
  if(traffic.some(o=>o!==c&&near(o))||freeCars.some(near)||Math.hypot(player.x-p.x,player.z-p.z)<14)return false;
  c=trafficCar(c,p.x,p.z,F);
  Object.assign(c,{mode:'road',node:L.A||L.B||[0,0],d:L.d,s,cruise:8+R0()*4,v:15,stuck:0,ignore:0,lo,loT:lo,lov:0,held:0,link:L});chooseNext(c);tPose(c);return true;}
// is the oncoming lane free from just behind this car to len metres ahead of it?
function oncomingClear(c,len){
  const q=c.obj.position,[dx,dz]=c.d,ox=q.x+dz*6,oz=q.z-dx*6;  // the spot beside us in the oncoming lane
  const busy=(x,z)=>{const rx=x-ox,rz=z-oz,a=rx*dx+rz*dz;return a>-4&&a<len&&Math.abs(rx*dz-rz*dx)<1.6;};  // 1.6 m: in that lane, not parked at its kerb
  for(const o of traffic)if(o!==c&&busy(o.obj.position.x,o.obj.position.z))return false;
  for(const o of freeCars)if(busy(o.obj.position.x,o.obj.position.z))return false;
  const pc=player.car;return !(pc?busy(pc.obj.position.x,pc.obj.position.z):player.y<3&&!player.bus&&!player.train&&!player.taxi&&busy(player.x,player.z));
}
// on a highway: is the lane at offset lo free from `back` metres behind this car to `ahead` metres in front?
const _hlc={x:0,z:0};
function hwLaneClear(c,lo,back,ahead){
  const q=c.obj.position,pc=player.car,others=[];
  const by=o=>Math.abs(o.x-q.x)<ahead+20&&Math.abs(o.z-q.z)<ahead+20&&Math.abs(o.y-q.y)<3;  // (nearby, and not on the road under a bridge)
  for(const o of traffic)if(o!==c&&by(o.obj.position))others.push(o.obj.position);
  for(const o of freeCars)if(by(o.obj.position))others.push(o.obj.position);
  if(pc?by(pc.obj.position):by(player)&&!player.bus&&!player.train&&!player.taxi)others.push(pc?pc.obj.position:player);
  for(let a=-back;a<=ahead;a+=3){linkPt(c.link,c.s+a,lo,_hlc);for(const o of others)if(Math.hypot(o.x-_hlc.x,o.z-_hlc.z)<2.6)return false;}
  return true;
}
const _near=[],_ppl=[],_cross=[],_pa={x:0,z:0};
// are you (or your car) stopped right behind a traffic car, i.e. just part of a queue?
function youAreQueued(){
  const pc=player.car,o=pc?pc.obj.position:player,h=pc?pc.h:player.h,fx=-Math.sin(h),fz=-Math.cos(h);
  return traffic.some(t=>{const rx=t.obj.position.x-o.x,rz=t.obj.position.z-o.z,a=rx*fx+rz*fz;return a>0&&a<10&&Math.abs(rx*-fz+rz*fx)<1.6;});
}
// the first obstacle along the car's path: [free road ahead of its front bumper, what it is, the object (null = you on foot)]
// ppl: positions of people out on a crossing nearby; the car stops with room to spare for them ('ped')
function firstHit(c,near,ppl){
  const clear=c.T.hw*0.85,n=c.link?44:16;  // (on a highway, at speed, look further: 40 m)
  for(let k=1;k<=n;k++){const dist=k*0.9;pathAhead(c,dist,_pa);
    for(const g of ppl)if(Math.hypot(_pa.x-g.x,_pa.z-g.z)<clear+1.6)return [dist-c.T.hl,'ped',null];
    for(let i=0;i<near.length;i+=2){const o=near[i+1];
      if(o?obbDist(_pa.x,_pa.z,o)<clear:Math.hypot(_pa.x-player.x,_pa.z-player.z)<clear+0.5)return [dist-c.T.hl,near[i],o];}}
  return [1e9,null,null];
}
function updateTraffic(dt,F){
  if(OLD_WORLD&&traffic.length-BUSES.length-CAYT.length<OPT.traffic)spawnTraffic(null,F,false);  // (buses don't count, nor Sunset Cay's cars: js/v2traffic.js)
  updateKnocked(dt);lookScenes();const pc=player.car;
  // people out on a zebra crossing (walking across, or turning back once they've stepped off the kerb)
  _cross.length=0;for(const p of peds)if(p.ok&&p.cr&&(p.cr.go||p.cr.back&&p.cr.u>1.5))_cross.push(p.man.g.position);
  for(const c of traffic){
    if(c.sched||c.knock||c.cay||c.nwt)continue;  // (on Sunset Cay's roads: js/v2traffic.js)  // (a car knocked by a crash slides to a stop first: js/crash.js)  // (an intercity coach away from you keeps to its timetable instead: js/intercity.js)
    const q=c.obj.position;
    // look along the path we're about to drive (including the curve through the next junction) for the first thing
    // in the way: 'you' (you or your car), 'parked' (a car left in the road) or a traffic car. gap = free road ahead
    // of our front bumper. Traffic never drives through traffic, except a car stuck inside a junction behind other
    // traffic (gridlock, once we've been stuck 3.5 s). A car held up by you or a parked car is never driven through.
    const near=_near;near.length=0;const rr=c.link?46:22,close=o=>Math.abs(o.obj.position.x-q.x)<rr&&Math.abs(o.obj.position.z-q.z)<rr;
    if(pc){if(Math.abs(pc.obj.position.y-q.y)<3)near.push('you',pc);}else if(Math.abs(player.y-q.y)<3&&!player.inside&&!player.deck&&!player.bus&&!player.train&&!player.taxi&&!player.wheel)near.push('you',null);  // (not you up on a platform or roof, or on a bus)
    for(const o of freeCars)if(close(o)&&Math.abs(o.obj.position.y-q.y)<3)near.push('parked',o);  // (not a car on a bridge above, or below)
    for(const o of traffic)if(o!==c&&close(o)&&Math.abs(o.obj.position.y-q.y)<3&&(c.ignore<=0||o.mode!=='turn'||o.bk!=='car'))near.push(o.bus&&o.bus.at||o.taxi&&o.taxi.job&&o.taxi.ph!=='go'?'bus':o,o);  // (a bus at a stop, or a taxi at the kerb, can be overtaken)
    const ppl=_ppl;ppl.length=0;for(const g of _cross)if(Math.abs(g.x-q.x)<22&&Math.abs(g.z-q.z)<22)ppl.push(g);
    let [gap,blocker,hitObj]=firstHit(c,near,ppl);
    // something standing in the junction ahead (you, your car, a car left there): try another way through it
    const still=blocker==='parked'||blocker==='bus'||(blocker==='you'&&(!pc||Math.abs(pc.v)<0.5));
    // (works on the approach, or just after entering the junction, by switching to another exit's curve)
    const turning=c.mode==='turn';
    if(!c.bus&&still&&c.v<0.5&&(turning||c.next)&&(turning?c.t<0.35:gap+c.T.hl>legLen(c)-c.s)&&(c.rr=(c.rr||0)+dt)>1){c.rr=0;
      const [dx,dz]=c.d,node=turning?c.node:c.next.node,old=turning?[c.nd,c.E,c.P,c.X,c.len,c.nlink]:[c.nd,c.next];
      for(const nd of [[dx,dz],[-dz,dx],[dz,-dx]])if((roadLand(node,nd)&&roadOpen(node,nd)||linkAt(node,nd))&&(nd[0]!==c.nd[0]||nd[1]!==c.nd[1])){
        const G=turnGeom(node,c.d,nd);G.link=linkAt(node,nd)||null;c.nd=nd;if(turning){c.E=G.E;c.P=G.P;c.X=G.X;c.len=G.len;c.nlink=G.link;}else c.next=G;
        const h=firstHit(c,near,ppl);if(h[0]>8||(h[1]&&typeof h[1]==='object')){[gap,blocker,hitObj]=h;break;}
        if(turning)[c.nd,c.E,c.P,c.X,c.len,c.nlink]=old;else[c.nd,c.next]=old;}}
    c.bk=!blocker?null:typeof blocker==='string'?blocker:'car';  // what's holding us up: 'you', 'parked', 'ped' or 'car'
    // impatient drivers: held up by you or a car left in the road, honk after a few seconds, then every few seconds.
    // Not while our light ahead is red or yellow (you're probably waiting at it too), and not when you're just
    // queuing behind other traffic. Once it turns green and you still don't move, they honk.
    const redAhead=c.mode==='road'&&!c.link&&hasSignals(c.node[0]+c.d[0],c.node[1]+c.d[1])&&signalAt(c.node[0]+c.d[0],c.node[1]+c.d[1],c.d[0]?1:0)!=='g';
    if((c.bk==='you'||c.bk==='parked')&&c.v<0.5&&gap<6&&!redAhead&&!(c.bk==='you'&&youAreQueued())){c.honk=(c.honk??2.5+R0()*2)-dt;if(c.honk<=0){carHorn(q,c.T.pitch,R0()<0.4);c.honk=3+R0()*5;}}
    else c.honk=null;
    // (on a country road, well before the junction, a bit faster; on a highway faster still)
    const cr=c.cruise*(c.link?(c.link.ramp?1.4:(c.link.cv||2.2)):c.mode==='road'&&(!c.bus||c.bus.line.inter)&&c.s<legLen(c)-28&&countryRoad(c.node,c.d)?1.6:1);  // (intercity coaches too: js/intercity.js)
    let target=gap<1.5?0:gap<8?cr*0.35:cr;
    c.waitLight=false;
    // on a highway: keep a distance that grows with speed behind whatever is ahead, and slow down for the junction at the end
    if(c.link){const bv=blocker&&typeof blocker==='object'?Math.max(0,blocker.v):blocker==='you'&&pc?Math.max(0,pc.v):0;
      if(blocker)target=gap<1.5?0:Math.min(cr,bv+Math.max(0,gap-3)*0.6);
      if(!c.link.next)target=Math.min(target,c.cruise*1.2+Math.max(0,legLen(c)-c.s-12)*0.5);  // (a junction at the end)
      else if(c.nextLink&&c.nextLink.ramp)target=Math.min(target,c.cruise*1.5+Math.max(0,legLen(c)-c.s)*0.4);  // (taking the slip road)
      // joining from a slip road: give way to the highway's outer lane (a car level with the end, or coming up to it)
      if(c.link.ramp==='on'&&c.s>c.link.L-70){const nx=c.link.next[0],me=c.link.L-c.s;
        if(traffic.some(o=>o!==c&&o.mode==='road'&&o.lo<1.7&&(o.link===nx&&o.s<10||o.link&&o.link!==c.link&&o.link.next&&o.link.next[0]===nx&&o.link.L-o.s<me+40&&o.link.L-o.s>me-10))){
          target=Math.min(target,Math.max(0,c.link.L-4-c.s)*0.7);c.waitLight=true;}}}
    // a car coming toward us in our lane (one that's overtaking): stop well short so it has room to pull back in
    const o2=typeof blocker==='object'&&blocker;if(o2&&o2.lo>0.5&&Math.cos(o2.h-c.h)<-0.5&&gap<14)target=gap<10?0:c.cruise*0.3;
    target=Math.min(target,lookSlow(c,cr));  // rubbernecking: slowing down to look at a crash, a wreck or a fire (js/reactions.js)
    // traffic lights: stop at the line on red, and on yellow if there's room to stop (about 6 m/s² of braking)
    if(c.mode==='road'&&!c.link){const nx=c.node[0]+c.d[0],nz=c.node[1]+c.d[1];
      if(hasSignals(nx,nz)){const st=signalAt(nx,nz,c.d[0]?1:0),dd=CH-16.2-c.T.hl-c.s;  // distance to the stop line
        const key=nx+','+nz;if(st==='y'&&c.v*c.v/12>=dd&&dd>-0.5)c.goJ=key;  // too close to stop on yellow: commit to going
        // (a car still pulling back into its lane after overtaking finishes that first)
        if(st!=='g'&&dd>-0.5&&c.goJ!==key&&c.lo<0.5&&(st==='r'||c.v*c.v/12<dd)){target=Math.min(target,dd<=0.3?0:Math.sqrt(10*dd));c.waitLight=true;}}}
    // a level crossing with its lights on (a train coming: js/trains.js): stop at the line, like at a red light
    if(c.mode==='road'&&!c.link){const dd=trXingStop(c);if(dd!==null&&(c.xw||c.v*c.v/12<dd+1)){c.xw=true;target=Math.min(target,dd<=0.3?0:Math.sqrt(10*dd));c.waitLight=true;}else c.xw=false;}
    if(c.bus)target=busDrive(c,dt,target);  // stopping at bus stops (js/bus.js)
    else if(c.taxi)target=taxiDrive(c,dt,target);  // a taxi picking you up or taking you somewhere (js/taxi.js)
    // queueing behind a car that waits at a light (or for people crossing) isn't "stuck", so it never pushes through the queue. Only a real
    // queue counts (same road, same direction), and anything still waiting after 30 s may unstick as a safety net.
    const o=typeof blocker==='object'?blocker:null;c.queued=!!(o&&gap<8&&o.mode==='road'&&c.mode==='road'&&o.d[0]===c.d[0]&&o.d[1]===c.d[1]&&(o.waitLight||o.queued||o.bk==='ped'));
    c.wait=c.v<0.3?(c.wait||0)+dt:0;
    // (giving way to people on a crossing isn't stuck either)
    if(c.v<0.3&&target===0&&((!c.waitLight&&!c.queued&&c.bk!=='ped')||c.wait>30))c.stuck+=dt;else c.stuck=0;
    if(c.stuck>3.5){c.ignore=2.5;c.stuck=0;} c.ignore-=dt;
    // overtaking: held up for 1.5 s mid-block by something that isn't moving and isn't traffic (you, your car, a car
    // left in the road), with the oncoming lane clear and room to finish before the junction: swing out, pass, pull in
    c.held=(!c.bus||c.busLo==null&&!c.bus.at)&&c.mode==='road'&&!c.link&&c.loT===0&&still&&c.v<0.5?c.held+dt:0;  // (no overtaking on a winding highway)
    if(c.held>1.5){c.held=0;
      // pull back in once our rear is past the obstacle's front; that, plus ~4 m to merge, must fit before the stop line
      const q2=hitObj?hitObj.obj.position:player,oa=(q2.x-q.x)*c.d[0]+(q2.z-q.z)*c.d[1],ohl=hitObj?hitObj.T.hl:0.4;
      const end=c.s+oa+ohl+c.T.hl+1,limit=hasSignals(c.node[0]+c.d[0],c.node[1]+c.d[1])?CH-16.2-c.T.hl-4:CH-14;
      if(end<limit&&!MT_ST.has(roadKey(c.node,c.d))&&oncomingClear(c,oa+ohl+70)){c.loT=6;c.passEnd=end;}}  // (not past the metro's pillars: js/metro.js)
    if(c.loT>0&&!c.link&&c.s>c.passEnd)c.loT=0;
    // changing lanes on a highway: catching up with something slower, move one lane in if it's clear (only where the
    // road is full width, with room to come back); one lane back out as soon as it's clear, and right out to the outer
    // lane before the road narrows again or the car takes a slip road (slowing down to find a gap). end: where it must be back by
    if(c.link&&c.mode==='road'&&!c.link.ramp){const L=c.link,end=c.nextLink&&c.nextLink.ramp?L.L-40:L.next?1e9:L.L-HW_T,inMax=HW_LANE2*(HW_LANES-1);c.lc=(c.lc||0)-dt;
      const must=c.loT>0&&c.s>end-30-30*c.loT/HW_LANE2,settled=Math.abs(c.lo-c.loT)<0.2;
      if(c.lc<=0&&settled){c.lc=0.5;
        if(!must&&c.loT<inMax&&blocker&&gap<30&&linkW(L,c.s)>=1&&c.s<end-120&&(typeof blocker!=='object'||blocker.v<cr*0.9)){if(hwLaneClear(c,c.loT+HW_LANE2,15,40))c.loT+=HW_LANE2;}
        else if(c.loT>0&&hwLaneClear(c,c.loT-HW_LANE2,10,must?12:30))c.loT-=HW_LANE2;}
      if(must)target=Math.min(target,cr*0.6);if(c.s>end-12)c.loT=0;}
    if(c.mode==='road'){const step=(c.link?3:4)*dt,dl=c.busLo!=null?c.busLo-c.lo:clamp(c.loT-c.lo,-step,step);c.lo+=dl;c.lov=dl/Math.max(dt,1e-4);}
    c.v+=clamp(target-c.v,-16*dt,4*dt);
    if(c.mode==='road'){c.s+=c.v*dt;const ln=legLen(c);
      if(c.s>=ln&&c.nextLink){let n=c.nextLink;if(n.ramp&&c.lo>0.5)n=c.link.next[0];  // (on into the next piece of highway, or onto the slip road; not yet in the outer lane, it can't)
        c.s-=ln;c.link=n;c.d=n.d;if(n.ramp){c.lo=c.loT=0;}c.node=n.A||n.B||c.node;chooseNext(c);}
      else if(c.s>=ln){const over=c.s-ln;tStartTurn(c);c.t=over/c.len;}}
    else{c.t+=c.v*dt/c.len;if(c.t>=1){const over=(c.t-1)*c.len;c.d=c.nd;c.mode='road';c.s=over;c.link=c.nlink||null;if(c.link)c.d=c.link.d;if(c.bus)busTurned(c);chooseNext(c);}}
    const h0=c.h;tPose(c);
    // back in its lane after a crash (js/crash.js): it eases out of the angle it came to rest at, and once it's moving, back across into the lane
    if(c.hOff){c.hOff*=Math.exp(-1.5*dt*Math.min(1,c.v/3));if(Math.abs(c.hOff)<0.01)c.hOff=0;c.h+=c.hOff;c.obj.rotation.y=c.h;if(c.v>5)c.loT=0;}
    // front wheels follow the turn: steering angle from how fast the car is turning
    c.wsteer+=(clamp(Math.atan(wrapA(c.h-h0)/Math.max(dt,1e-4)*2.76/Math.max(c.v,1)),-0.6,0.6)-c.wsteer)*(1-Math.exp(-dt*10));
    if(c.T.bike){const w=wrapA(c.h-h0)/Math.max(dt,1e-4);c.lean=(c.lean||0)+(bikeLean(w,c.v)-(c.lean||0))*(1-Math.exp(-dt*6));c.obj.rotation.z=c.lean;}  // a bike leans into the turn
    if(c.bus)c.obj.visible=Math.hypot(q.x-F.x,q.z-F.z)<R*CH+60;  // buses keep to their line wherever you are
    else if(!(c.taxi&&c.taxi.job)&&Math.hypot(q.x-F.x,q.z-F.z)>R*CH+30){c.taxi=null;c.busLo=null;dmgRepair(c);spawnTraffic(c,F,false);}  // (not a taxi on a job)
  }
  for(let i=freeCars.length-1;i>=0;i--){const c=freeCars[i];if(Math.hypot(c.obj.position.x-F.x,c.obj.position.z-F.z)>460){disposeCar(c);freeCars.splice(i,1);}}
}
export {traffic,freeCars,GLASS,BUMP,HEAD,TAIL,CHROME,TRIM,carLights,carBody,carShell,v3,facet,carBar,bodySec,bodyW,
  carGlass,carLamps,carBumper,carDetails,CAR_TYPES,CAR_MIX,pickCarType,carGloss,paintGloss,CAR_GEO,carGeo,bakeCar,sceneryCarType,
  makeCar,WHEEL_R,WMAX,WHEEL_NEAR,CAR_NEAR,CAR_IN,wheels,wheelsLo,wheelBatches,_wm,_wq,_we,_wp,_ws,_ms,_up,MARKS,tyreMarks,markNext,
  layTyreMarks,updateWheels,carLod,placeCar,disposeCar,detach,tPose,_tp,legLen,turnGeom,chooseNext,tStartTurn,roadPt,
  bzPt,pathAhead,spawnTraffic,spawnOnHighway,oncomingClear,_hlc,hwLaneClear,_near,_ppl,_cross,_pa,youAreQueued,
  firstHit,updateTraffic,TOWN_MIX,TOWN_COLS,townCarType,townCar,townAt,townFits,trafficCar};

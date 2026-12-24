/* ---------- car parts ---------- */
import {rearLamp} from './bodywork.js';
import {buildMirrors} from './mirrorparts.js';
import {cabinRoof,trimFinish} from './cabintrim.js';
import {frontBelts,frontSeat} from './cabinseats.js';
import {cabinArt,dashboard,doorPanel,seatInserts} from './cabindetail.js';
import {detailed} from './visuals.js';
import * as THREE from 'three';
import {HAIRS,R0,SKINS,clamp,shade} from './util.js';
import {scene,TRAFFIC_LAYER} from './renderer.js';
import {carLightMat,carMat} from './textures.js';
import {GB} from './geometry.js';
import {groundY} from './world.js';
import {CAR_NEAR,CHROME,HEAD,PP,RIDER_TOPS,TAIL,TRIM,carBar,carDoorParts,facet,indTick,legLen,player,ppArm,ppHair,
  ppHead,ppTorso,riderAt,riderPose,setPose,standPose,v3} from './index.js';  // (files loaded later: index.js runs every module in order)
// The detail on a car's body, like the parts of a GTA-style car: wheel arches (a dark well round each wheel and a
// flared lip), the shut lines of the doors, bonnet, boot and tailgate, door handles, a fuel cap, a crease along the
// side, side indicator repeaters, number plates, an exhaust and an aerial. Everything lies on the body's own surface:
// carBody keeps each loft's sections in B._lofts, so a point (z, y) on a side (carSideAt) or (x, z) on top (carTopAt)
// comes from the same shape the loft drew. Built once per type and colour into the shared model (carGeo), so it costs
// triangles but no draw calls; the low-detail scenery model (B.lo) leaves it all out.

/* the car atlas: one small picture for every car (number plates, grilles), read by carMat for faces made with GB.tquad.
   The first 256 x 128 pixels hold plates and grilles. Detailed cabins use the rest of a 512 x 512 sheet. */
const interior=detailed('vehicles')||detailed('player')||detailed('npc');
const CAR_ATLAS=(()=>{const W=interior?512:256,H=interior?512:128,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
  const plates=[['#f4f4ee','PC 21 KX'],['#f2c94a','PC 21 KX'],['#f4f4ee','AM 7 RLN'],['#f2c94a','AM 7 RLN']];
  plates.forEach(([bg,t],i)=>{const y=i*32;g.fillStyle='#202226';g.fillRect(0,y,128,32);g.fillStyle=bg;g.fillRect(2,y+2,124,28);
    g.fillStyle='#3060b8';g.fillRect(2,y+2,12,28);g.fillStyle='#16181c';g.font='bold 21px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(t,70,y+17);});
  // slats: a dark frame, horizontal bars catching the light on top
  g.fillStyle='#0c0d10';g.fillRect(128,0,128,64);
  for(let y=6;y<60;y+=9){g.fillStyle='#4a4e56';g.fillRect(132,y,120,4);g.fillStyle='#7c828c';g.fillRect(132,y,120,1);}
  g.strokeStyle='#8a9099';g.lineWidth=3;g.strokeRect(129.5,1.5,125,61);
  // honeycomb: rows of dark holes in a grey mesh
  g.fillStyle='#3a3d44';g.fillRect(128,64,128,64);g.fillStyle='#08090b';
  for(let r=0;r<9;r++)for(let c=0;c<15;c++){const x=132+c*8.4+(r%2)*4.2,y=68+r*6.6;g.beginPath();g.ellipse(x+3,y+2.5,3,2.4,0,0,Math.PI*2);g.fill();}
  if(interior)cabinArt(g);
  const t=new THREE.CanvasTexture(cv);t.anisotropy=4;return t;})();
// an area of the atlas in pixels -> the [u, v] of its corners, in the order tquad takes them (bottom left, bottom right,
// top right, top left), shrunk by a pixel so the neighbours don't bleed in
const atlasUv=(x0,y0,x1,y1)=>{const {width,height}=CAR_ATLAS.image;
  const u0=(x0+1)/width,u1=(x1-1)/width,v0=1-(y1-1)/height,v1=1-(y0+1)/height;return [[u0,v0],[u1,v0],[u1,v1],[u0,v1]];};

// the roles of the lamps on a car's light mesh, in its uv.y (set with L.uvy while drawing; js/geometry.js): plain (head
// lamps, the tail lamps' glow), brake (the tail lamps, brighter when braking), reverse, left and right indicators
const LR={plain:0.48,brake:1.5,rev:2.5,indL:3.5,indR:4.5},AMBER=0xffa21c,REVW=0xf4f6ff;
const lampRole=(L,role,f)=>{const o=L.uvy;L.uvy=role;f();L.uvy=o;};

/* the body's surface. A loft (B._lofts: {secs, nT, nB, t, xo}) is a rounded box along z (a pair, xo either side of the
   middle, if xo is set: a wing over a wheel); its half width at height y (rawW), and how far out from the car's middle
   it reaches (loftW): */
const loftW=(Lf,z,y)=>{const w=rawW(Lf,z,y);return w?w+(Lf.xo||0):0;};
function rawW(Lf,z,y){const S=Lf.secs;if(z<S[0][0]||z>S[S.length-1][0])return 0;
  let k=0;while(k<S.length-2&&z>S[k+1][0])k++;const A=S[k],C=S[k+1],f0=(z-A[0])/((C[0]-A[0])||1);
  const y0=A[1]+(C[1]-A[1])*f0,y1=A[2]+(C[2]-A[2])*f0,w=A[3]+(C[3]-A[3])*f0,yc=(y0+y1)/2,h=(y1-y0)/2,f=(y-yc)/h;
  if(f>=1||f<=-1)return 0;
  if(f>=0){const s=Math.pow(f,Lf.nT/2),c=Math.sqrt(Math.max(0,1-s*s));return w*Math.pow(c,2/Lf.nT)*(1-(1-Lf.t)*s);}
  const s=Math.pow(-f,Lf.nB/2);return w*Math.pow(Math.max(0,1-s*s),1/Lf.nB);}
// the car's half width at (z, y): the widest loft there, or a flat box side (B._flat: [z0, z1, x, y0, y1], e.g. a
// pickup's load bed)
function carW(B,z,y){let w=0;for(const Lf of B._lofts||[])w=Math.max(w,loftW(Lf,z,y));
  for(const [z0,z1,x,y0,y1] of B._flat||[])if(z>=z0&&z<=z1&&y>=y0&&y<=y1)w=Math.max(w,x);return w;}
// a loft's section top and bottom at z (the main body's: B._lofts[0])
function secAt(B,z){const S=B._lofts[0].secs;let k=0;while(k<S.length-2&&z>S[k+1][0])k++;const A=S[k],C=S[k+1],f=clamp((z-A[0])/((C[0]-A[0])||1),0,1);
  return [A[1]+(C[1]-A[1])*f,A[2]+(C[2]-A[2])*f,A[3]+(C[3]-A[3])*f];}
// a point on the side sx at (z, y), off metres out from the surface, and the surface's normal there; null off the body
function carSideAt(B,sx,z,y,off=0){const w=carW(B,z,y);if(!w)return null;const e=0.01;
  const wy=(carW(B,z,y+e)-carW(B,z,y-e))/(2*e),wz=(carW(B,z+e,y)-carW(B,z-e,y))/(2*e),n=v3.norm([sx,-clamp(wy,-6,6),-clamp(wz,-6,6)]);
  return {p:v3.add([sx*w,y,z],n,off),n};}
// the top of the body at (x, z): the highest y where the body is at least |x| wide
function carTopY(B,z,x){x=Math.abs(x);let best=null;
  for(const Lf of B._lofts||[]){const S=Lf.secs;if(z<S[0][0]||z>S[S.length-1][0])continue;
    let k=0;while(k<S.length-2&&z>S[k+1][0])k++;const A=S[k],C=S[k+1],f=(z-A[0])/((C[0]-A[0])||1),y0=A[1]+(C[1]-A[1])*f,y1=A[2]+(C[2]-A[2])*f;
    const xo=Lf.xo||0,ok=y=>{const w=rawW(Lf,z,y);return w>0&&Math.abs(x-xo)<=w;};
    let lo=(y0+y1)/2,hi=y1;if(!ok(lo))continue;for(let i=0;i<22;i++){const m=(lo+hi)/2;if(ok(m))lo=m;else hi=m;}
    if(best===null||lo>best)best=lo;}
  return best;}
function carTopAt(B,x,z,off=0){const y=carTopY(B,z,x);if(y===null)return null;const e=0.01,g=(a,b)=>{const v=carTopY(B,b,a);return v===null?y:v;};
  const n=v3.norm([-(g(x+e,z)-g(x-e,z))/(2*e),1,-(g(x,z+e)-g(x,z-e))/(2*e)]);return {p:v3.add([x,y,z],n,off),n};}
// a line through 2D points [a, b] resampled every `step` metres
function resample(pts,step=0.06){const out=[pts[0]];for(let i=1;i<pts.length;i++){const [a0,b0]=pts[i-1],[a1,b1]=pts[i],n=Math.max(1,Math.ceil(Math.hypot(a1-a0,b1-b0)/step));
  for(let j=1;j<=n;j++)out.push([a0+(a1-a0)*j/n,b0+(b1-b0)*j/n]);}return out;}

/* a strip w wide along surface points [{p, n}] (a shut line, a trim), each piece a flat face toward the surface */
function surfStrip(B,S,w,col){S=S.filter(Boolean);if(S.length<2)return;
  const side=S.map((q,i)=>{const a=S[Math.max(0,i-1)].p,b=S[Math.min(S.length-1,i+1)].p;return v3.norm(v3.cross(v3.sub(b,a),q.n));});
  for(let i=0;i<S.length-1;i++){const a=S[i],b=S[i+1],h=w/2;
    facet(B,[v3.add(a.p,side[i],-h),v3.add(b.p,side[i+1],-h),v3.add(b.p,side[i+1],h),v3.add(a.p,side[i],h)],col,v3.norm(v3.add(a.n,b.n)));}}
// a ridge: two strips meeting at a crest `h` out from the surface (an arch lip, a crease). in/out: offsets of its
// two edges as surface points, crest: the middle line's
function ridge(B,inner,crest,outer,col){const n=Math.min(inner.length,crest.length,outer.length);
  for(let i=0;i<n-1;i++){for(const [P,Q] of [[inner,crest],[crest,outer]]){const a=P[i],b=P[i+1],c=Q[i+1],d=Q[i];if(!a||!b||!c||!d)continue;
    facet(B,[a.p,b.p,c.p,d.p],col,v3.norm(v3.add(a.n,c.n)));}}}
// a shut line on a side, through (z, y) points
const sideSeam=(B,sx,zy,col,w=0.017)=>surfStrip(B,resample(zy).map(([z,y])=>carSideAt(B,sx,z,y,0.004)),w,col);
const topSeam=(B,xz,col,w=0.017)=>surfStrip(B,resample(xz).map(([x,z])=>carTopAt(B,x,z,0.004)),w,col);
// a shut line on a flat end of the car (the tail at z, facing f: 1 back, -1 front), through (x, y) points
function endSeam(B,z,f,xy,col,w=0.014){const n=[0,0,f];surfStrip(B,resample(xy).map(([x,y])=>({p:[x,y,z+f*0.004],n})),w,col);}

/* a number plate (the atlas's row: front white, rear yellow) on a flat face at z facing f, its middle at height y */
function carPlate(B,z,y,f,row){const w=0.25,h=0.058,zz=z+f*0.006,P=[[-w*f,y-h,zz],[w*f,y-h,zz],[w*f,y+h,zz],[-w*f,y+h,zz]];
  B.tquad(P,[0,0,f],0xffffff,atlasUv(0,row*32,128,row*32+32));
  const zh=z+f*0.003;facet(B,[[-w-0.02,y-h-0.02,zh],[w+0.02,y-h-0.02,zh],[w+0.02,y+h+0.02,zh],[-w-0.02,y+h+0.02,zh]],TRIM,[0,0,f]);}
// a grille picture (kind 0 slats, 1 honeycomb) on the face of a box at z facing the front, w x h, bottom at y
function carGrille(B,z,y,w,h,kind=0){const zz=z-0.004,P=[[w/2,y,zz],[-w/2,y,zz],[-w/2,y+h,zz],[w/2,y+h,zz]];
  B.tquad(P,[0,0,-1],0xffffff,atlasUv(128,kind*64,256,kind*64+64));}

/* the parts. p: {doors: shut lines' z along the side (front edge, [B pillar], back edge), bonnet: [z0, z1] (nose,
   cowl) or false, boot: [z0, z1] across the top (a saloon's boot lid), gate: true for a tailgate's lines on the back,
   pf/pr: the front and rear plates' [z, y], ex: false for no exhaust (else [x, y]), aerial, fuel: false, lip: the arch
   lips' colour (false: none), hc: door handles' colour, crease: false for none; for odd shapes (a van): lines (side
   shut lines as [z, y] points), handles ([z, y]), endLines (lines on the back as [x, y]); tail: where the back is, if
   not the main body's end} */
function carParts(B,L,col,T,p){if(B.lo)return;if(B.open)carCabin(B,col,T);
  if(B.mirrors&&!B.wantDoors)buildMirrors(B);
  const seam=shade(col,0.28),G=B._glass,yb=G?G.yb:secAt(B,0)[1]-0.02,S=B._lofts[0].secs,nose=S[0][0],tail=p.tail??S[S.length-1][0];
  const ra=T.wr+0.075,ybot=z=>secAt(B,z)[0]+0.03,ytop=z=>{let t=secAt(B,z)[1];for(const Lf of B._lofts)if(Lf.xo){const S=Lf.secs;if(z>S[0][0]&&z<S[S.length-1][0])t=Math.max(t,carTopY(B,z,Lf.xo+0.12)??t);}return t-0.07;},seamCol=p.seam??seam;
  // wheel arches: a dark well round each wheel, and a lip flaring out round its edge (squashed under a low bonnet)
  for(const zc of [-T.wz,T.wz])for(const sx of [-1,1]){
    const path=(r,n=14)=>{const pts=[[zc+r,ybot(zc+r)]];for(let i=0;i<=n;i++){const a=i/n*Math.PI,z=zc+r*Math.cos(a);pts.push([z,Math.min(T.wr+r*Math.sin(a),ytop(z))]);}pts.push([zc-r,ybot(zc-r)]);return pts;};
    const follow=detailed('vehicles');
    const lip=path(ra),hubY=(T.wr+ybot(zc))/2;
    const mid=carSideAt(B,sx,zc,hubY,.003);
    let well=lip.map(([z,y])=>carSideAt(B,sx,z,y,follow ? .008 : .003));
    // A single triangle fan sinks into a curved wing above the tyre.
    // Follow the shell across the exposed outer band of the wheel well.
    if(follow){
      const band=t=>lip.map(([z,y])=>carSideAt(B,sx,zc+(z-zc)*t,hubY+(y-hubY)*t,.009));
      const inner=band(.66);
      ridge(B,inner,band(.87),well,0x0b0b0d);
      well=inner;
    }
    if(mid)for(let i=0;i<well.length;i++){const a=well[i],b=well[(i+1)%well.length];if(a&&b)facet(B,[mid.p,a.p,b.p],0x0b0b0d,mid.n);}
    if(p.lip!==false){const lc=p.lip||col,on=(r,off)=>path(r).map(([z,y])=>carSideAt(B,sx,z,y,off));
      ridge(B,on(ra-0.005,0.004),on(ra+0.03,p.lipH||0.026),on(ra+0.075,0.003),lc);}}
  // the doors: shut lines down from the belt to the sill and along the bottom, a handle near each door's back edge
  const D=p.doors||[],ys=z=>Math.max(ybot(z)+0.08,p.sill||0);
  if(B.wantDoors){B._doors=carDoorParts(B,col,D,ys,yb);return;}  // (only the doors, as parts that open: js/cardoors.js)
  for(const sx of [-1,1]){
    for(const z of D)sideSeam(B,sx,[[z,yb-0.02],[z,ys(z)]],seamCol);
    if(D.length>1)sideSeam(B,sx,[[D[0],ys(D[0])],[D[D.length-1],ys(D[D.length-1])]],seamCol);
    for(const L of p.lines||[])sideSeam(B,sx,L,seamCol);
    const hs=(p.handles||[]).slice();for(let i=0;i<D.length-1;i++)hs.push([D[i+1]-0.2,yb-0.1]);
    for(const [z,y] of hs){const a=carSideAt(B,sx,z-0.09,y,0),b=carSideAt(B,sx,z+0.09,y,0);if(a&&b)carBar(B,a.p,b.p,a.n,0.038,0.04,p.hc??TRIM);}
    // a crease along the side between the arches: a soft ridge catching the light
    if(p.crease!==false){const yc=p.creaseY??(yb-0.16),z0=-T.wz+ra+0.1,z1=T.wz-ra-0.1,on=(dy,off)=>resample([[z0,yc+dy],[z1,yc+dy]],0.25).map(([z,y])=>carSideAt(B,sx,z,y,off));
      ridge(B,on(-0.035,0.002),on(0,0.012),on(0.03,0.002),col);}
    // a side indicator repeater on the front wing, behind the arch (on the light mesh)
    const ri=carSideAt(B,sx,-T.wz+ra+0.12,Math.min(T.wr+ra-0.02,ytop(-T.wz+ra+0.12)),0.004);
    if(ri)lampRole(L,sx<0?LR.indL:LR.indR,()=>L.blob(ri.p[0],ri.p[1]-0.02,ri.p[2],0.03,0.04,0.1,AMBER,{seg:6,rings:3,dark:1}));}
  // the fuel cap on the right, over the back wheel
  if(p.fuel!==false){const zc=p.fuelZ??(T.wz+0.04),yc=yb-0.13,R=0.06,ring=[];for(let i=0;i<=12;i++){const a=i/12*Math.PI*2;ring.push([zc+R*Math.cos(a),yc+R*Math.sin(a)]);}
    sideSeam(B,1,ring,seamCol,0.012);}
  // the bonnet: a line across at the cowl and the nose, joined along the shoulders
  if(p.bonnet){const [z0,z1]=p.bonnet,xe=z=>secAt(B,z)[2]*0.74;
    topSeam(B,[[-xe(z1),z1],[xe(z1),z1]],seamCol);topSeam(B,[[-xe(z0),z0],[xe(z0),z0]],seamCol);
    for(const sx of [-1,1]){const pts=[];for(let i=0;i<=8;i++){const z=z0+(z1-z0)*i/8;pts.push([sx*xe(z),z]);}topSeam(B,pts,seamCol);}}
  // a boot lid the same way
  if(p.boot){const [z0,z1]=p.boot,xe=z=>secAt(B,z)[2]*0.74;topSeam(B,[[-xe(z0),z0],[xe(z0),z0]],seamCol);topSeam(B,[[-xe(z1),z1],[xe(z1),z1]],seamCol);
    for(const sx of [-1,1]){const pts=[];for(let i=0;i<=6;i++){const z=z0+(z1-z0)*i/6;pts.push([sx*xe(z),z]);}topSeam(B,pts,seamCol);}}
  // a tailgate's outline on the back (p.gate: [half width, bottom y, top y]; true: from the last section)
  if(p.gate){const [y0,y1,w]=secAt(B,tail),g=p.gate===true?[w*0.8,(p.pr?p.pr[1]+0.1:y0+0.15),y1-0.04]:p.gate;
    endSeam(B,tail,1,[[-g[0],g[2]],[-g[0],g[1]],[g[0],g[1]],[g[0],g[2]]],seamCol);}
  for(const L of p.endLines||[])endSeam(B,tail,1,L,seamCol);
  // number plates (white at the front, yellow at the back; one of two numbers by the colour)
  const row=(col>>3&1)*2;if(p.pf)carPlate(B,p.pf[0],p.pf[1],-1,row);if(p.pr)carPlate(B,p.pr[0],p.pr[1],1,row+1);
  // an exhaust pipe under the back, on the right
  if(p.ex!==false){const [x,y]=p.ex||[0.5,0.24];B.tube(x,y,tail-0.35,x,y,tail+0.03,0.038,0.038,CHROME,8,{});B.tube(x,y,tail+0.03,x,y,tail+0.02,0.026,0.026,0x101012,8);}
  // an aerial on the front left wing
  if(p.aerial){const z=G?G.g.zf-0.2:nose+0.5,x=-secAt(B,z)[2]*0.72,y=carTopY(B,z,x);if(y!==null)B.tube(x,y-0.01,z,x+0.02,y+0.62,z+0.12,0.009,0.004,TRIM,4);}}

/* lamps: a lamp split into its parts, each a flattened blob (or a box) on the light mesh with its role. A head lamp:
   the lamp and an amber indicator on its outer end. A tail lamp: wide ones a reversing light on the inner end, the
   red lamp, an amber indicator on the outer end; tall ones (taller than wide) red on top, amber, then white. x: the
   lamp's middle (the right one; mirrored), w/h its size, z its front and d its depth. */
function lampUnit(L,head,x,y,z,w,h,d,box){
  const put=(sx,cx,cy,cw,ch,c,role)=>lampRole(L,role,()=>box?L.box(sx*cx,cy,z,cw,ch,d,c):L.blob(sx*cx,cy,z,cw,ch,d,c,{seg:6,rings:3,dark:1}));
  for(const sx of [-1,1]){const ind=sx<0?LR.indL:LR.indR;
    if(!head&&!L.lo&&detailed('vehicles')){
      rearLamp(L,x,y,z,w,h,d,ind,sx);
    }else if(head&&box&&!L.lo&&detailed('vehicles')){
      const zz=z-d*.5,cy=y+h*.51;
      L.box(sx*x,y,z,w,h,d,0x20272c);
      L.box(sx*x,y+h*.89,zz,w,.014,.016,0xc8d8e3);
      for(const off of [-.30,.035]){
        const a=sx*(x+off*w),r=Math.min(w*.151,h*.39);
        L.tube(a,cy,zz,a,cy,zz-.008,r,r*.97,0xb4c2ce,12);
        L.tube(a,cy,zz-.008,a,cy,zz-.015,r*.79,r*.7,0x53606c,12);
        L.blob(a,cy-r*.57,zz-.016,r*1.24,r*1.14,.048,HEAD,{seg:10,rings:4,dark:.72});
      }
      lampRole(L,ind,()=>{for(let i=0;i<3;i++)L.box(sx*(x+w*.36),y+h*(.11+i*.25),zz-.005,w*.22,h*.18,.012,AMBER);});
    }else if(head){put(sx,x-w*0.13,y,w*0.74,h,HEAD,LR.plain);put(sx,x+w*0.37,y+h*0.1,w*0.25,h*0.8,AMBER,ind);}
    else if(h>w*0.9){put(sx,x,y+h*0.48,w,h*0.52,TAIL,LR.brake);put(sx,x,y+h*0.24,w,h*0.23,AMBER,ind);put(sx,x,y,w,h*0.23,REVW,LR.rev);}
    else{put(sx,x-w*0.39,y+h*0.1,w*0.2,h*0.8,REVW,LR.rev);put(sx,x+0.02,y,w*0.56,h,TAIL,LR.brake);put(sx,x+w*0.39,y+h*0.05,w*0.2,h*0.9,AMBER,ind);}}}

/* wheels: one model for every car's wheels (the instanced `wheels` in js/cars.js), axle along x, both faces alike so
   it's right either side: a tyre with rounded shoulders and sidewalls, a rim lip, a dark dish and barrel inside, five
   spokes and a hub. R: its radius (each car scales it to its own) */
function wheelModel(R){const B=new GB(),TY=0x1a1a1d,SW=0x26272b,RIM=0xc4c8ce,DK=0x2c2e33,hi=detailed('vehicles'),n=hi?28:14;
  B.tube(-0.13,0,0,0.13,0,0,R,R,TY,n,{top:false});
  for(const s of [-1,1]){const x=a=>s*a;
    B.tube(x(0.13),0,0,x(0.15),0,0,R,R*0.92,TY,n,{top:false});
    B.tube(x(0.15),0,0,x(0.152),0,0,R*0.92,R*0.7,SW,n,{top:false});  // the sidewall
    B.tube(x(0.152),0,0,x(0.148),0,0,R*0.7,R*0.64,RIM,n,{top:false});  // the rim's lip
    B.tube(x(0.148),0,0,x(0.1),0,0,R*0.64,R*0.62,DK,n,{top:false,twoSided:true});  // the barrel
    B.tube(x(0.09),0,0,x(0.1),0,0,R*0.62,R*0.62,DK,n);  // the dish
    B.tube(x(0.1),0,0,x(0.155),0,0,R*0.2,R*0.16,RIM,8);  // the hub
    if(hi){
      for(const off of [.035,.088])B.tube(x(off-.007),0,0,x(off+.007),0,0,R+.001,R+.001,0x0e1013,n,{top:false});
      B.tube(x(.1),0,0,x(.107),0,0,R*.49,R*.49,0x7a7772,20);
      B.tube(x(.154),0,0,x(.16),0,0,R*.108,R*.108,0x454951,12);
      for(let i=0;i<5;i++){
        const a=i*1.256637;
        const at=(d,r,q)=>[x(d),R*r*Math.cos(q),R*r*Math.sin(q)];
        B.tube(...at(.15,.144,a),...at(.162,.144,a),.009,.009,DK,6);
        for(const dir of [-1,1])B.tube(...at(.146,.17,a),...at(.135,.657,a+dir*.23),.025,.015,RIM,5,{top:false});
      }
    }else for(let i=0;i<5;i++){const a=i/5*Math.PI*2,c=Math.cos(a),si=Math.sin(a);B.tube(x(0.145),c*R*0.17,si*R*0.17,x(0.125),c*R*0.62,si*R*0.62,R*0.07,R*0.06,RIM,4,{top:false});}}
  const g=B.build();g.deleteAttribute('uv');return g;}
// the plain wheel for cars further off: a 10-sided tyre and a 5-sided hubcap each side (so you can see it turn)
function wheelModelLo(R){const B=new GB();B.tube(-0.15,0,0,0.15,0,0,R,R,0x1c1c20,10,{bot:true});
  for(const s of [-1,1])B.tube(s*0.14,0,0,s*0.17,0,0,R*0.57,R*0.57,0xb8bdc4,5);const g=B.build();g.deleteAttribute('uv');return g;}

/* working lamps: brake lights, reversing lights and indicators. The light mesh's material (carLightMat, js/textures.js)
   reads each part's role from its uv.y and the car's state from uniforms (lu: brake, reverse, left, right, 0..1); a car
   gets its own copy of the material the first time one of them comes on (parked cars never need one), sharing the
   shader. updateCarLamps (from updateWheels) works out the state each frame: your car's from the pedals (c.brk, c.rev:
   drive() in js/player.js), traffic's from slowing down or standing, and indicators before a turn (blinking). */
function lampPatch(m){m.userData.lu={lB:{value:0},lR:{value:0},lL:{value:0},lRt:{value:0}};m.customProgramCacheKey=()=>'carLamps';
  m.onBeforeCompile=function(sh){Object.assign(sh.uniforms,this.userData.lu);
    sh.vertexShader='varying float vRole;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRole=uv.y;');
    sh.fragmentShader='varying float vRole;uniform float lB,lR,lL,lRt;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float lk=1.0;if(vRole>1.0&&vRole<2.0)lk=1.0+1.7*lB;else if(vRole>2.0&&vRole<3.0)lk=mix(0.42,1.8,lR);
  else if(vRole>3.0&&vRole<4.0)lk=mix(0.5,1.9,lL);else if(vRole>4.0)lk=mix(0.5,1.9,lRt);diffuseColor.rgb*=lk;`);};}
lampPatch(carLightMat);
function updateCarLamps(c,dt){if(c.T.bike)return;
  const a=(c.v-(c.pv??c.v))/Math.max(dt,1e-3);c.pv=c.v;c.acc=(c.acc||0)+(a-(c.acc||0))*(1-Math.exp(-dt*5));
  let b=0,r=0,il=0,ir=0;
  if(c===player.car){b=c.brk?1:0;r=c.rev?1:0;
    if(c.ind){const on=(performance.now()/1000-c.indT)%0.76<0.4;if(on!==!!c.indOn){c.indOn=on;indTick(on);}
      if(on){if(c.ind!==1)il=1;if(c.ind!==-1)ir=1;}
      // a turn signal cancels itself like a real one: once the car has turned that way and the wheel comes back straight
      if(c.ind!==2){c.indA+=Math.atan2(Math.sin(c.h-c.indH),Math.cos(c.h-c.indH));c.indH=c.h;
        if(-c.ind*c.indA>0.8)c.indDone=true;if(c.indDone&&Math.abs(c.wsteer)<0.06)setIndicator(c,0);}}}
  else if(c.src==='traffic'&&!c.sched){b=c.v<0.4||c.acc<-1.3?1:0;
    // indicators: the last 35 m before a junction where it turns, and through the turn; on a highway before an exit
    let turn=0;const d=c.d,nd=c.nd;
    if(c.link){if(c.nextLink&&c.link.next&&c.link.next.length>1&&c.nextLink===c.link.next[1]&&c.link.L-c.s<130)turn=1;}
    else if(d&&nd&&(c.mode==='turn'?c.t<0.8:legLen(c)-c.s<35)){if(nd[0]===-d[1]&&nd[1]===d[0])turn=1;else if(nd[0]===d[1]&&nd[1]===-d[0])turn=-1;}
    if(turn&&(performance.now()/1000+(c.blink||(c.blink=R0())))%0.76<0.4){if(turn>0)ir=1;else il=1;}}
  const m=c.rig.children[1];if(!m)return;
  if(m.material===carLightMat){if(!(b||r||il||ir))return;m.material=carLightMat.clone();lampPatch(m.material);}
  const u=m.material.userData.lu;m.material.color.copy(carLightMat.color);u.lB.value=b;u.lR.value=r;u.lL.value=il;u.lRt.value=ir;}

// your car's indicators (Z left, X right, B hazard lights: js/input.js): ind -1 left, 1 right, 2 both, 0 off; the
// same key again turns them off
function setIndicator(c,k){if(!c||c.T.bike)return;c.ind=c.ind===k?0:k;c.indT=performance.now()/1000;c.indOn=false;c.indA=0;c.indH=c.h;c.indDone=false;}

/* the cabin, seen through the glass of a car near you (carGeo's open model; carLod picks it within CAR_IN): a dark
   tray along the top of the body, the front seats, a rear bench on cars with rear doors (a B pillar), the dashboard,
   the steering wheel on the left (traffic drives on the right) and, in traffic, a driver baked in (B.driver). Where
   the driver sits goes on the type (T._drv), so your own model can sit there too (carDriveOn). */
const CABIN_DARK=[0x26272c,0x1c1d21],CABIN_TAN=[0x8c7c68,0x5e5346];
/* light and shade in the cabin. Every part of it (the driver too) carries CABIN_U as its gloss and its car type's
   number in CAB (uv.y), and carMat lights it as under the roof: no sheen, CABIN_AMB of the sky's light, and the sun
   only where it gets in. Where that is is worked out exactly from the type's glasshouse (CAB.u: cabA = belt height,
   half width there, windscreen and rear window bottoms (z); cabB = roof front and back, height, half width; cabC = B
   and D pillars): a point is in the sun if the line to the sun leaves through glass, not the roof, a pillar, a door
   (below the belt), the bonnet or the boot. So sunbeams fall through the windows with crisp edges and move as the
   car turns, whatever the Shadows setting. With shadows on, the shadow map is read where that line leaves the car
   (the vertex shader moves the point there), so a building shading the car shades the cabin too, without the car's
   own roof's coarse, jagged shadow. */
const CABIN_U=0.03,CABIN_AMB=0.45,CAB_MAX=24;
const CAB={n:0,u:{cabNight:{value:0},selector:{value:0},cabA:{value:[]},cabB:{value:[]},cabC:{value:[]}}};
for(let i=0;i<CAB_MAX;i++)for(const k of ['cabA','cabB','cabC'])CAB.u[k].value.push(new THREE.Vector4(0,-9,0,0));
function cabId(B,T){if(T._cab!=null)return T._cab;if(CAB.n>=CAB_MAX)return 0;const {g,yb,wb}=B._glass,i=CAB.n++;
  CAB.u.cabA.value[i].set(yb,wb,g.zf,g.zr);CAB.u.cabB.value[i].set(g.rf,g.rr,g.yr,g.wr);CAB.u.cabC.value[i].set(g.bz??-99,g.dz??-99,0,0);return T._cab=i;}
function carCabin(B,col,T){if(B.lo)return;if(!B._glass){if(T.cockpit)carCockpit(B,col,T);return;}const og=B.glossOf,ov=B.uvy;B.glossOf=()=>CABIN_U;B.geoU=CABIN_U;B.uvy=cabId(B,T);
  try{carCabin0(B,col,T);}finally{B.glossOf=og;B.geoU=undefined;B.uvy=ov;}}
// Use the same heel locations and slopes for the visible footrest and
// accelerator as for the soles. Leave the boarding anchors on ride alone.
function driverSeat(B,T,ride,top,floor,hz=ride.hz){
  const wheelY=T.bucket?.wheelY??top+.53;
  const wheelZ=clamp(ride.bar[1],hz-.395,hz-.38);
  const pads=[{s:-1,angle:.61,z:hz-.46},{s:1,angle:.77,z:hz-.495}];
  if(B.pilot){
    // Mount the column inside the dash, even in the van's short nose.
    const base=T.cockpit?-.385:wheelZ-.253;
    B.tube(-.37,wheelY-.19,base,-.37,wheelY-.043,wheelZ-.096,.067,.047,TRIM,8);
    if(!B.driver&&!B.empty)for(const {s,angle,z} of pads){
      const x=-.37+s*.13*DRV_S,c=Math.cos(angle),t=Math.sin(angle);
      const at=(u,v,d)=>[x+u,floor+t*v+c*d,z-c*v+t*d];
      const normal=[0,c,t],width=s<0 ? .105 : .076;
      carBar(B,at(0,.072,-.015),at(0,.222,-.015),normal,width,.026,0x26282d);
      for(let i=0;i<6;i++){
        const v=.087+i*.023;
        carBar(B,at(-width*.42,v,0),at(width*.42,v,0),normal,.008,.005,0x747477);
      }
      B.tube(...at(0,.17,-.025),x,floor,z-.2,.017,.017,0x303236,6);
    }
  }
  return {top,floor,pads,hz,wheelY,wheelZ};
}
function carCabin0(B,col,T){const G=B._glass;if(!G||B.lo)return;const {g,yb,wb}=G,{zf,rf,rr,yr}=g,[sc,tc]=B.cabinType==='sports'?CABIN_DARK:(col>>2&1)?CABIN_TAN:CABIN_DARK;
  const top=z=>secAt(B,z)[1]+0.006,N=8;
  const anchor=g.anchor??g,zs=anchor.rf+(anchor.rr-anchor.rf)*.42,z=(zf+g.zr)/2;
  // Long roofs extend over the cargo area. Keep the front seats ahead of
  // the door post without moving the actor or changing the boarding path.
  const front=T.seatZ!=null ? T.seatZ+.16 : Math.min(zs,(g.bz??Infinity)-.10);
  const cushion=T.cushion??T.bucket?.cushion??Math.min(top(front)-.37,yr-.99);
  const floor=T.bucket?.floor??Math.max(secAt(B,z)[0]+.045,cushion-.315);
  // Leave room for the driver's lap and elbows below the window line.
  if(B.pilot){
    const d=g.zr-zf,h=yb-floor;
    if(B.liveScreen)cabinRoof(B,!!T.bucket,sc===CABIN_TAN[0]);
    B.box(0,floor-.04,z,2*wb,.04,d,tc);
    B.box(0,floor,z,.19,h*.44,d,0x25262b);
    if(g.anchor){
      // A lined partition separates the cab from the cargo box.
      for(const s of [-1,1])B.box(s*.817,floor,-1.75,.14,.22,.742,TRIM);
      const rear=g.zr-.066;
      B.box(0,floor,rear,1.86,yr-floor,.065,0x44494d);
      for(const x of [-.79,-.61,-.15,.15,.61,.79])B.box(x,1.13,rear-.041,.046,.94,.028,0x62676b);
      B.box(0,1.438,rear-.067,1.167,.544,.048,TRIM);
      B.box(0,1.468,rear-.094,1.098,.477,.019,0x303940);
      for(let i=-4;i<=4;i++)B.box(i*.115,1.462,rear-.11,.013,.49,.015,0x777c7f);
    }
    if(T.bucket){
      // Rear shelf and bulkhead keep the wheel wells out of the cabin.
      B.box(0,floor,(zs+g.zr)/2+.06,2*wb,.765-floor,g.zr-zs-.12,tc);
      B.box(0,.764,1.114,2*wb-.04,.043,.964,sc);
    }
    for(const s of [-1,1]){
      const depth=g.doorDepth??.1;
      B.box(s*(wb+.005-depth/2),floor,z,depth,h,d,tc);
      const len=Math.min(1.01,front-zf-.065);
      const inside=s*(wb-depth-.001);
      doorPanel(B,s,inside,floor+.04,front-len*.46,h-.045,len);
      if(!B.liveScreen)B.box(inside-s*.025,floor+h*.54,front-.293,.063,.048,.448,TRIM);
      B.box(0,floor,z+s*(d/2-.035),2*wb,h,.07,tc);
    }
  }else for(let i=0;i<N;i++){const z0=zf+(g.zr-zf)*i/N,z1=zf+(g.zr-zf)*(i+1)/N,w=wb-0.01;facet(B,[[-w,top(z0),z0],[w,top(z0),z0],[w,top(z1),z1],[-w,top(z1),z1]],tc,[0,1,0]);}
  // the seats: a rounded back and a headrest each, as tall as there's room for under the roof
  const seat=(x,z,w)=>{const y=top(z),hs=Math.min(0.6,yr-y-0.1);if(hs<0.15)return;
    const start=B.uv.length,upholster=B.liveScreen&&w<.5;
    if(B.pilot){
      B.blob(x,cushion-.12,z-.17,w,.12,.49,sc,{seg:10,rings:4,n:4});
      if(w<.5&&!B.liveScreen)seatInserts(B,x,z,cushion,w,sc,!!T.bucket);
      if(cushion>floor+.09)B.box(x,floor,z-.17,w*.82,cushion-floor-.08,.36,tc);
    }
    if(T.bucket&&B.pilot){
      B.blob(x,cushion-.04,z+.048,w,.645,.142,sc,{seg:12,rings:B.liveScreen?6:5,n:3});
      B.blob(x,.865,z+.06,.255,.178,.114,sc,{seg:10,rings:4,n:3});
    }else if(B.pilot){
      B.blob(x,cushion-.05,z+.043,w,.685,.155,sc,{seg:upholster?12:8,rings:upholster?6:4,n:3.4});
      for(const s of [-1,1])B.cyl(x+s*.073,cushion+.61,z+.055,.009,.082,0x77797c,5);
      B.blob(x,cushion+.665,z+.068,.266,.169,.135,sc,{seg:upholster?12:8,rings:upholster?6:4,n:3.4});
    }else{
      B.blob(x,y-0.3,z,w,hs*0.78+0.3,0.17,sc,{seg:8,rings:4,n:3});B.blob(x,y+hs*0.74,z+0.02,Math.min(0.26,w*0.6),hs*0.26,0.12,sc,{seg:8,rings:3,n:2.6});
    }
    if(upholster){
      trimFinish(B,start,8);
      frontSeat(B,x,z,cushion,w,sc,!!T.bucket);
    }};
  for(const sx of [-1,1])seat(sx*0.37,B.pilot?front:zs,0.46);
  if(g.bz!=null&&rr-rf>0.9){
    const zb=B.pilot&&g.dz!=null?g.dz-.13:rf+(rr-rf)*.92;
    for(const sx of [-1,1])seat(sx*0.36,zb,0.5);
  }
  // the dashboard under the windscreen (no higher than the glass just behind its bottom edge), the steering wheel
  const belt=g.anchor ? secAt(B,zf)[1]-.05 : yb;
  const zd=zf+0.3,yw=belt+(anchor.yr-belt)*0.14/Math.max(0.2,anchor.rf-zf),dt=Math.min(top(zf)+0.12,yw-0.02),y0=top(zd)-0.08;
  if(!B.pilot&&dt-y0>0.06){B.box(0,y0,zd,2*wb-0.12,dt-y0,0.36,tc);B.box(0,dt-0.02,zd+0.12,2*wb-0.2,0.02,0.1,0x111216);}
  const wz=zd+0.24,wy=Math.max(dt+0.04,top(wz)+0.05);if(!B.pilot)B.tube(-0.37,wy,wz,-0.37,wy+0.06,wz+0.04,0.16,0.16,0x141518,12,{bot:true});
  // the driver: hips on the seat, feet on the pedals, hands on the wheel, leaning back a little
  const lean=-0.28,hy=Math.min(top(zs)-0.42,anchor.yr-2.05*DRV_S*Math.cos(lean)+PP.hip[1]*DRV_S-0.06),hz=zs-0.16,ride={hy,hz,foot:[hy-0.3,hz-0.8],bar:[wy+0.08,wz+0.1],lean};
  B._drv={x:-.37,ride,seat:driverSeat(B,T,ride,cushion,floor,front-.16)};
  B._drv.seat.dashWidth=wb-.039;
  if(B.liveScreen)frontBelts(B,B._drv.seat,T.bucket?.fit??1);
  if(B.pilot)dashboard(B,B._drv.seat,zf+.106,sc);
  if(B.driver||B.pilot&&B.empty)carDriver(B,ride,col,T);}
// an open car (no glass: the roadster) builds its own seats and wheel; T.cockpit says where: seat [y, z] (the top of its
// cushion, the middle of it along the car), wheel [y, z] (the bottom of its rim). Only where the driver sits is worked
// out here (the same pose as under a roof: hands on the wheel, feet under the dashboard), so you and traffic drivers sit in it
function carCockpit(B,col,T){const [sy,sz]=T.cockpit.seat,[wy,wz]=T.cockpit.wheel,lean=-0.28,hy=sy-0.12,hz=sz+0.06;
  const ride={hy,hz,foot:[hy-0.3,hz-0.8],bar:[wy+0.08,wz+0.1],lean};
  B._drv={x:-.37,ride,seat:driverSeat(B,T,ride,T.bucket.cushion,T.bucket.floor)};
  B._drv.seat.dashWidth=.705;
  if(B.pilot){
    dashboard(B,B._drv.seat,-.523,0x82513a,true);
    if(B.liveScreen)frontBelts(B,B._drv.seat,T.bucket.fit);
    for(const s of [-1,1]){
      const insert=B.liveScreen?frontSeat:seatInserts;
      insert(B,s*.37,.626,T.bucket.cushion,.49,0x82513a,false);
      doorPanel(B,s,s*.661,.306,.054,.458,.916);
    }
  }
  if(B.driver||B.pilot&&B.empty)carDriver(B,ride,col,T);}
// (people are stylised, big heads and all, about 2 m tall: drivers sit at DRV_S of that, so they fit under the roof;
// drvPose works out the pose for the full-size body and where its feet go at that scale)
const DRV_S=0.84;
function drvPose(ride,s=DRV_S){const R={hy:ride.hy/s,hz:ride.hz/s,foot:ride.foot.map(v=>v/s),bar:ride.bar.map(v=>v/s),lean:ride.lean},P=riderPose({ride:R}),[y,z]=riderAt(R,P.lean);return {P,y:y*s,z:z*s};}
// Share the continuous rim between all parked and distant drivers.
let parkedRim;
function carDriver(B,ride,col,T){const {P,y,z}=drvPose(ride),G=new GB(),h=Math.imul(col+7,2654435761)>>>0;
  const top=RIDER_TOPS[h%RIDER_TOPS.length],skin=SKINS[(h>>>9)%SKINS.length],hair=HAIRS[(h>>>13)%HAIRS.length];
  if(B.pilot){
    // The distant driver uses the same cushion and rim as the live skeleton.
    const {seat}=B._drv,s=DRV_S*(T.bucket?.fit??1),hip=seat.top+.09*s,x=-.37;
    const {hz,wheelY:wy,wheelZ:wz}=seat;
    B.tube(x,wy-.05,wz-.11,x,wy,wz,.047,.048,TRIM,6);
    if(!parkedRim){
      parkedRim=new THREE.TorusGeometry(.166,.018,5,20).rotateX(-.42);
      const colours=new Float32Array(parkedRim.attributes.position.count*3);
      parkedRim.setAttribute('color',new THREE.BufferAttribute(colours.fill(.135),3));
    }
    B.geo(parkedRim,x,wy,wz);
    B.tube(x-.166,wy,wz,x+.166,wy,wz,.021,.021,TRIM,5);
    B.tube(x,wy,wz,x,wy-.151,wz+.068,.016,.018,TRIM,5);
    B.tube(x,wy,wz,x,wy+.013,wz+.03,.065,.055,0x37393e,12);
    B.tube(x,wy+.013,wz+.03,x,wy+.014,wz+.034,.023,.023,0xb5b7b8,10);
    if(B.empty)return;
    ppTorso(G,top,0,0,0x293344);ppHead(G,skin);ppHair(G,hair);
    const g=G.build();
    g.applyMatrix4(new THREE.Matrix4().makeScale(s,s,s).setPosition(x,hip-.84*s,hz));
    B.geo(g,0,0,0);g.dispose();
    for(const side of [-1,1]){
      const px=x+side*.166,kx=x+side*.116,kz=hz-.253;
      const elbow=[x+side*.204,hip+.248,hz-.128];
      B.tube(px,hip+.61*s,hz,...elbow,.061,.048,top,7);
      B.tube(...elbow,px,wy,wz,.047,.036,top,7);
      B.blob(px,wy-.052,wz,.085,.114,.092,skin);
      B.tube(kx,hip,hz,kx,hip+.102,kz,.098,.062,0x293344,7);
      B.tube(kx,hip+.102,kz,kx,seat.floor+.05,hz-.47,.062,.042,0x293344,7);
    }
    return;
  }
  ppTorso(G,top);ppHead(G,skin);ppHair(G,hair);for(const sx of [-1,1])ppArm(G,sx*PP.sh[0],PP.sh[1],0,P.arm,P.elbow,top,skin);  // (the legs are hidden in the body)
  const g=G.build();g.applyMatrix4(new THREE.Matrix4().makeRotationX(-P.lean).premultiply(new THREE.Matrix4().makeScale(DRV_S,DRV_S,DRV_S)).setPosition(-0.37,y,z));B.geo(g,0,0,0,0);g.dispose();}
// your own model in the driver's seat of the car you get into (and out again)
function carDriveOn(c){const D=c.T._drv;if(!D||c.T.bike)return;const m=player.man,{P,y,z}=drvPose(D.ride);
  c.rig.add(m.g);m.g.visible=true;m.g.scale.setScalar(DRV_S);m.g.position.set(D.x,y,z);m.g.rotation.set(-P.lean,0,0);setPose(m,P.leg,P.knee,P.arm,P.elbow);c.drv=true;}
function carDriveOff(c){if(!c.drv)return;c.drv=false;const m=player.man;scene.add(m.g);m.g.scale.setScalar(1);m.g.rotation.set(0,0,0);standPose(m);}
// the glass of the open model: see-through, with the car body's sheen (carMat's shader, made once it exists)
let _carGlassMat=null;
// (carMat's shader with CAR_SEE: the glass hides CAR_TINT of the cabin looking straight in, more at a glancing angle,
// and adds its reflection on top, like real glass, instead of being a grey sheet over it)
const CAR_TINT=0.35;
function carGlassMat(){if(!_carGlassMat){_carGlassMat=new THREE.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false});
  _carGlassMat.onBeforeCompile=(sh,r)=>{sh.defines=Object.assign(sh.defines||{},{CAR_SEE:''});carMat.onBeforeCompile(sh,r);};
  const key=carMat.customProgramCacheKey?carMat.customProgramCacheKey():'';_carGlassMat.customProgramCacheKey=()=>key+'see';}return _carGlassMat;}
// the swap between a car's detailed and low-detail model (carLod) is a dissolve, not a pop: within CAR_FADE of
// CAR_NEAR a car wears both, the detailed one on carFadeMat(false), which leaves out more and more of its pixels
// the further the car is, and the low-detail one on carFadeMat(true), which draws exactly the pixels the other leaves
// out (the same fixed screen pattern, the other side of the same threshold), so together they always cover the car
// once. The distance is the car's own (its middle), so the whole car dissolves evenly.
const CAR_FADE=9,_carFade=[null,null];
function carFadeMat(far){const i=far?1:0;if(!_carFade[i]){const m=_carFade[i]=new THREE.MeshLambertMaterial({vertexColors:true});
  m.onBeforeCompile=(sh,r)=>{carMat.onBeforeCompile(sh,r);
    sh.vertexShader=sh.vertexShader.replace('void main() {','varying vec3 vCarO;\nvoid main() {\n  vCarO=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;');
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',`varying vec3 vCarO;
void main() {
  float cfD=smoothstep(${(CAR_NEAR-CAR_FADE).toFixed(1)},${(CAR_NEAR+CAR_FADE).toFixed(1)},distance(vCarO.xz,nlCam.xz)),cfN=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  if(${far?'cfD<=cfN':'cfD>cfN'})discard;`);};
  const key=carMat.customProgramCacheKey?carMat.customProgramCacheKey():'';m.customProgramCacheKey=()=>key+(far?'fadeF':'fadeN');}return _carFade[i];}

/* a soft dark shadow on the ground under every car near the camera (as GTA 3 had), so cars sit on the road instead of
   floating, whatever the shadow setting: one picture (a rounded rectangle fading out at its edges) on one instanced
   mesh, so all of them are a single draw call. updateWheels puts one under each car (carShadowAdd). */
const CSHADOW_MAX=400,CSHADOW_SEE=90;
const carShadows=(()=>{const N=64,cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d'),im=g.createImageData(N,N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=Math.abs((x+0.5)/N*2-1),v=Math.abs((y+0.5)/N*2-1),d=Math.pow(u**4+v**4,0.25),t=clamp((d-0.62)/0.38,0,1);
    const q=(y*N+x)*4;im.data[q]=im.data[q+1]=im.data[q+2]=255;im.data[q+3]=Math.round(255*(1-t*t*(3-2*t)));}  // (white, tinted black by the material)
  g.putImageData(im,0,0);const tex=new THREE.CanvasTexture(cv);
  const m=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0x000000,map:tex,transparent:true,opacity:0.6,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6}),CSHADOW_MAX);
  m.layers.enable(TRAFFIC_LAYER);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.renderOrder=1;m.count=0;scene.add(m);return m;})();
const _csm=new THREE.Matrix4(),_csp=new THREE.Vector3(),_csq=new THREE.Quaternion(),_css=new THREE.Vector3(),_csy=new THREE.Vector3(0,1,0);
let _csn=0;
function carShadowAdd(c){if(_csn>=CSHADOW_MAX||!c.obj.visible)return;const o=c.obj.position,T=c.T;
  const y=c===player.car&&c.vy?groundY(o.x,o.z,o.y,true):o.y;  // (your car in the air: the shadow stays on the ground)
  _csp.set(o.x,y+0.025,o.z);if(T.bike||c.vy)_csq.setFromAxisAngle(_csy,c.obj.rotation.y);else _csq.copy(c.obj.quaternion);
  _css.set(T.hw*2+(T.bike?0.7:0.9),1,T.hl*2+1.0);carShadows.setMatrixAt(_csn++,_csm.compose(_csp,_csq,_css));}
function carShadowDone(){carShadows.count=_csn;carShadows.instanceMatrix.needsUpdate=true;_csn=0;}
export {CAR_ATLAS,atlasUv,LR,AMBER,REVW,lampRole,loftW,rawW,carW,secAt,carSideAt,carTopY,carTopAt,resample,surfStrip,
  ridge,sideSeam,topSeam,endSeam,carPlate,carGrille,carParts,lampUnit,wheelModel,wheelModelLo,lampPatch,updateCarLamps,
  setIndicator,CABIN_DARK,CABIN_TAN,CABIN_U,CABIN_AMB,CAB_MAX,CAB,cabId,carCabin,carCabin0,carCockpit,DRV_S,drvPose,
  carDriver,carDriveOn,carDriveOff,_carGlassMat,CAR_TINT,carGlassMat,CAR_FADE,_carFade,carFadeMat,CSHADOW_MAX,
  CSHADOW_SEE,carShadows,_csm,_csp,_csq,_css,_csy,_csn,carShadowAdd,carShadowDone};

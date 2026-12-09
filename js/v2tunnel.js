/* ---------- world v2: the Ridge Tunnel (the first underground space) ---------- */
import * as THREE from 'three';
import {CH,clamp} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera,hemi,sun} from './renderer.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {v2H,v2Hn} from './v2.js';
import {RD_ASPH,RD_EDGES,RD_HW,RD_LINE,RD_Y} from './v2roads.js';
import {castleUnder,hotelUnder,twUnder} from './index.js';  // (files loaded later: index.js runs every module in order)
// The Hill Road's east half runs straight along x (z = TUN.zc, on the ground's 5 m grid) under Sunset Ridge
// (V2_RIDGE in js/v2.js). Its heights come from the ground without the ridge (v2Hn0), so where the ridge stands more
// than TN_MIN over the road it's a tunnel, from portal TUN.P0 (west) to TUN.P1 (east), both on 5 m grid lines:
//   - Holes in the ground: the hill is kept over the tunnel (tunFlat in v2Flatten: at least TN_COVER over its roof),
//     the road's cutting is levelled as usual up to each portal, and the ground's cells between the cutting and the
//     hill in front of each mouth are left out (tunHole, in v2Chunk); a concrete apron, wing walls along the cutting's
//     sides and a stone headwall with the arch fill the gap.
//   - Inside: a tube (walls, a vaulted roof, walkways, its own asphalt and lines) on the tile's underground mesh k.U
//     (tunMat: unlit, its light baked into the colours from its lamps, so it looks the same by day and night, with no
//     sun or shadows); lamps in two rows; night lights for cars and you (k.hlamps); solid walls.
//   - It's a space of its own: under the roof v2Ground keeps you on the road (tunAt), the camera stays under the vault
//     (tunCeil, through v2Ceil), no rain (tunIn in js/weather.js), and with the camera deep inside, the sun and sky
//     light are dimmed (tunDim), so cars and people in there aren't lit like outdoors.
const TN_W=5.6,TN_WH=4.2,TN_TH=6.9,TN_FP=10,TN_MIN=9.5,TN_COVER=2.2,TN_HW=0.6;  // half width, wall and crown height, the mouth's half width (grid aligned), hill needed over the road, kept over the roof, headwall half thickness
const tunMat=new THREE.MeshBasicMaterial({vertexColors:true});
const TUN=(()=>{const E=RD_EDGES.find(e=>e.tun),zc=-2070,xs=[],ys=[],is=[];
  E.pts.forEach(([x,z],i)=>{if(Math.abs(z-zc)<1e-6){xs.push(x);ys.push(E.y[i]);is.push(i);}});
  const yAt=x=>{let lo=0,hi=xs.length-1;if(x<=xs[0])return ys[0];if(x>=xs[hi])return ys[hi];
    while(hi-lo>1){const m=(lo+hi)>>1;if(xs[m]<=x)lo=m;else hi=m;}return ys[lo]+(ys[hi]-ys[lo])*(x-xs[lo])/(xs[hi]-xs[lo]);};
  // where the ridge stands TN_MIN over the road all across the mouth
  let xa=null,xb=null;for(let x=Math.ceil(xs[0]);x<=xs[xs.length-1];x++){let m=1e9;for(let l=-12;l<=12;l+=3)m=Math.min(m,v2Hn(x,zc+l));
    if(m-yAt(x)>=TN_MIN){if(xa===null)xa=x;xb=x;}}
  const P0=Math.ceil(xa/5)*5,P1=Math.floor(xb/5)*5;
  // the road's own strips skipped under the roof (their middles between the portals), and where that floor starts and ends
  let f0=1e9,f1=-1e9;for(const i of is)if(i+1<E.pts.length){const m=(E.pts[i][0]+E.pts[i+1][0])/2;if(m>=P0&&m<=P1){f0=Math.min(f0,E.pts[i][0]);f1=Math.max(f1,E.pts[i+1][0]);}}
  return {E,zc,xs,yAt,P0,P1,f0,f1,dim:0,name:'Ridge Tunnel'};})();
const tunStrip=(E,i)=>{const m=(E.pts[i][0]+E.pts[i+1][0])/2;return Math.abs(E.pts[i][1]-TUN.zc)<1e-6&&m>=TUN.P0&&m<=TUN.P1;};
// v2Flatten over the tunnel road (r: rdNear's nearest point on it): the hill, at least TN_COVER over the roof; null elsewhere
function tunFlat(r,h){const E=r.E,i=r.i,px=E.pts[i][0]+(E.pts[Math.min(i+1,E.pts.length-1)][0]-E.pts[i][0])*r.t;
  if(px<TUN.P0-1e-3||px>TUN.P1+1e-3||Math.abs(E.pts[i][1]-TUN.zc)>1e-6)return null;
  return r.d<TN_FP+8?Math.max(h,r.y+TN_TH+TN_COVER):h;}
// a ground cell (its west and north corner, world metres) left out in front of a mouth
const tunHole=(x0,z0)=>z0>=TUN.zc-TN_FP-1e-3&&z0<TUN.zc+TN_FP-1e-3&&(Math.abs(x0-(TUN.P0-5))<1e-3||Math.abs(x0-TUN.P1)<1e-3);
// the vault's height over the road at l metres from the middle
const tunVault=l=>Math.abs(l)>=TN_W?TN_WH:TN_WH+(TN_TH-TN_WH)*Math.sqrt(1-(l/TN_W)**2);
// in the tube (under its roof, for feet or a point at y)?
const tunIn=(x,z,y)=>Math.abs(z-TUN.zc)<TN_W&&x>TUN.P0-TN_HW&&x<TUN.P1+TN_HW&&y<TUN.yAt(x)+RD_Y+tunVault(z-TUN.zc);
// the floor for v2Ground: the road (and its walkways) under the roof, the apron in front of each mouth; else null
function tunAt(x,z,y){const l=Math.abs(z-TUN.zc),r=TUN.yAt(x)+RD_Y;
  if(l<TN_W+0.4&&x>TUN.P0-TN_HW-0.2&&x<TUN.P1+TN_HW+0.2)return y===undefined||y<r+TN_TH?r:null;
  if(l<TN_FP&&(x>TUN.P0-5&&x<TUN.P0||x>TUN.P1&&x<TUN.P1+5))return r-0.03;
  return null;}
// the ceiling over (x, z) for feet at y, for the camera, or null
const tunCeil=(x,z,y)=>Math.abs(z-TUN.zc)<TN_W+0.5&&x>TUN.P0-TN_HW&&x<TUN.P1+TN_HW&&y<TUN.yAt(x)+TN_TH?TUN.yAt(x)+RD_Y+tunVault(clamp(z-TUN.zc,-TN_W,TN_W)):null;

/* drawing: the tile row the tunnel's middle line is in draws its share of it */
// the light baked into the tube: lamps on the left every 8 m, on the right half way between, at the wall's top
const tunLamps=(x0,x1)=>{const L=[];for(let x=Math.ceil(x0/4)*4;x<=x1;x+=4)L.push([x,(x/4)%2?1:-1]);return L;};
function tunLight(x,l,h){let s=0;for(let k=Math.ceil((x-12)/4)*4;k<=x+12;k+=4){const side=(k/4)%2?1:-1,dx=x-k,w=Math.sign(l)===side?1:0.5,dv=Math.max(0,TN_WH+0.4-h)*0.12;
  s+=w*Math.exp(-dx*dx/24)/(1+dv);}return clamp(0.2+0.5*s,0,1);}
function tunDraw(k,cx,cz){const T=TUN;if(wrapCZ(cz)!==Math.floor(T.zc/CH))return;
  const tx0=wrapCX(cx)*CH,tx1=tx0+CH,wx=(wrapCX(cx)-cx)*CH,wz=(wrapCZ(cz)-cz)*CH,X=k.ox,Z=k.oz;
  const a0=Math.max(T.P0-5,tx0),a1=Math.min(T.P1+5,tx1);if(a0>=a1)return;
  const v=(x,y,z)=>[x-wx-X,y,z-wz-Z],U=k.U,P=k.P,zc=T.zc;
  // a face with a colour at each corner, turned to face n (on the underground mesh)
  const q4=(g,p,c,n)=>{const e1=[p[1][0]-p[0][0],p[1][1]-p[0][1],p[1][2]-p[0][2]],e2=[p[2][0]-p[0][0],p[2][1]-p[0][1],p[2][2]-p[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0){p=[p[0],p[3],p[2],p[1]];c=[c[0],c[3],c[2],c[1]];}
    const b=g.p.length/3;for(let i=0;i<4;i++){g.p.push(...p[i]);g.n.push(...n);g.c.push(...c[i]);g.uv.push(0.02,0.48);}g.i.push(b,b+1,b+2,b,b+2,b+3);};
  const oq=(g,p,n,col)=>{const c=[((col>>16)&255)/255,((col>>8)&255)/255,(col&255)/255];q4(g,p,[c,c,c,c],n);};  // (one colour, lit by the world: the outside parts on k.P)
  const lit=(col,x,l,h)=>{const L=tunLight(x,l,h);return [((col>>16)&255)/255*L,((col>>8)&255)/255*L,(col&255)/255*L];};
  // breakpoints every 2 m between a and b, clipped to this tile
  const cuts=(a,b)=>{a=Math.max(a,tx0);b=Math.min(b,tx1);if(a>=b)return [];const o=[a];for(let x=Math.floor(a/2)*2+2;x<b;x+=2)o.push(x);o.push(b);return o;};
  // the tube: walls in two bands, the vault, the walkways; its asphalt and lines only over the road's skipped strips
  const prof=[[-TN_W,0,0x585d64],[-TN_W,1.1,0xbdb6a6]];for(let a=0;a<=12;a++){const t=Math.PI*(1-a/12);prof.push([TN_W*Math.cos(t),TN_WH+(TN_TH-TN_WH)*Math.sin(t),a===12?0xbdb6a6:0x7d8186]);}
  prof.push([TN_W,1.1,0xbdb6a6],[TN_W,0,0x585d64]);
  const xc=cuts(T.P0-TN_HW,T.P1+TN_HW);
  for(let i=0;i+1<xc.length;i++){const xa=xc[i],xb=xc[i+1],ya=T.yAt(xa)+RD_Y,yb=T.yAt(xb)+RD_Y;
    for(let j=0;j+1<prof.length;j++){const [la,ha,ca]=prof[j],[lb,hb]=prof[j+1];if(Math.abs(la-lb)<1e-9&&Math.abs(ha-hb)<1e-9)continue;
      const col=j===0||j===prof.length-2?0x585d64:ca,n=[0,-(lb-la),(hb-ha)],nl=Math.hypot(n[1],n[2]);n[1]/=nl;n[2]/=nl;  // (facing in: the profile runs round anticlockwise seen from +x)
      q4(U,[v(xa,ya+ha,zc+la),v(xa,ya+hb,zc+lb),v(xb,yb+hb,zc+lb),v(xb,yb+ha,zc+la)],[lit(col,xa,la,ha),lit(col,xa,lb,hb),lit(col,xb,lb,hb),lit(col,xb,la,ha)],[0,n[1],n[2]]);}
    for(const [l0,l1] of [[-TN_W,-RD_HW],[RD_HW,TN_W]])q4(U,[v(xa,ya,zc+l0),v(xa,ya,zc+l1),v(xb,yb,zc+l1),v(xb,yb,zc+l0)],[lit(0x8a8880,xa,l0,0),lit(0x8a8880,xa,l1,0),lit(0x8a8880,xb,l1,0),lit(0x8a8880,xb,l0,0)],[0,1,0]);}
  const fc=cuts(T.f0,T.f1);
  for(let i=0;i+1<fc.length;i++){const xa=fc[i],xb=fc[i+1],ya=T.yAt(xa)+RD_Y,yb=T.yAt(xb)+RD_Y;
    const band=(l0,l1,dy,col)=>q4(U,[v(xa,ya+dy,zc+l0),v(xa,ya+dy,zc+l1),v(xb,yb+dy,zc+l1),v(xb,yb+dy,zc+l0)],[lit(col,xa,l0,0),lit(col,xa,l1,0),lit(col,xb,l1,0),lit(col,xb,l0,0)],[0,1,0]);
    band(-RD_HW,RD_HW,0,RD_ASPH);band(RD_HW-0.4,RD_HW-0.25,0.012,RD_LINE);band(-RD_HW+0.25,-RD_HW+0.4,0.012,RD_LINE);
    if(((xa%9)+9)%9<3)band(-0.07,0.07,0.012,RD_LINE);}
  // lamps (lit strips at the top of the walls), their night lights, and green emergency signs every 50 m
  for(const [x,side] of tunLamps(Math.max(T.P0+2,tx0),Math.min(T.P1-2,tx1-0.01))){const y=T.yAt(x)+RD_Y,[lx,,lz]=v(x,0,zc+side*(TN_W-0.12));
    U.box(lx,y+TN_WH+0.25,lz,1.3,0.16,0.18,0xfff0d0);if(x%16===0)k.hlamps.push(x,y+TN_WH,zc+side*(TN_W-0.6),13,0.45);}
  for(let x=Math.ceil(Math.max(T.P0+10,tx0)/50)*50;x<Math.min(T.P1-10,tx1);x+=50)for(const s of [-1,1]){const y=T.yAt(x)+RD_Y,[lx,,lz]=v(x,0,zc+s*(TN_W-0.06));U.box(lx,y+2.2,lz,0.6,0.3,0.06,0x2fd07a);}
  // solid walls in 8 m pieces (only up to the roof, so you walk on the hill above)
  for(let x=Math.max(T.P0-TN_HW,tx0);x<Math.min(T.P1+TN_HW,tx1);x+=8){const x1=Math.min(x+8,T.P1+TN_HW,tx1),y0=Math.min(T.yAt(x),T.yAt(x1)),y1=Math.max(T.yAt(x),T.yAt(x1))+RD_Y+TN_TH;
    k.boxes.push([x,zc-TN_W-1,x1,zc-TN_W+0.05,y1,y0-1],[x,zc+TN_W-0.05,x1,zc+TN_W+1,y1,y0-1]);}
  // each mouth: the apron, wing walls along the cutting up to the ground's edge, the headwall with the arch
  for(const [xp,dir] of [[T.P0,-1],[T.P1,1]]){if(xp<tx0-6||xp>=tx1+6)continue;
    const own=xp>=tx0&&xp<tx1,xo=xp+dir*5,ry=T.yAt(xp)+RD_Y-0.03,ro=T.yAt(xo)+RD_Y-0.03;if(!own)continue;
    oq(P,[v(xo,ro,zc-TN_FP),v(xo,ro,zc+TN_FP),v(xp,ry,zc+TN_FP),v(xp,ry,zc-TN_FP)],[0,1,0],0x9a9890);
    for(const s of [-1,1]){const z=zc+s*TN_FP,go=v2H(xo,z)+0.5,gp=v2H(xp,z)+0.5,zb=z+s*0.5;
      oq(P,[v(xo,ro-0.4,z),v(xp,ry-0.4,z),v(xp,gp,z),v(xo,go,z)],[0,0,-s],0xb8ae9c);oq(P,[v(xo,ro-0.4,zb),v(xp,ry-0.4,zb),v(xp,gp,zb),v(xo,go,zb)],[0,0,s],0xb8ae9c);
      oq(P,[v(xo,go,z),v(xp,gp,z),v(xp,gp,zb),v(xo,go,zb)],[0,1,0],0xa39886);oq(P,[v(xo,ro-0.4,z),v(xo,go,z),v(xo,go,zb),v(xo,ro-0.4,zb)],[dir,0,0],0xb8ae9c);
      for(let t=0;t<5;t++){const xa=xo+(xp-xo)*t/5,xb=xo+(xp-xo)*(t+1)/5,top=Math.max(go+(gp-go)*t/5,go+(gp-go)*(t+1)/5);k.boxes.push([Math.min(xa,xb),Math.min(z,zb),Math.max(xa,xb),Math.max(z,zb),top,ry-1]);}}
    let top=0;for(let l=-TN_FP-5;l<=TN_FP+5;l+=5)top=Math.max(top,v2H(xp,zc+l));top+=1.2;
    const W=TN_FP+0.6;
    for(const [x,n] of [[xp+dir*TN_HW,dir],[xp-dir*TN_HW,-dir]]){
      oq(P,[v(x,ry-0.5,zc-W),v(x,ry-0.5,zc-TN_W),v(x,top,zc-TN_W),v(x,top,zc-W)],[n,0,0],0xb8ae9c);oq(P,[v(x,ry-0.5,zc+TN_W),v(x,ry-0.5,zc+W),v(x,top,zc+W),v(x,top,zc+TN_W)],[n,0,0],0xb8ae9c);
      for(let j=1;j+2<prof.length;j++){const [la,ha]=prof[j],[lb,hb]=prof[j+1];if(Math.abs(la-lb)<1e-9)continue;oq(P,[v(x,ry+ha,zc+la),v(x,ry+hb,zc+lb),v(x,top,zc+lb),v(x,top,zc+la)],[n,0,0],0xb8ae9c);}}
    const xf=xp+dir*TN_HW,xb=xp-dir*TN_HW;
    oq(P,[v(xf,top,zc-W),v(xf,top,zc+W),v(xb,top,zc+W),v(xb,top,zc-W)],[0,1,0],0xa39886);
    for(const s of [-1,1])oq(P,[v(xf,ry-0.5,zc+s*W),v(xb,ry-0.5,zc+s*W),v(xb,top,zc+s*W),v(xf,top,zc+s*W)],[0,0,s],0xb8ae9c);
    // a darker band round the arch and the name over it
    for(let j=1;j+2<prof.length;j++){const [la,ha]=prof[j],[lb,hb]=prof[j+1];if(Math.abs(la-lb)<1e-9)continue;const x=xf+dir*0.02,e=0.55;
      oq(P,[v(x,ry+ha,zc+la),v(x,ry+hb,zc+lb),v(x,ry+hb+e,zc+lb*(1+e/TN_W)),v(x,ry+ha+e,zc+la*(1+e/TN_W))],[dir,0,0],0x8f8577);}
    const xm=Math.min(xf,xb),xM=Math.max(xf,xb);
    k.boxes.push([xm,zc-W,xM,zc-TN_W,top,ry-1],[xm,zc+TN_W,xM,zc+W,top,ry-1],[xm,zc-TN_W,xM,zc+TN_W,top,ry+TN_TH-0.3]);}}
// the camera deep in the tube: the sun's and sky's light turned down (from updateWeather, after everything else sets them)
function tunDim(dt){const c=camera.position,inn=tunIn(c.x,c.z,c.y),d=inn?Math.min(c.x-TUN.P0,TUN.P1-c.x):hotelUnder(c.x,c.z,c.y)||twUnder(c.x,c.z,c.y)||castleUnder(c.x,c.z,c.y)?20:0;  // (and under the hotel: js/v2hotelb.js)
  TUN.dim+=(clamp((d-4)/14,0,1)-TUN.dim)*(1-Math.exp(-dt*2.5));if(TUN.dim<0.002)return;
  sun.intensity*=1-0.8*TUN.dim;hemi.intensity*=1-0.55*TUN.dim;}
// the maps: the tunnel's stretch of road dashed, its name on the big map
function tunOnMini(mg){mg.strokeStyle='#8a8f96';mg.lineWidth=RD_HW*2+2;mg.setLineDash([6,5]);mg.beginPath();mg.moveTo(TUN.P0,TUN.zc);mg.lineTo(TUN.P1,TUN.zc);mg.stroke();mg.setLineDash([]);}
function tunOnMap(g,ox,oz){g.strokeStyle='rgba(120,126,134,.95)';g.lineWidth=Math.max(2,RD_HW*2*BM.s*BM.dpr+1);g.setLineDash([5*BM.dpr,4*BM.dpr]);g.beginPath();g.moveTo(bmX(TUN.P0+ox),bmZ(TUN.zc+oz));g.lineTo(bmX(TUN.P1+ox),bmZ(TUN.zc+oz));g.stroke();g.setLineDash([]);
  if(BM.s>0.25)bmLabel(g,TUN.name,bmX((TUN.P0+TUN.P1)/2+ox),bmZ(TUN.zc+oz)-12,11,'700','rgba(20,23,31,.7)');}
export {TN_W,TN_WH,TN_TH,TN_FP,TN_MIN,TN_COVER,TN_HW,tunMat,TUN,tunStrip,tunFlat,tunHole,tunVault,tunIn,tunAt,tunCeil,tunLamps,tunLight,tunDraw,tunDim,tunOnMini,tunOnMap};

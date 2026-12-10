/* ---------- world v2: upstairs and cellars in Sunset Cay's town (the floors above the shops) ---------- */
import * as THREE from 'three';
import {clamp,hash2,pick,rng,shade} from './util.js';
import {scene} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {meshOf} from './world.js';
import {STRUCTS} from './pier.js';
import {oBoxMake} from './collision.js';
import {player} from './player.js';
import {addSpace} from './v2space.js';
import {tunMat} from './v2tunnel.js';
import {GOODS,SH_FLOOR,evenLight,shopAt,shopCeil,shopL,shopPlan,shopW,twFloor} from './v2shops.js';
// Every shop deep and wide enough (shopPlan's st) has stairs up from its shop floor through every floor of its
// building, and a few (B.bs: the tavern, the bookshop, some others) down to a cellar. The stairs are a strip along the
// side wall away from the door: each flight climbs from the front (st.vB) to the back (st.vT), one above the other;
// each floor above has a hole over the back part of the strip (st.vT..st.vH), with a railing round it.
//   - Floors: upSurf(B), in the building's frame like the hotel's (flat [u0, v0, u1, v1, y] and flights): upFloor
//     (from twFloor in v2Ground) gives the floor you're on.
//   - Solid: its outer walls, roof and cellar walls (upShell, from twDraw instead of one block over the shop), and,
//     while you're in it, the railings and furniture (a STRUCTS entry).
//   - Insides are built only for the building you're in (or right by: upBuild, updateUpstairs) and thrown away when
//     you've gone: the first floor is a café's upstairs seating, a storeroom or an office; floors above are flats
//     (a sofa, a TV, a bed, a kitchen); a cellar has barrels, books or crates and its own dim light (tunMat).
const UP_H=3.5;
const fy=(B,f)=>B.y0+SH_FLOOR+UP_H*f;
function upSurf(B){if(B.surf)return B.surf;const {st,iw,id}=shopPlan(B),S=[],R=(u0,v0,u1,v1,y)=>S.push([u0,v0,u1,v1,y]),[ou0,ou1]=st.sg>0?[-iw,st.u0]:[st.u1,iw];
  for(let f=B.bs?-1:0;f<B.fl;f++){const y=fy(B,f);R(ou0,-id,ou1,id,y);
    if(f<=0&&!(f===0&&B.bs))R(st.u0,-id,st.u1,id,y);else if(f===0)R(st.u0,st.vB,st.u1,id,y);else{R(st.u0,st.vH,st.u1,id,y);R(st.u0,-id,st.u1,st.vT,y);}
    if(f<B.fl-1)S.push({u0:st.u0,u1:st.u1,v0:st.vT,v1:st.vB,vb:st.vB,vt:st.vT,y0:y,y1:fy(B,f+1)});}
  return B.surf=S;}
const upSurfY=(s,u,v)=>{if(Array.isArray(s))return u>=s[0]&&u<=s[2]&&v>=s[1]&&v<=s[3]?s[4]:null;if(u<s.u0||u>s.u1||v<s.v0||v>s.v1)return null;const t=clamp((v-s.vb)/(s.vt-s.vb),0,1);return s.y0+(s.y1-s.y0)*t;};
// the floor under (x, z) for feet at y (without y: the shop's own)
function upFloor(B,x,z,y){const [u,v]=shopL(B,x,z),lim=y===undefined?fy(B,0)+0.6:y+0.55;let best=null;for(const s of upSurf(B)){const h=upSurfY(s,u,v);if(h!==null&&h<=lim&&(best===null||h>best))best=h;}return best===null?fy(B,0):best;}
// down in a cellar (no sun, the close camera; the sea isn't drawn: js/v2sea.js)
const twUnder=(x,z,y)=>{const B=shopAt(x,z,0.1);return !!B&&!!B.bs&&y<B.y0-0.4;};
// its solid shell above the shop (and round its cellar): the walls, the roof
function upShell(B,top){const {w,d,y0}=B,out=[],W=(u,v,hu,hv,t,b)=>{const [x,z]=shopW(B,u,v);out.push(oBoxMake(x,z,B.h,hu,hv,t,b));},bot=y0+3.4;
  W(0,-d/2+0.15,w/2+0.05,0.2,top,bot);W(0,d/2-0.15,w/2+0.05,0.2,top,bot);W(-w/2+0.15,0,0.2,d/2,top,bot);W(w/2-0.15,0,0.2,d/2,top,bot);W(0,0,w/2+0.05,d/2+0.05,top+(B.flat?0.9:4),top-0.1);
  if(B.bs){const b=y0-UP_H-0.4;W(0,-d/2+0.15,w/2,0.2,y0,b);W(0,d/2-0.15,w/2,0.2,y0,b);W(-w/2+0.15,0,0.2,d/2,y0,b);W(w/2-0.15,0,0.2,d/2,y0,b);}
  return out;}

/* building the insides of one building */
const UP={built:new Map()};
function upBuild(B){const pl=shopPlan(B),{st,iw,id,def}=pl,r=rng(hash2(B.x*13|0,B.z*13|0)),U=new GB(),C=new GB(),boxes=[],lamps=[],seats=[];
  const [ou0,ou1]=st.sg>0?[-iw,st.u0]:[st.u1,iw],sol=(u0,v0,u1,v1,t,b)=>{const [x,z]=shopW(B,(u0+u1)/2,(v0+v1)/2);boxes.push(oBoxMake(x,z,B.h,Math.abs(u1-u0)/2,Math.abs(v1-v0)/2,t,b));};
  const quad=(g,p,n,col)=>{const e1=[p[1][0]-p[0][0],p[1][1]-p[0][1],p[1][2]-p[0][2]],e2=[p[2][0]-p[0][0],p[2][1]-p[0][1],p[2][2]-p[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0)p=[p[0],p[3],p[2],p[1]];g.quad(p,n,col);};
  const flat=(g,[u0,v0,u1,v1],y,col,down)=>quad(g,[[u0,y,v0],[u1,y,v0],[u1,y,v1],[u0,y,v1]],[0,down?-1:1,0],col);
  const wall=(g,y0,y1,col)=>{for(const [a,b,n] of [[[-iw,-id],[iw,-id],[0,1]],[[-iw,id],[iw,id],[0,-1]],[[-iw,-id],[-iw,id],[1,0]],[[iw,-id],[iw,id],[-1,0]]]){
    const o=0.01;quad(g,[[a[0]+n[0]*o,y0,a[1]+n[1]*o],[b[0]+n[0]*o,y0,b[1]+n[1]*o],[b[0]+n[0]*o,y1,b[1]+n[1]*o],[a[0]+n[0]*o,y1,a[1]+n[1]*o]],[n[0],0,n[1]],col);}};
  const hlamp=(u,y,v,reach,str)=>{const [x,z]=shopW(B,u,v);lamps.push(x,y,z,reach,str);};
  const seatAt=(u,v,y,fu,fv)=>{const [ax,az]=shopW(B,u-fv*0.2,v+fu*0.2),[bx,bz]=shopW(B,u+fv*0.2,v-fu*0.2);seats.push({ax,az,bx,bz,y,fx:fu*B.c+fv*B.s,fz:-fu*B.s+fv*B.c});};
  const wallC=shade(0xf1ebdf,0.95+r()*0.08),flr=pick([0xb08a5e,0x9a7a5a,0xc8b89a,0x8a6a4a],r);
  // the stairs, flight by flight: steps (on the floor's builder), and railings round each hole
  for(let f=B.bs?-1:0;f<B.fl-1;f++){const g=f<0?C:U,y=fy(B,f),n=14,dv=(st.vB-st.vT)/n,dh=UP_H/n;
    for(let i=0;i<n;i++)g.box((st.u0+st.u1)/2,y+dh*(i+1)-0.3,st.vB-dv*(i+0.5),st.u1-st.u0,0.3,dv+0.01,shade(0xb89a78,i&1?0.95:1));}
  const iu=st.sg>0?st.u0:st.u1;
  for(let f=B.bs?0:1;f<B.fl;f++){const y=fy(B,f),[va,vb]=f===0?[st.vT+1.2,st.vB-0.9]:[st.vT+1.0,st.vH];
    U.box(iu,y,(va+vb)/2,0.06,1.0,vb-va,0x6a4a2a);U.box(iu,y+0.95,(va+vb)/2,0.1,0.06,vb-va,0x8a6440);sol(iu-0.05,va,iu+0.05,vb,y+1.0,y-0.1);
    if(f>0){U.box((st.u0+st.u1)/2,y,st.vH,st.u1-st.u0,1.0,0.06,0x6a4a2a);sol(st.u0,st.vH-0.05,st.u1,st.vH+0.05,y+1.0,y-0.1);}}
  // each floor above the shop: its floor (round its hole), ceiling, walls, windows, light, and what's in it
  for(let f=1;f<B.fl;f++){const y=fy(B,f),yc=y+UP_H-0.22,top=f===B.fl-1,role=f===1?(def.kind==='cafe'?'seating':r()<0.5?'store':'office'):'flat';
    for(const q of [[ou0,-id,ou1,id],[st.u0,st.vH,st.u1,id],[st.u0,-id,st.u1,st.vT]])flat(U,q,y,flr);
    for(const q of top?[[-iw,-id,iw,id]]:[[ou0,-id,ou1,id],[st.u0,st.vH,st.u1,id],[st.u0,-id,st.u1,st.vT]])flat(U,q,yc,0xf4f1ea,true);
    wall(U,y,yc,wallC);for(const v of [-id+0.02,id-0.02])for(let k=0,n=Math.max(1,Math.round(B.w/3.2));k<n;k++){const u=-iw+(k+0.5)*2*iw/n;U.box(u,y+0.9,v,1.1,1.4,0.02,0xbfe3f2);}
    const lu=(ou0+ou1)/2;U.box(lu,yc-0.04,0,0.6,0.04,0.6,0xfff4e0);hlamp(lu,yc-0.3,0,Math.max(B.w,B.d)*0.8,0.35);
    const ua=ou0+0.35,ub=ou1-0.35,um=(ua+ub)/2,uw=ub-ua;
    if(role==='seating'){for(let v=-id+1.2;v<id-1.3;v+=2.4)for(let u=ua+0.9;u<ub-0.6;u+=2.4){U.cyl(u,y,v,0.07,0.74,0x3e444c,6);U.cyl(u,y+0.74,v,0.45,0.04,0xf4f1ea,10);sol(u-0.45,v-0.45,u+0.45,v+0.45,y+0.78,y-0.1);
        for(const s of [-1,1]){const cu=u+s*0.78;U.box(cu,y+0.42,v,0.44,0.05,0.44,B.shop[1]);U.box(cu+s*0.2,y+0.42,v,0.05,0.5,0.44,B.shop[1]);seatAt(cu,v,y+0.47,-s,0);}}}
    else if(role==='store'){for(let v=-id+0.5;v<id-0.6;v+=1.4)if(r()<0.8){const h=1+Math.floor(r()*3);for(let k=0;k<h;k++)U.box(ua+0.35+r()*0.1,y+k*0.5,v,0.6,0.48,0.6,shade(0xb08a5e,0.8+r()*0.3));sol(ua,v-0.35,ua+0.75,v+0.35,y+h*0.5,y-0.1);}
      U.box(um+0.3,y,-id+0.3,Math.min(uw-0.8,2.4),2.0,0.45,0x8a6440);for(let s=0;s<3;s++)for(let u=um+0.3-Math.min(uw-0.8,2.4)/2+0.25;u<um+0.3+Math.min(uw-0.8,2.4)/2-0.2;u+=0.5)U.box(u,y+0.3+s*0.6,-id+0.32,0.4,0.3,0.3,pick(GOODS,r));sol(um+0.3-1.2,-id,um+0.3+1.2,-id+0.55,y+2,y-0.1);}
    else if(role==='office'){U.box(um,y,-id+1.2,1.6,0.75,0.8,0x8a6440);U.box(um,y+0.75,-id+1.0,0.6,0.42,0.05,0x24272d);U.box(um,y+0.8,-id+1.03,0.54,0.34,0.01,0x9fe8ff);sol(um-0.8,-id+0.8,um+0.8,-id+1.6,y+0.8,y-0.1);
      U.box(um,y+0.45,-id+2.0,0.5,0.06,0.5,0x2b2d33);U.box(ua+0.35,y,id-1.2,0.6,1.3,0.5,0x8a8f96);sol(ua+0.05,id-1.45,ua+0.65,id-0.95,y+1.3,y-0.1);U.cyl(ub-0.4,y,id-0.6,0.25,0.45,0xb5553a,8,0.2);U.blob(ub-0.4,y+0.4,id-0.6,0.6,0.7,0.6,0x3f8a4a,{seg:7,rings:4});}
    else{const sofa=pick([0x3f6fb0,0x8a4a3a,0x5a7a4a,0x6a5a8a],r);U.box(um,y,id-1.0,Math.min(uw-0.4,2.2),0.45,0.85,sofa);U.box(um,y+0.45,id-0.7,Math.min(uw-0.4,2.2),0.45,0.22,shade(sofa,0.85));sol(um-1.1,id-1.45,um+1.1,id-0.55,y+0.5,y-0.1);seatAt(um,id-1.0,y+0.47,0,-1);
      U.box(um,y,id-2.4,1.0,0.4,0.6,0x8a6440);U.box(um,y,id-2.4,Math.min(uw-0.2,2.8),0.01,1.8,pick([0xb8494a,0x3f7fd9,0xc8a85a],r));
      U.box(um,y,-0.2,1.4,0.5,0.4,0x3e444c);U.box(um,y+0.5,-0.2,1.1,0.65,0.06,0x111114);U.box(um,y+0.56,-0.17,1.0,0.55,0.01,0x2a4a6a);sol(um-0.7,-0.4,um+0.7,0,y+0.55,y-0.1);
      U.box(um,y,-id+1.2,Math.min(uw-0.4,1.6),0.5,2.0,0xf4f1ea);U.box(um,y+0.5,-id+1.2,Math.min(uw-0.5,1.5),0.08,1.9,pick([0xd94141,0x2f8f83,0xf2b33d],r));U.box(um,y,-id+0.25,Math.min(uw-0.4,1.6),1.0,0.12,0x8a6440);
      sol(um-0.8,-id+0.2,um+0.8,-id+2.2,y+0.6,y-0.1);seatAt(um+0.6,-id+1.2,y+0.6,1,0);
      U.box(ua+0.3,y,-id+2.9,0.55,1.9,1.0,0x8a6440);sol(ua,-id+2.4,ua+0.6,-id+3.4,y+1.9,y-0.1);
      U.box(ub-0.3,y,0.6,0.6,0.9,1.4,0xe8e4da);U.box(ub-0.3,y+0.9,0.6,0.62,0.04,1.42,0x55585e);sol(ub-0.6,-0.1,ub,1.3,y+0.95,y-0.1);}}
  // the cellar: floor, ceiling (the shop floor's underside), stone walls, a bulb, and what's kept down there
  if(B.bs){const y=fy(B,-1),yc=B.y0-0.2;flat(C,[-iw,-id,iw,id],y,0x6a625a);flat(C,[ou0,-id,ou1,id],yc,0x5a5048,true);flat(C,[st.u0,st.vB,st.u1,id],yc,0x5a5048,true);
    wall(C,y,yc,0x8a8070);C.box((ou0+ou1)/2,yc-0.25,0,0.12,0.15,0.12,0xffe0a0);hlamp((ou0+ou1)/2,yc-0.5,0,Math.max(B.w,B.d),0.3);
    const ua=ou0+0.4,ub=ou1-0.4,name=B.shop[0];
    if(name==='TAVERN'){for(let v=-id+0.6;v<id-0.8;v+=1.0)for(const u of [ua+0.35,ub-0.35]){C.cyl(u,y,v,0.36,0.95,0x7a5030,10,0.33);for(const hh of [0.15,0.8])C.cyl(u,y+hh,v,0.37,0.05,0x3e444c,10);sol(u-0.37,v-0.37,u+0.37,v+0.37,y+0.95,y-0.1);}}
    else if(name==='BOOKS'){for(let v=-id+0.4;v<id-0.6;v+=1.6){C.box(ua+0.25,y,v,0.5,2.2,1.3,0x6a4a2a);for(let s=0;s<4;s++)for(let k=0;k<9;k++)C.box(ua+0.3,y+0.2+s*0.5,v-0.6+k*0.14+0.07,0.35,0.3+r()*0.1,0.12,pick(GOODS,r));sol(ua,v-0.65,ua+0.5,v+0.65,y+2.2,y-0.1);}
      C.box((ua+ub)/2+0.3,y,id-1.6,1.2,0.75,0.7,0x8a6440);C.box((ua+ub)/2+0.3,y+0.75,id-1.6,0.4,0.05,0.3,0xf4efe3);sol((ua+ub)/2-0.3,id-1.95,(ua+ub)/2+0.9,id-1.25,y+0.8,y-0.1);}
    else for(let v=-id+0.6;v<id-0.6;v+=1.1)if(r()<0.75){const u=r()<0.5?ua+0.35:ub-0.35,h=1+Math.floor(r()*3);for(let k=0;k<h;k++)C.box(u,y+k*0.5,v,0.65,0.48,0.65,shade(0x9a7a50,0.8+r()*0.3));sol(u-0.33,v-0.33,u+0.33,v+0.33,y+h*0.5,y-0.1);}}
  evenLight(U);const grp=new THREE.Group();grp.position.set(B.x,0,B.z);grp.rotation.y=B.h;
  const mU=meshOf(U,propMat,false),mC=meshOf(C,tunMat,false);for(const m of [mU,mC])if(m){m.receiveShadow=false;grp.add(m);}scene.add(grp);
  const S={raised:[],boxes,lamps,seats,built:true,near:(x,z)=>Math.hypot(x-B.x,z-B.z)<40};STRUCTS.push(S);
  return {grp,S,B};}
function upDrop(e){scene.remove(e.grp);e.grp.traverse(o=>{if(o.geometry)o.geometry.dispose();});const i=STRUCTS.indexOf(e.S);if(i>=0)STRUCTS.splice(i,1);}
// every frame: the insides of the building you're in or right by (with stairs), the one before kept a while
function updateUpstairs(){const p=player;if(p.car){for(const e of UP.built.values())if(Math.hypot(p.x-e.B.x,p.z-e.B.z)>45){upDrop(e);UP.built.delete(e.B);}return;}
  const B=shopAt(p.x,p.z,2.5)||null;if(B){shopPlan(B);if(B.st&&!UP.built.has(B))UP.built.set(B,upBuild(B));}
  for(const [K,e] of UP.built)if(K!==B&&(UP.built.size>2||Math.hypot(p.x-K.x,p.z-K.z)>45)){upDrop(e);UP.built.delete(K);}}
// the shops' buildings as one space (js/v2space.js): the shop floor, upstairs and cellars
addSpace({name:'shops',floor:twFloor,down:()=>true,ceil:shopCeil,indoor:(x,z)=>!!shopAt(x,z,0.1),under:twUnder});
export {UP_H,fy,upSurf,upSurfY,upFloor,twUnder,upShell,UP,upBuild,upDrop,updateUpstairs};

/* ---------- interiors: walk into buildings ---------- */
import * as THREE from 'three';
import {$,CH,GREENS,HAIRS,PANTS,SHIRTS,SKINS,clamp,pick,rng,shade} from './util.js';
import {camera,scene,setBloomAmt,setBloomThr,skyMat} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {chunks,groundY,shopKind,streamReady,surfH} from './world.js';
import {DECK,TOWER_TIERS} from './landmarks.js';
import {makePerson} from './people.js';
import {cam,player} from './player.js';
import {carThud} from './audio.js';
import {NL,nlU} from './nightlights.js';
import {focus,nwHere,seaUnder,v2Tile} from './index.js';  // (files loaded later: index.js runs every module in order)
// Doors on buildings are registered by the block generators (k.doors: a spot just outside, the outward direction,
// a kind and a seed). Press E there and the screen fades to an interior: its own small scene, built when you enter
// and thrown away when you leave, so only one interior exists at a time. Each kind of interior is a layout whose
// colours, furniture and mirroring come from the building's seed, so every house is a little different inside but
// the same one looks the same each visit. Special buildings (City Hall) have their own unique interior.
// Interiors sit far from the city (IOX, IOZ), so traffic and pedestrians never react to you while you're inside;
// meanwhile the city keeps running around the door you came in by (focus()).
const IOX=20000,IOZ=20000;
const iScene=new THREE.Scene();iScene.background=new THREE.Color(0x101218);
iScene.fog=new THREE.Fog(0x101218,1e4,2e4);  // (never visible; keeps the same shader variants as outdoors)
{const h=new THREE.HemisphereLight(0xfff4e6,0xc9bfb0,0.8),  // (a light 'ground' colour, so ceilings aren't dark)
 d=new THREE.DirectionalLight(0xfff8ee,0.35);d.position.set(IOX+4,10,IOZ+6);d.target.position.set(IOX,0,IOZ);iScene.add(h,d,d.target);}
const lampMat=new THREE.MeshBasicMaterial({color:0xfff3d6});  // ceiling light fixtures
const winMat=new THREE.MeshBasicMaterial({color:0xbfe3ff});    // windows: show the sky's colour outside
let viewScene=scene;  // what renderFrame draws: the city, or the interior you're in

// a flat face looking down (for ceilings), the mirror of upQuad
function downQuad(G,x0,z0,x1,z1,y,col){G.quad([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],[0,-1,0],col);}

/* the builder every layout uses. All x positions go through fx (the layout may be mirrored), and everything is
   built around (0,0) with the entrance in the front wall at z = +D/2; you come in facing -z. */
function interiorKit(seed){
  const r=rng(seed),fx=r()<0.5?-1:1,G=new GB(),L=new GB(),Wn=new GB(),boxes=[],lights=[],people=[],surfs=[],ceils=[];
  const mx=(a,b)=>[Math.min(a*fx,b*fx),Math.max(a*fx,b*fx)];  // an x range, mirrored
  const K={r,fx,G,boxes,lights,people,surfs,ceils,
    // a box; solid (true, or a top height) also blocks walking and the camera, between its bottom (y) and top
    box(x,y,z,sx,sy,sz,col,solid){x*=fx;G.box(x,y,z,sx,sy,sz,col);if(solid)boxes.push([x-sx/2,z-sz/2,x+sx/2,z+sz/2,solid===true?y+sy:solid,y]);},
    // an upper floor you can walk on: a 0.2 m slab whose top is at y, with a ceiling face underneath
    slab(x0,z0,x1,z1,y,col,ceil=0xf4f1ea){const [a,b]=mx(x0,x1);G.box((a+b)/2,y-0.2,(z0+z1)/2,b-a,0.2,z1-z0,col);downQuad(G,a,z0,b,z1,y-0.2,ceil);surfs.push({x0:a,z0,x1:b,z1,y});},
    // a flight of stairs from (bottom) to (top) along z or x, between two side lines, rising y0 -> y1. The steps are
    // drawn as solid blocks down to y0; walking follows a smooth slope over them (see intFloor)
    stairsZ(x0,x1,zb,zt,y0,y1,col){const n=Math.max(2,Math.round((y1-y0)/0.19)),[a,b]=mx(x0,x1);
      for(let i=0;i<n;i++){const t0=zb+(zt-zb)*i/n,t1=zb+(zt-zb)*(i+1)/n;G.box((a+b)/2,y0,(t0+t1)/2,b-a,(y1-y0)*(i+1)/n,Math.abs(t1-t0),i&1?col:shade(col,0.94));}
      surfs.push({x0:a,z0:Math.min(zb,zt),x1:b,z1:Math.max(zb,zt),ax:'z',b:zb,t:zt,y0,y1,n});},
    stairsX(z0,z1,xb,xt,y0,y1,col){const n=Math.max(2,Math.round((y1-y0)/0.19)),b0=xb*fx,t0=xt*fx;
      for(let i=0;i<n;i++){const p0=b0+(t0-b0)*i/n,p1=b0+(t0-b0)*(i+1)/n;G.box((p0+p1)/2,y0,(z0+z1)/2,Math.abs(p1-p0),(y1-y0)*(i+1)/n,z1-z0,i&1?col:shade(col,0.94));}
      surfs.push({x0:Math.min(b0,t0),z0,x1:Math.max(b0,t0),z1,ax:'x',b:b0,t:t0,y0,y1,n});},
    // a balustrade (a low solid wall you can't fall past) from (x0,z0) to (x1,z1) on the floor at y
    rail(x0,z0,x1,z1,y,col=0xf4f1ea){const x=(x0+x1)/2,z=(z0+z1)/2,sx=Math.max(0.1,Math.abs(x1-x0)),sz=Math.max(0.1,Math.abs(z1-z0));
      K.box(x,y,z,sx,0.95,sz,col,y+1.2);K.box(x,y+0.95,z,sx+0.04,0.07,sz+0.04,0x6b4a2f);},
    floor(x0,z0,x1,z1,col){G.box((x0+x1)/2*fx,-0.1,(z0+z1)/2,Math.abs(x1-x0),0.1,z1-z0,col);},
    ceiling(x0,z0,x1,z1,y,col){const [a,b]=mx(x0,x1);downQuad(G,a,z0,b,z1,y,col);ceils.push([a,z0,b,z1,y]);},  // (the camera stays under it)
    // a wall along x (at z) or along z (at x), standing on the floor at y0, with doorway gaps [from, to, leaf]
    // (2.4 m tall openings). leaf = +1 or -1 adds a door standing open on that side of the wall
    wallX(z,x0,x1,H,col,gaps=[],y0=0){let a=x0;for(const [g0,g1,leaf] of gaps.concat([[x1,x1]])){if(g0-a>0.01)K.box((a+g0)/2,y0,z,g0-a,H,0.25,col,true);
      if(g0<x1){K.box((g0+g1)/2,y0+2.4,z,g1-g0,H-2.4,0.25,col);K.box((g0+g1)/2,y0+2.35,z,g1-g0+0.2,0.07,0.3,0x8a6a4a);
        if(leaf){const w=g1-g0;K.box(g0+0.05,y0,z+leaf*(w/2+0.14),0.06,2.3,w-0.06,0x9c7550,true);K.box(g0+0.16,y0+1,z+leaf*(w-0.1),0.1,0.06,0.06,0xd9b25c);}}a=g1;}},
    wallZ(x,z0,z1,H,col,gaps=[],y0=0){let a=z0;for(const [g0,g1,leaf] of gaps.concat([[z1,z1]])){if(g0-a>0.01)K.box(x,y0,(a+g0)/2,0.25,H,g0-a,col,true);
      if(g0<z1){K.box(x,y0+2.4,(g0+g1)/2,0.25,H-2.4,g1-g0,col);K.box(x,y0+2.35,(g0+g1)/2,0.3,0.07,g1-g0+0.2,0x8a6a4a);
        if(leaf){const w=g1-g0;K.box(x+leaf*(w/2+0.14),y0,g0+0.05,w-0.06,2.3,0.06,0x9c7550,true);K.box(x+leaf*(w-0.1),y0+1,g0+0.16,0.06,0.06,0.1,0xd9b25c);}}a=g1;}},
    // a window pane on the inside of a wall: along x (at z) or along z (at x), showing the sky
    winX(z,x,w,y0,y1){Wn.box(x*fx,y0,z,w,y1-y0,0.3,0);},
    winZ(x,z,w,y0,y1){Wn.box(x*fx,y0,z,0.3,y1-y0,w,0);},
    // a ceiling light: a glowing fixture, and a pool of light on the floor below (the night-light shader)
    glow(x,y,z,sx,sy,sz){L.box(x*fx,y,z,sx,sy,sz,0xffffff);},  // something lit: a sign, a lift's floor display
    light(x,z,y){L.box(x*fx,y-0.06,z,0.9,0.06,0.9,0xffffff);lights.push([x*fx,y-0.2,z]);},
    plant(x,z,s=1,y=0){K.box(x,y,z,0.6*s,0.6*s,0.6*s,0x8a6a4a,true);K.box(x,y+0.6*s,z,0.9*s,0.9*s,0.9*s,pick(GREENS,r));K.box(x,y+1.5*s,z,0.55*s,0.5*s,0.55*s,shade(pick(GREENS,r),1.15));},
    // a person standing still (a shopkeeper, a clerk), facing heading h
    person(x,z,h,y=0){const p=makePerson(pick(SHIRTS,r),pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));scene.remove(p.g);p.g.position.set(x*fx,y,z);p.g.rotation.y=fx<0?-h:h;people.push(p);},
    chairs(x,z,sx,sz,y=0){for(const [a,b] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const cx=x+a*(sx/2+0.45),cz=z+b*(sz/2+0.45);if(a?sz>0.6:sx>0.6)K.box(cx,y,cz,0.5,0.45,0.5,0x6b4a2f,y+0.9);}},
    table(x,z,sx,sz,col,y=0){K.box(x,y,z,sx,0.75,sz,col,true);K.chairs(x,z,sx,sz,y);},
    build(){const g=new THREE.Group();for(const [b,m] of [[G,propMat],[L,lampMat],[Wn,winMat]])if(b.i.length)g.add(new THREE.Mesh(b.build(),m));
      for(const p of people)g.add(p.g);return g;}};
  return K;
}

/* ---- the layouts ---- */
const WALLS=[0xf1ebe1,0xe7eef2,0xf3e6d4,0xe4ecdf,0xf2dede,0xe9e4f0],FLOORS=[0xb48a5e,0x9c7550,0xc9a477,0x8a6b4f,0xd8cbb5],FABRIC=[0x3f6fd9,0x7a4a3a,0x2f8f83,0x6b6f7a,0xb8534a,0xd9a441];
const INTERIORS={
  // a house: a hall, living room, kitchen and a back room downstairs; a two-storey house (door.floors 2) has stairs
  // up to a landing with a reading corner, two bedrooms and a bathroom
  house(K,door){const {r}=K,W=12,D=10,H=3,UY=H+0.2,two=door.floors===2,TOP=two?UY+3:H,wall=pick(WALLS,r),wall2=pick(WALLS,r),flo=pick(FLOORS,r),fab=pick(FABRIC,r);
    K.floor(-W/2,-D/2,W/2,D/2,flo);K.ceiling(-W/2,-D/2,W/2,D/2,TOP,0xf4f1ea);
    K.wallX(D/2,-W/2,W/2,TOP,wall);K.wallX(-D/2,-W/2,W/2,TOP,wall);K.wallZ(-W/2,-D/2,D/2,TOP,wall);K.wallZ(W/2,-D/2,D/2,TOP,wall);
    // downstairs rooms: living room (front left), kitchen (back left), hall (front right), a back room (back right)
    K.wallX(0,-W/2,1,H,wall,[[-0.9,0.2,1]]);K.wallZ(1,-D/2,D/2,H,wall,[[2,3.2,-1],[-1.3,-0.2]]);K.wallX(-1.5,1,W/2,H,wall2,[[2,3,1]]);
    K.box(3,0,D/2-0.16,1.2,2.3,0.08,0x6b4a2f);K.box(3,0.001,D/2-0.9,1.6,0.02,1,0x8a3a2a);  // front door and doormat
    for(const x of [-3.5,-0.5])K.winX(D/2-0.16,x,1.8,1,2.2);K.winZ(-W/2+0.16,-2.5,1.6,1,2.2);K.winZ(-W/2+0.16,2.8,1.6,1,2.2);K.winZ(W/2-0.16,-3.2,1.4,1,2.2);
    // living room: rug, sofa facing the TV, coffee table, bookcase, a plant
    K.box(-3,0.001,2.5,4.4,0.02,3,shade(fab,1.3));
    K.box(-3,0,4,2.8,0.45,0.9,fab,true);K.box(-3,0.45,4.35,2.8,0.5,0.22,shade(fab,0.85));
    K.box(-3,0,2.4,1.3,0.4,0.7,0x6b4a2f,true);K.box(-3.6,0,0.45,2,0.5,0.45,0x3e3a36,true);K.box(-3.6,0.5,0.35,1.5,0.85,0.06,0x15171c);
    K.plant(-5.4,4.4);K.box(-5.6,0,1,0.4,1.9,1.2,0x8a6a4a,true);
    // kitchen: counter with a hob and sink, fridge, table with chairs
    K.box(-3.3,0,-4.6,4.6,0.9,0.6,0xe8e4dc,true);K.box(-3.3,0.9,-4.6,4.6,0.04,0.62,pick([0x3e3a36,0xbfb6a8,0x6b6f7a],r));
    K.box(-4.5,0.94,-4.6,0.6,0.02,0.45,0x222222);K.box(-2.3,0.92,-4.6,0.6,0.04,0.4,0xb8bdc4);
    K.box(-0.4,0,-4.55,0.8,1.9,0.7,0xf1f1f1,true);K.table(-3,-2,1.4,0.9,0x9c7550);
    // hall: coats by the door, a shoe bench
    K.box(1.4,0,4.3,0.35,0.45,1,0x8a6a4a,true);K.box(1.2,1.5,3.9,0.1,0.1,1.2,0x6b4a2f);for(const z of [3.5,3.9,4.3])K.box(1.3,0.9,z,0.25,0.65,0.3,pick(FABRIC,r));
    K.light(-3,2.5,H);K.light(-3,-2.5,H);K.light(2.8,1.5,H);K.light(3.5,-3.2,H);
    if(!two){  // the back room is a bedroom
      K.box(3.5,0,-3.4,1.8,0.45,2.2,0x6b4a2f,true);K.box(3.5,0.45,-3.2,1.75,0.15,1.7,pick(FABRIC,r));K.box(3.5,0.45,-4.2,1.2,0.18,0.45,0xf4f4f0);
      K.box(5.6,0,-2.7,0.6,2,1.6,0x8a6a4a,true);K.box(1.9,0,-4.4,0.5,0.5,0.5,0x8a6a4a,true);K.box(1.9,0.5,-4.4,0.2,0.4,0.2,0xf2c443);
      K.plant(5.3,3.6,0.8);}
    else{
      // the back room is a utility room with a WC; the stairs climb along the hall's side wall
      K.box(2,0,-4.55,0.65,0.85,0.65,0xf1f1f1,true);K.box(2,0.5,-4.21,0.4,0.4,0.02,0x2b2d33);K.box(3,0,-4.55,0.65,0.85,0.65,0xf1f1f1,true);
      K.box(5.3,0,-4.3,0.45,0.42,0.65,0xf4f4f0,true);K.box(5.3,0,-4.7,0.45,0.85,0.2,0xf4f4f0);K.box(5.6,0.85,-2.4,0.45,0.08,0.6,0xf4f4f0);
      K.stairsZ(4.6,5.88,3.5,-1.3,0,UY,shade(flo,0.9));
      // upstairs: the floor (with the stairwell left open), a balustrade round the stairwell
      K.slab(-W/2,-D/2,4.6,D/2,UY,flo);K.slab(4.6,-D/2,W/2,-1.3,UY,flo);K.slab(4.6,3.5,W/2,D/2,UY,flo);
      K.rail(4.6,-1.3,4.6,3.5,UY);K.rail(4.6,3.5,W/2,3.5,UY);
      K.wallZ(1,-D/2,D/2,3,wall2,[[2,3,-1],[-2.6,-1.6,-1]],UY);K.wallX(0,-W/2,1,3,wall2,[],UY);K.wallX(-3,1,W/2,3,0xe7eef2,[[2.2,3.2,1]],UY);
      for(const x of [-3.5,-0.5,2.5])K.winX(D/2-0.16,x,1.6,UY+1,UY+2.2);K.winZ(-W/2+0.16,2.5,1.4,UY+1,UY+2.2);K.winZ(-W/2+0.16,-2.5,1.4,UY+1,UY+2.2);
      // the front bedroom: a double bed, bedside table, wardrobe
      K.box(-4.6,UY,2.5,2.2,0.45,1.8,0x6b4a2f,true);K.box(-4.4,UY+0.45,2.5,1.75,0.15,1.75,pick(FABRIC,r));K.box(-5.5,UY+0.45,2.5,0.45,0.18,1.3,0xf4f4f0);
      K.box(-5.6,UY,4.3,0.5,0.5,0.5,0x8a6a4a,true);K.box(-5.6,UY+0.5,4.3,0.2,0.4,0.2,0xf2c443);K.box(-1.5,UY,4.6,1.6,2,0.6,0x8a6a4a,true);
      // the back bedroom: a single bed, a desk, a toy box and a rug
      K.box(-5.2,UY,-3.6,1,0.45,2,0x8a6a4a,true);K.box(-5.2,UY+0.45,-3.4,0.95,0.14,1.5,pick(FABRIC,r));K.box(-5.2,UY+0.45,-4.35,0.7,0.16,0.4,0xf4f4f0);
      K.box(-1.2,UY,-4.6,1.4,0.75,0.6,0x9c7550,true);K.box(-1.2,UY,-3.9,0.5,0.45,0.5,0x3e3a36,UY+0.9);K.box(-3,UY,-0.5,1,0.5,0.6,pick(FABRIC,r),true);
      K.box(-3,UY+0.002,-2.5,2.2,0.02,1.6,shade(pick(FABRIC,r),1.3));
      // the bathroom: a bath, a toilet and a basin
      K.box(3,UY,-4.5,2.6,0.55,0.85,0xf4f4f0,true);K.box(3,UY+0.5,-4.5,2.3,0.06,0.6,0x9fd0e6);
      K.box(5.4,UY,-3.6,0.45,0.42,0.6,0xf4f4f0,true);K.box(1.6,UY,-4.6,0.55,0.85,0.45,0xf4f4f0,true);K.box(1.6,UY+1.3,-4.84,0.6,0.7,0.04,0xcfe3ef);
      // the landing: a reading corner with an armchair, a bookcase and a plant
      K.box(2,UY,1,0.9,0.45,0.9,fab,true);K.box(1.6,UY+0.45,1,0.2,0.5,0.9,shade(fab,0.85));K.box(2.8,UY,4.6,1.6,1.9,0.4,0x8a6a4a,true);K.plant(1.6,4.3,0.9,UY);
      K.light(-3,2.5,UY+3);K.light(-3,-2.5,UY+3);K.light(3.4,-4,UY+3);K.light(2.6,1,UY+3);}
    return {spawn:[3*K.fx,D/2-1.3],exit:[3*K.fx,D/2-0.5]};},
  // a shop: a grocery, a café or a clothes shop, with someone behind the counter
  shop(K,door){const {r}=K,W=14,D=10,H=3.6,kind=door.shop||shopKind(door.seed),wall=pick(WALLS,r);
    K.floor(-W/2,-D/2,W/2,D/2,pick([0xd8cbb5,0xbfb6a8,0x9c7550,0xe8e4dc],r));K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4f1ea);
    K.wallX(D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall);
    K.box(0,0,D/2-0.16,1.6,2.4,0.08,0x2b2d33);K.box(0,0.001,D/2-0.9,1.8,0.02,1,0x5a5a5a);
    for(const x of [-4.4,4.4])K.winX(D/2-0.16,x,4.2,0.5,2.8);  // big shop windows
    // the counter, a till, and the shopkeeper behind it
    K.box(-3.5,0,-2.6,4.4,1,0.8,pick([0x8a6a4a,0xd9d2c4,0x3e444c],r),true);K.box(-4.6,1,-2.6,0.5,0.35,0.4,0x2b2d33);
    K.person(-3.5,-3.6,Math.PI);
    if(kind==='grocery')for(const x of [1,3.4,5.8]){K.box(x,0,0.2,0.7,1.8,5,0xd9d2c4,true);
      for(let y=0.4;y<1.8;y+=0.45)for(let z=-2;z<=2.2;z+=0.55)K.box(x,y,z,0.75,0.3,0.4,pick([0xe8483c,0xf2b33d,0x3f6fd9,0x7cb85a,0xffffff,0x8a5cd6],r));}
    else if(kind==='cafe'){K.box(-5,1,-2.6,0.6,0.6,0.5,0xb8bdc4);K.box(-3.5,1.6,-4.85,3,1.2,0.06,0x2b2d33);
      for(let y=1.8;y<2.7;y+=0.25)K.box(-3.5,y,-4.8,2.4,0.04,0.02,0xf4f4f0);  // the menu board
      for(const [x,z] of [[1.5,-2.5],[4.5,-2.5],[1.5,1.2],[4.5,1.2],[-3,2]])K.table(x,z,0.9,0.9,0x6b4a2f);}
    else{for(const x of [0.8,3.4,6]){K.box(x,1.6,0,0.05,0.05,4.5,0x9aa1aa);K.box(x,0,0,0.5,0.05,4.6,0x9aa1aa,1.7);
      for(let z=-2;z<=2;z+=0.5)K.box(x,0.6,z,0.12,1,0.45,pick(SHIRTS,r));}
      K.box(-6.8,0,1,0.08,2,1.2,0xcfe3ef);}  // a mirror
    K.plant(-6.3,4.2,0.9);for(const x of [-4,0,4])for(const z of [-2.5,2])K.light(x,z,H);
    // the storeroom through the staff door at the back: shelves of boxes, crates, a desk with a computer
    K.wallX(-D/2,-W/2,W/2,H,wall,[[4,5,-1]]);K.glow(4.5,2.6,-D/2+0.15,0.9,0.2,0.04);
    K.floor(-W/2,-D/2-4,W/2,-D/2,0x9aa1aa);K.ceiling(-W/2,-D/2-4,W/2,-D/2,H,0xe8e4dc);
    K.wallX(-D/2-4,-W/2,W/2,H,0xd9d2c4);K.wallZ(-W/2,-D/2-4,-D/2,H,0xd9d2c4);K.wallZ(W/2,-D/2-4,-D/2,H,0xd9d2c4);
    for(const x of [-5,-1.5]){K.box(x,0,-D/2-3.6,3,2.4,0.6,0x9aa1aa,true);for(let y=0.2;y<2.3;y+=0.55)for(let t=-1.2;t<=1.2;t+=0.6)K.box(x+t,y,-D/2-3.6,0.5,0.4,0.5,0xc9a877);}
    for(const [x,z,n] of [[2.5,-D/2-3.2,3],[3.3,-D/2-3.3,2],[-6.2,-D/2-1.2,2]])for(let i=0;i<n;i++)K.box(x,i*0.6,z,0.75,0.58,0.75,i&1?0xb08f5f:0xc9a877,i?false:n*0.6);
    K.box(6,0,-D/2-2.5,1,0.75,1.6,0x8a6a4a,true);K.box(6.1,0.75,-D/2-2.5,0.06,0.45,0.7,0x15171c);K.box(5.2,0,-D/2-2.5,0.5,0.45,0.5,0x3e3a36,0.9);
    K.light(-2,-D/2-2,H);K.light(4,-D/2-2,H);
    return {spawn:[0,D/2-1.3],exit:[0,D/2-0.5]};},
  // an office lobby: reception desk, lifts, a waiting area, columns and plants
  office(K,door){const {r}=K,W=18,D=14,H=4.5,wall=pick([0xe7eef2,0xf1ebe1,0xdfe3e8],r),flo=pick([0xd8d4cc,0xc4c8cf,0xe8e4dc],r);
    K.floor(-W/2,-D/2,W/2,D/2,flo);K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4f4f0);
    K.wallX(D/2,-W/2,W/2,H,wall);K.wallX(-D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall,[[0.6,1.8,1]]);
    // a meeting room through the side door: a long table with chairs, a screen, a window and a plant
    K.floor(W/2,-4,W/2+7,6,0x6b6f7a);K.ceiling(W/2,-4,W/2+7,6,3.2,0xf4f4f0);
    K.wallX(-4,W/2,W/2+7,3.2,0xe7eef2);K.wallX(6,W/2,W/2+7,3.2,0xe7eef2);K.wallZ(W/2+7,-4,6,3.2,0xe7eef2);K.winZ(W/2+6.84,1,5,0.8,2.6);
    K.box(W/2+3.5,0,1,1.4,0.75,5,0xd9d2c4,true);for(let z=-1;z<=3;z+=1)for(const s of [-1,1])K.box(W/2+3.5+s*1.05,0,z,0.5,0.45,0.5,0x2b2d33,0.9);
    K.box(W/2+3.5,1,-3.85,2.6,1.4,0.06,0x15171c);K.plant(W/2+6.3,5.3,0.9);K.light(W/2+3.5,-1,3.2);K.light(W/2+3.5,3,3.2);
    K.box(0,0,D/2-0.16,2.4,2.8,0.08,0x2b2d33);K.box(0,0.001,D/2-1,3,0.02,1.4,0x3e444c);
    for(const x of [-6,6])K.winX(D/2-0.16,x,4.5,0.4,3.8);K.winZ(-W/2+0.16,0,6,0.4,3.8);
    K.box(0,0.001,0,8,0.02,6,shade(flo,0.85));  // a stone inlay in the middle
    K.box(0,0,-3.2,5,1.1,1,0x3e444c,true);K.box(0,1.1,-3.2,5.2,0.06,1.1,0xd9d2c4);K.person(0,-4.1,Math.PI);
    for(const x of [-3.5,3.5]){K.box(x,0,-D/2+0.2,2,2.8,0.12,0xb8bdc4);K.box(x,0,-D/2+0.26,0.04,2.8,0.04,0x6b6f7a);K.box(x+1.4,1.2,-D/2+0.2,0.25,0.4,0.1,0x2b2d33);}  // lifts
    for(const [x,z] of [[-5,-1],[5,-1],[-5,3.5],[5,3.5]])K.box(x,0,z,0.8,H,0.8,shade(wall,0.92),true);  // columns
    K.box(-7,0,2,0.9,0.45,3,pick(FABRIC,r),true);K.box(-7.3,0.45,2,0.25,0.5,3,0x3e3a36);K.box(-5.8,0,2,0.8,0.35,0.8,0x6b4a2f,true);
    for(const [x,z] of [[-8.2,-6.2],[8.2,-6.2],[8.2,6],[-8.2,6]])K.plant(x,z,1.2);
    for(const x of [-5,0,5])for(const z of [-3,3])K.light(x,z,H);
    const lifts=door.roof?{lift:[3.5*K.fx,-D/2+1.4],liftSpawn:[3.5*K.fx,-D/2+2.4]}:{};  // the lifts go up to the roof
    return Object.assign({spawn:[0,D/2-1.3],exit:[0,D/2-0.5]},lifts);},
  // an apartment block: an entrance hall with mailboxes and a lift, stairs up to a landing with neighbours' doors,
  // and one flat whose door is open
  apartment(K){const {r}=K,W=10,D=10,H=3.2,UY=H+0.2,TOP=UY+3,wall=pick(WALLS,r),flo=pick([0xbfb6a8,0x9c7550,0xd8cbb5],r);
    K.floor(-W/2,-D/2,W/2,D/2,flo);K.ceiling(-W/2,-D/2,W/2,D/2,TOP,0xf4f1ea);
    K.wallX(D/2,-W/2,W/2,TOP,wall);K.wallX(-D/2,-W/2,W/2,TOP,wall);K.wallZ(-W/2,-D/2,D/2,TOP,wall);K.wallZ(W/2,-D/2,D/2,TOP,wall);
    K.box(-2,0,D/2-0.16,1.2,2.3,0.08,0x6b4a2f);K.box(-2,0.001,D/2-0.9,1.4,0.02,0.9,0x5a5a5a);K.winX(D/2-0.16,2,2,1,2.3);
    for(let y=0;y<3;y++)for(let i=0;i<5;i++)K.box(-W/2+0.2,1+y*0.35,-1+i*0.45,0.25,0.3,0.4,0xb8bdc4,i===0&&y===0?1.1:false);  // mailboxes
    K.box(-W/2+0.2,0,0,0.25,1,2.4,0x9aa1aa,true);
    K.box(1,0,-D/2+0.2,1.8,2.4,0.12,0xb8bdc4);K.box(1,0,-D/2+0.27,0.03,2.4,0.03,0x6b6f7a);K.box(2.1,1.1,-D/2+0.22,0.18,0.3,0.06,0x2b2d33);  // the lift
    K.box(0,0,3.8,1.6,0.45,0.5,0x8a6a4a,true);K.plant(-4.2,4.2,0.8);K.box(-W/2+0.18,1.2,3,0.04,0.9,1.2,0xe8e4dc);  // bench, plant, notice board
    // the stairs along the right wall, up to the landing; the floor above has the stairwell left open
    K.stairsZ(3.2,4.88,2.6,-2.4,0,UY,0xa89f90);
    K.slab(-W/2,-D/2,3.2,D/2,UY,flo);K.slab(3.2,-D/2,W/2,-2.4,UY,flo);K.slab(3.2,2.6,W/2,D/2,UY,flo);
    K.rail(3.2,-2.4,3.2,2.6,UY);K.rail(3.2,2.6,W/2,2.6,UY);
    // the landing: neighbours' doors (closed, with numbers), a window, and a flat with its door open
    K.wallZ(-1,-D/2,D/2,3,wall,[[1,2,-1]],UY);
    K.box(1.2,UY,-D/2+0.16,1.1,2.3,0.08,0x6b4a2f);K.box(1.6,UY+1.9,-D/2+0.2,0.2,0.2,0.02,0xd9b25c);
    K.box(1.2,UY,D/2-0.16,1.1,2.3,0.08,0x7a4a3a);K.box(1.6,UY+1.9,D/2-0.2,0.2,0.2,0.02,0xd9b25c);K.winZ(W/2-0.16,3.8,1.4,UY+1,UY+2.3);
    // the open flat: a bed, a sofa, a little kitchen and a window
    K.box(-4,UY,-3.6,1.6,0.45,2,0x6b4a2f,true);K.box(-4,UY+0.45,-3.4,1.55,0.14,1.5,pick(FABRIC,r));K.box(-4,UY+0.45,-4.4,1.1,0.16,0.4,0xf4f4f0);
    K.box(-4.5,UY,1.5,0.8,0.45,2,pick(FABRIC,r),true);K.box(-4.8,UY+0.45,1.5,0.2,0.45,2,0x3e3a36);
    K.box(-3,UY,4.6,2.6,0.9,0.6,0xe8e4dc,true);K.box(-3,UY+0.9,4.6,2.6,0.04,0.62,0x3e3a36);K.winZ(-W/2+0.16,-1,1.6,UY+1,UY+2.3);
    K.light(-1,-2,H);K.light(-1,2.5,H);K.light(2,0,H);K.light(-3,-2,TOP);K.light(-3,2.5,TOP);K.light(1.5,-3,TOP);K.light(1.5,2.5,TOP);
    return {spawn:[-2*K.fx,D/2-1.3],exit:[-2*K.fx,D/2-0.5]};},
  // City Hall: a grand hall with a chequered floor, two rows of columns, the city seal and a clerk's desk; twin
  // staircases up to the council gallery at the back; the mayor's office and the records room through side doors
  cityhall(K){const W=24,D=36,H=9,GY=4.5,STONE=0xefe6d6,TRIM=0xd9cfbd;
    for(let i=-6;i<6;i++)for(let j=-9;j<9;j++)K.box(i*2+1,-0.1,j*2+1,2,0.1,2,(i+j)&1?0xe8e2d6:0x3e3a36);
    K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4efe4);
    K.wallX(D/2,-W/2,W/2,H,STONE);K.wallX(-D/2,-W/2,W/2,H,STONE);K.wallZ(-W/2,-D/2,D/2,H,STONE,[[2.4,3.6,-1]]);K.wallZ(W/2,-D/2,D/2,H,STONE,[[2.4,3.6,1]]);
    K.box(0,0,D/2-0.16,3,4.2,0.1,0x6b4a2f);K.box(0,4.2,D/2-0.16,3.6,0.3,0.12,TRIM);K.box(0,0.001,D/2-1.3,4,0.02,2,0x8a2a2a);
    K.box(0,0.001,0,3,0.02,26,0x8a2a2a);  // a red carpet up the middle
    for(const x of [-7,7])for(let z=-14;z<=14;z+=7){K.box(x,0,z,1.4,0.4,1.4,TRIM,true);K.box(x,0.4,z,1,H-1,1,0xf6f1e8,true);K.box(x,H-0.6,z,1.4,0.6,1.4,TRIM);}
    for(const x of [-11.84,11.84])for(const z of [-12,-6,12])K.winZ(x,z,2.4,2.5,7);
    // the city seal on the floor, benches along the sides
    for(const [s,c] of [[5,0xd9b25c],[4,0x3e3a36],[2.6,0xd9b25c]])K.box(0,0.002+s*0.0005,4,s,0.02,s,c);
    for(const x of [-10.6,10.6])for(const z of [8,14])K.box(x,0,z,0.8,0.45,3,0x6b4a2f,true);
    // twin staircases along the side walls, up to the gallery that spans the back of the hall
    for(const s of [-1,1])K.stairsZ(s*9.6,s*11.88,-1,-10,0,GY,0xe4ddd0);
    for(const s of [-1,1])for(let z=-9.5;z<-1;z+=1.1)K.box(s*9.6,(-1-z)/9*GY,z,0.12,0.9,0.12,0x6b4a2f);  // posts up the stairs' open side
    K.slab(-W/2,-D/2,W/2,-10,GY,0x9c7550,0xf4efe4);K.rail(-9.6,-10,9.6,-10,GY,STONE);
    // under the gallery: the clerk's desk with flags
    K.box(0,0,-13,8,1.2,1.4,0x6b4a2f,true);K.box(0,1.2,-13,8.2,0.08,1.5,TRIM);K.person(0,-14.3,Math.PI);
    for(const [x,c] of [[-5,0x3f6fd9],[5,0xf2b33d]]){K.box(x,0,-16,0.15,3.6,0.15,0xdddddd,true);K.box(x+0.6,2.3,-16,1.2,1.1,0.04,c);}
    for(const x of [-4,4])K.light(x,-14,GY-0.2);
    // the council gallery: the speaker's desk under the portrait, a crescent of councillors' desks, flags
    K.box(0,GY,-16.8,3,1.1,1,0x5a3a2e,true);K.box(0,GY+1.1,-16.8,3.2,0.06,1.1,TRIM);K.person(0,-17.6,Math.PI,GY);
    K.box(0,GY+1.4,-17.8,3.2,3.4,0.1,0xd9b25c);K.box(0,GY+1.6,-17.75,2.8,3,0.06,0x3e5a7a);
    for(const [x,c] of [[-3,0x3f6fd9],[3,0xf2b33d]]){K.box(x,GY,-17.2,0.12,3.4,0.12,0xdddddd,true);K.box(x+0.55,GY+2.2,-17.2,1.1,1,0.04,c);}
    for(let i=-3;i<=3;i++){const a=i*0.4,x=Math.sin(a)*6.2,z=-17+Math.cos(a)*5.2;K.box(x,GY,z,1.4,0.75,0.6,0x6b4a2f,true);K.box(x,GY,z+0.75,0.5,0.45,0.5,0x8a2a2a,GY+0.9);
      if(i%2===0)K.person(x,z+0.75,0,GY);}
    K.box(0,GY+0.002,-14,12,0.02,6,0x8a2a2a);
    // the mayor's office (one side): a big desk, the mayor, bookshelves, a sofa, a flag
    K.floor(12,-3,20,9,0x8a6b4f);K.ceiling(12,-3,20,9,GY,0xf4efe4);
    K.wallX(-3,12,20,GY,0xe9e1cf);K.wallX(9,12,20,GY,0xe9e1cf);K.wallZ(20,-3,9,GY,0xe9e1cf);K.winZ(19.84,3,3,1,3.6);
    K.box(16.5,0,3,1.1,0.8,2.6,0x5a3a2e,true);K.box(16.5,0.8,3,1.2,0.05,2.7,0x3e3a36);K.box(17.7,0,3,0.6,0.5,0.6,0x2b2d33,1);K.person(18.2,3,Math.PI/2);
    for(let x=13;x<=19;x+=1.5)K.box(x,0,-2.6,1.4,2.6,0.5,0x6b4a2f,true);for(let x=13;x<=19;x+=1.5)for(let y=0.4;y<2.5;y+=0.55)K.box(x,y,-2.33,1.2,0.4,0.05,pick(FABRIC,K.r));
    K.box(14,0,7.8,2.6,0.45,0.9,0x8a2a2a,true);K.box(14,0.45,8.3,2.6,0.5,0.2,0x6b2020);K.box(14,0,6.4,1.2,0.4,0.7,0x6b4a2f,true);
    K.box(19,0,-0.6,0.12,3,0.12,0xdddddd,true);K.box(19,1.8,-0.05,0.04,1,1.1,0x3f6fd9);K.plant(19.2,8.2);K.box(16,0.002,3,5,0.02,4,0x3e5a7a);
    K.light(16,3,GY);K.light(16,7,GY);
    // the records room (other side): shelves of files, a counter and a clerk
    K.floor(-20,-3,-12,9,0xbfb6a8);K.ceiling(-20,-3,-12,9,GY,0xf4efe4);
    K.wallX(-3,-20,-12,GY,0xe4ecdf);K.wallX(9,-20,-12,GY,0xe4ecdf);K.wallZ(-20,-3,9,GY,0xe4ecdf);K.winZ(-19.84,7,2,1,3.6);
    for(const x of [-15,-17.5])K.box(x,0,0,0.6,2.4,5,0x9aa1aa,true);K.box(-19.6,0,1,0.6,2.4,6,0x9aa1aa,true);
    for(const x of [-15,-17.5,-19.6])for(let y=0.3;y<2.3;y+=0.5)for(let z=-2;z<=2.6;z+=0.55)K.box(x+(x<-19?0.3:0),y,z,0.65,0.35,0.4,pick([0xd9c9a0,0xc9b48a,0xe8dcc0,0x8fa9c4],K.r));
    K.box(-14,0,6.5,0.8,1.05,3,0x6b4a2f,true);K.person(-15,6.5,-Math.PI/2);K.box(-17,0,7.5,1.2,0.75,0.8,0x9c7550,true);
    K.light(-16,1,GY);K.light(-16,6,GY);
    for(const z of [-14,-6,0,7,14])K.light(0,z,H);for(const x of [-10,10])for(const z of [-14,10])K.light(x,z,H);
    return {spawn:[0,D/2-1.6],exit:[0,D/2-0.6]};},
  // your home: a flat with a living room, an open kitchen and a bedroom; E by the bed sleeps and saves the game
  home(K){const W=14,D=11,H=3,wall=0xf1ebe1,flo=0xb48a5e,fab=0x2f8f83;
    K.floor(-W/2,-D/2,W/2,D/2,flo);K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4f1ea);
    K.wallX(D/2,-W/2,W/2,H,wall);K.wallX(-D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall);
    K.wallZ(-1,-D/2,0,H,0xe7eef2);K.wallX(0,-1,W/2,H,0xe7eef2,[[1.5,2.7]]);  // the bedroom, with a doorway
    K.box(-4.5,0,D/2-0.16,1.2,2.3,0.08,0x3f6fd9);K.box(-4.5,0.001,D/2-0.9,1.6,0.02,1,0x8a3a2a);  // the blue front door and mat
    K.winX(D/2-0.16,1,2.4,0.9,2.3);K.winX(D/2-0.16,4.6,2.4,0.9,2.3);K.winZ(W/2-0.16,-2.8,1.8,1,2.3);K.winZ(-W/2+0.16,2.6,1.6,1,2.3);
    // living room: rug, a sofa facing the TV, coffee table, bookcase, a plant and a picture
    K.box(4.2,0.001,2.6,3.6,0.02,3,0xd9a441);
    K.box(2.4,0,2.6,0.9,0.45,2.6,fab,true);K.box(2.05,0.45,2.6,0.22,0.5,2.6,shade(fab,0.85));
    K.box(4,0,2.6,0.7,0.4,1.2,0x6b4a2f,true);K.box(6.6,0,2.6,0.45,0.5,2,0x3e3a36,true);K.box(6.75,0.5,2.6,0.06,0.85,1.5,0x15171c);
    K.box(-1.6,0,D/2-0.4,1.4,1.9,0.4,0x8a6a4a,true);for(let y=0.4;y<1.8;y+=0.45)K.box(-1.6,y,D/2-0.45,1.2,0.3,0.3,pick(FABRIC,K.r));
    K.plant(6.3,4.9);K.box(-W/2+0.15,1.2,0.8,0.05,0.8,1.2,0xd9b25c);K.box(-W/2+0.18,1.28,0.8,0.04,0.64,1.04,0x3e5a7a);
    // kitchen: counter with a hob and sink, fridge, and a table for two
    K.box(-4,0,-D/2+0.35,5,0.9,0.6,0xe8e4dc,true);K.box(-4,0.9,-D/2+0.35,5,0.04,0.62,0x3e3a36);
    K.box(-5.4,0.94,-D/2+0.35,0.6,0.02,0.45,0x222222);K.box(-2.8,0.92,-D/2+0.35,0.6,0.04,0.4,0xb8bdc4);
    K.box(-W/2+0.45,0,-2.2,0.7,1.9,0.8,0xf1f1f1,true);K.table(-4,-2.2,1.2,0.9,0x9c7550);
    // bedroom: your bed (with a pillow and blanket), bedside tables and lamps, a wardrobe and a desk with a computer
    K.box(3.8,0,-4.2,2,0.45,2.2,0x6b4a2f,true);K.box(3.8,0.45,-3.9,1.95,0.16,1.6,0x3f6fd9);K.box(3.8,0.45,-4.9,1.5,0.18,0.5,0xf4f4f0);
    K.box(3.8,0,-D/2+0.15,2.2,1.1,0.1,0x6b4a2f);
    for(const x of [2.3,5.3]){K.box(x,0,-4.9,0.5,0.5,0.5,0x8a6a4a,true);K.box(x,0.5,-4.9,0.2,0.35,0.2,0xf2c443);}
    K.box(W/2-0.4,0,-1.1,0.6,2,1.6,0x8a6a4a,true);
    K.box(-0.25,0,-4,0.6,0.75,1.4,0x9c7550,true);K.box(-0.4,0.75,-4,0.06,0.45,0.7,0x15171c);K.box(0.35,0,-4,0.5,0.45,0.5,0x3e3a36,0.9);
    K.light(-4,2.5,H);K.light(4,2.6,H);K.light(-4,-2.5,H);K.light(3.5,-2.6,H);
    return {spawn:[-4.5*K.fx,D/2-1.3],exit:[-4.5*K.fx,D/2-0.5],bed:[3.8*K.fx,-2.4]};},
  // Pocket Tower's lobby: marble and gold, a scale model of the tower, reception, and four lifts up to the deck
  pockettower(K){const W=28,D=20,H=9.5,STONE=0xefe6d6,GOLD=0xd9b25c;
    for(let i=-7;i<7;i++)for(let j=-5;j<5;j++)K.box(i*2+1,-0.1,j*2+1,2,0.1,2,(i+j)&1?0xe4ddd0:0xd2c9b9);
    K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4efe4);
    K.wallX(D/2,-W/2,W/2,H,STONE);K.wallX(-D/2,-W/2,W/2,H,0x3e444c);K.wallZ(-W/2,-D/2,D/2,H,STONE);K.wallZ(W/2,-D/2,D/2,H,STONE);
    for(const z of [D/2-0.14,-D/2+0.14])K.box(0,6.2,z,W,0.3,0.05,GOLD);for(const x of [-W/2+0.14,W/2-0.14])K.box(x,6.2,0,0.05,0.3,D,GOLD);  // a gold band
    K.box(0,0,D/2-0.16,3.2,3,0.08,0x2b3340);K.box(0,0.001,D/2-1.2,4,0.02,1.6,0x3e444c);
    for(const x of [-8.5,8.5])K.winX(D/2-0.16,x,9,0.4,6);
    // the lifts: four gold doors in the dark back wall, each with a lit floor display, and a sign above
    for(const x of [-6,-2,2,6]){K.box(x,0,-D/2+0.2,2.2,3,0.12,GOLD);K.box(x,0,-D/2+0.27,0.04,3,0.04,0xa8893f);K.glow(x,3.3,-D/2+0.24,0.9,0.28,0.04);
      K.box(x+1.5,1.1,-D/2+0.22,0.2,0.4,0.08,0x2b2d33);}
    K.glow(0,4.6,-D/2+0.24,6,0.6,0.04);K.box(0,4.5,-D/2+0.2,6.4,0.8,0.04,0x24272d);
    K.box(0,0.001,-D/2+2.2,15,0.02,3,0x24272d);  // a dark rug in front of the lifts
    K.box(-7.5,0,-D/2+1.6,0.5,1,0.5,0x6b6f7a,true);K.person(-7.5,-D/2+2.6,0.4);  // a guard by the lifts
    // a scale model of the tower on a plinth, in the middle
    K.box(0,0,0,3,0.9,3,0x3e3a36,true);K.box(0,0.9,0,3.1,0.06,3.1,GOLD);let y=0.96;
    for(const [w,f,c] of TOWER_TIERS){const h=f*3.5/30;K.box(0,y,0,w/30,h,w/30,c);y+=h;K.box(0,y,0,w/30+0.03,0.03,w/30+0.03,GOLD);y+=0.02;}
    K.box(0,y,0,0.65,0.04,0.65,0x9fc3d8);K.box(0,y+0.04,0,0.27,0.13,0.27,GOLD);K.box(0,y+0.17,0,0.03,0.7,0.03,0xd0d4da);
    // reception on one side, a waiting area on the other, planters in the corners
    K.box(-9.5,0,1,1.2,1.1,6,0x3e444c,true);K.box(-9.5,1.1,1,1.3,0.06,6.2,GOLD);K.person(-11,1,-Math.PI/2);K.glow(-13.8,3.6,1,0.04,0.5,3);
    for(const z of [-1,3]){K.box(10.5,0,z,1,0.45,2.6,0x7a4a3a,true);K.box(10.9,0.45,z,0.25,0.5,2.6,0x5a3a2e);}K.box(9,0,1,0.9,0.4,1.2,0x24272d,true);
    for(const [x,z] of [[-12.6,-8.6],[12.6,-8.6],[12.6,8.6],[-12.6,8.6]])K.plant(x,z,1.3);
    for(const x of [-9,-3,3,9])for(const z of [-5,0.5,6])K.light(x,z,H);
    return {spawn:[0,D/2-1.6],exit:[0,D/2-0.6],lift:[0,-D/2+1.5],liftSpawn:[0,-D/2+2.6]};},
  // Rivermeet Castle's keep (js/castle.js): its great hall. Flagstones, two rows of columns, long feasting tables,
  // a red carpet up to the throne on its dais, banners, fireplaces, armour and shields, a gallery along one side up a
  // flight of stairs, guards. A doorway by the dais leads to the tower stairs up to the roof (lift: door.roof)
  keep(K){const W=34,D=60,H=16,GY=6,STONE=0xd6ccb8,DARK=0x8f8470,WOOD=0x6b4a2f,RED=0x8a2a2a,GOLD=0xd9b25c;
    for(let i=-4;i<4;i++)for(let j=-7;j<8;j++)K.box(i*4+2,-0.1,j*4,4,0.1,4,(i+j)&1?0xbdb3a1:0xa89e8c);
    K.ceiling(-W/2,-D/2,W/2,D/2,H,0x5a4030);for(let z=-27;z<=27;z+=6)K.box(0,H-0.7,z,W,0.7,0.6,0x4a3424);
    K.wallX(D/2,-W/2,W/2,H,STONE);K.wallX(-D/2,-W/2,W/2,H,STONE);K.wallZ(-W/2,-D/2,D/2,H,STONE,[[-26.2,-24.2,1]]);K.wallZ(W/2,-D/2,D/2,H,STONE);
    K.box(0,0,D/2-0.16,5,7,0.1,0x3a3328);  // the great door
    for(const x of [-16.84,16.84])for(const z of [-18,-6,6,18])K.winZ(x,z,2.2,7,13);
    // the columns, the carpet, the feasting tables with benches and candles
    for(const x of [-8,8])for(let z=-20;z<=20;z+=8){K.box(x,0,z,1.8,0.6,1.8,DARK,true);K.box(x,0.6,z,1.3,H-1.6,1.3,STONE,true);K.box(x,H-1,z,1.8,0.6,1.8,DARK);}
    K.box(0,0.001,3,4,0.02,50,RED);for(const x of [-2.1,2.1])K.box(x,0.003,3,0.15,0.02,50,GOLD);
    for(const x of [12.6,-12.6]){K.box(x,0,0,1.8,0.8,34,WOOD,true);K.box(x,0.8,0,2,0.08,34.2,0x5a3a2e);for(const s of [-1,1])K.box(x+s*1.6,0,0,0.6,0.45,34,WOOD,true);
      for(let z=-15;z<=15;z+=3){K.box(x,0.88,z,0.5,0.04,0.5,GOLD);K.box(x+0.4,0.88,z+1.2,0.12,0.4,0.12,0xf4f1ea);}}
    // the dais and the throne, banners behind it, the king and his guards
    K.slab(-10,-D/2,10,-21,0.45,RED,0x5a4030);K.box(0,0.45,-27,2.4,1.1,1.8,GOLD,true);K.box(0,1.55,-27.8,2.4,2.6,0.4,RED);K.box(0,4.1,-27.8,1.4,0.6,0.3,GOLD);
    for(const s of [-1,1])K.box(s*1.3,1.55,-27,0.3,0.6,1.6,GOLD);K.person(0,-26.2,Math.PI,0.45);
    for(const [x,c] of [[-7,RED],[-3.5,GOLD],[3.5,GOLD],[7,RED]]){K.box(x,4,-D/2+0.2,2.4,9,0.1,c);K.box(x,13.1,-D/2+0.25,2.8,0.2,0.2,WOOD);}
    for(const x of [-4,4])K.person(x,-22,Math.PI);for(const x of [-4,4])K.person(x,D/2-3,Math.PI);
    // fireplaces either side, armour and shields along the walls
    for(const s of [-1,1]){const x=s*(W/2-0.8);K.box(x,0,-4,1.4,3.4,5,DARK,true);K.box(x-s*0.1,0.2,-4,1.3,1.6,3.4,0x2a2420);K.box(x-s*0.2,0.2,-4,1,0.8,2.6,0xff8a30);K.glow(x-s*0.3,0.3,-4,0.6,0.5,2);K.box(x,3.4,-4,1.6,0.3,5.4,DARK);}
    for(let z=-17;z<=19;z+=6)if(Math.abs(z+4)>4){const x=(W/2-1.2);K.box(x,0,z,0.8,0.3,0.8,DARK,true);K.box(x,0.3,z,0.5,1.3,0.4,0x9aa1aa);K.box(x,1.6,z,0.4,0.4,0.4,0xb8bec6);
      K.box(W/2-0.2,4.5,z+3,0.1,1.6,1.3,[RED,0x2f6fd8,GOLD][((z+17)/6)%3|0]);}
    // the gallery along the other side, up a flight of stairs by the door, with a balustrade
    K.stairsZ(-W/2+0.2,-W/2+3,27,19,0,GY,DARK);K.slab(-W/2,-D/2,-11,19,GY,0x8a7a62,0x5a4030);K.rail(-11,-D/2,-11,19,GY,DARK);K.rail(-14,19,-11,19,GY,DARK);
    for(let z=-26;z<=14;z+=8){K.box(-16.2,GY,z,1.2,0.9,2.4,WOOD,true);K.box(-W/2+0.2,GY+2.5,z,0.1,2.2,1.6,[RED,GOLD][(z/8&1)]);}
    for(let z=-24;z<=24;z+=12)for(const x of [0,-8,8])K.light(x,z,H-0.8);
    // the tower stairs: through the doorway by the dais
    K.box(-W/2-1.6,0,-25.2,3,H,4,DARK);K.box(-W/2-0.3,0,-25.2,0.1,2.4,2,0x2a2420);
    return {spawn:[0,D/2-1.6],exit:[0,D/2-0.6],lift:[(-W/2+0.9)*K.fx,-25.2],liftSpawn:[(-W/2+2)*K.fx,-25.2]};}};

/* ---- floors and stairs: where you stand indoors ---- */
// (surfH, the height of a walkable surface at a point, is in js/world.js: outdoor raised areas use it too)
// the floor under someone whose feet are at y: the highest surface at most a step (0.5 m) above them (ground is 0)
function intFloor(ins,x,z,y){let g=0;for(const f of ins.surfs){const h=surfH(f,x,z);if(h!==null&&h<=y+0.5&&h>g)g=h;}return g;}
// a surface too high to step onto but too low to walk under (the side of the stairs, the edge of an upper floor) blocks you
function intBlocked(ins,x,z,y){for(const f of ins.surfs){const h=surfH(f,x,z);
  if(h!==null&&h>y+0.5&&(f.ax?f.y0<y+0.5:h<y+2))return true;}return false;}  // (you can't walk under stairs: they're solid blocks)
// the lowest ceiling above someone at height y at (x,z): a room's ceiling or the underside of an upper floor
function intCeil(ins,x,z,y){let c=Infinity;for(const f of ins.ceils)if(f[4]>y+1&&x>=f[0]&&x<=f[2]&&z>=f[1]&&z<=f[3])c=Math.min(c,f[4]);for(const f of ins.surfs)if(!f.ax&&f.y-0.2>y+1&&x>=f.x0&&x<=f.x1&&z>=f.z0&&z<=f.z1)c=Math.min(c,f.y-0.2);return c===Infinity?ins.ceil:c;}
// the solid boxes that matter at height y (things standing on your floor, not on the one above or below)
const _ib=[];
function intBoxes(ins,y){_ib.length=0;for(const b of ins.boxes)if(b[4]>y+0.35&&b[5]<y+1.7)_ib.push(b);return _ib;}

/* ---- going in and out ---- */
let curInt=null;  // the interior you're in: its group, collision boxes, lights and exit, and the door you came in by
function nearDoor(x,z,rad=1.6){
  let best=null,bd=rad;const cx=Math.floor(x/CH),cz=Math.floor(z/CH);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ch=chunks.get((cx+i)+','+(cz+j));if(ch)for(const d of ch.doors){const dd=Math.hypot(d.x-x,d.z-z);if(dd<bd){bd=dd;best=d;}}}
  return best;
}
const fadeEl=$('fade');let fading=false,fadeDark=false;  // (fadeDark: the screen is fully black, so main.js skips drawing)
// fade to black, do the swap, fade back in
// fade out, do fn (a jump somewhere, getting on or off something), and fade back in once the blocks round where you
// are now are built (streamReady in js/world.js: they load quickly while it's dark), or after 3 s at most
function fadeSwap(fn){if(fading)return;fading=true;fadeEl.classList.add('on');setTimeout(()=>{fn();fadeDark=true;const t0=performance.now();let n=0;
  const wait=()=>{if(++n>3&&(streamReady(focus())||performance.now()-t0>3000)){fadeDark=false;fadeEl.classList.remove('on');setTimeout(()=>{fading=false;},350);}else requestAnimationFrame(wait);};
  requestAnimationFrame(wait);},380);}
function enterInterior(door,byLift){
  fadeSwap(()=>{
    const K=interiorKit(door.seed),info=INTERIORS[door.kind==='shop'&&door.old&&INTERIORS.oldshop?'oldshop':door.kind](K,door),g=K.build();  // (a town's old shop: js/oldshops.js)
    g.position.set(IOX,0,IOZ);iScene.add(g);
    curInt={door,group:g,fx:K.fx,boxes:K.boxes.map(b=>[b[0]+IOX,b[1]+IOZ,b[2]+IOX,b[3]+IOZ,b[4],b[5]]),
      ceils:K.ceils.map(c=>[c[0]+IOX,c[1]+IOZ,c[2]+IOX,c[3]+IOZ,c[4]]),
      surfs:K.surfs.map(f=>Object.assign({},f,{x0:f.x0+IOX,x1:f.x1+IOX,z0:f.z0+IOZ,z1:f.z1+IOZ},f.ax==='x'?{b:f.b+IOX,t:f.t+IOX}:f.ax?{b:f.b+IOZ,t:f.t+IOZ}:{})),lights:K.lights.map(([x,y,z])=>[x+IOX,y,z+IOZ]),
      exit:[info.exit[0]+IOX,info.exit[1]+IOZ],bed:info.bed&&[info.bed[0]+IOX,info.bed[1]+IOZ],lift:info.lift&&[info.lift[0]+IOX,info.lift[1]+IOZ],ceil:Math.max(...K.lights.map(l=>l[1]))+0.2};
    const sp=byLift?info.liftSpawn:info.spawn;
    player.inside=curInt;player.deck=null;player.x=sp[0]+IOX;player.z=sp[1]+IOZ;player.y=0;player.vy=0;player.h=byLift?Math.PI:0;
    player.man.g.position.set(player.x,0,player.z);iScene.add(player.man.g);
    cam.yaw=player.h;cam.pitch=0.28;camera.position.set(player.x+Math.sin(cam.yaw)*3.5,2.2,player.z+Math.cos(cam.yaw)*3.5);viewScene=iScene;carThud(0.06);});
}
// throw the interior away (the door you came in by is returned)
function clearInterior(){const d=curInt.door;iScene.remove(curInt.group);curInt.group.traverse(o=>{if(o.geometry)o.geometry.dispose();});curInt=null;player.inside=null;return d;}
function exitInterior(){
  fadeSwap(()=>{
    const d=clearInterior();
    player.x=d.x;player.z=d.z;player.y=groundY(d.x,d.z);player.h=Math.atan2(-d.ox,-d.oz);scene.add(player.man.g);player.man.g.visible=true;player.man.g.position.set(player.x,player.y,player.z);
    cam.yaw=player.h;cam.pitch=0.3;camera.position.set(player.x+d.ox*-4,3,player.z+d.oz*-4);viewScene=scene;carThud(0.06);});
}
// The lifts (Pocket Tower and office towers): from the lobby up to the real deck or roof on top of the tower (in the city, so the view is live),
// and back down to the lobby. On the deck you walk on its floor among its own boxes (player.deck), like indoors.
function liftUp(){
  fadeSwap(()=>{
    const dk=curInt.door.roof||DECK;  // an office tower's roof, or Pocket Tower's deck
    dk.door=clearInterior();player.deck=dk;player.x=dk.spawn[0];player.z=dk.spawn[1];player.y=dk.y;player.vy=0;player.h=Math.PI;
    scene.add(player.man.g);player.man.g.visible=true;player.man.g.position.set(player.x,player.y,player.z);
    cam.yaw=Math.PI+0.9;cam.pitch=0.25;camera.position.set(player.x+Math.sin(cam.yaw)*5,player.y+2.5,player.z+Math.cos(cam.yaw)*5);viewScene=scene;carThud(0.06);});
}
const liftDown=()=>enterInterior(player.deck.door,true);
const nearLift=()=>player.deck?Math.hypot(player.x-player.deck.lift[0],player.z-player.deck.lift[1])<1.6:
  !!(curInt&&curInt.lift&&Math.hypot(player.x-curInt.lift[0],player.z-curInt.lift[1])<1.8);
const nearExit=()=>curInt&&player.y<1&&Math.hypot(player.x-curInt.exit[0],player.z-curInt.exit[1])<1.6;
// each frame: from the deck, push the fog back; while inside, windows show the sky, and the ceiling lights fill the night-light slots
function updateInterior(){
  if(player.deck){scene.fog.near+=150;scene.fog.far*=3.2;}  // up on the deck you can see across the city
  else if(player.heli||player.fly){const h=clamp(player.y/150,0,1);scene.fog.near+=300*h;scene.fog.far*=1+3*h;}  // (in a helicopter, likewise: js/helicopter.js)
  else if(player.plane){const h=clamp(player.y/150,0,1);scene.fog.near+=300*h;scene.fog.far*=1+3*h;}  // flying: you see far across the city and the sea
  else if(player.wheel){const h=clamp((player.y-4)/30,0,1);scene.fog.near+=100*h;scene.fog.far*=1+1.6*h;}  // higher up the big wheel, you see further
  else if(!curInt&&!seaUnder()){const y=player.car?player.car.obj.position.y:player.y,h=clamp((y-40)/400,0,1),hi=v2Tile(Math.floor(player.x/CH),Math.floor(player.z/CH))||nwHere(player.x,player.z)?clamp((y-30)/130,0,1):0;scene.fog.near+=150*Math.max(h,hi);scene.fog.far*=1+1.2*h+2.4*hi;}  // up in the mountains (js/mountains.js); (hi: up the Sunset Islands' mountain, js/v2mount.js, where the view is the point)
  if(!curInt)return;
  winMat.color.copy(skyMat.uniforms.hor.value).lerp(skyMat.uniforms.top.value,0.3).multiplyScalar(1.15);
  const U=nlU;U.nlWet.value=0;let n=0;
  for(const [x,y,z] of curInt.lights){if(n>=NL)break;U.nlP.value[n].set(x,y,z,6.5);U.nlD.value[n].set(0,-1,0,0.0);U.nlC.value[n].set(0.42,0.37,0.3);n++;}
  U.nlN.value=n;setBloomAmt(0.1);setBloomThr(0.95);  // soft pools of light, and only a hint of glow indoors
}
function setFading(v){return fading=v;}  // (other files can't assign an import: they call this)
export {IOX,IOZ,iScene,lampMat,winMat,viewScene,downQuad,interiorKit,WALLS,FLOORS,FABRIC,INTERIORS,intFloor,intBlocked,
  intCeil,_ib,intBoxes,curInt,nearDoor,fadeEl,fading,fadeDark,fadeSwap,enterInterior,clearInterior,exitInterior,liftUp,
  liftDown,nearLift,nearExit,updateInterior,setFading};

/* ---------- interiors: walk into buildings ---------- */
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
  const r=rng(seed),fx=r()<0.5?-1:1,G=new GB(),L=new GB(),Wn=new GB(),boxes=[],lights=[],people=[];
  const K={r,fx,G,boxes,lights,people,
    // a box; solid (true, or a height) also blocks walking and the camera
    box(x,y,z,sx,sy,sz,col,solid){x*=fx;G.box(x,y,z,sx,sy,sz,col);if(solid)boxes.push([x-sx/2,z-sz/2,x+sx/2,z+sz/2,solid===true?y+sy:solid]);},
    floor(x0,z0,x1,z1,col){G.box((x0+x1)/2*fx,-0.1,(z0+z1)/2,Math.abs(x1-x0),0.1,z1-z0,col);},
    ceiling(x0,z0,x1,z1,y,col){const a=x0*fx,b=x1*fx;downQuad(G,Math.min(a,b),z0,Math.max(a,b),z1,y,col);},
    // a wall along x (at z) or along z (at x), with doorway gaps [from, to] (2.4 m tall openings)
    wallX(z,x0,x1,H,col,gaps=[]){let a=x0;for(const [g0,g1] of gaps.concat([[x1,x1]])){if(g0-a>0.01)K.box((a+g0)/2,0,z,g0-a,H,0.25,col,true);if(g0<x1)K.box((g0+g1)/2,2.4,z,g1-g0,H-2.4,0.25,col);a=g1;}},
    wallZ(x,z0,z1,H,col,gaps=[]){let a=z0;for(const [g0,g1] of gaps.concat([[z1,z1]])){if(g0-a>0.01)K.box(x,0,(a+g0)/2,0.25,H,g0-a,col,true);if(g0<z1)K.box(x,2.4,(g0+g1)/2,0.25,H-2.4,g1-g0,col);a=g1;}},
    // a window pane on the inside of a wall: along x (at z) or along z (at x), showing the sky
    winX(z,x,w,y0,y1){Wn.box(x*fx,y0,z,w,y1-y0,0.3,0);},
    winZ(x,z,w,y0,y1){Wn.box(x*fx,y0,z,0.3,y1-y0,w,0);},
    // a ceiling light: a glowing fixture, and a pool of light on the floor below (the night-light shader)
    glow(x,y,z,sx,sy,sz){L.box(x*fx,y,z,sx,sy,sz,0xffffff);},  // something lit: a sign, a lift's floor display
    light(x,z,y){L.box(x*fx,y-0.06,z,0.9,0.06,0.9,0xffffff);lights.push([x*fx,y-0.2,z]);},
    plant(x,z,s=1){K.box(x,0,z,0.6*s,0.6*s,0.6*s,0x8a6a4a,true);K.box(x,0.6*s,z,0.9*s,0.9*s,0.9*s,pick(GREENS,r));K.box(x,1.5*s,z,0.55*s,0.5*s,0.55*s,shade(pick(GREENS,r),1.15));},
    // a person standing still (a shopkeeper, a clerk), facing heading h
    person(x,z,h){const p=makePerson(pick(SHIRTS,r),pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));scene.remove(p.g);p.g.position.set(x*fx,0,z);p.g.rotation.y=fx<0?-h:h;people.push(p);},
    chairs(x,z,sx,sz){for(const [a,b] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const cx=x+a*(sx/2+0.45),cz=z+b*(sz/2+0.45);if(a?sz>0.6:sx>0.6)K.box(cx,0,cz,0.5,0.45,0.5,0x6b4a2f,0.9);}},
    table(x,z,sx,sz,col){K.box(x,0,z,sx,0.75,sz,col,true);K.chairs(x,z,sx,sz);},
    build(){const g=new THREE.Group();for(const [b,m] of [[G,propMat],[L,lampMat],[Wn,winMat]])if(b.i.length)g.add(new THREE.Mesh(b.build(),m));
      for(const p of people)g.add(p.g);return g;}};
  return K;
}

/* ---- the layouts ---- */
const WALLS=[0xf1ebe1,0xe7eef2,0xf3e6d4,0xe4ecdf,0xf2dede,0xe9e4f0],FLOORS=[0xb48a5e,0x9c7550,0xc9a477,0x8a6b4f,0xd8cbb5],FABRIC=[0x3f6fd9,0x7a4a3a,0x2f8f83,0x6b6f7a,0xb8534a,0xd9a441];
const INTERIORS={
  // a house: living room at the front, kitchen and bedroom behind
  house(K){const {r}=K,W=12,D=10,H=3,wall=pick(WALLS,r),flo=pick(FLOORS,r),fab=pick(FABRIC,r);
    K.floor(-W/2,-D/2,W/2,D/2,flo);K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4f1ea);
    K.wallX(D/2,-W/2,W/2,H,wall);K.wallX(-D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall);
    K.wallX(0,-W/2,W/2,H,wall,[[-2,-0.8],[1.2,2.4]]);K.wallZ(0,-D/2,0,H,wall);  // the back rooms, with doorways
    K.box(3.5,0,D/2-0.16,1.2,2.3,0.08,0x6b4a2f);K.box(3.5,0.001,D/2-0.9,1.6,0.02,1,0x8a3a2a);  // front door and doormat
    for(const x of [-3.5,0.5])K.winX(D/2-0.16,x,1.8,1,2.2);K.winZ(-W/2+0.16,-2.5,1.6,1,2.2);K.winZ(W/2-0.16,-2.5,1.6,1,2.2);K.winZ(-W/2+0.16,2.5,1.6,1,2.2);
    // living room: rug, sofa facing the TV on the back wall, coffee table, a plant
    K.box(-3,0.001,2.5,4.4,0.02,3,shade(fab,1.3));
    K.box(-3,0,4,2.8,0.45,0.9,fab,true);K.box(-3,0.45,4.35,2.8,0.5,0.22,shade(fab,0.85));
    K.box(-3,0,2.4,1.3,0.4,0.7,0x6b4a2f,true);K.box(-3.5,0,0.45,2,0.5,0.45,0x3e3a36,true);K.box(-3.5,0.5,0.35,1.5,0.85,0.06,0x15171c);
    K.plant(-5.4,4.4);if(r()<0.6)K.box(-0.4,0,0.45,1.2,1.9,0.4,0x8a6a4a,true);  // and sometimes a bookcase
    // kitchen: counter with a hob and sink, fridge, table with chairs
    K.box(-3.3,0,-4.6,4.6,0.9,0.6,0xe8e4dc,true);K.box(-3.3,0.9,-4.6,4.6,0.04,0.62,pick([0x3e3a36,0xbfb6a8,0x6b6f7a],r));
    K.box(-4.5,0.94,-4.6,0.6,0.02,0.45,0x222222);K.box(-2.3,0.92,-4.6,0.6,0.04,0.4,0xb8bdc4);
    K.box(-0.6,0,-4.55,0.8,1.9,0.7,0xf1f1f1,true);K.table(-3,-2,1.4,0.9,0x9c7550);
    // bedroom: bed with a blanket and pillow, wardrobe, bedside table with a lamp
    K.box(3.5,0,-3.4,1.8,0.45,2.2,0x6b4a2f,true);K.box(3.5,0.45,-3.2,1.75,0.15,1.7,pick(FABRIC,r));K.box(3.5,0.45,-4.2,1.2,0.18,0.45,0xf4f4f0);
    K.box(5.6,0,-1.2,0.6,2,1.6,0x8a6a4a,true);K.box(2.2,0,-4.4,0.5,0.5,0.5,0x8a6a4a,true);K.box(2.2,0.5,-4.4,0.2,0.4,0.2,0xf2c443);
    K.light(-3,2.5,H);K.light(-3,-2.5,H);K.light(3,-2.5,H);K.light(3,2.5,H);
    return {spawn:[3.5*K.fx,D/2-1.3],exit:[3.5*K.fx,D/2-0.5]};},
  // a shop: a grocery, a café or a clothes shop, with someone behind the counter
  shop(K){const {r}=K,W=14,D=10,H=3.6,kind=pick(['grocery','cafe','clothes'],r),wall=pick(WALLS,r);
    K.floor(-W/2,-D/2,W/2,D/2,pick([0xd8cbb5,0xbfb6a8,0x9c7550,0xe8e4dc],r));K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4f1ea);
    K.wallX(D/2,-W/2,W/2,H,wall);K.wallX(-D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall);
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
    return {spawn:[0,D/2-1.3],exit:[0,D/2-0.5]};},
  // an office lobby: reception desk, lifts, a waiting area, columns and plants
  office(K){const {r}=K,W=18,D=14,H=4.5,wall=pick([0xe7eef2,0xf1ebe1,0xdfe3e8],r),flo=pick([0xd8d4cc,0xc4c8cf,0xe8e4dc],r);
    K.floor(-W/2,-D/2,W/2,D/2,flo);K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4f4f0);
    K.wallX(D/2,-W/2,W/2,H,wall);K.wallX(-D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall);
    K.box(0,0,D/2-0.16,2.4,2.8,0.08,0x2b2d33);K.box(0,0.001,D/2-1,3,0.02,1.4,0x3e444c);
    for(const x of [-6,6])K.winX(D/2-0.16,x,4.5,0.4,3.8);K.winZ(-W/2+0.16,0,6,0.4,3.8);
    K.box(0,0.001,0,8,0.02,6,shade(flo,0.85));  // a stone inlay in the middle
    K.box(0,0,-3.2,5,1.1,1,0x3e444c,true);K.box(0,1.1,-3.2,5.2,0.06,1.1,0xd9d2c4);K.person(0,-4.1,Math.PI);
    for(const x of [-3.5,3.5]){K.box(x,0,-D/2+0.2,2,2.8,0.12,0xb8bdc4);K.box(x,0,-D/2+0.26,0.04,2.8,0.04,0x6b6f7a);K.box(x+1.4,1.2,-D/2+0.2,0.25,0.4,0.1,0x2b2d33);}  // lifts
    for(const [x,z] of [[-5,-1],[5,-1],[-5,3.5],[5,3.5]])K.box(x,0,z,0.8,H,0.8,shade(wall,0.92),true);  // columns
    K.box(-7,0,2,0.9,0.45,3,pick(FABRIC,r),true);K.box(-7.3,0.45,2,0.25,0.5,3,0x3e3a36);K.box(-5.8,0,2,0.8,0.35,0.8,0x6b4a2f,true);
    for(const [x,z] of [[-8.2,-6.2],[8.2,-6.2],[8.2,6],[-8.2,6]])K.plant(x,z,1.2);
    for(const x of [-5,0,5])for(const z of [-3,3])K.light(x,z,H);
    return {spawn:[0,D/2-1.3],exit:[0,D/2-0.5]};},
  // an apartment block's hallway: mailboxes, stairs, a lift, a bench
  apartment(K){const {r}=K,W=10,D=10,H=3.2,wall=pick(WALLS,r);
    K.floor(-W/2,-D/2,W/2,D/2,pick([0xbfb6a8,0x9c7550,0xd8cbb5],r));K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4f1ea);
    K.wallX(D/2,-W/2,W/2,H,wall);K.wallX(-D/2,-W/2,W/2,H,wall);K.wallZ(-W/2,-D/2,D/2,H,wall);K.wallZ(W/2,-D/2,D/2,H,wall);
    K.box(-2,0,D/2-0.16,1.2,2.3,0.08,0x6b4a2f);K.box(-2,0.001,D/2-0.9,1.4,0.02,0.9,0x5a5a5a);K.winX(D/2-0.16,2,2,1,2.3);
    for(let y=0;y<3;y++)for(let i=0;i<5;i++)K.box(-W/2+0.2,1+y*0.35,-1+i*0.45,0.25,0.3,0.4,0xb8bdc4,i===0&&y===0?1.1:false);  // mailboxes
    K.box(-W/2+0.2,0,0,0.25,1,2.4,0x9aa1aa,true);
    for(let s=0;s<8;s++)K.box(3.6,0,-D/2+0.5+s*0.35,2,(s+1)*0.3,0.4,0xa89f90,true);  // stairs up to the flats
    K.box(2.55,0,-2.5,0.06,1,3,0x6b6f7a,1);K.box(-2,0,-D/2+0.2,1.8,2.4,0.12,0xb8bdc4);  // handrail, lift
    K.box(1,0,3.8,1.6,0.45,0.5,0x8a6a4a,true);K.plant(4.3,4.2,0.8);K.box(-W/2+0.18,1.2,3,0.04,0.9,1.2,0xe8e4dc);  // bench, plant, notice board
    K.light(-1,-2,H);K.light(-1,2.5,H);K.light(3,0,H);
    return {spawn:[-2*K.fx,D/2-1.3],exit:[-2*K.fx,D/2-0.5]};},
  // City Hall: a grand hall with a chequered floor, two rows of columns, the city seal, a clerk's desk and flags
  cityhall(K){const W=24,D=36,H=9,STONE=0xefe6d6,TRIM=0xd9cfbd;
    for(let i=-6;i<6;i++)for(let j=-9;j<9;j++)K.box(i*2+1,-0.1,j*2+1,2,0.1,2,(i+j)&1?0xe8e2d6:0x3e3a36);
    K.ceiling(-W/2,-D/2,W/2,D/2,H,0xf4efe4);
    K.wallX(D/2,-W/2,W/2,H,STONE);K.wallX(-D/2,-W/2,W/2,H,STONE);K.wallZ(-W/2,-D/2,D/2,H,STONE);K.wallZ(W/2,-D/2,D/2,H,STONE);
    K.box(0,0,D/2-0.16,3,4.2,0.1,0x6b4a2f);K.box(0,4.2,D/2-0.16,3.6,0.3,0.12,TRIM);K.box(0,0.001,D/2-1.3,4,0.02,2,0x8a2a2a);
    K.box(0,0.001,0,3,0.02,26,0x8a2a2a);  // a red carpet up the middle
    for(const x of [-7,7])for(let z=-14;z<=14;z+=7){K.box(x,0,z,1.4,0.4,1.4,TRIM,true);K.box(x,0.4,z,1,H-1,1,0xf6f1e8,true);K.box(x,H-0.6,z,1.4,0.6,1.4,TRIM);}
    for(const x of [-11.84,11.84])for(let z=-12;z<=12;z+=6)K.winZ(x,z,2.4,2.5,7);
    // the city seal on the floor, a clerk at the desk, flags and a portrait on the back wall, benches along the sides
    for(const [s,c] of [[5,0xd9b25c],[4,0x3e3a36],[2.6,0xd9b25c]])K.box(0,0.002+s*0.0005,4,s,0.02,s,c);
    K.box(0,0,-13,8,1.2,1.4,0x6b4a2f,true);K.box(0,1.2,-13,8.2,0.08,1.5,TRIM);K.person(0,-14.3,Math.PI);
    for(const [x,c] of [[-5,0x3f6fd9],[5,0xf2b33d]]){K.box(x,0,-17,0.15,5,0.15,0xdddddd,true);K.box(x+0.7,3.4,-17,1.4,1.4,0.04,c);}
    K.box(0,3,-17.8,3.2,4,0.1,0xd9b25c);K.box(0,3.2,-17.75,2.8,3.6,0.06,0x3e5a7a);
    for(const x of [-10.6,10.6])for(const z of [-8,0,8])K.box(x,0,z,0.8,0.45,3,0x6b4a2f,true);
    for(const z of [-14,-7,0,7,14])K.light(0,z,H);for(const x of [-10,10])for(const z of [-10,10])K.light(x,z,H);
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
    return {spawn:[0,D/2-1.6],exit:[0,D/2-0.6],lift:[0,-D/2+1.5],liftSpawn:[0,-D/2+2.6]};}};

/* ---- going in and out ---- */
let curInt=null;  // the interior you're in: its group, collision boxes, lights and exit, and the door you came in by
function nearDoor(x,z,rad=1.6){
  let best=null,bd=rad;const cx=Math.floor(x/CH),cz=Math.floor(z/CH);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ch=chunks.get((cx+i)+','+(cz+j));if(ch)for(const d of ch.doors){const dd=Math.hypot(d.x-x,d.z-z);if(dd<bd){bd=dd;best=d;}}}
  return best;
}
const fadeEl=$('fade');let fading=false;
// fade to black, do the swap, fade back in
function fadeSwap(fn){if(fading)return;fading=true;fadeEl.classList.add('on');setTimeout(()=>{fn();fadeEl.classList.remove('on');setTimeout(()=>{fading=false;},350);},380);}
function enterInterior(door,byLift){
  fadeSwap(()=>{
    const K=interiorKit(door.seed),info=INTERIORS[door.kind](K),g=K.build();g.position.set(IOX,0,IOZ);iScene.add(g);
    curInt={door,group:g,boxes:K.boxes.map(b=>[b[0]+IOX,b[1]+IOZ,b[2]+IOX,b[3]+IOZ,b[4]]),lights:K.lights.map(([x,y,z])=>[x+IOX,y,z+IOZ]),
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
    player.x=d.x;player.z=d.z;player.y=groundY(d.x,d.z);player.h=Math.atan2(-d.ox,-d.oz);scene.add(player.man.g);player.man.g.position.set(player.x,player.y,player.z);
    cam.yaw=player.h;cam.pitch=0.3;camera.position.set(player.x+d.ox*-4,3,player.z+d.oz*-4);viewScene=scene;carThud(0.06);});
}
// Pocket Tower's lift: from the lobby up to the real deck on top of the tower (in the city, so the view is live),
// and back down to the lobby. On the deck you walk on its floor among its own boxes (player.deck), like indoors.
function liftUp(){
  fadeSwap(()=>{
    DECK.door=clearInterior();player.deck=DECK;player.x=DECK.spawn[0];player.z=DECK.spawn[1];player.y=DECK.y;player.vy=0;player.h=Math.PI;
    scene.add(player.man.g);player.man.g.position.set(player.x,player.y,player.z);
    cam.yaw=Math.PI+0.9;cam.pitch=0.25;camera.position.set(player.x+Math.sin(cam.yaw)*5,player.y+2.5,player.z+Math.cos(cam.yaw)*5);viewScene=scene;carThud(0.06);});
}
const liftDown=()=>enterInterior(DECK.door,true);
const nearLift=()=>player.deck?Math.hypot(player.x-DECK.lift[0],player.z-DECK.lift[1])<1.6:
  !!(curInt&&curInt.lift&&Math.hypot(player.x-curInt.lift[0],player.z-curInt.lift[1])<1.8);
const nearExit=()=>curInt&&Math.hypot(player.x-curInt.exit[0],player.z-curInt.exit[1])<1.6;
// each frame: from the deck, push the fog back; while inside, windows show the sky, and the ceiling lights fill the night-light slots
function updateInterior(){
  if(player.deck){scene.fog.near+=150;scene.fog.far*=3.2;}  // up on the deck you can see across the city
  if(!curInt)return;
  winMat.color.copy(skyMat.uniforms.hor.value).lerp(skyMat.uniforms.top.value,0.3).multiplyScalar(1.15);
  const U=nlU;U.nlWet.value=0;let n=0;
  for(const [x,y,z] of curInt.lights){if(n>=NL)break;U.nlP.value[n].set(x,y,z,6.5);U.nlD.value[n].set(0,-1,0,0.0);U.nlC.value[n].set(0.42,0.37,0.3);n++;}
  U.nlN.value=n;bloomAmt=0.1;bloomThr=0.95;  // soft pools of light, and only a hint of glow indoors
}

/* ---------- cruises between Pocket City and Port Amber ---------- */
// Two cruise ships sail a loop between the two cities on a fixed timetable that follows the game clock: each one
// leaves a city, crosses in SAIL.cross seconds (game minutes), stands at the other city's terminal for SAIL.dwell
// while people get off and on, and comes back. They're half a loop apart, so each city has a sailing every 6 hours
// (00:00, 06:00, 12:00, 18:00) and a ship standing at its terminal for the hour and a half before.
// Each city has a cruise terminal straight out from the street x = TERM_X: a concrete deck over the water (level with
// the walkway, y 0.2) with the terminal hall on it (benches, a ticket desk, a café, a departures board out front)
// and the berth along its sea edge, where the ship ties up with its gangway at the gate. Like the pier, a terminal
// belongs to no block: it's built once, the first time you come near, in world coordinates (in STRUCTS, so you walk
// on it and bump into it). It's laid out in its own frame: u along the berth (the way a docked ship points) and v out
// to sea from the shore line; Port Amber's is the same layout turned round (so the ships' loop closes: southbound
// east of the terminals, northbound west of them).
const SAIL={loop:720,cross:270,dwell:90};
const TERM_X=400,TERM_U=45,BERTH_V=55.5;  // the terminal's middle, half its width, and its sea edge (v)
const TERMS=[{name:'Pocket City',dest:'Port Amber',x:TERM_X,z0:COAST_Z+12,s:1},  // (from Pocket City's promenade sea wall)
             {name:'Port Amber',dest:'Pocket City',x:TERM_X,z0:FAR_Z,s:-1}];     // (from Port Amber's quay edge)
for(const T of TERMS){Object.assign(T,{raised:[],boxes:[],lamps:[],built:false,meshes:[],board:''});
  T.near=(x,z)=>Math.abs(x-T.x)<TERM_U+6&&(z-T.z0)*T.s>-6&&(z-T.z0)*T.s<BERTH_V+6;STRUCTS.push(T);}
// the shore blocks the Pocket City terminal stands in front of
const termCol=cx=>cx===Math.floor(TERM_X/CH)-1||cx===Math.floor(TERM_X/CH);

/* the timetable */
const sailNow=()=>dayT*DAY_LEN;  // seconds into the day (= game minutes since midnight)
const nextSailing=t=>Math.ceil((t+0.01)/(SAIL.loop/2))*(SAIL.loop/2);  // the next departure from either city
const clockStr=t=>{const m=Math.floor(t)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};

/* still people, built into a structure's own meshes (no extra draw calls): standing, sitting (on a seat sh above
   their feet) or leaning on a rail; (x, y, z) is where their feet are, (fx, fz) the way they face (along x or z) */
function bakePerson(gb,x,y,z,fx,fz,pose,r,crew,sh=0.45){
  const rx=-fz,rz=fx,shirt=crew?0xf4f4f0:pick(SHIRTS,r),pants=crew?0x1d2f5a:pick(PANTS,r),skin=pick(SKINS,r),hair=pick(HAIRS,r);
  const b=(px,py,pz,w,h,d,col)=>gb.box(x+px*rx+pz*fx,y+py,z+px*rz+pz*fz,fx?d:w,h,fx?w:d,col);
  const sit=pose==='sit',ty=sit?sh:0.82,lean=pose==='lean';
  if(sit)for(const s of [-1,1]){b(s*0.16,sh-0.2,0.3,0.24,0.24,0.6,pants);b(s*0.16,0,0.56,0.22,sh-0.12,0.24,pants);}
  else for(const s of [-1,1])b(s*0.16,0,0,0.24,0.82,0.26,pants);
  b(0,ty,sit?-0.05:0,0.62,0.72,0.36,shirt);b(0,ty+0.74,sit?-0.05:0,0.42,0.42,0.42,skin);b(0,ty+1.14,sit?-0.02:0.03,0.46,0.12,0.46,hair);b(0,ty+0.8,sit?-0.23:-0.18,0.46,0.36,0.1,hair);
  for(const s of [-1,1])lean?b(s*0.36,ty+0.5,0.3,0.18,0.18,0.62,shirt):b(s*0.41,ty-0.02,sit?0.05:0,0.18,0.72,0.2,shirt);}

/* building a terminal */
function buildTerminal(T){
  T.built=true;
  const P=new GB(),B=new GB(),G=new GB(),CL=new GB(),CONC=0xc9c3b6,WHITE=0xf2efe8,DARK=0x3e444c,WOOD=0x8a5a3a;
  const W=(u,v)=>[T.x+T.s*u,T.z0+T.s*v];
  const box=(gb,u,y,v,su,h,sv,col,wall)=>{const [x,z]=W(u,v);gb.box(x,y,z,su,h,sv,col,wall);};
  const rect=(u0,v0,u1,v1)=>{const [a,b]=W(u0,v0),[c,d]=W(u1,v1);return [Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d)];};
  const flat=(u0,v0,u1,v1,y)=>{const [x0,z0,x1,z1]=rect(u0,v0,u1,v1);T.raised.push({x0,z0,x1,z1,y});};
  const solid=(u0,v0,u1,v1,top,bot=0)=>{const [x0,z0,x1,z1]=rect(u0,v0,u1,v1);T.boxes.push([x0,z0,x1,z1,top,bot]);};
  const under=(u0,v0,u1,v1,y,col)=>{const [x0,z0,x1,z1]=rect(u0,v0,u1,v1);downQuad(P,x0,z0,x1,z1,y,col);};
  const light=(u,y,v,reach,str)=>{const [x,z]=W(u,v);T.lamps.push(x,y,z,reach,str);};
  // a solid box from (u0,v0) to (u1,v1)
  const block=(gb,u0,v0,u1,v1,y,h,col,wall)=>{box(gb,(u0+u1)/2,y,(v0+v1)/2,Math.abs(u1-u0),h,Math.abs(v1-v0),col,wall);solid(u0,v0,u1,v1,y+h,y);};
  const rail=(u0,v0,u1,v1)=>{const ax=v0===v1,len=Math.abs(ax?u1-u0:v1-v0),n=Math.max(1,Math.round(len/2)),um=(u0+u1)/2,vm=(v0+v1)/2;
    for(let i=0;i<=n;i++)box(P,u0+(u1-u0)*i/n,0.2,v0+(v1-v0)*i/n,0.1,1.1,0.1,WHITE);
    box(P,um,1.25,vm,ax?len:0.08,0.08,ax?0.08:len,WHITE);box(P,um,0.75,vm,ax?len:0.05,0.05,ax?0.05:len,WHITE);
    solid(Math.min(u0,u1)-0.1,Math.min(v0,v1)-0.1,Math.max(u0,u1)+0.1,Math.max(v0,v1)+0.1,1.4);};
  const lampPost=(u,v)=>{box(P,u,0.2,v,0.22,6,0.22,DARK);box(P,u,6.2,v,0.9,0.14,0.9,DARK);box(G,u,5.95,v,0.62,0.25,0.62,0xfff1c4);solid(u-0.2,v-0.2,u+0.2,v+0.2,6.4);light(u,5.8,v,14,0.6);};

  /* the deck: concrete on piles, level with the walkway; bollards keep cars off it */
  box(P,0,-0.3,BERTH_V/2,TERM_U*2,0.5,BERTH_V,CONC);under(-TERM_U,0,TERM_U,BERTH_V,-0.3,0x8a8478);flat(-TERM_U,0,TERM_U,BERTH_V,0.2);
  box(P,0,-0.3,BERTH_V-0.2,TERM_U*2+0.1,0.6,0.5,0x9c9488);  // its sea edge
  for(let u=-TERM_U+1;u<=TERM_U-1;u+=11)for(const v of [4,16,28,40,52])box(P,u,-4,v,0.7,3.7,0.7,0x8a8478);
  for(let u=-TERM_U+0.75;u<=TERM_U;u+=1.5){box(P,u,0.2,0.6,0.28,0.85,0.28,DARK);solid(u-0.14,0.46,u+0.14,0.74,1.1);}
  rail(-TERM_U,1.2,-TERM_U,BERTH_V);rail(TERM_U,1.2,TERM_U,BERTH_V);
  // the berth: the edge rail with a gate at the gangway (u 0), mooring bollards, the gangway's canopy
  rail(-TERM_U,BERTH_V-0.3,-3.5,BERTH_V-0.3);rail(3.5,BERTH_V-0.3,TERM_U,BERTH_V-0.3);
  box(P,0,0.2,BERTH_V-0.3,7,1.2,0.12,0xe8b830);solid(-3.5,BERTH_V-0.5,3.5,BERTH_V-0.1,1.4);  // the gate (shut until a ship is in)
  for(let u=-40;u<=40;u+=16)if(Math.abs(u)>6)box(P,u,0.2,BERTH_V-1.3,0.6,0.55,0.6,0x2a2d33);
  for(const s of [-1,1]){box(P,s*3.3,0.2,45,0.2,3.3,0.2,DARK);box(P,s*3.3,0.2,BERTH_V-0.9,0.2,3.3,0.2,DARK);solid(s*3.3-0.15,44.85,s*3.3+0.15,45.15,3.5);}
  box(P,0,3.5,50,7.4,0.22,11.6,0x2f5bb8);under(-3.7,44.2,3.7,BERTH_V,3.5,0x24489a);box(G,0,3.3,50,0.6,0.1,8,0xfff1c4);light(0,3.2,50,8,0.4);
  for(const u of [-40,-22,22,40])lampPost(u,47);for(const u of [-40,40])lampPost(u,3);

  /* the terminal hall: glass walls with two doorways each side, a roof with three white sails on it */
  const H=9,V0=6,V1=34,U1=32,D=[[-14,-10],[10,14]],GL=0xcfe2ee;
  for(const v of [V0,V1]){let a=-U1;for(const [d0,d1] of D.concat([[U1,U1]])){if(d0>a)block(B,a,v-0.2,d0,v+0.2,0.2,H,GL,'glass');a=d1;}
    for(const [d0,d1] of D){box(B,(d0+d1)/2,3.4,v,d1-d0,H-3.2,0.4,GL,'glass');box(P,(d0+d1)/2,0.2,v,d1-d0,0.02,0.6,0x8f897e);}}
  for(const u of [-U1,U1])block(B,u-0.2,V0,u+0.2,V1,0.2,H,GL,'glass');
  box(P,0,H+0.2,(V0+V1)/2,U1*2+0.6,0.6,V1-V0+0.6,0xe8e4dc);
  // the ceiling faces down but is lit as if it faced up (in the roof's shadow), so it reads as a light, airy ceiling, not a black one
  {const [x0,z0,x1,z1]=rect(-U1,V0,U1,V1),q=[[x0,H+0.2,z0],[x1,H+0.2,z0],[x1,H+0.2,z1],[x0,H+0.2,z1]];CL.quad(q,[0,1,0],0xf4f1ea);under(-U1,V0,U1,V1,H+0.3,0xf4f1ea);}  // (its own mesh, casting no shadow: else it shadows itself in stripes; a hidden face just above it casts the roof's shadow)
  for(const u of [-21,0,21]){const [x,z]=W(u,(V0+V1)/2);P.roof(x,H+0.8,z,16,4,V1-V0-4,WHITE,false,WHITE);}
  // canopies over both sides' doors
  for(const [v,c] of [[V0-3,V0],[V1,V1+3]]){box(P,0,3.6,(v+c)/2,36,0.25,3,0x2f5bb8);under(-18,v,18,c,3.6,0x24489a);}
  // the name over the shore-side doors, in blocky letters, and the departures board below it (js: termBoard)
  box(P,0,7.3,V0-0.3,26,1.7,0.3,0x24272d);
  for(let i=0;i<15;i++){if(i===6)continue;const h=0.8+((i*7)%3)*0.12;box(G,-11.2+i*1.6,8.15-h/2,V0-0.5,1,h,0.08,0xfff6ea);}
  // inside: a lighter floor, rows of benches, the ticket desk, a café counter, plants, ceiling lights
  box(P,0,0.2,(V0+V1)/2,U1*2-0.4,0.02,V1-V0-0.4,0xe4ded2);
  for(const u of [-17,-6,6,17])for(const v of [14,20,26]){box(P,u,0.2,v,7,0.45,0.7,0x2f5bb8);box(P,u,0.65,v+0.3,7,0.55,0.12,0x2f5bb8);solid(u-3.5,v-0.4,u+3.5,v+0.4,1.2);}
  block(P,-29.5,11,-27.5,29,0.2,1.1,WOOD);box(G,-27.45,0.4,20,0.06,0.7,17,0x7ad0ff);box(P,-31.5,0.2,20,0.6,4,18,0x2f5bb8);box(G,-31.15,4.6,20,0.1,0.9,8,0xfff1c4);
  block(P,27.5,12,29.5,24,0.2,1.1,0xd8cdb8);box(G,31.15,4.2,18,0.1,0.9,6,0xe8b27a);
  for(const [u,v] of [[-30,8],[30,8],[-30,32],[30,32]]){box(P,u,0.2,v,1,0.8,1,0x8a6a45);box(P,u,1,v,1.4,1.2,1.4,0x4f8f3f);solid(u-0.5,v-0.5,u+0.5,v+0.5,2);}
  for(const u of [-20,0,20])for(const v of [13,27]){box(G,u,H+0.05,v,6,0.1,2,0xffffff);light(u,H-0.5,v,15,0.35);}
  // people: the ticket clerk and a queue at one window (the other, at v 22, is yours), the café's staff and
  // customers, people sitting on the benches or looking out at the berth, a crew member by the gate
  const r=rng(hash2(T.x,Math.round(T.z0))),man=(u,v,fu,fv,pose,crew,sh)=>{const [x,z]=W(u,v);bakePerson(P,x,0.2,z,T.s*fu,T.s*fv,pose,r,crew,sh);};
  for(const v of [14,22])box(G,-27.45,1.4,v,0.06,0.5,2.4,0xfff1c4);
  man(-30.5,14,1,0);man(-30.5,22,1,0);man(-26.4,14,-1,0);man(-25.2,14.2,-1,0);man(-24,13.8,-1,0);
  man(30.6,18,-1,0);man(26.4,15,1,0);man(26.4,20,1,0);
  for(const u of [-17,-6,6,17])for(const v of [14,20,26])for(const d of [-2.4,0,2.4])if(r()<0.35)man(u+d,v-0.05,0,-1,'sit',false,0.45);
  for(const u of [-24,-3,19])man(u+r()*3,32.6,0,1);man(4.6,BERTH_V-2.6,-1,0,'stand',true);

  const pm=new THREE.Mesh(P.build(),propMat),bm=new THREE.Mesh(B.build(),facadeMat),gm=new THREE.Mesh(G.build(),glowMat);
  for(const m of [pm,bm]){m.castShadow=true;m.receiveShadow=true;}
  // the departures board: a canvas that's redrawn when its text changes
  const cv=document.createElement('canvas');cv.width=512;cv.height=256;T.cv=cv;T.tex=canvasTex(cv);
  const bd=new THREE.Mesh(new THREE.PlaneGeometry(6.4,3.2),new THREE.MeshBasicMaterial({map:T.tex}));
  const [bx,bz]=W(0,V0-0.25);bd.position.set(bx,5.55,bz);bd.rotation.y=T.s>0?Math.PI:0;
  const cm=new THREE.Mesh(CL.build(),propMat);cm.receiveShadow=true;
  T.meshes.push(pm,bm,gm,bd,cm);scene.add(pm,bm,gm,bd,cm);
}
// the board's text: where to, when it leaves, and whether the ship is in
function termBoard(T){
  const t=sailNow(),dep=nextSailing(t),docked=dep-t<=SAIL.dwell;
  const lines=['CRUISES TO '+T.dest.toUpperCase(),'Next sailing  '+clockStr(dep),docked?'Now boarding at the gate':'Ship due in  '+clockStr(dep-SAIL.dwell),'Crossing about 4 h 30'];
  const key=lines.join('|');if(key===T.board)return;T.board=key;
  const g=T.cv.getContext('2d');g.fillStyle='#14233f';g.fillRect(0,0,512,256);g.fillStyle='#24489a';g.fillRect(0,0,512,62);
  g.font='bold 34px sans-serif';g.textAlign='center';g.fillStyle='#ffd34a';g.fillText(lines[0],256,44);
  g.font='bold 40px sans-serif';g.fillStyle='#ffffff';g.fillText(lines[1],256,122);
  g.font='30px sans-serif';g.fillStyle=docked?'#7dff9a':'#bcd6ff';g.fillText(lines[2],256,180);
  g.font='24px sans-serif';g.fillStyle='#9fb0c8';g.fillText(lines[3],256,232);T.tex.needsUpdate=true;
}
// each frame: build a terminal when you first come near, hide it when you're far, keep its board up to date
function updateTerminals(dt,F){
  for(const T of TERMS){const near=Math.hypot(F.x-T.x,F.z-(T.z0+T.s*28))<900;
    if(!T.built){if(!near)continue;buildTerminal(T);}
    for(const m of T.meshes)m.visible=near;if(near)termBoard(T);
    if(Math.hypot(F.x-T.x,F.z-(T.z0+T.s*28))<300)termLife(T,dt);}
}

/* the shore blocks in front of Pocket City's terminal: a promenade with a gap in the sea wall's railing */
function terminalShore(k){
  const {P}=k,g0=TERM_X-TERM_U-k.ox,g1=TERM_X+TERM_U-k.ox;
  walkway(k,12,-23.4);P.box(0,-2.4,-21.7,80,2.6,0.6,0xb8ae9c);
  for(const [a,b] of [[-40,Math.max(-40,g0)],[Math.min(40,g1),40]]){if(b-a<0.5)continue;const m=(a+b)/2,w=b-a;
    for(let x=a;x<=b;x+=2.5)P.box(x,0.2,-22.2,0.1,1.1,0.1,0xe8e8e8);
    P.box(m,1.25,-22.2,w,0.07,0.07,0xe8e8e8);P.box(m,0.75,-22.2,w,0.05,0.05,0xe8e8e8);solid(k,m,-22.2,w/2,0.2,1.3);}
}

/* ---------- the ships ---------- */
// The two ships, Amber Star and Pocket Pearl, are built once (each its own colour of funnel) as two meshes and a wake.
// Model frame: facing -z like every vehicle (port side -x, where the gangway is), 130 m long, 21 m wide, the main
// deck at SHIP_DECK.y; a promenade goes right round it outside the superstructure (three tiers of cabins, the bridge,
// the funnel, lifeboats overhead, a pool on top), with deck chairs at the bow and stern.
// Where a ship is comes from the clock (shipAt): a crossing follows a path of points every ~2 m (shipPath): out along
// the berth (SHIP_RUN m), a quarter turn of radius SHIP_R out to sea, straight across, and the mirror image in at the
// other end, alongside the berth with the gangway at its gate. Along it the ship speeds up and slows down evenly
// (SHIP_ACC) and cruises at whatever speed makes the crossing take exactly SAIL.cross.
const SHIP_HW=10.5,SHIP_HL=65,SHIP_V=BERTH_V+0.4+SHIP_HW,SHIP_R=180,SHIP_RUN=80,SHIP_ACC=0.25;
const SHIP_DECK={y:6.2};  // the main deck's height (each ship's S.deck also has what you bump into aboard, in its own frame)
const SHIPS=[{name:'Amber Star',funnel:0xe8892b,off:0},{name:'Pocket Pearl',funnel:0x1aa6a6,off:SAIL.loop/2}];
// the hull's outline seen from above (model frame): square stern, straight sides, a pointed bow
const SHIP_OUT=(()=>{const o=[[SHIP_HW,SHIP_HL]];for(let z=SHIP_HL-3;z>-35;z-=3)o.push([SHIP_HW,z]);
  for(let i=0;i<=12;i++){const t=i/12;o.push([SHIP_HW*Math.pow(Math.cos(t*Math.PI/2),0.75),-35-30*t]);}
  const n=o.length;for(let i=n-2;i>=0;i--)o.push([-o[i][0],o[i][1]]);return o;})();
function buildShipModel(funnel,seed){
  const P=new GB(),G=new GB(),boxes=[],WHITE=0xf4f4f0,NAVY=0x1d2f5a,DY=SHIP_DECK.y,O=SHIP_OUT,n=O.length;
  const lamps=[];
  // the hull: sides in bands (navy below, a red stripe, white above) and the wooden deck on top
  for(const [y0,y1,col] of [[-3.5,1.6,NAVY],[1.6,2.2,0xc0392b],[2.2,DY,WHITE]])
    for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n],nx=b[1]-a[1],nz=a[0]-b[0];oQuad(P,[[a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]]],[nx,0,nz].map(v=>v*(nx*(a[0]+b[0])+nz*(a[1]+b[1])>=0?1:-1)),col);}
  for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n];oQuad(P,[[0,DY,0],[a[0],DY,a[1]],[b[0],DY,b[1]],[b[0],DY,b[1]]],[0,1,0],0xb08a62);}
  for(let z=-30;z<=60;z+=3)for(const s of [-1,1])G.box(s*(SHIP_HW+0.02),3.5,z,0.06,0.7,0.7,0x9fb8d0);  // portholes
  // the rail round the deck edge (you go ashore through the yellow gangway gate in it with E), and what stops you at it
  for(let i=0;i<n;i++){const a=O[i],b=O[(i+1)%n],ia=[a[0]*0.985,a[1]*0.995],ib=[b[0]*0.985,b[1]*0.995];
    const rc=a[0]<0&&b[0]<0&&Math.abs(a[1]+b[1])/2<4?0xe8b830:WHITE;  // (yellow at the gangway, midships on the port side)
    beam(P,[ia[0],DY+1.1,ia[1]],[ib[0],DY+1.1,ib[1]],0.09,rc);beam(P,[ia[0],DY+0.6,ia[1]],[ib[0],DY+0.6,ib[1]],0.06,rc);P.box(ia[0],DY,ia[1],0.1,1.15,0.1,rc);
    boxes.push([Math.min(ia[0],ib[0])-0.3,Math.min(ia[1],ib[1])-0.3,Math.max(ia[0],ib[0])+0.3,Math.max(ia[1],ib[1])+0.3,DY+2,DY-1]);}
  // the superstructure: three tiers of cabins with lit windows, a walkway round it on the main deck
  const tier=(y,w,z0,z1)=>{const h=3;P.box(0,y,(z0+z1)/2,w,h,z1-z0,WHITE);P.box(0,y+h,(z0+z1)/2,w+0.4,0.12,z1-z0+0.4,0xdcdad4);
    for(let z=z0+1.5;z<z1-1;z+=2.6)for(const s of [-1,1])G.box(s*(w/2+0.02),y+0.9,z,0.06,1.3,1.8,0x9fb8d0);
    for(let x=-w/2+1.5;x<w/2-1;x+=2.6)G.box(x,y+0.9,z0-0.02,1.8,1.3,0.06,0x9fb8d0);};
  tier(DY,15,-35,50);tier(DY+3.12,15,-33,47);tier(DY+6.24,13,-31,30);boxes.push([-7.6,-35.1,7.6,50.1,DY+9.5,DY-1]);
  const TOP=DY+9.36;
  P.box(0,TOP,-30,21,3,6,WHITE);for(let x=-9.5;x<=9.5;x+=1.9)G.box(x,TOP+1.2,-33.02,1.5,1.2,0.06,0x9fb8d0);  // the bridge, with its wings
  G.box(-10.52,TOP+1.5,-30,0.06,0.6,0.6,0xff3030);G.box(10.52,TOP+1.5,-30,0.06,0.6,0.6,0x30ff60);  // port (red) and starboard (green) lights
  P.box(0,TOP,24,6,7.5,9,funnel);P.box(0,TOP+7.5,24,6.1,1.2,9.1,0x222222);  // the funnel
  P.box(0,TOP,4,9,0.15,13,0x3fa3d9);P.box(0,TOP,4,10,0.12,14,0xe8e4dc);  // a pool on the sun deck
  for(let z=-8;z<=16;z+=3)for(const s of [-1,1])P.box(s*6.3,TOP+0.1,z,1.2,0.4,2,0xf4f1ea);
  P.box(0,DY,-52,0.5,12,0.5,0xdcdad4);G.box(0,DY+12,-52,0.5,0.5,0.5,0xffffff);  // a mast at the bow, with its light
  // lifeboats hanging over the walkways (above your head)
  for(const z of [-22,-10,2,14,26,38])for(const s of [-1,1]){P.box(s*8.6,DY+3.6,z,2,1.5,6.5,0xf08020);P.box(s*8.6,DY+5.1,z,2.1,0.25,6.6,0xf4f4f0);
    for(const d of [-2.5,2.5])P.box(s*7.9,DY+3.1,z+d,0.15,2.6,0.15,0x8a8f99);}
  // the bow: winches and a bench or two; the stern: rows of deck chairs (solid)
  for(const s of [-1,1]){P.box(s*3,DY,-56,2,1,2.4,0x3e444c);boxes.push([s*3-1,-57.2,s*3+1,-54.8,DY+1.2,DY-1]);}
  for(const s of [-1,1])for(const z of [-44,-40]){P.box(s*5,DY,z,0.7,0.5,2.4,0x8a5a3a);boxes.push([s*5-0.35,z-1.2,s*5+0.35,z+1.2,DY+0.6,DY-1]);}
  for(const x of [-7,-4,-1,2,5])for(const z of [55,59]){P.box(x+0.5,DY,z,1,0.35,1.8,0xf4f1ea);P.box(x+0.5,DY+0.35,z+0.8,1,0.6,0.15,0xf4f1ea);boxes.push([x,z-0.9,x+1,z+0.9,DY+0.8,DY-1]);}
  // deck lamps (lit at night through the night-light slots, moved with the ship)
  for(const z of [-45,-20,10,40,58])lamps.push([0,DY+5,z]);for(const z of [-15,15,45])for(const s of [-1,1])lamps.push([s*9,DY+2.8,z]);
  for(const [x,y,z] of lamps)G.box(x,y,z,0.5,0.15,0.5,0xfff1c4);
  // passengers and crew: in the deck chairs, on the bow benches, at the rails, round the pool, on the bridge
  const r=rng(seed),man=(x,y,z,fx,fz,pose,crew,sh)=>bakePerson(P,x,y,z,fx,fz,pose,r,crew,sh);
  for(const x of [-7,-4,-1,2,5])for(const z of [55,59])if(r()<0.5){man(x+0.5,DY,z+0.1,0,-1,'sit',false,0.35);boxes.push([x+0.1,z-0.5,x+0.9,z+0.5,DY+1.8,DY-1]);}
  for(const s of [-1,1])for(const z of [-44,-40])if(r()<0.6)man(s*5,DY,z,-s,0,'sit',false,0.5);
  for(const s of [-1,1])for(let z=-30;z<=46;z+=6+r()*5){if(s<0&&Math.abs(z)<6||r()<0.35)continue;man(s*9.4,DY,z,s,0,'lean');boxes.push([s*9.4-0.4,z-0.4,s*9.4+0.4,z+0.4,DY+1.8,DY-1]);}
  for(let i=0;i<3;i++){const x=(r()-0.5)*6,z=-50-r()*6;man(x,DY,z,0,-1,'stand');boxes.push([x-0.4,z-0.4,x+0.4,z+0.4,DY+1.8,DY-1]);}
  for(let z=-8;z<=16;z+=3)for(const s of [-1,1])if(r()<0.4)man(s*6.3,TOP+0.1,z+0.2,-s,0,'sit',false,0.4);
  man(0,TOP,-31.6,0,-1,'stand',true);man(4,TOP,-31.6,0,-1,'stand',true);
  return {P,G,boxes,lamps};
}
// the foam behind a moving ship: a white streak that fades out away from the stern
function wakeTex(){const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
  for(let y=0;y<256;y++){const a=0.85*Math.pow(1-y/256,1.6);for(let x=0;x<64;x++){const w=Math.abs(x-31.5)/32,edge=Math.max(0,1-Math.abs(w-(0.35+0.6*y/256))*4);
    g.fillStyle=`rgba(255,255,255,${(a*(0.35+0.65*edge)*(0.75+0.25*Math.random())).toFixed(3)})`;g.fillRect(x,y,1,1);}}
  return canvasTex(c);}
// a crossing from terminal A to terminal B: points [x, z, heading] about every 2 m, and the distance to each
function shipPath(A,B){
  const pts=[],W=(T,u,v)=>[T.x+T.s*u,T.z0+T.s*v],add=(T,u,v,du,dv)=>{const [x,z]=W(T,u,v);pts.push([x,z,Math.atan2(-T.s*du,-T.s*dv)]);};
  const V=SHIP_V,R=SHIP_R,U=SHIP_RUN,st=2/R;
  for(let u=0;u<U;u+=2)add(A,u,V,1,0);
  for(let a=0;a<Math.PI/2;a+=st)add(A,U+R*Math.sin(a),V+R*(1-Math.cos(a)),Math.cos(a),Math.sin(a));
  const [x0,z0]=W(A,U+R,V+R),[x1,z1]=W(B,-U-R,V+R),L=Math.hypot(x1-x0,z1-z0),h=Math.atan2(-(x1-x0),-(z1-z0));
  for(let d=0;d<L;d+=2)pts.push([x0+(x1-x0)*d/L,z0+(z1-z0)*d/L,h]);
  for(let b=0;b<Math.PI/2;b+=st)add(B,-U-R*Math.cos(b),V+R*(1-Math.sin(b)),Math.sin(b),-Math.cos(b));
  for(let u=-U;u<=0.001;u+=2)add(B,u,V,1,0);
  const s=[0];for(let i=1;i<pts.length;i++)s.push(s[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const len=s[s.length-1],C=SAIL.cross,a=SHIP_ACC,disc=C*C-4*len/a,vmax=disc>0?(C-Math.sqrt(disc))*a/2:len/C*1.2;
  return {pts,s,len,vmax,ta:vmax/a};
}
const SHIP_PATHS=[shipPath(TERMS[0],TERMS[1]),shipPath(TERMS[1],TERMS[0])];
// where along a crossing (metres) t seconds after leaving, and how fast
function shipPathAt(P,t,out){
  const C=SAIL.cross,a=SHIP_ACC,vm=P.vmax,ta=P.ta;
  let d,v;if(t<ta){d=0.5*a*t*t;v=a*t;}else if(t<C-ta){d=0.5*a*ta*ta+vm*(t-ta);v=vm;}else{const r=C-t;d=P.len-0.5*a*r*r;v=a*r;}
  d=clamp(d,0,P.len);let lo=0,hi=P.s.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(P.s[m]<=d)lo=m;else hi=m;}
  const f=(d-P.s[lo])/Math.max(1e-6,P.s[hi]-P.s[lo]),A=P.pts[lo],B=P.pts[hi];
  out.x=A[0]+(B[0]-A[0])*f;out.z=A[1]+(B[1]-A[1])*f;out.h=A[2]+wrapA(B[2]-A[2])*f;out.v=v;return out;}
// where ship i is now: position, heading, speed, the terminal it's standing at (or null at sea), seconds to departure
function shipAt(S,out){
  const ph=((sailNow()-S.off)%SAIL.loop+SAIL.loop)%SAIL.loop,C=SAIL.cross,half=SAIL.loop/2;
  const leg=ph<half?0:1,t=ph-leg*half;  // leg 0: Pocket City to Port Amber, 1: back
  if(t<C){shipPathAt(SHIP_PATHS[leg],t,out);out.dock=null;out.to=TERMS[1-leg];out.arrive=sailNow()+C-t;}
  else{shipPathAt(SHIP_PATHS[leg],C,out);out.v=0;out.dock=TERMS[1-leg];out.depart=sailNow()+half-t;out.to=TERMS[leg];}
  return out;}

function buildShips(){
  const tex=wakeTex();
  for(const S of SHIPS){const m=buildShipModel(S.funnel,hash2(S.name.length,S.off));
    const g=new THREE.Group(),pm=new THREE.Mesh(m.P.build(),propMat),gm=new THREE.Mesh(m.G.build(),glowMat);pm.castShadow=true;pm.receiveShadow=true;
    const wm=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:0}),wake=new THREE.Mesh(new THREE.PlaneGeometry(30,150),wm);
    wake.rotation.x=-Math.PI/2;wake.position.set(0,SEA_Y+0.04,SHIP_HL+70);
    g.add(pm,gm,wake);scene.add(g);
    Object.assign(S,{g,wake,deck:{y:SHIP_DECK.y,boxes:m.boxes},lampsLocal:m.lamps,x:0,z:0,h:0,v:0,dock:null,raised:[],boxes:[],lamps:[],built:true,near:()=>false,wasDock:null});
    STRUCTS.push(S);}  // (only for its night lights)
}
// a ship's horn: two long, deep blasts, heard a long way off
function shipHorn(S){
  if(!actx)return;const d=Math.hypot(S.x-camera.position.x,S.z-camera.position.z),vol=0.16*Math.pow(clamp(1-d/1400,0,1),1.5);if(vol<0.004)return;
  const v=hornVoice(0.3),t=actx.currentTime;
  for(const [t0,len] of [[0,1.6],[2.2,1.6]]){v.g.gain.setValueAtTime(0,t+t0);v.g.gain.linearRampToValueAtTime(vol,t+t0+0.12);v.g.gain.setValueAtTime(vol,t+t0+len);v.g.gain.linearRampToValueAtTime(0,t+t0+len+0.3);}
  v.os.forEach(o=>o.stop(t+4.2));}
const _sh={};
function updateShips(dt){
  if(!SHIPS[0].g)buildShips();
  const cx=camera.position.x,cz=camera.position.z;
  for(const S of SHIPS){shipAt(S,_sh);
    if(S.wasDock&&!_sh.dock)shipHorn(S);S.wasDock=_sh.dock;  // casting off
    Object.assign(S,{x:_sh.x,z:_sh.z,h:_sh.h,v:_sh.v,dock:_sh.dock,depart:_sh.depart,arrive:_sh.arrive,to:_sh.to});
    S.g.position.set(S.x,0,S.z);S.g.rotation.y=S.h;S.g.visible=Math.hypot(S.x-cx,S.z-cz)<1600;
    S.wake.material.opacity=clamp(S.v/12,0,1)*0.8;S.wake.visible=S.v>0.3;
    const c=Math.cos(S.h),s=Math.sin(S.h);S.lamps.length=0;
    if(S.g.visible)for(const [x,y,z] of S.lampsLocal)S.lamps.push(S.x+x*c+z*s,y,S.z-x*s+z*c,12,0.45);}
}
// the world position of a point in a ship's frame
const shipToWorld=(S,lx,lz)=>[S.x+lx*Math.cos(S.h)+lz*Math.sin(S.h),S.z-lx*Math.sin(S.h)+lz*Math.cos(S.h)];

/* ---- going aboard ---- */
// a ship standing at the terminal you're at, with you by its gate
function boardableShip(){
  if(player.car||player.inside||player.deck||player.ship||player.y>1.5)return null;
  for(const S of SHIPS){if(!S.dock)continue;const T=S.dock,gx=T.x,gz=T.z0+T.s*(BERTH_V-1.2);if(Math.hypot(player.x-gx,player.z-gz)<3.5)return S;}
  return null;}
function boardShip(S){
  fadeSwap(()=>{const p=player;p.ship={S,lx:-SHIP_HW+2,lz:0,ly:SHIP_DECK.y,lh:-Math.PI/2,lastH:S.h,view:'in'};p.vy=0;
    const [x,z]=shipToWorld(S,p.ship.lx,p.ship.lz);p.x=x;p.z=z;p.y=SHIP_DECK.y;cam.yaw=S.h-Math.PI/2;cam.pitch=0.15;
    carThud(0.05);toast('Welcome aboard the '+S.name+' · sails for '+S.to.name+' at '+clockStr(S.depart)+' · V: see the whole ship');});}
const nearGangway=()=>player.ship&&Math.hypot(player.ship.lx+SHIP_HW-1,player.ship.lz)<4;
function shipExit(){
  const P=player.ship,S=P.S;
  if(!S.dock){toast('The '+S.name+' is at sea: it docks at '+clockStr(S.arrive));return;}
  if(!nearGangway()){toast('Go ashore at the gangway: the yellow gate, port side, in the middle of the ship');return;}
  fadeSwap(()=>{const T=S.dock,p=player;p.ship=null;p.ticket=null;  // (your ticket's used)p.x=T.x;p.z=T.z0+T.s*(BERTH_V-2.2);p.y=0.2;p.vy=0;p.h=Math.atan2(0,T.s);cam.yaw=p.h;
    p.man.g.position.set(p.x,p.y,p.z);p.man.g.rotation.y=p.h;toast('Welcome to '+T.name);});}
// walking on the moving deck: you keep your place in the ship's own frame; each frame walk() runs in that frame
// (its deck mode: the ship's S.deck boxes, a flat floor), then you're put back in the world where the ship now is
function shipStep(dt,inp){
  const P=player.ship,S=P.S,p=player;cam.yaw+=wrapA(S.h-P.lastH);P.lastH=S.h;  // (your view turns with the ship)
  const yaw=cam.yaw;p.x=P.lx;p.z=P.lz;p.y=P.ly;p.h=P.lh;p.deck=S.deck;cam.yaw=yaw-S.h;
  walk(dt,P.view==='in'?inp:{x:0,y:0});
  P.lx=p.x;P.lz=p.z;P.ly=p.y;P.lh=p.h;p.deck=null;cam.yaw=yaw;
  const [x,z]=shipToWorld(S,P.lx,P.lz);p.x=x;p.z=z;p.h=P.lh+S.h;p.man.g.position.set(x,p.y,z);p.man.g.rotation.y=p.h;}
const toggleShipView=()=>{const P=player.ship;P.view=P.view==='in'?'out':'in';};
// aboard: the usual camera behind you (kept out of the cabins), or (V) a wide view circling the whole ship
const _scv=new THREE.Vector3();
function shipCamera(dt){
  const P=player.ship,S=P.S,p=player,pit=clamp(cam.pitch,-0.2,1.2);
  if(P.view==='out'){const d=150;camera.position.set(S.x+Math.sin(cam.yaw)*Math.cos(pit)*d,6+Math.max(0.15,pit)*d*0.6,S.z+Math.cos(cam.yaw)*Math.cos(pit)*d);camera.lookAt(S.x,8,S.z);p.man.g.visible=true;return;}
  const ty=p.y+1.7,dx=Math.sin(cam.yaw)*Math.cos(pit),dy=Math.sin(pit),dz=Math.cos(cam.yaw)*Math.cos(pit),c=Math.cos(S.h),s=Math.sin(S.h);let d=5.5;
  for(let k=1;k<=5.5;k+=0.4){const wx=p.x+dx*k,wz=p.z+dz*k,y=ty+dy*k,lx=(wx-S.x)*c-(wz-S.z)*s,lz=(wx-S.x)*s+(wz-S.z)*c;
    if(S.deck.boxes.some(b=>y<b[4]+1.5&&y>b[5]&&lx>b[0]-0.3&&lx<b[2]+0.3&&lz>b[1]-0.3&&lz<b[3]+0.3&&b[4]>SHIP_DECK.y+3)){d=Math.max(1.2,k-0.5);break;}}
  camera.position.set(p.x+dx*d,ty+dy*d,p.z+dz*d);camera.lookAt(_scv.set(p.x,ty,p.z));p.man.g.visible=true;}

/* ---- tickets ---- */
// the free window at the ticket desk (v 22): E there buys a ticket for the next sailing from this terminal. The
// yellow gate only lets you aboard with a ticket for the ship standing there; it's used up when you go ashore
const tickWin=T=>[T.x+T.s*-26.6,T.z0+T.s*22];
function nearTicketDesk(){
  if(player.car||player.ship||player.inside||player.deck||player.y>1)return null;
  for(const T of TERMS){if(!T.built)continue;const [x,z]=tickWin(T);if(Math.hypot(player.x-x,player.z-z)<1.8)return T;}
  return null;}
const sameSail=(a,b)=>Math.abs(((a-b)%1440+2160)%1440-720)<1;  // (two times of day, allowing for midnight)
const validTicket=S=>!!player.ticket&&player.ticket.from===S.dock.name&&sameSail(player.ticket.sail,S.depart);
function buyTicket(T){
  const dep=nextSailing(sailNow())%1440,tk=player.ticket;
  if(tk&&tk.from===T.name&&sameSail(tk.sail,dep)){toast('You already have a ticket for the '+clockStr(dep)+' sailing to '+T.dest);return;}
  player.ticket={from:T.name,to:T.dest,sail:dep};carThud(0.03);
  const S=SHIPS.find(s=>s.dock===T);
  toast('One ticket to '+T.dest+', the '+clockStr(dep)+' sailing · '+(S?'the '+S.name+' is boarding now at the yellow gate':'the ship comes in at '+clockStr(dep-SAIL.dwell)));}
function noTicket(S){const tk=player.ticket;
  toast(tk&&tk.from===S.dock.name?'Your ticket was for the '+clockStr(tk.sail)+' sailing, which has gone. Buy a new one at the ticket desk inside':'You need a ticket: buy one at the ticket desk inside the terminal');}

/* ---- passengers walking through the terminals ---- */
// When a ship comes in, its passengers walk off through the gate, through the hall and out onto the walkway or
// quay, where they become ordinary shore walkers; while it's in, people walking past sometimes go in and board.
// They're the crowd's people (js/people.js) with p.tw = {pts, i, x, z, end: 'board' | 'line', lk}: walk the points in turn.
const termLines=T=>T.s>0?[['prom',-5.5],['walk',-9]]:[['qedge',-6.4]];  // the shore lines outside (v)
const termPt=(T,u,v)=>[T.x+T.s*u,T.z0+T.s*v];
const termRoute=(T,du)=>[[0,BERTH_V+0.6],[du*0.5,BERTH_V-3],[du,38],[du,30],[du,10],[du,2]].map(([u,v])=>termPt(T,u,v));  // gate to the shore-side doors
function termPedStep(p,dt){
  const w=p.tw,[tx,tz]=w.pts[w.i],dx=tx-w.x,dz=tz-w.z,d=Math.hypot(dx,dz),v=1.3;
  if(d<0.3){w.i++;if(w.i<w.pts.length)return [w.x,w.z,w.h||0,0];
    if(w.end==='board'){p.ok=false;p.man.g.visible=false;p.tw=null;return null;}
    const cx=Math.floor(w.x/CH),cz=Math.floor(w.z/CH),ox=(cx+0.5)*CH,oz=(cz+0.5)*CH,ln=SHORE_LINES[w.lk];  // out on the line: walk on along it
    Object.assign(p,{key:cx+','+cz,ox,oz,ln,lk:w.lk,s:w.x-ox,dir:R0()<0.5?-1:1,lat:0,latT:0,offx:0,offz:w.z-(oz+ln),tw:null});return [w.x,w.z,w.h||0,0];}
  w.x+=dx/d*Math.min(d,v*dt);w.z+=dz/d*Math.min(d,v*dt);w.h=Math.atan2(-dx,-dz);return [w.x,w.z,w.h,v];}
function termArrival(T){
  const p=peds.find(q=>!q.tw&&!q.bus&&!q.cr&&(!q.ok||Math.hypot(q.man.g.position.x-player.x,q.man.g.position.z-player.z)>110));if(!p)return;
  const du=(R0()<0.5?-12:12)+(R0()-0.5)*1.6,[lk,vl]=pick(termLines(T),R0),pts=termRoute(T,du).concat([termPt(T,du+(R0()-0.5)*6,vl)]);
  Object.assign(p,{ok:true,key:Math.floor(T.x/CH)+','+(T.s>0?COAST_CZ:FAR_CZ),tw:{pts,i:1,x:pts[0][0],z:pts[0][1],end:'line',lk},bus:null,cr:null,
    offx:0,offz:0,panic:0,hy:0,vy:0,lat:0,latT:0,blockT:0,crCool:4,busCool:30});p.man.g.visible=true;}
function termBoarder(T){
  const lks=termLines(T).map(l=>l[0]),row=T.s>0?COAST_CZ:FAR_CZ;
  const c=peds.filter(q=>q.ok&&!q.tw&&!q.bus&&!q.cr&&q.ln!==null&&lks.includes(q.lk)&&Math.round(q.oz/CH-0.5)===row&&Math.abs(q.man.g.position.x-T.x)<60);if(!c.length)return;
  const p=pick(c,R0),g=p.man.g.position,du=(R0()<0.5?-12:12)+(R0()-0.5)*1.6;
  const pts=[[T.x+T.s*du,g.z]].concat(termRoute(T,du).reverse());
  p.tw={pts,i:0,x:g.x,z:g.z,end:'board'};p.offx=p.offz=0;}
// each frame, at a terminal near you with a ship in: people off, people on
function termLife(T,dt){
  const S=SHIPS.find(s=>s.dock===T);if(!S){T.life=null;return;}
  const since=SAIL.dwell-(S.depart-sailNow());if(!T.life||T.life.S!==S)T.life={S,arr:0,ca:0,cb:8};const L=T.life;
  L.ca-=dt;if(since<75&&L.arr<12&&L.ca<=0){termArrival(T);L.arr++;L.ca=2+R0()*2.5;}
  L.cb-=dt;if(since>12&&S.depart-sailNow()>8&&L.cb<=0){termBoarder(T);L.cb=3+R0()*4;}}

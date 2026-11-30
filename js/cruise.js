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

/* building a terminal */
function buildTerminal(T){
  T.built=true;
  const P=new GB(),B=new GB(),G=new GB(),CONC=0xc9c3b6,WHITE=0xf2efe8,DARK=0x3e444c,WOOD=0x8a5a3a;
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
  {const [x0,z0,x1,z1]=rect(-U1,V0,U1,V1),q=[[x0,H+0.2,z0],[x1,H+0.2,z0],[x1,H+0.2,z1],[x0,H+0.2,z1]];P.quad(q,[0,1,0],0xf4f1ea);}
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

  const pm=new THREE.Mesh(P.build(),propMat),bm=new THREE.Mesh(B.build(),facadeMat),gm=new THREE.Mesh(G.build(),glowMat);
  for(const m of [pm,bm]){m.castShadow=true;m.receiveShadow=true;}
  // the departures board: a canvas that's redrawn when its text changes
  const cv=document.createElement('canvas');cv.width=512;cv.height=256;T.cv=cv;T.tex=canvasTex(cv);
  const bd=new THREE.Mesh(new THREE.PlaneGeometry(6.4,3.2),new THREE.MeshBasicMaterial({map:T.tex}));
  const [bx,bz]=W(0,V0-0.25);bd.position.set(bx,5.55,bz);bd.rotation.y=T.s>0?Math.PI:0;
  T.meshes.push(pm,bm,gm,bd);scene.add(pm,bm,gm,bd);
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
    for(const m of T.meshes)m.visible=near;if(near)termBoard(T);}
}

/* the shore blocks in front of Pocket City's terminal: a promenade with a gap in the sea wall's railing */
function terminalShore(k){
  const {P}=k,g0=TERM_X-TERM_U-k.ox,g1=TERM_X+TERM_U-k.ox;
  walkway(k,12,-23.4);P.box(0,-2.4,-21.7,80,2.6,0.6,0xb8ae9c);
  for(const [a,b] of [[-40,Math.max(-40,g0)],[Math.min(40,g1),40]]){if(b-a<0.5)continue;const m=(a+b)/2,w=b-a;
    for(let x=a;x<=b;x+=2.5)P.box(x,0.2,-22.2,0.1,1.1,0.1,0xe8e8e8);
    P.box(m,1.25,-22.2,w,0.07,0.07,0xe8e8e8);P.box(m,0.75,-22.2,w,0.05,0.05,0xe8e8e8);solid(k,m,-22.2,w/2,0.2,1.3);}
}

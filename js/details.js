/* ---------- small details: street clutter ---------- */
// Things along the pavements of city, town, residential, industrial and park blocks: fire hydrants, rubbish bins,
// post boxes, newspaper boxes, phone boxes, bike racks and parking meters. All baked into the block's prop mesh
// (k.P, lit bits on k.G), so they cost no draw calls. Each stands in the strip between the walking line (±32) and
// the kerb (±34), at one of a few spots along each side (CL_SLOTS, clear of the street trees at ±7 and ±21), and
// only where nothing solid is already there (a tree moved by a lane, a bus shelter) and no lane reaches the kerb.
// Choices come from posRand, not the block's r(), so adding them doesn't change the rest of the city's layout.
// Each is solid, and people on the pavement step round them (clutterBlocked in pedSpotFree, from ch.clutter).
const CL_SLOTS=[-26,-14,0,14,26],CL_AT=33.35;
// how many things stand along each side, by district (a share of the slots), and which kinds
const CL_MIX={downtown:[0.85,['bin','hyd','news','meter','meter','phone','rack','post','bin']],
  city:[0.6,['bin','hyd','news','meter','post','rack','phone','bin']],
  oldtown:[0.45,['bin','hyd','post','rack','news']],
  residential:[0.3,['bin','hyd','post','bin']],
  industrial:[0.25,['hyd','bin','hyd']],
  park:[0.4,['bin','bin','hyd','rack']]};
function streetClutter(k,cx,cz,dist){
  const mix=CL_MIX[k.type==='park'?'park':dist]||CL_MIX[k.type]||CL_MIX.city,town=(cityAt(cx,cz)||{}).town,out=k.clutter=[];
  const hit=(x0,z0,x1,z1)=>k.boxes.some(b=>b[0]<x1&&b[2]>x0&&b[1]<z1&&b[3]>z0);
  for(const [sx,sz] of [[1,0],[-1,0],[0,1],[0,-1]])CL_SLOTS.forEach((t,i)=>{
    const lx=sx?sx*CL_AT:t,lz=sz?sz*CL_AT:t,wx=k.ox+lx,wz=k.oz+lz,q=posRand(wx,wz,7);
    if(q>mix[0]*(town?0.6:1))return;
    let kind=mix[1][Math.floor(posRand(wx,wz,8)*mix[1].length)];
    if(town&&(kind==='meter'||kind==='phone'||kind==='news'))kind='bin';  // (towns: no meters, phone boxes or papers)
    const along=sx?[0,1]:[1,0],hl=kind==='rack'?1.3:kind==='phone'?0.6:0.4;  // (half its length along the kerb)
    const [hx,hz]=sx?[0.45,hl]:[hl,0.45];
    if(hit(wx-hx-0.4,wz-hz-0.4,wx+hx+0.4,wz+hz+0.4))return;  // a tree, a shelter, a fence already there
    if(k.lanes.some(l=>laneDist(wx,wz,l)<LANE_W/2+1.5)||mtBlocked(wx,wz))return;  // a lane's mouth, a metro station's stairs
    clutterItem(k,kind,lx,lz,sx,sz,along,posRand(wx,wz,9));
    out.push([wx-hx,wz-hz,wx+hx,wz+hz,kind]);});
}
// one thing at (lx, lz) on the side (sx, sz) of the block (pointing out to the street), along = the kerb's direction
function clutterItem(k,kind,lx,lz,sx,sz,along,q){const {P,G}=k,ox=sx||0,oz=sz||0,[ax,az]=along,D=0x3e444c;
  const at=(u,v)=>[lx+ax*u+ox*v,lz+az*u+oz*v];  // (u along the kerb, v out toward the street)
  const box=(u,y,v,lu,h,lv,col,g=P)=>{const [x,z]=at(u,v);g.box(x,y,z,ax?lu:lv,h,ax?lv:lu,col);};
  if(kind==='hyd'){const col=q<0.7?0xc8322b:0xe0b52a;  // a fire hydrant (mostly red, some yellow)
    P.cyl(lx,0.2,lz,0.17,0.12,D,8);P.cyl(lx,0.32,lz,0.13,0.42,col,8,0.12);P.blob(lx,0.66,lz,0.27,0.2,0.27,col,{seg:8,rings:3});
    P.cyl(lx,0.82,lz,0.04,0.06,col,6);
    for(const s of [-1,1]){const [a,b]=at(s*0.12,0),[c,d]=at(s*0.21,0);P.tube(a,0.58,b,c,0.58,d,0.055,0.055,col,6,{top:true});}
    {const [a,b]=at(0,0.12),[c,d]=at(0,0.22);P.tube(a,0.5,b,c,0.5,d,0.07,0.07,col,6,{top:true});}
    solid(k,lx,lz,0.2,0.2,0.9);}
  else if(kind==='bin'){const col=q<0.5?0x2f5d3a:q<0.8?0x3b3f46:0x2d4f7c;  // a litter bin on a post, or a round street bin
    if(q<0.4){P.cyl(lx,0.2,lz,0.3,0.85,col,10,0.32);P.cyl(lx,1.05,lz,0.34,0.08,0x6b6f7a,10);P.blob(lx,1.1,lz,0.6,0.16,0.6,0x6b6f7a,{seg:10,rings:3});}
    else{P.cyl(lx,0.2,lz,0.05,1.0,D,6);P.cyl(lx,0.45,lz,0.25,0.65,col,10,0.27);P.cyl(lx,1.08,lz,0.28,0.05,0x8a9098,10);box(0,0.92,0.27,0.24,0.12,0.02,0x1d2026);}
    solid(k,lx,lz,0.32,0.32,1.2);}
  else if(kind==='post'){const col=0xb3201c;  // a pillar box: red, a dark slot facing the pavement, a black foot
    P.cyl(lx,0.2,lz,0.3,0.12,0x1d2026,10);P.cyl(lx,0.32,lz,0.27,1.05,col,12);P.blob(lx,1.2,lz,0.6,0.32,0.6,col,{seg:12,rings:4});
    P.cyl(lx,1.33,lz,0.3,0.06,col,12);box(0,1.05,-0.27,0.3,0.06,0.03,0x1d2026);box(0,0.8,-0.275,0.2,0.14,0.02,0xf2f2f2);
    solid(k,lx,lz,0.3,0.3,1.5);}
  else if(kind==='news'){  // two or three newspaper boxes in a row, each a colour, a window showing the front page
    const cols=[0x2f63a8,0xd8d4c8,0xc8322b,0x3f9e57],n=q<0.5?2:3;
    for(let i=0;i<n;i++){const u=(i-(n-1)/2)*0.52,c=cols[Math.floor(posRand(lx+i,lz,3)*cols.length)];
      box(u,0.2,0,0.08,0.4,0.08,D);box(u,0.6,0,0.46,0.5,0.42,c);box(u,1.1,0,0.48,0.06,0.44,shade(c,0.75));
      box(u,0.72,-0.215,0.34,0.26,0.01,0xe8e6df);box(u,0.98,-0.215,0.34,0.05,0.01,0x1d2026);}
    solid(k,lx,lz,ax?n*0.26:0.22,ax?0.22:n*0.26,1.2);}
  else if(kind==='meter'){  // two parking meters by the kerb (a post and a grey head with a little lit screen)
    for(const u of [-0.25,0.25]){const [x,z]=at(u,0.35);P.cyl(x,0.2,z,0.04,1.05,0x6b6f7a,6);P.box(x,1.22,z,0.18,0.3,0.18,0x8a9098);
      P.blob(x,1.47,z,0.18,0.1,0.18,0x8a9098,{seg:6,rings:2});const [a,b]=at(u,0.25);G.box(a,1.32,b,ax?0.09:0.01,0.06,ax?0.01:0.09,0x9fe0a0);}
    solid(k,...at(0,0.35),ax?0.35:0.12,ax?0.12:0.35,1.55);}
  else if(kind==='phone'){  // a phone box: a red or grey frame, glass all round, a lit sign and a light inside
    const col=q<0.55?0xb3201c:0x5a6068,gl=0x9fb6c4;
    box(0,0.2,0,1.0,0.12,1.0,shade(col,0.8));
    for(const a of [-1,1])for(const b of [-1,1])box(a*0.45,0.32,b*0.45,0.1,2.1,0.1,col);
    for(const [u,v,lu,lv] of [[0,0.45,0.8,0.02],[0,-0.45,0.8,0.02],[0.45,0,0.02,0.8],[-0.45,0,0.02,0.8]])box(u,0.95,v,lu,1.4,lv,gl);
    for(const [u,v,lu,lv] of [[0,0.45,0.8,0.08],[0,-0.45,0.8,0.08],[0.45,0,0.08,0.8],[-0.45,0,0.08,0.8]]){box(u,0.32,v,lu,0.6,lv,col);box(u,2.32,v,lu,0.1,lv,col);}
    box(0,2.42,0,1.06,0.22,1.06,col);P.blob(lx,2.6,lz,0.9,0.18,0.9,col,{seg:8,rings:3,n:3});
    for(const [u,v,lu,lv] of [[0,0.535,0.7,0.01],[0,-0.535,0.7,0.01],[0.535,0,0.01,0.7],[-0.535,0,0.01,0.7]])box(u,2.45,v,lu,0.15,lv,0xfff4d0,G);
    box(0,2.2,0,0.3,0.05,0.3,0xffffff,G);box(0.2,1.1,0.3,0.25,0.4,0.12,0x2b2f36);
    solid(k,lx,lz,0.5,0.5,2.7);}
  else if(kind==='rack'){  // a bike rack: four steel hoops
    for(let i=0;i<4;i++){const u=-0.9+i*0.6,pts=[];
      for(let j=0;j<=6;j++){const t=j/6*Math.PI,v=-Math.cos(t)*0.3;const [x,z]=at(u,v);pts.push([x,0.2+Math.sin(t)*0.75,z]);}
      for(let j=0;j<6;j++)P.tube(...pts[j],...pts[j+1],0.03,0.03,0x8a9098,5);}
    solid(k,lx,lz,ax?1.2:0.35,ax?0.35:1.2,0.95);}
}
// is (x, z) in a piece of street clutter? (for people on the pavement: js/people.js)
function clutterBlocked(x,z){const ch=chunks.get(Math.floor(x/CH)+','+Math.floor(z/CH));if(!ch||!ch.clutter)return false;
  for(const r of ch.clutter)if(x>r[0]-0.15&&x<r[2]+0.15&&z>r[1]-0.15&&z<r[3]+0.15)return true;return false;}

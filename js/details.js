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

/* ---------- small details: rooftops ---------- */
// The flat roof of a tower nobody goes up to (offices have their own walkable roof: officeRoof in js/world.js):
// air-conditioning units with a fan on top, vent pipes, sometimes an old wooden water tank on legs (not on glass
// towers), a satellite dish, and on tall towers an antenna mast with a red light. (px, pz, w, d: the roof's middle
// and size; top: its height.) Chosen by posRand, so the block's r() is untouched. Nothing up there is solid.
function roofKit(k,px,pz,w,d,top,floors,fs){if(w<5||d<5)return;const {P,G}=k,X=k.ox+px,Z=k.oz+pz,q=n=>posRand(X,Z,20+n),D=0x3e444c;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]],s0=Math.floor(q(0)*4),cs=[0,1,2,3].map(i=>corners[(i+s0)%4]);
  const bb=roofBillboard(k,px,pz,w,d,top,floors,fs),tank=!bb&&fs!=='glass'&&floors>=4&&floors<=14&&w>=9&&d>=9&&q(1)<0.55;  // (a billboard or a water tank)
  const nAc=1+Math.floor(q(2)*3);
  cs.forEach(([a,b],i)=>{const x=px+a*(w/2-(tank&&i===0?2.4:1.6)),z=pz+b*(d/2-(tank&&i===0?2.4:1.6));
    if(tank&&i===0){  // the water tank: a wooden barrel with iron hoops and a pointed lid, on a steel frame
      for(const u of [-0.9,0.9])for(const v of [-0.9,0.9])P.box(x+u,top,z+v,0.14,1.8,0.14,D);
      P.box(x,top+1.8,z,2.4,0.15,2.4,0x55585f);P.cyl(x,top+1.95,z,1.25,2.6,0x8a6a45,10,1.3);
      for(const y of [0.5,1.5,2.4])P.cyl(x,top+1.95+y,z,1.32,0.08,0x3a3530,10);
      P.cyl(x,top+4.55,z,1.38,1.0,0x6b5640,10,0.08);return;}
    if(i<=nAc){const ax=q(3+i)<0.5;  // an air-conditioning unit, its fan facing up
      P.box(x,top,z,ax?1.6:1.2,1.0,ax?1.2:1.6,0xb8bcc2);P.box(x,top+1.0,z,ax?1.6:1.2,0.05,ax?1.2:1.6,0x8a9098);
      P.cyl(x,top+1.03,z,0.42,0.05,0x2b2f36,10);P.cyl(x,top+1.08,z,0.08,0.04,0x8a9098,6);}
    else if(q(8)<0.6){P.cyl(x,top,z,0.15,0.9,0x8a9098,6);P.cyl(x+0.5,top,z+0.3,0.11,0.6,0x8a9098,6);P.cyl(x,top+0.9,z,0.2,0.08,0x6b6f7a,6);}});  // vent pipes
  if(q(9)<0.45){const x=px+(q(10)-0.5)*w*0.4,z=pz+(q(11)-0.5)*d*0.4,a=q(12)*6.28,dx=Math.sin(a)*0.35,dz=Math.cos(a)*0.35;  // a satellite dish
    P.cyl(x,top,z,0.07,0.9,D,6);P.tube(x,top+1.25,z,x+dx,top+0.95,z+dz,0.62,0.05,0xe8e8e4,10,{bot:true});P.tube(x,top+1.1,z,x-dx*1.4,top+1.5,z-dz*1.4,0.02,0.02,D,4);}
  if(floors>12&&q(13)<0.6){const H=6+q(14)*7,x=px+(q(15)-0.5)*w*0.3,z=pz+(q(16)-0.5)*d*0.3;  // an antenna mast
    P.box(x,top,z,0.9,0.4,0.9,0x8a9098);P.tube(x,top+0.4,z,x,top+H,z,0.16,0.05,0xc8ccd2,5);
    for(const y of [0.45,0.7])P.box(x,top+H*y,z,1.2,0.05,0.05,0xc8ccd2);G.box(x,top+H,z,0.25,0.25,0.25,0xff3030);}}
// a house's chimney: a brick stack through the roof near one gable end, a cap and one or two pots, sometimes a TV
// aerial on the ridge. (x, z: the house's middle; sx, sz: its walls; h: the wall height; rh: the roof's height;
// alongX: the ridge runs along x.) Its top goes in k.chimneys, where the smoke comes from (js/details.js).
const CHIM_COLS=[0x9a5a44,0x8a4c3a,0xa86b52,0x7d746a];
function chimney(k,x,z,sx,sz,h,rh,alongX){const {P}=k,X=k.ox+x,Z=k.oz+z,q=n=>posRand(X,Z,40+n);
  const L=alongX?sx:sz,e=(q(0)<0.5?-1:1)*(L/2-1.1),c=(q(1)<0.5?-1:1)*0.8,cx=x+(alongX?e:c),cz=z+(alongX?c:e),top=0.2+h+rh+0.5,col=CHIM_COLS[Math.floor(q(2)*4)];
  P.box(cx,0.2+h,cz,0.8,top-0.2-h,0.8,col);P.box(cx,top,cz,0.95,0.15,0.95,shade(col,0.8));
  const pots=q(3)<0.5?1:2;for(let i=0;i<pots;i++){const o=pots>1?(i-0.5)*0.36:0;P.cyl(cx+(alongX?0:o),top+0.15,cz+(alongX?o:0),0.12,0.35,0xb8653f,6,0.1);}
  (k.chimneys||(k.chimneys=[])).push(k.ox+cx,top+0.5,k.oz+cz);
  if(q(4)<0.35){const ax=x-(alongX?e*0.5:0),az=z-(alongX?0:e*0.5),y=0.2+h+rh;  // a TV aerial on the ridge
    P.cyl(ax,y,az,0.03,1.6,0x6b6f7a,4);for(const t of [0,0.3,0.6]){const l=0.9-t*0.6;P.box(ax,y+1.0+t,az,alongX?0.03:l,0.03,alongX?l:0.03,0x6b6f7a);}}}

/* ---------- small details: chimney smoke ---------- */
// Soft grey puffs rising from chimneys near the camera and drifting downwind (the clouds' wind, CLD.wx/wz, as hard as
// WIND_U.wK blows). House chimneys (ch.chimneys: x, y, z each, from chimney()) smoke only some of the time: a few by
// day, most in the evening, at night and first thing in the morning (and more on a cold, wet day); a factory
// chimney (ch.stacks) puffs thick smoke all working day. Each chimney decides by its own posRand and the hour, so it
// doesn't flicker on and off. One pool of points (dmgPoints from js/damage.js, drawn like the cars' smoke): one draw
// call, only while any show; nothing at all indoors. With the Simple weather setting there are fewer, shorter puffs.
const CSMK_R=230,CSMK_N=900;
let CSMK=null;
function chimneyOn(x,z,hour,factory){const q=posRand(x,z,77);
  if(factory)return hour>=6&&hour<20?q<0.9:q<0.35;
  const cold=hour<9||hour>=17,share=(cold?0.55:0.18)+rain*0.2;return q<share;}
function updateChimneySmoke(dt){
  if(!CSMK){CSMK=dmgPoints(CSMK_N,false);CSMK.mat.uniforms.c1.value.setRGB(0.32,0.32,0.34);}
  const S=CSMK,cp=camera.position,hour=dayT*24,wk=WIND_U.wK.value,vx=CLD.wx*(0.5+1.4*wk),vz=CLD.wz*(0.5+1.4*wk),lite=OPT.weather===0;
  if(!player.inside&&dt>0){const pcx=Math.floor(cp.x/CH),pcz=Math.floor(cp.z/CH),rr=Math.ceil(CSMK_R/CH);
    for(let a=-rr;a<=rr;a++)for(let b=-rr;b<=rr;b++){const ch=chunks.get((pcx+a)+','+(pcz+b));if(!ch)continue;
      for(const [L,f] of [[ch.chimneys,false],[ch.stacks,true]]){if(!L)continue;
        for(let i=0;i<L.length;i+=3){const x=L[i],y=L[i+1],z=L[i+2];if(Math.abs(x-cp.x)>CSMK_R||Math.abs(z-cp.z)>CSMK_R||!chimneyOn(x,z,hour,f))continue;
          const rate=(f?5:1.6)*(lite?0.5:1),key=i/3+(f?1000:0);ch.smk=ch.smk||{};ch.smk[key]=(ch.smk[key]||posRand(x,z,5))+dt*rate;
          while(ch.smk[key]>=1){ch.smk[key]--;const s=f?2.2:0.6;
            dmgEmit(S,x+(R0()-0.5)*s*0.5,y,z+(R0()-0.5)*s*0.5,vx*0.3+(R0()-0.5)*0.3,(f?1.6:0.9)+R0()*0.4,vz*0.3+(R0()-0.5)*0.3,(f?9:6)*(lite?0.6:1)*(0.8+R0()*0.4),f?0.35:0);
            S.k0[(S.next+S.N-1)%S.N]=s;}}}}}
  let live=0;const {P,V,age,life,size,a,k,k0}=S;
  for(let i=0;i<S.N;i++){if(life[i]<=0){a[i]=0;continue;}age[i]+=dt;const t=age[i]/life[i];if(t>=1){life[i]=0;a[i]=0;continue;}live++;
    const e=Math.min(1,dt*0.6);V[i*3]+=(vx-V[i*3])*e;V[i*3+2]+=(vz-V[i*3+2])*e;V[i*3+1]*=Math.exp(-dt*0.25);  // (carried off by the wind, slowing as it rises)
    P[i*3]+=V[i*3]*dt;P[i*3+1]+=V[i*3+1]*dt;P[i*3+2]+=V[i*3+2]*dt;
    size[i]=k0[i]*(1+t*6);a[i]=(k[i]>0?0.62:0.5)*Math.min(1,t*6)*(1-t)*(1-t*0.5);}
  S.pts.visible=live>0;if(live)for(const n of ['position','psize','palpha','pk'])S.G.attributes[n].needsUpdate=true;
  S.mat.uniforms.c0.value.copy(scene.fog.color).multiplyScalar(0.75).addScalar(0.22);}  // (lit like the haze round it: a darker grey at night)

/* ---------- small details: billboards and adverts ---------- */
// Made-up brands (AD_LIST: words, background, lettering, a stripe) on three kinds of advert, all vertex colours and
// lit AGLYPH letters on k.G (so they glow at night), no textures or draw calls: painted ads on the side walls of
// brick and plaster towers (wallAd; downtown they're lit screens: the whole panel on k.G), billboards on the roofs of
// mid-rise buildings facing the street (from roofKit) and big double-sided billboards on legs beside the highways,
// facing the traffic (hwBillboard). Billboards have lamps on arms over the panel that light it at night (k.hlamps).
// Chosen by posRand, so the blocks' r() and layouts are untouched.
const AD_LIST=[['POCKET COLA',0xc8322b,0xffffff,0xffffff],['ZOOM TYRES',0xf2c230,0x1d2026,0x1d2026],['SUNNY JUICE',0xf28a1e,0xffffff,0x3f9e57],
  ['AMBER BANK',0x1f3a6b,0xf2c94c,0xf2c94c],['MEGA BURGER',0xd9372b,0xffd23a,0xffd23a],['RADIO 98',0x6b3fa0,0xffffff,0xf2a6e0],
  ['FRESH MART',0x2f8a46,0xffffff,0xf2c230],['FLY POCKET AIR',0x1a8c8c,0xffffff,0xffffff],['GLOW PHONES',0x1d2026,0x4fd2ff,0x4fd2ff],
  ['KINGSFORD ALE',0x6b3a22,0xf2d27a,0xf2d27a],['SAIL TO PORT AMBER',0x2d6fb8,0xffffff,0xf28a1e],['BRIGHT SMILE',0xf4f1ea,0x2d6fb8,0x2d6fb8]];
const adPick=q=>AD_LIST[Math.floor(q*AD_LIST.length)%AD_LIST.length];
// one advert's face: centre (x, z) of the panel's front, bottom yb, W x H, facing face ('+x', '-x', '+z', '-z');
// lit: the background glows too (a screen)
function adFace(k,ad,x,yb,z,W,H,face,lit){const [txt,bg,fg,acc]=ad,fx=face[1]==='x'?(face[0]==='+'?1:-1):0,fz=fx?0:face[0]==='+'?1:-1,g=lit?k.G:k.P;
  const pan=(y,h,o,col,G=g)=>G.box(x+fx*o,y,z+fz*o,fx?0.04:W,h,fx?W:0.04,col);
  pan(yb,H,0.06,lit?shade(bg,0.8):bg);pan(yb+H*0.1,H*0.06,0.09,acc,k.G);
  (k.ads||(k.ads=[])).push([k.ox+x,yb+H/2,k.oz+z,fx,fz,W,lit?'screen':'ad']);  // (where the adverts are: ch.ads)
  const n=txt.length*4-1,c=Math.min(H*0.13,W*0.88/n);signText(k.G,txt,x+fx*0.12,yb+H*0.22+(H*0.72-5*c)/2,z+fz*0.08,c,fg,face);}
// a billboard: a panel W x H on two legs, its bottom at yb, middle (x, z) (y0 the ground or roof under it), the
// front facing face; a second advert on the back if back is given; a walkway and lamps on arms over each face
function billboard(k,x,y0,yb,z,W,H,face,ad,back){const {P,G}=k,ax=face[1]==='z',fx=ax?0:face[0]==='+'?1:-1,fz=ax?(face[0]==='+'?1:-1):0,D=0x3e444c;
  P.box(x,yb-0.1,z,ax?W+0.4:0.5,H+0.3,ax?0.5:W+0.4,0x55585f);  // the frame
  for(const s of [-0.3,0.3]){const lx=x+(ax?s*W:0),lz=z+(ax?0:s*W);P.box(lx,y0,lz,0.5,yb-y0,0.5,D);P.box(lx,y0,lz,0.9,0.3,0.9,0x8a8f99);}
  solid(k,x,z,ax?W/2+0.2:0.3,ax?0.3:W/2+0.2,yb+H+0.3);
  const faces=[[face,ad,1]];if(back)faces.push([(face[0]==='+'?'-':'+')+face[1],back,-1]);
  for(const [f,a,s] of faces){const ox=fx*s,oz=fz*s,cx=x+ox*0.25,cz=z+oz*0.25;adFace(k,a,cx,yb,cz,W,H,f,false);
    P.box(cx+ox*0.5,yb-0.25,cz+oz*0.5,ax?W:1.0,0.08,ax?1.0:W,0x6b6f7a);  // the walkway
    for(const t of [-0.33,0,0.33]){const lx=cx+(ax?t*W:0),lz=cz+(ax?0:t*W);
      P.tube(lx,yb+H+0.15,lz,lx+ox*1.3,yb+H+0.5,lz+oz*1.3,0.04,0.04,D,4);G.box(lx+ox*1.3,yb+H+0.3,lz+oz*1.3,0.5,0.18,0.3,0xffffff);
      k.hlamps.push(k.ox+lx+ox*1.6,yb+H*0.6,k.oz+lz+oz*1.6,H+2,0.35);}}}
// a painted (or, downtown, lit) advert on the side wall of a tower that faces the street it doesn't open onto
function wallAd(k,px,pz,w,d,h,fs,downtown){const X=k.ox+px,Z=k.oz+pz,q=n=>posRand(X,Z,60+n);
  if(fs==='glass'||h<12||q(0)>(downtown?0.4:0.22))return;
  const doorX=Math.abs(px)>=Math.abs(pz),ax=!doorX;if((ax?Math.abs(px):Math.abs(pz))<5)return;  // (the wall facing the other street)
  const s=Math.sign(ax?px:pz),W=Math.min((ax?d:w)*0.75,13),H=Math.min(W*0.55,h*0.4,7);if(W<5)return;
  const face=(s>0?'+':'-')+(ax?'x':'z'),x=ax?px+s*w/2:px,z=ax?pz:pz+s*d/2,yb=Math.min(h-H-1.5,5+q(1)*(h-H-7));
  adFace(k,adPick(q(2)),x,yb,z,W,H,face,downtown);}
// a rooftop billboard on a mid-rise building, facing its nearer street (returns true if it put one up)
function roofBillboard(k,px,pz,w,d,top,floors,fs){const X=k.ox+px,Z=k.oz+pz,q=n=>posRand(X,Z,80+n);
  if(floors<3||floors>9||q(0)>0.3)return false;
  const ax=Math.abs(pz)>=Math.abs(px),s=Math.sign(ax?pz:px)||1,W=Math.min((ax?w:d)-1,11),H=Math.min(W*0.42,4.2);if(W<6)return false;
  const x=ax?px:px+s*(w/2-2.2),z=ax?pz+s*(d/2-2.2):pz;billboard(k,x,top,top+1.6,z,W,H,(s>0?'+':'-')+(ax?'z':'x'),adPick(q(1)));return true;}
// a big billboard beside a highway in the country, facing the traffic both ways (an advert on each side)
function hwBillboard(k,cx,cz){const key=cx+','+cz,X=k.ox,Z=k.oz,q=n=>posRand(X,Z,90+n);if(q(0)>0.35)return;
  const L=HW_BLOCKS.get(key);if(!L)return;const e=L.find(e=>!e.w.ramp)||L[0],a=e.w[e.i0],b=e.w[e.i1];if(!a||!b||e.i1-e.i0<2)return;
  const ax=Math.abs(b[1]-a[1])>Math.abs(b[0]-a[0]),W=12,H=5;  // (the road runs along z: the board faces along z)
  const hit=(x,z)=>k.boxes.some(o=>o[0]<X+x+(ax?W/2+1:1.5)&&o[2]>X+x-(ax?W/2+1:1.5)&&o[1]<Z+z+(ax?1.5:W/2+1)&&o[3]>Z+z-(ax?1.5:W/2+1));
  for(let i=0;i<24;i++){const x=(posRand(X,Z,100+i)-0.5)*56,z=(posRand(X,Z,130+i)-0.5)*56;
    const ends=ax?[[x-W/2,z],[x+W/2,z]]:[[x,z-W/2],[x,z+W/2]],eg=Math.min(...ends.map(([u,v])=>hwEdge(X+u,Z+v)),hwEdge(X+x,Z+z));
    if(eg<4||eg>16||hit(x,z))continue;
    billboard(k,x,0.2,6,z,W,H,ax?'+z':'+x',adPick(q(1)),adPick(q(2)));return;}}

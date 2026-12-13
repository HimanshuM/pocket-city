/* ---------- small details: street clutter ---------- */
import {CH,OPT,R0,hash2,rng,shade} from './util.js';
import {ROADS,cityAt,countryRoad,isCountry,roadKey} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {CUSTOM,chunks,posRand,solid,solidUp} from './world.js';
import {LANE_W,laneDist} from './lanes.js';
import {parkwayAt,roadOpen} from './parkway.js';
import {CLD,HW_BLOCKS,ML_TB,MPR,RIV_BLOCKS,WIND_U,airportAt,brkClose,brkOpen,dayT,dmgEmit,dmgPoints,hwEdge,mlDist,
  mlRail,mrKey,mtBlocked,player,rain,riverAt,signText,terBlock,terH} from './index.js';  // (files loaded later: index.js runs every module in order)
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
    if(town&&(kind==='meter'||kind==='news'||kind==='hyd'))kind='bin';  // (towns: no meters, papers or hydrants; their phone boxes are the red ones)
    const along=sx?[0,1]:[1,0],hl=kind==='rack'?1.3:kind==='phone'?0.6:0.4;  // (half its length along the kerb)
    const [hx,hz]=sx?[0.45,hl]:[hl,0.45];
    if(hit(wx-hx-0.4,wz-hz-0.4,wx+hx+0.4,wz+hz+0.4))return;  // a tree, a shelter, a fence already there
    if(k.lanes.some(l=>laneDist(wx,wz,l)<LANE_W/2+1.5)||mtBlocked(wx,wz))return;  // a lane's mouth, a metro station's stairs
    brkOpen();clutterItem(k,kind,lx,lz,sx,sz,along,town&&kind==='phone'?0:posRand(wx,wz,9));out.push([wx-hx,wz-hz,wx+hx,wz+hz,kind]);brkClose(kind==='post'?'post_box':kind);});  // (it can be knocked over: js/breakables.js)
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
  adFace(k,adPick(q(2)),x,yb,z,W,H,face,downtown);return ax?(s>0?0:1):(s>0?2:3);}  // (which wall: no balconies there, js/trim.js)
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

/* ---------- small details: power lines ---------- */
// Wooden poles carrying three wires along the country roads (ROADS: the streets with countryside on both sides), on
// the road's shoulder (PL_OFF from the middle, so clear of the hedges and poplars), one every 40 m (20 m and 60 m
// along each street); the wires sag between them and run on along the next street when the road goes straight on.
// Each block draws the poles of its south and west streets, and the wires from them to the next pole along.
// A pole is left out (and the wires end there) near a river, a main line or a highway (plOk), and no wire runs
// under a highway's bridge. Poles are solid; now and then one carries a transformer.
const PL_OFF=5.8,PL_H=7.4;
function plStreet(node,d){return !!ROADS&&ROADS.has(roadKey(node,d))&&countryRoad(node,d)&&roadOpen(node,d);}
function plOk(x,z){const rv=riverAt(x,z);if(rv&&rv.e<3)return false;if(ML_TB.size&&mlDist(x,z)<9)return false;
  if(HW_BLOCKS.has(Math.floor(x/CH)+','+Math.floor(z/CH))&&hwEdge(x,z)<4)return false;return true;}
function plSpanOk(a,b){if(!HW_BLOCKS.size)return true;for(let i=1;i<8;i++){const t=i/8,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
  if((HW_BLOCKS.has(Math.floor(x/CH)+','+Math.floor(z/CH)))&&hwEdge(x,z)<2)return false;}return true;}
function powerLines(k,cx,cz){
  // [the street's node, its direction, where along (world) its poles stand: pole(t) for t = 20, 60]
  for(const [node,d] of [[[cx,cz+1],[1,0]],[[cx,cz],[0,1]]]){if(!plStreet(node,d))continue;
    const [nx,nz]=node,ew=!!d[0],pole=t=>ew?[nx*CH+t,nz*CH-PL_OFF]:[nx*CH+PL_OFF,nz*CH+t];
    const ok=t=>plOk(...pole(t)),next=plStreet([nx+d[0],nz+d[1]],d);
    for(const t of [20,60]){if(!ok(t))continue;const [x,z]=pole(t);plPole(k,x-k.ox,z-k.oz,ew);
      const t2=t+40;if(t2>80&&!next)continue;if(!ok(t2))continue;const b=pole(t2);if(!plSpanOk([x,z],b))continue;
      plWires(k,x-k.ox,z-k.oz,b[0]-k.ox,b[1]-k.oz,ew);}}}
// a pole at (lx, lz) on a street along x (ew) or z: a tapering wooden pole, a crossarm across the road with three
// insulators, sometimes a transformer can
function plPole(k,lx,lz,ew){const {P}=k,q=posRand(k.ox+lx,k.oz+lz,3),W=0x6b4a2f;
  P.cyl(lx,0,lz,0.15,PL_H+0.6,W,6,0.11);P.box(lx,PL_H-0.1,lz,ew?0.14:2.1,0.14,ew?2.1:0.14,0x5a3f28);
  for(const o of [-0.85,0.85])P.cyl(lx+(ew?0:o),PL_H+0.04,lz+(ew?o:0),0.05,0.22,0x9fb6c4,5);
  P.cyl(lx,PL_H+0.6,lz,0.05,0.22,0x9fb6c4,5);
  if(q<0.18){const x=lx+(ew?0:0.4),z=lz+(ew?0.4:0);P.cyl(x,PL_H-2.2,z,0.32,1.0,0x8a9098,8);P.cyl(x,PL_H-1.2,z,0.34,0.06,0x6b6f7a,8);}
  solid(k,lx,lz,0.18,0.18,PL_H+0.6);}
// three sagging wires from the pole at (ax, az) to the one at (bx, bz)
function plWires(k,ax,az,bx,bz,ew){const {P}=k,N=6,sag=1.1;
  for(const [o,y0] of [[-0.85,PL_H+0.26],[0.85,PL_H+0.26],[0,PL_H+0.82]]){const pts=[];
    for(let i=0;i<=N;i++){const t=i/N;pts.push([ax+(bx-ax)*t+(ew?0:o),y0-sag*4*t*(1-t),az+(bz-az)*t+(ew?o:0)]);}
    for(let i=0;i<N;i++)P.tube(...pts[i],...pts[i+1],0.025,0.025,0x2b2b2e,3,{top:false});}}

/* ---------- small details: pylons across the hills ---------- */
// Two high-voltage lines of steel lattice pylons striding over the hills from Pocket City's northern edge: one
// north-east past Dunmore toward Brightwater, one north-west past Cobham toward Linden (PYL_ROUTES, world metres).
// setupPylons (at boot, after the hills and mountains) walks each route every PYL_STEP m and stands a pylon at the
// nearest spot along it (up to ±100 m) in a hill block (terBlock: open country with nothing built; clear of a river),
// on the ground there (terH). Between two pylons the wires (PYL_ARMS) sag by PYL_SAG of the span; a span whose
// lowest wire would come within PYL_CLR of the ground gets a pylon on the high point between (twice over at most), else
// no wires.
// PYL_BLK maps a block to its pylons; drawPylons (from makeChunk) builds them and the spans leaving them into k.P.
// Their legs are solid. A pylon is ~45 m tall, under the flight paths (TER_CAP keeps the ground 80 m below planes).
const PYL_ROUTES=[[[2700,-2600],[3300,-3900],[4700,-4400]],[[-1200,-2600],[-2600,-4000],[-4450,-4700]]];
const PYL_STEP=230,PYL_SAG=0.022,PYL_CLR=7,PYL_ARMS=[[22,7],[28,6],[34,5]],PYL_TOP=40,PYL_BLK=new Map(),PYLONS=[];
function pylSpot(x,z){const cx=Math.floor(x/CH),cz=Math.floor(z/CH),lx=x-(cx+0.5)*CH,lz=z-(cz+0.5)*CH,key=cx+','+cz;
  if(Math.abs(lx)>30||Math.abs(lz)>30||RIV_BLOCKS.has(key))return false;if(terBlock(cx,cz))return true;
  // flat open country too (fields, woods, meadows), kept back from the roads, hedges and poplar rows; not a farm (its
  // buildings): countryBlock's first r() picks the kind, 0.68..0.86 a farm
  if(Math.abs(lx)>25||Math.abs(lz)>25||!isCountry(cx,cz)||CUSTOM[key]||HW_BLOCKS.has(key)||mlRail(cx,cz)||MPR.blk.has(mrKey(cx,cz))||airportAt(cx,cz)||parkwayAt(cx,cz))return false;
  const roll=rng(hash2(cx,cz))();return roll<0.68||roll>=0.86;}
function pylGround(x,z){return 0.2+terH(x,z);}
function setupPylons(){
  for(const route of PYL_ROUTES){const line=[];
    for(let i=0;i+1<route.length;i++){const [ax,az]=route[i],[bx,bz]=route[i+1],L=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/L,uz=(bz-az)/L,n=Math.max(1,Math.round(L/PYL_STEP));
      for(let j=i?1:0;j<=n;j++){const s=j*L/n;let at=null;
        for(const o of [0,20,-20,40,-40,60,-60,80,-80,100,-100]){const x=ax+ux*(s+o),z=az+uz*(s+o);if(pylSpot(x,z)){at=[x,z];break;}}
        if(at)line.push({x:at[0],z:at[1],ux,uz});}}
    // check each span clears the ground; else try a pylon on the high point between, else leave the span out
    const out=[];for(let i=0;i<line.length;i++){const a=line[i];out.push(a);const b=line[i+1];if(!b)break;
      const span=(p,q)=>{const L=Math.hypot(q.x-p.x,q.z-p.z),ya=pylGround(p.x,p.z)+PYL_ARMS[0][0]-2,yb=pylGround(q.x,q.z)+PYL_ARMS[0][0]-2;let worst=1e9,wt=0;
        for(let k=1;k<20;k++){const t=k/20,y=ya+(yb-ya)*t-PYL_SAG*L*4*t*(1-t),g=pylGround(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t),c=y-g;if(c<worst){worst=c;wt=t;}}
        return {ok:L<520&&worst>=PYL_CLR,t:wt};};
      // (a span that dips too close gets a pylon on its high point, and each half again if need be)
      const fit=(p,q,d)=>{const s=span(p,q);if(s.ok)return [];if(!d)return null;
        for(const o of [0,0.08,-0.08,0.16,-0.16,0.24,-0.24]){const t=s.t+o;if(t<0.15||t>0.85)continue;const m={x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t,ux:p.ux,uz:p.uz};  // (slid along to where a pylon may stand)
          if(!pylSpot(m.x,m.z))continue;const A=fit(p,m,d-1),B=A&&fit(m,q,d-1);if(B)return [...A,m,...B];}
        return null;};
      const ms=fit(a,b,2);if(ms){a.wire=true;for(const m of ms){m.wire=true;out.push(m);}}}
    for(let i=0;i<out.length;i++){const p=out[i];p.y=pylGround(p.x,p.z);p.next=p.wire?out[i+1]:null;PYLONS.push(p);
      const key=Math.floor(p.x/CH)+','+Math.floor(p.z/CH);if(!PYL_BLK.has(key))PYL_BLK.set(key,[]);PYL_BLK.get(key).push(p);}}
  console.log('pylons: '+PYLONS.length+', spans '+PYLONS.filter(p=>p.next).length);}
// a pylon's arm tips (where the insulators hang) on side s (±1) at arm i, world coordinates
function pylTip(p,i,s){const [h,w]=PYL_ARMS[i],rx=-p.uz,rz=p.ux;return [p.x+rx*w*s,p.y+h-2.2,p.z+rz*w*s];}
function drawPylons(k,key){const L=PYL_BLK.get(key);if(!L)return;const {P}=k,C=0x8a9098,Cd=0x6b6f7a;
  for(const p of L){const X=p.x-k.ox,Z=p.z-k.oz,ux=p.ux,uz=p.uz,rx=-uz,rz=ux,y=p.y;
    // a point on the tower: a along the line, b across it, at height h (local)
    const pt=(a,b,h)=>[X+ux*a+rx*b,h,Z+uz*a+rz*b],bar=(A,B,r=0.09)=>P.tube(...A,...B,r,r,C,4,{top:false});
    const half=h=>h<16?4-2.6*h/16:h<PYL_TOP-4?1.4-0.5*(h-16)/(PYL_TOP-20):0.9;  // (the tower's half width at height h above its base)
    const lv=[0,8,16,24,30,36];
    for(const [sa,sb] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const g=pylGround(p.x+ux*4*sa+rx*4*sb,p.z+uz*4*sa+rz*4*sb);  // (each leg stands on its own ground)
      bar(pt(sa*4,sb*4,g-0.6),pt(sa*half(8),sb*half(8),y+8),0.14);P.box(...pt(sa*4,sb*4,g-0.6),1.1,0.9,1.1,0xb8b2a8);  // (and a concrete footing)
      for(let i=1;i+1<lv.length;i++)bar(pt(sa*half(lv[i]),sb*half(lv[i]),y+lv[i]),pt(sa*half(lv[i+1]),sb*half(lv[i+1]),y+lv[i+1]),0.12);
      const top=pt(sa*half(lv[lv.length-1]),sb*half(lv[lv.length-1]),y+lv[lv.length-1]);bar(top,pt(0,0,y+PYL_TOP+3),0.08);
      solidUp(k,X+ux*4*sa+rx*4*sb,Z+uz*4*sa+rz*4*sb,0.4,0.4,y+12,g-2);}
    // cross-bracing on the four faces: an X between each pair of levels
    for(let i=0;i+1<lv.length;i++){const h0=lv[i]?lv[i]:4,h1=lv[i+1],w0=half(h0),w1=half(h1);
      for(const [a0,b0,a1,b1] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]]){
        bar(pt(a0*w0,b0*w0,y+h0),pt(a1*w1,b1*w1,y+h1),0.06);bar(pt(a1*w0,b1*w0,y+h0),pt(a0*w1,b0*w1,y+h1),0.06);}}
    // the arms across the line (a tapering truss each side) and the insulator strings hanging from their tips
    PYL_ARMS.forEach(([h,w],i)=>{for(const s of [-1,1]){const r=half(h);
      bar(pt(0.9,s*r,y+h),pt(0,s*w,y+h),0.08);bar(pt(-0.9,s*r,y+h),pt(0,s*w,y+h),0.08);bar(pt(0,s*r,y+h+1.6),pt(0,s*w,y+h),0.07);
      const tp=pylTip(p,i,s);P.cyl(tp[0]-k.ox,tp[1],tp[2]-k.oz,0.14,2.2,0xd8d4c8,6);}});
    // the wires to the next pylon: one per arm tip, and the earth wire between the peaks
    if(p.next){const q=p.next,Ls=Math.hypot(q.x-p.x,q.z-p.z),N=Math.max(8,Math.round(Ls/30)),sag=PYL_SAG*Ls;
      const wire=(A,B,dk)=>{let prev=null;for(let j=0;j<=N;j++){const t=j/N,v=[A[0]+(B[0]-A[0])*t-k.ox,A[1]+(B[1]-A[1])*t-sag*4*t*(1-t)*dk,A[2]+(B[2]-A[2])*t-k.oz];
        if(prev)P.tube(...prev,...v,0.06,0.06,0x3a3d42,3,{top:false});prev=v;}};
      for(let i=0;i<PYL_ARMS.length;i++)for(const s of [-1,1])wire(pylTip(p,i,s),pylTip(q,i,s),1);
      wire([p.x,p.y+PYL_TOP+3,p.z],[q.x,q.y+PYL_TOP+3,q.z],0.7);}}}
/* Covers in the road (wear and clutter, 2026-12-11): manhole covers and drain gratings lying flat on the tarmac, baked
   into the block's props (no draw calls), and not marked for surface detail, so no cracks or oil run over them.
   (dx, dz): the way the road runs there, gr: how steeply it climbs that way */
function manholeCover(P,x,y,z,dx,dz,gr=0,r=0.36){
  // rings from the middle out: [from, to (shares of r), shade]: a raised pattern, the rim, the tar round the frame
  const N=12,V=[],I=[],B=[[0,0.2,1.25],[0.2,0.46,0.95],[0.46,0.56,1.3],[0.56,0.8,0.95],[0.8,0.9,1.3],[0.9,1,0.8],[1,1.22,0.62]];
  for(const [a,b,s] of B){const v0=V.length/7;
    for(let j=0;j<=N;j++){const t=j/N*Math.PI*2,c=Math.cos(t),sn=Math.sin(t);for(const q of [a,b])V.push(x+c*q*r,y+gr*(c*dx+sn*dz)*q*r,z+sn*q*r,0,1,0,s);}
    for(let j=0;j<N;j++){const p=v0+j*2;I.push(p,p+3,p+1,p,p+2,p+3);}}
  const o=P.uvy;P.uvy=0.6;P._emit(V,I,0x4a463f);P.uvy=o;}
// a drain grating, its bars across the road (a: along it, l: across)
function drainGrate(P,x,y,z,dx,dz,gr=0){
  const q=(a0,a1,l0,l1,yy,col)=>{const c=(a,l)=>[x+dx*a-dz*l,y+yy+gr*a,z+dz*a+dx*l],Q=[c(a0,l0),c(a1,l0),c(a1,l1),c(a0,l1)];
    const cr=(Q[1][0]-Q[0][0])*(Q[2][2]-Q[0][2])-(Q[1][2]-Q[0][2])*(Q[2][0]-Q[0][0]);P.quad(cr>0?Q.reverse():Q,[0,1,0],col);};
  const o=P.uvy;P.uvy=0.6;q(-0.34,0.34,-0.24,0.24,0,0x3f3c37);q(-0.28,0.28,-0.18,0.18,0.003,0x141516);
  for(let a=-0.2;a<0.21;a+=0.1)q(a-0.018,a+0.018,-0.18,0.18,0.006,0x4a463f);P.uvy=o;}
// a city block's share: its own half of each street round it (where the street is there): a manhole cover in the lane
// on most sides, drain gratings by the kerb. Places from posRand, so the block's layout doesn't change
function roadCovers(k,cx,cz){
  for(const [sx,sz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    if(!roadOpen(sx?[cx+(sx>0?1:0),cz]:[cx,cz+(sz>0?1:0)],sx?[0,1]:[1,0]))continue;
    const at=(lat,t)=>sx?[sx*lat,t]:[t,sz*lat],dx=sx?0:1,dz=sx?1:0,wx=k.ox+sx*40,wz=k.oz+sz*40;
    if(posRand(wx,wz,31)<0.6){const [x,z]=at(posRand(wx,wz,32)<0.6?37:38.7,(posRand(wx,wz,33)-0.5)*46);manholeCover(k.P,x,0.012,z,dx,dz);}
    for(const t0 of [-19,17])if(posRand(wx+t0,wz-t0,34)<0.7){const [x,z]=at(34.42,t0+(posRand(wx,wz+t0,35)-0.5)*6);drainGrate(k.P,x,0.012,z,dx,dz);}}}
export {manholeCover,drainGrate,roadCovers,CL_SLOTS,CL_AT,CL_MIX,streetClutter,clutterItem,clutterBlocked,roofKit,CHIM_COLS,chimney,CSMK_R,CSMK_N,CSMK,
  chimneyOn,updateChimneySmoke,AD_LIST,adPick,adFace,billboard,wallAd,roofBillboard,hwBillboard,PL_OFF,PL_H,plStreet,
  plOk,plSpanOk,powerLines,plPole,plWires,PYL_ROUTES,PYL_STEP,PYL_SAG,PYL_CLR,PYL_ARMS,PYL_TOP,PYL_BLK,PYLONS,pylSpot,
  pylGround,setupPylons,pylTip,drawPylons};

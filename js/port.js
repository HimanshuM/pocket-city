/* ---------- Port Amber: the city across the sea ---------- */
import {AWN,CH,FAR_CZ,LOT,TERRA_COLS,WARM_COLS,hash2,pick,rng,shade} from './util.js';
import {DCELL,SHOP_COLS,bench,door,isQuayCell,lamp,shopAwning,shopSign,solid,tree} from './world.js';
import {SEA_Y,palm} from './coast.js';
import {TERM_U,TERM_X,bldTrim,termCol,trBalcony,trFace} from './index.js';  // (files loaded later: index.js runs every module in order)
// About 3 km south of Pocket City, beyond the horizon, the land rises again. Block row FAR_CZ is Port Amber's quay
// (its seaside road runs along the row's south edge, z = (FAR_CZ+1)*80), and the city goes on south from there,
// endless like Pocket City. It uses the same streets, traffic, people and building kit, but its own look: warm
// plaster colours and terracotta roofs (the palettes makeChunk switches to), an old town of narrow terraced houses
// round courtyards (oldTown), villas, low city blocks (cityHt) and a little industry, and a stone quay instead of
// beaches. Local z in a quay block: sea north of -26 (the quay edge, FAR_Z), paving to the kerb at +34, road beyond.
const FAR_OX=40,FAR_OZ=(FAR_CZ+3.5)*CH;  // the middle of the old town
const QUAY_COVER=[-41,41,-27,LOT];  // where a quay block is paved (for groundY: lx0, lx1, lz0, lz1)
// Port Amber's districts: an old town round the middle, then the same kind of irregular regions as Pocket City
function farDistrict(cx,cz){
  const d=Math.hypot(cx+0.5-FAR_OX/CH,cz+0.5-FAR_OZ/CH);
  if(d<3)return 'oldtown';
  const gx=Math.floor(cx/DCELL),gz=Math.floor(cz/DCELL);let best=1e9,type='city';
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const r=rng(hash2(gx+i+9191,gz+j-9191)),px=(gx+i+r())*DCELL,pz=(gz+j+r())*DCELL,roll=r(),dd=Math.hypot(px-cx-0.5,pz-cz-0.5);
    if(dd<best){best=dd;type=roll<0.35?'oldtown':roll<0.75?'residential':roll<0.85?'industrial':'city';}}
  if(type==='industrial'&&d<6)type='residential';
  return type;
}
// a working harbour (boats, crates, a crane) or a waterfront (cafés, palms, benches), in pairs of blocks
const quayType=cx=>termCol(cx)?'terminal':rng(hash2(Math.floor(cx/2),777))()<0.5?'harbour':'waterfront';  // (the cruise terminal's blocks: js/cruise.js)
function quay(k,cx){
  const {B,P,r}=k,t=quayType(cx);k.type=t;
  P.box(0,0,4,80,0.2,60,t==='harbour'?0xbdb4a3:0xd8cdb8);  // the paving, from the quay edge to the kerb
  P.box(0,0,33.85,80,0.24,0.3,0x8f897e);  // kerb
  P.box(0,SEA_Y-1.3,-26.2,80,1.5-SEA_Y,0.4,0x9c917f);  // the quay wall
  P.box(0,0.2,-25.5,80,0.1,1,0xe6dcc8);  // stone coping along the edge
  // a chain on short posts along the edge, so you can't walk (or drive) off it
  // (in front of the cruise terminal there's a gap where its deck joins the quay)
  const g0=t==='terminal'?TERM_X-TERM_U-k.ox:99,g1=t==='terminal'?TERM_X+TERM_U-k.ox:99;
  for(const [a,b] of [[-40,Math.min(40,Math.max(-40,g0))],[Math.max(-40,Math.min(40,g1)),40]]){if(b-a<0.5)continue;const m=(a+b)/2;
    for(let x=a;x<=b+0.01;x+=2.5)P.box(x,0.3,-25.4,0.16,0.9,0.16,0x3e444c);
    P.box(m,1.0,-25.4,b-a,0.05,0.05,0x3e444c);P.box(m,0.65,-25.4,b-a,0.04,0.04,0x3e444c);solid(k,m,-25.4,(b-a)/2,0.25,1.2);}
  for(const x of [-30,-10,10,30])lamp(k,x,-23);
  // where the quay ends (the corner of the island): the wall and the chain turn in along the end
  for(const s of [-1,1])if(!isQuayCell(cx+s)){P.box(s*39.8,SEA_Y-1.3,1,0.4,1.5-SEA_Y,54.4,0x9c917f);
    for(let z=-25.4;z<=28;z+=2.5)P.box(s*39.4,0.3,z,0.16,0.9,0.16,0x3e444c);
    P.box(s*39.4,1.0,1.3,0.05,0.05,53.4,0x3e444c);P.box(s*39.4,0.65,1.3,0.04,0.04,53.4,0x3e444c);solid(k,s*39.4,1.3,0.25,26.7,1.2);}
  if(t==='terminal'){  // in front of the cruise terminal: a plaza with palms, benches and flower beds
    for(const x of [-34,-18,18,34])palm(k,x,26);
    for(const x of [-28,-12,12,28])bench(k,x,8,true);
    for(const x of [-24,24]){P.box(x,0.2,16,8,0.5,3,0x9c917f);P.box(x,0.7,16,7.4,0.1,2.4,0x4f8f3f);for(let i=0;i<6;i++)P.box(x-3+i*1.2,0.8,16,0.5,0.3,0.5,pick([0xd8362f,0xe86aa0,0xe8b830,0xf4f4f0],r));solid(k,x,16,4,1.5,0.9);}
  }else if(t==='harbour'){
    // fishing boats moored alongside, bow to stern
    for(let x=-30;x<30;x+=14+r()*6){if(r()<0.25)continue;const z=-30-r()*2,c=pick([0x2f6fd8,0xd8362f,0xf4f4f0,0x2e9b4f,0xe8b830],r),L=7+r()*3;
      P.box(x,SEA_Y-0.6,z,L,1.5,2.8,c);P.box(x,SEA_Y+0.9,z,L+0.1,0.15,2.9,0xf4f4f0);P.box(x+L*0.15,SEA_Y+1,z,2.4,1.8,2.1,0xf4f4f0);
      P.box(x+L*0.15,SEA_Y+2.8,z,2.6,0.12,2.3,shade(c,0.8));P.box(x-L*0.25,SEA_Y+1,z,0.15,5.5,0.15,0x6b4a2f);
      P.box(x-L*0.25,SEA_Y+4.5,z,2.4,0.08,0.08,0x6b4a2f);P.box(x-L/2,0.2,-25.9,0.4,0.4,0.4,0x2a2d33);}  // (and its mooring bollard)
    const hx=(r()-0.5)*40,cxr=hx>0?-24:24;  // where the harbour master's hut and the crane stand
    // crates, fish boxes and nets in stacks (not in front of the hut or under the crane)
    for(let n=0;n<6;n++){const x=(r()-0.5)*66,z=-18+r()*30,h=1+(r()*3|0);if(Math.abs(x-hx)<7&&z>2||Math.abs(x-cxr)<4&&z<-16)continue;
      for(let s=0;s<h;s++)P.box(x,0.2+s*1.1,z,2.2,1.1,1.6,s%2?0x8a6a45:0x9c7a50);solid(k,x,z,1.1,0.8,0.2+h*1.1);}
    for(let n=0;n<3;n++){const x=(r()-0.5)*60,z=-12+r()*20;P.box(x,0.2,z,2.4,0.5,2.4,pick([0x3f6f9e,0x5b8a5a,0xa8492c],r));}
    // two warehouses along the road, with a way through between them; roller doors face the quay
    for(const s of [-1,1]){const x=s*21,col=pick(WARM_COLS,r);
      B.box(x,0.2,24,32,7,13,col,'ribbon');P.roof(x,7.2,24,32.6,2.4,13.6,pick(TERRA_COLS,r),true,col);solid(k,x,24,16,6.5,9.6);
      for(const d of [-10,0,10])P.box(x+d,0.2,17.45,5,4.6,0.12,0x6b6f7a);}
    // the harbour master's hut, and a small crane on the quay edge
    B.box(hx,0.2,10,9,5,6,0xf2d7a0,'classic');P.box(hx,5.2,10,9.6,0.5,6.6,0xb5532f);solid(k,hx,10,4.5,3,5.7);
    door(k,hx,7,0,-1,'shop');P.box(hx,0.2,6.95,1.2,2.3,0.12,0x6b4a2f);
    P.box(cxr,0.2,-21,1.6,0.6,1.6,0x6b6f7a);P.box(cxr,0.8,-21,0.7,9,0.7,0xe8b830);P.box(cxr,9.4,-23.5,0.6,0.6,7,0xe8b830);
    P.box(cxr,6.2,-26.6,0.05,3.2,0.05,0x2a2d33);P.box(cxr,5.9,-26.6,0.5,0.3,0.5,0x2a2d33);solid(k,cxr,-21,0.8,0.8,10);
  }else{
    // a strip of garden along the road, with palms and a path through the middle
    for(const s of [-1,1]){P.box(s*21.5,0.2,25.5,37,0.1,9,0x74b55c);}
    for(const x of [-34,-18,-2,14,30])if(r()<0.85&&Math.abs(x+4)>4)palm(k,x+4,26);
    for(const x of [-28,-12,4,20,36])bench(k,x-4,-22,true);
    // café terraces: tables under parasols in the café's colour, outside a little kiosk
    for(let n=0;n<2;n++){const x=-20+n*40+(r()-0.5)*10,c=pick(AWN,r);
      B.box(x,0.2,14,7,3.6,5,pick(WARM_COLS,r),'classic');P.box(x,3.8,14,7.6,0.35,5.6,shade(c,0.85));solid(k,x,14,3.5,2.5,4.2);
      P.box(x,2.6,11.2,7.4,0.14,1.4,c);door(k,x,11.5,0,-1,'shop');
      for(let i=0;i<5;i++){const tx=x+(i-2)*3.2,tz=4-(i%2)*4;
        P.box(tx,0.2,tz,0.9,0.75,0.9,0xf4f1ea);P.box(tx,0.2,tz,0.08,2.5,0.08,0xf4f1ea);P.box(tx,2.6,tz,2.6,0.12,2.6,c);P.box(tx,2.72,tz,1.4,0.16,1.4,c);
        for(const s of [-1,1])P.box(tx+s*0.85,0.2,tz,0.45,0.9,0.45,0x8a5a3a);solid(k,tx,tz,0.5,0.5,1);}}
  }
}
// an old town block: narrow terraced houses (two to four floors, plaster in warm colours, mostly terracotta roofs)
// all round the edge, each with its door on the street, some with a shop downstairs or a balcony; a courtyard inside
function oldTown(k){
  const {B,P,r}=k,DEP=11;
  P.box(0,0.2,0,38,0.05,38,0xd9c9a6);tree(k,(r()-0.5)*10,(r()-0.5)*10,1.1);if(r()<0.6)tree(k,(r()-0.5)*20,(r()-0.5)*20,0.9);
  for(let side=0;side<4;side++){
    const ax=side%2===0,nx=side===1?1:side===3?-1:0,nz=side===0?-1:side===2?1:0;  // the row runs along x (north/south rows) or z; (nx,nz) points to the street
    const t1=ax?30:19-0.01;let t=ax?-30:-19+0.01;
    while(t1-t>0.5){let w=Math.min(5.5+r()*3.5,t1-t);if(t1-t-w<5.5)w=t1-t;
      const tm=t+w/2,fl=2+(r()*3|0),h=fl*3.5,col=pick(WARM_COLS,r),out=30-DEP/2;
      const x=ax?tm:nx*out,z=ax?nz*out:tm,sx=ax?w-0.12:DEP,sz=ax?DEP:w-0.12;
      B.box(x,0.2,z,sx,h,sz,col,'classic');
      const gab=r()<0.75,face=nx>0?0:nx<0?1:nz>0?2:3;
      if(gab)P.roof(x,0.2+h,z,sx+0.5,1.5+r()*0.9,sz+0.5,pick(TERRA_COLS,r),ax,col);
      else{P.box(x,0.2+h,z,sx,0.7,sz,shade(col,0.88));P.box(x,0.9+h,z,sx*0.5,2.2,sz*0.5,shade(col,0.95));}  // a flat roof with a little roof room
      solid(k,x,z,sx/2,sz/2,0.2+h+2.4);
      // the street front: (fx,fz) on the wall
      const fx=ax?tm:nx*30,fz=ax?nz*30:tm;
      // a box on the front: d along the street from the house's middle, o out from the wall, len wide, dep deep
      const front=(gb,d,y,o,len,hh,dep,c)=>gb.box(fx+(ax?d:0)+nx*o,y,fz+(ax?0:d)+nz*o,ax?len:dep,hh,ax?dep:len,c);
      if(w>6.5&&r()<0.35){  // a shop downstairs: a door, lit windows either side, an awning and a sign in its colour
        const dr=door(k,fx,fz,nx,nz,'shop'),c=SHOP_COLS[dr.shop],ww=Math.min(2.2,w/2-1.6);
        front(P,0,0.2,0.05,1.4,2.4,0.1,0x2b3340);
        for(const s of [-1,1])front(k.G,s*(0.9+ww/2+0.3),0.7,0.06,ww,1.9,0.1,0xe8d9b8);
        shopAwning(k,fx,fz,nx,nz,w-1,2.95,c);shopSign(k,fx,fz,nx,nz,Math.min(w*0.55,4),3.45,c);}
      else{door(k,fx,fz,nx,nz,fl>2?'apartment':'house',Math.min(fl,2));
        front(P,0,0.2,0.05,1.2,2.4,0.12,pick([0x6b4a2f,0x2f5f8a,0x3f6f4a,0x7a3f3f],r));front(P,0,2.6,0.25,1.6,0.12,0.5,shade(col,0.8));}  // a painted door, a little hood over it
      bldTrim(k,x,z,sx,sz,0.2,fl,'classic',col,{p:0,roof:gab?'gable':'flat'});  // ledges (js/trim.js)
      if(fl>=3&&r()<0.55){const F=trFace(x,z,sx,sz,face),fc=pick([0xd8362f,0xe86aa0,0xe8b830],r);  // iron balconies at the windows upstairs, some with flowers
        for(let n=0;4*n+4<=F.L+0.05;n++)for(let i=1;i<fl;i++)trBalcony(P,F,4*n+0.5,4*n+3.5,0.22+3.5*i,1,{slab:shade(col,0.8),rail:0x2a2d33,kind:(n+i)%3?0:2,brackets:true,flowers:(n+i)%2?undefined:fc});}
      t+=w;}
  }
}
export {FAR_OX,FAR_OZ,QUAY_COVER,farDistrict,quayType,quay,oldTown};

/* The backs of the shops on Sunset Cay. All measurements are in the
   building's existing frame. The solid walls still come from shopDraw. */
import {shade,rng} from './util.js';
import {trFace} from './trim.js';
import {v2Drawn} from './v2.js';
import {twClear} from './v2town.js';
import {rearPoint,yardPlan} from './homegardens.js';
import {shopPanel,shopMaterial} from './shopmaterials.js';
import {gardenSpray,gardenBed} from './islandgarden.js';
import {sdPave} from './surface.js';
import {windowCycle} from './shopfront.js';

const zinc=0x87918f,iron=0x394346,trim=0xe8deca,brass=0xc39351;
const kitchen=name=>['BAKERY','TAVERN','CAFE','PIZZA','FISH BAR','DELI'].includes(name);
const up=[0,1,0];

// A sign, grille or vent is a single face on an actual frame.
function wallKit(P,F){
  const {n,at,ax}=F;
  const box=(a,y,o,w,h,d,c)=>P.box(...at(a,o,y),ax?d:w,h,ax?w:d,c);
  const art=(id,a,y,o,w,h,c)=>shopPanel(P,id,[
    at(a-w/2,o,y),at(a+w/2,o,y),at(a+w/2,o,y+h),at(a-w/2,o,y+h)
  ],n,c);
  return {box,art};
}

function condenser(P,F,a,y){
  const {box,art}=wallKit(P,F);
  box(a,y,.21,1.1,.76,.42,0xc5c5b9);
  art('fan',a-.16,y+.014,.428,.74,.73);
  art('vent',a+.36,y+.13,.429,.23,.5);
  for(const s of [-1,1])box(a+s*.41,y-.056,.24,.066,.056,.49,iron);
  box(a+.37,y+.655,.426,.19,.038,.02,0x356480);
}

// Store the large rooftop shapes with the buildings. Accessories on walls
// and on the ground use the shorter draw distances of the town fittings.
function serviceRoof(P,B){
  P.shopMaterial=shopMaterial();
  const {w,d,fl,y0,flat,shop}=B,{seed}=yardPlan(B),hot=kitchen(shop[0]);
  const top=y0+fl*3.5,peak=Math.min(4,d*.32),run=d/2+.35;
  const sign=seed%2?1:-1;
  if(flat){
    const y=top+.25,x=sign*(w/2-1.78);
    // Compressor housings with recessed top fans and a duct between them.
    const n=hot?2:1;
    for(let i=0;i<n;i++){
      const z=-1.06+i*2.12;
      P.box(x,y,z,1.83,.19,1.74,iron);
      P.box(x,y+.19,z,1.72,1.05,1.61,0xc7c5b6);
      const F=trFace(x,z,1.72,1.61,3);
      wallKit(P,F).art('vent',.86,y+.28,.009,1.49,.82);
      P.box(x,y+1.24,z,1.82,.083,1.72,zinc);
      shopPanel(P,'fan',[[x-.73,y+1.33,z+.73],[x+.73,y+1.33,z+.73],
        [x+.73,y+1.33,z-.73],[x-.73,y+1.33,z-.73]],up);
    }
    P.box(x*.5,y+.42,-1.06,Math.abs(x),.53,.62,zinc);
    P.box(0,y,-1.06,.7,1,.71,0x9ca6a6);
    P.box(0,y+1,-1.06,.78,.09,.78,iron);
    const count=Math.min(3,Math.floor((d-.35)/2.15));
    for(let i=0;i<count;i++){
      const z=(i-(count-1)/2)*2.17,cx=-sign*w*.235,a=w*.177;
      for(const s of [-1,1]){
        P.box(cx+s*a*.68,y,z-.65,.082,.71,.105,zinc);
        P.box(cx+s*a*.68,y,z+.74,.082,.205,.105,zinc);
      }
      const pts=[[cx-a,y+.14,z+.91],[cx+a,y+.14,z+.91],[cx+a,y+.79,z-.91],[cx-a,y+.79,z-.91]];
      shopPanel(P,'solar',pts,[0,.942,.336]);
      P.quad(pts.slice().reverse(),[0,-.942,-.336],iron);
      P.box(cx,y+.71,z-.91,2*a,.087,.07,zinc);
    }
    return;
  }
  const height=z=>top+.15+peak*(1-Math.abs(z)/run);
  if(hot){
    const x=sign*(w/2-1.32),z=-run*.26,y=height(z);
    P.box(x,y-.36,z,.88,1.55,.84,0x93553e);
    wallKit(P,trFace(x,z,.88,.84,3)).art('brick',.44,y-.28,.01,.88,1.46,0xc28a70);
    P.box(x,y+1.19,z,1.04,.16,.97,0xddd0b4);
    for(const s of [-1,1])P.cyl(x+s*.21,y+1.35,z,.15,.44,0xa75739,7,.18);
  }
  const span=Math.min(2.77,w*.31),nx=hot?1:2,normal=Math.hypot(run,peak);
  for(let j=0;j<nx;j++){
    const x=(j===0?-sign:sign)*w*.21;
    const a=-run*.76,b=-run*.33;
    const point=(s,z)=>[x+s*span/2,height(z)+.086,z];
    const n=[0,run/normal,-peak/normal];
    shopPanel(P,hot||seed%3===0?'solar':'pane',[point(1,a),point(-1,a),point(-1,b),point(1,b)],n);
    for(const z of [a,b])P.box(x,height(z)-.025,z,span+.1,.135,.086,iron);
    for(const s of [-1,1])P.tube(...point(s,a),...point(s,b),.054,.054,zinc,4,{top:false});
  }
}

function deliveryBay(P,G,B,plan,F,y){
  const {w,shop,y0}=B,{gate,seed,depth}=plan,[name,paint]=shop;
  const {at}=F,{box,art}=wallKit(P,F);
  const s=seed%2?1:-1;
  const wide=['BIKES','HARDWARE','GROCER','SURF SHOP','FISH BAR'].includes(name);
  const a=w/2-gate+s*.64,span=wide?2.61:1.29,rim=shade(paint,.59);
  const h=Math.min(2.45,y0+2.56-y),cap=y+h;
  const x=a-s*(span/2+.87);
  // A recessed steel shutter or a paneled door. Nothing pierces the wall.
  box(a,y,.075,span+.16,h+.08,.102,iron);
  if(wide){
    art('slats',a,y+.04,.133,span,h-.08,0xe2e3df);
    box(a,y,.16,span+.06,.103,.102,iron);
    box(a,cap,.17,span+.26,.27,.29,rim);
    for(const side of [-1,1])box(a+side*.86,y+.23,.158,.24,.036,.052,iron);
  }else{
    box(a,y+.03,.13,span,h-.043,.04,rim);
    box(a,y+.11,.15,span-.18,h*.41,.05,shade(paint,.78));
    art('pane',a,y+h*.54,.166,span-.18,h*.4);
    box(a+.48,y+1,.19,.07,.24,.085,brass);
    box(a+.4,y+1.12,.24,.2,.038,.04,brass);
    box(a,cap,.11,span+.26,.113,.2,trim);
  }
  for(const side of [-1,1])box(a+side*(span/2+.061),y,.108,.123,h,.191,wide?zinc:trim);
  box(a,y-.09,.21,span+.17,.145,.43,0xada690);
  box(x,y+1.56,.09,1.31,.37,.11,iron);
  art(name,x,y+1.574,.151,1.28,.342);
  const lamp=x+s*.23;
  box(lamp,y+2.16,.13,.39,.09,.3,iron);
  G.box(...at(lamp,.135,y+2.08),.295,.08,.21,0xffdb98);
  if(depth){
    // Folded metal canopy with a dark underside and two wall brackets.
    const l=a-span/2-.35,r=a+span/2+.35,high=cap+.55;
    const points=[at(l,1.16,high-.22),at(r,1.16,high-.22),at(r,0,high),at(l,0,high)];
    shopPanel(P,'rib',points,[0,.983,-.186],shade(paint,1.07));
    P.quad(points.slice().reverse(),[0,-.983,.186],rim);
    box(a,high-.31,1.16,r-l,.113,.085,rim);
    for(const u of [l+.075,r-.075]){
      box(u,high-.74,.049,.102,.761,.098,iron);
      P.tube(...at(u,.04,high-.055),...at(u,1.13,high-.27),.047,.047,iron,4,{top:false});
      P.tube(...at(u,.045,high-.68),...at(u,.91,high-.22),.039,.039,iron,4,{top:false});
    }
  }
}

function boxes(P,F,a,y,n){
  for(let i=0;i<n;i++){
    const u=a+i*.045,b=y+i*.473,v=.62-i*.069;
    const {box,art}=wallKit(P,F);
    box(u,b,v,.83,.466,.7,0x895c3d);
    art('crate',u,b,v+.357,.83,.47);
    for(const t of [-.28,0,.28])box(u+t,b+.448,v,.266,.028,.693,0xad8054);
  }
}

function paving(P,V,B,plan,F,ground){
  const {depth,gate,width,seed}=plan;
  if(!depth)return;
  const [name]=B.shop;
  const row=Math.ceil(depth/.75),cols=Math.ceil(width/.85),left=gate-width/2;
  const point=(u,v,h=.028)=>[u,ground(u,v)+h,-B.d/2-v];
  for(let i=0;i<cols;i++)for(let j=0;j<row;j++){
    const a=left+width*i/cols,b=a+width/cols,c=depth*j/row,d=c+depth/row;
    const uv=[[a,c],[b,c],[b,d],[a,d]];
    P.quad(uv.map(p=>point(...p)),up,0xafa99b);
    sdPave(P,uv);
  }
  const drain=depth-.25;
  shopPanel(P,'grate',[point(gate-.54,drain-.11,.048),point(gate+.54,drain-.11,.048),
    point(gate+.54,drain+.11,.048),point(gate-.54,drain+.11,.048)],up);
  const s=seed%2?1:-1,u=gate+s*(width/2-.69);
  if(name==='FLORIST'){
    for(let i=0;i<(width>5.6?3:2);i++){
      const x=u-s*i*.66,y=ground(x,.69)+.019,z=-B.d/2-.69;
      P.cyl(x,y,z,.207,.51,0xb05d3b,8,.315);
      P.cyl(x,y+.48,z,.343,.072,0xd08456,8);
      for(let j=0;j<6;j++)gardenSpray(V,j%3?0:1,x,y+.5,z,.78,.86+.12*i,2.4*j,.31,0xffdec1);
    }
  }else if(name!=='CHEMIST'&&name!=='BOUTIQUE'){
    const a=B.w/2-u,y=ground(u,.64)+.018;
    if(name==='BAKERY'||name==='DELI'){
      const {box}=wallKit(P,F);
      for(const side of [-1,1])box(a+side*.46,y,.62,.054,1.29,.062,zinc);
      for(let i=0;i<5;i++){
        box(a,y+.11+i*.237,.62,.925,.052,.702,iron);
        box(a,y+.155+i*.237,.62,.842,.065,.635,0xada398);
      }
      box(a,y+1.26,.62,.978,.065,.739,zinc);
    }else boxes(P,F,a,y,seed%3===1?1:2);
  }
  const r=rng(seed+36);
  for(const side of [-1,1]){
    const x=gate+side*(width/2+.65);
    if(Math.abs(x)>B.w/2-.26)continue;
    for(let j=0;j<3;j++){
      const v=.58+j*.65;
      gardenBed(V,...point(x,v,-.09),.62+r()*.43,seed+j,j===1&&r()<.58);
    }
  }
}

function serviceYard(P,G,V,B,heights){
  const {w,d,y0,fl,shop}=B,plan=yardPlan(B),{gate,seed,depth}=plan;
  const ground=(u,v)=>v2Drawn(...rearPoint(B,u,v),heights);
  const F=trFace(0,0,w,d,3),{box,art}=wallKit(P,F);
  const y=ground(gate,.16)+.039,top=y0+fl*3.5;
  const s=seed%2?1:-1,pipe=s>0?w-.23:.23;
  const heat=kitchen(shop[0]);
  // Wrap masonry skirting around the plinth, including steep foundations.
  for(let i=0,n=Math.ceil(w/3.7);i<n;i++){
    const a=w*(i+.5)/n,h=y0+.58;
    art('brick',a,B.yb,.057,w/n,h-B.yb,0xaba397);
  }
  box(w/2,y0+.58,.045,w,.089,.094,0xb7b09e);
  P.cyl(...F.at(pipe,.134,B.yb),.068,top-B.yb+.14,zinc,6);
  if(!B.flat){
    P.tube(...F.at(0,.332,top+.09),...F.at(w,.332,top+.09),.104,.104,zinc,6);
    P.tube(...F.at(pipe,.134,top-.26),...F.at(pipe,.332,top+.09),.07,.07,zinc,6);
  }
  for(let i=0;i<fl;i++)box(pipe,y0+.42+3.5*i,.14,.17,.062,.17,iron);
  if(y>y0-1.1&&y<y0+.44){
    deliveryBay(P,G,B,plan,F,y);
    paving(P,V,B,plan,F,ground);
  }else{
    box(w/2,y0+1.37,.081,3.61,1.12,.13,iron);
    art('pane',w/2,y0+1.42,.154,3.47,1.02);
  }
  const end=s>0?w-1.05:1.05;
  if(depth&&w>8)condenser(P,F,end,y0+2.28);
  else art('vent',end,y0+2.14,.029,.86,.68);
  const u=s>0?.94:w-.94,highWindow=w>9.7;
  box(u,y0+.98,.12,.52,.84,.24,0x838885);
  art('vent',u,y0+1.06,.25,.41,.54);
  for(const a of [u-.12,u+.12]){
    P.cyl(...F.at(a,.11,y0+1.82),.026,highWindow?.28:1.61,iron,5);
    if(highWindow)P.tube(...F.at(a,.11,y0+2.10),...F.at(a,0,y0+2.10),.026,.026,iron,5);
  }
  if(highWindow){
    box(u,y0+2.19,.045,1.67,.92,.097,iron);
    art('pane',u,y0+2.24,.105,1.56,.82);
    box(u,y0+2.17,.103,1.75,.074,.191,trim);
  }
  if(depth&&w>9.3){
    const a=end-s*.69;
    if(shop[0]==='BIKES'){
      for(const t of [-.45,.45])box(a+t,y0+.92,.21,.082,.1,.44,zinc);
      windowCycle(P,w/2-a,y0+.98,-d/2-.336,0xe3972b);
    }
    if(shop[0]==='FLORIST'||shop[0]==='CAFE'){
      const r=rng(seed);
      for(const off of [-.43,0,.43])box(a+off,y0+.01,.143,.049,2.03,.054,0x876348);
      for(let j=0;j<6;j++)box(a,y0+.23+j*.33,.167,1.34,.046,.044,0x906e4b);
      for(let j=0;j<12;j++)gardenSpray(V,j%3?1:0,...F.at(a+r()-.5,.27,y0+j*.135-.1),
        1.21,.74,Math.PI+r()*.6-.3,.21,0xffe4b7);
    }
  }
  for(const side of [-1,1]){
    const x=side*(w/2+1.15);
    if(!twClear(B.x+B.c*x,B.z-B.s*x,.8))continue;
    const S=trFace(0,0,w,d,side>0?0:1),kit=wallKit(P,S);
    kit.box(d/2,y0+.58,.033,d,.14,.126,trim);
    for(let j=0;j<2;j++){
      const a=d*(.31+.38*j);
      kit.box(a,y0+1.86,.047,2.23,1.03,.107,iron);
      kit.art(heat&&j===0?'vent':'pane',a,y0+1.91,.108,2.13,.91);
      kit.box(a,y0+1.77,.096,2.39,.107,.241,trim);
    }
    if(!B.flat){
      kit.box(d/2,top+.69,.278,1.23,.94,.08,trim);
      kit.art('vent',d/2,top+.76,.325,1.09,.78);
    }
  }
}

export {serviceRoof,serviceYard};

/* The harbour shop kit uses metres in the same +Z frame as shopDraw.
   Its glass and openings still belong to the shop. All trim uses the existing tile batches. */
import * as THREE from 'three';
import {shade,hash2} from './util.js';
import {glowMat} from './textures.js';

// One small atlas gives the existing illuminated fascia lettering a clean silhouette.
// UVs from 10 to 11 identify a sign on the shared glow material.
const lettering=new Map();
function shopLetters(shops){
  const canvas=document.createElement('canvas');
  canvas.width=2048;canvas.height=512;
  const g=canvas.getContext('2d');
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';
  shops.forEach(([name],i)=>{
    const serif=['BAKERY','BOOKS','TAVERN','BOUTIQUE','FLORIST','DELI'].includes(name);
    g.font=serif?'bold 86px Georgia,serif':'bold 83px Arial,sans-serif';
    const width=g.measureText(name).width,scale=Math.min(1,470/width);
    const u=(i%4+.5)/4,v=1-(Math.floor(i/4)+.5)/4;
    g.save();g.translate(2048*u,512*(1-v));g.scale(scale,scale);g.fillText(name,0,4);g.restore();
    const hw=(width/2+6)*scale/2048,hh=52*scale/512;
    lettering.set(name,{half:(width/2+6)*.0057,uv:[[u-hw+8,v-hh],[u+hw+8,v-hh],[u+hw+8,v+hh],[u-hw+8,v+hh]]});
  });
  const tex=new THREE.CanvasTexture(canvas);tex.anisotropy=4;
  const prev=glowMat.onBeforeCompile;
  glowMat.onBeforeCompile=(s,r)=>{
    prev.call(glowMat,s,r);
    s.uniforms.harbourText={value:tex};
    s.vertexShader='varying vec2 vLetter;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvLetter=uv-vec2(10.,0.);');
    s.fragmentShader='uniform sampler2D harbourText;varying vec2 vLetter;\n'+s.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      if(vLetter.x>=0.&&vLetter.x<=1.){
        if(texture2D(harbourText,vLetter).a<.42)discard;
        diffuseColor.rgb*=1.55;
      }`);
  };
}

function canopy(P,y,z,len,paint){
  const n=Math.round(len/.86)*2+1,sw=len/n;
  const panel=(points,normal,col)=>{
    P.quad(points,normal,col);
    P.quad(points.reverse(),normal.map(a=>-a),shade(col,.78));
  };
  for(let i=0;i<n;i++){
    const x=-len/2+i*sw,c=i%2?0xefe5ca:paint;
    const pt=(u,h,d)=>[x+u*sw,y+h,z+d];
    panel([pt(0,2.35,1.32),pt(1,2.35,1.32),pt(1,2.71,.08),pt(0,2.71,.08)],[0,.96,.28],c);
    // A sewn valance with a shallow scallop. Adjacent stripes share their endpoints.
    for(let j=0;j<3;j++){
      const a=j/3,b=(j+1)/3;
      panel([pt(a,j===0?2.21:2.145,1.32),pt(b,j===2?2.21:2.145,1.32),
        pt(b,2.35,1.32),pt(a,2.35,1.32)],[0,0,1],c);
    }
  }
  for(const side of [-1,1]){
    const x=side*(len/2-.1);
    P.tube(x,y+2.04,z+.04,x,y+2.335,z+1.26,.027,.024,0x494745,5);
    P.tube(x,y+2.66,z+.04,x,y+2.335,z+1.26,.025,.025,0x494745,5);
  }
}

const paneCount=span=>Math.max(1,Math.round(span/2.05));

function shopFacade(P,G,B,opening){
  const {w,d,y0:y,plan:{dx,iw}}=B,[name,paint]=B.shop;
  const z=d/2,brass=0xc6a263,rim=shade(paint,.53),frame=shade(paint,.65);
  const {half,uv}=lettering.get(name);
  P.box(0,y+2.65,z+.095,w-.22,.82,.19,rim);
  for(const h of [2.712,3.382])P.box(0,y+h,z+.197,w-.36,.027,.025,brass);
  G.tquad([[-half,y+2.75,z+.21],[half,y+2.75,z+.21],[half,y+3.343,z+.21],[-half,y+3.343,z+.21]],[0,0,1],0xfff4de,uv);
  for(const side of [-1,1]){
    const end=dx+side*opening/2,span=iw-end*side,x=end+side*span/2;
    // Door jambs and footings stop at the existing jamb line.
    P.box(end+side*.073,y,z+.055,.145,2.65,.15,frame);
    P.box(end+side*.073,y,z+.09,.145,.21,.12,brass);
    if(span<.74)continue;
    P.box(x,y+.04,z+.028,span,.45,.075,rim);
    P.box(x,y+.483,z+.047,span,.087,.14,frame);
    P.box(x,y+2.045,z-.052,span,.059,.125,frame);
    P.box(x,y+2.105,z-.012,span,.018,.057,brass);
    const bays=paneCount(span);
    for(let i=1;i<bays;i++)P.box(x-span*.5+i*span/bays,y+.55,z-.045,.059,2.1,.13,frame);
    for(let i=0;i<bays;i++){
      const cx=x-span*.5+(i+.5)*span/bays;
      P.box(cx,y+.107,z+.071,span/bays-.22,.32,.028,frame);
      P.box(cx,y+2.105,z-.052,.03,.54,.105,frame);
    }
  }
  canopy(P,y,z,w-.57,paint);
  const tone=[0x2c4844,0x353e50,0x504536][hash2(B.x,B.z)%3];
  for(const side of [-1,1]){
    P.box(side*(w/2-.123),y,z+.035,.24,2.65,.12,tone);
    P.box(side*(w/2-.123),y+.06,z+.06,.28,.25,.12,rim);
  }
}
export {shopLetters,shopFacade};

// A display cycle, contained in the depth of the existing shop window.
function windowCycle(I,x,y,z,col){
  const steel=0x88989b,rubber=0x25262c,leather=0x653925;
  const rod=(a,b,r,c=col)=>I.tube(x+a[0],y+a[1],z,x+b[0],y+b[1],z,r,r,c,5,{top:false});
  for(const hub of [-.5,.5]){
    const ring=(i,r)=>[hub+r*Math.cos(i*Math.PI/12),.327+r*Math.sin(i*Math.PI/12)];
    for(let i=0;i<24;i++){
      rod(ring(i,.30),ring(i+1,.30),.026,rubber);
      rod(ring(i,.271),ring(i+1,.271),.009,steel);
      if(i%2===0)rod([hub,.327],ring(i,.27),.004,steel);
    }
    I.tube(x+hub,y+.327,z-.025,x+hub,y+.327,z+.025,.029,.029,steel,8);
  }
  const pedal=[-.038,.294],post=[-.144,.773],head=[.364,.804],fork=[.40,.625];
  rod([-.5,.327],pedal,.017);rod([-.5,.327],post,.014);rod(pedal,[-.174,.893],.021);
  rod(pedal,fork,.024);rod(head,post,.019);rod([.5,.327],head,.02);
  rod(head,[.34,.919],.014,steel);rod([.34,.919],[.454,.94],.015,steel);
  rod([.45,.94],[.514,.94],.024,rubber);
  I.blob(x-.175,y+.882,z,.237,.061,.092,leather,{seg:8,rings:4,n:2.8});
  I.tube(x-.038,y+.294,z-.025,x-.038,y+.294,z+.027,.084,.084,steel,12,{bot:true});
  rod(pedal,[.09,.20],.014,rubber);rod([-.5,.327],[-.038,.217],.007,rubber);
  I.box(x+.09,y+.19,z,.085,.024,.105,rubber);
}

function shopDisplay(I,B,opening){
  const {dx,iw,def}=B.plan,z=B.d/2-.232,y=B.y0+.561;
  // The dado stays against the shop lining, clear of the stairs and door.
  const depth=B.plan.id*2;
  for(const wall of [-1,1]){
    if(B.plan.st?.sg===wall)continue;
    I.box(wall*(iw-.022),B.y0+.021,0,.016,.92,depth,shade(B.shop[1],.6));
    I.box(wall*(iw-.027),B.y0+.94,0,.042,.072,depth,0x76523c);
  }
  const side=dx<0?1:-1,start=dx+side*opening/2,span=iw-side*start;
  if(span<2.1)return;
  const cx=(iw*side+start)/2,seed=hash2(B.x,B.z);
  const palette=[0xac4131,0x285761,0xe4ac4f,0x2f4734,0xd3b78a,0x885348];
  I.box(cx,y-.026,z,span-.18,.026,.16,0x714733);
  if(def.kind==='bikes'){
    // Center bicycles between the mullions, allowing for half a tyre at the jamb.
    const bays=paneCount(span),offset=Math.min(span/2-.98,span*(bays-1)/(2*bays));
    if(offset>.88){
      windowCycle(I,cx-offset,y,z,0xc1432b);
      windowCycle(I,cx+offset,y,z,0xd08426);
    }else windowCycle(I,cx,y,z,0xc1432b);
  }else if(def.kind==='shelves'){
    for(let j=0;j<2;j++){
      const sy=y+j*.36;
      I.box(cx,sy,z,1.97,.054,.16,0x684e33);
      for(let i=0;i<13;i++){
        const x=cx+(i-6)*.142,h=.19+((seed+7*i+j)%5)*.024;
        I.box(x,sy+.054,z,.132,h,.125,palette[(seed+i*5+j)%6]);
        I.box(x,sy+.084,z+.064,.124,.022,.012,0xe5cd96);
      }
    }
  }else if(def.kind==='counter'||def.kind==='cafe'){
    for(let j=0;j<2;j++){
      const sy=y+.29*j;
      I.box(cx,sy,z,1.73,.048,.19,0x85512b);
      for(let i=0;i<6;i++){
        const x=cx+(i-2.5)*.267;
        I.blob(x,sy+.045,z,.26,.15,.162,i%2?0xc98941:0xe3a763,{seg:6,rings:3});
        I.box(x,sy+.198,z+.041,.102,.046,.015,0xffeed4);
      }
    }
    for(const s of [-1,1])I.box(cx+s*.83,y,z,.04,.52,.08,0x826241);
  }else{
    for(let i=-1;i<=1;i++){
      const x=cx+i*.48;
      I.cyl(x,y,z,.075,.23,0xb6613f,8,.096);
      for(let k=0;k<7;k++){
        const a=k*2.4,s=Math.sin(a),h=.46+.2*Math.cos(a);
        I.leaf([[x,y+.19,z],[x+.09*s,y+.36,z],[x+.185*s,y+h,z+.06*Math.cos(a)]],
          [.025,.115,.006],k%2?0x497949:0x66873b,.1);
      }
    }
  }
}
export {shopDisplay};

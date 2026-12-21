/* A single local sheet for the shop service fittings. Keep the tile's
   shadow material, fog, wind, surface noise and night lighting. */
import * as THREE from 'three';
import {propMat} from './textures.js';
import {TW_SHOPS} from './v2town.js';
import {rng} from './util.js';

const panels=new Map();
let material;
function shopSheet(){
  const canvas=document.createElement('canvas');
  const N=canvas.width=canvas.height=1024,g=canvas.getContext('2d'),r=rng(73451);
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  function tile(id,x,y,w,h,draw){
    panels.set(id,[(x+3)/N,1-(y+h-3)/N,(x+w-3)/N,1-(y+3)/N]);
    g.save();g.translate(x,y);g.beginPath();g.rect(0,0,w,h);g.clip();
    draw();
    g.restore();
  }
  TW_SHOPS.forEach(([name,col],i)=>tile(name,i%4*256,(i>>2)*64,256,64,()=>{
    const paint='#'+col.toString(16).padStart(6,'0');
    rect(0,0,256,64,'#fff5db');rect(5,5,246,54,paint);rect(8,8,240,48,'#15262a61');
    g.textAlign='center';g.fillStyle='#fff6d9';
    g.font='bold 26px Georgia,serif';g.fillText(name,128,31,215);
    g.font='bold 15px Arial,sans-serif';g.fillText('D E L I V E R I E S',128,50);
    for(const x of [14,239])for(const y of [13,48])rect(x,y,3,3,'#d3bd87');
  }));
  tile('slats',0,256,512,256,()=>{
    for(let y=0;y<256;y+=8){
      rect(0,y,512,8,'#797974');rect(0,y+1,512,6,'#c6c7c4');
      rect(0,y+2,512,2,'#efefec');rect(0,y+5,512,2,'#adadaa');
    }
    for(const x of [0,512]){
      const grad=g.createLinearGradient(x,0,x?458:54,0);
      grad.addColorStop(0,'#161717b0');grad.addColorStop(1,'#16171700');
      rect(x,0,x?-54:54,256,grad);
    }
  });
  tile('fan',512,256,256,256,()=>{
    rect(0,0,256,256,'#ced0c8');
    g.translate(128,128);
    const ring=(rad,fill,stroke)=>{
      g.beginPath();g.arc(0,0,rad,0,2*Math.PI);
      if(fill){g.fillStyle=fill;g.fill();}
      if(stroke){g.strokeStyle=stroke;g.stroke();}
    };
    ring(118,'#818781');ring(112,'#242c30');
    for(let i=0;i<6;i++){
      g.rotate(Math.PI/3);
      g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(-37,-37,-14,-102);
      g.quadraticCurveTo(26,-116,52,-83);g.lineTo(0,0);g.fillStyle='#505b5b';g.fill();
    }
    g.lineWidth=3;
    for(let d=22;d<115;d+=10)ring(d,null,'#959d97');
    for(let j=0;j<6;j++){rect(0,-1,112,3,'#b8bbb0');g.rotate(Math.PI/3);}
    ring(18,'#929793','#d1d6cc');
  });
  tile('vent',768,256,256,256,()=>{
    rect(0,0,256,256,'#888a83');
    for(let y=10;y<246;y+=13){
      rect(9,y,238,13,'#343b3c');rect(9,y,238,6,'#959c97');rect(9,y,238,2,'#e4e2d7');
    }
    for(const x of [13,240])for(const y of [12,241])rect(x,y,4,4,'#3e4847');
  });
  tile('solar',0,512,512,256,()=>{
    rect(0,0,512,256,'#bcc3c1');
    for(let x=6;x<500;x+=50)for(let y=6;y<250;y+=49){
      rect(x,y,49,48,r()<.5?'#223852':'#263e5c');
      for(let j=4;j<49;j+=8)rect(x+j,y,1,48,'#546984');
    }
    const sun=g.createLinearGradient(0,0,189,256);
    sun.addColorStop(0,'#96bfec55');sun.addColorStop(1,'#ccdfff00');rect(0,0,512,256,sun);
  });
  tile('crate',512,512,256,256,()=>{
    rect(0,0,256,256,'#43342a');
    for(let j=0;j<4;j++){
      rect(0,j*64,256,57,j%2?'#c1915c':'#d1a16f');
      for(let k=0;k<48;k++)rect(r()*225,j*64+r()*57,6+r()*69,1,'#573c302c');
    }
    for(const a of [2,225]){
      rect(a,0,29,256,'#9f7146');
      for(let y=23;y<256;y+=64)rect(a+11,y,6,6,'#413935');
    }
    rect(92,17,72,21,'#342720');
    g.textAlign='center';g.font='bold 28px Arial';g.fillStyle='#503827';g.fillText('C A Y',128,105);
  });
  tile('pane',768,512,256,256,()=>{
    rect(0,0,256,256,'#30393b');
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const x=7+61*i,y=8+121*j,sky=g.createLinearGradient(x,y,x+23,y+97);
      sky.addColorStop(0,'#79939f');sky.addColorStop(1,'#33424a');
      rect(x,y,57,115,sky);rect(x,y,57,13,'#19292f7c');rect(x,y+112,57,3,'#b4b6ac');
    }
  });
  tile('brick',0,768,512,256,()=>{
    rect(0,0,512,256,'#bbb3a8');
    for(let j=0;j<10;j++)for(let k=-1;k<10;k++){
      const x=k*52+(j%2)*26;
      rect(x,j*26,50,24,'#746861');
      rect(x,j*26+2,50,22,'hsl(22,13%,'+(60+r()*19)+'%)');
    }
  });
  tile('grate',512,768,256,256,()=>{
    rect(0,0,256,256,'#454a47');
    for(let j=0;j<20;j++)rect(0,j*13,256,6,'#99998e');
    for(let i=0;i<6;i++)rect(i*50,0,6,256,'#bab7a6');
  });
  tile('rib',768,768,256,256,()=>{
    rect(0,0,256,256,'#e5e5e2');
    for(let j=0;j<16;j++){
      rect(j*16,0,4,256,'#adaeac');rect(j*16+4,0,2,256,'#fff');
    }
  });
  for(let i=0;i<19000;i++)rect(r()*N,r()*N,1+r()*2,r()<.05?2+r()*28:2,'#3928191c');
  const tex=new THREE.CanvasTexture(canvas);tex.anisotropy=4;
  return tex;
}

// Reserve U 16..17 and V 0..0.25, outside the rail, paving and roof codes.
function shopMaterial(){
  if(material)return material;
  const sheet=shopSheet(),m=material=propMat.clone();
  m.customProgramCacheKey=()=>'harbour-service';
  m.onBeforeCompile=(s,r)=>{
    propMat.onBeforeCompile(s,r);
    s.uniforms.shopSheet={value:sheet};
    s.fragmentShader='uniform sampler2D shopSheet;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(vSdU>=16.0&&vSdU<=17.0&&vSd>=0.0&&vSd<=.25)
        diffuseColor.rgb*=texture2D(shopSheet,vec2(vSdU-16.0,4.0*vSd)).rgb;`);
  };
  return m;
}

function shopPanel(P,id,pts,n,tint=0xffffff){
  const [a,b,c,d]=panels.get(id);
  P.tquad(pts,n,tint,[[14+a,b*.25],[14+c,b*.25],[14+c,d*.25],[14+a,d*.25]]);
}

export {shopMaterial,shopPanel};

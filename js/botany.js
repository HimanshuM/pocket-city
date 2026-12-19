/* Lone Peak canopy. Reuse the forest's instance buffers, wind and distance fade. */
import * as THREE from 'three';
import {terrainArt} from './groundcover.js';
import {rng,shade} from './util.js';
import {swayed} from './geometry.js';
import bark from '../art/bark_brown_02.jpg?inline';

// A branched spray with asymmetric leaf blades, veins and a translucent-looking rim.
// Alpha testing keeps these cards depth-writing even where dozens of crowns overlap.
let sheet;
function sprayTexture(){
  if(sheet)return sheet;
  const c=document.createElement('canvas'),r=rng(6418);
  c.width=c.height=1024;
  const g=c.getContext('2d');
  function shoot(x,y,angle,length,depth){
    const u=x+Math.cos(angle)*length,v=y+Math.sin(angle)*length;
    g.lineWidth=depth*1.5+1;g.strokeStyle='#807959';
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
    if(depth){
      for(let i=0;i<6;i++){
        const t=.18+i*.15;
        shoot(x+(u-x)*t,y+(v-y)*t,angle+(i%2?1:-1)*(.55+r()*.7),length*(.36+r()*.19),depth-1);
      }
    }else for(let i=0;i<8;i++){
      const t=.1+i*.12;
      g.save();g.translate(x+(u-x)*t,y+(v-y)*t);g.rotate(angle+(i%2?1:-1)*(.27+r()*.85));
      const L=29+r()*34,w=L*(.18+r()*.15),light=34+r()*27;
      g.fillStyle='hsl('+(79+r()*33)+',42%,'+light+'%)';
      g.beginPath();g.bezierCurveTo(L*.33,-w,L*.65,-w,L,0);
      g.bezierCurveTo(L*.74,w*.58,L*.25,w*1.35,0,0);g.fill();
      g.lineWidth=1.6;g.strokeStyle='rgba(235,241,160,.42)';
      g.beginPath();g.moveTo(0,0);g.lineTo(L*.9,0);g.stroke();g.restore();
    }
  }
  g.save();g.translate(0,512);
  shoot(250,510,-1.61,278,2);g.restore();
  for(let i=1;i<4;i++)frondTile(g,r,i);
  const tex=new THREE.CanvasTexture(c);tex.anisotropy=2;sheet=tex;return tex;
}

// Four tiles share one sampler. Canvas coordinates run downwards and the
// texture is flipped on upload, so tile zero starts on the lower left.
function frondTile(g,r,tile){
  g.save();
  g.translate(512*(tile%2),tile<2?512:0);
  g.beginPath();g.rect(0,0,512,512);g.clip();
  const leaf=(x,y,a,length,w,hue,light)=>{
    g.save();g.translate(x,y);g.rotate(a);
    const color=g.createLinearGradient(0,-w,0,w);
    for(const [t,b] of [[0,6],[.47,1],[.51,-8],[1,-2]])color.addColorStop(t,'hsl('+hue+',43%,'+(light+b)+'%)');
    g.fillStyle=color;
    g.beginPath();g.moveTo(0,0);
    g.bezierCurveTo(length*.16,-w,length*.65,-w,length,0);
    g.bezierCurveTo(length*.76,w*.4,length*.2,w*1.25,0,0);
    g.fill();g.restore();
  };
  if(tile===3){
    // A single split leaf with a pale rib, uneven margins and paired veins.
    leaf(256,489,-Math.PI/2,480,270,99,49);
    for(const side of [-1,1])for(let i=0;i<19;i++){
      const t=(i+1)/21,y=480-t*428,w=205*Math.pow(Math.sin(t*Math.PI),.7);
      g.beginPath();g.moveTo(256,y);g.quadraticCurveTo(256+side*w*.45,y-19,256+side*w,y-69);
      g.lineWidth=2;g.strokeStyle='rgba(238,248,158,.45)';g.stroke();
      if(r()<.24){
        g.save();g.globalCompositeOperation='destination-out';
        g.beginPath();g.moveTo(256+side*w*.36,y-22);g.lineTo(256+side*240,y-97);
        g.lineTo(256+side*240,y-77);g.fill();g.restore();
      }
    }
  }else{
    const palm=tile===2,n=palm?31:17;
    for(const side of [-1,1])for(let i=0;i<n;i++){
      const t=(i+r()*.45)/n,y=446-404*t;
      const length=(palm?211:195)*(.68+.38*Math.sin((t+.12)*3.5))*(1-t**4)*(.91+r()*.14);
      const a=-.17-t*.61-r()*.12,angle=side>0?a:Math.PI-a;
      const light=38+t*15+r()*13;
      if(palm)leaf(256,y,angle,length,8+r()*5,79+r()*20,light);
      else{
        leaf(256,y,angle,length,7,86,light);
        for(let j=0;j<9;j++)for(const dir of [-1,1]){
          const u=(j+.5)/10;
          leaf(256+length*u*Math.cos(angle),y+length*u*Math.sin(angle),angle+dir*.62,
            length*.151*(1.1-u*.62),4.1,95+r()*17,light+r()*6);
        }
      }
    }
    leaf(256,76,-Math.PI/2,70,9,86,61);
  }
  g.beginPath();g.moveTo(249,510);g.lineTo(256,14);g.lineTo(263,510);
  g.fillStyle='#acc170';g.fill();
  g.restore();
}

function panel(P,tile,quad,normal,color,low,high){
  const u=(tile%2)*.5+.003,v=Math.floor(tile/2)*.5+.003;
  const a=v+low*.494,b=v+high*.494;
  const uv=[[u,a],[u+.494,a],[u+.494,b],[u,b]];
  P.tquad(quad,normal,color,uv);
}

// Bend each frond along an arc. The alpha mask provides the individual leaflets.
function rosette(P,r,tile,x,y,z,size,count,g){
  const palm=tile===2,wide=tile===3,steps=palm?5:3;
  for(let i=0;i<count;i++){
    const a=2.39996*i+r()*.33,c=Math.cos(a),s=Math.sin(a),tier=i/count;
    const length=size*(.75+.31*r())*(1-.34*tier);
    const width=length*(wide?.38:palm?.16:.23);
    const arch=length*(palm?.32:wide?.59:.82),tip=size*(tier*(palm?.97:.82)+(palm?-.6:.06));
    const bend=length*(r()-.5)*.27,tilt=(r()-.5)*.53;
    const color=shade(g,.94+.45*tier+r()*.32);
    const row=(t,sign)=>{
      const off=sign*width+bend*t*t;
      return [x+length*c*t-s*off,y+tip*t+arch*t*(1-t)*2+tilt*sign*width*t,z+length*s*t+c*off];
    };
    for(let j=0;j<steps;j++){
      const lo=j/steps,hi=(j+1)/steps,slope=(tip+arch*(2-2*(lo+hi)))/length;
      const n=1/Math.hypot(1,slope);
      panel(P,tile,[row(lo,-1),row(lo,1),row(hi,1),row(hi,-1)],
        [-c*slope*n,n,-s*slope*n],shade(color,.75+.37*hi),lo,hi);
    }
  }
}

function understory(P,g,k){
  const r=rng(6041+k),palm=k===4,tree=k===5;
  if(palm||tree){
    const h=palm?11.5:3.6,lean=palm?.9:0,radius=palm?.221:.187;
    swayed(0,h,palm?.22:.12,()=>{
      const at=t=>[lean*t*t,h*t-.17*(1-t),.12*Math.sin(t*Math.PI)];
      for(let i=0;i<6;i++){
        const width=j=>radius*(j===0?1.39:1-j*.05);
        P.tube(...at(i/6),...at((i+1)/6),width(i),width(i+1),palm?0x987e60:0x614f38,8,{top:false});
      }
      P.blob(lean,h-.27,0,.68,.65,.66,0x675236,{seg:6,rings:4,lump:.25});
      rosette(P,r,palm?2:1,lean,h,0,palm?4.75:2.8,palm?15:12,shade(g,.82));
    });
  }else{
    const broad=k===6;
    rosette(P,r,broad?3:1,0,-.08,0,broad?1.85:1.04,broad?9:11,broad?0x497c3c:0x54833b);
    // Short, wide outer leaves fill the gaps around a plant's base. Keep
    // their stems at the same terrain sample as the parent on steep ground.
    rosette(P,r,broad?1:3,0,-.06,0,broad?1.27:.79,5,broad?0x587235:0x427238);
    if(broad)swayed(0,2,.06,()=>{
      // Two upright spikes with overlapping bracts.
      for(const side of [-1,1]){
        const h=side===1?1.38:1.05;
        P.tube(0,0,0,.28*side,h,.1,.019,.011,0x527731,4,{top:false});
        for(let i=0;i<5;i++){
          const x=.28*side,y=h-.21+i*.05;
          P.tube(x,y,.1,x+(i%2?1:-1)*(.113-i*.014),y+.106,.115,.048,0,i>2?0xeb9a33:0xbc4c21,5);
        }
      }
    });
  }
}

function crown(P,g,k){
  const r=rng(7193+131*k),bush=k>=6,small=k===3;
  const height=bush?1.4:small?6.2:k===2?12.4:15.8,radius=bush?.92:small?1.9:4.6;
  const start=bush?.14:small?1.35:k===2?4:8.8,base=bush?.046:small?.2:k===2?.42:.5;
  const wood=0x8a7964;
  if(!bush&&!small){
    const ground=rng(924+k);
    for(let i=0;i<3;i++){
      const a=i*2.094+ground();
      rosette(P,ground,i===1?3:1,Math.cos(a)*base,.06,Math.sin(a)*base,.63+ground()*.69,5,0x467732);
    }
  }
  swayed(0,height,.16,()=>{
    P.cyl(0,-.38,0,base,start+.59,wood,10,base*.63,{top:false});
    if(!bush)for(let i=0;i<6;i++){
      const a=i*1.047+r()*.5,c=Math.cos(a),s=Math.sin(a),len=base*(2+r()*2);
      P.tube(0,base*(2.4+r()*3),0,c*len*.58,.25,s*len*.58,base*.55,base*.32,wood,6,{top:false});
      P.tube(c*len*.58,.25,s*len*.58,c*len,-len*.92,s*len,base*.33,.025,wood,5,{top:false});
    }
    for(let i=0;i<(bush?4:small?7:10);i++){
      const a=i*2.39996+r()*.52,c=Math.cos(a),s=Math.sin(a),t=i/(bush?4:small?7:10);
      const reach=terrainArt&&!bush?1.1+.26*Math.sin(k*13+i*4.8):1;
      const ext=radius*(.34+.28*r())*(1-t*.65)*reach,h=start+(height-start)*(.25+.49*t);
      const at=[ext*c,h,ext*s];
      P.tube(0,start-.05,0,...at,base*.44,.038,wood,5,{top:false});
      for(let j=-1;j<=1;j++){
        const b=a+j*.89,dx=Math.cos(b),dz=Math.sin(b),l=radius*(.16+r()*.23);
        const tip=[at[0]+dx*l,h+(.06+r()*.13)*height,at[2]+dz*l];
        if(!bush)P.tube(...at,...tip,.06,.014,wood,4,{top:false});
        for(let f=0;f<2;f++){
          const rot=b+(f-.5)*1.84,ux=Math.cos(rot),uz=Math.sin(rot);
          const w=radius*(.25+r()*.19),rise=w*(r()*1.55-.48);
          const pt=(side,d)=>[tip[0]+w*(ux*d-uz*side),tip[1]+rise*d,tip[2]+w*(uz*d+ux*side)];
          const quad=[pt(-1,-.12),pt(1,-.12),pt(1,1.52),pt(-1,1.52)];
          const color=shade(g,(1.05+.6*r()+t*.3)*(terrainArt?.74+.33*t:1));
          panel(P,0,quad,[0,1,0],color,0,1);
        }
      }
    }
  });
}

// Convert card coordinates to a separate attribute. The usual UV channel is reserved for wind.
function plantGeometry(P,k){
  const blade=new Float32Array(P.uv.length);
  const height=[15.8,15.8,12.4,6.2,11.5,3.6,2,1,1.4][k];
  const sway=[.16,.16,.16,.16,.22,.12,.06,.05,.10][k];
  for(let i=0;i<P.uv.length;i+=2){
    if(P.uv[i]<2){
      // Zero leaves the colours on flower spikes and fruit untouched.
      if(P.uv[i]<-9.5&&P.uv[i+1]>.4)blade[i]=k===4?-2:-1;
      continue;
    }
    blade[i]=P.uv[i]-1;blade[i+1]=P.uv[i+1];
    P.uv[i]=-10-sway*Math.pow(Math.max(0,P.p[i/2*3+1]/height),1.5);P.uv[i+1]=.3;
  }
  const geo=P.build();
  geo.setAttribute('blade',new THREE.BufferAttribute(blade,2));
  return geo;
}

function plantMaterial(mat,depth){
  const leaves=sprayTexture(),wood=new THREE.TextureLoader().load(bark);
  // Render both sides of one face instead of storing the same blade twice.
  // Keep light through a blade when looking up at the canopy.
  mat.side=mat.shadowSide=depth.side=THREE.DoubleSide;
  wood.wrapS=wood.wrapT=THREE.RepeatWrapping;
  for(const m of [mat,depth]){
    const prev=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-botany';
    m.onBeforeCompile=(sh,r)=>{
      prev.call(m,sh,r);
      sh.uniforms.leaves={value:leaves};sh.uniforms.wood={value:wood};
      sh.vertexShader='attribute vec2 blade; varying vec2 vBlade; varying vec3 vBark;\n'+sh.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nvBlade=blade; vBark=position;');
      sh.fragmentShader='uniform sampler2D leaves,wood; varying vec2 vBlade; varying vec3 vBark;\n'+sh.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
        if(vBlade.x>.5){
          vec4 spray=texture2D(leaves,vec2(vBlade.x-1.,vBlade.y));
          if(spray.a<.32)discard;
          diffuseColor.rgb*=.60+spray.rgb*.87;
        }`+(m===depth?'':`else if(vBlade.x<-.5){
          vec2 st=vec2(atan(vBark.x,vBark.z)*.47746,vBark.y*.72);
          vec3 grain=texture2D(wood,st).rgb;
          diffuseColor.rgb*=clamp(grain*3.2,.32,1.65);
          if(vBlade.x<-1.5){
            float band=fract(6.7*vBark.y+.08*sin(9.*vBark.x)+.04*sin(vBark.y*18.));
            diffuseColor.rgb*=.78+.31*smoothstep(.0,.14,band);
          }
        }`));
      // Discard hidden sides of the solid branches before shading bark.
      if(m===mat){
        sh.vertexShader=sh.vertexShader.replace('#include <lights_lambert_vertex>',`#include <lights_lambert_vertex>
          #ifdef DOUBLE_SIDED
          if(blade.x>.5){vLightBack=vLightFront*.83;vIndirectBack=vIndirectFront*.91;}
          #endif`);
        sh.fragmentShader=sh.fragmentShader.replace('#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nif(vBlade.x<.5&&!gl_FrontFacing)discard;');
      }
    };
  }
}
export {sprayTexture,crown,understory,plantGeometry,plantMaterial};

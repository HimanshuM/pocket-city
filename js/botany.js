/* Lone Peak canopy. Reuse the forest's instance buffers, wind and distance fade. */
import * as THREE from 'three';
import {rng,shade} from './util.js';
import {swayed} from './geometry.js';
import bark from '../art/bark_brown_02.jpg?inline';

// A branched spray with asymmetric leaf blades, veins and a translucent-looking rim.
// Alpha testing keeps these cards depth-writing even where dozens of crowns overlap.
function sprayTexture(){
  const c=document.createElement('canvas'),r=rng(6418);
  c.width=c.height=512;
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
  shoot(250,510,-1.61,278,2);
  const tex=new THREE.CanvasTexture(c);tex.anisotropy=2;return tex;
}

function crown(P,g,k){
  const r=rng(7193+131*k),bush=k>=6,small=k===3;
  const height=bush?1.4:small?6.2:k===2?12.4:15.8,radius=bush?.92:small?1.9:4.6;
  const start=bush?.14:small?1.35:k===2?4:8.8,base=bush?.046:small?.2:k===2?.42:.5;
  const wood=0x8a7964;
  swayed(0,height,.16,()=>{
    P.cyl(0,-.38,0,base,start+.59,wood,10,base*.63,{top:false});
    if(!bush)for(let i=0;i<6;i++){
      const a=i*1.047+r()*.5,c=Math.cos(a),s=Math.sin(a),len=base*(2+r()*2);
      P.tube(0,base*(2.4+r()*3),0,c*len*.58,.25,s*len*.58,base*.55,base*.32,wood,6,{top:false});
      P.tube(c*len*.58,.25,s*len*.58,c*len,-.95,s*len,base*.33,.025,wood,5,{top:false});
    }
    for(let i=0;i<(bush?6:small?8:12);i++){
      const a=i*2.39996+r()*.52,c=Math.cos(a),s=Math.sin(a),t=i/(bush?6:small?8:12);
      const ext=radius*(.34+.28*r())*(1-t*.65),h=start+(height-start)*(.25+.49*t);
      const at=[ext*c,h,ext*s];
      P.tube(0,start-.05,0,...at,base*.44,.038,wood,5,{top:false});
      for(let j=-1;j<=1;j++){
        const b=a+j*.89,dx=Math.cos(b),dz=Math.sin(b),l=radius*(.16+r()*.23);
        const tip=[at[0]+dx*l,h+(.06+r()*.13)*height,at[2]+dz*l];
        if(!bush)P.tube(...at,...tip,.06,.014,wood,4,{top:false});
        for(let f=0;f<2;f++){
          const rot=b+(f-.5)*1.84,ux=Math.cos(rot),uz=Math.sin(rot);
          const w=radius*(.25+r()*.21),rise=w*(r()*1.55-.48);
          const pt=(side,d)=>[tip[0]+w*(ux*d-uz*side),tip[1]+rise*d,tip[2]+w*(uz*d+ux*side)];
          const quad=[pt(-1,-.12),pt(1,-.12),pt(1,1.52),pt(-1,1.52)];
          const color=shade(g,1.05+.6*r()+t*.3);
          const uvs=[[0,0],[1,0],[1,1],[0,1]];
          P.tquad(quad,[0,1,0],color,uvs);
          P.tquad(quad.reverse(),[0,1,0],color,uvs.reverse());
        }
      }
    }
  });
}

// Convert card coordinates to a separate attribute. The usual UV channel is reserved for wind.
function plantGeometry(P,k){
  const blade=new Float32Array(P.uv.length);
  for(let i=0;i<P.uv.length;i+=2){
    if(P.uv[i]<2){if(k<4||k===8)blade[i]=-1;continue;}
    blade[i]=P.uv[i]-1;blade[i+1]=P.uv[i+1];
    P.uv[i]=-10-.13*Math.min(1,P.p[i/2*3+1]/(k===8?1.5:12));P.uv[i+1]=.3;
  }
  const geo=P.build();
  geo.setAttribute('blade',new THREE.BufferAttribute(blade,2));
  return geo;
}

function plantMaterial(mat,depth){
  const leaves=sprayTexture(),wood=new THREE.TextureLoader().load(bark);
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
        }`+(m===depth?'':`else if(vBlade.x<-.5 && vSd<-.1 && vSd>-.8){
          vec2 st=vec2(atan(vBark.x,vBark.z)*.47746,vBark.y*.72);
          vec3 grain=texture2D(wood,st).rgb;
          diffuseColor.rgb*=clamp(grain*3.2,.32,1.65);
        }`));
    };
  }
}
export {crown,plantGeometry,plantMaterial};

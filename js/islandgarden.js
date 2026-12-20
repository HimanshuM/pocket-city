/* Island vegetation in the existing 80 m tiles. The four cutouts share one
   texture and one material. All coordinates are local to a tile or a house. */
import * as THREE from 'three';
import {hash2,rng,shade} from './util.js';
import {addNightLights} from './nightlights.js';
import {WIND_GLSL,WIND_U,addClouds} from './clouds.js';

let gardenMat,gardenDepth;
function gardenSheet(){
  const c=document.createElement('canvas'),r=rng(8702941);
  c.width=c.height=1024;
  const g=c.getContext('2d');
  const stem=(x,y,u,v,width,color)=>{
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  };
  function leaf(x,y,a,len,w,color){
    g.save();g.translate(x,y);g.rotate(a);
    g.fillStyle=color;g.beginPath();g.moveTo(0,0);
    g.bezierCurveTo(len*.26,-w,len*.6,-w*.62,len,0);
    g.bezierCurveTo(len*.47,.47*w,len*.19,w,0,0);g.fill();
    stem(0,0,len*.83,0,Math.max(.8,w*.08),'#edff9245');
    g.restore();
  }
  for(let tile=0;tile<4;tile++){
    g.save();g.translate(tile%2*512,tile<2?512:0);
    g.beginPath();g.rect(4,4,504,504);g.clip();
    if(tile<2){
      // Arching bougainvillea and a leafy branch. Layer the darker sprays first.
      const bloom=tile===0;
      for(let j=0;j<24;j++){
        const t=(j+.5)/24,a=t*2.7-2.92+r()*.19;
        const cx=256+Math.cos(a)*(116+r()*57),cy=345+Math.sin(a)*(155+r()*106);
        stem(256,496,cx,cy,4,'#605334');
        for(let k=0;k<6;k++){
          const u=cx+r()*114-57,v=cy+r()*132-67;
          stem(cx,cy,u,v,2,'#536730');
          for(let l=0;l<9;l++){
            const x=u+r()*69-34,y=v+r()*64-32;
            leaf(x,y,r()*6.28,17+24*r(),10+r()*13,
              'hsl('+(78+47*r())+',48%,'+(14+17*r()+j*.66)+'%)');
          }
          if(bloom&&r()<.74)for(let m=0;m<9;m++){
            const x=u+r()*69-34,y=v+r()*59-29;
            for(let l=0;l<3;l++)leaf(x,y,l*2.095+r()*.6,10+r()*9,10+r()*5,
              'hsl('+(328+23*r())+',83%,'+(52+24*r())+'%)');
            g.fillStyle='#ffed9c';g.fillRect(x-2,y-2,4,4);
          }
        }
      }
    }else if(tile===2){
      // Palm leaf with drooping tips, drawn along the local branch axis.
      for(const side of [-1,1])for(let i=0;i<37;i++){
        const q=i/37,y=461-435*q,len=(130+116*Math.sin(q*3.14))*(1-q**4)*(.77+.21*r());
        const a=.21-q*.92+r()*.17;
        leaf(256,y,side===1?a:Math.PI-a,len,5+r()*5,'hsl('+(78+26*r())+',55%,'+(25+19*r()+q*9)+'%)');
      }
      stem(256,509,256,13,6,'#909b46');
    }else{
      // Layers of sword ferns, fine grasses and broad leaves for the forest floor.
      for(let j=0;j<95;j++){
        const x=96+r()*320,h=86+300*r(),lean=(x-256)*.41+r()*133-67;
        leaf(x,504,Math.atan2(-h,lean),h,r()*12+4,'hsl('+(66+r()*53)+',45%,'+(18+19*r())+'%)');
      }
      for(let j=0;j<21;j++){
        const x=112+r()*287,dx=(x-256)*.66+r()*157-78,h=157+r()*294;
        const pt=t=>[x+dx*t,504-h*(t+1.6*t*(1-t))];
        for(let i=1;i<21;i++){
          const t=i/20,p=pt(t),q=pt(t-.05);
          stem(...q,...p,2.5,'#647636');
          for(const side of [-1,1]){
            const a=Math.atan2(p[1]-q[1],p[0]-q[0])+side*.96;
            leaf(...p,a,(1-t*.76)*(41+r()*48),9+r()*6,
              'hsl('+(79+r()*31)+',51%,'+(19+j*.58+13*r()+6*t)+'%)');
          }
        }
      }
    }
    g.restore();
  }
  // Filter colour with coverage to keep the transparent gutter out of the leaf edges.
  const map=new THREE.CanvasTexture(c);
  map.premultiplyAlpha=true;
  return map;
}

function gardenFinish(mat){
  const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'-island-leaves';
  mat.onBeforeCompile=(sh,r)=>{
    prev.call(mat,sh,r);
    sh.vertexShader=sh.vertexShader.replace('#include <lights_lambert_vertex>',`#include <lights_lambert_vertex>
      vLightBack=vLightFront*.86;vIndirectBack=vIndirectFront*.96;`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
      diffuseColor.rgb*=1.22/max(.36,diffuseColor.a);`);
  };
}

// Bend the tips, with the same offset at each frond joint and in its shadow.
function gardenWind(mat){
  const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'-fronds';
  mat.onBeforeCompile=(sh,r)=>{
    prev.call(mat,sh,r);
    Object.assign(sh.uniforms,WIND_U);
    sh.vertexShader=WIND_GLSL+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 gardenPos=(modelMatrix*vec4(position,1.)).xyz;
      float tip=fract(uv.y*2.);
      float bend=uv.y>.5&&uv.x<.5?.23:(uv.x>.5&&uv.y<.5?.115:.047);
      float gust=.5+.36*sin(wT*1.7-dot(gardenPos.xz,wD)*.15)+.14*sin(wT*5.+gardenPos.y);
      transformed.xz+=wD*wK*gust*bend*tip*tip;`);
  };
}

function gardenMaterial(){
  if(!gardenMat){
    gardenMat=new THREE.MeshLambertMaterial({map:gardenSheet(),alphaTest:.36,vertexColors:true,side:THREE.DoubleSide});
    addNightLights(gardenMat);addClouds(gardenMat);
    gardenFinish(gardenMat);
    gardenDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,
      map:gardenMat.map,alphaTest:gardenMat.alphaTest,side:THREE.DoubleSide});
    gardenWind(gardenMat);gardenWind(gardenDepth);
  }
  return gardenMat;
}

function gardenMesh(V){
  if(!V.i.length)return null;
  const mesh=new THREE.Mesh(V.build(),gardenMaterial());
  mesh.customDepthMaterial=gardenDepth;
  mesh.receiveShadow=true;mesh.castShadow=true;
  return mesh;
}

function panel(V,tile,points,tint,lo=0,hi=1){
  const u=tile%2*.5+.004,a=Math.floor(tile/2)*.5+.004;
  const b=a+lo*.492,d=a+hi*.492;
  // GB.tquad adds 2 to U for the vehicle atlas. Here the map is bound directly.
  V.tquad(points,[0,1,0],tint,[[u-2,b],[u-1.508,b],[u-1.508,d],[u-2,d]]);
}
function gardenSpray(V,tile,x,y,z,w,h,angle,lean,tint){
  const dx=Math.cos(angle),dz=Math.sin(angle);
  const pt=(s,t)=>[x+dx*w*s*.5-dz*lean*t,y+t*h,z+dz*w*s*.5+dx*lean*t];
  panel(V,tile,[pt(-1,0),pt(1,0),pt(1,1),pt(-1,1)],tint);
}

function islandTree(P,V,x,y,z,s,pine,seed){
  const r=rng(seed),a=r()*6.28,bark=0x725638;
  if(pine){
    P.cyl(x,y,z,.204*s,6.4*s,bark,7,.045*s,{top:false});
    for(let i=0;i<18;i++){
      const t=i/18,b=a+i*2.4,reach=(1.87-1.43*t)*s;
      gardenSpray(V,1,x,y+(1.52+4.8*t)*s,z,reach*1.62,s*(.76+r()*.72),b,reach,shade(0x779f8d,.64+t*.46));
    }
    return;
  }
  const fork=y+2.31*s,colour=[0xbdda81,0xf5e698,0x9dca8f,0x94cbb2][seed%4];
  P.cyl(x,y,z,.27*s,2.39*s,bark,8,.154*s,{top:false});
  for(let i=0;i<7;i++){
    const b=a+i*2.4,t=i/7,h=(1.9+t*2.25+r()*.58)*s,len=s*(1.52-t*1.09);
    const u=x+len*Math.cos(b),v=z+len*Math.sin(b),Y=fork+h*.56;
    P.tube(x,fork-s*.12,z,u,Y,v,.115*s,.038*s,bark,5,{top:false});
    for(let j=0;j<3;j++)gardenSpray(V,1,u,Y-.32*s,v,s*(2.4+r()),s*(1.84+r()*.9),b+j*2.09,s*(.61+r()*.82),shade(colour,.78+t*.32+r()*.24));
  }
}

function palmCrown(P,V,x,y,z,h,seed){
  const r=rng(seed),yaw=r()*6.28,lean=h*.085;
  const at=t=>[x+lean*t*t*Math.cos(yaw),y+h*t,z+lean*t*t*Math.sin(yaw)];
  for(let i=0;i<10;i++)P.tube(...at(i/10),...at((i+1)/10),.27-i*.012,.25-i*.012,i%2?0x897050:0x726048,7,{top:false});
  const [u,Y,v]=at(1);
  P.blob(u,Y-.35,v,.83,.74,.83,0x695436,{seg:7,rings:4});
  for(let i=0;i<18;i++){
    const b=yaw+i*2.4,c=Math.cos(b),sn=Math.sin(b),t=i/18,len=(3.9-t+r()*.91)*Math.min(h/7,1);
    const pt=(q,side)=>{
      const w=.225*side;
      return [u+len*(q*c-sn*w),Y+len*((t*1.24-.71)*q+1.55*q*(1-q)),v+len*(q*sn+c*w)];
    };
    for(let j=0;j<4;j++){
      const l=j/4,m=(j+1)/4;
      panel(V,2,[pt(l,-1),pt(l,1),pt(m,1),pt(m,-1)],shade(0xbddca2,.68+t*.57+m*.12),l,m);
    }
  }
}

function gardenBed(V,x,y,z,size,seed,bloom){
  const a=seed%710*.01;
  for(let j=0;j<4;j++)gardenSpray(V,bloom&&j%2===0?0:3,x,y,z,1.82*size,size*(bloom&&j%2===0?1.42:.79+j*.07),a+j*1.63,.53*size,shade(0xffefc6,.79+.109*j));
}

function flowerBox(V,x,y,z,len,seed){
  const r=rng(seed),tint=seed%2?0xffcbac:0xffe7f9;
  for(let j=0;j<7;j++){
    const a=(j/6-.5)*len*.98;
    gardenSpray(V,j%3?0:1,x+a,y,z,.73+r()*.54,j%2?.32+r()*.52:-.33-r()*.55,r()*.83-.41,.11+r()*.21,tint);
  }
}

function climbingRose(P,V,B){
  const {w,d,y0}=B,seed=hash2(B.x,B.z),r=rng(seed+47);
  const side=B.door>0?-1:1,base=side*(w/2-.29),z=d/2+.15;
  const tint=seed%2?0xffded3:0xffc889;
  // Root the climber against a closed corner, opposite the doorway.
  let last=[base,y0-.1,z];
  for(let i=0;i<10;i++){
    const end=[base+r()*.21-.1,y0+(i+1)*.32,z+r()*.057];
    P.tube(...last,...end,.069-i*.004,.063-i*.004,0x5e4633,4,{top:false});last=end;
    if(i>1)for(let j=0;j<2;j++)gardenSpray(V,i%3===0?0:1,...end,.59+r()*.52,.74+r()*.51,j*.99-.4,.1+r()*.24,tint);
  }
  const span=Math.min(w-1,2.8+r()*4.8);
  P.tube(...last,base-side*span,y0+3.15,z+.09,.048,.022,0x71512d,5,{top:false});
  for(let j=0;j<span*2.8;j++){
    const x=base-side*j/2.8,t=j/(span*2.8);
    const h=.42+r()*(1.11-.53*t);
    gardenSpray(V,j%4?0:1,x,y0+3.2,z+.18,1.42+r()*.68,j%2?h:-Math.min(.97,h),r()*.78-.39,.12+r()*.29,tint);
  }
}
export {gardenSpray,gardenFinish,gardenMaterial,gardenMesh,islandTree,palmCrown,gardenBed,flowerBox,climbingRose};

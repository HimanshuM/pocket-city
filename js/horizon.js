/* Tiny island tree silhouettes share one sheet. The far terrain already carries
   per-vertex colours, normals and a window seed, so it needs no extra attributes. */
import * as THREE from 'three';
import {lightingArt} from './lighting.js';
import {renderer,skyMat} from './renderer.js';
import {SEA_Y,water,WATER_U} from './coast.js';
import {NEW_WORLD,rng} from './util.js';
import {landscape} from './distance.js';
import {terFarMat} from './terrain.js';
import {NWF_SEA_COLOR,NWF_SEA_U,nwfMat,nwfSeaMat,oceanArt} from './nwfar.js';

let silhouettes;
function skylineTrees(){
  if(silhouettes)return silhouettes;
  const canvas=document.createElement('canvas'),r=rng(629137);
  canvas.width=512;canvas.height=128;
  const g=canvas.getContext('2d');
  function branch(x,y,u,v,w,col){
    g.strokeStyle=col;g.lineWidth=w;
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  }
  function tuft(x,y,w,h,light){
    for(let j=0;j<60;j++){
      const a=r()*6.28,t=Math.sqrt(r()),b=Math.sin(a)*t;
      g.fillStyle='hsl('+(84+r()*32)+',42%,'+(light+9*r()-b*7)+'%)';
      g.beginPath();g.arc(x+w*t*Math.cos(a),y+h*b,1.6+r()*3.7,0,6.29);g.fill();
    }
  }
  for(let i=0;i<4;i++){
    g.save();g.translate(128*i,0);g.beginPath();g.rect(2,2,124,124);g.clip();
    branch(64,126,64,28,6,'#604934');
    if(i===3){
      for(let j=0;j<16;j++){
        const sign=j%2?1:-1,h=49-j*4.6,reach=sign*(38+r()*19)*(1-j/30);
        let x=64,y=34;
        for(let k=1;k<=14;k++){
          const t=k/14,u=64+t*reach,v=34+t*h-65*t*(1-t);
          const col='hsl('+(76+j*2)+',51%,'+(23+j+8*r())+'%)';
          branch(x,y,u,v,3,col);
          branch(x,y,x+sign*4,y+(1-t)*17+4,3,col);
          x=u;y=v;
        }
      }
    }else if(i===2){
      for(let j=0;j<11;j++){
        const w=41-j*3.6;
        for(const side of [-1,1])tuft(64+side*w*.55,94-8*j,w*.57,9,18+j*.82);
      }
    }else{
      for(let j=0;j<9;j++){
        const x=64+(r()-.5)*80,y=40+38*r();
        branch(64,99,x,y,3,'#614a32');
      }
      for(let j=0;j<30;j++){
        const t=j/30;
        tuft(64+(r()-.5)*(80-42*t),78-t*54+r()*9-5,13+r()*9,10+r()*9,17+t*14);
      }
    }
    g.restore();
  }
  silhouettes=new THREE.CanvasTexture(canvas);
  silhouettes.premultiplyAlpha=true;
  return silhouettes;
}

// One local ground-shade sheet. Stamp it only when the cached island tiles
// merge, and sample a second time sunward for the shadow of the canopy.
const size=1024,step=2;
let shade,origin;
function horizonShade(tiles,focus){
  if(!shade)return;
  const pixels=shade.image.data;
  const x0=Math.floor(focus.x/step)-size/2,z0=Math.floor(focus.z/step)-size/2;
  origin.set(x0*step,z0*step);
  pixels.fill(0);
  for(const tile of tiles){
    if(!tile.trees)continue;
    for(let i=0;i<tile.trees.length;i+=3){
      const x=tile.trees[i]/step-x0-.5,z=tile.trees[i+1]/step-z0-.5,r=tile.trees[i+2]/step;
      if(x<4||z<4||x>=size-4||z>=size-4)continue;
      for(let v=Math.ceil(z-r);v<=z+r;v++)for(let u=Math.ceil(x-r);u<=x+r;u++){
        const d=((u-x)**2+(v-z)**2)/(r*r),q=v*size+u;
        if(d<1)pixels[q]=Math.max(pixels[q],(1-d)*255);
      }
    }
  }
  shade.needsUpdate=true;
}

function horizonTree(F,x,y,z,s,pine,seed,palm){
  const k=F.p.length/3,species=palm?3:pine?2:seed%2;
  const w=s*(palm?4.95:pine?2.48:3.11),h=s*(palm?9.15:pine?7.04:7.17);
  (F.trees??=[]).push(x,z,s*(pine?2.55:3.4));
  const tone=.84+((seed>>>5)%30)*.01;
  for(const [side,t] of [[-1,0],[1,0],[1,1],[-1,1]]){
    F.p.push(x,y+t*h,z);
    F.n.push(w*side,t,species);
    F.c.push(tone,1.02,tone*.95);
    F.w.push(-3);
  }
  F.i.push(k,k+1,k+2,k,k+2,k+3);
}

if(landscape||oceanArt){
  // At the outer edge of the water plane, match the far sea's base colour.
  // The near material retains its ripples, reflections and shoreline foam.
  if(NEW_WORLD){
    const m=water.material,prev=m.onBeforeCompile;
    m.onBeforeCompile=(sh,r)=>{
      prev(sh,r);
      sh.uniforms.seaDeep=NWF_SEA_U.deep;sh.uniforms.seaLit=NWF_SEA_U.lit;
      sh.fragmentShader='uniform vec3 seaDeep;uniform float seaLit;\n'+NWF_SEA_COLOR+sh.fragmentShader.replace(
        '#include <envmap_fragment>',`{
          vec3 eye=cameraPosition-vec3(vLandW.x,${SEA_Y.toFixed(2)},vLandW.y);
          float fade=smoothstep(460.,940.,length(eye));
          if(fade>0.)outgoingLight=mix(outgoingLight,seaHorizon(normalize(eye),wHor,wTop,seaDeep,seaLit),fade);
        }
        #include <envmap_fragment>`);
    };
  }
  // The old slope-dependent polygon offset pushed the low coastal strip
  // behind the sea at oblique angles. Keep only a constant depth bias.
  terFarMat.polygonOffsetFactor=0;terFarMat.polygonOffsetUnits=1;
  nwfMat.polygonOffsetFactor=0;
  if(!landscape)terFarMat.fragmentShader=terFarMat.fragmentShader.replace(
    'if(d<cut)discard;',`if(d<cut||vW.y<${SEA_Y.toFixed(2)})discard;`);
}
if(landscape){
  // Install after the other landscapes have copied the base shader. Negative
  // window seeds identify the island ground (-1), tiled roofs (-2) and trees (-3).
  shade=new THREE.DataTexture(new Uint8Array(size*size),size,size,
    renderer.capabilities.isWebGL2?THREE.RedFormat:THREE.LuminanceFormat);
  shade.magFilter=shade.minFilter=THREE.LinearFilter;shade.needsUpdate=true;
  origin=new THREE.Vector2();
  terFarMat.uniforms.canopyMask={value:shade};
  terFarMat.uniforms.shadeOrigin={value:origin};
  terFarMat.uniforms.crowns={value:skylineTrees()};
  terFarMat.vertexShader='varying vec2 crownUv;\n'+terFarMat.vertexShader.replace('vW=w.xyz;',`
    crownUv=vec2(0.);
    if(win< -2.5){
      vec2 eye=normalize(cameraPosition.xz-w.xz+vec2(.00001));
      w.xz+=normal.x*vec2(eye.y,-eye.x);
      crownUv=vec2((normal.z+step(0.,normal.x))*.25,normal.y);
    }
    vW=w.xyz;`);
  terFarMat.fragmentShader='uniform sampler2D crowns,canopyMask;uniform vec2 shadeOrigin;varying vec2 crownUv;\n'+terFarMat.fragmentShader
    .replace('float sh=mix',`vec3 albedo=vC;
    if(vWin< -2.5){
      vec4 tree=texture2D(crowns,crownUv);
      if(tree.a<.285)discard;
      albedo*=tree.rgb/tree.a*vec3(.77,.83,.91);
      n=vec3(0.,1.,0.);
    }else if(vWin< -1.5){
      albedo*=.78+.17*cldN(vW.xz*.68);
    }else if(vWin< -.5){
      if(vW.y<${SEA_Y.toFixed(2)})discard;
      vec2 p=vW.xz;
      vec2 uv=(p-shadeOrigin)/${(step*size).toFixed(1)};
      vec2 offset=sunD.xz/max(.42,sunD.y)*.0025;
      float contact=texture2D(canopyMask,uv).r;
      float shadow=texture2D(canopyMask,uv+offset).r;
      albedo*=1.-(.27*contact+.47*shadow)*smoothstep(0.,.25,sunD.y);
      float mottling=cldN(p*.038)*.34+cldN(p*.157)*.21+cldN(p*.54)*.14;
      float grass=smoothstep(.01,.12,vC.g-vC.r);
      vec3 meadow=mix(vec3(.78,.93,.99),vec3(1.06,.96,.88),cldN(p*.012));
      albedo*=mix(vec3(1.),meadow,grass)*(.704+mottling);
    }else if(vWin>0.&&abs(n.y)<.5){
      // Paint panes at the same scale as the walkable town. Lighted panes
      // are added later by the existing night shader.
      vec2 q=vec2(dot(vW.xz,vec2(-n.z,n.x))/3.2,vW.y/3.5);
      vec2 edge=abs(fract(q)-.5);
      float pane=(1.-smoothstep(.2,.31,edge.x))*(1.-smoothstep(.19,.29,edge.y));
      albedo=mix(albedo*.88,vec3(.18,.235,.26),pane);
    }
    float sh=mix`)
    .replace('id=vC*','id=albedo*').replaceAll('vC*sunC','albedo*sunC');
  // Ease silhouettes into the existing local fog colour across the strait.
  for(const mat of [terFarMat,nwfMat]){
    mat.fragmentShader=mat.fragmentShader.replace('vec3 c=mix(lit,fogCol,hz);',
      'hz=max(hz,.28*smoothstep(200.,1470.,vD)+.33*smoothstep(1400.,8600.,vD));vec3 c=mix(lit,fogCol,hz);');
  }
}
// Draw the same low-sun reflection on both sides of the sea mesh boundary.
// The roughness follows the sea clock. Fade the fine wave crests at distance.
if(lightingArt){
  const sky=skyMat.uniforms;
  const sunUniforms={seaSun:sky.sunDir,seaGlow:sky.glow,seaClock:WATER_U.wT};
  const reflection=`
    uniform vec3 seaSun,seaGlow;
    uniform float seaClock;
    vec3 sunTrail(vec3 p){
      vec3 s=normalize(seaSun),v=normalize(p-cameraPosition);
      float low=smoothstep(-.03,.06,s.y)*(1.-smoothstep(.36,.62,s.y));
      if(low<.001||dot(v.xz,s.xz)<.68)return vec3(0.);
      vec2 axis=normalize(s.xz),across=vec2(axis.y,-axis.x);
      float x=dot(v.xz,across),y=v.y+s.y;
      float core=exp(-x*x*470.-y*y*52.);
      float halo=exp(-x*x*56.-y*y*19.);
      vec2 q=vec2(dot(p.xz,across),dot(p.xz,axis));
      float wave=.5+.25*cos(q.y*.81+.6*seaClock+sin(q.x*.33))+
                       .25*cos(q.y*.39-1.2*seaClock+q.x*.21);
      float glitter=mix(.17+1.42*wave*wave,.62,smoothstep(520.,1750.,distance(p,cameraPosition)));
      return seaGlow*vec3(1.,.91,.76)*low*(halo*.18+core*glitter);
    }
  `;
  const prev=water.material.onBeforeCompile;
  water.material.onBeforeCompile=(sh,r)=>{
    prev(sh,r);
    Object.assign(sh.uniforms,sunUniforms);
    sh.fragmentShader=reflection+sh.fragmentShader.replace('#include <envmap_fragment>',
      `outgoingLight+=sunTrail(vec3(vLandW.x,${SEA_Y.toFixed(2)},vLandW.y))*(1.-rivIn(vLandW));
      #include <envmap_fragment>`);
  };
  Object.assign(nwfSeaMat.uniforms,sunUniforms);
  nwfSeaMat.fragmentShader=reflection+nwfSeaMat.fragmentShader.replace(
    'mix(c,fogCol,hz)','mix(c+sunTrail(vW),fogCol,hz)');
}
export {skylineTrees,horizonTree,horizonShade};

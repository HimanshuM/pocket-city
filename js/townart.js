/* Detail inside the harbour town's existing lot-local coordinate frame. */
import * as THREE from 'three';
import {hash2,clamp,shade} from './util.js';
import {detailed} from './visuals.js';
import {facadeMat,propMat} from './textures.js';
import plaster from '../art/rough_plaster_broken.jpg?inline';
import roof from '../art/roof_tiles_14.jpg?inline';

function stoneFinish(mat,url,code){
  const t=new THREE.TextureLoader().load(url);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;
  const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'-town';
  mat.onBeforeCompile=(s,r)=>{
    prev.call(mat,s,r);
    s.uniforms.townScan={value:t};
    s.fragmentShader='uniform sampler2D townScan;\n'+s.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n'+code);
  };
}

if(detailed('buildings')){
  stoneFinish(facadeMat,plaster,`{
    float style=floor(vUv.x/64.);
    if(style==0.||style==5.){
      float grain=texture2D(townScan,vUv*vec2(7.0,6.)).g;
      diffuseColor.rgb*=clamp(.48+grain, .66,1.32);
    }
  }`);
  stoneFinish(propMat,roof,`if(vSdU>=4096.0){
    float tile=texture2D(townScan,vec2(vSdU-4096.,vSd)/1.5).g;
    diffuseColor.rgb*=clamp(.20+tile*2.68,.33,1.52);
  }`);
}

function tileRoof(P,B){
  // GB.roof emits the two pitches first, then the gables. Unwrap just those two quads.
  const u=P.uv,offset=u.length-32,w=B.w+.5,run=Math.hypot((B.d+.7)/2,Math.min(4,B.d*.32));
  for(let i=0;i<8;i++){
    u[offset+2*i]=4096+([1,2].includes(i%4)?w:0);
    u[offset+2*i+1]=2+(i%4>=2?run:0);
  }
}

function townJoinery(P,B){
  const {w,d,y0,fl,shop}=B,z=d/2,top=y0+fl*3.5,seed=hash2(B.x,B.z);
  const trim=[0xe1d9bb,0xb3b7ab,0xe1dcd0,0xc7baa2][seed%4];
  const metal=[0x4a5553,0x666260,0x525760][seed%3],frame=shade(trim,.78);
  // Follow the FAC_WIN coordinates. A complete bay spans four metres by 3.5 metres.
  const half=shop?1.25:.75,bottom=shop?14/64:20/64,height=(shop?38:28)*3.5/64;
  for(let i=shop?1:0;i<fl;i++)for(let x=2-w/2;x+half+.17<w/2;x+=4){
    const y=y0+3.5*(i+bottom);
    if(!i&&Math.abs(B.door-x)<half+.8)continue;
    P.box(x,y-.11,z+.096,2*half+.35,.11,.235,trim);
    P.box(x,y+height,z+.06,2*half+.26,.115,.16,trim);
    for(const side of [-1,1])P.box(x+side*(half+.047),y,z+.035,.094,height,.095,frame);
  }
  if(!shop){
    const x=clamp(B.door,-w/2+1,w/2-1),wood=shade(B.col,.7);
    for(const side of [-1,1]){
      P.box(x+.6*side,y0,z+.07,.105,2.32,.16,trim);
      for(const y of [.23,1.10])P.box(x+.245*side,y0+y,z+.07,.397,y>1?.94:.68,.05,wood);
    }
    P.box(x,y0+.02,z+.095,1.33,.065,.24,frame);
    P.tube(x+.412,y0+1,z+.09,x+.412,y0+1,z+.152,.046,.03,metal,8);
    P.tube(x+.412,y0+1,z+.15,x+.28,y0+1,z+.15,.022,.019,0xb49a62,6);
  }
  // GB.box omits its underside. Close the exposed ring under each overhang from below.
  const soffit=(y,outerX,outerZ,innerX,innerZ)=>{
    const corners=(a,b)=>[[-a,y,-b],[a,y,-b],[a,y,b],[-a,y,b]];
    const outer=corners(w/2+outerX,z+outerZ),inner=corners(w/2+innerX,z+innerZ);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      P.quad([outer[i],outer[j],inner[j],inner[i]],[0,-1,0],trim);
    }
  };
  if(B.flat)soffit(top,.1,.1,0,0);
  else{
    soffit(top-.05,.15,.15,0,0);
    soffit(top+.15,.25,.35,.15,.15);
    P.tube(-w/2-.29,top+.15+Math.min(4,d*.32),0,w/2+.29,top+.15+Math.min(4,d*.32),0,.123,.123,shade(B.rc,.82),9,{bot:true});
    P.box(0,top-.06,z+.175,w+.42,.218,.25,trim);
    P.tube(-w/2-.22,top+.09,z+.34,w/2+.22,top+.09,z+.34,.093,.093,metal,8,{bot:true});
  }
  const dx=(seed%2?1:-1)*(w/2-.19);
  P.cyl(dx,y0+.12,z+.09,.058,fl*3.5-.46,metal,7);
  P.tube(dx,top-.34,z+.09,dx,top+.09,z+(B.flat?.09:.34),.059,.059,metal,7);
  for(let i=0;i<fl;i++)P.cyl(dx,y0+.63+i*3.5,z+.09,.072,.05,frame,7);
}
export {tileRoof,townJoinery};

// The arm and lens end at the original halo. Keep the same kerb position and collision radius.
function harbourLamp(P,G,x,y,z,nx,nz){
  const iron=0x384449,rim=0x647579;
  const point=(d,h)=>[x-nx*d,y+h,z-nz*d];
  const pole=(h,r,h1,r1,color=iron)=>P.cyl(x,y+h,z,r,h1-h,color,12,r1);
  pole(0,.188,.21,.183);
  pole(.21,.18,.34,.14,rim);
  pole(.34,.138,.91,.119);
  pole(.91,.124,1.04,.086,rim);
  pole(1.04,.087,5.48,.062);
  for(const h of [.37,.87,5.28])pole(h,h<1?.145:.085,h+.036,h<1?.145:.085,rim);
  const arm=[[0,5.4],[.045,5.65],[.19,5.89],[.43,6.02],[.78,6.06],[1.58,6.06]];
  for(let i=1;i<arm.length;i++)P.tube(...point(...arm[i-1]),...point(...arm[i]),.068,.069,iron,9);
  P.tube(...point(0,5.16),...point(.83,6.06),.03,.036,rim,6);
  const [a,,b]=point(1.6,0);
  P.cyl(a,y+5.94,b,.12,.14,iron,10,.07);
  P.cyl(a,y+5.81,b,.355,.155,iron,16,.12);
  P.cyl(a,y+5.78,b,.36,.043,rim,16);
  G.blob(a,y+5.68,b,.54,.195,.54,0xffedd2,{seg:12,rings:5,dark:.83});
}
export {harbourLamp};

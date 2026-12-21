/* Detail inside the harbour town's existing lot-local coordinate frame. */
import * as THREE from 'three';
import {hash2,clamp,shade} from './util.js';
import {detailed} from './visuals.js';
import {facadeMat,propMat} from './textures.js';
import {BUMP_N} from './surface.js';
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
    // Apply the extra slope after surfDetail and the window mask have run.
    if(mat===facadeMat)s.fragmentShader=s.fragmentShader.replace(BUMP_N,
      'sdGrad+=townSlope*(1.-emissiveColor.a);'+BUMP_N);
  };
}

if(detailed('buildings')){
  stoneFinish(facadeMat,plaster,`vec3 townSlope=vec3(0.);{
    float style=floor(vUv.x/64.);
    if((style==0.||style==5.)&&abs(vNlN.y)<.3){
      vec2 wall=vec2((vUv.x-style*64.)*16.,vUv.y*14.);
      vec2 st=wall*vec2(.45,.42);
      float grain=texture2D(townScan,st).g;
      float damp=1.-smoothstep(0.,1.12,wall.y+grain*.36);
      float nearWall=1.-smoothstep(12.,39.,length(vSdV));
      vec2 bay=fract(wall/vec2(4.,3.5))*64.;
      float cx=abs(bay.x-32.);
      // Dirt under projecting sills and a fainter streak below their ends.
      float under=(style==5.?20.:14.)-bay.y;
      float jamb=cx-(style==5.?13.:21.);
      float shadow=step(0.,under)*(1.-smoothstep(1.,6.,under))*(1.-smoothstep(0.,4.,jamb));
      float drip=step(0.,under)*(1.-smoothstep(1.,17.,under))*(1.-smoothstep(0.,2.,abs(jamb)));
      diffuseColor.rgb*=1.-nearWall*(shadow*.22+drip*(.24-.18*grain));
      if(style==5.){
        // A separate grain direction and slight stain variation per weatherboard.
        float plank=floor(wall.y/.21875);
        float stain=fract(sin(plank*8.43)*127.13);
        float wood=texture2D(townScan,wall*vec2(.1,1.9)+stain).r;
        grain=.18*grain+.38*wood+.185+stain*.095;
        // Recessed louvres and rails within the original painted shutters.
        vec2 edge=vec2(3.-abs(cx-18.),14.-abs(bay.y-34.));
        if(min(edge.x,edge.y)>0.){
          float louvre=fract(bay.y*.5);
          float inner=step(.64,edge.x)*step(1.25,edge.y)*step(.62,abs(bay.y-34.));
          vec3 paint=mix(vec3(.22,.32,.33),vec3(.34,.24,.18),step(.5,vColor.g-vColor.b+.42));
          float rib=mix(1.06,.56+.58*louvre,inner);
          diffuseColor.rgb=mix(diffuseColor.rgb,paint*rib,nearWall);
          townSlope.y=inner*(.3-.52*smoothstep(.74,.94,louvre))*nearWall;
        }
      }else if(nearWall>0.){
        // Approximate relief from the same plaster scan, using adjacent texels.
        vec2 slope=vec2(texture2D(townScan,st+vec2(.001953,0.)).g,
                        texture2D(townScan,st+vec2(0.,.001953)).g)-grain;
        townSlope=(slope.x*vec3(vNlN.z,0.,-vNlN.x)+vec3(0.,slope.y,0.))*.94*nearWall;
      }
      diffuseColor.rgb*=clamp(.48+grain,.66,1.32)*mix(vec3(1.),vec3(.69,.71,.65),damp);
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
    if(!shop&&detailed('homes')&&x+1.4>w/2)continue;
    const y=y0+3.5*(i+bottom);
    if(!i&&Math.abs(B.door-x)<half+.8)continue;
    P.box(x,y-.11,z+.096,2*half+.35,.11,.235,trim);
    P.box(x,y+height,z+.06,2*half+.26,.115,.16,trim);
    for(const side of [-1,1])P.box(x+side*(half+.047),y,z+.035,.094,height,.095,frame);
  }
  if(!shop){
    const x=clamp(B.door,-w/2+1,w/2-1),wood=[0x734333,0x26433f,0x344255,0x7e3431][seed%4];
    for(const side of [-1,1])P.box(side*(w/2-.06),y0,z+.032,.117,fl*3.5,.087,trim);
    P.box(x,y0+.07,z+.066,1.068,2.21,.025,shade(wood,.69));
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

// The bracket points back over the pavement. The basket stays above head height.
function hangingBasket(P,x,y,z,nx,nz,seed){
  const iron=0x293638,copper=0x875841;
  const bx=x+nx*.64,bz=z+nz*.64,by=y+2.95;
  P.tube(x,y+3.86,z,bx+nx*.12,y+3.86,bz+nz*.12,.033,.029,iron,7);
  P.tube(x,y+3.49,z,bx-nx*.07,y+3.86,bz-nz*.07,.025,.022,iron,6);
  for(let i=0;i<3;i++){
    const a=i*2.094;
    P.tube(bx,y+3.86,bz,bx+Math.cos(a)*.32,by+.25,bz+Math.sin(a)*.32,.011,.012,iron,4);
  }
  P.cyl(bx,by,bz,.135,.25,copper,12,.33,{bot:true});
  P.cyl(bx,by+.228,bz,.35,.045,iron,12);
  const colors=seed%2?[0xe55274,0xffc7ba,0xb02550]:[0xf3ae35,0xfff3bd,0xe45d29];
  for(let i=0;i<20;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a),r=.13+.21*(i%5)/4,h=.42-.5*r+.055*(i%3);
    const cx=bx+c*r,cz=bz+s*r;
    P.blob(cx,by+h-.057,cz,.21,.154,.23,i%2?0x39582c:0x5b7d36,{seg:5,rings:3,lump:.27});
    P.blob(cx,by+h+.046,cz,.117,.115,.12,colors[i%3],{seg:5,rings:3,lump:.3});
    if(i%3===0)P.leaf([[cx,by+h,cz],[bx+c*.41,by+.24,bz+s*.41],[bx+c*.39,by-.032*(i%5),bz+s*.39]],
      [.038,.14,.018],0x557034);
  }
}

function doorLight(P,G,B){
  const x=clamp(B.door,-B.w/2+1,B.w/2-1),y=B.y0,z=B.d/2;
  const iron=0x303632,brass=0xba9250;
  P.box(x,y+.745,z+.116,.337,.102,.041,brass);
  P.box(x,y+.767,z+.139,.277,.047,.008,iron);
  P.box(x,y+.827,z+.15,.311,.024,.033,brass);
  P.box(x,y+2.55,z+.057,.147,.24,.107,iron);
  P.tube(x,y+2.77,z+.071,x,y+2.83,z+.375,.029,.029,iron,6);
  P.cyl(x,y+2.722,z+.375,.179,.113,iron,8,.045);
  G.cyl(x,y+2.51,z+.375,.08,.214,0xffdb97,8,.135);
  P.cyl(x,y+2.474,z+.375,.063,.046,iron,8,.103,{bot:true});
  for(const dx of [-1,1])P.tube(x+dx*.083,y+2.51,z+.39,x+dx*.132,y+2.721,z+.39,.014,.014,iron,4);
}
export {hangingBasket,doorLight};

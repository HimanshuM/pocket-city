/* Materials and stonework for the castle on Sunset Cay. All coordinates
   are in the castle's frame so the mortar meets at adjoining wall sections. */
import * as THREE from 'three';
import {hash2,rng,shade,smooth} from './util.js';
import {detailed} from './visuals.js';
import {propMat} from './textures.js';
import {SD_U} from './surface.js';
import {groundScans} from './groundcover.js';
import {gardenBed,gardenSpray} from './islandgarden.js';
import {dayLit} from './daynight.js';

const ruinsArt=detailed('ruins');
const ruinTime={value:0},ruinDay={value:1};
function updateRuins(dt){
  ruinTime.value=(ruinTime.value+dt)%(20*Math.PI);
  ruinDay.value=dayLit;
}

// uv.y labels the substrate. Plain fixtures use the builder's default .48.
// The exterior keeps the game's cloud shadows, wet surfaces and night lights.
const MASON=.51,PAVING=.52,CAVE=.53,CUT=.54,FIRE=.55,CRYSTAL=.56,POOL=.57;
const stoneGLSL=`
varying vec3 ruinP,ruinN;
varying float ruinKind,ruinDepth;
uniform sampler2D ruinGrain,ruinNoise;
uniform float ruinClock,ruinDaylight;
float ruinHash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 ruinSurface(vec3 c){
  vec3 n=abs(ruinN);
  bool levelFace=n.y>max(n.x,n.z);
  vec2 p=levelFace?ruinP.xz:vec2(n.x>n.z?ruinP.z:ruinP.x,ruinP.y);
  float kind=ruinKind;
  if(kind<.5||kind>.545)return c;
  vec4 wear=texture2D(ruinNoise,p*.132);
  vec3 grit=texture2D(ruinGrain,p*.41).rgb;
  float patina=texture2D(ruinNoise,p*vec2(.047,.018)).g;
  float stain=smoothstep(.41,.76,patina+.3*(wear.g-.5));
  float grain=.98+.43*(grit.g-.46)+.23*(wear.r-.5)-.27*wear.b;
  if(kind>.525){
    float seams=texture2D(ruinNoise,p*vec2(.081,.24)+wear.g*.036).g;
    return c*grain*(.79+.38*seams)*mix(vec3(.68,.72,.73),vec3(1.08,1.01,.94),stain);
  }
  // Different block widths and offsets per course. Chips interrupt both
  // the joint and its sunlit lip, with wider paving flags on level ground.
  bool paving=kind>.515;
  vec2 q=p+vec2(wear.a-.5,wear.g-.5)*.047+(grit.rg-.5)*.045;
  q.y/=paving?.76:.39;
  float row=floor(q.y);
  q.x=q.x/(.64+.43*ruinHash(vec2(row,1.)))+ruinHash(vec2(row,2.))*6.;
  float face=ruinHash(floor(q));
  vec2 edge=.5-abs(fract(q)-.5);
  float d=min(edge.x*1.9,edge.y)*(paving?1.45:1.);
  float cut=.013+.033*wear.g+.045*wear.b;
  float joint=smoothstep(cut,cut+.043,d);
  float lip=(1.-smoothstep(cut+.04,cut+.12,d))*joint;
  float relief=1.-smoothstep(25.,72.,ruinDepth);
  float tone=mix(.54+.12*face,.83+.3*face,joint)+lip*(fract(q.y)-.46)*.48;
  float damp=1.-smoothstep(.05,1.5,abs(ruinP.y)+wear.g*.32);
  float moss=smoothstep(.6,1.,stain*.69+damp*.4+.3*(wear.g-.5));
  c*=mix(vec3(1.04,1.,.94),vec3(.74,.77,.73),stain);
  c*=mix(vec3(1.),vec3(.58,.72,.47),moss);
  return c*mix(.95,grain*tone,relief)*(1.-.23*damp);
}`;

function ruinsMaterial(baseY,underground){
  const m=underground?new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}):propMat.clone();
  m.customProgramCacheKey=()=>underground?'ruins-inside':'ruins-outside';
  m.onBeforeCompile=(sh,r)=>{
    if(!underground)propMat.onBeforeCompile(sh,r);
    Object.assign(sh.uniforms,{ruinGrain:groundScans().groundStones,ruinNoise:SD_U.sdTex,
      ruinDaylight:ruinDay,ruinClock:ruinTime,ruinBase:{value:baseY}});
    const vary='varying vec3 ruinP,ruinN;varying float ruinKind,ruinDepth;'+(underground?'varying vec3 ruinLight;':'');
    sh.vertexShader=vary+'uniform float ruinBase;'+(underground?'attribute vec3 illumination;':'')+"\n"+sh.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        ruinDepth=length((modelViewMatrix*vec4(position,1.)).xyz);ruinP=position-vec3(0.,ruinBase,0.);ruinN=normal;ruinKind=uv.y;
        ${underground?'ruinLight=illumination;':''}`);
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',
      (underground?'varying vec3 ruinLight;':'')+stoneGLSL+'\nvoid main() {')
      .replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb=ruinSurface(diffuseColor.rgb);
        ${underground?caveLightGLSL:''}`);
  };
  return m;
}

// Light intensities are baked separately, allowing the torchlight to move
// independently of daylight and the crystal glow without dynamic lights.
const caveLightGLSL=`
  float flicker=1.+.064*sin(ruinClock*8.3+ruinP.x*.13)+.038*sin(ruinClock*13.7);
  vec3 fire=vec3(1.14,.61,.28)*ruinLight.x*flicker;
  vec3 daylight=vec3(.74,.86,.95)*ruinLight.y*(.13+.87*ruinDaylight);
  vec3 glow=vec3(.09,.76,1.18)*ruinLight.z;
  float facing=.79+.21*dot(normalize(ruinN),vec3(.49,.76,.35));
  diffuseColor.rgb*=vec3(.2,.22,.25)+facing*(fire+daylight+glow);
  if(ruinKind>.545&&ruinKind<.555)diffuseColor.rgb=vColor.rgb*flicker;
  if(ruinKind>.555&&ruinKind<.565)diffuseColor.rgb+=vColor.rgb*.63;
  if(ruinKind>.565){
    float ripple=texture2D(ruinNoise,ruinP.xz*.44+sin(ruinClock*1.3)*.02).g;
    diffuseColor.rgb+=vec3(.025,.09,.11)*smoothstep(.42,.78,ripple);
  }`;

function bakeRuins(mesh,torches,crystals,mouth){
  const {position}=mesh.geometry.attributes,lights=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    let fire=0,glow=0;
    for(const [u,v,h] of torches){
      const d=(x-u)**2+(z-v)**2;
      if(d<135)fire+=1.41*Math.exp(-d/11-.14*(y-h)**2);
    }
    for(const [u,v] of crystals)glow+=1.42*Math.exp(-((x-u)**2+(z-v)**2)/5);
    const well=Math.exp(-((x+2)**2+(z-11)**2)/5);
    const outside=smooth(-7,3,z-mouth)*smooth(5,1.7,Math.abs(x+185));
    lights.set([fire,.88*well+.91*outside,glow],3*i);
  }
  mesh.geometry.setAttribute('illumination',new THREE.BufferAttribute(lights,3));
}

// Extrude each wedge separately, including its soffit and the two reveals.
function arch(P,x,y,z,r,depth,band,count,tint,rise=1){
  const point=(i,R)=>[x+R*Math.cos(i*Math.PI/count),y+rise*R*Math.sin(i*Math.PI/count)];
  const at=([u,h],s)=>[u,h,z+s*depth*.5];
  for(let i=0;i<count;i++){
    const a=i+.012,b=i+1-.012,keystone=i===(count-1)/2;
    const R=r+band*(keystone?1.3:1);
    const face=[point(a,r),point(a,R),point(b,R),point(b,r)];
    const c=shade(tint,keystone?1.1:.85+hash2(i,count)%17*.01);
    for(const s of [-1,1]){
      const f=face.map(p=>at(p,s));
      P.quad(s<0?f.reverse():f,[0,0,s],c);
    }
    for(let j=0;j<4;j++){
      const p=face[j],q=face[(j+1)%4],dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);
      P.quad([at(p,-1),at(q,-1),at(q,1),at(p,1)],[dy/l,-dx/l,0],shade(c,j===3?.7:.88));
    }
  }
}

function wallDress(P,V,H,u,v,h,along,len){
  const seed=hash2(u*10,v*10),r=rng(seed),side=r()<.5?1:-1;
  const at=(t,d)=>along?[u+t,v+d]:[u+d,v+t];
  P.uvy=CUT;
  for(let i=0;i<3;i++){
    const [x,z]=at(len*(i-1)/3,(r()-.5)*.36);
    const w=len*(.22+r()*.1),d=.61+.55*r();
    P.box(x,H+h-.05,z,along?w:d,.09+r()*.26,along?d:w,shade(0xb9ae93,.78+r()*.31));
  }
  const [x,z]=at(0,side*1.04);
  if(r()<.61&&(Math.abs(x+5.5)>1.4||Math.abs(z+7)>1.6))gardenBed(V,x,H-.18,z,.46+.73*r(),seed,false);
  if(h>2&&r()<.39){
    const drop=h*(.34+.6*r());
    for(let i=0;i<drop*2.2;i++){
      const [a,b]=at(.28*Math.sin(i*.88),side*.91);
      gardenSpray(V,1,a,H+h+.18-.44*i,b,.8+r()*.77,-.65-.75*r(),(along?0:1.57)+r()*.4-.2,.08,shade(0xb7bd74,.68+.34*r()));
    }
  }
  P.uvy=MASON;
}

function gateway(P,V,H){
  P.uvy=CUT;
  arch(P,0,H+2.97,-24,2.56,4.32,.55,17,0xd5c4a2);
  // Close the triangle above the arch on both sides of the lintel.
  P.uvy=MASON;
  for(const s of [-1,1]){
    const z=-24+s*1.79;
    for(let i=0;i<18;i++){
      const pt=t=>[2.65*Math.cos(t),H+2.97+2.65*Math.sin(t),z];
      const a=pt(i*Math.PI/18),b=pt((i+1)*Math.PI/18);
      const f=[a,[a[0],H+5.64,z],[b[0],H+5.64,z],b];
      P.quad(s<0?f.reverse():f,[0,0,s],0x9c907a);
    }
  }
  P.uvy=CUT;
  for(const s of [-1,1]){
    const u=4.2*s;
    for(const [y,w,h] of [[-.21,.43,.62],[2.78,.21,.22],[7.89,.26,.22],[8.68,.42,.31]])
      P.box(u,H+y,-24,3.2+w,h,4+w,0xb0a288);
    for(let j=-1;j<=1;j++)for(const z of [-25.6,-22.4])
      P.box(u+1.21*j,H+8.97,z,.79,.73,.82,0xc2b394);
    for(const z of [-26.035,-21.965]){
      for(const y of [1.05,4.08,6.3]){
        P.box(u,H+y,z,.19,1.07,.09,0x241f1c);
        for(const t of [-1,1]){
          P.box(u+t*.2,H+y,z,.2,1.1,.16,0x908371);
          P.box(u,H+y+(t===1?1.06:-.11),z,.76,.14,.29,0xb3a48b);
        }
      }
    }
    for(let i=0;i<7;i++){
      const y=H+.416*i;
      P.box(2.84*s,y,-24,.58,.398,4.28,shade(0xc6b594,.89+.04*(i%3)));
      P.box(5.56*s,H+1.2*i,-26,.48,.58,.26,0xb5a589);
    }
    for(let i=0;i<9;i++){
      gardenSpray(V,1,s*(5.74+.24*Math.sin(i)),H+9.4-i*.53,-26.24,1.16,-1.31,.14,.08,0xb2bb79);
      gardenBed(V,u+s*(1.4+.48*i),H-.21,-26.6+.46*Math.cos(i),.74+i%3*.26,hash2(i,s),false);
    }
  }
  for(let i=-2;i<=2;i++)P.box(i*1.06,H+7.97,-24,.63,.57,3.61,0xaea186);
  P.box(0,H+7.64,-24,5.28,.24,3.91,0xc7b99f);
  // A short worn approach on the levelled ground, ending inside the gate.
  const r=rng(1224);
  for(let j=0;j<21;j++)for(let i=-2;i<=2;i++){
    if(r()<.13+Math.abs(i)*.1)continue;
    P.box(i*.86+r()*.053,H-.247,-31+j*.71,.74+r()*.1,.09+r()*.054,.56+r()*.13,shade(0xa6987b,.78+r()*.3));
  }
  P.uvy=MASON;
}

function roundTower(P,H,u,v,hh){
  const y=H+hh-.3,r=rng(hash2(u,v));
  P.uvy=CUT;
  P.cyl(u,H-.2,v,3.46,.72,0xa4967e,16,3.26);
  P.cyl(u,y-.62,v,2.98,.32,0xc5b69b,16,3.24);
  P.cyl(u,y-.32,v,3.24,.36,0x988a76,16);
  for(let j=0;j<16;j++){
    const a=j*Math.PI/8,c=Math.cos(a),s=Math.sin(a);
    if(r()<.23)continue;
    P.box(u+2.67*c,y,v+2.67*s,.92,.52+.6*r(),.92,shade(0xbfae94,.77+.3*r()));
  }
  P.uvy=MASON;
}

function courtyard(P,V,H){
  // Close the exposed edges of the raised paving without spanning the stair.
  P.uvy=CUT;
  for(const z of [-12.94,10.94])P.box(0,H-.36,z,30,.38,.12,0x796d5e);
  for(const x of [-14.94,14.94])P.box(x,H-.36,-1,.12,.38,24,0x796d5e);
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7;
    P.box(-2+1.1*Math.sin(a),H+.83,11+1.1*Math.cos(a),.45,.18,.45,0xb1a68f);
  }
  P.cyl(-2,H-.26,11,1.33,.34,0x766852,16);
  P.uvy=.48;
  P.tube(-3.28,H+2.08,11,-.64,H+2.08,11,.09,.09,0x604731,9);
  for(let i=0;i<10;i++)P.tube(-2.26+i*.05,H+2.08,11,-2.22+i*.05,H+2.08,11,.126,.126,0xb89a6e,7);
  P.cyl(-2.1,H+1.4,11.12,.022,.68,0xa88b60,6);
  P.cyl(-2.1,H+1.11,11.12,.15,.29,0x654232,9,.21);
  for(const i of [0,1])P.cyl(-2.1,H+1.14+i*.22,11.12,.171+i*.04,.035,0x383431,9);
  for(const s of [-1,1]){
    P.tube(-2+s*1.06,H+1.81,11,-2+s*.55,H+2.4,11,.065,.065,0x694a30,5);
    for(let j=0;j<5;j++)gardenBed(V,-2+1.44*s,H-.18,11.4+.36*j,.36+.13*j,hash2(s,j),false);
  }
  // The carved fireplace and empty iron grate mark the concealed stairs.
  P.uvy=CUT;
  arch(P,-5.5,H+.79,-6.95,.75,.24,.27,11,0x8b7e69);
  for(const s of [-1,1])P.box(-5.5+.9*s,H,-6.97,.28,.84,.29,0x8c7b65);
  P.uvy=.48;
  for(let i=-3;i<=3;i++)P.box(-5.5+.175*i,H+.08,-6.89,.033,.28,.04,0x342f2a);
  P.box(-5.5,H+.27,-6.88,1.31,.04,.05,0x4b3e30);
  P.uvy=MASON;
}

function caveDress(P,U,vM,y){
  const r=rng(4285);
  // Buttresses and ceiling ribs stop short of both the passage at the
  // back and the four metre opening. Preserve space for the key and bottle.
  P.uvy=U.uvy=CAVE;
  const rock=()=>shade(0x908372,.68+r()*.42);
  for(const side of [-1,1]){
    for(let i=0;i<7;i++){
      const x=-185+side*(2.73+.79*i);
      P.blob(x,y-.44,vM+3.62,1.72+r(),2.61+r()*2.44,1.3+r(),rock(),{seg:8,rings:5,lump:.25,n:3});
      P.blob(x,y-.44,vM+4.47,1.48+r(),.58+r(),1.46+r(),rock(),{seg:7,rings:4,lump:.26});
    }
    for(let i=0;i<12;i++){
      const v=vM+2.65-i*.93,w=i<4?2.19:5.08;
      U.blob(-185+side*w,y-.24,v,.74+r()*.5,4.3,1.37+r()*.77,rock(),{seg:8,rings:6,lump:.34,n:3});
      if(i>=4&&v>vM-5)U.blob(-185+side*4.5,y-.2,v,1.2+r()*.63,.38+r()*.76,1.48,rock(),{seg:7,rings:4,lump:.27});
    }
    for(let i=0;i<4;i++){
      U.blob(-185+side*(1.9+i*.89),y-.19,vM-8.59,1.52,4.24,1.24,rock(),{seg:7,rings:5,lump:.25,n:3});
    }
  }
  for(let i=0;i<36;i++){
    const v=vM+3.1-11.4*r(),x=-185+(r()-.5)*(v>vM?4:9);
    U.blob(x,y+2.75+r()*.39,v,1.9+r(),1.19,1.4+r()*1.6,rock(),{seg:7,rings:4,lump:.22});
    if(i%3===0)U.cyl(x,y+2.46+.39*r(),v,.025,.98,rock(),6,.37);
  }
  for(let i=0;i<66;i++){
    const x=-185+(r()-.5)*8,v=vM-7.8+r()*10.7;
    if(v>vM&&Math.abs(x+185)>2)continue;
    const w=.05+.34*r()**3;
    U.blob(x,y-.02,v,w,.39*w,.84*w,rock(),{seg:5,rings:3,lump:.21});
  }
  // A shallow wedge over the step blends the cave floor into wet shingle.
  U.quad([[-187,y+.012,vM+2],[-187,y-.17,vM+4.3],[-183,y-.17,vM+4.3],[-183,y+.012,vM+2]],[0,1,0],0x85735b);
  P.uvy=U.uvy=.48;
}

function fireBasket(U,x,y,z,dx,dz){
  U.uvy=.48;
  const metal=0x574636;
  if(dx||dz)U.tube(x+dx,y+1.31,z+dz,x,y+1.87,z,.064,.052,metal,7);
  else for(const s of [-1,1]){
    U.tube(x+.14*s,y+1.91,z,x+.21*s,y+2.37,z,.016,.016,metal,5);
    U.tube(x+.21*s,y+2.37,z,x,y+2.64,z,.016,.016,metal,5);
  }
  U.cyl(x,y+1.68,z,.063,.27,0x332a21,7,.146);
  U.cyl(x,y+1.93,z,.16,.04,0x302625,8);
  U.uvy=FIRE;
  for(let j=-1;j<=1;j++){
    U.tube(x+.058*j,y+1.95,z,x+.12*j,y+2.39-.14*Math.abs(j),z+.06,.085,.004,j?0xff791c:0xffdb71,6);
  }
  U.uvy=.48;
}

function vault(U,H,passages){
  const y=H-7;
  U.uvy=CUT;
  // The shaft lines up with the pool beneath the courtyard well.
  U.cyl(-2,y+3.21,11,1.13,.17,0x594f46,16);
  U.cyl(-2,y+3.19,11,.89,.03,0x162026,16);
  for(const x of [-5,1])for(const z of [9,13]){
    for(const [h,w] of [[0,.89],[.27,.75],[2.87,.74],[3.11,.96]])
      U.box(x,y+h,z,w,.28,w,0x948673);
  }
  for(const z of [9,13])arch(U,-2,y+2.1,z,2.68,.51,.29,17,0xbba882,.43);
  // Worn timber top, apron and two iron straps above the damp page's table.
  U.uvy=.48;
  U.box(2.6,y+.66,14.6,1.54,.09,.91,0x735031);
  for(const x of [2.06,3.14])U.box(x,y+.665,14.6,.055,.09,.94,0x332f28);
  U.uvy=CUT;
  // Sloping lintels and stone ribs follow the passage grade.
  for(const p of passages){
    if(p.k!=='seg')continue;
    const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
    for(let d=3;d<len-2;d+=6.6){
      const t=d/len,x=p.a[0]+dx*t,z=p.a[1]+dz*t,h=p.ya+t*(p.yb-p.ya);
      for(const s of [-1,1]){
        const u=x+s*nx*1.12,v=z+s*nz*1.12;
        U.box(u,h-.1,v,.34,2.74,.34,0x8f7f6c);
        U.box(u,h+2.12,v,.54,.24,.54,0xaf9c82);
      }
      U.tube(x-nx*1.27,h+2.5,z-nz*1.27,x+nx*1.27,h+2.5,z+nz*1.27,.19,.19,0x887e6d,8);
    }
  }
  U.uvy=.48;
}

export {ruinsArt,updateRuins,ruinsMaterial,bakeRuins,wallDress,gateway,roundTower,courtyard,caveDress,
  fireBasket,vault,MASON,PAVING,CAVE,CUT,CRYSTAL,POOL};

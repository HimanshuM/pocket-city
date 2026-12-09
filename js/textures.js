/* ---------- textures ---------- */
import * as THREE from 'three';
import {CH,rng} from './util.js';
import {MIR,REFL,REFL_GLSL,REFL_LAYER,renderer,scene,skyMat} from './renderer.js';
import {CAB,CABIN_AMB,CABIN_U,CAB_MAX,CAR_ATLAS,CAR_TINT} from './index.js';  // (files loaded later: index.js runs every module in order)
function canvasTex(c){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;}
/* Facade atlas: one 1024x512 image holding 8 window styles in a 4x2 grid, so every building in a block can
   pick its own style and the block still draws with one material. Each tile is 4 x 4 window bays (64 px each);
   one bay is 4 m wide and one floor (3.5 m) tall. A second image of the same layout holds the lit windows for night,
   and in its alpha which parts are window glass (lit or not: lit() marks every pane), for facadeMat's reflections. */
const FACADES=['classic','glass','brick','ribbon','deco','house','ashlar','stone'];  // (ashlar and stone: castle walls, plain and with arrow slits)
function makeFacade(){
  const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const c=mk(1024,512),e=mk(1024,512),g=c.getContext('2d'),ge=e.getContext('2d'),r=rng(99);
  ge.clearRect(0,0,1024,512);  // (alpha 0: wall)
  const R=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h);};
  const lit=(x,y,w,h,p)=>{ge.fillStyle='#000';ge.fillRect(x,y,w,h);if(r()<p){ge.fillStyle=r()<0.75?'#ffcf73':'#bfe0ff';ge.fillRect(x,y,w,h);}};  // (a pane: glass, alpha 1; lit at night with chance p)
  const paint={  // each paints one bay at (x, y); walls stay light so the building colour tints them
    classic(x,y){R(x,y+57,64,7,'#ddd6cc');R(x+12,y+12,40,38,'#3d4b5c');R(x+12,y+12,40,9,'#62758b');R(x+31,y+12,2,38,'#e9e4dc');lit(x+12,y+12,40,38,0.42);},
    glass(x,y){R(x,y+50,64,14,'#a3afbb');R(x+4,y+2,56,46,'#5b7690');R(x+4,y+2,56,12,'#7f9ab3');R(x+31,y+2,2,46,'#d5dde5');lit(x+4,y+2,56,46,0.35);},
    brick(x,y){for(let b=0;b<64;b+=6){R(x,y+b,64,1,'#d6ccc0');for(let j=((b/6)%2)*7;j<64;j+=14)R(x+j,y+b,1,6,'#d6ccc0');}
      R(x+16,y+10,32,4,'#f4efe6');R(x+18,y+14,28,36,'#38434f');R(x+18,y+14,28,8,'#55667a');R(x+31,y+14,2,36,'#efe9e2');R(x+15,y+50,34,4,'#f6f2ea');lit(x+18,y+14,28,36,0.4);},
    ribbon(x,y){R(x,y+14,64,32,'#9aa4ae');R(x,y+16,64,28,'#34404d');R(x,y+16,64,7,'#506275');for(let m=0;m<64;m+=16)R(x+m,y+16,2,28,'#9aa4ae');lit(x,y+16,32,28,0.45);lit(x+32,y+16,32,28,0.45);},
    deco(x,y){R(x,y,6,64,'#faf5ea');R(x+6,y,1,64,'#d6ccba');R(x+58,y,6,64,'#faf5ea');R(x+14,y+56,36,8,'#cbbfa9');
      for(const wx of [14,36]){R(x+wx,y+6,14,50,'#36414d');R(x+wx,y+6,14,10,'#566a7e');lit(x+wx,y+6,14,50,0.4);}},
    house(x,y){for(let b=3;b<64;b+=5)R(x,y+b,64,1,'#e3ded4');R(x+11,y+16,6,28,'#9aa38c');R(x+47,y+16,6,28,'#9aa38c');
      R(x+17,y+13,30,34,'#ffffff');R(x+20,y+16,24,28,'#3c4a58');R(x+20,y+16,24,8,'#5a6e82');R(x+31,y+16,2,28,'#ffffff');R(x+20,y+29,24,2,'#ffffff');lit(x+20,y+16,24,28,0.5);},
    ashlar(x,y){for(let b=0;b<64;b+=8){R(x,y+b,64,1,'#cfc6b6');for(let j=((b/8)%2)*10;j<64;j+=20)R(x+j,y+b,1,8,'#cfc6b6');}
      for(let n=0;n<6;n++)R(x+(r()*58|0),y+(r()*58|0),6,4,'#e4ddd0');},
    stone(x,y){paint.ashlar(x,y);if(((x>>6)+(y>>6))%2===0){R(x+28,y+14,8,30,'#2e2a24');R(x+26,y+12,12,3,'#bdb3a1');lit(x+28,y+14,8,30,0.3);}},
  };
  FACADES.forEach((name,idx)=>{
    const tx=(idx%4)*256,ty=(1-Math.floor(idx/4))*256;  // the image is flipped when uploaded, so row 0 is the bottom half
    R(tx,ty,256,256,name==='glass'?'#d5dde5':name==='ribbon'?'#e9e6e0':name==='house'?'#f4f1ea':name==='ashlar'||name==='stone'?'#ebe4d8':'#f1ece4');
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)paint[name](tx+i*64,ty+j*64);
  });
  return [canvasTex(c),canvasTex(e)];
}
function makeGround(){
  const S=1024,k=S/CH,c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),r=rng(7);
  g.fillStyle='#3b3e45';g.fillRect(0,0,S,S);
  for(let i=0;i<9000;i++){const v=48+r()*34|0;g.fillStyle=`rgba(${v},${v},${v+6},.4)`;g.fillRect(r()*S,r()*S,2,2);}
  g.fillStyle='#f2c443'; const lw=0.16*k;
  for(let t=10;t<68;t+=6){g.fillRect(0,t*k,lw,3*k);g.fillRect(S-lw,t*k,lw,3*k);g.fillRect(t*k,0,3*k,lw);g.fillRect(t*k,S-lw,3*k,lw);}
  g.fillStyle='rgba(240,240,236,.92)';
  for(const z0 of [6.6,70.4]) for(let x=0.6;x<6;x+=1.1){
    g.fillRect(x*k,z0*k,0.55*k,3*k); g.fillRect((CH-x-0.55)*k,z0*k,0.55*k,3*k);
    g.fillRect(z0*k,x*k,3*k,0.55*k); g.fillRect(z0*k,(CH-x-0.55)*k,3*k,0.55*k);}
  return canvasTex(c);
}
const [facadeTex,facadeEm]=makeFacade();
const facadeMat=new THREE.MeshLambertMaterial({map:facadeTex,emissiveMap:facadeEm,emissive:0xffffff,emissiveIntensity:0,vertexColors:true});
// Wall UVs repeat per 16 m x 14 m and carry the style as u + style*64 (see GB.box). This shader patch turns that
// into a spot inside the style's atlas tile. textureGrad keeps the far-away blur level right across tile repeats.
facadeMat.onBeforeCompile=sh=>{
  const grad=renderer.capabilities.isWebGL2;
  sh.fragmentShader=sh.fragmentShader
    .replace('void main() {',`vec4 facadeTex(sampler2D s){
  vec2 u=vUv;float idx=floor(u.x/64.0);u.x-=idx*64.0;
  vec2 a=(vec2(mod(idx,4.0),floor(idx/4.0))+fract(u))/vec2(4.0,2.0);
  ${grad?'vec2 g=u/vec2(4.0,2.0);return textureGrad(s,a,dFdx(g),dFdy(g));':'return texture2D(s,a);'}
}
void main() {`)
    .replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment.replace('texture2D( map, vUv )','facadeTex( map )'))
    .replace('#include <emissivemap_fragment>',THREE.ShaderChunk.emissivemap_fragment.replace('texture2D( emissiveMap, vUv )','facadeTex( emissiveMap )'))
  /* window glass (the night image's alpha) reflects: the snapshot round you within FACADE_SNAP (REFL in js/renderer.js,
     box projected, so a pane mirrors the facade opposite), the sky's colours beyond it and with Reflections off, more
     at a glancing angle (so a street's far facades turn to sheets of sky), a sun glint; each pane tilted and toned a
     little its own way (a hash of its bay), so the grid doesn't look stamped; lit windows at night stay lit.
     vNlW/vNlN come from the night-lights patch. */
    .replace('#include <envmap_fragment>',`{float gm=emissiveColor.a;vec3 n=normalize(vNlN);
  vec2 fu=vUv;float fi=floor(fu.x/64.0);fu.x-=fi*64.0;vec2 cell=floor(fu*4.0)+vec2(fi*17.0,0.0);
  float h1=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453),h2=fract(sin(dot(cell,vec2(39.35,11.13)))*24634.63);
  vec3 tg=normalize(cross(vec3(0.0,1.0,0.0),n)+vec3(1e-4,0.0,0.0));n=normalize(n+tg*(h1-0.5)*0.06+vec3(0.0,(h2-0.5)*0.05,0.0));
  vec3 cv=normalize(cameraPosition-vNlW),rf=reflect(-cv,n);float fr=pow(1.0-max(dot(n,cv),0.0),4.0);
  vec3 sky=mix(fHor*0.4,mix(fHor,fTop,smoothstep(0.0,0.6,rf.y)),smoothstep(-0.12,0.04,rf.y));
  float rw=reflAmt*(1.0-smoothstep(${(FACADE_SNAP*0.5).toFixed(1)},${FACADE_SNAP.toFixed(1)},distance(vNlW,reflPos)));
  vec3 env=mix(sky,reflAt(vNlW,rf,0.6),rw*0.75)*(0.9+0.2*h2);  // (a little sky sheen stays: shaded streets reflect very dark)
  float lit=clamp(dot(totalEmissiveRadiance,vec3(1.5)),0.0,1.0);
  float k=(0.16+0.6*fr)*gm*(1.0-0.9*lit);
  outgoingLight=mix(outgoingLight,env,k)+fGlow*pow(max(dot(rf,normalize(fSunDir)),0.0),300.0)*1.6*gm*(1.0-lit);
  // (you, mirrored in glass on the wall you're next to: MIR in js/renderer.js)
  float mo=mirOn*gm*(1.0-lit)*(1.0-step(0.4,abs(dot(mirN.xy,vNlW.xz)-mirN.z)))*step(0.7,dot(normalize(vNlN).xz,mirN.xy))*(1.0-step(8.0,distance(vNlW.xz,mirC.xz)));
  vec4 mr=texture2D(mirTex,gl_FragCoord.xy/mirRes);outgoingLight=mix(outgoingLight,mr.rgb,mr.a*mo*(0.5+0.4*fr));}
#include <envmap_fragment>`);
  const u=skyMat.uniforms;Object.assign(sh.uniforms,{fTop:u.top,fHor:u.hor,fSunDir:u.sunDir,fGlow:u.glow},REFL.u,MIR.u);
  sh.fragmentShader='uniform vec3 fTop,fHor,fSunDir,fGlow,mirN,mirC;uniform sampler2D mirTex;uniform float mirOn;uniform vec2 mirRes;\n'+REFL_GLSL+sh.fragmentShader;
};
const FACADE_SNAP=140;  // (m from where the snapshot was taken: windows nearer reflect it, fading out from half this)
const propMat=new THREE.MeshLambertMaterial({vertexColors:true});
/* car bodies: like propMat, plus a reflection of the sky (strongest at a glancing angle, the ground's darkness below
   the horizon) and a soft highlight from the sun. How shiny each part is travels in its uv.x (GB.glossOf, set by
   carGeo in js/cars.js: glass, chrome, paint, dark plastic). The sky's own uniforms are shared, so it follows the
   time of day and the rain by itself; vNlW/vNlN come from the night-lights patch, which this material gets too. */
// (a soft sheen of the sky, not a mirror: the windows stay dark tinted glass with a sky-coloured sheen that grows at
// glancing angles. Paint (gloss ~0.1, pt) has a clearcoat: the sky reflected more and more toward the edges, a sharp sun
// highlight. Chrome (~0.6, cr) is a mirror of a sort: bright sky above a crisp horizon, dark ground below, a pin-point
// sun. On top, with the Reflections setting, the snapshot of the world round you (REFL in js/renderer.js) replaces the
// sky's colours on cars within 35-70 m of where it was taken: sharp in chrome and glass, nearly as sharp in paint
// (a clearcoat is a faint but crisp mirror), blurred in dark plastic (its smaller, blurrier copies: textureCube's third argument). See-through glass (carGlassMat) is clearer looking
// straight in and more of a mirror at a glancing angle, like real glass.)
const carMat=new THREE.MeshLambertMaterial({vertexColors:true});
// (a face with uv.x >= 2 takes its colour from the car atlas, CAR_ATLAS in js/carparts.js: number plates, grilles)
carMat.onBeforeCompile=sh=>{const u=skyMat.uniforms;Object.assign(sh.uniforms,{carTop:u.top,carHor:u.hor,carSunDir:u.sunDir,carGlow:u.glow,carAtlas:{value:CAR_ATLAS}},REFL.u,CAB.u,MIR.cu);
  sh.vertexShader='varying float vGloss;varying vec2 vCarUv;uniform vec3 carSunDir;uniform vec4 cabA['+CAB_MAX+'],cabB['+CAB_MAX+'],cabC['+CAB_MAX+'];varying vec3 vCabP,vCabS;varying vec4 vCA,vCB,vCC;\n'+sh.vertexShader
  .replace('#include <begin_vertex>',`#include <begin_vertex>
vGloss=uv.x>1.5?0.14:uv.x;vCarUv=uv;vCA=vec4(0.0,-9.0,0.0,0.0);vCB=vec4(0.0);vCC=vec4(0.0);vCabP=transformed;vec3 cabW=normalize(carSunDir);
vCabS=normalize(vec3(dot(cabW,modelMatrix[0].xyz),dot(cabW,modelMatrix[1].xyz),dot(cabW,modelMatrix[2].xyz)));
float cabT=0.0;if(abs(uv.x-${CABIN_U.toFixed(3)})<0.004){int ci=int(uv.y+0.5);vCA=cabA[ci];vCB=cabB[ci];vCC=cabC[ci];
  cabT=vCabS.y>0.02?clamp((vCB.z-transformed.y)/vCabS.y,0.0,4.0)+0.15:0.0;}`)
  .replace('#include <shadowmap_vertex>','#ifdef USE_SHADOWMAP\nworldPosition.xyz+=cabW*cabT;  // (the cabin: read the shadow where the sun gets in)\n#endif\n#include <shadowmap_vertex>');
  sh.fragmentShader='varying float vGloss;varying vec2 vCarUv;uniform sampler2D carAtlas;uniform vec3 carTop;uniform vec3 carHor;uniform vec3 carSunDir;uniform vec3 carGlow;varying vec3 vCabP,vCabS;varying vec4 vCA,vCB,vCC;uniform sampler2D mcTex;uniform float mcOn;uniform vec3 mcN;uniform vec4 mcA;uniform vec2 mcB,mcRes;\n'+REFL_GLSL+
  // how much sun reaches cabin point P (car type's glasshouse A, B, C: see CAB in js/carparts.js), s = toward the sun
  'float cabSun(vec3 P,vec3 s,vec4 A,vec4 B,vec4 C){if(s.y<0.02)return 0.0;float m=1.0,e=0.03;'+
  'if(P.y<A.x){vec3 Q=P+s*((A.x-P.y)/s.y);m*=(1.0-smoothstep(A.y-e,A.y+e,abs(Q.x)))*smoothstep(A.z-e,A.z+e,Q.z)*(1.0-smoothstep(A.w-e,A.w+e,Q.z));}'+
  'vec3 R=P+s*((B.z-P.y)/s.y);m*=1.0-(1.0-smoothstep(B.w-e,B.w+e,abs(R.x)))*smoothstep(B.x-e,B.x+e,R.z)*(1.0-smoothstep(B.y-e,B.y+e,R.z));'+
  'if(abs(s.x)>0.001){float t=(sign(s.x)*0.5*(A.y+B.w)-P.x)/s.x;vec3 E=P+s*t;float f=clamp((E.y-A.x)/(B.z-A.x),0.0,1.0),z0=mix(A.z,B.x,f),z1=mix(A.w,B.y,f);'+
  'if(t>0.0&&E.y>A.x&&E.y<B.z&&E.z>z0-0.1&&E.z<z1+0.1){float p=max(1.0-smoothstep(0.04,0.1,E.z-z0),1.0-smoothstep(0.04,0.1,z1-E.z));'+
  'p=max(p,max(1.0-smoothstep(0.05,0.08,abs(E.z-C.x)),1.0-smoothstep(0.05,0.08,abs(E.z-C.y))));m*=1.0-p;}}return m;}\n'+sh.fragmentShader
  .replace('#include <color_fragment>','#include <color_fragment>\nif(vCarUv.x>1.5)diffuseColor.rgb*=texture2D(carAtlas,vec2(vCarUv.x-2.0,vCarUv.y)).rgb;').replace('#include <envmap_fragment>',`{vec3 cn=normalize(vNlN),cv=normalize(cameraPosition-vNlW),rf=reflect(-cv,cn);
  float fr=pow(1.0-max(dot(cn,cv),0.0),4.0),gl=smoothstep(0.7,0.84,vGloss),cr=smoothstep(0.4,0.6,vGloss)*(1.0-gl),pt=smoothstep(0.07,0.095,vGloss)*(1.0-smoothstep(0.12,0.2,vGloss));
  vec3 sky=mix(carHor,carTop,smoothstep(0.0,0.6,rf.y));
  vec3 env=mix(carHor*0.5,mix(carHor,carTop,0.55),smoothstep(-0.35,0.55,rf.y));
  env=mix(env,mix(carHor*0.35,sky*0.85,smoothstep(-0.15,0.2,rf.y)),pt);
  env=mix(env,mix(carHor*0.25,sky*1.1,smoothstep(-0.03,0.03,rf.y)),cr);
  float rw=reflAmt*(1.0-smoothstep(35.0,70.0,distance(vNlW,reflPos)));
  float rb=mix(mix(mix(3.5,1.2,pt),0.0,cr),0.3,gl);  // (box projected, blending from the snapshot before to the newest)
  vec3 rc=reflAt(vNlW,rf,rb);
  env=mix(env,rc*mix(mix(1.0,0.9,pt),1.15,cr),rw);
  float cab=1.0-step(0.004,abs(vGloss-${CABIN_U.toFixed(3)}));  // (the cabin, CABIN_U in js/carparts.js: in the roof's shade, no shine)
  float k=mix(vGloss*(0.25+0.6*fr),0.13+0.45*fr,gl);k=mix(k,0.025+0.32*fr,pt);k=mix(k,0.72,cr);
  k=mix(k,mix(mix(k,0.06+0.5*fr,pt),0.24+0.6*fr,gl),rw);  // (the real street is darker than the sky: a stronger mirror in paint and glass to show it)
  k*=1.0-cab;float sp=max(dot(rf,normalize(carSunDir)),0.0)*(1.0-cab);
  // (you, mirrored in the car beside you: MIR in js/renderer.js; a blurred picture, more on paint, a little on glass)
  {float on=mcOn*(1.0-cab)*(1.0-step(0.45,abs(dot(mcN.xy,vNlW.xz)-mcN.z)))*(1.0-step(mcB.x+0.25,abs(dot(mcA.zw,vNlW.xz-mcA.xy))))*step(0.35,dot(cn.xz,mcN.xy))*(1.0-step(mcB.y,vNlW.y));
   float rad=mix(mix(mix(9.0,7.0,pt),0.5,cr),2.0,gl);vec2 uv0=gl_FragCoord.xy/mcRes,px=rad/mcRes;vec4 acc=texture2D(mcTex,uv0)*2.0;
   for(int i=0;i<8;i++){float a=float(i)*0.7854+0.4;acc+=texture2D(mcTex,uv0+vec2(cos(a),sin(a))*px);}acc/=10.0;
   float ma=acc.a*on;env=mix(env,acc.rgb/max(acc.a,0.001),ma);k=mix(k,max(k,mix(mix(mix(0.12,0.3+0.3*fr,pt),0.75,cr),0.42+0.3*fr,gl)),ma);}
  vec3 spc=carGlow*(pow(sp,mix(60.0,22.0,gl))*vGloss*mix(1.2,0.3,gl)*(1.0-pt-cr)+pow(sp,140.0)*0.9*pt+pow(sp,260.0)*2.2*cr);
#ifdef CAR_SEE
  // see-through glass (carGlassMat): it hides CAR_TINT of what's behind looking straight in, nearly all of it at a
  // glancing angle, and its reflection is added on top (divided by how much it hides, since the blend multiplies by it)
  float ga=clamp(${CAR_TINT.toFixed(3)}+0.6*fr,0.0,1.0);diffuseColor.a=ga;outgoingLight+=(env*k+spc)/ga;
#else
  outgoingLight=mix(outgoingLight,env,k)+spc;
#endif
  // (the cabin: CABIN_AMB of the sky's light, the sun only where it gets in: CAB in js/carparts.js)
  if(cab>0.5)outgoingLight-=reflectedLight.indirectDiffuse*(1.0-${CABIN_AMB.toFixed(3)})+reflectedLight.directDiffuse*(1.0-cabSun(vCabP,vCabS,vCA,vCB,vCC));
  }
#include <envmap_fragment>`);};
const glowMat=new THREE.MeshBasicMaterial({color:0x8a8270,vertexColors:true});  // k.G boxes: white = normal lamp glow, other colours tint it
const carLightMat=new THREE.MeshBasicMaterial({vertexColors:true});
const groundTex=makeGround(); groundTex.repeat.set(20,20);
const groundMat=new THREE.MeshPhongMaterial({map:groundTex,specular:0x111111,shininess:8,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2});  // always behind what's built on it, even far away
const ground=new THREE.Mesh(new THREE.PlaneGeometry(CH*20,CH*20),groundMat);
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; ground.layers.enable(REFL_LAYER); scene.add(ground);
export {canvasTex,FACADES,makeFacade,makeGround,facadeTex,facadeEm,facadeMat,FACADE_SNAP,propMat,carMat,glowMat,
  carLightMat,groundTex,groundMat,ground};

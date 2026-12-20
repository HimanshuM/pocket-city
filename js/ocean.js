/* The Sunset Islands' sea. Both water meshes sample the same fields in
   world metres. Neither field changes terrain, swimming or boat motion. */
import * as THREE from 'three';
import {CH,rng} from './util.js';
import {V2_CLUSTER,V2_ISLES} from './v2.js';
import {renderer,skyMat} from './renderer.js';
import {SEA_Y,water,WATER_U} from './coast.js';
import {terMat} from './terrain.js';
import {SH_U} from './shore.js';
import {SD_U} from './surface.js';
import {nwfSeaMat,oceanArt} from './nwfar.js';

// Rasterise the distance to the actual smoothed outlines once. Each piece
// is about 12 m long, so only a small box of texels can be within reach.
function shelfMap(){
  const step=8,reach=160,[x,z,X,Z]=V2_CLUSTER;
  const ox=x*CH-reach,oz=z*CH-reach;
  const w=((X-x+1)*CH+2*reach)/step,h=((Z-z+1)*CH+2*reach)/step;
  const pixels=new Uint8Array(w*h).fill(255);
  for(const {seg} of V2_ISLES)for(let k=0;k<seg.length;k++){
    const [a,b]=seg[k],[c,d]=seg[(k+1)%seg.length];
    const dx=c-a,dz=d-b,inv=1/(dx*dx+dz*dz);
    const x0=Math.floor((Math.min(a,c)-ox-reach)/step),x1=Math.ceil((Math.max(a,c)-ox+reach)/step);
    const z0=Math.floor((Math.min(b,d)-oz-reach)/step),z1=Math.ceil((Math.max(b,d)-oz+reach)/step);
    for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
      const u=ox+(i+.5)*step-a,v=oz+(j+.5)*step-b;
      const t=Math.max(0,Math.min(1,(u*dx+v*dz)*inv)),q=j*w+i;
      const r=(u-t*dx)**2+(v-t*dz)**2;
      if(r<reach*reach)pixels[q]=Math.min(pixels[q],Math.round(Math.sqrt(r)*255/reach));
    }
  }
  const map=new THREE.DataTexture(pixels,w,h,renderer.capabilities.isWebGL2?THREE.RedFormat:THREE.LuminanceFormat);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return {shelfTex:{value:map},shelfRect:{value:new THREE.Vector4(ox,oz,1/(w*step),1/(h*step))}};
}

// Periodic directional waves. Sum their slopes and heights in a small
// mipmapped tile so crests narrower than a screen pixel average out.
function swellMap(){
  const N=256,seed=rng(7243),sums=new Float32Array(N*N*4),sine=new Float32Array(N);
  for(let i=0;i<N;i++)sine[i]=Math.sin(i*2*Math.PI/N);
  for(let k=0;k<48;k++){
    const angle=1.15+(seed()-.5)*(k<28?1.2:3.1),freq=3+seed()**2*42;
    const u=Math.round(Math.cos(angle)*freq),v=Math.round(Math.sin(angle)*freq),phase=Math.floor(seed()*N);
    const weight=.058/(1+freq*.026),a=weight*u/freq,b=weight*v/freq;
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const t=(phase+i*u+j*v)&255,q=(j*N+i)*4;
      sums[q]+=a*sine[t];sums[q+1]+=b*sine[t];
      sums[q+2]+=weight*sine[(t+64)&255];
      if(freq<9)sums[q+3]+=.077*sine[t];
    }
  }
  const data=new Uint8Array(sums.length);
  for(let i=0;i<data.length;i++)data[i]=Math.max(0,Math.min(255,128+sums[i]*255));
  const map=new THREE.DataTexture(data,N,N,THREE.RGBAFormat);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  return map;
}

const oceanGLSL=`
uniform sampler2D shelfTex,swellTex;
uniform vec4 shelfRect;
uniform float swellTime,waveDetail;
uniform vec3 oceanSun,oceanGlow,oceanSky;
struct Waves {vec2 slope;float height;float wind;float shore;};
Waves wavesAt(vec2 p){
  // Each layer completes a whole number of periods per water clock wrap.
  float t=swellTime/62.83185307;
  vec2 uv=(p-shelfRect.xy)*shelfRect.zw;
  float shore=texture2D(shelfTex,uv).r;
  vec4 a=texture2D(swellTex,p*vec2(.0011,.0017)-vec2(0.,t),-.55)-.5;
  vec4 b=texture2D(swellTex,vec2(.83*p.x-.55*p.y,.55*p.x+.83*p.y)*.0062-vec2(t,2.*t),-.85)-.5;
  vec2 slope=a.xy*.34+vec2(.83*b.x+.55*b.y,.83*b.y-.55*b.x);
  float h=.36*a.z+.92*b.z;
  if(waveDetail>.5){
    vec4 c=texture2D(swellTex,p*.033-vec2(t,3.*t),-.65)-.5;
    vec4 d=texture2D(swellTex,p.yx*vec2(.16,-.13)-vec2(5.*t,-2.*t))-.5;
    slope+=c.xy*1.23+vec2(-d.y,d.x);
    h+=c.z*.6+d.z*.38;
  }
  return Waves(slope,h,a.w+.54*b.w,shore);
}
vec3 oceanColour(vec3 base,vec3 p,Waves w){
  vec3 ray=cameraPosition-p;
  float dist=length(ray);
  vec3 eye=ray/max(.001,dist);
  float elevated=smoothstep(.012,.21,eye.y);
  float fade=1.-smoothstep(2200.,11400.,dist);
  vec3 sun=normalize(oceanSun);
  float day=smoothstep(-.095,.34,sun.y);
  float lit=clamp(dot(oceanSky,vec3(.45,.825,.225)),.04,1.)*(.29+.71*day);
  float facing=dot(w.slope,sun.xz);
  float shoal=1.-smoothstep(.015,.8,w.shore+.32*w.wind);
  float sea=fade*(.26+.74*elevated);
  // Deeper blue offshore, with uneven turquoise banks along the shelf.
  vec3 blue=base*vec3(.47,.76,.88);
  vec3 aqua=vec3(.105,.61,.59)*lit;
  vec3 coast=mix(blue,aqua,shoal*.77);
  coast+=vec3(.23,.14,.08)*lit*(1.-smoothstep(.02,.32,w.shore));
  float local=1.-smoothstep(20.,190.,dist);
  vec3 c=mix(base,coast,sea*(.74+.14*shoal)*(1.-.54*local));
  c*=1.+sea*(w.wind*.13+w.height*.11-facing*.21);
  float tilt=dot(w.slope,eye.xz);
  c+=vec3(.56,.72,.79)*lit*fade*(.1+.08*local)*tilt;
  float light=smoothstep(.38,.71,tilt+.24*w.height);
  c+=vec3(.78,.86,.94)*lit*fade*light*(.11+.064*local);
  // Foam gathers in broken crests just offshore. The local shader adds
  // finer swash based on actual bed depth where the beach is loaded.
  float beach=(1.-smoothstep(.02,.13,w.shore))*(1.-local);
  float breaker=smoothstep(.24,.66,w.height+.16*w.wind)*beach;
  float white=smoothstep(.38,.72,w.height+w.wind*.34);
  c+=vec3(.76,.91,.93)*lit*fade*(.42*breaker+.17*white);
  vec3 halfWay=normalize(eye+sun+vec3(0.,.0001,0.));
  vec2 glint=halfWay.xz-w.slope*.16;
  float shine=exp(-235.*dot(glint,glint));
  return c+oceanGlow*shine*day*.74*fade;
}`;

if(oceanArt){
  const sky=skyMat.uniforms;
  const uniforms={...shelfMap(),swellTex:{value:swellMap()},swellTime:WATER_U.wT,
    waveDetail:SD_U.sdOn,oceanSun:sky.sunDir,oceanGlow:sky.glow,oceanSky:sky.hor};
  // Continue the swash over the sloped sand above the plane. Its highest
  // reach is about two metres inland on the islands' shallow beaches.
  const ground=terMat.onBeforeCompile;
  terMat.onBeforeCompile=(sh,r)=>{
    ground(sh,r);
    Object.assign(sh.uniforms,{washTime:WATER_U.wT,washNoise:SH_U.shT,washSky:sky.hor});
    sh.fragmentShader='uniform float washTime,washNoise;uniform vec3 washSky;\n'+sh.fragmentShader.replace(
      '#include <envmap_fragment>',`
      float beachY=vNlW.y - ${SEA_Y.toFixed(2)};
      if(sdOn>.5&&beachY>-.16&&beachY<.25&&vNlN.y>.94&&vColor.r>vColor.g&&vColor.r>.64){
        float n1=texture2D(sdTex,vNlW.xz*.09+vec2(.010986,-.00708)*washNoise).g;
        float n2=texture2D(sdTex,vNlW.xz*.43-vec2(.02002,.012939)*washNoise).r;
        float run=.045+.075*(.5+.5*sin(washTime*.9+n1*9.))+.038*(n2-.5);
        float edge=1.-smoothstep(run-.018,run+.005,beachY);
        float lace=smoothstep(.31,.6,n2+.22*n1);
        float froth=edge*(.2+.64*lace);
        froth=mix(froth,.39+.45*lace,1.-smoothstep(-.01,.03,beachY));
        froth*=smoothstep(-.15,-.045,beachY);
        vec3 suds=vec3(.68,.89,.94)*min(1.,dot(washSky,vec3(.42)))*(.78+.39*n2);
        outgoingLight=mix(outgoingLight,suds,froth);
      }
      #include <envmap_fragment>`);
  };
  const prev=water.material.onBeforeCompile;
  water.material.onBeforeCompile=(sh,r)=>{
    prev(sh,r);
    Object.assign(sh.uniforms,uniforms);
    sh.fragmentShader=oceanGLSL+sh.fragmentShader
      .replace('#include <map_fragment>',`
        float river=rivIn(vLandW);
        Waves swell=wavesAt(vLandW);
        if(river>.5){
          #include <map_fragment>
        }`)
      .replace('#include <envmap_fragment>',`
        if(river<.5)outgoingLight=oceanColour(outgoingLight,vec3(vLandW.x,${SEA_Y.toFixed(2)},vLandW.y),swell);
        #include <envmap_fragment>`);
  };
  water.material.defines={...water.material.defines,OCEAN_SURFACE:1};
  Object.assign(nwfSeaMat.uniforms,uniforms);
  nwfSeaMat.fragmentShader=oceanGLSL+nwfSeaMat.fragmentShader
    .replace('mix(c+sunTrail(vW),fogCol,hz)','mix(oceanColour(c+sunTrail(vW),vW,wavesAt(vW.xz)),fogCol,hz)')
    .replace('mix(c,fogCol,hz)','mix(oceanColour(c,vW,wavesAt(vW.xz)),fogCol,hz)');
}

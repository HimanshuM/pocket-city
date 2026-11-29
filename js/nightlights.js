/* ---------- night lights: light pools from street lamps and headlights, and glowing halos ---------- */
// Real three.js lights are expensive, and adding or removing them makes the game stutter. Instead, the city's
// materials get a small shader addition that adds light from a fixed list of "fake lights" (NL slots). Each frame
// the slots are filled with the street lamps and traffic headlights nearest to where you're looking. Lamps shine
// down in a wide cone; headlights are narrower beams pointing ahead. Lights at the edge of the list fade out with
// distance, so nothing pops on or off. In daytime the list is empty and the extra shader work stops.
const NL=32,NL_CARS=10;
const nlU={nlP:{value:[]},nlD:{value:[]},nlC:{value:[]},nlN:{value:0}};
for(let i=0;i<NL;i++){nlU.nlP.value.push(new THREE.Vector4());nlU.nlD.value.push(new THREE.Vector4());nlU.nlC.value.push(new THREE.Vector3());}
function addNightLights(mat){
  const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,r)=>{
    if(prev)prev(sh,r);Object.assign(sh.uniforms,nlU);
    // the vertex shader passes on the world position and world normal (instanced meshes included)
    sh.vertexShader='varying vec3 vNlW;\nvarying vec3 vNlN;\n'+sh.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
  vec4 nlw=vec4(transformed,1.0);vec3 nln=objectNormal;
  #ifdef USE_INSTANCING
  nlw=instanceMatrix*nlw;nln=mat3(instanceMatrix)*nln;
  #endif
  vNlW=(modelMatrix*nlw).xyz;vNlN=normalize(mat3(modelMatrix)*nln);`);
    // nlP: position + range; nlD: direction + cone edge (cosine); nlC: colour x brightness
    sh.fragmentShader=`varying vec3 vNlW;varying vec3 vNlN;
uniform vec4 nlP[${NL}];uniform vec4 nlD[${NL}];uniform vec3 nlC[${NL}];uniform int nlN;
vec3 nightLights(){
  vec3 s=vec3(0.0),n=normalize(vNlN);
  for(int i=0;i<${NL};i++){if(i>=nlN)break;
    vec3 L=nlP[i].xyz-vNlW;float d=length(L);if(d>nlP[i].w)continue;L/=d;
    float att=1.0-d/nlP[i].w;att*=att;
    float cone=smoothstep(nlD[i].w,nlD[i].w+0.15,dot(-L,nlD[i].xyz));
    s+=nlC[i]*att*cone*(0.45+0.55*max(dot(n,L),0.0));}  // softened so the road catches low headlight beams
  return s;}
`+sh.fragmentShader.replace('#include <envmap_fragment>','outgoingLight+=diffuseColor.rgb*nightLights();\n#include <envmap_fragment>');
  };
  mat.customProgramCacheKey=()=>'nightlights'+(prev?'+'+prev.toString():'');
  mat.needsUpdate=true;
}
[facadeMat,propMat,crowdMat,groundMat].forEach(addNightLights);

/* halos: a soft glow around every lit lamp, headlight, tail light and traffic signal. They're all points in one
   buffer, drawn in one go with additive blending (light adds up), and sized in metres so they shrink with distance. */
const HMAX=2600,hPos=new Float32Array(HMAX*3),hCol=new Float32Array(HMAX*3),hSize=new Float32Array(HMAX);
const haloGeo=new THREE.BufferGeometry();
haloGeo.setAttribute('position',new THREE.BufferAttribute(hPos,3).setUsage(THREE.DynamicDrawUsage));
haloGeo.setAttribute('hcol',new THREE.BufferAttribute(hCol,3).setUsage(THREE.DynamicDrawUsage));
haloGeo.setAttribute('hsize',new THREE.BufferAttribute(hSize,1).setUsage(THREE.DynamicDrawUsage));
const haloMat=new THREE.ShaderMaterial({uniforms:{scale:{value:500},fogNear:{value:70},fogFar:{value:220}},
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  // each halo is pulled 0.7 m toward the camera so the lamp's own box doesn't cut it in half; fog fades far ones
  vertexShader:`attribute vec3 hcol;attribute float hsize;uniform float scale,fogNear,fogFar;varying vec3 vC;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);float d=length(mv.xyz);mv.xyz-=mv.xyz/d*min(0.7,d*0.5);
  gl_Position=projectionMatrix*mv;gl_PointSize=min(hsize*scale/max(-mv.z,0.1),512.0);
  vC=hcol*(1.0-smoothstep(fogNear,fogFar,d));}`,
  fragmentShader:`varying vec3 vC;void main(){vec2 p=gl_PointCoord*2.0-1.0;float r=length(p);if(r>1.0)discard;
  float a=pow(1.0-r,2.2)*0.75+pow(1.0-r,10.0)*0.6;gl_FragColor=vec4(vC*a,1.0);}`});
const halos=new THREE.Points(haloGeo,haloMat);halos.frustumCulled=false;halos.renderOrder=2;scene.add(halos);

const LAMP_COL=new THREE.Vector3(1,0.8,0.52),HEAD_COL=new THREE.Vector3(1,0.95,0.82);
const _cand=[],_nf=new THREE.Vector3();
function updateNightLights(){
  const on=clamp(night*1.6-0.1,0,1),U=nlU,cp=camera.position;
  // the spot the lights are picked around: 25 m ahead of the camera on the ground
  camera.getWorldDirection(_nf);const fx=cp.x+_nf.x*25,fz=cp.z+_nf.z*25;
  let n=0,h=0;
  const halo=(x,y,z,size,r,g,b)=>{if(h>=HMAX)return;hPos[h*3]=x;hPos[h*3+1]=y;hPos[h*3+2]=z;hCol[h*3]=r;hCol[h*3+1]=g;hCol[h*3+2]=b;hSize[h]=size;h++;};
  if(on>0){
    const maxN=hq?NL:16,maxCars=hq?NL_CARS:6;
    // traffic headlights (and yours): a beam from the front of the car, angled slightly down
    _cand.length=0;const cars=player.car?[player.car,...traffic]:traffic;
    for(const c of cars){const q=c.obj.position;_cand.push([Math.hypot(q.x-fx,q.z-fz),c]);}
    _cand.sort((a,b)=>a[0]-b[0]);
    const lastCar=_cand[Math.min(maxCars,_cand.length-1)],carFar=_cand.length>maxCars?lastCar[0]:1e9;
    for(let i=0;i<Math.min(maxCars,_cand.length);i++){const [d,c]=_cand[i];if(c===player.car)continue;  // yours has a real spotlight
      const k=on*clamp((carFar-d)/15,0,1);if(k<=0)continue;
      const s=Math.sin(c.h),co=Math.cos(c.h),q=c.obj.position;
      U.nlP.value[n].set(q.x-s*(c.T.hl+0.2),q.y+0.75,q.z-co*(c.T.hl+0.2),30);
      U.nlD.value[n].set(-s*0.99,-0.12,-co*0.99,0.74);U.nlC.value[n].copy(HEAD_COL).multiplyScalar(3.6*k);n++;}
    // street lamps: a wide cone pointing down from the lamp head
    _cand.length=0;
    for(const ch of chunks.values())for(let i=0;i<ch.lamps.length;i+=2){const x=ch.lamps[i],z=ch.lamps[i+1];_cand.push([Math.hypot(x-fx,z-fz),x,z]);}
    _cand.sort((a,b)=>a[0]-b[0]);
    const slots=maxN-n,lampFar=_cand.length>slots?_cand[slots][0]:1e9;
    for(let i=0;i<Math.min(slots,_cand.length);i++){const [d,x,z]=_cand[i],k=on*clamp((lampFar-d)/18,0,1);if(k<=0)continue;
      U.nlP.value[n].set(x,6,z,15);U.nlD.value[n].set(0,-1,0,0.05);U.nlC.value[n].copy(LAMP_COL).multiplyScalar(1.7*k);n++;}
    // halos: every lamp head, the traffic signals, and the head and tail lights of moving traffic (and yours)
    for(const ch of chunks.values()){
      for(let i=0;i<ch.lamps.length;i+=2)halo(ch.lamps[i],6.15,ch.lamps[i+1],5,0.72*on,0.58*on,0.36*on);
      for(const s of ch.signals){const st=sigLampState(s);if(st==='off')continue;const c=SIG_COL[st];
        halo(s.x+s.fx*0.1,s.walk?1.97:SIG_Y[st],s.z+s.fz*0.1,s.walk?0.9:1.5,c.r*0.45*on,c.g*0.45*on,c.b*0.45*on);}}
    for(const c of cars){const q=c.obj.position,s=Math.sin(c.h),co=Math.cos(c.h),T=c.T;
      // brighter when the light points at you: headlights from the front, tail lights from behind
      const tx=cp.x-q.x,tz=cp.z-q.z,tl=Math.hypot(tx,tz)||1,face=(-s*tx-co*tz)/tl,fr=on*(0.15+0.85*Math.max(face,0)),bk=on*(0.25+0.75*Math.max(-face,0));
      for(const sx of [-1,1]){const lx=sx*T.hw*0.68;
        halo(q.x+lx*co-s*T.hl,q.y+0.75,q.z-lx*s-co*T.hl,1.7,fr*0.95,fr*0.9,fr*0.75);
        halo(q.x+lx*co+s*T.hl,q.y+0.85,q.z-lx*s+co*T.hl,0.9,bk*0.7,bk*0.06,bk*0.04);}}
  }
  U.nlN.value=n;halos.visible=h>0;haloGeo.setDrawRange(0,h);
  for(const a of ['position','hcol','hsize'])haloGeo.attributes[a].needsUpdate=true;
  const hb=renderer.getDrawingBufferSize(_bs).y;haloMat.uniforms.scale.value=hb/(2*Math.tan(camera.fov*Math.PI/360));
  haloMat.uniforms.fogNear.value=scene.fog.near;haloMat.uniforms.fogFar.value=scene.fog.far;
}

/* ---------- weather: rain showers ---------- */
// rain (0..1) is how hard it's raining now; it eases toward rainTarget over ~20 s. Showers come and go by themselves
// (dry spells of 4-10 min, showers of 2-5 min), and R switches it by hand. wet (0..1) is how wet the ground is: it
// soaks up quickly once it rains and dries slowly afterwards.
let rain=0,rainTarget=0,wet=0,weatherT=240+R0()*360;
function setRain(on){rainTarget=on?0.75+R0()*0.25:0;weatherT=on?120+R0()*180:240+R0()*360;}

/* the drops: thin streaks in a 50 x 30 x 50 m box that travels with the camera. Each drop is a line (2 points); all
   the falling and wrapping around the camera happens in the vertex shader, so the computer only sends the time. */
const RAIN_N=7000;
{ // (block: keep the build-time helpers out of the global scope)
var rainGeo=new THREE.BufferGeometry();const pos=new Float32Array(RAIN_N*6),end=new Float32Array(RAIN_N*2),r=rng(77);
for(let i=0;i<RAIN_N;i++){const x=r(),y=r(),z=r();pos.set([x,y,z,x,y,z],i*6);end[i*2+1]=1;}
rainGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));rainGeo.setAttribute('e',new THREE.BufferAttribute(end,1));
}
const rainMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:false,
  uniforms:{camP:{value:new THREE.Vector3()},t:{value:0},col:{value:new THREE.Color()},alpha:{value:0},wind:{value:new THREE.Vector2(1.5,0.8)}},
  vertexShader:`attribute float e;uniform vec3 camP;uniform float t;uniform vec2 wind;varying float vA;
void main(){
  const vec3 box=vec3(50.0,30.0,50.0);
  float sp=16.0*(0.85+0.3*fract(position.x*91.7+position.z*13.1));  // each drop falls at its own speed
  vec3 p;p.y=mod(position.y*box.y-t*sp-camP.y,box.y)+camP.y-9.0;     // from 9 m below to 21 m above the camera
  p.xz=mod(position.xz*box.xz+wind*t-camP.xz+box.xz*0.5,box.xz)+camP.xz-box.xz*0.5;
  p+=e*vec3(wind.x/sp,-1.0,wind.y/sp)*0.8;                            // the streak's lower end, slanted by the wind
  float d=distance(p.xz,camP.xz);vA=(1.0-smoothstep(12.0,24.0,d))*smoothstep(0.6,2.0,d);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);}`,
  fragmentShader:`uniform vec3 col;uniform float alpha;varying float vA;void main(){gl_FragColor=vec4(col,alpha*vA);}`});
const rainLines=new THREE.LineSegments(rainGeo,rainMat);rainLines.frustumCulled=false;rainLines.visible=false;rainLines.renderOrder=3;scene.add(rainLines);

/* splashes: little rings bursting on the ground around you. Each of SPL_N slots replays a splash over and over,
   jumping to a new random spot (within 18 m of the camera) each time, all worked out in the shader from the time.
   The ground height copies groundY: raised blocks and pavements at 0.2, roads at 0; none on the beach. */
const SPL_N=500;
const splGeo=new THREE.InstancedBufferGeometry();
splGeo.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,-1,1,0,-1,1,0,1,-1,0,1],3));splGeo.setIndex([0,2,1,0,3,2]);
{const sd=new Float32Array(SPL_N),r=rng(91);for(let i=0;i<SPL_N;i++)sd[i]=r();splGeo.setAttribute('seed',new THREE.InstancedBufferAttribute(sd,1));}
splGeo.instanceCount=SPL_N;
const splMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  uniforms:{camP:rainMat.uniforms.camP,t:rainMat.uniforms.t,col:rainMat.uniforms.col,amt:{value:0}},
  vertexShader:`attribute float seed;uniform vec3 camP;uniform float t,amt;varying vec2 vUv;varying float vPh,vA;
float h1(float n){return fract(sin(n)*43758.5453);}
void main(){
  float c=t*(1.4+h1(seed*7.3))+seed*10.0,ph=fract(c),id=floor(c)+seed*131.0;
  vec2 p=camP.xz+(vec2(h1(id),h1(id+17.1))-0.5)*36.0;
  vec2 l=mod(p,80.0)-40.0;float y=(abs(l.x)<${LOT}.0&&abs(l.y)<${LOT}.0)?0.2:0.0;
  if(p.y>${COAST_Z}.0)y=-50.0;
  float sz=0.06+ph*0.3;
  vUv=position.xz;vPh=ph;
  vA=amt*(1.0-smoothstep(10.0,18.0,distance(p,camP.xz)))*step(h1(id+5.0),amt);  // fewer splashes in light rain
  gl_Position=projectionMatrix*viewMatrix*vec4(p.x+position.x*sz,y+0.03,p.y+position.z*sz,1.0);}`,
  // an expanding ring that fades, with a small bright drop at the start
  fragmentShader:`uniform vec3 col;varying vec2 vUv;varying float vPh,vA;
void main(){float r=length(vUv);if(r>1.0)discard;
  float ring=(1.0-smoothstep(0.0,0.14,abs(r-0.78)))*(1.0-vPh),drop=(1.0-smoothstep(0.0,0.35,r))*(1.0-smoothstep(0.0,0.2,vPh));
  gl_FragColor=vec4(col*1.2,(ring*0.55+drop*0.7)*vA);}`});
const splashes=new THREE.Mesh(splGeo,splMat);splashes.frustumCulled=false;splashes.visible=false;splashes.renderOrder=3;scene.add(splashes);

const _wg=new THREE.Color();
// a rainy sky: colours pulled toward a cool grey of the same brightness
const greyOut=(c,k)=>{const l=c.r*0.3+c.g*0.59+c.b*0.11;c.lerp(_wg.setRGB(l*0.78,l*0.8,l*0.86),k);};
let rainTime=0;
// runs after updateSky every frame, and adjusts what it set
function updateWeather(dt){
  weatherT-=dt;if(weatherT<=0)setRain(rainTarget===0);
  rain+=clamp(rainTarget-rain,-dt/20,dt/20);
  wet=rain>wet?Math.min(rain,wet+dt/15):Math.max(0,wet-dt/150);
  nlU.nlWet.value=wet;nlU.nlSky.value.copy(scene.fog.color);  // puddles mirror the sky (greyed below while it rains)
  // wet roads are shinier in daylight too
  groundMat.specular.setScalar(lerp(0.067,0.3,wet));groundMat.shininess=lerp(8,50,wet);
  if(rain<=0.001){rainLines.visible=splashes.visible=false;scene.fog.near=70;scene.fog.far=R*CH-12;return;}
  const u=skyMat.uniforms,k=rain;
  greyOut(u.top.value,0.85*k);greyOut(u.hor.value,0.85*k);u.top.value.multiplyScalar(1-0.25*k);u.hor.value.multiplyScalar(1-0.12*k);
  scene.fog.color.copy(u.hor.value);scene.fog.near=lerp(70,16,k);scene.fog.far=lerp(R*CH-12,150,k);
  u.glow.value.multiplyScalar(1-k);u.moonAmt.value*=1-k;starMat.opacity*=1-k;
  sun.intensity*=1-0.6*k;hemi.intensity*=1-0.12*k;
  // the drops: a little lighter than the haze, so they show against it day and night
  rainTime+=dt;const m=rainMat.uniforms;m.t.value=rainTime;m.camP.value.copy(camera.position);
  m.col.value.copy(scene.fog.color).multiplyScalar(1.5).addScalar(0.1);m.alpha.value=0.45*k;
  rainLines.visible=true;rainGeo.setDrawRange(0,Math.round((hq?RAIN_N:RAIN_N*0.45)*(0.35+0.65*k))*2);
  splashes.visible=true;splMat.uniforms.amt.value=k;splGeo.instanceCount=hq?SPL_N:220;
  nlU.nlSky.value.copy(scene.fog.color);
}

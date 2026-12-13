/* ---------- distant skyline: a cheap stand-in for the city beyond the streaming edge ---------- */
import * as THREE from 'three';
import {BLD,CH,OPT,R,hash2,rng} from './util.js';
import {isLand} from './worldplan.js';
import {REFL_LAYER,camera,scene} from './renderer.js';
import {chunks,cityHt,districtAt} from './world.js';
import {HOME_B,TOWER_TIERS} from './landmarks.js';
import {quayType} from './port.js';
import {parkwayAt} from './parkway.js';
import {RIV_BLOCKS,riverFar} from './river.js';
import {castleFar,castleTouch} from './castle.js';
import {gptAt,terminusFar} from './terminus.js';
import {mlRail} from './mltrack.js';
import {DEPOT_AT,depotFar} from './depots.js';
import {AIR,AIR_BIG,AIR_X,AIR_Z,REG_BIG,airportAt} from './airport.js';
import {player} from './player.js';
import {night} from './daynight.js';
import {murk} from './weather.js';
// Blocks 2 to 6 rings past the loaded area (about 400-700 m away) are drawn as plain boxes: tall towers downtown and
// in city districts (the same height formula as the real generator), low houses, warehouses, the landmarks, and
// nothing over the sea. It's one mesh, rebuilt only when you move into another block. Its own shader paints it as a
// hazy silhouette in the fog colour, with lit windows at night, and lets rain hide it.
// (from R+2 to R+6 rings out; R is the draw distance setting, so these are worked out when it's built)
const skyMatFar=new THREE.ShaderMaterial({
  uniforms:{fogCol:{value:new THREE.Color()},night:{value:0},haze:{value:0.6},camP:{value:new THREE.Vector3()}},
  vertexShader:`attribute float seed;varying vec3 vW,vN;varying float vSeed;
void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;vN=normal;vSeed=seed;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform vec3 fogCol,camP;uniform float night,haze;varying vec3 vW,vN;varying float vSeed;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  // body: a darker, slightly blue version of the haze, with a little shading so the faces read as 3D
  vec3 body=fogCol*vec3(0.5,0.55,0.64)*(1.0+vN.x*0.07+vN.z*0.04+vN.y*0.1);
  float d=distance(vW.xz,camP.xz),hz=clamp(haze+(d-400.0)/1600.0,0.0,0.97);
  vec3 c=mix(body,fogCol,hz);
  // windows: a 4 m x 3.5 m grid on the walls; some are lit at night (more in some buildings than others)
  if(abs(vN.y)<0.5&&night>0.01){
    vec2 g=vec2(abs(vN.x)>0.5?vW.z:vW.x,vW.y)/vec2(4.0,3.5),f=fract(g),cell=floor(g);
    float win=step(0.22,f.x)*step(f.x,0.78)*step(0.25,f.y)*step(f.y,0.72)*step(1.0,cell.y);
    float lit=step(hs(cell+vSeed*91.7),0.18+0.3*fract(vSeed*7.3));
    c+=vec3(1.0,0.82,0.55)*win*lit*night*0.75*(1.0-hz*0.55);}
  gl_FragColor=vec4(c,1.0);}`});
const skyline=new THREE.Mesh(new THREE.BufferGeometry(),skyMatFar);skyline.layers.enable(REFL_LAYER);scene.add(skyline);
camera.far=1300;camera.updateProjectionMatrix();  // far enough to see the outer ring of the skyline

// the boxes standing in for one block (local coordinates from its centre); k = a block's own random numbers
function farBlock(cx,cz,add){
  const key=cx+','+cz,dist=districtAt(cx,cz),r=rng(hash2(cx*3+11,cz*5-7));
  if(!isLand(cx,cz)){if(dist==='quay'&&quayType(cx)==='harbour')add((r()-0.5)*40,0,10,9,5.7,6);return;}  // nothing over the sea (Port Amber's quay: a hut at most)
  if(gptAt(cx,cz)){terminusFar(cx,cz,add);return;}
  if(DEPOT_AT.has(key)){depotFar(DEPOT_AT.get(key),add,key);return;}  // a bus depot (js/depots.js)  // Grand Pocket Terminus (js/terminus.js)
  if(airportAt(cx,cz)){const A=airportAt(cx,cz),W=A===AIR?(u,v)=>[AIR_X+u,AIR_Z+v]:A.T;  // the airport: flat, but for its big buildings
    for(const [u0,v0,u1,v1,h] of A===AIR?AIR_BIG:REG_BIG){const [x0,z0]=W(u0,v0),[x1,z1]=W(u1,v1),x=(x0+x1)/2,z=(z0+z1)/2;
      if(Math.floor(x/CH)===cx&&Math.floor(z/CH)===cz)add(x-(cx+0.5)*CH,0,z-(cz+0.5)*CH,Math.abs(x1-x0),h,Math.abs(z1-z0));}return;}
  if(key==='1,-1'){  // Pocket Tower
    let y=0.2;for(const [w,f] of TOWER_TIERS){add(0,y,0,w,f*3.5,w);y+=f*3.5+0.5;}
    add(0,y,0,19,0.5,19);y+=0.5;add(0,y,0,8,4,8);add(0,y+4,0,5,2,5);add(0,y+6,0,0.8,22,0.8);return;}
  if(key==='3,-2'){for(const s of [-1,1]){add(s*24,0,0,8,14,44);add(0,0,s*20,40,14,8);}return;}  // the stadium's stands
  if(key===HOME_B.join(',')){add(0,0,6,44,17.7,20);return;}  // your home
  if(key==='-1,0'){add(0,0,0,30,14,22);add(0,14,0,10,8,10);return;}  // City Hall
  if(key==='0,0')return;
  if(dist==='country')return;  // countryside: nothing tall enough to see from there
  if(castleTouch(cx,cz)){castleFar(cx,cz,add);return;}  // Rivermeet Castle (js/castle.js)
  if(RIV_BLOCKS.has(key)||mlRail(cx,cz)){riverFar(cx,cz,add,r);return;}  // (a main line through it too: kept clear of it)  // a river through the city (js/river.js)
  if(dist==='oldtown'){for(const s of [-1,1]){for(const t of [-20,0,20]){add(t,0,s*24.5,20,7+r()*7,11);add(s*24.5,0,t*0.63,11,7+r()*7,12.6);}}return;}  // terraces round a courtyard
  if(parkwayAt(cx,cz)){for(let i=0;i<3;i++)add((r()-0.5)*50,0,(r()-0.5)*50,9+r()*4,4+r()*5,9+r()*4);return;}  // parkways: a few low houses
  if(dist==='residential'){const n=4+(r()*3|0);for(let i=0;i<n;i++)add((r()-0.5)*50,0,(r()-0.5)*50,8+r()*5,4+r()*4,8+r()*5);return;}
  if(dist==='estate'){  // Goldcrest's mansions
    const n=r()<0.42?1:r()<0.6?2:4;for(let i=0;i<n;i++){const s=n===1?1:0.62;add(n===4?(i&1?13:-13):0,0,n===1?-5:n===2?(i?13:-13)*0.9:(i&2?8:-8),28*s,(n===1?11:7.5)+r()*3,15*s);}return;}
  if(dist==='industrial'){add((r()-0.5)*20,0,(r()-0.5)*20,30+r()*10,9+r()*5,22+r()*8);if(r()<0.6)add((r()-0.5)*50,0,(r()-0.5)*50,3,22+r()*10,3);return;}
  if(r()<0.13)return;  // a park
  // city and downtown: a 2-3 x 2-3 grid of towers, taller near the centre of the map
  const ox=(cx+0.5)*CH,oz=(cz+0.5)*CH,ht=cityHt(ox,oz),nx=r()<0.5?2:3,nz=r()<0.5?2:3,pw=(BLD*2-(nx-1)*2.5)/nx,pd=(BLD*2-(nz-1)*2.5)/nz;
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){if(r()<0.15)continue;
    const floors=Math.max(2,Math.round((2+r()*5)*ht*(0.55+r()*0.9))),w=pw-0.5-r()*2.5,d=pd-0.5-r()*2.5,px=-BLD+pw/2+i*(pw+2.5),pz=-BLD+pd/2+j*(pd+2.5);
    add(px,0,pz,w,floors*3.5,d);
    if(floors>9&&r()<0.65){const f2=Math.max(2,Math.round(floors*(0.25+r()*0.35)));add(px,floors*3.5,pz,w*0.55,f2*3.5,d*0.55);}}
}
// rebuild the skyline mesh around block (pcx,pcz): five faces per box (no bottoms), with a per-building seed
let skyKey='';
function buildSkyline(pcx,pcz){
  const pos=[],nor=[],sd=[],idx=[];let seed=0;
  const face=(a,b,c,d,n)=>{const v=pos.length/3;pos.push(...a,...b,...c,...d);for(let i=0;i<4;i++){nor.push(...n);sd.push(seed);}idx.push(v,v+1,v+2,v,v+2,v+3);};
  const box=(x,y,z,w,h,d)=>{const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,y1=y+h;
    face([x0,y,z1],[x1,y,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]);face([x1,y,z0],[x0,y,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1]);
    face([x1,y,z1],[x1,y,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0]);face([x0,y,z0],[x0,y,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]);
    face([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0]);};
  const sIn=player.deck?R+1:R+2,SKY_OUT=R+6;  // from the deck you see further: start a ring nearer, around the blocks still loaded
  for(let i=-SKY_OUT;i<=SKY_OUT;i++)for(let j=-SKY_OUT;j<=SKY_OUT;j++){if(Math.max(Math.abs(i),Math.abs(j))<sIn)continue;
    const cx=pcx+i,cz=pcz+j;if(player.deck&&chunks.has(cx+','+cz))continue;
    const ox=(cx+0.5)*CH,oz=(cz+0.5)*CH;
    farBlock(cx,cz,(x,y,z,w,h,d)=>{seed=(seed*0.61803+0.37)%1;box(ox+x,y,oz+z,w,h,d);});}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('seed',new THREE.Float32BufferAttribute(sd,1));g.setIndex(idx);g.computeBoundingSphere();
  skyline.geometry.dispose();skyline.geometry=g;
}
// every frame, after the weather has set the fog colour
function updateSkyline(F){
  skyline.visible=OPT.skyline;if(!OPT.skyline)return;  // (the 'Distant skyline' setting)
  const pcx=Math.floor(F.x/CH),pcz=Math.floor(F.z/CH),key=pcx+','+pcz+(player.deck?'d':'');
  if(key!==skyKey){skyKey=key;buildSkyline(pcx,pcz);}
  const u=skyMatFar.uniforms;u.fogCol.value.copy(scene.fog.color);u.night.value=night;u.camP.value.copy(camera.position);
  u.haze.value=0.45+0.5*murk;  // rain hides it in the murk
}
function setSkyKey(v){return skyKey=v;}  // (other files can't assign an import: they call this)
export {skyMatFar,skyline,farBlock,skyKey,buildSkyline,updateSkyline,setSkyKey};

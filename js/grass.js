/* ---------- grass: tufts and wild flowers round the camera ---------- */
import {sprayTexture} from './botany.js';
import {gardenBed,gardenFinish,gardenMaterial} from './islandgarden.js';
import {GB} from './geometry.js';
import {terrainArt} from './groundcover.js';
import {detailed} from './visuals.js';
import * as THREE from 'three';
import {CH,HALF,NEW_WORLD,OPT,clamp,hash2,rng} from './util.js';
import {NW} from './nwplan.js';
import {nwDist,nwFlags} from './nwworld.js';
import {biomeAt} from './nwregion.js';
import {camera,scene} from './renderer.js';
import {propMat} from './textures.js';
import {chunks} from './world.js';
import {SEA_Y} from './coast.js';
import {mlDist,mlRail} from './mltrack.js';
import {PG_FL,PG_FS} from './parklife.js';
import {terColor,terMat,terVN} from './terrain.js';
import {MPR,MPR_W,MR_W,MTN_STREAMS,mprDist,mrKey,mtnStreamDist} from './mountains.js';
import {addNightLights} from './nightlights.js';
import {WIND_GLSL,WIND_U,addClouds} from './clouds.js';
import {accessTile,pathDistance,yardPaths,onStones,v2Wrap,NWL_RK,castleHole,caveCell,hotelHole,nrdClear,nstKeep,ntwIn,nwField,nwGroundCol,nwWaterAt,tunHole,v2Dist,
  v2Grid,v2IsleAt,v2Open,v2Rock,TRAIL,trailNear,trBr} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Open ground was a flat sheet of green. Near the camera it now grows: tufts of grass (a few blades each, leaning
   every way, darker at the foot) and here and there drifts of wild flowers, swaying in the wind (js/clouds.js).
   The sixth step toward a more realistic look (2026-12-11); setting: Plants (OPT.plants: 0 off, 1 some, 2 lush).

   Where they grow is worked out once per block or tile, the first time the camera comes near it, a little each
   frame (GR_MS): in each of its 5 m ground cells GR_N x GR_N spots, each kept or not by a patchy noise (so meadows
   have thick and thin parts) and only on open natural ground:
     the Sunset Islands' tiles (grCellV2): inland of the sand, clear of roads, the town, plots, resorts, the park's
       paths and everything else trees keep off (v2Open, js/v2.js), not in anything solid;
     the old world's hill blocks (grCellHill): on the green of the hills, off streams, cuttings and the pass.
     the old world's parks and flat countryside (grCellFlat): wherever the block's own mesh has grass showing
       (grFlatScan reads it back: level faces in one of the grass colours GR_GREENS, less whatever lies on them:
       paths, crops, ponds, picnic rugs, a pitch, anything solid), thinner and shorter in a park.
   (Garden lawns, village greens and the estates stay mown. A new kind of ground needs its own function in GR_KINDS.)
   Each spot keeps its place on the ground as its 5 m grid draws it, the slope there, a size, a colour (the ground's
   own, a touch lighter or darker, some dry) and whether it flowers (ch.gr.a, GR_S numbers a tuft).

   Drawing: two instanced meshes (GR.m the tufts, GR.f the flower heads: 2 draw calls, no shadows cast), filled from
   the tufts within reach of the camera whenever it has moved GR_MOVE or more were worked out. Each tuft has its own
   reach (most only show close by, a third as far as GR.R), and the shader shrinks it to nothing over the last part of
   that, so nothing pops in. Their normals all point up, so they take the light exactly as the ground under them. */
const GR_N=7,GR_S=11,GR_MOVE=3,GR_MS=1.4,GR_MAX=8000,GR_FMAX=800;
const GR={R:34,k:1,m:null,f:null,x:1e9,z:1e9,dirty:false,n:0,nf:0,lvl:-1};
const GR_FLOWERS=[[0.96,0.95,0.88],[0.97,0.82,0.2],[0.93,0.52,0.68],[0.62,0.5,0.86],[0.88,0.27,0.22],[0.36,0.5,0.95],[0.66,0.38,0.62]];  // (white, yellow, pink, mauve, red, blue, heather)
const GR_U={grCam:{value:new THREE.Vector2()}};
const grassMat=new THREE.MeshLambertMaterial({vertexColors:true});
addNightLights(grassMat,0.55);addClouds(grassMat);
{const prev=grassMat.onBeforeCompile;
  grassMat.onBeforeCompile=(sh,r)=>{prev(sh,r);Object.assign(sh.uniforms,WIND_U,GR_U);
    // each tuft: shrunk to nothing toward its own reach (gA), bent downwind from its foot (the same gusts as the trees)
    sh.vertexShader='attribute float gA;uniform vec2 grCam;\n'+WIND_GLSL+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  {vec3 ip=(modelMatrix*vec4(instanceMatrix[3].xyz,1.0)).xyz;
   transformed*=1.0-smoothstep(gA*0.7,gA,distance(ip.xz,grCam));
   float ph=dot(ip.xz,wD)*0.06,g=0.55+0.45*sin(wT*0.55-ph*1.2)*sin(wT*0.21-ph*0.5+1.7);
   float s=wK*g*(0.6+0.4*sin(wT*2.3-ph*4.0+ip.x*0.7+ip.z*0.9));
   #ifdef GR_FERN
   s*=.13;
   #endif
   transformed+=(vec4(wD.x,0.0,wD.y,0.0)*instanceMatrix).xyz/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz)*s*position.y*position.y;}`);};
  const key=grassMat.customProgramCacheKey;grassMat.customProgramCacheKey=()=>key.call(grassMat)+'+grass';}
// a tuft: blades as single triangles (drawn from both sides), all with normals straight up; colour 0.7 at the foot to
// 1.12 at the tip (times the tuft's own colour). A flower: five small heads, each a flat and an upright diamond
function grGeo(flower){const p=[],c=[],r=rng(flower?977:311);
  const tri=(a,b,d,ca,cb,cd)=>{for(const [v,col] of [[a,ca],[b,cb],[d,cd],[a,ca],[d,cd],[b,cb]]){p.push(...v);c.push(...col);}};
  if(flower==='grain'){
    const straw=[.77,.75,.51],light=[1.22,1.18,.94],husk=[.92,.81,.62];
    for(let i=0;i<6;i++){
      const x=r()*.41-.205,z=r()*.41-.205,h=.26+r()*.075,d=.022+r()*.03;
      // Crossed stems with alternating husks and a fine awn at the tip.
      for(const [u,v] of [[1,0],[0,1]]){
        const at=(a,b)=>[x+u*a+d*b,h*b,z+v*a];
        tri(at(-.004,0),at(.004,0),at(0,1.18),straw,straw,light);
        for(let j=0;j<5;j++){
          const b=.94+j*.036,side=(j%2?1:-1);
          tri(at(-side*.003,b),at(side*.007,b+.047),at(side*.008,b+.091),husk,light,straw);
        }
        tri(at(-.002,1.09),at(.002,1.09),at(.004,1.255),straw,light,light);
      }
    }
  }else if(!flower)for(let i=0;i<10;i++){const a=i/10*Math.PI*2+r()*0.7,d=i?0.05+r()*0.17:0,h=0.14+r()*0.2,w=0.014+r()*0.011,ln=0.04+r()*0.17,ca=Math.cos(a),sa=Math.sin(a),
      bx=ca*d,bz=sa*d,t=a+(r()-0.5)*1.6,F=[0.66,0.68,0.66],T=[1.14,1.12,0.95];
    tri([bx-sa*w,0,bz+ca*w],[bx+sa*w,0,bz-ca*w],[bx+Math.cos(t)*ln,h,bz+Math.sin(t)*ln],F,F,T);}
  else for(let i=0;i<5;i++){const a=i/5*Math.PI*2+r(),d=0.04+r()*0.14,x=Math.cos(a)*d,z=Math.sin(a)*d,y=0.2+r()*0.13,q=0.02+r()*0.012,W=[1,1,1],M=[0.8,0.78,0.66];
    tri([x-q,y,z],[x,y,z+q],[x+q,y,z],W,W,W);tri([x+q,y,z],[x,y,z-q],[x-q,y,z],W,W,W);
    tri([x-q,y-q*0.4,z],[x,y+q,z],[x+q,y-q*0.4,z],M,W,M);tri([x,y-q*0.4,z-q],[x,y+q,z],[x,y-q*0.4,z+q],M,W,M);}
  const g=new THREE.BufferGeometry(),n=new Float32Array(p.length);for(let i=1;i<n.length;i+=3)n[i]=1;
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;}
// Six bent fronds on one shared mesh. Per-instance tile, spread and height
// distinguish feathery ferns, shrubs, palms and broad leaves in the same draw.
function frondMesh(V){
  for(let i=0;i<6;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a),reach=.69-.057*i;
    const point=(t,side)=>{
      const w=side*(.161+.031*(i%3));
      return [reach*t*c-w*s,-.048+(.11+.117*i)*t+1.04*t*(1-t),reach*t*s+w*c];
    };
    for(let j=0;j<2;j++){
      const u=j*.5,v=u+.5,lo=.004+.492*u,hi=.004+.492*v;
      V.tquad([point(u,-1),point(u,1),point(v,1),point(v,-1)],[0,1,0],
        j?0xe9f2bd:0xb1c79c,[[-1.996,lo],[-1.504,lo],[-1.504,hi],[-1.996,hi]]);
    }
  }
}

function grMesh(flower,max){
  let g,mat=grassMat;
  if(flower==='fern'){
    const V=new GB();
    if(terrainArt)frondMesh(V);
    else gardenBed(V,0,-.09,0,1,31,false);
    g=V.build();
    mat=grassMat.clone();
    mat.map=terrainArt?sprayTexture():gardenMaterial().map;
    mat.side=THREE.DoubleSide;mat.alphaTest=terrainArt?.32:gardenMaterial().alphaTest;
    mat.onBeforeCompile=grassMat.onBeforeCompile;
    mat.defines={GR_FERN:1};
    mat.customProgramCacheKey=grassMat.customProgramCacheKey;
    if(terrainArt){
      g.setAttribute('frond',new THREE.InstancedBufferAttribute(new Float32Array(max),1));
      mat.defines.GR_FRONDS=1;
      mat.onBeforeCompile=(sh,r)=>{
        grassMat.onBeforeCompile(sh,r);
        // Restore the colour filtered into the transparent leaf margins.
        sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>',
          '#include <alphatest_fragment>\n diffuseColor.rgb*=1.09/max(.42,diffuseColor.a);');
        sh.vertexShader='attribute float frond;\n'+sh.vertexShader
          .replace('#include <uv_vertex>',`#include <uv_vertex>
            vUv+=.5*vec2(mod(frond,2.),floor(frond*.5));`)
          .replace('#include <lights_lambert_vertex>',`#include <lights_lambert_vertex>
            vLightBack=vLightFront*.86;vIndirectBack=vIndirectFront*.96;`);
      };
    }else gardenFinish(mat);
  }else g=grGeo(flower);
  g.setAttribute('gA',new THREE.InstancedBufferAttribute(new Float32Array(max),1));
  const m=new THREE.InstancedMesh(g,mat,max);m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(max*3),3);
  m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.castShadow=false;m.visible=false;scene.add(m);return m;}
const GR_FERNS=1100;
const fern=NEW_WORLD&&detailed('vegetation')?grMesh('fern',GR_FERNS):null;
const grain=detailed('farm')?grMesh('grain',GR_MAX):null;
GR.m=grMesh(false,GR_MAX);GR.f=grMesh(true,GR_FMAX);

// --- where they grow
// one spot's tuft: its size and reach by chance, its colour the ground's (col), dry here and there; flowers in drifts
function grPut(L,r,x,y,z,nx,nz,col,dens){
  const v=0.86+0.26*r(),dry=r()<0.12,fl=terVN(x/17+40.1,z/17+11.3)>0.6&&r()<0.4?1+Math.floor(terVN(x/70+5.3,z/70+9.1)*4.99):0;
  L.push(x,y,z,0.65+0.4*r()+0.45*dens,r(),nx,nz,col[0]*v*(dry?1.14:1),col[1]*v*(dry?1.03:1),col[2]*v*(dry?0.8:1),fl);}
// the solid things over a cell (a boulder, a wall, a hut): no grass inside them
function grSolid(ch,x0,z0){const S=5,B=[];for(const b of ch.boxes)if(b[0]<x0+S&&b[2]>x0&&b[1]<z0+S&&b[3]>z0)B.push(b);
  return B.length?(x,y,z)=>B.some(b=>x>b[0]-0.15&&x<b[2]+0.15&&z>b[1]-0.15&&z<b[3]+0.15&&(b[5]===undefined||b[5]<y+0.4)):null;}
function grCellV2(ch,i,j,L,r,g){const hs=g.hs;const S=5,ox=(ch.cx+0.5)*CH,oz=(ch.cz+0.5)*CH,x0=ox-HALF+i*S,z0=oz-HALF+j*S,xm=x0+S/2,zm=z0+S/2;
  if(tunHole(x0,z0)||castleHole(x0,z0)||hotelHole(x0,z0)||caveCell(x0,z0))return;
  const [dm,I]=v2IsleAt(xm,zm);if(dm<42)return;  // (the beach)
  const h=(a,b)=>hs[(j+b)*17+i+a],gx=((h(1,0)+h(1,1))-(h(0,0)+h(0,1)))/(2*S),gz=((h(0,1)+h(1,1))-(h(0,0)+h(1,0)))/(2*S),l=Math.hypot(gx,1,gz);
  // The forest leaves a broad strip free for hikers. Grow a smaller, lower
  // layer between its plants and the trail on its own random sequence.
  const near=terrainArt&&TRAIL.grid&&trailNear(xm,zm).d<6.5;
  if(near&&1/l>.49){
    const random=rng(hash2(x0,z0)^0x51ae),blocked=grSolid(ch,x0,z0);
    const grid=g.hf||hs;
    for(let b=0;b<13;b++)for(let a=0;a<13;a++){
      const x=x0+(a+random())*S/13,z=z0+(b+random())*S/13;
      const {d,i:seg}=trailNear(x,z);
      if(d<1.2||d>3.2||trBr(seg)||seg<1)continue;
      const y=v2Grid(grid,x-ox,z-oz);
      if(y>135||blocked&&blocked(x,y,z))continue;
      const lush=terVN(x*.94,z*.94);
      if(random()>lush*1.38-.2||random()<(y-75)/66)continue;
      const s=Math.min(1,(d-.94)*.83)*(.62+lush*.65);
      const color=random()<.22?[.61,.56,.28]:[.35,.53,.216];
      grPut(L,random,x,y-.018,z,-gx/l,-gz/l,color,lush);
      L[L.length-GR_S+3]*=s;
    }
  }
  if(1/l<0.82||v2Rock(1/l,xm,zm)[0]>0.35)return;  // (too steep: bare; or rock, scree)
  // (Coral Key's verges, walking track and greens are mown right back to the plots)
  const rm=I&&I.id==='coral'?11.5:0.7,open=(x,z,m)=>v2Open(x,z,rm+m,0.4+m,0.5+m,0.5+m,m-1.5);
  const access=g.access?.segments.length&&pathDistance(g.access,...v2Wrap(xm,zm))<5.5?g.access:null;
  const all=!near&&dm>58&&open(xm,zm,3.6),sol=grSolid(ch,x0,z0),dry=clamp((1-1/l)*5,0,0.35),col=[0.5,0.7,0.37].map((v,q)=>v*(1-dry)+[0.55,0.5,0.4][q]*dry);
  for(let b=0;b<GR_N;b++)for(let a=0;a<GR_N;a++){const x=x0+(a+r())*S/GR_N,z=z0+(b+r())*S/GR_N,q=r(),q2=r(),dens=terVN(x/11+3.3,z/11+7.7);
    if(q>0.2+1.2*dens)continue;
    if(!all&&(v2Dist(x,z)<46+8*q2||!open(x,z,0)))continue;
    const y=v2Grid(g.hf||hs,x-ox,z-oz);if(sol&&sol(x,y,z))continue;  // (hf: the ground as drawn, in finer cells on steep tiles)
    const start=L.length;
    if(terrainArt){
      const lush=terVN(x*.43,z*.43);
      grPut(L,r,x,y,z,-gx/l,-gz/l,[.43+.09*lush,.53+.16*lush,.24+.06*lush],dens);
      L[L.length-GR_S+3]*=.69+lush*.71;
    }else grPut(L,r,x,y,z,-gx/l,-gz/l,col,dens);
    // Consume the same scatter sequence even for blades removed from the path.
    if((access&&pathDistance(access,...v2Wrap(x,z))<1.89)||(g.yards&&onStones(g.yards,...v2Wrap(x,z),1.12)))L.length=start;}}
// (a hill block's heights are read back from its ground mesh, hs: terH is far too slow to ask for every tuft)
function grCellHill(ch,i,j,L,r,g){const hs=g.hs;const S=5,ox=(ch.cx+0.5)*CH,oz=(ch.cz+0.5)*CH,x0=ox-HALF+i*S,z0=oz-HALF+j*S,xm=x0+S/2,zm=z0+S/2;
  const h=(a,b)=>hs[(j+b)*17+i+a],hm=(h(0,0)+h(1,0)+h(0,1)+h(1,1))/4-0.2;if(hm<0.5||hm>240)return;
  const gx=((h(1,0)+h(1,1))-(h(0,0)+h(0,1)))/(2*S),gz=((h(0,1)+h(1,1))-(h(0,0)+h(1,0)))/(2*S),l=Math.hypot(gx,1,gz);if(1/l<0.84)return;
  const key=ch.cx+','+ch.cz,wet=MTN_STREAMS.has(key),rl=mlRail(ch.cx,ch.cz),rd=MPR.blk.has(mrKey(ch.cx,ch.cz)),sol=grSolid(ch,x0,z0),col=terColor(xm,zm,hm,1/l);
  for(let b=0;b<GR_N;b++)for(let a=0;a<GR_N;a++){const x=x0+(a+r())*S/GR_N,z=z0+(b+r())*S/GR_N,q=r(),dens=terVN(x/11+3.3,z/11+7.7);
    if(q>0.2+1.2*dens)continue;
    if(wet&&mtnStreamDist(x,z)<7.5||rl&&mlDist(x,z)<MR_W+2.5||rd&&mprDist(x,z)<MPR_W+3.5)continue;
    const y=v2Grid(hs,x-ox,z-oz);if(y<0.5||sol&&sol(x,y,z))continue;
    grPut(L,r,x,y,z,-gx/l,-gz/l,col,dens);}}
/* flat blocks (parks, the countryside): where is grass showing? Read back from the block's prop mesh, in half-metre
   squares (GR_M across): the height of the highest level face in a grass colour over each square (g.mask, NaN: none)
   and which colour (g.kind); then every other face that lies on top of it (up to 6 m over it: not the wires overhead)
   takes its squares away. Trees (their points sway: uv.x) don't count, so grass grows under them. */
const GR_M=160,GR_GREENS=[0x74b55c,0x6aab4f,0x7fb35f],GR_GCOL=GR_GREENS.map(c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]);
function grFlatScan(ch,g){const M=GR_M,mask=g.mask=new Float32Array(M*M).fill(NaN),kind=g.kind=new Uint8Array(M*M),m=ch.meshes.find(m=>m.material===propMat&&m.receiveShadow);
  if(!m||!m.geometry.index)return;const G=m.geometry,P=G.attributes.position.array,N=G.attributes.normal.array,C=G.attributes.color.array,U=G.attributes.uv.array,I=G.index.array;
  // every square whose middle is inside the triangle (a, b, c), seen from above
  const ras=(a,b,c,f)=>{const ax=P[a*3],az=P[a*3+2],bx=P[b*3],bz=P[b*3+2],cx=P[c*3],cz=P[c*3+2],d=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);if(Math.abs(d)<1e-6)return;
    const i0=Math.max(0,Math.floor((Math.min(ax,bx,cx)+HALF)*2)),i1=Math.min(M-1,Math.floor((Math.max(ax,bx,cx)+HALF)*2)),j0=Math.max(0,Math.floor((Math.min(az,bz,cz)+HALF)*2)),j1=Math.min(M-1,Math.floor((Math.max(az,bz,cz)+HALF)*2));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+0.5)/2-HALF,z=(j+0.5)/2-HALF,u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/d,v=((bx-ax)*(z-az)-(bz-az)*(x-ax))/d;if(u>=-0.01&&v>=-0.01&&u+v<=1.01)f(j*M+i);}};
  const green=a=>{if(U[a*2]<-9.5||N[a*3+1]<0.999)return 0;const y=P[a*3+1];if(y<0.15||y>0.36)return 0;
    for(let q=0;q<3;q++){const c=GR_GCOL[q];if(Math.abs(C[a*3]-c[0])<0.004&&Math.abs(C[a*3+1]-c[1])<0.004&&Math.abs(C[a*3+2]-c[2])<0.004)return q+1;}return 0;};
  for(let t=0;t<I.length;t+=3){const a=I[t],q=green(a);if(!q)continue;const y=P[a*3+1];ras(a,I[t+1],I[t+2],e=>{if(!(mask[e]>=y)){mask[e]=y;kind[e]=q;}});}
  for(let t=0;t<I.length;t+=3){const a=I[t],b=I[t+1],c=I[t+2];if(U[a*2]<-9.5||Math.max(N[a*3+1],N[b*3+1],N[c*3+1])<0.3)continue;
    const y1=Math.max(P[a*3+1],P[b*3+1],P[c*3+1]),y0=Math.min(P[a*3+1],P[b*3+1],P[c*3+1]);if(y1<0.16||y0>6.4)continue;
    ras(a,b,c,e=>{const h=mask[e];if(h===h&&y1>h+0.004&&y0<h+6)mask[e]=NaN;});}}
function grCellFlat(ch,i,j,L,r,g){const S=5,M=GR_M,ox=(ch.cx+0.5)*CH,oz=(ch.cz+0.5)*CH,x0=ox-HALF+i*S,z0=oz-HALF+j*S,park=ch.type==='park',pt=ch.pitch;
  if(!g.mask)grFlatScan(ch,g);
  const mask=g.mask,sol=grSolid(ch,x0,z0);
  for(let b=0;b<GR_N;b++)for(let a=0;a<GR_N;a++){const x=x0+(a+r())*S/GR_N,z=z0+(b+r())*S/GR_N,q=r(),dens=terVN(x/11+3.3,z/11+7.7);
    if(q>(0.2+1.2*dens)*(park?0.6:1))continue;
    const e=clamp(Math.floor((z-oz+HALF)*2),0,M-1)*M+clamp(Math.floor((x-ox+HALF)*2),0,M-1),y=mask[e];if(y!==y)continue;
    if(pt&&Math.abs(x-pt[0])<(pt[2]?PG_FL:PG_FS)+0.6&&Math.abs(z-pt[1])<(pt[2]?PG_FS:PG_FL)+0.6)continue;  // (the kickabout's pitch: js/parklife.js)
    if(sol&&sol(x,y,z))continue;
    grPut(L,r,x,y,z,0,0,GR_GCOL[g.kind[e]-1],park?dens*0.25-0.12:dens);}}
/* the new islands' tiles (step L4, part 2): grass by landscape (NW.BIOMES' grass: how thick, 0..1), each with its own
   look (GR_NW): k more or fewer tufts, tint (mixed with the ground's own colour), how tall (size), how much of it is dry, which flowers (pal,
   GR_FLOWERS' numbers) and how often (fl). Heather on the moors, straw-coloured bunch grass in scrub and desert, short
   turf thick with flowers on the alpine meadows, bluebells in the woods, tall marsh grass, marram on the beaches, none
   on rock, snow, lava, the beach's sand, under water or steeper than about 35 degrees. */
const GR_NW={meadow:{tint:[0.48,0.68,0.34],size:1,dry:0.1,pal:[1,2,3,4,5],fl:0.4},farmland:{tint:[0.5,0.7,0.34],size:0.9,dry:0.08,pal:[1,2,5],fl:0.25},
  woodland:{tint:[0.36,0.54,0.27],size:0.8,dry:0.05,pal:[6,6,1],fl:0.35},pine:{tint:[0.38,0.5,0.3],size:0.75,dry:0.15,pal:[1],fl:0.08},
  moor:{k:1.35,tint:[0.48,0.42,0.3],size:1,dry:0.35,pal:[7],fl:0.75},marsh:{tint:[0.46,0.62,0.36],size:1.6,dry:0.1,pal:[1,2],fl:0.15},
  alpine:{k:1.3,tint:[0.5,0.7,0.36],size:0.65,dry:0.05,pal:[1,2,4,6],fl:0.65},scrub:{tint:[0.72,0.64,0.4],size:1.35,dry:0.6,pal:[2],fl:0.1},
  desert:{tint:[0.8,0.7,0.46],size:1.3,dry:0.8,pal:[2],fl:0.05},canyon:{tint:[0.78,0.64,0.44],size:1.2,dry:0.8,pal:[2],fl:0.05},
  dunes:{tint:[0.74,0.74,0.52],size:1.6,dry:0.5,pal:[],fl:0},beach:{tint:[0.7,0.72,0.5],size:1.5,dry:0.5,pal:[],fl:0},
  tundra:{tint:[0.52,0.56,0.42],size:0.6,dry:0.3,pal:[1],fl:0.1},cloud:{tint:[0.3,0.52,0.26],size:1.1,dry:0,pal:[3,5],fl:0.1},
  tropic:{tint:[0.36,0.6,0.28],size:1.1,dry:0,pal:[3,5,2],fl:0.15},vineyard:{tint:[0.6,0.62,0.38],size:1,dry:0.35,pal:[2,5],fl:0.25},
  volcanic:{tint:[0.32,0.38,0.26],size:0.5,dry:0.2,pal:[],fl:0},town:{tint:[0.46,0.66,0.34],size:0.7,dry:0.05,pal:[1,2],fl:0.15},
  city:{tint:[0.46,0.66,0.34],size:0.7,dry:0.05,pal:[1],fl:0.1}};
// in farmland, by the field's crop (js/nwfarm.js), with a grass margin round each field; nothing on ploughed earth
const GR_CROP={pasture:null,wheat:{k:2.4,tint:[0.84,0.7,0.36],size:2.7,dry:0.3,pal:[5],fl:0.12},barley:{k:2.4,tint:[0.8,0.76,0.5],size:2.4,dry:0.3,pal:[],fl:0},
  hay:{k:1.8,tint:[0.62,0.68,0.36],size:1.7,dry:0.2,pal:[1,2],fl:0.3},rape:{k:2.2,tint:[0.42,0.6,0.26],size:2.6,dry:0,pal:[2],fl:1},
  maize:{k:1.6,tint:[0.34,0.56,0.22],size:4,dry:0.1,pal:[],fl:0},beans:{k:2,tint:[0.4,0.6,0.27],size:1.8,dry:0,pal:[1],fl:0.2},
  dry:{k:1,tint:[0.72,0.66,0.42],size:1.2,dry:0.6,pal:[2],fl:0.1},stubble:{k:2,tint:[0.78,0.68,0.42],size:0.7,dry:0.6,pal:[],fl:0},
  vines:{k:0.6,tint:[0.6,0.6,0.38],size:0.9,dry:0.4,pal:[2,5],fl:0.2},plough:'none',redplough:'none'};
function grCellNw(ch,i,j,L,r,g){const hs=g.hs,S=5,ox=(ch.cx+0.5)*CH,oz=(ch.cz+0.5)*CH,x0=ox-HALF+i*S,z0=oz-HALF+j*S,xm=x0+S/2,zm=z0+S/2;
  const bm=biomeAt(xm,zm),B=NW.BIOMES[bm];let K=GR_NW[bm];if(!B||!B.grass||!K)return;
  if((bm==='farmland'||bm==='vineyard')&&ntwIn(xm,zm)<0.5){const Fd=nwField(xm,zm);if(Fd.edge>3.5){const c=GR_CROP[Fd.crop];if(c==='none')return;if(c)K=c;}}
  if(grain&&(K===GR_CROP.wheat||K===GR_CROP.barley)){
    if(!g.grain)g.grain=new Uint8Array(256);
    g.grain[j*16+i]=1;
  }
  const d=nwDist(xm,zm),F=NW.FLAG;if(d<(bm==='beach'||bm==='dunes'?14:30))return;if(nwFlags(xm,zm)&(F.rock|F.snow|F.lake))return;
  const h=(a,b)=>hs[(j+b)*17+i+a],hm=(h(0,0)+h(1,0)+h(0,1)+h(1,1))/4,gx=((h(1,0)+h(1,1))-(h(0,0)+h(0,1)))/(2*S),gz=((h(0,1)+h(1,1))-(h(0,0)+h(1,0)))/(2*S),l=Math.hypot(gx,1,gz);
  if(1/l<0.82||hm<SEA_Y+0.4)return;const wl=nwWaterAt(xm,zm);
  const gc=nwGroundCol(xm,zm,hm,d,1/l);if(NWL_RK[0]>0.3)return;  // (rock showing: bare)
  const col=gc.map((v,q)=>v*0.45+K.tint[q]*0.55),G=B.grass*(K.k||1);
  for(let b=0;b<GR_N;b++)for(let a=0;a<GR_N;a++){const x=x0+(a+r())*S/GR_N,z=z0+(b+r())*S/GR_N,q=r(),dens=terVN(x/11+3.3,z/11+7.7);
    if(q>(0.2+1.2*dens)*G)continue;
    if(wl!==null&&nwWaterAt(x,z)!==null)continue;
    if(!nrdClear(x,z,0.3))continue;  // (not on a road: js/nwroads.js)
    if(nstKeep(x,z,0.5))continue;  // (nor in a station or its forecourt: js/nwstation.js)
    const y=v2Grid(hs,x-ox,z-oz);if(y<SEA_Y+0.3)continue;
    const v=0.86+0.26*r(),dry=r()<K.dry,fl=K.fl&&terVN(x/17+40.1,z/17+11.3)>1-K.fl*0.9&&r()<0.25+K.fl*0.4?K.pal[Math.floor(terVN(x/70+5.3,z/70+9.1)*K.pal.length*0.999)]:0;
    L.push(x,y,z,K.size*(0.65+0.4*r()+0.45*dens),r(),-gx/l,-gz/l,col[0]*v*(dry?1.18:1),col[1]*v*(dry?1.04:1),col[2]*v*(dry?0.78:1),fl);}}
const GR_KINDS={v2:grCellV2,hills:grCellHill,park:grCellFlat,country:grCellFlat,nw:grCellNw};
// work on a block's tufts until `until` (performance.now); true once they're all there
function grBuild(ch,until){let g=ch.gr;const f=GR_KINDS[ch.type];
  if(!g){g=ch.gr={c:0,L:[],off:new Uint32Array(257),a:null,r:rng(hash2(ch.cx,ch.cz)^0x2f6b),hs:ch.v2h,hf:ch.v2f};
    if(ch.type==='v2'){g.access=accessTile(ch.cx,ch.cz);g.yards=yardPaths(ch.cx,ch.cz);}
    // (the ground's heights at its 5 m grid's corners: a tile keeps them; a hill block's are its ground mesh's first 17 x 17 points, terGround)
    if(!g.hs&&ch.type==='hills'){const m=ch.meshes.find(m=>m.material===terMat),P=m&&m.geometry.attributes.position.array;g.hs=new Float32Array(289);if(P&&P.length>=867)for(let q=0;q<289;q++)g.hs[q]=P[q*3+1];}}
  while(g.c<256){g.off[g.c]=g.L.length/GR_S;f(ch,g.c&15,g.c>>4,g.L,g.r,g);g.c++;if(performance.now()>until)break;}
  if(g.c<256)return false;
  g.off[256]=g.L.length/GR_S;g.a=new Float32Array(g.L);g.L=g.r=g.hs=g.hf=g.mask=g.kind=null;return true;}

// --- drawing
const _grNear=[];
function grFill(cx,cz){const R=GR.R,k=GR.k,M=GR.m,F=GR.f,ma=M.instanceMatrix.array,mc=M.instanceColor.array,mg=M.geometry.attributes.gA.array,
    fa=F.instanceMatrix.array,fc=F.instanceColor.array,fg=F.geometry.attributes.gA.array,reach=R+GR_MOVE+1;let n=0,nf=0,ng=0,nu=0;
  const mat=(A,q,x,y,z,nx,nz,s,sw=s)=>{const ny=Math.sqrt(Math.max(0.1,1-nx*nx-nz*nz)),t=(x*12.9898+z*78.233)%6.2832,c=Math.cos(t),sn=Math.sin(t);
    // (its up is the slope's; turned its own way round that)
    let ax=c,ay=-(c*nx+sn*nz)/ny,az=sn;const al=Math.hypot(ax,ay,az);ax/=al;ay/=al;az/=al;
    A[q]=ax*sw;A[q+1]=ay*sw;A[q+2]=az*sw;A[q+3]=0;A[q+4]=nx*s;A[q+5]=ny*s;A[q+6]=nz*s;A[q+7]=0;
    A[q+8]=(ay*nz-az*ny)*sw;A[q+9]=(az*nx-ax*nz)*sw;A[q+10]=(ax*ny-ay*nx)*sw;A[q+11]=0;A[q+12]=x-cx;A[q+13]=y;A[q+14]=z-cz;A[q+15]=1;};
  for(const ch of _grNear){const g=ch.gr;if(!g||!g.a)continue;const a=g.a,x0=ch.cx*CH,z0=ch.cz*CH;
    const i0=clamp(Math.floor((cx-reach-x0)/5),0,15),i1=clamp(Math.floor((cx+reach-x0)/5),0,15),j0=clamp(Math.floor((cz-reach-z0)/5),0,15),j1=clamp(Math.floor((cz+reach-z0)/5),0,15);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)for(let t=g.off[j*16+i],e=g.off[j*16+i+1];t<e;t++){const q=t*GR_S,x=a[q],z=a[q+2],rk=a[q+4];
      if(rk>k)continue;  // (fewer of them on the lower setting)
      const rt=R*(1-0.66*rk/k),dx=x-cx,dz=z-cz;if(dx*dx+dz*dz>(rt+GR_MOVE+0.5)*(rt+GR_MOVE+0.5))continue;
      if(fern&&ch.type==='v2'&&rk<.24&&nu<GR_FERNS){
        let size=a[q+3]*(.36+1.64*rk),spread=size*1.18;
        if(terrainArt){
          const seed=hash2(x*9,z*9),patch=terVN(x*.38,z*.38);
          const type=patch+(seed%97-48)*.004;
          const tile=type<.26?3:type<.56?1:type<.76?0:2;
          fern.geometry.attributes.frond.array[nu]=tile;
          size*=.8+((seed>>>9)%71)*.01;
          spread*=tile===3?.96:tile===0?1.45:1.29;
          const tone=.79+((seed>>>16)%42)*.01;
          fern.instanceColor.setXYZ(nu,tone*(tile===3?.6:.83),tone*.85,tone*(tile===3?.81:.64));
        }else fern.instanceColor.setXYZ(nu,.87+rk,1.04-rk,.76+rk);
        mat(fern.instanceMatrix.array,nu*16,x,a[q+1],z,a[q+5],a[q+6],size,spread);
        fern.geometry.attributes.gA.array[nu++]=rt;
      }
      const cereal=grain&&g.grain?.[j*16+i];
      if(cereal&&ng<GR_MAX){
        mat(grain.instanceMatrix.array,ng*16,x,a[q+1],z,a[q+5],a[q+6],a[q+3],1.58);
        for(let u=0;u<3;u++)grain.instanceColor.array[ng*3+u]=a[q+7+u];
        grain.geometry.attributes.gA.array[ng++]=rt;
      }
      if(n<GR_MAX){mat(ma,n*16,x,a[q+1],z,a[q+5],a[q+6],a[q+3],cereal?1.38:a[q+3]);mc[n*3]=a[q+7];mc[n*3+1]=a[q+8];mc[n*3+2]=a[q+9];mg[n]=rt;n++;}
      if(a[q+10]&&nf<GR_FMAX){const C=GR_FLOWERS[a[q+10]-1];mat(fa,nf*16,x,a[q+1],z,a[q+5],a[q+6],a[q+3],Math.min(a[q+3],1.3));  // (a tall crop's flowers rise with it, but stay their own width)
       fc[nf*3]=C[0];fc[nf*3+1]=C[1];fc[nf*3+2]=C[2];fg[nf]=rt;nf++;}}}
  const batches=[[M,n],[F,nf]];
  if(fern){
    if(terrainArt)fern.geometry.attributes.frond.needsUpdate=true;
    batches.push([fern,nu]);
  }
  if(grain)batches.push([grain,ng]);
  for(const [m,c] of batches){m.count=c;m.visible=c>0;m.position.set(cx,0,cz);m.updateMatrixWorld();
    m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=m.geometry.attributes.gA.needsUpdate=true;}
  GR.x=cx;GR.z=cz;GR.n=n;GR.nf=nf;GR.dirty=false;}
// every frame (main loop, once the camera is placed)
function updateGrass(){const lv=OPT.plants|0;
  if(lv!==GR.lvl){GR.lvl=lv;GR.R=lv>1?34:22;GR.k=lv>1?1:0.55;GR.dirty=true;}
  if(!lv){if(fern)fern.visible=false;if(grain)grain.visible=false;GR.m.visible=GR.f.visible=false;return;}
  const c=camera.position,reach=GR.R+GR_MOVE+1,until=performance.now()+GR_MS;GR_U.grCam.value.set(c.x,c.z);
  // the blocks within reach, nearest first: work out any that aren't done yet (a little a frame)
  _grNear.length=0;
  for(const ch of chunks.values()){if(!GR_KINDS[ch.type])continue;const dx=Math.max(ch.cx*CH-c.x,c.x-(ch.cx+1)*CH,0),dz=Math.max(ch.cz*CH-c.z,c.z-(ch.cz+1)*CH,0);
    if(dx<reach+8&&dz<reach+8){ch._gd=dx*dx+dz*dz;_grNear.push(ch);}}
  _grNear.sort((a,b)=>a._gd-b._gd);
  for(const ch of _grNear)if(!(ch.gr&&ch.gr.a)){if(grBuild(ch,until))GR.dirty=true;if(performance.now()>until)break;}
  if(GR.dirty||Math.hypot(c.x-GR.x,c.z-GR.z)>GR_MOVE)grFill(c.x,c.z);}
export {GR_N,GR_S,GR_MOVE,GR_MS,GR_MAX,GR_FMAX,GR,GR_FLOWERS,GR_U,grassMat,grGeo,grMesh,grPut,grSolid,grCellV2,
  grCellHill,GR_KINDS,grBuild,grFill,updateGrass,_grNear,GR_M,GR_GREENS,GR_GCOL,grFlatScan,grCellFlat,GR_NW,grCellNw,
  GR_CROP};

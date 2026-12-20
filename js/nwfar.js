/* ---------- new world far view ---------- */
import {horizonIndex} from './distance.js';
import {detailed} from './visuals.js';
import * as THREE from 'three';
import {CH,NEW_WORLD,OPT,R,clamp} from './util.js';
import {nwDist} from './nwworld.js';
import {REFL_LAYER,REFL_PASS,camera,scene,skyMat} from './renderer.js';
import {chunks} from './world.js';
import {SEA_Y} from './coast.js';
import {terFar,terFarMat} from './terrain.js';
import {player} from './player.js';
import {night} from './daynight.js';
import {fadeDark} from './interiors.js';
import {V2_CLUSTER,V2_FAR,V2_TALL,V2_TALL_FAR,v2Color,v2Dist,v2H} from './v2.js';
import {nwLakeNear,nwWaterAt} from './nwwater.js';
import {NWL_SUN,nwGroundCol,nwH} from './nwland.js';
import {nrdTint,seaUnder} from './index.js';  // (files loaded later: index.js runs every module in order)
// Seeing far in the new world (docs/new-world-build.md, step L2): beyond the loaded tiles the whole world's land is one
// mesh a level (NWF.land) drawn from the land arrays, finer near you and coarser far off, and the sea beyond the real sea
// plane is one more (NWF.sea): 5 draw calls, so from a mountain or across a strait you see the other islands 30 km off.
//   - The land is cut into square patches of 16 x 16 cells in four sizes (NWF_LV: cells of 20, 80, 320 and 1280 m, so
//     patches of 320 m to 20 km), chosen as a quadtree round you: a patch splits into its four children while you're
//     nearer than its level's reach. Each patch is worked out once (nwfPatch: heights from nwH, the ground as the tiles
//     draw it, colours from nwGroundCol; on the Sunset Islands their own v2H and v2Color) and kept; a few each frame
//     (NWF_MS), nearest first counted in their own cells, a parent standing in until its children are in (not close up). Every patch has a skirt hanging
//     down its edges, so where a fine one meets a coarse one there's no crack.
//   - Each point carries its signed distance to the coast (attribute cd): the shader leaves out whatever is at sea, so
//     the coast is where the distance is zero, not where a coarse triangle happens to cross the water.
//   - Where the real ground is (the loaded tiles, nwfBox: rings round the focus whose tiles are all built) it's left out,
//     and so are the Sunset Islands where their own far view (terFar, js/terrain.js) draws them, by the same rings.
//   - It's drawn with the far hills' shader (terFarMat: light like the ground near you, cloud shadows, points beyond
//     950 m pulled toward the camera so they're inside its far plane), and the haze thickens with distance alone in
//     the new world: 1 - e^(-d / NWF.L). NWF.L comes from the scene's fog at the loaded tiles' edge (the weather sets
//     the fog so that in clear weather it's NWF_CLEAR m, less at night, more from high up; rain and fog close it in as
//     before, and the far view with it), so the near ground and the far meet without a seam.
//   - The far sea: a disc of rings round the camera from NWF_SEA0 (where the real sea plane ends, at the camera's far
//     plane) out to 200 km, pulled in the same way, coloured as calm water seen at a low angle (mostly the sky's
//     horizon), hazed the same way.


const NWF_N=16,NWF_LV=[{c:20,reach:900},{c:80,reach:5000},{c:320,reach:26000},{c:1280,reach:Infinity}];
const oceanArt=NEW_WORLD&&detailed('ocean');
const NWF_HX=32000,NWF_HZ=24000;  // half the world's width and height: nothing further than this either way (it would be drawn twice)
const NWF_LAKE=[0.36,0.55,0.66],NWF_MS=3,NWF_CLEAR=26000,NWF_SEA0=1250;
const NWF={L:NWF_CLEAR,patches:new Map(),queue:[],key:'',dirty:false,mergeT:0,land:null,sea:null,box:null,stat:{built:0,ms:0,worst:0}};

/* the shader: the far hills', plus the coast distance and what's left out */
const NWF_U=Object.assign({},terFarMat.uniforms,{fb:{value:new THREE.Vector4(0,0,-1,0)},v2b:{value:new THREE.Vector4()},v2t:{value:new THREE.Vector4()},
  ext:{value:new THREE.Vector2(NWF_HX,NWF_HZ)},reflPass:REFL_PASS});
const nwfMat=new THREE.ShaderMaterial({uniforms:NWF_U,
  vertexShader:terFarMat.vertexShader.replace('attribute float win;','attribute float win;attribute float cd;varying float vCd;uniform float reflPass;').replace('vWin=win;','vWin=win;vCd=cd;')
    .replace('if(d>950.0)w.xyz=cameraPosition+r*((950.0+300.0*(1.0-exp(-(d-950.0)/5000.0)))/d);','float P0=reflPass>0.5?380.0:950.0,P1=reflPass>0.5?120.0:300.0;if(d>P0)w.xyz=cameraPosition+r*((P0+P1*(1.0-exp(-(d-P0)/5000.0)))/d);'),  // (in the reflection snapshot, whose camera sees only 520 m, pulled in nearer: js/renderer.js)
  fragmentShader:terFarMat.fragmentShader.replace('varying float vD,vWin;','varying float vD,vWin;uniform vec4 fb,v2b,v2t;uniform vec2 ext;uniform float reflPass;varying float vCd;')
    .replace('void main(){float d=distance(vW.xz,camP.xz);if(d<cut)discard;',
      // (fb: the focus's tile x, z, the rings round it that are built, the Sunset Islands' far view's rings; v2b, v2t: the
      // Sunset Islands' tiles and their mountain's, which their own far view draws within those rings)
      `void main(){if(vCd<0.0)discard;if(abs(vW.x-camP.x)>ext.x||abs(vW.z-camP.z)>ext.y)discard;
  vec2 tb=floor(vW.xz/${CH}.0);float rg=max(abs(tb.x-fb.x),abs(tb.y-fb.y));
  if(reflPass>0.5){if(distance(vW.xz,cameraPosition.xz)<170.0)discard;}else if(rg<=fb.z)discard;  // (the snapshot draws only the tiles within 180 m: js/renderer.js)
 
  if(tb.x>=v2b.x&&tb.x<=v2b.z&&tb.y>=v2b.y&&tb.y<=v2b.w&&(rg<=fb.w||tb.x>=v2t.x&&tb.x<=v2t.z&&tb.y>=v2t.y&&tb.y<=v2t.w&&rg<=${V2_TALL_FAR}.0))discard;
  float d=0.0;`),
  polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:4});
{const b=V2_CLUSTER;NWF_U.v2b.value.set(b[0],b[1],b[2],b[3]);let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;for(const [x,z] of V2_TALL){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}NWF_U.v2t.value.set(x0,z0,x1,z1);}

/* a patch: level L, index (i, j) on that level's grid of patches; null if it's all sea */
const nwfKey=(L,i,j)=>L+':'+i+':'+j;
function nwfSun(x,z){const b=V2_CLUSTER,m=NWL_SUN*CH;return x>=b[0]*CH-m&&x<(b[2]+1)*CH+m&&z>=b[1]*CH-m&&z<(b[3]+1)*CH+m;}
// End each coastal triangle at the waterline. Discarding its wet part in
// the fragment shader left an elevated edge on steep or very coarse cells.
// Reuse each crossing in both triangles and in the patch's seam below.
function coastalGrid(N,drop,p,n,col,cd,idx){
  const stride=N+1,edges=new Map(),bottom=new Map();
  function crossing(a,b){
    if(cd[a]<0)[a,b]=[b,a];
    if(cd[a]===0)return a;
    const key=a*stride*stride+b;
    if(edges.has(key))return edges.get(key);
    const t=cd[a]/(cd[a]-cd[b]),k=cd.length;
    const mix=(v,j)=>v[3*a+j]*(1-t)+v[3*b+j]*t;
    p.push(mix(p,0),SEA_Y,mix(p,2));
    n.push(mix(n,0),mix(n,1),mix(n,2));
    col.push(mix(col,0),mix(col,1),mix(col,2));
    cd.push(0);edges.set(key,k);return k;
  }
  function face(a,b,c){
    if(cd[a]>=0&&cd[b]>=0&&cd[c]>=0){idx.push(a,b,c);return;}
    if(cd[a]<0&&cd[b]<0&&cd[c]<0)return;
    const ring=[];
    let prev=c;
    for(const q of [a,b,c]){
      if(cd[q]*cd[prev]<0)ring.push(crossing(prev,q));
      if(cd[q]>=0)ring.push(q);
      prev=q;
    }
    for(let i=2;i<ring.length;i++)idx.push(ring[0],ring[i-1],ring[i]);
  }
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const q=j*stride+i,r=q+stride;
    face(q,r,r+1);face(q,r+1,q+1);
  }
  // The compressed far depth can expose underwater seam geometry kilometres
  // away. Stop the seam at sea level, keeping the full drop over dry land.
  function foot(q){
    if(bottom.has(q))return bottom.get(q);
    const k=cd.length,i=q*3,y=p[i+1];
    if(y<=SEA_Y)return q;
    p.push(p[i],Math.max(SEA_Y,y-drop),p[i+2]);
    n.push(n[i],n[i+1],n[i+2]);
    col.push(col[i]*.8,col[i+1]*.8,col[i+2]*.8);
    cd.push(cd[q]);bottom.set(q,k);return k;
  }
  function seam(a,b){
    if(cd[a]<=0&&cd[b]<=0)return;
    if(cd[a]<0)a=crossing(a,b);
    if(cd[b]<0)b=crossing(a,b);
    const i=foot(a),j=foot(b);
    if(j!==b)idx.push(a,b,j,a,j,b);
    if(i!==a)idx.push(a,j,i,a,i,j);
  }
  for(let q=0;q<N;q++){
    seam(q,q+1);seam(N*stride+q,N*stride+q+1);
    seam(q*stride,(q+1)*stride);seam(q*stride+N,(q+1)*stride+N);
  }
}
function nwfPatch(L,i,j){const t0=performance.now(),c=NWF_LV[L].c,N=NWF_N,P=c*N,x0=i*P,z0=j*P,W=N+3,hs=new Float32Array(W*W),ds=new Float32Array(W*W),wm=new Uint8Array(W*W);let land=false;
  for(let b=-1;b<=N+1;b++)for(let a=-1;a<=N+1;a++){const x=x0+a*c,z=z0+b*c,q=(b+1)*W+a+1;
    if(nwfSun(x,z)){const d=v2Dist(x,z);ds[q]=d;hs[q]=v2H(x,z);}else{const d=nwDist(x,z);ds[q]=d;hs[q]=d>0?nwH(x,z,d):SEA_Y;if(d>0){const lk=nwLakeNear(x,z,0);if(lk){hs[q]=lk[0].level-1.5;wm[q]=1;}}}  // (in a lake: flat water, just under the real one's surface where that's drawn)
    if(ds[q]>0&&a>=0&&a<=N&&b>=0&&b<=N)land=true;}
  if(!land)return null;
  // (where the ground is far steeper than a cell can show, a cliff, each point takes the lowest ground within half a cell of it,
  // so the far view's slope stays behind the real face rather than leaning out over its foot: the Silverhorn's northern lake's
  // cliff stood out over its shingle as green strands where the loaded tiles ended)
  {const lo=new Float32Array(hs);for(let b=0;b<=N;b++)for(let a=0;a<=N;a++){const q=(b+1)*W+a+1;if(wm[q]||ds[q]<=0)continue;
      const st=Math.max(Math.abs(hs[q+1]-hs[q]),Math.abs(hs[q-1]-hs[q]),Math.abs(hs[q+W]-hs[q]),Math.abs(hs[q-W]-hs[q]));if(st<c*2)continue;
      const x=x0+a*c,z=z0+b*c;let m=hs[q];for(const [ox,oz] of [[0.5,0],[-0.5,0],[0,0.5],[0,-0.5],[0.35,0.35],[-0.35,0.35],[0.35,-0.35],[-0.35,-0.35]]){const X=x+ox*c,Z=z+oz*c;if(nwfSun(X,Z)||nwLakeNear(X,Z,2)||nwWaterAt(X,Z)!==null)continue;m=Math.min(m,nwH(X,Z));}lo[q]=m;}  // (not the bed of a lake or a river: the shore would sink)
    hs.set(lo);}
  const H=(a,b)=>hs[(b+1)*W+a+1],D=(a,b)=>ds[(b+1)*W+a+1],p=[],n=[],col=[],cd=[],idx=[];
  for(let b=0;b<=N;b++)for(let a=0;a<=N;a++){const x=x0+a*c,z=z0+b*c,h=H(a,b),d=D(a,b),gx=(H(a+1,b)-H(a-1,b))/(2*c),gz=(H(a,b+1)-H(a,b-1))/(2*c),l=Math.hypot(gx,1,gz);
    if(wm[(b+1)*W+a+1]){p.push(x,h,z);n.push(0,1,0);col.push(...NWF_LAKE);cd.push(d);continue;}  // (a lake from afar)
    p.push(x,h,z);n.push(-gx/l,1/l,-gz/l);col.push(...(nwfSun(x,z)?v2Color(h,d,1/l,x,z):nrdTint(x,z,nwGroundCol(x,z,h,d,1/l))));cd.push(d);}  // (a road's line tinted in: nrdTint, js/nwroads.js)
  if(oceanArt)coastalGrid(N,c*.6+2,p,n,col,cd,idx);
  else{
  for(let b=0;b<N;b++)for(let a=0;a<N;a++){const q=b*(N+1)+a,r=q+N+1;idx.push(q,r,r+1,q,r+1,q+1);}
  // the skirt: each edge's points again, hanging down, both ways round (so it shows from either side)
  const drop=c*0.6+2;
  for(const [a0,b0,da,db] of [[0,0,1,0],[N,0,0,1],[N,N,-1,0],[0,N,0,-1]]){const base=p.length/3;
    for(let k=0;k<=N;k++){const a=a0+da*k,b=b0+db*k,q=b*(N+1)+a;p.push(p[q*3],p[q*3+1]-drop,p[q*3+2]);n.push(n[q*3],n[q*3+1],n[q*3+2]);col.push(col[q*3]*0.8,col[q*3+1]*0.8,col[q*3+2]*0.8);cd.push(cd[q]);}
    for(let k=0;k<N;k++){const a=a0+da*k,b=b0+db*k,q=b*(N+1)+a,q2=(b+db)*(N+1)+a+da,s=base+k;idx.push(q,q2,s+1,q,s+1,s,q,s+1,q2,q,s,s+1);}}
  }
  const ms=performance.now()-t0;NWF.stat.built++;NWF.stat.ms+=ms;NWF.stat.worst=Math.max(NWF.stat.worst,ms);
  return {p:new Float32Array(p),n:new Float32Array(n),c:new Float32Array(col),cd:new Float32Array(cd),i:new Uint32Array(idx)};}
// a patch if it's been worked out (null: all sea), else undefined and it's asked for
function nwfGet(L,i,j,d){const k=nwfKey(L,i,j);const B=NWF.patches.get(k);if(B!==undefined)return B;if(!NWF.want.has(k)){NWF.want.add(k);NWF.queue.push([L,i,j,d,k]);}return undefined;}

/* which patches to draw (from the focus F): the quadtree, coarse first; a parent stands in until all four children are in */
function nwfSelect(F){const out=[],LT=NWF_LV.length-1,PT=NWF_LV[LT].c*NWF_N,box=NWF.box;
  const dist=(L,i,j)=>{const P=NWF_LV[L].c*NWF_N,x0=i*P,z0=j*P;return Math.hypot(Math.max(x0-F.x,0,F.x-x0-P),Math.max(z0-F.z,0,F.z-z0-P));};
  const inside=(L,i,j)=>{if(!box)return false;const P=NWF_LV[L].c*NWF_N,x0=i*P,z0=j*P;return x0>=box[0]&&z0>=box[1]&&x0+P<=box[2]&&z0+P<=box[3];};
  function sel(L,i,j){if(inside(L,i,j))return;const d=dist(L,i,j),B=nwfGet(L,i,j,d);
    // (a patch of level L covers 4 x 4 of level L-1's: its cells are 4 times as wide)
    if(L>0&&d<NWF_LV[L-1].reach){const kids=[];let ready=true;for(let a=0;a<4;a++)for(let b=0;b<4;b++)kids.push([i*4+a,j*4+b]);
      for(const [a,b] of kids)if(!inside(L-1,a,b)&&nwfGet(L-1,a,b,dist(L-1,a,b))===undefined)ready=false;
      if(ready){for(const [a,b] of kids)sel(L-1,a,b);return;}
      // (a coarse patch stands in for its children only while you're well away from it: close up, in a deep valley, its big
      // triangles cut straight across the valley over your head, 2026-12-14; better a moment of haze there)
      if(d<0.35*NWF_LV[L-1].reach)return;}
    if(B)out.push(nwfKey(L,i,j));}
  for(let i=Math.floor((F.x-NWF_HX)/PT);i<=Math.floor((F.x+NWF_HX)/PT);i++)for(let j=Math.floor((F.z-NWF_HZ)/PT);j<=Math.floor((F.z+NWF_HZ)/PT);j++)sel(LT,i,j);
  return out;}

/* the loaded tiles round the focus (the rings whose tiles are all built): left out of the far view */
function nwfRing(F){const cx=Math.floor(F.x/CH),cz=Math.floor(F.z/CH);let r=-1;
  for(let rr=0;rr<=R;rr++){let ok=true;for(let i=-rr;i<=rr&&ok;i++)for(let j=-rr;j<=rr;j++){if(Math.max(Math.abs(i),Math.abs(j))!==rr)continue;if(!chunks.has((cx+i)+','+(cz+j))){ok=false;break;}}if(!ok)break;r=rr;}
  return [cx,cz,r];}

/* the far sea: rings round the camera */
const NWF_SEA_U={reflPass:REFL_PASS,fogCol:NWF_U.fogCol,camP:NWF_U.camP,nwL:NWF_U.nwL,hor:skyMat.uniforms.hor,top:skyMat.uniforms.top,deep:{value:new THREE.Color(0x2b7ea8)},lit:{value:1}};
const NWF_SEA_COLOR=`vec3 seaHorizon(vec3 v,vec3 hor,vec3 top,vec3 deep,float lit){
  float f=0.04+0.96*pow(1.0-max(v.y,0.0),5.0),k=clamp(0.1+0.85*f,0.0,0.92);
  vec3 sky=mix(hor,top,smoothstep(0.0,0.5,max(v.y,0.02)));
  return mix(deep*lit*1.25,sky,k);
}`;
const nwfSeaMat=new THREE.ShaderMaterial({uniforms:NWF_SEA_U,
  vertexShader:`uniform vec3 camP;uniform float reflPass;varying vec3 vW;varying float vD;
void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;vD=-(viewMatrix*w).z;vec3 r=w.xyz-cameraPosition;float d=length(r);
  float P0=reflPass>0.5?380.0:950.0,P1=reflPass>0.5?120.0:300.0;if(d>P0)w.xyz=cameraPosition+r*((P0+P1*(1.0-exp(-(d-P0)/5000.0)))/d);gl_Position=projectionMatrix*viewMatrix*w;}`,
  // (as the real sea's shader in js/coast.js has it, without the ripples: the water's own colour, and the sky reflected
  // more the lower you look across it)
  fragmentShader:`uniform vec3 fogCol,camP,hor,top,deep;uniform float nwL,lit;varying vec3 vW;varying float vD;
${NWF_SEA_COLOR}
void main(){vec3 c=seaHorizon(normalize(camP-vW),hor,top,deep,lit);
  float hz=nwL>0.0?min(1.0-exp(-vD/nwL),0.97):1.0;gl_FragColor=vec4(mix(c,fogCol,hz),1.0);}`,
  polygonOffset:true,polygonOffsetFactor:4,polygonOffsetUnits:16});
function nwfSeaGeo(){const K=56,S=96,R0=NWF_SEA0,R1=200000,p=[],idx=[];
  for(let k=0;k<=K;k++){const r=R0*Math.pow(R1/R0,k/K);for(let s=0;s<S;s++){const a=s/S*Math.PI*2;p.push(Math.cos(a)*r,0,Math.sin(a)*r);}}
  for(let k=0;k<K;k++)for(let s=0;s<S;s++){const a=k*S+s,b=k*S+(s+1)%S;idx.push(a,b,b+S,a,b+S,a+S);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);return g;}

/* each frame (main loop, new world, after updateFarTerrain) */
function updateNwFar(F){if(!NEW_WORLD)return;
  if(!NWF.land){NWF.want=new Set();NWF.land=NWF_LV.map(()=>{const m=new THREE.Mesh(new THREE.BufferGeometry(),nwfMat);m.frustumCulled=false;m.layers.enable(REFL_LAYER);scene.add(m);return m;});NWF.sel=NWF_LV.map(()=>'');NWF.dirty=NWF_LV.map(()=>false);NWF.tris=NWF_LV.map(()=>0);  // (land and sea are seen by the reflection snapshot, pulled into its camera's reach: lakes and the sea mirror the far land)
    NWF.sea=new THREE.Mesh(nwfSeaGeo(),nwfSeaMat);NWF.sea.frustumCulled=false;NWF.sea.layers.enable(REFL_LAYER);NWF.sea.position.y=SEA_Y;scene.add(NWF.sea);}
  const on=OPT.skyline&&!player.inside&&!seaUnder();for(const m of NWF.land)m.visible=on;NWF.sea.visible=on;
  // the haze: from the scene's fog at the loaded tiles' edge (set by the weather: nwHazeL), so near and far meet there
  {const d0=R*CH,f=scene.fog,fr=clamp((d0-f.near)/Math.max(1,f.far-f.near),0.0005,0.999);NWF.L=-d0/Math.log(1-fr);NWF_U.nwL.value=NWF.L;}
  if(!on)return;
  const cp=camera.position;NWF.sea.position.x=cp.x;NWF.sea.position.z=cp.z;
  NWF_SEA_U.lit.value=NWF_U.light.value;
  // the near ground's rings and the Sunset Islands' far view's (terFar draws theirs within V2_FAR rings of the focus)
  const [cx,cz,r]=nwfRing(F);NWF_U.fb.value.set(cx,cz,r,terFar.visible?V2_FAR:-1);NWF.box=r>=0?[(cx-r)*CH,(cz-r)*CH,(cx+r+1)*CH,(cz+r+1)*CH]:null;
  // work out a few patches (coarse first, then nearest), then choose what to draw
  const t0=performance.now();let made=0;
  if(NWF.queue.length){NWF.queue.sort((a,b)=>a[3]/NWF_LV[a[0]].c-b[3]/NWF_LV[b[0]].c);  // (nearest first, counted in each patch's own cells: the fine ones round you, then further and coarser)
    while(NWF.queue.length&&performance.now()-t0<(fadeDark?40:NWF_MS)){const [L,i,j,,k]=NWF.queue.shift();NWF.patches.set(k,nwfPatch(L,i,j));NWF.want.delete(k);made++;}}
  const key=Math.round(F.x/10)+','+Math.round(F.z/10)+','+r;
  // (one mesh a level, each merged again only when its own patches change: the fine level changes every few tens of
  // metres and is small, the coarse ones seldom)
  if(made||key!==NWF.key){NWF.key=key;const L=nwfSelect(F);NWF_LV.forEach((_,l)=>{const k2=L.filter(k=>k[0]===String(l)).join('|');if(k2!==NWF.sel[l]){NWF.sel[l]=k2;NWF.dirty[l]=true;}});}
  if(NWF.dirty.some(Boolean)&&(++NWF.mergeT>=8||!NWF.queue.length)){NWF.mergeT=0;NWF.dirty.forEach((d,l)=>{if(d){NWF.dirty[l]=false;nwfMerge(l,NWF.sel[l]?NWF.sel[l].split('|'):[]);}});}
  if(NWF.patches.size>3000){const all=NWF.sel.join('|');for(const k of NWF.patches.keys()){if(!all.includes(k))NWF.patches.delete(k);if(NWF.patches.size<1500)break;}}}
// the chosen patches as one geometry
function nwfMerge(l,keys){const t0=performance.now();let nv=0,ni=0;const Ps=keys.map(k=>NWF.patches.get(k)).filter(Boolean);for(const B of Ps){nv+=B.cd.length;ni+=B.i.length;}
  const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),col=new Float32Array(nv*3),cd=new Float32Array(nv),win=new Float32Array(nv),idx=new Uint32Array(ni);let v=0,q=0;
  for(const B of Ps){pos.set(B.p,v*3);nor.set(B.n,v*3);col.set(B.c,v*3);cd.set(B.cd,v);const I=B.i,n=I.length;for(let k=0;k<n;k++)idx[q+k]=v+I[k];q+=n;v+=B.cd.length;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  g.setAttribute('col',new THREE.BufferAttribute(col,3));g.setAttribute('cd',new THREE.BufferAttribute(cd,1));g.setAttribute('win',new THREE.BufferAttribute(win,1));horizonIndex(NWF.land[l],g,idx,Ps,camera.position);
  NWF.land[l].geometry.dispose();NWF.land[l].geometry=g;NWF.tris[l]=ni/3;NWF.stat.merge=Math.max(NWF.stat.merge||0,performance.now()-t0);(NWF.stat.ml||(NWF.stat.ml=[])).push(+(performance.now()-t0).toFixed(1));}
// the haze the weather aims for in clear weather (m: the distance at which it's 63% thick): less at night, more from high up
function nwHazeL(){const y=camera.position.y;return NWF_CLEAR*(1-0.6*night)*(1+1.5*clamp((y-30)/400,0,1));}
// console: nwFarStats()
const nwFarStats=()=>({patches:NWF.patches.size,drawn:NWF.sel?NWF.sel.map(s=>s?s.split('|').length:0):0,queued:NWF.queue.length,triangles:NWF.tris&&NWF.tris.reduce((a,b)=>a+b,0),haze:Math.round(NWF.L),
  built:NWF.stat.built,mean:+(NWF.stat.ms/Math.max(1,NWF.stat.built)).toFixed(2),worst:+NWF.stat.worst.toFixed(1),merge:+(NWF.stat.merge||0).toFixed(1)});
export {oceanArt,NWF_N,NWF_LV,NWF_HX,NWF_HZ,NWF_MS,NWF_CLEAR,NWF_SEA0,NWF,NWF_U,nwfMat,nwfKey,nwfSun,nwfPatch,nwfGet,nwfSelect,
  nwfRing,NWF_SEA_COLOR,NWF_SEA_U,nwfSeaMat,nwfSeaGeo,updateNwFar,nwfMerge,nwHazeL,nwFarStats,NWF_LAKE};

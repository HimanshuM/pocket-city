/* ---------- terrain: hills in the open countryside ---------- */
// Everything built in the world sits on flat ground at y = 0 (0.2 on lots and grass), so the hills rise only in the
// countryside where nothing is: no road on any side, no river, highway, main line, airport, castle, coast or town
// (terFreeBlock). Each grid corner (a "node") knows how far it is from the nearest block that isn't free (TER_D, in
// blocks, worked out once at boot by setupTerrain), and the hills grow with that distance, so they come down to flat
// ground well before anything built: the country roads run along the valleys. terH(x, z) is the height above the
// grass (0 wherever there's no hill); groundY adds it, a hill block (hills) is drawn as a sloping grid of ground with
// trees, rocks and sheep stood on it, and the hills beyond the loaded blocks are one hazy mesh (updateFarTerrain),
// like the skyline. The approach and climb-out under every runway are kept flat (terRunways) so planes clear them.
const TER_W=WORLD_CW,TER_HT=WORLD_CH,TER_MAX=6;  // (TER_MAX: the hills are at full height this many blocks from anything)
let TER_D=null,TER_FREE=null,TER_IMG=null;
const TER_GREEN=0x7fb35f;  // the countryside's grass (makeChunk's cover): a hill block's edges match it
// value noise, fixed for the world (no rng: the same everywhere, every visit)
function _terHash(i,j){let h=(i*374761393+j*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
function terVN(x,z){const i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  const a=_terHash(i,j),b=_terHash(i+1,j),c=_terHash(i,j+1),d=_terHash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
// how far (in blocks) the point is from anything built: the nodes' distances, smoothly across the block (a
// Catmull-Rom curve through 4 x 4 nodes, so the slopes don't crease at block edges); 0 in a block all built round
const _terCR=(p0,p1,p2,p3,t)=>p1+0.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)));
function terDist(x,z){if(!TER_D)return 0;
  const gx=x/CH,gz=z/CH,cx=Math.floor(gx),cz=Math.floor(gz),i=wrapCX(cx)-WRAP_X0,j=wrapCZ(cz)-WRAP_Z0,W=TER_W,D=TER_D;
  if(i<1||j<1||i+2>=W||j+2>=TER_HT)return 0;
  if(D[j*W+i]+D[j*W+i+1]+D[(j+1)*W+i]+D[(j+1)*W+i+1]===0)return 0;
  const u=gx-cx,v=gz-cz,row=r=>_terCR(D[r*W+i-1],D[r*W+i],D[r*W+i+1],D[r*W+i+2],u);
  return Math.max(0,_terCR(row(j-1),row(j),row(j+1),row(j+2),v)-0.08);}  // (less a little: no hump along a built block's edge)
// the height of the hills above the grass at (x, z), in metres
function terH(x,z){const d=terDist(x,z);if(d<=0)return 0;
  const amp=22+68*terVN(x/2300+31.7,z/2300-12.1)**2;  // gentle downs in some parts, big hills in others
  const n=0.55*terVN(x/390,z/390)+0.3*terVN(x/150+17.3,z/150-9.1)+0.15*terVN(x/58+3.7,z/58+41.9);
  const s=clamp((n-0.18)/0.7,0,1);return amp*(1-Math.exp(-d*d/2.5))*s*s*(3-2*s);}
// is block (cx, cz) open country with nothing in it?
function terFreeBlock(cx,cz,rw){const key=cx+','+cz;
  if(!isCountry(cx,cz)||CUSTOM[key]||RIV_BLOCKS.has(key)||HW_BLOCKS.has(key)||HW_SIGNS.has(key)||ML_TB.has(key)||mlRail(cx,cz)||airportAt(cx,cz)||gptAt(cx,cz)||castleTouch(cx,cz)||parkwayAt(cx,cz))return false;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(!isLand(cx+i,cz+j))return false;
  const c=pwCover(cx,cz);if(!c||c[0]!==-HALF||c[1]!==HALF||c[2]!==-HALF||c[3]!==HALF)return false;  // a road along one of its sides
  const x=(cx+0.5)*CH,z=(cz+0.5)*CH;
  for(const R of rw){const px=x-R.x,pz=z-R.z,t=clamp(px*R.dx+pz*R.dz,-R.L,R.L);if(Math.hypot(px-R.dx*t,pz-R.dz*t)<R.w)return false;}
  return true;}
// under every runway, out 4 km past each end: kept flat for the planes
function terRunways(){const rw=[],add=(x0,z0,x1,z1)=>{const L=Math.hypot(x1-x0,z1-z0);rw.push({x:(x0+x1)/2,z:(z0+z1)/2,dx:(x1-x0)/L,dz:(z1-z0)/L,L:L/2+4000,w:330});};
  for(const v of RWY.v)add(AIR_X+RWY.u0,AIR_Z+v,AIR_X+RWY.u1,AIR_Z+v);
  for(const A of REG_AIR){const [x0,z0]=A.T(600,3720),[x1,z1]=A.T(600,5080);add(x0,z0,x1,z1);}
  return rw;}
// at boot: which blocks are free, then each node's distance from the nearest node touching a block that isn't
// (two passes over the grid, steps of 1 and 1.4)
function setupTerrain(){const W=TER_W,H=TER_HT,F=TER_FREE=new Uint8Array(W*H),D=new Float32Array(W*H),rw=terRunways();
  for(const I of ISLANDS)for(const [x0,z0,x1,z1] of I.land)for(let cx=x0;cx<=x1;cx++)for(let cz=z0;cz<=z1;cz++){
    const i=wrapCX(cx)-WRAP_X0,j=wrapCZ(cz)-WRAP_Z0;if(!F[j*W+i]&&terFreeBlock(cx,cz,rw))F[j*W+i]=1;}
  const fr=(i,j)=>i>=0&&j>=0&&i<W&&j<H&&F[j*W+i];
  for(let j=0;j<H;j++)for(let i=0;i<W;i++)D[j*W+i]=fr(i-1,j-1)&&fr(i,j-1)&&fr(i-1,j)&&fr(i,j)?1e9:0;  // (node i, j is the north-west corner of block i, j)
  const S=Math.SQRT2,relax=(i,j,di,dj,w)=>{const a=i+di,b=j+dj;if(a>=0&&b>=0&&a<W&&b<H){const v=D[b*W+a]+w;if(v<D[j*W+i])D[j*W+i]=v;}};
  for(let j=0;j<H;j++)for(let i=0;i<W;i++)if(D[j*W+i]){relax(i,j,-1,0,1);relax(i,j,0,-1,1);relax(i,j,-1,-1,S);relax(i,j,1,-1,S);}
  for(let j=H-1;j>=0;j--)for(let i=W-1;i>=0;i--)if(D[j*W+i]){relax(i,j,1,0,1);relax(i,j,0,1,1);relax(i,j,1,1,S);relax(i,j,-1,1,S);}
  for(let n=0;n<W*H;n++)D[n]=Math.min(D[n],TER_MAX);
  TER_D=D;}
// does block (cx, cz) have hills in it (any of its corners away from everything)?
function terBlock(cx,cz){if(!TER_D)return false;const i=wrapCX(cx)-WRAP_X0,j=wrapCZ(cz)-WRAP_Z0;
  if(i<0||j<0||i+1>=TER_W||j+1>=TER_HT||!TER_FREE[j*TER_W+i])return false;
  return TER_D[j*TER_W+i]+TER_D[j*TER_W+i+1]+TER_D[(j+1)*TER_W+i]+TER_D[(j+1)*TER_W+i+1]>0;}
function terNormal(x,z,e){const hx=terH(x+e,z)-terH(x-e,z),hz=terH(x,z+e)-terH(x,z-e),l=Math.hypot(hx,2*e,hz);return [-hx/l,2*e/l,-hz/l];}
// the ground's colour on a hill: the grass at the bottom (so it meets the flat blocks), lighter up high, patchy, and
// bare earth and rock where it's steep
function terColor(x,z,h,ny){const f=Math.min(1,h/3),p=terVN(x/23+5.1,z/23-7.3),hi=Math.min(1,h/45);
  let r=0.498+f*(0.05*hi-0.04*(p-0.5)),g=0.702+f*(0.03*hi+0.06*(p-0.5)),b=0.373+f*(0.03*hi-0.03*(p-0.5));
  const rock=f*clamp((0.93-ny)/0.12,0,1);r+=(0.56-r)*rock;g+=(0.55-g)*rock;b+=(0.47-b)*rock;return [r,g,b];}
// a hill block's ground: a 16 x 16 grid of 5 m cells following terH (local coordinates, from the block's middle)
function terGround(k){const N=16,S=CH/N,P=k.P,b=P.p.length/3;
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const lx=-HALF+i*S,lz=-HALF+j*S,x=k.ox+lx,z=k.oz+lz,h=terH(x,z),n=terNormal(x,z,2.5);
    P.p.push(lx,0.2+h,lz);P.n.push(...n);P.c.push(...terColor(x,z,h,n[1]));P.uv.push(0.02,0.48);}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=b+j*(N+1)+i,c=a+N+1;P.i.push(a,c,c+1,a,c+1,a+1);}}
// hills: grassy slopes, woods in some parts, lone trees (pines up high), boulders, now and then a flock of sheep
function hills(k,cx,cz){const {P,r}=k,Y=(lx,lz)=>0.2+terH(k.ox+lx,k.oz+lz);k.type='hills';
  terGround(k);
  const wood=terVN(k.ox/260+8.3,k.oz/260+2.9),trees=Math.round(3+42*clamp((wood-0.55)/0.25,0,1));
  for(let i=0;i<trees;i++){const x=(r()-0.5)*74,z=(r()-0.5)*74,y=Y(x,z)-0.15,s=0.9+r()*0.7,g=pick(GREENS,r);
    if(y>38||r()<0.2){P.box(x,y,z,0.4*s,2*s,0.4*s,0x5e4128);  // a pine
      for(let t=0;t<3;t++)P.box(x,y+(1.4+t*1.7)*s,z,(3-t*0.8)*s,1.9*s,(3-t*0.8)*s,shade(0x3f6e3a,0.9+t*0.08));}
    else{P.box(x,y,z,0.45*s,2.3*s,0.45*s,0x6b4a2f);P.box(x,y+2*s,z,2.6*s,1.9*s,2.6*s,g);P.box(x,y+3.7*s,z,1.7*s,1.3*s,1.7*s,shade(g,1.15));}
    solidUp(k,x,z,0.3*s,0.3*s,y+5.5*s,y);}
  const rocks=1+(r()*4|0)+(terH(k.ox,k.oz)>30?3:0);
  for(let i=0;i<rocks;i++){const x=(r()-0.5)*72,z=(r()-0.5)*72,w=1.2+r()*2.6,d=1.2+r()*2.6,y=Math.min(Y(x-w/2,z-d/2),Y(x+w/2,z-d/2),Y(x-w/2,z+d/2),Y(x+w/2,z+d/2))-0.3,h=0.8+r()*1.6+Y(x,z)-y-0.5;  // (sunk to its lowest corner)
    P.box(x,y,z,w,h,d,shade(0x8d8a80,0.85+r()*0.25));if(r()<0.5)P.box(x+(r()-0.5)*w*0.4,y+h-0.1,z+(r()-0.5)*d*0.4,w*0.6,h*0.45,d*0.6,0x9a978c);
    solidUp(k,x,z,w/2,d/2,y+h+0.3,y);}
  if(trees<12&&r()<0.3){const fx=(r()-0.5)*40,fz=(r()-0.5)*40,n=4+(r()*6|0);  // sheep grazing
    for(let i=0;i<n;i++){const x=fx+(r()-0.5)*16,z=fz+(r()-0.5)*16,y=Y(x,z),ax=r()<0.5,hx=ax?0.75:0,hz=ax?0:0.75,sg=r()<0.5?1:-1;
      P.box(x,y+0.35,z,ax?1.2:0.75,0.7,ax?0.75:1.2,0xece8dc);P.box(x+sg*hx,y+0.6,z+sg*hz,0.35,0.4,0.35,0x2e2a26);
      for(const [a,b] of [[-1,-1],[-1,1],[1,-1],[1,1]])P.box(x+a*(ax?0.4:0.22),y,z+b*(ax?0.22:0.4),0.12,0.38,0.12,0x2e2a26);
      solidUp(k,x,z,ax?0.6:0.38,ax?0.38:0.6,y+1.1,y);}}
  for(let i=0;i<14;i++){const x=(r()-0.5)*74,z=(r()-0.5)*74;P.box(x,Y(x,z)-0.05,z,0.3,0.12,0.3,pick([0xf4f1ea,0xe8b830,0xd96aa0,0xb07ad9],r));}
}
// the hills beyond the loaded blocks: one mesh of 20 m cells out to TER_FAR rings, rebuilt when you move into another
// block (each block's piece is kept), drawn like the skyline as a hazy shape in the fog colour
const TER_FAR=8,_terFarCache=new Map();
const terFarMat=new THREE.ShaderMaterial({
  uniforms:{fogCol:{value:new THREE.Color()},haze:{value:0.6},camP:{value:new THREE.Vector3()}},
  vertexShader:`varying vec3 vW,vN;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform vec3 fogCol,camP;uniform float haze;varying vec3 vW,vN;
void main(){vec3 body=fogCol*vec3(0.56,0.66,0.55)*(0.82+0.2*vN.y+0.08*vN.x+0.05*vN.z);
  float d=distance(vW.xz,camP.xz),hz=clamp(haze+(d-400.0)/1600.0,0.0,0.97);gl_FragColor=vec4(mix(body,fogCol,hz),1.0);}`,
  polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:4});
const terFar=new THREE.Mesh(new THREE.BufferGeometry(),terFarMat);terFar.frustumCulled=false;scene.add(terFar);
function terFarBlock(cx,cz){const key=cx+','+cz;let B=_terFarCache.get(key);if(B!==undefined)return B;
  B=null;if(terBlock(cx,cz)){const N=4,S=CH/N,p=[],n=[];
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const x=cx*CH+i*S,z=cz*CH+j*S;p.push(x,terH(x,z)-0.4,z);n.push(...terNormal(x,z,8));}
    B={p,n};}
  if(_terFarCache.size>6000)_terFarCache.clear();_terFarCache.set(key,B);return B;}
let terFarKey='';
function updateFarTerrain(F){terFar.visible=OPT.skyline&&!player.inside;if(!terFar.visible)return;
  const pcx=Math.floor(F.x/CH),pcz=Math.floor(F.z/CH),key=pcx+','+pcz+','+R;
  if(key!==terFarKey){terFarKey=key;const pos=[],nor=[],idx=[],N=4;
    for(let i=-TER_FAR;i<=TER_FAR;i++)for(let j=-TER_FAR;j<=TER_FAR;j++){if(Math.max(Math.abs(i),Math.abs(j))<=R)continue;  // (the loaded blocks draw their own)
      const B=terFarBlock(pcx+i,pcz+j);if(!B)continue;const b=pos.length/3;pos.push(...B.p);nor.push(...B.n);
      for(let v=0;v<N;v++)for(let u=0;u<N;u++){const a=b+v*(N+1)+u,c=a+N+1;idx.push(a,c,c+1,a,c+1,a+1);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
    g.setIndex(idx);terFar.geometry.dispose();terFar.geometry=g;}
  const u=terFarMat.uniforms;u.fogCol.value.copy(scene.fog.color);u.camP.value.copy(camera.position);u.haze.value=0.45+0.5*rain;}
// the big map's shading: two pixels a block, lit from the north-west, made the first time the map is opened
function terMapImage(){if(TER_IMG||!TER_D)return TER_IMG;const s=2,W=TER_W*s,H=TER_HT*s,cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const g=cv.getContext('2d'),im=g.createImageData(W,H),h=new Float32Array((W+1)*(H+1));
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++)h[j*(W+1)+i]=terH((WRAP_X0+i/s)*CH,(WRAP_Z0+j/s)*CH);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const a=h[j*(W+1)+i],b=h[(j+1)*(W+1)+i+1],m=(a+b)/2;if(m<0.5)continue;
    const sl=clamp((a-b)/(CH/s)*2,-1,1),q=(sl+1)/2,o=(j*W+i)*4;
    im.data[o]=40+215*q;im.data[o+1]=70+180*q;im.data[o+2]=30+195*q;im.data[o+3]=Math.min(255,Math.abs(sl)*150+m*1.4);}
  g.putImageData(im,0,0);return TER_IMG=cv;}

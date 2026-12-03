/* ---------- the mountains: the Northern Range ---------- */
// A high range across the north of Pocket Island, between Kingsford and Hartley: from the River Wend (west) to the
// Ashwater (east), past Hollins and Northwick. MTN_SPINE is its crest: points in blocks with the peaks' height there
// (m) and the range's half width (blocks); the height falls away from the crest (mtnProfile) and ridged noise breaks it
// into peaks and saddles. Two things keep it off what's built: like the hills (js/terrain.js), it only stands on free
// countryside and rises over the first few blocks from anything built (terDist); and it stays well under every flight
// path (MTN_CAP: worked out at boot from the routes the planes fly, the same as their timetables use: 80 m below a
// plane, rising 0.9 m a metre to the side: TER_CAP, js/terrain.js). setupRoads keeps the country roads out of it (mtnNoRoad). It's worked out
// once at boot on a 20 m grid (MTN_H, setupMountains) and terH takes the higher of it and the hills. Snow lies above
// the snow line (terColor), and the whole range is drawn from afar as one hazy mesh (mtnFar), so you see it from
// anywhere in the north.
const MTN_SPINE=[[-47,-112,260,5],[-41,-117,620,8],[-31,-121,540,7],[-19,-123.5,430,6],[-8,-125,330,5],[3,-124.5,240,4.5],
  [13,-123,380,5.5],[23,-123,420,5],[35,-122,470,6],[48,-120,540,7.5],[61,-115,500,7],[72,-112,430,6],[81,-117,330,4.5]];
const MTN_BOX=[-56*CH,-138*CH,94*CH,-98*CH],MTN_STEP=20;  // (x0, z0, x1, z1 in metres: where it can be)
let MTN_H=null,MTN_NX=0,MTN_NZ=0;
// the range's shape before the noise: how high the crest makes it here (0 away from it)
function mtnProfile(x,z){let best=0;
  for(let i=0;i+1<MTN_SPINE.length;i++){const [ax,az,ah,aw]=MTN_SPINE[i],[bx,bz,bh,bw]=MTN_SPINE[i+1];
    const Ax=ax*CH,Az=az*CH,dx=bx*CH-Ax,dz=bz*CH-Az,L2=dx*dx+dz*dz,t=clamp(((x-Ax)*dx+(z-Az)*dz)/L2,0,1);
    const d=Math.hypot(x-Ax-dx*t,z-Az-dz*t),w=(aw+(bw-aw)*t)*CH,u=d/w;if(u>=1.6)continue;
    const f=(1-u*u/2.56)**2,h=(ah+(bh-ah)*t)*f;if(h>best)best=h;}
  return best;}
const _ridge=(x,z)=>1-Math.abs(2*terVN(x,z)-1);
function mtnNoise(x,z){return 0.3+0.5*_ridge(x/650+4.1,z/650-2.7)**1.5+0.3*_ridge(x/260-7.7,z/260+1.3)+0.08*terVN(x/90,z/90);}
// no country road through the range (setupRoads, at boot before the rest of this)
function mtnNoRoad(cx,cz){return mtnProfile((cx+0.5)*CH,(cz+0.5)*CH)>70;}
// the flight paths: every route both ways, as the planes fly them (flightRoute, flyAlt), with the approach down the
// glide path to the runway; returns [x, z, y] points every 60 m
function mtnFlights(){const out=[];
  for(const R of ROUTES)for(const to of [R.a,R.b]){const fr=R.a===to?R.b:R.a,A=REG_BY_ID[fr],q={pu:0,pv:0,rd:A?A.rw.d:[-1,0],dest:to,rt:R};
    if(A)[q.pu,q.pv]=RP(A,600,4430);else{q.pu=900;q.pv=-400;}
    const P=flightRoute(q);q.R=P;q.y0=0;P.yEnd=P.axEnd*PLN.glide;
    for(let s=0;s<=P.len;s+=60){const [u,v]=planePathAt(P,s);out.push([AIR_X+u,AIR_Z+v,flyAlt(q,s)]);}
    const rw=rwOf(to);for(let s=0;s<=P.axEnd;s+=60)out.push([AIR_X+rw.td[0]-rw.d[0]*s,AIR_Z+rw.td[1]-rw.d[1]*s,s*PLN.glide]);}
  // Pocket City's other traffic: in from the east down the glide path onto 27L, out west off 27R
  for(let s=0;s<=7000;s+=60){out.push([AIR_X+PLN.td+s,AIR_Z+RWY.v[1],s*PLN.glide]);out.push([AIR_X+800-s,AIR_Z+RWY.v[0],s*PLN.climb]);}
  return out;}
// at boot (after the terrain's distances): the height grid (terH keeps it under the flight paths)
function setupMountains(){const [X0,Z0,X1,Z1]=MTN_BOX,S=MTN_STEP,NX=MTN_NX=Math.round((X1-X0)/S)+1,NZ=MTN_NZ=Math.round((Z1-Z0)/S)+1;
  const H=MTN_H=new Float32Array(NX*NZ);
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=X0+i*S,z=Z0+j*S,p=mtnProfile(x,z);if(p<=0)continue;
    H[j*NX+i]=p*mtnNoise(x,z);}}
// the range's height at (x, z), before the hills: the grid, rising over the first 4 blocks from anything built
function mtnH(x,z){if(!MTN_H)return 0;const [X0,Z0]=MTN_BOX,gx=(x-X0)/MTN_STEP,gz=(z-Z0)/MTN_STEP,i=Math.floor(gx),j=Math.floor(gz);
  if(i<0||j<0||i+1>=MTN_NX||j+1>=MTN_NZ)return 0;const W=MTN_NX,H=MTN_H,a=H[j*W+i],b=H[j*W+i+1],c=H[(j+1)*W+i],d=H[(j+1)*W+i+1];
  if(a+b+c+d===0)return 0;const u=gx-i,v=gz-j,h=(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v;
  const e=clamp(terDist(x,z)/4,0,1);return h*e*e*(3-2*e);}
// from afar: the whole range as one mesh of 80 m cells, coloured like the near ground and hazy with distance (the
// hills' far-mesh material, js/terrain.js). It's far beyond the camera's reach, so the vertex shader pulls each point
// toward the camera along its line of sight (it stays where it is on the screen) into the last few hundred metres
// before the far plane; nearer than the hills' own far mesh reaches it isn't drawn at all
const mtnFarMat=terFarMat.clone();mtnFarMat.polygonOffsetFactor=3;mtnFarMat.polygonOffsetUnits=6;
const mtnFar=new THREE.Mesh(new THREE.BufferGeometry(),mtnFarMat);mtnFar.frustumCulled=false;scene.add(mtnFar);
function buildMtnFar(){const [X0,Z0,X1,Z1]=MTN_BOX,S=80,NX=Math.round((X1-X0)/S)+1,NZ=Math.round((Z1-Z0)/S)+1,pos=[],nor=[],col=[],idx=[];
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=X0+i*S,z=Z0+j*S,h=terH(x,z),n=terNormal(x,z,30);pos.push(x,h-1.5,z);nor.push(...n);col.push(...terColor(x,z,h,n[1]));}
  for(let j=0;j+1<NZ;j++)for(let i=0;i+1<NX;i++){const a=j*NX+i,c=a+NX;
    if(pos[a*3+1]+pos[(a+1)*3+1]+pos[c*3+1]+pos[(c+1)*3+1]<2)continue;idx.push(a,c,c+1,a,c+1,a+1);}  // (nothing where it's flat)
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('col',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);mtnFar.geometry.dispose();mtnFar.geometry=g;}
// every frame: the same haze as the hills' far mesh, and not over the blocks that mesh covers
function updateMtnFar(){mtnFar.visible=OPT.skyline&&!player.inside&&!!MTN_H;if(mtnFar.visible)terFarUniforms(mtnFarMat,(TER_FAR-0.5)*CH);}

// the rivers' springs (js/river.js: a river's `spring`, in blocks, up the valley head above where it starts): a
// stream tumbles down the slope to the river, white where it's steep. Worked out at boot (setupSprings, after the
// mountains): pieces of ribbon kept by block (MTN_STREAMS), drawn by the block they're in (mtnStreamDraw, from
// makeChunk); mtnStreamDist keeps trees and rocks off it
const MTN_STREAMS=new Map(),MTN_STREAM_LINES=[];
function setupSprings(){
  for(const R of RIVERS){if(!R.spring)continue;const [sx,sz]=[R.spring[0]*CH,R.spring[1]*CH],[ex,ez]=R.C[0],L=Math.hypot(ex-sx,ez-sz),n=Math.ceil(L/2),line=[];
    // a little wander, so it isn't ruler-straight
    const px=-(ez-sz)/L,pz=(ex-sx)/L;
    for(let i=0;i<=n;i++){const t=i/n,w=Math.sin(t*Math.PI)*(9*Math.sin(t*7.3)+5*Math.sin(t*17.1)),x=sx+(ex-sx)*t+px*w,z=sz+(ez-sz)*t+pz*w;line.push([x,z,terH(x,z)+0.2,1.4+2.6*t]);}
    MTN_STREAM_LINES.push(line);
    for(let i=0;i<n;i++){const [x0,z0,y0,w0]=line[i],[x1,z1,y1,w1]=line[i+1],cx=Math.floor((x0+x1)/2/CH),cz=Math.floor((z0+z1)/2/CH),key=cx+','+cz;
      if(!MTN_STREAMS.has(key))MTN_STREAMS.set(key,[]);MTN_STREAMS.get(key).push([x0,z0,y0,w0,x1,z1,y1,w1,Math.abs(y1-y0)/2]);}}}
function mtnStreamDist(x,z){let d=1e9;for(const L of MTN_STREAM_LINES){if(Math.abs(L[0][0]-x)>600&&Math.abs(L[L.length-1][0]-x)>600)continue;
  for(let i=0;i<L.length;i+=2)d=Math.min(d,Math.hypot(L[i][0]-x,L[i][1]-z));}return d;}
function mtnStreamDraw(k,key){const S=MTN_STREAMS.get(key);if(!S)return;const {r}=k,P=k.T;
  for(const [x0,z0,y0,w0,x1,z1,y1,w1,sl] of S){const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz)||1,px=-dz/l,pz=dx/l,o=0.45;
    const foam=clamp((sl-0.12)/0.4,0,1),c=Math.round(0x5a+(0xe6-0x5a)*foam)*65536+Math.round(0x8c+(0xf0-0x8c)*foam)*256+Math.round(0xb4+(0xf6-0xb4)*foam);
    P.quad([[x0+px*w0-k.ox,y0+o,z0+pz*w0-k.oz],[x1+px*w1-k.ox,y1+o,z1+pz*w1-k.oz],[x1-px*w1-k.ox,y1+o,z1-pz*w1-k.oz],[x0-px*w0-k.ox,y0+o,z0-pz*w0-k.oz]],[0,1,0],c);
    if(foam>0.5&&r()<0.25){const t=r(),x=x0+dx*t-k.ox+px*(w0+0.4)*(r()<0.5?1:-1),z=z0+dz*t-k.oz+pz*(w0+0.4)*(r()<0.5?1:-1);P.box(x,y0+(y1-y0)*t-0.2,z,0.9,0.7,0.9,0x7d7a72);}}}

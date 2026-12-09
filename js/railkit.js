/* ---------- drawing kit for lines along the ground (track, strips, oriented boxes) and a few shared pieces ---------- */
import * as THREE from 'three';
import {HAIRS,PANTS,SHIRTS,SKINS,clamp,pick} from './util.js';
import {scene} from './renderer.js';
import {slopeQuad,upQuad} from './lanes.js';
import {makePerson,sitPose} from './people.js';
// Once part of the old railway (js/rail.js); the highways, rivers, castle and the new main lines draw with it.
// A line is a list of local points [x, z, y] (y: the top of the bed under the track: the viaduct's deck, or the
// ground); lineNormals gives the unit sideways direction at each point. own(i) (optional) picks which segments this
// block draws, when a line runs through several blocks.
function lineNormals(C){return C.map((p,i)=>{const a=C[Math.max(0,i-1)],b=C[Math.min(C.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return [-dz/l,dx/l];});}
const offsetLine=(C,N,o)=>C.map((p,i)=>[p[0]+N[i][0]*o,p[1]+N[i][1]*o,p[2]]);
// a vertical face along the bottom edge a-b (heights a: ya0-ya1, b: yb0-yb1), facing n (wound like GB.box's sides)
function sideQuad(P,a,b,ya0,ya1,yb0,yb1,n,col){
  if((b[0]-a[0])*n[1]-(b[1]-a[1])*n[0]<0){[a,b]=[b,a];[ya0,yb0]=[yb0,ya0];[ya1,yb1]=[yb1,ya1];}
  P.quad([[a[0],ya0,a[1]],[b[0],yb0,b[1]],[b[0],yb1,b[1]],[a[0],ya1,a[1]]],[n[0],0,n[1]],col);}
// a strip along the line from offset o0 to o1 across (o0 < o1), from lo(y) up to hi(y): its top and both sides,
// and its underside if under(y) says so
function lineStrip(P,C,N,o0,o1,lo,hi,col,own,under){
  const f0=typeof o0==='function'?o0:()=>o0,f1=typeof o1==='function'?o1:()=>o1,at=(i,o)=>[C[i][0]+N[i][0]*o,C[i][1]+N[i][1]*o];  // (an offset may be a function of the point: a strip that widens)
  for(let i=0;i<C.length-1;i++){if(own&&!own(i))continue;
    const a0=at(i,f0(i)),a1=at(i,f1(i)),b0=at(i+1,f0(i+1)),b1=at(i+1,f1(i+1)),ya=C[i][2],yb=C[i+1][2],n=N[i],la=lo(ya),lb=lo(yb),ha=hi(ya),hb=hi(yb);
    if(ha-la<0.01&&hb-lb<0.01)continue;
    slopeQuad(P,[[a0[0],ha,a0[1]],[a1[0],ha,a1[1]],[b1[0],hb,b1[1]],[b0[0],hb,b0[1]]],col);
    sideQuad(P,a0,b0,la,ha,lb,hb,[-n[0],-n[1]],col);sideQuad(P,a1,b1,la,ha,lb,hb,n,col);
    if(under&&under(ya)){let q=[a0,a1,b1,b0],ar=0;for(let j=0;j<4;j++){const p=q[j],o=q[(j+1)%4];ar+=p[0]*o[1]-o[0]*p[1];}if(ar<0)q=q.reverse();
      P.quad(q.map(([x,z],j)=>[x,j===0||j===1?la:lb,z]),[0,-1,0],0x8a867d);}}}
// an oriented box (sleepers, crossheads): centre (x,z), tx,tz along the line, half-length u along, half-width w across
function oBox(P,x,z,tx,tz,u,w,y0,y1,col){const c=(a,b)=>[x+tx*a-tz*b,z+tz*a+tx*b],q=[c(-u,-w),c(u,-w),c(u,w),c(-u,w)];
  upQuad(P,q[0],q[1],q[2],q[3],y1,col);
  for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],mx=(a[0]+b[0])/2-x,mz=(a[1]+b[1])/2-z,ml=Math.hypot(mx,mz)||1;sideQuad(P,a,b,y0,y1,y0,y1,[mx/ml,mz/ml],col);}}
// call f(x, z, y, tx, tz) every `step` metres along the line, starting `first` metres in
function alongLine(C,step,first,f,own){let arc=0,next=first;
  for(let i=0;i<C.length-1;i++){const [x0,z0,y0]=C[i],[x1,z1,y1]=C[i+1],l=Math.hypot(x1-x0,z1-z0)||1e-6,tx=(x1-x0)/l,tz=(z1-z0)/l;
    while(next<arc+l){const f2=(next-arc)/l;if(!own||own(i))f(x0+(x1-x0)*f2,z0+(z1-z0)*f2,y0+(y1-y0)*f2,tx,tz);next+=step;}arc+=l;}}
// one track: ballast, sleepers every 1.6 m and two rails (rail tops 0.37 above the bed)
function drawTrack(P,C,own){const N=lineNormals(C);
  lineStrip(P,C,N,-1.5,1.5,y=>y,y=>y+0.15,0x6b655c,own);
  alongLine(C,1.6,0.8,(x,z,y,tx,tz)=>oBox(P,x,z,tx,tz,0.13,1.2,y+0.15,y+0.23,0x5a4a3a),own);
  for(const g of [-0.72,0.72])lineStrip(P,C,N,g-0.04,g+0.04,y=>y+0.23,y=>y+0.37,0x9aa1aa,own);}
const easeRamp=t=>{const e=0.15;t=clamp(t,0,1);return t<e?t*t/(2*e*(1-e)):t>1-e?1-(1-t)*(1-t)/(2*e*(1-e)):(t-e/2)/(1-e);};  // (0..1, eased in and out, straight in the middle)
// faint glass for vehicle windows seen from inside (the bus, the ships)
const glassMat=new THREE.MeshBasicMaterial({color:0xbfe3ff,transparent:true,opacity:0.12,depthWrite:false});
// a person sitting in a seat (car coordinates), legs forward, facing -z
function seatedPerson(x,z,r){const p=makePerson(pick(SHIRTS,r),pick(PANTS,r),pick(SKINS,r),pick(HAIRS,r));scene.remove(p.g);
  p.g.position.set(x,1.52-0.82,z+0.02);sitPose(p);return p.g;}
// A rounded rail carriage body (the trains' and metro cars'): the cross-section `prof` (its right half, [x, y] from the
// bottom edge up the side and over the roof to the middle) swept along z from z0 to z1, its corners rounded off at
// each end. o.nose {len, sy, p}: a cab at the z0 end instead, narrowing to nothing in plan (a superellipse: p 2 round,
// higher blunter) and dropping (to sy of the height above the bottom, a sloping front) over len metres. col(x, y, t): the colour of the
// part of the section round (x, y) (t: 0 at the nose's tip to 1 where it's full size; 1 along the body), or
// [builder, colour] to put it on another builder (glass on the lit one); o.end(e): each end's flat cap (e -1 at z0).
// Returns pt(x, y, t) placing a point of the section (or round it) on the body: lamps on a nose.
// railNose(N, t): the share of the width and height a nose has at t (0 its tip, 1 full size)
const railNose=(N,t)=>[Math.pow(1-Math.pow(1-t,N.p||2),1/(N.p||2)),N.sy+(1-N.sy)*(1-(1-t)*(1-t))];
function railShell(B,prof,z0,z1,col,o={}){
  const yb=prof[0][1],R=[...prof.map(([x,y])=>[-x,y]),...prof.slice(0,-1).reverse()],nR=R.length,N=o.nose;
  const S=[],add=(z,sx,sy,t)=>S.push({z,sx,sy,t});
  if(N){const n=16;for(let k=0;k<=n;k++){const u=k/n,t=u*u,[sx,sy]=railNose(N,t);add(z0+N.len*t,Math.max(sx,0.002),sy,t);}}
  else for(const [d,s] of [[0,0.965],[0.15,0.99],[0.35,1]])add(z0+d,s,1-(1-s)*0.5,1);
  for(const [d,s] of [[0.35,1],[0.15,0.99],[0,0.965]])add(z1-d,s,1-(1-s)*0.5,1);
  const P=S.map(s=>R.map(([x,y])=>[x*s.sx,yb+(y-yb)*s.sy,s.z])),ni=S.length,nj=nR;
  const at=(i,j)=>P[clamp(i,0,ni-1)][clamp(j,0,nj-1)],Nm=[];
  for(let i=0;i<ni;i++){Nm.push([]);for(let j=0;j<nj;j++){const a=at(i+1,j),b=at(i-1,j),c=at(i,j+1),d=at(i,j-1);
    const ux=a[0]-b[0],uy=a[1]-b[1],uz=a[2]-b[2],vx=c[0]-d[0],vy=c[1]-d[1],vz=c[2]-d[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;Nm[i].push([nx/l,ny/l,nz/l]);}}
  // (the ring runs up the left side and down the right, so this cross product points outward: checked on the right side)
  const fl=Nm[1][nj-2][0]<0?-1:1,G=new Map();
  for(let i=0;i<ni-1;i++)for(let j=0;j<nj-1;j++){const [x0,y0]=R[j],[x1,y1]=R[j+1],c=col(Math.abs(x0+x1)/2,(y0+y1)/2,(S[i].t+S[i+1].t)/2);
    const [b,cl]=Array.isArray(c)?c:[B,c],key=(b===B?'B':'L')+cl;let g=G.get(key);if(!g)G.set(key,g={b,cl,V:[],I:[]});
    const v0=g.V.length/7;for(const [ii,jj] of [[i,j],[i+1,j],[i+1,j+1],[i,j+1]]){const p=P[ii][jj],n=Nm[ii][jj];g.V.push(p[0],p[1],p[2],n[0]*fl,n[1]*fl,n[2]*fl,1);}
    fl>0?g.I.push(v0,v0+1,v0+2,v0,v0+2,v0+3):g.I.push(v0,v0+2,v0+1,v0,v0+3,v0+2);}
  for(const g of G.values())g.b._emit(g.V,g.I,g.cl);
  // the ends: a fan from the middle, facing out along z
  for(const [i,e] of [[0,-1],[ni-1,1]]){const p=P[i],V=[0,(p[0][1]+p[nj>>1][1])/2,S[i].z,0,0,e,1],I=[];
    for(const q of p)V.push(q[0],q[1],q[2],0,0,e,1);
    for(let j=1;j<nj;j++)e>0?I.push(0,j+1,j):I.push(0,j,j+1);
    B._emit(V,I,o.end?o.end(e):col(0,yb,i?1:S[0].t));}
  return (x,y,t)=>{const [sx,sy]=railNose(N,t);return [x*sx,yb+(y-yb)*sy,z0+N.len*t];};}
export {lineNormals,offsetLine,sideQuad,lineStrip,oBox,alongLine,drawTrack,easeRamp,glassMat,seatedPerson,railNose,
  railShell};

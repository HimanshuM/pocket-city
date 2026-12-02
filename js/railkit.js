/* ---------- drawing kit for lines along the ground (track, strips, oriented boxes) and a few shared pieces ---------- */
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
  p.g.position.set(x,1.52-0.82,z+0.02);p.legL.rotation.x=p.legR.rotation.x=1.45;p.armL.rotation.x=p.armR.rotation.x=0.35;return p.g;}

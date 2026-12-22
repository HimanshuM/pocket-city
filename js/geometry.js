/* ---------- geometry builder: many boxes -> one mesh ---------- */
import * as THREE from 'three';
import {clamp} from './util.js';
import {FACADES} from './textures.js';
import {aoRect} from './index.js';  // (files loaded later: index.js runs every module in order)
// trees sway in the wind (js/clouds.js, propMat): the curved shapes made while swayed(y0, h, amt, f) runs carry how far
// each point may move in uv.x (-10 - amt at the top, growing as height^1.5 from nothing at y0 to h above it), which the
// props' shader reads. amt: metres at the top in a breeze. Blobs and cones made meanwhile are a tree's crown (uv.y 0.3)
let GB_SWAY=null;
function swayed(y0,h,amt,f){GB_SWAY=[y0,h,amt];try{f();}finally{GB_SWAY=null;}}
class GB{
  constructor(){this.p=[];this.n=[];this.uv=[];this.c=[];this.i=[];}
  // wall: falsy = plain box; true or a FACADES name ('glass', 'brick', ...) = textured building walls. A builder with
  // glossOf (a colour -> how shiny, 0..1) puts that in an untextured face's uv.x instead (car bodies: carMat)
  // (gl: another builder that takes every part in the colour glCol instead: a car's glass, so it can be see-through)
  box(x,y,z,sx,sy,sz,col,wall){
    if(this.gl&&col===this.glCol)return this.gl.box(x,y,z,sx,sy,sz,col,wall);
    if(this.keep&&!this.keep(x-sx/2,z-sz/2,x+sx/2,z+sz/2,y+sy))return;  // (kept out from under the metro: js/metro.js)
    if(this.minSize&&Math.max(sx,sy,sz)<this.minSize)return;  // (a low-detail model leaves out the small parts)
    if(this.ao&&y<=0.45&&y+sy>=0.7)aoRect(this.ao,x-sx/2,z-sz/2,x+sx/2,z+sz/2,y+sy);  // (standing on the ground: its footprint darkens the ground round it, js/contact.js)
    const fo=wall?Math.max(0,FACADES.indexOf(wall))*64:0,hx=sx/2,hz=sz/2,y0=y,y1=y+sy,cr=((col>>16)&255)/255,cg=((col>>8)&255)/255,cb=(col&255)/255;
    const F=[[1,0,0,[[x+hx,y0,z+hz],[x+hx,y0,z-hz],[x+hx,y1,z-hz],[x+hx,y1,z+hz]],sz],
      [-1,0,0,[[x-hx,y0,z-hz],[x-hx,y0,z+hz],[x-hx,y1,z+hz],[x-hx,y1,z-hz]],sz],
      [0,0,1,[[x-hx,y0,z+hz],[x+hx,y0,z+hz],[x+hx,y1,z+hz],[x-hx,y1,z+hz]],sx],
      [0,0,-1,[[x+hx,y0,z-hz],[x-hx,y0,z-hz],[x-hx,y1,z-hz],[x+hx,y1,z-hz]],sx],
      [0,1,0,[[x-hx,y1,z+hz],[x+hx,y1,z+hz],[x+hx,y1,z-hz],[x-hx,y1,z-hz]],0]];
    for(const [nx,ny,nz,q,w] of F){
      const b=this.p.length/3;
      for(let v=0;v<4;v++){this.p.push(...q[v]);this.n.push(nx,ny,nz);this.c.push(cr,cg,cb);
        if(wall&&w)this.uv.push(fo+((v===1||v===2)?w/16:0),(v>=2)?sy/14:0);else this.uv.push(this.glossOf?this.glossOf(col):fo+0.02,this.uvy??0.48);}
      this.i.push(b,b+1,b+2,b,b+2,b+3);
    }
  }
  // one flat untextured face; v = 4 corners, counter-clockwise when seen from outside
  quad(v,n,col){
    if(this.gl&&col===this.glCol)return this.gl.quad(v,n,col);
    const b=this.p.length/3,cr=((col>>16)&255)/255,cg=((col>>8)&255)/255,cb=(col&255)/255;
    const u=this.glossOf?this.glossOf(col):0.02;for(const q of v){this.p.push(...q);this.n.push(...n);this.c.push(cr,cg,cb);this.uv.push(u,this.uvy??0.48);}
    this.i.push(b,b+1,b+2,b,b+2,b+3);
  }
  // a flat face with a picture from the car atlas (CAR_ATLAS in js/carparts.js): 4 corners P, normal n, tint col, and
  // the atlas's [u, v] at each corner (carMat reads uv.x >= 2 as atlas u + 2)
  tquad(P,n,col,T){const b=this.p.length/3,cr=((col>>16)&255)/255,cg=((col>>8)&255)/255,cb=(col&255)/255;
    for(let k=0;k<4;k++){this.p.push(...P[k]);this.n.push(...n);this.c.push(cr,cg,cb);this.uv.push(2+T[k][0],T[k][1]);}
    this.i.push(b,b+1,b+2,b,b+2,b+3);}
  // gable roof (a triangular prism). Like box, y is the bottom. The ridge runs along x if alongX, else along z.
  // The two triangular ends use gcol (e.g. the wall colour).
  roof(x,y,z,sx,sy,sz,col,alongX,gcol=col){
    if(this.keep&&!this.keep(x-sx/2,z-sz/2,x+sx/2,z+sz/2,y+sy,true))return;
    const hl=(alongX?sx:sz)/2,hw=(alongX?sz:sx)/2,y1=y+sy,L=Math.hypot(hw,sy),a=hw/L,b=sy/L;
    const P=(u,yy,w)=>alongX?[x+u,yy,z+w]:[x+w,yy,z-u],N=(u,yy,w)=>alongX?[u,yy,w]:[w,yy,-u];
    this.quad([P(-hl,y,hw),P(hl,y,hw),P(hl,y1,0),P(-hl,y1,0)],N(0,a,b),col);
    this.quad([P(hl,y,-hw),P(-hl,y,-hw),P(-hl,y1,0),P(hl,y1,0)],N(0,a,-b),col);
    this.quad([P(hl,y,hw),P(hl,y,-hw),P(hl,y1,0),P(hl,y1,0)],N(1,0,0),gcol);
    this.quad([P(-hl,y,-hw),P(-hl,y,hw),P(-hl,y1,0),P(-hl,y1,0)],N(-1,0,0),gcol);
  }
  /* curved shapes. Each makes its vertices as [x, y, z, nx, ny, nz, shade] (shade multiplies the colour, so a shape can
     be darker underneath), then _emit adds them: turned by xf if a kit has set one (turnKit in js/coast.js: xf turns a
     point or a direction about the block's middle), and skipped if keep says no (the metro: js/metro.js) or, with
     minSize set, if it's smaller than that every way (a low-detail car: carGeo). */
  _emit(V,I,col,vol){
    if(this.gl&&col===this.glCol)return this.gl._emit(V,I,col,vol);
    const xf=this.xf;
    if(xf)for(let i=0;i<V.length;i+=7){const [a,b]=xf(V[i],V[i+2]),[na,nb]=xf(V[i+3],V[i+5]);V[i]=a;V[i+2]=b;V[i+3]=na;V[i+5]=nb;}
    if(this.keep||this.minSize){let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9,y0=1e9,y1=-1e9;
      for(let i=0;i<V.length;i+=7){x0=Math.min(x0,V[i]);x1=Math.max(x1,V[i]);z0=Math.min(z0,V[i+2]);z1=Math.max(z1,V[i+2]);y0=Math.min(y0,V[i+1]);y1=Math.max(y1,V[i+1]);}
      if(this.keep&&!this.keep(x0,z0,x1,z1,y1))return;
      if(this.minSize&&Math.max(x1-x0,y1-y0,z1-z0)<this.minSize)return;}
    const b=this.p.length/3,cr=((col>>16)&255)/255,cg=((col>>8)&255)/255,cb=(col&255)/255,u=this.glossOf?this.glossOf(col):0.02,sw=GB_SWAY;
    for(let i=0;i<V.length;i+=7){const s=V[i+6];this.p.push(V[i],V[i+1],V[i+2]);this.n.push(V[i+3],V[i+4],V[i+5]);
      this.c.push(Math.min(1,cr*s),Math.min(1,cg*s),Math.min(1,cb*s));this.uv.push(sw?-10-sw[2]*Math.pow(clamp((V[i+1]-sw[0])/sw[1],0,1),1.5):u,sw&&vol?0.3:this.uvy??0.48);}  // (0.3: a tree's crown, which gets leaves: folDetail in js/surface.js)
    for(const j of I)this.i.push(b+j);
  }
  // a tapered tube from point (ax, ay, az) (radius r0) to (bx, by, bz) (radius r1; 0 for a cone), n sides, smooth.
  // o: {top: false (no cap at b), bot: true (a cap at a, facing out), s0, s1 (shade at each end), twoSided}
  tube(ax,ay,az,bx,by,bz,r0,r1,col,n=6,o={}){
    let dx=bx-ax,dy=by-ay,dz=bz-az;const L=Math.hypot(dx,dy,dz)||1;dx/=L;dy/=L;dz/=L;
    // two directions across the axis: u (horizontal where it can be) and w = d x u
    let ux=-dz,uz=dx,ul=Math.hypot(ux,uz);if(ul<1e-6){ux=1;uz=0;ul=1;}ux/=ul;uz/=ul;
    const wx=dy*uz,wy=dz*ux-dx*uz,wz=-dy*ux,sl=(r0-r1)/L,s0=o.s0??1,s1=o.s1??1,V=[],I=[];
    for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,c=Math.cos(a),s=Math.sin(a),rx=ux*c+wx*s,ry=wy*s,rz=uz*c+wz*s;
      let nx=rx+dx*sl,ny=ry+dy*sl,nz=rz+dz*sl;const nl=Math.hypot(nx,ny,nz);nx/=nl;ny/=nl;nz/=nl;
      V.push(ax+rx*r0,ay+ry*r0,az+rz*r0,nx,ny,nz,s0,bx+rx*r1,by+ry*r1,bz+rz*r1,nx,ny,nz,s1);}
    for(let j=0;j<n;j++){const q=j*2;I.push(q,q+2,q+3);if(r1>0)I.push(q,q+3,q+1);if(o.twoSided){I.push(q,q+3,q+2);if(r1>0)I.push(q,q+1,q+3);}}  // (a cone: one triangle a side)
    // (a two-sided tube's inside shares the outside's normals: fine for thin things like a willow's curtain)
    const cap=(cx,cy,cz,r,f,s)=>{const b=V.length/7;V.push(cx,cy,cz,dx*f,dy*f,dz*f,s);
      for(let j=0;j<n;j++){const a=j/n*Math.PI*2,c=Math.cos(a),si=Math.sin(a);V.push(cx+(ux*c+wx*si)*r,cy+wy*si*r,cz+(uz*c+wz*si)*r,dx*f,dy*f,dz*f,s);}
      for(let j=0;j<n;j++){const p=b+1+j,q=b+1+(j+1)%n;f>0?I.push(b,p,q):I.push(b,q,p);}};
    if(r1>0&&o.top!==false)cap(bx,by,bz,r1,1,s1);
    if(o.bot)cap(ax,ay,az,r0,-1,s0);
    this._emit(V,I,col,r1===0);  // (a cone inside swayed: a pine's crown)
  }
  // an upright cone (a cylinder if r1 = r0), like box: y is the bottom
  cyl(x,y,z,r0,h,col,n=6,r1=r0,o){
    if(this.ao&&y<=0.45&&y+h>=0.7){const [a,b]=this.xf?this.xf(x,z):[x,z],q=r0*0.9;aoRect(this.ao,a-q,b-q,a+q,b+q,y+h);}  // (a trunk or post on the ground: js/contact.js)
    this.tube(x,y,z,x,y+h,z,r0,r1,col,n,o);}
  // a smooth blob (an ellipsoid; o.n > 2: squarer) sx x sy x sz, y its bottom, like box. o: {seg: sides (8), rings (5), lump: how
  // uneven its surface is (0..0.3, made from its position, so it's the same every time), dark: shade at the bottom}
  blob(x,y,z,sx,sy,sz,col,o={}){
    const n=o.seg||8,m=o.rings||5,lump=o.lump||0,dk=o.dark??0.75,rx=sx/2,ry=sy/2,rz=sz/2,cy=y+ry,V=[],I=[],e=o.n||2;  // (o.n: squarer above 2)
    const h0=Math.sin(x*12.9898+z*78.233+y*3.7)*43758.5453,pw=v=>Math.sign(v)*Math.pow(Math.abs(v),2/e),gr=v=>Math.sign(v)*Math.pow(Math.abs(v),e-1);
    const bump=(i,j)=>i===0||i===m?1:1+lump*(Math.sin(h0+i*7.1+(j%n)*3.3)*0.5+Math.sin(h0*1.7+i*2.3+(j%n)*5.9)*0.5);
    for(let i=0;i<=m;i++){const t=i/m*Math.PI,sy_=pw(Math.cos(t)),sr=pw(Math.sin(t));
      for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,c=pw(Math.cos(a)),s=pw(Math.sin(a)),k=bump(i,j);
        let nx=gr(sr*c)/rx,ny=gr(sy_)/ry,nz=gr(sr*s)/rz;const nl=Math.hypot(nx,ny,nz)||1;
        V.push(x+sr*c*rx*k,cy+sy_*ry*k,z+sr*s*rz*k,nx/nl,ny/nl,nz/nl,dk+(1-dk)*(sy_+1)/2*1.15);}}
    for(let i=0;i<m;i++)for(let j=0;j<n;j++){const a=i*(n+1)+j,b=a+n+1;
      if(i>0)I.push(a,a+1,b);if(i<m-1)I.push(a+1,b+1,b);}
    this._emit(V,I,col,true);
  }
  // a leaf-shaped strip, seen from both sides, along a list of points [x, y, z] with a width at each (w), folded up
  // along its middle by fold x its width (a palm frond: points curving out and down)
  leaf(pts,w,col,fold=0.15,o={}){
    const V=[],I=[],n=pts.length,s0=o.s0??1,s1=o.s1??1;
    for(let i=0;i<n;i++){const p=pts[i],q=pts[Math.min(n-1,i+1)],pp=pts[Math.max(0,i-1)];
      let tx=q[0]-pp[0],ty=q[1]-pp[1],tz=q[2]-pp[2];const tl=Math.hypot(tx,ty,tz)||1;tx/=tl;ty/=tl;tz/=tl;
      let sx=-tz,sz=tx;const sl=Math.hypot(sx,sz)||1;sx/=sl;sz/=sl;  // (across: level)
      const nx=-sz*ty,ny=sz*tx-sx*tz,nz=sx*ty;  // (up from the strip: across x along)
      const nl=Math.hypot(nx,ny,nz)||1,hw=w[i]/2,f=fold*w[i],sh=s0+(s1-s0)*i/(n-1);
      V.push(p[0]-sx*hw,p[1],p[2]-sz*hw,nx/nl,ny/nl,nz/nl,sh,p[0],p[1]+f,p[2],nx/nl,ny/nl,nz/nl,sh*1.08,p[0]+sx*hw,p[1],p[2]+sz*hw,nx/nl,ny/nl,nz/nl,sh);}
    const top=V.length/7;
    for(let i=0;i<top;i++){const k=i*7;V.push(V[k],V[k+1],V[k+2],-V[k+3],-V[k+4],-V[k+5],V[k+6]*0.8);}
    for(let i=0;i<n-1;i++){const a=i*3,b=a+3;
      for(const [p,q] of [[0,1],[1,2]]){I.push(a+p,b+q,b+p,a+p,a+q,b+q);I.push(top+a+p,top+b+p,top+b+q,top+a+p,top+b+q,top+a+q);}}
    this._emit(V,I,col);
  }
  /* a smooth body lofted along z through cross-sections [z, yBottom, yTop, halfWidth, tumble?] (z rising; a car's
     nose is its first section). Each section is a rounded rectangle (a superellipse: o.nT how square its top half is,
     o.nB its bottom half; higher = squarer), narrowing toward the top by tumble (o.tumble if the section has none: 1
     = straight sides, 0.8 = the top 80% as wide). The two ends are closed flat (make the end sections small for a
     rounded nose). o.seg: points round a section (16), o.x: its middle across, o.dark: shade of its bottom half */
  loft(secs,col,o={}){
    const N=o.seg||16,nT=o.nT||4,nB=o.nB||8,X=o.x||0,dk=o.dark??0.85,V=[],I=[],K=secs.length;
    const pw=(v,n)=>Math.sign(v)*Math.pow(Math.abs(v),2/n);
    for(const [z,y0,y1,w,t=o.tumble??1] of secs){const yc=(y0+y1)/2,h=(y1-y0)/2;
      for(let i=0;i<N;i++){const a=i/N*Math.PI*2,c=Math.cos(a),s=Math.sin(a),up=s>0;
        V.push(X+w*pw(c,up?nT:nB)*(up?1-(1-t)*(o.lt?pw(s,nT):s):1),yc+h*pw(s,up?nT:nB),z,0,0,0,up?1:dk+(1-dk)*(1+s));}}
    // round each section; then the ends: a fan from the middle (its own vertices, so the edge stays crisp)
    for(let k=0;k<K-1;k++)for(let i=0;i<N;i++){
      if(o.skipFace?.(k,i,N))continue;
      const a=k*N+i,b=k*N+(i+1)%N;I.push(a,b,b+N,a,b+N,a+N);
    }
    for(const [k,f] of [[0,-1],[K-1,1]]){const b=V.length/7,[z,y0,y1]=secs[k];
      V.push(X,(y0+y1)/2,z,0,0,0,1);for(let i=0;i<N;i++){const q=(k*N+i)*7;V.push(V[q],V[q+1],V[q+2],0,0,0,V[q+6]);}
      for(let i=0;i<N;i++){const p=b+1+i,q=b+1+(i+1)%N;f>0?I.push(b,p,q):I.push(b,q,p);}}
    // smooth normals: each vertex gets the sum of the faces round it (the ends' vertices are separate, so flat)
    for(let t=0;t<I.length;t+=3){const [a,b,c]=[I[t]*7,I[t+1]*7,I[t+2]*7];
      const ux=V[b]-V[a],uy=V[b+1]-V[a+1],uz=V[b+2]-V[a+2],vx=V[c]-V[a],vy=V[c+1]-V[a+1],vz=V[c+2]-V[a+2];
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;for(const q of [a,b,c]){V[q+3]+=nx;V[q+4]+=ny;V[q+5]+=nz;}}
    for(let q=0;q<V.length;q+=7){const l=Math.hypot(V[q+3],V[q+4],V[q+5])||1;V[q+3]/=l;V[q+4]/=l;V[q+5]/=l;}
    this._emit(V,I,col);
  }
  // copy a whole model (an indexed BufferGeometry with vertex colours, facing -z) into this builder: turned to heading
  // h (as rotation.y) and moved to (x, y, z), through xf and keep like the other shapes (a car baked into scenery)
  geo(g,x,y,z,h=0){
    const P=g.attributes.position.array,N=g.attributes.normal.array,C=g.attributes.color.array,c=Math.cos(h),s=Math.sin(h),xf=this.xf,V=[];
    for(let i=0;i<P.length;i+=3){let px=x+P[i]*c+P[i+2]*s,pz=z-P[i]*s+P[i+2]*c,nx=N[i]*c+N[i+2]*s,nz=-N[i]*s+N[i+2]*c;
      if(xf){[px,pz]=xf(px,pz);[nx,nz]=xf(nx,nz);}V.push(px,y+P[i+1],pz,nx,N[i+1],nz);}
    if(this.keep){let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9,y1=-1e9;
      for(let i=0;i<V.length;i+=6){x0=Math.min(x0,V[i]);x1=Math.max(x1,V[i]);z0=Math.min(z0,V[i+2]);z1=Math.max(z1,V[i+2]);y1=Math.max(y1,V[i+1]);}
      if(!this.keep(x0,z0,x1,z1,y1))return;}
    const b=this.p.length/3;
    for(let i=0,j=0;i<V.length;i+=6,j+=3){this.p.push(V[i],V[i+1],V[i+2]);this.n.push(V[i+3],V[i+4],V[i+5]);this.c.push(C[j],C[j+1],C[j+2]);this.uv.push(this.geoU??0.02,this.geoU!=null?this.uvy??0.48:0.47);}  // (0.47, not a shape's own 0.48: a copied model gets no surface detail, js/surface.js)  // (geoU: a car's cabin marks its driver as inside, js/carparts.js)
    for(const i of g.index.array)this.i.push(b+i);
  }
  build(){const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    g.setIndex(this.i);g.computeBoundingSphere();return g;}
}
export {GB_SWAY,swayed,GB};

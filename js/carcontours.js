/* Near-car bodywork. Build the cutouts in the shared body once, so the
   wheel openings also appear in reflections, shadows and dented copies. */
import {clamp} from './util.js';
import {CHROME,TRIM,carBar,carSideAt,carTopY,carW,facet,secAt,v3} from './index.js';

const archSteps=24;

// Record the painted shell separately from the floor, glass and fittings.
// The pickup's box sides need the same openings as the lofted wings.
function skinPanel(B,build){
  const first=B.i.length;
  build();
  if(B.panels)B.panels.push([first,B.i.length]);
}

// Split a triangle against the upright sides and the elliptical crown of
// a wheel opening. Keep each outside piece and discard the inside polygon.
// Interpolate the original normals and colour so the cuts leave no shading seams.
function cutArch(B,indices,side,zc,inset,hub,r,h){
  const {p}=B,out=[];
  const planes=[[0,0,1,-zc-r],[0,0,-1,zc-r],[-side,0,0,inset]];
  // Clip the crown first to avoid long slivers at grazing angles.
  for(let i=0;i<archSteps;i++){
    const j=archSteps/2+(i%2?-(i+1)/2:i/2);
    const a=Math.PI*(j+.5)/archSteps,y=Math.sin(a)/h,z=Math.cos(a)/r;
    planes.push([0,y,z,-y*hub-z*zc-Math.cos(Math.PI/(2*archSteps))]);
  }
  function crossing(a,b,t){
    const i=p.length/3;
    for(const data of [p,B.n,B.c,B.uv]){
      const n=data===B.uv?2:3;
      for(let k=0;k<n;k++)data.push(data[n*a+k]*(1-t)+data[n*b+k]*t);
    }
    return i;
  }
  const emit=poly=>{
    for(let j=2;j<poly.length;j++)out.push(poly[0],poly[j-1],poly[j]);
  };
  for(let k=0;k<indices.length;k+=3){
    const a=indices[k],b=indices[k+1],c=indices[k+2];
    const x=3*a,y=3*b,z=3*c;
    if(Math.max(side*p[x],side*p[y],side*p[z])<=inset||
       Math.min(p[x+1],p[y+1],p[z+1])>=hub+h||
       Math.max(p[x+2],p[y+2],p[z+2])<=zc-r||Math.min(p[x+2],p[y+2],p[z+2])>=zc+r){
      out.push(a,b,c);continue;
    }
    // Reject the whole triangle before splitting along any other edge.
    if(planes.some(([nx,ny,nz,d])=>{
      const outside=i=>nx*p[i]+ny*p[i+1]+nz*p[i+2]+d>=0;
      return outside(x)&&outside(y)&&outside(z);
    })){out.push(a,b,c);continue;}
    let poly=[a,b,c];
    for(const [nx,ny,nz,d] of planes){
      const dist=i=>nx*p[3*i]+ny*p[3*i+1]+nz*p[3*i+2]+d;
      if(poly.every(i=>dist(i)<=0))continue;
      if(poly.every(i=>dist(i)>=0)){emit(poly);break;}
      const inside=[],outside=[];
      let prev=poly.at(-1),u=dist(prev);
      for(const i of poly){
        const v=dist(i);
        if(u*v<0){
          const j=crossing(prev,i,u/(u-v));
          inside.push(j);outside.push(j);
        }
        if(v<=0)inside.push(i);
        if(v>=0)outside.push(i);
        prev=i;u=v;
      }
      emit(outside);
      poly=inside;
      if(poly.length<3)break;
    }
  }
  return out;
}

// Sweep a profile along a path. Share normals across the curved surface
// while allowing separate profiles on either side of a hard edge.
function sweep(B,rows,col,outward){
  const V=[],I=[],width=rows[0].length;
  for(let i=0;i<rows.length;i++){
    const row=rows[i],prev=rows[Math.max(0,i-1)],next=rows[Math.min(rows.length-1,i+1)];
    for(let j=0;j<width;j++){
      const along=v3.sub(next[j],prev[j]),across=v3.sub(row[Math.min(j+1,width-1)],row[Math.max(j-1,0)]);
      const normal=v3.norm(v3.cross(along,across));
      V.push(...row[j],...v3.mul(normal,outward),1);
      if(!i||!j)continue;
      const d=i*width+j,a=d-width-1;
      if(outward>0)I.push(a,d-1,d,a,d,a+1);
      else I.push(a,d,d-1,a,a+1,d);
    }
  }
  B._emit(V,I,col);
}

function archLip(B,T,zc,side,r,h,inset,col,rise){
  const points=[],lining=[],paint=[],hub=T.wr;
  // Keep the ends tucked into the rocker and taper into shallow bonnets.
  for(let i=-1;i<=archSteps+1;i++){
    const a=Math.PI*clamp(i,0,archSteps)/archSteps,s=Math.sin(a),c=Math.cos(a);
    const foot=i<0||i>archSteps,z=zc+r*c;
    const y=foot?Math.min(hub-.025,secAt(B,z)[0]+.032):hub+h*s;
    const width=carW(B,z,y)||T.hw;
    points.push({s,c,y,z,width});
  }
  const back=[side*inset,hub,zc];
  for(let j=0;j<points.length;j++){
    const {s,c,y,z,width}=points[j];
    const w0=points[Math.max(0,j-1)].width,w1=points[Math.min(j+1,points.length-1)].width;
    const face=Math.max((w0+width*2+w1)/4+.009,width+.004,T.wx+.03);
    const at=(d,x)=>[side*x,y+s*d,z+c*d];
    const edge=face+rise;
    const blend=d=>carW(B,z+c*d,y+s*d)||width;
    // Recess the dark liner across the full tyre width, then roll the
    // painted edge outward and back into the body.
    lining.push([at(0,inset),at(0,edge-.008)]);
    paint.push([at(0,edge-.008),at(.005,edge),at(.019,edge+.002),
      at(.04,Math.max(blend(.04)+.004,face+.003)),at(.067,blend(.067)-.017)]);
    if(j)facet(B,[back,lining[j-1][0],lining[j][0]],0x16181c,[side,0,0]);
  }
  sweep(B,lining,0x16181c,side);
  sweep(B,paint,col,side);
}

function wheelWells(B,T,col,trim){
  // Work only on the recorded index ranges. The rest of the model keeps
  // the same vertices and materials, including the open cabin cut.
  const saved=B.i,skin=[];
  B.i=[];
  let offset=0;
  for(const [start,end] of B.panels){
    for(;offset<start;offset++)B.i.push(saved[offset]);
    for(;offset<end;offset++)skin.push(saved[offset]);
  }
  for(;offset<saved.length;offset++)B.i.push(saved[offset]);
  const r=T.wr+.049,inset=T.wx-.21;
  let panels=skin;
  for(const zc of [-T.wz,T.wz]){
    const top=carTopY(B,zc,T.wx-.12)??secAt(B,zc)[1];
    const h=Math.min(r,top-T.wr-.061);
    for(const s of [-1,1]){
      panels=cutArch(B,panels,s,zc,inset,T.wr,r,h);
      archLip(B,T,zc,s,r,h,inset,trim.lip||col,trim.lipH??.022);
    }
  }
  for(const i of panels)B.i.push(i);
}

// Continue the face around both corners. Keep the centre flat at z ± r
// where the plates, fog lights and rubbing strips sit.
function wrapBumper(B,z,y,w,col,r,back){
  const f=Math.sign(z),corner=Math.min(.19,(r+back)*.7),path=[];
  for(const side of [-1,1]){
    const arc=[];
    for(let j=0;j<=6;j++){
      const a=j*Math.PI/12,nx=side*Math.sin(a),nz=f*Math.cos(a);
      arc.push([side*(w-corner)+corner*nx,z+f*(r-corner)+corner*nz,nx,nz]);
    }
    arc.push([side*(w-.002),z-f*back,side,0],[side*(w-.069),z-f*(back+.02),side,0]);
    path.push(...(side<0?arc.reverse():arc));
  }
  const band=(profile,colour)=>sweep(B,path.map(([x,p,nx,nz])=>
    profile.map(([d,h])=>[x+d*nx,y+h*r,p+d*nz])),colour,f);
  band([[-.022,-.85],[-.005,-.7],[0,-.46],[0,.58],[-.008,.84],[-.027,1],[-.135,.99]],col);
  band([[-.135,-1],[-.032,-1.01],[-.014,-.92],[-.012,-.77],[-.022,-.76]],0x16181c);
}

// A shallow shoulder on each panel. Stop at the shut lines and fade into
// the wing before the arch, even on the short wheelbase city car.
function panelCrease(B,target,s,z0,z1,y,col){
  if(z1-z0<.04)return;
  const rows=[],count=Math.max(3,Math.ceil((z1-z0)/.14));
  for(let i=0;i<=count;i++){
    const z=z0+(z1-z0)*i/count;
    const row=[[-.06,-.01],[-.017,.005],[.001,.009],[.019,.005],[.052,-.011]]
      .map(([dy,off])=>carSideAt(B,s,z,y+dy,off));
    if(row.every(Boolean))rows.push(row.map(q=>q.p));
  }
  if(rows.length>1)sweep(target,rows,col,-s);
}

function doorFinish(B,target,s,T,p,yb,col,i){
  const start=p.doors[i]+.006,end=p.doors[i+1]-.006,limit=T.wz-T.wr-.108;
  panelHandle(B,target,s,p.doors[i+1]-.2,yb-.1,p.hc??TRIM);
  if(p.crease!==false)panelCrease(B,target,s,Math.max(start,-limit),Math.min(end,limit),p.creaseY??yb-.16,col);
  p.detail?.(B,target,s,start,end);
}

function sideContours(B,s,T,p,yb,col){
  const limit=T.wz-T.wr-.059;
  for(let i=0;i<(p.doors?.length||0)-1;i++)doorFinish(B,B,s,T,p,yb,col,i);
  for(const [z,y] of p.handles||[])panelHandle(B,B,s,z,y,p.hc??TRIM);
  if(!B.sillTrim)return;
  const [width,mid,len]=B.sillTrim,start=Math.max(-limit,mid-len/2),end=Math.min(limit,mid+len/2);
  const rows=[];
  for(const z of [start,start+.05,(start+end)/2,end-.05,end]){
    const x=Math.max(width,carW(B,z,.3))+(z===start||z===end?-.022:.022);
    rows.push([[-.075,.218],[-.01,.22],[0,.241],[0,.289],[-.013,.31],[-.103,.322]]
      .map(([dx,y])=>[s*(x+dx),y,z]));
  }
  sweep(B,rows,TRIM,-s);
}

// Use the same pocket and bridge on the hinged door and the parked body.
function panelHandle(B,target,s,z,y,col){
  const centre=carSideAt(B,s,z,y,.003);
  if(!centre)return;
  const [x,h]=centre.p;
  target.blob(x,h-.034,z,.023,.065,.208,0x16181c,{seg:8,rings:4,n:3});
  const points=[[-.093,0],[-.063,.032],[.062,.032],[.092,0]]
    .map(([dz,off])=>carSideAt(B,s,z+dz,y+.005,off));
  if(points.some(q=>!q))return;
  for(let j=1;j<points.length;j++)carBar(target,points[j-1].p,points[j].p,centre.n,.026,.019,col);
  const rim=i=>v3.add(points[i].p,[s*.01,.009,0]);
  carBar(target,rim(1),rim(2),centre.n,.005,.004,CHROME);
}
export {skinPanel,wheelWells,wrapBumper,sideContours,doorFinish};

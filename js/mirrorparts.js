/* The shell, inset glass and retaining lip share a single opening in the
   car mesh. In local space +Z points out of the glass towards the driver. */
import {TRIM,v3} from './index.js';

function mirrorHousing(B,side,paint,center,angle,compact=false){
  const wing=side!==0,s=Math.sin(angle),c=Math.cos(angle);
  const at=(x,y,d)=>[center[0]+x*c+d*s,center[1]+y,center[2]-x*s+d*c];
  const w=wing ? .114 : compact ? .126 : .153,h=wing ? .072 : compact ? .038 : .046;
  const r=wing ? .039 : .015,steps=wing?3:2;
  // Walk the perimeter counterclockwise, rounding each corner separately.
  function ring(inset,d,scale=1){
    const points=[];
    for(let k=0;k<4;k++)for(let j=0;j<=steps;j++){
      const a=(k+j/steps)*Math.PI/2;
      const x=(k===0||k===3?1:-1)*(w-r)+(r-inset)*Math.cos(a);
      const y=(k<2?1:-1)*(h-r)+(r-inset)*Math.sin(a);
      points.push(at(x*scale,(y+side*x*.035)*scale,d));
    }
    return points;
  }
  // Sweep from the painted back to the dark gasket. Vertices at the
  // perimeter of each band are shared to smooth the rounded corners.
  let prev=ring(0,wing ? -.099 : -.039,wing ? .49 : .84);
  function band(next,col){
    const vertices=[],indices=[],n=next.length;
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      const tangent=v3.sub(next[j],next[(i+n-1)%n]);
      const normal=v3.norm(v3.cross(tangent,v3.sub(next[i],prev[i])));
      vertices.push(...prev[i],...normal,1,...next[i],...normal,1);
      indices.push(2*i,2*j,2*j+1,2*i,2*j+1,2*i+1);
    }
    B._emit(vertices,indices,col);prev=next;
  }
  function cap(glass){
    const vertices=[],indices=[],normal=glass?[s,0,c]:[-s,0,-c];
    for(const p of prev)vertices.push(...p,...normal,1);
    for(let i=1;i<prev.length-1;i++)indices.push(0,glass?i:i+1,glass?i+1:i);
    const start=B.uv.length;
    B._emit(vertices,indices,glass?0x8298a4:paint);
    if(!glass)return;
    // U stays in the car shader's chrome range for static reflections.
    // Negative V selects one of three glass panes in the driver's material.
    for(let i=0;i<prev.length;i++){
      const [x,y,z]=v3.sub(prev[i],center);
      B.uv[start+2*i]=.6+.05*(x*c-z*s)/(w-.011);
      B.uv[start+2*i+1]=-6+3*side+y/(h-.011);
    }
  }
  cap(false);
  if(wing)band(ring(0,-.075,.84),paint);
  band(ring(0,-.013),paint);
  band(ring(.001,.003),TRIM);
  band(ring(.003,.006),0x47515b);
  band(ring(.008,.006),0x16181c);
  band(ring(.011,.004),TRIM);
  band(ring(.011,0),0x0d1014);
  cap(true);
  // The renderer tests the actual glass outline in car-local coordinates.
  if(B._drv)B._drv.mirrors[side]={center,outline:prev};
  return at;
}

function buildMirrors(B){
  const {mw,my,mz,col}=B.mirrors,seat=B._drv?.seat;
  if(B._drv)B._drv.mirrors={};
  for(const side of [-1,1]){
    const x=side*(mw+.15),y=my+.016,z=mz+.142;
    const angle=Math.atan2(x+.37,(seat?.hz??mz+.8)+.015-z);
    const tilt=-angle*.64-side*.14;
    const at=mirrorHousing(B,side,col,[x,y,z],tilt);
    B.tube(side*(mw-.05),my,mz-.05,...at(0,-.023,-.074),.036,.027,TRIM,8,{top:false});
  }
  if(!B.pilot||!seat)return;
  const roof=B._glass?.g,top=roof?roof.yr-.022:1.351;
  const compact=roof&&roof.yr-B._glass.yb<.5;
  let x=-.055,y=1.337,z=-.222;
  if(roof){
    // Keep the tilted housing behind the glass at its uppermost corner.
    // On steeply raked screens slide the mount down the glass a little
    // to keep the right edge of the mirror in the driver's view.
    const slope=(roof.rf-roof.zf)/(roof.yr-B._glass.yb);
    y=Math.min(top-.073,seat.top+.984);
    const clearance=roof.zf+slope*(y+(compact ? .038 : .046)-B._glass.yb)+(compact ? .08 : .09);
    const distance=compact ? .394 : .445;
    const drop=slope>0?Math.min(.036,Math.max(0,clearance-seat.hz+distance)/slope):0;
    y-=drop;
    z=Math.max(clearance-slope*drop,seat.hz-.74,Math.min(seat.hz-.42,roof.rf-.08));
    x-=Math.max(0,distance-(seat.hz-z));
  }
  const at=mirrorHousing(B,0,0x262a30,[x,y,z],-.34,compact);
  // The roadster's top rail takes the place of the headliner.
  if(roof){
    // Rise behind the top edge before turning toward the headliner.
    const bend=at(0,.064,-.022);
    B.tube(...at(0,.031,-.022),...bend,.013,.011,TRIM,8);
    B.tube(...at(0,.064,-.031),x,top,roof.rf+.025,.011,.014,TRIM,8,{bot:true});
  }else B.tube(...at(0,0,-.021),-.055,top,-.294,.012,.016,TRIM,8);
}
export {mirrorHousing,buildMirrors};

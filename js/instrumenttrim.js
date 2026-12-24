/* Driver-only fittings share the live display mesh. All dimensions are
   in car space. Build from the same sloped planes as the parked artwork. */
import {GB} from './geometry.js';
import {dashLayout,stackX} from './cabindetail.js';
import {v3} from './cars.js';

function instrumentGeometry(seat,roadster,style){
  const B=new GB(),{y,z,pod,vents,climate,gauges,screen}=dashLayout(seat,roadster,style);
  // The builder normally adds 2 to car atlas coordinates. Keep the
  // live canvas in [0,1] and reserve negative U for solid trim.
  function display(corners,u){
    const points=corners.map(([a,b,c])=>[a,b,c+.002]);
    const l=u-2+.001,r=u-1.5-.001;
    B.tquad(points,[0,.168,.986],0xffffff,[[l,0],[r,0],[r,1],[l,1]]);
  }
  display(gauges,0);display(screen,.5);
  const gunmetal=0x464d56,alloy=0xabb8c0,black=0x101419;
  B.glossOf=col=>col===alloy?-2:-1;
  const surface=(x,h,d)=>(u,v,t)=>[x+u,h+v,d-.17*v+t];

  // Sweep a stepped cross-section around a circular or rounded opening.
  // Each step shares an edge with the next, including the rear wall.
  function bezel(at,w,h,r,n,bands){
    const path=[];
    for(let k=0;k<4;k++)for(let j=0;j<=(w===r?n-1:n);j++){
      const a=(k+j/n)*Math.PI/2;
      path.push([(k===0||k===3?1:-1)*(w-r),(k<2?1:-1)*(h-r),Math.cos(a),Math.sin(a)]);
    }
    let last;
    for(const [inset,t,col] of bands){
      const ring=path.map(([x,y,c,s])=>at(x+c*(r-inset),y+s*(r-inset),t));
      if(last)for(let i=0;i<path.length;i++){
        const j=(i+1)%path.length;
        const P=[last[i],last[j],ring[j],ring[i]];
        const normal=v3.norm(v3.cross(v3.sub(P[1],P[0]),v3.sub(P[3],P[0])));
        B.quad(P,normal,col);
      }
      last=ring;
    }
  }
  const rim=[ [0,-.015],[0,.007,black],[.003,.01,gunmetal],[.005,.01,alloy],[.008,.006,gunmetal],[.009,.001,black] ];
  for(const s of [-1,1]){
    const at=surface(-.37+s*.08375,y+.016,pod);
    if(style.shelf)bezel(at,.076,.072,.021,4,rim);
    else{
      bezel(at,.074,.074,.074,10,rim);
      if(style.rim==='sport'||style.rim==='classic'){
        bezel(at,.078,.078,.078,10,[[0,-.01],[0,.012,black],[.003,.014,style.edge],[.004,.01,alloy]]);
      }
    }
  }
  bezel(surface(stackX,y-.057,z+.047),.146,.076,.014,5,[
    [0,-.034],[0,.001,black],[.003,.005,gunmetal],[.005,.005,alloy],[.012,.005,black],[.013,.001,black]
  ]);
  function vent(x,h,d,w,height,rows){
    const at=surface(x,h,d),a=w/2,b=height/2;
    const round=w===height;
    bezel(at,a+.004,b+.004,round?a+.004:.008,round?7:2,[[0,-.013],[0,.003,black],[.002,.005,gunmetal],[.003,.005,alloy],[.005,.001,black]]);
    const strip=(u,v,dx,dy,t,col)=>B.quad([at(u,v,t),at(u+dx,v,t),at(u+dx,v+dy,t),at(u,v+dy,t)],[0,.168,.986],col);
    if(round)B.tube(...at(0,0,-.008),...at(0,0,.001),a,a,0x080a0d,28);
    else strip(-a,-b,w,height,.001,0x080a0d);
    for(let i=1;i<=rows;i++){
      const v=-b+i*height/(rows+1);
      const l=round?Math.sqrt(a*a-v*v)-.002:a;
      B.quad([at(-l,v-.003,.002),at(l,v-.003,.002),at(l,v,.006),at(-l,v,.006)],[0,-.8,.6],0x333c44);
      strip(-l,v,2*l,.0014,.006,0x828e95);
    }
    strip(-.004,-b,.008,height,.007,black);
    strip(-.014,-.004,.028,.008,.008,gunmetal);
    strip(-.013,.001,.026,.002,.0085,alloy);
  }
  for(const opening of vents)vent(...opening);
  // The controls sit in a common recess below the screen.
  const [cx,cy,cz]=climate;
  bezel(surface(cx,cy,cz),.13,.034,.012,3,[
    [0,-.036],[0,-.003,black],[.003,0,gunmetal],[.007,0,black],[.008,-.004,black]
  ]);
  // Three raised knobs with recessed centres and backlit scales.
  const blue=0x459ee7,red=0xf47a58,ice=0xbbe5ec;
  const finish=B.glossOf;
  B.glossOf=col=>col===blue||col===red||col===ice?-3:finish(col);
  for(let k=-1;k<=1;k++){
    const at=surface(cx+k*.077,cy,cz);
    bezel(at,.027,.027,.027,6,[[0,0],[0,.012,gunmetal],[.002,.014,alloy],[.004,.014,alloy],[.006,.012,black]]);
    B.tube(...at(0,0,.001),...at(0,.0017,.011),.022,.022,0x1c242c,24);
    for(let i=-5;i<=5;i++){
      const a=i*.43;
      const p=(r,t)=>at(r*Math.sin(a+t),r*Math.cos(a+t),.013);
      B.quad([p(.015,-.06),p(.015,.06),p(.019,.06),p(.019,-.06)],[0,.168,.986],k===0?ice:i<0?blue:red);
    }
    if(k===0)for(let j=0;j<4;j++){
      const a=j*Math.PI/2;
      const p=(u,v)=>at(u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a),.0125);
      B.quad([p(.001,0),p(.004,-.002),p(.006,.001),p(.005,.004)],[0,.168,.986],ice);
    }
    B.quad([at(-.0015,.006,.013),at(.0015,.006,.013),at(.0015,.014,.013),at(-.0015,.014,.013)],[0,.168,.986],ice);
  }
  return B.build();
}
export {instrumentGeometry};

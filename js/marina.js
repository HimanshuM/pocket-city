/* Sunset Cay Marina. Share the dock's world lighting and one surface
   program across all six craft. The hulls use local metres, bow at -Z. */
import {clamp} from './util.js';
import {PP,UPY,UA,FA,poseRig} from './people.js';
import {detailed} from './visuals.js';
import {skyMat} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';

const marinaArt=detailed('marina');
const CROSS=.41,LONG=.42,WOOD=.43,METAL=.44,PAINT=.45,GLASS=.46;
const enamel=0xfaf4dc,navy=0x173345,rubber=0x20272b,chrome=0xa3afad,teak=0xb97741,rope=0xdfbc84;
let marineMat;
function marinaMaterial(){
  if(!marinaArt)return propMat;
  if(marineMat)return marineMat;
  const m=marineMat=propMat.clone();
  m.extensions={derivatives:true};
  m.customProgramCacheKey=()=>'sunset-marina';
  m.onBeforeCompile=(sh,r)=>{
    propMat.onBeforeCompile(sh,r);
    const u=skyMat.uniforms;
    Object.assign(sh.uniforms,{seaTop:u.top,seaHorizon:u.hor,seaSun:u.sunDir,seaGlow:u.glow});
    sh.vertexShader='varying vec3 timberP;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntimberP=position;');
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',`
      varying vec3 timberP;
      uniform vec3 seaTop,seaHorizon,seaSun,seaGlow;
      vec3 pierTimber(vec3 c){
        if(vSd<.405||vSd>.435)return c;
        bool deck=vSd<.425;
        vec2 p=vSd<.415?timberP.xz:timberP.zx;
        if(!deck)p=vec2(timberP.x+timberP.y, timberP.z);
        float d=length(vSdV);
        float fade=1.-smoothstep(10.,42.,d);
        float edge=fract(p.x*4.);
        float plank=floor(p.x*4.);
        vec2 q=p*vec2(.96,.088)+vec2(0.,plank*.123);
        vec4 weather=texture2D(sdTex,q);
        float grain=texture2D(sdTex,q*vec2(3.1,1.8)+.03*weather.g).r;
        float tone=texture2D(sdTex,vec2(plank*.051,.6)).g;
        float variation=.89+.28*(tone-.5)+.26*weather.g+.33*(grain-.5)-.24*weather.b;
        if(!deck)return c*variation;
        // Across the planks, with paired plugs on the outer bearers.
        float footprint=.03;
        #if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
          footprint=max(footprint,4.*fwidth(p.x));
        #endif
        float seam=1.-(1.-smoothstep(.008,.024+footprint*.58,min(edge,1.-edge)))
          *min(1.,.075/footprint);
        float u=abs(fract(p.y/1.25)-.5)*1.25;
        float bolt=1.-smoothstep(.009,.017,length(vec2((abs(edge-.5)-.24)*.25,u)));
        float boards=mix(.93,(.49+.51*seam)*(1.-.46*bolt*min(1.,.07/footprint)),fade);
        float salt=smoothstep(.34,.82,texture2D(sdTex,p*.076).g);
        return mix(c,vec3(.86,.81,.68),salt*.39)*variation*boards;
      }
      void main() {`).replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb=pierTimber(diffuseColor.rgb);`)
      .replace('#include <envmap_fragment>',`#include <envmap_fragment>
        if(vSd>.435&&vSd<.465){
          vec3 N=normalize(vNlN),V=normalize(cameraPosition-vNlW);
          vec3 R=reflect(-V,N);
          float rim=pow(1.-clamp(dot(N,V),0.,1.),4.);
          float gloss=vSd<.445?.54:vSd>.455?.44:.085;
          vec3 sky=mix(seaHorizon,seaTop,smoothstep(.02,.87,R.y));
          sky*=mix(vec3(.13,.29,.34),vec3(1.),smoothstep(-.06,.07,R.y));
          float spark=pow(max(dot(R,seaSun),0.),96.);
          outgoingLight=mix(outgoingLight,sky,gloss+.36*rim)+seaGlow*spark*(gloss+.095);
        }`);
  };
  return m;
}

// A short round bar without the hidden end caps.
function rod(P,a,b,r,c,n=6){
  P.tube(...a,...b,r,r,c,n,{top:false});
}
function hoop(P,point,radius,col,n=16){
  let prev=point(-.016);
  for(let i=1;i<=n;i++){
    const a=i*2*Math.PI/n;
    rod(P,prev,point(a+.018),radius,typeof col==='function'?col(i):col,6);
    prev=point(a-.018);
  }
}

function lifering(P,x,y,z,faceX){
  const point=a=>[x+(faceX?0:.31*Math.cos(a)),y+.31*Math.sin(a),z+(faceX?.31*Math.cos(a):0)];
  hoop(P,point,.082,i=>i%6<2?enamel:0xed5320,24);
  for(const s of [-1,1])P.box(x,y-.28,z+s*(faceX?.21:0),faceX?.13:.62,.055,faceX?.075:.14,navy);
}

function pierLamp(P,G,x,y,z){
  P.cyl(x,y,z,.154,.16,navy,8,.126);
  P.cyl(x,y+.15,z,.092,3.04,0x285156,8,.057);
  P.cyl(x,y+3.16,z,.08,.17,navy,8,.23);
  G.cyl(x,y+3.33,z,.179,.366,0xffebbb,8,.219);
  for(const s of [-1,1])for(const t of [-1,1])
    rod(P,[x+s*.13,y+3.31,z+t*.13],[x+s*.16,y+3.71,z+t*.16],.018,navy,4);
  P.cyl(x,y+3.68,z,.327,.08,navy,8,.29,{bot:true});
  P.cyl(x,y+3.76,z,.29,.2,0x447c75,8,.05);
  P.cyl(x,y+3.95,z,.048,.088,navy,6);
}

function dockBench(P,x,y,z){
  for(let i=-2;i<=2;i++)P.box(x+i*.102,y+.39,z,.094,.06,4,teak);
  for(let i=0;i<3;i++)P.box(x+.21,y+.508+.15*i,z,.057,.132,4,0xa9673c);
  for(const v of [-1.8,0,1.8]){
    P.box(x,y+.32,z+v,.53,.07,.081,navy);
    for(const s of [-1,1])P.box(x+s*.2,y,z+v,.073,.36,.08,navy);
    P.box(x+.26,y+.36,z+v,.056,.6,.068,navy);
  }
}

function dockTrim(P,M){
  const {x0,XE,XW,MY:y,zc:z}=M;
  // The two headers, end posts and lifebelts are outside the walkable strip.
  P.box(x0-.54,y+2.66,z,.26,.94,5.12,0x153942);
  for(const s of [-1,1])P.box(x0-.54,y-.47,z+s*1.74,.228,3.24,.228,0x765137);
  const far=P.i.length;
  for(const s of [-1,1]){
    P.box(x0-.54,y+2.68,z+s*2.51,.294,.9,.08,teak);
    P.box(x0-.54,y+(s===1?3.56:2.65),z,.34,.086,5.26,teak);
    P.box(x0-.395,y+(s===1?3.445:2.788),z,.033,.026,4.86,rope);
    rod(P,[x0-.54,y+2.66,z+s*1.02],[x0-.54,y+1.94,z+s*1.74],.084,0x93643e);
    P.box(x0-.54,y+.06,z+s*1.74,.26,.38,.26,navy);
    lifering(P,x0-.329,y+1.25,z+s*1.74,true);
    for(let x=XE;x<x0;x+=2.5){
      const v=z+s*1.5;
      P.box(x,y+.92,v,.142,.059,.142,0x426a6b);
      P.box(x,y,v,.145,.167,.145,navy);
      rod(P,[x,y+.72,v],[Math.min(x+2.5,x0),y+.72,v],.014,chrome,4);
    }
    P.box((XE+x0)/2,y-.23,z+s*1.499,x0-XE,.138,.084,0x785033);
    P.box((XE+x0)/2,y-.096,z+s*1.49,x0-XE,.08,.127,0x316064);
    for(let x=XE+3;x<x0;x+=6){
      const v=z+s*1.35;
      P.cyl(x,y-1.1,v,.173,.65,0x334843,8);
      P.cyl(x,y-.47,v,.183,.116,navy,8);
      for(const t of [-1,1])if(x+t*1.4<x0)
        rod(P,[x,y-1.09,v],[x+t*1.39,y-.22,v],.073,0x67442d,5);
    }
  }
  // Rubber rubbing strakes and white fenders tied to the pontoon fascia.
  for(const s of [-1,1]){
    const u=s<0?XW:XE;
    P.box(u,y-.23,z,.044,.18,60,navy);
    P.box(u,y-.086,z,.073,.078,60,0x926342);
    for(let i=-29;i<=29;i+=2.9)P.box(u+s*.028,y-.55,z+i,.077,.46,.124,rubber);
    for(const dz of [-28,-20,-8,8,20,28]){
      const v=z+dz;
      P.cyl(u+s*.149,y-.58,v,.117,.49,enamel,8,.117,{bot:true});
      P.cyl(u+s*.149,y-.112,v,.122,.083,navy,8,.077);
      rod(P,[u+s*.149,y-.03,v],[u-s*.1,y+.015,v],.016,rope);
    }
  }
  for(const dz of [-24,-12,12,24])for(const s of [-1,1]){
    const v=z+dz+s*.6;
    P.box(XW-4,y-.236,v,8,.17,.042,navy);
    P.box(XW-4,y-.084,v,8,.083,.07,0xa07248);
    for(let i=1;i<=7;i+=2)P.box(XW-i,y-.44,v,.16,.42,.12,rubber);
  }
  function cleat(x,v,coil){
    P.box(x,y,v,.204,.042,.357,navy);
    for(const t of [-1,1])P.cyl(x,y+.038,v+t*.077,.045,.112,chrome,6);
    P.tube(x,y+.16,v-.255,x,y+.16,v+.255,.044,.044,chrome,7,{bot:true});
    if(coil)for(let i=0;i<3;i++)
      hoop(P,a=>[x+.136*Math.cos(a),y+.022+.034*i,v+.23*Math.sin(a)],.02,rope,10);
  }
  for(const dz of [-29,-18,-6,6,18,29])for(const x of [XE-.25,XW+.25])cleat(x,z+dz,x<XE-1);
  for(const dz of [-24,-12,12,24])cleat(XW-7.71,z+dz,false);
  for(const dz of [-27,27]){
    P.box(XE-.21,y,z+dz,.105,1.32,.105,navy);
    lifering(P,XE-.316,y+1,z+dz,true);
  }
  return far;
}

// Panels from keel to gunwale, over the lip and down into the cockpit.
// Stations are [distance aft, half-beam, sheer, keel height].
function panelFace(B,points,col){
  const [a,b,c]=points;
  const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const len=Math.hypot(...n)||1;
  B.quad(points,n.map(x=>x/len),col);
}
function hull(B,stations,col,row){
  const floor=row?.205:.285,trim=row?teak:enamel;
  const ends=[];
  const coats=[navy,col,col,enamel,col,row?col:enamel,navy,trim,trim,row?0x995634:0xd1c9b1,0x86502d];
  for(const s of [-1,1]){
    let prev;
    for(const [z,w,y,k] of stations){
      const p=(fraction,h)=>[s*w*fraction,h,z];
      const section=[p(0,k),p(.67,k+(y-k)*.19),p(.91,k+(y-k)*.34),
        p(.955,k+(y-k)*.48),p(.96,k+(y-k)*.514),p(.984,k+(y-k)*.69),
        p(.999,y-.101),p(1,y-.064),p(.99,y),p(.85,y),p(.75,floor),p(0,floor)];
      if(s>0&&(z===stations[0][0]||z===stations.at(-1)[0]))ends.push(section);
      if(prev)for(let i=0;i<coats.length;i++){
        B.uvy=i>=9||row&&i>=7?WOOD:PAINT;
        const face=[prev[i],prev[i+1],section[i+1],section[i]];
        panelFace(B,s>0?face:face.reverse(),coats[i]);
      }
      prev=section;
    }
  }
  B.uvy=PAINT;
  // Follow every chine to the transom instead of using a rectangular cap.
  for(const end of ends)for(let i=0;i<8;i++){
    const a=end[i],b=end[i+1];
    const left=[-b[0],b[1],b[2]];
    const cap=i?[[-a[0],a[1],a[2]],a,b,left]:[a,b,left,left];
    const front=end===ends[0],n=front?-1:1;
    if(front)cap.reverse();
    B.quad(cap,[0,0,n],coats[i]);
    B.quad(cap.reverse(),[0,0,-n],trim);
  }
  B.uvy=.48;
}

function runabout(B,G,col){
  const sections=[[-3.12,.047,.92,.14],[-2.93,.35,.916,.01],[-2.55,.72,.90,-.22],
    [-2.06,.94,.862,-.35],[-1.38,1.086,.835,-.414],[-.83,1.145,.81,-.44],
    [.05,1.16,.772,-.45],[1.1,1.16,.746,-.45],[2.54,1.125,.704,-.41],[3.08,1.04,.69,-.36]];
  hull(B,sections,col,false);
  B.uvy=PAINT;
  for(let i=1;i<=5;i++){
    const [a,w,y]=sections[i-1],[b,v,h]=sections[i];
    const p=(s,t)=>[s*w*t,y+.029*(1-t),a],q=(s,t)=>[s*v*t,h+.029*(1-t),b];
    for(const s of [-1,1])for(const [l,r,c] of [[0,.11,enamel],[.11,.21,col],[.21,.92,enamel]]){
      const face=[p(s,r),p(s,l),q(s,l),q(s,r)];
      panelFace(B,s>0?face:face.reverse(),c);
    }
  }
  B.box(0,.29,-.72,1.92,.53,.32,enamel);
  B.box(0,.73,-.675,1.92,.148,.42,navy);
  B.box(0,.3,2.648,1.91,.4,.74,enamel);
  for(const x of [-.42,.42]){
    B.cyl(x,.284,.45,.108,.28,chrome,8);
    B.blob(x,.495,.456,.636,.18,.641,enamel,{n:4,seg:12,rings:6});
    B.loft([[.633,.59,.98,.284],[.722,.525,1.08,.327],[.828,.55,1.04,.29]],col,{x,nT:3,nB:4,seg:12});
    B.blob(x,.67,.647,.505,.346,.118,enamel,{n:3.3,seg:10,rings:5});
  }
  B.blob(0,.537,2.1,1.89,.18,.566,enamel,{n:5,seg:12,rings:6});
  B.blob(0,.64,2.387,1.94,.358,.23,col,{n:4,seg:12,rings:6});
  // Raked, three-part windscreen with short side returns.
  B.uvy=GLASS;
  const shield=[[[-1.02,.804,.09],[-.961,.96,.145]],[[-1.01,.81,-.707],[-.948,1.207,-.323]],
    [[-.44,.84,-.92],[-.415,1.282,-.526]],[[.44,.84,-.92],[.415,1.282,-.526]],
    [[1.01,.81,-.707],[.948,1.207,-.323]],[[1.02,.804,.09],[.961,.96,.145]]];
  for(let i=1;i<shield.length;i++){
    const [a,b]=shield[i-1],[c,d]=shield[i];
    const face=[a,b,d,c];
    panelFace(B,face,0x244656);panelFace(B,face.reverse(),0x30505a);
  }
  B.uvy=PAINT;
  B.box(0,.225,3.167,.474,.385,.37,navy);
  B.loft([[3.114,.39,.89,.226],[3.27,.3,1,.317],[3.49,.36,.976,.3],[3.61,.45,.883,.249]],0x242e37,{nT:3,nB:4});
  B.loft([[3.154,.85,.93,.236],[3.34,.891,1.027,.31],[3.582,.822,.946,.27]],enamel);
  B.box(0,-.28,3.36,.147,.68,.257,navy);
  for(const s of [-1,1])G.blob(s*1.061,.823,-1.34,.117,.079,.19,s===-1?0xff3030:0x30ff60);
  G.cyl(.82,1.336,2.91,.056,.103,enamel,8);
  const far=B.i.length;
  B.uvy=METAL;
  for(let i=0;i<shield.length;i++){
    rod(B,...shield[i],.02,chrome);
    if(i)for(const j of [0,1])rod(B,shield[i-1][j],shield[i][j],.021,chrome);
  }
  for(const s of [-1,1]){
    let prev;
    for(const [z,w,y] of sections.slice(0,6)){
      const a=[s*w*.931,y,z],b=[a[0],y+.186,z];
      if(prev)rod(B,prev,b,.021,chrome);
      if(z!==-2.93&&z!==-2.06)rod(B,a,b,.018,chrome);
      prev=b;
    }
    for(const z of [.3,2.55])B.tube(s*1.02,.781,z-.11,s*1.02,.781,z+.11,.028,.028,chrome,6,{bot:true});
    B.uvy=WOOD;
    B.box(s*.625,.686,2.811,.574,.041,.376,teak);
    B.box(s*.625,.729,2.811,.513,.014,.302,0x784d31);
    B.uvy=METAL;
    B.box(s*.499,.696,2.811,.018,.052,.32,chrome);
    B.box(s*.744,.696,2.811,.018,.052,.32,chrome);
  }
  rod(B,[.82,.68,2.91],[.82,1.37,2.91],.019,chrome);
  for(let i=0;i<4;i++)B.box(0,.519+i*.057,3.613,.358,.026,.014,rubber);
  B.tube(-.42,.808,-.544,-.42,.954,-.211,.049,.041,chrome,9);
  const wheel=a=>[-.42+.161*Math.cos(a),.954+.14*Math.sin(a),-.211-.075*Math.sin(a)];
  hoop(B,wheel,.022,rubber);
  for(let j=0;j<3;j++)rod(B,[-.42,.954,-.211],wheel(j*2.094+.5),.014,chrome);
  for(let j=0;j<4;j++){
    const x=-.69+.172*j;
    B.tube(x,.804,-.48,x,.808,-.439,.065,.065,chrome,10);
    B.tube(x,.808,-.439,x,.809,-.43,.048,.048,rubber,10);
  }
  B.uvy=WOOD;
  for(let j=-5;j<=5;j++)B.box(j*.15,.284,1.05,.144,.021,3.25,teak);
  return far;
}

function skiff(B,col){
  const stations=[[-1.92,.045,.634,.032],[-1.7,.304,.61,-.05],[-1.34,.542,.574,-.148],
    [-.88,.67,.552,-.184],[-.38,.727,.538,-.2],[.24,.74,.535,-.2],[.9,.708,.55,-.17],
    [1.45,.596,.584,-.125],[1.903,.458,.62,-.071]];
  hull(B,stations,col,true);
  B.uvy=WOOD;
  for(const [z,w] of [[-1,1.18],[.2,1.375],[1.35,1.115]]){
    B.box(0,.55,z,w,.074,.306,0xd59b58);
    for(const s of [-1,1])B.box(s*(w/2-.146),.23,z,.052,.33,.253,0x7e492b);
  }
  const far=B.i.length;
  for(let i=1;i<stations.length;i++){
    const [z,w,y]=stations[i],[a,b,h]=stations[i-1];
    for(const s of [-1,1]){
      rod(B,[s*w*.951,y,z],[s*b*.951,h,a],.037,0xe1ad6e);
      rod(B,[s*w*.72,.205,z],[s*w*.85,y,z],.028,0xcc8d51,5);
    }
  }
  for(let j=-2;j<=2;j++)B.box(j*.153,.205,.167,.143,.021,2.63,0xc48349);
  B.uvy=METAL;
  for(const s of [-1,1]){
    B.cyl(s*.704,.527,.2,.049,.097,chrome,7);
    hoop(B,a=>[s*.735,.621+.063*Math.cos(a),.2+.063*Math.sin(a)],.015,chrome,10);
  }
  return far;
}

function paddle(s){
  const O=new GB();
  O.uvy=WOOD;
  O.tube(-s*.551,.168,0,s*1.579,-.486,0,.027,.036,0xe0a65f,8,{bot:true});
  O.tube(-s*.57,.173,0,-s*.352,.106,0,.036,.035,0x794632,7,{bot:true});
  // The blade grows directly out of the shaft, following its pitch.
  for(const [u,v,a,b,c] of [[1.41,1.62,.028,.102,teak],[1.62,1.94,.102,.116,0xe0a65f],[1.94,2,.116,.11,enamel]]){
    const face=[[s*u,-.307*u,-a],[s*u,-.307*u,a],[s*v,-.307*v,b],[s*v,-.307*v,-b]];
    panelFace(O,face,c);panelFace(O,face.reverse(),c);
  }
  return O.build();
}

function watercraft(B,col){
  B.uvy=PAINT;
  B.loft([[-1.58,.25,.399,.068],[-1.29,-.049,.446,.436],[-.61,-.21,.419,.575],
    [.32,-.212,.376,.58],[1.22,-.16,.318,.539],[1.55,-.081,.26,.46]],rubber,{nB:1.55,nT:6});
  B.loft([[-1.578,.32,.48,.071],[-1.3,.164,.574,.417],[-.9,.125,.618,.557],[-.39,.092,.535,.567],
    [.62,.071,.36,.576],[1.22,.092,.308,.546],[1.5,.119,.244,.463]],col,{nB:3,nT:3});
  B.loft([[-1.54,.402,.469,.089],[-1.09,.417,.675,.39],[-.68,.424,.852,.433],
    [-.355,.409,.793,.31],[-.105,.38,.61,.202]],enamel,{nT:2.56,tumble:.79});
  B.loft([[-.49,.33,.64,.241],[.14,.28,.735,.292],[.84,.28,.76,.287],[1.244,.249,.647,.166]],col);
  B.uvy=.48;
  B.loft([[-.228,.548,.81,.118],[.061,.619,.874,.199],[.458,.64,.851,.201],
    [.725,.675,.923,.237],[1.11,.588,.859,.245],[1.204,.537,.717,.198]],rubber,{nT:3.2});
  B.loft([[-.087,.773,.866,.158],[.329,.76,.865,.199],[.602,.797,.883,.182]],0x576065);
  B.uvy=PAINT;
  B.loft([[-.978,.667,.734,.177],[-.641,.726,.901,.246],[-.44,.73,.927,.192]],navy);
  B.tube(0,.708,-.55,0,1.011,-.372,.109,.052,rubber,8);
  B.tube(-.39,1.01,-.369,.39,1.01,-.369,.026,.026,chrome,7);
  B.tube(0,.134,1.472,0,.134,1.649,.136,.093,navy,9);
  const far=B.i.length;
  for(const s of [-1,1]){
    B.tube(s*.21,1.01,-.369,s*.406,1.028,-.357,.045,.034,rubber,7,{bot:true});
    B.tube(s*.082,1.01,-.369,s*.215,1.01,-.369,.056,.056,col,8);
    rod(B,[s*.223,.952,-.373],[s*.373,.959,-.281],.015,chrome);
    B.loft([[-.61,.318,.399,.044],[-.19,.29,.412,.126],[.873,.248,.342,.11],
      [1.329,.21,.294,.106]],rubber,{x:s*.424,nT:5});
    for(let i=0;i<8;i++)B.box(s*.433,.385-.009*i,-.09+i*.144,.151,.026,.032,0x525a59);
    for(let i=0;i<4;i++)rod(B,[s*(.448-i*.006),.48,-.87+i*.082],[s*(.427-i*.006),.622,-.788+i*.082],.021,navy);
    rod(B,[s*.182,.648,1.02],[s*.281,.621,1.259],.031,chrome);
  }
  rod(B,[-.28,.621,1.26],[.28,.621,1.26],.033,chrome);
  B.uvy=GLASS;
  B.loft([[-.9,.741,.776,.14],[-.61,.857,.953,.192],[-.452,.896,.983,.143]],0x26566a);
  return far;
}

function marinaModel(kind,col){
  const B=new GB(),G=new GB();
  const far=kind==='speed'?runabout(B,G,col):kind==='row'?skiff(B,col):watercraft(B,col);
  const body=B.build();
  body.userData.far=far;
  return {body,glow:G.build(),oars:kind==='row'?[paddle(-1),paddle(1)]:null};
}

// Aim the original arm pivots at each grip in the rider's sagittal plane.
// The rower faces aft, so the left hand follows the starboard oar.
function helmPose(m,B){
  const jet=B.kind==='jet',row=B.kind==='row';
  const reach=PP.sh[1]-UPY,palm=FA+.076;
  const lean=m.lean=jet?.605:row?-.31+.28*Math.sin(B.row):.41;
  poseRig(m);
  const shoulder=B.T.seat[1]-.74+UPY+reach*Math.cos(lean);
  for(const s of [-1,1]){
    const arm=s<0?m.armL:m.armR;
    let forward=jet?.715:.661,height=jet?1.018:.98,width=jet?.303:.153;
    if(row){
      const o=B.oars[s<0?1:0],angle=Math.abs(o.rotation.y),lift=-s*o.rotation.z;
      const inset=.49*Math.cos(lift)+.15*Math.sin(lift);
      forward=inset*Math.sin(-s*o.rotation.y);
      height=.62+.15*Math.cos(lift)-.49*Math.sin(lift);
      width=.74-inset*Math.cos(angle);
    }
    const dz=forward-reach*Math.sin(lean),dy=shoulder-height;
    const d=clamp(Math.hypot(dz,dy),palm-UA+.001,UA+palm-.001);
    const elbow=Math.acos(clamp((d*d-UA*UA-palm*palm)/(2*UA*palm),-1,1));
    arm.rotation.x=lean+Math.atan2(dz,dy)-Math.atan2(palm*Math.sin(elbow),UA+palm*Math.cos(elbow));
    arm.rotation.z=s*clamp((width-PP.sh[0]-(m.visual?.042:0))/d,-.3,.3);
    arm.low.rotation.x=elbow;
  }
}

export {marinaArt,marinaMaterial,marinaModel,helmPose,pierLamp,dockBench,dockTrim,CROSS,LONG};

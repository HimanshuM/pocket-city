/* Sunset Point. All relief is visual, in the tower's existing world frame. */
import {rng,shade} from './util.js';
import {detailed} from './visuals.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {groundScans} from './groundcover.js';
import {gardenBed,gardenMesh} from './islandgarden.js';
import {v2Drawn} from './v2.js';
import {slab} from './index.js';

const beaconArt=detailed('beacon');
const WHITEWASH=.41,STONEWORK=.42,CLADDING=.43,TILES=.44,OPTIC=.45,GRAVEL=.46;
const iron=0x243738,brass=0xc08c4a,green=0x28544f,cream=0xfff1d7;

// Keep cloud shadows, wetness and local lamps from the world material.
// The lens ridges turn with the same angle as the two existing beams.
function beaconMaterial(L){
  const m=propMat.clone();
  L.optic={value:[1,0,0]};
  m.customProgramCacheKey=()=>'sunset-point';
  m.onBeforeCompile=(sh,r)=>{
    propMat.onBeforeCompile(sh,r);
    Object.assign(sh.uniforms,{beaconGrit:groundScans().groundStones,optic:L.optic,
      originLight:{value:[L.x,L.y0,L.z]}});
    const vars='varying vec3 bPos,bNormal;varying float bKind;\n';
    sh.vertexShader=vars+'uniform vec3 originLight;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      bPos=position-originLight;bNormal=normal;bKind=uv.y;`);
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',vars+`
      uniform sampler2D beaconGrit;
      uniform vec3 optic;
      vec3 beaconSurface(vec3 c){
        if(bKind<.405||bKind>.465)return c;
        vec3 p=bPos,n=abs(bNormal);
        bool top=n.y>max(n.x,n.z);
        vec2 uv=top?p.xz:vec2(n.x>n.z?p.z:p.x,p.y);
        if(bKind>.445){
          if(bKind>.455){
            vec3 grain=texture2D(beaconGrit,p.xz*.32).rgb;
            return c*(.15+grain*1.67);
          }
          float axis=abs(dot(normalize(p.xz),optic.xy));
          float prism=fract((p.y-21.)*18.);
          float glint=pow(axis,12.)*(.38+.62*smoothstep(.18,.96,prism));
          return mix(vec3(.15,.34,.34),vec3(.93,1.,.89),glint+.19*prism)
            +vec3(1.,.65,.27)*optic.z*(.54+glint);
        }
        // Wrap the same number of bricks around every course of the taper.
        if((!top||bKind<.415)&&length(p.xz)<4.9)
          uv=vec2(atan(p.z,p.x)*3.056,p.y);
        vec4 noiseB=texture2D(sdTex,uv*.17);
        float grit=texture2D(beaconGrit,uv*.52).g;
        float run=texture2D(sdTex,uv*vec2(.47,.038)).g;
        float wear=.89+.37*(grit-.44)+.24*noiseB.g-.34*noiseB.b;
        float closeUp=1.-smoothstep(24.,75.,length(vSdV));
        if(bKind>.425){
          bool tile=bKind>.435;
          vec2 q=tile?vec2(p.x*4.6,abs(p.z-2.)*3.8):uv*vec2(1.,5.9);
          float edge=fract(q.y);
          float rib=tile?.87+.13*cos(6.283*q.x):1.;
          float lip=smoothstep(.02,.15,edge)*(.96+.12*edge);
          return c*wear*mix(.91,rib*(.52+.48*lip),closeUp);
        }
        bool cut=bKind>.415;
        vec2 q=(uv+.021*(noiseB.rg-.5))*vec2(cut?1.5625:3.125,cut?2.65:6.4);
        q.x+=.5*mod(floor(q.y),2.);
        vec2 seam=.5-abs(fract(q)-.5);
        float d=min(1.95*seam.x,seam.y);
        float mortar=1.-smoothstep(.018,.077,d);
        float block=texture2D(sdTex,floor(q)*.073).r;
        float salt=smoothstep(.57,.84,noiseB.g*.55+run*.45);
        float damp=(1.-smoothstep(.35,2.1,p.y+noiseB.g*.54))*.38;
        float drip=smoothstep(17.4,19.8,p.y)*(.08+.22*run);
        c=mix(c,vec3(.87,.79,.64),salt*(cut?.13:.36));
        c*=wear*(1.-damp-drip)*(.89+.18*run);
        return c*(1.+closeUp*((block-.5)*(cut?.34:.09)-mortar*(cut?.48:.16)));
      }
      void main() {`).replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb=beaconSurface(diffuseColor.rgb);`)
      .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',`
        if(abs(bKind-.45)<.004)outgoingLight=diffuseColor.rgb;
        gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
  };
  return m;
}

function beaconTower(L,P,G,at,N){
  const {x,z,y0:y,Yw:h}=L;
  const ring=(base,a,b,height,col)=>{
    const hollow=a>2.6&&a<4;
    P.cyl(x,base,z,a,height,col,N,b,{bot:!hollow,top:!hollow});
  };
  P.uvy=STONEWORK;
  ring(y-1.2,4.6,4.6,1.25,0x9a8d77);
  // The stone skirt ends on the two original jambs.
  for(let i=0;i<N;i++){
    if(i===N/2-1||i===N/2)continue;
    const a=i*Math.PI*2/N,b=(i+1)*Math.PI*2/N,m=(a+b)/2;
    for(const [lo,hi,r,s,c] of [[.045,.86,3.74,3.66,0xa89981],[.86,.95,3.7,3.7,cream],[.95,1.05,3.7,3.44,0xcdbfa3]]){
      P.quad([at(b,r,y+lo),at(a,r,y+lo),at(a,s,y+hi),at(b,s,y+hi)],[Math.cos(m),0,Math.sin(m)],c);
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<7;j++)P.box(x-3.37,y+.05+j*.35,z+s*1.04,.49,.342,.33,j%2?0xcab698:0xdecfb5);
    P.box(x-3.35,y+.05,z+s*.9,.44,2.37,.075,green);
    P.box(x-3.39,y+.05,z+s*1.04,.62,.22,.43,0x716656);
  }
  P.box(x-3.37,y+2.4,z,.6,.32,2.52,cream);
  P.box(x-3.37,y+2.72,z,.77,.11,2.78,0x877865);
  P.quad([[x-3.755,y+2.72,z-1.39],[x-2.985,y+2.72,z-1.39],
    [x-2.985,y+2.72,z+1.39],[x-3.755,y+2.72,z+1.39]],[0,-1,0],0x665749);
  P.uvy=.48;
  P.box(x-3.39,y+2.33,z,.51,.09,1.82,green);
  P.box(x-3.45,y+.055,z,.49,.22,1.82,0x9b8f79);
  for(const s of [-1,1]){
    P.box(x-3.26,y+1.82,z+s*1.46,.42,.11,.28,iron);
    G.cyl(x-3.35,y+1.93,z+s*1.46,.118,.27,0xffe4a0,8);
    P.cyl(x-3.35,y+2.2,z+s*1.46,.19,.14,iron,8,.055);
  }
  // Cast shadows under the gallery, copper roof seams and a vented finial.
  ring(h-1.26,2.78,2.91,.16,0xf4e3c7);
  ring(h-1.1,2.91,2.73,.14,iron);
  ring(h-.43,2.7,3.93,.13,green);
  ring(h-.12,3.93,3.95,.115,0xe6ce9b);
  ring(h+2.43,2.61,2.67,.11,iron);
  ring(h+2.54,2.67,2.51,.09,0x659083);
  for(let i=0;i<N;i++){
    const a=i*Math.PI*2/N;
    if(i%2===0){
      P.tube(...at(a,2.73,h-1.53),...at(a,3.69,h-.38),.125,.095,iron,6);
      P.tube(...at(a,2.75,h-.88),...at(a,3.45,h-.86+.46),.081,.063,green,6);
      P.cyl(...at(a,3.8,h),.079,.125,iron,7);
      P.cyl(...at(a,3.8,h+1.02),.057,.09,brass,7);
    }
    P.tube(...at(a,2.52,h+2.57),...at(a,.24,h+3.86),.036,.025,0x659083,5);
  }
  ring(h+2.5,2.6,.16,1.4,0x365e57);
  ring(h+3.76,.31,.31,.36,iron);
  for(let j=0;j<3;j++)ring(h+3.79+j*.105,.365,.3,.06,green);
  ring(h+4.12,.41,.05,.23,green);
  P.blob(x,h+4.29,z,.28,.29,.28,brass);
  ring(h+4.54,.033,.008,.63,iron);
  // The optic occupies the original lamp envelope.
  ring(h,.41,.34,.19,iron);
  ring(h+.18,.27,.21,.66,green);
  ring(h+.77,.23,.55,.19,brass);
  ring(h+.95,.55,.55,.06,iron);
  P.uvy=OPTIC;
  for(let i=0;i<17;i++){
    const radius=.46+.054*Math.sin((i+.5)*Math.PI/17);
    P.cyl(x,h+1+i/18,z,radius,.056,cream,N,radius-.024,{top:false});
  }
  P.uvy=.48;
  for(const j of [0,5,12,17])ring(h+.985+j/18,.534,.534,.035,brass);
  for(let i=0;i<6;i++)P.cyl(...at(i*Math.PI/3,.51,h+.99),.025,.97,iron,6);
  ring(h+1.96,.54,.29,.145,green);
  ring(h+2.1,.19,.19,.405,iron);
}


function beaconWindow(P,G,at,a,r,y){
  // A framed slit set tangent to the taper, with a projecting sill.
  const pane=(B,u,v,w,h,d,col)=>{
    const pt=(s,t)=>{const p=at(a,r+d-t*.04,y+t);p[0]-=s*Math.sin(a);p[2]+=s*Math.cos(a);return p;};
    B.quad([pt(u+w/2,v),pt(u-w/2,v),pt(u-w/2,v+h),pt(u+w/2,v+h)],[Math.cos(a),.04,Math.sin(a)],col);
  };
  pane(P,0,-.1,.88,1.19,.03,cream);
  pane(P,0,-.01,.65,1,.04,green);
  pane(G,0,.06,.51,.86,.05,0xb8c7ad);
  pane(P,0,.46,.53,.055,.06,green);
  pane(P,0,.05,.042,.89,.06,green);
  for(const t of [-.13,1.06]){
    const p=at(a,r+.025-t*.04,y+t);
    const u=.46*Math.sin(a),v=.46*Math.cos(a);
    P.tube(p[0]+u,p[1],p[2]-v,p[0]-u,p[1],p[2]+v,.105,.105,0xbda787,8,{bot:true});
  }
}

function beaconStep(I,at,i,a,b,y,h){
  const top=Math.min(y+.88,h+.88);
  I.tube(...at(a,.32,y),...at(a,2.14,y),.018,.018,brass,4);
  // Outer stringer conceals the open sides of the treads.
  I.quad([at(b,2.15,y-.25),at(a,2.15,y-.25),at(a,2.15,y),at(b,2.15,y)],
    [Math.cos(a),0,Math.sin(a)],green);
  // Close the vertical gaps between consecutive undersides.
  if(i)I.quad([at(a,.3,y-.4),at(a,2.15,y-.4),at(a,2.15,y-.25),at(a,.3,y-.25)],
    [-Math.sin(a),0,Math.cos(a)],0x716a5f);
  if(i%2===0)I.cyl(...at(a,2.115,y-.07),.029,.97,iron,6);
  I.tube(...at(a,2.115,top),...at(b,2.115,Math.min(top+.15,h+.88)),.046,.046,0x926038,7);
}

function beaconHouse(P,G,x,y,z){
  P.uvy=CLADDING;
  P.box(x,y-.6,z,7.2,3.4,5.2,0xeee1c7);
  P.uvy=TILES;
  P.roof(x,y+2.8,z,7.6,1.9,5.6,0xb45035,true,0xeee1c7);
  // The gables use the same horizontal boards as the walls.
  for(let i=P.uv.length-15;i<P.uv.length;i+=2)P.uv[i]=CLADDING;
  P.uvy=STONEWORK;
  P.box(x,y-.6,z,7.32,.98,5.32,0x988872);
  P.box(x+2.2,y+3.5,z-1.2,.6,1.6,.6,0xb88668);
  P.uvy=.48;
  P.box(x+2.2,y+5.07,z-1.2,.79,.12,.79,0x705f53);
  P.quad([[x+1.805,y+5.07,z-1.595],[x+2.595,y+5.07,z-1.595],
    [x+2.595,y+5.07,z-.805],[x+1.805,y+5.07,z-.805]],[0,-1,0],0x705f53);
  for(const s of [-1,1]){
    P.cyl(x+2.2+s*.16,y+5.17,z-1.2,.118,.31,0xa45837,9);
    P.cyl(x+2.2+s*.16,y+5.43,z-1.2,.14,.065,0xc08360,9);
    P.box(x,y+2.69,z+s*2.76,7.75,.14,.15,green);
    P.box(x+s*3.69,y+2.64,z,.27,.18,5.48,green);
    P.box(x+s*3.82,y+3.12,z,.045,.72,.72,green);
    for(let i=0;i<7;i++)P.box(x+s*3.85,y+3.16+i*.094,z,.08,.047,.63,0x779184);
    for(const t of [-1,1]){
      P.box(x+s*3.57,y+.37,z+t*2.57,.18,2.34,.18,green);
      P.tube(x+s*3.8,y+2.76,z+t*2.83,x+s*3.8,y+4.71,z,.105,.105,cream,6,{bot:true});
    }
    P.cyl(x+s*3.44,y-.12,z+s*2.69,.055,2.91,0x506963,7);
  }
  P.tube(x-3.94,y+4.7,z,x+3.94,y+4.7,z,.11,.11,0xda8860,8,{bot:true});
  // Frames on the gable ends and both long walls.
  for(const s of [-1,1])for(const end of [true,false])for(const off of end?[-1.68,1.68]:[-1.84,1.55]){
    const box=(B,u,v,d,w,h,t,c)=>{
      if(end)B.box(x+s*(3.6+d),y+v,z+off+u,t,h,w,c);
      else B.box(x+off+u,y+v,z+s*(2.6+d),w,h,t,c);
    };
    box(P,0,.85,.035,1.06,1.24,.11,green);
    box(G,0,.95,.092,.87,1.04,.025,0xc7cfbe);
    for(const t of [-1,1]){
      box(P,t*.436,.93,.115,.064,1.08,.055,cream);
      box(P,0,1.44+t*.52,.115,.88,.066,.055,cream);
      box(P,t*.644,.88,.051,.235,1.17,.094,green);
      for(let j=0;j<7;j++)box(P,t*.644,.98+.145*j,.101,.19,.035,.04,0x49756d);
    }
    box(P,0,1.43,.115,.88,.045,.055,cream);
    box(P,0,.96,.115,.045,1,.055,cream);
    box(P,0,.8,.098,1.15,.095,.28,cream);
  }
  P.box(x+3.62,y,z,.1,2.29,1.32,cream);
  P.box(x+3.7,y,z,.09,2.16,1.09,green);
  for(let i=0;i<6;i++)P.box(x+3.76,y+.095,z+(i-2.5)*.155,.04,1.17,.144,0x426f62);
  G.box(x+3.765,y+1.4,z,.04,.61,.87,0xbec7b6);
  P.box(x+3.8,y+1.66,z,.05,.055,.88,green);
  P.box(x+3.8,y+1.39,z,.05,.63,.05,green);
  P.blob(x+3.81,y+.99,z+.36,.1,.1,.1,brass);
  P.box(x+3.85,y-.12,z,.61,.25,1.45,0xb09e86);
  P.box(x+3.77,y+2.29,z,.51,.1,1.65,green);
  P.cyl(x+3.76,y+2.39,z+.8,.148,.08,iron,8);
  G.cyl(x+3.76,y+2.47,z+.8,.105,.185,0xffe5b1,8);
  P.cyl(x+3.76,y+2.655,z+.8,.152,.13,iron,8,.055);
  const bx=x+4.6,bz=z+3.2;
  for(const s of [-1,1]){
    for(const t of [-1,1])P.box(bx+s*.68,y-.12,bz+t*.18,.08,.53,.08,iron);
    P.box(bx+s*.68,y+.38,bz+.24,.065,.6,.072,iron);
  }
  for(let i=0;i<4;i++)P.box(bx,y+.386,bz-.18+i*.12,1.8,.064,.105,0x975e3a);
  for(let i=0;i<3;i++)P.box(bx,y+.51+i*.16,bz+.2,1.8,.13,.056,0xa77149);
}

function beaconGround(L,P,T){
  const V=new GB(),r=rng(1887),cache=new Map(),gy=(x,z)=>v2Drawn(x,z,cache);
  const bed=(x,z,s)=>gardenBed(V,x,gy(x,z)-.06,z,s,Math.floor(r()*65535),r()<.38);
  // Keep the road end, swing around the north wall and meet the plinth.
  const route=L.path.slice(2).reverse();
  for(const [u,v] of [[-22,1.8],[-21.4,.94],[-20.9,-.48],[-19.8,-1.71],[-18.2,-2.24],
    [-14,-2.39],[-11.3,-2.1],[-9.1,-1.39],[-6.7,-.23],[-4.52,0]])route.push([L.x+u,L.z+v]);
  let prev;
  P.uvy=GRAVEL;
  for(let i=1;i<route.length;i++){
    const [ax,az]=route[i-1],[bx,bz]=route[i],dx=bx-ax,dz=bz-az;
    const len=Math.hypot(dx,dz),n=Math.ceil(len/.42);
    for(let j=i===1?0:1;j<=n;j++){
      const x=ax+dx*j/n,z=az+dz*j/n;
      const across=t=>{
        const u=x-dz/len*t,v=z+dx/len*t;
        return [u,gy(u,v)+.032,v];
      };
      const row=[-.86,-.61,0,.61,.86].map(t=>across(t*(.93+r()*.15)));
      if(prev)for(let k=0;k<4;k++){
        const edge=k===0||k===3;
        P.quad([prev[k],prev[k+1],row[k+1],row[k]],[0,1,0],edge?0xab966e:0xd2bd97);
      }
      prev=row;
      if(r()<.47){
        const [u,,v]=across((r()<.5?-1:1)*(.84+r()*.26));
        slab(T,0,0,gy,r,u,v,.08+r()*.14,.075+r()*.11,.05+r()*.058,r()*6,0xa7987c);
      }
      if(x>L.x-35&&x<L.x-8&&r()<.52){
        const [u,,v]=across((r()<.5?-1:1)*(1.11+r()*.5));
        bed(u,v,.24+r()*.34);
      }
    }
  }
  P.uvy=.48;
  for(const [u,v] of [[-19,3.7],[-18.8,.1],[-15,5],[-12.4,5.05],[-12,-.98],[-23,-1.8],[-4,-3.1],[-4.1,3.3],[3.9,3.2],[2.2,-4.4]]){
    for(let j=0;j<8;j++){
      const x=L.x+u+(r()-.5)*2.2,z=L.z+v+(r()-.5)*1.2;
      if(Math.hypot(x-L.x,z-L.z)>4.53)bed(x,z,.34+r()*.54);
    }
  }
  // Broken shelves along the seaward bank. Sample the actual rendered
  // surface under each corner, including where it crosses a chunk edge.
  for(const [a,radius] of [[-2.1,23],[-1.59,18],[-1.28,31],[-.89,23],[-.46,16],[-.12,29],
    [.24,21],[.54,33],[.93,19],[1.41,25],[1.8,19],[2.18,31]]){
    const c=Math.cos(a),s=Math.sin(a);
    for(let j=0;j<18;j++){
      const u=radius+r()*6,v=(r()-.5)*11;
      const x=L.x+c*u-s*v,z=L.z+s*u+c*v;
      const scale=j<4?1.6+r()*1.75:.23+r()*.93;
      if(gy(x,z)<.12)continue;
      slab(T,0,0,gy,r,x,z,scale*.64,scale,scale*(.31+r()*.35),a+r()*.48,
        shade(j%3?0x968974:0x787672,.82+r()*.35));
      if(j>=4)bed(x-c*scale,z-s*scale,.39+r()*.81);
    }
  }
  return gardenMesh(V);
}

// Blend out the hollow cone at grazing angles, strongest on the axis.
function softenBeam(m){
  m.onBeforeCompile=sh=>{
    sh.vertexShader='varying float beamWeight;\n'+sh.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      beamWeight=abs(dot(normalize(normalMatrix*normal),normalize(mvPosition.xyz)));`);
    sh.fragmentShader='varying float beamWeight;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.a*=smoothstep(.06,.88,beamWeight);`);
  };
}

export {beaconArt,beaconMaterial,beaconTower,beaconWindow,beaconStep,beaconHouse,beaconGround,softenBeam,WHITEWASH};

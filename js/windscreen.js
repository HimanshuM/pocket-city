/* ---------- windscreen and automatic wipers ---------- */
import * as THREE from 'three';
import {OPT,clamp} from './util.js';
import {GB} from './geometry.js';
import {player} from './player.js';
import {dayLit} from './daynight.js';
import {rain,rainLines,storm} from './weather.js';
/* One assembly for the car being driven. Local X runs across the glass,
   Y runs up its slope in metres, Z points back into the cabin. */

const parkAngle=.064,sweepAngle=1.39,inner=.17;
let windscreen=null;

// The blade carrier bridges two pressure points above the rubber strip.
// A raised arm connects its centre clip to the drive spindle.
function bladeGeometry(r){
  const B=new GB(),rubber=0x0a0e12,steel=0x242c35,edge=0x53606b;
  const x=-r*(1+inner)/2,len=r*(1-inner);
  B.box(x,-.004,-.006,len,.008,.009,rubber);
  B.box(x,-.006,-.012,len,.012,.006,steel);
  B.box(x,.004,-.014,len-.015,.002,.002,edge);
  for(const s of [-1,1]){
    B.tube(x+s*len*.33,0,-.014,x+s*.024,0,-.021,.004,.006,steel,5);
    B.box(x+s*len*.33,-.007,-.014,.018,.014,.012,rubber);
  }
  B.box(x,-.011,-.024,.057,.022,.021,rubber);
  B.box(x,-.006,-.036,.03,.012,.004,edge);
  B.tube(0,0,-.003,0,0,-.029,.021,.016,rubber,12);
  B.tube(0,0,-.03,0,0,-.037,.01,.009,steel,6);
  B.tube(0,0,-.025,-.23*r,-.019,-.029,.014,.009,steel,6);
  B.tube(-.23*r,-.019,-.029,x,0,-.03,.009,.005,steel,6);
  return B.build();
}

function glassMaterial(){
  return new THREE.ShaderMaterial({
    side:THREE.DoubleSide,extensions:{derivatives:true},transparent:true,depthWrite:false,
    uniforms:{paneSize:{value:new THREE.Vector3()},pivots:{value:new THREE.Vector4()},
      dash:{value:new THREE.Vector4()},wipe:{value:new THREE.Vector4()},
      prior:{value:new THREE.Vector2()},light:{value:1},fine:{value:true},reflectDash:{value:true}},
    vertexShader:`
      varying vec2 p;
      varying vec3 ray;
      void main(){
        p=position.xy;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        ray=eye.xyz*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 ray;
      uniform vec3 paneSize;
      uniform vec4 pivots,dash,wipe;
      uniform vec2 prior;
      uniform float light;
      uniform bool fine,reflectDash;

      // Invert the motor's cosine sweep. The last pass may be on the
      // outbound stroke, the return, or the return of the previous cycle.
      float sinceBlade(vec2 d){
        float r=length(d)/pivots.w;
        if(r<${inner}||r>1.)return 8.;
        float a=(atan(d.y,-d.x)-${parkAngle})/${sweepAngle};
        if(a<0.||a>1.)return 8.;
        float t=acos(1.-2.*a)*.15915494;
        float phase=wipe.x;
        if(phase<t)return phase*wipe.y+prior.x+t*prior.y;
        float last=phase>=1.-t?1.-t:t;
        return (phase-last)*wipe.y;
      }
      vec3 hash(vec2 v){
        vec3 q=fract(v.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.xxy+q.yzz)*q.zyx);
      }
      // Drops form at staggered times, bead, then run down the slope.
      // Return a dark rim and a small sky highlight for each bead.
      vec2 drops(vec2 uv,float age,float scale,float flow){
        vec2 grid=uv*scale;
        vec3 h=hash(floor(grid));
        float t=fract(wipe.z*(.18+.14*h.z)+h.x);
        float slide=smoothstep(.54,.99,t)*flow;
        vec2 q=fract(grid)-vec2(.2+.6*h.y,.59+.18*h.x-slide*.41);
        float radius=(.035+.091*h.z)*smoothstep(.0,.24,t);
        vec2 b=q/vec2(1.,1.08+.68*slide);
        float aa=max(.012,fwidth(grid.x)*.55);
        float depth=length(b);
        float amount=smoothstep(.04,.64,age)*(1.-smoothstep(.87,1.,t))*smoothstep(.02,.24,t);
        float bead=1.-smoothstep(radius-aa,radius+aa,depth);
        float shine=1.-smoothstep(.0,radius*.63+aa,length(b-vec2(-.32,.42)*radius));
        float trail=(1.-smoothstep(.006,.019+aa,abs(q.x)))*step(.0,q.y)*(1.-smoothstep(.0,.43,q.y))*slide;
        return amount*vec2(bead,shine+trail*.28);
      }
      void main(){
        float t=p.y/paneSize.z;
        float edge=min(mix(paneSize.x,paneSize.y,t)-abs(p.x),min(p.y,paneSize.z-p.y));
        float seal=1.-smoothstep(.009,.012,edge);
        float dots=length(fract(p*126.)-.5);
        seal=max(seal,(1.-smoothstep(.15,.34,dots))*(1.-smoothstep(.013,.038,edge)));
        vec3 dir=normalize(ray);
        float grazing=pow(1.-abs(dir.z),3.);
        float shade=smoothstep(.75,1.,t);
        vec3 colour=vec3(.32,.52,.65)*(.38+.62*light);
        float alpha=.028+.086*shade+.105*grazing;
        if(gl_FrontFacing&&reflectDash){
          // Mirror the viewing ray into the cabin and intersect the top
          // of the dashboard. Use its seam and instrument hood silhouette.
          float dy=dir.y*dash.x+dir.z*dash.y;
          float travel=(p.y*dash.x-dash.z)/max(.001,-dy);
          vec2 hit=vec2(p.x,p.y*dash.y)+travel*vec2(dir.x,dir.y*dash.y-dir.z*dash.x);
          float lip=dash.w+.087*(1.-smoothstep(.15,.23,abs(hit.x+.37)));
          float reflection=step(.0,travel)*step(.0,hit.y)*(1.-smoothstep(lip-.025,lip+.025,hit.y));
          float seam=1.-smoothstep(.002,.01,abs(hit.y-lip+.026));
          alpha+=reflection*(.042+.066*seam)*light;
        }
        if(wipe.w>.001){
          float age=min(sinceBlade(p-pivots.xz),sinceBlade(p-pivots.yz));
          vec2 water=drops(p,age,26.,1.);
          if(fine)water+=.56*drops(p,age,58.,.25);
          float film=wipe.w*smoothstep(.0,1.6,age);
          alpha+=.07*film;
          float dark=clamp(water.x*wipe.w,0.,1.);
          float bright=clamp(water.y*wipe.w,0.,1.);
          colour=mix(colour,vec3(.025,.07,.1),dark);
          colour=mix(colour,vec3(.8,.93,1.)*(.53+.47*light),bright);
          alpha+=.52*dark+.52*bright;
        }
        gl_FragColor=vec4(mix(colour,vec3(.014,.022,.029),seal),min(1.,alpha+seal));
      }`
  });
}

function fitWindscreen(c){
  const {yb,zf,yr,rf,wb,wr,side}=c.T.screen;
  const lower=wb-side,upper=wr-side,height=Math.hypot(yr-yb,rf-zf);
  const base=(c.type==='van'||c.T.cockpit) ? .04 : Math.min(.12,.125*height);
  // The narrow city car needs a single long blade to reach eye level.
  // Bound its tip circle by the slanted pillar and the top rail.
  const single=c.type==='city',taper=Math.max(0,(lower-upper)/height);
  const margin=base*taper+.036,scale=Math.hypot(1,taper);
  const right=Math.min(lower-.055,upper-.015);
  const radius=Math.min(((single?right:0)+lower-margin)/scale,height-base-.048);
  const left=radius*scale-lower+margin;
  if(!windscreen){
    const pane=new THREE.Mesh(new THREE.BufferGeometry(),glassMaterial());
    pane.renderOrder=4;
    const steel=new THREE.MeshLambertMaterial({vertexColors:true,emissive:0x040609});
    const blades=[new THREE.Mesh(undefined,steel),new THREE.Mesh(undefined,steel)];
    pane.add(...blades);
    windscreen={pane,blades};
  }
  const {pane,blades}=windscreen,geo=pane.geometry,u=pane.material.uniforms;
  if(!geo.attributes.position){
    geo.setIndex([0,1,2,0,2,3]);
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(12),3));
    geo.userData.shared=true;
  }
  geo.attributes.position.array.set([-lower,0,0,lower,0,0,upper,height,0,-upper,height,0]);
  geo.attributes.position.needsUpdate=true;
  geo.computeBoundingSphere();
  pane.position.set(0,yb,zf);
  pane.rotation.x=Math.atan2(rf-zf,yr-yb);
  if(windscreen.radius!==radius){
    blades[0].geometry.dispose();
    blades[0].geometry=blades[1].geometry=bladeGeometry(radius);
  }
  blades[0].position.set(left,base,0);
  blades[1].visible=!single;
  blades[1].position.set(right,base,0);
  u.paneSize.value.set(lower,upper,height);
  u.pivots.value.set(left,single?left:right,base,radius);
  const seat=c.T._drv.seat;
  u.dash.value.set((yr-yb)/height,(rf-zf)/height,seat.wheelY+.036-yb,(c.T.cockpit?-.315:seat.wheelZ-.18)-zf);
  Object.assign(windscreen,{car:c,height,radius,phase:1,idle:8,period:1,time:0,wet:rainLines.visible?rain:0});
  c.rig.add(pane);
}

function updateWindscreen(dt){
  const c=player.car;
  const active=c?.drv&&c.T.screen&&c.gs?.ow===c.rig.children[0].geometry;
  if(windscreen?.car&&(!active||windscreen.car!==c)){
    windscreen.car.rig.remove(windscreen.pane);
    windscreen.car=null;
  }
  if(!active)return;
  if(!windscreen?.car)fitWindscreen(c);
  const w=windscreen,u=w.pane.material.uniforms,intensity=rainLines.visible?rain:0;
  w.time+=dt;
  w.wet+=clamp(intensity-w.wet,-dt*.45,dt*.8);
  // Always finish the return stroke. Change speed only at the park stop.
  if(w.phase===1){
    w.idle=Math.min(8,w.idle+dt);
    if(intensity>.02&&w.idle>=Math.max(0,.68-intensity)*3){
      u.prior.value.set(w.idle,w.period);
      w.period=1.48-.36*intensity-.27*storm;
      w.phase=0;
      w.idle=0;
    }
  }
  w.phase=Math.min(1,w.phase+dt/w.period);
  const angle=parkAngle+sweepAngle*(.5-.5*Math.cos(2*Math.PI*w.phase));
  for(const blade of w.blades)blade.rotation.z=-angle;
  u.wipe.value.set(w.phase+w.idle/w.period,w.period,w.time,w.wet);
  u.light.value=dayLit;
  u.fine.value=!!OPT.weather;
  u.reflectDash.value=!!OPT.refl;
}

export {windscreen,updateWindscreen};

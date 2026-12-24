/* One pair of illuminated panels for the current driver. Parked cars and traffic
   keep using the cabin atlas. Keep the mesh separate from disposable car parts. */
import * as THREE from 'three';
import {clamp} from './util.js';
import {scene} from './renderer.js';
import {instrumentGeometry} from './instrumenttrim.js';
import {cabinStyle} from './cabinstyle.js';
import {cabinArt} from './cabindetail.js';
import {CAB} from './carparts.js';
import {cam} from './player.js';
import {map} from './hud.js';
import {motor} from './audio.js';

let instruments=null;
function makeInstruments(){
  const faces=document.createElement('canvas'),canvas=document.createElement('canvas');
  const scale=1.5;
  faces.width=256*scale;canvas.width=512*scale;faces.height=canvas.height=128*scale;
  const bg=faces.getContext('2d');
  bg.scale(scale,scale);bg.translate(-256,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
  const material=new THREE.MeshLambertMaterial({map:texture,vertexColors:true});
  material.onBeforeCompile=sh=>{
    sh.uniforms.dashNight=CAB.u.cabNight;
    sh.vertexShader='varying vec3 trimNormal;\n'+sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntrimNormal=normalMatrix*normal;');
    sh.fragmentShader='varying vec3 trimNormal;uniform float dashNight;\n'+sh.fragmentShader
      .replace('#include <map_fragment>',`if(vUv.x>=0.){
        vec3 lcd=texture2D(map,vUv).rgb;
        vec3 dim=mix(vec3(1.),vec3(.65,.78,.86),dashNight);
        float glass=.055*smoothstep(.42,1.,vUv.y)*(1.-dashNight);
        gl_FragColor=vec4(lcd*dim+glass*vec3(.7,.9,1.),1.);
        return;
      }`)
      .replace('#include <envmap_fragment>',`{
        float metal=step(-2.5,vUv.x)*(1.-step(-1.5,vUv.x));
        float glow=1.-step(-2.5,vUv.x);
        vec3 fill=mix(vec3(.14),vec3(.11,.25,.35),dashNight);
        float glint=pow(max(0.,dot(normalize(trimNormal),vec3(-.24,.59,.77))),10.);
        outgoingLight=outgoingLight*.72+diffuseColor.rgb*(fill+metal*.14+glow*.58);
        outgoingLight+=vec3(.7,.88,1.)*glint*(.09+metal*.25)*(1.-.65*dashNight);
      }`);
  };
  const mesh=new THREE.Mesh(new THREE.BufferGeometry(),material);
  const g=canvas.getContext('2d');g.scale(scale,scale);
  mesh.matrixAutoUpdate=false;
  scene.add(mesh);
  return {mesh,texture,faces,g,car:null,seat:null,elapsed:0};
}
function paintInstruments(display,c){
  const {g,faces,style}=display;
  const speed=Math.abs(c.v)*3.6;
  g.drawImage(faces,0,0,256,128);
  for(const [x,f] of [[64,motor.rpm/8000],[192,speed/200]]){
    const a=(clamp(f,0,1)-.5)*4.76;
    g.save();g.translate(x,64);g.scale(.85,1);g.rotate(a);
    g.beginPath();g.moveTo(-2.6,10);g.lineTo(-.9,-48);g.lineTo(.9,-48);g.lineTo(2.6,10);
    g.fillStyle=style.rim==='classic'?'#9b1a12':'#ff582c';g.fill();
    g.fillStyle='#ffc081';g.fillRect(-.6,-47,1.2,43);
    g.fillStyle='#dce8ed';g.beginPath();g.arc(0,0,4,0,Math.PI*2);g.fill();g.restore();
  }
  if(c.ind&&c.indOn){
    g.fillStyle='#43ff98';
    for(const s of [-1,1])if(c.ind===s||c.ind===2){
      g.beginPath();g.moveTo(128+s*22,10);g.lineTo(128+s*12,2);g.lineTo(128+s*12,18);g.fill();
      g.fillRect(128+s*3,7,s*10,6);
    }
  }
  g.fillStyle='#09141f';g.fillRect(256,0,256,128);
  g.fillStyle='#345062';g.fillRect(383,7,1,114);
  g.fillStyle='#192e3a';g.fillRect(400,92,95,31);
  if(map.width&&map.height)g.drawImage(map,258,2,124,124);
  g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#efffff';g.font='bold 58px sans-serif';g.fillText(String(Math.round(speed)),447,38,120);
  g.fillStyle=style.accent;g.font='bold 19px sans-serif';g.fillText('km/h',447,76);
  g.fillStyle=motor.gear?'#72ffcf':'#ffad63';g.font='bold 28px sans-serif';
  g.fillText(!motor.gear?(motor.rpm?'START':'OFF'):c.rev||c.v<-.3?'R':'D'+motor.gear,447,108);
  display.texture.needsUpdate=true;
}
function updateInstruments(dt){
  if(!cam.driverOn){
    if(instruments){instruments.mesh.visible=false;instruments.car=null;}
    return;
  }
  const c=cam.driver,d=instruments||(instruments=makeInstruments()),mesh=d.mesh;
  if(d.car!==c){
    const seat=c.T._drv.seat;
    if(d.seat!==seat){
      mesh.geometry.dispose();
      d.style=cabinStyle(c.type);
      cabinArt(d.faces.getContext('2d'),false,d.style);
      mesh.geometry=instrumentGeometry(seat,c.type==='roadster',d.style);
      d.seat=seat;
    }
    mesh.visible=true;d.car=c;d.elapsed=.05;
  }
  mesh.matrix.copy(c.rig.matrixWorld);mesh.matrixWorldNeedsUpdate=true;
  d.elapsed+=dt;
  if(d.elapsed>=.05){paintInstruments(d,c);d.elapsed%=.05;}
}
export {instruments,makeInstruments,paintInstruments,updateInstruments};

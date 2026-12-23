/* One pair of illuminated panels for the current driver. Parked cars and traffic
   keep using the cabin atlas. Keep the mesh separate from disposable car parts. */
import * as THREE from 'three';
import {clamp} from './util.js';
import {scene} from './renderer.js';
import {cabinArt,instrumentFaces} from './cabindetail.js';
import {cam} from './player.js';
import {map} from './hud.js';
import {motor} from './audio.js';

let instruments=null;
function makeInstruments(){
  const faces=document.createElement('canvas'),canvas=document.createElement('canvas');
  faces.width=256;canvas.width=512;faces.height=canvas.height=128;
  const bg=faces.getContext('2d');
  bg.translate(-256,0);cabinArt(bg,false);
  const texture=new THREE.CanvasTexture(canvas);
  texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(24),3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute([
    0,0,.499,0,.499,1,0,1, .501,0,1,0,1,1,.501,1],2));
  geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:texture}));
  mesh.matrixAutoUpdate=false;
  scene.add(mesh);
  return {mesh,texture,faces,g:canvas.getContext('2d'),car:null,elapsed:0};
}
function paintInstruments(display,c){
  const {g,faces}=display;
  const speed=Math.abs(c.v)*3.6;
  g.drawImage(faces,0,0);
  for(const [x,f] of [[64,motor.rpm/8000],[192,speed/200]]){
    const a=(clamp(f,0,1)-.5)*4.76;
    g.save();g.translate(x,64);g.rotate(a);
    g.beginPath();g.moveTo(-3,9);g.lineTo(0,-49);g.lineTo(3,9);g.fillStyle='#ff512c';g.fill();
    g.fillStyle='#dce8ed';g.beginPath();g.arc(0,0,4,0,Math.PI*2);g.fill();g.restore();
  }
  if(c.ind&&c.indOn){
    g.fillStyle='#43ff98';
    for(const s of [-1,1])if(c.ind===s||c.ind===2){
      g.beginPath();g.moveTo(128+s*38,15);g.lineTo(128+s*21,4);g.lineTo(128+s*21,26);g.fill();
      g.fillRect(128+s*5,10,s*17,10);
    }
  }
  g.fillStyle='#0b1c29';g.fillRect(256,0,256,128);
  if(map.width&&map.height)g.drawImage(map,258,2,124,124);
  g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#efffff';g.font='bold 58px sans-serif';g.fillText(String(Math.round(speed)),447,38,120);
  g.fillStyle='#84cfde';g.font='bold 19px sans-serif';g.fillText('km/h',447,76);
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
    const pos=mesh.geometry.attributes.position;
    const panels=instrumentFaces(c.T._drv.seat,c.type==='roadster');
    let i=0;
    for(const panel of panels)for(const [x,y,z] of panel)pos.setXYZ(i++,x,y,z+.002);
    pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();
    mesh.visible=true;d.car=c;d.elapsed=.05;
  }
  mesh.matrix.copy(c.rig.matrixWorld);mesh.matrixWorldNeedsUpdate=true;
  d.elapsed+=dt;
  if(d.elapsed>=.05){paintInstruments(d,c);d.elapsed%=.05;}
}
export {instruments,makeInstruments,paintInstruments,updateInstruments};

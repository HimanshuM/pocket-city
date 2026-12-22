/* Stable adult appearances for both the skeletons and the instanced crowd.
   These choices never draw from the simulation's random sequence. */
import {fadeSkin} from './crowddetail.js';
import {streetStyle} from './streetmotion.js';
import * as THREE from 'three';
import {hash2,pick,rng,SHIRTS,PANTS} from './util.js';

// The reference swatch compensates for the light already in each skin map.
const styles=[
  ['walker',0x633c2b,[0x603924,0x784730,0x905737,0xa96945]],
  ['resident',0xd4a27f,[0x9d6041,0xbf805a,0xd8a076,0xe3b692]],
  ['elder',0xebbe99,[0xae704c,0xc78d64,0xe4ac86,0xf2c8a5]],
  ['runner',0x693c2b,[0x613425,0x78422f,0x97563b,0xac7049]],
  ['visitor',0xd0a78d,[0x955c3a,0xba7b54,0xd69c71,0xe7bb98]],
  ['neighbour',0xdcb79e,[0xa5694a,0xbf845e,0xd8a07b,0xedc6a7]]
];
const shirts=[0x287575,0xc44c32,0xede5cf,0x2d527e,0x965880,0xf0af39,0x6d93a4,0x99374c,
  0x427252,0x394150,0xe29576,0x8375a2,0x96cfc6,0x617242,0xc9d0dd,0x188aa3];
const trousers=[0x364359,0x75533f,0xa78e67,0x464045,0x476986,0x5a6856,0x27303b,0x93877a];
const roots=[0x241b18,0x492f20,0x211d1e,0x613928,0x352721,0x84583e,0xa88052];
const greys=[0xc4bbae,0x746b62,0x544944,0x988c7f,0xd1d0c9];

function citizenLook(m){
  const [shirt,pants,skin,hair]=m.col;
  const key=m.styleSeed??hash2(skin.getHex()^pants.getHex(),hair.getHex());
  const r=rng(hash2(key,619)),variant=key%styles.length;
  const [name,base,tones]=styles[variant],older=name==='elder'||name==='neighbour';
  const tone=new THREE.Color(pick(tones,r)),colour=new THREE.Color(pick(older?greys:roots,r));
  const top=SHIRTS.includes(shirt.getHex())?new THREE.Color(pick(shirts,r)):shirt;
  const legs=top!==shirt&&PANTS.includes(pants.getHex())?new THREE.Color(pick(trousers,r)):pants;
  const height=.9+r()*.135,width=.9+r()*.22;
  const gain=tone.clone().convertSRGBToLinear(),ref=new THREE.Color(base).convertSRGBToLinear();
  gain.setRGB(gain.r/ref.r,gain.g/ref.g,gain.b/ref.b);
  const scale=new THREE.Vector3(width,height,.94+r()*.15);
  // Keep the original pinstripes, jacket lapels and work uniforms clear.
  const pattern=top===shirt||name==='walker'||name==='elder'?0:Math.max(0,Math.floor(r()*6)-2);
  return {variant,motion:streetStyle(key),col:[top,legs,tone,colour],scale,
    skin:gain,
    pattern,hairSize:[1.27,1.15,1.08,1.11,1.08,1.19][variant],
    shortSleeves:![0,2].includes(variant),shorts:variant===3};
}

// Shirts overlap the waistband and a cuff can hang below the belt.
// Classify connected fabric panels once in the shared bind geometry.
function markPanels(g){
  if(g.attributes.jacket)return;
  const pos=g.attributes.position,idx=g.index.array;
  const parent=Uint32Array.from({length:pos.count},(_,i)=>i);
  function find(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  for(let i=0;i<idx.length;i+=3){
    const root=find(idx[i]);
    parent[find(idx[i+1])]=root;
    parent[find(idx[i+2])]=root;
  }
  const upper=new Uint8Array(pos.count);
  for(let i=0;i<pos.count;i++)if(pos.getY(i)>1.06)upper[find(i)]=1;
  for(let i=0;i<pos.count;i++)upper[i]=upper[find(i)];
  g.setAttribute('jacket',new THREE.BufferAttribute(upper,1));
}

// A pooled skeleton owns its colour uniforms. The maps, geometry and
// shader program remain shared even when two people wear the same cut.
function streetMaterials(model){
  const top={value:new THREE.Color()},legs={value:new THREE.Color()},pattern={value:0};
  const skin=[],hair=[],original=[];
  model.root.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    const base=o.material,mat=base.clone();
    original.push([o,base,mat]);
    mat.onBeforeCompile=base.onBeforeCompile;
    if(base.name==='face'||base.name==='skin')skin.push(mat);
    if(base.name==='hair'){
      hair.push(mat);
      mat.onBeforeCompile=s=>{
        base.onBeforeCompile(s);
        s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          float strands=dot(diffuseColor.rgb/max(vec3(.001),diffuse),vec3(.299,.587,.114));
          diffuseColor.rgb=diffuse*(.59+.85*sqrt(strands))+vec3(.055*strands);`);
      };
    }
    if(base.name!=='outfit')return;
    markPanels(o.geometry);
    mat.onBeforeCompile=s=>{
      base.onBeforeCompile(s);
      Object.assign(s.uniforms,{topDye:top,legDye:legs,clothPattern:pattern});
      s.vertexShader='attribute float jacket; varying vec2 garment;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ngarment=vec2(jacket,position.y);');
      s.fragmentShader='varying vec2 garment; uniform vec3 topDye,legDye; uniform float clothPattern;\n'+
        s.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          float lightness=dot(diffuseColor.rgb,vec3(.299,.587,.114));
          float folds=clamp(.23+2.15*sqrt(lightness),.28,1.62);
          vec3 dye=mix(legDye,topDye,garment.x);
          float h=garment.y;
          float ink=0.;
          if(clothPattern>2.5)ink=1.-smoothstep(.009,.014,abs(fract(h*10.)-.5)*.1);
          else if(clothPattern>1.5)ink=1.-smoothstep(.035,.04,abs(h-1.31));
          else if(clothPattern>.5)ink=1.-smoothstep(.007,.011,abs(h-1.32));
          vec3 trim=mix(vec3(.87,.78,.61),vec3(.044,.084,.13),step(.49,topDye.g));
          dye=mix(dye,trim,.72*ink*smoothstep(1.07,1.10,h)*(1.-smoothstep(1.40,1.43,h)));
          diffuseColor.rgb=mix(dye*folds,diffuseColor.rgb,.1);`);
    };
  });
  const coverage={value:1};
  for(const [,,mat] of original)fadeSkin(mat,coverage);
  return {top,legs,skin,hair,pattern,original,coverage};
}
function fitCitizen(model,look){
  if(!look&&!model.street)return;
  const a=model.street??=streetMaterials(model);
  if(a.look===look&&!model.summer)return;
  for(const [mesh,base,mat] of a.original)mesh.material=look?mat:base;
  a.look=look;
  if(!look)return;
  for(const mat of a.skin)mat.color.copy(look.skin);
  for(const mat of a.hair)mat.color.copy(look.col[3]).convertSRGBToLinear();
  a.top.value.copy(look.col[0]).convertSRGBToLinear();
  a.legs.value.copy(look.col[1]).convertSRGBToLinear();
  a.pattern.value=look.pattern;
}
export {styles,citizenLook,fitCitizen};

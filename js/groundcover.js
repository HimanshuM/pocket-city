/* World-space ground cover and the walking trail share the surface shader's
   lighting, noise and distance fade. Nothing here adds a material per tile. */
import * as THREE from 'three';
import {detailed} from './visuals.js';
import gravel from '../art/rocky_trail.jpg?inline';
import soil from '../art/forest_ground_05.jpg?inline';
import leaves from '../art/leafy_grass.jpg?inline';

const terrainArt=detailed('terrain');
let maps;
function groundScans(){
  if(maps)return maps;
  const loader=new THREE.TextureLoader();
  function tile(src){
    const tex=loader.load(src);
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.anisotropy=2;
    return {value:tex};
  }
  return maps={groundStones:tile(gravel),groundEarth:tile(soil),groundLeaves:tile(leaves)};
}

if(terrainArt||detailed('beacon'))groundScans();
const coverGLSL=`
uniform sampler2D groundStones,groundEarth,groundLeaves;
vec3 outcrop(vec3 c){
#ifdef SD_DUNES
  // The north face uses marker 5. Project the grain up the cliff,
  // with fine cracks and darker mineral stains below the ledges.
  if(vSd>4.5){
    vec2 wall=vec2(vNlW.x+.26*vNlW.z,vNlW.y);
    vec4 chalk=texture2D(sdTex,wall*vec2(.16,.32));
    vec3 grit=texture2D(groundStones,wall*.48).rgb;
    float seams=texture2D(sdTex,wall*vec2(.095,.041)+.023*chalk.g).b;
    float streak=texture2D(sdTex,wall*vec2(.084,.008)).g;
    c*=.89+.32*chalk.g-.36*seams+.38*(grit.g-.45);
    return c*mix(vec3(.71,.69,.67),vec3(1.06,1.03,.98),smoothstep(.18,.72,streak));
  }
#endif
  vec2 q=vNlW.xz+vNlW.y*vec2(.18,.36);
  vec3 stone=texture2D(groundStones,q*.28).rgb;
  float bed=texture2D(sdTex,q*.056).g;
  float dust=smoothstep(.34,.71,bed+.24*(stone.g-.45));
  // Weathering follows the strata on steep faces. Dark fissures cross
  // the worn shelves, with fine gravel settling on the flatter sections.
  vec3 n=normalize(vNlN);
  float peak=smoothstep(95.,148.,vNlW.y)*(1.-smoothstep(52.,115.,length(vSdV)));
  vec3 worn=mix(c,stone*vec3(.87,.88,.89),.18+.61*dust);
  if(peak<.01)return worn;
  vec4 cracks=texture2D(sdTex,vNlW.xz*.235+vNlW.y*.051);
  vec2 strata=vec2(dot(vNlW.xz,vec2(.08,.05)),vNlW.y*.37+bed*.19+vNlW.x*.031);
  float layers=texture2D(sdTex,strata).g;
  float top=smoothstep(.5,.94,n.y);
  vec3 ledge=c*(.73+.53*layers+.55*(stone.r-.48));
  ledge*=1.-cracks.b*(.48+.21*top);
  ledge*=mix(vec3(.76,.8,.84),vec3(1.13,1.055,.94),smoothstep(.3,.68,bed));
  return mix(worn,mix(ledge,worn,top*dust*.65),peak);
}
vec3 groundCover(vec3 base,float cover,float edge){
  vec2 p=vNlW.xz;
  vec4 fine=texture2D(sdTex,p*.29),patches=texture2D(sdTex,p*.038);
  float wide=texture2D(sdTex,p*.0093).g;
  float noise=(patches.g-.5)*1.1+(fine.g-.5)*.7+(fine.r-.5)*.42;
  vec2 q=mat2(.4,.24,-.24,.4)*p;
  vec3 leaf=texture2D(groundLeaves,q).rgb;
  vec3 pebbles=texture2D(groundStones,p*.65).rgb;
  vec3 clay=texture2D(groundEarth,p*.54).rgb;
  float soil=mix(.25,.86,wide)+noise;
  float nearWeight=1.-smoothstep(42.,135.,length(vSdV));
  // Break up worn soil into patches of grit and dry earth. Stones accumulate
  // along the margins, with finer material on the most travelled line.
  float side=smoothstep(.28,.91,edge+noise*.54);
  float grit=smoothstep(.30,.94,soil+side*.32);
  vec3 dust=clay*vec3(1.8,1.84,1.93);
  vec3 gravel=mix(dust,pebbles*vec3(1.08,.96,.82),.19+grit*.73);
  gravel*=1.+noise*.36+(fine.r-.5)*.23;
  vec2 slope=sdSl(texture2D(sdNrm,p*.48));
  sdGrad=vec3(slope.x,0.,slope.y)*(.62+grit*.82);
#ifdef SD_PROP
  float rim=smoothstep(.56,1.12,edge+noise*.65+(leaf.g-.5)*.62);
  vec3 litter=leaf*vec3(.72,.85,.73);
  vec3 shoulder=mix(litter,pebbles*vec3(.91,.95,.99),smoothstep(79.,148.,vNlW.y));
  vec3 trail=mix(gravel*(1.05-.27*side),shoulder,rim);
  return mix(base,trail,nearWeight*.96);
#else
  float green=smoothstep(.005,.12,base.g-base.r);
  float forest=max(0.,cover),verge=max(0.,-cover);
  float worn=smoothstep(.28,.87,verge+noise*.73);
  float mulch=smoothstep(.23,.97,soil*.65+forest*.57);
  vec3 grass=leaf*mix(vec3(.73,1.28,.94),vec3(.96,1.11,.81),wide);
  vec3 floorCol=mix(leaf*vec3(.67,.84,.69),clay*vec3(1.25,1.37,1.28),.46);
  vec3 field=mix(grass,floorCol,mulch*(.24+.69*forest));
  field=mix(field,gravel*.91,worn);
  field*=.95+noise*.29+(fine.a-.5)*.24;
  return mix(base,field,green*(.24+.65*nearWeight));
#endif
}`;
export {terrainArt,groundScans,coverGLSL};

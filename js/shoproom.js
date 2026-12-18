/* One shared set of shop finishes. Everything is laid out in building-local metres,
   before twFrame rotates the room. No extra scene objects or per-shop materials. */
import * as THREE from 'three';
import {rng} from './util.js';
import {glowMat} from './textures.js';
import {renderer} from './renderer.js';

const panels=new Map();
let roomMat;
function roomAtlas(shops){
  const c=document.createElement('canvas'),r=rng(8731);
  c.width=2048;c.height=1024;
  const g=c.getContext('2d');
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  const palette=['#b7683d','#dabf81','#677e6c','#316375','#ae4840','#813734','#dfc69a','#56556b','#427477'];
  const pigment=()=>palette[Math.floor(r()*palette.length)];
  // The sixteen price boards come from the shop's actual inventory.
  Object.entries(shops).forEach(([name,def],i)=>{
    const x=i%4*512,y=Math.floor(i/4)*128;
    panels.set(name,[x,y,512,128]);
    g.save();g.translate(x,y);
    rect(0,0,512,128,'#172d2a');
    g.strokeStyle='#c79f60';g.lineWidth=2;g.strokeRect(6,6,500,116);
    g.textAlign='center';g.fillStyle='#fbe4af';g.font='bold 31px Georgia,serif';g.fillText(name,256,39);
    rect(30,27,117,1,'#c79f60');rect(365,27,117,1,'#c79f60');
    g.font='21px Georgia,serif';
    def.items.forEach(([label,price],j)=>{
      const u=25+j%2*244,v=j<2?75:105;
      g.textAlign='left';g.fillStyle='#fffae7';g.fillText(label,u,v,154);
      g.textAlign='right';g.fillStyle='#f4cd83';g.fillText('$'+price.toFixed(2),u+216,v);
    });
    g.restore();
  });
  // Four different rows per cabinet. The recess shading and tiny labels are
  // painted here so a full row of merchandise costs one face.
  for(let kind=0;kind<3;kind++)for(let j=0;j<4;j++){
    g.save();g.translate(kind*512,512+j*128);
    g.beginPath();g.rect(0,0,512,128);g.clip();
    rect(0,0,512,128,'#38261c');
    for(let x=4;x<499;){
      const w=kind===0?10+Math.floor(r()*19):kind===1?30:76;
      const h=62+Math.floor(r()*40),y=115-h,col=pigment();
      if(!kind){
        rect(x,y,w-1,h,col);rect(x+2,y,2,h,'#fff3');rect(x+w-4,y,3,h,'#0003');
        for(const t of [y+7,y+11,106])rect(x+1,t,w-3,2,'#dfbd77');
        rect(x+w*.4,y+20,3,h*.42,'#f8e3bc99');
      }else if(kind===1){
        rect(x+9,y,11,h,'#495834');rect(x+8,y,13,7,col);
        g.beginPath();g.roundRect(x+2,y+19,25,h-19,6);g.fillStyle=r()<.5?'#35482a':'#804a2a';g.fill();
        rect(x+2,69,25,31,'#e6cfa0');rect(x+6,78,17,10,col);rect(x+6,y+22,3,h-29,'#fff3');
      }else{
        for(let k=0;k<2;k++){
          const cy=95-k*34;
          g.fillStyle=r()<.5?'#d38a42':'#ebb366';
          g.beginPath();g.ellipse(x+33,cy,35,18,0,0,Math.PI*2);g.fill();
          for(let l=0;l<3;l++){
            g.beginPath();g.ellipse(x+17+l*16,cy-5,3,11,.6,0,Math.PI*2);g.fillStyle='#ffe5aa';g.fill();
          }
        }
      }
      x+=w;
    }
    const shadow=g.createLinearGradient(0,0,0,117);
    shadow.addColorStop(0,'#100602cd');shadow.addColorStop(.65,'#25140000');shadow.addColorStop(1,'#18070177');
    rect(0,0,512,118,shadow);rect(0,116,512,4,'#ca975f');rect(0,120,512,8,'#744431');
    g.restore();
  }
  // The last two rows of the pantry tiles hold packages and harbour prints.
  rect(512,896,512,128,'#31231e');
  for(let i=0;i<12;i++){
    const x=516+42*i,h=65+r()*37;
    rect(x,1012-h,38,h,pigment());rect(x,1014-h,38,5,'#29241c77');
    rect(x+3,950,32,26,'#efdfbb');rect(x+8,960,22,6,'#473224');
    rect(x,1012-h,4,h,'#0002');
  }
  for(let j=0;j<3;j++){
    const x=1024+j*170;
    g.save();g.translate(x,896);
    rect(0,0,170,128,'#f5e8c8');rect(9,9,152,110,['#76a7ad','#e7a166','#8aabba'][j]);
    g.fillStyle='#fbe294';g.beginPath();g.arc(47+j*27,39,20,0,Math.PI*2);g.fill();
    const shape=(pts,col)=>{g.fillStyle=col;g.beginPath();for(const [u,v] of pts)g.lineTo(u,v);g.fill();};
    shape([[9,52],[43,40],[82,68],[125,36],[161,57],[161,81],[9,81]],'#3c6466');
    rect(9,75,152,44,'#235566');
    for(let k=0;k<28;k++)rect(12+r()*127,78+r()*37,6+r()*14,2,'#e7d8aa66');
    g.translate(j*19-18,0);
    shape([[53,89],[115,89],[105,97],[66,97]],'#271e17');
    shape([[85,22],[85,85],[57,85]],'#f3e4bd');shape([[89,38],[113,85],[89,85]],'#dc6136');
    g.restore();
  }
  // Sawn oak, with staggered plank ends, grain and small knots.
  for(let j=0;j<16;j++){
    const y=512+j*32;
    rect(1536,y,512,32,'hsl('+(27+r()*6)+',39%,'+(39+12*r())+'%)');
    for(let k=0;k<85;k++){
      const x=1536+r()*512,v=y+1+r()*29;
      g.beginPath();g.moveTo(x,v);g.quadraticCurveTo(x+55,v+5*r()-2,x+175,v);
      g.strokeStyle=r()<.5?'#51281333':'#ffd59530';g.lineWidth=.4+r();g.stroke();
    }
    const end=1536+r()*512;
    rect(1536,y,512,1,'#382111');rect(1536,y+1,512,1,'#ffdf9944');rect(end,y,1,32,'#382411');
    if(r()<.6){
      g.beginPath();g.ellipse(1555+r()*460,y+15,12,3,0,0,Math.PI*2);g.strokeStyle='#532715aa';g.stroke();
    }
  }
  const texture=new THREE.CanvasTexture(c);
  texture.anisotropy=4;
  return texture;
}

// Each plan gets a 32 x 32 patch of contact shade. Bake once from existing
// furniture footprints, even when a tile is repeatedly streamed out and back.
const patches=new WeakMap();
let contact,nextPatch=0;
function floorShade(B,sol){
  if(patches.has(B))return patches.get(B);
  const {iw,id}=B.plan,p=nextPatch++;
  if(p>=256)return null;
  const x0=p%16*32,y0=Math.floor(p/16)*32;
  const pixels=contact.image.data;
  for(let j=0;j<32;j++)for(let i=0;i<32;i++){
    const x=(2*i/31-1)*iw,z=(2*j/31-1)*id;
    let distance=Math.min(iw-Math.abs(x),id-Math.abs(z));
    for(const [a,b,c,d] of sol){
      const dx=Math.max(0,a-x,x-c),dz=Math.max(0,b-z,z-d);
      if(dx<distance&&dz<distance)distance=Math.min(distance,Math.sqrt(dx*dx+dz*dz));
    }
    const falloff=.82+.16*(z/id);
    pixels[(j+y0)*512+i+x0]=255*falloff*(1-.55*Math.exp(-4*distance));
  }
  contact.needsUpdate=true;
  const slot=[x0+.5,y0+.5];patches.set(B,slot);
  return slot;
}

function prepareRoom(I,shops){
  if(!roomMat){
    const atlas=roomAtlas(shops);
    contact=new THREE.DataTexture(new Uint8Array(512*512),512,512,renderer.capabilities.isWebGL2?THREE.RedFormat:THREE.LuminanceFormat);
    contact.magFilter=contact.minFilter=THREE.LinearFilter;
    // The room has its own warm ceiling light. Follow the existing night fade.
    roomMat=new THREE.MeshBasicMaterial({vertexColors:true});
    roomMat.onBeforeCompile=s=>{
      s.uniforms.roomSheet={value:atlas};s.uniforms.roomAO={value:contact};s.uniforms.roomTime={value:glowMat.color};
      s.vertexShader='varying vec2 roomUV; varying float sideLight;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nroomUV=uv; sideLight=.72+.26*normal.y+.12*normal.x+.08*normal.z;');
      s.fragmentShader='uniform sampler2D roomSheet,roomAO; uniform vec3 roomTime; varying vec2 roomUV; varying float sideLight;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=roomUV;
        if(p.x>48.){
          // Wall plaster darkens under the cornice and around the skirting.
          float lamp=pow(max(0.,cos(p.x*2.)),4.)*smoothstep(1.1,3.1,p.y);
          float edge=smoothstep(0.,.53,min(p.y,3.3-p.y));
          diffuseColor.rgb*=vec3(.80,.76,.69)*(.65+.35*edge+.23*lamp);
          diffuseColor.rgb*=mix(vec3(.32,.47,.49),vec3(1.),smoothstep(.97,1.,p.y));
        }else if(p.x>24.){
          p.x-=36.;
          float shade=vColor.b<.1||vColor.b>.9?.8:texture2D(roomAO,vColor.rg).r;
          vec2 st=fract(p/3.2);
          vec3 oak=texture2D(roomSheet,vec2(.751,.002)+st*vec2(.248,.496)).rgb;
          vec2 tile=abs(fract(p*2.)-.5);
          float grout=smoothstep(.462,.499,max(tile.x,tile.y))*(1.-smoothstep(2.,9.,length(p)));
          vec3 stone=vec3(.86,.80,.71)*(.90+.20*oak.g-.31*grout);
          diffuseColor.rgb=shade*(vColor.b>.6?oak:stone);
        }else if(p.x>8.){
          vec2 board=vec2(.751,.002)+fract(p)*vec2(.248,.496);
          diffuseColor.rgb*=texture2D(roomSheet,board).rgb*1.48;
        }else if(p.x>1.){
          diffuseColor.rgb*=texture2D(roomSheet,p-vec2(2.,0.)).rgb;
        }
        diffuseColor.rgb*=sideLight*mix(vec3(1.,.97,.95),vec3(.91,.77,.60),clamp((roomTime.r-.55)/.45,0.,1.));
      `);
    };
  }
  I.roomMaterial=roomMat;
}

function roomFloor(I,B,sol,from,to){
  const {iw,id}=B.plan,slot=floorShade(B,sol);
  const oak=['CAFE','TAVERN','BOOKS','BOUTIQUE','GIFTS','SURF SHOP'].includes(B.shop[0]);
  for(let i=from;i<to;i+=3){
    if(I.n[i+1]<.9)continue;
    const x=I.p[i],z=I.p[i+2],k=i/3*2;
    I.uv[k]=36+x;I.uv[k+1]=z;
    I.c[i]=slot?(slot[0]+15.5*(1+x/iw))/512:0;
    I.c[i+1]=slot?(slot[1]+15.5*(1+z/id))/512:0;
    I.c[i+2]=oak?(slot?.8:1):slot?.5:0;
  }
}
function roomPanel(I,points,n,[x,y,w,h]){
  const u=(x+2)/2048,v=1-(y+h-2)/1024,a=(x+w-2)/2048,b=1-(y+2)/1024;
  I.tquad(points,n,0xffffff,[[u,v],[a,v],[a,b],[u,b]]);
}
function shelfRow(I,B,x,y,z,side,len,h,row){
  const kind=B.shop[0]==='BOOKS'?0:B.shop[0]==='BAKERY'?2:1;
  const boxes=kind===1&&(B.plan.def.kind!=='cafe'||row===0);
  const step=Math.max(1,Math.round(len/1.8));
  for(let i=0;i<step;i++){
    const at=(t,v)=>{const d=((i+t)/step-.5)*len;return [x+(side?0:d),y+v,z+side*d];};
    roomPanel(I,[at(0,0),at(1,0),at(1,h),at(0,h)],[-side,0,1-Math.abs(side)],[kind*512,boxes?896:512+128*((row+i)%(kind===0?4:3)),512,128]);
  }
}

function counterDetail(I,G,B){
  const {uc:x,L,vc:z,id,def}=B.plan,y=B.y0,brass=0xbe9059,walnut=0x623e2c;
  const rect=(a,b,w,h,d)=>[[a-w/2,b,d],[a+w/2,b,d],[a+w/2,b+h,d],[a-w/2,b+h,d]];
  const width=Math.min(L,3.36),h=width/4;
  I.box(x,y+2.22,-id+.07,width+.09,h+.09,.09,brass);
  roomPanel(I,rect(x,y+2.265,width,h,-id+.166),[0,0,1],panels.get(B.shop[0]));
  const {iw,st}=B.plan;
  for(const side of [-1,1]){
    const u=x+side*(L/2+1.22);
    if(Math.abs(u)+.81>iw||(st&&u+.82>st.u0&&u-.82<st.u1))continue;
    I.box(u,y+1.11,-id+.048,1.64,1.27,.071,0x513526);
    roomPanel(I,rect(u,y+1.155,1.55,1.18,-id+.091),[0,0,1],[1024+170*(side>0?1:2),896,170,128]);
  }
  // Keep the back bar within the counter span to leave the stairwell clear.
  I.box(x,y+.04,-id+.205,L,2.11,.34,walnut);
  for(let i=0;i<3;i++){
    shelfRow(I,B,x,y+.64+i*.49,-id+.38,0,L-.13,.48,i);
    I.box(x,y+.596+i*.49,-id+.4,L,.055,.18,0xa87246);
  }
  for(const s of [-1,1])I.box(x+s*(L/2-.04),y+.04,-id+.387,.08,2.12,.19,walnut);
  const bays=Math.max(2,Math.round(L/1.04));
  for(let i=0;i<bays;i++){
    const cx=x+L*((i+.5)/bays-.5);
    I.tquad(rect(cx,y+.147,L/bays-.09,.688,z+.365),[0,0,1],0x987d66,
      [[10,0],[10,.34],[10.5,.34],[10.5,0]]);
  }
  for(const h of [.087,.89])I.box(x,y+h,z+.365,L-.05,.036,.036,brass);
  I.box(x,y+.98,z,L+.137,.071,.85,0x483125);
  I.box(x+L/2-.5,y+1.16,z+.086,.32,.14,.025,0x182127);
  I.box(x+L/2-.5,y+1.18,z+.105,.25,.09,.016,0x739b97);
  if(def.kind==='cafe'||def.kind==='counter'){
    for(const side of [-1,1]){
      const u=x+side*(L/2-.26);
      I.cyl(u,y+2.43,z,.012,.86,0x3b3127,5);
      I.cyl(u,y+2.225,z,.243,.22,0x985535,12,.062);
      I.cyl(u,y+2.212,z,.246,.021,brass,12);
      G.cyl(u,y+2.20,z,.231,.012,0xffdb9b,12);
    }
  }
}
function cafeCup(I,u,y,v){
  I.cyl(u,y+.761,v,.116,.008,0xb5a489,10);
  I.cyl(u,y+.769,v,.098,.014,0xe4d8be,10);
  I.cyl(u,y+.782,v,.041,.087,0xe4d8be,10,.061);
  I.cyl(u,y+.87,v,.052,.002,0x48281b,10);
  I.box(u+.066,y+.799,v,.035,.043,.016,0xe4d8be);
}
export {cafeCup,prepareRoom,roomFloor,shelfRow,counterDetail};

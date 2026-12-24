/* ---------- textures ---------- */
import * as THREE from 'three';
import {CH,OPT,rng} from './util.js';
import {MIR,REFL,REFL_GLSL,REFL_LAYER,renderer,scene,skyMat} from './renderer.js';
import {CAB,CABIN_AMB,CABIN_U,CAB_MAX,CAR_ATLAS,CAR_TINT} from './index.js';  // (files loaded later: index.js runs every module in order)
function canvasTex(c){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;}
/* Facade atlas: one image holding the wall styles in a grid 4 across (FAC_ROWS rows: 4, so it stays a power of two
   each way; 11 of its 16 tiles are used, the rest are spare for new styles), so every building in a block can pick its own style
   and the block still draws with one material. Each tile is 4 x 4 window bays; one bay is 4 m wide and one floor
   (3.5 m) tall. Painters work in units of 64 to a bay (FAC_Q pixels a unit: 2048 x 2048 in all, 3 cm a pixel). A
   second image of the same layout holds, in its alpha, which parts are window glass (FAC_WIN: each style's openings
   in a bay), for facadeMat's windows and reflections. Up close the windows aren't the painted ones: facadeMat's
   shader draws each opening itself (FAC_GLSL, below), so what's painted in an opening is only how it looks from afar
   (dark glass, a frame): keep the two alike. */
const FACADES=['classic','glass','brick','ribbon','deco','house','ashlar','stone','cottage','rubble','timber'],FAC_ROWS=4;  // (ashlar and stone: castle walls, plain and with arrow slits; cottage, rubble, timber: a town's walls, with small windows: colour-washed render, rough stone, oak beams)
const FAC_Q=2;
/* Relief on walls (js/surface.js, Relief): beside the colours, the painters below draw how far each part of a wall
   stands out from its face, in millimetres (HV, up to FAC_HR either way), into an array, a number a pixel: mortar joints set back
   between bricks and stone blocks, weatherboards each sloping out to a lip, bands, window surrounds, sills,
   pilasters and their flutes, a glass wall's uprights, shutters' slats. From it the second image gets, in red and
   green, how steeply the wall's surface rises to the right and upward at each point (0.5 level, FAC_SLOPE at 0 and
   1; FAC_STEEP times the true slope, since a step's upright side can't be drawn as one); blue is the height;
   alpha is still the glass. facadeMat's shader turns the slope the way the wall faces and adds it to sdGrad. */
const FAC_HR=25,FAC_SLOPE=1,FAC_STEEP=2;
// each style's window openings in a bay [x0, y0, x1, y1] (units, y down from the top of the floor), and how its
// windows are made [how far back the glass sits (m), bars up and down, bars across, kind: 0 a home's (light frames,
// curtains), 1 an office's (dark frames, blinds, cool light), 2 an arrow slit (a deep dark hole)]
const FAC_WIN={classic:[[12,12,52,50]],glass:[[4,6,60,52]],brick:[[18,14,46,50]],ribbon:[[0,16,64,44]],deco:[[14,6,28,56],[36,6,50,56]],house:[[20,16,44,44]],ashlar:[],stone:[[28,14,36,44]],cottage:[[23,24,41,47]],rubble:[[23,23,41,47]],timber:[[22,23,42,47]]};
const FAC_SET={classic:[0.16,1,1,0],glass:[0.07,1,0,1],brick:[0.2,1,1,0],ribbon:[0.08,0,0,1],deco:[0.18,0,2,0],house:[0.09,1,1,0],stone:[0.5,0,0,2],cottage:[0.13,1,2,0],rubble:[0.24,1,1,0],timber:[0.1,2,3,0]};
function makeFacade(){
  const Q=FAC_Q,mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const W=1024*Q,Hh=256*FAC_ROWS*Q,c=mk(W,Hh),g=c.getContext('2d'),r=rng(99),rh=rng(431);
  // (heights and glass are plain arrays, a number a pixel: reading a canvas back cost seconds)
  const HT=new Uint8Array(W*Hh).fill(128),GL=new Uint8Array(W*Hh);
  const px=v=>Math.round(v*Q),R=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(px(x),px(y),px(x+w)-px(x),px(y+h)-px(y));};
  // heights: mm out from the wall's face (HP: straight in pixels)
  const fillA=(A,x0,y0,w,h,v)=>{const xa=Math.max(0,x0),xb=Math.min(W,x0+w);for(let y=Math.max(0,y0),yb=Math.min(Hh,y0+h);y<yb;y++)A.fill(v,y*W+xa,y*W+xb);};
  const HP=(x0,y0,w,h,mm)=>fillA(HT,x0,y0,w,h,Math.round(128+Math.max(-1,Math.min(1,mm/FAC_HR))*127)),HV=(x,y,w,h,mm)=>HP(px(x),px(y),px(x+w)-px(x),px(y+h)-px(y),mm);
  const dark=(x,y,w,h,a)=>R(x,y,w,h,`rgba(40,36,30,${a})`),light=(x,y,w,h,a)=>R(x,y,w,h,`rgba(255,255,255,${a})`);
  const grey=(v,k)=>{const n=Math.round(v*k);return `rgb(${n},${Math.round(n*0.98)},${Math.round(n*0.95)})`;};
  // an opening as it looks from afar: a frame, dark glass, its bars; and its glass in the other image's alpha
  const win=(x,y,name,frame,glass)=>{const S=FAC_SET[name];
    for(const [x0,y0,x1,y1] of FAC_WIN[name]){const w=x1-x0,h=y1-y0;
      R(x+x0,y+y0,w,h,frame);R(x+x0+1,y+y0+1,w-2,h-2,glass);
      for(let i=1;i<=S[1];i++)R(x+x0+w*i/(S[1]+1)-0.5,y+y0,1,h,frame);
      for(let i=1;i<=S[2];i++)R(x+x0,y+y0+h*i/(S[2]+1)-0.5,w,1,frame);
      dark(x+x0+1,y+y0+1,w-2,2.5,0.3);  // (the head's shadow across the top of the glass)
      fillA(GL,px(x+x0),px(y+y0),px(x+x1)-px(x+x0),px(y+y1)-px(y+y0),255);}};
  const sill=(x,y,x0,x1,yb)=>{R(x+x0-2,y+yb,x1-x0+4,2.5,'#f7f4ee');dark(x+x0-2,y+yb+2.5,x1-x0+4,1,0.28);dark(x+x0-1,y+yb+3.5,x1-x0+2,1.5,0.1);};
  const speck=(tx,ty,n,a)=>{for(let i=0;i<n;i++){const v=r()<0.5;g.fillStyle=v?`rgba(255,255,255,${a})`:`rgba(60,54,46,${a})`;g.fillRect(px(tx)+(r()*256*Q|0),px(ty)+(r()*256*Q|0),1+(r()*2|0),1+(r()*2|0));}};
  // the wall itself, a whole tile at once (walls stay light: the building's colour tints them)
  const wall={
    classic(tx,ty){R(tx,ty,256,256,'#f1ece4');speck(tx,ty,5000,0.05);},
    glass(tx,ty){R(tx,ty,256,256,'#b3bdc7');},
    brick(tx,ty){R(tx,ty,256,256,'#b9b0a4');HV(tx,ty,256,256,-7);  // (the mortar; then each brick, a little lighter or darker than the next)
      for(let j=0;j<128;j++)for(let i=-1;i<64;i++){const k=r(),v=k<0.08?0.8:0.88+r()*0.12;g.fillStyle=grey(244,v);
        const x0=Math.max(0,i*4+(j%2)*2),x1=Math.min(256,i*4+(j%2)*2+4);g.fillRect(px(tx+x0),px(ty+j*2),px(tx+x1)-px(tx+x0)-1,px(ty+j*2+2)-px(ty+j*2)-1);
        HP(px(tx+x0),px(ty+j*2),px(tx+x1)-px(tx+x0)-1,px(ty+j*2+2)-px(ty+j*2)-1,(rh()-0.5)*3);}},
    ribbon(tx,ty){R(tx,ty,256,256,'#e9e6e0');speck(tx,ty,2500,0.04);},
    deco(tx,ty){R(tx,ty,256,256,'#f1ece4');speck(tx,ty,3000,0.04);},
    house(tx,ty){R(tx,ty,256,256,'#f4f1ea');for(let b=0;b<256;b+=4){dark(tx,ty+b+3.5,256,0.5,0.22);light(tx,ty+b,256,0.5,0.5);
      const n=px(ty+b+4)-px(ty+b);for(let k=0;k<n;k++)HP(px(tx),px(ty+b)+k,px(tx+256)-px(tx),1,-4+13*k/(n-1));}},  // (boards: each slopes out to a lip over the next)
    ashlar(tx,ty){R(tx,ty,256,256,'#c9c0b0');  // (the joints; then each block)
      HV(tx,ty,256,256,-10);
      for(let j=0;j<32;j++)for(let i=-1;i<16;i++){const v=0.9+r()*0.1,x0=Math.max(0,i*16+(j%2)*8),x1=Math.min(256,i*16+(j%2)*8+16);g.fillStyle=grey(240,v);
        g.fillRect(px(tx+x0),px(ty+j*8),px(tx+x1)-px(tx+x0)-1,px(ty+j*8+8)-px(ty+j*8)-1);
        const X=px(tx+x0),Y=px(ty+j*8),W=px(tx+x1)-X-1,H=px(ty+j*8+8)-Y-1,m=(rh()-0.5)*5;HP(X,Y,W,H,m-3);if(W>4)HP(X+1,Y+1,W-2,H-2,m);if(W>6)HP(X+2,Y+2,W-4,H-4,m+2);}  // (each block's face rounded off toward its joints)
      speck(tx,ty,4000,0.06);},
    stone(tx,ty){wall.ashlar(tx,ty);},
    // rough render under a colour wash: lumps a few millimetres high
    cottage(tx,ty){R(tx,ty,256,256,'#f3eee4');speck(tx,ty,9000,0.05);
      for(let i=0;i<7000;i++)HP(px(tx)+(rh()*250*Q|0),px(ty)+(rh()*252*Q|0),3+(rh()*9|0),2+(rh()*6|0),(rh()-0.5)*7);},
    // rubble: stones of all sizes laid in rough courses, deep joints
    rubble(tx,ty){R(tx,ty,256,256,'#b3ab9c');HV(tx,ty,256,256,-9);
      for(let y=0;y<256;){const h=Math.min(256-y,2+(r()*3|0));for(let x=-(r()*4|0);x<256;){const w=3+(r()*6|0),x0=Math.max(0,x),x1=Math.min(256,x+w),v=0.8+r()*0.2,t=r();x+=w;if(x1-x0<1)continue;
          g.fillStyle=`rgb(${Math.round(240*v)},${Math.round((232+t*6)*v)},${Math.round((216+t*14)*v)})`;const X=px(tx+x0),Y=px(ty+y),Wd=px(tx+x1)-X-1,H=px(ty+y+h)-Y-1,m=(rh()-0.5)*9;
          g.fillRect(X,Y,Wd,H);HP(X,Y,Wd,H,m-4);if(Wd>4&&H>2)HP(X+1,Y+1,Wd-2,H-2,m);if(Wd>6&&H>4)HP(X+2,Y+2,Wd-4,H-4,m+3);}
        y+=h;}
      speck(tx,ty,5000,0.06);},
    // white panels between oak beams (the beams are each bay's: paint.timber)
    timber(tx,ty){R(tx,ty,256,256,'#f6f2e8');speck(tx,ty,5000,0.04);},
  };
  const paint={  // each paints one bay at (x, y)
    classic(x,y){R(x,y+57,64,7,'#ddd6cc');light(x,y+57,64,1,0.5);dark(x,y+63,64,1,0.2);  // (a band at each floor)
      HV(x,y+57,64,7,14);HV(x,y+58,64,5,20);HV(x+10,y+10,44,42,10);HV(x+10,y+50,44,2.5,22);
      R(x+10,y+10,44,42,'#faf7f1');dark(x+10,y+9.5,44,0.5,0.15);win(x,y,'classic','#ecebe6','#2c3642');sill(x,y,12,52,50);},
    glass(x,y){HV(x,y,4,64,16);HV(x+60,y,4,64,16);HV(x+1,y,2,64,24);HV(x+61,y,2,64,24);HV(x+4,y+52,56,12,-5);HV(x+4,y,56,6,-5);
      R(x,y,4,64,'#cdd5dd');R(x+60,y,4,64,'#cdd5dd');dark(x+3.5,y,0.5,64,0.25);dark(x+60,y,0.5,64,0.25);  // (the uprights)
      R(x+4,y+52,56,12,'#98a5b2');R(x+4,y,56,6,'#98a5b2');dark(x+4,y+52,56,0.5,0.3);light(x+4,y+63.5,56,0.5,0.25);win(x,y,'glass','#3a4148','#33414e');},
    brick(x,y){R(x+16,y+9,32,5,'#f4efe6');for(let i=0;i<32;i+=2)dark(x+16+i,y+9,0.5,5,0.14);  // (a soldier course over the window)
      HV(x+16,y+9,32,5,6);for(let i=0;i<32;i+=2)HV(x+16+i,y+9,0.5,5,0);HV(x+18,y+14,28,36,0);HV(x+16,y+50,32,2.5,22);
      win(x,y,'brick','#ecebe6','#2c3642');sill(x,y,18,46,50);},
    ribbon(x,y){HV(x,y+14,64,2,14);HV(x,y+44,64,2,14);HV(x,y+16,64,28,0);HV(x,y+63,64,1,-6);HV(x+31.5,y,1,14,-6);HV(x+31.5,y+46,1,18,-6);
      R(x,y+14,64,2,'#9aa4ae');R(x,y+44,64,2,'#9aa4ae');dark(x,y+46,64,1,0.2);dark(x+31.75,y,0.5,14,0.12);dark(x+31.75,y+46,0.5,18,0.12);dark(x,y+63.5,64,0.5,0.12);
      win(x,y,'ribbon','#3a4148','#303c48');for(let m=0;m<64;m+=16)R(x+m-0.5,y+16,1,28,'#3a4148');},
    deco(x,y){for(const q of [0,58]){HV(x+q,y,6,64,20);for(const f of [1.5,3.5])HV(x+q+f,y,0.5,64,8);}HV(x+14,y+56,36,8,-8);for(let q=0;q<36;q+=6){HV(x+14+q,y+58,3,1,0);HV(x+17+q,y+60,3,1,0);}HV(x+28,y+6,8,50,12);
      R(x,y,6,64,'#faf5ea');R(x+58,y,6,64,'#faf5ea');for(const q of [1.5,3.5])dark(x+q,y,0.5,64,0.1),dark(x+58+q,y,0.5,64,0.1);dark(x+6,y,1,64,0.16);dark(x+57,y,1,64,0.1);
      R(x+14,y+56,36,8,'#cbbfa9');for(let q=0;q<36;q+=6){dark(x+14+q,y+58,3,1,0.2);dark(x+17+q,y+60,3,1,0.2);}R(x+28,y+6,8,50,'#e4dccb');
      win(x,y,'deco','#4a4034','#2c3642');},
    house(x,y){for(const q of [11,47]){R(x+q,y+16,6,28,'#9aa38c');for(let b=17;b<44;b+=2)dark(x+q+0.5,y+b,5,0.5,0.22);
        HV(x+q,y+16,6,28,16);for(let b=17;b<44;b+=2){HV(x+q+0.5,y+b-1,5,0.5,10);HV(x+q+0.5,y+b-0.5,5,1,14);HV(x+q+0.5,y+b+0.5,5,0.5,18);}}  // (shutters and their slats)
      HV(x+17,y+13,30,34,14);
      R(x+17,y+13,30,34,'#ffffff');dark(x+17,y+47,30,0.5,0.25);win(x,y,'house','#ffffff','#2c3642');},
    ashlar(){},
    stone(x,y){if(((x>>6)+(y>>6))%2===0){HV(x+26,y+12,12,34,8);R(x+26,y+12,12,34,'#d8d0c0');win(x,y,'stone','#2e2a24','#2e2a24');}},
    // a small casement under an oak lintel, a stone sill
    cottage(x,y){R(x+21,y+20.5,22,3.5,'#6f5d49');dark(x+21,y+23.5,22,0.5,0.3);HV(x+21,y+20.5,22,3.5,9);HV(x+23,y+24,18,23,0);HV(x+21,y+47,22,2.5,20);
      win(x,y,'cottage','#f4f1ea','#2c3642');sill(x,y,23,41,47);},
    // a stone lintel, jamb stones each side, a sill
    rubble(x,y){R(x+19.5,y+18.5,25,4.5,'#e9e2d2');dark(x+19.5,y+22.5,25,0.5,0.25);HV(x+19.5,y+18.5,25,4.5,8);HV(x+23,y+23,18,24,0);HV(x+21,y+47,22,2.5,20);
      for(let j=0;j<6;j++)for(const s of [0,1]){const w=j%2===s?3.5:2.2,x0=s?x+41:x+23-w,yy=y+23+j*4;R(x0,yy,w,4,'#e2dac9');dark(x0,yy+3.6,w,0.4,0.2);HV(x0,yy,w,3.6,5);}
      win(x,y,'rubble','#ecebe6','#2c3642');sill(x,y,23,41,47);},
    // the frame: a post at each bay, rails at the floor, the window's head and sill, studs, a brace; a leaded window
    timber(x,y){const beam=(a,b,w,h)=>{R(x+a,y+b,w,h,'#4c3d30');HV(x+a,y+b,w,h,11);light(x+a,y+b,w,0.3,0.08);dark(x+a,y+b+h-0.3,w,0.3,0.3);};
      beam(0,0,3.6,64);beam(0,56,64,4.5);beam(3.6,17.5,60.4,2.8);beam(3.6,47,60.4,2.8);beam(19.5,20.3,2.5,26.7);beam(42,20.3,2.5,26.7);beam(13,49.8,2.2,6.2);beam(48,49.8,2.2,6.2);beam(31,0,2.4,17.5);
      for(let i=0;i<12;i++)beam(4.5+i*1.15,44.4-i*2.0,2.6,2.2);  // (a brace up the panel beside the window)
      win(x,y,'timber','#3f342b','#2a3440');},
  };
  FACADES.forEach((name,idx)=>{
    const tx=(idx%4)*256,ty=(FAC_ROWS-1-Math.floor(idx/4))*256;  // the image is flipped when uploaded, so row 0 is at the bottom
    wall[name](tx,ty);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)paint[name](tx+i*64,ty+j*64);
  });
  // the second image: slopes from the heights (each style's tile by itself: it repeats along a wall), the height, the glass
  const T=256*Q,d=new Uint8ClampedArray(W*Hh*4),kx=FAC_STEEP*FAC_HR/127/2/(4000/(64*Q))*127.5/FAC_SLOPE,ky=FAC_STEEP*FAC_HR/127/2/(3500/(64*Q))*127.5/FAC_SLOPE;
  for(let y=T*(FAC_ROWS-Math.ceil(FACADES.length/4));y<Hh;y++){const y0=y-y%T,ra=(y0+(y-y0+1)%T)*W,rb=(y0+(y-y0+T-1)%T)*W,ro=y*W,o=(Hh-1-y)*W*4;  // (rows the other way up: a canvas is flipped when uploaded, this isn't)
    for(let x=0;x<W;x++){const x0=x-x%T,q=o+x*4;
      d[q]=127.5+kx*(HT[ro+x0+(x-x0+1)%T]-HT[ro+x0+(x-x0+T-1)%T]);d[q+1]=127.5+ky*(HT[rb+x]-HT[ra+x]);d[q+2]=HT[ro+x];d[q+3]=GL[ro+x];}}
  const t=new THREE.DataTexture(new Uint8Array(d.buffer),W,Hh,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=renderer.capabilities.getMaxAnisotropy();t.needsUpdate=true;
  return [canvasTex(c),t];
}
/* The windows up close (facadeMat's shader, where a bay is more than ~15 pixels wide; further off it fades to the painted
   look above). For a point on a wall the shader knows its style, bay and floor from the wall's UVs, so its opening
   (facWin: FAC_WIN, FAC_SET). Inside an opening it works out, along the line of sight:
   - the reveal: the glass sits back from the wall's face, so from the side you see the opening's own side, from below
     its head (dark), from above its sill; and the sun casts the opening's shadow onto the frame and blinds;
   - the frame and glazing bars, drawn on the glass's plane (crisp however close you are);
   - behind the glass, by a hash of the window: blinds part of the way down, curtains at the sides (homes), or the room:
     a box a bay wide and 4.6 m deep whose back wall (a door, a sofa or desk, a picture), side walls, floor and ceiling
     are found by following the line of sight in (so the room shifts as you walk past: 'interior mapping');
   - by day rooms are dim (daylight through the window), under the glass's reflection as before;
   - at night each window has a light or not by its own hash against fwLit (home, office: how many are lit at this hour,
     from updateSky, so they come on one by one at dusk and go out through the night), in its own colour (warm, whiter,
     an office's cool white) and brightness; a lit room shows its walls and its lamp, lit blinds and curtains glow.
   No draw calls. fwOn (the Surface detail setting) 0: the painted look everywhere, with the lights still per window. */
const FAC_U={fwLit:{value:new THREE.Vector2(0.5,0.4)},fwOn:{value:OPT.detail===false?0:1}};
const FAC_DERIV=renderer.capabilities.isWebGL2||!!renderer.extensions.get('OES_standard_derivatives');
const FAC_GLSL=(()=>{const f=v=>(+v).toFixed(5),rect=([x0,y0,x1,y1])=>`vec4(${f(x0/64)},${f(1-y1/64)},${f(x1/64)},${f(1-y0/64)})`;
  let s='bool facWin(float st,vec2 bi,vec2 bf,out vec4 r,out vec4 s){\n';
  FACADES.forEach((name,i)=>{const W=FAC_WIN[name],S=FAC_SET[name];s+=`  if(st<${i}.5){`;
    if(!W.length)s+='return false;}\n';
    else{if(name==='stone')s+='if(mod(bi.x+bi.y,2.0)<0.5)return false;';
      s+=`r=${name==='ribbon'?`vec4(-9.0,${f(1-W[0][3]/64)},9.0,${f(1-W[0][1]/64)})`:W.length>1?`bf.x<0.5?${rect(W[0])}:${rect(W[1])}`:rect(W[0])};s=vec4(${S.map(f).join(',')});return true;}\n`;}});
  return s+'  return false;}\n';})();
function makeGround(){
  const S=1024,k=S/CH,c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),r=rng(7);
  g.fillStyle='#3b3e45';g.fillRect(0,0,S,S);
  for(let i=0;i<9000;i++){const v=48+r()*34|0;g.fillStyle=`rgba(${v},${v},${v+6},.4)`;g.fillRect(r()*S,r()*S,2,2);}
  // wear: a dark line of drips down the middle of each lane (3 m in from each edge of the picture, both ways) and paler wheel tracks beside it
  for(const c0 of [3,CH-3])for(const [o,w,col] of [[0,1,'rgba(0,0,0,.06)'],[0,0.5,'rgba(0,0,0,.08)'],[-0.85,0.4,'rgba(255,255,255,.035)'],[0.85,0.4,'rgba(255,255,255,.035)']]){
    g.fillStyle=col;g.fillRect((c0+o-w/2)*k,0,w*k,S);g.fillRect(0,(c0+o-w/2)*k,S,w*k);}
  g.fillStyle='#f2c443'; const lw=0.16*k;
  for(let t=10;t<68;t+=6){g.fillRect(0,t*k,lw,3*k);g.fillRect(S-lw,t*k,lw,3*k);g.fillRect(t*k,0,3*k,lw);g.fillRect(t*k,S-lw,3*k,lw);}
  g.fillStyle='rgba(240,240,236,.92)';
  for(const z0 of [6.6,70.4]) for(let x=0.6;x<6;x+=1.1){
    g.fillRect(x*k,z0*k,0.55*k,3*k); g.fillRect((CH-x-0.55)*k,z0*k,0.55*k,3*k);
    g.fillRect(z0*k,x*k,3*k,0.55*k); g.fillRect(z0*k,(CH-x-0.55)*k,3*k,0.55*k);}
  return canvasTex(c);
}
const [facadeTex,facadeEm]=makeFacade();
const facadeMat=new THREE.MeshLambertMaterial({map:facadeTex,emissiveMap:facadeEm,emissive:0xffffff,emissiveIntensity:0,vertexColors:true});
// Wall UVs repeat per 16 m x 14 m and carry the style as u + style*64 (see GB.box). This shader patch turns that
// into a spot inside the style's atlas tile. textureGrad keeps the far-away blur level right across tile repeats.
facadeMat.onBeforeCompile=sh=>{
  const grad=renderer.capabilities.isWebGL2;
  sh.fragmentShader=sh.fragmentShader
    .replace('void main() {',`vec4 facadeTex(sampler2D s){
  vec2 u=vUv;float idx=floor(u.x/64.0);u.x-=idx*64.0;
  // (kept a little inside its own tile, more the further off it is: blurring across a tile's edge pulled the next
  // style's colours in as a thin line every 16 m of wall)
  ${grad?'vec2 dx=dFdx(u),dy=dFdy(u),ed=min(vec2(0.45),max(abs(dx),abs(dy))*0.5+vec2(1.0/'+(256*FAC_Q)+'.0));':'vec2 ed=vec2(1.0/'+(256*FAC_Q)+'.0);'}
  vec2 a=(vec2(mod(idx,4.0),floor(idx/4.0))+clamp(fract(u),ed,1.0-ed))/vec2(4.0,${FAC_ROWS}.0);
  ${grad?'return textureGrad(s,a,dx/vec2(4.0,'+FAC_ROWS+'.0),dy/vec2(4.0,'+FAC_ROWS+'.0));':'return texture2D(s,a);'}
}
void main() {`)
    .replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment.replace('texture2D( map, vUv )','facadeTex( map )'))
    .replace('#include <emissivemap_fragment>',`vec4 emissiveColor=facadeTex(emissiveMap);totalEmissiveRadiance=vec3(0.0);
  ${FAC_DERIV?`{vec3 fn=normalize(vNlN);if(abs(fn.y)<0.3){  // relief (js/surface.js): the wall's own slopes, turned the way it faces; its roughness by its style
    float fst=floor(vUv.x/64.0),fk=fst<0.5?0.8:fst<1.5?0.0:fst<2.5?0.75:fst<3.5?0.5:fst<4.5?0.7:fst<5.5?0.3:fst<7.5?1.3:fst<8.5?1.0:fst<9.5?1.3:0.6;
    vec3 ft=normalize(cross(vec3(0.0,1.0,0.0),fn));ft*=sign(dot(dFdx(vNlW),ft)*dFdx(vUv.x)+dot(dFdy(vNlW),ft)*dFdy(vUv.x)+1e-9);
    vec2 fg=(emissiveColor.rg-0.5)*${(2*FAC_SLOPE).toFixed(1)};
    sdGrad=(sdGrad*fk+fg.x*ft+fg.y*vec3(0.0,1.0,0.0))*(1.0-emissiveColor.a);}}`:''}`)  // (its alpha: glass; the lights are worked out below)
  /* windows (see FAC_GLSL above), then what glass reflects: the snapshot round you within FACADE_SNAP (REFL in
     js/renderer.js, box projected, so a pane mirrors the facade opposite), the sky's colours beyond it and with
     Reflections off, more at a glancing angle (so a street's far facades turn to sheets of sky), a sun glint; each pane
     tilted and toned a little its own way (a hash of its bay), so the grid doesn't look stamped; lit windows at night
     stay lit. vNlW/vNlN come from the night-lights patch. */
    .replace('#include <envmap_fragment>',`{float gm=emissiveColor.a;vec3 n=normalize(vNlN);
  vec2 fu=vUv;float fi=floor(fu.x/64.0);fu.x-=fi*64.0;vec2 bay=fu*4.0,bi=floor(bay),bf=bay-bi;
  float ws=mod(floor(dot(n.xz,vNlW.xz)*2.0+0.137),61.0);vec2 cell=bi+vec2(fi*17.0+ws*3.0,ws);  // (ws: this wall's own number, so walls don't all share a pattern)
  float h1=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453),h2=fract(sin(dot(cell,vec2(39.35,11.13)))*24634.63),h3=fract(sin(dot(cell,vec2(7.77,57.31)))*15731.74);
  vec4 wr,wq;bool hasW=facWin(fi,bi,bf,wr,wq);float office=step(0.5,wq.w)*step(wq.w,1.5),slit=step(1.5,wq.w);
  // this window's light tonight
  float lit=step(h1,mix(fwLit.x,fwLit.y,office)*(1.0-0.5*slit))*min(emissive.r,1.0),lb=0.5+0.5*h3;
  vec3 lc=mix(mix(vec3(1.0,0.74,0.44),vec3(1.0,0.87,0.66),step(0.45,h2)),vec3(0.84,0.93,1.0),max(office*step(0.25,h2),step(0.93,h2)));
  lc=mix(lc,vec3(1.0,0.55,0.2),slit);
  vec3 tg=normalize(cross(vec3(0.0,1.0,0.0),n)+vec3(1e-4,0.0,0.0)),nr=normalize(n+tg*(h1-0.5)*0.06+vec3(0.0,(h2-0.5)*0.05,0.0));
  vec3 cv=normalize(cameraPosition-vNlW),rf=reflect(-cv,nr),S=normalize(fSunDir);float fr=pow(1.0-max(dot(nr,cv),0.0),4.0);
  // from afar: the painted window, its glass lit or not
  vec3 col=outgoingLight+gm*lit*lc*lb*0.85;float pane=gm,sun=1.0;
  ${FAC_DERIV?`vec2 fwb=fwidth(bay);float sg=sign(dot(dFdx(vNlW),tg)*dFdx(vUv.x)+dot(dFdy(vNlW),tg)*dFdy(vUv.x)+1e-9);`
    :`vec2 fwb=vec2(distance(vNlW,cameraPosition)*0.0017/max(dot(cv,n),0.15))/vec2(4.0,3.5);float sg=1.0;`}
  float lod=fwOn<0.5||abs(n.y)>0.3?1.0:smoothstep(0.045,0.09,max(fwb.x,fwb.y));
  if(lod<0.999){  // up close
    float mpp=max(fwb.x*4.0,fwb.y*3.5);  // (metres a pixel)
    vec3 nc=outgoingLight;float np=0.0;
    float eo=hasW?min(min(bf.x-wr.x,wr.z-bf.x)*4.0,min(bf.y-wr.y,wr.w-bf.y)*3.5):-1.0,inO=clamp(eo/mpp+0.5,0.0,1.0);
    if(inO>0.0){
      tg*=sg;vec3 V=-cv;float vn=max(-dot(V,n),0.03);
      vec3 Li=reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(0.03)),Ld=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(0.03));  // (the light on the wall here)
      vec2 q=bf+vec2(dot(V,tg)*0.25,V.y/3.5)*(wq.x/vn);  // where the line of sight meets the glass's plane
      vec3 wc=vColor.rgb*0.94,gc;float gl=0.0;
      if(q.x<wr.x||q.x>wr.z||q.y<wr.y||q.y>wr.w){float f=q.y>wr.w?0.5:q.y<wr.y?1.05:0.78;gc=wc*lcLight(Ld*f*0.55,Li*f,vec3(1.0));}  // the reveal: head, sill, side
      else if(slit>0.5){gc=wc*Li*0.07+lc*lit*0.6;}
      else{
        vec2 sz=(wr.zw-wr.xy)*vec2(4.0,3.5),pm=(q-wr.xy)*vec2(4.0,3.5);
        if(wr.x<-1.0){sz.x=1e3;pm.x=q.x*4.0+400.0;}  // (a ribbon of glass: no ends)
        vec2 pp=wr.x<-1.0?vec2(fract(q.x),pm.y/sz.y):pm/sz;
        // the opening's shadow on the glass's plane
        float sn=dot(S,n);if(sn>0.02){vec2 sq=q+vec2(dot(S,tg)*0.25,S.y/3.5)*(wq.x/sn);
          sun=smoothstep(-0.01,0.025,min(min(sq.x-wr.x,wr.z-sq.x)*4.0,min(sq.y-wr.y,wr.w-sq.y)*3.5));}
        // frame and bars
        float fe=min(min(pm.x,sz.x-pm.x),min(pm.y,sz.y-pm.y))-0.055;
        if(wr.x<-1.0)fe=min(fe,abs(fract(pm.x+0.5)-0.5)-0.03);
        else if(wq.y>0.5){float cw=sz.x/(wq.y+1.0);fe=min(fe,abs(fract(pm.x/cw+0.5)-0.5)*cw-0.022);}
        if(wq.z>0.5){float chh=sz.y/(wq.z+1.0);fe=min(fe,abs(fract(pm.y/chh+0.5)-0.5)*chh-0.022);}
        float fm=(1.0-smoothstep(-mpp*0.6,mpp*0.6,fe))*clamp(0.09/mpp,0.0,1.0);
        vec3 frameC=mix(vec3(0.9,0.89,0.86),vec3(0.2,0.21,0.23),office)*lcLight(Ld*sun,Li,vec3(1.0));
        // behind the glass: blinds, curtains or the room
        float hb=fract(h3*7.13+h1*3.7),bl=hb<mix(0.3,0.5,office)?0.2+0.6*fract(hb*37.0):0.0,hc=fract(h2*5.31+h3*2.9),cw2=0.12+0.14*fract(hc*23.0);
        vec3 inC,inE;
        if(pp.y>1.0-bl){vec3 bc=mix(vec3(0.86,0.84,0.78),vec3(0.76,0.79,0.82),office)*mix(1.0,0.86+0.14*step(0.5,fract(pm.y/0.05)),clamp(0.02/mpp,0.0,1.0));
          inC=bc*lcLight(Ld*sun*0.8,Li*0.85,vec3(1.0));inE=bc*0.5;}
        else if(office<0.5&&hc<0.4&&(pp.x<cw2||pp.x>1.0-cw2)){vec3 cc=mix(mix(vec3(0.85,0.8,0.68),vec3(0.62,0.28,0.24),step(0.14,hc)),mix(vec3(0.36,0.46,0.58),vec3(0.42,0.52,0.4),step(0.33,hc)),step(0.26,hc));
          cc*=0.82+0.18*sin(pm.x*42.0);inC=cc*lcLight(Ld*sun*0.65,Li*0.75,vec3(1.0));inE=cc*0.42;}
        else{
          const float D=1.15;vec3 dd=vec3(dot(V,tg)*0.25,V.y/3.5,vn*0.25),ro=vec3(fract(q.x),q.y,0.0);
          vec3 tt=vec3(dd.x>0.0?(1.0-ro.x)/dd.x:-ro.x/min(dd.x,-1e-5),dd.y>0.0?(1.0-ro.y)/dd.y:-ro.y/min(dd.y,-1e-5),D/dd.z);
          float t=min(tt.x,min(tt.y,tt.z));vec3 hp=ro+dd*t,ra;float lamp=0.0;
          vec3 wcol=mix(mix(vec3(0.86,0.82,0.74),vec3(0.72,0.79,0.84),step(0.6,h2)),vec3(0.84,0.74,0.66),step(0.85,h2));wcol=mix(wcol,vec3(0.8,0.82,0.84),office);
          if(t==tt.z){ra=wcol;float dx0=0.1+0.55*h3,fx0=fract(h1*5.3)*0.62;
            if(hp.x>dx0&&hp.x<dx0+0.22&&hp.y<0.6)ra=mix(vec3(0.42,0.3,0.2),vec3(0.55,0.56,0.58),office);  // a door
            if(hp.x>fx0&&hp.x<fx0+0.32&&hp.y<0.25)ra=mix(vec3(0.34,0.24,0.2),vec3(0.22,0.3,0.4),step(0.5,h3));  // a sofa, a desk
            if(abs(hp.x-fract(dx0+0.5))<0.07&&abs(hp.y-0.56)<0.075)ra=mix(vec3(0.3,0.36,0.46),vec3(0.62,0.5,0.3),step(0.5,h1));}  // a picture
          else if(t==tt.y){if(dd.y>0.0){ra=vec3(0.93);lamp=office>0.5?step(fract(hp.z*2.6+0.2),0.22)*step(abs(fract(hp.x*2.0)-0.5),0.4):1.0-smoothstep(0.04,0.1,length(hp.xz-vec2(0.5,D*0.5)));}
            else ra=mix(vec3(0.45,0.34,0.24),vec3(0.38,0.4,0.43),office);}
          else ra=wcol*0.88;
          float ld=length(hp-vec3(0.5,1.0,D*0.5));
          inC=ra*(1.0-0.45*hp.z/D)*Li*0.6;inE=ra*(0.4+0.8/(1.0+ld*ld*3.0))+lamp*1.6;}
        vec3 pc=inC*vec3(0.8,0.88,0.9)+inE*lc*lb*lit;
        gc=mix(pc,frameC,fm);gl=1.0-fm;}
      nc=mix(outgoingLight,gc,inO);np=gl*inO;}
    col=mix(nc,col,lod);pane=mix(np,pane,lod);sun=mix(sun,1.0,lod);}
  vec3 sky=mix(fHor*0.4,mix(fHor,fTop,smoothstep(0.0,0.6,rf.y)),smoothstep(-0.12,0.04,rf.y));
  float rw=reflAmt*(1.0-smoothstep(${(FACADE_SNAP*0.5).toFixed(1)},${FACADE_SNAP.toFixed(1)},distance(vNlW,reflPos)));
  vec3 env=mix(sky,reflAt(vNlW,rf,0.6),rw*0.75)*(0.9+0.2*h2);  // (a little sky sheen stays: shaded streets reflect very dark)
  float k=(0.16+0.6*fr)*pane*(1.0-0.88*lit);
  outgoingLight=mix(col,env,k)+fGlow*pow(max(dot(rf,S),0.0),300.0)*1.6*pane*(1.0-lit)*sun;
  // (you, mirrored in glass on the wall you're next to: MIR in js/renderer.js)
  float mo=mirOn*pane*(1.0-lit)*(1.0-step(0.4,abs(dot(mirN.xy,vNlW.xz)-mirN.z)))*step(0.7,dot(normalize(vNlN).xz,mirN.xy))*(1.0-step(8.0,distance(vNlW.xz,mirC.xz)));
  vec4 mr=texture2D(mirTex,gl_FragCoord.xy/mirRes);outgoingLight=mix(outgoingLight,mr.rgb,mr.a*mo*(0.5+0.4*fr));}
#include <envmap_fragment>`);
  const u=skyMat.uniforms;Object.assign(sh.uniforms,{fTop:u.top,fHor:u.hor,fSunDir:u.sunDir,fGlow:u.glow},REFL.u,MIR.u,FAC_U);
  sh.fragmentShader='uniform vec3 fTop,fHor,fSunDir,fGlow,mirN,mirC;uniform sampler2D mirTex;uniform float mirOn,fwOn;uniform vec2 mirRes,fwLit;\n'+REFL_GLSL+FAC_GLSL+sh.fragmentShader;
};
if(!renderer.capabilities.isWebGL2&&FAC_DERIV)facadeMat.extensions=Object.assign(facadeMat.extensions||{},{derivatives:true});
const FACADE_SNAP=140;  // (m from where the snapshot was taken: windows nearer reflect it, fading out from half this)
const propMat=new THREE.MeshLambertMaterial({vertexColors:true});
/* car bodies: like propMat, plus a reflection of the sky (strongest at a glancing angle, the ground's darkness below
   the horizon) and a soft highlight from the sun. How shiny each part is travels in its uv.x (GB.glossOf, set by
   carGeo in js/cars.js: glass, chrome, paint, dark plastic). The sky's own uniforms are shared, so it follows the
   time of day and the rain by itself; vNlW/vNlN come from the night-lights patch, which this material gets too. */
// (a soft sheen of the sky, not a mirror: the windows stay dark tinted glass with a sky-coloured sheen that grows at
// glancing angles. Paint (gloss ~0.1, pt) has a clearcoat: the sky reflected more and more toward the edges, a sharp sun
// highlight. Chrome (~0.6, cr) is a mirror of a sort: bright sky above a crisp horizon, dark ground below, a pin-point
// sun. On top, with the Reflections setting, the snapshot of the world round you (REFL in js/renderer.js) replaces the
// sky's colours on cars within 35-70 m of where it was taken: sharp in chrome and glass, nearly as sharp in paint
// (a clearcoat is a faint but crisp mirror), blurred in dark plastic (its smaller, blurrier copies: textureCube's third argument). See-through glass (carGlassMat) is clearer looking
// straight in and more of a mirror at a glancing angle, like real glass.)
const carMat=new THREE.MeshLambertMaterial({vertexColors:true});
// (a face with uv.x >= 2 takes its colour from the car atlas, CAR_ATLAS in js/carparts.js: number plates, grilles)
carMat.onBeforeCompile=sh=>{const u=skyMat.uniforms;Object.assign(sh.uniforms,{carTop:u.top,carHor:u.hor,carSunDir:u.sunDir,carGlow:u.glow,carAtlas:{value:CAR_ATLAS}},REFL.u,CAB.u,MIR.cu);
  sh.vertexShader='varying float vGloss;varying vec2 vCarUv;uniform vec3 carSunDir;uniform float selector;uniform vec4 cabA['+CAB_MAX+'],cabB['+CAB_MAX+'],cabC['+CAB_MAX+'];varying vec3 vCabP,vCabS;varying vec4 vCA,vCB,vCC;\n'+sh.vertexShader
  .replace('#include <begin_vertex>',`#include <begin_vertex>
if(uv.x < -13.5)transformed.z+=selector*.036;
vGloss=uv.x>1.5?0.14:uv.x;vCarUv=uv;
float cabinId=uv.y;
if(uv.x<0.0){
  cabinId=mod(uv.y,32.0);
  vGloss=cabinId<${CAB_MAX}.0?${CABIN_U.toFixed(3)}:0.06;
}
vCA=vec4(0.0,-9.0,0.0,0.0);vCB=vec4(0.0);vCC=vec4(0.0);vCabP=transformed;vec3 cabW=normalize(carSunDir);
vCabS=normalize(vec3(dot(cabW,modelMatrix[0].xyz),dot(cabW,modelMatrix[1].xyz),dot(cabW,modelMatrix[2].xyz)));
float cabT=0.0;if(abs(vGloss-${CABIN_U.toFixed(3)})<0.004){int ci=int(cabinId+0.5);vCA=cabA[ci];vCB=cabB[ci];vCC=cabC[ci];
  cabT=vCabS.y>0.02?clamp((vCB.z-transformed.y)/vCabS.y,0.0,4.0)+0.15:0.0;}`)
  .replace('#include <shadowmap_vertex>','#ifdef USE_SHADOWMAP\nworldPosition.xyz+=cabW*cabT;  // (the cabin: read the shadow where the sun gets in)\n#endif\n#include <shadowmap_vertex>');
  sh.fragmentShader='varying float vGloss;varying vec2 vCarUv;uniform sampler2D carAtlas;uniform float cabNight;uniform float selector;uniform vec3 carTop;uniform vec3 carHor;uniform vec3 carSunDir;uniform vec3 carGlow;varying vec3 vCabP,vCabS;varying vec4 vCA,vCB,vCC;uniform sampler2D mcTex;uniform float mcOn;uniform vec3 mcN;uniform vec4 mcA;uniform vec2 mcB,mcRes;\n'+REFL_GLSL+
  // how much sun reaches cabin point P (car type's glasshouse A, B, C: see CAB in js/carparts.js), s = toward the sun
  'float cabSun(vec3 P,vec3 s,vec4 A,vec4 B,vec4 C){if(s.y<0.02)return 0.0;float m=1.0,e=0.03;'+
  'if(P.y<A.x){vec3 Q=P+s*((A.x-P.y)/s.y);m*=(1.0-smoothstep(A.y-e,A.y+e,abs(Q.x)))*smoothstep(A.z-e,A.z+e,Q.z)*(1.0-smoothstep(A.w-e,A.w+e,Q.z));}'+
  'vec3 R=P+s*((B.z-P.y)/s.y);m*=1.0-(1.0-smoothstep(B.w-e,B.w+e,abs(R.x)))*smoothstep(B.x-e,B.x+e,R.z)*(1.0-smoothstep(B.y-e,B.y+e,R.z));'+
  'if(abs(s.x)>0.001){float t=(sign(s.x)*0.5*(A.y+B.w)-P.x)/s.x;vec3 E=P+s*t;float f=clamp((E.y-A.x)/(B.z-A.x),0.0,1.0),z0=mix(A.z,B.x,f),z1=mix(A.w,B.y,f);'+
  'if(t>0.0&&E.y>A.x&&E.y<B.z&&E.z>z0-0.1&&E.z<z1+0.1){float p=max(1.0-smoothstep(0.04,0.1,E.z-z0),1.0-smoothstep(0.04,0.1,z1-E.z));'+
  'p=max(p,max(1.0-smoothstep(0.05,0.08,abs(E.z-C.x)),1.0-smoothstep(0.05,0.08,abs(E.z-C.y))));m*=1.0-p;}}return m;}\n'+sh.fragmentShader
  .replace('#include <color_fragment>','#include <color_fragment>\nif(vCarUv.x>1.5)diffuseColor.rgb*=texture2D(carAtlas,vec2(vCarUv.x-2.0,vCarUv.y)).rgb;').replace('#include <envmap_fragment>',`{vec3 cn=normalize(vNlN),cv=normalize(cameraPosition-vNlW),rf=reflect(-cv,cn);
  float fr=pow(1.0-max(dot(cn,cv),0.0),4.0),gl=smoothstep(0.7,0.84,vGloss),cr=smoothstep(0.4,0.6,vGloss)*(1.0-gl),pt=smoothstep(0.07,0.095,vGloss)*(1.0-smoothstep(0.12,0.2,vGloss));
  vec3 sky=mix(carHor,carTop,smoothstep(0.0,0.6,rf.y));
  vec3 env=mix(carHor*0.5,mix(carHor,carTop,0.55),smoothstep(-0.35,0.55,rf.y));
  env=mix(env,mix(carHor*0.35,sky*0.85,smoothstep(-0.15,0.2,rf.y)),pt);
  env=mix(env,mix(carHor*0.25,sky*1.1,smoothstep(-0.03,0.03,rf.y)),cr);
  float rw=reflAmt*(1.0-smoothstep(35.0,70.0,distance(vNlW,reflPos)));
  float rb=mix(mix(mix(3.5,1.2,pt),0.0,cr),0.3,gl);  // (box projected, blending from the snapshot before to the newest)
  if(reflAmt>0.0)env=mix(env,reflAt(vNlW,rf,rb)*mix(mix(1.0,0.9,pt),1.15,cr),rw);
  float cab=1.0-step(0.004,abs(vGloss-${CABIN_U.toFixed(3)}));  // (the cabin, CABIN_U in js/carparts.js: in the roof's shade, no shine)
  float k=mix(vGloss*(0.25+0.6*fr),0.13+0.45*fr,gl);k=mix(k,0.025+0.32*fr,pt);k=mix(k,0.72,cr);
  k=mix(k,mix(mix(k,0.06+0.5*fr,pt),0.24+0.6*fr,gl),rw);  // (the real street is darker than the sky: a stronger mirror in paint and glass to show it)
  k*=1.0-cab;float sp=max(dot(rf,normalize(carSunDir)),0.0)*(1.0-cab);
  // (you, mirrored in the car beside you: MIR in js/renderer.js; a blurred picture, more on paint, a little on glass)
  if(mcOn>0.0){float on=mcOn*(1.0-cab)*(1.0-step(0.45,abs(dot(mcN.xy,vNlW.xz)-mcN.z)))*(1.0-step(mcB.x+0.25,abs(dot(mcA.zw,vNlW.xz-mcA.xy))))*step(0.35,dot(cn.xz,mcN.xy))*(1.0-step(mcB.y,vNlW.y));
   float rad=mix(mix(mix(9.0,7.0,pt),0.5,cr),2.0,gl);vec2 uv0=gl_FragCoord.xy/mcRes,px=rad/mcRes;vec4 acc=texture2D(mcTex,uv0)*2.0;
   for(int i=0;i<8;i++){float a=float(i)*0.7854+0.4;acc+=texture2D(mcTex,uv0+vec2(cos(a),sin(a))*px);}acc/=10.0;
   float ma=acc.a*on;env=mix(env,acc.rgb/max(acc.a,0.001),ma);k=mix(k,max(k,mix(mix(mix(0.12,0.3+0.3*fr,pt),0.75,cr),0.42+0.3*fr,gl)),ma);}
  vec3 spc=carGlow*(pow(sp,mix(60.0,22.0,gl))*vGloss*mix(1.2,0.3,gl)*(1.0-pt-cr)+pow(sp,140.0)*0.9*pt+pow(sp,260.0)*2.2*cr);
#ifdef CAR_SEE
  // see-through glass (carGlassMat): it hides CAR_TINT of what's behind looking straight in, nearly all of it at a
  // glancing angle, and its reflection is added on top (divided by how much it hides, since the blend multiplies by it)
  float ga=clamp(${CAR_TINT.toFixed(3)}+0.6*fr,0.0,1.0);diffuseColor.a=ga;outgoingLight+=(env*k+spc)/ga;
#else
  if(abs(vCarUv.x-.113)<.001){
    // A broad tinted reflection underneath a narrower clear coat. Reuse
    // the existing sky and street sample, fading the extra coat with range.
    float nearPaint=1.-smoothstep(9.,35.,distance(cameraPosition,vNlW));
    float coat=nearPaint*(.05+.12*fr);
    k+=coat*(1.-k);
    spc+=nearPaint*carGlow*diffuseColor.rgb*(.24*pow(sp,13.));
    outgoingLight+=nearPaint*diffuseColor.rgb*sky*.095*smoothstep(-.5,.65,rf.y);
  }
  outgoingLight=mix(outgoingLight,env,k)+spc;
#endif
  // (the cabin: CABIN_AMB of the sky's light, the sun only where it gets in: CAB in js/carparts.js)
  if(cab>0.5)outgoingLight+=lcLight(reflectedLight.directDiffuse*cabSun(vCabP,vCabS,vCA,vCB,vCC),reflectedLight.indirectDiffuse*${CABIN_AMB.toFixed(3)},diffuseColor.rgb)-lcLight(reflectedLight.directDiffuse,reflectedLight.indirectDiffuse,diffuseColor.rgb);
  // The selector and upholstery share the driven body's existing material.
  if(vCarUv.x < -7.5){
    float part=-vCarUv.x;
    float daylight=1.-cabNight;
    float gleam=pow(max(0.,dot(cn,cv)),9.);
    vec3 fill=mix(vec3(.058,.095,.135),vec3(.33,.35,.37),daylight);
    outgoingLight+=diffuseColor.rgb*fill;
    if(part>11.5&&part<13.5){
      bool selected=part<12.5?selector>.5:selector<-.5;
      vec3 led=part<12.5?vec3(.34,1.,.78):vec3(1.,.46,.24);
      outgoingLight=selected?led:vec3(.37,.4,.43);
    }else if(part>10.5){
      outgoingLight+=diffuseColor.rgb*(.16+gleam*.36)*(.38+.62*daylight);
    }else if(part>9.75){
      // Webbing only shows its fine weave at arm's length.
      float threads=sin(dot(vCabP,vec3(1960.,-1410.,750.)));
      outgoingLight*=.88+.085*threads*(1.-smoothstep(.24,.65,distance(vNlW,cameraPosition)));
    }else{
      vec3 q=fract(floor(vCabP*1120.)*.1031);
      q+=dot(q,q.yzx+33.33);
      float detail=1.-smoothstep(.4,1.28,distance(vNlW,cameraPosition));
      outgoingLight*=1.+(fract((q.x+q.y)*q.z)-.5)*.19*detail;
      outgoingLight+=vec3(.065,.073,.083)*(fr+.29*gleam)*daylight;
      if(part>8.5){
        // Unroll the centre pad in metres. Carry the same stitch pitch
        // across the seat base and back, independent of car dimensions.
        float x=abs(abs(vCabP.x)-.37),d=part-9.;
        float holes=length(fract(vec2(x,d)*111.)-.5);
        outgoingLight*=1.-.43*(1.-smoothstep(.10,.24,holes))*detail;
        float seam=abs(x-.121);
        outgoingLight*=.56+.44*smoothstep(.001,.005,seam);
        float thread=(1.-smoothstep(.0006,.0017,seam))*(1.-smoothstep(.25,.41,abs(fract(d*88.)-.5)));
        outgoingLight+=mix(vec3(.53,.42,.29),vec3(.96,.055,.025),step(31.5,vCarUv.y))*thread*detail*(.24+.76*daylight);
      }
    }
  }else if(vCarUv.x < -6.5){
    // Soft fill inside the cabin. Keep the roadster's open-air lighting.
    outgoingLight+=diffuseColor.rgb*(.26+.15*fr)*(1.-.92*cabNight)*step(vCarUv.y,30.);
  }else if(vCarUv.x < -5.5){
    vec3 q=fract(floor(vCabP*1480.)*.1031);
    q+=dot(q,q.yzx+33.33);
    float grain=fract((q.x+q.y)*q.z)-.5;
    float falloff=1.-smoothstep(.23,.73,distance(vNlW,cameraPosition));
    outgoingLight+=diffuseColor.rgb*vec3(.145,.155,.174)*(1.-.92*cabNight);
    outgoingLight*=1.+grain*.16*falloff;
  }else if(vCarUv.x<0.0){
    // Dashboard surfaces are tagged by dashboard() in cabindetail.js.
    float finish=floor(.5-vCarUv.x),h=vCarUv.x+finish;
    float light=cabNight*step(31.5,vCarUv.y);
    float brushed=1.0-step(.5,abs(finish-3.0));
    float detail=1.0-smoothstep(.6,1.7,distance(vNlW,cameraPosition));
    vec2 p=vec2(vCabP.x,h-vCabP.z*.61);
    vec3 q=fract(floor(p.xyx*mix(vec3(570.),vec3(22.,930.,22.),brushed))*.1031);
    q+=dot(q,q.yzx+33.33);
    float grain=fract((q.x+q.y)*q.z)-.5;
    outgoingLight*=1.0+grain*.215*detail;
    if(finish<1.5){
      // Long polished grain follows the fascia on the touring and classic cars.
      float fibre=h+sin(p.x*12.)*.003+sin(27.*p.x+18.*h)*.0018;
      float wood=sin(fibre*590.+1.4*sin(fibre*210.));
      outgoingLight+=diffuseColor.rgb*(.19+.14*(1.-cabNight));
      outgoingLight*=1.+detail*(.13*wood+.12*grain);
      outgoingLight+=vec3(.16,.13,.09)*fr;
    }else if(brushed>.5){
      float shine=.48+.47*smoothstep(-.098,-.086,h)+.28*pow(max(0.,dot(cv,cn)),8.);
      outgoingLight*=shine;
      float strip=1.-smoothstep(.0009,.0025,abs(h+.0885));
      outgoingLight+=vec3(.55,.63,.69)*shine*(1.-cabNight)*(.27+.17*grain*detail);
      outgoingLight+=vec3(.135,.56,.69)*light*strip;
    }else{
      // Two seams follow the brow and the lower edge of the trim.
      float seam=abs(h-(finish>3.5?-.113:.018));
      if(finish<4.5&&seam<.005){
        outgoingLight*=.55+.45*smoothstep(.001,.004,seam);
        float stitch=(1.0-smoothstep(.00065,.00145,seam))*(1.0-smoothstep(.25,.4,abs(fract(p.x*96.)-.5)));
        outgoingLight+=vec3(.288,.245,.195)*stitch*detail*(1.0-.7*cabNight);
      }
      float edge=exp(-abs(h+.099)*32.);
      float spill=exp(-abs(p.x-.074)*4.)+exp(-abs(p.x+.37)*7.);
      outgoingLight+=light*(vec3(.027,.14,.18)*edge+vec3(.04,.087,.137)*spill);
      outgoingLight+=vec3(.065,.077,.09)*(1.0-cabNight)*fr;
    }
  }
  }
#include <envmap_fragment>`);};
const glowMat=new THREE.MeshBasicMaterial({color:0x8a8270,vertexColors:true});  // k.G boxes: white = normal lamp glow, other colours tint it
const carLightMat=new THREE.MeshBasicMaterial({vertexColors:true});
const groundTex=makeGround(); groundTex.repeat.set(20,20);
const groundMat=new THREE.MeshPhongMaterial({map:groundTex,specular:0x111111,shininess:8,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2});  // always behind what's built on it, even far away
const ground=new THREE.Mesh(new THREE.PlaneGeometry(CH*20,CH*20),groundMat);
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; ground.layers.enable(REFL_LAYER); scene.add(ground);
export {FAC_HR,FAC_SLOPE,FAC_STEEP,canvasTex,FACADES,makeFacade,makeGround,facadeTex,facadeEm,facadeMat,FACADE_SNAP,
  propMat,carMat,glowMat,carLightMat,groundTex,groundMat,ground,FAC_Q,FAC_WIN,FAC_SET,FAC_U,FAC_DERIV,FAC_GLSL,
  FAC_ROWS};

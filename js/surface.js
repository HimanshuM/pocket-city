/* ---------- surface detail ---------- */
import * as THREE from 'three';
import {OPT,rng} from './util.js';
import {renderer} from './renderer.js';
import {facadeMat,groundMat,propMat} from './textures.js';
import {terMat} from './terrain.js';
/* Roads, pavements, grass and sand were one flat colour each. Here every piece of ground gets fine detail from one small
   picture of noise (SD_TEX, made once at load, repeating, with blurred copies for far away so nothing shimmers), laid
   over the world by position, so it needs no image files and no draw calls:
     red    grain: specks from a few millimetres to a few centimetres (tarmac's stones, concrete, sand)
     green  blotches: soft patches (wear, stains, patchy grass), read at two sizes (11 m and 47 m across a copy)
     blue   cracks: a web of thin lines, only some of them drawn
     alpha  short strokes all one way (blades of grass, read twice crossed; streaks down a wall)
   The shader works out what a surface is from its colour: tarmac (dark grey) gets strong grain, blotches and cracks in
   patches; concrete and paving (light grey) a finer grain, stains, and at street level in the old cities joints every
   metre (a slab each, a touch lighter or darker than the next); grass gets blades, patches and a shift of hue between
   yellower and bluer green; sand a grain; anything else a faint grain, and walls faint streaks. Each kind fades into
   the next (weights, not ifs), since the terrain's colours blend into each other.
   Only things that stand still get it: the pattern is fixed to the world, so on a ship's deck it would stream past.
   A block's or tile's own shapes are marked (surfMark, from meshOf: their uv.y becomes SD_UV; models copied in with
   GB.geo, such as scenery cars and still people, keep theirs), the terrain and the road plane always have it. Trees
   (their uv.x says they sway) don't. Setting: Surface detail (OPT.detail), off on Low. */
const SD_N=512,SD_UV=0.9,SD_SLAB=1;
function sdTexture(){
  const N=SD_N,d=new Uint8Array(N*N*4),r=rng(4711),cl=v=>v<0?0:v>1?255:v*255;
  // smooth noise that repeats across the picture: P cells across, a random value at each corner
  const lat=P=>{const g=new Float32Array(P*P);for(let i=0;i<g.length;i++)g[i]=r();
    return (x,y)=>{const fx=x*P,fy=y*P,i0=Math.floor(fx),j0=Math.floor(fy),u=fx-i0,v=fy-j0,su=u*u*(3-2*u),sv=v*v*(3-2*v),i=((i0%P)+P)%P,j=((j0%P)+P)%P,i1=(i+1)%P,j1=(j+1)%P;
      const a=g[j*P+i],b=g[j*P+i1],c=g[j1*P+i],e=g[j1*P+i1];return a+(b-a)*su+(c-a)*sv+(a-b-c+e)*su*sv;};};
  const o=[4,8,16,32,64,128,256].map(lat),wx=lat(8),wy=lat(8);
  const W=new Float32Array(N*N);for(let i=0;i<W.length;i++)W[i]=r();
  // the cracks' web: one point in each of PC x PC cells; a line where the two nearest points are equally far
  const PC=6,px=new Float32Array(PC*PC),py=new Float32Array(PC*PC);for(let i=0;i<PC*PC;i++){px[i]=0.15+r()*0.7;py[i]=0.15+r()*0.7;}
  const keep=(a,b)=>{const lo=Math.min(a,b),hi=Math.max(a,b);let h=Math.imul(lo*73+hi+11,374761393);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296<0.34;};
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=i/N,y=j/N,q=(j*N+i)*4,v4=o[4](x,y),v5=o[5](x,y);
    // grain: single specks, and lumps of two and four of them
    d[q]=cl(0.5+((W[j*N+i]-0.5)*0.5+(o[6](x,y)-0.5)*0.75+(v5-0.5)*0.75)*1.25);
    // blotches
    const f=o[0](x,y)*0.36+o[1](x,y)*0.26+o[2](x,y)*0.18+o[3](x,y)*0.12+v4*0.08;d[q+1]=cl(0.5+(f-0.5)*2.6);
    // cracks (the web bent a little, so its lines aren't ruler-straight)
    const cx=x+(wx(x,y)-0.5)*0.09+(v4-0.5)*0.012,cy=y+(wy(x,y)-0.5)*0.09+(o[4](y,x)-0.5)*0.012,gx=Math.floor(cx*PC),gy=Math.floor(cy*PC);
    let d1=9,d2=9,n1=-1,n2=-1;
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const ci=((gx+a)%PC+PC)%PC,cj=((gy+b)%PC+PC)%PC,id=cj*PC+ci,ex=(gx+a+px[id])/PC-cx,ey=(gy+b+py[id])/PC-cy,e=Math.sqrt(ex*ex+ey*ey);
      if(e<d1){d2=d1;n2=n1;d1=e;n1=id;}else if(e<d2){d2=e;n2=id;}}
    d[q+2]=keep(n1,n2)?cl(1-(d2-d1)/0.0034):0;
    // strokes: specks smeared along y
    let s=0;for(let k=-5;k<=5;k++)s+=W[((j+k+N)%N)*N+i]*(1-Math.abs(k)/6);d[q+3]=cl(0.5+(s/6-0.5)*2.4+(v5-0.5)*0.5);}
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;return t;}
const SD_U={sdTex:{value:sdTexture()},sdOn:{value:OPT.detail===false?0:1}};
// (how much ground one pixel covers, for the joints: from the picture itself where the graphics card can say)
const SD_DERIV=renderer.capabilities.isWebGL2||!!renderer.extensions.get('OES_standard_derivatives');
const SD_GLSL=`uniform sampler2D sdTex;uniform float sdOn;
vec3 surfDetail(vec3 c){
  vec3 n=normalize(vNlN);
  if(abs(n.y)<0.5){  // a wall: grain, soft stains, streaks running down it
    vec2 q=abs(n.x)>abs(n.z)?vNlW.zy:vNlW.xy;
    float g=texture2D(sdTex,q*0.31).r-0.5,b=texture2D(sdTex,q*0.091).g-0.5,s=texture2D(sdTex,vec2(q.x*0.83,q.y*0.11)).a-0.5;
    return c*(1.0+g*0.09+b*0.09+s*0.08);}
  vec2 p=vNlW.xz;
  vec4 t1=texture2D(sdTex,p*0.73),t3=texture2D(sdTex,p*0.17),t2=texture2D(sdTex,p*0.091+0.37);
  float b2=texture2D(sdTex,p*0.0213+0.11).g-0.5,bl=texture2D(sdTex,p.yx*0.59+0.5).a-0.5;
  float gr=(t1.r-0.5)*0.55+(t3.r-0.5)*0.75,b1=t2.g-0.5;
  float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),sat=mx-mn;
  float wG=smoothstep(1.02,1.16,c.g/max(c.r,0.01))*smoothstep(1.05,1.22,c.g/max(c.b,0.01));
  float wA=(1.0-smoothstep(0.34,0.44,mx))*(1.0-smoothstep(0.05,0.11,sat))*(1.0-wG);
  float wC=smoothstep(0.42,0.54,mx)*(1.0-smoothstep(0.09,0.17,sat))*(1.0-wG);
  float wS=smoothstep(0.08,0.18,c.r-c.b)*smoothstep(0.5,0.66,c.r)*step(c.g,c.r)*(1.0-wG)*(1.0-wC);
  float wO=clamp(1.0-wG-wA-wC-wS,0.0,1.0),lvl=smoothstep(0.93,0.98,n.y);
  float d=1.0+wO*(gr*0.09+b1*0.08)+wA*(gr*0.4+b1*0.15+b2*0.1)+wC*(gr*0.14+b1*0.1+b2*0.07)
    +wS*(gr*0.16+b1*0.1+(t1.a-0.5)*0.06)+wG*(((t1.a-0.5)+bl)*0.2+(t3.a-0.5)*0.14+b1*0.13+b2*0.09);
  d*=1.0-(wA*0.42+wC*0.16)*lvl*t2.b*smoothstep(0.0,0.14,b2);  // cracks, in patches
  c*=d;
  c=mix(c,c*mix(vec3(1.06,1.0,0.87),vec3(0.95,1.0,1.05),clamp(0.5+b1*1.3+b2*0.8,0.0,1.0)),wG);  // grass: yellower here, bluer there
  // paving joints at street level (the old cities' lots and pavements are square to the world): a slab each metre
  if(wC>0.01&&vNlW.y>0.1&&vNlW.y<0.45&&lvl>0.5){
    float dist=distance(vNlW,cameraPosition);
    ${SD_DERIV?'vec2 fw=fwidth(p);':'vec2 fw=vec2(dist*dist*0.0017/max(abs(cameraPosition.y-vNlW.y),0.4));'}
    vec2 e=(0.5-abs(fract(p/${SD_SLAB.toFixed(1)})-0.5))*${SD_SLAB.toFixed(1)},w=max(vec2(0.011),fw);
    vec2 ln=(1.0-smoothstep(vec2(0.0),w,e))*min(vec2(1.0),0.011/w*1.6);
    vec2 id=floor(p/${SD_SLAB.toFixed(1)});float h=fract(sin(dot(mod(id,vec2(512.0)),vec2(12.9898,78.233)))*43758.5453);
    c*=1.0-wC*(0.3*max(ln.x,ln.y)+(h-0.5)*0.07*(1.0-smoothstep(25.0,70.0,dist)));}
  return c;}
`;
// which: 'prop' (only marked shapes), 'ter' (all but trees), 'all'
function addSurface(mat,which){
  const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,SD_U);
    if(which!=='all')sh.vertexShader='varying float vSd;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSd='+(which==='prop'?'step(0.7,uv.y)*':'')+'step(-9.5,uv.x);');
    sh.fragmentShader=sh.fragmentShader.replace('void main() {',(which!=='all'?'varying float vSd;\n':'')+SD_GLSL+'void main() {')
      .replace('#include <color_fragment>','#include <color_fragment>\n  if(sdOn>0.5'+(which!=='all'?'&&vSd>0.5':'')+')diffuseColor.rgb=surfDetail(diffuseColor.rgb);');};
  const key=mat.customProgramCacheKey;mat.customProgramCacheKey=()=>key.call(mat)+'+surf';
  if(!renderer.capabilities.isWebGL2&&SD_DERIV)mat.extensions=Object.assign(mat.extensions||{},{derivatives:true});
  mat.needsUpdate=true;}
addSurface(groundMat,'all');addSurface(propMat,'prop');addSurface(terMat,'ter');addSurface(facadeMat,'all');  // (buildings: their walls' grain and streaks, their roofs)
// a builder's own shapes get the detail (not models copied in with GB.geo): before it's built into a mesh
function surfMark(gb){const u=gb.uv;for(let i=1;i<u.length;i+=2)if(u[i]===0.48)u[i]=SD_UV;}
export {SD_N,SD_UV,SD_SLAB,sdTexture,SD_U,SD_DERIV,SD_GLSL,addSurface,surfMark};

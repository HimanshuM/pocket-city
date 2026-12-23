/* ---------- surface detail ---------- */
import * as THREE from 'three';
import {detailed} from './visuals.js';
import {terrainArt,groundScans,coverGLSL} from './groundcover.js';
import {OPT,rng} from './util.js';
import {renderer} from './renderer.js';
import {facadeMat,groundMat,propMat} from './textures.js';
import {SEA_Y} from './coast.js';
import {terMat} from './terrain.js';
import {propDepthMat} from './clouds.js';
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
/* Relief (bumpy surfaces, 2026-12-12; follows the Surface detail setting). A flat face is lit evenly; a real surface
   has lumps, joints and cracks that catch the light on one side and are shaded on the other. Nothing is added to
   the shapes: the light at each pixel is worked out for the surface as tilted by its relief's slope there.
   - Where the slopes come from: a second small picture, SD_NRM, made with the noise picture and laid over the world
     the same way: red and green how steeply a field of lumps rises across and down it (SD_LUMP: how high its lumps
     of 2, 4, 8, 16 and 32 points are, in points; read at two sizes, so stones of a centimetre or two close up and
     lumps of 5 to 40 cm that still show from across the street), blue and alpha the sides of the cracks. Blurred
     copies far off average to level, so nothing shimmers. Paving joints (chamfered grooves, each slab a hair out of
     level) are worked out exactly from where a point is on its slab. A building's wall brings its own slopes in
     its second picture (mortar joints, boards, bands, sills: js/textures.js).
   - surfDetail adds them up into sdGrad, the slope as a direction in the world (how much higher the surface gets
     a metre along it), by what the surface is: tarmac rough, concrete smoother, paint a smooth skin over it,
     grass and sand lumpy, a wall's roughness.
   - The light (BUMP_LIGHT; groundMat, which is Phong, gets its normal tilted and does the sun's share itself): the
     sun's share is scaled by how the tilted surface faces it against how the flat one does (at most BUMP_MAX
     times: a low sun rakes across the lumps), the sky's by whether it tilts up and toward the sun's side of the
     sky (BUMP_SKY: so relief shows in the shade too), and lamps and headlights use the tilted normal too (nlBump,
     js/nightlights.js). Fades out between 60 and 120 m. SD_U.sdBmp scales it (0: flat).
   No draw calls; three more texture reads a pixel of ground, one of wall. */
const SD_LUMP=[0.4,1.3,2.6,1.6,1.2],SD_SLOPE=1;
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
  const Hh=new Float32Array(N*N),Cc=new Float32Array(N*N);  // (heights for the relief, below: lumps, and the cracks)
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
    d[q+2]=keep(n1,n2)?cl(1-(d2-d1)/0.0034):0;Cc[j*N+i]=d[q+2]/255;
    Hh[j*N+i]=(o[6](x,y)-0.5)*SD_LUMP[0]+(v5-0.5)*SD_LUMP[1]+(v4-0.5)*SD_LUMP[2]+(o[3](x,y)-0.5)*SD_LUMP[3]+(o[2](x,y)-0.5)*SD_LUMP[4];
    // strokes: specks smeared along y
    let s=0;for(let k=-5;k<=5;k++)s+=W[((j+k+N)%N)*N+i]*(1-Math.abs(k)/6);d[q+3]=cl(0.5+(s/6-0.5)*2.4+(v5-0.5)*0.5);}
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;
  // the slopes: how steeply the lumps (red across, green down the picture) and the cracks' sides (blue, alpha) rise
  // from one point of the picture to the next, 0.5 level, SD_SLOPE at 0 and 1
  const e=new Uint8Array(N*N*4),sl=(F,i,j,k)=>cl(0.5+0.5*k*(F[((j+N)%N)*N+(i+1)%N]-F[((j+N)%N)*N+(i+N-1)%N])/2/SD_SLOPE),sd=(F,i,j,k)=>cl(0.5+0.5*k*(F[((j+1)%N)*N+i]-F[((j+N-1)%N)*N+i])/2/SD_SLOPE);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const q=(j*N+i)*4;e[q]=sl(Hh,i,j,1);e[q+1]=sd(Hh,i,j,1);e[q+2]=sl(Cc,i,j,-1);e[q+3]=sd(Cc,i,j,-1);}
  const t2=new THREE.DataTexture(e,N,N,THREE.RGBAFormat);t2.wrapS=t2.wrapT=THREE.RepeatWrapping;t2.generateMipmaps=true;
  t2.minFilter=THREE.LinearMipmapLinearFilter;t2.magFilter=THREE.LinearFilter;t2.anisotropy=t.anisotropy;t2.needsUpdate=true;return [t,t2];}
const [SD_TEX,SD_NRM]=sdTexture();
const SD_U={sdTex:{value:SD_TEX},sdNrm:{value:SD_NRM},sdOn:{value:OPT.detail===false?0:1},sdFol:{value:OPT.plants===0?0:1},sdBmp:{value:1}};
// (how much ground one pixel covers, for the joints: from the picture itself where the graphics card can say)
const SD_DERIV=renderer.capabilities.isWebGL2||!!renderer.extensions.get('OES_standard_derivatives');
/* Wear (the fifth step toward a more realistic look, 2026-12-11), all in surfDetail, so it follows the same setting:
     tarmac   cracks sealed with tar (wide dark lines, in some stretches), repair patches (a rectangle of newer or
              older tarmac in some 7 m squares, a tar seam round it), oil drips; along a road whose strips say where
              across it a point is (SD_ROAD: uv.y from one edge's value to the other's, js/v2roads.js): a dark line
              of drips down the middle of each lane, paler wheel tracks, dust along the edges
     paint    road markings worn through to the tarmac in patches and chipped (shapes marked SD_PAINT, e.g. with
              GB's uvy; everything bright on the old cities' road plane)
     concrete chewing gum spots, the odd cracked slab
     walls    dirty streaks running down, in patches */
const SD_PAINT=0.96,SD_ROAD=[0.74,0.86],SD_IN=0.88,SD_RAIL=[0.5,0.58],SD_PAVE=[0.62,0.72];
/* Railings (balconies: js/trim.js). A railing is one flat face; the shader leaves out the gaps between its bars. Its
   uv.y runs from SD_RAIL[0] at its foot to SD_RAIL[1] at the handrail (1 m), its uv.x along it in units of about a
   metre (a post at each whole number) plus 100 x its kind: 0 upright bars (eight a unit, on a bottom rail), 1 posts
   and three wires, 2 a lattice. Thin parts are never drawn thinner than about a pixel, and the bars fade out (a few
   pixels at a time, in a fixed pattern on the screen) once they're too close together to tell apart, so nothing
   shimmers far off: from there a railing is its handrail, bottom rail and posts. The shadows' depth material does
   the same, so a railing's shadow has gaps too. Always on (whatever the Surface detail setting). */
const RAIL_GLSL=`bool railGap(float u,float m){
  float kd=floor(u*0.01+0.001);u-=kd*100.0;float y=(m-${SD_RAIL[0].toFixed(2)})/${(SD_RAIL[1]-SD_RAIL[0]).toFixed(2)};
  ${SD_DERIV?`float pu=fwidth(u),py=fwidth(m)/${(SD_RAIL[1]-SD_RAIL[0]).toFixed(2)};`:'float pu=0.004,py=0.004;'}
  if(y>1.0-max(0.05,py*1.5))return false;  // the handrail
  if(abs(fract(u+0.5)-0.5)<max(0.022,pu*0.7))return false;  // posts
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  if(kd>0.5&&kd<1.5){float e=abs(fract(y*4.0+0.5)-0.5)*0.25;return !(e<max(0.011,py*0.45)&&1.0-smoothstep(0.08,0.15,py)>j);}  // wires
  if(abs(y-0.1)<max(0.018,py*0.7))return false;  // the bottom rail
  if(y<0.1)return true;
  if(kd<0.5){float e=abs(fract(u*8.0+0.5)-0.5)*0.125;return !(e<max(0.013,pu*0.45)&&1.0-smoothstep(0.042,0.078,pu)>j);}  // bars
  float pp=max(pu,py),e=min(abs(fract((u+y)*5.0+0.5)-0.5),abs(fract((u-y)*5.0+0.5)-0.5))*0.2;  // a lattice
  return !(e<max(0.012,pp*0.45)&&1.0-smoothstep(0.05,0.09,pp)>j);}
`;
const SD_GLSL=`uniform sampler2D sdTex,sdNrm;uniform float sdOn,sdFol,sdBmp;
vec3 sdGrad=vec3(0.0);  // (the relief's slope here, in the world: see Relief above)
vec2 sdSl(vec4 t){return (t.rg-0.5)*${(2*SD_SLOPE).toFixed(1)};}
float sdH(vec2 i){return fract(sin(dot(mod(i,vec2(512.0)),vec2(12.9898,78.233)))*43758.5453);}
vec3 surfDetail(vec3 c,float m){
  vec3 n=normalize(vNlN);bool in_=m>0.87&&m<0.89;
  // (indoors, evenLight in js/v2shops.js has tilted the walls' normals up, the shops' linings twice over: which way
  // a face really looks comes from the face itself there)
  ${SD_DERIV?'if(in_)n=normalize(cross(dFdx(vNlW),dFdy(vNlW)));':''}
  if(abs(n.y)<0.5||in_&&${SD_DERIV?'abs(n.y)<0.7':'n.y<0.95'}){  // a wall: grain, soft stains, streaks running down it, dirtier streaks in patches (outdoors)
#ifdef SD_PROP
    ${detailed('pavement')?`if(vSdU>2045.0 && vSdU<3100.0 && m>=.62 && m<.72){
      float deep=64.0-100.0*m;
      float seam=abs(fract(vSdU+.5)-.5);
      c*=mix(1.08,.62,smoothstep(.01,.16,deep))*(.54+.46*smoothstep(.0,.012,seam));
    }`:''}
#endif
    vec2 q=abs(n.x)>abs(n.z)?vNlW.zy:vNlW.xy;
    float g=texture2D(sdTex,q*0.31).r-0.5,b=texture2D(sdTex,q*0.091).g-0.5,s=texture2D(sdTex,vec2(q.x*0.83,q.y*0.11)).a-0.5;
    if(in_)return c*(1.0+g*0.07+b*0.06);
    {vec2 sg=sdSl(texture2D(sdNrm,q*0.31))*0.3;vec3 ax=abs(n.x)>abs(n.z)?vec3(0.0,0.0,1.0):vec3(1.0,0.0,0.0);
#ifdef SD_PROP
      // (rough like plaster or concrete where it's grey or pale; painted, dark or metal things smoother)
      float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));sg*=0.25+0.75*(1.0-smoothstep(0.1,0.3,mx-mn))*smoothstep(0.2,0.45,mx);
#endif
      sdGrad=sg.x*normalize(ax-n*dot(ax,n))+sg.y*(vec3(0.0,1.0,0.0)-n*n.y);}
    float st=texture2D(sdTex,vec2(q.x*0.06,q.y*0.007)+0.4).a,pa=texture2D(sdTex,q*0.019+0.7).g;
    return c*(1.0+g*0.09+b*0.09+s*0.08)*(1.0-0.12*smoothstep(0.56,0.74,st)*smoothstep(0.42,0.64,pa));}
  vec2 p=vNlW.xz;float dist=distance(vNlW,cameraPosition);
  ${SD_DERIV?'vec2 fw=fwidth(p);':'vec2 fw=vec2(dist*dist*0.0017/max(abs(cameraPosition.y-vNlW.y),0.4));'}
  float px=max(fw.x,fw.y);
  vec4 t1=texture2D(sdTex,p*0.73),t3=texture2D(sdTex,p*0.17),t2=texture2D(sdTex,p*0.091+0.37);
  float b2=texture2D(sdTex,p*0.0213+0.11).g-0.5,bl=texture2D(sdTex,p.yx*0.59+0.5).a-0.5;
  float gr=(t1.r-0.5)*0.55+(t3.r-0.5)*0.75,b1=t2.g-0.5;
  if(in_)return c*(1.0+gr*0.12+b1*0.07);  // (a floor indoors: no cracks, oil or joints)
  float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),sat=mx-mn;
  float wG=smoothstep(1.02,1.16,c.g/max(c.r,0.01))*smoothstep(1.05,1.22,c.g/max(c.b,0.01));
  float wA=(1.0-smoothstep(0.34,0.44,mx))*(1.0-smoothstep(0.05,0.11,sat))*(1.0-wG);
  float wC=smoothstep(0.42,0.54,mx)*(1.0-smoothstep(0.09,0.17,sat))*(1.0-wG);
  float wS=smoothstep(0.08,0.18,c.r-c.b)*smoothstep(0.5,0.66,c.r)*step(c.g,c.r)*(1.0-wG)*(1.0-wC);
  float wO=clamp(1.0-wG-wA-wC-wS,0.0,1.0),lvl=smoothstep(0.93,0.98,n.y);
#ifdef SD_GROUND
  float pnt=smoothstep(0.5,0.7,mx);
#else
  float pnt=step(0.93,m);
#endif
  float d=1.0+wO*(gr*0.09+b1*0.08)+wA*(gr*0.4+b1*0.15+b2*0.1)+wC*(gr*0.14+b1*0.1+b2*0.07)
    +wS*(gr*0.16+b1*0.1+(t1.a-0.5)*0.06)+wG*(((t1.a-0.5)+bl)*0.2+(t3.a-0.5)*0.14+b1*0.13+b2*0.09);
#ifdef SD_DUNES
  if(wS>.1&&vNlW.y<.7&&vNlW.y>-.77){
    // Wind ripples break up into shorter crests. Fade before they alias.
    float nearSand=wS*lvl*(1.-smoothstep(.045,.19,px));
    float ridge=dot(p,vec2(5.4,17.9))+b1*5.+b2*9.+sin(p.x*1.8+p.y);
    float ripples=sin(ridge)+.34*sin(2.*ridge+.9);
    float grit=smoothstep(.73,.96,t1.r+.22*bl);
    d*=1.+wS*(b1*.16+b2*.17)+nearSand*(ripples*(.032+.052*bl)-grit*.38);
  }
#endif
  float crk=lvl*smoothstep(0.0,0.14,b2);
  d*=1.0-(wA*0.42+wC*0.16)*crk*t2.b;  // cracks, in patches
  // relief: lumps at two sizes by what the surface is, the cracks' sides
  vec2 sgL=sdSl(texture2D(sdNrm,p*0.17)),sgS=sdSl(texture2D(sdNrm,p*0.73));  // (lumps of 5 to 40 cm; stones of 1 or 2)
  vec2 sg=sgL*(wA*0.3+wC*0.3+wS*0.7+wG*0.8+wO*0.35)+sgS*(wA*0.9+wC*0.2+wS*0.3+wG*0.45+wO*0.2);
  sg+=(texture2D(sdNrm,p*0.091+0.37).ba-0.5)*${(2*SD_SLOPE).toFixed(1)}*(wA+wC*0.7)*crk;
  c*=d*(1.0-wS*0.3*(1.0-smoothstep(${(SEA_Y+0.04).toFixed(2)},${(SEA_Y+0.4).toFixed(2)},vNlW.y+b1*0.2)));  // (sand: wet and darker just above the waterline)
  c=mix(c,c*mix(vec3(1.06,1.0,0.87),vec3(0.95,1.0,1.05),clamp(0.5+b1*1.3+b2*0.8,0.0,1.0)),wG);  // grass: yellower here, bluer there
  if(wA>0.01&&lvl>0.5){  // tarmac's wear
    // cracks sealed with tar
    float w=1.0-0.3*texture2D(sdTex,p*0.031+0.63).b*smoothstep(0.03,0.17,texture2D(sdTex,p*0.0057+0.29).g-0.5);
    // repair patches: most square to the world, some turned
    vec2 pc=p/7.0,pi=floor(pc);float ph=sdH(pi+3.7);
    if(ph<0.22){vec2 q=(pc-pi-(vec2(sdH(pi+11.3),sdH(pi+27.1))*0.4+0.3))*7.0;float a=ph<0.15?0.0:sdH(pi+5.9)*3.1416,ca=cos(a),sa=sin(a);
      q=vec2(q.x*ca+q.y*sa,q.y*ca-q.x*sa);
      float e=max(abs(q.x)-(0.5+sdH(pi+41.0)*1.1),abs(q.y)-(0.4+sdH(pi+53.0)*0.8))+b1*0.06,ew=max(0.012,px);
      w*=mix(1.0,mix(0.8,1.13,step(0.55,sdH(pi+71.0))),1.0-smoothstep(-ew,ew,e));
      w*=1.0-0.28*(1.0-smoothstep(0.0,0.03+px,abs(e)))*min(1.0,0.03/max(px,0.001));}
    // oil drips
    vec2 oc=p/2.3,oi=floor(oc);float oh=sdH(oi+91.0);
    if(oh<0.3){float rr=0.1+oh*1.1;w*=1.0-0.3*(1.0-smoothstep(rr*0.25,rr,length((oc-oi-(vec2(sdH(oi+17.0),sdH(oi+33.0))*0.6+0.2))*2.3)+gr*0.06));}
    // along a road: drips down each lane's middle, paler wheel tracks, dust at the edges
    if(m>${(SD_ROAD[0]-0.005).toFixed(3)}&&m<${(SD_ROAD[1]+0.005).toFixed(3)}){float t=(m-${SD_ROAD[0].toFixed(2)})/${(SD_ROAD[1]-SD_ROAD[0]).toFixed(2)},u=abs(fract(t*2.0)-0.5)*3.6,e=min(t,1.0-t)*7.2;
      w*=1.0-(0.1+b1*0.1)*(1.0-smoothstep(0.1,0.55,u));w*=1.0+0.07*(1.0-smoothstep(0.0,0.4,abs(u-0.85)));
      c=mix(c,vec3(0.5,0.47,0.4),wA*0.32*(1.0-smoothstep(0.0,0.55,e+b1*0.5+gr*0.25)));}
    c*=mix(1.0,w,wA);}
  // paint worn through to the tarmac in patches, chipped all over
  if(pnt>0.01){float wr=min(0.7,smoothstep(0.56,0.8,0.5+b1*0.8+b2*0.9+(t3.r-0.5)*0.6)*0.6+smoothstep(0.7,0.92,t1.r)*0.16);c=mix(c,SD_ASPH*(1.0+gr*0.4),pnt*lvl*wr);sg*=1.0-0.6*pnt*lvl*(1.0-wr);}  // (paint: a smooth skin over the stones)
  if(wC>0.01&&lvl>0.5&&pnt<0.5){  // concrete: chewing gum
    vec2 gc=p/0.83,gi=floor(gc);float gh=sdH(gi+7.7);
    if(gh<0.16){float rr=0.022+gh*0.15;c*=1.0-wC*0.3*(1.0-smoothstep(rr*0.6,rr,length((gc-gi-(vec2(sdH(gi+13.0),sdH(gi+29.0))*0.7+0.15))*0.83)))*min(1.0,rr/max(px,0.001)*0.8);}}
  // paving joints: a slab each metre. At street level by the world's axes (the old cities' lots and pavements are
  // square to the world); a pavement at any angle says where each of its points is, along it and in from its kerb
  // (SD_PAVE, sdPave below: the Sunset Islands'), and its slabs are laid in rows along it, each row half a slab on
  vec2 sq=p,sw=fw;vec3 jx=vec3(1.0,0.0,0.0)-n*n.x,jz=vec3(0.0,0.0,1.0)-n*n.z;  // (jx, jz: which way in the world sq's two numbers grow)
#ifdef SD_PROP
  bool pv=m>${(SD_PAVE[0]-0.005).toFixed(3)}&&m<${(SD_PAVE[1]+0.005).toFixed(3)};
  if(pv){sq=vec2(vSdU,(m-${SD_PAVE[0].toFixed(2)})*100.0-2.0);${SD_DERIV?`sw=fwidth(sq);
    {vec3 nv=normalize((viewMatrix*vec4(n,0.0)).xyz),sx=dFdx(vSdV),sy=dFdy(vSdV),r1=cross(sy,nv),r2=cross(nv,sx);float det=dot(sx,r1);
      if(abs(det)>1e-12){jx=(vec4(dFdx(sq.x)*r1+dFdy(sq.x)*r2,0.0)*viewMatrix).xyz/det;jz=(vec4(dFdx(sq.y)*r1+dFdy(sq.y)*r2,0.0)*viewMatrix).xyz/det;}}`:'jx=jz=vec3(0.0);'}
    ${detailed('pavement')?`if(vSdU>2045.0 && vSdU<3100.0){
      // Pale granite nosing, a double row of fired clay and a narrow shop edge.
      float u=sq.x,y=sq.y;
      float aa=max(.002,max(sw.x,sw.y));
      float closeUp=1.-smoothstep(.02,.14,aa);
      if(y<.20){
        c*=vec3(1.14,1.13,1.12);
        sq.y=y+.8;
      }else if(y<.66||y>2.82){
        bool studs=abs(u-3072.)<1. && y<.66;
        vec2 size=studs?vec2(.5,.46):y>2.82?vec2(.25,.18):vec2(.333333,.23);
        vec2 local=vec2(u,y-(y>2.82?2.82:.2));
        sq=local/size;
        sw/=size;jx/=size.x;jz/=size.y;
        if(!studs)sq.x+=mod(floor(sq.y),2.)*.5;
        float kiln=sdH(floor(sq));
        c*=studs?vec3(1.27,.92,.32):mix(vec3(.56,.34,.27),vec3(.94,.65,.5),.46+closeUp*(kiln-.46));
        if(studs){
          vec2 v=fract(local/vec2(.0625,.0575))-.5;
          float ring=length(v);
          float fade=1.-smoothstep(.004,.025,aa);
          c*=1.+fade*(.21-.49*smoothstep(.19,.3,ring))*(1.-smoothstep(.3,.44,ring));
          sdGrad+=fade*(v.x*jx+v.y*jz)*.91*(1.-smoothstep(.18,.36,ring));
        }
      }else{
        sq.y=(y-.66)/.72;
        sq.x+=.5*mod(floor(sq.y),2.);
        sw.y/=.72;jz/=.72;
        c*=vec3(1.045,1.02,.98)*(.93+.07*smoothstep(.0,.16,min(y-.66,2.82-y)));
      }
    }else`:''}
    sq.x+=0.5*mod(floor(sq.y/${SD_SLAB.toFixed(1)}),2.0);}
#else
  bool pv=false;
#endif
  if(wC>0.01&&(pv||vNlW.y>0.1&&vNlW.y<0.45)&&lvl>0.5&&pnt<0.5){
    vec2 e=(0.5-abs(fract(sq/${SD_SLAB.toFixed(1)})-0.5))*${SD_SLAB.toFixed(1)},w=max(vec2(0.011),sw);
    vec2 ln=(1.0-smoothstep(vec2(0.0),w,e))*min(vec2(1.0),0.011/w*1.6);
    vec2 id=floor(sq/${SD_SLAB.toFixed(1)});float h=sdH(id);
    c*=1.0-wC*(0.3*max(ln.x,ln.y)+(h-0.5)*0.07*(1.0-smoothstep(25.0,70.0,dist))+step(sdH(id+19.0),0.07)*0.32*t2.b);  // (and the odd cracked slab)
    // relief: each joint a groove with chamfered sides (6 mm deep, shallower as it gets too thin to see), each slab a hair out of level
    vec2 jw=max(vec2(0.018),sw*1.3),js=sign(0.5-fract(sq/${SD_SLAB.toFixed(1)}));
    vec2 jg=step(e,jw)*js*(0.006/jw)*min(vec2(1.0),0.018/jw*2.5)+(vec2(sdH(id+31.0),sdH(id+47.0))-0.5)*0.03;
    sdGrad+=wC*(jg.x*jx+jg.y*jz);}
  sdGrad+=sg.x*(vec3(1.0,0.0,0.0)-n*n.x)+sg.y*(vec3(0.0,0.0,1.0)-n*n.z);
  return c;}
/* Rock: the terrain's steep ground. js/v2.js gives each point of a tile's ground how much of it is rock (uv.x, from
   its slope and what the mountain says is bare), and here it gets a rock face's look. The detail is laid on from
   three sides (looking along x, along z and down) and blended by which way the face looks, so nothing is stretched
   down a cliff: on a face, level beds of lighter and darker rock, joints, dark streaks where water runs down, grain;
   from above, stones (scree, ledges). Its relief the same way (gr: the slope, in the world). */
float rockFace(vec2 q,out vec2 sg){  // (q: along the face, up)
  vec4 t=texture2D(sdTex,q*0.06),nn=texture2D(sdNrm,q*0.06);
  float bed=texture2D(sdTex,vec2(q.x*0.007,q.y*0.085)+0.23).g-0.5,run=texture2D(sdTex,vec2(q.x*0.021,q.y*0.0017)+0.4).g;
  sg=sdSl(nn)*1.5+(nn.ba-0.5)*${(2*SD_SLOPE).toFixed(1)}*t.b;
  return (1.0+(t.r-0.5)*0.2+(t.g-0.5)*0.24+(t.a-0.5)*0.1+bed*0.38)*(1.0-0.36*t.b)*(1.0-0.34*smoothstep(0.52,0.8,run));}
float rockTop(vec2 q,out vec2 sg){
  vec4 t=texture2D(sdTex,q*0.21),t2=texture2D(sdTex,q*0.045+0.6);sg=sdSl(texture2D(sdNrm,q*0.21))*1.6;
  return (1.0+(t.r-0.5)*0.34+(t.g-0.5)*0.26+(t2.g-0.5)*0.2)*(1.0-0.2*t2.b);}
vec3 rockDetail(vec3 c,out vec3 gr){
  vec3 n=normalize(vNlN),P=vNlW,w=abs(n);w*=w;w*=w;float k=0.0,ws=0.0;vec2 sg;gr=vec3(0.0);
  vec3 ex=vec3(1.0,0.0,0.0)-n*n.x,ey=vec3(0.0,1.0,0.0)-n*n.y,ez=vec3(0.0,0.0,1.0)-n*n.z;w/=w.x+w.y+w.z;
  if(w.x>0.03){k+=w.x*rockFace(P.zy,sg);gr+=w.x*(sg.x*ez+sg.y*ey);ws+=w.x;}
  if(w.z>0.03){k+=w.z*rockFace(P.xy+17.3,sg);gr+=w.z*(sg.x*ex+sg.y*ey);ws+=w.z;}
  if(w.y>0.03){k+=w.y*rockTop(P.xz,sg);gr+=w.y*(sg.x*ex+sg.y*ez);ws+=w.y;}
  gr/=ws;
#ifdef SD_DUNES
  if(vSd>4.5)gr*=.32;
#endif
  return c*k/ws;}
/* Trees (the sixth step: plants; setting OPT.plants, sdFol). A tree's crown is a few lumpy blobs or cones: here each
   gets leaves. Its colour is broken into clumps and single leaves (the noise picture looked up on two slanted planes
   through the tree as it stands before the wind bends it, P, so the leaves ride with the branch), lighter and
   yellower where a clump catches the light, darker in the gaps; and where the surface turns away from the eye (its
   outline) pixels are left out by the same leaves, so a crown's edge is ragged like foliage instead of a smooth
   curve. Trunks get bark: streaks running up. m: -1 a crown (a blob or cone made inside swayed: uv.y 0.3 from
   GB's _emit), -0.5 the rest of a tree */
vec3 folDetail(vec3 c,float m,vec3 P){
  vec3 n=normalize(vNlN);
  if(!(c.g>c.r*1.06&&c.g>c.b*1.1)){float s=texture2D(sdTex,vec2((P.x+P.z)*1.7,P.y*0.22)).a-0.5,g=texture2D(sdTex,vec2(P.x-P.z,P.y)*0.9).r-0.5;return c*(1.0+s*0.5+g*0.2);}
  vec4 ta=texture2D(sdTex,vec2(P.x+P.z*0.62,P.y*1.1+P.z*0.31)*SD_LEAF),tb=texture2D(sdTex,vec2(P.z-P.x*0.55,P.y*1.1+P.x*0.27)*SD_LEAF+0.37);
  vec4 t=mix(ta,tb,smoothstep(-0.35,0.35,abs(n.x)-abs(n.z)));float lf=t.r-0.5,cl=t.g-0.5;
  if(m>-0.75)return c*(1.0+lf*0.35+cl*0.25);  // (fronds and strands: flat strips, no outline to break up)
  float rim=1.0-abs(dot(n,normalize(cameraPosition-vNlW)));
  if(rim+lf*0.55+cl*0.5>0.8)discard;
  c*=1.0+lf*0.55+cl*0.6;
  return mix(c,c*vec3(1.15,1.05,0.78),clamp(0.5+cl*2.0+lf,0.0,1.0)*0.6)*0.97;}
`;
// the tilted normal bN beside the flat face's gN (world)
const BUMP_N='vec3 gN=normalize(vNlN),bN=normalize(gN-sdGrad*(sdOn*sdBmp*(1.0-smoothstep(60.0,120.0,length(vSdV)))));nlBump=bN-gN;';
// a Lambert material's light is worked out at its corners, for the flat face: here each pixel's share of the sun's
// is scaled by how the tilted surface faces the sun against how the flat one does (bump: Lambert only; Phong lights
// its tilted normal itself). The sky's share, for both: a little more where the surface tilts up toward the sky
// (BUMP_SKY[0]) or toward the sun's side of it, which is the brighter (BUMP_SKY[1]), less where it tilts away: so
// relief shows in the shade too, a ledge's top lighter than its underside
const BUMP_MAX=3,BUMP_SKY=[0.6,0.45],BUMP_LIGHT=lambert=>`{vec3 bD=nlBump;float bK=1.0+${BUMP_SKY[0].toFixed(2)}*bD.y;
#if NUM_DIR_LIGHTS > 0
  vec3 bL=normalize((vec4(directionalLights[0].direction,0.0)*viewMatrix).xyz);bK+=${BUMP_SKY[1].toFixed(2)}*dot(bD,bL);
  ${lambert?`float b0=max(dot(normalize(vNlN),bL),0.0);reflectedLight.directDiffuse*=min((max(b0+dot(bD,bL),0.0)+0.06)/(b0+0.06),${BUMP_MAX.toFixed(1)});`:''}
#endif
  reflectedLight.indirectDiffuse*=clamp(bK,0.5,1.6);}
`;
// the terrain: its usual detail, and rock's where a point is rock (uv.x - 0.02: 0..1, its edge broken up by noise)
const ROCK_MIX=`{float rk=clamp(vSdU-0.02,0.0,1.0);vec3 c0=diffuseColor.rgb;
  if(rk>0.02)rk=smoothstep(0.2,0.8,rk+(texture2D(sdTex,vNlW.xz*0.052).g-0.5)*0.6*(1.0-abs(2.0*rk-1.0)));
  if(rk<0.98)diffuseColor.rgb=surfDetail(c0,vSd);
  if(rk>0.02){vec3 g0=sdGrad,g1;vec3 c1=rockDetail(c0,g1);diffuseColor.rgb=mix(diffuseColor.rgb,c1,rk);sdGrad=mix(g0,g1,rk);}}`;
// which: 'prop' (only marked shapes), 'ter' (all but trees), 'all'; ground: the old cities' road plane (its paint is whatever is bright)
function addSurface(mat,which,ground){
  const prev=mat.onBeforeCompile,tr=which!=='all';
  const scans=terrainArt&&(mat===propMat||mat===terMat);
  // Trail vertices store signed metres across the tread in uv.x and 2
  // in uv.y. Roof slopes also start at 2 but their uv.x starts at 4096.
  const marker=which==='prop'?'uv.y':scans?'max(.9,uv.y)':'0.9';
  const ordinary=which==='ter'?ROCK_MIX:'diffuseColor.rgb=surfDetail(diffuseColor.rgb,vSd);';
  const detail=!scans?ordinary:which==='ter'?ROCK_MIX.replace(
    // Ground cover uses values above 1.5. Sand still needs the ordinary
    // terrain marker here or it inherits the worn road paint treatment.
    'surfDetail(c0,vSd)','vSd>1.5&&c0.g>c0.r?groundCover(c0,vSd-3.,0.):surfDetail(c0,.9)').replace(
    'rockDetail(c0,g1);','rockDetail(c0,g1);if(vSd>1.5)c1=outcrop(c1);'):
    'if(abs(vSd-2.)<.01&&abs(vSdU)<2.)diffuseColor.rgb=groundCover(diffuseColor.rgb,0.,abs(vSdU));else '+ordinary;
  mat.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,SD_U);
    if(scans)Object.assign(sh.uniforms,groundScans());
    // (this goes in straight after begin_vertex, so before the wind bends a tree: js/clouds.js)
    sh.vertexShader='varying vec3 vSdV;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvSdV=mvPosition.xyz;');
    if(tr)sh.vertexShader='varying float vSd,vSdU;varying vec3 vSdP;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSdU=uv.x;vSd=uv.x<-9.5?(uv.y<0.4?-1.0:-0.5):'+marker+';\n#ifdef USE_INSTANCING\nvSdP=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;\n#else\nvSdP=(modelMatrix*vec4(transformed,1.0)).xyz;\n#endif\n');
    sh.fragmentShader=sh.fragmentShader.replace('void main() {','varying vec3 vSdV;\n'+(tr?'varying float vSd,vSdU;varying vec3 vSdP;\n'+(which==='prop'?RAIL_GLSL:''):'')+(which==='prop'?'#define SD_PROP\n':'')+(ground?'#define SD_GROUND\n#define SD_ASPH vec3(0.23,0.24,0.27)\n':'#define SD_ASPH vec3(0.29,0.3,0.32)\n')+(which==='ter'&&detailed('coast')?'#define SD_DUNES\n':'')+'#define SD_LEAF 0.085\n'+SD_GLSL+(scans?coverGLSL:'')+'void main() {')
      .replace('#include <color_fragment>','#include <color_fragment>\n  '+(which==='prop'?'if(vSd>'+(SD_RAIL[0]-0.005).toFixed(3)+'&&vSd<'+(SD_RAIL[1]+0.005).toFixed(3)+'){if(railGap(vSdU,vSd))discard;}else ':'')+(tr?'if(vSd<-0.25){if(sdFol>0.5)diffuseColor.rgb=folDetail(diffuseColor.rgb,vSd,vSdP);}else if(sdOn>0.5&&vSd>0.61)'+detail
        :'if(sdOn>0.5)diffuseColor.rgb=surfDetail(diffuseColor.rgb,0.9);'));
    const ph=mat.isMeshPhongMaterial;
    if(ph)sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{'+BUMP_N+'normal=normalize((viewMatrix*vec4(bN,0.0)).xyz);}');
    sh.fragmentShader=sh.fragmentShader.replace('#include <aomap_fragment>',(ph?'':'{'+BUMP_N+'}\n')+BUMP_LIGHT(!ph)+'#include <aomap_fragment>');};
  const key=mat.customProgramCacheKey;mat.customProgramCacheKey=()=>key.call(mat)+'+surf'+(scans?'+cover':'');
  if(!renderer.capabilities.isWebGL2&&SD_DERIV)mat.extensions=Object.assign(mat.extensions||{},{derivatives:true});
  mat.needsUpdate=true;}
addSurface(groundMat,'all',true);addSurface(propMat,'prop');addSurface(terMat,'ter');addSurface(facadeMat,'all');  // (buildings: their walls' grain and streaks, their roofs)
// the face just added to the builder P (GB.quad) is paving laid along a street: c its four corners' [along, across]
// in metres (across: in from the kerb, -2..8), which the shader lays slabs by (SD_PAVE above)
function sdPave(P,c,base=64){const u=P.uv,n=u.length-8;for(let i=0;i<4;i++){u[n+i*2]=base+c[i][0];u[n+i*2+1]=SD_PAVE[0]+(Math.max(-1.9,Math.min(7.9,c[i][1]))+2)*0.01;}}
// Road paint receives shadows but its raised anti-z-fighting quads must
// never cast them on the road. Keep the gaps in railings in this pass too.
{const m=propDepthMat,prev=m.onBeforeCompile;m.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);
  sh.vertexShader='varying vec2 vRl;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRl=uv;');
  sh.fragmentShader=sh.fragmentShader.replace('void main() {','varying vec2 vRl;\n'+RAIL_GLSL+'void main() {\n'+
    'if(abs(vRl.y-'+SD_PAINT.toFixed(3)+')<.0001)discard;\n'+
    'if(vRl.x>-1.0&&vRl.y>'+(SD_RAIL[0]-0.005).toFixed(3)+'&&vRl.y<'+(SD_RAIL[1]+0.005).toFixed(3)+'&&railGap(vRl.x,vRl.y))discard;');};
  const key=m.customProgramCacheKey;m.customProgramCacheKey=()=>(key?key.call(m):'')+'+rail';
  if(!renderer.capabilities.isWebGL2&&SD_DERIV)m.extensions=Object.assign(m.extensions||{},{derivatives:true});m.needsUpdate=true;}
// a builder's own shapes get the detail (not models copied in with GB.geo): before it's built into a mesh
// (a builder of insides, marked by evenLight in js/v2shops.js, gets SD_IN: plain grain, no weather or wear)
function surfMark(gb){const u=gb.uv,v=gb.indoor?SD_IN:SD_UV;for(let i=1;i<u.length;i+=2)if(u[i]===0.48)u[i]=v;}
export {SD_LUMP,SD_SLOPE,SD_TEX,SD_NRM,BUMP_N,BUMP_MAX,BUMP_SKY,BUMP_LIGHT,SD_N,SD_UV,SD_SLAB,sdTexture,SD_U,SD_DERIV,
  SD_PAINT,SD_ROAD,SD_IN,SD_RAIL,RAIL_GLSL,SD_PAVE,sdPave,SD_GLSL,addSurface,surfMark,ROCK_MIX};

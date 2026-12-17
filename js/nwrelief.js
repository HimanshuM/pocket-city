/* ---------- the new world's relief ---------- */
// The map page's way of turning the plan (js/nwdata.js, the global NW) into land (docs/new-world-build.md, step G3):
// the outlines are painted into small pictures (land, mountains, what covers it), blurred and mixed with noise into
// heights over the whole map, a point every 1000/S m (31.25 m). Shared, so the map page (docs/world-map.html) and the
// game (js/nwworld.js) make the same land: a plain script that adds NW.relief(tick) (async: tick lets the page draw
// between the steps), NW.coast(R) (the signed distance to the coast in metres) and the helpers the page draws with.
// Load it after js/nwdata.js. Needs a browser (canvas).
(function(){'use strict';
const {C,ISLES,ATOLL,arcPts,RIDGES,FLOORS,VOLC,LAKES,RIVERS,CITIES,PATCH,URBAN,DOWNTOWN,DOCKS,TOWNS,VILLS,AIRPORTS}=NW;
/* ---------- sizes: the world in km, the picture in pixels ---------- */
const KW=64,KH=48,S=32,W=KW*S,H=KH*S;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const sst=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
function h2(ix,iy,s){let n=Math.imul(ix,374761393)^Math.imul(iy,668265263)^Math.imul(s+101,1274126177);n=Math.imul(n^(n>>>13),1274126177);n^=n>>>16;return (n>>>0)/4294967296;}
function vn(x,y,s){const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const a=h2(ix,iy,s),b=h2(ix+1,iy,s),c=h2(ix,iy+1,s),d=h2(ix+1,iy+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function fbm(x,y,s,o){let a=0,w=0.5,t=0;for(let i=0;i<o;i++){a+=w*vn(x,y,s+i*17);t+=w;const nx=1.62*x-1.22*y+3.1;y=1.22*x+1.62*y+7.7;x=nx;w*=0.5;}return a/t;}
function ridged(x,y,s,o){let a=0,w=0.5,t=0;for(let i=0;i<o;i++){const n=1-Math.abs(2*vn(x,y,s+i*31)-1);a+=w*n*n;t+=w;const nx=1.62*x-1.22*y+5.3;y=1.22*x+1.62*y+1.9;x=nx;w*=0.5;}return a/t;}
/* a smooth line through points (Catmull-Rom) */
function spline(P,closed,den){const n=P.length,out=[],g=i=>closed?P[(i%n+n)%n]:P[clamp(i,0,n-1)],m=closed?n:n-1;
  for(let i=0;i<m;i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2),L=Math.hypot(c[0]-b[0],c[1]-b[1]),k=Math.max(2,Math.ceil(L*(den||8)));
    for(let j=0;j<k;j++){const t=j/k,t2=t*t,t3=t2*t;out.push([0,1].map(q=>0.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t2+(3*b[q]-a[q]-3*c[q]+d[q])*t3)));}}
  if(!closed)out.push(P[n-1].slice());return out;}

/* what covers the land: the plan's colour nearest each point's (COVER[i] names class i; 255 is water) */
const COVER=Object.keys(C),COVER_RGB=COVER.map(k=>C[k]);
function coverClass(R,G,B){const n=R.length,o=new Uint8Array(n),memo=new Map();
  for(let i=0;i<n;i++){const key=(R[i]<<16)|(G[i]<<8)|B[i];let v=memo.get(key);
    if(v===undefined){let bd=1e9;v=0;for(let k=0;k<COVER_RGB.length;k++){const c=COVER_RGB[k],d=(c[0]-R[i])**2+(c[1]-G[i])**2+(c[2]-B[i])**2;if(d<bd){bd=d;v=k;}}memo.set(key,v);}
    o[i]=v;}return o;}
/* a point's flags: the region's character (bits) */
const FLAG={warm:1,arid:2,farm:4,beach:8,snow:16,rock:32,lake:64};


/* ---------- river valleys (2026-12-17, the owner: "the river inside the town flows in a deep, narrow trench, barely
   visible from land. The river should be clearly visible and wide") ----------
   The plan's heights don't follow its rivers, so a river crossing higher ground (the Wend from Wendwater through
   Kingsford's plateau to the sea) was cut into it as a gorge 25 to 30 m deep. Now each river has a level that only goes
   down from its source to its mouth (the lowest the ground has been so far, as js/nwwater.js works it out), and the land
   beside it is lowered to a floodplain RV_FLOOR over that level, RV_PLAIN m plus the river's own half width out, then
   rising RV_SIDE a metre (steeper where the cut is deep: mountain rivers keep their gorges) until it meets the land. Each
   river's half width is riverW (shared with js/nwwater.js and the street grower, js/nwstreets.js): wider toward its mouth
   and much wider where the land is built up (RV_U more in a city's middle). */
const RV_FLOOR=2,RV_PLAIN=30,RV_SIDE=0.06,RV_U=24,RV_MAX=1800;
// a river's half width in metres: urb how built up the land is there (0..1), frac how far from its source (0..1), len its length in m
function riverW(urb,frac,len){return 3+6*Math.min(1,len/7000)*frac+RV_U*sst(0.15,0.6,urb);}
// each river's line in pixels, carried on to the sea if it stops short of it, its source first (a free end: the higher one)
function riverLines(hgt,land){const out=[],isL=(x,y)=>{const i=clamp(Math.round(y),0,H-1)*W+clamp(Math.round(x),0,W-1);return land[i]===1;};
  const at=(x,y)=>{x=clamp(x,0,W-1.001);y=clamp(y,0,H-1.001);const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,k=j*W+i;return (hgt[k]*(1-fx)+hgt[k+1]*fx)*(1-fy)+(hgt[k+W]*(1-fx)+hgt[k+W+1]*fx)*fy;};
  const lks=lakeLevels(at);
  for(const p of RIVERS){let P=spline(p,false,8).map(q=>[q[0]*S,q[1]*S]),sea=[false,false];
    for(const end of [1,0]){const a=end?P[P.length-1]:P[0],b=end?P[P.length-2]:P[1],l=Math.hypot(a[0]-b[0],a[1]-b[1])||1,ux=(a[0]-b[0])/l,uy=(a[1]-b[1])/l;
      if(!isL(a[0],a[1])){sea[end]=true;continue;}const ext=[];
      for(let t=1;t<=48;t++){const q=[a[0]+ux*t,a[1]+uy*t];ext.push(q);if(!isL(q[0],q[1])){P=end?P.concat(ext):ext.reverse().concat(P);sea[end]=true;break;}}}
    // (every half pixel along it)
    const Q=[P[0]];for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),k=Math.max(1,Math.ceil(l/0.5));for(let j=1;j<=k;j++)Q.push([a[0]+(b[0]-a[0])*j/k,a[1]+(b[1]-a[1])*j/k]);}
    const g=Q.map(q=>at(q[0],q[1]));const toSea=sea[1]&&!sea[0]?true:sea[0]&&!sea[1]?false:g[g.length-1]<=g[0];
    if(!toSea){Q.reverse();g.reverse();}
    // (leaving a lake within 200 m of its source: from the lake's level, as the game sets it, js/nwwater.js)
    let l0=1e9;for(const K of lks){const [sx,sy]=Q[0];if(inPolyP(K.P,sx,sy)||K.P.some((q,i)=>i&&segP(sx,sy,K.P[i-1],q)<200/(1000/S)))l0=Math.min(l0,K.level);}
    out.push({Q,g,l0});}
  return out;}
// each lake's level as js/nwwater.js works it out (from the ground before the rivers' valleys): the lower quarter of the
// ground inside its outline, no more than 2 m over the low ground round its shore
function lakeLevels(at){return LAKES.map(cp=>{const P=spline(cp,true,12).map(q=>[q[0]*S,q[1]*S]);let cx=0,cy=0;for(const [x,y] of P){cx+=x;cy+=y;}cx/=P.length;cy/=P.length;
  const ring=P.map(([x,y])=>{const dx=x-cx,dy=y-cy,l=Math.hypot(dx,dy)||1;return at(x+dx/l*40*S/1000,y+dy/l*40*S/1000);}).sort((a,b)=>a-b);
  const inner=[];for(let i=0;i<=8;i++)for(const [x,y] of P)inner.push(at(cx+(x-cx)*i/9,cy+(y-cy)*i/9));inner.sort((a,b)=>a-b);
  return {P,level:Math.max(-0.3,Math.min(inner[Math.floor(inner.length*0.25)],ring[Math.floor(ring.length*0.15)]+2))};});}
function inPolyP(P,x,y){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function segP(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?clamp(((x-a[0])*dx+(y-a[1])*dy)/l,0,1):0;return Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y);}
function riverValleys(hgt,land,urb,lake){const M=1000/S,N=W*H,lim=RV_MAX/M;
  const D=new Float32Array(N).fill(1e9),Lv=new Float32Array(N),Cu=new Float32Array(N),Wd=new Float32Array(N);
  for(const {Q,g,l0} of riverLines(hgt,land)){const n=Q.length,len=n*0.5*M;let run=Math.min(g[0]-0.6,l0);
    for(let i=0;i<n;i++){run=Math.min(run,g[i]-0.6);const L=Math.max(run,0),[x,y]=Q[i],ix=Math.round(x),iy=Math.round(y);if(ix<0||iy<0||ix>=W||iy>=H)continue;
      const k=iy*W+ix,d=Math.hypot(x-ix,y-iy);if(d<D[k]){D[k]=d;Lv[k]=L;Cu[k]=Math.max(0,g[i]-L);Wd[k]=riverW(urb[k]/255,i/n,len);}}}
  // (the distance to the nearest river point, and that point's level, cut and width, carried out by a chamfer pass each way)
  const step=(k,q,c)=>{const v=D[q]+c;if(v<D[k]&&v<lim){D[k]=v;Lv[k]=Lv[q];Cu[k]=Cu[q];Wd[k]=Wd[q];}};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=y*W+x;if(x>0)step(k,k-1,1);if(y>0){step(k,k-W,1);if(x>0)step(k,k-W-1,1.414);if(x<W-1)step(k,k-W+1,1.414);}}
  for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){const k=y*W+x;if(x<W-1)step(k,k+1,1);if(y<H-1){step(k,k+W,1);if(x<W-1)step(k,k+W+1,1.414);if(x>0)step(k,k+W-1,1.414);}}
  for(let k=0;k<N;k++){if(!land[k]||D[k]>=lim||lake[k]>60)continue;const dm=D[k]*M,side=RV_SIDE+0.35*sst(30,160,Cu[k]),t=Lv[k]+RV_FLOOR+Math.max(0,dm-RV_PLAIN-Wd[k])*side;if(t<hgt[k])hgt[k]=t;}}

/* a city's middle (its market square, js/nwstreets.js) on level ground (2026-12-17: Kingsford's sat on a knoll with 9 m
   between its high and low sides, so the level ring road round it stood on a bridge on its low side): the ground at its
   middle out to CT_FLAT m, lowered toward that over CT_CUT m beyond on its high side, raised over only CT_FILL m on its low
   side (so a river's banks nearby stay low) */
const CT_FLAT=62,CT_CUT=160,CT_FILL=45;
function cityTerraces(hgt,land){const M=1000/S;
  for(const c of CITIES){const cx=c[1]*S,cy=c[2]*S,ci=Math.round(cy)*W+Math.round(cx);if(!land[ci])continue;const hc=hgt[ci],R=(CT_FLAT+CT_CUT)/M;
    for(let y=Math.max(0,Math.floor(cy-R));y<=Math.min(H-1,Math.ceil(cy+R));y++)for(let x=Math.max(0,Math.floor(cx-R));x<=Math.min(W-1,Math.ceil(cx+R));x++){const k=y*W+x;if(!land[k])continue;
      const d=Math.hypot(x-cx,y-cy)*M,h=hgt[k];if(h>hc)hgt[k]=h+(hc-h)*sst(CT_FLAT+CT_CUT,CT_FLAT,d);else hgt[k]=h+(hc-h)*sst(CT_FLAT+CT_FILL,CT_FLAT,d);}}}

/* ================================================================================================================
   Drawing the land: the outlines are painted into small pictures (land, mountains, what covers it), blurred and
   mixed with noise into heights; the heights are shaded as if lit from the north-west.
   ================================================================================================================ */
function layer(mode){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});
  x.fillStyle='#000';x.fillRect(0,0,W,H);x.lineJoin=x.lineCap='round';x.globalCompositeOperation=mode||'lighten';return x;}
function trace(x,p,closed){x.beginPath();x.moveTo(p[0][0]*S,p[0][1]*S);for(let i=1;i<p.length;i++)x.lineTo(p[i][0]*S,p[i][1]*S);if(closed)x.closePath();}
function ink(x,ch,v){const a=[0,0,0];a[ch]=Math.round(clamp(v,0,255));x.fillStyle=x.strokeStyle='rgb('+a+')';}
function fillP(x,ch,v,p,grow){ink(x,ch,v);trace(x,p,true);x.fill();if(grow){x.lineWidth=grow*2*S;x.stroke();}}
function strokeP(x,ch,v,p,wkm){ink(x,ch,v);trace(x,p,false);x.lineWidth=wkm*S;x.stroke();}
function grab(x){const d=x.getImageData(0,0,W,H).data,n=W*H,o=[new Float32Array(n),new Float32Array(n),new Float32Array(n)];
  for(let i=0,j=0;i<n;i++,j+=4){o[0][i]=d[j];o[1][i]=d[j+1];o[2][i]=d[j+2];}x.canvas.width=1;return o;}
/* a soft blur (three box passes); the wide ones are done on a picture a quarter the size (shrink, lo) */
let TMP=null,TMPL=null;const LW=W>>2,LH=H>>2;
function blur(a,r,w,h){w=w||W;h=h||H;const t=w===W?(TMP||(TMP=new Float32Array(W*H))):(TMPL||(TMPL=new Float32Array(w*h))),inv=1/(2*r+1),col=new Float64Array(w);
  for(let p=0;p<3;p++){
    for(let y=0;y<h;y++){const o=y*w,e=o+w-1,m2=w-r-1;let acc=(r+1)*a[o],x=1;for(;x<=r;x++)acc+=a[o+Math.min(x,w-1)];
      for(x=0;x<=r&&x<w;x++){t[o+x]=acc*inv;acc+=a[Math.min(o+x+r+1,e)]-a[o];}
      for(;x<m2;x++){t[o+x]=acc*inv;acc+=a[o+x+r+1]-a[o+x-r];}
      for(;x<w;x++){t[o+x]=acc*inv;acc+=a[e]-a[o+x-r];}}
    for(let x=0;x<w;x++)col[x]=(r+1)*t[x];
    for(let y=1;y<=r;y++){const o=Math.min(y,h-1)*w;for(let x=0;x<w;x++)col[x]+=t[o+x];}
    for(let y=0;y<h;y++){const o=y*w,oa=Math.min(y+r+1,h-1)*w,os=Math.max(y-r,0)*w;for(let x=0;x<w;x++){a[o+x]=col[x]*inv;col[x]+=t[oa+x]-t[os+x];}}}
  return a;}
function shrink(a){const o=new Float32Array(LW*LH);for(let y=0;y<LH;y++)for(let x=0;x<LW;x++){const b=y*4*W+x*4;let q=0;for(let j=0;j<4;j++){const c=b+j*W;q+=a[c]+a[c+1]+a[c+2]+a[c+3];}o[y*LW+x]=q/16;}return o;}
function lo(a,x,y){let fx=x/4-0.375,fy=y/4-0.375;if(fx<0)fx=0;else if(fx>LW-1.001)fx=LW-1.001;if(fy<0)fy=0;else if(fy>LH-1.001)fy=LH-1.001;
  const ix=fx|0,iy=fy|0,u=fx-ix,v=fy-iy,i=iy*LW+ix;return (a[i]*(1-u)+a[i+1]*u)*(1-v)+(a[i+LW]*(1-u)+a[i+LW+1]*u)*v;}
const wide=(a,r)=>blur(shrink(a),r,LW,LH);

async function relief(tick){const AREA={};
  const OUT=ISLES.map(I=>spline(I.cp,true,10));
  /* 1. paint */
  const cM=layer(),cA=layer(),cB=layer(),cC=layer('source-over'),cD=layer(),cE=layer(),cF=layer();
  cC.fillStyle='rgb('+C.grass+')';cC.fillRect(0,0,W,H);
  ISLES.forEach((I,i)=>{const o=OUT[i];
    fillP(cM,0,255,o);
    fillP(cA,0,I.rough*255,o,1.2);fillP(cA,1,I.hill,o,0.6);
    fillP(cF,0,I.beach*255,o,1.2);
    if(I.warm)fillP(cB,2,255,o,2.6);
    if(I.arid)fillP(cD,2,255,o,0.8);
    cC.fillStyle=cC.strokeStyle='rgb('+I.base+')';trace(cC,o,true);cC.fill();cC.lineWidth=1.6*S;cC.stroke();});
  for(const a of ATOLL.arcs){const p=arcPts(ATOLL.c,ATOLL.r,a[0],a[1]);strokeP(cM,0,255,p,0.42);strokeP(cA,0,40,p,2);strokeP(cA,1,3,p,1);strokeP(cF,0,255,p,2);
    cC.strokeStyle='rgb('+C.sandy+')';trace(cC,p,false);cC.lineWidth=1.4*S;cC.stroke();}
  {ink(cB,2,255);cB.beginPath();cB.arc(ATOLL.c[0]*S,ATOLL.c[1]*S,(ATOLL.r+1.4)*S,0,7);cB.fill();
   ink(cM,0,255);cM.beginPath();cM.arc(61.75*S,39.25*S,0.34*S,0,7);cM.fill();cC.fillStyle='rgb('+C.tropic+')';cC.beginPath();cC.arc(61.75*S,39.25*S,0.3*S,0,7);cC.fill();}
  for(const R of RIDGES){if(!R.h)continue;const p=spline(R.p,false,8);strokeP(cB,0,R.h*0.42/8,p,R.w*2);strokeP(cB,0,R.h/8,p,R.w*0.8);}
  for(const F of FLOORS){const p=spline(F.p,true,8);fillP(cB,0,F.h/8,p);if(!F.rough)fillP(cA,2,200,p);}
  for(const [col,p,farm] of PATCH){const q=spline(p,true,8);cC.fillStyle='rgb('+col+')';trace(cC,q,true);cC.fill();if(farm)fillP(cB,1,255,q);}
  for(const p of LAKES){const q=spline(p,true,12);fillP(cD,0,255,q);fillP(cA,2,255,q,0.25);}
  for(const p of RIVERS)strokeP(cD,1,255,spline(p,false,8),0.4);
  for(const [v,p] of URBAN){const q=spline(p,true,8);fillP(cE,0,v*255,q);fillP(cA,2,170,q,0.3);}
  for(const p of DOWNTOWN)fillP(cE,1,255,spline(p,true,10));
  for(const p of DOCKS)fillP(cE,2,255,spline(p,true,10));
  for(const t of TOWNS){ink(cE,0,215);cE.beginPath();cE.arc(t[1]*S,t[2]*S,0.3*S,0,7);cE.fill();}
  for(const t of VILLS){ink(cE,0,190);cE.beginPath();cE.arc(t[1]*S,t[2]*S,0.17*S,0,7);cE.fill();}
  for(const a of AIRPORTS){ink(cA,2,230);cA.beginPath();cA.arc(a[1]*S,a[2]*S,(a[3]?1.0:0.5)*S,0,7);cA.fill();ink(cE,2,a[3]?150:90);cE.beginPath();cE.ellipse(a[1]*S,a[2]*S,(a[3]?0.85:0.4)*S,(a[3]?0.3:0.16)*S,(a[4]!=null?a[4]:a[0].length%3*0.5),0,7);cE.fill();}
  await tick();
  /* 2. read back, soften */
  const m0=grab(cM)[0],near=wide(m0,5),soft=blur(m0,4);
  const gA=grab(cA),rough=wide(gA[0],3),hillA=wide(gA[1],3),flat=blur(gA[2],5);
  const gB=grab(cB),ridge=blur(gB[0],13),farm=blur(gB[1],4),warm=wide(gB[2],6);
  const [alR,alG,alB]=grab(cC);const cls0=coverClass(alR,alG,alB);blur(alR,4);blur(alG,4);blur(alB,4);
  const gD=grab(cD),riv=Uint8Array.from(gD[1]),lake=blur(gD[0],2),valley=blur(gD[1],6),arid=wide(gD[2],3);
  const [urb,down,dock]=grab(cE);blur(urb,3);blur(down,3);blur(dock,3);
  const beach=wide(grab(cF)[0],3);
  await tick();
  /* 3. the coast: the outline wanders (more on rocky coasts) and its edge is broken up by noise */
  const land=new Uint8Array(W*H),N=W*H,wx=new Float32Array(LW*LH),wy=new Float32Array(LW*LH);
  for(let y=0,i=0;y<LH;y++)for(let x=0;x<LW;x++,i++){if(near[i]<1||near[i]>254)continue;const kx=(x*4+2)/S,ky=(y*4+2)/S,a=(0.22+0.78*rough[i]/255)*S*1.32;
    wx[i]=(fbm(kx*0.4,ky*0.4,13,3)-0.5)*a;wy[i]=(fbm(kx*0.4+31,ky*0.4+17,14,3)-0.5)*a;}
  /* F: how far into the land a point is (> 0 land, the coast where it crosses 0: js/nwworld.js measures the distance to that line) */
  const F=new Float32Array(N).fill(-0.5);
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){const nr=near[(y>>2)*LW+(x>>2)];if(nr<1)continue;if(nr>254){land[i]=1;F[i]=0.5;continue;}
    const kx=x/S,ky=y/S,r=lo(rough,x,y)/255;
    const qx=clamp(Math.round(x+lo(wx,x,y)),0,W-1),qy=clamp(Math.round(y+lo(wy,x,y)),0,H-1),s=soft[qy*W+qx]/255;
    if(s<0.02)continue;if(s>0.98){land[i]=1;F[i]=0.5;continue;}
    const n=fbm(kx*1.15,ky*1.15,11,5)-0.5,v=s+n*(0.2+1.9*r)-0.5;F[i]=s>0.1||v<=0?v:-1e-4;land[i]=F[i]>0?1:0;}
  const lf=new Float32Array(N);for(let i=0;i<N;i++)lf[i]=land[i]*255;
  const b2=wide(lf,8),b3=blur(b2.slice(),21,LW,LH),b1=blur(lf,6);
  await tick();
  /* 4. heights in metres */
  const hgt=new Float32Array(N);
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){if(!land[i])continue;const kx=x/S,ky=y/S;
    const inl=sst(0.5,0.98,lo(b2,x,y)/255),c1=sst(0.45,0.85,b1[i]/255),fl=flat[i]/255,v=clamp(valley[i]/255*1.3,0,1);
    const n1=fbm(kx*0.55,ky*0.55,21,5),hills=lo(hillA,x,y)*inl*Math.pow(n1,1.5)*2.4*(1-fl)*(1-0.6*v);
    let m=0;const R=ridge[i]*8;if(R>6){const rn=ridged(kx*0.42,ky*0.42,33,5);m=R*(0.52+0.8*rn*(1-0.85*fl))*c1*(1-0.5*v);}
    hgt[i]=2+16*inl+hills+m;}
  for(const V of VOLC){const x0=Math.max(0,Math.floor((V.c[0]-V.R)*S)),x1=Math.min(W-1,Math.ceil((V.c[0]+V.R)*S)),y0=Math.max(0,Math.floor((V.c[1]-V.R)*S)),y1=Math.min(H-1,Math.ceil((V.c[1]+V.R)*S));
    const rim=V.H*Math.pow(1-V.rc/V.R,1.7);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*W+x;if(!land[i])continue;const kx=x/S,ky=y/S,d=Math.hypot(kx-V.c[0],ky-V.c[1]),t=d/V.R;if(t>=1)continue;
      let cone=V.H*Math.pow(1-t,1.7);cone*=1+0.22*(ridged(kx*0.9,ky*0.9,55,3)-0.42)*sst(0.12,0.5,t);
      if(d<V.rc*1.2)cone=lerp(rim-V.deep,Math.min(cone,rim+40),sst(V.rc*0.72,V.rc*1.15,d));
      hgt[i]+=cone*sst(0.45,0.85,b1[i]/255);}}
  riverValleys(hgt,land,urb,lake);  // (each river in a valley of its own, 2026-12-17)
  cityTerraces(hgt,land);  // (and each city's market on level ground)
  await tick();
  /* 5. colour and shade */
  /* (kept for the game: the colour before the light, the cover class, the region's flags (FLAG)) */
  const col=new Uint8Array(N*3),cls=new Uint8Array(N),flags=new Uint8Array(N);
  const img=new ImageData(W,H),px=img.data,Lx=-0.55,Ly=-0.62,Lz=0.56,EX=1.9/(2*1000/S);
  const FIELD=[[186,208,124],[206,214,138],[166,198,110],[218,208,140],[176,204,132],[150,188,104]];
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){const kx=x/S,ky=y/S,o=i*4;let r,g,b;
    const isLake=land[i]&&lake[i]>120;
    if(!land[i]||isLake){
      if(isLake){r=96;g=160;b=206;}
      else{const s2=lo(b2,x,y)/255,s3=lo(b3,x,y)/255,w=lo(warm,x,y)/255,t3=sst(0.01,0.34,s3),t2=sst(0.03,0.46,s2);
        r=lerp(48,80,t3);g=lerp(112,148,t3);b=lerp(168,196,t3);
        r=lerp(r,lerp(134,112,w),t2);g=lerp(g,lerp(196,218,w),t2);b=lerp(b,lerp(220,208,w),t2);
        const sn=fbm(kx*0.3,ky*0.3,81,3)-0.5;r+=sn*10;g+=sn*10;b+=sn*8;if(w>0.5)flags[i]|=FLAG.warm;}
      col[i*3]=clamp(r,0,255);col[i*3+1]=clamp(g,0,255);col[i*3+2]=clamp(b,0,255);cls[i]=255;if(isLake)flags[i]|=FLAG.lake;
      const e=(x>0&&land[i-1]&&!(lake[i-1]>120))||(x<W-1&&land[i+1]&&!(lake[i+1]>120))||(y>0&&land[i-W]&&!(lake[i-W]>120))||(y<H-1&&land[i+W]&&!(lake[i+W]>120));
      if(e){r=lerp(r,36,0.5);g=lerp(g,82,0.5);b=lerp(b,122,0.5);}
      px[o]=r;px[o+1]=g;px[o+2]=b;px[o+3]=255;continue;}
    /* what covers the land, looked up a little to one side so patches have ragged edges */
    const wx=clamp(Math.round(x+18*(vn(kx*1.9,ky*1.9,61)-0.5)),0,W-1),wy=clamp(Math.round(y+18*(vn(kx*1.9+9,ky*1.9+4,62)-0.5)),0,H-1),j=wy*W+wx;
    r=alR[j];g=alG[j];b=alB[j];let fl=0;
    const tn=fbm(kx*5,ky*5,71,3),h=hgt[i],ar=lo(arid,x,y)/255,fm=farm[j]/255;
    if(fm>0.5&&h<260){const ux=kx+0.3*(vn(kx*0.8,ky*0.8,91)-0.5),uy=ky+0.3*(vn(kx*0.8+7,ky*0.8+3,92)-0.5),u=(ux*0.88+uy*0.47)/0.27,vv=(-ux*0.47+uy*0.88)/0.2,
        iu=Math.floor(u),iv=Math.floor(vv),f=FIELD[Math.floor(h2(iu,iv,5)*FIELD.length)],k=0.55*sst(0.5,0.8,fm);r=lerp(r,f[0],k);g=lerp(g,f[1],k);b=lerp(b,f[2],k);
        if(Math.min(u-iu,vv-iv)<0.13){r*=0.9;g*=0.92;b*=0.88;}}
    const tex=0.9+0.2*tn;r*=tex;g*=tex;b*=tex;
    /* slopes */
    const hl=x>0?hgt[i-1]:h,hr=x<W-1?hgt[i+1]:h,hu=y>0?hgt[i-W]:h,hd=y<H-1?hgt[i+W]:h;
    const hL=land[i-1]?hl:0,hR=land[i+1]?hr:0,hU=land[i-W]?hu:0,hD=land[i+W]?hd:0;
    const sx=(hR-hL)*EX,sy=(hD-hU)*EX,slope=Math.hypot(sx,sy)/1.9;
    /* high ground: rock, then snow */
    if(ar>0.5){const t=sst(650,1250,h)*0.75;r=lerp(r,124,t);g=lerp(g,104,t);b=lerp(b,98,t);const q=sst(0.5,1.1,slope)*0.5;r=lerp(r,150,q);g=lerp(g,108,q);b=lerp(b,88,q);if(t>0.4||q>0.25)fl|=FLAG.rock;}
    else{const t=sst(640,1000,h);r=lerp(r,150,t*0.85);g=lerp(g,146,t*0.85);b=lerp(b,138,t*0.85);const q=sst(0.45,1.0,slope)*0.6;r=lerp(r,140,q);g=lerp(g,136,q);b=lerp(b,130,q);
      const sn=sst(1090,1290,h+190*(tn-0.5));r=lerp(r,246,sn);g=lerp(g,249,sn);b=lerp(b,252,sn);if(q>0.3||t>0.5)fl|=FLAG.rock;if(sn>0.5)fl|=FLAG.snow;}
    /* beaches */
    const bt=sst(0.62,0.5,b1[i]/255)*lo(beach,x,y)/255*(h<60?1:0);r=lerp(r,240,bt);g=lerp(g,228,bt);b=lerp(b,186,bt);if(bt>0.3)fl|=FLAG.beach;
    /* towns and cities */
    const ub=urb[i]/255;if(ub>0.1){const k=clamp(ub*1.25,0,0.94),dn=down[i]/255,dk=dock[i]/255;
      const ux=kx+0.95*(fbm(kx*0.6,ky*0.6,95,2)-0.5),uy=ky+0.95*(fbm(kx*0.6+5,ky*0.6+2,96,2)-0.5),u=(ux*0.94+uy*0.34)/0.19,vv=(-ux*0.34+uy*0.94)/0.15,iu=Math.floor(u),iv=Math.floor(vv),hh=h2(iu,iv,7);
      let cr=214+hh*18,cg=205+hh*16,cb=194+hh*14;
      if(hh>0.9&&dn<0.3){cr=150;cg=186;cb=120;}
      cr=lerp(cr,186,dn*0.8);cg=lerp(cg,160,dn*0.8);cb=lerp(cb,150,dn*0.8);cr=lerp(cr,176,dk*0.85);cg=lerp(cg,172,dk*0.85);cb=lerp(cb,188,dk*0.85);
      if(Math.min(u-iu,vv-iv)<0.2){cr=246;cg=242;cb=234;}
      const kk=ub<0.7?k*(h2(x>>1,y>>1,9)<ub*1.25?1:0.35):k;r=lerp(r,cr,kk);g=lerp(g,cg,kk);b=lerp(b,cb,kk);}
    if(lo(warm,x,y)>127)fl|=FLAG.warm;if(ar>0.5)fl|=FLAG.arid;if(fm>0.5)fl|=FLAG.farm;flags[i]=fl;cls[i]=cls0[j];
    col[i*3]=clamp(r,0,255);col[i*3+1]=clamp(g,0,255);col[i*3+2]=clamp(b,0,255);
    /* light from the north-west */
    const nl=1/Math.hypot(sx,sy,1),sh=clamp((-sx*Lx-sy*Ly+Lz)*nl/Lz,0.42,1.38);r*=sh;g*=sh;b*=sh;
    px[o]=clamp(r,0,255);px[o+1]=clamp(g,0,255);px[o+2]=clamp(b,0,255);px[o+3]=255;}
  /* how much land each big island has */
  for(const I of ISLES){if(!I.name)continue;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,n=0;for(const p of I.cp){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}
    for(let y=Math.floor((y0-0.6)*S);y<(y1+0.6)*S;y++)for(let x=Math.floor((x0-0.6)*S);x<(x1+0.6)*S;x++)n+=land[y*W+x];AREA[I.id]={km2:n/(S*S),w:x1-x0,h:y1-y0};}
  const c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').putImageData(img,0,0);
  const u8=a=>{const o=new Uint8Array(N);for(let i=0;i<N;i++)o[i]=a[i]<0?0:a[i]>255?255:a[i];return o;};
  return {canvas:c,AREA,land,hgt,F,col,cls,flags,urb:u8(urb),down:u8(down),dock:u8(dock),flat:u8(flat),lake:u8(lake),river:riv};}

/* ================================================================================================================
   The distance to the coast (for the game). The coast is where F (relief's land field, read smoothly between its
   points) crosses 0: traced as straight pieces across each cell of four points (marching squares). Near it (within
   3 points) a point's distance is measured to those pieces exactly; further off it comes from a distance transform
   of the land picture (Felzenszwalb's), blended in between 2.5 and 3.5 points. Metres, + on land.
   ================================================================================================================ */
// one line of a squared distance transform: d[q] = min over p of (q - p)^2 + f[p]
function edt1(f,d,n,v,z){let k=0;v[0]=0;z[0]=-1e30;z[1]=1e30;
  for(let q=1;q<n;q++){let p=v[k],s=((f[q]+q*q)-(f[p]+p*p))/(2*q-2*p);
    while(s<=z[k]){k--;p=v[k];s=((f[q]+q*q)-(f[p]+p*p))/(2*q-2*p);}
    k++;v[k]=q;z[k]=s;z[k+1]=1e30;}
  k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const p=v[k];d[q]=(q-p)*(q-p)+f[p];}}
// squared distance (in points) from each point to the nearest point where on(i) is true
function edt2(on){const INF=1e20,f=new Float64Array(Math.max(W,H)),d=new Float64Array(Math.max(W,H)),v=new Int32Array(Math.max(W,H)),z=new Float64Array(Math.max(W,H)+1),o=new Float32Array(W*H);
  for(let x=0;x<W;x++){for(let y=0;y<H;y++)f[y]=on(y*W+x)?0:INF;edt1(f,d,H,v,z);for(let y=0;y<H;y++)o[y*W+x]=d[y];}
  for(let y=0;y<H;y++){const r=y*W;for(let x=0;x<W;x++)f[x]=o[r+x];edt1(f,d,W,v,z);for(let x=0;x<W;x++)o[r+x]=d[x];}
  return o;}
// the coast's pieces: segs (x0, y0, x1, y1 in points: point i's middle is at i), listed by blocks of SB x SB cells
// (head, next: a linked list per block)
const SB=4,BW=Math.ceil(W/SB),BH=Math.ceil(H/SB);
function coastSegs(F){const S4=[],cell=[];
  const add=(c,ax,ay,bx,by)=>{S4.push(ax,ay,bx,by);cell.push(c);};
  for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){const k=j*W+i,a=F[k],b=F[k+1],c=F[k+W+1],d=F[k+W],sa=a>0,sb=b>0,sc=c>0,sd=d>0;
    if(sa===sb&&sb===sc&&sc===sd)continue;
    const e0=sa!==sb?[i+a/(a-b),j]:null,e1=sb!==sc?[i+1,j+b/(b-c)]:null,e2=sc!==sd?[i+1-c/(c-d),j+1]:null,e3=sd!==sa?[i,j+1-d/(d-a)]:null;
    const E=[e0,e1,e2,e3].filter(Boolean);
    if(E.length===2)add(k,E[0][0],E[0][1],E[1][0],E[1][1]);
    else{const m=(a+b+c+d)/4>0;if(sa!==m){add(k,...e3,...e0);add(k,...e1,...e2);}else{add(k,...e0,...e1);add(k,...e2,...e3);}}}
  const segs=new Float32Array(S4),head=new Int32Array(BW*BH).fill(-1),next=new Int32Array(cell.length);
  for(let s=0;s<cell.length;s++){const c=cell[s],b=Math.floor(c/W/SB)*BW+Math.floor(c%W/SB);next[s]=head[b];head[b]=s;}
  return {segs,head,next,n:cell.length};}
// the exact distance (in points) from (x, y) to the coast's pieces at least rad points away (the blocks within reach), or -1 if none
function segDist(G,x,y,rad){const {segs,head,next}=G;let best=1e30;
  const i0=Math.max(0,Math.floor((x-rad)/SB)),i1=Math.min(BW-1,Math.floor((x+rad)/SB)),j0=Math.max(0,Math.floor((y-rad)/SB)),j1=Math.min(BH-1,Math.floor((y+rad)/SB));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)for(let s=head[j*BW+i];s>=0;s=next[s]){const o=s*4,ax=segs[o],ay=segs[o+1],dx=segs[o+2]-ax,dy=segs[o+3]-ay,l=dx*dx+dy*dy;
    let t=l>0?((x-ax)*dx+(y-ay)*dy)/l:0;t=t<0?0:t>1?1:t;const px=ax+dx*t-x,py=ay+dy*t-y,q=px*px+py*py;if(q<best)best=q;}
  return best<1e30?Math.sqrt(best):-1;}
// the signed distance to the coast, metres (+ on land), at every point of R (relief's result). Also kept on R: coastSegs
// (the pieces, for exact distances near the shore: js/nwworld.js) and Fq (the land field F as 16-bit numbers, F x FQ:
// which side of the coast a point is)
const FQ=20000;
function coast(R){const F=R.F,N=W*H,M=1000/S,dist=new Float32Array(N);
  const toSea=edt2(i=>!(F[i]>0)),toLand=edt2(i=>F[i]>0),G=coastSegs(F);
  for(let i=0;i<N;i++){const on=F[i]>0,ap=Math.sqrt(on?toSea[i]:toLand[i])-0.5;let d=ap;
    if(ap<3.5){const x=i%W,y=(i-x)/W,ex=segDist(G,x,y,4);if(ex>=0){const w=clamp(ap-2.5,0,1);d=ex*(1-w)+ap*w;}}
    dist[i]=(on?d:-d)*M;}
  const Fq=new Int16Array(N);for(let i=0;i<N;i++)Fq[i]=clamp(Math.round(F[i]*FQ),-32767,32767);
  R.coastSegs=G;R.Fq=Fq;return dist;}

Object.assign(NW,{CT_FLAT,CT_CUT,CT_FILL,riverW,RV_FLOOR,RV_PLAIN,RV_SIDE,RV_U,S,W,H,COVER,FLAG,FQ,relief,coast,segDist,spline,clamp,lerp,sst,h2,vn,fbm,ridged});
})();

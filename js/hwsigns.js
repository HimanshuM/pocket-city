/* ---------- highway signs: direction signs before the exits, distance signs, km markers ---------- */
import {CH,clamp} from './util.js';
import {CITIES,isCountry} from './worldplan.js';
import {solidUp} from './world.js';
import {HIGHWAYS,HW_FULL,HW_LANE,HW_LANE2,HW_TOP,hwEach} from './highway.js';
import {AGLYPH,oBox} from './index.js';  // (files loaded later: index.js runs every module in order)
// Worked out once at boot (setupHwSigns, from setupHighways) for each highway and each way along it, from the exits
// the highway code records (H._p.exits: where each splits off, where it crosses, the name it leads to). Exits less
// than 200 m apart (a system interchange's two turns) share their signs. For each way:
//  - a distance sign (beside the road) near the start and after each interchange: the next exits and the city at the
//    end, with how far they are;
//  - an advance sign 1 km before each exit (EXIT 1 KM, where it leads);
//  - an overhead gantry HWS_GANTRY before the split: the city ahead (up arrows) over the inner lanes, the exit's
//    destinations (a slanted arrow) over the outer lane;
//  - a km marker on the verge every km (distance from the highway's start, the same both ways).
// Signs stand only on flat stretches at full width in countryside blocks, clear of slip roads and flyovers, and are
// drawn by the block their middle is in (drawHwSigns, from drawHighways) into its prop mesh (panels, posts) and glow
// mesh (the white lettering, so it reads at night), so they cost no draw calls.
const HW_SIGNS=new Map();  // 'cx,cz' -> [sign]
const HWS_GANTRY=220,HWS_GREEN=0x1f6a43,HWS_WHITE=0xf4f6f2;
// arrows in a 5 x 5 grid (the letters are AGLYPH's 3 x 5)
const HWS_ARROW={'<':'0010001000111110100000100','>':'0010000010111110001000100','^':'0010001110101010010000100','/':'0111100011001010100010000'};
// the city at the end a highway leads to going along its points (fw) or back, and the town nearest a junction
function hwDest(H,fw){const n=H.nodes[fw?H.nodes.length-1:0];let best=null,bd=1e9;
  for(const C of CITIES){if(C.town)continue;for(const [x0,z0,x1,z1] of C.rects){const d=Math.hypot(Math.max(x0-n[0],0,n[0]-x1-1),Math.max(z0-n[1],0,n[1]-z1-1));if(d<bd){bd=d;best=C.name;}}}
  return best.toUpperCase();}
function hwTownNear(n){let best=null,bd=1e9;for(const C of CITIES){if(!C.town)continue;const d=Math.hypot(C.c[0]-n[0],C.c[1]-n[1]);if(d<bd){bd=d;best=C.name;}}return best.toUpperCase();}
const hwKm=d=>Math.max(1,Math.round(d/1000))+' KM';
function setupHwSigns(){
  for(const H of HIGHWAYS){const P=H._p;if(!P)continue;const L=P.cum[P.cum.length-1];
    for(const fw of [true,false]){
      const T=s=>fw?s:L-s,dest=hwDest(H,fw),placed=[];
      // its exits this way, in travel order (t: metres from the start), grouped
      const ex=P.exits.filter(e=>e.fw===fw).map(e=>({t:T(e.s),cross:T(e.cross),join:e.join,name:e.name})).sort((a,b)=>a.t-b.t),G=[];
      for(const e of ex){const g=G[G.length-1];if(g&&e.t-g.t<200){if(!g.names.includes(e.name))g.names.push(e.name);}else G.push({t:e.t,end:e.cross+e.join+200,names:[e.name]});}
      const add=(kind,ts,lines)=>{const at=hwsSpot(H,fw,ts,kind);if(!at)return;at.kind=kind;at.lines=lines;placed.push(at.t);
        const key=Math.floor(at.x/CH)+','+Math.floor(at.z/CH);let l=HW_SIGNS.get(key);if(!l)HW_SIGNS.set(key,l=[]);l.push(at);};
      const ahead=t=>{const out=[];for(const g of G)if(g.t>t+300&&out.length<2)out.push([g.names[0],hwKm(g.t-t)]);if(L-t>600)out.push([dest,hwKm(L-t)]);return out;};
      const near=(t,a,b)=>{const o=[];for(let q=a;a<b?q<=b:q>=b;q+=a<b?10:-10)o.push(t+q);return o;};  // (the places to try, in order)
      const dist=t=>{const ls=ahead(t);if(ls.length)add('dist',near(t,0,150),ls.map(([a,b])=>a+' '+b));};
      dist(170);
      G.forEach((g,j)=>{const prev=j?G[j-1].end:0;
        if(g.t-1000>prev+100&&g.t-1000>250)add('board',near(g.t-1000,0,-150),['EXIT 1 KM',...g.names]);
        add('gantry',[...near(g.t-HWS_GANTRY,0,-150),...near(g.t-HWS_GANTRY,10,HWS_GANTRY-60)],[[dest,'^ ^'],[...g.names,'/']]);  // (as close as 60 m where the way before is busy)
        if(g.end<L-400&&(!G[j+1]||G[j+1].t-g.end>500))dist(g.end);});
      for(let t=1000;t<L-150;t+=1000)if(placed.every(p=>Math.abs(p-t)>50))add('km',near(t,0,-60),['KM',String(t/1000)]);}}}
// the point t metres along highway H going one way (fw: along its points): [x, z, along x, along z, lift, width 0..1]
function hwsAt(P,fw,t){const L=P.cum[P.cum.length-1],s=clamp(fw?t:L-t,0,L),{pts,cum}=P;let a=0,b=cum.length-1;
  while(b-a>1){const m=(a+b)>>1;if(cum[m]<=s)a=m;else b=m;}
  const l=(cum[b]-cum[a])||1,u=(s-cum[a])/l,dx=(pts[b][0]-pts[a][0])/l*(fw?1:-1),dz=(pts[b][1]-pts[a][1])/l*(fw?1:-1);
  return [pts[a][0]+(pts[b][0]-pts[a][0])*u,pts[a][1]+(pts[b][1]-pts[a][1])*u,dx,dz,P.lift[a]+(P.lift[b]-P.lift[a])*u,P.E[a]+(P.E[b]-P.E[a])*u];}
// the first of the places ts (metres along) that suits a sign: level ground, full width, in a countryside block, its
// posts clear of every other road (slip roads, flyovers, the other highway), and nothing passing overhead
function hwsSpot(H,fw,ts,kind){const P=H._p,L=P.cum[P.cum.length-1];
  for(const tt of ts){if(tt<90||tt>L-90)continue;
    let ok=true;for(const o of [-20,0,20]){const p=hwsAt(P,fw,tt+o);if(p[4]>0.05||p[5]<0.99)ok=false;}if(!ok)continue;
    const [x,z,fx,fz]=hwsAt(P,fw,tt),rx=-fz,rz=fx,far=kind==='km'?HW_FULL+1:kind==='gantry'?HW_FULL+1:HW_FULL+12;
    if(!isCountry(Math.floor(x/CH),Math.floor(z/CH)))continue;
    for(let o=-3;o<=far;o+=3){const px=x+rx*o,pz=z+rz*o;hwEach(px,pz,(d,w,lift,deck,y,line)=>{if(line!==P.w&&d<w+2)ok=false;});}
    if(ok)return {x,z,fx,fz,t:tt,y:HW_TOP};}
  return null;}
// a panel facing traffic coming along (fx, fz): its middle o (local x, z) and bottom y, lines of text in cells of
// size c (letters 3 cells wide, arrows 5, a cell between); every line centred. Returns its width.
function hwsPanel(k,ox,oz,fx,fz,yb,lines,c){const rx=-fz,rz=fx,wOf=s=>[...s].reduce((a,ch)=>a+(HWS_ARROW[ch]?6:4),0)-1;
  const cols=Math.max(...lines.map(wOf)),W=(cols+4)*c,Hh=(lines.length*5+(lines.length-1)*2.5+4)*c;
  oBox(k.P,ox,oz,rx,rz,W/2,0.05,yb,yb+Hh,HWS_GREEN);  // the board
  const fr=(a,y0,y1,u)=>oBox(k.G,ox+rx*a-fx*0.07,oz+rz*a-fz*0.07,rx,rz,u,0.02,y0,y1,HWS_WHITE);  // (its white border)
  fr(0,yb+Hh-0.6*c,yb+Hh-0.25*c,W/2-0.3*c);fr(0,yb+0.25*c,yb+0.6*c,W/2-0.3*c);fr(-W/2+0.45*c,yb+0.25*c,yb+Hh-0.25*c,0.18*c);fr(W/2-0.45*c,yb+0.25*c,yb+Hh-0.25*c,0.18*c);
  lines.forEach((s,li)=>{const top=yb+Hh-2*c-li*7.5*c;let a=-wOf(s)*c/2;
    for(const ch of s){const g=HWS_ARROW[ch]||AGLYPH[ch],n=HWS_ARROW[ch]?5:3;
      if(g)for(let r=0;r<5;r++){let run=-1;for(let col=0;col<=n;col++){const on=col<n&&g[r*n+col]==='1';  // (each row's runs of cells as one box)
          if(on&&run<0)run=col;if(!on&&run>=0){const m=a+(run+col)/2*c;fr(m,top-(r+1)*c,top-r*c,(col-run)*c/2);run=-1;}}}
      a+=(n+1)*c;}});
  return W;}
// the signs in block k
function drawHwSigns(k,cx,cz){const L=HW_SIGNS.get(cx+','+cz);if(!L)return;const {P}=k;
  for(const S of L){const x=S.x-k.ox,z=S.z-k.oz,{fx,fz,y}=S,rx=-fz,rz=fx,at=o=>[x+rx*o,z+rz*o];
    const post=(o,h,w=0.36,b=0)=>{const [px,pz]=at(o),qx=px+fx*b,qz=pz+fz*b;P.box(qx,y-0.1,qz,w,h+0.1,w,0x8d9299);solidUp(k,qx,qz,w/2,w/2,y+h,y-0.3);};  // (b: that far behind the sign's face)
    if(S.kind==='km'){const [px,pz]=at(HW_FULL+0.9);post(HW_FULL+0.9,1.05,0.12);hwsPanel(k,px-fx*0.08,pz-fz*0.08,fx,fz,y+0.55,S.lines,0.055);}
    else if(S.kind==='gantry'){  // two panels on a truss right across the carriageway, posts in the median and outside the hard shoulder
      const yb=y+5.6,[thru,exit]=S.lines,c=0.14,wOf=ls=>(Math.max(...ls.map(s=>[...s].reduce((a,ch)=>a+(HWS_ARROW[ch]?6:4),0)-1))+4)*c;
      const we=wOf(exit),wt=wOf(thru),oe=Math.min(HW_LANE,HW_FULL+0.4-we/2),ot=Math.min(HW_LANE-HW_LANE2*1.5,oe-we/2-0.4-wt/2);
      const hMax=Math.max(...[thru,exit].map(ls=>(ls.length*5+(ls.length-1)*2.5+4)*c)),top=yb+hMax+0.3;
      post(1.1,top,0.36,0.6);post(HW_FULL+1,top,0.36,0.6);
      for(const yy of [yb+0.4,yb+hMax-0.4]){const [mx,mz]=at((1.1+HW_FULL+1)/2);oBox(P,mx+fx*0.35,mz+fz*0.35,rx,rz,(HW_FULL-0.1)/2,0.12,yy-0.12,yy+0.12,0x9aa0a8);}  // (the truss behind the panels)
      for(const [o,ls] of [[ot,thru],[oe,exit]]){const [px,pz]=at(o);hwsPanel(k,px,pz,fx,fz,yb,ls,c);}}
    else{  // a board beside the road on two legs
      const c=S.kind==='dist'?0.16:0.18,cols=Math.max(...S.lines.map(s=>s.length*4-1)),W=(cols+4)*c,o=HW_FULL+1.6+W/2,[px,pz]=at(o);
      post(o-W/2+0.6,1.8,0.22);post(o+W/2-0.6,1.8,0.22);hwsPanel(k,px-fx*0.12,pz-fz*0.12,fx,fz,y+1.8,S.lines,c);}}}
export {HW_SIGNS,HWS_GANTRY,HWS_GREEN,HWS_WHITE,HWS_ARROW,hwDest,hwTownNear,hwKm,setupHwSigns,hwsAt,hwsSpot,hwsPanel,
  drawHwSigns};

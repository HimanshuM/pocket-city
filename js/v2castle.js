/* ---------- world v2: the castle ruins on Sunset Cay's sea cliff ---------- */
import * as THREE from 'three';
import {clamp,pick,rng,shade} from './util.js';
import {scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {meshOf} from './world.js';
import {STRUCTS} from './pier.js';
import {oBoxMake} from './collision.js';
import {signText} from './depots.js';
import {player} from './player.js';
import {night} from './daynight.js';
import {BM,bmLabel,bmX,bmZ} from './worldmap.js';
import {toast} from './save.js';
import {V2_CLIFF,v2Dist,v2H,v2Hn} from './v2.js';
import {addSpace} from './v2space.js';
import {gardenMesh} from './islandgarden.js';
import {ruinsArt,updateRuins,ruinsMaterial,bakeRuins,wallDress,gateway,roundTower,courtyard,caveDress,
  fireBasket,vault,MASON,PAVING,CAVE,CRYSTAL,POOL} from './ruins.js';
import {tunMat} from './v2tunnel.js';
import {WALLET,walletSave} from './v2shops.js';
import {close,panel} from './index.js';  // (files loaded later: index.js runs every module in order)
// The ruins of an old castle on the sea cliff (V2_CLIFF in js/v2.js), in their own frame: u along the coast, v out to
// sea (caW/caL), the plateau's level CA.H. Built once when you come near (like the hotel): curtain walls broken down
// to stumps in places, a gatehouse, round towers, a watch tower you can climb, the roofless keep, a courtyard with a
// well. Under them, rooms and passages (CA_UG: rooms and sloping segments, their own dim light: tunMat with the
// light of torches, crystals and daylight baked in) that lead a long way down to the shore. What's to be found down
// there and up above is in CA_FIND (things to use: CA_THINGS, added to js/v2things.js's list), and what you've found
// is kept (localStorage 'pocketCity.castle').
//   - Ground: levelled under the ruins (castleLevel, in v2H); the keep's paving is drawn, the ground's cells under it
//     left out (castleHole); over the cave at the shore the ground is a rock buttress in fine cells (caveCell, caveSkinH).
//   - Floors underground (castleFloor, in v2Ground: castleDown), the ceiling for the camera (castleCeil), indoors
//     and no sun or sea while the camera's down there (castleUnder).
const CA=(()=>{const C=V2_CLIFF,g=(x,z)=>[(v2Dist(x+1,z)-v2Dist(x-1,z))/2,(v2Dist(x,z+1)-v2Dist(x,z-1))/2];let [gx,gz]=g(C.x,C.z);const l=Math.hypot(gx,gz)||1;gx/=l;gz/=l;
  const d0=v2Dist(C.x,C.z),sx=-gx,sz=-gz,tx=-sz,tz=sx,x=C.x+gx*(42-d0)+tx*-40,z=C.z+gz*(42-d0)+tz*-40,h=Math.atan2(sx,sz);
  return {x,z,h,c:Math.cos(h),s:Math.sin(h),H:Math.round(v2Hn(x,z)*10)/10,built:false,grp:null,S:null};})();
const caW=(u,v)=>[CA.x+u*CA.c+v*CA.s,CA.z-u*CA.s+v*CA.c];
const caL=(x,z)=>{const dx=x-CA.x,dz=z-CA.z;return [dx*CA.c-dz*CA.s,dx*CA.s+dz*CA.c];};
const caHead=(fu,fv)=>Math.atan2(-(fu*CA.c+fv*CA.s),-(-fu*CA.s+fv*CA.c));
const CAH=CA.H;
// where the shore is along a line across the frame: the v at which the cliff's foot is (the coast 7 m out)
const footV=u=>{let v=10;while(v<120&&v2Dist(...caW(u,v))>7)v+=0.5;return v;};

/* underground: rooms [u0, v0, u1, v1] at y, and segments a-b (half width w) sloping from ya to yb; c: how high its ceiling is */
const CA_UG=(()=>{const vM=footV(-185),yb=Math.max(SEA_LO(),v2H(...caW(-185,vM+1.5)))+0.05;
  const P=[{k:'stair',r:[-6.2,-6,-4.8,6],y0:CAH,y1:CAH-7,c:2.6},{k:'room',id:'crypt',r:[-9,6,5,16],y:CAH-7,c:3.4},
    {k:'seg',a:[-9,11],b:[-60,11],w:1.1,ya:CAH-7,yb:CAH-13,c:2.6},{k:'room',id:'echo',r:[-66,7,-60,15],y:CAH-13,c:3},
    {k:'seg',a:[-63,15],b:[-120,18],w:1.1,ya:CAH-13,yb:CAH-17,c:2.6},{k:'seg',a:[-120,18],b:[-185,vM-8],w:1.1,ya:CAH-17,yb:yb,c:2.6},
    {k:'room',id:'cave',r:[-190,vM-8.5,-180,vM],y:yb,c:3.4,cave:true},{k:'room',id:'mouth',r:[-187,vM-0.5,-183,vM+3],y:yb,c:3,cave:true}];
  P.vM=vM;P.yb=yb;return P;})();
function SEA_LO(){return -0.55;}
const TRAP=[-6.2,-6,-4.8,-2.2];  // (the stone slab over the stair's top, in the keep's floor)
function ugAt(u,v){for(const p of CA_UG){if(p.k==='seg'){const [ax,av]=p.a,[bx,bv]=p.b,dx=bx-ax,dv=bv-av,L=dx*dx+dv*dv,t=clamp(((u-ax)*dx+(v-av)*dv)/L,0,1);
      if(Math.hypot(ax+dx*t-u,av+dv*t-v)<=p.w)return {p,y:p.ya+(p.yb-p.ya)*t};}
    else{const r=p.r;if(u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3])return {p,y:p.k==='stair'?p.y0+(p.y1-p.y0)*clamp((v-r[1])/(r[3]-r[1]),0,1):p.y};}}
  return null;}
// the ceiling over a point underground: on the stair, under the keep's floor (none where its top opens into the keep)
const ugCeil=(q,u,v)=>q.p.k==='stair'?(caIn(TRAP,u,v)?CAH+3:Math.min(q.y+q.p.c,CAH-0.3)):q.y+q.p.c;
const caIn=(r,u,v)=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3];

/* the found things (kept) */
const CA_KEY='pocketCity.castle';
const CA_GOT=(()=>{try{const s=JSON.parse(localStorage.getItem(CA_KEY));return new Set(Array.isArray(s)?s:[]);}catch(e){return new Set();}})();
const caGot=id=>CA_GOT.has(id),caGain=id=>{CA_GOT.add(id);try{localStorage.setItem(CA_KEY,JSON.stringify([...CA_GOT]));}catch(e){}};

/* surfaces above ground: the watch tower (floors and stairs, a strip like the town's), the keep's slab while it's shut */
const CA_TW={u:25,v:17,hw:2.6,st:{u0:1.3,u1:2.5,vB:2.3,vT:-2.3},n:3};  // (the watch tower: middle, inner half width; its stairs in its own frame; storeys)
CA_TW.st.vH=CA_TW.st.vB-0.4*(CA_TW.st.vB-CA_TW.st.vT);
function towerFloor(u,v,y){const lu=u-CA_TW.u,lv=v-CA_TW.v,lim=y+0.55,st=CA_TW.st;if(Math.abs(lu)>CA_TW.hw||Math.abs(lv)>CA_TW.hw)return null;let best=null;
  const put=h=>{if(h<=lim&&(best===null||h>best))best=h;};
  for(let f=0;f<=CA_TW.n;f++){const y0=CAH+3.5*f,inS=lu>=st.u0&&lu<=st.u1;if(f===0||!inS||lv>st.vH||lv<st.vT)put(y0);
    if(f<CA_TW.n&&inS&&lv>=st.vT&&lv<=st.vB)put(y0+3.5*clamp((st.vB-lv)/(st.vB-st.vT),0,1));}
  return best;}
// the floor for v2Ground (feet at y; without y the ground's own)
function castleFloor(x,z,y){const dx=x-CA.x,dz=z-CA.z;if(dx*dx+dz*dz>62500)return null;const [u,v]=caL(x,z);
  if(y===undefined)return null;{const t=towerFloor(u,v,y);if(t!==null&&t>CAH+0.3)return t;}
  const q=ugAt(u,v),trap=caIn(TRAP,u,v);
  if(y>CAH-1&&caIn(KEEP_PAVE,u,v)&&!(trap&&caGot('trap')))return CAH+0.03;  // (the keep's paving, and its slab while it's shut)
  if(!q)return null;return q.y<=y+0.55?q.y:null;}
// does it win over the ground? (on the tower's floors and the keep's paving; underground once you're down there, or
// stepping down through the slab's opening; in the cave)
function castleDown(x,z,f,y){if(f>CAH-0.1)return true;const [u,v]=caL(x,z),q=ugAt(u,v);if(!q)return false;
  return caIn(TRAP,u,v)&&caGot('trap')||q.p.cave||y!==undefined&&y<v2H(x,z)-1;}
function castleUnder(x,z,y){const dx=x-CA.x,dz=z-CA.z;if(dx*dx+dz*dz>62500)return false;const [u,v]=caL(x,z),q=ugAt(u,v);return !!q&&y<(caIn(TRAP,u,v)?CAH-0.5:ugCeil(q,u,v)+0.2)&&q.p.id!=='mouth';}
function castleCeil(x,z,y){const dx=x-CA.x,dz=z-CA.z;if(dx*dx+dz*dz>62500)return null;const [u,v]=caL(x,z),q=ugAt(u,v);if(!q||y>ugCeil(q,u,v))return null;return ugCeil(q,u,v);}
// the ground levelled under the ruins (banked over 8 m), and the cliff's foot opened up a little at the passage's way out
function castleLevel(x,z,h){const dx=x-CA.x,dz=z-CA.z;if(dx*dx+dz*dz>40000)return h;const [u,v]=caL(x,z),e=Math.hypot(Math.max(0,Math.abs(u)-34),Math.max(0,-32-v,v-24));return h+(CAH-0.15-h)*(1-clamp(e/8,0,1));}
const KEEP_PAVE=[-15,-13,15,11];
// ground cells left out: under the keep's paving (its slab opens over the stair), over the passage's way out
function castleHole(x0,z0){const x=x0+2.5,z=z0+2.5,dx=x-CA.x,dz=z-CA.z;if(dx*dx+dz*dz>62500)return false;const [u,v]=caL(x,z);
  if(u>KEEP_PAVE[0]+2.6&&u<KEEP_PAVE[2]-2.6&&v>KEEP_PAVE[1]+2.6&&v<KEEP_PAVE[3]-2.6)return true;
  return false;}
// the cliff over the cave: these ground cells (caveCell) are drawn in fine cells instead (in v2Chunk, heights from
// caveSkinH): a buttress of rock over the cave's and the mouth's roofs, falling steeply to the ground round them, with
// the way out cut through its front (the ground as it is in front of the mouth)
const caveCell=(x0,z0)=>{const x=x0+2.5,z=z0+2.5,dx=x-CA.x,dz=z-CA.z;if(dx*dx+dz*dz>62500)return false;const [u,v]=caL(x,z);return u>-197&&u<-173&&v>CA_UG.vM-7&&v<CA_UG.vM+9;};
const CV_ROOF=[[-190,-8.5,-180,0,4.4],[-187,-0.5,-183,3,3.9]];  // (u0, v0, u1, v1 from vM; the roof's top over yb)
function caveHump(u,v){const vM=CA_UG.vM;let h=-1e9;for(const [a,b,c,d,t] of CV_ROOF){const e=Math.hypot(Math.max(0,a-u,u-c),Math.max(0,b+vM-v,v-d-vM));
    h=Math.max(h,CA_UG.yb+t+0.35*Math.sin(u*1.3+v*0.7)*Math.sin(v*1.1-u*0.5)-2.5*e);}return h;}
// the height there and what it is: 0 the ground, 1 rock raised over it, 2 the way out in front of the mouth, 3 the roof over the mouth
function caveSkinH(x,z,g){const [u,v]=caL(x,z),vM=CA_UG.vM,mid=Math.abs(u+185)<2;if(mid&&v>vM+3)return [g,2];const h=caveHump(u,v);
  if(mid&&v>vM-0.5)return [Math.max(g,h),3];return h>g?[h,1]:[g,0];}
const castleClear=(x,z)=>{const dx=x-CA.x,dz=z-CA.z;if(dx*dx+dz*dz>62500)return true;const [u,v]=caL(x,z);return Math.abs(u)>40||v<-38||v>30;};

/* what's there to find (their place, height, words; CA_THINGS for js/v2things.js) */
const PAGES={page1:['A torn page','<h3>…the third day of the storm</h3><p>The <i>Wren</i> did not come home. I watched from this tower until my lamp burned out, and every night since I have lit it again.</p><p>What she carried is lost. What I kept back, I have hidden where the fire once burned.</p><p style="text-align:right">— A.</p>'],
  page2:['A damp page','<h3>…below the hall</h3><p>The well keeps my silver; the sea keeps my ship.</p><p>The key I have given to the cave, where the water sings and the stones shine. Follow the old way west, from fire to sea.</p>'],
  page3:['A page in a bottle','<h3>The last page</h3><p>If you are reading this, you have walked my way from fire to sea, as I did each night to look for her sails.</p><p>Take the key back to the chest beneath the hall. What is in it was always meant for whoever came looking.</p>']};
const CA_FIND={stone:{u:5,v:-20,y:CAH,r:1.8,name:'read the carving',use:()=>panel('An old stone','','<div class="board" style="background:#7d7468;border-color:#5a5248"><h3>Carved, worn by the wind</h3><p><i>Where the fire once burned, the floor remembers the way down.</i></p><p><i>From fire to sea, the wren flies home.</i></p></div>',[['Step back','',close]])},
  trap:{u:-5.5,v:-4,y:CAH,r:2.2,name:'look at the worn stone slab',off:()=>caGot('trap'),use:()=>{caGain('trap');CA.slab&&(CA.slab.position.x=ruinsArt?-5.5+1.7:1.7);toast('The slab grinds aside. Steps lead down into the dark.');close();}},
  well:{u:-2,v:11,y:CAH,r:2.2,name:'look into the well',use:()=>panel('The old well','','<div class="board" style="background:#5a6470;border-color:#3e444c"><p>You drop a pebble. A long moment… then a splash, far below.</p><p>'+(caGot('ring')?'Nothing glints down there now.':'Something down there catches the light.')+'</p></div>',[['Step back','',close]])},
  page1:{u:25,v:17,y:CAH+10.5,r:1.6,name:'pick up the old page',off:()=>caGot('page1'),use:()=>readPage('page1')},
  page2:{u:2.6,v:14.6,y:CAH-7,r:1.6,name:'pick up the damp page',off:()=>caGot('page2'),use:()=>readPage('page2')},
  ring:{u:-2,v:11,y:CAH-7,r:1.8,name:'reach into the pool',off:()=>caGot('ring'),use:()=>{caGain('ring');WALLET.bag.push('Silver ring');walletSave();panel('A silver ring','','<div class="board" style="background:#5a6470;border-color:#3e444c"><p>A silver ring, black with age. Inside it is engraved a small bird: a wren.</p></div>',[['Keep it','',close]]);}},
  chest:{u:-7.6,v:7.2,y:CAH-7,r:1.8,name:'open the chest',off:()=>caGot('chest'),use:()=>{if(!caGot('key')){panel('An iron-bound chest','','<div class="board" style="background:#5a4632;border-color:#3e2e20"><p>It\'s locked. The keyhole is shaped like a bird\'s wing.</p></div>',[['Leave it','',close]]);return;}
      caGain('chest');WALLET.cash+=500;WALLET.bag.push('Wren medallion');walletSave();CA.lid&&(CA.lid.rotation.x=-1.9);
      panel('The lord\'s chest','','<div class="board" style="background:#5a4632;border-color:#3e2e20"><p>The rusted key turns with a groan. Inside: old gold coins (+$500), and a medallion with a wren in flight, its eye a small pearl.</p><p>On the lid, scratched by hand: <i>For whoever came looking. — A.</i></p></div>',[['Close the lid','',close]]);}},
  key:{u:-188.6,v:CA_UG.vM-7.4,y:CA_UG.yb,r:1.8,name:'take the rusted key',off:()=>caGot('key'),use:()=>{caGain('key');WALLET.bag.push('Rusted key');walletSave();toast('A rusted key, its bow shaped like a wren\'s wing.');}},
  page3:{u:-181.2,v:CA_UG.vM-6,y:CA_UG.yb,r:1.6,name:'pick up the bottle',off:()=>caGot('page3'),use:()=>readPage('page3')},
  echo:{u:-63,v:7.6,y:CAH-13,r:2.2,name:'read the carving',use:()=>panel('Carved into the rock','','<div class="board" style="background:#4a4238;border-color:#2e2820"><p><i>FROM FIRE TO SEA</i></p><p>Below it, scratched many times over, small marks like tallies. Hundreds of them.</p></div>',[['Step back','',close]])}};
function readPage(id){caGain(id);const [t,h]=PAGES[id];panel(t,'','<div class="paper">'+h+'</div>',[['Keep it','',close]]);}
const CA_THINGS=Object.entries(CA_FIND).map(([id,f])=>{const [x,z]=caW(f.u,f.v);return {kind:'castle',id,x,z,y:f.y,r:f.r,name:f.name,use:f.use,off:f.off,h:0};});

/* building it (once, near) */
function castleBuild(){const P=new GB(),G=new GB(),U=new GB(),UC=new GB(),r=rng(1066),boxes=[],lamps=[];
  const V=ruinsArt?new GB():null;
  if(ruinsArt)P.uvy=MASON;
  const sol=(u0,v0,u1,v1,top,bot)=>{const [x,z]=caW((u0+u1)/2,(v0+v1)/2);boxes.push(oBoxMake(x,z,CA.h,Math.abs(u1-u0)/2,Math.abs(v1-v0)/2,top,bot));};
  const stone=()=>shade(pick([0xc4b8a2,0xb8ad98,0xcdc2ac,0xafa48f],r),0.92+r()*0.14);
  // a wall run from (u0, v0) to (u1, v1) (along one axis), broken to stumps here and there, a breach or two
  const wallRun=(u0,v0,u1,v1,hi,gaps=[])=>{const alongU=v0===v1,L=alongU?Math.abs(u1-u0):Math.abs(v1-v0),n=Math.ceil(L/2),sg=alongU?Math.sign(u1-u0):Math.sign(v1-v0);
    for(let i=0;i<n;i++){const a=i*L/n,b=(i+1)*L/n,m=(a+b)/2;if(gaps.some(([g0,g1])=>m>g0&&m<g1))continue;const h=r()<0.15?0.4+r()*0.8:hi*(0.45+r()*0.55),cu=alongU?u0+sg*m:u0,cv=alongU?v0:v0+sg*m;
      if(alongU){P.box(cu,CAH-0.3,cv,b-a+0.02,h+0.3,1.6,stone());sol(cu-(b-a)/2,cv-0.8,cu+(b-a)/2,cv+0.8,CAH+h,CAH-1);}else{P.box(cu,CAH-0.3,cv,1.6,h+0.3,b-a+0.02,stone());sol(cu-0.8,cv-(b-a)/2,cu+0.8,cv+(b-a)/2,CAH+h,CAH-1);}
      if(ruinsArt)wallDress(P,V,CAH,cu,cv,h,alongU,b-a);
      if(h>2&&r()<0.5)P.box(cu+(alongU?0:(r()-0.5)*0.4),CAH+h,cv+(alongU?(r()-0.5)*0.4:0),alongU?(b-a)*0.5:0.7,0.5,alongU?0.7:(b-a)*0.5,stone());}};
  const rubble=(u,v,n,sp)=>{for(let i=0;i<n;i++)P.blob(u+(r()-0.5)*sp,CAH-0.25,v+(r()-0.5)*sp,0.5+r()*0.8,0.35+r()*0.5,0.5+r()*0.8,stone(),{seg:6,rings:3,lump:0.3});};
  // the curtain walls, the gatehouse, the round towers at the corners
  wallRun(-28,-24,-3,-24,6);wallRun(3,-24,28,-24,6);wallRun(-28,20,22,20,5,[[18,24]]);wallRun(-28,-24,-28,20,6,[[14,19]]);wallRun(28,-24,28,14,6,[[30,34]]);
  for(const s of [-1,1]){P.box(s*4.2,CAH-0.3,-24,3.2,9.3,4,stone());sol(s*4.2-1.6,-26,s*4.2+1.6,-22,CAH+9,CAH-1);}P.box(0,CAH+5.5,-24,5.2,2.5,3.6,stone());sol(-2.6,-25.8,2.6,-22.2,CAH+8,CAH+5.5);
  if(ruinsArt)gateway(P,V,CAH);
  for(const [u,v,hh] of [[-28,-24,7],[28,-24,9],[-28,20,5]]){P.cyl(u,CAH-0.3,v,3.2,hh,stone(),12,2.9);if(ruinsArt)roundTower(P,CAH,u,v,hh);sol(u-3,v-3,u+3,v+3,CAH+hh,CAH-1);rubble(u+(u>0?-4:4),v+(v>0?-4:4),5,4);}
  rubble(16,-24,8,3);rubble(-28,16,8,3);rubble(20,20,6,3);rubble(28,32,1,1);
  // the keep: roofless, its walls broken, a doorway each side, a fireplace on its back wall; paved round it
  if(ruinsArt)P.uvy=PAVING;
  P.quad([[KEEP_PAVE[0],CAH+0.02,KEEP_PAVE[1]],[KEEP_PAVE[2],CAH+0.02,KEEP_PAVE[1]],[KEEP_PAVE[2],CAH+0.02,TRAP[1]],[KEEP_PAVE[0],CAH+0.02,TRAP[1]]].reverse(),[0,1,0],0x8a8274);
  P.quad([[KEEP_PAVE[0],CAH+0.02,TRAP[3]],[KEEP_PAVE[2],CAH+0.02,TRAP[3]],[KEEP_PAVE[2],CAH+0.02,KEEP_PAVE[3]],[KEEP_PAVE[0],CAH+0.02,KEEP_PAVE[3]]].reverse(),[0,1,0],0x8a8274);
  for(const [a,b] of [[KEEP_PAVE[0],TRAP[0]],[TRAP[2],KEEP_PAVE[2]]])P.quad([[a,CAH+0.02,TRAP[1]],[b,CAH+0.02,TRAP[1]],[b,CAH+0.02,TRAP[3]],[a,CAH+0.02,TRAP[3]]].reverse(),[0,1,0],0x8a8274);
  for(let i=0;i<60;i++)P.box(KEEP_PAVE[0]+1+r()*28,CAH+0.025,KEEP_PAVE[1]+1+r()*22,0.9+r()*0.6,0.01,0.6+r()*0.5,shade(0x8a8274,0.85+r()*0.25));
  if(ruinsArt)P.uvy=MASON;
  wallRun(-10,-8,10,-8,8.5);wallRun(-10,6,-2,6,7);wallRun(2,6,10,6,6);wallRun(-10,-8,-10,6,8,[[10,12]]);wallRun(10,-8,10,6,7.5,[[4,7]]);
  P.box(-5.5,CAH,-7.5,2.6,2.2,0.8,0x6a6258);P.box(-5.5,CAH+0.05,-7.3,1.6,1.4,0.6,0x2a2622);P.box(-5.5,CAH+2.2,-7.4,3.0,0.3,1.0,0x7a7266);sol(-6.8,-8,-4.2,-7.1,CAH+2.4,CAH-1);
  for(const [u,v] of [[-6,-1],[6,-1],[6,3]]){const h=1+r()*3;P.cyl(u,CAH,v,0.45,h,stone(),8);sol(u-0.45,v-0.45,u+0.45,v+0.45,CAH+h,CAH-0.05);}rubble(3,-3,7,4);rubble(-7,3,4,2);  // (the columns solid from the paving up: one stands over the steps below)
  const slab=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.1,3.9),new THREE.MeshLambertMaterial({color:0x7a7266}));slab.position.set(-5.5+(caGot('trap')?1.7:0),CAH+0.05,-4.1);CA.slab=slab;
  // the courtyard: the well, the carved stone by the gate
  P.cyl(-2,CAH,11,1.2,0.85,stone(),12);P.cyl(-2,CAH+0.8,11,0.95,0.06,0x1a1816,12);sol(-3.2,9.8,-0.8,12.2,CAH+0.85,CAH-1);if(ruinsArt)P.uvy=.48;for(const s of [-1,1])P.box(-2+s*1.05,CAH+0.85,11,0.15,1.6,0.15,0x5a4632);P.box(-2,CAH+2.4,11,2.3,0.14,0.14,0x5a4632);
  P.box(5,CAH-0.2,-20,1.1,2.2,0.35,0x7d7468);sol(4.45,-20.2,5.55,-19.8,CAH+2,CAH-1);
  if(ruinsArt)courtyard(P,V,CAH);
  // the watch tower: three storeys of stairs up to a roof with battlements (and a lamp someone keeps lighting)
  {const {u,v,hw}=CA_TW,st=CA_TW.st,top=CAH+3.5*CA_TW.n;
    for(const [a,b,c,d] of [[-hw-0.6,-hw-0.6,hw+0.6,-hw],[-hw-0.6,hw,hw+0.6,hw+0.6],[-hw-0.6,-hw,-hw,hw],[hw,-hw,hw+0.6,hw]]){
      const door=a<-hw&&b<-hw&&d===-hw;  // (the doorway in the landward wall)
      if(door){for(const [p,q] of [[a,-0.7],[0.7,c]]){P.box(u+(p+q)/2,CAH-0.3,v+(b+d)/2,q-p,top+1.2-CAH+0.3,d-b,stone());sol(u+p,v+b,u+q,v+d,top+1.2,CAH-1);}P.box(u,CAH+2.3,v+(b+d)/2,1.4,top+1.2-CAH-2.3,d-b,stone());}
      else{P.box(u+(a+c)/2,CAH-0.3,v+(b+d)/2,c-a,top+1.2-CAH+0.3,d-b,stone());sol(u+a,v+b,u+c,v+d,top+1.2,CAH-1);}}
    if(ruinsArt)P.uvy=.48;
    for(let f=1;f<=CA_TW.n;f++){const y=CAH+3.5*f;for(const [a,b,c,d] of [[-hw,-hw,st.u0,hw],[st.u0,st.vH,st.u1,hw],[st.u0,-hw,st.u1,st.vT]])P.box(u+(a+c)/2,y-0.25,v+(b+d)/2,c-a,0.25,d-b,0x6a6258);
      P.box(u+(st.u0-0.05),y,v+(st.vT+1+st.vH)/2,0.08,1.0,st.vH-st.vT-1,0x5a4632);sol(u+st.u0-0.1,v+st.vT+1,u+st.u0,v+st.vH,y+1,y+0.2);P.box(u+(st.u0+st.u1)/2,y,v+st.vH,st.u1-st.u0,1,0.08,0x5a4632);sol(u+st.u0,v+st.vH-0.05,u+st.u1,v+st.vH+0.05,y+1,y+0.2);}  // (the railings round the stairwell: solid only from just above their floor, so your head clears them on the flight below)
    for(let f=0;f<CA_TW.n;f++){const y=CAH+3.5*f,n=12,dv=(st.vB-st.vT)/n;for(let i=0;i<n;i++)P.box(u+(st.u0+st.u1)/2,y+3.5*(i+1)/n-0.3,v+st.vB-dv*(i+0.5),st.u1-st.u0,0.3,dv+0.01,0x8a8274);}
    for(let i=-3;i<=3;i++)for(const [a,b] of [[i*0.9,-hw-0.3],[i*0.9,hw+0.3],[-hw-0.3,i*0.9],[hw+0.3,i*0.9]])if(i%2===0)P.box(u+a,top+1.2,v+b,0.6,0.6,0.6,stone());
    P.box(u-1,top,v-1,0.3,0.5,0.3,0x2b2620);G.box(u-1,top+0.5,v-1,0.22,0.32,0.22,0xffb050);P.box(u-1,top+0.82,v-1,0.3,0.06,0.3,0x2b2620);
    CA.lamp={x:caW(u-1,v-1)[0],z:caW(u-1,v-1)[1],y:top+0.7};
    P.box(u+0.8,top,v+0.6,0.35,0.02,0.25,0xe8dcc0);}  // (a page, weighed down by a stone)
  // underground: floors and ceilings in half-metre cells, walls where a cell meets rock (light baked: torches, crystals, daylight)
  const torches=[[-8.4,9],[4.4,15],[-62,14],[-186,CA_UG.vM-1.5]],crystals=[[-189,CA_UG.vM-7.5],[-181,CA_UG.vM-7.8],[-189.5,CA_UG.vM-3]];
  for(const p of CA_UG)if(p.k==='seg'){const [ax,av]=p.a,[bx,bv]=p.b,L=Math.hypot(bx-ax,bv-av),nx=-(bv-av)/L,nv=(bx-ax)/L;  // (a torch on the passage's wall every 14 m, sides in turn)
    for(let d=7,k=0;d<L-3;d+=14,k++){const t=d/L,sg=k%2?1:-1;torches.push([ax+(bx-ax)*t+nx*sg*(p.w-0.2),av+(bv-av)*t+nv*sg*(p.w-0.2)]);}}
  const mouth=[-185,CA_UG.vM+2];
  const light=(u,v,y)=>{let L=0.11;for(const [a,b] of torches){const d2=(u-a)**2+(v-b)**2;L+=0.85*Math.exp(-d2/14);}const m2=(u-mouth[0])**2+(v-mouth[1])**2;L+=0.45*Math.exp(-m2/22);
    if(Math.hypot(u+2,v-11)<2.4)L+=0.5;return clamp(L,0,1.1);};
  const crys=(u,v)=>{let k=0;for(const [a,b] of crystals)k+=Math.exp(-((u-a)**2+(v-b)**2)/6);return clamp(k,0,1);};
  const vc=(col,u,v,y)=>{const L=ruinsArt?1:light(u,v,y),k=ruinsArt?0:crys(u,v),c=[((col>>16)&255)/255,((col>>8)&255)/255,(col&255)/255];return [c[0]*L+0.05*k,c[1]*L+0.25*k,c[2]*L+0.45*k];};
  const q4=(g,p,n,cols)=>{const e1=[p[1][0]-p[0][0],p[1][1]-p[0][1],p[1][2]-p[0][2]],e2=[p[2][0]-p[0][0],p[2][1]-p[0][1],p[2][2]-p[0][2]];
    if((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]+(e1[0]*e2[1]-e1[1]*e2[0])*n[2]<0){p=[p[0],p[3],p[2],p[1]];cols=[cols[0],cols[3],cols[2],cols[1]];}
    const b=g.p.length/3;for(let i=0;i<4;i++){g.p.push(...p[i]);g.n.push(...n);g.c.push(...cols[i]);g.uv.push(0.02,ruinsArt?(g===UC?CAVE:n[1]===1?PAVING:MASON):.48);}g.i.push(b,b+1,b+2,b,b+2,b+3);};
  const C=0.5,fl=(u,v)=>{const q=ugAt(u,v);return q?q.y:null;};
  let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(const p of CA_UG){const pts=p.k==='seg'?[p.a,p.b]:[[p.r[0],p.r[1]],[p.r[2],p.r[3]]];for(const [a,b] of pts){u0=Math.min(u0,a-2);u1=Math.max(u1,a+2);v0=Math.min(v0,b-2);v1=Math.max(v1,b+2);}}
  for(let i=Math.floor(u0/C);i<u1/C;i++)for(let j=Math.floor(v0/C);j<v1/C;j++){const a=i*C,b=j*C,q=ugAt(a+C/2,b+C/2);if(!q)continue;const g=q.p.cave?UC:U,isRock=q.p.k!=='room'||q.p.cave;
    const fy=[[a,b],[a+C,b],[a+C,b+C],[a,b+C]].map(([x,y])=>{const f=fl(x,y);return f===null?q.y:f;}),col=q.p.id==='crypt'?0x6e665c:isRock?0x6a5e50:0x77706a;
    q4(g,[[a,fy[0],b],[a+C,fy[1],b],[a+C,fy[2],b+C],[a,fy[3],b+C]],[0,1,0],[[a,b],[a+C,b],[a+C,b+C],[a,b+C]].map(([x,y],k)=>vc(col,x,y,fy[k])));
    const cy=ugCeil(q,a+C/2,b+C/2),cAt=(x,y)=>{const qq=ugAt(x,y);return qq&&!caIn(TRAP,x,y)?ugCeil(qq,x,y):cy;};  // (a corner's ceiling: shared by the ceiling and the walls' tops, so they meet)
    if(!(q.p.k==='stair'&&caIn(TRAP,a+C/2,b+C/2))){const cf=[[a,b],[a+C,b],[a+C,b+C],[a,b+C]].map(([x,y])=>cAt(x,y));
      q4(g,[[a,cf[0],b],[a+C,cf[1],b],[a+C,cf[2],b+C],[a,cf[3],b+C]],[0,-1,0],[[a,b],[a+C,b],[a+C,b+C],[a,b+C]].map(([x,y],k)=>vc(0x4e463e,x,y,cf[k])));}
    // walls toward rock
    for(const [du,dv,n] of [[-1,0,[1,0,0]],[1,0,[-1,0,0]],[0,-1,[0,0,1]],[0,1,[0,0,-1]]]){const nb=ugAt(a+C/2+du*C,b+C/2+dv*C);if(nb||q.p.id==='mouth'&&dv>0)continue;  // (the mouth open to the shore)
      
      const e=du?[[a+(du>0?C:0),b],[a+(du>0?C:0),b+C]]:[[a,b+(dv>0?C:0)],[a+C,b+(dv>0?C:0)]],ys=e.map(([x,y])=>{const f=fl(x,y);return f===null?q.y:f;}),yt=e.map(([x,y])=>q.p.k==='stair'&&caIn(TRAP,a+C/2,b+C/2)?CAH:cAt(x,y)+0.03);
      const w=Math.sin(a*3.1+b*1.7)>0?0x7a6e5e:0x71665a;if(yt[0]-ys[0]<0.05)continue;
      q4(g,[[e[0][0],ys[0],e[0][1]],[e[1][0],ys[1],e[1][1]],[e[1][0],yt[1],e[1][1]],[e[0][0],yt[0],e[0][1]]],n,[vc(w,e[0][0],e[0][1],ys[0]),vc(w,e[1][0],e[1][1],ys[1]),vc(w,e[1][0],e[1][1],yt[1]),vc(w,e[0][0],e[0][1],yt[0])]);
      sol(Math.min(e[0][0],e[1][0])-(du?0.15:0),Math.min(e[0][1],e[1][1])-(dv?0.15:0),Math.max(e[0][0],e[1][0])+(du?0.15:0),Math.max(e[0][1],e[1][1])+(dv?0.15:0),Math.max(...yt)+0.2,Math.min(...ys)-0.5);}}
  // down there: steps on the stair, the crypt (pillars, the pool under the well, a table, the chest, torches), crystals and a bottle in the cave
  for(let i=0;i<20;i++){const v=-6+12*(i+0.5)/20;U.box(-5.5,CAH-7*(i+1)/20,v,1.4,0.3,0.62,0x8a8274);}
  if(ruinsArt)U.uvy=MASON;
  for(const [u,v] of [[-5,9],[1,9],[-5,13],[1,13]]){U.box(u,CAH-7,v,0.6,3.4,0.6,0x7a7266);sol(u-0.3,v-0.3,u+0.3,v+0.3,CAH-3.6,CAH-7.5);}
  U.cyl(-2,CAH-7,11,1.5,0.3,0x5a5248,14);if(ruinsArt)U.uvy=POOL;U.cyl(-2,CAH-6.95,11,1.3,0.27,0x2a5a6a,14);if(ruinsArt)U.uvy=.48;else U.cyl(-2,CAH-3.6,11,0.95,3.6,0xa0c8d8,10,0.95,{bot:false,top:false,twoSided:true});
  sol(-3.5,9.5,-0.5,12.5,CAH-6.7,CAH-7.5);if(!caGot('ring'))U.box(-2.3,CAH-6.66,11.2,0.08,0.03,0.08,0xfff0c0);
  U.box(2.6,CAH-7,14.6,1.4,0.75,0.8,0x5a4632);sol(1.9,14.2,3.3,15,CAH-6.2,CAH-7.5);if(!caGot('page2'))U.box(2.6,CAH-6.24,14.6,0.3,0.01,0.22,0xe8dcc0);
  U.box(-7.6,CAH-7,7.2,1.1,0.55,0.65,0x5a4632);for(const s of [-1,1])U.box(-7.6+s*0.4,CAH-7,7.2,0.06,0.62,0.68,0x8a7a50);sol(-8.2,6.85,-7,7.55,CAH-6.4,CAH-7.5);
  const lid=new THREE.Mesh(new THREE.BoxGeometry(1.1,0.18,0.65),new THREE.MeshBasicMaterial({color:0x4a3a28}));lid.geometry.translate(0,0.09,0.325);lid.position.set(-7.6,CAH-6.45,6.875);if(caGot('chest'))lid.rotation.x=-1.9;CA.lid=lid;
  for(const [u,v] of torches){const q=ugAt(u,v);if(!q)continue;
    if(ruinsArt){
      const p=q.p;
      let dx=0,dz=0;
      if(p.k==='seg'){
        const t=((u-p.a[0])*(p.b[0]-p.a[0])+(v-p.a[1])*(p.b[1]-p.a[1]))/((p.b[0]-p.a[0])**2+(p.b[1]-p.a[1])**2);
        dx=(u-p.a[0]-t*(p.b[0]-p.a[0]))*.58;dz=(v-p.a[1]-t*(p.b[1]-p.a[1]))*.58;
      }else if(p.cave){
        U.cyl(u,q.y+2.64,v,.024,.91,0x302625,6);
      }else dx=u<-7?-1:1;
      fireBasket(U,u,q.y,v,dx,dz);
    }else{U.box(u,q.y+1.6,v,0.12,0.5,0.12,0x3e2e20);U.box(u,q.y+2.05,v,0.18,0.2,0.18,0xffb040);}
    const [x,z]=caW(u,v);lamps.push(x,q.y+2,z,7,0.3);}
  if(ruinsArt)UC.uvy=CRYSTAL;
  for(const [u,v] of crystals){const q=ugAt(u,v);for(let k=0;k<5;k++)UC.tube(u,q.y,v,u+(r()-0.5)*0.6,q.y+0.5+r()*0.7,v+(r()-0.5)*0.6,0.12,0.02,0x7fd8ff,5);}
  if(ruinsArt)UC.uvy=CAVE;
  {const q=ugAt(-181.2,CA_UG.vM-6);if(!caGot('page3'))UC.cyl(-181.2,q.y,CA_UG.vM-6,0.08,0.32,0x3f8a6a,6,0.05);if(!caGot('key'))UC.box(-188.6,CA_UG.yb+0.9,CA_UG.vM-7.4,0.25,0.04,0.08,0x8a5a3a);
    UC.box(-188.6,CA_UG.yb,CA_UG.vM-7.4,1.0,0.9,0.6,0x5a5248);
    if(ruinsArt){
      UC.box(-188.6,CA_UG.yb+.81,CA_UG.vM-7.4,1.11,.086,.71,0x92836b);
      UC.uvy=.48;
      if(!caGot('page3'))UC.cyl(-181.2,q.y+.3,CA_UG.vM-6,.036,.13,0x83b490,8);
    }}
  {const q=ugAt(-63,7.6);U.box(-63,q.y+1.2,7.06,2.2,0.6,0.02,0x9a8e7a);signText(U,'FROM FIRE TO SEA',-63,q.y+1.42,7.09,0.03,0x3a3228,'+z');}
  // the way out at the shore: rocks framing the mouth in the buttress's face, a lintel over it, boulders on the shingle; the buttress solid
  const shore=ruinsArt?new GB():P;
  if(ruinsArt){
    vault(U,CAH,CA_UG);
    caveDress(shore,UC,CA_UG.vM,CA_UG.yb);
    shore.uvy=CAVE;
  }
  {const vM=CA_UG.vM,yb=CA_UG.yb;shore.box(-185,yb+2.85,vM+3,4.6,1.5,0.7,0x6e6252);
    for(let i=0;i<14;i++){const a=i/13*Math.PI,s=1.9+r()*0.8;shore.blob(-185+Math.cos(a)*3.5,yb+Math.sin(a)*4.2-s/2,vM+3.2+(r()-0.5)*0.4,s,s*(0.9+r()*0.2),s,shade(0x7a6e5e,0.8+r()*0.3),{seg:7,rings:4,lump:0.35});}
    for(let i=0;i<10;i++){const uu=-185+(i%2?1:-1)*(3.5+r()*6),s=1.2+r()*1.5;shore.blob(uu,yb-0.6,vM+2+r()*6,s,0.9+r(),s,shade(0x7a6e5e,0.8+r()*0.3),{seg:6,rings:3,lump:0.35});}
    sol(-191.8,vM+0.15,-187.15,vM+3.6,yb+4.5,yb-1);sol(-182.85,vM+0.15,-178.2,vM+3.6,yb+4.5,yb-1);}
  // the group, turned like the ruins
  const grp=new THREE.Group();grp.position.set(CA.x,0,CA.z);grp.rotation.y=CA.h;
  const outside=ruinsArt?ruinsMaterial(CAH,false):propMat,inside=ruinsArt?ruinsMaterial(CAH,true):tunMat;
  const ucMat=ruinsArt?inside:tunMat.clone();ucMat.side=THREE.DoubleSide;
  const mP=meshOf(P,outside,true),mG=meshOf(G,glowMat,false),mU=meshOf(U,inside,false),mUC=meshOf(UC,ucMat,false);
  if(ruinsArt){
    grp.add(gardenMesh(V),meshOf(shore,outside,true));
    const flames=torches.map(([u,v])=>[u,v,ugAt(u,v).y+2.1]);
    for(const m of [mU,mUC])bakeRuins(m,flames,crystals,CA_UG.vM);
  }
  for(const m of [mP,mG,mU,mUC,slab,lid])if(m)grp.add(m);if(mU)mU.receiveShadow=false;if(mUC)mUC.receiveShadow=false;scene.add(grp);
  CA.grp=grp;CA.G=mG;CA.under=[mU,mUC,lid].filter(Boolean);CA.lampsAll=lamps;
  CA.S={raised:[],boxes,lamps:[],seats:[],built:true,near:(x,z)=>Math.hypot(x-CA.x,z-CA.z)<260};STRUCTS.push(CA.S);CA.built=true;}
// every frame: build it when near; the lamp on the watch tower flickers at night; the lights down there while you're near them
function updateCastle(dt){const d=Math.hypot(player.x-CA.x,player.z-CA.z);if(!CA.built){if(d<700)castleBuild();else return;}
  CA.grp.visible=d<1600;if(!CA.grp.visible)return;
  if(ruinsArt)updateRuins(dt);
  if(CA.G){const f=night>0.5?0.75+0.25*Math.sin(performance.now()*0.011)*Math.sin(performance.now()*0.0047):1;CA.G.scale.setScalar(1);CA.G.visible=night<0.5||f>0.55;}
  const c=player,under=castleUnder(c.x,c.z,c.y)||c.y<CAH-2&&d<230,[mx,mz]=caW(-185,CA_UG.vM+2);for(const m of CA.under)m.visible=under||d<40&&(!ruinsArt||caGot('trap'))||Math.hypot(c.x-mx,c.z-mz)<70;
  CA.S.lamps=under?CA.lampsAll:night>0.5&&CA.lamp?[CA.lamp.x,CA.lamp.y,CA.lamp.z,10,0.35]:[];}
// the maps
function castlePoly(u0,v0,u1,v1){return [[u0,v0],[u1,v0],[u1,v1],[u0,v1]].map(([u,v])=>caW(u,v));}
function castleOnMini(mg){mg.fillStyle='#9a9080';mg.beginPath();castlePoly(-28,-24,28,20).forEach(([x,z],i)=>mg[i?'lineTo':'moveTo'](x,z));mg.closePath();mg.fill();}
function castleOnMap(g,ox,oz){g.fillStyle='#8e8676';g.beginPath();castlePoly(-28,-24,28,20).forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](bmX(x+ox),bmZ(z+oz)));g.closePath();g.fill();
  if(BM.s>0.4)bmLabel(g,'Castle ruins',bmX(CA.x+ox),bmZ(CA.z+oz)-14,12,'700','rgba(20,23,31,.75)');}
addSpace({name:'castle',floor:castleFloor,down:castleDown,ceil:castleCeil,indoor:castleUnder,under:castleUnder});  // (the tower's floors and what's under the keep)
export {CA,caW,caL,caHead,footV,CA_UG,SEA_LO,TRAP,ugAt,ugCeil,CA_KEY,CA_GOT,towerFloor,castleFloor,castleDown,
  castleUnder,castleCeil,castleLevel,KEEP_PAVE,castleHole,caveCell,CV_ROOF,caveHump,caveSkinH,castleClear,PAGES,CA_FIND,readPage,CA_THINGS,castleBuild,
  updateCastle,castlePoly,castleOnMini,castleOnMap,CAH,caIn,caGot,caGain,CA_TW};

/* ---------- world v2: table service in Sunset Cay's cafés and restaurants ---------- */
import * as THREE from 'three';
import {R0,pick,wrapA} from './util.js';
import {scene} from './renderer.js';
import {propMat} from './textures.js';
import {GB} from './geometry.js';
import {animPerson,makePerson,standPose} from './people.js';
import {player} from './player.js';
import {showTickets} from './flights.js';
import {toast} from './save.js';
import {SHOP_DEF,SH_FLOOR,WALLET,money,shopAt,shopBuy,shopL,shopPlan,shopTitle,shopW} from './v2shops.js';
import {panel} from './v2things.js';
// Sit at a table in a café, tavern, pizzeria or fish bar (a SHOP_DEF of kind 'cafe', its tables in B.tables from
// shopDraw) and a waiter comes over from the counter: E orders from the menu (paid at once, shopBuy), the waiter goes
// back, waits while it's made, carries it over and puts it on your table (SV.dish: a plate or a cup), and you eat or
// drink it sitting there; when you've finished they come back, clear it and ask if you'd like anything else. Stand
// up and they clear the table once you've gone. The waiter is one model (makePerson, made the first time it's
// needed), walking the lane in front of the counter and the aisles between the tables; hidden while not needed.
// SV.ph: null (nothing), 'wait' (about to come over), 'come' (to your table), 'order' (at it, waiting for you),
// 'fetch' (back to the counter), 'prep' (it's being made), 'bring' (carrying it over), 'back' (back to the counter).
const SV={ph:null,B:null,tab:null,m:null,pts:null,i:0,t:0,item:null,dish:null,eat:0,more:false,seated:false,idle:0};
const SV_V=1.35,SV_EAT=24;  // (the waiter's walking pace, m/s; how long a dish lasts, s)
// the café you're sitting at a table in, and which table: [B, [u, v]] or null
function svSeat(){const p=player;if(!p.sit||p.ship||!p.sit.st)return null;const B=shopAt(p.x,p.z,0);if(!B||!B.tables||SHOP_DEF[B.shop[0]].kind!=='cafe'||p.y>B.y0+2)return null;
  const [pu,pv]=shopL(B,p.x,p.z);let best=null,bd=1.3;for(const t of B.tables){const d=Math.abs(pu-t[0])+Math.abs(pv-t[1])*2;if(d<bd){bd=d;best=t;}}return best?[B,best]:null;}
// the way from the counter to a table's near side: along the lane in front of the counter, down the aisle beside it
function svPath(B,tab){const pl=shopPlan(B),{iw,uc,vc}=pl,[tu,tv]=tab,A=[uc,vc+1.0],T=[tu,tv-0.8];
  const ua=[tu+1.3,tu-1.3].filter(u=>Math.abs(u)<iw-0.35).sort((a,b)=>Math.abs(a-uc)-Math.abs(b-uc))[0];
  return ua===undefined?[A,[tu,A[1]],T]:[A,[ua,A[1]],[ua,T[1]],T];}
function svWaiter(){if(!SV.m){SV.m=makePerson(0xf4f1ea,0x22252b,pick([0xe8b996,0xc68e62,0x8d5a3b,0xf1c9a5],R0),pick([0x2b1d14,0x6a4a2a,0x1a1a1a],R0));SV.m.g.visible=false;}return SV.m;}
function svGo(pts){SV.pts=pts;SV.i=1;const m=svWaiter(),[x,z]=shopW(SV.B,pts[0][0],pts[0][1]);m.g.position.set(x,SV.B.y0+SH_FLOOR,z);m.g.visible=true;standPose(m);}
// one step along the way; true once there
function svWalk(dt){const m=SV.m,B=SV.B,q=SV.pts[SV.i],[x,z]=shopW(B,q[0],q[1]),g=m.g.position,dx=x-g.x,dz=z-g.z,d=Math.hypot(dx,dz),s=Math.min(d,SV_V*dt);
  if(d>1e-3){g.x+=dx/d*s;g.z+=dz/d*s;m.g.rotation.y+=wrapA(Math.atan2(-dx,-dz)-m.g.rotation.y)*Math.min(1,dt*10);}
  g.y=B.y0+SH_FLOOR;animPerson(m,SV_V,dt);if(d<0.05){if(++SV.i>=SV.pts.length){standPose(m);return true;}}return false;}
const svFace=(x,z)=>{const g=SV.m.g;g.rotation.y=Math.atan2(-(x-g.position.x),-(z-g.position.z));};
const svBack=()=>{svGo(SV.pts.slice().reverse());SV.ph='back';};
// what comes to the table: a cup or glass for a drink, a plate with food on it otherwise
const DRINK=/tea|white|ale|cider|lemonade|soda|coffee|pint|juice|shake|latte/i;
function svDish(name){const G=new GB(),drink=DRINK.test(name),h=[...name].reduce((a,c)=>a*31+c.charCodeAt(0)>>>0,7);
  if(drink){const glass=/ale|cider|pint|lemonade|soda/i.test(name);G.cyl(0,0,0,0.045,0.12,glass?0xdfeef2:0xf4f1ea,10,0.04);G.cyl(0,0.1,0,0.04,0.015,/ale|pint/i.test(name)?0xc8862a:/cider/i.test(name)?0xe0b040:/tea/i.test(name)?0x9a5a2a:glass?0xf2eec0:0x6a4026,10);
    if(!glass)G.cyl(0,0,0,0.075,0.008,0xf4f1ea,12);}
  else{G.cyl(0,0,0,0.15,0.018,0xf6f4ee,14);const c=[0xd9a35a,0xc8874a,0xe8c070,0xb85a3a,0x9ac05a,0xf0d8a8][h%6];G.blob(0,0.015,0,0.2,0.07,0.15,c,{seg:8,rings:4});
    if(/pizza|margherita/i.test(name))G.cyl(0,0.016,0,0.13,0.012,0xd9483a,14);}
  const mesh=new THREE.Mesh(G.build(),propMat);mesh.castShadow=true;scene.add(mesh);return mesh;}
function svDrop(){if(SV.dish){scene.remove(SV.dish);SV.dish.geometry.dispose();SV.dish=null;}}
function svReset(){svDrop();if(SV.m)SV.m.g.visible=false;Object.assign(SV,{ph:null,B:null,tab:null,pts:null,item:null,eat:0,more:false,idle:0});}
// the dish on the table, on your side of it
function svOnTable(){const B=SV.B,[tu,tv]=SV.tab,[pu]=shopL(B,player.x,player.z),s=Math.sign(pu-tu)||1,[x,z]=shopW(B,tu+s*0.24,tv);SV.dish.position.set(x,B.y0+0.765,z);SV.dish.scale.setScalar(1);}
const svHere=()=>{const s=svSeat();return !!s&&s[0]===SV.B&&s[1]===SV.tab;};
function updateService(dt){const S=SV,p=player;
  if(S.B&&Math.hypot(p.x-S.B.x,p.z-S.B.z)>45){svReset();return;}  // (gone away: the café forgets you)
  const seat=svSeat();
  if(!S.ph){if(seat&&!S.more&&(!S.B||seat[0]!==S.B||seat[1]!==S.tab||!S.dish)){if(S.dish&&S.tab!==seat[1])svDrop();S.B=seat[0];S.tab=seat[1];S.ph='wait';S.t=1.5+R0()*2;}
    else if(S.dish&&!svHere()){S.idle+=dt;if(S.idle>8){S.idle=0;S.ph='wait';S.t=0;}}  // (you've left your table: they come and clear it)
    else if(S.dish&&S.eat>0){S.eat-=dt;if(S.eat<=0){S.ph='wait';S.t=3+R0()*3;}}  // (finished: they come and ask if there's anything else)
    if(!seat&&!S.dish&&S.more)S.more=false;
    return;}
  if(S.ph==='wait'){S.t-=dt;if(S.t<=0){svGo(svPath(S.B,S.tab));S.ph='come';}return;}
  if(S.ph==='come'){if(svWalk(dt)){if(S.dish&&(S.eat<=0||!svHere())){svDrop();S.eat=0;}  // (clearing the table)
      if(svHere()){S.ph='order';svFace(p.x,p.z);toast(S.item?'"Was everything all right? Anything else for you?"':pick(['"Hello! What can I get you?"','"Hi there! Are you ready to order?"','"Good to see you! What would you like?"'],R0));}else svBack();}return;}
  if(S.ph==='order'){if(!svHere()){svBack();return;}svFace(p.x,p.z);return;}
  if(S.ph==='fetch'){if(svWalk(dt)){S.ph='prep';S.t=3+R0()*4;const [x,z]=shopW(S.B,S.pts[S.pts.length-1][0],S.pts[S.pts.length-1][1]-1);svFace(x,z);}return;}
  if(S.ph==='prep'){S.t-=dt;if(S.t<=0){S.dish=svDish(S.item[0]);svGo(svPath(S.B,S.tab));S.ph='bring';}return;}
  if(S.ph==='bring'){const g=SV.m.g,h=g.rotation.y;S.dish.position.set(g.position.x-Math.sin(h)*0.38,g.position.y+1.02,g.position.z-Math.cos(h)*0.38);
    if(svWalk(dt)){svOnTable();S.eat=SV_EAT;svFace(p.x,p.z);if(svHere())toast('"Here\'s your '+S.item[0].toLowerCase()+'. Enjoy!"');svBack();}return;}
  if(S.ph==='back'){if(svWalk(dt)){S.m.g.visible=false;S.ph=null;}
    if(S.dish&&S.eat>0&&svHere())S.eat-=dt;return;}}
// E at your table while the waiter's there: the menu
function serviceUse(){if(SV.ph!=='order'||!svHere())return false;const B=SV.B,def=SHOP_DEF[B.shop[0]],nm='Waiter · '+shopTitle(B);
  panel(nm,'You have '+money(WALLET.cash)+'.','<div class="say">'+(SV.item?'Anything else for you?':'What can I get you?')+'</div>',
    [...def.items.map(it=>[it[0]+' · '+money(it[1]),it[2],()=>{if(shopBuy(it)){showTickets(null);SV.item=it;svDrop();SV.eat=0;svGo(SV.pts.slice().reverse());SV.ph='fetch';}}]),
     ['Nothing, thanks','',()=>{showTickets(null);SV.more=true;svBack();}]]);
  return true;}
const serviceHint=k=>SV.ph==='order'&&svHere()?k+' to order from the waiter (move to get up)':SV.dish&&SV.eat>0&&svHere()?'Enjoying your '+SV.item[0].toLowerCase()+' (move to get up)':null;
export {SV,SV_V,SV_EAT,svSeat,svPath,svWaiter,svGo,svWalk,svFace,svBack,DRINK,svDish,svDrop,svReset,svOnTable,svHere,updateService,serviceUse,serviceHint};

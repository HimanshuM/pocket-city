/* ---------- world v2: the Azure Isle shuttle (golf carts between the resorts) ---------- */
import * as THREE from 'three';
import {CH,clamp,rng} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {camera,scene} from './renderer.js';
import {glowMat,propMat} from './textures.js';
import {GB} from './geometry.js';
import {bakePerson} from './cruise.js';
import {oBoxMake,obbDist} from './collision.js';
import {freeCars,traffic} from './cars.js';
import {sitPose,standPose} from './people.js';
import {signText} from './depots.js';
import {player} from './player.js';
import {carThud} from './audio.js';
import {toast} from './save.js';
import {RD_EDGES,RD_HW,RD_NODES,RD_STEP,RD_Y} from './v2roads.js';
import {twFrame} from './v2town.js';
import {AZ_HELI,AZ_SITES,azW} from './v2azure.js';
import {safariCanExit,safariExit,safariMode} from './index.js';  // (files loaded later: index.js runs every module in order)
// Two electric golf carts (CART) run a loop of Azure Isle's roads all day: from The Lagoon along Lagoon Road to the
// crossroads, up Bay Road past the helipad to Azure Bay Resort, round its turning circle and back, out along Cove
// Road to Palm Cove Resort and back, and home to The Lagoon. They keep to the right-hand lane (CART_LANE), round each
// turning circle keeping it on their left, through the crossroads on a curve. The way is worked out once at load
// (CART_PATH: points every metre or so with their height, heading and a speed limit from the bends) with the stops
// (CART_STOPS: just past each turning circle on the way out, and on Bay Road by the helipad's path), where a cart
// stands CART_DWELL s. A cart stops for anything in its way (cars, the other cart, you on foot); after a while held
// up by a traffic car it goes on anyway (the cars stop for it: it's in their list of things in the way, js/v2traffic.js).
// Each cart is a model of its own (cartModel: white with azure trim, a roof on four posts, three benches, the
// driver, a passenger or two; lamps on the glow mesh): 2 draw calls, hidden beyond CART_SEE. Solid (cartBoxes, in
// gatherBoxes). E beside one standing still: you sit beside the driver (player.cart, cartStep); E again at a stop
// (or while it's standing anywhere) gets you off on its kerb side. The HUD shows the next stop (cartMode).
const CART_LANE=1.8,CART_V=7.5,CART_ACC=1.4,CART_BRK=1.8,CART_LAT=1.4,CART_DWELL=16,CART_SEE=700,CART_HW=0.72,CART_HL=1.8;
const CART_SEAT=[0.32,0.9,-0.6];  // (your seat, beside the driver: across, its top above the road, along)
/* the way round: legs along roads (an edge, which way), joined by a curve through the crossroads or round a turning circle */
const CART_PATH=[],CART_STOPS=[];
(()=>{const E=n=>RD_EDGES.find(e=>e.name===n),N=RD_NODES;
  const leg=(e,dir)=>{const out=[],i0=Math.ceil(e.t0/RD_STEP)+1,i1=Math.floor(e.t1/RD_STEP)-1,idx=[];for(let i=i0;i<=i1;i++)idx.push(i);if(dir<0)idx.reverse();
    for(const i of idx){const [x,z]=e.pts[i],[nx,nz]=e.nrm[i];out.push([x+nx*dir*CART_LANE,e.y[i]+RD_Y,z+nz*dir*CART_LANE]);}return out;};
  // round a turning circle with it on the left: the angle about its middle going down (js/v2roads.js's x east, z south)
  const uturn=(Nd,a,b)=>{const out=[],R=7.4,y=Nd.y+RD_Y,ta=Math.atan2(a[2]-Nd.z,a[0]-Nd.x);let tb=Math.atan2(b[2]-Nd.z,b[0]-Nd.x);while(tb>ta)tb-=Math.PI*2;
    const n=Math.ceil((ta-tb)*R/1.2);for(let k=0;k<=n;k++){const t=ta+(tb-ta)*k/n;out.push([Nd.x+Math.cos(t)*R,y,Nd.z+Math.sin(t)*R]);}return out;};
  // through the crossroads: a curve with the node's middle as its control point
  const turn=(Nd,a,b)=>{const out=[],y=Nd.y+RD_Y;for(let k=1;k<12;k++){const t=k/12,u=1-t;out.push([u*u*a[0]+2*u*t*Nd.x+t*t*b[0],y,u*u*a[2]+2*u*t*Nd.z+t*t*b[2]]);}return out;};
  const lagIn=leg(E('Lagoon Road'),-1),bayOut=leg(E('Bay Road'),1),bayIn=leg(E('Bay Road'),-1),covOut=leg(E('Cove Road'),1),covIn=leg(E('Cove Road'),-1),lagOut=leg(E('Lagoon Road'),1);
  const L=e=>e[e.length-1],F=e=>e[0],parts=[];const stop=(name,S)=>parts.push({stop:name,S});
  stop('The Lagoon',AZ_SITES.find(S=>S.id==='lagoon'));parts.push(lagIn,turn(N.az,L(lagIn),F(bayOut)),bayOut,uturn(N.an,L(bayOut),F(bayIn)));
  stop('Azure Bay Resort',AZ_SITES.find(S=>S.id==='bay'));parts.push(bayIn,turn(N.az,L(bayIn),F(covOut)),covOut,uturn(N.ae,L(covOut),F(covIn)));
  stop('Palm Cove Resort',AZ_SITES.find(S=>S.id==='cove'));parts.push(covIn,turn(N.az,L(covIn),F(lagOut)),lagOut,uturn(N.aw,L(lagOut),F(lagIn)));
  let s=0,prev=null;for(const p of parts){if(p.stop){CART_STOPS.push({name:p.stop,S:p.S,at:CART_PATH.length});continue;}
    for(const q of p){if(prev){const d=Math.hypot(q[0]-prev[0],q[2]-prev[2]);if(d<0.3)continue;s+=d;}CART_PATH.push({x:q[0],y:q[1],z:q[2],s,h:0,v:CART_V});prev=q;}}
  const P=CART_PATH,n=P.length,tot=s+Math.hypot(P[0].x-P[n-1].x,P[0].z-P[n-1].z);CART_PATH.len=tot;
  for(let i=0;i<n;i++){const a=P[(i-2+n)%n],b=P[(i+2)%n];P[i].h=Math.atan2(-(b.x-a.x),-(b.z-a.z));}
  // the speed limit: from how sharp the bend is (CART_LAT sideways), eased so it brakes in time (twice round: it loops)
  for(let i=0;i<n;i++){const a=P[(i-1+n)%n],b=P[(i+1)%n],da=Math.atan2(b.x-P[i].x,b.z-P[i].z)-Math.atan2(P[i].x-a.x,P[i].z-a.z),k=Math.abs(Math.atan2(Math.sin(da),Math.cos(da)))/Math.max(0.5,Math.hypot(b.x-a.x,b.z-a.z)/2);
    P[i].v=Math.min(CART_V,Math.sqrt(CART_LAT/Math.max(k,1e-4)));}
  for(let pass=0;pass<2;pass++)for(let i=n-1;i>=0;i--){const b=P[(i+1)%n],d=b.s>P[i].s?b.s-P[i].s:1;P[i].v=Math.min(P[i].v,Math.sqrt(b.v*b.v+2*CART_BRK*d));}
  // the stops: a little way out of each turning circle (the resort's gate is just behind), and on Bay Road by the helipad's path
  for(const T of CART_STOPS){let i=T.at;while(P[i].s-P[T.at].s<6)i++;T.i=i;T.s=P[i].s;}
  {const [hx,hz]=azW(AZ_HELI,AZ_HELI.gate[0],AZ_HELI.D/2+AZ_HELI.fb+3);let bi=0,bd=1e9;P.forEach((p,i)=>{const d=Math.hypot(p.x-hx,p.z-hz);if(d<bd){bd=d;bi=i;}});
    CART_STOPS.push({name:'Azure Helipad',S:AZ_HELI,i:bi,s:P[bi].s});}
  CART_STOPS.sort((a,b)=>a.s-b.s);})();
// a point on the way at distance s along it (it loops)
function cartAt(s){const P=CART_PATH,L=CART_PATH.len;s=((s%L)+L)%L;let lo=0,hi=P.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(P[m].s<=s)lo=m;else hi=m-1;}
  const a=P[lo],b=P[(lo+1)%P.length],d=(b.s>a.s?b.s:L)-a.s,t=clamp((s-a.s)/Math.max(d,1e-6),0,1);
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,h:a.h+Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h))*t,v:Math.min(a.v,b.v),i:lo};}
// the next stop ahead of s (and how far)
function cartNext(s){const L=CART_PATH.len,m=((s%L)+L)%L;for(const T of CART_STOPS)if(T.s>m+0.02)return [T,T.s-m];return [CART_STOPS[0],CART_STOPS[0].s+L-m];}

/* the model: facing -z, wheels on y 0 */
function cartModel(seed,pax){const B=new GB(),G=new GB(),r=rng(seed),W=0xf6f6f4,BL=0x1f6fb2,DK=0x2b2d33,BE=0xe8dcc4;
  B.box(0,0.22,0.15,1.3,0.33,3.3,W);B.box(0,0.55,-1.4,1.3,0.45,0.55,BL);B.box(0,1.0,-1.55,1.2,0.05,0.3,DK);B.box(0,0.55,0.15,1.3,0.06,2.6,0x3a3d42);
  for(const z of [-1.2,1.25])for(const s of [-1,1])B.tube(s*0.6,0.25,z,s*0.72,0.25,z,0.26,0.26,0x1a1a1a,10);
  for(const [z,f] of [[-0.6,1],[0.35,1],[1.25,-1]]){B.box(0,0.6,z,1.22,0.2,0.5,W);B.box(0,0.8,z,1.2,0.1,0.5,BE);B.box(0,0.9,z+f*0.27,1.2,0.5,0.08,BE);}
  B.box(-0.3,1.0,-1.05,0.05,0.4,0.05,DK);B.tube(-0.3,1.4,-1.05,-0.3,1.45,-0.95,0.2,0.2,DK,10);  // (the steering wheel)
  for(const [x,z] of [[-0.62,-1.05],[0.62,-1.05],[-0.62,1.5],[0.62,1.5]])B.box(x,0.6,z,0.06,1.65,0.06,0xd8d8d8);
  B.box(0,2.25,0.22,1.46,0.08,3.05,W);for(const s of [-1,1]){B.box(s*0.72,2.07,0.22,0.04,0.2,3.05,BL);signText(G,'AZURE SHUTTLE',s*0.745,2.09,0.22,0.03,0xffffff,s>0?'+x':'-x');}
  B.box(0,2.07,-1.3,1.46,0.2,0.04,BL);
  for(const s of [-1,1]){G.box(s*0.42,0.72,-1.69,0.24,0.12,0.04,0xfff4dc);G.box(s*0.5,0.4,1.83,0.18,0.1,0.04,0xff3a30);}
  bakePerson(B,-0.3,0,-0.6,0,-1,'sit',r,[BL,0xf4f1ea,0x1a1a1a],0.9);  // (the driver)
  for(const [x,z,f] of pax)bakePerson(B,x,0,z,0,f,'sit',r,undefined,0.9);
  return {body:B.build(),glow:G.build()};}
const CART=[{s:0,v:0,wait:CART_DWELL*0.5,stop:null,blk:0,pax:[[-0.3,0.35,-1]]},{s:0,v:0,wait:4,stop:null,blk:0,pax:[[0.3,1.25,1],[-0.3,1.25,1]]}];
CART[1].s=CART_PATH.len/2;
function cartMake(C,k){const M=cartModel(4401+k*17,C.pax),g=new THREE.Group();g.rotation.order='YXZ';
  const b=new THREE.Mesh(M.body,propMat);b.castShadow=true;b.receiveShadow=true;g.add(b);g.add(new THREE.Mesh(M.glow,glowMat));scene.add(g);
  C.obj=g;C.T={hw:CART_HW,hl:CART_HL};C.src='cart';C.h=0;}
// is anything in the way of cart C within d metres ahead? (the distance to it, or null)
function cartBlocked(C,ignoreCars){const ahead=[];for(let d=2.5;d<=14;d+=1.5)ahead.push([d,cartAt(C.s+d)]);
  const p=player,foot=!p.car&&!p.cart&&!p.heli&&!p.boat&&!p.inside;
  for(const [d,q] of ahead){
    if(foot&&Math.hypot(p.x-q.x,p.z-q.z)<1.4&&Math.abs(p.y-q.y)<2)return d;
    if(p.car&&obbDist(q.x,q.z,p.car)<CART_HW+0.4)return d;
    for(const o of CART)if(o!==C&&o.obj&&Math.hypot(o.obj.position.x-q.x,o.obj.position.z-q.z)<2.4)return d;
    if(!ignoreCars)for(const L of [traffic,freeCars])for(const c of L){const cp=c.obj.position;if(Math.abs(cp.x-q.x)>8||Math.abs(cp.z-q.z)>8||Math.abs(cp.y-q.y)>3)continue;if(obbDist(q.x,q.z,c)<CART_HW+0.4)return d;}}
  return null;}
function updateCarts(dt){const c=camera.position;
  for(let k=0;k<CART.length;k++){const C=CART[k];
    // standing at a stop: wait, then go (not while you're climbing on or off: that's instant)
    if(C.wait>0){C.wait-=dt;C.v=0;}
    else{const [T,dS]=cartNext(C.s),here=cartAt(C.s);let vt=Math.min(here.v,cartAt(C.s+4).v,Math.sqrt(2*CART_BRK*Math.max(0,dS-0.3)));
      const ig=C.blk>8,b=cartBlocked(C,ig);if(b!==null){vt=Math.min(vt,b<4?0:Math.sqrt(2*CART_BRK*(b-4)));if(C.v<0.3)C.blk+=dt;}else C.blk=Math.max(0,C.blk-dt*0.5);
      if(C.blk>12)C.blk=0;  // (held up a long while by a car that's waiting for it too: it goes on for a few seconds, then looks again)
      C.v+=clamp(vt-C.v,-CART_BRK*2*dt,CART_ACC*dt);C.v=Math.max(0,C.v);
      if((dS<0.4||C.v*dt>=dS-0.05)&&C.v<2.2){C.s+=dS;C.v=0;C.wait=CART_DWELL;C.stop=T;}else{C.s+=C.v*dt;if(C.v>0.5)C.stop=null;}}  // (it'd reach the stop this frame: it stands right on it)
    const q=cartAt(C.s),near=Math.hypot(q.x-c.x,q.z-c.z)<CART_SEE;
    if(!C.obj){if(!near)continue;cartMake(C,k);}
    C.h=q.h;C.obj.position.set(q.x,q.y,q.z);const q2=cartAt(C.s+1.5);C.obj.rotation.set(Math.atan2(q2.y-q.y,1.5),q.h,0);C.obj.visible=near;}}
// solid: you walk round them, cars bump into them (not the one you're on)
function cartBoxes(x,z){const out=[];for(const C of CART){if(!C.obj||player.cart&&player.cart.C===C)continue;const q=C.obj.position;if(Math.abs(q.x-x)>40||Math.abs(q.z-z)>40)continue;
  out.push(oBoxMake(q.x,q.z,C.h,CART_HW,CART_HL,q.y+2.35,q.y-0.3));}return out;}
// the carts as obstacles for the islands' traffic (js/v2traffic.js)
const cartObstacles=()=>CART.filter(C=>C.obj);
/* riding */
function nearCart(){const p=player;if(p.car||p.cart||p.heli||p.boat||p.bus||p.taxi||p.train||p.inside||p.sit||p.swim||p.board)return null;
  for(const C of CART)if(C.obj&&C.v<0.3&&Math.hypot(C.obj.position.x-p.x,C.obj.position.z-p.z)<2.8&&Math.abs(C.obj.position.y-p.y)<1.5)return C;return null;}
function cartBoard(C){const p=player;p.cart={C};if(C.wait<5)C.wait=5;p.vy=0;sitPose(p.man);carThud(0.05);
  const [T]=cartNext(C.s);toast('On the Azure shuttle. Next stop: '+(C.stop&&C.wait>0?cartNext(C.s+1)[0].name:T.name)+'. Press E at a stop to get off.');}
function cartExit(){const p=player,C=p.cart.C;if(p.cart.safari)return safariExit();  // (a safari truck: js/v2safari.js)
  if(C.v>0.3){toast('Wait until the shuttle stops');return;}
  const rx=Math.cos(C.h),rz=-Math.sin(C.h),q=C.obj.position;p.x=q.x+rx*1.6;p.z=q.z+rz*1.6;p.y=q.y;p.h=C.h;p.cart=null;standPose(p.man);
  p.man.g.rotation.set(0,p.h,0);p.man.g.position.set(p.x,p.y,p.z);if(C.wait>0&&C.wait<3)C.wait=3;carThud(0.05);}
// carried along in your seat
function cartStep(){const p=player,C=p.cart.C,q=C.obj.position,c=Math.cos(C.h),s=Math.sin(C.h),[a,y,b]=p.cart.seat||CART_SEAT;
  p.x=q.x+a*c+b*s;p.z=q.z-a*s+b*c;p.y=q.y+0.3;p.h=C.h;sitPose(p.man);p.man.g.position.set(p.x,q.y+y-0.74,p.z);p.man.g.rotation.set(0,C.h,0);}
const cartStopped=()=>player.cart&&(player.cart.safari?safariCanExit():player.cart.C.v<0.3);
const cartMode=()=>{if(player.cart.safari)return safariMode();const C=player.cart.C;if(C.stop&&C.wait>0)return 'Azure shuttle · at '+C.stop.name+' · leaves in '+Math.ceil(C.wait)+' s';return 'Azure shuttle · next: '+cartNext(C.s)[0].name;};
const cartHint=tp=>{const C=nearCart();if(!C)return null;return tp+' to ride the Azure shuttle'+(C.stop&&C.wait>0?' (next: '+cartNext(C.s+1)[0].name+')':'');};
/* the stops: a post with a blue sign and a bench by the kerb (drawn by the tile each is in) */
function cartStopDraw(k,cx,cz){const key=wrapCX(cx)+','+wrapCZ(cz),X=k.ox+(wrapCX(cx)-cx)*CH,Z=k.oz+(wrapCZ(cz)-cz)*CH;
  for(const T of CART_STOPS){const q=cartAt(T.s),rx=Math.cos(q.h),rz=-Math.sin(q.h),x=q.x+rx*(RD_HW-CART_LANE+1.4),z=q.z+rz*(RD_HW-CART_LANE+1.4);
    if(Math.floor(x/CH)+','+Math.floor(z/CH)!==key)continue;const y=q.y-RD_Y+0.02,lx=x-X,lz=z-Z;
    twFrame([k.P,k.G],lx,lz,q.h,()=>{k.P.cyl(0,y,0,0.06,2.6,0x2b2d33,8);k.P.box(0,y+2.05,0,1.15,0.4,0.06,0x1f6fb2);
      for(const sd of [-1,1])signText(k.G,'SHUTTLE',0,y+2.14,sd*0.04,0.035,0xffffff,sd>0?'+z':'-z');});  // (the sign faces along the road both ways)
    k.boxes.push([x-0.12,z-0.12,x+0.12,z+0.12,y+2.6,y-0.5]);}}
// the minimap: the carts as small azure dots
function cartOnMini(mg){mg.fillStyle='#1f6fb2';for(const C of CART){if(!C.obj)continue;const q=C.obj.position;mg.beginPath();mg.arc(q.x,q.z,3,0,7);mg.fill();}}
export {CART_LANE,CART_V,CART_ACC,CART_BRK,CART_LAT,CART_DWELL,CART_SEE,CART_HW,CART_HL,CART_SEAT,CART_PATH,CART_STOPS,cartAt,cartNext,cartModel,CART,
  cartMake,cartBlocked,updateCarts,cartBoxes,cartObstacles,nearCart,cartBoard,cartExit,cartStep,cartStopped,cartMode,cartHint,cartStopDraw,cartOnMini};

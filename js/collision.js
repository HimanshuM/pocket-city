/* ---------- collision ---------- */
import {CH,clamp} from './util.js';
import {chunks} from './world.js';
import {STRUCTS} from './pier.js';
import {gptGateBoxes} from './terminus.js';
import {cartBoxes,forestBoxes,freeCars,heliBoxes,ntrBoxes,nwPlantBoxes,player,safariBoxes,tollBoxes,traffic,
  wildGateBoxes} from './index.js';  // (files loaded later: index.js runs every module in order)
const _boxes=[],_cars=[];
function gatherBoxes(x,z){_boxes.length=0;const cx=Math.floor(x/CH),cz=Math.floor(z/CH);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const c=chunks.get((cx+i)+','+(cz+j));if(c)for(const b of c.boxes)_boxes.push(b);}
  for(const S of STRUCTS)if(S.built&&S.near(x,z))for(const b of S.boxes)_boxes.push(b);  // (the pier, the cruise terminals)
  for(const b of gptGateBoxes(x,z))_boxes.push(b);for(const b of heliBoxes(x,z))_boxes.push(b);for(const b of cartBoxes(x,z))_boxes.push(b);for(const b of wildGateBoxes(x,z))_boxes.push(b);for(const b of safariBoxes(x,z))_boxes.push(b);for(const b of forestBoxes(x,z))_boxes.push(b);for(const b of nwPlantBoxes(x,z))_boxes.push(b);for(const b of tollBoxes(x,z))_boxes.push(b);for(const b of ntrBoxes(x,z))_boxes.push(b);return _boxes;}  // (and parked helicopters: js/helicopter.js)  // (the terminus's ticket gates, while they're shut to you: js/terminus.js)
// a turned box (World v2's buildings along curved streets): middle (x, z), turned by h like a model (its own u axis
// along (cos h, -sin h), v along (sin h, cos h)), half sizes hu, hv. It's an ordinary box entry (the square round it,
// so code that doesn't know about turned boxes still sees something there) with its true shape in b.o, which
// pushBoxes and boxNear use
function oBoxMake(x,z,h,hu,hv,top,bot){const c=Math.cos(h),s=Math.sin(h),ex=Math.abs(c)*hu+Math.abs(s)*hv,ez=Math.abs(s)*hu+Math.abs(c)*hv;
  const b=[x-ex,z-ez,x+ex,z+ez,top,bot];b.o=[x,z,c,s,hu,hv];return b;}
// is (x, z) within m of box b (its footprint)?
function boxNear(b,x,z,m){if(x<=b[0]-m||x>=b[2]+m||z<=b[1]-m||z>=b[3]+m)return false;if(!b.o)return true;
  const [ox,oz,c,s,hu,hv]=b.o,dx=x-ox,dz=z-oz;return Math.abs(dx*c-dz*s)<hu+m&&Math.abs(dx*s+dz*c)<hv+m;}
function pushBoxes(p,r,boxes,y){for(const b of boxes){
  if(y!==undefined&&((b[5]||0)>y+1.7||b[4]<y+0.35))continue;  // (above your head, or below your feet)
  if(b.o){pushOBox(p,r,b.o);continue;}
  const qx=clamp(p.x,b[0],b[2]),qz=clamp(p.z,b[1],b[3]),dx=p.x-qx,dz=p.z-qz,d2=dx*dx+dz*dz;if(d2>=r*r)continue;
  if(d2>1e-8){const d=Math.sqrt(d2),k=(r-d)/d;p.x+=dx*k;p.z+=dz*k;}
  else{const l=p.x-b[0],rr=b[2]-p.x,t=p.z-b[1],bt=b[3]-p.z,m=Math.min(l,rr,t,bt);
    if(m===l)p.x-=l+r;else if(m===rr)p.x+=rr+r;else if(m===t)p.z-=t+r;else p.z+=bt+r;}}}
function pushOBox(p,r,o){const [ox,oz,c,s,hu,hv]=o,dx=p.x-ox,dz=p.z-oz,u=dx*c-dz*s,v=dx*s+dz*c,eu=u-clamp(u,-hu,hu),ev=v-clamp(v,-hv,hv),d2=eu*eu+ev*ev;if(d2>=r*r)return;
  let pu,pv;if(d2>1e-8){const d=Math.sqrt(d2),k=(r-d)/d;pu=eu*k;pv=ev*k;}
  else{const au=hu-Math.abs(u)+r,av=hv-Math.abs(v)+r;if(au<av){pu=Math.sign(u||1)*au;pv=0;}else{pu=0;pv=Math.sign(v||1)*av;}}
  p.x+=pu*c+pv*s;p.z+=-pu*s+pv*c;}
function obbLocal(x,z,car){const q=car.obj.position,s=Math.sin(car.h),c=Math.cos(car.h),dx=x-q.x,dz=z-q.z;return [dx*c-dz*s,dx*s+dz*c,s,c];}
function obbDist(x,z,car){const [lx,lz]=obbLocal(x,z,car),{hw,hl}=car.T;return Math.hypot(lx-clamp(lx,-hw,hw),lz-clamp(lz,-hl,hl));}
function pushCarOBB(p,r,car){
  const [lx,lz,s,c]=obbLocal(p.x,p.z,car),{hw,hl}=car.T,ex=lx-clamp(lx,-hw,hw),ez=lz-clamp(lz,-hl,hl),d2=ex*ex+ez*ez;if(d2>=r*r)return;
  let px,pz;
  if(d2>1e-8){const d=Math.sqrt(d2),k=(r-d)/d;px=ex*k;pz=ez*k;}
  else{const ax=hw-Math.abs(lx)+r,az=hl-Math.abs(lz)+r;if(ax<az){px=Math.sign(lx||1)*ax;pz=0;}else{px=0;pz=Math.sign(lz||1)*az;}}
  p.x+=px*c+pz*s;p.z+=-px*s+pz*c;}
function nearCars(x,z,rad){_cars.length=0;
  const add=c=>{if(c!==player.car&&!(player.bus&&c===player.bus.c)&&!(player.taxi&&c===player.taxi.c)&&Math.abs(c.obj.position.x-x)<rad&&Math.abs(c.obj.position.z-z)<rad)_cars.push(c);};
  traffic.forEach(add);freeCars.forEach(add);
  const cx=Math.floor(x/CH),cz=Math.floor(z/CH);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ch=chunks.get((cx+i)+','+(cz+j));if(ch)ch.parked.forEach(add);}
  return _cars;}
export {_boxes,_cars,gatherBoxes,pushBoxes,obbLocal,obbDist,pushCarOBB,nearCars,oBoxMake,boxNear,pushOBox};

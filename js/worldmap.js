/* ---------- the big map (N, or click the round minimap) ---------- */
import {$,CH,FAR_Z,NEW_WORLD,OLD_WORLD,clamp} from './util.js';
import {nwOnMap} from './nwworld.js';
import {CITIES,ISLANDS,WORLD_CH,WORLD_CW,WRAP_X0,WRAP_Z0,countryRoad,isLand,roadLand} from './worldplan.js';
import {streetName} from './streets.js';
import {districtAt} from './world.js';
import {HOME} from './landmarks.js';
import {TERM_X} from './cruise.js';
import {roadOpen} from './parkway.js';
import {HW_DRAW} from './highway.js';
import {RIVERS} from './river.js';
import {CASTLE} from './castle.js';
import {mlOnMap} from './mainline.js';
import {GPT_SITE} from './terminus.js';
import {mtMapKey,mtOnMap} from './metro.js';
import {STOP_LANDMARKS} from './bus.js';
import {taxiBar,taxiMapClick,taxiMapMarkers,taxiMapView,taxiPicking} from './taxi.js';
import {DEPOTS} from './depots.js';
import {AIR,AIR_X,AIR_Z,REG_AIR} from './airport.js';
import {TER_HT,TER_W,terMapImage} from './terrain.js';
import {MPR} from './mountains.js';
import {player} from './player.js';
import {keys,started} from './input.js';
import {ferryOnMap,focus,homeSpot,nwMapLayer,v2OnMap} from './index.js';  // (files loaded later: index.js runs every module in order)
// A full-screen map of the whole world, drawn from the world plan (not from the loaded blocks), so it shows places
// you haven't been to yet: the islands and the sea, cities and towns, the roads (every street when you zoom in),
// highways, railways and stations, airports, landmarks and where you are. North is up. Drag to move, scroll (or
// pinch, or + / -) to zoom, the target button to come back to you. The map itself is drawn into a base canvas only
// when the view changes; the markers on top (you, your car) are redrawn a few times a second.
const BM={open:false,x:0,z:0,s:0.15,dirty:true,base:null,dpr:1,last:0};  // view middle (world m), scale (px per m)
const BM_COL={estate:'#cfe2b0',castle:'#a9c98a',sea:'#3b7fae',land:'#b5d496',city:'#d9d1c1',town:'#e2dac9',downtown:'#c8bba6',residential:'#bcd59f',industrial:'#a7a9ad',park:'#8fc47a',
  oldtown:'#e3c29b',airport:'#9cc785',yard:'#b0a99c',road:'#5d616b',street:'#8a8e96',hwy:'#3f434c',rail:'#6b4f8a',text:'#14171f'};
function showBigMap(on){
  BM.open=on;$('bigmap').classList.toggle('hidden',!on);if(NEW_WORLD)for(const e of document.querySelectorAll('.bmkey .oldkey'))e.style.display='none';  // (the new world has no old cities, highways or railways yet)
  for(const k in keys)keys[k]=false;
  if(on){if(document.pointerLockElement)document.exitPointerLock();const F=focus();BM.x=F.x;BM.z=F.z;BM.dirty=true;sizeBigMap();if(player.taxi)taxiMapView();drawBigMap();}
  taxiBar();}  // (in a taxi: pick where to go, js/taxi.js)
function sizeBigMap(){const c=$('bigmapC'),d=Math.min(2,devicePixelRatio||1),w=Math.round(c.clientWidth*d),h=Math.round(c.clientHeight*d);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;BM.dirty=true;}BM.dpr=d;}
// world -> canvas pixels
const bmX=x=>(x-BM.x)*BM.s*BM.dpr+$('bigmapC').width/2,bmZ=z=>(z-BM.z)*BM.s*BM.dpr+$('bigmapC').height/2;
const _bmStreet=new Map(),_bmDist=new Map();
function bmStreetOpen(nx,nz,dx,dz){const key=(nx*4096+nz)*4+(dx?0:1)+(dx+dz>0?0:2);let v=_bmStreet.get(key);
  if(v===undefined){v=roadLand([nx,nz],[dx,dz])&&roadOpen([nx,nz],[dx,dz]);_bmStreet.set(key,v);}return v;}
const _bmName=new Map();  // (a street piece's name, or null: js/streets.js)
function bmStreetName(nx,nz,ax){const key=(nx*4096+nz)*2+(ax==='x'?0:1);let v=_bmName.get(key);
  if(v===undefined){v=bmStreetOpen(nx,nz,ax==='x'?1:0,ax==='x'?0:1)?streetName(nx,nz,ax):null;_bmName.set(key,v);}return v;}
function bmDistrict(cx,cz){const key=cx*4096+cz;let v=_bmDist.get(key);if(v===undefined){v=districtAt(cx,cz);_bmDist.set(key,v);}return v;}
function drawBigMap(){
  const c=$('bigmapC'),W=c.width,H=c.height;if(!BM.base||BM.base.width!==W||BM.base.height!==H){BM.base=document.createElement('canvas');BM.base.width=W;BM.base.height=H;BM.dirty=true;}
  if(BM.dirty){BM.dirty=false;drawBigBase(BM.base.getContext('2d'),W,H);}
  const g=c.getContext('2d');g.drawImage(BM.base,0,0);drawBigMarkers(g);}
function drawBigBase(g,W,H){
  const d=BM.dpr,s=BM.s*d,X0=BM.x-W/2/s,X1=BM.x+W/2/s,Z0=BM.z-H/2/s,Z1=BM.z+H/2/s,WW=WORLD_CW*CH,WH=WORLD_CH*CH;
  g.fillStyle=BM_COL.sea;g.fillRect(0,0,W,H);
  // the world repeats: draw each copy that's in view
  const copies=[];for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const ox=i*WW,oz=j*WH,x0=WRAP_X0*CH+ox,z0=WRAP_Z0*CH+oz;
    if(x0<X1&&x0+WW>X0&&z0<Z1&&z0+WH>Z0)copies.push([ox,oz]);}
  const rect=(r,ox,oz,col)=>{g.fillStyle=col;g.fillRect(bmX(r[0]*CH+ox),bmZ(r[1]*CH+oz),(r[2]-r[0]+1)*CH*s,(r[3]-r[1]+1)*CH*s);};
  for(const [ox,oz] of copies){
    for(const I of ISLANDS){for(const r of I.land)rect(r,ox,oz,BM_COL.land);for(const r of I.cut)rect(r,ox,oz,BM_COL.sea);}
    nwOnMap(g,ox,oz,s);  // the new world's land from its arrays (js/nwworld.js: a debug view)
    v2OnMap(g,ox,oz);  // the new island's outline (js/v2.js)
    ferryOnMap(g,ox,oz);  // the Sunset Cay ferry's route (js/ferry.js)
    nwMapLayer(g,ox,oz,s);  // the new world's lakes, rivers and names (js/nwmap.js)
    if(NEW_WORLD)continue;  // (everything below is the old world's: js/util.js)
    {const T=terMapImage();if(T){g.imageSmoothingEnabled=true;g.drawImage(T,bmX(WRAP_X0*CH+ox),bmZ(WRAP_Z0*CH+oz),TER_W*CH*s,TER_HT*CH*s);}}  // the hills, shaded (js/terrain.js)
    // cities and towns: one colour from afar; nearer, each block in its district's colour
    const fine=s*CH>=5;
    for(const C of CITIES)for(const r of C.rects){
      if(!fine){rect(r,ox,oz,C.town?BM_COL.town:BM_COL.city);continue;}
      for(let cx=Math.max(r[0],Math.floor((X0-ox)/CH));cx<=Math.min(r[2],Math.floor((X1-ox)/CH));cx++)
        for(let cz=Math.max(r[1],Math.floor((Z0-oz)/CH));cz<=Math.min(r[3],Math.floor((Z1-oz)/CH));cz++){
          const t=bmDistrict(cx,cz);g.fillStyle=BM_COL[t]||(C.town?BM_COL.town:BM_COL.city);g.fillRect(bmX(cx*CH+ox),bmZ(cz*CH+oz),CH*s+0.5,CH*s+0.5);}}
    rect([GPT_SITE.x0,GPT_SITE.z0,GPT_SITE.x0+GPT_SITE.w-1,GPT_SITE.z0+GPT_SITE.h-1],ox,oz,BM_COL.yard);  // Grand Pocket Terminus (js/terminus.js)
    for(const A of [AIR,...REG_AIR])rect([A.x0,A.z0,A.x0+A.w-1,A.z0+A.h-1],ox,oz,BM_COL.airport);
    // rivers (js/river.js), with their names once there's room
    g.strokeStyle=BM_COL.sea;g.lineCap='round';g.lineJoin='round';
    for(const R of RIVERS){g.lineWidth=Math.max(1.5*d,(R.w[0]+R.w[1])*s);g.beginPath();R.C.forEach(([x,z],i)=>{if(i%4&&i<R.C.length-1)return;i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));});g.stroke();}
    // streets: every one when near; from afar only the country roads and highways stand out
    const nx0=Math.floor((X0-ox)/CH),nx1=Math.ceil((X1-ox)/CH),nz0=Math.floor((Z0-oz)/CH),nz1=Math.ceil((Z1-oz)/CH);
    if((nx1-nx0)*(nz1-nz0)<60000){g.lineCap='butt';
      for(const near of [false,true]){if(near&&s*CH<10)continue;
        g.strokeStyle=near?BM_COL.street:BM_COL.road;g.lineWidth=Math.max(1,(near?7:9)*s);g.beginPath();
        for(let nx=nx0;nx<=nx1;nx++)for(let nz=nz0;nz<=nz1;nz++)for(const [dx,dz] of [[1,0],[0,1]]){
          if(!bmStreetOpen(nx,nz,dx,dz))continue;const cty=countryRoad([nx,nz],[dx,dz])||!isLand(nx-(dz?1:0),nz-(dx?1:0))||!isLand(nx,nz);  // (country and coast roads look like main roads)
          if(near===cty)continue;g.moveTo(bmX(nx*CH+ox),bmZ(nz*CH+oz));g.lineTo(bmX((nx+dx)*CH+ox),bmZ((nz+dz)*CH+oz));}
        g.stroke();}}
    // highways
    g.strokeStyle=BM_COL.hwy;g.lineJoin='round';
    for(const L of HW_DRAW){g.lineWidth=Math.max(L.w>10?2.5:1.2,L.w*s);g.beginPath();L.pts.forEach(([x,z],i)=>i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz)));g.stroke();}  // (highways and slip roads)
    if(MPR.pts.length){g.lineWidth=Math.max(1.4*d,8*s);g.beginPath();MPR.pts.forEach(([x,z],i)=>i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz)));g.stroke();}  // the pass road over the mountains (js/mountains.js)
    // the intercity main lines (js/mainline.js)
    mlOnMap(g,s,d,ox,oz);
    // the city streets' names, close up (js/streets.js): along each street, every few blocks so they don't crowd
    if(s*CH>=56*d&&(nx1-nx0)*(nz1-nz0)<6000){g.font=`600 ${10*d}px Rubik,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=3*d;
      for(let nx=nx0;nx<=nx1;nx++)for(let nz=nz0;nz<=nz1;nz++)for(const ax of ['x','z']){const t=bmStreetName(nx,nz,ax);if(!t)continue;
        const step=Math.ceil((g.measureText(t).width+16*d)/(CH*s)),i=ax==='x'?nx:nz;if((i%step+step)%step)continue;
        g.save();g.translate(bmX((nx+(ax==='x'?0.5:0))*CH+ox),bmZ((nz+(ax==='z'?0.5:0))*CH+oz));if(ax==='z')g.rotate(-Math.PI/2);
        g.strokeStyle='rgba(255,255,255,.88)';g.strokeText(t,0,0);g.fillStyle='#2a2e36';g.fillText(t,0,0);g.restore();}}
    // labels: islands from far away, then cities and towns, then landmarks up close
    if(s*CH<4*d)for(const I of ISLANDS)bmLabel(g,I.name,bmX((I.label[0]+0.5)*CH+ox),bmZ((I.label[1]+0.5)*CH+oz),16,'800','rgba(20,23,31,.6)');  // (from afar, out in its countryside)
    for(const C of CITIES){const r=C.rects[0],px=bmX((r[0]+r[2]+1)/2*CH+ox),pz=bmZ((r[1]+r[3]+1)/2*CH+oz);
      if(C.town&&s*CH<1.6*d)continue;bmLabel(g,C.name,px,pz,C.town?13:18,C.town?'700':'800',BM_COL.text);}
    if(s*CH>=3*d)for(const R of RIVERS){const [x,z]=R.C[R.C.length>>1];bmLabel(g,R.name,bmX(x+ox)+10*d,bmZ(z+oz),11,'italic 600','#2b5f86','left');}
    if(s*CH>=14*d){const lm=STOP_LANDMARKS.filter(l=>l[2]!=='Seafront'&&l[2]!=='Grand Pocket Terminus').concat([[AIR_X+260,AIR_Z,'Pocket City Airport'],...REG_AIR.map(A=>[...A.T(860,4200),A.name]),[TERM_X,FAR_Z-30,'Cruise Terminal'],[CASTLE.keep[0],CASTLE.keep[1],CASTLE.name],...DEPOTS.map(D=>[D.x,D.z,D.name])]);  // (the bus depots: js/depots.js)
      for(const [x,z,name] of lm){const px=bmX(x+ox),pz=bmZ(z+oz);g.fillStyle='#ff7a45';g.beginPath();g.arc(px,pz,3.2*d,0,7);g.fill();bmLabel(g,name,px,pz+13*d,11,'600','#5a2a14');}}
    mtOnMap(g,s,d,ox,oz);  // the metro (js/metro.js), over everything else
  }
  // a scale bar
  const units=[100,200,500,1000,2000,5000,10000],len=units.find(u=>u*s>=90*d)||10000,bx=16*d,by=H-18*d;
  g.fillStyle='rgba(255,246,234,.85)';g.fillRect(bx-6*d,by-20*d,len*s+12*d,28*d);g.fillStyle=BM_COL.text;g.fillRect(bx,by,len*s,3*d);
  g.font=`700 ${11*d}px Rubik,sans-serif`;g.textAlign='left';g.fillText(len>=1000?len/1000+' km':len+' m',bx,by-6*d);
  mtMapKey(g);
}
function bmLabel(g,t,x,y,size,weight,col,align='center'){const d=BM.dpr;g.font=`${weight} ${size*d}px Rubik,sans-serif`;g.textAlign=align;g.textBaseline='middle';
  g.lineWidth=3*d;g.strokeStyle='rgba(255,246,234,.9)';g.lineJoin='round';g.strokeText(t,x,y);g.fillStyle=col;g.fillText(t,x,y);}
// you (an arrow pointing the way you face, or your car's way), home, and your car if it's somewhere else
function drawBigMarkers(g){
  const d=BM.dpr,F=focus(),pin=(x,z,col,r)=>{g.fillStyle=col;g.strokeStyle='#fff';g.lineWidth=2*d;g.beginPath();g.arc(bmX(x),bmZ(z),r*d,0,7);g.fill();g.stroke();};
  if(OLD_WORLD)pin(HOME.door[0],HOME.door[1],'#3f6fd9',5);if(homeSpot())pin(homeSpot()[0],homeSpot()[1],'#3f6fd9',5);  // (both homes: your flat, your house on Coral Key)
  taxiMapMarkers(g);  // (the city's edge and the destination while you pick a taxi ride; your called cab: js/taxi.js)
  const mc=player.myCar;if(mc&&mc!==player.car&&mc.obj.parent)pin(mc.obj.position.x,mc.obj.position.z,'#19b3a6',4.5);
  const h=player.car?player.car.h:player.h,px=bmX(F.x),pz=bmZ(F.z),t=performance.now()/1000;
  g.strokeStyle='rgba(255,122,69,.6)';g.lineWidth=2*d;g.beginPath();g.arc(px,pz,(10+6*(t%1.2))*d,0,7);g.stroke();
  g.save();g.translate(px,pz);g.rotate(-h);g.fillStyle='#ff7a45';g.strokeStyle='#fff';g.lineWidth=2*d;
  g.beginPath();g.moveTo(0,-10*d);g.lineTo(7*d,8*d);g.lineTo(0,4*d);g.lineTo(-7*d,8*d);g.closePath();g.fill();g.stroke();g.restore();}
function zoomBigMap(f,sx,sy){const c=$('bigmapC'),d=BM.dpr,ns=clamp(BM.s*f,c.clientWidth/(WORLD_CW*CH)*0.9,1.5);  // (out to about the whole world, no further)
  if(sx!==undefined){const wx=BM.x+(sx*d-c.width/2)/(BM.s*d),wz=BM.z+(sy*d-c.height/2)/(BM.s*d);BM.x=wx-(sx*d-c.width/2)/(ns*d);BM.z=wz-(sy*d-c.height/2)/(ns*d);}
  BM.s=ns;BM.dirty=true;}
function updateBigMap(){if(!BM.open)return;const now=performance.now();if(!BM.dirty&&now-BM.last<120)return;BM.last=now;sizeBigMap();drawBigMap();}
{const c=$('bigmapC'),pts=new Map();let pinch=0;
  let tap=null;  // (a click or tap that doesn't drag: in a taxi, that picks where to go)
  c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);tap=pts.size===1?[e.clientX,e.clientY]:null;});
  c.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;
    if(pts.size===1){BM.x-=(e.clientX-p[0])/BM.s;BM.z-=(e.clientY-p[1])/BM.s;BM.dirty=true;}
    pts.set(e.pointerId,[e.clientX,e.clientY]);if(tap&&Math.hypot(e.clientX-tap[0],e.clientY-tap[1])>6)tap=null;
    if(pts.size===2){const [a,b]=[...pts.values()],dd=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoomBigMap(dd/pinch,(a[0]+b[0])/2,(a[1]+b[1])/2);pinch=dd;}});
  const up=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=0;
    if(e.type==='pointerup'&&tap&&!pts.size&&taxiPicking()){const d=BM.dpr;taxiMapClick(BM.x+(tap[0]*d-c.width/2)/(BM.s*d),BM.z+(tap[1]*d-c.height/2)/(BM.s*d));BM.last=0;}tap=null;};
  c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
  c.addEventListener('wheel',e=>{e.preventDefault();zoomBigMap(Math.exp(-e.deltaY*0.0015),e.clientX,e.clientY);},{passive:false});
  $('bmIn').addEventListener('click',()=>zoomBigMap(1.6));$('bmOut').addEventListener('click',()=>zoomBigMap(1/1.6));
  $('bmMe').addEventListener('click',()=>{const F=focus();BM.x=F.x;BM.z=F.z;BM.dirty=true;});
  $('bmClose').addEventListener('click',()=>showBigMap(false));
  $('map').addEventListener('click',()=>{if(started)showBigMap(true);});
  addEventListener('resize',()=>{if(BM.open)BM.dirty=true;});}
export {BM,BM_COL,showBigMap,sizeBigMap,bmX,bmZ,_bmStreet,_bmDist,bmStreetOpen,_bmName,bmStreetName,bmDistrict,
  drawBigMap,drawBigBase,bmLabel,drawBigMarkers,zoomBigMap,updateBigMap};

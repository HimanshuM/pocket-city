import * as THREE from 'three';
import {carMat} from './textures.js';
import {detailed} from './visuals.js';
import {doorFinish} from './carcontours.js';
import {doorPanel} from './cabindetail.js';
import {GB} from './geometry.js';
import {carGlassMat,carSideAt,secAt} from './carparts.js';
import {GLASS,TRIM,carBar,carGloss,paintGloss,facet,v3} from './cars.js';
/* ---------- doors that open (the car you or someone else is getting into or out of) ----------
   A car's doors are only shut lines painted on its body, so a door that opens is made the first time a car of that type
   and colour needs one (carDoors: the type built again with B.wantDoors, so carParts hands its doors' measures to
   carDoorParts): for each door (each side, each pair of shut lines in p.doors) a panel following the body's own surface
   (carSideAt) between its shut lines, from the sill to the belt, with its edges, an inner trim and the handle, and its
   share of the side window (clipped from the glass's pane, B._glass); built round its hinge (the front edge), so it
   swings about its own origin. And the opening it leaves (the well): the jambs and sill in the body's colour, a dark
   floor, far wall, front and back, so you see into the cabin, not through the car.
   While a door is open (setDoor; c.dr: its meshes on the rig), the car's body and glass wear materials of their own
   (doorCutMat: carMat's and carGlassMat's shaders leaving out what lies in the door's box, from vCabP, and the flat
   faces over it on its half of the car, the cabin's tray and the shoulder, else a shelf crossed the opening) so the real
   door isn't drawn under the swinging one. Only on the open model (within CAR_IN of the camera: c.gm showing); further away
   the door stays shut. No draw calls otherwise; three while one is open. */
const DOOR_A=1.15,DOOR_IN=0x2a2422,DOOR_GEO=new Map();
const doorGloss=col=>c=>c===col?paintGloss:c===GLASS?0.85:0.06;
function carDoorParts(B,col,D,ys,yb,p,T){const G=B._glass,out=[];if(D.length<2)return out;
  for(const sx of [-1,1])for(let i=0;i+1<D.length;i++){const zA=D[i]+0.006,zB=D[i+1]-0.006,NZ=7,NY=6,yt=yb-0.006,P=[];let minW=9;
    for(let j=0;j<=NZ;j++){const z=zA+(zB-zA)*j/NZ,y0=ys(z)+0.004,row=[];
      for(let k=0;k<=NY;k++){const y=y0+(yt-y0)*k/NY,q=carSideAt(B,sx,z,y,0.003);if(!q){row.length=0;break;}row.push(q);minW=Math.min(minW,Math.abs(q.p[0]));}
      if(row.length)P.push(row);}
    if(P.length<NZ+1)continue;
    const yBot=Math.max(ys(zA),ys(zB)),xin=sx*(minW-0.075),mid=P[0][NY>>1].p,hx=mid[0],hz=zA;
    const Dg=new GB(),Gl=new GB(),W=new GB();Dg.glossOf=Gl.glossOf=W.glossOf=doorGloss(col);
    const inner=q=>[xin,q.p[1],q.p[2]];
    for(let j=0;j<NZ;j++)for(let k=0;k<NY;k++){const a=P[j][k],b=P[j+1][k],c=P[j+1][k+1],d=P[j][k+1],n=v3.norm(v3.add(v3.add(a.n,b.n),v3.add(c.n,d.n)));
      facet(Dg,[a.p,b.p,c.p,d.p],col,n);facet(Dg,[inner(a),inner(b),inner(c),inner(d)],DOOR_IN,[-sx,0,0]);}  // the skin, and the trim inside
    for(let k=0;k<NY;k++){for(const [j,dz] of [[0,-1],[NZ,1]]){const a=P[j][k],d=P[j][k+1];facet(Dg,[a.p,d.p,inner(d),inner(a)],col,[0,0,dz]);}}  // its front and back edges
    for(let j=0;j<NZ;j++){const a=P[j][0],b=P[j+1][0],c=P[j][NY],d=P[j+1][NY];facet(Dg,[a.p,b.p,inner(b),inner(a)],col,[0,-1,0]);facet(Dg,[c.p,d.p,inner(d),inner(c)],col,[0,1,0]);}  // bottom, top
    if(detailed('vehicles'))doorFinish(B,Dg,sx,T,p,yb,col,i);
    else{const a=carSideAt(B,sx,zB-0.29,yb-0.1,0),b=carSideAt(B,sx,zB-0.11,yb-0.1,0);if(a&&b)carBar(Dg,a.p,b.p,a.n,0.038,0.04,TRIM);}  // the handle
    // Inner door card, padded armrest and a recessed grab handle.
    // Keep the hand target in hinge space so it turns with the paint.
    const length=zB-zA,midZ=zA+length*.48,h=yb-yBot;
    const padY=yBot+h*.59,padX=xin-sx*.037;
    const grabX=xin-sx*.089,grabY=padY+.048;
    if(detailed('player')||detailed('npc')||detailed('vehicles')){
      Dg.box(xin-sx*.009,yBot+h*.11,midZ,.022,h*.74,length*.83,0x423936);
      doorPanel(Dg,sx,xin-sx*.021,yBot+h*.11,midZ,h*.74,length*.83);
      Dg.box(padX,padY-.055,midZ,.081,.055,length*.62,0x211e20);
      const span=Math.min(.115,length*.16);
      for(const sign of [-1,1])Dg.box(grabX+sx*.025,padY,midZ+sign*span,.077,.056,.024,0x181719);
      Dg.box(grabX,grabY-.016,midZ,.033,.032,2*span+.025,0x938981);
    }
    const grab=[grabX-hx,midZ-hz,grabY];
    // its share of the side window: the pane (belt F-R at yb, wb out; roof TF-TR at yr, wr out) clipped to the door's z
    if(G){const {zf,zr,rf,rr,yr,wr}=G.g,wb=G.wb;let poly=[[sx*wb,yb,zf],[sx*wb,yb,zr],[sx*wr,yr,rr],[sx*wr,yr,rf]];
      const clip=(pl,keep)=>{const o=[];for(let k=0;k<pl.length;k++){const A=pl[k],C=pl[(k+1)%pl.length],ka=keep(A),kc=keep(C);if(ka>=0)o.push(A);
        if((ka>=0)!==(kc>=0)){const t=ka/(ka-kc);o.push([A[0]+(C[0]-A[0])*t,A[1]+(C[1]-A[1])*t,A[2]+(C[2]-A[2])*t]);}}return o;};
      poly=clip(clip(poly,q=>q[2]-zA),q=>zB-0.02-q[2]);
      for(let k=1;k+1<poly.length;k++)facet(Gl,[poly[0],poly[k],poly[k+1]],GLASS,[sx,0,0]);
      // a thin dark frame round it (not along the belt), so the window reads on the open door
      const cx=poly.reduce((t,q)=>t+q[1],0)/poly.length,cz=poly.reduce((t,q)=>t+q[2],0)/poly.length;
      for(let k=0;k<poly.length;k++){const A=poly[k],C=poly[(k+1)%poly.length];if(Math.abs(A[1]-yb)<0.01&&Math.abs(C[1]-yb)<0.01)continue;
        const inw=q=>{const dy=cx-q[1],dz=cz-q[2],l=Math.hypot(dy,dz)||1;return [q[0]+sx*0.004,q[1]+dy/l*0.03,q[2]+dz/l*0.03];},o=q=>[q[0]+sx*0.004,q[1],q[2]];
        facet(Dg,[o(A),o(C),inw(C),inw(A)],TRIM,[sx,0,0]);facet(Dg,[o(A),o(C),inw(C),inw(A)],TRIM,[-sx,0,0]);}}
    // the opening: jambs and sill in the body's colour, then a dark box inside it
    const top=Math.max(...[0,0.5,1].map(t=>secAt(B,zA+(zB-zA)*t)[1])),ceil=Math.min(yb,top)-0.012,ox=-xin;
    for(let k=0;k<NY;k++)for(const [j,z,dz] of [[0,zA,1],[NZ,zB,-1]]){const a=P[j][k].p,d=P[j][k+1].p;facet(W,[[a[0],a[1],z],[d[0],d[1],z],[xin,d[1],z],[xin,a[1],z]],col,[0,0,dz]);}
    for(let j=0;j<NZ;j++){const a=P[j][0].p,b=P[j+1][0].p;facet(W,[[a[0],yBot,a[2]],[b[0],yBot,b[2]],[xin,yBot,b[2]],[xin,yBot,a[2]]],col,[0,1,0]);}
    const fy=yBot-0.02;
    facet(W,[[xin,fy,zA],[ox,fy,zA],[ox,fy,zB],[xin,fy,zB]],DOOR_IN,[0,1,0]);  // floor
    facet(W,[[ox,fy,zA],[ox,ceil,zA],[ox,ceil,zB],[ox,fy,zB]],DOOR_IN,[sx,0,0]);  // the far side
    facet(W,[[xin,fy,zA],[ox,fy,zA],[ox,ceil,zA],[xin,ceil,zA]],DOOR_IN,[0,0,1]);facet(W,[[xin,fy,zB],[ox,fy,zB],[ox,ceil,zB],[xin,ceil,zB]],DOOR_IN,[0,0,-1]);
    const dg=Dg.build(),gg=Gl.build();for(const g of [dg,gg])g.translate(-hx,0,-hz);
    const hd=carSideAt(B,sx,zB-0.2,yb-0.1,0);
    out.push({sx,i,zA,zB,hx,hz,yBot,yb,minW,grab,geo:[dg,gg,W.build()],hand:hd?[hd.p[0]-hx,hd.p[2]-hz]:[0,zB-zA-0.2],
      cutB:[zA-0.004,zB+0.004,yBot-0.02,top+0.03,minW-0.06],cutT:[zA-0.004,zB+0.004,yb-0.04,top+0.04,0.05],cutG:G?[zA,zB,yb-0.02,G.g.yr+0.02,Math.min(G.wb,G.g.wr)-0.1]:null});}
  return out;}
// a car's doors (built once per type and colour), and the one for side sx, the front (or the back: rear)
function carDoors(c){const key=c.type+'|'+c.col;let d=DOOR_GEO.get(key);if(d)return d;
  const B=new GB(),L=new GB();B.glossOf=carGloss;B.wantDoors=true;try{c.T.build(B,L,c.col);}catch(e){}d=B._doors||[];DOOR_GEO.set(key,d);return d;}
function doorFor(c,sx,rear){if(c.T.bike||c.type==='bus')return null;const ds=carDoors(c).filter(d=>d.sx===sx);return (rear?ds[1]:null)||ds[0]||null;}
// the body's and glass's own materials while a door is open: carMat's shader leaving out the door's box
function doorCutMat(base,key,glass){const u={dcZ:{value:new THREE.Vector4()},dcX:{value:new THREE.Vector3()},dcZ2:{value:new THREE.Vector4()},dcX2:{value:new THREE.Vector3(0,9,9)}};
  const m=new THREE.MeshLambertMaterial({vertexColors:true,transparent:!!glass,depthWrite:!glass});
  m.onBeforeCompile=(sh,r)=>{base.onBeforeCompile(sh,r);Object.assign(sh.uniforms,u);
    sh.vertexShader=sh.vertexShader.replace('void main() {','varying vec3 vDcN;\nvoid main() {\n  vDcN=normal;');
    sh.fragmentShader=sh.fragmentShader.replace('void main() {','uniform vec4 dcZ,dcZ2;uniform vec3 dcX,dcX2;varying vec3 vDcN;\nvoid main() {\n  if(vCabP.x*dcX.x>dcX.y&&vCabP.z>dcZ.x&&vCabP.z<dcZ.y&&vCabP.y>dcZ.z&&vCabP.y<dcZ.w&&abs(vDcN.x)>dcX.z)discard;\n  if(vCabP.x*dcX2.x>dcX2.y&&vCabP.z>dcZ2.x&&vCabP.z<dcZ2.y&&vCabP.y>dcZ2.z&&vCabP.y<dcZ2.w&&abs(vDcN.y)>dcX2.z)discard;');};
  const k=base.customProgramCacheKey?base.customProgramCacheKey():'';m.customProgramCacheKey=()=>k+key;m.userData.dc=u;return m;}
// door D of car c open at angle a (0: shut, and its parts put away)
function setDoor(c,D,a){const on=!!D&&a>0.001&&c.gm&&c.gm.visible,body=c.rig.children[0];
  if(!on){if(c.dr){c.rig.remove(c.dr.g);c.dr=null;}if(c.dcOn){c.dcOn=false;if(body.material===c.dcM)body.material=carMat;if(c.gm)c.gm.material=carGlassMat();}return;}
  if(!c.dcM){c.dcM=doorCutMat(carMat,'dcB');c.dcG=doorCutMat(carGlassMat(),'dcG',true);}
  if(!c.dr||c.dr.D!==D){if(c.dr)c.rig.remove(c.dr.g);
    const g=new THREE.Group(),p=new THREE.Group(),paint=new THREE.Mesh(D.geo[0],carMat),glass=new THREE.Mesh(D.geo[1],carGlassMat()),well=new THREE.Mesh(D.geo[2],carMat);
    paint.castShadow=true;paint.receiveShadow=true;well.receiveShadow=true;glass.renderOrder=2;p.position.set(D.hx,0,D.hz);p.add(paint,glass);g.add(p,well);c.rig.add(g);c.dr={D,g,p};
    const b=c.dcM.userData.dc,q=c.dcG.userData.dc,[z0,z1,y0,y1,xi]=D.cutB;b.dcZ.value.set(z0,z1,y0,y1);b.dcX.value.set(D.sx,detailed('vehicles')||detailed('npc') ? .625 : xi,-1);{const [t0,t1,u0,u1,xt]=D.cutT;b.dcZ2.value.set(t0,t1,u0,u1);b.dcX2.value.set(D.sx,xt,0.6);}  // (and the flat faces over it: the tray, the shoulder)
    if(D.cutG){const [g0,g1,h0,h1,xg]=D.cutG;q.dcZ.value.set(g0,g1,h0,h1);q.dcX.value.set(D.sx,xg,0.5);}else q.dcX.value.set(0,0,9);}
  c.dr.p.rotation.y=D.sx*a;c.dcOn=true;body.material=c.dcM;c.gm.material=c.dcG;}
// where door D's handle is (car frame x, z) at angle a
function doorHandle(D,a,inside=false){const [x,z]=inside?D.grab:D.hand,f=D.sx*a,cs=Math.cos(f),sn=Math.sin(f);return [D.hx+x*cs+z*sn,D.hz-x*sn+z*cs];}
export {DOOR_A,DOOR_IN,DOOR_GEO,doorGloss,carDoorParts,carDoors,doorFor,doorCutMat,setDoor,doorHandle};

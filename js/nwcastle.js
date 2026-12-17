/* ---------- new world cities: Rivermeet Castle ---------- */
import {clamp,rng,shade} from './util.js';
import {bakePerson} from './cruise.js';
import {TK_Y} from './townkit.js';
import {nwWaterAt} from './nwwater.js';
import {nwH} from './nwland.js';
import {nrdNear} from './nwroads.js';
import {nxwQ} from './nwxway.js';
import {npkGH} from './nwpark.js';
/* Step P4 of docs/new-world-build.md, part 3 (2026-12-17): a city's castle on the ground its plan keeps for it (the grower's
   sites: js/nwstreets.js P.sites, a circle; for Kingsford, Rivermeet Castle by the rivers' mouths). Laid out at the end of
   the city's job (ncsLayout, before the plots: ncsPlots puts its pieces into their list, so js/nwtown.js builds them):
   - the biggest rectangle (in a frame facing the city: v toward it) that fits on the kept ground with its banks, clear of
     the river's valley, water and roads (NCS_SIZES, centres within 60 m of the site's);
   - the ground levelled to one height inside it (ncsLevel, in nwH: js/nwland.js), banked back over NCS_BANK all round;
   - a curtain wall (wall-walk at NCS_H, battlements outside, a parapet inside), towers at the corners and half way along
     the sides (their tops level with the wall-walk, a turret in the middle), a gatehouse on the city's side; two flights
     up inside the gate; walked on through ncsFloor (in nwGround);
   - inside: the keep with corner turrets, a great hall, a chapel with a belfry, barracks, a well, gravel paths; guards at
     the gate; and a gravel drive from the gate down to the nearest road.
   Every piece is a plot (kind 'castle', part: what it is) in the castle's frame at its own middle, drawn by ncsDraw. */
const NCS_BANK=16,NCS_H=10,NCS_T=3.2,NCS_TW=12,NCS_STONE=0xa79d8c,NCS_DARK=0x8a8070,NCS_ROOF=0x4b5058;
const NCS_SIZES=[[100,90],[90,80],[80,72],[70,62],[60,55],[50,45]];
const NCS={list:[]};
const NCS_SITE=4;  // (the grower's raster: kept ground, js/nwstreets.js)

// castle-frame (u, v) <-> world for castle Q (v toward the city; Q.nx, Q.nz away from it)
const ncsW=(Q,u,v)=>[Q.x+u*-Q.nz+v*-Q.nx,Q.z+u*Q.nx+v*-Q.nz];
const ncsL=(Q,x,z)=>{const dx=x-Q.x,dz=z-Q.z;return [dx*-Q.nz+dz*Q.nx,dx*-Q.nx+dz*-Q.nz];};

function* ncsLayout(C){NCS.list=NCS.list.filter(Q=>Q.city!==C.name);const G=C.G.raster,P=C.G.plan;
  for(const St of P.sites||[]){if(!/castle/i.test(St.name))continue;
    let dx=C.P.x-St.x,dz=C.P.z-St.z;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
    // (the biggest rectangle that fits: every point on it and its bank on the kept ground, dry, off the roads)
    let best=null;const ok=Q=>{for(let u=-Q.hu-NCS_BANK;u<=Q.hu+NCS_BANK+0.1;u+=8)for(let v=-Q.hv-NCS_BANK;v<=Q.hv+NCS_BANK+0.1;v+=8){const [x,z]=ncsW(Q,u,v),k=G.cell(x,z);
        if(k<0||G.bar[k]!==NCS_SITE&&G.bar[k]!==0)return false;if(nwWaterAt(x,z)!==null)return false;const q=nrdNear(x,z);if(q&&q.d<q.C.hw+6)return false;}return true;};
    for(const [hu,hv] of NCS_SIZES){for(let r=0;r<=60&&!best;r+=10)for(let a=0;a<6.28&&!best;a+=r?0.5:7){const Q={x:St.x+Math.cos(a)*r,z:St.z+Math.sin(a)*r,nx:-dx,nz:-dz,hu,hv};if(ok(Q))best=Q;}
      yield 'castle fit';if(best)break;}
    if(!best)continue;const Q=best;Q.city=C.name;Q.name=St.name;
    // (its level: the ground's average over it)
    {let s=0,n=0;for(let u=-Q.hu;u<=Q.hu;u+=10)for(let v=-Q.hv;v<=Q.hv;v+=10){const [x,z]=ncsW(Q,u,v);s+=nwH(x,z);n++;}Q.L=s/n;}
    Q.pieces=[];Q.floors=[];NCS.list.push(Q);ncsPlan(Q);yield 'castle';}}

// the ground levelled to the castle (last in nwH, js/nwland.js): its level inside, banked back to h over NCS_BANK
function ncsLevel(x,z,h){for(const Q of NCS.list){const dx=x-Q.x,dz=z-Q.z,R=Math.hypot(Q.hu,Q.hv)+NCS_BANK;if(dx*dx+dz*dz>R*R)continue;
    const [u,v]=ncsL(Q,x,z),e=Math.max(Math.abs(u)-Q.hu,Math.abs(v)-Q.hv);if(e<=0)return Q.L;if(e<NCS_BANK){const t=e/NCS_BANK,f=t*t*(3-2*t);return Q.L+(h-Q.L)*f;}}
  return h;}
// is (x, z) on a castle's platform? (wild trees keep off: js/nwplants.js)
function ncsIn(x,z,m=0){for(const Q of NCS.list){const [u,v]=ncsL(Q,x,z);if(Math.abs(u)<Q.hu+m&&Math.abs(v)<Q.hv+m)return true;}return false;}
// the walls' and towers' tops and the stairs (world y), for someone at most lim high: the highest within a step under lim
function ncsFloor(x,z,lim){let best=null;for(const Q of NCS.list){const dx=x-Q.x,dz=z-Q.z,R=Math.hypot(Q.hu,Q.hv)+20;if(dx*dx+dz*dz>R*R)continue;const [u,v]=ncsL(Q,x,z);
    for(const F of Q.floors){if(u<F.u0||u>F.u1||v<F.v0||v>F.v1)continue;let y;
      if(F.st){const t=F.ax==='u'?(u-F.a)/(F.b-F.a):(v-F.a)/(F.b-F.a);y=Q.L+F.y0+(F.y1-F.y0)*clamp(t,0,1);}else y=Q.L+F.y;
      if(y<=lim+0.01&&(best===null||y>best))best=y;}}
  return best;}

// the castle's pieces, in its frame (u across, v toward the city); each a plot at its own middle
function ncsPlan(Q){const {hu:HU,hv:HV}=Q,T=NCS_T,H=NCS_H,TW=NCS_TW,piece=(cu,cv,part)=>Q.pieces.push({cu,cv,part}),fl=(u0,v0,u1,v1,y)=>Q.floors.push({u0:Math.min(u0,u1),v0:Math.min(v0,v1),u1:Math.max(u0,u1),v1:Math.max(v0,v1),y});
  // (walls: in pieces of at most 40 m, between the towers; the gatehouse's gap on the city's side)
  const gw=7,GH=[-gw/2-5,gw/2+5];
  const run=(ax,a0,a1,c,out,skip)=>{const n=Math.max(1,Math.ceil((a1-a0)/40));for(let i=0;i<n;i++){const s0=a0+(a1-a0)*i/n,s1=a0+(a1-a0)*(i+1)/n;
      if(skip&&s1>skip[0]&&s0<skip[1]){if(skip[0]-s0>1)piece(...(ax==='u'?[(s0+skip[0])/2,c]:[c,(s0+skip[0])/2]),{k:'wall',ax,len:skip[0]-s0,out});if(s1-skip[1]>1)piece(...(ax==='u'?[(skip[1]+s1)/2,c]:[c,(skip[1]+s1)/2]),{k:'wall',ax,len:s1-skip[1],out});continue;}
      piece(...(ax==='u'?[(s0+s1)/2,c]:[c,(s0+s1)/2]),{k:'wall',ax,len:s1-s0,out});}
    ax==='u'?fl(a0,c-T/2,a1,c+T/2,H):fl(c-T/2,a0,c+T/2,a1,H);};
  const t2=TW/2;
  // the walls along u (the city's side +v, the far side -v), split by the mid towers
  for(const [c,out] of [[HV,1],[-HV,-1]]){run('u',-HU+t2,-t2,c,out,null);run('u',t2,HU-t2,c,out,null);}
  for(const [c,out] of [[HU,1],[-HU,-1]]){run('v',-HV+t2,-t2,c,out,null);run('v',t2,HV-t2,c,out,null);}
  // towers: corners and half way along each side (the city's side's middle is the gatehouse); their tops level with the wall-walk
  for(const [u,v] of [[-HU,-HV],[HU,-HV],[-HU,HV],[HU,HV],[0,-HV],[-HU,0],[HU,0]]){piece(u,v,{k:'tower',w:TW});fl(u-t2,v-t2,u+t2,v+t2,H);}
  piece(0,HV,{k:'gate',gw});
  // the stairs up inside the gate's wall, either side of the gatehouse (clear of its towers): along u, climbing away from the gate, a landing at the top
  {const vb=HV-T/2-1.7,run=H/0.6;for(const s of [-1,1]){const a=s*(gw/2+11),b=s*(gw/2+11+run);piece((a+b)/2,vb,{k:'stairs',a:a-(a+b)/2,b:b-(a+b)/2,y0:0,y1:H,w:3});
      Q.floors.push({st:true,ax:'u',a,b,u0:Math.min(a,b),u1:Math.max(a,b),v0:vb-1.5,v1:vb+1.5,y0:0,y1:H});
      fl(b,vb-1.5,b+s*3,vb+1.5,H);Q.gaps=(Q.gaps||[]).concat([[Math.min(b,b+s*3),Math.max(b,b+s*3)]]);}}
  // inside: the keep at the back, a great hall and a chapel either side of it, barracks along one side, a well, paths
  const kv=-HV*0.42;piece(0,kv,{k:'keep',w:Math.min(32,HU*0.55),d:Math.min(26,HV*0.5)});
  if(HU>=70){piece(-HU*0.56,-HV*0.5,{k:'hall'});piece(HU*0.58,-HV*0.52,{k:'chapel'});piece(-HU+14,HV*0.25,{k:'barracks',len:Math.min(50,HV*0.8)});}
  piece(HU*0.3,HV*0.2,{k:'well'});
  piece(0,(HV+kv)/2,{k:'path',len:HV-kv-12,w:5});
  // the guards at the gate (outside)
  piece(0,HV+t2+2.5,{k:'guards'});
  for(const P of Q.pieces){const [x,z]=ncsW(Q,P.cu,P.cv);Object.assign(P,{x,z});}}

// (from ncyJob, js/nwcity.js, after its other layouts) the drive from the gate down to the nearest road: pieces of it
function ncsDrive(Q){const [gx,gz]=ncsW(Q,0,Q.hv+NCS_TW/2),vx=-Q.nx,vz=-Q.nz;let hit=null;
  for(let s=0;s<180;s+=0.5){const x=gx+vx*s,z=gz+vz*s,q=nrdNear(x,z);if(q&&q.d<q.C.hw+(q.E.pv&&!q.N?q.E.pv[q.sg>0?1:0][q.i]:q.C.sh)+0.2){hit=s+(q.E.pv?1:0.3);break;}}
  if(hit===null)return;const n=Math.ceil(hit/8);for(let i=0;i<n;i++){const s0=hit*i/n,s1=hit*(i+1)/n,cv=Q.hv+NCS_TW/2+(s0+s1)/2;const P={cu:0,cv,part:{k:'drive',a:s0-(s0+s1)/2,b:s1-(s0+s1)/2,w:6}};[P.x,P.z]=ncsW(Q,0,cv);Q.pieces.push(P);}}
// (from ncbPlots, js/nwcityb.js) city C's castles' pieces into its plots, so they're built like the rest
function ncsPlots(C,T){for(const Q of NCS.list)if(Q.city===C.name){ncsDrive(Q);for(const p of Q.pieces)T.plots.push({x:p.x,z:p.z,ux:-Q.nz,uz:Q.nx,nx:Q.nx,nz:Q.nz,hu:0.05,dep:0.05,y:Q.L,bk:[0,0],bb:0,kind:'castle',part:p.part,cu:p.cu,cv:p.cv,Q,seed:Math.floor((p.cu*131+p.cv*71)|0)&0xffff});}}

// one piece, in the town kit's frame at its middle (u across, v toward the city, y up from the castle's level at TK_Y)
function ncsDraw(K,P,k){const {B,G}=K,Q=P.Q,q=P.part,S=NCS_STONE,D=NCS_DARK,y0=TK_Y,H=NCS_H,T=NCS_T,r=rng(P.seed+1);
  K.run(()=>{const Pb=K.P,box=(u,v,su,sv,y,h,col,wall)=>(wall?B:Pb).box(u,y,v,su,h,sv,col,wall);
    const merl=(ax,a0,a1,c,y)=>{for(let t=a0+0.6;t<a1-0.5;t+=2.2)ax==='u'?Pb.box(t,y,c,1.1,1.1,0.8,D):Pb.box(c,y,t,0.8,1.1,1.1,D);};
    if(q.k==='wall'){const L=q.len,o=q.out;
      if(q.ax==='u'){box(0,0,L,T,y0,H,S,'stone');K.sol(0,0,L/2,T/2,y0+H-0.4);merl('u',-L/2,L/2,o*(T/2-0.4),y0+H);K.sol(0,o*(T/2-0.4),L/2,0.4,y0+H+1.1,y0+H-0.6);
        // (the parapet inside, open where a flight of stairs arrives)
        const gaps=(Q.gaps||[]).map(([a,b])=>[a-P.cu,b-P.cu]).filter(([a,b])=>b>-L/2&&a<L/2&&Math.abs(P.cv-(Q.hv))<1);let a=-L/2;for(const [g0,g1] of gaps.concat([[L/2,L/2]]).sort((p,q)=>p[0]-q[0])){const e=Math.min(g0,L/2);if(e-a>0.2){Pb.box((a+e)/2,y0+H,-o*(T/2-0.2),e-a,1.0,0.4,D);K.sol((a+e)/2,-o*(T/2-0.2),(e-a)/2,0.2,y0+H+1.0,y0+H-0.6);}a=Math.max(a,g1);}}
      else{box(0,0,T,L,y0,H,S,'stone');K.sol(0,0,T/2,L/2,y0+H-0.4);merl('v',-L/2,L/2,o*(T/2-0.4),y0+H);K.sol(o*(T/2-0.4),0,0.4,L/2,y0+H+1.1,y0+H-0.6);
        Pb.box(-o*(T/2-0.2),y0+H,0,0.4,1.0,L,D);K.sol(-o*(T/2-0.2),0,0.2,L/2,y0+H+1.0,y0+H-0.6);}
      // (a torch bracket on the inside every other piece, lit at night)
      if(r()<0.5){const [lu,lv]=q.ax==='u'?[0,-o*(T/2+0.15)]:[-o*(T/2+0.15),0];Pb.box(lu,y0+3.2,lv,0.2,0.5,0.2,0x2b2b2b);G.box(lu,y0+3.7,lv,0.18,0.3,0.18,0xffb060);const [X,Z]=K.W(lu,lv);k.hlamps.push(k.ox+X,P.y+3.8,k.oz+Z,9,0.35);k.glows.push(k.ox+X,P.y+3.85,k.oz+Z,0.9,1,0.7,0.35);}
      return;}
    if(q.k==='tower'){const w=q.w,tw=w*0.45;box(0,0,w,w,y0-1,H+1,S,'stone');K.sol(0,0,w/2,w/2,y0+H-0.4);
      for(const s of [-1,1]){merl('u',-w/2,w/2,s*(w/2-0.4),y0+H);merl('v',-w/2+0.8,w/2-0.8,s*(w/2-0.4),y0+H);}
      // (the edge's battlements solid only at the corners: wall-walks come in at the sides' middles)
      for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])K.sol(a*(w/2-1.6),b*(w/2-1.6),1.2,1.2,y0+H+1.1,y0+H-0.6);
      box(0,0,tw,tw,y0+H,4.5,S,'stone');K.sol(0,0,tw/2,tw/2,y0+H+4.5,y0+H-0.5);Pb.cyl(0,y0+H+4.5,0,tw*0.78,3.2,NCS_ROOF,4,0.05);
      Pb.cyl(0,y0+H+7.6,0,0.04,1.6,0xd0d4da,4);Pb.box(0.45,y0+H+8.5,0,0.85,0.5,0.03,0xb52a24);return;}
    if(q.k==='gate'){const gw=q.gw,tw=NCS_TW,side=gw/2+5;
      for(const s of [-1,1]){box(s*side,0,10,tw,y0-1,H+4,S,'stone');K.sol(s*side,0,5,tw/2,y0+H+3.6);merl('u',s*side-5,s*side+5,tw/2-0.4,y0+H+4);merl('v',-tw/2+0.8,tw/2-0.8,s*(side+5-0.4),y0+H+4);}
      // (over the passage: a wall from 7 m up, the wall-walk across it, an arch's dark recess, the portcullis raised)
      box(0,0,gw,tw,y0+7,H-7,S,'stone');K.sol(0,0,gw/2,tw/2,y0+H-0.4,y0+7);merl('u',-gw/2,gw/2,tw/2-0.4,y0+H);
      for(const s of [-1,1])Pb.box(s*(gw/2+0.05),y0,0,0.1,7,tw,0x6a6458);Pb.box(0,y0,0,gw,0.06,tw+2,0x8f8471);
      for(const c of [-tw/2-0.02,tw/2+0.02])nxwQ(Pb,[[-gw/2,y0+7,c],[gw/2,y0+7,c],[gw/2,y0+7.5,c],[-gw/2,y0+7.5,c]],[0,0,Math.sign(c)],0x2a2620);
      for(let u=-gw/2+0.4;u<gw/2;u+=0.6)Pb.box(u,y0+6.2,tw/2-1,0.08,1.4,0.08,0x3a3a3a);
      // (lanterns either side of the way in)
      for(const s of [-1,1]){Pb.box(s*(gw/2+0.5),y0+4.5,tw/2+0.15,0.25,0.5,0.25,0x2b2b2b);G.box(s*(gw/2+0.5),y0+4.9,tw/2+0.15,0.22,0.35,0.22,0xffc070);const [X,Z]=K.W(s*(gw/2+0.5),tw/2+0.6);k.hlamps.push(k.ox+X,P.y+5,k.oz+Z,12,0.45);k.glows.push(k.ox+X,P.y+5.1,k.oz+Z,1.1,1,0.75,0.4);}
      return;}
    if(q.k==='stairs'){const {a,b,y0:s0,y1:s1,w}=q,n=Math.round((s1-s0)/0.2),L=Math.abs(b-a),dir=Math.sign(b-a);
      for(let i=0;i<n;i++){const u=a+dir*L*(i+0.5)/n,h=(s1-s0)*(i+1)/n;Pb.box(u,y0,0,L/n+0.02,h,w,i&1?D:shade(D,0.94));}
      Pb.box(b+dir*1.5,y0,0,3,s1,w,D);K.sol(b+dir*1.5,0,1.5,w/2,y0+s1-0.4);
      // (a low wall along its open side)
      Pb.box((a+b)/2,y0,-w/2-0.15,L,1,0.3,D);return;}
    if(q.k==='keep'){const w=q.w,d=q.d,kh=22,th=6;box(0,0,w,d,y0-1,kh+1,S,'stone');K.sol(0,0,w/2,d/2,y0+kh);
      for(const s of [-1,1]){merl('u',-w/2,w/2,s*(d/2-0.4),y0+kh);merl('v',-d/2,d/2,s*(w/2-0.4),y0+kh);}
      for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]]){box(a*(w/2-th/2+1),b*(d/2-th/2+1),th,th,y0,kh+5,S,'stone');K.sol(a*(w/2-th/2+1),b*(d/2-th/2+1),th/2,th/2,y0+kh+5);
        Pb.cyl(a*(w/2-th/2+1),y0+kh+5,b*(d/2-th/2+1),th*0.75,4,NCS_ROOF,4,0.05);}
      // (its door up a flight of steps on the city's side, shut; a banner)
      Pb.box(0,y0,d/2+2.2,5,1.6,4.4,D);Pb.box(0,y0+1.6,d/2+0.12,2.4,3.4,0.25,0x3a2a1c);Pb.box(0,y0+1.6+3.4,d/2+0.12,3.0,0.4,0.35,D);K.sol(0,d/2+2.2,2.5,2.2,y0+1.6);
      Pb.box(-6,y0+9,d/2+0.08,2.2,5,0.06,0x8a1e22);Pb.box(6,y0+9,d/2+0.08,2.2,5,0.06,0x8a1e22);
      Pb.cyl(0,y0+kh,0,0.06,6,0xd0d4da,4);Pb.box(1.2,y0+kh+4.6,0,2.2,1.3,0.04,0xb52a24);return;}
    if(q.k==='hall'){const w=30,d=13,h=8;box(0,0,w,d,y0,h,0xb3a891,'stone');Pb.roof(0,y0+h,0,w+0.8,4.5,d+0.8,NCS_ROOF,true,0xb3a891);K.sol(0,0,w/2,d/2,y0+h+4.5);
      for(const s of [-1,1])Pb.box(s*(w/2-3),y0+h,0,1.4,6.5,1.4,0x9a8f7c);return;}
    if(q.k==='chapel'){const w=20,d=10,h=8;box(0,0,w,d,y0,h,0xc2b8a3,'stone');Pb.roof(0,y0+h,0,w+0.6,4,d+0.6,NCS_ROOF,true,0xc2b8a3);K.sol(0,0,w/2,d/2,y0+h+4);
      box(w/2-2.5,0,5,5,y0+h,6,0xc2b8a3,'stone');Pb.cyl(w/2-2.5,y0+h+6,0,3.6,5,NCS_ROOF,4,0.05);K.sol(w/2-2.5,0,2.5,2.5,y0+h+6);return;}
    if(q.k==='barracks'){const L=q.len,d=9,h=6;box(0,0,d,L,y0,h,0xb3a891,'stone');Pb.roof(0,y0+h,0,d+0.6,3,L+0.6,NCS_ROOF,false,0xb3a891);K.sol(0,0,d/2,L/2,y0+h+3);return;}
    if(q.k==='well'){Pb.cyl(0,y0,0,1.3,0.9,D,12);Pb.cyl(0,y0+0.85,0,1.05,0.04,0x2f4a58,12);for(const s of [-1,1])Pb.box(s*1.15,y0+0.9,0,0.18,1.6,0.18,0x5a4430);Pb.roof(0,y0+2.5,0,2.8,0.8,1.6,0x6a4a30,true,0x5a4430);K.sol(0,0,1.3,1.3,y0+1);return;}
    if(q.k==='path'){Pb.box(0,y0,0,q.w,0.05,q.len,0xa89e88);return;}
    if(q.k==='guards'){for(const s of [-1,1])bakePerson(Pb,s*5.5,y0,0,0,1,'stand',r,[0xb3262a,0x34363a,0x9aa0a8]);return;}
    if(q.k==='drive'){const {a,b,w}=q,hy=(u,v)=>{const [X,Z]=K.W(u,v);return npkGH(k.ox+X,k.oz+Z)+0.08-(P.y-TK_Y);};
      for(let v=a;v<b-1e-6;v+=0.5){const v1=Math.min(b,v+0.5);for(const [u0,u1] of [[-w/2,0],[0,w/2]])nxwQ(Pb,[[u0,hy(u0,v),v],[u1,hy(u1,v),v],[u1,hy(u1,v1),v1],[u0,hy(u0,v1),v1]],[0,1,0],0xa89e88);}return;}});}
export {NCS_BANK,NCS_H,NCS_T,NCS_TW,NCS_STONE,NCS_DARK,NCS_ROOF,NCS_SIZES,NCS,NCS_SITE,ncsW,ncsL,ncsLayout,ncsLevel,ncsIn,ncsFloor,ncsPlan,ncsDrive,ncsPlots,ncsDraw};

/* ---------- new world roadside ---------- */
import {CH,clamp} from './util.js';
import {NW} from './nwplan.js';
import {nwPlace} from './nwregion.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {oBoxMake} from './collision.js';
import {AGLYPH} from './airport.js';
import {seat} from './seats.js';
import {nwH} from './nwland.js';
import {NRD,NRD_CLS,NRD_LBW,NRD_PVH,NRD_Y,nrdAt,nrdNearOther} from './nwroads.js';
import {NXW_BLUE,NXW_RED,NXW_WHITE,nxwBoard,nxwQ,nxwSpec} from './nwxway.js';
import {NTF,ntfIdx,ntfSetupG} from './nwtraffic.js';
import {SIGNS,THINGS,readSign} from './index.js';  // (files loaded later: index.js runs every module in order)
/* Step R5 of docs/new-world-build.md (2026-12-15): what stands beside the new world's roads (js/nwroads.js), worked out
   once from the roads and the traffic network (nrsSetup, the first time a tile asks, after the roads are made) and
   baked into the tiles (nrsDraw, from nrdDraw: no draw calls of their own).
   - Places (NRS.places): the plan's cities, towns and villages, each reached where a road (not an expressway or a slip
     road: you reach a place by leaving those) passes nearest it, within NRS_REACH of it.
   - Signs (nxwBoard's boards): after every junction (and a road's start, and an expressway's join) a distance sign
     listing the places ahead with how far by road (nrsRoute: the shortest way along the traffic network, one way roads
     and all, never turning back); before every junction a direction sign: for each way out an arrow and where it goes
     (the expressway first, if it leads there). Green on main roads, blue on the expressway. A speed limit roundel
     with each distance sign (NRS_LIMIT by class: what traffic keeps to, NTF_V in js/nwtraffic.js).
   - Crash barriers (steel, on posts, solid; sloping down into the ground at each end): where the bank falls away more
     than NRS_DROP beyond the verge, and leading on to each bridge's parapets.
   - Marker posts every NRS_POST m along the verges (reflectors on the glow mesh, so they shine in headlights at night).
   - Lamps: along slip roads and the roads joining junctions, round every junction, and through settlements (an iron
     lantern there, a steel column elsewhere); each a night light and a halo.
   - Power lines: wooden poles along main roads out in the country, three wires sagging between them; not near
     junctions, bridges, tunnels, settlements or a lay-by.
   - A lay-by at each viewpoint a road passes (NRD.laybys, js/nwroads.js): a bench (a seat), a bin, an information
     board you read with E (THINGS, SIGNS), a P sign at its start, and brown signs 300 m before it each way. */
const NRS_REACH={city:2600,town:1300,village:800},NRS_LIMIT={main:80,mway:110,slip:60};
const NRS_DROP=2.0,NRS_POST=50,NRS_LAMP=32,NRS_POLE=44,NRS_GREEN=0x1d6a3b,NRS_BROWN=0x6b3a1c;
const NRS={ver:-1,items:new Map(),places:[],byPath:new Map(),n:{}};

const nrsKey=(x,z)=>wrapCX(Math.floor(x/CH))+','+wrapCZ(Math.floor(z/CH));
function nrsAdd(x,z,it){const M=NRS.build||NRS.items,N=NRS.build?NRS.bn:NRS.n,k=nrsKey(x,z);let L=M.get(k);if(!L)M.set(k,L=[]);L.push(it);N[it.k]=(N[it.k]||0)+1;}  // (into the new list while nrsSetupG works: js/nwcity.js)
// a traffic path's point s as a point of its road: [road index, the way traffic goes along the road's points (+1/-1)]
function nrsRi(P,s){const k=ntfIdx(P,s);if(P.lanes>1)return [nrdAt(P.E.s,P.xs[k]),P.xd];return [P.dir>0?P.a+k:P.b-k,P.dir];}
// is road E's point i somewhere nothing should stand beside (on a bridge, in a tunnel, by a junction, a lay-by, a slip road beside its expressway)?
function nrsBusy(E,i,si,jr=30){const [x,z]=E.pts[i];return E.bk[i]||E.tn[i]||E.mouth[si][i]||E.noSh[si][i]||E.attL[si][i]||(E.lay&&E.lay[si][i]>0)||E.s[i]<E.t0+6||E.s[i]>E.t1-6||
  (E.att&&!isNaN(E.att.o[i]))||nrsNearJ(x,z,jr);}
// is a junction within jr (at most 64 m) of (x, z)? (by NRS.jg, a 64 m grid of them made by nrsSetup: a city has thousands)
function nrsNearJ(x,z,jr){if(!NRS.jg)return NRD.juncs.some(J=>Math.hypot(J.x-x,J.z-z)<jr);const gi=Math.floor(x/64),gj=Math.floor(z/64);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const J of NRS.jg.get((gi+a)*65536+gj+b)||[])if(Math.abs(J.x-x)<jr&&Math.abs(J.z-z)<jr&&Math.hypot(J.x-x,J.z-z)<jr)return true;return false;}
// the shortest way along the traffic network from path P0's point s0 to every place (no U-turns): place -> {d, via: the way out at P0's end}
function nrsRoute(P0,s0){const best=new Map(),done=new Map(),Q=[];
  const reach=(P,d0,s1,via)=>{for(const [pl,s] of NRS.byPath.get(P)||[])if(s>=s1){const d=d0+s;const b=best.get(pl);if(!b||d<b.d)best.set(pl,{d,via});}};
  reach(P0,-s0,s0,-1);P0.next.forEach((x,j)=>{if(!(x.T&&x.T.uturn))Q.push([P0.len-s0+(x.T?x.T.len:0),x.P,j]);});
  while(Q.length){let m=0;for(let k=1;k<Q.length;k++)if(Q[k][0]<Q[m][0])m=k;const [d,P,via]=Q.splice(m,1)[0];if(done.has(P))continue;done.set(P,d);reach(P,d,0,via);
    for(const x of P.next)if(!(x.T&&x.T.uturn)&&!done.has(x.P))Q.push([d+P.len+(x.T?x.T.len:0),x.P,via]);}
  return best;}
const nrsKm=d=>d<950?'':d<9950?' '+(Math.round(d/100)/10).toFixed(1).replace('.0',''):' '+String(Math.round(d/1000));  // (nearer than a kilometre: the name alone)
// a place's route kept only if it doesn't double back: ahead of the sign, or not much longer than as the crow flies
const nrsAhead=(pl,r,x,z,tx,tz)=>(pl.x-x)*tx+(pl.z-z)*tz>0||r.d<Math.hypot(pl.x-x,pl.z-z)*1.35+600;

// (at once: the first tile to ask after the roads have changed; or a step at a time, nrsSetupG, the tiles meanwhile using
// the list there was: a city's streets, js/nwcity.js)
function nrsSetup(){const g=nrsSetupG();while(!g.next().done);}
function* nrsSetupG(){if(NTF.ver!==NRD.ms)yield* ntfSetupG();NRS.ver=NRD.ms;NRS.build=new Map();NRS.bn={};let cnt=0;
  NRS.jg=new Map();NRS.jm=new Map();for(const J of NRD.juncs){const k=Math.floor(J.x/64)*65536+Math.floor(J.z/64);let L=NRS.jg.get(k);if(!L)NRS.jg.set(k,L=[]);L.push(J);let M=NRS.jm.get(J.M);if(!M)NRS.jm.set(J.M,M=[]);M.push(J);}  // (the junctions by grid cell, and by the road they're on)
  // the places, and the paths each is reached on
  NRS.places.length=0;NRS.byPath.clear();
  for(const [kind,L] of [['city',NW.CITIES],['town',NW.TOWNS],['village',NW.VILLS]])for(const q of L){yield 'roadside places';const [x,z]=NW.toWorld(q[1],q[2]),R=NRS_REACH[kind],pl={name:q[0].toUpperCase(),kind,x,z};let any=false;
    // (reached where the network comes nearest it: on each path whose nearest point is within 60 m of that, both ways of one road)
    const near=[];let dm=R;
    for(const P of NTF.paths){if(P.turn||P.lanes>1||P.E.C===NRD_CLS.slip)continue;let bd=R,bk=-1;for(let k=0;k<P.n;k+=2){const dx=P.x[k]-x,dz=P.z[k]-z;if(Math.abs(dx)<bd&&Math.abs(dz)<bd){const d=Math.hypot(dx,dz);if(d<bd){bd=d;bk=k;}}}
      if(bk>=0){near.push([P,bk,bd]);dm=Math.min(dm,bd);}}
    for(const [P,bk,bd] of near)if(bd<dm+60){let L2=NRS.byPath.get(P);if(!L2)NRS.byPath.set(P,L2=[]);L2.push([pl,P.s[bk]]);any=true;}
    if(any)NRS.places.push(pl);}
  // signs: a road point for a sign on path P near s (moved along, away from bridges and the like); null if none
  const spot=(P,s,back)=>{for(let e=0;e<12;e++){const ss=s+(back?-e:e)*15;if(ss<20||ss>P.len-20)return null;const [i,d]=nrsRi(P,ss),si=d>0?1:0;if(!nrsBusy(P.E,i,si,40))return {i,d,s:ss};}return null;};
  const board=(P,o,lines,col)=>{const E=P.E,[x,z]=E.pts[o.i],[nx,nz]=E.nrm[o.i],off=o.d*(E.C.hw+E.C.sh+1.6),p={nx,nz,y:E.y[o.i]};
    const S=nxwSpec(x+nx*off,z+nz*off,E.y[o.i],o.d,p,lines,col,0.2);nrsAdd(S.x,S.z,{k:'board',S});};
  const tan=(P,s)=>{const k=Math.min(ntfIdx(P,s),P.n-2),tx=P.x[k+1]-P.x[k],tz=P.z[k+1]-P.z[k],l=Math.hypot(tx,tz)||1;return [tx/l,tz/l];};
  for(const P of NTF.paths){if(++cnt%60===0)yield 'roadside signs';if(P.turn)continue;const E=P.E,C=E.C;
    // after a junction, a road's start or an expressway's join: where the places ahead are, and the speed limit
    const between=P.lanes>1&&NTF.paths.some(Q=>Q.div&&Q.next.some(x=>x.P===P));  // (an expressway's stretch beside a slip road)
    if(P.len>=300&&C!==NRD_CLS.slip&&!C.pv&&!between){const o=spot(P,P.lanes>1?320:150);if(o){yield 'roadside signs';const R=nrsRoute(P,o.s),[tx,tz]=tan(P,o.s),px=P.x[ntfIdx(P,o.s)],pz=P.z[ntfIdx(P,o.s)];
      const L=[...R].filter(([pl,r])=>r.d>150&&nrsAhead(pl,r,px,pz,tx,tz)).sort((a,b)=>a[1].d-b[1].d).slice(0,3).map(([pl,r])=>pl.name+nrsKm(r.d));
      if(L.length)board(P,o,L,P.lanes>1?NXW_BLUE:NRS_GREEN);
      const q=spot(P,o.s-35,true);if(q)nrsLimit(E,q,NRS_LIMIT[C.dual?'mway':'main']);}}
    if(P.exit){const o=spot(P,170);if(o)nrsLimit(E,o,NRS_LIMIT.slip);}
    // before a junction: each way out and where it goes
    // (not on a town's streets, nor before a junction with only a town's streets off it: js/nwtown.js)
    if(P.node&&!C.pv&&P.next.some(x=>!(x.T&&x.T.uturn)&&x.P.E!==P.E&&!x.P.E.C.pv)){const o=spot(P,P.len-clamp(P.len*0.5,70,200),true);if(!o)continue;yield 'roadside signs';const R=nrsRoute(P,o.s),[tx,tz]=tan(P,P.len-1),k0=ntfIdx(P,o.s),px=P.x[k0],pz=P.z[k0],rows=[];
      P.next.forEach((x,j)=>{if(x.T&&x.T.uturn)return;const Q=x.P,[ux,uz]=tan(Q,1),l=ux*tz-uz*tx,arrow=l>0.4?'<':l<-0.4?'>':'^';  // (left of the way it goes: (tz, -tx))
        const to=[...R].filter(([pl,r])=>r.via===j&&nrsAhead(pl,r,px,pz,tx,tz)).sort((a,b)=>a[1].d-b[1].d).slice(0,2).map(([pl,r])=>pl.name+nrsKm(r.d));
        const xw=Q.nob&&P.E.C!==NRD_CLS.slip&&!P.nob;if(xw)to.unshift('EXPRESSWAY');
        rows.push({arrow,to,o:arrow==='^'?0:arrow==='<'?1:2});});
      const lines=[];for(const r of rows.sort((a,b)=>a.o-b.o))for(const t of r.to)if(lines.length<4)lines.push(r.arrow+' '+t);
      if(lines.length)board(P,o,lines,NRS_GREEN);}}
  // crash barriers, marker posts, lamps, power lines, by road
  for(const E of NRD.roads){if(++cnt%(E.city?30:2)===0)yield 'roadside roads';const C=E.C,n=E.n,slipSide=E.att?E.att.sg:-1;
    for(const si of [0,1]){const sg=si?1:-1,ob=C.hw+C.sh+0.45,fe=C.hw+C.sh+C.fl;
      // barriers: where the bank falls away, and on to each bridge
      const need=new Uint8Array(n),busy=new Uint8Array(n);
      for(let i=0;i<n;i++){if(i%300===299)yield 'roadside points';busy[i]=E.pv[si][i]>0||nrsBusy(E,i,si,25)?1:0;if(busy[i])continue;const [x,z]=E.pts[i],[nx,nz]=E.nrm[i];
        if(E.y[i]-nwH(x+nx*sg*(fe+4),z+nz*sg*(fe+4))>NRS_DROP)need[i]=1;
        for(let k=Math.max(0,i-20);k<=Math.min(n-1,i+20);k++)if(E.bk[k]){need[i]=1;break;}}
      for(let i=1;i<n;){if(need[i]||!need[i-1]){i++;continue;}let j=i;while(j<n&&!need[j]&&!busy[j])j++;if(j<n&&need[j]&&j-i<8)need.fill(1,i,j);i=j+1;}  // (short gaps closed)
      for(let i=0;i<n;){if(!need[i]){i++;continue;}let j=i;while(j<n&&need[j])j++;if(j-i<6)need.fill(0,i,j);else for(let k=i;k<j-1;k++){const mx=(E.pts[k][0]+E.pts[k+1][0])/2,mz=(E.pts[k][1]+E.pts[k+1][1])/2;nrsAdd(mx,mz,{k:'bar',E,i:k,sg,o:ob,e0:k===i,e1:k===j-2});}i=j;}
      // marker posts: every NRS_POST m where there's no barrier
      for(let i=1;i<n;i++)if(Math.floor(E.s[i]/NRS_POST)!==Math.floor(E.s[i-1]/NRS_POST)&&!need[i]&&!busy[i]&&C!==NRD_CLS.slip){const [x,z]=E.pts[i],[nx,nz]=E.nrm[i],o=C.hw+C.sh+0.9;nrsAdd(x+nx*sg*o,z+nz*sg*o,{k:'post',E,i,sg,o});}
      // lamps (one side): all along slip roads and the roads between junctions, round junctions, through settlements
      if(sg===(E.att?slipSide:-1)&&!C.dual)for(let i=0;i<n;i+=Math.round(NRS_LAMP/2)){if(i%600<Math.round(NRS_LAMP/2))yield 'roadside lamps';if(E.bk[i]||E.tn[i]||E.mouth[si][i]||E.lay&&E.lay[si][i]>0||E.s[i]<E.t0+4||E.s[i]>E.t1-4)continue;
        const [x,z]=E.pts[i],jun=E.att||E.jn.length||(NRS.jm.get(E)||[]).some(J=>Math.hypot(J.x-x,J.z-z)<90),pv=E.pv[si][i]>0;let town=pv;
        if(pv&&nrsBusy(E,i,si,14))continue;  // (in a town: not in a junction's mouth or corners)
        if(!town){const pl=nwPlace(x,z);town=!!(pl&&pl.settlement&&pl.settlement.inside);if(!town&&!jun)continue;}
        if(E.att&&!isNaN(E.att.o[i])&&Math.abs(E.att.o[i])-C.hw-E.att.X.C.hw<3)continue;  // (not in the gore beside the expressway)
        const o=pv?C.hw+0.45:C.hw+C.sh+0.7;nrsAdd(x+nrsNx(E,i)*sg*o,z+nrsNz(E,i)*sg*o,{k:'lamp',E,i,sg,o,town,pv});}
      // power lines: poles on the left (of the road's way) of main roads in the country
      if(sg<0&&C===NRD_CLS.main&&!E.jn.length){const o=fe-0.9,ok=i=>{if(i<4||i>n-5)return false;for(let k=Math.max(0,i-8);k<=Math.min(n-1,i+8);k++)if(E.bk[k]||E.tn[k]||E.lay&&(E.lay[0][k]>0||E.lay[1][k]>0))return false;
          const [x,z]=E.pts[i];if(E.s[i]<E.t0+30||E.s[i]>E.t1-30||NRD.juncs.some(J=>Math.hypot(J.x-x,J.z-z)<130))return false;const px=x-E.nrm[i][0]*o,pz=z-E.nrm[i][1]*o,r=nrdNearOther(px,pz,E);if(r&&r.d<r.C.hw+r.C.sh+3)return false;
          const pl=nwPlace(x,z);return !(pl&&pl.settlement&&pl.settlement.inside);};
        const step=Math.round(NRS_POLE/2);let prev=null;
        for(let i=0;i<n;i+=step){if(!ok(i)){prev=null;continue;}const [x,z]=E.pts[i],it={k:'pole',E,i,o,sg:-1,next:null};if(prev)prev.next=it;nrsAdd(x-E.nrm[i][0]*o,z-E.nrm[i][1]*o,it);prev=it;}}}}
  // lay-bys: a bench facing the view, a bin, the board, a P sign at the way in, brown signs 300 m before it each way
  for(const T of THINGS.filter(t=>t.kind==='nrs'))THINGS.splice(THINGS.indexOf(T),1);
  for(const L of NRD.laybys){const E=L.E,i=L.i,sg=L.si?1:-1,o=E.C.hw+E.C.sh+NRD_LBW+1.3,at=(k,oo)=>[E.pts[k][0]+E.nrm[k][0]*sg*oo,E.pts[k][1]+E.nrm[k][1]*sg*oo];
    {const [x,z]=at(i,o),y0=E.y[i]+1.6,a0=Math.atan2(E.nrm[i][1]*sg,E.nrm[i][0]*sg);let ba=a0,bh=1e9;  // (the most open view: the lowest horizon, out to 4 km)
      for(let a=a0-1.3;a<=a0+1.3;a+=0.1){let h=-1e9;for(let r=40;r<=4000;r*=1.08)h=Math.max(h,(Math.max(nwH(x+Math.cos(a)*r,z+Math.sin(a)*r),-0.8)-y0)/r);if(h<bh-1e-4){bh=h;ba=a;}}
      L.fx=Math.cos(ba);L.fz=Math.sin(ba);}
    {const [x,z]=at(i,o);nrsAdd(x,z,{k:'bench',E,i,sg,o,L});}{const [x,z]=at(i-5,o);nrsAdd(x,z,{k:'bin',E,i:i-5,sg,o,L});}
    {const k=i+6,[x,z]=at(k,o);nrsAdd(x,z,{k:'info',E,i:k,sg,o,L});const id='nrs'+L.name;SIGNS[id]=[L.name,NRS_ABOUT[L.name]||'<h3>'+L.name+'</h3>'];
      THINGS.push({kind:'nrs',x:x-E.nrm[k][0]*sg*1.2,z:z-E.nrm[k][1]*sg*1.2,y:E.y[k]-0.03,r:2.4,h:0,name:'read the board',use:()=>readSign(id)});}
    nrsLimit(E,{i:clamp(i-sg*32,0,E.n-1),d:sg},'P');  // (the P sign where the lay-by starts for traffic on its side)
    for(const d of [1,-1]){const kk=clamp(i-d*150,0,E.n-1),[x,z]=E.pts[kk],off=d*(E.C.hw+E.C.sh+1.6);if(nrsBusy(E,kk,d>0?1:0,40))continue;
      const S=nxwSpec(x+E.nrm[kk][0]*off,z+E.nrm[kk][1]*off,E.y[kk],d,{nx:E.nrm[kk][0],nz:E.nrm[kk][1]},[L.name.toUpperCase(),'P  300 M'],NRS_BROWN,0.2);nrsAdd(S.x,S.z,{k:'board',S});}}
  NRS.items=NRS.build;NRS.n=NRS.bn;NRS.build=null;}  // (the new list in place of the old)
const nrsNx=(E,i)=>E.nrm[i][0],nrsNz=(E,i)=>E.nrm[i][1];
// a roundel (a speed limit) or a P sign beside road E at o = {i, d}: on the traffic's right, facing it
function nrsLimit(E,o,what){const [x,z]=E.pts[o.i],off=o.d*(E.C.hw+E.C.sh+1.4);nrsAdd(x+nrsNx(E,o.i)*off,z+nrsNz(E,o.i)*off,{k:'limit',E,i:o.i,d:o.d,off,what});}
const NRS_ABOUT={'Strait View':'<h3>Strait View</h3><p>Below you is the Great Strait, and across it the <b>Great Strait Bridge</b>: 5.2 km from Pocket Island to Greenholm, over Halfway Island.</p><p>Its main span is 1,100 metres long, hung from two towers that stand 88 m over the deck. It has two decks: the expressway on top, 71 m above the sea, and the free road below it, 62 m up, high enough for cruise ships to pass under.</p><p>On a clear day you can see Pocket Island beyond it.</p>'};

// a tile's share (from nrdDraw): v world -> the tile's coordinates, wq a face wound to face n on P
function nrsDraw(key,P,G,boxes,hl,gl,seats,v,wq){if(!NRD.ready)return;if(NRS.ver!==NRD.ms)nrsSetup();
  for(const it of NRS.items.get(key)||[]){
    if(it.k==='board'){nxwBoard(it.S,P,G,boxes,v,wq);continue;}
    const E=it.E,i=it.i,[px,pz]=E.pts[i],[ex,ez]=E.nrm[i];let y=E.y[i]-0.03;
    if(it.k==='bar'){const j=i+1,o=it.o,sg=it.sg,n=[-E.nrm[i][0]*sg,0,-E.nrm[i][1]*sg],p=(k,h)=>v(E.pts[k][0]+E.nrm[k][0]*sg*o,E.y[k]+h,E.pts[k][1]+E.nrm[k][1]*sg*o);
      const lo0=it.e0?0.05:0.48,hi0=it.e0?0.2:0.8,lo1=it.e1?0.05:0.48,hi1=it.e1?0.2:0.8;  // (each end sloping down into the ground)
      wq([p(i,lo0),p(j,lo1),p(j,hi1),p(i,hi0)],n,0xaeb4ba);wq([p(i,lo0),p(j,lo1),p(j,hi1),p(i,hi0)],[-n[0],0,-n[2]],0x8d939a);
      if(i%2===0){const [qx,,qz]=p(i,0);P.box(qx,E.y[i]-0.2,qz,0.12,0.95,0.12,0x6f757c);}
      if(i%2===0){const k=Math.min(i+2,E.n-1),[ax,az]=E.pts[i],[bx,bz]=E.pts[k];boxes.push(oBoxMake((ax+bx)/2+E.nrm[i][0]*sg*o,(az+bz)/2+E.nrm[i][1]*sg*o,Math.atan2(-(bz-az),bx-ax),Math.hypot(bx-ax,bz-az)/2+0.05,0.15,Math.max(E.y[i],E.y[k])+0.8,Math.min(E.y[i],E.y[k])-1));}
      continue;}
    const sg=it.sg,x=px+ex*sg*it.o,z=pz+ez*sg*it.o,[lx,,lz]=v(x,0,z);
    if(it.pv)y+=0.03+NRD_Y+NRD_PVH;  // (on a pavement)
    if(it.k==='post'){P.box(lx,y,lz,0.12,0.9,0.12,0xf2f0ea);P.box(lx,y+0.75,lz,0.125,0.12,0.125,0x222222);
      const ux=ez,uz=-ex;for(const d of [1,-1]){const [gx,,gz]=v(x+ux*d*0.065,0,z+uz*d*0.065);G.box(gx,y+0.62,gz,0.06,0.09,0.06,d*sg>0?0xffffff:0xff3020);}  // (a reflector facing each way: white for traffic on this side, red for the other)
      continue;}
    if(it.k==='lamp'){const ix=-ex*sg,iz=-ez*sg;
      if(it.town){const D=0x23302b;P.cyl(lx,y,lz,0.2,0.5,D,8,0.15);P.cyl(lx,y+0.5,lz,0.08,4.1,D,8,0.06,{top:false});P.box(lx,y+4.6,lz,0.34,0.05,0.34,D);
        G.box(lx,y+4.65,lz,0.32,0.55,0.32,0xfff1d0);P.cyl(lx,y+5.2,lz,0.32,0.22,D,8,0.05);hl.push(x,y+4.8,z,15,0.45);gl.push(x,y+4.9,z,1.3,1,0.9,0.7);}
      else{const h=8,a=1.7,[hx,,hz]=v(x+ix*a,0,z+iz*a);P.cyl(lx,y,lz,0.11,h,0x8e959c,8,0.075,{top:false});P.tube(lx,y+h-0.3,lz,hx,y+h,hz,0.05,0.05,0x8e959c,6);
        P.box(hx,y+h-0.12,hz,0.32,0.14,0.62,0x7c838a);G.box(hx,y+h-0.17,hz,0.26,0.05,0.5,0xfff4dc);hl.push(x+ix*a,y+h-0.2,z+iz*a,22,0.5);gl.push(x+ix*a,y+h-0.2,z+iz*a,1.7,1,0.94,0.8);}
      boxes.push([x-0.15,z-0.15,x+0.15,z+0.15,y+3,y-1]);continue;}
    if(it.k==='pole'){const wood=0x6b5236,h=8.8,ux=-ez,uz=ex;  // (u: along the road; the cross arm across it)
      P.cyl(lx,y-0.3,lz,0.14,h+0.3,wood,7,0.11);
      {const [ax,,az]=v(x-ex*1.0,0,z-ez*1.0),[bx,,bz]=v(x+ex*1.0,0,z+ez*1.0);P.tube(ax,y+h-0.35,az,bx,y+h-0.35,bz,0.06,0.06,0x5a4430,4);}
      const W=[-0.85,0,0.85];for(const w of W){const [qx,,qz]=v(x+ex*w,0,z+ez*w);P.cyl(qx,y+h-0.3+(w?0:0.25),qz,0.045,0.22,0x8a9a8a,5);}
      boxes.push([x-0.2,z-0.2,x+0.2,z+0.2,y+h,y-1]);
      const N=it.next;if(N){const [qx,qz]=N.E.pts[N.i],y2=N.E.y[N.i]-0.03,x2=qx-N.E.nrm[N.i][0]*N.o,z2=qz-N.E.nrm[N.i][1]*N.o,e2x=N.E.nrm[N.i][0],e2z=N.E.nrm[N.i][1];
        for(const w of W){const t0=w?0:0.25,a=[x+ex*w,y+h-0.08+t0,z+ez*w],b=[x2+e2x*w,y2+h-0.08+t0,z2+e2z*w],L=Math.hypot(b[0]-a[0],b[2]-a[2]),sag=L*L/4000;let q=v(...a);
          for(let s=1;s<=6;s++){const t=s/6,r=v(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t);P.tube(q[0],q[1],q[2],r[0],r[1],r[2],0.018,0.018,0x2b2b2b,3,{top:false});q=r;}}}
      continue;}
    if(it.k==='limit'){const d=it.d,o=it.off,fx=-ez*d,fz=ex*d,x2=px+ex*o,z2=pz+ez*o,[sx,,sz]=v(x2,0,z2),R=0.45,cy=y+2.25,rx=ex*d,rz=ez*d;  // (f: facing the traffic coming; r: the right of someone reading it)
      P.cyl(sx,y,sz,0.045,cy-y,0x8e959c,6);boxes.push([x2-0.1,z2-0.1,x2+0.1,z2+0.1,cy,y-1]);
      const ring=(r0,r1,col,dz,n)=>{for(let a=0;a<16;a++){const t0=a/16*Math.PI*2,t1=(a+1)/16*Math.PI*2,q=(r,t)=>v(x2+rx*Math.cos(t)*r+fx*dz,cy+Math.sin(t)*r,z2+rz*Math.cos(t)*r+fz*dz);
        nxwQ(P,[q(r0,t0),q(r1,t0),q(r1,t1),q(r0,t1)],n,col);}};
      const sq=(hw,hh,col,dz,n)=>{const q=(a,b)=>v(x2+rx*a+fx*dz,cy+b,z2+rz*a+fz*dz);nxwQ(P,[q(-hw,-hh),q(hw,-hh),q(hw,hh),q(-hw,hh)],n,col);};
      if(it.what==='P'){sq(0.4,0.4,NXW_BLUE,0.02,[fx,0,fz]);sq(0.4,0.4,0x8e959c,-0.01,[-fx,0,-fz]);nrsText(G,'P',x2,cy,z2,fx,fz,rx,rz,0.1,NXW_WHITE,v);}
      else{ring(0,R,0xf4f4f0,0.02,[fx,0,fz]);ring(R*0.78,R,NXW_RED,0.025,[fx,0,fz]);ring(0,R,0x8e959c,-0.01,[-fx,0,-fz]);nrsText(P,String(it.what),x2,cy,z2,fx,fz,rx,rz,0.075,0x161616,v);}
      continue;}
    const fx=it.L?it.L.fx:ex*sg,fz=it.L?it.L.fz:ez*sg,ux=-fz,uz=fx;  // (lay-by furniture: f toward the view, u across it)
    if(it.k==='bench'){for(const a of [-0.8,0.8]){const [bx,,bz]=v(x+ux*a,0,z+uz*a);P.box(bx,y,bz,0.1,0.45,0.42,0x3e444c);}
      const q=(a,b,h)=>v(x+ux*a+fx*b,h,z+uz*a+fz*b);
      for(const b of [-0.15,0,0.15])nxwQ(P,[q(-1,b-0.06,y+0.45),q(1,b-0.06,y+0.45),q(1,b+0.06,y+0.45),q(-1,b+0.06,y+0.45)],[0,1,0],0x8a5a3a);
      nxwQ(P,[q(-1,-0.24,y+0.55),q(1,-0.24,y+0.55),q(1,-0.24,y+0.9),q(-1,-0.24,y+0.9)],[fx,0,fz],0x8a5a3a);nxwQ(P,[q(-1,-0.25,y+0.55),q(1,-0.25,y+0.55),q(1,-0.25,y+0.9),q(-1,-0.25,y+0.9)],[-fx,0,-fz],0x7a4e32);
      seat({seats},x-ux*0.9,z-uz*0.9,x+ux*0.9,z+uz*0.9,y+0.45,fx,fz);boxes.push(oBoxMake(x,z,Math.atan2(-uz,ux),1,0.3,y+0.5,y-1));continue;}
    if(it.k==='bin'){P.cyl(lx,y,lz,0.25,0.85,0x2f4f3a,10,0.23);P.cyl(lx,y+0.85,lz,0.27,0.06,0x26402f,10);boxes.push([x-0.28,z-0.28,x+0.28,z+0.28,y+0.9,y-1]);continue;}
    if(it.k==='info'){const W=1.6,H=1.1,yb=y+0.8,q=(a,b,h)=>v(x+ux*a+fx*b,h,z+uz*a+fz*b);  // (facing the road, so you read it with the view behind)
      for(const a of [-W/2+0.1,W/2-0.1]){const [bx,,bz]=v(x+ux*a,0,z+uz*a);P.box(bx,y,bz,0.1,yb+H-y,0.1,0x5a4430);}
      nxwQ(P,[q(-W/2,-0.06,yb),q(W/2,-0.06,yb),q(W/2,-0.06,yb+H),q(-W/2,-0.06,yb+H)],[-fx,0,-fz],NRS_BROWN);nxwQ(P,[q(-W/2+0.08,-0.07,yb+0.08),q(W/2-0.08,-0.07,yb+0.08),q(W/2-0.08,-0.07,yb+H-0.28),q(-W/2+0.08,-0.07,yb+H-0.28)],[-fx,0,-fz],0xe8dfc8);
      nxwQ(P,[q(-W/2,0.0,yb),q(W/2,0.0,yb),q(W/2,0.0,yb+H),q(-W/2,0.0,yb+H)],[fx,0,fz],0x5a4430);
      nrsText(G,'VIEWPOINT',x-fx*0.08,yb+H-0.15,z-fz*0.08,-fx,-fz,ux,uz,0.035,0xfff4dc,v);
      boxes.push(oBoxMake(x,z,Math.atan2(-uz,ux),W/2,0.12,yb+H,y-1));}}}
// letters (AGLYPH) centred at (x, cy, z) on a face facing (fx, fz), r its right as you face it; c a cell's size; on builder B
function nrsText(B,str,x,cy,z,fx,fz,rx,rz,c,col,v){const w=str.length*4-1;let a=-w*c/2;
  for(const ch of str){const g=AGLYPH[ch];if(g)for(let r=0;r<5;r++)for(let k=0;k<3;k++)if(g[r*3+k]==='1'){const o=a+(k+0.5)*c,px=x+rx*o+fx*0.035,pz=z+rz*o+fz*0.035,yy=cy+(2-r)*c*1.15,q=(u,h)=>v(px+rx*u,yy+h,pz+rz*u);
      nxwQ(B,[q(-c/2,-c*0.55),q(c/2,-c*0.55),q(c/2,c*0.55),q(-c/2,c*0.55)],[fx,0,fz],col);}
    a+=4*c;}}
// the roadside (console): how many of each, and every sign's words
function nrsCheck(){if(NRS.ver!==NRD.ms)nrsSetup();const signs=[];for(const L of NRS.items.values())for(const it of L)if(it.k==='board')signs.push(it.S.lines.join(' / '));
  const r={counts:NRS.n,places:NRS.places.map(p=>p.name),laybys:NRD.laybys.map(L=>L.name),signs};console.log('new world roadside',r);return r;}
export {NRS_REACH,NRS_LIMIT,NRS_DROP,NRS_POST,NRS_LAMP,NRS_POLE,NRS_GREEN,NRS_BROWN,NRS,nrsKey,nrsAdd,nrsRi,nrsBusy,
  nrsRoute,nrsKm,nrsAhead,nrsSetup,nrsLimit,NRS_ABOUT,nrsDraw,nrsText,nrsCheck,nrsNx,nrsNz,nrsNearJ,nrsSetupG};

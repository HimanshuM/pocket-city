/* ---------- the intercity railway: routes (docs/railway-plan.md) ---------- */
import {$,CH,ROADW} from './util.js';
import {ROADS,cityAt,isLand,roadKey,roadLand} from './worldplan.js';
import {CUSTOM,districtAt} from './world.js';
import {parkwayAt,roadOpen} from './parkway.js';
import {HW_DRAW} from './highway.js';
import {riverAt} from './river.js';
import {castleTouch} from './castle.js';
import {TK_AT,airportAt,bmLabel,bmX,bmZ,keys,mlTrackSetup,player,setTK_AT,setupTrains,showTickets,toast} from './index.js';  // (files loaded later: index.js runs every module in order)
// The main lines out of Grand Pocket Terminus to the towns and cities, all on the ground. So far only the plan:
// where every station is and the way each stretch of line between two stations goes. Drawn on the big map and
// checked at boot (see the console); nothing is built in the world yet.
// A station (ML_STATIONS) has its middle at `at` (in blocks: x, z), its platforms along `ax` ('x' or 'z'), half
// ML_PLAT long either side of the middle, which sits on a street line (the street between its two blocks is
// closed). Its four tracks join into two over ML_THROAT at each end: the end point ('n', 's', 'e' or 'w') is where
// a stretch of line starts, and where lines split (a junction: two or more stretches from one end). A terminus has
// buffers at its `buf` end. `plat` overrides ML_PLAT, `thr` ML_THROAT. `big`: a city station with six tracks (js/mltrack.js); `hall`: its
// station hall's side (1: +v, -1: -v, v across the platforms as in mlFrame: for Kingsford, +v is west), in the next blocks across the street; `hc`: its colours
// (walls, trim, roof).
// A stretch (ML_LINKS: [from 'station.end', to 'station.end', via points in blocks, options]) runs straight on ML_EXT out
// of each end (unless its first turn starts sooner) and through the via points as a smooth curve (mlCurve). Options:
// `o`, how far its pair of tracks runs to the side of that line (+ right), easing back to it over `e` (metres along),
// for lines that leave the same end side by side (the terminus's approach); `plan`: drawn on the map, not built yet.
const ML_PLAT=75,ML_THROAT=60,ML_EXT=60;
// arc(cx, cz, r, a0, a1): points (in blocks) along a circle round (cx, cz) from angle a0 to a1 (degrees: 0 east, 90
// south). In a city a turn is a quarter circle of radius 2.5 round a junction: it runs from the middle of one block's
// row or column to the middle of another's and meets the streets on the way well clear of the junctions
const arc=(cx,cz,r,a0,a1)=>{const o=[],n=Math.max(2,Math.round(Math.abs(a1-a0)/7.5));
  for(let i=0;i<=n;i++){const a=(a0+(a1-a0)*i/n)*Math.PI/180;o.push([cx+r*Math.cos(a),cz+r*Math.sin(a)]);}return o;};
// sbend(x0, z0, x1, z1, ax): points (in blocks) along a smooth S from (x0, z0) to (x1, z1), heading along ax ('x' or
// 'z') at both ends: straight along ax, a half cosine across it
const sbend=(x0,z0,x1,z1,ax,n=10)=>{const o=[];for(let i=1;i<n;i++){const t=i/n,c=(1-Math.cos(Math.PI*t))/2;o.push(ax==='z'?[x0+(x1-x0)*c,z0+(z1-z0)*t]:[x0+(x1-x0)*t,z0+(z1-z0)*c]);}return o;};
const ML_STATIONS=[
  {id:'gpt',name:'Grand Pocket Terminus',at:[9.5,1.95],ax:'z',buf:'s',plat:70,thr:78},  // (js/terminus.js)
  {id:'pn',name:'Pocket North',at:[9.5,-29],ax:'z'},
  {id:'pw',name:'Pocket West',at:[-18,-7.5],ax:'x'},
  {id:'pe',name:'Pocket East',at:[34,-7.5],ax:'x'},
  // the west line
  {id:'oak',name:'Oakham',at:[-42,-16.5],ax:'x'},
  {id:'sal',name:'Saltby',at:[-77,-23.5],ax:'x'},
  {id:'wha',name:'Westhaven',at:[-88.5,-39],ax:'z'},
  {id:'lin',name:'Linden',at:[-76,-63.5],ax:'x',big:true,thr:80,hall:-1,hc:[0xeadfca,0xcbbfa5,0x5f7468]},
  {id:'lnw',name:'Linden West',at:[-90.5,-80],ax:'z'},  // (on the Gullsby line)
  {id:'lne',name:'Linden East',at:[-57.5,-75],ax:'z'},  // (on the Millbrook line, north of the Lind)
  {id:'san',name:'Sandmouth',at:[-47.5,-1],ax:'z'},
  {id:'wcl',name:'Westcliff',at:[-91,3.5],ax:'x',buf:'w'},
  // the north line
  {id:'ash',name:'Ashby',at:[9.5,-46],ax:'z'},
  {id:'cob',name:'Cobham',at:[-20,-48.5],ax:'x'},
  {id:'fer',name:'Fernley',at:[9.5,-67],ax:'z'},
  {id:'kin',name:'Kingsford',at:[9.5,-97],ax:'z',big:true,thr:80,hall:1},
  {id:'kw',name:'Kingsford West',at:[-5,-90.5],ax:'x'},  // (on the Linden line)
  {id:'ke',name:'Kingsford East',at:[20,-90.5],ax:'x'},  // (on the Brightwater line)
  {id:'kne',name:'Kingsford Northeast',at:[20,-106.5],ax:'x'},  // (on the Hollins line)
  // the east line
  {id:'elm',name:'Elmstead',at:[64.5,-18],ax:'z'},
  {id:'dun',name:'Dunmore',at:[50.5,-46],ax:'z'},
  {id:'sea',name:'Seabrook',at:[92.5,-27],ax:'z'},
  {id:'bri',name:'Brightwater',at:[76,-63.5],ax:'x',big:true,thr:80,hall:-1,hc:[0xf1f2f0,0xc8cfd4,0x56687a]},
  {id:'bap',name:'Brightwater Airport',at:[97.5,-75],ax:'z'},  // (on the Easthope line, across the street from the airport's terminal)
  {id:'bsea',name:'Brightsea',at:[70,0.5],ax:'x'},
  {id:'ept',name:'East Point',at:[100,0.5],ax:'x',buf:'e'},
  // the north (docs/railway-plan.md step 6)
  {id:'mil',name:'Millbrook',at:[-36,-79.5],ax:'x'},
  {id:'tho',name:'Thornbury',at:[-57.5,-110],ax:'z'},
  {id:'puf',name:'Puffin Point',at:[-63,-142.5],ax:'x'},
  {id:'snd',name:'Sandwick',at:[-38,-139.5],ax:'x'},
  {id:'rav',name:'Ravenscar',at:[-82.5,-129],ax:'z'},
  {id:'gul',name:'Gullsby',at:[-90.5,-108],ax:'z'},
  {id:'har',name:'Hartley',at:[29.5,-129],ax:'z'},
  {id:'nca',name:'North Cape',at:[7.5,-141],ax:'z',buf:'n'},
  {id:'gan',name:'Gannet Head',at:[45,-141.5],ax:'x',buf:'e'},
  {id:'hol',name:'Hollins',at:[41,-107.5],ax:'x'},
  {id:'nwk',name:'Northwick',at:[76,-121.5],ax:'x'},
  {id:'roo',name:'Rookhaven',at:[98,-129.5],ax:'x',buf:'e'},
  {id:'eas',name:'Easthope',at:[101.5,-104],ax:'z'},
];
const ML_LINKS=[
  // out of the terminus: north, west and east (both along row -8, clear of the parkways), splitting in its approach
  ['gpt.n','pn.s'],
  ['gpt.n','pw.e',arc(7,-5,2.5,0,-90),{o:-8.6,e:[900,1300]}],
  ['pw.w','oak.e',[[-24,-7.7],[-30,-10.8],[-34,-14.6],[-37,-16.4]]],
  ['gpt.n','pe.w',arc(12,-5,2.5,180,270),{o:8.6,e:[900,1300]}],
  // Oakham: Saltby, Westhaven, Linden; Sandmouth, Westcliff (along the south coast)
  ['oak.w','sal.e',[[-46.8,-16.85],[-49,-18.2],[-51.5,-19.8],[-56,-21.3],[-64,-23.2],[-71,-23.6]]],
  ['sal.w','wha.s',[[-81,-23.75],[-83.3,-25.1],[-85.6,-27.6],[-87.5,-31.2],[-88.4,-34]]],
  ['wha.n','lin.w',arc(-86,-61,2.5,180,270)],
  ['oak.w','san.n',arc(-44.5,-13.5,3,270,180)],
  ['san.s','wcl.e',arc(-50,1,2.5,0,90)],
  // Ashby: Fernley, Kingsford; Cobham, Linden
  ['pn.n','ash.s'],
  ['ash.n','fer.s'],
  ['fer.n','kin.s'],
  ['ash.n','cob.e',[...arc(7,-48,2.5,0,-90),[0,-50.5],[-8,-50.3],[-14,-49]]],
  ['cob.w','lin.e',[[-30,-48.7],[-40,-50],[-50,-52],[-57,-53.6],[-61,-55.2],[-62.5,-57.5],...arc(-65,-61,2.5,0,-90)]],
  // Pocket East: Elmstead (Dunmore or Seabrook, to Brightwater); Brightsea, East Point
  ['pe.e','elm.s',[[41,-7.6],[45,-7.55],...arc(61.5,-10.5,3,90,0)]],
  ['pe.e','bsea.w',[[39.5,-7.43],[41.5,-7.18],[46,-5.9],[51,-3.4],[57,-0.6],[62,0.4]]],
  ['bsea.e','ept.w'],
  ['elm.n','dun.s',[[64.3,-21.5],[63.2,-23.6],[60.3,-25.8],[57,-29.5],[54,-34],[51.5,-38.5],[50.6,-41.5]]],
  ['elm.n','sea.s',[...arc(67,-20,2.5,180,270),...arc(90,-25,2.5,90,0)]],
  ['sea.n','bri.e',arc(90,-61,2.5,0,-90)],
  ['dun.n','bri.w',[...arc(54.5,-48.4,4,180,270),...arc(57.5,-56.4,4,90,0),...arc(64,-61,2.5,180,270)]],
  // the north
  ['lin.e','lne.s',arc(-60,-66,2.5,90,0)],
  ['lne.n','mil.w',arc(-55,-77,2.5,180,270)],
  ['mil.e','kw.w',[[-30,-79.7],[-25,-81.5],[-20.5,-85.5],[-17,-89.3],[-14,-90.5]]],
  ['kw.e','kin.s',arc(7,-93,2.5,90,0)],
  ['mil.w','tho.s',[...arc(-43,-84.5,5,90,180),...sbend(-48,-84.5,-57.5,-96.5,'z',12),[-57.5,-96.5],[-57.5,-101]]],
  ['tho.n','snd.e',[[-57.5,-118],...arc(-55,-124,2.5,180,270),[-48,-126.5],[-40,-126.5],[-38.52,-126.64],[-37.09,-127.07],[-35.75,-127.77],[-34.54,-128.72],[-33.49,-129.89],[-32.64,-131.25],[-32.01,-132.75],[-31.63,-134.35],[-31.5,-136],...arc(-34,-137,2.5,0,-90)]],  // (round the Wend's loop, into Sandwick from the east: the bay is north of it)
  ['puf.e','snd.w',[[-56,-142.4],[-51,-141.4],[-46,-140],[-42,-139.6]]],
  ['puf.w','rav.n',[[-70.5,-142.5],[-76.5,-141.3],[-80.9,-138.15],[-82.5,-134]]],
  ['rav.s','gul.n',[[-82.5,-126.5],...sbend(-82.5,-126.5,-90.5,-113,'z'),[-90.5,-113]]],
  ['gul.s','lnw.n',[[-90.5,-100]]],
  ['lnw.s','lin.w',arc(-88,-66,2.5,180,90)],
  ['kin.n','har.s',[[9.5,-112],...arc(13.5,-115.5,4,180,270),[19,-119.5],...arc(25.5,-123.5,4,90,0)]],
  ['har.n','nca.s',[...arc(27,-132,2.5,0,-90),[18,-134.5],...arc(10,-137,2.5,90,180)]],
  ['har.n','gan.w',[...arc(32,-132,2.5,180,270),...arc(32,-137,2.5,90,0),[34.5,-138.2],...arc(37,-139,2.5,180,270),[40,-141.5]]],
  ['kin.n','kne.w',arc(12,-104,2.5,180,270)],
  ['kne.e','hol.w',[[28,-106.6],[34,-107.4]]],
  ['hol.e','nwk.w',[[45,-107.6],[49.6,-108.84],[55.2,-112.2],[60.8,-116.8],[66.4,-120.16],[72,-121.5]]],
  ['nwk.e','roo.w',[[81,-121.5],...sbend(81,-121.5,90,-129.5,'x'),[90,-129.5]]],
  ['nwk.e','eas.n',[[84,-121.5],...arc(91.5,-111.5,10,-90,0)]],
  ['eas.s','bap.n',[[101.5,-99.5],[100.91,-97.125],[99.5,-95.25],[98.09,-93.375],[97.5,-91.5]]],
  ['bap.s','bri.e',arc(95,-66,2.5,0,90)],
  // Kingsford to Brightwater: out of Kingsford's south end along a city row, past the Fernley interchange's north end
  // (the highway ends at Kingsford's edge before it), straight along row -75.5 through the crossroads at (42, -74) where a
  // town is to go (its station: middle on x = 40, platforms along x), and into Brightwater's west end
  ['kin.s','ke.w',arc(12,-93,2.5,180,90)],
  ['ke.e','bri.w',[[29,-90.5],...arc(30,-86.5,4,-90,0),[34,-83],...arc(38,-79.5,4,180,90),[43,-75.5],...arc(48,-71.5,4,-90,0),[52,-69.5],...arc(56,-67.5,4,180,90)]],
];
const ML_ST={},ML={links:[],report:''};
// what's built in the world so far (js/mltrack.js): these stations and every stretch between two of them; the street
// through the middle of each built station is closed, and so is every city street a built line would cross at a
// slant (ML_CLOSED: roadKeys, checked in roadOpen)
const ML_BUILT=new Set(ML_STATIONS.map(S=>S.id)),ML_CLOSED=new Set();
const mlLinkBuilt=L=>ML_BUILT.has(L.a.id)&&ML_BUILT.has(L.b.id)&&!L.plan;  // (plan: on the map, not built yet)
const ML_DIR={n:[0,-1],s:[0,1],e:[1,0],w:[-1,0]};
// a smooth line through control points, a point every ~1.6 m: like laneCurve, but each point's tangent is scaled to
// the length of the piece it's on (so a short straight piece next to a long one doesn't overshoot and loop)
function mlCurve(cp){const out=[],D=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let i=0;i<cp.length-1;i++){const p0=cp[Math.max(0,i-1)],p1=cp[i],p2=cp[i+1],p3=cp[Math.min(cp.length-1,i+2)],l=D(p1,p2);
    const ta=(a,b,c)=>{const s=D(a,b)+D(b,c)||1;return [(c[0]-a[0])/s*l,(c[1]-a[1])/s*l];},m1=ta(p0,p1,p2),m2=ta(p1,p2,p3),n=Math.max(2,Math.ceil(l/1.6));
    for(let k=0;k<n;k++){const t=k/n,t2=t*t,t3=t2*t,h00=2*t3-3*t2+1,h10=t3-2*t2+t,h01=-2*t3+3*t2,h11=t3-t2;
      out.push([h00*p1[0]+h10*m1[0]+h01*p2[0]+h11*m2[0],h00*p1[1]+h10*m1[1]+h01*p2[1]+h11*m2[1]]);}}
  out.push(cp[cp.length-1]);return out;}
// a station's middle in metres, and one of its ends: the point where its two tracks begin, and the way out
function mlMid(S){return [S.at[0]*CH,S.at[1]*CH];}
function mlEnd(S,e){const [x,z]=mlMid(S),d=ML_DIR[e],h=(S.plat||ML_PLAT)+(S.thr||ML_THROAT);return {p:[x+d[0]*h,z+d[1]*h],d};}
// The lines are laid out as soon as this file loads (mlBuild, at the bottom: they depend on nothing else), so
// parkways and the like can keep off them (mlBlock: every block a line or station reaches into) from the start;
// setupMainLines (at boot, once the highways and rivers are there) runs the check.
const ML_BLOCKS=new Set();
const mlBlock=(cx,cz)=>ML_BLOCKS.has(cx+','+cz);
function setupMainLines(){mlCheck();mlTrackSetup();setupTrains();}  // (the track in the world: js/mltrack.js; the trains: js/trains.js; at boot js/main.js runs the three as steps of its own)
// the streets a station closes: the one between its two blocks, and the next one at each end, just past its platforms
// (so it has no level crossings next to them): [node, direction] for each
function mlStStreets(S){const z=S.ax==='z',o=[-1,0,1].map(i=>z?[[Math.floor(S.at[0]),S.at[1]+i],[1,0]]:[[S.at[0]+i,Math.floor(S.at[1])],[0,1]]);
  if(S.hall)o.push(z?[[Math.floor(S.at[0])-S.hall,S.at[1]],[1,0]]:[[S.at[0],Math.floor(S.at[1])+S.hall],[0,1]]);  // (and the one under its hall)
  return o;}
// the blocks a station's hall stands in (and its square)
function mlHallBlocks(S){if(!S.hall)return [];const [x,z]=mlMid(S),o=new Set();
  for(let u=-36;u<=36;u+=4)for(let v=40;v<=118;v+=4){const px=S.ax==='z'?x-S.hall*v:x+u,pz=S.ax==='z'?z+u:z+S.hall*v;o.add(Math.floor(px/CH)+','+Math.floor(pz/CH));}
  return [...o];}
function mlBuild(){
  for(const S of ML_STATIONS){ML_ST[S.id]=S;S.ends={};}
  for(const S of ML_STATIONS)if(ML_BUILT.has(S.id)&&S.id!=='gpt')for(const [n,d] of mlStStreets(S))ML_CLOSED.add(roadKey(n,d));
  for(const [a,b,via=[],opt={}] of ML_LINKS){
    const [sa,ea]=a.split('.'),[sb,eb]=b.split('.'),A=ML_ST[sa],B=ML_ST[sb],PA=mlEnd(A,ea),PB=mlEnd(B,eb);
    const V=via.map(([x,z])=>[x*CH,z*CH]),ext=(P,q)=>!q||Math.hypot(q[0]-P.p[0],q[1]-P.p[1])>ML_EXT*1.5?[[P.p[0]+P.d[0]*ML_EXT,P.p[1]+P.d[1]*ML_EXT]]:[];  // (not when a turn starts sooner)
    const pts=[PA.p,...ext(PA,V[0]),...V,...ext(PB,V[V.length-1]).reverse(),PB.p];
    const C=mlCurve(pts),s=[0];for(let i=1;i<C.length;i++)s.push(s[i-1]+Math.hypot(C[i][0]-C[i-1][0],C[i][1]-C[i-1][1]));
    const L={a:A,ea,b:B,eb,C,A:s,len:s[s.length-1],name:A.name+' – '+B.name,o:opt.o||0,oe:opt.e,plan:!!opt.plan};ML.links.push(L);
    (A.ends[ea]=A.ends[ea]||[]).push(L);(B.ends[eb]=B.ends[eb]||[]).push(L);
    for(let i=0;i<C.length;i+=3)for(const o of [-12,0,12]){const j=Math.min(C.length-1,i+1),dx=C[j][0]-C[i][0],dz=C[j][1]-C[i][1],l=Math.hypot(dx,dz)||1;
      ML_BLOCKS.add(Math.floor((C[i][0]-dz/l*o)/CH)+','+Math.floor((C[i][1]+dx/l*o)/CH));}}
  // a built line's curves in a city: the streets it would cross at a slant are closed (traffic goes round), so there
  // are no long skewed crossings
  for(const L of ML.links){if(!mlLinkBuilt(L))continue;const C=L.C;
    for(let i=0;i<C.length-1;i++){const [ax,az]=C[i],[bx,bz]=C[i+1],l=Math.hypot(bx-ax,bz-az)||1;
      for(const [p0,p1,q0,q1,vert] of [[ax,bx,az,bz,true],[az,bz,ax,bx,false]]){const k0=Math.floor(p0/CH),k1=Math.floor(p1/CH);if(k0===k1)continue;
        const line=Math.max(k0,k1),q=q0+(q1-q0)*(line*CH-p0)/(p1-p0),n=Math.floor(q/CH),node=vert?[line,n]:[n,line],d=vert?[0,1]:[1,0];
        if(Math.abs(vert?bx-ax:bz-az)/l>=0.99)continue;
        if(vert?cityAt(line-1,n)&&cityAt(line,n):cityAt(n,line-1)&&cityAt(n,line))ML_CLOSED.add(roadKey(node,d));}}}
  for(const S of ML_STATIONS){const [x,z]=mlMid(S),h=(S.plat||ML_PLAT)+(S.thr||ML_THROAT);
    for(let t=-h;t<=h;t+=8)for(const o of [-20,0,20])ML_BLOCKS.add(Math.floor((S.ax==='x'?x+t:x+o)/CH)+','+Math.floor((S.ax==='x'?z+o:z+t)/CH));
    for(const k of mlHallBlocks(S))ML_BLOCKS.add(k);}
}
// The check: what each stretch passes (level crossings, river bridges, highways over it, its tightest curve) and
// anything it mustn't touch. Results in the console (ML.report).
function mlCheck(){
  const bad=[],rows=[];
  const HWG=new Map();  // the highways' pieces by 40 m cell (each in every cell round both its ends)
  for(const H of HW_DRAW){if(H.w<=10)continue;const P=H.pts;
    for(let k=0;k<P.length-1;k++){const seg=[P[k][0],P[k][1],P[k+1][0],P[k+1][1]],cs=new Set();
      for(const [x,z] of [[seg[0],seg[1]],[seg[2],seg[3]]])for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)cs.add((Math.floor(x/40)+i)+','+(Math.floor(z/40)+j));
      for(const c of cs){if(!HWG.has(c))HWG.set(c,[]);HWG.get(c).push(seg);}}}
  const block=(cx,cz)=>{const key=cx+','+cz;
    if(!isLand(cx,cz))return 'the sea';if(CUSTOM[key])return 'a landmark';if(districtAt(cx,cz)==='green')return 'a village green';
    if(airportAt(cx,cz))return 'an airport';if(castleTouch(cx,cz))return 'the castle';if(parkwayAt(cx,cz))return 'a parkway';return null;};
  // stations: in a town or city, and their own blocks clear
  for(const S of ML_STATIONS){const [x,z]=mlMid(S),h=(S.plat||ML_PLAT)+(S.thr||ML_THROAT),cx=Math.floor(x/CH),cz=Math.floor(z/CH);
    if(!cityAt(cx,cz))bad.push(S.name+' station is not in a town or city');
    const seen=new Set();
    for(let t=-h;t<=h;t+=4)for(const o of [-16,0,16]){const px=S.ax==='x'?x+t:x+o,pz=S.ax==='x'?z+o:z+t,bx=Math.floor(px/CH),bz=Math.floor(pz/CH),k=bx+','+bz;
      if(seen.has(k))continue;seen.add(k);const w=block(bx,bz);if(w)bad.push(S.name+' station is on '+w+' ('+k+')');}
    // the streets it closes: never a country road (the only way between two places)
    for(const k of mlHallBlocks(S)){const w=block(...k.split(',').map(Number));if(w)bad.push(S.name+' station hall is on '+w+' ('+k+')');}
    if(S.id!=='gpt')for(const [node,d] of mlStStreets(S))if(ROADS&&ROADS.has(roadKey(node,d)))bad.push(S.name+' station closes a country road ('+node+')');
    for(const e in S.ends)if(S.ends[e].length>1){const p=mlEnd(S,e).p;if(!cityAt(Math.floor(p[0]/CH),Math.floor(p[1]/CH)))bad.push(S.name+': the lines split outside the town');}}
  for(const L of ML.links){const C=L.C,seen=new Set(),rivers=[],hw=[];let xing=0,skew=0,minR=1e9,minAt=null,inRiv=null;
    for(let i=0;i<C.length;i++){const [x,z]=C[i],j=Math.min(C.length-1,i+1),dx=C[j][0]-x||1e-9,dz=C[j][1]-z,dl=Math.hypot(dx,dz)||1,nx=-dz/dl,nz=dx/dl;
      // the blocks it runs through (its two tracks and the fences either side)
      for(const o of [-8,0,8]){const bx=Math.floor((x+nx*o)/CH),bz=Math.floor((z+nz*o)/CH),k=bx+','+bz;
        if(!seen.has(k)){seen.add(k);const w=block(bx,bz);if(w)bad.push(L.name+' runs through '+w+' ('+k+')');}}
      // rivers it bridges
      const v=riverAt(x,z),r=v&&v.e<0?v.R:null;if(r&&r!==inRiv)rivers.push(r.name);inRiv=r;
      if(i===C.length-1)break;
      // streets it crosses: a level crossing on every one that's there
      const [ax,az]=C[i],[bx,bz]=C[j];
      for(const [p0,p1,q0,q1,vert] of [[ax,bx,az,bz,true],[az,bz,ax,bx,false]]){const k0=Math.floor(p0/CH),k1=Math.floor(p1/CH);if(k0===k1)continue;
        const line=Math.max(k0,k1),X=line*CH,t=(X-p0)/(p1-p0),q=q0+(q1-q0)*t,n=Math.floor(q/CH),node=vert?[line,n]:[n,line],d=vert?[0,1]:[1,0];
        if(!roadLand(node,d)||!roadOpen(node,d))continue;xing++;
        const off=q-n*CH,cosA=Math.abs(vert?dx:dz)/dl;  // (how square on it crosses)
        const jn=m=>{const N=vert?[line,m]:[m,line];return (vert?[[1,0],[-1,0]]:[[0,1],[0,-1]]).some(e=>roadLand(N,e)&&roadOpen(N,e));};  // (a street joins there)
        if((off<ROADW+16&&jn(n))||(CH-off<ROADW+16&&jn(n+1)))bad.push(L.name+' crosses a street too near a junction at '+Math.round(vert?X:q)+','+Math.round(vert?q:X));
        if(cosA<0.82)skew++;if(cosA<0.5)bad.push(L.name+' crosses a street at a sharp slant at '+Math.round(vert?X:q)+','+Math.round(vert?q:X));}}
    // its tightest curve (over 20 m either side)
    for(let i=12;i<C.length-12;i+=3){const [ax,az]=C[i-12],[bx,bz]=C[i],[cx,cz]=C[i+12],a=Math.hypot(bx-ax,bz-az),b=Math.hypot(cx-bx,cz-bz),c=Math.hypot(cx-ax,cz-az),
      cr=Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax));const R=cr<1e-6?1e9:a*b*c/(2*cr);if(R<minR){minR=R;minAt=C[i];}}
    if(minR<160)bad.push(L.name+' curves too tightly ('+Math.round(minR)+' m) at '+Math.round(minAt[0])+','+Math.round(minAt[1]));
    // highways over it: every crossing of a highway's middle line (its pieces looked up by 40 m cell)
    for(let i=0;i<C.length-1;i+=2){const [ax,az]=C[i],[bx,bz]=C[Math.min(C.length-1,i+2)],ex=bx-ax,ez=bz-az;
      for(const [hx,hz,gx,gz] of HWG.get(Math.floor(ax/40)+','+Math.floor(az/40))||[]){const fx=gx-hx,fz=gz-hz,den=ex*fz-ez*fx;if(!den)continue;
        const t=((hx-ax)*fz-(hz-az)*fx)/den,u=((hx-ax)*ez-(hz-az)*ex)/den;
        if(t>=0&&t<1&&u>=0&&u<1){const ang=Math.round(Math.acos(Math.min(1,Math.abs(ex*fx+ez*fz)/Math.hypot(ex,ez)/Math.hypot(fx,fz)))*180/Math.PI);
          const at=[Math.round(ax+ex*t),Math.round(az+ez*t)];if(!hw.some(h=>Math.hypot(h[0]-at[0],h[1]-at[1])<60))hw.push([...at,ang]);}}}
    for(const h of hw)if(h[2]<55)bad.push(L.name+' meets a highway at a sharp angle ('+h[2]+'°) at '+h[0]+','+h[1]);
    L.xing=xing;L.rivers=rivers;L.hw=hw;L.minR=minR;
    rows.push(L.name+': '+(L.len/1000).toFixed(1)+' km, tightest curve '+(minR>5000?'none':Math.round(minR)+' m')+', '+xing+' level crossings'+(skew?' ('+skew+' at a slant)':'')+
      (rivers.length?', bridges '+rivers.map(n=>/^The /.test(n)?n.replace(/^The/,'the'):'the '+n).join(' and '):'')+(hw.length?', under '+hw.length+' highway'+(hw.length>1?'s':''):''));}
  // stretches running into each other away from the stations they share (lines out of the same end of a station run
  // side by side for up to 1200 m before they part: that approach gets its own tracks for each line)
  const G=new Map();
  for(const L of ML.links)for(let i=0;i<L.C.length;i+=4){if(L.A[i]<400||L.len-L.A[i]<400)continue;const [x,z]=L.C[i],k=Math.floor(x/40)+','+Math.floor(z/40);if(!G.has(k))G.set(k,[]);G.get(k).push([L,x,z,L.A[i]]);}
  // (out of the same end of a station: both still within 1200 m of it)
  const mlShare=(L,a,M,b)=>[[L.a,L.ea,a],[L.b,L.eb,L.len-a]].some(([S,e,d])=>d<1200&&[[M.a,M.ea,b],[M.b,M.eb,M.len-b]].some(([T,f,d2])=>T===S&&f===e&&d2<1200));
  const near=new Set();
  for(const [k,list] of G){const [gx,gz]=k.split(',').map(Number);
    for(const [L,x,z,a] of list)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const [M,u,w,b] of G.get((gx+i)+','+(gz+j))||[])
      if(M!==L&&Math.hypot(u-x,w-z)<12&&!mlShare(L,a,M,b)){const key=[L.name,M.name].sort().join(' / ');if(!near.has(key)){near.add(key);bad.push(key+' run into each other near '+Math.round(x)+','+Math.round(z));}}}
  ML.report=rows.join('\n')+(bad.length?'\nProblems:\n'+bad.join('\n'):'\nNo problems.');
  console.info('main lines:\n'+rows.join('\n'));if(bad.length)console.warn('main lines:',bad.join('; '));
}
// the big map: the main lines and their stations (js/worldmap.js)
function mlOnMap(g,s,d,ox,oz){
  g.lineCap='round';g.lineJoin='round';g.lineWidth=Math.max(2.5*d,9*s);
  for(const L of ML.links){const b=mlLinkBuilt(L);g.strokeStyle=b?'#7a2f3b':'#b5707b';g.setLineDash(b?[]:[6*d,5*d]);g.beginPath();L.C.forEach(([x,z],i)=>{if(i%6&&i<L.C.length-1)return;i?g.lineTo(bmX(x+ox),bmZ(z+oz)):g.moveTo(bmX(x+ox),bmZ(z+oz));});g.stroke();}  // (planned, not built yet: dashed)
  for(const S of ML_STATIONS){const [x,z]=mlMid(S),h=Math.max(4*d,((S.plat||ML_PLAT)+ML_THROAT)*s),w=Math.max(3*d,16*s),px=bmX(x+ox),pz=bmZ(z+oz);
    const jn=Object.values(S.ends).some(l=>l.length>1);
    g.fillStyle='#fff';g.strokeStyle=ML_BUILT.has(S.id)?'#7a2f3b':'#b5707b';g.lineWidth=(jn?3:2)*d;g.setLineDash([]);
    if(S.ax==='x'){g.fillRect(px-h,pz-w,2*h,2*w);g.strokeRect(px-h,pz-w,2*h,2*w);}else{g.fillRect(px-w,pz-h,2*w,2*h);g.strokeRect(px-w,pz-h,2*w,2*h);}
    if(s*CH>=4*d)bmLabel(g,S.name,px+(S.ax==='x'?0:w+6*d),pz+(S.ax==='x'?-w-8*d:0),S.id==='gpt'||jn?12:11,jn?'800':'600','#7a2f3b',S.ax==='x'?'center':'left');}
}
mlBuild();

/* ---- tickets (at Grand Pocket Terminus's counters, js/terminus.js, and every station's counter and machines, js/mltrack.js) ---- */
// every station you can go to from `from`, grouped by the line you leave on (out of the terminus: its three lines)
function mlDests(from){const seen=new Map([[from,null]]),q=[from],out=[];
  const LINE={pn:'North line',pw:'West line',pe:'East line'};
  while(q.length){const S=q.shift();for(const e in S.ends)for(const L of S.ends[e]){if(!mlLinkBuilt(L))continue;const T=L.a===S?L.b:L.a;if(seen.has(T))continue;
    const line=seen.get(S)||(from.id==='gpt'?LINE[T.id]:'Via '+T.name);seen.set(T,line);out.push([T,line]);q.push(T);}}
  return out.sort((a,b)=>a[1].localeCompare(b[1]));}
// the ticket card (the flights' "Where to?" card, js/flights.js): one row per station; a click or keys 1-9 buy
function showRailTickets(from){setTK_AT('rail');$('tickets').classList.remove('hidden');if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  const gpt=from.id==='gpt';
  $('tkNote').textContent='Train tickets from '+from.name+'. Pick where you want to go: '+(gpt?'the ticket opens the gates to the platforms.':'the guard checks it as you board.')+' It\'s good on any train that takes you there, changing on the way.';
  const rows=$('tkRows');rows.innerHTML='';
  mlDests(from).forEach(([S,line],i)=>{const b=document.createElement('button');b.className='tkrow';
    b.innerHTML='<span class="tkn">'+(i<9?i+1:'')+'</span><span><b>'+S.name+'</b><small>'+line+'</small></span><span class="tkt"></span>';
    b.addEventListener('click',()=>{showTickets(null);player.railTicket={to:S.id,name:S.name};
      toast('Ticket to '+S.name+'. '+(gpt?'Go through the gates at the back of the hall to the platforms.':'Up the steps to the platforms.'));});rows.appendChild(b);});}
const railTicketText=()=>player.railTicket?' · train ticket: '+player.railTicket.name:'';
export {ML_PLAT,ML_THROAT,ML_EXT,arc,sbend,ML_STATIONS,ML_LINKS,ML_ST,ML,ML_BUILT,ML_CLOSED,mlLinkBuilt,ML_DIR,mlCurve,
  mlMid,mlEnd,ML_BLOCKS,mlBlock,setupMainLines,mlStStreets,mlHallBlocks,mlBuild,mlCheck,mlOnMap,mlDests,
  showRailTickets,railTicketText};

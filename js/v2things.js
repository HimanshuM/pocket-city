/* ---------- world v2: everyday things on Sunset Cay (things to use, the phone, people to talk to) ---------- */
import {terrainArt} from './groundcover.js';
import {$,R0,clamp,pick,rng,wrapA} from './util.js';
import {wrapCX,wrapCZ} from './worldplan.js';
import {clockStr} from './cruise.js';
import {oBoxMake} from './collision.js';
import {signText} from './depots.js';
import {player} from './player.js';
import {dayT,night,setDayT} from './daynight.js';
import {keys} from './input.js';
import {showBigMap} from './worldmap.js';
import {rain,storm,weatherNow} from './weather.js';
import {fadeEl,fading,setFading} from './interiors.js';
import {TK_AT,setTK_AT,showTickets} from './flights.js';
import {sleep,toast} from './save.js';
import {v2Dist,v2H} from './v2.js';
import {RD_HW,RD_NODES,rdSurf} from './v2roads.js';
import {TUN} from './v2tunnel.js';
import {PV_W,TW_BLD,TW_ZEB,edgeAt,twFrame,twPave} from './v2town.js';
import {CK_HOME} from './v2coral.js';
import {AZ_PPL,azMenu,azfStill} from './v2azure.js';
import {WD_BOARDS,WD_CAFE,WD_SHOP,WD_TICKET,wdBuyTicket,wdTicket} from './v2wild.js';
import {SHOP_DEF,WALLET,money,shopBuy,shopPlan,shopTitle,shopW,showShop} from './v2shops.js';
import {TF} from './v2folk.js';
import {HOTEL,htW,yf} from './v2hotel.js';
import {CA_THINGS} from './v2castle.js';
import {SEA_FINDS,SEA_FOUND} from './v2sea.js';
import {BEACH,JETTIES,ferryNext,lightKeeper} from './index.js';  // (files loaded later: index.js runs every module in order)
// Plan foundation 8 (docs/world-v2-plan.md): one list of things you can use, each with an E prompt and a panel on
// the tickets card (TK_AT 'panel': the game pauses, E or Esc closes it, number keys pick a row; the card's #tkBody
// holds a page: a newspaper, a computer's screen, a sign's text, someone talking).
//   - THINGS: {kind, x, z, y, r (reach), h (facing), name, use(), draw?(k: builds it in its tile, in its own frame)}:
//     newspaper boxes along the town's streets (The Cay Gazette), today's paper on the hotel lobby's table, the guest
//     computer in the lobby (an island guide, ferry times, the weather, the paper, the hotel), and signs to read (a
//     welcome board by the jetty, the tunnel's, the reef's on the hotel's beach). Drawn by the tile they're in
//     (thingsDraw, from v2Chunk; the hotel's are part of its own build).
//   - The phone (P, showPhone): messages, your purse and bag, the weather, the ferry, the map. It works anywhere.
//   - People to talk to: E by someone walking in the town (talkNear) stops them; they turn to you and chat (talk):
//     tips on what to do, the next ferry, what they're up to. While you talk their walk is held (p.talk, tfTick).
// The paper and the people's words are made from what's going on: the weather, the clock, the ferry, the pearls.

/* the card */
const tap=()=>'Press E';
function panel(title,note,body,rows){setTK_AT('panel');const el=$('tickets');el.classList.remove('hidden');el.querySelector('h2').textContent=title;
  if(document.pointerLockElement)document.exitPointerLock();for(const k in keys)keys[k]=false;
  $('tkNote').textContent=note||'';$('tkBody').innerHTML=body||'';const R=$('tkRows');R.innerHTML='';
  rows.forEach(([label,sub,fn],i)=>{const b=document.createElement('button');b.className='tkrow';
    b.innerHTML='<span class="tkn">'+(i+1)+'</span><span><b>'+label+'</b>'+(sub?'<small>'+sub+'</small>':'')+'</span><span class="tkt"></span>';b.addEventListener('click',fn);R.appendChild(b);});
  $('tkBody').scrollTop=0;}
const close=()=>showTickets(null);

/* what's going on: words for the paper, the screens and the people */
const nextFerry=()=>clockStr(ferryNext(JETTIES[1]));
const ferryTimes=n=>{const t0=ferryNext(JETTIES[1]),o=[];for(let i=0;i<n;i++)o.push(clockStr(t0+i*180));return o;};  // (every 3 hours: FERRY.loop / 4 game minutes)
const pearls=()=>SEA_FINDS.filter(f=>f.kind==='pearl'&&SEA_FOUND.has(f.id)).length;
const pearlN=()=>SEA_FINDS.filter(f=>f.kind==='pearl').length;
const partOfDay=()=>night>0.6?'night':dayT<0.45?'morning':dayT<0.7?'afternoon':'evening';
const weatherWords=()=>({clear:storm>0?'stormy':'sunny',rain:'rainy',storm:'stormy',fog:'foggy'})[weatherNow()]||'sunny';
const shopNames=()=>[...new Set(TW_BLD.filter(B=>B.shop).map(B=>B.shop[0]))];

/* The Cay Gazette: today's paper, the same all day (its stories picked by the day), headlines from what's happening */
function gazette(){const day=Math.floor((Date.now()/864e5))%997,r=rng(day*13+5),w=weatherNow(),found=pearls(),chest=SEA_FOUND.has('chest');
  const lead=found>=pearlN()?['Every last pearl found!','A diver has found all '+pearlN()+' of the reef\'s pearls. "I\'d hoped there were more," said a local fisherman.']
    :found?[found+' of '+pearlN()+' reef pearls now found','Divers off the hotel\'s cove have found '+found+' of the pearls said to lie in the oysters of Sunset Reef. Three to nine metres down, among the corals: take a deep breath and look closely.']
    :['Pearls on the reef, say fishermen','Old hands at the harbour swear there are '+pearlN()+' pearls in the oysters of Sunset Reef, off the hotel\'s cove. Swim out, dive down (Shift), and keep an eye on your air.'];
  const weather={clear:['Sunshine all day','Clear skies over the cay: a day for the beach and the rooftop pool.'],rain:['Showers sweep in','Rain on and off today. The shops of Market Street stay dry, and so does the Ridge Tunnel.'],
    storm:['Storm over the cay','Thunder and heavy rain: ferries may be a bumpy ride. Stay off the ridge in lightning.'],fog:['Fog in the harbour','A thick morning fog should burn off by mid-morning. Drivers: lights on.']}[w];
  const shops=shopNames(),sh=pick(shops.length?shops:['CAFE'],r).toLowerCase();
  const pool=[['Bakery\'s coconut loaf takes the prize','The judges called it "the best thing on the island since the ferry".'],
    ['Lift celebrates a year without getting stuck','The Sunset Cay Hotel\'s glass lift rides up the sea side to the roof terrace. Press E at any floor to call it.'],
    ['Tunnel drivers: lights on, please','The Ridge Tunnel runs 190 metres under Sunset Ridge. It\'s lit day and night, but the council asks for headlights all the same.'],
    ['Record week for board hire','The surf shop says the south-east swell has never been better.'],
    ['Lost dog found asleep on roundabout','Biscuit, a terrier, was returned home after a nap among the flowers by the jetty.'],
    ['Ice cream sales up','"It\'s the sunshine," said the ice cream parlour. "And the knickerbocker glory."'],
    ['Wreck still a mystery','The old fishing boat on the sea floor past the reef\'s edge sank before anyone can remember. '+(chest?'A diver has since found its chest of coins.':'Some say its chest is still down there.')],
    ['Hire cars by the jetty','Cay Car Hire has four cars ready by the ferry. "Bring them back with petrol," says the owner, "or don\'t bring them back at all."'],
    ['New '+sh+' window display','Shoppers stopped to look at the '+sh+'\'s new window on Market Street this week.'],
    ['Pocket City "too busy", say visitors','Day trippers from Pocket Island say the cay\'s pace suits them better.']];
  const side=[];const used=new Set();while(side.length<4){const i=Math.floor(r()*pool.length);if(!used.has(i)){used.add(i);side.push(pool[i]);}}
  return '<div class="paper"><div class="mast">The Cay Gazette</div><div class="dl">Sunset Cay\'s own paper · '+clockStr(dayT*1440)+' edition · 40p</div>'
    +'<h3>'+lead[0]+'</h3><p>'+lead[1]+'</p>'
    +'<div class="cols"><div><h4>'+weather[0]+'</h4><p>'+weather[1]+'</p></div><div><h4>Ferries to East Point</h4><p>Every three hours from the jetty. Next: '+ferryTimes(3).join(', ')+'.</p></div>'
    +side.map(([h,t])=>'<div><h4>'+h+'</h4><p>'+t+'</p></div>').join('')+'</div></div>';}
function readPaper(){panel('Newspaper','',gazette(),[['Fold it up','',close]]);}

/* the hotel's guest computer: a few pages */
function computer(page){const pages={
    guide:['Island guide','<h3>Sunset Cay</h3><p><b>The harbour town</b> is by the ferry jetty in the west: '+shopNames().length+' shops along Market Street, Harbour Lane and Hill Road. Walk straight into any of them.</p><p><b>This hotel</b> is on the coast road above the cove, in the south. Take the glass lift to the roof terrace for the pool and the bar.</p><p><b>The Ridge Tunnel</b> takes the Hill Road east under Sunset Ridge. Climb the ridge for the view.</p><p><b>Sunset Reef</b> is just off our beach: swim out and dive (Shift). Corals, fish, pearls, and an old wreck at the reef\'s edge.</p>'],
    ferry:['Ferry times','<h3>Ferries to East Point</h3><p>From the jetty in the harbour town, every three hours. The crossing takes about five hours.</p><table>'+ferryTimes(5).map((t,i)=>'<tr><td>'+(i?'Then':'Next')+'</td><td><b>'+t+'</b></td></tr>').join('')+'</table>'],
    weather:['Weather','<h3>Now: '+weatherWords()+'</h3><p>'+({clear:'Clear and bright. A good day for the reef: the water\'s calm.',rain:'Showers about. They come and go in a few minutes.',storm:'Thunderstorms. Lightning over the ridge.',fog:'Fog. It usually lifts by mid-morning.'})[weatherNow()]+'</p><p>Sea: '+(rain>0.5?'choppy':'calm')+'. Sunset at about 19:00.</p>'],
    news:['The Cay Gazette',null],
    hotel:['The hotel','<h3>Sunset Cay Hotel</h3><table><tr><td>Lobby</td><td>Reception, the bar, the pool terrace</td></tr><tr><td>Floors 1-5</td><td>Guest rooms, sea views</td></tr><tr><td>Roof</td><td>Pool, loungers, the rooftop bar</td></tr></table><p>The lift is the glass one on the sea side: E at its doors on any floor.</p>']};
  const rows=Object.entries(pages).filter(([k])=>k!==page).map(([k,[t]])=>[t,'',()=>computer(k)]);rows.push(['Log off','',close]);
  if(!page){panel('Guest computer','Sunset Cay Hotel · free for guests (and anyone else)','<div class="screen"><h3>Welcome</h3><p>What would you like to look at?</p></div>',rows);return;}
  const [t,html]=pages[page];panel('Guest computer',t,page==='news'?gazette():'<div class="screen">'+html+'</div>',rows);}

/* signs */
const SIGNS={welcome:['Welcome to Sunset Cay','<h3>Welcome to Sunset Cay</h3><p>The harbour town is right ahead: shops, cafés and the tavern on Market Street and Harbour Lane.</p><p>Hire cars are by the jetty. The coast road goes all the way round the island; the hotel is on it, in the south.</p><p>Ferries to East Point every three hours. Next: <b>'+'${F}'+'</b>.</p>'],
  tunnel:['Ridge Tunnel','<h3>Ridge Tunnel</h3><p>190 metres under Sunset Ridge. Lit day and night.</p><p>Headlights on, please. No stopping in the tunnel. Walkers: keep to the walkways.</p>'],
  reef:['Sunset Reef','<h3>Sunset Reef</h3><p>Corals, fish and an old wreck, three to nine metres down, just off this beach.</p><p>Swim out and hold Shift to dive, Space to come up. Watch your air!</p><p>Divers say there are pearls in some of the oysters. '+'${P}'+'</p>']};
function readSign(id){const [t,h]=SIGNS[id];panel(t,'','<div class="board">'+h.replace('${F}',nextFerry()).replace('${P}',pearls()?pearls()+' of '+pearlN()+' found so far.':'')+'</div>',[['Done','',close]]);}

/* where they are */
const gy=(x,z)=>Math.max(v2H(x,z),rdSurf(x,z)??-1e9,twPave(x,z)??-1e9);
const THINGS=(()=>{const T=[];
  // newspaper boxes: by the building fronts, a few metres from a zebra, both sides of town (clear of doors)
  const doors=TW_BLD.map(B=>{const dx=B.shop?shopPlan(B).dx:clamp(B.door,-B.w/2+1,B.w/2-1);return [B.x+dx*B.c+B.d/2*B.s,B.z-dx*B.s+B.d/2*B.c];});
  for(const Z of TW_ZEB){if(T.length>=7)break;for(const sg of [1,-1])for(const ds of [4,-4,7,-7]){if(T.length>=7||T.some(t=>t.kind==='paper'&&Math.hypot(t.x-Z.x,t.z-Z.z)<70))continue;
      const p=edgeAt(Z.E,Z.s+ds),o=RD_HW+PV_W-0.45,x=p.x+sg*p.nx*o,z=p.z+sg*p.nz*o;if(twPave(x,z)===null||doors.some(([a,b])=>Math.hypot(a-x,b-z)<2.6))continue;
      T.push({kind:'paper',x,z,y:twPave(x,z),r:1.4,h:Math.atan2(-sg*p.nx,-sg*p.nz),name:'read the newspaper',use:readPaper,draw:drawPaperBox});}}
  // the hotel's: today's paper on the lobby table, the guest computer
  {const [x,z]=htW(3.2,1);T.push({kind:'paper',x,z,y:yf(0),r:1.6,name:'read the newspaper',use:readPaper});}
  {const [x,z]=htW(14.2,-3);T.push({kind:'computer',x,z,y:yf(0),r:1.4,name:'use the computer',use:()=>computer(null)});}
  // signs: by the jetty road's turning circle, before the tunnel's west mouth, on the hotel's beach
  {const N=RD_NODES.jt,x=N.x+2,z=N.z+15;T.push({kind:'sign',id:'welcome',x,z,y:gy(x,z),r:2.2,h:Math.PI,name:'read the sign',use:()=>readSign('welcome'),draw:drawSign,title:'WELCOME TO SUNSET CAY'});}
  for(const b of WD_BOARDS)T.push({kind:'sign',x:b.x,z:b.z,y:b.y,r:2.2,h:0,name:'read the board',use:()=>panel(b.title,'','<div class="board">'+b.html+'</div>',[['Done','',close]])});  // (the safari park's lookouts: js/v2wild.js)
  {const x=TUN.P0-32,z=TUN.zc-8.5;T.push({kind:'sign',id:'tunnel',x,z,y:gy(x,z),r:2.2,h:0,name:'read the sign',use:()=>readSign('tunnel'),draw:drawSign,title:'RIDGE TUNNEL'});}
  {let x=HOTEL.x,z=HOTEL.z;for(let i=0;i<300&&v2Dist(x,z)>18;i++){x-=HOTEL.s;z-=HOTEL.c;}x+=HOTEL.c*14;z-=HOTEL.s*14;
    T.push({kind:'sign',id:'reef',x,z,y:gy(x,z),r:2.2,h:HOTEL.h,name:'read the sign',use:()=>readSign('reef'),draw:drawSign,title:'SUNSET REEF'});}
  T.push(...CA_THINGS);  // (and what there is to find at the castle's ruins: js/v2castle.js)
  for(const t of T)t.tile=Math.floor(t.x/80)+','+Math.floor(t.z/80);
  // your bed on Coral Key: sleep and save (js/v2coral.js, js/save.js)
  if(CK_HOME)T.push({kind:'bed',x:CK_HOME.bed[0],z:CK_HOME.bed[1],y:CK_HOME.bed[2],r:1.8,h:0,name:'sleep and save the game',use:()=>sleep('coral')});
  return T;})();
// built in a thing's own frame (front +z): a newspaper box; a board on two posts with its name in lights
function drawPaperBox(t,k){const P=k.P,G=k.G,y=t.y;
  P.box(0,y,0,0.56,0.95,0.44,0x2a6fa8);P.box(0,y+0.95,0,0.6,0.08,0.48,0x1f5486);P.box(0,y+0.5,0.215,0.44,0.34,0.02,0xdfe8ee);P.box(0,y+0.52,0.225,0.36,0.26,0.01,0xf4efe3);
  signText(G,'NEWS',0,y+0.84,0.235,0.022,0xfff4dc,'+z');k.boxes.push(oBoxMake(t.x,t.z,t.h,0.3,0.24,y+1.05,y-0.1));}
function drawSign(t,k){const P=k.P,G=k.G,y=t.y,w=Math.max(2.2,t.title.length*4*0.035+0.5);
  for(const s of [-1,1])P.cyl(s*(w/2-0.15),y-0.3,0,0.06,2.6,0x3e444c,6);
  P.box(0,y+1.15,0,w,1.05,0.1,0x1b6f69);P.box(0,y+1.22,0.04,w-0.16,0.91,0.04,0x23a39a);
  if(terrainArt&&(t.id==='trail'||t.id==='summit')){
    for(const side of [-1,1]){
      P.box(side*(w/2-.15),y-.28,-.024,.152,2.61,.153,0x825530);
      P.box(side*(w/2-.036),y+1.15,.065,.076,1.05,.052,0x966439);
      for(const h of [1.22,2.12])P.box(side*(w/2-.036),y+h,.093,.035,.036,.012,0xd2bf98);
    }
    P.box(0,y+2.18,0,w+.16,.09,.23,0x996c42);
    P.box(0,y+1.11,0,w+.06,.08,.16,0x825530);
    if(t.id==='summit'){
      P.box(0,y+1.22,-.055,w-.42,.91,.04,0x1b746a);
      signText(G,'LONE PEAK',0,y+1.9,-.08,.039,0xfff4dc,'-z');
      signText(G,t.title.slice(10),0,y+1.38,-.08,.027,0xf4cf83,'-z');
      for(const side of [-1,1])P.box(side*.53,y+1.44,-.083,.36,.018,.01,0xf4cf83);
    }
    // Mountain emblem between the heading and the existing interaction hint.
    for(const x of [-.18,.13]){
      const h=x<0?.16:.23;
      for(const s of [-1,1])G.tube(x+s*.23,y+1.53,.067,x,y+1.53+h,.067,.016,.016,0xffce79,5);
    }
  }
  signText(G,t.title,0,y+1.95,0.065,0.035,0xfff4dc,'+z');signText(G,'PRESS E TO READ',0,y+1.35,0.065,0.02,0xd8f3f0,'+z');
  k.boxes.push(oBoxMake(t.x,t.z,t.h,w/2,0.12,y+2.3,y-0.1));}
function thingsDraw(k,cx,cz){const key=wrapCX(cx)+','+wrapCZ(cz),X=k.ox+(wrapCX(cx)-cx)*80,Z=k.oz+(wrapCZ(cz)-cz)*80;
  for(const t of THINGS){if(!t.draw||t.tile!==key)continue;twFrame([k.P,k.G],t.x-X,t.z-Z,t.h,()=>t.draw(t,k));}}

/* talking: someone in the town's crowd near you stops, turns to you and chats */
const NAMES=['Maya','Tom','Priya','Jonas','Rosa','Ade','Lena','Sam','Iris','Kofi','Nell','Ravi','Bea','Owen','Lucia','Hal','June','Theo','Amara','Finn'];
const TALK={p:null};
function talkNear(){const p=player;if(p.car||p.swim||p.inside||p.sit||p.bus||p.ship||p.taxi||!TF.on)return null;let best=null,bd=1.9;
  for(const q of TF.people){if(q.hidden||q.zb||Math.abs(q.y-p.y)>1)continue;const d=Math.hypot(q.x-p.x,q.z-p.z);if(d<bd){bd=d;best=q;}}return best;}
function talk(q,said){TALK.p=q;q.talk=true;if(!q.name)q.name=pick(NAMES,R0);if(q.mood===undefined)q.mood=R0();
  const shops=shopNames(),sh=q.errand||(q.errand=pick(shops.length?shops:['CAFE'],R0)),item=SHOP_DEF[sh]?pick(SHOP_DEF[sh].items,R0)[0].toLowerCase():'a few things';
  const hello=said||pick({morning:['Morning!','Good morning! Lovely '+weatherWords()+' start, isn\'t it?','Oh, hello! Up early?'],afternoon:['Afternoon!','Hello there! '+(weatherNow()==='clear'?'Hot one today.':'Not much of a beach day, is it?'),'Hi! Enjoying the island?'],
    evening:['Evening!','Hello! The sunset from the hotel roof is something, you know.','Hi there. Off out tonight?'],night:['Oh! You gave me a fright.','Bit late for a stroll, isn\'t it?','Evening. Or morning, I suppose.']}[partOfDay()],R0);
  const tips=tipList(shops);
  const opts=[['Any tips for things to do?','',()=>talk(q,pick(tips,R0))],['When\'s the next ferry?','',()=>talk(q,'Every three hours from the jetty. The next one\'s at '+nextFerry()+', I think. Don\'t miss it: the one after is three hours later!')],
    ['What are you up to?','',()=>talk(q,pick(['Just popping to the '+sh.toLowerCase()+' for '+item+'.','Nothing much! Walking off lunch.','Heading home. My feet are killing me.','Off to the '+sh.toLowerCase()+'. Then the beach, if it stays '+weatherWords()+'.'],R0))],
    ['Bye!','',()=>talk(q,'BYE')]];
  if(said==='BYE'){panel(q.name,'','<div class="say">'+pick(['See you around!','Bye! Enjoy the cay.','Take care!','Bye now!'],R0)+'</div>',[['Walk on','',close]]);return;}
  panel(q.name,'','<div class="say">'+hello+'</div>',opts);}

/* the staff and customers of places: the shops' still people (B.ppl: staff behind the counter, seated customers)
   and the hotel's (HOTEL.ppl: receptionists, the lobby's and the roof's bar staff, guests); E by one (or at a shop's
   counter) and they talk. Each keeps the same name (nameAt, from where they are). */
const tipList=shops=>['Have you been up to the hotel\'s roof terrace? Take the glass lift: the view over the cove is wonderful.',
  'Swim out off the hotel\'s beach and dive. The reef\'s full of fish, and they say there are pearls in the oysters.',
  'Drive the Hill Road east, through the Ridge Tunnel. Then climb the ridge on foot for the best view on the island.',
  'The '+pick(shops.length?shops:['CAFE'],R0).toLowerCase()+' on Market Street is lovely. Go and have a look.',
  'There\'s an old wreck past the edge of the reef. Nobody knows when it went down.',
  'You can hire a car by the jetty and drive the coast road all the way round. Takes no time at all.'];
const nameAt=(x,z)=>NAMES[Math.abs(Math.floor(x*7.3)+Math.floor(z*13.1))%NAMES.length];
const HOTEL_DRINKS=[['Sunset spritz',7.5,'A sunset spritz, orange and fizzy.'],['Island ale',5,'A pint of the island ale.'],['Coconut cooler',4.5,'A coconut cooler with a paper umbrella.'],['Coffee',3,'A strong black coffee.']];
// everyone in a place near you: {x, z, y (their floor), where, role, B (a shop)}
function placePeople(){const p=player,out=[];
  for(const B of TW_BLD){if(!B.ppl||Math.hypot(B.x-p.x,B.z-p.z)>25)continue;
    for(const [u,v,,,pose,uni] of B.ppl){const [x,z]=shopW(B,u,v);out.push({x,z,y:B.y0,where:'shop',B,role:uni?'staff':'customer'});}}
  if(HOTEL.built&&Math.hypot(HOTEL.x-p.x,HOTEL.z-p.z)<60)for(const q of HOTEL.ppl){const [x,z]=htW(q.u,q.v),y=q.pose==='sit'?q.y-0.45:q.y,g=Math.abs(y-yf(0))<0.3;
    const low=y<yf(0)-1;  // (under the lobby: the cinema's desk and its audience, js/v2hotelb.js)
    out.push({x,z,y,where:'hotel',role:low?(q.uni?'cinema':'viewer'):!q.uni?'guest':g?(q.v>3?'reception':'bar'):'roofbar'});}
  {const K=lightKeeper();if(K&&Math.hypot(K.x-p.x,K.z-p.z)<25)out.push({x:K.x,z:K.z,y:K.y,where:'light',role:'keeper'});}  // (the lighthouse's keeper: js/v2light.js)
  // the beach's still people (js/v2beach.js): the bar's staff, the lifeguard, everyone lying, sitting or at the bar
  if(BEACH.on)for(const q of BEACH.ppl){if(!q.vis||!q.placed||!q.beach.near)continue;const g=q.man.g.position;if(Math.abs(g.x-p.x)>25||Math.abs(g.z-p.z)>25)continue;
    out.push({x:q.kind==='sun'?g.x+Math.sin(q.h)*(q.back?0.85:-0.85):g.x,z:q.kind==='sun'?g.z+Math.cos(q.h)*(q.back?0.85:-0.85):g.z,y:q.y,where:'beach',q,role:q.kind==='staff'?'beachbar':q.kind==='guard'?'lifeguard':'beachgoer'});}
  // Azure Isle's resorts (js/v2azure.js): reception, the pool bars' barmen, the restaurants' waiters, guests
  for(const o of AZ_PPL.concat(azfStill()))if(Math.abs(o.x-p.x)<25&&Math.abs(o.z-p.z)<25)out.push(o);
  return out;}
function staffNear(){const p=player;if(p.car||p.swim||p.sit||p.bus||p.ship||p.taxi)return null;let best=null,bd=1e9;
  for(const o of placePeople()){const d=Math.hypot(o.x-p.x,o.z-p.z),reach=o.role==='guest'||o.role==='azguest'||o.role==='wdvisitor'||o.role==='customer'||o.role==='viewer'||o.role==='beachgoer'?1.6:o.role==='lifeguard'?3.2:2.7;if(d<reach&&Math.abs(o.y-p.y)<1.2&&d<bd){bd=d;best=o;}}return best;}
const ROLE_AT={keeper:'the lighthouse keeper',beachbar:'at the beach bar',lifeguard:'the lifeguard',beachgoer:'',cinema:'at the cinema\'s desk',viewer:'',reception:'at reception',bar:'at the bar',roofbar:'at the rooftop bar',staff:'',customer:'',guest:''};
function staffHint(tp){const o=staffNear();if(!o)return null;const at=o.at??ROLE_AT[o.role];return tp+' to talk to '+nameAt(o.x,o.z)+(at?' '+at:'');}
function staffTalk(o){if(o.where==='park')return parkTalk(o);if(o.where==='resort')return o.role==='azguest'?resortGuestTalk(o):o.role==='azdesk'?resortDesk(o):resortTalk(o);if(o.role==='staff')return shopTalk(o.B);if(o.role==='customer')return customerTalk(o);if(o.role==='reception')return receptionTalk(o);if(o.role==='guest')return guestTalk(o);if(o.role==='cinema')return cinemaTalk(o);if(o.role==='lifeguard')return lifeguardTalk(o);if(o.role==='keeper')return keeperTalk(o);if(o.role==='beachgoer')return beachTalk(o);if(o.role==='viewer')return viewerTalk(o);return barTalk(o);}
const byeRow=nm=>['Bye!','',()=>panel(nm,'','<div class="say">'+pick(['See you!','Bye now!','Take care!','Come back soon!'],R0)+'</div>',[['Walk on','',close]])];
// a shop's staff (also E at its counter): buy from the menu, a recommendation you can buy there and then, how business is, tips
function shopTalk(B,said){const st=B.ppl.find(q=>q[5]),[sx,sz]=st?shopW(B,st[0],st[1]):[B.x,B.z],nm=nameAt(sx,sz)+' · '+shopTitle(B),def=SHOP_DEF[B.shop[0]];
  const hello=said||pick({morning:['Morning! Welcome to the '+shopTitle(B).toLowerCase()+'.','Good morning! What can I do for you?'],afternoon:['Hello! What can I get you?','Hi there, welcome in!'],
    evening:['Evening! We\'re open a while yet.','Hello! What can I get you?'],night:['Late one, isn\'t it? What can I get you?','Night owl? Come in!']}[partOfDay()],R0);
  const rec=()=>{const it=pick(def.items,R0);panel(nm,'You have '+money(WALLET.cash)+'.','<div class="say">'+pick(['You have to try the ','Everyone loves the ','My favourite\'s the '],R0)+it[0].toLowerCase()+'. '+it[2]+' Only '+money(it[1])+'.</div>',
    [['I\'ll have that',money(it[1]),()=>{if(shopBuy(it))shopTalk(B,pick(['Here you go! Enjoy.','There you are. Anything else?','Lovely, thank you!'],R0));}],['Not today','',()=>shopTalk(B,'No problem! Anything else?')],byeRow(nm)]);};
  const biz=()=>weatherNow()==='rain'||weatherNow()==='storm'?'Quiet, with this weather. People run in to get out of the rain, mind.':night>0.6?'Nearly time to close. It\'s been a long day!':
    pick(['Busy! The ferry brings people over every three hours.','Not bad at all. The hotel guests keep us going.','Steady. It\'s always busier when the sun\'s out.'],R0);
  panel(nm,'','<div class="say">'+hello+'</div>',[['I\'d like to buy something','',()=>showShop(B)],['What do you recommend?','',rec],['How\'s business?','',()=>shopTalk(B,biz())],
    ['Anything to do round here?','',()=>shopTalk(B,pick(tipList(shopNames()),R0))],byeRow(nm)]);}
function customerTalk(o,said){const nm=nameAt(o.x,o.z),def=SHOP_DEF[o.B.shop[0]],it=def?pick(def.items,R0)[0].toLowerCase():'coffee';
  panel(nm,'','<div class="say">'+(said||pick(['Mmm. Have you tried the '+it+'? It\'s lovely.','I come here every day. Best '+it+' on the island.','Just watching the world go by.','Oh, hello! Are you on holiday too?'],R0))+'</div>',
    [['Anything to do round here?','',()=>customerTalk(o,pick(tipList(shopNames()),R0))],byeRow(nm)]);}
function guestTalk(o,said){const nm=nameAt(o.x,o.z);
  panel(nm,'Hotel guest','<div class="say">'+(said||pick(['We\'re here for the week. Have you been out to the reef? Incredible!','The view from the roof at sunset... you have to see it.','Shh, I\'m on holiday. Only joking! Hello.','Lovely hotel. The lift\'s made of glass, did you see?'],R0))+'</div>',
    [['Anything to do round here?','',()=>guestTalk(o,pick(tipList(shopNames()),R0))],byeRow(nm)]);}
// the hotel's reception: a room for the night (you sleep till morning), the hotel, the lift
function receptionTalk(o,said){const nm=nameAt(o.x,o.z)+' · Reception',room=300+Math.floor(R0()*17)+1;
  const book=()=>panel(nm,'You have '+money(WALLET.cash)+'.','<div class="say">Of course! A sea-view room on the third floor is '+money(45)+' a night, breakfast included.</div>',
    [['Yes please',money(45),()=>{if(shopBuy(['Room key',45,'Room '+room+', with a view of the cove.'])){close();hotelSleep(room);}}],['Maybe later','',()=>receptionTalk(o,'No problem. We\'re here all night.')],byeRow(nm)]);
  panel(nm,'Sunset Cay Hotel','<div class="say">'+(said||pick({morning:['Good morning, welcome to the Sunset Cay Hotel! How can I help?'],afternoon:['Good afternoon! How can I help?'],evening:['Good evening, welcome! How can I help?'],night:['Good evening. Can I help at all?']}[partOfDay()],R0))+'</div>',
    [['A room for the night, please','',book],['What is there to do here?','',()=>receptionTalk(o,'There\'s the pool on the terrace, the bar just there, and the roof terrace with a pool and a bar of its own. And the reef\'s just off our beach!')],
      ['Where\'s the lift?','',()=>receptionTalk(o,'The glass one, on the sea side behind you. Press E at its doors on any floor.')],byeRow(nm)]);}
// a bar: a drinks menu, a chat
function barTalk(o,said){const nm=nameAt(o.x,o.z)+(o.role==='roofbar'?' · Rooftop bar':o.role==='beachbar'?' · Beach bar':' · Lobby bar'),menu=o.role==='beachbar'?BEACH_DRINKS:HOTEL_DRINKS;
  panel(nm,'You have '+money(WALLET.cash)+'.','<div class="say">'+(said||pick(['What can I get you?','Hi! What are you having?','Evening! Or is it afternoon? What can I get you?'],R0))+'</div>',
    [...menu.map(d=>[d[0],money(d[1]),()=>{if(shopBuy(d))barTalk(o,pick(['Coming right up!','There you go. Cheers!','Enjoy!'],R0));}]),
      ['How long have you worked here?','',()=>barTalk(o,pick(['Six summers! I came for one and never left.','Since the hotel opened. I\'ve seen the lift break down twice.','Two years. Best view of any bar on the island.'],R0))],byeRow(nm)]);}
// Azure Isle's resorts: the menu at a restaurant or pool bar, a villa for the night at reception (you sleep till morning), guests
function resortTalk(o,said){const S=o.S,bar=o.role==='azbar',nm=nameAt(o.x,o.z)+' · '+(bar?S.title+' pool bar':S.rest);
  panel(nm,'You have '+money(WALLET.cash)+'.','<div class="say">'+(said||pick(bar?['What can I get you?','Hi! Something cold?','Nice day for the pool, isn\'t it?']:['Welcome to '+S.rest+'! What would you like?','Hello! Table by the sea? Sit anywhere you like.','Hi there! The fish came in this morning.'],R0))+'</div>',
    [...azMenu(o).map(d=>[d[0],money(d[1]),()=>{if(shopBuy(d))resortTalk(o,pick(['Coming right up!','Enjoy!','Excellent choice.','There you go!'],R0));}]),
      ['Can I stay here tonight?','',()=>resortDesk(o,'We have a villa free! By the sea, with its own plunge pool: '+money(80)+' a night, breakfast included.')],byeRow(nm)]);}
function resortDesk(o,said){const S=o.S,nm=nameAt(o.x,o.z)+' · '+S.title,n=1+Math.floor(R0()*12);
  panel(nm,'You have '+money(WALLET.cash)+'.','<div class="say">'+(said||pick(['Welcome to '+S.title+'! How can I help?','Hello, and welcome! How can I help you?'],R0))+'</div>',
    [['A villa for the night, please',money(80),()=>{if(shopBuy(['Villa key',80,'Villa '+n+' at '+S.title+', with its own plunge pool.'])){close();hotelSleep('villa '+n+' at '+S.title);}}],
      ['What is there to do here?','',()=>resortDesk(o,'The pool and the bar are just behind me, '+S.rest+' is down by the beach, and the beach is all ours. There\'s a helicopter up by Bay Road, if you fly!')],byeRow(nm)]);}
function resortGuestTalk(o,said){const S=o.S,nm=nameAt(o.x,o.z);
  panel(nm,S.title+' guest','<div class="say">'+(said||pick(['This is the life. I\'m not moving all day.','Have you eaten at '+S.rest+'? Get the fish.','We come back every year. The sunsets here!','Shh, I\'m on holiday. Only joking! Hello.','The water\'s lovely. Go on, jump in!'],R0))+'</div>',
    [['Anything to do round here?','',()=>resortGuestTalk(o,pick(tipList(shopNames()),R0))],byeRow(nm)]);}
// Wildwood Safari Park (js/v2wild.js): the ticket desk (a day ticket opens the turnstiles), the Acacia Café, the gift shop, the gatekeeper, visitors
function parkTalk(o,said){const nm=nameAt(o.x,o.z),r=o.role,ok=wdTicket();
  if(r==='wdtix')return panel(nm+' · Tickets','You have '+money(WALLET.cash)+'.','<div class="say">'+(said||(ok?pick(['You\'re all set for today! The turnstiles are by the main gates.','Back again? Your ticket\'s good till midnight.'],R0):pick(['Welcome to Wildwood! A day ticket is '+money(WD_TICKET[1])+'.','Hello! One for the park? '+money(WD_TICKET[1])+' for the whole day.'],R0)))+'</div>',
    [...(ok?[]:[['A day ticket, please',money(WD_TICKET[1]),()=>{if(shopBuy(WD_TICKET)){wdBuyTicket();parkTalk(o,'Here you are! Show it at the turnstiles by the main gates. Have a wild day!');}}]]),
      ['When are you open?','',()=>parkTalk(o,'Nine in the morning till six in the evening, every day. The café shuts when we do.')],
      ['What is there to see?','',()=>parkTalk(o,pick(['It\'s a big island! Paths, lookouts... and the animals, of course. Keep your eyes open.','Go through the gates and keep walking. You\'ll see.','Take the guidebook from the shop if you like to know what you\'re looking at.'],R0))],byeRow(nm)]);
  if(r==='wdcafe'||r==='wdshop'){const menu=r==='wdcafe'?WD_CAFE:WD_SHOP,t=nm+(r==='wdcafe'?' · Acacia Café':' · Gift shop');
    return panel(t,'You have '+money(WALLET.cash)+'.','<div class="say">'+(said||pick(r==='wdcafe'?['What can I get you?','Hungry? The burgers are big.','Hello! Something cold?']:['Have a look round!','The soft elephants are our best seller.','Hello! Everything\'s made on the islands.'],R0))+'</div>',
      [...menu.map(d=>[d[0],money(d[1]),()=>{if(shopBuy(d))parkTalk(o,pick(['There you go!','Enjoy!','Thank you!'],R0));}]),byeRow(nm)]);}
  if(r==='wdgate')return panel(nm+' · The gates','','<div class="say">'+(said||(ok?pick(['Ticket? Lovely. In you go, and stay on the paths!','Enjoy the park! Mind the animals.'],R0):pick(['You\'ll need a day ticket. The ticket desk is in the Wildwood Lodge, just there.','Tickets from the lodge, then come back to me.'],R0)))+'</div>',
    [['Why are the big gates shut?','',()=>parkTalk(o,'They\'re for the park\'s own trucks. Visitors go through the turnstiles.')],byeRow(nm)]);
  panel(nm,'Visitor','<div class="say">'+(said||pick(['We came all the way over the bridge for this!','The kids want to see the elephants. Well, so do I.','Have you been in yet? Is it worth it?','The burgers at the café are huge.'],R0))+'</div>',
    [['Anything to do round here?','',()=>parkTalk(o,pick(tipList(shopNames()),R0))],byeRow(nm)]);}
// the hotel's cinema: tickets are free for guests and visitors alike; snacks to buy; the film
const CINEMA_SNACKS=[['Popcorn',4,'A tub of warm salted popcorn.'],['Lemonade',3,'A cold lemonade with a straw.'],['Choc ice',2.5,'A choc ice, already melting.']];
function cinemaTalk(o,said){const nm=nameAt(o.x,o.z)+' · Cinema';
  panel(nm,'You have '+money(WALLET.cash)+'.','<div class="say">'+(said||pick(['Welcome to the Cay Cinema! Tonight, and every night: The Pearl of Sunset Cay.','Hello! The film\'s on now, go on in. Anything to snack on?','Hi there! Seats are free, snacks aren\'t.'],R0))+'</div>',
    [...CINEMA_SNACKS.map(d=>[d[0],money(d[1]),()=>{if(shopBuy(d))cinemaTalk(o,pick(['Enjoy the film!','There you go. Mind the steps in the dark.','Enjoy!'],R0));}]),
      ['What\'s the film about?','',()=>cinemaTalk(o,pick(['A pearl diver, a storm and a lost ship. No spoilers!','Sunsets, the sea, a ship. It\'s very relaxing. Some people fall asleep.','It\'s about this island, long ago. Some say it\'s more true than it looks.'],R0))],byeRow(nm)]);}
function viewerTalk(o){const nm=nameAt(o.x,o.z);
  panel(nm,'','<div class="say">'+pick(['Shh! It\'s just getting good.','Shhh!','(whispering) I\'ve seen it three times. Watch the ship.','Could you sit down? I can\'t see.'],R0)+'</div>',[['Sorry!','',close]]);}
// the beach: the bar's menu, the lifeguard, people lying in the sun
const BEACH_DRINKS=[['Ice cream',3,'A double scoop of mango ice cream, dripping already.'],['Fresh coconut',4,'A coconut with a straw in it.'],['Lemonade',2.5,'An ice-cold lemonade.'],['Island ale',5,'A bottle of the island ale, cold from the cooler.']];
function lifeguardTalk(o,said){const nm=nameAt(o.x,o.z)+' · Lifeguard',w=weatherNow();
  panel(nm,'','<div class="say">'+(said||(w==='storm'?'Everyone out of the water! Not with lightning about.':w==='rain'?'Quiet today. Nobody wants a swim in the rain.':pick(['All calm out there. Swim between the flags, please!','Hello! Nice day for it. Watch out for the jet skis.','Hi! Keep an eye on the little ones near the water.'],R0)))+'</div>',
    [['Where\'s good for a swim?','',()=>lifeguardTalk(o,pick(['The reef off Cove Beach, below the hotel. Fish everywhere, and an old wreck further out.','Right here, it\'s shallow a long way out. For the reef, go round to the hotel\'s beach.'],R0))],
     ['Any tips for diving?','',()=>lifeguardTalk(o,pick(['Shift to dive, Space to come up. And watch your air, it goes faster than you think.','Divers say there are pearls in some of the oysters on the reef. Never found one myself!'],R0))],
     ['Can I take a boat out?','',()=>lifeguardTalk(o,'The marina by the ferry jetty lends them out. Speedboats, jet skis, rowing boats. Mind the swimmers!')],byeRow(nm)]);}
function beachTalk(o,said){const nm=nameAt(o.x,o.z),k=o.q.kind;
  const hello=said||pick(k==='sun'?['Mmm? Oh, hello. Just catching some sun.','Shh, I\'m nearly asleep. Hi!','Is it lunchtime yet? I\'ve lost track.']:k==='kid'?['Look at my castle! It\'s got four towers.','Do you want to help? We need more sand.','The sea keeps eating the moat!']:
    k==='cust'?['Best ice cream on the island, this.','Cheers! Lovely spot, isn\'t it?','I could sit here all day. I might!']:['Hello! Isn\'t the water lovely?','We come every year. Never gets old.','Hi! Have you been out on the boats?'],R0);
  panel(nm,'','<div class="say">'+hello+'</div>',[['Anything to do round here?','',()=>beachTalk(o,pick(tipList(shopNames()),R0))],byeRow(nm)]);}
// the lighthouse's keeper: the light, its history, the weather, the island
function keeperTalk(o,said){const nm=nameAt(o.x,o.z)+' · Lighthouse keeper',w=weatherNow(),h=dayT*24;
  const hello=said||(w==='storm'?'Nights like this are why the light\'s here. Stay off the water!':w==='fog'?'Fog\'s in. I\'ll have the light on all day, I shouldn\'t wonder.':h>19||h<6?'Evening. The light\'s turning, all\'s well.':pick(['Hello there! Come to climb the tower? Mind the stairs, all hundred and twelve of them.','Afternoon! Best view on the island from up top.','Visitors! Lovely. I don\'t get many out here.'],R0));
  panel(nm,'','<div class="say">'+hello+'</div>',
    [['How old is the lighthouse?','',()=>keeperTalk(o,'Built in 1887, after the Mary Bell went down on the reef. My grandfather kept it, and his father before him.')],
     ['How does the light work?','',()=>keeperTalk(o,pick(['Two beams, all the way round every twelve seconds. Ships know it\'s us by the count.','The lamp\'s electric now, but the lens is the old one. Polished it this morning.'],R0))],
     ['Seen anything strange out here?','',()=>keeperTalk(o,pick(['Folk say the old ruins on the north cliff have more to them than meets the eye. I keep to my light.','Only the jet skis. Terrible things. Noisy.','A whale, once. Or a very big log. I like to think it was a whale.'],R0))],byeRow(nm)]);}
// a night in the hotel: the screen fades, you wake at 07:00 (or after three hours by day)
function hotelSleep(room){if(fading)return;setFading(true);fadeEl.classList.add('on');
  setTimeout(()=>{const h=dayT*24;setDayT(h>=19||h<6?7/24:(dayT+3/24)%1);
    setTimeout(()=>{fadeEl.classList.remove('on');setTimeout(()=>setFading(false),350);toast('You slept well in '+(typeof room==='string'?room:'room '+room)+'. It\'s '+clockStr(dayT*1440)+'.');},900);},400);}

/* the phone (P): anywhere, any time */
function showPhone(page){const p=player;if(!page){panel('Phone',clockStr(dayT*1440)+' · '+weatherWords(),'',[
    ['Messages','',()=>showPhone('msg')],['Purse and bag',money(WALLET.cash)+' · '+WALLET.bag.length+' things',()=>showPhone('bag')],['Weather','',()=>showPhone('weather')],
    ['Ferry times','Sunset Cay ⇄ East Point',()=>showPhone('ferry')],['Map','',()=>{close();showBigMap(true);}],['Put it away','',close]]);return;}
  const back=[['Back','',()=>showPhone()],['Put it away','',close]];
  if(page==='msg'){const m=[['Cay Car Hire','Welcome to Sunset Cay! Our cars are by the jetty: just get in and go.'],['Mum','Did you get there all right? Send me a picture of the sea!'],
      ['Sunset Cay Hotel','Our rooftop pool and bar are open to everyone. Take the glass lift on the sea side.']];
    if(pearls())m.push(['The Cay Gazette','We hear you found '+(pearls()>1?pearls()+' pearls':'a pearl')+' on the reef! Fancy an interview?']);
    if(SEA_FOUND.has('chest'))m.push(['Unknown number','Those coins from the wreck were my great-grandad\'s. Keep them. He\'d have laughed.']);
    panel('Messages','','<div class="msgs">'+m.reverse().map(([f,t])=>'<div><b>'+f+'</b>'+t+'</div>').join('')+'</div>',back);return;}
  if(page==='bag'){const c={};for(const b of WALLET.bag)c[b]=(c[b]||0)+1;const L=Object.entries(c);
    panel('Purse and bag','You have '+money(WALLET.cash)+'.','<div class="msgs">'+(L.length?L.map(([n,k])=>'<div>'+(k>1?k+' × ':'')+n+'</div>').join(''):'<div>Your bag is empty. The shops in the harbour town sell things.</div>')+'</div>',back);return;}
  if(page==='weather'){panel('Weather','','<div class="screen"><h3>'+weatherWords()[0].toUpperCase()+weatherWords().slice(1)+'</h3><p>It\'s '+partOfDay()+', '+clockStr(dayT*1440)+'.</p><p>Hold T to make time pass faster, R to change the weather.</p></div>',back);return;}
  if(page==='ferry'){panel('Ferry times','','<div class="screen"><h3>Sunset Cay to East Point</h3><table>'+ferryTimes(4).map(t=>'<tr><td>'+t+'</td></tr>').join('')+'</table><p>From East Point too, at the same times. About five hours across.</p></div>',back);}}

/* every frame: hold whoever you're talking to (facing you) until the card closes */
function updateThings(){const q=TALK.p;if(!q)return;if(TK_AT!=='panel'||q.gone){q.talk=false;TALK.p=null;return;}
  q.h+=wrapA(Math.atan2(-(player.x-q.x),-(player.z-q.z))-q.h)*0.2;q.pose='stand';}
// within reach: the thing or person (on foot)
function thingNear(){const p=player;if(p.car||p.swim||p.inside||p.sit||p.bus||p.ship||p.taxi||p.train||p.plane||p.heli)return null;let best=null,bd=1e9;
  for(const t of THINGS){if(t.off&&t.off())continue;const d=Math.hypot(t.x-p.x,t.z-p.z);if(d<t.r&&Math.abs(t.y-p.y)<1.5&&d<bd){bd=d;best=t;}}return best;}
function thingHint(tp){const t=thingNear();if(t)return tp+' to '+t.name;const q=talkNear();if(q)return tp+' to talk';return staffHint(tp);}
function thingUse(){const t=thingNear();if(t){t.use();return true;}const q=talkNear();if(q){talk(q);return true;}const o=staffNear();if(o){staffTalk(o);return true;}return false;}
export {tap,panel,close,nextFerry,ferryTimes,pearls,pearlN,partOfDay,weatherWords,shopNames,gazette,readPaper,computer,
  SIGNS,readSign,gy,THINGS,tipList,nameAt,HOTEL_DRINKS,placePeople,staffNear,ROLE_AT,staffHint,staffTalk,byeRow,
  shopTalk,customerTalk,guestTalk,receptionTalk,barTalk,keeperTalk,BEACH_DRINKS,lifeguardTalk,beachTalk,CINEMA_SNACKS,
  cinemaTalk,viewerTalk,hotelSleep,drawPaperBox,drawSign,thingsDraw,NAMES,TALK,talkNear,talk,showPhone,updateThings,
  thingNear,thingHint,thingUse,resortTalk,resortDesk,resortGuestTalk,parkTalk};

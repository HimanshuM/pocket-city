/* Body panels share the car paint shader. Lamp lenses stay in the second,
   unlit mesh. Coordinates are metres, with the front wheel toward -Z. */
import {CHROME,GLASS,HEAD,TAIL,TRIM,facet} from './cars.js';

const rubber=0x15171a,graphite=0x34373e,alloy=0x838b95,steel=0x59626b;
const brass=0xba7a34,amber=0xff841e,ivory=0xf4e8c8,hide=0x553126;
const sides=[-1,1];

// The distant mesh keeps the same panel outlines and attachment points.
function shell(B,col,sections,shape=3,x=0){
  const rows=B.lo?sections.filter((_,i)=>!(i%2)||i===sections.length-1):sections;
  B.loft(rows,col,{x,nT:shape,nB:shape,seg:B.lo?6:16,dark:.63});
}
function pipe(B,col,r,points,n=7){
  for(let i=1;i<points.length;i++)
    B.tube(...points[i-1],...points[i],r,r,col,B.lo?4:n,{top:false});
}
function badge(B,s,y,z,x,r,col,n=14){
  B.tube(s*(x-.025),y,z,s*x,y,z,r*1.06,r,col,n);
}
function roundLamp(B,L,y,z,r,col){
  B.tube(0,y,z+.17,0,y,z+.025,r*.63,r,col,B.lo?8:18,{bot:true});
  B.tube(0,y,z+.032,0,y,z,r,r,CHROME,B.lo?8:20);
  L.tube(0,y,z-.001,0,y,z-.015,r*.86,r*.74,HEAD,B.lo?8:20);
  if(!B.lo)L.box(0,y-.009,z-.017,r*1.46,.018,.008,0xfffef1);
}
function rear(B,L,y,z,w,plateZ=z-.048){
  shell(B,rubber,[[z-.16,y-.063,y+.06,w],[z-.04,y-.049,y+.045,w*1.09],[z,y-.041,y+.033,w]]);
  L.box(0,y-.027,z,w*1.81,.049,.014,TAIL);
  if(B.lo)return;
  L.box(0,y+.006,z+.008,w*1.49,.009,.009,0xff9480);
  B.box(0,y-.16,plateZ-.014,.13,.14,.024,rubber);
  B.box(0,y-.151,plateZ,.157,.084,.009,ivory);
  for(let i=-2;i<=2;i++)B.box(.024*i,y-.13,plateZ+.005,.013,.036,.004,graphite);
  for(const s of sides){
    B.tube(0,y-.067,z-.071,s*.166,y-.067,z-.071,.009,.01,rubber,5);
    B.blob(s*.166,y-.087,z-.07,.07,.041,.049,amber,{seg:8,rings:4});
  }
}

// A crown that follows the tyre, leaving clearance above the spinning wheel.
function guard(B,col,r,z,w,start,end){
  const rows=[];
  for(let i=0;i<=8;i++){
    const a=start+(end-start)*i/8,h=r+(r+.045)*Math.cos(a);
    const arch=Math.sin(i*Math.PI/8);
    rows.push([z+(r+.045)*Math.sin(a),h-.014-.03*arch,h+.013,w*(.74+.26*arch)]);
  }
  shell(B,col,rows,2);
}
function forks(B,r,z,top,finish){
  const x=r*.4;
  for(const s of sides){
    const base=[s*x,r,-z],tip=[s*x,...top];
    if(B.lo){pipe(B,alloy,.032,[base,tip]);continue;}
    const at=t=>base.map((v,i)=>v+t*(tip[i]-v));
    B.tube(...base,...at(.42),.035,.043,steel,9,{bot:true});
    B.tube(...at(.4),...tip,.027,.027,CHROME,9);
    B.tube(...at(.62),...tip,.04,.041,finish,10);
    for(const t of [.4,.63,.93])B.tube(...at(t),...at(t+.035),.044,.044,rubber,9);
    // Concentric brake track outside the spinning spokes.
    const disc=r*.384;
    B.tube(s*(disc-.012),r,-z,s*disc,r,-z,r*.46,r*.46,alloy,18);
    B.tube(s*disc,r,-z,s*(disc+.003),r,-z,r*.335,r*.335,graphite,14);
    badge(B,s,r,-z,x+.042,.036,alloy,8);
    badge(B,s,r,-z,x+.045,.019,TRIM,6);
    B.box(s*x,r+.052,-z+.084,.052,.086,.062,finish===brass?brass:steel);
    B.tube(...at(.24),s*x,r+.09,-z+.116,.017,.018,steel,6);
  }
  B.tube(-x,...top,x,...top,.04,.04,graphite,6);
}
function controls(B,x,y,z,stem,classic){
  const metal=classic?CHROME:graphite;
  for(const s of sides){
    pipe(B,metal,.019,[[0,...stem],[s*.15,y+.014,z-.047],[s*(x+.06),y,z]]);
    B.tube(s*(x-.066),y,z,s*(x+.063),y,z,.026,.025,rubber,B.lo?5:9);
    if(B.lo)continue;
    B.tube(s*(x-.094),y,z,s*(x-.06),y,z,.039,.036,graphite,8);
    B.tube(s*(x+.061),y,z,s*(x+.07),y,z,.026,.022,alloy,8);
    pipe(B,alloy,.009,[[s*(x-.09),y,z],[s*(x-.045),y,z-.085],[s*(x+.067),y-.015,z-.067]]);
    const h=y+(classic ? .173 : .146),d=z-(classic ? .11 : .27);
    pipe(B,metal,.011,[[s*(x-.1),y,z-.044],[s*x,h-.04,d],[s*(x+.035),h,d]]);
    B.blob(s*(x+.035),h-.04,d,.128,.084,.052,metal,{seg:9,rings:4,n:2.6});
    B.blob(s*(x+.035),h-.034,d+.019,.113,.07,.019,GLASS,{seg:8,rings:4});
  }
  if(!B.lo){
    const h=y+(classic ? .022 : .057),d=z-(classic ? .15 : .11);
    B.tube(0,h-.075,d-.046,0,h,d,.055,.062,graphite,12,{bot:true});
    B.tube(0,h,d,0,h+.008,d+.005,.055,.055,GLASS,12);
    pipe(B,steel,.016,[[0,...stem],[0,h-.034,d-.02]]);
    pipe(B,alloy,.004,[[0,h+.01,d+.007],[.027,h+.022,d-.01]],4);
  }
}
function swingarm(B,r,z){
  for(const s of sides){
    const x=s*r*.4;
    pipe(B,graphite,.043,[[x,r,z],[x,.407,.128]]);
    if(!B.lo){
      pipe(B,steel,.022,[[x,r,z],[x,.535,.32],[x,.46,.12]]);
      badge(B,s,r,z,Math.abs(x)+.038,.036,alloy,8);
      badge(B,s,r,z,Math.abs(x)+.044,.021,graphite,6);
    }
  }
}
function muffler(B,x,y,z,dy,len,r,col){
  const at=t=>[x,y+dy*t,z+len*t];
  B.tube(...at(0),...at(1),r*.91,r,col,B.lo?5:12,{bot:true});
  if(B.lo)return;
  for(const t of [.08,.84])B.tube(...at(t),...at(t+.067),r*1.04,r*1.04,CHROME,12);
  B.tube(...at(1),...at(1.06),r,r*.77,alloy,12);
  B.tube(...at(1.061),...at(1.067),r*.59,r*.58,0x08090b,12);
}

// Short tail, raised tank and a pair of swept lights flanking a central intake.
function sport(B,L,col){
  forks(B,.31,.7,[.977,-.463],brass);
  swingarm(B,.31,.7);
  controls(B,.298,.984,-.389,[.972,-.49],false);
  guard(B,col,.31,-.7,.108,-.89,.97);
  shell(B,col,[[-1.022,.792,.862,.103],[-.95,.744,.96,.17],[-.81,.702,1.02,.216],
    [-.644,.676,1.054,.245],[-.469,.6,.979,.221],[-.292,.61,.843,.184]]);
  shell(B,GLASS,[[-.927,.937,.966,.123],[-.82,.978,1.059,.16],[-.677,1.022,1.15,.158],[-.548,1.17,1.197,.126]],2);
  shell(B,col,[[-.424,.684,.926,.12],[-.319,.642,1.015,.187],[-.16,.682,1.042,.208],
    [-.047,.709,1.021,.195],[.054,.74,.957,.15],[.153,.754,.867,.114]],2.45);
  shell(B,graphite,[[-.26,.574,.781,.172],[.025,.499,.809,.172],[.3,.603,.831,.136],[.76,.788,.894,.106]]);
  shell(B,col,[[.09,.64,.83,.136],[.32,.691,.86,.158],[.572,.754,.895,.171],[.798,.798,.958,.137],[1.037,.846,.914,.077]]);
  shell(B,rubber,[[.052,.797,.865,.109],[.14,.802,.913,.137],[.321,.809,.918,.16],[.45,.824,.943,.156],[.56,.853,.982,.138]]);
  shell(B,TRIM,[[.514,.906,.983,.132],[.65,.896,1.01,.146],[.867,.922,.978,.111],[.934,.917,.946,.086]]);
  rear(B,L,.881,1.05,.084);
  // Recessed power unit, radiator and belly pan.
  shell(B,graphite,[[-.351,.343,.744,.156],[-.182,.23,.731,.176],[.096,.233,.674,.153],[.24,.387,.624,.12]]);
  shell(B,col,[[-.356,.297,.406,.198],[-.252,.182,.378,.205],[.028,.168,.316,.178],[.284,.213,.303,.112]]);
  B.box(0,.401,-.364,.351,.303,.045,rubber);
  B.box(0,.806,-1.03,.138,.041,.021,rubber);
  pipe(B,steel,.039,[[.112,.268,-.117],[.174,.24,.2],[.181,.326,.458]]);
  muffler(B,.181,.315,.418,.235,.54,.075,graphite);
  for(const s of sides){
    const panel=(g,c,...p)=>facet(g,p.map(([x,y,z])=>[s*x,y,z]),c,[s,.1,-.45]);
    // Angled reflectors stand clear of the nose across their entire width.
    panel(B,rubber,[.018,.807,-1.043],[.176,.823,-.978],[.215,.966,-.887],[.043,.883,-1.036]);
    panel(L,HEAD,[.045,.831,-1.041],[.158,.844,-.996],[.195,.937,-.922],[.059,.866,-1.04]);
    const shoulder=[.246,.788,-.525],knee=[.21,.762,-.112],lip=[.231,.54,-.41],lower=[.214,.275,-.299];
    panel(B,col,[.127,.757,-.91],[.211,.678,-.579],lip,shoulder);
    panel(B,col,[.127,.757,-.91],shoulder,[.209,.883,-.728]);
    panel(B,col,shoulder,lip,lower,knee);
    panel(B,col,lower,[.189,.258,.114],[.201,.443,-.039],knee);
    panel(B,TRIM,[.239,.628,-.36],[.221,.702,-.131],[.216,.486,-.096],[.224,.387,-.191]);
    if(B.lo)continue;
    panel(L,0xeafaff,[.051,.878,-1.043],[.203,.96,-.909],[.2,.943,-.92],[.05,.868,-1.046]);
    panel(B,ivory,[.249,.752,-.561],[.246,.636,-.407],[.218,.717,-.116],[.249,.713,-.446]);
    panel(B,TRIM,[.246,.625,-.407],[.237,.585,-.366],[.221,.706,-.123]);
    for(let j=0;j<3;j++)pipe(B,steel,.007,[[s*.24,.61-j*.046,-.322+j*.024],[s*.224,.646-j*.046,-.172]],4);
    panel(B,ivory,[.22,.305,-.297],[.196,.289,.114],[.22,.339,-.297]);
    B.blob(s*.246,.807,-.608,.043,.033,.106,amber,{rings:3});
    pipe(B,alloy,.031,[[s*.17,.755,-.065],[s*.154,.496,.175],[s*.15,.767,.438]]);
    badge(B,s,.458,.034,.195,.117,steel);
    badge(B,s,.458,.034,.206,.091,graphite);
    badge(B,s,.458,.034,.209,.043,alloy,10);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      badge(B,s,.458+.102*Math.cos(a),.034+.102*Math.sin(a),.2,.009,alloy,5);
    }
    pipe(B,steel,.02,[[s*.155,.555,.172],[s*.174,.4,.284],[s*.276,.4,.284]]);
    B.tube(s*.206,.4,.284,s*.279,.4,.284,.021,.021,rubber,7);
    pipe(B,alloy,.013,[[s*.133,.755,.466],[s*.179,.56,.565],[s*.12,.792,.697]]);
  }
  if(!B.lo){
    B.cyl(0,1.03,-.158,.062,.015,alloy,12);
    B.cyl(0,1.045,-.158,.045,.004,graphite,12);
    for(let i=0;i<8;i++)B.box(0,.425+.032*i,-.392,.314,.008,.011,steel);
    for(let i=0;i<4;i++)pipe(B,brass,.017,[[i*.05-.075,.469,-.33],[i*.05-.075,.273,-.353],[.104,.218,-.022]]);
  }
}

// Low saddle, finned cylinders, twin pipes and a painted rear wheel cover.
function cruiser(B,L,col){
  forks(B,.33,.82,[.988,-.541],CHROME);
  swingarm(B,.33,.82);
  controls(B,.348,1.123,-.255,[.988,-.52],true);
  guard(B,col,.33,-.82,.119,-.86,1.06);
  guard(B,col,.33,.82,.168,-1.15,1.16);
  shell(B,col,[[-.597,.689,.826,.087],[-.489,.627,.915,.178],[-.342,.603,.933,.209],
    [-.185,.619,.912,.195],[.014,.644,.825,.151],[.118,.657,.738,.1]],2.14);
  shell(B,hide,[[-.038,.654,.745,.092],[.106,.619,.742,.154],[.236,.61,.74,.184],
    [.35,.629,.763,.197],[.489,.689,.811,.183],[.573,.736,.817,.115]],2.65);
  shell(B,hide,[[.54,.693,.786,.119],[.661,.707,.831,.134],[.877,.69,.81,.14],[.965,.668,.765,.089]]);
  shell(B,col,[[.136,.424,.664,.11],[.312,.416,.691,.161],[.481,.445,.713,.15],[.618,.568,.717,.107]]);
  shell(B,graphite,[[-.351,.237,.433,.126],[-.204,.177,.482,.163],[.124,.165,.449,.162],[.358,.253,.415,.12]]);
  roundLamp(B,L,.864,-.843,.135,CHROME);
  rear(B,L,.697,1.144,.073,1.17);
  pipe(B,rubber,.026,[[0,.58,.998],[0,.686,1.027]]);
  for(const s of sides){
    pipe(B,TRIM,.036,[[s*.086,.9,-.555],[s*.127,.274,-.398],[s*.127,.204,-.256],[s*.11,.217,.28],[s*.1,.679,.457]]);
    pipe(B,steel,.033,[[s*.146,.461,.806],[s*.146,.322,.818]]);
    const base=[s*.145,.323,.82],top=[s*.172,.709,.511];
    B.tube(...base,...top,.036,.035,CHROME,B.lo?4:8);
    B.box(s*.28,.372,-.39,.148,.038,.289,TRIM);
    pipe(B,steel,.023,[[s*.105,.339,-.393],[s*.281,.371,-.393]]);
    if(B.lo)continue;
    B.box(s*.28,.37,-.39,.15,.012,.291,CHROME);
    for(let j=0;j<6;j++){
      const at=t=>base.map((x,i)=>x+t*(top[i]-x));
      B.tube(...at(.2+j*.105),...at(.25+j*.105),.049,.049,graphite,6,{top:false});
    }
    pipe(B,CHROME,.012,[[s*.15,.703,.538],[s*.167,.797,.632],[s*.166,.785,.889],[s*.141,.66,.99]]);
    pipe(B,0x95694b,.006,[[s*.146,.683,.094],[s*.183,.675,.236],[s*.195,.69,.35],[s*.181,.741,.493]]);
    // Swept two-tone tank trim following the widest section of the tank.
    const trim=[[-.477,.183],[-.342,.213],[-.185,.2],[-.07,.174]];
    const edge=([z,x],dir)=>[s*x,.775+dir*(.057-.21*Math.abs(z+.33)),z];
    for(let i=1;i<trim.length;i++){
      const a=trim[i-1],b=trim[i];
      facet(B,[edge(a,1),edge(b,1),edge(b,-1),edge(a,-1)],ivory,[s,0,0]);
    }
    badge(B,s,.773,-.335,.22,.048,brass);
    badge(B,s,.773,-.335,.224,.036,graphite);
    B.tube(s*.117,.817,-.634,s*.212,.817,-.64,.017,.017,CHROME,6);
    B.blob(s*.212,.778,-.648,.077,.078,.082,amber,{seg:8,rings:4});
    badge(B,s,.317,-.053,.194,.149,steel);
    badge(B,s,.317,-.053,.202,.129,CHROME);
    badge(B,s,.317,-.053,.207,.097,graphite);
    badge(B,s,.317,-.053,.21,.041,alloy,10);
  }
  for(const z of [-.32,.131]){
    const base=[0,.338,-.089],top=[0,.651,z];
    B.tube(...base,...top,.122,.151,TRIM,B.lo?6:10);
    if(!B.lo){
      const at=t=>base.map((x,i)=>x+t*(top[i]-x));
      for(let i=0;i<6;i++){
        const t=.34+i*.092;
        B.tube(...at(t),...at(t+.035),.157,.157,alloy,8,{bot:true});
      }
      B.tube(...at(.88),...top,.163,.152,CHROME,12);
    }
  }
  for(const i of [0,1]){
    const y=.236+.105*i,z=i ? .1 : -.331;
    pipe(B,CHROME,.032,[[.105,.562,z],[.184,.522,z-.018],[.211,y+.027,z],[.214,y,.346]],10);
    muffler(B,.214,y,.32,.044,.772,.046,CHROME);
  }
  if(!B.lo){
    B.cyl(0,.913,-.358,.055,.029,CHROME,14);
    B.cyl(0,.942,-.358,.041,.004,steel,12);
    badge(B,-1,.353,.228,.178,.092,alloy);
    badge(B,-1,.353,.228,.183,.068,TRIM);
    pipe(B,graphite,.019,[[-.143,.367,.199],[-.156,.422,.82],[-.156,.269,.82],[-.143,.271,.199]]);
  }
}

// Pressed leg shield, open footwell and a rounded engine cowl under the seat.
function scooter(B,L,col){
  guard(B,col,.25,-.64,.094,-1.013,1.13);
  forks(B,.25,.64,[.845,-.536],graphite);
  controls(B,.32,1.1,-.42,[1.069,-.54],true);
  shell(B,col,[[-.718,.58,.885,.085],[-.662,.549,.971,.185],[-.588,.514,.971,.235],
    [-.498,.313,.933,.222],[-.427,.213,.601,.187],[-.338,.207,.329,.169]]);
  shell(B,col,[[-.461,.241,.316,.161],[-.227,.196,.305,.185],[.014,.209,.301,.181],[.21,.224,.404,.158]]);
  B.box(0,.295,-.133,.338,.025,.519,rubber);
  B.tube(0,.808,-.595,0,1.07,-.524,.072,.081,col,9);
  shell(B,col,[[-.665,.971,1.118,.092],[-.579,.957,1.146,.147],[-.506,.996,1.141,.179],[-.433,1.027,1.132,.089]]);
  roundLamp(B,L,1.046,-.733,.094,col);
  shell(B,col,[[.013,.283,.418,.146],[.119,.252,.749,.172],[.26,.248,.792,.209],
    [.477,.278,.806,.241],[.673,.323,.785,.25],[.838,.407,.756,.203],[.953,.539,.708,.088]],2.46);
  shell(B,hide,[[.043,.69,.797,.103],[.109,.707,.848,.156],[.201,.738,.86,.174],
    [.376,.768,.868,.182],[.492,.768,.889,.19],[.684,.753,.886,.184],[.794,.745,.839,.141],[.833,.734,.801,.069]]);
  rear(B,L,.654,.96,.088,.958);
  pipe(B,steel,.041,[[.105,.274,.302],[.109,.25,.64]]);
  shell(B,graphite,[[.145,.161,.338,.049],[.268,.126,.352,.076],[.612,.151,.341,.063],[.748,.21,.294,.041]],2.6,.101);
  pipe(B,steel,.024,[[-.073,.279,.213],[-.147,.195,.32],[-.155,.198,.445]]);
  muffler(B,-.155,.198,.381,.111,.488,.062,graphite);
  for(const s of sides){
    if(B.lo)continue;
    pipe(B,CHROME,.009,[[s*.106,.957,-.59],[s*.209,.885,-.584],[s*.231,.657,-.579],[s*.191,.343,-.49],[s*.173,.27,-.385],[s*.182,.265,-.16],[s*.18,.27,.092]]);
    for(const x of [.052,.122])B.box(s*x,.32,-.159,.018,.005,.423,steel);
    B.blob(.169*s,.694,-.663,.049,.131,.05,amber,{seg:8,rings:4});
    B.blob(s*.189,.371,.569,.154,.323,.635,col,{seg:16,rings:8,n:2.52});
    pipe(B,ivory,.009,[[s*.211,.565,.267],[s*.257,.618,.46],[s*.261,.611,.663],[s*.223,.588,.831]]);
    for(let j=0;j<4;j++){
      const z=.51+j*.043,x=s*(.268-j*.0015);
      pipe(B,graphite,.009,[[x,.559,z],[x,.471,z+.039]],5);
    }
    pipe(B,CHROME,.013,[[s*.178,.689,.51],[s*.197,.736,.66],[s*.174,.799,.839],[s*.115,.811,.899],[0,.811,.899]]);
    pipe(B,0xb58d64,.006,[[s*.152,.789,.11],[s*.174,.803,.201],[s*.182,.818,.376],[s*.19,.83,.492],[s*.184,.821,.684],[s*.139,.801,.794]]);
  }
  if(!B.lo){
    badge(B,1,.245,.284,.184,.092,steel);
    badge(B,1,.245,.284,.19,.074,alloy);
    B.blob(0,.584,-.701,.149,.359,.105,ivory,{seg:12,rings:6,n:2.8});
    for(let j=0;j<4;j++)B.box(0,.694+j*.028,-.747,.087,.011,.016,graphite);
    B.tube(0,.865,-.727,0,.865,-.76,.031,.031,col,10);
    pipe(B,CHROME,.011,[[-.152,.788,.792],[.152,.788,.792]]);
  }
}

function bikeBody(B,L,type,col){
  if(type==='motorbike')sport(B,L,col);
  else if(type==='cruiser')cruiser(B,L,col);
  else scooter(B,L,col);
}
export {bikeBody};

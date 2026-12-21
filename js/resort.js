/* Beach furniture in metres, with the sea at -Z. All pieces stay on the
   existing tile batches. The layout generator owns all interactions. */
import * as THREE from 'three';
import {GB} from './geometry.js';
import {rng,shade} from './util.js';
import {detailed} from './visuals.js';
import {nearFittings} from './distance.js';
import {signText} from './depots.js';

const resortArt=detailed('resort');
const linen=0xfff3d6,teak=0xa36135,cedar=0x77432b,brass=0xd6a557,ink=0x19313a;
const rescue=0xe6412b,lagoon=0x117c78;
const canvas=[0xc45540,0x2e728d,0xeca337,0x139994,0x48657a,0xca7163,0x568a68];
const trim=(P,a,b,w,col)=>P.tube(...a,...b,w,w,col,5,{top:false});

// Give thin cloth a shadowed reverse face. Reuse its rim for the binding.
function cloth(P,q,n,col){
  P.quad(q,n,col);
  P.quad(q.reverse(),n.map(x=>-x),shade(col,.84));
}

// Hotel meshes aren't streamed tiles. Keep all their indices in place.
function parasol(P,x,y,z,radius,col,style,tiled=false){
  const hem=y+radius*.34,panels=style===1?10:8;
  const prev=P.uvy;
  P.uvy=.47;
  P.cyl(x,y-2.38,z,.034,2.9,teak,7);
  P.cyl(x,y-.14,z,.065,.12,brass,7);
  const rim=(i,t,h=0)=>{
    const a=i*Math.PI/panels+style*.36;
    return [x+radius*t*Math.cos(a),hem-radius*(.13*t+.21*t*t)+h,z+radius*t*Math.sin(a)];
  };
  for(let i=0;i<panels*2;i++){
    const a=(i+.5)*Math.PI/panels+style*.36,c=Math.cos(a),s=Math.sin(a);
    const fabric=style===2?col:i&2?linen:col;
    const edge=style===2?linen:fabric;
    const point=(j,t,h=0)=>rim(j,t,h+(j%2?.025*t:0));
    for(const [t,u,slope] of [[.025,.61,.25],[.61,1,.43]]){
      cloth(P,[point(i,t),point(i+1,t),point(i+1,u),point(i,u)],[slope*c,Math.sqrt(1-slope*slope),slope*s],fabric);
    }
    const fall=j=>style===1?.085:.065+(j%2?.1:0);
    const tip=(j,h)=>point(j,1,-fall(j)+h);
    cloth(P,[point(i,1),point(i+1,1),tip(i+1,.015),tip(i,.015)],[c,0,s],fabric);
    const start=P.i.length;
    cloth(P,[tip(i,.015),tip(i+1,.015),tip(i+1,0),tip(i,0)],[c,0,s],edge===linen?col:linen);
    if(!(i%2)){
      trim(P,[x,y-.08,z],rim(i,.62,-.02),.012,cedar);
      trim(P,rim(i,.62,-.02),rim(i,1,-.01),.011,teak);
    }
    if(tiled)nearFittings(P,start);
  }
  if(style===1)P.cyl(x,hem-.015,z,radius*.32,.11,col,10,.055,{twoSided:true});
  P.cyl(x,hem+(style===1?.09:0),z,.062,.068,brass,8,.038);
  P.uvy=prev;
}

function daybed(P,x,y,z,dir,col,tiled=false){
  const Z=v=>z+v*dir;
  for(const side of [-1,1]){
    const a=x+side*.315;
    P.box(a,y-.12,z,.055,.09,1.89,teak);
    for(const v of [-.72,.65])P.box(a,y-.49,Z(v),.058,.39,.074,cedar);
    const start=P.i.length;
    trim(P,[a,y-.06,Z(.32)],[a,y+.63,Z(.89)],.032,teak);
    trim(P,[a,y-.08,Z(.85)],[a,y+.37,Z(.67)],.022,brass);
    if(tiled)nearFittings(P,start);
  }
  const prev=P.uvy;
  P.uvy=.47;
  P.box(x,y-.093,Z(-.305),.59,.093,1.27,linen);
  P.box(x,y-.008,Z(-.32),.52,.014,1.13,col);
  for(const v of [-.82,-.76])P.box(x,y+.006,Z(v),.52,.004,.027,linen);
  const face=(f,t,colour)=>{
    const at=(s,v)=>[x+s*.30,y+v*.66,Z(.29+.56*v)];
    const q=[at(-1,f),at(1,f),at(1,t),at(-1,t)];
    cloth(P,dir>0?q.reverse():q,[0,.65,-.76*dir],colour);
  };
  face(0,.79,col);face(.79,.86,linen);face(.86,1,col);
  const start=P.i.length;
  P.blob(x,y+.44,Z(.70),.57,.18,.18,linen,{seg:8,rings:4,n:3});
  if(tiled)nearFittings(P,start);
  P.uvy=prev;
}

function blanket(P,x,Y,col){
  const prev=P.uvy;
  P.uvy=.47;
  const pt=(a,v)=>[x+a,Y(x+a,v)+.024,v];
  const strip=(a,b,l,r,c)=>P.quad([pt(l,a),pt(l,b),pt(r,b),pt(r,a)],[0,1,0],c);
  const cuts=[-.96,-.89,-.86,-.80,-.72,-.69,-.31,0,.31,.69,.72,.80,.86,.89,.96];
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i];
    strip(a,b,-.42,.42,[2,4,11,13].includes(i)?linen:col);
    for(const s of [-1,1])strip(a,b,.434*s-.014,.434*s+.014,linen);
  }
  const start=P.i.length;
  for(let i=-7;i<=7;i++)for(const s of [-1,1]){
    const a=.056*i;
    strip(s*.96,s*(1+.012*Math.cos(i)),a-.009,a+.009,linen);
  }
  nearFittings(P,start);
  P.uvy=prev;
}

function sandFort(P,y){
  const sand=0xeac682;
  P.blob(0,y-.09,0,1.24,.26,1.12,0xd1a868,{seg:12,rings:5,lump:.17});
  for(const s of [-1,1]){
    P.box(s*.29,y+.08,0,.11,.18,.62,sand);
    P.box(0,y+.08,s*.29,.62,.18,.11,sand);
    for(const t of [-1,1]){
      const x=s*.29,z=t*.29;
      P.cyl(x,y+.1,z,.15,.28,sand,10,.105);
      P.cyl(x,y+.36,z,.115,.05,sand,10);
      for(let j=0;j<6;j++)P.box(x+.09*Math.cos(j*1.047),y+.406,z+.09*Math.sin(j*1.047),.044,.046,.044,sand);
    }
  }
  P.box(0,y+.1,-.35,.098,.132,.012,0x795435);
  P.cyl(0,y+.12,0,.20,.37,sand,10,.143);
  P.cyl(0,y+.49,0,.17,.19,0xd6a863,10,.025);
  P.cyl(0,y+.66,0,.009,.23,teak,5);
  cloth(P,[[0,y+.88,0],[.17,y+.84,.04],[.17,y+.84,.04],[0,y+.78,0]],[.22,0,-.97],rescue);
  P.cyl(.72,y-.04,-.27,.108,.23,rescue,12,.15);
  P.cyl(.72,y+.19,-.27,.16,.031,linen,12);
  P.cyl(.72,y+.221,-.27,.143,.002,0x932719,12);
  for(let j=0;j<8;j++){
    const pt=i=>[.72+.15*Math.cos(i*Math.PI/8),y+.17+.17*Math.sin(i*Math.PI/8),-.27];
    trim(P,pt(j),pt(j+1),.009,0xf9bb40);
  }
  P.box(.71,y+.012,.23,.12,.03,.14,0x2687ae);
  P.box(.71,y+.023,.39,.03,.027,.23,0x2687ae);
  P.box(.71,y+.02,.51,.093,.032,.032,0x2687ae);
}

function volleyball(P,y,Y){
  const blue=0x188bad;
  for(const s of [-1,1]){
    for(let i=-8;i<8;i++)P.box(i+.5,Y(i+.5,4*s)+.012,4*s,1,.015,.065,blue);
    for(let i=-4;i<4;i++)P.box(8*s,Y(8*s,i+.5)+.013,i+.5,.065,.015,1,blue);
    const v=4.6*s;
    P.cyl(0,y-.42,v,.054,3.05,linen,8);
    P.cyl(0,y-.2,v,.088,1.73,blue,8);
    for(const h of [1.43,1.56,2.45])P.cyl(0,y+h,v,.097,.05,brass,8);
    for(let j=0;j<6;j++)P.cyl(0,y+2.45+j*.115,4*s,.014,.116,j%2?rescue:linen,5);
  }
  const top=v=>y+2.47-.085*(1-v*v/21.16);
  const start=P.i.length;
  for(let j=0;j<=50;j++){
    const v=(j-25)*.18;
    P.box(0,top(v)-.9,v,.013,.89,.013,ink);
  }
  nearFittings(P,start);
  for(let j=0;j<=6;j++)for(let i=-3;i<3;i++){
    const v=4.6*i/3,w=4.6*(i+1)/3;
    const pt=z=>[0,top(z)-.15*j,z];
    if(j===0||j===6){
      const lower=z=>[0,top(z)-.15*j-(j?.03:.067),z];
      cloth(P,[pt(v),pt(w),lower(w),lower(v)],[1,0,0],linen);
    }else trim(P,pt(v),pt(w),.007,ink);
  }
}

function underside(P,x,y,z,w,d,col){
  P.quad([[x-w,y,z-d],[x+w,y,z-d],[x+w,y,z+d],[x-w,y,z+d]],[0,-1,0],col);
}

function lifeguard(P,y){
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const x=.8*s,v=.8*t;
      P.box(x,y-.34,v,.135,2.6,.135,linen);
      P.box(x,y-.23,v,.144,.67,.144,lagoon);
      P.box(x,y+2.28,v,.079,2.1,.079,linen);
      trim(P,[x,y+1.25,v],[x*.36,y+2.17,v],.048,teak);
      trim(P,[x,y+1.25,v],[x,y+2.17,v*.36],.048,teak);
    }
    P.box(s*.83,y+2.32,0,.06,.62,1.76,rescue);
    P.box(s*.84,y+2.94,0,.106,.062,1.9,linen);
    P.box(-.61+s*.295,y-.3,-1.11,.062,2.61,.077,teak);
    if(s===1)P.box(.39,y+2.32,-.82,.84,.56,.065,rescue);
    if(s===1)P.box(.39,y+2.88,-.82,.92,.058,.09,linen);
  }
  underside(P,0,y+2.12,0,1,1,cedar);
  P.box(0,y+2.12,0,2,.2,2,teak);
  P.box(0,y+2.32,.83,1.68,.85,.08,rescue);
  P.box(0,y+2.32,.2,.51,.45,.53,linen);
  P.box(0,y+2.77,.46,.51,.53,.07,linen);
  for(let i=0;i<7;i++)P.box(-.61,y+.26+i*.31,-1.11,.665,.062,.145,teak);
  P.box(.35,y+1.87,-1.015,1.35,.44,.07,lagoon);
  signText(P,'LIFEGUARD',.35,y+2,-1.06,.035,linen,'-z',true);
  for(const w of [.08,.29])P.box(.56,y+2.6-(.37-w)/2,-.866,w,.37-w,.02,linen);
  // A rescue ring hangs outside the rail.
  const pt=i=>[.93,y+2.59+.325*Math.sin(i*Math.PI/8),.325*Math.cos(i*Math.PI/8)];
  for(let i=0;i<16;i++)trim(P,pt(i),pt(i+1),.066,i%4?rescue:linen);
  underside(P,0,y+4.27,0,1.23,1.18,linen);
  P.box(0,y+4.27,0,2.46,.085,2.36,linen);
  for(let i=-5;i<=5;i++)P.box(i*.222,y+4.35,0,.222,.067,2.36,i%2?rescue:linen);
  P.cyl(.88,y+2.34,.87,.022,3.03,brass,6);
  const flag=(i,t)=>[.88+i*.158,y+5.34-.49*t-.011*i+.034*Math.sin(i),.87+.073*Math.sin(i*.96)];
  for(let i=0;i<6;i++)for(const j of [0,.5])
    cloth(P,[flag(i,j),flag(i+1,j),flag(i+1,j+.5),flag(i,j+.5)],[0,0,-1],j?0xffbc34:rescue);
}

function kiosk(P,G,y,r,paint){
  // Overlapping courses, with a broken lower edge of palm thatch.
  underside(P,0,y+2.62,0,2.545,1.885,teak);
  P.box(0,y+2.62,0,5.09,.105,3.77,cedar);
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const x=s*2,z=t*1.4;
      P.cyl(x,y-.35,z,.1,3.09,teak,9);
      for(const h of [.74,1.13,2.19,2.48])P.cyl(x,y+h,z,.108,.083,brass,9);
      trim(P,[x,y+2,z],[1.36*s,y+2.65,z],.067,teak);
      trim(P,[x,y+2,z],[x,y+2.65,t*.77],.067,teak);
    }
    for(let j=0;j<5;j++){
      const edge=(x,k,h)=>[x,y+2.61+k*.284+h,s*(2.09-.418*k)];
      for(let i=0;i<41;i++){
        const a=(i-20.5)*.132,b=a+.134;
        const q=[edge(a,j,-r()*.092),edge(b,j,-r()*.092),edge(b,j+1,.084),edge(a,j+1,.084)];
        P.quad(s>0?q:q.reverse(),[0,.84,.54*s],shade(0xdcae63,.74+r()*.36));
      }
    }
    P.quad([[s*2.58,y+2.7,2*s],[s*2.58,y+2.7,-2*s],[s*2.58,y+4.05,0],[s*2.58,y+4.05,0]],[s,0,0],teak);
    for(const t of [-1,1])trim(P,[s*2.61,y+2.67,2*t],[s*2.61,y+4.09,0],.066,cedar);
  }
  trim(P,[-2.73,y+4.06,0],[2.73,y+4.06,0],.104,teak);
  P.box(0,y+2.48,-2.08,2.68,.61,.095,brass);
  P.box(0,y+2.51,-2.14,2.6,.54,.054,paint);
  signText(G,'BEACH BAR',0,y+2.62,-2.18,.063,linen,'-z',true);
  P.box(0,y-.25,-1.35,4.18,1.3,.49,cedar);
  for(let i=-15;i<=15;i++)P.box(i*.133,y-.24,-1.61,.121,1.29,.047,shade(paint,.85+r()*.33));
  P.box(0,y+1.05,-1.4,4.48,.074,.76,teak);
  P.box(0,y+1.009,-1.73,4.4,.046,.055,brass);
  P.box(0,y-.28,1.28,4.05,1.17,.48,paint);
  P.box(0,y+.89,1.28,4.12,.062,.61,teak);
  P.box(0,y+.95,1.48,3.9,1.68,.08,cedar);
  for(const s of [-1,1]){
    for(const h of [1.49,2.03]){
      P.box(s*1.27,y+h,1.29,1.29,.049,.32,teak);
      G.box(s*1.27,y+h-.015,1.25,1.24,.015,.053,0xffbe71);
    }
    const start=P.i.length;
    for(let i=0;i<18;i++){
      const x=s*(.73+(i%6)*.208),h=y+.954+Math.floor(i/6)*.555;
      const glass=[0x168576,0x893b27,0x71c9ca,0xb16627,0x254753][i*7%5];
      const H=.17+r()*.105;
      P.cyl(x,h,1.26,.053,H,glass,7);
      P.cyl(x,h+H,1.26,.053,.049,glass,7,.024);
      P.cyl(x,h+H+.049,1.26,.024,.08,glass,6);
      P.cyl(x,h+.044,1.26,.054,.083,i%2?linen:brass,7);
    }
    nearFittings(P,start);
    trim(P,[s*1.65,y+2.62,-1.52],[s*1.65,y+2.2,-1.52],.013,ink);
    P.cyl(s*1.65,y+2.15,-1.52,.18,.19,brass,10,.043);
    G.blob(s*1.65,y+2.04,-1.52,.16,.19,.16,0xffdf94,{seg:8,rings:5});
    const fruit=P.i.length;
    P.cyl(s*1.67,y+1.12,-1.44,.11,.101,brass,9,.2);
    for(let i=0;i<6;i++)P.blob(s*1.67+.107*Math.cos(i*1.25),y+1.19+r()*.06,-1.44+.105*Math.sin(i*1.25),.114,.119,.115,i%2?0xf49623:0x94b02f,{seg:6,rings:4});
    nearFittings(P,fruit);
  }
  P.box(0,y+1.17,1.37,1.18,1.24,.09,ink);
  for(const [i,label] of ['MANGO','LIME','COCO'].entries())signText(P,label,0,y+2.07-i*.33,1.31,.034,i===1?0xc6dc92:linen,'-z',true);
  for(const u of [-1.1,0,1.1]){
    P.cyl(u,y-.18,-2.05,.047,.89,ink,7);
    P.cyl(u,y-.12,-2.05,.21,.19,ink,9,.075);
    P.cyl(u,y+.68,-2.05,.24,.04,teak,10);
    P.cyl(u,y+.72,-2.05,.229,.062,paint,10);
    P.cyl(u-.17,y+1.124,-1.55,.047,.153,0xf8aa45,8,.065);
    trim(P,[u-.17,y+1.24,-1.55],[u-.115,y+1.39,-1.55],.008,linen);
  }
  trim(P,[-2,y+.32,-1.79],[2,y+.32,-1.79],.029,brass);
  for(const s of [-1,1])trim(P,[s*2,y+.32,-1.79],[s*2,y+.32,-1.52],.029,brass);
}

function resortSpot(P,G,it,y,Y){
  const r=rng(it.beach.seed^Math.round(it.x*731)^Math.round(it.z*347));
  const paint=[lagoon,0x255675,0x126c85,0x327061,0xb14832][it.beach.seed%5];
  switch(it.t){
    case 'bar': kiosk(P,G,y,r,paint);break;
    case 'tower': lifeguard(P,y);break;
    case 'court': volleyball(P,y,Y);break;
    case 'castle': {
      const start=P.i.length;
      sandFort(P,y);
      nearFittings(P,start);
      break;
    }
    case 'towels':
    case 'loungers': {
      const style=Math.floor(r()*3),colour=()=>canvas[Math.floor(r()*canvas.length)];
      const accent=r()<.42?paint:colour();
      parasol(P,.9,y+2.04+r()*.19,.2,1.37+r()*.26,accent,style,true);
      for(const u of [-.6,.6]){
        const col=r()<.6?accent:colour();
        if(it.t==='loungers')daybed(P,u,y+.34,0,1,col,true);
        else blanket(P,u,Y,col);
      }
      if(r()<.58){
        const start=P.i.length;
        const x=-1.23,z=.52,h=Y(x,z);
        P.cyl(x,h-.03,z,.124,.32,0xd39955,10,.20);
        P.cyl(x,h+.27,z,.204,.042,paint,10);
        P.cyl(x,h+.31,z,.17,.003,cedar,10);
        for(const t of [-.08,.08]){
          trim(P,[x-.13,h+.3,z+t],[x,h+.51,z+t],.015,teak);
          trim(P,[x,h+.51,z+t],[x+.13,h+.3,z+t],.015,teak);
        }
        nearFittings(P,start);
      }
      break;
    }
    case 'board':
      P.blob(0,y-.25,0,.56,2.27,.117,linen,{seg:12,rings:10});
      for(const s of [-1,1])P.box(s*.065,y+.19,0,.055,1.46,.115,paint);
      break;
    case 'cooler':
      P.box(0,y-.035,0,.6,.4,.4,paint);
      P.box(0,y+.35,0,.627,.068,.43,linen);
      for(const x of [-.2,.2])P.box(x,y+.28,-.216,.06,.11,.032,ink);
      P.blob(.9,Y(.9,.4)-.015,.4,.37,.37,.37,0xff9c3d,{seg:12,rings:8});
      break;
  }
}

// Sun screens attach to the existing slab edges, clear of the lift, lobby
// openings, and the gap between the pool deck and the street.
function hotelScreens(P,G,GL,y,step,levels){
  for(const s of [-1,1]){
    P.box(s*1.52,y,-12.91,.17,step*levels+3.2,.22,cedar);
    P.box(s*1.52,y,-13.03,.068,step*levels+3.2,.036,brass);
    for(let f=1;f<=levels;f++){
      const h=y+f*step;
      underside(P,10*s,h-.29,-10.53,8.075,.63,teak);
      P.box(10*s,h-.29,-10.53,16.15,.29,1.26,linen);
      P.box(10*s,h-.32,-11.13,16.18,.075,.09,teak);
      P.box(s*1.45,h-.28,-12.96,.28,.28,.22,brass);
      if(f===levels){
        underside(P,10*s,h-.301,-5,8,5,linen);
        continue;
      }
      for(let i=0;i<4;i++){
        const x=s*(4+4*i);
        GL.box(x,h,-11.09,3.93,.94,.046,0x589ca4);
        P.box(x,h+.94,-11.09,3.99,.06,.079,cedar);
        for(const d of [-1,1])P.box(x+d*1.93,h,-11.09,.055,.95,.065,ink);
        const drop=.27+1.03*Math.pow(.5+.5*Math.sin(i*73+s*5+f*28),2);
        P.box(x,h+step-.31-drop,-9.84,3.88,drop,.045,0xd7c7a6);
        P.box(x,h,-9.99,.068,step-.3,.082,ink);
        const side=(f+i)%2?1:-1;
        for(let j=0;j<5;j++)P.box(x+side*(1.92-.154*j),h,-10.27,.083,step-.29,.38,j%2?teak:0xc6844e);
        P.box(x,h+step-.51,-10.06,4,.19,.16,ink);
        G.box(x,h+step-.36,-10.73,.528,.043,.084,0xffdb95);
      }
    }
    for(let j=0;j<6;j++)P.box(s*(2.1+j*3.94),y+1,-23.91,3.92,.086,.289,teak);
    for(let j=0;j<9;j++)P.box(s*(2+j*1.98),y+2.8,-11.16,.115,.2,2.46,teak);
    P.box(s*10.1,y+2.84,-12.28,16.71,.17,.15,cedar);
    for(let j=0;j<10;j++)P.box(s*10,y+2.99,-10.1-.242*j,16.2,.072,.12,teak);
  }
}


// Keep the crowd's instanced colours and the nearby rig in agreement.
// Use the existing guest index so the layout RNG remains untouched.
function resortGuest(p,index){
  const m=p.man,r=rng(173*index+p.beach.seed);
  const guard=p.kind==='guard',staff=p.kind==='staff',team=p.kind==='volley';
  const top=guard?rescue:staff?lagoon:team?(p.hu<0?0xdb542a:0x1784a4):canvas[Math.floor(r()*canvas.length)];
  const base=guard?0x224362:team?ink:r()<.5?0xd5b484:0x416477;
  m.col[0].setHex(top);m.col[1].setHex(base);
  m.beachKit={variant:index%3,cap:guard||staff||p.kind==='walk'&&r()<.5,
    stripe:team||guard||r()<.45};
}

let capGeometry,capMaterial;
function fitBeachKit(model,m){
  const kit=m.beachKit;
  if(!kit&&!model.summer)return;
  if(!model.summer){
    let outfit;
    model.root.traverse(o=>{if(o.isMesh&&o.material.name==='outfit')outfit=o;});
    if(!outfit)return;
    const street=outfit.material,fabric=street.clone();
    const shirt={value:new THREE.Color()},pants={value:new THREE.Color()},stripe={value:0};
    // Work in the bind pose so the bands stay sewn to the moving sleeves.
    // Retain the outfit's normal map, folds and baked occlusion.
    fabric.onBeforeCompile=s=>{
      street.onBeforeCompile(s);
      Object.assign(s.uniforms,{shirt,pants,stripe});
      s.vertexShader='varying float cutHeight;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncutHeight=position.y;');
      s.fragmentShader='varying float cutHeight; uniform vec3 shirt,pants; uniform float stripe;\n'+s.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float folds=clamp(0.62+dot(diffuseColor.rgb,vec3(1.25)),0.62,1.48);
        vec3 weave=mix(pants,shirt,smoothstep(.93,.945,cutHeight));
        float piping=1.-smoothstep(.016,.021,abs(cutHeight-1.35));
        piping+=1.-smoothstep(.006,.011,abs(cutHeight-1.303));
        diffuseColor.rgb=mix(weave,vec3(.92,.82,.64),piping*stripe)*folds;`);
    };
    model.summer={outfit,street,fabric,shirt,pants,stripe};
  }
  const a=model.summer;
  a.outfit.material=kit?a.fabric:a.street;
  if(kit){
    a.shirt.value.copy(m.col[0]).convertSRGBToLinear();
    a.pants.value.copy(m.col[1]).convertSRGBToLinear();
    a.stripe.value=kit.stripe?1:0;
    if(kit.cap&&!a.cap){
      if(!capGeometry){
        const B=new GB();
        B.blob(0,.239,-.006,.254,.135,.269,linen,{seg:14,rings:6,n:2.6});
        B.blob(0,.232,-.132,.241,.023,.216,ink,{seg:14,rings:4});
        B.cyl(0,.364,0,.015,.014,teak,8);
        capGeometry=B.build();
        capMaterial=new THREE.MeshLambertMaterial({vertexColors:true});
      }
      a.cap=new THREE.Mesh(capGeometry,capMaterial);
      model.bones.neck.add(a.cap);
    }
  }
  if(a.cap)a.cap.visible=!!kit?.cap;
}

export {resortArt,resortSpot,hotelScreens,parasol,daybed,resortGuest,fitBeachKit};

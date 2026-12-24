/* Small parts on the near car models. The light faces retain the existing
   brake, reverse and indicator channels. No extra lights or reflection maps. */
import {GB} from './geometry.js';
import {shade} from './util.js';
import {AMBER,CHROME,HEAD,LR,REVW,TRIM,carBar,carSideAt,facet,lampRole,topSeam} from './index.js';

const rubber=0x14171c,graphite=0x343a40,bright=0xc8cdd1;

// Revolve the tread, bead and machined lip around X. Lay out each face
// from the outside in, so the recessed metal also faces the camera.
function roadWheel(R,style){
  const B=new GB(),n=32,steel=style==='steel',sport=style==='sport';
  const edge=steel ? .609 : sport ? .757 : .693;
  B.tube(-.126,0,0,.126,0,0,R,R,rubber,n,{top:false});
  for(const s of [-1,1]){
    const at=(d,r,a)=>[s*d,R*r*Math.cos(a),R*r*Math.sin(a)];
    const ring=(d,r,end,t,col)=>{
      const V=[],I=[];
      const dy=R*(r-t),dx=end-d,len=Math.hypot(dy,dx);
      for(let i=0;i<=n;i++){
        const a=s*i*2*Math.PI/n,k=i*2;
        const normal=[s*dy/len,Math.cos(a)*dx/len,Math.sin(a)*dx/len,1];
        V.push(...at(d,r,a),...normal,...at(end,t,a),...normal);
        if(i)I.push(k-2,k,k+1,k-2,k+1,k-1);
      }
      B._emit(V,I,col);
    };
    for(const d of [.038,.088])ring(d-.006,1.002,d+.006,1.002,0x060709);
    ring(.126,1,.148,.939,0x1b1d20);
    ring(.148,.939,.155,edge+.039,0x24272c);
    ring(.155,edge+.039,.151,edge,0x0f1316);
    ring(.151,edge,.156,edge-.034,bright);
    ring(.156,edge-.034,.145,edge-.062,0x7c858d);
    ring(.145,edge-.062,.096,edge-.067,graphite);
    const disc=(d,r,col,seg=n)=>B.tube(s*(d-.004),0,0,s*d,0,0,R*r,R*r,col,seg);
    disc(.097,edge-.065,0x111419);
    if(steel){
      ring(.114,.53,.145,.38,0x9fa5ac);
      ring(.145,.38,.153,.215,0x777e84);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        B.tube(...at(.121,.455,a),...at(.137,.455,a),.025,.021,0x171b20,8);
      }
    }else{
      disc(.108,edge-.15,0x808084);
      disc(.11,.315,0x34383c,16);
      const count=sport?5:7;
      for(let i=0;i<count;i++){
        const a=i*2*Math.PI/count;
        // The facets meet along a ridge down each spoke. Split the sports
        // spokes in pairs at the hub, with a darker outer bevel.
        const spoke=(bend,w)=>{
          const near=(q,d)=>at(.155+d,.158,a+(sport?bend:0)+q*w);
          const far=(q,d)=>at(.145+d,edge-.043,a+bend+q*w*.32);
          for(const k of [-1,1]){
            facet(B,[near(0,.007),near(k,0),far(k,0),far(0,.007)],k<0?bright:0x858f9a,[s,0,0]);
            facet(B,[near(k,0),near(k,-.024),far(k,-.022),far(k,0)],graphite,[0,-k*Math.sin(a),k*Math.cos(a)]);
          }
        };
        if(sport){spoke(.24,.19);spoke(-.24,.19);}
        else spoke(.115,.32);
      }
    }
    disc(.16,.206,steel?graphite:0x737b83,20);
    disc(.164,.118,0x15191d,16);
    disc(.165,.079,steel?0x42474e:bright,12);
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      B.tube(...at(.158,.16,a),...at(.165,.16,a),.012,.009,0x14171b,6);
      B.tube(...at(.165,.16,a),...at(.167,.16,a),.006,.006,bright,6);
    }
  }
  const g=B.build();g.deleteAttribute('uv');return g;
}

// A black seal, bright rim and separate lens. Work in local Z so both
// front and rear lenses sit beyond the end of the painted body.
function roundLamp(B,L,x,y,z,r,front,colour,role){
  const f=front?-1:1;
  const disc=(mesh,d,t,a,b,c)=>mesh.tube(x,y,z+f*d,x,y,z+f*t,r*a,r*b,c,20);
  disc(B,-.054,0,1,1,TRIM);
  disc(B,0,.012,.95,.86,CHROME);
  disc(B,.012,.019,.85,.75,graphite);
  lampRole(L,role,()=>{
    disc(L,.019,.022,.745,.71,colour);
    if(front){
      // Fluted glass over the reflector, catching a cool highlight at the top.
      for(let i=-3;i<=3;i++){
        const h=r*Math.sqrt(.46-i*i*.028);
        L.box(x+i*r*.167,y-h,z-.025,r*.066,h*2,.004,0xb5c4c8);
      }
      L.blob(x,y-r*.28,z-.028,r*.79,r*.61,.018,0xfffcec,{rings:4,seg:10});
    }else{
      disc(L,.022,.024,.56,.48,0x820d12);
      disc(L,.024,.029,.4,.34,colour);
    }
  });
}

// A continuous gasket and separate optical sections. On taller tail lamps
// reverse sits below the indicator. On wide ones it sits towards the plate.
function rearLamp(L,x,y,z,w,h,d,ind,side){
  const face=z+d*.5,vertical=h>w*.9;
  const lens=(u,v,a,b,col,role=LR.plain,depth=.009)=>lampRole(L,role,()=>
    L.box(side*(x+w*u),y+h*v,face+depth,w*a,h*b,.012,col));
  L.box(side*x,y,z,w,h,d,0x171b21);
  lens(0,.045,.94,.91,0x581219,LR.plain,.001);
  if(vertical){
    lens(0,.085,.77,.151,REVW,LR.rev);
    lens(0,.283,.77,.146,AMBER,ind);
    for(let j=0;j<3;j++)lens(0,.493+j*.155,.78,.115,0xff252a,LR.brake);
  }else{
    lens(-.374,.22,.143,.56,REVW,LR.rev);
    lens(.378,.18,.14,.64,AMBER,ind);
    for(const v of [.135,.715])lens(0,v,.549,.15,0xff3031,LR.brake);
    for(let i=-2;i<=2;i++)lens(i*.11,.355,.078,.287,0xd71620,LR.brake);
  }
}

function roadsterBody(B,L){
  // A shallow oval mouth with a rolled chrome lip and recessed vanes.
  B.loft([[-2.061,.352,.546,.391],[-2.012,.329,.561,.417]],CHROME,{nT:3,nB:3,seg:24});
  B.loft([[-2.064,.366,.532,.372],[-2.062,.36,.539,.381]],TRIM,{nT:3,nB:3,seg:24});
  for(let i=-6;i<=6;i++){
    const h=.146-.063*(i/6)**4;
    B.box(i*.054,.448-h/2,-2.067,.009,h,.01,0x858e94);
  }
  for(const s of [-1,1]){
    const ind=s<0?LR.indL:LR.indR;
    roundLamp(B,L,s*.619,.497,-2.014,.129,true,HEAD,LR.plain);
    lampRole(L,ind,()=>L.blob(s*.806,.425,-1.975,.11,.044,.077,AMBER,{seg:10,rings:4}));
    roundLamp(B,L,s*.626,.61,2.014,.112,false,0xff3034,LR.brake);
    for(const outer of [false,true]){
      const x=s*(outer ? .765 : .463);
      B.tube(x,.578,1.978,x,.578,2.015,.052,.049,CHROME,12);
      lampRole(L,outer?ind:LR.rev,()=>L.tube(x,.578,2.015,x,.578,2.022,.039,.037,outer?AMBER:REVW,12));
    }
    B.tube(s*.632,.496,1.997,s*.632,.496,2.005,.016,.016,CHROME,8);
    B.box(s*.56,.329,-2.071,.467,.018,.014,CHROME);
    B.box(s*.577,.35,2.08,.455,.019,.014,CHROME);
    // Chrome edging along the sill, below the painted door.
    B.box(s*.95,.29,0,.01,.015,1.685,CHROME);
  }
}

// Keep the tapered brake intake below the handle and within the door.
function sportsIntake(B,target,s){
  const at=(z,y,off)=>carSideAt(B,s,z,y,off).p;
  const outline=[[.46,.341],[.846,.353],[.925,.523],[.566,.413]];
  const lip=outline.map(([z,y])=>at(z,y,.019));
  facet(target,lip,0x101317,[s,0,0]);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    facet(target,[lip[i],lip[j],at(...outline[j],-.005),at(...outline[i],-.005)],graphite,[s,0,0]);
  }
  for(const z of [.585,.675,.765]){
    carBar(target,at(z,.357,.024),at(z+.064,.429+(z-.585)*.32,.024),[s,0,0],.014,.013,graphite);
  }
}

function sportsBody(B,L,col){
  // The stripes are paint on the bonnet. Sample the same loft as the
  // shut lines so they cannot stand up like rails over the curved nose.
  const dark=shade(col,.49);
  for(const s of [-1,1]){
    for(const [x,width] of [[.14,.124],[.225,.014]]){
      topSeam(B,[[s*x,-2.074],[s*x,-1.6],[s*x,-.907]],0xebebdf,width);
    }
    // A tapered blade on swept uprights with a pair of end plates.
    carBar(B,[s*.613,.80,1.843],[s*.613,.998,1.993],[s,0,0],.09,.037,TRIM);
    B.loft([[1.837,.964,1.016,.016],[2.082,.966,1.068,.016],[2.145,.985,1.091,.012]],dark,{x:s*.884,seg:8});
    const ind=s<0?LR.indL:LR.indR;
    // Sweep the lamps around the wings and turn up the outer end of the running light.
    const lens=(x,y,off=0)=>[s*x,y,-2.252+.028*((x-.393)/.46)**2-off];
    const led=(a,b,colour)=>carBar(L,lens(...a,.007),lens(...b,.007),[0,0,-1],.016,.009,colour);
    for(const [a,b] of [[.393,.626],[.626,.853]]){
      const bottom=x=>lens(x,.42+.084*(x-.393));
      const top=x=>lens(x,.548+.095*(x-.393));
      const panel=[bottom(a),bottom(b),top(b),top(a)];
      facet(B,panel,TRIM,[0,0,-1]);
      const back=panel.map(([x,y,z])=>[x,y,z+.16]);
      for(let j=0;j<4;j++){
        if(j===1&&a<.5||j===3&&a>.5)continue;
        const k=(j+1)%4;
        facet(B,[panel[j],panel[k],back[k],back[j]],graphite,[[0,-1,0],[s,0,0],[0,1,0],[-s,0,0]][j]);
      }
    }
    for(const x of [.492,.613,.726]){
      const [,y,z]=lens(x,.486+(x-.46)*.093);
      B.tube(s*x,y,z+.008,s*x,y,z-.012,.039,.036,CHROME,12);
      B.tube(s*x,y,z-.012,s*x,y,z-.015,.032,.029,0x222d37,12);
      L.tube(s*x,y,z-.015,s*x,y,z-.017,.022,.02,0xdbeeff,12);
    }
    led([.404,.538],[.626,.56],0xe1f5ff);
    led([.626,.56],[.842,.579],0xe1f5ff);
    lampRole(L,ind,()=>led([.832,.48],[.842,.566],AMBER));
    // Intake fins, sill extensions and rear diffuser.
    B.box(s*.781,.269,-2.196,.166,.132,.058,TRIM);
    for(const h of [.302,.352])B.box(s*.781,h,-2.231,.153,.013,.026,graphite);
    B.box(s*1.011,.212,0,.046,.041,1.958,graphite);
    for(const x of [.224,.383,.693])B.box(s*x,.174,2.193,.022,.093,.179,graphite);
    B.tube(s*.54,.236,2.09,s*.54,.236,2.319,.074,.07,CHROME,16);
    B.tube(s*.54,.236,2.319,s*.54,.236,2.322,.057,.055,0x090b0e,16);
  }
  B.loft([[1.814,.99,.998,.821],[1.884,.978,1.015,.89],[2.055,1.001,1.041,.89],[2.134,1.041,1.057,.865]],col,{seg:16,nT:6,nB:6});
  B.loft([[-2.276,.209,.237,.778],[-2.233,.202,.252,.909],[-2.027,.203,.241,.933]],TRIM,{seg:12});
  B.box(0,.199,2.192,1.644,.098,.171,TRIM);
}

function vanBody(B,L,col){
  const inset=shade(col,.84);
  for(const s of [-1,1]){
    // Rubber glazing seals and a metal centre stile on the twin rear doors.
    B.box(s*.427,1.389,2.531,.778,.69,.049,TRIM);
    B.box(s*.427,1.418,2.56,.721,.63,.014,0x202e3c);
    B.box(s*.427,1.44,2.569,.694,.585,.009,0x324153);
    for(const h of [.654,1.457,1.963]){
      B.box(s*.869,h,2.532,.133,.074,.038,graphite);
      B.cyl(s*.887,h-.014,2.554,.025,.102,0x606973,8);
    }
    for(const [a,b] of [[-.78,-.622],[-.598,.898],[.922,1.265]]){
      B.box(s*1.025,.51,(a+b)/2,.039,.124,b-a,TRIM);
      B.box(s*1.029,.615,(a+b)/2,.041,.008,b-a,0x72777e);
    }
    B.box(s*1.01,1.183,1.527,.025,.044,1.194,TRIM);
    B.box(s*1.023,1.211,1.527,.012,.012,1.186,bright);
    for(const [mid,w] of [[.15,1.21],[1.658,1.147]]){
      B.box(s*1.012,1.416,mid,.016,.57,w,inset);
      B.box(s*1.022,1.448,mid,.007,.525,w-.05,col);
    }
    B.box(s*.701,.342,-2.591,.316,.108,.036,TRIM);
    B.box(s*.701,.37,-2.612,.172,.044,.012,0x89949e);
    B.box(s*.647,.456,2.623,.223,.028,.012,0x962327);
  }
  B.box(.16,1.087,2.546,.184,.073,.039,TRIM);
  B.box(.16,1.123,2.569,.128,.021,.023,0x707881);
  B.box(0,2.139,2.524,.529,.069,.044,TRIM);
  lampRole(L,LR.brake,()=>L.box(0,2.151,2.55,.472,.038,.01,0xff272a));
  B.box(0,.229,2.576,1.436,.077,.299,TRIM);
  for(let i=-5;i<=5;i++)B.box(i*.12,.304,2.678,.016,.008,.089,graphite);
}
export {sportsIntake,roadWheel,rearLamp,roadsterBody,sportsBody,vanBody};

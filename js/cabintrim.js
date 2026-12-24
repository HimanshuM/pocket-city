/* ---------- driver cabin finishing ---------- */
import {shade} from './util.js';
import {carBar,facet} from './index.js';

// Negative U selects the interior finish in the car shader.
// Keep V as the body lighting index, with 31 for the open roadster.
function trimFinish(B,start,kind){
  for(let i=start;i<B.uv.length;i+=2){
    B.uv[i]=-kind;
    B.uv[i+1]=B._glass?B.uvy:31;
  }
}

function cabinRoof(B,sport,tan){
  const {g,wb,yb}=B._glass,{rf,rr,wr,yr,zf}=g;
  const cloth=sport?0x646970:tan?0xc6b9a4:0xa1a5a8;
  const edge=shade(cloth,.62),rim=shade(cloth,.37),seal=0x131820;
  const start=B.uv.length,under=yr-.041,down=[0,-1,0];
  // A shallow fabric tray tucked under the metal roof, with rolled edges
  // at the side windows. Leave the original glass opening and seals exposed.
  const strip=(a,b,col)=>facet(B,[a[0],a[1],b[1],b[0]],col,down);
  const rail=(x,h)=>[[x,under-h,rf-.02],[x,under-h,rr+.012]];
  strip(rail(-wr+.09,0),rail(wr-.09,0),cloth);
  for(const s of [-1,1]){
    const a=rail(s*(wr-.09),0),b=rail(s*(wr-.042),.011),c=rail(s*(wr-.012),.011);
    strip(a,b,shade(cloth,.87));strip(b,c,edge);
    carBar(B,...c,down,.023,.019,seal);
    // Wrap the A-pillar from the windscreen gasket to the door seal.
    // Section offsets are distances inwards and rearwards from the glass corner.
    const section=[[.075,.02],[.072,.046],[.057,.065],[.029,.073],[.015,.066]];
    const point=([x,z],t)=>[s*(wb+(wr-wb)*t-x),yb+(yr-yb)*t,zf+(rf-zf)*t+z];
    const out=[-s,0,1];
    for(let i=1;i<section.length;i++){
      const a=section[i-1],b=section[i];
      facet(B,[point(a,0),point(b,0),point(b,.958),point(a,.958)],shade(cloth,[0,.58,.93,.80,.48][i]),out);
    }
    carBar(B,point([.015,.078],0),point([.015,.078],.958),out,.015,.014,seal);
    carBar(B,point([.068,.053],.04),point([.068,.053],.933),out,.003,.002,rim);
  }
  // Recess the fold-away passenger grab handle into the edge of the liner.
  const grip=wr-.064,mid=rf+Math.min(.354,(rr-rf)*.56);
  for(const s of [-1,1]){
    B.box(grip,under-.031,mid+s*.107,.046,.031,.051,rim);
    B.tube(grip,under-.025,mid+s*.108,grip-.017,under-.053,mid+s*.084,.015,.012,cloth,7);
  }
  B.tube(grip-.017,under-.053,mid-.09,grip-.017,under-.053,mid+.09,.013,.013,cloth,8,{bot:true});

  // Folded visors. Use the available space beside the overhead console.
  const width=Math.min(.42,wr-.218),z=rf+.107,h=under-.016;
  for(const s of [-1,1]){
    const x=s*(.124+width*.5);
    const pad=(y,w,d,c)=>B.blob(x,y,z,w,.012,d,c,{n:8,seg:12,rings:3,dark:1});
    pad(h+.006,width+.004,.164,edge);
    pad(h,width,.16,cloth);
    // Recessed vanity cover and a raised pull along its trailing edge.
    pad(h-.004,width*.61,.111,edge);
    pad(h-.006,width*.584,.102,shade(cloth,.91));
    B.box(x,h-.009,z+.04,.057,.004,.006,rim);
    for(const side of [-1,1]){
      const clip=x+side*(width*.5-.021);
      B.box(clip,h-.004,z-.078,.027,.029,.025,edge);
      B.tube(clip-.018,h+.002,z-.065,clip+.018,h+.002,z-.065,.006,.006,rim,6);
    }
  }
  // Recessed, ribbed reading light lenses with a rocker in the centre.
  trimFinish(B,start,6);
  const panel=rf+.163,lights=B.uv.length;
  B.blob(0,h-.003,panel,.211,.029,.202,edge,{seg:12,rings:3,n:7});
  const bottom=(x,y,z,w,d,col)=>facet(B,[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],
    [x+w/2,y,z+d/2],[x-w/2,y,z+d/2]],col,down);
  bottom(0,h-.004,panel,.18,.132,rim);
  for(const s of [-1,1]){
    const x=s*.057;
    bottom(x,h-.005,panel,.056,.103,0xe0ded3);
    for(let i=-4;i<=4;i++)bottom(x,h-.006,panel+.01*i,.054,.002,0xaba99f);
  }
  bottom(0,h-.005,panel,.034,.05,0x1b1e25);
  bottom(0,h-.006,panel,.028,.044,0x777c7e);
  bottom(0,h-.007,panel+.012,.019,.003,0xd5d5cc);
  trimFinish(B,lights,7);
}

function doorTrim(B,s,x,base,z,h,len){
  const start=B.uv.length,top=base+h,at=d=>x-s*d;
  const graphite=0x282d34,alloy=0xa5b2bb;
  // Bridge the inside of the window seal to the upholstered sill.
  if(B._glass){
    const {yb,wb,g}=B._glass;
    const end=Math.min(g.zr,z+len*.52),span=end-g.zf;
    // The curved shell ends higher than the level sill on sports cars.
    // Follow its cut exactly, including where it widens behind the seat.
    const outer=([w,y,t])=>[s*w,y,t],inner=([,,t])=>[s*(wb-.066),yb-.003,t];
    for(let i=1;i<B.sill.length;i++){
      const a=B.sill[i-1],b=B.sill[i];
      if(Math.max(a[0],b[0])<wb-.066)continue;
      facet(B,[outer(a),outer(b),inner(b),inner(a)],graphite,[0,1,0]);
    }
    const depth=Math.abs(s*wb-x)-.013;
    B.box(x+s*(depth/2-.003),yb-.007,g.zf+span/2,depth,.013,span,graphite);
    B.box(s*(wb-.022),yb+.004,g.zf+span/2,.018,.009,span,0x0b1015);
  }
  // Padded shoulder on the window sill, with a fine metal return.
  B.blob(at(.002),top-.029,z,.056,.036,len,graphite,{n:6,seg:10,rings:3});
  B.box(at(.019),top-.031,z,.012,.004,len*.97,alloy);
  // Inset latch with an angled pull and the small lock tab at its pivot.
  const latch=base+h*.79,lever=z-len*.22;
  B.blob(at(.013),latch-.034,lever,.052,.064,.172,0x0c1016,{n:5,seg:10,rings:3});
  carBar(B,[at(.034),latch,lever-.048],[at(.05),latch+.008,lever+.048],[-s,0,0],.015,.012,alloy);
  B.box(at(.041),latch+.005,lever-.057,.009,.009,.013,0xc65039);
  // A raised arm pad and separate pull bridge leave a finger recess.
  const y=base+h*.51,length=Math.min(.47,len*.57),middle=z+.11*len;
  B.blob(at(.031),y-.05,middle,.096,.061,length,graphite,{n:5,seg:10,rings:3});
  const pull=middle+length*.04;
  B.box(at(.056),y+.008,pull,.042,.005,.146,0x080c10);
  for(const e of [-1,1]){
    B.tube(at(.035),y,pull+e*.089,at(.081),y+.052,pull+e*.074,.014,.011,graphite,6);
  }
  B.tube(at(.081),y+.052,pull-.078,at(.081),y+.052,pull+.078,.011,.011,alloy,7,{bot:true});
  const rocker=pull-.14;
  B.box(at(.042),y+.005,rocker,.047,.007,.068,0x090d13);
  B.box(at(.042),y+.012,rocker,.032,.007,.042,0x565e6a);
  B.box(at(.042),y+.019,rocker-.009,.017,.001,.004,0xd8e0dc);
  trimFinish(B,start,7);
  // Continue the dashboard's brushed strip and its dim blue night light.
  const strip=B.uv.length;
  B.box(at(.025),top-.03,z,.002,.0018,len*.95,alloy);
  trimFinish(B,strip,3.0885);
  for(let i=strip+1;i<B.uv.length;i+=2)B.uv[i]+=32;
}

// The lid follows the sloped lower dashboard below the metal strip.
function glovebox(B,w,y,z,trim){
  const start=B.uv.length,left=.239,right=w-.03,x=(left+right)/2;
  const at=(u,v,d)=>[u,y-.098-v,z+.016-v/3+d];
  const patch=(a,b,t,h,d,col)=>facet(B,[at(a,t,d),at(b,t,d),at(b,t+h,d),at(a,t+h,d)],col,[0,-.33,1]);
  patch(left,right,.003,.089,.002,0x0c0e12);
  patch(left+.005,right-.005,.007,.081,.003,trim);
  patch(x-.069,x+.069,.015,.04,.004,0x12151b);
  carBar(B,at(x-.052,.022,.01),at(x+.052,.022,.01),[0,-.316,.949],.013,.012,0xbcc4c9);
  patch(x-.036,x+.036,.037,.002,.005,0x626970);
  trimFinish(B,start,7);
}
export {cabinRoof,doorTrim,glovebox,trimFinish};

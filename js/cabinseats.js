/* ---------- upholstery and centre tunnel of the player's car ---------- */
import {shade} from './util.js';
import {trimFinish} from './cabintrim.js';
import {carBar,facet} from './index.js';

// Follow a curved centre pad around both shoulders, rolling its outer
// edges into the side supports. U carries distance along the upholstery.
function cushion(B,x,y,z,back,length,col){
  const start=B.uv.length,V=[],I=[],rows=back?6:4;
  const profile=[[-.161,-.012,.56],[-.14,0,.92],[-.128,.003,1],[0,.009,1],[.128,.003,1],[.14,0,.92],[.161,-.012,.56]];
  for(let i=0;i<=rows*2;i++){
    const t=i/(2*rows),d=t*length,roll=i%2 ? .004 : 0;
    for(const [u,b,k] of profile){
      const h=b+roll;
      const side=u*(back&&t>.82?1-(t-.82)*.45:1);
      if(back)V.push(x+side,y+d,z-h+.005*t,2*u,.02,-1,k);
      else V.push(x+side,y+h,z-d,2*u,1,0,k);
    }
    if(!i)continue;
    for(let j=1;j<profile.length;j++){
      const a=(i-1)*profile.length+j-1,b=a+profile.length;
      if(back)I.push(a,b,a+1,b,b+1,a+1);
      else I.push(a,a+1,b,b,a+1,b+1);
    }
  }
  B._emit(V,I,col);
  trimFinish(B,start,9);
  for(let i=start;i<B.uv.length;i+=2){
    const p=i/2*3;
    // The upper bank of V selects contrasting thread on the sports seats.
    if(B.cabinType==='sports')B.uv[i+1]+=32;
    B.uv[i]-=back?B.p[p+1]-y:z-B.p[p+2];
  }
}

function frontSeat(B,x,z,top,w,trim,sport){
  const start=B.uv.length,h=sport ? .489 : .542;
  const leather=shade(trim,1.13);
  for(const s of [-1,1]){
    const side=x+s*(w*.5-.048);
    B.blob(side,top+.006,z,w*.217,h+.053,.186,leather,{seg:12,rings:6,n:3.5});
    B.blob(side,top-.048,z-.189,.094,.089,.381,leather,{seg:10,rings:4,n:3});
    if(s===Math.sign(x))continue;
    // The tongue enters a buckle alongside the cushion, above the seat rail.
    const bx=x+s*.236;
    B.box(bx,top+.015,z-.108,.038,.088,.062,0x191f26);
    B.box(bx,top+.103,z-.108,.028,.009,.042,0xcb3c33);
    B.box(bx,top+.108,z-.121,.027,.006,.009,0x202127);
  }
  trimFinish(B,start,8);
  const pad=shade(trim,1.25);
  cushion(B,x,top+.045,z-(sport ? .035 : .046),true,h,pad);
  cushion(B,x,top+.006,z-.056,false,.328,pad);
}

// Edge binding and woven webbing share each bend. Both faces are visible
// through the windows. Offsets are measured from the hip in the seat frame.
function webbing(B,route){
  const start=B.uv.length;
  // Round each bend while preserving the endpoints and both bound edges.
  const path=[route[0]];
  for(let i=1;i<route.length-1;i++){
    for(const t of [.25,.75])path.push(route[i].map((v,j)=>v+(route[i-1][j]-v)*(1-t)**2*.5+(route[i+1][j]-v)*t*t*.5));
  }
  path.push(route[route.length-1]);
  const at=([x,y,z,a,b,c],t)=>[x+a*t,y+b*t,z+c*t];
  const edges=[-1,-.86,.86,1];
  for(let i=1;i<path.length;i++)for(let j=1;j<edges.length;j++){
    const prev=path[i-1],next=path[i],l=edges[j-1],r=edges[j];
    const q=[at(prev,l),at(prev,r),at(next,r),at(next,l)];
    const col=j===2?0x343b43:0x15191f;
    facet(B,q,col,[0,0,-1]);facet(B,q.slice().reverse(),col,[0,0,1]);
  }
  trimFinish(B,start,10);
}

function frontBelts(B,seat,fit){
  const {top,hz}=seat;
  const h=.665*fit,outer=.567;
  const hardware=B.uv.length;
  for(const s of [-1,1]){
    // Seat-mounted guides also suit the open roadster and van bulkhead.
    B.box(s*outer,top+h-.069,hz+.167,.062,.079,.052,0x21242b);
    B.box(s*outer,top+h-.012,hz+.131,.059,.019,.029,0x85898d);
    B.box(s*outer,top+h-.009,hz+.114,.047,.012,.008,0x101418);
  }
  const buckle=-.134;
  B.box(buckle,top+.107,hz+.045,.026,.04,.016,0xb0b5b5);
  B.box(buckle,top+.131,hz+.047,.042,.023,.026,0x232831);
  trimFinish(B,hardware,8);
  // The chest stays planted as the arms steer. Scale the chest section
  // with the sports driver's skeleton and keep both anchors on the seat.
  const chest=(x,y,z,a=.019,b=.011,c=0)=>[-.37+x*fit,top+y*fit,hz+z*fit,a,b,c];
  const tongue=[buckle,top+.144,hz+.04,.008,.019,0];
  webbing(B,[
    [-outer,top+h,hz+.145,.022,0,0],
    chest(-.144,.671,.058,.022,0,0),chest(-.13,.672,.005,.022,.003,0),
    chest(-.122,.65,-.038,.022,.003,0),
    chest(-.113,.62,-.056),chest(-.091,.56,-.077),chest(-.059,.50,-.093),
    chest(-.015,.43,-.105),chest(.041,.34,-.113),chest(.094,.26,-.108,.019,.011,.009),
    chest(.153,.212,-.085,.014,.018,.013),chest(.198,.184,-.041,.011,.019,.009),tongue
  ]);
  // The low bucket seats raise the knees relative to the hip.
  const lift=(1-fit)*.26;
  webbing(B,[
    [-.59,top+.056,hz+.035,0,.022,0],
    chest(-.19,.175+lift,-.102,0,.018,.013),chest(-.148,.207+lift,-.139,0,.011,.019),
    chest(-.078,.216+lift,-.151,0,.009,.02),chest(0,.215+lift,-.157,0,.009,.02),
    chest(.097,.214+lift,-.153,0,.009,.02),chest(.164,.204+lift,-.12,0,.013,.018),
    chest(.206,.17,-.047,0,.022,0),tongue
  ]);
  // Passenger webbing rests against the outboard bolster until occupied.
  webbing(B,[[outer,top+h,hz+.122,.022,0,0],[.573,top+h-.057,hz+.045,.022,0,0],
    [.58,top+.28,hz+.046,.022,0,.005],[.594,top+.055,hz+.042,.022,0,.006]]);
}

// Electronic automatic selector. Only the knob, stem and sliding plate
// move. A common uniform also lights the matching letter beside the slot.
function centreConsole(B,seat,trim){
  const {top,floor,hz}=seat,z=hz-.353,y=top+.143;
  const width=B.cabinType==='suv' ? .24 : .208;
  const leather=0x30343b,black=0x10151b,bright=0xbec8ca;
  const part=(kind,build)=>{
    const start=B.uv.length;
    build();
    trimFinish(B,start,kind);
  };
  const pad=(x,h,d,w,t,l,col)=>B.blob(x,y+h,z+d,w,t,l,col,{n:6,seg:12,rings:4});
  part(8,()=>{
    B.box(0,floor,hz-.216,width,y-floor-.012,.724,leather);
    pad(0,-.037,.085,width+.01,.043,.688,leather);
    // Raised leather arm pad, with a welt around its lower edge.
    pad(0,.001,.366,.201,.043,.262,black);
    pad(0,.028,.366,.195,.045,.257,trim);
    pad(0,.002,-.005,.186,.015,.229,black);
  });
  part(11,()=>{
    pad(0,.011,-.005,.174,.009,.215,bright);
    for(const s of [-1,1])B.box(s*.097,y-.003,z+.012,.004,.005,.425,0x989fa3);
  });
  const x=.018;
  part(8,()=>{
    pad(0,.016,-.005,.159,.009,.199,0x272f37);
    pad(x,.021,0,.075,.008,.164,0x06090d);
    pad(-.046,.021,0,.04,.006,.154,black);
  });
  // A recessed cup well between the gate and the armrest.
  const cup=z+.171;
  part(11,()=>B.cyl(0,y+.002,cup,.061,.014,0x868e94,24));
  part(8,()=>{
    B.cyl(0,y+.016,cup,.056,.001,0x080a0e,24);
    B.cyl(0,y+.017,cup,.043,.001,0x171b22,24);
    for(const s of [-1,1])B.box(s*.047,y+.016,cup,.013,.008,.036,leather);
  });
  const letter=(kind,offset,lines)=>part(kind,()=>{
    const pt=([u,v])=>[-.046+.009*u,y+.028,z+offset+.013*v];
    for(const path of lines)for(let i=1;i<path.length;i++){
      const a=pt(path[i-1]),b=pt(path[i]),k=.0016/Math.hypot(b[0]-a[0],b[2]-a[2]);
      const dx=(a[2]-b[2])*k,dz=(b[0]-a[0])*k;
      const side=(p,s)=>[p[0]+dx*s,p[1],p[2]+dz*s];
      facet(B,[side(a,1),side(b,1),side(b,-1),side(a,-1)],bright,[0,1,0]);
    }
  });
  letter(12,.045,[[[-.8,1],[-.8,-1],[.14,-1],[.8,-.6],[.8,.6],[.14,1],[-.8,1]]]);
  letter(13,-.045,[[[-.8,1],[-.8,-1],[.42,-1],[.8,-.77],[.8,-.22],[.42,0],[-.8,0]],[[0,0],[.85,1]]]);
  part(14,()=>{
    pad(x,.026,0,.063,.009,.066,0x515960);
    B.tube(x,y+.033,z,x,y+.109,z+.013,.023,.015,bright,12);
    B.tube(x,y+.038,z,x,y+.061,z+.004,.027,.021,0x1d2028,12);
    pad(x,.086,.01,.062,.061,.079,black);
    pad(x,.119,.01,.069,.017,.085,bright);
    pad(x,.127,.01,.066,.031,.082,leather);
    pad(x,.154,.01,.051,.006,.064,0x14191f);
    B.box(x,y+.099,z-.031,.043,.014,.009,0x828b93);
  });
}
export {frontSeat,frontBelts,centreConsole};

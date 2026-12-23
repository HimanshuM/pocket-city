/* Cabin artwork shares the plate and grille atlas. All pieces go into
   the car or the swinging door, so they use the existing draw calls. */
import {shade} from './util.js';
import {atlasUv,facet} from './index.js';  // files loaded later

function cabinArt(g,needles=true){
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const circle=(x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill();};
  const line=(points,w,c)=>{
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();
    for(const [x,y] of points)g.lineTo(x,y);
    g.stroke();
  };
  g.save();
  rect(256,0,256,128,'#10151b');
  // Two inset dials. Redline and speed markings stay legible beside the rim.
  for(const x of [320,448]){
    const y=64;
    circle(x,y,59,'#69747e');circle(x,y,56,'#d6dadd');circle(x,y,54,'#161c23');
    g.font='bold 10px sans-serif';g.textAlign='center';g.textBaseline='middle';
    for(let j=0;j<=40;j++){
      const a=(j-20)*.119;
      const at=r=>[x+r*Math.sin(a),y-r*Math.cos(a)];
      const ink=x===320&&j>=32?'#ff5036':'#e4f5ff';
      line([at(50),at(j%5?46:41)],j%5?1.2:2.6,ink);
      if(!(j%5)){g.fillStyle=ink;g.fillText(String(x===320?j/5:j*5),...at(32));}
    }
    g.font='bold 8px sans-serif';g.fillStyle='#85dae8';
    g.fillText(x===320?'x1000':'km/h',x,y+22);
    if(needles)line([[x+5,y-4],[x-31,y+(x===320?4:22)]],3,'#ff521d');
    circle(x,y,7,'#83868a');circle(x,y,5,'#242b30');
  }
  if(!needles){g.restore();return;}
  // Navigation display, twin air vents and climate controls.
  rect(0,128,256,128,'#101b26');rect(8,135,189,114,'#253844');
  for(let j=0;j<6;j++)for(let i=0;i<8;i++)
    rect(11+i*23,138+j*18,20,15,(i+3*j)%7?'#364e59':'#427866');
  line([[7,218],[53,212],[75,170],[91,158],[197,149]],9,'#23789f');
  line([[9,182],[108,182],[125,194],[196,194]],4,'#8c9ca5');
  line([[96,247],[96,182],[146,182],[146,146]],6,'#50edf7');
  circle(146,146,6,'#ff9564');
  line([[87,223],[96,207],[105,223],[96,219],[87,223]],4,'white');
  g.fillStyle='#ecfaf9';g.font='bold 14px sans-serif';g.fillText('FM',225,152);
  for(let i=0;i<5;i++)rect(207+i*8,182-i%3*7,5,12+i%3*7,'#77d6d1');
  for(let i=0;i<3;i++)rect(208,210+i*8,35-i*4,3,'#b1c2cb');
  rect(256,128,256,64,'#0b0f12');
  for(let i=0;i<5;i++){
    rect(263,133+11*i,242,5,'#4d5154');rect(263,133+11*i,242,1,'#babdbd');
  }
  rect(377,131,14,57,'#16181a');rect(362,156,44,7,'#adafae');
  rect(256,192,256,64,'#15181d');
  for(const x of [302,384,466]){
    circle(x,224,27,'#c0c5c8');circle(x,224,23,'#24292f');
    rect(x-2,201,4,11,'#fff');
    for(let i=-5;i<=5;i++)circle(x+19*Math.sin(i*.42),224-19*Math.cos(i*.42),1.8,i<0?'#51c2ff':'#ff7859');
  }
  // Perforated seat inserts, raised seams, and a door panel with a speaker.
  rect(0,256,192,256,'#adadad');
  for(let y=260;y<512;y+=5)for(let x=4;x<192;x+=5)rect(x,y,2,2,'#686868');
  for(let y=285;y<505;y+=34){
    rect(14,y,164,2,'#737373');rect(14,y+2,164,2,'#c5c5c5');
  }
  for(const x of [9,182])for(let y=260;y<510;y+=8)rect(x,y,2,5,'#f6f2ea');
  rect(192,256,320,256,'#24272b');
  rect(192,261,320,15,'#42474b');rect(192,277,320,3,'#c1c7c8');
  rect(195,282,314,101,'#554940');
  for(let i=202;i<507;i+=7)rect(i,293,4,1,'#e2c6a1');
  rect(283,402,211,87,'#0e1014');rect(283,427,211,62,'#33363b');
  rect(283,427,211,3,'#767a7c');
  circle(239,445,39,'#74787a');circle(239,445,37,'#16181c');
  for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++)if(i*i+j*j<76)circle(239+i*4,445+j*4,1.15,'#666b6c');
  g.restore();
}

const dark=0x252831,metal=0xb4babd;
// The baked atlas and the driver's live displays share the same sloped surfaces.
function dashPanel(x,h,z,sx,sy){
  const at=(u,v)=>[x+u*sx/2,h+v*sy/2,z-v*sy*.085];
  return [at(-1,-1),at(1,-1),at(1,1),at(-1,1)];
}
// Keep the pod close to the steering column, even with the roadster's deep dash.
// Offset the centre stack to clear the right hand at the wheel.
const stackX=.074;
function instrumentFaces(seat,roadster){
  const y=seat.wheelY,z=roadster?-.315:seat.wheelZ-.18;
  return [dashPanel(-.37,y+.016,seat.wheelZ-.125,.335,.14),dashPanel(stackX,y-.057,z+.047,.268,.128)];
}
function dashboard(B,seat,w,nose,trim,roadster=false){
  const {wheelY:y,wheelZ,top,hz}=seat;
  const z=roadster?-.315:wheelZ-.18;
  const panel=(points,uv)=>B.tquad(points,[0,.168,.986],0xffffff,atlasUv(...uv));
  const [gauges,screen]=instrumentFaces(seat,roadster);
  // A padded brow, sloping fascia and a lower glovebox.
  const face=y+.036;
  const base=B._glass?.yb??.83;
  const profile=[[Math.min(base-.12,face-.29),nose],[base-.018,nose],[face-.005,z-.092],[face,z-.034],[face-.026,z],
    [face-.122,z+.016],[face-.134,z+.016],[face-.23,z-.016],[face-.314,z-.087]];
  for(let i=1;i<profile.length;i++){
    const [a,b]=profile[i-1],[c,d]=profile[i];
    facet(B,[[-w,a,b],[w,a,b],[w,c,d],[-w,c,d]],i===5?metal:i>5?trim:dark,[0,d-b,a-c]);
  }
  // Close the two ends above the window sill, visible through the glass.
  for(const s of [-1,1]){
    const end=profile.map(([h,d])=>[s*w,h,d]);
    for(let i=1;i+1<end.length;i++)facet(B,[end[0],end[i],end[i+1]],dark,[s,0,0]);
  }
  const rim=0x101419,pod=wheelZ-.142;
  B.loft([[z-.112,y-.057,y+.052,.16],[z-.03,y-.07,y+.101,.203],[pod,y-.07,y+.10,.203]],rim,{x:-.37,nT:4,seg:12});
  panel(gauges,[256,0,512,128]);
  for(const s of [-1,1]){
    panel(dashPanel(s*(w-.1),y-.036,z+.015,.141,.061),[256,128,512,192]);
    panel(dashPanel(stackX+s*.079,y-.143,z+.04,.144,.034),[256,128,512,192]);
  }
  B.box(stackX,y-.225,z+.012,.306,.238,.031,rim);
  panel(screen,[0,128,256,256]);
  panel(dashPanel(stackX,y-.185,z+.052,.238,.061),[256,192,512,256]);
  B.box(.37,y-.126,z+.02,.115,.019,.015,metal);
  if(!roadster){
    const h=top+.117;
    B.box(0,seat.floor,hz-.215,.208,h-seat.floor,.695,dark);
    B.box(0,h,hz-.196,.169,.012,.267,metal);
    B.box(0,h+.012,hz-.196,.147,.008,.237,0x111216);
    B.tube(0,h+.015,hz-.258,0,h+.127,hz-.226,.032,.017,0x64676c,7);
    B.blob(0,h+.112,hz-.226,.071,.058,.088,dark,{seg:7,rings:3,n:3});
    B.blob(0,h,hz+.067,.189,.064,.208,trim,{seg:6,rings:3,n:4});
  }
}
function seatInserts(B,x,z,top,w,trim,sport){
  const face=z-(sport ? .028 : .04),h=sport ? .489 : .542;
  const half=w*.345,stitch=shade(trim,1.52);
  const point=(s,u)=>[x+s*half,top+.044+h*u,face+.006*u];
  B.tquad([point(1,0),point(-1,0),point(-1,1),point(1,1)],[0,0,-1],stitch,atlasUv(0,256,192,512));
  const at=(s,d)=>[x+s*half,top+.003,z-d];
  B.tquad([at(-1,.354),at(1,.354),at(1,.07),at(-1,.07)],[0,1,0],stitch,atlasUv(0,256,192,512));
  for(const s of [-1,1]){
    const side=x+s*(half+.02);
    B.blob(side,top+.014,z+.012,w*.194,h+.031,.173,trim,{seg:6,rings:4,n:3});
    if(s===Math.sign(x))continue;
    B.box(x+s*(w*.5+.008),top+.014,z-.096,.031,.06,.053,0x252528);
    B.box(x+s*(w*.5+.008),top+.074,z-.096,.027,.01,.038,0xbb3929);
  }
}
function doorPanel(B,s,x,base,z,h,len){
  const at=(u,v)=>[x,base+h*v,z+s*len*u];
  B.tquad([at(-.5,0),at(.5,0),at(.5,1),at(-.5,1)],[-s,0,0],0xffffff,atlasUv(192,256,512,512));
  B.box(x-s*.021,base+h*.765,z-len*.223,.048,.034,.143,0x13161b);
  B.box(x-s*.046,base+h*.772,z-len*.214,.014,.016,.095,metal);
}
export {stackX,cabinArt,dashPanel,instrumentFaces,dashboard,seatInserts,doorPanel};

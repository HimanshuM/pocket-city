/* ---------- sound: engine, tyre screech and crashes, all made in the browser (no audio files) ---------- */
import * as THREE from 'three';
import {R0,clamp} from './util.js';
import {camera} from './renderer.js';
import {player} from './player.js';
import {playing} from './input.js';
import {rain} from './index.js';  // (files loaded later: index.js runs every module in order)
// Browsers only allow sound after the player clicks or presses a key, so initAudio() runs on the first input.
let actx=null,master=null,eng=null,screech=null,rainSnd=null,noiseBuf=null,lastThud=0,muted=false;
try{muted=localStorage.getItem('pocketCity.muted')==='1';}catch(e){}
function initAudio(){
  if(actx){if(actx.state==='suspended'&&!document.hidden)actx.resume();return;}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  actx=new AC();master=actx.createGain();master.gain.value=muted?0:0.7;
  // a gentle limiter on everything, so sudden peaks (crashes) never spike in earphones
  const comp=actx.createDynamicsCompressor();comp.threshold.value=-20;comp.knee.value=12;comp.ratio.value=4;
  master.connect(comp);comp.connect(actx.destination);
  // engine: a soft tone built from a few harmonics (a sawtooth or square buzzes harshly), a sine an octave
  // down for rumble, and a gentle low-pass filter with no resonant peak that opens a little with throttle
  const o1=actx.createOscillator(),o2=actx.createOscillator(),sub=actx.createGain(),lp=actx.createBiquadFilter(),g=actx.createGain();
  const harm=new Float32Array([0,1,0.55,0.4,0.22,0.15,0.08,0.05]);
  o1.setPeriodicWave(actx.createPeriodicWave(harm,new Float32Array(harm.length)));o2.type='sine';
  sub.gain.value=0.6;lp.type='lowpass';lp.Q.value=0.5;g.gain.value=0;
  o1.connect(lp);o2.connect(sub);sub.connect(lp);lp.connect(g);g.connect(master);o1.start();o2.start();
  eng={o1,o2,lp,g};
  // white noise, shared by the tyre screech (a narrow band of it) and crashes
  noiseBuf=actx.createBuffer(1,actx.sampleRate,actx.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const src=actx.createBufferSource(),bp=actx.createBiquadFilter(),sg=actx.createGain();
  src.buffer=noiseBuf;src.loop=true;bp.type='bandpass';bp.frequency.value=1700;bp.Q.value=6;sg.gain.value=0;
  src.connect(bp);bp.connect(sg);sg.connect(master);src.start();screech={bp,g:sg};
  // rain: a soft hiss of filtered noise (muffled to a drum on the roof when you're in a car)
  const rs=actx.createBufferSource(),hp=actx.createBiquadFilter(),rl=actx.createBiquadFilter(),rg=actx.createGain();
  rs.buffer=noiseBuf;rs.loop=true;rs.playbackRate.value=0.83;hp.type='highpass';hp.frequency.value=450;rl.type='lowpass';rl.frequency.value=4500;rl.Q.value=0.5;rg.gain.value=0;
  rs.connect(hp);hp.connect(rl);rl.connect(rg);rg.connect(master);rs.start();rainSnd={lp:rl,g:rg};
}
function setMuted(m){muted=m;if(master)master.gain.setTargetAtTime(m?0:0.7,actx.currentTime,0.05);try{localStorage.setItem('pocketCity.muted',m?'1':'0');}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!actx)return;if(document.hidden)actx.suspend();else actx.resume();});

const GEARS=[0,8,15,22,29,40];  // m/s where each of the 5 gears starts
// Shared by the synthesizer and the dashboard, even without an AudioContext.
const motor={rpm:850,gear:1,thr:0,tg:0};
function updateMotor(c,dt,inp){
  if(!c){motor.rpm=0;return;}
  if(c.eng||c.ign>0){motor.rpm=c.eng==='crank'||c.ign>0?260:0;motor.gear=0;return;}
  // gears are spread over each car's own top speed; pitch makes vans deeper and sports cars higher
  const sp=Math.abs(c.v)*34/c.T.top,thr=Math.abs(inp.y);let gi=0;while(gi<4&&sp>GEARS[gi+1])gi++;
  const tg=(sp-GEARS[gi])/(GEARS[gi+1]-GEARS[gi]);
  // revs climb through each gear and drop at the change; standing still, the throttle just revs the engine
  if(c.blip){c.blip=false;motor.rpm=2700;}  // (it caught: a rev, settling to idle)
  const target=sp<0.5?850+thr*1800:gi?2200+tg*2800:850+tg*4150;
  motor.rpm+=(target-motor.rpm)*(1-Math.exp(-dt*8));
  motor.gear=gi+1;motor.thr=thr;motor.tg=tg;
}
function updateAudio(dt,inp){
  const c=player.car;
  updateMotor(c,dt,inp);
  if(!actx)return;const t=actx.currentTime;
  updateHorn(!!(c&&playing()&&inp.horn));
  const muf=c||player.inside||player.bus||player.train||player.taxi;rainSnd.g.gain.setTargetAtTime(playing()?rain*(muf?(c?0.07:0.05):0.1):0,t,0.5);rainSnd.lp.frequency.setTargetAtTime(muf?(c?1800:1100):4500,t,0.2);  // muffled in a car or indoors
  if(!c||!playing()){eng.g.gain.setTargetAtTime(0,t,0.25);eng.o1.frequency.setTargetAtTime(28,t,0.18);eng.o2.frequency.setTargetAtTime(14,t,0.18);  // (switched off: it winds down)
   screech.g.gain.setTargetAtTime(0,t,0.05);return;}
  // a stalled or dead engine (js/damage.js) is silent; cranking it: the starter's low chug, a few beats a second
  if(c.eng||c.ign>0){const k=c.eng==='crank'||c.ign>0;  // (c.ign: the starter as you get in, js/carboard.js)
   eng.o1.frequency.setTargetAtTime(k?52*c.T.pitch:30,t,0.03);eng.o2.frequency.setTargetAtTime(26,t,0.03);eng.lp.frequency.setTargetAtTime(500,t,0.05);
    eng.g.gain.setTargetAtTime(k?0.05*(0.5+0.5*Math.sin(t*2*Math.PI*6.5)):0,t,0.02);
    const sl=clamp((Math.abs(c.vl)-2)/7,0,1);screech.g.gain.setTargetAtTime(sl*0.22,t,0.05);return;}
  const {rpm,thr,tg}=motor;
  const f=rpm/15*c.T.pitch;  // 850 rpm ~ 57 Hz up to 5000 rpm ~ 333 Hz: low enough to hum, high enough for earphones to play
  eng.o1.frequency.setTargetAtTime(f,t,0.03);eng.o2.frequency.setTargetAtTime(f/2,t,0.03);
  eng.lp.frequency.setTargetAtTime(250+rpm*0.1+thr*250,t,0.05);
  eng.g.gain.setTargetAtTime(0.05+0.06*thr+0.02*tg,t,0.08);
  const slide=clamp((Math.abs(c.vl)-2)/7,0,1);  // screech grows with sideways speed
  screech.g.gain.setTargetAtTime(slide*0.22,t,0.05);screech.bp.frequency.setTargetAtTime(1500+Math.random()*500+slide*400,t,0.04);
}
// a crash or door: a short burst of low noise plus a falling thump; s = 0..1 strength
function carThud(s){
  if(!actx)return;const t=actx.currentTime;if(t-lastThud<0.15)return;lastThud=t;
  const src=actx.createBufferSource(),lp=actx.createBiquadFilter(),g=actx.createGain(),o=actx.createOscillator(),og=actx.createGain();
  src.buffer=noiseBuf;lp.type='lowpass';lp.frequency.value=400+s*1000;
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.1+0.5*s,t+0.01);g.gain.exponentialRampToValueAtTime(0.0001,t+0.35);
  o.frequency.setValueAtTime(90,t);o.frequency.exponentialRampToValueAtTime(38,t+0.25);
  og.gain.setValueAtTime(0.0001,t);og.gain.exponentialRampToValueAtTime(0.15+0.6*s,t+0.01);og.gain.exponentialRampToValueAtTime(0.0001,t+0.3);
  src.connect(lp);lp.connect(g);g.connect(master);o.connect(og);og.connect(master);
  src.start(t);src.stop(t+0.4);o.start(t);o.stop(t+0.35);
}

// a fire's crackle (js/damage.js): a hiss of noise, and pops now and then; v = 0..1 how near and big the nearest fire is
let fireSnd=null;
function fireSound(v){if(!actx)return;const t=actx.currentTime;
  if(!fireSnd){if(v<=0)return;const src=actx.createBufferSource(),bp=actx.createBiquadFilter(),g=actx.createGain();
    src.buffer=noiseBuf;src.loop=true;bp.type='bandpass';bp.frequency.value=900;bp.Q.value=0.7;g.gain.value=0;src.connect(bp);bp.connect(g);g.connect(master);src.start();fireSnd={g};}
  const m=player.car||player.inside?0.5:1;fireSnd.g.gain.setTargetAtTime(v*0.09*m,t,0.2);
  if(v>0.05&&Math.random()<v*0.5){const s=actx.createBufferSource(),hp=actx.createBiquadFilter(),g=actx.createGain();s.buffer=noiseBuf;hp.type='highpass';hp.frequency.value=1500+Math.random()*2500;
    g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.03+0.12*v*m*Math.random(),t+0.003);g.gain.exponentialRampToValueAtTime(0.0001,t+0.03+Math.random()*0.04);
    s.connect(hp);hp.connect(g);g.connect(master);s.start(t,Math.random()*0.9);s.stop(t+0.08);}}
// breaking glass (a lamp smashed in a crash: js/damage.js): a bright crunch of noise and a few high tinkles
function glassBreak(s){
  if(!actx||s<=0.02)return;const t=actx.currentTime,src=actx.createBufferSource(),hp=actx.createBiquadFilter(),g=actx.createGain();
  src.buffer=noiseBuf;hp.type='highpass';hp.frequency.value=2500;
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.05+0.25*s,t+0.005);g.gain.exponentialRampToValueAtTime(0.0001,t+0.18);
  src.connect(hp);hp.connect(g);g.connect(master);src.start(t,Math.random()*0.5);src.stop(t+0.2);
  for(let i=0;i<4;i++){const o=actx.createOscillator(),og=actx.createGain(),t0=t+0.02+Math.random()*0.2;o.type='sine';o.frequency.value=3000+Math.random()*3500;
    og.gain.setValueAtTime(0.0001,t0);og.gain.exponentialRampToValueAtTime(0.02+0.05*s,t0+0.003);og.gain.exponentialRampToValueAtTime(0.0001,t0+0.08+Math.random()*0.1);
    o.connect(og);og.connect(master);o.start(t0);o.stop(t0+0.2);}}

/* horns: a twin-tone horn (two soft tones a major third apart, G4 + B4) through a gentle low-pass filter, so it
   stays easy on earphones. pitch scales it per car type (vans lower, hatchbacks and sports cars higher). */
// thunder from d metres away (js/weather.js): far off a low rumble that swells and rolls for several seconds; close by a
// sharp crack first and a louder, deeper roll; muffled in a car or indoors
function thunder(d){if(!actx||!noiseBuf)return;const t=actx.currentTime,near=clamp(1-d/800,0,1),vol=0.75*clamp(1.3-d/1600,0.25,1);
  const muf=player.car||player.inside||player.bus||player.train||player.taxi,dur=3.5+R0()*3;
  const src=actx.createBufferSource(),lp=actx.createBiquadFilter(),g=actx.createGain();src.buffer=noiseBuf;src.loop=true;src.playbackRate.value=0.45+R0()*0.2;
  lp.type='lowpass';lp.frequency.value=(110+260*near)*(muf?0.7:1);lp.Q.value=0.6;
  g.gain.setValueAtTime(0.0001,t);let tt=t+(near>0.3?0.02:0.25);
  for(let i=0;i<5;i++){g.gain.setTargetAtTime(vol*(i?0.35+R0()*0.65:1)*(1-i*0.12),tt,i?0.25:(near>0.3?0.03:0.3));tt+=dur/6*(0.6+R0()*0.8);}
  g.gain.setTargetAtTime(0.0001,tt,0.7);src.connect(lp);lp.connect(g);g.connect(master);src.start(t,R0()*0.5);src.stop(tt+4);
  if(near>0.3){const c=actx.createBufferSource(),hp=actx.createBiquadFilter(),cg=actx.createGain();c.buffer=noiseBuf;
    hp.type='highpass';hp.frequency.value=muf?500:900;cg.gain.setValueAtTime(0.0001,t);cg.gain.exponentialRampToValueAtTime(0.5*near*(muf?0.4:1),t+0.01);cg.gain.exponentialRampToValueAtTime(0.0001,t+0.45);
    c.connect(hp);hp.connect(cg);cg.connect(master);c.start(t,R0()*0.5);c.stop(t+0.5);}}
// the indicator's tick (on) and tock (off): a short high click through a band-pass, like a relay behind the dashboard
function indTick(on){if(!actx||muted)return;const t=actx.currentTime,src=actx.createBufferSource(),bp=actx.createBiquadFilter(),g=actx.createGain();
  src.buffer=noiseBuf;bp.type='bandpass';bp.frequency.value=on?3200:2400;bp.Q.value=4;
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.22,t+0.002);g.gain.exponentialRampToValueAtTime(0.0001,t+0.03);
  src.connect(bp);bp.connect(g);g.connect(master);src.start(t,Math.random()*0.5);src.stop(t+0.04);}
let hornWave=null,myHorn=null,hornOn=false;  // hornOn: you're honking (people react to it)
function hornVoice(pitch){
  if(!hornWave){const h=new Float32Array([0,1,0.5,0.32,0.22,0.14,0.09,0.05]);hornWave=actx.createPeriodicWave(h,new Float32Array(h.length));}
  const g=actx.createGain(),lp=actx.createBiquadFilter(),pan=actx.createStereoPanner(),os=[392,494].map(f=>{const o=actx.createOscillator();o.setPeriodicWave(hornWave);o.frequency.value=f*pitch;o.connect(lp);o.start();return o;});
  lp.type='lowpass';lp.frequency.value=1800;lp.Q.value=0.7;g.gain.value=0;lp.connect(g);g.connect(pan);pan.connect(master);
  return {g,pan,os};
}
// a traffic car honks at world position p: quieter with distance, and from the side it's on; double = two short toots
const _hr=new THREE.Vector3();
function carHorn(p,pitch,double){
  if(!actx)return;const dx=p.x-camera.position.x,dz=p.z-camera.position.z,d=Math.hypot(dx,dz),vol=0.14*Math.pow(clamp(1-d/90,0,1),2);
  if(vol<0.004)return;
  _hr.setFromMatrixColumn(camera.matrixWorld,0);const v=hornVoice(pitch),t=actx.currentTime;v.pan.pan.value=clamp((dx*_hr.x+dz*_hr.z)/Math.max(d,1),-0.8,0.8);
  const toot=(t0,len)=>{v.g.gain.setValueAtTime(0,t0);v.g.gain.linearRampToValueAtTime(vol,t0+0.015);v.g.gain.setValueAtTime(vol,t0+len);v.g.gain.linearRampToValueAtTime(0,t0+len+0.05);};
  toot(t,double?0.16:0.4);if(double)toot(t+0.28,0.22);
  const end=t+(double?0.6:0.5);v.os.forEach(o=>o.stop(end));
}
// your horn: sounds for as long as you hold it (key 2, or the Horn button on touch screens)
function updateHorn(on){
  hornOn=on;if(!actx)return;const t=actx.currentTime;
  if(on&&!myHorn)myHorn=hornVoice(player.car.T.pitch);
  if(myHorn){myHorn.g.gain.setTargetAtTime(on?0.11:0,t,0.012);if(!on){const h=myHorn;myHorn=null;h.os.forEach(o=>o.stop(t+0.1));}}
}
export {actx,master,eng,screech,rainSnd,noiseBuf,lastThud,muted,initAudio,setMuted,GEARS,motor,updateMotor,updateAudio,carThud,fireSnd,
  fireSound,glassBreak,thunder,indTick,hornWave,myHorn,hornOn,hornVoice,_hr,carHorn,updateHorn};

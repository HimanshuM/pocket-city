// Offline Market Street drive. Hold simulation time still between captures.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';

const previous=process.env.PREVIOUS_URL,quick=!!process.env.QUICK;
const dir='screenshots/fidelity/driver/'+(previous?'before':'after');
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    localStorage.clear();
    Date.now=()=>1800000000000;
    let seed=125;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(!window.pocketCity?.ready||window.loop!==f)f(t);});
  });
  const url=new URL(previous||new URL('../dist/index.html',import.meta.url));
  url.search='?world=new&visuals=all&start=market';
  const start=Date.now();
  await page.goto(url.href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  await page.evaluate(async()=>{
    await visualAssets.ready;setDayT(.41);
    loop(last+1000/60);
    renderer.info.autoReset=false;renderer.setPixelRatio(1);renderer.setSize(960,540,false);
  });
  const report={startupMs:Date.now()-start};
  const models=['sedan','sports','van','roadster','pickup','suv','hatch','city','wagon','muscle','taxi'];
  for(const type of quick?models.slice(0,4):models){
    const {shots,stats}=await page.evaluate(({type,previous,quick})=>{
      const c=makeCar(0x2c5277,type),p=player,shots={},stats={};
      const check=(ok,msg)=>{if(!ok)throw Error(type+' '+msg);};
      const road=RD_EDGES.find(e=>e.name==='Market Street');
      const place=s=>{
        const a=edgeAt(road,s);
        placeCar(c,a.x+1.6*a.nx,a.z+1.6*a.nz,Math.atan2(-a.nz,a.nx));
      };
      place(54);p.car=c;carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(p.man);
      const F=focus(),{seat,x}=c.T._drv;
      const gl=renderer.getContext(),pixel=new Uint8Array(4);
      function frame(name,dt=.05){
        const start=performance.now();
        updateWheels(dt,F);
        if(previous){
          c.rig.getWorldQuaternion(camera.quaternion);
          c.rig.localToWorld(camera.position.set(x,seat.top+.82*(c.T.bucket?.fit??1)+(c.type==='sports'?.04:0),seat.hz+.015));
          if(name==='glance')camera.rotateY(430*.0028);
          camera.rotateX(-.235-(name==='glance'?60*.0022:0));camera.fov=78;camera.near=.05;camera.updateProjectionMatrix();
          cam.fpOn=true;cam.yaw=c.h;
        }else updateCamera(dt,F,performance.now());
        drawMap(F);
        if(!previous){updateAudio(dt,{y:1});updateInstruments(dt);}
        renderer.info.reset();renderFrame();
        const {calls,triangles}=renderer.info.render;
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        stats[name]={calls,triangles,textures:renderer.info.memory.textures,ms:Math.round(performance.now()-start)};
        shots[name]=canvas.toDataURL();
        check(!renderer.getContext().getError(),'WebGL error');
      }
      setCam(2);
      if(!previous){cycleCam();check(cameraChoice()===3&&OPT.cam===2,'driver choice');}
      c.v=14;
      if(!previous)for(let i=0;i<24;i++)updateAudio(.05,{y:1});
      frame(type);
      if(!previous){
        check(cam.fpOn&&!p.man.visual.head.some(m=>m.visible)&&instruments.mesh.visible,'visible head or missing display');
      }
      if(type==='sedan'&&!quick){
        for(let i=1;i<=6;i++){
          c.steer=Math.sin(i*Math.PI/3);c.v=14+2*i;place(54+i*2);
          frame('turn'+i);
        }
        if(!previous)look(-430,60);
        frame('glance');
        if(!previous){
          check(cam.glance>1,'look');
          cam.lastLook=performance.now()-2000;
          for(let i=0;i<20;i++)updateCamera(.05,F,performance.now());
          check(Math.abs(cam.glance)<.01,'recenter');
        }
        c.v=-3;c.rev=true;setIndicator(c,2);frame('reverse');
        c.v=0;c.rev=false;c.eng='stall';frame('stall');if(!previous)check(motor.rpm===0,'stall');
        c.eng='crank';frame('crank');if(!previous)check(motor.rpm===260,'starter');c.eng=null;
        setDayT(.02);updateSky(0,F);updateLight(0);frame('night');
        setDayT(.41);updateSky(0,F);updateLight(0);
      }
      if(!previous){
        cycleCam();updateCamera(.016,F,performance.now());updateInstruments(.016);posePlayer(p.man,cam.fpOn,c);
        check(!cam.fpOn&&camera.near===.3&&cameraChoice()===0&&p.man.visual.head.some(m=>m.visible)&&!instruments.mesh.visible,'chase');
        setCam(2);cycleCam();updateCamera(.016,F,performance.now());updateInstruments(.016);
      }
      carDriveOff(c);p.car=null;disposeCar(c);
      if(!previous){
        updateCamera(.016,focus(),performance.now());updateInstruments(.016);
        check(!cam.driver&&!instruments.mesh.visible&&cameraChoice()===2&&!canDriveView(),'exit');
      }
      return {shots,stats};
    },{type,previous:!!previous,quick});
    for(const [name,data] of Object.entries(shots))writeFileSync(dir+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
    Object.assign(report,stats);
    console.log(type,stats[type]);
  }
  if(!quick){
    const name=previous?'before':'after';
    const frames=Array.from({length:6},(_,i)=>name+'/turn'+(i+1)+'.png');
    writeFileSync(dir+'/frames.js','const '+name+'='+JSON.stringify(frames)+';');
  }
  if(!quick&&!previous&&existsSync(dir+'/../before/frames.js')){
    const labels={roadster:'Roadster',motion:'Steering and shifting',night:'After dark',glance:'Side window',
      reverse:'Reverse',stall:'Engine off',crank:'Starter'};
    for(const id of models)labels[id]=id==='suv'?'SUV':id[0].toUpperCase()+id.slice(1);
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Behind the wheel').replace('Street life','Driver view')
      .replaceAll('pedestrian rendering','dashboard').replace('max="99"','max="5"')
      .replaceAll('1000/24','1000/4').replace('*24/1000','*4/1000')
      .replace(/'Four pedestrians[\s\S]+?both builds\.'/,"'Drag to follow the wheel, speed and gear changes.':'The previous build uses a test camera at the same seat position. In the updated game, press V after Far to drive from here.'");
    writeFileSync(dir+'/../index.html',html);
    await page.goto(new URL('../'+dir+'/../index.html',import.meta.url).href);
    for(const key of Object.keys(labels)){
      await page.selectOption('#view',key);
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
    }
  }
  assert.deepEqual(errors,[]);
  writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
}finally{await browser.close();}

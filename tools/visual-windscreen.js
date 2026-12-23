// Capture the same dry, wet and moving glass on two local builds.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {marketScene,models} from './driver-scene.js';
const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const base='screenshots/fidelity/windscreen/',dir=base+pass+'/';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,500));}});
  const report=await marketScene(page,previous);
  const {shots,frames,...stats}=await page.evaluate(({models,previous})=>{
    const shots={},frames=[],views={},times=[],poses=[],batch=[];
    const p=player,road=RD_EDGES.find(e=>e.name==='Market Street'),a=edgeAt(road,54);
    const gl=renderer.getContext(),pixel=new Uint8Array(4);
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    OPT.refl=2;renderer.setSize(1280,720,false);
    function weather(dt){
      setDayT(.41);updateSky(0,focus());updateWeather(dt);updateClouds(0);updateLight(0);
    }
    for(const type of models){
      const c=makeCar(0x38608c,type);
      placeCar(c,a.x+1.6*a.nx,a.z+1.6*a.nz,Math.atan2(-a.nz,a.nx));
      p.car=c;carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(p.man);
      const F=focus();setCam(3);c.v=12;
      for(let i=0;i<20;i++)updateAudio(.05,{y:1});
      drawMap(F);
      function draw(key,dt=.05,outside=false,bench=false){
        const start=performance.now();
        updateWheels(dt,F);updateCamera(dt,F,performance.now());weather(dt);updateInstruments(dt);
        if(outside){
          camera.position.set(-1.36,1.9,-3.32);c.rig.localToWorld(camera.position);
          const t=camera.position.clone().set(0,type==='van'?1.52:1.17,type==='van'?-2.05:-.52);
          camera.lookAt(c.rig.localToWorld(t));camera.fov=40;camera.updateProjectionMatrix();
        }
        renderer.info.reset();renderFrame();
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        check(!gl.getError(),type+' WebGL error');
        if(bench)batch.push(performance.now()-start);
        else if(key){
          const {calls,triangles}=renderer.info.render;
          views[key]={calls,triangles,textures:renderer.info.memory.textures,eye:camera.position.toArray(),q:camera.quaternion.toArray(),fov:camera.fov,time:dayT};
          shots[key]=canvas.toDataURL();
        }else if(dt>0){
          times.push(performance.now()-start);frames.push(canvas.toDataURL('image/webp',.93));
        }
      }
      if(type==='sedan'){
        draw('dry');setCam(1);draw('parked',0,true);setCam(3);
        if(!previous)check(windscreen.phase===1&&windscreen.wet===0,'dry blades moving');
        setRain(true,true);
        for(let i=0;i<84;i++)weather(.25);
        draw(null,0);
        for(let i=0;i<48;i++)draw(null,1/30);
        setCam(1);draw('outside',.32,true);setCam(3);
      }
      draw(type,.25);
      if(!previous){
        const w=windscreen;
        check(w&&w.pane.parent===c.rig&&w.pane.visible,type+' missing glass');
        check(w.pane.geometry.attributes.position.array.every(Number.isFinite),type+' geometry');
        poses.push([type,w.height,w.radius,w.phase]);
        check(w.wet>.9&&w.phase>0&&w.phase<1,type+' wiper motor');
        const {yb,zf,yr,rf}=c.T.screen;
        for(const [x,y,z] of c.T._drv.mirrors[0].outline){
          check(z>zf+(rf-zf)*(y-yb)/(yr-yb),type+' mirror outside glass');
          const screen=c.rig.localToWorld(camera.position.clone().set(x,y,z)).project(camera);
          check(Math.abs(screen.x)<1&&Math.abs(screen.y)<1,type+' mirror out of frame');
        }
        const size=w.pane.material.uniforms.paneSize.value;
        for(let i=0;i<60;i++){
          updateWindscreen(1/60);
          for(const blade of w.blades){
            if(!blade.visible)continue;
            const a=-blade.rotation.z;
            const x=blade.position.x-w.radius*Math.cos(a),y=blade.position.y+w.radius*Math.sin(a);
            check(y<size.z&&y>0&&Math.abs(x)<size.x+(size.y-size.x)*y/size.z,type+' tip outside glass');
          }
        }
        rainLines.visible=false;
        for(let i=0;i<60;i++)updateWindscreen(.05);
        check(w.wet===0&&w.phase===1,type+' blades failed to park');
        rainLines.visible=true;
      }
      if(type==='sedan'){
        setCam(1);draw('chase',.15);
        setCam(3);
      }
      if(type==='taxi'){
        for(let i=0;i<120;i++)draw(null,1/30,false,true);
        OPT.weather=0;OPT.refl=0;draw('simple');
        if(!previous){
          const u=windscreen.pane.material.uniforms;
          check(!u.fine.value&&!u.reflectDash.value&&windscreen.wet>.9,'simple rain setting');
        }
      }
      carDriveOff(c);p.car=null;updateWheels(.05,focus());
      if(!previous)check(!windscreen.pane.parent,type+' windscreen left in scene');
      disposeCar(c);
    }
    return {shots,frames,views,times,poses,batch,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)};
  },{models,previous:!!previous});
  assert.deepEqual(errors,[]);
  for(const [key,data] of Object.entries(shots))writeFileSync(dir+key+'.png',Buffer.from(data.split(',')[1],'base64'));
  writeFileSync(dir+'frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  writeFileSync(dir+'report.json',JSON.stringify({...report,...stats},null,2));
  if(!previous){
    const old=JSON.parse(readFileSync(base+'before/report.json','utf8'));
    for(const [key,v] of Object.entries(stats.views)){
      for(const field of ['eye','q','fov','time'])assert.deepEqual(v[field],old.views[key][field],key+' '+field);
    }
    await gallery(page);
    assert.deepEqual(errors,[]);
  }
  console.log(pass,stats.views.sedan,stats.poses,stats.times.reduce((a,b)=>a+b,0)/stats.times.length);
}finally{await browser.close();}

async function gallery(page){
  const labels={motion:'Wipers in motion',dry:'Dry glass',parked:'Parked blades',outside:'Front view in rain',chase:'Chase camera'};
  for(const model of models)labels[model]=model[0].toUpperCase()+model.slice(1)+' · Driver';
  labels.simple='Simple rain · Reflections off';
  const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
  const html=readFileSync('tools/visual-gestures.html','utf8')
    .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
    .replace('People on the move','Rain on Market Street').replace('Street life','Windscreens')
    .replaceAll('pedestrian rendering','windscreen').replace('max="99"','max="47"')
    .replaceAll('1000/24','1000/30').replace('*24/1000','*30/1000')
    .replace(/'Four pedestrians[\s\S]+?both builds\.'/,"'Pause and drag to follow the water at the tip of each blade.':'Both builds use the same camera, vehicle and time of day.'");
  writeFileSync(base+'index.html',html);
  await page.goto(new URL('../'+base+'index.html',import.meta.url).href);
  await page.setViewportSize({width:1440,height:700});
  await page.click('#toggle');
  for(const key of Object.keys(labels)){
    await page.selectOption('#view',key);
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
    if(['sedan','outside','dry','van','city'].includes(key))await page.screenshot({path:base+key+'.png'});
  }
}

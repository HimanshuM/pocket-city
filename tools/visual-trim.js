// Compare the headliner, window surrounds and passenger side from the driver's seat.
import {chromium} from 'playwright';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {marketScene,models} from './driver-scene.js';

const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const seats=!!process.env.SEATS;
const base='screenshots/fidelity/'+(seats?'seating':'cabin-trim')+'/',dir=base+pass+'/';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl']});
try{
  const page=await browser.newPage({viewport:{width:1152,height:648}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const report=await marketScene(page,previous);
  const {shots,frames,...stats}=await page.evaluate(({models,seats,verify})=>{
    const shots={},views={},frames=[],times=[],sizes={},p=player;
    const road=RD_EDGES.find(e=>e.name==='Market Street'),a=edgeAt(road,54);
    const gl=renderer.getContext(),pixel=new Uint8Array(4);
    renderer.setSize(1152,648,false);
    OPT.refl=2;
    const size=g=>Object.values(g.attributes).reduce((s,b)=>s+b.array.byteLength,g.index.array.byteLength);
    for(const type of models){
      const c=makeCar(0x38608c,type);
      placeCar(c,a.x+1.6*a.nx,a.z+1.6*a.nz,Math.atan2(-a.nz,a.nx));
      p.car=c;carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(p.man);
      const F=focus();setCam(3);c.v=12;
      for(let i=0;i<20;i++)updateAudio(.05,{y:1});
      drawMap(F);
      const shot=(name,yaw=0,tilt=0,day=.41,view=null)=>{
        setCam(view?1:3);
        setDayT(day);updateSky(0,F);updateLight(0);
        const start=performance.now();
        cam.glance=yaw;cam.tilt=tilt;cam.lastLook=start;
        updateWheels(1/30,F);updateCamera(1/30,F,start);updateInstruments(1/30);
        if(view){
          const {top,hz}=c.T._drv.seat;
          const point=([x,y,z])=>c.rig.localToWorld(camera.position.clone().set(x,top+y,hz+z));
          camera.position.copy(point(view[0]));camera.lookAt(point(view[1]));
          camera.near=.012;camera.fov=view[2];camera.updateProjectionMatrix();
        }
        renderer.info.reset();renderFrame();
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(gl.getError()||cam.driverOn===!!view||instruments.mesh.visible===!!view)throw Error(type+' driver render');
        if(name==='forward')return;
        if(!name){
          times.push(performance.now()-start);
          if(frames.length<36)frames.push(canvas.toDataURL('image/webp',.93));
          return;
        }
        const {calls,triangles}=renderer.info.render;
        views[name]={calls,triangles,textures:renderer.info.memory.textures,eye:camera.position.toArray(),q:camera.quaternion.toArray(),fov:camera.fov,day};
        shots[name]=canvas.toDataURL();
      };
      shot(type);
      const body=c.rig.children[0].geometry;
      if(!body.attributes.position.array.every(Number.isFinite))throw Error(type+' invalid vertices');
      sizes[type]={bytes:size(body),triangles:body.index.count/3,parked:size(carGeo(type,c.col,false,false,'e')[0])};
      const hasPart=kind=>c.rig.children[0].geometry.attributes.uv.array.some((v,i)=>i%2===0&&v===-kind);
      if(verify&&(!hasPart(10)||!hasPart(14)||CAB.u.selector.value!==1))throw Error(type+' seat belt or Drive');
      if(seats){
        const selector=[[-.075,.425,-.19],[0,.187,-.337],67];
        const belt=[[.105,.658,-.468],[-.364,.412,.01],65];
        shot(type+'Seat',0,0,.41,[[.034,.57,-.49],[.375,.356,.044],77]);
        shot(type+'Belt',0,0,.41,belt);
        shot(type+'Gear',0,0,.41,selector);
        if(type==='sedan'){
          // Returning to Driver resets the glance for one frame.
          shot('forward');shot('passenger',-1.45,.26);shot('console',-.67,.62);
          c.rev=true;c.v=-3;shot('reverse',0,0,.41,selector);
          if(verify&&CAB.u.selector.value!==-1)throw Error('Reverse');
          shot('night',0,0,.02,selector);
          c.rev=false;c.v=12;
          for(let i=0;i<120;i++){
            c.steer=Math.sin(Math.min(i,35)/35*2*Math.PI);
            shot(null,0,0,.41,belt);
          }
        }
      }else{
        shot(type+'Roof',-.48,-.62);
        shot(type+'Side',-.99,.12);
      }
      if(!seats&&type==='sedan'){
        shot('left',1.15,.18);shot('console',-.67,.62);shot('night',-.52,-.14,.02);
        for(let i=0;i<120;i++){
          const t=Math.min(1,i/35);
          shot(null,-1.1*(.5-.5*Math.cos(t*Math.PI)),-.57*Math.sin(t*Math.PI)+.19*t);
        }
      }
      carDriveOff(c);p.car=null;updateWheels(.05,focus());
      if(verify){
        carLod(c,1);
        if(hasPart(10)||hasPart(14)||CAB.u.selector.value!==0)throw Error(type+' parked after exit');
      }
      disposeCar(c);
    }
    return {shots,views,sizes,frames,times,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)};
  },{models,seats,verify:seats&&!previous});
  assert.deepEqual(errors,[]);
  for(const [key,data] of Object.entries(shots))writeFileSync(dir+key+'.png',Buffer.from(data.split(',')[1],'base64'));
  writeFileSync(dir+'frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  writeFileSync(dir+'report.json',JSON.stringify({...report,...stats},null,2));
  if(!previous&&existsSync(base+'before/report.json')){
    const old=JSON.parse(readFileSync(base+'before/report.json','utf8'));
    for(const [key,v] of Object.entries(stats.views)){
      for(const f of ['eye','q','fov','day'])assert.deepEqual(v[f],old.views[key][f],key+' '+f);
    }
    for(const [type,g] of Object.entries(stats.sizes)){
      const ref=old.sizes[type];
      // Moving the city car's rear window clear of the taper removes a body ring.
      if(type==='city')assert(g.parked<=ref.parked,'city parked geometry grew');
      else assert.equal(g.parked,ref.parked,type+' parked geometry');
      // The older headliner baseline predates both cabin passes.
      const budget=seats?3500:1800+3500;
      assert(g.triangles>ref.triangles&&g.triangles-ref.triangles<budget,type+' trim budget');
    }
    await gallery(page);
    assert.deepEqual(errors,[]);
  }
  console.log(pass,stats.views.sedan,stats.sizes.sedan);
}finally{await browser.close();}

async function gallery(page){
  const labels=seats?{motion:'Steering with belt',passenger:'Passenger side',console:'Looking down',reverse:'Reverse',night:'After dark'}:
    {motion:'Looking around',left:'Driver’s door',console:'Looking down',night:'After dark'};
  for(const model of models){
    const title=model[0].toUpperCase()+model.slice(1);
    labels[model]=title+' · Forward';
    if(seats){
      labels[model+'Seat']=title+' · Upholstery';
      labels[model+'Belt']=title+' · Driver belt';
      labels[model+'Gear']=title+' · Selector';
      continue;
    }
    labels[model+'Roof']=title+(model==='roadster'?' · Open top':' · Headliner');
    labels[model+'Side']=title+' · Passenger side';
  }
  const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
  const html=readFileSync('tools/visual-gestures.html','utf8')
    .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
    .replace('People on the move','Inside the cabin').replace('Street life','Cabin trim')
    .replaceAll('pedestrian rendering','cabin').replace('max="99"','max="35"')
    .replaceAll('1000/24','1000/30').replace('*24/1000','*30/1000')
    .replace(/'Four pedestrians[\s\S]+?both builds\.'/,"'Pause and drag to look from the windscreen to the passenger door.':'Both views use the same seat, lens and time of day.'");
  writeFileSync(base+'index.html',seats?html.replace('Inside the cabin','Seats and controls')
    .replace('look from the windscreen to the passenger door','check belt clearance as the driver steers'):html);
  await page.goto(new URL('../'+base+'index.html',import.meta.url).href);
  await page.setViewportSize({width:1440,height:660});
  await page.click('#toggle');
  for(const key of Object.keys(labels)){
    await page.selectOption('#view',key);
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
    if(['sedan','sedanRoof','sedanSide','sportsRoof','roadsterSide','sedanSeat','sedanBelt','sedanGear','roadsterSeat','citySeat','console','reverse'].includes(key))await page.screenshot({path:base+key+'.png'});
  }
}

// Matched cabins and bodywork at Market Street. PREVIOUS_URL points to the reference build.
import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {marketScene,models} from './driver-scene.js';

const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const bench=!!process.env.BENCH,sculpt=!!process.env.SCULPT;
const base='screenshots/fidelity/'+(sculpt?'sculpt/':'bodywork/'),dir=base+(bench?'timing/':'')+pass+'/';
const cars=['sports','roadster','van',...models.filter(t=>!['sports','roadster','van'].includes(t))];
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl']});
try{
  const page=await browser.newPage({viewport:{width:1152,height:648}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const setup=await marketScene(page,previous);
  const {shots,...stats}=await page.evaluate(({cars,sculpt})=>{
    const p=player,shots={},views={},timings={},geometry={},fit={};
    const a=edgeAt(RD_EDGES.find(e=>e.name==='Market Street'),54);
    const gl=renderer.getContext(),pixel=new Uint8Array(4);
    renderer.setSize(1152,648,false);OPT.refl=2;
    for(const type of cars){
      const c=makeCar(({sports:0xae2724,roadster:0x286456,van:0xdfded7})[type]??0x38608c,type);
      placeCar(c,a.x+1.6*a.nx,a.z+1.6*a.nz,Math.atan2(-a.nz,a.nx));
      p.car=c;carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(p.man);
      const F=focus();setCam(3);c.v=12;
      for(let i=0;i<20;i++)updateAudio(.05,{y:1});
      drawMap(F);
      const point=(x,y,z)=>c.obj.localToWorld(camera.position.clone().set(x,y,z));
      const draw=(view,day=.41,measure=false)=>{
        const inside=view==='Driver'||view==='Night'||view==='Trim';
        setCam(inside?3:1);
        setDayT(day);updateSky(0,F);updateLight(0);
        const start=performance.now();
        cam.glance=view==='Trim'?-.76:0;cam.tilt=view==='Trim'?.21:0;cam.lastLook=start;
        updateWheels(1/30,F);updateCamera(1/30,F,start);updateInstruments(1/30);
        if(!inside){
          const rear=view==='Rear',wheel=view==='Wheel',sign=rear?1:-1;
          const {hl,wr,wz,wx}=c.T;
          camera.position.copy(wheel?point(-wx-1.5,wr+.22,-wz-.51):point(-hl*1.52,hl*.76,sign*hl*1.92));
          camera.lookAt(wheel?point(-wx,wr,-wz):point(0,type==='van'?1.12:.71,sign*.36));
          if(view==='Side'){
            camera.position.copy(point(-hl*1.95,.73,-hl*.46));
            camera.lookAt(point(0,type==='van'?1.1:.71,0));
          }
          if(view==='Corner'){
            camera.position.copy(point(-1.88,.61,-hl-1.37));
            camera.lookAt(point(-.57,.49,-hl+.21));
          }
          camera.near=.035;camera.fov=wheel?38:36;camera.updateProjectionMatrix();
        }
        renderer.info.reset();renderFrame();
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const ms=performance.now()-start;
        if(gl.getError()||cam.driverOn!==inside||instruments.mesh.visible!==inside)throw Error(type+' '+view);
        if(measure){timings[view].push(ms);return;}
        const {calls,triangles}=renderer.info.render;
        const key=type+view;
        views[key]={calls,triangles,textures:renderer.info.memory.textures,eye:camera.position.toArray(),q:camera.quaternion.toArray(),fov:camera.fov,day};
        // Keep exterior shots fixed in the world. The driver follows the
        // sprung body, so compare the eye and view direction in cabin space.
        if(inside){
          const eye=c.rig.worldToLocal(camera.position.clone());
          const q=c.rig.getWorldQuaternion(camera.quaternion.clone()).invert().multiply(camera.quaternion);
          views[key].cabin=[...eye.toArray(),...q.toArray()];
        }
        if(sculpt&&view==='Front'){
          const body=c.rig.children[0].geometry;
          views[key].bodyBytes=[body.index,...Object.values(body.attributes)]
            .reduce((n,a)=>n+a.array.byteLength,0);
        }
        shots[key]=canvas.toDataURL('image/png');
      };
      draw('Driver');
      const parts=[c.rig.children[0].geometry,c.rig.children[1].geometry,instruments.mesh.geometry,p.man.visual.wheel.geometry];
      if(parts.some(g=>!g.attributes.position.array.every(Number.isFinite)))throw Error(type+' vertices');
      geometry[type]=parts.map(g=>g.index.count/3);
      if(sculpt){
        const body=parts[0],lo=carGeo(type,c.col,true)[0];
        const doors=carDoors(c);
        for(const g of [body,...doors.flatMap(d=>d.geo)]){
          if(!g.index.array.every(i=>i<g.attributes.position.count)||
            Object.values(g.attributes).some(a=>!a.array.every(Number.isFinite)))throw Error(type+' invalid mesh');
        }
        const {hw,hl,wr,wz,wx}=c.T;
        fit[type]={hw,hl,wr,wz,wx,scenery:lo.index.count,
          doors:doors.map(d=>[d.sx,d.i,d.hx,d.hz,d.yBot,d.yb,...d.hand])};
      }
      // Every model must still carry both indicators, brake and reversing lights.
      const roles=parts[1].attributes.uv.array;
      for(const value of [LR.indL,LR.indR,LR.brake,LR.rev]){
        if(!roles.some((v,i)=>i%2===1&&v===value))throw Error(type+' missing lamp '+value);
      }
      const bench=view=>{
        timings[view]=[];
        for(let i=0;i<80;i++)draw(view,.41,true);
      };
      if(!sculpt){
        if(type==='sports')bench('Driver');
        draw('Trim');
        c.steer=.8;c.ind=2;c.indT=performance.now()/1000;draw('Night',.025);
      }
      c.steer=0;c.ind=0;c.v=0;c.spin=0;draw('Front');
      if(type==='sports')bench('Front');
      if(sculpt){draw('Side');draw('Corner');}
      draw('Wheel');
      const batches=window.wheelBatches??[wheels,wheelsLo];
      const matrix=c.obj.matrix.clone(),centres=[];
      for(const batch of batches)for(let i=0;i<batch.count;i++){
        batch.getMatrixAt(i,matrix);
        const centre=c.rig.parent.worldToLocal(camera.position.clone().setFromMatrixPosition(matrix));
        if(Math.abs(centre.y-c.T.wr)<.001&&Math.abs(Math.abs(centre.z)-c.T.wz)<.001&&
          Math.abs(Math.abs(centre.x)-c.T.wx)<.001)centres.push(centre);
      }
      if(centres.length!==4)throw Error(type+' wheel count '+centres.length);
      c.brk=true;c.rev=true;c.ind=2;c.indT=performance.now()/1000;draw('Rear');
      carDriveOff(c);p.car=null;updateWheels(.05,focus());disposeCar(c);
    }
    return {shots,views,timings,geometry,fit,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)};
  },{cars:bench?['sports']:cars,sculpt});
  assert.deepEqual(errors,[]);
  for(const [key,data] of Object.entries(shots))writeFileSync(dir+key+'.png',Buffer.from(data.split(',')[1],'base64'));
  writeFileSync(dir+'report.json',JSON.stringify({...setup,...stats},null,2));
  if(!previous){
    const old=JSON.parse(readFileSync(base+'before/report.json'));
    for(const [key,v] of Object.entries(stats.views)){
      const ref=old.views[key];
      for(const field of ['fov','day'])assert.equal(v[field],ref[field],key+' '+field);
      if(v.cabin&&ref.cabin)assert.ok(v.cabin.every((n,i)=>Math.abs(n-ref.cabin[i])<1e-7),key+' cabin');
      else for(const field of ['eye','q'])assert.deepEqual(v[field],ref[field],key+' '+field);
    }
    if(sculpt)for(const type of Object.keys(stats.fit))assert.deepEqual(stats.fit[type],old.fit[type],type+' fit');
    if(!bench)await gallery(page,stats);
    assert.deepEqual(errors,[]);
  }
  console.log(pass,setup,stats.renderer,stats.geometry);
}finally{await browser.close();}

async function gallery(page,stats){
  const options=Object.keys(stats.views).filter(k=>!sculpt||!k.endsWith('Driver')).map(k=>'<option value="'+k+'">'+k[0].toUpperCase()+k.slice(1).replace(/([A-Z])/,' · $1')+'</option>').join('');
  const html=readFileSync('tools/visual-gestures.html','utf8').split('<footer')[0]
    .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
    .replace('People on the move','Cabins and bodywork').replace('Street life','Vehicle study')
    .replaceAll('pedestrian rendering','vehicle')+
    `<p>Same camera, car colour and time of day. Choose Night to see the wheel turned and hazard lights on.</p></main>
    <script>const select=document.querySelector('select');function show(){
      const images=document.images;
      images[0].src='before/'+select.value+'.png';images[1].src='after/'+select.value+'.png';
    }select.onchange=show;show();</script>`;
  writeFileSync(base+'index.html',sculpt?html.replace('Cabins and bodywork','Body contours')
    .replace('Choose Night to see the wheel turned and hazard lights on.','Choose Side or Corner to inspect the panel fit.'):html);
  await page.goto(new URL('../'+base+'index.html',import.meta.url).href);
  await page.setViewportSize({width:1440,height:620});
  const angles=sculpt?['Wheel','Side','Corner','Front','Rear']:['Driver','Front','Rear','Wheel'];
  for(const type of cars.slice(0,4))for(const angle of angles){
    const key=type+angle;
    await page.selectOption('#view',key);
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
    await page.screenshot({path:base+key+'.png'});
  }
}

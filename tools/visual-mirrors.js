// Matching vehicles in all three mirrors. The red hatchback is on the driver's left.
import {marketScene,models} from './driver-scene.js';
import {chromium} from 'playwright';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const previous=process.env.PREVIOUS_URL,quick=!!process.env.QUICK;
const motion=!!process.env.MOTION,fit=!!process.env.FIT,passing=motion||!!process.env.PASSING;
const dir='screenshots/fidelity/'+(passing?'mirror-passing/':fit?'mirror-frames/':'mirrors/')+(previous?'before':'after');
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,240));}});
  const report=await marketScene(page,previous);
  await page.evaluate(()=>{
    const road=RD_EDGES.find(e=>e.name==='Market Street'),a=edgeAt(road,64);
    const h=Math.atan2(-a.nz,a.nx);
    const place=(c,x,z)=>{
      placeCar(c,a.x+x*Math.cos(h)+z*Math.sin(h),a.z-x*Math.sin(h)+z*Math.cos(h),h);
      // Settle the body on the same incline as drive() before taking the picture.
      const pos=c.obj.position,len=c.T.hl*.8;
      const height=d=>slopeY(pos.x-d*Math.sin(h),pos.z-d*Math.cos(h),pos.y);
      c.obj.rotation.order='YXZ';
      c.obj.rotation.x=Math.atan2(height(len)-height(-len),2*len);
    };
    const follow=(type,col,x,z)=>{
      const b=makeCar(col,type);b.src='free';freeCars.push(b);place(b,x,z);return b;
    };
    const left=follow('hatch',0xf33320,-3.25,7),right=follow('city',0x2787ed,3.25,7);
    const behind=follow('sedan',0xffb923,0,11);
    window.fixture={place,behind,left,right};
  });
  for(const type of motion?['sedan']:quick?models.slice(0,4):models){
    const {shots,stats,frames}=await page.evaluate(({type,previous,quick,fit,passing,motion})=>{
      const p=player,c=makeCar(0x2c5277,type),shots={},stats={};
      const {place,behind}=fixture;
      const gl=renderer.getContext(),pixel=new Uint8Array(4);
      const check=(ok,msg)=>{if(!ok)throw Error(type+' '+msg);};
      place(c,0,0);p.car=c;carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(p.man);
      const F=focus();
      setCam(2);cycleCam();c.v=10;OPT.refl=2;
      function frame(name,yaw=0){
        const start=performance.now();
        cam.glance=yaw;cam.lastLook=start;
        updateWheels(.05,F);updateCamera(.05,F,start);drawMap(F);
        updateAudio(.05,{y:1});updateInstruments(.05);
        renderer.info.reset();renderFrame();
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const {calls,triangles}=renderer.info.render;
        stats[name]={calls,triangles,textures:renderer.info.memory.textures,ms:Math.round(performance.now()-start)};
        shots[name]=canvas.toDataURL();
        if(!previous){
          check((c.rig.children[0].material===driverMirrors.material)===!!OPT.refl,'mirror visibility');
          if(OPT.refl){
            const {target,split,mask}=driverMirrors;
            const high=OPT.refl===2;
            check(target.width===(high?512:256)&&target.height===(high?320:80),'mirror size');
            check(split.value===high&&target.scissorTest===high,'mirror quality');
            if((type==='sedan'||type==='roadster')&&high&&!yaw)check(mask===3,'off-screen passenger mirror');
            if(name==='passLeft')check(mask===2,'only left pane should be visible');
          }
          check(c.obj.visible&&renderer.shadowMap.autoUpdate&&renderer.getRenderTarget()===null,'render state');
        }
        check(!gl.getError(),'WebGL error');
      }
      frame(type);
      if(!previous){
        // At every glass vertex a casing wall must share the exact position
        // and extend beyond the pane toward the driver.
        const g=c.rig.children[0].geometry,{position,normal,uv}=g.attributes;
        const point=i=>camera.position.clone().fromBufferAttribute(position,i);
        const glass=new Map(),panes=new Set();
        for(let i=0;i<uv.count;i++)if(uv.getY(i)<-1.5){
          panes.add(Math.round((uv.getY(i)+6)/3));
          glass.set(point(i).toArray().join(','),i);
        }
        check(panes.size===3,'missing mirror glass');
        const index=g.index.array;
        for(let i=0;i<index.length&&glass.size;i+=3){
          for(let j=0;j<3;j++){
            const a=index[i+j];
            if(uv.getY(a)<-1.5)continue;
            const key=[position.getX(a),position.getY(a),position.getZ(a)].join(',');
            if(!glass.has(key))continue;
            const n=camera.position.clone().fromBufferAttribute(normal,glass.get(key));
            const depth=k=>point(index[i+(j+k)%3]).sub(point(a)).dot(n);
            if(Math.max(depth(1),depth(2))>.003)glass.delete(key);
          }
        }
        check(!glass.size,'glass outside rim');
      }
      function pixels(){
        const {target}=driverMirrors,{width,height}=target;
        const data=new Uint8Array(width*height*4);
        renderer.readRenderTargetPixels(target,0,0,width,height,data);
        const cv=document.createElement('canvas');cv.width=width;cv.height=height;
        const ctx=cv.getContext('2d');
        const row=width*4;
        for(let y=0;y<height;y++)ctx.putImageData(new ImageData(new Uint8ClampedArray(data.buffer,y*row,row),width,1),0,height-y-1);
        return {image:cv.toDataURL(),data,width,height};
      }
      function checkWing(side,name){
        if(previous)return;
        const {image,data,width,height}=pixels();
        shots[name]=image;
        check(height===320&&(driverMirrors.mask&(side<0?2:4)),'door view inactive');
        const origin=c.rig.localToWorld(camera.position.clone().fromArray(c.T._drv.mirrors[side].center));
        check(driverMirrors.wing.position.distanceTo(origin)<.001,'camera away from mirror');
        let count=0;
        for(let y=0;y<height/2;y++)for(let x=0;x<width/2;x++){
          // Exclude the strip containing the driver's own blue bodywork.
          if(side<0?x<60:x>196)continue;
          const i=(y*width+x+(side<0?0:width/2))*4,r=data[i],b=data[i+2];
          if(side<0?r>125&&r>b*2:b>85&&b>r*2)count++;
        }
        check(count>(name.startsWith('passing')?1000:80),name+' missing traffic '+count);
      }
      if(type==='sedan'&&!previous){
        const {next}=driverMirrors;
        const calls=renderer.info.render.calls;
        updateDriverMirrors(next-1);
        check(driverMirrors.next===next&&renderer.info.render.calls===calls,'mirror refresh limit');
        checkWing(-1,'rear');
      }
      if((fit||passing)&&type==='sedan'){
        const lens=camera.clone(),shadows=renderer.shadowMap.autoUpdate;
        function detail(name,x,y,z,tx,ty,tz,fov){
          lens.position.set(x,y,z);c.rig.localToWorld(lens.position);
          lens.lookAt(c.rig.localToWorld(lens.position.clone().set(tx,ty,tz)));
          lens.fov=fov;lens.updateProjectionMatrix();
          renderer.shadowMap.autoUpdate=false;
          renderer.render(scene,lens);shots[name]=canvas.toDataURL();
          renderer.shadowMap.autoUpdate=shadows;
        }
        if(motion){
          // Match a 15 Hz mirror while the hatchback overtakes at 6 m/s.
          const frames=[];
          renderer.setSize(480,270,false);
          for(let i=0;i<20;i++){
            place(fixture.left,-3.25,7-.4*i);
            updateWheels(1/15,F);
            updateDriverMirrors(driverMirrors.next+.01);
            detail('moving',-.63,1.16,-.125,-1,1.02,-.56,23);
            frames.push(shots.moving);
            if(!previous&&i<=17)checkWing(-1,'motion');
            check(!gl.getError(),'motion WebGL error');
          }
          return {frames};
        }
        detail('wing',-.63,1.16,-.125,-1,1.02,-.56,23);
        if(passing){
          const {left,right}=fixture;
          place(left,-3.25,.35);place(right,3.25,.35);
          frame('passLeft',.71);
          checkWing(-1,'passingLeft');
          detail('nearLeft',-.63,1.16,-.125,-1,1.02,-.56,23);
          frame('passRight',-1.04);
          checkWing(1,'passingRight');
          detail('nearRight',.63,1.16,-.125,1,1.02,-.56,23);
          place(left,-3.25,7);place(right,3.25,7);
        }else{
          detail('edge',-1.36,1.17,-.12,-1,1.02,-.59,25);
          detail('housing',-1.45,1.22,-1.1,-1,1.02,-.61,28);
          detail('inside',-.33,1.32,.11,-.055,1.376,-.32,24);
        }
      }
      if(type==='sedan'){
        frame('left',.71);frame('right',-1.04);checkWing(1,'passenger');
        if(!quick){
          place(behind,0,7);frame('close');place(behind,0,11);
          setDayT(.02);updateSky(0,F);updateLight(0);frame('night');
          setDayT(.41);updateSky(0,F);updateLight(0);
          OPT.refl=1;frame('low');
          OPT.refl=0;frame('off');
        }
      }
      cycleCam();updateCamera(.016,F,performance.now());updateInstruments(.016);
      if(!previous){
        updateDriverMirrors();
        check(c.rig.children[0].material===carMat&&!driverMirrors.car,'mirror still on outside');
      }
      carDriveOff(c);p.car=null;disposeCar(c);
      return {shots,stats};
    },{type,previous:!!previous,quick,fit,passing,motion});
    if(motion){
      const tag=previous?'before':'after';
      writeFileSync(dir+'/frames.js','const '+tag+'='+JSON.stringify(frames)+';');
      console.log(tag,frames.length,'frames');
      continue;
    }
    for(const [name,data] of Object.entries(shots))writeFileSync(dir+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
    Object.assign(report,stats);console.log(type,stats[type]);
  }
  if(motion&&!previous){
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,'<option value="motion">Left mirror</option></select>')
      .replace('People on the move','Overtaking on Market Street').replace('Street life','Driver mirrors')
      .replaceAll('pedestrian rendering','driver mirror').replace('max="99"','max="19"')
      .replaceAll('1000/24','1000/15').replace('*24/1000','*15/1000')
      .replace(/motion\?'Four pedestrians[\s\S]*?both builds\.'/, "'Pause and drag to follow the hatchback as it passes the driver’s door.'");
    writeFileSync(dir+'/../motion.html',html);
    await page.goto(new URL('../'+dir+'/../motion.html',import.meta.url).href);
    await page.click('#toggle');
    for(let i=0;i<20;i++){
      await page.evaluate(async i=>{
        display(i);
        await Promise.all([...document.images].map(img=>img.decode()));
      },i);
      if(i===16)await page.screenshot({path:dir+'/../motion.png'});
    }
  }else if(!motion&&!previous&&!quick&&existsSync(dir+'/../before/taxi.png')){
    const labels={sedan:'Sedan',left:'Look left',right:'Look right',close:'Car approaching',night:'After dark',
      low:'Low reflections',off:'Reflections off'};
    if(passing)Object.assign(labels,{wing:'Driver side · approaching',nearLeft:'Driver side · alongside',nearRight:'Passenger side · alongside',passLeft:'Look left during pass',passRight:'Look right during pass'});
    if(fit)Object.assign(labels,{wing:'Driver side · glass',edge:'Driver side · rim',housing:'Driver side · shell',inside:'Interior mirror'});
    for(const id of models)labels[id]=id==='suv'?'SUV':id[0].toUpperCase()+id.slice(1);
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8').split('<footer')[0]
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Driver mirrors').replace('Street life','Driver mirrors')
      .replaceAll('pedestrian rendering','driver view')+`
      <p>Look for a red hatchback on the left, a yellow sedan behind and a blue car on the right.
      ${passing?'Choose either side to see what happens as traffic draws level with the doors.':'Switch to Car approaching to see the yellow sedan move closer.'}</p>
      </main>
      <script>
        const view=document.getElementById('view');
        function show(){
          document.getElementById('old').src='before/'+view.value+'.png';
          document.getElementById('fresh').src='after/'+view.value+'.png';
        }
        view.value='${passing?'nearLeft':'sedan'}';
        view.onchange=show;show();
      </script></html>`;
    writeFileSync(dir+'/../index.html',html);
    await page.goto(new URL('../'+dir+'/../index.html',import.meta.url).href);
    for(const key of Object.keys(labels)){
      await page.selectOption('#view',key);
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
    }
  }
  assert.deepEqual(errors,[]);
  if(!motion)writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
}finally{await browser.close();}

// Compare local-space hand contacts in the previous and current offline builds.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const before=!!process.env.PREVIOUS_URL,pass=before?'before':'after';
const dir='screenshots/fidelity/grips/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:800,height:450}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
  const url=new URL(process.env.PREVIOUS_URL||new URL('../dist/index.html',import.meta.url));
  url.search='?world=new&visuals=all';
  const start=Date.now();
  await page.goto(url.href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  await page.evaluate(()=>visualAssets.ready.then(()=>true));
  const readyMs=Date.now()-start;
  const {shots,frames,...stats}=await page.evaluate(async before=>{
    await visualAssets.ready;
    const check=(x,msg)=>{if(!x)throw Error(msg);};
    check(!visualAssets.failures.length,'Missing rig');
    const shots={},frames=[],times=[],views={},m=player.man,vehicles={};
    camera.layers.set(6);camera.near=.08;  // Use the seated camera near plane for close-ups.
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x9caeb7);
    renderer.info.autoReset=false;
    const gl=renderer.getContext(),pixel=new Uint8Array(4),bytes={};
    const storage=g=>[...Object.values(g.attributes),g.index].reduce((n,a)=>n+(a?.array.byteLength||0),0);
    function frame(eye,aim,fov){
      camera.position.set(...eye);camera.lookAt(...aim);
      camera.fov=fov;camera.updateProjectionMatrix();
    }
    function render(key){
      renderer.info.reset();
      renderer.render(scene,camera);
      check(gl.getError()===gl.NO_ERROR,'WebGL error');
      if(key){
        const {calls,triangles}=renderer.info.render;
        views[key]={calls,triangles,textures:renderer.info.memory.textures};
        shots[key]=canvas.toDataURL();
      }
    }
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    const gaps={},grips={scooter:[.32,1.1,-.42],motorbike:[.298,.984,-.389],cruiser:[.348,1.123,-.255]};
    const types=Object.keys(CAR_TYPES).filter(type=>type!=='bus');
    for(const type of types){
      const c=makeCar(0x305778,type);
      const bike=c.T.bike;
      if(!bike)carGeo(type,c.col,false,false,'e');
      if(!bike&&!c.T._drv){c.obj.visible=false;continue;}
      player.car=c;
      if(bike)rideOn(c);else carDriveOn(c);
      carLod(c,1);
      const r=bike?c.T.ride:c.T._drv.ride;
      vehicles[type]=[r.hy,r.hz,...r.bar];
      const steer=k=>{
        c.steer=k;
        posePlayer(m,false,c);
        c.obj.traverse(show);
      };
      if(!before){
        let max=0;
        for(const k of [-1,0,1]){
          steer(k);
          c.obj.updateMatrixWorld(true);
          const wheel=m.visual.wheel;
          check(bike?!wheel?.visible:wheel.visible,'Wheel visibility on '+type);
          for(const s of [-1,1]){
            const wrist=m.visual.bones[s<0?'wristL':'wristR'];
            const hand=wrist.localToWorld(m.g.position.clone().set(-s*(bike?.052:.05),bike?-.096:-.114,-.006));
            const target=m.g.position.clone();
            if(bike){
              const [x,y,z]=grips[type];
              c.rig.localToWorld(target.set(s*x,y,z));
            }else wheel.localToWorld(target.set(s*.166,0,0));
            max=Math.max(max,hand.distanceTo(target));
          }
        }
        gaps[type]=max;
      }
      steer(0);
      if(type==='roadster'){
        frame([.64,1.65,-.04],[-.37,1.225,.165],51);render('driver');
        frame([-.37,1.59,.385],[-.37,1.18,.02],62);
        bytes.roadster=storage(c.rig.children[0].geometry)+(before?0:storage(m.visual.wheel.geometry));
        for(let i=-10;i<100;i++){
          const t=performance.now();
          steer(Math.sin(Math.PI*2*i/100));
          render();
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          if(i<0)continue;
          times.push(performance.now()-t);
          frames.push(canvas.toDataURL('image/webp',.91));
          if(i%25===0&&i!==50)render(i===0?'straight':i===25?'left':'right');
        }
      }else if(bike){
        frame([.92,1.61,-.89],[0,1.21,-.23],48);render(type);
      }else if(type==='sedan'){
        frame([.38,1.33,.04],[-.37,1.17,0],55);render('sedan');
      }
      if(bike)rideOff(c);else carDriveOff(c);
      c.obj.visible=false;player.car=null;
    }
    posePlayer(m,false,null);m.g.visible=false;
    if(!before)check(!m.visual.wheel.visible,'Wheel after exit');
    const C=makeCrowd(2);
    for(const part of Object.values(C))part.layers.set(6);
    const actor=key=>({man:makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],key)});
    function group(list,key,eye,aim,fov){
      frame(eye,aim,fov);
      drawCrowd(C,list);poseCrowds(scene,camera,'high');
      scene.traverseVisible(o=>{if(o.isSkinnedMesh||o.name==='Camera phone')show(o);});
      render(key);
    }
    function contacts(key){
      const photo=key==='phone',hands=[];
      scene.traverseVisible(o=>{
        if(!o.isBone||!/^wrist[LR]$/.test(o.name))return;
        const s=o.name==='wristL'?-1:1;
        const pos=o.localToWorld(o.position.clone().set(-s*(photo?.034:.044),photo?-.105:-.096,-.006));
        if(photo){
          const matrix=a.g.matrix.clone();
          C.torso.userData.phones.getMatrixAt(0,matrix);
          pos.applyMatrix4(matrix.invert());
          hands.push(pos.distanceTo(pos.clone().set(s*.076,1.606,-.487)));
        }else hands.push(Math.hypot(pos.y-1.145,pos.z-z));
      });
      check(hands.length===(photo?2:4),'Missing hands for '+key);
      gaps[key]=Math.max(...hands);
    }
    const photo=actor(7);
    photo.pose='photo';
    const a=photo.man;
    standPose(a);animPerson(a,0,0);
    a.armR.rotation.x=a.armL.rotation.x=1.25;
    a.armR.low.rotation.x=a.armL.low.rotation.x=.9;
    a.g.scale.setScalar(1/citizenLook(a).scale.y);
    group([photo],'photo',[.52,1.71,-1.55],[0,1.5,-.19],32);
    group([photo],'screen',[.42,1.73,.17],[0,1.6,-.48],29);
    if(!before)check(C.torso.userData.phones?.count===1,'Phone instance');
    if(!before){
      bytes.phone=storage(C.torso.userData.phones.geometry);
      contacts('phone');
    }
    const rail=new GB(),z=9.6-SHIP_HW*.985;
    rail.box(0,1.055,z,5,.09,.09,0xf4f4f0);
    rail.box(0,.57,z,5,.06,.06,0xf4f4f0);
    rail.box(-.53,0,z,.1,1.15,.1,0xf4f4f0);
    const bar=crowdPart(B=>B.geo(rail.build(),0,0,0,0),1);
    bar.count=1;bar.setMatrixAt(0,a.g.matrix.clone().identity());show(bar);
    const deck=[actor(11),actor(6)];
    deck.forEach((q,i)=>{
      q.mode='sit';q.seat={rail:-z};
      leanPose(q.man);q.man.g.position.x=i;
    });
    group(deck,'deck',[1.15,1.61,-2.1],[.49,1.25,-.36],37);
    if(!before)contacts('rail');
    group(deck,'rail',[-1,1.54,-1.03],[0,1.21,-.65],30);
    if(!before)check(!C.torso.userData.phones.visible,'Stale phone');
    return {shots,frames,times,views,vehicles,gaps,bytes};
  },before);
  assert.deepEqual(errors,[]);
  for(const [key,value] of Object.entries(shots))
    writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  stats.readyMs=readyMs;
  writeFileSync(dir+pass+'/motion.json',JSON.stringify(stats,null,2));
  writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  console.log(pass,stats.gaps,stats.views);
  if(!before){
    const labels={motion:'Turning the wheel',straight:'Straight ahead',left:'Left turn',right:'Right turn',
      driver:'Roadster driver',sedan:'Inside a sedan',scooter:'Scooter',motorbike:'Motorbike',cruiser:'Cruiser',
      photo:'Taking a photo',screen:'Phone screen',deck:'On deck',rail:'Leaning on the rail'};
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Hands on the wheel')
      .replace('Street life','Hands on the wheel').replace('Sunset Cay','Character study')
      .replaceAll('pedestrian rendering','hand poses')
      .replace(/'Four pedestrians[\s\S]+?both builds\.'/, `'The driver turns left and right. Pause and drag to follow the wrists through the same turn in each build.':
    'Both builds use the same camera and lighting. These close-ups isolate the characters and props from the world.'`);
    writeFileSync(dir+'index.html',html);
    const previous=JSON.parse(readFileSync(dir+'before/motion.json'));
    assert.deepEqual(previous.vehicles,stats.vehicles);
    for(const [key,gap] of Object.entries(stats.gaps))assert(gap<.002,'Grip slipped on '+key);
    for(const [key,v] of Object.entries(stats.views)){
      assert.equal(v.textures,previous.views[key].textures);
      assert(v.calls<=previous.views[key].calls+1,'Draw budget on '+key);
    }
    const viewer=await browser.newPage({viewport:{width:1280,height:620},reducedMotion:'reduce'});
    viewer.on('pageerror',e=>errors.push(e.message));
    await viewer.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    await viewer.evaluate(async()=>{
      for(const clip of [before,after]){
        if(clip.length!==100)throw Error('Animation length');
        for(const src of clip){
          const image=new Image();image.src=src;await image.decode();
        }
      }
    });
    for(const value of Object.keys(labels)){
      await viewer.selectOption('#view',value);
      await viewer.evaluate(()=>Promise.all(Array.from(document.images,image=>image.decode())));
      if(value==='left')await viewer.screenshot({path:dir+'preview.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

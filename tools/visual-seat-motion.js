// Replay the same seats and commands against two offline builds.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const dir='screenshots/fidelity/seat-motion/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:704,height:396}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
  const url=new URL(previous||new URL('../dist/index.html',import.meta.url));
  url.search='?world=new&visuals=all';
  const start=Date.now();
  await page.goto(url.href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  await page.evaluate(()=>visualAssets.ready.then(()=>true));
  const readyMs=Date.now()-start;
  const {shots,frames,...stats}=await page.evaluate(quick=>{
    const shots={},frames=[],times=[],views={},samples={},logical={};
    const p=player,m=p.man,b=m.visual.bones;
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    check(!visualAssets.failures.length,'Missing rig');
    camera.layers.set(6);camera.near=.08;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x98b2c0);
    renderer.info.autoReset=false;
    const gl=renderer.getContext(),pixel=new Uint8Array(4),dt=1/24;
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    const frame=(eye,aim,fov)=>{
      camera.position.set(...eye);camera.lookAt(...aim);camera.fov=fov;camera.updateProjectionMatrix();
    };
    const fixture=boxes=>{
      const o=crowdPart(boxes,1);o.count=1;o.setMatrixAt(0,m.g.matrix.clone().identity());show(o);return o;
    };
    fixture(B=>B.box(0,-.06,0,20,.06,20,0x777574));
    const chair=fixture(B=>{
      B.box(0,.365,0,.52,.085,.46,0x236661);
      B.box(0,.395,.215,.52,.49,.065,0x265953);
      for(const s of [-1,1])for(const t of [-1,1])B.box(s*.205,0,t*.18,.048,.37,.048,0x664833);
    });
    const bed=fixture(B=>daybed(B,0,.34,.2,1,0x236661));
    const st={x:0,z:0,y:.45,fx:0,fz:-1,s:{}};
    const lounge={...st,y:.34,s:{lounge:{back:.2}}};
    function render(key){
      renderer.info.reset();renderer.render(scene,camera);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      check(gl.getError()===gl.NO_ERROR,'WebGL '+key);
      if(key){
        const {calls,triangles}=renderer.info.render;
        shots[key]=canvas.toDataURL();
        views[key]={calls,triangles,textures:renderer.info.memory.textures};
      }
    }
    const pose=()=>{
      posePlayer(m,false,null,p.sit,p.ship?.S);
      poseContacts(scene,p,()=>0);
    };
    const sample=(key,i)=>{
      m.visual.root.updateWorldMatrix(true,true);
      const at=(name,y=0,z=0)=>b[name].localToWorld(m.g.position.clone().set(0,y,z)).toArray();
      (samples[key]??=[]).push({i,hip:at('legL'),head:at('neck'),hand:at('wristL'),
        left:at('ankleL',-.079,.065),right:at('ankleR',-.079,.065)});
      (logical[key]??=[]).push([p.x,p.y,p.z,p.h||0,!!p.sit,m.g.position.toArray(),m.g.rotation.y||0]);
    };
    m.g.visible=true;m.g.traverse(show);
    for(const [key,spot,angle,end] of [['chair',st,0,52],['turn',st,Math.PI,51],['lounge',lounge,0,52],['reverse',st,0,18]]){
      const sunbed=key==='lounge';
      chair.visible=!sunbed;bed.visible=sunbed;
      frame([2.7,1.24,-1.64],[0,.93,sunbed?-.24:-.33],42);
      p.x=0;p.y=0;p.z=-.75;p.h=angle;p.sit=null;
      rigRest(m);standPose(m);m.g.position.set(0,0,p.z);m.g.rotation.set(0,angle,0);
      stepStreetClock(2);pose();
      scene.traverse(o=>{if(o.geometry?.attributes?.strength)show(o);});
      if(key==='chair')for(let i=0;i<6;i++)render();
      const stills=key==='chair'?{19:'lower',25:'settle',57:'lean',63:'rise'}:
        key==='turn'?{10:'turn',22:'pivot'}:sunbed?{30:'lounge',57:'swing'}:{20:'reverse'};
      for(let i=0;i<100;i++){
        stepStreetClock(dt);rigRest(m);
        if(i===5)sitDown(spot);
        if(i===end&&key!=='reverse')standUp();
        if(p.sit)sitStep(dt,{x:i===end?1:0,y:0});
        else if(i!==end){
          m.g.position.set(p.x,p.y,p.z);m.g.rotation.y=p.h;standPose(m);
        }
        const t=performance.now();
        pose();
        if(key==='chair'&&!quick){
          render();times.push(performance.now()-t);
          frames.push(canvas.toDataURL('image/webp',.9));
        }
        sample(key,i);
        if(stills[i])render(stills[i]);
      }
    }
    // Release using movement, then replay an accelerating walk or sprint.
    for(const [key,speed] of [['walk',3.4],['run',7.5]]){
      stepStreetClock(2);rigRest(m);m.phase=m.amp=m.runK=0;
      sitDown(st);sitStep(0,{x:0,y:0});pose();sample(key,0);
      for(let i=1;i<=30;i++){
        stepStreetClock(dt);
        if(i===1)sitStep(dt,{x:1,y:0});
        else{
          const t=(i-1)*dt,v=speed*(1-Math.exp(-10*t));
          p.z=-.75-speed*t+v*.1;
          m.g.position.set(0,0,p.z);animPerson(m,v,dt);
        }
        pose();sample(key,i);
      }
    }
    // Replay the identical chair path in a translating, rotating deck frame.
    const S={};let deckError=0;
    stepStreetClock(2);rigRest(m);standPose(m);
    for(const [i,row] of logical.chair.entries()){
      stepStreetClock(dt);
      S.x=200+i*.34;S.z=-150-i*.17;S.h=1+i*.03;
      const c=Math.cos(S.h),s=Math.sin(S.h),[x,y,z]=row[5];
      if(row[4])sitPose(m);else standPose(m);
      m.g.position.set(S.x+c*x+s*z,y,S.z-s*x+c*z);m.g.rotation.y=S.h+row[6];
      posePlayer(m,false,null,row[4]?{ship:{top:.45}}:null,S);
      const hip=b.legL.getWorldPosition(m.g.position.clone());
      const [u,v,w]=samples.chair[i].hip;
      deckError=Math.max(deckError,Math.hypot(hip.x-S.x-c*u-s*w,hip.y-v,hip.z-S.z+s*u-c*w));
    }
    // Exercise the separate instanced crowd and pooled skeleton path.
    m.g.visible=false;
    const crowd=makeCrowd(1),man=makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],3);
    const guest={man};
    for(const [i,row] of logical.chair.entries()){
      stepStreetClock(dt);
      if(row[4])sitPose(man,.45);else standPose(man);
      man.g.position.fromArray(row[5]);man.g.rotation.y=row[6];
      drawCrowd(crowd,[guest]);poseCrowds(scene,camera,'high');
      scene.traverseVisible(o=>{
        if(o.isBone&&o.name==='legL'){
          (samples.guest??=[]).push({i,hip:o.getWorldPosition(m.g.position.clone()).toArray()});
        }
      });
    }
    check(samples.guest?.length===100,'Missing detailed guest');
    return {shots,frames,deckError,samples,times,views,logical};
  },!!process.env.QUICK);
  assert.deepEqual(errors,[]);
  for(const [key,value] of Object.entries(shots))
    writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  writeFileSync(dir+pass+'/report.json',JSON.stringify({...stats,readyMs}));
  if(frames.length)writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  console.log(pass,stats.views);
  if(!previous&&!process.env.QUICK){
    const labels={motion:'Sit and stand',lower:'Bending the knees',settle:'Settling in',
      lean:'Leaning forward',rise:'Standing up',turn:'Turning around',pivot:'Finishing the turn',
      lounge:'Reclining',swing:'Lifting the legs',reverse:'Changing direction'};
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Sitting and standing')
      .replace('Street life','Sitting and standing').replace('Sunset Cay','Character study')
      .replaceAll('pedestrian rendering','seating animation')
      .replace(/'Four pedestrians[\s\S]+?both builds\.'/, `'Pause and drag to follow the feet and hips as the player sits down and stands back up.':
    'Both builds use the same camera, lighting and input. The scene isolates the character and furniture.'`);
    writeFileSync(dir+'index.html',html);
    const old=JSON.parse(readFileSync(dir+'before/report.json'));
    assert.deepEqual(stats.logical,old.logical);
    assert(stats.deckError<.0001,'Drift on deck');
    const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
    for(const [key,limit] of Object.entries({chair:.085,guest:.085,turn:.1,lounge:.13,reverse:.09,walk:.33,run:.5})){
      const path=stats.samples[key];
      const peak=Math.max(...path.slice(1).map((p,i)=>dist(p.hip,path[i].hip)));
      assert(peak<limit,key+' hip jump '+peak);
      assert(dist(path.at(-1).hip,old.samples[key].at(-1).hip)<.001,key+' final pose');
      console.log(key,'max hip step (m)',peak.toFixed(3));
    }
    const {chair}=stats.samples;
    for(const side of ['left','right']){
      for(const row of chair.slice(14,27)){
        assert(Math.abs(row[side][1])<.002 && dist(row[side],chair[14][side])<.002,'Foot slid '+side);
      }
    }
    for(const name of ['hip','hand','head','left','right'])
      assert(dist(chair[42][name],old.samples.chair[42][name])<.001,'Seated '+name);
    for(const [key,v] of Object.entries(stats.views)){
      assert.equal(v.textures,old.views[key].textures);
      assert(v.calls<=old.views[key].calls+1,'Draw budget on '+key);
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
      if(value==='lower')await viewer.screenshot({path:dir+'preview.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

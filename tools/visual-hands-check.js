// Fixed poses and a matched animation on the same game clock in two offline builds.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const before=!!process.env.PREVIOUS_URL,pass=before?'before':'after';
const dir='screenshots/fidelity/hands/';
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
  await page.goto(url.href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  const {shots,frames,...stats}=await page.evaluate(async before=>{
    await visualAssets.ready;
    const check=(x,msg)=>{if(!x)throw Error(msg);};
    check(!visualAssets.failures.length,'Missing rig');
    const C=makeCrowd(6),shots={},frames=[],times=[];
    const actor=key=>{
      const man=makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],key);
      standPose(man);
      man.g.scale.setScalar(1/citizenLook(man).scale.y);
      return {man};
    };
    const m=player.man;
    m.g.position.set(0,0,0);
    m.g.rotation.set(0,0,0);
    m.visual.root.traverse(o=>{if(o.isMesh)o.layers.set(7);});
    for(const light of [hemi,sun]){
      light.layers.enable(6);light.layers.enable(7);
    }
    sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x9caeb7);
    const gl=renderer.getContext();
    function draw(list,yaw,x,y,z,height){
      camera.layers.set(list?6:7);
      camera.position.set(x+4*Math.sin(yaw),y+.04,z-4*Math.cos(yaw));
      camera.lookAt(x,y,z);camera.fov=360/Math.PI*Math.atan(height/8);
      camera.updateProjectionMatrix();
      const bodies=[];
      if(list){
        drawCrowd(C,list);poseCrowds(scene,camera,'high');
        scene.traverseVisible(o=>{
          if(o.isSkinnedMesh&&!m.visual.root.getObjectById(o.id)){
            o.layers.set(6);
            if(o.material.name==='skin')bodies.push(o);
          }
        });
        check(bodies.length===list.length,'Missing walker');
      }else posePlayer(m,false);
      renderer.render(scene,camera);
      check(gl.getError()===gl.NO_ERROR,'WebGL error');
      return bodies;
    }
    const rigs=new Set();
    function validate(actor){
      const skeletons=new Set(),used=new Set();
      actor.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        skeletons.add(o.skeleton);
        const {skinIndex:ids,skinWeight:w}=o.geometry.attributes;
        check(w.normalized&&w.array instanceof Uint8Array,'Unpacked skin');
        for(let i=0;i<w.array.length;i+=4){
          let sum=0;
          for(let k=i;k<i+4;k++){
            const id=ids.array[k];
            check(id<o.skeleton.bones.length,'Invalid joint index');
            if(w.array[k])used.add(o.skeleton.bones[id].name);
            sum+=w.array[k];
          }
          check(sum===255,'Skin weights');
        }
      });
      check(skeletons.size===1,'Body pieces duplicated the skeleton');
      const [rig]=skeletons;
      check(!rigs.has(rig),'Two actors sharing a pose');
      rigs.add(rig);
      for(const side of ['L','R']){
        for(const key of ['thumb','thumbTip','clavicle','wrist'])check(used.has(key+side),'Unused '+key);
        for(const finger of ['index','middle','ring','little']){
          for(const joint of ['','Bend','Tip'])check(used.has(finger+joint+side),'Unused '+finger+joint);
        }
      }
    }
    const snap=key=>shots[key]=canvas.toDataURL();
    rigRest(m);standPose(m);
    draw(null,1.1,.25,.798,-.045,.315);snap('hand');
    const friends=[3,12,7].map(actor);
    friends.forEach(({man},i)=>man.g.position.x=(i-1)*.72);
    draw(friends,.05,0,1.14,0,1.29);snap('standing');
    draw([friends[1]],.4,0,.94,-.26,.45);snap('folded');
    draw([friends[1]],-1.1,0,.94,-.26,.49);snap('reverse');
    const pair=[7,10].map(actor);
    pair.forEach(({man},i)=>{
      man.g.position.x=(i-.5)*.68;
      man.g.rotation.y=Math.PI;
      man.armR.rotation.x=1.2;man.armR.low.rotation.x=.9;
    });
    draw(pair,.15,0,1.35,0,.84);snap('sleeve');
    const walker=actor(15),list=[walker];
    draw(list,.18,0,.87,-.11,.58);snap('hip');
    const crowd=[11,6,4,3,2,7].map(actor);
    crowd.forEach(({man},i)=>man.g.position.x=(i-2.5)*.72);
    const adults=draw(crowd,0,0,1.13,0,2.59);snap('cast');
    if(!before){
      validate(m.visual.root);
      for(const skin of adults)validate(skin.parent);
      check(rigs.size===7,'Missing actors');
    }
    const shoulder=[],fingers=[];
    let calls,triangles;
    for(let i=0;i<100;i++){
      const start=performance.now();
      stepStreetClock(1/24);
      if(i<56){
        if(i>=8)animPerson(walker.man,1.42,1/24);
        const [body]=draw(list,.45,0,1.15,0,1.28);
        if(!before)shoulder.push(body.skeleton.getBoneByName('clavicleR').rotation.y);
        if(i===30){
          ({calls,triangles}=renderer.info.render);
          snap('walk');
        }
      }else{
        m.g.position.y=0;rigRest(m);
        animPerson(m,i<66?0:i<78?2:5.6,1/24);
        draw(null,1.1,0,1.13,0,1.31);
        if(!before)fingers.push(m.visual.bones.middleBendL.rotation.z);
        if(i===90)snap('run');
      }
      frames.push(canvas.toDataURL('image/webp',.92));
      times.push(performance.now()-start);
    }
    const wrist=m.visual.bones.wristR.matrixWorld.elements;
    draw(null,1.42,wrist[12],wrist[13]-.045,wrist[14]-.06,.34);snap('grip');
    const range=values=>Math.max(...values)-Math.min(...values);
    if(!before){
      check(range(shoulder)>.04,'Static shoulder');
      check(range(fingers)>.4,'Static grip');
    }
    return {shots,frames,times,calls,triangles,...before?{}:{
      shoulderSwing:range(shoulder),gripChange:range(fingers),rigs:rigs.size}};

  },before);
  assert.deepEqual(errors,[]);
  for(const [key,value] of Object.entries(shots))
    writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  writeFileSync(dir+pass+'/motion.json',JSON.stringify(stats,null,2));
  writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  console.log(pass,{...stats,times:stats.times.length});
  if(!before){
    const labels={motion:'Walking and running',hand:'Relaxed hand',grip:'Running grip',folded:'Folded hands',reverse:'Folded hands from the side',sleeve:'Raised sleeves',hip:'Hands at rest',
      walk:'Mid-stride',run:'Running',standing:'Street poses',friends:'Bookshop close-up',cast:'All six adults',zebra:'Market Street crossing',promenade:'Outside the bookshop'};
    const options=Object.entries(labels).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Hands and shoulders')
      .replace(/Four pedestrians[^']+/,'A pedestrian starts walking, then the player walks and runs. Pause and drag to compare the same instant.');
    writeFileSync(dir+'index.html',html);
    const previous=JSON.parse(readFileSync(dir+'before/motion.json'));
    assert.equal(previous.calls,stats.calls);
    assert.equal(previous.triangles,stats.triangles);
    const reports=['before','after'].map(p=>JSON.parse(readFileSync(dir+p+'/report.json')));
    for(const key of ['promenade','zebra','friends']){
      const [a,b]=reports.map(r=>r.views[key]);
      for(const field of ['eye','rotation','time','fov','calls'])assert.deepEqual(a[field],b[field]);
      // Only the crossing uses live traffic. Check its render budget, and
      // require identical geometry counts in both fixed groups above.
      if(key==='zebra')assert(b.triangles<=a.triangles,'More triangles at the crossing');
      else assert.equal(a.triangles,b.triangles);
    }
    await page.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    await page.evaluate(async()=>{
      for(const clip of [before,after]){
        if(clip.length!==100)throw Error('Animation length');
        for(const frame of clip){
          const image=new Image();image.src=frame;await image.decode();
        }
      }
    });
    for(const value of Object.keys(labels)){
      await page.selectOption('#view',value);
      await page.evaluate(()=>Promise.all(Array.from(document.images,image=>image.decode())));
      if(value==='folded')await page.screenshot({path:dir+'preview.png'});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

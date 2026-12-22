// Alternate the same character poses in two builds to limit drift in host load.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
if(!process.env.PREVIOUS_URL)throw Error('Set PREVIOUS_URL to the previous build');
const boarding=process.argv.includes('--boarding'),distant=process.argv.includes('--distant'),seated=process.argv.includes('--seats');
const dir='screenshots/fidelity/'+(boarding?'boarding':distant?'distant':seated?'seats':process.argv.includes('--hands')?'hands':'gestures');
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const errors=[],pages=[],times=[[],[]],calls=[];
  for(const file of [process.env.PREVIOUS_URL,new URL('../dist/index.html',import.meta.url)]){
    const page=await browser.newPage({viewport:{width:736,height:416}});
    pages.push(page);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('https://**',r=>r.abort());
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
    const url=new URL(file);url.search='?world=new&visuals=all';
    await page.goto(url.href);
    await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
    calls.push(await page.evaluate(async ({distant,seated,boarding})=>{
      await visualAssets.ready;
      if(visualAssets.failures.length)throw Error('Missing models');
      const gl=renderer.getContext(),pixel=new Uint8Array(4);
      if(boarding){
        const c=makeCar(0x305778,'sedan'),m=player.man;
        camera.layers.set(6);camera.position.set(-4.58,1.18,1.36);
        camera.lookAt(-1.03,.89,.11);camera.fov=39;camera.updateProjectionMatrix();
        for(const light of [hemi,sun])light.layers.enable(6);
        renderer.shadowMap.enabled=false;
        carLod(c,1);
        const D=doorFor(c,-1);
        player.x=-1.5;player.y=0;player.z=D.zB+.18;player.h=0;
        boardIn(c);boardStep(0);
        for(let n=0;n<26;n++){rigRest(m);boardStep(1/24);}
        const a=player.board;
        if(a?.ph!=='sit')throw Error('Expected driver in doorway');
        carLod(c,1);
        posePlayer(m,false,null,null,null,false,a);
        c.obj.traverse(o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);});
        window.measureStep=()=>{
          const start=performance.now();
          posePlayer(m,false,null,null,null,false,a);
          renderer.render(scene,camera);
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          return performance.now()-start;
        };
        for(let i=0;i<10;i++)window.measureStep();
        const {calls,triangles}=renderer.info.render;
        return {calls,triangles};
      }
      const keys=distant?Array.from({length:24},(_,i)=>i):[3,6,17,10];
      const cast=keys.map((key,i)=>{
        const man=makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],key);
        if(distant){
          man.g.position.set((i%8-3.5)*.91+Math.floor(i/8)*.18,0,Math.floor(i/8)*2);
          man.phase=i*1.7;
        }else man.g.position.x=(i-1.5)*.86;
        if(seated){sitPose(man,.45);man.g.position.y=.45-.74;}
        man.g.rotation.y=.25;
        return {man};
      });
      const C=makeCrowd(cast.length);
      if(distant)for(const part of Object.values(C))part.layers.set(6);
      camera.layers.set(6);camera.position.set(0,distant?4:.96,distant?-17:-5);
      camera.lookAt(0,.96,0);camera.fov=distant?16:24;camera.updateProjectionMatrix();
      for(const light of [hemi,sun])light.layers.enable(6);
      sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
      renderer.shadowMap.enabled=false;
      drawCrowd(C,cast);poseCrowds(scene,camera,'high');
      if(seated){
        player.man.g.visible=false;
        poseContacts(scene,player,()=>0);
        scene.traverseVisible(o=>{if(o.geometry?.attributes?.strength)o.layers.set(6);});
      }
      scene.traverseVisible(o=>{if(o.isSkinnedMesh&&!player.man.visual.root.getObjectById(o.id))o.layers.set(6);});
      window.measureStep=()=>{
        const start=performance.now();
        window.stepStreetClock?.(1/24);
        if(!seated)for(const {man} of cast)animPerson(man,1.42,1/24);
        drawCrowd(C,cast);poseCrowds(scene,camera,'high');
        if(seated)poseContacts(scene,player,()=>0);
        renderer.render(scene,camera);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return performance.now()-start;
      };
      for(let i=0;i<10;i++)window.measureStep();
      const {calls,triangles}=renderer.info.render;
      return {calls,triangles};
    },{distant,seated,boarding}));
  }
  if(boarding){
    assert(calls[0].calls>0&&calls[1].calls<=calls[0].calls+1);
    assert(calls[1].triangles<=calls[0].triangles+2500);
  }else if(distant){
    for(const result of calls)assert.equal(result.calls,8);
  }else if(seated){
    for(const result of calls)assert.equal(result.calls,29);
    assert(calls[1].triangles<=calls[0].triangles+16);
  }else{
    assert.deepEqual(calls[0],calls[1]);
    assert.equal(calls[0].calls,28);
  }
  for(let block=0;block<20;block++){
    for(const i of block%2?[1,0]:[0,1]){
      times[i].push(...await pages[i].evaluate(()=>Array.from({length:5},window.measureStep)));
    }
  }
  assert.deepEqual(errors,[]);
  console.log(calls,times.map(samples=>{
    const mean=samples.reduce((a,b)=>a+b,0)/samples.length;
    return {mean,fps:1000/mean,low:1000/Math.max(...samples)};
  }));
  writeFileSync(dir+'/profile.json',JSON.stringify({calls,times},null,2));
}finally{await browser.close();}

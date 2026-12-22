// Compare the same receding pedestrians at constant framing in two offline builds.
import {chromium} from 'playwright';
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const distant=process.argv.includes('--distant');
const dir='screenshots/fidelity/'+(distant?'distant':'contact')+'/';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const errors=[];
  for(const pass of ['before','after']){
    const page=await browser.newPage({viewport:{width:distant?900:360,height:360}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('https://**',r=>r.abort());
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
    const url=pass==='before'?new URL(process.env.PREVIOUS_URL):new URL('../dist/index.html',import.meta.url);
    url.search='?world=new&visuals=all';
    await page.goto(url.href);
    await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
    const {frames,...stats}=await page.evaluate(async ({updated,distant})=>{
      await visualAssets.ready;
      const check=(v,label)=>{if(!v)throw Error(label);};
      check(!visualAssets.failures.length,'Missing models');
      const actor=key=>{
        const man=makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],key);
        standPose(man);
        return {man};
      };
      if(distant){
        const C=makeCrowd(6),cast=[11,6,4,3,2,7].map(actor);
        for(const [i,{man:m}] of cast.entries())m.g.position.x=(i-2.5)*.82;
        for(const part of Object.values(C))part.layers.set(6);
        camera.layers.set(6);
        for(const light of [hemi,sun])light.layers.enable(6);
        sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
        renderer.shadowMap.enabled=false;renderer.setClearColor(0x9caeb7);
        renderer.info.autoReset=false;
        const frames=[],stats=[],gl=renderer.getContext();
        const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        let reference;
        for(let i=0;i<=20;i++){
          const d=11.9+i*.32;
          camera.position.set(0,.98,-d);camera.lookAt(0,.98,0);
          camera.fov=Math.atan(1.12/d)*360/Math.PI;camera.updateProjectionMatrix();
          stepStreetClock(1/15);
          drawCrowd(C,cast);poseCrowds(scene,camera,'high');
          let active=0;
          scene.traverseVisible(o=>{
            if(o.isSkinnedMesh&&!player.man.visual.root.getObjectById(o.id)){
              o.layers.set(6);
              if(o.material.name==='outfit')active++;
            }
          });
          renderer.info.reset();
          renderer.render(scene,camera);
          const {calls,triangles}=renderer.info.render;
          check(active===(i<13?6:0),'Unexpected detailed count at '+d);
          if(!active)check(calls<=8,'Exceeded eight crowd draws');
          frames.push(canvas.toDataURL('image/webp',.96));
          gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          check(gl.getError()===gl.NO_ERROR,'WebGL error');
          reference??=pixels.slice();
          let delta=0;
          for(let j=0;j<pixels.length;j++)delta+=Math.abs(pixels[j]-reference[j]);
          stats.push({d,active,calls,triangles,change:delta/(pixels.length*.75)});
        }
        return {frames,stats};
      }
      const C=makeCrowd(2),a=actor(3),b=actor(6);
      for(const part of Object.values(C))part.layers.set(6);
      camera.layers.set(6);
      for(const light of [hemi,sun])light.layers.enable(6);
      sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
      renderer.shadowMap.enabled=false;renderer.setClearColor(0xa5b5bd);
      const pixel=renderer.getContext(),frames=[],changes=[],weights=[];
      let previous;
      const draw=(distance,quality)=>{
        camera.position.set(0,.96,-distance);camera.lookAt(0,.96,0);
        camera.fov=Math.atan(1.1/distance)*360/Math.PI;camera.updateProjectionMatrix();
        poseCrowds(scene,camera,quality);
        let active=0;
        scene.traverseVisible(o=>{
          if(o.isSkinnedMesh&&!player.man.visual.root.getObjectById(o.id)){
            o.layers.set(6);
            if(o.material.name==='outfit')active++;
          }
        });
        renderer.render(scene,camera);
        check(pixel.getError()===pixel.NO_ERROR,'WebGL error');
        return active;
      };
      drawCrowd(C,[a]);
      for(let i=0;i<21;i++){
        const d=8.1+i*.15;
        stepStreetClock(1/30);
        const active=draw(d,'medium');
        const attr=C.torso.geometry.attributes.nearWeight;
        weights.push(C.torso.instanceMatrix.array[0]===0?1:attr?.getX(0)||0);
        check(active===Number(d<10+(updated?0:.75)),'Unexpected visibility at '+d);
        const pixels=new Uint8Array(360*360*4);
        pixel.readPixels(0,0,360,360,pixel.RGBA,pixel.UNSIGNED_BYTE,pixels);
        if(previous){
          let delta=0;
          for(let j=0;j<pixels.length;j++)delta+=Math.abs(pixels[j]-previous[j]);
          changes.push(delta/(360*360*3));
        }
        previous=pixels;
        frames.push(canvas.toDataURL('image/webp',.93));
      }
      if(updated){
        check(weights[0]===1&&weights.at(-1)===0&&weights.filter(x=>x>0&&x<1).length>=9,'Missing fade');
        check(weights.every((x,i)=>!i||x<=weights[i-1]),'Reversed fade');
        for(const part of Object.values(C))check(!part.geometry.attributes.nearWeight.array.some(Boolean),'Stale blend');
        a.man.g.position.x=-.45;b.man.g.position.set(.45,0,.8);
        drawCrowd(C,[a,b]);draw(4,'low');
        check(!C.torso.instanceMatrix.array[0],'Closest walker not selected');
        b.man.g.position.z=-1;
        drawCrowd(C,[a,b]);
        const handoff=[];
        for(let i=0;i<16;i++){
          stepStreetClock(1/30);
          check(draw(4,'low')<=1,'Exceeded Low limit');
          const attr=C.torso.geometry.attributes.nearWeight;
          handoff.push([0,1].map(k=>!C.torso.instanceMatrix.array[16*k]?1:attr.getX(k)));
        }
        check(handoff[0][0]<1&&handoff[0][0]>0&&handoff.at(-1)[1]===1,'Incomplete handoff');
        check(handoff.every(([u,v],i)=>!i||(u<=handoff[i-1][0]&&v>=handoff[i-1][1])),'Handoff flicker');
      }
      return {frames,changes,weights};
    },{updated:pass==='after',distant});
    mkdirSync(dir+pass,{recursive:true});
    writeFileSync(dir+pass+'/fade.json',JSON.stringify(stats,null,2));
    frames.forEach((s,i)=>writeFileSync(dir+pass+'/fade'+i+'.webp',Buffer.from(s.split(',')[1],'base64')));
    if(distant)console.log(pass,stats.stats.at(-1));
    else console.log(pass,'maximum frame change',Math.max(...stats.changes),'weights',stats.weights.map(v=>v.toFixed(2)));
    await page.close();
  }
  assert.deepEqual(errors,[]);
  const pair=['before','after'].map(p=>JSON.parse(readFileSync(dir+p+'/report.json')));
  const titles=distant?{distance:'Across the pavement',zebra:'Market Street crossing',market:'Looking down Market Street',promenade:'Nearby walkers'}:{passing:'Passing outside the shops',kerbStep:'One foot on the kerb',slopeStep:'Standing on Lone Peak',
    zebra:'Market Street crossing',promenade:'Walking past the bookshop'};
  const slides=[];
  for(const [name,title] of Object.entries(titles)){
    const [a,b]=pair.map(p=>p.views[name]);
    for(const k of ['eye','rotation','fov','time'])assert.deepEqual(a[k],b[k]);
    if(name==='slopeStep'){
      console.log('Sole clearance in metres',b.soleGap);
      assert(b.soleGap[0]>-.01&&b.soleGap[0]<.01,'Boot missed the trail');
    }
    const mean=v=>v.times.reduce((n,x)=>n+x,0)/v.times.length;
    const metrics=[v=>mean(v).toFixed(1),v=>(1000/mean(v)).toFixed(2),v=>v.calls,v=>v.triangles.toLocaleString('en-US'),
      v=>v.textures,v=>(v.visibleMeshBytes/1048576).toFixed(2)].map(fn=>[a,b].map(fn).join(' → '));
    slides.push({title,metrics,before:'before/'+name+'.png',after:'after/'+name+'.png'});
    console.log(name,...[a,b].map(v=>[v.calls,v.triangles,v.textures,v.times.reduce((n,x)=>n+x,0)/v.times.length]));
  }
  const paths=pass=>JSON.stringify(Array.from({length:21},(_,i)=>pass+'/fade'+i+'.webp'));
  const html=readFileSync('tools/visual-viewer.html','utf8')
    .replace('/*SLIDES*/',JSON.stringify(slides)).replace('/*MOTION*/',paths('after')).replace('/*PREVIOUS*/',paths('before'))
    .replace('Visual experiment',distant?'Street crowds at a distance':'Walking on Sunset Cay').replaceAll('Original','Previous').replaceAll('Experimental','Updated').replaceAll('Experiment','Updated')
    .replace('Previous → experiment','Previous → updated')
    .replace('First pass','Previous').replace('Player motion test · 96 frames','Changing detail with distance · 21 frames')
    .replace(/Isolated rig[^<]+/,'The camera pulls back at fixed framing to make the transition easier to see. Use the slider or play in slow motion.')
    .replace('max="95"','max="20"').replace('1000/30','1000/8').replace('<details>','<details open>');
  writeFileSync(dir+'index.html',html);
  const page=await browser.newPage({viewport:{width:1080,height:1050}});
  await page.goto(new URL('../'+dir+'index.html',import.meta.url).href);
  for(let i=0;i<slides.length;i++){
    await page.selectOption('#scene',{index:i});
    await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
  }
  await page.selectOption('#scene',{index:0});
  await page.click('[data-position="0"]');
  assert.equal(await page.inputValue('#split'),'0');
  await page.click('#play');
  await page.waitForFunction(()=>document.getElementById('time').value==='20');
  await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
  await page.screenshot({path:dir+'preview.png',fullPage:true});
}finally{await browser.close();}

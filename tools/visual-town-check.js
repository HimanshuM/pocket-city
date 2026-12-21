// Compare full and compacted tile draws in the same frozen scene.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:384,height:216}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    localStorage.setItem('pocketCity.settings','{"preset":"medium"}');
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(f!==window.loop||!window.pocketCity?.ready)f(t);});
  });
  await page.goto(new URL('../dist/experiment.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const stats=await page.evaluate(async()=>{
    await visualAssets.ready;
    const E=RD_EDGES.find(e=>e.name==='Market Street'),q=edgeAt(E,58);
    const x=q.x+q.nx*5,z=q.z+q.nz*5;
    pocketCity.goTo(x,z);
    const F=focus();
    for(let i=0;i<200;i++){updateStreaming(F);if(streamReady(F)&&i>45)break;}
    setDayT(.41);updateSky(0,F);updateShopFolk(1,x,z);
    camera.fov=60;camera.updateProjectionMatrix();
    renderer.info.autoReset=false;
    const gl=renderer.getContext(),width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
    const batches=[...chunks.values()].flatMap(ch=>ch.townBatches||[]);
    const versions=()=>batches.map(b=>b.mesh.geometry.index.version).join(',');
    const draw=cull=>{
      showFittings(chunks,camera.position,OPT.preset,cull?camera:null,sun);
      renderer.info.reset();
      renderer.render(scene,camera);
      const pixels=new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Readback failed');
      return {pixels,...renderer.info.render};
    };
    const results=[];
    for(const angle of [0,1.7,3.24,4.71,0]){
      camera.position.set(x-3,q.y+2.5,z+6);
      camera.lookAt(x-3+Math.sin(angle-.14)*20,q.y+1,z+6-Math.cos(angle-.14)*20);
      const a=draw(false),b=draw(true),v=versions();
      showFittings(chunks,camera.position,OPT.preset,camera,sun);
      if(v!==versions())throw Error('Redundant index upload');
      let changed=0,max=0;
      for(let i=0;i<a.pixels.length;i++){
        const d=Math.abs(a.pixels[i]-b.pixels[i]);
        if(d)changed++;
        max=Math.max(max,d);
      }
      results.push({angle,changed,max,full:a.triangles,selected:b.triangles,calls:b.calls});
    }
    showFittings(chunks,camera.position,OPT.preset);
    for(const {mesh,source,first} of batches){
      const idx=mesh.geometry.index.array;
      if(source.some((v,i)=>idx[first+i]!==v))throw Error('Could not restore town indices');
    }
    return results;
  });
  console.table(stats);
  assert(stats.every(s=>s.max<=1&&s.selected<s.full));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

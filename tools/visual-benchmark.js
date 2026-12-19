// Time the full simulation and renderer at spawn with an identical sequence of 1/60 s steps.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results={},errors=[];
const destination='screenshots/fidelity';
const output=process.env.PROFILE_URL?destination+'/'+(process.env.PROFILE_NAME||'iteration5')+'/profile.json':destination+'/benchmark.json';
mkdirSync(dirname(output),{recursive:true});
try{
  const context=await browser.newContext({viewport:{width:480,height:270}});
  for(const visuals of process.env.PROFILE_URL?['all']:['original','all']){
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
    await page.route('https://**',r=>r.abort());
    await page.addInitScript(()=>{
      localStorage.clear();
      localStorage.setItem('pocketCity.settings','{"preset":"low"}');
      Date.now=()=>1800000000000;
      let seed=125;
      Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      const raf=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=f=>f===window.loop?0:raf(f);
    });
    const url=new URL(process.env.PROFILE_URL||visuals==='original'&&process.env.BASELINE_URL||new URL('../dist/index.html',import.meta.url));
    url.searchParams.set('world','new');
    url.searchParams.set('visuals',visuals);
    await page.goto(url.href);
    await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
    results[visuals]=await page.evaluate(async()=>{
      await window.visualAssets?.ready;
      if(window.visualAssets?.failures.length)throw Error(visualAssets.failures.join(', '));
      const gl=renderer.getContext(),pixel=new Uint8Array(4),times=[];
      setRain(false);setFog(false);setDayT(.41);
      renderer.info.autoReset=false;
      const start=last;
      for(let i=1;i<=110;i++){
        renderer.info.reset();
        const t=performance.now();
        loop(start+i*1000/60);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(i>10){
          times.push(performance.now()-t);
          if(!renderer.info.render.calls)throw Error('Skipped frame');
        }
      }
      const {calls,triangles}=renderer.info.render;
      // One separate render to attribute submitted triangles without timing the instrumentation.
      const groups={},draw=renderer.renderBufferDirect;
      renderer.renderBufferDirect=function(...args){
        const [,,,mat,obj]=args;
        const bucket=obj===terFar?'island distance':NWF.land?.includes(obj)?'world distance':
          obj.isSkinnedMesh?'characters':mat===propMat?'props':mat===terMat?'ground':
          mat===facadeMat?'walls':obj.customDepthMaterial?.map?'leaves':mat.type;
        const entry=groups[bucket]??={calls:0,triangles:0};
        const n=renderer.info.render.triangles;
        draw.apply(this,args);
        entry.calls++;
        entry.triangles+=renderer.info.render.triangles-n;
      };
      renderFrame();
      renderer.renderBufferDirect=draw;
      return {times,preset:OPT.preset,eye:camera.position.toArray(),calls,triangles,groups};
    });
    console.log(visuals,results[visuals].eye,results[visuals].calls,results[visuals].groups);
    await page.close();
  }
  if(errors.length)throw Error(errors.join(', '));
  writeFileSync(output,JSON.stringify(process.env.PROFILE_URL?results.all:results,null,2));
}finally{await browser.close();}

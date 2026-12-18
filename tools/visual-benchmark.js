// Time the full simulation and renderer at spawn with an identical sequence of 1/60 s steps.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results={},errors=[];
const destination='screenshots/fidelity';
mkdirSync(destination,{recursive:true});
try{
  const context=await browser.newContext({viewport:{width:480,height:270}});
  for(const visuals of ['original','all']){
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
    const url=new URL(visuals==='original'&&process.env.BASELINE_URL||new URL('../dist/index.html',import.meta.url));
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
      return {times,preset:OPT.preset,eye:camera.position.toArray(),calls:renderer.info.render.calls};
    });
    console.log(visuals,results[visuals].eye,results[visuals].calls);
    await page.close();
  }
  if(errors.length)throw Error(errors.join(', '));
  writeFileSync(destination+'/benchmark.json',JSON.stringify(results,null,2));
}finally{await browser.close();}

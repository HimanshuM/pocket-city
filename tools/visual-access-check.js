// Follow all beach approaches on foot with the real walk and collision routines.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:480,height:270}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(!window.pocketCity?.ready||window.loop!==f)f(t);});
  });
  await page.goto(new URL('../dist/index.html?world=new&visuals=all',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const results=await page.evaluate(()=>{
    if(!accessArt||accessPaths.length!==9)throw Error('Missing beach access paths');
    const p=player,results=[];
    setDayT(.41);
    for(const route of accessPaths){
      const {at,name,length}=route;
      pocketCity.goTo(...at(length/2));
      const F=focus();
      for(let i=0;i<450&&!streamReady(F);i++)updateStreaming(F);
      updateHotel(0);updateBoats(0);
      if(!streamReady(F))throw Error('Missing tiles at '+name);
      let worst=0;
      for(const dir of [1,-1]){
        const distance=d=>dir===1?d:length-d;
        pocketCity.goTo(...at(distance(0)));
        p.ws=0;
        for(let step=1;step<=Math.ceil(length*2);step++){
          const d=Math.min(step/2,length),[x,z]=at(distance(d));
          const gap=()=>Math.hypot(x-p.x,z-p.z);
          for(let i=0;i<24&&gap()>.13;i++){
            cam.yaw=Math.atan2(p.x-x,p.z-z);
            walk(1/30,{x:0,y:1,run:false,jump:false});
          }
          worst=Math.max(worst,gap());
          if(!Number.isFinite(p.y)||p.swim||p.fall||gap()>.27)
            throw Error('Blocked '+name+' at '+distance(d)+' m towards '+dir+' near '+[x,z,p.x,p.z].join(','));
        }
      }
      results.push([name,length.toFixed(1),worst.toFixed(3)]);
    }
    return results;
  });
  console.log('Verified both directions, length and maximum waypoint error in metres',results);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

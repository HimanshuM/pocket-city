// Compare the logical world and controls with and without optional GLBs.
// A Playwright route serves only the local build, including a simulated 404.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
const context=await browser.newContext({viewport:{width:480,height:270}});
async function run(visuals,missing=false){
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.slice(1);
    if(url.hostname!=='game.test'||!/^([\w-]+\.(html|js)|models\/\w+\.glb)$/.test(path))return route.abort();
    if(missing&&path.endsWith('.glb'))return route.fulfill({status:404});
    return route.fulfill({body:readFileSync('dist/'+path),contentType:path.endsWith('glb')?'model/gltf-binary':path.endsWith('js')?'application/javascript':'text/html'});
  });
  await page.addInitScript(missing=>{
    localStorage.clear();
    let seed=125;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    localStorage.setItem('pocketCity.settings','{"preset":"low"}');
    Date.now=()=>1800000000000;
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>missing?0:raf(t=>{if(!window.pocketCity?.ready||window.loop!==f)f(t);});
  },missing);
  await page.goto('http://game.test/index.html?world=old&visuals='+visuals);
  await page.waitForFunction(missing=>window.visualAssets&&(missing||pocketCity.ready),missing,{timeout:90000,polling:50});
  const result=await page.evaluate(async missing=>{
    await visualAssets.ready;
    const p=player,m=p.man,c=p.myCar;
    if(missing)return [!!m.visual,visualAssets.failures,m.head.layers.mask];
    if(visualAssets.failures.length)throw Error('Unexpected asset failure');
    const trace=[],input={x:0,y:1,run:false,jump:false};
    for(let i=0;i<90;i++){
      input.run=i>35;input.jump=i===12;input.x=i>45?.4:0;
      rigRest(m);walk(1/60,input);posePlayer(m,false);
      trace.push([p.x,p.y,p.z,p.h,p.vy]);
    }
    if(Math.max(...trace.map(t=>t[4]))<=0||p.vy!==0)throw Error('Jump or landing');
    const advance=()=>{
      for(let i=0;i<250&&p.board;i++){boardStep(.04);posePlayer(m,false);}
      if(p.board)throw Error('Boarding timed out');
    };
    pocketCity.goTo(c.obj.position.x-1.6,c.obj.position.z);
    if(!canBoard(c))throw Error('No driving seat');
    boardIn(c);advance();
    if(p.car!==c)throw Error('Entry');
    boardOut();advance();
    if(p.car||m.g.parent!==scene)throw Error('Exit');
    setDayT(.41);saveGame();
    const save=loadGame();
    if(!save||save.v!==1)throw Error('Load');
    const lots=TW_BLD.map(b=>[b.x,b.z,b.w,b.d,b.door,b.shop?.[0]]);
    const solids=Array.from(chunks.values(),ch=>[ch.key,ch.boxes.map(box=>({...box}))]);
    for(const type of Object.keys(CAR_TYPES)){
      for(const geo of carGeo(type,0x334455))
        if(!geo.attributes.position.array.every(Number.isFinite))throw Error('Invalid '+type);
    }
    const cameraStart=[camera.position.x,camera.position.y,camera.position.z];
    for(let i=0;i<2;i++)loop(performance.now()+i*16);
    return {loaded:!!m.visual,data:{trace,lots,solids,save,cameraStart}};
  },missing);
  await page.close();
  return result;
}
try{
  const original=await run('original'),enhanced=await run('all');
  assert.equal(original.loaded,false);
  assert.equal(enhanced.loaded,true);
  assert.deepEqual(enhanced.data,original.data);
  assert.deepEqual(await run('player',true),[false,['traveller'],1]);
  assert.deepEqual(errors,[]);
  console.log('Matched movement, jump, car entry/exit, save, camera start,',original.data.lots.length,'lots and',original.data.solids.length,'chunks. 404 fallback OK.');
}finally{await browser.close();}

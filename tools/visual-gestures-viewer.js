// Verify matched cameras, the saved motion sequence and the offline viewer.
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const base=new URL('../screenshots/fidelity/gestures/',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path+'.json',base)));
const frames=['before','after'].map(prefix=>read(prefix+'/motion'));
assert.equal(frames[0].calls,frames[1].calls);
assert.equal(frames[0].triangles,frames[1].triangles);
const views=['before','after'].map(prefix=>read(prefix+'/report').views);
for(const name of ['zebra','friends','promenade','distance']){
  const [a,b]=views.map(table=>table[name]);
  for(const key of ['time','eye','rotation','fov'])assert.deepEqual(a[key],b[key],name+' '+key);
  console.log(name,...[a,b].map(v=>[v.calls,v.triangles,v.textures,v.times.reduce((sum,n)=>sum+n,0)/v.times.length]));
}
const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('index.html',base).href);
  await page.waitForFunction(()=>Number(document.getElementById('slider').value)>2);
  await page.click('#toggle');
  await page.fill('#slider','46');
  await page.waitForFunction(()=>document.getElementById('count').value==='47 / 100');
  const choices=await page.locator('option').count();
  for(let i=0;i<choices;i++){
    if(i)await page.selectOption('#view',{index:i});
    const sizes=await page.evaluate(async()=>{
      const images=Array.from(document.images);
      await Promise.all(images.map(o=>o.decode()));
      return images.map(o=>[o.naturalWidth,o.naturalHeight]);
    });
    assert.deepEqual(sizes[0],sizes[1]);
    if(!i)await page.screenshot({path:'screenshots/fidelity/gestures/preview.png'});
  }
  await page.evaluate(async()=>{
    for(const pair of [before,after]){
      if(pair.length!==100)throw Error('Incomplete sequence');
      for(const src of pair){const image=new Image();image.src=src;await image.decode();}
    }
  });
  assert.deepEqual(errors,[]);
  console.log('Verified both clips and',choices,'views');
}finally{await browser.close();}

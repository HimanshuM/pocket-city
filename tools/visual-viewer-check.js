// Verify the generated offline gallery and the game's offline entry point.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:1024,height:960}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**',r=>r.abort());
  const dir=new URL('../screenshots/fidelity/',import.meta.url);
  await page.goto(new URL('comparison.html',dir).href);
  assert.equal(await page.locator('option').count(),13);
  for(let i=0;i<13;i++){
    await page.selectOption('#scene',{index:i});
    const sizes=await page.evaluate(async()=>{
      const photos=[...document.querySelectorAll('section img')];
      await Promise.all(photos.map(p=>p.decode()));
      return photos.map(p=>[p.naturalWidth,p.naturalHeight]);
    });
    assert.deepEqual(sizes,[[960,540],[960,540]]);
    if(!i)await page.screenshot({path:'screenshots/fidelity/gallery.png'});
  }
  await page.click('[data-position="0"]');
  assert.equal(await page.inputValue('#split'),'0');
  await page.click('summary');
  await page.click('#play');
  await page.waitForFunction(()=>document.getElementById('time').value==='95');
  await page.evaluate(()=>document.getElementById('pose').decode());
  const refinements=new URL('refinements.html',dir);
  if(existsSync(refinements)){
    await page.goto(refinements.href);
    assert.equal(await page.locator('option').count(),6);
    await page.click('summary');
    await page.fill('#time','48');
    await page.evaluate(()=>Promise.all([...document.querySelectorAll('#poses img')].map(img=>img.decode())));
    await page.screenshot({path:'screenshots/fidelity/refinements.png',fullPage:true});
  }
  await page.goto(new URL('../dist/experiment.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const loaded=await page.evaluate(async()=>{
    await visualAssets.ready;
    return [pocketCity.world,!!player.man.visual,visualAssets.models.size,visualAssets.failures];
  });
  assert.deepEqual(loaded,['new',true,4,[]]);
  assert.deepEqual(errors,[]);
  console.log('Decoded all 26 images, played the motion test, loaded the new world and all four offline models.');
}finally{await browser.close();}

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
  async function checkGallery(name,count){
    await page.goto(new URL(name+'.html',dir).href);
    assert.equal(await page.locator('option').count(),count);
    for(let i=0;i<count;i++){
      await page.selectOption('#scene',{index:i});
      const sizes=await page.evaluate(async()=>{
        const photos=[...document.querySelectorAll('section img')];
        await Promise.all(photos.map(p=>p.decode()));
        return photos.map(p=>[p.naturalWidth,p.naturalHeight]);
      });
      assert.deepEqual(sizes,[[960,540],[960,540]]);
      if(!i&&name!=='refinements')await page.screenshot({path:'screenshots/fidelity/'+(name==='comparison'?'gallery':name)+'.png'});
    }
    await page.click('[data-position="0"]');
    assert.equal(await page.inputValue('#split'),'0');
    console.log(name,'verified',count,'image pairs and slider');
  }
  if(existsSync(new URL('outdoors.html',dir)))await checkGallery('outdoors',9);
  if(existsSync(new URL('interiors.html',dir)))await checkGallery('interiors',9);
  if(existsSync(new URL('environment.html',dir)))await checkGallery('environment',9);
  await checkGallery('comparison',13);
  await page.click('summary');
  await page.click('#play');
  await page.waitForFunction(()=>document.getElementById('time').value==='95');
  await page.evaluate(()=>document.getElementById('pose').decode());
  const refinements=new URL('refinements.html',dir);
  if(existsSync(refinements)){
    await checkGallery('refinements',6);
    await page.selectOption('#scene',{index:0});
    await page.click('[data-position="50"]');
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
  const counts=await page.evaluate(()=>{
    const fern=scene.children.find(m=>m.isInstancedMesh&&m.material.defines?.GR_FERN);
    if(!fern||fern.material.map!==gardenMaterial().map)throw Error('Missing shared fern texture');
    const x=MOUNT.x-MOUNT.fx*211,z=MOUNT.z-MOUNT.fz*211;
    const cx=Math.floor(x/CH),cz=Math.floor(z/CH);
    if(!chunks.has(cx+','+cz))v2Chunk(cx,cz);
    camera.position.set(x,groundY(x,z)+1.65,z);
    return [2,0,1,2].map(level=>{
      OPT.plants=level;
      for(let i=0;i<300;i++){
        updateGrass();
        if(!level||_grNear.every(ch=>ch.gr?.a))break;
      }
      if(!fern.instanceMatrix.array.every(Number.isFinite))throw Error('Invalid fern placement');
      return fern.visible?fern.count:0;
    });
  });
  assert(counts[0]>0&&counts[1]===0&&counts[2]>0&&counts[2]<=counts[0]);
  assert.equal(counts[0],counts[3]);
  console.log('Fern counts on Lush, Plain, Some and Lush again',counts);
  assert.deepEqual(errors,[]);
  console.log('Played the motion test, loaded the new world and all four offline models.');
}finally{await browser.close();}

// Check the castle preview and isolate the animation of a passage torch.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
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
  await page.goto(new URL('../dist/ruins.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const glow=await page.evaluate(async()=>{
    await visualAssets.ready;
    const [u,v]=caL(player.x,player.z);
    if(!ruinsArt||Math.hypot(u,v+34)>1||Math.cos(cam.yaw-caHead(0,1))<.99)
      throw Error('Castle shortcut missed the gate');
    loop(last+1000/60);
    renderFrame();
    const start=canvas.toDataURL();
    // Only the castle clock advances between these two frames.
    const [x,z]=caW(-12,11),[tx,tz]=caW(-24,11);
    pocketCity.goTo(x,z);
    const h=player.y=ugAt(-12,11).y;
    camera.position.set(x,h+1.5,z);
    camera.lookAt(tx,h+.2,tz);
    const gl=renderer.getContext();
    const sample=dt=>{
      updateCastle(dt);
      renderer.setRenderTarget(null);
      renderer.render(scene,camera);
      const pixels=new Uint8Array(120*70*4);
      gl.readPixels(130,70,120,70,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Torch readback failed');
      return pixels;
    };
    const a=sample(0),b=sample(.19);
    return {start,delta:a.reduce((sum,c,i)=>sum+Math.abs(c-b[i]),0)/a.length};
  });
  writeFileSync('screenshots/fidelity/ruins-start.png',Buffer.from(glow.start.split(',')[1],'base64'));
  assert(glow.delta>.03,'Missing torch flicker');
  console.log('Verified castle shortcut and changing torchlight',glow.delta);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

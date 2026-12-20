// Walk from the beach to the marina, then inspect each craft under way.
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
  await page.goto(new URL('../dist/marina.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const shots=await page.evaluate(async()=>{
    await visualAssets.ready;
    if(!marinaArt||Math.abs(cam.yaw-Math.PI/2)>.01)throw Error('Incorrect preview');
    loop(last+1000/60);
    const M=MARINA,p=player,frames={};
    if(!M.built||Math.abs(p.x-M.x0-6)>1||Math.abs(p.z-M.zc)>.1)throw Error('Missed the gate');
    const capture=name=>{renderFrame();frames[name]=canvas.toDataURL();};
    capture('start');
    document.getElementById('go').click();
    for(const mesh of [...M.meshes,...BOATS.flatMap(b=>b.g.children)]){
      const geo=mesh.geometry;
      for(const attr of Object.values(geo.attributes)){
        if(attr.count!==geo.attributes.position.count||!attr.array.every(Number.isFinite))
          throw Error('Invalid boat or pier vertex');
      }
      if(!geo.index.array.every(i=>i<geo.attributes.position.count))throw Error('Invalid marina index');
    }
    cam.yaw=Math.PI/2;
    for(let i=0;i<680&&p.x>M.XW+1.5;i++){
      p.wt=performance.now();
      walk(1/30,{x:0,y:1,run:false,jump:false});
    }
    if(p.x>M.XW+1.6||Math.abs(p.y-M.MY)>.06)throw Error('Walkway blocked '+[p.x,p.y,p.z]);
    setDayT(.41);updateSky(0,focus());
    for(const [kind,dz] of [['speed',-12.4],['row',11.6],['jet',29.5]]){
      const b=BOATS.find(b=>b.kind===kind&&Math.sign(b.z-M.zc)===Math.sign(dz));
      pocketCity.goTo(b.x,M.zc+dz);
      pocketCity.interact();
      if(p.boat!==b)throw Error('Failed to board '+kind);
      const position=b.x,initial=b.oars?.[0].quaternion.clone();
      b.t=.6;
      for(let i=0;i<(kind==='row'?180:60);i++){
        boatStep(1/30,{x:0,y:1});
        updateBoats(1/30);
      }
      if(b.x>position-5||b.aground)throw Error('Stuck in berth');
      if(initial&&initial.angleTo(b.oars[0].quaternion)<.5)throw Error('Oar failed to deploy');
      camera.position.set(b.x+3.5,1.98,b.z-4.7);
      camera.lookAt(b.x,b.y+.59,b.z);
      camera.fov=kind==='speed'?55:44;camera.updateProjectionMatrix();
      updateWater(0,focus());capture(kind);
      b.v=0;boatExit();
    }
    const geo=BOATS[0].g.children[0].geometry;
    camera.position.x=M.XW+300;updateBoats(0);
    if(!(geo.drawRange.count>0&&geo.drawRange.count<geo.index.count))throw Error('No distance reduction');
    camera.position.x=M.XW;updateBoats(0);
    if(geo.drawRange.count<geo.index.count)throw Error('Missing close fittings');
    return frames;
  });
  for(const [name,url] of Object.entries(shots))
    writeFileSync('screenshots/fidelity/marina-'+name+'.png',Buffer.from(url.split(',')[1],'base64'));
  assert.deepEqual(errors,[]);
  console.log('Verified the marina shortcut, pier walk, helm, oars, jet ski and distance switching.');
}finally{await browser.close();}

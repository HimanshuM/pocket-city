// Check the offline start, beam rotation, Fresnel lens and distance cutoffs.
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
  await page.goto(new URL('../dist/beacon.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const glow=await page.evaluate(async()=>{
    await visualAssets.ready;
    if(!beaconArt||Math.hypot(player.x-LIGHT.x+28,player.z-LIGHT.z-3)>.5||Math.sin(cam.yaw)>-.95)
      throw Error('Lighthouse shortcut missed the approach');
    loop(last+1000/60);
    renderFrame();
    const start=canvas.toDataURL(),L=LIGHT;
    if(!L.built||!L.beds.visible||!L.rocks.visible)throw Error('Missing headland');
    // Follow the path using the normal walking controller and collision boxes.
    cam.yaw=0;
    const move=(x,z)=>{
      for(let i=0;i<100;i++){
        const dx=L.x+x-player.x,dz=L.z+z-player.z,d=Math.hypot(dx,dz);
        if(d<.13)return;
        player.wt=performance.now();
        walk(1/30,{x:dx/d,y:-dz/d,run:false,jump:false});
      }
      throw Error('Blocked at '+[x,z,player.x-L.x,player.z-L.z,player.y-L.y0]);
    };
    for(const [x,z] of [[-23,2],[-21,0],[-20,-1.7],[-16,-2.4],[-11,-2.1],[-7,-.2],[-4,0],[-1.5,0]])move(x,z);
    const end=A0+(L.Yw-L.Ys)*Math.PI*2/PITCH;
    for(let a=Math.PI;a<A_GAL;a+=.16)move(1.5*Math.cos(a),1.5*Math.sin(a));
    if(Math.abs(player.y-L.Yw)>.1||A_GAL<end)throw Error('Climb missed the lantern');
    move(3*Math.cos(A_GAL),3*Math.sin(A_GAL));
    if(Math.abs(player.y-L.Yw)>.1)throw Error('Missed the gallery');
    camera.position.set(L.x-1.8,L.Yw+1.5,L.z+.56);
    camera.lookAt(L.x,L.Yw+1.5,L.z);
    setDayT(.41);updateSky(0,focus());updateLight(0);
    if(L.beam.visible||L.optic.value[2])throw Error('Daylight beam');
    setDayT(.89);updateSky(0,focus());
    const gl=renderer.getContext();
    const sample=seconds=>{
      const now=performance.now;
      performance.now=()=>seconds*1000;
      try{updateLight(0);}finally{performance.now=now;}
      if(!L.beam.visible||!L.flare.visible||L.optic.value[2]<.8)throw Error('Missing beam');
      const angle=seconds*Math.PI/6;
      if(Math.abs(wrapA(L.beam.rotation.y-angle))>1e-5||
         Math.abs(L.optic.value[0]-Math.cos(angle))+Math.abs(L.optic.value[1]+Math.sin(angle))>1e-5)
        throw Error('Light and optic out of sync');
      renderer.setRenderTarget(null);
      renderer.render(scene,camera);
      const pixels=new Uint8Array(70*60*4);
      gl.readPixels(205,105,70,60,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Lens readback failed');
      return pixels;
    };
    const first=sample(0),quarter=sample(3),full=sample(12);
    const diff=b=>first.reduce((sum,c,i)=>sum+Math.abs(c-b[i]),0)/first.length;
    camera.position.set(L.x+113,SEA_Y+2.6,L.z-42);
    if(v2Dist(camera.position.x,camera.position.z)>0)throw Error('Expected open water');
    camera.lookAt(L.x,L.y0+6,L.z);
    camera.fov=24;camera.updateProjectionMatrix();
    setDayT(.41);updateSky(0,focus());updateLight(0);renderFrame();
    const shore=canvas.toDataURL();
    camera.position.x=L.x+550;updateLight(0);
    if(L.beds.visible||L.rocks.visible||L.mIn.visible||!L.mOut.visible)throw Error('Wrong distant landmark');
    return {start,shore,change:diff(quarter),repeat:diff(full)};
  });
  writeFileSync('screenshots/fidelity/beacon-start.png',Buffer.from(glow.start.split(',')[1],'base64'));
  writeFileSync('screenshots/fidelity/beacon-shore.png',Buffer.from(glow.shore.split(',')[1],'base64'));
  assert(glow.change>1&&glow.repeat<.05,'Missing or unstable lens animation');
  console.log('Verified approach and 12-second sweep',glow.change,glow.repeat);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

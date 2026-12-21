// Verify the generated offline gallery and the game's offline entry point.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {existsSync,writeFileSync} from 'node:fs';
const launch=()=>chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let browser=await launch();
try{
  const errors=[];
  async function openPage(width,height){
    const page=await browser.newPage({viewport:{width,height}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
    await page.route('https://**',r=>r.abort());
    return page;
  }
  let page=await openPage(1024,960);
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
  if(existsSync(new URL('people.html',dir)))await checkGallery('people',14);
  if(existsSync(new URL('pavement.html',dir)))await checkGallery('pavement',14);
  if(existsSync(new URL('service.html',dir)))await checkGallery('service',16);
  if(existsSync(new URL('homes.html',dir)))await checkGallery('homes',16);
  if(existsSync(new URL('access.html',dir)))await checkGallery('access',17);
  if(existsSync(new URL('resort.html',dir)))await checkGallery('resort',17);
  if(existsSync(new URL('marina.html',dir)))await checkGallery('marina',17);
  if(existsSync(new URL('beacon.html',dir)))await checkGallery('beacon',16);
  if(existsSync(new URL('ruins.html',dir)))await checkGallery('ruins',16);
  if(existsSync(new URL('coast.html',dir)))await checkGallery('coast',16);
  if(existsSync(new URL('ocean.html',dir)))await checkGallery('ocean',13);
  if(existsSync(new URL('light.html',dir)))await checkGallery('light',14);
  if(existsSync(new URL('peak.html',dir)))await checkGallery('peak',9);
  if(existsSync(new URL('hike.html',dir)))await checkGallery('hike',9);
  if(existsSync(new URL('landscape.html',dir)))await checkGallery('landscape',7);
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
  // Release the gallery image cache and GPU process before creating WebGL.
  await browser.close();
  browser=await launch();
  page=await openPage(640,360);
  await page.goto(new URL('../dist/experiment.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const loaded=await page.evaluate(async()=>{
    await visualAssets.ready;
    return [pocketCity.world,!!player.man.visual,visualAssets.models.size,visualAssets.failures];
  });
  assert.deepEqual(loaded,['new',true,7,[]]);
  const turns=await page.evaluate(()=>{
    // Check coverage against actual vertices, independently of the bounds
    // test. A camera turn can cross the boundary of the repeated index strip.
    // Centre on Sunset Cay so there are patches on both sides of due west.
    const F={x:14800,z:-2000},key=Math.floor(F.x/CH)+','+Math.floor(F.z/CH)+',';
    for(let i=0;i<2500&&!terFarKey.startsWith(key);i++)updateFarTerrain(F);
    if(!terFarKey.startsWith(key))throw Error('Incomplete island terrain');
    const mesh=terFar,geo=mesh.geometry,points=geo.attributes.position;
    const {arc,total}=geo.userData,indices=geo.index.array;
    if(!arc?.length||total*2!==indices.length)throw Error('Missing landscape sections');
    for(let i=0;i<total;i++){
      if(indices[i]!==indices[i+total]||indices[i]>=points.count)throw Error('Invalid horizon index');
    }
    let checked=0,wrapped=0,culled=0;
    const eye=camera.clone(),p=eye.position.clone();
    for(const pitch of [0,-.54])for(let j=0;j<16;j++){
      const a=j*Math.PI/8;
      eye.position.set(F.x,pitch?144:4,F.z);
      eye.lookAt(F.x+Math.sin(a),eye.position.y+pitch,F.z+Math.cos(a));
      eye.updateMatrixWorld();
      mesh.onBeforeRender(renderer,scene,eye,geo);
      const {start,count}=geo.drawRange;
      if(start<0||count>total||start+count>indices.length||count%3)throw Error('Invalid draw range');
      if(start+count>total)wrapped++;
      if(count<total)culled++;
      for(const part of arc){
        if((part.begin-start+total)%total<count)continue;
        for(let q=part.begin;q<part.end;q+=3){
          p.fromBufferAttribute(points,indices[q]).applyMatrix4(eye.matrixWorldInverse);
          if(p.z>=0)continue;
          p.applyMatrix4(eye.projectionMatrix);
          if(Math.abs(p.x)<1&&Math.abs(p.y)<1)throw Error('Visible terrain was culled');
        }
      }
      checked++;
    }
    // Draw the same frozen horizon with and without the angular cut.
    // Layer 31 isolates the distant terrain from the moving game objects.
    const gl=renderer.getContext(),width=384,height=216;
    const pixels=new Uint8Array(width*height*4),full=pixels.slice();
    const renderSize=[renderer.domElement.width,renderer.domElement.height];
    const ratio=renderer.getPixelRatio(),shadows=renderer.shadowMap.enabled,target=renderer.getRenderTarget();
    const layers=mesh.layers.mask,draw=mesh.onBeforeRender;
    renderer.shadowMap.enabled=false;
    renderer.setRenderTarget(null);
    renderer.setPixelRatio(1);renderer.setSize(width,height,false);
    mesh.layers.enable(31);eye.layers.set(31);
    eye.aspect=width/height;eye.updateProjectionMatrix();
    eye.position.set(F.x,115,F.z);
    let changes=0;
    try{
      for(const dir of [-1,1]){
        eye.lookAt(F.x+dir,114.8,F.z);
        mesh.onBeforeRender=draw;
        renderer.render(scene,eye);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        mesh.onBeforeRender=()=>geo.setDrawRange(0,total);
        renderer.render(scene,eye);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,full);
        if(!full.some((v,i)=>v!==full[i%4]))throw Error('Empty horizon pass in direction '+dir);
        for(let i=0;i<pixels.length;i++)if(pixels[i]!==full[i])changes++;
      }
      if(changes)throw Error('Offscreen culling changed '+changes+' visible channels');
    }finally{
      mesh.layers.mask=layers;mesh.onBeforeRender=draw;
      renderer.shadowMap.enabled=shadows;
      renderer.setPixelRatio(ratio);renderer.setSize(renderSize[0]/ratio,renderSize[1]/ratio,false);
      renderer.setRenderTarget(target);
      mesh.onBeforeRender(renderer,scene,camera,geo);
    }
    const tile=[...chunks.values()].find(ch=>ch.fittings?.length);
    if(!tile)throw Error('No town fittings at spawn');
    const t=tile.grp.position;
    for(const [preset,reach] of [['low',54],['medium',100],['high',152]]){
      for(const gap of [0,reach+1,reach-1]){
        showFittings([tile],{x:t.x+HALF+gap,z:t.z},preset);
        for(const [m,limit] of tile.fittings){
          if(m.geometry.drawRange.count!==(gap>reach?limit:Infinity))throw Error('Incorrect fitting distance');
          if(m.visible!==(gap<=reach||limit>0))throw Error('Incorrect fitting visibility');
        }
      }
    }
    showFittings(chunks,camera.position,OPT.preset);
    return {checked,wrapped,culled,changes};
  });
  assert(turns.checked===32&&turns.wrapped>0&&turns.culled>0,JSON.stringify(turns));
  console.log('Verified horizon coverage and three detail ranges',turns);
  const counts=await page.evaluate(()=>{
    const fern=scene.children.find(m=>m.isInstancedMesh&&m.material.defines?.GR_FERN);
    if(!fern||fern.material.map!==sprayTexture())throw Error('Missing shared fern texture');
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
      if(level){
        const styles=new Set(fern.geometry.attributes.frond.array.slice(0,fern.count));
        if(styles.size!==4||[...styles].some(v=>![0,1,2,3].includes(v)))throw Error('Missing leaf variants');
      }
      return fern.visible?fern.count:0;
    });
  });
  assert(counts[0]>0&&counts[1]===0&&counts[2]>0&&counts[2]<=counts[0]);
  assert.equal(counts[0],counts[3]);
  console.log('Fern counts on Lush, Plain, Some and Lush again',counts);
  await page.goto(new URL('../dist/trail.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const trail=await page.evaluate(async()=>{
    await visualAssets.ready;
    const D=TRAIL.pad;
    if(!terrainArt||!NEW_WORLD||Math.hypot(player.x-D.x,player.z-D.z)>4)
      throw Error('Trail shortcut missed the car park');
    if(-Math.sin(cam.yaw)*D.nx-Math.cos(cam.yaw)*D.nz<.99)
      throw Error('Camera faces away from the trail');
    const scans=Object.values(groundScans());
    if(scans.length!==3||!scans.every(t=>t.value.image?.naturalWidth===768))
      throw Error('Missing ground textures');
    renderFrame();
    return canvas.toDataURL();
  });
  writeFileSync('screenshots/fidelity/trail-start.png',Buffer.from(trail.split(',')[1],'base64'));
  console.log('Verified the trail shortcut and all three local ground textures.');
  await page.setViewportSize({width:480,height:270});
  await page.evaluate(()=>{
    const gl=renderer.getContext(),u=blurMat.uniforms;
    if(!lightingArt||!renderer.capabilities.isWebGL2)throw Error('Expected experimental WebGL 2 lighting');
    function frame(preset,time,overrides={}){
      Object.assign(OPT,PRESETS[preset],{preset},overrides);
      applyRender();setDayT(time);updateSky(0,focus());updateWeather(0);updateClouds(.05);
      renderFrame();
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error on '+preset);
      if(!OPT.film)return;
      const depth=u.sceneZ.value;
      if(depth!==blurRT.depthTexture||depth.image.width!==canvas.width||depth.image.height!==canvas.height)
        throw Error('Scene depth did not follow the resized drawing buffer');
      const light=u.airLight.value;
      if(!light.toArray().every(Number.isFinite)||light.w!==Number(OPT.shadows>0))
        throw Error('Invalid outdoor lighting or shadow setting');
      return light.z;
    }
    setRain(false);setFog(false);
    frame('low',.89);
    frame('high',.712);
    frame('medium',.763,{film:false});
    frame('medium',.41,{shadows:0});
    setFog(true);
    for(let i=0;i<300;i++)updateWeather(.1);
    if(frame('medium',.41)!==0)throw Error('Full fog should suppress clear-air haze');
    setFog(false);
    for(let i=0;i<300;i++)updateWeather(.1);
    if(frame('medium',.41)<.99)throw Error('Clear daylight did not return');
  });
  console.log('Verified depth after resize, all three presets, Film look, Shadows and fog transitions.');
  const sea=await page.evaluate(()=>{
    if(!oceanArt)throw Error('Ocean shaders disabled');
    const {shelfTex,shelfRect,swellTex}=nwfSeaMat.uniforms;
    const {data,width,height}=shelfTex.value.image,rect=shelfRect.value;
    const step=1/(rect.z*width);
    for(const {seg} of V2_ISLES)for(const [x,z] of seg){
      const i=Math.floor((x-rect.x)/step),j=Math.floor((z-rect.y)/step);
      if(!(data[j*width+i]*160/255<step))throw Error('Missing shelf on a shoreline');
    }
    if(!swellTex.value.generateMipmaps)throw Error('Waves lack distance filtering');
    let crossings=0;
    for(const patch of NWF.patches.values()){
      if(!patch)continue;
      for(const i of patch.i){
        const y=patch.p[3*i+1];
        if(!Number.isFinite(y)||!(patch.cd[i]>=0))throw Error('Invalid coastal face');
        if(patch.cd[i]===0){
          if(Math.abs(y-SEA_Y)>.001)throw Error('Floating coastal edge');
          crossings++;
        }
      }
    }
    if(!crossings)throw Error('No coastal geometry tested');
    // Isolate the actual sea on the south side of Sunset Cay. Freeze
    // everything except the shared wave clock, including reflection maps.
    const gl=renderer.getContext(),eye=camera.clone(),mask=water.layers.mask;
    const pos=water.position.clone(),time=WATER_U.wT.value;
    const target=renderer.getRenderTarget();
    const sample=t=>{
      WATER_U.wT.value=t;
      renderer.render(scene,eye);
      const rgb=new Uint8Array(128*80*4);
      gl.readPixels(176,95,128,80,gl.RGBA,gl.UNSIGNED_BYTE,rgb);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Sea readback failed');
      return rgb;
    };
    const delta=(a,b)=>a.reduce((sum,x,i)=>sum+Math.abs(x-b[i]),0)/(128*80*3);
    try{
      renderer.setRenderTarget(null);
      water.layers.set(30);eye.layers.set(30);
      water.position.set(14240,SEA_Y,-800);
      eye.position.set(14240,53,-800);eye.lookAt(14240,SEA_Y,-710);
      const a=sample(0),moving=delta(a,sample(.7)),wrap=delta(a,sample(20*Math.PI));
      if(moving<1||wrap>.1)throw Error('Unexpected wave motion '+JSON.stringify({moving,wrap}));
      return {width,height,crossings,moving,wrap};
    }finally{
      water.layers.mask=mask;water.position.copy(pos);
      WATER_U.wT.value=time;renderer.setRenderTarget(target);
    }
  });
  console.log('Verified all four island shelves, coastal vertices and wave animation',sea);
  assert.deepEqual(errors,[]);
  console.log('Played the motion test, loaded the new world and all seven offline models.');
}finally{await browser.close();}

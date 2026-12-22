// Exercise the actual rig and animation code without paying for terrain generation or a busy street.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const path='screenshots/fidelity/motion';
mkdirSync(path,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:512,height:500}});
  page.on('pageerror',e=>console.error(e));
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,500));});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto(new URL('../dist/index.html?visuals=all',import.meta.url).href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  const {frames,motion,minHeight}=await page.evaluate(async()=>{
    await visualAssets.ready;
    const m=player.man;
    if(!m.visual||visualAssets.failures.length)throw Error('Character load failed');
    const bones=m.visual.bones;
    for(const side of ['L','R']){
      if(bones['arm'+side].parent!==bones['clavicle'+side])throw Error('Missing clavicle');
      for(const finger of ['index','middle','ring','little']){
        const tip=bones[finger+'Tip'+side];
        if(tip.parent!==bones[finger+'Bend'+side]||tip.parent.parent!==bones[finger+side]||
           tip.parent.parent.parent!==bones['wrist'+side])throw Error('Invalid finger chain');
      }
    }
    const shoes=[];
    m.visual.root.traverse(o=>{
      if(o.material?.name!=='shoes')return;
      const {position,skinWeight}=o.geometry.attributes;
      if(!skinWeight.normalized)throw Error('Expected packed weights');
      for(let i=0;i<position.count;i++){
        if(position.getY(i)>.015)continue;
        const x=position.getX(i),ankle=x<0?bones.ankleL:bones.ankleR;
        shoes.push([ankle,x-Math.sign(x)*.1,position.getY(i)-.079,position.getZ(i)]);
      }
    });
    if(!shoes.length)throw Error('No shoe sole vertices');
    let minHeight=Infinity,relaxed;
    camera.layers.set(6);
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-3,5,-4);hemi.intensity=1.05;sun.intensity=1.18;
    m.visual.root.traverse(o=>o.layers.set(6));
    renderer.shadowMap.enabled=false;
    renderer.setClearColor(0x89949d);
    camera.fov=35;camera.updateProjectionMatrix();
    const shots=[],motion=[];
    const canvas2=document.createElement('canvas');
    canvas2.width=1536;canvas2.height=1000;
    const ctx=canvas2.getContext('2d');
    for(let i=0;i<96;i++){
      m.g.position.set(0,0,0);
      rigRest(m);
      if(i>=55&&i<75)m.air=5-(i-55)*.55;
      if(i===95)sitPose(m);
      else animPerson(m,i===0||i>=55?0:i<28?2.4:5.5,1/30);
      posePlayer(m,false);
      const test=[0,10,19,32,40,48,59,66,74,76,85,95].indexOf(i);
      camera.position.set(2.75,1.25,-2.05);camera.lookAt(0,.88,0);
      renderer.render(scene,camera);
      if(m.visual.root.position.length()!==0)throw Error('root motion');
      if(!i)relaxed=bones.middleBendL.rotation.z;
      if(i===48&&bones.middleBendL.rotation.z-relaxed<.35)throw Error('No running grip');
      if(i<55)for(const [ankle,x,y,z] of shoes){
        const a=ankle.matrixWorld.elements;
        minHeight=Math.min(minHeight,a[1]*x+a[5]*y+a[9]*z+a[13]);
      }
      motion.push(canvas.toDataURL('image/webp',.9));
      if(test<0)continue;
      camera.position.set(...(i===0?[1.3,1.25,-3.2]:i===19?[-1,1.6,3.3]:[3.25,1,-1]));
      camera.lookAt(0,.88,0);
      renderer.render(scene,camera);
      ctx.drawImage(canvas,test%3*512,Math.floor(test%6/3)*500,512,500);
      if(test%6===5)shots.push(canvas2.toDataURL());
    }
    if(!Number.isFinite(minHeight)||minHeight<-.012||minHeight>.005)throw Error('Sole height '+minHeight);
    // A planar slope should tilt both planted boots without changing the
    // simulation root. Repeating the same frame must not accumulate the tilt.
    standPose(m);m.g.position.set(0,0,0);m.striding=true;m.airK=0;
    const sample=ground=>{
      posePlayer(m,false);
      poseContacts(scene,{man:m,y:0},ground);
      return [bones.ankleL.rotation.x,bones.ankleR.rotation.z,bones.legR.position.y];
    };
    const ramp=(x,z)=>x*.08-z*.12;
    const a=sample(ramp),b=sample(ramp);
    if(a[0]<.11||a[1]<.07||a[2]<.846||m.g.position.length()||a.some((v,i)=>v!==b[i]))throw Error('Slope correction');
    const kerb=sample(x=>x>.15?.16:0);
    if(kerb[1]!==0||kerb[2]!==.84)throw Error('Step treated as slope');
    const split=x=>x<0?-.15:0;
    sample(split);
    const height=a=>a.getWorldPosition(m.g.position.clone()).y-.079;
    if(Math.abs(height(bones.ankleL)+.15)>.002||Math.abs(height(bones.ankleR))>.002||
        bones.kneeR.rotation.x>-.5||m.g.position.length())throw Error('Kerb support');
    sample(x=>x<0?-2:0);
    if(bones.hips.position.y||bones.legL.position.y!==.84)throw Error('Reached over ledge');
    posePlayer(m,true);
    if(m.visual.head.some(o=>o.visible))throw Error('First-person head');
    m.g.visible=false;
    const C=makeCrowd(3);
    const list=[2,1,3].map((shirt,i)=>{
      const man=makePed(shirt,0,0,0);man.g.position.set(i-1,0,0);standPose(man);return {man};
    });
    camera.position.set(0,1,-5);camera.lookAt(0,1,0);
    drawCrowd(C,list);
    poseCrowds(scene,camera,'medium');
    scene.traverse(o=>{if(o.isSkinnedMesh)o.layers.set(6);});
    renderer.render(scene,camera);
    shots.push(canvas.toDataURL());
    // A crowd whose poses are unchanged still needs its original slots restored
    // when the camera turns away, then masked again on the return trip.
    const torso=C.torso.instanceMatrix.array;
    const visible=()=>list.filter((_,i)=>torso[i*16+15]===1&&torso[i*16]!==0).length;
    if(visible()!==0)throw Error('Three nearby adults expected');
    camera.lookAt(0,1,-10);poseCrowds(scene,camera,'medium');
    if(visible()!==3)throw Error('Crowd slots were not restored');
    camera.lookAt(0,1,0);poseCrowds(scene,camera,'low');
    if(visible()!==2)throw Error('Low must select a single adult');
    return {frames:shots,motion,minHeight};
  });
  console.log('Minimum sole height on the level gait test',minHeight.toFixed(4),'m');
  writeFileSync(path+'/clip.json',JSON.stringify(motion));
  frames.forEach((s,i)=>writeFileSync(path+'/poses'+i+'.png',Buffer.from(s.split(',')[1],'base64')));
}finally{await browser.close();}

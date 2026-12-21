// Compare the same actors, walking speed, clock and camera in two offline builds.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
const before=!!process.env.PREVIOUS_URL,pass=before?'before':'after';
const dir='screenshots/fidelity/gestures/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:736,height:416}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
  const url=new URL(process.env.PREVIOUS_URL||new URL('../dist/index.html',import.meta.url));
  url.search='?world=new&visuals=all';
  await page.goto(url.href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  const {frames,shots,...report}=await page.evaluate(async before=>{
    await visualAssets.ready;
    const check=(v,label)=>{if(!v)throw Error(label);};
    check(!visualAssets.failures.length,'Asset load');
    const cast=keys=>keys.map(key=>{
      const man=makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],key);
      standPose(man);
      return {man};
    });
    const C=makeCrowd(4),people=cast([3,6,17,10]),shots={},frames=[];
    camera.layers.set(6);
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0xa5b5bd);
    const render=(list,spread,height,fov)=>{
      list.forEach(({man:m},i)=>{
        m.g.position.set((i-(list.length-1)/2)*spread,0,0);
        m.g.rotation.y=.25;
      });
      camera.position.set(0,height,-5);
      camera.lookAt(0,height,0);camera.fov=fov;camera.updateProjectionMatrix();
      drawCrowd(C,list);
      poseCrowds(scene,camera,'high');
      const bodies=[];
      scene.traverseVisible(o=>{
        if(o.isSkinnedMesh&&!player.man.visual.root.getObjectById(o.id)){
          o.layers.set(6);
          if(o.material.name==='face')bodies.push(o);
        }
      });
      check(bodies.length===list.length,'Visible actors');
      renderer.render(scene,camera);
      return bodies;
    };
    const close=cast([9,3,15]);
    for(const {man} of close)man.g.scale.setScalar(1/citizenLook(man).scale.y);
    const faces=render(close,.32,1.67,6.8);
    shots.faces=canvas.toDataURL();
    let maxBlink=0,minSole=Infinity,maxDrift=0,contacts=0;
    if(!before){
      check(new Set(faces.map(o=>o.geometry)).size===1,'Duplicated face geometry');
      check(new Set(faces.map(o=>o.morphTargetInfluences[0])).size===3,'Identical jaws');
    }
    const times=[];
    let calls,triangles;
    const previous=new Map();
    for(let i=0;i<100;i++){
      const walk=i>=26&&i<80;
      if(!before)stepStreetClock(1/24);
      for(const {man:m} of people){
        if(walk)animPerson(m,1.42,1/24);
        else standPose(m);
      }
      const t=performance.now();
      const bodies=render(people,.86,.96,24);
      const frame=canvas.toDataURL('image/webp',.9);
      times.push(performance.now()-t);
      frames.push(frame);
      if(i===10){
        shots.rest=canvas.toDataURL();
        ({calls,triangles}=renderer.info.render);
      }
      if(i===46)shots.step=canvas.toDataURL();
      if(before)continue;
      for(const o of bodies){
        const blink=o.morphTargetInfluences[3];
        if(blink>maxBlink){maxBlink=blink;if(blink>.98)shots.blink=canvas.toDataURL();}
        const ankle=o.skeleton.bones.filter(b=>b.name.startsWith('ankle'));
        check(ankle.length===2,'Ankles');
        for(const a of ankle){
          const v=a.matrixWorld.elements;
          const scale=Math.hypot(v[4],v[5],v[6]);
          const height=v[13]-.079*scale;
          minSole=Math.min(minSole,height);
          if(i>=35&&i<80){
            const z=-Math.sin(.25)*v[12]-Math.cos(.25)*v[14];
            // A toe just leaving the pavement can still be millimetres above
            // it. Compare only consecutive frames of the same support phase.
            const m=people[Math.round(v[12]/.86+1.5)].man;
            const {motion,scale:size}=m.appearance;
            const step=m.metres/(motion.step*size.y*size.z);
            const support=(motion.phase+step+(a.name==='ankleL'?0:1))%2<1;
            const last=previous.get(a);
            if(support&&last?.support){
              check(height<.005,'Planted foot lifted '+height);
              contacts++;
              maxDrift=Math.max(maxDrift,Math.abs(last.z-z-1.42/24));
            }
            previous.set(a,{z,support});
          }
        }
      }
      check(people.every(({man:m})=>m.g.position.y===0&&m.g.position.z===0),'Root movement');
    }
    if(!before){
      check(contacts>120&&maxDrift<.001,'Planted foot drift '+maxDrift+' over '+contacts+' frames');
      check(maxBlink>.98,'No complete blink');
      check(minSole>-.012,'Ankle below floor '+minSole);
      check(people.every(({man:m})=>m.streetPose.weight===0),'Did not settle');
    }
    return {frames,shots,calls,triangles,times,...before?{}:{maxBlink,minSole,maxDrift,contacts}};
  },before);
  assert.deepEqual(errors,[]);
  console.log(pass,{...report,times:report.times.length});
  for(const [key,value] of Object.entries(shots))
    writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  writeFileSync(dir+pass+'/motion.json',JSON.stringify(report,null,2));
  writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  if(!before)writeFileSync(dir+'index.html',readFileSync('tools/visual-gestures.html'));
}finally{await browser.close();}

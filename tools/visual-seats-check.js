// Offline close-ups and contact measurements. PREVIOUS_URL selects a baseline build.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const dir='screenshots/fidelity/seats/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:800,height:450}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
  const url=new URL(previous||new URL('../dist/index.html',import.meta.url));
  url.search='?world=new&visuals=all';
  const start=Date.now();
  await page.goto(url.href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  await page.evaluate(()=>visualAssets.ready.then(()=>true));
  const readyMs=Date.now()-start;
  const {shots,...stats}=await page.evaluate(async short=>{
    const shots={},views={},contacts={},vehicles={},m=player.man;
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    check(!visualAssets.failures.length,'Missing rig');
    camera.layers.set(6);camera.near=.08;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x98b2c0);
    renderer.info.autoReset=false;
    const gl=renderer.getContext(),pixel=new Uint8Array(4);
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    function frame(eye,aim,fov){
      camera.position.set(...eye);camera.lookAt(...aim);camera.fov=fov;camera.updateProjectionMatrix();
    }
    function capture(key,eye,aim,fov){
      frame(eye,aim,fov);
      renderer.info.reset();
      renderer.render(scene,camera);
      check(gl.getError()===gl.NO_ERROR,'WebGL '+key);
      shots[key]=canvas.toDataURL();
      const {calls,triangles}=renderer.info.render;
      views[key]={calls,triangles,textures:renderer.info.memory.textures};
    }
    function shadows(){
      poseContacts(scene,player,()=>0);
      scene.traverse(o=>{if(o.geometry?.attributes?.strength)show(o);});
    }
    function measure(key,root,frame,floor){
      root.updateWorldMatrix(true,true);
      const inverse=frame.matrixWorld.clone().invert();
      const bone=name=>root.getObjectByName(name);
      const at=(name,y=0,z=0)=>bone(name).localToWorld(m.g.position.clone().set(0,y,z)).applyMatrix4(inverse).toArray();
      contacts[key]={floor,hip:at('legL'),knee:at('kneeL'),soles:['L','R'].map(s=>[
        at('ankle'+s,-.079,.065),at('ankle'+s,-.079,-.16)])};
    }
    for(const type of Object.keys(CAR_TYPES)){
      if(type==='bus')continue;
      const c=makeCar(0x305778,type),bike=c.T.bike;
      if(!bike)carGeo(type,c.col,false,false,'e');
      if(!bike&&!c.T._drv){c.obj.visible=false;continue;}
      player.car=c;
      if(bike)rideOn(c);else carDriveOn(c);
      carLod(c,1);posePlayer(m,false,c);c.obj.traverse(show);
      const r=bike?c.T.ride:c.T._drv.ride;
      vehicles[type]=[r.hy,r.hz,...r.foot,...m.g.position.toArray()];
      measure(type,m.visual.root,c.rig,c.T._drv?.seat?.floor);
      if(!bike)contacts[type].seatZ=c.T._drv.seat.hz;
      const body=c.rig.children[0].geometry;
      contacts[type].bytes=[...Object.values(body.attributes),body.index].reduce((n,a)=>n+(a?.array.byteLength||0),0);
      if(!bike){
        const wheel=m.visual.wheel;
        let gap=0;
        for(const angle of [-1,1,0]){
          c.steer=angle;posePlayer(m,false,c);c.obj.updateMatrixWorld(true);
          for(const s of [-1,1]){
            const wrist=m.visual.bones[s===-1?'wristL':'wristR'];
            const palm=wrist.localToWorld(m.g.position.clone().set(-s*.05,-.114,-.006));
            const target=wheel.localToWorld(m.g.position.clone().set(s*.166,0,0));
            gap=Math.max(gap,palm.distanceTo(target));
          }
        }
        contacts[type].wheelGap=gap;
      }
      if(type==='roadster'){
        capture('driver',[.74,1.57,-.27],[-.37,1.08,.17],57);
        capture('footwell',[-.1,1.28,.36],[-.365,.59,-.17],43);
      }
      if(type==='sedan')capture('sedan',[.38,1.25,.06],[-.37,.82,-.16],64);
      if(bike)capture(type,[1.78,1.04,-.74],[0,.78,.02],47);
      if(bike)rideOff(c);else carDriveOff(c);
      c.obj.visible=false;player.car=null;
    }
    const fixture=boxes=>{
      const o=crowdPart(boxes,1);o.count=1;o.setMatrixAt(0,m.g.matrix.clone().identity());show(o);return o;
    };
    fixture(B=>B.box(0,-.06,0,20,.06,20,0x787672));
    function chair(B,x,h){
      B.box(x,h-.085,0,.52,.085,.46,0x236661);
      B.box(x,h-.055,.215,.52,.49,.065,0x265953);
      for(const s of [-1,1])for(const t of [-1,1])B.box(x+s*.205,0,t*.18,.048,h-.08,.048,0x664833);
    }
    player.x=player.y=0;player.z=-.68;
    m.g.visible=true;m.g.traverse(show);
    const times=[];
    for(const [key,h] of [['chair',.45],['low',.35],['bench',.47],['lounge',.34]]){
      const k={ox:0,oz:0};
      const seatMesh=fixture(B=>{
        if(key==='lounge'){
          daybed(B,0,.34,.2,1,0x236661);
          seat(k,-.15,0,.15,0,.34,0,-1);
          k.seats[0].lounge={back:.2};
        }else if(key==='bench'){
          k.P=B;bench(k,0,0,true);
          for(let i=1;i<B.p.length;i+=3)B.p[i]-=.2;
          k.seats[0].y-=.2;
        }else{
          chair(B,0,h);seat(k,-.2,0,.2,0,h,0,-1);
        }
      });
      sitDown(seatNear(0,-.68,0,k.seats));
      sitStep(0,{x:0,y:0});
      stepStreetClock(2); // Inspect the settled pose after a cut.
      posePlayer(m,false,null,player.sit);
      check(!m.visual.wheel.visible,'Wheel after exit');
      shadows();
      measure(key,m.visual.root,scene,0);
      capture(key,[2.12,1.05,-1.44],[0,.7,-.12],43);
      if(key==='chair'){
        capture('lap',[.56,1.35,-1.26],[0,.626,-.24],30);
        for(let i=-8;i<(short?0:100);i++){
          const t=performance.now();
          posePlayer(m,false,null,player.sit);poseContacts(scene,player,()=>0);renderer.render(scene,camera);
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          if(i>=0)times.push(performance.now()-t);
        }
      }
      sitStep(0,{x:1,y:0});stepStreetClock(2);posePlayer(m,false,null,player.sit);
      check(!player.sit&&!m.visual.bones.hips.position.length(),'Pose after standing');
      seatMesh.visible=false;
    }
    m.g.visible=false;
    const crowd=makeCrowd(3);
    for(const part of Object.values(crowd))part.layers.set(6);
    fixture(B=>{for(const x of [-.88,0,.88])chair(B,x,.45);});
    for(let j=0;j<2;j++){
      const list=Array.from({length:3},(_,i)=>{
        const man=makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],3*j+i);
        sitPose(man,.45);man.g.position.set((i-1)*.88,.45-.74,0);
        return {man};
      });
      frame([1.12,1.12,-3.62],[0,.7,-.16],33);
      drawCrowd(crowd,list);poseCrowds(scene,camera,'high');
      shadows();
      let n=0;
      scene.traverseVisible(o=>{
        if(o.isSkinnedMesh)show(o);
        if(o.isBone&&o.name==='hips')measure('guest'+j+n++,o,scene,0);
      });
      check(n===3,'Detailed guests');
      capture('guests'+j,[1.12,1.12,-3.62],[0,.7,-.16],33);
    }
    return {shots,views,vehicles,contacts,times};
  },!!process.env.QUICK);
  assert.deepEqual(errors,[]);
  for(const [key,value] of Object.entries(shots))
    writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  writeFileSync(dir+pass+'/report.json',JSON.stringify({...stats,readyMs},null,2));
  console.log(pass,stats.views);
  if(!previous&&!process.env.QUICK){
    const old=JSON.parse(readFileSync(dir+'before/report.json','utf8'));
    assert.deepEqual(stats.vehicles,old.vehicles);
    assert.equal(Object.keys(stats.vehicles).length,14);
    const levels={scooter:.32,motorbike:.42,cruiser:.41};
    for(const [key,{floor,soles,wheelGap,seatZ}] of Object.entries(stats.contacts)){
      if(wheelGap!=null)assert(wheelGap<.002,key+' steering contact');
      soles.forEach(([heel,toe],i)=>{
        if(wheelGap!=null){
          const z=seatZ-(i?.495:.46),a=i?.77:.61;
          assert(Math.hypot(heel[1]-floor,heel[2]-z)<.002,key+' heel');
          assert(Math.abs((toe[1]-floor)*Math.cos(a)+(toe[2]-z)*Math.sin(a))<.002,key+' pad');
        }else if(key==='lounge'){
          assert(Math.abs(heel[1]-.346)<.003,'Mattress');
        }else{
          const h=levels[key]??0;
          assert(Math.abs(heel[1]-h)<.002&&Math.abs(toe[1]-h)<.002,key+' sole');
        }
      });
    }
    for(const [key,v] of Object.entries(stats.views)){
      const prev=old.views[key];
      assert.equal(v.textures,prev.textures);
      assert(v.calls<=prev.calls+1&&v.triangles<=prev.triangles+350,'Render budget for '+key);
    }
    const labels={chair:'Café chair',lap:'Hands on thighs',low:'Low seat',bench:'Park bench',lounge:'Sun lounger',
      guests0:'Seated guests · 1',guests1:'Seated guests · 2',driver:'Roadster',footwell:'Pedals',sedan:'Sedan',
      scooter:'Scooter',motorbike:'Motorbike',cruiser:'Cruiser'};
    const options=Object.entries(labels).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8').split('<footer')[0]
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Taking a seat')
      .replace('Street life','Taking a seat').replace('Sunset Cay','Character study')
      .replaceAll('pedestrian rendering','seated pose')+`
<footer><button id="prev">← Previous</button><output id="count"></output><button id="next">Next →</button></footer>
<p>Both builds use the same camera and lighting. These close-ups isolate the characters, seats and vehicles from the world.</p>
</main>
<script>
const view=document.getElementById('view');
function display(){
  document.getElementById('old').src='before/'+view.value+'.png';
  document.getElementById('fresh').src='after/'+view.value+'.png';
  document.getElementById('count').textContent=(view.selectedIndex+1)+' / '+view.length;
}
function step(d){
  view.selectedIndex=(view.selectedIndex+view.length+d)%view.length;
  display();
}
view.onchange=display;
document.getElementById('prev').onclick=()=>step(-1);
document.getElementById('next').onclick=()=>step(1);
display();
</script></html>`;
    writeFileSync(dir+'index.html',html);
    const viewer=await browser.newPage({viewport:{width:1280,height:650}});
    viewer.on('pageerror',e=>errors.push(e.message));
    await viewer.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    for(const k of Object.keys(labels)){
      assert.equal(await viewer.inputValue('#view'),k);
      await viewer.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
      if(k==='chair')await viewer.screenshot({path:dir+'preview.png',fullPage:true});
      await viewer.click('#next');
    }
    assert.equal(await viewer.inputValue('#view'),'chair');
    await viewer.click('#prev');
    assert.equal(await viewer.inputValue('#view'),'cruiser');
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

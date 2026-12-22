// Render and exercise the same skeleton slots without running a town simulation.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:1152,height:480}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
  await page.goto(new URL('../dist/index.html?world=new&visuals=all',import.meta.url).href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  const {shots,...stats}=await page.evaluate(async()=>{
    await visualAssets.ready;
    if(visualAssets.failures.length||visualAssets.models.size!==7)throw Error('Missing model');
    const check=(v,label)=>{if(!v)throw Error(label);};
    const actor=key=>{
      const man=makePed(SHIRTS[1],PANTS[1],SKINS[2],HAIRS[0],key);
      standPose(man);
      return {man};
    };
    const sample=Array.from({length:600},(_,i)=>citizenLook(actor(i).man));
    const counts=styles.map((_,i)=>sample.filter(a=>a.variant===i).length);
    const variety=[0,1,2,3].map(i=>new Set(sample.map(a=>a.col[i].getHex())).size);
    check(counts.every(n=>n===100)&&variety.every((n,i)=>n>=[16,8,24,12][i]),'Appearance diversity');
    const town=Array(styles.length).fill(0);
    for(let i=0;i<TF_DAY;i++){
      const {man}=tfNew(0,0,0,0,null);
      const look=citizenLook(man);
      town[look.variant]++;
      man.col[0].setHex(SHIRTS[0]);
      check(look.variant===citizenLook(man).variant,'Shirt controls the face');
    }
    check(town.every(n=>n>0),'Missing model in town');
    tfClear();
    const list=[11,6,4,3,2,7].map(actor),C=makeCrowd(6);
    for(const [i,{man:m}] of list.entries()){
      m.g.position.set((i-2.5)*.82,0,0);
      m.g.rotation.y=(i-2.5)*.08;
    }
    camera.layers.set(6);
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-3,5,-4);hemi.intensity=1.1;sun.intensity=1.18;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x9caeb7);
    camera.position.set(0,1.21,-5);camera.lookAt(0,1,0);
    camera.fov=25;camera.updateProjectionMatrix();
    const shots=[],draw=quality=>{
      poseCrowds(scene,camera,quality);
      scene.traverse(o=>{if(o.isSkinnedMesh&&!player.man.visual.root.getObjectById(o.id))o.layers.set(6);});
      renderer.render(scene,camera);
    };
    const active=()=>{
      const parts=[];
      scene.traverseVisible(o=>{if(o.material?.name==='outfit'&&o.layers.test(camera.layers))parts.push(o);});
      return parts;
    };
    drawCrowd(C,list);
    const slots=C.hair.instanceMatrix.array.slice();
    const keys=list.map(p=>p.man.appearance);
    draw('high');check(active().length===6,'High budget');
    shots.push(canvas.toDataURL());
    for(let i=0;i<24;i++){
      for(const {man:m} of list)animPerson(m,1.48,1/30);
      drawCrowd(C,list);draw('high');
      if(i===11)shots.push(canvas.toDataURL());
    }
    for(const {man:m} of list)standPose(m);
    drawCrowd(C,list);draw('medium');check(active().length===3,'Medium budget');
    draw('low');check(active().length===1,'Low budget');
    camera.lookAt(0,1,-10);draw('high');
    check(!active().length,'Camera turn');
    check(slots.every((v,i)=>Math.abs(v-C.hair.instanceMatrix.array[i])<.0001),'Hair slots not restored');
    camera.lookAt(0,1,0);draw('high');
    check(keys.every((key,i)=>key===list[i].man.appearance),'Appearance changed');
    const single=actor(6);
    function replace(cast){
      cast.forEach(({man:m},i)=>m.g.position.set(i*.8,0,0));
      drawCrowd(C,cast);draw('high');
    }
    replace([single]);
    const original=canvas.toDataURL(),second=actor(42);
    replace([second]);check(canvas.toDataURL()!==original,'Pooled outfit unchanged');
    replace([single,second]);
    const [a,b]=active();
    check(a.geometry===b.geometry&&a.material!==b.material,'Shared colours or unshared geometry');
    const guard=actor(0);
    guard.man.beachKit={variant:0,cap:true,stripe:true};
    replace([guard]);replace([single]);
    check(canvas.toDataURL()===original,'Beach material leaked into street');
    const tourist=actor(11);
    animPerson(tourist.man,0,1/30);
    tourist.man.armR.rotation.x=2.3;
    replace([tourist]);
    check(!tourist.man.streetPose,'Overrode pointing gesture');
    sitPose(tourist.man);replace([tourist]);
    check(!tourist.man.streetPose,'Overrode seat pose');
    standPose(tourist.man);replace([tourist]);
    check(tourist.man.streetPose,'Did not resume standing');
    const pitch=tourist.man.streetPose.pitch;
    draw('high');
    check(tourist.man.streetPose.pitch===pitch,'Render advanced the pose');
    stepStreetClock(.5);replace([tourist]);
    check(tourist.man.streetPose.pitch!==pitch,'Stationary gaze never moved');
    const child=actor(0);child.man.g.scale.setScalar(.65);
    replace([child]);check(!active().length&&!child.man.appearance,'Child replaced');
    const Z=TW_ZEB.find(z=>z.E.name==='Market Street'),busy=Z.busy;
    const waiting=Array.from({length:12},(_,i)=>{
      const d=(i<6?1:-1)*(RD_HW+.2);
      return {...actor(i),x:Z.x+d*Z.nx,z:Z.z+d*Z.nz,cmd:{crossing:Z}};
    });
    const before=waiting.map(p=>[p.x,p.z]);
    spaceCrossings(waiting,1/60);
    const points=waiting.map(p=>p.man.g.position.clone());
    for(const [i,q] of points.entries()){
      check(twPave(q.x,q.z)!==null,'Left the kerb');
      const heading=waiting[i].man.g.rotation.y;
      check(Math.sin(heading)*(q.x-Z.x)+Math.cos(heading)*(q.z-Z.z)>0,'Facing away from the crossing');
      check(points.slice(i+1).every(p=>q.distanceTo(p)>.6),'Overlapping waiters');
      check(waiting[i].x===before[i][0]&&waiting[i].z===before[i][1]&&Z.busy===busy,'Traffic changed');
    }
    waiting[1].cmd=null;waiting[1].zb=Z;
    spaceCrossings(waiting,1/60);
    check(points.every((q,i)=>i===1||q.equals(waiting[i].man.g.position)),'Unstable queue');
    function pass(trail,stopped){
      const walkers=[actor(3),actor(6)];
      const a=edgeAt(Z.E,51),origin=trail?trailPlan().pts[42]:[a.x-5.12*a.nx,a.z-5.12*a.nz];
      const heading=trail?0:Math.atan2(-a.nz,a.nx);
      let gap=Infinity,maxStep=0;
      for(let tick=-48;tick<=48;tick++){
        for(const [i,p] of walkers.entries()){
          p.h=heading+i*Math.PI;
          p.v=stopped&&i?0:1.25;
          p.pose=p.v?'walk':'stand';
          p.x=origin[0]-p.v*tick/30*Math.sin(p.h);
          p.z=origin[1]-p.v*tick/30*Math.cos(p.h);
          p.y=groundY(p.x,p.z);
          p.man.g.position.set(p.x,p.y,p.z);
          if(trail){p.R={trail};p.man.pace=p.v;}
        }
        spaceWalkers(walkers,1/30,trail?groundY:null);
        const [a,b]=walkers.map(p=>p.man.g.position);
        gap=Math.min(gap,Math.hypot(a.x-b.x,a.z-b.z));
        for(const p of walkers){
          const q=p.man.g.position;
          if(!trail)check(twPave(q.x,q.z)!==null,'Stepped off pavement');
          if(!p.v)check(q.x===p.x&&q.z===p.z,'Moved stationary person');
          if(p.prev)maxStep=Math.max(maxStep,p.prev.distanceTo(q));
          p.prev=q.clone();
        }
      }
      check(gap>.68&&maxStep<.15,'Close pass '+[gap,maxStep,trail,stopped]);
      return {gap,maxStep};
    }
    const passes=[pass(false,false),pass(false,true),pass(true,false)];
    return {counts,variety,town,shots,waiters:points.length,passes};
  });
  assert.deepEqual(errors,[]);
  console.log(stats);
  mkdirSync('screenshots/fidelity',{recursive:true});
  shots.forEach((s,i)=>writeFileSync('screenshots/fidelity/people-'+i+'.png',Buffer.from(s.split(',')[1],'base64')));
}finally{await browser.close();}

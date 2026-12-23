// Replay the same bike mounts, stops and dismounts against two offline builds.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const dir=process.env.BIKES?'screenshots/fidelity/bikes/riding/':'screenshots/fidelity/riding/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:704,height:396}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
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
  const {shots,frames,...stats}=await page.evaluate(quick=>{
    const shots={},frames=[],times=[],views={},samples={},logical={};
    const p=player,m=p.man,b=m.visual.bones;
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    check(!visualAssets.failures.length,'Missing rig');
    camera.layers.set(6);camera.near=.08;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-4,5,-2);hemi.intensity=1.1;sun.intensity=1.18;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x98b2c0);
    renderer.info.autoReset=false;
    const gl=renderer.getContext(),pixel=new Uint8Array(4),dt=1/24;
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    const frame=(eye,aim,fov)=>{
      camera.position.set(...eye);camera.lookAt(...aim);camera.fov=fov;camera.updateProjectionMatrix();
    };
    const fixture=boxes=>{
      const o=crowdPart(boxes,1);o.count=1;o.setMatrixAt(0,m.g.matrix.clone().identity());show(o);return o;
    };
    const ground=groundY(0,0,0);
    fixture(B=>B.box(0,ground-.06,0,20,.06,20,0x777574));
    let bikeTriangles=0;
    function render(key){
      renderer.info.reset();renderer.render(scene,camera);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      check(gl.getError()===gl.NO_ERROR,'WebGL '+key);
      if(key){
        const {calls,triangles}=renderer.info.render;
        shots[key]=canvas.toDataURL();
        views[key]={calls,triangles,bikeTriangles,textures:renderer.info.memory.textures};
      }
    }
    const specs={};
    show(wheels);
    for(const type of ['motorbike','scooter','cruiser'])for(const side of [-1,1]){
      const c=makeCar(0x235579,type),r=c.T.ride;
      // Track the body and lenses separately from the rider and helmet.
      bikeTriangles=carGeo(type,c.col).reduce((n,g)=>n+g.index.count/3,0);
      const key=type+(side>0?'Right':''),main=key==='motorbike';
      c.obj.position.y=ground;c.obj.rotation.z=BIKE_STAND;
      p.x=side*(c.T.hw+.35);p.y=ground;p.z=r.hz;p.h=0;
      m.phase=m.amp=m.runK=m.bob=0;standPose(m);rigRest(m);
      c.src='free';freeCars.push(c);updateWheels(0,p);
      if(window.HELM)show(HELM);
      const wide=()=>frame([side*3.7,ground+1.44,-1.76],[side*.29,ground+1.075,.07],38);
      wide();
      const path=samples[key]=[],trace=logical[key]=[];
      const names=main?{5:'pickup',12:'lift',19:'overhead',24:'fit',37:'swing',47:'kick',79:'stop',104:'go',147:'off',178:'return'}:
        side<0?{37:type,79:type+'Stop'}:type==='motorbike'?{37:'right'}:{};
      boardIn(c);boardStep(0);
      let ride=0,exiting=false;
      for(let i=0;i<205;i++){
        stepStreetClock(dt);rigRest(m);
        if(!p.board&&p.car&&ride===75){boardOut(c);exiting=true;}
        if(p.board)boardStep(dt);
        else if(p.car){
          // Same lean response as drive(), on a flat stationary test rig.
          c.v=ride>=26&&ride<51?4:0;
          c.obj.rotation.z+=((c.foot||0)*.09-c.obj.rotation.z)*(1-Math.exp(-dt*10));
          bikeFoot(c,dt,c.v?1:0);
          ride++;
        }
        const a=p.board;
        const pose=()=>{
          posePlayer(m,false,p.car,null,null,!!a,a);
          poseContacts(scene,p,()=>ground);
        };
        updateWheels(0,p);if(window.HELM)show(HELM);
        c.obj.traverse(show);m.g.traverse(show);
        if(main&&!quick&&i===0){
          pose();
          scene.traverse(o=>{if(o.geometry?.attributes?.strength)show(o);});
          for(let j=0;j<6;j++)render();
        }
        const start=performance.now();
        pose();
        if(i===0)scene.traverse(o=>{if(o.geometry?.attributes?.strength)show(o);});
        if(main&&!quick){
          render();times.push(performance.now()-start);
          frames.push(canvas.toDataURL('image/webp',.9));
        }
        if(names[i])render(names[i]);
        if(main&&i===37){
          frame([-2.16,ground+1.64,3.18],[-.18,ground+1.04,.23],34);render('rear');wide();
        }
        if(main&&i===79){
          frame([-1.85,ground+.52,-.54],[-.21,ground+.37,.14],36);render('boot');
          frame([-1.11,ground+1.99,-1.57],[-.095,ground+1.57,-.14],31);render('visor');wide();
        }
        m.g.updateWorldMatrix(true,true);
        const at=(bone,x=0,y=0,z=0)=>bone.localToWorld(m.g.position.clone().set(x,y,z)).sub(c.obj.position).toArray();
        const row={i,phase:a?.ph||(p.car?'ride':'done'),out:exiting,ride,foot:c.foot||0,
          hip:at(b.legL),neck:at(b.neck),knee:at(b.kneeR),
          left:at(b.ankleL,0,-.079,.065),toe:at(b.ankleL,0,-.079,-.16),right:at(b.ankleR,0,-.079,.065),
          palms:[at(b.wristL,.052,-.096,-.006),at(b.wristR,-.052,-.096,-.006)]};
        if(window._helmet?.parent){
          const [x,y,z]=helmMid();
          row.helmet=at(_helmet,x,y,z);
          row.sides=[at(_helmet,x-.15,y-.038,z),at(_helmet,x+.15,y-.038,z)];
        }
        path.push(row);
        trace.push([a?.ph,a?.out,p.x,p.y,p.z,p.h,!!p.car,m.g.position.toArray(),m.g.quaternion.toArray(),
          c.obj.rotation.z,c.v,c.foot,c.helm]);
        if(!a&&!p.car)break;
      }
      check(!p.car&&!p.board&&c.helm&&!_helmet.parent,'Dismount '+key);
      const geo=helmGeo();
      specs[key]={bytes:[geo.index,...Object.values(geo.attributes)].reduce((n,v)=>n+(v?.array.byteLength||0),0)};
      detach(c);c.obj.visible=false;
    }
    // A thrown rider keeps the helmet. Recover next to a bike on its side.
    const bike=makeCar(0x235579,'motorbike');
    bike.obj.position.y=ground;p.car=bike;rideOn(bike);
    bike.throwQ={vx:2,vz:0};bikeThrowPlayer(bike);
    check(p.helmBike===bike&&_helmet.parent===m.hat,'Lost helmet in fall');
    p.fall=null;bike.obj.rotation.z=1.35;
    p.x=-1.45;p.z=bike.T.ride.hz;p.h=0;p.y=ground;
    boardIn(bike);
    const seq=p.board.seq;
    check(seq.includes('lift')&&!seq.includes('helmet'),'Picking up a second helmet');
    for(let i=0;i<150&&p.board;i++){
      rigRest(m);boardStep(dt);posePlayer(m,false,p.car,null,null,!!p.board,p.board);
      check(_helmet.parent===m.hat&&Number.isFinite(b.hips.position.x),'Remount');
    }
    helmWorn();
    check(p.car===bike&&!p.helmBike&&!p.board,'No control after remount');
    return {shots,frames,samples,times,views,logical,specs};
  },!!process.env.QUICK);
  assert.deepEqual(errors,[]);
  for(const [key,value] of Object.entries(shots))
    writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  writeFileSync(dir+pass+'/report.json',JSON.stringify({...stats,readyMs}));
  if(frames.length)writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  console.log(pass,stats.views,frames.length);
  if(!previous&&!process.env.QUICK){
    const labels={motion:'Mount, stop and dismount',pickup:'Picking up the helmet',lift:'Both hands on the shell',
      overhead:'Lifting overhead',fit:'Putting it on',swing:'Over the saddle',rear:'Rear view',kick:'Side stand',
      stop:'Stopped',boot:'Boot on the ground',visor:'Helmet detail',go:'Back on the pegs',
      off:'Dismounting',return:'Returning the helmet',right:'Mounting from the right',
      scooter:'Stepping through',scooterStop:'Stopped on a scooter',cruiser:'Cruiser',cruiserStop:'Stopped on a cruiser'};
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','On two wheels')
      .replace('Street life','On two wheels').replace('Sunset Cay','Character study')
      .replace('max="99"','max="'+(frames.length-1)+'"')
      .replaceAll('pedestrian rendering','riding animation')
      .replace(/'Four pedestrians[\s\S]+?both builds\.'/, `'Pause and drag to follow the helmet and both boots through a ride, two stops and a dismount.':
    'Both builds use the same camera, lighting and input. The scene isolates the rider and bike.'`);
    writeFileSync(dir+'index.html',html);
    const old=JSON.parse(readFileSync(dir+'before/report.json'));
    // Both sides pass through JSON so signed zero and absent values match.
    assert.deepEqual(JSON.parse(JSON.stringify(stats.logical)),old.logical);
    const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
    for(const [key,path] of Object.entries(stats.samples)){
      const side=key.endsWith('Right')?'left':'right';
      const clearance=key.startsWith('scooter') ? .42 : .99;
      const passing=path.slice(33,42).sort((a,b)=>Math.abs(a[side][0])-Math.abs(b[side][0]))[0];
      assert(passing[side][1]>clearance,key+' insufficient clearance');
      for(const row of path){
        const {i,left,right,toe}=row;
        assert(Math.min(left[1],right[1],toe[1])>-.002,key+' below ground on '+i);
        if(row.phase==='helmet'&&(i>=6&&i<=26||i>=158&&i<180)){
          row.palms.forEach((p,j)=>assert(dist(p,row.sides[j])<.015,key+' helmet grip '+i));
        }
        if(row.phase==='ride'&&row.foot>.99){
          assert(Math.max(Math.abs(left[1]),Math.abs(toe[1]))<.002,key+' planted sole '+i);
        }
      }
      const oldRide=old.samples[key][104],ride=path[104];
      for(const joint of ['left','right'])assert(dist(oldRide[joint],ride[joint])<.002,key+' peg');
      ride.palms.forEach((p,j)=>assert(dist(p,oldRide.palms[j])<.002,key+' handlebar'));
    }
    for(const [key,v] of Object.entries(stats.views)){
      const prev=old.views[key];
      assert.equal(v.textures,prev.textures);
      const delta=prev.bikeTriangles==null?0:v.bikeTriangles-prev.bikeTriangles;
      assert(v.calls<=prev.calls+1&&v.triangles-delta<=prev.triangles+900,key+' rider drawing budget');
    }
    const viewer=await browser.newPage({viewport:{width:1280,height:620},reducedMotion:'reduce'});
    viewer.on('pageerror',e=>errors.push(e.message));
    await viewer.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    await viewer.evaluate(async()=>{
      for(const clip of [before,after]){
        if(clip.length!==186)throw Error('Animation length');
        for(const src of clip){
          const image=new Image();image.src=src;await image.decode();
        }
      }
    });
    for(const value of Object.keys(labels)){
      await viewer.selectOption('#view',value);
      await viewer.evaluate(()=>Promise.all(Array.from(document.images,image=>image.decode())));
      if(value==='swing')await viewer.screenshot({path:dir+'preview.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

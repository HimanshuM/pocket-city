// Replay the same car doors and boarding commands against two offline builds.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const dir='screenshots/fidelity/boarding/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:704,height:396}});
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
  const {shots,frames,...stats}=await page.evaluate(quick=>{
    const shots={},frames=[],times=[],views={},samples={},logical={};
    const p=player,m=p.man,b=m.visual.bones;
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    check(!visualAssets.failures.length,'Missing rig');
    camera.layers.set(6);camera.near=.08;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-4,5,2);hemi.intensity=1.1;sun.intensity=1.18;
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
    function render(key){
      renderer.info.reset();renderer.render(scene,camera);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      check(gl.getError()===gl.NO_ERROR,'WebGL '+key);
      if(key){
        const {calls,triangles}=renderer.info.render;
        shots[key]=canvas.toDataURL();
        views[key]={calls,triangles,textures:renderer.info.memory.textures};
      }
    }
    const specs={};
    show(wheels);
    for(const [type,side,pass] of [['sedan',-1],['sedan',1],['sedan',1,true],['roadster',-1],
      ...Object.keys(CAR_TYPES).filter(t=>!['bus','sedan','roadster'].includes(t)&&!CAR_TYPES[t].bike).map(t=>[t,-1])]){
      const c=makeCar(0x305778,type);
      carLod(c,1);
      const d=c.T._drv;
      if(!d){c.obj.visible=false;continue;}
      const key=pass?'rear':side>0?'right':type;
      const door=doorFor(c,side,pass);
      const z=door?door.zB+.18:d.ride.hz;
      const bytes=door?door.geo.reduce((n,geo)=>n+[geo.index,...Object.values(geo.attributes)]
        .reduce((sum,v)=>sum+(v?.array.byteLength||0),0),0):0;
      specs[key]={bytes,...d,bucket:c.T.bucket,hw:c.T.hw,door:door&&[door.hx,door.hz,door.zB,door.yBot,door.yb,...door.hand]};
      const path=samples[key]=[],trace=logical[key]=[];
      c.obj.position.y=ground;
      p.x=side*(c.T.hw+.5);p.y=ground;p.z=z;p.h=0;
      m.phase=m.amp=m.runK=m.bob=0;standPose(m);
      const wide=()=>frame([side*4.58,ground+1.18,z+.83],[side*1.03,ground+.89,z-.42],39);
      wide();
      if(pass){c.src='free';freeCars.push(c);}
      boardIn(c,{pass});boardStep(0);updateWheels(0,p);
      let exited=false;
      const names=key==='sedan'?{6:'reach',14:'open',21:'step',26:'duck',31:'tuck',40:'close',49:'drive',73:'exit',80:'stand'}:
        key==='right'?{26:'right',55:'slide'}:pass?{26:'rear'}:key==='roadster'?{26:'roadster'}:{};
      for(let i=0;i<130;i++){
        stepStreetClock(dt);rigRest(m);
        if(!p.board){
          if(exited)break;
          if(pass)boardOut(c,{pass});else boardOut(c);
          exited=true;
        }
        boardStep(dt);
        const a=p.board;
        carLod(c,1);
        const pose=()=>posePlayer(m,false,a?null:p.car,null,null,!!a,a);
        if(i===0&&key==='sedan'&&!quick){
          pose();c.obj.traverse(show);
          for(let j=0;j<6;j++)render();
        }
        const start=performance.now();
        pose();
        if(key==='sedan'&&!quick&&i<100||names[i]){
          c.obj.traverse(show);
          render();
          if(key==='sedan'&&!quick&&i<100){
            times.push(performance.now()-start);
            frames.push(canvas.toDataURL('image/webp',.9));
          }
          if(names[i])render(names[i]);
          if(names[i]==='close'){
            frame([-2.86,ground+1.72,1.38],[-1.05,ground+.91,-.19],33);
            render('pull');
            wide();
          }
        }
        c.obj.updateMatrixWorld(true);m.g.updateWorldMatrix(true,true);
        const at=(name,x=0,y=0,z=0)=>b[name].localToWorld(m.g.position.clone().set(x,y,z)).sub(c.obj.position).toArray();
        path.push({i,phase:a?.ph||'done',hip:at('legL'),head:at('neck',0,.32),left:at('ankleL',0,-.079,.065),
          right:at('ankleR',0,-.079,.065),inner:at('wristR'),outer:at('wristL'),knee:at('kneeL'),
          innerPalm:at(side<0?'wristR':'wristL',side*.05,-.096,-.006),
          outerPalm:at(side<0?'wristL':'wristR',-side*.05,-.114,-.006)});
        if(a?.D&&c.dr){
          const row=path.at(-1),angle=Math.abs(c.dr.p.rotation.y);
          const [x,z]=doorHandle(a.D,angle);
          row.handle=[x,a.D.yb-.1,z];
          if(a.D.grab){
            const [gx,gz]=doorHandle(a.D,angle,true);
            row.grab=[gx,a.D.grab[2],gz];
          }
        }
        trace.push([a?.ph,a?.out,p.x,p.y,p.z,p.h,!!p.car,m.g.position.toArray(),m.g.quaternion.toArray(),m.g.scale.x,c.dr?.p.rotation.y]);
      }
      check(!p.car&&!p.board,'Incomplete '+key);
      detach(c);c.obj.visible=false;
    }
    // Start from the seat with a fresh pedestrian, then board again.
    // These drivers are posed through the pool of nearby crowd rigs.
    m.g.visible=false;
    const c=makeCar(0x305778,'sedan'),crowd=makeCrowd(1),guests=[];
    c.obj.position.y=ground;c.src='free';freeCars.push(c);
    frame([-4.58,ground+1.18,1.36],[-1.03,ground+.89,.11],39);
    updateWheels(0,p);
    for(const part of Object.values(crowd))show(part);
    for(const id of [1,4]){
      const q={man:makePed(SHIRTS[0],PANTS[1],SKINS[2],HAIRS[0],id)};
      for(const out of [true,false]){
        const a=npcBoard(q,c,out);
        for(let i=0;i<100&&c.npcB;i++){
          stepStreetClock(dt);
          bStep(a,dt);
          if(!c.npcB)break;
          npcSync(a);drawCrowd(crowd,[q]);poseCrowds(scene,camera,'high');
          let hip=null;
          scene.traverseVisible(o=>{
            if(o.isSkinnedMesh)show(o);
            if(o.isBone&&o.name==='legL')hip=o.getWorldPosition(m.g.position.clone()).sub(c.obj.position).toArray();
          });
          guests.push({id,out,phase:a.ph,hip});
          if(id===1&&out&&(i===4||i===23)){
            c.obj.traverse(show);render(i===4?'guest':'guestExit');
          }
        }
        check(!c.npcB&&!q.held,'Pedestrian boarding timeout');
      }
    }
    return {shots,frames,samples,times,views,logical,specs,guests};
  },!!process.env.QUICK);
  assert.deepEqual(errors,[]);
  for(const [key,value] of Object.entries(shots))
    writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(value.split(',')[1],'base64'));
  writeFileSync(dir+pass+'/report.json',JSON.stringify({...stats,readyMs}));
  if(frames.length)writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  console.log(pass,stats.views);
  if(!previous&&!process.env.QUICK){
    const labels={motion:'Get in and out',reach:'Opening the door',open:'Turning at the door',step:'First step',
      duck:'Ducking under the roof',tuck:'Second foot',close:'Closing the door',pull:'Inside pull',
      drive:'At the wheel',exit:'Getting out',stand:'Standing up',right:'Passenger side',
      slide:'Moving across',rear:'Rear seat',roadster:'Roadster',guest:'Nearby driver',guestExit:'Driver stepping out'};
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Getting behind the wheel')
      .replace('Street life','Getting behind the wheel').replace('Sunset Cay','Character study')
      .replaceAll('pedestrian rendering','boarding animation')
      .replace(/'Four pedestrians[\s\S]+?both builds\.'/, `'Pause and drag to follow the hands and feet through the doorway as the player gets in and out.':
    'Both builds use the same camera, lighting and input. The scene isolates the player and car.'`);
    writeFileSync(dir+'index.html',html);
    const old=JSON.parse(readFileSync(dir+'before/report.json'));
    // Both sides pass through JSON so signed zero and absent values match.
    assert.deepEqual(JSON.parse(JSON.stringify(stats.logical)),old.logical);
    const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
    for(const [key,path] of Object.entries(stats.samples)){
      for(const row of path){
        for(const joint of ['left','right','head','hip','inner','outer'])
          assert(row[joint].every(Number.isFinite),key+' '+joint);
        assert(Math.min(row.left[1],row.right[1])>-.002,key+' below pavement');
      }
      if(key==='rear')continue;
      const i=path.findIndex(p=>p.phase==='done');
      // The two lowered seats have new contact points. Check them against
      // the current cabin rather than the old floating or buried poses.
      const {bucket,ride,x}=stats.specs[key];
      if(bucket){
        const row=path[i],s=.84*bucket.fit;
        assert(dist(row.hip,[x-.1*s,bucket.cushion+.09*s,ride.hz])<.001,key+' cushion');
        assert(row.head[1]<(key==='sports'?1.13:1.42),key+' headroom');
        for(const [j,foot] of ['left','right'].entries()){
          assert(dist(row[foot],[x+(j?1:-1)*.13*s,bucket.floor,ride.hz-(j ? .495 : .46)])<.001,key+' pedal');
        }
        const hubZ=Math.min(ride.hz-.265,Math.max(ride.hz-.395,ride.bar[1]));
        assert(dist(row.outerPalm,[x-.166,bucket.wheelY,hubZ])<.001,key+' wheel');
      }
      for(const joint of ['hip','head','left','right','inner','outer']){
        if(!bucket)assert(dist(path[i][joint],old.samples[key][i][joint])<.001,key+' seated '+joint);
        assert(dist(path[i][joint],path[i-1][joint])<.035,key+' handover '+joint);
      }
    }
    assert(stats.guests.length>150&&stats.guests.every(v=>v.hip?.every(Number.isFinite)),'Missing guest rig');
    const {sedan}=stats.samples;
    for(const [i,row] of sedan.entries()){
      if(i>=40&&i<=43)assert(dist(row.outerPalm,row.grab)<.015,'Inside pull at '+i);
      if(i===5)assert(dist(row.innerPalm,row.handle)<.01,'Outside handle');
    }
    for(const foot of ['left','right']){
      const {door}=stats.specs.sedan;
      const row=sedan.find(p=>p[foot][0]>door[0]);
      assert(row[foot][1]>door[3]&&row[foot][2]>door[1]&&row[foot][2]<door[2],'Crossing sill '+foot);
    }
    for(const [key,v] of Object.entries(stats.views)){
      // The old build only loaded the detailed guest once outside.
      const prev=old.views[key==='guest'?'guestExit':key];
      assert.equal(v.textures,prev.textures);
      assert(v.calls<=prev.calls+1,'Draw budget on '+key);
    }
    const viewer=await browser.newPage({viewport:{width:1280,height:620},reducedMotion:'reduce'});
    viewer.on('pageerror',e=>errors.push(e.message));
    await viewer.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    await viewer.evaluate(async()=>{
      for(const clip of [before,after]){
        if(clip.length!==100)throw Error('Animation length');
        for(const src of clip){
          const image=new Image();image.src=src;await image.decode();
        }
      }
    });
    for(const value of Object.keys(labels)){
      await viewer.selectOption('#view',value);
      await viewer.evaluate(()=>Promise.all(Array.from(document.images,image=>image.decode())));
      if(value==='duck')await viewer.screenshot({path:dir+'preview.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

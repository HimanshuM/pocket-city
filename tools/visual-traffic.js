// Compare matched offline builds. Pass PREVIOUS_URL=file:///.../dist/index.html first.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after',quick=!!process.env.QUICK;
const dir='screenshots/fidelity/traffic/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:864,height:486}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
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
    const shots={},views={},contacts={},times=[],path=[],frames=[];
    const p=player,m=p.man,gl=renderer.getContext(),pixel=new Uint8Array(4);
    camera.layers.set(6);camera.near=.06;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(4,6,-4);hemi.intensity=1.04;sun.intensity=1.16;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x98b2c0);
    renderer.info.autoReset=false;
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    [wheels,wheelsLo,carShadows].forEach(show);
    const ground=groundY(0,0,0);
    const floor=crowdPart(B=>B.box(0,ground-.06,0,60,.06,60,0x696a6d),1);
    floor.count=1;floor.setMatrixAt(0,m.g.matrix.clone().identity());show(floor);
    const frame=(x,y,z,h=.65,fov=31)=>{
      camera.position.set(x,ground+y,z);camera.lookAt(0,ground+h,0);
      camera.fov=fov;camera.updateProjectionMatrix();
    };
    const point=camera.position.clone();
    const target=point.clone();
    const bars={scooter:[.32,1.1,-.42],motorbike:[.298,.984,-.389],cruiser:[.348,1.123,-.255]};
    const enhanced=!!window.updateOccupants;
    let worst=0;
    const check=(v,msg)=>{if(!v)throw Error(msg);};
    const models={sports:0xb52026,roadster:0x2b5679,motorbike:0x1965ad,cruiser:0x872729,scooter:0x349583};
    for(const [type,col] of Object.entries(models)){
      const c=makeCar(col,type,true),bike=c.T.bike;
      c.obj.position.y=ground;c.src='traffic';traffic.push(c);c.v=6;
      const update=(key,dt=0)=>{
        renderer.info.reset();updateWheels(dt,p);
        c.obj.traverse(show);
        renderer.render(scene,camera);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const model=p.car?m.visual:c.occupant?.visual;
        if(enhanced&&model){
          for(const s of [-1,1]){
            const wrist=model.bones[s<0?'wristL':'wristR'];
            wrist.localToWorld(point.set(-s*(bike ? .052 : .05),bike ? -.096 : -.114,-.006));
            if(bike){
              const [x,y,z]=bars[type];c.rig.localToWorld(target.set(s*x,y,z));
            }else model.wheel.localToWorld(target.set(s*.166,0,0));
            worst=Math.max(worst,target.distanceTo(point));
            check(target.distanceTo(point)<.002,'Lost grip '+type+' '+key+' '+worst);
          }
        }
        if(key){
          check(gl.getError()===gl.NO_ERROR,'WebGL '+key);
          const {calls,triangles}=renderer.info.render;
          views[key]={calls,triangles,textures:renderer.info.memory.textures,eye:camera.position.toArray()};
          shots[key]=canvas.toDataURL();
          if(model){
            const local=c.rig.matrixWorld.clone().invert();
            const at=(o,x=0,y=0,z=0)=>point.set(x,y,z).applyMatrix4(o.matrixWorld).applyMatrix4(local).toArray();
            const b=model.bones,top={};
            for(const mesh of model.head)if(mesh.visible){
              let max=-Infinity;
              for(let i=0;i<mesh.geometry.attributes.position.count;i++){
                mesh.boneTransform(i,point);
                // r128 reads the raw byte weights in its CPU skinning helper.
                const w=mesh.geometry.attributes.skinWeight;
                const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);
                max=Math.max(max,point.applyMatrix4(mesh.matrixWorld).divideScalar(sum).applyMatrix4(local).y);
              }
              top[mesh.material.name]=max;
            }
            contacts[key]={top,hip:at(b.legL),neck:at(b.neck),knee:at(b.kneeL),heel:at(b.ankleL,0,-.079,.065),
              hands:[-1,1].map(s=>at(s<0?b.wristL:b.wristR,-s*(bike ? .052 : .05),bike ? -.096 : -.114,-.006)),
              wheel:model.wheel?.visible?at(model.wheel):null,seat:c.T._drv?.seat};
          }
        }
      };
      const front=()=>bike?frame(-2.93,1.35,-2.28,.91,34):frame(-2.24,1.63,-2.62,.94,29);
      const side=()=>bike?frame(-3.88,1.16,.37,.91,33):frame(-3.19,1.27,.03,.99,28);
      front();update(type);
      side();update(type+'Side');
      if(!bike){frame(-1.48,2.72,1.91,.84,35);update(type+'High');}
      if(!quick&&(type==='motorbike'||type==='roadster')){
        for(let i=-4;i<48;i++){
          const a=i*Math.PI/24,turn=Math.sin(a)*.76;
          c.wsteer=turn*(bike ? .25 : .55);
          c.obj.rotation.z=bike?bikeLean(turn,c.v):0;
          frame(-3.74*Math.cos(a),1.58,3.74*Math.sin(a),.92,34);
          const t=performance.now();update(null,1/24);
          if(i>=0){
            times.push(performance.now()-t);
            frames.push(canvas.toDataURL('image/webp',.9));
          }
          if(enhanced&&!bike)check(Math.abs(c.occupant.visual.wheel.rotation.z-turn*.72)<.001,'Wheel stayed still');
          path.push([type,c.spin,c.obj.rotation.z,c.wsteer,c.rider,c.obj.position.toArray()]);
        }
      }
      c.wsteer=0;c.obj.rotation.z=0;
      frame(-18,1,0,.94,8);update(type+'Far');
      check(!c.occupant,'Costly distant model');
      frame(-38,1,0,.94,6);update(type+'Distant');
      if(enhanced&&type==='roadster')check(c.rig.children[0].geometry===carGeo(type,col,false,false,'d')[0],'Empty roadster');
      front();update();
      if(enhanced){
        const who=c.occupant;
        check(who&&who.g.parent===c.rig,'Missing nearby '+type);
        if(bike){
          check(who.helmet.visible&&who.visual.head.every(o=>!o.visible),'Helmet fit');
          c.v=0;update(type+'Stopped');c.v=6;
          check(Math.abs(contacts[type+'Stopped'].heel[1])<.002,'No support at rest '+type);
        }
        c.drvOut=true;update();
        check(!c.occupant&&!who.g.parent,'Driver remained attached');
        c.drvOut=false;update();
        check(c.occupant===who,'Skeleton not reused');
      }else if(bike){c.v=0;update(type+'Stopped');c.v=6;}
      detach(c);c.drvOut=true;c.rider=false;update();
      if(!bike){
        p.car=c;carDriveOn(c);rigRest(m);posePlayer(m,false,c);m.g.visible=true;
        front();update(type+'Player');side();update(type+'PlayerSide');
        frame(-1.48,2.72,1.91,.84,35);update(type+'PlayerHigh');
        carDriveOff(c);m.g.visible=false;p.car=null;
      }
      c.obj.visible=false;updateWheels(0,p);
    }
    if(enhanced){
      frame(0,1.5,-4,1,60);
      const line=Array.from({length:6},(_,i)=>{
        const bike=makeCar(0x703033+i,'scooter',true);
        bike.obj.position.set((i-2.5)*.86,ground,0);
        return bike;
      });
      for(const [quality,count] of [['high',4],['medium',2],['low',1]]){
        updateOccupants(line,camera,quality);
        check(line.filter(c=>c.occupant).length===count,'Detail limit '+quality);
      }
      for(const c of line)disposeCar(c);
      check(line.every(c=>!c.occupant),'Leaked rider');
    }
    return {shots,contacts,views,times,path,worst,frames};
  },quick);
  assert.deepEqual(errors,[]);
  for(const [key,src] of Object.entries(shots))writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(src.split(',')[1],'base64'));
  if(!quick){
    writeFileSync(dir+pass+'/report.json',JSON.stringify({...stats,readyMs}));
    writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  }
  console.log(pass,readyMs,Object.keys(stats.contacts),stats.times.length);
  if(!previous&&!quick){
    const old=JSON.parse(readFileSync(dir+'before/report.json'));
    assert.deepEqual(JSON.parse(JSON.stringify(stats.path)),old.path);
    for(const [key,v] of Object.entries(stats.views)){
      const b=old.views[key];
      assert.deepEqual(v.eye,b.eye);
      assert(v.calls<=b.calls+8,key+' draw budget');
      assert(v.triangles<=b.triangles+55000,key+' triangle budget');
    }
    for(const type of ['sports','roadster'])for(const role of ['','Player']){
      const {seat,heel,hip,top}=stats.contacts[type+role];
      assert(seat.top>seat.floor&&hip[1]>seat.top);
      assert(Math.abs(heel[1]-seat.floor)<.002);
      if(type==='sports')assert(Math.max(...Object.values(top))<1.13);
      else assert(top.eyes>1.1&&top.eyes<1.351);
    }
    const labels={roadsterSide:'Roadster · traffic',sportsSide:'Sports · traffic',motion:'Turning and leaning',
      roadsterHigh:'Roadster · cabin',roadsterPlayerSide:'Roadster · player',roadsterPlayerHigh:'Roadster · controls',
      sportsPlayerSide:'Sports · player',sportsHigh:'Sports · cabin',sportsFar:'Sports · 18 m',roadsterDistant:'Roadster · 38 m'};
    for(const [type,name] of [['motorbike','Motorbike'],['scooter','Scooter'],['cruiser','Cruiser']]){
      labels[type]=name;labels[type+'Side']=name+' · side';labels[type+'Stopped']=name+' · stopped';
    }
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Drivers and riders')
      .replace('Street life','Traffic').replace('Sunset Cay','Vehicle study')
      .replace('max="99"','max="'+(frames.length-1)+'"')
      .replaceAll('pedestrian rendering','vehicle occupant')
      .replace(/'Four pedestrians[\s\S]+?both builds\.'/, `'The camera circles the roadster and motorbike. Pause and drag to inspect each frame.':
    'Both builds use the same camera and lighting. Select another view to compare the player and nearby traffic.'`);
    writeFileSync(dir+'index.html',html);
    await page.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    await page.setViewportSize({width:1340,height:645});
    await page.evaluate(async()=>{
      for(const clip of [before,after]){
        if(clip.length!==96)throw Error('Clip length');
        for(const src of clip){const img=new Image();img.src=src;await img.decode();}
      }
    });
    for(const value of Object.keys(labels)){
      await page.selectOption('#view',value);
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
      if(value==='roadsterSide'||value==='sportsSide')await page.screenshot({path:dir+value+'.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

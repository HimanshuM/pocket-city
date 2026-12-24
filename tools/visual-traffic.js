// Compare matched offline builds. Pass PREVIOUS_URL=file:///.../dist/index.html first.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after',quick=!!process.env.QUICK;
const fleet=!!process.env.FLEET;
const dir='screenshots/fidelity/'+(fleet?'fleet':'traffic')+'/';
// These paints exercise all six driver appearances at the test location.
const cars={sedan:0x962d24,hatch:0x286485,suv:0x365f58,pickup:0x894038,wagon:0x56687d,
  muscle:0xd5972c,city:0x3d8689,van:0xefeee8,taxi:0xf2c12e};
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
  const {shots,frames,...stats}=await page.evaluate(({quick,fleet,previous,cars})=>{
    const shots={},views={},contacts={},times=[],path=[],frames=[];
    const p=player,m=p.man,gl=renderer.getContext(),pixel=new Uint8Array(4);
    camera.layers.set(6);camera.near=.06;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(4,6,-4);hemi.intensity=1.04;sun.intensity=1.16;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x98b2c0);
    renderer.info.autoReset=false;
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    const storage=rig=>{
      const buffers=new Set(),maps=new Set();
      rig.traverseVisible(o=>{
        if(!o.isMesh||!o.layers.test(camera.layers))return;
        const g=o.geometry;
        for(const a of [...Object.values(g.attributes),g.index])if(a)buffers.add(a.array);
        for(const t of Object.values(o.material))if(t?.isTexture&&t.image?.width)maps.add(t);
      });
      const meshBytes=[...buffers].reduce((n,a)=>n+a.byteLength,0);
      const mapBytes=[...maps].reduce((n,t)=>n+t.image.width*t.image.height*4*(t.generateMipmaps?4/3:1),0);
      return {meshBytes,mapBytes};
    };
    [...(window.wheelBatches??[wheels,wheelsLo]),carShadows].forEach(show);
    const ground=groundY(0,0,0);
    const floor=crowdPart(B=>B.box(0,ground-.06,0,60,.06,60,0x696a6d),1);
    floor.count=1;floor.setMatrixAt(0,m.g.matrix.clone().identity());show(floor);
    const frame=(x,y,z,h=.65,fov=31,aimZ=0,aimX=0)=>{
      camera.position.set(x,ground+y,z);camera.lookAt(aimX,ground+h,aimZ);
      camera.fov=fov;camera.updateProjectionMatrix();
    };
    const point=camera.position.clone();
    const target=point.clone();
    const bars={scooter:[.32,1.1,-.42],motorbike:[.298,.984,-.389],cruiser:[.348,1.123,-.255]};
    const enhanced=!!window.updateOccupants&&(!fleet||!previous);
    let worst=0;
    const check=(v,msg)=>{if(!v)throw Error(msg);};
    const models=fleet?cars:{sports:0xb52026,roadster:0x2b5679,motorbike:0x1965ad,cruiser:0x872729,scooter:0x349583};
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
          views[key]={calls,triangles,textures:renderer.info.memory.textures,eye:camera.position.toArray(),
            ...storage(c.rig),variant:c.occupant?.variant};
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
      const y={sedan:1.15,taxi:1.15,hatch:1.15,suv:1.5,pickup:1.46,wagon:1.15,city:1.18,muscle:1.08,van:1.56}[type];
      if(fleet)carGeo(type,col,false,false,'p');
      const hz=c.T._drv?.ride.hz;
      const centre=type==='wagon' ? .27 : type==='suv' ? .32 : hz;
      const high=()=>fleet?frame(.47,y+.18,centre-.28,y,70,centre,-.37):frame(-1.48,2.72,1.91,.84,35);
      const front=()=>fleet?frame(-1.34,y+.25,hz-3.68,y,28,hz):bike?frame(-2.93,1.35,-2.28,.91,34):frame(-2.24,1.63,-2.62,.94,29);
      const side=()=>fleet?frame(-3.32,y+.14,hz-.46,y,27,hz):bike?frame(-3.88,1.16,.37,.91,33):frame(-3.19,1.27,.03,.99,28);
      front();update(type);
      side();update(type+'Side');
      if(!bike){high();update(type+'High');}
      if(!quick&&(fleet?type==='sedan'||type==='suv':type==='motorbike'||type==='roadster')){
        for(let i=-4;i<48;i++){
          const a=i*Math.PI/24,turn=Math.sin(a)*.76;
          c.wsteer=turn*(bike ? .25 : .55);
          c.obj.rotation.z=bike?bikeLean(turn,c.v):0;
          frame(-3.74*Math.cos(a),1.58,3.74*Math.sin(a),y??.92,34);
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
      frame(-18,y??1,0,y??.94,8,fleet?hz:0);update(type+'Far');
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
        if(type==='taxi'){
          c.v=0;c.taxi={job:'ride'};
          p.x=c.T.hw+.5;p.y=ground;p.z=hz+.9;p.h=0;
          for(const board of [boardIn,boardOut]){
            board(c,{pass:true});
            for(let i=0;i<120&&p.board;i++){
              boardStep(.05);updateWheels(0,p);
              if(p.board){rigRest(m);posePlayer(m,false,null,null,null,true,p.board);}
              check(c.occupant===who&&who.g.parent===c.rig,'Lost cab driver');
            }
            check(!p.board&&!p.car&&m.g.visible===(board===boardOut),'Taxi passenger');
          }
          c.taxi=null;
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
        high();update(type+'PlayerHigh');
        carDriveOff(c);m.g.visible=false;p.car=null;
      }
      c.obj.visible=false;updateWheels(0,p);
    }
    if(enhanced){
      frame(0,1.5,-4,1,60);
      const types=['taxi','hatch','scooter','sedan','suv','pickup'];
      const line=types.map((type,i)=>{
        const c=makeCar(0x703033+i,fleet?type:'scooter',true);
        c.obj.position.set((i-2.5)*.86,ground,0);
        return c;
      });
      if(fleet)line[0].taxi={job:'ride'};
      for(const [quality,count] of [['high',4],['medium',2],['low',1]]){
        updateOccupants(line,camera,quality);
        if(fleet)check(line[0].occupant,'Cab priority '+quality);
        check(line.filter(c=>c.occupant).length===count,'Detail limit '+quality);
      }
      for(const c of line)disposeCar(c);
      check(line.every(c=>!c.occupant),'Leaked rider');
    }
    return {shots,contacts,views,times,path,worst,frames};
  },{quick,fleet,previous:!!previous,cars});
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
    if(fleet)assert.equal(new Set(Object.keys(cars).map(k=>stats.views[k].variant)).size,6);
    for(const [key,v] of Object.entries(stats.views)){
      const b=old.views[key];
      assert.deepEqual(v.eye,b.eye);
      assert(v.calls<=b.calls+8,key+' draw budget');
      assert(v.triangles<=b.triangles+55000,key+' triangle budget');
    }
    for(const type of fleet?Object.keys(cars):['sports','roadster'])for(const role of ['','Player']){
      const {seat,heel,hip,top}=stats.contacts[type+role];
      assert(seat.top>seat.floor&&hip[1]>seat.top);
      assert(Math.abs(heel[1]-seat.floor)<.002);
      if(fleet){
        const roof={sedan:1.47,taxi:1.47,hatch:1.47,suv:2.04,pickup:1.94,wagon:1.48,muscle:1.37,city:1.53,van:2.12};
        assert(Math.max(...Object.values(top))<roof[type]-.03,type+' headroom');
        assert(Math.abs(hip[2]-seat.hz)<.001,type+' seat');
        if(type==='suv'||type==='wagon')assert(hip[2]<(type==='suv' ? .2 : 0),type+' front row');
      }
      if(type==='sports')assert(Math.max(...Object.values(top))<1.13);
      else if(!fleet)assert(top.eyes>1.1&&top.eyes<1.351);
    }
    const labels=fleet?{sedanSide:'Sedan · traffic',motion:'Steering'}:{roadsterSide:'Roadster · traffic',sportsSide:'Sports · traffic',motion:'Turning and leaning',
      roadsterHigh:'Roadster · cabin',roadsterPlayerSide:'Roadster · player',roadsterPlayerHigh:'Roadster · controls',
      sportsPlayerSide:'Sports · player',sportsHigh:'Sports · cabin',sportsFar:'Sports · 18 m',roadsterDistant:'Roadster · 38 m'};
    if(fleet)for(const type of Object.keys(cars)){
      const name=type==='suv'?'SUV':type[0].toUpperCase()+type.slice(1);
      labels[type+'Side']=name+' · traffic';labels[type]=name+' · front';
      labels[type+'High']=name+' · cabin';labels[type+'Far']=name+' · 18 m';
      labels[type+'PlayerSide']=name+' · player';
    }
    else for(const [type,name] of [['motorbike','Motorbike'],['scooter','Scooter'],['cruiser','Cruiser']]){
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
    'Both builds use the same camera and lighting. Select another view to compare the player and nearby traffic.'`)
      .replace('roadster and motorbike',fleet?'sedan and SUV':'roadster and motorbike');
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
      if(value.endsWith('Side')&&!value.includes('Player'))await page.screenshot({path:dir+value+'.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

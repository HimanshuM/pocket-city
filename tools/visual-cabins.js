// Compare two offline builds at the same fixed camera positions.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after',quick=!!process.env.QUICK;
const dir='screenshots/fidelity/cabins/';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:864,height:486}});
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
    const shots={},views={},seats={},frames=[],times=[];
    const p=player,m=p.man,gl=renderer.getContext(),pixel=new Uint8Array(4);
    camera.layers.set(6);camera.near=.035;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(4,6,-4);hemi.intensity=1.04;sun.intensity=1.16;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x98b2c0);
    renderer.info.autoReset=false;
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    [...(window.wheelBatches??[wheels,wheelsLo]),carShadows].forEach(show);
    const ground=groundY(0,0,0);
    const floor=crowdPart(B=>B.box(0,ground-.06,0,60,.06,60,0x696a6d),1);
    floor.count=1;floor.setMatrixAt(0,m.g.matrix.clone().identity());show(floor);
    function frame(x,y,z,tx,ty,tz,fov){
      camera.position.set(x,ground+y,z);camera.lookAt(tx,ground+ty,tz);
      camera.fov=fov;camera.updateProjectionMatrix();
    }
    const models={van:[0xc8d4d9,.83,-1.48],pickup:[0x92402b,.79,-.67],muscle:[0xe3ad37,.38,.3],
      sports:[0xb21c29,.29,.14],sedan:[0x385274,.48,.1],roadster:[0x264456,.48,.48],
      suv:[0x40624b,1.05,.16],wagon:[0x637490,.49,-.01],hatch:[0x457788,.48,.29],
      taxi:[0xf2c12e,.48,.1],city:[0x559d9f,.54,.12]};
    for(const [type,[col,y,z]] of Object.entries(models)){
      const c=makeCar(col,type);
      c.obj.position.y=ground;c.src='free';freeCars.push(c);
      const side=()=>frame(-3.64,y+.88,z-.43,0,y+.56,z,30);
      side();updateWheels(0,p);
      const {seat,ride}=c.T._drv;
      const row=seats[type]={ride,seat,gap:seat.hz-seat.wheelZ,grip:0};
      function draw(key){
        renderer.info.reset();updateWheels(0,p);
        c.obj.traverse(show);renderer.render(scene,camera);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL '+type);
        if(key){
          const {calls,triangles}=renderer.info.render;
          const g=c.rig.children[0].geometry;
          const bytes=[g.index,...Object.values(g.attributes)].reduce((n,a)=>n+(a?.array.byteLength||0),0);
          views[key]={calls,triangles,bytes,textures:renderer.info.memory.textures,eye:camera.position.toArray()};
          shots[key]=canvas.toDataURL();
        }
      }
      if(type==='sedan'||type==='roadster'||type==='van'){
        frame(.02,y+.816,z+.222,-.13,y+.41,z-.62,82);draw(type+'Parked');
        const door=doorFor(c,-1);
        if(door){
          setDoor(c,door,.98);
          frame(-2.42,y+.89,z+1.14,-1.25,y+.23,z-.44,53);draw(type+'Door');
          setDoor(c,door,0);
        }
      }
      detach(c);p.car=c;carDriveOn(c);rigRest(m);
      function turn(k){
        c.steer=k;posePlayer(m,false,c);c.obj.updateMatrixWorld(true);
        const v=m.visual,a=c.obj.position.clone(),b=a.clone();
        for(const s of [-1,1]){
          v.bones[s<0?'wristL':'wristR'].localToWorld(a.set(-s*.05,-.114,-.006));
          v.wheel.localToWorld(b.set(s*.166,0,0));
          row.grip=Math.max(row.grip,a.distanceTo(b));
        }
      }
      for(const k of [-1,1,0])turn(k);
      side();draw(type+'Side');
      if(type==='van'){
        frame(-4.4,1.93,-4.82,0,1.18,-.61,36);draw('van');
        frame(-.04,1.68,-1.93,0,1.42,-.72,86);draw('partition');
      }
      frame(.482,y+.854,z-.23,-.346,y+.456,z-.24,75);draw(type+'Seat');
      frame(-.08,y+.835,z+.102,-.22,y+.421,z-.59,76);
      for(const o of m.visual.head)o.visible=false;
      draw(type+'Dash');
      if(!quick&&(type==='van'||type==='sedan')){
        for(let i=-3;i<32;i++){
          const start=performance.now();
          turn(Math.sin(i*Math.PI/16));draw();
          if(i>=0){times.push(performance.now()-start);frames.push(canvas.toDataURL('image/webp',.92));}
        }
      }
      for(const o of m.visual.head)o.visible=true;
      carDriveOff(c);m.g.visible=false;p.car=null;disposeCar(c);
    }
    return {shots,views,frames,times,seats};
  },quick);
  assert.deepEqual(errors,[]);
  for(const [key,src] of Object.entries(shots))writeFileSync(dir+pass+'/'+key+'.png',Buffer.from(src.split(',')[1],'base64'));
  console.log(pass,readyMs,Object.entries(stats.seats).map(([k,v])=>[k,v.gap,v.grip]));
  if(!quick){
    writeFileSync(dir+pass+'/report.json',JSON.stringify({...stats,readyMs}));
    writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  }
  if(!previous&&!quick){
    const old=JSON.parse(readFileSync(dir+'before/report.json'));
    for(const [k,v] of Object.entries(stats.seats)){
      assert.deepEqual(v.ride,old.seats[k].ride,k+' gameplay anchors');
      assert(v.grip<.002,k+' steering grip');
      assert(v.gap>=.379&&v.gap<=.396,k+' room');
      if(old.seats[k].gap<.35)assert(v.seat.hz>old.seats[k].seat.hz+.1,k+' seat travel');
    }
    for(const [k,v] of Object.entries(stats.views)){
      const b=old.views[k];
      assert.deepEqual(v.eye,b.eye);
      // The wheel used to sit behind the partition camera. It is in
      // view now, so compare this angle with the complete van.
      const calls=k==='partition'?old.views.vanSide.calls:b.calls;
      assert(v.calls<=calls&&v.textures===b.textures,k+' render budget');
      assert(v.triangles<=b.triangles+2400,k+' triangles');
    }
    const labels={van:'Van · exterior',vanSide:'Van · seating',motion:'Steering',partition:'Van · rear wall'};
    for(const k of Object.keys(stats.seats)){
      const name=k==='suv'?'SUV':k[0].toUpperCase()+k.slice(1);
      for(const [suffix,label] of Object.entries({Dash:'dashboard',Side:'seating',Seat:'profile',Parked:'parked',Door:'door'})){
        if(shots[k+suffix])labels[k+suffix]=name+' · '+label;
      }
    }
    const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
    const html=readFileSync('tools/visual-gestures.html','utf8')
      .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
      .replace('People on the move','Inside the cars').replace('Street life','Cabins').replace('Sunset Cay','Vehicle study')
      .replace('max="99"','max="63"').replaceAll('pedestrian rendering','cabin')
      .replace(/'Four pedestrians[\s\S]+?both builds\.'/, "'Pause and drag to follow the hands through a turn in the van and sedan.':'Both views use the same lighting and camera. Choose a vehicle and angle above.'");
    writeFileSync(dir+'index.html',html);
    await page.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    await page.setViewportSize({width:1320,height:645});
    for(const key of Object.keys(labels)){
      await page.selectOption('#view',key);
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
      if(['van','sedanDash','pickupSide','sportsSeat','vanSide'].includes(key))await page.screenshot({path:dir+key+'.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

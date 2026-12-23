// Compare the same driver, wheel and seat at matched angles in two offline builds.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {models} from './driver-scene.js';

const previous=process.env.PREVIOUS_URL,quick=!!process.env.QUICK;
const dir='screenshots/fidelity/steering/',pass=previous?'before':'after';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:896,height:504}});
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
  const {shots,frames,...report}=await page.evaluate(({models,quick})=>{
    const shots={},views={},frames=[],times=[],fits={};
    const p=player,m=p.man,v=m.visual,b=v.bones;
    const gl=renderer.getContext(),pixel=new Uint8Array(4),vec=()=>camera.position.clone();
    camera.layers.set(6);camera.near=.012;
    for(const light of [hemi,sun])light.layers.enable(6);
    sun.position.set(-3,6,2);hemi.intensity=1.14;sun.intensity=1.04;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0x546677);
    renderer.info.autoReset=false;
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    let skin;
    v.root.traverse(o=>{if(o.material?.name==='skin')skin=o;});
    for(const type of models){
      const c=makeCar(0x345576,type);p.car=c;
      carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(m);carLod(c,1);
      const {seat,x}=c.T._drv;
      const turn=k=>{c.steer=k;posePlayer(m,true,c);c.obj.updateMatrixWorld(true);};
      turn(0);
      const w=v.wheel;
      v.root.traverse(show);
      function frame(eye,aim,fov){
        camera.position.set(x+eye[0],seat.wheelY+eye[1],seat.wheelZ+eye[2]);
        camera.lookAt(x+aim[0],seat.wheelY+aim[1],seat.wheelZ+aim[2]);
        camera.fov=fov;camera.updateProjectionMatrix();
      }
      function draw(key){
        renderer.info.reset();renderer.render(scene,camera);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(gl.getError())throw Error('WebGL '+type);
        if(key){
          const {calls,triangles}=renderer.info.render;
          views[key]={calls,triangles,textures:renderer.info.memory.textures};
          shots[key]=canvas.toDataURL();
        }
      }
      if(type==='sedan'){
        frame([.07,.105,.24],[.175,.025,.02],33);draw('thumb');
        frame([.13,.08,-.21],[.165,0,-.01],32);draw('fingers');
        frame([.39,.14,.11],[.19,.01,.04],32);draw('outer');
        frame([.06,.29,.39],[.015,.02,.02],44);
        turn(1);draw('high');turn(-1);draw('low');turn(0);
      }
      c.obj.traverse(show);
      const cockpit=()=>frame([0,seat.top+.82*(c.T.bucket?.fit??1)+(type==='sports'?.04:0)-seat.wheelY,seat.hz+.015-seat.wheelZ],[0,0,0],47);
      cockpit();draw(type);
      if(!quick&&type==='sedan'){
        for(let i=-3;i<48;i++){
          const t=performance.now();turn(Math.sin(i*Math.PI/24));draw();
          if(i>=0){times.push(performance.now()-t);frames.push(canvas.toDataURL('image/webp',.91));}
        }
      }
      const data=fits[type]={gap:0,wrist:0,bends:[],skin:[]};
      // The rig's wrist slot also identifies the fingers when its weight
      // is zero. Sample the skin itself against the circular cross section.
      const a=skin.geometry.attributes,ids=a.skinIndex,weights=a.skinWeight;
      const hands=[],pos=vec();
      for(let i=0;i<a.position.count;i++){
        const name=skin.skeleton.bones[ids.getX(i)].name;
        if(!/^wrist[LR]$/.test(name)||a.position.getY(i)>.86)continue;
        hands.push(i);
      }
      for(let i=-10;i<=10;i++){
        turn(i/10);
        if(i%5===0){
          const inv=w.matrixWorld.clone().invert();
          const thumb=[Infinity,Infinity];
          let inside=0,deep=0;
          for(const j of hands){
            // r128 uses raw byte weights in its CPU skinning helper.
            const sum=weights.getX(j)+weights.getY(j)+weights.getZ(j)+weights.getW(j);
            skin.boneTransform(j,pos).applyMatrix4(skin.matrixWorld).divideScalar(sum).applyMatrix4(inv);
            const d=1000*Math.hypot(Math.hypot(pos.x,pos.y)-.166,pos.z);
            if(d<16)inside++;
            if(d<9)deep++;
            if(a.position.getZ(j)<-.057&&a.position.getY(j)>.78){
              const side=a.position.getX(j)<0?0:1;
              thumb[side]=Math.min(thumb[side],d);
            }
          }
          data.skin.push({inside,deep,thumb:thumb.map(Math.round)});
        }
        for(const s of [-1,1]){
          const hand=b[s<0?'wristL':'wristR'];
          const at=hand.localToWorld(vec().set(-s*.05,-.114,-.006)),target=w.localToWorld(vec().set(s*.166,0,0));
          data.gap=Math.max(data.gap,at.distanceTo(target));
          const angle=hand.quaternion.angleTo(hand.quaternion.clone().identity())*180/Math.PI;
          if(s>0&&i%5===0)data.bends.push(Math.round(angle));
          data.wrist=Math.max(data.wrist,angle);
        }
      }
      const bytes=g=>[g.index,...Object.values(g.attributes)].reduce((n,t)=>n+(t?.array.byteLength||0),0);
      data.closeBytes=bytes(w.geometry);
      posePlayer(m,false,c);
      data.exteriorBytes=bytes(w.geometry);
      carDriveOff(c);p.car=null;disposeCar(c);
    }
    return {shots,views,frames,times,fits};
  },{models:quick?models.slice(0,1):models,quick});
  assert.deepEqual(errors,[]);
  for(const [name,data] of Object.entries(shots))writeFileSync(dir+pass+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
  console.log(pass,readyMs,report.fits.sedan.bends,report.fits.sedan.skin);
  if(!quick)writeFileSync(dir+pass+'/report.json',JSON.stringify({...report,readyMs}));
  if(!quick)writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
  if(!previous){
    for(const [type,fit] of Object.entries(report.fits)){
      assert(fit.gap<.002,type+' lost rim contact');
      assert(fit.wrist<52,type+' wrist rotation');
      for(const {inside,deep,thumb} of fit.skin){
        assert(inside>0&&deep===0,type+' fingers missing or passing through the rim');
        assert(thumb.every(d=>d>=12&&d<=19),type+' thumb contact');
      }
    }
    if(!quick){
      const old=JSON.parse(readFileSync(dir+'before/report.json'));
      for(const [key,v] of Object.entries(report.views)){
        assert.equal(v.calls,old.views[key].calls,key+' draw calls');
        assert.equal(v.textures,old.views[key].textures,key+' textures');
      }
      const labels={motion:'Steering',high:'Left turn',low:'Right turn',thumb:'Thumb',fingers:'Fingers behind the rim',outer:'Wrist'};
      for(const type of models)labels[type]=type==='suv'?'SUV':type[0].toUpperCase()+type.slice(1);
      const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
      const html=readFileSync('tools/visual-gestures.html','utf8')
        .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
        .replace('People on the move','Hands on the wheel').replace('Street life','Driver view')
        .replaceAll('pedestrian rendering','driver grip').replace('max="99"','max="47"')
        .replace(/'Four pedestrians[\s\S]+?both builds\.'/,"'Pause and drag to follow both wrists through a turn.':'Both builds use the same seat, lighting and camera position.'");
      writeFileSync(dir+'index.html',html);
      await page.goto(new URL('../'+dir+'index.html',import.meta.url).href);
      await page.setViewportSize({width:1320,height:630});
      await page.click('#toggle');
      for(const key of Object.keys(labels)){
        await page.selectOption('#view',key);
        await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
        if(key==='sedan'||key==='high')await page.screenshot({path:dir+key+'.png'});
      }
      assert.deepEqual(errors,[]);
    }
  }
}finally{await browser.close();}

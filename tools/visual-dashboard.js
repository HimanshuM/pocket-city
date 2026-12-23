// Fixed-seat comparisons of the active instruments, trim and cabin light.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {models} from './driver-scene.js';

const previous=process.env.PREVIOUS_URL,quick=!!process.env.QUICK;
const dir='screenshots/fidelity/dashboard/',pass=previous?'before':'after';
mkdirSync(dir+pass,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,500));}});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Date.now=()=>1800000000000;});
  const url=new URL(previous||new URL('../dist/index.html',import.meta.url));
  url.search='?world=new&visuals=all';
  const start=Date.now();
  await page.goto(url.href);
  await page.waitForFunction(()=>window.visualAssets,null,{polling:50});
  await page.evaluate(()=>visualAssets.ready.then(()=>true));
  const readyMs=Date.now()-start;
  const {shots,frames,...report}=await page.evaluate(({models,quick,previous})=>{
    const shots={},views={},frames=[],times=[];
    const p=player,m=p.man;
    const gl=renderer.getContext(),pixel=new Uint8Array(4);
    camera.layers.set(6);camera.near=.026;
    for(const light of [hemi,sun,sky])light.layers.enable(6);
    renderer.shadowMap.enabled=false;renderer.info.autoReset=false;
    const show=o=>{if(o.isMesh&&!o.userData.originalBody)o.layers.set(6);};
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    for(const type of models){
      const c=makeCar(0x345576,type);p.car=c;
      carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(m);carLod(c,1);
      const {seat,x}=c.T._drv;
      const h=seat.wheelY,z=seat.wheelZ;
      const eye=[x,seat.top+.82*(c.T.bucket?.fit??1)+(type==='sports'?.04:0),seat.hz+.015];
      setCam(2);cycleCam();c.v=16;
      const F=focus();
      updateCamera(.05,F,performance.now());drawMap(F);
      for(let i=0;i<24;i++)updateAudio(.05,{y:1});
      posePlayer(m,true,c);c.obj.updateMatrixWorld(true);c.obj.traverse(show);
      function frame(origin,aim,fov){
        camera.position.set(...origin);camera.lookAt(...aim);
        camera.fov=fov;camera.updateProjectionMatrix();
      }
      function draw(key,t=.41){
        setDayT(t);updateSky(0,F);updateInstruments(.05);show(instruments.mesh);
        renderer.info.reset();renderer.render(scene,camera);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        check(!gl.getError(),'WebGL '+type);
        check(instruments.mesh.visible&&instruments.car===c,'missing display '+type);
        if(key){
          const {calls,triangles}=renderer.info.render;
          const geo=instruments.mesh.geometry;
          check(geo.attributes.position.array.every(Number.isFinite),'invalid dashboard '+type);
          if(!previous&&key==='signals'){
            // Sample the left and right arrowheads beside the dial rings.
            for(const x of [415,545]){
              gl.readPixels(x,gl.drawingBufferHeight-101,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
              check(pixel[1]>150&&pixel[1]>pixel[0]*2,'obscured indicator at '+x);
            }
          }
          const bytes=[geo.index,...Object.values(geo.attributes)].reduce((sum,a)=>sum+a.array.byteLength,0);
          views[key]={calls,triangles,textures:renderer.info.memory.textures,bytes};
          shots[key]=canvas.toDataURL();
        }
      }
      frame(eye,[-.19,h-.021,z-.14],58);draw(type);
      if(type==='sedan'){
        draw('night',.02);draw('sunset',.747);
        frame([x,h+.063,z-.022],[x,h+.014,z-.125],89);draw('dials');
        c.ind=2;c.indOn=true;draw('signals',.02);c.ind=0;
        frame([-.055,h+.12,z+.32],[.084,h-.094,z-.142],33);draw('stack');draw('darkStack',.02);
        frame([.025,h+.135,z+.28],[.33,h-.056,z-.18],49);draw('trim');draw('darkTrim',.02);
        if(!quick){
          frame(eye,[-.19,h-.021,z-.14],58);
          for(let i=-3;i<36;i++){
            const t=performance.now(),phase=i/35;
            c.v=12+8*Math.sin(phase*3.14);updateAudio(.05,{y:1});
            draw(null,.68+phase*.15);
            if(i>=0){times.push(performance.now()-t);frames.push(canvas.toDataURL('image/webp',.92));}
          }
        }
      }
      cycleCam();updateCamera(.016,F,performance.now());updateInstruments(.016);
      check(!instruments.mesh.visible,'display after exit');
      carDriveOff(c);p.car=null;disposeCar(c);
    }
    return {shots,views,frames,times};
  },{models:quick?models.slice(0,1):models,quick,previous:!!previous});
  assert.deepEqual(errors,[]);
  for(const [name,data] of Object.entries(shots))writeFileSync(dir+pass+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
  console.log(pass,readyMs,report.views.sedan);
  if(!quick){
    writeFileSync(dir+pass+'/report.json',JSON.stringify({...report,readyMs}));
    writeFileSync(dir+pass+'/frames.js','const '+pass+'='+JSON.stringify(frames)+';');
    if(!previous){
      const old=JSON.parse(readFileSync(dir+'before/report.json'));
      for(const [key,v] of Object.entries(report.views)){
        assert.equal(v.calls,old.views[key].calls,key+' draw calls');
        assert.equal(v.textures,old.views[key].textures,key+' textures');
      }
      const labels={motion:'Day into night',sedan:'Sedan · daylight',sunset:'Sunset',night:'After dark',
        dials:'Instrument cluster',signals:'Hazard lights',stack:'Centre stack',darkStack:'Centre stack · night',
        trim:'Passenger trim',darkTrim:'Passenger trim · night'};
      for(const type of models.slice(1))labels[type]=type==='suv'?'SUV':type[0].toUpperCase()+type.slice(1);
      const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
      const html=readFileSync('tools/visual-gestures.html','utf8')
        .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
        .replace('People on the move','Dashboard lighting').replace('Street life','Driver view')
        .replaceAll('pedestrian rendering','dashboard').replace('max="99"','max="35"')
        .replaceAll('1000/24','1000/12').replace('*24/1000','*12/1000')
        .replace(/'Four pedestrians[\s\S]+?both builds\.'/,"'Pause and drag to see the screens dim and the trim light up at dusk.':'Both builds use the same seat, camera and time of day.'");
      writeFileSync(dir+'index.html',html);
      await page.goto(new URL('../'+dir+'index.html',import.meta.url).href);
      await page.setViewportSize({width:1320,height:630});
      await page.click('#toggle');
      for(const key of Object.keys(labels)){
        await page.selectOption('#view',key);
        await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
        if(['sedan','night','stack'].includes(key))await page.screenshot({path:dir+key+'.png'});
      }
      assert.deepEqual(errors,[]);
    }
  }
}finally{await browser.close();}

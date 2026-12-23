// Compare matched offline builds. Pass PREVIOUS_URL=file:///.../dist/index.html first.
import {chromium} from 'playwright';
import {existsSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after',quick=!!process.env.QUICK;
const dir='screenshots/fidelity/bikes/';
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
  const {shots,...stats}=await page.evaluate(quick=>{
    const shots={},views={},meshes={},times=[],path=[];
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
    const render=(name,dt=0)=>{
      renderer.info.reset();updateWheels(dt,p);
      if(window.HELM)show(HELM);
      renderer.render(scene,camera);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL '+name);
      if(name){
        const {calls,triangles}=renderer.info.render;
        shots[name]=canvas.toDataURL();
        views[name]={calls,triangles,textures:renderer.info.memory.textures,eye:camera.position.toArray(),fov:camera.fov};
      }
    };
    const measure=c=>{
      let bytes=0,triangles=0;
      for(const o of c.rig.children.slice(0,2)){
        const g=o.geometry;
        for(const a of [g.index,...Object.values(g.attributes)]){
          if(!a.array.every(Number.isFinite))throw Error('Invalid mesh '+c.type);
          bytes+=a.array.byteLength;
        }
        triangles+=g.index.count/3;
      }
      return {bytes,triangles};
    };
    const models={motorbike:0x1965ad,cruiser:0x872729,scooter:0x349583};
    for(const [type,col] of Object.entries(models)){
      const c=makeCar(col,type);
      c.obj.position.y=ground;c.obj.rotation.z=BIKE_STAND;c.src='free';freeCars.push(c);
      c.obj.traverse(show);
      frame(2.45,1.29,-1.94);render(type);
      meshes[type]=measure(c);
      frame(3.05,.95,.18);render(type+'Side');
      frame(-2.12,1.22,2.25);render(type+'Tail');
      frame(45,1,0);render();
      meshes[type+'Far']=measure(c);
      if(c.bikeFar!==undefined){
        const far=c.rig.children[0].geometry;
        carLod(c,34);
        if(c.rig.children[0].geometry!==far)throw Error('Early detail switch');
        carLod(c,31);carLod(c,34);
        if(c.rig.children[0].geometry===far)throw Error('Unstable detail switch');
      }
      frame(2.45,1.29,-1.94);render();
      if(measure(c).bytes!==meshes[type].bytes)throw Error('Wrong returning mesh');
      detach(c);p.car=c;rideOn(c);c.obj.rotation.z=0;
      rigRest(m);posePlayer(m,false,c,null,null);m.g.traverse(show);
      frame(3.45,1.24,-.78,.86,35);render(type+'Ride');
      if(type==='motorbike'&&!quick){
        c.v=9;
        for(let i=-6;i<100;i++){
          const a=i*Math.PI/50;c.obj.rotation.z=bikeLean(.8*Math.sin(a),c.v);
          frame(3.8*Math.cos(a),1.52,3.8*Math.sin(a),.86,34);
          const t=performance.now();
          rigRest(m);posePlayer(m,false,c,null,null);render(null,1/24);
          if(i>=0)times.push(performance.now()-t);
          path.push([c.spin,c.obj.rotation.z,m.g.position.toArray(),m.g.quaternion.toArray()]);
          if(i===14||i===85)shots['lean'+i]=canvas.toDataURL();
        }
      }
      rideOff(c);p.car=null;c.obj.visible=false;m.g.visible=false;
      const npc=makeCar(col,type,true);
      npc.obj.position.y=ground;npc.src='free';freeCars.push(npc);npc.obj.traverse(show);
      frame(-3.6,1.25,-.88,.86,35);render(type+'Traffic');
      meshes[type+'Traffic']=measure(npc);
      frame(45,1,0);render();
      meshes[type+'TrafficFar']=measure(npc);
      detach(npc);npc.obj.visible=false;
    }
    return {shots,views,meshes,times,path};
  },quick);
  assert.deepEqual(errors,[]);
  for(const [name,png] of Object.entries(shots))writeFileSync(dir+pass+'/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
  console.log(pass,readyMs,stats.meshes,stats.views.motorbike);
  if(!quick)writeFileSync(dir+pass+'/bikes.json',JSON.stringify({...stats,readyMs}));
  if(!previous&&!quick){
    const old=JSON.parse(readFileSync(dir+'before/bikes.json'));
    assert.deepEqual(JSON.parse(JSON.stringify(stats.path)),old.path);
    for(const [name,v] of Object.entries(stats.views)){
      const b=old.views[name];
      assert.deepEqual(v.eye,b.eye);assert.equal(v.fov,b.fov);
      assert.equal(v.calls,b.calls);assert.equal(v.textures,b.textures);
    }
    for(const type of ['motorbike','cruiser','scooter']){
      const m=stats.meshes;
      assert(m[type].triangles<6000&&m[type+'Far'].triangles<m[type].triangles/2);
      assert.equal(m[type+'Traffic'].triangles-m[type].triangles,m[type+'TrafficFar'].triangles-m[type+'Far'].triangles);
    }
    const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Two wheels · Pocket City</title><style>
body{margin:3vw;background:#101719;color:#f4f3ec;font:16px system-ui}
h1{font-size:clamp(2rem,4vw,4rem);letter-spacing:-.04em;margin:.3em 0}
h2{font-weight:500;font-size:1.15rem;margin:2em 0 .5em}
small,a{color:#ffb16a;letter-spacing:.1em;text-transform:uppercase;font-weight:bold}
div{display:grid;grid-template-columns:1fr 1fr;gap:1vw}img{width:100%;border-radius:8px}
header{position:sticky;top:0;background:#101719;padding:.7em 0}a{margin-right:1em;font-size:.85rem}
section{scroll-margin:4em}</style><small>Pocket City / Vehicle study</small><h1>On two wheels</h1>
<a href="#motorbike">Motorbike</a><a href="#cruiser">Cruiser</a><a href="#scooter">Scooter</a>
<header><div><small>Before</small><small>Updated</small></div></header>`;
    const names={'':'Front','Side':'Profile','Tail':'Rear','Ride':'Riding','Traffic':'Traffic rider'};
    const keys=Object.keys(shots);
    if(['before','after'].every(p=>existsSync(dir+p+'/street/showcase.png')))keys.unshift('street/showcase');
    const world={harbour:'Harbour Town',islands:'Neighbouring islands',market:'Market Street',portrait:'Player portrait',
      jungle:'Lone Peak jungle',summit:'Summit','fields/farm':'Farmland'};
    for(const key of Object.keys(world))if(['before','after'].every(p=>existsSync(dir+p+'/'+key+'.png')))keys.push(key);
    const replay=existsSync(dir+'riding/index.html')?'<a href="riding/index.html">Watch the replay</a>':'';
    writeFileSync(dir+'index.html',html+replay+keys.map(key=>{
      const label=world[key]||key.replace('street/showcase','Market Street · Staged comparison').replace(/^(motorbike|scooter|cruiser)(.*)$/,(_,t,k)=>t[0].toUpperCase()+t.slice(1)+' · '+names[k]).replace(/^lean\d+/,'Cornering');
      return '<section id="'+key+'"><h2>'+label+'</h2><div>'+['before','after'].map(p=>'<img loading="lazy" alt="'+p+' '+label+'" src="'+p+'/'+key+'.png">').join('')+'</div></section>';
    }).join(''));
    await page.goto(new URL('../'+dir+'index.html',import.meta.url).href);
    await page.evaluate(()=>Promise.all([...document.images].map(img=>{img.loading='eager';return img.decode();})));
    if(keys.includes('harbour')){
      await page.setViewportSize({width:768,height:450});
      const clip=await page.locator('#harbour').evaluate(el=>{
        const y=el.offsetTop-10;
        return {x:0,y,width:innerWidth,height:document.documentElement.scrollHeight-y};
      });
      await page.screenshot({path:dir+'world.png',fullPage:true,clip});
    }
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

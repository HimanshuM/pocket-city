// Use the logical car to frame the shots, independent of suspension and road tilt.
import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {marketScene,models} from './driver-scene.js';

const previous=process.env.PREVIOUS_URL,pass=previous?'before':'after';
const base='screenshots/fidelity/wheels/',dir=base+pass+'/';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl']});
try{
  const page=await browser.newPage({viewport:{width:1152,height:648}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const setup=await marketScene(page,previous);
  const {shots,...stats}=await page.evaluate(models=>{
    const shots={},views={},gaps={},timing=[],motion=[];
    const E=RD_EDGES.find(e=>e.name==='Market Street'),hill=edgeAt(E,54);
    const gl=renderer.getContext(),pixel=new Uint8Array(4);
    renderer.setSize(1152,648,false);OPT.refl=2;setCam(1);setDayT(.41);
    const vec=(...xyz)=>camera.position.clone().set(...xyz),m=camera.matrix.clone();
    // Find an almost level stretch of the loaded road network away from junctions.
    let flat,dist=Infinity;
    for(const road of RD_EDGES)for(let i=8;i<road.y.length-8;i++){
      if(Math.abs(road.y[i+1]-road.y[i])>.001||Math.abs(road.y[i]-road.y[i-1])>.001)continue;
      const a=edgeAt(road,i*RD_STEP),d=Math.hypot(a.x-hill.x,a.z-hill.z);
      if(d<dist){flat=a;dist=d;}
    }
    function measure(c){
      const values=[];
      for(const batch of wheelBatches)for(let i=0;i<batch.count;i++){
        batch.getMatrixAt(i,m);
        const hub=vec(0,0,0).setFromMatrixPosition(m),local=c.obj.worldToLocal(hub.clone());
        if(Math.abs(Math.abs(local.x)-c.T.wx)>.13||Math.abs(Math.abs(local.z)-c.T.wz)>.13)continue;
        // Distance from rendered axle to the local tangent plane minus tyre radius.
        const {x,y,z}=hub,g=(x,z)=>groundY(x,z,c.obj.position.y,true);
        const dx=(g(x+.04,z)-g(x-.04,z))/.08,dz=(g(x,z+.04)-g(x,z-.04))/.08;
        const id=(local.z<0?0:2)+(local.x<0?0:1);
        values[id]=Math.round(((y-g(x,z))/Math.hypot(1,dx,dz)-c.T.wr)*10000)/10;
      }
      if(values.filter(Number.isFinite).length!==4)throw Error(c.type+' missing wheel');
      return values;
    }
    for(const type of models){
      const c=makeCar(type==='sports'?0xae2724:0x38608c,type),o=c.obj;
      player.car=c;carGeo(type,c.col,false,false,'e');carDriveOn(c);rigRest(player.man);
      const pose=(a,offset,reverse=false)=>{
        placeCar(c,a.x+offset*a.nx,a.z+offset*a.nz,Math.atan2(-a.nz,a.nx)+(reverse?Math.PI:0));
        o.updateMatrixWorld(true);
      };
      function view(key,kerb=false,bench=false){
        const point=(...xyz)=>o.localToWorld(vec(...xyz)),{hl}=c.T;
        camera.position.copy(kerb?point(-.6,.65,hl+4.6):point(-hl*1.95,.73,-hl*.46));
        camera.lookAt(point(0,type==='van'?1.1:.71,0));
        camera.near=.035;camera.fov=36;camera.updateProjectionMatrix();
        const F=focus();updateSky(0,F);updateLight(0);
        const draw=()=>{
          const t=performance.now();
          updateWheels(1/30,F);renderer.info.reset();renderFrame();
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          return performance.now()-t;
        };
        draw();
        if(bench)for(let i=0;i<80;i++)timing.push(draw());
        const {calls,triangles}=renderer.info.render;
        views[key]={pose:[...camera.position.toArray(),...camera.quaternion.toArray(),camera.fov,dayT],
          calls,triangles,textures:renderer.info.memory.textures};
        shots[key]=canvas.toDataURL();
        if(gl.getError())throw Error(key+' WebGL');
      }
      for(const [key,a,offset,reverse] of [['hill',hill,1.6],['reverse',hill,1.6,true],['kerb',hill,3.18],['corner',hill,2.75],['flat',flat,1.6]]){
        pose(a,offset,reverse);
        if(key==='corner'){c.h+=.32;o.rotation.y=c.h;o.updateMatrixWorld(true);}
        const initial=[...o.position.toArray(),...o.quaternion.toArray()];
        camera.position.copy(o.position);updateWheels(1/30,focus());
        if(type==='sedan'||key==='hill'&&['sports','roadster','van'].includes(type))view(type+'-'+key,key==='kerb',type==='sedan'&&key==='hill');
        if(initial.some((v,i)=>v!==[...o.position.toArray(),...o.quaternion.toArray()][i]))throw Error('Physics pose changed');
        gaps[type+'-'+key]=measure(c);
      }
      if(type==='sedan'){
        // A moving car already gets some pitch from the driving code.
        // Vary that input and check that the visual correction never doubles it.
        c.v=9;o.rotation.order='YXZ';
        for(let i=0;i<52;i++){
          pose(edgeAt(E,46+i*.3),1.6);
          o.rotation.x=-.08*(1-Math.exp(-i/3));c.wsteer=.07*Math.sin(i*.15);
          camera.position.copy(o.position);updateWheels(1/30,focus());
          o.updateMatrixWorld(true);
          motion.push(measure(c));
        }
        o.rotation.x=0;pose(hill,1.6);c.v=0;c.wsteer=0;
        const testReset=(d,vy)=>{
          c.vy=vy;camera.position.copy(o.position);camera.position.x+=d;
          updateWheels(1/30,focus());o.updateMatrixWorld(true);
          return o.matrixWorld.elements.every((v,j)=>Math.abs(v-c.rig.parent.matrixWorld.elements[j])<1e-7);
        };
        if(!testReset(60,0)||!testReset(4,-2))throw Error('Distant or airborne vehicle adjusted');
        c.vy=0;
      }
      carDriveOff(c);player.car=null;disposeCar(c);
    }
    return {shots,views,gaps,motion,timing,flat,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)};
  },models);
  assert.deepEqual(errors,[]);
  for(const [key,data] of Object.entries(shots))writeFileSync(dir+key+'.png',Buffer.from(data.split(',')[1],'base64'));
  writeFileSync(dir+'report.json',JSON.stringify({...setup,...stats},null,2));
  console.log(pass,setup,stats.flat,stats.gaps['sedan-hill'],stats.gaps['sedan-kerb'],stats.gaps['sedan-flat']);
  if(!previous){
    const before=JSON.parse(readFileSync(base+'before/report.json'));
    for(const [key,v] of Object.entries(stats.views))assert.deepEqual(v.pose,before.views[key].pose,key);
    const pairs=Object.keys(stats.views).map(k=>'<h2>'+k.replace('-',' · ')+'</h2><section><figure><figcaption>Before</figcaption><img src="before/'+k+'.png"></figure><figure><figcaption>Updated</figcaption><img src="after/'+k+'.png"></figure></section>').join('');
    const head=readFileSync('tools/visual-gestures.html','utf8').split('</style>')[0].replace('Street life','Wheel contact');
    writeFileSync(base+'index.html',head+'</style><main><small>Pocket City / Sunset Cay</small><h1>Wheel contact</h1>'+pairs+'</main>');
    await page.goto(new URL('../'+base+'index.html',import.meta.url).href);
    await page.setViewportSize({width:1440,height:620});
    await page.evaluate(()=>Promise.all([...document.images].map(im=>im.decode())));
    await page.screenshot({path:base+'comparison.png'});
    assert.ok(stats.motion.flat().every(v=>Math.abs(v)<5),'rolling contact');
    for(const [key,mm] of Object.entries(stats.gaps))assert.ok(mm.every(v=>Math.abs(v)<5),key+' '+mm);
  }
}finally{await browser.close();}

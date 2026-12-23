import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {marketScene} from './driver-scene.js';
// Run against the old build first via PREVIOUS_URL. PROBE=1 isolates the old shader.
const previous=process.env.PREVIOUS_URL,probe=!!process.env.PROBE;
const base='screenshots/fidelity/shadows/';
const dir=base+(probe?'probe':previous?'before':'after')+'/';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,500));if(m.type()==='error')errors.push(m.text());}});
  const report=await marketScene(page,previous);
  const {shots,frames,...stats}=await page.evaluate(({probe})=>{
    const gl=renderer.getContext(),pixel=new Uint8Array(4),gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
    const shots={},frames=[],views={},p=player,road=RD_EDGES.find(e=>e.name==='Market Street');
    const point=(s,d,y)=>{const a=edgeAt(road,s);return [a.x+d*a.nx,p.y+y,a.z+d*a.nz];};
    const a=edgeAt(road,54);
    const c=makeCar(0x158e87,'sedan');
    const [x,,z]=point(54,2.7,0);
    placeCar(c,x,z,Math.atan2(-a.nz,a.nx));carLod(c,1);
    const F={...focus()};
    function view(eye,aim,fov=53){
      camera.position.set(...eye);camera.lookAt(...aim);
      camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    }
    function draw(key,time=.61,sync=true){
      setDayT(time);updateSky(0,F);updateLight(0);
      renderer.info.reset();renderFrame();
      if(sync)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      if(gl.getError())throw Error('WebGL '+key);
      if(key){
        shots[key]=canvas.toDataURL();
        const {calls,triangles}=renderer.info.render;
        views[key]={calls,triangles,eye:camera.position.toArray(),q:camera.quaternion.toArray(),fov:camera.fov,time};
      }
    }
    function quality(n){OPT.shadows=n;applyRender();}
    // Disable reflections to keep the lighting identical between samples.
    quality(2);OPT.refl=0;
    const bands={},timings={},drift={},sizes={},fade={},contact={},paint={};
    const sample=([x,y,w,h])=>{
      const data=new Uint8Array(w*h*4);
      gl.readPixels(x,canvas.height-y-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    };
    function green(x,y){
      const rgba=sample([x,y,10,6]);
      let sum=0;
      for(let i=1;i<rgba.length;i+=4)sum+=rgba[i];
      return sum/60;
    }
    // Compare flat patches with exactly the same frame minus screen-space contact.
    function compare(key,rects,time=.61){
      draw(key,time);
      const n=OPT.shadows,lit=rects.map(sample);
      OPT.shadows=0;draw(null,time);OPT.shadows=n;
      bands[key]=rects.map((r,j)=>{
        const raw=sample(r);
        let count=0,max=0;
        for(let i=0;i<raw.length;i+=4){
          const delta=raw[i+1]-lit[j][i+1];
          if(delta>4)count++;
          max=Math.max(max,delta);
        }
        return {percent:100*count/(raw.length/4),max};
      });
    }
    // Unobstructed rectangles on the wall, paving, road and bonnet.
    const flat=[[90,40,75,96],[253,560,94,55],[1080,444,90,92],[652,465,110,46]];
    const street=()=>view(point(58.5,1,2.4),point(54,4,.84));
    street();draw();compare('high',flat);

    if(probe){
      // Turn off only the contact term. The directional lights still cast.
      OPT.shadows=0;draw('noAO');OPT.shadows=2;
      const source=blurMat.fragmentShader;
      function trial(key,shader){
        blurMat.fragmentShader=shader;blurMat.needsUpdate=true;
        draw(key);
      }
      const precision=source.replace('uniform sampler2D sceneZ','uniform highp sampler2D sceneZ');
      const taps=source.replace('clamp(.22/pixel,2.,10.)','floor(clamp(.22/pixel,2.,10.)+.5)')
        .replaceAll('p*.34','airPixel*floor(.34*r+.5)')
        .replace('p*vec2(.34,-.34)','airPixel*vec2(1.,-1.)*floor(.34*r+.5)');
      trial('precision',precision);
      trial('taps',taps);
      trial('control',source);
      quality(0);OPT.shadows=2;draw('noSun');
      quality(0);draw('off');
    }else{
      const near=()=>view(point(56.8,4.35,1.41),point(54,5.18,1.18),40);
      const Z=TW_ZEB.filter(v=>v.E===road).sort((a,b)=>Math.abs(a.s-54)-Math.abs(b.s-54))[0];
      const origin={...F};
      for(const n of [2,1]){
        quality(n);street();
        const label=n===2?'high':'low';
        if(n===1)compare(label,flat);
        near();draw(label+'Person');
        street();draw(label+'Slant',.703);
        view(point(55.6,4.46,.52),point(54,5.18,.13),39);draw(label+'Feet');
        contact[label]=green(490,423)/green(490,470);
        view(point(53,0,7),point(116,1,.5),45);draw(label+'Distance');
        Object.assign(F,{x:Z.x,y:Z.y,z:Z.z});
        const height=Z.y-p.y;
        view(point(Z.s+5.8,2,height+2.65),point(Z.s,0,height+.13),54);
        draw(label+'Crossing',.48);
        paint[label]=green(823,450)/green(823,510);
        Object.assign(F,origin);
        street();draw();
        const lights=n===2?[sun,sunNear]:[sun];
        sizes[label]=lights.map(l=>[l.shadow.map.width,l.shadow.camera.right*2,l.shadow.bias,l.shadow.normalBias]);
        // With the sun fixed, translations in shadow UV should be whole texels.
        const project=l=>camera.position.clone().set(p.x,p.y,p.z).applyMatrix4(l.shadow.matrix).multiplyScalar(l.shadow.mapSize.x);
        const initial=lights.map(project),residual=lights.map(()=>0);
        const frame=i=>{
          const d=Math.sin(i*Math.PI/24);
          F.x=origin.x+d*.52;F.z=origin.z+d*.39;
          view(point(58.5+d*.4,1+d*.3,2.4),point(54,4,.84));
          draw(null,.61,false);
          lights.forEach((l,j)=>{
            const delta=project(l).sub(initial[j]);
            residual[j]=Math.max(residual[j],Math.abs(delta.x-Math.round(delta.x)),Math.abs(delta.y-Math.round(delta.y)));
          });
        };
        // Warm the full route before measuring. Keep image encoding out of timings.
        for(let i=0;i<48;i++){
          frame(i);
          if(n===2&&i%2===0)frames.push(canvas.toDataURL('image/webp',.95));
        }
        const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        function measure(){
          sync();const times=[];
          for(let i=0;i<100;i++){
            const t=performance.now();frame(i);sync();times.push(performance.now()-t);
          }
          return times;
        }
        timings[label]=measure();drift[label]=residual;
        if(n===2){
          OPT.refl=2;
          for(let i=0;i<48;i++)frame(i);
          timings.highWithReflections=measure();
          OPT.refl=0;
        }
        // Move the edge of the wide map past a stationary patch of shaded asphalt.
        street();
        const axis=camera.position.clone().setFromMatrixColumn(sun.shadow.camera.matrixWorld,0);
        const extent=sun.shadow.camera.right;
        fade[label]=[];
        for(let d=.6;d<1.31;d+=.025){
          const offset=axis.clone().multiplyScalar(d*extent);
          F.x=origin.x+offset.x;F.z=origin.z+offset.z;
          draw();fade[label].push(green(1100,468));
        }
        Object.assign(F,origin);
      }
      quality(0);street();draw('off');
      quality(2);draw();
      if(!sunNear.castShadow||sun.shadow.map.width!==2048||sun.shadow.camera.right!==90)throw Error('High restore');
    }
    return {shots,frames,views,gpu,bands,timings,drift,sizes,fade,contact,paint};
  },{probe});
  assert.deepEqual(errors,[]);
  for(const [key,data] of Object.entries(shots))writeFileSync(dir+key+'.png',Buffer.from(data.split(',')[1],'base64'));
  if(!probe)writeFileSync(dir+'frames.js','const '+(previous?'before':'after')+'='+JSON.stringify(frames)+';');
  console.log(stats.gpu,stats.bands,stats.drift,stats.sizes);
  for(const [key,t] of Object.entries(stats.timings))console.log(key,1000*t.length/t.reduce((a,b)=>a+b,0),1000/Math.max(...t));
  writeFileSync(dir+'report.json',JSON.stringify({...report,...stats},null,2));
  if(!previous&&!probe){
    checkComparison(stats,JSON.parse(readFileSync(base+'before/report.json')));
    await gallery(page);
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();}

function checkComparison(stats,old){
  for(const [key,v] of Object.entries(stats.views)){
    for(const field of ['eye','q','fov','time'])assert.deepEqual(v[field],old.views[key][field],key+' '+field);
  }
  for(const key of ['high','low']){
    const fade=stats.fade[key],range=fade.at(-1)-fade[0];
    assert(range>25&&fade.slice(1).every((v,i)=>Math.abs(v-fade[i])<.35*range),key+' abrupt shadow edge');
    assert(stats.paint[key]>.75,key+' raised road paint shadow');
    assert(stats.contact[key]<.87,key+' missing boot shadow');
    assert(stats.drift[key].every(v=>v<.001),key+' shadow grid moved by a fractional texel');
    assert(stats.bands[key].every(v=>v.percent<1),key+' contact shading on a flat surface');
    assert(stats.sizes[key].every(([size,width,bias])=>bias<0&&-bias*419<=width/size),key+' excessive bias');
  }
}

async function gallery(page){
  const labels={motion:'Camera movement'};
  for(const key of ['high','low']){
    for(const [suffix,title] of Object.entries({'':'Street',Person:'Player',Feet:'Shadow contact',
      Crossing:'Road markings',Slant:'Low sun',Distance:'Distance'}))labels[key+suffix]=title+' · '+key;
  }
  labels.off='Shadows off';
  const options=Object.entries(labels).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('\n');
  const html=readFileSync('tools/visual-gestures.html','utf8')
    .replace(/<option[\s\S]*?<\/select>/,options+'</select>')
    .replace('People on the move','Shadows on Market Street').replace('Street life','Shadows')
    .replaceAll('pedestrian rendering','shadows').replace('max="99"','max="23"')
    .replaceAll('1000/24','1000/12').replace('*24/1000','*12/1000')
    .replace(/'Four pedestrians[\s\S]+?both builds\.'/,"'Pause and drag to follow the shadow under the shoes as the camera moves.':'Both builds use the same camera, time of day and shadow setting.'");
  writeFileSync(base+'index.html',html);
  await page.goto(new URL('../'+base+'index.html',import.meta.url).href);
  await page.setViewportSize({width:1440,height:700});
  await page.click('#toggle');
  for(const key of Object.keys(labels)){
    await page.selectOption('#view',key);
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
    if(['high','highPerson','highCrossing','highFeet'].includes(key))await page.screenshot({path:base+key+'.png'});
  }
}

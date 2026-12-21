// Follow all beach approaches on foot with the real walk and collision routines.
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:480,height:270}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(!window.pocketCity?.ready||window.loop!==f)f(t);});
  });
  await page.goto(new URL('../dist/beach.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const preview=await page.evaluate(async()=>{
    await visualAssets.ready;
    const [u,v]=htL(player.x,player.z);
    if(Math.abs(u+26)+Math.abs(v+29)>.02||Math.cos(cam.yaw-HOTEL.h)<.98)throw Error('Missed hotel path');
    setDayT(.41);
    loop(last+1000/60);renderFrame();
    return canvas.toDataURL();
  });
  mkdirSync('screenshots/fidelity',{recursive:true});
  writeFileSync('screenshots/fidelity/access-start.png',Buffer.from(preview.split(',')[1],'base64'));
  const results=await page.evaluate(()=>{
    if(!accessArt||accessPaths.length!==9)throw Error('Missing beach access paths');
    const p=player,results=[],checked=new Set();
    let samples=0;
    function checkSurface(x,z){
      const cx=Math.floor(x/CH),cz=Math.floor(z/CH),ch=chunks.get(cx+','+cz);
      if(!ch?.v2f)throw Error('Missing path ground');
      const size=CH/(ch.v2f.N||V2_N),a=Math.floor(x/size)*size,b=Math.floor(z/size)*size;
      const id=a+','+b;
      if(checked.has(id))return;
      checked.add(id);
      const T=new GB(),height=(u,v)=>v2Grid(ch.v2f,u-(cx+.5)*CH,v-(cz+.5)*CH);
      for(const v of [b,b+size])for(const u of [a,a+size]){
        T.p.push(u,height(u,v),v);T.c.push(.5,.7,.37);T.n.push(0,1,0);T.uv.push(.02,3);
      }
      if(!accessCell(T,accessTile(cx,cz),0,2,a,b,size))throw Error('Gap in path at '+id);
      for(let i=12;i<T.p.length;i+=3){
        if(!(Math.abs(T.p[i+1]-height(T.p[i],T.p[i+2]))<.00001))
          throw Error('Path changed ground at '+id);
        samples++;
      }
    }
    setDayT(.41);
    for(const route of accessPaths){
      const {at,name,length}=route;
      pocketCity.goTo(...at(length/2));
      const F=focus();
      for(let i=0;i<450&&!streamReady(F);i++)updateStreaming(F);
      camera.position.set(p.x,p.y+2,p.z);
      updateHotel(0);updateBoats(0);updateBeach(0);
      if(!streamReady(F))throw Error('Missing tiles at '+name);
      let worst=0;
      for(const dir of [1,-1]){
        const distance=d=>dir===1?d:length-d;
        pocketCity.goTo(...at(distance(0)));
        p.ws=0;
        for(let step=1;step<=Math.ceil(length*2);step++){
          const d=Math.min(step/2,length),[x,z]=at(distance(d));
          checkSurface(x,z);
          const gap=()=>Math.hypot(x-p.x,z-p.z);
          for(let i=0;i<24&&gap()>.13;i++){
            cam.yaw=Math.atan2(p.x-x,p.z-z);
            walk(1/30,{x:0,y:1,run:false,jump:false});
          }
          worst=Math.max(worst,gap());
          if(!Number.isFinite(p.y)||p.swim||p.fall||gap()>.27)
            throw Error('Blocked '+name+' at '+distance(d)+' m towards '+dir+' near '+[x,z,p.x,p.z].join(','));
        }
      }
      results.push([name,length.toFixed(1),worst.toFixed(3)]);
    }
    return {routes:results,cells:checked.size,samples};
  });
  console.log('Verified both directions, length and maximum waypoint error in metres',results);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

// Walk up to Town Beach, check the staffed locations and use a lounger.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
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
  await page.goto(new URL('../dist/resort.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const shots=await page.evaluate(async()=>{
    await visualAssets.ready;
    const p=player,bar=BEACH.bars.find(b=>b.beach.id==='town');
    const range=b=>Math.hypot(p.x-b.x,p.z-b.z);
    if(!resortArt||!bar||Math.abs(range(bar)-6)>.05||Math.cos(cam.yaw-bar.h)>-.999)throw Error('Missed Town Beach');
    const frames={},capture=name=>{renderFrame();frames[name]=canvas.toDataURL();};
    setDayT(.45);
    loop(last+1000/60);
    capture('start');
    document.getElementById('go').click();
    for(let i=0;i<90;i++)walk(1/60,{x:0,y:1,run:false,jump:false});
    if(range(bar)>4.6||range(bar)<1)throw Error('Blocked approach or missed counter');
    if(!placePeople().some(o=>o.role==='beachbar'))throw Error('Missing staff');
    const visit=(it,u,v)=>{
      const c=Math.cos(it.h),s=Math.sin(it.h);
      pocketCity.goTo(it.x+u*c+v*s,it.z-u*s+v*c);
      const F=focus();
      for(let j=0;j<350&&!streamReady(F);j++)updateStreaming(F);
      p.y=groundY(p.x,p.z);
      camera.position.set(p.x,1.62+p.y,p.z);
      camera.lookAt(it.x,p.y+1.5,it.z);
      updateBeach(1/60);
    };
    visit(bar,1.45,-.3);
    if(staffNear()?.role!=='beachbar')throw Error('Cannot reach bar staff');
    const watch=BEACH.guards.find(t=>t.beach===bar.beach);
    visit(watch,0,-2.1);
    if(staffNear()?.role!=='lifeguard')throw Error('Cannot reach lifeguard');
    const bed=BEACH.items.find(i=>i.t==='loungers'&&i.beach===bar.beach);
    visit(bed,-.6,-.94);
    const st=nearSeat();
    if(!st||Math.abs(st.fx+Math.sin(bed.h))>.001)throw Error('Missing sea-facing lounger');
    sitDown(st);
    if(!p.sit)throw Error('Cannot sit');
    standUp();
    if(p.sit)throw Error('Cannot leave seat');
    const court=BEACH.items.find(i=>i.t==='court'&&i.beach===bar.beach);
    visit(court,7,-5);
    for(let j=0;j<59;j++)updateBeach(1/60);
    capture('volley');
    if(!BEACH.ball.visible||court.pl.some(q=>!q.vis))throw Error('Missing rally');
    camera.position.set(0,30,0);updateBeach(0);
    if(BEACH.ball.visible||Object.values(BEACH.crowd).some(o=>o.visible))throw Error('Crowd left behind');
    return frames;
  });
  for(const [name,url] of Object.entries(shots))
    writeFileSync('screenshots/fidelity/resort-'+name+'.png',Buffer.from(url.split(',')[1],'base64'));
  assert.deepEqual(errors,[]);
  console.log('Verified Town Beach start, approach, staff, lounger, volleyball and crowd unloading.');
}finally{await browser.close();}

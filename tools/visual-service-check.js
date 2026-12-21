// Check actual shop entrances, the delivery preview and the layout of the new pads.
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const dir='screenshots/fidelity/';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:640,height:360}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(!window.pocketCity?.ready||window.loop!==f)f(t);});
  });
  await page.goto(new URL('../dist/service.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const result=await page.evaluate(async()=>{
    await visualAssets.ready;
    const B=TW_BLD[218],[x,z]=rearPoint(B,1,7),p=player;
    if(!serviceArt||Math.hypot(p.x-x,p.z-z)>.02||Math.cos(cam.yaw-B.h)>-.95)throw Error('Missed Market Street');
    setDayT(.41);
    const frames=[];
    const step=()=>{
      rigRest(p.man);
      walk(1/30,{x:0,y:1,run:false,jump:false});
      posePlayer(p.man,false);
    };
    for(let i=0;i<5;i++){
      if(i)for(let j=0;j<12;j++)step();
      loop(last+1000/60);frames.push(canvas.toDataURL());
    }
    if(Math.hypot(p.x-x,p.z-z)<3||p.swim||p.fall)throw Error('Delivery yard walk failed');
    const floor=shopPlan(B);
    pocketCity.goTo(...shopW(B,floor.dx,B.d/2+1.15));
    cam.yaw=B.h;p.ws=0;
    for(let j=0;j<28;j++)step();
    if(shopAt(p.x,p.z)!==B)throw Error('Bakery doorway blocked');
    cam.yaw+=Math.PI;
    for(let j=0;j<31;j++)step();
    if(shopAt(p.x,p.z))throw Error('Could not leave the bakery');

    const boxes=[],heights=new Map();
    let pads=0,flat=0,counters=0;
    for(const b of TW_BLD){
      const plan=yardPlan(b);
      if(!plan.depth)continue;
      if(b.shop){
        const y=v2Drawn(...rearPoint(b,plan.gate,.16))+.039;
        if(y<=b.y0-1.1||y>=b.y0+.44)continue;
        pads++;
      }
      const [x,z]=rearPoint(b,b.shop?plan.gate:0,plan.depth/2);
      const box={x,z,c:b.c,s:b.s,w:b.shop?plan.width:b.w-1.32,d:plan.depth};
      if(boxes.some(o=>bOverlap(box,o,0))||TW_BLD.some(o=>o!==b&&bOverlap(box,o,0)))
        throw Error('Overlapping plots on '+b.road);
      boxes.push(box);
      if(b.shop&&!onStones(yardPaths(Math.floor(x/CH),Math.floor(z/CH)),x,z,1.12))throw Error('Unmasked delivery pad');
    }
    for(const b of shops()){
      const P=new GB(),V=new GB(),G=new GB();
      serviceRoof(P,b);
      const roof=P.i.length;
      if(!roof||P.shopMaterial!==shopMaterial())throw Error('Missing shop roof');
      serviceYard(P,G,V,b,heights);
      if(P.i.length<=roof)throw Error('Missing rear fittings');
      for(const g of [P,V,G]){
        if(![g.p,g.n,g.uv,g.c].every(a=>a.every(Number.isFinite))||
          !g.i.every(i=>Number.isInteger(i)&&i>=0&&i<g.p.length/3))throw Error('Invalid geometry for '+b.shop[0]);
      }
      if(b.flat)flat++;
      const {spot}=shopPlan(b);
      pocketCity.goTo(...shopW(b,spot.u,spot.v));
      if(nearCounter()!==b)throw Error('Counter unavailable at '+b.shop[0]+' on '+b.road);
      counters++;
    }
    return {frames,pads,flat,counters};
  });
  const {frames,...stats}=result;
  console.log('Bakery walk, entrance and exit, delivery pads, flat roofs and working counters',stats);
  assert(stats.pads>0&&stats.flat>0&&stats.counters>stats.flat);
  frames.forEach((f,i)=>writeFileSync(dir+'service-walk-'+i+'.png',Buffer.from(f.split(',')[1],'base64')));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

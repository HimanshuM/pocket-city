// Exercise the Coast Road preview and verify the rear gardens independently of streaming order.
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
  await page.goto(new URL('../dist/homes.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const results=await page.evaluate(async()=>{
    await visualAssets.ready;
    if(!homeArt)throw Error('Expected garden art');
    const B=TW_BLD[91],[x,z]=rearPoint(B,yardPlan(B).gate,11);
    if(Math.hypot(player.x-x,player.z-z)>.02||Math.cos(cam.yaw-B.h)>-.9)throw Error('Missed Coast Road');
    setDayT(.41);
    let yds=0,doors=0,exposed=0;
    const beds=[],cells=new Map(),blocked=[];
    for(const b of TW_BLD.filter(b=>!b.shop)){
      const {depth,door,sides,gate}=yardPlan(b);
      exposed+=sides.filter(Boolean).length;
      if(!depth)continue;
      yds++;
      const [x,z]=rearPoint(b,0,depth/2);
      const box={x,z,c:b.c,s:b.s,w:b.w-1.32,d:depth};
      if(beds.some(o=>bOverlap(box,o,0))||TW_BLD.some(o=>o!==b&&bOverlap(box,o,0)))throw Error('Overlapping garden');
      beds.push(box);
      if(!door)continue;
      doors++;
      for(let i=0;i<Math.floor((depth-.44)/.72);i++){
        const [x,z]=rearPoint(b,gate+.36*Math.sin(i*.55),.78+.72*i);
        const cx=Math.floor(x/CH),cz=Math.floor(z/CH),key=cx+','+cz;
        if(!onStones(yardPaths(cx,cz),x,z,1.12))throw Error('Missing stone in grass mask');
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push([x,z,TW_BLD.indexOf(b)]);
      }
    }
    for(const [key,list] of cells){
      const loaded=chunks.has(key);
      if(!loaded)v2Chunk(...key.split(',').map(Number));
      const tile=chunks.get(key);
      for(const [x,z,i] of list){
        const hit=tile.boxes.find(o=>!o.o&&o[2]-o[0]<1&&Math.hypot(x-(o[0]+o[2])/2,z-(o[1]+o[3])/2)<.81);
        if(hit&&!blocked.includes(i))blocked.push(i);
      }
      if(!loaded)unloadChunk(tile);
    }
    const frames=[];
    for(let i=0;i<5;i++){
      for(let j=0;j<8;j++){
        rigRest(player.man);
        walk(1/30,{x:0,y:1,run:false,jump:false});
        posePlayer(player.man,false);
      }
      loop(last+1000/60);
      frames.push(canvas.toDataURL());
    }
    const distance=Math.hypot(player.x-x,player.z-z);
    if(!Number.isFinite(distance)||distance<3||player.fall||player.swim)throw Error('Coast Road walk failed');
    return {yds,doors,exposed,blocked,distance,frames};
  });
  const {frames,...stats}=results;
  console.log(stats);
  assert.deepEqual(stats.blocked,[]);
  frames.forEach((f,i)=>writeFileSync(dir+'homes-walk-'+i+'.png',Buffer.from(f.split(',')[1],'base64')));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

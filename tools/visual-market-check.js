// Walk past the first kerb planter. Test the narrowest clearances on the whole row.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:640,height:360}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE|shader/i.test(m.text()))errors.push(m.text());});
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(!window.pocketCity?.ready||f!==window.loop)f(t);});
  });
  await page.goto(new URL('../dist/market.html',import.meta.url).href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  const {frames,...summary}=await page.evaluate(async()=>{
    await visualAssets.ready;
    const E=RD_EDGES.find(e=>e.name==='Market Street'),a=edgeAt(E,54),p=player;
    const x=p.x,z=p.z;
    if(!pavementArt||Math.hypot(x-a.x-5.18*a.nx,z-a.z-5.18*a.nz)>.01)throw Error('Market Street preview');
    const row=[...troughs.values()].flat();
    let widest=0;
    for(const box of row){
      const {x,z,y,h}=box,c=Math.cos(h),s=Math.sin(h);
      for(const u of [-.93,0,.93])for(const v of [-.325,.325]){
        const i=x+u*c+v*s,j=z-u*s+v*c,level=twPave(i,j);
        if(level===null||Math.abs(level-y)>.086)throw Error('Floating planter');
        const edge=rdNear(i,j).d-RD_HW;
        if(edge<0||edge>.78||TW_ZEB.some(b=>onZeb(b,i,j,1.25)))throw Error('Blocked route');
        widest=Math.max(widest,edge);
      }
    }
    const frames=[];
    setDayT(.41);
    for(let k=0;k<5;k++){
      if(k)for(let i=0;i<20;i++){
        rigRest(p.man);
        walk(1/30,{x:0,y:1,run:false,jump:false});
        posePlayer(p.man,false);
        if(p.fall||p.swim||twPave(p.x,p.z)===null)throw Error('Left the pavement');
      }
      loop(last+1000/60);frames.push(canvas.toDataURL());
    }
    const distance=Math.hypot(p.x-x,p.z-z);
    const batches=[...chunks.values()].flatMap(c=>c.townBatches||[]);
    const bytes=batches.reduce((total,b)=>total+b.source.byteLength,0);
    return {frames,distance,planters:row.length,widest,bytes};
  });
  console.log(summary);
  assert(summary.distance>7&&summary.planters>0&&summary.bytes>0);
  assert.deepEqual(errors,[]);
  mkdirSync('screenshots/fidelity',{recursive:true});
  frames.forEach((f,i)=>writeFileSync('screenshots/fidelity/market-walk-'+i+'.png',Buffer.from(f.split(',')[1],'base64')));
}finally{await browser.close();}

// Offline, repeatable Market Street scene for the driving comparisons.
export const models=['sedan','sports','van','roadster','pickup','suv','hatch','city','wagon','muscle','taxi'];
export async function marketScene(page,previous){
  await page.route('https://**',r=>r.abort());
  await page.addInitScript(()=>{
    localStorage.clear();
    Date.now=()=>1800000000000;
    let seed=125;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>raf(t=>{if(!window.pocketCity?.ready||window.loop!==f)f(t);});
  });
  const url=new URL(previous||new URL('../dist/index.html',import.meta.url));
  url.search='?world=new&visuals=all&start=market';
  const start=Date.now();
  await page.goto(url.href);
  await page.waitForFunction(()=>window.pocketCity?.ready,null,{timeout:150000});
  await page.evaluate(async()=>{
    await visualAssets.ready;setDayT(.41);
    loop(last+1000/60);
    renderer.info.autoReset=false;renderer.setPixelRatio(1);renderer.setSize(960,540,false);
  });
  return {startupMs:Date.now()-start};
}

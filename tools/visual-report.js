// Validate matched captures, then write the shareable report and an offline comparison viewer.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir='screenshots/fidelity/';
const json=p=>JSON.parse(readFileSync(p));
const comparePass=process.argv.includes('--refinements');
const environment=process.argv.includes('--environment');
assert(!(comparePass&&environment),'Choose one comparison per run');
const baseline=environment?'iteration2/after':comparePass?'iteration1/after':'before';
const [before,after]=[baseline,'after'].map(key=>json(dir+key+'/report.json'));
// Start both close-up series from a fresh game to match the loaded chunks and texture history.
const [oldMacro,newMacro]=environment?['iteration2/macro','macro'].map(key=>json(dir+key+'/report.json')):[];
const live=json(dir+'benchmark.json');
const assets=['character','surface'].flatMap(k=>json('docs/'+k+'-assets.json'));
for(const item of assets){
  const file=readFileSync(item.local);
  assert.equal(file.length,item.bytes,item.local);
  assert.equal(createHash('sha256').update(file).digest('hex'),item.sha256,item.local);
}
const titles=environment?{
  shop:'Market Street cycle shop',market:'Market Street',lamp:'Hanging flower basket',
  front:'Harbour façades',grove:'Forest floor',palm:'Lone Peak palm',
  jungle:'Lone Peak jungle',harbour:'Harbour Town aerial',summit:'Summit outlook'
}:{
  portrait:'Market Street portrait',player:'Full player model',crowd:'Three nearby adults',
  market:'Market Street',front:'Harbour façades',lamp:'Street lamp',car:'Hire car',
  jungle:'Lone Peak jungle',summit:'Summit outlook',harbour:'Harbour Town aerial',
  islands:'Neighbouring islands',farm:'Farmland',crops:'Cereal field'
};
const avg=a=>a.reduce((s,n)=>s+n,0)/a.length;
const ms=v=>avg(v.times).toFixed(1),fps=v=>(1000/avg(v.times)).toFixed(2);
const low=v=>(1000/avg([...v.times].sort((a,b)=>b-a).slice(0,Math.ceil(v.times.length/100)))).toFixed(2);
const mib=n=>(n/1048576).toFixed(2);
const comma=n=>n.toLocaleString('en-US');
const pair=(a,b,f)=>f(a)+' → '+f(b);
const storage=assets.reduce((s,i)=>s+i.bytes,0);
const wrappers=assets.filter(i=>i.category==='character').reduce((s,i)=>s+readFileSync('dist/models/'+i.id+'.glb.js').length,0);
const png=p=>'data:image/png;base64,'+readFileSync(dir+p+'.png').toString('base64');
const rows=[],slides=[];
for(const source of [before,oldMacro,newMacro].filter(Boolean)){
  assert.equal(source.world,after.world);
  assert.equal(source.gpu,after.gpu);
}
for(const [key,title] of Object.entries(titles)){
  if(comparePass&&!['portrait','player','crowd','market','front','lamp'].includes(key))continue;
  const macro=environment&&['shop','grove','palm'].includes(key);
  const a=(macro?oldMacro:before).views[key],b=(macro?newMacro:after).views[key];
  assert(a&&b,'Missing capture for '+key);
  for(const field of ['eye','rotation','fov'])assert.deepEqual(a[field],b[field],key+' '+field);
  assert.equal(a.times.length,b.times.length);
  assert(a.times.length&&b.calls&&a.calls);
  const metrics=[ms,fps,v=>v.calls,v=>comma(v.triangles),v=>v.textures,v=>mib(v.visibleMeshBytes)].map(fn=>pair(a,b,fn));
  rows.push('| '+[title,...metrics].join(' | ')+' |');
  slides.push({title,metrics,before:png((macro?'iteration2/macro':baseline)+'/'+key),after:png((macro?'macro':'after')+'/'+key)});
}
assert.deepEqual(live.original.eye,live.all.eye);
for(const v of [live.original,live.all]){
  assert.equal(v.preset,'low');
  assert.equal(v.times.length,100);
}
const report=`# Pocket City visual performance

All pairs show original → experimental. The browser reported ${before.gpu}.
**These are software rendering measurements.** The Ryzen 5 5500U’s integrated Radeon and the MacBook Air M3 remain untested.

## Live game at spawn

With a 480 × 270 viewport on Low (75% render scale), the game ran 10 warmup frames followed by 100 timed frames in the new world.
Each step advances the full simulation by 1/60 second, renders the stationary starting view and waits
for a pixel readback. The camera matched on the last frame. The 1% low is the reciprocal of the mean
duration of the slowest 1% of frames. At this sample size a single stall determines that figure.

| Mean ms | Mean FPS | 1% low FPS | Last frame calls |
|---|---|---|---|
| ${[ms,fps,low,v=>v.calls].map(fn=>pair(live.original,live.all,fn)).join(' | ')} |

## Matched scenes

The new world ran at 960 × 540 on Medium with the clock at 0.41 of a day, rain and fog off.
The capture script warms up once, then times ${after.views.market.times.length} renders per frozen view.
The report generator checks camera positions, rotations and fields of view for exact equality.
Times include synchronous WebGL readback. FPS is 1000 divided by mean milliseconds.
These short samples are diagnostic. Streaming work, shader compilation, host load and the
software renderer introduce variability. The aerial views also show the existing distance transitions.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

Calls and triangles cover the frame's render passes. Texture counts include allocations retained
from earlier views. Mesh MiB estimates GPU buffer storage by counting distinct underlying buffers for
visible scene geometry and instances once. Some may be culled or masked. This excludes texture
storage, render targets, skeleton textures and driver overhead. Total GPU memory was unavailable.

## Storage and startup

- Added local art totals ${comma(storage)} bytes (${mib(storage)} MiB) across ${assets.length} files. The base game generated these visuals in code.
- The build also includes ${mib(wrappers)} MiB of script wrappers for offline file access. HTTP loads the raw GLBs. Each session uses one delivery path. Surface JPEGs are inlined in the game bundle even with the flags off.
- First observation of world readiness took ${pair(before,after,v=>(v.ready/1000).toFixed(2))} seconds. World and character promise completion took ${pair(before,after,v=>(v.assets/1000).toFixed(2))} seconds. Each is a single navigation from a fresh browser. Loading overlaps world generation.

See [the experiment notes](photorealism-experiment.md) for reproduction and interpretation.
`;
if(!comparePass&&!environment)writeFileSync('docs/visual-performance.md',report);
const motion=json(dir+'motion/clip.json');
assert.equal(motion.length,96);
const previous=comparePass?json(dir+'iteration1/motion/clip.json'):null;
if(previous)assert.equal(previous.length,motion.length);
const output=dir+(environment?'environment':comparePass?'refinements':'comparison')+'.html';
let template=readFileSync('tools/visual-viewer.html','utf8');
if(comparePass||environment){
  const from=environment?'Previous':'First pass',to=environment?'Updated':'Refined';
  template=template.replaceAll('Original',from).replace('the original view','the '+from.toLowerCase()+' view')
    .replace('Experimental view',to+' view').replaceAll('Experiment',to).replace('→ experiment','→ '+to.toLowerCase())
    .replace('Visual experiment',environment?'Market Street and Lone Peak':'Character refinements');
}
writeFileSync(output,template.replace('/*SLIDES*/',()=>JSON.stringify(slides))
  .replace('/*MOTION*/',()=>JSON.stringify(motion)).replace('/*PREVIOUS*/',()=>JSON.stringify(previous)));
console.log('Verified',assets.length,'assets and',slides.length,'camera pairs. Wrote',output);

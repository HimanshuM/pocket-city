// Validate matched captures, then write the shareable report and an offline comparison viewer.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir='screenshots/fidelity/';
const json=p=>JSON.parse(readFileSync(p));
const comparePass=process.argv.includes('--refinements');
const environment=process.argv.includes('--environment');
const interiors=process.argv.includes('--interiors');
const outdoors=process.argv.includes('--outdoors');
const hike=process.argv.includes('--hike');
const peak=process.argv.includes('--peak');
const people=process.argv.includes('--people');
const pavement=process.argv.includes('--pavement');
const service=process.argv.includes('--service');
const homes=process.argv.includes('--homes');
const access=process.argv.includes('--access');
const resort=process.argv.includes('--resort');
const marina=process.argv.includes('--marina');
const beacon=process.argv.includes('--beacon');
const ruins=process.argv.includes('--ruins');
const coast=process.argv.includes('--coast');
const ocean=process.argv.includes('--ocean');
const lighting=process.argv.includes('--light');
const landscape=process.argv.includes('--landscape');
assert([comparePass,environment,interiors,outdoors,landscape,hike,peak,lighting,ocean,coast,ruins,beacon,marina,resort,access,homes,service,pavement,people].filter(Boolean).length<=1,'Choose one comparison per run');
const original=!comparePass&&!environment&&!interiors&&!outdoors&&!landscape&&!hike&&!peak&&!lighting&&!ocean&&!coast&&!ruins&&!beacon&&!marina&&!resort&&!access&&!homes&&!service&&!pavement&&!people;
const prior=people?'iteration19/':pavement?'iteration18/':service?'iteration17/':homes?'iteration16/':access?'iteration15/':resort?'iteration14/':marina?'iteration13/':beacon?'iteration12/':ruins?'iteration11/':coast?'iteration10/':ocean?'iteration9/':lighting?'iteration8/':peak?'iteration7/':hike?'iteration6/':landscape?'iteration5/':outdoors?'iteration4/':interiors?'iteration3/':environment?'iteration2/':comparePass?'iteration1/':'';
const series=folder=>{
  const baseline=original?'before':prior+folder;
  return {baseline,folder,before:json(dir+baseline+'/report.json'),after:json(dir+folder+'/report.json')};
};
const main=series(people?'people':pavement?'pavement':service?'service':homes?'homes':access?'access':resort?'resort':marina?'marina':beacon?'beacon':ruins?'ruins':coast?'coast':ocean?'ocean':lighting?'light':peak?'peak':hike?'hike':'after'),{before,after}=main;
// Capture the same series from a fresh game on each side to match streaming history.
const macro=environment||interiors?series('macro'):null;
const rooms=interiors?series('rooms'):null;
const outside=outdoors?series('outside'):null;
const settledFarm=marina?series('marina-farm'):null;
const harbourLane=service?series('service-tail'):null;
const extras=lighting?series('lightextra'):null;
const live=json(dir+'benchmark.json');
const assets=['character','surface'].flatMap(k=>json('docs/'+k+'-assets.json'));
for(const item of assets){
  const file=readFileSync(item.local);
  assert.equal(file.length,item.bytes,item.local);
  assert.equal(createHash('sha256').update(file).digest('hex'),item.sha256,item.local);
}
const titles=people?{
  locals:'New faces on Market Street',friends:'Shirts and jackets',promenade:'Walking poses',neighbours:'Afternoon by the bookshop',
  distance:'Across the road',zebra:'Waiting at the kerb',crowd:'By the bike shop',islands:'Neighbouring islands',
  summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',market:'Market Street',
  portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:pavement?{
  walkwayEast:'Walking Market Street',flowerpot:'Bookshop frontage',zebra:'Pedestrian crossing',
  kerbstone:'Kerb and pavers',shopwalk:'Under the awnings',duskWalk:'Market Street at dusk',
  bread:'Bakery delivery yard',islands:'Neighbouring islands',summit:'Harbour Town from the summit',
  harbour:'Harbour Town aerial',market:'Market Street',portrait:'Market Street portrait',
  jungle:'Lone Peak jungle',farm:'Farmland'
}:service?{
  bread:'Market Street bakery',pitches:'Skylights and chimneys',flatdeck:'Palm Avenue café roof',
  flowers:'Coast Road florist',workshop:'Church Street bike shop',shutter:'Palm Avenue hardware store',
  deliveries:'Behind Market Street',quay:'Harbour Lane',closing:'Fish bar at dusk',
  islands:'Neighbouring islands',summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',
  market:'Market Street',portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:homes?{
  gardens:'Coast Road gardens',lane:'Passage off Market Street',porch:'Harbour Lane doorway',
  patio:'Coast Road balcony',border:'Sea View Road flower beds',sidewall:'Hill Road gable',
  palmrow:'Palm Avenue gardens',hillside:'Hill Road garden',evening:'Coast Road at dusk',
  islands:'Neighbouring islands',summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',
  market:'Market Street',portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:access?{
  covegate:'Sunset Cay Hotel to Cove Beach',approachway:'Market Street approach',crosswalk:'Looking back from the marina',
  crescent:'Town Beach from above',parasols:'Lifeguard and dunes',bar:'Town Beach bar',
  baygate:'Azure Bay west gate',azure:'Azure Bay from the water',lagoonwalk:'The Lagoon garden path',
  covewalk:'Palm Cove dune crossing',islands:'Neighbouring islands',summit:'Harbour Town from the summit',
  harbour:'Harbour Town aerial',market:'Market Street',portrait:'Market Street portrait',
  jungle:'Lone Peak jungle',farm:'Farmland'
}:resort?{
  bar:'Town Beach bar',lifeguard:'Lifeguard station',parasols:'Town Beach from the shallows',
  court:'Beach volleyball',sunbeds:'Cove Beach sunbeds',towels:'Lagoon beach',sandcastle:'Sandcastle',
  sundown:'Cove Beach at dusk',seafront:'Sunset Cay Hotel',azure:'Azure Bay',
  islands:'Neighbouring islands',summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',
  market:'Market Street',portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:marina?{
  speedboat:'Speedboat at the berth',gatehouse:'Marina entrance',walkway:'Walkway to the boats',
  marina:'Sunset Cay Marina',berths:'Finger pontoons',cockpit:'At the helm',dinghy:'Rowing boat',
  jetski:'Jet ski',pier:'View from the water',moorings:'Moorings at dusk',
  islands:'Neighbouring islands',summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',
  market:'Market Street',portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:beacon?{
  gallery:'Lantern at sunset',point:'Sunset Point',approach:'Path from the sign',keeper:"Keeper’s cottage",
  entrance:'Lighthouse entrance',spiral:'Spiral staircase',lantern:'Inside the lantern',sweep:'Night watch',
  bank:'Seaward slope',islands:'Neighbouring islands',summit:'Harbour Town from the summit',
  harbour:'Harbour Town aerial',market:'Market Street',portrait:'Market Street portrait',
  jungle:'Lone Peak jungle',farm:'Farmland'
}:ruins?{
  gate:'Castle gate',grotto:'Inside the sea cave',ruins:'Castle from above',
  well:'Courtyard well',keep:'Fireplace and hidden stairs',crypt:'Under the well',
  passage:'Torchlit passage',cave:'From the water',headland:'Castle headland',
  islands:'Neighbouring islands',summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',
  market:'Market Street',portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:coast?{
  bluff:'Limestone ledges',strand:'South beach on foot',headland:'Castle headland',
  shingle:'Along the shingle',cave:'Sea cave',beach:'South beach from the water',
  dunes:'Through the palms',tideline:'Sand and driftwood',strait:'Bridge to Azure Isle',
  islands:'Neighbouring islands',summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',
  market:'Market Street',portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:ocean?{
  strait:'Across the bridge to Azure Isle',sunset:'Sunset from Lone Peak',beach:'South beach',
  surf:'Waterline',headland:'North cliffs',offshore:'Distant coast from Lone Peak',
  islands:'Neighbouring islands',summit:'Harbour Town from the summit',harbour:'Harbour Town aerial',
  market:'Market Street',portrait:'Market Street portrait',jungle:'Lone Peak jungle',farm:'Farmland'
}:lighting?{
  sunset:'Lone Peak at sunset',twilight:'Afterglow',summit:'Morning above Harbour Town',
  footpath:'Forest path',crossing:'Footbridge',cairn:'Summit cairn',jungle:'Lone Peak forest',
  market:'Market Street',afterdark:'Market Street after dark',portrait:'Market Street portrait',
  car:'Car hire',harbour:'Harbour Town aerial',islands:'Neighbouring islands',farm:'Farmland'
}:peak?{
  descent:'Return crossing',crossing:'Bridge approach',landing:'Upper landing',
  ridge:'East ridge',crest:'Last steps',cairn:'Summit marker and cairn',
  footpath:'Forest path',bend:'Fern bank',jungle:'Under the canopy'
}:hike?{
  footpath:'Forest path',trailhead:'Lone Peak trailhead',verge:'Trail surface',bend:'Timber steps',
  crossing:'Footbridge approach',ridge:'Upper ridge',trail:'Hillside',jungle:'Jungle',arrival:'Car hire'
}:landscape?{
  islands:'Coast and neighbouring islands',summit:'Lone Peak summit',harbour:'Harbour Town aerial',
  jungle:'Lone Peak jungle',market:'Market Street',front:'Shopfronts',farm:'Farmland'
}:outdoors?{
  circle:'Harbour roundabout',arrival:'Sunset Cay car hire',market:'Market Street',front:'Balconies and signs',
  lamp:'Street lamp',harbour:'Harbour Town aerial',jungle:'Lone Peak jungle',trail:'Trail hillside',car:'Hire car'
}:interiors?{
  cafe:'Harbour café',books:'Bookshop',bakery:'Bakery counter',shop:'Cycle shop window',
  front:'Harbour façades',market:'Market Street',grove:'Forest floor',
  jungle:'Lone Peak jungle',palm:'Lone Peak palm'
}:environment?{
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
const rows=[],slides=[],framePairs=[];
for(const group of [main,macro,rooms,outside,extras,settledFarm,harbourLane].filter(Boolean))for(const source of [group.before,group.after]){
  assert.equal(source.world,after.world);
  assert.equal(source.gpu,after.gpu);
}
for(const [key,title] of Object.entries(titles)){
  if(comparePass&&!['portrait','player','crowd','market','front','lamp'].includes(key))continue;
  const source=harbourLane&&['quay','closing'].includes(key)?harbourLane:
    settledFarm&&key==='farm'?settledFarm:lighting&&['islands','portrait','jungle','farm'].includes(key)?extras:
    outdoors&&['arrival','circle','trail'].includes(key)?outside:['shop','grove','palm'].includes(key)?macro:['cafe','books','bakery'].includes(key)?rooms:main;
  const a=source.before.views[key],b=source.after.views[key];
  assert(a&&b,'Missing capture for '+key);
  for(const field of ['eye','rotation','fov'])assert.deepEqual(a[field],b[field],key+' '+field);
  if(lighting||ocean||coast||ruins||beacon||marina||resort||access||homes||service||pavement||people){
    assert.equal(a.time,b.time,key+' time');
    assert.equal(a.time,{duskWalk:.743,closing:.765,evening:.76,sundown:.756,moorings:.776,pier:.704,gallery:.735,sweep:.78,sunset:.712,twilight:.763,afterdark:.89}[key]??.41);
  }
  assert.equal(a.times.length,b.times.length);
  assert(a.times.length&&b.calls&&a.calls);
  framePairs.push([avg(a.times),avg(b.times)]);
  const metrics=[ms,fps,v=>v.calls,v=>comma(v.triangles),v=>v.textures,v=>mib(v.visibleMeshBytes)].map(fn=>pair(a,b,fn));
  rows.push('| '+[title,...metrics].join(' | ')+' |');
  slides.push({title,metrics,before:png(source.baseline+'/'+key),after:png(source.folder+'/'+key)});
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
The capture script warms up once, then times ${Object.values(after.views)[0].times.length} renders per frozen view.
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
if(original)writeFileSync('docs/visual-performance.md',report);
if(ocean||coast||ruins||beacon||marina||resort||access||homes||service||pavement||people){
  const start=json(dir+main.baseline+'/profile.json'),end=json(dir+main.folder+'/profile.json');
  assert.deepEqual(start.eye,end.eye);
  for(const run of [start,end]){
    assert.equal(run.preset,'low');
    assert.equal(run.times.length,100);
  }
  const mean=i=>avg(framePairs.map(pair=>pair[i]));
  const added=assets.filter(a=>['runner','visitor','neighbour'].includes(a.id));
  const addedModels=added.reduce((n,a)=>n+a.bytes,0);
  const addedWrappers=people?added.reduce((n,a)=>n+readFileSync('dist/models/'+a.id+'.glb.js').length,0):0;
  const pass=people?'people':pavement?'pavement':service?'service':homes?'homes':access?'access':resort?'resort':marina?'marina':beacon?'beacon':ruins?'ruins':coast?'coast':'ocean';
  writeFileSync('docs/'+pass+'-performance.md',`# ${people?'People of Harbour Town':pavement?'Market Street paving and visibility':service?'Harbour Town shops and roofs':homes?'Harbour Town gardens':access?'Beach paths and gardens':resort?'Beaches and Sunset Cay Hotel':marina?'Sunset Cay Marina':beacon?'Sunset Point Lighthouse':ruins?'Castle ruins and sea cave':coast?'Cliffs and beaches':'Sunset Islands coast'}

Each pair compares \`${people?'1bb53a4':pavement?'e580c52':service?'2eda181':homes?'0dc3c0c':access?'bc90c9e':resort?'efc47ec':marina?'cb604c3':beacon?'38e7045':ruins?'679b314':coast?'b43e3b2':'6854338'}\` with the ${people?'pedestrian wardrobe':pavement?'pavement and visibility':service?'shop and roof':homes?'residential garden':access?'beach path':resort?'resort':marina?'marina':beacon?'lighthouse':ruins?'castle':coast?'cliff and beach':'ocean'} update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day${people?'':pavement?' or 0.743 at dusk':service?' or 0.765 at dusk':homes?' or 0.76 at dusk':access?'':resort?' or 0.756 at dusk':marina?', 0.704 in the evening or 0.776 at dusk':beacon?', 0.735 at sunset or 0.78 at night':coast||ruins?'':', or 0.712 at sunset'}. Both builds
finish loading distant terrain before each measurement.${resort||access||homes||service||pavement||people?' Both farm views wait for the vegetation queue to finish.':marina?' The farm pair runs separately in fresh sessions after the vegetation queue finishes.':''}
${service?'Harbour Lane and the fish bar run together in a fresh browser for each build.\n':''}
| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

After one warmup, each view ran ${after.views.harbour.times.length} timed renders with
synchronous readback. Weighting each view equally, mean time went from
${mean(0).toFixed(1)} to ${mean(1).toFixed(1)} ms. The browser first reported world
readiness at ${pair(before,after,v=>(v.ready/1000).toFixed(2))} seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| ${[ms,fps,low,v=>v.calls,v=>comma(v.triangles)].map(fn=>pair(start,end,fn)).join(' | ')} |

The browser used ${after.gpu}. Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

${people?`The three additional adult GLBs occupy ${mib(addedModels)} MiB and the
offline wrappers occupy ${mib(addedWrappers)} MiB. A session uses one copy.
Geometry and maps are shared across each model's skeleton pool.
The three models contain 24 maps with 6,881,280 pixels in total.
If all are resident as RGBA8 with mipmaps, they use about 35 MiB.
The detailed character limits remain one, three and six on Low, Medium and High.
Close-up groups and the distant row are staged to compare the same positions.
The crossing and normal street views use the simulation.`:''}${people?'':pavement?'The paving uses the existing surface shader and the planters share the garden textures. The renderer keeps a CPU copy of the variable index ranges for town details. Mesh MiB counts the visible GPU buffers, including geometry skipped on this frame.':service?'The shop fittings share one locally generated 1024 × 1024 texture sheet, about 5.33 MiB in RGBA with mipmaps. The sheet uses no separate asset files.':homes?'House trim, paving, rails, porch lights and flowers reuse existing materials and the local plant sheet.':access?'The paths and dune planting share terrain, wood and foliage materials. The local script grew by 6,361 bytes.':resort?'The beach furniture and hotel details share the existing prop and light batches.':marina?'The docks and boats share one material and reuse existing surface noise and sky colours.':beacon?'The tower and cottage share a material. Rock and foliage batches reuse the island textures.':ruins?'The walls, cave, and masonry use existing textures. The castle has a separate foliage mesh.':coast?'Shoreline details share the terrain and foliage meshes.':'The wave and shelf textures are generated locally and shared between the two sea meshes.'}${people?'':' The update adds no downloads or render passes.'} Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for ${coast||ruins||beacon||marina||resort||access||homes||service||pavement||people?'':'the texture sizes, '}limitations and reproduction steps.
`);
}else if(lighting){
  const start=json(dir+main.baseline+'/profile.json'),end=json(dir+main.folder+'/profile.json');
  const repeat=json(dir+main.folder+'/repeat/profile.json');
  const mean=i=>avg(framePairs.map(pair=>pair[i]));
  const change=100*(mean(1)/mean(0)-1);
  const runs=[start,end,repeat];
  for(const v of runs){
    assert.deepEqual(start.eye,v.eye);
    assert.equal(v.preset,'low');
    assert.equal(v.times.length,100);
  }
  writeFileSync('docs/lighting-performance.md',`# Light on Sunset Cay

Each row compares the previous build (\`467926d\`) with the new lighting.
Both sides use Medium at 960 × 540 in the new world with all experimental
art and clear weather. The gallery checks camera positions, orientations,
fields of view and times. Sunset, afterglow and night use 0.712, 0.763 and
0.89 of the day. The remaining views use 0.41.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

The browser used ${after.gpu}. Each view has one warmup and
${after.views.sunset.times.length} timed renders with synchronous readback.
Weighting each view equally, mean render time was ${mean(0).toFixed(1)} → ${mean(1).toFixed(1)} ms
(${change>=0?'+':''}${change.toFixed(1)}%). ${framePairs.filter(([a,b])=>b>a).length} of the ${framePairs.length} views took longer.
The first capture session reached world readiness in
${pair(before,after,v=>(v.ready/1000).toFixed(2))} seconds, one navigation each.
Short software-rendered samples vary with host load and streaming. They cannot
predict hardware frame rates. Neither the integrated Radeon nor the M3 was tested.

## Live game on Low

At car hire the game ran 10 warmup frames and 100 measured frames per run
at 480 × 270 with 75% render scale. Each frame advances the simulation by
1/60 second, renders and waits for pixel readback. The final camera matched.
The slowest frame determines the 1% low. This exercises the sky and water
changes. Low skips the film shader and shadow maps.

| Build | Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|---|
${runs.map((v,i)=>'| '+[['Previous','Lighting','Lighting repeat'][i],ms(v),fps(v),low(v),v.calls,comma(v.triangles)].join(' | ')+' |').join('\n')}

The previous build was measured in isolation after discarding a run that
overlapped with browser tests. Both lighting runs are shown. Distant terrain
loads over multiple frames, so the final triangle counts can differ even
when the camera matches. This test measures the whole game. It cannot
isolate the cost of the lighting shaders.

## Rendering cost on Medium

The film shader reads scene depth once for distance and up to eight more
times for nearby shadows. The resolved depth-stencil attachment is now a
sampleable texture. At this resolution its 24 depth and 8 stencil bits
occupy about 1.98 MiB in place of the corresponding renderbuffer. There is
no new scene render, full-screen pass or art download. Calls and triangles
include all passes. Texture counts include previously visited views. Mesh
MiB measures distinct visible geometry buffers. Total GPU memory was
unavailable. See the [experiment notes](photorealism-experiment.md) for
controls, limitations and capture commands.
`);
}else if(peak){
  writeFileSync('docs/peak-performance.md',`# Lone Peak on foot

The left side uses the first trail pass (\`542b453\`). The right side includes
the timber landings, stonework and understory changes. Both use all experimental
art in the new world at 960 × 540 on Medium, at the same time in clear weather.
The gallery checks camera positions, orientations and fields of view for equality.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

The browser used ${after.gpu}. These are software renders, with one warmup and
${after.views.crossing.times.length} timed frames including pixel readback per view.
Short timings vary with host load and streaming. They do not estimate play speed
on the integrated Radeon or M3. The original [live benchmark](visual-performance.md)
predates this pass. First observation of world readiness took
${pair(before,after,v=>(v.ready/1000).toFixed(2))} seconds, one navigation each.

Calls and triangles include all render passes. Mesh MiB counts distinct buffers
of visible objects. Texture counts include previously loaded views. The low plants
share the forest leaf texture and the rocks use the existing terrain material.
There are no new asset files. Total GPU memory, including textures and driver
allocations, was unavailable.

See the [experiment notes](photorealism-experiment.md) for reproduction steps.
`);
}
if(hike){
  const scans=assets.filter(item=>item.category==='terrain');
  writeFileSync('docs/trail-performance.md',`# Lone Peak trail and ground cover

Both captures use the new world with all experimental art enabled. The left
side is the previous landscape build (\`a25050b\`). The right includes the
reworked trail. The comparison checks each camera position, orientation
and field of view. Six cameras follow the trail itself. The other three
show the jungle, nearby hillside and Sunset Cay car hire.

The renderer was ${before.gpu}. These are software renders at 960 × 540
on Medium in clear weather at 0.41 of a day. Each camera has one warmup
and ${after.views.footpath.times.length} timed renders including readback.
Streaming and system load affect these short runs. Neither the integrated
Radeon nor the M3 has been measured.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

Triangles and calls include all render passes. Mesh MiB counts unique
buffers on visible scene objects. Textures include resources retained from
earlier views. The three new 768 × 768 scans occupy
${comma(scans.reduce((sum,item)=>sum+item.bytes,0))} JPEG bytes. Their RGBA8
storage with mipmaps is approximately 9 MiB. Mesh storage excludes these
textures, render targets, skeletons and driver overhead. First observation
of world readiness took ${pair(before,after,v=>(v.ready/1000).toFixed(2))} seconds,
one navigation each.

See the [experiment notes](photorealism-experiment.md) to reproduce the walk
and the [full comparison](visual-performance.md) for the original game baseline.
`);
}
if(landscape){
  const priorRun=json(dir+'iteration5/profile.json'),now=live.all;
  assert.deepEqual(priorRun.eye,now.eye);
  assert.equal(priorRun.preset,now.preset);
  assert.equal(priorRun.times.length,100);
  const run=[ms,fps,low,v=>v.calls,v=>comma(v.triangles)].map(fn=>pair(priorRun,now,fn));
  const cuts=Object.keys(titles).map(k=>100*(1-after.views[k].triangles/before.views[k].triangles));
  const terrain=v=>comma(v.groups['island distance'].triangles+v.groups['world distance'].triangles);
  writeFileSync('docs/landscape-performance.md',`# Distant scenery and rendering cost

These pairs compare the previous outdoor pass (\`6c3b6a5\`) with the new landscape
pass. Both use \`world=new&visuals=all\`. The renderer was ${before.gpu}.
Neither the Ryzen integrated Radeon nor the M3 was available for measurement.

## Starting view in motion

Both builds advance the full game by 1/60 second per frame on Low at 480 × 270
and 75% render scale. After 10 warmup frames we measure 100 frames including
pixel readback. The 1% low is based on the single slowest frame. The last
camera position matches. Streaming progresses on a time budget, so the
number of completed tiles can differ. These are separate software runs.

| Mean ms | Mean FPS | 1% low FPS | Last frame calls | Last frame triangles |
|---|---|---|---|---|
| ${run.join(' | ')} |

One extra untimed render at the end attributed ${pair(priorRun,now,terrain)} triangles
to the island and world terrain batches. This excludes nearby tiles and the
separately instanced jungle. The full comparison against the original art is
in [visual performance](visual-performance.md).

## Fixed cameras

Each pair uses the same camera position, orientation and field of view at
960 × 540, Medium, clear skies and 0.41 of a day. Both builds visit the same
13 views in order. Measurements include pixel readback and ${after.views.market.times.length} renders
after one warmup. These short samples vary with system load. Triangle counts
include all passes. The coast, summit and harbour views submitted
${cuts.slice(0,3).map(n=>n.toFixed(1)+'%').join(', ')} fewer triangles respectively.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

Mesh MiB counts unique buffers on visible scene objects, including the extra
indices used to draw across the angle boundary. It excludes driver overhead,
skeletons, render targets and textures. The generated 512 × 128 tree sheet
with mipmaps and 1024 × 1024 single-channel shade map together need about
1.33 MiB. Texture counts include retained resources from earlier views.
See the [experiment notes](photorealism-experiment.md) for reproduction.
`);
}
if(outdoors)writeFileSync('docs/outdoor-performance.md',`# Sunset Cay outdoor comparison

Each pair compares the previous experimental build (\`09c7886\`) with the updated
outdoors. Both use all visual categories. Cameras, orientations and fields of view
match. The street and landscape views use the regular capture sequence. Car hire,
the roundabout and the trail use a separate browser session on each build.

The renderer was ${before.gpu}. Each view uses Medium at 960 × 540 in clear weather
at 0.41 of a day. Times include pixel readback for ${after.views.market.times.length} renders after one warmup.
Short software renders vary with host load and streaming. Neither target GPU was measured.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

Counts include all render passes and textures retained from earlier views. Mesh MiB
estimates visible geometry buffers and excludes textures, driver overhead, skeletons
and render targets. The shared 1024 × 1024 plant texture adds approximately 5.33 MiB
with RGBA8 mipmaps. The shadows and ferns reuse that texture.

See the [full comparison](visual-performance.md) for live frame times, startup and
storage compared with the original art. The [experiment notes](photorealism-experiment.md)
describe how to reproduce these captures.
`);
if(interiors)writeFileSync('docs/shop-performance.md',`# Harbour Town and Lone Peak

Each pair compares the previous visual experiment (\`5360278\`) with the new interiors,
wall finishes and vegetation. All seven visual categories were enabled on both builds.
The renderer was ${before.gpu}. These are software measurements. The two reference
GPUs remain untested.

Each scene uses a fixed 960 × 540 camera on Medium with clear weather at 0.41 of a day.
We took one warmup frame and ${after.views.market.times.length} timed samples with pixel readback.
The shop interiors, other close-ups and main views each start their own browser session
in the same order for both builds. Camera positions, rotations and fields of view match.
Streaming, shader compilation and host load can still affect the results.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
${rows.join('\n')}

Calls and triangles count every pass. Texture counts include earlier scenes in the
session. Mesh storage estimates visible buffers, excluding textures, render targets,
skeletons and driver overhead. The new shop artwork uses a 2048 × 1024 shared texture
and a 512 × 512 single-channel floor shade map. They require approximately 10.9 MiB
including mipmaps on the artwork, assuming 8-bit channels. Actual GPU allocations
were unavailable. All new artwork is generated locally without additional downloads.

The [full comparison](visual-performance.md) includes the live 100-frame test against
the original game, loading times and storage. See the [experiment notes](photorealism-experiment.md)
for reproduction and limitations.
`);

const motion=json(dir+'motion/clip.json');
assert.equal(motion.length,96);
const previous=comparePass?json(dir+'iteration1/motion/clip.json'):null;
if(previous)assert.equal(previous.length,motion.length);
const output=dir+(people?'people':pavement?'pavement':service?'service':homes?'homes':access?'access':resort?'resort':marina?'marina':beacon?'beacon':ruins?'ruins':coast?'coast':ocean?'ocean':lighting?'light':peak?'peak':hike?'hike':landscape?'landscape':outdoors?'outdoors':interiors?'interiors':environment?'environment':comparePass?'refinements':'comparison')+'.html';
let template=readFileSync('tools/visual-viewer.html','utf8');
if(!original){
  const from=comparePass?'First pass':'Previous',to=comparePass?'Refined':'Updated';
  template=template.replaceAll('Original',from).replace('the original view','the '+from.toLowerCase()+' view')
    .replace('Experimental view',to+' view').replaceAll('Experiment',to).replace('→ experiment','→ '+to.toLowerCase())
    .replace('Visual experiment',people?'People of Harbour Town':pavement?'Market Street paving and visibility':service?'Harbour Town shops and roofs':homes?'Harbour Town gardens':access?'Beach paths and gardens':resort?'Beaches and Sunset Cay Hotel':marina?'Sunset Cay Marina':beacon?'Sunset Point Lighthouse':ruins?'Castle ruins and sea cave':coast?'Cliffs and beaches':ocean?'Sunset Islands coast':lighting?'Light on Sunset Cay':peak?'Lone Peak on foot':hike?'Lone Peak trail':landscape?'Island landscapes':outdoors?'Outdoors on Sunset Cay':interiors?'Shops and forest floor':environment?'Market Street and Lone Peak':'Character refinements');
}
writeFileSync(output,template.replace('/*SLIDES*/',()=>JSON.stringify(slides))
  .replace('/*MOTION*/',()=>JSON.stringify(motion)).replace('/*PREVIOUS*/',()=>JSON.stringify(previous)));
console.log('Verified',assets.length,'assets and',slides.length,'camera pairs. Wrote',output);

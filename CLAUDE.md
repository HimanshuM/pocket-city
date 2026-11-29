# Pocket City

A small open-world sandbox game that runs in the browser. You walk around a stylized low-poly city, get into any car and drive, with traffic, pedestrians and a day-night cycle. The city streams in around the player in blocks, so it can keep growing.

## The goal

The long-term aim is a game that *feels* like a GTA-style open world: good-looking, alive and fun to drive around in. It is deliberately smaller and stylized, not photoreal. **Visuals and free-roam gameplay come first.** Story, missions and NPC dialogue come later, so don't build them unless asked.

## Who you're working with

- The owner is a **complete beginner** at game development and is learning as we go. Explain changes in plain language, briefly: what you changed, why, and how to see it in the game. Avoid jargon, or define it the first time you use it.
- Make **small, playable steps**. After every change the game must still load and run. Prefer a working small feature over a half-finished big one.
- The owner's PC is **modest** (it can't run GTA 6). Treat performance as a feature, not an afterthought (see "Performance budget" below).
- Commit with git after each working step, with a clear message, so it's easy to roll back.

## How to run it

- Simplest: open `index.html` directly in Chrome or Firefox.
- Better (needed once there are multiple files): from this folder, run `python3 -m http.server 8000` and open http://localhost:8000.
- Debug handle in the browser console: `window.pocketCity`, which exposes `player`, `chunks`, `traffic`, `peds`, `freeCars`, `interact()` and `setTime(0..1)` and `setRain(true/false)`. For example, `pocketCity.setTime(0.9)` jumps to night.
- Controls: WASD/arrows to move or drive, mouse to look (click to lock the pointer), Shift to run, Space to jump or handbrake, E to enter/exit a car, hold T to fast-forward time, G to toggle graphics quality, H for help, M to mute, hold 2 for the horn, R to toggle rain. On touch screens there's a left joystick, right-side drag to look, and Car/Run buttons.

### Checking your work

When you change something visual or behavioural, verify it actually works. Don't stop at "the code looks right":

- Run the game with headless Chrome via Playwright. Use the flags `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, so WebGL works without a GPU. Then take screenshots and look at them. Save screenshots in `screenshots/`, which is gitignored, never anywhere else in the project.
- Use `window.pocketCity` to teleport the player, enter a car, or set the time before taking a screenshot.
- Check the console for errors. A single exception in the frame loop freezes the game.
- Software rendering is very slow (~5 fps), so don't judge performance from it. Count draw calls with `renderer.info.render.calls` instead.

## Current tech

- One file, `index.html`, about 585 lines, with HTML, CSS and JS together.
- **Three.js r128**, loaded as a global `THREE` from `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`. No build step and no npm.
- Newer Three.js versions changed APIs (e.g. color management, `outputEncoding` → `outputColorSpace`, removal of the UMD build). Don't upgrade casually. If we upgrade, do it as part of moving to Vite + npm + ES modules (see roadmap), and recheck colors and lighting afterwards.

## Code map (sections of index.html, marked with `/* ---------- name ---------- */`)

| Section | What it does |
|---|---|
| world constants | Sizes, stream radius, seed, day length, color palettes, RNG helpers |
| renderer, scene, camera | WebGL renderer, fog, hemisphere and sun lights, gradient sky dome shader, stars |
| textures | Canvas-drawn facade texture (windows + an emissive night-window map) and road texture (lane dashes, crosswalks) |
| geometry builder | `GB` class: collects many boxes into one BufferGeometry with vertex colors |
| chunks | Block generation (`city`, `park`, `townSquare`), streaming load/unload |
| collision | Circle-vs-box and circle-vs-car pushes |
| cars | Car model, parked/free cars, traffic AI on the lane grid |
| people | Blocky person model with walk animation, pedestrians on sidewalk loops |
| player | Walking, driving physics, enter/exit car |
| day and night | Time of day → sky colors, sun/moon, window glow, lamps, headlights |
| camera | Third-person orbit camera with wall avoidance and auto-follow when driving |
| input | Keyboard, pointer lock mouse, touch joystick and buttons |
| HUD and minimap | Clock, speed, streaming stats, rotating round minimap |
| boot | Initial chunks, starter car, traffic, pedestrians, main loop |

## World layout and conventions (important, easy to break)

**Units and axes:** 1 unit = 1 metre. Y is up. The ground is at y = 0 and sidewalks/lots are raised to y = 0.2.

**Blocks ("chunks"):**
- `CH = 80`. Chunk `(cx, cz)` covers x ∈ [cx·80, (cx+1)·80] and z ∈ [cz·80, (cz+1)·80]. Its centre is `((cx+0.5)·80, (cz+0.5)·80)`, and everything inside a chunk is built in *local* coordinates around that centre.
- Roads run along every line x = k·80 and z = k·80, so every chunk edge is a road centre line. Roads are 12 m wide (`ROADW = 6` each side).
- Local layout from the chunk centre outward:
  - buildings within ±30 (`BLD`)
  - pedestrian path loop at ±32
  - street trees at ±33, lamps at the corners at ±32.8
  - curb/lot edge at ±34 (`LOT`)
  - parked cars at ±35
  - traffic lane centres at ±37 (i.e. 3 m from the road centre)
- Streaming: chunks within `R = 3` of the player's chunk are loaded, nearest first, at most 2 per frame. Chunks farther than `R + 1` are unloaded and their geometry is disposed.
- **Determinism:** a chunk is generated from `rng(hash2(cx, cz))`, available as `k.r`. The same chunk always regenerates the same way. Use only `k.r` inside generators, never `Math.random` or `R0`. Adding or removing `r()` calls changes the city layout, which is fine, but be aware of it. `R0` is the runtime RNG for traffic, pedestrians and other things that may differ every visit.
- **Districts:** `districtAt(cx, cz)` returns `downtown`, `city`, `residential` or `industrial`. Downtown is a fixed circle around the spawn; elsewhere the map is split into irregular regions of about 4 × 4 blocks (nearest random centre point), and industrial is kept at least 5 blocks from the centre. `makeChunk` picks the generator from it (`city`, `residential`, `industrial`, or sometimes `park`), and the minimap colours blocks by type.
- **Coast (`js/coast.js`):** block row `COAST_CZ = 4` is the shore and every row south of it is sea, so the city is endless except to the south. The road along the shore row's north edge (z = 320) is the seaside road. Shore blocks are `beach` or `promenade` (`shoreType(cx)`, in pairs of blocks) and span the full 80 m width, covering the road stubs between them. Sea level is y = −0.8: the water is one big plane that follows the player, and the city's ground plane is clipped away south of `COAST_Z`. `groundY` asks `coastY` there, so beaches slope into the water and you can wade out to the buoy line. Promenades have a solid railing, and rocks separate a beach from a neighbouring promenade. Traffic never takes a road south of the seaside road. Shore blocks have no pavement loop (`ch.peds` is false); people there walk straight lines instead (see Pedestrians).
- **Curvy lanes** (`js/lanes.js`): the main streets stay a grid, but some blocks get winding lanes joining their street edges: 35% of residential blocks (`laneHouses`: crescent, S-bend, corner sweep, cul-de-sac or loop drive), half the parks (`parkDrive`) and 18% of city/downtown blocks (`lanePlaza`: a paved plaza with towers fitted round the lane). A layout in `LANE_SHAPES` is a list of pieces: `{cp}` control points for a curve (`laneCurve`, Catmull-Rom) or `{ring: [x, z, r]}` for a ring road (`laneRing`, a closed line). `buildLane` turns it to a random side and draws each piece (`drawLane`: a 7 m strip at y 0.26 with edge lines, a dashed centre line and lamps). Rings are drawn first. Pieces that join a ring sit one layer higher and are trimmed to end just inside the ring's outer edge, with no markings inside the ring, so the ring's edge line gets a clean gap and its centre line carries on. Rings keep their lamps off the joining pieces (`avoid`). Where a piece reaches the lot edge, a 2.2 m sloped ramp (a dropped kerb, `slopeQuad`) runs out over the kerb down to the street, widening a little. Ring middles get `ringMiddle` (a planted island, or a green or plaza with a fountain) and are reserved via `ringKeep`. Every centre line goes into `k.lanes`/`ch.lanes` (world coords) for the minimap. Anything placed in such a block must check `laneClear`/`lanesDist` so it stays off the lanes, including street trees (`laneStreetTrees`) and the street-side parked cars in `makeChunk`. Traffic and pedestrians don't use lanes; you can drive them.
- **Cars inside a block** (e.g. on a driveway): create them in the generator with `makeCar` + `placeCar` (world coordinates, `k.ox + lx`) and push them to `k.cars`. They become the chunk's parked cars, so they can be driven and are removed when the chunk unloads.
- **Hand-built blocks:** `CUSTOM['cx,cz'] = k => { ... }` overrides the generator for that chunk. `'0,0'` is the town square where the player spawns. This is the main way to add designed landmarks. Landmarks live in `js/landmarks.js`: Pocket Tower `'1,-1'` (tallest building, red light on the spire), City Hall `'-1,0'` (faces the square), Stadium `'3,-2'` (walk or drive in through the end entrances).

**Building geometry:** `k.B` (buildings, facade texture), `k.P` (props, vertex colors only) and `k.G` (things that glow at night) are `GB` builders. Each becomes one mesh per chunk.
- `GB.box(x, yBottom, z, sx, sy, sz, color, wall)`: **y is the bottom**, not the centre. Bottom faces are skipped.
- `k.G` boxes use their own colour as a tint on the night glow: white for normal lamps, other colours for coloured lights (e.g. the tower's red warning light).
- `GB.roof(x, yBottom, z, sx, sy, sz, color, alongX, gableColor)`: a sloped gable roof (triangular prism), ridge along x if `alongX`, else along z. `GB.quad` adds a single face.
- With `wall` set, the faces get facade UVs. `wall` is `true` (classic) or a style name from `FACADES` in `js/textures.js`: `'classic'`, `'glass'`, `'brick'`, `'ribbon'`, `'deco'`, `'house'`. Every tile is 4 × 4 window bays; one bay is 4 m wide × 3.5 m tall, so a floor is 3.5 m.
- All styles live in one **facade atlas** image (4 × 2 tiles, 2 slots free) plus a matching night-window image, so a chunk still has a single building mesh whatever styles it uses. The style travels in the UV as `u + style × 64`, and a small shader patch on `facadeMat` (`onBeforeCompile`) turns it into the right tile. To add a style: add a name to `FACADES` and a painter in `makeFacade`. Keep walls light-coloured in the painter, because the building colour tints them.

**Collision:**
- Every solid thing in a chunk is registered with `solid(k, lx, lz, halfX, halfZ, height)`, which stores `[minX, minZ, maxX, maxZ, height]` in world coordinates in `chunk.boxes`.
- Anything you add that should block the player or cars, or stop the camera from going through it, needs a `solid(...)` call.
- The player is a circle of radius 0.4. A car pushes as three circles (radius `hw + 0.05`) along its length. Other cars are oriented boxes with their type's half extents `hw × hl`.

**Heading convention (used by player, cars, people):**
- Models face local −z. `object.rotation.y = h`.
- forward = (−sin h, −cos h), right = (cos h, −sin h).
- From a direction (fx, fz), compute `h = atan2(-fx, -fz)`.

**Traffic:**
- Traffic drives on the right. For a direction `d = (dx, dz)`, the lane centre is the road centre line plus `right(d) * 3`, where `right(d) = (-dz, dx)`.
- A car's mode is either `road` (driving between junctions, distance `s` from 6 m past the last junction) or `turn` (a quadratic Bezier through the junction).
- At each junction it picks straight (50%), left or right.
- **Seeing the way ahead:** each car picks its turn at the next junction when it enters a street (`chooseNext`), so its whole path is known. Every frame `firstHit` samples points along that path (`pathAhead`: street, junction curve, next street) and finds the first obstacle (you, your car, a car left in the road, or traffic), using real car sizes (`obbDist`). `gap` is the free road ahead of the front bumper. Traffic never drives through other cars. The only exception: a car stuck for 3.5 s may pass through a turning car that is itself stuck behind traffic inside a junction (`c.bk === 'car'`, a gridlock). Something held up by you or a parked car is never driven through.
- **Going around things:** held up for 1.5 s mid-block by something that isn't moving and isn't traffic (you, your car, a car left in the road), a car overtakes through the oncoming lane (`c.lo` slides 0 → 6 m at 4 m/s) if `oncomingClear` (70 m past the obstacle). It pulls back in once its rear is past the obstacle's front (`passEnd`), and that point plus ~4 m must come before the stop line (or 14 m before an unsignalled junction). Otherwise it waits: an obstacle within ~20 m of a light just gets queued behind. A car still pulling back in ignores the light until it's back in its lane (`c.lo < 0.5`). Oncoming traffic that meets an overtaker in its lane stops ~10 m short to give it room. If something stands *in* a junction, the car tries another exit whose path is clear, on the approach or just after starting its turn. Otherwise it queues. Recycled traffic never spawns on top of a free car or you.
- **Traffic lights** (`js/signals.js`): every junction north of the coast has a signal head on each corner's street-lamp pole, facing the traffic that drives up to it on its right. `signalAt(nx, nz, ew)` gives `'g'`, `'y'` or `'r'`: a 28 s cycle per junction (north-south green 10 s, yellow 2.5 s, then all-red; east-west the same, half a cycle later), offset per junction. Lower on each pole are two small **walk signals**, each facing across one road. `walkAt(nx, nz, ew)` gives `'w'` (walk: from 0.5 s after that road's traffic gets red, for 6.5 s), `'f'` (flashing orange: finish crossing, don't start; ends 2 s before that road's green) or `'d'` (don't walk). The lit lamps of all heads are one instanced mesh with per-instance colour (`updateSignals`). Traffic stops at the line (`CH − 16.2 − hl` along the segment) on red, and on yellow if it can stop; otherwise it commits (`goJ`) and goes. Cars waiting at a light (`waitLight`) or queuing behind one in the same lane and direction (`queued`) don't count as stuck, but anything waiting over 30 s may unstick. The player can run reds.
- Traffic cars are recycled when they get too far from the player.

**Cars the player can use:**
- Any car can be entered: traffic, parked or "free". A car's `src` says which list owns it, and `detach()` removes it from that list.
- **Car types** (`CAR_TYPES` in `js/cars.js`): sedan 122 km/h, hatchback 105, sports 148, van 95, pickup 110. Each type has its own body (`build`), size (`hw`/`hl`, used for collisions and getting out), wheels (`wr`/`wx`/`wz`; the shared wheel instance is scaled to `wr`), handling (`top` in m/s, `accel`, `steer`, `grip`), engine `pitch` and camera distance (`cam`). Every car keeps its type as `c.T`. `makeCar(col, type)`; traffic and parked cars use `pickCarType(r)` (`CAR_MIX`; sports cars are rare). On the throttle, acceleration fades as `1 − (v/top)^4`, so each car settles exactly at its top speed; air drag applies only when coasting.
- **Car body springs** (player's car): the car object follows the ground and `rig` (the body) lags on springs. `sy/svy` is the vertical bounce and `pa/pw` the nose pitch from acceleration. `wsteer` is the front-wheel angle (player: from steering; traffic: from how fast it's turning).
- **Drift** (player's car, `drive()`): `c.v` is forward speed and `c.vl` sideways speed (+ = right). Turning keeps momentum, so sideways speed appears, and tyre grip removes it: high normally, lower at high speed, very low with the handbrake. Hitting things uses the full velocity: bounce on a hard hit, slide along on a scrape. Tyre marks (`layTyreMarks`) are one instanced mesh of the latest 600 strips, laid 0.14 m above `groundY` so they sit on lawns, plazas and the pitch.
- **Driving camera** (`updateCamera`): after 1.2 s without mouse look, it swings behind the car, 60% of the way toward the actual direction of travel during a slide, catching up faster at speed. At speed it also sits lower, pulls back, widens the FOV, and looks a few metres ahead of the car. (A high-speed camera rumble was tried and removed: it fought with the speed blur.)
- **Speed blur** (`renderFrame` in `js/renderer.js`): above ~78 km/h the frame is rendered into `blurRT` (multisampled on WebGL2, so edges stay smooth) and drawn to the screen through a 20-sample zoom blur, with an extra notch above 121 km/h; full strength only at the sports car's 148 km/h. Streaks radiate from the horizon point ahead (uv 0.5, 0.56), with a minimum length so things near that point blur too. The only sharp area is a circle around the player's car where it appears on screen (`carUv`/`carRad`, projected each frame, a 2.2 m radius). A per-pixel jitter hides banding. Below that speed it renders straight to the screen at no extra cost. Always render through `renderFrame()`, not `renderer.render`.
- **Bloom** (`renderBloom` in `js/renderer.js`, high quality only): when on, the frame always goes through `blurRT`. A bright pass (4 taps, soft threshold `bloomThr`) writes a quarter-size image, which is blurred (separable 9-tap gaussian), copied to eighth size and blurred twice more for a wide glow. The final pass (`blurMat`, which also does the speed blur) adds both on top, scaled by `bloomAmt`. `updateSky` sets them: gentle with a high threshold by day (0.15, 0.95), stronger at night (0.5, 0.64). `fsPass(material, target)` draws one full-screen pass. Low quality skips bloom entirely, so the frame goes straight to the screen again.
- **Sound** (`js/audio.js`): everything is made with the Web Audio API, with no audio files. The engine is a soft custom wave (a few harmonics, not a sawtooth or square, which sounded harsh in earphones) plus a sine sub, through a gentle low-pass filter (no resonance, under ~1 kHz). Fake gears (`GEARS`) set the revs. Everything goes through a compressor that limits peaks. The tyre screech is band-passed noise that rises with `c.vl`. `carThud(s)` plays crashes and car doors. Horns are twin-tone (392 + 494 Hz × the car type's `pitch`, soft harmonics, low-pass 1.8 kHz): `carHorn(pos, pitch, double)` for traffic (quieter with distance, panned left/right), and `updateHorn` for the player's horn while key 2 / the Horn button is held. Traffic held up by you or a car left in the road (`c.bk`) honks after ~2.5–4.5 s, then every 3–8 s. It doesn't honk while its own light ahead is red or yellow (you're probably waiting at it too), or while you're queued behind a traffic car (`youAreQueued`). If you sit through a green, they honk. The `AudioContext` starts on the first click or key press (`initAudio`), because browsers block sound before that. Mute is saved in `localStorage`. Headless tests can't hear, so check levels with an `AnalyserNode` on `master`.
- A car the player leaves becomes a "free" car (teal dots on the minimap). Free cars are removed when more than 460 m away.

**Pedestrians** (`js/people.js`):
- **Drawn with instancing:** pedestrians (`MAXP = 72`) are not separate meshes. `makePed` returns just an invisible `Object3D` (position, heading, visibility) plus limb angles and colours, and `drawPeds()` writes every person into five shared `InstancedMesh`es (`CROWD`: torso, head, hair, legs, arms) with per-instance colours. The whole crowd is 5 draw calls. It has its own material (`crowdMat`): three.js r128 won't switch a material shared with ordinary meshes over to instance colours. The player still uses the normal `makePerson` model.
- **Where people are:** `spawnPed` picks a block within 2 of the player, weighted by `pedWeight`: downtown 1, city 0.5, residential 0.25, industrial 0.12, the shore 0.85 by day (much less at night).
- **Shore paths:** shore blocks have no loop, so people there walk a straight line along x (`p.ln` = local z, `p.lk` = kind; `null` on a loop): `walk` (the paved walkway, any shore block), `prom` (the sea side of a promenade) or `sand` (the beach near the waterline). The lines are placed to miss the palms, lamps, benches and umbrellas, because people don't check solid boxes. At a block's end they walk on into the next shore block if it has the same kind of path (`lineOk`), else turn back. `pPos`/`pOut` give a point on either kind of path.
- Each person walks the pavement loop around a block (`pathAt(s)`, s = 0..256, ±32 m from the block centre), with a sideways offset `lat` (+ = toward the street, `pathOut(s)`).
- They look 0.7 m and 1.4 m ahead (`pedSpotFree`: you, your car, any car nearby, other people). If something is in the way they step aside: back to the line if it's clear, else to their own right (so people pass each other naturally), else left, else onto the kerb. If the whole pavement is blocked they wait, and turn around after 2 s.
- They panic and hurry when a car comes at them fast, get knocked aside by a moving car, and jump and hurry when you honk nearby (`hornOn`).
- You can't walk through them: `walk()` pushes you out of anyone closer than 0.72 m.
- **Crossing roads:** passing a pavement corner (s = i·64, `CORNERS`), a person sometimes (40%) crosses to the next block on the zebra, if that junction has lights and the next block has pavements (`startCross`). The crossing state `p.cr` is a straight 16 m line from corner to corner (`u` along it, `w` sideways within the zebra, kept clear of the lamp post). They walk to the kerb, wait for `walkAt === 'w'`, cross (faster once it flashes), then join the far block's loop (`crossStep`). Jumps between the walking line and the crossing are smoothed through `offx/offz`. They step around things on the zebra like on the pavement; blocked for 2.5 s at the kerb or 4 s on the road, they turn back.
- **Traffic gives way:** `updateTraffic` collects everyone out on a crossing (`_cross`), and `firstHit` stops a car ~1.6 m short of anyone near its path, including cars turning into that road (`c.bk = 'ped'`). That doesn't count as stuck, doesn't honk or overtake, and cars queued behind it count as queued.

**Weather** (`js/weather.js`): `rain` (0..1) eases toward `rainTarget` over ~20 s; showers come and go on a timer (dry 4–10 min, rain 2–5 min) and `setRain(on)` / the R key switch it. `wet` soaks up with the rain and dries over ~2.5 min. `updateWeather` runs after `updateSky` and `updateCamera` and adjusts what they set: a greyer sky, closer fog (`scene.fog` near/far), dimmer sun and hemisphere light, no stars or sun glow, a shinier `groundMat`. The drops are one `LineSegments` of `RAIN_N` streaks in a 50 × 30 × 50 m box that moves with the camera; falling and wrapping happen in the vertex shader (only the time and camera position are sent). Low quality draws 45% of them. **Splashes** are one instanced mesh of `SPL_N` flat quads (rings that grow and fade, with a small drop at the start). Each slot replays its splash at a new random spot within 18 m of the camera every cycle, all worked out in the shader. The ground height copies `groundY` (0.2 on blocks, 0 on roads), and there are none south of `COAST_Z`. **Tyre spray** (`updateSpray`): on wet ground, moving cars within 45 m of the camera (yours too) emit puffs from their rear wheels, more with speed and wetness. The puffs are a CPU-simulated pool of `SPRAY_N` points (thrown back and up, air drag, gravity; they grow and fade), spread along the stretch the wheel covered that frame so slow frames don't leave gaps. They're one `THREE.Points` draw call, sized in metres via the halos' `scale` uniform. Rain sound is filtered noise in `js/audio.js` (`rainSnd`), muffled inside a car.

**Distant skyline** (`js/skyline.js`): blocks `R+2` to `R+6` rings out (about 400–700 m, beyond the streaming edge) are drawn as one mesh of plain boxes (`farBlock`). It follows the district map and the city height formula, has hand-made stand-ins for the landmarks (Pocket Tower, Stadium, City Hall), and nothing on the shore or sea. It's rebuilt only when you enter another block (`buildSkyline`). Its own shader paints a hazy silhouette in the fog colour, with a 4 × 3.5 m grid of lit windows at night, and rain hides it (`haze`). `camera.far` is 1300 so the outer ring isn't clipped. If the generators' heights change a lot, update `farBlock` to match.

**Materials:**
- Most things use `MeshLambertMaterial`, which lights **per vertex**. Spotlights and point lights won't show on big flat surfaces with few vertices, which is why the ground uses Phong.
- Adding or removing lights at runtime forces shader recompiles and causes a stutter. The car headlight is a single SpotLight that moves between cars instead.
- **Night lights** (`js/nightlights.js`): street lamps and traffic headlights light up the world around them without real lights. `addNightLights(mat)` patches a material's shader (`facadeMat`, `propMat`, `crowdMat`, `groundMat`) to add light from a fixed list of `NL = 32` fake lights in shared uniforms (`nlP` position + range, `nlD` direction + cone, `nlC` colour, `nlN` count), lit per pixel using the world position and normal. Every frame `updateNightLights` fills the list with the traffic headlights (up to `NL_CARS`) and lamps nearest a point 25 m ahead of the camera. Lights near the edge of the list fade out with distance, so they never pop. Lamps are a wide downward cone; headlights a beam angled slightly down. Low quality (`hq` off) uses 16. In daytime the list is empty. Your own car keeps its real SpotLight and isn't in the list. Lamps register their positions in `k.lamps` (`lamp()` in `js/world.js`), so any new lamp gets light and a halo automatically. A material that should be lit at night must be passed to `addNightLights` before it's first drawn.
- **Wet ground:** `addNightLights(mat, wet)` with `wet` > 0 (ground 1, props 0.55) also darkens the surface and adds a reflection of each light when the ground is wet (`nlWet`). The reflection is a streak running toward the viewer: tight in compass direction, loose vertically, flat ground only. Headlights reflect at 30% of lamps. **Puddles** (`nlPuddle`) are patches where a smooth noise pattern fixed in world space rises above a level that drops as `nlWet` grows, so they grow in the rain and shrink as it dries. Only on low (y < 0.35), flat surfaces. They're darker, reflect the lights 3.5× more, and mirror the sky colour (`nlSky`, set to the fog colour) when seen at a low angle.
- **Halos:** soft glows around lamp heads, traffic signals (`sigLampState`), and the head and tail lights of traffic and your car are one `THREE.Points` buffer with additive blending (`halos`), sized in metres. Head and tail light halos are brighter when they point at the camera.

## Performance budget

The game targets a modest PC and phones.
- Keep roughly ≤ 500 draw calls. Each chunk is 3 meshes; merge static detail into the chunk's `GB` builders rather than adding separate meshes.
- Each car is 2 meshes (body, lights). The whole crowd of pedestrians is 5 instanced meshes (`CROWD`), and only the player's own model is 5 separate meshes. All wheels in the city are one `InstancedMesh` (`wheels` in `js/cars.js`, placed each frame by `updateWheels`), so wheels cost 1 draw call in total. Use instancing like this for anything that repeats on every car or person.
- Reuse shared materials and geometries instead of creating new ones.
- No new real-time lights per object. Fake glow with emissive or basic materials.
- `G` toggles shadows and pixel ratio. New expensive effects should respect that quality flag (`hq`).

## Roadmap (suggested order, confirm with the owner before starting each)

1. **Project structure (done, first pass):** `index.html` holds only the markup. Styles are in `css/style.css`, and the code is split into plain `<script>` files in `js/` (`util`, `renderer`, `textures`, `geometry`, `world`, `landmarks`, `coast`, `lanes`, `collision`, `cars`, `signals`, `people`, `player`, `daynight`, `camera`, `input`, `hud`, `audio`, `nightlights`, `weather`, `skyline`, `main`). They share one global scope, so the order of the script tags in `index.html` matters, and the game still opens straight from `file://`. *Later, if the code gets hard to manage:* move to ES modules with Vite and Three.js from npm, keep behaviour identical, then verify with screenshots.
2. **World variety:** districts with their own look (downtown towers, low-rise residential with houses and yards, an industrial area, a beach/waterfront edge), hand-built landmark blocks, a few more facade textures. *Done so far:* districts, residential blocks (houses with roofs, lawns, fences, driveways, a shared garden with a pool) and industrial blocks (fenced yard, warehouse with office, containers, silos, chimney). Landmarks: Pocket Tower, City Hall, Stadium. Coastline: beaches and a lit promenade along the seaside road, 4 blocks south of the spawn. Facade styles: glass, brick, ribbon windows, art deco and house siding (city towers are mostly glass/deco; shorter buildings mix brick, classic, ribbon and deco).
3. **Driving feel:** better car physics (drift, suspension bounce, proper wheels that spin and steer), engine and tyre sounds, a camera that feels good at speed, different car types.
4. **A living city:** traffic lights at junctions, pedestrians who cross at crosswalks and react to the player, and denser crowds downtown. *Done so far:* traffic lights, traffic that overtakes and routes around blockages, horns, pedestrians who avoid you, cars and each other, cross at the zebras with walk signals while traffic gives way, busier crowds downtown (72 people, drawn with instancing) and people on the promenade and beaches.
5. **Visual polish:** bloom at night (*done*, high quality only; *also done:* lamp and headlight light pools on the world, halos around lights, rain showers with wet reflective roads, puddles, splashes and tyre spray), better shadows, ambient occlusion feel, rain and weather, distant city skyline beyond the stream radius (*done*), simple LOD for far buildings.
6. **Persistence:** save the player's position, the time of day and their car between sessions.
7. *Later:* missions, story and characters.

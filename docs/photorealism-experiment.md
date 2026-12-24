# Pocket City visual experiment

This is an opt-in experiment on `photorealism-experiment`, starting from `e7beb49`.
Explore Sunset Cay by boat from the marina or visit the lighthouse and the castle.
At street level, start at Sunset Cay car hire and head to Market Street.

## Try it

Open `dist/experiment.html` after a build, or run `npm run dev` and use the address Vite
prints with one of these query strings. The graphics preset is still under **O**.

- `?world=new&visuals=all&start=market` starts on the pavement facing the shopping street.
- `?world=new&visuals=all&start=service` starts behind the Market Street bakery.
- `?world=new&visuals=all&start=homes` starts in the gardens behind Coast Road.
- `?world=new&visuals=all&start=access` faces the path to Cove Beach beside Sunset Cay Hotel.
- `?world=new&visuals=all&start=resort` faces the bar at Town Beach.
- `?world=new&visuals=all&start=marina` starts on the sand facing the pier.
- `?world=new&visuals=all&start=beacon` starts by the lighthouse sign.
- `?world=new&visuals=all&start=ruins` starts facing the gate on Sunset Cay.
- `?world=new&visuals=all&start=trail` starts beside the Lone Peak sign.
- `?world=new&visuals=all` enables every category, including the new world's crops.
- `?world=new&visuals=original` uses the original artwork, also the default without a visuals flag.
- `?visuals=player,npc,vegetation` enables just those three and keeps the current world.

The game remembers the world selection. Use `?world=old` to return to the original world.
The visual flags only apply to the current URL. They never enter the save.
In the developer console, `pocketCity.forest()` and `pocketCity.summit()` jump to Lone Peak.
The [performance comparison](visual-performance.md) covers the 13 original views.

## Wheel contact

[See the sedan on Market Street](../screenshots/fidelity/wheels/comparison.png)
or [compare the hill, kerb and level road](../screenshots/fidelity/wheels/index.html).
The road rises about 8 cm per metre here. A stationary sedan used to sit
level at its centre, leaving the front tyres about 11 cm above the asphalt
and burying the rear tyres by about the same amount.

With `visuals=vehicles` or `visuals=all`, nearby cars sample the ground at
each tyre. The body, cabin, wheels and soft shadow follow the resulting
slope. Each wheel has up to 45 mm of extra travel for uneven surfaces.
The renderer accounts for the tilt already supplied by the driving code
and keeps the existing suspension, collisions and steering. Stationary
cars reuse the samples. The correction fades between 40 and 50 m and
is disabled in the air. Bikes, buses and baked scenery are unchanged.

### Market Street compared with `fcbd381`

Run `PREVIOUS_URL=file:///path/to/reference/dist/index.html node tools/visual-wheel-contact.js`
against a separate reference build, then run `node tools/visual-wheel-contact.js`
with the new build in `dist`. The test matches eight exterior views and
measures the distance from each rendered hub to the local ground plane
minus the tyre radius. The table shows the largest absolute error across
all 11 car models, rounded to 0.1 mm.

| Surface | Previous | Updated |
|---|---:|---:|
| Market Street facing either way | 140.6 mm | 0.0 mm |
| Two wheels on the kerb | 289.1 mm | 1.9 mm |
| One wheel on the kerb | 258.0 mm | 1.0 mm |
| Nearly level street | 0.6 mm | 0.0 mm |

A separate 52-position replay varied the sedan's steering, spin and
existing pitch along the hill. Its maximum error fell from 111.1 mm
to 0.2 mm. These samples test the centre of each tread. They cannot
detect clipping at its outer edge or model a tyre flexing over a sharp
step. Large drops and very steep ground retain the simulation's pose.

Chromium on AMD Radeon Graphics rendered the fixed 1152 × 648 sedan
view in 28.23 ms before and 28.60 ms after (35.43 and 34.97 FPS).
The slowest frame of 70 after 10 warmups gave approximate 1% lows of
26.60 and 27.93 FPS. Both runs included a one-pixel readback and used
277 draw calls, 1,728,232 triangles and 49 textures. The correction adds
no mesh buffers or textures. Total GPU memory was unavailable. The main
script grew by 1,332 bytes. Page load to ready took 16.03 and 16.40 s.
These short runs do not measure moving traffic in a busy city.

## Body contours and wheel openings

[Compare 55 exterior views](../screenshots/fidelity/sculpt/index.html) of
11 vehicles on Market Street. Start with the [sports car’s front wheel](../screenshots/fidelity/sculpt/sportsWheel.png),
the [sedan from the side](../screenshots/fidelity/sculpt/sedanSide.png)
and the [bumper corner](../screenshots/fidelity/sculpt/sedanCorner.png).

With `visuals=vehicles` or `visuals=all`, nearby cars have openings cut
into their painted shells. Each arch has a recessed liner and a rolled
edge that follows the available space under the bonnet. The bumpers
wrap around the corners. The door creases, handle pockets, taxi checks
and sports car intakes follow the same panels when the doors swing.
The van retains its fixed doors. The trim now breaks at the sliding door.
The shared meshes are built once per model, colour and detail variant.
Distant cars, bikes and buses keep their existing models.

### Market Street compared with `c5b53b1`

Build the reference in a separate directory. Run
`SCULPT=1 PREVIOUS_URL=file:///path/to/reference/dist/index.html node tools/visual-fleet.js`
and then `SCULPT=1 node tools/visual-fleet.js`. This recreates the local
gallery and checks the 55 exterior and 11 driver cameras. All four wheel
centres per car, vehicle dimensions, 28 door hinge and hand targets, and
low-detail index counts matched. The checks also cover finite vertex
data, valid indices and lamp channels. Each detailed body gained
1,650 to 2,580 triangles. No external art or new textures were needed.

For a shorter timing run, add `BENCH=1` to both commands after generating
the gallery. Chromium rendered the fixed front view of the sports car on
AMD Radeon Graphics at 1152 × 648. Each sample includes a one-pixel GPU
readback. The table uses 70 frames after 10 warmups, so the slowest frame
gives only a rough estimate of the 1% low. Body memory counts uploaded
vertex and index data for one shared mesh. Driver allocations and total
GPU memory are unavailable.

| Sports car exterior | Previous | Updated |
|---|---:|---:|
| Mean frame time | 27.06 ms | 27.89 ms |
| Average FPS | 36.95 | 35.86 |
| Approximate 1% low FPS | 32.57 | 29.76 |
| Draw calls | 286 | 286 |
| Frame triangles | 1,706,966 | 1,714,706 |
| Textures | 49 | 49 |
| Body buffers | 620,376 bytes | 731,512 bytes |
| Main script on disk | 3,952,485 bytes | 3,958,266 bytes |
| Page load to game ready | 15.55 s | 15.76 s |

The full gallery run also measured a small slowdown, from 38.01 to
36.20 FPS. These short runs cover a stationary car. Driving through
dense traffic still needs a separate test. The rear tyre clipping in
these earlier captures is addressed in the wheel contact pass above.

## Vehicle interiors and bodywork

[Compare 66 views on Market Street](../screenshots/fidelity/bodywork/index.html).
Choose a car and angle from the menu. The rear views show the brakes,
hazard lights and reversing lamps together. In the [experimental game](../dist/experiment.html),
walk round a parked vehicle, press **E** to get in and **V** to reach
Driver. Turn the wheel and look right across the dashboard.

- The [sports car](../screenshots/fidelity/bodywork/sportsDriver.png)
  has a flat-bottom wheel, red stitching, matching gauge rims and dark
  upholstery. The [exterior](../screenshots/fidelity/bodywork/sportsFront.png)
  has flush bonnet stripes, swept lights, intake fins, a tapered wing,
  twin exhausts and a rear diffuser.
- The [roadster](../screenshots/fidelity/bodywork/roadsterDriver.png)
  has cream dials, a leather wheel with polished spokes, wood grain and
  round vents. [Round lamps and a chrome grille](../screenshots/fidelity/bodywork/roadsterFront.png)
  follow the nose. Separate round lenses sit either side of the rear plate.
- The [van](../screenshots/fidelity/bodywork/vanDriver.png) has a broad
  wheel hub, squared dial surrounds, amber scales and a divided dash tray.
  The [rear doors](../screenshots/fidelity/bodywork/vanRear.png) have
  individual window seals, hinges, a latch, a step and a high brake lamp.
  These fittings are decorative.

The other cars share combinations of these parts. The city car and hatch
have teal accents, the pickup shares the van’s tray and the SUV has a
wider console. The sedan and wagon use a wood finish. The muscle car has
classic dials and the taxi has yellow accents. The map, speed, RPM, gear
and indicators keep using the same live data. The steering check samples
21 positions on each model. The grip centres remain 166 mm from the hub.

Nearby cars use three shared wheel designs. Distant wheels and bikes keep
their existing geometry. Each visible design adds a batch, so the cost
depends on the mix of vehicles in view. The wheel wells follow the curve of
the body, and the clear coat on painted panels reuses the existing sky and
street reflections. The new parts use no external art or extra textures.

### Market Street compared with `8241735`

Build each version in a separate folder. Run `node tools/visual-fleet.js`
with `PREVIOUS_URL` set to the previous build’s `dist/index.html` file URL,
then run it again without the variable. The check compares position, rotation,
field of view and time of day for each pair. It also checks wheel locations,
lamp channels, dashboard visibility and finite geometry coordinates.

For timing alone, set `BENCH=1` on each command. The following results
come from separate, consecutive runs of the sports car on AMD Radeon
Graphics at 1152 × 648 in Chromium. Each fixed view uses 70 frames after
10 warmup frames with a one-pixel readback. The slowest frame is the
approximate 1% low. The comparison excludes image encoding.

| Sports car on Market Street | Previous | Updated |
|---|---:|---:|
| Driver draw calls | 371 | 371 |
| Driver frame triangles | 2,043,868 | 2,065,056 |
| Driver textures | 49 | 49 |
| Driver mean frame time | 106.02 ms | 111.58 ms |
| Driver average FPS | 9.43 | 8.96 |
| Driver approximate 1% low FPS | 7.66 | 6.41 |
| Exterior draw calls | 301 | 301 |
| Exterior frame triangles | 1,708,638 | 1,721,688 |
| Exterior textures | 51 | 51 |
| Exterior mean frame time | 95.90 ms | 100.27 ms |
| Exterior average FPS | 10.43 | 9.97 |
| Exterior approximate 1% low FPS | 7.56 | 8.10 |
| Time to ready scene | 34.02 s | 38.38 s |

GPU utilisation was 98–99% even between browser runs. The updated
build measured about 5% slower in these two short tests. The earlier
baseline alone reached 24 FPS inside and 26 FPS outside, so these runs
cannot establish typical driving performance or isolate the cost of
the new parts. A quieter session is needed for that measurement.
Across the 66 views, texture counts matched everywhere. Draw calls
matched in 65 views. The angled sports dashboard view recorded 27
more calls. Mirror refreshes are timed and can vary between captures.
The bundled script grew by 11,766 bytes.

## Seats, belts and centre console

[Compare all eleven cabins](../screenshots/fidelity/seating/index.html)
or see the [driver’s view](../screenshots/fidelity/seating/console.png),
[seat belt](../screenshots/fidelity/seating/sedanBelt.png) and
[city car seat](../screenshots/fidelity/seating/citySeat.png).
In the [experimental game](../dist/experiment.html), use **E** to get in
and **V** to select Driver. Look down and right. The lever moves back
and **D** lights up green in Drive. Select Reverse and the lever moves
forward to the amber **R**. Both lights go out during ignition.

The front seats have raised side supports, stitched seams, perforated
centre panels and buckles. The driver's shoulder and lap belt follows
the seated pose, with a shorter path in the sports car. The other belt
hangs beside the passenger seat. The belts appear when the detailed
player is seated. There is no fastening animation or change to driving.
The city car's window bases now meet the wider part of its curved body.
Thinner door linings leave room for both cushions.

`js/cabinseats.js` builds the new parts into the driven car's body mesh.
The car shader draws the stitching and moves the selector using the same
gear state as the dashboard. No extra textures or external files are needed.

### Market Street compared with `220db42`

Build both versions separately. Run `SEATS=1 node tools/visual-trim.js`
with `PREVIOUS_URL` set to the older build's `dist/index.html` file URL,
then repeat without `PREVIOUS_URL`. The test matches the camera position,
rotation, field of view and time of day across 48 views. It checks the
gear indicator state, removal of the belt and selector after exit, and
parked body buffer sizes. The upholstery, belt and selector close-ups use
inspection cameras. The forward, passenger and looking-down views use
the normal Driver camera.

| Sedan at 1152 × 648 in Chromium on AMD Radeon Graphics | Previous | Updated |
|---|---:|---:|
| Draw calls facing forward | 371 | 371 |
| Frame triangles facing forward | 2,033,684 | 2,046,320 |
| Textures | 49 | 49 |
| Body mesh triangles | 6,127 | 9,286 |
| Body mesh buffer bytes | 402,578 | 567,964 |
| Mean frame time during the belt close-up | 28.98 ms | 28.99 ms |
| Average FPS | 34.50 | 34.50 |
| Approximate 1% low FPS | 24.10 | 23.42 |
| Time to ready scene | 15.74 s | 15.87 s |

The timing rows come from a separate run of the sedan sequence for
each build. After 36 frames of steering, the test measures 84 frames
with the camera held still and a one-pixel GPU readback each frame.
The slowest frame gives the approximate 1% low. These short runs
don't measure driving through changing scenery. The parked body
buffers stayed the same size except for the city car, which shrank
by 1,504 bytes after the rear window moved forward.

## Cabin trim

[Look around the cabin](../screenshots/fidelity/cabin-trim/index.html)
or compare the [headliner](../screenshots/fidelity/cabin-trim/sedanRoof.png)
and [passenger door](../screenshots/fidelity/cabin-trim/sedanSide.png).
In the [experimental game](../dist/experiment.html), press **E** to enter
a car and **V** to select Driver. Look up past the rear-view mirror, then
turn towards the passenger seat. Hold **T** until dusk to see the thin blue
light on each door come on with the instrument panel.

The ten closed cars have shaped windscreen pillars, a fabric headliner,
folded visors, reading light lenses and a passenger grab handle.
The roadster keeps its open top. All eleven models have padded armrests,
window switches, inset door pulls and a glovebox fitted to the slope of
the dashboard. The visors, lights, switches and glovebox are decorative.
Seat positions, controls and the camera are unchanged.

`js/cabintrim.js` builds the trim into the body mesh of the car driven
by the detailed player. The window sill meets the cut edge of the body shell.
The cloth grain fades with distance. The light strip uses the dashboard's
existing night setting. Parked cars, traffic and the swinging door during
entry retain their simpler panels. No external artwork or new textures
are required.

### Market Street compared with `aea36be`

To regenerate the gallery, build both versions in separate folders.
Run `node tools/visual-trim.js` with `PREVIOUS_URL` set to the file URL of
the earlier build's `dist/index.html`, then repeat without the variable.
The comparison checks the camera position, rotation, lens and time of day
in 36 views. It also checks the parked body buffer size for every model.

| Sedan at 1152 × 648 in Chromium on AMD Radeon Graphics | Previous | Updated |
|---|---:|---:|
| Draw calls facing forward | 371 | 371 |
| Frame triangles facing forward | 2,028,348 | 2,033,684 |
| Textures | 49 | 49 |
| Body mesh triangles | 4,793 | 6,127 |
| Body mesh buffer bytes | 314,318 | 402,578 |
| Mean frame time looking right | 29.89 ms | 30.82 ms |
| Average FPS | 33.46 | 32.44 |
| Approximate 1% low FPS | 25.91 | 24.27 |
| Time to ready scene | 18.13 s | 14.15 s |

The timed sample uses 84 frames at a fixed position after the 36-frame
camera turn. Each includes a one-pixel GPU readback. The 1% low uses
the slowest frame. Mirrors refresh on a timer, so calls can vary between
captures. The two short runs don't measure streaming or establish a
loading improvement. Total GPU memory was unavailable. The bundle grew
by 4,638 bytes.

## Rain on the windscreen

[Watch the wipes side by side](../screenshots/fidelity/windscreen/index.html)
or compare the [sedan](../screenshots/fidelity/windscreen/sedan.png)
and [city car](../screenshots/fidelity/windscreen/city.png).
In the [experiment](../dist/experiment.html), enter a car with **E**,
press **V** until Driver appears, then use **R** for rain and **R** again
for a storm. The blades speed up in heavier rain and finish their return
stroke when the shower ends. Switching back to chase view keeps them running.

The detailed player's car uses one detachable windscreen assembly. Its
rubber seals, glass and blade travel follow the dimensions of each model.
The narrow city car gets one longer blade. The rear-view mirror sits
inside the sloping glass, with a smaller housing for low roofs.
The shader uses each blade's angle and speed to work out how long ago it
passed a point. Water beads and trails reform there over time. Simple
rain omits the fine droplets and turning reflections off removes the
dashboard reflection.

The dashboard reflection is an approximation of its top edge and
instrument hood. Drops don't refract the street behind them. Traffic and
parked cars retain their existing low-cost glass. No new textures, external
assets or licences were needed. The next useful test would be visibility
under streetlights on a wet night.

### Market Street compared with `2f7bd59`

The offline comparison covers all 11 car models. To reproduce it, set
`PREVIOUS_URL` to the file URL of the earlier build's `dist/index.html`
for the first run of `node tools/visual-windscreen.js`. Run it again
without the variable to check the new build and create the gallery.

| 1280 × 720 in Chromium on AMD Radeon Graphics | Previous | Updated |
|---|---:|---:|
| Mean frame time | 30.77 ms | 32.41 ms |
| Average FPS | 32.50 | 30.86 |
| Approximate 1% low FPS | 27.70 | 22.40 |
| Sedan draw calls | 352 | 355 |
| Sedan triangles | 2,007,110 | 2,007,540 |
| Textures | 51 | 51 |
| Time to first ready scene | 14.32 s | 14.52 s |

The 120 timed frames use the taxi on Market Street in a thunderstorm
with live mirrors on High. The vehicle stays in place with its speed
set to 43 km/h. Each frame includes a one-pixel readback to wait for the
GPU. Image encoding is excluded. The 1% low uses the two slowest frames,
so a single stall can move it considerably. This short test doesn't cover
world streaming. GPU memory was unavailable. The built script grew by
7,606 bytes. The gallery uses a separate 48-frame recording in the sedan.

## Shadows on Market Street

[Compare the shadows in motion](../screenshots/fidelity/shadows/index.html)
or read the [shadow audit and GPU measurements](shadow-audit.md).
The contact pass now reads scene depth at high precision. Road paint
receives sunlight and shadows without casting a separate shadow onto
the asphalt. Both shadow settings fade at the edge of their coverage.

## Dashboard materials and cabin lighting

[Watch the dashboard at dusk](../screenshots/fidelity/dashboard/index.html),
[compare the centre console](../screenshots/fidelity/dashboard/stack.png)
or [see the night view on Market Street](../screenshots/fidelity/driver/after/night.png).
In the [experimental game](../dist/experiment.html), enter a car and press
**V** after Far. Hold **T** to advance through sunset. The screens dim
as the blue strip above the glovebox comes on. Try **B** to see both
indicator arrows between the dials.

The padded dashboard has fine grain, stitched seams and a brushed metal
strip. The light follows the day–night clock, so cloud cover won't switch
it off. The glow on nearby trim is simulated in the car material. It
doesn't cast shadows or light the driver's arms. The car shader also
skips reflection samples when the corresponding effect is off.

In Driver view, `js/instrumenttrim.js` builds the raised dial rings, screen
housing, slatted vents and three knobs into the same mesh as the live
displays. They share the layout in `js/cabindetail.js` with the flat
artwork seen through the windows. Only the active driver needs the extra
geometry. The vents and climate controls are decorative. The map, speed,
RPM, gear and indicators keep using live game data.

### Dashboard compared with `d1af2b4`

| Sedan in Driver view | Previous | Updated |
|---|---:|---:|
| Draw calls | 9 | 9 |
| Triangles | 34,831 | 37,359 |
| Textures | 7 | 7 |
| Live display mesh buffers | 184 bytes | 226,644 bytes |
| Live display texture | 256 KiB | 576 KiB |

The live texture now measures 768 × 192 pixels and refreshes at most 20
times a second. The extra mesh and pixel storage totals about 541 KiB.
Total GPU memory was unavailable. The JavaScript bundle grew by 5,899
bytes. All new artwork is generated in the game. No external assets
or licences were added.

The 960 × 540 comparison isolates the cabin against the sky. The map
has no streets in this test. The separate Market Street run loads the
world and checks turns, reverse, the starter and camera changes.

| 36-frame dusk replay in Chromium with SwiftShader | Previous | Updated |
|---|---:|---:|
| Average frame time including readback | 301.13 ms | 283.38 ms |
| Average FPS | 3.32 | 3.53 |
| Approximate 1% low FPS (slowest frame) | 2.22 | 3.16 |
| Time until character assets were ready | 7.65 s | 5.43 s |

These are consecutive software-rendered runs after three warm-up frames.
Frame timing excludes image encoding. Asset readiness excludes world
startup. Timing varied considerably with machine load. An earlier run
of the same updated build averaged 216.11 ms per frame, so this comparison
can't establish a speedup. A hardware GPU test is still needed.

```sh
PREVIOUS_URL=file:///path/to/d1af2b4/dist/index.html node tools/visual-dashboard.js
node tools/visual-dashboard.js
node tools/visual-driver.js
```

## Driver hands and steering

[Replay the steering comparison](../screenshots/fidelity/steering/index.html)
or [inspect the grip in a left turn](../screenshots/fidelity/steering/high.png).
In the [experimental game](../dist/experiment.html), enter a car and press
**V** after Far. Steer with **A** and **D**. The hands stay at nine and
three on the wheel while the shoulders and elbows follow the turn.

In `js/grips.js` the elbow moves towards the forearm direction that
would keep the wrist straight. The forearm takes most of the twist,
and each finger has a separate bend around the rim. The same pose
blends in as a driver boards and releases as they reach for the door.
The spokes now pass below the fingers. Driver view adds a stitched
rim and decorative switches. Traffic and outside views share a lighter
wheel. The steering input, wheel rotation and vehicle handling are unchanged.

### Steering compared with `e2bcd3b`

The test follows both hands through 21 steering positions on all 11
models. The largest wrist joint rotation relative to the forearm fell
from 96.1° to 45.6°. Palm targets stayed within 1 mm of the rim centreline.
The test also samples the posed hand surfaces at five wheel angles per
model. In the sedan, 250 vertices used to come within 9 mm of the rim
centreline. The revised grip had zero that deep across all models.
Some shallow overlap remains where the fingers press against the 16 mm
rim, especially with the smaller sports-car driver. The hands keep
a fixed grip throughout the game's steering range.

| Sedan close-up | Previous | Updated |
|---|---:|---:|
| Draw calls | 7 | 7 |
| Triangles | 32,963 | 34,299 |
| Textures | 6 | 6 |
| Driver wheel buffers | 43,448 bytes | 108,312 bytes |
| Exterior wheel buffers | 43,448 bytes | 42,180 bytes |

The two wheel geometries are built on demand and shared across models.
The bundle grew by 1,809 bytes. No new assets or licences were needed.
Total GPU memory was unavailable.

The 48-frame replay at 896 × 504 isolates the car and driver. Chromium
with SwiftShader averaged 141.48 → 145.02 ms per frame including pixel
readback (7.07 → 6.90 FPS). The slowest frame gives an approximate 1%
low of 6.25 → 5.61 FPS. Time until the character assets were ready went
from 4.42 to 4.40 seconds. These figures exclude world startup and do
not predict performance on a hardware GPU.

```sh
PREVIOUS_URL=file:///path/to/e2bcd3b/dist/index.html node tools/visual-steering.js
node tools/visual-steering.js
```

## Driver mirrors

[Watch a hatchback overtake](../screenshots/fidelity/mirror-passing/motion.html)
or [compare the two door views](../screenshots/fidelity/mirror-passing/index.html).
On High, look for the red hatchback on the left and the blue car on
the right as they draw level with the driver. A narrow strip of your
own door and rear wheel provides a reference along each inner edge.

[Inspect the mirror fit from both sides](../screenshots/fidelity/mirror-frames/index.html).
Choose **Driver side · rim** for the edge view. The old mirror had a
separate flat panel over the original rounded housing. The current
model has a painted shell, dark gasket and glass set 6 mm behind the
outer lip. The interior mirror has its own case with the mount behind it.

`js/mirrorparts.js` builds the opening and pane from the same perimeter.
The glass is part of the car body. Only the player's car uses a live
picture in Driver view. When parked or seen from outside, the
glass reflects the environment like chrome. Driving controls and collisions are unchanged.

[Compare the same views on Market Street](../screenshots/fidelity/mirrors/index.html).
The red hatchback is to the left, the blue car to the right and the
yellow sedan directly behind. Choose **Car approaching** to see the
yellow sedan four metres closer.

In the [experimental game](../dist/experiment.html), get into a car and
press **V** after Far. Look right with the mouse or drag to check the
passenger mirror. Use **O → Reflections** for the following options.

| Reflections | Camera images | Scheduled updates per second | What you see |
|---|---|---:|---|
| High | Rear 512 × 160, two sides 256 × 160 each | 15 | Road, scenery, vehicles and pedestrian groups |
| Low | 256 × 80 | 8 | Road, scenery and vehicles |
| Off | Disabled | 0 | Fitted cases and static glass |

The Low graphics preset sets Reflections to Off. You can enable Low
reflections separately. At that setting the rear camera skips frames
when the engine updates the reflections on the paint.

`js/mirrorparts.js` records the glass centres and outlines while building
the housings. On High, `js/drivermirrors.js` uses these positions to look
back along each side of the car. The side views travel with the sprung
body and point 28 degrees outwards with a horizontal field of view of
about 73 degrees. The centre view still looks straight back from the tail
so that the van can see past its cargo partition.

All three pictures share one texture. Each refresh writes only the
rectangles for panes that intersect the driver's field of view. Turning
your head brings a newly visible pane up to date immediately. During
capture the body uses its ordinary paint material to avoid reflecting
the mirrors inside themselves. The other cars keep their usual materials.

Low keeps the single wide rear camera and samples three parts of that
picture. This saves work but misses vehicles directly alongside. Both
settings reuse the main shadows, keep traffic out of the paint reflections
and reverse the images on the glass. The scene cuts off at 85 m and omits
fine details such as shop interiors. The views have fixed aim and do
not shift with the driver's eye position. A vehicle can still leave a
side mirror as it passes beyond its outer edge.

### Passing traffic compared with `a2f0114`

| Market Street view | Draw calls | Triangles |
|---|---:|---:|
| Sedan looking forward | 382 → 410 | 2,285,322 → 2,469,524 |
| Looking left during a pass | 388 → 387 | 2,325,761 → 2,310,141 |
| Looking right during a pass | 338 → 365 | 2,002,398 → 2,147,183 |
| Hatchback with all three mirrors in view | 367 → 436 | 2,223,010 → 2,654,293 |
| Sedan on Low | 335 → 335 | 2,130,150 → 2,130,150 |
| Sedan with reflections off | 287 → 287 | 1,851,962 → 1,851,962 |

The first four rows use High. Counts are for complete frames that
refresh the mirrors. Between updates, displaying the glass adds no
draw calls. Peak texture count stayed at 59.

At 960 × 540 in Chromium with SwiftShader, 18 staged frames after the
first cold render averaged 3,661 → 3,749 ms including pixel readback
(0.273 → 0.267 FPS). The slowest sample gives a rough 1% low of 0.23 →
0.22 FPS. Startup through the first world frame took 16.19 → 17.14 s,
before any mirror allocation. These are single software runs and do
not establish hardware frame rates.

The High colour buffer grows from 320 to 640 KiB, plus depth storage.
Low stays at 80 KiB. Total GPU memory was unavailable. The bundled
script grew by 1,607 bytes. There are no new assets or licences.

Run the following with the previous build alongside the current one.
The motion check samples a hatchback moving past at 6 m/s. The stills
test both directions, the glass fit on all 11 models, refresh timing,
quality settings and returning to the outside camera.

```sh
PASSING=1 PREVIOUS_URL=file:///path/to/a2f0114/dist/index.html node tools/visual-mirrors.js
PASSING=1 node tools/visual-mirrors.js
MOTION=1 PREVIOUS_URL=file:///path/to/a2f0114/dist/index.html node tools/visual-mirrors.js
MOTION=1 node tools/visual-mirrors.js
```

### Mirror fit compared with `57fd663`

| Market Street view | Draw calls | Triangles |
|---|---:|---:|
| Sedan on High | 383 → 382 | 2,280,242 → 2,285,322 |
| Roadster on High | 353 → 352 | 2,198,771 → 2,203,755 |
| Sedan on Low | 336 → 335 | 2,125,070 → 2,130,150 |
| Sedan with reflections off | 287 → 287 | 1,848,146 → 1,851,962 |

The live views saved one draw call by removing the separate overlay.
The extra triangles include the other cars in the street. Peak texture
count stayed at 59. The script grew by 172 bytes with no new assets or
render targets. Total GPU memory was unavailable.

The same 16 views after the first cold render averaged 3,981 → 3,942 ms
in Chromium at 960 × 540 with SwiftShader and pixel readback. Both runs
averaged 0.25 FPS. The slowest sample gives a rough 1% low of 0.22 →
0.21 FPS. Time through the first world frame went from 16.61 to 16.89
seconds. Software rendering does not predict hardware performance.

The test checks that every point around each pane meets a wall that
extends out towards the driver. It also captures the side mirror from
the glass side, edge and back, plus a close view of the interior mirror.

```sh
FIT=1 PREVIOUS_URL=file:///path/to/57fd663/dist/index.html node tools/visual-mirrors.js
FIT=1 node tools/visual-mirrors.js
```

### Initial live mirrors compared with `09b24b7`

| Market Street view | Draw calls | Triangles |
|---|---:|---:|
| Sedan on High | 333 → 383 | 1,985,966 → 2,280,242 |
| Sedan on Low | 287 → 336 | 1,848,146 → 2,125,070 |
| Sedan with reflections off | 287 → 287 | 1,848,146 → 1,848,146 |
| Sedan at night | 354 → 404 | 2,033,100 → 2,327,376 |
| Roadster on High | 303 → 353 | 1,904,495 → 2,198,771 |
| Van on High | 322 → 372 | 1,929,662 → 2,223,938 |

The table counts complete frames that refresh the mirrors. In that version,
showing all three panes and the mount between refreshes added one draw
and eight triangles. High uses one batch of simplified body parts for visible
pedestrians, using the same joint positions and colours as the main view.
This reduced the sedan's added triangles from 546,796 to 294,276 per
refresh. Low omits the pedestrian batch.

Peak texture count rose from 58 to 59. The original colour image took
320 KiB on High or 80 KiB on Low, plus a depth buffer. The optional
pedestrian batch reserves another 76 KiB for transforms and colours.
These resources are allocated on first use and retained for reuse.
Total GPU memory was unavailable. The built script grew by 5,064 bytes.
There are no new asset files, network requests or external licences.

The test staged three following cars on the slope, moved the centre car
four metres closer and checked both sides, night, the refresh interval,
resolution changes and exit. Chromium used SwiftShader at 960 × 540.
Across the 16 views after the first cold render, average time including
pixel readback went from 3,154 to 3,448 ms (0.32 → 0.29 FPS). The
slowest frame gives a rough 1% low of 0.25 → 0.24 FPS. Time through the
first world frame went from 17.15 to 18.60 seconds, before mirror
allocation. These are single software runs. Hardware frame rates and the
average cost across repeated frames on a GPU remain unmeasured.

The comparison uses two local builds. Keep the previous build and its
models in a separate directory. The scripts generate the comparison
under `screenshots/fidelity/mirrors/`.

```sh
npm run check
npm run build
PREVIOUS_URL=file:///path/to/previous/dist/index.html node tools/visual-mirrors.js
node tools/visual-mirrors.js
node tools/visual-smoke.js
```

## Driver view

[Compare the dashboards on Market Street](../screenshots/fidelity/driver/index.html).
Try the roadster, then **Steering and shifting** and **After dark**.
The previous build uses a test camera at the same seat position for comparison.

In the [experimental game](../dist/experiment.html), get into a car with **E**.
Press **V** after Far, or choose **Driver** under **O → Camera**.
Move the mouse or drag to look around. After 1.2 seconds without input,
the view eases back toward the road. Press **V** again for Close.
Walking and driving distances are saved separately. Getting out restores
the walking view. The next eligible car also remembers Driver view,
even after a reload. Bikes and taxi rides use the last chase distance
without clearing the Driver preference.
The option appears only when the detailed player is seated at the wheel.
Bikes, passenger rides and the original visuals keep their usual views.

The speedometer reads km/h. The left dial shows engine speed in thousands
of RPM. The centre display mirrors the minimap and shows speed, gears D1
through D5, reverse, starter and engine-off states. **Z**, **X** and **B**
flash the corresponding arrows with the exterior indicators. The map
shows your surroundings without route guidance. On tight turns your arm
can pass in front of the map.

### How it works

- `js/camera.js` follows the seat and suspension, including pitch and
  banking. It hides the driver's head and leaves both arms on the wheel.
  Driver view keeps a fixed lens and disables speed blur for readability.
- `js/audio.js` computes gear and RPM once for the sound and instruments.
  The dials also work when muted and before audio starts.
- `js/cabindetail.js` shares dashboard positions with `js/driverdisplay.js`.
  The pod follows the steering column so the roadster's deep dash no
  longer puts the needles behind the wheel. The screen sits farther right
  to clear the driver's hand.
- The first version used a 512 × 128 texture and four triangles. The
  JavaScript bundle grew by 4,044 bytes. The current display still uses
  one draw call. See [Dashboard materials and cabin lighting](#dashboard-materials-and-cabin-lighting)
  for the updated resolution and geometry.

### Matched views against `a465aac`

| Market Street view | Draw calls | Triangles |
|---|---:|---:|
| Sedan | 308 → 309 | 1,705,375 → 1,705,379 |
| Sedan at night | 349 → 350 | 1,942,337 → 1,942,341 |
| Sports car | 297 → 298 | 1,674,393 → 1,674,397 |
| Van | 278 → 279 | 1,651,289 → 1,651,293 |
| Roadster | 277 → 278 | 1,650,322 → 1,650,326 |

All 22 matched views from 11 vehicles added the same one call, four
triangles and one texture. Peak texture count went from 58 to 59.
Total GPU memory was unavailable.

Chromium rendered the full street at 960 × 540 in software with SwiftShader.
Excluding the first cold frame, the other 21 staged views averaged
3,755 → 3,992 ms (0.27 → 0.25 FPS). The slowest sample gives a rough
1% low of 0.15 FPS in both runs. The timer included a pixel readback
and excluded screenshot encoding. Time through the first world frame
was 16.48 → 30.58 seconds. Other browser tests overlapped these runs,
including during startup. These timings cannot isolate the dashboard cost
or predict hardware performance. The display itself is allocated on first
entry into Driver view, after startup.

To repeat the comparison, keep the previous build in a separate directory
with its models. Run the previous build first, then the current build.
The script writes screenshots and reports under `screenshots/fidelity/driver/`.

```sh
npm run check
npm run build
PREVIOUS_URL=file:///path/to/previous/dist/index.html node tools/visual-driver.js
node tools/visual-driver.js
node tools/visual-cabins.js
node tools/visual-smoke.js
```

## Vehicle interiors

Open the [cabin comparison](../screenshots/fidelity/cabins/index.html).
Start with **Van · exterior**, then try **Van · seating**, **Sedan ·
dashboard**, **Sedan · door** and **Steering**. These fixed cameras show the cabin
trim and seating. For working gauges, see Driver view above.

The van now has one continuous side window on each side of the cab,
framed glass, a raised sill, wheel housings and a partition between
the seats and cargo bay. The front seats moved back inside the shell.
The muscle car's racing stripes now stop at the cabin. The game keeps
the original boarding paths, handling, collision dimensions and follow cameras.

| Vehicle | Seat moved back | Horizontal distance from hips to wheel hub |
|---|---:|---:|
| Van | 44.8 cm | 26.5 → 39.5 cm |
| Pickup | 19.9 cm | 26.5 → 38.2 cm |
| Muscle car | 16.2 cm | 26.5 → 38.0 cm |
| Sports car | 11.5 cm | 27.8 → 39.3 cm |

The animated driver, pedals and steering column share the new positions.
The cushions have side supports and perforated inserts. The door trim
includes latch recesses, speakers and stitching. The dashboards have
hooded gauges, vents, navigation and climate controls. The dial faces
and map come alive in Driver view. The steering wheel follows the driver's input.

### Comparison against `0fef96e`

| Matched view | Draw calls | Triangles |
|---|---:|---:|
| Van with driver | 14 | 51,036 → 51,421 |
| Sedan with driver | 14 | 51,298 → 51,297 |
| Sports car with driver | 14 | 50,934 → 50,929 |
| Parked van | 6 | 10,300 → 11,835 |
| Parked sedan | 6 | 10,330 → 11,711 |
| Open sedan door | 9 | 10,677 → 12,080 |

Looking back at the van partition now draws the wheel, which used to
sit behind that camera. This view went from 13 to 14 calls. The other
angles kept their draw counts. The additional trim shares the vehicle
and door meshes. A simpler rotating wheel offsets some of its cost.

`js/cabindetail.js` draws the artwork locally on the existing car
texture sheet. The sheet grows from 256 × 128 to 512 × 512 for detailed
cabins, adding about 1.17 MiB with RGBA mipmaps. The sequence still
reaches 18 textures. The occupied van's body buffers grew from 239 to
309 KiB. Total GPU memory was unavailable. The bundle grew by 7,246
bytes. There are no additional downloads or third-party assets.

The 864 × 486 Chromium SwiftShader replay uses 32 steering frames each
in the van and sedan with three warmup frames per vehicle. The two runs
averaged 253.61 → 145.39 ms per frame (3.94 → 6.88 FPS). The slowest
frame gives a 1% low of 2.73 → 6.26 FPS. Character files were ready
after 5.38 → 4.23 s. Timings include pixel readback and exclude image
encoding. The software runs were hours apart and sensitive to machine
load. They cannot establish a speedup or predict hardware frame rates.

To reproduce, build the two versions separately and run both commands
in the updated checkout.

```sh
PREVIOUS_URL=file:///path/to/previous/dist/index.html node tools/visual-cabins.js
node tools/visual-cabins.js
```

## Drivers across the fleet

Open the [fleet comparison](../screenshots/fidelity/fleet/index.html)
and select **Sedan · traffic** to see how the old driver disappeared
into the seat back. **Wagon · player** shows the front row moving
ahead of the door post. **Steering** replays the same turns in a
sedan and an SUV. In the game, open `dist/experiment.html` and watch
the traffic at a junction.

Sedans, hatchbacks, wagons, SUVs, pickups, vans, muscle cars, city
cars and taxis now share the nearby driver pool with the two sports
models and the bikes. A hired taxi gets priority within range so
its driver stays at the wheel during passenger boarding. Buses
keep their separate boarding and interior system.

The cabin supplies one set of seat, pedal and steering positions for
the driver and player. The visible body follows these positions from
the doorway into the seat. The original boarding path, camera, driving
controls and vehicle dimensions stay the same. The van's steering
column now ends inside the dashboard. Lower cushions give the driver
headroom in the smaller cars. At a distance, a simpler seated driver
shares the same steering position but holds the wheel still.

The check covers all six adult appearances, both hands through turns,
roof clearance, heel contact, taxi entry and exit, and the shared
limits on all three graphics presets. The other seat, steering and
boarding checks cover the player. No new model or texture files
are required. The [existing credits](../THIRD_PARTY_ASSETS.md) apply.

### Comparison against `5b9b1f2`

| Isolated traffic view | Draw calls | Triangles |
|---|---:|---:|
| Sedan | 6 → 14 | 11,086 → 38,696 |
| SUV | 6 → 14 | 10,618 → 46,058 |
| Pickup | 6 → 14 | 10,432 → 38,602 |
| Taxi | 6 → 14 | 11,266 → 38,876 |
| Sedan at 18 m | 6 | 11,086 → 11,937 |

The 864 × 486 steering replay covers 48 frames per vehicle after
four warmup frames each. Chromium SwiftShader took 142.91 → 201.01 ms
per frame on average, or 7.00 → 4.97 FPS. The slowest of the 96
frames gives a 1% low of 4.57 → 3.71 FPS. This includes a one-pixel
readback and excludes image encoding. The local character files
were ready after 4.01 → 4.75 s. These are isolated software-rendering
measurements. Full-city frame rates on hardware remain unmeasured.

The offline script grew by 447 bytes. The nearby sedan and its driver
use an estimated 0.27 → 1.14 MiB of visible mesh buffers. The driver's
shared maps account for about 11.67 MiB assuming RGBA and mipmaps.
This estimate excludes shared wheels, shader uniforms, bone textures
and renderer overhead. Total GPU memory was unavailable. Cumulative
texture count across the test rose from 18 to 72 as the sequence
exercised all six outfits. These maps are also used by pedestrians.

Build both versions separately. In the updated checkout run the two
commands below with the first URL pointing to the older build.

```sh
FLEET=1 PREVIOUS_URL=file:///path/to/previous/dist/index.html node tools/visual-traffic.js
FLEET=1 node tools/visual-traffic.js
```

## Traffic drivers and riders

Open `dist/experiment.html` and watch traffic go by at street level.
The [offline comparison](../screenshots/fidelity/traffic/index.html)
puts the same vehicles side by side. Choose **Roadster · traffic**,
**Sports · traffic**, either player view, or **Turning and leaning**
for a 96-frame replay of the roadster and motorbike.

The roadster now has a recessed footwell, a lower seat, a centre
console and a framed windscreen. Its driver remains visible out to
61 m. The sports car's cushion previously sat 2 cm below the floor.
It now sits 6 cm above it. The visible character scales to 86% of
the usual seated size while getting under the low roof. The actual
actor keeps the original boarding path, scale, camera and controls.
The player and nearby traffic use the same steering and pedal targets.

With `npc` enabled, nearby vehicles reuse the six local adult models,
including their different builds, skin tones and clothes. Bike riders
wear full-face helmets in four paint schemes, lean with the bike and
put a boot down when stopped. The game chooses an appearance once
per vehicle without drawing from the world's random sequence.
The [existing character credits](../THIRD_PARTY_ASSETS.md) apply.
No new model or texture files are required.

| Graphics preset | Detailed traffic occupants | Camera range |
|---|---:|---:|
| Low | 1 | 9 m |
| Medium | 2 | 13 m |
| High | 4 | 17 m |

These limits are separate from the pedestrian limit. The nearest
visible vehicles get priority, with a small preference for people
already visible. Beyond the limit or if a character file fails to
load, the vehicle uses its simpler built-in occupant. A change of
clothes, pose or helmet can be visible at that switch.

### Comparison against `347d624`

| Isolated traffic view | Draw calls | Triangles |
|---|---:|---:|
| Roadster | 6 → 14 | 10,254 → 39,400 |
| Sports car | 6 → 14 | 10,906 → 43,474 |
| Motorbike | 5 → 9 | 9,074 → 23,921 |
| Cruiser | 5 → 9 | 10,146 → 25,651 |
| Scooter | 5 → 9 | 9,275 → 24,780 |
| Motorbike at 18 m | 5 | 9,074 |

The offline script grew by 4,704 bytes. Cumulative texture count in
the isolated sequence rose from 18 to 46 as different outfits were
drawn. The models and maps are shared with pedestrians. Each additional
visible occupant has an independent skeleton and clothing colours.

The 864 × 486 replay circles a roadster and a motorbike for 48 frames
each after four warmup frames per vehicle. Chromium SwiftShader averaged
159.60 → 165.95 ms per frame (6.27 → 6.03 FPS, 1% low 2.74 → 3.02 FPS).
The slowest frame supplies the 1% low. Timings include a one-pixel
readback and exclude image encoding. Character assets were ready after
5.72 → 5.31 s with the simulation paused. This software test isolates
the vehicles. Full-city performance on hardware remains unmeasured.

The player’s hair now clears the sports car roof by 6 cm. In the
roadster the player's eye height dropped from 1.69 to 1.29 m above
the road. The comparison checks the wheel and handlebar contacts,
three stationary left boots, driver removal, reuse and all three
graphics limits. The car boarding check compares the seats against
their cushion, pedal and wheel measurements, and checks unchanged
gameplay transforms against the earlier build.

To reproduce, build both versions separately. Run these in the updated
checkout with the first URL pointing to the previous offline build.

```sh
PREVIOUS_URL=file:///path/to/previous/dist/index.html node tools/visual-traffic.js
node tools/visual-traffic.js
```

## Bike bodywork

Open `dist/experiment.html` to see the new models in traffic and at
parking spots. Use `?visuals=vehicles` to try the vehicles alone.
The [offline gallery](../screenshots/fidelity/bikes/index.html) compares
the models from the front, side and rear and shows both player and
traffic riders. The three bikes outside the Market Street cycle shop
were staged for the comparison. Their normal spawn locations are unchanged.

The motorbike has a vented fairing, a split headlight, a raised tail and
a short upswept silencer. The cruiser has a two-tone tank, a finned
V-twin, twin pipes and a sprung rear suspension. The scooter has an
open footwell, a chrome-trimmed leg shield and a vented engine cover.
These are original procedural meshes built by `js/bikebodies.js`.
They use the existing paint, glass, metal and lamp shaders. There are
no added third-party assets, texture files or downloads.

Bikes start with a simpler body. The detailed one appears within 32 m
of the camera and stays until the bike passes 36 m. Both versions use
the same two meshes for bodywork and lights and the existing rotating
wheel instances. The geometry cache distinguishes type, colour, detail
and presence of a traffic rider. Controls, collisions, wheel positions,
boarding and the original artwork path are unchanged.

### Comparison against `f01aeea`

| Body and lamps | Previous triangles | Near | Distant | Near buffer bytes | Distant buffer bytes |
|---|---:|---:|---:|---:|---:|
| Motorbike | 600 | 4,710 | 636 | 237,436 | 33,076 |
| Cruiser | 570 | 5,782 | 822 | 293,764 | 43,784 |
| Scooter | 572 | 4,911 | 615 | 238,026 | 30,838 |

These are vertex and index buffer sizes per cached colour, excluding
wheels, helmets and riders. A traffic rider adds 1,096 triangles and
41,116 bytes at either distance. The offline script grew by 11,978 bytes.
In the staged Market Street view, draws stayed at 201 and textures at
33. Rendered triangles rose from 863,004 to 890,314. Visible mesh
buffers grew by 680,498 bytes. These estimates exclude driver overhead.

The isolated motorbike test moves the camera around a leaning rider at
864 × 486. After six warmup frames it measures 100 frames including a
one-pixel readback. On Chromium SwiftShader the back-to-back comparison
averaged 75.03 → 97.67 ms (13.33 → 10.24 FPS, 1% low 9.72 → 6.53 FPS).
The 1% low here is just one frame. An earlier pair averaged
70.84 → 101.13 ms. The extra detail has a measurable cost in this
software renderer. These results cannot predict hardware frame rates
in the city. Navigation to character assets ready with the game loop
paused took 5.16 → 4.73 seconds in the back-to-back run.

All seven world views matched camera position, orientation, field of
view and game time. The farmland capture waits for the distant terrain
and vegetation queues to finish before comparing the horizon.
The 186-frame replay checks mounting from both sides, helmet handling,
foot placement, riding contacts and getting off. The rider budget
accounts for the measured change in body and light geometry separately.

The distant switch can still reveal a change in trim. The simpler
traffic riders can intersect the tank or footboards. The mirrors and
instruments are decorative and the forks stay fixed as the wheel steers.

### Reproduce the comparison

Build each revision separately. From the updated checkout, set
`old` to the previous offline build. The tools write under
`screenshots/fidelity/bikes/`, which is ignored by Git.

```sh
old=file:///path/to/previous/dist/index.html
views='^(harbour|islands|market|jungle|summit|portrait)$'
for pass in before after; do
  url="$old"
  if [ "$pass" = after ]; then url="file://$PWD/dist/index.html"; fi
  GAME_URL="$url" SAMPLES=1 node tools/visual-check.js bikes/$pass "$views"
  GAME_URL="$url" OCEAN=1 SETTLE_PLANTS=1 SAMPLES=1 node tools/visual-check.js bikes/$pass/fields '^farm$'
  GAME_URL="$url" BIKES=1 SAMPLES=1 node tools/visual-check.js bikes/$pass/street '^showcase$'
done
BIKES=1 PREVIOUS_URL="$old" node tools/visual-riding.js
BIKES=1 node tools/visual-riding.js
PREVIOUS_URL="$old" node tools/visual-bikes.js
node tools/visual-bikes.js
```

## Riding a motorbike, scooter or cruiser

Open `dist/experiment.html` and press **E** beside a parked bike. Try
approaching from either side. Ride forward, come to a stop and press
**E** again to get off. The offline comparison at
`screenshots/fidelity/riding/index.html` lets you pause and drag through
186 frames or pick a close-up of the visor, saddle or boot.

The rider lifts the helmet with both hands, puts it on and reaches for
the bars. On the motorbike and cruiser the far leg swings over the tail.
On the scooter it steps through the front opening. At a stop the rider
shifts weight and plants the left boot. Pulling away brings it back to
the peg or floorboard. A rider who kept the helmet after a fall skips
the pickup when getting back on.

The animation follows the existing boarding phases and bike lean.
Foot placement assumes a locally level road. Shoes and clothing can
still intersect the bike or uneven ground. Traffic riders keep their
simpler models.

### Comparison against `9b5960b`

All six combinations of bike and approach side matched the previous
player positions, headings, phase timing and bike state in the test.
Previously the stopped left heel floated 31–40 cm above the road.
The heel and toe now land within 2 mm of the flat test surface.
Both palms stayed within 1.5 cm of the helmet targets during the
sampled lift and return. At speed the wrists and boots matched the
previous riding contacts within 2 mm.

| Isolated motorbike view | Draws | Triangles | Textures |
|---|---:|---:|---:|
| Picking up the helmet | 12 → 13 | 42,688 → 43,496 | 17 |
| Stopped | 12 → 9 | 42,688 → 31,260 | 17 |
| Riding | 12 → 8 | 42,688 → 31,258 | 17 |

The boot shadow costs one draw near the ground. The full-face helmet
hides the covered face and hair. The shared helmet buffers grew from
5,160 to 39,332 bytes. Each visible parked helmet adds 806 triangles
over the old model in the existing batch. The offline game script grew
by 5,635 bytes. No new texture files are required.

At 704 × 396 the isolated 24 Hz replay averaged 51.73 → 47.09 ms
per rendered frame (19.33 → 21.24 FPS, 1% low 8.44 → 8.38 FPS).
The 1% low uses the two slowest frames. Time from navigation to
character assets ready with the game loop paused was 7.01 → 4.08 s.
These are separate Chromium SwiftShader runs with six warmup frames.
Frame times include a one-pixel readback and exclude image encoding.
They do not predict performance on hardware in the full city.

Build both revisions separately. Run these from the updated checkout
with the first URL pointing to the earlier build.

```sh
PREVIOUS_URL=file:///path/to/previous/dist/index.html node tools/visual-riding.js
node tools/visual-riding.js
```

## Getting into and out of cars

Open `dist/experiment.html` and press **E** alongside a parked car.
Try both front doors. Press **E** again at a stop to get out. The
offline viewer at `screenshots/fidelity/boarding/index.html` includes
a 100-frame replay and 16 stills. Pause and drag through the doorway
or select **Inside pull** for a closer view.

The player reaches for the handle, steps over the sill one foot at a
time, ducks under the roof and turns onto the cushion. The driver's
footwell and steering wheel appear as the door opens. The arms and legs
settle onto the same wheel and pedal targets used while driving. The
inside door trim, armrest and pull move with the door. Nearby drivers
can keep their detailed appearance through boarding, within the usual
crowd limit. Once they drive away the car uses its regular traffic driver.

The game still controls the boarding sequence, car and camera. Taxi
passengers use the existing rear seat and disappear during the ride.
The van retains its fixed doors. Bikes and high-speed bailouts keep
their existing animations. The motion uses joint targets and has no
collision solver for clothing, arms or shoes. Some intersections and
short reaches remain, especially on long doors and tall vehicles.

### Comparison against `e90a1b5`

The player and door transforms and the timing of each boarding phase
matched across 11 car models, a passenger-side entry and a rear-seat
ride. In the sedan the lowest heel went from 16.6 cm below the road
to level with it. The left heel previously jumped 20.1 cm when driving
started. Both heels and wrists now move less than 1 mm at that instant.
The palm marker stayed within 1.5 cm of the inside pull on the four
sampled frames. The checks also followed two nearby drivers getting
out and back in.

| Isolated sedan view | Draws | Triangles | Textures |
|---|---:|---:|---:|
| Player stepping in | 15 → 16 | 49,335 → 51,675 | 17 |
| Player driving | 13 | 51,328 | 17 |
| Nearby driver opening the door | 15 → 22 | 11,793 → 38,225 | 18 → 27 |
| Nearby driver stepping out | 22 | 38,175 → 38,225 | 27 |

The nearby character model and textures now appear earlier. Texture
counts are cumulative. The driver's door adds 4,700 bytes of vertex
and index buffers per cached sedan colour. The wheel, cabin and people
reuse existing assets. The offline script grew by 4,184 bytes.

At 704 × 396, the isolated sedan replay averaged 105.55 → 126.94 ms
per frame (9.47 → 7.88 FPS, 1% low 2.60 → 5.10 FPS). Character assets
were ready in 4.17 → 4.60 seconds with the world loop paused. Each build
ran separately with six warmups and 100 frames of motion. The timer
included posing, rendering and a one-pixel readback, excluding encoding.

The second test alternated builds in five-frame blocks with the driver
partway through the doorway, after ten warmups per build. At 736 × 416,
the car and player alone used 13 → 14 draws and 42,813 → 45,153 triangles.
Frame time increased from 75.41 to 91.67 ms (13.26 → 10.91 FPS, 1% low
10.09 → 4.81 FPS). The extra cost is visible in both boarding tests.

Both measurements use Chromium SwiftShader. The 1% low is the slowest
of 100 frames. Host load varies. Testing on the Radeon and M3 remains open.

Build `e90a1b5` separately and keep its offline files. In the updated
checkout run the comparison with

```sh
npm run check
npm run build
PREVIOUS_URL=file:///absolute/path/to/previous/dist/index.html node tools/visual-boarding.js
node tools/visual-boarding.js
PREVIOUS_URL=file:///absolute/path/to/previous/dist/index.html node tools/visual-gestures-benchmark.js --boarding
```

## Sitting down and standing up

Open `dist/market.html` and press **E** near a bench. Press **E** again
or start walking, including while the player is still bending their
knees. At a lounger, watch the heels lift as the player reclines. The
offline comparison at `screenshots/fidelity/seat-motion/index.html` has
a pause button, a frame slider and nine stills.

The detailed player and nearby guests turn, plant their feet and reach
forward to balance. Contact shadows follow the hips and shoes. The
motion follows each actor across changes of character model and stays
relative to the deck on ships. The seat changes hands immediately.
Movement and collision checks continue during the rise. This can still
cause some sliding during quick exits or clipping near furniture.
Distant characters keep the simpler poses.

### Comparison against `4ff2c03`

At 24 frames per second the largest single-frame movement of the left
hip joint fell from 80.4 to 6.9 cm on a chair, 80.4 to 6.6 cm for a guest
and 127.9 to 9.7 cm on a lounger. Both shoe markers stayed within 2 mm
of their planted positions during the main bend. The replay also checks
a half turn, an interrupted sit, accelerating walk and sprint exits and
a chair on a translating, rotating deck. Player positions, headings and
seat state matched the previous build throughout the scripted inputs.

The isolated chair used 10 draws, 38,786 triangles and nine textures
in both builds. The offline script grew by 3,359 bytes. The animation
reuses the same skeletons, geometry, textures and contact shadow batch,
so estimated additional GPU asset memory is zero.

At 704 × 396 the chair replay averaged 33.76 → 32.74 ms per frame
(29.62 → 30.55 FPS, 1% low 17.30 → 18.42 FPS). Time from opening the
offline page to character assets ready was 4.16 → 4.28 seconds. Each
Chromium SwiftShader run used six warmups and 100 timed frames including
posing, rendering and a one-pixel readback. Image encoding was excluded.
The 1% low is the slowest frame. Host load varies between runs. These
figures do not establish performance on the Radeon or M3.

Build `4ff2c03` separately, then run these commands in the new checkout.

```sh
npm run check
npm run build
PREVIOUS_URL=file:///absolute/path/to/previous/dist/index.html node tools/visual-seat-motion.js
node tools/visual-seat-motion.js
```

## Seated posture and foot placement

Open `dist/market.html` and use **E** by a chair or bench. Move to stand
up. Try the loungers at the beach and hotel, or take a Roadster for a
drive. The local viewer at `screenshots/fidelity/seats/index.html`
compares 13 still views with matching cameras.

The detailed characters now bend their knees to place each shoe on its
support. Seat height, leg length and individual stance determine the pose.
Palms rest along the slope of the thighs. A lounger lets the person lean
back and extend both legs. Soft shadows use the existing contact batch.
The floor on a moving ship follows the deck.

The occupied car has a footrest and accelerator. Their inclines also set
the angles of the driver's shoes. Each two-wheeler has separate targets
for its footboards or pegs. The boarding anchors, controls, collision
geometry and saved state stay the same. The pedals are static. Boots,
fingers and clothing can still intersect nearby surfaces, particularly
in low cabins. Distant figures retain their simpler poses.

### Comparison against `c483157`

Heel markers were 10 cm high on the chair and 12 cm high on the bench.
The six seated guests had gaps from 7.4 to 10.7 cm. Heel and forefoot
markers now meet the test floors within 2 mm. The checks also cover the
lounger, all three bikes and 11 cars, including both hands at centre and
full steering lock. These measurements cover joint offsets only.

| Isolated view | Draws | Triangles | Textures |
|---|---:|---:|---:|
| Player on a chair | 9 → 10 | 38,780 → 38,786 | 17 |
| Three guests, first group | 31 | 83,090 → 83,102 | 45 |
| Roadster | 11 | 44,368 → 44,572 | 10 |
| Sedan | 11 | 44,466 → 44,806 | 10 |
| Motorbike | 10 | 39,422 | 17 |

The offline script grew by 3,860 bytes. No model or texture files were
added. The occupied Roadster and sedan bodies add about 17.4 and 23.9 KiB
respectively to their vertex and index buffers per cached variant.
Texture counts accumulate during the run. The seated player adds one
draw if no other character is already casting contact shadows.

The isolated lap view at 800 × 450 averaged 51.95 → 66.41 ms per frame
(19.25 → 15.06 FPS, 1% low 12.35 → 9.13 FPS). Offline navigation to
character assets ready took 4.03 → 4.20 seconds with the game loop paused.
These were separate runs with eight warmups followed by 100 timed frames.

In the second test four seated adults at 736 × 416 used 29 draws in both
builds and 124,332 → 124,348 triangles. After ten warmups the two builds
alternated in five-frame blocks. Mean frame time was 104.79 → 106.09 ms
(9.54 → 9.43 FPS, 1% low 6.38 → 5.25 FPS).

Both tests use Chromium SwiftShader and a one-pixel readback. The 1% low
is the slowest frame of 100. Host load affects these measurements. Neither
test establishes full-world performance on the Radeon or M3.

Build `c483157` separately and keep its offline build. From the updated
checkout run

```sh
npm run check
npm run build
PREVIOUS_URL=file:///absolute/path/to/previous/dist/index.html node tools/visual-seats-check.js
node tools/visual-seats-check.js
PREVIOUS_URL=file:///absolute/path/to/previous/dist/index.html node tools/visual-gestures-benchmark.js --seats
node tools/visual-smoke.js
node tools/rig-check.js
node tools/visual-people-check.js
```

## Hands on the wheel, handlebars, phones and railings

Open `dist/market.html` and drive a Roadster for the clearest view of the
driver. Watch for sightseers taking pictures on Sunset Cay. The cruise
ship passengers are in the old world with `?world=old&visuals=all`.
Open `screenshots/fidelity/grips/index.html` locally to pause a turn,
scrub through 100 frames or compare 12 still views.

The detailed driver reaches for two points on the rotating rim or for
the handlebar grips of each bike. The elbows bend to keep both hands in
place. An occupied car has a recessed cabin so its body no longer covers
the driver's arms. Traffic and empty cars retain their existing models.
Sightseers share one batch of phones per crowd. The camera preview is a
static illustration. Deck passengers lean forward to rest their palms on
the rail, allowing for different heights. The original seat coordinates,
steering input, gesture triggers and navigation are unchanged.

The contact check measures wrist offsets in world space, with a 2 mm
tolerance at centre and both steering limits. It also checks a phone,
two people at a rail, and removal of props when poses change. These are
fixed contact points. Individual fingertips, clothing and legs can still
clip, especially in tight cabins. The distant crowd uses simpler poses.
The seated posture pass above adds foot and cushion contacts.

### Comparison against `e475b98`

| Isolated view | Draws | Triangles | Textures |
|---|---:|---:|---:|
| Roadster | 10 → 11 | 41,684 → 44,368 | 10 |
| Sedan | 10 → 11 | 42,516 → 44,466 | 10 |
| Motorbike | 10 | 39,422 | 17 |
| Sightseer | 14 → 15 | 27,550 → 27,906 | 27 |
| Two passengers | 22 | 62,412 | 45 |

Texture counts accumulate across the views. No textures or external
assets were added. The offline script grew by 7,355 bytes. The Roadster
body and steering wheel use about 158.33 → 280.92 KiB of vertex and index
buffers. A phone batch adds 23.1 KiB of geometry plus instance data.
These estimates exclude cached variants, materials and driver overhead.

At 800 × 450 in Chromium SwiftShader, the Roadster turn took
114.08 → 129.37 ms per frame on average, equivalent to
8.77 → 7.73 FPS. The 1% low was
5.69 → 4.98 FPS. The test uses 10 warmups, then 100 timed frames,
including a one-pixel readback to wait for rendering. Image encoding is
outside the timer. Navigation to character assets ready took
3.90 → 5.38 seconds in single offline launches with the world loop paused.
Host load affects both runs. These isolated software captures cannot
predict full-world frame rates on the Radeon or M3.

To reproduce, build `e475b98` in a separate directory and keep its
`dist` folder. Run the following from the updated checkout.

```sh
npm run check
npm run build
PREVIOUS_URL=file:///absolute/path/to/previous/dist/index.html node tools/visual-grips-check.js
node tools/visual-grips-check.js
node tools/rig-check.js
node tools/visual-people-check.js
node tools/visual-smoke.js
```

## Hands, shoulders and clothing

Open `dist/market.html` and look at people waiting to cross or walking
past the shops. Open `screenshots/fidelity/hands/index.html` locally
to compare walking, running and 13 still views. The folded hands appear
from two angles. The raised sleeves test shows the backs of two shirts.

The player and six adult pedestrians use their existing local models.
At load time `js/arms.js` fits the joints in each hand to its width, assigns
three segments per finger and two per thumb, and adds collarbones. The
resulting 45 joints share the original four bytes of skin weights per vertex.
The shoulders move with the arm swing. A compensating rotation keeps the
upper arm pointing in the intended direction. The fitter leaves room
beneath short sleeves and collars. The folded pose offsets the wrists in
height and depth, and each finger curls by a different amount as the
hand relaxes or closes for a run. Navigation and gesture triggers are
unchanged.

The checks cover all seven skeletons, packed weights, the shoulder swing,
the running grip and the 100-frame clip. The wrist poses are authored,
so other combinations of proportions, clothing and gestures can still
leave gaps or cause clipping. The object contacts added in the next
pass are described above.

### Performance against `9d37ccf`

The body, face, hair, brows, eyes, outfit and shoes now share one skeleton
per actor. Three.js uses a 16 × 16 floating-point texture for both the
21-joint source and the 45-joint fitted skeleton on this renderer. Sharing
it saves six textures, an estimated 24 KiB per detailed character. Visible
mesh storage and local model sizes stayed the same. The offline script
grew by 3,430 bytes.

In an isolated four-person walk, both builds used 28 draws and 124,324
triangles. After ten warmups, 100 timed frames per build alternated in
five-frame blocks at 736 × 416. Mean frame time changed from 119.20 to
117.76 ms, average FPS from 8.39 to 8.49 and the 1% low from 5.02 to
5.85 FPS. The 1% low is the slowest frame in this sample. These are
Chromium SwiftShader results. The small difference in average speed
could reflect host load. The Radeon and M3 remain untested.

The three Medium views at 960 × 540 kept the same draw counts. The
crossing includes live traffic. The other two views use fixed groups.
Texture counts accumulate as the camera visits each scene.

| View | Calls | Triangles before → after | Textures before → after |
|---|---:|---:|---:|
| Market Street crossing | 260 | 1,080,416 → 1,080,328 | 78 → 60 |
| Bookshop close-up | 232 | 718,517 → 718,517 | 93 → 69 |
| Outside the bookshop | 239 | 763,836 → 763,836 | 123 → 87 |

The matched launches before the last wrist adjustment took 12.18 and
12.76 seconds, with the three views averaging 3,569 → 3,270 ms,
2,044 → 2,087 ms and 2,365 → 2,067 ms over two renders each. In a
later session, the final captures took 19.46 seconds to launch and
10,817, 6,044 and 6,376 ms to render respectively. Those single launches
and short samples vary too much to infer a change in game speed.

Build `9d37ccf` separately and set `PREVIOUS_URL` to the file URL of
its `index.html`. Build this version and run the checks below.

```sh
for pass in before after; do
  url="file://$PWD/dist/index.html"
  if [ "$pass" = before ]; then url="$PREVIOUS_URL"; fi
  PEOPLE=1 PAVEMENT=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "hands/$pass" '^(zebra|friends|promenade)$'
done
PREVIOUS_URL="$PREVIOUS_URL" node tools/visual-hands-check.js
env -u PREVIOUS_URL node tools/visual-hands-check.js
PREVIOUS_URL="$PREVIOUS_URL" node tools/visual-gestures-benchmark.js --hands
node tools/rig-check.js
node tools/visual-people-check.js
node tools/visual-smoke.js
```

## Distant pedestrians

Open `dist/market.html` and watch people across the street as you approach
the crossing. The offline comparison at `screenshots/fidelity/distant/index.html`
includes four street views and a 21-frame sequence of the same six adults.

The distant crowd uses the same skin tones, hair colours, outfit choices
and gestures as the close-up walkers. The [crowd texture](crowd-asset.json)
stores separate tint weights for six sets of features and clothing. Its
generator traces horizontal rings through the existing dressed models,
including the eyes, brows, hairlines and jacket panels. One material reads
the texture and adjusts the shapes and hem lengths for each person.
The separate hair mesh now draws just the loose ponytails. The original
graphics mode keeps its existing models. Low, Medium and High still allow
one, three and six nearby detailed adults respectively.

The fixed-framing High test backs away from 11.9 to 18.3 metres. Mean
absolute RGB change across the image between the first and last frames
fell from 14.11 to 9.78 out of 255 against `9b67514`. That includes the
change in perspective and idle motion. The simpler hands, shoes, shoulder
joins and shaded faces remain visible if you zoom in. Short sleeves can
also clip on the close-up rigs. Specialised crowds still need their own
matching distant uniforms.

### Performance against `9b67514`

The isolated walking test drew 24 adults at 736 × 416 in Chromium
SwiftShader. It alternated between builds over 100 measured frames per
build after ten warmup frames. The 1% low here is the slowest frame.
The more complex shading costs time in software even with slightly fewer
triangles. The integrated Radeon and M3 still need hardware measurements.

| Walking crowd | Previous | Updated |
|---|---:|---:|
| Draw calls | 8 | 8 |
| Triangles | 28,368 | 28,256 |
| Mean frame time | 28.93 ms | 36.50 ms |
| Average FPS | 34.56 | 27.40 |
| 1% low FPS | 25.13 | 21.60 |

Medium street views used one warmup and two synchronous renders per view
at 960 × 540. Texture counts include earlier views. World readiness was
11.87 seconds in both single launches. The embedded 127,103-byte PNG
and renderer changes added 174,732 bytes to the offline script. Estimated
extra GPU storage is 1.33 MiB for a 512 × 512 RGBA texture with mipmaps
plus 38,412 bytes of visible mesh buffers in these scenes.

| View | Mean ms before → after | Calls | Triangles before → after | Textures |
|---|---:|---:|---:|---:|
| Market Street | 2,814 → 2,828 | 200 | 912,023 → 908,427 | 46 → 47 |
| Crossing | 2,481 → 2,459 | 248 | 1,017,008 → 1,014,940 | 62 → 63 |
| Nearby walkers | 1,974 → 1,951 | 237 | 773,288 → 772,508 | 92 → 93 |
| Across the pavement | 1,938 → 1,866 | 220 | 717,293 → 716,561 | 92 → 93 |

Build `9b67514` separately and set `PREVIOUS_URL` to the file URL of
its `index.html`. Build this version, then run the checks below.

```sh
for pass in before after; do
  url="file://$PWD/dist/index.html"
  if [ "$pass" = before ]; then url="$PREVIOUS_URL"; fi
  PEOPLE=1 PAVEMENT=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "distant/$pass" '^(market|zebra|distance|promenade)$'
done
PREVIOUS_URL="$PREVIOUS_URL" node tools/visual-contact-check.js --distant
PREVIOUS_URL="$PREVIOUS_URL" node tools/visual-gestures-benchmark.js --distant
```

## Walking on Sunset Cay

Open `dist/market.html` for Harbour Town or `dist/trail.html` for Lone Peak.
The offline comparison in `screenshots/fidelity/contact/index.html` has
five matched views and a slider for the distance transition.

- The player and nearby adult walkers sample the ground separately under
  each shoe. On a slope, the renderer aligns the sole to the surface in
  the shoe's own coordinates. At a kerb, it lowers the visible pelvis
  and bends the higher knee. Drops beyond 19.5 cm are ignored. The camera,
  collision body and walking controls stay on the original path.
- Harbour Town pedestrians and Lone Peak hikers look ahead by up to 0.95
  seconds. Nearby pairs use a four-metre grid to find potential conflicts.
  Their visible sidesteps are limited to 88 cm in town and 53 cm on the
  trail. The simulation retains the original positions, so interactions
  can be slightly offset during a pass. Dense groups, narrow doorways,
  obstacles and mixed crowds can still produce overlaps.
- Ordinary adult walkers share pixels between their two levels of detail
  near the distance limit. If two walkers compete for one slot, the first
  fades out before the second fades in. The limits stay at one, three and
  six detailed adults. The pattern can be visible on silhouettes. Beach
  uniforms keep the previous switch. The new script adds 5,378 bytes to
  the build, with no new art files.

### Checks against `9fecfb4`

The hiker's lowest sampled sole vertex sat 1.1 mm above the ground.
The player passed a 15 cm kerb test and a two-metre drop test.
Three staged encounters kept body centres at least 70 cm apart. These
covered an oncoming pair in town, a walker passing a stationary person,
and two hikers. The staged distance test measured mean absolute RGB change
between consecutive frames at fixed framing. Its largest change fell
from 5.59 to 0.90 on a scale of 0 to 255. The Low test also verified that
a nearer person could take over the single slot without exceeding the cap.

The crossing uses live pedestrians. The other four comparisons use fixed
positions. Each view used one warmup and two timed Medium renders at
960 × 540 with synchronous readback. Draw calls, triangles and texture
counts matched for each pair. World readiness took 11.55 and 11.61 seconds
in single launches. These Chromium software timings vary with host load.
Frame rates on the target GPUs remain unmeasured.

| View | Mean ms before | Mean ms after | Calls | Triangles | Textures |
|---|---|---|---|---|---|
| Passing | 2,436 | 2,421 | 238 | 735,985 | 76 |
| Kerb | 2,180 | 2,198 | 186 | 659,752 | 46 |
| Lone Peak | 1,196 | 1,208 | 137 | 460,003 | 77 |
| Crossing | 2,648 | 2,318 | 277 | 1,070,777 | 93 |
| Bookshop | 1,965 | 1,975 | 243 | 778,468 | 109 |

Build `9fecfb4` separately and set `PREVIOUS_URL` to the file URL of its
`index.html`. Build this version and run the following in the project root.

```sh
for pass in before after; do
  url="file://$PWD/dist/index.html"
  if [ "$pass" = before ]; then url="$PREVIOUS_URL"; fi
  CONTACT=1 PEOPLE=1 PAVEMENT=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "contact/$pass" '^(zebra|promenade|kerbStep|passing|slopeStep)$'
done
PREVIOUS_URL="$PREVIOUS_URL" node tools/visual-contact-check.js
node tools/rig-check.js
node tools/visual-people-check.js
node tools/visual-smoke.js
```

## Walking and waiting

Open `dist/market.html` and watch the pedestrians approach the crossing.
To compare individual steps, open `screenshots/fidelity/gestures/index.html`
locally. Pause and drag the slider. The menu also includes three people
sharing one base face and four views from Market Street.

- `js/streetmotion.js` uses the existing appearance seed to vary stance,
  starting foot, step length, arm swing, expression and timing. A clock
  advances once per game step. Extra renders leave it alone.
- The visual walk uses distance travelled and body scale to time the
  steps. The leg angles are solved from the target ankle position.
  Walkers ease into a resting pose in 0.22 seconds. Their weight shifts
  to one side as they breathe, glance around or rest a hand on a hip.
  The distant crowd uses the same pose with simpler joints and faces.
- Each dressed template shares vertex offsets for jaw shape, nose,
  mouth corners, eyebrows and eyelids. Each nearby walker gets separate
  weights for those offsets. Switching a model to beach duty clears them.
  The six sets of offsets total 1,306,080 bytes of CPU arrays. Rendering
  can also upload them to the GPU. The bundled script grew by 4,661 bytes.
  No new models, textures or network requests are needed.
- This pass covers ordinary adult pedestrians. The player, specialised
  actions, seated poses and running retain their previous movement.
  Faces still share skin maps and haircuts. Hand contact is approximate.
  Steps can slip while turning, starting, stopping or crossing uneven ground.
  The later walking pass adds slope and kerb support for nearby walkers.

The four-person replay covers 100 frames at 24 steps per second. The
largest forward ankle drift measured between consecutive planted frames
was 0.052 mm over 159 samples on level ground at 1.42 m/s. This excludes
changes of pace and direction. The test also checked blinking, independent
face shapes and the return to rest.

### Render cost against `31970cf`

The dedicated walking benchmark alternated two offline builds in Chromium
using SwiftShader. Each rendered four walkers in isolation at 736 × 416.
After ten warmup frames per build, it timed 20 blocks of five frames per
build, reversing the order each block. Timing includes a pixel readback.
The slowest of 100 frames determines the 1% low.

| Four walkers | Mean ms | Mean FPS | 1% low FPS | Draw calls | Triangles |
|---|---|---|---|---|---|
| Previous | 138.2 | 7.24 | 4.83 | 28 | 124,324 |
| Updated | 143.0 | 6.99 | 4.62 | 28 | 124,324 |

The separate Medium street captures at 960 × 540 used one warmup and two
timed frames per view. They ran in separate sessions. Calls, triangle
counts and texture counts matched for each pair. The crossing uses live
pedestrians. The other views use a fixed cast.

| View | Mean ms before | Mean ms after | Calls | Triangles | Textures |
|---|---|---|---|---|---|
| Crossing | 3,315 | 4,457 | 260 | 1,083,080 | 77 |
| Close up | 2,032 | 2,710 | 234 | 719,257 | 92 |
| Bookshop | 2,059 | 2,748 | 239 | 764,896 | 122 |
| Across the road | 1,987 | 2,535 | 225 | 707,867 | 122 |

The isolated test took 3.5% longer. The separate street captures took
28–34% longer and world readiness went from 14.17 to 19.35 seconds in
one navigation each. The two tests cover different workloads. The street
results include host and streaming variability. Neither test establishes
the impact on the target GPUs.

To reproduce the comparison, build `31970cf` separately and set
`PREVIOUS_URL` to the file URL of that build's `index.html`. Then build
this version and run the following from the project root.

```sh
PREVIOUS_URL="$PREVIOUS_URL" node tools/visual-gestures-check.js
env -u PREVIOUS_URL node tools/visual-gestures-check.js
for pass in before after; do
  url="file://$PWD/dist/index.html"
  if [ "$pass" = before ]; then url="$PREVIOUS_URL"; fi
  PEOPLE=1 PAVEMENT=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "gestures/$pass" '^(zebra|friends|promenade|distance)$'
done
node tools/visual-gestures-viewer.js
PREVIOUS_URL="$PREVIOUS_URL" node tools/visual-gestures-benchmark.js
node tools/visual-people-check.js
node tools/visual-smoke.js
```

## People of Harbour Town

Open `dist/market.html` and walk past the shops towards the crossing.
High shows up to six detailed adults at once. The local comparison in
`screenshots/fidelity/people.html` includes street views and staged groups
at the bookshop, using the same camera and positions in both builds.
See the [crowd performance report](people-performance.md) for timings.

The six dressed templates include three women and three men, with younger
and older adults. The source models use MakeHuman's African, Asian and
European shape presets and skin maps. These are art inputs. No ethnicity
is assigned to a simulated character or used in behaviour.

- `js/wardrobe.js` selects a stable appearance independently of shirt colour.
  Town walkers derive the seed from two values already drawn at spawn.
  The renderer uses a separate random sequence for height, build, hair,
  skin, fabric colours and patterns. It leaves the game random stream
  and the original clothing data alone.
- Each template offers four skin tones. The same adjustment applies to
  the face and exposed limbs. Tops and trousers use 16 and eight colours
  respectively. The fabric shader uses the connected garment panels to
  find the shirt, including its cuffs. It keeps the cloth folds and seams.
  Some T-shirts have coloured bands. Jackets and pinstriped shirts keep
  their original pattern. Hair has seven base colours and five greys.
- At distance, the existing eight instanced parts carry the same palette
  and proportions. Bob and ponytail silhouettes use an extra instance in
  the hair batch. The distant bodies have simpler faces and clothing.
  The later walking pass blends ordinary pedestrians across the transition.
- People waiting at a zebra crossing keep individual places along the
  kerb. The display offset fades when they start to cross. Routing, signal
  timers, collision and interaction coordinates stay on the original
  graph, so the displayed and logical positions can differ while waiting.
  The later walking pass adds visual spacing for moving pedestrians.
- The player, children and specialised beach uniforms keep their existing
  models. Repeated faces, clothing cuts and logos remain visible. There
  is no new player customisation menu.

The built game script grew by 6,141 bytes from `1bb53a4`. The three new
models add 4.79 MiB on disk plus 6.39 MiB for the offline copies.
The [asset inventory](character-assets.json) records the files and hashes.
The crowd test checks 600 appearance seeds, a town population, walking
poses, model reuse across clothing changes, camera turns and a crossing
with six people on each side. The fixed test population of 220 town
walkers included all six models, with 30 to 44 people per model. Gameplay
uses the normal spawn sequence, so the mix varies between sessions.
The test saves standing and walking previews in
`screenshots/fidelity/people-0.png` and `screenshots/fidelity/people-1.png`.

Draw calls held steady in all 14 comparisons. On the software renderer,
the Medium views took 12.4% longer on average. Low at car hire went from
408.6 to 403.8 ms per frame with 109 draw calls in both final frames.
That view only had the player in full detail, so it gives little indication
of performance in a dense crowd. Hardware frame rates remain unmeasured.

## Market Street paving and visibility

Open `dist/market.html` and walk along the shopfronts. Look down at the
two rows of terracotta pavers, the stone kerb and the yellow tactile
panels at zebra crossings. The local gallery at
`screenshots/fidelity/pavement.html` compares 14 views including the
bookshop, the bakery yard and the street at dusk. The
[performance report](pavement-performance.md) compares both builds.

- The road strips use their existing along-street and cross-street
  coordinates. The new pattern follows bends and grades, with kerb joints
  at metre intervals. Corner patches keep their plain paving. The inset
  texture and studs depend on surface detail being enabled. Neither
  changes the walking surface or the crossing logic.
- The 19 Market Street planters alternate with existing lamp posts. Their
  flowers reuse the island garden texture. They are decorative and
  passable, with no change to pathfinding, shop entrances or collision
  boxes. The outermost planter corner lies 74 cm from the kerb. The
  offline bundle grew by 5,621 bytes with no new asset files.
- On `landscape`, the town groups nearby trim, back yards, foliage and
  shop interiors by building inside the existing tile meshes. Each group
  keeps its bounds and a copy of its original indices. The renderer skips
  groups outside the camera view unless their shadows could reach it.
  It updates the variable part of the index buffer when visibility
  changes. The cached indices occupied 4.01 MiB of CPU memory during
  the preview walk. A building directly behind
  another can still draw if both are in the camera view.
- With the new paving and planters active, five frames from a camera
  turn matched the full geometry pixel for pixel. The renderer submitted
  49,105 to 108,173 fewer triangles per frame in that check. The test
  also checks that the view can return to its starting angle without
  losing geometry and that a stationary view skips index updates.
- The crossing comparison shows pedestrians overlapping while waiting
  at the kerb in both builds. A follow-up should improve their spacing
  while preserving the signal timing and traffic behaviour.
- The Low test at car hire drew 20,228 fewer triangles with 109 draw calls
  on both builds. Mean software frame time rose from 329.8 to 344.9 ms.
  Across the 14 Medium views, mean time rose from 1,910 to 1,971 ms.
  Measure the paving shader and index uploads on the target GPUs before
  relying on a frame rate improvement.

## Harbour Town shops and roofs

Open `dist/service.html` after building. Walk towards the tray rack behind
the Market Street bakery. Follow the row to see how the signs, service doors
and delivery space vary by shop. For overhead views, open
`screenshots/fidelity/service.html` and select the skylights or the café roof.
The [performance report](service-performance.md) covers the same 16 views.
Use `?world=new&visuals=service&start=service` to isolate this pass.

- The shop fittings use the existing building frames. `js/shopservice.js`
  follows the roof pitch for solar panels, skylights and chimney stacks.
  Flat roofs have raised panels, air conditioning and ducts. Roof details
  stay with the streamed building. Small fixtures, signs, delivery pads and
  planting follow the existing town detail distances.
- `js/homegardens.js` fits the delivery pads after the residential plots.
  It checks the road, garden, building, tree and beach path clearances.
  On steep foundations the rear wall has a high window instead of a door.
  The original counter, stairs, staff, seats and shop entrance stay in place.
- `js/shopmaterials.js` generates one 1024 × 1024 texture sheet locally for
  all 16 business types. It uses the existing shop colours and system fonts.
  The game shares the sheet across the town and draws the details in the
  tile's existing prop mesh. No new external files, licences or credits are
  needed. The sheet and the art code are included in the offline build.
- Service doors and rooftop windows are decorative. The original rear wall
  stays solid. Players can pass through crates, plants and tray racks.
  Equipment is static. The sky tint on the small panes is painted into the
  sheet and does not change with the viewing angle.

The walk test entered and left the bakery through the shopfront and
reached the counters of all 186 businesses. It checked 155 paved delivery
areas for overlap and grass clearance. Of the 186 roofs, 32 are flat.
The offline script grew by 12,327 bytes. At car hire, Low held at 109
draw calls, with 5,142 additional triangles. Mean frame time on SwiftShader
rose from 314.8 to 356.9 ms. Profile the new fittings at street level on
the target hardware before raising the detail distances.

At the bakery, the Medium view added 86,065 triangles and 9.62 MiB of
visible geometry across the scene. Mean frame time over the 16 views
rose by 18.5%. Treat that figure as a rough guide. One of the two
Harbour Lane frames took 6.04 seconds and the other took 2.49 seconds.
For the next pass, check how much of the hidden rear detail still draws
from the high street, especially the trays, canopy brackets and planters.

## Harbour Town gardens

Open `dist/homes.html` and follow the stepping stones toward the yellow house.
Turn along the row to see the different balconies, garden borders and shades.
The passage off Market Street also shows the side gardens from pavement level.
Use `?world=new&visuals=homes&start=homes` to see this pass on its own.

The [performance report](homes-performance.md) compares the previous build
with this one. The local gallery at `screenshots/fidelity/homes.html` has nine
residential views, including one at dusk, and seven wider views.
The Low test at car hire kept 109 draw calls. Mean software frame time
increased 5.7% on Low and 7.9% across the Medium views. The largest increase
in visible mesh buffers was about 13.6 MiB. Hardware timings remain unmeasured.

- `js/homegardens.js` uses the existing 330 residential footprints. The
  layout fits 324 rear gardens and dresses 173 exposed side walls. It tries
  smaller plots near other buildings, roads and beach paths. Each garden
  has a fixed seed. Loading the neighbourhood from a different direction
  leaves the layout intact.
- A doorway needs a clear approach and a suitable ground height. The layout
  tries another window bay if an existing tree blocks the way. The walking
  test checks the shortcut, garden overlaps and all 223 paths against
  tree trunks. The stones follow the terrain triangles. The grass and shrub
  generators skip the paving after drawing their original random numbers.
- The wall mesh finishes incomplete window bays with plain siding.
  The regression test checks the window edges and total wall length of
  each house. It also compares terrain and collisions across 73 island tiles.
  Window frames, balcony rails, awnings, flowers and borders share the town's
  existing meshes and detail distances. The extra 7,526 bytes in the game
  script include the preview. No new third-party assets are required.
- Rear doors are decorative. Houses retain their original solid walls.
  Low fences and planting are passable, and some leaves may overlap nearby
  shrubs. The small fittings disappear at a distance. Shops keep their
  existing rear walls, so some rows still have plain shop backs.

## Beach paths and gardens

Open `dist/beach.html` and follow the sandy path from the hotel to Cove Beach.
In Harbour Town there are paths from Coast Road near Market Street and the
marina. A branch leads to the beach bar. On Azure Isle, take either beach
gate at Azure Bay or Palm Cove, or the west beach gate at The Lagoon. The
other Lagoon exit still serves the existing overwater boardwalk.

The [performance comparison](access-performance.md) and the offline gallery
at `screenshots/fidelity/access.html` cover seven standard views and ten
coastal views, including all five beaches. Use `?world=new&visuals=access&start=access`
to isolate this artwork. The build reuses the existing plant sheet and ground
materials. No external assets or changes to saved games are required.

- `js/beachaccess.js` plans nine routes around fixed trees and buildings. Each
  resort route starts at the existing gate navigation node. Nearby terrain
  cells subdivide along the original diagonal. The sandy tread blends into the
  grass without adding a separate surface to walk on.
- Palms, fern beds, flowers and dune grasses use their own seeds. The distant
  terrain draws the same palms as silhouettes. Ropes, pegs and undergrowth
  disappear at the existing detail distances. Grass still uses its original
  random sequence, including the tufts trimmed from the paths.
- Timber mats, ropes and planted palms are scenery. Players can cross their
  edges and pass through new planting. The existing solid trees, beach
  furniture and guest routes keep their original behaviour. The new paths
  do not reroute pedestrians or add map markers.

The offline walking test followed all nine paths in both directions with
beachgoers present. It compared 5,580 points in 155 ground cells with the
original height grid. All matched within 0.00001 metres. At car hire on Low,
the update added two draw calls and 15,814 triangles. Mean frame time rose
12% in the software renderer. Hardware performance remains unmeasured.

## Town Beach, Cove Beach and Azure Isle

Open `dist/resort.html` after building. Walk up to the counter at Town Beach,
then turn left along the shore for the lifeguard tower or right for volleyball.
Look toward Sunset Cay Hotel from Cove Beach to see the new timber screens,
glass rails, blinds and terrace shades. The hotel ledges are decorative.
Room access, the lift and both swimming pools work as before.

The [performance report](resort-performance.md) and local comparison at
`screenshots/fidelity/resort.html` include ten beach and hotel views. The
seven standard images match `efc47ec` pixel for pixel. Beach layouts come
from the same five seeded shorelines. Furniture and kiosk details use a
separate random stream inside the existing tile and building meshes. The
short bamboo fence at Lagoon previously produced invalid post coordinates.
Both modes now draw its end posts without changing the solid boundary.

`?world=new&visuals=resort&start=resort` isolates the furniture, buildings,
crowd colours and poses. Add `npc` for the close-up outfits and caps. The
game reuses the existing clothed models and their texture detail. The same
trousers and shoes are still visible on sunbathers and volleyball players.
At distance, guests use the regular instanced crowd. The role colours stay
visible when a close-up model leaves the camera's detail range.

The offline game script grew by 13,305 bytes compared with `efc47ec`.
There are no extra model files. With landscape detail enabled, the renderer
skips the umbrella ribs, towel fringe, sandcastles, counter fruit and bottles
once the nearest edge of their tile is beyond 54 m on Low, 100 m on Medium
or 152 m on High. The stored geometry stays available until the tile unloads.
At the Low starting camera, the extra prop triangles fell from 26,990 in
the first version to 9,499 with this change. The result still has 107 draw
calls. Software frame time increased from 526 to 596 ms in the final
100-frame comparison with the previous build.

## Sunset Cay Marina

Open `dist/marina.html` and walk under the sign to the floating dock.
Press **E** beside a boat to board. Use **W** for throttle, **A** and **D**
to steer and **S** to slow down or reverse. Once slow enough, **E** steps
onto a nearby pontoon or drops you into the sea. In a running game, use
`pocketCity.marina()` while on foot outdoors. The new shortcut keeps home
and parking choices intact.

The [performance report](marina-performance.md) and offline comparison at
`screenshots/fidelity/marina.html` cover seven standard views and ten views
at the marina. Both builds start the boats at matching phases of the swell.
All seven standard views matched `cb604c3` pixel for pixel after the farm
vegetation finished loading. In the ten marina views, the update added
two draw calls and about 3.68 MiB of visible mesh buffers. The number
of textures stayed the same. Average render time in these ten views
rose from 1,701 ms to 2,028 ms on SwiftShader. Host load varied, including
in the unchanged views, so the timing difference includes some noise.
The report includes a separate 100-frame test on Low at car hire.

The offline test walked from the beach to the end of the pier and used
the in-game interaction to board and drive one of each type. It also
checked that details disappear and return as the camera moves away and
back. The gameplay comparison matched the dock layout, boarding points,
exits and motion of all six boats over 180 simulation steps apiece.
To see just this artwork, use `?world=new&visuals=marina&start=marina`.

- `js/marina.js` builds hulls from cross sections. The sides turn inward
  over the gunwales down to the floor, leaving room for the seats and
  the player. The speedboats have raked windscreens, controls, a bow rail
  and outboards. The rowing boats have ribs, thwarts and jointed oars.
  The jet skis have contoured saddles, footwells, vents and grips.
- The timber shader follows the direction of each dock. Plank joints and
  paired fasteners fade with distance. Rails, fenders, cleats, rope coils,
  lamps and lifebelts share the pier geometry. The deck heights, solid
  boxes, seating, lamp positions and six berths use the original layout.
- The boats and dock share one material using the game's sky colours and
  surface noise. The existing 900 m boat range still applies. The renderer
  skips small fittings past 72 m on boats and 180 m on the dock. The build
  grew by 15,046 script bytes with no new art files or licences.
- The windscreens simulate reflections with opaque tinted panels.
  Fenders and cleats are decorative. The player leans into the helm or
  handlebars and reaches for each oar as it turns. The oar nearest a
  pontoon lifts during departure. The stroke uses the existing rowing
  clock. Small gaps between the hands and handles remain possible at
  the limits of reach. Some diagonal shadow banding remains on deck.

## Sunset Point Lighthouse

Open `dist/beacon.html` to approach along the gravel path. Follow the bend
around the cottage to the tower, climb the spiral staircase and step out
onto the gallery. Hold **T** until nightfall to see the light sweep over
the island. From an outdoor session on foot, use `pocketCity.lighthouse()`.
The shortcut keeps the existing save, parking and home selection.

The [performance report](beacon-performance.md) and local offline gallery
at `screenshots/fidelity/beacon.html` compare 16 views with `38e7045`.
All seven standard views matched pixel for pixel. In the nine local views
the change added four draw calls, 43,010 triangles across all passes and
2.18 MiB of visible geometry buffers on Medium. Texture counts matched.
The nine lighthouse views averaged 889 ms before and 1,084 ms after
in SwiftShader, about 22% longer. These timings include synchronous
readback. The hardware cost on integrated graphics remains unknown.

The offline test walked from the approach, around the cottage, up the
stairs and through the gallery door. It compared lens pixels after a
quarter turn and after 12 seconds. A separate gameplay run compared
401 staircase samples, including camera clearance at the gallery lip,
and matched the original boxes, seating, keeper, sign and lamps.

- `js/beacon.js` wraps masonry courses around the tapered tower and
  stairwell. It adds window frames, a stone entrance, tread edging,
  a handrail, gallery brackets, a copper roof and a ribbed lens. The
  lens highlights follow the existing 12-second sweep. The beam fades
  towards the sides with a view-dependent shader.
- The cottage now has a continuous roofline, shutters, a panelled
  door, chimney pots and a slatted bench. A separate random seed places
  rock ledges and low planting on the drawn terrain. The gravel follows
  the road approach and bends around the house to the tower door.
  The original map route and collision shapes remain unchanged.
- The game builds the site once at the original streaming distance.
  Planting, rocks and the interior disappear beyond 210, 510 and 80 m
  respectively. The script grew by 11,778 bytes. All detail is generated
  locally using the existing gravel scan, surface noise and garden
  artwork. No additional assets or licences are required.
- The lens simulates glints without real refraction. The new handrail and rocks
  are decorative, so the player can clip through some details. The
  keeper still uses the original static figure. Some striping remains
  visible on sunlit ground and walls at low shadow resolutions.

## Castle ruins and sea cave

Open `dist/ruins.html` after a build. The gate is directly ahead. Look for
the carved stone just inside, then explore the roofless keep. In an
existing session on foot outdoors, `pocketCity.ruins()` takes you to the
gate. To visit the shore directly, use
`pocketCity.goTo(...caW(-185,CA_UG.vM+5))`.

The [performance report](ruins-performance.md) covers 16 views paired
with `679b314`. Open `screenshots/fidelity/ruins.html` for the offline
slider. Start with the gate, the inside of the cave and the crypt.

- The walls use the castle's own coordinates to line up chipped mortar
  joints between sections. The gate has a segmented arch and arrow
  slits. The well, hearth, parapets, paving edges, ivy and ferns share
  the existing layout. The broken wall heights use the original random
  sequence. New details draw from separate seeds.
- The cave has a separate entrance mesh, rocky inner walls and ceiling,
  and a sloped strip of damp stone across the threshold. The passage
  ribs follow the existing gradient. The crypt has vaults and a pool
  directly under the well. Torchlight, daylight and crystal glow use
  separate vertex weights. A clock animates torch brightness and pool
  highlights independently of the sun. These lights cast no moving
  shadows. The original collision shapes still govern movement.
- The game builds the geometry once when the castle comes into range.
  `js/ruins.js` reuses the stone scan, procedural surface noise and leaf
  artwork. The script grew by 12,074 bytes and requires no new asset
  files, downloads or licences. The shortcut leaves saved homes and
  parking alone.
- Remaining limitations include abrupt changes in brightness at the
  cave threshold, repeating stones along long passages and simple
  furniture. The gate and interior look best up close. Small arch
  details can disappear at a distance.

The test run matched all 1,105 castle collision boxes and 303 sampled
passage floor and ceiling heights. It opened the slab, checked that
the chest stayed locked, then collected the key and opened the chest
in an isolated save. A separate browser check loaded the gate shortcut
and measured changes in the passage as the torch clock advanced.
The seven standard views were pixel-identical to the previous build.

## Cliffs and beaches

Open `dist/experiment.html`. On foot outdoors, run
`pocketCity.goTo(14250,-908)` in the browser console and look west along
the beach. To visit the north cliff, run
`pocketCity.goTo(...caW(110,footV(110)+4))`. Look along the narrow beach
towards the castle. The slider at `screenshots/fidelity/coast.html` compares
16 views with `b43e3b2`. See the [measurements](coast-performance.md)
for render times, draw calls and geometry costs.

- The north headland has uneven limestone shelves, vertical fractures,
  mineral stains and fallen blocks. The ledges taper into the existing
  rock around the sea cave. The original ground still determines where
  the player can stand. New rocks and plants are decorative, so players
  can pass through them.
- The four islands use their shoreline outlines to place groups of
  palms, ferns, dune grass, driftwood and stones. Each stretch has its
  own seed. Managed beaches and the marina keep their existing layouts.
  Surface detail adds wind ripples and grit to the sand. The ocean now
  blends towards the sky near the horizon to soften dark reflection bands.
- The terrain and foliage meshes carry the extra geometry. Fine grass,
  pebbles and driftwood stop drawing beyond the existing detail range
  of 54, 100 or 152 metres from the tile on Low, Medium or High.
  With landscape enabled, distant palms use the same locations as
  nearby palms. Small details can appear abruptly as tiles enter range.
- The game generates the new shapes locally in `js/coastart.js`.
  They reuse the existing plant artwork, surface noise and stone texture.
  The built script grew by 5,399 bytes. No new asset files or licences
  are required.

The smoke test rebuilds shore tiles twice and checks the geometry, the
cave opening and the original terrain heights. At the cliff and beach
cameras the new detail added 6 to 10 draw calls. Before enabling it by
default, measure these views on the target hardware.

## Sunset Islands coast

Open `dist/experiment.html` and head to the north shore of Sunset Cay.
From the bridge to Azure Isle, look down at how the colour of the water
changes between the two islands. For a closer look, run
`pocketCity.goTo(14250,-905)` in the browser console while on foot outdoors.
Look south and walk down the sand to the waterline.

The slider at `screenshots/fidelity/ocean.html` compares 13 views with
`6854338`. Start with the bridge, then compare the left edge of the
mountains in the sunset view. The zoomed view of the distant coast makes
the former vertical strips under the mountains particularly visible.
The [measurements](ocean-performance.md) cover the same views and a live
run at car hire.

- Each patch of far terrain now ends at sea level where the coastline
  crosses its triangles. Adjacent faces share each crossing. The strips
  that close gaps between terrain resolutions also stop at sea level.
  These changes only affect the distant view.
- The sea uses a shared map of distance to the four Sunset Islands,
  calculated from their original outlines at 8 m spacing. Turquoise
  shallows follow the shoreline and fade into deeper blue. Distant
  islands outside this group retain the open-water colour.
- The wave texture combines 48 directional waves using a fixed local
  seed. Both water surfaces sample it at the same world positions and
  use the same clock. Smaller copies of the texture smooth out details
  that would flicker at a distance. **Surface detail** adds two finer
  scales and foam washing over the sand. Low uses two broad scales.
  The terrain shader also keeps the road paint effect off beach sand.
- The two textures are generated once. The 810 × 630 single-channel
  shelf uses one byte per sample. The 256 × 256 wave texture uses about
  0.33 MiB including its smaller copies, for about 0.82 MiB combined.
  The built script grew by 7,480 bytes.
  No asset downloads or new licences are needed.

The surface remains level. The waves affect the shading and reflections,
leaving swimming depth, boat movement, collisions and geography unchanged.
Very low camera angles can still reveal the plane where it meets the
sand. Complex coastlines lose detail at the longest viewing distances.

## Light on Sunset Cay

Open `dist/trail.html` for the climb or `dist/experiment.html` for the coast.
Choose **Medium** or **High** under **O** and hold **T** to advance time.
For a quick look at the sunset, run `pocketCity.summit(); pocketCity.setTime(.712)`
in the browser console and look west across the water. Try `.763` for the
afterglow. The [lighting measurements](lighting-performance.md) and the
slider in `screenshots/fidelity/light.html` compare 14 views with `467926d`.

- The same sun now lights the edges of moving clouds and glints on both
  nearby and distant water. Daylight warms near the horizon and the sky
  lends colour to shaded areas. Low keeps these changes.
- On WebGL 2, **Film look** uses the scene's depth to soften distant
  slopes. Clear-air haze fades as fog or rain builds. **Shadows** adds
  short contact shadows where surfaces meet, including at high elevations.
  Both effects run in the existing film pass and skip underwater views
  and indoor scenes. Low and WebGL 1 skip the depth effects.
- The wide shadow map now moves in whole pixels to reduce shimmer. Open
  props such as the summit bench cast shadows from their sunlit faces
  on WebGL 2. Steep surfaces use a larger depth offset to reduce striping.

Contact shadows depend on what's in view and can soften near screen edges.
Distant coastlines still show angular contours and changes in detail as
terrain loads. The new lighting adds 6,580 bytes to the built script in
this comparison. It uses the existing art and requires no extra downloads.

## Lone Peak on foot

Open `dist/trail.html` to start at the trailhead facing uphill. The route
climbs from the coast road through the forest, over a 17 m footbridge
and up the exposed ridge. Choose **Medium** or **High** under **O** for the
scanned ground materials and undergrowth. The shortcut uses the existing
trail teleport at startup. It leaves the car in its usual parking spot
and keeps the saved home and time of day.

Open `screenshots/fidelity/peak.html` for nine views comparing the previous
trail (`542b453`) with this build. The first view looks back from the bridge.
Drag the slider to see how the timber steps replace the mound of dirt.
The [Lone Peak measurements](peak-performance.md) cover the new work.
The earlier `screenshots/fidelity/hike.html` and [trail report](trail-performance.md)
show how the forest path and ground cover first changed.

- The marked trail follows the same 734 m route. The rocky banks at both
  ends of the bridge have a finer visible surface. Each approach follows
  the height of the original walking line. The middle span stays straight.
  The smoke test samples the built deck and ground at three points across
  each of the 65 planks. It checks centre heights against walking heights
  and verifies that the ground is below the wood at all 195 samples.
- The upper trail passes through groups of fractured limestone. Slabs
  and smaller fragments share the ground mesh and its weathering. At the
  summit, the cairn is built from seven stones. A brass marker and a second
  face on the sign are visible as you arrive.
- Low plants now use the forest leaf texture. Each clump draws from four
  shapes, including young palm leaves and fern fronds. Location determines
  the shape, spread and tint so they persist when a tile reloads. The
  original plant locations, ranks and settings remain available.
- Three local scans share the existing terrain and prop materials.
  Their scale stays fixed in world space. Vertex data controls how much
  leaf litter, dry soil or gravel appears on the island grass and road verges.
  The **Surface detail** setting controls this blend. Low retains the path
  shape, stone groups and timber details with simpler shading.
- A separate seeded pass adds grass and ferns beside the trail. They use
  the same wind, distance fade and **Plants** control as the surrounding
  grass. Forest plants sit on the rendered ground grid. Shorter fronds
  keep the walking line clear. Nearby stones and pegs share the existing
  distance controls for small props when `landscape` is enabled.
- Rocks and logs are visual details. The path, collision boxes, trail
  planner, walking heights, sign interactions, benches and map are unchanged.
  The smoke test walks to the last waypoint before the solid summit marker
  and back down. It compares 734 waypoint visits and 12 trail tiles with
  original art, including the bridge railings and seats.

The steep hillside is still visible above the cut. The walking surface
retains the original cross-slope, so feet close to the rails can sit above
or below a level plank. The new shelves are decorative and can be walked
through off the path. Broad leaves are still angular at very close range.
A future pass could improve foot placement and vary leaf curvature.
The three scans account for about 9 MiB with mipmaps and increase the
inlined script size for the standard launch. This pass reuses those files.

## Looking across the islands

Open `screenshots/fidelity/landscape.html` to compare seven matched scenes against
the previous outdoor build (`6c3b6a5`). Start with the beach on the left of the
island view. The ground used to disappear behind the water in that strip. The
second scene shows the roads, trees and windows from the summit.
The [landscape measurements](landscape-performance.md) cover the same cameras
and a 100-frame test at car hire.

The fixed-camera tables use a complete second capture of the experimental
build. The first run under heavy load averaged 4,064 ms per frame for the
island view. The same view took 823 ms on the repeat. Treat the software
timings as diagnostics. The reduction in submitted triangles was consistent
across both runs. The live test at car hire showed only a small change in
frame time from the preceding outdoor build, and enabling all the experimental
art still took more time per frame than the original game.

Use `?world=new&visuals=landscape` for the distance changes alone. They are
included in `visuals=all`. Keep **Distant skyline** on to see the far scenery.

- The far island mesh uses a smaller depth offset. Its roads follow the
  coarse ground, and lower coastal slopes stay above the water. The outer
  part of the nearby water plane gradually matches the distant sea colour.
- A shared tree placement routine uses the original tile seed. The far mesh
  samples a coarser slope grid, so some sites still differ on steep hills.
  Four locally drawn tree silhouettes share a 512 × 128 sheet. Each distant
  crown takes two triangles, including the forest beyond the near models.
  A single-channel ground texture adds contact shade and an approximate
  shadow in the direction away from the sun.
- The renderer sorts terrain patches by angle when it rebuilds each mesh.
  On each camera turn it excludes the largest continuous group of offscreen
  patches. A repeated index buffer lets one draw call cross the angle boundary.
  The same test runs independently for the reflection camera.
- The town meshes keep balcony fittings, joinery and flowering plants
  at the end of their index buffers. Low, Medium and High draw those parts
  within 54, 100 and 152 metres of the tile respectively. The structure,
  entrances, collisions and shop layouts remain in place.

Roof shapes and tree silhouettes repeat, distant mountain edges can look
angular, and ground colour still changes at some tile boundaries. Flight
can reveal loading and detail transitions. The game generates the artwork
locally with no additional third-party files.

## Outdoors on Sunset Cay

Open `screenshots/fidelity/outdoors.html` to move a divider between the previous
experiment (`09c7886`) and the outdoor pass (`6c3b6a5`). Both sides use all visual categories. Compare
the trees behind the parked cars, the planting around the roundabout, the shop
signs seen along the street and the trail hillside. The [outdoor measurements](outdoor-performance.md)
cover the same nine views.

- `vegetation` replaces trees and shrubs at existing island sites. Some coastal sites
  now carry palms. The five roundabout trees keep their positions. The same option
  adds flower beds, bougainvillea on balconies and climbing plants on house corners.
  A separate seeded generator draws the four plant textures on one local sheet.
- `buildings` adds the car-hire office, striped canopy and service window. The office
  remains closed. Market Street shops gain double-sided signs above their awnings.
- `street` adds lines of pennants. Their ends follow the actual front corners of
  buildings across the road. The lowest tips hang over four metres above the street.

Each populated 80 m tile owns one extra plant mesh. Its leaves bend with the wind,
and their shadows use the same motion and cutouts. Leaving a tile releases the
geometry. The sheet and materials are shared. In the new world, the Plants setting
also controls nearby ferns. They reuse the grass placement and distance fade,
with a single instanced batch capped at 1,100 clumps. All new artwork is generated
by the game. No additional third-party inputs are required.

The clearest improvement is at walking distance. The leaf clusters can look flat
edge-on, and the distant terrain still switches to simplified trees and buildings.
The later landscape pass addresses the coastal gap in that build.
The added plant batches increase draw calls even where the trees use fewer triangles.
At the roundabout, calls rose from 179 to 214 while triangle counts fell from
1,039,049 to 1,015,386. The outdoor gallery opens on that view.

## Walk-in shops and the forest floor

Open `screenshots/fidelity/interiors.html` to compare nine scenes against `5360278`.
Start in the café, then switch to the bookshop and bakery. The
[measurements for this pass](shop-performance.md) cover the same nine scenes.

The `buildings` option now supplies a common interior material for Harbour Town shops.
One sheet carries oak grain, shelf contents, harbour prints and the price boards for
all 16 businesses. The boards read the same items and prices as the shop menus. The
bakery case has a glass front. Tableware, pendants and brass trim are part of the
existing batches. The store merchandise is decorative. The original shop interactions
still happen at the counter.

Each room uses its existing furniture and wall footprints to darken the floor beneath
them. The game saves a small patch of shading in memory for each shop and reuses it
on return visits. The 512 × 512 texture has room for 256 shops at 32 × 32 each.
The current town has 186. The interior material approximates warm overhead light and
follows the existing day and night cycle. Enclosed furniture no longer casts outdoor
sun shadows. The shell still does. Outside, the plaster uses neighbouring samples
from the existing scan to give it relief. The shutters and weathering below the sills
fade into the original wall texture at distance.

Lone Peak has a second layer of lower leaves and upright orange flower spikes.
Each leaf uses one surface that can be seen from both sides. The simpler distant
trees use their own single-sided material. Medium shows additional small plants
within 21 m using the existing seeded positions. Low keeps its original ground
cover setting. The renderer skips distant ground plants behind the camera, keeping
a margin for turns. Trunk selection and collisions still follow the same tree ranks.

All nine views used fewer triangles than in `5360278`. On Market Street the count
fell from 1,587,303 to 1,394,412. Render time varied more. The jungle view went
from 2,664 to 2,588 ms per frame, while the forest floor went from 1,634 to
2,393 ms. These short samples include software rendering and readback. Profile
the extra layers of leaves on the reference GPUs before raising the default density.

## Earlier Market Street and Lone Peak pass

The earlier gallery at `screenshots/fidelity/environment.html` compares the street
and vegetation work in `5360278` with `2af1e09`. Start at the cycle shop. The window frames divide the frontage
around its existing doorway, with the two bicycles centered in the outer panes. The
lettering for all 16 shop names shares a single texture, and the glow follows the
game's night lighting. Other windows use shelves, food trays or potted plants.
Market Street lamps carry hanging baskets above the pavement. These are decorative
objects built into the existing street and interior batches.

At Lone Peak, look for the long curved leaves on the palms and the smaller ferns
among the roots. A single 1024 × 1024 texture holds four leaf patterns, including
the original crown clusters. The near trees share this texture and the existing
wind and shadow passes. A separate seed controls the shape of each plant type.
The distant forest and placement grid are unchanged.

In that pass the matched jungle view stayed at 137 draw calls and triangle count rose from
1,280,526 to 1,290,912. On Market Street, calls rose from 231 to 233 and triangles
from 1,371,885 to 1,587,303. The visible mesh buffer estimate increased by 9.94 MiB
on that street. These are whole frames, including streamed scenery and shadow passes.
The new sign texture and larger foliage texture together add about 9.3 MiB if stored
as RGBA8 with full mipmaps. Actual driver allocations are unknown.

## Character refinements since the first pass

The new ankle joints let shoes level out as they touch down. Wrists, grouped fingers and
separate thumbs relax while standing and curl progressively as the character runs. The
existing walk cycle still determines stride, speed and body height. One batch of soft
contact shadows follows the characters and fades under each raised shoe.
The initial boot adjustment used four height samples on gentle outdoor
slopes. The walking pass above adds individual shoe samples and knee bends.

A one-time bake samples 48 directions around each mesh to darken small recesses in the
face, shirt, hands and shoes. The facial materials also soften the brow edges and pick up
a subtle sky reflection on the eyes. Packing the skin weights into four bytes per vertex
offsets the extra joints and shading. The four GLBs together fell from 7,242,036 to
6,643,776 bytes with the same triangle counts.

The crowd renderer checks the camera view before assigning a detailed skeleton and
gives current actors a 0.75 m margin to limit rapid switching. In the matched Market Street
view, draw calls fell from 258 to 231 and rendered triangles fell from 1,579,319 to
1,371,885 relative to the first pass. With all three detailed adults in frame the new
contact shadows cost one extra draw call. These counts vary with the view.

For a direct comparison with commit `8c0fc37`, open `screenshots/fidelity/refinements.html`
and expand the motion test for synchronized playback. To regenerate that local viewer,
keep the earlier capture's `after/` and `motion/` directories under
`screenshots/fidelity/iteration1/`, then run `node tools/visual-report.js --refinements`
after generating the current version.

## Where the artwork fits

The game uses Three.js r128 and a Vite classic-script build. World planning and seeded layout
live in `worldplan.js`, `nwworld.js` and the settlement generators. Streaming brings in 80 m
chunks. Builders collect faces into shared buffers in local metres, then submit batches.
The terrain, layout, shop and collision records stay authoritative. Adding details inside
the same builders preserves placements, doors and paths. A separate collision system reads
boxes and vehicle dimensions. It never needs to load a GLB.

The player already has a hierarchy of pose controls. Pedestrians have logical poses written
to eight instanced body parts per crowd. These are useful animation sources for skinned
models. For trees, buildings, fields and cars, fitting parts into the existing instancing,
batching and distance systems preserves the variation and scale of the world.

| Flag | Implementation and coverage |
|---|---|
| `player` | A 38,710-triangle dressed MakeHuman character with an orange shirt, separate hair, face, eyebrows and eyes, fingers and shoes. The 21-joint skin follows the game's blended stride, torso, head, knee, elbow and seated poses. The simulation moves the actor. First person hides the head parts. |
| `npc` | Six adult templates, individual wardrobes and kerb spacing. Low, Medium and High allow 1, 3 and 6 nearby detailed adults within 6, 10 and 16 m respectively. Distant people and special poses such as walking-stick users use the instanced crowd. |
| `vegetation` | Nine near plant types at Lone Peak include broadleaf trees, a bush, palms, tree ferns and ground cover. Larger trees have tapered limbs, exposed roots and scanned bark. |
| `buildings` | Harbour Town's lot coordinates drive window frames, sills, door panels, handles, eaves, gutters, downpipes, ridge caps and tiled slopes. Shops have illuminated signs, scalloped awnings, framed windows and furnished interiors. Plaster and weatherboard detail also apply to matching styles of the shared façade material. |
| `street` | Kerb lamps keep their original positions and gain a flared base, curved arm, brace and lens. Also controls Market Street baskets, house lanterns, letter slots and shop displays. |
| `vehicles` | Close-range car shells, projector housings, grille bars, mirrors, saloon details, instanced wheels and two levels of detail for motorbikes, scooters and cruisers. |
| `lighting` | Sunlight, sky, cloud edges, sea glints, distance haze and shadows. Try `?world=new&visuals=lighting` to isolate this pass. |
| `pavement` | Harbour Town paving, kerb joints, tactile panels and Market Street flower troughs. |
| `service` | Commercial roofs, rear walls, delivery signs and service areas in Harbour Town. |
| `homes` | Harbour Town house walls, garden doors, stepping stones, low rails and climbing plants. |
| `access` | Dune crossings, planted paths, palms and the transition between grass and sand on the five managed beaches. |
| `resort` | Beach bars, lifeguard towers, nets, towels, parasols, sunbeds, beachgoers and the hotel seafront. |
| `marina` | Timber piers, mooring fittings, speedboats, rowing boats and jet skis. |
| `beacon` | Sunset Point Lighthouse, lens, cottage, gravel path and headland. |
| `ruins` | Sunset Cay gate, masonry, courtyard, crypt, passage and sea cave. |
| `coast` | Island rock faces, sand texture, beach debris and shoreline vegetation. Combine with `landscape` for distant palms and `terrain` for limestone grain. |
| `ocean` | New-world coastal geometry, waves, shallows and swash. Use `?world=new&visuals=all` for the full effect with landscape, terrain and lighting. |
| `terrain` | Island meadows, roadside soil, footpaths, upper ridge rock, bridge, trail signs and ground cover. Pair with `vegetation` for the detailed canopy and ferns. |
| `landscape` | Island and world terrain visibility, distant trees, ground shade, windows, shoreline and harbour detail ranges. |
| `farm` | Existing wheat and barley cells grow instanced stems with grain heads and awns. The field fence uses capped posts, rails and a diagonal brace. Both respect existing placements. |

`js/visuals.js` prioritizes the player and caches one promise per model. The game continues
drawing the procedural body until the replacement loads. A failed load leaves it available.
The crowd pool shares geometry and texture maps. Each clone has a skeleton and its own colour controls. A small
set of templates and reusable clones remains resident until page unload. Existing chunk
cleanup handles the added batched geometry. HTTP uses local GLBs. The offline build also
emits script wrappers for browsers that restrict local fetches. The surface JPEGs are bundled
locally. No art needs a network connection during play.

The character materials use glTF base color, roughness, masked hair and clothing normal maps
where available. Their output is converted for the existing display-space renderer.
Tree and building scans modulate the game's existing shaded materials. The landscape option
changes the materials where the near and distant scenery meet. The lighting
option adjusts the existing sun and sky and extends the film shader. The
weather simulation and terrain generation are unchanged.

## Reproduce

All required processed art is checked in. For a clean installation with Node 22.13 or newer,
run the following from the project root. The browser tests use Playwright Chromium with SwiftShader.

```sh
npm ci
npx playwright install chromium
npm run check
npm run build
node tools/rig-check.js
node tools/visual-smoke.js
node tools/visual-benchmark.js
GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js before
GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js after
node tools/visual-report.js
node tools/visual-viewer-check.js
```

The recorded original captures and live baseline used a separate build of `e7beb49`.
The commands above use this branch with original visuals for the baseline. To repeat the
historical comparison against a separate build, set `BASELINE_URL` for the benchmark and
`GAME_URL` for the before capture to that build's index URL. Use the same `SAMPLES` on
both captures to change the number of timed renders. Use a fresh label for partial captures.

The report script verifies asset sizes and SHA-256 hashes, camera matches and benchmark
sample counts. It writes an offline slider gallery at `screenshots/fidelity/comparison.html`
and a tracked Markdown report. PNG files, raw timings and motion sheets live under
`screenshots/fidelity/` in the local workspace. As with the game's other screenshots,
Git ignores these files.

For the crowd comparison, set `PREVIOUS_URL` to the file URL for
`index.html` built from `1bb53a4`. Run the general comparison above first
to generate the shared asset and motion checks.

```sh
views='^(harbour|islands|market|portrait|crowd|jungle|summit|farm|zebra|locals|friends|promenade|neighbours|distance)$'
for prefix in iteration19/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  PROFILE_NAME="${prefix}people" PROFILE_URL="$url" node tools/visual-benchmark.js
  PEOPLE=1 PAVEMENT=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}people" "$views"
done
node tools/visual-report.js --people
node tools/visual-people-check.js
node tools/visual-smoke.js
node tools/visual-resort-check.js
node tools/visual-viewer-check.js
```

For the street comparison, set `PREVIOUS_URL` to the file URL for
`index.html` built from `e580c52`. Run the general comparison above first
to generate the shared asset and motion checks.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|walkwayEast|kerbstone|zebra|flowerpot|shopwalk|duskWalk|bread)$'
for prefix in iteration18/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  PROFILE_NAME="${prefix}pavement" PROFILE_URL="$url" node tools/visual-benchmark.js
  PAVEMENT=1 SERVICE=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}pavement" "$views"
done
node tools/visual-report.js --pavement
node tools/visual-market-check.js
node tools/visual-town-check.js
node tools/visual-smoke.js
node tools/visual-viewer-check.js
```

For the shop comparison, set `PREVIOUS_URL` to the file URL for
`index.html` built from `2eda181`. Run the general comparison above first
to generate the shared asset and motion checks.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|deliveries|bread|workshop|flowers|shutter|flatdeck|pitches)$'
for prefix in iteration17/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  PROFILE_NAME="${prefix}service" PROFILE_URL="$url" node tools/visual-benchmark.js
  SERVICE=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}service" "$views"
  SERVICE=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}service-tail" '^(quay|closing)$'
done
node tools/visual-report.js --service
node tools/visual-service-check.js
node tools/visual-homes-check.js
node tools/visual-smoke.js
node tools/visual-viewer-check.js
```

For the garden comparison, set `PREVIOUS_URL` to the file URL for
`index.html` built from `0dc3c0c`. Run the general comparison above first
to generate the shared asset and motion checks.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|gardens|patio|lane|sidewall|border|palmrow|hillside|porch|evening)$'
for prefix in iteration16/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  PROFILE_NAME="${prefix}homes" PROFILE_URL="$url" node tools/visual-benchmark.js
  HOMES=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}homes" "$views"
done
node tools/visual-report.js --homes
node tools/visual-homes-check.js
node tools/visual-access-check.js
node tools/visual-smoke.js
node tools/visual-viewer-check.js
```

For the beach path comparison, set `PREVIOUS_URL` to the file URL for
`index.html` built from `bc90c9e`. Run these commands after the general
comparison above to reuse its motion test and asset checks.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|bar|parasols|azure|approachway|crosswalk|crescent|covegate|baygate|lagoonwalk|covewalk)$'
for prefix in iteration15/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  PROFILE_NAME="${prefix}access" PROFILE_URL="$url" node tools/visual-benchmark.js
  ACCESS=1 RESORT=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}access" "$views"
done
node tools/visual-report.js --access
node tools/visual-access-check.js
node tools/visual-smoke.js
node tools/visual-viewer-check.js
```

For the beach comparison, set `PREVIOUS_URL` to the file URL for a build of
`efc47ec`. The previous build logs a Three.js bounding sphere error after
recording the views because of the short fence at Lagoon. Check that it saved
all 17 views. The updated build should finish without errors.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|parasols|lifeguard|bar|sundown|court|sunbeds|towels|sandcastle|seafront|azure)$'
for prefix in iteration14/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  RESORT=1 SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}resort" "$views"
  PROFILE_NAME="${prefix}resort" PROFILE_URL="$url" node tools/visual-benchmark.js
done
node tools/visual-report.js --resort
node tools/visual-resort-check.js
node tools/visual-viewer-check.js
node tools/visual-smoke.js
```

For the marina comparison, set `PREVIOUS_URL` to the built
`index.html` from `cb604c3`. Run the same capture tools for each build.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|marina|gatehouse|walkway|berths|speedboat|cockpit|dinghy|jetski|pier|moorings)$'
for prefix in iteration13/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  MARINA=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}marina" "$views"
  SETTLE_PLANTS=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}marina-farm" '^farm$'
  PROFILE_NAME="${prefix}marina" PROFILE_URL="$url" node tools/visual-benchmark.js
done
node tools/visual-report.js --marina
node tools/visual-marina-check.js
node tools/visual-viewer-check.js
node tools/visual-smoke.js
```

For the lighthouse comparison, set `PREVIOUS_URL` to the built
`index.html` from `38e7045`. Run the same capture tools for each build.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|point|approach|keeper|entrance|spiral|lantern|gallery|sweep|bank)$'
for prefix in iteration12/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  BEACON=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}beacon" "$views"
  PROFILE_NAME="${prefix}beacon" PROFILE_URL="$url" node tools/visual-benchmark.js
done
node tools/visual-report.js --beacon
node tools/visual-beacon-check.js
node tools/visual-viewer-check.js
node tools/visual-smoke.js
```

For the castle comparison, set `PREVIOUS_URL` to the built
`index.html` from `679b314`. Run the same capture tools for each build.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|headland|cave|ruins|gate|well|keep|crypt|grotto|passage)$'
for prefix in iteration11/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  RUINS=1 COAST=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}ruins" "$views"
  PROFILE_NAME="${prefix}ruins" PROFILE_URL="$url" node tools/visual-benchmark.js
done
node tools/visual-report.js --ruins
node tools/visual-ruins-check.js
node tools/visual-viewer-check.js
node tools/visual-smoke.js
```

For the cliff and beach comparison, set `PREVIOUS_URL` to the built
`index.html` from `b43e3b2`. Use the current capture tools for both builds.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|strait|beach|headland|bluff|shingle|cave|dunes|strand|tideline)$'
for prefix in iteration10/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  COAST=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}coast" "$views"
  PROFILE_NAME="${prefix}coast" PROFILE_URL="$url" node tools/visual-benchmark.js
done
node tools/visual-report.js --coast
node tools/visual-viewer-check.js
```

For the ocean comparison, set `PREVIOUS_URL` to the URL of the built
`index.html` from `6854338`. After the standard checks, run both builds
with the current capture tools. The ocean option waits for the distant
terrain queue to empty before recording each view.

```sh
views='^(harbour|islands|market|portrait|jungle|summit|farm|strait|beach|surf|headland|offshore|sunset)$'
for prefix in iteration9/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  LIGHT=1 OCEAN=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}ocean" "$views"
  PROFILE_NAME="${prefix}ocean" PROFILE_URL="$url" node tools/visual-benchmark.js
done
node tools/visual-report.js --ocean
node tools/visual-viewer-check.js
```

For the lighting comparison, set `PREVIOUS_URL` to the URL of the built
`index.html` from `467926d`. After the standard checks, run both captures
with the current tools. Each group starts in a fresh browser.

```sh
views='^(harbour|market|car|summit|footpath|crossing|cairn|sunset|twilight|afterdark)$'
extra='^(islands|portrait|jungle|farm)$'
for prefix in iteration8/ ''; do
  url="file://$PWD/dist/index.html"
  if [ -n "$prefix" ]; then url="$PREVIOUS_URL"; fi
  HIKE=1 PEAK=1 LIGHT=1 SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}light" "$views"
  SAMPLES=2 GAME_URL="$url" node tools/visual-check.js "${prefix}lightextra" "$extra"
  PROFILE_NAME="${prefix}light" PROFILE_URL="$url" node tools/visual-benchmark.js
done
PROFILE_NAME=light/repeat PROFILE_URL="file://$PWD/dist/index.html" node tools/visual-benchmark.js
node tools/visual-report.js --light
node tools/visual-viewer-check.js
```

For the earlier Lone Peak comparison, set `PREVIOUS_URL` to the URL of
the built `index.html` from `542b453` and use the current capture script
for both sides. Run the standard checks above first.

```sh
views='^(footpath|bend|crossing|ridge|landing|descent|crest|cairn|jungle)$'
HIKE=1 PEAK=1 SAMPLES=2 GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration7/peak "$views"
HIKE=1 PEAK=1 SAMPLES=2 GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js peak "$views"
node tools/visual-report.js --peak
node tools/visual-viewer-check.js
```

For the earlier hiking comparison, use `542b453` for the right side.
Set `PREVIOUS_URL` to the built `index.html` from
`a25050b`. After the standard checks above, run these from the current branch.

```sh
views='trailhead|footpath|bend|crossing|ridge|verge|trail|jungle|arrival'
OUTDOORS=1 HIKE=1 SAMPLES=2 GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration6/hike "$views"
OUTDOORS=1 HIKE=1 SAMPLES=2 GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js hike "$views"
node tools/visual-report.js --hike
node tools/visual-viewer-check.js
```

The older galleries below describe the results at each earlier stage.
Use the matching builds for both sides to reproduce those historical numbers.

To regenerate the landscape comparison, set `PREVIOUS_URL` to the URL of the
built `index.html` from `6c3b6a5`. Keep the regular `after` capture and benchmark
from the commands above. Run the previous build with the current tools.

```sh
GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration5/after
PROFILE_URL="$PREVIOUS_URL" node tools/visual-benchmark.js
node tools/visual-report.js --landscape
node tools/visual-viewer-check.js
```

The viewer test checks the terrain draw range at 32 camera orientations and
compares two frozen renders with the visibility cut enabled and disabled.
It also verifies that distant town fittings return when the viewer moves closer.

To regenerate the outdoor comparison, set `PREVIOUS_URL` to the built `index.html`
from `09c7886`. Use the current capture tool and keep the regular `after` capture
from the commands above. Both outdoor sessions visit the three extra locations
in the same order.

```sh
GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration4/after
OUTDOORS=1 GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration4/outside 'arrival|circle|trail'
OUTDOORS=1 GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js outside 'arrival|circle|trail'
node tools/visual-report.js --outdoors
node tools/visual-viewer-check.js
```

To regenerate the shop comparison, set `PREVIOUS_URL` to the URL of the built
`index.html` from `5360278`. Use the current capture tool for both builds. Keep the
regular `after` capture from the commands above. Each additional series starts in
a fresh session so the visits to earlier scenes are the same on both builds.

```sh
GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration3/after
CLOSEUPS=1 GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration3/macro 'grove|palm|shop'
INTERIORS=1 GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration3/rooms 'cafe|books|bakery'
CLOSEUPS=1 GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js macro 'grove|palm|shop'
INTERIORS=1 GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js rooms 'cafe|books|bakery'
node tools/visual-report.js --interiors
node tools/visual-viewer-check.js
```

To regenerate the environment comparison, point `PREVIOUS_URL` to the built
`index.html` from `2af1e09`. Run the current capture tool against both builds.
The three extra views run in their own browser sessions so they share the same
streaming history. Keep the regular `after` capture from the commands above.

```sh
GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration2/after
CLOSEUPS=1 GAME_URL="$PREVIOUS_URL" node tools/visual-check.js iteration2/macro 'grove|palm|shop'
CLOSEUPS=1 GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js macro 'grove|palm|shop'
node tools/visual-report.js --environment
node tools/visual-viewer-check.js
```

The rig test advances 96 steps covering standing, walking, running, jumping, landing and
sitting. It checks finger curl, the lowest sole vertex on level ground, repeated
poses on a synthetic ramp, rejection of a kerb as a slope, first-person
visibility, root drift and crowd selection as the camera turns. The smoke test
compares original and enabled modes in the old world, including a 90-step movement trace,
car entry and exit, save data, the initial camera, building lots and loaded collision boxes.
It also checks vehicle vertices, a failed player request, the seating, collision boxes
and customer positions in every shop, and four camera directions at each forest
quality level. It builds additional island tiles and compares collision boxes,
parked cars, light positions and seats. It checks the new plants for finite vertex
data and matching shadow masks. The offline viewer check also switches plant
levels in one trail tile. It checks that Plain hides the ferns and restoring Lush
restores the original count. It also resizes the drawing buffer, switches
graphics presets, checks the depth texture and shadow setting, and verifies
that clear-air haze fades out in fog and returns as it lifts.
The ocean checks sample each island outline against the shelf texture,
verify that distant coastline crossings lie at sea level, and render the
water separately. They compare pixels as the waves move and when their
clock completes a full cycle.
The new-world benchmark advances
the game loop for 110 frames per build, including warmup.

### Rebuild the art only when needed

Use Python 3.11+ with NumPy and Pillow. The scripts download their public inputs when absent
and regenerate the local files and manifests. The character pack is a large download.
The [art credits](../THIRD_PARTY_ASSETS.md) link to the individual source records.

```sh
python3 -m pip install numpy==2.2.6 Pillow==12.2.0
python3 tools/assets/people.py
python3 tools/assets/crowd.py
python3 tools/assets/surfaces.py
```

## Remaining visual work

1. Test on the integrated Radeon and M3 before changing defaults. The leaf clusters introduce
   substantial overlapping pixels, and the detailed residents add cost when clustered in the camera view.
   Profile a lower-cost middle distance for trees and people, then compress and share more textures.
2. Improve contact on steep stairs, timber water bars and uneven ledges.
   Check individual finger placement on props and clothing in extreme poses. The checks cover common movements.
   Swimming, every vehicle seat, accessories and all first-person combinations still need review.
3. Add more garment cuts and fit matching uniforms for specialised
   crowds. Check close passes in doorways and around street furniture.
4. Match tree placement on steep slopes across detail levels and blend the ground
   colour at tile boundaries. Vary the four distant tree silhouettes and soften
   the dither pattern that appears as the canopy fades.
5. Vary the colour and width of the shallows with seabed type. Add
   different breaking waves for the exposed headlands and sheltered
   beaches. Check the far horizon at low angles during boat trips.
6. Shelf contents and wall prints repeat, and the interior lighting uses fixed highlights.
   Add more stock variants and refine the lighting near entrances. Further work includes full vehicle bodies, boats, stone
   outcrops, logs and agricultural equipment. Current vehicle and farm changes are concentrated
   on close detail. Grain still looks sparse in places. Buildings and vegetation still use
   the existing material system and lack full physically based sets.

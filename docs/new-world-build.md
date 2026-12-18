# The new world: build plan

Written 2026-12-13 as a handover. It turns the draft map (`docs/world-map.html`) into the game, one playable step at
a time. Read `CLAUDE.md` first (it is the rule book: how to run, test, commit and talk to the owner), then
`docs/world-v2-plan.md` (how the Sunset Islands were built without the grid), then open the map.

**How to work through this document**

- Do one numbered step at a time, in order within a phase. Before starting a step, tell the owner in plain language
  what it will add and ask them to confirm (CLAUDE.md: "confirm with the owner before starting each roadmap item").
  The owner is a beginner at game development: no jargon, short explanations, how to see the change in the game.
- Every step ends with the game loading and running, screenshots looked at, numbers measured ("Done when" below),
  a commit, and one line in the status table at the end of this file.
- This plan decides the shape of the work, not every function. Where it says "suggested", read the code first and
  choose what fits; where it says "rule", don't deviate without asking the owner.
- When something here turns out wrong, fix this document in the same commit as the code.

## 1. What is decided, and what is not

**Decided by the owner (rules):**

1. Four fresh, large, irregular islands replace the old world (Pocket Island and Amber Island on the 80 m grid).
   Nothing on the old islands needs saving as a place. The Sunset Islands stay exactly as built.
2. **No scaling down.** The islands and cities stay the size drawn on the map. Do not propose shrinking them.
3. The world wraps at its edges, as today.
4. Each big island has more than one large city, so that roads, railways, coaches, ferries and flights all go to
   real places. Flights never go to imaginary places.
5. Each island, with its cities and towns, is modelled on a different part of the real world and must look and
   feel distinct (the map page's table "What each place is modelled on").
6. City streets twist everywhere: no grids. Each city has a few expressways inside it for crossing it fast.
7. Expressways are toll roads. Two-wheelers are generally not allowed on them.
8. Railways reach nearly every town: one system per island; only the remotest towns have none.
9. The landscape must give scenic spots, scenic roads and railways, a distinct underwater world in each sea, and
   places for mysteries once a story is added.
10. Earlier rules that still hold: towns must feel like towns, not small cities (terraces, cottages, gardens, a
    high street; old trades, no modern shops; plain budget cars, no sports cars, roadsters or SUVs; no churches:
    town halls instead). Visuals and free roaming come first; story and missions later.

**My readings of the owner's words, to confirm when the step comes up:**

- "Expressways are tolled" means every expressway, between cities and inside them. The map therefore gives every
  expressway a free main road beside it (and the Great Strait Bridge a free lower deck), so two-wheelers always
  have a way.
- "A few highways inside the cities" means one to four per city, as drawn.

**Not decided (ask the owner before the step that needs it):**

- The build order of the islands. Recommended: Greenholm, Silverhorn, Pocket Island, Amber Island (section 8).
- Names. Every name on the map is a proposal; the owner has already renamed two.
- Where the player starts and lives in the new world (today: the car hire lot on Sunset Cay; a flat in Pocket City
  or the house on Coral Key to sleep and save).
- How many buildings can be walked into without a fade (section 5, decision H).
- Whether old saves must keep working (they store only the time, the car and which home).

## 2. The world in numbers

| | |
|---|---|
| World size | 64 × 48 km, wrapping (today 40 × 30.4 km) |
| Big islands | Silverhorn 21 × 17 km (190 km² of land), Greenholm 24 × 16 (275), Pocket Island 25 × 20 (315), Amber Island 19 × 18 (210) |
| Cities | Highvale, Northaven; Kingsford, Linden; Pocket City, Brightwater; Port Amber, Zenith |
| Built-up land | Pocket City 48 km² (20 km² dense), Brightwater 14, Kingsford 9, Linden 8, Zenith 6, Port Amber 5, Highvale 4.5, Northaven 4 |
| Towns and villages | 55 towns, 14 villages |
| Trunk roads on the map | 107 km of expressway, 337 km of main road |
| Railways on the map | 98 km of main line, 177 km of branch and mountain lines |
| Airports | 6 with jets, 5 airstrips |
| Small groups | Sunset Islands (built), Anchor Isles, The Skerries, Saffron Isles, Ember Isles, Halo Atoll, Apex Island; plus Goldcrest Island, a sea fort and Halfway Island by Pocket Island |
| Highest ground | about 1,700 m (the Silverhorn); Mount Cinder about 1,530 m |

**Coordinates (rule).** The Sunset Islands keep their present world coordinates, so nothing built there moves.
The map is in km from its top-left corner; the game's metres follow from where the map puts the Sunset Islands:

    world x = (map x − 14.00) × 1000        world z = (map y − 41.36) × 1000

So the world spans x −14,000 … 50,000 and z −41,360 … 6,640, and the wrap becomes `WORLD_CW = 800`,
`WORLD_CH = 600`, `WRAP_X0 = −175`, `WRAP_Z0 = −517` (blocks of 80 m; both seams run through open sea, at least
1.5 km from any land). Positions reach 50 km from the origin, where a 32-bit float is exact to 4 mm: check in step
G2 that nothing visibly shakes at the far corner (instanced crowds, wheels, shader patterns laid by world position).

**The old and new worlds cannot share space.** Old Pocket Island lies where Amber Island goes, and the old world
repeats every 40 km. So the new world is a **mode** (step G2), not a neighbour: in it the old islands do not exist.

## 3. What exists to build on

Reuse these; they do not depend on the grid.

| Need | What exists | Where |
|---|---|---|
| Islands as outlines, terrain mesh per tile, far view | `V2_ISLES`, `v2Dist`, `v2Hn`/`v2H`, `v2Chunk`, `v2Ground`, `v2FarBlock` | js/v2.js |
| Roads as a network, junctions, roundabouts, bridges, ground levelled under roads | `RD_NODES`, `RD_EDGES`, `rdNear`, `rdSurf`, `v2Flatten`, `rdDraw`, `brDeck`, `rdCheck` | js/v2roads.js |
| A road tunnel, holes in the ground, underground light | `tunAt`, `tunHole`, `tunMat` | js/v2tunnel.js |
| Traffic on a network, giving way, traffic lights, taxis with routing | `updateCayTraffic`, `cayCanGo`, `sigAt`, `ctRoute` | js/v2traffic.js, js/v2lights.js, js/v2taxi.js |
| Multi-lane traffic, lane changes, slip roads, interchanges | highway links (`linkPt`, `hwLaneClear`, `c.link`) | js/highway.js, js/cars.js |
| Pavements, plots along curved streets, zebras, walkers on a pavement graph | `TW_BLD`, `twFrame`, `TW_ZEB`, `tfMap`, `folkGraph` | js/v2town.js, js/v2folk.js, js/airfolk.js |
| Buildings in their own frame | `tkKit`, `tkRow`, `tkShopRow`, `tkTownHall` (towns); `sbRow`, `sbPlot` (suburbs); `bldFront`, `frShops`, `bldTrim` (city fronts and trim); `ckKit` estates; `azKit` resorts | js/townkit.js, js/suburb.js, js/fronts.js, js/trim.js, js/v2coral.js, js/v2azure.js |
| Insides | fade-in rooms (`INTERIORS`: house, shop, office, apartment, the 18 old trades); walk-in shops, upstairs, hotel floors | js/interiors.js, js/oldshops.js, js/v2shops.js, js/v2upstairs.js, js/v2hotel.js |
| One system for places you go into | `addSpace` | js/v2space.js |
| Trains whose position comes from the clock, timetables fitted so trains never meet | `trLeg`, `trSim`, `trStagger`, boards, riding | js/trains.js |
| Station layouts in their own frame | `mlFrame`, `mlStation`, `mlHall` | js/mltrack.js |
| Metro trains, timetables, boards, riding | js/metro.js (its viaduct is grid-bound; trains are not) |
| Airports in a turnable frame, planes, flights, tickets, people in terminals | `REG_AIR` template, `autoRoute`, `ROUTES` | js/airport.js, js/planes.js, js/flights.js, js/airfolk.js |
| Ships and ferries from the clock, walking about on a moving ship | `shipAt`, `shipStep`, `FERRIES` | js/cruise.js, js/ferry.js |
| Boats, swimming, diving, a reef, fish | js/v2boats.js, js/v2sea.js |
| Sky, weather, clouds, wind, night lights, reflections, surface detail, relief, plants, shore, film look | see "Materials" in CLAUDE.md |
| Cars, bikes, crashes, damage, people, animals, helicopters | js/cars.js and friends, js/people.js, js/v2animals.js, js/helicopter.js |

**What cannot be carried over** (it is laid out on the 80 m grid): `makeChunk`'s block generators, `districtAt`,
`CITIES` rectangles, `roadOpen` and the lane grid traffic (`updateTraffic`'s `road`/`turn` modes), pavement loops
(`pathAt`), signals per grid junction, bus lines by corners, depots by block, highways' node lists, rivers in rows
and columns, `ML_STATIONS`/`ML_LINKS`, the metro viaduct, the big airport's position, the hills (`terH`), the
Northern Range, the coast blocks, the skyline (`farBlock`), the land map texture. Their *ideas* and their
own-frame builders are the reusable part.

**Where today's new-world code will not scale** (the Sunset Islands are 5 km across; the new world is 64):

- Every road is one hand-written list (`RD_NODES`), fitted to the ground at load. The new world has thousands of
  kilometres of road.
- One town (`TW_C`, `TW_R`); its buildings are laid out at load.
- Roads are one lane each way. There are no expressways, slip roads or lane changes on the network.
- Natural ground is one formula per island. The new islands need mountains, valleys, lakes above sea level, rivers
  that run downhill, cliffs, a volcano.
- The far view reaches 24 blocks (1.9 km). A 1,700 m mountain should be seen from 30 km.
- Traffic is at most 30 cars on a few roads.

## 4. Budgets (rule)

| | Budget |
|---|---|
| Draw calls | about 500 in a city street at noon on High, as today (`renderer.info.render.calls`) |
| A tile | 3 to 5 merged meshes; 15,000 triangles is typical, 30,000 the ceiling |
| Boot | a few seconds in total; nothing at boot may loop over the whole world at fine detail |
| Work per frame for streaming | as today: 5 ms, at most 3 tiles |
| A tile's build | under 8 ms typical, 20 ms worst |
| Memory for whole-world maps | under 80 MB |
| Layout work when you arrive somewhere new | spread over frames behind the fade (`streamReady`), never a visible stall |

Everything about a place that costs real time is worked out **when you come near it** (by region, cached), not at
boot. The owner's PC is modest: measure on every step; software rendering in the test browser says nothing about
speed, so count draw calls, triangles and milliseconds of script.

## 5. The design in ten decisions

**A. A new-world mode.** A flag chosen before anything loads (suggested: `OPT`-like, from the address bar and
`localStorage`, read in js/util.js) switches the world plan: wrap constants, an empty `ISLANDS` and `CITIES`, and
every old place switched off. Default stays the old world until Phase 6. Both modes include the Sunset Islands.

**B. One source for the plan.** The lists at the top of the map page's script (`ISLES`, `RIDGES`, `FLOORS`,
`VOLC`, `LAKES`, `RIVERS`, `PATCH`, `URBAN`, `DOWNTOWN`, `DOCKS`, `CITIES`, `TOWNS`, `VILLS`, `AIRPORTS`, `MWAY`,
`MAIN`, `TUNNELS`, `RAIL`, `BRANCH`, `CABLE`, `FERRY`, `FERRYP`, `FLY`, `HOP`, `SCENIC`, `VIEWS`, `DIVES`, `MYST`)
move to one file that both the map page and the game load, so the map always shows what the game builds. The map
stays the owner's way of reviewing changes: every later planning tool (street layouts, stations) should draw onto
it.

**C. Big shapes from maps, fine shapes from formulas.** The map already turns the lists into a picture of the
whole world at 31 m a point: which points are land, how high, what covers them. The game runs the same code once
(about 3 s today; later cached or baked) and keeps the results as whole-world arrays: signed distance to the
coast, height, land cover, how built-up. A point's ground is then the array read smoothly (bicubic) plus fine
noise that the array cannot hold (rocks, hummocks, a ragged shoreline), damped where it is built up. Roads, lakes,
rivers and plots then cut and level it, as `v2Flatten` does today. One function family for every new island
(suggested names `nwDist`, `nwHn`, `nwH`, `nwCover`); the Sunset Islands keep theirs.

**D. Regions.** The world is divided into regions of about 2 km (a grid of cells is fine: it is for looking
things up, not for layout). A region's roads, streets, plots and stations are worked out the first time the
player comes within reach and kept. `regionAt(x, z)` also answers "which island, which settlement, which biome":
palette, plants, weather, car mix, building styles, people's clothes. Everything that differs by place asks it.

**E. A road network in three tiers.**
1. *Trunk roads* come from the plan (`MWAY`, `MAIN`): the game fits each to the ground (grades, cuttings,
   embankments, bridges over water and valleys, tunnels where the ground is too high), gives it lanes and class.
2. *Arterials* inside each city and town are data too: drawn by a planning tool onto the map and reviewed by the
   owner, because they give a city its character.
3. *Local streets* are grown by the game inside each district between the arterials, from a fixed seed, when the
   region is first needed. They twist: they follow contours, the shore and the arterials, never a grid.
One model for all: nodes and edges as in js/v2roads.js, extended with class, lanes, one-way carriageways, slip
roads, toll gates, bridges and tunnels.

**F. Buildings come from the kits, chosen by region.** A street side asks the region what stands here (terrace,
cottages, shop row, suburb plots, towers, warehouses, chalets, courtyard houses) and calls the kit builder in its
own frame. New regional styles are new wall styles, roofs and details in the kits, not new block generators.

**G. Traffic, people and transport run on the network.** One traffic system (the cay's, grown: lanes, lane
changes, slip roads, tolls) replaces the grid's. Buses, coaches and taxis route over the same network. Railways
are their own splines with the existing train code on top.

**H. Insides.** Keep both kinds. Fade-in rooms (cheap, already cover houses, flats, offices, 18 old trades) for
most doors; walk-in, built in place, for shops on main streets, stations, landmarks and anything a story needs.
Ask the owner how far to go before Phase 3's interiors step.

**I. See far.** A whole-world far terrain drawn from the height array in rings of growing cell size, with haze
by distance, so mountains, coasts and other islands are visible across the sea; cities seen from afar as simple
lit shapes. This is a foundation, not polish: without it the landscape cannot be judged.

**J. Water has levels.** The sea stays one plane. Lakes and rivers above sea level get their own water surfaces
at their own heights (a lake a flat sheet inside its shore, a river a ribbon that steps down), with the existing
water shader.

## 6. The steps

Each step: **Goal**, what to **Build**, what to **Reuse**, and **Done when**. Pilot area for Phases R, P and S:
**Greenholm's south**, from the Great Strait Bridge's landing through Ashby to Kingsford (gentle ground, towns the
town kit already makes, a city at the end). Do not widen to a whole island until the pilot is good.

### Phase T: a pilot on Sunset Cay (first, agreed 2026-12-13)

The owner's idea: before any of the new world, build the lone mountain that Sunset Cay was always meant to have
(a tall cliff inland, dense forest round it, a hiking trail up through the forest), so that steep ground, forests
and trails are worked out on a small island where everything else already exists. What is learnt here becomes
steps L1, L4, P2 and V2, V3 of the new world.

**T1. Cars on slopes** (done 2026-12-13). A driven car on an island's open ground stayed level and rose in steps:
the driving code only knew the old world's hills. Now `slopeY` (js/world.js) gives the smooth ground anywhere
(`v2Slope` on the islands), the car tilts with it and follows it, steep slopes push back, and the camera stays
above island ground (`camFloor`). Checked by a fast simulation up, over and across Sunset Ridge (pitch within a
degree of the slope at 27 degrees, never airborne, no bobbing) and on a city street, an old hill and the hill road.
Not done: parked and free cars are still placed level on a slope (`placeCar`); bikes were not tested on slopes.

**T2. The mountain as ground.** Its shape in `v2Hn` (a peak, one sheer face, gullies, a shoulder for the trail),
its place and height agreed with the owner first. Steep ground drawn properly: finer cells than 5 m where the
slope is high, rock and scree by slope and height with detail that does not stretch on the face. Rules on foot:
no walking up a wall, sliding on very steep ground, a fall and a tumble off an edge (`player.fall` exists).
Seen from afar from every island and bridge (`v2FarBlock`).
*Done when:* the mountain reads as a mountain from the jetty, the hotel and the bridges; you cannot walk or drive
up the cliff; walking off its top makes you fall; tile build time and triangles within budget.

**T2 is done (2026-12-14): Lone Peak** (`js/v2mount.js`; `pocketCity.mountain()`, `pocketCity.summit()`,
`mountCheck()`). The owner agreed the place (the open land in the cay's north-middle) and the height (about
190 m, an 80 m face toward the town); the name is a placeholder of mine (`MOUNT.name`). What was built, and how it
was checked, is in CLAUDE.md under "Lone Peak" and "Steep ground on foot". The numbers: top 189 m over the sea,
the face about 85 degrees, the foot 50 m from the nearest road; walking at the face from below gains nothing
(jumping neither), walking off the top you fall, tumble and get up at the foot 85 m below; a car driven at the face
bounces off it and gets no higher than its foot, and up the gentle side it gets about a third of the way; 92% of the
mountain is under 50 degrees and the top can be reached on foot by picking a way (straight up the back you meet a
steep band, slide and tumble); a fine tile builds in about the same time as a 5 m one (its ground is 2,048
triangles instead of 512; 16 fine tiles); draw calls 116 to 202 round it.

**What T2 found, for the steps that follow:**
- **The far view from above is the weak point** (design decision I, steps T3, T4 and V). From the top you look
  down on the loaded tiles as a square of real ground with trees, and beyond it the far view: plain hazy colour in
  20 m cells, no trees, roads or buildings, lit by one grey level, not the day's light (at sunset the real rock
  glows and the far view doesn't). T4's summit is only worth the climb once this is better: trees and buildings
  from afar, the far view lit by the sun's colour and direction, and no hard edge where the loaded tiles stop.
- **The depth buffer was 16 bits** in the render target the frame is drawn into (three.js r128's default), which
  hid distant low land under the sea from any height. Fixed (a stencil buffer, for the 24 bits of depth that come
  with it): see CLAUDE.md, "The picture's depth". The far meshes' polygon offsets still push low land back a
  little at grazing angles: watch for land vanishing near the horizon from high up.
- **Half real, half far** on something big and near: a mountain 300 m away had its lower tiles real and its upper
  ones the far view. `V2_KEEP` builds the rock's tiles as one within 700 m. The new world's mountains will need
  the general form of this: levels of detail between the loaded tiles and the far view.
- **Fine cells and the 5 m grid.** A tile is 5 m or 2.5 m as a whole (`v2Fine`); `ch.v2h` stays the 5 m corners
  for old readers, `ch.v2f` is the drawn grid. Holes in the ground (tunnel mouths, the cave, the car park) only
  exist in 5 m tiles. For L1/L4, decide the cell size per tile from the slope itself, and give holes a form that
  doesn't depend on it.
- **A heightfield can't overhang**: the face is about 85 degrees at best, its relief comes from ribs in plan and
  from the shader. Caves, arches and overhangs need meshes of their own (as the castle's cave has).
- **Rules on foot are everywhere now**, the old world too. A fall of 4 m or more ends in a tumble wherever you are
  out of doors; watch for places where the game itself drops you from a height.
- **Not done here:** parked cars still stand level on slopes; bikes untested on slopes; people other than you
  don't know about steep ground; nothing stops a car being parked half way up by the handbrake's grip.

**T3. The forest.** Dense jungle round the mountain's foot and up its flanks: trees as instances with a cheap far
form, undergrowth, ferns, vines, a darker light under the canopy, its own sounds; trees kept off roads, plots and
the trail (`v2Open`).
*Done when:* standing in the forest you cannot see out of it; draw calls and frame time within budget on Medium.

**T3 is done (2026-12-14): the jungle round Lone Peak** (`js/v2forest.js`; `pocketCity.forest()`, `forestCheck()`).
The owner chose a tropical jungle, from the foot up the gentle flanks to the bare rock, following the Plants
setting. About 8,600 trees of six kinds (giants with buttress roots and lianas, forked trees, smaller trees, palms,
tree ferns) and 23,000 undergrowth plants of three kinds, laid out once from a fixed seed over several frames
(about 0.7 s of work in all), drawn as instances (a near form and a cheap far crown per kind, dissolving into each
other by a screen pattern so nothing pops); darker, greener light and closer fog under the canopy; cicadas,
crickets, birds, owls and frogs; trunks solid; the far ground tinted with canopy; both maps. The owner walked in
it and liked it (the birds especially) and asked to commit and move on.

**What T3 left open:**
- **Measured in T4** (one frame on the trail in the middle of the forest, looking at the mountain): Medium 93
  draw calls and 241,000 triangles (the forest 84,000 of them), High 119 and 451,000 (the forest 191,000, of
  which its shadows are about a third). The first version drew about 580,000 for the forest alone.
- **Instanced trees and the shared shaders:** the wind's sway (`WIND_SWAY`) and the leaves' pattern (`vSdP`)
  now allow for `instanceMatrix`, so any instanced plant can use them.
- **The trail's corridor:** `FOREST_KEEP` is a list of functions saying where trees must not stand; T4 adds the
  path to it (and the layout must be rebuilt after it changes).

**T4. The trail.** A trailhead by a road (a few parking bays, a sign to read), a path up through the forest in
switchbacks with steps on the steep parts, rope rails at drops, a footbridge over a gully, benches at viewpoints,
a summit with a marker and the view; hikers on it by day (js/v2tourists.js); on the maps.
*Done when:* you can walk from the trailhead to the summit and back without leaving the path or being blocked.

**T4 is done (2026-12-14): the trail up Lone Peak** (`js/v2trail.js`; `pocketCity.trail()`, `trailCheck()`). The
owner chose the trailhead behind the mountain and to leave the distant view for a step of its own. What was built
is in CLAUDE.md under "The trail up Lone Peak". The numbers (after the hairpin fixes): about 730 m from the car park (10 m up) to the top
(188 m), average grade 25%, the steepest 2 m about 37 degrees (on log steps), 220 m of it steeper than 25%;
planning it takes about 1 s of the boot (2.8 s in the test browser). Walked with the game's own walking code
from the car park to the top and back down: no slides, falls or stops, never more than 0.9 m off the middle,
across the footbridge both ways (17 m long over a gully 5 m deep). Draw calls and triangles: as T3's above.

**What T4 found, for the steps that follow:**
- **A peak's top is hard to reach.** A cone steeper toward its top is ringed by ground over 45 degrees near the
  summit; the only way in was a narrow ridge, so the last part is steep steps. The new world's mountains should be
  shaped with their trails in mind (a ridge or shoulder that rises gently to the top), not have trails fitted
  afterwards.
- **A search for a path must pay for turning**, or on steep ground it makes zig-zags a few metres long, and a shelf
  cut along those becomes a staircase of terraces. A state of a point and the way it was reached, with a cost per
  turn, gives long legs and real hairpins.
- **Things laid on the ground must follow its triangles** (`trDrape`): a strip sampled at points dips under the
  mesh wherever the mesh bends between them. Roads still lie on their own levelled strip; for anything narrower or
  on slopes, clip to the mesh.
- **Hairpins on steep ground (fixed after the owner noticed, 2026-12-14, in two goes).** Laid on the ground, the path
  rode up onto the rock round the bends: the shelf's level band was narrower than the 2.5 m cells, and where a
  hairpin's legs passed 4 m apart at different heights the higher leg's shelf pulled the ground over the lower. The
  first fix (a tread of its own, the ground kept under every tread within 2.9 m) left the path standing on walls up
  to 4 m high, which the owner found unrealistic: the ground beside steep steps was kept under the steps a few metres
  further down, and crammed hairpins undercut each other. Now the planner keeps a hairpin's legs 8 m apart (searching
  again with those places made dearer) and prefers going straight up steep ground on steps to cramming hairpins
  in; the ground is kept only under the tread it's beside. Measured every half metre: the ground beside the tread
  under 25 cm below it at 343 of 355 points, over its edge by 18 cm at most. The route is now about 730 m. A new
  world's mountain roads will meet the same: plan hairpins with room between the legs, and build the road as its
  own surface, not the ground's.
- **Hooks for later files** (`V2_HOOK` in js/v2.js): the ground is worked out while the files load, so a file
  loaded later that changes it (or keeps things off it) must plug in through a hook, not be called directly.
- **The view from the top is still the far view's** (decision I): the town and the other islands are the hazy
  far colour unless their tiles are loaded. Next up as its own step.
- **Not done here:** no shoulder on the way (the search found the east side gentler; the shoulder is a dead end);
  hikers don't sit on the benches; the trailhead has no toilets or map board.

**T5. The view from the top** (added 2026-12-14, the owner's choice after T4: the summit is only worth the climb
once the far view is better). The islands from afar lit by the sun's colour and direction; trees, roads and buildings
in the far view; no band of fog where the loaded tiles end.
*Done when:* from the summit the town reads as a town at noon, sunset and night; no visible edge between the loaded
tiles and the far view; no new draw calls.

**T5 is done (2026-12-14): the islands from afar** (`js/v2far.js`, the far mesh's light in js/terrain.js, the
islands' fog in js/weather.js; CLAUDE.md "The islands from afar"). From the summit, 900 m from the town: its streets
of houses with their roof colours, the roads, groves of trees, the hotel, the coast; at sunset the far land warmed
by the low sun; at night the town's windows lit across the hillside. The old world's far hills and the Northern
Range take the same light (checked from Kingsford at noon and sunset: the same by day, shaded from the west at
sunset). Draw calls unchanged; the far mesh about 130,000 triangles over the cluster; from the summit Medium 84
draw calls and 476,000 triangles. A far tile takes about 1 ms to work out (in the test browser), within the far
view's 2 ms a frame.

**What T5 found, for the steps that follow:**
- **The fog was the hard edge.** At ground level the fog reached full strength exactly where the loaded tiles end
  (228 m), and the far view beyond had its own lighter haze, so a band of fog stood between them. With stand-ins in
  the far view the fog can follow the far view's haze instead. For L2, one haze for everything: the near tiles'
  fog and the far view's as one curve of distance, opened with height.
- **Stand-ins need the same light as the real thing.** The far mesh had a fixed light; lit by the sun and sky as
  every lit material is, it meets the loaded tiles without a change of colour.
- **A far mesh's own grid is lower than the real ground on ridges**: anything stood on it must use the grid's
  height, not the ground's, or it floats.
- **The test browser builds the far view slowly** (a frame or two a second, 2 ms of far tiles a frame): tests must
  finish it (`updateFarTerrain` in a loop) before judging the view.
- **Not done here:** Azure Isle's resorts and Wildwood's park from afar; the jungle beyond 1250 m only a tint; far
  water (the reef's colour, the marina) and moving things (traffic, boats) not in the far view.

### Phase G: groundwork (nothing new to see yet)

**G1. Share the plan.** Move the map page's data lists to one plain script file (suggested `js/nwdata.js`, setting
one global object; the page loads it with a script tag so it still opens from file://, the game imports it for
its side effect and re-exports the object from a module, so `npm run check` stays clean). Put the map-to-world
conversion beside it (the page already places the Sunset Islands with the 41.36 offset).
*Done when:* the map page looks the same; the game can print the list of cities with world coordinates.

**G2. The new-world mode.** The flag; wrap constants by mode; in new mode `ISLANDS` and `CITIES` are empty and
every old place is off: boot steps skipped (highways, rivers, railway, hills, mountains, pylons, timetables, bus
lines, depots, coaches, metro), and every fixed old place made to answer "not here" (the airports `airportAt`,
the terminus `gptAt`, the castle `castleIn`, Goldcrest and its bridge, the pier, the cruise terminals, the ferry's
East Point jetty, the heliport, home `HOME`, landmarks in `CUSTOM`, flights, ships, helicopters round the player).
Start on Sunset Cay as today. Hide the ferry until Phase 4.
*Done when:* new mode boots with no console errors or warnings, faster than old mode; you can drive round the
Sunset Islands, take a boat out 5 km in each direction and see only sea; old mode is unchanged (compare
screenshots of Pocket City, a town, the airport); a point at the far corner of the world shows no shaking.

**G3. The world arrays.** Move the map's relief code into a module both use. In the game, run it at boot in new
mode (behind the loading bar) and keep: signed distance to the coast in metres (a true distance transform of the
land picture, refined near the shore so it is good to about 2 m), height, cover class and colour, built-up,
flatness, lake and river masks, biome flags. Add smooth lookups.
*Done when:* boot grows by no more than about 3 s (note the time; G5 brings it down); a debug overlay on the big
map draws land and height from the arrays and matches the map page.

**G4. Regions.** The region grid, `regionAt`, per-island and per-biome settings as data (palette, tree kinds,
snow line, weather leanings, car mix, wall styles). Lazy work with a cache and a time budget per frame.
*Done when:* walking a test path prints the right island, nearest settlement and biome.

**G5. Boot time.** Cache the arrays between visits (IndexedDB, keyed by a hash of the plan) or bake them with a
script into files the build bundles; whichever keeps `dist/index.html` opening from file://.
*Done when:* second boot in new mode is as fast as before G3.

**What G2 found, for the steps that follow:**
- **Old places are switched off where they are looked up**, not where they're used: each lookup (`airportAt`, `castleIn`, `parkwayAt`, ...) answers "not here" in the new world, and the old lists (`ISLANDS`, `CITIES`, `RIVERS`) are emptied, so the rest of the old code sees open sea. Old-world updates in the main loop are guarded by `OLD_WORLD`.
- **The new world's sea beyond the Sunset Islands is the old world's empty sea blocks** (the shared sea plane, no sea floor). Swimming needs a floor, so it stays inside the islands' own waters (`seaHere`); boats sail anywhere. L1 must give every new island's waters a floor (the islands' tiles, `v2Tile`) and then lift that limit. (Done in L1: the new islands' tiles to 300 m out have a floor and count for `seaHere`.)
- **Precision at the far corner** (x 50 km): 32-bit numbers there are 4 mm apart (1 mm at Sunset Cay). Your model and car bodies are placed on the CPU at full precision; instanced things (crowds, wheels, grass) snap to a 4 mm grid, under a pixel at a normal camera distance. Look again by eye once there is land there (L1).
- **Boot in the new world** is about 3 s, most of it the trail up Lone Peak (`trailPlan`, 2 to 3.5 s): a candidate for G5's cache.

**What G3 found, for the steps that follow:**
- **The map page and the game share the relief code** (js/nwrelief.js), so the game's land is the map's to the pixel; the map page's picture is unchanged (compared pixel for pixel). The arrays are 2048 x 1536 (31.25 m), about 64 MB kept.
- **The coast is a line, not the pixels:** the land field F crosses zero along it, traced as straight pieces per cell (about 20,000 of them for the whole world). `nwDist` measures to those pieces exactly within 180 m of the shore (checked against a brute-force search at 12,000 points: median 0, worst 2.2 m at the blend's edge), blending to the stored grid by 250 m (the grid alone is out by about 8 m median, 24 m worst, at 250 to 400 m). Right on the line, which side a point is on (from F read smoothly) can differ from the traced line by under a metre: the distance jumps by up to 1.5 m there. Fine for a shore; if a later step needs better, orient the pieces and take the side from the nearest one.
- **Heights are 0 at sea and at least 2 m on land**, so `nwHeight` steps at the coast: L1 has to shape the shore (beach, sea bed) from `nwDist`, not from the height array.
- **Boot:** "Shaping the new world" takes 3.9 to 5.8 s on a loaded 12-core machine (the relief 3.9 to 4.8, the coast 0.6 to 1.0; the map page's own relief alone took 2.7 to 4.2 s in the same session): over the 3 s this step allowed. Most is reading back seven 2048 x 1536 canvases and twelve full-size blurs, and the colour pass's noise. G5's cache removes all of it on later visits.

**What G4 found, for the steps that follow:**
- **The settings are data in the plan's file** (`NW.LOOKS`, `NW.BIOMES`, js/nwdata.js), so the map page could show them later. Palettes, wall styles and car types name what the game already has; roofs, trees and plants mostly name things still to be made (larch, birch, oak, cactus, agave, olive, gorse, heather, reeds...): the steps that grow plants and put up buildings by region make them.
- **A point's island** is the one whose plan outline it's inside (the land's noise pushes the real coast up to about 1.3 km past the outline), else the nearest within 3 km (its waters). The badge says the island only on it or within 800 m of its shore; further out, the nearest of the map's sea names.
- **Being "in" a settlement** needs land that's built up (the town mask, over 0.3) near its middle: the mask spills over harbours, so water never counts.
- **Cheap enough for the HUD, not for every plant:** `nwPlace` is about 45 us; something asked thousands of times a tile should use `biomeAt` and the region (`nwRegion(x, z).look`) instead.

**What G5 found, for the steps that follow:**
- **IndexedDB, not baked files:** the arrays are about 64 MB, too big to bundle into `dist/index.html`, and IndexedDB works from file:// in Chrome. Stored once (0.4 s, the first time), read back in about 0.3 s. A browser that won't store them (a private window) makes them every start, as in G3.
- **The fingerprint covers the plan and every function on NW**, so the store can never be stale after an edit; the built game and the dev server have different fingerprints (the built code is compressed) and so keep a copy each. Anything new the arrays come to depend on (code outside NW) must go into `nwHash` or bump `NW_STORE_V`.
- **Boot in the new world is now about 3 s, of which the trail up Lone Peak's planning is 2 to 2.5 s**: the next thing to cache, if boot matters again.

### Phase L: land

**L1. Ground you can walk on.** New islands' tiles through the existing switch points (`v2Tile`, `v2Chunk`,
`v2Ground`): the tile mesh from `nwH`, coloured by cover, slope and height (rock where steep, snow above the
region's snow line, sand at the shore), sloping under the sea. Steep ground needs care: the 5 m grid stretches on
cliffs (consider finer cells where the slope is high), the player and cars must not climb walls, and the camera
must stay above ground.
*Done when:* `pocketCity.goTo` to five places (a Greenholm field, a fjord wall, the Silverhorn's summit, Mount
Cinder's crater, Pocket Sound's shore) gives screenshots that look like the map says; you can walk from a beach
up a hill; tile build time and triangles are within budget.

**L2. The far view.** Whole-world far terrain in rings (suggested: 160 m cells to 6 km, 640 m cells to 40 km),
built from the height and cover arrays, with the far hills' shader (`terFarMat`: haze, points pulled inside the
far plane), hidden under the near tiles without a seam or a gap, wrapping at the world's edge. Fog and
`camera.far` rethought so that clear weather shows 30 km and rain, fog and night close in as today.
*Done when:* from Sunset Cay's lighthouse you see Amber Island's volcano and Pocket Island's coast; from a boat in
the Silver Strait, Silverhorn's snow peaks; no popping when walking; draw calls up by under 10.

**L3. Lakes and rivers.** Lakes from `LAKES` as outlines with a level; rivers from `RIVERS` as splines that run
downhill from source to mouth, carved into the ground, with water ribbons, waterfalls where the bed steps, and
mouths that meet the sea. Swimming works in them (`swimStep` already takes a water level for pools).
*Done when:* Lake Aurel sits in its bowl with mountains mirrored in it; the River Wend runs from Wendwater to
Kingsford's estuary and never flows uphill (a check walks every river).

**L4. Plants and ground by biome.** Trees by region as instances with a cheap far form (a forest is thousands of
trees: today's baked 160-triangle tree per tile will not do), undergrowth, the grass system's kinds per biome
(heather, dry grass, alpine meadow, none on lava). New plants: spruce and larch, birch, cypress, olive, vines in
rows, cactus and agave, palms, banana, gorse, reeds. Farmland as fields with hedges or walls by region.
*Done when:* one screenshot each of Kingswood, the pine fjords, Greenholm's farmland, Amber's desert and cloud
forest look unlike each other; draw calls within budget in the middle of a forest.

**L4 is done in three parts** (agreed 2026-12-14): (1) trees and undergrowth by landscape; (2) the grass system's
kinds by landscape (heather, dry grass, alpine flowers, none on lava); (3) farmland as fields with hedges or walls by
region, the farmland's trees in its hedgerows.

**What L4 part 1 found (2026-12-14):**
- **One layout, near and far** (js/nwplants.js): trees are laid out per 80 m cell (the tiles' squares, but worked out
  for every cell within 1 km of the camera, loaded or not: the lookups are cheap, about 1 µs each), one chance in each
  4.5 m square kept by the landscape's density (`nwTreeDens`, js/nwland.js: glades in thick forest, clumps where it's
  thin), never on rock, snow, steep ground (over about 46 degrees), water or the beach (palms excepted), thinning to
  the island's tree line (250 m under its snow line). Each tree's height is the ground's, so its far shape stands where
  its model does. A dense cell is about 300 trees and takes 0.5 to 3 ms, worked out a few rows a frame.
- **Kinds:** the plan's names (`NW.BIOMES`, `NW.LOOKS` trees) map to models (`NWP_NAMES` -> `NWP_KINDS`): oak, maple,
  ash, hawthorn, birch, spruce, larch, Scots pine, cypress, olive, cactus, scrub, willow, banana, and the jungle's palm,
  giants, forked and smaller trees and tree ferns (js/v2forest.js); 'pine' on the Silverhorn is mostly spruce. Under them
  by landscape (`NWP_UNDER`): bushes, ferns, bracken, heather, gorse, reeds at the water's edge, agave, dwarf shrubs.
- **Drawing:** every kind one instanced mesh near the camera (55 to 98 m by the Plants setting), beyond it one of three
  plain shapes (round crown, cone, column) tinted per tree, out to 1 km; from 210 m on fewer and bigger (a tree shows
  to 210 / sqrt(its rank) m, grown by distance / 210), so a forest keeps its look with about 7,000 shapes. Each instance
  carries its band of distance (`fT`): model and far shape dissolve into each other by one screen pattern, a far shape
  shrinks away at its far end (a dissolving one there showed as a check pattern). The forest floor is darker under
  thick trees, near and in the far view, so from above and from afar a forest reads as one canopy.
- **Costs**, in the thickest woodland on Greenholm: about 10 draw calls (196 in the frame on High, 70 on Medium);
  plants about 250,000 triangles (430,000 with their shadows) on High, 157,000 on Medium; driving through it at
  40 m/s plants cost 0.6 ms a frame on average on High (95% of frames under 2 ms), 0.1 ms on Medium. Refilling the
  far shapes (2 ms) and working out new cells are spread over frames.
- **Also:** trunks are solid (`nwPlantBoxes` in `gatherBoxes`; you slide round them, 40 s across a forest never
  stuck); under a canopy the light and haze close in and you hear the forest, as in the jungle (`FO.cover`, `FO.amt`).
- **Not yet:** trees in the reflection snapshot (lakes mirror bare hills); far forests beyond 1 km are only the
  darker floor; cicadas sing in every forest, the Silverhorn's too (the jungle's sounds); towns keep a few trees until
  they're built; farmland's trees are scattered until part 3 puts them in hedgerows.

**What L4 part 2 found (2026-12-14):**
- **Grass by landscape** (js/grass.js, `grCellNw`, `GR_NW`): the grass system (tufts and wild flowers, 2 draw calls, the
  Plants setting) now grows on the new islands' tiles, as thick as the landscape's `grass` in `NW.BIOMES` says, each
  landscape with its own look: green meadow and farmland grass with mixed flowers, bluebells in the woods, sparse
  needle-litter grass under pines, short alpine turf thick with flowers, olive-brown moor grass among heather in
  bloom, tall marsh grass, straw-coloured bunch grass in scrub and desert, marram on beaches and dunes, a little moss
  on lava. None on rock, snow, the beach's sand, under water or steeper than about 35 degrees. The tufts' colour is the
  ground's mixed with the landscape's own (two more flower colours: blue, heather).
- **Ground by landscape:** the map paints moorland a sandy colour that read as desert close up; the ground there is now
  olive-brown (`NWL_MOOR` in `nwGroundCol`). Heather is now clumps of small purple and dark mounds (big ones looked
  like boulders), gorse's flowers small.

**What L4 part 3 found (2026-12-14):**
- **Fields from numbers alone** (js/nwfarm.js): the map's farmland is cut into 1.2 km estates on a world grid, each
  turned by its own angle, across it rows of fields 70 to 160 m deep cut every 90 to 220 m; `nwField(x, z)` gives a
  point's field (its crop, how far to its edge) in a few dozen operations. Crops by island (`FM_CROPS`: Greenholm mostly
  pasture and cereals with some rapeseed and ploughed fields, Pocket Island maize and bigger arable fields, the warm
  south dry pasture, wheat, stubble and red earth, the Silverhorn hay meadows), vines where the map says vineyard.
- **On the ground:** each field its crop's colour (a touch lighter or darker each), a grass margin and a dark line
  where its boundary stands (`nwGroundCol`), so from the air and in the far view farmland is a patchwork; the grass
  grows by crop (`GR_CROP`: tall golden wheat with a few poppies, barley, rapeseed in flower, maize, hay, short
  stubble, nothing on ploughed earth). Flower heads on tall crops rise with them but keep their width.
- **Boundaries** (`fmPieces` -> `nwpHedgeGen`, drawn like undergrowth out to 280 m, laid along the ground, solid as
  turned boxes): hedges in the lowlands, dry-stone walls on high ground (over 160 m on Greenholm) and in the warm
  south and round vineyards, timber fences on the Silverhorn (walls over 260 m); a gap for a gate now and then; vine
  rows 2.8 m apart in vineyards. The farmland's trees now stand in its hedgerows (oak and hawthorn). Driving across
  farmland at 40 m/s plants cost 0.2 ms a frame on average; 3 more draw calls at most.
- **Not yet:** lanes and farm buildings (step R and P), animals in the fields (S), hedges beyond 280 m are only the
  ground's dark lines (lost in the far view's coarse cells), a field's crop is the same all year.

**L5. Maps and getting about for testing.** The big map and minimap draw the new world from the arrays and the
plan (coast, relief shading, names, later roads); `pocketCity.place('Ashby')` jumps to any place on the plan; a
debug fly-over.
*Done when:* N shows the whole new world and where you are.

**What L1 found, for the steps that follow:**
- **The new islands' tiles are a third kind** beside the old grid's blocks and the Sunset Islands' (js/nwland.js): `nwTile(cx, cz)` is any tile whose middle is within `NWL_SHELF` (300 m) of a new island's coast, outside the Sunset Islands' own; elsewhere the new world's sea is still the old empty sea blocks. Switch points: `makeChunk` -> `nwChunk`, `groundY` -> `nwGround`, `slopeY` -> `nwSlope`, `camFloor` -> `nwLand`, swimming (`seaHere`, `isleDist`), boats running aground (`boatDepth`), a helicopter's landing, the fog up high (`nwHere`), the minimap (each tile's own 16 x 16 picture, `ch.mini`). The shore's depth map (js/shore.js) reads `ch.v2h` like a Sunset Islands tile's, so the sea shows the sea bed and foam along every new coast.
- **The ground (`nwH`)**: the land arrays' height read smoothly, a beach shaped from `nwDist` (sea level at the coast line, 0.6 m at 40 m), the land blended in from 9 to 64 m inland, hummocks from noise (none where built up or made flat), a sea floor shelving down (deeper off high land, to 45 m). Near the shore the land may rise only so steeply (a gentle slope behind a beach, 35 degrees elsewhere), except where the map says rock: about one beach in ten on the map has 6 m or more of land right behind it, and one had a 50 m plateau, which was a wall. `nwFlagW` reads a flag smoothly, so nothing changes in 31 m steps.
- **Colour** is the map's (`nwColor`) with rock wherever it's steeper than about 44 degrees (the terrain shader's rock detail, as on Lone Peak), sand or shingle along the shore, and the natural ground under towns and cities (the map's pale built-up colour looked like desert). Lakes are a flat blue-grey floor until L3 gives them water.
- **Cell size:** 5 m everywhere. The arrays are 31 m points read bicubically, so the surface is smooth between them: a 5 m grid follows it to a few centimetres even on a fjord wall (1,000 m in 300 m), and 2.5 m cells would only add triangles. Fine cells are for sharp features made on top of the arrays (cliff lips, trails, cuttings): decide them per tile when those come (R, P).
- **Budgets:** a tile is 512 triangles and 1 draw call (no props yet); built in 1.2 to 2 ms on average, 12 ms at worst, on a busy machine. 49 tiles round you cost 16 draw calls and about 8,000 triangles in view. Boot unchanged (3 s with the stored land).
- **Checked:** walking up from a beach (300 m inland to 43 m, no slips), a car driven 1.3 km from the shore up to 100 m (never off the ground, camera never under it), into the sea until you swim, pictures of a Greenholm field, a fjord wall, the Silverhorn's top, Mount Cinder's crater, Pocket Sound's shore, a beach on Apex Island (`nwSpot(name)` in the console gives each place: field, fjord, summit, crater, sound, beach). Pocket Sound is at x 46 km, near the far corner: nothing shakes there. Old world unchanged.
- **Not yet, and seen:** the view stops at the loaded tiles' edge (about 280 m: the far view is L2), so a fjord seen from its rim is fog; the coast line wiggles at the 31 m scale in places (the coast's pieces follow the land field's own wiggles; smooth it if it bothers); at the foot of a sheer wall the foam along the waterline shows the 5 m grid's saw teeth.

**What L2 found, for the steps that follow:**
- **One far view for the whole world** (js/nwfar.js): square patches of 16 x 16 cells in four sizes (20, 80, 320 and 1280 m cells; used out to 0.9, 5 and 26 km, the coarsest beyond), chosen as a quadtree round you, each worked out once and kept, a few a frame (coarse first; a parent shows until its children are in), skirts against cracks. One mesh a level plus the far sea: 5 draw calls, about 120,000 to 250,000 triangles depending on where you stand. Cells of 1,280 m from 16 km flattened the Silverhorn's peaks into green hills, hence 320 m cells out to 26 km.
- **The coast from afar is where the coast distance is zero**, not where a coarse triangle crosses the water: every point carries its distance and the shader leaves out the sea. The map's own copy of the Sunset Islands (flatter, an older shape) is replaced by the islands as built (`v2H`, `v2Color`), and left out wherever their own far view (`terFar`) draws them, by the same rings of tiles.
- **Depth:** no change to the camera's far plane (1,300 m). Points beyond 950 m are pulled toward the camera along their line of sight, as the far hills already were, and the order along a line of sight is kept. The far sea is a disc of rings from 1.25 km (where the real sea plane is cut off by the far plane) to 200 km, coloured with the real sea's formula; the join can't be seen.
- **Haze:** in the new world 1 - e^(-d/L) with L 26 km in clear weather (less at night, up to 2.5 times more from high up). The weather sets the fog so that at the loaded tiles' edge it's as thick as the far haze, and L is read back from the fog after every effect (rain, mist, storms, under the canopy), so rain and fog close the far view in with the near, as before.
- **Cost:** a patch takes about 1 ms (up to 10 ms near a coast or on the Sunset Islands, whose ground is slower to work out); arriving somewhere new, the far view fills in over a second or so, coarse first. Driving at 40 m/s it costs 0.1 ms a frame on average; rebuilding a level's mesh takes 1.5 ms typically, 10 ms at worst (the 320 m level, every few hundred metres). No popping in pictures taken every 10 m over 600 m.
- **Checked:** pictures from Sunset Cay's lighthouse gallery (Pocket Island's coast low on the horizon at 11 km), from Lone Peak's top (Amber Island and Mount Cinder at 15 km, by day, at dusk, at night, in rain), from the Silver Strait (the Silverhorn's snowy tops at 20 km), from a Greenholm field (the join with the loaded tiles can't be seen). Old world unchanged.
- **Not yet:** cities seen from afar as lit shapes and their glow at night (V1: nothing is built yet); far forests (L4); the far view isn't in the reflection snapshot, so water mirrors the sky's colours, not distant islands. On the Low preset (Distant skyline off) there's no far view and the fog closes at the loaded tiles' edge as before.

**What L3 found, for the steps that follow:**
- **The map's heights don't follow the water** (js/nwwater.js). Lake Aurel's outline lies on a slope (its bed 293 to 485 m, the ground round it 275 to 518), and the stream the map brings into it from the west arrives at about 297 m; other rivers cross ridges (one would need a 280 m deep gorge). So the water decides, and the ground is cut to suit: a lake's level is the lower quarter of the ground inside its outline, lowered to where its lowest inflow arrives (Lake Aurel: 277 m, in a bowl cut into the slope); higher ground round a lake is cut back to a slope, lower ground raised as a sill; a river's level is the lowest the ground has been so far along it, never below its mouth, in 3 m steps where it's steep (pools and falls); its channel has a 3 m bank and gentle valley sides beyond (steeper where the cut is deep), or a low embankment where the land falls away. When the map's lakes and rivers are revised, `nwWaterCheck()` says where the ground had to give way (the deepest gorge, the highest embankment, each river's falls); the map could learn from it.
- **Every river runs downhill**: `nwWaterCheck()` walks all 14 at 10 m steps, none rises anywhere. The River Wend leaves Wendwater (18 m) and reaches Kingsford's estuary in 3.2 km and 3 small falls; the longest fall is river 13 off the Silverhorn, 1,031 m in 7 km (305 steps). Rivers that stop short of the coast are carried on to the sea along their last direction.
- **Water** is one mesh for all of them (about 16,000 triangles: lakes filled to their outline, rivers a ribbon, a streaked sheet of foam at each fall), with the sea's look (ripples, the sky, the reflection snapshot; lakes calmer). The far view is now in the reflection snapshot (pulled into the snapshot camera's 520 m), so a lake mirrors the hills across it. Beyond the camera's far plane the far view paints lakes flat. Swimming works in lakes and rivers (`nwWaterAt`).
- **Costs:** setting up the water takes 50 to 130 ms once, in the boot step that loads the land; a tile now takes about 2.6 ms on average (it was 2), +1 draw call for the water and the far view's few in the reflection snapshot.
- **Fixed after the owner tried it (2026-12-14):** (1) a lake's cut-back slope stopped dead 260 m from the shore, leaving a 286 m wall south of the Silverhorn's northern lake; jumping off it, you slid and tumbled down the face for about a minute. Now what the water cuts or raises blends back into the natural ground (lakes over their last 250 m of `NWK_REACH`, rivers over `NWR_BLEND`), the slope up from a shore steepens with distance until it meets the ground, a lake's level is no more than 2 m over its shore's low ground (no dams), its bed always shelves from the shore, and each point's river shape comes from the river pieces nearest it (banks averaged, the channel from the nearest alone): scanning every lake and river, nothing the water made is more than 4 m a metre steeper than the map's own ground. And whatever the ground, a face steeper than about 70 degrees (`FOOT_DROP`) can't hold you: you're pushed off it and fall free (sliding is measured along the slope, so on a near-vertical face you crept down it). (2) Under a lake or a river there's now the sea's underwater look at the water's own level (`UL` in js/v2sea.js: fog, light, the surface from below; the water greener), the "fog opens up high" rule no longer applies under water, and the water's surface seen from below is a plain sheet. (3) In a deep valley the far view's coarse patches, standing in for fine ones still to come, cut across the valley as huge spikes: patches are now worked out nearest first (counted in their own cells), and a coarse one never stands in close up. Testing note: forcing the reflection snapshot from a script right after a jump draws it before the sky dome has moved (black, with dark mirrored patches); let the game run frames instead.
- **The northern lake's cliff, on purpose (2026-12-14):** the owner liked the wall the seam had made and asked for it back, as a feature: `NWK_CLIFFS` (by bearing from the lake's middle, fading in and out) gives a shore its own profile (`nwLakeCliff`: the bed plunging, a shingle strip, a sheer face up to the natural ground). The far view's ground, where it's far steeper than a cell can show, takes the lowest ground within half a cell of each point (not under water), so it stays behind such a face instead of leaning out over its foot. A river leaving a lake no longer cuts its valley through the lake's rim (`NWK_RIM`). See Phase M.
- **Not yet:** boats can't be put on a lake; no names in the plan's data yet (`NWK_NAMES`, `NWR_NAMES` in js/nwwater.js hold the proposals: Lake Aurel, Wendwater, the River Wend, Cinder Crater Lake); waterfalls are a flat sheet with moving streaks, no spray; rivers seen from afar aren't drawn (they're narrower than the far view's cells).

**What L5 found (2026-12-14):**
- **The big map** (N) already drew the new world's land from its arrays (the map's colours shaded by the relief,
  `nwOnMap`); `nwMapLayer` (js/nwmap.js) adds the lakes and rivers as built (js/nwwater.js) and the names by zoom:
  islands and seas from afar, cities always, towns from about 1:45,000, peaks (with heights closer), lakes and rivers,
  villages, viewpoints close up. The mysteries and dive sites stay off the map (to be found). Its key hides the old
  world's entries. Zoomed right out it shows the whole world and where you are.
- **The minimap** draws the whole map's picture under the loaded tiles (`nwMiniBack`), so its corners aren't blank on
  Low, where fewer tiles are loaded.
- **Getting about:** `pocketCity.place('Ashby')` (any city, town, village, airport, peak, landmark, viewpoint, lake,
  river, island, dive site or test spot; part of a name will do) puts you on dry, gentle ground near it, facing it,
  behind the fade; `pocketCity.places('king')` lists names. `pocketCity.fly()` is a debug fly-over: you're a camera
  flying where you look (W/S, A/D, Space up, Shift six times faster), the world streaming under you; again to land.
- **Found on the way:** after a long jump the far view had a hole round the loaded ground for a second or two while
  its fine patches were worked out (a coarse patch never stands in close up, since L3); it now works 40 ms a frame
  behind the fade (`NWF_MS` otherwise), as the trees do. The Low preset does draw the far view (the note under L2
  saying it doesn't is out of date).
- **Not yet:** roads, railways and ferries on the maps (they come with R and S), a list of places to pick from in the
  game (the console only), and a fly-over for the owner rather than for testing.

### Phase R: roads

**R1. Trunk roads at scale.** Read `MAIN` for the pilot area, fit each road to the ground by region (grade limits
per class, smooth, level across), index them like `RD_GRID`. Cut and fill with banks; retaining walls where the
bank would be too long.
*Done when:* you can drive from the bridge's landing through Ashby to Kingsford's edge on real ground; the road
check (`rdCheck`, grown) reports no grade over the limit, no bend tighter than the class allows, nothing in the
sea; no grass through the asphalt (the sampling test in CLAUDE.md).

*Done 2026-12-14* (js/nwroads.js; CLAUDE.md, "The new world", **Roads**):
- **The plan:** the free road from the Great Strait Bridge's landing to Ashby wasn't on the map (only the
  expressway), so `MAIN` has one more line, about 400 m west of the expressway; with the old line on from Ashby it
  makes one road of 5.0 km to Kingsford's edge. Built: the plan's main roads lying wholly inside `NRD_AREA` (now `NRD_AREAS`).
- **Measured** (`nrdCheck()`): steepest grade 7.8% (main roads: 8%), tightest bend 400 m (wanted: 150), never
  nearer the sea than 41 m, deepest cutting and highest embankment 3 m (so no retaining walls here: they were
  tried with `NRD.wallH` 1.2, fifteen of them, and looked right), the ground as drawn at least 9 cm under the
  asphalt everywhere. Laid out in 0.06 s at boot.
- **Driven** from the landing's turning circle to Kingsford's at 80 km/h by a test driver (`drive()` in a loop,
  steering for the lane): never off its lane, never off the ground.
- **Cost:** a tile with road has one more mesh (its asphalt, lines, shoulders); `nwH` is about 17% slower away from
  roads (the grid lookup) and 33% near them; a far-view patch about 6% (compared against a build of the step
  before: the far view fills in at the same pace).
- **Not yet:** junctions (the plan's lines that meet three ways), other roads than the pilot's, bridges (R2), lamps,
  signs and barriers (R5), traffic (R4). Beyond the loaded tiles a road is only a grey tint in the far view's
  ground.

**R2. Bridges, viaducts, tunnels.** Generalise the bridge and the Ridge Tunnel: a road above the ground by more
than a few metres becomes a bridge or viaduct (several kinds by region and span: stone arches, girders, one great
suspension bridge for the Great Strait, high enough for ships); a road under too much ground becomes a tunnel
with portals. The map's `TUNNELS` are the planned ones.
*Done when:* the Great Strait Bridge can be driven end to end over Halfway Island with a ship passing under.

*Part 1 done 2026-12-15: bridges and viaducts* (js/nwroads.js, js/nwships.js; CLAUDE.md, "The new world", **Roads**):
- **The plan:** one more `MAIN` line, the Great Strait Bridge's free lower deck (along the expressway's line from
  Pocket Island to the landing); with R1's road it is one road of 10.9 km from Pocket Island to Kingsford's edge.
  The expressway's own deck above it comes with R3.
- **Which points are a bridge** is worked out, not drawn: more than `NRD_BH` (6 m) over the ground or over water.
  Over the sea the deck's underside clears it by 12 m, over a lake or river by 4 m; a great span (`NRD_MAIN`)
  sets its own clearance; the deck is raised to that and eased back at 5% at most. **Kinds:** stone arches
  (short, low, inland, on Greenholm, Halfway Island and the Silverhorn), concrete girders on piers every ~42 m
  (two round columns, a crosshead, a footing in the sea), and the suspension main span: towers, main cables,
  hangers, anchorages, red lights on top. Abutments close the embankments, walkways and parapets (solid), lamps.
- **The Great Strait Bridge:** a 5.2 km continuous bridge: girder viaduct from Pocket Island's shore, the 1,100 m
  suspension main span 62 m over the south channel (towers 88 m over the deck), girders over Halfway Island (15 to
  25 m up) and on a low viaduct over the north channel. On Greenholm the road crosses a valley on a 244 m stone
  arch viaduct, 11 m high.
- **A ship:** the Coral Star (the cruise ships' model) sails to and fro along the strait on the game's clock and
  passes under the main span (its top 25 m over the sea); `nwShipAt(46.22)` puts it there.
- **Checked:** a test driver drove the whole 10.9 km at 80 km/h without leaving its lane or the deck (it found a
  real fault first: over the sea, tiles the road's width only just reaches weren't built, so a car fell through;
  now every tile its width touches is: `NRD.cover`); grade 5% at most, no bend under 400 m; the ground under the
  asphalt as before. A tile at a tower builds in 17 ms, about 4,000 triangles.
- **From afar:** each bridge is also one plain shape on the far hills' material (`NRD_FAR`): deck, piers, towers,
  cables.
- **Not yet:** the expressway's upper deck, the ship being solid or boardable (Phase S).

*Part 2 done 2026-12-15: tunnels* (js/nwroads.js; CLAUDE.md, **Tunnels**):
- **The owner's choice:** the Silverhorn's planned tunnel (`TUNNELS[0]`) can't get from Whitecombe (693 m) down to
  Deepwater on the fjord's shore in its 2.5 km (that needs about 8.6 km at 8%). Agreed: keep the map's line, slope
  down at 5% and come out high on the fjord's wall onto a viewpoint ledge; Deepwater itself is reached later (boat,
  cliff road or lift). Built as a test of tunnels: the area round it is in `NRD_AREAS`; no other roads meet it yet.
- **A tunnel road from the plan** (`nrdTunLine`): a steady grade from its first point toward the ground just beyond
  its last (at most `NRD_TG`), stopping 18 m past where the rock falls away, a turning circle on a platform there.
- **Where any road is a tunnel** (`nrdTunnels`): the ground `NRD_TC` (9 m) or more over it all across the tube,
  carried on outward while rock still stands over any part of the roof. Here 2.48 km, up to 617 m of rock overhead.
- **Drawn:** the tube on its own unlit mesh with its lamps' light baked in (asphalt, lines, walkways, walls, vault,
  lamps every 8 m on alternate sides, green exit signs); at each mouth a stone headwall with the arch, a block over
  the mouth, wing walls, an apron; the ground's cells across the headwall's line left out (`nrdHole`, and height
  lookups there give the apron: `nrdHoleAt` in `nwLand`), the headwall carried down as a buttress where the ground
  falls away in front (the cliff). The ledge: a deck platform with a railing all round and struts into the rock.
- **A space** (js/v2space.js): in the tube you stand and drive on its road, not the hill over it (`nrdTunFloor` in
  `nwGround`, `nwSlope`); the camera stays under the vault; no rain; daylight dims (`tunDim`).
- **Checked:** a test car drove from Whitecombe through the tunnel onto the ledge without leaving its lane or the
  road (first it was lifted 18 m at the west mouth by the ground under the cut-away cells: fixed with `nrdHoleAt`);
  walking inside: feet on the road with 136 m of hill over it, the ceiling 5 m up, under and indoors; someone on the
  hill above stays on the hill. Grade 5%. A tile at a mouth builds in 17 ms, ~1,500 triangles. The Great Strait
  drive still passes end to end; the old world loads as before.

**R3. Expressways.** Dual carriageways with two or three lanes each way, a central barrier, slip roads and
interchanges with the roads they cross (bridges, never flat junctions), toll plazas at entries (a gate that
opens, a charge from the purse), signs. Two-wheelers are refused at the plaza.
*Done when:* Kingsford to Ashby by expressway and by the free road both work; a motorbike is turned away.

*Part 1 done 2026-12-15: the expressway on Greenholm, its junctions and tolls* (js/nwxway.js, js/nwroads.js; CLAUDE.md,
"The new world", **Expressways**):
- **The expressway:** the plan's `MWAY` line from the Great Strait Bridge's landing to near Kingsford (5.2 km; the
  building area grew by a small box so it reaches past the Kingsford junction). Two lanes each way, hard shoulders,
  a concrete barrier down the middle, 5% at most, bends no tighter than 915 m, cuttings banked with grass (no retaining
  walls: a 16 m cutting between walls looked like a canyon). Both ends closed by a barrier for now.
- **Two junctions, diamonds:** a slip road each side (off before the crossing, on after it) and a link road across.
  Each junction chose by the ground: at **Ashby** (north of the town, moved off the hollow east of it, where the
  expressway would have needed a 1.2 km viaduct) the link road bridges over the expressway; at **Kingsford** (moved
  south to where the ground falls steadily) the expressway is on an embankment, so the link road goes under it on a
  short bridge. Round each junction the expressway is held to a straight line no steeper than 3% so the slip roads
  can climb to the bridge (7% at most). Roads meet at T-junctions with curved corners and give-way lines; no flat
  junction on the expressway.
- **Tolls:** a plaza on each way on (4 in all): stop at the barrier in a car and $4 comes out of your purse and the
  arm lifts; a motorbike, scooter or cruiser is told two-wheelers aren't allowed and the arm stays down (it's solid),
  and so is a car without the money.
- **Signs:** blue boards: the exit 200 m ahead, EXIT in the gore, EXPRESSWAY TOLL on the roads to the slip roads, NO
  MOTORCYCLES before the plazas; letters lit at night.
- **Shared machinery** grown for it: road classes, the nearest road by its edge, ground blended between roads near
  each other, heights pinned where roads meet (with exact grade bounds and vertical curves from level stretches),
  forced or forbidden bridges, piers kept off other roads.
- **Checked:** `nrdCheck()`: every road within its grade and bend, the ground at least 2.6 cm under every asphalt
  (11 roads). A test car drove from the Kingsford junction road through the toll (paid $4) down the expressway, off
  at Ashby and onto the free road there without leaving the asphalt; a motorbike was turned away and couldn't get past
  the arm. The 10.9 km free road from Pocket Island still drives end to end past both junctions, the tunnel road
  too; the old world loads as before. Tiles at the junctions build in 4 to 23 ms (800 to 3,700 triangles); road setup
  at boot 0.43 s; the ground is 7 us a point near a junction, 0.8 us away from roads.
- **Not yet:** its run on to Kingsford's city and Linden, traffic (R4), lamps and crash barriers along it (R5).

*Part 2 done 2026-12-15: the Great Strait Bridge's double deck* (js/nwxway.js, js/nwroads.js; CLAUDE.md, **Expressways**):
- **The expressway crosses the strait on an upper deck**, 9.5 m over the free road, from Pocket Island's shore to the
  Greenholm landing: 5.5 km stacked. Across the strait it takes the free road's very points (its own line joined on by
  a 200 m blend at each end, so no bend under 900 m). At the landing the two split: the free road turns west on the
  ground, the expressway stays up over it until it's clear and comes down; on Pocket Island it carries on past the free
  road's end and comes down onto the island, ending (for now) at a turning circle with a barrier about 300 m inland
  (the island climbs to 155 m behind; its roads are a later step). 11.5 km in all.
- **The structure:** the suspension span's towers and cables now carry the upper deck (71.5 m over the sea; the lower
  deck keeps its 62 m for ships); the lower deck hangs on struts every 12 m; on the viaducts the expressway's
  two-column piers carry both decks with a beam under each; the towers' lowest beam is under the lower deck; lights
  under the upper deck instead of the lower deck's lamp posts.
- **On the lower deck** you stay on it (the surface lookup takes the highest deck within reach of your feet), the
  upper deck is your ceiling, and it's dry under it in the rain.
- **Found on the way:** the far view's stand-in for a pier was a slab as wide as the road; under the 25 m expressway
  it showed as a wall. Now two columns, like the real pier.
- **Checked:** every road within its grade and bend and the ground under every asphalt; the expressway at least 9.5 m
  over the free road wherever they overlap; driven from Pocket Island across the upper deck and off at Ashby, and the
  free road end to end on the lower deck; Kingsford to Ashby with the toll, the motorbike refused, the tunnel road and
  the old world as before. Double-deck tiles build in 8 to 13 ms (about 5,800 triangles); road setup at boot 0.6 s.
  This completes step R3.

**R4. Traffic on the big network.** One traffic system for new-world roads: cars appear and vanish out of sight
along the network round you, in numbers by road class and the Traffic setting; lanes, lane changes and slip
roads on expressways (carry over the highway code's behaviour), give-way and lights at junctions, tolls, no
bikes on expressways, crashes and recovery, the regional car mix (`trafficCar`'s idea, by `regionAt`).
*Done when:* a ten-minute fast simulation near Kingsford shows no car stuck, none through another, none off the
road; frame time for traffic under 1 ms with the High setting's car count.

*Done 2026-12-15* (js/nwtraffic.js; CLAUDE.md, "The new world", **Traffic**):
- **One system for every new-world road:** each lane is a path with its own speed limits from its bends; roads are cut
  at their junctions and joined by turning curves, dead ends by a U-turn round the turning circle. On the expressway
  the outer lane is the path and the inner lane an offset from it; slip roads ease out of and back into the outer lane.
- **What the cars do:** keep a gap that grows with speed, slow for bends, give way at T-junctions and the slip roads'
  crossroads (to the main road, to whoever arrives first, never into a car already crossing), stop at the toll barrier,
  pay and wait for the arm to lift, join the expressway only into a gap wide enough for the speed of the car behind,
  overtake in the inner lane and move back when there's room, and get into the outer lane in good time for their exit
  (or carry on if they can't). Expressway cars ease off for a car that has started joining.
- **Numbers and kinds:** up to the Traffic setting (30 on High), appearing and vanishing out of view between 280 m and
  1 km from you, more on the expressway than on main roads, fewest on slip roads; the mix is the island's (on Greenholm:
  hatchbacks, city cars, saloons, estates, vans); no motorbikes or scooters on the expressway or the roads to it.
- **Crashes:** they're ordinary traffic cars, so they dent, stall and burn; a car knocked out of its lane comes to a
  stop, its driver waits a moment and drives back into the nearest lane (or leaves it in the road).
- **Checked:** ten minutes of fast simulation each near Kingsford and Ashby: no car through another, none off the
  asphalt (within 0.6 m of the road surface at its own deck's height), none stuck (the longest wait 12 s, at a toll or a
  give-way line); 31 and 45 tolls paid, 19 and 24 exits, 31 and 50 joins, 100 and 245 lane changes. Found on the way: a
  car that appeared on a long stretch never chose its way on (it stopped dead at the end), the slip roads going the
  expressway's other way had their ends swapped (no gap check, no toll), a merging car or a car changing lane cut in
  front of faster traffic (gaps now allow for speed), a side road's car pulled out in front of a fast one 50 m off (it
  now looks 7 s ahead). Also on the tunnel road; a crash and recovery; the old world as before.
- **Cost:** with 30 cars, 0.3 ms a frame typically, under 0.9 ms in 95% of frames (spikes are a new car's model being
  made the first time). The network is made in about 35 ms when first needed.
- **Not yet:** traffic lights (no signalled junction yet), buses, taxis and departures from parked cars on the new
  roads, indicators, cars moving over for joining traffic.

**R5. The roadside.** Direction signs with real place names and distances, speed limits, crash barriers, verges,
lamps by road class and region, power lines, lay-bys at the plan's viewpoints (`VIEWS`).

*Done 2026-12-15* (js/nwroadside.js, js/nwroads.js; CLAUDE.md, "The new world", **The roadside**):
- **Signs with real places:** every city, town and village of the plan the roads reach (Kingsford, Ashby, Northgate,
  and on the Silverhorn Whitecombe and Deepwater) is reached where the network comes nearest it. After every junction
  a distance sign lists the places ahead and how far by road (the shortest way along the traffic network, one-way slip
  roads included, never by turning back); before every junction a direction sign shows an arrow for each way out and
  where it leads ("< EXPRESSWAY", "^ NORTHGATE 9.2"); places under a kilometre away by name alone. Green on main roads,
  blue on the expressway, letters lit at night. 24 boards on the pilot.
- **Speed limits:** a roundel with each distance sign and on each exit: 80 km/h on main roads, 110 on the expressway,
  60 on slip roads; traffic now keeps to them.
- **Crash barriers** where the bank falls more than 2 m beyond the verge and leading on to every bridge (solid, the
  ends sloping into the ground); **marker posts** every 50 m elsewhere, with reflectors; **lamps** along slip roads and
  junction roads, round every junction and through settlements (an iron lantern in a town, a steel column elsewhere),
  lighting the road at night; **power lines** on wooden poles along the main roads in the country.
- **A lay-by at a viewpoint:** none of the plan's viewpoints was by a built road, so (the owner's choice) the plan has
  a new one, **Strait View**, on the free road above Ashby: the one stretch on Greenholm with a clear sight of the
  Great Strait Bridge's main span (Halfway Island hides it from lower down), 5.5 km off. The road widens into a lay-by
  (its edge line broken), with a P sign, brown signs 300 m before it each way, a bench facing the most open view (you
  can sit on it), a bin and an information board about the bridge you read with E. Lay-bys come by themselves wherever
  a built road passes a viewpoint.
- **Checked:** pictures of each by day and the lamps and signs at night; the ground under every road's asphalt and the
  lay-by's (at least 1.6 cm, 15 cm at the lay-by); the board opens, the bench is a seat; a four-minute traffic
  simulation at the new speeds clean; the old world as before. Tiles at the junctions build in 9 to 12 ms on average
  (worst 31 ms); the roadside is worked out in about 0.3 s the first time a tile with a road is built.
- **Not yet:** road numbers on signs (the plan has none), lamps and signs on the islands' other roads as they're built.

### Phase P: places

**P1. A town: Ashby.** A settlement plan from the map's point and size: where the high street, the green and the
town hall go, residential streets round them, the station site, growing streets off the trunk road (a few dozen
streets). Pavements, plots along each street side filled by the town kit (`tkShopRow`, `tkRow`, `tkTownHall`),
old shops with their insides, zebra-free streets, walkers, parked plain cars, lamps (`tkLamp`), bunting.
Generalise js/v2town.js from one town to any settlement, laid out by region when first needed.
*Done when:* Ashby looks like a town from the air and from the pavement, at any angle, on gently sloping ground;
walkers and traffic share it without touching; a tile stays within budget.

*Part 1 done 2026-12-15: the streets* (js/nwtown.js; CLAUDE.md, "The new world", **Towns**). Ashby is split in
three parts, each playable and committed: 1 the streets, 2 the buildings (high street, green and town hall, terraces and
cottages, old shops with their insides, parked plain cars, bunting), 3 walkers.
- **The plan:** the main line of the railway ran straight down Ashby's high street; it now passes the town's west edge
  (moved about 260 m), where Ashby's station will be, and the branch to Seabrook leaves it north of the town. Confirmed by
  the owner, 2026-12-15.
- **Streets grown, not drawn:** 35 streets, 4.9 km, 46 junctions, 24 cul-de-sacs, laid out in about 0.13 s at boot from
  the town's own random numbers (the same every time); a Station Road to the station's site; a site kept for the green.
  Steepest street 9.8% (the class allows 10%).
- **Pavements** on the streets and on the high street through the town, with kerbs, slabs, curved corners at every
  junction and round every turning circle; town lanterns at the kerb, lit at night; no road signs on the streets.
- **Checked:** the ground as drawn stays under every street, pavement, junction and turning circle (156,000 points, the
  worst 3 mm); four minutes of fast traffic simulation with 30 cars, a sixth of them on the town's streets: no two
  touching, none off the road, the longest wait 2 s (found on the way: two cars could meet inside a junction, both
  having pulled in; now a car waits while one stands in its way there); pictures by day and night; the old world as
  before.
- **Not yet:** walkers (part 3), street names, zebra crossings (towns have none, as the rule says), traffic lights
  (none needed yet), the station itself (step S1).

*Part 2 done 2026-12-15: the buildings.*
- **Plots along every street side**, each in its own frame at the pavement's height where it stands, so rows follow bends
  and step down slopes: about 360 plots of homes (terraces and cottages near the high street, pairs, cottages and villas
  further out, each with front and back gardens) and 16 stretches of shop-houses on the high street near the middle (old
  trades: a greengrocer's, provisions, a chop house, a bootmaker's... with their insides behind real doors). 5.1 km of
  frontage built of 9.8 km; the rest is junction corners (1.9 km), and plots too shallow between streets or with another
  plot in the way (2.8 km). The green: lawn, paths, trees, benches, a bandstand, the town's sign, the town hall facing it.
  Bunting over the high street.
- **The ground is levelled under each plot**, banked back at its sides and back, held under the pavement in front; the
  check under every street, pavement and junction now finds 3 cm at worst (it found 85 cm before the banks were kept off
  the roads).
- **Cost:** laid out at boot in about 0.35 s (with the streets, 0.5 s; P3 must make this lazy, by region); a town tile's
  ground and roads about 8 ms, its buildings about 9 ms more, built in the next frame (worst seen 27 ms, the town hall's);
  in town about 200 to 250 draw calls a frame and 430,000 triangles (with shadows).
- **Checked:** pictures from the air, the high street, a residential street, a 10% street, into an old shop and out;
  traffic (two four-minute simulations, clean: in town a side street's car now waits till nothing's coming along the road
  it joins; before, a slow turn out could meet a car on the high street inside the junction); the old world as before.
- **Not yet:** buildings from afar (the far view shows the town's ground only), houses round turning circles and on
  corners, the station, cars parked on the street (the streets are too narrow).

*Part 3 done 2026-12-15: people* (js/nwfolk.js). People walk Ashby's pavements (110 by day, fewer at night, by the Crowd
setting), round its corners and turning circles, go into its old shops and come out again, go home through house doors,
and cross the streets where a town's people do (no zebras): over a side street a car's length back from its give-way
line, and over the road at a junction, waiting at the kerb until no car is close; the traffic stops for anyone on the road.
- **Checked:** three-minute simulations of traffic and people together: about 100 crossings each, no car within 0.9 m of
  anyone crossing (found on the way: the first crossings over side streets were where a car waits at the give-way line, and
  a car could stand on one: moved a car's length back), no car stuck; pictures on the pavements and from above; the slivers
  of grass at junction corners where a side street bends as it meets the road are covered now.
- **Cost:** 0.45 ms a frame for 110 people, 8 draw calls; the map (2,500 points, 92 crossings) is made in a few ms the
  first time you come near.
- **Not yet:** people stopping to chat or talking to you (the cay's `talk`), people at the green or in the gardens, dogs and
  children (js/pedkinds.js is the grid's), walkers reacting to crashes.

**P2. Building on slopes.** Plots stepped down a hill: each building level on its own platform with a plinth or
a retaining wall, steps to the door, terraces of houses that stair-step, gardens on banks. Needed lightly on
Greenholm, heavily on Silverhorn and the cliff villages.
*Done when:* a terrace on a 12% street looks right from both ends and nobody walks into a wall.

*Done 2026-12-15* (js/nwtown.js `ntwSteps`, `ntwKit`, `ntwFloor`; js/townkit.js `tkRowPlan`). A plot of homes whose
pavement rises 0.3 m or more along its front is stepped: each house of a terrace or pair, each cottage, each villa stands
on its own level, a step (15 cm) over the pavement at its higher end. Under each a platform whose sides are a stone
retaining wall (to the pavement, to the next house down, at the back); steps up from the pavement at every gate; a terrace
built a house at a time, so its roofs, chimneys and gardens step down the hill; drives and passages between groups laid on
the slope. 144 of Ashby's 333 plots are stepped (it has no 12% street, so the test was a steeper Ashby in the test browser
only: streets to 12.3%, a five-house terrace on 11%). Homes are no longer kept narrow on a slope (up to 24 m again).
- **Walking:** the platforms and steps are floors (`ntwFloor`, in `nwGround`) and solid from below: from the pavement you go
  up through the gate and the steps to the door; walking at a garden wall stops at it. Walkers going home go by the gate
  and up the steps (a door's `way`).
- **The ground:** under a stepped plot it follows the pavement along its front (sampled every 2 m: on a 24 m plot a
  straight line rose through the pavement in a dip); the check under every street and pavement finds 1.8 cm at worst (3 cm
  before). Under the platforms it can come up through their last few metres at the back or sides, where a 5 m triangle of
  ground reaches out to the bank behind: grass rising to the back fence (1 m at worst, 1.6 m on the steep test; plots on one
  level have always had the same).
- **Cost:** a town tile's buildings 6.6 ms on average (6.3 before), the worst 24 (20), 6% more triangles; walkers and
  traffic together clean (no car within 0.9 m of anyone crossing); the old world's towns as before.
- **Not yet:** shops step (the high street's plots are kept narrow on a slope, so one level each: Ashby's high street is
  gentle), houses whose floor is a storey below the street at the back (cliff villages), terraced back gardens.

**P3. The street grower.** The planning tool for arterials (draws onto the map; the owner reviews), and the
in-game grower for local streets inside districts. Suggested method: streets follow a direction field blended
from the ground's contours, the shore, the arterials and a few seeds per district, traced as curves and joined
into blocks; then cleaned (junctions at 50 degrees or more: CLAUDE.md, js/v2roads.js; junctions at least 40 m
apart; blocks 50 to 150 m across; no slivers; frontage in multiples of 4 m where the kits want it). Each city gets
its own character from its seeds and rules (Kingsford radial round its castle and market; Pocket City ridges and
shore; Zenith a strip and sweeping crescents; Highvale along the valley).
*Done when:* Kingsford's whole street plan can be seen on the map page, the owner likes it, and the game grows
the same streets region by region within the layout budget.

*Part 1 done 2026-12-15: the grower and Kingsford's plan on the map, for the owner to review* (js/nwstreets.js; CLAUDE.md,
"The new world", **The street grower**). P3 is in two parts: 1 the grower and the plan on the map page; 2 the game growing
the same streets, district by district, when they're first needed.
- **One grower for the map and the game:** a plain script like js/nwrelief.js (global `NSG`), reading only the plan and
  the relief's own height and water grids, so the map page and the game grow exactly the same streets (checked: the same
  fingerprint over every point in both).
- **Arterials:** each of the plan's main roads into the city carried on to a market square in the middle; an inner ring
  (about 430 m out: where the old walls would have been) and an outer ring (about 1 km, pulled in where the expressway runs
  close, so the two don't run side by side); riverside roads along both banks of each river through the city. They keep to
  land and the outline and round Rivermeet Castle's grounds.
- **Districts:** the city cut along the arterials, rivers, railways, the expressway, the castle and the market (34 of
  them); each grows its own streets from its own random numbers, so the game can grow one at a time.
- **Streets:** traced along a field of directions (round the market and along the arterials, along the contours on a
  slope), a block apart: about 66 m inside the inner ring (the old town, radial and concentric round the market) and 92 m
  outside; joined to the arterials square on (50 degrees or more) and at least 40 m from other junctions there; short tails
  cut back; streets don't cross rivers, railways or the expressway (only arterials do).
- **Kingsford:** 25 km of arterials, 370 streets (129 km), 833 junctions, the sharpest 76 degrees; 296 dead ends (about half
  at the city's edge, the water and the railway; a third streets refused a junction too near another on an arterial);
  6 pairs of junctions under 40 m apart. Grown in about half a second.
- **On the map page:** a "City streets" layer, shown from about 38 pixels a km; the map now zooms in to 1,500 pixels a km
  (a street is drawn as wide as it is).
- **Not yet:** the game growing it (part 2), squares and parks, the station and its forecourt, bridges for streets, the
  docks' layout, the other cities' rules.

*Part 2 done 2026-12-15: Kingsford's streets in the game* (js/nwcity.js; CLAUDE.md, **The street grower**). The owner
approved the plan ("Let's go"); the questions asked with it (block size, footbridges, squares and parks) are still open.
- **Grown when you come near**, not at boot: within 1.6 km of the outline the city's job starts and runs a few milliseconds a
  frame (all of it behind the fade if you jump there): about 4.5 s of work in all; the worst single step about 50 ms (the
  roadside's signs), 15 steps over 16 ms. At boot only the road from Ashby is carried on into the market along its radial.
- **About 760 roads, 138 km, 1,080 junctions:** avenues (the market square's ring, radials, rings, riverside roads) and
  streets with pavements, kerbs, corners and town lamps; a crossroads is two T-junctions at one point; 17 bridges where main
  roads cross the rivers' valleys; the farmland gone from the city.
- **The plan learned the game's ground** (the map page's plan changed with it): the river valleys the game carves (20 to
  30 m deep under Kingsford: streets kept out, riverside roads along their tops, a green strip down each), rivers carried
  on to the sea as the game carries them, the slope down to the shore, dead ends cut back off steep ground.
- **Checked:** the map page and the game grow the same plan (the same fingerprint); the ground under every city road
  (the worst 1.4 m, at 9 junctions and dead ends; 4 m to 24 m before the fixes above); grades (2 roads a little over:
  a ring's half-metre step at a junction, a street at 17%); a four-minute traffic simulation near the middle (clean: city
  streets have no traffic yet); Ashby's checks; pictures from the air, of the market square, a crossroads, a bridge; the old
  world. A city tile about 8 ms, the worst 24 (the budget's ceiling is 20); `nrdLevel` made faster for it.
- **Ashby changed a little:** the road through it is longer now (on into Kingsford), its heights moved by millimetres and
  its streets grew differently (32 instead of 35); its checks pass.

*Review changes 2026-12-16* (the owner: "most things look fine"; the block size and the overall shape stay as they are).
- **Riverside parks with footbridges:** the grower picks up to four stretches of the rivers (`parks` in `NSG_CITIES`: where
  the valley is narrowest to bridge, away from the market, the castle, each other and where arterials, railways and the
  expressway cross) and widens the green there by 90 m each side over 220 m, the riverside roads going round it
  (`P.parks`: `poly`, `bridge` from one valley top to the other). Kingsford has four, two of them just south and east of the
  old town. On the map page; in the game they are open grass for now. **P4: paths, trees, benches and the footbridges.**
- **The railways meet at Kingsford Central** (the owner: three lines and three stations that never met was odd): `STATIONS`
  in js/nwdata.js; the station 600 m north of the market (the grower keeps streets 45 m off its tracks for 170 m); the
  Oakham line in at its west end; the Cobham line and the line to **Kingsford East Junction** at its east end, where the
  main line from Ashby meets the one on to Fernley (so Ashby–Fernley trains can go round Central). The main line is now
  two entries in `RAIL`; Ashby's station site didn't move.
- **The airport moved to the city's edge:** on the flat land by the bay south-west of it, its runway along the shore (an
  airport may give its runway's angle now, `AIRPORTS`' fifth number); the expressway spur ends at its terminal; the grower
  keeps streets 300 m off its runway. The map page draws every airport's runway.
- **Checked:** the same fingerprint on the map and in the game (−45108); Kingsford 747 roads, 130 km; the ground through its
  roads at most 0.54 m (5 roads over 0.3 m); one grade over (the ring's step, as before); Ashby unchanged (32 streets).
- **Not yet:** traffic on the city's streets (who goes first at a crossroads), growing one district at a time instead of
  the whole city, the roadside's rebuild cheaper (its signs), buildings, people, the station (P4).

**P4. A city: Kingsford.** Districts (old centre, market, riverside, industry by the docks, suburbs) from the
plan's `URBAN`, `DOWNTOWN`, `DOCKS`; buildings by district from the kits (`bldFront` fronts, `bldTrim`, towers
only where the region allows; `sbRow` suburbs); pavements, crossings, lights at busy junctions, walkers at city
numbers (the crowd is instanced: keep its draw calls), street clutter, parking. Rivermeet Castle as a landmark
site in its own frame (the old one's kit is reusable: `wallRun`, `tower`, `stairs`).
*Done when:* you can cross Kingsford on foot and by car with the budgets held; a fast simulation of traffic and
walkers is clean.

*In three parts* (the owner, 2026-12-16: "Yes, please"): 1 the buildings; 2 traffic on the city's streets, lights at busy
junctions; 3 people, the parks' paths and footbridges, the market square, the station, the castle.

*Part 1 done 2026-12-16: the buildings* (js/nwcityb.js; CLAUDE.md, **The street grower**, "Buildings").
- **Plots along every city road's sides** (`ncbPlots`, a step at a time at the end of the city's job, before its tiles are
  made again): as a town's (js/nwtown.js: frames, levelling `ntwLevel`, stepped homes on slopes `ntwSteps`, the town kit),
  into the same grids (`ntwAddPlot`). A plot reaches straight back only half way to the road behind it (`nrdNear`), its
  sides to the next road's pavement, so a corner's plots meet (the later one shallower); never into the river valleys,
  parks, the station, the airport, the castle (the grower's raster).
- **By district:** the old town (within `NCB_OLD`, 470 m of the market) and the market square: shop-houses of three or
  four floors (most shops on the main roads), deeper yards; the main roads out to `NCB_OUT` (1,150 m): shops of two or three
  floors; other streets in there terraces and cottages; beyond, semis, villas, cottages; by the plan's docks: works
  (`ncbWorks`: brick sheds behind a yard). Modern shopfronts (it's a city); real shop and house doors.
- **Built a plot at a time** now (`ntwBuild` is a job; `updateNwTown` gives it `NTW_MS`, 6 ms a frame, 60 behind the
  fade), in towns too: a city tile has dozens of plots.
- **Numbers:** about 8,800 plots (6,900 homes, 1,800 shops, 100 works), 134 km of frontage; laid out in about 2.5 s of the
  city's job (now 6 to 10 s of work in all, the worst step about 50 ms as before); a plot about 1.5 ms to build (the worst
  16); a street view about 275 draw calls and 400,000 to 530,000 triangles.
- **Fixed on the way:** a 15 m stub of a radial, dead at both ends, gave its turning circle no height (NaN in a tile's
  mesh): such stubs are left out, and a short road's dead-end pins stay inside it. The grower's park search uses a grid.
- **Checked:** the ground through the inner city's roads and pavements (11 points over 5 cm in 430,000, all at junctions,
  the worst 0.17 m), the stepped plots' platforms (1.5 m at a plot's back, as Ashby's), grades, Ashby (unchanged), the old
  world, pictures from the air, of a shopping street and the suburbs.
- **Not yet:** the market square's middle is grass; the blocks' insides are open grass behind the gardens and yards;
  no traffic or walkers in the city (parts 2, 3).

*Part 2 done 2026-12-16: traffic and lights* (js/nwtraffic.js, js/nwsignals.js; CLAUDE.md, **Traffic**, "Traffic lights").
- **The city's roads join the traffic network** (`ntfSetup` no longer leaves `E.city` out): its crossroads are one node
  with two side roads, as before; the market square's ring, where its two ends meet, runs on round past the seam.
- **Traffic lights** where two main roads meet (avenues, and the road from Ashby; not round the market square): 25 in
  Kingsford (`nslWants`). The road's own ways go together, the side roads half a cycle later: green 14 s, amber 3, all
  red 2 (`NSL_*`), on the lights' own clock (`NSL.t`, run by `updateNwTraffic`: the old world's `signalT` doesn't run in
  the new world). Cars stop at the line on red and on amber if they can, and once past it they go (`C.sgo`); cars held by
  their red don't count for others' giving way. A pole at the kerb of each way in with a head facing it and a stop line
  (`nslDraw`, from `nrdDraw`); every lamp near the camera is one instanced mesh (`updateNwLights`).
- **Fixed in the traffic code on the way** (everywhere, not only the city): a car waiting to give way stops with its
  front, not its middle, at the end of its lane (its nose stuck into the junction and a turning car could neither pass
  nor be passed); after 12 s of waiting it goes only if nothing in the junction or about to reach it crosses its way
  (it used to go anyway: two cars met head on and stood there for good); two cars in a junction each blocked by the
  other for 3 s: the one there first goes on; a turn's and a U-turn's heights follow the road's surface (`ntfOnSurf`), not the straight
  line between their ends (on a slope a car ran 0.7 m under the road).
- **The network is worked out again over frames** (`ntfSetupG`, a few milliseconds a frame, the old one in use meanwhile;
  the cars already about find their lanes on the new one): with the city it's about 0.4 s of work (the worst step 7 ms).
- **Fixed in the city's streets** (js/nwcity.js): a dead end made where a join had to be given up (too near the other
  road's end, or too steep to meet) is now cut back clear of other roads too: a street's turning circle lay over the
  expressway's slip road.
- **A city's streets keep their cars near you** (`NTF_SR0`..`NTF_SR1`, gone beyond `NTF_SFAR`): the Traffic setting's
  22 to 30 cars spread over 900 m made a city look empty.
- **Checked:** six minutes of the city's traffic, fast: no two cars touching, none off the road, none stuck longer than a
  red light (21 s); three minutes by the expressway's Kingsford junction, clean; the ground under the city's roads as
  before (0.54 m at worst); Ashby unchanged; pictures of a junction
  by day and night and of a light close up. Lights' lamps: their colours are made full size when the mesh is (three.js
  r128 makes them only as long as `count` is).
- **Not yet:** walkers and crossings in the city (part 3); turning arrows, filter lights, a light for the walkers.

*Review after part 2, 2026-12-17* (the owner: far too many dead ends, stretches joined to nothing, a junction with
lights and hardly any road between the rivers' mouths, the city too sparse; js/nwstreets.js, js/nwcity.js,
js/nwcityb.js, js/nwsignals.js, js/nwtown.js).
- **Denser streets:** blocks `dsep` 70 m (was 92), 52 m in the old town (was 66); 375 streets, 145 km (was 110).
- **Dead ends joined up in the plan** (`link`, a fifth step of the grower): each street end that joins nothing is carried
  on along a smooth curve to the street or main road ahead of it (square onto it; on a main road `NSG_JGAP` (now 30 m)
  from its other junctions, or exactly opposite a street joining it from the other side, a crossroads), or round to
  another dead end near it (the two become one street); a tail running on under 0.8 of a block past its last junction
  is cut back to it; two streets ending at one point become one round the corner; anything that doesn't reach the market by
  road is left out. A street cut back to a crossing is no longer cut back again for a refused join (that left rows
  of streets stopping 20 m short). Rings joined at their circle's seam (the inner ring is now one closed road); a
  riverside road or ring's stub under `NSG_STUB` past its last main road is cut there; parks aren't put where their
  riverside roads would run alongside another main road (one park went: three now). The plan's dead ends: 63 (was 266),
  most at railways, water and the city's edge.
- **The game keeps the plan's joins** (js/nwcity.js): a road ending on a later road's middle joins it (it was cut and
  both ends left dead); roads are made in an order where every road a piece joins is made first; a join's place on
  the road it meets is found again from where it is when it's made (that road may have been cut back since); two
  pieces joining each other: the second joins the first; nothing joins a road's very end; the market square's ring
  isn't cut by the built road ending on it, and isn't trimmed at its seam as if it had ends (a 64 m gap: two main roads
  ran into it); a scrap of main road inside the square is left out; a piece no road leads to is left out. The city's
  dead ends in the game: about 160 (was 492).
- **Junction heights** (`ntwPins`, js/nwtown.js, towns too): within the grade of the road's own end pins as well as
  the junction before; tilted more than `NTW_JG` where the road has to keep climbing; two within a pin's reach of each
  other share one. No steep steps left in the city's roads (there were 15, and the known 28% one on the ring).
- **Lights** only where at least three of the ways lead somewhere (`nslWants`: a way ending within `NSL_STUB` without
  joining anything doesn't count): the riverside roads' junction by the sea has none now. The rest of that patch is the
  river's valley and Rivermeet Castle's grounds (the castle is part 3).
- **Denser building:** plots run up to the junctions' corners and `NCB_CLR` (2 m) from another road's pavement (was 6);
  the old town's shop-houses out to `NCB_OLD` 600 m (was 470); a belt out to `NCB_MID` (850 m) of town houses of three or
  four floors on the pavement, a shop now and then; terraces without gaps inside the outer ring. About 9,800 plots
  (3,200 of them shop-houses and town houses).
- **Checked:** six minutes of city traffic (no cars touching, none off the road, the longest wait 22.5 s), three at the
  expressway junction (clean); the ground under the city's roads (0.67 m at worst, 6 roads over 0.3); Ashby unchanged;
  the old world, the build; a street view 250 to 310 draw calls, 450,000 to 660,000 triangles; the city's job about
  11 s of work over frames (was 7), its worst step 40 to 60 ms (as before).

*Part 3, people (2026-12-17):* the town walkers (js/nwfolk.js) walk the city's pavements too. A city is too big for one
map, so it's a patch 450 m round you, the next made over frames (3 ms a frame) as you move on while people walk on, each
on the map they started on; arriving or after a jump, made at once and filled over 12 frames. 170 people by day (110 in a
town), drawn within 120 m. On a bridge they walk its walkway. **Checked:** three minutes of traffic and walkers near the
middle (about 470 crossings, no car within 0.4 m of anyone on one; 0.75 ms a step, the worst 8.6), a drive across the
city (10 patches, the worst step 12 ms while arriving), street pictures (265 to 331 draw calls), Ashby, the old world.

*Part 3, the parks (2026-12-17):* js/nwpark.js. Each of Kingsford's three riverside parks has a gravel path winding along
each bank, out to the roads round it and to the streets ending at its edge (they had dead-ended there), trees in clumps,
bushes, benches facing the river, bins and lanterns; and a footbridge from one valley top to the other: a timber deck
under two white arches with hangers (64 m, and two of 159 m with arches 22 m high, 14 to 25 m over the water; nothing
stands in the river), railings, bollards so no car gets on. About 3.6 km of paths, 730 trees, 43 benches, 61 lanterns.
Walkers use the paths and bridges. **Checked:** the ground through the paths (none in 35,000 points), the decks under
your feet all the way, pictures from the air, on a bridge and on a path (150 to 230 draw calls), a simulation of walkers
by a park (about 20 in it at once), the city's job (a park's steps at most 9 ms). **Fixed on the way:** a walker whose way
there was cut off (a city patch's edge) walked straight across everything; one going home kept the pavement's height to
the door.

*Part 3, the market square (2026-12-17):* js/nwsquare.js. Inside the square's ring road (77 m across) the ground is
levelled to the pavement's top and paved (pale flags, two bands of setts); a sandstone clock tower in the middle (lit
faces at night, an open belfry with its bell, a slate spire, a weather vane); a market across the north half: 17 striped
stalls in two arcs facing each other over an aisle, goods on their counters, a stallholder each; two rings of trees,
lanterns, benches facing the tower, bollards round the edge so cars keep to the ring road. Walkers cross it and walk the
market's aisle. Wild trees keep off it and the parks. **Checked:** the ground under the paving (2 cm under, everywhere),
the paving against the pavement (within a centimetre), pictures from the air, by day and at night (275 to 315 draw calls),
walkers and traffic round it (clean), Ashby, the old world.

*Part 3, the station (2026-12-17):* js/nwstation.js. Kingsford Central as the city sees it, ahead of the railways (S1 adds
the platforms, track, trains and the hall's inside): a hall beside the line on the city's side, 84 m long (a sandstone
middle with a great arched window, lit at night, KINGSFORD CENTRAL in lights over it, red-brick wings with stone bands, a
clock tower at the east end, a glass canopy over the entrance) and a forecourt out to the street in front, which curves
round the station: square to the hall out to just short of it, then paving laid on the ground in 1 m slices to each
slice's street, under its pavement (no grass showing); a fountain on the hall's middle, trees, lanterns, benches,
bollards. No houses are built on either. **Checked:** pictures from the air, from the forecourt by day and at night (about
240 draw calls), Ashby, the old world.

*Part 3, Rivermeet Castle (2026-12-17):* js/nwcastle.js. On the ground the plan keeps by the rivers' mouths, the biggest
castle that fits clear of the river's valley and the roads: 160 x 144 m, facing the city, on a platform levelled to one
height with grass banks all round. A curtain wall 10 m high with battlements, towers at the corners and half way along the
sides, a gatehouse with the portcullis up, guards and lanterns; two flights of steps up inside it, so you can walk the
walls and round the tower tops; the keep (22 m, four turrets, banners), a great hall, a chapel with a belfry, barracks, a
well, a gravel path to the keep; a gravel drive down to the nearest road. Built from its own frame, a piece at a time, by
the tiles (no draw calls of its own). **Checked:** a walk up the steps onto the wall-walk and along it, a walk in through
the gate, pictures from the air, at the gate by day and at night (225 to 255 draw calls), the city's job (worst step
52 ms, as before), Ashby, the old world.

*Part 3 done.* **Checked as a whole:** three minutes of traffic and walkers near the middle with everything in (about 400
crossings, no car within 0.4 m of anyone on one; 0.86 ms a step, the worst 9). **Not yet:** walkers at the castle and
on its walls; the castle and the station's insides (the station's with S1); the castle from afar.

*A city that feels like one (2026-12-17, the owner, after P4: "it just feels like a town spread out over a larger area. It
is too empty... a city should have a residential area, some downtown/commercial area, industries on the outskirts, and a
lot of people and vehicles").* In parts:
1. **Districts** (done 2026-12-17): by how far a plot is from the market and what the plan says (`nwBuilt`'s downtown and
   docks), js/nwcityb.js: the old core (`NCB_CORE`, 230 m) keeps its shop-houses; downtown (`NCB_CBD`, 720 m, or the
   plan's downtown) is towers (`ncbTower`: offices, hotels, department stores, flats; 5 to 38 floors, tallest near the
   core, a few landmarks half as tall again, a narrower top and a spire on some, a plaza in front of some tall offices, a
   car park behind where there's room; the old city's ground floors, ledges and roof clutter, built in a frame of their
   own) with a few old shop-rows between; a ring of apartment blocks of four to seven floors with town houses between
   (`NCB_BLK`, 1.1 km); terraces and suburbs beyond; industry (`ncbWorks`: warehouses with loading doors and vans, brick
   factories under saw-tooth roofs with tall chimneys that smoke, tank farms, container yards with a gantry) by the docks
   and within `NCB_IND` of a railway or the expressway beyond `NCB_INDR`. Kingsford: about 1,000 towers, 1,200 blocks of
   flats, 1,100 works, 3,400 plots of homes. **Checked:** pictures from the air and along streets 250, 800 and 1,500 m out;
   the city's job (about 5 s); a tower plot takes 1.6 ms to build on average (the worst 15 to 26 ms).
2. **Filling the blocks** (done 2026-12-17): plots reach further back (homes' gardens to 46 m, towers 40 m, downtown
   56 m; still never past half way to the road behind), a plot too shallow at its width is tried narrower at the same
   place (only if its middle line is deep enough), and what's left between them is backland (`ncbBackland`: the grower's
   raster's free 8 m cells `NCB_BKM` clear of every plot, road and junction, gathered into rectangles of 16 to 48 m, kind
   `'back'`, banked all round (`P.bf` in `ntwLevel`): downtown car parks and pocket plazas with a fountain or a sculpture;
   between the apartment blocks car parks, lock-up garages and courtyard gardens; in the suburbs allotments, copses and
   playing fields; in industry container yards). The ground covered by plots went from 57% to 67% (the rest is thin
   slivers and steep ground). **Checked:** a map of the city's raster coloured by what covers it, no plot over a road,
   the city's job 7.5 s (worst step 45 ms; the depth that clashes with no other plot found by halving), pictures.
3. **Busy streets** (done 2026-12-17): how busy a city is round you goes by its district (`ncbBusy`, `NCB_BUSY`: the
   old core 2, downtown 1.8, the apartment blocks 1.3, the suburbs 0.8, industry 0.45): walkers `NFK_CDAY` times that
   (up to `NFK_MAX`, 340 downtown by day on High), cars `NTF_CITYK` (1.7) times the Traffic setting times it (0.6 to 1.2;
   61 downtown on High), appearing nearer you on a city's streets (`NTF_SR0`..`NTF_SR1`, 90 to 320 m, out of view) and
   never within 50 m of someone on the road (a car there couldn't stop). Not kerbside parking: a city street is 6 m of
   asphalt, two lanes, so parked cars would stand in them (they're in the backland's car parks and on drives instead).
   **Checked:** three minutes downtown (781 crossings, no car within 0.4 m of anyone on one; walkers 1.8 ms a step, the
   worst 14); pictures by day and night downtown and in the industry (287 to 342 draw calls); Ashby, the old world.
   **Seen, not yet fixed:** at a few junction corners the pavement's surface has a gap (`nrdSurf` null over the corner's
   pavement), so a walker there stands 0.4 m over the ground; buses.
4. **Variety** (done 2026-12-17): downtown towers of ten floors or more come in shapes (`P.shape`: 'podium', a base of
   two to four floors in stone or brick with a slimmer tower set back on it; 'stepped', three tiers; 'box'), with crowns
   (an art deco tower steps up to a spire, a glass one has a lit band round its top, the tallest a mast); blocks of flats
   have pitched slate roofs (`P.roof` 'gable') or a slate top floor with dormers ('mansard') as well as flat ones; and
   special buildings (kind `'special'`, `P.sp`, `ncbSpecial`, each `NCB_SPGAP` from another of its kind, only where the plot
   is wide and deep enough, `NCB_SP`, else the usual): downtown multi-storey car parks (open decks, a big P) and cinemas
   (art deco, a lit marquee, the name in lights); on the main roads outside it supermarkets behind their car parks and
   petrol stations; schools (two floors of brick in an L, a playground, railings). Kingsford: 340 towers with a podium or
   steps, 700 roofs, 26 specials. **Checked:** a picture of each kind, build times (a special 4.6 ms, the worst 13.5, with
   few baked cars), a minute downtown, 254 to 373 draw calls, the old world.

*Rivers you can see (2026-12-17, the owner: "the river inside the town flows in a deep, narrow trench, barely visible
from land. The river should be clearly visible and wide").* The plan's heights didn't follow its rivers, and a river
leaving a lake took its level from the lake's cut-away bed: the Wend ran 11 m under Wendwater and through Kingsford in a
gorge 25 to 30 m deep and 8 to 12 m wide. Now: (1) the relief gives each river a valley (js/nwrelief.js, `riverValleys`):
a level that only goes down from its source (a lake's level, as the game works it out, `lakeLevels`) to its mouth, the
land beside it lowered to a floodplain `RV_FLOOR` (2 m) over that out to `RV_PLAIN` plus its half width, then rising
`RV_SIDE` (6%) a metre, steeper where the cut is deep (mountain rivers keep gorges); (2) a river's half width is
`NW.riverW` (shared by js/nwwater.js and the street grower's `riverOn`), up to `RV_U` (24 m) more where the land is built
up: about 57 m of water through Kingsford; (3) js/nwwater.js no longer counts a river's points inside a lake when it
works out its level. **Checked:** `nwWaterCheck()` (nothing runs uphill; the deepest gorges, before and after: the Wend 32
-> 5 m, the Ashwater 58 -> 4, river 8 57 -> 3, river 2 293 -> 33), the city grown and built again, pictures from a street
and the air, the map page, a minute downtown (no car near anyone on a crossing), Ashby, the old world. *The market on level ground* (the owner's
picture: the ring road round Kingsford's square had parapets): the square sat on a knoll, its ground 23 to 32 m round
the ring, and the ring road is kept level (31.1 m), so on its low side it stood 6.5 m up: a bridge. The relief now levels
each city's middle (`cityTerraces`: the ground at its middle out to `CT_FLAT`, 62 m, lowered to that over `CT_CUT`, 160 m,
beyond on the high side, raised over only `CT_FILL`, 45 m, on the low side, so a river's banks nearby stay low): the ring
at 29.8 m on ground at about 28.7, and no bridges left near the square (only over the rivers).

**P5. Insides.** As decided with the owner (decision H).

**P6. The countryside between.** Farms, barns, lanes to farms and hamlets, field boundaries by region, villages
(`VILLS`) as tiny settlements, the scenic viewpoints as places to stop.

### Phase S: systems

**S1. Railways.** Track from `RAIL` and `BRANCH` fitted to the ground with railway grades (far gentler than
roads), cuttings, embankments, viaducts and tunnels; stations in their own frame at every town on a line (the
`mlFrame` layouts turn to any angle); level crossings where a line meets a road at grade (bridges for expressways
and main lines). Then the trains: legs along the new track, timetables fitted (`trStagger`; its results are
cached in `TR_TIMES`), boards, tickets, riding. Mountain and steam lines get their own trains later.
*Done when:* you can buy a ticket in Ashby and ride to Kingsford; the every-second sweep finds no two trains
touching.

*S1 in parts (2026-12-17, the owner: "let's start on the railways"):* 1 the track, 2 the stations (platforms, Ashby's
station, Kingsford Central's platforms and the hall's inside), 3 the trains and their timetable (and the level crossings'
barriers), 4 tickets and riding. Each playable and committed.

*Part 1 done 2026-12-17: the track* (js/nwrail.js). The pilot's line, Ashby to Kingsford Central (the plan's `RAIL` main
line north past Ashby to Kingsford East Junction, then on into Central; 4.4 km, ending 420 m beyond each station in
buffer stops for now).
- **A railway is a road of class `rail`** (js/nwroads.js does the rest): a height held to 2% and smoothed over about
  600 m, the ground levelled to it (cuttings up to 6.3 m, banks up to 5.9 m, nine retaining walls), bridges where it's
  high or over water (two stone-arch viaducts: 186 m over a dip south of Kingsford, and 682 m and 21 m high over
  Kingsford's river valley), tunnels where the hill stands over it (none on this line). It is kept in its own list
  (`NRD.rails`), so traffic, walkers, signs, towns and the city don't take it for a road, but it is in the same grid, so
  plots, trees, grass and fields keep off it and you can walk along it.
- **Level at stations:** each station's stretch (220 m of platform and 40 m either side) is held level (pins): Ashby's
  in a shallow cutting below the town, Kingsford Central's beside its hall.
- **Crossings** (`nrlCross`, from every road's height): a main road or the expressway's roads bridge the line (three:
  near Ashby, at a 15 degree slant south of Kingsford, the Kingsford junction's road); in Kingsford the main roads cross
  it at a level crossing where they meet it at its height (the ring road: its asphalt flush with the rails, concrete
  panels, the fences open) or pass under its viaduct (a radial, the riverside roads). **Side streets never cross a
  railway:** the city job treats the line as a barrier for its streets, as it does the expressway, and Ashby's streets
  now keep clear of the track as built (not the plan's straight pieces), so it has 28 streets instead of 32.
- **Drawn** by the tiles: the cess, ballast, concrete sleepers every metre, two tracks 3.8 m apart, a post-and-wire
  fence each side (solid; open at crossings and stations), buffer stops; on a viaduct the ballast on the deck between
  parapets; in a tunnel slab track. The maps draw it as a dark line with white dashes, stations as squares.
- **Checked:** `nrlCheck()` (length, tightest curve 211 m into Central's approach, steepest 1.96%, bridges, stations,
  crossings, and the ground under the bed: it stays under the ballast's foot except at the cess's edge beside the level
  crossing, 11 cm); traffic over the level crossing for three minutes (within 0.39 m of the surface); pictures along the
  line, of the viaducts, the crossings, the big map; Ashby's ground (9 mm at worst, was 35); the old world; the build.
  The track adds about 0.13 s to the boot step.
- **Not yet:** platforms and station buildings (part 2), trains (part 3), the line beyond Ashby to the strait and
  Pocket Island, the branches, the line from the junction on to Fernley.

*Part 2 done 2026-12-17: the stations* (js/nwrail.js platforms, js/nwstation.js the rest). The owner: "the old world had
pretty basic stations for the towns... the buildings should have some level of amenities, including ticket counters".
- **Platforms** follow the track: a side platform along each track from 3.5 m out (the old world's 1.6 m from a track's
  middle), 0.8 m over the rails, 190 m long at a town, 220 m in a city: paving laid along the platform, a white coping, a
  yellow line, railings along the back (open onto the station building or the concourse) and across the ends; benches you
  sit on, lamps, bins and name boards along them. A town's platforms have canopies (iron columns, a saw-tooth valance,
  lanterns); Kingsford Central has a **train shed**, an arched iron and glass roof 150 m long over both platforms.
- **A footbridge** at every station: covered and glazed, 5 m over the platforms, stairs down to each, numbered platforms.
- **Ashby's station building** on the town's side, at the platforms' level (its forecourt raised where the line is on a
  bank): a red-brick booking hall two floors high with a slate roof, stone dressings, the name and a clock over a glazed
  canopy; inside, **two ticket windows with clerks** behind glass in the ticket office, ticket machines, a departures
  board and a clock over the doors to the platform, benches, a newsagent's stand, the toilets; a **café** in one wing
  (counter, coffee machine, cakes, menu, someone serving, tables and chairs you sit at, customers). Out front: paving,
  parking bays with cars, a taxi rank, bike stands, benches, trees, lamps, a post box, the station's sign.
- **Kingsford Central's hall is now walk-in:** its floor is at the street's level, 4.1 m under the platforms, so a grand
  staircase with brass handrails climbs from the hall to a doorway onto a concourse beside platform 1. In the hall: a
  **ticket office with four windows** and clerks (a queue's rope in front), ticket machines, an information desk, kiosks
  (a bakery, a café with tables, a newsagent's), the toilets, departures and arrivals boards over the stairs, a clock
  hanging in the middle, benches, a coffered ceiling with great lamps, people.
- **How:** walkable floors and rooms are frames (`NST.fl`: `nstFloor` in nwGround; a space, so no rain falls inside and
  the camera stays under ceilings); insides are on a new indoor mesh in the town tiles (`k.I`, lit evenly, no shadows)
  with real glass (`k.GL`); grass and trees keep off the stations (`nstKeep`).
- **Checked:** walking up the stairs, over the footbridge and down to the other platform; from the platform through the
  hall out to the forecourt (walls and stair sides hold); pictures inside and out, by day and night; the old world; the
  build.
- **Not yet:** the ticket windows and machines sell tickets in part 4; no lift;
  nobody walks in the stations yet.

*Part 3 done 2026-12-18: the trains* (js/nwtrains.js).
- **The service:** Ashby to Kingsford Central and back, two trains (the old world's red and cream carriages, six cars,
  125 m), a train every 3.5 minutes each way (210 s of the game's clock, so the boards read 3 h 30 apart). A trip is
  3.96 km in 160 s, up to 144 km/h out in the country, 79 km/h near the stations, slower on curves and over the
  crossovers; each train stands 50 s at each end. Where a train is comes only from the clock, so they keep time when
  you hold T or sleep.
- **Turning back:** just outside each end station's platforms a **crossover** (js/nwrail.js: `E.xo`, two more rails on an
  S-curve between the tracks, 80 m long); a train coming in crosses from the track on its right to the other one, stops
  with its middle at the station, and leaves on its right again. The cab lights swap ends (white in front, red behind).
- **Level crossings:** the lights on each post flash from 16 s before a train gets there until it's past, the barriers come
  down 5 s later and go up after; posts with crossbucks and light boards at each kerb, the barrier on traffic's right
  (Kingsford's ring road). Traffic stops at the line while the lights are on (`ntrPathX` in js/nwtraffic.js).
- **Live boards:** Ashby's departures board and Kingsford Central's departures and arrivals boards show the next trains
  (time, where to or from, platform, ON TIME, BOARDING while one stands there, ARRIVED).
- **Solid:** the cars push you and cars away (`ntrBoxes` in `gatherBoxes`).
- **Checked:** `ntrSweep()`: every second over two whole cycles, no two trains touching (closest 0.68 m, passing on the
  two tracks); a traffic simulation at the level crossing (1,000 s of game time with trains): no car ever on the
  crossing while a train was there, queues at the barriers, no car held up by the crossing for long; pictures of trains
  at both stations, over the river viaduct, at the crossing by day and night, the boards. Draw calls with a train in view: 282 on
  Kingsford Central's platform, 212 on Ashby's (a train is 12 while you can see it). The old world and the build.
- **Not yet:** trains make no sound (nor did the old world's); next-train displays on the platforms.

*Part 4 done 2026-12-18: tickets and riding* (js/nwtrains.js). **S1 is done:** you can buy a ticket in Ashby and ride to
Kingsford Central.
- **Tickets:** E at a ticket window (Ashby's two, Kingsford Central's four) or a ticket machine (`NST.tix`: where you stand,
  registered by js/nwstation.js) opens "Where to?": every other station on the line, the next train there and its
  platform, the fare ($2 and $1 a km: $6.00 Ashby to Kingsford Central), paid from your purse (`shopBuy`).
- **Boarding:** E beside a middle car of a train standing at your platform; the guard checks your ticket (a train that
  calls where it's for). You sit in the seat nearest the door you came in by, on the platform's side, among a few
  passengers (the old world's carriage inside); V looks from outside, circling the train; the HUD says where you are or
  where you're going and when. The middle cars always face one way, so your seat doesn't swing round when the train
  turns back.
- **Getting off:** E while it stands at a station puts you on the platform beside your car; at the station your ticket is
  for, a reminder, and the ticket is used up there.
- **Checked:** the whole journey in a test: the ticket window in Ashby ($60 to $54), the card, boarding at platform 1, the
  ride (and E on the move refused), getting off at Kingsford Central onto the platform at its level, the ticket used up;
  Kingsford Central's windows and machines; pictures; the old world; the build. Found and fixed: after a jump in time
  (holding T, sleeping) the train you're on was too far from the camera to be moved.

**S2. Buses, coaches, taxis.** Lines as routes over the network; stops and shelters by region (the town
shelter exists); depots as sites in their own frame; coaches town to town; taxis in cities.

**S3. Ferries and ports.** Ferry routes from the plan, terminals as sites; car ferries you drive onto (new);
the Sunset Cay ferry re-pointed at Port Amber and Pocket City; boats everywhere (`seaHere` for the whole world).

**S4. Airports and flights.** The regional airport template at each jet airport, the big airport's plan for
Pocket City, airstrips for small planes; `ROUTES` from the plan's `FLY` and `HOP`; flight heights that clear the
mountains (today's cruise is 320 m; the Silverhorn is 1,700 m), approach paths checked against the height array.

**S5. Pocket City's underground metro.** Tunnels and stations as spaces under the streets, the existing metro
trains and timetables on them.

**S6. Cable cars and the rack railway** (Silverhorn), the cableway on Mount Cinder.

### Phase I: island by island

After the pilot, finish Greenholm, then each island in the agreed order. For each: its trunk roads and railways,
every town, both cities, its landmarks, its scenery, its transport, then a pass for its own look. What is special
to each:

- **Greenholm:** fjord coasts, the fells and moors, the Meres, hedged fields; Kingsford (brick, sandstone, slate;
  castle; market) and Linden (pastel, gardens, a university on a winding river); a steam branch line; the rainiest
  weather.
- **Silverhorn:** everything on slopes. Highvale in its bowl by Lake Aurel, Northaven on its bay; the gorge
  expressway and railway with tunnels; hairpin passes; the corniche and cliff railway with cliff villages; fjord
  villages reached by tunnel or boat; a dam; skiing at Whitecombe; snow, avalanche sheds, chalets.
- **Pocket Island:** the metropolis. Pocket Sound's shores, docks and container port, the towers peninsula, the
  ring and cross-city expressways, the Harbour Bridge and tunnel, suburbs in great numbers, the metro, the main
  airport, commuter and seaside towns; Goldcrest Island; Apex Island's circuit. This is the largest single piece
  of work: plan it in districts.
- **Amber Island:** the volcano with its crater lake, lava coast, the red canyon, salt flat, dunes, mesas, cloud
  forest; Port Amber (old, warm, courtyards) and Zenith (neon, a strip, motels); the desert expressway and the
  old road; heat haze, dust, starry nights.
- **Small groups:** each a short job once its nearest big island exists (Anchor Isles with the ferries; The
  Skerries; Saffron Isles; Ember Isles; Halo Atoll with its reef; Apex Island).

### Phase X: retiring the old world

When the owner says the new world has enough: make new mode the default, move the start and home, delete the
grid world's modules and their boot steps, remove the mode flag, rewrite CLAUDE.md's world sections for the new
world (it is long; most of "World layout and conventions" describes what will be deleted), and keep old saves
loading (ignore what no longer exists).

### Phase V: making it look real

Section 7. V1 to V3 are part of the phases above (they are foundations); the rest come once an island stands.

### Phase M: scenery, underwater, mysteries

**The Silverhorn's northern lake (lake 1, `NWK_CLIFFS` in js/nwwater.js), kept for this phase on the owner's wish
(2026-12-14):** a sheer rock face along its south end, about 170 to 260 m high, a 10 m strip of shingle at its foot, the
lake plunging 48 m deep below it. The owner wants it for its air of mystery, for a rich underwater world to explore (the
deep water under the face), and for rock climbing as an activity later (the face can't be climbed yet: on foot it's
steeper than `FOOT_DROP`, so you fall off it cleanly). Keep it, its shingle and its deep water free of other building.

The plan's `VIEWS`, `DIVES` and `MYST`. Viewpoints are small sites (a lay-by, a railing, a bench, binoculars).
Each sea's underwater world is built like the Sunset reef (js/v2sea.js): its own plants, animals, light and
things to find. Mysteries wait for the story; keep their sites free of other building. Things players are meant
to discover are not described in help text or replies (CLAUDE.md's rule for the castle's finds).

## 7. Making it look real: what the new world needs

In order of how much they matter.

| | What | Why it matters here |
|---|---|---|
| V1 | **Seeing far** (step L2): far terrain, haze that thickens with distance and thins with height, far cities as lit shapes, city glow on the horizon at night | A mountain island is nothing if it vanishes at 1 km |
| V2 | **Ground that isn't one colour on a slope:** rock, scree, snow, sand and lava chosen by slope, height and biome, with detail that doesn't stretch on cliffs (project it from three sides on steep faces) | Cliffs, fjord walls and the volcano are mostly steep faces; today's surface detail assumes flat ground |
| V3 | **Forests:** trees as instances with a far form, and the far terrain tinted as canopy where forest is | Today each tile bakes a few dozen trees; a real forest needs thousands in view |
| V4 | **Water with levels and flow:** lakes that mirror, rivers that move downhill, waterfalls, surf by coast type, dark deep fjord water | The old rivers are the sea's own flat plane |
| V5 | **Regional building styles:** new wall styles and roofs (chalet eaves, hipped and tiled roofs, flat roofs with parapets, shutters, courtyards, clapboard) | "Each part must have a distinct taste". The wall-picture atlas has five spare tiles of sixteen: enlarge it (a second atlas or more rows) before the third island |
| V6 | **Buildings and roads that sit on slopes:** plinths, retaining walls, steps, cuttings, crash barriers, avalanche sheds | Flat-ground kits on a hillside look pasted on |
| V7 | **Shadows and light at landscape scale:** a far shadow term so valleys lie in shade morning and evening, cloud shadows drifting over hills (exists), softer ambient light in deep valleys and streets | Depth in mountain views comes from light and shade |
| V8 | **Weather by region:** snow falling and lying on Silverhorn, sea fog in the fjords, cloud below the peaks, dust and heat shimmer on Amber, drizzle on Greenholm; wet, snowy and dusty road surfaces | The same rain everywhere makes the islands one place |
| V9 | **Life:** birds, grazing animals, fishing boats, ferries and ships on every sea, planes overhead, people dressed for the climate, sound by biome (wind, surf, insects, bells of grazing herds) | Stillness reads as empty |
| V10 | **Night:** towns and cities seen across the water as clusters of light, lighthouses on every cape, the aurora on Silverhorn and The Skerries, a dense starry sky in the desert | Half the game's hours are dusk and night |
| V11 | **Road and rail detail:** direction signs with real names, painted arrows, toll plazas, stations with their own look per island, signals | Real journeys are read from signs |

Each expensive one gets a setting or follows an existing one, with a value in every preset.

## 8. Order, and why

0. **The pilot on Sunset Cay** (T): the mountain, the forest and the trail, on an island that already works.
1. **Groundwork and land for the whole world** (G, L): cheap to do for all four islands at once, and it lets the
   owner fly round the real shapes early and change the map while changes are still cheap.
2. **Pilot on Greenholm's south** (R1 to R4, P1 to P4, S1): one town, one city, a road, an expressway, a railway.
   Greenholm first because its ground is gentle and its towns are the kit already built.
3. **Rest of Greenholm**, then **Silverhorn** (forces slopes, tunnels and bridges to be right), then **Pocket
   Island** (the biggest; by then every system exists), then **Amber Island**; small groups as their neighbours
   finish.
4. **Retire the old world** when the owner is ready.

This order is a recommendation: the owner decides.

## 9. Checking the work

All of CLAUDE.md's "Checking your work" applies (headless Chrome with the listed flags, screenshots only in
`screenshots/`, `pocketCity.ready`, console errors, the two comment greps, `npm run check`, `npm run build`).
Add as you go:

- **Plan checks**, run at boot in new mode and printed once: every place on land, every road and railway within
  its grade and bend limits and out of the sea except on bridges, every river downhill, every expressway with a
  free road between the same places, every town either on a railway or listed as remote.
- **Fast simulations** for anything that moves (traffic, walkers, trains): steps of 0.1 s in a loop inside
  `page.evaluate`, a few hundred steps per call, asserting nothing stuck, overlapping or off its path.
- **Fixed screenshot sets** per island (a dozen named viewpoints by day, dusk, night, rain), retaken after any
  change to terrain, light or materials and compared by eye.
- **Budgets** printed with one console command: draw calls, triangles in view, tile build times (worst and
  mean), layout time for the last region, boot steps.
- The map page stays true: if the game's plan changes, the map shows it.

## 10. Hard problems, flagged early

- **Pocket City's size.** 48 km² of twisting streets is about four times today's city. It only works if streets,
  plots and buildings are made by region as you approach and thrown away behind you, and if the grower is fast
  and always gives the same result. Prove both on Kingsford (9 km²) first.
- **Steep ground with a 5 m grid.** Cliffs, fjord walls and the crater need finer ground or their own geometry,
  and walking, driving and the camera need slope rules.
- **Roads that must look engineered.** Fitting a road to mountains automatically (where to bridge, tunnel, cut)
  is the difference between a toy and a world; expect to hand-tune the map's lines on Silverhorn.
- **One traffic system.** The grid traffic and the cay traffic are separate today, and much else (buses, taxis,
  crashes rejoining a lane, departures from parked cars) hangs off the grid one. Budget time to carry those
  behaviours over.
- **The far view and the fog.** Much of the game's look (night, rain, fog, the skyline, reflections) was tuned
  for about a kilometre of sight. Retune with before and after screenshots at every time of day.
- **Wall styles.** Five spare atlas tiles will not cover four islands and seven small groups.
- **File size and file://.** `npm run build` must stay one script that opens from a file: no fetching data files
  at run time unless they are bundled.

## 11. Status

| Step | State | Date | Commit | Notes |
|---|---|---|---|---|
| The map, draft 2 | done | 2026-12-13 | e0be39a | Being refined with the owner |
| T1 cars on slopes | done | 2026-12-13 | | Tilt and follow island ground; camera above it |
| T2 the mountain as ground | done | 2026-12-14 | | Lone Peak (js/v2mount.js): shape, rock by slope, fine tiles, rules on foot, cars stopped by cliffs, far view, maps; 24-bit depth |
| T3 the forest | done | 2026-12-14 | 493cfa4 | Jungle round Lone Peak (js/v2forest.js): 9 kinds as instances with a far form, canopy light, sounds, trunks solid, maps; Medium 93 calls, 241k triangles |
| T4 the trail | done | 2026-12-14 | 23e54ff | Lone Peak trail (js/v2trail.js): car park, 1 km path cut as a shelf, steps, footbridge, benches, summit, hikers, maps; walked up and down |
| T5 the view from the top | done | 2026-12-14 | | Islands from afar (js/v2far.js): sun-lit far view, far trees, roads, buildings with lit windows; fog meets the far haze |
| G1 share the plan | done | 2026-12-14 | 7c4837e | js/nwdata.js (global `NW`, the map page loads it by script tag), js/nwplan.js (`nwWorld`, `nwMap`, `nwPlaces`, `nwCities()`); map page pixel-identical; check-imports allows bare side-effect imports |
| G2 the new-world mode | done | 2026-12-14 | | `?world=new`; old places off, old boot steps and updates skipped; boot ~3 s against ~9.5 s; boats sail anywhere at sea and across the seams; 40 old blocks fingerprinted identical before and after |
| G3 the world arrays | done | 2026-12-14 | | js/nwrelief.js (the map's relief, shared), js/nwworld.js (`NWW`, `nwDist`, `nwHeight`, `nwAt`...); map page pixel-identical; 64 MB; coast distance exact within 180 m; boot step 3.9–5.8 s on a loaded machine (G5) |
| G4 regions | done | 2026-12-14 | | `NW.LOOKS`, `NW.BIOMES` (js/nwdata.js); js/nwregion.js: 2 km regions, `nwPlace`, `nwBadge` (HUD), `nwPath()`; a region 0.14 ms, `nwPlace` about 45 us |
| G5 boot time | done | 2026-12-14 | | IndexedDB keyed by a fingerprint of the plan and its code (`nwHash`); second start: the land in 0.3 s, boot 3.0 s (before G3: 3.2 s); first start +0.4 s to store it; also from file:// |
| L1 ground you can walk on | done | 2026-12-14 | | js/nwland.js: new islands' tiles from the land arrays (5 m ground, shore and sea floor from the coast line, rock by slope, map colours), walking, driving, swimming, boats aground, minimap; 512 triangles a tile, about 2 ms |
| L2 the far view | done | 2026-12-14 | | js/nwfar.js: the whole world's land in four levels of patches round you, coast by distance, the far sea, haze by distance (26 km clear) tied to the fog; Amber's volcano from Lone Peak, the Silverhorn from the strait; +5 draw calls |
| L3 lakes and rivers | done | 2026-12-14 | | js/nwwater.js: lake levels from their beds and inflows, rivers downhill from source to mouth (checked, none uphill) in channels, valleys and gorges with pools and falls; water mesh with the sea's look; lakes mirror the far land; swimming |
| L4 plants and ground by biome | done | 2026-12-14 | | js/nwplants.js: trees and undergrowth by landscape and island, near models and far shapes out to 1 km; js/grass.js: grass by landscape and by crop; js/nwfarm.js: farmland as fields (crops by island) with hedges, dry-stone walls or fences, vine rows, hedgerow trees |
| L5 maps and getting about | done | 2026-12-14 | | js/nwmap.js: the big map names islands, seas, cities, towns, villages, peaks, lakes, rivers and viewpoints by zoom and draws the lakes and rivers as built; the minimap shows the whole map under the loaded tiles; pocketCity.place(name) / places(part) jump to any named place (behind the fade); pocketCity.fly() a debug fly-over |
| R1 trunk roads at scale | done | 2026-12-14 | | js/nwroads.js: the pilot's main road (bridge landing, Ashby, Kingsford's edge, 5 km; one new line in `MAIN`) fitted to the ground: 8% grade, 400 m tightest bend, cuttings and embankments up to 3 m, retaining walls where deeper; drivable end to end; maps |
| R2 bridges, viaducts, tunnels | done | 2026-12-15 | | Bridges and viaducts: girder, stone arch, suspension; the Great Strait Bridge (5.2 km, main span 1,100 m, 62 m clear) drivable from Pocket Island to Kingsford; a ship passing under. Tunnels: the Silverhorn's from Whitecombe, 2.5 km, out onto a ledge on the fjord's wall; portals, lit tube, walking and driving inside |
| R3 expressways | done | 2026-12-15 | | Greenholm's expressway, 11.5 km from Pocket Island over the Great Strait Bridge's upper deck (9.5 m over the free road's) to near Kingsford: dual carriageway, central barrier; diamond junctions at Ashby (over) and Kingsford (under); toll plazas ($4, two-wheelers refused); signs |
| R4 traffic | done | 2026-12-15 | | js/nwtraffic.js: one traffic system for the new roads: lanes, junctions with give-way, U-turns at dead ends, tolls, joining into gaps, overtaking lanes, exits; island car mix, no bikes on the expressway; crash recovery; 10-min simulations at Kingsford and Ashby clean; 0.3 ms a frame with 30 cars |
| R5 the roadside | done | 2026-12-15 | | js/nwroadside.js: direction and distance signs with real places and road distances, speed limits (traffic keeps to them), crash barriers, marker posts, lamps by road and place, power lines; lay-bys at viewpoints (the first, Strait View, added to the plan) |
| P1 a town: Ashby | done | 2026-12-15 | | js/nwtown.js, js/nwfolk.js: Ashby's streets grown off the high street (35 streets, 4.9 km), pavements, corners, turning circles, lanterns, traffic; ~370 plots of homes and old shop-houses (insides) in frames of their own, ground levelled under them; the green and town hall; bunting; people walking, shopping and crossing, traffic stopping for them |
| P2 building on slopes | done | 2026-12-15 | | js/nwtown.js, js/townkit.js: plots of homes on a slope stepped a house at a time on platforms with retaining walls, steps up from the pavement at each gate, terraces whose roofs step down the hill; floors you walk on, walkers home by the gate |
| P3 the street grower | done | 2026-12-15 | | js/nwstreets.js, js/nwcity.js: the street grower, shared by the map page and the game; Kingsford's plan on the map page; the game grows it when you come near (about 760 roads, crossroads as paired T-junctions, bridges over the valleys), no traffic on it yet |
| P4 a city: Kingsford | done (+ review 2026-12-17; city feel: done) | 2026-12-16 | | js/nwcityb.js: buildings by district; js/nwsignals.js: traffic on the city's streets, lights at the 25 junctions where main roads meet |
| S1 railways | done (the track, the stations, the trains, tickets and riding) | 2026-12-17 | | js/nwrail.js: the pilot's line Ashby - Kingsford Central as a road class: grades, cuttings, viaducts, level crossings and road bridges, fences, maps |

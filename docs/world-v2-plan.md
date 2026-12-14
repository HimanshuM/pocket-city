# World v2 plan: a world without the grid

Agreed with the owner on 2026-12-09. Work happens on the `world-v2` branch. Each step keeps the game playable and is
committed on its own.

## The idea

The current world is built on an 80 m grid: a road runs along every block edge, every block is one streaming
chunk, the roads are painted on one flat sheet at ground level, and buildings are entered through a fade into a
separate room. That makes it hard to have:

- curved streets, winding country roads, roundabouts, and lanes that join the main roads and carry traffic;
- coastlines at any angle;
- shops, restaurants and other buildings you simply walk into, with lifts to any floor;
- an underground (metro tunnels and stations, road tunnels) and an underwater world, reached without a fade;
- everyday things to use: phones, computers, newspapers, people to talk to.

So the world gets new foundations. They're built on **Sunset Cay**, a small island east of Pocket Island, beside
the old world, which keeps working untouched. Once the new system can do everything the old one does, Pocket Island moves over to
it piece by piece, and the old grid code is deleted as each part goes.

**Sunset Cay stays small** (about 2.4 km across): a finished resort island, not a test patch. It holds what fits a
small place: curved streets, a roundabout and a coast road with traffic, a harbour town with walk-in shops, cafés and
restaurants, a resort hotel with a lift, a road tunnel through its hill, a reef offshore. The big-city parts (an
underground metro with several stations, highways, towers) are built when Pocket City moves over, or on a bigger
island later.

## How the two systems live together

Sunset Cay isn't in `ISLANDS`, so every old system sees only sea there and leaves it alone: no grid streets,
coast road, traffic, people or painted roads. A few **switch points** hand its tiles to the new code
(`v2Tile(cx, cz)` in `js/v2.js`). So far:

| Where | Old | New |
|---|---|---|
| Building a tile (`makeChunk`, js/world.js) | block generators | `v2Chunk` |
| Ground height (`groundY`, js/world.js) | lots, roads, hills | `v2Ground` |
| The big map (`drawBigBase`, js/worldmap.js) | island rectangles | `v2OnMap` (the outline) |
| The minimap (js/hud.js) | blocks and streets | `v2OnMini` |
| The HUD badge (js/hud.js) | `islandAt` | `v2Island` |
| Tiles kept built beyond the streaming radius (`updateStreaming`, js/world.js) | none | `v2Keep` (the mountain's rock) |
| The far view's reach (`updateFarTerrain`, js/terrain.js) | `TER_FAR` rings | `V2_FAR`, and `V2_TALL` further still |

New switch points are added only when a step needs one, and each is listed here. Anything that isn't about the grid
is shared as it is: rendering, sky, weather, clouds, wind, night lights, reflections, cars and driving, crashes and
damage, people's bodies and animation, sound, HUD, settings, saving, the building kit (`GB`, facades, trees, lamps,
benches, street clutter).

**Linking the islands:** the hand-over already exists. A highway starts at a grid junction and becomes a curved
road (a link). A bridge or causeway from Pocket Island works the same way: a grid street ends in a curved road on
the cay's network, and traffic drives across. Ferries and planes can call there too.

## Foundations

1. **Tiles, not blocks.** Streaming keeps the 80 m squares, but on Sunset Cay they're only for loading. Nothing
   follows their edges: roads, buildings and coastlines cross them freely, and each tile draws its share of whatever
   reaches into it.
2. **Coast as an outline.** The island's shape is a smooth loop of points (`V2_CP`) at any angle. The ground slopes
   under the sea along it, and the shared sea plane shows the shoreline wherever the ground dips below sea level.
3. **Terrain you can cut.** The ground is a mesh per tile (`v2Chunk`), not the flat painted sheet. Later steps cut
   holes in it for tunnel mouths, station entrances and ramps.
4. **A road network.** Points (junctions) joined by curved roads of any width and number of lanes, with junction
   areas built where they meet: crossroads, T-junctions, roundabouts, slip roads. Roads are real surfaces. Traffic
   drives every road, generalising the highways' links (`linkPt`, lanes, lane changes, slip roads).
5. **Plots of any shape.** City blocks are whatever shapes the roads leave. Buildings are fitted along each plot's
   street frontage, so they face curved streets properly.
6. **Spaces.** Every spot knows what kind of place it is (outdoors, indoors, underground, underwater) and which
   floor it's on. Rain, sun, fog, sound, the camera and the night lights ask the space instead of assuming outdoors.
   Ground height finds the floor you're on, not just the highest surface.
7. **Insides built in place.** A building's insides exist in the world, built only when you're close (about 50 m)
   and only the floors near you. Doors are real openings, so there's no fade.
8. **Things to use.** One list of interactable things with a common E prompt and on-screen panels: phones,
   computers, papers, shop counters, people to talk to.

## Rules

- **Performance is a feature.** Stay under about 500 draw calls. A tile is still a few merged meshes. Insides,
  floors and underground spaces are built only near you and hidden when you can't see them. Every new expensive
  effect gets a setting. Check draw calls (`renderer.info.render.calls`) and boot time at every step.
- **Determinism.** A tile always rebuilds the same way: use a seeded random generator or `posRand`, never
  `Math.random`.
- **Every step is playable.** The old world must still load and run, and its screenshots shouldn't change.
- **Don't spread the grid into new code.** New code must not use `CH`, `LOT` or the grid-street functions for
  layout. Tile size is only for streaming.

## Steps

0. **The island** (done, 2026-12-09): `js/v2.js`. Sunset Cay, a 2.4 km island about 4.5 km east of Pocket Island,
   with a curved coastline, beaches sloping under the sea, downs and woods; the five switch points above;
   `pocketCity.sunsetCay()` jumps there.
1. **Finish the basics:** the island visible from afar (the distant skyline and far hills), a limit on walking out
   to sea, better sand colours, no tile lines on the minimap.
2. **Road network, drawn and drivable** (done, 2026-12-09, `js/v2roads.js`): nodes and curved roads, a coast road
   round the island, the jetty road, a hill road with a crossroads, two lanes to the coast road, a roundabout by the
   jetty; ground levelled under the roads; markings, lamps, the maps; a car hire lot by the jetty. You get there by the ferry from East
   Point and drive a hired car.
3. **Traffic on the network** (done, 2026-12-09, `js/v2traffic.js`): cars choosing their way at every junction,
   giving way (minor roads, the coast road's T-junctions, the roundabout), following each other, slowing for bends,
   a turning circle at the jetty. Not yet: traffic lights (the cay has no busy junction that needs them), lane
   changes (one lane each way), recovering into the network after a crash.
4. **Plots and buildings** (done for the harbour town, 2026-12-09: `js/v2town.js`, `js/v2folk.js`; pavements, buildings, zebra crossings, people): blocks of any shape between the roads, houses, shops and towers along curved streets.
   Pavements, pedestrians walking them, and crossings.
5. **Walk-in shops and restaurants** (first pass done, 2026-12-09, `js/v2shops.js`: every shop in the harbour town; built with its tile and drawn only near, people only near; a purse and a bag; not yet: doors that open, upstairs, restaurants serving you at a table): insides built in place, real doorways, staff and customers, things to buy.
   The first of the "things to use".
6. **Floors and lifts** (first pass done, 2026-12-09: the Sunset Cay Hotel, `js/v2hotel.js`: six floors and a roof, stairs, a glass lift you ride, only the floors near you drawn; not yet: the general space system for every building, lifts down to the underground): the space system, stairs, multi-storey buildings, walk-in lifts that ride between floors
   (the arrival floor is built during the ride), glass lifts.
7. **Underground** (first pass done, 2026-12-09: Sunset Ridge and the Ridge Tunnel, `js/v2tunnel.js`: holes in the ground at its mouths, a lit tube with its own baked light, no rain or sun inside, the camera kept under its roof; not yet: underground spaces you walk into from a building, lifts down to them, sound inside): holes in the terrain, underground spaces (no rain or sun, their own light), a road tunnel
   through the cay's hill. The underground metro (stations with lifts and stairs, tunnels, trains) comes with
   Pocket City in step 10.
8. **Underwater** (first pass done, 2026-12-09: `js/v2sea.js`: swimming and diving round Sunset Cay with air, the underwater look, the reef off the hotel's cove with fish, pearls to find and a wreck with a chest; not yet: seeing into the water from above, light patterns on the sea floor, sound under water, swimming round the old islands): diving, underwater light and fog, the cay's reef and the sea floor, things to find there.
9. **Everyday things** (first pass done, 2026-12-09: `js/v2things.js`: one list of things to use with an E prompt and a panel; newspapers (The Cay Gazette, written from what's going on), the hotel's guest computer, signs to read, a phone on P, and talking to people in the town; shop and hotel staff to talk to (buying from them, a hotel room for the night, drinks at the bars), customers and guests; not yet: computers elsewhere, phone calls): a phone, computers, newspapers and signs to read, conversations with people.
   **Also done** (2026-12-09): under the hotel a car park and a cinema (`js/v2hotelb.js`, the lift and stairs go down to them; floors below sea level: dry areas, no sea drawn underground); upstairs in every town shop's building and a few cellars (`js/v2upstairs.js`, built only for the building you're in); a sea cliff on the north coast with castle ruins on it and underground passages to the shore (`js/v2castle.js`).
10. **Moving Pocket Island over:** one system at a time (streets, highways, rivers, railways, metro (and the
    underground metro), landmarks, airports), deleting the old grid code as each part moves. The other islands follow.

Before each step, the details are agreed with the owner.

## The Sunset Islands (agreed 2026-12-10)

Sunset Cay grows into a cluster of four islands joined by bridges, a proving ground for what Pocket Island will need
(several islands as data, bridges on the road network, plots of any shape, traffic lights, taxis, buildings with
floors as a kit) before step 10:

- **Sunset Cay**, the hub: the ferry still comes here; a bigger town with more streets and junctions, a modest amount
  of traffic with traffic lights at the busiest junctions, tourists and taxis; the hotel, castle and lighthouse; a
  **hiking trail through thick jungle** (there's no jungle anywhere in the world yet: it needs its own dense
  undergrowth, tall trees, vines and ferns, kept within the draw-call budget).
- **Coral Key** (small, close by over a short bridge): gated estates of different sizes and styles, like Goldcrest.
- **Azure Isle**: a few upscale resorts (beaches, pools, villas, a restaurant each) and a helipad.
- **Wildwood Island** (the biggest): a large wildlife park on the scale of the film's park (no dinosaurs, our own look):
  a visitor centre and gates, big paddocks and enclosures, animals that move, a safari ride round it, paths and
  viewpoints.

Steps: 1. groundwork: islands as data (`V2_ISLES`), lookups by grid square (done, 2026-12-10); 2. the three new
islands as land (done, 2026-12-10: seen from afar too); 3. the bridges, drivable, with traffic (done, 2026-12-10); 4. the bigger town, traffic lights, taxis (done, 2026-12-10); 5. Coral Key's
estates (first pass done, 2026-12-10, `js/v2coral.js`: the gate, Coral Drive round the island, 75 estates in three sizes and four styles; residents walking the verges and their gardens; your house to walk into, where you sleep and save); 6. Azure Isle's resorts and helipad (first pass done, 2026-12-10, `js/v2azure.js`: a crossroads at the bridge's end, three resorts (main building, pool, pool bar, villas, a restaurant you can eat at, their own beach) and a helipad with a helicopter to fly; then walk-in villas and lobbies, and guests who move about; a golf-cart shuttle between the resorts you can ride, `js/v2cart.js`); 7. Wildwood Island's park (several steps; the arrival done, 2026-12-11, `js/v2wild.js`: the bridge's road to a car park, the Wildwood Lodge with tickets, a café and a gift shop, a plaza, the main gates in a stockade with turnstiles you pass with a day ticket, visitors coming and going; then the park's inside (2026-12-11): a stockade round it, four paddocks (the savanna, elephants, lions, rhinos) with water holes and animals that graze, walk, drink and run, a path through the middle with a lookout at each; then the safari ride (2026-12-11, `js/v2safari.js`): open-top trucks on a dirt track from Safari Station through every paddock, gates that slide open for them, viewing stops; next more paths and viewpoints, an aviary, keepers and feeding times); 8. the jungle and the hiking
trail.

## The new world (draft map, 2026-12-13)

The owner decided on 2026-12-13 to build four fresh, large, irregular islands and then throw the old block-grid
world away (Pocket Island and Amber Island; nothing on them needs saving as a place). The Sunset Islands stay as
built, and more small island groups go in the seas between. The world still wraps at its edges.

**The map is `docs/world-map.html`** (open http://localhost:8000/docs/world-map.html while `npm run dev` runs, or
the file itself). It is being refined with the owner before any building starts. All of it is data
at the top of the page's script (island outlines, ridges, lakes, rivers, land cover, cities, towns, roads, railways,
ferries, flights), in km on a 64 x 48 km world, so a change is an edit to those lists and a reload.

- **Silverhorn Island** (mountains and fjords): cities Highvale and Northaven.
- **Greenholm** (green, rainy; the town kit's home): cities Kingsford and Linden.
- **Pocket Island** (the metropolis round a natural harbour): cities Pocket City and Brightwater.
- **Amber Island** (dry, volcanic): cities Port Amber and Zenith.
- Small groups: the Sunset Islands (as built), Anchor Isles, The Skerries, Saffron Isles, Ember Isles, Halo Atoll,
  Apex Island.

**Rules the owner set (2026-12-13), now on the map as draft 2:**

- No scaling down: the islands and cities stay the size drawn (Pocket City about 48 km² built-up).
- Each island and its cities and towns are modelled on a different part of the real world (the page's table "What
  each place is modelled on": Silverhorn the Alps and Norway, Greenholm England, Ireland and the Highlands, Pocket
  Island the harbour cities of North America and Australia, Amber Island Spain, the Canaries and the American
  Southwest; each small group its own).
- City streets twist (no grids); each city has a few expressways inside it for crossing it fast.
- Expressways are toll roads and two-wheelers aren't let on; a free main road runs beside every one (the Great
  Strait Bridge has a free lower deck).
- Railways reach nearly every town: one system per island, a main line between its cities and branch lines; only
  the remotest places have none.
- Scenic roads, railways and viewpoints, a different underwater world in each sea, and places kept for a later
  story's mysteries are marked on the map (`SCENIC`, `VIEWS`, `DIVES`, `MYST`).

**The build plan is `docs/new-world-build.md`** (written 2026-12-13 as a handover: what is decided, what exists to
build on, the design, the steps with their checks, and a status table to keep up to date).

Not decided yet: the build order, each island's final shape and size, and where the Sunset Islands' present world
coordinates fall in the new world (the map places them between Amber Island and Pocket Island; keeping their
coordinates and laying the new world out round them avoids moving everything built there).

## Still to decide

- ~~Code tidy-up first?~~ Done on 2026-12-09: the code is ES modules run by Vite, with Three.js r128 from npm (see
  "Current tech" in CLAUDE.md).
- ~~The island's name~~: Sunset Cay, staying small (2026-12-09).
- ~~How the cay links to Pocket Island~~: a passenger ferry from East Point, four ferries, every 3 game hours each way (2026-12-09, `js/ferry.js`). A car ferry may come later.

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

So the world gets new foundations. They're built on **a new island** east of Pocket Island, beside the old world,
which keeps working untouched. Once the new system can do everything the old one does, Pocket Island moves over to
it piece by piece, and the old grid code is deleted as each part goes.

## How the two systems live together

The new island isn't in `ISLANDS`, so every old system sees only sea there and leaves it alone: no grid streets,
coast road, traffic, people or painted roads. A few **switch points** hand its tiles to the new code
(`v2Tile(cx, cz)` in `js/v2.js`). So far:

| Where | Old | New |
|---|---|---|
| Building a tile (`makeChunk`, js/world.js) | block generators | `v2Chunk` |
| Ground height (`groundY`, js/world.js) | lots, roads, hills | `v2Ground` |
| The big map (`drawBigBase`, js/worldmap.js) | island rectangles | `v2OnMap` (the outline) |
| The minimap (js/hud.js) | blocks and streets | `v2OnMini` |
| The HUD badge (js/hud.js) | `islandAt` | `v2Island` |

New switch points are added only when a step needs one, and each is listed here. Anything that isn't about the grid
is shared as it is: rendering, sky, weather, clouds, wind, night lights, reflections, cars and driving, crashes and
damage, people's bodies and animation, sound, HUD, settings, saving, the building kit (`GB`, facades, trees, lamps,
benches, street clutter).

**Linking the islands:** the hand-over already exists. A highway starts at a grid junction and becomes a curved
road (a link). A bridge or causeway from Pocket Island works the same way: a grid street ends in a curved road on
the new island's network, and traffic drives across. Ferries and planes can call there too.

## Foundations

1. **Tiles, not blocks.** Streaming keeps the 80 m squares, but on the new island they're only for loading. Nothing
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

0. **The test island** (done, 2026-12-09): `js/v2.js`. A 2.4 km island about 4.5 km east of Pocket Island with a
   curved coastline, beaches sloping under the sea, downs and woods; the five switch points above;
   `pocketCity.v2()` jumps there.
1. **Finish the basics:** the island visible from afar (the distant skyline and far hills), a limit on walking out
   to sea, better sand colours, no tile lines on the minimap.
2. **Road network, drawn and drivable:** the network as data, road and junction surfaces, markings, lamps, the
   maps, and driving on it. A causeway from Pocket Island's east coast, joined to a grid street.
3. **Traffic on the network:** cars choosing routes through any junction, giving way, traffic lights and
   roundabouts, lane changes; traffic crossing the causeway in both directions.
4. **Plots and buildings:** blocks of any shape between the roads, houses, shops and towers along curved streets.
   Pavements, pedestrians walking them, and crossings.
5. **Walk-in shops and restaurants:** insides built in place, real doorways, staff and customers, things to buy.
   The first of the "things to use".
6. **Floors and lifts:** the space system, stairs, multi-storey buildings, walk-in lifts that ride between floors
   (the arrival floor is built during the ride), glass lifts.
7. **Underground:** holes in the terrain, underground spaces (no rain or sun, their own light), an underground
   metro station with lifts and stairs, a tunnel and trains, then a road tunnel.
8. **Underwater:** diving, underwater light and fog, the sea floor and things to find there.
9. **Everyday things:** a phone, computers, newspapers and signs to read, conversations with people.
10. **Moving Pocket Island over:** one system at a time (streets, highways, rivers, railways, metro, landmarks,
    airports), deleting the old grid code as each part moves. The other islands follow.

Before each step, the details are agreed with the owner.

## Still to decide

- **Code tidy-up first?** Moving to ES modules with Vite (roadmap step 1 in CLAUDE.md) would make it clear what
  depends on the grid, but it's a few days of work with nothing new to see. Decide before step 2.
- **Where the causeway lands** on Pocket Island, and the new island's name.

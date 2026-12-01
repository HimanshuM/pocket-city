# World plan: four islands

This is the long-term plan for turning Pocket City's endless land into a finished world. It holds the
vision and the order of work. Nothing here is built yet; each step is confirmed with the owner before it
starts, and the game must still load and run after every step (see `CLAUDE.md`).

## Why

Endless land gets pointless after a while: past a point every block is more of the same. A finite world of
four very different islands gives places to remember, reasons to travel and a map you can learn. Visuals and
free-roam come first, as always; this plan is about *where* things are, not missions or story.

## The shape of the world

- **Four large islands in a 2 × 2 grid, with sea all round each.**
- **Islands have irregular shapes, made of straight edges.** Not squares or rectangles: the coast juts out
  into headlands and peninsulas and cuts in as angular bays. The coast runs along block edges (the 80 m
  grid), not on slants or curves, which suits the existing shore blocks (beach, promenade, quay) and keeps
  coast code simple. Each island's outline is a list of blocks (or rectangles of blocks) in the world plan.
- **The world wraps both ways.** Sail or fly off the east edge and you come back from the west; the same
  north–south. (Mathematically it's a torus, like the screen in old arcade games.) A side effect of a 2 × 2
  grid: going east or west from an island both lead to the *same* neighbour, and the same north or south.
  The diagonal island is two crossings away, or one long diagonal flight.
- **How the wrap works:** an invisible seam runs through the middle of each sea. When you (or the ship or
  plane you're in) cross it, the game shifts you by the world's width or height. You can see about 1.3 km at
  most, so as long as every sea is wider than about 2.6 km, there's only open water on both sides of the
  seam and the jump can't be seen. The sea between Pocket City and Port Amber (3.2 km) already qualifies.
- **East and west stop being endless.** Things that today run forever (the east–west railway, the
  north–south railway, Port Amber's land to the south, Pocket City's land to the north) all get ends.

### Rough sizes (to be tuned)

| Thing | Size | Why |
|---|---|---|
| Large city | 3–4 km across | Room for districts, landmarks, an airport or yard |
| Large island | about 16 × 12 km | 2–3 large cities with countryside between |
| Towns island | about 10 × 8 km | Smaller, so its towns don't feel repetitive |
| Sea between islands | about 3 km | Wide enough to hide the wrap seam |
| Whole world | roughly 38 × 30 km | Two islands and two seas in each direction |

For a feel of the distances: 10 km is about 4–5 minutes in a sports car. Today's trains (22 m/s, about
80 km/h) would take 7–8 minutes between cities, so intercity trains should be faster.

## The islands

Working names and characters; all of this is open to change.

1. **Home island (Pocket City's).** Pocket City on its south coast, as it is now, with one or two more
   large cities inland and along the north coast, joined by an intercity railway. **Small towns sit between
   the cities** along the railway, and trains stop there too, so a train ride passes through countryside,
   towns and cities. The "classic" island: a bit of everything.
2. **Amber island (Port Amber's).** Port Amber on its north coast, across the sea from Pocket City. Warm,
   Mediterranean colours, old towns. A good candidate for the **mountainous** island: hill towns, winding
   roads, lookout points (mountains come last; see below).
3. **River island.** Several rivers run from the interior to the sea, through its cities: bridges for
   roads and railways, riverside walks, boats.
4. **Towns island (smaller).** Very wide roads and many small towns instead of big cities, plus **one big
   coastal city** with a cruise dock and an airport. Some towns have **small airstrips** (a couple of
   flights a day) and seaside towns have **small docks** (rare, smaller boats).

### Every city gets a recipe

With ten or so cities, each needs its own look so they don't blur together. A recipe is a small block of
data: colour palettes (like Port Amber's `WARM_COLS`/`TERRA_COLS`), building heights, district mix, facade
styles, one or two landmarks and one signature feature (a canal, a hilltop old town, a huge harbour, a
skyline of towers). Port Amber already shows this works: the same generators with different rules feel like
a different place.

## Getting around

| Kind | Where | What runs | How often |
|---|---|---|---|
| International airport | Main city of each island (Pocket City and Port Amber already have one) | Airliners | Several an hour |
| Airstrip | Some towns | A small propeller plane | A couple a day |
| Cruise terminal | Main coastal cities | Cruise ships | Every few hours |
| Small dock | Seaside towns | Ferries and small boats | Rarely |
| Intercity railway | Between the cities on each island | Fast trains, few stops | Regular |
| Local railway | Cities, the towns between them, suburbs | Stopping trains | Regular |
| Buses | Inside cities | As today | Frequent |

- **Flights inside an island.** The large islands are big enough (a lap of half of one took over a game day by
  car) that their cities also get flights between each other, not only to other islands.
- **Choosing where to go.** Ticket desks and check-in offer a list of destinations from that place, with the
  next departure to each. Big hubs connect to everywhere; small airstrips and docks have one or two routes.
  Departures boards show the real mix ("2 flights a day to …").
- **Routes cross the seams.** Ships and planes that sail or fly across a seam need to know which way round
  is shorter and to shift like the player does.
- **The railways** become one finite network per island, with end stations, junctions and maybe loops. The
  existing route system (`segs` of track pieces joined end to end, in `js/rail.js`) was built for this.

## Between the cities: countryside

The roads between cities *are* the countryside, so this comes early. Fields, woods, farms, villages and
winding roads; cheap to draw, so a bigger world doesn't cost performance (only nearby blocks are ever built).

The hard part: today every road is on the 80 m grid and the traffic AI only knows grid junctions. Roads
between cities need traffic that follows non-grid roads, a bit like trains follow routes. This is also what
makes driving feel like a real open world.

## The world plan file

The most important design decision. One data file (for example `js/worldplan.js`) says what goes where:

- each island's outline (its coast, on the block grid, with headlands and bays) and its character,
- its cities and towns: centre, size, recipe,
- airports, airstrips, cruise terminals and small docks,
- railway lines and stations, main roads between cities,
- the routes and timetables between all of them.

The block generators then fill in the detail. One function answers "which island is this spot on, and where
on it?", and everything else (districts, coasts, colours, minimap, skyline) asks it. Adding something later
("give this town a dock") becomes a small edit to the plan.

## Technical notes

- **Coast code assumes one sea.** About 60 places use `COAST_Z`, `FAR_Z`, `atSea`, `COAST_CZ`, `FAR_CZ`
  (the water plane, ground clipping, districts, traffic rules, shore walkers). They move to asking the
  island layer instead.
- **Interiors.** Buildings you walk into are built at `IOX, IOZ` = (20000, 20000), which is inside the new world.
  That's fine as it is: they're a separate scene, and while you're inside the city streams round the door.
- **Numbers get bigger.** Positions up to ~38 km are fine for the physics, but the graphics card uses less
  precise numbers; check early for shaking far from the origin. If it shows, re-centre the world on the
  player.
- **Performance** stays the same: the same streaming, just more varied blocks.
- **Saves** need to remember where you are (bump the save version, keep old saves loading).
- **A world map screen** becomes necessary; the minimap alone isn't enough for four islands.
- **Mountains are the hardest part.** The whole game assumes flat ground (y 0 or 0.2): roads, buildings,
  parked cars, traffic, people, rain splashes, puddles, collision. Hills need a height map that all of those
  follow. Plan: towns stay flat, hills go in the countryside between them, roads climb gently.

## Order of work

Each step ends with a playable game and a commit.

1. **World plan and island layer** (*done*). Pocket City and Port Amber are two islands with coasts all round
   (`js/worldplan.js`: beaches, promenades and rocks facing any way, headlands and bays), their railways end at
   terminus stations, and the world wraps both ways. Ships and planes between them keep working.
2. **Countryside and roads between cities**, with traffic that can follow them. *Done so far:* countryside
   outside the cities (fields, woods, farms, meadows) with straight country roads every 7 blocks, and a winding
   highway (Kingsford Road) that traffic drives.
3. **A second city on the home island**, joined to Pocket City by a railway with a small town or two
   between them where trains stop. *Done:* Kingsford in the north, on the north-south line, with the towns of
   Ashby and Fernley at stations between, and Kingsford Road.
   *Then:* Pocket Island became four cities in a diamond (Pocket City in the south, Kingsford in the north,
   Linden in the west, Brightwater in the east) with fifteen towns between them (North Cape at the north-south
   line's end, and twelve round country crossroads), and eleven seaside towns. The country roads only join towns and
   cities now, and highways make a ring between the four cities (plus Kingsford Road up the middle and Midland Way
   across, with a stack interchange where they cross). Linden moved to the west coast, taking in a headland for its
   own port later. Kingsford, Linden and Brightwater each got a small airport (a copy of Port Amber's, turned to fit
   and in the city's colours), with Pocket Air flights to and from Pocket City every 6 hours: a first step toward the
   transport network (step 5), with a destination menu at Pocket City's check-in. Next: railways to Linden and
   Brightwater, and Linden's port.
4. **The other two islands**, as a rough first pass from the existing generators with their own recipes.
5. **The transport network:** choosing a destination, more flights and cruise routes, airstrips with small
   planes, small docks with ferries, a world map.
6. **Each island's character:** the towns island, then the rivers, then the mountains last.

After that, fill and polish one place at a time (landmarks, recipes, small details).

## Open questions

- Island names, and which island gets which character (the mountain island is only a suggestion).
- Exact island sizes and sea widths.
- How many cities on each large island: 2 or 3?
- A boat you can drive yourself: when (it fits naturally with the small docks)?
- Should the intercity trains have their own stations, or share them with the local trains?

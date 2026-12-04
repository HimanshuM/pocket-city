# Metro plan: Pocket City

Agreed with the owner on 2026-12-03/04. Each step keeps the game playable and is committed on its own.

## The idea

A city metro on viaducts about 9 m above the streets (15.5 m where one line climbs over another), so it never meets
traffic and is visible all over the city. Six lines, each with its colour, meeting at interchanges (stations sharing
a name), several next to the main-line stations, one in front of the airport terminal. Pocket City first; the same
kit can go to the other cities later.

| Line | Route |
|---|---|
| Red | Westside, along the seafront (Pier, Cruise Terminal), past the terminus, east along 1 North to Pocket East |
| Blue | Pocket West, across the middle, along the airport's south fence, to Pocket East |
| Green | Pier, Town Square, Midtown, Hillcrest (home), over the Fleet to Rivermeet Castle and Northgate |
| Orange | Grand Pocket Terminus, north, into the airport above the covered walkway (Airport), north out of it to Pocket North |
| Purple | Westside, up the west side (West Depot, Pocket West) and along the north to Pocket North and North End |
| Teal | West Depot, past the gardens, Town Square, Stadium, Northeast Depot, beside the Fleet to Pocket North |

## Rules

- A line runs down the middle of a street and turns at a junction in a 50 m curve over the corner of the block inside
  the turn; nothing taller than 2.2 m stands under a curve (`MT_KEEP`, the keep-out in `GB.box`, `solid`, `door`).
- Pillars stand in the middle of the street, never in a junction or on its zebras (13 m clear), never in a river, on a
  main line's track or under a line passing over; out on a lot only beyond the pavement. Traffic doesn't overtake on
  streets with pillars.
- Where two lines cross, the one it costs least to lift climbs to the high level (stations are level: a climb never
  ends at a platform). The Orange line is high all through the airport, over the canopy along the kerb.
- Stations sit over one street between two junctions (platforms 60 m long), never on a curve or over a junction.

## Steps

1. **The plan on the big map** (done): the lines as data, a clash check in the console, the big map.
2. **The viaduct** (done): deck, walls, two tracks, buffer stops, pillars, climbs at crossings, curves clear of buildings.
3. **Stations** (done): platforms either side over the street, canopies, name boards in the line's colours, stairs and a lift
   from the pavements, footbridges between interchange stations.
4. **Trains running** (done; next-train displays on every platform): short trains in each line's colour on a timetable kept by the game clock (like the main lines),
   instanced so all of them cost a few draw calls; next-train displays.
5. **Riding** (done): board at a platform (E), a seat by the window, V for the outside view, the next station on the HUD,
   E at a station to get off; change lines by walking across at an interchange. No tickets for now.
6. **Later**: people on the platforms and trains, a metro map in the stations, the viaduct in the distant skyline,
   the other cities.

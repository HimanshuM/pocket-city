# Railway plan: the intercity network

The plan for Pocket Island's main-line railway, agreed with the owner on 2026-12-02. Each step is
confirmed before it starts, and the game must still load and run after every step (see `CLAUDE.md`).

## The idea

Intercity trains leave from one grand terminus in Pocket City and run out across the island to the towns
and cities. Unlike the highways, there are no direct links between cities: the lines go *through* the
towns, and **tracks split only at stations in a town or city, never out in the countryside.**

The two old lines (the raised east-west line and the north-south line, with the railway yard and Harbour
Junction) are removed. A proper metro network for getting round inside the cities comes later, as a
separate piece of work; the intercity lines don't stop at the airport or anywhere else just for the city.

## Rules

- **Everything on the ground.** No viaducts, even through the city.
- **Every station has 4 tracks**: the 2 outer ones at the platforms (stopping trains), the 2 in the middle
  without platforms (expresses run through, and overtake stopping trains there).
- **Between stations: 2 tracks**, one each way (trains keep right, as traffic does).
- The line runs down the middle of a row or column of blocks (like the rivers), so it crosses streets square
  on, mid-block. It may curve gently in the countryside.
- **Streets and country roads** cross it at **level crossings** (barriers, lights, a bell; traffic and people
  wait). **Highways** go over it on a bridge. **Rivers** get a short, low railway bridge.
- A station is about two blocks long; the street between its two blocks is closed (traffic goes round).
- Where lines split, the station's platforms are in the middle and the split is just past its end, still in
  the town. One train at a time goes through a split, so trains never meet there.

## Pocket City's network

```
                Linden ─── Cobham ─── Ashby ─── Fernley ─── Kingsford
                  │                     │
              Westhaven                 │
                  │                Pocket North
                Saltby                  │                Dunmore ─── Brightwater
                  │                     │                   │             │
                OAKHAM ── POCKET WEST ────┤──────────── POCKET EAST ── ELMSTEAD ── Seabrook
                  │                     │                   │
              Sandmouth          GRAND POCKET TERMINUS     Brightsea
                  │                                         │
              Westcliff (end)                          East Point (end)
```

- **Grand Pocket Terminus**, on the old yard by the sea: platforms north-south, buffers at the south end,
  the station building facing the seaside road, a big arched train shed. Tracks leave northward.
- The three lines split in the terminus's approach tracks, just north of it (there's no separate junction
  station: an earlier idea, Pocket Junction, was dropped as it would have been only two blocks away).
  - **West line:** across the city's west half to **Pocket West** (just inside the city's west edge), then
    **Oakham**, which splits:
    Saltby → Westhaven → Linden, and Sandmouth → Westcliff (end).
  - **North line:** **Pocket North** (just inside the city's north edge), then **Ashby**, which splits:
    Cobham → Linden, and Fernley → Kingsford.
  - **East line:** **Pocket East** (near the city's east edge), which splits:
    **Elmstead** (splits again: Dunmore → Brightwater, and Seabrook → Brightwater), and
    Brightsea → East Point (end).
- **Linden** and **Brightwater** each have one station where both of their lines meet (the line runs
  through it). **Kingsford** is the end of its line for now (it could go on to North Cape later).
- Like Pocket North, West and East, the other cities have local stations on the lines through them:
  **Linden West** (Gullsby line), **Linden East** (Millbrook line, north of the Lind), **Kingsford West**
  (Linden line), **Kingsford East** (Brightwater line), **Kingsford Northeast** (Hollins line) and
  **Brightwater Airport** (Easthope line, across the street from the airport's terminal). Stopping trains call
  there; expresses run through.
- Only two highway crossings in the whole network: Midland Way over the Ashby–Fernley stretch, and East Road
  over the Elmstead–Dunmore stretch. Two river bridges: the Serpentine (west line, in the city) and the Fleet
  (north line, by the airport).

## Trains

- A new intercity train (about 6 carriages of 20 m), different from the future metro trains.
- Stopping trains (every station) and expresses (Pocket City, the junctions and the end cities) on each
  service: terminus to Westcliff, Linden (both ways), Kingsford, Brightwater (both ways) and East Point.
- They run to a timetable and keep running when you're far away (like the planes); drawn only near you.
- Signalling: one train on each stretch of track at a time, one at a time through each split (the terminus's
  approach is the busiest: three lines' trains in and out).
- Ride them as now (E on a platform); the HUD shows the next stop; the big map and minimap show the lines.

## Steps (each one playable and committed)

1. *(Done.)* **The routes on paper:** every line and station as data (`js/mainline.js`), drawn on the big map, with a
   check in the console for clashes (sea, landmarks, village greens, the airport, the castle, parkways,
   tight curves, crossings too near a junction), plus a list of the level crossings, river bridges and
   highway crossings. The owner approves the routes on the map.
2. **Remove the two old lines**, and build **Grand Pocket Terminus** on the old yard. *(Done.)*
3. *(Done.)* **The lines inside Pocket City:** track, level crossings, the three-way split, Pocket North, West and East.
   The crossings' barriers stand raised until there are trains (step 4); the far ends of the three city stations
   have buffers until the lines go on.
4. *(Done.)* **Trains and the north line:** the line out to Ashby, Fernley and Kingsford (buffers at Kingsford's north
   end for now), Midland Way bridging it; trains on the clock to Pocket West, Kingsford and Pocket East and back,
   stopping at every station, with crossovers to turn back; working level crossings (traffic waits); riding them
   with a ticket. Expresses (non-stop on the through tracks) come once there are longer lines.
5. *(Done.)* **All the rest:** every station and stretch on the plan. Services: out and back to Kingsford, Westcliff and
   East Point, and two loops run both ways round (Linden and Brightwater are through stations where two lines meet,
   so trains don't turn back there): the terminus, the north line, Cobham, Linden, Westhaven, Saltby, Oakham, the
   west line; and the east line, Elmstead, Dunmore, Brightwater, Seabrook, Elmstead. A scissors crossover outside the
   terminus on each line; timetables staggered so trains never meet where services share track.
6. **The rest of the towns** (agreed 2026-12-02; on the map as dashed lines, `js/mainline.js`, not built yet):
   - Linden – Millbrook – Kingsford; Millbrook – Thornbury – Sandwick – Puffin Point – Ravenscar – Gullsby – Linden (a
     loop round the north-west coast; the line comes into Sandwick from the east, round the Wend's loop, as its bay is
     to the north).
   - Kingsford – Hartley – North Cape (end); Hartley – Gannet Head (end). Hartley's platforms run north-south, so
     Kingsford – North Cape trains go straight through.
   - Kingsford – Hollins – Northwick – Rookhaven (end); Northwick – Easthope – Brightwater.
   - Kingsford – Brightwater, straight out of Kingsford's south end (from Fernley's south end it would have to cross
     Kingsford Road between the Fernley interchange and the Midland Way stack, where there's no room for a bridge). It
     runs straight along row -75.5 through the country crossroads at (42, -74), where a new town is to go: a town of the
     usual 6 x 6 blocks round that crossroads, and its station's middle on x = 40, platforms along x.
   - Services needn't start at Pocket City: cross-country trains (Linden – Kingsford – Brightwater, round the
     north-west loop), turning back at city stations; from Pocket City you change at Linden, Kingsford or Brightwater.
   *(Done: the track and stations, river bridges in the countryside, the services and timetable.)* Services from the
   terminus to North Cape, Westcliff, East Point and round the Linden and Brightwater loops; cross-country Linden –
   Gannet Head and Brightwater – Rookhaven (every 16 min), and circle services round the north-west coast from Linden
   and Brightwater – Kingsford – Easthope – Brightwater.
7. **Later:** the metro.

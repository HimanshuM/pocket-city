# The Northern Range: plan

A high mountain range across the north of Pocket Island, between Kingsford and Hartley, from the River Wend
(west) to the Ashwater (east), past Hollins and Northwick. Built in steps, each one playable and committed.

1. **The mountains** (done): `js/mountains.js`. Crest `MTN_SPINE`, heights on a 20 m grid, snow on the peaks,
   forest below the tree line, seen from afar (`mtnFar`). Country roads routed round it. Everything kept under the
   real flight paths (`TER_CAP`), which leaves a lower valley under Kingsford airport's approach from the east.
2. **Rivers** (done): the old Alder is split at a high ridge north of Kingsford's airport. The River Alder rises
   north of it and flows to North Cape; the southern half rises south of it, flows through Kingsford and on, under
   Midland Way (highways now bridge rivers), into Pocket City: it *is* the Serpentine. Each spring has a cascade
   down the valley head.
3. **Railway tunnels** (done; also Thornbury – Sandwick and Northwick – Easthope, found automatically): the Kingsford – Hartley line and the Hollins – Northwick line keep their routes and go
   through the range in tunnels at ground level: the mountains are allowed over the track (it no longer counts as
   "built" for the terrain inside the tunnel), cut away in cuttings near each portal, a portal wall with an arch, a
   lined tube inside so you see walls when riding, and `groundY` keeps you on the track bed inside.
4. **The pass road** (done: Kingsford Pass, Kingsford to Hartley, 5.8 km, nine hairpins, top 150 m; traffic drives it): a mountain road from Kingsford up the Serpentine's valley, climbing the valley head in
   hairpin bends over the ridge and down to Hartley / North Cape. The road has its own height profile; the terrain
   is cut and filled to it (`clamp` round the road), it's drawn as a strip with markings and guard rails, it's on
   the maps, and traffic drives it if the highway link code can carry it.

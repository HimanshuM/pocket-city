# Harbour Town shops and roofs

Each pair compares `2eda181` with the shop and roof update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day or 0.765 at dusk. Both builds
finish loading distant terrain before each measurement. Both farm views wait for the vegetation queue to finish.
Harbour Lane and the fish bar run together in a fresh browser for each build.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Market Street bakery | 2017.7 → 2435.2 | 0.50 → 0.41 | 230 → 231 | 903,293 → 989,358 | 64 → 65 | 103.08 → 112.70 |
| Skylights and chimneys | 2019.4 → 2253.8 | 0.50 → 0.44 | 197 → 197 | 825,421 → 891,651 | 64 → 65 | 108.01 → 117.95 |
| Palm Avenue café roof | 2054.8 → 2231.5 | 0.49 → 0.45 | 193 → 194 | 729,155 → 799,971 | 64 → 65 | 94.90 → 104.17 |
| Coast Road florist | 1311.0 → 1676.7 | 0.76 → 0.60 | 142 → 142 | 360,733 → 384,251 | 64 → 65 | 55.64 → 59.24 |
| Church Street bike shop | 2086.5 → 2189.6 | 0.48 → 0.46 | 215 → 215 | 656,887 → 679,873 | 64 → 65 | 85.30 → 90.76 |
| Palm Avenue hardware store | 1703.6 → 2037.5 | 0.59 → 0.49 | 200 → 200 | 760,216 → 823,432 | 64 → 65 | 94.47 → 103.87 |
| Behind Market Street | 1786.2 → 2271.3 | 0.56 → 0.44 | 207 → 207 | 981,513 → 1,067,519 | 63 → 64 | 94.47 → 103.40 |
| Harbour Lane | 2667.8 → 4266.1 | 0.37 → 0.23 | 224 → 225 | 775,231 → 828,485 | 30 → 31 | 71.90 → 81.04 |
| Fish bar at dusk | 2693.4 → 2925.1 | 0.37 → 0.34 | 259 → 259 | 795,294 → 881,662 | 30 → 31 | 83.91 → 93.91 |
| Neighbouring islands | 801.0 → 968.3 | 1.25 → 1.03 | 187 → 187 | 676,492 → 726,742 | 31 → 32 | 89.91 → 99.52 |
| Harbour Town from the summit | 591.5 → 664.9 | 1.69 → 1.50 | 114 → 114 | 306,739 → 306,739 | 63 → 64 | 26.89 → 26.89 |
| Harbour Town aerial | 2426.9 → 2690.1 | 0.41 → 0.37 | 234 → 234 | 839,986 → 891,566 | 31 → 32 | 78.09 → 87.04 |
| Market Street | 1912.3 → 2338.8 | 0.52 → 0.43 | 236 → 237 | 835,429 → 911,210 | 46 → 47 | 91.21 → 100.82 |
| Market Street portrait | 1957.9 → 2247.2 | 0.51 → 0.44 | 251 → 252 | 934,509 → 1,020,616 | 61 → 62 | 92.09 → 101.70 |
| Lone Peak jungle | 2049.1 → 2190.5 | 0.49 → 0.46 | 151 → 151 | 521,987 → 521,987 | 63 → 64 | 29.60 → 29.60 |
| Farmland | 830.9 → 881.2 | 1.20 → 1.13 | 79 → 79 | 284,302 → 284,302 | 63 → 64 | 16.22 → 16.22 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1806.9 to 2141.7 ms. The browser first reported world
readiness at 11.17 → 13.06 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 314.8 → 356.9 | 3.18 → 2.80 | 2.60 → 1.93 | 109 → 109 | 415,332 → 420,474 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The shop fittings share one locally generated 1024 × 1024 texture sheet, about 5.33 MiB in RGBA with mipmaps. The sheet uses no separate asset files. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

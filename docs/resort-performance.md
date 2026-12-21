# Beaches and Sunset Cay Hotel

Each pair compares `efc47ec` with the resort update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day or 0.756 at dusk. Both builds
finish loading distant terrain before each measurement. Both farm views wait for the vegetation queue to finish.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Town Beach bar | 1929.1 → 2529.3 | 0.52 → 0.40 | 236 → 236 | 877,824 → 939,393 | 101 → 94 | 46.45 → 49.84 |
| Lifeguard station | 1529.4 → 2087.5 | 0.65 → 0.48 | 188 → 189 | 723,603 → 778,059 | 79 → 64 | 43.20 → 45.81 |
| Town Beach from the shallows | 1880.2 → 2195.4 | 0.53 → 0.46 | 178 → 179 | 706,263 → 752,465 | 78 → 63 | 43.14 → 45.75 |
| Beach volleyball | 1828.9 → 2288.1 | 0.55 → 0.44 | 256 → 256 | 902,450 → 961,117 | 101 → 94 | 43.34 → 47.49 |
| Cove Beach sunbeds | 1330.8 → 2115.1 | 0.75 → 0.47 | 214 → 214 | 534,630 → 591,184 | 101 → 94 | 27.77 → 30.03 |
| Lagoon beach | 1461.0 → 2126.7 | 0.68 → 0.47 | 209 → 209 | 675,238 → 736,068 | 101 → 94 | 27.17 → 29.62 |
| Sandcastle | 1894.3 → 2806.8 | 0.53 → 0.36 | 217 → 218 | 736,521 → 799,479 | 101 → 94 | 45.13 → 48.52 |
| Cove Beach at dusk | 1916.7 → 2378.3 | 0.52 → 0.42 | 229 → 229 | 573,441 → 631,031 | 101 → 94 | 28.47 → 30.79 |
| Sunset Cay Hotel | 1818.3 → 2492.2 | 0.55 → 0.40 | 203 → 203 | 564,145 → 605,108 | 101 → 94 | 26.34 → 28.66 |
| Azure Bay | 1188.2 → 1948.6 | 0.84 → 0.51 | 160 → 160 | 434,032 → 503,854 | 101 → 94 | 19.63 → 22.12 |
| Neighbouring islands | 1297.4 → 1523.2 | 0.77 → 0.66 | 186 → 186 | 652,652 → 652,652 | 31 → 31 | 71.32 → 73.89 |
| Harbour Town from the summit | 1028.4 → 956.4 | 0.97 → 1.05 | 114 → 114 | 306,649 → 306,649 | 63 → 63 | 26.87 → 26.87 |
| Harbour Town aerial | 3312.6 → 4252.6 | 0.30 → 0.24 | 232 → 232 | 816,936 → 816,936 | 31 → 31 | 61.57 → 64.14 |
| Market Street | 2706.2 → 3383.9 | 0.37 → 0.30 | 235 → 235 | 801,471 → 801,471 | 46 → 46 | 72.62 → 75.20 |
| Market Street portrait | 2882.1 → 3242.5 | 0.35 → 0.31 | 251 → 251 | 904,619 → 904,619 | 61 → 61 | 73.51 → 76.08 |
| Lone Peak jungle | 3503.5 → 3759.3 | 0.29 → 0.27 | 151 → 151 | 521,871 → 521,871 | 63 → 63 | 29.58 → 29.58 |
| Farmland | 1339.0 → 1336.9 | 0.75 → 0.75 | 79 → 79 | 284,302 → 284,302 | 63 → 63 | 16.22 → 16.22 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1932.1 to 2436.6 ms. The browser first reported world
readiness at 13.78 → 21.70 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 526.0 → 596.3 | 1.90 → 1.68 | 1.20 → 0.98 | 107 → 107 | 366,090 → 374,849 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The beach furniture and hotel details share the existing prop and light batches. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

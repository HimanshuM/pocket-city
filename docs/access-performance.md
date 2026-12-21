# Beach paths and gardens

Each pair compares `bc90c9e` with the beach path update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day. Both builds
finish loading distant terrain before each measurement. Both farm views wait for the vegetation queue to finish.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Sunset Cay Hotel to Cove Beach | 1036.8 → 1210.0 | 0.96 → 0.83 | 156 → 159 | 525,156 → 549,274 | 94 → 94 | 27.55 → 28.43 |
| Market Street approach | 968.1 → 1132.3 | 1.03 → 0.88 | 142 → 146 | 678,715 → 730,469 | 94 → 94 | 55.74 → 58.18 |
| Looking back from the marina | 1710.2 → 1874.4 | 0.58 → 0.53 | 256 → 262 | 971,813 → 1,052,458 | 94 → 94 | 60.36 → 62.80 |
| Town Beach from above | 975.5 → 1059.0 | 1.03 → 0.94 | 137 → 143 | 637,062 → 710,434 | 94 → 94 | 60.46 → 62.89 |
| Lifeguard and dunes | 1639.3 → 1532.0 | 0.61 → 0.65 | 179 → 183 | 752,465 → 803,687 | 63 → 63 | 45.75 → 48.19 |
| Town Beach bar | 1659.8 → 1768.0 | 0.60 → 0.57 | 223 → 228 | 900,901 → 962,965 | 94 → 94 | 49.80 → 52.24 |
| Azure Bay west gate | 1014.0 → 1193.4 | 0.99 → 0.84 | 141 → 141 | 482,261 → 507,981 | 94 → 94 | 22.73 → 23.70 |
| Azure Bay from the water | 1158.6 → 1166.7 | 0.86 → 0.86 | 149 → 149 | 439,400 → 468,498 | 94 → 94 | 21.70 → 22.67 |
| The Lagoon garden path | 1083.0 → 1237.6 | 0.92 → 0.81 | 187 → 187 | 702,460 → 731,756 | 94 → 94 | 28.83 → 29.86 |
| Palm Cove dune crossing | 1052.0 → 1195.9 | 0.95 → 0.84 | 136 → 141 | 488,153 → 506,809 | 94 → 94 | 25.59 → 26.25 |
| Neighbouring islands | 1060.1 → 1052.3 | 0.94 → 0.95 | 186 → 186 | 652,652 → 653,396 | 31 → 31 | 73.89 → 76.33 |
| Harbour Town from the summit | 692.0 → 706.1 | 1.45 → 1.42 | 114 → 114 | 306,649 → 306,739 | 63 → 63 | 26.87 → 26.89 |
| Harbour Town aerial | 2548.5 → 2728.1 | 0.39 → 0.37 | 232 → 232 | 816,936 → 818,572 | 31 → 31 | 64.14 → 66.58 |
| Market Street | 2506.4 → 2360.4 | 0.40 → 0.42 | 235 → 235 | 801,471 → 808,351 | 46 → 46 | 75.20 → 77.63 |
| Market Street portrait | 2404.5 → 2285.8 | 0.42 → 0.44 | 251 → 251 | 904,619 → 909,559 | 61 → 61 | 76.08 → 78.52 |
| Lone Peak jungle | 2254.5 → 2333.2 | 0.44 → 0.43 | 151 → 151 | 521,871 → 521,987 | 63 → 63 | 29.58 → 29.60 |
| Farmland | 875.4 → 903.0 | 1.14 → 1.11 | 79 → 79 | 284,302 → 284,302 | 63 → 63 | 16.22 → 16.22 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1449.3 to 1514.0 ms. The browser first reported world
readiness at 11.16 → 13.26 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 327.4 → 366.9 | 3.05 → 2.73 | 2.61 → 2.35 | 107 → 109 | 380,605 → 396,419 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The paths and dune planting share terrain, wood and foliage materials. The local script grew by 6,361 bytes. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

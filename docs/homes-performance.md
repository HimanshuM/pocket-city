# Harbour Town gardens

Each pair compares `0dc3c0c` with the residential garden update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day or 0.76 at dusk. Both builds
finish loading distant terrain before each measurement. Both farm views wait for the vegetation queue to finish.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Coast Road gardens | 1854.7 → 2006.4 | 0.54 → 0.50 | 196 → 195 | 840,030 → 887,794 | 63 → 63 | 59.60 → 66.50 |
| Passage off Market Street | 1580.3 → 1770.8 | 0.63 → 0.56 | 185 → 185 | 686,244 → 740,356 | 64 → 64 | 69.36 → 77.11 |
| Harbour Lane doorway | 1618.4 → 1768.9 | 0.62 → 0.57 | 209 → 210 | 557,761 → 597,918 | 64 → 64 | 81.71 → 93.37 |
| Coast Road balcony | 1775.0 → 1943.7 | 0.56 → 0.51 | 185 → 184 | 795,736 → 833,700 | 64 → 64 | 59.65 → 66.54 |
| Sea View Road flower beds | 1668.8 → 1936.0 | 0.60 → 0.52 | 207 → 207 | 619,812 → 697,642 | 64 → 64 | 76.40 → 86.66 |
| Hill Road gable | 2011.2 → 2218.5 | 0.50 → 0.45 | 260 → 261 | 790,369 → 845,491 | 64 → 64 | 74.85 → 83.60 |
| Palm Avenue gardens | 1616.6 → 1849.7 | 0.62 → 0.54 | 211 → 212 | 636,795 → 674,845 | 64 → 64 | 84.88 → 97.56 |
| Hill Road garden | 1104.4 → 1196.6 | 0.91 → 0.84 | 137 → 136 | 364,582 → 371,734 | 64 → 64 | 59.80 → 64.68 |
| Coast Road at dusk | 1989.9 → 2259.8 | 0.50 → 0.44 | 199 → 199 | 846,251 → 893,477 | 64 → 64 | 84.85 → 95.83 |
| Neighbouring islands | 878.9 → 875.6 | 1.14 → 1.14 | 186 → 187 | 653,396 → 676,492 | 31 → 31 | 76.33 → 89.91 |
| Harbour Town from the summit | 640.0 → 645.7 | 1.56 → 1.55 | 114 → 114 | 306,739 → 306,739 | 63 → 63 | 26.89 → 26.89 |
| Harbour Town aerial | 2420.5 → 2537.7 | 0.41 → 0.39 | 232 → 234 | 818,572 → 839,986 | 31 → 31 | 66.58 → 78.09 |
| Market Street | 2137.3 → 2166.1 | 0.47 → 0.46 | 235 → 236 | 808,351 → 835,429 | 46 → 46 | 77.63 → 91.21 |
| Market Street portrait | 2041.9 → 2155.1 | 0.49 → 0.46 | 251 → 251 | 909,559 → 934,509 | 61 → 61 | 78.52 → 92.09 |
| Lone Peak jungle | 2113.7 → 2175.4 | 0.47 → 0.46 | 151 → 151 | 521,987 → 521,987 | 63 → 63 | 29.60 → 29.60 |
| Farmland | 833.4 → 846.2 | 1.20 → 1.18 | 79 → 79 | 284,302 → 284,302 | 63 → 63 | 16.22 → 16.22 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1642.8 to 1772.0 ms. The browser first reported world
readiness at 12.06 → 12.52 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 329.0 → 347.6 | 3.04 → 2.88 | 2.12 → 2.24 | 109 → 109 | 402,760 → 413,550 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

House trim, paving, rails, porch lights and flowers reuse existing materials and the local plant sheet. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

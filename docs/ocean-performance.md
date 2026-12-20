# Sunset Islands coast

Each pair compares the lighting build (`6854338`) with the coast update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day, or 0.712 at sunset. Both builds
finish loading distant terrain before each measurement.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Across the bridge to Azure Isle | 571.6 → 707.0 | 1.75 → 1.41 | 81 → 81 | 179,236 → 149,387 | 62 → 64 | 24.82 → 23.86 |
| Sunset from Lone Peak | 576.4 → 730.9 | 1.73 → 1.37 | 122 → 122 | 394,692 → 347,367 | 61 → 63 | 26.87 → 25.95 |
| South beach | 726.8 → 892.0 | 1.38 → 1.12 | 95 → 95 | 205,736 → 181,955 | 62 → 64 | 18.06 → 17.14 |
| Waterline | 630.7 → 855.5 | 1.59 → 1.17 | 69 → 69 | 119,402 → 96,244 | 62 → 64 | 18.11 → 17.19 |
| North cliffs | 936.9 → 1071.8 | 1.07 → 0.93 | 167 → 167 | 392,662 → 339,337 | 62 → 64 | 23.08 → 22.14 |
| Distant coast from Lone Peak | 341.4 → 378.0 | 2.93 → 2.65 | 74 → 74 | 178,278 → 166,420 | 62 → 64 | 27.21 → 26.29 |
| Neighbouring islands | 782.3 → 960.8 | 1.28 → 1.04 | 186 → 186 | 684,077 → 652,174 | 29 → 31 | 71.46 → 70.48 |
| Harbour Town from the summit | 593.1 → 722.9 | 1.69 → 1.38 | 114 → 114 | 327,077 → 306,409 | 61 → 63 | 27.68 → 26.76 |
| Harbour Town aerial | 2277.6 → 2667.5 | 0.44 → 0.37 | 234 → 232 | 854,995 → 816,394 | 29 → 31 | 61.26 → 60.28 |
| Market Street | 1922.5 → 2357.9 | 0.52 → 0.42 | 235 → 235 | 832,859 → 801,117 | 44 → 46 | 72.77 → 71.79 |
| Market Street portrait | 1930.5 → 2314.2 | 0.52 → 0.43 | 250 → 250 | 957,576 → 902,713 | 59 → 61 | 73.65 → 72.67 |
| Lone Peak jungle | 1938.9 → 2394.0 | 0.52 → 0.42 | 151 → 151 | 550,860 → 521,555 | 61 → 63 | 26.91 → 25.95 |
| Farmland | 672.3 → 814.1 | 1.49 → 1.23 | 76 → 76 | 262,552 → 245,924 | 61 → 63 | 12.41 → 11.68 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1069.3 to 1297.4 ms. The browser first reported world
readiness at 17.14 → 12.47 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 350.3 → 327.5 | 2.85 → 3.05 | 1.40 → 2.52 | 107 → 107 | 384,912 → 371,651 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The wave and shelf textures are generated locally and shared between the
two sea meshes. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for the texture sizes, limitations and reproduction steps.

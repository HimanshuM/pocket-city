# Castle ruins and sea cave

Each pair compares `679b314` with the castle update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day. Both builds
finish loading distant terrain before each measurement.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Castle gate | 940.8 → 994.1 | 1.06 → 1.01 | 103 → 105 | 160,794 → 176,238 | 64 → 64 | 28.08 → 28.88 |
| Inside the sea cave | 1674.1 → 1310.2 | 0.60 → 0.76 | 173 → 173 | 350,706 → 354,385 | 64 → 64 | 29.14 → 30.90 |
| Castle from above | 985.5 → 979.1 | 1.01 → 1.02 | 113 → 115 | 248,944 → 264,388 | 64 → 64 | 27.95 → 28.75 |
| Courtyard well | 1353.1 → 1309.9 | 0.74 → 0.76 | 184 → 185 | 405,382 → 408,376 | 64 → 64 | 29.27 → 28.80 |
| Fireplace and hidden stairs | 1486.0 → 1314.9 | 0.67 → 0.76 | 166 → 167 | 326,108 → 329,102 | 64 → 64 | 29.30 → 28.84 |
| Under the well | 1212.2 → 889.4 | 0.82 → 1.12 | 119 → 121 | 262,327 → 281,582 | 64 → 64 | 29.36 → 31.11 |
| Torchlit passage | 1108.9 → 817.0 | 0.90 → 1.22 | 139 → 142 | 297,315 → 324,584 | 64 → 64 | 28.60 → 30.35 |
| From the water | 1374.1 → 1483.9 | 0.73 → 0.67 | 134 → 134 | 320,566 → 324,245 | 64 → 64 | 28.64 → 30.40 |
| Castle headland | 1168.3 → 1264.8 | 0.86 → 0.79 | 179 → 182 | 399,568 → 417,334 | 63 → 63 | 26.66 → 27.46 |
| Neighbouring islands | 869.6 → 933.7 | 1.15 → 1.07 | 186 → 186 | 652,652 → 652,652 | 31 → 31 | 71.32 → 71.32 |
| Harbour Town from the summit | 683.9 → 648.8 | 1.46 → 1.54 | 114 → 114 | 306,649 → 306,649 | 63 → 63 | 26.87 → 26.87 |
| Harbour Town aerial | 2471.7 → 2545.4 | 0.40 → 0.39 | 232 → 232 | 816,936 → 816,936 | 31 → 31 | 61.57 → 61.57 |
| Market Street | 2108.4 → 2200.2 | 0.47 → 0.45 | 235 → 235 | 801,471 → 801,471 | 46 → 46 | 72.62 → 72.62 |
| Market Street portrait | 2208.8 → 2142.7 | 0.45 → 0.47 | 251 → 251 | 904,619 → 904,619 | 61 → 61 | 73.51 → 73.51 |
| Lone Peak jungle | 2216.2 → 2266.6 | 0.45 → 0.44 | 151 → 151 | 521,871 → 521,871 | 63 → 63 | 29.58 → 29.58 |
| Farmland | 783.5 → 808.4 | 1.28 → 1.24 | 76 → 76 | 245,924 → 245,924 | 63 → 63 | 11.68 → 11.68 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1415.3 to 1369.3 ms. The browser first reported world
readiness at 10.08 → 10.13 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 352.4 → 325.9 | 2.84 → 3.07 | 1.71 → 2.16 | 107 → 107 | 367,419 → 372,015 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The walls, cave, and masonry use existing textures. The castle has a separate foliage mesh. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

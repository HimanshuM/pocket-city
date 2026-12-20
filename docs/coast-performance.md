# Cliffs and beaches

Each pair compares `b43e3b2` with the cliff and beach update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day. Both builds
finish loading distant terrain before each measurement.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Limestone ledges | 1156.8 → 1509.1 | 0.86 → 0.66 | 142 → 148 | 256,726 → 299,098 | 64 → 64 | 24.01 → 28.77 |
| South beach on foot | 749.1 → 867.0 | 1.34 → 1.15 | 86 → 93 | 147,113 → 189,280 | 64 → 64 | 19.00 → 21.99 |
| Castle headland | 1130.6 → 1419.9 | 0.88 → 0.70 | 165 → 173 | 314,476 → 354,744 | 64 → 64 | 22.46 → 26.75 |
| Along the shingle | 852.0 → 1207.9 | 1.17 → 0.83 | 121 → 131 | 334,034 → 379,528 | 64 → 64 | 24.48 → 28.98 |
| Sea cave | 1340.8 → 1530.7 | 0.75 → 0.65 | 132 → 140 | 281,560 → 323,314 | 64 → 64 | 24.29 → 28.79 |
| South beach from the water | 898.4 → 1031.4 | 1.11 → 0.97 | 90 → 96 | 150,156 → 186,957 | 64 → 64 | 17.08 → 20.08 |
| Through the palms | 742.3 → 798.1 | 1.35 → 1.25 | 81 → 89 | 150,660 → 192,741 | 64 → 64 | 19.64 → 22.64 |
| Sand and driftwood | 905.3 → 945.3 | 1.10 → 1.06 | 93 → 100 | 208,495 → 254,548 | 64 → 64 | 19.05 → 22.05 |
| Bridge to Azure Isle | 672.3 → 716.3 | 1.49 → 1.40 | 100 → 104 | 258,950 → 293,643 | 63 → 63 | 22.67 → 26.00 |
| Neighbouring islands | 952.7 → 996.9 | 1.05 → 1.00 | 186 → 186 | 652,174 → 652,652 | 31 → 31 | 70.48 → 71.32 |
| Harbour Town from the summit | 674.7 → 718.8 | 1.48 → 1.39 | 114 → 114 | 306,409 → 306,649 | 63 → 63 | 26.76 → 26.87 |
| Harbour Town aerial | 2640.5 → 2736.5 | 0.38 → 0.37 | 232 → 232 | 816,394 → 816,936 | 31 → 31 | 60.28 → 61.57 |
| Market Street | 2321.8 → 2476.5 | 0.43 → 0.40 | 235 → 235 | 801,117 → 801,471 | 46 → 46 | 71.79 → 72.62 |
| Market Street portrait | 2242.0 → 2321.9 | 0.45 → 0.43 | 250 → 251 | 902,713 → 904,619 | 61 → 61 | 72.67 → 73.51 |
| Lone Peak jungle | 2432.0 → 2568.0 | 0.41 → 0.39 | 151 → 151 | 521,555 → 521,871 | 63 → 63 | 25.95 → 29.58 |
| Farmland | 873.9 → 927.7 | 1.14 → 1.08 | 76 → 76 | 245,924 → 245,924 | 63 → 63 | 11.68 → 11.68 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1286.6 to 1423.2 ms. The browser first reported world
readiness at 12.47 → 14.84 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 335.1 → 372.3 | 2.98 → 2.69 | 2.42 → 1.91 | 107 → 107 | 371,651 → 368,089 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

Shoreline details share the terrain and foliage meshes. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

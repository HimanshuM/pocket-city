# Sunset Cay Marina

Each pair compares `cb604c3` with the marina update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day, 0.704 in the evening or 0.776 at dusk. Both builds
finish loading distant terrain before each measurement. The farm pair runs separately in fresh sessions after the vegetation queue finishes.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Speedboat at the berth | 1995.6 → 2586.2 | 0.50 → 0.39 | 190 → 192 | 435,725 → 481,095 | 65 → 65 | 37.14 → 40.82 |
| Marina entrance | 957.6 → 1433.0 | 1.04 → 0.70 | 139 → 141 | 408,763 → 449,911 | 65 → 65 | 36.72 → 40.40 |
| Walkway to the boats | 905.8 → 1485.9 | 1.10 → 0.67 | 134 → 136 | 321,686 → 370,506 | 65 → 65 | 36.71 → 40.40 |
| Sunset Cay Marina | 1640.2 → 2505.6 | 0.61 → 0.40 | 145 → 147 | 321,000 → 371,392 | 64 → 64 | 30.05 → 33.73 |
| Finger pontoons | 1057.7 → 1490.8 | 0.95 → 0.67 | 97 → 99 | 145,975 → 192,903 | 65 → 65 | 37.11 → 40.79 |
| At the helm | 1453.9 → 1820.1 | 0.69 → 0.55 | 96 → 98 | 117,005 → 162,375 | 65 → 65 | 36.57 → 40.26 |
| Rowing boat | 2069.5 → 2133.3 | 0.48 → 0.47 | 137 → 139 | 243,846 → 290,774 | 65 → 65 | 37.23 → 40.91 |
| Jet ski | 2321.0 → 2445.6 | 0.43 → 0.41 | 145 → 147 | 260,467 → 305,503 | 65 → 65 | 37.29 → 40.97 |
| View from the water | 1478.4 → 1286.8 | 0.68 → 0.78 | 163 → 165 | 294,615 → 341,543 | 65 → 65 | 37.61 → 41.29 |
| Moorings at dusk | 3129.8 → 3093.0 | 0.32 → 0.32 | 181 → 183 | 317,529 → 367,907 | 65 → 65 | 37.44 → 41.13 |
| Neighbouring islands | 1289.2 → 2027.6 | 0.78 → 0.49 | 186 → 186 | 652,652 → 652,652 | 31 → 31 | 71.32 → 71.32 |
| Harbour Town from the summit | 1463.8 → 954.7 | 0.68 → 1.05 | 114 → 114 | 306,649 → 306,649 | 63 → 63 | 26.87 → 26.87 |
| Harbour Town aerial | 3613.7 → 4753.5 | 0.28 → 0.21 | 232 → 232 | 816,936 → 816,936 | 31 → 31 | 61.57 → 61.57 |
| Market Street | 2873.9 → 4186.8 | 0.35 → 0.24 | 235 → 235 | 801,471 → 801,471 | 46 → 46 | 72.62 → 72.62 |
| Market Street portrait | 3519.8 → 4447.7 | 0.28 → 0.22 | 251 → 251 | 904,619 → 904,619 | 61 → 61 | 73.51 → 73.51 |
| Lone Peak jungle | 5903.3 → 3542.1 | 0.17 → 0.28 | 151 → 151 | 521,871 → 521,871 | 63 → 63 | 29.58 → 29.58 |
| Farmland | 2049.8 → 2226.4 | 0.49 → 0.45 | 63 → 63 | 275,566 → 275,566 | 23 → 23 | 16.22 → 16.22 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
2219.0 to 2495.2 ms. The browser first reported world
readiness at 17.90 → 28.86 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 334.6 → 346.0 | 2.99 → 2.89 | 2.32 → 2.22 | 107 → 107 | 371,857 → 377,567 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The docks and boats share one material and reuse existing surface noise and sky colours. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

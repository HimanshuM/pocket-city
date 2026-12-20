# Sunset Point Lighthouse

Each pair compares `38e7045` with the lighthouse update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day, 0.735 at sunset or 0.78 at night. Both builds
finish loading distant terrain before each measurement.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Lantern at sunset | 766.5 → 856.3 | 1.30 → 1.17 | 112 → 116 | 240,925 → 283,935 | 64 → 64 | 25.93 → 28.12 |
| Sunset Point | 952.3 → 1163.9 | 1.05 → 0.86 | 122 → 126 | 315,660 → 358,670 | 63 → 63 | 24.93 → 27.12 |
| Path from the sign | 727.6 → 880.0 | 1.37 → 1.14 | 96 → 100 | 219,801 → 262,811 | 64 → 64 | 25.73 → 27.92 |
| Keeper’s cottage | 1057.7 → 1228.5 | 0.95 → 0.81 | 124 → 128 | 328,518 → 371,528 | 64 → 64 | 25.64 → 27.82 |
| Lighthouse entrance | 870.9 → 1061.3 | 1.15 → 0.94 | 89 → 93 | 195,443 → 238,453 | 64 → 64 | 25.84 → 28.03 |
| Spiral staircase | 934.2 → 1199.1 | 1.07 → 0.83 | 114 → 118 | 314,570 → 357,580 | 64 → 64 | 25.07 → 27.26 |
| Inside the lantern | 864.2 → 1033.4 | 1.16 → 0.97 | 89 → 93 | 200,567 → 243,577 | 64 → 64 | 25.11 → 27.30 |
| Night watch | 900.3 → 1086.0 | 1.11 → 0.92 | 116 → 120 | 244,711 → 287,721 | 65 → 65 | 26.07 → 28.25 |
| Seaward slope | 926.4 → 1251.3 | 1.08 → 0.80 | 148 → 152 | 368,248 → 411,258 | 65 → 65 | 25.90 → 28.08 |
| Neighbouring islands | 917.7 → 944.5 | 1.09 → 1.06 | 186 → 186 | 652,652 → 652,652 | 31 → 31 | 71.32 → 71.32 |
| Harbour Town from the summit | 646.1 → 703.3 | 1.55 → 1.42 | 114 → 114 | 306,649 → 306,649 | 63 → 63 | 26.87 → 26.87 |
| Harbour Town aerial | 2538.5 → 2541.8 | 0.39 → 0.39 | 232 → 232 | 816,936 → 816,936 | 31 → 31 | 61.57 → 61.57 |
| Market Street | 2257.9 → 2213.4 | 0.44 → 0.45 | 235 → 235 | 801,471 → 801,471 | 46 → 46 | 72.62 → 72.62 |
| Market Street portrait | 2137.7 → 2166.4 | 0.47 → 0.46 | 251 → 251 | 904,619 → 904,619 | 61 → 61 | 73.51 → 73.51 |
| Lone Peak jungle | 2232.4 → 2275.9 | 0.45 → 0.44 | 151 → 151 | 521,871 → 521,871 | 63 → 63 | 29.58 → 29.58 |
| Farmland | 804.1 → 782.4 | 1.24 → 1.28 | 76 → 76 | 245,924 → 245,924 | 63 → 63 | 11.68 → 11.68 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1220.9 to 1336.7 ms. The browser first reported world
readiness at 9.85 → 10.09 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 326.6 → 322.9 | 3.06 → 3.10 | 1.85 → 2.62 | 107 → 107 | 372,841 → 372,185 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The tower and cottage share a material. Rock and foliage batches reuse the island textures. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

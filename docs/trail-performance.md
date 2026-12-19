# Lone Peak trail and ground cover

Both captures use the new world with all experimental art enabled. The left
side is the previous landscape build (`a25050b`). The right includes the
reworked trail. The comparison checks each camera position, orientation
and field of view. Six cameras follow the trail itself. The other three
show the jungle, nearby hillside and Sunset Cay car hire.

The renderer was ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). These are software renders at 960 × 540
on Medium in clear weather at 0.41 of a day. Each camera has one warmup
and 2 timed renders including readback.
Streaming and system load affect these short runs. Neither the integrated
Radeon nor the M3 has been measured.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Forest path | 2079.3 → 1839.4 | 0.48 → 0.54 | 161 → 161 | 671,435 → 706,861 | 41 → 44 | 25.05 → 27.07 |
| Lone Peak trailhead | 1327.5 → 1417.5 | 0.75 → 0.71 | 152 → 152 | 358,453 → 367,047 | 41 → 44 | 22.37 → 22.88 |
| Trail surface | 2296.2 → 2166.5 | 0.44 → 0.46 | 150 → 150 | 607,736 → 642,056 | 42 → 45 | 25.24 → 27.27 |
| Timber steps | 1611.0 → 1696.6 | 0.62 → 0.59 | 113 → 113 | 445,214 → 501,026 | 42 → 45 | 24.38 → 26.41 |
| Footbridge approach | 1542.3 → 1585.8 | 0.65 → 0.63 | 133 → 133 | 463,960 → 520,226 | 42 → 45 | 24.59 → 26.59 |
| Upper ridge | 449.0 → 500.7 | 2.23 → 2.00 | 78 → 77 | 202,704 → 220,464 | 42 → 45 | 26.42 → 28.43 |
| Hillside | 1954.4 → 1783.0 | 0.51 → 0.56 | 143 → 143 | 509,880 → 549,554 | 43 → 46 | 25.34 → 27.37 |
| Jungle | 2565.8 → 2614.8 | 0.39 → 0.38 | 133 → 133 | 427,965 → 460,461 | 21 → 24 | 17.76 → 19.79 |
| Car hire | 1528.1 → 1549.4 | 0.65 → 0.65 | 186 → 186 | 650,584 → 650,584 | 41 → 44 | 46.33 → 46.33 |

Triangles and calls include all render passes. Mesh MiB counts unique
buffers on visible scene objects. Textures include resources retained from
earlier views. The three new 768 × 768 scans occupy
474,243 JPEG bytes. Their RGBA8
storage with mipmaps is approximately 9 MiB. Mesh storage excludes these
textures, render targets, skeletons and driver overhead. First observation
of world readiness took 14.70 → 13.83 seconds,
one navigation each.

See the [experiment notes](photorealism-experiment.md) to reproduce the walk
and the [full comparison](visual-performance.md) for the original game baseline.

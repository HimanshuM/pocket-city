# Lone Peak on foot

The left side uses the first trail pass (`542b453`). The right side includes
the timber landings, stonework and understory changes. Both use all experimental
art in the new world at 960 × 540 on Medium, at the same time in clear weather.
The gallery checks camera positions, orientations and fields of view for equality.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Return crossing | 2093.0 → 2787.2 | 0.48 → 0.36 | 126 → 126 | 451,412 → 471,919 | 25 → 25 | 27.27 → 28.93 |
| Bridge approach | 1581.5 → 2043.2 | 0.63 → 0.49 | 137 → 137 | 576,438 → 606,156 | 24 → 24 | 26.47 → 28.14 |
| Upper landing | 1791.4 → 2389.1 | 0.56 → 0.42 | 149 → 149 | 470,586 → 502,061 | 25 → 25 | 27.27 → 28.93 |
| East ridge | 497.6 → 696.9 | 2.01 → 1.43 | 77 → 78 | 220,464 → 249,747 | 25 → 25 | 28.31 → 29.98 |
| Last steps | 681.1 → 617.3 | 1.47 → 1.62 | 120 → 120 | 398,554 → 424,172 | 25 → 25 | 27.33 → 29.00 |
| Summit marker and cairn | 784.6 → 1110.7 | 1.27 → 0.90 | 129 → 129 | 302,702 → 321,885 | 26 → 26 | 27.73 → 29.39 |
| Forest path | 1781.0 → 1887.0 | 0.56 → 0.53 | 158 → 159 | 603,475 → 635,246 | 24 → 24 | 21.90 → 23.78 |
| Fern bank | 1745.3 → 1956.2 | 0.57 → 0.51 | 113 → 114 | 481,058 → 510,197 | 24 → 24 | 25.11 → 26.51 |
| Under the canopy | 2785.0 → 2679.0 | 0.36 → 0.37 | 133 → 133 | 460,461 → 480,684 | 24 → 24 | 19.79 → 21.45 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). These are software renders, with one warmup and
2 timed frames including pixel readback per view.
Short timings vary with host load and streaming. They do not estimate play speed
on the integrated Radeon or M3. The original [live benchmark](visual-performance.md)
predates this pass. First observation of world readiness took
13.82 → 13.78 seconds, one navigation each.

Calls and triangles include all render passes. Mesh MiB counts distinct buffers
of visible objects. Texture counts include previously loaded views. The low plants
share the forest leaf texture and the rocks use the existing terrain material.
There are no new asset files. Total GPU memory, including textures and driver
allocations, was unavailable.

See the [experiment notes](photorealism-experiment.md) for reproduction steps.

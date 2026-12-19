# Light on Sunset Cay

Each row compares the previous build (`467926d`) with the new lighting.
Both sides use Medium at 960 × 540 in the new world with all experimental
art and clear weather. The gallery checks camera positions, orientations,
fields of view and times. Sunset, afterglow and night use 0.712, 0.763 and
0.89 of the day. The remaining views use 0.41.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Lone Peak at sunset | 660.4 → 845.5 | 1.51 → 1.18 | 107 → 107 | 294,202 → 294,202 | 45 → 46 | 27.99 → 27.99 |
| Afterglow | 893.0 → 824.5 | 1.12 → 1.21 | 127 → 127 | 409,346 → 409,346 | 45 → 46 | 28.09 → 28.09 |
| Morning above Harbour Town | 601.6 → 700.8 | 1.66 → 1.43 | 111 → 111 | 430,599 → 430,599 | 43 → 44 | 26.77 → 26.77 |
| Forest path | 1874.4 → 2332.8 | 0.53 → 0.43 | 158 → 158 | 638,998 → 638,998 | 45 → 46 | 29.29 → 29.29 |
| Footbridge | 1657.7 → 1874.9 | 0.60 → 0.53 | 150 → 150 | 576,312 → 576,312 | 45 → 46 | 28.44 → 28.44 |
| Summit cairn | 800.0 → 883.5 | 1.25 → 1.13 | 143 → 143 | 356,495 → 356,495 | 46 → 47 | 28.46 → 28.46 |
| Lone Peak forest | 2438.3 → 2743.4 | 0.41 → 0.36 | 151 → 151 | 576,036 → 576,804 | 44 → 45 | 23.09 → 23.57 |
| Market Street | 2696.4 → 2438.8 | 0.37 → 0.41 | 204 → 204 | 736,998 → 739,302 | 43 → 44 | 64.94 → 65.53 |
| Market Street after dark | 3271.0 → 3214.2 | 0.31 → 0.31 | 214 → 214 | 672,939 → 672,939 | 46 → 47 | 77.69 → 77.69 |
| Market Street portrait | 2335.7 → 2249.9 | 0.43 → 0.44 | 205 → 205 | 838,017 → 838,017 | 42 → 43 | 70.09 → 70.09 |
| Car hire | 1264.7 → 1440.8 | 0.79 → 0.69 | 130 → 129 | 368,407 → 369,943 | 43 → 44 | 49.72 → 50.74 |
| Harbour Town aerial | 2825.7 → 2554.1 | 0.35 → 0.39 | 232 → 232 | 801,235 → 801,235 | 28 → 29 | 56.31 → 56.31 |
| Neighbouring islands | 1112.1 → 1421.1 | 0.90 → 0.70 | 171 → 172 | 639,494 → 643,334 | 25 → 26 | 63.92 → 64.11 |
| Farmland | 775.9 → 938.6 | 1.29 → 1.07 | 82 → 84 | 337,510 → 328,548 | 44 → 45 | 7.85 → 10.04 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Each view has one warmup and
2 timed renders with synchronous readback.
Weighting each view equally, mean render time was 1657.6 → 1747.3 ms
(+5.4%). 9 of the 14 views took longer.
The first capture session reached world readiness in
14.45 → 14.41 seconds, one navigation each.
Short software-rendered samples vary with host load and streaming. They cannot
predict hardware frame rates. Neither the integrated Radeon nor the M3 was tested.

## Live game on Low

At car hire the game ran 10 warmup frames and 100 measured frames per run
at 480 × 270 with 75% render scale. Each frame advances the simulation by
1/60 second, renders and waits for pixel readback. The final camera matched.
The slowest frame determines the 1% low. This exercises the sky and water
changes. Low skips the film shader and shadow maps.

| Build | Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|---|
| Previous | 347.6 | 2.88 | 1.91 | 107 | 384,912 |
| Lighting | 420.9 | 2.38 | 1.53 | 107 | 372,096 |
| Lighting repeat | 425.7 | 2.35 | 1.62 | 107 | 372,400 |

The previous build was measured in isolation after discarding a run that
overlapped with browser tests. Both lighting runs are shown. Distant terrain
loads over multiple frames, so the final triangle counts can differ even
when the camera matches. This test measures the whole game. It cannot
isolate the cost of the lighting shaders.

## Rendering cost on Medium

The film shader reads scene depth once for distance and up to eight more
times for nearby shadows. The resolved depth-stencil attachment is now a
sampleable texture. At this resolution its 24 depth and 8 stencil bits
occupy about 1.98 MiB in place of the corresponding renderbuffer. There is
no new scene render, full-screen pass or art download. Calls and triangles
include all passes. Texture counts include previously visited views. Mesh
MiB measures distinct visible geometry buffers. Total GPU memory was
unavailable. See the [experiment notes](photorealism-experiment.md) for
controls, limitations and capture commands.

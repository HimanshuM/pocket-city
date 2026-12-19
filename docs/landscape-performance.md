# Distant scenery and rendering cost

These pairs compare the previous outdoor pass (`6c3b6a5`) with the new landscape
pass. Both use `world=new&visuals=all`. The renderer was ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver).
Neither the Ryzen integrated Radeon nor the M3 was available for measurement.

## Starting view in motion

Both builds advance the full game by 1/60 second per frame on Low at 480 × 270
and 75% render scale. After 10 warmup frames we measure 100 frames including
pixel readback. The 1% low is based on the single slowest frame. The last
camera position matches. Streaming progresses on a time budget, so the
number of completed tiles can differ. These are separate software runs.

| Mean ms | Mean FPS | 1% low FPS | Last frame calls | Last frame triangles |
|---|---|---|---|---|
| 334.0 → 324.9 | 2.99 → 3.08 | 2.12 → 2.13 | 107 → 107 | 453,768 → 384,912 |

One extra untimed render at the end attributed 96,352 → 37,936 triangles
to the island and world terrain batches. This excludes nearby tiles and the
separately instanced jungle. The full comparison against the original art is
in [visual performance](visual-performance.md).

## Fixed cameras

Each pair uses the same camera position, orientation and field of view at
960 × 540, Medium, clear skies and 0.41 of a day. Both builds visit the same
13 views in order. Measurements include pixel readback and 3 renders
after one warmup. These short samples vary with system load. Triangle counts
include all passes. The coast, summit and harbour views submitted
35.7%, 67.9%, 30.6% fewer triangles respectively.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Coast and neighbouring islands | 922.3 → 822.7 | 1.08 → 1.22 | 232 → 229 | 1,060,213 → 681,835 | 22 → 24 | 75.35 → 67.15 |
| Lone Peak summit | 719.7 → 634.4 | 1.39 → 1.58 | 116 → 112 | 888,992 → 285,504 | 86 → 88 | 33.00 → 24.15 |
| Harbour Town aerial | 2351.8 → 2196.7 | 0.43 → 0.46 | 259 → 259 | 1,231,515 → 854,563 | 22 → 24 | 64.68 → 56.50 |
| Lone Peak jungle | 2302.7 → 2185.6 | 0.43 → 0.46 | 177 → 177 | 1,180,482 → 633,117 | 86 → 88 | 32.39 → 23.42 |
| Market Street | 2464.7 → 2245.5 | 0.41 → 0.45 | 273 → 273 | 1,334,994 → 940,029 | 37 → 39 | 77.93 → 71.19 |
| Shopfronts | 1770.4 → 1693.8 | 0.56 → 0.59 | 223 → 219 | 1,430,395 → 834,815 | 84 → 86 | 83.02 → 74.79 |
| Farmland | 769.0 → 762.3 | 1.30 → 1.31 | 83 → 82 | 428,302 → 319,246 | 86 → 88 | 8.66 → 8.66 |

Mesh MiB counts unique buffers on visible scene objects, including the extra
indices used to draw across the angle boundary. It excludes driver overhead,
skeletons, render targets and textures. The generated 512 × 128 tree sheet
with mipmaps and 1024 × 1024 single-channel shade map together need about
1.33 MiB. Texture counts include retained resources from earlier views.
See the [experiment notes](photorealism-experiment.md) for reproduction.

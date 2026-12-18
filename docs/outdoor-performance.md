# Sunset Cay outdoor comparison

Each pair compares the previous experimental build (`09c7886`) with the updated
outdoors. Both use all visual categories. Cameras, orientations and fields of view
match. The street and landscape views use the regular capture sequence. Car hire,
the roundabout and the trail use a separate browser session on each build.

The renderer was ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Each view uses Medium at 960 × 540 in clear weather
at 0.41 of a day. Times include pixel readback for 3 renders after one warmup.
Short software renders vary with host load and streaming. Neither target GPU was measured.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Harbour roundabout | 2692.4 → 2534.7 | 0.37 → 0.39 | 179 → 214 | 1,039,049 → 1,015,386 | 36 → 37 | 53.52 → 54.34 |
| Sunset Cay car hire | 2946.4 → 1958.3 | 0.34 → 0.51 | 185 → 212 | 964,540 → 955,798 | 36 → 37 | 44.69 → 45.82 |
| Market Street | 2442.9 → 2464.7 | 0.41 → 0.41 | 231 → 273 | 1,394,412 → 1,334,994 | 36 → 37 | 77.32 → 77.93 |
| Balconies and signs | 2388.9 → 1770.4 | 0.42 → 0.56 | 189 → 223 | 1,489,436 → 1,430,395 | 83 → 84 | 82.65 → 83.02 |
| Street lamp | 2616.6 → 2153.9 | 0.38 → 0.46 | 223 → 261 | 1,507,627 → 1,456,813 | 83 → 84 | 82.71 → 83.07 |
| Harbour Town aerial | 2528.0 → 2351.8 | 0.40 → 0.43 | 216 → 259 | 1,301,691 → 1,231,515 | 21 → 22 | 64.41 → 64.68 |
| Lone Peak jungle | 2587.9 → 2302.7 | 0.39 → 0.43 | 137 → 177 | 1,237,284 → 1,180,482 | 85 → 86 | 33.52 → 32.39 |
| Trail hillside | 2361.2 → 2147.1 | 0.42 → 0.47 | 118 → 153 | 891,456 → 935,934 | 38 → 39 | 29.88 → 29.79 |
| Hire car | 1455.5 → 1287.4 | 0.69 → 0.78 | 137 → 152 | 1,026,235 → 1,013,345 | 83 → 84 | 62.12 → 62.95 |

Counts include all render passes and textures retained from earlier views. Mesh MiB
estimates visible geometry buffers and excludes textures, driver overhead, skeletons
and render targets. The shared 1024 × 1024 plant texture adds approximately 5.33 MiB
with RGBA8 mipmaps. The shadows and ferns reuse that texture.

See the [full comparison](visual-performance.md) for live frame times, startup and
storage compared with the original art. The [experiment notes](photorealism-experiment.md)
describe how to reproduce these captures.

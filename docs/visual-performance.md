# Pocket City visual performance

All pairs show original → experimental. The browser reported ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver).
**These are software rendering measurements.** The Ryzen 5 5500U’s integrated Radeon and the MacBook Air M3 remain untested.

## Live game at spawn

With a 480 × 270 viewport on Low (75% render scale), the game ran 10 warmup frames followed by 100 timed frames in the new world.
Each step advances the full simulation by 1/60 second, renders the stationary starting view and waits
for a pixel readback. The camera matched on the last frame. The 1% low is the reciprocal of the mean
duration of the slowest 1% of frames. At this sample size a single stall determines that figure.

| Mean ms | Mean FPS | 1% low FPS | Last frame calls |
|---|---|---|---|
| 269.7 → 327.8 | 3.71 → 3.05 | 2.61 → 2.42 | 103 → 100 |

## Matched scenes

The new world ran at 960 × 540 on Medium with the clock at 0.41 of a day, rain and fog off.
The capture script warms up once, then times 3 renders per frozen view.
The report generator checks camera positions, rotations and fields of view for exact equality.
Times include synchronous WebGL readback. FPS is 1000 divided by mean milliseconds.
These short samples are diagnostic. Streaming work, shader compilation, host load and the
software renderer introduce variability. The aerial views also show the existing distance transitions.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Market Street portrait | 1614.7 → 2145.3 | 0.62 → 0.47 | 211 → 223 | 1,297,358 → 1,540,221 | 17 → 49 | 64.05 → 79.30 |
| Full player model | 1746.0 → 2265.4 | 0.57 → 0.44 | 198 → 205 | 1,232,636 → 1,488,610 | 17 → 49 | 64.09 → 79.37 |
| Three nearby adults | 1815.7 → 2220.2 | 0.55 → 0.45 | 185 → 228 | 1,100,064 → 1,386,142 | 17 → 79 | 64.01 → 79.70 |
| Market Street | 1619.0 → 2299.4 | 0.62 → 0.43 | 238 → 231 | 1,265,802 → 1,371,885 | 16 → 33 | 62.50 → 75.35 |
| Harbour façades | 1658.9 → 1809.4 | 0.60 → 0.55 | 177 → 192 | 1,267,249 → 1,440,175 | 18 → 80 | 66.18 → 79.85 |
| Street lamp | 1925.8 → 2038.4 | 0.52 → 0.49 | 211 → 226 | 1,282,543 → 1,460,255 | 18 → 80 | 66.20 → 79.90 |
| Hire car | 1246.5 → 1278.4 | 0.80 → 0.78 | 141 → 141 | 944,806 → 1,035,410 | 18 → 80 | 51.48 → 60.34 |
| Lone Peak jungle | 1771.4 → 3005.2 | 0.56 → 0.33 | 137 → 137 | 1,143,630 → 1,280,526 | 18 → 82 | 33.03 → 33.57 |
| Summit outlook | 691.1 → 742.3 | 1.45 → 1.35 | 89 → 89 | 980,276 → 981,980 | 18 → 82 | 35.69 → 35.97 |
| Harbour Town aerial | 1738.9 → 2207.0 | 0.58 → 0.45 | 219 → 219 | 1,070,342 → 1,243,262 | 16 → 18 | 50.91 → 62.85 |
| Neighbouring islands | 677.1 → 894.1 | 1.48 → 1.12 | 196 → 196 | 996,452 → 1,106,029 | 16 → 18 | 59.56 → 72.78 |
| Farmland | 679.0 → 725.8 | 1.47 → 1.38 | 82 → 83 | 381,214 → 428,302 | 18 → 82 | 9.07 → 8.66 |
| Cereal field | 724.2 → 857.2 | 1.38 → 1.17 | 90 → 91 | 574,977 → 756,714 | 18 → 82 | 16.84 → 17.55 |

Calls and triangles cover the frame's render passes. Texture counts include allocations retained
from earlier views. Mesh MiB estimates GPU buffer storage by counting distinct underlying buffers for
visible scene geometry and instances once. Some may be culled or masked. This excludes texture
storage, render targets, skeleton textures and driver overhead. Total GPU memory was unavailable.

## Storage and startup

- Added local art totals 6,954,918 bytes (6.63 MiB) across 7 files. The base game generated these visuals in code.
- The build also includes 8.45 MiB of script wrappers for offline file access. HTTP loads the raw GLBs. Each session uses one delivery path. Surface JPEGs are inlined in the game bundle even with the flags off.
- First observation of world readiness took 9.36 → 14.10 seconds. World and character promise completion took 9.36 → 14.10 seconds. Each is a single navigation from a fresh browser. Loading overlaps world generation.

See [the experiment notes](photorealism-experiment.md) for reproduction and interpretation.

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
| 268.9 → 324.9 | 3.72 → 3.08 | 2.37 → 2.13 | 103 → 107 |

## Matched scenes

The new world ran at 960 × 540 on Medium with the clock at 0.41 of a day, rain and fog off.
The capture script warms up once, then times 3 renders per frozen view.
The report generator checks camera positions, rotations and fields of view for exact equality.
Times include synchronous WebGL readback. FPS is 1000 divided by mean milliseconds.
These short samples are diagnostic. Streaming work, shader compilation, host load and the
software renderer introduce variability. The aerial views also show the existing distance transitions.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Market Street portrait | 1614.7 → 2199.3 | 0.62 → 0.45 | 211 → 255 | 1,297,358 → 922,544 | 17 → 55 | 64.05 → 73.64 |
| Full player model | 1746.0 → 2250.5 | 0.57 → 0.44 | 198 → 231 | 1,232,636 → 849,460 | 17 → 55 | 64.09 → 73.71 |
| Three nearby adults | 1815.7 → 2318.6 | 0.55 → 0.43 | 185 → 256 | 1,100,064 → 815,434 | 17 → 85 | 64.01 → 74.04 |
| Market Street | 1619.0 → 2245.5 | 0.62 → 0.45 | 238 → 273 | 1,265,802 → 940,029 | 16 → 39 | 62.50 → 71.19 |
| Harbour façades | 1658.9 → 1693.8 | 0.60 → 0.59 | 177 → 219 | 1,267,249 → 834,815 | 18 → 86 | 66.18 → 74.79 |
| Street lamp | 1925.8 → 1999.5 | 0.52 → 0.50 | 211 → 261 | 1,282,543 → 892,771 | 18 → 86 | 66.20 → 74.84 |
| Hire car | 1246.5 → 1302.9 | 0.80 → 0.77 | 141 → 151 | 944,806 → 503,591 | 18 → 86 | 51.48 → 54.92 |
| Lone Peak jungle | 1771.4 → 2185.6 | 0.56 → 0.46 | 137 → 177 | 1,143,630 → 633,117 | 18 → 88 | 33.03 → 23.42 |
| Summit outlook | 691.1 → 634.4 | 1.45 → 1.58 | 89 → 112 | 980,276 → 285,504 | 18 → 88 | 35.69 → 24.15 |
| Harbour Town aerial | 1738.9 → 2196.7 | 0.58 → 0.46 | 219 → 259 | 1,070,342 → 854,563 | 16 → 24 | 50.91 → 56.50 |
| Neighbouring islands | 677.1 → 822.7 | 1.48 → 1.22 | 196 → 229 | 996,452 → 681,835 | 16 → 24 | 59.56 → 67.15 |
| Farmland | 679.0 → 762.3 | 1.47 → 1.31 | 82 → 82 | 381,214 → 319,246 | 18 → 88 | 9.07 → 8.66 |
| Cereal field | 724.2 → 792.1 | 1.38 → 1.26 | 90 → 90 | 574,977 → 437,734 | 18 → 88 | 16.84 → 15.53 |

Calls and triangles cover the frame's render passes. Texture counts include allocations retained
from earlier views. Mesh MiB estimates GPU buffer storage by counting distinct underlying buffers for
visible scene geometry and instances once. Some may be culled or masked. This excludes texture
storage, render targets, skeleton textures and driver overhead. Total GPU memory was unavailable.

## Storage and startup

- Added local art totals 6,954,918 bytes (6.63 MiB) across 7 files. The base game generated these visuals in code.
- The build also includes 8.45 MiB of script wrappers for offline file access. HTTP loads the raw GLBs. Each session uses one delivery path. Surface JPEGs are inlined in the game bundle even with the flags off.
- First observation of world readiness took 9.36 → 15.85 seconds. World and character promise completion took 9.36 → 15.85 seconds. Each is a single navigation from a fresh browser. Loading overlaps world generation.

See [the experiment notes](photorealism-experiment.md) for reproduction and interpretation.

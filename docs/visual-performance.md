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
| 276.8 → 370.5 | 3.61 → 2.70 | 2.51 → 1.65 | 103 → 107 |

## Matched scenes

The new world ran at 960 × 540 on Medium with the clock at 0.41 of a day, rain and fog off.
The capture script warms up once, then times 3 renders per frozen view.
The report generator checks camera positions, rotations and fields of view for exact equality.
Times include synchronous WebGL readback. FPS is 1000 divided by mean milliseconds.
These short samples are diagnostic. Streaming work, shader compilation, host load and the
software renderer introduce variability. The aerial views also show the existing distance transitions.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Market Street portrait | 1614.7 → 2106.6 | 0.62 → 0.47 | 211 → 256 | 1,297,358 → 1,496,470 | 17 → 53 | 64.05 → 81.87 |
| Full player model | 1746.0 → 2311.6 | 0.57 → 0.43 | 198 → 236 | 1,232,636 → 1,469,953 | 17 → 53 | 64.09 → 81.94 |
| Three nearby adults | 1815.7 → 2236.7 | 0.55 → 0.45 | 185 → 256 | 1,100,064 → 1,338,381 | 17 → 83 | 64.01 → 82.27 |
| Market Street | 1619.0 → 2464.7 | 0.62 → 0.41 | 238 → 273 | 1,265,802 → 1,334,994 | 16 → 37 | 62.50 → 77.93 |
| Harbour façades | 1658.9 → 1770.4 | 0.60 → 0.56 | 177 → 223 | 1,267,249 → 1,430,395 | 18 → 84 | 66.18 → 83.02 |
| Street lamp | 1925.8 → 2153.9 | 0.52 → 0.46 | 211 → 261 | 1,282,543 → 1,456,813 | 18 → 84 | 66.20 → 83.07 |
| Hire car | 1246.5 → 1287.4 | 0.80 → 0.78 | 141 → 152 | 944,806 → 1,013,345 | 18 → 84 | 51.48 → 62.95 |
| Lone Peak jungle | 1771.4 → 2302.7 | 0.56 → 0.43 | 137 → 177 | 1,143,630 → 1,180,482 | 18 → 86 | 33.03 → 32.39 |
| Summit outlook | 691.1 → 719.7 | 1.45 → 1.39 | 89 → 116 | 980,276 → 888,992 | 18 → 86 | 35.69 → 33.00 |
| Harbour Town aerial | 1738.9 → 2351.8 | 0.58 → 0.43 | 219 → 259 | 1,070,342 → 1,231,515 | 16 → 22 | 50.91 → 64.68 |
| Neighbouring islands | 677.1 → 922.3 | 1.48 → 1.08 | 196 → 232 | 996,452 → 1,060,213 | 16 → 22 | 59.56 → 75.35 |
| Farmland | 679.0 → 769.0 | 1.47 → 1.30 | 82 → 83 | 381,214 → 428,302 | 18 → 86 | 9.07 → 8.66 |
| Cereal field | 724.2 → 820.7 | 1.38 → 1.22 | 90 → 91 | 574,977 → 756,645 | 18 → 86 | 16.84 → 17.55 |

Calls and triangles cover the frame's render passes. Texture counts include allocations retained
from earlier views. Mesh MiB estimates GPU buffer storage by counting distinct underlying buffers for
visible scene geometry and instances once. Some may be culled or masked. This excludes texture
storage, render targets, skeleton textures and driver overhead. Total GPU memory was unavailable.

## Storage and startup

- Added local art totals 6,954,918 bytes (6.63 MiB) across 7 files. The base game generated these visuals in code.
- The build also includes 8.45 MiB of script wrappers for offline file access. HTTP loads the raw GLBs. Each session uses one delivery path. Surface JPEGs are inlined in the game bundle even with the flags off.
- First observation of world readiness took 9.36 → 12.64 seconds. World and character promise completion took 9.36 → 12.64 seconds. Each is a single navigation from a fresh browser. Loading overlaps world generation.

See [the experiment notes](photorealism-experiment.md) for reproduction and interpretation.

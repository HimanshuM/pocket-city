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
| 386.8 → 425.1 | 2.59 → 2.35 | 1.46 → 0.69 | 103 → 100 |

## Matched scenes

The new world ran at 960 × 540 on Medium with the clock at 0.41 of a day, rain and fog off.
The capture script warms up once, then times 3 renders per frozen view.
The report generator checks camera positions, rotations and fields of view for exact equality.
Times include synchronous WebGL readback. FPS is 1000 divided by mean milliseconds.
These short samples are diagnostic. Streaming work, shader compilation, host load and the
software renderer introduce variability. The aerial views also show the existing distance transitions.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Market Street portrait | 1614.7 → 2551.1 | 0.62 → 0.39 | 211 → 223 | 1,297,358 → 1,563,268 | 17 → 52 | 64.05 → 81.60 |
| Full player model | 1746.0 → 2737.9 | 0.57 → 0.37 | 198 → 203 | 1,232,636 → 1,522,995 | 17 → 52 | 64.09 → 81.66 |
| Three nearby adults | 1815.7 → 2561.3 | 0.55 → 0.39 | 185 → 225 | 1,100,064 → 1,411,727 | 17 → 82 | 64.01 → 81.99 |
| Market Street | 1619.0 → 2442.9 | 0.62 → 0.41 | 238 → 231 | 1,265,802 → 1,394,412 | 16 → 36 | 62.50 → 77.32 |
| Harbour façades | 1658.9 → 2388.9 | 0.60 → 0.42 | 177 → 189 | 1,267,249 → 1,489,436 | 18 → 83 | 66.18 → 82.65 |
| Street lamp | 1925.8 → 2616.6 | 0.52 → 0.38 | 211 → 223 | 1,282,543 → 1,507,627 | 18 → 83 | 66.20 → 82.71 |
| Hire car | 1246.5 → 1455.5 | 0.80 → 0.69 | 141 → 137 | 944,806 → 1,026,235 | 18 → 83 | 51.48 → 62.12 |
| Lone Peak jungle | 1771.4 → 2587.9 | 0.56 → 0.39 | 137 → 137 | 1,143,630 → 1,237,284 | 18 → 85 | 33.03 → 33.52 |
| Summit outlook | 691.1 → 878.8 | 1.45 → 1.14 | 89 → 87 | 980,276 → 981,020 | 18 → 85 | 35.69 → 35.61 |
| Harbour Town aerial | 1738.9 → 2528.0 | 0.58 → 0.40 | 219 → 216 | 1,070,342 → 1,301,691 | 16 → 21 | 50.91 → 64.41 |
| Neighbouring islands | 677.1 → 1029.7 | 1.48 → 0.97 | 196 → 198 | 996,452 → 1,108,220 | 16 → 21 | 59.56 → 74.48 |
| Farmland | 679.0 → 844.8 | 1.47 → 1.18 | 82 → 83 | 381,214 → 428,302 | 18 → 85 | 9.07 → 8.66 |
| Cereal field | 724.2 → 1139.5 | 1.38 → 0.88 | 90 → 91 | 574,977 → 764,817 | 18 → 85 | 16.84 → 17.55 |

Calls and triangles cover the frame's render passes. Texture counts include allocations retained
from earlier views. Mesh MiB estimates GPU buffer storage by counting distinct underlying buffers for
visible scene geometry and instances once. Some may be culled or masked. This excludes texture
storage, render targets, skeleton textures and driver overhead. Total GPU memory was unavailable.

## Storage and startup

- Added local art totals 6,954,918 bytes (6.63 MiB) across 7 files. The base game generated these visuals in code.
- The build also includes 8.45 MiB of script wrappers for offline file access. HTTP loads the raw GLBs. Each session uses one delivery path. Surface JPEGs are inlined in the game bundle even with the flags off.
- First observation of world readiness took 9.36 → 12.47 seconds. World and character promise completion took 9.36 → 12.47 seconds. Each is a single navigation from a fresh browser. Loading overlaps world generation.

See [the experiment notes](photorealism-experiment.md) for reproduction and interpretation.

# People of Harbour Town

Each pair compares `1bb53a4` with the pedestrian wardrobe update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day. Both builds
finish loading distant terrain before each measurement. Both farm views wait for the vegetation queue to finish.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| New faces on Market Street | 2408.4 → 2463.9 | 0.42 → 0.41 | 248 → 248 | 763,998 → 803,818 | 102 → 140 | 104.44 → 105.83 |
| Shirts and jackets | 2087.3 → 2359.3 | 0.48 → 0.42 | 213 → 213 | 685,867 → 685,471 | 109 → 140 | 104.41 → 105.26 |
| Walking poses | 2081.3 → 2438.7 | 0.48 → 0.41 | 267 → 267 | 843,423 → 882,695 | 109 → 140 | 105.26 → 105.89 |
| Afternoon by the bookshop | 2209.2 → 2123.0 | 0.45 → 0.47 | 213 → 213 | 685,319 → 699,763 | 109 → 140 | 104.50 → 105.51 |
| Across the road | 1943.4 → 2004.6 | 0.51 → 0.50 | 196 → 196 | 621,492 → 623,976 | 109 → 140 | 102.91 → 102.95 |
| Waiting at the kerb | 2756.9 → 3375.9 | 0.36 → 0.30 | 260 → 260 | 1,043,640 → 1,082,596 | 95 → 140 | 105.46 → 105.82 |
| By the bike shop | 2721.9 → 3167.9 | 0.37 → 0.32 | 224 → 224 | 660,913 → 677,429 | 93 → 93 | 102.50 → 102.82 |
| Neighbouring islands | 1037.2 → 1138.4 | 0.96 → 0.88 | 187 → 187 | 610,734 → 624,990 | 32 → 32 | 99.99 → 100.03 |
| Harbour Town from the summit | 695.1 → 772.3 | 1.44 → 1.29 | 100 → 100 | 257,825 → 258,689 | 94 → 94 | 26.89 → 26.91 |
| Harbour Town aerial | 2808.3 → 3246.9 | 0.36 → 0.31 | 234 → 234 | 839,991 → 854,679 | 32 → 32 | 87.51 → 87.56 |
| Market Street | 2550.0 → 2936.0 | 0.39 → 0.34 | 237 → 237 | 860,763 → 876,315 | 47 → 47 | 101.29 → 101.33 |
| Market Street portrait | 2512.9 → 2799.1 | 0.40 → 0.36 | 252 → 252 | 968,876 → 983,888 | 62 → 62 | 102.17 → 102.22 |
| Lone Peak jungle | 2373.1 → 2718.9 | 0.42 → 0.37 | 158 → 158 | 558,361 → 559,225 | 94 → 94 | 29.66 → 29.68 |
| Farmland | 922.1 → 1182.3 | 1.08 → 0.85 | 86 → 86 | 359,988 → 360,852 | 94 → 94 | 16.22 → 16.24 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
2079.1 to 2337.6 ms. The browser first reported world
readiness at 15.10 → 14.09 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 408.6 → 403.8 | 2.45 → 2.48 | 1.76 → 2.08 | 109 → 109 | 403,574 → 414,176 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The three additional adult GLBs occupy 4.79 MiB and the
offline wrappers occupy 6.39 MiB. A session uses one copy.
Geometry and maps are shared across each model's skeleton pool.
The three models contain 24 maps with 6,881,280 pixels in total.
If all are resident as RGBA8 with mipmaps, they use about 35 MiB.
The detailed character limits remain one, three and six on Low, Medium and High.
Close-up groups and the distant row are staged to compare the same positions.
The crossing and normal street views use the simulation. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

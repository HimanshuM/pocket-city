# Market Street paving and visibility

Each pair compares `e580c52` with the pavement and visibility update.
The new world uses all experimental artwork on Medium at 960 × 540.
The script checks camera positions, orientations, fields of view and times.
The clock is set to 0.41 of a clear day or 0.743 at dusk. Both builds
finish loading distant terrain before each measurement. Both farm views wait for the vegetation queue to finish.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Walking Market Street | 1987.0 → 2141.8 | 0.50 → 0.47 | 198 → 198 | 881,813 → 817,596 | 65 → 65 | 102.94 → 103.41 |
| Bookshop frontage | 2224.3 → 2248.0 | 0.45 → 0.44 | 241 → 241 | 1,044,306 → 975,245 | 102 → 102 | 102.51 → 102.98 |
| Pedestrian crossing | 2661.5 → 2428.9 | 0.38 → 0.41 | 261 → 260 | 1,123,916 → 1,017,992 | 102 → 102 | 104.33 → 104.80 |
| Kerb and pavers | 2029.8 → 2071.3 | 0.49 → 0.48 | 219 → 219 | 927,334 → 849,983 | 65 → 65 | 103.00 → 103.47 |
| Under the awnings | 2273.8 → 2388.9 | 0.44 → 0.42 | 219 → 218 | 1,052,389 → 952,036 | 102 → 102 | 102.54 → 103.01 |
| Market Street at dusk | 2313.6 → 2338.3 | 0.43 → 0.43 | 225 → 225 | 941,631 → 886,330 | 102 → 102 | 103.15 → 103.62 |
| Bakery delivery yard | 2249.8 → 2403.6 | 0.44 → 0.42 | 240 → 240 | 1,072,586 → 1,017,097 | 64 → 64 | 102.32 → 102.79 |
| Neighbouring islands | 832.8 → 1072.1 | 1.20 → 0.93 | 187 → 187 | 726,742 → 610,734 | 32 → 32 | 99.52 → 99.99 |
| Harbour Town from the summit | 601.9 → 649.2 | 1.66 → 1.54 | 114 → 114 | 306,739 → 306,739 | 64 → 64 | 26.89 → 26.89 |
| Harbour Town aerial | 2273.5 → 2526.1 | 0.44 → 0.40 | 234 → 234 | 891,566 → 839,991 | 32 → 32 | 87.04 → 87.51 |
| Market Street | 2213.8 → 2434.5 | 0.45 → 0.41 | 237 → 237 | 911,210 → 860,763 | 47 → 47 | 100.82 → 101.29 |
| Market Street portrait | 2020.6 → 2104.1 | 0.49 → 0.48 | 252 → 252 | 1,020,616 → 968,876 | 62 → 62 | 101.70 → 102.17 |
| Lone Peak jungle | 2288.9 → 1992.6 | 0.44 → 0.50 | 151 → 151 | 521,987 → 521,987 | 64 → 64 | 29.60 → 29.60 |
| Farmland | 768.9 → 795.0 | 1.30 → 1.26 | 79 → 79 | 284,302 → 284,302 | 64 → 64 | 16.22 → 16.22 |

After one warmup, each view ran 2 timed renders with
synchronous readback. Weighting each view equally, mean time went from
1910.0 to 1971.0 ms. The browser first reported world
readiness at 11.55 → 12.26 seconds, one navigation each.

## Live game on Low

The camera at car hire matched after 10 warmup and 100 timed frames per build
at 480 × 270 and 75% render scale. Each step simulates 1/60 second and waits
for a pixel readback. One slow frame determines the 1% low.

| Mean ms | Mean FPS | 1% low FPS | Final calls | Final triangles |
|---|---|---|---|---|
| 329.8 → 344.9 | 3.03 → 2.90 | 2.50 → 1.90 | 109 → 109 | 422,256 → 402,028 |

The browser used ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). Software timings vary with host load, shader
compilation and streaming. These tests do not measure frame rates on the
integrated Radeon or the M3.

## Resources

The paving uses the existing surface shader and the planters share the garden textures. The renderer keeps a CPU copy of the variable index ranges for town details. Mesh MiB counts the visible GPU buffers, including geometry skipped on this frame. The update adds no downloads or render passes. Triangle
counts include all passes, and mesh sizes cover distinct visible geometry
buffers. The texture count includes previously visited scenes. Total GPU
allocation was unavailable. See the [experiment notes](photorealism-experiment.md)
for limitations and reproduction steps.

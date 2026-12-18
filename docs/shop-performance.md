# Harbour Town and Lone Peak

Each pair compares the previous visual experiment (`5360278`) with the new interiors,
wall finishes and vegetation. All seven visual categories were enabled on both builds.
The renderer was ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). These are software measurements. The two reference
GPUs remain untested.

Each scene uses a fixed 960 × 540 camera on Medium with clear weather at 0.41 of a day.
We took one warmup frame and 3 timed samples with pixel readback.
The shop interiors, other close-ups and main views each start their own browser session
in the same order for both builds. Camera positions, rotations and fields of view match.
Streaming, shader compilation and host load can still affect the results.

| View | Mean ms | Render FPS | Calls | Triangles | Textures | Mesh MiB |
|---|---|---|---|---|---|---|
| Harbour café | 1453.7 → 1436.7 | 0.69 → 0.70 | 180 → 178 | 897,193 → 882,826 | 63 → 65 | 40.74 → 39.62 |
| Bookshop | 997.1 → 966.2 | 1.00 → 1.03 | 148 → 144 | 788,258 → 767,072 | 63 → 65 | 47.98 → 45.14 |
| Bakery counter | 2247.3 → 2254.5 | 0.44 → 0.44 | 221 → 215 | 1,613,033 → 1,477,786 | 63 → 65 | 82.31 → 76.50 |
| Cycle shop window | 2382.9 → 2673.1 | 0.42 → 0.37 | 162 → 154 | 1,490,739 → 1,280,701 | 21 → 23 | 89.86 → 81.23 |
| Harbour façades | 1970.3 → 2388.9 | 0.51 → 0.42 | 193 → 189 | 1,578,426 → 1,489,436 | 81 → 83 | 90.11 → 82.65 |
| Market Street | 2416.1 → 2442.9 | 0.41 → 0.41 | 233 → 231 | 1,587,303 → 1,394,412 | 34 → 36 | 85.29 → 77.32 |
| Forest floor | 1634.0 → 2393.3 | 0.61 → 0.42 | 110 → 110 | 934,173 → 878,865 | 18 → 18 | 28.69 → 28.59 |
| Lone Peak jungle | 2663.6 → 2587.9 | 0.38 → 0.39 | 137 → 137 | 1,290,912 → 1,237,284 | 83 → 85 | 33.62 → 33.52 |
| Lone Peak palm | 1520.0 → 1829.2 | 0.66 → 0.55 | 101 → 101 | 864,465 → 815,433 | 18 → 18 | 30.99 → 30.67 |

Calls and triangles count every pass. Texture counts include earlier scenes in the
session. Mesh storage estimates visible buffers, excluding textures, render targets,
skeletons and driver overhead. The new shop artwork uses a 2048 × 1024 shared texture
and a 512 × 512 single-channel floor shade map. They require approximately 10.9 MiB
including mipmaps on the artwork, assuming 8-bit channels. Actual GPU allocations
were unavailable. All new artwork is generated locally without additional downloads.

The [full comparison](visual-performance.md) includes the live 100-frame test against
the original game, loading times and storage. See the [experiment notes](photorealism-experiment.md)
for reproduction and limitations.

# Shadow rendering on Sunset Cay

[Replay the camera move](../screenshots/fidelity/shadows/index.html) or compare
[Market Street](../screenshots/fidelity/shadows/high.png),
[the player](../screenshots/fidelity/shadows/highPerson.png),
[boot contact](../screenshots/fidelity/shadows/highFeet.png) and
[road markings](../screenshots/fidelity/shadows/highCrossing.png).
The gallery uses the same camera transforms, lens and game clock on
both builds. The test recreates the reported conditions on Market Street.

## What caused the lines

**Shadows** controls two effects. The sun projects shadow maps. With the
experimental lighting, WebGL 2 and Film look active, the final pass
also compares nearby screen depths to darken contact points.

In the unmodified build (`ec52588`), disabling just the directional
maps left the stripes on shaded pavement, bodywork and clothing.
Disabling only the screen-space term removed them. Rounding the
sample offsets to whole pixels left the bands in place. Changing only
the precision of the scene depth sampler cleared them on the Radeon.

The resolved depth texture has 24 depth bits, but the old sampler
had no precision qualifier. The reduced precision of the sampled
value turned slopes into steps. Reconstructing view distance magnified
the steps, and the contact filter mistook each step for a crease.
`js/lighting.js` now uses a high-precision depth sampler. It also
accounts for local slope when suppressing small depth differences,
starting at 16 mm of relief. This keeps contact shading around shoes,
kerbs and clothing without a dark outline on thin paint.

A separate test on the crossing showed a dark shadow beneath the white
stripes even with contact shading off. The game draws paint slightly
above the road to avoid depth conflicts. The prop depth shader in
`js/surface.js` now skips those marked faces. They still receive
shadows. The road, paint geometry and materials in the colour pass
are unchanged.

## Directional shadows

One directional light supplies sunlight or moonlight. On **High** a
second light points the same way with zero intensity. It supplies the
closer map. Both orthographic cameras track the focus at a distance
of 160 m, with near and far planes at 1 and 420 m. This leaves 159 m
towards the light and 260 m behind the focus, including height changes
and offscreen casters. The original depth range was sufficient in the
tested views. Map width controls the detail on the ground.

| Setting | Map width | Resolution | Metres per texel | Depth offset | Normal offset |
|---|---:|---:|---:|---:|---:|
| High close | 48 m | 2048² | 0.0234 | 11.7 mm | 7.5 mm |
| High wide | 180 m | 2048² | 0.0879 | 43.9 mm | 28.1 mm |
| Low | 112 m | 1024² | 0.1094 | 54.7 mm | 32 mm |

The old close-map depth offset was 83.8 mm, with a 15 mm normal
offset. The wide map used 71.2 mm and 32 mm in experimental lighting.
`fitShadowBias` now converts half a texel to a negative fraction of
the camera depth range. The normal offset is 0.32 texels in world
units. Both are capped. Low exchanges some distance for a sharper
silhouette with its existing map, previously 180 m across.

- `js/daynight.js` snaps both projections in the light's right and up
  directions, using the active map dimensions. The close centre stays
  eight metres ahead of the player. The sun direction still changes
  continuously with game time.
- `js/renderer.js` keeps Three.js r128 soft percentage-closer filtering.
  Both Lambert shadow masks and per-fragment directional lighting use
  the same visibility. Only the overlap needs both filtered samples.
  The close map blends into the wide one over 4.8 m. The outer map
  fades over roughly its last 10% of width on each side. These are
  distances in the light's projection, so ground distances vary.
- The player and pedestrians keep casting and receiving shadows with
  their skinned meshes. The existing slope compensation for front-face
  props, cutouts for foliage and railings, wind deformation and the
  vehicle cabin's adjusted lookup all remain active.

## Why keep the two maps

Coverage follows the player, so enlarging the world doesn't require
enlarging the textures. High keeps two fixed-size maps and Low one.
The official Three.js r128 add-on in `examples/jsm/csm/CSM.js` splits
the camera frustum and creates a directional light per split.
Its `CSMShader.js` replaces lighting chunks and selects cascades by
view depth. Adopting it here would also require integrating the
game's Lambert shadow mask, summed light colours and shared main-view
shadows in mirrors and reflections. The observed precision problem
occurs after the light passes. The existing two-map system gives
close detail and continuous transitions within the current pass budget.
The add-on was reviewed against the installed source and was not installed
as an additional renderer.

## Verification against `ec52588`

The test reads pixels on the rendered frame, then turns off only
screen-space contact and reads the same pixels again. On High, 31.4%
of the wall patch, 16.7% of the pavement, 13.3% of the asphalt and
1.4% of the bonnet were darkened by more than four green-channel
levels before the fix. Afterward none of those samples exceeded the
threshold on either setting. The test also checks shadow contrast
beside the shoe and the absence of a dark rim below the stop line.

With the clock frozen, the camera and focus moved over a repeated
path. Projection of a fixed world point stayed aligned within 0.001
texel of a whole-texel translation on both settings. In a separate
test the camera stayed still and the wide map moved across a shaded
patch. Its brightness previously jumped in one step. It now transitions
through intermediate levels on both settings. The replay includes
24 positions. These tests cover camera movement at fixed sun angles.
They don't measure a full day of moving shadows or all weather states.

### Performance on the Radeon

Chromium ran on AMD Radeon Graphics (radeonsi Renoir) through ANGLE
and OpenGL ES 3.2 at 1280 × 720. The renderer draws a fixed game
state on Market Street with a moving camera. Each result covers 100
frames after a full 48-frame warm-up, including a synchronous pixel
readback. The slowest frame supplies the 1% low. Image encoding and
world simulation are outside the timed loop. The figures below are
from one paired run and will vary with device load.

| Shadow setting | Average FPS before → after | 1% low FPS | Mean frame time |
|---|---:|---:|---:|
| High with High reflections | 32.76 → 32.75 | 27.17 → 27.10 | 30.53 → 30.53 ms |
| High with reflections off | 33.79 → 34.31 | 30.58 → 31.25 | 29.59 → 29.15 ms |
| Low with reflections off | 42.42 → 44.18 | 31.95 → 41.49 | 23.57 → 22.64 ms |

For the matched street image with reflections off, High held at 281
draw calls and 1,678,185 triangles. Low went from 232 to 209 calls
and 1,261,969 to 1,207,121 triangles. The smaller Low area culls more
distant casters. High retained both 2048² maps and Low retained one
1024² map. No render targets or passes were added. The built script
grew by 1,053 bytes. Scene startup took 13.86 → 14.39 seconds.

### Reproduce locally

Build `ec52588` in a separate worktree and keep that build available.
Use its absolute file URL in the following commands from the updated
checkout. The probe runs the original shader with separate changes
to the two shadow effects, depth precision and sample rounding.

```sh
npm run check
npm run build
export BASELINE=file:///path/to/ec52588/dist/index.html
PROBE=1 PREVIOUS_URL="$BASELINE" node tools/visual-shadows.js
PREVIOUS_URL="$BASELINE" node tools/visual-shadows.js
node tools/visual-shadows.js
```

The tool writes PNG files, frame sequences, JSON reports and the local
gallery under `screenshots/fidelity/shadows/`. Check the renderer name
in the reports when comparing results across machines.

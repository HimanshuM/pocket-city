# Pocket City visual experiment

This is an opt-in first pass on `photorealism-experiment`, starting from `e7beb49`.
The largest changes are visible on the player and nearby adults. The world still has a
stylized appearance, especially from the air.

## Try it

Open `dist/experiment.html` after a build, or run `npm run dev` and use the address Vite
prints with one of these query strings. The graphics preset is still under **O**.

- `?world=new&visuals=all` enables every category, including the new world's crops.
- `?world=new&visuals=original` uses the original artwork, also the default without a visuals flag.
- `?visuals=player,npc,vegetation` enables just those three and keeps the current world.

The game remembers the world selection. Use `?world=old` to return to the original world.
The visual flags only apply to the current URL. They never enter the save.
In the developer console, `pocketCity.forest()` and `pocketCity.summit()` jump to Lone Peak.
The [performance comparison](visual-performance.md) covers all 13 views.

## Where the artwork fits

The game uses Three.js r128 and a Vite classic-script build. World planning and seeded layout
live in `worldplan.js`, `nwworld.js` and the settlement generators. Streaming brings in 80 m
chunks. Builders collect faces into shared buffers in local metres, then submit batches.
The terrain, layout, shop and collision records stay authoritative. Adding details inside
the same builders preserves placements, doors and paths. A separate collision system reads
boxes and vehicle dimensions. It never needs to load a GLB.

The player already has a hierarchy of pose controls. Pedestrians have logical poses written
to eight instanced body parts per crowd. These are useful animation sources for skinned
models. For trees, buildings, fields and cars, fitting parts into the existing instancing,
batching and distance systems preserves the variation and scale of the world.

| Flag | Implementation and coverage |
|---|---|
| `player` | A 38,710-triangle dressed MakeHuman character with an orange shirt, separate hair, face, eyebrows and eyes, fingers and shoes. The 11-joint skin follows the game's blended stride, torso, head, knee, elbow and seated poses. The simulation moves the actor. First person hides the head parts. |
| `npc` | Three adult models with different faces, age, hair, clothing and build. Shirt color selects the variant deterministically. Low, Medium and High allow 1, 3 and 6 nearby detailed adults within 6, 10 and 16 m respectively. Distant people and special poses such as walking-stick users keep the original instances. The crowd comparison stages three adults on Market Street to show the variants together. |
| `vegetation` | Four near tree variants and a bush at Lone Peak use tapered limbs, exposed roots on larger trees, scanned bark and alpha-tested leaf clusters. The original forest grid, wind, distance fade, distant crowns and trunk collisions remain in use. |
| `buildings` | Harbour Town's lot coordinates drive window frames, sills, door panels, handles, eaves, gutters, downpipes, ridge caps and tiled slopes. Plaster detail also applies to matching styles of the shared façade material. Existing shop doors and interiors retain their generator. |
| `street` | Kerb lamps follow the original road placements, with a flared base, curved arm, brace and lens at the existing glow. |
| `vehicles` | Close-range car shells, projector housings, grille bars, mirrors, saloon details and instanced wheels with split spokes and hub hardware. The existing vehicle types, lights, physics, steering and distant meshes remain. |
| `farm` | Existing wheat and barley cells grow instanced stems with grain heads and awns. The field fence uses capped posts, rails and a diagonal brace. Both respect existing placements. |

`js/visuals.js` prioritizes the player and caches one promise per model. The game continues
drawing the procedural body until the replacement loads. A failed load leaves it available.
The crowd pool shares geometry and materials and gives each clone its own skeleton. A small
set of templates and reusable clones remains resident until page unload. Existing chunk
cleanup handles the added batched geometry. HTTP uses local GLBs. The offline build also
emits script wrappers for browsers that restrict local fetches. The surface JPEGs are bundled
locally. No art needs a network connection during play.

The character materials use glTF base color, roughness, masked hair and clothing normal maps
where available. Their output is converted for the existing display-space renderer.
Tree and building scans modulate the game's existing shaded materials. There is no global
lighting, ocean, weather, terrain or post-processing change.

## Reproduce

All required processed art is checked in. For a clean installation with Node 22.13 or newer,
run the following from the project root. The browser tests use Playwright Chromium with SwiftShader.

```sh
npm ci
npx playwright install chromium
npm run check
npm run build
node tools/rig-check.js
node tools/visual-smoke.js
node tools/visual-benchmark.js
GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js before
GAME_URL="file://$PWD/dist/index.html" node tools/visual-check.js after
node tools/visual-report.js
node tools/visual-viewer-check.js
```

The recorded original captures and live baseline used a separate build of `e7beb49`.
The commands above use this branch with original visuals for the baseline. To repeat the
historical comparison against a separate build, set `BASELINE_URL` for the benchmark and
`GAME_URL` for the before capture to that build's index URL. Use the same `SAMPLES` on
both captures to change the number of timed renders. Use a fresh label for partial captures.

The report script verifies asset sizes and SHA-256 hashes, camera matches and benchmark
sample counts. It writes an offline slider gallery at `screenshots/fidelity/comparison.html`
and a tracked Markdown report. PNG files, raw timings and motion sheets live under
`screenshots/fidelity/` in the local workspace. As with the game's other screenshots,
Git ignores these files.

The rig test advances 96 steps covering standing, walking, running, jumping, landing and
sitting. It checks first-person visibility and root drift at sampled frames. The smoke test
compares original and enabled modes in the old world, including a 90-step movement trace,
car entry and exit, save data, the initial camera, building lots and loaded collision boxes.
It also checks vehicle vertices and a failed player request. The new-world benchmark advances
the game loop for 110 frames per build, including warmup.

### Rebuild the art only when needed

Use Python 3.11+ with NumPy and Pillow. The scripts download their public inputs when absent
and regenerate the local files and manifests. The character pack is a large download.
The [art credits](../THIRD_PARTY_ASSETS.md) link to the individual source records.

```sh
python3 -m pip install numpy==2.2.6 Pillow==12.2.0
python3 tools/assets/people.py
python3 tools/assets/surfaces.py
```

## Remaining visual work

1. Test on the integrated Radeon and M3 before changing defaults. The leaf clusters introduce
   substantial overlapping pixels, and the detailed residents raise draw calls on Market Street.
   Profile a lower-cost middle distance for trees and people, then compress and share more textures.
2. Improve character contact on slopes and steps. Feet and fingers lack individual joints, hands
   can look stiff, and clothing can intersect during extreme poses. The checks cover common movements.
   Swimming, every vehicle seat, accessories and all first-person combinations still need review.
3. Add more outfits and a transition between crowd levels. The same three adults recur, and
   appearance can switch abruptly at the distance limit. Specialized crowds retain older artwork.
4. Extend the Lone Peak work to palms, ferns and other regions. Canopy fades still show a dither
   pattern. Distant terrain seams and simplified aerial silhouettes are visible in both builds.
5. Continue with deeper shopfronts, more street furniture, full vehicle bodies, boats, stone
   outcrops, logs and agricultural equipment. Current vehicle and farm changes are concentrated
   on close detail. Grain still looks sparse in places. Buildings and vegetation still use
   the existing material system and lack full physically based sets.

# Third-party art

The character models use the MakeHuman Team’s CC0 1.0 assets. Thank you to the MakeHuman
contributors, including Manuel Bastioni, Data Collection AB, Joel Palmius and Jonas Hauquier.
The credit is voluntary. No attribution is required by CC0.

- [Base mesh and body shape data, pinned revision](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) and [asset license](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md)
- [System pack and individual licenses for skin, eye, eyebrow, hair, clothing and footwear assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html)
- [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)
- [Model inventory, source paths and modifications](docs/character-assets.json)

Only fitted, dressed, triangulated and rigged exports are used by the game.
The runner, visitor and neighbour use the same system pack for their
ponytail, cropped hair and bob. The bob has a shortened fringe.
The [distant crowd atlas](docs/crowd-asset.json) uses the same six CC0 street
models. Run `python3 tools/assets/crowd.py` to regenerate it from the local GLBs.
The generator reads data files directly. No MakeHuman application code is bundled.

## Scanned textures

Poly Haven publishes these textures under CC0 1.0. The individual asset pages
identify the artist and license. The game uses locally resized JPEGs derived from their
1K diffuse maps. Attribution is voluntary.

- [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) by Rob Tuytel on Lone Peak tree trunks
- [Rough Plaster Broken](https://polyhaven.com/a/rough_plaster_broken) by Rob Tuytel on selected building walls
- [Roof Tiles 14](https://polyhaven.com/a/roof_tiles_14) by Rob Tuytel on pitched harbour roofs
- [Rocky Trail](https://polyhaven.com/a/rocky_trail) by Amal Kumar on the trail, roadside verges and exposed rock
- [Forest Ground 05](https://polyhaven.com/a/forest_ground_05) by Charlotte Baglioni on compacted ground
- [Leafy Grass](https://polyhaven.com/a/leafy_grass) by Charlotte Baglioni on island grass and trail margins
- [Texture inventory, download links, sizes and hashes](docs/surface-assets.json)

# China Atlas map artwork

The regional selection geometry in [assets/map.json](assets/map.json) uses the projected, simplified Natural Earth Admin 1 development layer (1:10m, v5.1.2). Route arcs connect cities in sequence. They do not follow actual tracks or roads. Open a navigation provider for street directions.

The shaded background is an offline rendering for this project, independent of the interactive shapes and labels. The source data are provided under [Natural Earth’s public domain terms](https://www.naturalearthdata.com/about/terms-of-use/). Confirm local publication and boundary requirements for every target market before commercial distribution. This preview has no government-issued map review number. For an assessment of distribution or mapping services in China see the [map management regulation](https://xzfg.moj.gov.cn/front/law/detail?LawID=421).

## Regional route maps

[Place locations](src/regionLocations.json) include 122 [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) identifiers (CC0) and 14 manually selected area reference points. Coordinates are rounded, and some entry points differ from the location of a building. Use the Chinese destination and check your ticket before navigating. The numbered dots show travel order, with displaced labels and targets on small screens.

Overnight base data uses [Natural Earth populated places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/) (public domain), [GeoNames](https://www.geonames.org/about.html) via [cities.json](https://github.com/lutangar/cities.json) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), and editorial area selections. The project selects names, translates, rounds and projects points for this map. [Regional routes](src/regionRoutes.json) record the selected bases and coordinates.

## Rebuild the optional terrain asset

Normal builds use the existing JPEG. Rebuilding it is a separate design task.

1. Put [shaded relief](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-shaded-relief/) in `relief/SR_50M.tif` and [cross-blended hypsometric tints](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-cross-blend-hypso/) in `relief/HYP_50M_SR.tif` under a staging folder.
2. Convert the [1:50m physical layers](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) to longitude/latitude GeoJSON feature collections named `land.json`, `lakes.json` and `rivers_lake_centerlines.json` at the top level of the staging folder. Keep all attributes and multipolygon rings.
3. Provide `sharp` and `@napi-rs/canvas` in a local Node tooling environment. Run `node deploy/render-terrain.cjs <staging-folder>` from the source root. The outputs are `assets/terrain.jpg` (3475 × 2140) and [assets/water.json](assets/water.json). The water layer keeps river strokes and lake outlines sharp when the user zooms in. The script inverse-projects terrain onto the same coordinate space as the selection paths.
4. Run the route label tests and inspect coasts, the central plateau, both island regions, city alignment, and zoom on a phone. No source rasters or geolocation requests are needed at runtime.

### Close-up layers

[MapDetail](src/MapDetail.tsx) draws a second, offline layer of generalized land, roads, urban footprints and water over the relief at close zoom. These are orientation aids. The links to navigation apps remain responsible for turn-by-turn directions. Projected pins use leader lines in dense areas. The scale bar and true north are local to the center of the map. Distance labels are great-circle approximations between the stored place coordinates.

To rebuild, take the [Natural Earth v5.1.2 GeoJSON files](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson) named `ne_10m_land.geojson`, `ne_10m_lakes.geojson`, `ne_10m_urban_areas.geojson`, `ne_10m_rivers_lake_centerlines.geojson` and `ne_10m_roads.geojson`. Remove the `ne_10m_` prefix in the staging folder, then run `node deploy/render-context.cjs <staging-folder>`. This emits [the offline detail](assets/mapDetail.json). The script documents the filters, clipping, quantization and grouping. Natural Earth provides these [physical](https://www.naturalearthdata.com/downloads/10m-physical-vectors/) and [cultural](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/) layers in the [public domain](https://www.naturalearthdata.com/about/terms-of-use/).

The app icon and the illustrated mountains, pagoda, bubbles, life ring and travel tools were drawn as project-specific vector graphics. See [the icon](assets/atlas-mark.svg) and [the UI illustrations](src/TravelArt.tsx).

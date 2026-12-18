# China Atlas map artwork

The regional selection geometry in [assets/map.json](assets/map.json) uses the projected, simplified Natural Earth Admin 1 development layer (1:10m, v5.1.2). Route arcs connect cities in sequence. They do not follow actual tracks or roads. Open a navigation provider for street directions.

The shaded background is an offline rendering for this project, independent of the interactive shapes and labels. The source data are provided under [Natural Earth’s public domain terms](https://www.naturalearthdata.com/about/terms-of-use/). Confirm local publication and boundary requirements for every target market before commercial distribution. This preview has no government-issued map review number. For an assessment of distribution or mapping services in China see the [map management regulation](https://xzfg.moj.gov.cn/front/law/detail?LawID=421).

## Rebuild the optional terrain asset

Normal builds use the existing JPEG. Rebuilding it is a separate design task.

1. Put [shaded relief](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-shaded-relief/) in `relief/SR_50M.tif` and [cross-blended hypsometric tints](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-cross-blend-hypso/) in `relief/HYP_50M_SR.tif` under a staging folder.
2. Convert the [1:50m physical layers](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) to longitude/latitude GeoJSON feature collections named `land.json`, `lakes.json` and `rivers_lake_centerlines.json` at the top level of the staging folder. Keep all attributes and multipolygon rings.
3. Provide `sharp` and `@napi-rs/canvas` in a local Node tooling environment. Run `node deploy/render-terrain.cjs <staging-folder>` from the source root. The output is `assets/terrain.jpg` (3475 × 2140). The script inverse-projects terrain onto the same coordinate space as the selection paths.
4. Run the route label tests and inspect coasts, the central plateau, both island regions, city alignment, and zoom on a phone. No source rasters or geolocation requests are needed at runtime.

The app icon and the illustrated mountains, pagoda, bubbles, life ring and travel tools were drawn as project-specific vector graphics. See [the icon](assets/atlas-mark.svg) and [the UI illustrations](src/TravelArt.tsx).

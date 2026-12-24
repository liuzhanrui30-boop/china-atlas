# Discover gesture diagnosis · 首页手势分析

## Capture on the review PC · 本地测量

Use an idle machine. Run each command separately from the repository root in PowerShell. The first two Node commands build a **local diagnostic export**. Keep the source maps local and use a fresh normal export for release.

```powershell
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:EXPO_PUBLIC_PAGES_BASE = '/china-atlas'
$env:ATLAS_BROWSER = 'chrome'
node node_modules/expo/bin/cli export --platform web --output-dir dist/github-pages --source-maps external
node node_modules/tsx/dist/cli.mjs deploy/github-pages.mjs
node tests/smooth-browser.mjs --build dist/github-pages
node tests/gesture-trace.mjs --build dist/github-pages --label r9b-before
```

Use a new label after a change. Keep the gate's `dist/checks/smooth/after.json` for comparison. A low plain-layer baseline requires another gate run. Use the gate for FPS decisions. Profiling adds overhead. The diagnostic writes six JSON files and six Markdown tables under `dist/review/gestures/r9b-before/`. It keeps raw traces in memory only. No connection to a running site is needed.

在电脑空闲时按顺序运行。只在本地使用带源码映射的导出，不要发布。帧率以单独运行的流畅度测试为准，基准过低时重测。分析结果在上述目录中，每个手势一份 JSON 和一份表格。

## Questions for the traces

These are hypotheses from the source. Compare time per frame, listener counts per event and work near slow frames across all three repeats. The input durations differ, so raw totals alone can mislead.

| Gesture | Why it might cost time | Evidence for or against |
| --- | --- | --- |
| City scroll | A vertical swipe starts inside a horizontal ScrollView. The outer view reads the offset every 48 ms (`src/Explore.tsx:283–295`). React Native Web still handles native events before throttling (`node_modules/react-native-web/dist/exports/ScrollView/ScrollViewBase.js:83–113`, `dist/modules/useResponderEvents/ResponderSystem.js:194–261,528–535`). | Compare scroll and touchmove entries and event ms with Discover scroll. Repeated high self time in dispatch or the responder supports this. Low event time with expensive paint or raster shifts attention to exposed cards. The panel handle changes state only across a threshold (`src/motion.ts:216–223`). |
| City rail | The web rail remembers a card index without updating React (`src/Explore.tsx:343–349`). Its passive listener can schedule geometry reads and start a photo load (`src/railPhotos.ts:15–40,53`, `src/DiscoverPhoto.tsx:23–40`). | Look for synchronous layout in the cover check, new card nodes, paint and raster bursts. No such work and high event time instead would favor the nested scroll path. |
| Pinch | Two pointer streams update the midpoint and span (`src/mapInput.ts:32–42`, `src/mapMotion.ts:82–99`). The frame callback translates and scales one layer (`src/AtlasMap.tsx:163–171`). | Compare with map drag. More listener entries with high self time in move suggests input cost. Frequent Layerize and Commit with high ms or tile work and low JS suggests scaling cost. Counts alone do not establish a bottleneck. |
| Wheel | Zoom needs preventDefault, caches the first bounds read and resets a settle timer (`src/AtlasMap.tsx:272–282`, `src/mapMotion.ts:115–123`). | Check repeated forced reads, delegated wheel listeners and event ms. If the handler is cheap and the same layer or raster work dominates as pinch, investigate scaling. Making this listener passive would break cancellation. |
| Discover scroll | Vertical comparison starts on the snapping route rail (`src/Explore.tsx:247–255`, `src/motion.ts:37–51`). | Compare dispatch cost and changed panel layers with city scroll. Few changed nodes and low JS would support native scrolling. Changes to the map or repeated rail work would contradict that. |
| Map drag | Window capture stops claimed moves before delegation (`src/mapInput.ts:22–24,32–53`). The camera schedules at most one draw at a time (`src/mapMotion.ts:26–31`). | After claim, look for map callbacks rather than continued root dispatch, and a translated layer with little paint. Expensive raster or many additional callbacks would weaken this explanation for the faster drag. |

A pinch never flings, including when the last finger moves alone. Its old velocity and clock updates could not affect the result. The only app change in this pass skips that work. Any speed gain remains unmeasured.

## Reading a report · 读表

- Both runners use `tests/gesture-input.mjs`, the same routed Pages files, 390 × 844 viewport, 3× device scale, 4× CPU slowdown, full gesture order and absolute input deadlines. The wheel sends 36 five-pixel steps at 30 Hz. Delivery must span at least one second.
- The three timed runs use CDP tracing and a 1 ms V8 sampling interval. No hooks, injected listeners, timing marks or per-frame DOM queries are installed by the profiler. The ordinary gate retains its own probes (`tests/smooth-browser.mjs:59–86`), so its FunctionCall count can include those callbacks.
- Rows cover the first press through the final release, or the first through last wheel dispatch. The first and last intervals can be partial. The JSON identifies the frame clock. Presentations use the gate's counter. Counts can differ because dropped frames also cost time. The gate separately checks the 700 ms release window.
- Times are elapsed ms in observed spans. On the renderer main thread, event includes listener JS, script is other JS, and nested rendering is charged to its own phase. Paint includes prepaint. Compositor covers the renderer compositor thread. Raster sums workers. Parallel threads, idle gaps and unclassified work mean the columns need not add up to the interval.
- `frames` follows `columns`. Final indices select `nodeSets` and `layerSets` within that run. Node and layer IDs come from Chrome invalidation, layout, paint and raster records, plus layer tree differences. Layer tree notifications lack timestamps, so their receipt times are aligned to Chrome's clock and can fall in a neighboring frame. Missing IDs mean Chrome gave no attribution. Node names are structural labels only.
- `dispatches[type]` stores consecutive groups of `[eventCount, callbackIndices]`. Each index refers to `callbacks`. Count the indices for listeners per dispatch. `dispatchFrames[type]` gives one zero-based frame index per event. These are outer browser-to-JS entries. React may call more functions inside one listener.
- A separate page observes direct and delegated addEventListener sites in the entry script through debugger breakpoints. The CDP listener inventory includes window listeners while a map pointer is down. Sites and possible owners are grouped by type. An owner in the inventory alone does not prove it ran. A missing site is reported explicitly when the compiled registration cannot be matched.
- `selfMs` estimates sampled leaf time per run. `calls` counts V8 function entries in a separate untimed replay because precise coverage disables optimization. `forced` gives frame, phase, duration and the synchronous layout or style stack's first location. An `in` prefix identifies only the enclosing callback when Chrome omits the exact line. Locations are one-based. An unmapped script retains its generated coordinates.
- The combined output stays below 200,000 bytes. Large captures first shorten the Markdown appendix to the longest intervals. The JSON retains every frame. If it uses `runsGzip`, expand a file with `node tests/gesture-trace.mjs --read dist/review/gestures/r9b-before/pinch.json`.

每帧耗时单位为毫秒。事件列包含监听器里的脚本，脚本列是其余脚本。并行线程的耗时不能直接相加。图层通知时间是估计值。函数调用次数在另一次回放中统计，以免影响计时。大文件只缩短表格附录，完整帧数据保留在 JSON 中。

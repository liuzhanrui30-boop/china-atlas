# Discover gesture diagnosis · 首页手势分析

## Capture on the review PC · 本地测量

Use an idle machine. Run each command separately from the repository root in PowerShell. The first two Node commands build a **local diagnostic export**. Keep the source maps local and use a fresh normal export for release.

```powershell
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:EXPO_PUBLIC_PAGES_BASE = '/china-atlas'
$env:ATLAS_BROWSER = 'chrome'
if ((Test-Path dist/checks/smooth/after.json) -and !(Test-Path dist/checks/smooth/r9b2.json)) {
  Copy-Item -LiteralPath dist/checks/smooth/after.json -Destination dist/checks/smooth/r9b2.json
}
node node_modules/expo/bin/cli export --platform web --output-dir dist/github-pages --source-maps external
node node_modules/tsx/dist/cli.mjs deploy/github-pages.mjs
node tests/smooth-browser.mjs --build dist/github-pages
node tests/gesture-trace.mjs --build dist/github-pages --label r9b3-after
```

Use a new label after a change. Save the previous gate report before running again, since the gate overwrites `dist/checks/smooth/after.json`. A low plain-layer baseline requires another gate run. Use the gate for FPS decisions. Profiling adds overhead. The diagnostic writes six JSON files and six Markdown tables under `dist/review/gestures/r9b3-after/`. It keeps raw traces in memory only. No connection to a running site is needed.

在电脑空闲时按顺序运行。只在本地使用带源码映射的导出，不要发布。帧率以单独运行的流畅度测试为准，基准过低时重测。分析结果在上述目录中，每个手势一份 JSON 和一份表格。

## Checking pinch and wheel · 核对双指缩放和滚轮

The sender issues 50 two-contact moves at 10 ms intervals after the press acknowledgement. In the pinch JSON, `startAckMs` measures that initial wait. `pairTimesMs` starts at the sender's pacing clock after acknowledgement. Chrome's `pinch.moveMs` and `pinch.callbackMs` both start at the first press dispatch. Compare the gaps within each clock. Chrome can combine input or deliver individual fingers at different times. A null pointer ID means Chrome omitted it.

Both the old and part 2 cameras requested a single animation callback from the event handler. A request made after callback selection can wait for the next frame. On the web, the second distinct moving pointer now updates the layer directly and cancels the pending callback. The callback still covers movement of just one finger. A simulation checks this timing boundary. Only a fresh gate run can establish the effect on displayed FPS.

In the part 2 gate report, Chrome 159 delivered 60 CSS pixels from 180 wheel units in each repeat. Both runners now determine the conversion on a blank document before loading the app. At 3 units per CSS pixel, the sender uses 72 steps of 7.5 units to deliver 180 CSS pixels. The distance, tracking and duration checks stay in place. Check `wheelScale`, `deliveredPixels`, `tracking` and the overall exit code alongside FPS.

Run the diagnostic even if the gate fails. After each profiled camera gesture, the diagnostic allows up to five extra seconds for a changed SVG view and a cleared transform. This wait falls outside the measured input. The gate keeps its original timing. Failed checks are listed in the JSON `failures` and in the tables before the diagnostic exits with an error. Partial captures keep their repeat numbers.

双指缩放每 10 毫秒发送一对坐标。浏览器可能合并或分开发送两根手指的移动事件。先看发送间隔，再看浏览器实际收到的间隔。滚轮测试在打开应用前用空白页校准单位，目标仍为 180 个 CSS 像素。即使流畅度测试失败，也请运行分析命令。只有分析程序会额外等待地图停稳。检查失败时，先保存数据和失败原因，再返回错误。

## What the original recordings show · 首轮结果

The operator recorded Chrome 159 at 4× CPU slowdown while other work was running. These are observations from `r9b-before`. The changes below still need a new measurement. The original intervals were often about 4 ms. Dividing summed work by the actual number of presentations gives a second useful comparison.

| Gesture | Presented across three profiled runs | Event ms per presentation | Layerize ms per presentation | Commit ms per presentation |
| --- | ---: | ---: | ---: | ---: |
| Pinch | 70 | 5.23 | 3.41 | 2.47 |
| Wheel | 105 | 2.82 | 3.25 | 2.97 |
| City rail | 89 | 5.33 | 0.03 | 1.66 |
| City scroll | 108 | 5.37 | 0.08 | 2.00 |
| Discover scroll | 165 | 6.68 | 0.05 | 1.91 |
| Map drag | 253 | 2.94 | 3.96 | 2.44 |

- Pinch delivered 67, 56 and 57 pointer moves and the same number of touch moves, with 30, 25 and 25 animation callbacks. A pair can arrive in one frame. The full map keeps parallel touch events on its artwork. Watch for gaps before the first move as well as layer cost. The third trace took roughly 196 ms to reach its first pointer move.
- The unprofiled wheel runs delivered 36 ticks and presented 36 frames each. The profiles delivered 36 ticks with 35 presentations inside each dispatch window. The old input rate capped the opportunities to redraw. The camera now interpolates between sparse wheel samples, respects reduced motion and shares one outstanding settle timer. The wheel test also changed independently, so the FPS change alone cannot establish an app speedup.
- All nine scroll and city rail profiles recorded zero layout and raster time, no forced layouts and no actual Paint calls. The small paint-column values are prepaint. There were four JS listener entries per touch move, usually four per panel scroll and five per city rail scroll. The new passive path begins only after pointer cancellation and the first native scroll. It preserves normal press termination, snap handling and position memory. Cover checks now wait for a preload boundary instead of waking on every horizontal scroll.

首轮滚轮每次只发出 36 个事件，三次都只显示 36 帧。新测试保持距离与时长，改用触控板的输入频率。应分别比较输入、呈现帧与处理耗时。新版本的实际帧率仍需测量。

## Original questions for the traces

These are hypotheses from the source. Compare time per frame, listener counts per event and work near slow frames across all three repeats. The input durations differ, so raw totals alone can mislead.

| Gesture | Why it might cost time | Evidence for or against |
| --- | --- | --- |
| City scroll | A vertical swipe starts inside a horizontal ScrollView. The outer view reads the offset every 48 ms (`src/Explore.tsx:283–295`). React Native Web still handles native events before throttling (`node_modules/react-native-web/dist/exports/ScrollView/ScrollViewBase.js:83–113`, `dist/modules/useResponderEvents/ResponderSystem.js:194–261,528–535`). | Compare scroll and touchmove entries and event ms with Discover scroll. Repeated high self time in dispatch or the responder supports this. Low event time with expensive paint or raster shifts attention to exposed cards. The panel handle changes state only across a threshold (`src/motion.ts:216–223`). |
| City rail | The web rail remembers a card index without updating React (`src/Explore.tsx:343–349`). Its passive listener can schedule geometry reads and start a photo load (`src/railPhotos.ts:15–40,53`, `src/DiscoverPhoto.tsx:23–40`). | Look for synchronous layout in the cover check, new card nodes, paint and raster bursts. No such work and high event time instead would favor the nested scroll path. |
| Pinch | Two pointer streams update the midpoint and span (`src/mapInput.ts:32–42`, `src/mapMotion.ts:82–99`). The frame callback translates and scales one layer (`src/AtlasMap.tsx:163–171`). | Compare with map drag. More listener entries with high self time in move suggests input cost. Frequent Layerize and Commit with high ms or tile work and low JS suggests scaling cost. Counts alone do not establish a bottleneck. |
| Wheel | Zoom needs preventDefault, caches the first bounds read and resets a settle timer (`src/AtlasMap.tsx:272–282`, `src/mapMotion.ts:115–123`). | Check repeated forced reads, delegated wheel listeners and event ms. If the handler is cheap and the same layer or raster work dominates as pinch, investigate scaling. Making this listener passive would break cancellation. |
| Discover scroll | Vertical comparison starts on the snapping route rail (`src/Explore.tsx:247–255`, `src/motion.ts:37–51`). | Compare dispatch cost and changed panel layers with city scroll. Few changed nodes and low JS would support native scrolling. Changes to the map or repeated rail work would contradict that. |
| Map drag | Window capture stops claimed moves before delegation (`src/mapInput.ts:22–24,32–53`). The camera schedules at most one draw at a time (`src/mapMotion.ts:26–31`). | After claim, look for map callbacks rather than continued root dispatch, and a translated layer with little paint. Expensive raster or many additional callbacks would weaken this explanation for the faster drag. |

The source references in this table describe the original build. The first pass also skipped unused velocity and clock updates for pinch.

## Reading a report · 读表

- Both runners use `tests/gesture-input.mjs`, the same routed Pages files, 390 × 844 viewport, 3× device scale, 4× CPU slowdown, full gesture order and absolute input deadlines. Trackpad input sends 72 steps of 2.5 pixels, 16.43 ms apart. This preserves the original 180 pixels and 1,166.67 ms span. Delivery must span at least one second. The gate checks progress during input and the final zoom distance, excluding the settling animation from FPS.
- All four drags, Discover scroll, city scroll, city rail, pinch and wheel require a three-run median of at least 50 FPS and a minimum of 40. Route rail is recorded. The 80 ms task rule still covers every gesture and the 700 ms after release.
- The three timed runs use CDP tracing and a 1 ms V8 sampling interval. No hooks, injected listeners, timing marks or per-frame DOM queries are installed by the profiler. The ordinary gate retains its own probes (`tests/smooth-browser.mjs:59–86`), so its FunctionCall count can include those callbacks.
- Rows cover the first press through the final release, or the first through last wheel dispatch. The first and last intervals can be partial. The JSON identifies the frame clock. Presentations use the gate's counter. Counts can differ because dropped frames also cost time. The gate separately checks the 700 ms release window.
- Times are elapsed ms in observed spans. On the renderer main thread, event includes listener JS, script is other JS, and nested rendering is charged to its own phase. Paint includes prepaint. Compositor covers the renderer compositor thread. Raster sums workers. Parallel threads, idle gaps and unclassified work mean the columns need not add up to the interval.
- `frames` follows `columns`. Final indices select `nodeSets` and `layerSets` within that run. Node and layer IDs come from Chrome invalidation, layout, paint and raster records, plus layer tree differences. Layer tree notifications lack timestamps, so their receipt times are aligned to Chrome's clock and can fall in a neighboring frame. Missing IDs mean Chrome gave no attribution. Node names are structural labels only.
- `dispatches[type]` stores consecutive groups of `[eventCount, callbackIndices]`. Each index refers to `callbacks`. Count the indices for listeners per dispatch. `dispatchFrames[type]` gives one zero-based frame index per event. These are outer browser-to-JS entries. React may call more functions inside one listener.
- A separate page observes direct and delegated addEventListener sites in the entry script through debugger breakpoints. The CDP listener inventory includes window listeners during a map press and during a native panel swipe. Sites and possible owners are grouped by type. An owner in the inventory alone does not prove it ran. A missing site is reported explicitly when the compiled registration cannot be matched.
- `selfMs` estimates sampled leaf time per run. `calls` counts V8 function entries in a separate untimed replay because precise coverage disables optimization. `forced` gives frame, phase, duration and the synchronous layout or style stack's first location. An `in` prefix identifies only the enclosing callback when Chrome omits the exact line. Locations are one-based. An unmapped script retains its generated coordinates.
- The combined output stays below 200,000 bytes. Large captures first shorten the Markdown appendix to the longest intervals. The JSON retains every frame. If it uses `runsGzip`, expand a file with `node tests/gesture-trace.mjs --read dist/review/gestures/r9b3-after/pinch.json`.

每帧耗时单位为毫秒。事件列包含监听器里的脚本，脚本列是其余脚本。并行线程的耗时不能直接相加。图层通知时间是估计值。函数调用次数在另一次回放中统计，以免影响计时。大文件只缩短表格附录，完整帧数据保留在 JSON 中。

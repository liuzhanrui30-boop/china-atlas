# Discover gesture diagnosis · 首页手势分析

## 1.0 review results · 1.0 复核结果

The reviewer reported that all three runs on an idle computer passed the smoothness checks. The pinch thresholds remain 50 fps for the median and 40 fps for the minimum. Three paired comparisons at 8× CPU slowdown found no measurable difference in pinch frame rate between `76f2cf9` and the build under review.

复核人员在电脑空闲时运行三次，流畅度检查均通过。双指缩放的帧率要求仍为中位数至少 50 帧/秒、最低至少 40 帧/秒。在 CPU 速度降至八分之一时，三组配对测试未测出 `76f2cf9` 与受测版本之间的双指缩放帧率差异。

## Capture on the review PC · 本地测量

For a stronger CPU comparison, run `node tests/smooth-browser.mjs --build dist/github-pages --report-only --slowdown 6`. The app and references use 6× and write `dist/checks/smooth/report-6x.json` (also `before-6x.json` with `--before`). Completed comparisons exit 0 even when checks fail. The regular gate stays at 4×. / 加重 CPU 限速时，`--slowdown` 必须配合 `--report-only` 使用。示例中应用和对照组均为 6 倍限速，结果单独保存。比较完成后即使未达标也返回 0，运行出错除外。正式检查仍为 4 倍限速。

Use an idle machine. Run each command separately from the repository root in PowerShell. **Capture the previous export before replacing it.** Use the updated test scripts for both builds. **`gesture-trace.mjs` requires `expo export --source-maps external`**, with the matching maps alongside the scripts. The gate and the layer comparison can use ordinary exports. Keep diagnostic maps local and use a fresh normal export for release.

```powershell
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:EXPO_PUBLIC_PAGES_BASE = '/china-atlas'
$env:ATLAS_BROWSER = 'chrome'
if ((Test-Path dist/checks/smooth/after.json) -and !(Test-Path dist/checks/smooth/before-r9b7.json)) {
  Copy-Item -LiteralPath dist/checks/smooth/after.json -Destination dist/checks/smooth/before-r9b7.json
}
node tests/gesture-layers.mjs --build dist/github-pages --label r9b7-before
node tests/gesture-trace.mjs --build dist/github-pages --label r9b7-before
node node_modules/tsx/dist/cli.mjs --test tests/carry.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Check the standalone bundle before replacing the working export.' }
node node_modules/expo/bin/cli export --platform web --output-dir dist/github-pages --source-maps external
if ($LASTEXITCODE -ne 0) { throw 'Export failed.' }
node node_modules/tsx/dist/cli.mjs deploy/github-pages.mjs
if ($LASTEXITCODE -ne 0) { throw 'Pages preparation failed.' }
node tests/smooth-browser.mjs --build dist/github-pages
node tests/gesture-trace.mjs --build dist/github-pages --label r9b7-after
node tests/gesture-layers.mjs --build dist/github-pages --label r9b7-after --compare r9b7-before
```

The carry test exercises the standalone bundler used by Pages. Use a checkout with local dependencies for export. If the baseline is in another checkout, pass the absolute path to that export to both `--build` commands for the previous version. Keep the diagnostic scripts and results in one working folder. To check the older R9b5 export independently, run `node tests/gesture-layers.mjs --build dist/github-pages --label r9b5-recheck` while that build is in place.

Use a new label after a change. Save the previous gate report before running again, since the gate overwrites `dist/checks/smooth/after.json`. A low plain-layer drag baseline requires another gate run. Use the gate for FPS decisions. Profiling adds overhead. Run both diagnostics even if the gate fails. The profiler writes six JSON files and six Markdown tables under `dist/review/gestures/r9b7-after/`. It keeps raw traces in memory only. No connection to a running site is needed.

用同一套新脚本先测旧版，再测新版。运行 `gesture-trace.mjs` 前必须用 `expo export --source-maps external` 导出，保留脚本旁的源码映射，只在本地使用。若迁移测试提示依赖位置有误，先保留现有导出，在依赖位于项目内的目录重新导出。帧率以电脑空闲时单独运行的流畅度测试为准，基准过低时重测。即使帧率未达标，也要继续运行两项分析。

## R9b7 · First contact / 首次触碰

In the saved R9i profiles, times below are milliseconds from the first browser dispatch. The SVG and raster columns give the enclosing frame intervals, rounded from the compact report. The ACK is a separate sender-side duration. GPU main measures time on Chrome's GPU process thread. It cannot identify hardware completion.

| Profile | SVG node | Raster interval | Tasks / distinct IDs | Map paint count | First move | Gap | GPU main in gap | Press ACK |
|---|---|---|---|---|---|---|---|---|
| 1 | none | none | 0 / none observed | 34 → 34 | 36.29 | no early stall | — | 70.08 |
| 2 | 38–42 | 47–51 | 24 / 24 | 24 → 25 | 56.25 | 51.09–223.69 | 172.44 | 402.43 |
| 3 | 20–25 | 33–41 | 24 / 24 | 24 → 25 | 214.61 | 40.06–231.97 | 191.78 | 494.93 |

All three held 15 layers, a 1030 × 1484 map and zero layouts during input. In the two stalled profiles the SVG paint and tile work precede the first camera transform. The earlier R9b5 profile 1 also had a single extra map paint, 24 tasks, 24 tile IDs and 168.45 ms of GPU main work. The replay goes from the route rail to the pinch. Reset occurs only in the gate's later interface check. A traveller can swipe a route and pinch as it comes into focus.

These files kept node sets but discarded the raw invalidation reasons and pre-contact work. They establish ordering. They cannot distinguish the last route stroke from a late detail installation or a previously queued paint. In the three ordinary gate logs, **all nine** pinches recorded zero Paint and zero RasterTask during input, including the 33.4 fps sample. Do not attribute every low frame rate to the 24 tiles.

The old preview restarted a 1,100 ms SVG stroke on a route change. Focus took 560 ms and only then requested regional detail. Discover now keeps its stroke nodes across preview changes and requests the same detailed paths during focus. A ready chunk joins the first settled view. A late chunk waits for the camera. On web, the last lift or wheel sample allows 200 ms for a follow-up touch, about 12 frames at 60 Hz. A 230 ms coast or 560 ms animated focus already covers the interval since input. A press cancels a pending handoff. The camera keeps the previous image and all its labels until the replacement is complete.

For the new captures compare **Invalidation at contact** in `pinch.md` and `map-drag.md`. The pinch trace starts at route rail release. The frame counter still starts at contact. Each JSON run's `tasks.onset` separates preparation, contact before the first move, and movement. Check the last SVG invalidation, its source when Chrome supplies one, Paint, the raster layer owner and the first transform. Check `artwork` for the pre-press viewBox and regional detail. CDP damage rectangles have approximate receipt times. Compare a run with tiles to one without on the same build. If none stall, keep that result and avoid inferring the missing reason.

Profile 1's later gap at 421.26–505.09 ms contains 82.76 ms of renderer tasks and 82.68 ms of overlapping GPU process work. The task at 457.96–535.55 ms has 47.13 ms sampled in garbage collection in that gap and another 30.10 ms in the next. There was no raster work. The first gate log's 84 and 85 ms drag strikes spanned −60.3 to +23.7 ms and −36.1 to +48.9 ms. The logs lack their stacks. See `tasks.contact` for the full enclosing renderer task in a new profile. The profiled drag release tasks are separate.

旧记录中，第 2、3 次在首次移动之前各有一次 SVG 重绘和 24 个栅格任务。第 1 次没有，后半段的长间隔有垃圾回收。普通流畅度测试的九次缩放都没有记录到移动期间的栅格任务。旧文件没有保留触碰前的失效原因。用新脚本对比有、无栅格任务的记录，查看触碰前、按下后至首次移动、移动中这三个阶段。网页松手后留出 200 毫秒让下一次触碰接手，期间保留原图和标签。图层对照单独等待路线和细节就绪，不改变流畅度测试。

## Layer counts and release work · 图层与松手后的开销

`dist/review/layers/r9b7-after/layers.md` compares the two exports. Its separate structural replay uses the same gesture sequence, CPU brake and contact path as the gate. Only this untimed audit waits for the new route, detailed SVG and stroke to settle. It copies the fixed plane's bounds and checks the camera against them before capturing the app, isolated artwork and plain layer. Recreate both sides of the comparison. The older captures measured the moving layer mid-focus.

- Check **total** and **drawing** for the live layer ranges. Peak owners come from the largest observed CDP tree. Chrome can leave some layers unassigned. Check the **Computed** rows for the resting transition names, sheet and control transforms, persistent entrance effects, input clip, rail scroll containers and unloaded card effects. These rows count CSS properties. A reduction of one does not imply one fewer compositor layer.
- Native paint chunks appear only when the renderer supplies an explicit count or list. The JSON records the field names. A dash means no usable counter. Distinct DOM paint orders, layout nodes, Paint events, raster tiles and layers cannot supply that count.
- The diagnostic alone observes mutations across the document. See the input rows for the camera, markers, artwork, sheet, bars and other nodes. `maxWritesPerStamp` uses the document animation clock. Release counts include the glide. Compare `removedButtons`, visible button counts and style mutations with the profiler's release tasks. No observer or debug category was added to the gate.
- Both captures check the same resting map and the settled zoom. The comparison checks path counts, visible marker names, hit order, 44 px minimum size and bounds to 1/64 CSS pixel. Hidden city buttons stay in the markup. Only buttons with a rendered box count for this comparison.
- If the idle gate is still below 50 fps, use **Pinch frame budget** in `pinch.md`. It lists each profile's milliseconds per presented frame, options and traveller costs. Unclassified renderer work and time outside renderer tasks stay separate when task spans are complete. Compositor, raster and GPU process times overlap. These options require review before changing gesture behaviour or the picture.

图层对照表在 `dist/review/layers/r9b7-after/layers.md`。图层、绘制块和 DOM 绘制顺序分别统计，缺少原始数据时用横线标记。检查手指按下期间各区域的写入次数，以及松手后移除的按钮数和样式变化。空闲时仍低于每秒 50 帧时，请看 `pinch.md` 的每帧开销表。合成、栅格化和 GPU 进程的时间会重叠。

### R9b5 evidence · 第五轮实测

The three saved profiles had 20 layers throughout. The old files lack an isolated layer tree and a paint chunk count. The gate measured 304 layout nodes and 207 distinct paint orders in the initial panel. All nine pinches in runs 3–5 had zero child or sheet mutations, zero SVG viewport changes and zero map or Explore commits before lift.

The following medians use all nine gate samples in `dist/checks/smooth/r9b5-{3,4,5}.json`. Each column takes the median of its own ratios. The plain reference also has more rendering passes than presentations.

| Pinch | Layerize passes per presentation | ms per Layerize | Layerize ms per presentation |
| --- | ---: | ---: | ---: |
| Plain | 1.44 | 0.42 | 0.62 |
| Isolated map | 1.32 | 0.78 | 1.08 |
| App | 1.65 | 2.85 | 4.66 |

| Profile | Shown | Animation callbacks | Style updates | Layerize / Commit | Layerize ms per shown frame | Largest pinch release task | Largest drag release task |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 22 | 27 | 24 | 27 / 27 | 3.84 | 86.59 ms | 131.56 ms |
| 2 | 29 | 40 | 33 | 40 / 40 | 4.07 | 91.33 ms | 110.98 ms |
| 3 | 29 | 36 | 29 | 36 / 36 | 4.42 | 97.24 ms | 154.58 ms |

Profile 3's pinch release included a 94.83 ms function call. The next 50 ms task included 22.44 ms of style and 11.83 ms of paint. The isolated artwork also produced more Layerize passes than presentations in all nine unprofiled samples. The counts alone do not identify a second writer.

The compact web city map retains previously visited marker buttons, bounded by the city catalogue, and keeps hidden markers out of focus, hit testing and layout. The recorded 390 × 304 geometry in `tests/mapMarkers.test.ts` exercises a change from 16 to 6 visible buttons on the pan and 8 to 6 on the pinch. The former layouts dropped 10 and 2 buttons respectively. Reusing the slots avoids those removals. The moving button's position now uses one inset declaration. The camera, relief resolution, zoom limits, label rules and 44 px targets are unchanged. The trade-off is retaining hidden buttons until the map unmounts or switches to saved stop data.

## Three pinch measurements · 三种双指缩放测量

Read `pinches` in the gate JSON for all three rates, median and minimum. Look at `runs[].pinchReferences.plain`, `runs[].pinchReferences.map` and `runs[].gestures.pinch` for delivery counts, scale, frames, raster work and draw time. Each uses the same target, viewport, 3× pixel ratio, 4× slowdown, 50 pairs over 500 ms and presentation counter. Both references run after the app and the ordinary drag calibration. Their order alternates. The gate still requires 50 fps median and 40 minimum on the app pinch. Only the original plain drag affects the 57 fps machine check.

The controls use separate empty local documents. The first scales a solid rectangle at the map's position and size. The second scales the layer serialized just before the real pinch, with the relief image, SVG overscan, paths, leader lines, labels and export styles. The route line is at rest. Neither document loads the app bundle. A small touch listener updates only the transform from the two positions. No animation fills gaps. Check `initialTransform`, final `scale` (expected 200/90), `updates`, `dispatched`, image and marker counts before comparing. A partial sample is flagged and excluded from the three-run summary. The live app also has the surrounding interface, pointer handling and camera constraints, so differences are diagnostic and cannot be subtracted as exact CPU costs.

| Observation on repeated idle runs | Next check | Cost to the traveller if a change is needed |
| --- | --- | --- |
| Even the plain pinch is slow | Check delivery gaps, plain drag, display cadence and host load | Changing only the measurement setup costs the traveller nothing |
| Plain is fast, isolated map is slow | Compare raster work, new tile IDs, layer scale and draw times | Keeping extra full-resolution tiles ready would use more memory and could delay opening the map |
| Both controls are fast, the app is slow | Compare event handling, layer updates, other surfaces and camera handoff | Deferring more work can delay fresh map detail after release |

The isolated map measures this content on this device. A result below 50 there would show a constraint for this configuration. It would take repeated idle measurements to distinguish that from a loaded machine. No reduction in quality or gate threshold follows automatically.

在流畅度报告中查看 `pinches`。纯色图层和只保留地图内容的图层都在独立的本地页面中缩放，使用相同的双指坐标。两项只记录，不参与判定。先核对缩放倍数、输入次数和图片是否完整。纯色层也慢时先查电脑负载和输入间隔。只有地图内容慢时查栅格化和图层大小，提前准备更多高清图块会占用内存。两项都快时再查应用的事件和界面更新。应用仍须达到中位数 50 帧，最低 40 帧。

### What R9b4 measured · 第四轮实测

The two Chrome 159 gate reports are `dist/checks/smooth/r9b4-1.json` and `r9b4-2.json`. At 4× CPU slowdown the plain pinch medians were 85.88 and 85.51 fps. The isolated map reached 80.92 and 81.43. The app reached 55.23 and 42.56. The isolated map can exceed 50 on this PC. All six app samples hit the camera's zoom limit at 1.584× while both controls continued to 2.222×. The fingers follow identical paths but the pictures stop changing scale at different times. The gate and zoom limits are unchanged.

In `dist/review/gestures/r9b4-after/pinch.json`, each pointer move called the map's move handler once. Each compatibility touch move called only the propagation guard. React received zero pinch moves. Renderer commits count Chrome rendering work. There were zero AtlasMap commits during the six unprofiled pinches.

| Profile | Presented | Pointer / touch moves | Event ms per presentation | Layerize / Commit | Style updates | Animation callbacks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 31 | 73 / 73 | 4.57 | 60 / 60 | 37 | 1 |
| 2 | 32 | 76 / 76 | 4.95 | 43 / 43 | 38 | 0 |
| 3 | 17 | 48 / 48 | 7.43 | 25 / 25 | 25 | 2 |

The map layer was 1030 × 1484, with 20 layers in each tree and no separate marker layers. Sampled self time across the three profiles included 53.44 ms requesting animation callbacks and 53.01 ms cancelling them. A renderer commit count alone cannot tell how many distinct map pictures were lost.

The first profile's 337.88–376.00 ms gap contains 37.77 ms of renderer main tasks. The complete frame intervals inside it account for about 10.39 ms of event dispatch, 4.98 ms of Layerize and 6.96 ms of Commit. Four pointer moves arrived. The second profile's 302.21–333.14 ms gap contains 30.14 ms of main tasks, six pointer moves and about 10.47 ms of dispatch in complete intervals. Neither gap includes layout or raster work. Profile 3 has a separate 197.01 ms opening gap with 196.90 ms on the GPU process main thread. The recording does not establish a hardware stall or its cause.

These gap totals can include several tasks. The R9b4 compact files discarded individual RunTask names and boundaries. The new diagnostic keeps the three largest tasks in each of the three busiest pinch gaps and the two largest tasks through 700 ms after pinch and map drag. Check `tasks.gaps` and `tasks.release` for start, full and overlapping duration, phases, nested dispatches and sampled functions within each overlap. Nested listener time belongs to its enclosing event. The diagnostic runs after capture and does not alter the gate.

After the first map drag, run B had 126, 106 and 129 ms long tasks starting 6.5, 13.8 and 1.0 ms after release. All three had 16 renderer paints in the release window. The 15 paints and React style, attribute and removal samples in the old pinch report belong to **pinch**. The new report measures the two releases separately.

第四轮两次测试中，单独的地图内容均超过 80 帧。应用在 1.584 倍达到缩放上限，对照组继续到 2.222 倍。手指轨迹相同，画面继续缩放的时间不同。旧报告的主线程耗时是帧间隔内多个任务的合计。新报告分别列出任务名称、耗时、事件和监听器，并单独记录平移和双指缩放松手后的工作。

### What the saved R9b3 profiles show · 第三轮实测

Source files are `dist/review/gestures/r9b3-after/pinch.json` and the six `dist/review/ab3/*.log` files. These Chrome 159 measurements include other work on the PC. The three profiles also include profiler overhead. Times below are totals in ms during input. Raster workers and the compositor can overlap the main thread.

| Profile | Input ms | Shown / dropped | Moves | Layerize | Commit | Compositor | Raster | Layout | Paint count |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 581.26 | 29 / 83 | 65 | 95.75 | 59.83 | 46.45 | 0 | 0 | 0 |
| 2 | 599.94 | 23 / 79 | 54 | 105.47 | 58.33 | 45.70 | 0 | 0 | 0 |
| 3 | 705.69 | 4 / 109 | 14 | 25.20 | 22.43 | 27.10 | 1.77 | 22.69 | 7 |

The first two profiles have 41 and 30 layerize/commit pairs. Their paint column includes 20.07 and 19.82 ms of PrePaint only. Just 3, 2 and 1 BeginFrame intervals have no charged main-thread work, totalling 12.57, 8.44 and 4.17 ms. These intervals contain 0.50, 0.34 and 0 ms of compositor work and zero raster work. Uncharged time need not be idle. The compact reports do not retain timestamps of individual presentations, GPU completion, tile IDs or the full layer tree. They cannot prove which work delayed a particular frame.

All three profiles show 12 distinct changed layer IDs, including one identified map layer (15). Only that layer has `will-change: transform`. Terrain, paths and text share it. There is no evidence here for a second independently scaled label surface or a stream of new tiles during ordinary pinches. In all 18 unprofiled pinches, AtlasMap committed zero times before lift and once through settle. There was one viewBox change and one layout after lift. Median `DirectRenderer::DrawFrame` times ranged from 0.163 to 0.210 ms. These are CPU spans for drawing and do not establish GPU completion time.

Profile 3 spent 305.66 ms in script outside events over 156 intervals (1.96 ms each on average). Both lifts are in the last interval, around 680 ms. The first six moves used the map capture listeners. After a 329.53 ms gap the next eight went through React and the responder system. Sampled self time includes 74.11 ms removing children, 49.97 appending them and 28.66 setting attributes. Two layouts around 322–337 and 627–636 ms preceded lift. The DOM changes are consistent with the previous route's camera update followed by the lazy detail paths. The recording cannot identify the exact state update that scheduled each render.

The old code could hand a finished glide to a pending React transition. A new gesture could cancel the animation but could no longer cancel that transition. Crossing the zoom threshold detached the active listeners on the full map. The detail import could also replace paths while fingers were down. The corrected handoff keeps a web release cancellable until installation, publishes the settled view and label together, and waits for stillness to install newly loaded paths. A lift of just one finger rebases the gesture.

The two Reset failures were in AB3.4 and AB3.5. The preceding wheel layouts began 320 and 319 ms after wheel input, within the normal 700 ms window. No Reset trace was captured. The old final animation tick queued a view update without drawing its exact endpoint, then a separate passive effect updated the Reset control. A second tap could restart the 560 ms glide. The clock tests cover these timing boundaries. The 850 ms check now records which control, view or transform remained on failure.

上轮前两次分析没有出现布局或栅格化。第三次在两根手指抬起前就出现了两次布局，前六次移动由地图接收，后八次进入了 React。旧报告没有保留逐帧显示时间和 GPU 完成时间，无法据此判断地图内容的帧率上限。两次复位失败也没有单独的跟踪记录。新测试保留原有的复位时限，并在失败时记录按钮、视图和变换。

### Reading the new profile · 新报告读法

In `pinch.md` inspect the longest gaps and the one with most time outside main tasks. Each JSON run's `diagnosis` retains every consecutive frame-marker gap with `gapColumns`, layer ranges, scale, the first lift and layout times through release. A null field means unavailable. Main task spans are merged to avoid double counting. GPU main is traced work on Chrome's GPU process thread. The frame clock is the same DevTools draw or pipeline marker used by the gate. Neither measures physical scanout. New tile IDs are first observations within the input window. A scale change alongside new IDs is a lead to investigate, not proof of why the tiles were created.

查看 `pinch.md` 的帧间隔表和 JSON 的 `diagnosis`。空值表示采集不到。GPU 主线程耗时指浏览器进程中的工作，不能当作显卡实际完成时间。图块编号首次出现也不能单独证明缩放触发了新图块。

## Checking pinch and wheel · 核对双指缩放和滚轮

The sender issues 50 two-contact moves at 10 ms intervals after the press acknowledgement. In the pinch JSON, `startAckMs` measures that initial wait. `pairTimesMs` starts at the sender's pacing clock after acknowledgement. Chrome's `pinch.moveMs` and `pinch.callbackMs` both start at the first press dispatch. Compare the gaps within each clock. Chrome can combine input or deliver individual fingers at different times. A null pointer ID means Chrome omitted it.

Part 2 requested a one-shot callback from a move. A request made after callback selection could wait for another frame. Parts 3 and 4 painted complete pairs immediately and cancelled the fallback. Part 5 schedules the reader at contact and rearms it from the frame callback. It consumes the newest coordinates once, even when input arrives after that frame's callback selection. A change of finger count or a lift consumes pending coordinates before rebasing. A final lift cancels the reader. Only an actual glide keeps animating.

Only pointers originating on the map drive the camera. Chrome still sends touch events with `touch-action: none`. A temporary passive window capture filter is needed while those pointers are down because React's root captures events before the element can stop propagation. The parallel touch or mouse event never enters the camera. Moving that filter down to the map element would reintroduce React capture on every move. One-finger vertical scroll on inline maps is preserved.

Web release prepares the new view in a React transition after lift or at the end of a glide. A new gesture cancels that pending snapshot, including work already started. The old map and its labels remain together until the accepted layout installs the new view. Reset and explicit focus keep their immediate handoff.

第五轮在按下时就安排下一帧，每帧读取最新坐标一次。手指数改变或抬起时先保留最后的位置。只有地图上的指针能移动地图。浏览器仍会发送兼容的触摸事件，按下期间的临时捕获监听器会在 React 之前拦住它们。松手后准备新视图时，旧地图和文字一起保留。再次按下会取消尚未显示的更新。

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
- The combined output stays below 200,000 bytes. Large captures first shorten the Markdown appendix to the longest intervals. The JSON retains every frame. If it uses `runsGzip`, expand a file with `node tests/gesture-trace.mjs --read dist/review/gestures/r9b7-after/pinch.json`.

每帧耗时单位为毫秒。事件列包含监听器里的脚本，脚本列是其余脚本。并行线程的耗时不能直接相加。图层通知时间是估计值。函数调用次数在另一次回放中统计，以免影响计时。大文件只缩短表格附录，完整帧数据保留在 JSON 中。

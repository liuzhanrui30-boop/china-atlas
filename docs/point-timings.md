# Coordinate review · day plans

Compared the [45 point changes](point-review.md) with commit `6324d0d`. These are planner estimates, in local minutes. No live traffic, timetables or private trips were used.

## Comparison

Ran `tripTimelines` with the same inputs and all city walking guides on each side. Replayed from day one so hotel changes, unused walks, meal history and onward connections carry through. The 279 plans contain 1,157 days. 104 changed a time or the sequence of items. 30 crossed the 15-minute threshold. No resulting day reported a conflict.

- **Case** covers the 61 plans in `tests/dayCases.ts` (326 days). Numbers are one-based. The 21 templates start on 5 May 2030. The 40 generated trips start on 7 April 2027.
- **Stay** covers the upper end of each of the 41 recommended city stays, Balanced from 7 April 2027 (159 days).
- **Guide**, **Route** and **Regional-guide** use `guidePlans()` from 13 January 2027, for all 41 cities, 21 templates and 34 regions (105, 151 and 139 days). The two language editions share one plan.
- **Region** covers all 34 default regional plans from 5 May 2030, adjusted with `suggestStart` as in the day tests (137 days).
- **Probe** covers 45 three-day trips from 13 January 2027 in the inventory city, plus regional stops `nm3` and `gs0` alone (140 days). Station probes use the named station at 10:00 on arrival and 18:00 on departure. Sight probes place just that sight on day two before automatic suggestions. Evening probes use the normal city plan. The two evening points also appear in the larger sample. A station probe can reflect a change elsewhere in its city.

## Every day over 15 minutes

For each matching item ID and occurrence, compare start, finish and duration. Station waiting rows match by occurrence because their IDs include the row index. Also compare the first start, last finish and sum of moves, returns and intercity journeys. List a day once when any absolute difference is strictly over 15 minutes. The table shows its largest shift and total travel before and after. An earlier or later slot may reflect a changed suggestion. It does not measure the length of a single ride.

| Plan and day | Local date | Largest change | Shift (min) | Total travel (min) |
|---|---|---|---:|---|
| Case 16 hangzhou+huangshan+jingdezhen D3 | 2030-05-07 | `hotel end` 13:20 → 13:00 | -20 | 295 → 275 |
| Case 18 guiyang D4 | 2030-05-08 | `move:walk-guiyang-0 start` 14:20 → 13:35 | -45 | 100 → 135 |
| Case 18 guiyang D5 | 2030-05-09 | `free:lunch start` 09:25 → 10:30 | +65 | 50 → 70 |
| Case 54 shenyang D4 | 2027-04-10 | `lunch start` 12:35 → 11:45 | -50 | 140 → 120 |
| Case 55 yanji D3 | 2027-04-09 | `total travel` 100 → 130 | +30 | 100 → 130 |
| Stay hohhot D3 | 2027-04-09 | `free:dinner start` 16:20 → 15:00 | -80 | 145 → 110 |
| Stay shenyang D2 | 2027-04-08 | `return start` 15:30 → 16:20 | +50 | 155 → 110 |
| Stay yanji D3 | 2027-04-09 | `move:yj-folk end` 12:45 → 13:15 | +30 | 100 → 130 |
| Route 16 Yellow Mountain and Porcelain D3 | 2027-01-15 | `hotel end` 13:20 → 13:00 | -20 | 295 → 275 |
| Route 18 Waterfalls and Villages of Guizhou D4 | 2027-01-16 | `move:walk-guiyang-0 start` 14:20 → 13:35 | -45 | 100 → 135 |
| Route 18 Waterfalls and Villages of Guizhou D5 | 2027-01-17 | `free:lunch start` 09:25 → 10:30 | +65 | 50 → 70 |
| Region gs D2 | 2030-05-07 | `move:area-gs0 end` 15:45 → 15:10 | -35 | 115 → 80 |
| Regional-guide gs D2 | 2027-01-14 | `move:area-gs0 end` 15:45 → 15:10 | -35 | 115 → 80 |
| Region nm D3 | 2030-05-08 | `move:area-nm0 end` 13:55 → 14:15 | +20 | 100 → 120 |
| Regional-guide nm D3 | 2027-01-15 | `move:area-nm0 end` 13:55 → 14:15 | +20 | 100 → 120 |
| Probe ice-snow-world D2 | 2027-01-14 | `resume-route:sun-island end` 15:35 → 15:55 | +20 | 125 → 145 |
| Probe mogao D2 | 2027-01-14 | `night end` 19:35 → 18:25 | -70 | 100 → 90 |
| Probe mogao D3 | 2027-01-15 | `free:pickup start` 13:30 → 12:35 | -55 | 50 → 60 |
| Probe hh-museum D2 | 2027-01-14 | `total travel` 145 → 105 | -40 | 145 → 105 |
| Probe gy-museum D2 | 2027-01-14 | `return start` 19:20 → 18:20 | -60 | 95 → 120 |
| Probe sys-industry D2 | 2027-01-14 | `move:lane-shenyang-0 start` 15:45 → 12:35 | -190 | 130 → 120 |
| Probe sys-industry D3 | 2027-01-15 | `move:lane-shenyang-1 end` 12:50 → 09:45 | -185 | 140 → 100 |
| Probe yj-museum D2 | 2027-01-14 | `move:lane-yanji-0 end` 12:35 → 14:35 | +120 | 95 → 145 |
| Probe kg-id-kah D2 | 2027-01-14 | `move:kg-bazaar start` 10:40 → 12:05 | +85 | 85 → 90 |
| Probe 敦煌站 D2 | 2027-01-14 | `night end` 19:35 → 18:25 | -70 | 100 → 90 |
| Probe 敦煌站 D3 | 2027-01-15 | `free:pickup start` 13:30 → 12:35 | -55 | 70 → 80 |
| Probe 黄山北站 D1 | 2027-01-13 | `hotel end` 11:45 → 11:25 | -20 | 75 → 55 |
| Probe 黄山北站 D3 | 2027-01-15 | `free:pickup end` 15:40 → 16:00 | +20 | 50 → 30 |
| Probe nm3 D2 | 2027-01-14 | `move:area-nm0 end` 13:55 → 14:15 | +20 | 100 → 120 |
| Probe gs0 D2 | 2027-01-14 | `move:area-gs0 end` 15:45 → 15:10 | -35 | 115 → 80 |

## Items added or removed

Rows that appear on only one side have no earlier or later time to compare. Listed separately here, including 8 days below the threshold. A minus sign marks a removed row, a plus sign an added row. A change to a break or suggestion is local to the regenerated timeline. Saved trip data was not rewritten.

| Plan and day | Local date | Rows |
|---|---|---|
| Case 16 hangzhou+huangshan+jingdezhen D3 | 2030-05-07 | `+free:dinner` |
| Case 18 guiyang D4 | 2030-05-08 | `−move:lane-guiyang-3` `−visit:lane-guiyang-3` `+dinner-area` |
| Case 18 guiyang D5 | 2030-05-09 | `+move:lane-guiyang-3` `+visit:lane-guiyang-3` `+bags-return` |
| Case 42 datong D4 | 2027-04-10 | `−free:pickup` |
| Case 57 xining D4 | 2027-04-10 | `−move:lane-xining-2` `−visit:lane-xining-2` `−resume-route:lane-xining-2` `+move:xn-dongguan` `+visit:xn-dongguan` `+resume-route:xn-dongguan` |
| Stay datong D3 | 2027-04-09 | `−free:pickup` |
| Guide datong D2 | 2027-01-14 | `−free:pickup` |
| Stay hohhot D3 | 2027-04-09 | `−move:hh-horqin` `−visit:hh-horqin` |
| Stay shenyang D2 | 2027-04-08 | `−move:sys-industry` `−visit:sys-industry` `−move:lane-shenyang-0` `−visit:lane-shenyang-0` `+move:sys-museum` `+visit:sys-museum` |
| Guide xining D3 | 2027-01-15 | `−move:lane-xining-2` `−visit:lane-xining-2` `−resume-route:lane-xining-2` `+move:xn-dongguan` `+visit:xn-dongguan` `+resume-route:xn-dongguan` |
| Stay kashgar D1 | 2027-04-07 | `−free:dinner` |
| Guide kashgar D1 | 2027-01-13 | `−free:dinner` |
| Route 16 Yellow Mountain and Porcelain D3 | 2027-01-15 | `+free:dinner` |
| Route 18 Waterfalls and Villages of Guizhou D4 | 2027-01-16 | `−move:lane-guiyang-3` `−visit:lane-guiyang-3` `+dinner-area` |
| Route 18 Waterfalls and Villages of Guizhou D5 | 2027-01-17 | `+move:lane-guiyang-3` `+visit:lane-guiyang-3` `+bags-return` |
| Probe mogao D2 | 2027-01-14 | `−move:crescent-lake` `−visit:crescent-lake` `+move:lane-dunhuang-1` `+visit:lane-dunhuang-1` `+move:walk-dunhuang-1` `+visit:walk-dunhuang-1` |
| Probe mogao D3 | 2027-01-15 | `−move:walk-dunhuang-1` `−visit:walk-dunhuang-1` `−move:lane-dunhuang-1` `−visit:lane-dunhuang-1` `−resume-route:lane-dunhuang-1` `+move:lane-dunhuang-0` `+visit:lane-dunhuang-0` `+bags-return` |
| Probe hh-museum D2 | 2027-01-14 | `−move:hh-zhaojun` `−visit:hh-zhaojun` `+free:dinner` |
| Probe hh-museum D3 | 2027-01-15 | `−move:hh-horqin` `−visit:hh-horqin` `+move:hh-zhaojun` `+visit:hh-zhaojun` |
| Probe gy-museum D2 | 2027-01-14 | `−night` |
| Probe sys-industry D2 | 2027-01-14 | `−move:sys-palace` `−visit:sys-palace` `+move:sys-beiling` `+visit:sys-beiling` |
| Probe sys-industry D3 | 2027-01-15 | `−move:sys-beiling` `−visit:sys-beiling` `−resume-route:lane-shenyang-1` `+free:lunch` `+bags-return` `+free:pickup` |
| Probe 敦煌站 D2 | 2027-01-14 | `−move:crescent-lake` `−visit:crescent-lake` `+move:lane-dunhuang-1` `+visit:lane-dunhuang-1` `+move:walk-dunhuang-1` `+visit:walk-dunhuang-1` |
| Probe 敦煌站 D3 | 2027-01-15 | `−move:walk-dunhuang-1` `−visit:walk-dunhuang-1` `−move:lane-dunhuang-1` `−visit:lane-dunhuang-1` `−resume-route:lane-dunhuang-1` `+move:lane-dunhuang-0` `+visit:lane-dunhuang-0` `+bags-return` |

## Hotel transfer checks

Recalculated 99 district-to-point pairs in both directions at ordinary and slower speeds (396 rides per version). 156 changed duration. Each pair gave the same duration in both directions. Each line shows **ordinary before → after / slower before → after** in minutes. An asterisk marks an allowance without a fare or distance. The old Hohhot museum point was withheld from the timeline. The new Mogao transfer goes to the exhibition centre by address.

These are direct `ride` checks using each named hotel district, the sight’s ordinary travel mode (metro for the Harbin ice park) and the inventory city for stations. The full timeline above also accounts for pace, baggage, public transport and other stops. The existing taxi estimate switches speeds at 15 km of estimated road distance, so a small coordinate change can change a rounded estimate by 20 minutes.

| Record | Hotel district and minutes |
|---|---|
| `ice-snow-world` | Daoli 30 → 30 / 40 → 40 · Songbei 25 → 25 / 35 → 35 |
| `mogao` | Shazhou 35 → 35* / 40 → 45* · Mingsha Mountain 30 → 35* / 35 → 45* |
| `urumqi.0` | Saybag 15 → 20 / 20 → 25 · City centre 15 → 15 / 20 → 20 · Hongguangshan 45 → 50 / 50 → 55 |
| `tj-museum` | Heping 25 → 25 / 30 → 30 · Hai River 35 → 30 / 40 → 35 |
| `cd-putuo` | Shuangqiao 25 → 25 / 30 → 30 · Mountain Resort 20 → 20 / 25 → 25 |
| `cd-puning` | Shuangqiao 25 → 25 / 30 → 30 · Mountain Resort 20 → 20 / 25 → 25 |
| `dt-hanging` | Old city 105 → 105 / 110 → 110 · City centre 100 → 105 / 105 → 110 |
| `dt-museum` | Old city 25 → 30 / 30 → 35 · City centre 25 → 25 / 30 → 30 |
| `py-shuanglin` | Old town 25 → 30 / 30 → 35 |
| `hh-museum` | Yuquan 35* → 50 / 45* → 55 · City centre 35* → 35 / 45* → 40 |
| `ly-longmen` | Old Town 35 → 35 / 40 → 40 · Jianxi 30 → 30 / 35 → 35 · Luolong 40 → 40 / 45 → 45 |
| `gy-museum` | Yunyan 50 → 45 / 55 → 50 · City centre 30 → 50 / 35 → 55 |
| `sys-industry` | Zhongjie 30 → 45 / 35 → 50 · Heping 40 → 30 / 45 → 35 |
| `yj-museum` | City centre 20 → 40 / 25 → 45 · Changbai Mountain 170 → 165 / 175 → 170 |
| `yanji.1` | City centre 10 → 20 / 15 → 25 · Changbai Mountain 170 → 170 / 175 → 175 |
| `yc-zhenbeibu` | Xingqing 50 → 50 / 55 → 55 · Jinfeng 45 → 45 / 50 → 50 |
| `yc-museum` | Xingqing 30 → 25 / 35 → 30 · Jinfeng 10 → 10 / 15 → 10 |
| `xn-kumbum` | City centre 50 → 50 / 55 → 55 · Chengxi 50 → 45 / 55 → 50 |
| `xn-museum` | City centre 25 → 15 / 30 → 20 · Chengxi 20 → 15 / 30 → 20 |
| `kg-id-kah` | Old city 5 → 15 / 10 → 25 · City centre 15 → 20 / 20 → 25 · East Lake 15 → 15 / 20 → 20 |
| `北京朝阳站` | Dongcheng 40 → 40 / 45 → 45 · Wangfujing 40 → 40 / 45 → 45 |
| `西安北站` | Bell Tower 30 → 30 / 35 → 35 · Qujiang 45 → 45 / 50 → 50 |
| `重庆西站` | Jiefangbei 35 → 35 / 40 → 40 · Chaotianmen 35 → 35 / 40 → 40 |
| `重庆北站` | Jiefangbei 30 → 35 / 35 → 40 · Chaotianmen 30 → 30 / 35 → 35 |
| `重庆东站` | Jiefangbei 30 → 30 / 35 → 35 · Chaotianmen 30 → 30 / 35 → 35 |
| `桂林西站` | Guilin centre 45 → 45 / 50 → 50 · Yangshuo 105 → 105 / 110 → 110 |
| `张家界西站` | Wulingyuan 50 → 45 / 55 → 50 · Yongding 30 → 35 / 35 → 40 |
| `深圳北站` | Luohu 30 → 30 / 35 → 35 · Futian 40 → 40 / 45 → 45 · OCT 45 → 45 / 50 → 50 |
| `福田站` | Luohu 35 → 35 / 40 → 40 · Futian 15 → 10 / 20 → 10 · OCT 30 → 35 / 35 → 40 |
| `厦门北站` | Zhongshan Road 45 → 45 / 50 → 50 · Old port 45 → 45 / 50 → 50 · Lujiang waterfront 45 → 45 / 50 → 50 |
| `哈尔滨西站` | Daoli 35 → 40 / 40 → 45 · Songbei 50 → 30 / 55 → 35 |
| `敦煌站` | Shazhou 50 → 50 / 55 → 55 · Mingsha Mountain 30 → 30 / 35 → 35 |
| `乌鲁木齐站` | Saybag 40 → 40 / 45 → 45 · City centre 45 → 40 / 50 → 45 · Hongguangshan 40 → 45 / 45 → 50 |
| `天津站` | Heping 15 → 15 / 20 → 20 · Hai River 15 → 15 / 20 → 25 |
| `承德南站` | Shuangqiao 40 → 50 / 45 → 55 · Mountain Resort 50 → 30 / 55 → 35 |
| `大同南站` | Old city 40 → 40 / 45 → 45 · City centre 35 → 35 / 40 → 40 |
| `呼和浩特东站` | Yuquan 50 → 50 / 55 → 55 · City centre 40 → 40 / 45 → 45 |
| `武汉站` | Jianghan Road 30 → 30 / 35 → 35 · Hankou 35 → 35 / 40 → 40 · Wuchang 30 → 30 / 35 → 35 |
| `黄山北站` | Tunxi Old Street 50 → 30 / 55 → 35 · Tunxi 50 → 30 / 55 → 35 · Hongcun 65 → 65 / 70 → 70 |
| `景德镇北站` | Taoxichuan 30 → 30 / 35 → 35 · City centre 35 → 35 / 40 → 40 |
| `贵阳北站` | Yunyan 25 → 30 / 30 → 35 · City centre 30 → 30 / 35 → 35 |
| `大理站` | Old town 35 → 35 / 40 → 40 · Xizhou 65 → 65 / 70 → 70 · Lakeside 30 → 30 / 35 → 35 |
| `银川站` | Xingqing 50 → 45 / 55 → 50 · Jinfeng 35 → 30 / 40 → 35 |
| `西宁站` | City centre 20 → 20 / 25 → 25 · Chengxi 35 → 35 / 40 → 40 |
| `珠海站` | Senado 20 → 20 / 25 → 25 · Peninsula 20 → 20 / 25 → 25 |

## L3b

### 26 December 2026 · eight new points · 八处新坐标

Compared with `4ae682e` before adding the [eight points](point-review.md#l3-mapped-places). The same 279 plans (1,178 days) were rebuilt with `tripTimelines` in English and Simplified Chinese, with all walking guides and each trip replayed from its first day. Both languages gave identical times. No conflicts on either build. These are sample plans, without live traffic or personal data.

**26 days changed, 23 by more than 15 minutes.** Every change involved a plan requesting Tiananmen Square. The former stand-alone visit contained only the suggested 90 minutes. A zero in its old travel column means that travel was unspecified. With the normal city schedule, journeys, meals and other visits can now fill that day. In longer trips the square can move to arrival day, releasing a full day for Mutianyu. This explains large changes to day endings and total travel.

与 `4ae682e` 比较，重算 279 个示例行程、1,178 天。中英文时间一致，前后均无冲突。26 天发生变化，以下 23 天超过 15 分钟，全部来自选了天安门广场的行程。原先只安排 90 分钟游览，交通栏为零表示未估算。现在可同日安排交通、用餐及其他景点。多日行程可把广场移到抵达日，空出整天去慕田峪。

- **Unchanged** — 61 plans from `dayCases()` and 41 maximum recommended stays at Balanced pace, the 41 city, 21 route and 34 regional guides from `guidePlans()`, and the 34 default regions with the start adjustment above. None of the other 18 L3 places changed any time.
- **Place** — all 19 `guidePlans().place(p)` samples from 13 January 2027, including base travel days. Public pages show steps and advice, without clock times.
- **Probe** — 19 five-day Balanced trips from the same date, each with just that place requested in its planning city.
- **Pair** — Beijing from the same date with both `palace` and `tiananmen-square` requested. The number after the pace is the length in days. All three one-day plans fit both full visits. The planner may separate them when other dates are available.

Normal local estimates to the square, standard / slower travel in minutes, are Dongcheng 20 / 25, Wangfujing 15 / 20, Palace Museum 15 / 20, Jingshan 15 / 20 and Beihai 20 / 25. These use the existing `ride` model with district or sight centres. The square and museum points are about 1.25 km apart. The planner’s general pairing allowance is 25 minutes. Check the actual entry slots and security arrangements. No transfer was calculated for the other seven pins.

前往广场的普通 / 较慢交通估时（分钟）为东城 20 / 25、王府井 15 / 20、故宫 15 / 20、景山 15 / 20、北海 20 / 25。广场和故宫的参考点直线距离约 1.25 公里。顺路推荐按通用的 25 分钟预留转场，请核对入场时段与安检安排。另七处只标位置，不计算车程。

### Days over 15 minutes · 变动超过 15 分钟的日期

Same matching rule as above. The other three changes were Pair Relaxed 1 D1 (+15), Pair Balanced 1 D1 (+15) and Pair Full 3 D3 (+10).

| Plan and day | Local date | Largest change | Shift (min) | Total travel (min) |
|---|---|---|---:|---|
| Place tiananmen-square D1 | 2027-01-13 | `last finish` 10:30 → 19:40 | +550 | 0 → 90 |
| Probe tiananmen-square D1 | 2027-01-13 | `dinner start` 18:05 → 17:30 | -35 | 105 → 100 |
| Probe tiananmen-square D2 | 2027-01-14 | `last finish` 10:30 → 19:20 | +530 | 0 → 110 |
| Probe tiananmen-square D3 | 2027-01-15 | `after-night end` 19:15 → 19:35 | +20 | 340 → 360 |
| Probe tiananmen-square D4 | 2027-01-16 | `last finish` 19:35 → 19:05 | -30 | 120 → 90 |
| Probe tiananmen-square D5 | 2027-01-17 | `lunch start` 12:40 → 12:15 | -25 | 90 → 100 |
| Pair Relaxed 3 D1 | 2027-01-13 | `dinner start` 18:05 → 17:30 | -35 | 105 → 100 |
| Pair Relaxed 3 D2 | 2027-01-14 | `last finish` 11:30 → 19:50 | +500 | 0 → 340 |
| Pair Relaxed 5 D1 | 2027-01-13 | `dinner start` 18:05 → 17:30 | -35 | 105 → 100 |
| Pair Relaxed 5 D2 | 2027-01-14 | `last finish` 11:30 → 19:50 | +500 | 0 → 340 |
| Pair Relaxed 5 D3 | 2027-01-15 | `return start` 15:05 → 19:45 | +280 | 340 → 75 |
| Pair Relaxed 5 D4 | 2027-01-16 | `last finish` 21:00 → 20:30 | -30 | 120 → 90 |
| Pair Balanced 3 D1 | 2027-01-13 | `dinner start` 18:05 → 17:30 | -35 | 105 → 100 |
| Pair Balanced 3 D2 | 2027-01-14 | `last finish` 10:30 → 19:15 | +525 | 0 → 340 |
| Pair Balanced 5 D1 | 2027-01-13 | `dinner start` 18:05 → 17:30 | -35 | 105 → 100 |
| Pair Balanced 5 D2 | 2027-01-14 | `last finish` 10:30 → 19:15 | +525 | 0 → 340 |
| Pair Balanced 5 D3 | 2027-01-15 | `total travel` 340 → 95 | -245 | 340 → 95 |
| Pair Full 1 D1 | 2027-01-13 | `move:jingshan start` 12:25 → 14:10 | +105 | 115 → 105 |
| Pair Full 3 D1 | 2027-01-13 | `dinner start` 18:05 → 17:30 | -35 | 105 → 100 |
| Pair Full 3 D2 | 2027-01-14 | `last finish` 09:30 → 19:05 | +575 | 0 → 340 |
| Pair Full 5 D1 | 2027-01-13 | `dinner start` 18:05 → 17:30 | -35 | 105 → 100 |
| Pair Full 5 D2 | 2027-01-14 | `last finish` 09:30 → 19:05 | +575 | 0 → 340 |
| Pair Full 5 D3 | 2027-01-15 | `total travel` 340 → 115 | -225 | 340 → 115 |

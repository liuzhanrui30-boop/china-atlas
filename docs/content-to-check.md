# Day plans · content to check

The day planner uses the bundled place, access, dining, transport and budget records. These are open questions for a future content review. No live checks were made.

## New places without coordinates

[The L3 review](attractions-review.md) lists 19 additional destinations without a surveyed entrance, the missing official facts and the photo backlog. They are separate from the earlier inventory of stored coordinates. 新增 19 个景点均待补入口坐标，未计入原有坐标清单。

## Beijing, Xi’an and Shanghai

- Which venues require the original foreign passport specifically, accept another document, or require no ID? Confirm Jingshan, Beihai, Mutianyu, Temple of Heaven, both Summer Palaces, the Drum Tower, 798 galleries, Xi’an City Wall, both Xi’an towers, Giant Wild Goose Pagoda, Huaqing, Xi’an Museum, Mount Hua, Yuyuan, Fuxing Park, Shanghai Tower and Jing’an Temple. For Shanghai Museum, verify branch and exhibition requirements. Public-walk guidance covers only the outdoor route. The Capital Museum registration note is date-specific.
- Which advance windows and release times apply by date, venue and branch? The Shaanxi History Museum record says up to five days. The Palace Museum week-before reminder and other review dates are planning prompts, not release dates. Check each timed admission, including Mutianyu lifts and Xi’an Museum, before adding numbers.
- What admission, opening, last-entry and closing information is missing for the Capital Museum and Mount Hua? What seasonal gate, hall, ruin, tower, ferry and special exhibition cutoffs apply? Confirm the winter schedule of Shaanxi History Museum and the dates of the Xi’an tower seasons. A park schedule does not establish its halls’ hours. Confirm exceptional closures and holiday openings separately.
- Which step-free entrances, one-way paths and actual taxi drop-offs are usable? Check the authored starting points and walking sequences on site. Confirm the Shanghai Museum branch with the ticket holder. Suggested walk durations are adjustable.
- Can the approximate WGS84 centres be checked against surveyed points? Twelve match the regional coordinates in `src/regionLocations.json`. The other 26 are approximate planning centres. They are used for distance estimates only. The app uses the existing Chinese destinations for driver directions.
  - Beijing — Jingshan, Beihai, Temple of Heaven, Qianmen, both Summer Palaces, Drum Tower, 798 and Olympic Park.
  - Xi’an — Bell Tower, Muslim Quarter, Drum Tower, Shaanxi History Museum, Giant Wild Goose Pagoda, Grand Tang Ever-Bright City, Qujiang, Huaqing and the calligraphy street.
  - Shanghai — Yuyuan, Nanjing Road, Xintiandi, Fuxing Park, Lujiazui, Shanghai Tower, the postal district and Jing’an Temple.

## Meals and travel

- What are the current per-dish ranges for each local dish, and which dishes are available at breakfast? The catalog has names and transliterations, without a verified menu price for each dish. The three guide cities also have breakfast and takeaway phrases for foods to ask about. No vendor or availability is implied. Only the existing meal budget per person is apportioned. Can two suitable dishes be verified for each dietary need? A request card is available even where no suitable dish can be confirmed.
- Which regional bases without a matching city menu have a second documented dish, Chinese spelling and a menu range? Confirm those before adding more choices.
- R4b classifies the 123 catalogue dishes by meal. Which everyday breakfast choices and other dishes from the catalogue are available in each district? A waiter card asks about availability. Confirm ingredients separately, especially for travellers with food needs.
- Which local transport legs have a confirmed line, station, accessible exit, approximate fare and interchange time? Where is the correct station or terminal for each specific ticket? No station is inferred from a city name. A labelled time allowance is used when coordinates are unavailable. The taxi estimate uses 1.35 times straight-line distance, the R4b fare bands and a pickup allowance. Check actual routes, tolls, local tariffs and pickup points. The public transport figures remain budget allowances. Confirm the public option for each long leg and the airport on the traveller’s ticket.
- All points in `dayPoints.json`, `dayStations.json`, `dayEvenings.json` and `dayEveningStops.json` are approximate WGS84 coordinates, longitude first. The [coordinate review](point-review.md) records the 45 Wikidata corrections and the remaining open cases. Other planning estimates use the existing guides and local knowledge. Check the 41 city centres, 264 catalogue sights, hotel district centres, dining meeting points, stations, airports, evening venues and nearby walks against ground locations. They do not identify exact entrances.
- Can each suggested overnight district be matched to a reliable centre? Hotel text is private and is never geocoded. First and last legs currently use base centres or time allowances. The precise location of the hotel and actual road conditions will affect timing.
- Which evening streets, waterfronts, covered venues and nearby walks are accessible on each date? Verify the indoor alternatives on holidays and on days without recorded opening hours. Check programme times and access separately for theatres.
- What are the final return lift, shuttle and gate times for the outlying day trips? The early return allowance is a planning target where a closing time is missing. It cannot confirm a last lift.

## R4c · first visits and coordinate review

- All 41 first-visit lists use existing catalogue sights. No new admission price, schedule or reservation rule has been added. Check the actual dates of Harbin’s ice season and the evening lighting and last admissions for each night route before travel.
- New or clarified walking suggestions in Luoyang, Hongcun, Sanlitun and Yangshuo use approximate WGS84 planning points. Verify access, especially whether Hongcun’s Moon Pond, water lanes and South Lake require village admission or have evening restrictions. Confirm the actual Yangshuo landing and arrangements for bags with the cruise operator. Match the Yulong River jetty to the ticket.
- Run `node --import tsx tools/check-points.mjs` from the repository root with network access. Review `docs/point-review.md` before changing any stored coordinate. Start with Anfu Road and Wukang Road. A linear street may be pinned at its midpoint rather than the junction. Check the entrance or boarding point used by the itinerary.
- The checker uses only the official Wikidata API. Raw replies, failed responses and partial reports live under `dist/review/R4c/`. Rerun after an interruption to reuse successful answers. `--offline` reads only that cache. A pending row has not been checked. Compare nearby features for a consistent mainland coordinate shift before moving any point. The report includes rejected candidates so a reviewer can distinguish a bad match from an inaccurate pin.

## R5 · first twelve cities

Run `node node_modules/tsx/dist/cli.mjs tests/print-guides.ts` to recreate the twelve bilingual files under `dist/review/R5/`. The review copy includes the two regional walks, the existing return visits and the proposed time at each stop. The routes use the catalogue visit budget. Times for crossings and queues are planning allowances. Local checks and a public-source review of 30 randomly selected records are still pending.

All twelve city guides and 90 catalogue walks have the requested sections. The access notes describe terrain. A level section does not establish step-free access from the street through a whole site. No new route is certified step-free. For the nine new sight files the day planner continues to use its existing points. Keeping them in one place lets the separate point review update them.

The monthly figures describe rough city temperatures in °C, rounded to broad intervals. Compare each set with local climate normals and the crowd notes with local holiday travel notices. The holiday windows describe visitor pressure, including travel from the mainland to Hong Kong. They do not define statutory days off. Mountain weather can differ sharply from town.

Please check these details before adding more precise instructions.

| City | Open questions |
| --- | --- |
| Beijing | Which ramp route connects the palace courts, and which park entrances avoid steps? Confirm access to upper galleries at the Capital Museum’s Muxidi site. |
| Xi’an | Which pit entrances are accessible on the day? At Yongning Gate, which approaches bypass the stairs? Which Mount Hua return connections are operating? |
| Shanghai | Which collections and accessible entrances are in use at People’s Square? Confirm the current ramp approaches to the Bund. The walk does not assume that a given bronze or ceramics display is at this branch. |
| Chengdu | Which Panda Base gate and shuttle stops serve the open enclosures with the least climbing? Check the shadow puppet gallery location before specifying a floor. |
| Chongqing | Which lifts connect Cangbai Road and the riverfront? Can both cableway terminals be reached without steps? Where does a vehicle reach the upper end of Longmenhao? |
| Guilin | Which pier and landing apply to each sailing and water level? Can the traveller board with a wheelchair? Which Yulong sections have separate raft returns and bike drop-offs? |
| Zhangjiajie | Which gate, shuttle and last descent match each route? Confirm the current direction of the cave circuit, underground boat operation and access to the canyon section. |
| Hangzhou | Which tea paths are public during picking? Where can someone who cannot cross Gongchen Bridge by the stairs reach the west bank? |
| Suzhou | Which garden thresholds have ramps or alternative paths? Which east-shore access point works for the Jinji Lake sunset walk? The catalogue destination can be on a different stretch of shore. |
| Guangzhou | Which Yuexiu entrance minimises steps to the Five Rams? Which museum and tower lifts serve the selected levels? |
| Hong Kong | Which ferry deck has the appropriate gangway at the current tide? Confirm any closures on Lugard Road, the Wisdom Path and the descent to Big Wave Bay. |
| Lijiang | Which shuttle serves the chosen cableway and which paths are open above it? Where can a car reach the edge of Dayan? Dali Old Town and Erhai stay under the existing Lijiang catalogue ID and require a separate journey. |

## R4d meal checks

- Ask local kitchens to check the default stock, cooking fat, soy sauce, chilli oil and nut garnishes, especially for noodles, braised dishes and hotpot. Fish and shellfish share the seafood flag. Ingredient marks describe common preparations and cannot rule out other ingredients or cross-contact.
- Verify halal preparation and certification with the venue. A dish flagged for a halal enquiry has a plausible preparation at a halal kitchen. No venue or dish here is certified by the app.
- Check local variations in fillings for Xi’an roujiamo, Datong shaomai and Shenyang dumplings, and seasonal availability of bamboo shoots and water vegetables. Keep dishes usually served raw, offal and unfamiliar specialities out of automatic meal suggestions.

## R4d route checks

### Day trips by train

Check the dated timetable in both directions, especially the first usable departure, last return and the connecting shuttle. These are planning allowances in minutes. A start time in the day plan does not establish that a train runs at that time.

| Route | To station | At station | Train | To sight | What to confirm |
|---|---:|---:|---:|---:|---|
| Yanji West to Changbaishan | 35 | 30 | 80 | 50 | Check direct service, the seasonal connection to the north slope visitor centre, last admission and last descent. |
| Lijiang to Dali | 35 | 30 | 120 | 40 to Old Town, 35 to Erhai | Check the return from Panxi and the last Dali train. The Lijiang and regional walks start in Panxi. The separate Dali guide uses Longkan pier. Confirm pickup times for each. |
| Guiyang to Anshun West | 30 | 30 | 45 | 60 | Check which Guiyang station is on the ticket, timed entry at Huangguoshu and the last shuttle back to Anshun West. |
| Guiyang to Kaili South | 30 | 30 | 65 | 70 | Check the Guiyang station, the last village shuttle and the road connection to Kaili South before staying for the Xijiang lights. |
| Chengdu East to Leshan | 40 | 30 | 60 | 40 | Check both trains and the local connection to the Giant Buddha entrance. |
| Xi’an North to Huashan North | 45 | 30 | 45 | 35 | Check both trains, access to the visitor centre and the last descent from Mount Hua. |

Station names and routes come from the rail, regional and city transport records. The Lijiang train uses the upper end of the range in `src/rail.ts` and the Old Town transfer follows `src/moreCities.json`. The other durations are allowances to verify. Reverse the transfers on the way back and keep 30 minutes at the departure station each way. Allow five more minutes at each end for slower transfers. The separate buffer on days when changing cities is unchanged.

Check long road estimates against local conditions. Beyond the first 40 road kilometres, allow 70 km/h on ordinary through routes and 55 km/h on mountain approaches. Allow extra time in bad weather.

## R5b · dated notices

The reviewer checked the sources on 25 December 2026. Only the title and dates were visible on the Beitou Hot Spring Museum page, so that notice keeps its 24 December check date. See the [release checklist](release-1.0.md) for the final review.

### Maintaining a notice

1. Append one object to `src/notices.json`. Use the catalogue sight `id` when there is a partner, such as `sh-museum` for regional stop `sh3`. The Xi’an Museum regional stop `sn3` shares the catalogue ID `small-pagoda`. For a regional sight without a catalogue partner use its real key, such as `sn2` for Mount Hua. Tianmen Mountain is `tianmen`.
2. Set `from`, `until` and `checked` using China calendar dates in `YYYY-MM-DD`. Both ends are inclusive. Use `null` for an unannounced end. The page gives the period and an action. The check date and sources appear under Details. An undated sight view uses today in China.
3. Set `source` to the public HTTPS announcement and `text` to an array with English first and Simplified Chinese second. Use one short action sentence. Put the background in bilingual `detail` and an optional `caution`. Use `additionalSources` for further HTTPS links. Only set `closed` to `true` when the entire sight is unavailable. Independent notices can overlap. Set `ticketRequired` to `true` when paid admission temporarily replaces the regular admission policy. Explain any free entry exceptions in `detail`. Leave ongoing changes out of the permanent walk.
4. To extend the same arrangement, update `until` and refresh `checked` and `source` against the new announcement. To end it, set `until` to the last affected date. If service resumes on a Monday, the preceding Sunday is the final affected day. If the advice changes, end the old record and add a new one for the new interval.
5. Run `node node_modules/tsx/dist/cli.mjs --test tests/notices.test.ts tests/closures.test.ts`. Add date cases for changes to the published windows. The reader uses bundled records offline. A change reaches devices with the next app or cached web update. Opening the source needs a connection.

Check for a reopening notice for the Tianmen city cableway or the two Mount Hua paths. Check the People’s Square exhibition end date and admission arrangements again before 2027-11-14.

### R5c follow-up

The reviewer supplied the checks dated 24 December 2026. The source links for time-limited notices are in `src/notices.json`. No live checks were made in this workspace.

- Luoyang Museum (`ly-museum`, regional `ha3`) needs an official reopening date. The estimated year of work gives no final day. Check the beer museum’s own announcement for the planned partial opening on 21 February and the late June 2027 target. Huilan Pavilion’s planned reopening in late December 2026 remains unconfirmed. Recheck access before publishing.
- Beitou’s outdoor bath still needs an official reopening announcement. The current source is a travel blog. Check the hot spring museum separately for October 2027 and confirm the new Taipei 101 price after the deck work.
- Inner Mongolia Museum moved in June 2025. City and regional visits use the new building at 内蒙古自治区呼和浩特市赛罕区新华东街76号 内蒙古博物院(新馆). The regional weather area stays at 111.77, 40.84. Verify the specific entrance on site. See [the move report](https://i.ifeng.com/c/8wwhRwc4ZsL).
- Confirm the WGS84 arrival and return point for the Mogao Digital Exhibition Center on Yangguan East Road. The cave point only locates the visit. Confirm Shenzhen Bay Park Metro Exit D2 separately from the park.
- [Jiaxiu Pavilion](https://news.qq.com/rain/a/20260902A05C0Q00) has Monday exceptions for public holidays. Only published calendars in the app override Monday. Check new calendars as they appear. [Taipei’s National Palace Museum](https://www.npm.gov.tw/Articles.aspx?sno=02007001&l=1) lists its own exceptional Mondays. Confirm dates before adding any exceptions.
- [Tibet Museum](https://wlt.xizang.gov.cn/xccx/lytg/202609/t20260920_559836.html) needs confirmation of the existing May–October 09:00–17:00 hours and last entry. Recheck the China Industrial Museum hours after 31 March 2027. The earlier 09:00–17:00 guide range is retained for later dates. Confirm the Hanging Temple climbing quota for subsequent seasons.
- Run `node node_modules/tsx/dist/cli.mjs tests/print-days.ts --closures` for bilingual Luoyang and Qingdao examples in `dist/review/R5c/`.

## R5b · second group of city guides

Run `node node_modules/tsx/dist/cli.mjs tests/print-guides.ts` to refresh the bilingual printouts in `dist/review/R5b/` and the earlier twelve in `dist/review/R5/`. The Xi’an walk now totals 210 minutes at the pits. Lunch and transport are separate.

All 90 walks have both languages and all required fields. The access notes describe terrain. An unverified lift, boarding point or accessible route is never a guarantee of step-free travel. Compare the rounded city temperature ranges with local climate normals and the crowds with holiday travel reports. Check the reviewer’s sample of 30 records against public sources, including the following open questions before adding more detail.

| City | Questions for review |
| --- | --- |
| Shenzhen | Which path from exit D2 avoids steps at the bay? Which entrances to the former workshops at OCT Loft are level? |
| Nanjing | Which chambers at Zhonghua Gate are open? How can visitors reach the museum’s indoor street without stairs? |
| Xiamen | Which landing and return pier serve each sailing? When can the garden’s uphill paths be bypassed? |
| Harbin | Which shows are at the Hongjun Street museum building? Which warming rooms and accessible routes are in service this ice season? |
| Dunhuang | Confirm the museum street suffix and public entrance. Which Mogao visitor route and films are in use? Check the links between the Yumen remains. |
| Tianjin | Which lower quays between Jinwan Square and Yongle Bridge have ramps? Where do riverside works interrupt the walk? |
| Qingdao | Confirm the Dahedong transfer for Taiqing and the open coastal stretches. Which bridge or beach closures apply in rough seas? |
| Luoyang | Which Longmen crossing and exit are operating? The catalogue’s old town walk uses Lijing Gate. Does the reviewer want a separate continuation to Luoyi Ancient City? |
| Wuhan | Confirm the day’s ferry landings and gangway access. The English catalogue name also mentions Hankou. The Tanhualin walk stays in Wuchang and describes the river crossing separately. |
| Huangshan | Are Yungu and Yuping both operating, and is the path via Bright Summit open? Check the local notices for the last descent before committing to a traverse. |
| Changsha | Which textiles are originals on display at Hunan Museum? Check island metro service and the shopping centre lift route to Wenheyou. |
| Kunming | Which Dragon Gate paths are open and in which direction? Check what is on display in the provincial bronze galleries. |
| Dali | Confirm the Gantong link to Jade Belt Road and where riders can return bikes at Longkan. Lijiang retains the Panxi walk and the Fuxing Road route. Dali uses Longkan and the eastern lanes to Erhai Gate. |
| Sanya | Check the supervised swimming area at Yalong Bay, forest park shuttle order and available help boarding at both ends of the island crossing. |
| Macao | Check current pedestrian links and lift access in Cotai. For a Zhuhai excursion, check entry and return conditions for the traveller’s documents on both sides. No nationality-specific rules or exchange rates are assumed. |

## R5d · indoor venue closure review

The middle column lists visits that depend on a particular interior or a single museum complex. The last column flags mixed routes where access to part of the site may change independently. A dash means there is no separate entry in that column. Check the chosen studio at the Sculpture Porcelain Factory and the individual winery on the Helan foothills. The catalogue names an activity for each. No closure has been inferred.

| City · 城市 | Main venue or interior · 主要室内场所 | Also check · 部分场馆或混合游线 |
| --- | --- | --- |
| Ürümqi 乌鲁木齐 | `xinjiang-museum` 新疆维吾尔自治区博物馆、`xinjiang-ich` 新疆非遗馆 | `grand-bazaar` 新疆国际大巴扎 |
| Chengde 承德 | `cd-puning` 普宁寺、`cd-museum` 承德博物馆 | `cd-resort` 承德避暑山庄、`cd-putuo` 普陀宗乘之庙 |
| Datong 大同 | `dt-huayan` 华严寺、`dt-museum` 大同市博物馆 | `dt-yungang` 云冈石窟、`dt-hanging` 悬空寺、`dt-yingxian` 应县木塔 |
| Pingyao 平遥 | `py-bank` 日升昌票号、`py-county` 平遥县衙、`py-shuanglin` 双林寺、`py-qiao` 乔家大院 | — |
| Hohhot 呼和浩特 | `hh-dazhao` 大召寺、`hh-museum` 内蒙古博物院、`hh-zhaojun` 昭君博物院 | — |
| Jingdezhen 景德镇 | `jd-workshop` 陶艺体验、`jd-kiln` 御窑博物馆、`jd-museum` 景德镇中国陶瓷博物馆 | `jd-taoxichuan` 陶溪川文创街区 |
| Guiyang 贵阳 | `gy-museum` 贵州省博物馆 | `gy-jiaxiu` 甲秀楼、`gy-qingyun` 青云市集 |
| Shenyang 沈阳 | `sys-palace` 沈阳故宫、`sys-marshal` 张氏帅府、`sys-museum` 辽宁省博物馆、`sys-industry` 中国工业博物馆 | `sys-beiling` 北陵公园与清昭陵 |
| Yanji 延吉 | `yj-museum` 延边博物馆 | `yj-folk` 中国朝鲜族民俗园 |
| Yinchuan 银川 | `yc-wine` 贺兰山东麓酒庄、`yc-museum` 宁夏博物馆 | `yc-tombs` 西夏陵 |
| Xining 西宁 | `xn-kumbum` 塔尔寺、`xn-museum` 青海省博物馆、`xn-tibetan` 青海藏文化博物院 | `xn-dongguan` 东关清真大寺 |
| Lhasa 拉萨 | `ls-potala` 布达拉宫、`ls-jokhang` 大昭寺、`ls-museum` 西藏博物馆 | `ls-sera` 色拉寺辩经 |
| Kashgar 喀什 | — | `kg-id-kah` 艾提尕尔清真寺、`kg-bazaar` 喀什大巴扎、`kg-tomb` 香妃园 |
| Taipei 台北 | `tp-palace` 国立故宫博物院（台北）、`tp-101` 台北101 | `tp-longshan` 龙山寺与万华、`tp-beitou` 北投温泉 |

## R5d · guide questions for review

The 14 city files include all six catalogue walks each. The minute splits are suggested uses of the catalogue time, including breaks and transfers on longer outings. They are not timetables. Monthly ranges are rounded city estimates. Compare with local climate normals, especially in high country. Mountain conditions can differ sharply from the city. The holiday reminder is shared across guides and describes travel demand, not local public holiday dates.

The closure table above is a review list. No live closures, new prices or booking windows were inferred. The guide files omit unverified gate names, lift locations and promises of step-free access. No new coordinates, advance booking intervals or passport flags were added. Entry and permit wording follows the existing catalogue and regional notes. Check rules for the traveller’s documents and actual route before departure.

| City | Questions for the reviewer |
| --- | --- |
| Ürümqi | How does the regional museum currently handle foreign passports? Which Heavenly Lake shuttles can take a wheelchair? The second outing stays in town at Shuimogou and the craft museum. |
| Chengde | Which temple terraces and hillside shuttle stops are open? Is there step-free access to the museum terrace on Shiziyuan Road? |
| Datong | Which Yungang caves are resting, and which entrances have level access? Check the tower interior at Yingxian and separate access to the Hanging Temple balconies. |
| Pingyao | Which wall gates allow visitors to come down, and where can a car meet the inn’s luggage cart? Confirm the traveller’s permitted transit area before routing through Pingyao. |
| Hohhot | Which natural history exhibits are currently on view at the new museum? Confirm the flight’s airport separately. |
| Jingdezhen | Which studios in the Sculpture Porcelain Factory currently accept visitors and ship overseas? Check market dates, the step-free links between the kiln vaults and the Huangling return cable car. |
| Guiyang | Which waterfall paths and shuttle stops are available at high water? Which Xijiang gate has the final onward connection to Kaili South? |
| Shenyang | Which rooms at the Zhang mansion and which scrolls in Hunnan are on view? Check public viewing access at Fushun and current border arrangements for the Dandong riverfront. |
| Yanji | Confirm the Water Market at 2599 参花街 and check the two separate Changbai approaches. Which summit transfers accept wheelchairs? Check any extra border excursion separately. |
| Yinchuan | Which winery and visitor entrance does the traveller intend? Confirm family access there, the shuttle to Tomb 3 and whether the bronze ox is on display. |
| Xining | Confirm current foreign visitor access for the entire lake route and any detours. Which dancing-figure pottery is on view? Check visitor areas at Dongguan and the butter sculptures at Kumbum. |
| Lhasa | Have the licensed operator confirm permits, boarding documents and the agreed route, including any seasonal limits. Check the Jokhang terrace, Sera debates and the optional high pass. The shorter Sera outing stays in Lhasa. |
| Kashgar | Ask a licensed agency about the permitted extent of the lake drive and any extra border permission. Confirm the Sunday market location and which areas at Id Kah admit visitors. |
| Taipei | Check current Taiwan entry rules separately. Is the Jadeite Cabbage at the northern branch? Confirm the Jiufen return bus and step-free access at the chosen private bath or hotel in Beitou. |

## R5e · closure check follow-up

The operator supplied these findings for the R5d guides. Temporary dates belong in the dated notices. Check the catalogue, notices and regional links together after the parallel changes merge.

| Sight | Checked guidance |
| --- | --- |
| `tp-beitou` 北投温泉 | The Hot Spring Museum is under restoration until October 2027. The public outdoor bath has no confirmed reopening date. Use Beitou Park and the museum exterior. Thermal Valley closes on Mondays. For rain or an evening soak, check a private bath or hotel. |
| `tp-101` 台北101 | The outdoor deck on 91 was due to reopen in mid-January 2027. The walk uses the indoor decks on 88 and 89. Confirm reopening and the planned price increase before publishing. |
| `hh-museum` 内蒙古博物院 | The museum moved in June 2025 to 76 Xinhua East Street, Saihan District (赛罕区新华东街76号), near Hohhot East station. Verify that the merged map links and driver card point to the new building. |
| `gy-jiaxiu` 甲秀楼 | The pavilion closes on Mondays except public holidays. The walk stays on the riverside and the bridge outside. |
| `tp-palace` 国立故宫博物院（台北） | The museum charges admission. Check that the merged booking text reflects this in both languages. |
| `ls-museum` 西藏博物馆 | Opening hours are shorter in winter. The walk gives no fixed opening or closing times. |

## Photo wish list

- Inner Mongolia Museum, new building or an exhibit (`hh-museum`, `nm3`). For an exterior, verify the new site at 76 Xinhua East Street, Hohhot.

## Rail estimates reviewed on 26 December 2026

Operator review of the linked reports, with the date of travel still to be checked in China Railway 12306. Use the actual station names and train numbers on the tickets. The quoted fastest train is a reference point. The planner reserves the upper end of a range.

- [Wuhan and Chongqing](https://m.gmw.cn/2026-10/10/content_1304573901.htm) use Hankou (汉口站) and Chongqing North. The 11 October 2026 change brought the fastest journey down to 3 h 53 min. Allow 4–6 hours. Slower services still run.
- [Chengdu and Wuhan](https://m.gmw.cn/2026-10/17/content_1304576499.htm) use Chengdu East and Hankou. The fastest reported time is 5 h 15 min. Allow 5¼–7 hours. No verified coordinates were supplied for Hankou. Do not use the point for Wuhan station.
- [Beijing and Chengde](https://m.gmw.cn/2025-06/19/content_1304063416.htm) retain the 1–1½ hour allowance despite the fastest reported 49 minutes between Beijing Chaoyang and Chengde South.
- [Hong Kong and Zhangjiajie](https://www.chinanews.com.cn/dwq/2024/06-15/10234506.shtml) retain the 6½–8 hour allowance. The reported direct service took 6 h 22 min in 2024.

### Still to verify from the full source

The reviewer saw only search extracts for the following pairs. Keep the existing estimates until the operator can confirm the services and stations.

- Xi’an to Shanghai, Nanjing and Dunhuang
- Shanghai to Xiamen, Guilin and Qingdao
- Nanjing to Xiamen
- Chengdu to Guilin
- Guilin to Zhangjiajie
- Zhangjiajie to Guangzhou and Shenzhen
- Beijing to Changsha
- Luoyang to Shanghai
- Xining to Dunhuang, including the unconfirmed claim of 5 h 12 min direct from 1 July 2026
- Dunhuang to Ürümqi
- Xining to Lhasa
- Ürümqi to Kashgar, including the unconfirmed sleeper estimate of about 16 hours

### Changed estimates within the planner’s city groups

These are planning allowances for a connection in either direction. Check each leg before booking. Add 60 minutes at the same station or 120 minutes between stations, for at most two changes and at most eight hours in total. The table compares the previous default timeline with the new rail allowance. The old full-day warning used four hours in flight mode plus airport time. Those pairs still suggest comparing flights. The Macao estimate covers rail to or from Zhuhai, with border time extra.

| Group | Pair | Previous | Rail estimate | Change |
| --- | --- | --- | --- | --- |
| North and northeast | Chengde – Tianjin | 3–8 h, planned 8 h | 4 h 12 min | Beijing |
| North and northeast | Chengde – Datong | 3–8 h, planned 8 h | 6 h | Beijing |
| North and northeast | Chengde – Pingyao | 3–8 h, planned 8 h | 8 h | Beijing |
| North and northeast | Chengde – Hohhot | 3–8 h, planned 8 h | 6 h 30 min | Beijing |
| North and northeast | Chengde – Shenyang | 3–8 h, planned 8 h | 6 h 30 min | Beijing |
| North and northeast | Datong – Tianjin | 3–8 h, planned 8 h | 5 h 12 min | Beijing |
| North and northeast | Pingyao – Tianjin | 3–8 h, planned 8 h | 7 h 12 min | Beijing |
| North and northeast | Hohhot – Tianjin | 3–8 h, planned 8 h | 5 h 42 min | Beijing |
| North and northeast | Hohhot – Pingyao | 3–8 h, planned 8 h | 6 h 30 min | Datong |
| East | Jingdezhen – Suzhou | 3–8 h, planned 8 h | 6 h 30 min | Huangshan |
| East | Jingdezhen – Nanjing | 3–8 h, planned 8 h | 6 h 30 min | Huangshan |
| Central | Changsha – Luoyang | 3–8 h, planned 8 h | 8 h | Wuhan |
| Southwest | Chongqing – Kunming | Full day, 4 h flight | 7 h | Guiyang |
| Southwest | Guiyang – Lijiang | Full day, 4 h flight | 8 h | Kunming |
| Southwest | Dali – Guiyang | Full day, 4 h flight | 6 h 30 min | Kunming |
| South coast and islands | Macao – Shenzhen | 3–8 h, planned 8 h | 4 h 30 min | Guangzhou |

## Unchecked coordinates

All **835 unmatched points** in the 25 December 2026 review remain **unchecked**. No coordinates changed in this group. These are the original record keys after the file’s # separator. The [point inventory](point-review.md#all-points) gives each bilingual name, stored point and rejected candidates.

### `src/dayPoints.json` · 247

- Beijing · `beijing.sights.798`, `beijing.sights.qianmen`, `beijing.sights.shichahai`, `beijing.sights.drum-tower`, `beijing.hotels.Wangfujing`
- Xi’an · `xian.sights.wall`, `xian.sights.muslim-quarter`, `xian.sights.tang-city`, `xian.sights.calligraphy`, `xian.hotels.Qujiang`, `xian.airports.XIY`
- Shanghai · `shanghai.sights.bund`, `shanghai.sights.sh-museum`, `shanghai.sights.nanjing-road`, `shanghai.sights.xintiandi`, `shanghai.sights.wukang`, `shanghai.sights.west-bund`, `shanghai.sights.lujiazui`, `shanghai.sights.tower`, `shanghai.sights.postal`, `shanghai.dining`
- Suzhou · `suzhou.sights.pingjiang`, `suzhou.sights.shantang`, `suzhou.dining`
- Hangzhou · `hangzhou.sights.west-lake`, `hangzhou.sights.bai`, `hangzhou.sights.hefang`, `hangzhou.sights.imperial-street`, `hangzhou.sights.longjing`, `hangzhou.hotels.Hubin`, `hangzhou.dining`
- Chengdu · `chengdu.sights.panda-base`, `chengdu.sights.chengdu-teahouse`, `chengdu.hotels.Taikoo Li`, `chengdu.airports.TFU`, `chengdu.airports.CTU`
- Chongqing · `chongqing.sights.liziba`, `chongqing.sights.yangtze-cableway`, `chongqing.sights.ciqikou`, `chongqing.sights.longmenhao`, `chongqing.airports.CKG`, `chongqing.dining`
- Guilin · `guilin.sights.li-river`, `guilin.sights.yulong-river`, `guilin.sights.xingping`, `guilin.sights.west-street`, `guilin.hotels.Guilin centre`, `guilin.airports.KWL`, `guilin.dining`
- Zhangjiajie · `zhangjiajie.sights.wulingyuan`, `zhangjiajie.sights.golden-whip`, `zhangjiajie.sights.zhangjiajie-canyon`, `zhangjiajie.dining`
- Lijiang · `lijiang.sights.baisha`, `lijiang.sights.dali-old-town`, `lijiang.sights.erhai`, `lijiang.dining`
- Guangzhou · `guangzhou.sights.yongqing`, `guangzhou.sights.yuexiu`, `guangzhou.hotels.Liwan`, `guangzhou.hotels.Zhujiang New Town`
- Shenzhen · `shenzhen.sights.oct-loft`, `shenzhen.sights.nantou`, `shenzhen.sights.dafen`, `shenzhen.sights.shenzhen-museum`, `shenzhen.hotels.Futian`, `shenzhen.hotels.OCT`, `shenzhen.airports.SZX`, `shenzhen.dining`
- Hong Kong · `hongkong.sights.victoria-harbour`, `hongkong.sights.ngong-ping`, `hongkong.sights.central-market`, `hongkong.sights.m-plus`, `hongkong.sights.dragon-back`, `hongkong.hotels.West Kowloon`, `hongkong.dining`
- Nanjing · `nanjing.sights.ming-xiaoling`, `nanjing.sights.fuzimiao`, `nanjing.sights.zhonghua-gate`, `nanjing.hotels.Fuzimiao`, `nanjing.hotels.Xinjiekou`, `nanjing.dining`
- Xiamen · `xiamen.sights.zhongshan-road-xm`, `xiamen.sights.hulishan`, `xiamen.sights.huandao`, `xiamen.hotels.Zhongshan Road`, `xiamen.hotels.Old port`, `xiamen.hotels.Lujiang waterfront`, `xiamen.dining`
- Harbin · `harbin.sights.saint-sophia`, `harbin.sights.sun-island`, `harbin.sights.harbin-opera`
- Dunhuang · `dunhuang.sights.crescent-lake`, `dunhuang.sights.shazhou-market`, `dunhuang.hotels.Mingsha Mountain`, `dunhuang.airports.DNH`, `dunhuang.dining`
- Ürümqi · `urumqi.sights.grand-bazaar`, `urumqi.sights.shuimogou`, `urumqi.sights.xinjiang-ich`, `urumqi.hotels.City centre`, `urumqi.hotels.Hongguangshan`, `urumqi.airports.URC`, `urumqi.dining`
- Tianjin · `tianjin.sights.tj-avenues`, `tianjin.sights.tj-porcelain`, `tianjin.sights.tj-river`, `tianjin.sights.tj-italian`, `tianjin.hotels.Hai River`, `tianjin.airports.TSN`, `tianjin.dining`
- Qingdao · `qingdao.sights.qd-badaguan`, `qingdao.sights.qd-zhanqiao`, `qingdao.sights.qd-beer`, `qingdao.sights.qd-laoshan`, `qingdao.sights.qd-may-fourth`, `qingdao.airports.TAO`, `qingdao.dining`
- Chengde · `chengde.sights.cd-jinshanling`, `chengde.sights.cd-museum`, `chengde.sights.cd-luohe`, `chengde.dining`
- Datong · `datong.sights.dt-wall`, `datong.hotels.Old city`, `datong.hotels.City centre`, `datong.dining`
- Pingyao · `pingyao.center`, `pingyao.sights.py-wall`, `pingyao.sights.py-bank`, `pingyao.sights.py-county`, `pingyao.sights.py-street`, `pingyao.sights.py-qiao`, `pingyao.hotels.Old town`, `pingyao.dining`
- Hohhot · `hohhot.sights.hh-grassland`, `hohhot.sights.hh-saishang`, `hohhot.sights.hh-zhaojun`, `hohhot.sights.hh-horqin`, `hohhot.hotels.City centre`, `hohhot.dining`
- Luoyang · `luoyang.sights.ly-shaolin`, `luoyang.sights.ly-old-town`, `luoyang.sights.ly-yingtian`, `luoyang.dining`
- Wuhan · `wuhan.sights.wh-hubu`, `wuhan.sights.wh-ferry`, `wuhan.sights.wh-east-lake`, `wuhan.sights.wh-tanhualin`, `wuhan.hotels.Jianghan Road`, `wuhan.airports.WUH`, `wuhan.dining`
- Huangshan · `huangshan.sights.hs-huizhou`, `huangshan.sights.hs-tunxi`, `huangshan.sights.hs-museum`, `huangshan.hotels.Tunxi Old Street`, `huangshan.dining`
- Jingdezhen · `jingdezhen.sights.jd-taoxichuan`, `jingdezhen.sights.jd-workshop`, `jingdezhen.sights.jd-kiln`, `jingdezhen.sights.jd-taoyangli`, `jingdezhen.sights.jd-museum`, `jingdezhen.sights.jd-wuyuan`, `jingdezhen.hotels.Taoxichuan`, `jingdezhen.hotels.City centre`, `jingdezhen.dining`
- Changsha · `changsha.sights.cs-yuelu`, `changsha.sights.cs-pozi`, `changsha.sights.cs-taiping`, `changsha.sights.cs-xiejiaping`, `changsha.hotels.IFS`, `changsha.airports.CSX`, `changsha.dining`
- Guiyang · `guiyang.sights.gy-xijiang`, `guiyang.sights.gy-qingyun`, `guiyang.sights.gy-qianling`, `guiyang.hotels.City centre`, `guiyang.dining`
- Kunming · `kunming.sights.km-green-lake`, `kunming.sights.km-flower`, `kunming.sights.km-western-hills`, `kunming.sights.km-old-street`, `kunming.hotels.City centre`, `kunming.dining`
- Dali · `dali.sights.dl-erhai`, `dali.sights.dl-xizhou`, `dali.sights.dl-town`, `dali.sights.dl-cangshan`, `dali.sights.dl-shuanglang`, `dali.hotels.Old town`, `dali.hotels.Lakeside`, `dali.dining`
- Sanya · `sanya.sights.sy-yalong`, `sanya.sights.sy-rainforest`, `sanya.sights.sy-nanshan`, `sanya.sights.sy-bay`, `sanya.sights.sy-market`, `sanya.hotels.Sanya Bay`, `sanya.hotels.Yalong Bay`, `sanya.airports.SYX`, `sanya.dining`
- Shenyang · `shenyang.sights.sys-marshal`, `shenyang.sights.sys-zhongjie`, `shenyang.sights.sys-beiling`, `shenyang.dining`
- Yanji · `yanji.sights.yj-changbai`, `yanji.sights.yj-market`, `yanji.sights.yj-folk`, `yanji.sights.yj-university`, `yanji.sights.yj-river`, `yanji.hotels.City centre`, `yanji.hotels.Changbai Mountain`, `yanji.dining`
- Yinchuan · `yinchuan.sights.yc-wine`, `yinchuan.sights.yc-market`, `yinchuan.dining`
- Xining · `xining.sights.xn-lake`, `xining.sights.xn-tibetan`, `xining.sights.xn-mojia`, `xining.hotels.City centre`, `xining.dining`
- Lhasa · `lhasa.sights.ls-barkhor`, `lhasa.sights.ls-yamdrok`, `lhasa.sights.ls-sera`, `lhasa.dining`
- Kashgar · `kashgar.sights.kg-old-city`, `kashgar.sights.kg-bazaar`, `kashgar.sights.kg-livestock`, `kashgar.sights.kg-karakul`, `kashgar.sights.kg-tomb`, `kashgar.hotels.Old city`, `kashgar.hotels.City centre`, `kashgar.hotels.East Lake`, `kashgar.airports.KHG`, `kashgar.dining`
- Macao · `macao.sights.mo-senado`, `macao.sights.mo-fortress`, `macao.sights.mo-taipa`, `macao.sights.mo-coloane`, `macao.hotels.Senado`, `macao.hotels.Peninsula`
- Taipei · `taipei.sights.tp-palace`, `taipei.sights.tp-101`, `taipei.sights.tp-longshan`, `taipei.sights.tp-jiufen`, `taipei.sights.tp-beitou`, `taipei.hotels.North Gate`, `taipei.hotels.Main Station`

### `src/dayEvenings.json` · 133

- Beijing · `beijing.0`, `beijing.2`, `beijing.3`
- Xi’an · `xian.0`, `xian.1`, `xian.2`, `xian.3`, `xian.4`, `xian.5`
- Shanghai · `shanghai.0`, `shanghai.1`, `shanghai.2`, `shanghai.3`, `shanghai.4`, `shanghai.5`
- Suzhou · `suzhou.0`, `suzhou.1`, `suzhou.2`
- Hangzhou · `hangzhou.0`, `hangzhou.1`, `hangzhou.2`
- Chengdu · `chengdu.2`
- Chongqing · `chongqing.0`, `chongqing.1`, `chongqing.2`, `chongqing.3`
- Guilin · `guilin.0`, `guilin.1`, `guilin.2`, `guilin.3`, `guilin.4`, `guilin.5`
- Zhangjiajie · `zhangjiajie.0`, `zhangjiajie.1`, `zhangjiajie.2`, `zhangjiajie.3`, `zhangjiajie.4`
- Lijiang · `lijiang.0`, `lijiang.1`, `lijiang.2`, `lijiang.3`
- Guangzhou · `guangzhou.0`, `guangzhou.1`, `guangzhou.2`
- Shenzhen · `shenzhen.0`, `shenzhen.1`, `shenzhen.2`
- Hong Kong · `hongkong.1`, `hongkong.2`
- Nanjing · `nanjing.0`, `nanjing.1`, `nanjing.3`
- Xiamen · `xiamen.0`, `xiamen.1`, `xiamen.2`
- Harbin · `harbin.0`, `harbin.1`, `harbin.2`
- Dunhuang · `dunhuang.0`, `dunhuang.1`, `dunhuang.2`, `dunhuang.3`
- Ürümqi · `urumqi.1`, `urumqi.2`
- Tianjin · `tianjin.0`, `tianjin.1`, `tianjin.2`
- Qingdao · `qingdao.0`, `qingdao.1`, `qingdao.2`
- Chengde · `chengde.0`, `chengde.1`, `chengde.2`
- Datong · `datong.0`, `datong.1`, `datong.2`
- Pingyao · `pingyao.0`, `pingyao.1`, `pingyao.2`, `pingyao.3`
- Hohhot · `hohhot.0`, `hohhot.1`, `hohhot.2`
- Luoyang · `luoyang.0`, `luoyang.1`, `luoyang.2`
- Wuhan · `wuhan.0`, `wuhan.1`, `wuhan.2`, `wuhan.3`
- Huangshan · `huangshan.0`, `huangshan.1`, `huangshan.2`, `huangshan.3`
- Jingdezhen · `jingdezhen.0`, `jingdezhen.1`, `jingdezhen.2`
- Changsha · `changsha.0`, `changsha.1`
- Guiyang · `guiyang.0`, `guiyang.1`, `guiyang.2`, `guiyang.3`
- Kunming · `kunming.1`, `kunming.2`
- Dali · `dali.0`, `dali.1`, `dali.2`, `dali.3`
- Sanya · `sanya.0`, `sanya.1`, `sanya.2`
- Shenyang · `shenyang.0`, `shenyang.2`
- Yanji · `yanji.0`, `yanji.2`
- Yinchuan · `yinchuan.0`, `yinchuan.1`, `yinchuan.2`
- Xining · `xining.0`, `xining.1`, `xining.2`
- Lhasa · `lhasa.1`, `lhasa.2`
- Kashgar · `kashgar.0`, `kashgar.1`, `kashgar.2`, `kashgar.3`
- Macao · `macao.0`, `macao.1`, `macao.2`
- Taipei · `taipei.1`, `taipei.2`

### `src/dayEveningStops.json` · 308

- Beijing · `beijing.2`, `beijing.4`, `beijing.6`, `beijing.9`, `beijing.11`, `beijing.13`
- Xi’an · `xian.0`, `xian.1`, `xian.2`, `xian.3`, `xian.4`, `xian.5`, `xian.6`, `xian.7`, `xian.8`, `xian.9`, `xian.10`, `xian.11`
- Shanghai · `shanghai.0`, `shanghai.1`, `shanghai.2`, `shanghai.3`, `shanghai.4`, `shanghai.5`, `shanghai.6`, `shanghai.7`, `shanghai.8`, `shanghai.9`, `shanghai.10`, `shanghai.11`, `shanghai.12`, `shanghai.13`
- Suzhou · `suzhou.0`, `suzhou.1`, `suzhou.2`, `suzhou.3`, `suzhou.4`, `suzhou.5`
- Hangzhou · `hangzhou.0`, `hangzhou.1`, `hangzhou.2`, `hangzhou.3`, `hangzhou.4`, `hangzhou.5`
- Chengdu · `chengdu.1`, `chengdu.2`, `chengdu.3`, `chengdu.4`, `chengdu.6`, `chengdu.7`, `chengdu.8`, `chengdu.9`
- Chongqing · `chongqing.0`, `chongqing.1`, `chongqing.2`, `chongqing.3`, `chongqing.4`, `chongqing.5`
- Guilin · `guilin.0`, `guilin.1`, `guilin.2`, `guilin.3`, `guilin.4`, `guilin.5`, `guilin.8`, `guilin.9`, `guilin.10`, `guilin.11`
- Zhangjiajie · `zhangjiajie.0`, `zhangjiajie.1`, `zhangjiajie.2`, `zhangjiajie.3`, `zhangjiajie.4`, `zhangjiajie.5`, `zhangjiajie.6`
- Lijiang · `lijiang.0`, `lijiang.1`, `lijiang.2`, `lijiang.3`, `lijiang.4`, `lijiang.5`, `lijiang.6`, `lijiang.7`, `lijiang.8`, `lijiang.9`, `lijiang.10`, `lijiang.11`, `lijiang.12`
- Guangzhou · `guangzhou.0`, `guangzhou.4`, `guangzhou.6`, `guangzhou.7`, `guangzhou.8`, `guangzhou.9`, `guangzhou.10`
- Shenzhen · `shenzhen.0`, `shenzhen.1`, `shenzhen.2`, `shenzhen.3`, `shenzhen.4`, `shenzhen.5`, `shenzhen.6`, `shenzhen.7`, `shenzhen.8`
- Hong Kong · `hongkong.2`, `hongkong.3`
- Nanjing · `nanjing.0`, `nanjing.1`, `nanjing.2`, `nanjing.3`, `nanjing.4`, `nanjing.5`
- Xiamen · `xiamen.0`, `xiamen.1`, `xiamen.2`, `xiamen.3`, `xiamen.4`, `xiamen.5`
- Harbin · `harbin.0`, `harbin.1`, `harbin.3`, `harbin.4`, `harbin.5`, `harbin.6`, `harbin.7`, `harbin.8`, `harbin.9`
- Dunhuang · `dunhuang.0`, `dunhuang.1`, `dunhuang.2`, `dunhuang.3`, `dunhuang.4`, `dunhuang.5`
- Ürümqi · `urumqi.0`, `urumqi.1`, `urumqi.2`, `urumqi.3`, `urumqi.4`, `urumqi.5`
- Tianjin · `tianjin.1`, `tianjin.3`, `tianjin.5`
- Qingdao · `qingdao.0`, `qingdao.1`, `qingdao.2`, `qingdao.3`, `qingdao.4`
- Chengde · `chengde.0`, `chengde.1`, `chengde.2`, `chengde.3`, `chengde.4`, `chengde.5`, `chengde.6`, `chengde.7`
- Datong · `datong.0`, `datong.1`, `datong.2`, `datong.3`, `datong.4`, `datong.5`, `datong.6`, `datong.7`, `datong.8`, `datong.9`, `datong.10`
- Pingyao · `pingyao.0`, `pingyao.1`, `pingyao.2`, `pingyao.3`, `pingyao.4`, `pingyao.5`, `pingyao.6`, `pingyao.7`, `pingyao.8`
- Hohhot · `hohhot.0`, `hohhot.1`, `hohhot.2`, `hohhot.3`, `hohhot.4`
- Luoyang · `luoyang.0`, `luoyang.1`, `luoyang.2`, `luoyang.3`, `luoyang.4`, `luoyang.5`, `luoyang.6`, `luoyang.7`, `luoyang.8`, `luoyang.9`, `luoyang.10`
- Wuhan · `wuhan.0`, `wuhan.2`, `wuhan.3`, `wuhan.4`
- Huangshan · `huangshan.0`, `huangshan.1`, `huangshan.2`, `huangshan.3`, `huangshan.4`, `huangshan.5`, `huangshan.6`, `huangshan.7`, `huangshan.8`
- Jingdezhen · `jingdezhen.0`, `jingdezhen.1`, `jingdezhen.2`, `jingdezhen.3`, `jingdezhen.4`, `jingdezhen.5`, `jingdezhen.6`, `jingdezhen.7`, `jingdezhen.8`
- Changsha · `changsha.0`, `changsha.1`, `changsha.2`, `changsha.3`, `changsha.4`, `changsha.5`, `changsha.6`, `changsha.7`, `changsha.8`
- Guiyang · `guiyang.0`, `guiyang.1`, `guiyang.2`, `guiyang.3`, `guiyang.4`, `guiyang.5`
- Kunming · `kunming.0`, `kunming.1`, `kunming.2`, `kunming.3`, `kunming.4`
- Dali · `dali.0`, `dali.1`, `dali.2`, `dali.3`, `dali.4`, `dali.5`, `dali.6`, `dali.7`, `dali.8`, `dali.9`, `dali.10`, `dali.11`, `dali.12`
- Sanya · `sanya.0`, `sanya.1`, `sanya.2`, `sanya.3`, `sanya.4`, `sanya.5`, `sanya.6`, `sanya.7`, `sanya.8`
- Shenyang · `shenyang.1`, `shenyang.2`, `shenyang.3`, `shenyang.4`
- Yanji · `yanji.0`, `yanji.1`, `yanji.2`, `yanji.3`, `yanji.4`
- Yinchuan · `yinchuan.0`, `yinchuan.1`, `yinchuan.2`, `yinchuan.3`, `yinchuan.4`, `yinchuan.5`
- Xining · `xining.0`, `xining.1`, `xining.2`, `xining.3`, `xining.4`, `xining.5`, `xining.6`, `xining.7`
- Lhasa · `lhasa.0`, `lhasa.1`, `lhasa.2`, `lhasa.3`, `lhasa.4`, `lhasa.5`, `lhasa.6`, `lhasa.7`
- Kashgar · `kashgar.0`, `kashgar.1`, `kashgar.2`, `kashgar.3`, `kashgar.4`, `kashgar.5`, `kashgar.6`, `kashgar.7`, `kashgar.8`, `kashgar.9`
- Macao · `macao.0`, `macao.1`, `macao.3`, `macao.4`
- Taipei · `taipei.0`, `taipei.1`, `taipei.2`, `taipei.3`, `taipei.4`, `taipei.5`, `taipei.6`, `taipei.7`

### `src/weatherCities.ts` · 1

- Pingyao · `pingyao`

### `src/dayStations.json` · 3

- Shanghai · `上海虹桥站`
- Hong Kong · `香港上環港澳碼頭`
- Macao · `澳門外港客運碼頭`

### `src/sightGuides/beijing.json` · 4

- Beijing · `qianmen`, `shichahai`, `drum-tower`, `798`

### `src/sightGuides/xian.json` · 4

- Xi’an · `wall`, `muslim-quarter`, `tang-city`, `calligraphy`

### `src/sightGuides/shanghai.json` · 9

- Shanghai · `bund`, `sh-museum`, `nanjing-road`, `xintiandi`, `wukang`, `west-bund`, `lujiazui`, `tower`, `postal`

### `src/regionRoutes.json` · 61

- Tangkou · `ah.bases.0`
- Tunxi · `ah.bases.1`
- Beijing · `bj.bases.0`
- Chongqing · `cq.bases.0`
- Xiamen · `fj.bases.0`
- Quanzhou · `fj.bases.1`
- Dunhuang · `gs.bases.0`
- Jiayuguan · `gs.bases.1`
- Guangzhou · `gd.bases.0`
- Shenzhen · `gd.bases.1`
- Guilin · `gx.bases.0`
- Yangshuo · `gx.bases.1`
- Guiyang · `gz.bases.0`
- Zhaoxing · `gz.bases.1`
- Sanya · `hi.bases.0`
- Wanning · `hi.bases.2`
- Chengde · `he.bases.0`
- Qinhuangdao · `he.bases.1`
- Harbin · `hl.bases.0`
- Wudalianchi · `hl.bases.1`
- Luoyang · `ha.bases.0`
- Kaifeng · `ha.bases.1`
- Wuhan · `hb.bases.0`
- Yichang · `hb.bases.1`
- Wulingyuan · `hn.bases.1`
- Fenghuang · `hn.bases.2`
- Erdaobaihe · `jl.bases.0`
- Yanji · `jl.bases.1`
- Changchun · `jl.bases.2`
- Suzhou · `js.bases.0`
- Nanjing · `js.bases.1`
- Yangzhou · `js.bases.2`
- Jingdezhen · `jx.bases.0`
- Wuyuan · `jx.bases.1`
- Sanqingshan · `jx.bases.2`
- Dandong · `ln.bases.2`
- Hohhot · `nm.bases.0`
- Dalad Banner · `nm.bases.1`
- Zhongwei · `nx.bases.1`
- Xining · `qh.bases.0`
- Xi’an · `sn.bases.0`
- Qingdao · `sd.bases.0`
- Qufu · `sd.bases.1`
- Tai’an · `sd.bases.2`
- Shanghai · `sh.bases.0`
- Datong · `sx.bases.0`
- Pingyao · `sx.bases.1`
- Chengdu · `sc.bases.0`
- Tianjin · `tj.bases.0`
- Lhasa · `xz.bases.0`
- Ürümqi · `xj.bases.0`
- Kashgar · `xj.bases.1`
- Kunming · `yn.bases.0`
- Dali · `yn.bases.1`
- Lijiang · `yn.bases.2`
- Hangzhou · `zj.bases.0`
- Ningbo · `zj.bases.1`
- Hong Kong · `hk.bases.0`
- Macao · `mo.bases.0`
- Taipei · `tw.bases.0`
- Chiayi · `tw.bases.1`

### `src/regionLocations.json` · 65

- Tunxi · `ah2`, `ah3`
- Chongqing · `cq0`, `cq1`
- Xiamen · `fj1`
- Quanzhou · `fj2`
- Dunhuang · `gs1`
- Jiayuguan · `gs2`
- Guangzhou · `gd0`, `gd2`
- Shenzhen · `gd1`
- Guilin · `gx0`, `gx2`
- Zhaoxing · `gz1`
- Guiyang · `gz2`
- Sanya · `hi0`
- Haikou · `hi1`
- Wanning · `hi2`
- Chengde · `he1`, `he3`
- Qinhuangdao · `he2`
- Harbin · `hl1`
- Wudalianchi · `hl2`
- Kaifeng · `ha2`
- Wuhan · `hb0`
- Yichang · `hb2`
- Wulingyuan · `hn0`
- Changsha · `hn1`
- Fenghuang · `hn2`
- Erdaobaihe · `jl0`
- Yanji · `jl1`
- Nanjing · `js1`
- Yangzhou · `js2`
- Jingdezhen · `jx0`, `jx3`
- Wuyuan · `jx1`
- Dalian · `ln1`
- Dandong · `ln2`
- Hohhot · `nm1`
- Dalad Banner · `nm2`
- Yinchuan · `nx1`
- Xining · `qh0`, `qh2`
- Xi’an · `sn1`
- Qingdao · `sd0`
- Qufu · `sd1`
- Shanghai · `sh0`, `sh1`, `sh2`
- Chengdu · `sc0`
- Tianjin · `tj0`, `tj1`
- Lhasa · `xz1`, `xz2`
- Ürümqi · `xj0`
- Kashgar · `xj1`
- Kunming · `yn2`
- Hangzhou · `zj1`
- Hong Kong · `hk0`, `hk1`, `hk2`
- Macao · `mo2`
- Taipei · `tw0`
- Tainan · `tw1`
- Chiayi · `tw2`

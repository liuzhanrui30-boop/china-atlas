# Day plans · content to check

The day planner uses the bundled place, access, dining, transport and budget records. These are open questions for a future content review. No live checks were made.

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
- All points in `dayPoints.json`, `dayStations.json`, `dayEvenings.json` and `dayEveningStops.json` are approximate WGS84 coordinates, longitude first. These planning estimates use existing guide records and own knowledge. Check the 41 city centres, 264 catalogue sights, hotel district centres, dining meeting points, stations, airports, evening venues and nearby walks against ground locations. They do not identify exact entrances.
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

- Yangshuo’s Yulong River walk starts at Yulong Bridge in the guide, while the driver card points to Jinlong Bridge pier (金龙桥码头). Confirm a road drop-off for the walk and keep the ticketed raft pier separate.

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

The operator opened the three supplied sources on 2026-12-24. Each record carries the requested check date of 2026-12-23. No live verification was performed in this clone.

### Maintaining a notice

1. Append one object to `src/notices.json`. Use the catalogue sight `id` when there is a partner, such as `sh-museum` for regional stop `sh3`. The Xi’an Museum regional stop `sn3` shares the catalogue ID `small-pagoda`. For a regional sight without a catalogue partner use its real key, such as `sn2` for Mount Hua. Tianmen Mountain is `tianmen`.
2. Set `from`, `until` and `checked` using China calendar dates in `YYYY-MM-DD`. Both ends are inclusive. Use `null` for an unannounced end. The page gives the period and an action. The check date and sources appear under Details. An undated sight view uses today in China.
3. Set `source` to the public HTTPS announcement and `text` to an array with English first and Simplified Chinese second. Use one short action sentence. Put the background in bilingual `detail` and an optional `caution`. Use `additionalSources` for further HTTPS links. Only set `closed` to `true` when the entire sight is unavailable. Independent notices can overlap. Set `ticketRequired` to `true` only when every visitor needs a ticket and the regular admission line would mislead. Leave ongoing changes out of the permanent walk.
4. To extend the same arrangement, update `until` and refresh `checked` and `source` against the new announcement. To end it, set `until` to the last affected date. If service resumes on a Monday, the preceding Sunday is the final affected day. If the advice changes, end the old record and add a new one for the new interval.
5. Run `node node_modules/tsx/dist/cli.mjs --test tests/notices.test.ts tests/closures.test.ts`. Add date cases for changes to the published windows. The reader uses bundled records offline. A change reaches devices with the next app or cached web update. Opening the source needs a connection.

Check for a reopening notice for the Tianmen city cableway or the two Mount Hua paths. Check the People’s Square exhibition end date and admission arrangements again before 2027-11-14.

### R5c follow-up

The reviewer supplied the checks dated 24 December 2026. The source links for time-limited notices are in `src/notices.json`. No live checks were made in this workspace.

- Luoyang Museum (`ly-museum`, regional `ha3`) needs an official reopening date. The estimated year of work gives no final day. Check the beer museum’s own announcement for the planned partial opening on 21 February and the late June 2027 target. Confirm access to Huilan Pavilion before the end of December.
- Beitou’s outdoor bath still needs an official reopening announcement. The current source is a travel blog. Check the hot spring museum separately for October 2027 and confirm the new Taipei 101 price after the deck work.
- Both Inner Mongolia Museum points are pending. The city record `hh-museum` (111.736, 40.842) and regional area `nm3` (111.77, 40.84) disagree. Neither identifies a verified entrance at the June 2025 building. Until the WGS84 check, the regional map labels the Hohhot area, trip estimates omit point-based quotes, and directions use 内蒙古自治区呼和浩特市赛罕区新华东街76号 内蒙古博物院(新馆). Verify against the Qunar listing for the new building and [the move report](https://i.ifeng.com/c/8wwhRwc4ZsL) before clearing the pending flag.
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

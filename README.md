# China Atlas

[Live preview](https://liuzhanrui30-boop.github.io/china-atlas/) · [Service setup and checks](LIVE-SERVICES.md) · [Regional review](REGIONAL-REVIEW.md)

Development lives on `source`. The `main` branch serves the generated GitHub Pages preview. Use Node 24 and pnpm 11.25.0. After `pnpm install --frozen-lockfile`, run `pnpm preview:local` and open http://127.0.0.1:8737/trips to try team sync under Transfer itinerary. The public preview connects to the hosted D1 service for team sync. The planner checks the gateway before offering online chat. See [cloud setup](LIVE-SERVICES.md) for the public build settings. Keep all local credentials and data outside Git.

An offline-first China trip planner for independent travellers. Includes 34 province-level guides, English and Simplified Chinese interfaces, 18 itinerary-ready cities, 126 places and 12 themed routes. The language selection and per-city hotel addresses are stored on the device.

## Run and verify

**Current release candidate** — keep Discover map-first. Trips → Prepare groups the per-trip checklist; Today shows the correct China date or explicitly labels the preview/recap. Add a hotel address before landing. Toolkit → Travel help is offline. The assistant works offline by default. Trip options lets you copy a readable summary or transfer a route using a code, without sending hotel addresses or personal notes. For an account-backed copy, choose Team sync in the same sheet. On a second device choose Trips → Transfer itinerary, paste the code and save a new trip. To delete local travel data use Toolkit → Privacy and credits. Shared copies, the language preference and downloaded guide updates are separate.

**Operator setup** — copy `.env.example` to `.env.local` and fill in the public support email and operator name. Run `pnpm release:pages` to generate English support and privacy drafts in `dist/store-pages`. Review the drafts against actual processing, retention, operator jurisdiction and provider terms before publishing. Set both public HTTPS page URLs. Use `pnpm release:check` for configuration checks and `pnpm release:check --online` to test public page reachability. This is not a substitute for an Apple signing, entitlement, privacy manifest, SDK, device or store review. Set EXPO_PUBLIC_CONCIERGE_EMAIL only for an actively monitored mailbox. Mail requests are editable drafts, not bookings.

### DeepSeek travel agent

The Assistant keeps a short chat in memory. A new chat or reload clears the thread. With consent, the gateway receives the latest message, up to ten previous messages and the structured draft. Only a deliberate “Start from my trip” copies an itinerary into a new conversation. The projection omits stored hotel addresses, notes, visited stops and checklists. Assistant day tips are part of the draft. Only saving adds a new trip. Ordinary questions leave the current draft alone.

- Local Windows preview uses Node 24. Run `pnpm agent:setup` from this project for masked entry. It writes a plaintext key to the ignored file `.atlas-media/deepseek.env`. Do not sync or share that folder. Delete this file to disable the local key. Alternatively use the process environment. Reopen Assistant to detect changes. Use `pnpm preview:local` for a fresh build on 127.0.0.1:8737.
- The server uses `DEEPSEEK_API_KEY`, `ATLAS_PLANNER_MODEL=deepseek-flash` (or deepseek-v4-pro) and `ATLAS_DAILY_REQUEST_LIMIT=100` by default. Each provider call consumes quota including tool rounds, up to five per turn. The counter is per SQLite database and UTC date. Provider billing applies. No raw chat logs are saved by this server. Check provider terms and gateway logs.
- Use the full repository for the gateway with `pnpm media` (Node 24, dependencies installed, src, assets/map.json and server required). Set `ATLAS_ENABLE_PLANNER=1` behind authenticated infrastructure with per-user quotas, request limits, TLS and appropriate cross-origin handling. For native clients set `EXPO_PUBLIC_PLANNER_URL` to the full HTTPS /api/plan endpoint. Invited web builds can use /api/plan. The static-only preview zip and old standalone gallery container do not include the full agent. Do not make the admin port public or put provider keys into Expo variables.
- The model can query local guides and request full plans or single-day revisions. Plans are checked against city, duration, closure, daily capacity, exclusions and required stops on server and device. There is no live inventory or web search. Confirm transfers, opening hours and visa rules separately. Keep server/intent.json aligned with the catalog and run `pnpm test`.


V2.2: **Fit route** frames the trip or classic example. **Routes through this city** opens a filtered route list (for example, `/routes/beijing`). Remove the city chip to compare against the full catalog. Pick two routes, enter the same arrival date for both and review stops and transfers before planning A or B. The estimates use the local itinerary generator, not live timetables or ticket inventory.

The 18 full guides have bilingual first-day suggestions in `src/fieldNotes.ts`. Sight images use 17 offline Unsplash photos, 15 matching city assets and labeled thematic illustrations elsewhere. Keep attribution and source URLs in `src/sightPhotos.ts` and `src/cityPhotos.ts`. Check the [Unsplash License](https://unsplash.com/license) and individual Wikimedia terms before changing distribution.

Discover → Search China looks up destinations, sights, dishes and phrase cards offline. Trips → Favorites reopens saved cities and sights. Starting a new trip from a sight prioritizes it and blocks saving if it cannot fit. The trip map shows city order, not turn-by-turn directions. Regional overviews outside the itinerary catalog cannot generate day plans.

```powershell
pnpm install
pnpm web --localhost
pnpm typecheck
pnpm test
pnpm export:ios --output-dir dist/ios
pnpm export:web --output-dir dist/web
```

For static Web hosting, serve the SPA entry point for detail paths such as `/city/chengdu`. The GitHub Pages export supplies the same entry point as its `404.html` fallback.

The app keeps multiple trips on each device. **Trips** switches the active itinerary used by the map. On iOS, SQLite stores the trips and checklists. On the web they use browser storage. The map, photos, guides, ordering cards and phrasebook are bundled. Mandarin read-aloud uses browser speech synthesis when available. External bookings and maps open their respective providers.

## Updating guides

Keep the place IDs in `src/catalog.ts` stable. Each place carries a source and guide date. Use official venue, railway and immigration sources for booking and travel rules. Review changing information weekly during the pilot, including a booking walkthrough with an international passport holder.

Copy `.env.example` to `.env.local` to configure the optional HTTPS guide endpoint and support mailbox. For the web preview, allow the preview origin via CORS. Verify the endpoint on mainland Chinese networks and in both launch markets. The endpoint serves all current changes relative to the bundled version:

```json
{
  "schema": 1,
  "version": "2026-12-11.001",
  "places": {
    "palace": {
      "verified": "2026-12-11",
      "note": "Enter via the Meridian Gate. Check holiday opening notices before your visit.",
      "url": "https://intl.dpm.org.cn/visit.html"
    }
  }
}
```

Increase the trailing version number for same-day releases. A package may also change addresses, price labels, weekly closures and reservation instructions. Use `null` to clear a closure or reservation. Users update from **Toolkit → Check for guide updates**. An invalid package leaves the previous catalog available. Saved stops with newly incompatible weekly closures display a swap prompt.

## TestFlight and release

1. Confirm the map source, rights and any required map review before public distribution. The current map uses a public-domain Natural Earth development dataset. When replacing it, preserve region IDs, align city markers with the new projection and display the applicable attribution and approval number.
2. Confirm the Apple bundle ID in `app.json` under the operator’s account. Set the operator support mailbox and publish public privacy and support URLs. Check CDN logging and release settings against the store privacy declaration.
3. Link the EAS project and create a signed build.

```powershell
pnpm dlx eas-cli login
pnpm dlx eas-cli init
pnpm dlx eas-cli build --platform ios --profile production
pnpm dlx eas-cli submit --platform ios --profile production --latest
```

The submit command uploads a build to App Store Connect. Send it for external TestFlight review. Recruit ten first-time English-speaking travellers. The pilot goal is seven independent itinerary saves and first preparation task finds within ten minutes, plus three participants testing transport or reservations during real trips in China.

For the App Review demo, open the map, tap Beijing, choose a seven-day route, build the trip, check off a preparation task, then open **Today** and display a Mandarin phrase. Verify a cold start with a previously saved trip in airplane mode on an iPhone. Capture the map, itinerary and Today screens for the store listing.

**Listing draft.** China Atlas · China Trip Planner. Explore Chinese destinations, build a day-by-day trip, prepare with practical checklists, and keep addresses and Mandarin phrases on your phone. Initial App Store territories are the United States and United Kingdom.

## Asset credits

- Map data made with [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), public domain. The preview uses the projected and simplified 1:10m Admin 1 layer, v5.1.2.
- Beijing · [20090528 Beijing Forbidden City 8074.jpg](<https://commons.wikimedia.org/wiki/File:20090528_Beijing_Forbidden_City_8074.jpg>) by Jakub Hałun, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- Xi’an · [Yongningmen, Xi'an City Wall, Xi'an.jpg](<https://commons.wikimedia.org/wiki/File:Yongningmen,_Xi%27an_City_Wall,_Xi%27an.jpg>) by YikyuenG, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Shanghai · [Shanghai skyline from the bund.jpg](<https://commons.wikimedia.org/wiki/File:Shanghai_skyline_from_the_bund.jpg>) by Pxfuel / Wikimedia Commons, [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Suzhou · [The Humble Administrator's Garden, Suzhou, China (37825378061).jpg](<https://commons.wikimedia.org/wiki/File:The_Humble_Administrator%27s_Garden,_Suzhou,_China_(37825378061).jpg>) by Ray in Manila, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0).
- Hangzhou · [West lake-1, Hangzhou.jpg](<https://commons.wikimedia.org/wiki/File:West_lake-1,_Hangzhou.jpg>) by Rasbin1986, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Chengdu · [Anshun Bridge at night.jpg](<https://commons.wikimedia.org/wiki/File:Anshun_Bridge_at_night.jpg>) by Travel Coffee Book, [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en).
- Chongqing · [202308 Hongya Cave at night from Qiansimen Bridge.jpg](<https://commons.wikimedia.org/wiki/File:202308_Hongya_Cave_at_night_from_Qiansimen_Bridge.jpg>) by Jonashtand, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Guilin · [Guilin Li River.jpg](<https://commons.wikimedia.org/wiki/File:Guilin_Li_River.jpg>) by xiquinhosilva, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0).
- Zhangjiajie · [1 tianzishan wulingyuan zhangjiajie 2012.jpg](<https://commons.wikimedia.org/wiki/File:1_tianzishan_wulingyuan_zhangjiajie_2012.jpg>) by chensiyuan, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Lijiang · [1 lijiang old town yulong xueshan 2012.jpg](<https://commons.wikimedia.org/wiki/File:1_lijiang_old_town_yulong_xueshan_2012.jpg>) by chensiyuan, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Guangzhou · [Canton Tower at night Guangzhou 2024 dllu.jpg](<https://commons.wikimedia.org/wiki/File:Canton_Tower_at_night_Guangzhou_2024_dllu.jpg>) by Daniel Lu (User:dllu), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Shenzhen · [Skyline of Shenzhen from Hong Kong.jpg](<https://commons.wikimedia.org/wiki/File:Skyline_of_Shenzhen_from_Hong_Kong.jpg>) by Sparktour, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Hong Kong · [Hong Kong Victoria Harbour - Hong Kong.jpg](<https://commons.wikimedia.org/wiki/File:Hong_Kong_Victoria_Harbour_-_Hong_Kong.jpg>) by Donatingpictures, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Nanjing · [Qinhuai River Night.jpg](<https://commons.wikimedia.org/wiki/File:Qinhuai_River_Night.jpg>) by SQFP, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0).
- Xiamen · [2018年的鼓浪屿.jpg](<https://commons.wikimedia.org/wiki/File:2018%E5%B9%B4%E7%9A%84%E9%BC%93%E6%B5%AA%E5%B1%BF.jpg>) by -森屿-, [CC BY 2.5](https://creativecommons.org/licenses/by/2.5).
- Harbin · [West facade of St. Sophia Cathedral, Harbin (20230721150450).jpg](<https://commons.wikimedia.org/wiki/File:West_facade_of_St._Sophia_Cathedral,_Harbin_(20230721150450).jpg>) by N509FZ, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Dunhuang · [Crescent Lake from the Singing Sand Dunes (20230918101214).jpg](<https://commons.wikimedia.org/wiki/File:Crescent_Lake_from_the_Singing_Sand_Dunes_(20230918101214).jpg>) by N509FZ, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).
- Ürümqi · [Tianchi Lake of Tian Shan.jpg](<https://commons.wikimedia.org/wiki/File:Tianchi_Lake_of_Tian_Shan.jpg>) by 螺钉, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0).

Local photos use reduced-resolution Wikimedia derivatives and are cropped to fit their frames.

## 旅行相册与本地后台

在一个终端运行 `pnpm media`。在另一个终端设置 `$env:EXPO_PUBLIC_MEDIA_URL = "http://localhost:8787"`，然后运行 `pnpm web --localhost`。打开 http://localhost:8788 管理游客作品。填写署名、城市和标题，选择已获授权的 JPEG、PNG 或 MP4，再点击发布。前台「旅行相册」可按城市、作者及媒介筛选，点击署名相册入口可查看同一署名的全部作品。请为不同游客使用可区分的署名。

媒体文件和 SQLite 索引保存在 `.atlas-media/`，重启后保留。可通过 `ATLAS_MEDIA_DIR` 选择持久目录，备份时同时备份文件和数据库。生产部署需将只读接口（默认 8787）置于 HTTPS 域名下，通过 `EXPO_PUBLIC_MEDIA_URL` 配置 App。后台（默认 8788）仅供本机操作。

内置西湖摄影由 [Rasbin1986](https://commons.wikimedia.org/wiki/File:West_lake-1,_Hangzhou.jpg) 拍摄，采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 许可。内置天坛视频为 Virginia McFadden 与 Ben Stokely 在 1937 年拍摄的旅行影像，来源署名 [John Kees](https://commons.wikimedia.org/wiki/File:1937_The_Temple_of_Heaven_-_part_2_VP8.webm)。本版转码、截取 20 秒并提取一帧封面，衍生作品沿用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。

## 语言与翻译

地图、行程、攻略、相册和工具支持英文与简体中文。游客作品标题及署名保留原文。双语短句在本地匹配；手动提交其他文本时，通过 MyMemory 在线翻译。网络或额度不足时仍可查询离线短句。发布前需按实际在线翻译、媒体服务与日志配置核对隐私披露。

## 受邀体验版

体验者用带 `?invite=…` 的 HTTPS 链接打开网页，无需注册。行程链接包含日期、偏好和排列后的游览点，酒店地址及清单记录留在发送者设备。浏览器首次联网加载并完成缓存后，地图、基本攻略、已保存的行程及短句可在离线状态打开。视频、外部预订、在线翻译及收件表单需要联网。

通过邀请站点提交的体验反馈和人工定制请求，可在本机管理后台的「体验反馈与定制请求」查看。团队根据访客自愿提供的邮箱自行回复。普通本地 Web 环境若没有收件接口，人工定制请求会暂存在浏览器中并显示本地回执。后台可删除留言和撤下已上传的相册素材。表单提交不会自动创建预订或发邮件。

重新构建并启动体验服务：

```powershell
$env:EXPO_PUBLIC_PREVIEW = '1'
pnpm export:web --output-dir dist/invite
$env:ATLAS_PREVIEW_DIR = 'dist/invite'
$env:ATLAS_PREVIEW_INVITE = [guid]::NewGuid().ToString('N')
$env:ATLAS_MEDIA_PORT = '8790'
$env:ATLAS_ADMIN_PORT = '8791'
Write-Output ('Local invite: http://localhost:8790/?invite=' + $env:ATLAS_PREVIEW_INVITE)
pnpm media
```

公网测试时，将 HTTPS 隧道只指向 `127.0.0.1:8790`，在隧道地址后带上同一个邀请参数，仅把完整邀请链接发给测试者。管理后台保持在 `http://localhost:8791/`。临时隧道依赖电脑、体验服务和隧道进程在线。需要测试真实攻略更新时，可通过 `ATLAS_CONTENT_FILE` 指定符合上方格式的 JSON 文件。

# China Atlas 1.0.0

[Open the map](https://liuzhanrui30-boop.github.io/china-atlas/) · [Plan a trip](https://liuzhanrui30-boop.github.io/china-atlas/plan/) · [Travel tools](https://liuzhanrui30-boop.github.io/china-atlas/toolkit/) · [Help](https://liuzhanrui30-boop.github.io/china-atlas/support/) · [Privacy](https://liuzhanrui30-boop.github.io/china-atlas/privacy/)

China Atlas helps you plan a trip to China and follow it day by day in English or Simplified Chinese. One Expo project runs on the web, iPhone and Android. This repository contains the 1.0.0 release candidate. The linked website may still serve an earlier version.

## Plan your trip

1. **Choose a route.** Start with the map or one of 21 featured routes. Set your dates, pace and must-see places. The city planner covers 41 cities and 283 sights. You can also plan a trip in any of the [34 regions](REGIONAL-REVIEW.md).
2. **Check each day.** Review travel time, suggested visits, meals and hotel nights. Move a stop, adjust a visit or add your own note. Check opening times and booking conditions with the venue before you go. Booking links open the provider’s site.
3. **Save before you leave.** You can plan and save without an account. In Trips, open **Trip options → Take your trip offline**. Save a bilingual day card or print the itinerary. On the web, check the offline copy and download photos while you have Wi-Fi. Browsers can clear stored data.
4. **On the day.** Open **Today** to see your next stop or reservation. Show the Chinese address to a driver, look up a station or use the built-in phrases offline. Record expenses and split them with your group.

## Sharing and online services

Share a link without signing in. Anyone with the link can read the shared plan. Your booking details, hotel addresses, notes and spending stay out of it. The recipient can review the days before saving a copy.

Where available, sign in for team sharing or choose personal backup. Booking details and notes have their own backup switch. Keep your sign-in key private. Online Helper and translation depend on the services available in your region. Check the provider names before you agree to send a question, text or photo.

Purchases are unavailable on the web and iPhone. Android passes and subscriptions require Google Play and configured products. Agency requests and partner links depend on the operator’s settings.

## 在中国旅行

从地图选城市，或从精选路线开始。填好日期、人数和想去的景点，逐日核对交通、住宿和预约。无需注册即可把行程保存在本机。

出发前，在「行程」中打开「行程选项」→「离线行程单」，保存双语每日路线卡。网页版可提前下载照片。途中打开「今天」查看下一站和预订，向司机出示中文地址，也可离线查车站、用常用语或记录支出。

行程链接可直接发给旅伴，持有链接的人都能查看。链接不含预订、酒店地址、备注和支出。账号备份需自行开启，预订和备注另行选择。在线小助手和翻译取决于所在地区和服务配置，发送前请核对服务商。

仓库中的 1.0.0 仍待负责人验收。网页和 iPhone 不提供购买。安卓付费方案需开通 Google Play 商品。旅行社请求和合作链接按实际配置显示。

[Changes in 1.0.0 · 版本变化](CHANGELOG.md) · [发布清单](docs/release-1.0.md) · [Travel sources](TRAVEL-SOURCES.md) · [Venue review](VENUE-REVIEW.md) · [Service records](LIVE-SERVICES.md) · [Map sources](MAP-SOURCES.md) · [Photo licences](PHOTO-SOURCES.md)

## Run and verify

With the project dependencies available, use Node 24. The second test run selects the Cloudflare Worker fixture. Both runs include local SQLite tests.

~~~powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/tsx/dist/cli.mjs --test "tests/*.test.ts" "tests/*.test.mjs"
$env:ATLAS_TEST_WORKER = 'cloudflare'
node node_modules/tsx/dist/cli.mjs --test "tests/*.test.ts" "tests/*.test.mjs"
Remove-Item Env:ATLAS_TEST_WORKER
node deploy/release-check.mjs --no-env-file
~~~

### Pages and browser checks

The operator runs browser checks on a fresh matching Pages export in `dist/github-pages`. The [browser runner](tests/check-browser.mjs) starts with an export. To reuse an existing export, run the suites individually. Include the [Play checks](docs/google-play.md#操作员验证), [guide checks](docs/campaigns.md#导出后的检查) and [map gestures](docs/r9b-gestures.md).

~~~powershell
node tests/upgrade-browser.mjs
node tests/account-retry-browser.mjs
node node_modules/tsx/dist/cli.mjs tests/agency-browser.mjs
node tests/guides-browser.mjs
node tests/home-speed-browser.mjs
node tests/smooth-browser.mjs
~~~

Measure a cold home page in installed Chrome with `node tests/home-speed-browser.mjs`. To compare an earlier export, run `node tests/home-speed-browser.mjs --build dist/earlier-pages --report-only` with the same browser and web base. The test serves only that export on loopback. It uses gzip, a fresh 390 × 844 context per run, a 1.6 Mbit/s connection, 150 ms latency and 4× CPU slowdown. Service workers are blocked for this measurement. The offline suite tests installation separately.

Use the median of three runs. LCP must be at most 4 s, CLS at most 0.05 and time to the live map, search and shortcuts at most 3 s. The first visible route photo is timed from navigation too. Report mode still fails if a measurement is missing.

The [first script limit](deploy/home-budget.mjs) is 298,175 bytes gzip, 2% above the measured 292,329 bytes and capped at 420,000 bytes. Pinch zoom must reach a median of at least 50 fps and a minimum of 40 fps. See the [review measurements](docs/r9b-gestures.md#10-review-results--10-复核结果). Browser checks use test services. Verify signing, purchases, device permissions and backups separately on real devices.

See [owner-managed hosting](docs/hosting.md) for addresses, private data transfer and rollback. Keep secrets server-side. The defaults in [publicConfig.json](src/publicConfig.json) still use the earlier sites. The operator must supply the staging and production addresses before switching hosts.

### Photo translation

The hosted `POST /api/sign` endpoint takes one re-encoded JPEG and a target language. It accepts no remote URL. The gateway serves at most ten line pairs and does not save photos to its database or media store. Photo reading has its own daily budget and an allowance per account or signed-out installation. See [usage settings](docs/s4-usage.md). Use `EXPO_PUBLIC_SIGN_URL` to override the public HTTPS endpoint. Test with a public sign containing no personal data. Failure or cancellation leaves text and offline phrases available.

### Helper

Local tools work without an online provider. For online questions, the app asks for permission to send the question, recent messages and the selected trip or draft. Saved hotel addresses, booking numbers and private notes are excluded. Review suggested changes before saving. Confirm current admission and transport details separately.

For optional services, see [provider settings](docs/ai-providers.md), [usage limits](docs/s4-usage.md), [account access](docs/r6-accounts.md) and [backup](docs/s3-backup.md).

### Updating guides

Keep IDs stable and check sources before changing time-sensitive fields. The hosted owner console can publish and revert individual updates. The app checks for a cumulative package at **Toolkit → Prepare → Check for guide updates**. A malformed package leaves the last good version available. The schema is in [guideSchema.ts](src/guideSchema.ts). A local example follows.

~~~json
{
  "schema": 1,
  "version": "2026-12-18.002",
  "places": {
    "palace": {
      "verified": "2026-12-18",
      "note": "Use Meridian Gate and check holiday exceptions before travelling.",
      "url": "https://intl.dpm.org.cn/visit.html"
    }
  }
}
~~~

### TestFlight preparation

The owner runs `node deploy/release-check.mjs --no-env-file --online` with the public operator settings supplied by the release environment. This project checklist cannot certify store approval. Confirm distribution rights, map review, data disclosures, provider and hosting terms, supported territories, signing and the app identifier. Test in-app account deletion, equivalent sign-in choices, consent before sharing data, reporting and blocking, and rights to third-party services. Keep digital purchases off on iPhone. Provide reviewer access. Verify the no-network start, accessible text, voice, secure key storage, file sharing, media and handoff on actual devices. See [Apple’s review guidelines](https://developer.apple.com/app-store/review/guidelines/).

~~~powershell
pnpm exec expo export --platform ios --platform android --output-dir dist/native
pnpm release:pages
node deploy/release-check.mjs --no-env-file --online
~~~

Use the Apple developer’s authorized EAS project for a signed build and TestFlight when ready. No submission or payment is performed by the above commands.

## Asset credits

[Map layers and illustrations](MAP-SOURCES.md) · [Landmarks and regions](PHOTO-SOURCES.md) · [Additional regional media](MEDIA-CREDITS.md) · [City photos](src/cityPhotos.ts) · [Early sight photography](src/sightPhotos.ts)

- Map data made with [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), public domain. The map uses the projected and simplified 1:10m Admin 1 layer, v5.1.2.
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

内置西湖摄影由 [Rasbin1986](https://commons.wikimedia.org/wiki/File:West_lake-1,_Hangzhou.jpg) 拍摄，采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 许可。内置天坛视频为 Virginia McFadden 与 Ben Stokely 在 1937 年拍摄的旅行影像，来源署名 [John Kees](https://commons.wikimedia.org/wiki/File:1937_The_Temple_of_Heaven_-_part_2_VP8.webm)。本版转码、截取 20 秒并提取一帧封面，衍生作品沿用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。

## 旧邀请站点

仅限受邀访客使用带 `?invite=…` 的链接访问。反馈表单可选填回复邮箱，收到服务端回执才表示送达。提交失败时请保留内容并重试。历史定制请求仍可在后台查看。当前旅行社请求另见[开通和删除说明](docs/agency.md)。

以下命令用于在本机构建并启动旧邀请站点。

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

该入口仅用于兼容早期邀请流程。主产品的隐私说明、公开反馈、媒体授权、攻略编辑和云端限额见 [服务说明](LIVE-SERVICES.md)。

# China Atlas 安卓封闭测试交接

本轮沿用 0.9.0 数据格式。包名固定为 `app.chinaatlas.travel`。首次上传前逐字核对。应用没有数字会员、订阅、购买或外部数字付款入口。酒店和车票链接由外部旅行服务处理。将来新增数字权益时，安卓端须先接入 Google Play Billing。

## 负责人操作顺序

1. 在 Play Console 完成开发者身份、联系方式及设备验证，创建免费应用 China Atlas，默认英语，增加简体中文，类别选旅行与本地。核对开发者展示名称、运营主体、支持渠道和版权授权。联系信息使用 `ATLAS_OPERATOR_NAME`、`EXPO_PUBLIC_SUPPORT_EMAIL` 对应的已核实资料。不要把凭据放进仓库、截图或普通反馈。
2. 在已授权的云端环境发布含本轮 `server/cloud.mjs`、`server/support.mjs` 和 `server/admin.html` 的服务。入口在 `sites/china-atlas-cloud/worker.mjs`。核实数据库已应用现有迁移，尤其是 `0003_support.sql`，本轮无需新表。确认允许正式网页来源，原生无 Origin 请求也能使用。更新前旧服务不接受两字段举报。
3. 由操作员构建并发布同版网页。以 `src/publicConfig.json` 的 `web` 值为站点根，保留仓库子路径。将 `privacy` 的完整公开地址填入隐私政策，将站点根拼接 `/delete-account/` 填入删除账号网址。中文分别为 `/privacy/zh/`、`/delete-account/zh/`。用未登录的浏览器打开两个语言版本，核对联系方式、服务商、保留期、页面可达性和隐私承诺。若正式账号服务改变，先使静态页面的 `config.cloud` 与应用的 `syncURL` 指向同一服务。
4. 用专门的测试账号做端到端核对。发送一条无个人信息的助手举报，在管理后台“游客服务”确认出现原因和回答。再举报一张测试影像，核对编号，试用下架、屏蔽和取消屏蔽。安排值班人员处理举报和侵权请求，确认处置时限。用两个可丢弃账号分别从应用和网页删除，确认旧登录失效、旅伴退出共享、本机行程保留。不要删除真实旅客账号。
5. 在负责人管理的 EAS 项目中核对项目归属、签名和历史版本。首次关联由负责人完成 `eas init`，按提示把项目关联写入动态 Expo 配置。核对 `eas build:version:get --platform android`。如已有上架版本，先用 `eas build:version:set --platform android` 对齐远端最大版本号。生产构建自动递增。不要把生成项目里的本地版本号当作上传号。
6. 完成下方检查后，使用 `eas build --platform android --profile production` 生成 AAB。首次在 Play Console 手动上传至内部测试并配置 Play 应用签名，检查安装、升级和权限。之后可以在 Play Console 把同一制品提升到封闭测试，避免为相同版本重复上传。
7. 若采用 EAS Submit，负责人在 Play Console 授予服务账号所需的最小测试轨道权限。将本机凭据放在仓库外，与 `eas.json` 中两个 `android.serviceAccountKeyPath` 设置一致。后续新制品可选择 `eas submit --platform android --profile internal --id <构建编号>` 或 `eas submit --platform android --profile closed --id <构建编号>`。前者对应 internal，后者暂定默认封闭轨道 alpha。自定义轨道应先核对控制台的实际标识。两者都创建草稿，负责人审核后再发布到相应测试轨道。
8. 完成“应用内容”、商店资料、测试国家或地区及测试人员名单。发布封闭测试后发放加入链接。按本项目给出的个人账号要求，至少 12 人连续选择加入满 14 天，建议留有替补。以控制台显示为准，内部测试时间不计入。记录实际使用、问题和改动，达到门槛后由负责人申请正式发布权限。

## 操作员验证

只在操作员的构建环境执行。使用已有工具。安卓预构建在临时副本执行，生成的 `android/` 不提交。浏览器脚本统一读取 `dist/github-pages`。

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/tsx/dist/cli.mjs --test "tests/*.test.ts" "tests/*.test.mjs"
node node_modules/expo/bin/cli export --platform android --output-dir dist/android-g1
node node_modules/expo/bin/cli prebuild --platform android --no-install
node node_modules/tsx/dist/cli.mjs --test tests/android-manifest.test.mjs
npx expo-doctor
pnpm run check:browser
pnpm run test:smooth
node tests/review-shots.mjs --build dist/github-pages --output dist/review/G1 --check
node tests/play-shots.mjs
```

- `check:browser` 包括网页导出及常规套件。另运行平滑度和截图审核，首脚本 gzip 不超过 505000 字节。导出、浏览器、截图和本轮 doctor 结果留待操作员填写。基线导出不是本轮结果。
- 基线 doctor 为 15/20，四项受缺少 npm 影响。另需负责人批准升级到 `expo@58.1.5`、`expo-sharing@58.0.25`、`expo-sqlite@58.0.20`，再更新锁文件、重新生成并复查。预构建仍提示自动外观缺少 `expo-system-ui@58.0.7`。这是当前 Expo 版本目录给出的补丁版本。若批准，加入该官方模块后重新预构建并验证系统跟随。现有代码可在未安装它时运行。原生应用内选择的外观在下次打开时生效。
- `eas build --platform android --profile development` 生成配合 Metro 的调试包，不含额外开发客户端。直接安装测试用 `eas build --platform android --profile preview` 生成发行版 APK。生产 AAB 需经 Play 测试轨道安装。

### 原生证据和设备验收

`android/settings.gradle` 使用 `useExpoVersionCatalog()`，`android/app/build.gradle` 读取 `rootProject.ext.targetSdkVersion`。本机安装的 `node_modules/react-native/gradle/libs.versions.toml` 给出 minSdk 24、targetSdk 36、compileSdk 37。生成的 `android/gradle.properties` 启用边到边与发行版压缩。预构建看到的本地 versionCode 为 1，versionName 为 0.9.0。最终上传号由 EAS 远端管理。

| 核查对象 | 本轮证据 |
| --- | --- |
| 权限推算 | `tests/android-manifest.test.mjs` 对生成的主清单及 23 份本地库清单应用移除标记，只剩 `android.permission.INTERNET`。用于在线助手、同步、举报、指南、天气、汇率和媒体。未覆盖 Maven 二进制依赖、构建变体或最终合并。 |
| 已移除 | 模板的悬浮窗和振动，文件系统及选图模块的旧外部存储读写，选图模块的相机。另阻止麦克风、全部媒体读取、所有文件管理、前后台定位及广告标识权限。见 `app.json`。 |
| 照片 | `src/photoPreview.native.ts` 仅调用系统单选，关闭旧式选择、编辑和 EXIF 输出。已安装的 `ImageLibraryContract.kt` 使用 AndroidX PickVisualMedia。无系统照片选择器时需在无 Google 服务设备核对系统文档选择回退。 |
| 窗口与按键 | `deploy/with-android.cjs`、`src/AppFrame.android.tsx`、`src/ui.tsx`、`src/backOrder.ts`。手机竖屏，最小宽度至少 600 dp 时解除方向限制。验证深浅色启动、状态栏和导航栏，手势和三键导航均要测。 |
| 地图和电话 | `src/androidIntents.ts` 交给系统拨号器。Google Maps 不可用时尝试本机地图、高德和高德网页，只带目的地。地图本身使用内置地理数据，见 `src/AtlasMap.tsx`。测试无 Google 服务及断网、无拨号器、无地图应用三种情况。 |

在配有 JDK 和 Android SDK 的环境生成真实清单，检查所有 `uses-permission`、目标 SDK 和来源。进入 Play Console 的 App Bundle Explorer 再对照实际上载制品。若多出权限，查合并报告并确认用途后再发布。

```powershell
Set-Location android
.\gradlew.bat :app:processReleaseMainManifest :app:processReleaseManifest
Get-ChildItem app/build/intermediates -Filter AndroidManifest.xml -Recurse | Where-Object FullName -Match 'merged_manifest.*release' | Select-String -Pattern 'uses-permission|targetSdkVersion'
Get-Content app/build/outputs/logs/manifest-merger-release-report.txt
Set-Location ..
```

在发行版、实机或模拟器上测中英文、200% 字体、TalkBack 和减少动态效果。检查按钮触控范围至少 44×44、触摸无额外焦点框、输入法不遮挡当前输入框。打开每日安排，展开景点，再打开编辑和替换。连续返回应依次回到编辑、景点详情、收起详情、行程日列表和前一页。另测规划问答逐步后退、取消预测返回时保留页面、根页交回系统。验证 0.9.0 行程及设置。

本机无设备，未测帧率。对探索页滚动、地图拖动、每日时间线滚动分别先执行 `adb shell dumpsys gfxinfo app.chinaatlas.travel reset`，完成固定操作后执行 `adb shell dumpsys gfxinfo app.chinaatlas.travel framestats`。分别记录机型、系统、刷新率、构建号、帧数、卡顿帧比例及 P95 帧耗时。网页平滑度不能代替安卓测量。

## Play 表单建议

以下为代码核对稿。正式填写前，负责人须核对托管日志、处理地、服务商合同、保留期限和最终制品。尤其不能仅因服务器未保存输入就勾选“仅临时处理”。服务商是否只受托处理决定相关“共享”选项。

| 表单项 | 建议回答和限制 | 代码依据 |
| --- | --- | --- |
| 数据安全总览 | 收集数据选是。远程服务使用 HTTPS。支持删除账号和相关数据。无独立安全审查证明，不申报认证。 | `src/endpoints.ts`、`src/account.ts`、`server/cloud.mjs`、`deploy/delete-account.js` |
| 账号及用户 ID | 可选。匿名账号以随机登录凭据验证，云端存摘要、团队关系和邀请，用于账号管理及功能。选择记住登录才在安全存储中保存。 | `src/Cloud.tsx`、`src/keyStore.native.ts`、`server/cloud.mjs` |
| 用户生成内容、其他应用内消息 | 可选。共享路线含目的地、日期、人数、偏好等。用户主动分享给旅伴。客服留言、举报和回复用于处理请求，30 天到期后分批清除。账号删除不会自动删除独立工单。 | `src/teamRoute.ts`、`src/reports.ts`、`server/support.mjs`、`deploy/help.js` |
| AI 输入及搜索 | 可选。最近对话、草稿、所选翻译文本、城市或景点查询用于提供功能。DeepSeek 接收获准的输入。图库还可向 Wikimedia 查询。外部服务的共享及临时处理分类待合同核实，不能承诺全部留在设备。 | `src/AIPlanner.tsx`、`src/Translator.tsx`、`src/LiveTools.tsx`、`server/ai-core.mjs`、`server/translate.mjs` |
| 照片和视频 | 可选收集照片用于翻译。仅确认后向外部 AI 传压缩图及语言。应用服务不将图存入数据库。不采集视频、麦克风或整个相册。公开影像由后台发布。 | `src/SignReader.tsx`、`src/photoPreview.native.ts`、`server/sign.mjs`、`sites/china-atlas-cloud/worker.mjs` |
| 位置和地址 | 不读 GPS。天气按选中地点而非设备位置查询。外部地图可收到用户选定的目的地和起点，按用户主动操作披露。核对托管商是否利用 IP 推断粗略位置。 | `app.json`、`src/Navigate.tsx`、`src/androidIntents.ts`、`server/weather.mjs` |
| 设备或其他标识符、应用活动 | 无广告 ID 或广告 SDK。联网会产生连接信息、每日 IP 摘要及限流计数，用于安全防滥用。按实际日志核对是否申报其他标识符和活动，联网时不可单独关闭安全计数。 | `server/cloud.mjs`、`server/support.mjs`、`app.json`、`package.json` |
| 财务、联系人、日历 | 不收集付款资料或通讯录，不读日历。账本、预订记录默认在本机。导出文件由用户交给其他应用。酒店搜索可能携带日期和人数。确认正式包未开启额外邀请表单。 | `src/spending.ts`、`src/bookings.ts`、`src/services.ts`、`src/sendFile.native.ts`、`src/preview.ts` |
| 广告和购买 | 无广告、数字会员或应用内购买。外部交通和住宿为实体旅行服务。 | `package.json`、`src/services.ts`、`src/StaySearch.tsx` |
| 内容分级 | 旅行工具。无模拟赌博、付费随机物品或刻意的暴力色情内容。存在网络内容、外链、后台审核发布的影像和私有路线协作，按问卷具体问题如实勾选。最终分级由 IARC 生成。 | `src/Journals.tsx`、`src/LiveTools.tsx`、`src/Cloud.tsx`、`server/admin.html` |
| 目标受众 | 建议仅选 18 岁及以上，由负责人确认市场定位。可规划儿童同行，应用无年龄验证。 | `src/PlanOptions.tsx`、`src/TripPlanner.tsx` |
| 政府应用 | 否。独立旅行工具，不代表政府。入境信息显示声明及官方链接。 | `src/GovernmentNote.tsx`、`src/SurvivalTools.tsx`、`src/entryCheck.ts`、`src/entryRules.ts` |
| AI 内容及举报 | 有生成式问答及翻译。用户先确认外部处理。选择“举报此回答”并选择原因即可在应用内提交。用户影像支持举报和屏蔽，按发布署名匹配，可能影响同名者。 | `src/Report.tsx`、`src/MediaSafety.tsx`、`src/mediaBlocks.ts`、`server/support.mjs` |
| 应用访问权限 | 部分受限。探索、本地规划、离线向导无需登录。账户和设置 → 一键创建匿名账号 → 已保存密钥，可使用旅伴同步。联网助手另需确认且有配额。若审核要求可复用凭据，仅在控制台受限栏提供专用测试账号，确保审核地区可访问、额度充足。 | `src/Cloud.tsx`、`src/AIPlanner.tsx`、`src/planLimits.ts`、`server/cloud.mjs` |

## 商店素材

- `assets/play/icon.png` 为 512×512 RGBA。自适应前景、背景和单色层各为 1024×1024，源图是 `assets/atlas-mark.svg`。圆形遮罩预览由 `node deploy/play-art.mjs` 输出到 `dist/g1/masks.png`。
- `assets/play/feature.png` 为 1024×500。使用项目标志及 `assets/shanghai.jpg` 的裁剪图。照片来自 [Pxfuel / Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Shanghai_skyline_from_the_bund.jpg)，[CC0](https://creativecommons.org/publicdomain/zero/1.0/)，署名依据 `src/cityPhotos.ts`。重绘脚本使用现有 sharp 运行时，可通过 `ATLAS_SHARP_PATH` 指定模块位置。
- `node tests/play-shots.mjs` 从网页导出打开规划器，创建北京、西安、上海七日行程，每种语言生成 7 张 1080×1920 的 PNG 及清单。输出到 `dist/google-play/web-preview/`。这些是同一代码的网页预览，尚未在本机拍摄。正式商店上线前必须用安卓发行版设备截图替换，逐张确认没有个人资料、测试标记或缺图。

## English

**Title**

China Atlas

**Short description**

Plan trips in China, explore maps and keep your daily itinerary offline.

**Full description**

Choose cities and dates, then review your trip one day at a time. Explore places on the map, adjust stops and keep reservation notes and expenses on your device.

Use Chinese address cards, saved routes and built-in phrases offline. Switch between English and Simplified Chinese. Online translation and the optional trip assistant use DeepSeek with your permission. You can report a reply in the app.

China Atlas is not a government app. Confirm entry requirements with the authorities before booking.

Visa information from the Ministry of Foreign Affairs
https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html

Transit information from the National Immigration Administration
https://en.nia.gov.cn/n147418/n147463/c183412/content.html

## 简体中文

**应用名称**

China Atlas 中国旅行地图

**简短说明**

用地图选城市，按天规划中国行程，离线查看路线、中文地址卡和常用语。

**完整说明**

选好城市和日期，逐日查看行程，调整景点顺序。预订备注和旅行支出保存在本机。

离线时也能打开已保存的路线、中文地址卡和内置常用语。界面可在英语和简体中文之间切换。在线翻译和可选的联网旅行助手经你同意后使用 DeepSeek。可在应用内举报回答。

China Atlas 不是政府应用。订票前请向主管部门核实入境要求。

外交部免签信息
https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html

国家移民管理局过境信息
https://en.nia.gov.cn/n147418/n147463/c183412/content.html

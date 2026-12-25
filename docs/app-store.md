# China Atlas 1.0 · 从 Windows 到 TestFlight

按机主在 2026 年 12 月 25 日核对的资料整理。实际费用、问卷、地区要求和构建镜像在提交当天再核对。先上线网站和服务，再送审 iPhone 版。

## 1. 先确认费用和公开信息

1. 用本人 Apple 账户加入 Apple Developer Program，年费 **US$99**。个人注册无需 D-U-N-S，法定姓名会公开显示为卖家。确认愿意公开后再付款。
2. 在 App Store Connect 签署付费应用协议（Paid Apps Agreement），填写税务和收款银行资料。新开发者也可申请 Small Business Program。先签协议，再申请。获批所在财务月结束后第 15 天起按 15% 计佣，此前按普通费率。留存生效日期。
3. 即使暂不在欧盟销售，也要如实声明交易者身份。未声明会影响更新和欧盟上架。交易者在欧盟会公开地址或邮政信箱、电话和邮箱。准备姓名、地址和所用邮政信箱的证明文件。资料未准备好时可先不选欧盟。
4. 首发选择中国大陆以外的所有商店，欧盟按上一步处理。来华旅客可使用自己国家或地区的商店。日后开放中国大陆前，须申报 AI 聊天功能并提供备案号，另核对本应用是否需要 ICP 备案号。

## 2. 创建应用，先验网站

1. 登记 App ID `app.chinaatlas.travel`，启用“通过 Apple 登录”。在 App Store Connect 创建对应的 iOS 应用，版本 1.0.0。首版仅支持 iPhone，保留 `supportsTablet: false`。在 iPad 兼容窗口也要试用。
2. 给发布网站和应用构建设置相同的 `ATLAS_OPERATOR_NAME`、`ATLAS_OPERATOR_ADDRESS` 和 `EXPO_PUBLIC_SUPPORT_EMAIL`。姓名和邮箱会出现在公开页面，应用还展示联系地址。用能收到邮件的真实地址。税务资料、登录凭据和私钥不能填进公开字段。
3. 从 `src/hosting.js` 确认本次构建选用的网站和服务。当前默认网站是 `https://liuzhanrui30-boop.github.io/china-atlas`。如有换域名，以下地址一并替换。逐个打开并试发一封支持邮件，确认无需登录、无跳转、有真人联系方式。

| App Store Connect | English | 简体中文 |
| --- | --- | --- |
| 支持网址 | [Support](https://liuzhanrui30-boop.github.io/china-atlas/support/) | [帮助中心](https://liuzhanrui30-boop.github.io/china-atlas/support/zh/) |
| 隐私政策网址 | [Privacy](https://liuzhanrui30-boop.github.io/china-atlas/privacy/) | [隐私政策](https://liuzhanrui30-boop.github.io/china-atlas/privacy/zh/) |
| 应用描述中的使用条款链接 | [Terms of use](https://liuzhanrui30-boop.github.io/china-atlas/terms/) | [使用条款](https://liuzhanrui30-boop.github.io/china-atlas/terms/zh/) |

应用内点“账号与设置 › 隐私与素材来源 › 隐私政策”，再试“联系支持”。“账号与设置 › 帮助与反馈”也应能打开支持页。

填写网站运营方和适用法律（`ATLAS_OPERATOR_NAME`、`ATLAS_GOVERNING_LAW`），核对中英文条款。分别从“账号与设置 › 使用条款”和会员购买页的“阅读完整使用条款”打开，确认购买前能读到对应语言的全文。

如启用通用链接，在 `deploy/play-links.json` 的 `appleTeamId` 填真实团队 ID 后重新构建。测试示例不可用于发布。把生成的 `apple-app-site-association` 放到网站**域名根目录**的 `/.well-known/` 下，使用 HTTPS、JSON 类型、无重定向。项目子目录下的副本不能代替域名根目录。无法控制根目录时先留空。用真机试城市、路线、区域行程链接。

## 3. 分开配置登录和购买

1. 先确认服务已包含迁移 0018、0019、0020 和 0021。以当前服务的 HTTPS 域名为前缀配置下面两个通知地址。所有私钥只交给服务端，保留原有 `ATLAS_IDENTITY_SECRET`，不要把密钥放进应用、仓库或审核备注。
2. **登录**按 [A2](A2.md) 填 `ATLAS_APPLE_CLIENT_ID`（同 App ID 的包标识）、`ATLAS_APPLE_TEAM_ID`、`ATLAS_APPLE_KEY_ID`、`ATLAS_APPLE_PRIVATE_KEY`。账户通知用 `POST /api/apple/notifications`。可选的 Google 登录使用独立 iOS 客户端 ID，未经真机验证先关闭。保留邮箱登录。
3. **商品**建旅行通行证（非自动续订订阅）和会员（自动续订订阅，放在同一个订阅组）。关闭家庭共享。填好两种语言的商品名称和说明、价格、订阅周期、销售地区及审核截图。通行证不自动续订。核对应用购买页的期限、每期价格、每日次数、续订说明、恢复购买、条款和隐私链接。
4. **交易**按 [A3](A3.md) 单独创建 App Store Server API 密钥。配 `ATLAS_APPLE_BUNDLE_ID`（同上）、`ATLAS_APPLE_ISSUER_ID`、`ATLAS_APPLE_STORE_KEY_ID`、`ATLAS_APPLE_STORE_PRIVATE_KEY`。生产和沙盒的 V2 通知都用 `POST /api/membership/apple/notifications`。分别发送测试通知并核对服务收到。
5. 按商品编号设 `ATLAS_APPLE_PASS_DAYS`、`ATLAS_APPLE_MAX_START_DAYS`、`ATLAS_APPLE_PRODUCT_IDS`、`ATLAS_APPLE_SUBSCRIPTION_GROUP` 和 `ATLAS_DAILY_QUESTION_LIMIT`。价格和续订周期来自商店。TestFlight 和审核期间服务端设 `ATLAS_APPLE_ALLOW_SANDBOX=1`，核对沙盒单独计数及每日上限。审核后按测试需要决定是否继续开启。有正式上架地址后才填 `ATLAS_APP_STORE_URL`。

## 4. 填分级、隐私和出口合规

- 重新回答最新版年龄分级问卷。按实际开放的小助手、外部链接、私下邀请、举报和内购逐项填写，由问卷给出等级。此版不开放旅行者上传照片。选图翻译需用户确认，不会发布到团队行程。
- 隐私标签会公开。对照已发布的隐私页、`app.json` 的 `ios.privacyManifests` 和最终归档逐项复核。按当前清单，所有项目均**不用于跟踪**，不请求设备定位。下表按用途和是否关联用户分组。

| 数据（清单字段） | 用途 | 关联用户 |
| --- | --- | --- |
| 邮箱、用户标识、购买记录、客服（EmailAddress、UserID、PurchaseHistory、CustomerSupport） | 应用功能 | 是 |
| 行程、消息、所选图片、健康需求、支出及其他数据（OtherUserContent、EmailsOrTextMessages、PhotosorVideos、Health、OtherFinancialInfo、OtherDataTypes） | 应用功能 | 是 |
| 搜索记录（SearchHistory） | 应用功能 | 是 |
| 设备标识、产品交互（DeviceID、ProductInteraction） | 应用功能与分析 | 是 |
| 粗略位置（CoarseLocation） | 应用功能 | 否 |
| 崩溃、其他诊断和性能（CrashData、OtherDiagnosticData、PerformanceData） | 分析 | 否 |

仅登录不会上传行程。云备份、预订和备注、诊断、第三方 AI 处理各有选择。核对实际服务商、同意界面、保留期限和删除入口。网络或商店国家用于选择服务商。Apple 处理付款，支出指旅客记录的费用。设备提交签名交易供服务端核验，服务端不保存原文。删除账号后清除令牌摘要和订阅关联。对于 Apple 和 Google Play，只留下不关联账号的通行证哈希值、生效日期、时长、最晚生效日期和结算状态，以防止重复使用并恢复剩余天数。若服务行为、隐私页和清单有出入，先处理再提交。

出口合规按实际构建回答。当前 `ITSAppUsesNonExemptEncryption=false` 表示声明未使用非豁免加密。核对系统网络、钥匙串、登录校验和打包依赖，服务端加密与应用内功能分开审查。不能确认豁免时先核实并按要求补文件。

## 5. 准备商店页面

1. 从 [中英文文案](app-store.json) 分别复制 `en` 和 `zh`。商店字段为名称（2–30 字符）、副标题（最多 30）、关键词（合计最多 100 个 UTF-8 字节，英文逗号分隔，每项超过两个字符）、宣传文本（最多 170）和描述（最多 4,000）。关键词填入专用栏。测试说明和审核备注另填。
   将 `description` 末尾的使用条款网址一并粘贴到 App Store Connect 对应语言的“描述”栏。提交前按苹果页面核对许可协议（EULA）选项和链接要求。
2. 在操作员窗口使用最新的 `dist/github-pages`，运行 `node tests/apple-shots.mjs`。脚本按真实界面操作，输出至 `dist/app-store/web-preview`。英文、简体中文在 **1320×2868** 和 **1206×2622** 各六张，共 24 张。第二种尺寸的资料有出入，两个都准备。每种尺寸可交 1–10 张，无透明通道的 PNG 或 JPG。脚本输出 RGB PNG。
3. 这些是网页预览。逐张与同版 iPhone 核对，确认语言、照片、地图、排版、按钮和文字完整，无其他平台状态栏，无个人资料。若有出入，改用同尺寸真机或模拟器截图。2027 年 4 月起，用 iOS 27.1 SDK 构建的应用还需 iPhone Duo 的 **1398×2034** 和 **2007×2853**。Expo SDK 58 属于要准备的范围。仅在两个窗口布局都确认合适后运行 `node tests/apple-shots.mjs --duo`，另行核图。
4. 在同一窗口运行 `node deploy/release-check.mjs --apple --no-env-file`。补齐缺少的公开信息和截图。离线检查不能证明网页可达、邮箱有人回复、商店配置正确或签名有效。

## 6. 从 Windows 上传 TestFlight

1. 机主在自己的窗口登录 Expo，确认项目、Apple 团队、App Store Connect 应用和签名凭据。上传需 Xcode 26 和 iOS 26 SDK 或更高版本，查看 EAS 构建日志确认。可先用 `eas build --platform ios --profile ios-simulator` 验证 Swift 编译，无需 Apple 账户，产物无法在 Windows 上运行。
2. 机主在项目目录执行以下命令。第一次按提示本人登录 Apple。自动提交只送到 TestFlight，正式审核由机主手动发起。

```powershell
eas build --platform ios --profile production --auto-submit
```

3. 等构建处理完，核对出口合规。将 `whatToTest` 填入测试说明。内部测试最多 100 名 App Store Connect 用户，是否需要审核**以苹果页面为准**。外部测试最多 10,000 人，第一次外测构建要审核。每个构建可测试 90 天。
4. 真机测试两种语言、旧行程、深色模式、大字、旁白、返回手势、登录、团队退出、删除账号和沙盒购买。测试时钟偏差、恢复购买、断网重试及退款。删除账号不会取消订阅，须在 [Apple 账户](https://apps.apple.com/account/subscriptions) 另行取消。保持同一 Apple 账户，删除测试账号后新建 China Atlas 账号，点“恢复购买”。核实有效订阅、通行证原生效日期和剩余天数。已退款或到期的通行证不能重新开始。

## 7. 手动送审

选择验证过的构建和内购商品。将同一语言的 `reviewNotes` 和 `safetyNotes` 两段一起粘贴到 App Review 备注，保留后两句关于团队与举报的说明。填审核联系人和有效的测试访问方式，需要时用专用测试账号栏。不要提供个人账户、生产密钥或一次性验证码。用全新安装按备注走完一遍，确认服务可用，再由机主提交审核。

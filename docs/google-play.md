# China Atlas 1.0 · Google Play 正式发布

包名 `app.chinaatlas.travel`，版本名 `1.0.0`。保留 0.9.0 的行程、设置和登录迁移。Play Console 中的测试、资料、验收和申请由负责人完成。以下复选框均留给本次发行包，旧版结果不能代替。

## 发布前核对表

下列政策日期由操作员于 2026-12-25 查阅 Google 原页记录。网页没有标明最后更新日期。表内日期为版本发布日期或政策生效、截止日期。

| Google 规则 | 对应入口或制品 | 负责人验收 |
| --- | --- | --- |
| [Billing 版本记录](https://developer.android.com/google/play/billing/release-notes)和[支持期限](https://developer.android.com/google/play/billing/deprecation-faq) | 安卓“账号与设置 → 设置 → 会员”。`modules/atlas-play-billing/android/build.gradle` 严格锁定 9.1.0（2026-06-18）。当日最新为 9.2.1（2026-12-08）。 | □ 第 9 版接受新应用和更新至 2028-08-31，延期可至 2028-11-01。本次保留 9.1.0，不假设已获延期。核对发行依赖树。 |
| [目标 API](https://developer.android.com/google/play/requirements/target-sdk) | 安装包。自 2026-08-31 起，新应用和更新须面向 Android 16（API 36）或更高。未公布下一期限。 | □ 发布检查读取 RN 的 `targetSdk` 36，另核对合并清单和 App Bundle Explorer。`compileSdk` 37 不能代替目标版本。 |
| [订阅](https://support.google.com/googleplay/android-developer/answer/9900533) | “会员”中每个方案直接列出权益、每日限制、完整价格、计费周期、优惠阶段及自动续订或不续订、取消方式。会籍可选，右上角可关闭。 | □ 中英文、窄屏及大字体核对。年付显示整年价格。未选择、关闭或未配置时不购买。 |
| [管理和取消](https://support.google.com/googleplay/android-developer/answer/9900533) | “账号与设置 → 设置 → 管理 Google Play 订阅”直达[订阅中心](https://play.google.com/store/account/subscriptions)。 | □ 暂停、扣款失败和暂停销售时仍可管理已有订阅。只持通行证不显示续订警告。 |
| [删除账号](https://support.google.com/googleplay/android-developer/answer/13327111) | “账号与设置 → 设置 → 删除账号 → 确认”，另有公开的 `/delete-account/`、`/delete-account/zh/`。 | □ 页面标明 China Atlas，无需重新安装。先显示后果，续费单独取消。核对删除范围、安全或法定留存及期限，在 Data safety 填删除链接。 |
| [数据安全](https://support.google.com/googleplay/android-developer/answer/10787469) | “账号与设置 → 隐私与素材来源”中的运营方、服务地址、联系支持、使用条款、隐私政策、软件许可和照片来源。“设置”内可撤回同意、关闭诊断、停止或删除备份。 | □ 封闭、开放测试和正式版都填报。检查第三方库、实际收件方与下表。设备内操作单独列明。 |
| [AI 内容政策](https://support.google.com/googleplay/android-developer/answer/13985936)和[说明](https://support.google.com/googleplay/android-developer/answer/14094294) | “小助手”和“翻译”的在线结果旁点旗标“举报此回答”，选原因后原地提交。影像详情另有举报和屏蔽。 | □ 主用及备用服务都执行安全指令，过滤或拒绝的输出不展示。用实际服务测试受限请求和正常求助。在“游客服务”查收、处置、记录修正并复测。 |
| [封闭测试与正式发布权限](https://support.google.com/googleplay/android-developer/answer/14151465) | Play Console 的封闭测试、应用信息中心及正式发布权限申请。 | □ 检查账号适用条件、连续参与人数、真实反馈及下方申请记录。 |

## 负责人填写的公开设置

在构建应用和生成公开页面的环境中设置同一组值。`ATLAS_OPERATOR_NAME` 是商店所列运营主体全称，`ATLAS_OPERATOR_ADDRESS` 是可公开的邮寄地址，`EXPO_PUBLIC_SUPPORT_EMAIL` 是有人收件的支持邮箱。不得用网站地址代替邮寄地址。`app.config.js` 仅将前两项映射为 Metro 可读的公开字段。不要在这些值中放入凭据。三项均无默认值，缺少任何一项都会阻止发布检查。对照商店、隐私页、删除页和应用逐字核实。商店详情页 URL 由 M4 管理。

## 申请正式发布权限（Apply for production access）

1. 确认开发者账号类型和注册日期。对 2023-11-13 之后创建的个人账号，须至少 12 名测试者在申请前最后 14 天内连续保持加入封闭测试。发出邀请、安装次数和内部测试时长不能代替控制台的加入记录。
2. 负责人在“测试 → 封闭测试”选择轨道和测试地区，发布测试版，发送加入链接，确认每位测试者已加入。记录实际使用、反馈渠道、日期、版本和复测证据。有人退出后按控制台重新核对连续条件。
3. 满足条件后，在应用信息中心选择“Apply for production access”。对照真实记录填写下表，审核答案并提交。通常七天内审查，也可能更久或要求更多测试。获批后再准备正式轨道发布，申请本身不会上线。

| 申请问题 | 负责人按实际测试填写 |
| --- | --- |
| 如何招募测试者，招募难度如何 | |
| 测试者的参与程度、功能覆盖和使用方式 | |
| 反馈渠道与收到的反馈 | |
| 目标用户 | |
| 为用户提供的价值 | |
| 首年预计安装量 | |
| 依据测试做出的改动 | |
| 如何判断已经适合正式发布 | |

- [ ] 封闭测试发现、修复与复测记录待负责人从 Play Console 提供。
- [ ] Android 发布前报告（Pre-launch report）待负责人提供。核对制品版本、崩溃、ANR、兼容性、可访问性和安全问题，记录每项处置并复测。
- [ ] 正式发布权限申请和审核结果待负责人记录。不得把网页预览、离线样例或内部测试当作封闭测试证据。

## 负责人操作顺序

1. 在 Play Console 完成开发者身份、联系方式及设备验证，创建免费应用 China Atlas，默认英语，增加简体中文，类别选旅行与本地。核对开发者展示名称、运营主体、支持渠道和版权授权。联系信息使用 `ATLAS_OPERATOR_NAME`、`ATLAS_OPERATOR_ADDRESS`、`EXPO_PUBLIC_SUPPORT_EMAIL` 对应的已核实资料。不要把凭据放进仓库、截图或普通反馈。
2. 在已授权的云端环境发布含本轮 `server/cloud.mjs`、`server/support.mjs` 和 `server/admin.html` 的服务。入口在 `sites/china-atlas-cloud/worker.mjs`。从线上 0.9.0 搬迁时保留旧库只读，在新空库按顺序应用迁移，含 `0003_support.sql` 和 `0011_usage.sql`，再应用 `0012_backup.sql` 创建个人备份表，应用 `0013_trip_passes.sql` 保存通行证时间和结算状态。再应用 `0014_identity_guard.sql`、`0015_operations.sql`、`0016_request_paths.sql` 和 `0017_agency_requests.sql`。从 0000 到 0017 共 18 个迁移，未启用旅行社也要应用最后一项。按[托管说明](hosting.md#选择身份密钥)迁移。0.9.0 没有身份密钥，负责人为新正式站生成一次并保存，导入后自动登记。只有已运行账号版本的服务须核验原件。完成[运营上线检查](operations.md#上线前逐项确认)。确认允许正式网页来源，原生无 Origin 请求也能使用。更新前旧服务不接受两字段举报。
3. 由操作员构建并发布同版网页。按[托管步骤](hosting.md)选择 `src/publicConfig.json` 中相应环境的 `web` 作为站点根，保留仓库子路径。将站点根拼接 `/privacy/` 填入隐私政策，将站点根拼接 `/delete-account/` 填入删除账号网址。中文分别为 `/privacy/zh/`、`/delete-account/zh/`。用未登录的浏览器打开两个语言版本，核对联系方式、服务商、保留期、页面可达性和隐私承诺。若正式账号服务改变，用同一环境的 `cloud` 重新构建静态页面和应用。
4. 用专门的测试账号做端到端核对。发送一条无个人信息的助手举报，在管理后台“游客服务”确认出现原因和回答。再举报一张测试影像，核对编号，试用下架、屏蔽和取消屏蔽。用两个可丢弃账号分别从应用和网页删除，确认旧登录失效、旅伴退出共享、本机行程保留。不要删除真实旅客账号。
5. 在负责人管理的 EAS 项目中核对项目归属、签名和历史版本。首次关联由负责人完成 `eas init`，按提示把项目关联写入动态 Expo 配置。核对 `eas build:version:get --platform android`。如已有上架版本，先用 `eas build:version:set --platform android` 对齐远端最大版本号。生产构建自动递增。不要把生成项目里的本地版本号当作上传号。
6. 完成下方检查后，使用 `eas build --platform android --profile production` 生成 AAB。首次在 Play Console 手动上传至内部测试并配置 Play 应用签名，检查安装、升级和权限。之后可以在 Play Console 把同一制品提升到封闭测试，避免为相同版本重复上传。
7. 若采用 EAS Submit，负责人在 Play Console 授予服务账号所需的最小测试轨道权限。将本机凭据放在仓库外，与 `eas.json` 中两个 `android.serviceAccountKeyPath` 设置一致。后续新制品可选择 `eas submit --platform android --profile internal --id <构建编号>` 或 `eas submit --platform android --profile closed --id <构建编号>`。前者对应内部测试轨道 `internal`，后者对应已选定的封闭测试轨道 `alpha`。两者都创建草稿，负责人审核后再发布到相应测试轨道。
8. 完成“应用内容”、商店资料、测试国家或地区及测试人员名单。发布封闭测试后发放加入链接。对符合上述条件的个人账号，至少 12 人连续选择加入满 14 天。以控制台显示为准，内部测试时间不计入。记录实际使用、问题和改动，达到门槛后由负责人申请正式发布权限。
9. 从封闭测试开始，负责人每天至少一次打开管理后台“游客服务”，刷新待回复留言，检查回答举报、影像举报和侵权请求。优先处理涉及人身安全和隐私的问题。对照举报原因核查原回答，记录需要修正的问题并跟进复测。按影像编号核对作品和授权，必要时先在“相册管理”取消公开，确认违规后删除文件。在原留言中回复处理结果。

## Google 登录（S2）

- 在同一个 Google Cloud 项目创建 Web 客户端和 Android 客户端。Web 客户端登记应用网页和删除账号页所在的 HTTPS 来源，只填协议、域名和端口。服务器的 `ATLAS_GOOGLE_WEB_CLIENT_ID` 填 Web 客户端 ID，`ATLAS_GOOGLE_CLIENT_ID` 的允许列表必须包含它。若签名令牌另有 Android 授权方 ID，也须将对应 ID 加入允许列表。客户端从现有公开配置读取 Web ID，无需在应用中填写密钥。
- 正式开启 Google 登录前，先登记预发布站点的来源。在预发布地址用真实的 Google 按钮登录，再到删除账号页验证身份，停在删除确认前。检查点击前没有 Google 请求，点击后脚本和按钮框架的 `Referer` 只有来源和末尾的 `/`，不含路径和查询参数。按 [Google 网页配置说明](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) 检查托管平台没有添加 `Cross-Origin-Opener-Policy: same-origin`。
- Android 包名固定为 `app.chinaatlas.travel`。登记 **EAS 上传密钥和 Play App Signing 应用签名密钥的两份 SHA-1**。一份从 EAS 构建凭据核对，另一份从 Play Console 的应用签名页面核对。若控制台每个 Android 客户端只能填一份指纹，为同一包名分别登记两个客户端。遗漏 Play 的指纹时，上传包测试可能正常，只有商店安装版会表现为用户取消登录。
- 对照 [邮件配置](r6-accounts.md#email-delivery-s2) 核实投递条件，启用验证码。在中国大陆网络及没有 Google Play 服务的设备上测试邮箱登录。仅当服务器开启并且设备支持时展示 Google。网页点选后才加载 Google，等待 8 秒仍无回应时推荐邮箱。iPhone 暂不显示 Google。
- 本地 Expo 模块在 `modules/atlas-google-sign-in`。Gradle 直接引用 AndroidX Credentials 及其 Play 服务适配器 1.6.0、googleid 1.2.1 和 play-services-base 18.11.1。未引入 npm 登录包。运行已安装 Expo 的 `expo-modules-autolinking search --platform android --json` 和 `resolve --platform android --json`，应找到 `app.chinaatlas.signin.AtlasGoogleSignInModule`。
- [Google 接入说明](https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation) 据操作员核对未要求额外 R8 规则。本地 Expo Modules Core 的 consumer 规则保留模块构造器和 `definition()`。本机没有 Google AAR，未核对其 consumer 规则，也未编译 Kotlin。请在 EAS 查看实际解析版本、合并权限清单和 R8 配置，在开启压缩的发行包及 Play 测试轨道安装包分别验证登录、取消、旋转或关闭页面、断网、关联旧账号、退出、删除及切换 Google 账号。参考 [Expo 本地模块说明](https://docs.expo.dev/modules/get-started/)。

## 邮箱验证码（S2）

先选一家邮件服务。请操作员在服务器保管好 `ATLAS_IDENTITY_SECRET`。测试通过前，正式服务的 `ATLAS_EMAIL_SIGN_IN` 保持关闭。具体接口和文档链接见[邮件配置](r6-accounts.md#email-delivery-s2)。

### 选用 Resend

1. 先在 Resend 添加发信域名，按提示设置 DNS，等验证通过。验证前只能发到负责人自己的邮箱。
2. 估算上线当天的登录、重发和预算提醒邮件量。**免费版每天 100 封，上线不够用。** 免费版每月上限为 3,000 封。上线前选好能覆盖预计用量的套餐，整个团队还要共用每秒 10 次请求的额度。
3. 在 Resend 创建发信密钥，请操作员存为服务器密钥 `ATLAS_RESEND_API_KEY`。将 `ATLAS_MAIL_PROVIDER` 设为 `resend`，将 `ATLAS_MAIL_FROM` 设为已验证域名下的发信邮箱，只填地址。

### 选用 Cloudflare Email Sending

1. 这项服务仍在测试阶段。先核对同一域名下其他邮件的发信设置。如果还没有 DMARC 记录，接入时会自动添加 `p=reject`，其他邮件未通过验证就可能被拒收。请先和现有邮箱管理员确认。
2. 免费版只能发到本账号已验证的邮箱。要给旅客发信，先开通 Workers Paid，再在 Cloudflare DNS 中按指引接入发信域名。每月含 3,000 封，超出部分每 1,000 封 0.35 美元。新账号的每日额度较小，官方没有公布具体数量，预计不够请提前申请提高。
3. 请操作员在 Wrangler 配置中加入 `"send_email": [{"name": "ATLAS_EMAIL"}]`，将 `ATLAS_MAIL_PROVIDER` 设为 `cloudflare`，将 `ATLAS_MAIL_FROM` 设为已验证的发信邮箱，只填地址。发送失败不会自动重发，预算提醒也请在管理后台核对。

### 验收后再开放

1. 如需预算提醒，把负责人的收件邮箱填入 `ATLAS_BUDGET_EMAIL`。留空就不发提醒。在测试服务核对每月 50%、80%、100% 三档提醒，每档一次。
2. 先在测试服务把 `ATLAS_EMAIL_SIGN_IN` 设为 `1`。用负责人以外的专用测试邮箱，从应用和网页删除账号页分别收取验证码。检查中英文正文、输错、重发后旧码失效和 10 分钟过期。
3. 确认测试通过、发信额度够用后，再在正式服务打开同一开关。若收不到邮件，请操作员查看日志中的错误代码。不要把邮箱、验证码或密钥贴进工单。

## 旅行通行证和订阅（M1）

### 在 Play Console 配置商品和基础方案

| 商品 | Play Console | 服务器 |
| --- | --- | --- |
| 一次性旅行通行证 | 每种时长创建一个一次性商品，单次购买、不续订。填写中英文名称和说明、地区、当地价格并激活购买选项。 | `ATLAS_PLAY_PASS_DAYS` 按真实商品 ID 映射正整数天数，须与商店说明一致。不能把订阅周期当通行证天数。 |
| 会员订阅 | 创建订阅商品和自动续订基础方案（base plan），确定计费周期、地区、当地完整价格，激活方案。需要优惠时逐阶段核实价格、周期和次数。 | `ATLAS_PLAY_PRODUCT_IDS` 只填订阅商品 ID，逗号分隔。基础方案 ID 和优惠 ID 留在 Play，不写入此列表。 |

负责人从控制台记录一次性商品 ID／天数 ______，订阅商品 ID ______，基础方案 ID／周期 ______，启用地区 ______。这些字段没有预设商品或价格。未开放的种类留空。已启用时，服务器校验通过后才给出商品能力，应用从 Play 的 `ProductDetails` 读取名称、本地化价格和续订阶段，只展示末期为无限自动续订的订阅。核对整期总价、每个优惠阶段和最终续费价格。无权购买、缺少报价或计费周期不完整的方案不能结账。网页和 iPhone 不提供数字商品结账。实体旅行服务单独处理。

### 验证服务账号和通知主题

1. `ATLAS_PLAY_PACKAGE_NAME` 填 `app.chinaatlas.travel`。在 Google Cloud 开通 Android Publisher API。为服务器单独创建服务账号，在 Play Console 仅授予本应用所需的订单和订阅读取、确认和消耗权限。与上传制品的 EAS Submit 账号、推送身份分开。服务账号 JSON 只存服务器密钥 `ATLAS_PLAY_SERVICE_ACCOUNT`。`ATLAS_IDENTITY_SECRET` 沿用该环境的身份密钥。不得在 Expo、网页、日志或截图中出现密钥和购买令牌。
2. 创建 Pub/Sub 主题，记录完整名称 `projects/<项目>/topics/<主题>`。仅给 Google Play 通知发布身份授予此主题的发布权限。在 Play Console 的获利设置中开启实时开发者通知（RTDN），填写主题全名，选择订阅和一次性商品通知。
3. 为该主题创建带身份验证、保留消息封装的 push 订阅，目标为正式 `cloud` 加 `/api/membership/play/notifications`。指定专用推送服务账号，配置唯一 audience。`ATLAS_PLAY_PUSH_EMAIL` 填该身份邮箱，`ATLAS_PLAY_PUSH_AUDIENCE` 逐字匹配 audience，`ATLAS_PLAY_PUSH_SUBSCRIPTION` 填 `projects/<项目>/subscriptions/<订阅>`。限制可代表推送身份签发令牌的主体。
4. 用控制台发送测试通知，核对签名、发送人、受众、订阅、包名和送达状态。配置失败重投及告警。在隔离环境验证购买、确认、恢复、续订、暂停、退单、到期消耗和重复通知。测试消息和未绑定凭据均不得发放权益。实际权益只认服务器向 Play 复核的结果。详见[校验协议](r6-membership.md)。

### 商品验收

- 先核对[会员服务配置](r6-membership.md)。`ATLAS_PLAY_PRODUCT_IDS` 只列订阅。`ATLAS_PLAY_PASS_DAYS` 为 JSON 对象，键为一次性商品 ID，值为有效天数正整数。两类可分别留空，不能重用同一 ID。`ATLAS_PLAY_MAX_START_DAYS` 为 0 到 180 的整数，默认 180。停卖时先在商店下架，保留服务器验证配置直到全部已售权益到期并完成结算。商店按件销售，勿开启多件购买、租用、分期或预付费订阅。
- 价格只取 Play 的本地化文本。应用在结账前重新检查商品和账号，发送服务器签发的 64 字符匿名账号标识。通行证默认从 Play 确认付款时开始。指定未来日期按中国时间零点生效，生效前才可改期。服务器确认购买，到期后才消耗。仅持有购买摘要无法主动调用 Play。恢复、回到前台、已拥有提示和重投通知会带回凭证，供服务器重试。购买信息不进入行程备份或下载文件。
- 本地 Expo 模块位于 `modules/atlas-play-billing`，Gradle 严格固定 `com.android.billingclient:billing:9.1.0`，模块最低 API 23，应用最低 API 24。没有新增 npm 包。Expo 自动链接的 Android search 和 resolve 应分别找到模块目录及 `app.chinaatlas.billing.AtlasPlayBillingModule`。本机未解析 Maven 依赖、编译 Kotlin、运行模拟器、发起 EAS 构建或连接 Play。自动链接成功仅说明模块可被发现。
- 构建机检查合并清单中来自 Billing 的 `com.android.vending.BILLING`、Play 商店包可见性、依赖树和 R8。实机测试后台付款完成、关闭或旋转购买页、断线重连、取消、待付款、退款、到期后重购、已拥有、两台手机恢复、删除后恢复、订阅与通行证重叠。中英文、深色和大字体均检查价格、续订周期及日期。若两次 EAS 构建因该模块失败，停止并提议评估 expo-iap 6.8.0，不自动更换。
- 操作员在现有网页导出上运行 `node tests/assistant-browser.mjs` 及 `node tests/review-shots.mjs --build dist/github-pages --output dist/review/M1 --check`。M1 增加未选择方案、放大文字、选择日期、待生效、改期、待付款、到期、有效、删除及行前提醒。放大文字为浏览器模拟，仍需实机检查。

### 构建时逐项复核的接口

下列为离线实现所使用的接口，未通过 9.1.0 AAR 核对签名、可空性或回调线程。票据明确提供了自动重连、待付款、一次性优惠列表、优惠令牌和匿名账号标识的要求。

- 连接和回调用 `BillingClient.newBuilder`、`Builder.enableAutoServiceReconnection`、`enablePendingPurchases`、`setListener`、`build`、`PendingPurchasesParams.newBuilder/enableOneTimeProducts/build`、`isReady`、`startConnection`、`endConnection`、`BillingClientStateListener.onBillingSetupFinished/onBillingServiceDisconnected`、`PurchasesUpdatedListener.onPurchasesUpdated`、`BillingResult.getResponseCode`。
- 商品查询用 `ProductType.INAPP/SUBS`、`QueryProductDetailsParams.Product.newBuilder/setProductId/setProductType/build`、`QueryProductDetailsParams.newBuilder/setProductList/build`、`queryProductDetailsAsync`、`ProductDetailsResponseListener.onProductDetailsResponse`、`QueryProductDetailsResult.getProductDetailsList`、`ProductDetails.getProductId/getName/getProductType/getOneTimePurchaseOfferDetailsList/getSubscriptionOfferDetails`。
- 优惠和续订用 `OneTimePurchaseOfferDetails.getOfferToken/getFormattedPrice`、`SubscriptionOfferDetails.getOfferToken/getPricingPhases`、`PricingPhases.getPricingPhaseList`、`PricingPhase.getFormattedPrice/getBillingPeriod/getBillingCycleCount/getRecurrenceMode`、`ProductDetails.RecurrenceMode.INFINITE_RECURRING`。
- 购买和恢复用 `BillingFlowParams.ProductDetailsParams.newBuilder/setProductDetails/setOfferToken/build`、`BillingFlowParams.newBuilder/setProductDetailsParamsList/setObfuscatedAccountId/build`、`launchBillingFlow`、`QueryPurchasesParams.newBuilder/setProductType/build`、`queryPurchasesAsync`、`PurchasesResponseListener.onQueryPurchasesResponse`、`Purchase.getProducts/getPurchaseState/getPurchaseToken`、`Purchase.PurchaseState.PURCHASED/PENDING`。
- `BillingResponseCode` 使用 `OK`、`USER_CANCELED`、`FEATURE_NOT_SUPPORTED`、`BILLING_UNAVAILABLE`、`ITEM_UNAVAILABLE`、`SERVICE_UNAVAILABLE` 和 `ITEM_ALREADY_OWNED`。服务器的 `purchases.productsv2.getproductpurchasev2`、`orders.get`、`purchases.products.acknowledge`、`purchases.products.consume` 及两种一次性商品通知只做了离线替身测试。正式启用前核对响应字段、购买状态、测试标记、退单和已消耗回执。

## 实体旅行服务的合作链接（M2）

酒店、景点门票、城际火车票和接机属于线下使用的实体服务，旅客可在外部浏览器预订，无需使用 Google Play 结算。此入口不销售会员、订阅或旅行通行证。安卓数字商品仍按上节使用 Google Play Billing。合作设置默认关闭，按[预订合作说明](partners.md)逐端核实，Android 只使用单独获批的 `androidId`。

推广默认关闭。打开页面、查看推荐或切换搜索条件时，应用不会向预订合作方发送数据，也不加载合作方的脚本、SDK、像素或 Cookie。旅客点按后，系统浏览器打开相应网站。链接仅可含页面显示的地点、日期、人数和房间数，以及公开推广编号和固定的页面类型，不含账号或用户标识。网站按自身隐私政策处理后续预订。

提交前用发行包核对点击前无合作请求，点击后仅传上述字段，并在 Play Console 的“数据安全”和广告声明中按实际行为复核。若将来新增预加载、标识符、归因服务或应用内结算，先重新评估数据收集、共享和用途，更新表单与隐私政策。

## 旅行社行程规划（M3）

默认关闭。启用前按 [负责人核验清单](agency.md) 核对主体、许可和数据处理约定。旅客可选择向所列旅行社申请现实中的旅行服务。旅行社自行邮件回复、提供方案及发票，直接与旅客签约和结算。应用不标价、不收款、不签约，不调用 Google Play Billing，不授予数字权益。

以下项目只适用于实际启用 M3 的发行版。

- 启用后，联系邮箱、出行日期、人数、旅行需求、预算范围及币种，以及可选的行程日期、目的地和景点由客服收集并转交已展示的旅行社。按可选、提供应用功能、非临时处理核对电子邮件地址、用户生成内容、其他个人信息和预算涉及的财务信息。按实际转交申报共享，未经核实不主张豁免。目的地来自计划，不读取设备位置。
- 旅客单独填写联系邮箱，明确同意后通过 HTTPS 提交。仅用于本次回复、方案和发票，不用于登录、营销、广告或分析。旅行社名称和许可证号取自服务器。附件默认关闭，勾选后逐日预览，不含姓名、行程名称、地址、预订、备注或自定义地点。
- 请求和邮箱不关联账号，满 90 天或应要求删除。凭回执在“帮助与反馈”删除，也可联系支持。加密恢复副本最长 30 天，恢复前执行删除。另行核实旅行社、邮件和下载副本的清除情况。设备仅为未确认的提交保留随机重试编号和匹配码，不存表单原文或回执。
- 验收依据见 `src/AgencyForm.tsx`、`src/agencyTrip.ts`、`src/agencyClient.ts`、`server/agency.mjs`、`server/support.mjs`、`deploy/store-pages.mjs`。在开启和关闭两种状态分别核对中英文隐私页、提交、重试及删除。

## 测试购买与公开发布检查

- [ ] 封闭测试时，由负责人在 Play Console 的许可测试名单中添加测试账号。只有名单中的账号可以进行许可测试购买。在独立测试服务器上把 `ATLAS_PLAY_ALLOW_TEST_PURCHASES` 设为字符串 `1`，验证购买、确认、恢复和退款。其他值或不设置均拒绝测试凭证。
- [ ] **公开发布前**，在每个正式服务器和云端 Worker 上移除 `ATLAS_PLAY_ALLOW_TEST_PURCHASES` 或设为 `0`。核对线上配置，确认带有 `testPurchase` 或 `testPurchaseContext` 标记的凭证会被拒绝。使用独立的测试数据库，关闭开关不会清除已授予的权益。

## 操作员验证

1. 在同一候选版本检查三项公开资料、服务地址、应用配置、授权和服务开关。以负责人实际环境运行 `node deploy/release-check.mjs --no-env-file`，必要时附加 `--online` 确认公开网页。默认加载文件的方式仅供负责人在自己的构建机使用。另用未登录浏览器检查两种语言的删除流程。
2. 在隔离构建目录用已安装工具执行下列验证。浏览器套件只读操作员生成的同版 `dist/github-pages`。不要用普通 web 导出或下表的预览素材代替。首脚本以 Pages 导出的 `atlas-shell` 为准，gzip 必须小于 505000 字节。
3. 由操作员联网运行 `expo-doctor`，留存本次完整输出和退出码。另跑全部浏览器套件、`test:smooth`、截图审核和安卓真机验收。以前版本的结果不计入 1.0 验收。记录候选版本、制品号、运行环境和问题处理结果。

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/tsx/dist/cli.mjs --test "tests/*.test.ts" "tests/*.test.mjs"
node node_modules/tsx/dist/cli.mjs deploy/cloudflare.mjs measure staging
node node_modules/tsx/dist/cli.mjs deploy/cloudflare.mjs measure production
node node_modules/expo/bin/cli export --platform android --output-dir dist/r10-android
node node_modules/expo/bin/cli export --platform ios --output-dir dist/r10-ios
node node_modules/expo/bin/cli export --platform web --output-dir dist/r10-web
node tests/assistant-browser.mjs
node tests/smooth-browser.mjs
node tests/review-shots.mjs --build dist/github-pages --output dist/review/R10 --check
node tests/play-shots.mjs
```

预构建和原生核对仅在临时副本内执行。使用 `node node_modules/expo/bin/cli prebuild --platform android --no-install` 生成工程，再运行 `node node_modules/tsx/dist/cli.mjs --test tests/android-manifest.test.mjs` 及发布检查。生成目录不提交。通过 Play 测试轨道安装实际 AAB，再核实登录、结算、数据收集、第三方许可和以下设备行为。直接 npm 依赖的许可原文来自各安装包的 `LICENSE`。安卓“软件许可”另列应用内评价模块及 [Google Play Core SDK 条款](https://developer.android.com/guide/playcore/license)。依赖改变后用 `node tools/licences.mjs` 更新并核对。发布检查验证评价模块的 Expo 注册和版本锁定，真机验收见[评价请求](campaigns.md#评价请求)。

### 原生证据和设备验收

`android/settings.gradle` 使用 `useExpoVersionCatalog()`，`android/app/build.gradle` 读取 `rootProject.ext.targetSdkVersion`。本机安装的 `node_modules/react-native/gradle/libs.versions.toml` 给出 minSdk 24、targetSdk 36、compileSdk 37。生成的 `android/gradle.properties` 启用边到边与发行版压缩。`app.json` 的版本名为 1.0.0。最终上传号由 EAS 远端管理。

| 核查对象 | 本轮证据 |
| --- | --- |
| 权限推算 | `tests/android-manifest.test.mjs` 对生成的主清单及 24 份本地库清单应用移除标记，只剩 `android.permission.INTERNET`。用于在线助手、同步、举报、指南、天气、汇率和媒体。未覆盖 Maven 二进制依赖、构建变体或最终合并。 |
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

预构建只生成源码和资源。基础主题支持 API 24，`values-v27` 才设置 `android:windowLightNavigationBar`，`values-v31` 才设置系统启动画面属性。两套主题按 `values` 和 `values-night` 取背景色及栏图标明暗。首次在有 JDK 和 Android SDK 的构建环境中，从 `android/` 运行 `.\gradlew.bat :app:processReleaseResources :app:compileReleaseKotlin :app:lintVitalRelease :app:bundleRelease`，确认 AAPT2 合并和链接资源、Kotlin 编译（含返回回调及导入）、发行版 lint（含 `FullBackupContent`）、R8 和 AAB 打包均通过。深浅色启动和栏图标显示仍需在设备上核对，尤其是 API 24–26、27–30 和 31 以上。

在发行版、实机或模拟器上测中英文、200% 字体、TalkBack 和减少动态效果。检查按钮触控范围至少 44×44、触摸无额外焦点框、输入法不遮挡当前输入框。打开每日安排，展开景点，再打开编辑和替换。连续返回应依次回到编辑、景点详情、收起详情、行程日列表和前一页。另测规划问答逐步后退、取消预测返回时保留页面、根页交回系统。验证 0.9.0 行程及设置。

本机无设备，未测帧率。对探索页滚动、地图拖动、每日时间线滚动分别先执行 `adb shell dumpsys gfxinfo app.chinaatlas.travel reset`，完成固定操作后执行 `adb shell dumpsys gfxinfo app.chinaatlas.travel framestats`。分别记录机型、系统、刷新率、构建号、帧数、卡顿帧比例及 P95 帧耗时。网页平滑度不能代替安卓测量。

### 照片和文件分享的权限依据

以下行号取自本次实际安装版本。路径从各包根目录算起，Kotlin 文件在该包的 `android/src/main/java/expo/modules/` 下。pnpm 的间接依赖可在对应版本的 `node_modules/.pnpm` 目录中找到。

| 步骤 | 代码证据 |
| --- | --- |
| 选择范围 | `src/photoPreview.native.ts:6–14` 调用图片单选，关闭旧式界面、裁剪和 EXIF 返回。没有调用相机或相册权限申请。仅接受选中后返回的本地文件。 |
| 打开系统选择器 | `expo-image-picker@58.0.10` 的 `imagepicker/ImagePickerModule.kt:85–88` 启动图库合约。相机权限检查在第 71 行的另一条路径。`imagepicker/contracts/ImageLibraryContract.kt:35–59,79–80` 选择 `ImageOnly`，经 AndroidX `PickVisualMedia().createIntent`。第 115 行的旧式 `ACTION_GET_CONTENT` 不会被本配置选中。`android/build.gradle:22` 声明 `androidx.activity:activity-ktx:1.11.0`。 |
| 读取单张图片 | `ImageLibraryContract.kt:82–112` 接收用户选定的 URI。`imagepicker/MediaHandler.kt:43–44,50–69` 在本应用缓存中建文件。质量 1 走 `exporters/RawImageExporter.kt:9–15`，经 `ImagePickerUtils.kt:178–199` 用 ContentResolver 打开选中项的流并复制。访问依据是所选 URI 的授权，无需遍历图库或申请外部存储权限。 |
| 生成文件 | `src/sendFile.native.ts:5–16` 把日历写入 `Paths.cache`，PDF 使用 `printToFileAsync` 返回的文件。分享完成或失败后在 finally 清理。`expo-file-system/src/Paths.ts:10–11`、`filesystem/FileSystemModule.kt:32–33,89–90` 指向应用缓存。`expo-print` 的 `print/PrintModule.kt:79–93,115` 与 `print/FileUtils.kt:56–57` 将 PDF 写到 `context.cacheDir/Print/`。未写公共下载目录，也未读写系统日历数据库。 |
| 缓存访问 | `expo-modules-core` 的 `kotlin/AppContext.kt:211–212`、`kotlin/services/AppDirectoriesService.kt:16–17` 确认缓存为应用内部的 `context.cacheDir`。`kotlin/services/FilePermissionService.kt:15–24,42–46` 允许应用读写自己的文件和缓存目录。 |
| 交给其他应用 | `expo-sharing@58.0.24` 的 `sharing/SharingModule.kt:29–52,106–122` 经 FileProvider 生成 content URI，以 `ACTION_SEND`、`EXTRA_STREAM`、`FLAG_GRANT_READ_URI_PERMISSION` 授权读取该文件。`android/src/main/AndroidManifest.xml:3–11,14–20` 声明不导出的 `app.chinaatlas.travel.SharingFileProvider` 和发送查询。其 `res/xml/sharing_provider_paths.xml:3–5` 包含缓存路径。提供者还声明了其他目录，应用的这两种导出只用内部缓存。 |

从 API 24 到 36 的选图入口相同。按 AndroidX 单选合约，API 33–36 首选系统照片选择器。API 30–32（安卓 11 至 12L）如具备相应的系统扩展，也可使用系统选择器。API 24–29（安卓 7 至 10）以及没有该扩展的 30–32 可使用可用的系统回退选择器，否则走 `ACTION_OPEN_DOCUMENT` 的系统文件界面。无 Google Play 服务时不能假设有回移植模块，系统或厂商选择器及文档界面仍可独立工作。若定制系统连文档处理器也没有，应确认应用显示失败，不索取全库权限。

证据边界在 Expo 调用 AndroidX 的位置。此副本没有 Gradle 下载的 AndroidX 源码或 AAR，上述分支按合约说明，尚无本机逐行证据或实机结果。审核人可运行 `gradlew.bat :app:dependencyInsight --configuration releaseRuntimeClasspath --dependency androidx.activity:activity` 核对实际解析版本，查看对应 `ActivityResultContracts.kt` 中 `PickVisualMedia.createIntent`，在无 Google 服务的旧系统分别测试选图、取消、PDF 和日历的接收与打开。

`react-native/ReactAndroid/src/main/java/com/facebook/react/devsupport/DebugOverlayController.kt:63–82` 检查悬浮窗授权，供开发调试使用。`src/main/AndroidManifest.xml` 移除 `SYSTEM_ALERT_WINDOW`，`src/debug` 和 `src/debugOptimized` 的高优先级清单用 `tools:node="replace"` 保留该声明。仅声明不会自动授权。另运行 `gradlew.bat :app:processDebugMainManifest` 对照调试与发行清单。

### 返回键和预测返回

本次检查的 React Native 为 0.88.2。下列原生文件相对 `react-native/ReactAndroid/src/main/java/com/facebook/react/`。

- `util/AndroidVersion.kt:58–60` 和 `ReactActivity.java:29–38,59–64` 要求系统和目标 SDK 都达到 36，才为 Activity 注册 AndroidX 回调。Android 13–15（API 33–35）由插件在 `MainActivity.onCreate` 注册系统的 `OnBackInvokedCallback`，仅在手势提交时通过 `ReactActivity.java:89–91` 的 `getReactActivityDelegate()` 调用委托的 `onBackPressed()`。API 24–32 走传统按键路径，36 用 RN 自带回调，避免双重注册。
- Expo 的 `ReactActivityDelegateWrapper.kt:297–305` 经 `ReactActivityDelegate.java:228–229`、`ReactDelegate.kt:174–183` 和 `runtime/ReactHostImpl.kt:351–359` 发出 `hardwareBackPress`。根页返回 false。若没有其他监听者处理，`react-native/Libraries/Utilities/BackHandler.android.js:21–36,59–64` 调用 `exitApp()`，经 `modules/core/DeviceEventManagerModule.kt:30–33,55–60` 和 `runtime/ReactHostImpl.kt:756–760` 回到当前 Activity 的 `invokeDefaultOnBackPressed()`。
- API 33–35 在此处调用 `moveTaskToBack(false)` 将任务移到后台。如果系统返回 false，则调用 `finish()` 结束当前 Activity。两条路径都立即返回，不再派发返回事件。若委托尚未就绪并直接返回 false，也走同一出口。其他版本保留 Expo 和 RN 的处理。实机核对根页退出前台后能重新打开，且再次返回仍然有效。
- `views/modal/ReactModalHostView.kt:291–317` 为每个对话框安装独立回调，并处理返回键松开事件，交给 `Modal.onRequestClose`。弹窗在前时不应同时弹出 Activity 的页面。应用不订阅系统手势进度，也不在开始或取消时修改导航。
- `tests/android-screens.test.mjs` 在 Node 中用替代的原生控件和钩子运行实际行程、编辑、弹窗和规划器代码。它检查替换 → 编辑且保留输入 → 已展开景点 → 收起详情 → 日列表，再检查规划步骤、页面栈及根页。取消横滑时检查日期与展开状态不变。此测试没有运行 Android 框架或预测返回动画。
- 实机至少覆盖 API 24–32、33–35、36。分别用按键、完整边缘手势和中途撤销，核对每次只退一层，取消不改变日期、展开项、输入和页面。键盘打开时先收键盘，再退弹窗。检查 33–35 回调在应用切换、旋转和系统返回根页时无重复派发，36 使用 RN 回调。

### 安卓备份和恢复

`app.json` 开启 `allowBackup` 并关闭 SecureStore 插件的默认备份模板，交给 `deploy/with-android.cjs` 生成严格的文件白名单。安卓 7–11 使用 `fullBackupContent` 对应的 `res/xml/atlas_backup.xml`。安卓 12 起，`dataExtractionRules` 对应的 `res/xml/atlas_extraction.xml` 独立列出云备份和设备迁移。三个范围均只允许 `file` 域的 `SQLite/china-atlas-trips.db`、同名 `-wal`、`-shm`、`-journal`。每段有 `include` 后，只有列出的四个文件可备份。未列出其他域，也无需 `exclude`，所以 SharedPreferences 和 SecureStore 均不参与备份。主数据库及其附属文件、缓存、图片和导出文件均不在白名单中。`expo-sqlite/android/src/main/java/expo/modules/sqlite/SQLiteModule.kt:39–40` 指向 `filesDir/SQLite`，用 `database` 域会漏掉行程。

`src/storage.native.ts` 和 `src/localDatabase.ts` 用同一连接附加行程库。在事务中从旧版 `china-atlas.db` 迁移以下五项，保留原有值和数据格式。若恢复库和旧库中同一键的值不同，界面使用恢复库的值，旧副本在原库保留到清除旅行数据为止，不自动合并。其余键仍在原库，新增键默认不参与备份。iOS 沿用原库。下表覆盖原生本地状态的全部已知键，含只读兼容项及旧预览表单。

| 本地键 | 内容及隐私 | 安卓备份或迁移 | 写入或读取处 |
| --- | --- | --- | --- |
| `trips-v2`、`trip-v1` | 私人城市行程、同行偏好、日期、酒店地址、备注、预订、支出及分摊。后者只用于旧版读取迁移。 | 是 | `src/tripsStore.ts` |
| `region-plans-v1`、`regional-days-v1` | 私人地区行程、景点选择、住宿、预订、消费、时间和进度 | 是 | `src/regionStore.ts`、`src/regional.ts` |
| `trip-focus-v1` | 私人行程选择和日期 | 是 | `App.tsx`、`src/tripHub.ts` |
| `backup-state-v1`、`backup-copies-v1` | 本机备份选择、版本、待同步项、切换账号时保留的行程及冲突副本，可能含个人内容 | 否 | `src/backupDevice.ts` |
| `departure-reminder-v1` | 首次查看出发前清单后的本机标记，不含行程或购买资料 | 否 | `src/DepartureReminder.tsx` |
| `review-first-open`、`review-attempt` | 仅安卓，首次打开和最近一次尝试请求评价的时间。不记录是否显示或评分。 | 否 | `src/tripCompletion.ts`、`src/tripReview.android.ts` |
| `helper-consent-v1` | 小助手和翻译的设备授权，与个人备份分开 | 否 | `src/consentStore.ts` |
| `trips-recovery` | 异常存档的原始恢复副本，可能含私人行程 | 否 | `src/tripsStore.ts` |
| `guided-plans-v1` | 问卷草稿、出行日期和偏好，可能涉及饮食或行动需求 | 否 | `src/planFlow.ts` |
| `passport-country` | 护照所属国家或地区，不保存证件号码 | 否 | `src/entryProfile.ts` |
| `specialist-requests-v1` | 旧预览表单的联系方式、说明、路线和本地编号，属于私人内容。本地编号无法访问客服工单。 | 否 | `src/PreviewForms.tsx` |
| `starred-phrases-v1`、`favorites-v1`、`travel-library-v1` | 收藏短语、城市、景点、路线及最近查看记录，可能透露旅行偏好 | 否 | `src/conversation.ts`、`src/favorites.ts`、`src/travelLibrary.ts` |
| `blocked-photographers-v1` | 私人屏蔽名单 | 否 | `src/mediaBlocks.ts` |
| `money-v1` | 币种、自填汇率和公开汇率缓存，不含支付凭据 | 否 | `src/moneyStore.ts` |
| `language`、`appearance`、`translate-language` | 界面语言、外观和翻译语言偏好 | 否 | `App.tsx`、`src/theme.ts`、`src/Translator.tsx` |
| `catalog-v1` | 公开指南更新缓存 | 否 | `App.tsx` |

账号凭据从未通过这些键写入 SQLite，无需迁移登录凭据。在安卓和 iPhone 上，登录后自动保存在系统安全存储中，`src/account.ts` 只用 `src/keyStore.native.ts` 的 SecureStore。团队访问依赖该登录凭据，邀请码与团队快照只存在运行中的账号界面和内存。主动另存的路线是本地行程，无法用它登录。助手对话和未保存的助手草案在 `App.tsx` 的会话状态中。举报回执在 `src/reports.ts` 中验证，`src/Report.tsx` 不持久化。网页客服回执只在 `deploy/help.js` 的当前表单中。不要把登录资料或私人代码粘贴到行程笔记，自填内容会跟随行程备份。

恢复测试应使用专用测试数据。先在旧版保存城市及地区行程并登录，升级后核对行程和设备设置，再分别验证云恢复及换机迁移。新设备应能离线打开行程、显示未登录、无旧聊天和客服回执，必须重新登录才能读取团队。验证新建、清除和再次启动，不应恢复已清除的记录。系统备份取决于设备设置、备份服务和配额，清除本机或删除账号不会立即清除系统旧副本。

## 诊断和恢复验收

- 诊断默认关闭。未选择前打开应用、创建行程和模拟异常，不应请求 `/api/diagnostics`。在“账号与设置”中先读隐私说明，再开启诊断。已登录时进入“设置”。小助手和翻译按获准的接收方发送，个人备份和诊断独立选择。停止诊断应清空待发队列，保留本机行程。另用两种语言在 390 像素宽度检查后台。
- 每日随机码与注册和限流所用的安装标识相互独立。核对网络请求不带 Cookie、授权头、来源页网址、广告 ID、长期标识、行程或错误原文。检查设备上最多五条待发事件、UTC 跨日更换和停用。申报时分清可选诊断及提供服务所必需的安全计数。
- 上线前必须设置 `ATLAS_MONTHLY_USD`，从实际在用模型的提供方控制台和模型文档核对 `ATLAS_PROVIDER_MAX_INPUT_TOKENS`。核实私有加密恢复副本、删除指令和 30 天期限，用空库演练恢复及再次删除。见[运营手册](operations.md)。

<a id="play-表单建议"></a>

## Data safety · 1.0 数据安全填写表

覆盖封闭测试、开放测试和生产轨道。按所有在发地区、设备及启用功能的并集填写，含服务器和第三方库。下表给出 1.0 的代码口径，默认旅行社及推广均关闭，含可选的邮箱、Google 登录、个人备份、AI、诊断和 Play 商品。实际启用项、服务商独立用途、日志留存与最终 AAB 由负责人核对后签字。任何差异先修正表单和隐私政策再提交，不能将本表当作已经完成的控制台声明。

- 收集或共享用户数据选“是”。远程传输加密选“是”（HTTPS）。提供删除账号和相关数据选“是”，填写公开删除网址。允许不删账号单独删除云备份。没有独立安全审查证明，不申报认证。无广告、广告 ID、出售数据或营销用途。
- 创建方式按开放入口选择邮箱加验证码、Google 联合登录和其他方式（匿名密钥）。无账号可浏览、规划、离线访问、记账、导出、翻译和用迁移码分享行程。旧密钥仍可用。个人备份和账号下的云端共享副本要登录，在线小助手和会员需验证身份。
- “共享”列对外部 AI、邮件投递及其他独立接收方按共享填写，不预先套用服务商或用户主动操作豁免。自有服务及仅按委托处理的基础设施列为不共享。确认服务商角色后按[Google 数据安全说明](https://support.google.com/googleplay/android-developer/answer/10787469)复核。个人备份未发给 AI。某个数据类型有多种用途时合并勾选，任一路径必须收集就不能把整个类型填成可选。
- 下表“持久”表示临时处理选“否”，包括外部处理方未证实只在内存实时处理的情形。仅在设备使用的数据不勾选为应用收集。设备备份的边界见上节。

| 数据类型和入口 | 收集 / 共享 | 必需性与处理 | 用途及去向 |
| --- | --- | --- | --- |
| 用户 ID、账号关联和认证信息 | 是 / 是 | 可选，持久 | 账号管理、应用功能、安全防欺诈。密钥、登录方式、邀请及成员关系由服务验证。Google 登录提交身份凭据验证，Play 收到匿名账号标识。数据库存摘要或关联，不保存原始 Google 令牌、姓名或头像。 |
| 电子邮件地址及验证码 | 是 / 是 | 可选，持久 | 账号管理和防滥用。邮箱登录或关联时交邮件商投递，验证码 10 分钟有效。服务器保存带密钥的身份和验证码摘要。与可选旅行社联系邮箱分开。 |
| 个人行程备份中的其他用户生成内容、其他个人信息、健康信息和其他财务信息 | 是 / 否 | 可选，持久 | 应用功能。单独同意才上传行程名称、日期、目的地、饮食和行动需求、儿童年龄、老年人人数、收藏、清单、支出金额、币种、类别、日期、分摊和设置。酒店地址、预订时间和地点、备注和支出说明默认关闭，另行开启才上传，关闭后联网删除对应字段。个人备份不发给旅伴或 AI。 |
| 共享行程、客服留言、举报及回复（其他用户生成内容、其他应用内消息） | 是 / 共享行程是，客服和举报否 | 可选，持久 | 功能、用户沟通和安全。明确发布才向旅伴共享日期、偏好和景点。内容举报只传影像编号或所报回答及原因。普通工单 30 天到期后分批清除，独立于账号删除。 |
| AI 输入、应用内搜索、其他用户生成内容、其他个人信息和健康信息 | 是 / 是 | 可选，持久 | 应用功能。问题、近期对话、草稿、询问的行程、饮食及过敏需求、行动需求、儿童和老年人人数及所选翻译文字、语种。经同意交给界面列明的外部服务，备用方须获准。照片搜索可向 Wikimedia 发送景点查询。核对[服务路由](ai-providers.md)及实际留存。 |
| 照片 | 是 / 是 | 可选，持久 | 应用功能。系统单选并确认后把压缩图和语言交给支持图片的 AI 服务。应用服务不将照片写入数据库。无整库读取、视频采集、麦克风或相机权限。 |
| 大致位置（网络国家和可用的 Play 国家） | 是 / 否 | 服务分区必需，临时处理 | 应用功能。仅选服务，不把国家写入账号、备份、日志或发给 AI。无 GPS 或精确设备定位。若托管方另存位置，临时处理须改为否。 |
| 购买记录、用户 ID | 是 / 是 | 可选，持久 | 应用功能、账号管理、防欺诈和恢复购买。Google Play 结账。服务器核验购买凭证，保存摘要、商品、账号关联、状态、日期和核验时间。无银行卡或付款账号收集。原始购买令牌不落库，不进入行程备份或导出。 |
| 崩溃日志、诊断和其他应用性能数据 | 是 / 否（应用诊断） | 可选，持久 | 分析与排障。默认关。自有服务收版本、平台、页面类别、错误类别、接口标签及最多四组行列号。保留最多 30 天。不含账号、正文、行程或错误原文。关闭即停止并清队列。 |
| 应用互动和设备或其他标识符（自愿统计） | 是 / 否 | 可选，持久 | 分析。随诊断授权发送每日随机码及新建行程事件。按 UTC 日换码去重，汇总保留最多 30 天。恢复副本不含诊断明细或每日去重摘要。 |
| 设备或其他标识符、应用互动和服务性能（运行与安全） | 是 / 否（自有服务） | 联网必需，持久 | 功能、安全防滥用、分析服务可靠性。每日网络地址摘要、接口计数、延时及失败统计。注册和未登录翻译按随机安装标识摘要限流。关闭诊断不关闭安全计数。 |
| Android 应用内评价（`modules/atlas-play-review`，`com.google.android.play:review:2.0.2`） | China Atlas 无额外收集或共享 | 评价可选，提示时间只存本机 | 应用仅请求打开 Google Play 评价窗口，不向 Google Play 传入行程、账号或其他应用数据。评分和评论由 Google Play 自行处理，应用不接收结果。联网检查只访问自有 `/api/health`，不附带行程或账号。 |
| 第三方库及服务 | 计入以上相关类型 | 依实际发行包核实 | 包含 Google 登录、AndroidX Credentials、Play services、Billing 9.1.0、Play Review 2.0.2 及托管服务。逐项对照[Billing 数据披露](https://developer.android.com/google/play/billing/declare-data-use)与依赖树核实交易、设备标识、应用互动及诊断的必需性、共享和用途。不能用应用诊断开关推断 SDK 的行为。 |
| 仅限本机及用户交给其他应用的内容 | 本机操作否 / 否 | 本机处理 | 本地搜索、护照所属国家、未同步行程、账本和备注、常用语及收藏、屏蔽名单和导出文件。系统备份由 Android 设置决定。无联系人、日历读取或广告 SDK。用户选择地图、预订或文件目标后，由相应应用处理。 |

在“账号与设置 → 设置”可下载 JSON、停止备份并保留或删除云端副本。同步删除标记保留 90 天。删除账号清除身份、会话、个人备份和本人拥有的共享行程，撤销旅伴访问。其他人已另存的副本、本机记录和导出文件保留。为防止重复使用和恢复剩余天数，保留不关联账号的通行证凭证摘要、日期、时长及结算状态。私有加密恢复副本最长 30 天，恢复开放前重放删除指令。账号删除不会取消 Google Play 续订。上线前在公开隐私政策中写清实际安全或法定留存的类型、理由和期限，勿臆填期限。

数据流依据见 `src/HelperConsent.tsx`、`src/backupSchema.ts`、`src/diagnosticQueue.ts`、`src/SignReader.tsx`、`server/identity.mjs`、`server/operations.mjs`、`server/membership.mjs`、`server/passes.mjs`、`server/support-retention.mjs` 及[备份说明](s3-backup.md)。旅行社仍关闭。开放前将本页 M3 的邮箱、预算和请求内容加入共享项，使用实际接收方核对并更新政策。

### 其他应用内容

| 表单项 | 填写口径 | 代码依据 |
| --- | --- | --- |
| 广告和实体服务 | 无广告。外部交通和住宿为实体旅行服务。 | `src/services.ts`、`src/StaySearch.tsx` |
| 内容分级 | 旅行工具。无模拟赌博、付费随机物品或刻意的暴力色情内容。存在网络内容、外链、后台审核发布的影像和私有路线协作，按问卷具体问题如实勾选。最终分级由 IARC 生成。 | `src/Journals.tsx`、`src/LiveTools.tsx`、`src/Cloud.tsx`、`server/admin.html` |
| 目标受众 | 已确定仅选“18 岁及以上”。可规划儿童同行，应用无年龄验证。 | `src/PlanOptions.tsx`、`src/TripPlanner.tsx` |
| 政府应用 | 否。独立旅行工具，不代表政府。入境信息显示声明及官方链接。 | `src/GovernmentNote.tsx`、`src/SurvivalTools.tsx`、`src/entryCheck.ts`、`src/entryRules.ts` |
| AI 内容及举报 | 有生成式问答及翻译。用户先确认外部处理。选择“举报此回答”并选择原因即可在应用内提交。用户影像支持举报和屏蔽，按发布署名匹配，可能影响同名者。 | `src/Report.tsx`、`src/MediaSafety.tsx`、`src/mediaBlocks.ts`、`server/support.mjs` |
| 应用访问权限 | 部分受限。探索、本地规划、离线向导无需登录。已开启登录时可通过邮箱或 Google 验证，旧私人密钥仍可登录并关联。个人备份及其账号下的共享副本、会员和联网助手使用账号。旅伴可直接交换迁移码。联网助手另需确认且有配额。若审核要求可复用凭据，仅在控制台受限栏提供专用测试账号，确保审核地区可访问、额度充足。 | `src/Cloud.tsx`、`src/AIPlanner.tsx`、`src/planLimits.ts`、`server/cloud.mjs` |

## 商店素材

状态为 Web previews（网页预览）。没有 1.0 安卓实机截图。清单的 `replaceBeforePublication` 保持 `true`。负责人用同一版 Play 安装包分别拍摄英文和简体中文界面，核对权限提示、系统栏、内容授权及个人信息后再替换。不得把下面的网页 PNG 上传为安卓实拍。

- `assets/play/icon.png` 为 512×512 RGBA。自适应前景、背景和单色层各为 1024×1024，源图是 `assets/atlas-mark.svg`。山景和河流铺满背景，太阳单独放在透明前景。运行 `node deploy/play-art.mjs` 生成 `dist/g1/masks.png`。首行查看各图层及单色图标，后续各行对照静止和向八个方向移动约 10% 的效果。四列依次为无遮罩、72 dp 圆形、72 dp 圆角方形和 108 dp 圆形。
- `assets/play/feature.png` 为 1024×500。使用项目标志及 `assets/shanghai.jpg` 的裁剪图。照片来自 [Pxfuel / Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Shanghai_skyline_from_the_bund.jpg)，[CC0](https://creativecommons.org/publicdomain/zero/1.0/)，署名依据 `src/cityPhotos.ts`。重绘脚本使用现有 sharp 运行时，可通过 `ATLAS_SHARP_PATH` 指定模块位置。
- `node tests/play-shots.mjs` 从网页导出打开规划器，创建北京、西安、上海七日行程。每种语言生成 7 张 1080×1920 的 PNG 及清单。预览第 3 至第 5 张依次为北京的一天、成都大熊猫繁育研究基地、上海城市页。请操作员在新导出上重拍，输出到 `dist/google-play/web-preview-v2/`。这些仍是同一代码的网页预览，正式上线前须换成安卓发行版实机截图，逐张检查个人资料、测试标记和缺图。

## 商店文案 1.0

以下文案用于已开启小助手、备份和 Play 商品的发行版。提交前按实际市场核对启用情况，未启用的功能不得在该市场宣传。

负责人提交前须核对正式服务的 `ATLAS_DAILY_QUESTION_LIMIT`，默认每个账号每天 200 次，按 UTC 零点重置。若调整上限，请同步修改下方中英文完整说明和 Play Console 中各市场的文案，再在设有相同上限的环境中运行 `node node_modules/tsx/dist/cli.mjs --test tests/play-listing.test.mjs` 复核次数和字数。

## English

**Title**

China Atlas

**Short description**

Plan a trip in China, save it offline and show addresses in Chinese.

**Full description**

Plan and save a trip without signing in. Choose English or Simplified Chinese. Pick cities on the map, set your dates and choose a pace for your group. Start with a suggested route or choose your own stops.

Open a day to see when to visit each sight, eat and travel. Tap a stop to change its start time or length, move it or swap it for another sight. Add notes for your own stops.

Keep hotel addresses, reservation times and expenses with your trip. Check what’s next and how much each person has spent. Save a day as a PDF or share a calendar of reminders.

Find a railway station or airport by name, pinyin or airport code. Check the name against your ticket and show a taxi driver the destination in large Chinese text. For a meal, use a Chinese card to explain vegetarian or halal food needs or ask staff to check ingredients for an allergy.

Saved trips, destination cards and built-in phrases work offline. Star phrases to find them again. To translate a menu or sign, choose one photo and review it before sending. Helper and online translation name the AI services and ask before sharing. You can report an answer in the app.

Send a trip code to a companion to compare plans without an account. Sign in for optional cloud backup. You decide whether to include bookings and notes.

A verified account includes five free Helper questions in total. With a one-time trip pass or subscription through Google Play, you can ask up to 200 Helper questions a day. Passes end automatically. Subscriptions renew until you cancel in Google Play. Planning and saving trips are free.

China Atlas is not a government app. Confirm entry requirements with the authorities before booking.

Visa information from the Ministry of Foreign Affairs
https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html

Transit information from the National Immigration Administration
https://en.nia.gov.cn/n147418/n147463/c183412/content.html

## 简体中文

**应用名称**

China Atlas 中国旅行地图

**简短说明**

在地图上规划中国行程，离线查看每天的安排，向司机出示中文地址卡。

**完整说明**

无需登录就能规划和保存行程。可选英语或简体中文。在地图上选城市，填好日期和同行人数，再选旅行节奏。也可以从推荐路线开始，按需增减景点。

点开一天，查看景点、用餐安排和路程用时。点按景点可查看详情、调整开始时间和停留时长，也可更换景点或调整顺序。自己的安排可以写进备注。

把酒店地址、预订时间和支出记在行程里，随时查看下一项安排和费用分摊。当天的行程可存为 PDF，行前提醒可导出到日历。

用站名、拼音或机场三字码查找火车站和机场。对照车票或机票核对目的地，再把大字中文地址卡出示给出租车司机。点餐时，可用中文卡片说明素食、清真等饮食需求，或请店员核对食材和过敏原。

离线也能查看已保存的行程、目的地卡片和内置常用语。常用的句子可以收藏。翻译菜单或路牌时，先选一张照片，预览后再决定是否发送。小助手和在线翻译会显示 AI 服务商，发送前征求你的同意。可在应用内举报回答。

无需账号就能把迁移码发给旅伴，对比行程。登录后可选择云端备份，并决定是否包含预订和备注。

每个已验证账号共可免费向小助手提问 5 次。通过 Google Play 购买一次性旅行通行证或订阅会员后，有效期内每天最多可向小助手提问 200 次。通行证到期自动结束。订阅会自动续订，直至你在 Google Play 取消。规划和保存行程免费。

China Atlas 不是政府应用。订票前请向主管部门核实入境要求。

外交部免签信息
https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html

国家移民管理局过境信息
https://en.nia.gov.cn/n147418/n147463/c183412/content.html

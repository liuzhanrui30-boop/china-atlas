# China Atlas 推广链接与共享行程

## 让 Google 找到公开攻略

网站更新前无需操作。更新后，在 Google Search Console 添加并验证网站。
在“站点地图”提交 `<site>/sitemap.xml`，将 `<site>` 换成包含站点目录的完整网址。
搜索结果只面向公开攻略，应用内的操作页面有意不让搜索引擎收录。

## 给视频或帖子配链接

从网站的 `/china-atlas/sitemap.xml` 选一条公开攻略。在网址末尾加 `?campaign=名称`。每条视频或帖子用一个不同的名称，只用英文字母、数字和短横线。不要写姓名、邮箱、订单号或行程。名称为空、含其他字符或重复出现时，页面忽略该参数。

| 用途 | 示例 |
| --- | --- |
| 北京视频 | `https://liuzhanrui30-boop.github.io/china-atlas/guides/city/beijing/?campaign=beijing-01` |
| 初见中国帖子 | `https://liuzhanrui30-boop.github.io/china-atlas/guides/route/classic-china/?campaign=classic-post-2` |
| 广西中文攻略 | `https://liuzhanrui30-boop.github.io/china-atlas/guides/journey/gx/zh/?campaign=gx-03` |

默认打开英文版。中文地址在目录末尾加 `zh/`。切换语言时会保留有效的推广名称。更换域名或网站目录后，请从新站的站点地图复制地址。原来的 `city/`、`route/`、`trips/` 和 `journey/` 地址仍可使用。

## 开放 Google Play 下载

在 `deploy/play-links.json` 中设置 `store`。目前留空，按钮直接打开对应的网页版攻略。商店详情页对目标用户开放后，再填入 `https://play.google.com/store/apps/details?id=app.chinaatlas.travel` 并重新生成网页。不要自行加参数。

页面只用一小段本地脚本处理链接。有效的推广名会写进 Google Play 网址的 `referrer`。例如，解码后可看到 `utm_source=china-atlas&utm_medium=social&utm_campaign=beijing-01`。禁用 JavaScript 时仍能阅读、切换语言和打开原始按钮链接，推广参数不会传递。应用没有新增统计 SDK。

发布前在 Chrome 复制按钮地址，检查包名和解码后的三个字段。用不同名称做两次测试，在 Play Console 的商店获客报告中按 UTM 来源和推广活动查看安装数据。报告是否出现及何时出现需要用实际发布渠道验证。不要用网页点击量代替安装量。

## 共享行程与手机打开方式

公开页只显示应用里的城市或路线资料、照片和署名。城市顺序和天数都匹配精选路线时使用路线标题，否则使用抵达城市。地区行程使用该地区的公开路线。分享卡片不会采用自定义标题、日期、人数、备注或酒店地址。

行程代码仍在 `#trip=` 或 `#journey=` 后面。浏览器请求页面时不发送这部分。收件人点“打开共享行程”后，网页版才会读取代码并显示预览，仍需手动保存。完整链接的持有人能读取其中的行程，请只发给旅伴。公开视频只使用上表这类不带行程代码的链接。

**手机域名验证还未启用。** 两个平台的设置都只需要公开标识。不要放入私钥或证书文件。

1. 在 Play Console 找到应用签名证书的 SHA-256 指纹，填入 `androidSha256`。使用冒号分隔的 32 组十六进制数。上传证书和本地调试证书不能代替应用签名证书。
2. 如需 iPhone 通用链接，将 Apple 团队的 10 位标识填入 `appleTeamId`，并为该应用开通 Associated Domains。确认应用标识前缀与团队标识一致。
3. 用同一组配置重新生成页面和原生安装包。网页导出会按设置生成 `.well-known/assetlinks.json` 和 `.well-known/apple-app-site-association`。验证文件必须位于 **域名根目录**，通过 HTTPS 直接返回 200 和 `application/json`，不能重定向。GitHub 项目站点的 `/china-atlas/.well-known/` 无法完成验证，需要在用户站点根目录另行提供。Cloudflare 准备步骤会把已配置的文件复制到根目录。
4. 在真机上从消息中分别打开城市、精选路线和地区共享链接。检查冷启动、应用已打开及未安装三种情况。验证通过且系统允许时进入应用，否则应看到公开攻略。再用旧链接验证预览与保存。

## 评价请求

Android 使用本地 Expo 扩展 `modules/atlas-play-review` 和 `com.google.android.play:review:2.0.2`。从首次运行此版本满 24 小时起，旅客在“今天”标记最后一处计划景点，且全程景点都已标记并成功保存后，才有机会请求 Google 的评价窗口。没有景点的离境日不需打卡。地区行程等“今天”关闭后再检查。

设备只在本地记录首次运行和最近一次请求尝试的时间，间隔至少 90 天。切换账号不会重置。未联网、健康检查失败、页面有错误或弹窗、会员操作进行中及结束后 5 分钟内均跳过。联网检查只请求已有的 `/api/health`，不附带行程或账号。Google 决定是否显示。应用不提供评价按钮、提示或奖励，也不记录是否显示或是否评分。网页和 iPhone 不发起请求。

**必须用 EAS 构建并从 Google Play 测试轨道安装后才能验证。** 目前没有真机结果。请在测试轨道检查首次运行、离线、保存失败、会员操作、最后一次打卡、撤销、重复打卡及重启后的限制。没有弹窗也不能据此判断用户是否评分。

## 导出后的检查

在已有的 Pages 导出上运行 `node tests/guides-browser.mjs`。加上 `--before=上一版导出目录` 可比较同配置、同压缩方式的首脚本。必须不超过上一版，也不能超过[首脚本门槛](../deploy/home-budget.mjs)。另运行 `node tests/visit-browser.mjs`、`node node_modules/tsx/dist/cli.mjs tests/offline-browser.mjs` 和 `node tests/smooth-browser.mjs`。浏览器测试拦截请求并读取本地文件，不验证外部站点可用性。发布前另行核对原作、许可和商店地址。

用 Chrome 无痕窗口打开带正确网站目录的测试站点，清除该站点的存储和旧 Service Worker。打开开发者工具里的 Lighthouse，选择导航模式、移动设备、性能和无障碍，运行分析。城市、精选路线和地区页各抽查中英文，包含最长路线和小屏。每页冷启动测三次，保存每次报告。性能和无障碍两项都要达到 95 分。检查网络面板中没有应用脚本、错误请求或外站跟踪请求。记录 Chrome 版本、页面、日期和实测分数。

# China Atlas 自有账户托管与迁移

本手册供负责人和获授权的操作员使用。仓库默认仍连接现有 GitHub Pages 和 ChatGPT Sites。没有设置新地址、没有创建云资源，也没有发布。正式切换前，保留旧版网页、旧服务构建、数据库恢复点、对象清单和密钥的安全副本。先在独立的预发布环境完整演练。

**任何时候只允许一套数据库接受业务写入。** 正式库开始写入后，不能直接把流量切回旧库。整个迁移期间保持 `ATLAS_IDENTITY_SECRET` 逐字相同，不加换行，不重新生成。它用于登录身份、用量、购买关联和迁移校验。不能取回原值时停止迁移。

## 1. 账户、域名和版本

1. 负责人使用自己的 Cloudflare 账户，启用多因素认证并保管恢复码。在控制台核对账户归属、账单提醒和权限。先确认 D1、Workers、静态资源和 R2 的可用性与费用。需要付费或更改现有 DNS 时，由负责人决定。
2. 在 Cloudflare 添加自有域名。对照已有 DNS 清单，保留邮件、验证、DNSSEC 等记录。按控制台提供的流程完成域名验证。如需更换注册商处的名称服务器，先制定回退方案。等区域生效。给预发布和正式环境分别保留未被占用的子域名，检查证书和 HTTPS。不要接管正在使用的记录。
3. 在独立的发布机使用 Node 24、项目锁定的依赖和 **Wrangler 4.50.0**。这是本配置的编写目标，未在本机安装或运行。下文用 PowerShell，除单独注明外均在仓库根目录操作。不要在应用仓库添加 Wrangler 依赖。先核对实际版本和账户。

```powershell
wrangler --version
wrangler login
wrangler whoami
```

4. 给数据工具单独签发范围尽可能小的 Cloudflare API 令牌，源库只需读取，目标库需要 D1 读写和创建临时表。通过密码管理器向专用进程注入 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。不要把值放在命令参数、仓库、Expo、屏幕录像、聊天或日志中。关闭请求正文、请求头和数据库参数的记录。操作结束后撤销临时令牌。
5. **未核对官方文档**。以下所有 Wrangler 子命令、参数、配置项和 Cloudflare 接口都需由操作员先核对。特别检查 `compatibility_date`、`no_bundle`、`workers_dev`、`preview_urls`、环境继承、Custom Domains、静态资源的 `run_worker_first`、`html_handling`、D1 迁移目录和远端 API、R2、发信绑定、密钥更新和版本回滚。还要核对压缩脚本、启动时间、CPU、内存、子请求、单文件大小、文件数、视频分段、请求体、D1 存储、每行字节、参数个数、SQL 长度、读写额度、导入速率、备份保留期和费用。文中的页大小与批大小是本项目的选择，不是平台上限。先在官方 [Workers 配置](https://developers.cloudflare.com/workers/wrangler/configuration/)、[静态资源](https://developers.cloudflare.com/workers/static-assets/)、[D1](https://developers.cloudflare.com/d1/) 和 [R2](https://developers.cloudflare.com/r2/) 文档复核。任何一项不符先停在预发布。

## 2. 地址只改一处

编辑 [src/publicConfig.json](../src/publicConfig.json)。顶层 `web` 和 `cloud` 保留原值。仅把 `staging`、`production` 内的占位域名换成自己的地址。两套环境不能使用同一域名、数据库或桶。

- `web` 填完整 HTTPS 站点根，保留一级路径，例如自有域名下的 `/china-atlas`，末尾不加斜线。`cloud` 填服务的 HTTPS 来源，不带路径、端口、查询或斜线。同一环境可让网页和服务共用域名。不同域名时生成器为两者配置同一个 Worker。
- `allowedOrigins` 只加确实需要的 HTTPS 来源。生成器加入当前网页来源和旧 GitHub Pages 来源。服务器还读取 `ATLAS_ALLOWED_ORIGINS` 的逗号分隔列表。仅精确匹配，不接受通配符、路径或字符串 `null`。无 Origin 的原生请求正常。管理写操作仍须同源。旧客户端在用时不得移除旧来源。
- Web、Android 和 iPhone 构建均用 `EXPO_PUBLIC_ATLAS_HOST` 选择同一份设置。留空时不定义该变量，走 `sites`。新部署只用 `staging` 或 `production`。在 EAS 对应的构建环境设置相同的公开变量，原生构建不要设置 `EXPO_PUBLIC_PAGES_BASE` 或预览标志。清理历史的单接口地址覆盖。支持、隐私、删除账号、分享链接和内容安全策略从所选地址生成。旧 Sites 模式仍兼容原有接口覆盖。
- 维持旧服务时，仅在确认平台会清洗身份请求头的 ChatGPT Sites 上设置 `ATLAS_HOSTING=chatgpt-sites` 及 `ATLAS_OWNER_EMAIL`。仅此精确值启用站点所有者登录。Cloudflare 使用 `cloudflare`，即使错填前者也禁用该入口。两者均可使用 `ATLAS_ADMIN_KEY`。升级时退出旧后台，轮换旧后台访问密钥，清除旧的后台 Cookie。不要轮换身份密钥。新后台登录签发绑定来源的随机签名会话，12 小时过期。轮换后台访问密钥可使会话失效。

## 3. 创建隔离的存储

先做预发布。正式操作使用第二组名称。每个命令前核对账户。不要使用真实旅客数据做预发布测试。

```powershell
wrangler d1 create china-atlas-staging
wrangler r2 bucket create china-atlas-staging-media
wrangler d1 create china-atlas-production
wrangler r2 bucket create china-atlas-production-media
```

通过发布进程提供 `ATLAS_STAGING_D1_ID` 和 `ATLAS_PRODUCTION_D1_ID`，分别取控制台中对应的数据库 UUID。保持两个变量同时可见，便于识别误用同一库。模板只保留占位符。不要直接部署模板。生成的配置和构建文件位于已忽略的 `dist/cloudflare/<环境>/`，不要提交。

桶保持私有，不开启公共下载、目录索引或额外跨域访问。Worker 使用 `BUCKET` 绑定。数据库中的 `media` 只保存索引、授权范围及署名，归档中**没有媒体文件本体**。预发布用获授权的测试图和视频测试上传、私有、公开、撤下和分段读取。

正式切换前暂停旧后台的上传和删除。在旧后台登录后，通过受保护的媒体清单和 `/media/<对象编号>` 读取原件。超过后台清单容量时先向旧托管方取得完整的授权对象清单。将原件存入仓库外的加密目录。逐个使用原始媒体编号作对象键，不带扩展名，不生成新编号。保留类型，禁止覆盖已有对象。示例里的变量须从受控清单取得。

```powershell
wrangler r2 object put "china-atlas-production-media/$objectId" --file "$privateFile" --content-type "$mime" --remote
wrangler r2 object get "china-atlas-production-media/$objectId" --file "$checkFile" --remote
(Get-FileHash -Algorithm SHA256 -LiteralPath $privateFile).Hash -eq (Get-FileHash -Algorithm SHA256 -LiteralPath $checkFile).Hash
```

每项均需返回 True，核对总数与归档的 `media` 行数一致。照片授权、署名、公开标签和私有可见性另行逐项抽查。不要把文件内容、名称、编号或访问凭据贴入报告。

## 4. 构建、迁移表和配置密钥

在发布机先导出预发布网页。关闭预览变量。检查每条命令退出码，非零即停止。仅 `measure` 不需要网页、真实域名或账户。它只在本机打包 Worker，按 gzip 级别 9 计字节。正式第一脚本按导出实物另算，超过 505000 字节会停止准备。

```powershell
$target = 'staging'
$env:EXPO_PUBLIC_ATLAS_HOST = $target
$addresses = Get-Content -Raw -Encoding UTF8 src/publicConfig.json | ConvertFrom-Json
$env:EXPO_PUBLIC_PAGES_BASE = ([uri]$addresses.$target.web).AbsolutePath
node deploy/cloudflare.mjs measure staging
pnpm run export:pages
node deploy/cloudflare.mjs prepare staging
$cfg = "dist/cloudflare/$target/wrangler.json"
wrangler deploy --dry-run --config $cfg --env $target
wrangler d1 migrations list DB --remote --config $cfg --env $target
wrangler d1 migrations apply DB --remote --config $cfg --env $target
wrangler d1 migrations list DB --remote --config $cfg --env $target
```

确认新库按文件名从 `0000_atlas.sql` 到 `0013_trip_passes.sql` 共 14 个迁移，包含 0008 账号、0011 用量、0012 个人备份、0013 通行证。核对 24 张业务表。不要对已有业务库重复运行建表脚本。若工具未列出 0000 或不能识别当前 SQL，停止并核查迁移记录。先用预发布库确认 `sqlite_master`、`PRAGMA table_info`、`PRAGMA foreign_key_check`、`rowid`、`unhex` 和 D1 REST 参数绑定均可用。

首次准备默认 `ATLAS_MAINTENANCE=1`。先确认生成的配置只有本次目标、域名正确、`DB` 与 `BUCKET` 正确、`ASSETS` 使用对应网页目录，且允许列表包含旧站来源。没有 `--open` 时所有应用路由和资源应返回 503。先用维护模式建立 Worker，再配置密钥。

```powershell
wrangler deploy --config $cfg --env $target
wrangler secret put ATLAS_IDENTITY_SECRET --config $cfg --env $target
wrangler secret put ATLAS_ADMIN_KEY --config $cfg --env $target
wrangler secret list --config $cfg --env $target
```

由负责人在交互提示中填写，不把值写进命令。预发布用专用随机密钥，正式身份密钥必须从旧服务的安全副本原样恢复，至少 32 字符。后台密钥另生成，使用 32 至 80 个随机字母和数字。按同一 `wrangler secret put` 命令逐项配置其他服务端值。普通非敏感开关可按环境写进模板对应的 `vars`，每次改动后重新准备。不要在密钥与 `vars` 中重复同名设置。

- 按[账号说明](r6-accounts.md)配置 Google、Apple 和邮件。Google 网页客户端登记新站和删除页的确切来源，保留旧站。核对 `ATLAS_GOOGLE_WEB_CLIENT_ID` 和 `ATLAS_GOOGLE_CLIENT_ID`、Android 签名、`ATLAS_APPLE_CLIENT_ID`。iPhone 继续保持原有登录选择。先验证发信域名、`ATLAS_MAIL_FROM`、`ATLAS_MAIL_PROVIDER` 和 `ATLAS_RESEND_API_KEY` 或 `ATLAS_EMAIL` 绑定，再开 `ATLAS_EMAIL_SIGN_IN=1`。使用 Cloudflare 发信时，先核对所选环境的 `send_email` 绑定选项和 DNS 影响。
- 按[额度和费用](s4-usage.md)迁移现有模型、限额、预算和单价，核对 `ATLAS_BUDGET_EMAIL`。配置 `DEEPSEEK_API_KEY` 前确认验证登录和预算保护已经有效。迁移不改变用户的助手同意状态。
- 按[通行证和订阅](r6-membership.md)核对 `ATLAS_PLAY_PACKAGE_NAME`、商品配置、`ATLAS_PLAY_SERVICE_ACCOUNT`、推送发件人、订阅与受众。变更推送地址时同步检查受众和重投。正式环境保持 `ATLAS_PLAY_ALLOW_TEST_PURCHASES=0`。网页和 iPhone 不增加购买入口。
- 复核中英文隐私披露、处理方、跨域复制说明、客服邮箱、举报、账号删除及照片授权。更新商店中的公开支持和删除链接。不要用真实购买或真实旅客账号做试删。

## 5. 预发布验收

```powershell
node deploy/cloudflare.mjs prepare staging --open
wrangler deploy --config $cfg --env staging
wrangler deployments list --config $cfg --env staging
```

1. 记录当前版本号以便回滚。核对网页根目录跳转、深链接、离线重开、Google 按钮仅发送来源、邮件登录、账号退出和删除、客服回复和举报。使用无 Origin 的原生测试客户端及旧 GitHub Pages 来源各试一次。陌生来源应被拒绝。
2. 打开服务来源下的 `/manage`。未登录只能看到密钥表单。用伪造的所有者头请求 `/manage/overview`、私有媒体和管理写入都不能取得权限。登录后在浏览器存储面板只核对 Cookie 属性，不能复制值。核对 Secure、HttpOnly 和 SameSite=Strict。
3. 用合成账号创建密钥和临时会话，保存团队路线、个人备份、留言和测试通行证。带 `backup: true` 的 `/api/sync` 读操作返回 `catalogVersion: 1` 后可分享全部 41 个城市。缺失或不能识别时仍只支持原有 18 城。
4. 关闭预发布写入，重新运行不含 `--open` 的准备和部署。在受控进程内把 `ATLAS_IDENTITY_SECRET` 设为预发布值。使用下一节的导出命令，把来源从 `sites` 换成 `staging`。准备另一套空的演练库，在隔离进程将 `ATLAS_STAGING_D1_ID` 指向该库，应用同样的 14 个迁移，导入目标写 `staging`。验证中断重启、篡改拒绝、非空拒绝、密钥和会话读取。验收后恢复预发布变量。不要用正式库做演练。

## 6. 正式切换

1. 在独立的发布目录重复第 4 节。将 `$target` 和命令中的 `staging` 全部换成 `production`，重新导出，不能沿用预发布网页或密钥。先部署维护版本。核对正式 D1 只有空业务表。再次核对旧站数据已升级到 0013，保留原始恢复点，完成媒体核验。
2. 在旧 Sites 和专用导出进程分别临时配置同一个 `ATLAS_EXPORT_KEY`，用密码管理器生成独立的 32 字节随机值，表示为 64 位小写十六进制。导出进程还需原始 `ATLAS_IDENTITY_SECRET`。禁止以账号密钥、后台密钥代替。确认旧服务平台允许无 Origin、保留 Authorization 的专用 HTTPS 请求。旧平台对请求头或入口的处理尚未实测。
3. 通知维护时间，暂停后台和推送写入，等待正在处理的写请求结束。在旧 Sites 构建目录使用下列命令，假定项目副本为 `app`。本仓库直接从 `sites/china-atlas-cloud` 操作时，三个路径分别换成 `../../dist/invite`、`../../server/admin.html` 和 `../..`。保留旧构建制品。在 Sites 原项目仅发布这次生成的 `dist/server/index.js`，沿用原库绑定。

```powershell
node build.mjs app/dist/invite app/server/admin.html app --export-only
```

此构建只允许专用令牌读取固定表的分页数据。它没有写入路由、后台登录或任意 SQL 入口。确认普通请求返回 503 且没有另一个写入实例。正常服务构建省略末尾选项，原邀请网页打包方式不变。

4. 回到仓库根目录。负责人指定仓库外、非同步、仅自己可访问的加密目录和全新文件名。文件是带校验的明文，签名不提供加密。禁止写到工作树、工单、终端或共享盘。Windows 另行核对目录 ACL。设置示例中的 `$archive` 为实际绝对路径。不要把数据管道接到终端。

```powershell
$archive = 'D:\AtlasPrivate\cutover-01.atlas-data'
node deploy/transfer-data.mjs export sites $archive
node deploy/transfer-data.mjs import production $archive
```

逐条确认退出码为 0。导出仅新建文件，失败时保管残件并另取新文件名。命令成功时只显示表名、行数和 SHA-256。逐表比较两次结果。每页默认 32 行。归档保留行号、空值、二进制、64 位整数和关联顺序，用原身份密钥认证全档。导入先验签并核对所有表和结构，然后写入空库，最后重读数据并检查外键。不得修改归档。若导入中断，原命令、原文件、原库重新执行。只有标记和已写前缀全部匹配才会续传。成功后标记消失，重复导入非空库会停止。遇到不同标记、前缀、表结构、身份密钥或非空库错误，保持维护模式，换全新空库排查。不能删行、清标记或强制覆盖。

5. 再次确认正式 Worker 身份密钥与原值一致。检查所有绑定和已批准的配置。记录部署版本。在正式发布进程执行以下命令。

```powershell
node deploy/cloudflare.mjs prepare production --open
wrangler deploy --config dist/cloudflare/production/wrangler.json --env production
wrangler deployments list --config dist/cloudflare/production/wrangler.json --env production
```

6. 使用预先保留的测试账号验证原密钥、未过期会话、共享路线版本、个人备份、通行证、管理后台和媒体。切换推送并检查积压。旧 Sites 构建目录改用下列命令生成兼容服务，再发布至原地址。它只将公开接口转交给正式 Worker，丢弃 Cookie、管理头和身份头。它不再写旧库。经过转交的访问可能共用一个网络限额，监测 429 并尽快更新旧应用。

```powershell
node build.mjs app/dist/invite app/server/admin.html app --relay
```

7. 验证旧客户端访问同一条新库记录。撤销两端临时导出令牌。仅将正式网页构建产生的 `dist/legacy-pages/production` 作为旧 GitHub Pages 的站点根发布，保留原仓库路径。不要把这个目录发布到新站。旧站支持、隐私、删除页转到相应新页面。老离线页面需联网刷新，旧离线 Worker 更新后注销，浏览器行程不删除。
8. 在同一浏览器从旧站选择“复制我的行程”，在新标签页选择“在这里保存行程”。必须允许打开标签页，两个站点不能设置隔离该窗口的 COOP 策略。也可直接进入新站。只复制当前浏览器的已保存行程及其预订、备注、支出、清单和地区选择。旧数据保留，冲突时保留新站版本，再次执行不会重复添加。损坏或无法通过隐私校验的记录需先在原站处理。账号、密钥、同意记录、其他账号的本机存档和设置不通过窗口传输。网页在新站重新登录。升级后的原生应用仅在正式配置下复用原服务的安全存储凭据，成功读取后才变更记录中的地址。

## 7. 回滚与留存

- 开放正式写入前失败，维持新端 503，撤下旧端临时导出构建，恢复旧 Sites 原构建和网页制品，验证旧库无变动后再开放。撤销临时令牌。不要开放两套写服务。
- 正式写入后先关闭新端写入和推送，暂停旧转交入口。确认已记录最新 D1 恢复点及 R2 对象清单。优先回到仍能读取 **同一新库** 的已验证 Worker 版本。示例为 `wrangler rollback <已核对的版本号> --config dist/cloudflare/production/wrangler.json --env production`。确认该版本的绑定、维护开关、静态资源、密钥和数据结构兼容。版本回滚不会替你回滚数据库、对象或 DNS。若上一个版本仅是维护版本，先保持维护并修复再发布。
- 确需换库时，在冻结写入的情况下执行 `node deploy/transfer-data.mjs export production $archive`，使用新文件名、同一密钥和新建空库重复恢复与验收。禁止把旧快照盖到已有新写入的数据库上。需要回到 Sites 时先由平台确认支持恢复到新建空库及迁回对象。做不到就保持单库维护。不得让旧版网页写入分叉的库。
- 恢复前检查两个网页地址、登录、测试路线、用户删除、支付通知、媒体范围和预算限制。保留旧域名与受控兼容入口，按批准的保留期清除迁移副本，恢复历史备份时重放后续删除，避免使已删除的账号重新出现。

## 8. 操作员检查与后续复用

在默认配置下，由操作员对新导出的 `dist/github-pages` 执行 `pnpm run check:browser` 和 `pnpm run test:smooth`。已有同版导出时可直接运行 `node node_modules/tsx/dist/cli.mjs tests/hosting-browser.mjs`，另跑备份套件和截图审核。两种语言分别在旧站有行程、新站已有同名编号的情况下验证，检查两个来源隔离、明确同意、重复复制、链接中无行程或密钥、第一脚本大小及控件尺寸。实际浏览器、远端迁移、域名、部署和回滚均须另行验收。

[数据模块](../deploy/atlas-data.mjs)导出 `exportAtlas` 和 `importAtlas`。[文件适配器](../deploy/transfer-data.mjs)提供 `exportFile`、`importFile`、`cloudQuery`。模块导入不会自动执行命令。导出传入 `sourceFromQuery(query)`、身份密钥和逐行异步写入函数。导入传入查询函数、原密钥和能从头重读的异步行迭代器工厂。后续定时任务须使用一致快照或写入冻结窗口。普通分页读取本身不能隔离并发写入。

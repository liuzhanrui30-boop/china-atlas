# China Atlas 自有账户托管与迁移

## 你需要做的事

**费用决定**　本次上线需要 Workers Paid，每个账户每月 **5 美元起**，用于满足处理时间、每天的访问量、邮件发送和 30 天的数据库恢复期。域名、超额用量和其他服务另计。以下时间仅供安排，实际停机时间以演练为准。

**当前线上是 0.9.0。旧站没有身份密钥，无需查找或核对。** 旅客仍用原来的私人密钥打开账号和团队行程。只有已经上线邮箱、Google 等账号版本的服务才需要先按下文核验旧身份密钥。

1. **开通账户**（约 15 分钟）。你登录自己的 Cloudflare，开启双重验证，保存恢复码，亲自确认 Paid 费用和账单提醒。
2. **选网址**（约 15 分钟，另等域名生效）。你选测试和正式网址。可用现有域名下的空闲地址。新域名按注册商报价购买。我可以检查域名记录。
3. **授权准备**（约 15 分钟）。你登录发布工具，确认授权范围，指定加密文件夹。我可以准备网页、空数据库及分开的媒体桶和恢复桶。
4. **生成并保存密钥**（约 20 分钟）。你用密码管理器为新正式站生成一次身份密钥，保存后在本机安全提示中填入。测试站、后台、导出和恢复各用独立密钥。我可以核对设置、准备邮件和登录。
5. **试用测试站**（预留半天）。我可以用虚构的 0.9.0 账号演练迁移、恢复和回退。你用手机试旧私人密钥、团队行程、绑定邮箱和查看照片。
6. **批准切换**（按演练安排）。你选时间并通知用户。你批准后，我可以暂停旧站写入、只读导出、导入新站并逐表核对。你验收后再开放新站和旧地址引导。
7. **检查并收回权限**（约 15 分钟）。你确认旧账号、行程和留言能打开，撤销导出密钥和临时授权。我可以记录版本、验收结果和回退步骤，按保留期限清理迁移文件。

**密码、密钥、令牌和恢复码永远不要发到聊天里。** 登录、付款和输入凭据由你亲自完成。我可以在你已登录的电脑上准备和执行你授权的步骤，不需要知道密钥内容。

---

## 操作员先做的检查

仓库默认仍连接现有 GitHub Pages 和 ChatGPT Sites。准备文件不会创建云资源或发布服务。保留原构建、网页、数据库恢复点、对象清单和密钥的安全副本。**任何时候只允许一套数据库接受业务写入。** 开始正式写入后不能直接切回旧库。

### 选择身份密钥

看已部署版本和旧库结构，0.9.0 或更早且没有 `atlas_identities` 的走主流程，已运行账号版本并有该表的走下方的原件核验流程。

**主流程（线上 0.9.0 或更早）**　`origin/source` 的 0.9.0（`a779e3b`）只有 0000 至 0007，旧站没有 `ATLAS_IDENTITY_SECRET`。旅客的私人密钥在 `atlas_travelers.digest` 中仅存无密钥的 SHA-256 摘要。迁移原样保留摘要、房间、邀请和路线，持有原私人密钥的旅客无需重新注册。先用原私人密钥打开账号，再在设置中绑定已验证邮箱，避免误建另一个账号。

- 负责人用密码管理器安全生成 32 字节随机值（64 位小写十六进制），作为**新正式服务**的 `ATLAS_IDENTITY_SECRET`，只生成一次，安全备份，供正式环境所有实例及之后的恢复使用。旧站、0007 导出和导入进程均不需要这个值。预发布另生成。不要运行 `verify sites`，不要设置 `ATLAS_IDENTITY_ENROLLMENT`。
- 旧库保持原样，不在上面执行迁移。只在新空库应用到 0017。导入校验完成前不要访问正常状态接口、登录或后台概览。导入完成后，首次身份检查会用新密钥自动写入 0014 校验值，因为旧库没有任何身份关联、历史额度、验证码、会话或商店引用。重启后确认同一密钥可用。长期保管这个值，今后迁移已上线的账号版本时须沿用。
- 工具按实际表名和列识别 0007。若更早版本缺表、编号与结构不符或版本不明，先在隔离副本核对并补充对应版本的转换测试。不能猜测格式、给线上库补表或把账号库强制当作 0007。当前支持的来源结构见第 6 节。

### 仅已运行账号版本时核验原件

**本节至风险表均只适用于已经运行账号版本的服务。** 线上 0.9.0 跳到[费用和硬限制](#费用和硬限制)。

1. 请负责人从**旧服务当前生效的安全设置**取回 `ATLAS_IDENTITY_SECRET`，保持原字节，不加空格或换行。如果平台只允许覆盖，切勿点重置。向原部署负责人查找当时的密码库、加密备份或仍保存原值的受控发布环境。也可请旧托管方协助安全转交给负责人控制的密钥库。只有变量名、遮盖后的值或数据库备份均无法还原原件。
2. 在购买和改域名之前确认原件。若需验证候选副本，先备妥旧构建并取得短暂停机授权，按第 6 节临时启用只读导出入口，**旧端身份密钥保持原样**。负责人通过密码库将候选值和临时导出凭据注入本机进程。在仓库根目录运行 `node deploy/transfer-data.mjs verify sites`，检查 `$LASTEXITCODE`。0 表示随机挑战签名一致。命令只发随机挑战和临时访问凭据，不发送候选值，不取业务行，不生成归档。立即恢复旧构建，确认可用并撤销临时凭据。网络、权限或入口错误也会导致非零退出，先查明原因。不能验证就停止。
3. **上线前提是正式站与旧站使用同一原件。** 尚未登记校验值时，随机挑战只能证明两端当前配置相同，不能证明旧端从未换错密钥。先查原始部署记录和受控备份，核实原值一直有效。无法确认就保留旧服务、现有会话和恢复点，暂停切换。不要试着逐个更换线上密钥或用注册结果判断。

#### 已有身份的首次登记与核对

- 迁移 `0014_identity_guard.sql` 新增单行表 `atlas_identity_guard`。服务用原密钥对固定的独立用途标记计算 HMAC-SHA-256。只存 64 位十六进制校验值，不存原件、邮箱或用户资料。请使用高熵随机原件，保护数据库和归档，不显示、记录或转发校验值。该值只能用来核对候选密钥，不能恢复原件或匹配旅客。
- **已有身份数据的旧库**若尚未登记，先暂停写入并保留回滚点。迁移时不改旧库。对 0013 归档，先验明原件并导入已迁移到 0017 的隔离目标库。库中已有登录关联、历史额度、验证码记录、会话或商店账号引用却未登记时，服务默认暂停登录。负责人确认原件后，仅在隔离的目标服务临时设 `ATLAS_IDENTITY_ENROLLMENT=verified-original-0014`。在受控访问下刷新已登录的 `/manage`，核验校验表已登记一行，立即移除此设置，重新加载并复查。确认原测试账号回到同一份行程。该开关代表人工确认，不会验证原件，也不能覆盖已登记值。禁止固化到模板或用来试密钥。
- **已经登记的库**随归档迁移校验行，不重新登记。待导入的新库始终保持维护，导入前不要访问正常服务的状态接口或后台概览，以免提前登记造成非空。若账号库有身份数据却没有登记值，按上一步办理。
- 服务在提供登录方式、创建账号、发起验证、登录、关联和按身份删除前核对。已登记密钥不符、丢失或缺少迁移 0014 时，后台概览显示暂停警告。网页和客户端提示“登录已暂停。本机上的行程是安全的。”邮箱及 Google 删除流程暂停，提示联系支持，**不会自动提交工单**。有效会话和私人密钥仍可读取、同步和删除账号。恢复正确配置即可解除暂停。短暂数据库故障也会拒绝本次登录，提示“登录未完成，请重试。”，后台不据此发出密钥警告。此时应检查数据库并重试，切勿重设密钥。

#### 账号版本的原件确实丢失时

`atlas_identities` 只保存账号引用、提供方和带密钥的身份摘要。邮箱按去掉首尾空格并转为小写后的地址计算，Google 和 Apple 按提供方和用户标识计算。验证码证明和历史免费额度也依赖原密钥。没有第二份独立的已验证邮箱索引。`inbox.email` 是留言人自填的联系方式，无法证明其拥有某个账号。禁止用它、同名邮箱、行程截图或订单号直接合并账号。不要开始保存明文登录邮箱。

| 受影响的人 | 丢失或中断的能力 |
| --- | --- |
| 用邮箱、Google 或 Apple 登录的旅客 | 即使再次验证邮箱或取得同一提供方的身份，也无法计算旧索引。服务暂停新登录和注册，避免另建空账号。没有其他有效凭据的人暂时无法取回云备份、团队行程、权益和历史额度。 |
| Google Play 订阅及通行证持有人 | 旧购买所带的账号签名无法验证，恢复购买、后续复核和商店通知可能失败。商店的订单和扣款不会自动取消。 |
| 仍有原私人密钥或有效会话的旅客 | 原库中私人密钥的 SHA-256 摘要或未过期且未撤销的会话摘要仍可证明所属账号。请在应用内使用，不要把凭据交给客服。会话到期或退出后仅凭邮箱无法恢复。本机行程保留。 |
| 运营方和客服 | 旧站导出校验及原归档验签不能通过，无法按本流程迁移。按网络地址计算的当日限额也会失去原关联。 |

负责人应先决定是否有独立、可核验的原账号所有权证据及合规的人工恢复办法。仍有有效凭据的人可以在应用内操作，重新绑定身份需要另行设计和审核。无证明者保持未匹配，客服单独受理删除请求，按核验结果和保留要求处理。另行核对订阅、通行证、扣款、退款和额度，决定是否及何时能安全重开注册。不得清除校验行、重置身份索引、自动并号或恢复已删除账号。

### 费用和硬限制

以下各节的 Cloudflare 事实均据操作员 **2026-12-25** 查阅的官方页面整理。价格单位为美元。正式购买时在账户中复核地区、税费和生效日期。

| 计费项目和官方页 | 每月包含量及超额价格 |
| --- | --- |
| [Workers 价格](https://developers.cloudflare.com/workers/platform/pricing/) | Paid 每账户每月 5 美元起，含 1,000 万次请求和 3,000 万 CPU 毫秒。之后每百万次请求 0.30 美元，每百万 CPU 毫秒 0.02 美元。 |
| [D1 价格](https://developers.cloudflare.com/d1/platform/pricing/) | Paid 含读取 250 亿行、写入 5,000 万行、存储 5 GB。超额存储每 GB 每月 0.75 美元。注意扫描行数也会影响用量。 |
| [R2 价格](https://developers.cloudflare.com/r2/pricing/) | 每月免费 10 GB、100 万次 A 类和 1,000 万次 B 类操作。超额每百万次分别为 4.50、0.36 美元，出站流量免费。超额存储每 GB 每月 0.015 美元。2027-01-01 起新订阅按 0.0185 美元，其他订阅自 2027-03-15 起按新价。 |

| 官方页 | 上线前核对 |
| --- | --- |
| [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/) | 两种计划的脚本均按未压缩 64 MiB 限制，无压缩大小上限。启动 1 秒，内存 128 MB。Free 每次请求 CPU 10 毫秒、每天 10 万次请求，Paid 每次请求 CPU 默认 30 秒，间隔至少一小时的定时任务每次 CPU 15 分钟。每次调用子请求 Free 50、Paid 10,000。变量和密钥合计 Free 64 个、Paid 128 个，每个最多 5 KB。域名为 Free 或 Pro 时请求体上限 100 MB。 |
| [静态资源计费和限制](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | 每个文件最多 25 MiB。每版本 Free 最多 20,000 个文件、Paid 最多 100,000 个文件。准备脚本按 Paid 检查并输出数量和最大文件字节数。 |
| [D1 限制](https://developers.cloudflare.com/d1/platform/limits/) | 每库 Free 500 MB、Paid 10 GB，不能申请提高。每表最多 100 列。行、字符串或 BLOB 最多 2,000,000 字节。每条 SQL 最多 100,000 字节、100 个绑定参数。单次查询或整批最长 30 秒，结果最多 50 MB。每次调用最多查询 Free 1,000 次、Paid 10,000 次。 |

本地打包只检查可从文件或配置确定的限制。发布前将控制台中的密钥与配置变量合并计数，核对每项大小。用预发布实测冷启动、CPU、内存、子请求、查询、用量和视频分段读取。超过存储上限时停止，不能通过重试解决。

## 1. 账户、域名和版本

1. 负责人使用自己的 Cloudflare 账户，启用多因素认证并保管恢复码。在控制台核对账户归属、账单提醒和权限。先确认 D1、Workers、静态资源和 R2 的可用性与费用。需要付费或更改现有 DNS 时，由负责人决定。
2. 在 Cloudflare 添加自有域名。对照已有 DNS 清单，保留邮件、验证、DNSSEC 等记录。按控制台提供的流程完成域名验证。如需更换注册商处的名称服务器，先制定回退方案。等区域生效。给预发布和正式环境分别保留未被占用的子域名，检查证书和 HTTPS。不要接管正在使用的记录。
3. 使用 Node 24 和项目原有的锁定依赖。在**应用目录之外**单独新建发布工具目录，只在该目录本地安装 Wrangler。以下命令供已获授权的发布机使用。配置按 **4.50.0** 编写，较高文件数上限至少需要 **4.34.0**。不用全局安装，不改应用的包或锁文件。首次在仓库根目录打开 PowerShell，确认 `$release` 位于工作树之外。逐条执行，错误即停。

```powershell
$release = Join-Path $HOME 'AtlasReleaseTools'
New-Item -ItemType Directory -Path $release -ErrorAction Stop
Push-Location -LiteralPath $release -ErrorAction Stop
npm init --yes
npm install --save-dev --save-exact wrangler@4.50.0
Pop-Location
$wrangler = Join-Path $release 'node_modules\.bin\wrangler.cmd'
& $wrangler --version
& $wrangler login
& $wrangler whoami
```

下次打开终端只需重新定义 `$release` 和 `$wrangler`，确认版本和账户。负责人记录实际版本、日期和目标环境。下文均从仓库根目录调用这份工具，旧 Sites 的构建命令另有注明。

4. 给数据工具单独签发最小权限的 API 令牌。源 D1 只读，目标 D1 需要 **D1 Write** 并能读回结果。由密码管理器向专用进程注入 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。不要把值放在命令参数、仓库、Expo、录像、聊天或日志中。关闭请求正文、请求头和数据库参数的记录。完成后撤销临时令牌。
5. [Wrangler 配置](https://developers.cloudflare.com/workers/wrangler/configuration/)及[多环境配置](https://developers.cloudflare.com/workers/wrangler/environments/)（2026-12-25）。`main`、`compatibility_date`、`no_bundle`、`rules`、`assets`、`workers_dev`、`preview_urls`、`routes`、`triggers` 可以继承。`vars` 和 `r2_buckets` 不继承。各类绑定均按环境独立填写，包括 `d1_databases`、`send_email`。`migrations_dir` 放在相应的 `d1_databases` 条目内。生成器只保留所选环境，不能直接用模板部署。
6. [自定义域名](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)（2026-12-25）用 `{"pattern": host, "custom_domain": true}`。只填精确主机名，覆盖所有路径，不支持通配符。该账户必须拥有对应区域，主机名上不能已有 CNAME。遇到占用时选择空闲主机名，保留原记录。

## 2. 地址只改一处

编辑 [src/publicConfig.json](../src/publicConfig.json)。顶层 `web` 和 `cloud` 保留原值。仅把 `staging`、`production` 内的占位域名换成自己的地址。两套环境不能使用同一域名、数据库或桶。

- `web` 填完整 HTTPS 站点根，保留一级路径，例如自有域名下的 `/china-atlas`，末尾不加斜线。`cloud` 填服务的 HTTPS 来源，不带路径、端口、查询或斜线。同一环境可让网页和服务共用域名。不同域名时生成器为两者配置同一个 Worker。
- `allowedOrigins` 只加确实需要的 HTTPS 来源。生成器加入当前网页来源和旧 GitHub Pages 来源。服务器还读取 `ATLAS_ALLOWED_ORIGINS` 的逗号分隔列表。仅精确匹配，不接受通配符、路径或字符串 `null`。无 Origin 的原生请求正常。管理写操作仍须同源。旧客户端在用时不得移除旧来源。
- Web、Android 和 iPhone 构建均用 `EXPO_PUBLIC_ATLAS_HOST` 选择同一份设置。留空时不定义该变量，走 `sites`。新部署只用 `staging` 或 `production`。在 EAS 对应的构建环境设置相同的公开变量，原生构建不要设置 `EXPO_PUBLIC_PAGES_BASE` 或预览标志。清理历史的单接口地址覆盖。支持、隐私、删除账号、分享链接和内容安全策略从所选地址生成。旧 Sites 模式仍兼容原有接口覆盖。
- 若已在旧主机运行新版后台，仅在确认平台会清洗身份请求头的 ChatGPT Sites 上设置 `ATLAS_HOSTING=chatgpt-sites` 及 `ATLAS_OWNER_EMAIL`。仅此精确值启用站点所有者登录。Cloudflare 使用 `cloudflare`，即使错填前者也禁用该入口。两者均可使用 `ATLAS_ADMIN_KEY`。升级时退出旧后台，轮换旧后台访问密钥，清除旧的后台 Cookie。已登记的身份密钥保持不变。新后台登录签发绑定来源的随机签名会话，12 小时过期。轮换后台访问密钥可使会话失效。

## 3. 创建隔离的存储

先做预发布。正式操作使用第二组名称。每个命令前核对账户。不要使用真实旅客数据做预发布测试。

```powershell
& $wrangler d1 create china-atlas-staging
& $wrangler r2 bucket create china-atlas-staging-media
& $wrangler r2 bucket create china-atlas-staging-private-copies
& $wrangler d1 create china-atlas-production
& $wrangler r2 bucket create china-atlas-production-media
& $wrangler r2 bucket create china-atlas-production-private-copies
```

通过发布进程提供 `ATLAS_STAGING_D1_ID` 和 `ATLAS_PRODUCTION_D1_ID`，分别取控制台中对应的数据库 UUID。保持两个变量同时可见，便于识别误用同一库。模板只保留占位符。不要直接部署模板。生成的配置和构建文件位于已忽略的 `dist/cloudflare/<环境>/`，不要提交。

桶保持私有，不开启公共下载、目录索引或额外跨域访问。后台上传上限为 64 MiB。未声明长度的上传超过 8 MiB 后使用单一缓冲区，避免拼接时同时保留整份分块和整份副本。在预发布逐个测试大文件，检查峰值内存和并发影响。此限制与网页静态资源的单文件上限分开计算。Worker 使用 `BUCKET` 绑定。数据库中的 `media` 只保存索引、授权范围及署名，归档中**没有媒体文件本体**。预发布用获授权的测试图和视频测试上传、私有、公开、撤下和分段读取。

正式切换前暂停旧后台的上传和删除。在旧后台登录后，通过受保护的媒体清单和 `/media/<对象编号>` 读取原件。超过后台清单容量时先向旧托管方取得完整的授权对象清单。将原件存入仓库外的加密目录。逐个使用原始媒体编号作对象键，不带扩展名，不生成新编号。保留类型，禁止覆盖已有对象。示例里的变量须从受控清单取得。

```powershell
& $wrangler r2 object put "china-atlas-production-media/$objectId" --file "$privateFile" --content-type "$mime" --remote
& $wrangler r2 object get "china-atlas-production-media/$objectId" --file "$checkFile" --remote
(Get-FileHash -Algorithm SHA256 -LiteralPath $privateFile).Hash -eq (Get-FileHash -Algorithm SHA256 -LiteralPath $checkFile).Hash
```

按 [R2 对象命令](https://developers.cloudflare.com/r2/reference/wrangler-commands/)（2026-12-25），上传的 `--file`、`--content-type` 和 `--remote` 分别指定原件、类型和远端。下载到另一个文件做比对。每项均需返回 True，核对总数与归档的 `media` 行数一致。照片授权、署名、公开标签和私有可见性另行逐项抽查。不要把文件内容、名称、编号或访问凭据贴入报告。

## 4. 构建、迁移表和配置密钥

在发布机先导出预发布网页。关闭预览变量。检查每条命令退出码，非零即停止。仅 `measure` 不需要网页、真实域名或账户。它只在本机打包 Worker，报告未压缩字节和 gzip 级别 9 的字节数。64 MiB 门槛只检查前者，gzip 数字便于比较版本。正式第一脚本按导出实物另算，gzip 超过[首脚本门槛](../deploy/home-budget.mjs)就会停止准备。门槛为实测值加 2% 后取整，最多 420,000 字节。

```powershell
$target = 'staging'
$env:EXPO_PUBLIC_ATLAS_HOST = $target
$addresses = Get-Content -Raw -Encoding UTF8 src/publicConfig.json | ConvertFrom-Json
$env:EXPO_PUBLIC_PAGES_BASE = ([uri]$addresses.$target.web).AbsolutePath
node deploy/cloudflare.mjs measure staging
pnpm run export:pages
node deploy/cloudflare.mjs prepare staging
$cfg = "dist/cloudflare/$target/wrangler.json"
& $wrangler deploy --dry-run --config $cfg --env $target
& $wrangler d1 migrations list DB --remote --config $cfg --env $target
& $wrangler d1 migrations apply DB --remote --config $cfg --env $target
& $wrangler d1 migrations list DB --remote --config $cfg --env $target
```

[D1 迁移](https://developers.cloudflare.com/d1/reference/migrations/)与[命令](https://developers.cloudflare.com/d1/wrangler-commands/)（2026-12-25）允许把 `DB` 换成库名或绑定名。`list` 和 `apply` 默认操作本地库，必须传 `--remote --env <环境>`。查看 `d1_migrations` 记录。失败的那个迁移会回滚，之前成功的仍保留。修复后先重新列出记录，避免重复执行已完成的 SQL。

确认新库按文件名从 `0000_atlas.sql` 到 `0017_agency_requests.sql` 共 18 个迁移，包含 0008 账号、0011 用量、0012 个人备份、0013 通行证、0014 身份校验、0015 运营统计、0016 请求索引及汇总、0017 旅行社请求索引。核对原 24 张表、1 张校验表、4 张统计表，以及由触发器更新的单行派生表 `atlas_overview`。派生表不进入归档，恢复时自动重建。若未列出 0000 或不能识别 SQL，停止并核查记录。[D1 SQL 语句](https://developers.cloudflare.com/d1/sql-api/sql-statements/)（2026-12-25）列有 `PRAGMA table_info` 和 `PRAGMA foreign_key_check`。本工具用前者核对字段，用后者在恢复后检查外键。仍需用预发布验证实际表结构、行号排序与读回结果。

[静态资源路由](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)、[HTML 处理](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/)与[响应头](https://developers.cloudflare.com/workers/static-assets/headers/)（2026-12-25）。资源路径区分大小写。`html_handling` 保留默认 `auto-trailing-slash`，自动跳转为 307。`run_worker_first` 的规则列表最多 100 条。仅在 `--open` 时使用 `/*` 加若干例外，例如 `!/china-atlas/assets/*` 和 `!/china-atlas/_expo/static/js/web/*`。构建会检查这些目录的文件类型。带哈希的脚本、公开图片、视频和图标走静态资源，直接命中免费且不限次数。资源根目录的 `_headers` 为这些路径设置禁止类型嗅探、禁止嵌入、禁止发送来源和禁止索引的响应头。

页面、API、管理、私有媒体和 `/public/media` 仍先经过 Worker。`run_worker_first: true` 会让每个页面、脚本和图片都计入 Worker 请求，Free 用完当日额度后返回 429。因此仅在维护时全部走 Worker。**进入维护必须重新运行不带 `--open` 的 prepare 并重新部署**，只改开关无法收回静态资源例外。

首次准备默认 `ATLAS_MAINTENANCE=1`。先确认生成的配置只有本次目标、域名正确、`DB` 与 `BUCKET` 正确、`ASSETS` 使用对应网页目录，且允许列表包含旧站来源。没有 `--open` 时所有应用路由和资源应返回 503。先用维护模式建立 Worker，再配置密钥。

```powershell
& $wrangler deploy --config $cfg --env $target
& $wrangler secret put ATLAS_IDENTITY_SECRET --config $cfg --env $target
& $wrangler secret put ATLAS_ARCHIVE_KEY --config $cfg --env $target
& $wrangler secret put ATLAS_ADMIN_KEY --config $cfg --env $target
& $wrangler secret list --config $cfg --env $target
```

由负责人在交互提示中填写，不把值写进命令。预发布用专用随机密钥，从 0.9.0 迁移时，正式身份密钥填写负责人新生成并保存的值。只有旧服务已运行账号版本时才须填写核验过的原值。后台密钥另生成，使用 32 至 80 个随机字母和数字。按同一 `& $wrangler secret put` 命令逐项配置其他服务端值。普通非敏感开关可按环境写进模板对应的 `vars`，每次改动后重新准备。不要在密钥与 `vars` 中重复同名设置。

- 按[账号说明](r6-accounts.md)配置 Google、Apple 和邮件。Google 网页客户端登记新站和删除页的确切来源，保留旧站。核对 `ATLAS_GOOGLE_WEB_CLIENT_ID` 和 `ATLAS_GOOGLE_CLIENT_ID`、Android 签名、`ATLAS_APPLE_CLIENT_ID`。iPhone 继续保持原有登录选择。先验证发信域名、`ATLAS_MAIL_FROM`、`ATLAS_MAIL_PROVIDER` 和 `ATLAS_RESEND_API_KEY` 或 `ATLAS_EMAIL` 绑定，再开 `ATLAS_EMAIL_SIGN_IN=1`。使用 Cloudflare 发信时，先核对所选环境的 `send_email` 绑定选项和 DNS 影响。
- 按[额度和费用](s4-usage.md)迁移现有模型、限额、预算和单价，核对 `ATLAS_BUDGET_EMAIL`。配置 `DEEPSEEK_API_KEY` 前确认验证登录和预算保护已经有效。迁移不改变用户的助手同意状态。
- 发布前对齐提问开关和第三个标签。网页、Android 和 iPhone 构建都设公开变量 `EXPO_PUBLIC_ATLAS_HELPER`。未设时默认 `closed`（翻译），只接受 `closed` 或 `open`（小助手），空字符串也会使构建失败。它只决定初始标签，不能开放提问。服务端单独部署，客户端构建无法读取线上配置，须由负责人按以下顺序核对。
  1. 先配服务端。关闭提问时设 `ATLAS_DAILY_QUESTION_LIMIT=0`。开放时先确认预算、模型和登录方式，再将该限额和 `ATLAS_DAILY_REQUEST_LIMIT` 设为批准的正数。核对目标环境的 `/api/plan/status`、提问处理方和各平台可用的登录方式。
  2. 再按核对结果为三个客户端设置 `open` 或 `closed`，重新构建并发布。用全新和已有资料的设备检查首屏。开关改变时忽略旧开关下的记录。开关相同时沿用上次确认的标签。新的结果在下一次切换页面时生效，点击第三个标签始终打开眼前的内容。
  3. For both opening and closing, verify the service first, then publish matching web, Android and iPhone builds. The build cannot check the separately deployed server. Test a fresh visit and a returning visit in both languages.
- 按[通行证和订阅](r6-membership.md)核对 `ATLAS_PLAY_PACKAGE_NAME`、商品配置、`ATLAS_PLAY_SERVICE_ACCOUNT`、推送发件人、订阅与受众。变更推送地址时同步检查受众和重投。正式环境保持 `ATLAS_PLAY_ALLOW_TEST_PURCHASES=0`。网页和 iPhone 不增加购买入口。
- 复核中英文隐私披露、处理方、跨域复制说明、客服邮箱、举报、账号删除及照片授权。更新商店中的公开支持和删除链接。不要用真实购买或真实旅客账号做试删。

### 运营和恢复配置

按[运营手册](operations.md)为每个环境分别建立私有恢复桶，名称取对应环境的 `ARCHIVES` 绑定。关闭公共访问，不复用媒体桶。另设 `ATLAS_ARCHIVE_KEY`，由负责人保存在桶外。部署维护版本后先设置密钥和存储清理规则。未设月度费用上限、未核实模型输入上限或未完成恢复演练时禁止开放。正常服务模板包含每小时一次的调度，每个 UTC 日只完成一份。切换时停掉旧调度，不在导出临时表存在时做手工转移。

## 5. 预发布验收

```powershell
node deploy/cloudflare.mjs prepare staging --open
& $wrangler deploy --config $cfg --env staging
& $wrangler deployments list --config $cfg --env staging
```

1. 记录当前版本号以便回滚。核对网页根目录跳转、深链接、离线重开、Google 按钮仅发送来源、邮件登录、账号退出和删除、客服回复和举报。使用无 Origin 的原生测试客户端及旧 GitHub Pages 来源各试一次。陌生来源应被拒绝。
2. 打开服务来源下的 `/manage`。未登录只能看到密钥表单。用伪造的所有者头请求 `/manage/overview`、私有媒体和管理写入都不能取得权限。登录后在浏览器存储面板只核对 Cookie 属性，不能复制值。核对 Secure、HttpOnly 和 SameSite=Strict。
3. 用合成账号创建密钥和临时会话，保存团队路线、个人备份、留言和测试通行证。仅在隔离演练库临时换错身份密钥，确认后台告警、两种语言的暂停提示、注册和邮箱删除被拦截、原会话和私人密钥仍可读及删除。恢复演练密钥后确认同一登录回到原账号。带 `backup: true` 的 `/api/sync` 读操作返回 `catalogVersion: 1` 后可分享全部 41 个城市。缺失或不能识别时仍只支持原有 18 城。
4. 新开无缓存浏览器，核对目录跳转的 307 和路径大小写。用实际的脚本、图片和视频地址检查 `_headers` 四项响应头、视频分段和 Worker 请求量。确保静态文件命中时不会调用 Worker，页面、API、后台和受控媒体仍调用 Worker。切回维护模式，使用相同地址确认所有请求均为 503，检查是否有其他缓存规则或旧离线副本干扰。
5. 关闭预发布写入，重新运行不含 `--open` 的准备和部署。在受控进程内把 `ATLAS_IDENTITY_SECRET` 设为预发布值。使用下一节的导出命令，把来源从 `sites` 换成 `staging`。准备另一套空的演练库，在隔离进程将 `ATLAS_STAGING_D1_ID` 指向该库，应用同样的 18 个迁移，导入目标写 `staging`。验证中断重启、篡改拒绝、非空拒绝、密钥和会话读取。验收后恢复预发布变量。不要用正式库做演练。

## 6. 正式切换

### 核对来源结构和字段

0.9.0 归档头为 `china-atlas/0007/1`，对应下表前 10 张表，截止 `atlas_forecast_limit`。其中 `atlas_travelers` 只有 `digest`、`home`、`room`、`revision`、`code`、`invitation`、`expires` 七列。下表同时覆盖账号版本至 0013 的 24 张表。**业务允许的 BLOB 或非文本字节列为零。** 下表列出所有文本列，其余列均声明为 INTEGER，允许空值的字段可写 SQL NULL。服务端写入的字节摘要、随机标识和签名均先编码为文本。图片和视频原件在对象存储或本地文件中。备份表的 `CAST(payload AS BLOB)` 只为检查字节长度。

| 表 | TEXT 列 | 服务端写入 |
| --- | --- | --- |
| `inbox` | id, kind, details, email, route, submitted | 留言、联系信息、路线、时间文本 |
| `media` | id, city, author, title, kind, mime, created, public_tag | 媒体元数据和公开标签 |
| `translation_limit` | period | 周期和次数 |
| `atlas_travelers` | digest, home, room, code, invitation, store_ref | 凭据摘要、账号和房间标识、路线码、邀请摘要、商店引用及计数 |
| `atlas_limits` | bucket | 限额标识、周期和次数 |
| `atlas_feedback` | id, receipt_hash, category, message, reply | 回执摘要、留言、答复及时间 |
| `atlas_weather` | city, payload, modified | 城市、天气 JSON、缓存标记及时间 |
| `atlas_guides` | version, payload | 版本、攻略 JSON 和固定行号 |
| `atlas_rates` | source, payload | 来源、汇率 JSON 及时间 |
| `atlas_forecast_limit` | provider | 服务方、窗口和次数 |
| `atlas_sessions` | digest, home | 会话摘要、账号及到期时间 |
| `atlas_identities` | identity, home, provider | 身份摘要、账号和提供方 |
| `atlas_free_history` | identity | 身份摘要和次数 |
| `atlas_challenges` | digest, provider, link_home, identity, proof | 验证摘要、提供方、账号、尝试次数和期限 |
| `atlas_entitlements` | store, purchase_id, product_id, home, state | 商店、购买和商品标识、账号、状态及时间 |
| `atlas_question_holds` | id, home | 占用标识、账号、次数标记及时间 |
| `atlas_store_checks` | store, purchase_id, request_id | 商店、购买和请求标识及期限 |
| `atlas_translation_slots` | id, subject, feature | 标识、限额对象、功能及时间 |
| `atlas_spend_holds` | id, feature | 占用标识、功能、周期和预留金额 |
| `atlas_usage` | feature | 功能、周期和用量统计 |
| `atlas_budget_alerts` | month | 月份、阈值和期限 |
| `atlas_backup_state` | account, writer, receipt | 账号、写入方、回执、版本和开关 |
| `atlas_backup_items` | account, kind, item_id, payload | 账号、类别、记录标识、JSON、版本、时间和删除标记 |
| `atlas_play_passes` | purchase_id, settlement | 购买标识、结算状态及时间 |

上述表未启用 SQLite STRICT。单看存储类型，除 `atlas_guides.id`、`atlas_travelers.free_used`、`atlas_free_history.used`、`atlas_question_holds.free`、`atlas_backup_items.kind`、`atlas_backup_items.deleted`、`atlas_play_passes.settlement` 受主键或取值检查限制外，其余列即使声明为 TEXT 或 INTEGER 也可能混入 BLOB，仍须满足外键、长度等约束。文本列也可能含零字节。0014 新增的第 25 张表只接受固定整数行号和十六进制文本。0015 的每日汇总、事件摘要、诊断和耗时四表也仅写整数或文本。手工转移支持 0007、0013、0014 和 0015 归档，D1 目标先迁移到 0017。

导出保留异常字节以便诊断。导入在访问目标库前扫描全档，遇到 BLOB（含零长度 BLOB）、内嵌零字节或无效 UTF-8 文本就停止，只报告表名和列名，不输出内容。保管好原库和归档，在隔离副本中核查来源，经负责人确认后在隔离副本中处理并重新导出，原线上库保持只读。禁止直接丢弃、替换字符或编辑归档。

### 迁移工具和重试规则

- [D1 REST 查询](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/)和[导入导出说明](https://developers.cloudflare.com/d1/best-practices/import-export-data/)（2026-12-25）。使用 `POST /client/v4/accounts/{account_id}/d1/database/{id}/query`，正文含 `sql` 和字符串数组 `params`。也有批量形式。单次 API 请求须在 30 秒内结束。不能提交 `BEGIN`、`COMMIT` 或 `SAVEPOINT`。本工具以单条 SQL 为写入单位。`wrangler d1 export` 期间会阻塞该库的其他请求，还可能丢失大整数精度或生成无法重新导入的行。正式迁移使用下文的专用工具。
- 恢复进度用普通持久表 `atlas_restore_in_progress`。数据只用分批的普通 `INSERT`，不依赖临时表或二进制解码函数。数字以字符串绑定后在 SQL 中转换，`LIMIT` 也绑定字符串，空值直接使用 SQL `NULL`。官方资料未说明 D1 API 固定限速。
- 读取默认每页 32 行，先查长度，按 512 KiB 的本地目标分组，大行单独处理。长字段分块转成十六进制，避免两倍长度的字符串超过 D1 限制。导入按实际 JSON 请求字节和参数数分组，每批最多 90 个参数，超过分组目标的单行独立发送。按 UTF-8 或二进制实际字节检查字段。行大小另计记录头，数值按最多 8 字节保守估算，临界行可能提前停止。超限只报告表名、字节数和限制，不显示内容。
- 429、5xx、30 秒超时或响应中断后依次等待 250、500、1,000 毫秒，最多请求 4 次。该等待策略由本项目选择。中途不记录请求体或服务商原始错误。每批写入同时核对归档标记和行号上界。即使写入已完成而答复丢失，重发也不会重复追加。重试耗尽后保持单库停写，排查配额和网络，恢复后执行同一命令。如果最后删除进度标记时答复丢失，工具会重新查询标记。若此时仍断网，重跑可能提示目标非空。0007 与新库的行宽不同，不可直接比全行摘要。保持维护，优先在另一个已迁移的全新空库重跑原文件和原命令，完成全部核验。不能强制重写。其他 HTTP 客户端错误先修正权限或请求。

### 旧主机待确认事项

以下是发布前要向旧托管方核实的问题，尚未登录旧主机验证。拿不准时先在旧项目的隔离副本演练，原站维持原状。

- 已部署版本、实际表和列是否吻合？能否查看已生效的迁移清单、绑定名和数据库标识，并确认维护发布不会新建、替换或自动升级数据库？
- 能否仅替换服务入口，还是必须提交完整构建？构建命令、项目根目录、服务输出位置、静态文件优先级、受保护环境变量和回退到指定旧构建的方式分别是什么？
- 能否临时设置和撤销服务端 `ATLAS_EXPORT_KEY`？是否允许从发布机发起没有 Origin 的 HTTPS POST，并完整保留 Authorization、JSON 和较大分页响应？域名、登录拦截、重定向、超时和请求大小限制须实测。
- 如何暂停全部实例和后台写入、排空请求、核实只读绑定、保留旧制品并重新发布？能否完整读取私有媒体并校验对象清单？旧地址能否在切换后转交新服务？

### 执行顺序

1. 从应用仓库根目录重复第 4 节，将 `$target` 和命令中的 `staging` 换成 `production`。重新生成正式网页和维护版本。只在新 D1 应用 0000 至 0017，核对 29 张业务表都为空，汇总表 `atlas_overview` 已有一行零计数。确认新正式站的身份密钥已经保管，先不开放。保存旧站当前发布版本号、原始完整发布包、构建命令、原入口和绑定清单，验证回退途径，完成媒体核验。
2. 负责人在密码管理器生成本次迁移专用的 32 字节随机值（64 位小写十六进制），以 `ATLAS_EXPORT_KEY` 临时注入旧 Sites 的服务端和受控的本机迁移进程。不得复用旅客、后台、身份或恢复密钥。0.9.0 的导出和导入**只需这把临时密钥**来认证归档，导入进程另需新 D1 的访问权限。仅当来源已运行账号版本时，旧端保留其身份密钥，迁移进程另注入核验过的原值。不要把任何密钥编入构建、写进命令行或发到聊天。
3. 通知维护时间，暂停旧后台、推送和所有其他写入，等待请求结束。在本次发布副本的 `sites/china-atlas-cloud` 目录执行下列命令。生成的是独立维护入口，不会打包网页和正常业务路由。保留输出文件的 SHA-256 用于核对。

```powershell
node build.mjs ../../dist/invite ../../server/admin.html ../.. --export-only
Get-FileHash -Algorithm SHA256 -LiteralPath dist/server/index.js
```

**只允许替换入口时**，在原项目发布上述 `dist/server/index.js`，沿用指向原库的 `DB` 绑定。只读入口仅接受带导出凭据的 `POST /atlas-export`，只查询受限的表名、字段和分页数据。普通请求应返回 503。确认旧实例已经停写。不要发布本分支的正常 Worker，也不要在旧库执行迁移。

**只接受完整构建时**，在单独的空发布目录中还原刚保存的旧站完整项目，保持原项目标识、绑定和旧迁移清单（0.9.0 只有 0000 至 0007 及其原日志）。不要带入本分支的 `drizzle` 或任何 0008 以后的 SQL。把刚生成的独立入口复制为该目录根下的 `maintenance-entry.mjs`。只在这个临时副本中，将旧构建脚本 `build.mjs` 的内容替换成以下三行，使用原项目已核实的构建命令执行它。若旧主机使用其他构建入口，先确认能指定这个脚本。

```js
import {mkdirSync,copyFileSync} from 'node:fs';
mkdirSync('dist/server',{recursive:true});
copyFileSync('maintenance-entry.mjs','dist/server/index.js');
```

发布**这个临时完整项目的构建结果**到旧项目。服务文件必须只有与本地校验值相同的 `dist/server/index.js`，不能同时运行旧写入路由、发布目录中的源文件或迁移任务。若平台要求附带静态资源，维持已核实的旧资源访问策略，确认请求不能绕过维护入口。无法确保原绑定不变、无自动迁移、无业务写入或可回退时，保持旧站原版本，向托管方申请只读导出途径。

**恢复旧构建**（仅限新库尚未开放写入）：撤下临时发布，按保存的版本号重新激活旧发布。若平台没有该功能，从未改动的旧站完整发布包按原命令重建，恢复原 `build.mjs`、原 `dist/server/index.js`、原网页、原设置及原绑定，核对版本和制品校验值后发布回原项目。撤销临时导出凭据，确认导出入口关闭、旧库结构不变，再用测试私人密钥核对原房间和路线版本。不要在当前新代码上简单去掉 `--export-only` 来恢复 0.9.0。

4. 回到仓库根目录。负责人指定仓库外、非同步、仅自己可访问的加密目录和全新文件名。文件是带校验的明文，签名不提供加密。禁止写到工作树、工单、终端或共享盘。Windows 另行核对目录 ACL。设置示例中的 `$archive` 为实际绝对路径。不要把数据管道接到终端。

```powershell
$archive = 'D:\AtlasPrivate\cutover-01.atlas-data'
node deploy/transfer-data.mjs export sites $archive
node deploy/transfer-data.mjs import production $archive
```

逐条确认退出码为 0。导出仅新建文件。网络重试耗尽时工具清理本次新建的未完成文件，同名命令从头导出。强行终止或磁盘错误若留下残件，安全保管并另取新文件名。已有文件不会被覆盖。命令成功时只显示表名、行数和 SHA-256。归档保留行号、文本、空值、64 位整数和关联顺序。

- 0007 使用一次性导出密钥，随机挑战与全档 HMAC-SHA-256 分别使用独立的用途标记。导出后即可撤销旧端的临时访问权限，本机必须保留同一临时密钥直到导入、重试和验收全部结束。密钥丢失时不能用生产身份密钥代替，须重新只读导出。
- 导入先全档验签，核对结构及每表校验值，然后写新空库。0007 的数据按原列写入已迁移的目标。重读并核对原 10 张表的行数、行号及原列校验值，逐行确认新增的 `free_used`、`question_day`、`answered_today` 均为 0，`store_ref` 为 NULL，新增 19 张表均为空。此时 `atlas_identity_guard` 应为空。两次输出逐表比较一致，外键检查通过后才能启动新服务。
- 账号版本的归档继续用原身份密钥验签。0014、0015 如已登记，须确认 `atlas_identity_guard` 有一行且与原件匹配。已有身份却未登记时，遵循[账号版本原件核验流程](#仅已运行账号版本时核验原件)。
- 导入中断可用原命令、原文件、相同凭据和原目标库重试。只有进度标记和已写前缀全部匹配才会续传。成功后标记消失，重复导入非空库会停止。遇到不同标记、前缀、列、默认值、密钥或非空库错误，保持维护，换全新空库排查。不能删行、清标记或强制覆盖。

5. 核对正式 Worker 使用负责人保存的正式身份密钥，检查所有绑定和已批准的配置，记录部署版本。确认旧站仍停写。在受控访问窗口执行下列命令。服务一旦接受新写入，按第 7 节处理回退。

```powershell
node deploy/cloudflare.mjs prepare production --open
& $wrangler deploy --config dist/cloudflare/production/wrangler.json --env production
& $wrangler deployments list --config dist/cloudflare/production/wrangler.json --env production
```

6. 从 0.9.0 迁移后先受控访问后台，确认首次自动登记成功、校验表为一行，无需人工确认。用原测试私人密钥打开团队路线，对照成员、房间和版本。再在原账号内绑定邮箱并重新登录，核实仍是同一行程。检查客服回执、媒体和后台。若从账号版本迁移，再验证原有效会话、个人备份和通行证。切换推送并检查积压。在本次发布副本的 `sites/china-atlas-cloud` 目录生成旧地址转交入口。按第 3 步已验证的入口发布或临时完整构建方式发布这份新输出。它只将公开接口转交给正式 Worker，丢弃 Cookie、管理头和身份头，不写旧库。监测共用网络限额可能引起的 429。

```powershell
node build.mjs ../../dist/invite ../../server/admin.html ../.. --relay
```

7. 验证旧客户端访问同一条新库记录。确认旧端已撤销临时凭据。验收完成后清除本机临时凭据和不再需要的迁移归档。若批准限期保留归档，须将验签用的导出密钥分开保管至同一期限，不再用于线上访问。仅将正式网页构建产生的 `dist/legacy-pages/production` 作为旧 GitHub Pages 的站点根发布，保留原仓库路径。不要把这个目录发布到新站。旧站支持、隐私、删除页转到相应新页面。老离线页面需联网刷新，旧离线 Worker 更新后注销，浏览器行程不删除。
8. 在同一浏览器从旧站选择“复制我的行程”，在新标签页选择“在这里保存行程”。必须允许打开标签页，两个站点不能设置隔离该窗口的 COOP 策略。也可直接进入新站。只复制当前浏览器的已保存行程及其预订、备注、支出、清单和地区选择。旧数据保留，冲突时保留新站版本，再次执行不会重复添加。因疑似证件号或支付号码而未备份的行程仍可在本人确认后复制到新站的本机存储，云端备份仍按原规则检查。损坏或含密钥的记录需先在原站处理。账号、密钥、同意记录、其他账号的本机存档和设置不通过窗口传输。网页在新站重新登录。升级后的原生应用仅在正式配置下复用原服务的安全存储凭据，成功读取后才变更记录中的地址。

## 7. 回滚与留存

- 开放正式写入前失败，维持新端 503，按第 6 节“恢复旧构建”处理。旧端从始至终沿用原数据库，不对旧库执行导入、回滚迁移或覆盖。确认只开放一套写服务。
- 正式写入后先关闭新端写入和推送，暂停旧转交入口。确认已记录最新 D1 恢复点及 R2 对象清单。优先回到支持 0014 身份检查、0015 统计和加密删除日志且仍能读取 **同一新库** 的已验证 Worker 版本。按 [Workers 回滚](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)（2026-12-25），只能选择最近 100 个版本之一。负责人把确认过的版本 ID 存入 `$versionId` 后运行 `& $wrangler rollback $versionId --config dist/cloudflare/production/wrangler.json --env production`。若所绑定的桶已不存在，回滚会被拒绝。确认该版本的绑定、维护开关、静态资源、密钥和数据结构兼容。版本回滚不会替你回滚数据库、对象或 DNS。若上一个版本仅是维护版本，先保持维护并修复再发布。
- [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)（2026-12-25）自动开启，不另收费，Free 保留 7 天、Paid 保留 30 天。**恢复会原地覆盖当前数据库**。执行前停止写入、验证最新独立归档，核对恢复点后的变更与删除记录，取得负责人明确批准。Worker 回滚不改变 D1 和 R2。
- 确需换库时，在冻结写入的情况下执行 `node deploy/transfer-data.mjs export production $archive`，使用新文件名、同一密钥和新建空库重复恢复与验收。禁止把旧快照盖到已有新写入的数据库上。需要回到 Sites 时先由平台确认支持恢复到新建空库及迁回对象。做不到就保持单库维护。不得让旧版网页写入分叉的库。
- 恢复前检查两个网页地址、登录、测试路线、用户删除、支付通知、媒体范围和预算限制。保留旧域名与受控兼容入口，按批准的保留期清除迁移副本，恢复历史备份时重放后续删除，避免使已删除的账号重新出现。

## 8. 操作员检查与后续复用

在默认配置下，由操作员对新导出的 `dist/github-pages` 执行 `pnpm run check:browser` 和 `pnpm run test:smooth`。已有同版导出时可直接运行 `node node_modules/tsx/dist/cli.mjs tests/hosting-browser.mjs`，另跑备份套件和截图审核。两种语言分别在旧站有行程、新站已有同名编号的情况下验证，检查两个来源隔离、明确同意、重复复制、链接中无行程或密钥、第一脚本大小及控件尺寸。实际浏览器、远端迁移、域名、部署和回滚均须另行验收。

未在本机实测 Wrangler、账号开通、密钥交互、域名、D1 REST、R2、邮件或回滚。创建资源、登录、密钥管理、远端对象下载、邮件绑定的具体选项和部署命令须结合所记录版本的 `--help` 和预发布结果复查。保留每次验收日期、版本、退出码、计数和校验值，记录中不得带凭据、请求正文或数据行。

[数据模块](../deploy/atlas-data.mjs)导出 `exportAtlas` 和 `importAtlas`。[文件适配器](../deploy/transfer-data.mjs)提供 `exportFile`、`importFile`、`cloudQuery`。模块导入不会自动执行命令。导出传入 `sourceFromQuery(query)` 或 `remoteSource` 及逐行异步写入函数。导入传入查询函数和能从头重读的异步行迭代器工厂。0007 的两次调用都传 `exportKey`，账号版本传 `identitySecret`。`sqliteQuery` 可在验签后为完全空白的 SQLite 目标创建最新结构，D1 使用第 4 节的远端迁移。正式导出须冻结写入，夜间副本使用一致快照。普通分页读取本身不能隔离并发写入。

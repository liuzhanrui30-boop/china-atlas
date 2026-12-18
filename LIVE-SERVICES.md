# China Atlas 服务验收与运营入口

**0.3.0 公开体验版** · 2026 年 12 月 18 日。免费公开网页由 [GitHub Pages](https://liuzhanrui30-boop.github.io/china-atlas/) 提供。账号、行程、客服、天气和助手经 [云端服务](https://china-atlas-trip.liuzhanrui30.chatgpt.site) 运行。云端根路径继续保留邀请限制。游客从公开网页进入。运营人员使用独立的 [管理后台](https://china-atlas-trip.liuzhanrui30.chatgpt.site/manage)。

## 现场使用

| 游客想做的事 | 从哪里进入 | 当前边界 |
| --- | --- | --- |
| 看地图、选路线 | [发现页](https://liuzhanrui30-boop.github.io/china-atlas/) → Fit route / Regions → Compare routes | 34 个地区、136 张目的地卡。18 个城市的 126 个景点可自动排程。其余地区按天保存意向 |
| 比较两条路线 | [路线](https://liuzhanrui30-boop.github.io/china-atlas/routes/) → 选择 A、B → 设置日期、人数、预算 | 对比天数、转场、长途、预约和游览量。条形长度只在同一行内比较。预算按人数估算，额外费用留在本机 |
| 带着计划出发 | [行程](https://liuzhanrui30-boop.github.io/china-atlas/trips/) → Prepare / Today 或右上角下载 | 每天可换点、记笔记、查中文地址。导出全天日历和打印版。地图、车次、酒店库存与票务须到外部服务复核 |
| 查天气 | Today → 主动查询，按城市和可用的白天时段显示 | [MET Norway](https://api.met.no/doc/TermsOfService) 的市中心预报经汇总，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。显示时段内累计降水毫米数。达到 1 毫米且预报新鲜时检查可用的室内方案，由游客确认后另存，原行程保留 |
| 临场交流 | [工具箱](https://liuzhanrui30-boop.github.io/china-atlas/toolkit/) → Translation → 常用语或自由输入 | 界面中英双语，16 个外语与中文语对各 18 条双向离线短语，另有英语短语手册。大字出示后可切到中文回复。自由文本确认后发送 DeepSeek。语音朗读依赖设备 |
| 无网找路 | Toolkit → Offline access → 下载照片，可暂停、继续和删除 | 浏览器首次成功安装缓存后可打开基础地图、行程、工具与帮助。照片包约 46 MB，不含视频。系统可能清理缓存。重要信息另存纸质或离线副本 |
| 提问或修改行程 | [助手](https://liuzhanrui30-boop.github.io/china-atlas/assistant/) → 输入 → 确认在线发送或选本地模式 | 在线助手需要账号。模型基于项目资料和行程校验器，无法保证当日开门、列车或票价。只有主动保存才新增行程 |
| 纠错、求助、删除反馈 | [帮助中心](https://liuzhanrui30-boop.github.io/china-atlas/support/zh/) → 私密留言 | 回执由游客自己保存，凭回执查看回复或删除。30 天后不可读取，后续访问分批清理。未配置客服邮箱，不自动发信或承诺回复时限 |

## 账号和旅伴

1. 从右上角账号按钮创建账号。将私人密钥存入密码管理器。网页可选择在当前标签页暂存，原生端可选设备安全存储。服务端保留账号密钥摘要。密钥丢失无法找回。
2. 从行程选项进入 Transfer itinerary 和 Team sync。先发布自己的路线，再把一次性邀请给旅伴。邀请 24 小时或使用一次后失效，重新创建会撤销旧邀请。不要分享登录密钥。
3. 每人只拥有一条线上路线，旅伴可手动替换这条共享路线。导入会在设备新建副本。基于旧版本的写入返回 409，需要刷新核对后再操作。退出或被移除后回到自己的团队。
4. 发布包含日期、地点、偏好和必去项。酒店地址、手写笔记、额外开支、聊天、清单和勾选进度留在设备。已被他人另存的副本无法收回。
5. 账号设置里可退出、备份密钥或删除账号与自己持有的路线。删除账号不清除设备旅行数据。清除设备资料也不删除云账号。两项都需要时先处理云端。

## 管理实拍素材

1. 打开 [管理后台](https://china-atlas-trip.liuzhanrui30.chatgpt.site/manage)，使用站点所有者账号登录。选择已获许可的 JPEG、PNG 或 MP4，单个文件上限 64 MB。请自行清除位置等不宜公开的元数据。
2. 录入城市、标题和摄影者署名，勾选授权，先上传到邀请相册。受邀者可见。已上传的旧文件不会自动在公开版出现。
3. 在预览下选择景点，再点“公开到景点与旅行相册”并确认。公开版在该景点的 Photos & videos 和旅行相册读取。取消公开后保留邀请版，删除文件则同时撤下。已下载副本无法收回。
4. 公开素材使用 /public/media，团队登录与行程数据独立。媒体标签由 server/mediaTags.json 维护，部分地区卡和城市景点共用同一标签。

[实景来源和许可](MEDIA-CREDITS.md) · [景点定位及游览提示](src/visitRoutes.json)

更多来源见 [逐张署名](PHOTO-SOURCES.md)。地区卡允许共用忠实对应的视图。无合适照片时用插画。独立邀请入口的媒体和留言仅供受邀者与所有者，公开素材另行选定。

## 处理客服和修改攻略

- 在管理后台查看账号数、已发布路线、待处理留言和当日模型调用总量。账号数不等于活跃用户。回复前不要索要证件、密钥、银行卡号、健康信息或酒店订单。
- 先打开官方来源，核对地点和适用日期，再在攻略编辑器改动有证据的字段。记录更新日期，发版后从 Toolkit → Prepare 检查更新。多人同时修改会提示重新读取。误改可恢复为随包基准。参阅 [本批核查记录](VENUE-REVIEW.md)。
- 校对英文和中文显示。表单意愿分类只用于收集需求。服务不收款，不曾以游客身份订房、购票或联系第三方商家。

## 云端配置与限流

云端使用 Worker、D1 和媒体对象存储，增量表定义在 [drizzle](sites/china-atlas-cloud/drizzle/)。[环境变量示例](.env.example) 仅有空位和非敏感默认值。生产密钥只进入服务端的加密配置。不要将密钥写入源码、构建命令、浏览器变量、前端日志或截图。

- `DEEPSEEK_API_KEY` 和 `ATLAS_PLANNER_MODEL` 由服务端读取。默认 `deepseek-flash`，按 [DeepSeek 模型说明](https://api-docs.deepseek.com/quick_start/pricing) 核对模型与实际账单。在线请求采用 POST，经用户确认后才转发近期消息、问题和行程草案。翻译只需所选文字与语种。账号密钥不发送给模型。
- 默认按 UTC 日计数。账号助手限 20 次模型调用，单轮最多 5 次。在线翻译按来源每日最多 8 次，站点默认 50 次。两者合用全站默认 100 次模型调用的上限。达到限制后使用本地功能。调用次数不等于对话次数。增量发布前先估算成本并安排故障处理。
- `EXPO_PUBLIC_SYNC_URL`、`EXPO_PUBLIC_PLANNER_URL`、`EXPO_PUBLIC_MEDIA_URL`、`EXPO_PUBLIC_CONTENT_URL`、`EXPO_PUBLIC_TRANSLATE_URL`、`EXPO_PUBLIC_WEATHER_URL` 只放公开 HTTPS 地址。更换域名时同步更新 [默认地址](src/publicConfig.json)、Worker 来源白名单、媒体和客服页链接、天气联系地址，以及实际隐私披露。
- `ATLAS_OPERATOR_NAME` 和 `EXPO_PUBLIC_SUPPORT_EMAIL` 留空至可公开并有人值守。配置后重新生成支持页、隐私页和网页。检查英文版与中文版全部入口。另见 [隐私页](https://liuzhanrui30-boop.github.io/china-atlas/privacy/zh/)。
- 可用 Node 24、pnpm 在本地复现，见 [运行与测试](README.md)。独立 Node 服务和邀请模式仅用于开发、兼容性验证，不能直接代替托管端。保持管理端口只在本机监听。

## 验收与范围

自动化检查覆盖 109 项单元及集成用例，另有 4 种宽度的浏览器流程。实测云端返回了 18 城各 9 个白天预报，翻译测试返回中文，助手生成两人四日成都含熊猫基地的草案。临时账号完成发布、加入、冲突保护、撤销和删除，删除后读取为 401。私密留言完成创建、读取和删除。管理端回复、编辑及还原采用隔离数据库验证，未改动线上游客内容。

公开网页的离线缓存只覆盖本产品的静态文件。图片临时出现服务器错误时，已被 Service Worker 控制的页面最多自动重试一次。服务指定等待时长时不立即重试。替代插画不会写入实景缓存。账号、支付和其他接口请求不在重试范围。

未完成真实 iPhone 安装、弱网跨境样本、独立安全审查、容量承诺、实地护照购票验证、付费试验和 App Store 提交。详见 [商业上线审查](LAUNCH-AUDIT.md)。

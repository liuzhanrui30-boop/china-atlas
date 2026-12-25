# R9 bilingual copy report

Compared with `f197200` on `codex/round-1.0`. The [name list](copy-names.md) applies to the app, public pages, store listing, future features and captions.

## R9u reviewer corrections

Compared with `418e129`. The four requests affect 17 source strings. The table shows the changed sentences only. The original R9 inventory and comparisons below it describe the earlier review.

The deletion notice still uses 登录记录 in Chinese. The service limits cover daily AI usage and cost by feature and exclude account details, messages and photos. The offline-plan edit applies to the Chinese translation of “Pick your cities and dates. Get a day-by-day plan you can take offline.”

Across 489 sources, 415 strings or fragments contained at least one of the five Chinese terms before R9u. The revised offline-plan translation adds one occurrence of 行程 as an ordinary noun, bringing the count to 416. Fourteen references to destinations or settings now use Chinese quotation marks. Titles, buttons and ordinary uses stay unquoted. See the [quotation rule](copy-names.md).

| Source | Before | After |
| --- | --- | --- |
| `deploy/store-pages.mjs` | Once you confirm, we delete your sign-in history, active sign-ins, team membership, invitations, usage and membership records, personal backups and the route you own from the live service. | Once you confirm, we delete your sign-in records, active sign-ins, team membership, invitations, usage and membership records, personal backups and the route you own from the live service. |
| `deploy/store-pages.mjs` | We keep daily totals of text units processed and their cost by feature without account details, messages or photos. | We keep daily totals of AI usage and cost by feature without account details, messages or photos. |
| `deploy/store-pages.mjs` | 我们按日期和功能汇总并保留处理的文字单元数和费用，不含账号信息、消息或照片。 | 我们按功能保留 AI 用量和费用的每日合计，不含账号信息、消息或照片。 |
| `deploy/store-pages.mjs` | 在行程的离线选项中可保存双语每日路线卡。网页版还可在工具检查离线文件、提前下载照片。 | 在“行程”的离线选项中可保存双语每日路线卡。网页版还可在“工具”中检查离线文件、提前下载照片。 |
| `deploy/store-pages.mjs` | 打开工具 → 车站与机场，用机场代码、拼音或中文搜索。 | 打开“工具” → 车站与机场，用机场代码、拼音或中文搜索。 |
| `deploy/store-pages.mjs` | 诊断默认关闭，与小助手、翻译和行程备份分别授权。 | “诊断”默认关闭，与小助手、翻译和行程备份分别授权。 |
| `deploy/store-pages.mjs` | 开启诊断后，我们统计活跃安装和新建行程次数。 | 开启“诊断”后，我们统计活跃安装和新建行程次数。 |
| `src/Backup.tsx` | 可在行程或备份设置中查看标有“来自另一台设备”的副本。 | 可在“行程”或备份设置中查看标有“来自另一台设备”的副本。 |
| `src/OfflineGuide.tsx` | 个人行程请另存到行程页。 | 个人行程请另存到“行程”页。 |
| `src/RegionalItinerary.tsx` | 将路线保存到行程后，可以添加酒店地址并离线出示给司机。 | 将路线保存到“行程”后，可以添加酒店地址并离线出示给司机。 |
| `src/RegionalJourney.tsx` | 已保存到行程，可离线查看。 | 已保存到“行程”，可离线查看。 |
| `src/RegionalJourney.tsx` | 路线草稿已更新，请在行程页保存。 | 路线草稿已更新，请在“行程”页保存。 |
| `src/RegionalJourney.tsx` | 已从行程移除。 | 已从“行程”移除。 |
| `src/Rescue.tsx` | 可在行程里点“替换”找备选景点。 | 可在“行程”里点“替换”找备选景点。 |
| `src/diagnostics.ts` | 可在设置中开启诊断。 | 可在设置中开启“诊断”。 |
| `src/AssistantTools.tsx` | 请在行程中填写订单上的中文地址。 | 请在“行程”中填写订单上的中文地址。 |
| `src/zh.json` | 选好城市和日期，即可离线查看每日安排。 | 选好城市和日期，生成每日行程，离线也能看。 |

The existing diagnostics hint expectations in `tests/operations.test.mjs`, `tests/operations-browser.mjs` and `tests/helper-browser-fixture.mjs` now match 可在设置中开启“诊断”。 The new checks in `tests/copy.test.mjs` and `tests/play-safety.test.mjs` cover the translated prompt, navigation references, unquoted labels and the deletion, privacy and support pages.

R9u verification passed with exit code 0 for the type check, all 1,096 unit tests (none skipped), syntax checks on six modified JavaScript files and `git diff --check`. The Chinese dictionary retains 2,459 keys and changed from 69,527 to 69,534 bytes gzip. No Pages export or browser suite ran as part of these corrections.

## Inventory

The initial source scan read **61,784 literal occurrences and fragments** (37,826 distinct values) in 487 sources. The final scan read 61,868 (37,820 distinct) in 489 sources. These are source counts. They include repeated labels, lookup keys, data and internal values. They cannot establish how many separate strings a traveller sees.

The tables record **364 wording changes** across 56 source files, with 137 English and 227 Chinese or bilingual results. There are 356 distinct before-and-after pairs and 39 additional display patterns. An identical pair repeated within a file counts once. An English fallback replaced in Chinese counts as one Chinese change. The two states of a single disclosure share a row. Runtime examples are separate from the wording count.

| Source group | Files before | Literals before | Files after | Literals after |
| --- | --- | --- | --- | --- |
| App, travel data, sharing, notifications and accessibility | 419 | 50,162 | 421 | 50,232 |
| Public pages and export templates | 9 | 884 | 9 | 884 |
| Store listings | 1 | 24 | 1 | 24 |
| Native integration | 2 | 75 | 2 | 75 |
| Service and worker | 52 | 2,911 | 52 | 2,911 |
| Admin page | 1 | 597 | 1 | 597 |
| Mail | 1 | 40 | 1 | 40 |
| Venue dictionary | 1 | 2,188 | 1 | 2,188 |
| Main bilingual dictionary | 1 | 4,903 | 1 | 4,917 |

Source extraction uses `tests/copy-source.mjs`. It covers application code and JSON, travel data, accessibility and loading labels, links, calendar text, notifications, native integration, public and shared pages, deletion, support, privacy, terms, admin, service replies, mail and both store listings. The test checks the shipped text sources and embedded scripts, including strings built from fragments. The comparison uses source order, dictionary lookup keys and a separate review of composed messages. Braces mark runtime values. An English phrase beside a dictionary path identifies the lookup key.

The wording review used the source inventory, searches and focused reading. A complete human read of rendered pages in both languages is still due. The scan cannot inspect future service responses, customer content, text in photographs, live store price strings or operating-system translations.

## Safety, prices, visas, emergencies and purchases

The following tables include account and privacy warnings, booking checks and destructive actions as well as purchase and price copy. Each change appears in one section. The date table below includes membership, ticket checks and venue notices. No visa rule, emergency number, place name, ticket name, opening time, store price, entitlement, renewal rule or refund policy was changed. The two offline-help examples mention visas and health. The emergency instructions themselves are unchanged.

### Membership and purchases (10)

| Source | Before | After |
| --- | --- | --- |
| `deploy/store-pages.mjs` | Connect to the internet, use a verified sign-in and approve sharing your recent messages and the trip you ask about. Each verified account has five free questions in total. If a daily limit is reached, try again after midnight UTC. | Go online, sign in with a verified account and agree to share recent messages and the trip you ask about. Each verified account gets five free questions in total. If you reach a daily limit, try again after midnight UTC. |
| `deploy/store-pages.mjs` | 请联网并验证登录身份，然后确认可以发送近期消息和你询问的行程。每个已验证账号共有五次免费提问。如达到每日上限，请在 UTC 零点后重试。 | 请联网，用已验证的账号登录，并同意发送近期消息和你询问的行程。每个已验证账号共可免费提问五次。若达到当日上限，请在 UTC 零点后重试。 |
| `deploy/store-pages.mjs` | Once confirmed, the active database removes your sign-in records, sessions, team membership, invitations, account usage, membership records, personal backups and the route you own. Your companions lose access to that route. | Once you confirm, we delete your sign-in history, active sign-ins, team membership, invitations, usage and membership records, personal backups and the route you own from the live service. Your companions lose access to that route. |
| `deploy/store-pages.mjs` | 确认成功后，活动数据库会删除登录记录、会话、团队成员关系、邀请、账号使用记录、会员记录、个人备份及你拥有的云路线。旅伴将无法继续访问这条路线。 | 确认后，在线服务会删除登录记录、当前登录信息、团队成员关系、邀请、账号使用记录、会员记录、个人备份和你创建的云端路线。旅伴将无法再查看这条路线。 |
| `deploy/store-pages.mjs` | 为防止重复使用，保留不关联账号的通行证购买凭证哈希值、日期、时长和结算状态。他人的路线和副本、导出文件及本机行程会保留，包括预订、备注和未同步的更改。请在账户和设置 → 隐私与素材来源中清除本机记录。客服留言与举报单独保存，30 天后到期。私有恢复副本在 30 天内到期，恢复时会再次执行删除请求。基础设施日志按服务商的期限保留。 | 为防止重复使用，保留不关联账号的通行证购买凭证哈希值、日期、时长和结算状态。他人的路线和副本、导出文件及本机行程会保留，包括预订、备注和未同步的更改。请在账号与设置 → 隐私与素材来源中清除本机记录。客服留言与举报单独保存，30 天后到期。私有恢复副本在 30 天内到期，恢复时会再次执行删除请求。基础设施日志按服务商的期限保留。 |
| `deploy/store-pages.mjs` | We store a hash of your optional account key, team membership, invitation status and the latest route you explicitly publish. It includes dates, places, party size, preferences and a budget tier. City trips include planned first-stop times only if you select that option. Team members can compare shared plans. This comparison takes place on the receiving device. Members can read and replace this route and save copies. An invite expires in 24 hours or after one use. Account records remain until deletion. Delete your account in Account settings to remove your credentials, personal backups, team membership and owned route from the active database. Routes owned by others remain. Signing out removes a remembered key from this app. Keep a private backup as keys cannot be recovered. | We store a hash of your optional sign-in key, team membership, invitation status and the latest route you explicitly publish. It includes dates, places, party size, preferences and a budget tier. City trips include planned first-stop times only if you select that option. Team members can compare shared plans. This comparison takes place on the receiving device. Members can read and replace this route and save copies. An invite expires in 24 hours or after one use. Account records remain until deletion. Delete your account in Account settings to remove your credentials, personal backups, team membership and owned route from the active database. Routes owned by others remain. Signing out removes a remembered key from this app. Keep a private backup as keys cannot be recovered. |
| `src/Membership.tsx` | Checking options… | Loading plans… |
| `src/Membership.tsx` | 正在查看可选方案… | 正在加载方案… |
| `src/Membership.tsx` | Membership is coming soon. No payment is needed. | Membership isn’t available yet. No payment is needed. |
| `src/Membership.tsx` | 会员服务即将开放，暂不收款。 | 会员服务暂未开放，无需付款。 |

### Money and estimates (33)

| Source | Before | After |
| --- | --- | --- |
| `deploy/help.js` | 请检查字数，移除账号密钥和支付信息。 | 请检查字数，移除登录密钥和支付信息。 |
| `deploy/store-pages.mjs` | 先联网打开应用。离线可查本机路线、预订、支出、车站、机场、中文目的地卡和内置短语。在行程的离线选项中可保存双语每日路线卡。网页版还可在工具箱检查离线文件、提前下载照片。建议导出一份行程，以防浏览器清理缓存。 | 先联网打开应用。离线可查本机路线、预订、支出、车站、机场、中文目的地卡和内置短语。在行程的离线选项中可保存双语每日路线卡。网页版还可在工具检查离线文件、提前下载照片。建议导出一份行程，以防浏览器清理缓存。 |
| `deploy/store-pages.mjs` | 5 至 1500 字，请勿填写姓名、证件号、住址、支付信息或私人密钥。 | 5 至 1,500 字，请勿填写姓名、证件号、住址、支付信息或登录密钥。 |
| `deploy/store-pages.mjs` | Saved plans, hotel addresses, notes, favorites and checklists are stored locally. Currency preferences, custom rates, expenses, cost splits and reservation notes are stored locally. Updating rates requests a common public table without sending the currency pair, amounts or itinerary. Conversions are calculated from free European Central Bank reference rates or an override you enter. Expense records and reservation notes are excluded from route links, team sync, AI requests, calendars and itinerary downloads. Use Account and settings → Privacy and credits → Clear travel data to erase local travel records. Your browser may separately cache pages and public photos for offline access. Clear site storage to remove those files. A day card contains the date, places, suggested times and any public entrance you choose. Preparation calendars can reveal which tasks remain. Calendar and photo apps may sync exported files to other devices. Keep these exports, invite links and copied codes private. We cannot recall copies saved by others. | This device stores trips, hotel addresses, notes, favorites, checklists, currency settings, custom rates, expenses, splits and reservation notes. Updating rates requests a common public table without sending the currency pair, amounts or itinerary. Conversions are calculated from free European Central Bank reference rates or an override you enter. Expense records and reservation notes are excluded from route links, team sync, Helper requests, calendars and itinerary downloads. Use Account and settings → Privacy and credits → Clear travel data to erase local travel records. Your browser may separately cache pages and public photos for offline access. Clear site storage to remove those files. A day card contains the date, places, suggested times and any public entrance you choose. Preparation calendars can reveal which tasks remain. Calendar and photo apps may sync exported files to other devices. Keep these exports, invite links and copied codes private. We cannot recall copies saved by others. |
| `deploy/store-pages.mjs` | 计划、酒店地址、笔记、收藏、清单、货币偏好、自定汇率、支出、分摊和预订记录保存在本机。更新汇率时统一请求公开的参考表，不发送币种、金额或行程。换算基于欧洲央行免费公布的参考数据或手填汇率。支出、分摊和预订记录不随路线链接、团队同步、AI 请求、日历或行程文档传出。进入账户和设置 → 隐私与素材来源 → 清除旅行数据即可移除本机旅行记录。浏览器会另行缓存网页和公开图片，可清除网站存储来移除文件。每日路线卡含日期、地点、建议时间与自行选定的公共入口。行前日历可能显示哪些事项还未完成。日历或照片应用可能将导出文件同步到其他设备。请妥善保管导出文件、邀请和复制的口令，其他人保存的副本无法撤回。 | 计划、酒店地址、笔记、收藏、清单、货币偏好、自定汇率、支出、分摊和预订记录保存在本机。更新汇率时统一请求公开的参考表，不发送币种、金额或行程。换算基于欧洲央行免费公布的参考数据或手填汇率。支出、分摊和预订记录不随路线链接、旅伴同步、小助手提问、日历或行程文档传出。进入账号与设置 → 隐私与素材来源 → 清除旅行数据即可移除本机旅行记录。浏览器会另行缓存网页和公开图片，可清除网站存储来移除文件。每日路线卡含日期、地点、建议时间与自行选定的公共入口。行前日历可能显示哪些事项还未完成。日历或照片应用可能将导出文件同步到其他设备。请妥善保管导出文件、邀请和复制的口令，其他人保存的副本无法撤回。 |
| `deploy/store-pages.mjs` | Signing in alone sends no trips. With your permission, China Atlas stores trip names, plans, dates, destinations, food and mobility needs, children and seniors in your group, children’s ages, favorites, checklists, spending and settings in your account. Spending includes amounts, currencies, categories, dates and splits. Keep sensitive details out of trip names. Backup is separate from team sharing and the outside AI service. | Signing in alone sends no trips. With your permission, China Atlas stores trip names, plans, dates, destinations, food and mobility needs, children and seniors in your group, children’s ages, favorites, checklists, spending and settings in your account. Spending includes amounts, currencies, categories, dates and splits. Keep sensitive details out of trip names. Trip backup is separate from team sync and the external AI service. |
| `deploy/store-pages.mjs` | 仅登录不会上传行程。同意后，China Atlas 会将行程名称、计划、日期、目的地、饮食和行动需求、儿童年龄、老年人人数、收藏、清单、支出和设置保存到你的账号。支出含金额、币种、类别、日期及分摊。请勿在行程名称中填写敏感信息。个人备份与旅伴共享和外部人工智能服务分开。 | 仅登录不会上传行程。同意后，China Atlas 会将行程名称、计划、日期、目的地、饮食和行动需求、儿童年龄、老年人人数、收藏、清单、支出和设置保存到你的账号。支出含金额、币种、类别、日期及分摊。请勿在行程名称中填写敏感信息。行程备份与旅伴同步、第三方 AI 服务分开。 |
| `deploy/store-pages.mjs` | We count text and photo translations separately each day by account or, when signed out, by a hash of the random installation ID. For abuse prevention we use a daily hash of your network address or IPv6 network. Account deletion removes personal translation counts. We keep daily token and cost totals by feature without account details, messages or photos. | We count text and photo translations separately each day by account or, when signed out, by a hash of the random installation ID. For abuse prevention we use a daily hash of your network address or IPv6 network. Account deletion removes personal translation counts. We keep daily totals of text units processed and their cost by feature without account details, messages or photos. |
| `deploy/store-pages.mjs` | 文字和照片翻译每天分别按账号计次，未登录时使用随机安装标识的哈希值。为防止滥用，我们使用每天更换的网络地址或 IPv6 网段哈希值。删除账号会清除个人翻译计数。我们按日期和功能汇总并保留模型词元用量和费用，不含账号信息、消息或照片。 | 文字和照片翻译每天分别按账号计次，未登录时使用随机安装标识的哈希值。为防止滥用，我们使用每天更换的网络地址或 IPv6 网段哈希值。删除账号会清除个人翻译计数。我们按日期和功能汇总并保留处理的文字单元数和费用，不含账号信息、消息或照片。 |
| `docs/google-play.md` | Keep your hotel address, reservation times and expenses with the trip. Review what is coming up and how much each person has spent. You can save a day as a PDF or share a calendar file for trip preparation. | Keep hotel addresses, reservation times and expenses with your trip. Check what’s next and how much each person has spent. Save a day as a PDF or share a calendar of reminders. |
| `docs/google-play.md` | 把酒店地址、预订时间和支出记在行程里。出发前核对下一项安排，和旅伴一起查看费用与分摊。可以把当天安排保存为 PDF，也可以导出行前准备日历。 | 把酒店地址、预订时间和支出记在行程里，随时查看下一项安排和费用分摊。当天的行程可存为 PDF，行前提醒可导出到日历。 |
| `server/admin.html` | 云端账号总数与路线数为当前记录数。模型调用按 UTC 0 点重置，包含翻译及多轮工具请求，失败尝试也可能占用额度。实际费用请以供应商账单为准。 | 账号和路线显示当前总数。调用次数每天 UTC 0 点重置，包含翻译和多轮工具请求。失败也可能占用额度。费用以服务商账单为准。 |
| `server/admin.html` | Accounts and routes are current totals. Model calls reset at midnight UTC. Translation, tool calls and failed attempts can use the budget. Check the provider invoice for final charges. | Accounts and routes show current totals. Call counts reset at midnight UTC. Translations, tool calls and failed attempts can count toward the limit. See the provider’s invoice for final charges. |
| `server/mailer.mjs` | China Atlas usage warning | China Atlas budget alert · 预算提醒 |
| `src/AssistantTools.tsx` | Save a route to see your next stop, hotel, reservations and spending here. You can still look up a station or translate a phrase. | Save a trip to see your next stop, hotel, reservations and spending. Station search and translation work without a trip. |
| `src/AssistantTools.tsx` | 先保存一条路线，就能在这里查看下一站、酒店、预订和开销。查找车站、翻译短语无需保存行程。 | 保存行程后可查看下一站、酒店、预订和支出。查车站和翻译无需保存行程。 |
| `src/AssistantTools.tsx` | There are no more planned stops. Your saved tickets and spending are still available. | No more stops planned. You can still check reservations and spending. |
| `src/AssistantTools.tsx` | 行程中没有接下来的站点，仍可查看预订和支出。 | 后续没有安排景点，仍可查看预订和支出。 |
| `src/ExpenseEditor.tsx` | 未能保存。请检查设备存储。 | 无法保存，请检查本机存储空间。 |
| `src/ExpenseEditor.tsx` | Could not save. Check device storage. | Couldn’t save. Check device storage. |
| `src/PlacePage.tsx` | 指南日期 {date}。开放时间、预约及费用以场馆最新公告为准。 | 攻略日期 {date}。开放时间、预约及费用以场馆最新公告为准。 |
| `src/RegionalOutlook.tsx` | 以上为改动后全组预算。住宿和换城不变。请先核实门票与开放时间，再保存草案。 | 以上为改动后全组预算。住宿和换城不变。请先核实门票与开放时间，再保存草稿。 |
| `src/RouteFinderSheet.tsx` | 可以多留一天、允许换酒店，或调整预算。也可以问小助手。 | 试试多留一天、换酒店或调整预算。 |
| `src/RouteFinderSheet.tsx` | Try one more day, allow a hotel change or adjust your budget. Helper can also build a custom trip. | Try an extra day, a hotel change or a different budget. |
| `src/SpendingSheet.tsx` | 未能保存，请检查存储空间。 | 无法保存，请检查本机存储空间。 |
| `src/SpendingSheet.tsx` | Could not save. Check device storage. | Couldn’t save. Check device storage. |
| `src/SpendingSheet.tsx` | 记录实际支付的金额。添加行前已付费用和途中开销，支出只记一次。 | 行前和途中支付的费用，每笔只记一次。 |
| `src/SpendingSheet.tsx` | Track what you actually pay, from hotel deposits to lunch. Include each payment once. | Record each payment once, including prepaid expenses. |
| `src/localAgent.ts` | 我没有改动行程。离线时可以查预算、住宿、交通和行前准备。 | 行程未变。离线可查预算、住宿、交通和行前准备。 |
| `src/localAgent.ts` | I kept your plan unchanged. Offline I can check costs, stays, transport and preparation. | Trip unchanged. Check costs, stays, transport and trip preparation offline. |
| `src/planAdvice.ts` | 为行程草案预估，未含国际航班、购物和自填费用，订购前请核实。 | 仅为行程估算，不含国际航班、购物和自填费用。预订前请核实价格。 |
| `src/planAdvice.ts` | Draft allowance only. Check actual prices. International flights, shopping and private costs are excluded. | Estimate only. Check prices before booking. International flights, shopping and personal expenses are excluded. |
| `src/planAdvice.ts` | Which stay should I price for one more night? Your plan is unchanged. | Where would you stay an extra night? Your trip is unchanged. |

### Visas, emergencies and health (2)

| Source | Before | After |
| --- | --- | --- |
| `src/localAgent.ts` | 离线时我能回答签证、支付、上网、交通、点餐、看病和退税等问题，也可以帮你排行程。比如“北京西安 7 天”或“地铁怎么坐”。 | 离线可查签证、支付、上网、交通、点餐、就医和退税，也能排行程。试试“北京西安 7 天”或“地铁怎么坐”。 |
| `src/localAgent.ts` | Offline I can help with visas, payments, internet, transport, food, health, tax refunds and trip planning. Try “7 days in Beijing and Xi’an” or “How do I ride the metro?” | Offline topics include visas, payments, internet, transport, food, health, tax refunds and trip planning. Try “7 days in Beijing and Xi’an” or “How do I ride the metro?” |

### Travel checks, bookings and destructive actions (86)

| Source | Before | After |
| --- | --- | --- |
| `App.tsx` | Chinese could not load. Check your connection and try again. | Couldn’t load Chinese. Check your connection and try again. |
| `App.tsx` | Chinese could not load. Check your connection and try again. | 中文加载失败，请检查网络后重试。 |
| `App.tsx` | This itinerary could not load. Check your connection and open the link again. | Couldn’t load this trip. Check your connection and reopen the link. |
| `App.tsx` | This itinerary could not load. Check your connection and open the link again. | 行程加载失败，请检查网络后重新打开链接。 |
| `docs/google-play.md` | Plan trips in China, explore maps and keep your daily itinerary offline. | Plan a trip in China, explore the map and check each day’s plan offline. |
| `docs/google-play.md` | Plan a trip to China in English or Simplified Chinese. Pick cities on the map, choose your dates and set a pace for the people travelling with you. You can also start with a suggested route and change the stops. | Choose English or Simplified Chinese. Pick cities on the map, set your dates and choose a pace for your group. Or start with a suggested route and edit the stops. |
| `docs/google-play.md` | Open a day to see visits, meals and travel time in order. Tap a stop for details. Change its start time or length, move it earlier or later, or replace it with another sight. Add a note for a stop you have planned yourself. | Open a day to see when to visit each sight, eat and travel. Tap a stop to change its start time or length, move it or swap it for another sight. Add notes for your own stops. |
| `docs/google-play.md` | 用英语或简体中文规划中国行程。在地图上选城市，填入日期和同行人数，安排适合自己的旅行节奏。也可以从已有路线出发，按需要增减景点。 | 可选英语或简体中文。在地图上选城市，填好日期和同行人数，再选旅行节奏。也可以从推荐路线开始，按需增减景点。 |
| `server/plan-rules.mjs` | 没有更改行程。日期、景点或交通无法全部排下，请核对需求或减少一个景点。 | 行程未变。所选日期排不下全部景点和交通，请核对日期或减少一个景点。 |
| `server/plan-rules.mjs` | Your trip is unchanged. I could not fit those dates, stops and transfers together. Check the dates or try one fewer stop. | Your trip is unchanged. There isn’t time for all the stops and transfers. Check the dates or try one fewer stop. |
| `server/replan.mjs` | I kept {stops}. Remove {them/it} if you prefer more {preference}. | Your route still includes {stops}. Remove {them/it} if you prefer more {preference}. |
| `src/AssistantTools.tsx` | No stop is scheduled for that date in this trip. Check the itinerary for other days. | No stops planned for this date. Check another day. |
| `src/AssistantTools.tsx` | 这趟行程在当天没有地点安排，可从行程表查看其他日期。 | 当天没有安排景点，可查看其他日期。 |
| `src/BookingPass.tsx` | 旅途备忘 | 离线可查 |
| `src/BookingPass.tsx` | On the go | Available offline |
| `src/BookingPass.tsx` | 按时出发 | 暂无预订 |
| `src/BookingPass.tsx` | Right on time | No reservations yet |
| `src/BookingPass.tsx` | 车次、航班和门票时间，随时可查。 | 记下车次、航班或门票时间。 |
| `src/BookingPass.tsx` | Available offline. | Add a train, flight or ticket time. |
| `src/BookingWallet.tsx` | 这类预订需要重新核对。请先按订单确认日期和地点。 | 请对照订单核对日期和地点。 |
| `src/BookingWallet.tsx` | There is a reservation to review. Check the date and place against your confirmation first. | Check the date and place against your reservation. |
| `src/BookingWallet.tsx` | 这趟行程里没有保存接下来的火车车次。 | 这趟行程暂无后续车次。 |
| `src/BookingWallet.tsx` | There’s no upcoming train saved for this trip. | No upcoming train saved for this trip. |
| `src/BookingWallet.tsx` | 这趟行程里没有保存接下来的航班。 | 这趟行程暂无后续航班。 |
| `src/BookingWallet.tsx` | There’s no upcoming flight saved for this trip. | No upcoming flight saved for this trip. |
| `src/BookingWallet.tsx` | 已满，请先移除旧记录。 | 预订记录已满，请先移除旧记录。 |
| `src/BookingWallet.tsx` | Remove an old note to make room. | Remove an old reservation to make room. |
| `src/DayEdit.tsx` | 这一天没有其他合适的景点，建议为转场和休息留出时间。 | 当天没有其他合适的景点。请留出交通和休息时间。 |
| `src/DayEdit.tsx` | 没有其他能排进这一天的景点。 | 当天没有可替换的景点。 |
| `src/DayEdit.tsx` | 已留出第 {day} 天，不改变交通。 | 第 {day} 天已留空，交通安排不变。 |
| `src/DayEdit.tsx` | I left day {day} free of sights. Transfers stay in place. | Day {day} is free of sights. Transfers are unchanged. |
| `src/GatePicker.tsx` | Could not open the guide. Try again later. | Couldn’t open the guide. Try again later. |
| `src/Navigate.tsx` | Could not open this map. | Couldn’t open this map. |
| `src/PassArt.tsx` | DAY {day} / {total} | 第 {day} / {total} 天 |
| `src/PassArt.tsx` | Part {page} of {pages} | 第 {page} / {pages} 张 |
| `src/PassArt.tsx` | Plan only · Check gates and times | 仅供参考 · 请核对入口和时间 |
| `src/PlacePage.tsx` | No short pairing in this area. Leave room for the return journey. | No nearby stop fits. Allow time for the return trip. |
| `src/PlacePage.tsx` | 附近暂无适合短途搭配的站点，建议给返程留出时间。 | 附近没有适合顺路游览的景点。请留出返程时间。 |
| `src/PlanCities.tsx` | Choose a set. You can still add or remove cities. | Choose a route. You can change the cities later. |
| `src/RegionalOutlook.tsx` | 应用到草案 | 应用到草稿 |
| `src/TransportFinder.tsx` | Could not open this link. | Couldn’t open this link. |
| `src/dayPass.ts` | Use the stops on your ticket | 以票面站点为准 |
| `src/dayPass.ts` | Arrival · confirm your pickup | 抵达 · 确认接车安排 |
| `src/dayPass.ts` | Departure · check your ticket | 出发 · 核对票面信息 |
| `src/dayPass.ts` | Open day · no public stops | 自由活动 · 未安排景点 |
| `src/dayPass.ts` | Check for closure | 请确认当天是否开放 |
| `src/dayPass.ts` | Recheck visit time | 请核对参观时间 |
| `src/dayPass.ts` | Check your onward ride | 请确认下一程交通 |
| `src/dayPass.ts` | Confirm branch and hours | 请核对场馆和开放时间 |
| `src/dayPass.ts` | Match the pier on your ticket | 请核对船票上的码头 |
| `src/dayPass.ts` | Match your ticket | 请核对票面信息 |
| `src/localAgent.ts` | 已按新日期排程，请核对车票和酒店。 | 日期已更新，请核对车票和酒店日期。 |
| `src/localAgent.ts` | I moved the draft. Check train tickets and hotel dates. | Dates updated. Check train tickets and hotel dates. |
| `src/localAgent.ts` | I updated the group size and kept your dates and stops. | Group size updated. Dates and stops are unchanged. |
| `src/localAgent.ts` | 多留了一晚，请核对新的返程时间。 | 已多留一晚，后续日期顺延。请核对返程时间。 |
| `src/localAgent.ts` | I added a night and shifted the later dates. Check your new departure. | Night added. Later dates have shifted. Check your new departure. |
| `src/localAgent.ts` | 已修改当天的建议开始时间，请核对开放时段。 | 当天的出发时间已调整，请核对开放时间。 |
| `src/localAgent.ts` | I adjusted the start time for that day. Check opening hours. | Start time updated. Check opening hours. |
| `src/localAgent.ts` | I left that day free and kept the other days intact. | Day left free. Other days are unchanged. |
| `src/localAgent.ts` | 仅修改了所选日期。 | 只调整了这一天。 |
| `src/localAgent.ts` | I changed only the selected day. | Only the selected day changed. |
| `src/localAgent.ts` | 可以告诉我“第 3 天 10:30 开始”或“第 3 天留空”。 | 试试“第 3 天 10:30 开始”或“第 3 天留空”。 |
| `src/localAgent.ts` | 已按要求重新排程，请核对日期和景点。 | 草稿已更新，保存前请核对日期和景点。 |
| `src/localAgent.ts` | I rebuilt the draft. Check the dates and stops before saving. | Draft updated. Check dates and stops before saving. |
| `src/localAgent.ts` | 已排好逐日草案。可以继续说「第二天留空」或「再加 2 天」。 | 草稿已生成。可继续调整，如“第二天留空”或“再加 2 天”。 |
| `src/localAgent.ts` | Your day-by-day draft is ready. Try “Keep day 2 free” or “Add 2 days”. | Draft ready. Try “Keep day 2 free” or “Add 2 days”. |
| `src/planAdvice.ts` | I could not fit another night with those dates and stops. Your plan is unchanged. | These dates and stops leave no room for another night. Your trip is unchanged. |
| `src/planAdvice.ts` | 现有日期和景点组合无法再加一晚。原行程不变。 | 按当前日期和景点无法多住一晚。行程未变。 |
| `src/regionAgent.ts` | 所选日期与季节性景点冲突，请核实开放时间。原草案未变。 | 所选日期与季节性景点冲突，请核实开放时间。原草稿未变。 |
| `src/regionAgent.ts` | 已更新草案 · {days} 天 · {people} 人。保存前请核对日期。 | 已更新草稿 · {days} 天 · {people} 人。保存前请核对日期。 |
| `src/regionPrompt.ts` | {region}按现有景点和转场无法排成 {days} 天。可尝试 {near} 天或调整景点。 | {region} · {days} 天排不下这些景点和交通。试试 {near} 天或调整景点。 |
| `src/regionPrompt.ts` | I couldn’t fit all those choices in {region}. Check the dates, season and direction of travel or try one fewer stop. | {region} · These stops don’t fit. Check the dates, season and direction of travel or try one fewer stop. |
| `src/regionPrompt.ts` | {region}暂时排不下这些要求，请核对日期、季节和旅行方向，或减少一个景点。 | {region} · 排不下所有景点。请核对日期、季节和行进方向，或减少一个景点。 |
| `src/regionPrompt.ts` | Open the draft below for each day and the checklist. | Open the draft for daily plans and the checklist. |
| `src/tripPrompt.ts` | I could not verify every exclusion. List the cities you want and use specific sight names to skip. | Some exclusions are unclear. Name the cities to visit and sights to skip. |
| `src/zh.json` — See all days | 查看全部日期 | 查看所有日期 |
| `src/zh.json` — Show at the ticket desk | 出示给售票处 | 给售票员看 |
| `src/zh.json` — The new dates would change the length of this draft. Give the arrival date alone or change the trip length first. | 新日期与原行程天数不符。只输入抵达日即可整体平移，也可以先改行程天数。 | 天数不符。只填抵达日可顺延或提前整趟行程，也可先改天数。 |
| `src/zh.json` — Those dates conflict with a stop in this draft. Your dates are unchanged. Try a nearby arrival or move the stop first. | 改期后有景点无法安排。原日期已保留，请换一个抵达日或先调整景点。 | 改期后排不下所有景点。日期未变，请换抵达日或调整景点。 |
| `src/zh.json` — Check the dates and trip length. Count both arrival and departure days. | 请核对日期与天数，抵达日和离开日都计入行程。 | 请核对日期和天数，含抵达日和离开日。 |
| `src/zh.json` — These dates do not fit the route. Change the stops or dates to keep the booked travel window. | 这些日期排不下这条路线。请调整景点或日期，避免超出预订时段。 | 这几天排不下整条路线。请改景点或日期，避开预订冲突。 |
| `src/zh.json` — I used the next occurrence of this date in China. Check the year before saving. | 年份按中国时间最近一次到来的该日期推算。保存前请核对年份。 | 按中国时间取下一个相符的日期。保存前请核对年份。 |
| `src/zh.json` — Suggested dates · tap to change | 示例日期 · 轻点修改 | 建议日期 · 点按修改 |
| `src/zh.json` — Remove saved trip | 移除已保存的行程 | 移除行程 |
| `src/zh.json` — Remove saved trip? | 移除已保存的行程？ | 移除这趟行程？ |
| `src/zh.json` — Pick your cities and dates. Get a day-by-day plan you can take offline. | 选好城市和日期，生成断网也能看的每日行程。 | 选好城市和日期，即可离线查看每日安排。 |

### Account safety, privacy and consent (142)

| Source | Before | After |
| --- | --- | --- |
| `App.tsx` | 无法存储，请检查设备空间。 | 无法保存，请检查本机存储空间。 |
| `App.tsx` | Could not save. Check device storage. | Couldn’t save. Check device storage. |
| `deploy/delete-account.js` | Sign-in is paused. Contact support to request deletion. Support will handle your request. You can still use your private key. | Sign-in is paused. Contact support to request deletion. Support will handle your request. You can still use your sign-in key. |
| `deploy/delete-account.js` | 登录已暂停。请联系支持申请删除账号，客服会处理你的请求。你仍可使用私人密钥。 | 登录已暂停。请联系支持申请删除账号，客服会处理你的请求。仍可使用登录密钥。 |
| `deploy/delete-account.js` | Check your email. The code expires in ten minutes. | Check your email. The code lasts 10 minutes. |
| `deploy/delete-account.js` | 请查看邮箱，验证码十分钟内有效。 | 请查看邮箱，验证码 10 分钟内有效。 |
| `deploy/delete-account.js` | 已删除账号及本人拥有的云路线。本机行程保留。 | 已删除账号和你创建的云端路线。本机行程仍保留。 |
| `deploy/help.js` | Waiting for a reply. Return here with your receipt to check. | No reply yet. Check again with your receipt. |
| `deploy/help.js` | 等待回复。稍后可凭回执回到这里查询。 | 暂无回复，稍后可凭回执查询。 |
| `deploy/help.js` | Request retrieved. | Message found. |
| `deploy/help.js` | 已查到此留言。 | 已找到留言。 |
| `deploy/help.js` | Too many requests. Please try again later. | Too many requests. Try again later. |
| `deploy/help.js` | Could not confirm the result. Check your connection before retrying. | Couldn’t confirm the result. Check your connection and try again. |
| `deploy/store-pages.mjs` | Travel companion · Public preview | Public preview |
| `deploy/store-pages.mjs` | 旅行助手 · 公开体验版 | 公开体验版 |
| `deploy/store-pages.mjs` | 隐私说明 | 隐私政策 |
| `deploy/store-pages.mjs` | I would like a trip review | Trip review |
| `deploy/store-pages.mjs` | 我想要人工行程检查 | 请帮忙检查行程 |
| `deploy/store-pages.mjs` | I need more group tools | More tools for groups |
| `deploy/store-pages.mjs` | 我需要更多协作功能 | 旅伴协作建议 |
| `deploy/store-pages.mjs` | I need more offline guides | More offline guides |
| `deploy/store-pages.mjs` | 我需要更多离线攻略 | 补充离线攻略 |
| `deploy/store-pages.mjs` | Get answers or leave a private message. No account or email needed. | Send a private message without an account or email. |
| `deploy/store-pages.mjs` | 查找常见问题或提交私密留言，无需注册和邮箱。 | 无需登录或填写邮箱，即可私信客服。 |
| `deploy/store-pages.mjs` | 打开工具箱 → 车站与机场，用机场代码、拼音或中文搜索。按票面确认航站楼。部分地点的导航页可对照票面选择入口或码头，临时选择只在本次导航有效。需要保留时请在预订时间表中编辑并保存。 | 打开工具 → 车站与机场，用机场代码、拼音或中文搜索。按票面确认航站楼。部分地点的导航页可对照票面选择入口或码头，临时选择只在本次导航有效。需要保留时请在预订时间表中编辑并保存。 |
| `deploy/store-pages.mjs` | Keep a copy of your private key. Lost keys cannot be recovered. Delete your cloud account in account settings or use the deletion page below. There you can verify with your key or a linked Google account or email where available. Clearing local data only erases records on this device. | Save your sign-in key. Lost keys can’t be recovered. Delete your account in Settings or on the deletion page below. Verify with your key or, where available, a linked Google account or email. Clearing local data only affects this device. |
| `deploy/store-pages.mjs` | 请备份私人密钥，遗失后无法找回。你可以在账号设置中删除云端账号，也可以前往下方的删除账号页面，使用私人密钥或可用的已关联 Google 账号或邮箱验证。清除本机数据只会抹去这台设备上的记录。 | 请备份登录密钥，丢失后无法找回。在设置或下方的删除账号页面可删除账号。用登录密钥验证，也可按页面提示用已关联的 Google 账号或邮箱验证。清除本机数据只影响这台设备。 |
| `deploy/store-pages.mjs` | Why is the assistant offline? | Why is Helper offline? |
| `deploy/store-pages.mjs` | 智能助手为什么不能联网？ | 小助手为什么无法联网？ |
| `deploy/store-pages.mjs` | Tell us the city, screen and what you expected. | Which city and screen? What did you expect? |
| `deploy/store-pages.mjs` | 例如所在城市、使用的页面与预期结果。 | 请写明城市、所在页面和预期结果。 |
| `deploy/store-pages.mjs` | Private account key | Sign-in key |
| `deploy/store-pages.mjs` | 账号私人密钥 | 登录密钥 |
| `deploy/store-pages.mjs` | Verify private key | Verify sign-in key |
| `deploy/store-pages.mjs` | 验证私人密钥 | 验证登录密钥 |
| `deploy/store-pages.mjs` | 若仍已登录，可在账户和设置 → 设置中删除账号和本人创建的路线。遗失的密钥无法找回。如需隐私帮助，请联系支持，无需提供密钥。 | 若仍已登录，可在账号与设置 → 设置中删除账号和本人创建的路线。遗失的密钥无法找回。如需隐私帮助，请联系支持，无需提供密钥。 |
| `deploy/store-pages.mjs` | Privacy in China Atlas | Privacy policy |
| `deploy/store-pages.mjs` | Public preview · Updated December 25, 2026. You can explore and plan without an account. | Updated Dec 25, 2026. You can browse and plan without an account. |
| `deploy/store-pages.mjs` | 公开体验版 · 2026 年 12 月 25 日更新。探索和规划路线无需注册。 | 2026年12月25日更新。浏览和规划行程无需注册。 |
| `deploy/store-pages.mjs` | Optional diagnostics | Diagnostics |
| `deploy/store-pages.mjs` | 可选诊断 | 诊断 |
| `deploy/store-pages.mjs` | In Account and settings, choose Share diagnostics to help us find crashes and failed requests. This is off by default and separate from Helper, translation and personal backup. You can stop sharing there at any time. We send China Atlas the app version, platform, screen category, error type, service route label and up to four line and column pairs. We leave out messages, addresses, account details and trip content. Up to five events can wait on this device for a retry that UTC day. We keep reports for up to 30 days. | In Account and settings, open Diagnostics to start or stop sharing crash and failure reports. Sharing is off by default and separate from Helper, translation and trip backup. We send China Atlas the app version, platform, screen category, error type, service route label and up to four line and column pairs. We leave out messages, addresses, account details and trip content. Up to five events can wait on this device for a retry that UTC day. We keep reports for up to 30 days. |
| `deploy/store-pages.mjs` | 在账户和设置中选择“允许发送诊断”，可帮助我们排查崩溃和请求失败。此功能默认关闭，与小助手、翻译和个人备份的同意分开，可随时在同一处停止。仅向 China Atlas 发送应用版本、平台、页面类别、错误类型、服务接口标签和最多四组行列号。不含错误原文、地址、账号资料或行程内容。离线时本机最多暂存五条事件，当天按 UTC 时间重试。报告最多保留 30 天。 | 在“账号与设置”中点开“诊断”，可随时开启或关闭崩溃和请求失败报告。诊断默认关闭，与小助手、翻译和行程备份分别授权。仅向 China Atlas 发送应用版本、平台、页面类别、错误类型、服务接口标签和最多四组行列号。不含错误原文、地址、账号资料或行程内容。离线时本机最多暂存五条事件，当天按 UTC 时间重试。报告最多保留 30 天。 |
| `deploy/store-pages.mjs` | Personal trip backup | Trip backup |
| `deploy/store-pages.mjs` | 个人行程备份 | 行程备份 |
| `deploy/store-pages.mjs` | With your permission Helper sends your question, up to ten recent messages and the draft or saved trip you ask about through our server to DeepSeek. The trip can include stops, times, areas and dates to leave unchanged. We also share travel preferences, including food and mobility needs, and how many children and seniors are travelling. We exclude saved hotel addresses, booking numbers and notes. The same permission covers the text or resized photo and languages you choose for translation. You can withdraw it in Settings. Do not enter passport, medical, financial or account details. The app server does not save a chat transcript. Providers process data under their own policies and may operate outside your country. Local phrase matching works without a provider. | Helper answers are generated by AI and can be wrong. With your permission, Helper sends your question, up to ten recent messages and the draft or saved trip you ask about through our server to DeepSeek. The trip can include stops, times, areas and dates to leave unchanged. We also share travel preferences, including food and mobility needs, and how many children and seniors are travelling. We exclude saved hotel addresses, booking numbers and notes. The same permission covers the text or resized photo and languages you choose for translation. You can withdraw it in Settings. Do not enter passport, medical, financial or account details. The app server does not save a chat transcript. Providers process data under their own policies and may operate outside your country. Local phrase matching works without a provider. |
| `deploy/store-pages.mjs` | 小助手经你同意后会通过服务器向 DeepSeek 发送本次提问、最近最多十条消息及你询问的行程草稿或已保存的行程。内容可能包括景点、时间、住宿区域、饮食和行动需求等旅行偏好、儿童和老年人的人数及需保留的日期，不含保存的酒店地址、预订编号或备注。同一授权也适用于翻译时发送所选文字或压缩照片和语种，可随时在设置中撤回。切勿输入证件、医疗、财务或账号信息。应用服务器不保存聊天记录。提供商可能在你所在国家或地区以外按其本身政策处理数据。离线短语匹配无需调用第三方。 | 小助手的回答由 AI 生成，可能有误。经你同意后，小助手会通过服务器向 DeepSeek 发送本次提问、最近最多十条消息及你询问的行程草稿或已保存的行程。内容可能包括景点、时间、住宿区域、饮食和行动需求等旅行偏好、儿童和老年人的人数及需保留的日期，不含保存的酒店地址、预订编号或备注。同一授权也适用于翻译时发送所选文字或压缩照片和语种，可随时在设置中撤回。切勿输入证件、医疗、财务或账号信息。应用服务器不保存聊天记录。提供商可能在你所在国家或地区以外按其本身政策处理数据。离线短语匹配无需调用第三方。 |
| `deploy/store-pages.mjs` | DeepSeek 是外部人工智能服务，也可选择离线向导。举报回答时仅向 China Atlas 客服提交回答文字和原因，不附加提问、账号、图片或行程。影像举报只提交影像编号与原因。举报 30 天后到期，随后分批清除。屏蔽名单仅存在本机，可在旅行相册解除屏蔽。 | DeepSeek 是第三方 AI 服务。也可使用离线攻略。举报回答时仅向 China Atlas 客服提交回答文字和原因，不附加提问、账号、图片或行程。影像举报只提交影像编号与原因。举报 30 天后到期，随后分批清除。屏蔽名单仅存在本机，可在旅行相册解除屏蔽。 |
| `docs/google-play.md` | Saved itineraries, destination cards and built-in phrases work offline. Star a phrase to find it again. For a menu or sign, choose one photo and review it before sending. Online translation and the optional online trip assistant use DeepSeek with your permission. You can report a reply in the app. | Saved trips, destination cards and built-in phrases work offline. Star phrases to find them again. To translate a menu or sign, choose one photo and review it before sending. Helper and online translation use DeepSeek with your permission. You can report an answer in the app. |
| `docs/google-play.md` | 打开某一天，按时间查看游览、用餐和路上要花的时间。点开景点可以查看详情，调整开始时间和停留时长，前后移动或更换景点。临时想去的地方也可以自己添加备注。 | 点开一天，查看景点、用餐安排和路程用时。点按景点可查看详情、调整开始时间和停留时长，也可更换景点或调整顺序。自己的安排可以写进备注。 |
| `docs/google-play.md` | 没有网络时，仍能查看已保存的行程、目的地卡片和内置常用语。常用的句子可以收藏。需要翻译菜单或路牌时，先选择一张照片，预览后再决定是否发送。在线翻译和联网旅行助手经你同意后使用 DeepSeek。可以在应用内举报回答。 | 离线也能查看已保存的行程、目的地卡片和内置常用语。常用的句子可以收藏。翻译菜单或路牌时，先选一张照片，预览后再决定是否发送。经你同意，小助手和在线翻译会使用 DeepSeek。可在应用内举报回答。 |
| `server/admin.html` | 修改会进入公开攻略更新包。游客需要在景点页或工具箱主动检查更新。已有的个人行程不会自动重排。请使用简明英文，按所列来源逐项核对后再发布。 | 请用简明英文填写，对照所列来源逐项核实后发布。游客可在景点页或“工具”中查看攻略更新，已保存的行程顺序不变。 |
| `server/admin.html` | Publish changes in English after checking each source. Visitors can check for updates from a place or the toolkit. Saved itineraries keep their order. | Check each source before publishing in plain English. Visitors can check for updates on a place page or in Toolkit. Saved trips keep their order. |
| `server/admin.html` | Could not load. | Couldn’t load. Try again. |
| `server/admin.html` | Could not remove. Try again. | Couldn’t remove. Try again. |
| `server/admin.html` | 助手 | 小助手 |
| `server/admin.html` | Snapshot rows written | Rows backed up |
| `server/admin.html` | 快照写入行数 | 已备份行数 |
| `server/admin.html` | Model | Online service · |
| `server/admin.html` | 模型 | 在线服务 · |
| `server/admin.html` | Online model off. | Online service off. |
| `server/admin.html` | 在线模型未启用。 | 在线服务未开启。 |
| `server/mailer.mjs` | China Atlas sign-in code | China Atlas sign-in code · 登录验证码 |
| `src/AIPlanner.tsx` | 行程太累了 | 安排轻松一点 |
| `src/AIPlanner.tsx` | Restored your previous draft. | Previous draft restored. |
| `src/AIPlanner.tsx` | 已恢复上一版行程。 | 已恢复上一版草稿。 |
| `src/AIPlanner.tsx` | Questions aren’t open yet. Your trip and guides still work. | Questions aren’t open yet. Your trip and guides are available offline. |
| `src/AIPlanner.tsx` | Sign in again. Your trips are still here. | Sign in again. Your trips are saved on this device. |
| `src/AIPlanner.tsx` | 请重新登录。你的行程都还在。 | 请重新登录。行程仍保存在本机。 |
| `src/AIPlanner.tsx` | Checking your request… | Checking… |
| `src/AIPlanner.tsx` | 正在核对需求… | 正在核对… |
| `src/AIPlanner.tsx` | Guide or date changes affected this plan. Please revise it. | Dates or guide details changed. Review the draft. |
| `src/AIPlanner.tsx` | 日期或攻略已变化，请调整草案。 | 日期或攻略有更新，请检查行程草稿。 |
| `src/AIPlanner.tsx` | No connection. Your trip and guides still work. | No connection. Your trip and guides are available offline. |
| `src/AIPlanner.tsx` | Your trip preferences | Your trip or question |
| `src/AIPlanner.tsx` | 你的旅行需求 | 行程或问题 |
| `src/AIPlanner.tsx` | Answers are generated by AI and can be wrong. Check tickets and opening hours. | AI-generated answers can be wrong. Check tickets and opening hours. |
| `src/AIPlanner.tsx` | 回答由人工智能生成，可能有误。请核对门票和开放时间。 | 回答由 AI 生成，可能有误。请核对门票和开放时间。 |
| `src/AIPlanner.tsx` | I have a private key | I have a sign-in key |
| `src/AIPlanner.tsx` | 我有私人密钥 | 我有登录密钥 |
| `src/AIPlanner.tsx` | 清除对话和当前草案？已保存的行程会保留。 | 清除对话和当前草稿？已保存的行程不受影响。 |
| `src/Cloud.tsx` | Your session may stay active for up to 30 days. When online, sign in again and choose Sign out all sessions. | You may stay signed in for up to 30 days. When online, sign in again and choose “Sign out on all devices”. |
| `src/Cloud.tsx` | 服务器上的会话可能仍然有效，最长 30 天。联网后请重新登录，选择“退出所有会话”。 | 登录可能仍然有效，最长 30 天。联网后请重新登录，选择“在所有设备上退出登录”。 |
| `src/Cloud.tsx` | All sessions signed out. | Signed out on all devices. |
| `src/Cloud.tsx` | 已退出所有会话。 | 已在所有设备上退出登录。 |
| `src/Cloud.tsx` | Couldn’t sign out all sessions. Check your connection and try again. | Couldn’t sign out on all devices. Check your connection and try again. |
| `src/Cloud.tsx` | 未能退出所有会话，请联网后重试。 | 未能在所有设备上退出登录，请联网后重试。 |
| `src/Cloud.tsx` | 已删除账号及本人拥有的云路线。本机行程保留。 | 已删除账号和你创建的云端路线。本机行程仍保留。 |
| `src/Cloud.tsx` | Invalid key or deleted account. Check your private sign-in key. | Invalid key or deleted account. Check your sign-in key. |
| `src/Cloud.tsx` | Private account key | Sign-in key |
| `src/Cloud.tsx` | 私人账号密钥 | 登录密钥 |
| `src/Cloud.tsx` | Your permanent private key still works after you sign out. Keep a backup. | Your sign-in key is permanent. Keep a copy even after you sign out. |
| `src/Cloud.tsx` | 退出登录后，永久私人密钥仍然有效。请留好备份。 | 登录密钥永久有效，退出登录后仍可使用。请妥善备份。 |
| `src/Cloud.tsx` | Sessions may stay active for up to 30 days. Sign out all sessions when connected. | You may stay signed in for up to 30 days. Sign out on all devices when online. |
| `src/Cloud.tsx` | 服务器上的会话可能仍然有效，最长 30 天。联网后请退出所有会话。 | 登录可能仍然有效，最长 30 天。联网后请在所有设备上退出登录。 |
| `src/Cloud.tsx` | Sign out all sessions | Sign out on all devices |
| `src/Cloud.tsx` | 退出所有会话 | 在所有设备上退出登录 |
| `src/Cloud.tsx` | Private sign-in key | Sign-in key |
| `src/Cloud.tsx` | 私人登录密钥 | 登录密钥 |
| `src/Cloud.tsx` | Copy private account key | Copy sign-in key |
| `src/Cloud.tsx` | 复制私人账号密钥 | 复制登录密钥 |
| `src/Cloud.tsx` | Sign in again. Your trips are still here. | Sign in again. Your trips are saved on this device. |
| `src/Cloud.tsx` | 请重新登录。你的行程都还在。 | 请重新登录。行程仍保存在本机。 |
| `src/Cloud.tsx` | Save your private key when you join. It’s the only way back into your account. | Save your sign-in key. It’s the only way back into this account. |
| `src/Cloud.tsx` | 创建后请保存私人密钥。这是你重新登录的唯一凭证，丢失后无法找回。 | 请保存登录密钥。这是唯一的登录凭证，丢失后无法找回。 |
| `src/Cloud.tsx` | 一键创建匿名账号 | 创建匿名账号 |
| `src/HelperConsent.tsx` | 为回答问题，China Atlas 会将你的问题和这趟行程发送给外部人工智能服务 DeepSeek。酒店地址、预订和备注不会发送。还会发送最近最多 10 条消息、饮食和行动需求等旅行偏好，以及儿童和老年人的人数。 | 小助手会把问题、这趟行程和最近最多 10 条消息发给第三方 AI 服务 DeepSeek。内容包括饮食和行动需求等旅行偏好、儿童和老年人人数，不含酒店地址、预订和备注。 |
| `src/HelperConsent.tsx` | To answer, China Atlas sends your question and this trip to DeepSeek, an outside AI service. Hotel addresses, bookings and notes are not sent. We also send up to 10 recent messages, travel preferences, including food and mobility needs, and the numbers of children and seniors. | Helper sends your question, this trip and up to 10 recent messages to DeepSeek, an external AI service. We also send travel preferences, including food and mobility needs, and the number of children and seniors. We exclude hotel addresses, bookings and notes. |
| `src/HelperConsent.tsx` | 翻译时会发送所选文字或确认过的压缩照片和语种。请去掉个人信息。你可以随时在设置中撤回同意。 | 翻译时会发送所选文字或确认后的压缩照片及语种。请先去掉个人信息。可随时在设置中撤回同意。 |
| `src/HelperConsent.tsx` | 诊断与使用统计 | 诊断 · 已关闭 / 诊断 · 已开启 |
| `src/HelperConsent.tsx` | Diagnostics and usage | Diagnostics · Off / Diagnostics · On |
| `src/HelperConsent.tsx` | 可选择发送崩溃和请求失败记录、每天的活跃标记和新行程次数。记录保留 30 天，不含账号、行程内容或错误原文。 | 发送崩溃和请求失败记录、每日活跃标记及新建行程次数。记录保留 30 天，不含账号、行程内容或错误原文。 |
| `src/HelperConsent.tsx` | Optionally share crashes, failed requests, a daily activity code and trip counts. Reports expire after 30 days. Account details, trip content and error messages stay out. | Reports cover crashes, failed requests, a daily activity code and new trip counts. They expire after 30 days and exclude account details, trip content and error messages. |
| `src/HelperConsent.tsx` | 阅读隐私说明 | 阅读隐私政策 |
| `src/HelperConsent.tsx` | Read privacy notice | Read privacy policy |
| `src/HelperConsent.tsx` | 设置未保存，请检查设备存储。 | 无法打开隐私政策，请稍后重试。 |
| `src/HelperConsent.tsx` | Couldn’t save this setting. Check device storage. | Couldn’t open the privacy policy. Try again later. |
| `src/LibraryViews.tsx` | Keeps the last 20 regions, cities, sights and route guides on this device. Search text and private plans are excluded. | This device keeps the last 20 regions, cities, sights and routes you viewed. Searches and private trips stay out of history. |
| `src/MediaSafety.tsx` | 无法在本机保存此设置。 | 设置未保存，请检查设备存储。 |
| `src/MediaSafety.tsx` | Could not save this setting on this device. | Couldn’t save this setting. Check device storage. |
| `src/RegionPage.tsx` | 未能保存，请检查存储空间 | 无法保存，请检查本机存储空间。 |
| `src/RegionPage.tsx` | Could not save. Check device storage. | Couldn’t save. Check device storage. |
| `src/Report.tsx` | 未能确认提交。请检查网络和内容，稍后重试。 | 无法确认是否已提交，请检查网络和举报内容后重试。 |
| `src/Report.tsx` | Could not confirm delivery. Check the connection and content, then try again. | Couldn’t confirm delivery. Check your connection and report, then try again. |
| `src/TravelKit.tsx` | DeepSeek 是外部人工智能服务。举报回答只会向客服提交该回答和原因。安卓应用使用系统选图器，不申请整个相册、麦克风或定位权限。 | 小助手的回答由 AI 生成，可能有误。DeepSeek 是第三方 AI 服务。举报回答只会向客服提交该回答和原因。安卓应用使用系统选图器，不申请整个相册、麦克风或定位权限。 |
| `src/TravelKit.tsx` | DeepSeek is an external AI service. Reports send only the answer and reason to support. Android uses the system photo picker and requests no library, microphone or location access. | Helper answers are generated by AI and can be wrong. DeepSeek is an external AI service. Reports send only the answer and reason to support. Android uses the system photo picker and requests no library, microphone or location access. |
| `src/TripPlanner.tsx` | 本机上有一份未完成的规划。 | 本机有一份行程草稿。 |
| `src/TripPlanner.tsx` | There’s an unfinished plan on this device. | You have a trip draft on this device. |
| `src/UnsentDrafts.tsx` | 草稿只保存在本机，未发送给任何人。 | 草稿仅保存在本机，尚未发送。 |
| `src/UnsentDrafts.tsx` | These drafts stayed on this device. No one received them. | These drafts are on this device only. Nothing was sent. |
| `src/diagnostics.ts` | 你可以在设置中选择发送诊断。 | 可在设置中开启诊断。 |
| `src/diagnostics.ts` | You can share diagnostics in Settings. | To share diagnostics, open Settings. |
| `src/zh.json` — Could not save on this device | 未能保存到本机 | 无法保存到本机 |
| `src/zh.json` — Keep your itinerary and Chinese destinations handy without a signal. Private notes, hotel addresses and checklist progress are left out. | 网络不佳时也能查看行程和中文目的地。文件不含私人备注、酒店住址和清单进度。 | 行程和中文目的地可离线查看。文件不含私人备注、酒店地址和清单进度。 |
| `src/zh.json` — Account and settings | 账户和设置 | 账号与设置 |
| `src/zh.json` — Remove all trips, addresses, favorites and local request drafts on this device? This cannot be undone. | 确定删除本机所有行程、地址、收藏和本地请求草稿吗？删除后无法恢复。 | 删除本机所有行程、地址、收藏和请求草稿？删除后无法恢复。 |
| `src/zh.json` — Hotel addresses, favorites and notes stay on this device. Trip summaries exclude notes and hotel addresses. Deleting local data does not recall shared copies. | 酒店地址、收藏和笔记保存在本机。行程摘要不包含笔记和酒店地址。清除本机数据不会撤回已分享的副本。 | 酒店地址、收藏和备注保存在本机。行程摘要不含备注和酒店地址。清除本机数据不会撤回已分享的副本。 |
| `src/zh.json` — Rebuilding can change stops and remove notes or completed tasks. Keep a copy to protect existing plans. No bookings are changed. | 重新规划可能改变景点、移除笔记或已完成任务。建议另存为新行程。实际订单不会更改。 | 重新规划可能更换景点、移除备注或已完成任务。建议另存为新行程。实际订单不变。 |
| `src/zh.json` — Privacy | 隐私说明 | 隐私 |
| `src/zh.json` — Changes are visible here. Device storage is unavailable. | 更改已显示在本页，本机存储暂时不可用。 | 本机存储不可用，更改仅在本页可见。 |
| `src/zh.json` — The link includes trip dates and stops. Your saved hotel address and checklist stay on this device. | 链接会分享出发日期和景点安排。已保存的酒店地址和清单进度仅保留在本机。 | 链接含出发日期和景点安排。酒店地址和清单进度仅保存在本机。 |
| `src/zh.json` — Favorites could not be saved on this device. | 无法在此设备保存收藏。 | 收藏无法保存到本机。 |

## Navigation, prompts and states (91)

| Source | Before | After |
| --- | --- | --- |
| `App.tsx` | 轻点城市、景点或路线上的爱心即可收藏。 | 点按城市、景点或路线上的爱心即可收藏。 |
| `App.tsx` | Tap the heart on a city, sight or route to keep it here. | Tap the heart to save a city, sight or route. |
| `deploy/github-pages.mjs` | Travel toolkit | Toolkit |
| `docs/google-play.md` | 用地图选城市，按天规划中国行程，离线查看路线、中文地址卡和常用语。 | 在地图上选城市，按天排行程。路线、中文地址卡和常用语都能离线查看。 |
| `server/replan.mjs` | I kept the original stops. | The original stops are unchanged. |
| `server/replan.mjs` | I kept {stops}. There is little time for more stops. | Your route still includes {stops}. There is little time for more stops. |
| `src/CityChoices.tsx` | 没有找到。换个写法，或在首页地图上找这个地区。 | 没找到城市。请换个写法，或在首页地图上查找。 |
| `src/CityChoices.tsx` | No match. Try another spelling, or find the region on the home map. | No cities found. Try another spelling or use the map. |
| `src/DayPage.tsx` | 加载行程 | 正在加载当天行程… |
| `src/DayPage.tsx` | Loading day | Loading day… |
| `src/DayPage.tsx` | Could not save this change. | Couldn’t save this change. Try again. |
| `src/KnowHowSheet.tsx` | 没有找到，换个更短的词试试。 | 没找到结果，请缩短关键词。 |
| `src/KnowHowSheet.tsx` | No match. Try a shorter word. | No results. Try a shorter search. |
| `src/LibraryViews.tsx` | 浏览过的目的地会显示在这里。 | 暂无浏览记录。 |
| `src/LibraryViews.tsx` | Places you visit will appear here. | No recently viewed places yet. |
| `src/PlanCities.tsx` | 没有找到，请换个写法。 | 没找到城市，请换个写法。 |
| `src/PlanCities.tsx` | No matches. Try another spelling. | No cities found. Try another spelling. |
| `src/PlanCities.tsx` | 选择一组城市，之后还可以调整。 | 先选一条路线，之后还可增减城市。 |
| `src/RegionPage.tsx` | Could not open. Copy the address above. | Couldn’t open the map. Copy the address above. |
| `src/RegionalBrowser.tsx` | Curated routes | Featured routes |
| `src/RegionalJourney.tsx` | Traveler toolkit | Toolkit |
| `src/RegionalJourney.tsx` | 路线草案已更新，请在行程页保存。 | 路线草稿已更新，请在行程页保存。 |
| `src/RoutesPage.tsx` | Curated routes | Featured routes |
| `src/Shell.tsx` | China Atlas home | China Atlas 首页 |
| `src/TripPicker.tsx` | 选择后，地图和小助手也会切换到这条行程。 | 地图和小助手会切换到所选行程。 |
| `src/TripPicker.tsx` | Choose a trip for your map and Helper. | The map and Helper use the trip you choose. |
| `src/WeatherFinder.tsx` | 暂无匹配地点，请试试附近城市或地区名称。 | 没找到地点，请试试附近的城市或地区。 |
| `src/WeatherFinder.tsx` | No match. Try a nearby city or a region. | No places found. Try a nearby city or region. |
| `src/dayEdits.ts` | 更新路线草案 | 更新路线草稿 |
| `src/draftStops.ts` | 已更新草案 | 已更新草稿 |
| `src/lazyPage.tsx` | Loading | Loading… |
| `src/lazyPage.tsx` | Loading | 正在加载… |
| `src/lazyPage.tsx` | 这一页没有载入 | 页面未能加载 |
| `src/lazyPage.tsx` | This page didn’t load | Couldn’t load this page |
| `src/regionPrompt.ts` | I can’t fit {region} into {days} days with those stops and transfers. Try {near} days or change a stop. | {region} · These stops and transfers don’t fit into {days} days. Try {near} days or change a stop. |
| `src/regionPrompt.ts` | 打开下方草案查看逐日行程和行前清单。 | 打开草稿查看每日安排和行前清单。 |
| `src/tripIntent.ts` | 告诉我天数就能排行程，例如“{city} 5 天，轻松一点”。 | 加上天数，例如“{city} 5 天，轻松一点”。 |
| `src/tripIntent.ts` | Tell me how long you have and I’ll plan it. For example, “5 relaxed days in {city}”. | Include the trip length, for example “5 relaxed days in {city}”. |
| `src/zh.json` — Some exclusions are unclear. Name the cities to visit and sights to skip. | 无法确认所有排除项。请列出要去的城市，并写明要跳过的景点名称。 | 请写明要去的城市和想跳过的景点。 |
| `src/zh.json` | Appearance | 外观 |
| `src/zh.json` | System | 跟随系统 |
| `src/zh.json` | Light | 浅色 |
| `src/zh.json` | Dark | 深色 |
| `src/zh.json` | Send to Google Translate | 发送至 Google 翻译 |
| `src/zh.json` | Unable to open translation. | 无法打开翻译页面。 |
| `src/zh.json` — Plan a trip here | 规划这里的行程 | 规划当地行程 |
| `src/zh.json` — Local tips | 当地贴士 | 当地建议 |
| `src/zh.json` — What to see | 游览看点 | 看什么 |
| `src/zh.json` — How to get there | 前往方式 | 怎么去 |
| `src/zh.json` — How to split your time | 行程安排建议 | 时间安排 |
| `src/zh.json` — Visitor tips | 到访提示 | 游览提示 |
| `src/zh.json` — Saved phrases | 已收藏 | 收藏的短句 |
| `src/zh.json` — Please give one arrival and one departure date for this trip. | 请为这一趟旅行提供一个抵达日和一个离开日。 | 请各填一个抵达日和离开日。 |
| `src/zh.json` — Past trip | 已结束的行程 | 已结束 |
| `src/zh.json` — Group stops to reduce transfers | 同城合并，减少往返 | 合并同城景点，减少往返 |
| `src/zh.json` — Ask about this trip | 咨询这条路线 | 问问这趟行程 |
| `src/zh.json` — Compare now | 立即对比 | 对比 |
| `src/zh.json` — View trips | 查看我的行程 | 查看行程 |
| `src/zh.json` — Show my saved trip | 查看我保存的行程 | 查看已保存的行程 |
| `src/zh.json` — Traveler toolkit | 旅行工具箱 | 工具 |
| `src/zh.json` — Update saved trip? | 更新已保存的行程？ | 更新这趟行程？ |
| `src/zh.json` — Add a free day after this | 之后多留一天 | 在此后加一天自由活动 |
| `src/zh.json` — Schedule my picks | 按已选地点排程 | 安排所选景点 |
| `src/zh.json` — Choose a place for each day | 挑选每天的重点 | 每天选一个地点 |
| `src/zh.json` — Retry photo | 重试这张照片 | 重新加载照片 |
| `src/zh.json` — Build your itinerary | 设计你的行程 | 规划行程 |
| `src/zh.json` — Pick one highlight per day. These regional plans save in Trips, separately from automatic city itineraries. | 每天选择一个亮点。地区计划在「行程」中单独保存，与自动生成的城市行程分开。 | 每天选一个景点。地区行程和城市行程在“行程”中分开保存。 |
| `src/zh.json` — Take your trip offline | 随身离线行程单 | 离线行程单 |
| `src/zh.json` — Some saved trips could not be read. Only valid trips are shown. | 部分行程无法读取，已显示其余可用行程。 | 部分行程无法读取，已显示其余行程。 |
| `src/zh.json` — Online planning unavailable. This draft uses offline rules. | 在线规划暂不可用，当前草案由离线规则生成。 | 在线规划暂不可用，已离线生成草稿。 |
| `src/zh.json` — Send this prompt | 发送本次输入 | 发送问题 |
| `src/zh.json` — No destinations match that search. | 未找到匹配的目的地。 | 没找到目的地。 |
| `src/zh.json` — Plan your trip | 规划你的行程 | 规划行程 |
| `src/zh.json` — Build my itinerary | 生成我的行程 | 生成行程 |
| `src/zh.json` — Build an itinerary to see your days, preparation checklist and offline guide. | 生成行程后即可查看每日安排、准备清单与离线指南。 | 规划行程后可查看每日安排、行前清单和离线攻略。 |
| `src/zh.json` — No unused stops fit this day. You can leave time free or adjust your trip. | 暂无合适的备选景点，可以留作自由活动或调整行程。 | 当天没有合适的备选景点，可留空或调整行程。 |
| `src/zh.json` — Offline guides | 离线指南 | 离线攻略 |
| `src/zh.json` — Search English or Chinese phrases | 用中文或英文查找短句 | 用中英文查找短句 |
| `src/zh.json` — No matching phrases | 没有找到匹配短句 | 没找到相关短句 |
| `src/zh.json` — Your guides are up to date. | 指南已是最新版本。 | 攻略已是最新版本。 |
| `src/zh.json` — Offline guides updated. | 离线指南已更新。 | 离线攻略已更新。 |
| `src/zh.json` — Update unavailable. Your saved guides are ready to use. | 当前无法更新，仍可使用已保存的指南。 | 更新失败，仍可使用已保存的攻略。 |
| `src/zh.json` — No matching media. | 没有匹配的作品。 | 没找到相关作品。 |
| `src/zh.json` — Upload service unavailable. Showing the bundled collection. | 上传服务暂时不可用，正在展示内置作品。 | 上传暂不可用，显示内置作品。 |
| `src/zh.json` — Language changed for this session. | 已切换本次使用的语言。 | 语言仅在本次使用时生效。 |
| `src/zh.json` — AI Planner | 智能行程规划 | 小助手 |
| `src/zh.json` — Describe your trip in English or Chinese to build a day-by-day draft. | 用中文或英文描述需求，生成逐日行程草案。 | 用中文或英文描述行程，生成每日草稿。 |
| `src/zh.json` — Try a prompt | 试试这些行程 | 提问示例 |
| `src/zh.json` — Your trip preferences | 你的旅行需求 | 行程偏好 |
| `src/zh.json` — Link copied. | 链接已复制 | 链接已复制。 |
| `src/zh.json` — You have no saved trip for this city. | 还没有此城市的已保存行程。 | 暂无这座城市的行程。 |

## Display patterns, including membership and ticket dates

Dates here are examples, including the dates in the review notes. They do not set a new schedule. The English range separator can have thin spaces supplied by the platform. The original Chinese output depended on the device. The account uses the same China calendar day as passes. Calculations, editable inputs, calendar identifiers, filenames, links, backups and stored dates retain their existing formats.

| Where | Before | After |
| --- | --- | --- |
| Account membership, using the China calendar day | Member through 4/10/2034 | Member through Apr 10, 2034 |
| Account membership, using the China calendar day | 会员有效期至 2034/4/10 | 会员有效期至 2034年4月10日 |
| Single-city chip, trip picker, trip header and Helper. Only the exact unmarked legacy title in Chinese | Beijing · 北京 | 北京 |
| Desktop map hover label in Chinese, all 34 regions | {English region} · {Chinese region} | {Chinese region} |
| Chinese full dates in headers and sheets | 2032/4/10 | 2032年4月10日 |
| Chinese trip header, same month | 2032/4/10 – 2032/4/12 | 2032年4月10日至12日 |
| Chinese trip header, different months | 2032/4/10 – 2032/5/2 | 2032年4月10日至5月2日 |
| Chinese trip header, different years | 2032/12/30 – 2033/1/3 | 2032年12月30日至2033年1月3日 |
| Calendar button names in planning, hotels, visit dates and trip edits. Pass buttons already used a full date | 2032-04-10 | Apr 10, 2032 / 2032年4月10日 |
| Compact hotel check-in and check-out fields | 2032-04-10 | Apr 10, 2032 / 2032年4月10日 |
| Alternative after a holiday, English | Start 2032-04-10 | Start Apr 10, 2032 |
| Alternative after a holiday, Chinese | 改为 2032-04-10 出发 | 改为2032年4月10日出发 |
| Visit picker, team route and on-device trip summaries | 2032-04-10 | Apr 10, 2032 / 2032年4月10日 |
| Reservation review | Originally 2032-04-10. / 原定于 2032-04-10。 | Originally Apr 10, 2032. / 原定于 2032年4月10日。 |
| Entry card title | Entry on 2032-04-10 / 入场咨询 · 2032-04-10 | Entry on Apr 10, 2032 / 入场咨询 · 2032年4月10日 |
| Question at the ticket desk. Both follow-up questions stay intact | 请问，2032-04-10 开放吗？ | 请问，2032年4月10日开放吗？ |
| Venue guide date and cost check | Guide dated 2032-04-10. Confirm current opening, reservations and costs with the venue. | Guide dated Apr 10, 2032. Confirm current opening, reservations and costs with the venue. |
| Venue guide date and cost check | 指南日期 2032-04-10。开放时间、预约及费用以场馆最新公告为准。 | 攻略日期 2032年4月10日。开放时间、预约及费用以场馆最新公告为准。 |
| Train ticket search reminder | 2032 年 4 月 10 日起查票 | 2032年4月10日起查票 |
| Venue notices, date last checked and closure details | 13 October 2026 | Oct 13, 2026 |
| Itinerary summary, regional cards, day numbers, printed stops, task and preparation reminder text | 2032-04-10 · {place or task} | Apr 10, 2032 · {place or task} / 2032年4月10日 · {place or task} |
| Printed trip and hotel ranges, room reminders and city stay advice | 2032-04-10 → 2032-04-12 | Apr 10–12, 2032 / 2032年4月10日至12日 |
| Local regional hotel reply | 2032-04-10 · 2032-04-12 | Apr 10–12, 2032 / 2032年4月10日至12日 |
| Helper after a date change | 2032-04-10 → 2032-04-12 | Apr 10–12, 2032 / 2032年4月10日至12日 |
| Suggested arrivals, possible closures, transfers, preparation dates and updated start dates in local replies | 2032-04-10 | Apr 10, 2032 / 2032年4月10日 |
| Accessible day card date | 2032-04-10 | Apr 10, 2032 / 2032年4月10日 |
| Printed card date in Chinese | Sat, Apr 10, 2032 | 2032年4月10日周六 |
| Expense date heading | Apr 10 2032 / 4月10日 2032 | Apr 10, 2032 / 2032年4月10日 |
| Today and day choices when entering expenses | 2032-04-10 | Apr 10, 2032 / 2032年4月10日 |
| Rate date in estimates, spending, the route finder and conversions | ECB 2032-04-10 / ECB · 2032-04-10 | ECB Apr 10, 2032 / ECB 2032年4月10日 (same separator as before) |
| Chinese venue notice | 2026 年 10 月 13 日起，恢复日期待定 | 2026年10月13日起，恢复日期待定 |
| Chinese closure range | 2026 年 12 月 1 日 至 2027 年 2 月 20 日 | 2026年12月1日至2027年2月20日 |
| English closure range | 1 December 2026 to 20 February 2027 | Dec 1, 2026 to Feb 20, 2027 |
| Chinese flexible planning month | Device short month and year | 2032年4月 |
| Regional transfer instructions on the day card in Chinese | Walk or local transit / Bus or shuttle / Arrange a return ride | 步行或市内交通 / 公交或接驳巴士 / 预约往返用车 |
| Regional transfer instructions on the day card in Chinese | Boat + local ride / Return train + local ride / Train + local ride | 乘船与接驳 / 往返列车与接驳 / 列车与市内接驳 |
| Regional transfer instructions on the day card in Chinese | Train + road transfer / Coach or car / Compare flight and train | 列车换乘公路接驳 / 巴士或约车 / 比较航班与列车 |
| Day card arrival time in Chinese | After arrival | 抵达后 |
| Estimates, route limits, lodging, spending, totals, splits, conversions and numbers on printed days | English grouping for both languages | English or Chinese grouping, for example 1,234.56 and −1,234.05. Existing currency codes, symbols, rounding, decimals and range endpoints stay intact. |

## Implementation checks

Membership text buttons start at the same edge and keep a minimum 44 × 44 target. The browser fixture compares actual text edges, including Cancel while rescheduling. The Diagnostics row shows its state and opens its explanation, privacy link and switch on tap. The switch is still off by default. Opening the row does not grant consent. A link failure has a separate message from a storage failure.

Desktop map hover text shows only the local name in Chinese. In English it retains both spellings. A single unmarked city title in the exact legacy format is shortened for Chinese display only. Explicit renames still take priority. The saved-trip matcher accepts the revised prompt and retains the old wording. A new-city request with similar wording does not attach the previous trip. Existing search terms still lead to the renamed routes page.

The main dictionary retains all 2,452 original keys and adds 7 entries. UTF-8 size changed from 169,749 to 169,715 bytes. Node default gzip changed from 69,569 to 69,527 bytes. This is a dictionary measurement. The first-script baseline of 481,705 bytes gzip came from the operator. The updated script still needs the export check against the 505,000-byte cap.

## Test expectations

Only the messages and display formats below replace earlier expectations. The copy tables above give the old and new labels. Tests for existing payloads, product dates, stored names, limits, calendar state, privacy and offline access remain in place. New assertions cover the changed behaviour.

| Test or fixture in `tests/` | Changed expectation and reason |
| --- | --- |
| `android-screens.test.mjs` | Exact English and Chinese key warnings, offline session warning, all-device sign-out action, failure and success. The warning still covers the 30-day limit. |
| `closures.test.ts` | Dec 1, 2026 to Feb 20, 2027 and Feb 21, 2027 to Jun 30, 2027 replace day-first dates in notices and print. |
| `dayContent.test.ts` | 2026 年 12 月 31 日起查票 becomes 2026年12月31日起查票. The day is unchanged. |
| `mail.test.mjs` | Both subjects now include Chinese. The second identifies the budget alert. |
| `operations.test.mjs` | Open Diagnostics before accessing its notice and switch. Check its state label, privacy policy link, both error paths and the shorter settings hint. |
| `planning04.test.ts` | The hotel reply now contains Beijing · Dec 28–31, 2032. The old check matched only 2032-12-28. |
| `unsent-drafts.test.mjs` | Match the shorter statement that drafts stay on this device and have not been sent. |
| `assistant-browser.mjs` | Updated question field, AI warning, missing flight, failed report and offline messages. |
| `backup-browser-fixture.mjs` | Use Sign-in key and 账号与设置 for the same account controls. |
| `browser.mjs` | Match the place section and retry action, notice dates, AI disclosure and Chinese account deletion result. |
| `day-browser.mjs` | Check the preserved question in the renamed Helper field. |
| `helper-browser-fixture.mjs` | Match the revised Helper field, prompt, warning, availability, storage and sign-out text. Verify the localized chip, unchanged saved title, tapped prompt, account end date and pass button edges and sizes at normal and enlarged text. Match only the updated consent and privacy contexts around the provider name. |
| `helper-trip-browser.mjs` | Use the new field name and AI disclosure in both languages. |
| `offline-browser.mjs` | Match the same notice start and check dates in the month-first format, including the details control. |
| `operations-browser.mjs` | Match the settings name and hint. Find the policy and switch only after opening Diagnostics. Check both states and the collapsed view. |
| `plan-browser.mjs` | Use localized May and October calendar buttons, selection states and the proposed alternative start date. The saved ISO dates remain asserted. |
| `preview-browser.mjs` | Update the question field and AI disclosure in preview and reload checks. |
| `quiet-browser.mjs` | Open Featured routes from empty Trips and verify the level-one heading by its current name. |
| `reservations-browser.mjs` | Match No reservations yet for empty city and regional schedules. |
| `review-shots.mjs` | Wait for the Featured routes heading text and the localized May calendar buttons. |
| `team-browser.mjs` | Match Toolkit, the AI warning and Sign-in key. |
| `visit-browser.mjs` | Check the localized ticket-desk question and calendar controls in both languages. |

Additional coverage in `copy.test.mjs`, `dayPass.test.ts`, `helper-revisions.test.mjs`, `journey.test.ts`, `travelRequests.test.ts`, `tripHub.test.ts` checks both dictionaries and page sources, all 34 map captions, retained search terms, disclosures, dates, money, printable prompts, trip context, copied summaries and explicit renames. The source reader and allow-list distinguish visible text from compatibility values, provider instructions, a hidden search term and two build errors.

## Verification

The last type check exited 0. The final unit command exited 0 with 1,095 passed, 0 failed and 0 skipped. Earlier full runs exited 1, 0, 1, 1, 0 and 0, in order. The first failure exposed an obsolete ISO hotel-date expectation. The next failures caught missing saved-trip context for the new Chinese prompt and a legacy search term. The search term is retained and tested against the current heading in both languages. All focused rechecks passed.

No browser suite, export or device test ran in the sandbox. The operator still needs to read every page in both languages, check 320 px and large text, run the screenshot and browser suites including smoothness, and measure the compressed first script. No browser or device result is implied.

### Commands and measurements

| Command or check | Exit | Result |
| --- | --- | --- |
| `node node_modules/typescript/bin/tsc --noEmit` | 0 | Final type check passed. |
| `node node_modules/tsx/dist/cli.mjs --test "tests/*.test.ts" "tests/*.test.mjs"` | 0 | 1,095 passed, 0 failed, 0 skipped. See the earlier run results above. |
| `node node_modules/tsx/dist/cli.mjs --test` with the focused files below | 0 | 46 tests for copy, dates, trip names, diagnostics and disclosure. Then 39 for the prompt and cards, 12 for dates and sharing and 5 for the wording guard. |
| `node --check` on every changed JS and MJS file | 0 | 29 files. This checks syntax only. |
| `git status --short --branch`, `git log -1 --oneline`, `git diff --check`, `git show HEAD:src/zh.json` | 0 | Confirmed branch and baseline, checked the patch and compared dictionary keys. |
| Local Node inventory, change tables, gzip and LF checks | 0 | The tables reconcile with the source comparison. All changed and new files use LF. |

Focused test arguments, in order

~~~text
tests/copy.test.mjs tests/tripHub.test.ts tests/planning04.test.ts tests/operations.test.mjs tests/play-safety.test.mjs tests/helper-disclosure.test.mjs
tests/helper-revisions.test.mjs tests/travelRequests.test.ts tests/dayPass.test.ts tests/operations.test.mjs tests/copy.test.mjs
tests/travelRequests.test.ts tests/journey.test.ts tests/regionAgent.test.mjs
tests/copy.test.mjs
~~~

Browser checks left for the operator include `check:browser`, `test:browser`, `test:offline`, `test:conversation`, `test:visits`, `test:preview`, `test:assistant`, `test:daily`, `test:reservations`, `test:backup`, `test:team`, `test:hosting`, `test:regions`, `test:day`, `test:helper-trip`, `test:plan`, `test:smooth`. This includes the quiet-page, gallery, diagnostics, sign-in and backup fixtures. The screenshot runs `tests/review-shots.mjs` and `tests/play-shots.mjs` are also pending. Use the operator’s `dist/github-pages` export.

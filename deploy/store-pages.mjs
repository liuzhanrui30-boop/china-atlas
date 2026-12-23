import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const config = JSON.parse(readFileSync('src/publicConfig.json','utf8'));
const file = name => new URL(name,import.meta.url);
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function buildHelp(output){
 const operator=process.env.ATLAS_OPERATOR_NAME?.trim();
 const email=process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
 mkdirSync(output,{recursive:true});
 for(const item of ['help.css','help.js','delete-account.js'])copyFileSync(file(item),resolve(output,item));
 copyFileSync('assets/mark.png',resolve(output,'atlas.png'));
 for(const zh of [false,true]){
   const f=(en,cn)=>zh?cn:en;
   const root=zh?'../../':'../',lang=zh?'zh/':'';
   const link=(page)=>root+page+'/'+lang;
   const support=link('support'),privacy=link('privacy'),deletion=link('delete-account');
   const contact=(operator?'<strong>'+esc(operator)+'</strong> · ':'')+
    (email&&/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)?'<a href="mailto:'+esc(email)+'">'+esc(email)+'</a>':'');
   const faq=(en,cn,answer,reply)=>'<details><summary>'+f(en,cn)+'</summary><p>'+f(answer,reply)+'</p></details>';
   function page(name,title,intro,body){
     const folder=resolve(output,name,lang);
     const script=name==='support'?'help.js':name==='delete-account'?'delete-account.js':'';
     mkdirSync(folder,{recursive:true});
     writeFileSync(resolve(folder,'index.html'),`<!doctype html>
<html lang="${f('en','zh-CN')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; connect-src ${config.cloud}; script-src 'self'; base-uri 'none'; form-action 'none'">
<title>${title} · China Atlas</title><link rel="icon" href="${root}atlas.png"><link rel="stylesheet" href="${root}help.css">${script?'<script defer src="'+root+script+'"></script>':''}</head>
<body data-page data-api="${config.cloud}/api/${name==='delete-account'?'sync':'support'}"><header><a href="${root}"><img width="36" height="36" src="${root}atlas.png" alt="">China Atlas</a><a hreflang="${f('zh-CN','en')}" href="${zh?'../':'zh/'}">${f('中文','English')}</a></header>
<main><div class="eyebrow">${f('Travel companion · Public preview','旅行助手 · 公开体验版')}</div>
<h1>${title}</h1><p class="lead">${intro}</p>${body}</main>
<footer><a href="${root}">${f('Open China Atlas','打开应用')}</a><a href="${support}">${f('Support','帮助中心')}</a><a href="${privacy}">${f('Privacy','隐私说明')}</a><a href="${deletion}">${f('Delete account','删除账号')}</a></footer>
${contact?'<p>'+contact+'</p>':''}</body></html>`);
   }
   const topics=[['help','Using the app','使用帮助'],['correction','Report inaccurate information','纠正攻略信息'],['privacy','Privacy or deletion','隐私与删除'],['suggestion','Other feedback','其他建议'],['trip-review','I would like a trip review','我想要人工行程检查'],['group','I need more group tools','我需要更多协作功能'],['offline','I need more offline guides','我需要更多离线攻略']];
   page('support',f('How can we help?','需要什么帮助？'),f('Get answers or leave a private message. No account or email needed.','查找常见问题或提交私密留言，无需注册和邮箱。'),`
   <nav><a href="#request">${f('Send a request','提交留言')}</a><a href="#lookup">${f('Check a reply','查询回复')}</a></nav>
   <section><h2>${f('Quick answers','常见问题')}</h2>
   ${faq('What works offline?','离线时能用什么？','Open the app online first. Review saved routes, reservations, expenses, stations, airports, Chinese destination cards and built-in phrases offline. Choose Take your trip offline to save a bilingual Day card. In the web app, use Toolkit to check the offline copy and download photos in advance. Keep an exported copy of your itinerary in case your browser clears storage.','先联网打开应用。离线可查本机路线、预订、支出、车站、机场、中文目的地卡和内置短语。在行程的离线选项中可保存双语每日路线卡。网页版还可在工具箱检查离线文件、提前下载照片。建议导出一份行程，以防浏览器清理缓存。')}
   ${faq('How can I match a ticket to a station or gate?','怎样核对票面站名或入口？','Open Toolkit → Stations & airports. Search by airport code, pinyin or Chinese. Check the terminal on your ticket. In Directions, use Match your ticket when available to choose a gate or pier. A change in Directions applies to this visit only. Save changes in Reservations to keep them.','打开工具箱 → 车站与机场，用机场代码、拼音或中文搜索。按票面确认航站楼。部分地点的导航页可对照票面选择入口或码头，临时选择只在本次导航有效。需要保留时请在预订时间表中编辑并保存。')}
   ${faq('How do I read a menu or sign?','如何翻译菜单和路牌？','Open Translate, choose Menus & signs, then select a cropped photo of public Chinese text. Confirm to send it for translation. Check prices and directions on the original. When offline, use the phrasebook.','打开翻译，选择菜单与路牌，再选取裁剪过的中文公示文字。确认后才会发送照片翻译，金额和方向请与原文核对。离线时可使用常用语。')}
   ${faq('Can I book a room or a ticket here?','能直接订房或买票吗？','China Atlas is free in this preview. Ticket links and hotel searches take you to external services. Confirm prices, dates, documents and refund conditions there. Contact the booking provider about an existing order.','当前体验版免费。门票指引和酒店搜索会跳转至外部服务。请在对方页面确认价格、日期、证件和退改条件。已有订单请联系预订平台。')}
   ${faq('How do I recover or delete an account?','如何找回或删除账号？','Sign in using your private key under Account. Open account settings to delete the cloud account and its owned route. Keys cannot be recovered. If signed in, save the key before leaving. Clearing data in Toolkit only erases local travel records.','在账号页使用私人密钥登录，在账号设置中删除云端账号及所拥有的路线。密钥无法找回，请在退出前保存。工具箱内清除数据只会抹去本机旅行记录。')}
   ${faq('Why is the assistant offline?','智能助手为什么不能联网？','The built-in guide works without sign-in. For DeepSeek, sign in and approve sharing your recent messages and draft. Check your network or try later if the daily allowance has been used.','内置攻略无需登录。使用 DeepSeek 时，请先登录并确认可以发送最近对话和行程草稿。若网络不畅或当日额度用完，请稍后重试。')}
   </section>
   <section><form id="request" autocomplete="off"><h2>${f('Send a request','提交留言')}</h2>
   <p class="hint">${f('For app support and feedback only. Responses are not immediate. Feature requests do not create bookings, orders or charges.','仅用于产品帮助与反馈。回复需要时间。功能意向不会产生预订、订单或扣款。')}</p>
   <label for="category">${f('Topic','主题')}</label><select id="category">${topics.map(([value,en,cn])=>'<option value="'+value+'">'+f(en,cn)+'</option>').join('')}</select>
   <label for="message">${f('What happened?','请描述问题')}</label><textarea id="message" minlength="5" maxlength="1500" required placeholder="${f('Tell us the city, screen and what you expected.','例如所在城市、使用的页面与预期结果。')}"></textarea>
   <small>${f('5–1,500 characters. Leave out names, passport numbers, addresses, payment details and private codes.','5 至 1500 字，请勿填写姓名、证件号、住址、支付信息或私人密钥。')}</small>
   <label class="agree"><input id="agree" type="checkbox" required><span>${f('I agree to share this topic and message for support and product improvement. Requests expire in 30 days.','同意提交主题及留言，用于处理反馈和改进产品。留言 30 天后到期。')} <a href="${privacy}" target="_blank" rel="noreferrer">${f('Privacy','隐私说明')}</a></span></label>
   <button type="submit">${f('Send privately','提交留言')}</button></form></section>
   <section><form id="lookup" autocomplete="off"><h2>${f('Check a reply','查询回复')}</h2>
   <p role="status" id="status"></p>
   <label for="receipt">${f('Private receipt','私人回执')}</label><input id="receipt" type="text" maxlength="70" autocomplete="off" spellcheck="false" autocapitalize="none" required placeholder="${f('Paste your 64-character receipt','粘贴 64 位回执')}">
   <p class="hint">${f('Anyone with the receipt can view or delete the request. Copy it before leaving this page.','持有回执的人可查看或删除留言。请在离开页面前复制并保存。')}</p>
   <div class="row"><button type="submit">${f('Check reply','查询回复')}</button><button type="button" class="secondary" id="clear">${f('Clear this screen','清空此页')}</button></div>
   <div id="ticket" hidden><h3>${f('Your message','你的留言')}</h3><p id="question"></p><h3>${f('Response','回复')}</h3><p id="answer"></p><p class="hint" id="expires"></p>
   <div class="row"><button id="copy" type="button">${f('Copy receipt','复制回执')}</button><button class="remove" id="delete" type="button">${f('Delete request','删除留言')}</button></div></div></form>
   <noscript>${f('Enable JavaScript to send and check requests.','请打开 JavaScript 以提交和查询留言。')}</noscript></section>`);
   const info=(title,text)=>'<section><h2>'+title+'</h2><p>'+text+'</p></section>';
   page('delete-account',f('Delete your China Atlas account','删除 China Atlas 账号'),
    f('You can delete your cloud account here without opening the app. This cannot be undone.','无需打开应用，即可在此删除云端账号。删除后无法恢复。'),
    info(f('What is deleted','删除范围'),f('Once confirmed, the active database removes your sign-in record, team membership, invitations, assistant account counter and the route you own. Your companions lose access to that route.','确认成功后，活动数据库会删除登录记录、团队成员关系、邀请、助手账号使用计数及你拥有的云路线。旅伴将无法继续访问这条路线。'))+
    info(f('What remains','仍会保留'),f('Other people’s routes and copies, exports and trips on devices remain. Clear local records under Account and settings → Privacy and credits. Support messages and reports are separate and expire after 30 days. Infrastructure logs and backups follow provider retention policies.','他人的路线和副本、导出的文件及各设备上的行程会保留。请在账户和设置 → 隐私与素材来源中清除本机记录。客服留言与举报单独保存，30 天后到期。基础设施日志和备份按服务商的期限保留。'))+
    `<section><form id="delete-account" method="post" autocomplete="off">
    <h2>${f('Confirm deletion','确认删除')}</h2>
    <p>${f('Use the private key issued when you created the account. It goes directly to the account service for verification. Never send it in a support message.','使用创建账号时收到的私人密钥。密钥仅直接提交给账号服务验证，请勿通过客服留言发送。')}</p>
    <label for="account-code">${f('Private account key','账号私人密钥')}</label>
    <input id="account-code" type="password" required pattern="[a-f0-9]{64}" minlength="64" maxlength="64" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="format">
    <small id="format">${f('64 characters, using 0–9 and a–f.','共 64 位，包含数字 0–9 和字母 a–f。')}</small>
    <label class="agree"><input type="checkbox" required><span>${f('I understand this permanently deletes my account and owned route.','我了解此操作会永久删除账号和本人拥有的云路线。')}</span></label>
    <button type="submit">${f('Delete account and owned route','删除账号和本人拥有的云路线')}</button></form>
    <p id="status" role="status"></p><noscript>${f('Enable JavaScript to delete your account here.','请启用 JavaScript 在此删除账号。')}</noscript></section>
    <section><h2>${f('Need help?','需要帮助？')}</h2><p>${f('If still signed in, use Account and settings → Settings → Delete account and owned route. Lost keys cannot be recovered. For privacy requests, contact support without including your key.','若仍已登录，可在账户和设置 → 设置中删除账号和本人创建的路线。遗失的密钥无法找回。如需隐私帮助，请联系支持，无需提供密钥。')}</p>
    <a href="${support}?topic=privacy#request">${f('Contact support','联系支持')}</a></section>`);
   page('privacy',f('Privacy in China Atlas','隐私说明'),f('Public preview · Updated December 24, 2026. You can explore and plan without an account.','公开体验版 · 2026 年 12 月 24 日更新。探索和规划路线无需注册。'),
    info(f('Your device','你的设备'),f('Saved plans, hotel addresses, notes, favorites and checklists are stored locally. Currency preferences, custom rates, expenses, cost splits and reservation notes are stored locally. Updating rates requests a common public table without sending the currency pair, amounts or itinerary. Conversions are calculated from free European Central Bank reference rates or an override you enter. Expense records and reservation notes are excluded from route links, team sync, AI requests, calendars and itinerary downloads. Use Account and settings → Privacy and credits → Clear travel data to erase local travel records. Your browser may separately cache pages and public photos for offline access. Clear site storage to remove those files. A day card contains the date, places, suggested times and any public entrance you choose. Preparation calendars can reveal which tasks remain. Calendar and photo apps may sync exported files to other devices. Keep these exports, invite links and copied codes private. We cannot recall copies saved by others.','计划、酒店地址、笔记、收藏、清单、货币偏好、自定汇率、支出、分摊和预订记录保存在本机。更新汇率时统一请求公开的参考表，不发送币种、金额或行程。换算基于欧洲央行免费公布的参考数据或手填汇率。支出、分摊和预订记录不随路线链接、团队同步、AI 请求、日历或行程文档传出。进入账户和设置 → 隐私与素材来源 → 清除旅行数据即可移除本机旅行记录。浏览器会另行缓存网页和公开图片，可清除网站存储来移除文件。每日路线卡含日期、地点、建议时间与自行选定的公共入口。行前日历可能显示哪些事项还未完成。日历或照片应用可能将导出文件同步到其他设备。请妥善保管导出文件、邀请和复制的口令，其他人保存的副本无法撤回。'))+
    info(f('Android','安卓应用'),f('Depending on your device settings, Android may back up saved trips to your backup provider or transfer them to a new device. Trips can include hotel addresses, notes, reservations and expenses. Use Android backup settings to manage cloud copies. Clearing local records does not immediately erase earlier backups. Sign-in credentials, invitations, chats, support receipts, passport country and unfinished plans are excluded. After a restore, sign in again if needed. The system picker gives access to the picture you select. No access to your whole library, microphone, advertising ID or device location is requested. A map or dialer opens only when you choose it.','根据设备设置，安卓系统可将已保存的行程备份到你选择的备份服务，或迁移到新设备。行程可能含酒店地址、笔记、预订和支出。请在安卓备份设置中管理云端副本。清除本机记录不会立即删除旧备份。登录凭据、邀请码、对话、客服回执、护照所属国和未完成的规划均不参与备份。恢复后如需使用账号，请重新登录。系统选图器仅授予所选图片的访问权。应用不申请整个相册、麦克风、广告标识符或设备定位权限。仅在你选择后才打开地图或拨号界面。'))+
    info(f('Accounts and shared trips','账号与共享行程'),f('We store a hash of your optional account key, team membership, invitation status and the latest route you explicitly publish. It includes dates, places, party size, preferences and a budget tier. City trips include planned first-stop times only if you select that option. Team members can compare shared plans. This comparison takes place on the receiving device. Members can read and replace this route and save copies. An invite expires in 24 hours or after one use. Account records remain until deletion. Delete your account in Account settings to remove your credentials, team membership and owned route from the active database. Routes owned by others remain. Signing out removes a remembered key from this app. Keep a private backup as keys cannot be recovered.','我们保存可选账号的密钥摘要、团队成员关系、邀请状态和你主动发布的最新路线。路线含日期、地点、人数、偏好和预算档位。城市行程只有在主动勾选后才会分享每天第一站的计划时间。旅伴可以在接收设备上对比新旧行程。成员可以查看、覆盖、另存路线。邀请使用一次或 24 小时后失效。账号记录保留至删除。你可在账号设置中删除账号，从活动数据库移除凭据、成员关系和自己拥有的路线，其他人拥有的路线仍会保留。退出登录会清除应用记住的密钥。请私下备份，密钥无法找回。'))+
    info(f('Online features are optional','可选的在线功能'),f('With your permission the assistant sends recent messages and an itinerary draft through our server to DeepSeek. Online translation sends the selected text and languages to the provider named on the confirmation screen. Do not enter passport, medical, financial or account details. The app server does not save a chat transcript. Providers process data under their own policies and may operate outside your country. Local phrase matching works without a provider.','助手经你同意后会通过服务器向 DeepSeek 发送最近的消息及行程草稿。在线翻译会向确认界面标示的提供方发送所选文字与语种。切勿输入证件、医疗、财务或账号信息。应用服务器不保存聊天记录。提供商可能在你所在国家或地区以外按其本身政策处理数据。离线短语匹配无需调用第三方。'))+
    info(f('Reports and blocked contributors','举报和屏蔽'),f('DeepSeek is an external AI service. You can use offline guides instead. Reporting an answer sends its text and your reason to China Atlas support. It does not attach your question, account, photo or itinerary. Media reports send a media ID and reason. Reports expire after 30 days and are then purged in batches. Blocked contributor names stay on this device. Unblock them in Travel journals.','DeepSeek 是外部人工智能服务，也可选择离线向导。举报回答时仅向 China Atlas 客服提交回答文字和原因，不附加提问、账号、图片或行程。影像举报只提交影像编号与原因。举报 30 天后到期，随后分批清除。屏蔽名单仅存在本机，可在旅行相册解除屏蔽。'))+
    info(f('Delete your account','删除账号'),'<a href="'+deletion+'">'+f('Delete your China Atlas account online','在线删除 China Atlas 账号')+'</a>')+
    info(f('Translating a menu or sign','菜单与路牌翻译'),f('You choose one picture. Selection and preview take place on your device. Only after you confirm, a resized copy and your chosen language go through our server to DeepSeek. We do not put the picture or its translation in our database, gallery, or shared trips. Our service counts requests to enforce usage limits. The provider processes input under its own policies. Send only public text. Crop out faces, tickets, payment codes, account and personal details before selecting a picture.','由你选取一张图片，选择和预览均在本机完成。只有在你确认后，压缩副本和目标语言才会通过我们的服务器发送至 DeepSeek。我们不会把这张图或译文写入应用数据库、相册或共享行程。服务会统计请求次数用于限流，提供商依据自身政策处理输入。只发送公共标识或菜单文字，选图前请裁去人脸、票据、支付码、账号和私人信息。'))+
    info(f('Travel tools and partners','旅行工具与外部服务'),f('Weather checks send a city or attraction identifier. Our service requests MET Norway forecasts using fixed coordinates for these places. We do not need GPS for the map. Loading community photos sends a destination identifier to our service. Hotel, transport and mapping links may pass search areas, trip dates, party size, destinations or a starting address you select to the external site you open. Those sites handle their own location requests, bookings and payments. The preview has no advertising tracker or in-app checkout.','查询天气时发送城市或景点标识。我们的服务以这些地点的固定坐标向 MET Norway 查询预报。地图无需定位。加载社区照片会向我们的服务发送目的地标识。打开住宿、交通和地图链接时，可能向外部平台传递区域、日期、人数、目的地或你选择的起点地址。定位申请、预订和付款由相应平台处理。体验版未集成广告追踪或应用内收款。'))+
    info(f('Support and security','反馈和安全'),f('When you opt in to support, your topic, message, reply, timestamps and a receipt hash are saved for support and product improvement. Delete them with your receipt or let access expire after 30 days. Expired records are removed in batches on subsequent support requests. The separate invitation preview can collect an email and route if you submit a planning form. Use support to request removal. Hosting providers receive normal connection information including an IP address. Our service uses short-lived request counters and daily IP hashes to limit abuse. Infrastructure logs and backups may persist according to provider policies.','征得同意后，客服系统保存主题、留言、回复、时间及回执摘要，用于回复或改进产品。可凭回执删除，或等待 30 天到期。到期后不可再查，后续客服请求将分批清除过期记录。独立邀请体验版的定制表单如经提交，还会收集邮箱和路线，可联系支持请求移除。托管方会接收包括 IP 在内的常规连接信息。服务使用短期计数及按天计算的 IP 摘要防止滥用。基础设施日志和备份按提供方政策保留。'))+
    info(f('Contact and choices','联系我们'),f('Ask for access, corrections or deletion through the private support form. Keep your receipt to check our reply. Never send your account key.','请通过私密留言提出访问、更正或删除请求。保留回执以查询回复。请勿发送账号密钥。')+' <a href="'+support+'?topic=privacy#request">'+f('Contact support','联系支持')+'</a>'));
 }
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 for(const name of ['.env.local','.env'])if(existsSync(name))process.loadEnvFile(name);
 buildHelp(resolve('dist/store-pages'));
 console.log('Bilingual support, deletion and privacy pages built. Verify operator information before launch.');
}

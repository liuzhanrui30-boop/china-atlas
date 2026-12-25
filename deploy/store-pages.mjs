import {googleIdentity,signInReferrer} from './sign-in-policy.mjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {bookingPolicy} from '../src/partnerPolicy.js';
import {config as defaults} from '../src/hosting.js';
const file = name => new URL(name,import.meta.url);
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function buildHelp(output,config=defaults){
 const sync=config.target==='sites'&&process.env.EXPO_PUBLIC_SYNC_URL?.startsWith('https://')
   ?process.env.EXPO_PUBLIC_SYNC_URL:config.cloud+'/api/sync';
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
   const policy=bookingPolicy(zh);
   const faq=(en,cn,answer,reply)=>'<details><summary>'+f(en,cn)+'</summary><p>'+f(answer,reply)+'</p></details>';
   function page(name,title,intro,body){
     const folder=resolve(output,name,lang);
     const script=name==='support'||name==='privacy'?'help.js':name==='delete-account'?'delete-account.js':'';
     const gis=name==='delete-account'?' '+googleIdentity:'';
     const api=name==='delete-account'?sync:config.cloud+'/api/support';
     mkdirSync(folder,{recursive:true});
     writeFileSync(resolve(folder,'index.html'),`<!doctype html>
<html lang="${f('en','zh-CN')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="${gis?signInReferrer:'no-referrer'}">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'${gis&&gis+'style'}; img-src 'self'; connect-src ${new URL(api).origin}${gis}; script-src 'self'${gis&&gis+'client'};${gis?' frame-src'+gis+';':''} base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex,follow">
<title>${title} · China Atlas</title><link rel="icon" href="${root}atlas.png"><link rel="stylesheet" href="${root}help.css">${script?'<script defer src="'+root+script+'"></script>':''}</head>
<body data-page data-api="${esc(api)}" data-sync="${esc(sync)}"><header><a href="${root}"><img width="36" height="36" src="${root}atlas.png" alt="">China Atlas</a><a hreflang="${f('zh-CN','en')}" href="${zh?'../':'zh/'}">${f('中文','English')}</a></header>
<main>
<h1>${title}</h1><p class="lead">${intro}</p>${body}</main>
<footer><a href="${root}">${f('Open China Atlas','打开应用')}</a><a href="${support}">${f('Support','帮助中心')}</a><a href="${privacy}">${f('Privacy','隐私政策')}</a><a href="${link('terms')}">${f('Terms of use','使用条款')}</a><a href="${deletion}">${f('Delete account','删除账号')}</a></footer>
${contact?'<p>'+contact+'</p>':''}</body></html>`);
   }
   const topics=[['help','Using the app','使用帮助'],['correction','Report inaccurate information','纠正攻略信息'],['privacy','Privacy or deletion','隐私与删除'],['suggestion','Other feedback','其他建议'],['trip-review','Trip review','请帮忙检查行程'],['group','More tools for groups','旅伴协作建议'],['offline','More offline guides','补充离线攻略']];
   page('support',f('How can we help?','需要什么帮助？'),f('Send a private message without an account or email.','无需登录或填写邮箱，即可私信客服。'),`
   <nav><a href="#request">${f('Send a request','提交留言')}</a><a href="#lookup">${f('Check a reply','查询回复')}</a></nav>
   <section><h2>${f('Quick answers','常见问题')}</h2>
   ${faq('What works offline?','离线时能用什么？','Open the app online first. Review saved routes, reservations, expenses, stations, airports, Chinese destination cards and built-in phrases offline. Choose Take your trip offline to save a bilingual Day card. In the web app, use Toolkit to check the offline copy and download photos in advance. Keep an exported copy of your itinerary in case your browser clears storage.','先联网打开应用。离线可查本机路线、预订、支出、车站、机场、中文目的地卡和内置短语。在“行程”的离线选项中可保存双语每日路线卡。网页版还可在“工具”中检查离线文件、提前下载照片。建议导出一份行程，以防浏览器清理缓存。')}
   ${faq('How can I match a ticket to a station or gate?','怎样核对票面站名或入口？','Open Toolkit › Stations & airports. Search by airport code, pinyin or Chinese. Check the terminal on your ticket. In Directions, use Match your ticket when available to choose a gate or pier. A change in Directions applies to this visit only. Save changes in Reservations to keep them.','打开“工具” › 车站与机场，用机场代码、拼音或中文搜索。按票面确认航站楼。部分地点的导航页可对照票面选择入口或码头，临时选择只在本次导航有效。需要保留时请在预订时间表中编辑并保存。')}
   <div data-photo hidden>${faq('How do I read a menu or sign?','如何翻译菜单和路牌？','Open Translate, choose Menus & signs, then select a cropped photo of public Chinese text. Confirm to send it for translation. Check prices and directions on the original. When offline, use the phrasebook.','打开翻译，选择菜单与路牌，再选取裁剪过的中文公示文字。确认后才会发送照片翻译，金额和方向请与原文核对。离线时可使用常用语。')}</div>
   ${faq('Can I book a room or a ticket here?','能直接订房或买票吗？','Book rooms and tickets on the provider’s site. Confirm prices, dates, documents and refund conditions there. Contact the booking provider about an existing order.','订房和购票需前往服务商网站。请在对方页面确认价格、日期、证件和退改条件。已有订单请联系预订平台。')}
   ${faq('How do I recover or delete an account?','如何找回或删除账号？','Save your sign-in key. Lost keys can’t be recovered. Delete your account in Settings or on the deletion page below. Use your key or another linked method shown there. Clearing local data only affects this device.','请备份登录密钥，丢失后无法找回。在设置或下方的删除账号页面可删除账号。用密钥或页面列出的其他已关联方式验证。清除本机数据只影响这台设备。')}
   <div id="helper-faq" data-helper hidden>${faq('Why is Helper offline?','小助手为什么无法联网？','Online questions depend on your region and service availability. If available, sign in with a verified account and agree to share recent messages and the trip you ask about. Each verified account gets five free questions in total. <span id="helper-allowance">If you reach a daily limit, try again after midnight UTC.</span>','在线提问取决于所在地区和服务状态。服务可用时，请用已验证的账号登录，并同意发送近期消息和你询问的行程。每个已验证账号共可免费提问五次。<span id="helper-allowance">若达到当日上限，请在 UTC 零点后重试。</span>')}</div>
   </section>
   <section><form id="request" autocomplete="off"><h2>${f('Send a request','提交留言')}</h2>
   <p class="hint">${f('For app support and feedback only. Responses are not immediate. Feature requests do not create bookings, orders or charges.','仅用于产品帮助与反馈。回复需要时间。功能意向不会产生预订、订单或扣款。')}</p>
   <label for="category">${f('Topic','主题')}</label><select id="category">${topics.map(([value,en,cn])=>'<option value="'+value+'">'+f(en,cn)+'</option>').join('')}</select>
   <label for="message">${f('What happened?','请描述问题')}</label><textarea id="message" minlength="5" maxlength="1500" required placeholder="${f('Which city and screen? What did you expect?','请写明城市、所在页面和预期结果。')}"></textarea>
   <small>${f('5–1,500 characters. Leave out names, passport numbers, addresses, payment details and private codes.','5 至 1,500 字，请勿填写姓名、证件号、住址、支付信息或登录密钥。')}</small>
   <label class="agree"><input id="agree" type="checkbox" required><span>${f('I agree to share this topic and message for support and product improvement. Requests expire in 30 days.','同意提交主题及留言，用于处理反馈和改进产品。留言 30 天后到期。')} <a href="${privacy}" target="_blank" rel="noreferrer">${f('Privacy','隐私政策')}</a></span></label>
   <button type="submit">${f('Send privately','提交留言')}</button></form></section>
   <section><form id="lookup" autocomplete="off"><h2>${f('Check a reply','查询回复')}</h2>
   <p role="status" id="status"></p>
   <label for="receipt">${f('Private receipt','私人回执')}</label><input id="receipt" type="text" maxlength="70" autocomplete="off" spellcheck="false" autocapitalize="none" required placeholder="${f('Paste your 64-character receipt','粘贴 64 位回执')}">
   <p class="hint">${f('Anyone with the receipt can view or delete the request. Copy it before leaving this page.','持有回执的人可查看或删除留言。请在离开页面前复制并保存。')}</p>
   <div class="row"><button type="submit">${f('Check reply','查询回复')}</button><button type="button" class="secondary" id="clear">${f('Clear this screen','清空此页')}</button></div>
   <div id="ticket" hidden><h3>${f('Your message','你的留言')}</h3><p id="question"></p><h3>${f('Response','回复')}</h3><p id="answer"></p><p class="hint" id="expires"></p>
   <div class="row"><button id="copy" type="button">${f('Copy receipt','复制回执')}</button><button class="remove" id="delete" type="button">${f('Delete request','删除留言')}</button></div></div></form>
   <noscript>${f('Enable JavaScript to send and check requests.','请打开 JavaScript 以提交和查询留言。')}</noscript></section>`);
   const retained=f('To prevent free questions from resetting, we keep only a one-way keyed hash of each linked sign-in and the number of free questions used. This record has no email address, account ID, messages or trip. It stays in place if you delete your account and sign up again.','为防止免费次数重置，删除账号后，我们仅保留每个已关联登录身份的带密钥的单向哈希值和已用的免费提问次数。这条记录不含邮箱、账号编号、消息或行程。再次注册时沿用已用次数。');
   const info=(title,text)=>'<section><h2>'+title+'</h2><p>'+text+'</p></section>';
   page('delete-account',f('Delete your China Atlas account','删除 China Atlas 账号'),
    f('You can delete your cloud account here without opening the app. This cannot be undone.','无需打开应用，即可在此删除云端账号。删除后无法恢复。'),
    info(f('What is deleted','删除范围'),f('Once you confirm, we delete your sign-in records, active sign-ins, team membership, invitations, usage and membership records, personal backups and the shared trip you own from the live service. Your companions lose access to that trip.','确认后，在线服务会删除登录记录、当前登录信息、团队成员关系、邀请、账号使用记录、会员记录、个人备份和你创建的共享行程。旅伴将无法再查看这份行程。'))+
    info(f('What remains','仍会保留'),retained+'</p><p>'+f('If you bought a pass, we keep a pass purchase hash, dates, duration and settlement status without linking them to your account. This prevents reuse and lets you restore remaining days. Deleting your account does not cancel a Google Play subscription.</p><p>Other people’s shared trips and copies, exports and local trips remain, including bookings, notes and unsynced changes. Clear local records under Account and settings › Privacy and credits. Support messages and reports are separate and expire after 30 days. Private recovery copies expire within 30 days. We apply deletion requests during recovery. Infrastructure logs follow provider retention policies.','如果你买过通行证，我们会保留不关联账号的购买凭证哈希值、日期、时长和结算状态，以防止重复使用并恢复剩余天数。删除账号不会取消 Google Play 订阅。</p><p>他人的共享行程和副本、导出文件及本机行程会保留，包括预订、备注和未同步的更改。请在账号与设置 › 隐私与素材来源中清除本机记录。客服留言与举报单独保存，30 天后到期。私有恢复副本在 30 天内到期，恢复时会再次执行删除请求。基础设施日志按服务商的期限保留。'))+
    `<section><div id="methods">
    <h2>${f('Verify your account','验证账号')}</h2>
    <p>${f('Use your saved key or another linked method shown below. You’ll review the deletion next.','请用保存的密钥或下方列出的其他已关联方式验证。验证后还需确认删除。')}</p>
    <button type="button" class="secondary" id="google-start" hidden>${f('Use Google','使用 Google 验证')}</button>
    <form id="email-check" method="post" autocomplete="off" hidden>
    <label for="email">${f('Email address','邮箱地址')}</label>
    <input id="email" type="email" required maxlength="254" autocomplete="email" autocapitalize="none" spellcheck="false">
    <p><button type="submit" class="secondary">${f('Send email code','发送邮箱验证码')}</button></p></form>
    <form id="code-check" method="post" autocomplete="off" hidden>
    <label for="code">${f('Six-digit code','六位验证码')}</label>
    <input id="code" type="text" required pattern="[0-9]{6}" maxlength="6" inputmode="numeric" autocomplete="one-time-code">
    <p><button type="submit">${f('Verify code','验证验证码')}</button></p></form>
    <form id="key-check" method="post" autocomplete="off">
    <label for="account-code">${f('Sign-in key','登录密钥')}</label>
    <input id="account-code" type="password" required pattern="[a-f0-9]{64}" minlength="64" maxlength="64" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="format">
    <small id="format">${f('64 characters, using 0–9 and a–f.','共 64 位，包含数字 0–9 和字母 a–f。')}</small>
    <p><button type="submit" class="secondary">${f('Verify sign-in key','验证登录密钥')}</button></p></form></div>
    <div id="google-check" hidden><h2>${f('Verify with Google','使用 Google 验证')}</h2><div id="google-button"></div>
    <button class="secondary" type="button" id="other-method">${f('Use another method','换一种方式')}</button></div>
    <form id="delete-account" method="post" autocomplete="off" hidden>
    <h2 tabindex="-1" id="review">${f('Confirm deletion','确认删除')}</h2>
    <p id="pass" hidden>${f('Restore your remaining pass days with the same Google account. Your start date stays the same.','使用同一 Google 账号可恢复通行证的剩余天数，生效日期不变。')}</p>
    <div id="subscription" hidden>
      <p>${f('Deleting your account won’t cancel your Google Play subscription. Google Play may keep charging you until you cancel.','删除账号不会取消 Google Play 订阅。取消订阅前，Google Play 可能会继续扣费。')}</p>
      <a href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noopener noreferrer">${f('Manage Google Play subscriptions','管理 Google Play 订阅')}</a>
    </div>
    <label class="agree"><input type="checkbox" required><span>${f('I understand this permanently deletes my account and the data listed above under “What is deleted”.','我了解此操作会永久删除账号和上方“删除范围”中列出的数据。')}</span></label>
    <button type="submit">${f('Delete account','删除账号')}</button>
    <button type="button" class="secondary" id="cancel">${f('Cancel','取消')}</button></form>
    <p id="status" role="status"></p><noscript>${f('Enable JavaScript to delete your account here.','请启用 JavaScript 在此删除账号。')}</noscript></section>
    <section><h2>${f('Need help?','需要帮助？')}</h2><p>${f('If still signed in, use Account and settings › Settings › Delete account. Lost keys cannot be recovered. For privacy requests, contact support without including your key.','若仍已登录，可在账号与设置 › 设置中删除账号。遗失的密钥无法找回。如需隐私帮助，请联系支持，无需提供密钥。')}</p>
    <a href="${support}?topic=privacy#request">${f('Contact support','联系支持')}</a></section>`);
   const law=process.env.ATLAS_GOVERNING_LAW?.trim();
   page('terms',f('Terms of use','使用条款'),f(
     'China Atlas helps you plan a trip. It is not a travel agency or a government authority.',
     'China Atlas 提供旅行规划参考，不是旅行社或政府部门。'),
     (operator?info(f('Operator','运营方'),esc(operator)):'')+
     info(f('Planning and AI','规划与 AI'),f(
       'Routes, prices and journey times are estimates. AI answers and translations can be wrong. Check entry rules with the authorities and confirm opening times, tickets and bookings with the provider before travelling.',
       '路线、价格和交通用时仅供参考。AI 回答和翻译可能有误。出发前请向主管部门核实入境规定，向服务方确认开放时间、门票和订单。'))+
     info(f('Accounts','账号'),f(
       'You can browse and plan without an account. Keep your sign-in details, account key and invitations private. Share a trip only with people you trust. You can ',
       '浏览和规划行程无需账号。请妥善保管登录信息、账号密钥和邀请链接，只与信任的人分享行程。你可以')+
       '<a href="'+deletion+'">'+f('delete your account','删除账号')+'</a>'+f(' at any time.','。'))+
     info(f('Membership and refunds','会员与退款'),f(
       'Where available, purchases are handled by the app store. Check the price, duration and renewal terms there before paying. Manage or cancel subscriptions and request refunds through the store where you paid. Deleting your account does not cancel a subscription.',
       '如提供购买服务，款项由应用商店收取。付款前请在商店核对价格、有效期与续订条件。请在付款的商店管理或取消订阅、申请退款。删除账号不会取消订阅。'))+
     info(f('Acceptable use','使用规则'),f(
       'Only share material you have permission to use. Do not harass others, share private details without permission, post harmful or unlawful content, or interfere with the service. Report problems to support.',
       '仅分享你有权使用的内容。请勿骚扰他人、擅自披露隐私、发布有害或违法内容，或干扰服务。遇到问题可联系支持。'))+
     info(f('Responsibility and liability','责任范围'),f(
       'You decide where to go and what to book. Other providers are responsible for their own services. To the extent permitted by law, we are not liable for losses caused by changes to their services or by relying on unverified travel information. Your legal rights still apply.',
       '行程和预订由你决定。其他服务方对各自的服务负责。在法律允许的范围内，我们不承担因其他服务方变更服务或使用未经核实的旅行信息而产生的损失。你的法定权利不受影响。'))+
     (law?info(f('Governing law','适用法律'),esc(law)):'')+
     info(f('Contact','联系方式'),'<a href="'+support+'#request">'+f('Contact support','联系支持')+'</a>'));
   page('privacy',f('Privacy policy','隐私政策'),f('Updated Dec 25, 2026. You can browse and plan without an account. This policy covers the website and phone apps, including features you used in the past.','2026年12月25日更新。浏览和规划行程无需注册。本政策适用于网站和手机应用，也涵盖你过去使用过的功能。'),
    info(f('Your device','你的设备'),f('This device stores trips, hotel addresses, notes, favourites, checklists, currency settings, custom rates, expenses, splits and reservation notes. Updating rates requests a common public table without sending the currency pair, amounts or itinerary. Conversions are calculated from free European Central Bank reference rates or an override you enter. Expense records and reservation notes are excluded from route links, team sync, Helper requests, calendars and itinerary downloads. Use Account and settings › Privacy and credits › Clear travel data to erase local travel records. Your browser may separately cache pages and public photos for offline access. Clear site storage to remove those files. A day card contains the date, places, suggested times and any public entrance you choose. Preparation calendars can reveal which tasks remain. Calendar and photo apps may sync exported files to other devices. Keep these exports, invite links and copied codes private. We cannot recall copies saved by others.','计划、酒店地址、笔记、收藏、清单、货币偏好、自定汇率、支出、分摊和预订记录保存在本机。更新汇率时统一请求公开的参考表，不发送币种、金额或行程。换算基于欧洲央行免费公布的参考数据或手填汇率。支出、分摊和预订记录不随路线链接、旅伴同步、小助手提问、日历或行程文档传出。进入账号与设置 › 隐私与素材来源 › 清除旅行数据即可移除本机旅行记录。浏览器会另行缓存网页和公开图片，可清除网站存储来移除文件。每日路线卡含日期、地点、建议时间与自行选定的公共入口。行前日历可能显示哪些事项还未完成。日历或照片应用可能将导出文件同步到其他设备。请妥善保管导出文件、邀请和复制的口令，其他人保存的副本无法撤回。'))+
    info(f('Diagnostics','诊断'),f('In Account and settings, open Diagnostics to start or stop sharing crash and failure reports. Sharing is off by default and separate from Helper, translation and trip backup. We send China Atlas the app version, platform, screen category, error type, service route label and up to four line and column pairs. We leave out messages, addresses, account details and trip content. Up to five events can wait on this device for a retry that UTC day. We keep reports for up to 30 days.','在“账号与设置”中点开“诊断”，可随时开启或关闭崩溃和请求失败报告。“诊断”默认关闭，与小助手、翻译和行程备份分别授权。仅向 China Atlas 发送应用版本、平台、页面类别、错误类型、服务接口标签和最多四组行列号。不含错误原文、地址、账号资料或行程内容。离线时本机最多暂存五条事件，当天按 UTC 时间重试。报告最多保留 30 天。'))+
    info(f('Daily totals','每日统计'),f('With diagnostics on, we count active installations and new trips. A random code changes each UTC day. We hash it for that day only. No advertising ID or device fingerprint is used. To run the service we count new accounts, admitted questions, limit responses, current members, server failures and response times by route. These totals do not identify people.','开启“诊断”后，我们统计活跃安装和新建行程次数。随机码每天按 UTC 更换，摘要只在当天用于去重。不使用广告标识或设备指纹。为运行服务，我们汇总新增账号、已受理的提问、触发限额次数、有效会员、服务器错误和各接口耗时。汇总数据不标识个人。'))+
    info(f('Disaster recovery','故障恢复'),f('Private encrypted database copies can contain account and trip records for up to 30 days. We keep up to 30 daily copies. Diagnostics and daily activity codes are excluded. We keep separate encrypted deletion instructions for up to 30 days. We apply them before reopening a restored service so that deleted accounts stay deleted.','私有加密数据库副本可能包含账号和行程记录，最多保留 30 天、30 份每日副本。副本不含诊断报告和每日活跃码。删除指令另行加密保存，最多 30 天。恢复后先执行删除指令，再重新开放服务，避免已删除的账号重新出现。'))+
    info(f('Trip backup','行程备份'),f('Signing in alone sends no trips. With your permission, China Atlas stores trip names, plans, dates, destinations, food and mobility needs, children and seniors in your group, children’s ages, favourites, checklists, spending and settings in your account. Spending includes amounts, currencies, categories, dates and splits. Keep sensitive details out of trip names. Trip backup is separate from team sync and the external AI service.','仅登录不会上传行程。同意后，China Atlas 会将行程名称、计划、日期、目的地、饮食和行动需求、儿童年龄、老年人人数、收藏、清单、支出和设置保存到你的账号。支出含金额、币种、类别、日期及分摊。请勿在行程名称中填写敏感信息。行程备份与旅伴同步、第三方 AI 服务分开。'))+
    info(f('Bookings and notes','预订和备注'),f('Hotel addresses, booking times and places, notes and expense descriptions stay on the device unless you turn on Also back up bookings and notes. Turning it off removes these fields from cloud copies when connected. Never enter document numbers.','酒店地址、预订时间和地点、备注和支出说明默认留在设备上。开启“同时备份预订和备注”后才会上传。关闭后会在联网时从云端副本中删除这些字段。请勿输入证件号码。'))+
    info(f('Manage your copies','管理副本'),f('Use account settings to download your account data as JSON or stop backup on all devices. When you stop, cloud copies stay in your account unless you choose to delete them. Deleting a synced item removes its content and keeps a deletion marker for 90 days. Signing out or deleting your account keeps trips, bookings, notes, unsynced changes and exports on this device.','可在账号设置中下载 JSON 格式的账号数据，或停止所有设备的备份。停止备份后，除非你选择删除，云端副本仍会保留在账号中。删除同步项目会移除内容，删除标记保留 90 天。退出登录或删除账号后，本机行程、预订、备注、未同步的更改及导出文件仍会保留。'))+
    info(f('Android','安卓应用'),f('Depending on your device settings, Android may back up saved trips to your backup provider or transfer them to a new device. Trips can include hotel addresses, notes, reservations and expenses. Use Android backup settings to manage cloud copies. Clearing local records does not immediately erase earlier backups. Sign-in credentials, invitations, chats, support receipts, passport country and unfinished plans are excluded. After a restore, sign in again if needed. The system picker gives access to the picture you select. No access to your whole library, microphone, advertising ID or device location is requested. A map or dialer opens only when you choose it.','根据设备设置，安卓系统可将已保存的行程备份到你选择的备份服务，或迁移到新设备。行程可能含酒店地址、笔记、预订和支出。请在安卓备份设置中管理云端副本。清除本机记录不会立即删除旧备份。登录凭据、邀请码、对话、客服回执、护照所属国和未完成的规划均不参与备份。恢复后如需使用账号，请重新登录。系统选图器仅授予所选图片的访问权。应用不申请整个相册、麦克风、广告标识符或设备定位权限。仅在你选择后才打开地图或拨号界面。'))+
    info(f('Accounts and shared trips','账号与共享行程'),f('We store a hash of your optional sign-in key, team membership, invitation status and the latest trip you explicitly share. It includes dates, places, party size, preferences and a budget tier. City trips include planned first-stop times only if you select that option. Team members can compare shared trips. This comparison takes place on the receiving device. Members can read and replace this shared trip and save copies. An invite expires in 24 hours or after one use. Account records remain until deletion. Delete your account in Account settings to remove your credentials, personal backups, team membership and the shared trip you own from the active database. Shared trips owned by others remain. Signing out removes a remembered key from this app. Keep a private backup as keys cannot be recovered.','我们保存可选账号的密钥摘要、团队成员关系、邀请状态和你主动共享的最新行程。行程含日期、地点、人数、偏好和预算档位。城市行程只有在主动勾选后才会分享每天第一站的计划时间。旅伴可以在接收设备上对比新旧行程。成员可以查看、覆盖、另存共享行程。邀请使用一次或 24 小时后失效。账号记录保留至删除。你可在账号设置中删除账号，从活动数据库移除凭据、个人备份、成员关系和自己拥有的共享行程，其他人拥有的共享行程仍会保留。退出登录会清除应用记住的密钥。请私下备份，密钥无法找回。'))+
    info(f('Sign-in','登录'),f('We store a keyed hash of each linked identity and a hash of each session key. Where offered, you can sign in with Google or an email code. On the web, choosing Google sign-in loads Google’s button. Your browser sends Google the site address without the page path or query. For email sign-in, the mail service receives your email address to send a six-digit code. The code expires in ten minutes. To limit abuse we use short-lived hashes of your network address and a random identifier saved on this device. Where offered, Helper includes five free questions per verified account. Only answered questions count. ','我们保存已关联登录身份的带密钥哈希值和会话密钥的哈希值。如已提供相应的登录方式，你可以使用 Google 或邮箱验证码登录。网页版仅在你选择 Google 登录后才会加载 Google 按钮。浏览器向 Google 发送网站地址，不含页面路径或查询参数。通过邮箱登录时，邮件服务会收到你的邮箱地址，以便发送十分钟内有效的六位验证码。为防止滥用，我们短期保存网络地址及本机随机标识符的哈希值。如已提供小助手服务，每个已验证账号共有五次免费提问，收到回答才计次。')+retained)+
    info(f('Membership purchases','会员购买'),f('Where offered on Android, Google Play handles one-time trip passes and renewing subscriptions. Purchases are unavailable on the web and iPhone. We send Google Play an opaque account ID. Our server verifies your purchase token with the store. We store a hash of the purchase token, store, product, linked account, status, dates and last check time. Purchases stay out of trip backup. After account deletion, only the pass hash, dates, duration and settlement status remain to prevent reuse and restore remaining days. Manage your subscription in Google Play.','安卓应用如已提供购买功能，一次性旅行通行证和自动续订会员均由 Google Play 处理。网页和 iPhone 不提供购买。我们向 Google Play 发送不含个人资料的账号标识，由服务器向商店核实购买凭证。我们保存购买凭证的哈希值、商店、商品、关联账号、状态、日期和最后核实时间。购买信息不进入行程备份。删除账号后仅保留通行证的凭证哈希值、日期、时长和结算状态，以防止重复使用并恢复剩余天数。请在 Google Play 中管理订阅。'))+
    info(f('Service limits','服务用量'),f('Where online translation is offered, we count requests daily by type and account. When you are signed out, we use a hash of the random installation ID. For abuse prevention we use a daily hash of your network address or IPv6 network. Account deletion removes personal translation counts. We keep daily totals of AI usage and cost by feature without account details, messages or photos.','如已提供在线翻译，我们每天按类型和账号统计翻译次数。未登录时使用随机安装标识的哈希值。为防止滥用，我们使用每天更换的网络地址或 IPv6 网段哈希值。删除账号会清除个人翻译计数。我们按功能保留 AI 用量和费用的每日合计，不含账号信息、消息或照片。'))+
    info(f('Offline phrases','离线短语'),f('Open Translate and choose a phrase. This works without sending anything online.','打开“翻译”并选择常用语，无需联网或发送内容。'))+
    info(f('Online features are optional','可选的在线功能'),'<span id="ai-recipients">'+f('Before sending a request, check which service will receive it. It may be DeepSeek or another provider.','发送前请核对接收请求的是 DeepSeek 还是其他服务商。')+'</span></p><p>'+f('Helper answers are generated by AI and can be wrong. With your permission, Helper sends your question, up to ten recent messages and the draft or saved trip you ask about through our server to the service you choose. The trip can include stops, times, areas and dates to leave unchanged. We also share travel preferences, including food and mobility needs, and how many children and seniors are travelling. We exclude saved hotel addresses, booking numbers and notes. For online translation, where offered, we send your text or resized photo and chosen languages with your permission. You can withdraw consent in Account and settings. Do not enter passport, medical, financial or account details. The app server does not save a chat transcript. Providers process data under their own policies and may operate outside your country. Local phrase matching works without a provider.','小助手的回答由 AI 生成，可能有误。经你同意后，小助手会通过服务器向你选择的服务商发送本次提问、最近最多十条消息及你询问的行程草稿或已保存的行程。内容可能包括景点、时间、住宿区域、饮食和行动需求等旅行偏好、儿童和老年人的人数及需保留的日期，不含保存的酒店地址、预订编号或备注。如已提供在线翻译，经你同意后会发送所选文字或压缩照片和语种。可随时在“账号与设置”中撤回同意。切勿输入证件、医疗、财务或账号信息。应用服务器不保存聊天记录。提供商可能在你所在国家或地区以外按其本身政策处理数据。离线短语匹配无需调用第三方。'))+
    info(f('Choosing a service','选择服务商'),f('For online AI features, we use your network country and, when available, Google Play country. We keep neither in accounts or logs. The app asks before sharing with a new service. If the first service times out or has a server error, the other service can receive the same request only with your permission. You can choose just the first service.','使用在线 AI 功能时，我们根据网络所在国家及已知的 Google Play 国家选择服务商，不将国家存入账号或日志。向新服务商发送前会重新征求同意。若首选服务超时或出错，只有经你同意才会将同一请求发给备用服务商。你可以只选首家。'))+
    info(f('Reports and blocked contributors','举报和屏蔽'),f('You can use offline guides. Where offered, reporting an answer sends its text and your reason to China Atlas support. It does not attach your question, account, photo or itinerary. Media reports send a media ID and reason. Reports expire after 30 days and are then purged in batches. Blocked contributor names stay on this device. Unblock them in Travel journals.','可使用离线攻略。如已提供回答举报功能，举报时仅向 China Atlas 客服提交回答文字和原因，不附加提问、账号、图片或行程。影像举报只提交影像编号与原因。举报 30 天后到期，随后分批清除。屏蔽名单仅存在本机，可在旅行相册解除屏蔽。'))+
    info(f('Delete your account','删除账号'),'<a href="'+deletion+'">'+f('Delete your China Atlas account online','在线删除 China Atlas 账号')+'</a>')+
    info(f('Translating a menu or sign','菜单与路牌翻译'),f('Where photo translation is offered, you choose one picture. Selection and preview take place on your device. Only after you confirm, a resized copy and your chosen language go through our server to the service you agree to. We do not put the picture or its translation in our database, gallery, or shared trips. Our service counts requests to enforce usage limits. The provider processes input under its own policies. Send only public text. Crop out faces, tickets, payment codes, account and personal details before selecting a picture.','如已提供照片翻译，你可以选取一张图片，选择和预览均在本机完成。只有在你确认后，压缩副本和目标语言才会通过我们的服务器发送给你同意的服务商。我们不会把这张图或译文写入应用数据库、相册或共享行程。服务会统计请求次数用于限流，提供商依据自身政策处理输入。只发送公共标识或菜单文字，选图前请裁去人脸、票据、支付码、账号和私人信息。'))+
    info(f('Travel tools and partners','旅行工具与外部服务'),f('Weather checks send a city or attraction identifier. Our service requests MET Norway forecasts using fixed coordinates for these places. We do not need GPS for the map. Loading community photos sends a destination identifier to our service. Hotel, transport and mapping links may pass search areas, trip dates, party size, destinations or a starting address you select to the external site you open. Those sites handle their own location requests, bookings and payments. We do not use advertising trackers.','查询天气时发送城市或景点标识。我们的服务以这些地点的固定坐标向 MET Norway 查询预报。地图无需定位。加载社区照片会向我们的服务发送目的地标识。打开住宿、交通和地图链接时，可能向外部平台传递区域、日期、人数、目的地或你选择的起点地址。定位申请、预订和付款由相应平台处理。我们不使用广告追踪工具。'))+
    info(f('Booking links (where offered)','预订链接（如已提供）'),esc(policy.privacy))+
    info(f('Planning with a travel agency','旅行社行程规划'),
      f('Where offered, the request form shows the agency’s legal name and licence number. China Atlas support shares your dates, group, priorities, budget range and contact email with this agency only if you agree. You can attach the dates, destinations and sights shown in the trip preview. We exclude saved names, addresses, reservations and notes. Your email is only for the agency’s reply, offer and invoice. China Atlas takes no payment and signs no contract.',
        '如已提供旅行社行程规划，申请表会列出旅行社的法定名称和许可证号。只有经你同意，China Atlas 客服才会将出行日期、人数、旅行需求、预算范围和联系邮箱交给这家旅行社。你可选择附上预览中的日期、目的地和景点，已保存的姓名、行程名称、地址、预订和备注不随附。邮箱仅供旅行社回复、发送方案和发票。China Atlas 不收款、不签约。')+
      '</p><p>'+f('Your request is separate from your account. We delete it and the email after 90 days or earlier on request. Use your private receipt in Help and feedback or contact support for deletion, including agency copies. Encrypted recovery copies expire within 30 days. We apply deletions before restoring service. The app keeps only a retry ID and a matching code for an unconfirmed request.',
        '请求与账号无关。请求和邮箱将在 90 天后或应你要求提前删除。可在“帮助与反馈”中凭私密回执删除，也可联系支持要求删除，包括旅行社的副本。加密恢复副本最多保留 30 天，恢复服务前会执行删除指令。未确认送达时，应用仅保留重试编号和匹配码。'))+
    info(f('Support and security','反馈和安全'),f('When you opt in to support, your topic, message, reply, timestamps and a receipt hash are saved for support and product improvement. Delete them with your receipt or let access expire after 30 days. Expired records are removed in batches on subsequent support requests. On the invitation-only site, feedback can include an optional reply email. Older planning requests may include a route. Use support to request removal. Hosting providers receive normal connection information including an IP address. Our service uses short-lived request counters and daily IP hashes to limit abuse. Infrastructure logs follow provider policies.','征得同意后，客服系统保存主题、留言、回复、时间及回执摘要，用于回复或改进产品。可凭回执删除，或等待 30 天到期。到期后不可再查，后续客服请求将分批清除过期记录。在仅限受邀用户访问的网站上提交反馈时，可选填回复邮箱。以前提交的定制请求可能含有路线。可联系支持请求移除。托管方会接收包括 IP 在内的常规连接信息。服务使用短期计数及按天计算的 IP 摘要防止滥用。基础设施日志按提供方政策保留。'))+
    info(f('Contact and choices','联系我们'),f('Ask for access, corrections or deletion through the private support form. Keep your receipt to check our reply. Never send your account key.','请通过私密留言提出访问、更正或删除请求。保留回执以查询回复。请勿发送账号密钥。')+' <a href="'+support+'?topic=privacy#request">'+f('Contact support','联系支持')+'</a>'));
 }
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 for(const name of ['.env.local','.env'])if(existsSync(name))process.loadEnvFile(name);
 buildHelp(resolve('dist/store-pages'));
 console.log('Bilingual support, terms, deletion and privacy pages built. Verify operator information before launch.');
}

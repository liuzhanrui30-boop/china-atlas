import {places} from '../src/catalog.ts';
import {toChinese} from '../src/language.ts';
import {privateQuestion} from '../src/privacy.ts';

// Prefer the language of the request over the display setting. Short IDs,
// dates and place names alone can occur in either language.
export function replyLanguage(text,fallback){
  if(/^(?:how|what|when|can|where|could|please|which|why)\b/i.test(text))return 'en';
  if(/[\p{Script=Han}]/u.test(text))return 'zh';
  if(/\b(?:can|could|please|how|where|when|why|what|plan|move|change|add|remove|replace|show|my|the|a|we)\b/i.test(text))return 'en';
  return fallback;
}

// A rule about how a ticket is booked is useful. A claim to have acted on
// someone's behalf, or a purported receipt, isn't a travel answer.
function completion(sentence){
  const text=sentence.trim().replace(bullet,'');
  if(/[?？]$/.test(text))return false;
  if(/^(?:if|suppose|imagine)\b|^(?:如果|假如|假设)/i.test(text))return false;
  if(/^(?:all set|done|都办好了|办好了|搞定了)[!.。！]*$/i.test(text))return true;
  if(/^(?:已(?:经)?|刚刚?)(?:为|帮|给)[你您](?:预订|预定|预约|订好|买好|支付|付款|保存|完成|取消)/.test(text))return true;
  if(/\b(?:i|we|china atlas|atlas|the (?:app|helper|assistant))(?:['’](?:ve|d)| (?:have|had|has|already|just|successfully|now|also|went ahead and|gone ahead and))*\s+(?:booked|paid|reserved|purchased|charged|cancelled|canceled|bought|confirmed(?=.{0,35}\b(?:reservation|booking|order|payment|tickets?|hotel|room|seat)\b)|saved(?=.{0,35}\b(?:it|this|that|your|trip|itinerary|plan|changes|route)\b)|made (?:a |the |your )?(?:booking|reservation|payment))\b/i.test(text))return true;
  if(/(?:我(?:们)?|助手|小助手|本应用|China Atlas)(?:已(?:经)?|刚刚?|成功|为[你您]|帮[你您]|给[你您])+(?:预订|预定|预约|订好|买好|购票|付款|支付|订票|保存|(?:确认|完成|取消)(?=.{0,10}(?:预订|订单|预约|付款|支付|订票|购票))|扣款)/i.test(text))return true;
  if(/\b(?:if|once|until|when|after|before|whether|unless|only|check|ensure|verify|make sure|as soon as|not|never|usually|normally|often|must|can|may|should|could|would|needs? to)\b|(?:如果|若|一旦|只有|请|是否|还没|没有|才能|才算|成功后|确认后|付款后|支付后|已不能|需提前|完成后)/i.test(text))return false;
  if(/\byou(?:['’]re| are| were| have been|['’]ve been)\s+(?:now |already )?(?:booked|confirmed|reserved)\b|\b(?:the|a) (?:room|table|seat|tickets?|train|flight|hotel)\b.{0,30}\b(?:booked|reserved|confirmed|purchased|paid) for you\b/i.test(text))return true;
  if(/^(?:all set[!,.\s]+)?(?:tickets?|seats?|rooms?|payment|booking|order|reservation)\s+(?:(?:is|are|has been|have been)\s+)?(?:paid|booked|reserved|confirmed)(?: and (?:paid|booked|reserved|confirmed))?[.!]?$/.test(text.toLowerCase()))return true;
  if(/(?:房间|餐位|座位|车票|门票|机票|酒店).{0,10}(?:已(?:经)?|都已)(?:经|为[您你]|帮[您你]|给[您你])*(?:预订|预定|订好|付款|支付|付清|确认)|[您你]已(?:经)?(?:订好|预订|订到)|(?:我|我们)(?:刚刚?|已经?|先)?(?:替|帮|给|为)[你您](?:订了|订好|订下|预订|预约)/.test(text))return true;
  return /\byour\s+(?:[\w'-]+\s+){0,3}(?:booking|payment|reservation|tickets?|hotel|room|seat|flight|train|order|purchase|trip|plan|itinerary|card|deposit)\s+(?:is |are |was |were |has been |have been |now |already |successfully )*(?:confirmed|successful|completed|paid|booked|reserved|purchased|charged|saved|cancelled|canceled|placed)(?:\s+(?:for (?!at\b|on\b|by\b).+|successfully|in full))?(?:[.,!;:]|$)/i.test(text)
    || /^(?:(?:booking|reservation|payment|order|tickets?|trip|itinerary) (?:is )?)?(?:booked|paid|reserved|purchased|confirmed|saved|successful)(?:[.!,:]|$| for you)/i.test(text)
    || /^(?:(?:您|你)的)?(?:酒店|机票|车票|门票|座位|房间|行程|计划|订单|预订|预定|预约|支付|付款|订票|购票|票款)*(?:已(?:经)?|刚刚?|成功|为[你您]|帮[你您]|给[你您])*(?:确认|订好|订完|订妥|买好|付好款|保存|预订|预定|预约|支付|付款|订票|购票|扣款)(?:了|成功|完成|您的|你的|酒店|门票|车票|房间|行程|座位)*(?:[。！!，,]|$)/.test(text)&&/(?:已|成功|完成|好了|为[你您]|帮[你您]|订好|付款了)/.test(text);
}

// Only an edit to a trip or to a named visit is a completion claim.
// News about providers, changes to the guide and instructions can stay.
function namedVisit(target,zh){
  const object=target.replace(/^(?:the |a )/i,'').split(/[.!。，！,]|\s+(?:to|from|for|on|at|with)\s+/i)[0].trim().toLowerCase();
  if(object.length<(zh?2:4))return false;
  return places.some(p=>{
    const name=zh?toChinese(p.name):p.name.toLowerCase().replace(/^the /,'');
    return name===object||name.startsWith(object+(zh?'':' '));
  });
}
function editClaim(sentence){
  const text=sentence.trim().replace(bullet,'');
  if(/[?？]$/.test(text)||/^(?:if|once|when|after|before|suppose|check|make sure)\b|^(?:如果|假如|请|等到|当)|(?:修改|更新|调整|更改)(?:完|了)?(?:行程|计划)?[之以]?后/i.test(text))return false;
  if(/^(?:your (?:saved )?(?:trip|plan|itinerary|route|day|schedule)|(?:the )?(?:trip|itinerary|day \d+))\s+(?:(?:is|was|has been) )?(?:now |already )?(?:updated|changed|adjusted|moved|rescheduled|replanned|revised)\b/i.test(text))return true;
  const action=/^(?:(?:i|we|the app|the assistant|china atlas)(?:['’]ve| have| has)? (?:already |just |now |went ahead and )?)?(?:changed|updated|added|moved|removed|rescheduled|replaced|swapped|adjusted|replanned|revised|dropped)\s+(.+)/i.exec(text);
  if(action){
    const object=action[1];
    return /^(?:your (?:saved )?(?:trip|plan|schedule|itinerary|route|day|stops?|visit|start|hotel|dinner)|(?:the |this )?(?:trip|itinerary|day \d+|plan|route)|(?:a|the) (?:visit|stop|night))\b|\b(?:on|to|from|for) (?:your (?:trip|itinerary|plan)|day \d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}:\d\d)\b/i.test(object)||namedVisit(object,false);
  }
  if(/^(?:[您你]的)?(?:行程|计划|日程|第[一二三四五六七八九十\d]+天)(?:已|已经|刚刚)(?:为[您你]|帮[您你])?(?:修改|更新|调整|更改|改好|安排|移动|删除|重排)|(?:已(?:经)?|我(?:们)?)(?:帮[您你]|为[您你])?把.{1,35}(?:移到|换到|调到|从行程中移除|改到|删掉|去掉)/.test(text))return true;
  const zh=/^(?:我(?:们)?(?:已(?:经)?|刚刚)?|已(?:经)?)(?:为[您你]|帮[您你])?(?:修改|更新|添加|移动|移除|调整|改好|重排|删除|换掉|去掉|取消|安排)(?:了)?(?:[您你]的?)?(.+)/.exec(text);
  return !!zh&&(/^(?:行程|计划|日程|景点|第.{1,3}天)/.test(zh[1])||namedVisit(zh[1],true));
}
const bullet=/^\s*(?:[-*•·]|\d{1,2}[.)、]|[一二三四五六七八九十]、)\s*/;
export function conciseReply(raw,lang,hasChange=false,onUnresolved=()=>{}){
  const zh=lang==='zh';
  const fallback=()=>{
    onUnresolved();
    return zh?'想了解哪一天或哪个地点？':'Which day or place would you like to check?';
  };
  let s=raw.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/gu,'')
    .replace(/\*{2}|__|^#+\s*/gm,'').trim()
    .replace(/^(?:(?:hi(?: there)?|hello(?: there)?|hey|good (?:morning|afternoon|evening)|of course|certainly|sure|您好|你好|嗨|当然可以|没问题)(?:[,，！!。.\s]+|$))+/i,'')
    .replace(/(?:as an? (?:ai|artificial intelligence)(?: language model| assistant)?|作为(?:一个|一名)?(?:人工智能|AI)(?:语言模型|助手)?)[，, ]*/gi,'')
    .trim();
  const parts=s.split(/(?<=[。！？!?])|(?<!^\s*\d{1,2}\.)(?<=\.)(?=\s|$)|(?=\n)/mu);
  let invented=false;
  const kept=parts.filter(part=>{
    if(completion(part)||/deepseek/i.test(part))return false;
    if(!hasChange&&editClaim(part)){invented=true;return false}
    return true;
  });
  if(kept.length!==parts.length)s=kept.join('').trim();
  if(!s&&invented)return fallback();
  if(!s||privateQuestion(s)){
    onUnresolved();
    return zh?'这里仅提供行程建议。请直接向商家确认预订和付款。':'This is planning advice only. Confirm bookings and payments directly with the provider.';
  }
  if(zh&&!/\p{Script=Han}/u.test(s)&&/[a-z]{3,}\s+[a-z]{2,}/i.test(s))return fallback();
  if(!zh&&/\p{Script=Han}/u.test(s)&&!/[a-z]{2,}/i.test(s))return fallback();
  let n=0;
  s=s.split(/\r?\n/).map(row=>row.trimEnd()).filter(row=>!bullet.test(row)||++n<=5).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  const limit=zh?320:850;
  if(s.length>limit){
    const prefix=s.slice(0,limit-1);
    const end=Math.max(...['. ','? ','! ','。','？','！','\n'].map(mark=>prefix.lastIndexOf(mark)));
    s=end>=limit/3?prefix.slice(0,end+1):prefix.trimEnd()+'…';
  }
  return s||fallback();
}

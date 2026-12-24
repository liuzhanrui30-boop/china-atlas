import {privateQuestion} from '../src/privacy.ts';

// Prefer the language of the request over the display setting. Short IDs,
// dates and place names alone can occur in either language.
export function replyLanguage(text,fallback){
  if(/^(?:how|what|when|can|where|could|please|which|why)\b/i.test(text))return 'en';
  if(/[\p{Script=Han}]/u.test(text))return 'zh';
  if(/\b(?:can|could|please|how|where|when|why|what|plan|move|change|add|remove|replace|show|my|the|a|we)\b/i.test(text))return 'en';
  return fallback;
}

const claims=/\b(?:i|we|atlas)(?:['’]ve| have| already| just| successfully| now)*\s+(?:booked|paid|reserved|purchased|charged|confirmed|cancelled|saved)\b|\b(?:booking|payment|reservation|tickets?|hotel|order|purchase|trip)\b.{0,32}\b(?:confirmed|successful|completed|paid|booked|reserved|purchased|saved)\b|^(?:booked|paid|reserved|purchased|confirmed)[.!\s]|(?:已|帮你|为你|为您|成功).{0,8}(?:预订|预约|订好|买好|购票|付款|支付|订票|保存)|(?:支付|预订|付款|订票|预约|订单).{0,6}(?:成功|完成|已确认)/im;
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
  if(claims.test(s)||/\b(?:has been|have been|is now|successfully|just)\s+(?:booked|paid|reserved|purchased|charged|confirmed)\b|(?:订好了|付款了|买好了|付好款)|deepseek/i.test(s)||privateQuestion(s))
    return zh?'这里仅提供行程建议。请直接向商家确认预订和付款。':'This is planning advice only. Confirm bookings and payments directly with the provider.';
  if(!hasChange&&/(?:\b(?:i|we)(?:['’]ve| have)? (?:changed|updated|added|moved|removed|rescheduled|replaced)\b|(?:行程|计划)?已(?:经|帮你|为您)?(?:修改|更新|添加|移动|移除|调整)|\b(?:updated (?:your |the )?(?:trip|plan|itinerary)|(?:trip|plan|itinerary|day \d+) (?:is |was |has been )?(?:updated|changed))\b)/i.test(s))return fallback();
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
